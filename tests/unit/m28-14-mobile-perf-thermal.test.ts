import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { baseKey } from '../../src/core';
import { WriterLock } from '../../src/hosts/browser/lock';
import { syncAutoHideDomOnly } from '../../src/hosts/sillytavern/auto-hide';
import { frame } from '../../src/hosts/sillytavern/card-map';
import { mountOverview } from '../../src/hosts/sillytavern/overview';
import { floatingPosition } from '../../src/hosts/sillytavern/overview-position';
import { ST_DEFAULTS, type StSettings } from '../../src/hosts/sillytavern/settings';
import { NS } from '../../src/hosts/sillytavern/st';
import { mountUi, refreshUi, renderMessageDecorations } from '../../src/hosts/sillytavern/ui';

// ---- Lightweight DOM harness with instrumentation spies ----

class SpyClassList {
  private set = new Set<string>();
  add(...names: string[]) { for (const n of names) if (n) this.set.add(n); }
  remove(...names: string[]) { for (const n of names) this.set.delete(n); }
  toggle(name: string, force?: boolean) {
    if (force === undefined) {
      if (this.set.has(name)) { this.set.delete(name); return false; }
      this.set.add(name); return true;
    }
    if (force) this.set.add(name); else this.set.delete(name);
    return force;
  }
  contains(name: string) { return this.set.has(name); }
  setFromString(raw: string) { this.set = new Set(String(raw || '').split(/\s+/).filter(Boolean)); }
  toString() { return [...this.set].join(' '); }
}

