import { afterEach, describe, expect, it, vi } from 'vitest';
import { setLang } from '../../src/core';
import {
  MORE_WORKSPACE_ITEMS,
  mountWorkspaceNav,
  registerWorkspaceNav,
} from '../../src/hosts/sillytavern/workspace-nav';
import { ST_DEFAULTS, type StSettings } from '../../src/hosts/sillytavern/settings';
import {
  closeSettingsPanel,
  mountUi,
  openSettingsPanel,
  refreshUi,
  renderSettingsBodyHtml,
  switchWorkspace,
} from '../../src/hosts/sillytavern/ui';
import { EXT_LIVING_KEY, LIVING_IMPULSE_TEMPLATES } from '../../src/hosts/sillytavern/living-impulse';
import { writeLivingPromptSync } from '../../src/hosts/sillytavern/st';

class MiniClassList {
  private set = new Set<string>();
  add(...names: string[]) { for (const n of names) if (n) this.set.add(n); }
  remove(...names: string[]) { for (const n of names) this.set.delete(n); }
  toggle(name: string, force?: boolean) {
    if (force === undefined) { if (this.set.has(name)) { this.set.delete(name); return false; } this.set.add(name); return true; }
    if (force) this.set.add(name); else this.set.delete(name);
    return force;
  }
  contains(name: string) { return this.set.has(name); }
  setFromString(raw: string) { this.set = new Set(raw.split(/\s+/).filter(Boolean)); }
  toString() { return [...this.set].join(' '); }
}

const VOID_TAGS = new Set(['input', 'br', 'hr', 'img', 'meta', 'link', 'col']);

class MiniEl {
  tagName: string;
  id = '';
  classList = new MiniClassList();
  dataset: Record<string, string> = {};
  attrs = new Map<string, string>();
  children: MiniEl[] = [];
  parentElement: MiniEl | null = null;
  style: Record<string, string> = {};
  listeners = new Map<string, ((ev: any) => void)[]>();
  private _text = '';
  value = '';
  checked = false;
  disabled = false;
  hidden = false;
  open = false;
  type = '';
  isConnected = false;

