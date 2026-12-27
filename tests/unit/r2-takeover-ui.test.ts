import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { transform } from 'esbuild';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, setLang } from '../../src/core';
import {
  LEGACY_TAKEOVER_THRESHOLD,
  estimateLegacyBackfillCalls,
  mountUi,
  openBindWizard,
  shouldShowTakeoverScope,
} from '../../src/hosts/sillytavern/ui';
import { ROOT } from './helpers';

// ---------------------------------------------------------------------------
// Minimal DOM harness (matching r1-host-ui-safety.test.ts)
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
  title = '';
  checked = false;
  selected = false;
  disabled = false;
  hidden = false;
  open = false;
  isConnected = true;
  scrollTop = 0;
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
    else if (k === 'value') this.value = s;
    else if (k === 'title') this.title = s;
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

function matchDescendant(el: MiniEl, sel: string, root: MiniEl | null): boolean {
  const parts = sel.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return false;
  if (!matchSimple(el, parts[parts.length - 1])) return false;
  let cur = el.parentElement;
  for (let i = parts.length - 2; i >= 0; i--) {
    if (parts[i] === '>') {
      i -= 1;
      if (!cur || !matchSimple(cur, parts[i])) return false;
      cur = cur.parentElement;
      continue;
    }
    let found = false;
    while (cur && cur !== root) {
      if (matchSimple(cur, parts[i])) { found = true; cur = cur.parentElement; break; }
      cur = cur.parentElement;
    }
    if (!found) return false;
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
      parent.appendText(unescHtml(m[5]));
      continue;
    }
    if (m[1]) {
      const closing = m[1].toUpperCase();
      for (let i = stack.length - 1; i >= 1; i--) {
        if (stack[i].tagName === closing) {
          if (closing === 'SELECT') {
            const sel = stack[i].options.find((o) => o.selected) || stack[i].options[0];
            if (sel && !stack[i].value) stack[i].value = sel.value;
          }
          stack.length = i;
          break;
        }
      }
      continue;
    }
    if (m[2]) {
      const tag = m[2].toLowerCase();
      const el = new MiniEl(tag);
      const attrStr = m[3] || '';
      const attrRe = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
      let am: RegExpExecArray | null;
      while ((am = attrRe.exec(attrStr)) !== null) {
        const val = am[2] ?? am[3] ?? am[4] ?? '';
        el.setAttribute(am[1], unescHtml(val));
      }
      parent.appendChild(el);
      if (!m[4] && !VOID_TAGS.has(tag)) stack.push(el);
    }
  }
}

function makeChatMessages(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    is_user: i % 2 === 1,
    mes: `第 ${i + 1} 楼测试消息。`,
  }));
}

