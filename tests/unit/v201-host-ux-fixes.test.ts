// v2.0.1 Host Modal & UX Fixes (B-01 .. B-11, U-07, U-03)
// Covers all host UI modal / drawer / status / guide / asset / vector / preset / atlas / inspector / bind-clock / theme fixes
// with real DOM runtime execution, zero paid network calls, and zero third-party franchise names.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, setLang } from '../../src/core';
import { createInspector } from '../../src/core/ui/inspector';
import { renderAssets, type AssetView } from '../../src/hosts/sillytavern/asset-ui';
import { AtlasSync } from '../../src/hosts/sillytavern/atlas-sync';
import { openAtlas } from '../../src/hosts/sillytavern/atlas-ui';
import { createGuide } from '../../src/hosts/sillytavern/guide';
import { openTaskPresetDialog } from '../../src/hosts/sillytavern/task-preset-ui';
import { mountUi, openBindWizard, openWorldProfilesDialog, refreshUi, syncHostTheme } from '../../src/hosts/sillytavern/ui';
import { formatErrorHeadline, renderErrorCard } from '../../src/hosts/sillytavern/ui-feedback';
import { openVectorRecallDialog } from '../../src/hosts/sillytavern/vector-recall-ui';
import { ROOT } from './helpers';

type AssetDraft = Parameters<typeof renderAssets>[1];

// ===========================================================================
// Lightweight Self-Contained MiniDOM + Fake IndexedDB + Storage Harness
// ===========================================================================

class MiniClassList {
  private set = new Set<string>();
  add(...tokens: string[]) { for (const t of tokens) if (t) this.set.add(t); }
  remove(...tokens: string[]) { for (const t of tokens) this.set.delete(t); }
  contains(t: string) { return this.set.has(t); }
  toggle(t: string, force?: boolean) {
    if (force === undefined) {
      if (this.set.has(t)) { this.set.delete(t); return false; }
      this.set.add(t);
      return true;
    }
    if (force) this.set.add(t);
    else this.set.delete(t);
    return force;
  }
  setFromString(s: string) {
    this.set.clear();
    for (const p of s.split(/\s+/)) if (p) this.set.add(p);
  }
  toString() { return [...this.set].join(' '); }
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
  placeholder = '';
  checked = false;
  selected = false;
  disabled = false;
  hidden = false;
  inert = false;
  open = false;
  isConnected = true;
  scrollTop = 0;
  clientWidth = 1440;
  min = '';
  max = 1;
  validity = { badInput: false };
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
  ontoggle: (() => void) | null = null;
  private _text = '';
  private _rawHtml = '';
  private _parts: Array<string | MiniEl> = [];

  constructor(tag: string) { this.tagName = tag.toUpperCase(); }
  get className() { return this.classList.toString(); }
  set className(v: string) { this.classList.setFromString(String(v ?? '')); }
  get options(): MiniEl[] { return this.children.filter((c) => c.tagName === 'OPTION'); }
  get selectedOptions(): MiniEl[] { return this.options.filter((o) => o.selected || o.value === this.value); }
  get valueAsNumber(): number { return this.validity.badInput || this.value.trim() === '' ? Number.NaN : Number(this.value); }
  get childElementCount(): number { return this.children.length; }
  get firstElementChild(): MiniEl | null { return this.children[0] ?? null; }
  get lastElementChild(): MiniEl | null { return this.children[this.children.length - 1] ?? null; }
  get nextElementSibling(): MiniEl | null {
    if (!this.parentElement) return null;
    const i = this.parentElement.children.indexOf(this);
    return i >= 0 ? (this.parentElement.children[i + 1] ?? null) : null;
  }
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
    else if (k === 'placeholder') this.placeholder = s;
    else if (k === 'min') this.min = s;
    else if (k === 'max') this.max = Number(s);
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
    if (k === 'type') return this.type || null;
    if (k === 'value') return this.value;
    if (k === 'title') return this.title || null;
    if (k === 'placeholder') return this.placeholder || null;
    if (k === 'hidden') return this.hidden ? '' : null;
    if (k === 'disabled') return this.disabled ? '' : null;
    if (k === 'open') return this.open ? '' : null;
    if (k.startsWith('data-')) {
      const dk = camelDataKey(k.slice(5));
      return dk in this.dataset ? this.dataset[dk] : null;
    }
    return this.attrs.get(k) ?? null;
  }
  hasAttribute(name: string): boolean { return this.getAttribute(name) !== null; }
  getAttributeNames(): string[] { return [...this.attrs.keys()]; }
  toggleAttribute(name: string, force?: boolean): boolean {
    const has = this.hasAttribute(name);
    const next = force !== undefined ? force : !has;
    if (next) this.setAttribute(name, '');
    else this.removeAttribute(name);
    return next;
  }
  removeAttribute(name: string) {
    const k = name.toLowerCase();
    this.attrs.delete(k);
    if (k === 'disabled') this.disabled = false;
    else if (k === 'hidden') this.hidden = false;
    else if (k === 'open') this.open = false;
    else if (k === 'checked') this.checked = false;
    else if (k.startsWith('data-')) delete this.dataset[camelDataKey(k.slice(5))];
  }
  appendChild(child: MiniEl) {
    if (child.parentElement) child.remove();
    child.parentElement = this;
    child.isConnected = this.isConnected;
    this.children.push(child);
    this._parts.push(child);
    return child;
  }
  append(...nodes: Array<MiniEl | string>) {
    for (const n of nodes) {
      if (typeof n === 'string') this.appendText(n);
      else this.appendChild(n);
    }
  }
  prepend(...nodes: Array<MiniEl | string>) {
    for (const n of [...nodes].reverse()) {
      if (typeof n === 'string') this._parts.unshift(n);
      else {
        if (n.parentElement) n.remove();
        n.parentElement = this;
        n.isConnected = this.isConnected;
        this.children.unshift(n);
        this._parts.unshift(n);
      }
    }
  }
  insertBefore(child: MiniEl, ref: MiniEl | null) {
    if (!ref) return this.appendChild(child);
    if (child.parentElement) child.remove();
    const idx = this.children.indexOf(ref);
    if (idx < 0) return this.appendChild(child);
    child.parentElement = this;
    child.isConnected = this.isConnected;
    this.children.splice(idx, 0, child);
    this._parts.splice(idx, 0, child);
    return child;
  }
  replaceChildren(...nodes: Array<MiniEl | string>) {
    for (const c of this.children) c.parentElement = null;
    this.children = [];
    this._parts = [];
    this._text = '';
    this._rawHtml = '';
    this.append(...nodes);
  }
  remove() {
    if (this.parentElement) {
      const i = this.parentElement.children.indexOf(this);
      if (i >= 0) this.parentElement.children.splice(i, 1);
      const pi = this.parentElement._parts.indexOf(this);
      if (pi >= 0) this.parentElement._parts.splice(pi, 1);
      this.parentElement = null;
    }
    this.isConnected = false;
  }
  insertAdjacentHTML(_pos: string, html: string) {
    parseHtmlInto(this, html);
    this._rawHtml += html;
  }
  contains(other: any): boolean {
    let cur = other as MiniEl | null;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentElement;
    }
    return false;
  }
  showModal() { this.open = true; this.attrs.set('open', ''); }
  close() {
    const was = this.open;
    this.open = false;
    this.attrs.delete('open');
    if (was) {
      this.onclose?.();
      this.dispatchEvent({ type: 'close', target: this });
    }
  }
  focus() {}
  scrollIntoView() {}
  getBoundingClientRect() { return { top: 0, left: 0, bottom: 20, right: 200, width: 200, height: 20 }; }
  setCustomValidity() {}
  add(opt: any) { if (opt instanceof MiniEl) this.appendChild(opt); }
  addEventListener(type: string, fn: (ev: any) => void) {
    const list = this.listeners.get(type) ?? [];
    list.push(fn);
    this.listeners.set(type, list);
  }
  removeEventListener(type: string, fn: (ev: any) => void) {
    const list = this.listeners.get(type);
    if (!list) return;
    const i = list.indexOf(fn);
    if (i >= 0) list.splice(i, 1);
  }
  dispatchEvent(ev: any): boolean {
    const event = typeof ev === 'string' ? { type: ev } : { ...ev };
    event.target ??= this;
    event.preventDefault ??= () => { event.defaultPrevented = true; };
    event.stopPropagation ??= () => { event._stopped = true; };
    let cur: MiniEl | null = this;
    const bubbles = !['close', 'cancel', 'focus', 'blur'].includes(event.type);
    while (cur) {
      event.currentTarget = cur;
      const propHandler = (cur as any)['on' + event.type];
      if (typeof propHandler === 'function') propHandler.call(cur, event);
      const list = cur.listeners.get(event.type) ?? [];
      for (const fn of [...list]) fn.call(cur, event);
      if (!bubbles || event._stopped) break;
      cur = cur.parentElement;
    }
    return !event.defaultPrevented;
  }
  click() {
    if (this.disabled) return;
    if (this.tagName === 'INPUT' && this.type === 'checkbox') {
      this.checked = !this.checked;
      this.dispatchEvent({ type: 'change', target: this });
      return;
    }
    this.dispatchEvent({ type: 'click', target: this });
  }
  matches(selector: string): boolean { return selectorMatches(this, selector); }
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
    const walk = (node: MiniEl) => {
      for (const ch of node.children) {
        if (ch.matches(selector)) out.push(ch);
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

function matchSingleSelector(el: MiniEl, rawSel: string): boolean {
  const sel = rawSel.trim();
  if (!sel || sel === '*') return true;
  let rest = sel;
  const tagMatch = rest.match(/^[a-zA-Z][a-zA-Z0-9_-]*/);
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
      const attrName = m[1];
      const expected = m[2] ?? m[3] ?? m[4];
      const actual = el.getAttribute(attrName);
      if (expected === undefined) {
        if (actual === null) return false;
      } else if (actual !== expected) {
        return false;
      }
      rest = rest.slice(m[0].length);
    } else {
      return false;
    }
  }
  return true;
}

