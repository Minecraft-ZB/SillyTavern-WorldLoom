// v2.1.0 Wave 3 Causal Erosion UI, Blind-Play Zero-Spoiler Matrix, Backfill Gate, Top Layer & CSS Contract Tests
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SETTINGS,
  GraphPanel,
  currentGraph,
  setLang,
  t,
  timelineData,
  type AnchorOverrideMode,
  type CausalBackfillPreview,
  type CausalBackfillResult,
  type HardAnchorPolicy,
} from '../../src/core';
import {
  mountUi,
  openCausalBackfillDialog,
  openLeapDialog,
  refreshUi,
  showCopilot,
  showFailureReport,
} from '../../src/hosts/sillytavern/ui';
import { makeEngine, occ, tick } from './fake';
import { ROOT } from './helpers';

const DEMO_PACK = readFileSync(join(ROOT, 'examples', 'demo', 'demo.canon.json'), 'utf8');
const STYLE_CSS = readFileSync(join(ROOT, 'style.css'), 'utf8');
const HOST_UI_TS = readFileSync(join(ROOT, 'src', 'hosts', 'sillytavern', 'ui.ts'), 'utf8');

// ---------------------------------------------------------------------------
// Minimal DOM harness with Popover Top Layer & <dialog> support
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
  tabIndex = 0;
  isConnected = true;
  scrollTop = 0;
  clientWidth = 1440;
  offsetWidth = 120;
  offsetHeight = 32;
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
  popoverOpen = false;
  popoverCalls: string[] = [];
  private _text = '';
  private _rawHtml = '';
  private _parts: Array<string | MiniEl> = [];

  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
  }

  get parentNode(): MiniEl | null { return this.parentElement; }
  get lastChild(): MiniEl | null { return this.children.length ? this.children[this.children.length - 1] : null; }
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
  getBoundingClientRect() { return { top: 40, left: 40, right: 240, bottom: 80, width: 200, height: 40 }; }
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
  scrollIntoView() {}
  showModal() { this.open = true; }
  close() { this.open = false; this.onclose?.(); this.dispatchEvent('close', this); }
  showPopover() {
    this.popoverCalls.push('show');
    if (this.popoverOpen) throw new Error('InvalidStateError: already open');
    this.popoverOpen = true;
  }
  hidePopover() {
    this.popoverCalls.push('hide');
    if (!this.popoverOpen) throw new Error('InvalidStateError: not open');
    this.popoverOpen = false;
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
    if (selector === ':popover-open') return this.popoverOpen;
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
  querySelector<T = MiniEl>(selector: string): T | null {
    return this.querySelectorAll<T>(selector)[0] ?? null;
  }
  querySelectorAll<T = MiniEl>(selector: string): T[] {
    const parts = selector.split(',').map((s) => s.trim()).filter(Boolean);
    const out: MiniEl[] = [];
    const walk = (node: MiniEl) => {
      for (const child of node.children) {
        if (parts.some((p) => matchDescendant(child, p, this))) out.push(child);
        walk(child);
      }
    };
    walk(this);
    return out as unknown as T[];
  }
}

function parseHtmlInto(root: MiniEl, html: string) {
  const stack: MiniEl[] = [root];
  const tokenRe = /<!--[\s\S]*?-->|<\/([a-zA-Z0-9-]+)\s*>|<([a-zA-Z0-9-]+)((?:\s+[^<>]*?)?)(\/?)\s*>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(html))) {
    const [, closeTag, openTag, rawAttrs, selfClose, text] = m;
    const parent = stack[stack.length - 1];
    if (text !== undefined) {
      const dec = unescHtml(text);
      if (dec) parent.appendText(dec);
    } else if (closeTag) {
      const target = closeTag.toUpperCase();
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tagName === target) {
          stack.length = i;
          break;
        }
      }
    } else if (openTag) {
      const el = new MiniEl(openTag);
      const attrRe = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
      let am: RegExpExecArray | null;
      while ((am = attrRe.exec(rawAttrs || ''))) {
        const [, aname, dq, sq, uq] = am;
        const val = dq !== undefined ? unescHtml(dq) : sq !== undefined ? unescHtml(sq) : uq !== undefined ? unescHtml(uq) : '';
        el.setAttribute(aname, val);
      }
      parent.appendChild(el);
      if (!selfClose && !VOID_TAGS.has(openTag.toLowerCase())) stack.push(el);
    }
  }
}

