import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, setLang } from '../../src/core';
import { sha256 } from '../../src/core/domain/util';
import { StHost } from '../../src/hosts/sillytavern/st';
import {
  detectExtraWrapperTags,
  storyForRetainedReview,
  storyForReview,
  validAlias,
} from '../../src/hosts/sillytavern/story';
import { mountUi, openBindWizard } from '../../src/hosts/sillytavern/ui';
import { loadWorld } from '../../src/hosts/sillytavern/world-draft';
import { openWorldStudio } from '../../src/hosts/sillytavern/world-studio';
import { makeEngine, tick } from './fake';
import { ROOT } from './helpers';

const demoPackText = readFileSync(join(ROOT, 'examples', 'demo', 'demo.canon.json'), 'utf8');

// ---------------------------------------------------------------------------
// Minimal DOM harness (matching r2-takeover-ui.test.ts)
// ---------------------------------------------------------------------------

class MiniClassList {
  private set = new Set<string>();
  add(...tokens: string[]) { for (const tok of tokens) if (tok) this.set.add(tok); }
  remove(...tokens: string[]) { for (const tok of tokens) this.set.delete(tok); }
  toggle(token: string, force?: boolean): boolean {
    if (force === undefined) {
      if (this.set.has(token)) { this.set.delete(token); return false; }
      this.set.add(token); return true;
    }
    if (force) this.set.add(token);
    else this.set.delete(token);
    return force;
  }
  contains(token: string) { return this.set.has(token); }
  toString() { return [...this.set].join(' '); }
  setFromString(raw: string) {
    this.set.clear();
    for (const tok of raw.split(/\s+/).filter(Boolean)) this.set.add(tok);
  }
}

const VOID_TAGS = new Set(['input', 'br', 'hr', 'img', 'meta', 'link', 'source', 'path']);

function unescHtml(s: string): string {
  return s
    .replaceAll('&#39;', "'")
    .replaceAll('&quot;', '"')
    .replaceAll('&gt;', '>')
    .replaceAll('&lt;', '<')
    .replaceAll('&amp;', '&');
}

function camelDataKey(raw: string): string {
  return raw.replace(/-([a-z0-9])/gi, (_, ch: string) => ch.toUpperCase());
}

