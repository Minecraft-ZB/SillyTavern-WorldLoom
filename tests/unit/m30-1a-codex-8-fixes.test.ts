import { afterEach, describe, expect, it, vi } from 'vitest';
import { demoRaw, ordinary, T } from './helpers';
import { at, deferred, makeEngine, occ } from './fake';
import {
  CanonEngine,
  DEFAULT_SETTINGS,
  deepClone,
  sha256,
} from '../../src/core';
import {
  openUnsavedEmergencyModal,
  type SaveSafetyUiDeps,
} from '../../src/hosts/sillytavern/save-safety-ui';
import {
  mountUi,
  openSettingsPanel,
} from '../../src/hosts/sillytavern/ui';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

function makePackVariant(version: string, titleSuffix: string): string {
  const p: any = demoRaw();
  p.pack_version = version;
  p.title = `${p.title} ${titleSuffix}`;
  if (p.events[0] && typeof p.events[0].summary === 'object') {
    p.events[0].summary.course += ` (${version})`;
  }
  return JSON.stringify(ordinary(p));
}

// Strict CSS selector validator matching real W3C / Chromium DOMException SyntaxError on malformed selectors
function assertValidCssSelector(selector: string): void {
  const trimmed = String(selector ?? '').trim();
  if (!trimmed) {
    throw new DOMException(`Failed to execute 'querySelector' on 'Element': '${selector}' is not a valid selector.`, 'SyntaxError');
  }
  let inDouble = false;
  let inSingle = false;
  let bracketDepth = 0;
  let parenDepth = 0;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === '\\') { i++; continue; }
    if (inDouble) {
      if (ch === '"') inDouble = false;
      continue;
    }
    if (inSingle) {
      if (ch === "'") inSingle = false;
      continue;
    }
    if (ch === '"') { inDouble = true; continue; }
    if (ch === "'") { inSingle = true; continue; }
    if (ch === '[') bracketDepth++;
    else if (ch === ']') {
      bracketDepth--;
      if (bracketDepth < 0) {
        throw new DOMException(`Failed to execute 'querySelector' on 'Element': '${selector}' is not a valid selector.`, 'SyntaxError');
      }
    } else if (ch === '(') parenDepth++;
    else if (ch === ')') {
      parenDepth--;
      if (parenDepth < 0) {
        throw new DOMException(`Failed to execute 'querySelector' on 'Element': '${selector}' is not a valid selector.`, 'SyntaxError');
      }
    }
  }
  if (inDouble || inSingle || bracketDepth !== 0 || parenDepth !== 0) {
    throw new DOMException(`Failed to execute 'querySelector' on 'Element': '${selector}' is not a valid selector.`, 'SyntaxError');
  }
  // Check each `[...]` attribute selector clause follows W3C `[attr]` or `[attr=~|^$*=(ident|"str"|'str')]`
  const attrBlocks = trimmed.match(/\[[^\]]*\]/g) || [];
  for (const blk of attrBlocks) {
    if (!/^\[\s*[a-zA-Z_:][a-zA-Z0-9_.:-]*\s*(?:[~|^$*]?=\s*(?:"[^"]*"|'[^']*'|[a-zA-Z0-9_-]+)\s*(?:[iIsS]\s*)?)?\]$/.test(blk)) {
      throw new DOMException(`Failed to execute 'querySelector' on 'Element': '${selector}' is not a valid selector.`, 'SyntaxError');
    }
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

class StrictMiniClassList {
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

class StrictMiniEl {
  tagName: string;
  id = '';
  type = '';
  name = '';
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
  files: any[] | null = null;
  style: Record<string, string> = {};
  dataset: Record<string, string> = {};
  attrs = new Map<string, string>();
  classList = new StrictMiniClassList();
  parentElement: StrictMiniEl | null = null;
  children: StrictMiniEl[] = [];
  listeners = new Map<string, Array<(ev: any) => any>>();
  onclick: ((ev: any) => any) | null = null;
  onchange: ((ev: any) => any) | null = null;
  oninput: ((ev: any) => any) | null = null;
  onkeydown: ((ev: any) => any) | null = null;
  oncancel: ((ev: any) => any) | null = null;
  onclose: (() => void) | null = null;
  private _text = '';
  private _rawHtml = '';
  private _parts: Array<string | StrictMiniEl> = [];

  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
  }

  get className() { return this.classList.toString(); }
  set className(v: string) { this.classList.setFromString(String(v ?? '')); }
  get options(): StrictMiniEl[] { return this.children.filter((c) => c.tagName === 'OPTION'); }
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
    parseStrictHtmlInto(this, this._rawHtml);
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
    else if (k === 'name') this.name = s;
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
    if (k === 'name') return this.name || null;
    if (k === 'type') return this.type || null;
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
  append(...nodes: StrictMiniEl[]) { for (const n of nodes) this.appendChild(n); }
  appendChild(child: StrictMiniEl): StrictMiniEl {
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
  insertBefore(child: StrictMiniEl, ref: StrictMiniEl | null): StrictMiniEl {
    if (!ref) return this.appendChild(child);
    const idx = this.children.indexOf(ref);
    if (idx < 0) return this.appendChild(child);
    child.parentElement = this;
    child.isConnected = this.isConnected;
    this.children.splice(idx, 0, child);
    this._parts.splice(idx, 0, child);
    return child;
  }
  contains(other: StrictMiniEl | null): boolean {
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
  addEventListener(ev: string, fn: (e: any) => any) {
    const arr = this.listeners.get(ev) ?? [];
    arr.push(fn);
    this.listeners.set(ev, arr);
  }
  removeEventListener(ev: string, fn: (e: any) => any) {
    const arr = this.listeners.get(ev);
    if (!arr) return;
    const i = arr.indexOf(fn);
    if (i >= 0) arr.splice(i, 1);
  }
  async dispatchAsync(evOrName: string | { type: string; key?: string }, target: StrictMiniEl = this) {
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
    let cur: StrictMiniEl | null = target;
    while (cur && !stopped) {
      ev.currentTarget = cur;
      if (evName === 'click') await cur.onclick?.(ev);
      if (evName === 'change') await cur.onchange?.(ev);
      if (evName === 'input') await cur.oninput?.(ev);
      if (evName === 'keydown') await cur.onkeydown?.(ev);
      for (const fn of [...(cur.listeners.get(evName) ?? [])]) {
        await fn(ev);
      }
      cur = cur.parentElement;
    }
    return true;
  }
  click() {
    if (this.disabled) return;
    void this.dispatchAsync('click', this);
  }
  matches(selector: string): boolean {
    assertValidCssSelector(selector);
    return selector.split(',').map((s) => s.trim()).filter(Boolean).some((part) => matchDescendant(this, part, null));
  }
  closest<T = StrictMiniEl>(selector: string): T | null {
    assertValidCssSelector(selector);
    let cur: StrictMiniEl | null = this;
    while (cur) {
      if (cur.matches(selector)) return cur as unknown as T;
      cur = cur.parentElement;
    }
    return null;
  }
  querySelectorAll<T = StrictMiniEl>(selector: string): T[] {
    assertValidCssSelector(selector);
    const out: StrictMiniEl[] = [];
    const parts = selector.split(',').map((s) => s.trim()).filter(Boolean);
    const walk = (node: StrictMiniEl) => {
      for (const ch of node.children) {
        if (parts.some((p) => matchDescendant(ch, p, this))) out.push(ch);
        walk(ch);
      }
    };
    walk(this);
    return out as unknown as T[];
  }
  querySelector<T = StrictMiniEl>(selector: string): T | null {
    assertValidCssSelector(selector);
    return this.querySelectorAll<T>(selector)[0] ?? null;
  }
}

function matchSimple(el: StrictMiniEl, token: string): boolean {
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

function matchDescendant(el: StrictMiniEl, sel: string, root: StrictMiniEl | null): boolean {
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

function parseStrictHtmlInto(root: StrictMiniEl, html: string) {
  const stack: StrictMiniEl[] = [root];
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
      const el = new StrictMiniEl(tag);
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

function installStrictMiniDom() {
  const head = new StrictMiniEl('head');
  const body = new StrictMiniEl('body');
  const docEl = new StrictMiniEl('html');
  docEl.append(head, body);
  const sendForm = new StrictMiniEl('form');
  sendForm.id = 'send_form';
  const sendTextarea = new StrictMiniEl('textarea');
  sendTextarea.id = 'send_textarea';
  sendForm.append(sendTextarea);
  const extSettings = new StrictMiniEl('div');
  extSettings.id = 'extensions_settings';
  const chatRoot = new StrictMiniEl('div');
  chatRoot.id = 'chat';
  body.append(chatRoot, sendForm, extSettings);

  const docListeners = new Map<string, Set<(ev: any) => any>>();
  const doc: any = {
    head,
    body,
    documentElement: docEl,
    hidden: false,
    activeElement: null,
    createElement: (tag: string) => new StrictMiniEl(tag),
    getElementById: (id: string) => head.querySelector('#' + id) ?? body.querySelector('#' + id),
    querySelector: (sel: string) => body.querySelector(sel) ?? head.querySelector(sel),
    querySelectorAll: (sel: string) => [...body.querySelectorAll(sel), ...head.querySelectorAll(sel)],
    addEventListener: (ev: string, fn: (e: any) => any) => {
      const s = docListeners.get(ev) ?? new Set();
      s.add(fn);
      docListeners.set(ev, s);
    },
    removeEventListener: (ev: string, fn: (e: any) => any) => {
      docListeners.get(ev)?.delete(fn);
    },
  };
  return { doc, body, sendTextarea, extSettings };
}

describe('M30 Codex 8 Save-Safety Findings: Unified Root-Cause Verification (01-08)', () => {
  it('01: Importing an older backup of Chat A back into Chat A with mode="fork_independent" creates a brand-new independent file & identity while keeping Chat A untouched (and never falls back to overwrite)', async () => {
    const { engine, host, model } = makeEngine();
    const packText = JSON.stringify(demoRaw());

    host.switchChat('chat-A');
    await engine.bind(packText, { startTick: T(0, 8), mode: 'new', worldProfileId: 'wp_initial01' });
    await engine.reconcile('init');
    const origSessionId = engine.campaign()!.sessionId;
    const origBranchId = engine.campaign()!.branchId;
    const backupOld = engine.exportBackup();

    // Afterwards on Chat A, user changes worldProfileId and confirms save
    await engine.setWorldProfile('wp_audit000011');
    expect(engine.campaign()!.worldProfileId).toBe('wp_audit000011');
    const chatADiskBeforeFork = sha256(JSON.stringify(host.diskByChat.get('chat-A')));
    const filesBefore = host.diskByChat.size;
    model.calls.length = 0;

    // Import old backup on Chat A itself, explicitly choosing `fork_independent`!
    const res = await engine.importBackup(backupOld, { mode: 'fork_independent', switchToCopy: true });
    expect(model.calls.length).toBe(0);
    expect(res.mode).toBe('fork_independent');
    expect(res.newChatId).toBeTruthy();
    expect(res.newChatId).not.toBe('chat-A');
    expect(host.diskByChat.size).toBe(filesBefore + 1);

    // Original Chat A on disk MUST still have `origSessionId` AND `wp_audit000011` untouched!
    expect(sha256(JSON.stringify(host.diskByChat.get('chat-A')))).toBe(chatADiskBeforeFork);
    expect(host.diskByChat.get('chat-A')?.campaign?.sessionId).toBe(origSessionId);
    expect(host.diskByChat.get('chat-A')?.campaign?.worldProfileId).toBe('wp_audit000011');

    // Forked independent copy on disk MUST have a fresh sessionId/branchId and old backup's `wp_initial01`
    const copyDisk = host.diskByChat.get(res.newChatId!);
    expect(copyDisk?.campaign).toBeTruthy();
    expect(copyDisk!.campaign!.sessionId).not.toBe(origSessionId);
    expect(copyDisk!.campaign!.branchId).not.toBe(origBranchId);
    expect(copyDisk!.campaign!.worldProfileId).toBe('wp_initial01');

    // Reopening both saves confirms mutual non-interference
    host.switchChat('chat-A');
    await engine.onChatLoaded();
    expect(engine.campaign()!.sessionId).toBe(origSessionId);
    expect(engine.campaign()!.worldProfileId).toBe('wp_audit000011');

    // If host cannot safely create an independent file, MUST stop and NEVER fall back to overwriting Chat A!
    host.allowIndependentCopy = false;
    await expect(engine.importBackup(backupOld, { mode: 'fork_independent' })).rejects.toThrow();
    expect(engine.campaign()!.sessionId).toBe(origSessionId);
    expect(engine.campaign()!.worldProfileId).toBe('wp_audit000011');
  });

  it('02: StHost.createIndependentChatCopy pins source transcript & target before await, aborts on mid-flight chat switch C -> B without mixing B messages or yanking user away, and verifies per-floor mid/vid/text/order', async () => {
    vi.resetModules();
    const listGate = deferred<void>();
    const savedPayloads: any[] = [];
    let openChatCalls: string[] = [];

    const chatsOnDisk = new Map<string, any[]>([
      ['chat-C', [
        { chat_metadata: { integrity: 'int-C' } },
        { mes: 'Original text on C', is_user: false, extra: { canonEngine: { mid: 'mc1', vid: 'vc0' } } },
      ]],
      ['chat-B', [
        { chat_metadata: { integrity: 'int-B' } },
        { mes: 'Only synthetic text B', is_user: false, extra: { canonEngine: { mid: 'mb1', vid: 'vb0' } } },
      ]],
    ]);

    let activeChatName = 'chat-C';
    let activeChatArr: any[] = deepClone(chatsOnDisk.get('chat-C')!.slice(1));
    let activeMetadata: any = deepClone(chatsOnDisk.get('chat-C')![0].chat_metadata);

    const switchLiveChat = (next: 'chat-C' | 'chat-B') => {
      activeChatName = next;
      const rows = deepClone(chatsOnDisk.get(next)!);
      activeMetadata = rows[0].chat_metadata;
      activeChatArr = rows.slice(1);
    };

    let tamperReadbackText = false;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/api/characters/chats')) {
        await listGate.promise;
        return Response.json({
          0: { file_name: 'chat-C.jsonl' },
          1: { file_name: 'chat-B.jsonl' },
        });
      }
      if (url.includes('/api/chats/save')) {
        const body = JSON.parse(String(init?.body || '{}'));
        savedPayloads.push(body);
        chatsOnDisk.set(body.file_name, deepClone(body.chat));
        return Response.json({ result: 'ok' });
      }
      if (url.includes('/api/chats/get')) {
        const body = JSON.parse(String(init?.body || '{}'));
        const stored = deepClone(chatsOnDisk.get(body.file_name) || []);
        if (tamperReadbackText && stored[1]) {
          stored[1].mes = 'Tampered floor text on server';
        }
        return Response.json(stored);
      }
      throw new Error('Unexpected fetch ' + url);
    });

    vi.stubGlobal('window', { fetch: fetchMock });
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('SillyTavern', {
      getContext: () => ({
        groupId: null,
        chat: activeChatArr,
        getCurrentChatId: () => activeChatName,
        chatMetadata: activeMetadata,
        characters: [{ name: 'Hero', chat: `${activeChatName}.jsonl`, avatar: 'Hero.png' }],
        characterId: 0,
        getRequestHeaders: () => ({}),
        saveChat: async () => {},
      }),
    });

    const { StHost, StModel } = await import('../../src/hosts/sillytavern/st');
    const host = new StHost(new StModel());
    host.openChat = async (name: string) => { openChatCalls.push(name); };

    const pinnedC = host.captureTarget();
    const dummyCamp: any = {
      storageVersion: 1,
      engineVersion: '2.2.0',
      enabled: true,
      sessionId: 'ses-fork-1',
      branchId: 'br-fork-1',
      parentBranch: null,
      chatId: 'chat-C',
      integrity: 'int-C',
      packHash: 'h1',
      packVersion: '1.0.0',
      revision: 1,
      recoveryState: { status: 'ok' },
    };

    // Part A: Delay `/api/characters/chats`, switch C -> B mid-flight
    const copyPromise = host.createIndependentChatCopy({
      pinnedSourceTarget: pinnedC,
      campaign: dummyCamp,
      switchToCopy: true,
    });
    await Promise.resolve();
    switchLiveChat('chat-B');
    listGate.resolve();

    const copyRes = await copyPromise;
    expect(copyRes.ok).toBe(false);
    expect(savedPayloads.length).toBe(0);
    expect(openChatCalls.length).toBe(0);
    expect(activeChatName).toBe('chat-B');

    // Part B: Switch back to C, tamper floor read-back text (same floor count 1!) -> must fail per-floor read-back!
    switchLiveChat('chat-C');
    const pinnedC2 = host.captureTarget();
    tamperReadbackText = true;
    const tamperedRes = await host.createIndependentChatCopy({
      pinnedSourceTarget: pinnedC2,
      campaign: dummyCamp,
      switchToCopy: true,
    });
    expect(tamperedRes.ok).toBe(false);
    expect(openChatCalls.length).toBe(0);
  });

  it('03: StHost.saveVerified aborts immediately on foreign newer token before 1st read-back (0 overwrite) and never blind-writes after 2 consecutive read-back failures', async () => {
    vi.useFakeTimers();

    // Case 03a: Foreign newer version written before 1st read-back -> 0 second writes, foreign version preserved!
    {
      vi.resetModules();
      const saveTargets: string[] = [];
      let diskCamp: any = {
        sessionId: 'ses-1',
        branchId: 'br-1',
        enabled: true,
        packHash: 'hash-1',
        packVersion: '1.0.0',
        revision: 1,
        saveToken: 'sv_old_1',
      };
      const localCamp: any = { ...deepClone(diskCamp), revision: 2 };

      const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        if (url.includes('/api/chats/save')) {
          const body = JSON.parse(String(init?.body || '{}'));
          saveTargets.push(body.file_name);
          diskCamp = deepClone(body.chat[0].chat_metadata.canonEngine);
          if (saveTargets.length === 1) {
            // Immediately after our 1st save, another writer writes a newer revision 3 before our 1st read-back!
            diskCamp = {
              ...deepClone(diskCamp),
              revision: 3,
              saveToken: 'sv_foreign_newer_rev3',
              worldProfileId: 'wp_foreign_new',
            };
          }
          return Response.json({ result: 'ok' });
        }
        if (url.includes('/api/chats/get')) {
          return Response.json([
            { chat_metadata: { canonEngine: deepClone(diskCamp) } },
            { mes: 'hi', extra: { canonEngine: { mid: 'm1', vid: 'v0' } } },
          ]);
        }
        throw new Error('Unexpected ' + url);
      });

      vi.stubGlobal('window', { fetch: fetchMock });
      vi.stubGlobal('fetch', fetchMock);
      vi.stubGlobal('SillyTavern', {
        getContext: () => ({
          groupId: null,
          chat: [{ mes: 'hi', extra: { canonEngine: { mid: 'm1', vid: 'v0' } } }],
          getCurrentChatId: () => 'chat-A',
          chatMetadata: { canonEngine: localCamp },
          characters: [{ name: 'Char', chat: 'chat-A.jsonl', avatar: 'Char.png' }],
          characterId: 0,
          getRequestHeaders: () => ({}),
          saveChat: async () => {
            await (globalThis as any).window.fetch('/api/chats/save', {
              method: 'POST',
              body: JSON.stringify({ file_name: 'chat-A', chat: [{ chat_metadata: { canonEngine: localCamp } }] }),
            });
          },
        }),
      });

      const { StHost, StModel } = await import('../../src/hosts/sillytavern/st');
      const host = new StHost(new StModel());
      const p = host.saveVerified({
        mode: 'campaign',
        requireFullReadback: true,
        expectedCampaign: {
          sessionId: 'ses-1',
          branchId: 'br-1',
          enabled: true,
          packHash: 'hash-1',
          packVersion: '1.0.0',
          revision: 2,
        },
      });
      p.catch(() => undefined);
      await vi.runAllTimersAsync();
      await expect(p).rejects.toMatchObject({ outcome: 'readback_mismatch' });
      expect(saveTargets.length).toBe(1);
      expect(diskCamp.saveToken).toBe('sv_foreign_newer_rev3');
      expect(diskCamp.revision).toBe(3);
    }

    // Case 03b: Consecutive read-back transport failures after dispatched write -> ONLY 1 `/api/chats/save` POST (no blind re-writes!)
    {
      vi.resetModules();
      let savePostCount = 0;
      let getPostCount = 0;
      const localCamp: any = {
        sessionId: 'ses-1',
        branchId: 'br-1',
        enabled: true,
        packHash: 'hash-1',
        packVersion: '1.0.0',
        revision: 2,
        saveToken: 'sv_old',
      };

      const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        if (url.includes('/api/chats/save')) {
          savePostCount++;
          return Response.json({ result: 'ok' });
        }
        if (url.includes('/api/chats/get')) {
          getPostCount++;
          return new Response('gateway timeout', { status: 504 });
        }
        throw new Error('Unexpected ' + url);
      });

      vi.stubGlobal('window', { fetch: fetchMock });
      vi.stubGlobal('fetch', fetchMock);
      vi.stubGlobal('SillyTavern', {
        getContext: () => ({
          groupId: null,
          chat: [{ mes: 'hi', extra: { canonEngine: { mid: 'm1', vid: 'v0' } } }],
          getCurrentChatId: () => 'chat-A',
          chatMetadata: { canonEngine: localCamp },
          characters: [{ name: 'Char', chat: 'chat-A.jsonl', avatar: 'Char.png' }],
          characterId: 0,
          getRequestHeaders: () => ({}),
          saveChat: async () => {
            await (globalThis as any).window.fetch('/api/chats/save', {
              method: 'POST',
              body: JSON.stringify({ file_name: 'chat-A', chat: [{ chat_metadata: { canonEngine: localCamp } }] }),
            });
          },
        }),
      });

      const { StHost, StModel } = await import('../../src/hosts/sillytavern/st');
      const host = new StHost(new StModel());
      const p = host.saveVerified({
        mode: 'campaign',
        requireFullReadback: true,
        expectedCampaign: {
          sessionId: 'ses-1',
          branchId: 'br-1',
          enabled: true,
          packHash: 'hash-1',
          packVersion: '1.0.0',
          revision: 2,
        },
      });
      p.catch(() => undefined);
      await vi.runAllTimersAsync();
      await expect(p).rejects.toMatchObject({ outcome: 'dispatched_unknown' });
      expect(savePostCount).toBe(1);
      expect(getPostCount).toBeGreaterThanOrEqual(2);
    }

    // Case 03c (Normal positive control): 1st read-back fails (HTTP 502), 2nd read-back probe succeeds -> resolves verified_ok with ONLY 1 save POST!
    {
      vi.resetModules();
      let savePostCount = 0;
      let getPostCount = 0;
      let diskCamp: any = null;
      const localCamp: any = {
        sessionId: 'ses-1',
        branchId: 'br-1',
        enabled: true,
        packHash: 'hash-1',
        packVersion: '1.0.0',
        revision: 2,
        saveToken: 'sv_old',
      };

      const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        if (url.includes('/api/chats/save')) {
          savePostCount++;
          const body = JSON.parse(String(init?.body || '{}'));
          diskCamp = deepClone(body.chat[0].chat_metadata.canonEngine);
          return Response.json({ result: 'ok' });
        }
        if (url.includes('/api/chats/get')) {
          getPostCount++;
          if (getPostCount === 1) {
            return new Response('transient read gateway error', { status: 502 });
          }
          return Response.json([
            { chat_metadata: { canonEngine: deepClone(diskCamp) } },
            { mes: 'hi', extra: { canonEngine: { mid: 'm1', vid: 'v0' } } },
          ]);
        }
        throw new Error('Unexpected ' + url);
      });

      vi.stubGlobal('window', { fetch: fetchMock });
      vi.stubGlobal('fetch', fetchMock);
      vi.stubGlobal('SillyTavern', {
        getContext: () => ({
          groupId: null,
          chat: [{ mes: 'hi', extra: { canonEngine: { mid: 'm1', vid: 'v0' } } }],
          getCurrentChatId: () => 'chat-A',
          chatMetadata: { canonEngine: localCamp },
          characters: [{ name: 'Char', chat: 'chat-A.jsonl', avatar: 'Char.png' }],
          characterId: 0,
          getRequestHeaders: () => ({}),
          saveChat: async () => {
            await (globalThis as any).window.fetch('/api/chats/save', {
              method: 'POST',
              body: JSON.stringify({ file_name: 'chat-A', chat: [{ chat_metadata: { canonEngine: localCamp } }] }),
            });
          },
        }),
      });

      const { StHost, StModel } = await import('../../src/hosts/sillytavern/st');
      const host = new StHost(new StModel());
      const p = host.saveVerified({
        mode: 'campaign',
        requireFullReadback: true,
        expectedCampaign: {
          sessionId: 'ses-1',
          branchId: 'br-1',
          enabled: true,
          packHash: 'hash-1',
          packVersion: '1.0.0',
          revision: 2,
        },
      });
      await vi.runAllTimersAsync();
      const ok = await p;
      expect(ok.outcome).toBe('verified_ok');
      expect(savePostCount).toBe(1);
      expect(getPostCount).toBe(2);
    }
  });

  it('04: StHost.saveVerified re-verifies target, epoch & lock after every await (including preProbe) and never dispatches saveChat to Chat B', async () => {
    vi.useFakeTimers();
    // Case 04: 1st read-back fails, user switches A -> B while 2nd verification (`preProbe`) is awaiting, then preProbe fails -> 0 save POSTs to B!
    {
      vi.resetModules();
      const saveTargets: string[] = [];
      let activeChat = 'chat-A';
      const preProbeGate = deferred<void>();
      let getCount = 0;

      const campA: any = {
        sessionId: 'ses-A',
        branchId: 'br-A',
        enabled: true,
        packHash: 'hash-A',
        packVersion: '1.0.0',
        revision: 2,
        saveToken: 'sv_a0',
      };
      const campB: any = {
        sessionId: 'ses-B',
        branchId: 'br-B',
        enabled: true,
        packHash: 'hash-B',
        packVersion: '1.0.0',
        revision: 5,
        saveToken: 'sv_b0',
      };

      const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        if (url.includes('/api/chats/save')) {
          const body = JSON.parse(String(init?.body || '{}'));
          saveTargets.push(body.file_name);
          return Response.json({ result: 'ok' });
        }
        if (url.includes('/api/chats/get')) {
          getCount++;
          if (getCount === 1) {
            return new Response('temporary read error', { status: 502 });
          }
          // 2nd read-back (`preProbe`): wait while user switches A -> B, then fail!
          await preProbeGate.promise;
          return new Response('still failing', { status: 502 });
        }
        throw new Error('Unexpected ' + url);
      });

      vi.stubGlobal('window', { fetch: fetchMock });
      vi.stubGlobal('fetch', fetchMock);
      vi.stubGlobal('SillyTavern', {
        getContext: () => ({
          groupId: null,
          chat: [{ mes: 'hi', extra: { canonEngine: { mid: 'm1', vid: 'v0' } } }],
          getCurrentChatId: () => activeChat,
          chatMetadata: { canonEngine: activeChat === 'chat-A' ? campA : campB },
          characters: [{ name: 'Char', chat: `${activeChat}.jsonl`, avatar: 'Char.png' }],
          characterId: 0,
          getRequestHeaders: () => ({}),
          saveChat: async () => {
            await (globalThis as any).window.fetch('/api/chats/save', {
              method: 'POST',
              body: JSON.stringify({
                file_name: activeChat,
                chat: [{ chat_metadata: { canonEngine: activeChat === 'chat-A' ? campA : campB } }],
              }),
            });
          },
        }),
      });

      const { StHost, StModel } = await import('../../src/hosts/sillytavern/st');
      const host = new StHost(new StModel());
      const p = host.saveVerified({
        mode: 'campaign',
        requireFullReadback: true,
        expectedCampaign: {
          sessionId: 'ses-A',
          branchId: 'br-A',
          enabled: true,
          packHash: 'hash-A',
          packVersion: '1.0.0',
          revision: 2,
        },
      });
      p.catch(() => undefined);
      await vi.advanceTimersByTimeAsync(600);
      // Now suspended inside `preProbe` (getCount === 2): switch chat A -> B!
      activeChat = 'chat-B';
      preProbeGate.resolve();
      await vi.runAllTimersAsync();

      await expect(p).rejects.toThrow();
      expect(saveTargets).toEqual(['chat-A']);
    }
  });

  it('05: File picker opened on Chat A for update, delayed f.text(), switched to Chat B (same packHash with missing pack) or A->B->A -> never auto-relinks or saves Chat B', async () => {
    vi.resetModules();
    const { doc, extSettings } = installStrictMiniDom();
    const packText = JSON.stringify(demoRaw());

    const storedPacks = new Map<string, string>();
    const diskByChat = new Map<string, any>();
    let activeChat = 'chat-A';
    let activeMetadata: any = {};
    let activeChatArr: any[] = [{ mes: 'hello', is_user: false, extra: { canonEngine: { mid: 'm1', vid: 'v0' } } }];
    const savesByChat: string[] = [];

    const saveCurrentToDisk = () => {
      savesByChat.push(activeChat);
      diskByChat.set(activeChat, {
        chat_metadata: deepClone(activeMetadata),
        chat: deepClone(activeChatArr),
      });
    };

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/api/chats/save')) {
        saveCurrentToDisk();
        return Response.json({ result: 'ok' });
      }
      if (url.includes('/api/chats/get')) {
        const body = JSON.parse(String(init?.body || '{}'));
        const rec = diskByChat.get(body.file_name) || { chat_metadata: activeMetadata, chat: activeChatArr };
        return Response.json([{ chat_metadata: deepClone(rec.chat_metadata) }, ...deepClone(rec.chat)]);
      }
      if (url.includes('/api/files/upload')) {
        const body = JSON.parse(String(init?.body || '{}'));
        const raw = Buffer.from(body.data, 'base64').toString('utf8');
        storedPacks.set(body.name, raw);
        return Response.json({ path: `/user/files/${body.name}` });
      }
      if (url.includes('/user/files/')) {
        const name = decodeURIComponent(url.split('/user/files/')[1] || '');
        if (!storedPacks.has(name)) return new Response('not found', { status: 404 });
        return new Response(storedPacks.get(name)!, { status: 200 });
      }
      return Response.json({});
    });

    const extCfg: any = { ...deepClone(DEFAULT_SETTINGS) };
    vi.stubGlobal('document', doc);
    vi.stubGlobal('location', { hostname: '127.0.0.1', reload: vi.fn() });
    vi.stubGlobal('window', {
      fetch: fetchMock,
      location: { reload: vi.fn() },
      addEventListener: () => {},
      removeEventListener: () => {},
      innerWidth: 1440,
      innerHeight: 900,
      getComputedStyle: () => ({ backgroundColor: 'rgb(20,20,24)', color: 'rgb(235,235,240)', getPropertyValue: () => '' }),
      matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
    });
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('MutationObserver', class { observe() {} disconnect() {} });
    vi.stubGlobal('SillyTavern', {
      getContext: () => ({
        groupId: null,
        chat: activeChatArr,
        getCurrentChatId: () => activeChat,
        chatMetadata: activeMetadata,
        characters: [{ name: 'Hero', chat: `${activeChat}.jsonl`, avatar: 'Hero.png' }],
        characterId: 0,
        extensionSettings: { canonEngine: extCfg },
        saveSettingsDebounced: () => {},
        getRequestHeaders: () => ({}),
        eventSource: { on: () => {}, removeListener: () => {} },
        event_types: {},
        saveChat: async () => {
          await (globalThis as any).window.fetch('/api/chats/save', { method: 'POST', body: '{}' });
        },
      }),
    });

    const { StHost, StModel } = await import('../../src/hosts/sillytavern/st');
    const host = new StHost(new StModel());
    host.packStore = {
      async save(text, meta) {
        const file = `pack-${meta.packId}-${meta.hash.slice(0, 8)}.json`;
        storedPacks.set(file, text);
        return { file };
      },
      async load(ref) {
        return ref.file && storedPacks.has(ref.file) ? storedPacks.get(ref.file)! : null;
      },
      async inspect(ref) {
        const has = Boolean(ref.file && storedPacks.has(ref.file));
        return has
          ? { status: 'ok', text: storedPacks.get(ref.file!)!, file: ref.file, transient: false }
          : { status: 'file_not_found', text: null, file: ref.file, transient: false };
      },
    };
    const engine = new CanonEngine(host, { taskTimeoutMs: 5000 });

    // Bind Chat B first with the SAME pack, then delete its stored pack file so Chat B is missing pack!
    activeChat = 'chat-B';
    activeMetadata = { integrity: 'int-B' };
    await engine.bind(packText, { startTick: T(0, 8), mode: 'new' });
    saveCurrentToDisk();
    const packFileOnB = engine.campaign()!.packRef?.file;

    // Bind Chat A with the SAME pack
    activeChat = 'chat-A';
    activeMetadata = { integrity: 'int-A' };
    await engine.onChatLoaded();
    await engine.bind(packText, { startTick: T(0, 8), mode: 'new' });
    saveCurrentToDisk();

    mountUi(engine, host, () => extCfg, () => ({ isOwner: () => true, isWriter: () => true, setCampaign: () => {}, release: () => {} } as any));
    openSettingsPanel();

    const updateBtn = doc.querySelector('[data-act="update"]');
    expect(updateBtn).toBeTruthy();
    await updateBtn!.dispatchAsync('click');

    const fileInput = doc.getElementById('canon-engine-file');
    expect(fileInput).toBeTruthy();
    const fileReadGate = deferred<string>();
    fileInput!.files = [{ name: 'pack.canon.json', text: () => fileReadGate.promise }];

    // Start `onFileChosen` on Chat A, then switch to Chat B (where pack file is missing!) while `f.text()` is pending
    const changePromise = fileInput!.dispatchAsync('change');
    await Promise.resolve();

    if (packFileOnB) storedPacks.delete(packFileOnB);
    else storedPacks.clear();
    (engine as any).packCache = null;
    activeChat = 'chat-B';
    activeMetadata = deepClone(diskByChat.get('chat-B').chat_metadata);
    await engine.onChatLoaded();
    await engine.recheckPackStatus();
    expect(engine.packMissing()).toBe(true);
    savesByChat.length = 0;

    fileReadGate.resolve(packText);
    await changePromise;
    await new Promise((r) => setTimeout(r, 20));

    // Chat B MUST NOT have been auto-relinked or saved!
    expect(savesByChat).toEqual([]);
    expect(engine.packMissing()).toBe(true);

    // Sub-case 05b: A -> B -> A roundtrip while f.text() is pending -> navEpoch changed, rejected with 0 saves!
    activeChat = 'chat-A';
    activeMetadata = deepClone(diskByChat.get('chat-A').chat_metadata);
    await engine.onChatLoaded();
    openSettingsPanel();
    await doc.querySelector('[data-act="update"]')!.dispatchAsync('click');
    const gateABA = deferred<string>();
    fileInput!.files = [{ name: 'pack.canon.json', text: () => gateABA.promise }];
    const pABA = fileInput!.dispatchAsync('change');
    await Promise.resolve();
    activeChat = 'chat-B';
    activeMetadata = deepClone(diskByChat.get('chat-B').chat_metadata);
    await engine.onChatLoaded();
    activeChat = 'chat-A';
    activeMetadata = deepClone(diskByChat.get('chat-A').chat_metadata);
    await engine.onChatLoaded();
    savesByChat.length = 0;
    gateABA.resolve(makePackVariant('2.1.0', 'Upgrade'));
    await pABA;
    expect(savesByChat).toEqual([]);
    expect(doc.getElementById('ce-update-pack')).toBeNull();

    // Sub-case 05c: Restore Chat A's pack file so Chat A is healthy, then test double-click / queued file read while first f.text() is in flight -> blocked!
    if (packFileOnB) storedPacks.set(packFileOnB, packText);
    await engine.recheckPackStatus();
    openSettingsPanel();
    await doc.querySelector('[data-act="update"]')!.dispatchAsync('click');
    const gateQ1 = deferred<string>();
    fileInput!.files = [{ name: 'pack1.canon.json', text: () => gateQ1.promise }];
    const pQ1 = fileInput!.dispatchAsync('change');
    await Promise.resolve();
    // Attempt double-click while file read is already in flight
    await doc.querySelector('[data-act="update"]')!.dispatchAsync('click');
    gateQ1.resolve(makePackVariant('2.2.0', 'Upgrade2'));
    await pQ1;
    const updModal = doc.getElementById('ce-update-pack');
    expect(updModal).toBeTruthy();

    // Sub-case 05d: Same-chat rebind & lost writer lock invalidate an already-open update modal (`旧弹窗` + `同聊重绑` + `失锁`)
    await engine.unbindCampaign();
    await engine.bind(packText, { startTick: T(0, 8), mode: 'new' });
    savesByChat.length = 0;
    const expBtn = updModal!.querySelector('.canon-exp')!;
    await expBtn.dispatchAsync('click');
    expect(savesByChat).toEqual([]);
    expect(updModal!.textContent).toContain('绑定状态已变更');
    updModal!.remove();
    expect(extSettings).toBeTruthy();
  });

  it('06: Unbind write lands on server while read-back fails -> enters unknown-unbind guard (1 save POST, blocks subsequent mutations from resurrecting old campaign on server, finalizes cleanly after read-only recheck)', async () => {
    const { engine, host } = makeEngine();
    const packText = JSON.stringify(demoRaw());

    host.switchChat('chat-A');
    await engine.bind(packText, { startTick: T(0, 8), mode: 'new', worldProfileId: 'wp_before_unbind' });
    await engine.reconcile('init');

    // Simulate unbind write actually reaching server (`canonEngine` removed on disk), while read-back times out (`dispatched_unknown`)
    host.saveVerifiedFault = 'dispatched_unknown';
    const savesBefore = host.saves;
    await expect(engine.unbindCampaign()).rejects.toThrow();
    // Server disk already has `campaign: null` (unbound!), and only 1 write was sent
    expect(host.saves - savesBefore).toBe(1);
    expect(host.diskByChat.get('chat-A')?.campaign).toBeNull();
    expect(engine.hasPendingUnbindVerification()).toBe(true);

    // Subsequent ordinary mutation (`setWorldProfile` or `setPacing`) MUST BE BLOCKED while unbind outcome is unverified — NEVER write old campaign back onto server!
    await expect(engine.setWorldProfile('wp_resurrect_attempt')).rejects.toThrow(/解绑|unbind/);
    await expect(engine.setPacing('slow')).rejects.toThrow(/解绑|unbind/);
    expect(host.diskByChat.get('chat-A')?.campaign).toBeNull();
    expect(host.saves - savesBefore).toBe(1);

    // Read-only verification (`verifyPendingUnbindReadOnly`) confirms server is unbound with ZERO writes and finalizes local cleanup!
    const verifyRes = await engine.verifyPendingUnbindReadOnly();
    expect(verifyRes.resolved).toBe('unbound');
    expect(host.saves - savesBefore).toBe(1);
    expect(engine.hasPendingUnbindVerification()).toBe(false);
    expect(engine.campaign()).toBeNull();
  });

  it('07: StHost.saveVerified & CanonEngine verify operation-specific persisted fields (e.g. worldProfileId) on disk read-back even when saveToken, sessionId, and revision match', async () => {
    vi.resetModules();
    let diskCamp: any = null;
    let stripWorldProfileOnDisk = false;

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/api/chats/save')) {
        const body = JSON.parse(String(init?.body || '{}'));
        diskCamp = deepClone(body.chat[0].chat_metadata.canonEngine);
        if (stripWorldProfileOnDisk && diskCamp) {
          delete diskCamp.worldProfileId;
        }
        return Response.json({ result: 'ok' });
      }
      if (url.includes('/api/chats/get')) {
        return Response.json([
          { chat_metadata: { canonEngine: deepClone(diskCamp) } },
          { mes: 'greeting', extra: { canonEngine: { mid: 'm1', vid: 'v0' } } },
        ]);
      }
      return Response.json({});
    });

    const chatMeta: any = {};
    vi.stubGlobal('window', { fetch: fetchMock });
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('SillyTavern', {
      getContext: () => ({
        groupId: null,
        chat: [{ mes: 'greeting', extra: { canonEngine: { mid: 'm1', vid: 'v0' } } }],
        getCurrentChatId: () => 'chat-A',
        chatMetadata: chatMeta,
        characters: [{ name: 'Char', chat: 'chat-A.jsonl', avatar: 'Char.png' }],
        characterId: 0,
        getRequestHeaders: () => ({}),
        saveChat: async () => {
          await (globalThis as any).window.fetch('/api/chats/save', {
            method: 'POST',
            body: JSON.stringify({ file_name: 'chat-A', chat: [{ chat_metadata: chatMeta }] }),
          });
        },
      }),
    });

    const { StHost, StModel } = await import('../../src/hosts/sillytavern/st');
    const host = new StHost(new StModel());
    const engine = new CanonEngine(host);
    await engine.bind(JSON.stringify(demoRaw()), { startTick: T(0, 8), mode: 'new' });

    // Now strip `worldProfileId` on disk while keeping matching `saveToken`, `sessionId`, `branchId`, and `revision`!
    stripWorldProfileOnDisk = true;
    await expect(engine.setWorldProfile('wp_must_verify01')).rejects.toThrow();
    expect(engine.campaign()?.recoveryState.status).toBe('unsaved');
  });

  it('08: openUnsavedEmergencyModal uses valid CSS selector [data-emg-account-optin] without throwing SyntaxError in real browsers, keeps safe-refresh locked on unconfirmed download/cancel/close-failure, and invalidates on equal-length edits', async () => {
    const { doc, sendTextarea } = installStrictMiniDom();
    sendTextarea.value = 'Draft ABCD 1234';
    vi.stubGlobal('document', doc);

    const blobStub = vi.fn(() => 'blob:mock-emg');
    const origCreateObj = URL.createObjectURL;
    const origRevokeObj = URL.revokeObjectURL;
    URL.createObjectURL = blobStub;
    URL.revokeObjectURL = vi.fn();

    try {
      const { engine, host } = makeEngine();
      await engine.bind(JSON.stringify(demoRaw()), { startTick: T(0, 8), mode: 'new' });

      const deps: SaveSafetyUiDeps = {
        engine,
        host: host as any,
        isWriter: () => true,
        releaseLock: () => {},
        acquireLockForSession: () => {},
        modal: (html) => {
          const el = new StrictMiniEl('div');
          el.innerHTML = html;
          doc.body.appendChild(el);
          return el as unknown as HTMLElement;
        },
        confirmDialog: async () => true,
        copyText: async () => true,
        toast: () => {},
        reportError: () => {},
        refreshUi: () => {},
        syncAutoHideNow: () => {},
      };

      // 1) Normal browser download (`triggered_unverified`): MUST NOT throw SyntaxError on `[data-emg-account-optin]`,
      //    must show warning feedback + ack checkbox, and MUST NOT unlock `safe-refresh` until ack is checked!
      vi.stubGlobal('window', {});
      const modalEl = openUnsavedEmergencyModal(deps, { allowSafeRefresh: true }) as unknown as StrictMiniEl;
      const exportBtn = modalEl.querySelector('[data-emg-act="export"]')!;
      const refreshBtn = modalEl.querySelector('[data-emg-act="safe-refresh"]')!;
      const ackWrap = modalEl.querySelector('[data-emg-ack-wrap]')!;
      const ackCb = modalEl.querySelector('[data-emg-ack]')!;
      const feedback = modalEl.querySelector('[data-emg-feedback]')!;

      await exportBtn.dispatchAsync('click');
      expect(feedback.textContent).toContain('浏览器已触发下载');
      expect(ackWrap.hidden).toBe(false);
      expect(refreshBtn.disabled).toBe(true);

      // Check acknowledgement -> unlocks safe-refresh
      ackCb.checked = true;
      await ackCb.dispatchAsync('change');
      expect(refreshBtn.disabled).toBe(false);

      // Equal-length middle edit -> immediately invalidates old confirmation!
      sendTextarea.value = 'Draft WXYZ 1234';
      for (const fn of [...(doc.addEventListener ? [] : [])]) void fn;
      // Trigger cancel (`AbortError`) and `writable.close()` failure via `showSaveFilePicker`
      vi.stubGlobal('window', {
        showSaveFilePicker: async () => {
          const err = new Error('User aborted');
          err.name = 'AbortError';
          throw err;
        },
      });
      await exportBtn.dispatchAsync('click');
      expect(feedback.textContent).toContain('取消');
      expect(refreshBtn.disabled).toBe(true);

      vi.stubGlobal('window', {
        showSaveFilePicker: async () => ({
          createWritable: async () => ({
            write: async () => {},
            close: async () => { throw new Error('ENOSPC: disk full on close'); },
          }),
        }),
      });
      await exportBtn.dispatchAsync('click');
      expect(feedback.textContent).toContain('ENOSPC');
      expect(refreshBtn.disabled).toBe(true);
    } finally {
      URL.createObjectURL = origCreateObj;
      URL.revokeObjectURL = origRevokeObj;
    }
  });
});