function matchSimple(el: MiniEl, sel: string): boolean {
  let rest = sel.trim();
  if (!rest) return false;
  if (rest === '*') return true;
  if (rest === ':popover-open') return el.popoverOpen;
  while (rest.includes(':not(')) {
    const idx = rest.indexOf(':not(');
    const end = rest.indexOf(')', idx);
    if (end < 0) break;
    const inner = rest.slice(idx + 5, end);
    if (matchSimple(el, inner)) return false;
    rest = rest.slice(0, idx) + rest.slice(end + 1);
  }
  if (!rest) return true;
  const tagMatch = rest.match(/^[a-zA-Z0-9-]+/);
  if (tagMatch) {
    if (el.tagName !== tagMatch[0].toUpperCase()) return false;
    rest = rest.slice(tagMatch[0].length);
  }
  const tokenRe = /#([a-zA-Z0-9_-]+)|\.([a-zA-Z0-9_-]+)|\[([^\]=]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(rest))) {
    const [, id, cls, attr, dq, sq, uq] = m;
    if (id && el.id !== id) return false;
    if (cls && !el.classList.contains(cls)) return false;
    if (attr) {
      const expected = dq ?? sq ?? uq;
      const actual = el.getAttribute(attr.trim());
      if (expected === undefined) {
        if (actual === null) return false;
      } else if (actual !== expected) {
        return false;
      }
    }
  }
  return true;
}

function matchDescendant(el: MiniEl, selector: string, boundary: MiniEl | null): boolean {
  const parts = selector.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return false;
  if (!matchSimple(el, parts[parts.length - 1])) return false;
  let cur = el.parentElement;
  for (let i = parts.length - 2; i >= 0; i--) {
    let found = false;
    while (cur && cur !== boundary) {
      if (matchSimple(cur, parts[i])) { found = true; cur = cur.parentElement; break; }
      cur = cur.parentElement;
    }
    if (!found) return false;
  }
  return true;
}

const origDocument = (globalThis as any).document;
const origWindow = (globalThis as any).window;
const origLocation = (globalThis as any).location;
const origToastr = (globalThis as any).toastr;
const origSillyTavern = (globalThis as any).SillyTavern;

function installMiniDom() {
  const docEl = new MiniEl('html');
  const head = new MiniEl('head');
  const body = new MiniEl('body');
  docEl.append(head, body);

  const sendForm = new MiniEl('form');
  sendForm.id = 'send_form';
  const extSettings = new MiniEl('div');
  extSettings.id = 'extensions_settings2';
  const extMenu = new MiniEl('div');
  extMenu.id = 'extensionsMenu';
  body.append(sendForm, extSettings, extMenu);

  const docListeners = new Map<string, Array<(ev: any) => void>>();
  const doc: any = {
    documentElement: docEl,
    head,
    body,
    activeElement: null,
    hidden: false,
    title: 'ST',
    createElement: (tag: string) => new MiniEl(tag),
    getElementById: (id: string) => {
      if (docEl.id === id) return docEl;
      return docEl.querySelector(`#${id}`);
    },
    querySelector: (sel: string) => docEl.querySelector(sel),
    querySelectorAll: (sel: string) => docEl.querySelectorAll(sel),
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
    dispatchDocEvent: (evName: string, target: MiniEl) => {
      const ev: any = {
        type: evName,
        target,
        currentTarget: doc,
        preventDefault() {},
        stopPropagation() {},
      };
      for (const fn of [...(docListeners.get(evName) ?? [])]) fn(ev);
    },
  };

  const toasts: Array<{ kind: string; text: string }> = [];
  const toastr = {
    info: (text: string) => toasts.push({ kind: 'info', text }),
    warning: (text: string) => toasts.push({ kind: 'warning', text }),
    error: (text: string) => toasts.push({ kind: 'error', text }),
    success: (text: string) => toasts.push({ kind: 'success', text }),
  };

  const win: any = {
    document: doc,
    innerWidth: 1440,
    innerHeight: 900,
    location: { origin: 'http://127.0.0.1:8000', hostname: '127.0.0.1' },
    SillyTavern: {
      getContext: () => ({
        chatId: 'chat-v210',
        characters: [{ avatar: 'demo.png', name: 'Demo' }],
        characterId: 0,
        this_chid: 0,
        chat: [{ is_user: false, mes: 'Welcome.' }],
        extensionSettings: { canonEngine: {} },
        saveSettingsDebounced: vi.fn(),
        ConnectionManagerRequestService: {
          getSupportedProfiles: () => [{ id: 'p1', name: 'Fast', model: 'gemini' }],
        },
      }),
    },
    toastr,
    addEventListener: () => {},
    removeEventListener: () => {},
    matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
  };

  (globalThis as any).document = doc;
  (globalThis as any).window = win;
  (globalThis as any).location = win.location;
  (globalThis as any).toastr = toastr;
  (globalThis as any).SillyTavern = win.SillyTavern;

  return { doc, body, toasts };
}