class MiniEl {
  tagName: string;
  id = '';
  name = '';
  type = '';
  value = '';
  defaultValue = '';
  title = '';
  placeholder = '';
  checked = false;
  selected = false;
  disabled = false;
  hidden = false;
  inert = false;
  open = false;
  isConnected = true;
  scrollTop = 0;
  scrollHeight = 0;
  clientWidth = 1440;
  style: Record<string, string> = {};
  dataset: Record<string, string> = {};
  attrs = new Map<string, string>();
  classList = new MiniClassList();
  parentElement: MiniEl | null = null;
  children: MiniEl[] = [];
  listeners = new Map<string, Array<(ev: any) => void>>();
  onclick: ((ev: any) => void) | null = null;
  onchange: ((ev: any) => void) | null = null;
  oninput: ((ev: any) => void) | null = null;
  onkeydown: ((ev: any) => void) | null = null;
  oncancel: ((ev: any) => void) | null = null;
  onclose: (() => void) | null = null;
  private _text = '';
  private _rawHtml = '';
  private _parts: Array<string | MiniEl> = [];

  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
  }

  get className() { return this.classList.toString(); }
  set className(v: string) { this.classList.setFromString(String(v ?? '')); }
  get options(): MiniEl[] { return this.children.filter((c) => c.tagName === 'OPTION'); }
  get textContent(): string {
    if (this._parts.length > 0) return this._parts.map((p) => (typeof p === 'string' ? p : p.textContent)).join('');
    if (this.children.length === 0) return this._text;
    return this._text + this.children.map((c) => c.textContent).join('');
  }
  set textContent(v: string) {
    this.children = [];
    this._parts = [];
    this._text = String(v ?? '');
    this._rawHtml = this._text;
  }
  get innerHTML(): string { return this._rawHtml; }
  set innerHTML(html: string) {
    this._rawHtml = String(html ?? '');
    this._text = '';
    this.children = [];
    this._parts = [];
    parseHtmlInto(this, this._rawHtml);
    if (this.tagName === 'SELECT') {
      const sel = this.options.find((o) => o.selected) || this.options[0];
      if (sel && !this.value) this.value = sel.value;
    }
  }
  appendText(txt: string) {
    if (!txt) return;
    this._parts.push(txt);
    if (this.children.length === 0) this._text += txt;
  }
  setAttribute(name: string, val: string) {
    const k = name.toLowerCase();
    const s = String(val ?? '');
    this.attrs.set(k, s);
    if (k === 'id') this.id = s;
    else if (k === 'name') this.name = s;
    else if (k === 'class') this.className = s;
    else if (k === 'type') this.type = s;
    else if (k === 'value') { this.value = s; this.defaultValue = s; }
    else if (k === 'title') this.title = s;
    else if (k === 'placeholder') this.placeholder = s;
    else if (k === 'disabled') this.disabled = true;
    else if (k === 'hidden') this.hidden = true;
    else if (k === 'open') this.open = true;
    else if (k === 'checked') this.checked = true;
    else if (k === 'selected') this.selected = true;
    else if (k.startsWith('data-')) this.dataset[camelDataKey(k.slice(5))] = s;
  }
  getAttribute(name: string): string | null {
    const k = name.toLowerCase();
    if (k === 'id') return this.id || null;
    if (k === 'name') return this.name || null;
    if (k === 'class') return this.className || null;
    if (k === 'title') return this.title || null;
    if (k === 'value') return this.value;
    if (k === 'open') return this.open ? '' : null;
    if (k === 'hidden') return this.hidden ? '' : null;
    if (k === 'disabled') return this.disabled ? '' : null;
    if (k.startsWith('data-')) {
      const dk = camelDataKey(k.slice(5));
      return dk in this.dataset ? this.dataset[dk] : null;
    }
    return this.attrs.has(k) ? this.attrs.get(k)! : null;
  }
  removeAttribute(name: string) {
    const k = name.toLowerCase();
    this.attrs.delete(k);
    if (k === 'disabled') this.disabled = false;
    if (k === 'hidden') this.hidden = false;
    if (k === 'open') this.open = false;
    if (k.startsWith('data-')) delete this.dataset[camelDataKey(k.slice(5))];
  }
  getBoundingClientRect() { return { top: 0, left: 0, right: 300, bottom: 200, width: 300, height: 200 }; }
  scrollIntoView() {}
  append(...nodes: MiniEl[]) { for (const n of nodes) this.appendChild(n); }
  appendChild(child: MiniEl): MiniEl {
    if (child.parentElement) {
      const idx = child.parentElement.children.indexOf(child);
      if (idx >= 0) child.parentElement.children.splice(idx, 1);
      const pidx = child.parentElement._parts.indexOf(child);
      if (pidx >= 0) child.parentElement._parts.splice(pidx, 1);
    }
    child.parentElement = this;
    child.isConnected = this.isConnected;
    this.children.push(child);
    this._parts.push(child);
    return child;
  }
  insertBefore(child: MiniEl, ref: MiniEl | null): MiniEl {
    if (!ref) return this.appendChild(child);
    const idx = this.children.indexOf(ref);
    if (idx < 0) return this.appendChild(child);
    child.parentElement = this;
    child.isConnected = this.isConnected;
    this.children.splice(idx, 0, child);
    this._parts.splice(idx, 0, child);
    return child;
  }
  contains(other: MiniEl | null): boolean {
    let cur = other;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentElement;
    }
    return false;
  }
  remove() {
    if (this.parentElement) {
      const idx = this.parentElement.children.indexOf(this);
      if (idx >= 0) this.parentElement.children.splice(idx, 1);
      const pidx = this.parentElement._parts.indexOf(this);
      if (pidx >= 0) this.parentElement._parts.splice(pidx, 1);
      this.parentElement = null;
    }
    this.isConnected = false;
  }
  focus() {}
  showModal() { this.open = true; }
  close() { this.open = false; this.onclose?.(); }
  addEventListener(ev: string, fn: (e: any) => void) {
    const arr = this.listeners.get(ev) ?? [];
    arr.push(fn);
    this.listeners.set(ev, arr);
  }
  removeEventListener(ev: string, fn: (e: any) => void) {
    const arr = this.listeners.get(ev);
    if (!arr) return;
    const i = arr.indexOf(fn);
    if (i >= 0) arr.splice(i, 1);
  }
  dispatchEvent(evOrName: string | { type: string; key?: string }, target: MiniEl = this) {
    const evName = typeof evOrName === 'string' ? evOrName : evOrName.type;
    let stopped = false;
    const ev: any = {
      type: evName,
      key: typeof evOrName === 'object' ? evOrName.key : undefined,
      target,
      currentTarget: target,
      defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { stopped = true; },
    };
    let cur: MiniEl | null = target;
    while (cur && !stopped) {
      ev.currentTarget = cur;
      if (evName === 'click') cur.onclick?.(ev);
      if (evName === 'change') cur.onchange?.(ev);
      if (evName === 'input') cur.oninput?.(ev);
      if (evName === 'keydown') cur.onkeydown?.(ev);
      for (const fn of [...(cur.listeners.get(evName) ?? [])]) fn(ev);
      cur = cur.parentElement;
    }
    return true;
  }
  click() {
    if (this.disabled) return;
    this.dispatchEvent('click', this);
  }
  matches(selector: string): boolean {
    return selector.split(',').map((s) => s.trim()).filter(Boolean).some((part) => matchDescendant(this, part, null));
  }
  closest<T = MiniEl>(selector: string): T | null {
    let cur: MiniEl | null = this;
    while (cur) {
      if (cur.matches(selector)) return cur as unknown as T;
      cur = cur.parentElement;
    }
    return null;
  }
  querySelectorAll<T = MiniEl>(selector: string): T[] {
    const out: MiniEl[] = [];
    const parts = selector.split(',').map((s) => s.trim()).filter(Boolean);
    const walk = (node: MiniEl) => {
      for (const ch of node.children) {
        if (parts.some((p) => matchDescendant(ch, p, this))) out.push(ch);
        walk(ch);
      }
    };
    walk(this);
    return out as unknown as T[];
  }
  querySelector<T = MiniEl>(selector: string): T | null {
    return this.querySelectorAll<T>(selector)[0] ?? null;
  }
}