function selectorMatches(el: MiniEl, selector: string): boolean {
  for (const part of selector.split(',')) {
    const trimmed = part.trim().replace(/^:scope\s*>\s*/, '');
    if (!trimmed) continue;
    const tokens = trimmed.split(/\s+/).filter(Boolean);
    if (tokens.length === 0) continue;
    let idx = tokens.length - 1;
    let cur: MiniEl | null = el;
    if (!matchSingleSelector(cur, tokens[idx])) continue;
    idx--;
    let ok = true;
    while (idx >= 0) {
      if (tokens[idx] === '>') {
        idx--;
        cur = cur?.parentElement ?? null;
        if (!cur || !matchSingleSelector(cur, tokens[idx])) { ok = false; break; }
        idx--;
        continue;
      }
      let p: MiniEl | null = cur?.parentElement ?? null;
      let found = false;
      while (p) {
        if (matchSingleSelector(p, tokens[idx])) { cur = p; found = true; break; }
        p = p.parentElement;
      }
      if (!found) { ok = false; break; }
      idx--;
    }
    if (ok) return true;
  }
  return false;
}

function parseHtmlInto(parent: MiniEl, html: string): void {
  const stack: MiniEl[] = [parent];
  const tokenRe = /<!--[\s\S]*?-->|<\/([a-zA-Z0-9_-]+)\s*>|<([a-zA-Z0-9_-]+)((?:\s+[^<>]*?)?)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(html)) !== null) {
    const top = stack[stack.length - 1];
    if (m[0].startsWith('<!--')) continue;
    if (m[1]) {
      const closeTag = m[1].toUpperCase();
      for (let i = stack.length - 1; i >= 1; i--) {
        if (stack[i].tagName === closeTag) { stack.length = i; break; }
      }
      continue;
    }
    if (m[2]) {
      const tag = m[2].toLowerCase();
      const attrText = m[3] || '';
      const selfClose = Boolean(m[4]) || VOID_TAGS.has(tag);
      const node = new MiniEl(tag);
      const attrRe = /([a-zA-Z0-9_:@-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
      let am: RegExpExecArray | null;
      while ((am = attrRe.exec(attrText)) !== null) {
        const k = am[1];
        const v = am[2] ?? am[3] ?? am[4] ?? '';
        node.setAttribute(k, unescHtml(v));
      }
      top.appendChild(node);
      if (tag === 'option' && top.tagName === 'SELECT' && (node.selected || top.value === '')) {
        if (node.selected) top.value = node.value;
      }
      if (!selfClose) stack.push(node);
      continue;
    }
    if (m[5]) {
      const decoded = unescHtml(m[5]);
      top.appendText(decoded);
      if (top.tagName === 'TEXTAREA') top.value += decoded;
    }
  }
}

function createFakeStorage() {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    key(i: number) { return [...map.keys()][i] ?? null; },
    getItem(k: string) { return map.has(k) ? map.get(k)! : null; },
    setItem(k: string, v: string) { map.set(String(k), String(v)); },
    removeItem(k: string) { map.delete(k); },
    clear() { map.clear(); },
  };
}

