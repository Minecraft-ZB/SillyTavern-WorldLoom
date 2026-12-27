import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, GraphPanel, setLang } from '../../src/core';
import { createInspector } from '../../src/core/ui/inspector';
import { ST_DEFAULTS, accountSettings, type StSettings } from '../../src/hosts/sillytavern/settings';
import {
  isMultiCardGroupChat,
  isNoCharacterChatOpen,
  isNonSingleCardChat,
  mountUi,
  mountWandMenuItem,
  openGraph,
  openSettingsPanel,
  refreshUi,
  toggleInspector,
} from '../../src/hosts/sillytavern/ui';
import {
  MORE_WORKSPACE_ITEMS,
  PRIMARY_WORKSPACE_ITEMS,
  mountWorkspaceNav,
  registerWorkspaceNav,
} from '../../src/hosts/sillytavern/workspace-nav';

// ===========================================================================
// Lightweight Self-Contained MiniDOM Harness (matching m17 / v201 patterns)
// ===========================================================================

class MiniClassList {
  private set = new Set<string>();
  add(...tokens: string[]) { for (const t of tokens) if (t) this.set.add(t); }
  remove(...tokens: string[]) { for (const t of tokens) this.set.delete(t); }
  contains(t: string) { return this.set.has(t); }
  toggle(t: string, force?: boolean): boolean {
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
  checked = false;
  selected = false;
  disabled = false;
  hidden = false;
  open = false;
  tabIndex = 0;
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
  onclose: (() => void) | null = null;
  oncancel: ((ev: any) => void) | null = null;
  private _text = '';
  private _rawHtml = '';
  private _parts: Array<string | MiniEl> = [];

  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
  }