afterEach(() => {
  setLang('zh');
  vi.restoreAllMocks();
  (globalThis as any).document = origDocument;
  (globalThis as any).window = origWindow;
  (globalThis as any).location = origLocation;
  (globalThis as any).toastr = origToastr;
  (globalThis as any).SillyTavern = origSillyTavern;
});

function createMockHostHarness(opts?: {
  bound?: boolean;
  spoilers?: boolean;
  policy?: HardAnchorPolicy;
  preview?: CausalBackfillPreview;
  backfillResult?: CausalBackfillResult;
}) {
  let policy: HardAnchorPolicy = opts?.policy ?? 'causal';
  const bound = opts?.bound ?? true;
  const campaign: any = bound
    ? {
        chatId: 'chat-v210',
        branchId: 'b1',
        enabled: true,
        packVersion: '1.0.0',
        packHash: 'h1',
        hardAnchorPolicy: policy,
        binding: { startTick: tick(1, 9, 30), originDate: { y: 2026, m: 1, d: 1 } },
        recoveryState: { status: 'ok' },
        uiPreferences: { spoilers: opts?.spoilers ?? false },
        worldSettings: { overrides: [] },
        transcriptFingerprint: 'fp1',
      }
    : null;

  const setHardAnchorPolicy = vi.fn(async (next: HardAnchorPolicy) => {
    policy = next;
    if (campaign) campaign.hardAnchorPolicy = next;
  });
  const setAnchorOverride = vi.fn(async (_eventId: string, _mode: AnchorOverrideMode) => true);
  const previewPayload: CausalBackfillPreview = opts?.preview ?? {
    policy,
    deterministicHits: [
      {
        eventId: 'conflict-begins',
        title: 'The harbor conflict begins',
        effective: 'FREE',
        tier: 'severed',
        reasons: ['planet.exists = false'],
      },
    ],
    candidateHardCount: 1,
    matchedOccurrenceCount: 2,
    batchCount: 1,
    estimatedInputTokens: 640,
    batches: [{ eventIds: ['conflict-ends'], occurrenceIds: ['o1', 'o2'], estimatedInputTokens: 640 }],
  };
  const previewCausalBackfill = vi.fn(() => ({ ...previewPayload, policy }));
  const runCausalBackfill = vi.fn(async (runOpts?: { rulesOnly?: boolean }): Promise<CausalBackfillResult> => {
    return opts?.backfillResult ?? {
      deterministicCount: previewPayload.deterministicHits.length,
      semanticApplied: runOpts?.rulesOnly ? 0 : 1,
      semanticRejected: 0,
      batchesRun: runOpts?.rulesOnly ? 0 : previewPayload.batchCount,
      changedEventIds: ['conflict-begins'],
    };
  });

  const engine: any = {
    settings: { ...DEFAULT_SETTINGS, hardAnchorPolicy: policy },
    status: { phase: 'idle', message: '', canCancel: false },
    copilot: { phase: 'idle', message: '' },
    notices: [],
    noticeSeq: 0,
    isBusy: () => false,
    campaign: () => campaign,
    packInfo: () => (bound ? { title: 'Harbor Pack', version: '1.0.0' } : null),
    packMissing: () => false,
    packOutdated: () => false,
    stuck: () => null,
    corrections: () => [],
    pendingLeap: () => null,
    storyNow: () => tick(1, 10, 0),
    pacing: () => 'episodic',
    setPacing: vi.fn(async () => {}),
    livingWorldMode: () => 'auto',
    setLivingWorldMode: vi.fn(async () => {}),
    livingWorldUnreadCount: () => 0,
    livingWorldRevision: () => '0',
    nsfwMode: () => false,
    setNsfwMode: vi.fn(async () => {}),
    hardAnchorPolicy: () => policy,
    setHardAnchorPolicy,
    setAnchorOverride,
    previewCausalBackfill,
    runCausalBackfill,
    erosionView: (sp = false) => (sp ? new Map() : new Map()),
    inspector: () => null,
    graphSource: () => null,
    current: bound ? { replay: { state: { clock: { lo: tick(1, 10, 0) } } } } : null,
    integrationView: () => ({ topicBlocks: [] }),
    sourceChanged: vi.fn(),
  };

  const host: any = {
    chatId: () => 'chat-v210',
    isGroup: () => false,
    getCampaign: () => campaign,
    setCampaign: vi.fn(),
    save: vi.fn(async () => {}),
    chat: () => [],
    readTranscript: () => [],
  };

  const settings: any = {
    ...DEFAULT_SETTINGS,
    taskProfileId: 'p1',
    uiLang: 'zh',
    hardAnchorPolicy: policy,
    showBarWhenUnbound: false,
  };

  return {
    engine,
    host,
    settings,
    campaign,
    setHardAnchorPolicy,
    setAnchorOverride,
    previewCausalBackfill,
    runCausalBackfill,
    getPolicy: () => policy,
  };
}