function createFakeIndexedDb() {
  const store = new Map<string, any>();
  return {
    store,
    indexedDB: {
      open(_name: string, _ver?: number) {
        const req: any = { result: null, onupgradeneeded: null, onsuccess: null, onerror: null };
        const db = {
          createObjectStore() {},
          close() {},
          transaction(_name: string, _mode?: string) {
            const tx: any = { oncomplete: null, onabort: null };
            tx.objectStore = () => ({
              get(key: string) {
                const op: any = { result: store.get(key) };
                queueMicrotask(() => tx.oncomplete?.());
                return op;
              },
              put(val: any, key: string) {
                store.set(key, structuredClone(val));
                const op: any = { result: key };
                queueMicrotask(() => tx.oncomplete?.());
                return op;
              },
              delete(key: string) {
                store.delete(key);
                const op: any = {};
                queueMicrotask(() => tx.oncomplete?.());
                return op;
              },
              getAllKeys() {
                const op: any = { result: [...store.keys()], onsuccess: null, onerror: null };
                queueMicrotask(() => op.onsuccess?.());
                return op;
              },
            });
            return tx;
          },
        };
        queueMicrotask(() => {
          req.result = db;
          req.onsuccess?.();
        });
        return req;
      },
    },
  };
}

function installMiniEnv(opts?: {
  stContext?: any;
  theme?: 'light' | 'dark';
  prefersLight?: boolean;
}) {
  const docEl = new MiniEl('html');
  const head = new MiniEl('head');
  const body = new MiniEl('body');
  docEl.appendChild(head);
  docEl.appendChild(body);
  if (opts?.theme) docEl.setAttribute('data-theme', opts.theme);

  const ls = createFakeStorage();
  const idb = createFakeIndexedDb();
  const doc: any = {
    documentElement: docEl,
    head,
    body,
    hidden: false,
    activeElement: null,
    createElement: (tag: string) => new MiniEl(tag),
    getElementById: (id: string) => docEl.querySelector(`#${id}`),
    querySelector: (sel: string) => docEl.querySelector(sel),
    querySelectorAll: (sel: string) => docEl.querySelectorAll(sel),
    addEventListener: (t: string, fn: any) => docEl.addEventListener(t, fn),
    removeEventListener: (t: string, fn: any) => docEl.removeEventListener(t, fn),
  };
  const win: any = {
    document: doc,
    localStorage: ls,
    innerWidth: 1440,
    innerHeight: 900,
    matchMedia: (q: string) => ({
      matches: q.includes('light') ? Boolean(opts?.prefersLight) : !opts?.prefersLight,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
    getComputedStyle: () => ({
      backgroundColor: opts?.theme === 'light' ? 'rgb(245, 245, 245)' : 'rgb(24, 24, 28)',
      color: opts?.theme === 'light' ? 'rgb(20, 20, 24)' : 'rgb(235, 235, 240)',
      getPropertyValue: () => '',
    }),
    addEventListener: () => {},
    removeEventListener: () => {},
    SillyTavern: { getContext: () => opts?.stContext ?? {} },
  };
  (globalThis as any).document = doc;
  (globalThis as any).window = win;
  (globalThis as any).SillyTavern = win.SillyTavern;
  (globalThis as any).localStorage = ls;
  (globalThis as any).indexedDB = idb.indexedDB;
  (globalThis as any).location = { hostname: '127.0.0.1', origin: 'http://127.0.0.1:8000', protocol: 'http:' };
  (globalThis as any).HTMLElement = MiniEl;
  (globalThis as any).HTMLDialogElement = MiniEl;
  (globalThis as any).Option = class extends MiniEl {
    constructor(text = '', val = '') { super('option'); this.textContent = text; this.value = val; }
  };
  (globalThis as any).requestAnimationFrame = (fn: () => void) => { fn(); return 1; };
  (globalThis as any).cancelAnimationFrame = () => {};
  return { doc, docEl, head, body, win, ls, idb };
}

function makeUiHarness(opts?: {
  chat?: any[];
  taskProfileId?: string;
  lang?: 'zh' | 'en';
  pendingBackfill?: boolean;
  cardDate?: string;
  worldProfiles?: Record<string, any>;
  theme?: 'light' | 'dark';
  campaign?: any;
}) {
  setLang(opts?.lang ?? 'zh');
  const settings: any = {
    ...DEFAULT_SETTINGS,
    uiLang: opts?.lang ?? 'zh',
    taskProfileId: opts?.taskProfileId ?? '',
    worldProfiles: opts?.worldProfiles ?? {},
  };
  const chat = opts?.chat ?? [{ is_user: false, mes: '欢迎来到港口酒馆。' }];
  const stContext: any = {
    accountsEnabled: false,
    characterId: 0,
    characters: [{ avatar: 'harbor_chronicle.png', name: '港口编年史', data: { extensions: { world: '' } } }],
    chat,
    chatMetadata: { canonEngine: {} },
    extensionSettings: { canonEngine: settings },
    saveSettingsDebounced: vi.fn(),
    getRequestHeaders: () => ({ 'Content-Type': 'application/json' }),
    ConnectionManagerRequestService: {
      getSupportedProfiles: () => [{ id: 'p-fast', name: '快速模型', model: 'demo-fast' }],
    },
  };
  const env = installMiniEnv({ stContext, theme: opts?.theme ?? 'dark' });
  const extSettings = new MiniEl('div');
  extSettings.id = 'extensions_settings2';
  const sendForm = new MiniEl('div');
  sendForm.id = 'send_form';
  env.body.appendChild(extSettings);
  env.body.appendChild(sendForm);

  const pendingCamp = opts?.pendingBackfill
    ? {
        enabled: true,
        sessionId: 'sess-1',
        branchId: 'br-1',
        packHash: 'h'.repeat(64),
        packVersion: '1.0.0',
        binding: { originDate: '2024-01-01', startTick: 480 },
        recoveryState: {
          status: 'error',
          errorKind: 'pending_backfill',
          reason: '检测到 18 条历史消息尚未解析，已暂停自动回填。',
        },
        uiPreferences: { spoilers: false },
      }
    : opts?.campaign ?? null;

  const engine: any = {
    settings,
    status: opts?.pendingBackfill
      ? { phase: 'error', errorKind: 'pending_backfill', pendingBackfillCount: 18, message: '检测到 18 条历史消息尚未解析', canCancel: false, canRetry: true }
      : { phase: 'idle', message: '', canCancel: false },
    copilot: { phase: 'idle' },
    current: null,
    lastTimings: null,
    lastReport: null,
    campaign: () => pendingCamp,
    isBusy: () => false,
    stuck: () => false,
    packMissing: () => false,
    packOutdated: () => false,
    packInfo: () => ({ title: '港口纪事', version: '1.0.0' }),
    pendingLeap: () => null,
    storyNow: () => 480,
    originalProgress: () => null,
    previewPack: () => ({
      ok: true,
      warnings: [],
      errors: [],
      summary: {
        title: '港口纪事',
        version: '1.0.0',
        packId: 'harbor-demo',
        hash: 'a'.repeat(64),
        originLabel: 'Day 0 = 1965-05-20',
        coverage: 'D0..D30',
        events: 0,
        hardCount: 0,
      },
    }),
    previewEvents: () => [],
    bind: vi.fn(async () => ({ ok: true })),
    reconcile: vi.fn(async () => {}),
    cancel: vi.fn(),
    retry: vi.fn(async () => {}),
    adoptTakeoverScope: vi.fn(async () => {}),
    subscribe: () => () => {},
  };
  const cardDateSpy = vi.fn(() => opts?.cardDate);
  const host: any = {
    chatId: () => 'chat-1',
    isGroup: () => false,
    getCampaign: () => pendingCamp,
    setCampaign: vi.fn(),
    saveChat: vi.fn(async () => {}),
    readTranscript: () => chat.map((m, i) => ({ mid: `m${i}`, role: m.is_user ? 'user' : 'gm', text: m.mes })),
    cardDate: cardDateSpy,
    sceneTracker: { status: () => ({ scene: null }) },
  };
  mountUi(engine, host, () => settings, () => ({ isOwner: () => true } as any));
  if (opts?.cardDate !== undefined) host.cardDate = cardDateSpy;
  return { ...env, host, engine, settings, stContext, cardDateSpy };
}

afterEach(() => {
  vi.restoreAllMocks();
  setLang('zh');
  delete (globalThis as any).document;
  delete (globalThis as any).window;
  delete (globalThis as any).SillyTavern;
  delete (globalThis as any).localStorage;
  delete (globalThis as any).indexedDB;
  delete (globalThis as any).HTMLElement;
  delete (globalThis as any).HTMLDialogElement;
});

// ===========================================================================
// B-01: Desensitize #ce-world-profiles placeholder
// ===========================================================================
describe('B-01: #ce-world-profiles placeholder desensitization', () => {
  it('uses generic neutral placeholder and has zero third-party franchise placeholders in owned host UI files', async () => {
    const h = makeUiHarness();
    await openWorldProfilesDialog();
    const dlg = h.body.querySelector<MiniEl>('#ce-world-profiles')!;
    expect(dlg).toBeTruthy();
    const nameInput = dlg.querySelector<MiniEl>('#wp-create-name')!;
    expect(nameInput.placeholder).toBe('例如：主线篇 / 架空分支 MOD');
    expect(nameInput.placeholder).not.toMatch(/冬木/);

    const ownedFiles = [
      'src/hosts/sillytavern/ui.ts',
      'src/hosts/sillytavern/guide.ts',
      'src/hosts/sillytavern/asset-ui.ts',
      'src/hosts/sillytavern/vector-recall-ui.ts',
      'src/hosts/sillytavern/task-preset-ui.ts',
      'src/hosts/sillytavern/atlas-ui.ts',
      'src/hosts/sillytavern/atlas-controls.ts',
      'src/hosts/sillytavern/atlas-sync.ts',
      'src/hosts/sillytavern/atlas-triage.ts',
      'src/hosts/sillytavern/ui-feedback.ts',
      'src/core/ui/inspector.ts',
    ];
    for (const rel of ownedFiles) {
      const src = readFileSync(join(ROOT, rel), 'utf8');
      expect(src, `${rel} should not contain franchise placeholder`).not.toContain('冬木篇');
    }
  });
});

// ===========================================================================
// B-02: #ce-guide Step 4 reassuring v2.0 copy & scrollable layout hooks
// ===========================================================================
describe('B-02: #ce-guide Step 4 copy & scrollable structure', () => {
  it('shows reassuring v2.0 0-call default explanation instead of scary legacy warning and provides scroll hooks', () => {
    const msgs = Array.from({ length: 25 }, (_, i) => ({ is_user: i % 2 === 1, mes: `第 ${i} 楼对话` }));
    const settings: any = { ...DEFAULT_SETTINGS, taskProfileId: 'p-fast' };
    const env = installMiniEnv({
      stContext: {
        accountsEnabled: false,
        characterId: 0,
        characters: [{ avatar: 'story.png', name: '白帆港口' }],
        chat: msgs,
        chatMetadata: {},
        extensionSettings: { canonEngine: settings },
        saveSettingsDebounced: vi.fn(),
      },
    });
    const host: any = { chatId: () => 'c1', isGroup: () => false, getCampaign: () => null };
    const engine: any = { isBusy: () => false, status: { phase: 'idle' }, packMissing: () => false, packOutdated: () => false };
    const guide = createGuide(host, engine, {
      settings: () => settings,
      refresh: vi.fn(),
      studio: vi.fn(),
      bridge: vi.fn(),
      bind: vi.fn(),
      profiles: () => '<option value="p-fast">快速</option>',
      applyProfile: vi.fn(),
    });

    // Step 1 (index 0) & Step 4 (index 3)
    guide.open(3);
    const dlg = env.body.querySelector<MiniEl>('#ce-guide')!;
    expect(dlg).toBeTruthy();
    expect(dlg.querySelector('.cg-body')).toBeTruthy();
    expect(dlg.querySelector('main.cg-step-scroll')).toBeTruthy();
    expect(dlg.querySelector('section.cg-step-content')).toBeTruthy();
    expect(dlg.querySelector('footer.cg-footer')).toBeTruthy();

    const step4Text = dlg.querySelector('section.cg-step-content')!.textContent;
    expect(step4Text).toContain('本局已有 25 条旧消息');
    expect(step4Text).toContain('仅从当前最新楼层起跑（0 历史回填调用）');
    expect(step4Text).toContain('不会自动重跑旧楼');
    expect(step4Text).not.toContain('可能发送大量内容给模型');
    expect(step4Text).not.toContain('确认绑定会检查已有剧情');
    expect(dlg.querySelector('section.cg-step-content .cg-note-safe')).toBeTruthy();
    expect(dlg.querySelector('section.cg-step-content .cg-cost')).toBeNull();
    // Action buttons stay cleanly inside scrollable step content (separate from footer)
    expect(dlg.querySelector('section.cg-step-content [data-guide="file"]')).toBeTruthy();
    expect(dlg.querySelector('section.cg-step-content [data-guide="sandbox"]')).toBeTruthy();
    guide.cancel();
  });
});

// ===========================================================================
// B-03: #ce-assets left sidebar Free vs Paid split
// ===========================================================================
describe('B-03: #ce-assets sidebar Free vs Paid sections', () => {
  it('splits .as-tools into .as-side-free (0费用) and .as-side-ai (按次计费) when InitVar exists, and hides free import on non-MVU cards', () => {
    installMiniEnv();
    const root = new MiniEl('div');
    root.innerHTML = '<div class="as-owners"></div><div class="as-tools"></div><div data-as-body></div>';
    const draft = {
      actors: [{ id: 'p', name: '旅人', kind: 'person', player: true }],
      data: { version: 1, ops: [] },
      entries: [{ index: 0, mid: 'm0', vid: 'v0', role: 'gm', text: '开局' }],
      sheets: new Map(),
    } as unknown as AssetDraft;
    const view: AssetView = { actor: 'p', tab: 0 };

    // 1. With [InitVar] candidates -> both Free and Paid groups rendered
    renderAssets(root as unknown as HTMLElement, draft, view, false, vi.fn(), vi.fn(), vi.fn(), {
      initVarEntries: [{
        book: '港口设定集',
        uid: '1',
        title: '[InitVar] 初始状态',
        content: JSON.stringify({ 玩家: { 金币: 50, 物品栏: { 铜罗盘: { 数量: 1 } } } }),
      }],
    });
    const tools = root.querySelector<MiniEl>('.as-tools')!;
    const freeGroup = tools.querySelector<MiniEl>('.as-side-group.as-side-free')!;
    const aiGroup = tools.querySelector<MiniEl>('.as-side-group.as-side-ai')!;
    expect(freeGroup).toBeTruthy();
    expect(aiGroup).toBeTruthy();
    expect(freeGroup.textContent).toContain('本地导入（0 费用）');
    expect(freeGroup.querySelector('[data-asset="initvar"]')?.textContent).toContain('从 [InitVar] 导入初始资产（0 费用）');
    expect(aiGroup.textContent).toContain('AI 辅助整理（按次计费 · 发送前确认）');
    expect(aiGroup.querySelector('[data-asset="ask:turn"]')).toBeTruthy();
    expect(aiGroup.querySelector('[data-asset="ask:audit"]')).toBeTruthy();
    expect(aiGroup.querySelector('[data-asset="ask:init"]')).toBeTruthy();
    expect(aiGroup.querySelector('[data-asset="initvar"]')).toBeNull();

    // 2. Without [InitVar] (non-MVU card) -> zero InitVar clutter, paid group still clearly labeled
    const root2 = new MiniEl('div');
    root2.innerHTML = '<div class="as-owners"></div><div class="as-tools"></div><div data-as-body></div>';
    renderAssets(root2 as unknown as HTMLElement, draft, view, false, vi.fn(), vi.fn(), vi.fn());
    const tools2 = root2.querySelector<MiniEl>('.as-tools')!;
    expect(tools2.querySelector('.as-side-free')).toBeNull();
    expect(tools2.querySelector('[data-asset="initvar"]')).toBeNull();
    expect(tools2.querySelector('.as-side-group.as-side-ai')?.textContent).toContain('AI 辅助整理（按次计费 · 发送前确认）');
  });
});

// ===========================================================================
// B-04: #ce-vector-recall OFF guidance & reassuring footer with 完成 button
// ===========================================================================
describe('B-04: #ce-vector-recall OFF hint and footer', () => {
  it('shows .vr-off-hint when OFF, toggles cleanly without network calls, and closes via [data-act="vr-done"]', () => {
    const env = installMiniEnv();
    const fetchSpy = vi.fn();
    (globalThis as any).fetch = fetchSpy;
    const settings: any = { ...DEFAULT_SETTINGS, vectorRecall: { enabled: false } };

    openVectorRecallDialog({
      host: { getCampaign: () => null } as any,
      engine: { campaign: () => null, current: null } as any,
      settings: () => settings,
      saveSettings: vi.fn(),
      onChanged: vi.fn(),
    });

    const dlg = env.body.querySelector<MiniEl>('#ce-vector-recall')!;
    expect(dlg).toBeTruthy();
    const offHint = dlg.querySelector<MiniEl>('.vr-off-hint')!;
    const body = dlg.querySelector<MiniEl>('#vr-config-body')!;
    const enabled = dlg.querySelector<MiniEl>('#vr-enabled')!;
    const footer = dlg.querySelector<MiniEl>('.vr-footer')!;
    const doneBtn = dlg.querySelector<MiniEl>('[data-act="vr-done"]')!;

    expect(offHint.hidden).toBe(false);
    expect(offHint.textContent).toContain('勾选上方开关即可展开服务商与密钥配置（仅勾选不会联网，也不会产生任何费用）');
    expect(body.hidden).toBe(true);
    expect(footer.textContent).toContain('修改即时自动保存 · 密钥仅存当前浏览器');
    expect(doneBtn.textContent).toBe('完成');

    // Toggle ON -> hides offHint, reveals config body, 0 network calls
    enabled.checked = true;
    enabled.dispatchEvent({ type: 'change', target: enabled });
    expect(offHint.hidden).toBe(true);
    expect(body.hidden).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();

    // Toggle OFF -> shows offHint again
    enabled.checked = false;
    enabled.dispatchEvent({ type: 'change', target: enabled });
    expect(offHint.hidden).toBe(false);
    expect(body.hidden).toBe(true);

    // Click 完成 -> closes & removes dialog cleanly
    doneBtn.click();
    expect(env.body.querySelector('#ce-vector-recall')).toBeNull();
  });
});

// ===========================================================================
// B-05: Amber protective badge for pending_backfill
// ===========================================================================
describe('B-05: #canon-engine-status paused-guard badge for pending_backfill', () => {
  it('renders paused-guard phase + protective label while keeping data-error-kind="pending_backfill"', () => {
    const h = makeUiHarness({ pendingBackfill: true, lang: 'zh' });
    const bar = h.body.querySelector<MiniEl>('#canon-engine-status')!;
    expect(bar.dataset.phase).toBe('paused-guard');
    expect(bar.dataset.errorKind).toBe('pending_backfill');
    const phaseText = bar.querySelector<MiniEl>('.canon-phase')!.textContent;
    expect(phaseText).toBe('已暂停保护');
    expect(phaseText).not.toBe('出错');

    // English mode
    setLang('en');
    refreshUi();
    expect(bar.dataset.phase).toBe('paused-guard');
    expect(bar.querySelector<MiniEl>('.canon-phase')!.textContent).toBe('Paused (guard)');
  });
});

// ===========================================================================
// B-06: Mandatory 分析用连接 first in 模型与回复 + 首次必选 badge
// ===========================================================================
describe('B-06: 分析用连接 at top of 模型与回复 with 首次必选 badge', () => {
  it('places taskProfileId first in secModel with .canon-req-badge when unset and hides badge once set', () => {
    const h = makeUiHarness({ taskProfileId: '' });
    const secModel = h.body.querySelector<MiniEl>('details[data-section="secModel"]')!;
    expect(secModel).toBeTruthy();

    // Verify document order inside secModel: taskProfileId MUST precede prompts, vecRow, presetRow
    const walkOrder: MiniEl[] = [];
    const collect = (node: MiniEl) => {
      for (const ch of node.children) { walkOrder.push(ch); collect(ch); }
    };
    collect(secModel);
    const idxProfile = walkOrder.findIndex((n) => n.getAttribute('data-set') === 'taskProfileId');
    const idxPrompts = walkOrder.findIndex((n) => n.getAttribute('data-act') === 'prompts');
    const idxVec = walkOrder.findIndex((n) => n.classList.contains('canon-vec-row'));
    const idxPreset = walkOrder.findIndex((n) => n.classList.contains('canon-preset-row'));
    expect(idxProfile).toBeGreaterThan(-1);
    expect(idxProfile).toBeLessThan(idxPrompts);
    expect(idxProfile).toBeLessThan(idxVec);
    expect(idxProfile).toBeLessThan(idxPreset);

    const badge = secModel.querySelector<MiniEl>('.canon-req-badge')!;
    expect(badge).toBeTruthy();
    expect(badge.textContent).toBe('首次必选');

    // Once taskProfileId is selected, badge disappears
    h.settings.taskProfileId = 'p-fast';
    refreshUi();
    const secModelAfter = h.body.querySelector<MiniEl>('details[data-section="secModel"]')!;
    expect(secModelAfter.querySelector('.canon-req-badge')).toBeNull();
  });
});

// ===========================================================================
// B-07, B-08, B-09: Atlas badges/jargon/no-PG 0-cost rough scout + error dedup
// ===========================================================================
describe('B-07, B-08 & B-09: Atlas free/paid badges, jargon cleanup, no-PG 粗读世界书 & error headline dedup', () => {
  it('B-09 ui-feedback deduplicates identical prefix and title in formatErrorHeadline & renderErrorCard', () => {
    expect(formatErrorHeadline('操作未能完成', '操作未能完成')).toBe('操作未能完成');
    expect(formatErrorHeadline('操作未能完成 · ', '操作未能完成')).toBe('操作未能完成');
    expect(formatErrorHeadline('载入资料库失败', '网络连接失败')).toBe('载入资料库失败 · 网络连接失败');

    installMiniEnv();
    const cardHtml = renderErrorCard(new Error('unclassified internal blip'), { titlePrefix: '操作未能完成' });
    expect(cardHtml).toContain('<strong class="ce-err-title">操作未能完成</strong>');
    expect(cardHtml).not.toContain('操作未能完成 · 操作未能完成');
  });

  it('B-09 AtlasSync.canRemoteSync() is false when warned, blocked, or missing manifest', () => {
    const prefs: any = { rev: '1', blocked: false, pending: [], conflicts: [], unsafe: [] };
    const card: any = { rev: '1', blocked: false, pending: [], conflicts: [], unsafe: [], manifest: undefined };
    const sync = new AtlasSync(prefs, card);
    expect(sync.canRemoteSync()).toBe(false);

    card.manifest = { rev: '1', busy: false, seconds: 0, pending: [], progress: {}, parts: [] };
    expect(sync.canRemoteSync()).toBe(true);

    sync.warning = '无法核对数据库进度';
    expect(sync.canRemoteSync()).toBe(false);

    sync.warning = '';
    card.blocked = true;
    expect(sync.canRemoteSync()).toBe(false);
  });

  it('B-07/B-08/B-09 clicking 0-cost 粗读世界书 without PG (including stale sync 404) renders badges/copy cleanly with 0 error banner', async () => {
    const owner = 'single';
    const env = installMiniEnv({
      stContext: {
        accountsEnabled: false,
        characterId: 0,
        characters: [{ avatar: 'harbor_atlas.png', name: '海港档案', data: { extensions: { world: '港口世界书' } } }],
        chat: [{ is_user: false, mes: '海港清晨' }],
        chatMetadata: {},
        extensionSettings: { canonEngine: { ...DEFAULT_SETTINGS } },
        saveSettingsDebounced: vi.fn(),
        getRequestHeaders: () => ({ 'Content-Type': 'application/json' }),
        ConnectionManagerRequestService: { getSupportedProfiles: () => [] },
      },
    });
    // Simulate a stale PG sync flag from an earlier session while current server returns 404 (no PG!)
    env.ls.setItem('canon-sync.required.' + owner, '1');
    (globalThis as any).fetch = vi.fn(async (url: string) => {
      if (String(url).includes('/api/worldinfo/get')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            entries: {
              '1': { uid: 1, comment: '2024年3月 港口开埠', key: ['港口'], content: '2024年3月1日，港口正式开埠通商。', disable: false },
              '2': { uid: 2, comment: '灯塔守夜人', key: ['守夜人'], content: '老守夜人每晚点亮海角灯塔。', disable: false },
            },
          }),
          text: async () => '{}',
        };
      }
      // All PG sync/memory endpoints fail with 404 (no PG installed)
      return { ok: false, status: 404, text: async () => 'Not Found', json: async () => ({ error: 'not_found' }) };
    });

    const host: any = { chatId: () => 'atlas-chat-1', isGroup: () => false, getCampaign: () => null };
    const engine: any = { campaign: () => null, settings: { ...DEFAULT_SETTINGS } };

    await openAtlas(host, engine, vi.fn());
    const dlg = env.body.querySelector<MiniEl>('#ce-atlas')!;
    expect(dlg).toBeTruthy();

    // B-07: Free & Paid badges + selectPeopleOrg tooltip & inline scope hint
    const roughBtn = dlg.querySelector<MiniEl>('[data-do="rough"]')!;
    expect(roughBtn.querySelector('.at-badge-free')?.textContent).toBe('本机 0 费用');
    const scoutCard = dlg.querySelector<MiniEl>('#at-scout')!;
    expect(scoutCard.querySelector('strong .at-badge-paid')?.textContent).toBe('模型计费');
    expect(scoutCard.querySelector('[data-do="scout"] .at-badge-paid')?.textContent).toBe('模型计费');
    const peopleOrgBtn = dlg.querySelector<MiniEl>('[data-do="selectPeopleOrg"]')!;
    expect(peopleOrgBtn.title).toContain('解析前仅筛选中栏列表（控制付费精读范围请用左栏分组/时段）；老卡补抽关系请在解析后使用');
    const scopeHint = dlg.querySelector<MiniEl>('#at-batch .at-batch-scope-hint')!;
    expect(scopeHint.textContent).toContain('解析前仅筛选中栏列表（控制付费精读范围请用左栏分组/时段）；老卡补抽关系请在解析后使用');

    // B-08: Plain-Chinese description for getwi
    expect(dlg.innerHTML).toContain('静态识别世界书动态读取（如 getwi）等引用');
    expect(dlg.innerHTML).not.toContain('静态识别 getwi 等引用');

    // B-09: Click 0-cost 粗读世界书 -> completes locally with ZERO error banner!
    roughBtn.click();
    await new Promise((r) => setTimeout(r, 40));

    const errBanner = dlg.querySelector<MiniEl>('#at-error-banner')!;
    expect(errBanner.hidden).toBe(true);
    expect(errBanner.innerHTML).not.toContain('操作未能完成 · 操作未能完成');
    expect(roughBtn.getAttribute('aria-pressed')).toBe('true');
    expect(dlg.querySelector<MiniEl>('#at-range')!.hidden).toBe(false);

    // Local focus state was persisted in IndexedDB cleanly
    const periodKey = [...env.idb.store.keys()].find((k) => k.startsWith('periods:atlas-v1:single:'));
    expect(periodKey).toBeTruthy();
    expect(env.idb.store.get(periodKey!)?.focus?.enabled).toBe(true);
  });
});

