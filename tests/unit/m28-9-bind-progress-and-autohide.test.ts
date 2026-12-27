import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CanonEngine,
  DEFAULT_SETTINGS,
  computeBackfillProgress,
  setLang,
  type BackfillProgress,
  type CampaignData,
} from '../../src/core';
import {
  DEFAULT_AUTO_HIDE_KEEP_FLOORS,
  computeAutoHidePlan,
  computeUnbindRestoreIndices,
  groupContiguousRanges,
  normalizeAutoHideKeepFloors,
  restoreAutoHideOnUnbind,
  syncAutoHide,
} from '../../src/hosts/sillytavern/auto-hide';
import { ST_DEFAULTS, accountSettings, type StSettings } from '../../src/hosts/sillytavern/settings';
import { NS } from '../../src/hosts/sillytavern/st';
import {
  formatBindDuration,
  mountUi,
  openBindWizard,
  openSettingsPanel,
  renderBindBackfillProgressHtml,
} from '../../src/hosts/sillytavern/ui';

// ===========================================================================
// Lightweight MiniDOM Harness for Bind Modal & Settings Tests
// ===========================================================================
class MiniClassList {
  private set = new Set<string>();
  add(...tokens: string[]) { for (const t of tokens) if (t) this.set.add(t); }
  remove(...tokens: string[]) { for (const t of tokens) this.set.delete(t); }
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
  contains(t: string) { return this.set.has(t); }
  setFromString(s: string) { this.set = new Set(s.split(/\s+/).filter(Boolean)); }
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

function camelKey(raw: string): string {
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
  style: Record<string, string> = {};
  dataset: Record<string, string> = {};
  attrs = new Map<string, string>();
  classList = new MiniClassList();
  parentElement: MiniEl | null = null;
  children: MiniEl[] = [];
  listeners = new Map<string, Array<(ev: any) => void>>();
  private _text = '';
  private _rawHtml = '';
  private _parts: Array<string | MiniEl> = [];

  constructor(tag: string) { this.tagName = tag.toUpperCase(); }
  get className() { return this.classList.toString(); }
  set className(v: string) { this.classList.setFromString(String(v ?? '')); }
  get options() { return this.children.filter((c) => c.tagName === 'OPTION'); }
  get textContent(): string {
    if (this._parts.length > 0) return this._parts.map((p) => (typeof p === 'string' ? p : p.textContent)).join('');
    if (this.children.length === 0) return this._text;
    return this._text + this.children.map((c) => c.textContent).join('');
  }
  set textContent(v: string) { this.children = []; this._parts = []; this._text = String(v ?? ''); this._rawHtml = this._text; }
  get innerHTML() { return this._rawHtml; }
  set innerHTML(html: string) {
    this._rawHtml = String(html ?? '');
    this._text = '';
    this.children = [];
    this._parts = [];
    parseHtmlInto(this, this._rawHtml);
  }
  appendText(txt: string) { if (!txt) return; this._parts.push(txt); if (this.children.length === 0) this._text += txt; }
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
    else if (k.startsWith('data-')) this.dataset[camelKey(k.slice(5))] = s;
  }
  getAttribute(name: string): string | null {
    const k = name.toLowerCase();
    if (k === 'id') return this.id || null;
    if (k === 'class') return this.className || null;
    if (k === 'value') return this.value;
    if (k === 'open') return this.open ? '' : null;
    if (k === 'hidden') return this.hidden ? '' : null;
    if (k === 'disabled') return this.disabled ? '' : null;
    if (k.startsWith('data-')) {
      const dk = camelKey(k.slice(5));
      return dk in this.dataset ? this.dataset[dk] : null;
    }
    return this.attrs.has(k) ? this.attrs.get(k)! : null;
  }
  hasAttribute(name: string): boolean { return this.getAttribute(name) !== null; }
  removeAttribute(name: string) {
    const k = name.toLowerCase();
    this.attrs.delete(k);
    if (k === 'disabled') this.disabled = false;
    if (k === 'hidden') this.hidden = false;
    if (k === 'open') this.open = false;
    if (k.startsWith('data-')) delete this.dataset[camelKey(k.slice(5))];
  }
  append(...nodes: MiniEl[]) { for (const n of nodes) this.appendChild(n); }
  replaceChildren(...nodes: MiniEl[]) {
    for (const c of this.children) c.parentElement = null;
    this.children = [];
    this._parts = [];
    this._text = '';
    this._rawHtml = '';
    for (const n of nodes) this.appendChild(n);
  }
  contains(other: MiniEl | null): boolean {
    let cur = other;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentElement;
    }
    return false;
  }
  appendChild(child: MiniEl) {
    if (child.parentElement) child.remove();
    child.parentElement = this;
    child.isConnected = this.isConnected;
    this.children.push(child);
    this._parts.push(child);
    return child;
  }
  insertBefore(child: MiniEl, ref: MiniEl | null) {
    if (!ref) return this.appendChild(child);
    const idx = this.children.indexOf(ref);
    if (idx < 0) return this.appendChild(child);
    if (child.parentElement) child.remove();
    child.parentElement = this;
    child.isConnected = this.isConnected;
    this.children.splice(idx, 0, child);
    this._parts.splice(idx, 0, child);
    return child;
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
  focus() {}
  showModal() { this.open = true; this.attrs.set('open', ''); }
  close() { this.open = false; this.attrs.delete('open'); }
  addEventListener(ev: string, fn: (e: any) => void) {
    const list = this.listeners.get(ev) ?? [];
    list.push(fn);
    this.listeners.set(ev, list);
  }
  removeEventListener(ev: string, fn: (e: any) => void) {
    const list = this.listeners.get(ev);
    if (!list) return;
    const i = list.indexOf(fn);
    if (i >= 0) list.splice(i, 1);
  }
  dispatchEvent(evOrName: string | { type: string; key?: string }, target: MiniEl = this) {
    const evName = typeof evOrName === 'string' ? evOrName : evOrName.type;
    let stopped = false;
    const ev: any = {
      type: evName,
      key: typeof evOrName === 'object' ? evOrName.key : undefined,
      target,
      currentTarget: target,
      preventDefault() {},
      stopPropagation() { stopped = true; },
    };
    let cur: MiniEl | null = target;
    while (cur && !stopped) {
      ev.currentTarget = cur;
      for (const fn of [...(cur.listeners.get(evName) ?? [])]) fn(ev);
      cur = cur.parentElement;
    }
    return true;
  }
  click() { if (!this.disabled) this.dispatchEvent('click', this); }
  matches(sel: string): boolean {
    return sel.split(',').map((s) => s.trim()).filter(Boolean).some((part) => matchSel(this, part));
  }
  closest<T = MiniEl>(sel: string): T | null {
    let cur: MiniEl | null = this;
    while (cur) {
      if (cur.matches(sel)) return cur as unknown as T;
      cur = cur.parentElement;
    }
    return null;
  }
  querySelectorAll<T = MiniEl>(sel: string): T[] {
    const out: MiniEl[] = [];
    const walk = (n: MiniEl) => {
      for (const ch of n.children) {
        if (ch.matches(sel)) out.push(ch);
        walk(ch);
      }
    };
    walk(this);
    return out as unknown as T[];
  }
  querySelector<T = MiniEl>(sel: string): T | null { return this.querySelectorAll<T>(sel)[0] ?? null; }
}

