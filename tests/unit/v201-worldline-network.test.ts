import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FactionOverview } from '../../src/core/runtime/community-graph';
import type { EngineLivingWorldView } from '../../src/core/runtime/engine';
import type { RelationshipScope } from '../../src/core/runtime/relationship-map';
import {
  GraphPanel,
  type GNode,
  type GraphData,
  type LivingWorldController,
  type RelationsView,
  type WorldlinePanel,
} from '../../src/core/ui/graph';
import { setLang, t } from '../../src/core/ui/i18n';
import {
  LARGE_SHOW_ALL_WARN_THRESHOLD,
  detectCanvasLightTheme,
  emptyRelationsNetworkHtml,
  filterPlayedEventsGraph,
  isPlayedEventNode,
  layoutRoundsForCount,
  makeNetwork,
  netDefaults,
  networkHtml,
} from '../../src/core/ui/network';

// ---------------------------------------------------------------------------
// Minimal DOM harness for Node-only Vitest (zero external DOM dependency)
// ---------------------------------------------------------------------------
class MiniClassList {
  private set = new Set<string>();
  constructor(private el: MiniEl) {}
  syncFromAttr(val: string) { this.set = new Set(String(val || '').split(/\s+/).filter(Boolean)); }
  private flush() { this.el._attrs.set('class', [...this.set].join(' ')); }
  add(...cs: string[]) { for (const c of cs) if (c) this.set.add(c); this.flush(); }
  remove(...cs: string[]) { for (const c of cs) this.set.delete(c); this.flush(); }
  contains(c: string) { return this.set.has(c); }
  toggle(c: string, force?: boolean) {
    const on = force === undefined ? !this.set.has(c) : !!force;
    if (on) this.set.add(c);
    else this.set.delete(c);
    this.flush();
    return on;
  }
}

class MiniStyle {
  private map = new Map<string, string>();
  display = '';
  backgroundColor = '';
  setProperty(k: string, v: string) { this.map.set(k, v); }
  removeProperty(k: string) { this.map.delete(k); }
  getPropertyValue(k: string) {
    if (k === 'background-color') return this.backgroundColor || this.map.get(k) || '';
    return this.map.get(k) || '';
  }
}

const VOID_TAGS = new Set([
  'input', 'br', 'hr', 'img', 'meta', 'link', 'col', 'area', 'base',
  'embed', 'param', 'source', 'track', 'wbr', 'path', 'rect', 'line', 'circle', 'polygon',
]);