// ===========================================================================
// B-08: Plain-Chinese labels in task-preset-ui.ts & ui.ts
// ===========================================================================
describe('B-08: Plain-Chinese jargon replacements in task-preset-ui.ts & ui.ts', () => {
  it('replaces SHAPE 约束 with 字段格式约束 in #ce-task-preset and keeps English strings intact in ui.ts', () => {
    const env = installMiniEnv();
    openTaskPresetDialog({ read: () => ({ enabled: false, text: '', scope: 'all', groups: [] }), write: vi.fn() });
    const tp = env.body.querySelector<MiniEl>('#ce-task-preset')!;
    const badge = tp.querySelector<MiniEl>('.tp-safety-badge')!.textContent;
    expect(badge).toContain('字段格式约束');
    expect(badge).not.toContain('SHAPE 约束');
    expect(tp.querySelector('.tp-group-legend')?.textContent).toContain('括号内为后台任务代号');
    expect(tp.querySelector('.tp-helper')?.textContent).toContain('扩展配置（extensions）');

    // Legacy takeover notice in ui.ts: ZH uses plain Chinese with parenthesized English; EN untouched
    const longChat = Array.from({ length: 25 }, (_, i) => ({ is_user: i % 2 === 1, mes: `楼层 ${i}` }));
    const zh = makeUiHarness({ chat: longChat, lang: 'zh' });
    openBindWizard('{}');
    const zhNotice = zh.body.querySelector<MiniEl>('#ce-binding [data-bind-notice]')!.textContent;
    expect(zhNotice).toContain('不会重置玩家人设（Persona）、物品或时间追踪（Horae）状态');
    expect(zhNotice).not.toContain('不会重置 Persona、物品或 Horae 状态');

    const en = makeUiHarness({ chat: longChat, lang: 'en' });
    openBindWizard('{}');
    const enNotice = en.body.querySelector<MiniEl>('#ce-binding [data-bind-notice]')!.textContent;
    expect(enNotice).toContain('Persona, items, and Horae state remain untouched');

    // Update wizard HARD phrasing in ui.ts
    const uiSrc = readFileSync(join(ROOT, 'src/hosts/sillytavern/ui.ts'), 'utf8');
    expect(uiSrc).toContain("getLang() === 'en' ? 'HARD contract changes:' : '必达主线节点（HARD）变更：'");
  });
});