// ===========================================================================
// 1. Blind-play 0-spoiler matrix & Spoiler-enabled erosion flows (Real Engine)
// ===========================================================================

describe('v2.1.0 Causal Erosion UI: Blind-Play 0-Spoiler Matrix & Spoiler Data Flows', () => {
  async function setupErodedCampaign() {
    const x = makeEngine();
    await x.engine.bind(DEMO_PACK, { startTick: tick(1, 13), mode: 'new' });
    await x.engine.reconcile('init', { allowModel: true });
    x.host.addUser('I destroy the planet.');
    x.model.draft('The planet shatters into dust. [E1]');
    x.model.on('evaluate', (i) => String(i.candidate).includes('[E1]'), {
      occurrences: [occ('o1', 'Planet shattered', 'planet shatters into dust', { origin: 'player' })],
      transitions: [
        { op: 'set', entity_id: 'planet', predicate: 'exists', value: false, quote: 'planet shatters into dust', occurrence_ref: 'o1' },
      ],
    });
    await x.engine.runOperation('normal');
    return x;
  }

  it('guarantees ZERO erosion leakage across timelineData, currentGraph(false), inspector(false), and notices in blind play', async () => {
    const x = await setupErodedCampaign();
    // Confirm campaign spoilers default to false
    expect(x.engine.campaign()!.uiPreferences.spoilers).toBe(false);

    // 1. erosionView(false) is strictly empty
    expect(x.engine.erosionView(false).size).toBe(0);
    // While spoilers=true sees conflict-begins severed to FREE
    expect(x.engine.erosionView(true).get('conflict-begins')?.effective).toBe('FREE');

    // 2. timelineData(engine) with spoilers=false has ZERO n.erosion on every node
    const tl = timelineData(x.engine);
    expect(tl.spoilers).toBe(false);
    expect(tl.hasUnsettledHard).toBeUndefined();
    for (const n of tl.current?.nodes ?? []) {
      expect(n.erosion).toBeUndefined();
    }
    for (const n of tl.pack?.nodes ?? []) {
      expect(n.erosion).toBeUndefined();
    }

    // 3. currentGraph(..., false) has ZERO n.erosion
    const cg = currentGraph(x.engine.pack(), x.engine.current!.replay.state, null, false);
    for (const n of cg.nodes) {
      expect(n.erosion).toBeUndefined();
    }

    // 4. inspector(false) exposes ZERO erosion metadata and ZERO causal_erosion deviations
    const insp = x.engine.inspector(false)!;
    expect(insp).toBeTruthy();
    for (const a of insp.anchors as any[]) {
      expect(a.effectiveClassification).toBeUndefined();
      expect(a.erosionTier).toBeUndefined();
      expect(a.erosionReasons).toBeUndefined();
      expect(a.override).toBeUndefined();
      expect(a.citedOccurrenceIds).toBeUndefined();
      expect(a.policyDowngraded).toBeUndefined();
    }
    expect(insp.deviations.some((d: any) => d.kind === 'causal_erosion')).toBe(false);

    // 5. notices: ZERO automatic erosion notices emitted
    expect(x.engine.notices).toHaveLength(0);
    expect(insp.notices).toHaveLength(0);
  });

  it('attaches n.erosion under spoilers=true, downgrades unlocked HARD to FREE in sandbox, cycles all 4 overrides, and keeps previewCausalBackfill 0-cost', async () => {
    const x = await setupErodedCampaign();
    x.engine.campaign()!.uiPreferences.spoilers = true;

    // 1. Spoilers=true -> timelineData attaches n.erosion on unsettled HARD nodes
    const tlCausal = timelineData(x.engine);
    expect(tlCausal.spoilers).toBe(true);
    expect(tlCausal.hardAnchorPolicy).toBe('causal');
    const cbPack = tlCausal.pack?.nodes.find((n) => n.id === 'conflict-begins');
    expect(cbPack?.erosion).toBeDefined();
    expect(cbPack?.erosion?.original).toBe('HARD');
    expect(cbPack?.erosion?.effective).toBe('FREE');
    expect(cbPack?.erosion?.tier).toBe('severed');

    // 2. Sandbox policy -> unlocked unsettled HARD downgrades to FREE
    await x.engine.setHardAnchorPolicy('sandbox');
    const tlSandbox = timelineData(x.engine);
    expect(tlSandbox.hardAnchorPolicy).toBe('sandbox');
    const ceSandbox = tlSandbox.pack?.nodes.find((n) => n.id === 'conflict-ends');
    expect(ceSandbox?.erosion?.effective).toBe('FREE');
    expect(ceSandbox?.erosion?.policyDowngraded).toBe(true);

    // 3. Override cycle: lock_hard -> soft -> free -> auto
    await x.engine.setAnchorOverride('conflict-ends', 'lock_hard');
    expect(timelineData(x.engine).pack?.nodes.find((n) => n.id === 'conflict-ends')?.erosion).toMatchObject({
      effective: 'HARD',
      override: 'lock_hard',
    });

    await x.engine.setAnchorOverride('conflict-ends', 'soft');
    expect(timelineData(x.engine).pack?.nodes.find((n) => n.id === 'conflict-ends')?.erosion).toMatchObject({
      effective: 'SOFT',
      override: 'soft',
    });

    await x.engine.setAnchorOverride('conflict-ends', 'free');
    expect(timelineData(x.engine).pack?.nodes.find((n) => n.id === 'conflict-ends')?.erosion).toMatchObject({
      effective: 'FREE',
      override: 'free',
    });

    await x.engine.setAnchorOverride('conflict-ends', 'auto');
    expect(timelineData(x.engine).pack?.nodes.find((n) => n.id === 'conflict-ends')?.erosion).toMatchObject({
      effective: 'FREE',
      override: 'auto',
      policyDowngraded: true,
    });

    // 4. previewCausalBackfill & runCausalBackfill({ rulesOnly: true }) invoke ZERO model calls
    await x.engine.setHardAnchorPolicy('causal');
    const callsBefore = x.model.calls.length;
    const preview = x.engine.previewCausalBackfill();
    expect(x.model.calls.length).toBe(callsBefore);
    expect(preview.policy).toBe('causal');
    expect(preview.deterministicHits.some((h) => h.eventId === 'conflict-begins')).toBe(true);

    const rulesRes = await x.engine.runCausalBackfill({ rulesOnly: true });
    expect(x.model.calls.length).toBe(callsBefore);
    expect(rulesRes.batchesRun).toBe(0);
    expect(rulesRes.semanticApplied).toBe(0);
    expect(x.engine.notices).toHaveLength(0);
  });
});