function matchSimple(el: MiniEl, token: string): boolean {
  let rest = token.trim().replace(/^:scope/, '');
  if (!rest) return true;
  const tagMatch = rest.match(/^[a-zA-Z][a-zA-Z0-9-]*/);
  if (tagMatch) {
    if (el.tagName !== tagMatch[0].toUpperCase()) return false;
    rest = rest.slice(tagMatch[0].length);
  }
  while (rest.length > 0) {
    if (rest.startsWith('#')) {
      const m = rest.match(/^#([a-zA-Z0-9_-]+)/);
      if (!m || el.id !== m[1]) return false;
      rest = rest.slice(m[0].length);
    } else if (rest.startsWith('.')) {
      const m = rest.match(/^\.([a-zA-Z0-9_-]+)/);
      if (!m || !el.classList.contains(m[1])) return false;
      rest = rest.slice(m[0].length);
    } else if (rest.startsWith('[')) {
      const m = rest.match(/^\[([a-zA-Z0-9_-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/);
      if (!m) return false;
      const attr = m[1];
      const expected = m[2] ?? m[3] ?? m[4];
      const actual = el.getAttribute(attr);
      if (expected === undefined) {
        if (actual === null) return false;
      } else if (actual !== expected) {
        return false;
      }
      rest = rest.slice(m[0].length);
    } else if (rest.startsWith(':checked')) {
      if (!el.checked) return false;
      rest = rest.slice(':checked'.length);
    } else if (rest.startsWith(':not(')) {
      const end = rest.indexOf(')');
      if (end < 0) return false;
      const inner = rest.slice(5, end);
      if (matchSimple(el, inner)) return false;
      rest = rest.slice(end + 1);
    } else {
      return false;
    }
  }
  return true;
}

function matchDescendant(el: MiniEl, selector: string, scopeRoot: MiniEl | null): boolean {
  const normalized = selector.replace(/\s*>\s*/g, ' > ').trim();
  const tokens = normalized.split(/\s+/);
  const steps: Array<{ combinator: ' ' | '>'; sel: string }> = [];
  let nextComb: ' ' | '>' = ' ';
  for (const tok of tokens) {
    if (tok === '>') { nextComb = '>'; continue; }
    steps.push({ combinator: nextComb, sel: tok });
    nextComb = ' ';
  }
  if (!steps.length) return false;
  if (!matchSimple(el, steps[steps.length - 1].sel)) return false;
  let cur: MiniEl | null = el;
  for (let i = steps.length - 2; i >= 0; i--) {
    const comb = steps[i + 1].combinator;
    const targetSel = steps[i].sel;
    if (targetSel === ':scope') {
      if (!scopeRoot) return false;
      if (comb === '>') {
        if (cur?.parentElement !== scopeRoot) return false;
        cur = scopeRoot;
      } else {
        let p: MiniEl | null = cur?.parentElement ?? null;
        while (p && p !== scopeRoot) p = p.parentElement;
        if (p !== scopeRoot) return false;
        cur = scopeRoot;
      }
      continue;
    }
    if (comb === '>') {
      cur = cur?.parentElement ?? null;
      if (!cur || !matchSimple(cur, targetSel)) return false;
    } else {
      let p: MiniEl | null = cur?.parentElement ?? null;
      while (p && !matchSimple(p, targetSel)) p = p.parentElement;
      if (!p) return false;
      cur = p;
    }
  }
  return true;
}

function parseHtmlInto(root: MiniEl, html: string) {
  const stack: MiniEl[] = [root];
  const tokenRe = /<!--[\s\S]*?-->|<\/([a-zA-Z][a-zA-Z0-9-]*)\s*>|<([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^<>]*?)?)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(html)) !== null) {
    const parent = stack[stack.length - 1];
    if (m[5] !== undefined) {
      const txt = unescHtml(m[5]);
      if (parent.tagName === 'TEXTAREA') parent.value += txt;
      parent.appendText(txt);
    } else if (m[1]) {
      const closeTag = m[1].toUpperCase();
      for (let i = stack.length - 1; i >= 1; i--) {
        if (stack[i].tagName === closeTag) {
          stack.length = i;
          break;
        }
      }
    } else if (m[2]) {
      const tag = m[2].toLowerCase();
      const attrStr = m[3] || '';
      const selfClosing = m[4] === '/' || VOID_TAGS.has(tag);
      const el = new MiniEl(tag);
      const attrRe = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>/]+)))?/g;
      let am: RegExpExecArray | null;
      while ((am = attrRe.exec(attrStr)) !== null) {
        const key = am[1];
        const rawVal = am[2] ?? am[3] ?? am[4];
        el.setAttribute(key, rawVal !== undefined ? unescHtml(rawVal) : '');
      }
      parent.appendChild(el);
      if (!selfClosing) stack.push(el);
    }
  }
}