// ===========================================================================
// B-10: Always-available 世界观档案 entry in #ce-hub footer tools
// ===========================================================================
describe('B-10: #ce-hub footer always exposes 世界观档案 entry on single-profile cards', () => {
  it('keeps top multi-profile banner hidden on single-profile card while providing 1-click footer entry', async () => {
    const h = makeUiHarness({ worldProfiles: {} });
    const launchBtn = h.body.querySelector<MiniEl>('#canon-engine-status [data-act="hub"]')!;
    launchBtn.click();

    const hub = h.body.querySelector<MiniEl>('#ce-hub')!;
    expect(hub.open).toBe(true);
    // Single-profile card: top banner stays clean/hidden
    expect(hub.querySelector('.ch-profile-hint')).toBeNull();

    // Footer tools expose 世界观档案 button
    const wpBtn = hub.querySelector<MiniEl>('button.ch-world-profiles-btn[data-act="world-profiles"]')!;
    expect(wpBtn).toBeTruthy();
    expect(wpBtn.textContent).toContain('世界观档案');

    // Clicking opens #ce-world-profiles in 1 click
    wpBtn.click();
    await new Promise((r) => setTimeout(r, 20));
    expect(h.body.querySelector('#ce-world-profiles')).toBeTruthy();
  });
});