// ===========================================================================
// 2. Host UI: #canon-engine-status invariant, #ce-hub .ch-anchor-policy,
//    #canon-engine-settings sync, Backfill Confirmation Gate, Top Layer
// ===========================================================================

describe('v2.1.0 Host UI: Anchor Policy Controls, Status Bar Contract, Backfill Gate & Top Layer', () => {
  it('promotes and demotes Top Layer popovers for .canon-tip, .canon-modal-backdrop, #canon-copilot, and #canon-report', () => {
    const { doc, body } = installMiniDom();
    const h = createMockHostHarness({ bound: true });
    mountUi(h.engine, h.host, () => h.settings, () => null);

    // 1. Tooltip (.canon-tip) promotes on show and demotes on hide
    const tipEl = body.querySelector('.canon-tip')!;
    expect(tipEl).toBeTruthy();
    const infoIcon = body.querySelector('#canon-engine-settings .canon-info')!;
    expect(infoIcon).toBeTruthy();
    doc.dispatchDocEvent('mouseover', infoIcon);
    expect(tipEl.getAttribute('popover')).toBe('manual');
    expect(tipEl.popoverOpen).toBe(true);
    doc.dispatchDocEvent('focusout', infoIcon);
    expect(tipEl.popoverOpen).toBe(false);

    // 2. Modal (.canon-modal-backdrop via openLeapDialog) promotes on open and demotes on close
    openLeapDialog();
    const modalBackdrop = body.querySelector('.canon-modal-backdrop')!;
    expect(modalBackdrop).toBeTruthy();
    expect(modalBackdrop.getAttribute('popover')).toBe('manual');
    expect(modalBackdrop.popoverOpen).toBe(true);
    modalBackdrop.querySelector('[data-close]')!.click();
    expect(modalBackdrop.popoverOpen).toBe(false);
    expect(body.querySelector('.canon-modal-backdrop')).toBeNull();

    // 3. Copilot (.canon-report) promotes on open and demotes on close
    showCopilot();
    const copilot = body.querySelector('#canon-copilot')!;
    expect(copilot.getAttribute('popover')).toBe('manual');
    expect(copilot.popoverOpen).toBe(true);
    copilot.querySelector('[data-c="close"]')!.click();
    expect(copilot.popoverOpen).toBe(false);
    expect(body.querySelector('#canon-copilot')).toBeNull();

    // 4. Failure report (.canon-report) promotes on open and demotes on close
    showFailureReport('Diagnostic error payload', true);
    const report = body.querySelector('#canon-report')!;
    expect(report.getAttribute('popover')).toBe('manual');
    expect(report.popoverOpen).toBe(true);
    report.querySelector('[data-r="close"]')!.click();
    expect(report.popoverOpen).toBe(false);
    expect(body.querySelector('#canon-report')).toBeNull();

    // 5. refreshUi passes hardAnchorPolicy into graphPanel.refreshIfChanged
    const refreshSpy = vi.spyOn(GraphPanel.prototype, 'refreshIfChanged');
    refreshUi();
    expect(refreshSpy).toHaveBeenCalled();
    expect(String(refreshSpy.mock.calls.at(-1)?.[0] ?? '')).toMatch(/\|causal$/);
  });

  it('enforces #canon-engine-status single-button contract and renders static-only .ch-anchor-policy in #ce-hub with 2-way settings sync', async () => {
    const { body, toasts } = installMiniDom();
    const h = createMockHostHarness({ bound: true, spoilers: false, policy: 'causal' });

    mountUi(h.engine, h.host, () => h.settings, () => null);

    // #canon-engine-status single-button contract: ZERO erosion buttons/badges/counts
    const statusBar = body.querySelector('#canon-engine-status')!;
    expect(statusBar.querySelectorAll('button:not(.canon-quick-pill)').length).toBe(1);
    expect(statusBar.innerHTML).not.toMatch(/已松动|ch-anchor|data-policy|erosion/i);
    // Source-level verification of renderStatus() in src/hosts/sillytavern/ui.ts
    const renderStatusSlice = HOST_UI_TS.slice(
      HOST_UI_TS.indexOf('function renderStatus('),
      HOST_UI_TS.indexOf('function mountSettings('),
    );
    expect(renderStatusSlice).not.toMatch(/ch-anchor|data-policy|erosionView|hardAnchorPolicy/);

    // Open #ce-hub -> .ch-anchor-policy renders 3 static buttons with ZERO dynamic counts
    statusBar.querySelector('[data-act="hub"]')!.click();
    const hub = body.querySelector('#ce-hub')!;
    expect(hub.open).toBe(true);

    const bar = hub.querySelector('.ch-anchor-policy')!;
    expect(bar).toBeTruthy();
    expect(bar.textContent).not.toMatch(/\d/); // Zero dynamic counts anywhere in .ch-anchor-policy!
    const btns = bar.querySelectorAll('.ch-anchor-btn');
    expect(btns.map((b) => b.dataset.policy)).toEqual(['causal', 'strict', 'sandbox']);
    expect(btns[0].classList.contains('is-active')).toBe(true);
    expect(btns[0].getAttribute('aria-pressed')).toBe('true');
    expect(btns[2].title).toContain('FREE');

    // Click 'sandbox' in #ce-hub -> calls setHardAnchorPolicy, updates hub + settings, emits ZERO toast
    btns[2].click();
    await Promise.resolve();
    await Promise.resolve();
    expect(h.setHardAnchorPolicy).toHaveBeenCalledWith('sandbox');
    expect(toasts).toHaveLength(0);
    const updatedSandboxBtn = hub.querySelector('.ch-anchor-btn[data-policy="sandbox"]')!;
    expect(updatedSandboxBtn.classList.contains('is-active')).toBe(true);
    expect(updatedSandboxBtn.getAttribute('aria-pressed')).toBe('true');

    // Settings panel current-chat select is synced to 'sandbox'
    const campSel = body.querySelector('#canon-engine-settings [data-campaign-anchor-policy]')!;
    expect(campSel).toBeTruthy();
    expect(campSel.options.find((o) => o.selected)?.value).toBe('sandbox');

    // Switching current-chat select in #canon-engine-settings to 'strict' syncs back to #ce-hub
    campSel.value = 'strict';
    campSel.dispatchEvent('change', campSel);
    await Promise.resolve();
    await Promise.resolve();
    expect(h.setHardAnchorPolicy).toHaveBeenCalledWith('strict');
    expect(hub.querySelector('.ch-anchor-btn[data-policy="strict"]')?.classList.contains('is-active')).toBe(true);

    // Default policy select updates StSettings + engine.settings.hardAnchorPolicy
    const defSel = body.querySelector('#canon-engine-settings [data-set="hardAnchorPolicy"]')!;
    expect(defSel).toBeTruthy();
    defSel.value = 'sandbox';
    defSel.dispatchEvent('change', defSel);
    await Promise.resolve();
    expect(h.settings.hardAnchorPolicy).toBe('sandbox');
    expect(h.engine.settings.hardAnchorPolicy).toBe('sandbox');
  });

  it('hides .ch-anchor-policy in #ce-hub when chat is unbound', () => {
    const { body } = installMiniDom();
    const h = createMockHostHarness({ bound: false });
    mountUi(h.engine, h.host, () => h.settings, () => null);

    const hub = body.querySelector('#ce-hub')!;
    body.querySelector('#ce-wand-menu-item')?.click();
    expect(hub.open).toBe(true);
    expect(hub.querySelector('.ch-anchor-policy')).toBeNull();
  });

  it('gates causal backfill with a native <dialog> confirmation (Cancel = 0 calls, Rules-only = rulesOnly:true, Run-Model = rulesOnly:false)', async () => {
    const { body, toasts } = installMiniDom();
    const h = createMockHostHarness({ bound: true, spoilers: true, policy: 'causal' });

    let capturedOnBackfill: (() => void | Promise<void>) | undefined;
    let capturedOnOverride: ((id: string, mode: AnchorOverrideMode) => void | Promise<void>) | undefined;
    const origSetHeader = GraphPanel.prototype.setHeaderAddon;
    vi.spyOn(GraphPanel.prototype, 'setHeaderAddon').mockImplementation(function (this: GraphPanel, fn) {
      capturedOnBackfill = this.onCausalBackfill;
      capturedOnOverride = this.onSetAnchorOverride;
      return origSetHeader.call(this, fn);
    });

    mountUi(h.engine, h.host, () => h.settings, () => null);
    expect(capturedOnBackfill).toBeTypeOf('function');
    expect(capturedOnOverride).toBeTypeOf('function');

    // 1. Cancel path: opens <dialog class="ce-confirm-dialog ce-erosion-dialog">, clicking cancel -> 0 runCausalBackfill calls!
    const pCancel = capturedOnBackfill!();
    const dlg1 = body.querySelector('dialog.ce-confirm-dialog.ce-erosion-dialog')!;
    expect(dlg1).toBeTruthy();
    expect(dlg1.open).toBe(true);
    expect(dlg1.querySelector('.ce-erosion-summary')).toBeTruthy();
    expect(dlg1.querySelector('.ce-erosion-hits')?.textContent).toContain('The harbor conflict begins');
    expect(dlg1.querySelector('.ce-erosion-hits')?.textContent).toContain('HARD → FREE');
    expect(dlg1.querySelector('.ce-erosion-meta')?.textContent).toContain('640');
    const cancelBtn = dlg1.querySelector('[data-backfill="cancel"]')!;
    cancelBtn.click();
    await pCancel;
    expect(h.previewCausalBackfill).toHaveBeenCalledTimes(1);
    expect(h.runCausalBackfill).not.toHaveBeenCalled();

    // 2. Rules-only path: calls runCausalBackfill({ rulesOnly: true })
    const pRules = capturedOnBackfill!();
    const dlg2 = body.querySelector('dialog.ce-confirm-dialog.ce-erosion-dialog')!;
    dlg2.querySelector('[data-backfill="rules"]')!.click();
    await pRules;
    expect(h.runCausalBackfill).toHaveBeenCalledWith({ rulesOnly: true });
    expect(toasts.some((x) => x.text.includes('1') && x.text.includes('0'))).toBe(true);

    // 3. Model backfill path: calls runCausalBackfill({ rulesOnly: false })
    const pModel = capturedOnBackfill!();
    const dlg3 = body.querySelector('dialog.ce-confirm-dialog.ce-erosion-dialog')!;
    const modelBtn = dlg3.querySelector('[data-backfill="model"]')!;
    expect(modelBtn.disabled).toBe(false);
    modelBtn.click();
    await pModel;
    expect(h.runCausalBackfill).toHaveBeenCalledWith({ rulesOnly: false });

    // 4. When batchCount === 0, model button is disabled
    const zeroPreview: CausalBackfillPreview = {
      policy: 'causal',
      deterministicHits: [],
      candidateHardCount: 0,
      matchedOccurrenceCount: 0,
      batchCount: 0,
      estimatedInputTokens: 0,
      batches: [],
    };
    const pZero = openCausalBackfillDialog(zeroPreview);
    const dlgZero = body.querySelector('dialog.ce-confirm-dialog.ce-erosion-dialog')!;
    expect(dlgZero.querySelector('[data-backfill="model"]')!.disabled).toBe(true);
    dlgZero.querySelector('[data-backfill="cancel"]')!.click();
    expect(await pZero).toBe('cancel');

    // 5. onSetAnchorOverride wires cleanly & shows short toast only when spoilers=true
    toasts.length = 0;
    await capturedOnOverride!('conflict-begins', 'lock_hard');
    expect(h.setAnchorOverride).toHaveBeenCalledWith('conflict-begins', 'lock_hard');
    expect(toasts.some((x) => x.text === t('erosion_ovSaved'))).toBe(true);
  });
});

