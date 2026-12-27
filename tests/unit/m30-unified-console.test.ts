import { afterEach, describe, expect, it, vi } from 'vitest';
import { demoRaw, T } from './helpers';
import { makeEngine } from './fake';
import { DEFAULT_SETTINGS, deepClone } from '../../src/core';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

const VOID_TAGS = new Set(['input', 'br', 'hr', 'img', 'meta', 'link', 'source', 'path']);
const unesc = (s: string) => s
  .replaceAll('&#39;', "'")
  .replaceAll('&quot;', '"')
  .replaceAll('&gt;', '>')
  .replaceAll('&lt;', '<')
  .replaceAll('&amp;', '&');
const camel = (raw: string) => raw.replace(/-([a-z0-9])/gi, (_, c: string) => c.toUpperCase());

class MiniEl {
  tagName: string;
  id = '';
  className = '';
  type = '';
  value = '';
  checked = false;
  selected = false;
  disabled = false;
  hidden = false;
  open = false;
  isConnected = true;
  scrollTop = 0;
  style: Record<string, string> = {};
  dataset: Record<string, string> = {};
  attrs = new Map<string, string>();
  parentElement: MiniEl | null = null;
  children: MiniEl[] = [];
  listeners = new Map<string, Array<(ev: any) => any>>();
  private _text = '';
  private _html = '';

  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
  }
  get classList() {
    const self = this;
    return {
      contains: (tok: string) => self.className.split(/\s+/).includes(tok),
      add: (...toks: string[]) => {
        const s = new Set(self.className.split(/\s+/).filter(Boolean));
        toks.forEach((t) => s.add(t));
        self.className = [...s].join(' ');
      },
      remove: (...toks: string[]) => {
        const s = new Set(self.className.split(/\s+/).filter(Boolean));
        toks.forEach((t) => s.delete(t));
        self.className = [...s].join(' ');
      },
      toggle: (tok: string, force?: boolean) => {
        const s = new Set(self.className.split(/\s+/).filter(Boolean));
        const next = force ?? !s.has(tok);
        if (next) s.add(tok); else s.delete(tok);
        self.className = [...s].join(' ');
        return next;
      },
    };
  }
  get options(): MiniEl[] { return this.children.filter((c) => c.tagName === 'OPTION'); }
  get textContent(): string {
    return this.children.length ? this._text + this.children.map((c) => c.textContent).join('') : this._text;
  }
  set textContent(v: string) {
    this._text = String(v ?? '');
    this.children = [];
  }
  get innerHTML() { return this._html; }
  set innerHTML(html: string) {
    this._html = String(html ?? '');
    this._text = '';
    this.children = [];
    parseHtml(this, this._html);
    if (this.tagName === 'SELECT') {
      const sel = this.options.find((o) => o.selected) || this.options[0];
      if (sel && !this.value) this.value = sel.value;
    }
  }
  setAttribute(k: string, v: string) {
    const low = k.toLowerCase();
    this.attrs.set(low, v);
    if (low === 'id') this.id = v;
    else if (low === 'class') this.className = v;
    else if (low === 'type') this.type = v;
    else if (low === 'value') this.value = v;
    else if (low === 'disabled') this.disabled = true;
    else if (low === 'hidden') this.hidden = true;
    else if (low === 'open') this.open = true;
    else if (low === 'checked') this.checked = true;
    else if (low === 'selected') this.selected = true;
    else if (low.startsWith('data-')) this.dataset[camel(low.slice(5))] = v;
  }
  getAttribute(k: string): string | null {
    const low = k.toLowerCase();
    if (low === 'id') return this.id || null;
    if (low === 'open') return this.open ? '' : null;
    return this.attrs.get(low) ?? null;
  }
  removeAttribute(k: string) {
    const low = k.toLowerCase();
    this.attrs.delete(low);
    if (low === 'open') this.open = false;
    if (low === 'disabled') this.disabled = false;
    if (low === 'hidden') this.hidden = false;
  }
  append(...els: MiniEl[]) { els.forEach((e) => this.appendChild(e)); }
  appendChild(ch: MiniEl) {
    ch.parentElement = this;
    ch.isConnected = true;
    this.children.push(ch);
    return ch;
  }
  insertBefore(ch: MiniEl, ref: MiniEl | null) {
    if (!ref) return this.appendChild(ch);
    const i = this.children.indexOf(ref);
    ch.parentElement = this;
    if (i < 0) this.children.push(ch);
    else this.children.splice(i, 0, ch);
    return ch;
  }
  contains(other: MiniEl | null): boolean {
    let cur = other;
    while (cur) { if (cur === this) return true; cur = cur.parentElement; }
    return false;
  }
  remove() {
    this.isConnected = false;
    this.open = false;
    if (this.parentElement) {
      this.parentElement.children = this.parentElement.children.filter((x) => x !== this);
      this.parentElement = null;
    }
  }
  focus() {}
  showModal() { this.open = true; this.attrs.set('open', ''); }
  close() { this.open = false; this.attrs.delete('open'); }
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
  async dispatchAsync(type: string, target: MiniEl = this) {
    const ev: any = {
      type,
      target,
      currentTarget: target,
      preventDefault() {},
      stopPropagation() {},
    };
    let cur: MiniEl | null = target;
    while (cur) {
      ev.currentTarget = cur;
      for (const fn of [...(cur.listeners.get(type) ?? [])]) await fn(ev);
      cur = cur.parentElement;
    }
  }
  matches(sel: string): boolean {
    return sel.split(',').map((x) => x.trim()).filter(Boolean).some((s) => matchToken(this, s));
  }
  closest<T = MiniEl>(sel: string): T | null {
    let cur: MiniEl | null = this;
    while (cur) { if (cur.matches(sel)) return cur as unknown as T; cur = cur.parentElement; }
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
  querySelector<T = MiniEl>(sel: string): T | null {
    return this.querySelectorAll<T>(sel)[0] ?? null;
  }
}