function installMiniDom(chatCount = 1) {
  const root = new MiniEl('html');
  const head = new MiniEl('head');
  const body = new MiniEl('body');
  root.appendChild(head);
  root.appendChild(body);
  const docListeners = new Map<string, Array<(ev: any) => void>>();

  const doc: any = {
    documentElement: root,
    head,
    body,
    activeElement: null,
    createElement: (tag: string) => new MiniEl(tag),
    getElementById: (id: string) => root.querySelector(`#${id}`),
    querySelector: (sel: string) => root.querySelector(sel),
    querySelectorAll: (sel: string) => root.querySelectorAll(sel),
    addEventListener: (ev: string, fn: (e: any) => void) => {
      const arr = docListeners.get(ev) ?? [];
      arr.push(fn);
      docListeners.set(ev, arr);
    },
    removeEventListener: (ev: string, fn: (e: any) => void) => {
      const arr = docListeners.get(ev);
      if (!arr) return;
      const i = arr.indexOf(fn);
      if (i >= 0) arr.splice(i, 1);
    },
    dispatchEvent: (ev: { type: string; key?: string }) => {
      const eventObj = {
        ...ev,
        defaultPrevented: false,
        preventDefault() { this.defaultPrevented = true; },
        stopPropagation() {},
      };
      for (const fn of [...(docListeners.get(ev.type) ?? [])]) fn(eventObj);
      return true;
    },
  };

  const win: any = {
    document: doc,
    location: { hostname: 'example.test', origin: 'https://example.test' },
    getComputedStyle: () => ({ backgroundColor: 'rgb(255, 255, 255)', color: 'rgb(24, 24, 24)', colorScheme: 'light' }),
    matchMedia: vi.fn(() => ({
      matches: false,
      media: '(prefers-color-scheme: light)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  };

  const store = new Map<string, string>();
  const extensionSettings: Record<string, any> = {};
  const chat = Array.from({ length: chatCount }, (_, i) => ({
    is_user: i % 2 === 1,
    name: i % 2 === 1 ? '玩家' : '角色',
    mes: `消息 ${i + 1}`,
  }));

  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', win);
  vi.stubGlobal('location', { hostname: 'example.test', origin: 'https://example.test' });
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
  });
  vi.stubGlobal('HTMLElement', MiniEl);
  vi.stubGlobal('Event', class MiniEvent {
    type: string;
    constructor(type: string) { this.type = type; }
  });
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (String(url).includes('/api/files/upload')) {
      return { ok: true, status: 200, json: async () => ({ path: 'user/files/canon-pack-saved.json' }), text: async () => '' };
    }
    return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
  }));
  vi.stubGlobal('SillyTavern', {
    getContext: () => ({
      chatId: 'chat-frontier-1',
      chat,
      characters: [{ name: '星港开拓录', avatar: 'frontier-card.png' }],
      characterId: 0,
      name2: '星港开拓录',
      chatMetadata: {},
      extensionSettings,
      saveSettingsDebounced: vi.fn(),
      getRequestHeaders: () => ({}),
      ConnectionManagerRequestService: { getSupportedProfiles: () => [] },
    }),
  });

  return { doc, body, extensionSettings };
}

function makeUiHarness() {
  const engine: any = {
    settings: { ...DEFAULT_SETTINGS, debug: false },
    status: { phase: 'idle', message: '', pendingCount: 0, retryIn: 0, errorKind: null },
    copilot: { phase: 'idle', message: '', proposal: null, refusals: [] },
    notices: [],
    noticeSeq: 0,
    lastTimings: null,
    lastReport: null,
    current: null,
    campaign: () => null,
    isBusy: () => false,
    pendingLeap: () => null,
    storyNow: () => 480,
    pacing: () => 'episodic',
    setPacing: vi.fn(async () => {}),
    livingWorldMode: () => 'auto',
    livingWorldUnreadCount: () => 0,
    livingWorldRevision: () => '0',
    integrationView: () => ({ topicBlocks: [] }),
    playerIdentityView: () => ({ sourceId: null, playerId: 'p1', candidates: [] }),
    originalProgress: () => ({ at: 0, total: 0 }),
    nextDock: () => null,
    leapPlan: () => ({ chapters: [] }),
    packInfo: () => ({ packId: 'demo-pack', title: '测试世界书' }),
    packMissing: () => false,
    packOutdated: () => false,
    worldView: () => ({ unchecked: [], overrides: [], additions: [], manual: [] }),
    previewPack: () => ({
      ok: true,
      summary: {
        title: '星港开拓录 · 沙盒世界',
        version: '1.0.0',
        packId: 'frontier-pack',
        hash: 'abcdef1234567890abcdef',
        coverage: 'D0 00:00 – D10 23:59',
        hardCount: 1,
        originLabel: 'Day 0 = 2026-01-01',
      },
      warnings: [],
      errors: [],
    }),
    previewEvents: () => [],
    bind: vi.fn(async () => ({ unresolved: [], pending: [], examined: 1 })),
    reconcile: vi.fn(async () => null),
    cancel: vi.fn(),
    inspector: () => ({ deviations: [] }),
    stuck: () => null,
    corrections: () => [],
    retry: vi.fn(async () => {}),
    copilotWish: vi.fn(async () => {}),
    copilotCancel: vi.fn(),
    copilotDecide: vi.fn(async () => {}),
    undoCorrection: vi.fn(async () => {}),
    graphSource: () => null,
    renderDecorations: () => [],
  };

  const host: any = {
    chatId: () => 'chat-frontier-1',
    isGroup: () => false,
    getCampaign: () => null,
    setCampaign: vi.fn(),
    save: vi.fn(async () => {}),
    readTranscript: () => [],
    sceneTracker: { status: () => ({ scene: null }) },
  };

  const settings: any = {
    ...DEFAULT_SETTINGS,
    uiLang: 'zh',
    taskProfileId: 'profile-1',
  };

  return { engine, host, settings };
}