// ===========================================================================
// B-11: Semantic class distinction for non-clickable sidebar headers in inspector.ts
// ===========================================================================
describe('B-11: InspectorPanel non-clickable group headers vs clickable tab items', () => {
  it('gives section headers non-button .ci-nav-group with presentation semantics and tabs .ci-nav-item', () => {
    const env = installMiniEnv();
    setLang('zh');
    const fakeCamp = { enabled: true, binding: { originDate: '2024-01-01' }, uiPreferences: { spoilers: false, inspectorOpen: false } };
    const fakeEngine: any = {
      settings: { ...DEFAULT_SETTINGS, debug: false },
      status: { phase: 'idle', message: '' },
      campaign: () => fakeCamp,
      nsfwMode: () => false,
      worldView: () => ({ overrides: [], unchecked: [] }),
      worldSettingsView: () => ({ overrides: [], unchecked: [] }),
      hostilityView: () => ({ grudges: [], dangers: [], level: 'medium' }),
      playerIdentityView: () => null,
      corrections: () => [],
      inspector: () => ({
        time: '2024-01-01 08:00',
        origin: '2024-01-01',
        pack: { title: '港口纪事', version: '1.0.0' },
        manifestCount: 1,
        pending: [],
        facts: [],
        occurrences: [],
        deviations: [],
        anchors: [],
        plan: null,
        integration: {
          personaChanged: false,
          unanswered: [],
          topicBlocks: [],
          player: { name: '旅人', roles: [], traits: [], limits: [], knowers: [] },
          ties: [],
          contacts: [],
          decisions: [],
          world: { overrides: [], unchecked: [] },
        },
      }),
      fighting: () => 0,
      namesView: () => ({ now: [], denied: [] }),
      combatView: () => ({ rules: [], entries: [], stances: [], active: [] }),
    };
    const panel = createInspector({
      engine: () => fakeEngine,
      settings: () => ({ inspectorOpen: false }),
      saveSettings: vi.fn(),
      refreshUi: vi.fn(),
      toast: vi.fn(),
      tip: () => '',
      lastDraftPrompt: () => null,
    });
    panel.toggle(true, 'facts');

    const nav = env.body.querySelector<MiniEl>('#canon-inspector .ci-nav')!;
    expect(nav).toBeTruthy();
    const headers = nav.querySelectorAll<MiniEl>('.ci-nav-group');
    expect(headers.length).toBeGreaterThanOrEqual(4);
    for (const hdr of headers) {
      expect(hdr.tagName).not.toBe('BUTTON');
      expect(hdr.classList.contains('ci-nav-l')).toBe(true);
      expect(hdr.getAttribute('role')).toBe('presentation');
      expect(hdr.getAttribute('aria-hidden')).toBe('true');
      expect(hdr.getAttribute('data-tab')).toBeNull();
    }
    const items = nav.querySelectorAll<MiniEl>('.ci-nav-item');
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(item.tagName).toBe('BUTTON');
      expect(item.classList.contains('ci-nav-i')).toBe(true);
      expect(item.getAttribute('data-tab')).toBeTruthy();
    }
  });
});