function matchToken(el: MiniEl, raw: string): boolean {
  const parts = raw.trim().split(/\s+/);
  if (parts.length > 1) {
    if (!matchToken(el, parts[parts.length - 1])) return false;
    let cur = el.parentElement;
    for (let i = parts.length - 2; i >= 0; i--) {
      while (cur && !matchToken(cur, parts[i])) cur = cur.parentElement;
      if (!cur) return false;
      cur = cur.parentElement;
    }
    return true;
  }
  let rest = parts[0];
  const tag = rest.match(/^[a-zA-Z][a-zA-Z0-9-]*/);
  if (tag) {
    if (el.tagName !== tag[0].toUpperCase()) return false;
    rest = rest.slice(tag[0].length);
  }
  while (rest) {
    if (rest.startsWith('#')) {
      const m = rest.match(/^#([a-zA-Z0-9_-]+)/);
      if (!m || el.id !== m[1]) return false;
      rest = rest.slice(m[0].length);
    } else if (rest.startsWith('.')) {
      const m = rest.match(/^\.([a-zA-Z0-9_-]+)/);
      if (!m || !el.classList.contains(m[1])) return false;
      rest = rest.slice(m[0].length);
    } else if (rest.startsWith('[')) {
      const m = rest.match(/^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]/);
      if (!m) return false;
      const v = el.getAttribute(m[1]);
      if (m[2] === undefined ? v === null : v !== m[2]) return false;
      rest = rest.slice(m[0].length);
    } else return false;
  }
  return true;
}

function parseHtml(root: MiniEl, html: string) {
  const stack: MiniEl[] = [root];
  const re = /<!--[\s\S]*?-->|<\/([a-zA-Z][a-zA-Z0-9-]*)\s*>|<([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^<>]*?)?)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const parent = stack[stack.length - 1];
    if (m[5] !== undefined) {
      const t = new MiniEl('#text');
      (t as any)._text = unesc(m[5]);
      parent.children.push(t);
      continue;
    }
    if (m[1]) {
      const cl = m[1].toUpperCase();
      for (let i = stack.length - 1; i >= 1; i--) {
        if (stack[i].tagName === cl) { stack.length = i; break; }
      }
      continue;
    }
    if (m[2]) {
      const tag = m[2].toLowerCase();
      const el = new MiniEl(tag);
      const attrRe = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
      let am: RegExpExecArray | null;
      while ((am = attrRe.exec(m[3] || '')) !== null) {
        el.setAttribute(am[1], unesc(am[2] ?? am[3] ?? am[4] ?? ''));
      }
      parent.appendChild(el);
      if (!m[4] && !VOID_TAGS.has(tag)) stack.push(el);
    }
  }
}