async function flushMicrotasks(rounds = 8) {
  for (let i = 0; i < rounds; i++) {
    await new Promise((r) => setTimeout(r, 0));
  }
}

const origLocalStorage = (globalThis as any).localStorage;
afterEach(() => {
  setLang('zh');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  (globalThis as any).localStorage = origLocalStorage;
});

// ===========================================================================
// Fix 1A: world-studio.ts `进入启用向导` skips bogus discard prompt
// ===========================================================================
describe('Fix 1A: world-studio.ts 进入启用向导 after 存入历史包库', () => {
  it('closes #ce-studio and launches actions.start directly without a bogus 离开这份草稿 discard prompt', async () => {
    const { doc } = installMiniDom(1);
    const { engine, host } = makeUiHarness();
    const initialDraft = loadWorld(demoPackText);
    const refresh = vi.fn();
    const start = vi.fn();

    openWorldStudio(host, engine, {
      refresh,
      configured: () => true,
      preview: vi.fn(),
      start,
    }, initialDraft);

    const studio = doc.getElementById('ce-studio') as MiniEl;
    expect(studio).toBeTruthy();
    expect(studio.open).toBe(true);
    // Loading an initial draft marks it dirty initially.
    expect(studio.querySelector('footer span')!.textContent).toContain('草稿已更改');

    // Step 1: 检查与导出
    studio.querySelector('[data-do="publish"]')!.click();
    await flushMicrotasks();
    expect(studio.querySelector('.ws-layer')!.hidden).toBe(false);
    expect(studio.querySelector('.ws-layer h3')!.textContent).toBe('通过校验');

    // Step 2: 存入历史包库
    const saveBtn = studio.querySelectorAll('.ws-options button').find((b) => b.textContent === '存入历史包库')!;
    expect(saveBtn).toBeTruthy();
    saveBtn.click();
    await flushMicrotasks();

    expect(refresh).toHaveBeenCalledTimes(1);
    expect(studio.querySelector('.ws-layer')!.hidden).toBe(false);
    expect(studio.querySelector('.ws-layer h3')!.textContent).toBe('已存入历史包库');

    // Step 3: 进入启用向导 — MUST NOT pop `离开这份草稿`
    const bindBtn = studio.querySelectorAll('.ws-options button').find((b) => b.textContent === '进入启用向导')!;
    expect(bindBtn).toBeTruthy();
    bindBtn.click();
    await flushMicrotasks();

    expect(studio.querySelector('.ws-layer h3')!.textContent).not.toBe('离开这份草稿');
    expect(studio.open).toBe(false);
    expect(doc.getElementById('ce-studio')).toBeNull();
    expect(start).toHaveBeenCalledTimes(1);
    expect(typeof start.mock.calls[0][0]).toBe('string');
    expect(start.mock.calls[0][0].length).toBeGreaterThan(20);
  });

  it('clears dirty after saving to library so closing #ce-studio afterwards also skips bogus discard prompt', async () => {
    const { doc } = installMiniDom(1);
    const { engine, host } = makeUiHarness();
    const initialDraft = loadWorld(demoPackText);

    openWorldStudio(host, engine, {
      refresh: vi.fn(),
      configured: () => true,
      preview: vi.fn(),
      start: vi.fn(),
    }, initialDraft);

    const studio = doc.getElementById('ce-studio') as MiniEl;
    studio.querySelector('[data-do="publish"]')!.click();
    await flushMicrotasks();
    studio.querySelectorAll('.ws-options button').find((b) => b.textContent === '存入历史包库')!.click();
    await flushMicrotasks();

    // Dismiss the "已存入历史包库" sheet and click the close button.
    studio.querySelector('[data-action="back"]')!.click();
    await flushMicrotasks();
    studio.querySelector('[data-do="close"]')!.click();
    await flushMicrotasks();

    expect(studio.open).toBe(false);
    expect(doc.getElementById('ce-studio')).toBeNull();
  });

  it('still protects genuinely unsaved edits when closing without saving to library', async () => {
    const { doc } = installMiniDom(1);
    const { engine, host } = makeUiHarness();
    const initialDraft = loadWorld(demoPackText);

    openWorldStudio(host, engine, {
      refresh: vi.fn(),
      configured: () => true,
      preview: vi.fn(),
      start: vi.fn(),
    }, initialDraft);

    const studio = doc.getElementById('ce-studio') as MiniEl;
    studio.querySelector('[data-do="close"]')!.click();
    await flushMicrotasks();

    expect(studio.open).toBe(true);
    expect(studio.querySelector('.ws-layer')!.hidden).toBe(false);
    expect(studio.querySelector('.ws-layer h3')!.textContent).toBe('离开这份草稿');
  });
});