// ===========================================================================
// U-07: Floor-0 new chat opening clock auto-detection & graceful fallback
// ===========================================================================
describe('U-07: openBindWizard auto-detects opening clock on floor-0 new chats (chatLen === 1)', () => {
  it('auto-detects date/time from floor-0 greeting on brand-new chat and offers a free skip or explicit analysis', async () => {
    const h = makeUiHarness({
      taskProfileId: '__chat__',
      chat: [{ is_user: false, mes: '<scene_time>2024-09-01 09:30</scene_time>\n清晨薄雾笼罩海港。' }],
    });
    openBindWizard('{}');

    const dlg = h.body.querySelector<MiniEl>('#ce-binding')!;
    expect(dlg).toBeTruthy();
    expect(dlg.querySelector('.ce-takeover-box')).toBeTruthy();
    expect(dlg.querySelector<MiniEl>('.canon-start')!.value).toBe('2024-09-01 09:30');
    expect(dlg.querySelector<MiniEl>('.canon-origin')!.value).toBe('2024-09-01');
    const hint = dlg.querySelector<MiniEl>('.canon-bind-clock-hint')!;
    expect(hint.hidden).toBe(false);
    expect(hint.textContent).toContain('2024-09-01 09:30');

    // Confirm bind -> passes mode: 'new' (existing === false)
    dlg.querySelector<MiniEl>('.canon-confirm')!.click();
    await vi.waitFor(() => {
      expect(h.engine.bind).toHaveBeenCalledTimes(1);
    });
    const bindOpts = h.engine.bind.mock.calls[0][1];
    expect(bindOpts.mode).toBe('existing');
    expect(bindOpts.takeoverScope).toBe('latest');
    expect(bindOpts.originDate).toEqual({ y: 2024, m: 9, d: 1 });
  });

  it('smoothly falls back to pack default origin/start date when floor-0 greeting has no timestamp', () => {
    const h = makeUiHarness({
      chat: [{ is_user: false, mes: '海风吹过灯塔，没有写明具体日期。' }],
      cardDate: undefined,
    });
    openBindWizard('{}');

    const dlg = h.body.querySelector<MiniEl>('#ce-binding')!;
    expect(dlg.querySelector<MiniEl>('.canon-start')!.value).toBe('1965-05-20 08:00');
    expect(dlg.querySelector<MiniEl>('.canon-origin')!.value).toBe('1965-05-20');
    expect(dlg.querySelector<MiniEl>('.canon-bind-clock-hint')!.hidden).toBe(true);
  });
});

