import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, t } from '../../src/core';
import { openTaskPresetDialog, leaveTaskPreset } from '../../src/hosts/sillytavern/task-preset-ui';
import {
  detectHostTheme,
  mountUi,
  openBindWizard,
  openLeapDialog,
  showCopilot,
  showFailureReport,
  syncHostTheme,
} from '../../src/hosts/sillytavern/ui';
import { ROOT } from './helpers';

// ---------------------------------------------------------------------------
// Minimal DOM harness (matching m17-host-ui.test.ts + document keydown support)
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
    if (k === 'class') return this.className || null;
    if (k === 'title') return this.title || null;
    if (k === 'open') return this.open ? '' : null;
    if (k === 'hidden') return this.hidden ? '' : null;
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

interface MockThemeState {
  rootVars: Record<string, string>;
  bodyVars: Record<string, string>;
  bodyBg: string;
  bodyColor: string;
  prefersLight: boolean;
}

function installMiniDom(initialTheme?: Partial<MockThemeState>) {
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

  const themeState: MockThemeState = {
    rootVars: { ...(initialTheme?.rootVars ?? {}) },
    bodyVars: { ...(initialTheme?.bodyVars ?? {}) },
    bodyBg: initialTheme?.bodyBg ?? '',
    bodyColor: initialTheme?.bodyColor ?? '',
    prefersLight: initialTheme?.prefersLight ?? false,
  };

  const mqlListeners = new Set<(ev: any) => void>();
  const mql = {
    get matches() { return themeState.prefersLight; },
    media: '(prefers-color-scheme: light)',
    addEventListener: vi.fn((ev: string, fn: (e: any) => void) => {
      if (ev === 'change') mqlListeners.add(fn);
    }),
    removeEventListener: vi.fn((ev: string, fn: (e: any) => void) => {
      if (ev === 'change') mqlListeners.delete(fn);
    }),
    emitChange(nextPrefersLight: boolean) {
      themeState.prefersLight = nextPrefersLight;
      for (const fn of [...mqlListeners]) fn({ matches: nextPrefersLight });
    },
    listenerCount: () => mqlListeners.size,
  };

  const win: any = {
    innerWidth: 1440,
    innerHeight: 900,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    setInterval: vi.fn(() => 1),
    clearInterval: vi.fn(),
    getComputedStyle: vi.fn((el: MiniEl) => {
      if (el === docEl) {
        return {
          backgroundColor: '',
          color: '',
          getPropertyValue: (prop: string) => themeState.rootVars[prop] ?? '',
        };
      }
      return {
        backgroundColor: themeState.bodyBg,
        color: themeState.bodyColor,
        getPropertyValue: (prop: string) => {
          if (prop === 'background-color') return themeState.bodyBg;
          if (prop === 'color') return themeState.bodyColor;
          return themeState.bodyVars[prop] ?? '';
        },
      };
    }),
    matchMedia: vi.fn(() => mql),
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
      chatId: 'chat-r1',
      chat: [
        { is_user: false, mes: '开场白。' },
        { is_user: true, mes: '第一轮对话。' },
      ],
      characters: [{ name: '测试角色', avatar: 'test-card.png' }],
      characterId: 0,
      name2: '测试角色',
      chatMetadata: {},
      extensionSettings: {},
      saveSettingsDebounced: vi.fn(),
      ConnectionManagerRequestService: { getSupportedProfiles: () => [] },
    }),
  });

  return { doc, docEl, body, win, themeState, mql };
}

