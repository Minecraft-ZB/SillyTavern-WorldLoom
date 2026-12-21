import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_WORLD_COLORS,
  GraphPanel,
  ST3D_BASE_RADIUS,
  buildSpacetimeSceneModel,
  conduitLengthScaleForCount,
  setLang,
  spinePointAt,
  t,
  type ConvergenceConfig,
  type CrossWorldRipple,
  type Spacetime3DCallbacks,
  type Spacetime3DController,
  type Spacetime3DMountApi,
  type Spacetime3DState,
  type SpacetimeConduit,
  type SpacetimeGraphInput,
  type SpacetimeSceneModel,
} from '../../src/core';
import type { GraphData } from '../../src/core/ui/graph';
import { mountSpacetimePanel } from '../../src/core/ui/spacetime-panel';
import { tick } from './fake';

// -------------------------------------------------------------------------------------------------
// Lightweight Node Mini-DOM Shim (for mountSpacetimePanel & GraphPanel unit tests)

class FakeClassList {
  private set = new Set<string>();
  constructor(private el: FakeEl) {}
  sync(val: string) {
    this.set = new Set(String(val || '').split(/\s+/).filter(Boolean));
  }
  private flush() {
    this.el._attrs.set('class', [...this.set].join(' '));
  }
  add(...cs: string[]) {
    for (const c of cs) if (c) this.set.add(c);
    this.flush();
  }
  remove(...cs: string[]) {
    for (const c of cs) this.set.delete(c);
    this.flush();
  }
  contains(c: string) {
    return this.set.has(c);
  }
  toggle(c: string, force?: boolean) {
    const on = force === undefined ? !this.set.has(c) : !!force;
    if (on) this.set.add(c);
    else this.set.delete(c);
    this.flush();
    return on;
  }
}

const VOID_TAGS = new Set(['input', 'br', 'hr', 'img', 'meta', 'link', 'col', 'area', 'base', 'path', 'rect', 'line', 'circle', 'polygon']);