describe('M30 Formal Four-Zone Unified Console (#ce-unified-console): Scheme A + Scheme 1 + Progressive Rescue Cards', () => {
  it('switches across all 4 zones, enforces Scheme A local override + restore-to-global with verified saves, renders 3-line -> 6-question rescue cards, and closes cleanly before secondary modals', async () => {
    const head = new MiniEl('head');
    const body = new MiniEl('body');
    const html = new MiniEl('html');
    html.append(head, body);
    const sendForm = new MiniEl('form');
    sendForm.id = 'send_form';
    const ta = new MiniEl('textarea');
    ta.id = 'send_textarea';
    sendForm.append(ta);
    const ext = new MiniEl('div');
    ext.id = 'extensions_settings';
    const wandMenu = new MiniEl('div');
    wandMenu.id = 'extensionsMenu';
    body.append(sendForm, ext, wandMenu);

    const doc: any = {
      head,
      body,
      documentElement: html,
      hidden: false,
      activeElement: null,
      createElement: (t: string) => new MiniEl(t),
      getElementById: (id: string) => body.querySelector('#' + id) ?? head.querySelector('#' + id),
      querySelector: (s: string) => body.querySelector(s) ?? head.querySelector(s),
      querySelectorAll: (s: string) => [...body.querySelectorAll(s), ...head.querySelectorAll(s)],
      addEventListener: () => {},
      removeEventListener: () => {},
    };

    const extCfg: any = { ...deepClone(DEFAULT_SETTINGS), taskProfileId: 'prof-fast' };
    let writerOk = true;
    vi.stubGlobal('document', doc);
    vi.stubGlobal('location', { hostname: '127.0.0.1', reload: vi.fn() });
    vi.stubGlobal('window', {
      addEventListener: () => {},
      removeEventListener: () => {},
      getComputedStyle: () => ({ backgroundColor: 'rgb(20,20,24)', color: 'rgb(235,235,240)', getPropertyValue: () => '' }),
      matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
    });
    vi.stubGlobal('MutationObserver', class { observe() {} disconnect() {} });
    vi.stubGlobal('SillyTavern', {
      getContext: () => ({
        groupId: null,
        chat: [{ mes: 'Welcome', is_user: false, extra: { canonEngine: { mid: 'm1', vid: 'v0' } } }],
        getCurrentChatId: () => 'chat-ucon',
        chatMetadata: {},
        characters: [{ name: '罗德岛编年史', chat: 'chat-ucon.jsonl', avatar: 'Rhodes.png' }],
        characterId: 0,
        extensionSettings: { canonEngine: extCfg },
        saveSettingsDebounced: vi.fn(),
        ConnectionManagerRequestService: {
          getSupportedProfiles: () => [{ id: 'prof-fast', name: 'Fast Flash', model: 'gemini-flash' }],
        },
      }),
    });

    const { engine, host } = makeEngine();
    await engine.bind(JSON.stringify(demoRaw()), { startTick: T(0, 9), mode: 'new' });
    await engine.reconcile('init', { allowModel: true });

    const { mountUi, openUnifiedConsole, closeUnifiedConsole } = await import('../../src/hosts/sillytavern/ui');
    const { closeChatDialogs } = await import('../../src/hosts/sillytavern/index');

    mountUi(engine, host as any, () => extCfg, () => ({
      isOwner: () => writerOk,
      setCampaign: () => {},
      release: () => {},
    } as any));

    // 1. Open Unified Console -> defaults to `本局` (`play`), shows Desktop top tabs AND Mobile bottom tabs
    const dlg = openUnifiedConsole() as unknown as MiniEl;
    expect(dlg).toBeTruthy();
    expect(dlg.id).toBe('ce-unified-console');
    expect(dlg.querySelectorAll('.ce-ucon-desktop-tabs [data-ucon-tab]').length).toBe(4);
    expect(dlg.querySelectorAll('.ce-ucon-mobile-tabs [data-ucon-tab]').length).toBe(4);
    expect(dlg.textContent).toContain('盲玩防剧透保护中');
    expect(dlg.querySelector('[data-ucon-rescue]')).toBeNull(); // Healthy = zero alarming rescue clutter!

    // 2. Scheme A:Initially following global -> override pacing to 'chapter' -> shows '本局自定义' -> click '恢复跟随全局' -> removes override!
    expect(engine.hasPacingOverride()).toBe(false);
    expect(dlg.textContent).toContain('全部跟随全局');
    const pacingSel = dlg.querySelector('[data-ucon-camp-pacing]')!;
    pacingSel.value = 'chapter';
    await pacingSel.dispatchAsync('change');
    expect(engine.hasPacingOverride()).toBe(true);
    expect(engine.campaign()!.pacing).toBe('chapter');
    expect(dlg.textContent).toContain('本局自定义');

    const clearPacingBtn = dlg.querySelector('[data-ucon-act="clear-pacing"]')!;
    expect(clearPacingBtn.disabled).toBe(false);
    await clearPacingBtn.dispatchAsync('click');
    expect(engine.hasPacingOverride()).toBe(false);
    expect(engine.campaign()!.pacing).toBeUndefined();

    // 3. Switch across `世界资料` (`world`), `运行与排错` (`ops`), and `设置` (`settings`)
    await dlg.querySelector('.ce-ucon-desktop-tabs [data-ucon-tab="world"]')!.dispatchAsync('click');
    expect(dlg.textContent).toContain('世界书解析工作台');
    expect(dlg.textContent).toContain('小说导入与世界线工坊');

    await dlg.querySelector('.ce-ucon-mobile-tabs [data-ucon-tab="ops"]')!.dispatchAsync('click');
    expect(dlg.textContent).toContain('当前运行平稳，无需额外排错');
    expect(dlg.textContent).toContain('打开任务中心');
    expect(dlg.querySelector('.ce-ucon-head-actions [data-ucon-act="tasks"]')).toBeTruthy();
    expect(dlg.querySelectorAll('[data-ucon-act="tasks"]').length).toBe(2);
    expect(dlg.textContent).not.toContain('将在 M30.1b');

    await dlg.querySelector('.ce-ucon-desktop-tabs [data-ucon-tab="settings"]')!.dispatchAsync('click');
    expect(dlg.textContent).toContain('全局默认玩法（方案 A 继承基准）');
    expect(dlg.textContent).toContain('后台分析前置预设');

    // 4. Simulate composite anomaly (unsaved + lost writer lock) -> Progressive 3-line + 6-question rescue card + `!` badge on ops!
    writerOk = false;
    host.writer = false;
    engine.campaign()!.recoveryState = {
      status: 'unsaved',
      errorKind: 'persistence_failure',
      reason: 'Simulated save timeout',
      at: Date.now(),
    };
    openUnifiedConsole('play');
    const rescueCard = dlg.querySelector('[data-ucon-rescue]');
    expect(rescueCard).toBeTruthy();
    expect(rescueCard!.textContent).toContain('复合风险：未保存更改 + 失去写入锁');
    expect(rescueCard!.textContent).toContain('保存检查点');
    expect(rescueCard!.querySelectorAll('.ce-ucon-sixq li').length).toBe(6);
    expect(dlg.querySelector('.ce-ucon-desktop-tabs [data-ucon-tab="ops"] .ce-ucon-badge')).toBeTruthy();

    // 5. Clicking emergency export closes `#ce-unified-console` cleanly before opening `#ce-unsaved-emergency` (zero double-modal occlusion!)
    await rescueCard!.querySelector('[data-ucon-act="emergency-export"]')!.dispatchAsync('click');
    expect(doc.getElementById('ce-unified-console')).toBeNull();
    expect(doc.getElementById('ce-unsaved-emergency')).toBeTruthy();

    // 6. Chat-switch cleanup (`closeChatDialogs`) closes both `#ce-unified-console` and secondary safety modals
    openUnifiedConsole('ops');
    expect(doc.getElementById('ce-unified-console')).toBeTruthy();
    closeChatDialogs();
    expect(doc.getElementById('ce-unified-console')).toBeNull();
    expect(doc.getElementById('ce-unsaved-emergency')).toBeNull();
    closeUnifiedConsole();
  });
});