function makeHarness(overrides?: {
  bound?: boolean;
  reconcile?: ReturnType<typeof vi.fn>;
  bind?: ReturnType<typeof vi.fn>;
  cancel?: ReturnType<typeof vi.fn>;
  copilot?: any;
  stuck?: any;
}) {
  let boundCampaign: any = overrides?.bound
    ? {
      enabled: true,
      sessionId: 'ses-r1',
      chatId: 'chat-r1',
      branchId: 'br-r1',
      packVersion: '1.0.0',
      packHash: 'hash-r1',
      transcriptFingerprint: 'fp-r1',
      manifest: [{}],
      binding: { startTick: 480, startLabel: '2026-12-01 08:00', originDate: { y: 2026, m: 12, d: 1 } },
      recoveryState: { status: 'ok' },
      uiPreferences: { spoilers: false },
      worldSettings: { overrides: [] },
    }
    : null;

  const cancel = overrides?.cancel ?? vi.fn();
  const bind = overrides?.bind ?? vi.fn(async () => {
    boundCampaign = {
      enabled: true,
      sessionId: 'ses-bound',
      chatId: 'chat-r1',
      branchId: 'br-bound',
      packVersion: '1.0.0',
      packHash: 'hash-bound',
      transcriptFingerprint: 'fp-bound',
      manifest: [{}],
      binding: { startTick: 480, startLabel: '2026-12-01 08:00', originDate: { y: 2026, m: 12, d: 1 } },
      recoveryState: { status: 'ok' },
      uiPreferences: { spoilers: false },
      worldSettings: { overrides: [] },
    };
    return { unresolved: [], pending: [], examined: 2 };
  });
  const reconcile = overrides?.reconcile ?? vi.fn(async () => null);

  const engine: any = {
    settings: { ...DEFAULT_SETTINGS, debug: false },
    status: { phase: 'idle', message: '', pendingCount: 0, retryIn: 0, errorKind: null },
    copilot: overrides?.copilot ?? { phase: 'idle', message: '', proposal: null, refusals: [] },
    notices: [],
    noticeSeq: 0,
    lastTimings: null,
    lastReport: null,
    current: boundCampaign
      ? { replay: { state: { clock: { lo: 480, hi: 480 }, lastSeq: 1 } } }
      : null,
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
    stuck: () => overrides?.stuck ?? { kind: 'conflict', index: 1, reasons: ['时间线冲突示例'] },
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
    chatId: () => 'chat-r1',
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

const origLocalStorage = (globalThis as any).localStorage;
afterEach(() => {
  leaveTaskPreset();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  (globalThis as any).localStorage = origLocalStorage;
});

// ===========================================================================
// 1. detectHostTheme & syncHostTheme
// ===========================================================================
describe('R1 Host UI: detectHostTheme & automatic host theme sync', () => {
  it('classifies Dark ST and Light ST backgrounds across rgb/rgba/hex formats', () => {
    // Dark ST opaque backgrounds
    expect(detectHostTheme({ bgColor: 'rgba(20, 22, 28, 0.9)', textColor: '#111111', prefersLight: true })).toBe('dark');
    expect(detectHostTheme({ bgColor: '#1a1d24', prefersLight: true })).toBe('dark');
    expect(detectHostTheme({ bgColor: 'rgb(28 32 40 / 85%)', prefersLight: true })).toBe('dark');
    expect(detectHostTheme({ bgColor: '#111', prefersLight: true })).toBe('dark');

    // Light ST opaque backgrounds
    expect(detectHostTheme({ bgColor: 'rgba(248, 250, 252, 0.92)', textColor: '#ffffff', prefersLight: false })).toBe('light');
    expect(detectHostTheme({ bgColor: '#f5f6fa', prefersLight: false })).toBe('light');
    expect(detectHostTheme({ bgColor: '#fff', prefersLight: false })).toBe('light');
    expect(detectHostTheme({ bgColor: 'rgb(240 242 248 / 0.6)', prefersLight: false })).toBe('light');
  });

  it('uses textColor luminance when bgColor is transparent/low-alpha or ambiguous mid-gray', () => {
    // Transparent / low-alpha backgrounds (< 0.45)
    expect(detectHostTheme({ bgColor: 'rgba(0, 0, 0, 0)', textColor: 'rgb(30, 34, 42)', prefersLight: false })).toBe('light');
    expect(detectHostTheme({ bgColor: 'transparent', textColor: '#1b1f2a', prefersLight: false })).toBe('light');
    expect(detectHostTheme({ bgColor: 'rgba(255, 255, 255, 0.25)', textColor: '#e6eaf2', prefersLight: true })).toBe('dark');
    expect(detectHostTheme({ bgColor: '#ffffff40', textColor: 'rgb(235, 238, 245)', prefersLight: true })).toBe('dark');

    // Ambiguous mid-gray opaque bg (luminance in [115, 155]) falls through to textColor
    expect(detectHostTheme({ bgColor: 'rgb(130, 130, 130)', textColor: '#1c1c1c', prefersLight: false })).toBe('light');
    expect(detectHostTheme({ bgColor: 'rgb(130, 130, 130)', textColor: '#efefef', prefersLight: true })).toBe('dark');
  });

  it('falls back to prefersLight (defaulting to dark) when neither bg nor text decides', () => {
    expect(detectHostTheme({})).toBe('dark');
    expect(detectHostTheme({ prefersLight: false })).toBe('dark');
    expect(detectHostTheme({ prefersLight: true })).toBe('light');
    expect(detectHostTheme({ bgColor: 'rgba(0, 0, 0, 0)', textColor: '', prefersLight: true })).toBe('light');
    expect(detectHostTheme({ bgColor: 'invalid-color', textColor: 'not-a-color', prefersLight: true })).toBe('light');
    expect(detectHostTheme({ bgColor: 'invalid-color', textColor: 'not-a-color', prefersLight: false })).toBe('dark');
  });

  it('syncHostTheme sets data-ce-theme, respects explicit data-theme, and re-syncs cleanly without listener leaks', () => {
    const { docEl, body, themeState, mql } = installMiniDom({
      rootVars: { '--SmartThemeBlurTintColor': 'rgba(250, 250, 252, 0.92)' },
      bodyColor: 'rgb(24, 24, 28)',
      prefersLight: false,
    });
    const { engine, host, settings } = makeHarness({ bound: true });
    mountUi(engine, host, () => settings, () => null);

    expect(docEl.dataset.ceTheme).toBe('light');
    expect(mql.listenerCount()).toBe(1);

    // Re-mounting replaces previous matchMedia listener (zero memory leak)
    mountUi(engine, host, () => settings, () => null);
    expect(mql.listenerCount()).toBe(1);

    // Transparent blur tint + transparent body -> uses --SmartThemeBodyColor / OS prefers-color-scheme
    themeState.rootVars['--SmartThemeBlurTintColor'] = 'rgba(0, 0, 0, 0.1)';
    themeState.bodyBg = 'rgba(0, 0, 0, 0)';
    themeState.bodyColor = '';
    mql.emitChange(false);
    expect(docEl.dataset.ceTheme).toBe('dark');

    mql.emitChange(true);
    expect(docEl.dataset.ceTheme).toBe('light');

    // Explicit data-theme on <html> always takes precedence
    docEl.setAttribute('data-theme', 'dark');
    expect(syncHostTheme()).toBe('dark');
    expect(docEl.dataset.ceTheme).toBe('dark');

    docEl.setAttribute('data-theme', 'light');
    expect(syncHostTheme()).toBe('light');
    expect(docEl.dataset.ceTheme).toBe('light');

    // Clearing explicit data-theme & opening Hub re-syncs against current ST CSS variables
    docEl.removeAttribute('data-theme');
    themeState.rootVars['--SmartThemeBlurTintColor'] = 'rgba(0, 0, 0, 0.1)';
    themeState.rootVars['--SmartThemeChatTintColor'] = 'rgba(246, 248, 252, 0.92)';
    expect(syncHostTheme()).toBe('light');
    expect(docEl.dataset.ceTheme).toBe('light');

    themeState.rootVars['--SmartThemeBlurTintColor'] = 'rgba(18, 20, 26, 0.95)';
    themeState.rootVars['--SmartThemeChatTintColor'] = '';
    body.querySelector('#canon-engine-status [data-act="hub"]')!.click();
    expect(docEl.dataset.ceTheme).toBe('dark');
  });
});

// ===========================================================================
// 2. P0 Billing Safety in #ce-binding
// ===========================================================================
describe('R1 Host UI: #ce-binding P0 billing safety (E.cancel on close/Escape)', () => {
  it('cancels in-flight E.reconcile("binding") when clicking 取消并停止 button and never orphans background calls', async () => {
    const { doc, body } = installMiniDom();
    let resolveReconcile!: () => void;
    const reconcile = vi.fn(() => new Promise<null>((r) => { resolveReconcile = () => r(null); }));
    const { engine, host, settings, cancel } = makeHarness({ bound: false, reconcile });
    mountUi(engine, host, () => settings, () => null);

    openBindWizard('{}');
    const modalEl = body.querySelector('#ce-binding')!;
    expect(modalEl).toBeTruthy();
    const dialogCard = modalEl.querySelector('.canon-modal')!;
    expect(dialogCard.getAttribute('role')).toBe('dialog');
    expect(dialogCard.getAttribute('aria-modal')).toBe('true');

    const closeBtn = modalEl.querySelector('[data-close]')!;
    expect(closeBtn.textContent).toBe(t('close'));

    // Start binding
    modalEl.querySelector('[data-takeover-card="full"]')!.click();
    modalEl.querySelector('.canon-confirm')!.click();
    await vi.waitFor(() => { expect(reconcile).toHaveBeenCalledWith('binding', {allowModel:true}); });

    // Button label makes cancellation explicit while binding is in flight
    expect(closeBtn.textContent).toBe('取消并停止');
    expect(cancel).not.toHaveBeenCalled();

    // Clicking close button MUST invoke E.cancel(), remove modal, and detach keydown listener
    closeBtn.click();
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(body.querySelector('#ce-binding')).toBeNull();
    expect(doc.keydownCount()).toBe(0);

    // Settling the cancelled reconcile promise later must not throw or re-mount
    resolveReconcile();
    await Promise.resolve();
    await Promise.resolve();
    expect(body.querySelector('#ce-binding')).toBeNull();
  });

  it('cancels in-flight E.reconcile("binding") when pressing Escape', async () => {
    const { doc, body } = installMiniDom();
    let resolveReconcile!: () => void;
    const reconcile = vi.fn(() => new Promise<null>((r) => { resolveReconcile = () => r(null); }));
    const { engine, host, settings, cancel } = makeHarness({ bound: false, reconcile });
    mountUi(engine, host, () => settings, () => null);

    openBindWizard('{}');
    const modalEl = body.querySelector('#ce-binding')!;
    modalEl.querySelector('[data-takeover-card="full"]')!.click();
    modalEl.querySelector('.canon-confirm')!.click();
    await vi.waitFor(() => { expect(reconcile).toHaveBeenCalledWith('binding', {allowModel:true}); });

    doc.dispatchKeydown('Escape');
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(body.querySelector('#ce-binding')).toBeNull();
    expect(doc.keydownCount()).toBe(0);

    resolveReconcile();
    await Promise.resolve();
  });

  it('cancels in-flight E.reconcile("binding") on backdrop click as well (never silently orphaned)', async () => {
    const { doc, body } = installMiniDom();
    let resolveReconcile!: () => void;
    const reconcile = vi.fn(() => new Promise<null>((r) => { resolveReconcile = () => r(null); }));
    const { engine, host, settings, cancel } = makeHarness({ bound: false, reconcile });
    mountUi(engine, host, () => settings, () => null);

    openBindWizard('{}');
    const modalEl = body.querySelector('#ce-binding')!;
    modalEl.querySelector('[data-takeover-card="full"]')!.click();
    modalEl.querySelector('.canon-confirm')!.click();
    await vi.waitFor(() => { expect(reconcile).toHaveBeenCalledWith('binding', {allowModel:true}); });

    modalEl.click();
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(body.querySelector('#ce-binding')).toBeNull();
    expect(doc.keydownCount()).toBe(0);

    resolveReconcile();
    await Promise.resolve();
  });

  it('does not invoke E.cancel() when dismissing #ce-binding before starting or after completion', async () => {
    const { doc, body } = installMiniDom();
    const { engine, host, settings, cancel } = makeHarness({ bound: false });
    mountUi(engine, host, () => settings, () => null);

    // Idle dismiss via [data-close]
    openBindWizard('{}');
    body.querySelector('#ce-binding [data-close]')!.click();
    expect(cancel).not.toHaveBeenCalled();
    expect(body.querySelector('#ce-binding')).toBeNull();
    expect(doc.keydownCount()).toBe(0);

    // Complete binding normally, then close summary
    openBindWizard('{}');
    const modalEl = body.querySelector('#ce-binding')!;
    modalEl.querySelector('.canon-confirm')!.click();
    await vi.waitFor(() => {
      expect(modalEl.querySelector('.canon-follow')).toBeTruthy();
    });
    modalEl.querySelector('[data-close]')!.click();
    expect(cancel).not.toHaveBeenCalled();
    expect(body.querySelector('#ce-binding')).toBeNull();
    expect(doc.keydownCount()).toBe(0);
  });
});

// ===========================================================================
// 3. modal(), #canon-copilot, #canon-report, #ce-hub, task-preset-ui, atlas-ui
// ===========================================================================
describe('R1 Host UI: modal accessibility, Escape cleanup, backdrop dismiss & SVG close unification', () => {
  it('modal() sets role="dialog" aria-modal="true", dismisses on Escape and backdrop click, and cleans up listeners', () => {
    const { doc, body } = installMiniDom();
    const { engine, host, settings } = makeHarness({ bound: true });
    mountUi(engine, host, () => settings, () => null);

    // 1. Escape dismissal
    openLeapDialog();
    const backdrop1 = body.querySelector('.canon-modal-backdrop')!;
    const card1 = backdrop1.querySelector('.canon-modal')!;
    expect(card1.getAttribute('role')).toBe('dialog');
    expect(card1.getAttribute('aria-modal')).toBe('true');
    expect(doc.keydownCount()).toBe(1);

    doc.dispatchKeydown('Escape');
    expect(body.querySelector('.canon-modal-backdrop')).toBeNull();
    expect(doc.keydownCount()).toBe(0);

    // 2. Backdrop click dismissal
    openLeapDialog();
    const backdrop2 = body.querySelector('.canon-modal-backdrop')!;
    expect(doc.keydownCount()).toBe(1);
    backdrop2.click();
    expect(body.querySelector('.canon-modal-backdrop')).toBeNull();
    expect(doc.keydownCount()).toBe(0);

    // 3. Escape defers when a nested dialog[open] sits above modal()
    openLeapDialog();
    const nested = doc.createElement('dialog');
    nested.showModal();
    body.appendChild(nested);
    doc.dispatchKeydown('Escape');
    expect(body.querySelector('.canon-modal-backdrop')).toBeTruthy();
    nested.close();
    nested.remove();
    doc.dispatchKeydown('Escape');
    expect(body.querySelector('.canon-modal-backdrop')).toBeNull();
    expect(doc.keydownCount()).toBe(0);
  });

  it('#canon-copilot has role="dialog" aria-modal="true", SVG close icon with data-act="close" & ciClose aria-label, and Escape cleanup', () => {
    const { doc, body } = installMiniDom();
    const { engine, host, settings } = makeHarness({ bound: true });
    mountUi(engine, host, () => settings, () => null);

    showCopilot();
    const box = body.querySelector('#canon-copilot')!;
    expect(box).toBeTruthy();
    const card = box.querySelector('.canon-report-card')!;
    expect(card.getAttribute('role')).toBe('dialog');
    expect(card.getAttribute('aria-modal')).toBe('true');

    const closeBtn = box.querySelector('.canon-report-head [data-act="close"]')!;
    expect(closeBtn).toBeTruthy();
    expect(closeBtn.getAttribute('data-c')).toBe('close');
    expect(closeBtn.getAttribute('aria-label')).toBe(t('ciClose'));
    expect(closeBtn.querySelector('svg.ce-symbol')).toBeTruthy();
    expect(closeBtn.textContent.trim()).toBe('');

    expect(doc.keydownCount()).toBe(1);
    doc.dispatchKeydown('Escape');
    expect(body.querySelector('#canon-copilot')).toBeNull();
    expect(doc.keydownCount()).toBe(0);

    // Reopen and close via close button
    showCopilot();
    expect(doc.keydownCount()).toBe(1);
    body.querySelector('#canon-copilot [data-act="close"]')!.click();
    expect(body.querySelector('#canon-copilot')).toBeNull();
    expect(doc.keydownCount()).toBe(0);
  });

  it('#canon-report uses unified SVG close icon with data-act="close", data-r="close", ciClose aria-label, and Escape cleanup', () => {
    const { doc, body } = installMiniDom();
    const { engine, host, settings } = makeHarness({ bound: true });
    mountUi(engine, host, () => settings, () => null);

    showFailureReport('Diagnostic detail sample', true);
    const box = body.querySelector('#canon-report')!;
    expect(box).toBeTruthy();
    const card = box.querySelector('.canon-report-card')!;
    expect(card.getAttribute('role')).toBe('dialog');
    expect(card.getAttribute('aria-modal')).toBe('true');

    const closeBtn = box.querySelector('.canon-report-head [data-act="close"]')!;
    expect(closeBtn).toBeTruthy();
    expect(closeBtn.getAttribute('data-r')).toBe('close');
    expect(closeBtn.getAttribute('aria-label')).toBe(t('ciClose'));
    expect(closeBtn.querySelector('svg.ce-symbol')).toBeTruthy();
    expect(closeBtn.textContent.trim()).toBe('');

    expect(doc.keydownCount()).toBe(1);
    doc.dispatchKeydown('Escape');
    expect(body.querySelector('#canon-report')).toBeNull();
    expect(doc.keydownCount()).toBe(0);
  });

  it('#ce-hub closes on backdrop click (ev.target === hub) while inner controls work normally', () => {
    const { body } = installMiniDom();
    const { engine, host, settings } = makeHarness({ bound: true });
    mountUi(engine, host, () => settings, () => null);

    body.querySelector('#canon-engine-status [data-act="hub"]')!.click();
    const hub = body.querySelector('#ce-hub')!;
    expect(hub.open).toBe(true);

    // Clicking an inner pacing button does NOT close hub
    hub.querySelector('[data-pacing="slow"]')!.click();
    expect(hub.open).toBe(true);

    // Clicking the backdrop (ev.target === hub) closes hub
    hub.click();
    expect(hub.open).toBe(false);
  });

  it('task-preset-ui renders SVG close symbol inside .tp-close[data-tp="close"] and atlas-ui uses var(--ce-line)', () => {
    const { body } = installMiniDom();
    openTaskPresetDialog({
      read: () => ({ enabled: false, text: '', scope: 'all', groups: [] }),
      write: vi.fn(),
    });
    const dlg = body.querySelector('#ce-task-preset')!;
    const closeBtn = dlg.querySelector('.tp-close[data-tp="close"]')!;
    expect(closeBtn).toBeTruthy();
    expect(closeBtn.getAttribute('aria-label')).toBe('关闭');
    expect(closeBtn.querySelector('svg.ce-symbol')).toBeTruthy();
    expect(closeBtn.textContent.trim()).toBe('');
    expect(closeBtn.innerHTML).not.toContain('×');

    closeBtn.click();
    expect(body.querySelector('#ce-task-preset')).toBeNull();

    const atlasSrc = readFileSync(join(ROOT, 'src', 'hosts', 'sillytavern', 'atlas-ui.ts'), 'utf8');
    expect(atlasSrc).toContain('border-bottom:1px solid var(--ce-line)');
    expect(atlasSrc).not.toContain('border-bottom:1px solid rgba(255,255,255,.08)');
  });
});