// ===========================================================================
// Fix 1B: ui.ts `openBindWizard` closes top-layer setup dialogs
// ===========================================================================
describe('Fix 1B: openBindWizard closes top-layer setup dialogs so #ce-binding is unobstructed', () => {
  it('closes open #ce-studio, #ce-atlas (via clean [data-do="close"]), and #ce-hub while keeping singleton #ce-hub in DOM', () => {
    const { doc, body } = installMiniDom(1);
    const { engine, host, settings } = makeUiHarness();
    mountUi(engine, host, () => settings, () => null);

    // #ce-hub (singleton created by mountUi) is open
    const hub = doc.getElementById('ce-hub') as MiniEl;
    expect(hub).toBeTruthy();
    hub.showModal();
    expect(hub.open).toBe(true);

    // #ce-atlas is open with a clean [data-do="close"] handler (like atlas-ui.ts)
    const atlas = doc.createElement('dialog') as MiniEl;
    atlas.id = 'ce-atlas';
    atlas.innerHTML = '<header><button data-do="close">关闭</button></header>';
    const atlasCleanClose = vi.fn(() => { atlas.close(); atlas.remove(); });
    atlas.onclick = (ev: any) => {
      if (ev.target?.closest?.('[data-do="close"]')) atlasCleanClose();
    };
    body.appendChild(atlas);
    atlas.showModal();

    // #ce-studio is also open
    const studio = doc.createElement('dialog') as MiniEl;
    studio.id = 'ce-studio';
    const studioOnClose = vi.fn();
    studio.onclose = studioOnClose;
    body.appendChild(studio);
    studio.showModal();

    openBindWizard(demoPackText);

    // All top-layer setup dialogs are closed; #ce-binding is mounted and unobstructed
    expect(studioOnClose).toHaveBeenCalledTimes(1);
    expect(studio.open).toBe(false);
    expect(doc.getElementById('ce-studio')).toBeNull();

    expect(atlasCleanClose).toHaveBeenCalledTimes(1);
    expect(atlas.open).toBe(false);
    expect(doc.getElementById('ce-atlas')).toBeNull();

    expect(hub.open).toBe(false);
    expect(doc.getElementById('ce-hub')).toBe(hub); // singleton kept in DOM

    const binding = doc.getElementById('ce-binding') as MiniEl;
    expect(binding).toBeTruthy();
    expect(doc.querySelector('dialog[open]')).toBeNull();

    // Escape now dismisses #ce-binding cleanly (no blocking dialog[open])
    doc.dispatchEvent({ type: 'keydown', key: 'Escape' });
    expect(doc.getElementById('ce-binding')).toBeNull();
  });

  it('falls back to dialog.close() and remove() for non-running #ce-atlas if [data-do="close"] does not close it', () => {
    const { doc, body } = installMiniDom(1);
    const { engine, host, settings } = makeUiHarness();
    mountUi(engine, host, () => settings, () => null);

    const atlas = doc.createElement('dialog') as MiniEl;
    atlas.id = 'ce-atlas';
    atlas.innerHTML = '<header><button data-do="close">关闭</button></header>';
    // Simulate dirty guard preventing [data-do="close"] from immediately closing
    const atlasOnClose = vi.fn();
    atlas.onclose = atlasOnClose;
    body.appendChild(atlas);
    atlas.showModal();

    openBindWizard(demoPackText);

    expect(atlasOnClose).toHaveBeenCalledTimes(1);
    expect(atlas.open).toBe(false);
    expect(doc.getElementById('ce-atlas')).toBeNull();
    expect(doc.getElementById('ce-binding')).toBeTruthy();
    expect(doc.querySelector('dialog[open]')).toBeNull();
  });

  it('folds a running #ce-atlas (.at-live) out of Top Layer without destroying it, and leaves folded #ce-atlas untouched', () => {
    const { doc, body } = installMiniDom(1);
    const { engine, host, settings } = makeUiHarness();
    mountUi(engine, host, () => settings, () => null);

    const atlas = doc.createElement('dialog') as MiniEl;
    atlas.id = 'ce-atlas';
    atlas.classList.add('at-live');
    atlas.innerHTML = '<header><button data-do="close">收起</button></header>';
    const foldedSpy = vi.fn(() => { atlas.close(); });
    atlas.onclick = (ev: any) => {
      if (ev.target?.closest?.('[data-do="close"]')) foldedSpy();
    };
    body.appendChild(atlas);
    atlas.showModal();

    openBindWizard(demoPackText);

    expect(foldedSpy).toHaveBeenCalledTimes(1);
    expect(atlas.open).toBe(false);
    expect(doc.getElementById('ce-atlas')).toBe(atlas); // running atlas preserved (folded)
    expect(doc.getElementById('ce-binding')).toBeTruthy();
    expect(doc.querySelector('dialog[open]')).toBeNull();

    // Calling openBindWizard again while atlas is already folded (open === false) leaves it untouched
    atlas.classList.remove('at-live');
    openBindWizard(demoPackText);
    expect(doc.getElementById('ce-atlas')).toBe(atlas);
    expect(atlas.open).toBe(false);
  });

  it('completes the full multi-dialog flow (#ce-atlas + #ce-studio -> 存入历史包库 -> 进入启用向导 -> unobstructed #ce-binding)', async () => {
    const { doc, body } = installMiniDom(1);
    const { engine, host, settings } = makeUiHarness();
    mountUi(engine, host, () => settings, () => null);

    // Simulate #ce-atlas still open in Top Layer when #ce-studio transitions into openBindWizard
    const atlas = doc.createElement('dialog') as MiniEl;
    atlas.id = 'ce-atlas';
    atlas.innerHTML = '<header><button data-do="close">关闭</button></header>';
    atlas.onclick = (ev: any) => {
      if (ev.target?.closest?.('[data-do="close"]')) { atlas.close(); atlas.remove(); }
    };
    body.appendChild(atlas);
    atlas.showModal();

    openWorldStudio(host, engine, {
      refresh: vi.fn(),
      configured: () => true,
      preview: vi.fn(),
      start: openBindWizard,
    }, loadWorld(demoPackText));

    const studio = doc.getElementById('ce-studio') as MiniEl;
    expect(studio.open).toBe(true);
    expect(atlas.open).toBe(true);

    studio.querySelector('[data-do="publish"]')!.click();
    await flushMicrotasks();
    studio.querySelectorAll('.ws-options button').find((b) => b.textContent === '存入历史包库')!.click();
    await flushMicrotasks();
    studio.querySelectorAll('.ws-options button').find((b) => b.textContent === '进入启用向导')!.click();
    await flushMicrotasks();

    expect(doc.getElementById('ce-studio')).toBeNull();
    expect(doc.getElementById('ce-atlas')).toBeNull();
    expect(doc.querySelector('dialog[open]')).toBeNull();
    expect(doc.getElementById('ce-binding')).toBeTruthy();
  });
});