class SpyEl {
  tagName: string;
  id = '';
  classList = new SpyClassList();
  dataset: Record<string, string> = {};
  attrs = new Map<string, string>();
  children: SpyEl[] = [];
  parentElement: SpyEl | null = null;
  style: Record<string, string> = {};
  listeners = new Map<string, Array<{ fn: (ev: any) => void; opts?: any }>>();
  hidden = false;
  open = false;
  disabled = false;
  value = '';
  checked = false;
  isConnected = true;
  onclick: ((ev: any) => void) | null = null;
  onchange: ((ev: any) => void) | null = null;
  onkeydown: ((ev: any) => void) | null = null;
  scrollTop = 0;
  innerHtmlWrites = 0;
  textContentWrites = 0;
  setAttributeCalls = 0;
  private _text = '';
  private _rawHtml = '';

  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
  }
  get className() { return this.classList.toString(); }
  set className(v: string) { this.classList.setFromString(v); }
  get textContent(): string { return this._text; }
  set textContent(v: string) {
    this.textContentWrites++;
    this._text = String(v ?? '');
  }
  get innerHTML(): string { return this._rawHtml; }
  set innerHTML(html: string) {
    this.innerHtmlWrites++;
    this._rawHtml = String(html ?? '');
    this.children = [];
    // Parse minimal nested elements used by mountSettings / overview / status
    parseMiniHtml(this, this._rawHtml);
  }
  setAttribute(name: string, val: string) {
    this.setAttributeCalls++;
    const low = name.toLowerCase();
    if (low === 'id') this.id = val;
    else if (low === 'class') this.className = val;
    else if (low === 'hidden') this.hidden = true;
    else if (low === 'open') this.open = true;
    else if (low.startsWith('data-')) {
      const camel = low.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      this.dataset[camel] = val;
    }
    this.attrs.set(low, val);
  }
  getAttribute(name: string): string | null {
    const low = name.toLowerCase();
    if (low === 'id') return this.id || null;
    if (low === 'class') return this.className || null;
    if (low === 'open') return this.open ? (this.attrs.get('open') ?? '') : null;
    return this.attrs.has(low) ? this.attrs.get(low)! : null;
  }
  removeAttribute(name: string) {
    const low = name.toLowerCase();
    this.attrs.delete(low);
    if (low === 'open') this.open = false;
    if (low === 'hidden') this.hidden = false;
  }
  appendChild(child: SpyEl) {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }
  append(...nodes: Array<SpyEl | string>) {
    for (const n of nodes) {
      if (typeof n === 'string') this._text += n;
      else this.appendChild(n);
    }
  }
  replaceChildren(...nodes: SpyEl[]) {
    this.children = [];
    this._text = '';
    for (const n of nodes) this.appendChild(n);
  }
  remove() {
    if (!this.parentElement) return;
    const idx = this.parentElement.children.indexOf(this);
    if (idx >= 0) this.parentElement.children.splice(idx, 1);
    this.parentElement = null;
    this.isConnected = false;
  }
  contains(node: SpyEl | null): boolean {
    let cur = node;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentElement;
    }
    return false;
  }
  addEventListener(type: string, fn: (ev: any) => void, opts?: any) {
    const arr = this.listeners.get(type) ?? [];
    arr.push({ fn, opts });
    this.listeners.set(type, arr);
  }
  removeEventListener(type: string, fn: (ev: any) => void) {
    const arr = this.listeners.get(type);
    if (!arr) return;
    const idx = arr.findIndex((x) => x.fn === fn);
    if (idx >= 0) arr.splice(idx, 1);
  }
  dispatch(type: string, ev: Record<string, any> = {}) {
    const event = {
      type,
      target: ev.target ?? this,
      currentTarget: this,
      defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() {},
      stopImmediatePropagation() {},
      ...ev,
    };
    if (type === 'click' && this.onclick) this.onclick(event);
    for (const entry of [...(this.listeners.get(type) ?? [])]) entry.fn(event);
    return event;
  }
  matches(selector: string): boolean {
    for (const part of selector.split(',').map((s) => s.trim()).filter(Boolean)) {
      if (matchSimpleChain(this, part)) return true;
    }
    return false;
  }
  closest(selector: string): SpyEl | null {
    let cur: SpyEl | null = this;
    while (cur) {
      if (cur.matches(selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }
  querySelectorAll(selector: string): SpyEl[] {
    const out: SpyEl[] = [];
    const walk = (node: SpyEl) => {
      for (const c of node.children) {
        if (c.matches(selector)) out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
  querySelector(selector: string): SpyEl | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, right: 390, bottom: 200, width: 390, height: 200 };
  }
  focus() {}
  setPointerCapture() {}
  releasePointerCapture() {}
  hasPointerCapture() { return false; }
}

function matchAtom(el: SpyEl, atom: string): boolean {
  const tagMatch = /^[a-zA-Z0-9_-]+/.exec(atom);
  if (tagMatch && el.tagName.toLowerCase() !== tagMatch[0].toLowerCase()) return false;
  for (const idM of atom.matchAll(/#([a-zA-Z0-9_-]+)/g)) {
    if (el.id !== idM[1]) return false;
  }
  for (const clsM of atom.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
    if (!el.classList.contains(clsM[1])) return false;
  }
  for (const attrM of atom.matchAll(/\[([a-zA-Z0-9_-]+)(?:=["']?([^"'\]]*)["']?)?\]/g)) {
    const actual = el.getAttribute(attrM[1]);
    if (actual === null) return false;
    if (attrM[2] !== undefined && actual !== attrM[2]) return false;
  }
  return true;
}

function matchSimpleChain(el: SpyEl, sel: string): boolean {
  const normalized = sel.replace(/\s*>\s*/g, ' > ').trim();
  const tokens = normalized.split(/\s+/);
  let cur: SpyEl | null = el;
  let i = tokens.length - 1;
  if (!matchAtom(cur, tokens[i])) return false;
  i--;
  while (i >= 0) {
    if (tokens[i] === '>') {
      i--;
      cur = cur?.parentElement ?? null;
      if (!cur || !matchAtom(cur, tokens[i])) return false;
      i--;
    } else {
      let ancestor: SpyEl | null = cur?.parentElement ?? null;
      while (ancestor && !matchAtom(ancestor, tokens[i])) ancestor = ancestor.parentElement;
      if (!ancestor) return false;
      cur = ancestor;
      i--;
    }
  }
  return true;
}

const VOID_TAGS = new Set(['input', 'br', 'hr', 'img', 'meta', 'link', 'col']);
function parseMiniHtml(parent: SpyEl, html: string) {
  const stack: SpyEl[] = [parent];
  const tokenRe = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(html)) !== null) {
    if (m[4] !== undefined) {
      continue;
    }
    const closing = m[1] === '/';
    const tag = m[2].toLowerCase();
    const rawAttrs = m[3] || '';
    if (closing) {
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tagName.toLowerCase() === tag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    const el = new SpyEl(tag);
    for (const am of rawAttrs.matchAll(/([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
      el.setAttribute(am[1], am[2] ?? am[3] ?? am[4] ?? '');
    }
    stack[stack.length - 1].appendChild(el);
    if (!VOID_TAGS.has(tag) && !rawAttrs.trim().endsWith('/')) {
      stack.push(el);
    }
  }
}

function installInstrumentedDom(opts: { width?: number; height?: number } = {}) {
  const prevWindow = (globalThis as any).window;
  const prevDoc = (globalThis as any).document;
  const prevST = (globalThis as any).SillyTavern;
  const prevLocation = (globalThis as any).location;
  const prevStorage = (globalThis as any).localStorage;
  const prevGetComputed = (globalThis as any).getComputedStyle;
  const prevInnerW = (globalThis as any).innerWidth;
  const prevInnerH = (globalThis as any).innerHeight;
  const prevRO = (globalThis as any).ResizeObserver;
  const prevMO = (globalThis as any).MutationObserver;
  const prevRaf = (globalThis as any).requestAnimationFrame;
  const prevCancelRaf = (globalThis as any).cancelAnimationFrame;

  const width = opts.width ?? 390;
  const height = opts.height ?? 844;
  const body = new SpyEl('body');
  const docEl = new SpyEl('html');
  (docEl as any).clientWidth = width;
  (docEl as any).clientHeight = height;
  docEl.appendChild(body);

  const storageMap = new Map<string, string>();
  const storage = {
    getItem: (k: string) => storageMap.get(k) ?? null,
    setItem: (k: string, v: string) => void storageMap.set(k, String(v)),
    removeItem: (k: string) => void storageMap.delete(k),
  };

  const winListeners = new Map<string, Array<{ fn: (ev: any) => void; opts?: any }>>();
  const vpListeners = new Map<string, Array<{ fn: (ev: any) => void; opts?: any }>>();
  const docListeners = new Map<string, Array<{ fn: (ev: any) => void; opts?: any }>>();

  const visualViewport = {
    width,
    height,
    offsetLeft: 0,
    offsetTop: 0,
    addEventListener: vi.fn((type: string, fn: (ev: any) => void, listenerOpts?: any) => {
      const arr = vpListeners.get(type) ?? [];
      arr.push({ fn, opts: listenerOpts });
      vpListeners.set(type, arr);
    }),
    removeEventListener: vi.fn((type: string, fn: (ev: any) => void) => {
      const arr = vpListeners.get(type);
      if (!arr) return;
      const idx = arr.findIndex((x) => x.fn === fn);
      if (idx >= 0) arr.splice(idx, 1);
    }),
  };

  const roCallbacks: Array<{ target: any; cb: (entries: any[]) => void }> = [];
  class FakeRO {
    private cb: (entries: any[]) => void;
    private targets: any[] = [];
    constructor(cb: (entries: any[]) => void) { this.cb = cb; }
    observe(target: any) {
      this.targets.push(target);
      roCallbacks.push({ target, cb: this.cb });
    }
    disconnect() {
      for (let i = roCallbacks.length - 1; i >= 0; i--) {
        if (roCallbacks[i].cb === this.cb) roCallbacks.splice(i, 1);
      }
    }
  }
  class FakeMO {
    observe() {}
    disconnect() {}
  }

  let rafSeq = 0;
  const rafQueue = new Map<number, () => void>();
  const raf = (cb: () => void) => {
    const id = ++rafSeq;
    rafQueue.set(id, cb);
    return id;
  };
  const cancelRaf = (id: number) => { rafQueue.delete(id); };

  const querySelectorSpy = vi.fn((sel: string) => docEl.querySelector(sel));
  const querySelectorAllSpy = vi.fn((sel: string) => docEl.querySelectorAll(sel));

  const doc: any = {
    body,
    head: new SpyEl('head'),
    documentElement: docEl,
    hidden: false,
    title: 'ST',
    activeElement: null,
    createElement: (tag: string) => new SpyEl(tag),
    getElementById: (id: string) => docEl.querySelector(`#${id}`),
    querySelector: querySelectorSpy,
    querySelectorAll: querySelectorAllSpy,
    addEventListener: (type: string, fn: (ev: any) => void, listenerOpts?: any) => {
      const arr = docListeners.get(type) ?? [];
      arr.push({ fn, opts: listenerOpts });
      docListeners.set(type, arr);
    },
    removeEventListener: (type: string, fn: (ev: any) => void) => {
      const arr = docListeners.get(type);
      if (!arr) return;
      const idx = arr.findIndex((x) => x.fn === fn);
      if (idx >= 0) arr.splice(idx, 1);
    },
  };

  const win: any = {
    innerWidth: width,
    innerHeight: height,
    visualViewport,
    getComputedStyle: () => ({
      display: 'block',
      getPropertyValue: () => '',
    }),
    addEventListener: vi.fn((type: string, fn: (ev: any) => void, listenerOpts?: any) => {
      const arr = winListeners.get(type) ?? [];
      arr.push({ fn, opts: listenerOpts });
      winListeners.set(type, arr);
    }),
    removeEventListener: vi.fn((type: string, fn: (ev: any) => void) => {
      const arr = winListeners.get(type);
      if (!arr) return;
      const idx = arr.findIndex((x) => x.fn === fn);
      if (idx >= 0) arr.splice(idx, 1);
    }),
    setInterval: globalThis.setInterval.bind(globalThis),
    clearInterval: globalThis.clearInterval.bind(globalThis),
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    requestAnimationFrame: raf,
    cancelAnimationFrame: cancelRaf,
    matchMedia: () => ({ matches: width <= 768 }),
  };

  (globalThis as any).window = win;
  (globalThis as any).document = doc;
  (globalThis as any).location = { origin: 'http://127.0.0.1:8000' };
  (globalThis as any).localStorage = storage;
  (globalThis as any).getComputedStyle = win.getComputedStyle;
  (globalThis as any).innerWidth = width;
  (globalThis as any).innerHeight = height;
  (globalThis as any).ResizeObserver = FakeRO;
  (globalThis as any).MutationObserver = FakeMO;
  (globalThis as any).requestAnimationFrame = raf;
  (globalThis as any).cancelAnimationFrame = cancelRaf;

  return {
    body,
    doc,
    win,
    storage,
    visualViewport,
    winListeners,
    vpListeners,
    roCallbacks,
    querySelectorSpy,
    querySelectorAllSpy,
    flushRaf() {
      const batch = [...rafQueue.values()];
      rafQueue.clear();
      for (const cb of batch) cb();
    },
    restore() {
      (globalThis as any).window = prevWindow;
      (globalThis as any).document = prevDoc;
      (globalThis as any).SillyTavern = prevST;
      (globalThis as any).location = prevLocation;
      (globalThis as any).localStorage = prevStorage;
      (globalThis as any).getComputedStyle = prevGetComputed;
      (globalThis as any).innerWidth = prevInnerW;
      (globalThis as any).innerHeight = prevInnerH;
      (globalThis as any).ResizeObserver = prevRO;
      (globalThis as any).MutationObserver = prevMO;
      (globalThis as any).requestAnimationFrame = prevRaf;
      (globalThis as any).cancelAnimationFrame = prevCancelRaf;
    },
  };
}

function makeMountedChat(body: SpyEl, mountedIndices: number[]): SpyEl {
  const chatEl = new SpyEl('div');
  chatEl.id = 'chat';
  for (const idx of mountedIndices) {
    const mes = new SpyEl('div');
    mes.className = 'mes';
    mes.setAttribute('mesid', String(idx));
    const block = new SpyEl('div');
    block.className = 'mes_block';
    mes.appendChild(block);
    chatEl.appendChild(mes);
  }
  body.appendChild(chatEl);
  return chatEl;
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// ---- Test 1: renderMessageDecorations zero-scan fast path + single visible-floor scan ----

describe('M28.14 Part 1 — eliminate O(N * DOM) chat query storms', () => {
  it('renderMessageDecorations takes zero-scan fast path with 0 readTranscript() calls when no banner/conflict, and single visible-node scan when present', () => {
    const dom = installInstrumentedDom();
    try {
      const mountedFloors = [295, 296, 297, 298, 299];
      makeMountedChat(dom.body, mountedFloors);

      const chat = Array.from({ length: 300 }, (_, i) => ({
        is_user: i % 2 === 0,
        is_system: false,
        mes: `msg-${i}`,
      }));
      (globalThis as any).SillyTavern = {
        getContext: () => ({
          chat,
          extensionSettings: {},
          saveSettingsDebounced: () => {},
          chatMetadata: {},
          characters: [],
          characterId: undefined,
        }),
      };

      const camp: any = {
        enabled: true,
        chatId: 'c1',
        branchId: 'b1',
        manifest: [],
        interpretations: {},
        recoveryState: { status: 'ok' },
        uiPreferences: { spoilers: false },
      };

      const entries = chat.map((_, i) => ({
        index: i,
        role: i % 2 === 0 ? 'user' : 'gm',
        messageId: `m${i}`,
        variantId: 'v0',
        contentHash: `h${i}`,
        text: `msg-${i}`,
      }));
      const readTranscript = vi.fn(() => entries);
      const fakeHost: any = {
        chatId: () => 'c1',
        isGroup: () => false,
        getCampaign: () => camp,
        readTranscript,
      };
      const fakeEngine: any = {
        campaign: () => camp,
        isBusy: () => false,
        status: { phase: 'idle', message: '' },
        settings: { debug: false },
        copilot: { phase: 'idle' },
        noticeSeq: 0,
        notices: [],
        stuck: () => false,
        storyNow: () => 0,
        packInfo: () => ({ title: 'Test' }),
      };
      const settings: StSettings = { ...ST_DEFAULTS };

      mountUi(fakeEngine, fakeHost, () => settings, () => null);
      readTranscript.mockClear();
      dom.querySelectorSpy.mockClear();
      dom.querySelectorAllSpy.mockClear();

      // 1. Clean state (300 floors, 0 banners, 0 conflicts): ZERO readTranscript calls, ZERO #chat .mes queries
      renderMessageDecorations();
      expect(readTranscript).toHaveBeenCalledTimes(0);
      expect(dom.querySelectorSpy.mock.calls.some(([sel]) => String(sel).includes('mesid='))).toBe(false);

      // 2. Conflict on floor 298 + banner on floor 299: single mounted scan, ZERO per-floor mesid= querySelector calls
      camp.recoveryState = { status: 'conflict', messageId: 'm298', messageIndex: 298 };
      camp.interpretations = {
        [baseKey(entries[299] as any)]: { banner: { text: '时间线提示横幅' } },
      };
      renderMessageDecorations();
      expect(readTranscript).toHaveBeenCalledTimes(1);
      expect(dom.querySelectorSpy.mock.calls.some(([sel]) => String(sel).includes('mesid='))).toBe(false);
      expect(dom.doc.querySelectorAll('.canon-conflict').length).toBe(1);
      expect(dom.doc.querySelectorAll('.canon-banner').length).toBe(1);
      expect(dom.doc.querySelector('.canon-banner')?.textContent).toBe('时间线提示横幅');
    } finally {
      dom.restore();
    }
  });

  it('syncAutoHideDomOnly scans mounted DOM nodes once via querySelectorAll and only writes changed is_system attributes', () => {
    const dom = installInstrumentedDom();
    try {
      const chatEl = makeMountedChat(dom.body, [290, 291, 292, 293]);
      // Pre-set matching is_system on 290 and 292; mismatch on 291 and 293
      chatEl.children[0].setAttribute('is_system', 'true');
      chatEl.children[1].setAttribute('is_system', 'false'); // mismatch (should become 'true')
      chatEl.children[2].setAttribute('is_system', 'false');
      chatEl.children[3].setAttribute('is_system', 'true'); // mismatch (should become 'false')
      for (const el of chatEl.children) el.setAttributeCalls = 0;

      const chat = Array.from({ length: 300 }, (_, i) => ({
        is_user: false,
        is_system: i <= 291,
        extra: { [NS]: { mid: `m${i}`, autoHidden: true } },
      }));
      (globalThis as any).SillyTavern = { getContext: () => ({ chat }) };

      dom.querySelectorSpy.mockClear();
      dom.querySelectorAllSpy.mockClear();

      syncAutoHideDomOnly();

      expect(dom.querySelectorAllSpy).toHaveBeenCalledTimes(1);
      expect(dom.querySelectorSpy).toHaveBeenCalledTimes(0);
      expect(chatEl.children[0].setAttributeCalls).toBe(0);
      expect(chatEl.children[1].setAttributeCalls).toBe(1);
      expect(chatEl.children[1].getAttribute('is_system')).toBe('true');
      expect(chatEl.children[2].setAttributeCalls).toBe(0);
      expect(chatEl.children[3].setAttributeCalls).toBe(1);
      expect(chatEl.children[3].getAttribute('is_system')).toBe('false');
    } finally {
      dom.restore();
    }
  });
});

// ---- Test 2: renderSettings collapsed drawer lazy skip & expand flush ----

describe('M28.14 Part 2 — lazy renderSettings for collapsed drawer & instant flush on expand', () => {
  it('skips rebuilding collapsed settings drawer innerHTML during refreshUi() and immediately flushes when expanded', async () => {
    const dom = installInstrumentedDom();
    try {
      const extRoot = new SpyEl('div');
      extRoot.id = 'extensions_settings2';
      dom.body.appendChild(extRoot);

      (globalThis as any).SillyTavern = {
        getContext: () => ({
          chat: [],
          extensionSettings: {},
          saveSettingsDebounced: () => {},
          chatMetadata: {},
          characters: [],
          characterId: undefined,
        }),
      };

      const settings: StSettings = { ...ST_DEFAULTS, taskProfileId: '' };
      const fakeHost: any = {
        chatId: () => 'c1',
        isGroup: () => false,
        getCampaign: () => null,
        readTranscript: () => [],
      };
      const fakeEngine: any = {
        campaign: () => null,
        isBusy: () => false,
        status: { phase: 'idle', message: '' },
        settings: { debug: false },
        copilot: { phase: 'idle' },
        noticeSeq: 0,
        notices: [],
        stuck: () => false,
        storyNow: () => null,
        packInfo: () => null,
      };

      mountUi(fakeEngine, fakeHost, () => settings, () => null);
      const drawerBody = dom.doc.querySelector('#canon-engine-settings .canon-settings-body') as SpyEl;
      const drawerToggle = dom.doc.querySelector('#canon-engine-settings .inline-drawer-toggle') as SpyEl;
      expect(drawerBody).not.toBeNull();
      expect(drawerToggle).not.toBeNull();

      // Simulate collapsed inline drawer in a real browser (`offsetParent === null`)
      let collapsed = true;
      Object.defineProperty(drawerBody, 'offsetParent', {
        configurable: true,
        get: () => (collapsed ? null : extRoot),
      });

      drawerBody.innerHtmlWrites = 0;
      settings.taskProfileId = 'prof-updated';
      refreshUi();
      refreshUi();
      refreshUi();
      // ZERO drawer DOM rebuilds while hidden!
      expect(drawerBody.innerHtmlWrites).toBe(0);

      // User expands drawer and clicks toggle -> microtask immediately flushes latest settings
      collapsed = false;
      drawerToggle.dispatch('click');
      await Promise.resolve();
      expect(drawerBody.innerHtmlWrites).toBe(1);
      expect(drawerBody.innerHTML).toContain('分析连接已就绪');
    } finally {
      dom.restore();
    }
  });
});

// ---- Test 3: overview idle zero-polling, streaming height immunity, position listeners & card-map memo ----

describe('M28.14 Part 3 — overview idle zero polling, mobile reflow immunity, on-demand drag listeners & frame memoization', () => {
  it('does NOT poll read()/reference()/scene() while idle over 10s, refreshes live elapsed timer only when changed, and ignores mobile #sheld streaming height jitter', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-23T12:00:00Z'));
    const dom = installInstrumentedDom({ width: 390, height: 844 });
    try {
      const sheld = new SpyEl('div');
      sheld.id = 'sheld';
      dom.body.appendChild(sheld);

      // Ensure overview starts open (not folded into tab)
      dom.storage.setItem('canon.overview.visible', '1');
      dom.storage.setItem('canon.overview.compact', '0');

      const readSpy = vi.fn(() => undefined);
      const refSpy = vi.fn(() => undefined);
      const fakeEngine: any = {
        current: null,
        campaign: () => ({
          enabled: true,
          revision: 1,
          uiPreferences: { spoilers: false },
          assetJournal: [],
        }),
        storyNow: () => 0,
        pacing: () => 'standard',
        livingWorldMode: () => 'off',
        livingWorldUnreadCount: () => 0,
        livingWorldRevision: () => '0',
      };

      const hud = mountOverview(fakeEngine, () => {}, readSpy, undefined, refSpy);
      const startedAt = Date.now() - 5000;
      const fakeCenter: any = {
        latest: { op: 'normal', started: startedAt, ended: Date.now(), calls: [], steps: [] },
        needsAttention: false,
        liveLabel: () => '',
        stages: () => '',
        show: () => {},
        observe: () => () => {},
      };

      hud.update(fakeCenter);
      dom.flushRaf();
      expect(readSpy).toHaveBeenCalledTimes(1);

      // 1. Idle state: advance 10 seconds -> ZERO calls to read() or reference()!
      readSpy.mockClear();
      refSpy.mockClear();
      vi.advanceTimersByTime(10_000);
      expect(readSpy).toHaveBeenCalledTimes(0);
      expect(refSpy).toHaveBeenCalledTimes(0);

      // 2. Mobile #sheld streaming height growth (20 times, same width 390): ZERO reflows/fit() calls!
      const overviewEl = dom.doc.getElementById('ce-overview') as SpyEl;
      const rectSpy = vi.spyOn(overviewEl, 'getBoundingClientRect');
      const sheldObserver = dom.roCallbacks.find((r) => r.target === sheld);
      expect(sheldObserver).toBeDefined();
      for (let i = 0; i < 20; i++) {
        sheldObserver!.cb([{ contentRect: { width: 390, height: 600 + i * 24 } }]);
      }
      dom.flushRaf();
      expect(rectSpy).toHaveBeenCalledTimes(0);

      // 3. Active running turn: 1s timer updates elapsed time text without calling read()/reference()
      const liveStart = Date.now();
      fakeCenter.latest = { op: 'normal', started: liveStart, ended: undefined, calls: [], steps: [] };
      hud.update(fakeCenter);
      dom.flushRaf();
      readSpy.mockClear();
      refSpy.mockClear();
      const timeEl = overviewEl.querySelector('time') as SpyEl;
      timeEl.textContentWrites = 0;

      vi.advanceTimersByTime(3_000);
      expect(timeEl.textContent).toBe('0:03');
      expect(timeEl.textContentWrites).toBe(3);
      expect(readSpy).toHaveBeenCalledTimes(0);
      expect(refSpy).toHaveBeenCalledTimes(0);

      hud.destroy();
    } finally {
      dom.restore();
    }
  });

  it('floatingPosition registers 0 idle window pointermove listeners, binds only during drag, and uses passive visualViewport listeners', () => {
    const dom = installInstrumentedDom({ width: 390, height: 844 });
    try {
      const root = new SpyEl('aside');
      root.dataset.mode = 'tab';
      const tab = new SpyEl('button');
      tab.className = 'co-tab';
      root.appendChild(tab);
      dom.body.appendChild(root);

      const pos = floatingPosition(root as any);
      pos.fit();

      // Idle: ZERO global window pointermove listeners!
      expect(dom.winListeners.get('pointermove')?.length ?? 0).toBe(0);

      // visualViewport scroll & resize MUST be registered with { passive: true }
      const vpScrollCall = dom.visualViewport.addEventListener.mock.calls.find(([t]) => t === 'scroll');
      const vpResizeCall = dom.visualViewport.addEventListener.mock.calls.find(([t]) => t === 'resize');
      expect(vpScrollCall?.[2]).toEqual({ passive: true });
      expect(vpResizeCall?.[2]).toEqual({ passive: true });

      // Pointer down on .co-tab binds window pointermove
      root.dispatch('pointerdown', { target: tab, isPrimary: true, button: 0, pointerId: 7, pointerType: 'touch', clientX: 200, clientY: 200 });
      expect(dom.winListeners.get('pointermove')?.length ?? 0).toBe(1);

      // Pointer up cleans up back to ZERO!
      for (const l of [...(dom.winListeners.get('pointerup') ?? [])]) l.fn({ pointerId: 7 });
      expect(dom.winListeners.get('pointermove')?.length ?? 0).toBe(0);

      pos.destroy();
    } finally {
      dom.restore();
    }
  });

  it('card-map frame(c) memoizes repeated text regex scans and invalidates immediately when message text changes', () => {
    const matchAllSpy = vi.spyOn(String.prototype, 'matchAll');
    const text1 = '角色站在港口。<CharacterStatus>HP: 100</CharacterStatus><UpdateVariable>x</UpdateVariable><StatusPlaceHolder/>';
    const chatCtx = { chat: [{ is_user: false, is_system: false, mes: text1, swipe_id: 0 }] };

    const first = frame(chatCtx);
    expect(first.hasPatch).toBe(true);
    expect(first.hasPlaceholder).toBe(true);
    expect(first.tags).toContain('characterstatus');
    const callsAfterFirst = matchAllSpy.mock.calls.length;
    expect(callsAfterFirst).toBeGreaterThan(0);

    // Mutating returned array must not corrupt cached scan
    first.tags.push('tampered');

    // Second call with identical text reference hits 1-slot cache (0 extra matchAll calls!)
    const second = frame(chatCtx);
    expect(matchAllSpy.mock.calls.length).toBe(callsAfterFirst);
    expect(second.tags).toContain('characterstatus');
    expect(second.tags).not.toContain('tampered');
    expect(second.hasPatch).toBe(true);
    expect(second.hasPlaceholder).toBe(true);

    // Changing text invalidates cache and re-scans
    chatCtx.chat[0].mes = '纯文本回复，没有任何状态栏或补丁。';
    const third = frame(chatCtx);
    expect(matchAllSpy.mock.calls.length).toBeGreaterThan(callsAfterFirst);
    expect(third.hasPatch).toBe(false);
    expect(third.hasPlaceholder).toBe(false);
    expect(third.tags).toEqual(['status']);
  });
});

// ---- Test 4: WriterLock stops 2s localStorage heartbeat while holding Web Lock ----

describe('M28.14 Part 4 — WriterLock stops idle localStorage heartbeat when holding Web Lock', () => {
  it('performs 0 localStorage.setItem heartbeat writes over 10s once Web Lock is held, while keeping fallback heartbeat without Web Locks', async () => {
    vi.useFakeTimers();
    const data = new Map<string, string>();
    const setItem = vi.fn((k: string, v: string) => void data.set(k, v));
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => data.get(k) ?? null,
      setItem,
      removeItem: (k: string) => void data.delete(k),
    });

    const held = new Set<string>();
    vi.stubGlobal('navigator', {
      locks: {
        async request(name: string, _o: { ifAvailable: boolean }, cb: (lock: unknown) => unknown) {
          await Promise.resolve();
          if (held.has(name)) return cb(null);
          held.add(name);
          try { return await cb({ name }); } finally { held.delete(name); }
        },
      },
    });

    const lockWithWebLocks = new WriterLock('tab-a');
    expect(await lockWithWebLocks.acquire('s1')).toBe(true);
    setItem.mockClear();

    vi.advanceTimersByTime(10_000);
    expect(lockWithWebLocks.isOwner()).toBe(true);
    expect(setItem).toHaveBeenCalledTimes(0);
    lockWithWebLocks.release();

    // Without Web Locks: fallback heartbeat must still run every 2s
    vi.stubGlobal('navigator', {});
    const fallbackLock = new WriterLock('tab-b');
    expect(await fallbackLock.acquire('s2')).toBe(true);
    setItem.mockClear();
    vi.advanceTimersByTime(6_000);
    expect(setItem.mock.calls.length).toBeGreaterThanOrEqual(3);
    fallbackLock.release();
  });
});

// ---- Test 5: Shift Left static performance & thermal guardrails ----

describe('M28.14 Part 5 — Shift Left static CSS, scroll listener & 3D idle sleep guardrails', () => {
  const repoRoot = resolve(process.cwd());

  it('style.css uses GPU-composited canon-pulse (no box-shadow), disables backdrop-filter on mobile, and applies layout/style containment', () => {
    const css = readFileSync(resolve(repoRoot, 'style.css'), 'utf8');
    const pulseMatch = /@keyframes\s+canon-pulse\s*\{[^}]*(?:\{[^}]*\}[^}]*)*\}/.exec(css);
    expect(pulseMatch).not.toBeNull();
    expect(pulseMatch![0]).not.toContain('box-shadow');
    expect(pulseMatch![0]).toContain('opacity');
    expect(pulseMatch![0]).toContain('transform');

    expect(css).toMatch(/#canon-engine-status\s*,\s*#ce-overview\s*\{[^}]*contain\s*:\s*layout\s+style/s);
    expect(css).toMatch(/@media\s*\(pointer:\s*coarse\)\s*,\s*\(max-width:\s*768px\)\s*\{[\s\S]*?backdrop-filter\s*:\s*none\s*!important/);
  });

  it('ui.ts installTips scroll listener is passive and short-circuits immediately when no tooltip is open', () => {
    const uiSrc = readFileSync(resolve(repoRoot, 'src/hosts/sillytavern/ui.ts'), 'utf8');
    expect(uiSrc).toMatch(/const\s+hide\s*=\s*\(\)\s*=>\s*\{\s*if\s*\(\s*!tipFor\s*\)\s*return;/);
    expect(uiSrc).toMatch(/window\.addEventListener\(\s*['"]scroll['"]\s*,\s*hide\s*,\s*\{\s*capture:\s*true\s*,\s*passive:\s*true\s*\}\s*\)/);
  });

  it('spacetime3d removes idle renderCount%2 redraws, caps coarse-pointer DPR at 1.5, and pauses rAF on visibilitychange', () => {
    const st3dSrc = readFileSync(resolve(repoRoot, 'src/spacetime3d/index.ts'), 'utf8');
    expect(st3dSrc).not.toContain('renderCount % 2 === 0');
    expect(st3dSrc).toContain('pointer: coarse');
    expect(st3dSrc).toContain('1.5');
    expect(st3dSrc).toContain('visibilitychange');
  });
});