function installMiniDom(chatCount: number) {
  const head = new MiniEl('head');
  const body = new MiniEl('body');
  const docEl = new MiniEl('html');
  docEl.append(head, body);
  const sendForm = new MiniEl('form');
  sendForm.id = 'send_form';
  const sendTextarea = new MiniEl('textarea');
  sendTextarea.id = 'send_textarea';
  sendForm.append(sendTextarea);
  const extSettings = new MiniEl('div');
  extSettings.id = 'extensions_settings';
  body.append(sendForm, extSettings);

  const docListeners = new Map<string, Set<(ev: any) => void>>();
  const doc: any = {
    head,
    body,
    documentElement: docEl,
    hidden: false,
    activeElement: null,
    createElement: (tag: string) => new MiniEl(tag),
    getElementById: (id: string) => head.querySelector('#' + id) ?? body.querySelector('#' + id),
    querySelector: (sel: string) => body.querySelector(sel) ?? head.querySelector(sel),
    querySelectorAll: (sel: string) => [...body.querySelectorAll(sel), ...head.querySelectorAll(sel)],
    addEventListener: vi.fn((ev: string, fn: (e: any) => void) => {
      const s = docListeners.get(ev) ?? new Set();
      s.add(fn);
      docListeners.set(ev, s);
    }),
    removeEventListener: vi.fn((ev: string, fn: (e: any) => void) => {
      docListeners.get(ev)?.delete(fn);
    }),
    dispatchKeydown(key: string) {
      const ev = {
        type: 'keydown',
        key,
        defaultPrevented: false,
        preventDefault() { this.defaultPrevented = true; },
        stopPropagation() {},
      };
      for (const fn of [...(docListeners.get('keydown') ?? [])]) fn(ev);
      return ev;
    },
    keydownCount: () => docListeners.get('keydown')?.size ?? 0,
  };

  const win: any = {
    innerWidth: 1440,
    innerHeight: 900,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    setInterval: vi.fn(() => 1),
    clearInterval: vi.fn(),
    getComputedStyle: vi.fn(() => ({
      backgroundColor: 'rgb(20, 22, 28)',
      color: 'rgb(230, 234, 242)',
      getPropertyValue: () => '',
    })),
    matchMedia: vi.fn(() => ({
      matches: false,
      media: '(prefers-color-scheme: light)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  };

  const store = new Map<string, string>();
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
  vi.stubGlobal('SillyTavern', {
    getContext: () => ({
      chatId: `chat-legacy-${chatCount}`,
      chat: makeChatMessages(chatCount),
      characters: [{ name: '测试角色', avatar: 'legacy-test-card.png' }],
      characterId: 0,
      name2: '测试角色',
      chatMetadata: {},
      extensionSettings: {},
      saveSettingsDebounced: vi.fn(),
      ConnectionManagerRequestService: { getSupportedProfiles: () => [] },
    }),
  });

  return { doc, body };
}

function makeHarness(chatCount: number, overrides?: {
  reconcile?: ReturnType<typeof vi.fn>;
  cancel?: ReturnType<typeof vi.fn>;
}) {
  let boundCampaign: any = null;
  const cancel = overrides?.cancel ?? vi.fn();
  const bind = vi.fn(async (_text: string, opts: any) => {
    boundCampaign = {
      enabled: true,
      sessionId: 'ses-takeover',
      chatId: `chat-legacy-${chatCount}`,
      branchId: 'br-takeover',
      packVersion: '1.0.0',
      packHash: 'hash-takeover',
      transcriptFingerprint: 'fp-takeover',
      manifest: [],
      binding: {
        startTick: opts.startTick,
        startLabel: '2026-12-01 08:00',
        originDate: opts.originDate ?? { y: 2026, m: 12, d: 1 },
        takeoverScope: opts.takeoverScope,
      },
      recoveryState: { status: 'ok' },
      uiPreferences: { spoilers: false },
      worldSettings: { overrides: [] },
    };
    return { unresolved: [], pending: [], examined: chatCount };
  });
  const reconcile = overrides?.reconcile ?? vi.fn(async () => null);

  const engine: any = {
    settings: { ...DEFAULT_SETTINGS, debug: false },
    status: { phase: 'idle', message: '', pendingCount: 0, retryIn: 0, errorKind: null },
    copilot: { phase: 'idle', message: '', proposal: null, refusals: [] },
    notices: [],
    noticeSeq: 0,
    lastTimings: null,
    lastReport: null,
    current: null,
    campaign: () => boundCampaign,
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
    packInfo: () => ({ packId: 'test-pack', title: '测试世界书' }),
    packMissing: () => false,
    packOutdated: () => false,
    worldView: () => ({ unchecked: [], overrides: [], additions: [], manual: [] }),
    previewPack: () => ({
      ok: true,
      summary: {
        title: '测试世界书',
        version: '1.0.0',
        packId: 'test-pack',
        hash: 'abcdef1234567890',
        coverage: 'D0 00:00 – D10 23:59',
        hardCount: 3,
        originLabel: 'Day 0 = 2026-12-01',
      },
      warnings: [],
      errors: [],
    }),
    previewEvents: () => [],
    bind,
    reconcile,
    cancel,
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
    chatId: () => `chat-legacy-${chatCount}`,
    isGroup: () => false,
    getCampaign: () => boundCampaign,
    setCampaign: (c: any) => { boundCampaign = c; },
    save: vi.fn(async () => {}),
    readTranscript: () => [],
    sceneTracker: { status: () => ({ scene: null }) },
  };

  const settings: any = {
    ...DEFAULT_SETTINGS,
    uiLang: 'zh',
    taskProfileId: '__chat__',
  };

  return { engine, host, settings, bind, reconcile, cancel };
}

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function checkBalancedBraces(css: string): { depth: number; minDepth: number } {
  const clean = stripCssComments(css);
  let depth = 0;
  let minDepth = 0;
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quote) {
      if (ch === '\\') { i++; continue; }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth < minDepth) minDepth = depth;
    }
  }
  return { depth, minDepth };
}

const origLocalStorage = (globalThis as any).localStorage;
afterEach(() => {
  setLang('zh');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  (globalThis as any).localStorage = origLocalStorage;
});

// ===========================================================================
// 1. Pure Helpers
// ===========================================================================
describe('R2 Takeover UI: pure helpers', () => {
  it('shows a choice for every nonempty story', () => {
    expect(LEGACY_TAKEOVER_THRESHOLD).toBe(0);
    expect(shouldShowTakeoverScope(-5)).toBe(false);
    expect(shouldShowTakeoverScope(0)).toBe(false);
    expect(shouldShowTakeoverScope(1)).toBe(true);
    expect(shouldShowTakeoverScope(15)).toBe(true);
    expect(shouldShowTakeoverScope(20)).toBe(true);
    expect(shouldShowTakeoverScope(Number.NaN)).toBe(false);

    expect(shouldShowTakeoverScope(21)).toBe(true);
    expect(shouldShowTakeoverScope(357)).toBe(true);
    expect(shouldShowTakeoverScope(715)).toBe(true);
  });

  it('estimateLegacyBackfillCalls computes bounded call estimates for 0, 10, 20, 357, 543, and 715 floors', () => {
    expect(estimateLegacyBackfillCalls(0)).toEqual({ min: 0, typical: 0 });
    expect(estimateLegacyBackfillCalls(-10)).toEqual({ min: 0, typical: 0 });
    expect(estimateLegacyBackfillCalls(Number.NaN)).toEqual({ min: 0, typical: 0 });

    const e10 = estimateLegacyBackfillCalls(10);
    expect(e10).toEqual({ min: 15, typical: 22 });

    const e20 = estimateLegacyBackfillCalls(20);
    expect(e20).toEqual({ min: 30, typical: 40 });

    const e357 = estimateLegacyBackfillCalls(357);
    expect(e357).toEqual({ min: 536, typical: 647 });
    expect(e357.typical).toBeGreaterThan(e357.min);

    const e543 = estimateLegacyBackfillCalls(543);
    expect(e543).toEqual({ min: 815, typical: 981 });
    expect(e543.min).toBeGreaterThan(e357.min);

    const e715 = estimateLegacyBackfillCalls(715);
    expect(e715).toEqual({ min: 1073, typical: 1291 });
    expect(e715.min).toBeGreaterThan(e543.min);
  });
});

// ===========================================================================
// 2. #ce-binding DOM Behavior (Long Chat vs Short Chat)
// ===========================================================================
describe('R2 Takeover UI: #ce-binding takeover scope selector DOM behavior', () => {
  it.each(['','missing'])('never binds, bills or overwrites the save without a known analysis profile (%s)',async(id)=>{
    const { body } = installMiniDom(4);
    const { engine, host, settings, bind, reconcile } = makeHarness(4);
    settings.taskProfileId=id;
    mountUi(engine,host,()=>settings,()=>null);
    openBindWizard('{}');
    const dlg=body.querySelector('#ce-binding')!;
    dlg.querySelector('[data-takeover-card="full"]')!.click();
    dlg.querySelector('.canon-confirm')!.click();
    await Promise.resolve();
    expect(dlg.querySelector('.canon-wizard-status')!.textContent).toContain('分析连接');
    expect(bind).not.toHaveBeenCalled();
    expect(reconcile).not.toHaveBeenCalled();
  });

  it('requires a fresh preview after a same-length edit, card switch toggle, or connection change',()=>{
    const { body } = installMiniDom(4);
    const { engine,host,settings,bind,reconcile } = makeHarness(4);
    const ctx=(globalThis as any).SillyTavern.getContext();
    const entry={id:1,enabled:true,comment:'甲',content:'开始'};
    ctx.characters[0].data={character_book:{entries:[entry]}};
    vi.stubGlobal('SillyTavern',{getContext:()=>ctx});
    mountUi(engine,host,()=>settings,()=>null);
    openBindWizard('{}');
    const dlg=body.querySelector('#ce-binding')!;
    const check=()=>dlg.querySelector('.canon-confirm')!.click();
    const status=()=>dlg.querySelector('.canon-wizard-status')!.textContent;
    const original=ctx.chat[1].mes;
    ctx.chat[1].mes='变'+original.slice(1);
    check();
    expect(status()).toContain('重新打开预览');
    ctx.chat[1].mes=original;
    entry.enabled=false;
    check();
    expect(status()).toContain('重新打开预览');
    entry.enabled=true;
    settings.taskProfileId='';
    check();
    expect(status()).toContain('分析连接');
    expect(bind).not.toHaveBeenCalled();
    expect(reconcile).not.toHaveBeenCalled();
  });

  it('defaults to latest on a 357-floor chat, shows reassuring 0-call notice, and calls E.bind with takeoverScope="latest"', async () => {
    const { body } = installMiniDom(357);
    const { engine, host, settings, bind, reconcile } = makeHarness(357);
    mountUi(engine, host, () => settings, () => null);

    openBindWizard('{}');
    const modalEl = body.querySelector('#ce-binding')!;
    expect(modalEl).toBeTruthy();

    const box = modalEl.querySelector('.ce-takeover-box')!;
    expect(box).toBeTruthy();

    const radios = box.querySelectorAll('input[name="ce-takeover-scope"]');
    expect(radios).toHaveLength(3);
    expect(radios.map((r) => r.value)).toEqual(['latest', 'recent', 'full']);
    expect(radios[0].checked).toBe(true);
    expect(radios[1].checked).toBe(false);
    expect(radios[2].checked).toBe(false);

    // Recommended badge + baseline copy
    const latestCard = box.querySelector('[data-takeover-card="latest"]')!;
    expect(latestCard.classList.contains('is-selected')).toBe(true);
    expect(latestCard.textContent).toContain('仅从当前最新楼层起跑');
    expect(latestCard.textContent).toContain('推荐');
    expect(latestCard.textContent).toContain('0 历史回填调用');
    expect(latestCard.textContent).toContain('357');

    // Recent input starts disabled while latest is chosen
    const recentInput = box.querySelector('[data-takeover-recent]')!;
    expect(recentInput.disabled).toBe(true);
    expect(recentInput.value).toBe('20');
    expect(recentInput.getAttribute('min')).toBe('1');
    expect(recentInput.getAttribute('max')).toBe('356');

    // Notice banner never contradicts latest selection
    const notice = modalEl.querySelector('[data-bind-notice]')!;
    expect(notice.textContent).toContain('仅从最新楼层起跑');
    expect(notice.textContent).toContain('0 历史回填模型调用');
    expect(notice.classList.contains('is-safe')).toBe(true);
    expect(notice.textContent).not.toContain('可能产生多次模型费用');

    // Confirm bind passes takeoverScope: 'latest' and omits takeoverRecentCount
    modalEl.querySelector('.canon-confirm')!.click();
    await vi.waitFor(() => { expect(bind).toHaveBeenCalledTimes(1); });
    const opts = bind.mock.calls[0][1];
    expect(opts.mode).toBe('existing');
    expect(opts.takeoverScope).toBe('latest');
    expect('takeoverRecentCount' in opts).toBe(false);
    await vi.waitFor(() => { expect(reconcile).toHaveBeenCalledWith('binding', {allowModel:false}); });
  });

  it('switches to recent, enables input, clicks 10 preset, updates estimate/notice, and calls E.bind with takeoverScope="recent" & takeoverRecentCount=10', async () => {
    const { body } = installMiniDom(357);
    const { engine, host, settings, bind } = makeHarness(357);
    mountUi(engine, host, () => settings, () => null);

    openBindWizard('{}');
    const modalEl = body.querySelector('#ce-binding')!;
    const box = modalEl.querySelector('.ce-takeover-box')!;
    const recentRadio = box.querySelector('input[name="ce-takeover-scope"][value="recent"]')!;
    const recentInput = box.querySelector('[data-takeover-recent]')!;
    const recentEst = box.querySelector('[data-takeover-recent-est]')!;
    const preset10 = box.querySelector('[data-takeover-preset="10"]')!;
    const preset20 = box.querySelector('[data-takeover-preset="20"]')!;
    const notice = modalEl.querySelector('[data-bind-notice]')!;

    // Switch to recent radio
    recentRadio.checked = true;
    recentRadio.dispatchEvent('change');
    expect(recentInput.disabled).toBe(false);
    expect(preset20.classList.contains('is-active')).toBe(true);
    expect(recentEst.textContent).toContain('30–40');
    expect(notice.textContent).toContain('最近 20 楼');

    // Click "最近 10 楼" preset
    preset10.click();
    expect(recentInput.value).toBe('10');
    expect(preset10.classList.contains('is-active')).toBe(true);
    expect(preset10.getAttribute('aria-pressed')).toBe('true');
    expect(preset20.classList.contains('is-active')).toBe(false);
    const est10 = estimateLegacyBackfillCalls(10);
    expect(recentEst.textContent).toContain(`${est10.min}–${est10.typical}`);
    expect(notice.textContent).toContain('最近 10 楼');
    expect(notice.textContent).toContain(`${est10.min}–${est10.typical}`);
    expect(box.querySelector('[data-takeover-recent-n]')!.textContent).toBe('10');

    // Confirm bind passes takeoverScope: 'recent' and takeoverRecentCount: 10
    modalEl.querySelector('.canon-confirm')!.click();
    await vi.waitFor(() => { expect(bind).toHaveBeenCalledTimes(1); });
    const opts = bind.mock.calls[0][1];
    expect(opts.takeoverScope).toBe('recent');
    expect(opts.takeoverRecentCount).toBe(10);
  });

  it('clamps custom numeric recent input and updates live cost estimate dynamically', async () => {
    const { body } = installMiniDom(357);
    const { engine, host, settings, bind } = makeHarness(357);
    mountUi(engine, host, () => settings, () => null);

    openBindWizard('{}');
    const modalEl = body.querySelector('#ce-binding')!;
    const box = modalEl.querySelector('.ce-takeover-box')!;
    const recentRadio = box.querySelector('input[name="ce-takeover-scope"][value="recent"]')!;
    const recentInput = box.querySelector('[data-takeover-recent]')!;
    const recentEst = box.querySelector('[data-takeover-recent-est]')!;

    recentRadio.checked = true;
    recentRadio.dispatchEvent('change');

    // Over-max value clamps cleanly to chatLen - 1 (356)
    recentInput.value = '9999';
    recentInput.dispatchEvent('change');
    expect(recentInput.value).toBe('356');
    const est356 = estimateLegacyBackfillCalls(356);
    expect(recentEst.textContent).toContain(`${est356.min}–${est356.typical}`);

    // Confirm bind passes clamped 356
    modalEl.querySelector('.canon-confirm')!.click();
    await vi.waitFor(() => { expect(bind).toHaveBeenCalledTimes(1); });
    expect(bind.mock.calls[0][1].takeoverScope).toBe('recent');
    expect(bind.mock.calls[0][1].takeoverRecentCount).toBe(356);
  });

  it('switches to full, displays high-call warning badge and banner, and calls E.bind with takeoverScope="full"', async () => {
    const { body } = installMiniDom(357);
    const { engine, host, settings, bind } = makeHarness(357);
    mountUi(engine, host, () => settings, () => null);

    openBindWizard('{}');
    const modalEl = body.querySelector('#ce-binding')!;
    const box = modalEl.querySelector('.ce-takeover-box')!;
    const fullRadio = box.querySelector('input[name="ce-takeover-scope"][value="full"]')!;
    const warnBadge = box.querySelector('.ce-takeover-warn')!;
    const recentInput = box.querySelector('[data-takeover-recent]')!;
    const notice = modalEl.querySelector('[data-bind-notice]')!;

    const est357 = estimateLegacyBackfillCalls(357);
    expect(warnBadge).toBeTruthy();
    expect(warnBadge.textContent).toContain('高调用警示');
    expect(warnBadge.textContent).toContain(`${est357.min}–${est357.typical}`);

    fullRadio.checked = true;
    fullRadio.dispatchEvent('change');
    expect(box.querySelector('[data-takeover-card="full"]')!.classList.contains('is-selected')).toBe(true);
    expect(recentInput.disabled).toBe(true);
    expect(notice.classList.contains('err')).toBe(true);
    expect(notice.textContent).toContain('高调用警示');
    expect(notice.textContent).toContain(`${est357.min}–${est357.typical}`);

    modalEl.querySelector('.canon-confirm')!.click();
    await vi.waitFor(() => { expect(bind).toHaveBeenCalledTimes(1); });
    const opts = bind.mock.calls[0][1];
    expect(opts.takeoverScope).toBe('full');
    expect('takeoverRecentCount' in opts).toBe(false);
  });

  it.each([0, 1, 2, 5, 6, 15, 20, 21])('defaults to zero calls at %i messages', async n => {
    const { body } = installMiniDom(n);
    const { engine, host, settings, bind, reconcile } = makeHarness(n);
    mountUi(engine, host, () => settings, () => null);
    openBindWizard('{}');
    const modalEl = body.querySelector('#ce-binding')!;
    expect(modalEl.querySelectorAll('input[name="ce-takeover-scope"]').length).toBe(!n ? 0 : n === 1 ? 2 : 3);
    modalEl.querySelector('.canon-confirm')!.click();
    await vi.waitFor(() => expect(reconcile).toHaveBeenCalledWith('binding', {allowModel:false}));
    expect(bind.mock.calls[0][1].mode).toBe(n ? 'existing' : 'new');
    expect(bind.mock.calls[0][1].takeoverScope).toBe(n ? 'latest' : undefined);
  });

  it.each([false, true])('one message requires an explicit opt in, player=%s', async player => {
    const { body } = installMiniDom(1);
    const c = (globalThis as any).SillyTavern.getContext();
    c.chat[0].is_user = player;
    vi.stubGlobal('SillyTavern', {getContext: () => c});
    const { engine, host, settings, bind, reconcile } = makeHarness(1);
    mountUi(engine, host, () => settings, () => null);
    openBindWizard('{}');
    const el = body.querySelector('#ce-binding')!;
    const full = el.querySelector('[data-takeover-card="full"]')!;
    expect(full.textContent).toContain(player ? '玩家消息' : '角色开场白');
    expect(full.textContent).toContain(player ? '约 1 次' : '约 2 次');
    expect(reconcile).not.toHaveBeenCalled();
    full.click();
    el.querySelector('.canon-confirm')!.click();
    await vi.waitFor(() => expect(reconcile).toHaveBeenCalledWith('binding', {allowModel:true}));
    expect(bind.mock.calls[0][1].takeoverScope).toBe('full');
  });

  it('preserves P0 in-flight E.cancel() safety on long chat when clicking 取消并停止 or pressing Escape', async () => {
    const { doc, body } = installMiniDom(357);
    let resolveReconcile!: () => void;
    const reconcile = vi.fn(() => new Promise<null>((r) => { resolveReconcile = () => r(null); }));
    const { engine, host, settings, cancel } = makeHarness(357, { reconcile });
    mountUi(engine, host, () => settings, () => null);

    openBindWizard('{}');
    const modalEl = body.querySelector('#ce-binding')!;
    modalEl.querySelector('[data-takeover-preset="10"]')!.click();
    modalEl.querySelector('.canon-confirm')!.click();
    await vi.waitFor(() => { expect(reconcile).toHaveBeenCalledWith('binding', {allowModel:true}); });

    expect(modalEl.querySelector('[data-close]')!.textContent).toBe('取消并停止');
    doc.dispatchKeydown('Escape');
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(body.querySelector('#ce-binding')).toBeNull();
    expect(doc.keydownCount()).toBe(0);

    resolveReconcile();
    await Promise.resolve();
  });

  it('supports English UI language cleanly when uiLang is en', () => {
    setLang('en');
    const { body } = installMiniDom(357);
    const { engine, host, settings } = makeHarness(357);
    settings.uiLang = 'en';
    mountUi(engine, host, () => settings, () => null);

    openBindWizard('{}');
    const box = body.querySelector('#ce-binding .ce-takeover-box')!;
    expect(box).toBeTruthy();
    expect(box.textContent).toContain('Recommended');
    expect(box.textContent).toContain('High-call warning');
    expect(body.querySelector('#ce-binding [data-bind-notice]')!.textContent).toContain('0 historical backfill model calls');
  });
});

// ===========================================================================
// 3. CSS Hygiene Contract for R2 Takeover Block
// ===========================================================================
describe('R2 Takeover UI: style.css hygiene & responsive contract', () => {
  const css = readFileSync(join(ROOT, 'style.css'), 'utf8');
  const marker = '/* === R2 Legacy Long-Chat Takeover Scope';
  const startIdx = css.indexOf(marker);
  const r2Block = startIdx >= 0 ? css.slice(startIdx) : '';

  it('contains zero #hex literals, zero rgb()/rgba(), zero color-scheme:dark, and required selectors/responsive rules', async () => {
    expect(startIdx, 'missing R2 Takeover Scope CSS marker').toBeGreaterThan(0);

    const noComments = stripCssComments(r2Block);
    const hexMatches = noComments.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
    expect(hexMatches, `hardcoded #hex in R2 CSS block: ${hexMatches.join(', ')}`).toEqual([]);

    const rgbMatches = noComments.match(/\brgba?\s*\(/gi) ?? [];
    expect(rgbMatches, `rgb()/rgba() in R2 CSS block: ${rgbMatches.join(', ')}`).toEqual([]);

    expect(noComments).not.toMatch(/color-scheme\s*:\s*dark\b/i);
    expect(noComments).toContain('var(--ce-');
    expect(noComments).toContain('color-mix(in srgb,');

    for (const sel of [
      '.ce-takeover-box',
      '.ce-takeover-opt',
      '.ce-takeover-head',
      '.ce-takeover-rec',
      '.ce-takeover-est',
      '.ce-takeover-warn',
      '.ce-takeover-recent-ctrl',
      '.ce-takeover-preset',
      '.ce-takeover-recent-input',
      '.canon-bind-notice.is-safe',
    ]) {
      expect(noComments, `missing selector ${sel}`).toContain(sel);
    }

    // Mobile & 320px narrow-screen ergonomics
    expect(noComments).toContain('min-inline-size: 0');
    expect(noComments).toContain('min-height: 44px');
    expect(noComments).toContain('font-size: 16px');
    expect(noComments).toMatch(/@media\s*\(\s*max-width\s*:\s*420px\s*\)/);

    const braces = checkBalancedBraces(r2Block);
    expect(braces.minDepth).toBeGreaterThanOrEqual(0);
    expect(braces.depth).toBe(0);

    const r2Parse = await transform(r2Block, { loader: 'css' });
    expect(r2Parse.warnings, `esbuild CSS warnings in R2 block: ${JSON.stringify(r2Parse.warnings)}`).toEqual([]);
    expect(r2Parse.code.length).toBeGreaterThan(0);

    const fullParse = await transform(css, { loader: 'css' });
    expect(fullParse.warnings, `esbuild CSS warnings in full style.css: ${JSON.stringify(fullParse.warnings)}`).toEqual([]);
  });
});