// ===========================================================================
// 3. style.css v2.1.0 Section Contract (0 hex / 0 rgb / 0 color-scheme: dark,
//    light-theme title contrast, [popover] reset & 2147483640..2147483647 ladder)
// ===========================================================================

describe('v2.1.0 style.css Causal Erosion & Top Layer Contract', () => {
  const marker = '/* v2.1.0 Causal Erosion Visual Tokens';
  const startIdx = STYLE_CSS.indexOf(marker);
  const v210Section = startIdx >= 0 ? STYLE_CSS.slice(startIdx) : '';
  const cleanSection = v210Section.replace(/\/\*[\s\S]*?\*\//g, '');

  it('appends v2.1.0 section after M22 with ZERO #hex, ZERO rgb()/rgba(), and ZERO color-scheme: dark', () => {
    expect(startIdx).toBeGreaterThan(STYLE_CSS.indexOf('M22 Task Pre-Prompt'));
    expect(cleanSection.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).toEqual([]);
    expect(cleanSection.match(/\brgba?\s*\(/gi) ?? []).toEqual([]);
    expect(cleanSection).not.toMatch(/color-scheme\s*:\s*dark\b/i);
  });

  it('defines light-theme contrast overrides for eroded node titles and all erosion UI blocks + narrow-screen hub rules', () => {
    expect(cleanSection).toMatch(
      /\.cg-eroded-soft\s+\.cg-node-title[\s\S]*?\.cg-eroded-free\s+\.cg-node-title[\s\S]*?\.cg-eroded-sandbox\s+\.cg-node-title[\s\S]*?fill:\s*var\(--wl-text\)/,
    );
    for (const cls of [
      '.cg-eroded-soft',
      '.cg-eroded-free',
      '.cg-eroded-sandbox',
      '.cg-eroded-locked',
      '.cg-erosion-card',
      '.cg-erosion-head',
      '.cg-erosion-badge',
      '.cg-erosion-reasons',
      '.cg-erosion-cites',
      '.cg-erosion-cite',
      '.cg-erosion-actions',
      '.cg-erosion-btn',
      '.ci-anchor-erosion',
      '.ci-anchor-erosion-reason',
      '.wo-side-erosion',
      '.ch-anchor-policy',
      '.ch-anchor-seg',
      '.ch-anchor-btn',
      '.ce-erosion-dialog',
      '.ce-erosion-summary',
      '.ce-erosion-hits',
      '.ce-erosion-meta',
      '.ce-erosion-btns',
    ]) {
      expect(cleanSection, `missing CSS class ${cls}`).toContain(cls);
    }
    expect(cleanSection).toMatch(/@media\s*\(max-width:\s*390px\)/);
    expect(cleanSection).toMatch(/@media\s*\(max-width:\s*320px\)/);
  });

  it('includes [popover] box-model resets, ::backdrop suppression, and 2147483640..2147483647 fallback z-index ladder', () => {
    for (const sel of [
      '#canon-graph-panel[popover]',
      '#canon-inspector[popover]',
      '.ci-big-backdrop[popover]',
      '.canon-report[popover]',
      '.canon-modal-backdrop[popover]',
      '.canon-tip[popover]',
      '#canon-graph-panel[popover]::backdrop',
      '#canon-inspector[popover]::backdrop',
      '.ci-big-backdrop[popover]::backdrop',
      '.canon-report[popover]::backdrop',
      '.canon-modal-backdrop[popover]::backdrop',
      '.canon-tip[popover]::backdrop',
    ]) {
      expect(cleanSection, `missing popover selector ${sel}`).toContain(sel);
    }
    expect(cleanSection).toMatch(/\.canon-tip\[popover\]\s*\{[^}]*inset:\s*auto[^}]*margin:\s*0[^}]*overflow:\s*visible/);
    expect(cleanSection).toMatch(/#canon-graph-panel\s*\{\s*z-index:\s*2147483640;\s*\}/);
    expect(cleanSection).toMatch(/#canon-inspector\s*\{\s*z-index:\s*2147483641;\s*\}/);
    expect(cleanSection).toMatch(/\.ci-big-backdrop\s*\{\s*z-index:\s*2147483642;\s*\}/);
    expect(cleanSection).toMatch(/\.canon-report\s*\{\s*z-index:\s*2147483643;\s*\}/);
    expect(cleanSection).toMatch(/\.canon-modal-backdrop\s*\{\s*z-index:\s*2147483644;\s*\}/);
    expect(cleanSection).toMatch(/\.canon-tip\s*\{\s*z-index:\s*2147483647;\s*\}/);
  });
});