function matchSimple(el: MiniEl, simple: string): boolean {
  let rem = simple.trim();
  if (!rem) return false;
  const tagM = rem.match(/^[a-zA-Z0-9_-]+/);
  if (tagM) {
    if (el.tagName.toLowerCase() !== tagM[0].toLowerCase()) return false;
    rem = rem.slice(tagM[0].length);
  }
  while (rem.length > 0) {
    if (rem[0] === '#') {
      const m = rem.match(/^#([a-zA-Z0-9_-]+)/);
      if (!m || el.id !== m[1]) return false;
      rem = rem.slice(m[0].length);
    } else if (rem[0] === '.') {
      const m = rem.match(/^\.([a-zA-Z0-9_-]+)/);
      if (!m || !el.classList.contains(m[1])) return false;
      rem = rem.slice(m[0].length);
    } else if (rem[0] === '[') {
      const m = rem.match(/^\[([a-zA-Z0-9_-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/);
      if (!m) return false;
      const got = el.getAttribute(m[1]);
      const exp = m[2] ?? m[3] ?? m[4];
      if (exp === undefined) { if (got === null) return false; }
      else if (got !== exp) return false;
      rem = rem.slice(m[0].length);
    } else {
      return false;
    }
  }
  return true;
}

function matchSel(el: MiniEl, sel: string): boolean {
  const parts = sel.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return false;
  if (!matchSimple(el, parts[parts.length - 1])) return false;
  let cur = el.parentElement;
  for (let i = parts.length - 2; i >= 0; i--) {
    let found = false;
    while (cur) {
      if (matchSimple(cur, parts[i])) { found = true; cur = cur.parentElement; break; }
      cur = cur.parentElement;
    }
    if (!found) return false;
  }
  return true;
}

function parseHtmlInto(root: MiniEl, html: string) {
  const stack: MiniEl[] = [root];
  const re = /<!--[\s\S]*?-->|<\/([a-zA-Z0-9-]+)\s*>|<([a-zA-Z0-9-]+)((?:\s+[^<>]*?)?)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    if (m[0].startsWith('<!--')) continue;
    if (m[1]) {
      const closeTag = m[1].toUpperCase();
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tagName === closeTag) { stack.length = i; break; }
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
      stack[stack.length - 1].appendChild(el);
      if (!m[4] && !VOID_TAGS.has(tag)) stack.push(el);
      continue;
    }
    if (m[5]) stack[stack.length - 1].appendText(unescHtml(m[5]));
  }
}

function installDom(chat: any[]) {
  const body = new MiniEl('body');
  const extSettings = new MiniEl('div');
  extSettings.id = 'extensions_settings2';
  body.appendChild(extSettings);

  const sendForm = new MiniEl('form');
  sendForm.id = 'send_form';
  body.appendChild(sendForm);

  const chatEl = new MiniEl('div');
  chatEl.id = 'chat';
  chat.forEach((m, i) => {
    const mes = new MiniEl('div');
    mes.className = 'mes';
    mes.setAttribute('mesid', String(i));
    mes.setAttribute('is_system', m?.is_system ? 'true' : 'false');
    chatEl.appendChild(mes);
  });
  body.appendChild(chatEl);

  const docListeners = new Map<string, Array<(ev: any) => void>>();
  const doc: any = {
    body,
    documentElement: new MiniEl('html'),
    activeElement: null,
    createElement: (tag: string) => new MiniEl(tag),
    getElementById: (id: string) => body.querySelector(`#${id}`),
    querySelector: (sel: string) => body.querySelector(sel),
    querySelectorAll: (sel: string) => body.querySelectorAll(sel),
    addEventListener: (ev: string, fn: (e: any) => void) => {
      const list = docListeners.get(ev) ?? [];
      list.push(fn);
      docListeners.set(ev, list);
    },
    removeEventListener: (ev: string, fn: (e: any) => void) => {
      const list = docListeners.get(ev);
      if (!list) return;
      const i = list.indexOf(fn);
      if (i >= 0) list.splice(i, 1);
    },
    dispatchKeydown: (key: string) => {
      const ev = { type: 'keydown', key, preventDefault() {}, stopPropagation() {} };
      for (const fn of [...(docListeners.get('keydown') ?? [])]) fn(ev);
    },
    keydownCount: () => (docListeners.get('keydown') ?? []).length,
  };

  const toastr = { info: vi.fn(), warning: vi.fn(), error: vi.fn() };
  const saveChatDebounced = vi.fn();
  const saveSettingsDebounced = vi.fn();

  vi.stubGlobal('document', doc);
  vi.stubGlobal('location', { protocol: 'http:', hostname: '127.0.0.1', origin: 'http://127.0.0.1:8000' });
  vi.stubGlobal('window', {
    innerWidth: 1440,
    innerHeight: 900,
    addEventListener: () => {},
    removeEventListener: () => {},
    matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
  });
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  vi.stubGlobal('toastr', toastr);
  vi.stubGlobal('SillyTavern', {
    getContext: () => ({
      chatId: 'chat-m289',
      getCurrentChatId: () => 'chat-m289',
      chat,
      chatMetadata: {},
      characters: [{ avatar: 'demo.png', name: '林雾' }],
      characterId: 0,
      this_chid: 0,
      selected_group: null,
      groupId: undefined,
      extensionSettings: { canonEngine: {} },
      saveChatDebounced,
      saveSettingsDebounced,
      getRequestHeaders: () => ({ 'Content-Type': 'application/json' }),
      ConnectionManagerRequestService: { getSupportedProfiles: () => [{ id: 'p-1', name: 'Fast' }] },
    }),
  });

  return { doc, body, chatEl, toastr, saveChatDebounced, saveSettingsDebounced };
}

function makeChat(count: number): any[] {
  return Array.from({ length: count }, (_, i) => ({
    is_user: i % 2 === 1,
    is_system: false,
    name: i % 2 === 1 ? '旅人' : '林雾',
    mes: `第 ${i + 1} 楼剧情内容`,
    extra: { [NS]: { mid: `m${i}`, vid: i % 2 === 1 ? 'v0' : `v${i}` } },
  }));
}

function makeCampaign(
  chat: any[],
  opts?: { enabled?: boolean; manifestCount?: number; takeoverBaselineIds?: string[] },
): CampaignData {
  const mCount = opts?.manifestCount ?? chat.length;
  return {
    storageVersion: 1,
    engineVersion: '2.2.0',
    enabled: opts?.enabled ?? true,
    sessionId: 'ses-1',
    branchId: 'br-1',
    parentBranch: null,
    chatId: 'chat-m289',
    integrity: null,
    packHash: 'h1234567890ab',
    packVersion: '1.0.0',
    binding: {
      startTick: 480,
      originDate: { y: 2026, m: 3, d: 1 },
      startLabel: '2026-03-01 08:00',
      confirmedAt: 1,
      examinedMessages: mCount,
      unresolved: [],
      mode: 'existing',
      ...(opts?.takeoverBaselineIds ? { takeoverScope: 'recent', takeoverBaselineIds: opts.takeoverBaselineIds } : {}),
    },
    bootstrapRecords: [],
    revision: 1,
    acceptedHead: null,
    transcriptFingerprint: 'fp',
    manifest: chat.slice(0, mCount).map((m, i) => ({
      messageId: m?.extra?.[NS]?.mid || `m${i}`,
      variantId: m?.extra?.[NS]?.vid || 'v0',
      contentHash: `hash-${i}`,
      role: m?.is_user ? 'user' : 'gm',
    })),
    interpretations: {},
    ledgerRecords: [],
    planRevisions: [],
    activePlanId: null,
    manifests: {},
    pendingTransaction: null,
    recoveryState: { status: 'ok' },
    uiPreferences: { inspectorOpen: false, spoilers: false },
    configRevisions: [],
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  setLang('zh');
});

// ===========================================================================
// 1. Bind Modal Top-Right × Close Button & Live Backfill Progress Bar
// ===========================================================================
describe('M28.9 Part 1: #ce-binding top-right × close button & live subscribeBackfillProgress bar', () => {
  it('renders top-right × close button on wizard & summary, and triggers cancelInFlightBinding + abort feedback when clicked during backfill', async () => {
    const chat = makeChat(30);
    const { doc, body, toastr } = installDom(chat);

    let resolveReconcile!: () => void;
    const reconcile = vi.fn(() => new Promise<null>((r) => { resolveReconcile = () => r(null); }));
    const cancel = vi.fn();
    let camp: any = null;

    const settings: StSettings = { ...ST_DEFAULTS, ...DEFAULT_SETTINGS, taskProfileId: 'p-1' };
    const engine: any = {
      settings,
      status: { phase: 'idle', message: '' },
      copilot: { phase: 'idle' },
      notices: [],
      noticeSeq: 0,
      campaign: () => camp,
      previewPack: () => ({
        ok: true,
        warnings: [],
        errors: [],
        summary: { title: '星港编年史', version: '1.0.0', packId: 'starport', hash: 'abcdef1234567890', coverage: 'D0 00:00–D30 23:59', hardCount: 2, events: 5, originLabel: '2026-03-01' },
      }),
      previewEvents: () => [],
      bind: vi.fn(async () => { camp = makeCampaign(chat); return { unresolved: [], pending: [], examined: chat.length }; }),
      reconcile,
      cancel,
      inspector: () => ({ deviations: [] }),
      packInfo: () => ({ title: '星港编年史', packId: 'starport' }),
      packMissing: () => false,
      packOutdated: () => false,
      playerIdentityView: () => ({ candidates: [] }),
      isBusy: () => false,
      stuck: () => null,
      corrections: () => [],
      nsfwMode: () => false,
      fighting: () => 0,
      storyNow: () => 480,
      pacing: () => 'episodic',
      livingWorldMode: () => 'auto',
      livingWorldUnreadCount: () => 0,
      integrationView: () => ({ topicBlocks: [] }),
      originalProgress: () => null,
      pendingLeap: () => null,
    };
    const host: any = {
      chatId: () => 'chat-m289',
      isGroup: () => false,
      getCampaign: () => camp,
      setCampaign: (c: any) => { camp = c; },
      save: vi.fn(async () => {}),
      readTranscript: () => [],
    };

    mountUi(engine, host, () => settings, () => null);
    openBindWizard('{}');

    const modalEl = body.querySelector('#ce-binding')!;
    expect(modalEl).toBeTruthy();

    // Standard header + top-right × button present
    const header = modalEl.querySelector('.canon-modal-head');
    const closeX = modalEl.querySelector('.canon-modal-x[data-modal-x]');
    expect(header).toBeTruthy();
    expect(closeX).toBeTruthy();
    expect(closeX!.getAttribute('aria-label')).toBe('关闭');

    // Select recent 10 floors so real backfill flow starts
    modalEl.querySelector('[data-takeover-preset="10"]')!.click();
    modalEl.querySelector('.canon-confirm')!.click();
    await vi.waitFor(() => { expect(reconcile).toHaveBeenCalledWith('binding', {allowModel:true}); });

    // Live progress card immediately replaces static text
    expect(modalEl.querySelector('[data-bind-progress]')).toBeTruthy();
    expect(modalEl.querySelector('[data-close]')!.textContent).toBe('取消并停止');

    // Clicking top-right × during in-flight binding cancels cleanly & notifies user immediately
    closeX!.click();
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(toastr.info).toHaveBeenCalledWith(
      expect.stringContaining('已中止绑定'),
      '世界织机',
      expect.anything(),
    );
    expect(body.querySelector('#ce-binding')).toBeNull();
    expect(doc.keydownCount()).toBe(0);

    resolveReconcile();
    await Promise.resolve();
  });

  it('live-updates percentage, counts, elapsed time, and ETA (>= 3 samples) via subscribeBackfillProgress and unsubscribes cleanly on close', async () => {
    // 1) Pure progress HTML formatting contract (0..2 samples: no ETA; >= 3 samples: ETA shown)
    const bp2 = computeBackfillProgress({ issueIndex: 1, entriesLength: 231, role: 'assistant' });
    const html2 = renderBindBackfillProgressHtml(bp2, { lang: 'zh', elapsedMs: 6000, completedSamples: 2 });
    expect(html2).toContain('第 2 / 231 条');
    expect(html2).toContain('每 10 楼自动存盘，中途取消不丢进度');
    expect(html2).toContain('已耗时 6 秒');
    expect(html2).not.toContain('预计剩余');

    const bp42: BackfillProgress = {
      current: 42,
      total: 231,
      percent: 18,
      role: 'assistant',
      floor: 42,
      totalFloors: 231,
      checkpointEvery: 10,
      task: '提取事件',
    };
    const html42 = renderBindBackfillProgressHtml(bp42, { lang: 'zh', elapsedMs: 84_000, completedSamples: 42 });
    expect(html42).toContain('正在补读旧存档：第 42 / 231 条（18%）· 每 10 楼自动存盘，中途取消不丢进度');
    expect(html42).toContain('aria-valuenow="18"');
    expect(html42).toContain('width:18%');
    expect(html42).toContain('已耗时 1 分 24 秒');
    expect(html42).toContain('预计剩余约');
    expect(formatBindDuration(65_000, 'en')).toBe('1m 5s');

    // 2) Live subscription end-to-end via real CanonEngine status publisher + clean unsubscribe on close
    const chat = makeChat(10);
    const { body } = installDom(chat);
    const dummyHost: any = {
      chatId: () => 'chat-m289',
      isGroup: () => false,
      integrity: () => null,
      now: () => Date.now(),
      readTranscript: () => [],
      getCampaign: () => null,
      setCampaign: () => {},
      save: async () => {},
      model: { complete: async () => '' },
    };
    const realEngine = new CanonEngine(dummyHost, { ...DEFAULT_SETTINGS });

    let resolveReconcile!: () => void;
    let camp: any = null;
    const settings: StSettings = { ...ST_DEFAULTS, ...DEFAULT_SETTINGS, taskProfileId: 'p-1' };
    const uiEngine: any = {
      settings,
      status: { phase: 'idle', message: '' },
      copilot: { phase: 'idle' },
      notices: [],
      noticeSeq: 0,
      campaign: () => camp,
      previewPack: () => ({
        ok: true,
        warnings: [],
        errors: [],
        summary: { title: '星港编年史', version: '1.0.0', packId: 'starport', hash: 'abcdef1234567890', coverage: 'D0 00:00–D30 23:59', hardCount: 0, events: 2, originLabel: '2026-03-01' },
      }),
      previewEvents: () => [],
      bind: vi.fn(async () => { camp = makeCampaign(chat); return { unresolved: [], pending: [], examined: chat.length }; }),
      reconcile: vi.fn(() => new Promise<null>((r) => { resolveReconcile = () => r(null); })),
      cancel: vi.fn(),
      inspector: () => ({ deviations: [] }),
      packInfo: () => ({ title: '星港编年史', packId: 'starport' }),
      packMissing: () => false,
      packOutdated: () => false,
      playerIdentityView: () => ({ candidates: [] }),
      isBusy: () => false,
      stuck: () => null,
      corrections: () => [],
      nsfwMode: () => false,
      fighting: () => 0,
      storyNow: () => 480,
      pacing: () => 'episodic',
      livingWorldMode: () => 'auto',
      livingWorldUnreadCount: () => 0,
      integrationView: () => ({ topicBlocks: [] }),
      originalProgress: () => null,
      pendingLeap: () => null,
    };
    const host: any = {
      chatId: () => 'chat-m289',
      isGroup: () => false,
      getCampaign: () => camp,
      setCampaign: (c: any) => { camp = c; },
      save: vi.fn(async () => {}),
      readTranscript: () => [],
    };
    mountUi(uiEngine, host, () => settings, () => null);
    openBindWizard('{}');
    const modalEl = body.querySelector('#ce-binding')!;
    modalEl.querySelector('.canon-confirm')!.click();
    await vi.waitFor(() => { expect(uiEngine.reconcile).toHaveBeenCalled(); });

    // Emit live backfill progress through CanonEngine's real subscribeBackfillProgress bus
    (realEngine as any).setStatus('reconciling', 'backfill', {
      backfill: { current: 42, total: 231, percent: 18, role: 'assistant', checkpointEvery: 10 },
    });

    const progBox = modalEl.querySelector('[data-bind-progress]')!;
    expect(progBox).toBeTruthy();
    expect(progBox.getAttribute('data-bind-current')).toBe('42');
    expect(progBox.getAttribute('data-bind-total')).toBe('231');
    expect(progBox.getAttribute('data-bind-percent')).toBe('18');
    expect(progBox.textContent).toContain('第 42 / 231 条（18%）');

    // Finish reconcile -> summary page ALSO includes top-right × and unsubscribes cleanly
    resolveReconcile();
    await vi.waitFor(() => {
      expect(modalEl.querySelector('.canon-follow')).toBeTruthy();
    });
    expect(modalEl.querySelector('.canon-modal-x[data-modal-x]')).toBeTruthy();

    // Emitting another progress event after completion/close must NOT overwrite summary or leak
    (realEngine as any).setStatus('reconciling', 'backfill', {
      backfill: { current: 99, total: 231, percent: 43, role: 'assistant', checkpointEvery: 10 },
    });
    expect(modalEl.querySelector('[data-bind-progress]')).toBeNull();
    // Reset global live backfill state cleanly
    (realEngine as any).setStatus('idle', '');
    modalEl.querySelector('.canon-modal-x[data-modal-x]')!.click();
    expect(body.querySelector('#ce-binding')).toBeNull();
  });
});

// ===========================================================================
// 2. Native Auto-Hide Algorithm, Safety Invariants, Settings & Unbind Restore
// ===========================================================================
describe('M28.9 Part 2: Native auto-hide boundary formula, safety invariants, settings & unbind restore', () => {
  it('defaults autoHideKeepFloors to 6 and accepts arbitrary non-negative integers with NO artificial upper cap', () => {
    expect(DEFAULT_AUTO_HIDE_KEEP_FLOORS).toBe(6);
    expect(ST_DEFAULTS.autoHideKeepFloors).toBe(6);
    expect(accountSettings({}).autoHideKeepFloors).toBe(6);

    expect(normalizeAutoHideKeepFloors(undefined)).toBe(6);
    expect(normalizeAutoHideKeepFloors('')).toBe(6);
    expect(normalizeAutoHideKeepFloors('abc')).toBe(6);
    expect(normalizeAutoHideKeepFloors(-10)).toBe(0);
    expect(normalizeAutoHideKeepFloors(0)).toBe(0);
    expect(normalizeAutoHideKeepFloors(6)).toBe(6);
    expect(normalizeAutoHideKeepFloors(15)).toBe(15);
    expect(normalizeAutoHideKeepFloors(200)).toBe(200);
    expect(normalizeAutoHideKeepFloors(9999)).toBe(9999);
    expect(normalizeAutoHideKeepFloors(12.9)).toBe(12);
    expect(accountSettings({ canonEngine: { autoHideKeepFloors: 9999 } }).autoHideKeepFloors).toBe(9999);
  });

  it('computes exact boundary hiddenThrough = max(-1, min(archivedBoundary, chat.length - 1) - keep) and keeps 6 recent floors by default', () => {
    const chat = makeChat(10); // indices 0..9, latestUserIndex = 9
    const camp = makeCampaign(chat);

    const plan6 = computeAutoHidePlan(chat, camp, 6);
    expect(plan6.active).toBe(true);
    expect(plan6.archivedBoundary).toBe(9);
    expect(plan6.hiddenThrough).toBe(3);
    expect(plan6.toHide).toEqual([0, 1, 2, 3]);
    expect(plan6.toUnhide).toEqual([]);

    // 6 floors with keep=6 -> 0 hidden
    const shortChat = makeChat(6);
    const planShort = computeAutoHidePlan(shortChat, makeCampaign(shortChat), 6);
    expect(planShort.hiddenThrough).toBe(-1);
    expect(planShort.toHide).toEqual([]);

    // keep=0 -> hides all archived floors EXCEPT latestUserIndex!
    const plan0 = computeAutoHidePlan(chat, camp, 0);
    expect(plan0.hiddenThrough).toBe(9);
    expect(plan0.latestUserIndex).toBe(9);
    expect(plan0.toHide).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(plan0.toHide).not.toContain(9);

    // keep=200 / 9999 -> hiddenThrough = -1 (never capped)
    expect(computeAutoHidePlan(chat, camp, 200).hiddenThrough).toBe(-1);
    expect(computeAutoHidePlan(chat, camp, 9999).hiddenThrough).toBe(-1);

    // GroupContiguousRanges helper
    expect(groupContiguousRanges([0, 1, 2, 5, 6, 9])).toEqual([[0, 2], [5, 6], [9, 9]]);
  });

  it('NEVER hides unarchived floors, takeoverBaselineIds old baseline, or genuine system messages', () => {
    // 14 floors:
    // 0..5 = takeoverBaselineIds (unarchived old baseline — MUST NEVER BE HIDDEN!)
    // 6 = genuine system message (/sys narrator — MUST NEVER BE TOUCHED!)
    // 7..11 = archived in manifest
    // 12..13 = NOT yet in manifest (unarchived tail — MUST NEVER BE HIDDEN!)
    const chat = makeChat(14);
    chat[6] = { is_user: false, is_system: true, name: 'SillyTavern System', mes: '系统提示', extra: { isSmallSys: true } };

    const camp = makeCampaign(chat, {
      manifestCount: 12, // 0..11 in manifest; 12..13 NOT archived yet
      takeoverBaselineIds: ['m0', 'm1', 'm2', 'm3', 'm4', 'm5'],
    });
    // Keep 2 -> archivedBoundary = 11, hiddenThrough = 11 - 2 = 9
    // Eligible archived indices <= 9: ONLY 7, 8, 9 (0..5 are baseline, 6 is genuine system, 10..11 are kept visible, 12..13 unarchived!)
    const plan = computeAutoHidePlan(chat, camp, 2);
    expect(plan.archivedBoundary).toBe(11);
    expect(plan.hiddenThrough).toBe(9);
    expect(plan.toHide).toEqual([7, 8, 9]);
    expect(plan.toUnhide).toEqual([]);

    // If takeoverScope='latest' skipped ALL floors (no new turns archived yet), archivedBoundary = -1 -> 0 hidden!
    const allSkippedCamp = makeCampaign(chat, {
      manifestCount: 14,
      takeoverBaselineIds: chat.map((m, i) => m?.extra?.[NS]?.mid || `m${i}`),
    });
    const planLatest = computeAutoHidePlan(chat, allSkippedCamp, 0);
    expect(planLatest.archivedBoundary).toBe(-1);
    expect(planLatest.hiddenThrough).toBe(-1);
    expect(planLatest.toHide).toEqual([]);
  });

  it('auto-hides on sync, unhides automatically when tail floors are deleted, and restores all WorldLoom-hidden floors on unbind without touching genuine system messages', async () => {
    const chat = makeChat(10); // 0..9
    // Make floor 1 a genuine system message
    chat[1] = { is_user: false, is_system: true, name: 'SillyTavern System', mes: '旁白公告', extra: { type: 'narrator' } };
    const { chatEl, saveChatDebounced } = installDom(chat);
    const camp = makeCampaign(chat);
    const host: any = { chatId: () => 'chat-m289', isGroup: () => false, getCampaign: () => camp };

    // 1) Initial sync with default keep=6 -> hiddenThrough = 3 -> hides 0, 2, 3 (skips genuine sys #1)
    const r1 = await syncAutoHide({ host, keepVisibleCount: 6 });
    expect(r1.changed).toBe(true);
    expect(r1.plan.toHide).toEqual([0, 2, 3]);
    expect(chat[0].is_system).toBe(true);
    expect(chat[1].is_system).toBe(true); // genuine system untouched
    expect(chat[2].is_system).toBe(true);
    expect(chat[3].is_system).toBe(true);
    expect(chat[4].is_system).toBe(false);
    expect(chatEl.querySelector('.mes[mesid="2"]')!.getAttribute('is_system')).toBe('true');
    expect(chatEl.querySelector('.mes[mesid="4"]')!.getAttribute('is_system')).toBe('false');
    expect(saveChatDebounced).toHaveBeenCalledTimes(1);

    // 2) Delete last 2 floors (8, 9) and shrink manifest -> archivedBoundary = 7, hiddenThrough = 1 -> floors 2 & 3 auto-unhide!
    chat.splice(8, 2);
    camp.manifest = camp.manifest.slice(0, 8);
    const r2 = await syncAutoHide({ host, keepVisibleCount: 6 });
    expect(r2.changed).toBe(true);
    expect(r2.plan.hiddenThrough).toBe(1);
    expect(r2.plan.toUnhide).toEqual([2, 3]);
    expect(chat[0].is_system).toBe(true);
    expect(chat[1].is_system).toBe(true); // genuine system STILL untouched!
    expect(chat[2].is_system).toBe(false);
    expect(chat[3].is_system).toBe(false);
    expect(chatEl.querySelector('.mes[mesid="2"]')!.getAttribute('is_system')).toBe('false');
    expect(chatEl.querySelector('.mes[mesid="3"]')!.getAttribute('is_system')).toBe('false');

    // 3) Unbind restore -> restores floor 0 to is_system = false, leaves genuine system #1 untouched!
    const restored = restoreAutoHideOnUnbind({ campaign: camp, save: false });
    expect(restored).toEqual([0]);
    expect(chat[0].is_system).toBe(false);
    expect(chat[0].extra[NS].autoHidden).toBeUndefined();
    expect(chat[1].is_system).toBe(true); // genuine system untouched!
    expect(chatEl.querySelector('.mes[mesid="0"]')!.getAttribute('is_system')).toBe('false');
    expect(computeUnbindRestoreIndices(chat, camp)).toEqual([]);
  });

  it('skips unbound, paused (enabled=false), and group chats; exposes single uncapped numeric input in #ce-settings-panel', async () => {
    const chat = makeChat(10);
    const { body } = installDom(chat);
    const camp = makeCampaign(chat, { enabled: false });
    const hostPaused: any = { chatId: () => 'chat-m289', isGroup: () => false, getCampaign: () => camp };
    expect((await syncAutoHide({ host: hostPaused, keepVisibleCount: 6 })).changed).toBe(false);

    camp.enabled = true;
    const hostGroup: any = { chatId: () => 'chat-m289', isGroup: () => true, getCampaign: () => camp };
    expect((await syncAutoHide({ host: hostGroup, keepVisibleCount: 6 })).changed).toBe(false);

    // Mount UI and check settings input in #ce-settings-panel
    const settings: StSettings = { ...ST_DEFAULTS, ...DEFAULT_SETTINGS, taskProfileId: 'p-1', autoHideKeepFloors: 6 };
    const uiEngine: any = {
      settings,
      status: { phase: 'idle', message: '' },
      copilot: { phase: 'idle' },
      notices: [],
      noticeSeq: 0,
      campaign: () => camp,
      packInfo: () => ({ title: '星港编年史', packId: 'starport' }),
      packMissing: () => false,
      packOutdated: () => false,
      isBusy: () => false,
      stuck: () => null,
      corrections: () => [],
      nsfwMode: () => false,
      fighting: () => 0,
      storyNow: () => 480,
      pacing: () => 'episodic',
      livingWorldMode: () => 'auto',
      livingWorldUnreadCount: () => 0,
      integrationView: () => ({ topicBlocks: [] }),
      originalProgress: () => null,
      pendingLeap: () => null,
    };
    const hostActive: any = {
      chatId: () => 'chat-m289',
      isGroup: () => false,
      getCampaign: () => camp,
      setCampaign: () => {},
      save: vi.fn(async () => {}),
      readTranscript: () => [],
    };
    mountUi(uiEngine, hostActive, () => settings, () => null);
    openSettingsPanel();

    const sp = body.querySelector('#ce-settings-panel')!;
    const keepInput = sp.querySelector('input[data-set="autoHideKeepFloors"]')!;
    expect(keepInput).toBeTruthy();
    expect(keepInput.getAttribute('min')).toBe('0');
    expect(keepInput.getAttribute('max')).toBeNull(); // NO upper cap!
    expect(keepInput.value).toBe('6');

    // Change to 250 -> accepted without capping
    keepInput.value = '250';
    keepInput.dispatchEvent('change');
    expect(settings.autoHideKeepFloors).toBe(250);
  });
});