  get className() { return this.classList.toString(); }
  set className(v: string) { this.classList.setFromString(String(v ?? '')); }
  get previousElementSibling(): MiniEl | null {
    if (!this.parentElement) return null;
    const i = this.parentElement.children.indexOf(this);
    return i > 0 ? this.parentElement.children[i - 1] : null;
  }
  before(...nodes: MiniEl[]) {
    if (!this.parentElement) return;
    for (const n of nodes) this.parentElement.insertBefore(n, this);
  }
  get options(): MiniEl[] {
    const out: MiniEl[] = [];
    const walk = (n: MiniEl) => {
      for (const ch of n.children) {
        if (ch.tagName === 'OPTION') out.push(ch);
        else walk(ch);
      }
    };
    walk(this);
    return out;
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
    if (k === 'class') return this.className || null;
    if (k === 'title') return this.title || null;
    if (k === 'open') return this.open ? '' : null;
    if (k === 'hidden') return this.hidden ? '' : null;
    if (k === 'disabled') return this.disabled ? '' : null;
    if (k.startsWith('data-')) {
      const dk = camelDataKey(k.slice(5));
      return dk in this.dataset ? this.dataset[dk] : null;
    }
    return this.attrs.has(k) ? this.attrs.get(k)! : null;
  }
  hasAttribute(name: string): boolean { return this.getAttribute(name) !== null; }
  removeAttribute(name: string) {
    const k = name.toLowerCase();
    this.attrs.delete(k);
    if (k === 'disabled') this.disabled = false;
    else if (k === 'hidden') this.hidden = false;
    else if (k === 'open') this.open = false;
    else if (k === 'checked') this.checked = false;
    else if (k.startsWith('data-')) delete this.dataset[camelDataKey(k.slice(5))];
  }
  toggleAttribute(name: string, force?: boolean): boolean {
    const has = this.hasAttribute(name);
    const next = force === undefined ? !has : !!force;
    if (next) this.setAttribute(name, '');
    else this.removeAttribute(name);
    return next;
  }
  getBoundingClientRect() { return { top: 0, left: 0, right: 300, bottom: 200, width: 300, height: 200 }; }
  append(...nodes: MiniEl[]) { for (const n of nodes) this.appendChild(n); }
  appendChild(child: MiniEl): MiniEl {
    if (child.parentElement) child.remove();
    child.parentElement = this;
    child.isConnected = this.isConnected;
    this.children.push(child);
    this._parts.push(child);
    return child;
  }
  insertBefore(child: MiniEl, ref: MiniEl | null): MiniEl {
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
  replaceChildren(...nodes: MiniEl[]) {
    for (const c of this.children) c.parentElement = null;
    this.children = [];
    this._parts = [];
    this._text = '';
    this._rawHtml = '';
    this.append(...nodes);
  }
  replaceWith(next: MiniEl) {
    if (!this.parentElement) return;
    const parent = this.parentElement;
    const idx = parent.children.indexOf(this);
    if (idx >= 0) {
      if (next.parentElement) next.remove();
      next.parentElement = parent;
      next.isConnected = parent.isConnected;
      parent.children.splice(idx, 1, next);
      const pidx = parent._parts.indexOf(this);
      if (pidx >= 0) parent._parts.splice(pidx, 1, next);
      this.parentElement = null;
      this.isConnected = false;
    }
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
  scrollIntoView() {}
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
  dispatchEvent(evOrName: string | Record<string, any>, target: MiniEl = this) {
    const evName = typeof evOrName === 'string' ? evOrName : evOrName.type;
    const ev: any = typeof evOrName === 'string' ? { type: evName } : { ...evOrName };
    ev.target ??= target;
    ev.defaultPrevented = false;
    ev._stopped = false;
    ev.preventDefault = () => { ev.defaultPrevented = true; };
    ev.stopPropagation = () => { ev._stopped = true; };
    let cur: MiniEl | null = ev.target;
    const bubbles = !['close', 'cancel', 'focus', 'blur'].includes(evName);
    while (cur) {
      ev.currentTarget = cur;
      if (evName === 'click') cur.onclick?.(ev);
      if (evName === 'change') cur.onchange?.(ev);
      if (evName === 'input') cur.oninput?.(ev);
      if (evName === 'keydown') cur.onkeydown?.(ev);
      for (const fn of [...(cur.listeners.get(evName) ?? [])]) fn(ev);
      if (!bubbles || ev._stopped) break;
      cur = cur.parentElement;
    }
    return !ev.defaultPrevented;
  }
  click() {
    if (this.disabled) return;
    if (this.tagName === 'INPUT' && this.type === 'checkbox') {
      this.checked = !this.checked;
      this.dispatchEvent('change', this);
      return;
    }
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
  if (!rest || rest === '*') return true;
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

function installMiniDom(opts?: { includeExtensionsMenu?: boolean }) {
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

  let extMenu: MiniEl | null = null;
  if (opts?.includeExtensionsMenu !== false) {
    extMenu = new MiniEl('div');
    extMenu.id = 'extensionsMenu';
    extMenu.style.display = 'block';
    extMenu.classList.add('open');
    body.append(extMenu);
  }

  const docListeners = new Map<string, Array<(ev: any) => void>>();
  const doc: any = {
    head,
    body,
    documentElement: docEl,
    activeElement: null,
    hidden: false,
    title: 'SillyTavern',
    createElement(tag: string) {
      if (tag.toLowerCase() === 'template') {
        const tpl: any = new MiniEl('template');
        Object.defineProperty(tpl, 'content', {
          get() { return tpl; },
        });
        return tpl;
      }
      return new MiniEl(tag);
    },
    getElementById(id: string) { return docEl.querySelector(`#${id}`); },
    querySelector(sel: string) { return docEl.querySelector(sel); },
    querySelectorAll(sel: string) { return docEl.querySelectorAll(sel); },
    addEventListener(ev: string, fn: (e: any) => void) {
      const arr = docListeners.get(ev) ?? [];
      arr.push(fn);
      docListeners.set(ev, arr);
    },
    removeEventListener(ev: string, fn: (e: any) => void) {
      const arr = docListeners.get(ev);
      if (!arr) return;
      const i = arr.indexOf(fn);
      if (i >= 0) arr.splice(i, 1);
    },
    dispatchEvent(ev: any) {
      for (const fn of [...(docListeners.get(ev.type) ?? [])]) fn(ev);
      return true;
    },
  };

  const lsMap = new Map<string, string>();
  const ls = {
    getItem: (k: string) => (lsMap.has(k) ? lsMap.get(k)! : null),
    setItem: (k: string, v: string) => { lsMap.set(k, String(v)); },
    removeItem: (k: string) => { lsMap.delete(k); },
    clear: () => { lsMap.clear(); },
  };

  vi.stubGlobal('document', doc);
  vi.stubGlobal('localStorage', ls);
  vi.stubGlobal('location', { hostname: '127.0.0.1', origin: 'http://127.0.0.1:8000' });
  vi.stubGlobal('innerWidth', 1440);
  vi.stubGlobal('innerHeight', 900);
  vi.stubGlobal('window', {
    innerWidth: 1440,
    innerHeight: 900,
    addEventListener: () => {},
    removeEventListener: () => {},
    matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
  });
  vi.stubGlobal('ResizeObserver', class FakeRO { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('requestAnimationFrame', (fn: () => void) => { fn(); return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('Event', class FakeEvent { type: string; constructor(t: string) { this.type = t; } });
  const toastr = { info: vi.fn(), warning: vi.fn(), error: vi.fn() };
  vi.stubGlobal('toastr', toastr);
  return { doc, body, extMenu, sendTextarea, toastr };
}

function createUiFixture(opts?: {
  bound?: boolean;
  enabled?: boolean;
  nsfwMode?: boolean;
  pendingBackfill?: boolean;
  busy?: boolean;
  group?: boolean;
  stGroupGlobals?: boolean;
  noCharacterOpen?: boolean;
  showBarWhenUnbound?: boolean;
  includeExtensionsMenu?: boolean;
}) {
  const dom = installMiniDom({ includeExtensionsMenu: opts?.includeExtensionsMenu });
  setLang('zh');
  const saveSettingsDebounced = vi.fn();
  const isGroup = !!opts?.group || !!opts?.stGroupGlobals;
  const noChar = !!opts?.noCharacterOpen;
  const stCtx: any = {
    accountsEnabled: false,
    chatId: noChar ? '' : 'chat-v203',
    chat: noChar ? [] : [{ is_user: false, mes: '海港晨光' }],
    chatMetadata: {},
    characters: [{ avatar: 'harbor_v203.png', name: '海港档案' }],
    characterId: opts?.stGroupGlobals || noChar ? undefined : 0,
    this_chid: opts?.stGroupGlobals || noChar ? null : 0,
    selected_group: opts?.stGroupGlobals ? 'grp-42' : null,
    groupId: opts?.group ? 'grp-42' : undefined,
    extensionSettings: { canonEngine: {} },
    saveSettingsDebounced,
    getRequestHeaders: () => ({ 'Content-Type': 'application/json' }),
    ConnectionManagerRequestService: { getSupportedProfiles: () => [{ id: 'p-1', name: 'Fast' }] },
  };
  vi.stubGlobal('SillyTavern', { getContext: () => stCtx });

  let nsfw = !!opts?.nsfwMode;
  let bound = opts?.bound ?? true;
  let enabled = opts?.enabled ?? bound;
  let pendingBackfill = !!opts?.pendingBackfill;
  let busy = !!opts?.busy;
  const now = 2 * 1440 + 600;
  const originDate = { y: 2026, m: 12, d: 1 };

  const camp: any = {
    chatId: 'chat-v203',
    sessionId: 'sess-v203',
    branchId: 'br-v203',
    packHash: 'hash-v203',
    packVersion: '1.0.0',
    enabled,
    nsfwMode: nsfw,
    revision: 1,
    binding: { originDate, startTick: now, startLabel: '2026-12-03 10:00' },
    uiPreferences: { spoilers: false, inspectorOpen: false },
    recoveryState: pendingBackfill
      ? { status: 'error', errorKind: 'pending_backfill', reason: '检测到 35 条旧消息，已暂停自动回填' }
      : { status: 'ok' },
    manifest: [{ role: 'gm', messageId: 'm0', variantId: 'v0', contentHash: 'h0', index: 0 }],
    transcriptFingerprint: 'fp-v203',
    integration: true,
    interpretations: [],
    ledgerRecords: [],
    assetJournal: [],
    worldSettings: { overrides: [], additions: [] },
  };

  const settings: StSettings = {
    ...ST_DEFAULTS,
    ...DEFAULT_SETTINGS,
    uiLang: 'zh',
    taskProfileId: 'p-1',
    inspectorOpen: false,
    showBarWhenUnbound: !!opts?.showBarWhenUnbound,
  };

  const setNsfwMode = vi.fn(async (next: boolean) => {
    nsfw = next;
    camp.nsfwMode = next;
  });

  const engine: any = {
    settings,
    status: pendingBackfill
      ? { phase: 'error', errorKind: 'pending_backfill', pendingBackfillCount: 35, message: '历史回填已暂停' }
      : busy
        ? { phase: 'generating', message: '正在生成…', canCancel: true }
        : { phase: 'idle', message: '' },
    copilot: { phase: 'idle' },
    notices: [],
    noticeSeq: 0,
    current: {
      index: { playerId: 'p1', entityName: (id: string) => id, entityKind: () => 'person' },
      replay: { issue: null, fingerprint: 'fp-v203', applied: [], state: { clock: { lo: now, hi: now } } },
    },
    campaign: () => (bound ? camp : null),
    storyNow: () => now,
    isBusy: () => busy,
    stuck: () => null,
    corrections: () => [],
    packInfo: () => ({ title: '雾港测试包', packId: 'demo' }),
    packMissing: () => false,
    packOutdated: () => false,
    originalProgress: () => null,
    pendingLeap: () => null,
    pacing: () => 'episodic',
    livingWorldMode: () => 'auto',
    livingWorldRevision: () => `lw:auto:${nsfw ? 1 : 0}`,
    livingWorldUnreadCount: () => (nsfw ? 0 : 1),
    integrationView: () => ({
      profile: null,
      personaChanged: false,
      profileOld: false,
      decisions: [],
      topicBlocks: [],
      contacts: [],
      unanswered: [],
      preferred: [],
      avoided: [],
      pending: [],
      rules: [],
    }),
    worldView: () => ({ unchecked: [], overrides: [], additions: [], manual: [] }),
    inspector: () => ({
      time: '2026-12-03 10:00',
      title: '雾港测试包',
      packHash: 'abcdef123456',
      revision: camp.revision,
      branchId: 'br-12345678',
      occurrences: [],
      facts: [],
      deviations: [],
      anchors: [],
      notices: [],
      recovery: { status: 'ok' },
      integration: {
        profile: null,
        personaChanged: false,
        profileOld: false,
        decisions: [],
        topicBlocks: [],
        contacts: [],
        unanswered: [],
      },
    }),
    nsfwMode: () => nsfw,
    setNsfwMode,
    fighting: () => 0,
    hostilityView: () => ({ grudges: [], dangers: [], level: 'medium' }),
    namesView: () => ({ now: [], past: [] }),
    combatView: () => null,
    graphSource: () => null,
    lastReport: '',
  };

  const host: any = {
    chatId: () => (noChar ? '' : 'chat-v203'),
    isGroup: () => isGroup,
    getCampaign: () => (bound ? camp : null),
    setCampaign: vi.fn(),
    save: vi.fn(async () => {}),
    readTranscript: () => [],
  };

  mountUi(engine, host, () => settings, () => null);

  return {
    ...dom,
    stCtx,
    saveSettingsDebounced,
    camp,
    settings,
    engine,
    host,
    setNsfwMode,
    setState(patch: { bound?: boolean; enabled?: boolean; nsfwMode?: boolean; pendingBackfill?: boolean; busy?: boolean }) {
      if (patch.bound !== undefined) bound = patch.bound;
      if (patch.enabled !== undefined) { enabled = patch.enabled; camp.enabled = patch.enabled; }
      if (patch.nsfwMode !== undefined) { nsfw = patch.nsfwMode; camp.nsfwMode = patch.nsfwMode; }
      if (patch.pendingBackfill !== undefined) {
        pendingBackfill = patch.pendingBackfill;
        camp.recoveryState = pendingBackfill
          ? { status: 'error', errorKind: 'pending_backfill', reason: '已暂停回填' }
          : { status: 'ok' };
        engine.status = pendingBackfill
          ? { phase: 'error', errorKind: 'pending_backfill', pendingBackfillCount: 35, message: '历史回填已暂停' }
          : { phase: 'idle', message: '' };
      }
      if (patch.busy !== undefined) {
        busy = patch.busy;
        engine.status = busy ? { phase: 'generating', message: '正在生成…', canCancel: true } : { phase: 'idle', message: '' };
      }
      refreshUi();
    },
  };
}

const origLocalStorage = (globalThis as any).localStorage;
afterEach(() => {
  registerWorkspaceNav(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  (globalThis as any).localStorage = origLocalStorage;
});

// ===========================================================================
// 1. Unified Top-Bar Workspace Switcher (Upgrade 1)
// ===========================================================================
describe('Upgrade 1: Unified top-bar workspace switcher (workspace-nav.ts + 7 panels)', () => {
  it('renders 5 primary desktop buttons + More popover (6 tools) + aria-current="page" + mobile <select>, and no-ops on current click', () => {
    installMiniDom();
    setLang('zh');
    const switchTo = vi.fn();
    const slot = document.createElement('div') as unknown as MiniEl;
    slot.className = 'ce-ws-slot';
    document.body.appendChild(slot as any);

    mountWorkspaceNav(slot as unknown as HTMLElement, 'graph', {
      isEnabled: () => true,
      switchTo,
    });

    const desktopBtns = slot.querySelectorAll('.ce-ws-desktop > .ce-ws-btn[data-ws-target]');
    expect(desktopBtns.map((b) => b.dataset.wsTarget)).toEqual(PRIMARY_WORKSPACE_ITEMS.map((i) => i.id));
    expect(desktopBtns.map((b) => b.textContent)).toEqual(['世界线', '检查面板', '资产账本', '运行监控', '世界书解析']);

    // Active panel has .is-active + aria-current="page"
    expect(desktopBtns[0].classList.contains('is-active')).toBe(true);
    expect(desktopBtns[0].getAttribute('aria-current')).toBe('page');
    expect(desktopBtns[1].getAttribute('aria-current')).toBeNull();

    // Clicking active panel is a pure no-op
    desktopBtns[0].click();
    expect(switchTo).not.toHaveBeenCalled();

    // More popover toggles cleanly and exposes 6 secondary destinations
    const moreBtn = slot.querySelector('[data-ws-more]')!;
    const moreMenu = slot.querySelector('.ce-ws-more-menu')!;
    expect(moreBtn.textContent).toBe('更多 ▾');
    expect(moreMenu.hidden).toBe(true);
    expect(moreBtn.getAttribute('aria-expanded')).toBe('false');

    moreBtn.click();
    expect(moreMenu.hidden).toBe(false);
    expect(moreBtn.getAttribute('aria-expanded')).toBe('true');

    const moreItems = moreMenu.querySelectorAll('.ce-ws-more-item[data-ws-target]');
    expect(moreItems.map((b) => b.dataset.wsTarget)).toEqual(MORE_WORKSPACE_ITEMS.map((i) => i.id));
    expect(moreItems.map((b) => b.textContent)).toEqual(['一键体检', '变量桥接', '时间跳跃', '语义向量', '后台预设', '提示词管理中心', '多世界合成', '设置']);

    // Clicking a secondary destination closes popover and triggers switchTo
    moreItems[0].click();
    expect(moreMenu.hidden).toBe(true);
    expect(switchTo).toHaveBeenCalledWith('checkup', 'graph');

    // Compact mobile <select> mirrors selection and triggers switch on change
    const select = slot.querySelector<MiniEl>('select.ce-ws-select')!;
    expect(select).toBeTruthy();
    expect(select.getAttribute('aria-label')).toBe('切换工作台');
    expect(select.value).toBe('graph');
    select.value = 'monitor';
    select.dispatchEvent('change');
    expect(switchTo).toHaveBeenCalledWith('monitor', 'graph');
  });

  it('hides & disables enabled-only entries when unbound while preserving unbound-safe tools', () => {
    installMiniDom();
    setLang('zh');
    const switchTo = vi.fn();
    const slot = document.createElement('div') as unknown as MiniEl;
    slot.className = 'ce-ws-slot';
    document.body.appendChild(slot as any);

    mountWorkspaceNav(slot as unknown as HTMLElement, 'atlas', {
      isEnabled: () => false,
      switchTo,
    });

    // Enabled-only entries (graph, inspector, assets, leap) are disabled + hidden + .is-disabled
    for (const id of ['graph', 'inspector', 'assets', 'leap']) {
      const btn = slot.querySelector<MiniEl>(`[data-ws-target="${id}"]`)!;
      expect(btn.disabled).toBe(true);
      expect(btn.hidden).toBe(true);
      expect(btn.classList.contains('is-disabled')).toBe(true);
      expect(btn.getAttribute('aria-disabled')).toBe('true');
      btn.click();
    }
    expect(switchTo).not.toHaveBeenCalled();

    // Unbound-safe entries remain enabled & visible
    for (const id of ['monitor', 'atlas', 'checkup', 'bridge', 'vector', 'preset', 'prompts', 'convergence', 'settings']) {
      const btn = slot.querySelector<MiniEl>(`[data-ws-target="${id}"]`)!;
      expect(btn.disabled).toBe(false);
      expect(btn.hidden).toBe(false);
      expect(btn.classList.contains('is-disabled')).toBe(false);
    }

    // Current unbound-safe panel (atlas) is highlighted with aria-current="page"
    const atlasBtn = slot.querySelector<MiniEl>('[data-ws-target="atlas"]')!;
    expect(atlasBtn.getAttribute('aria-current')).toBe('page');

    // Programmatic mobile select switch to disabled target is blocked and reverts
    const select = slot.querySelector<MiniEl>('select.ce-ws-select')!;
    select.value = 'graph';
    select.dispatchEvent('change');
    expect(switchTo).not.toHaveBeenCalled();
    expect(select.value).toBe('atlas');

    // Switching to an unbound-safe panel works immediately
    slot.querySelector<MiniEl>('[data-ws-target="monitor"]')!.click();
    expect(switchTo).toHaveBeenCalledWith('monitor', 'atlas');
  });

  it('switches 1-step seamlessly across mounted panels (#canon-graph-panel -> #canon-inspector -> #ce-monitor -> #ce-bridge) and keeps core headerAddon optional', () => {
    const f = createUiFixture({ bound: true, enabled: true });

    // 1. Open GraphPanel via openGraph() -> .cg-ws-slot mounted with graph active
    openGraph();
    const gp = f.body.querySelector<MiniEl>('#canon-graph-panel')!;
    expect(gp.style.display).not.toBe('none');
    expect(gp.querySelector('.cg-ws-slot [data-ws-target="graph"]')?.getAttribute('aria-current')).toBe('page');

    // 2. Click "检查面板" in GraphPanel header -> closes GraphPanel, opens Inspector with inspector active
    gp.querySelector<MiniEl>('.cg-ws-slot [data-ws-target="inspector"]')!.click();
    expect(gp.style.display).toBe('none');
    const insp = f.body.querySelector<MiniEl>('#canon-inspector')!;
    expect(insp).toBeTruthy();
    expect(insp.querySelector('.ci-ws-slot [data-ws-target="inspector"]')?.getAttribute('aria-current')).toBe('page');

    // 3. Click "运行监控" in Inspector header -> closes Inspector, opens #ce-monitor with monitor active
    insp.querySelector<MiniEl>('.ci-ws-slot [data-ws-target="monitor"]')!.click();
    expect(f.body.querySelector('#canon-inspector')).toBeNull();
    const mon = f.body.querySelector<MiniEl>('#ce-monitor')!;
    expect(mon).toBeTruthy();
    expect(mon.open).toBe(true);
    expect(mon.querySelector('.ce-ws-slot [data-ws-target="monitor"]')?.getAttribute('aria-current')).toBe('page');

    // 4. Open More menu in Monitor header and click "变量桥接" -> closes Monitor, opens #ce-bridge with bridge active
    mon.querySelector<MiniEl>('.ce-ws-slot [data-ws-more]')!.click();
    mon.querySelector<MiniEl>('.ce-ws-slot [data-ws-target="bridge"]')!.click();
    expect(f.body.querySelector('#ce-monitor')).toBeNull();
    const bridge = f.body.querySelector<MiniEl>('#ce-bridge')!;
    expect(bridge).toBeTruthy();
    expect(bridge.open).toBe(true);
    expect(bridge.querySelector('.ce-ws-slot [data-ws-target="bridge"]')?.getAttribute('aria-current')).toBe('page');
    expect(bridge.querySelector('.ce-ws-slot [data-ws-more]')?.classList.contains('is-active')).toBe(true);

    // 5. Standalone core GraphPanel & createInspector without headerAddon keep slots hidden (Web host zero-coupling)
    const standaloneGraph = new GraphPanel(() => ({ pack: null, current: null, spoilers: false }), () => {});
    standaloneGraph.toggle(true);
    expect(standaloneGraph.el.querySelector<HTMLElement>('.cg-ws-slot')?.hidden).toBe(true);
    const standaloneInsp = createInspector({
      engine: () => f.engine,
      settings: () => ({ inspectorOpen: false }),
      saveSettings: vi.fn(),
      refreshUi: vi.fn(),
      toast: vi.fn(),
      tip: () => '',
      lastDraftPrompt: () => null,
    });
    standaloneInsp.toggle(true);
    const inspSlots = f.body.querySelectorAll('#canon-inspector .ci-ws-slot');
    expect(inspSlots[inspSlots.length - 1].hidden).toBe(true);
  });
});

// ===========================================================================
// 2. Unbound Status Bar Default Hide + Wand Menu (#extensionsMenu) (Upgrade 3)
// ===========================================================================
describe('Upgrade 3: Unbound status bar default hide, settings toggle & #extensionsMenu wand entry', () => {
  it('defaults showBarWhenUnbound to false, hides #canon-engine-status when unbound & idle, and shows immediately when toggled or enabled', () => {
    expect(ST_DEFAULTS.showBarWhenUnbound).toBe(false);
    expect(accountSettings({}).showBarWhenUnbound).toBe(false);

    const f = createUiFixture({ bound: false, enabled: false, showBarWhenUnbound: false });
    const bar = f.body.querySelector<MiniEl>('#canon-engine-status')!;
    expect(bar).toBeTruthy();
    expect(bar.hidden).toBe(true);
    expect(bar.classList.contains('ce-bar-hidden')).toBe(true);
    expect(bar.style.display).toBe('none');

    // Settings checkbox exists with plain-Chinese label and default unchecked
    const cb = f.body.querySelector<MiniEl>('#canon-engine-settings input[data-set="showBarWhenUnbound"]')!;
    expect(cb).toBeTruthy();
    expect(cb.checked).toBe(false);
    expect(cb.parentElement?.textContent).toContain('未启用本局时也在输入栏上方显示快捷入口条');

    // Check setting -> saves and immediately reveals #canon-engine-status
    cb.click();
    expect(f.settings.showBarWhenUnbound).toBe(true);
    expect(f.saveSettingsDebounced).toHaveBeenCalled();
    expect(bar.hidden).toBe(false);
    expect(bar.classList.contains('ce-bar-hidden')).toBe(false);
    expect(bar.style.display).toBe('');

    // Uncheck setting -> hides again immediately
    const cbAfter = f.body.querySelector<MiniEl>('#canon-engine-settings input[data-set="showBarWhenUnbound"]')!;
    cbAfter.click();
    expect(f.settings.showBarWhenUnbound).toBe(false);
    expect(bar.hidden).toBe(true);
    expect(bar.classList.contains('ce-bar-hidden')).toBe(true);

    // Action-required pending_backfill reveals bar even when unbound/disabled and showBarWhenUnbound === false
    f.setState({ bound: true, enabled: false, pendingBackfill: true });
    expect(bar.hidden).toBe(false);
    expect(bar.classList.contains('ce-bar-hidden')).toBe(false);

    // Normal enabled campaign always shows #canon-engine-status
    f.setState({ bound: true, enabled: true, pendingBackfill: false });
    expect(bar.hidden).toBe(false);
    expect(bar.classList.contains('ce-bar-hidden')).toBe(false);
    expect(bar.style.display).toBe('');
  });

  it('idempotently mounts #ce-wand-menu-item in #extensionsMenu, opens #ce-hub on single card, and live-syncs status badge', () => {
    const f = createUiFixture({ bound: false, enabled: false });

    // Idempotent calls never duplicate
    mountWandMenuItem();
    mountWandMenuItem();
    mountWandMenuItem();
    const items = f.extMenu!.querySelectorAll('#ce-wand-menu-item');
    expect(items.length).toBe(1);

    const item = items[0];
    expect(item.classList.contains('list-group-item')).toBe(true);
    expect(item.classList.contains('flex-container')).toBe(true);
    expect(item.classList.contains('flexGap5')).toBe(true);
    expect(item.classList.contains('interactable')).toBe(true);
    expect(item.classList.contains('ce-wand-item')).toBe(true);
    expect(item.querySelector('.ce-wand-label')?.textContent).toBe('世界织机');
    expect(item.querySelector('.ce-wand-badge')?.textContent).toBe('未启用');
    expect(item.querySelector('.ce-wand-badge')?.dataset.state).toBe('unbound');

    // Clicking wand item collapses #extensionsMenu and opens #ce-hub (even while unbound!)
    item.click();
    expect(f.extMenu!.style.display).toBe('none');
    expect(f.extMenu!.classList.contains('open')).toBe(false);
    const hub = f.body.querySelector<MiniEl>('#ce-hub')!;
    expect(hub.open).toBe(true);
    hub.close();

    // Badge live-syncs: 已就绪 -> NSFW免打扰 -> 已暂停保护
    f.setState({ bound: true, enabled: true, nsfwMode: false, pendingBackfill: false });
    expect(item.querySelector('.ce-wand-badge')?.textContent).toBe('已就绪');
    expect(item.querySelector('.ce-wand-badge')?.dataset.state).toBe('ready');

    f.setState({ nsfwMode: true });
    expect(item.querySelector('.ce-wand-badge')?.textContent).toBe('NSFW免打扰');
    expect(item.querySelector('.ce-wand-badge')?.dataset.state).toBe('nsfw');

    f.setState({ nsfwMode: false, pendingBackfill: true });
    expect(item.querySelector('.ce-wand-badge')?.textContent).toBe('已暂停保护');
    expect(item.querySelector('.ce-wand-badge')?.dataset.state).toBe('paused');
  });

  it('shows friendly group-chat message and does NOT open #ce-hub when clicking wand menu in multi-card Group Chat', () => {
    const f = createUiFixture({ bound: false, enabled: false, stGroupGlobals: true });
    const item = f.extMenu!.querySelector<MiniEl>('#ce-wand-menu-item')!;
    expect(item).toBeTruthy();

    item.click();
    expect(f.extMenu!.style.display).toBe('none');
    const hub = f.body.querySelector<MiniEl>('#ce-hub')!;
    expect(hub.open).toBe(false);
    expect(f.toastr.info).toHaveBeenCalledWith(
      '世界织机支持任意单张角色卡（含多 NPC 大世界卡），暂不支持多卡群聊（Group Chat）',
      '世界织机',
      expect.anything(),
    );
  });

  it('distinguishes home screen (no character open) from multi-card group chat, opens wide settings cleanly without error toasts, and toggles showBarWhenUnbound live from #ce-settings-panel', () => {
    // 1) Home screen (no character card open, NOT a group chat)
    const home = createUiFixture({ bound: false, enabled: false, noCharacterOpen: true, showBarWhenUnbound: false });
    expect(isMultiCardGroupChat()).toBe(false);
    expect(isNoCharacterChatOpen()).toBe(true);
    expect(isNonSingleCardChat()).toBe(true);

    const wandItem = home.extMenu!.querySelector<MiniEl>('#ce-wand-menu-item')!;
    expect(wandItem.querySelector('.ce-wand-badge')?.textContent).toBe('未选角色');
    expect(wandItem.querySelector('.ce-wand-badge')?.dataset.state).toBe('unbound');

    // Clicking wand on home screen prompts single-card chat (NEVER misreports group chat!) and opens #ce-settings-panel
    wandItem.click();
    expect(home.body.querySelector<MiniEl>('#ce-hub')?.open).toBe(false);
    const sp = home.body.querySelector<MiniEl>('#ce-settings-panel')!;
    expect(sp).toBeTruthy();
    expect(sp.open).toBe(true);
    expect(home.toastr.info).toHaveBeenCalledWith('请先打开一张单人角色卡的对话', '世界织机', expect.anything());
    expect(home.toastr.info.mock.calls.some((c) => String(c[0]).includes('群聊'))).toBe(false);
    expect(home.toastr.error).not.toHaveBeenCalled();

    // Clicking 世界书解析 from workspace top bar on home screen shows friendly info toast (no diagnostic error!)
    const atlasBtn = sp.querySelector<MiniEl>('[data-ws-target="atlas"]');
    expect(atlasBtn).toBeTruthy();
    atlasBtn!.click();
    expect(home.toastr.info).toHaveBeenCalledWith('请先打开一张单人角色卡的对话，再进行世界书解析', '世界织机', expect.anything());
    expect(home.toastr.error).not.toHaveBeenCalled();

    // Clicking 世界线工作台 from drawer on home screen also prompts cleanly & opens #ce-settings-panel without error toast
    const drawerWsBtn = home.body.querySelector<MiniEl>('#canon-engine-settings [data-act="open-workspace"]')!;
    expect(drawerWsBtn).toBeTruthy();
    drawerWsBtn.click();
    expect(home.body.querySelector<MiniEl>('#ce-settings-panel')?.open).toBe(true);
    expect(home.toastr.error).not.toHaveBeenCalled();

    // 2) Unbound single-card chat: toggling showBarWhenUnbound directly inside #ce-settings-panel refreshes #canon-engine-status & drawer tip immediately
    const unbound = createUiFixture({ bound: false, enabled: false, noCharacterOpen: false, showBarWhenUnbound: false });
    expect(isMultiCardGroupChat()).toBe(false);
    expect(isNoCharacterChatOpen()).toBe(false);
    expect(isNonSingleCardChat()).toBe(false);

    const bar = unbound.body.querySelector<MiniEl>('#canon-engine-status')!;
    expect(bar.hidden).toBe(true);
    expect(unbound.body.querySelector('#canon-engine-settings .canon-drawer-bar-tip')?.textContent).toContain('输入栏快捷条默认隐藏');

    openSettingsPanel();
    const widePanel = unbound.body.querySelector<MiniEl>('#ce-settings-panel')!;
    expect(widePanel.open).toBe(true);
    const wideCb = widePanel.querySelector<MiniEl>('input[data-set="showBarWhenUnbound"]')!;
    expect(wideCb).toBeTruthy();
    expect(wideCb.checked).toBe(false);

    // Check inside wide Settings Center -> immediately reveals status bar without reload & syncs drawer tip + drawer checkbox
    wideCb.click();
    expect(unbound.settings.showBarWhenUnbound).toBe(true);
    expect(bar.hidden).toBe(false);
    expect(bar.style.display).toBe('');
    expect(unbound.body.querySelector('#canon-engine-settings .canon-drawer-bar-tip')?.textContent).toContain('输入栏快捷条已设为常驻');
    expect(unbound.body.querySelector<MiniEl>('#canon-engine-settings .canon-drawer-full-inner input[data-set="showBarWhenUnbound"]')?.checked).toBe(true);

    // Uncheck inside wide Settings Center -> hides status bar again immediately
    const wideCb2 = widePanel.querySelector<MiniEl>('input[data-set="showBarWhenUnbound"]')!;
    wideCb2.click();
    expect(unbound.settings.showBarWhenUnbound).toBe(false);
    expect(bar.hidden).toBe(true);
    expect(bar.style.display).toBe('none');
  });
});

// ===========================================================================
// 3. NSFW Quiet Mode in #ce-hub + Status Pill + 3-Way Real-Time Sync (Upgrade 4)
// ===========================================================================
describe('Upgrade 4: NSFW 免打扰 in #ce-hub, status bar 1-click pill & 3-way real-time sync', () => {
  it('omits .ce-nsfw-pill when NSFW is OFF, toggles in-place from #ce-hub, turns off via pill, and stays 3-way synced with Inspector', async () => {
    const f = createUiFixture({ bound: true, enabled: true, nsfwMode: false });

    // NSFW OFF: zero .ce-nsfw-pill and single-button status bar contract preserved
    expect(f.body.querySelector('#canon-engine-status .ce-nsfw-pill')).toBeNull();
    expect(f.body.querySelectorAll('#canon-engine-status button:not(.canon-quick-pill)')
      .filter(button => !/display:\s*none/.test(button.getAttribute('style') || ''))).toHaveLength(1);

    // Open both #ce-hub and #canon-inspector to verify live 3-way sync
    toggleInspector(true);
    f.body.querySelector<MiniEl>('#canon-engine-status [data-act="hub"]')!.click();
    const hub = f.body.querySelector<MiniEl>('#ce-hub')!;
    expect(hub.open).toBe(true);

    // Verify .ch-nsfw-row copy & toggle right next to .ch-pacing
    const nsfwRow = hub.querySelector<MiniEl>('.ch-nsfw-row')!;
    expect(nsfwRow).toBeTruthy();
    expect(nsfwRow.textContent).toContain('NSFW 免打扰');
    expect(nsfwRow.textContent).toContain('亲密场景暂止活世界打扰与多余审稿，随时再点即关');
    const nsfwBtn = nsfwRow.querySelector<MiniEl>('[data-act="toggle-nsfw"]')!;
    expect(nsfwBtn.getAttribute('aria-checked')).toBe('false');

    // 1) Toggle ON from #ce-hub -> stays open, syncs status bar pill + wand badge + Inspector
    nsfwBtn.click();
    await Promise.resolve();
    await Promise.resolve();

    expect(f.setNsfwMode).toHaveBeenCalledWith(true);
    expect(hub.open).toBe(true);
    expect(hub.querySelector('[data-act="toggle-nsfw"]')?.getAttribute('aria-checked')).toBe('true');
    expect(hub.querySelector('.ch-nsfw-row')?.classList.contains('is-on')).toBe(true);

    const pill = f.body.querySelector<MiniEl>('#canon-engine-status button.ce-nsfw-pill[data-act="nsfw-off"]')!;
    expect(pill).toBeTruthy();
    expect(pill.textContent).toBe('NSFW 免打扰 ×');
    expect(f.extMenu!.querySelector('.ce-wand-badge')?.textContent).toBe('NSFW免打扰');
    expect(f.body.querySelector('#canon-inspector [data-act="nsfw"]')?.classList.contains('ci-nsfw-on')).toBe(true);

    // 2) Click 1-click turn-off pill on status bar -> turns OFF and syncs Hub + Wand + Inspector
    pill.click();
    await Promise.resolve();
    await Promise.resolve();

    expect(f.setNsfwMode).toHaveBeenCalledWith(false);
    expect(f.body.querySelector('#canon-engine-status .ce-nsfw-pill')).toBeNull();
    expect(f.body.querySelectorAll('#canon-engine-status button:not(.canon-quick-pill)')
      .filter(button => !/display:\s*none/.test(button.getAttribute('style') || ''))).toHaveLength(1);
    expect(hub.querySelector('[data-act="toggle-nsfw"]')?.getAttribute('aria-checked')).toBe('false');
    expect(f.extMenu!.querySelector('.ce-wand-badge')?.textContent).toBe('已就绪');
    expect(f.body.querySelector('#canon-inspector [data-act="nsfw"]')?.classList.contains('ci-nsfw-on')).toBe(false);

    // 3) Toggle ON from #canon-inspector -> syncs back to Status pill + open #ce-hub + Wand badge
    f.body.querySelector<MiniEl>('#canon-inspector [data-act="nsfw"]')!.click();
    await Promise.resolve();
    await Promise.resolve();

    expect(f.setNsfwMode).toHaveBeenLastCalledWith(true);
    expect(f.body.querySelector('#canon-engine-status .ce-nsfw-pill')).toBeTruthy();
    expect(hub.querySelector('[data-act="toggle-nsfw"]')?.getAttribute('aria-checked')).toBe('true');
    expect(f.extMenu!.querySelector('.ce-wand-badge')?.textContent).toBe('NSFW免打扰');
  });
});