  constructor(tag: string) { this.tagName = tag.toUpperCase(); }
  get className() { return this.classList.toString(); }
  set className(v: string) { this.classList.setFromString(v); }
  get textContent(): string {
    if (this.children.length === 0) return this._text;
    return this._text + this.children.map((c) => c.textContent).join('');
  }
  set textContent(v: string) { this.children = []; this._text = String(v ?? ''); }
  get innerHTML(): string { return this.serializeChildren(); }
  set innerHTML(html: string) {
    this.children = [];
    this._text = '';
    parseHtmlInto(this, html);
    if (this.tagName === 'SELECT') this.syncSelectValue();
  }
  private serializeChildren(): string {
    if (this.children.length === 0) return this._text;
    return this.children.map((c) => c.outerHTML).join('');
  }
  get outerHTML(): string {
    const tag = this.tagName.toLowerCase();
    const parts = [tag];
    if (this.id) parts.push(`id="${this.id}"`);
    if (this.className) parts.push(`class="${this.className}"`);
    for (const [k, v] of this.attrs) {
      if (k === 'id' || k === 'class') continue;
      parts.push(`${k}="${v}"`);
    }
    if (this.open && !this.attrs.has('open')) parts.push('open');
    if (VOID_TAGS.has(tag)) return `<${parts.join(' ')}>`;
    return `<${parts.join(' ')}>${this.serializeChildren()}</${tag}>`;
  }
  syncSelectValue() {
    const opts = this.querySelectorAll('option');
    const sel = opts.find((o) => o.attrs.has('selected')) ?? opts[0];
    if (sel) this.value = sel.attrs.get('value') ?? sel.textContent;
  }
  setAttribute(name: string, val: string) {
    const low = name.toLowerCase();
    if (low === 'id') this.id = val;
    else if (low === 'class') this.className = val;
    else if (low === 'value') this.value = val;
    else if (low === 'type') this.type = val;
    else if (low === 'checked') this.checked = true;
    else if (low === 'disabled') this.disabled = true;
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
    if (low === 'disabled') this.disabled = false;
    if (low === 'hidden') this.hidden = false;
    if (low === 'open') this.open = false;
  }
  appendChild(child: MiniEl) {
    child.parentElement = this;
    child.markConnected(this.isConnected);
    this.children.push(child);
    return child;
  }
  append(...nodes: (MiniEl | string)[]) {
    for (const n of nodes) {
      if (typeof n === 'string') this._text += n;
      else this.appendChild(n);
    }
  }
  insertBefore(child: MiniEl, ref: MiniEl | null) {
    child.parentElement = this;
    child.markConnected(this.isConnected);
    const idx = ref ? this.children.indexOf(ref) : -1;
    if (idx >= 0) this.children.splice(idx, 0, child);
    else this.children.push(child);
    return child;
  }
  replaceChildren(...nodes: MiniEl[]) {
    for (const c of this.children) { c.parentElement = null; c.markConnected(false); }
    this.children = [];
    this._text = '';
    for (const n of nodes) this.appendChild(n);
  }
  remove() {
    if (!this.parentElement) return;
    const idx = this.parentElement.children.indexOf(this);
    if (idx >= 0) this.parentElement.children.splice(idx, 1);
    this.parentElement = null;
    this.markConnected(false);
  }
  markConnected(val: boolean) {
    this.isConnected = val;
    for (const c of this.children) c.markConnected(val);
  }
  contains(node: MiniEl | null): boolean {
    let cur = node;
    while (cur) { if (cur === this) return true; cur = cur.parentElement; }
    return false;
  }
  showModal() { this.open = true; this.attrs.set('open', ''); }
  close() { this.open = false; this.attrs.delete('open'); }
  focus() { /* noop */ }
  addEventListener(type: string, fn: (ev: any) => void) {
    const arr = this.listeners.get(type) ?? [];
    arr.push(fn);
    this.listeners.set(type, arr);
  }
  dispatchEvent(evOrType: any) {
    const ev = typeof evOrType === 'string'
      ? { type: evOrType, target: this, currentTarget: this, preventDefault() {}, stopPropagation() {} }
      : { ...evOrType, target: evOrType.target ?? this, preventDefault() {}, stopPropagation() {} };
    let cur: MiniEl | null = this;
    while (cur) {
      for (const fn of cur.listeners.get(ev.type) ?? []) fn({ ...ev, currentTarget: cur });
      cur = cur.parentElement;
    }
    return true;
  }
  click() { this.dispatchEvent('click'); }
  matches(sel: string): boolean {
    return sel.split(',').some((part) => matchesSimpleSelector(this, part.trim()));
  }
  closest(sel: string): MiniEl | null {
    let cur: MiniEl | null = this;
    while (cur) { if (cur.matches(sel)) return cur; cur = cur.parentElement; }
    return null;
  }
  querySelectorAll(sel: string): MiniEl[] {
    const parts = sel.split(',').map((p) => p.trim()).filter(Boolean);
    const out: MiniEl[] = [];
    const walk = (node: MiniEl) => {
      for (const c of node.children) {
        if (parts.some((p) => matchesChain(c, p, this))) out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
  querySelector(sel: string): MiniEl | null { return this.querySelectorAll(sel)[0] ?? null; }
}

function matchesSimpleSelector(el: MiniEl, sel: string): boolean {
  if (!sel) return false;
  let rest = sel;
  const tagM = rest.match(/^[a-zA-Z0-9_-]+/);
  if (tagM) {
    if (el.tagName !== tagM[0].toUpperCase()) return false;
    rest = rest.slice(tagM[0].length);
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
      const m = rest.match(/^\[([a-zA-Z0-9_-]+)(?:="([^"]*)"|='([^']*)'|=([^\]]*))?\]/);
      if (!m) return false;
      const attrName = m[1].toLowerCase();
      const expected = m[2] ?? m[3] ?? m[4];
      const actual = el.getAttribute(attrName);
      if (actual === null) return false;
      if (expected !== undefined && actual !== expected) return false;
      rest = rest.slice(m[0].length);
    } else {
      return false;
    }
  }
  return true;
}

function matchesChain(el: MiniEl, chain: string, root: MiniEl): boolean {
  const tokens = chain.replace(/\s*>\s*/g, ' > ').split(/\s+/).filter(Boolean);
  let idx = tokens.length - 1;
  if (!matchesSimpleSelector(el, tokens[idx])) return false;
  idx--;
  let cur: MiniEl | null = el.parentElement;
  while (idx >= 0) {
    if (tokens[idx] === '>') {
      idx--;
      if (!cur || !matchesSimpleSelector(cur, tokens[idx])) return false;
      cur = cur.parentElement;
      idx--;
    } else {
      let found: MiniEl | null = null;
      while (cur && cur !== root.parentElement) {
        if (matchesSimpleSelector(cur, tokens[idx])) { found = cur; break; }
        cur = cur.parentElement;
      }
      if (!found) return false;
      cur = found.parentElement;
      idx--;
    }
  }
  return true;
}

function decodeEnt(s: string) {
  return s.replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
}

function parseHtmlInto(root: MiniEl, html: string) {
  const stack: MiniEl[] = [root];
  const tokenRe = /<\/([a-zA-Z0-9_-]+)\s*>|<([a-zA-Z0-9_-]+)((?:\s+[^<>]*?)?)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(html)) !== null) {
    const top = stack[stack.length - 1];
    if (m[1]) {
      const closeTag = m[1].toUpperCase();
      for (let i = stack.length - 1; i >= 1; i--) {
        if (stack[i].tagName === closeTag) {
          const closing = stack[i];
          stack.length = i;
          if (closing.tagName === 'SELECT') closing.syncSelectValue();
          break;
        }
      }
    } else if (m[2]) {
      const tag = m[2].toLowerCase();
      const el = new MiniEl(tag);
      const rawAttrs = m[3] || '';
      const attrRe = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
      let am: RegExpExecArray | null;
      while ((am = attrRe.exec(rawAttrs)) !== null) {
        const val = am[2] !== undefined ? decodeEnt(am[2]) : am[3] !== undefined ? decodeEnt(am[3]) : am[4] !== undefined ? decodeEnt(am[4]) : '';
        el.setAttribute(am[1], val);
      }
      top.appendChild(el);
      if (!m[4] && !VOID_TAGS.has(tag)) stack.push(el);
    } else if (m[5]) {
      top.append(decodeEnt(m[5]));
    }
  }
}

function setupHarness(opts?: { enabled?: boolean; initialLivingMode?: 'compliant' | 'natural' }) {
  const body = new MiniEl('body');
  body.isConnected = true;
  const extRoot = new MiniEl('div');
  extRoot.id = 'extensions_settings2';
  body.appendChild(extRoot);
  const sendForm = new MiniEl('form');
  sendForm.id = 'send_form';
  body.appendChild(sendForm);

  const docListeners = new Map<string, ((ev: any) => void)[]>();
  const docStub: any = {
    body,
    documentElement: new MiniEl('html'),
    activeElement: null,
    createElement: (tag: string) => new MiniEl(tag),
    getElementById: (id: string) => body.querySelector(`#${id}`),
    querySelector: (sel: string) => body.querySelector(sel),
    querySelectorAll: (sel: string) => body.querySelectorAll(sel),
    addEventListener: (t: string, fn: (ev: any) => void) => {
      const arr = docListeners.get(t) ?? [];
      arr.push(fn);
      docListeners.set(t, arr);
    },
    removeEventListener: () => {},
  };

  const activePrompts: Record<string, string> = {};
  const promptCalls: { key: string; value: string }[] = [];
  const saveSettingsDebounced = vi.fn();

  const settings: StSettings = {
    ...structuredClone(ST_DEFAULTS),
    taskProfileId: 'profile-1',
    livingMode: opts?.initialLivingMode ?? 'compliant',
    hardAnchorPolicy: 'causal',
  };

  (globalThis as any).document = docStub;
  (globalThis as any).location = { origin: 'http://127.0.0.1:8000', hostname: '127.0.0.1', protocol: 'http:', href: 'http://127.0.0.1:8000/' };
  (globalThis as any).window = {
    addEventListener: () => {},
    removeEventListener: () => {},
    matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
    fetch: async () => new Response('{}', { status: 200 }),
  };
  (globalThis as any).SillyTavern = {
    getContext: () => ({
      extension_prompt_types: { IN_PROMPT: 0, IN_CHAT: 1, BEFORE_PROMPT: 2, NONE: -1 },
      extension_prompt_roles: { SYSTEM: 0, USER: 1, ASSISTANT: 2 },
      extensionSettings: { canonEngine: settings },
      chat: [],
      characters: [],
      saveSettingsDebounced,
      setExtensionPrompt: (key: string, value: string) => {
        activePrompts[key] = value;
        promptCalls.push({ key, value });
      },
      ConnectionManagerRequestService: {
        getSupportedProfiles: () => [{ id: 'profile-1', name: 'Fast Analysis', model: 'deepseek-chat' }],
      },
    }),
  };

  const enabled = opts?.enabled ?? false;
  const campaign = enabled
    ? {
        enabled: true,
        packVersion: '1.0.0',
        packHash: 'abc',
        recoveryState: { status: 'ok' },
        uiPreferences: { spoilers: false },
        binding: { originDate: null },
      }
    : null;

  const engineStub: any = {
    settings: { ...settings },
    status: { phase: enabled ? 'idle' : 'disabled', message: '', canCancel: false },
    copilot: { phase: 'idle' },
    campaign: () => campaign,
    packInfo: () => (enabled ? { title: '星环测试世界' } : null),
    packMissing: () => false,
    packOutdated: () => false,
    isBusy: () => false,
    stuck: () => false,
    pacing: () => 'episodic',
    livingWorldMode: () => 'auto',
    hardAnchorPolicy: () => settings.hardAnchorPolicy,
    nsfwMode: () => false,
    pendingLeap: () => null,
    storyNow: () => 480,
    onChange: () => {},
  };

  const hostStub: any = {
    chatId: () => 'chat-m288',
    isGroup: () => false,
    getCampaign: () => campaign,
    readTranscript: () => [],
    sceneTracker: null,
  };

  setLang('zh');
  mountUi(engineStub, hostStub, () => settings, () => null);
  return { body, settings, activePrompts, promptCalls, saveSettingsDebounced };
}

describe('M28.8 Unified Settings Entry & Shared Top Layer Panel', () => {
  afterEach(() => {
    closeSettingsPanel();
    registerWorkspaceNav(null);
  });

  it('registers `settings` in MORE_WORKSPACE_ITEMS with requiresEnabled: false across desktop More menu and mobile select', () => {
    const item = MORE_WORKSPACE_ITEMS.find((it) => it.id === 'settings');
    expect(item).toEqual({ id: 'settings', zh: '设置', en: 'Settings', requiresEnabled: false });

    const { body } = setupHarness({ enabled: false });
    const slot = new MiniEl('div');
    slot.className = 'ce-ws-slot';
    body.appendChild(slot);

    const switchTo = vi.fn();
    mountWorkspaceNav(slot as unknown as HTMLElement, 'atlas', {
      isEnabled: () => false,
      switchTo,
    });

    const moreItem = slot.querySelector('.ce-ws-more-item[data-ws-target="settings"]')!;
    expect(moreItem).toBeTruthy();
    expect(moreItem.textContent).toBe('设置');
    expect(moreItem.disabled).toBe(false);
    expect(moreItem.hidden).toBe(false);
    moreItem.click();
    expect(switchTo).toHaveBeenCalledWith('settings', 'atlas');

    const mobileSelect = slot.querySelector('select.ce-ws-select')!;
    const mobileOpt = mobileSelect.querySelector('option[value="settings"]')!;
    expect(mobileOpt).toBeTruthy();
    expect(mobileOpt.textContent).toBe('设置');
    expect(mobileOpt.disabled).toBe(false);
    mobileSelect.value = 'settings';
    mobileSelect.dispatchEvent('change');
    expect(switchTo).toHaveBeenCalledTimes(2);
    expect(switchTo).toHaveBeenLastCalledWith('settings', 'atlas');
  });

  it('renders extension drawer in slim mode (quick buttons + quick livingMode + collapsed foldout) sharing renderSettingsBodyHtml()', () => {
    const { body } = setupHarness({ enabled: true });

    const drawer = body.querySelector('#canon-engine-settings')!;
    expect(drawer).toBeTruthy();
    expect(drawer.querySelector('[data-act="open-settings-panel"]')?.textContent).toBe('打开设置中心（宽屏版）');
    expect(drawer.querySelector('[data-act="open-workspace"]')?.textContent).toBe('世界线工作台');
    expect(drawer.querySelector('[data-living-quick="1"]')).toBeTruthy();

    const foldout = drawer.querySelector('details.canon-drawer-full')!;
    expect(foldout).toBeTruthy();
    expect(foldout.open).toBe(false);

    // Clicking the prominent settings button opens the Top Layer `#ce-settings-panel`
    drawer.querySelector('[data-act="open-settings-panel"]')!.click();
    const panel = body.querySelector('#ce-settings-panel')!;
    expect(panel).toBeTruthy();
    expect(panel.open).toBe(true);
    expect(panel.querySelector('.sp-ws-slot .ce-ws-nav')).toBeTruthy();

    // Both drawer foldout and `#ce-settings-panel` derive from the single-source `renderSettingsBodyHtml()`
    const canonicalHtml = renderSettingsBodyHtml();
    expect(canonicalHtml).toContain('data-set="livingMode"');
    expect(canonicalHtml).toContain('data-set="hardAnchorPolicy"');
    expect(panel.querySelector('.sp-body [data-set="livingMode"]')).toBeTruthy();
    expect(panel.querySelector('.sp-body [data-set="hardAnchorPolicy"]')).toBeTruthy();
    expect(drawer.querySelector('.canon-drawer-full-inner [data-set="livingMode"]')).toBeTruthy();
    expect(drawer.querySelector('.canon-drawer-full-inner [data-set="hardAnchorPolicy"]')).toBeTruthy();
  });

  it('keeps drawer and #ce-settings-panel 100% bidirectionally synced and clears EXT_LIVING_KEY when switching back to compliant', () => {
    const { body, settings, activePrompts, saveSettingsDebounced } = setupHarness({
      enabled: false,
      initialLivingMode: 'compliant',
    });

    // Open `#ce-settings-panel` via workspace switcher (works even when unbound!)
    switchWorkspace('settings', 'atlas');
    const panel = body.querySelector('#ce-settings-panel')!;
    expect(panel).toBeTruthy();
    expect(panel.open).toBe(true);

    // 1. Change `livingMode` -> 'natural' inside `#ce-settings-panel`
    const panelLivingSel = panel.querySelector('[data-set="livingMode"]')!;
    panelLivingSel.value = 'natural';
    panelLivingSel.dispatchEvent('change');

    expect(settings.livingMode).toBe('natural');
    expect(saveSettingsDebounced).toHaveBeenCalled();
    expect(body.querySelector('#canon-engine-settings [data-living-quick="1"]')?.value).toBe('natural');
    expect(body.querySelector('#canon-engine-settings .canon-drawer-full-inner [data-set="livingMode"]')?.value).toBe('natural');
    expect(body.querySelector('#ce-settings-panel [data-set="livingMode"]')?.value).toBe('natural');

    // Also verify another shared field (`hardAnchorPolicy`) stays bidirectionally synced
    const panelAnchorSel = panel.querySelector('[data-set="hardAnchorPolicy"]')!;
    panelAnchorSel.value = 'sandbox';
    panelAnchorSel.dispatchEvent('change');
    expect(settings.hardAnchorPolicy).toBe('sandbox');
    expect(body.querySelector('#canon-engine-settings [data-set="hardAnchorPolicy"]')?.value).toBe('sandbox');

    // 2. Simulate an active EXT_LIVING_KEY slot, then switch `livingMode` back to 'compliant' from the drawer quick dropdown
    expect(writeLivingPromptSync(LIVING_IMPULSE_TEMPLATES.daily)).toBe(true);
    expect(activePrompts[EXT_LIVING_KEY]).toBe(LIVING_IMPULSE_TEMPLATES.daily);

    const drawerQuickSel = body.querySelector('#canon-engine-settings [data-living-quick="1"]')!;
    drawerQuickSel.value = 'compliant';
    drawerQuickSel.dispatchEvent('change');

    expect(settings.livingMode).toBe('compliant');
    expect(activePrompts[EXT_LIVING_KEY]).toBe('');
    expect(body.querySelector('#ce-settings-panel [data-set="livingMode"]')?.value).toBe('compliant');
    expect(body.querySelector('#canon-engine-settings .canon-drawer-full-inner [data-set="livingMode"]')?.value).toBe('compliant');

    // 3. Re-opening `#ce-settings-panel` is singleton and close button dismisses cleanly
    openSettingsPanel();
    expect(body.querySelectorAll('#ce-settings-panel')).toHaveLength(1);
    refreshUi();
    body.querySelector('#ce-settings-panel [data-sp-act="close"]')!.click();
    expect(body.querySelector('#ce-settings-panel')).toBeNull();
  });
});