function decodeEntities(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function kebabOf(s: string): string {
  return s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
}

class MiniEl {
  tagName: string;
  parentElement: MiniEl | null = null;
  children: MiniEl[] = [];
  _parts: Array<string | MiniEl> = [];
  _attrs = new Map<string, string>();
  classList: MiniClassList;
  style = new MiniStyle();
  hidden = false;
  disabled = false;
  checked = false;
  open = false;
  value = '';
  tabIndex = 0;
  scrollTop = 0;
  scrollLeft = 0;
  clientWidth = 1280;
  clientHeight = 760;
  offsetWidth = 1280;
  offsetHeight = 760;
  width = 0;
  height = 0;
  isConnected = true;
  private _ctx2d: any = null;
  private listeners = new Map<string, Array<(e: any) => void>>();
  onclick: ((e: any) => void) | null = null;
  onkeydown: ((e: any) => void) | null = null;
  dataset: Record<string, string>;

  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
    this.classList = new MiniClassList(this);
    this.dataset = new Proxy({} as Record<string, string>, {
      get: (_, prop) => (typeof prop === 'string' ? this._attrs.get('data-' + kebabOf(prop)) : undefined),
      set: (_, prop, val) => {
        if (typeof prop === 'string') {
          if (val === undefined || val === null) this._attrs.delete('data-' + kebabOf(prop));
          else this._attrs.set('data-' + kebabOf(prop), String(val));
        }
        return true;
      },
    });
  }

  get id() { return this._attrs.get('id') || ''; }
  set id(v: string) { this._attrs.set('id', v); }
  get className() { return this._attrs.get('class') || ''; }
  set className(v: string) { this.setAttribute('class', v); }
  get previousElementSibling(): MiniEl | null {
    if (!this.parentElement) return null;
    const i = this.parentElement.children.indexOf(this);
    return i > 0 ? this.parentElement.children[i - 1] : null;
  }
  get nextElementSibling(): MiniEl | null {
    if (!this.parentElement) return null;
    const i = this.parentElement.children.indexOf(this);
    return i >= 0 && i + 1 < this.parentElement.children.length ? this.parentElement.children[i + 1] : null;
  }
  get childNodes() { return this._parts; }
  get rows(): MiniEl[] { return this.querySelectorAll('tr'); }
  get cells(): MiniEl[] { return this.children.filter((c) => c.tagName === 'TD' || c.tagName === 'TH'); }
  get cellIndex(): number { return this.parentElement ? this.parentElement.cells.indexOf(this) : -1; }

  setAttribute(k: string, v: string) {
    const key = k.toLowerCase();
    this._attrs.set(key, String(v));
    if (key === 'class') this.classList.syncFromAttr(String(v));
    if (key === 'hidden') this.hidden = true;
    if (key === 'disabled') this.disabled = true;
    if (key === 'checked') this.checked = true;
    if (key === 'open') this.open = true;
    if (key === 'value') this.value = String(v);
  }
  getAttribute(k: string) { return this._attrs.get(k.toLowerCase()) ?? null; }
  getAttributeNames() { return [...this._attrs.keys()]; }
  hasAttribute(k: string) {
    const key = k.toLowerCase();
    if (key === 'hidden') return this.hidden || this._attrs.has('hidden');
    if (key === 'disabled') return this.disabled || this._attrs.has('disabled');
    if (key === 'checked') return this.checked || this._attrs.has('checked');
    if (key === 'open') return this.open || this._attrs.has('open');
    return this._attrs.has(key);
  }
  removeAttribute(k: string) {
    const key = k.toLowerCase();
    this._attrs.delete(key);
    if (key === 'hidden') this.hidden = false;
    if (key === 'disabled') this.disabled = false;
    if (key === 'checked') this.checked = false;
    if (key === 'open') this.open = false;
  }

  get textContent(): string {
    return this._parts.map((p) => (typeof p === 'string' ? p : p.textContent)).join('');
  }
  set textContent(v: string) {
    this.children = [];
    this._parts = v ? [String(v)] : [];
  }
  get innerHTML(): string {
    return this._parts.map((p) => (typeof p === 'string' ? p : p.outerHTML)).join('');
  }
  set innerHTML(html: string) {
    this.children = [];
    this._parts = [];
    parseHtmlInto(this, String(html || ''));
  }
  get outerHTML(): string {
    const tag = this.tagName.toLowerCase();
    const attrs = [...this._attrs.entries()].map(([k, v]) => ` ${k}="${v}"`).join('');
    return `<${tag}${attrs}>${this.innerHTML}</${tag}>`;
  }

  insertAdjacentHTML(pos: 'afterend' | 'beforeend', html: string) {
    const holder = new MiniEl('div');
    parseHtmlInto(holder, html);
    if (pos === 'beforeend') {
      for (const p of holder._parts) this.append(p);
    } else if (pos === 'afterend' && this.parentElement) {
      let anchor: MiniEl = this;
      for (const p of holder._parts) {
        if (typeof p === 'string') {
          const pi = this.parentElement._parts.indexOf(anchor);
          if (pi >= 0) this.parentElement._parts.splice(pi + 1, 0, p);
        } else {
          anchor.after(p);
          anchor = p;
        }
      }
    }
  }

  append(...nodes: Array<MiniEl | string>) {
    for (const n of nodes) {
      if (typeof n === 'string') {
        this._parts.push(n);
      } else {
        if (n.parentElement) n.remove();
        n.parentElement = this;
        this.children.push(n);
        this._parts.push(n);
      }
    }
  }
  appendChild(n: MiniEl) { this.append(n); return n; }
  replaceChildren(...nodes: Array<MiniEl | string>) {
    this.children = [];
    this._parts = [];
    this.append(...nodes);
  }
  before(el: MiniEl) {
    if (!this.parentElement) return;
    const p = this.parentElement;
    el.parentElement = p;
    const ci = p.children.indexOf(this);
    if (ci >= 0) p.children.splice(ci, 0, el);
    const pi = p._parts.indexOf(this);
    if (pi >= 0) p._parts.splice(pi, 0, el);
  }
  after(el: MiniEl) {
    if (!this.parentElement) return;
    const p = this.parentElement;
    el.parentElement = p;
    const ci = p.children.indexOf(this);
    if (ci >= 0) p.children.splice(ci + 1, 0, el);
    const pi = p._parts.indexOf(this);
    if (pi >= 0) p._parts.splice(pi + 1, 0, el);
  }
  replaceWith(el: MiniEl) {
    if (!this.parentElement) return;
    const p = this.parentElement;
    el.parentElement = p;
    const ci = p.children.indexOf(this);
    if (ci >= 0) p.children[ci] = el;
    const pi = p._parts.indexOf(this);
    if (pi >= 0) p._parts[pi] = el;
    this.parentElement = null;
  }
  remove() {
    if (!this.parentElement) return;
    const p = this.parentElement;
    p.children = p.children.filter((c) => c !== this);
    p._parts = p._parts.filter((c) => c !== this);
    this.parentElement = null;
  }
  contains(other: any): boolean {
    let cur = other as MiniEl | null;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentElement;
    }
    return false;
  }
  focus() {}
  getBoundingClientRect() {
    return { left: 0, top: 0, right: this.clientWidth, bottom: this.clientHeight, width: this.clientWidth, height: this.clientHeight };
  }
  setPointerCapture() {}
  releasePointerCapture() {}
  hasPointerCapture() { return false; }
  getContext(kind: string) {
    if (this.tagName !== 'CANVAS' || kind !== '2d') return null;
    if (!this._ctx2d) {
      this._ctx2d = {
        lineWidth: 1,
        lineJoin: 'miter',
        lineCap: 'butt',
        globalAlpha: 1,
        font: '12px sans-serif',
        textAlign: 'left',
        textBaseline: 'alphabetic',
        strokeStyle: '#000',
        fillStyle: '#000',
        setTransform() {},
        clearRect() {},
        save() {},
        restore() {},
        translate() {},
        rotate() {},
        beginPath() {},
        closePath() {},
        moveTo() {},
        lineTo() {},
        quadraticCurveTo() {},
        arc() {},
        rect() {},
        setLineDash() {},
        stroke() {},
        fill() {},
        strokeText() {},
        fillText() {},
      };
    }
    return this._ctx2d;
  }

  addEventListener(type: string, fn: (e: any) => void) {
    const arr = this.listeners.get(type) || [];
    arr.push(fn);
    this.listeners.set(type, arr);
  }
  removeEventListener(type: string, fn: (e: any) => void) {
    const arr = this.listeners.get(type);
    if (!arr) return;
    const next = arr.filter((f) => f !== fn);
    if (next.length) this.listeners.set(type, next);
    else this.listeners.delete(type);
  }
  dispatchEvent(ev: any) {
    const event = typeof ev === 'string' ? { type: ev } : ev;
    event.target ??= this;
    event.preventDefault ??= () => {};
    event.stopPropagation ??= () => { event._stopped = true; };
    let cur: MiniEl | null = this;
    while (cur) {
      event.currentTarget = cur;
      if (event.type === 'click' && cur.onclick) cur.onclick(event);
      if (event.type === 'keydown' && cur.onkeydown) cur.onkeydown(event);
      for (const fn of cur.listeners.get(event.type) || []) fn(event);
      if (event._stopped || event.bubbles === false) break;
      cur = cur.parentElement;
    }
    return true;
  }
  click() {
    if (this.disabled) return;
    this.dispatchEvent({ type: 'click', target: this, bubbles: true });
  }
  matches(selector: string): boolean {
    return selector.split(',').some((s) => matchCompound(this, s.trim()));
  }
  closest<T extends MiniEl = MiniEl>(selector: string): T | null {
    let cur: MiniEl | null = this;
    while (cur) {
      if (cur.matches(selector)) return cur as T;
      cur = cur.parentElement;
    }
    return null;
  }
  querySelectorAll<T extends MiniEl = MiniEl>(selector: string): T[] {
    const out: T[] = [];
    const parts = selector.split(',').map((s) => s.trim()).filter(Boolean);
    const walk = (el: MiniEl) => {
      for (const c of el.children) {
        if (parts.some((p) => matchComplex(c, p, this))) out.push(c as T);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
  querySelector<T extends MiniEl = MiniEl>(selector: string): T | null {
    return this.querySelectorAll<T>(selector)[0] ?? null;
  }
}

function matchCompound(el: MiniEl, sel: string): boolean {
  if (!sel) return false;
  let rest = sel;
  const notRe = /:not\(([^)]+)\)/g;
  const nots: string[] = [];
  rest = rest.replace(notRe, (_, inner) => { nots.push(inner.trim()); return ''; });
  for (const n of nots) if (matchCompound(el, n)) return false;

  const attrRe = /\[([^\]=]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/g;
  const attrs: Array<[string, string | undefined]> = [];
  rest = rest.replace(attrRe, (_, k, v1, v2, v3) => {
    attrs.push([k.trim().toLowerCase(), v1 ?? v2 ?? v3]);
    return '';
  });
  for (const [k, v] of attrs) {
    if (v === undefined) {
      if (!el.hasAttribute(k)) return false;
    } else {
      const actual = el.getAttribute(k);
      if (actual !== v.replace(/\\(.)/g, '$1')) return false;
    }
  }

  const idMatch = /#([a-zA-Z0-9_-]+)/.exec(rest);
  if (idMatch) {
    if (el.id !== idMatch[1]) return false;
    rest = rest.replace(idMatch[0], '');
  }
  const classes: string[] = [];
  rest = rest.replace(/\.([a-zA-Z0-9_-]+)/g, (_, c) => { classes.push(c); return ''; });
  for (const c of classes) if (!el.classList.contains(c)) return false;

  const tag = rest.trim();
  if (tag && tag !== '*' && el.tagName !== tag.toUpperCase()) return false;
  return true;
}

function matchComplex(el: MiniEl, selector: string, root: MiniEl): boolean {
  const tokens = selector.replace(/\s*>\s*/g, ' > ').trim().split(/\s+/);
  let idx = tokens.length - 1;
  if (!matchCompound(el, tokens[idx])) return false;
  idx--;
  let cur: MiniEl | null = el;
  while (idx >= 0) {
    if (tokens[idx] === '>') {
      idx--;
      cur = cur?.parentElement || null;
      if (!cur || !matchCompound(cur, tokens[idx])) return false;
      idx--;
    } else {
      const want = tokens[idx];
      let p: MiniEl | null = cur?.parentElement || null;
      let found: MiniEl | null = null;
      while (p) {
        if (matchCompound(p, want)) { found = p; break; }
        if (p === root) break;
        p = p.parentElement;
      }
      if (!found) return false;
      cur = found;
      idx--;
    }
  }
  return true;
}

function parseHtmlInto(parent: MiniEl, html: string) {
  const stack: MiniEl[] = [parent];
  const tokenRe = /<!--[\s\S]*?-->|<\/([a-zA-Z0-9-]+)\s*>|<([a-zA-Z0-9-]+)((?:\s+[^<>]*?)?)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(html))) {
    const top = stack[stack.length - 1];
    if (m[5] !== undefined) {
      top._parts.push(decodeEntities(m[5]));
    } else if (m[1]) {
      const closeTag = m[1].toUpperCase();
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tagName === closeTag) { stack.length = i; break; }
      }
    } else if (m[2]) {
      const tag = m[2].toLowerCase();
      const el = new MiniEl(tag);
      const attrStr = m[3] || '';
      const attrRe = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
      let am: RegExpExecArray | null;
      while ((am = attrRe.exec(attrStr))) {
        const k = am[1];
        const v = am[2] ?? am[3] ?? am[4] ?? '';
        el.setAttribute(k, decodeEntities(v));
      }
      top.append(el);
      if (!m[4] && !VOID_TAGS.has(tag)) stack.push(el);
    }
  }
}