// ===========================================================================
// U-03: #canon-graph-panel receives resolved data-ce-theme without forcing graphPrefs.light
// ===========================================================================
describe('U-03: #canon-graph-panel data-ce-theme sync without mutating graphPrefs', () => {
  it('stamps data-ce-theme on #canon-graph-panel on mount and theme flips without writing light:true to graphPrefs', () => {
    const h = makeUiHarness({ theme: 'dark' });
    const gp = h.body.querySelector<MiniEl>('#canon-graph-panel')!;
    expect(gp).toBeTruthy();
    expect(gp.dataset.ceTheme).toBe('dark');

    // Switch host theme to light -> syncHostTheme mirrors onto #canon-graph-panel
    h.docEl.setAttribute('data-theme', 'light');
    expect(syncHostTheme()).toBe('light');
    expect(gp.dataset.ceTheme).toBe('light');

    // Switch back to dark
    h.docEl.setAttribute('data-theme', 'dark');
    expect(syncHostTheme()).toBe('dark');
    expect(gp.dataset.ceTheme).toBe('dark');

    // Verify graphPrefs was NEVER forced to light:true
    const storedGraph = h.ls.getItem('canon-panel.v1.single.graph');
    if (storedGraph) {
      expect(JSON.parse(storedGraph)?.light).not.toBe(true);
    }
  });
});