function decodeHtml(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function kebab(s: string): string {
  return s.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
}

class FakeEl {
  tagName: string;
  parentElement: FakeEl | null = null;
  children: FakeEl[] = [];
  _attrs = new Map<string, string>();
  _listeners = new Map<string, Array<(e: unknown) => void>>();
  classList: FakeClassList;
  style: {
    display: string;
    transform: string;
    cursor: string;
    background: string;
    color: string;
    _m: Map<string, string>;
    setProperty(k: string, v: string): void;
    removeProperty(k: string): void;
    getPropertyValue(k: string): string;
  } = {
    display: '',
    transform: '',
    cursor: '',
    background: '',
    color: '',
    _m: new Map<string, string>(),
    setProperty(k: string, v: string) {
      this._m.set(k, v);
    },
    removeProperty(k: string) {
      this._m.delete(k);
    },
    getPropertyValue(k: string) {
      return this._m.get(k) || '';
    },
  };
  tabIndex = 0;
  hidden = false;
  checked = false;
  disabled = false;
  value = '';
  clientWidth = 1280;
  clientHeight = 760;
  width = 320;
  height = 320;
  scrollTop = 0;
  scrollLeft = 0;
  scrollHeight = 400;
  offsetTop = 0;
  offsetLeft = 0;
  offsetHeight = 40;
  isContentEditable = false;
  private _text = '';

  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
    this.classList = new FakeClassList(this);
  }

  get isConnected(): boolean {
    return true;
  }
  get id(): string {
    return this._attrs.get('id') || '';
  }
  set id(v: string) {
    this._attrs.set('id', v);
  }
  get className(): string {
    return this._attrs.get('class') || '';
  }
  set className(v: string) {
    this._attrs.set('class', v);
    this.classList.sync(v);
  }
  get textContent(): string {
    return this._text + this.children.map((c) => c.textContent).join('');
  }
  set textContent(v: string) {
    this.children = [];
    this._text = String(v ?? '');
  }
  get dataset(): Record<string, string | undefined> {
    const self = this;
    return new Proxy(
      {},
      {
        get(_t, prop: string) {
          return self._attrs.get('data-' + kebab(prop));
        },
        set(_t, prop: string, val: unknown) {
          self._attrs.set('data-' + kebab(prop), String(val));
          return true;
        },
      },
    );
  }

  setAttribute(k: string, v: string) {
    const lk = k.toLowerCase();
    this._attrs.set(lk, String(v));
    if (lk === 'class') this.classList.sync(String(v));
    if (lk === 'hidden') this.hidden = true;
    if (lk === 'value') this.value = String(v);
    if (lk === 'checked') this.checked = true;
    if (lk === 'disabled') this.disabled = true;
  }
  getAttribute(k: string): string | null {
    return this._attrs.get(k.toLowerCase()) ?? null;
  }
  removeAttribute(k: string) {
    const lk = k.toLowerCase();
    this._attrs.delete(lk);
    if (lk === 'hidden') this.hidden = false;
  }
  hasAttribute(k: string): boolean {
    return this._attrs.has(k.toLowerCase());
  }

  appendChild(c: FakeEl) {
    c.parentElement = this;
    this.children.push(c);
    return c;
  }
  append(...cs: Array<FakeEl | string>) {
    for (const c of cs) {
      if (typeof c === 'string') this._text += c;
      else this.appendChild(c);
    }
  }
  replaceChildren(...cs: FakeEl[]) {
    this.children = [];
    this._text = '';
    for (const c of cs) this.appendChild(c);
  }
  remove() {
    if (!this.parentElement) return;
    const i = this.parentElement.children.indexOf(this);
    if (i >= 0) this.parentElement.children.splice(i, 1);
    this.parentElement = null;
  }
  replaceWith(...nodes: Array<FakeEl | string>) {
    const p = this.parentElement;
    if (!p) return;
    const i = p.children.indexOf(this);
    if (i < 0) return;
    const els = nodes.filter((n): n is FakeEl => n instanceof FakeEl);
    for (const el of els) el.parentElement = p;
    p.children.splice(i, 1, ...els);
    this.parentElement = null;
  }
  before(...nodes: Array<FakeEl | string>) {
    const p = this.parentElement;
    if (!p) return;
    const i = p.children.indexOf(this);
    if (i < 0) return;
    const els = nodes.filter((n): n is FakeEl => n instanceof FakeEl);
    for (const el of els) el.parentElement = p;
    p.children.splice(i, 0, ...els);
  }
  after(...nodes: Array<FakeEl | string>) {
    const p = this.parentElement;
    if (!p) return;
    const i = p.children.indexOf(this);
    if (i < 0) return;
    const els = nodes.filter((n): n is FakeEl => n instanceof FakeEl);
    for (const el of els) el.parentElement = p;
    p.children.splice(i + 1, 0, ...els);
  }
  get nextElementSibling(): FakeEl | null {
    const p = this.parentElement;
    if (!p) return null;
    const i = p.children.indexOf(this);
    return i >= 0 && i + 1 < p.children.length ? p.children[i + 1] : null;
  }
  focus() {}
  getBoundingClientRect() {
    return { left: 0, top: 0, width: this.clientWidth, height: this.clientHeight, right: this.clientWidth, bottom: this.clientHeight };
  }
  getContext() {
    return null;
  }

  addEventListener(type: string, fn: (e: unknown) => void) {
    let arr = this._listeners.get(type);
    if (!arr) {
      arr = [];
      this._listeners.set(type, arr);
    }
    arr.push(fn);
  }
  removeEventListener(type: string, fn: (e: unknown) => void) {
    const arr = this._listeners.get(type);
    if (!arr) return;
    const idx = arr.indexOf(fn);
    if (idx >= 0) arr.splice(idx, 1);
  }
  dispatchEvent(ev: { type: string; target?: FakeEl; key?: string; preventDefault?: () => void; stopPropagation?: () => void; isComposing?: boolean }) {
    let stopped = false;
    const e = {
      ...ev,
      target: ev.target ?? this,
      preventDefault: ev.preventDefault ?? (() => {}),
      stopPropagation: () => {
        stopped = true;
        ev.stopPropagation?.();
      },
    };
    let cur: FakeEl | null = this;
    while (cur) {
      const fns = cur._listeners.get(ev.type);
      if (fns) for (const fn of [...fns]) fn(e);
      if (stopped) break;
      cur = cur.parentElement;
    }
    return true;
  }
  click() {
    this.dispatchEvent({ type: 'click' });
  }

  get innerHTML(): string {
    return this._text;
  }
  set innerHTML(html: string) {
    this.children = [];
    this._text = '';
    parseHtmlInto(this, String(html || ''));
  }

  matches(sel: string): boolean {
    return sel.split(',').some((s) => matchSimple(this, s.trim()));
  }
  closest(sel: string): FakeEl | null {
    let cur: FakeEl | null = this;
    while (cur) {
      if (cur.matches(sel)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }
  querySelector(sel: string): FakeEl | null {
    return this.querySelectorAll(sel)[0] ?? null;
  }
  querySelectorAll(sel: string): FakeEl[] {
    const out: FakeEl[] = [];
    const walk = (n: FakeEl) => {
      for (const c of n.children) {
        if (c.matches(sel)) out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
}

function matchSimple(el: FakeEl, sel: string): boolean {
  if (!sel) return false;
  const parts = sel.split(/\s+/);
  const last = parts[parts.length - 1];
  if (!matchSingle(el, last)) return false;
  if (parts.length === 1) return true;
  let cur = el.parentElement;
  for (let i = parts.length - 2; i >= 0; i--) {
    let found = false;
    while (cur) {
      if (matchSingle(cur, parts[i])) {
        found = true;
        cur = cur.parentElement;
        break;
      }
      cur = cur.parentElement;
    }
    if (!found) return false;
  }
  return true;
}

function matchSingle(el: FakeEl, tok: string): boolean {
  const clean = tok.replace(/:not\([^)]*\)/g, '');
  if (tok.includes(':not([hidden])') && el.hidden) return false;
  const tagM = /^[a-z0-9-]+/i.exec(clean);
  if (tagM && el.tagName !== tagM[0].toUpperCase()) return false;
  for (const m of clean.matchAll(/#([a-z0-9_-]+)/gi)) if (el.id !== m[1]) return false;
  for (const m of clean.matchAll(/\.([a-z0-9_-]+)/gi)) if (!el.classList.contains(m[1])) return false;
  for (const m of clean.matchAll(/\[([a-z0-9_-]+)(?:=["']?([^"'\]]*)["']?)?\]/gi)) {
    const k = m[1].toLowerCase();
    if (m[2] !== undefined) {
      if (el.getAttribute(k) !== m[2]) return false;
    } else if (!el.hasAttribute(k) && !(k === 'hidden' && el.hidden)) {
      return false;
    }
  }
  return true;
}

function parseHtmlInto(root: FakeEl, html: string) {
  const stack: FakeEl[] = [root];
  const re = /<!--[\s\S]*?-->|<\/([a-z0-9-]+)\s*>|<([a-z0-9-]+)([^>]*)>|([^<]+)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const cur = stack[stack.length - 1];
    if (m[1]) {
      const closing = m[1].toUpperCase();
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tagName === closing) {
          stack.length = i;
          break;
        }
      }
    } else if (m[2]) {
      const tag = m[2].toLowerCase();
      const rawAttrs = m[3] || '';
      const selfClose = /\/\s*$/.test(rawAttrs) || VOID_TAGS.has(tag);
      const child = new FakeEl(tag);
      const attrRe = /([a-z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/gi;
      let am: RegExpExecArray | null;
      while ((am = attrRe.exec(rawAttrs.replace(/\/\s*$/, '')))) {
        const k = am[1].toLowerCase();
        const v = am[2] ?? am[3] ?? am[4] ?? '';
        child.setAttribute(k, decodeHtml(v));
      }
      cur.appendChild(child);
      if (!selfClose) stack.push(child);
    } else if (m[4]) {
      cur.append(decodeHtml(m[4]));
    }
  }
}

function installMiniDom() {
  const body = new FakeEl('body');
  const doc = {
    body,
    documentElement: new FakeEl('html'),
    activeElement: null,
    createElement: (tag: string) => new FakeEl(tag),
  };
  vi.stubGlobal('document', doc);
  vi.stubGlobal('Element', FakeEl);
  vi.stubGlobal('HTMLElement', FakeEl);
  vi.stubGlobal('innerWidth', 1280);
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('removeEventListener', () => {});
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('MutationObserver', class { observe() {} disconnect() {} });
  return { doc, body };
}

// -------------------------------------------------------------------------------------------------
// 8-World Synthetic Scene & Ripple Fixtures (Original Fictional Worlds)

const EIGHT_WORLDS = [
  { key: 'main', label: '青穹港', isPrimary: true },
  { key: 'sand', label: '赤砂盟', isPrimary: false },
  { key: 'rift', label: '潮汐谷', isPrimary: false },
  { key: 'frost', label: '霜原议', isPrimary: false },
  { key: 'spire', label: '铁塔城', isPrimary: false },
  { key: 'vale', label: '提灯谷', isPrimary: false },
  { key: 'mesa', label: '琥珀台', isPrimary: false },
  { key: 'opal', label: '玉髓盆', isPrimary: false },
] as const;

function makeEightWorldConvergence(opts?: { allParallel?: boolean }): ConvergenceConfig {
  const parallel = Boolean(opts?.allParallel);
  return {
    version: 1,
    worlds: EIGHT_WORLDS.map((w, idx) => ({
      worldKey: w.key,
      isPrimary: w.isPrimary,
      label: w.label,
      packId: `pack_${w.key}`,
      packVersion: '1.0.0',
      colorHex: DEFAULT_WORLD_COLORS[idx],
      calendarAlign: { mode: 'same_origin' },
      offsetMinutes: 0,
      ...(!parallel && w.key === 'spire' ? { splitAtTick: tick(10, 12, 0) } : {}),
    })),
    links: [
      { id: 'l_sand', kind: parallel ? 'bridge_portal' : 'full_merge', fromWorldKey: 'main', toWorldKey: 'sand', timing: 'present', atTick: tick(4, 12, 0), eventId: 'w_conv__link_l_sand' },
      { id: 'l_rift', kind: 'bridge_portal', fromWorldKey: 'main', toWorldKey: 'rift', timing: 'present', atTick: tick(5, 8, 0), eventId: 'w_conv__link_l_rift' },
      { id: 'l_frost', kind: 'high_tier_leak', fromWorldKey: 'main', toWorldKey: 'frost', timing: 'present', atTick: tick(5, 16, 0), eventId: 'w_conv__link_l_frost' },
      { id: 'l_spire', kind: parallel ? 'bridge_portal' : 'full_merge', fromWorldKey: 'main', toWorldKey: 'spire', timing: 'present', atTick: tick(6, 10, 0), eventId: 'w_conv__link_l_spire' },
      { id: 'l_vale', kind: 'bridge_portal', fromWorldKey: 'main', toWorldKey: 'vale', timing: 'present', atTick: tick(6, 18, 0), eventId: 'w_conv__link_l_vale' },
      { id: 'l_mesa', kind: 'high_tier_leak', fromWorldKey: 'main', toWorldKey: 'mesa', timing: 'present', atTick: tick(7, 8, 0), eventId: 'w_conv__link_l_mesa' },
      { id: 'l_opal', kind: 'bridge_portal', fromWorldKey: 'main', toWorldKey: 'opal', timing: 'present', atTick: tick(7, 16, 0), eventId: 'w_conv__link_l_opal' },
    ],
  };
}

function makeEightWorldGraph(opts?: { extraEvents?: number; nowTick?: number; maskFuture?: boolean }): GraphData {
  const nowTick = opts?.nowTick ?? tick(8, 12, 0);
  const nodes: GraphData['nodes'] = [];

  for (let wIdx = 0; wIdx < EIGHT_WORLDS.length; wIdx++) {
    const w = EIGHT_WORLDS[wIdx];
    const pfx = w.isPrimary ? '' : `w_${w.key}__`;
    nodes.push(
      {
        id: `${pfx}ev_early`,
        title: `${w.label} 序幕集会`,
        lane: 'SOFT',
        tick: tick(1, 8 + wIdx, 0),
        when: `2026-05-02 ${String(8 + wIdx).padStart(2, '0')}:00`,
        short: '05-02',
        summary: `${w.label} 早期日常事件。`,
        status: 'occurred',
        refs: [
          { id: `${pfx}p_warden`, name: `${w.label} 执政官`, type: 'Person', kind: 'Actor' },
          { id: `${pfx}org_guild`, name: `${w.label} 商盟`, type: 'Organization', kind: 'Involves' },
        ],
      },
      {
        id: `${pfx}ev_mid`,
        title: `${w.label} 港口巨变`,
        lane: w.isPrimary ? 'HARD' : 'RUNTIME',
        tick: tick(6, 12 + wIdx, 0),
        when: `2026-05-07 ${String(12 + wIdx).padStart(2, '0')}:00`,
        short: '05-07',
        summary: `${w.label} 爆发大范围震荡事件。`,
        status: 'occurred',
        refs: [
          { id: `${pfx}p_warden`, name: `${w.label} 执政官`, type: 'Person', kind: 'Actor' },
          { id: `${pfx}org_guild`, name: `${w.label} 商盟`, type: 'Organization', kind: 'Involves' },
        ],
      },
      {
        id: `${pfx}ev_future`,
        title: `${w.label} 远期决战`,
        lane: 'HARD',
        tick: tick(12, 10 + wIdx, 0),
        when: `2026-05-13 ${String(10 + wIdx).padStart(2, '0')}:00`,
        short: '05-13',
        summary: `${w.label} 未来终章事件。`,
        status: 'future',
        ...(opts?.maskFuture ? { masked: true } : {}),
        refs: [{ id: `${pfx}p_warden`, name: `${w.label} 执政官`, type: 'Person', kind: 'Actor' }],
      },
    );
  }

  // Optional bulk events for 1,800+ stretched 26x geometry verification
  const extra = opts?.extraEvents ?? 0;
  for (let i = 0; i < extra; i++) {
    const w = EIGHT_WORLDS[i % EIGHT_WORLDS.length];
    const pfx = w.isPrimary ? '' : `w_${w.key}__`;
    const tk = tick(1, 0, 0) + Math.floor((i / Math.max(1, extra)) * tick(12, 0, 0));
    nodes.push({
      id: `${pfx}ev_bulk_${i}`,
      title: `${w.label} 编年 #${i}`,
      lane: i % 11 === 0 ? 'HARD' : 'FREE',
      tick: tk,
      when: `D${Math.floor(tk / 1440)}`,
      short: `D${Math.floor(tk / 1440)}`,
      summary: `记录 #${i}`,
      status: tk <= nowTick ? 'occurred' : 'future',
    });
  }

  return {
    nodes,
    edges: [{ from: 'ev_early', to: 'ev_mid', kind: 'cause', note: '引发巨变' }],
    nowTick,
    arcs: [],
    origin: { y: 2026, m: 5, d: 1 },
  };
}

function makeSampleRipples(): CrossWorldRipple[] {
  return [
    {
      id: 'rip_global_sand',
      sourceKind: 'occurrence',
      sourceId: 'ev_mid',
      packEventId: 'ev_mid',
      sourceTitle: '青穹港 港口巨变',
      sourceSummary: '青穹港爆发全境巨变。',
      sourceWorldKey: 'main',
      targetWorldKey: 'sand',
      linkId: 'l_sand',
      linkKind: 'full_merge',
      radius: 'global',
      radiusBasis: 'global',
      sourceTick: tick(6, 12, 0),
      delayMinutes: 45,
      arrivalTick: tick(6, 12, 45),
      arrived: true,
      maxVisibility: 'public',
      sensors: [],
      exposedHardEventIds: [],
      bridgeAnchorIds: [],
    },
    {
      id: 'rip_regional_rift',
      sourceKind: 'occurrence',
      sourceId: 'ev_mid',
      packEventId: 'ev_mid',
      sourceTitle: '青穹港 港口巨变',
      sourceSummary: '震荡波及潮汐谷渡口。',
      sourceWorldKey: 'main',
      targetWorldKey: 'rift',
      linkId: 'l_rift',
      linkKind: 'bridge_portal',
      radius: 'regional',
      radiusBasis: 'regional',
      sourceTick: tick(6, 12, 0),
      delayMinutes: 180,
      arrivalTick: tick(6, 15, 0),
      arrived: true,
      maxVisibility: 'circle',
      sensors: [],
      exposedHardEventIds: [],
      bridgeAnchorIds: [],
    },
    {
      id: 'rip_leak_frost',
      sourceKind: 'occurrence',
      sourceId: 'ev_mid',
      packEventId: 'ev_mid',
      sourceTitle: '青穹港 港口巨变',
      sourceSummary: '高阶余波渗漏至霜原观测议会。',
      sourceWorldKey: 'main',
      targetWorldKey: 'frost',
      linkId: 'l_frost',
      linkKind: 'high_tier_leak',
      radius: 'global',
      radiusBasis: 'global',
      sourceTick: tick(6, 12, 0),
      delayMinutes: 360,
      arrivalTick: tick(6, 18, 0),
      arrived: true,
      maxVisibility: 'circle',
      sensors: [],
      exposedHardEventIds: [],
      bridgeAnchorIds: [],
    },
    {
      id: 'rip_heritage_spire',
      sourceKind: 'occurrence',
      sourceId: 'ev_mid',
      packEventId: 'ev_mid',
      sourceTitle: '青穹港 港口巨变',
      sourceSummary: '分裂前已抵达铁塔城的历史涟漪。',
      sourceWorldKey: 'main',
      targetWorldKey: 'spire',
      linkId: 'l_spire',
      linkKind: 'full_merge',
      radius: 'global',
      radiusBasis: 'global',
      sourceTick: tick(6, 12, 0),
      delayMinutes: 30,
      arrivalTick: tick(6, 12, 30),
      arrived: true,
      preservedHeritage: true,
      maxVisibility: 'public',
      sensors: [],
      exposedHardEventIds: [],
      bridgeAnchorIds: [],
    },
    {
      id: 'rip_future_spoiler',
      sourceKind: 'occurrence',
      sourceId: 'ev_future',
      packEventId: 'ev_future',
      sourceTitle: '青穹港 远期决战',
      sourceSummary: '尚未发生的未来事件涟漪（盲玩必须过滤）。',
      sourceWorldKey: 'main',
      targetWorldKey: 'vale',
      linkId: 'l_vale',
      linkKind: 'bridge_portal',
      radius: 'global',
      radiusBasis: 'global',
      sourceTick: tick(12, 10, 0), // > nowTick (Day 8 12:00)!
      delayMinutes: 120,
      arrivalTick: tick(12, 12, 0),
      arrived: false,
      maxVisibility: 'public',
      sensors: [],
      exposedHardEventIds: [],
      bridgeAnchorIds: [],
    },
  ];
}

function minPairwiseClearance(conduits: readonly SpacetimeConduit[], sampleUs: readonly number[]): { minDist: number; pairCount: number } {
  let minDist = Infinity;
  let pairCount = 0;
  for (let i = 0; i < conduits.length; i++) {
    for (let j = i + 1; j < conduits.length; j++) {
      pairCount++;
      for (const u of sampleUs) {
        const a = spinePointAt(u, conduits[i]);
        const b = spinePointAt(u, conduits[j]);
        const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
        if (d < minDist) minDist = d;
      }
    }
  }
  return { minDist, pairCount };
}

// -------------------------------------------------------------------------------------------------
// 1. 8-World Dual-Ring Concentric Constellation Geometry Clearance (Normal & 26x Stretched)

describe('M27 8-world dual-ring concentric constellation geometry', () => {
  it('guarantees all 28 pairwise distances among 8 conduits >= 3.5 * ST3D_BASE_RADIUS in both normal and 26x stretched (1,800+ events) scenes', () => {
    const minRequired = 3.5 * ST3D_BASE_RADIUS; // 5.425

    // 1. Normal density (~24 events, lengthScale ~1.04)
    const convParallel = makeEightWorldConvergence({ allParallel: true });
    const normalGraph = makeEightWorldGraph({ extraEvents: 0 });
    const normalModel = buildSpacetimeSceneModel(normalGraph, {
      mode: 'current',
      spoilers: true,
      convergence: convParallel,
    });
    expect(normalModel.isMultiWorld).toBe(true);
    expect(normalModel.conduits).toHaveLength(8);

    const normalClearance = minPairwiseClearance(normalModel.conduits, [0.05, 0.25, 0.5, 0.75, 0.95]);
    expect(normalClearance.pairCount).toBe(28);
    expect(normalClearance.minDist).toBeGreaterThanOrEqual(minRequired);

    // 2. 26x stretched mega-pack (1,900+ events hitting full 26x cap)
    const megaGraph = makeEightWorldGraph({ extraEvents: 1900 });
    expect(megaGraph.nodes.length).toBeGreaterThanOrEqual(1900);
    expect(conduitLengthScaleForCount(megaGraph.nodes.length)).toBe(26);

    const megaModel = buildSpacetimeSceneModel(megaGraph, {
      mode: 'current',
      spoilers: true,
      convergence: convParallel,
    });
    expect(megaModel.conduits).toHaveLength(8);
    const megaClearance = minPairwiseClearance(megaModel.conduits, [0.05, 0.25, 0.5, 0.75, 0.95]);
    expect(megaClearance.pairCount).toBe(28);
    expect(megaClearance.minDist).toBeGreaterThanOrEqual(minRequired);

    // 3. Mixed topology (full_merge + bridge_portal + high_tier_leak + split) holds full clearance across isolated pre-merge section
    const mixedConv = makeEightWorldConvergence({ allParallel: false });
    const mixedModel = buildSpacetimeSceneModel(normalGraph, {
      mode: 'current',
      spoilers: true,
      convergence: mixedConv,
    });
    const base8Conduits = mixedModel.conduits.filter((c) => c.linkKind !== 'split');
    expect(base8Conduits).toHaveLength(8);
    // In pre-merge isolated segment u = 0.05 (before full_merge rampStart 0.55 * mergeU), all 28 pairs satisfy >= 3.5 * ST3D_BASE_RADIUS
    const mixedPreClearance = minPairwiseClearance(base8Conduits, [0.05]);
    expect(mixedPreClearance.pairCount).toBe(28);
    expect(mixedPreClearance.minDist).toBeGreaterThanOrEqual(minRequired);
  });
});

// -------------------------------------------------------------------------------------------------
// 2. rippleArcs Color Mapping, Heritage Preservation, and Blind-Play Future Filtering

describe('M27 rippleArcs builder color coding, heritage flag, and blind-play protection', () => {
  it('assigns exact palette colors (#facc15 global / #22d3ee regional / #c084fc high_tier_leak), preserves preservedHeritage, and filters future ripples when spoilers=false', () => {
    const conv = makeEightWorldConvergence({ allParallel: false });
    const ripples = makeSampleRipples();

    // Spoilers ON: all 5 ripples materialize (including future ripple)
    const graphOpen = makeEightWorldGraph({ nowTick: tick(8, 12, 0), maskFuture: false });
    const modelSpoilers = buildSpacetimeSceneModel(graphOpen, {
      mode: 'current',
      spoilers: true,
      convergence: conv,
      ripples,
    });
    expect(modelSpoilers.rippleArcs).toHaveLength(5);

    const byId = new Map(modelSpoilers.rippleArcs!.map((a) => [a.id, a]));
    expect(byId.get('rip_global_sand')?.colorHex).toBe('#facc15');
    expect(byId.get('rip_global_sand')?.preservedHeritage).toBeUndefined();
    expect(byId.get('rip_regional_rift')?.colorHex).toBe('#22d3ee');
    expect(byId.get('rip_leak_frost')?.colorHex).toBe('#c084fc'); // high_tier_leak takes precedence over global!
    expect(byId.get('rip_heritage_spire')?.colorHex).toBe('#facc15');
    expect(byId.get('rip_heritage_spire')?.preservedHeritage).toBe(true);
    expect(byId.get('rip_future_spoiler')).toBeDefined();

    for (const arc of modelSpoilers.rippleArcs!) {
      expect(arc.arrivalU).toBeGreaterThanOrEqual(arc.sourceU);
      expect(arc.sourceWorldLabel).toBe('青穹港');
      expect(arc.summary).toContain(arc.targetWorldLabel);
    }

    // Blind play (spoilers=false): future ripple (> nowTick) AND any masked source event ripple strictly filtered out!
    const graphBlind = makeEightWorldGraph({ nowTick: tick(8, 12, 0), maskFuture: true });
    // Also add a ripple pointing to a masked event whose sourceTick <= nowTick to verify masked event guard
    graphBlind.nodes.push({
      id: 'ev_masked_past',
      title: '隐藏的秘密节点',
      lane: 'HARD',
      tick: tick(7, 10, 0),
      when: '2026-05-08 10:00',
      short: '05-08',
      summary: '',
      status: 'future',
      masked: true,
    });
    const ripplesWithMasked: CrossWorldRipple[] = [
      ...ripples,
      {
        ...ripples[0],
        id: 'rip_masked_ev',
        sourceId: 'ev_masked_past',
        packEventId: 'ev_masked_past',
        sourceTick: tick(7, 10, 0),
        arrivalTick: tick(7, 11, 0),
      },
    ];

    const modelBlind = buildSpacetimeSceneModel(graphBlind, {
      mode: 'current',
      spoilers: false,
      convergence: conv,
      ripples: ripplesWithMasked,
    });
    const blindIds = (modelBlind.rippleArcs || []).map((a) => a.id);
    expect(blindIds).toContain('rip_global_sand');
    expect(blindIds).toContain('rip_regional_rift');
    expect(blindIds).toContain('rip_leak_frost');
    expect(blindIds).toContain('rip_heritage_spire');
    expect(blindIds).not.toContain('rip_future_spoiler');
    expect(blindIds).not.toContain('rip_masked_ev');

    // Single-world model with ripples passed omits rippleArcs completely
    const singleGraph: SpacetimeGraphInput = {
      nodes: graphOpen.nodes.filter((n) => !n.id.startsWith('w_')),
      edges: graphOpen.edges,
      nowTick: graphOpen.nowTick,
      origin: graphOpen.origin,
    };
    const singleModel = buildSpacetimeSceneModel(singleGraph, {
      mode: 'current',
      spoilers: true,
      convergence: null,
      ripples,
    });
    expect(singleModel.isMultiWorld).toBe(false);
    expect(singleModel.rippleArcs).toBeUndefined();
  });
});

// -------------------------------------------------------------------------------------------------
// 3. mountSpacetimePanel 8-World Dense World Bar, Ripple Toggle & Event Inspector Ripple Badges

describe('M27 mountSpacetimePanel 8-world dense bar, ripple toggle, and ripple badge inspector', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setLang('zh');
  });

  function makeMock3DApi() {
    const updateStateCalls: Array<Partial<Spacetime3DState>> = [];
    const mountedModels: SpacetimeSceneModel[] = [];
    const api: Spacetime3DMountApi = {
      isWebGLSupported: () => true,
      mountSpacetime3D: (_el: HTMLElement, m: SpacetimeSceneModel, _st: Spacetime3DState, _cb: Spacetime3DCallbacks): Spacetime3DController => {
        mountedModels.push(m);
        return {
          updateModel: () => {},
          updateState: (patch) => updateStateCalls.push(patch),
          toggleAxialView: () => false,
          resetCamera: () => {},
          focusSliceU: () => {},
          resize: () => {},
          renderNow: () => {},
          getStats: () => ({
            drawCalls: 20,
            fps: 60,
            lastFrameMs: 1.2,
            renderCount: 1,
            eventCount: m.events.length,
            entityInstanceCount: m.entities.length,
            edgeCount: m.causalEdges.length,
            webglAvailable: true,
            contextLost: false,
          }),
          destroy: () => {},
        };
      },
    };
    return {
      loadSpacetime3D: async () => api,
      updateStateCalls,
      mountedModels,
    };
  }

  it('does NOT render .st3d-ripple-toggle or .st3d-world-bar on single-world models', async () => {
    installMiniDom();
    const hostEl = new FakeEl('div') as unknown as HTMLElement;
    const singleGraph: SpacetimeGraphInput = {
      nodes: [
        { id: 'ev_1', title: '港口启航', lane: 'HARD', tick: tick(1, 8, 0), when: '05-02 08:00', short: '05-02', summary: '启程' },
        { id: 'ev_2', title: '航线签约', lane: 'SOFT', tick: tick(2, 10, 0), when: '05-03 10:00', short: '05-03', summary: '签约' },
      ],
      edges: [{ from: 'ev_1', to: 'ev_2', kind: 'cause' }],
      nowTick: tick(2, 10, 0),
      origin: { y: 2026, m: 5, d: 1 },
    };
    const singleModel = buildSpacetimeSceneModel(singleGraph, { mode: 'current', spoilers: true });
    const mock3d = makeMock3DApi();

    const ctrl = mountSpacetimePanel(hostEl, {
      model: singleModel,
      loadSpacetime3D: mock3d.loadSpacetime3D,
      onFallbackTo2D: () => {},
    });
    await Promise.resolve();
    await Promise.resolve();

    expect(hostEl.querySelector('.st3d-world-bar')).toBeNull();
    expect(hostEl.querySelector('.st3d-ripple-toggle')).toBeNull();
    expect(hostEl.querySelector('.st3d-ripple-list')).toBeNull();
    ctrl.destroy();
  });

  it('renders .st3d-world-bar.is-dense + .st3d-ripple-toggle (syncing showRipples) + .st3d-ripple-list badges on selected ripple source event', async () => {
    installMiniDom();
    const hostEl = new FakeEl('div') as unknown as HTMLElement;
    const conv = makeEightWorldConvergence({ allParallel: false });
    const graph = makeEightWorldGraph({ nowTick: tick(8, 12, 0) });
    const model = buildSpacetimeSceneModel(graph, {
      mode: 'current',
      spoilers: false,
      convergence: conv,
      ripples: makeSampleRipples(),
    });
    const mock3d = makeMock3DApi();

    const ctrl = mountSpacetimePanel(hostEl, {
      model,
      loadSpacetime3D: mock3d.loadSpacetime3D,
      onFallbackTo2D: () => {},
    });
    await Promise.resolve();
    await Promise.resolve();

    // 1. Dense 8-world bar with all 8 worlds + all + cross pills
    const worldBar = hostEl.querySelector<HTMLElement>('.st3d-world-bar');
    expect(worldBar).not.toBeNull();
    expect(worldBar!.classList.contains('is-dense')).toBe(true);
    expect(worldBar!.getAttribute('data-world-count')).toBe('8');
    const worldPills = [...hostEl.querySelectorAll<HTMLElement>('.st3d-world-pill')].map((b) => b.dataset.st3dWorld);
    expect(worldPills).toEqual(['all', 'main', 'sand', 'rift', 'frost', 'spire', 'vale', 'mesa', 'opal', 'cross']);

    // 2. Ripple toggle button toggles showRipples and syncs directly to 3D controller + session capture
    const rippleBtn = hostEl.querySelector<HTMLElement>('.st3d-ripple-toggle');
    expect(rippleBtn).not.toBeNull();
    expect(rippleBtn!.classList.contains('is-on')).toBe(true);
    expect(rippleBtn!.getAttribute('aria-pressed')).toBe('true');
    expect(ctrl.getState().showRipples).toBe(true);

    rippleBtn!.click();
    expect(ctrl.getState().showRipples).toBe(false);
    expect(rippleBtn!.classList.contains('is-on')).toBe(false);
    expect(rippleBtn!.getAttribute('aria-pressed')).toBe('false');
    expect(mock3d.updateStateCalls.at(-1)).toEqual({ showRipples: false });
    expect(ctrl.captureSession().showRipples).toBe(false);

    rippleBtn!.click();
    expect(ctrl.getState().showRipples).toBe(true);
    expect(rippleBtn!.classList.contains('is-on')).toBe(true);
    expect(rippleBtn!.getAttribute('aria-pressed')).toBe('true');
    expect(mock3d.updateStateCalls.at(-1)).toEqual({ showRipples: true });

    // 3. Focus the cataclysm event (`ev_mid`) -> right-side inspector displays `.st3d-ripple-list` with 4 arrived ripple chips + heritage tag!
    ctrl.focusEvent('ev_mid');
    const rippleList = hostEl.querySelector<HTMLElement>('.st3d-ripple-list');
    expect(rippleList).not.toBeNull();
    const chips = [...rippleList!.querySelectorAll<HTMLElement>('.st3d-ripple-chip')];
    expect(chips).toHaveLength(4);
    expect(rippleList!.textContent).toContain('赤砂盟');
    expect(rippleList!.textContent).toContain('潮汐谷');
    expect(rippleList!.textContent).toContain('霜原议');
    expect(rippleList!.textContent).toContain('铁塔城');
    expect(rippleList!.querySelector('.st3d-ripple-tag.is-heritage')?.textContent).toBe(t('st3d_rippleHeritage'));

    // 4. Focus an event with NO outgoing ripples (`ev_early`) -> `.st3d-ripple-list` is absent
    ctrl.focusEvent('ev_early');
    expect(hostEl.querySelector('.st3d-ripple-list')).toBeNull();

    ctrl.destroy();
  });

  it('regression: hides isPreview ripples 100% when spoilers === false and labels them 「预计跨界波及（剧透预览）」 when spoilers === true', async () => {
    installMiniDom();
    const hostEl = new FakeEl('div') as unknown as HTMLElement;
    const conv = makeEightWorldConvergence({ allParallel: false });
    const graph = makeEightWorldGraph({ nowTick: tick(0, 8, 0) }); // 0-floor early start
    const previewRipples: CrossWorldRipple[] = [
      {
        ...makeSampleRipples()[0],
        id: 'rip_prev_main_sand_ev_mid',
        arrived: false,
        isPreview: true,
        sourceTick: tick(6, 12, 0),
        arrivalTick: tick(6, 14, 0),
      },
    ];

    // Blind play (spoilers === false): preview ripples MUST be strictly filtered out (0 arcs!)
    const blindModel = buildSpacetimeSceneModel(graph, {
      mode: 'current',
      spoilers: false,
      convergence: conv,
      ripples: previewRipples,
    });
    expect(blindModel.rippleArcs).toBeUndefined();

    // Spoiler mode (spoilers === true): preview ripple renders with isPreview: true & plain-Chinese preview label
    const spoilerModel = buildSpacetimeSceneModel(graph, {
      mode: 'current',
      spoilers: true,
      convergence: conv,
      ripples: previewRipples,
    });
    expect(spoilerModel.rippleArcs).toHaveLength(1);
    expect(spoilerModel.rippleArcs![0].isPreview).toBe(true);
    expect(spoilerModel.rippleArcs![0].summary).toContain('剧透预览');

    const mock3d = makeMock3DApi();
    const ctrl = mountSpacetimePanel(hostEl, {
      model: spoilerModel,
      loadSpacetime3D: mock3d.loadSpacetime3D,
      onFallbackTo2D: () => {},
    });
    await Promise.resolve();
    await Promise.resolve();

    ctrl.focusEvent('ev_mid');
    const rippleList = hostEl.querySelector<HTMLElement>('.st3d-ripple-list');
    expect(rippleList).not.toBeNull();
    expect(rippleList!.classList.contains('is-preview')).toBe(true);
    expect(rippleList!.querySelector('.st3d-ripple-head')?.textContent).toBe(t('st3d_ripplePreviewBadge'));
    expect(rippleList!.querySelector('.st3d-ripple-tag.is-preview')?.textContent).toBe(t('st3d_ripplePreviewTag'));

    ctrl.destroy();
  });
});

// -------------------------------------------------------------------------------------------------
// 4. GraphPanel Ripple Cache Invalidation & 3D Model Refresh on Ripple Change / Rollback

describe('M27 GraphPanel spacetimeModelCache invalidation on ripple change and rollback', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setLang('zh');
  });

  it('invalidates cached 3D model and refreshes rippleArcs when ripples change or roll back to empty', async () => {
    installMiniDom();
    const conv = makeEightWorldConvergence({ allParallel: false });
    const graph = makeEightWorldGraph({ nowTick: tick(8, 12, 0) });
    const allRipples = makeSampleRipples().filter((r) => r.arrived);

    let liveRipples: CrossWorldRipple[] = [];
    const mountedModels: SpacetimeSceneModel[] = [];

    const mockApi: Spacetime3DMountApi = {
      isWebGLSupported: () => true,
      mountSpacetime3D: (_el: HTMLElement, m: SpacetimeSceneModel): Spacetime3DController => {
        mountedModels.push(m);
        return {
          updateModel: () => {},
          updateState: () => {},
          toggleAxialView: () => false,
          resetCamera: () => {},
          focusSliceU: () => {},
          resize: () => {},
          renderNow: () => {},
          getStats: () => ({
            drawCalls: 22,
            fps: 60,
            lastFrameMs: 1.0,
            renderCount: 1,
            eventCount: m.events.length,
            entityInstanceCount: m.entities.length,
            edgeCount: m.causalEdges.length,
            webglAvailable: true,
            contextLost: false,
          }),
          destroy: () => {},
        };
      },
    };

    const orgScaleSpy = vi.fn(() => new Map());
    const panel = new GraphPanel(
      () => ({ pack: graph, current: graph, spoilers: false }),
      () => {},
    );
    panel.loadSpacetime3D = async () => mockApi;
    panel.getConvergence = () => conv;
    panel.getCrossWorldRipples = () => liveRipples;
    panel.getSpacetimeOrgScales = orgScaleSpy;

    panel.configureView({ spacetime3d: true }, () => {});
    panel.toggle(true);
    panel.el.querySelector<HTMLElement>('[data-act="map"]')!.click();
    await Promise.resolve();
    await Promise.resolve();

    // Step 1: Initial mount with 0 ripples -> cached, no rippleArcs, no .st3d-ripple-toggle
    expect(mountedModels).toHaveLength(1);
    expect(mountedModels[0].rippleArcs).toBeUndefined();
    expect(orgScaleSpy).toHaveBeenCalledTimes(1);
    expect(panel.el.querySelector('.st3d-ripple-toggle')).toBeNull();

    // Switch to web and back to spacetime3d with unchanged ripples -> cache HIT (orgScaleSpy stays 1!)
    panel.el.querySelector<HTMLElement>('[data-act="web"]')!.click();
    panel.el.querySelector<HTMLElement>('[data-act="spacetime3d"]')!.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(mountedModels).toHaveLength(2);
    expect(mountedModels[1]).toBe(mountedModels[0]); // exact cached SpacetimeSceneModel reused!
    expect(orgScaleSpy).toHaveBeenCalledTimes(1);

    // Step 2: Ripples change (2 new ripples arrive) -> even switching tabs WITHOUT refresh() hits new rippleSig cache miss!
    liveRipples = allRipples.slice(0, 2);
    panel.el.querySelector<HTMLElement>('[data-act="web"]')!.click();
    panel.el.querySelector<HTMLElement>('[data-act="spacetime3d"]')!.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(mountedModels).toHaveLength(3);
    expect(mountedModels[2]).not.toBe(mountedModels[0]);
    expect(mountedModels[2].rippleArcs).toHaveLength(2);
    expect(orgScaleSpy).toHaveBeenCalledTimes(2);
    expect(panel.el.querySelector('.st3d-ripple-toggle')).not.toBeNull();

    // Step 3: Additional ripples arrive + refreshIfChanged -> rebuilds 3D model with all 4 ripples
    liveRipples = allRipples;
    panel.refreshIfChanged('sig_4_ripples');
    await Promise.resolve();
    await Promise.resolve();
    expect(mountedModels).toHaveLength(4);
    expect(mountedModels[3].rippleArcs).toHaveLength(4);
    expect(orgScaleSpy).toHaveBeenCalledTimes(3);

    // Step 4: Rollback clears ripples back to [] + refreshIfChanged -> cache invalidates and refreshes 3D model with 0 ripples!
    liveRipples = [];
    panel.refreshIfChanged('sig_after_rollback');
    await Promise.resolve();
    await Promise.resolve();
    expect(mountedModels).toHaveLength(5);
    expect(mountedModels[4].rippleArcs).toBeUndefined();
    expect(panel.el.querySelector('.st3d-ripple-toggle')).toBeNull();
    expect(orgScaleSpy).toHaveBeenCalledTimes(4);

    panel.destroy();
  });
});