function installMiniDom(opts?: { width?: number; height?: number; ceTheme?: 'dark' | 'light'; bodyBg?: string }) {
  const width = opts?.width ?? 1440;
  const height = opts?.height ?? 900;
  const documentElement = new MiniEl('html');
  if (opts?.ceTheme) documentElement.dataset.ceTheme = opts.ceTheme;
  const body = new MiniEl('body');
  if (opts?.bodyBg) body.style.backgroundColor = opts.bodyBg;
  documentElement.append(body);
  const doc = {
    documentElement,
    body,
    activeElement: null,
    createElement: (tag: string) => new MiniEl(tag),
  };
  vi.stubGlobal('document', doc);
  vi.stubGlobal('Element', MiniEl);
  vi.stubGlobal('HTMLElement', MiniEl);
  vi.stubGlobal('HTMLInputElement', MiniEl);
  vi.stubGlobal('innerWidth', width);
  vi.stubGlobal('innerHeight', height);
  vi.stubGlobal('matchMedia', () => ({ matches: width <= 760 }));
  vi.stubGlobal('getComputedStyle', (el: any) => ({
    backgroundColor: el?.style?.backgroundColor || '',
    getPropertyValue: (k: string) => (k === 'background-color' ? el?.style?.backgroundColor || '' : ''),
  }));
  const lsMap = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem(k: string) { return lsMap.get(k) ?? null; },
    setItem(k: string, v: string) { lsMap.set(k, String(v)); },
    removeItem(k: string) { lsMap.delete(k); },
  });
  vi.stubGlobal('CSS', { escape: (s: string) => s.replace(/([^\w-])/g, '\\$1') });
  vi.stubGlobal('requestAnimationFrame', (cb: () => void) => { cb(); return 0; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  return { documentElement, body };
}

function makeEventGraph(count: number, opts?: { nowTick?: number; playedCount?: number; withInProgress?: boolean; withSecretRuntime?: boolean }): GraphData {
  const nowTick = opts?.nowTick ?? 1440;
  const playedCount = opts?.playedCount ?? count;
  const nodes: GNode[] = [];
  const edges: GraphData['edges'] = [];
  const arcs = [
    { id: 'arc_north', title: '北港卷' },
    { id: 'arc_tide', title: '潮汐卷' },
    { id: 'arc_beacon', title: '灯塔卷' },
  ];
  for (let i = 0; i < count; i++) {
    const isPlayed = i < playedCount;
    const isRuntime = isPlayed && i % 2 === 0;
    const isInProgress = !!opts?.withInProgress && i === playedCount;
    const p1 = `p_${i % 24}`;
    const p2 = `p_${(i + 7) % 24}`;
    const place = `loc_${i % 8}`;
    const arc = arcs[i % arcs.length].id;
    nodes.push({
      id: `ev_${i}`,
      title: `事件_${i}`,
      lane: isRuntime ? 'RUNTIME' : (i % 5 === 0 ? 'HARD' : 'SOFT'),
      tick: isPlayed ? i * 30 : nowTick + (i - playedCount + 1) * 60,
      when: `D${Math.floor(i / 10)} 08:00`,
      summary: `关于第 ${i} 件港湾事件的记录`,
      arc,
      status: isRuntime ? 'runtime' : isPlayed ? (i % 3 === 0 ? 'diverged' : 'occurred') : (isInProgress ? 'pending' : 'future'),
      ...(isInProgress ? { inProgress: true } : {}),
      refs: [
        { id: p1, name: `人物_${i % 24}`, type: 'Person', kind: 'Actor' },
        { id: p2, name: `人物_${(i + 7) % 24}`, type: 'Person', kind: 'Affected' },
        { id: place, name: `码头_${i % 8}`, type: 'Place', kind: 'At' },
      ],
    });
    if (i > 0 && i % 3 === 0) {
      edges.push({ from: `ev_${i - 1}`, to: `ev_${i}`, kind: isRuntime ? 'cause' : 'enables' });
    }
  }
  if (opts?.withSecretRuntime) {
    nodes.push({
      id: 'ev_secret_pulse',
      title: '暗巷密会（同期暗线）',
      lane: 'RUNTIME',
      tick: Math.max(0, nowTick - 15),
      when: 'D1 07:45',
      summary: '同一时段发生在旧仓库的隐秘风闻',
      status: 'runtime',
      epistemicBadges: ['秘密'],
      refs: [{ id: 'p_0', name: '人物_0', type: 'Person', kind: 'Actor' }],
    });
  }
  return { nodes, edges, nowTick, arcs };
}

function makeStubLivingWorld(): LivingWorldController {
  const view: EngineLivingWorldView = {
    mode: 'auto',
    revision: 'r1',
    lastTick: 0,
    nsfwMode: false,
    busy: false,
    nowTick: 1440,
    originDate: null,
    unreadCount: 0,
    pulses: [],
    archivedPulses: [],
    agendas: [],
  };
  return {
    read: () => view,
    setMode: async () => {},
    evolveNow: async () => ({ ok: true }),
    toggleWatch: async () => {},
    markRead: async () => {},
  };
}

function makeStubOverview(withCommunities = false): FactionOverview {
  return {
    scope: 'story',
    spoilers: false,
    includeCanonBase: false,
    revision: 'r1',
    communities: withCommunities
      ? [
          {
            id: 'comm_1',
            name: '北港同盟',
            namingBasis: 'org',
            namingSource: { labels: ['北港同盟'] },
            colorIndex: 0,
            memberCount: 2,
            memberIds: ['p_a', 'p_b'],
            hasPlayer: true,
            primaryOrgs: [],
            internalBondTendency: 'ally',
            internalEdgeCount: 1,
            internalConflictCount: 0,
            cohesion: 1,
            coreHubs: [{ entityId: 'p_a', name: '林湾', isPlayer: true, intraDegree: 1, bridgeDegree: 0, hubScore: 2 }],
            bridges: [],
            totalBridgeCount: 0,
            recentAnchors: [],
          },
        ]
      : [],
    bridges: [],
    totalBridgeCount: 0,
    unclustered: { count: 0, preview: [] },
    stats: {
      communityCount: withCommunities ? 1 : 0,
      clusteredPeople: withCommunities ? 2 : 0,
      unclusteredPeople: 0,
      allyBridges: 0,
      conflictBridges: 0,
    },
  };
}

afterEach(() => {
  setLang('zh');
  vi.unstubAllGlobals();
});

// ===========================================================================
// 1. U-01: Preserve active tab when toggling 「两线对照（含剧透）」
// ===========================================================================
describe('U-01: Keep active tab when toggling Two-Line Compare', () => {
  it('stays on map / list / overview when entering compare, falls back to lastEvents from non-event tabs, and preserves tab when leaving compare', () => {
    installMiniDom();
    const g = makeEventGraph(6);
    const panel = new GraphPanel(
      () => ({ pack: g, current: g, spoilers: false }),
      () => {},
      async () => {},
      () => [],
      () => ({ now: [], changes: [], hidden: 0 }),
      () => ({ people: [], hidden: 0 }),
      () => ({ rows: [], hidden: 0 }),
    );
    panel.livingWorld = makeStubLivingWorld();

    // From map -> compare stays on map
    panel.openAt({ mode: 'current', panel: 'map' });
    const root = panel.el as unknown as MiniEl;
    expect(root.dataset.panel).toBe('map');

    root.querySelector('[data-act="compare"]')!.click();
    expect(root.querySelector('[data-act="compare"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(root.dataset.panel).toBe('map');

    // Switch to list inside compare -> updates lastEvents -> switch back to 本局 stays on list
    root.querySelector('[data-act="list"]')!.click();
    expect(root.dataset.panel).toBe('list');
    root.querySelector('[data-mode="current"]')!.click();
    expect(root.querySelector('[data-act="compare"]')!.getAttribute('aria-pressed')).toBe('false');
    expect(root.dataset.panel).toBe('list');

    // Enter compare from list -> stays on list
    root.querySelector('[data-act="compare"]')!.click();
    expect(root.dataset.panel).toBe('list');

    // Inside compare, switch to map -> switch back to 原作 -> stays cleanly on map!
    root.querySelector('[data-act="map"]')!.click();
    expect(root.dataset.panel).toBe('map');
    root.querySelector('[data-mode="pack"]')!.click();
    expect(root.dataset.panel).toBe('map');
    expect(root.querySelector('[data-mode="pack"]')!.getAttribute('aria-pressed')).toBe('true');

    // Enter compare from overview -> stays on overview
    root.querySelector('[data-act="overview"]')!.click();
    expect(root.dataset.panel).toBe('overview');
    root.querySelector('[data-act="compare"]')!.click();
    expect(root.dataset.panel).toBe('overview');

    // Switch to map, then move to non-event tabs (pulses / relations / nature / members) -> compare falls back to lastEvents ('map')
    root.querySelector('[data-act="map"]')!.click();
    expect(root.dataset.panel).toBe('map');
    for (const tab of ['pulses', 'relations', 'nature', 'members'] as WorldlinePanel[]) {
      root.querySelector(`[data-act="${tab}"]`)!.click();
      expect(root.dataset.panel).toBe(tab);
      root.querySelector('[data-act="compare"]')!.click();
      expect(root.querySelector('[data-act="compare"]')!.getAttribute('aria-pressed')).toBe('true');
      expect(root.dataset.panel).toBe('map');
    }
  });
});

// ===========================================================================
// 2. U-02: Consistent repeat-click no-op across all 7 main tabs
// ===========================================================================
describe('U-02: Repeat-clicking any active main tab is a clean no-op', () => {
  it('never toggles nature or members back to overview/map on repeat click across all 7 tabs', () => {
    installMiniDom();
    const g = makeEventGraph(4);
    const panel = new GraphPanel(
      () => ({ pack: g, current: g, spoilers: false }),
      () => {},
      async () => {},
      () => [],
      () => ({ now: [{ id: 'org1', name: '港务署', leader: '林湾', members: ['周澜'], status: null }], changes: [], hidden: 0 }),
      () => ({ people: [{ id: 'p1', name: '林湾', versions: [] }], hidden: 0 }),
      () => ({ rows: [], hidden: 0 }),
    );
    panel.livingWorld = makeStubLivingWorld();
    panel.openAt({ mode: 'current', panel: 'overview' });
    const root = panel.el as unknown as MiniEl;

    const allTabs: WorldlinePanel[] = ['overview', 'list', 'map', 'pulses', 'relations', 'nature', 'members'];
    for (const tab of allTabs) {
      root.querySelector(`[data-act="${tab}"]`)!.click();
      expect(root.dataset.panel).toBe(tab);
      // Repeat click on active tab must stay on exact same tab!
      root.querySelector(`[data-act="${tab}"]`)!.click();
      expect(root.dataset.panel).toBe(tab);
      expect(root.querySelector(`[data-act="${tab}"]`)!.getAttribute('aria-pressed')).toBe('true');
    }
  });
});

// ===========================================================================
// 3. U-03: Canvas background follows host dark/light theme by default
// ===========================================================================
describe('U-03: Network canvas follows host theme with explicit lightOverride', () => {
  it('removes hardcoded light:true default and detects dark/light host theme cleanly from DOM and computed bg', () => {
    expect(netDefaults().light).toBe(false);

    // Unknown / dark default -> false
    const dom1 = installMiniDom();
    expect(detectCanvasLightTheme(dom1.body as unknown as Element)).toBe(false);

    // document.documentElement data-ce-theme="light" -> true
    dom1.documentElement.dataset.ceTheme = 'light';
    expect(detectCanvasLightTheme(dom1.body as unknown as Element)).toBe(true);

    // Ancestor / self data-ce-theme="dark" overrides documentElement
    dom1.body.dataset.ceTheme = 'dark';
    expect(detectCanvasLightTheme(dom1.body as unknown as Element)).toBe(false);

    // Computed light background fallback when no theme attribute is set
    const dom2 = installMiniDom({ bodyBg: 'rgb(245, 247, 250)' });
    expect(detectCanvasLightTheme(dom2.body as unknown as Element)).toBe(true);

    // Computed dark background fallback
    const dom3 = installMiniDom({ bodyBg: 'rgb(24, 26, 32)' });
    expect(detectCanvasLightTheme(dom3.body as unknown as Element)).toBe(false);
  });

  it('keeps lightOverride=null when saved?.light is undefined (never persists light:true automatically), tracks host theme, and persists explicit user toggles', () => {
    const dom = installMiniDom({ ceTheme: 'dark' });
    const savedCalls: Array<Record<string, boolean>> = [];
    const g = makeEventGraph(6);
    const panel = new GraphPanel(
      () => ({ pack: g, current: g, spoilers: false }),
      () => {},
    );
    panel.configureView({}, (v) => savedCalls.push(v));

    // Must NOT persist anything during configureView
    expect(savedCalls).toHaveLength(0);
    expect(panel.isLightCanvas()).toBe(false);

    panel.openAt({ mode: 'current', panel: 'map' });
    const root = panel.el as unknown as MiniEl;
    expect(root.querySelector('.cn-work')!.dataset.light).toBe('false');
    const lightChk = root.querySelector<MiniEl>('input[data-layer="light"]')!;
    expect(lightChk.checked).toBe(false);
    expect(savedCalls).toHaveLength(0);

    // Dark-canvas SVG uses CSS variable colors (no hardcoded light-only lock)
    expect(root.querySelector('.cn-svg')!.innerHTML).toContain('var(--cn-sub, #718092)');

    // Host switches to light theme while lightOverride === null -> canvas follows automatically!
    dom.documentElement.dataset.ceTheme = 'light';
    expect(panel.isLightCanvas()).toBe(true);
    panel.refresh();
    expect(root.querySelector('.cn-work')!.dataset.light).toBe('true');
    expect(root.querySelector<MiniEl>('input[data-layer="light"]')!.checked).toBe(true);
    expect(savedCalls).toHaveLength(0);

    // User manually toggles checkbox OFF -> sets explicit lightOverride=false & persists via callback
    const chk2 = root.querySelector<MiniEl>('input[data-layer="light"]')!;
    chk2.checked = false;
    chk2.dispatchEvent({ type: 'change', target: chk2, bubbles: true });
    expect(savedCalls).toEqual([{ light: false }]);
    expect(panel.isLightCanvas()).toBe(false);
    expect(root.querySelector('.cn-work')!.dataset.light).toBe('false');

    // Re-opening honors explicit saved override even when host is dark
    const panel2 = new GraphPanel(() => ({ pack: g, current: g, spoilers: false }), () => {});
    dom.documentElement.dataset.ceTheme = 'dark';
    panel2.configureView({ light: true }, (v) => savedCalls.push(v));
    expect(panel2.isLightCanvas()).toBe(true);
    panel2.openAt({ mode: 'current', panel: 'map' });
    expect((panel2.el as unknown as MiniEl).querySelector('.cn-work')!.dataset.light).toBe('true');
  });
});

// ===========================================================================
// 4. U-05: Causal Network showAll + yellow warning + playedOnly + page jump + 1,665 perf
// ===========================================================================
describe('U-05: Causal Network showAll, yellow ⚠ warning, playedOnly toggle, page jump & 1,665-event perf', () => {
  it('renders Paged | Show All (N) in Causal Network with yellow ⚠ strictly when N > 200', () => {
    installMiniDom();
    // Small graph (N = 60 <= 200): toggle present, NO yellow warning
    const smallG = makeEventGraph(60);
    const smallPanel = new GraphPanel(() => ({ pack: smallG, current: smallG, spoilers: false }), () => {});
    smallPanel.openAt({ mode: 'current', panel: 'map' });
    const smallRoot = smallPanel.el as unknown as MiniEl;
    expect(smallRoot.querySelector('[data-act="net-paged"]')).not.toBeNull();
    expect(smallRoot.querySelector('[data-act="net-show-all"]')!.textContent).toContain('60');
    expect(smallRoot.querySelector('.cn-all-warn')).toBeNull();

    // Large graph (N = 250 > 200): yellow ⚠ warning rendered with zh & en tooltips
    const largeG = makeEventGraph(250);
    const largePanel = new GraphPanel(() => ({ pack: largeG, current: largeG, spoilers: false }), () => {});
    largePanel.openAt({ mode: 'current', panel: 'map' });
    const largeRoot = largePanel.el as unknown as MiniEl;
    const warnZh = largeRoot.querySelector('.cn-all-warn')!;
    expect(warnZh).not.toBeNull();
    expect(warnZh.textContent).toBe('⚠');
    expect(warnZh.getAttribute('title')).toBe('节点较多，展开全部可能略有卡顿');
    expect(warnZh.getAttribute('aria-label')).toBe('节点较多，展开全部可能略有卡顿');

    // English tooltip check
    setLang('en');
    largePanel.refresh();
    const warnEn = largeRoot.querySelector('.cn-all-warn')!;
    expect(warnEn.getAttribute('title')).toBe('Many nodes — showing all may feel slower');

    // Clicking Show All expands all 250 events (285 nodes / 833 edges -> HTML5 Canvas 2D renderer) and hides pagination
    setLang('zh');
    largePanel.refresh();
    expect(largeRoot.querySelector('.cn-work')!.dataset.renderer).toBe('svg');
    expect(largeRoot.querySelectorAll('.cn-node.cn-Event').length).toBeGreaterThan(0);

    largeRoot.querySelector('[data-act="net-show-all"]')!.click();
    expect(largeRoot.querySelector('[data-act="net-show-all"]')!.getAttribute('aria-pressed')).toBe('true');
    const work = largeRoot.querySelector('.cn-work')!;
    expect(work.dataset.showAll).toBe('true');
    expect(work.dataset.huge).toBe('true');
    expect(work.dataset.renderer).toBe('canvas');
    expect(largeRoot.querySelector('.cn-pagination')).toBeNull();
    const canvasEl = largeRoot.querySelector<MiniEl>('canvas.cn-canvas')!;
    expect(canvasEl).not.toBeNull();
    expect(largeRoot.querySelectorAll('.cn-node')).toHaveLength(0);
    expect(largeRoot.querySelector('.cn-stage')!.querySelectorAll('*').length).toBeLessThan(30);
    const canvasStats = (canvasEl as any).__cnStats?.();
    expect(canvasStats).toBeDefined();
    expect(canvasStats.renderCount).toBeGreaterThanOrEqual(1);
    expect(canvasStats.drawnNodes + canvasStats.culledNodes).toBeGreaterThanOrEqual(250);
    expect(canvasStats.drawnNodes).toBeGreaterThanOrEqual(250);
    expect(canvasStats.drawnEdges).toBeGreaterThan(0);
    expect(largeRoot.querySelector('.cn-range')!.textContent).toContain('250');
    const eventCountText = largeRoot.querySelector('input[data-layer="Event"]')?.parentElement?.querySelector('small')?.textContent;
    expect(eventCountText).toBe('250');

    // Switching back to Paged restores pagination and small-graph SVG renderer
    largeRoot.querySelector('[data-act="net-paged"]')!.click();
    expect(largeRoot.querySelector('[data-act="net-paged"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(largeRoot.querySelector('.cn-pagination')).not.toBeNull();
    expect(largeRoot.querySelector('.cn-work')!.dataset.renderer).toBe('svg');
    expect(largeRoot.querySelector('canvas.cn-canvas')).toBeNull();
    expect(largeRoot.querySelectorAll('.cn-node.cn-Event').length).toBeGreaterThan(0);
  });

  it('scales down force-layout rounds for huge showAll graphs and lays out N = 1,665 events smoothly without NaN or freeze', () => {
    expect(LARGE_SHOW_ALL_WARN_THRESHOLD).toBe(200);
    expect(layoutRoundsForCount(120)).toEqual({ rounds: 24, pullRounds: 16 });
    expect(layoutRoundsForCount(400).rounds).toBeLessThan(24);
    expect(layoutRoundsForCount(1500).rounds).toBeLessThanOrEqual(6);

    const hugeG = makeEventGraph(1665);
    const opts = { ...netDefaults(), showAll: true };
    const t0 = performance.now();
    const net = makeNetwork(hugeG, [], opts, 1280, 760);
    const elapsedMs = performance.now() - t0;

    expect(net.showAll).toBe(true);
    expect(net.hugeGraph).toBe(true);
    expect(net.total).toBe(1665);
    expect(net.pages).toBe(1);
    expect(net.nodes.filter((v) => v.kind === 'Event')).toHaveLength(1665);
    expect(elapsedMs).toBeLessThan(1500);
    for (const v of net.nodes) {
      expect(Number.isFinite(v.x)).toBe(true);
      expect(Number.isFinite(v.y)).toBe(true);
      expect(v.x).toBeGreaterThanOrEqual(0);
      expect(v.y).toBeGreaterThanOrEqual(0);
      expect(v.x).toBeLessThanOrEqual(net.width);
      expect(v.y).toBeLessThanOrEqual(net.height);
    }
    const html = networkHtml(net, opts, false);
    expect(html).toContain('data-huge="true"');
    expect(html).toContain('data-show-all="true"');
  });

  it('filters played/in-progress (+ contemporary secret when spoilers ON) events via 「仅看本局经历」 toggle and handles 0-played empty state', () => {
    installMiniDom();
    // Helper unit check
    expect(isPlayedEventNode({ id: 'a', title: 'A', lane: 'RUNTIME', tick: 1, when: '', summary: '', status: 'runtime' })).toBe(true);
    expect(isPlayedEventNode({ id: 'b', title: 'B', lane: 'HARD', tick: 1, when: '', summary: '', status: 'occurred' })).toBe(true);
    expect(isPlayedEventNode({ id: 'c', title: 'C', lane: 'SOFT', tick: 1, when: '', summary: '', status: 'diverged' })).toBe(true);
    expect(isPlayedEventNode({ id: 'd', title: 'D', lane: 'SOFT', tick: 1, when: '', summary: '', status: 'pending', inProgress: true })).toBe(true);
    expect(isPlayedEventNode({ id: 'e', title: 'E', lane: 'HARD', tick: 999, when: '', summary: '', status: 'future' })).toBe(false);
    expect(isPlayedEventNode({ id: 'f', title: 'F', lane: 'FREE', tick: 999, when: '', summary: '', status: 'unscheduled' })).toBe(false);
    expect(isPlayedEventNode({ id: 'g', title: 'G', lane: 'HARD', tick: 999, when: '', summary: '', status: 'occurred', masked: true })).toBe(false);

    // 240 total events: 10 played + 1 inProgress + 229 unplayed future; with spoilers ON +1 contemporary secret runtime event
    let spoilersOn = false;
    const panel = new GraphPanel(
      () => ({
        pack: makeEventGraph(240),
        current: makeEventGraph(240, { playedCount: 10, withInProgress: true, withSecretRuntime: spoilersOn }),
        spoilers: spoilersOn,
      }),
      (v) => { spoilersOn = v; },
    );

    panel.openAt({ mode: 'current', panel: 'map' });
    const root = panel.el as unknown as MiniEl;

    // Toggle exists in 本局 → 因果图 → 关系网; initially unchecked (240 events -> yellow ⚠ shown)
    const playedChk = root.querySelector<MiniEl>('.cn-played-only-input')!;
    expect(playedChk).not.toBeNull();
    expect(playedChk.checked).toBe(false);
    expect(root.querySelector('.cn-all-warn')).not.toBeNull();

    // Check 「仅看本局经历」 -> drops from 240 to 11 (10 played + 1 inProgress), warning disappears!
    playedChk.checked = true;
    playedChk.dispatchEvent({ type: 'change', target: playedChk, bubbles: true });
    expect(root.querySelector<MiniEl>('.cn-played-only-input')!.checked).toBe(true);
    expect(root.querySelector('[data-act="net-show-all"]')!.textContent).toContain('11');
    expect(root.querySelector('.cn-all-warn')).toBeNull();
    expect(root.querySelectorAll('.cn-node.cn-Event')).toHaveLength(11);

    // Turn spoilers ON while 「仅看本局经历」 is checked -> contemporary secret runtime event included (12)!
    const spoilChk = root.querySelector<MiniEl>('.cg-spoil')!;
    spoilChk.checked = true;
    spoilChk.dispatchEvent({ type: 'change', target: spoilChk, bubbles: true });
    expect(root.querySelector('[data-act="net-show-all"]')!.textContent).toContain('12');
    expect(root.querySelectorAll('.cn-node.cn-Event')).toHaveLength(12);

    // Switch to 原作 mode -> 「仅看本局经历」 toggle is hidden
    root.querySelector('[data-mode="pack"]')!.click();
    expect(root.querySelector('.cn-played-only')).toBeNull();

    // Zero played events edge case -> shows friendly empty card with one-click recovery button
    const zeroPlayedG = makeEventGraph(10, { playedCount: 0 });
    expect(filterPlayedEventsGraph(zeroPlayedG).nodes).toHaveLength(0);
    const emptyPanel = new GraphPanel(
      () => ({ pack: zeroPlayedG, current: zeroPlayedG, spoilers: false }),
      () => {},
    );
    emptyPanel.openAt({ mode: 'current', panel: 'map' });
    const eRoot = emptyPanel.el as unknown as MiniEl;
    const eChk = eRoot.querySelector<MiniEl>('.cn-played-only-input')!;
    eChk.checked = true;
    eChk.dispatchEvent({ type: 'change', target: eChk, bubbles: true });
    const clearBtn = eRoot.querySelector('[data-act="clear-played-only"]')!;
    expect(clearBtn).not.toBeNull();
    clearBtn.click();
    expect(eRoot.querySelector<MiniEl>('.cn-played-only-input')!.checked).toBe(false);
    expect(eRoot.querySelectorAll('.cn-node.cn-Event')).toHaveLength(10);
  });

  it('supports inline page jump via Enter and blur/focusout with safe 1..N clamping', () => {
    installMiniDom();
    // 120 events at canvas clientWidth 1280 (stageW = 1064 -> pageSize 16) => 8 pages
    const g = makeEventGraph(120);
    const panel = new GraphPanel(() => ({ pack: g, current: g, spoilers: false }), () => {});
    panel.openAt({ mode: 'current', panel: 'map' });
    const root = panel.el as unknown as MiniEl;

    const jump1 = root.querySelector<MiniEl>('input.cn-page-jump')!;
    expect(jump1).not.toBeNull();
    expect(jump1.getAttribute('type')).toBe('number');
    expect(jump1.getAttribute('min')).toBe('1');
    expect(jump1.getAttribute('max')).toBe('8');
    expect(jump1.value).toBe('1');

    // Jump to page 4 via Enter
    jump1.value = '4';
    jump1.dispatchEvent({ type: 'keydown', key: 'Enter', target: jump1, bubbles: true });
    expect(root.querySelector<MiniEl>('input.cn-page-jump')!.value).toBe('4');

    // Clamp > max (999 -> 8) via blur
    const jump2 = root.querySelector<MiniEl>('input.cn-page-jump')!;
    jump2.value = '999';
    jump2.dispatchEvent({ type: 'blur', target: jump2, bubbles: false });
    expect(root.querySelector<MiniEl>('input.cn-page-jump')!.value).toBe('8');

    // Clamp < 1 (0 -> 1) via focusout
    const jump3 = root.querySelector<MiniEl>('input.cn-page-jump')!;
    jump3.value = '0';
    jump3.dispatchEvent({ type: 'focusout', target: jump3, bubbles: true });
    expect(root.querySelector<MiniEl>('input.cn-page-jump')!.value).toBe('1');

    // Non-numeric restores current page safely without error
    const jump4 = root.querySelector<MiniEl>('input.cn-page-jump')!;
    jump4.value = 'abc';
    jump4.dispatchEvent({ type: 'blur', target: jump4, bubbles: false });
    expect(root.querySelector<MiniEl>('input.cn-page-jump')!.value).toBe('1');
  });
});

// ===========================================================================
// 5. U-06: Show top-right 「剧透」 checkbox across ALL 7 tabs in 本局 mode
// ===========================================================================
describe('U-06: Show top-right Spoilers checkbox on all 7 tabs in Story (本局) mode', () => {
  it('renders .cg-spoil across all 7 tabs including Relations (web / factions / table) and toggles hidden personas in place', () => {
    installMiniDom();
    const g = makeEventGraph(4);
    let spoilersState = false;
    const secretIdRow: RelationsView['rows'][number] = {
      ids: ['p_a', 'p_mask'],
      a: '林湾',
      b: '夜行客',
      state: 'now',
      source: 'pack',
      bond: '',
      when: null,
      identityLink: {
        mode: 'same_body',
        secrecy: 'secret',
        knowerNames: [],
        note: '暗中化身',
        source: 'pack',
      },
    };
    const publicRow: RelationsView['rows'][number] = {
      ids: ['p_a', 'p_b'],
      a: '林湾',
      b: '周澜',
      state: 'now',
      source: 'play',
      bond: '同行者',
      when: 'D1 09:00',
    };

    const panel = new GraphPanel(
      () => ({ pack: g, current: g, spoilers: spoilersState }),
      (v) => { spoilersState = v; },
      async () => {},
      () => [],
      () => ({ now: [], changes: [], hidden: 0 }),
      () => ({ people: [], hidden: 0 }),
      (spoilers) => ({ rows: spoilers ? [publicRow, secretIdRow] : [publicRow], hidden: 0 }),
    );
    panel.livingWorld = makeStubLivingWorld();
    panel.getCommunities = () => makeStubOverview(true);

    panel.openAt({ mode: 'current', panel: 'overview' });
    const root = panel.el as unknown as MiniEl;

    // Verify all 7 tabs show .cg-spoil in mode='current'
    const allTabs: WorldlinePanel[] = ['overview', 'list', 'map', 'pulses', 'relations', 'nature', 'members'];
    for (const tab of allTabs) {
      root.querySelector(`[data-act="${tab}"]`)!.click();
      const chk = root.querySelector<MiniEl>('.cg-spoil');
      expect(chk, `missing .cg-spoil on tab ${tab}`).not.toBeNull();
      expect(chk!.checked).toBe(false);
    }

    // Inside 本局 → 关系: verify web, factions, and table all show .cg-spoil and toggle in place!
    root.querySelector('[data-act="relations"]')!.click();
    expect(root.querySelectorAll('.cn-wire.cn-SameBody')).toHaveLength(0);

    // Toggle spoilers ON in 关系网 -> immediately renders M15 hidden persona wire!
    const chkWeb = root.querySelector<MiniEl>('.cg-spoil')!;
    chkWeb.checked = true;
    chkWeb.dispatchEvent({ type: 'change', target: chkWeb, bubbles: true });
    expect(spoilersState).toBe(true);
    expect(root.querySelectorAll('.cn-wire.cn-SameBody')).toHaveLength(1);

    // Switch to 势力格局 -> .cg-spoil still visible and checked
    root.querySelector('[data-act="factions"]')!.click();
    expect(root.querySelector<MiniEl>('.cg-spoil')!.checked).toBe(true);

    // Switch to 列表 -> .cg-spoil visible and checked, hidden identity row shown; uncheck hides it immediately
    root.querySelector('[data-act="classic"]')!.click();
    const chkTable = root.querySelector<MiniEl>('.cg-spoil')!;
    expect(chkTable.checked).toBe(true);
    expect(root.querySelectorAll('tr.cg-row-identity')).toHaveLength(1);

    chkTable.checked = false;
    chkTable.dispatchEvent({ type: 'change', target: chkTable, bubbles: true });
    expect(spoilersState).toBe(false);
    expect(root.querySelectorAll('tr.cg-row-identity')).toHaveLength(0);
  });
});

// ===========================================================================
// 6. B-10: Empty-state one-click 「开启叠加原作基础关系」 in Relations Network
// ===========================================================================
describe('B-10: One-click enable canon base overlay button in Relations Network empty state', () => {
  it('renders prominent 开启叠加原作基础关系 button when played=0 and canon base exists, enables overlay and re-renders immediately on click', () => {
    installMiniDom();
    const g = makeEventGraph(4);
    const canonRow: RelationsView['rows'][number] = {
      ids: ['p_a', 'p_b'],
      a: '林湾',
      b: '周澜',
      state: 'now',
      source: 'pack',
      overlay: true,
      bond: '旧日同窗',
      when: null,
    };

    const panel = new GraphPanel(
      () => ({ pack: g, current: g, spoilers: false }),
      () => {},
      async () => {},
      () => [],
      () => null,
      () => null,
      (_spoilers, scope: RelationshipScope, includeCanonBase?: boolean) => {
        if (scope === 'canon') return { rows: [canonRow], hidden: 0 };
        if (scope === 'story' && includeCanonBase) return { rows: [canonRow], hidden: 0 };
        return { rows: [], hidden: 0 };
      },
    );

    panel.openAt({ mode: 'current', panel: 'relations' });
    const root = panel.el as unknown as MiniEl;

    // Empty state card renders prominent one-click button
    const card = root.querySelector('.cn-empty-card')!;
    expect(card).not.toBeNull();
    const enableBtn = root.querySelector<MiniEl>('[data-act="enable-canon-base"]')!;
    expect(enableBtn).not.toBeNull();
    expect(enableBtn.textContent).toBe('开启叠加原作基础关系');
    expect(root.querySelector<MiniEl>('.cn-canon-base')!.checked).toBe(false);

    // Click button -> enables overlay, syncs top checkbox, and immediately renders PackBase network!
    enableBtn.click();
    expect(root.querySelector<MiniEl>('.cn-canon-base')!.checked).toBe(true);
    expect(root.querySelector('[data-act="enable-canon-base"]')).toBeNull();
    expect(root.querySelectorAll('.cn-wire.cn-PackBase')).toHaveLength(1);
  });

  it('omits the overlay button when pack has no canon relations or overlay is already enabled', () => {
    installMiniDom();
    const g = makeEventGraph(4);
    const noCanonPanel = new GraphPanel(
      () => ({ pack: g, current: g, spoilers: false }),
      () => {},
      async () => {},
      () => [],
      () => null,
      () => null,
      () => ({ rows: [], hidden: 0 }),
    );
    noCanonPanel.openAt({ mode: 'current', panel: 'relations' });
    const root = noCanonPanel.el as unknown as MiniEl;
    expect(root.querySelector('[data-act="enable-canon-base"]')).toBeNull();

    // Direct helper check for overlayEnabled=true vs sharedOnly=true
    const enabledHtml = emptyRelationsNetworkHtml({ canEnableCanonBase: false, overlayEnabled: true, sharedOnly: false });
    expect(enabledHtml).toContain('cn-empty-card');
    expect(enabledHtml).not.toContain('data-act="enable-canon-base"');

    setLang('en');
    const enCard = emptyRelationsNetworkHtml({ canEnableCanonBase: true, overlayEnabled: false, sharedOnly: false });
    expect(enCard).toContain('Overlay canon base relations');
  });
});

// ===========================================================================
// 7. i18n.ts shared contract (B-05 + B-08 + U-05/B-10)
// ===========================================================================
describe('i18n.ts contract: B-05 paused-guard, B-08 plain-Chinese ZH (EN intact), and U-05/B-10 keys', () => {
  it('exposes phase_paused_guard and all U-05/B-10 keys in both zh and en', () => {
    setLang('zh');
    expect(t('phase_paused_guard')).toBe('已暂停保护');
    expect(t('netShowAllWarn')).toBe('节点较多，展开全部可能略有卡顿');
    expect(t('netPlayedOnly')).toBe('仅看本局经历');
    expect(t('netPageJump')).toBe('跳转到指定分组');
    expect(t('graph.factionsEmptyEnableBase')).toBe('开启叠加原作基础关系');

    setLang('en');
    expect(t('phase_paused_guard')).toBe('Paused (guard)');
    expect(t('netShowAllWarn')).toBe('Many nodes — showing all may feel slower');
    expect(t('netPlayedOnly')).toBe('Played only');
    expect(t('netPageJump')).toBe('Jump to group');
    expect(t('graph.factionsEmptyEnableBase')).toBe('Overlay canon base relations');
  });

  it('applies all B-08 plain-Chinese improvements strictly on zh while preserving every en entry intact', () => {
    setLang('zh');
    expect(t('hardCount')).toBe('必达主线节点（HARD）');
    expect(t('g_lane_HARD')).toBe('必达主线（HARD）');
    expect(t('secPersona')).toBe('玩家人设（Persona）');
    expect(t('secCopilot')).toBe('AI 许愿副驾（Copilot）');
    expect(t('horaeDetected')).toBe('时间追踪扩展（Horae）记录的剧情时间');
    expect(t('followHoraeTime')).toBe('故事时间跟随时间追踪（Horae）');
    expect(t('step_profile')).toBe('读取玩家人设（Persona）');
    expect(t('step_horae')).toBe('等待时间追踪（Horae）');
    expect(t('idSource_persona')).toBe('玩家人设（Persona）');
    expect(t('combatSrc_persona')).toBe('玩家人设（Persona）');
    expect(t('relSource_persona')).toBe('读自玩家人设（Persona）');
    expect(t('naturePlayer')).toBe('（你的角色，读自玩家人设 Persona）');
    expect(t('naturePersona')).toBe('读自玩家人设（改了人设后点「更新本局身份」重读）');
    expect(t('existingChat')).toBe('这是已有对话：绑定后会按所选范围处理旧消息（不会重置玩家人设、物品或时间追踪状态）。');
    expect(t('leapHint')).toContain('必达主线节点（HARD 事件）');

    // All English entries stay intact!
    setLang('en');
    expect(t('hardCount')).toBe('Hard anchors');
    expect(t('g_lane_HARD')).toBe('HARD — must happen');
    expect(t('secPersona')).toBe('Persona');
    expect(t('secCopilot')).toBe('Copilot');
    expect(t('horaeDetected')).toBe('Story time recorded by Horae');
    expect(t('followHoraeTime')).toBe('Follow Horae story time');
    expect(t('step_profile')).toBe('read Persona');
    expect(t('step_horae')).toBe('wait for Horae');
    expect(t('idSource_persona')).toBe('Persona');
    expect(t('combatSrc_persona')).toBe('Persona');
    expect(t('relSource_persona')).toBe('from the Persona');
    expect(t('naturePlayer')).toBe('(your character, from the Persona)');
    expect(t('naturePersona')).toContain('From the Persona');
    expect(t('existingChat')).toContain('Existing chat: messages will be examined once after binding');
    expect(t('leapHint')).toContain('HARD events always happen');
  });
});