// ===========================================================================
// Fix 2: story.ts lowercase MVU <update>...<json_patch>...</json_patch>...</update>
// ===========================================================================
describe('Fix 2: lowercase MVU <update><update_analysis>...<json_patch>...</json_patch></update> stripping', () => {
  const mvuLowerBlock = [
    '<update>',
    '<update_analysis>',
    '1. 角色完成了光学实验记录，推进 15 分钟。',
    '2. 信任度从 12 上升至 14。',
    '</update_analysis>',
    '<json_patch>',
    '[{"op":"replace","path":"/时间","value":"18:15"},{"op":"replace","path":"/好感/主角","value":14}]',
    '</json_patch>',
    '</update>',
  ].join('\n');

  it('strips trailing lowercase <update> MVU footer containing <json_patch> in storyForReview and storyForRetainedReview', () => {
    const prose = '她合上实验记录本，抬眼望向窗外渐暗的天色。';
    const raw = `${prose}\n\n${mvuLowerBlock}`;

    expect(storyForReview(raw)).toBe(prose);
    expect(storyForRetainedReview(raw)).toBe(prose);
    expect(detectExtraWrapperTags(raw)).toEqual([]);

    // With trailing <selection> and <StatusPlaceHolderImpl/>
    const options = '<selection><font>继续实验</font></selection>';
    expect(storyForReview(`${prose}${mvuLowerBlock}${options}<StatusPlaceHolderImpl/>`)).toBe(`${prose}${options}`);

    // With <story_scene> wrapper + trailing lowercase <update>
    const sceneRaw = `<story_scene><locator>实验室 18:15</locator>${prose}</story_scene>\n${mvuLowerBlock}\n<StatusPlaceHolderImpl/>`;
    expect(storyForReview(sceneRaw)).toBe(`实验室 18:15\n${prose}`);
    expect(storyForRetainedReview(sceneRaw)).toContain(prose);
    expect(storyForRetainedReview(sceneRaw)).not.toContain('<update>');
    expect(storyForRetainedReview(sceneRaw)).not.toContain('json_patch');

    // Case-insensitive tags
    const mixedCase = `${prose}\n<Update><UPDATE_ANALYSIS>check</UPDATE_ANALYSIS><JSON_Patch>[]</JSON_Patch></Update>`;
    expect(storyForReview(mixedCase)).toBe(prose);
    expect(storyForRetainedReview(mixedCase)).toBe(prose);

    // Retained reply with trailing HTML comment after </update>
    const retainedWithComment = `${prose}\n${mvuLowerBlock}\n<!-- 累计:3/500 -->`;
    expect(storyForRetainedReview(retainedWithComment)).toBe(prose);
  });

  it('preserves ordinary prose <update> blocks that do NOT contain <json_patch>', () => {
    const plainUpdate = '她翻开桌上的公告栏：\n<update>实验室将于明早八点进行设备检修。</update>';
    expect(storyForReview(plainUpdate)).toBe(plainUpdate);
    expect(storyForRetainedReview(plainUpdate)).toBe(plainUpdate);

    const analysisOnly = '她思索片刻。\n<update><update_analysis>仅有分析但没有补丁标签</update_analysis></update>';
    expect(storyForReview(analysisOnly)).toBe(analysisOnly);
    expect(storyForRetainedReview(analysisOnly)).toBe(analysisOnly);

    // Ordinary <update> inside <story_scene> stays intact when unwrapping <story_scene>
    const sceneWithProseUpdate = '<story_scene>她读完纸条上的<update>今日值班表</update>后点了点头。</story_scene>';
    expect(storyForReview(sceneWithProseUpdate)).toBe('她读完纸条上的<update>今日值班表</update>后点了点头。');
  });

  it.each([
    ['non-trailing lowercase MVU block', `正文\n${mvuLowerBlock}\n后续正文`],
    ['non-trailing lowercase MVU after <story_scene>', `<story_scene>正文</story_scene>${mvuLowerBlock}后续正文`],
    ['unclosed lowercase MVU block', '<story_scene>正文</story_scene><update><json_patch>[{"op":"replace"'],
    ['empty prose before lowercase MVU block', mvuLowerBlock],
    ['earlier <update> before trailing MVU block', `前文<update>旧通知</update>正文\n${mvuLowerBlock}`],
    ['smuggled <story_scene> inside <update>', '正文<update><story_scene>夹带</story_scene><json_patch>[]</json_patch></update>'],
  ])('keeps malformed or non-trailing MVU block untouched (%s)', (_label, raw) => {
    expect(storyForReview(raw)).toBe(raw);
  });

  it('keeps classic <UpdateVariable><JSONPatch> behavior intact and reserves update_analysis / json_patch in validAlias', () => {
    const classic = '<UpdateVariable><JSONPatch>[]</JSONPatch></UpdateVariable>';
    const options = '<selection><font>走</font></selection>';
    expect(storyForReview(`正文${classic}${options}<StatusPlaceHolderImpl/>`)).toBe(`正文${options}`);
    expect(storyForReview(`正文${classic}正文二`)).toBe(`正文${classic}正文二`);

    expect(validAlias('update_analysis')).toBe(false);
    expect(validAlias('UPDATE_ANALYSIS')).toBe(false);
    expect(validAlias('json_patch')).toBe(false);
    expect(validAlias('JSON_Patch')).toBe(false);
    expect(validAlias('story_body')).toBe(true);
  });

  it('prevents false-positive engine_label_leak repair during a real engine turn while preserving full original MVU reply', async () => {
    const demo = JSON.parse(demoPackText);
    demo.coverage.start = { day: -10, minute: 0 };
    demo.initial_state.at = demo.coverage.start;

    const x = makeEngine({ maxRepairs: 2 });
    Object.assign(x.host, { reviewText: StHost.prototype.reviewText });
    await x.engine.bind(JSON.stringify(demo), { startTick: tick(1, 8), mode: 'new' });
    await x.engine.reconcile('start', { allowModel: true });
    x.model.calls.length = 0;

    const prose = '铃声在雾气弥漫的码头响起，她放下手中的铜制仪器。';
    const rawReply = `${prose}\n\n${mvuLowerBlock}`;
    x.host.addUser('我查看仪器读数。');
    x.model.draft(rawReply);
    x.model.on('evaluate', (i) => /<update>|<update_analysis>|<json_patch>/i.test(i.candidate), {
      decision: 'repair',
      violations: [{ code: 'engine_label_leak', quote: '<update>', detail: 'MVU footer leaked into evaluate' }],
    });

    expect(await x.engine.runOperation('normal')).toBe(true);
    expect(x.model.tasks('draft')).toHaveLength(1);
    expect(x.model.tasks('evaluate')).toHaveLength(1);
    expect(x.model.tasks('evaluate')[0].input.candidate).toBe(prose);
    expect(x.host.persisted.chat.at(-1)?.text).toBe(rawReply);
    expect(x.engine.lastTrace!.attempts[0].candidateHash).toBe(sha256(rawReply));
  });
});
