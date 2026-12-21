import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_WORLD_COLORS,
  GraphPanel,
  ST3D_BASE_RADIUS,
  activeConduitAtU,
  buildSpacetimeSceneModel,
  computeDiscProjection,
  emptyTemporalState,
  isEntityInActiveConduit,
  isEventInActiveConduit,
  mountSpacetimeDisc,
  setLang,
  spineFrameAt,
  spinePointAt,
  t,
  type ConvergenceConfig,
  type Spacetime3DController,
  type Spacetime3DMountApi,
  type Spacetime3DState,
  type SpacetimeConduit,
  type SpacetimeGraphInput,
  type SpacetimeSceneModel,
  type TemporalState,
  type TrialStubArchive,
} from '../../src/core';
import type { GraphData } from '../../src/core/ui/graph';
import { mountSpacetimePanel } from '../../src/core/ui/spacetime-panel';
import { tick } from './fake';

// -------------------------------------------------------------------------------------------------
// Lightweight Node Mini-DOM & 2D Canvas Context Shim (Zero External Dependencies)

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

interface RecordedStroke {
  strokeStyle: string;
  lineWidth: number;
  arcRadius?: number;
}

class MockCanvas2DContext {
  strokeStyle: string | CanvasGradient = '';
  fillStyle: string | CanvasGradient = '';
  lineWidth = 1;
  globalAlpha = 1;
  font = '';
  textAlign = '';
  textBaseline = '';
  strokes: RecordedStroke[] = [];
  private lastArcRadius: number | undefined;

  save() {}
  restore() {}
  setTransform() {}
  createRadialGradient() {
    return { addColorStop() {} };
  }
  fillRect() {}
  beginPath() {
    this.lastArcRadius = undefined;
  }
  arc(_x: number, _y: number, r: number) {
    this.lastArcRadius = r;
  }
  moveTo() {}
  lineTo() {}
  quadraticCurveTo() {}
  closePath() {}
  fill() {}
  stroke() {
    this.strokes.push({
      strokeStyle: String(this.strokeStyle),
      lineWidth: this.lineWidth,
      arcRadius: this.lastArcRadius,
    });
  }
  setLineDash() {}
  fillText() {}
  strokeText() {}
  measureText(txt: string) {
    return { width: txt.length * 6 };
  }
}

class FakeEl {
  tagName: string;
  parentElement: FakeEl | null = null;
  children: FakeEl[] = [];
  _attrs = new Map<string, string>();
  _listeners = new Map<string, Array<(e: unknown) => void>>();
  classList: FakeClassList;
  style = {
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
  mockCtx: MockCanvas2DContext | null = null;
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
    return {
      left: 0,
      top: 0,
      width: this.clientWidth,
      height: this.clientHeight,
      right: this.clientWidth,
      bottom: this.clientHeight,
    };
  }
  getContext(kind: string) {
    if (kind === '2d' && this.mockCtx) return this.mockCtx;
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
  dispatchEvent(ev: {
    type: string;
    target?: FakeEl;
    key?: string;
    preventDefault?: () => void;
    stopPropagation?: () => void;
    isComposing?: boolean;
  }) {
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

function makeMock3DApi() {
  const updateStateCalls: Array<Partial<Spacetime3DState>> = [];
  const mountedModels: SpacetimeSceneModel[] = [];
  const loadSpacetime3D = async (): Promise<Spacetime3DMountApi> => ({
    isWebGLSupported: () => true,
    mountSpacetime3D: (_el: HTMLElement, m: SpacetimeSceneModel): Spacetime3DController => {
      mountedModels.push(m);
      return {
        updateModel: () => {},
        updateState: (patch) => {
          updateStateCalls.push(patch);
        },
        toggleAxialView: () => false,
        resetCamera: () => {},
        focusSliceU: () => {},
        resize: () => {},
        renderNow: () => {},
        getStats: () => ({
          drawCalls: 14,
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
  });
  return { loadSpacetime3D, updateStateCalls, mountedModels };
}

// -------------------------------------------------------------------------------------------------
// Original Fictional Single-World & 8-World Fixtures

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

function makeSingleWorldGraph(nowDay = 52): GraphData {
  return {
    nodes: [
      {
        id: 'ev_d2',
        title: '港口晨雾启程',
        lane: 'SOFT',
        tick: tick(2, 8, 0),
        when: '2026-05-03 08:00',
        short: '05-03',
        summary: '常规早班商船靠港。',
        status: 'occurred',
        refs: [
          { id: 'p_hero', name: '沈砚', type: 'Person', kind: 'Actor' },
          { id: 'p_ally', name: '林岚', type: 'Person', kind: 'Actor' },
        ],
      },
      {
        id: 'ev_d10',
        title: '钟楼密室休眠前夜',
        lane: 'RUNTIME',
        tick: tick(10, 8, 0),
        when: '2026-05-11 08:00',
        short: '05-11',
        summary: '进入跃迁前最后的港口部署。',
        status: 'occurred',
        refs: [{ id: 'p_hero', name: '沈砚', type: 'Person', kind: 'Actor' }],
      },
      {
        id: 'ev_d14',
        title: '北岸灯塔失火',
        lane: 'RUNTIME',
        tick: tick(14, 12, 0),
        when: '2026-05-15 12:00',
        short: '05-15',
        summary: '跳过区间事件一：北岸灯塔起火。',
        status: 'occurred',
        refs: [{ id: 'p_native', name: '米拉', type: 'Person', kind: 'Actor' }],
      },
      {
        id: 'ev_d28',
        title: '红帆船队封锁港口',
        lane: 'HARD',
        tick: tick(28, 12, 0),
        when: '2026-05-29 12:00',
        short: '05-29',
        summary: '跳过区间事件二：红帆船队封锁主航道。',
        status: 'occurred',
        refs: [
          { id: 'p_native', name: '米拉', type: 'Person', kind: 'Actor' },
          { id: 'org_union', name: '海港联盟', type: 'Organization', kind: 'Involves' },
        ],
      },
      {
        id: 'ev_d40',
        title: '海湾停火密约',
        lane: 'SOFT',
        tick: tick(40, 10, 0),
        when: '2026-06-10 10:00',
        short: '06-10',
        summary: '跳过区间事件三：各方签署停火协议。',
        status: 'occurred',
        refs: [{ id: 'org_union', name: '海港联盟', type: 'Organization', kind: 'Actor' }],
      },
      {
        id: 'ev_d52',
        title: '第五十二天重返码头',
        lane: 'RUNTIME',
        tick: tick(52, 9, 0),
        when: '2026-06-22 09:00',
        short: '06-22',
        summary: '跃迁落地后的当下时刻。',
        status: 'occurred',
        refs: [
          { id: 'p_hero', name: '沈砚', type: 'Person', kind: 'Actor' },
          { id: 'p_ally', name: '林岚', type: 'Person', kind: 'Actor' },
        ],
      },
    ],
    edges: [{ from: 'ev_d2', to: 'ev_d10', kind: 'precedes' }],
    nowTick: tick(nowDay, 9, 0),
    arcs: [],
    origin: { y: 2026, m: 5, d: 1 },
    entityNames: {
      p_hero: '沈砚',
      p_ally: '林岚',
      p_native: '米拉',
      org_union: '海港联盟',
    },
  };
}

function makeTrialStubs(count: number, worldKey = 'main'): TrialStubArchive[] {
  const endDays = [22, 24, 25, 26, 27, 29];
  return Array.from({ length: count }, (_, idx) => ({
    id: `trial_${worldKey}_${idx + 1}`,
    worldKey,
    anchorId: `anc_${worldKey}_d20`,
    attemptNo: idx + 1,
    anchorTick: tick(20, 8, 0),
    endTick: tick(endDays[idx] ?? 22 + idx, 18, 0),
    cause: `第 ${idx + 1} 次试错死因：北门伏击`,
    intelGained: `第 ${idx + 1} 周目破局情报：守卫换岗规律 #${idx + 1}`,
    travelerEntityIds: ['p_hero', 'p_ally'],
    events: [
      {
        id: `tev_${worldKey}_${idx + 1}`,
        title: `试错 #${idx + 1} 终局`,
        tick: tick(endDays[idx] ?? 22 + idx, 16, 0),
        summary: `第 ${idx + 1} 次回归前的关键冲突`,
        participants: ['p_hero'],
        worldKey,
      },
    ],
  }));
}

function makeEightWorldParallelConvergence(): ConvergenceConfig {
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
    })),
    links: EIGHT_WORLDS.slice(1).map((w, idx) => ({
      id: `link_${w.key}`,
      kind: idx % 2 === 0 ? 'bridge_portal' : 'high_tier_leak',
      fromWorldKey: 'main',
      toWorldKey: w.key,
      timing: 'present',
      atTick: tick(15 + idx * 2, 12, 0),
      eventId: `w_conv__link_${w.key}`,
    })),
  };
}

function makeEightWorldGraph(): SpacetimeGraphInput {
  const nodes: SpacetimeGraphInput['nodes'] = [];
  for (let wIdx = 0; wIdx < EIGHT_WORLDS.length; wIdx++) {
    const w = EIGHT_WORLDS[wIdx];
    const pfx = w.isPrimary ? '' : `w_${w.key}__`;
    nodes.push(
      {
        id: `${pfx}ev_d2`,
        title: `${w.label} 开篇`,
        lane: 'SOFT',
        tick: tick(2, 8 + wIdx, 0),
        when: `D2`,
        short: 'D2',
        summary: `${w.label} 早期事件`,
        status: 'occurred',
        refs: [{ id: `${pfx}p_lead`, name: `${w.label} 守望者`, type: 'Person', kind: 'Actor' }],
      },
      {
        id: `${pfx}ev_d20`,
        title: `${w.label} 中期风暴`,
        lane: 'HARD',
        tick: tick(20, 10 + wIdx, 0),
        when: `D20`,
        short: 'D20',
        summary: `${w.label} 中期核心冲突`,
        status: 'occurred',
        refs: [{ id: `${pfx}p_lead`, name: `${w.label} 守望者`, type: 'Person', kind: 'Actor' }],
      },
      {
        id: `${pfx}ev_d48`,
        title: `${w.label} 远期收束`,
        lane: 'SOFT',
        tick: tick(48, 12 + wIdx, 0),
        when: `D48`,
        short: 'D48',
        summary: `${w.label} 后期事件`,
        status: 'occurred',
        refs: [{ id: `${pfx}p_lead`, name: `${w.label} 守望者`, type: 'Person', kind: 'Actor' }],
      },
    );
  }
  return {
    nodes,
    edges: [{ from: 'ev_d2', to: 'ev_d20', kind: 'cause' }],
    nowTick: tick(48, 12, 0),
    origin: { y: 2026, m: 5, d: 1 },
  };
}

function dist3(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

// -------------------------------------------------------------------------------------------------
// 1. Single-World Split: isMultiWorld vs hasTemporalBranches

describe('M28 single-world separation: isMultiWorld vs hasTemporalBranches', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setLang('zh');
  });

  it('keeps isMultiWorld === false while setting hasTemporalBranches === true on single-world temporal branches, never showing the M26 multi-world top bar', async () => {
    installMiniDom();
    const graph = makeSingleWorldGraph();
    const temporal: TemporalState = {
      ...emptyTemporalState(),
      epoch: 3,
      saveAnchor: {
        id: 'anc_main_d20',
        worldKey: 'main',
        tick: tick(20, 8, 0),
        label: 'D20 酒馆锚点',
        anchorMessageId: 'm20',
        travelerEntityIds: ['p_hero', 'p_ally'],
        setAtSeq: 5,
      },
      ghostConduits: [
        {
          id: 'ghost_alpha',
          kind: 'ghost',
          worldKey: 'main',
          label: '旧线 α（D14→D38）',
          forkTick: tick(14, 12, 0),
          endTick: tick(38, 18, 0),
          travelerEntityIds: ['p_hero', 'p_ally'],
          summary: '被回溯的旧线经历',
          events: [
            {
              id: 'alpha_raid',
              title: '旧线 α 港口突袭',
              tick: tick(26, 12, 0),
              summary: '旧线已归档事件',
              participants: ['p_hero', 'p_ally'],
              worldKey: 'main',
            },
          ],
        },
      ],
      trialStubs: makeTrialStubs(2, 'main'),
      transitCorridors: [
        {
          id: 'cor_rewind_1',
          kind: 'rewind',
          worldKey: 'main',
          fromTick: tick(38, 18, 0),
          toTick: tick(14, 12, 0),
          fromConduitId: 'ghost_alpha',
          travelerEntityIds: ['p_hero', 'p_ally'],
          label: '团队回溯光廊',
        },
      ],
    };

    const model = buildSpacetimeSceneModel(graph, {
      mode: 'current',
      spoilers: false,
      temporal,
    });

    expect(model.isMultiWorld).toBe(false);
    expect(model.hasTemporalBranches).toBe(true);
    expect(model.conduits.length).toBeGreaterThan(1);
    expect(model.conduits.some((c) => c.id === 'ghost_alpha' && c.kind === 'ghost' && c.subKind === 'rewind_ghost')).toBe(true);
    expect(model.trialStubs).toHaveLength(2);
    expect(model.transitCorridors?.[0]?.isTeam).toBe(true);

    // Mount panel: M26 .st3d-world-bar MUST NOT appear; M28 .st3d-temporal-bar MUST appear!
    const hostEl = new FakeEl('div') as unknown as HTMLElement;
    const mock3d = makeMock3DApi();
    const ctrl = mountSpacetimePanel(hostEl, {
      model,
      loadSpacetime3D: mock3d.loadSpacetime3D,
      onFallbackTo2D: () => {},
    });
    await Promise.resolve();
    await Promise.resolve();

    expect(hostEl.querySelectorAll('.st3d-world-bar')).toHaveLength(0);
    expect(hostEl.querySelectorAll('.st3d-temporal-bar')).toHaveLength(1);

    ctrl.destroy();
  });
});

// -------------------------------------------------------------------------------------------------
// 2. activeConduitAtU() Dual-Bounded Excursion Priority & Automatic Parent Fallback

describe('M28 activeConduitAtU() dual-bounded excursion priority', () => {
  it('stays on the focused past-excursion conduit strictly inside [forkFrom.atU, mergeTo.atU] and automatically falls back to its parent trunk outside the interval', () => {
    const graph = makeSingleWorldGraph();
    const temporal: TemporalState = {
      ...emptyTemporalState(),
      ghostConduits: [
        {
          id: 'exc_d14_d28',
          kind: 'excursion',
          worldKey: 'main',
          label: '过往游历（D14–D28）',
          forkTick: tick(28, 12, 0),
          targetTick: tick(14, 12, 0),
          endTick: tick(20, 12, 0),
          returnTick: tick(28, 12, 0),
          travelerEntityIds: ['p_hero'],
          summary: '短暂回到过去查证钟楼账册',
          events: [
            {
              id: 'exc_ev_1',
              title: '游历取证',
              tick: tick(18, 10, 0),
              summary: '拿到旧印章',
              participants: ['p_hero'],
              worldKey: 'main',
            },
          ],
          active: false,
        },
      ],
    };

    const model = buildSpacetimeSceneModel(graph, {
      mode: 'current',
      spoilers: true,
      temporal,
    });
    const exc = model.conduits.find((c) => c.id === 'exc_d14_d28')!;
    expect(exc).toBeDefined();
    expect(exc.kind).toBe('ghost');
    expect(exc.subKind).toBe('excursion');
    expect(exc.forkFrom?.conduitId).toBe('main');
    expect(exc.mergeTo?.conduitId).toBe('main');

    const loU = exc.forkFrom!.atU;
    const hiU = exc.mergeTo!.atU;
    const midU = (loU + hiU) * 0.5;

    // Inside [loU, hiU]: stays strictly on excursion conduit
    expect(activeConduitAtU(model, loU, exc.id)?.id).toBe(exc.id);
    expect(activeConduitAtU(model, midU, exc.id)?.id).toBe(exc.id);
    expect(activeConduitAtU(model, hiU, exc.id)?.id).toBe(exc.id);

    // Outside [loU, hiU]: automatically falls back to parent trunk ('main')
    expect(activeConduitAtU(model, Math.max(0, loU - 0.05), exc.id)?.id).toBe('main');
    expect(activeConduitAtU(model, Math.min(1, hiU + 0.05), exc.id)?.id).toBe('main');

    // Also verify secondary-world excursion falls back to its secondary parent ('sand'), not 'main'
    const conv8 = makeEightWorldParallelConvergence();
    const graph8 = makeEightWorldGraph();
    const temporalSandExc: TemporalState = {
      ...emptyTemporalState(),
      ghostConduits: [
        {
          id: 'exc_sand_past',
          kind: 'excursion',
          worldKey: 'sand',
          label: '赤砂盟过往游历',
          forkTick: tick(26, 12, 0),
          targetTick: tick(14, 12, 0),
          endTick: tick(20, 12, 0),
          returnTick: tick(26, 12, 0),
          travelerEntityIds: ['w_sand__p_lead'],
          summary: '赤砂盟支管游历',
          events: [],
          active: false,
        },
      ],
    };
    const model8 = buildSpacetimeSceneModel(graph8, {
      mode: 'current',
      spoilers: true,
      convergence: conv8,
      temporal: temporalSandExc,
    });
    const sandExc = model8.conduits.find((c) => c.id === 'exc_sand_past')!;
    expect(sandExc.forkFrom?.conduitId).toBe('sand');
    expect(sandExc.mergeTo?.conduitId).toBe('sand');
    const sandMid = (sandExc.forkFrom!.atU + sandExc.mergeTo!.atU) * 0.5;
    expect(activeConduitAtU(model8, sandMid, sandExc.id)?.id).toBe(sandExc.id);
    expect(activeConduitAtU(model8, Math.max(0, sandExc.forkFrom!.atU - 0.05), sandExc.id)?.id).toBe('sand');
    expect(activeConduitAtU(model8, Math.min(1, sandExc.mergeTo!.atU + 0.05), sandExc.id)?.id).toBe('sand');
  });
});

// -------------------------------------------------------------------------------------------------
// 3. Spatial Safety & Zero Intersection in Both 1-World and 8-World Constellations

describe('M28 spatial safety & zero intersection in 1-world and 8-world scenes', () => {
  it('separates rewind ghost, excursion loop, and 5 progressive trial stubs cleanly without colliding in a 1-world scene', () => {
    const graph = makeSingleWorldGraph();
    const temporal: TemporalState = {
      ...emptyTemporalState(),
      epoch: 6,
      saveAnchor: {
        id: 'anc_main_d20',
        worldKey: 'main',
        tick: tick(20, 8, 0),
        label: 'D20 安全点',
        anchorMessageId: 'm20',
        travelerEntityIds: ['p_hero', 'p_ally'],
        setAtSeq: 4,
      },
      ghostConduits: [
        {
          id: 'ghost_1w',
          kind: 'ghost',
          worldKey: 'main',
          label: '旧线 α',
          forkTick: tick(14, 12, 0),
          endTick: tick(40, 10, 0),
          travelerEntityIds: ['p_hero'],
          summary: '回溯旧线',
          events: [],
        },
        {
          id: 'exc_1w',
          kind: 'excursion',
          worldKey: 'main',
          label: '过去游历',
          forkTick: tick(38, 10, 0),
          targetTick: tick(14, 12, 0),
          endTick: tick(22, 10, 0),
          returnTick: tick(38, 10, 0),
          travelerEntityIds: ['p_hero'],
          summary: '双界游历',
          events: [],
          active: false,
        },
      ],
      trialStubs: makeTrialStubs(5, 'main'),
    };

    const model = buildSpacetimeSceneModel(graph, {
      mode: 'current',
      spoilers: true,
      temporal,
    });
    const main = model.conduits.find((c) => c.id === 'main')!;
    const ghost = model.conduits.find((c) => c.id === 'ghost_1w')!;
    const exc = model.conduits.find((c) => c.id === 'exc_1w')!;
    const stubs = model.conduits.filter((c) => c.kind === 'trial');
    expect(stubs).toHaveLength(5);

    // Project lateral offsets into main's Frenet (n, b) frame
    const projectNB = (c: SpacetimeConduit, u: number) => {
      const pm = spinePointAt(u, main);
      const pc = spinePointAt(u, c);
      const f = spineFrameAt(u, main);
      const dx = pc.x - pm.x;
      const dy = pc.y - pm.y;
      const dz = pc.z - pm.z;
      return {
        dn: dx * f.n.x + dy * f.n.y + dz * f.n.z,
        db: dx * f.b.x + dy * f.b.y + dz * f.b.z,
        dist: Math.hypot(dx, dy, dz),
      };
    };

    // Ghost sits upper-left (dn < 0, db > 0), safely outside primary tube radius
    const ghostPeak = projectNB(ghost, (ghost.startU + ghost.endU) * 0.5);
    expect(ghostPeak.dn).toBeLessThan(0);
    expect(ghostPeak.db).toBeGreaterThan(2.0);
    expect(ghostPeak.dist).toBeGreaterThan(ST3D_BASE_RADIUS);

    // Excursion arches upper-right (dn > 0, db > 0) and smoothly rejoins main at both startU and endU
    const excMid = projectNB(exc, (exc.startU + exc.endU) * 0.5);
    expect(excMid.dn).toBeGreaterThan(1.5);
    expect(excMid.db).toBeGreaterThan(1.5);
    expect(dist3(spinePointAt(exc.startU, exc), spinePointAt(exc.startU, main))).toBeLessThan(1e-4);
    expect(dist3(spinePointAt(exc.endU, exc), spinePointAt(exc.endU, main))).toBeLessThan(1e-4);

    // Ghost & Excursion are separated in opposite lateral quadrants
    const sharedU = (Math.max(ghost.startU, exc.startU) + Math.min(ghost.endU, exc.endU)) * 0.5;
    expect(dist3(spinePointAt(sharedU, ghost), spinePointAt(sharedU, exc))).toBeGreaterThan(2.0);

    // All 5 trial stubs fan strictly downward (db < -2.0) with progressive endU and zero overlap at tips
    for (let i = 0; i < stubs.length; i++) {
      const tip = projectNB(stubs[i], stubs[i].endU);
      expect(tip.db).toBeLessThan(-2.0);
      expect(tip.dist).toBeGreaterThan(ST3D_BASE_RADIUS);
      if (i > 0) {
        expect(stubs[i].endU).toBeGreaterThan(stubs[i - 1].endU);
        const prevTip = spinePointAt(stubs[i - 1].endU, stubs[i - 1]);
        const curTip = spinePointAt(stubs[i].endU, stubs[i]);
        expect(dist3(prevTip, curTip)).toBeGreaterThan(0.5);
      }
    }
  });

  it('in an 8-world dual-ring constellation, confines primary ghost/trial branches strictly to the inner gap (< 4.05) and expands secondary-world temporal branches radially outward with zero intersection', () => {
    const conv8 = makeEightWorldParallelConvergence();
    const graph8 = makeEightWorldGraph();
    const temporal: TemporalState = {
      ...emptyTemporalState(),
      epoch: 4,
      ghostConduits: [
        {
          id: 'ghost_main',
          kind: 'ghost',
          worldKey: 'main',
          label: '主世界残影',
          forkTick: tick(12, 8, 0),
          endTick: tick(38, 12, 0),
          travelerEntityIds: ['p_lead'],
          summary: '主世界回溯',
          events: [],
        },
        {
          id: 'ghost_sand',
          kind: 'ghost',
          worldKey: 'sand',
          label: '赤砂盟残影',
          forkTick: tick(12, 8, 0),
          endTick: tick(38, 12, 0),
          travelerEntityIds: ['w_sand__p_lead'],
          summary: '内环副世界回溯',
          events: [],
        },
        {
          id: 'ghost_opal',
          kind: 'ghost',
          worldKey: 'opal',
          label: '玉髓盆残影',
          forkTick: tick(12, 8, 0),
          endTick: tick(38, 12, 0),
          travelerEntityIds: ['w_opal__p_lead'],
          summary: '外环副世界回溯',
          events: [],
        },
      ],
      trialStubs: [
        ...makeTrialStubs(3, 'main'),
        ...makeTrialStubs(2, 'sand'),
        ...makeTrialStubs(2, 'opal'),
      ],
    };

    const model = buildSpacetimeSceneModel(graph8, {
      mode: 'current',
      spoilers: true,
      convergence: conv8,
      temporal,
    });
    expect(model.isMultiWorld).toBe(true);
    expect(model.hasTemporalBranches).toBe(true);

    const worldConduits = model.conduits.filter((c) => c.kind === 'primary' || c.kind === 'branch');
    expect(worldConduits).toHaveLength(8);
    const main = worldConduits.find((c) => c.id === 'main')!;
    const secondaryWorlds = worldConduits.filter((c) => c.id !== 'main');

    // All 8 world conduits preserve >= 3.5 * ST3D_BASE_RADIUS clearance
    for (let i = 0; i < worldConduits.length; i++) {
      for (let j = i + 1; j < worldConduits.length; j++) {
        for (const u of [0.1, 0.5, 0.9]) {
          expect(dist3(spinePointAt(u, worldConduits[i]), spinePointAt(u, worldConduits[j]))).toBeGreaterThanOrEqual(
            3.5 * ST3D_BASE_RADIUS - 1e-4,
          );
        }
      }
    }

    // 1. Primary world ghost & trial stubs lie STRICTLY in the inner gap (2.2 <= d <= 3.6 < 5.6 - 1.55 = 4.05)
    //    and NEVER intersect any secondary world conduit!
    const primaryTemporal = model.conduits.filter(
      (c) => (c.kind === 'ghost' || c.kind === 'trial') && c.parentWorldKey === 'main',
    );
    expect(primaryTemporal.length).toBe(4); // 1 ghost + 3 trials
    for (const bc of primaryTemporal) {
      const sampleU = bc.kind === 'trial' ? bc.endU : (bc.startU + bc.endU) * 0.5;
      const pBranch = spinePointAt(sampleU, bc);
      const pMain = spinePointAt(sampleU, main);
      const dMain = dist3(pBranch, pMain);
      expect(dMain).toBeGreaterThanOrEqual(2.2);
      expect(dMain).toBeLessThan(5.6 - ST3D_BASE_RADIUS); // strictly inside inner-ring clearance (< 4.05)!

      for (const sec of secondaryWorlds) {
        const pSec = spinePointAt(sampleU, sec);
        const branchRad = bc.kind === 'trial' ? 0.38 : 0.94;
        expect(dist3(pBranch, pSec)).toBeGreaterThan(ST3D_BASE_RADIUS + branchRad);
      }
    }

    // 2. Secondary worlds' (inner-ring 'sand' and outer-ring 'opal') ghost & trial branches expand RADIALLY OUTWARD!
    for (const secKey of ['sand', 'opal'] as const) {
      const parent = worldConduits.find((c) => c.id === secKey)!;
      const secBranches = model.conduits.filter(
        (c) => (c.kind === 'ghost' || c.kind === 'trial') && c.parentWorldKey === secKey,
      );
      expect(secBranches.length).toBe(3); // 1 ghost + 2 trials
      for (const bc of secBranches) {
        const sampleU = bc.kind === 'trial' ? bc.endU : (bc.startU + bc.endU) * 0.5;
        const pMain = spinePointAt(sampleU, main);
        const pParent = spinePointAt(sampleU, parent);
        const pBranch = spinePointAt(sampleU, bc);

        const parentDistFromMain = dist3(pParent, pMain);
        const branchDistFromMain = dist3(pBranch, pMain);
        // Must expand strictly outward from main
        expect(branchDistFromMain).toBeGreaterThan(parentDistFromMain + 1.8);

        // Outward radial dot product > 2.0 (confirms outward radial alignment along slot angle)
        const radLen = Math.max(1e-6, parentDistFromMain);
        const ux = (pParent.x - pMain.x) / radLen;
        const uy = (pParent.y - pMain.y) / radLen;
        const uz = (pParent.z - pMain.z) / radLen;
        const outwardProj =
          (pBranch.x - pParent.x) * ux + (pBranch.y - pParent.y) * uy + (pBranch.z - pParent.z) * uz;
        expect(outwardProj).toBeGreaterThan(2.0);
      }
    }
  });
});

// -------------------------------------------------------------------------------------------------
// 4. Default Collapse Threshold for Death-Loop Trial Stubs (3 Expanded vs 4/5 Collapsed)

describe('M28 death-loop trial stubs default fold threshold (<=3 expanded, >=4 collapsed)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setLang('zh');
  });

  async function mountWithTrialCount(count: number) {
    installMiniDom();
    const graph = makeSingleWorldGraph();
    const temporal: TemporalState = {
      ...emptyTemporalState(),
      epoch: count,
      saveAnchor: {
        id: 'anc_main_d20',
        worldKey: 'main',
        tick: tick(20, 8, 0),
        label: 'D20 安全点',
        anchorMessageId: 'm20',
        travelerEntityIds: ['p_hero', 'p_ally'],
        setAtSeq: 2,
      },
      trialStubs: makeTrialStubs(count, 'main'),
    };
    const model = buildSpacetimeSceneModel(graph, { mode: 'current', spoilers: false, temporal });
    const hostEl = new FakeEl('div') as unknown as HTMLElement;
    const mock3d = makeMock3DApi();
    const ctrl = mountSpacetimePanel(hostEl, {
      model,
      loadSpacetime3D: mock3d.loadSpacetime3D,
      onFallbackTo2D: () => {},
    });
    await Promise.resolve();
    await Promise.resolve();
    return { hostEl, ctrl, mock3d, model };
  }

  it('defaults to trialStubsExpanded === true for 3 stubs and trialStubsExpanded === false for 4 and 5 stubs, with interactive expand & stub inspection', async () => {
    // 3 stubs -> expanded by default
    const r3 = await mountWithTrialCount(3);
    expect(r3.ctrl.getState().trialStubsExpanded).toBe(true);
    const toggle3 = r3.hostEl.querySelector<HTMLElement>('[data-st3d-act="toggle-trial-stubs"]')!;
    expect(toggle3.getAttribute('aria-expanded')).toBe('true');
    const btns3 = [...r3.hostEl.querySelectorAll<HTMLElement>('[data-st3d-trial-stub]')];
    expect(btns3).toHaveLength(3);
    expect(btns3.every((b) => b.hidden === false)).toBe(true);
    r3.ctrl.destroy();

    // 4 stubs -> collapsed by default
    const r4 = await mountWithTrialCount(4);
    expect(r4.ctrl.getState().trialStubsExpanded).toBe(false);
    const toggle4 = r4.hostEl.querySelector<HTMLElement>('[data-st3d-act="toggle-trial-stubs"]')!;
    expect(toggle4.getAttribute('aria-expanded')).toBe('false');
    const btns4 = [...r4.hostEl.querySelectorAll<HTMLElement>('[data-st3d-trial-stub]')];
    expect(btns4).toHaveLength(4);
    expect(btns4.every((b) => b.hidden === true)).toBe(true);
    r4.ctrl.destroy();

    // 5 stubs -> collapsed by default, click toggles expansion, click #2 inspects death cause & intel
    const r5 = await mountWithTrialCount(5);
    expect(r5.ctrl.getState().trialStubsExpanded).toBe(false);
    const toggle5 = r5.hostEl.querySelector<HTMLElement>('[data-st3d-act="toggle-trial-stubs"]')!;
    expect(toggle5.getAttribute('aria-expanded')).toBe('false');
    const btns5 = [...r5.hostEl.querySelectorAll<HTMLElement>('[data-st3d-trial-stub]')];
    expect(btns5).toHaveLength(5);
    expect(btns5.every((b) => b.hidden === true)).toBe(true);

    // Click expand toggle -> all 5 stubs appear, state syncs to 3D & session
    toggle5.click();
    expect(r5.ctrl.getState().trialStubsExpanded).toBe(true);
    expect(toggle5.getAttribute('aria-expanded')).toBe('true');
    expect(btns5.every((b) => b.hidden === false)).toBe(true);
    expect(r5.ctrl.captureSession().trialStubsExpandedUserSet).toBe(true);
    expect(r5.mock3d.updateStateCalls.at(-1)?.trialStubsExpanded).toBe(true);

    // Click stub #2 -> inspector shows trial card with death cause and intel
    btns5[1].click();
    const card = r5.hostEl.querySelector<HTMLElement>('[data-st3d-trial-card="trial_main_2"]');
    expect(card).not.toBeNull();
    expect(card!.textContent).toContain('第 2 次试错死因：北门伏击');
    expect(card!.textContent).toContain('第 2 周目破局情报：守卫换岗规律 #2');
    r5.ctrl.destroy();
  });
});

// -------------------------------------------------------------------------------------------------
// 5. Future Fog Node Masking, God-View Toggle, and 2D Disc Ghost Conduit Isolation + Ring Tinting

describe('M28 future fog masking, god-view toggle, and 2D disc ghost isolation & ring tinting', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setLang('zh');
  });

  it('masks skipped future-fog nodes as ［迷雾未打听 · 已入账］ in blind mode, restores real titles on unlock or spoilers=true, and wires panel reveal/god-view controls', async () => {
    installMiniDom();
    const graph = makeSingleWorldGraph(52);
    const makeFogTemporal = (revealedIds: string[], allRevealed = false): TemporalState => ({
      ...emptyTemporalState(),
      fogSegments: [
        {
          id: 'fog_d10_d50',
          worldKey: 'main',
          fromTick: tick(10, 9, 0),
          toTick: tick(50, 8, 0),
          travelerEntityIds: ['p_hero'],
          summary: '跃迁跳过 40 天',
          revealedIds,
          allRevealed,
        },
      ],
    });

    // 1. Blind play (`spoilers: false`, `revealedIds: []`)
    const blindModel = buildSpacetimeSceneModel(graph, {
      mode: 'current',
      spoilers: false,
      temporal: makeFogTemporal([]),
    });
    const blindEvD28 = blindModel.events.find((e) => e.id === 'ev_d28')!;
    const blindEvD14 = blindModel.events.find((e) => e.id === 'ev_d14')!;
    const blindEvD52 = blindModel.events.find((e) => e.id === 'ev_d52')!;

    expect(blindEvD28.title).toBe('［迷雾未打听 · 已入账］');
    expect(blindEvD28.summary).toBe('');
    expect(blindEvD28.masked).toBe(true);
    expect(blindEvD28.fogSkipped).toBe(true);
    expect(blindEvD28.fogUnlocked).toBe(false);
    expect(blindEvD28.entityIds).toEqual([]);
    expect(blindEvD14.title).toBe('［迷雾未打听 · 已入账］');
    expect(blindEvD52.title).toBe('第五十二天重返码头'); // outside fog interval
    expect(blindModel.fogSegments?.[0]?.totalEvents).toBe(3); // ev_d14, ev_d28, ev_d40
    expect(blindModel.fogSegments?.[0]?.revealedCount).toBe(0);

    // Panel renders reassuring fog card with manual reveal button & god-view toggle
    const revealSpy = vi.fn();
    const spoilerSpy = vi.fn();
    const hostEl = new FakeEl('div') as unknown as HTMLElement;
    const mock3d = makeMock3DApi();
    const ctrl = mountSpacetimePanel(hostEl, {
      model: blindModel,
      spoilers: false,
      onRevealFogEntry: revealSpy,
      onToggleSpoilers: spoilerSpy,
      loadSpacetime3D: mock3d.loadSpacetime3D,
      onFallbackTo2D: () => {},
    });
    await Promise.resolve();
    await Promise.resolve();

    ctrl.focusEvent('ev_d28');
    const fogCard = hostEl.querySelector<HTMLElement>('[data-st3d-fog-card="ev_d28"]');
    expect(fogCard).not.toBeNull();
    expect(fogCard!.textContent).toContain('［迷雾未打听 · 已入账］');
    expect(fogCard!.textContent).toContain(t('st3d_temporalFogReassure'));

    const revealBtn = hostEl.querySelector<HTMLElement>('[data-st3d-reveal-fog="ev_d28"]')!;
    revealBtn.click();
    expect(revealSpy).toHaveBeenCalledWith({ fogSegmentId: 'fog_d10_d50', targetId: 'ev_d28' });

    const godBtn = hostEl.querySelector<HTMLElement>('[data-st3d-act="toggle-spoilers"]')!;
    godBtn.click();
    expect(spoilerSpy).toHaveBeenCalledTimes(1);
    ctrl.destroy();

    // 2. Single-entry unlock (`revealedIds: ['ev_d28']`, still `spoilers: false`)
    const partialModel = buildSpacetimeSceneModel(graph, {
      mode: 'current',
      spoilers: false,
      temporal: makeFogTemporal(['ev_d28']),
    });
    const unlockedD28 = partialModel.events.find((e) => e.id === 'ev_d28')!;
    const stillVeiledD14 = partialModel.events.find((e) => e.id === 'ev_d14')!;
    expect(unlockedD28.title).toBe('红帆船队封锁港口');
    expect(unlockedD28.summary).toContain('封锁主航道');
    expect(unlockedD28.masked).toBeUndefined();
    expect(unlockedD28.fogSkipped).toBe(true);
    expect(unlockedD28.fogUnlocked).toBe(true);
    expect(unlockedD28.entityIds).toContain('p_native');
    expect(stillVeiledD14.title).toBe('［迷雾未打听 · 已入账］');
    expect(stillVeiledD14.masked).toBe(true);
    expect(partialModel.fogSegments?.[0]?.revealedCount).toBe(1);

    // 3. God View (`spoilers: true`, even with `revealedIds: []`) -> 100% restored real titles!
    const godModel = buildSpacetimeSceneModel(graph, {
      mode: 'current',
      spoilers: true,
      temporal: makeFogTemporal([]),
    });
    expect(godModel.events.find((e) => e.id === 'ev_d14')!.title).toBe('北岸灯塔失火');
    expect(godModel.events.find((e) => e.id === 'ev_d28')!.title).toBe('红帆船队封锁港口');
    expect(godModel.events.find((e) => e.id === 'ev_d40')!.title).toBe('海湾停火密约');
    expect(godModel.events.every((e) => !e.masked)).toBe(true);

    const hostGod = new FakeEl('div') as unknown as HTMLElement;
    const ctrlGod = mountSpacetimePanel(hostGod, {
      model: godModel,
      spoilers: true,
      onToggleSpoilers: spoilerSpy,
      loadSpacetime3D: mock3d.loadSpacetime3D,
      onFallbackTo2D: () => {},
    });
    await Promise.resolve();
    const fogPillGod = hostGod.querySelector<HTMLElement>('.st3d-temporal-pill.is-fog')!;
    expect(fogPillGod.classList.contains('is-god')).toBe(true);
    expect(fogPillGod.getAttribute('aria-pressed')).toBe('true');
    ctrlGod.destroy();
  });

  it('2D disc focusing a ghost conduit strictly isolates branch events/entities and tints the outer contour ring with the ghost conduit color', () => {
    installMiniDom();
    const graph = makeSingleWorldGraph(52);
    const temporal: TemporalState = {
      ...emptyTemporalState(),
      epoch: 1,
      ghostConduits: [
        {
          id: 'ghost_alpha',
          kind: 'ghost',
          worldKey: 'main',
          label: '旧线 α',
          forkTick: tick(14, 12, 0),
          endTick: tick(38, 18, 0),
          travelerEntityIds: ['p_hero', 'p_ally'],
          summary: '被放弃的旧线',
          events: [
            {
              id: 'ghost_ev_d26',
              title: '旧线 α 专属决战',
              tick: tick(26, 12, 0),
              summary: '仅存于残影管 α 的事件',
              participants: ['p_ally'],
              worldKey: 'main',
            },
          ],
        },
      ],
    };

    const model = buildSpacetimeSceneModel(graph, {
      mode: 'current',
      spoilers: true,
      temporal,
    });
    const ghostConduit = model.conduits.find((c) => c.id === 'ghost_alpha')!;
    const ghostEv = model.events.find((e) => e.id === 'ghost_ev_d26')!;
    const mainEvNear = model.events.find((e) => e.id === 'ev_d28')!;
    expect(ghostConduit).toBeDefined();
    expect(ghostEv.conduitId).toBe('ghost_alpha');
    expect(mainEvNear.conduitId).toBe('main');

    // Pure isolation helpers
    expect(isEventInActiveConduit(ghostEv, model, ghostEv.u, 'ghost_alpha')).toBe(true);
    expect(isEventInActiveConduit(mainEvNear, model, ghostEv.u, 'ghost_alpha')).toBe(false);
    expect(isEventInActiveConduit(ghostEv, model, ghostEv.u, 'main')).toBe(false);
    expect(isEventInActiveConduit(mainEvNear, model, ghostEv.u, 'main')).toBe(true);

    const allyTrack = model.entities.find((e) => e.entityId === 'p_ally')!;
    const nativeTrack = model.entities.find((e) => e.entityId === 'p_native')!;
    expect(isEntityInActiveConduit(allyTrack, model, ghostEv.u, 'ghost_alpha')).toBe(true);
    expect(isEntityInActiveConduit(nativeTrack, model, ghostEv.u, 'ghost_alpha')).toBe(false);

    // 2D Disc projection under focusedConduitId='ghost_alpha' vs 'main'
    const ghostProj = computeDiscProjection(
      model,
      {
        sliceU: ghostEv.u,
        windowHalfSpan: 0.2,
        selectedEntityId: null,
        focusedConduitId: 'ghost_alpha',
        canvasTheme: 'deep',
      },
      320,
      320,
    );
    expect(ghostProj.visibleEvents.map((v) => v.ev.id)).toEqual(['ghost_ev_d26']);
    expect(ghostProj.activeEntities.map((a) => a.ent.entityId)).toEqual(['p_ally']);

    const mainProj = computeDiscProjection(
      model,
      {
        sliceU: ghostEv.u,
        windowHalfSpan: 0.2,
        selectedEntityId: null,
        focusedConduitId: 'main',
        canvasTheme: 'deep',
      },
      320,
      320,
    );
    expect(mainProj.visibleEvents.some((v) => v.ev.id === 'ghost_ev_d26')).toBe(false);
    expect(mainProj.visibleEvents.some((v) => v.ev.id === 'ev_d28')).toBe(true);

    // Mounted 2D Disc canvas outer/focus ring stroke tint check:
    // ghostConduit.colorHex is '#a78bfa' -> RGB '167, 139, 250'
    const canvas = new FakeEl('canvas');
    const mockCtx = new MockCanvas2DContext();
    canvas.mockCtx = mockCtx;
    canvas.clientWidth = 300;
    canvas.clientHeight = 300;

    const disc = mountSpacetimeDisc(
      canvas as unknown as HTMLCanvasElement,
      model,
      {
        sliceU: ghostEv.u,
        windowHalfSpan: 0.2,
        selectedEntityId: null,
        focusedConduitId: 'ghost_alpha',
        canvasTheme: 'deep',
      },
      { onSelectEvent: () => {}, onSelectEntity: () => {} },
    );
    // First two strokes on the disc are the outer dashed ring (R) and inner focus ring (0.7*R)
    const ghostRingStrokes = mockCtx.strokes.slice(0, 2).map((s) => s.strokeStyle);
    expect(ghostRingStrokes.every((s) => s.includes('167, 139, 250'))).toBe(true);

    // Switching back to main trunk on single-world restores classic cyan ring ('56, 189, 248')
    mockCtx.strokes = [];
    disc.updateState({ focusedConduitId: 'main' });
    const mainRingStrokes = mockCtx.strokes.slice(0, 2).map((s) => s.strokeStyle);
    expect(mainRingStrokes.every((s) => s.includes('56, 189, 248'))).toBe(true);
    disc.destroy();
  });
});

// -------------------------------------------------------------------------------------------------
// 6. Zero DOM Noise on Non-Time-Travel Single-World Games (.st3d-temporal-bar === 0 & Strictly 7 Tabs)

describe('M28 zero DOM noise on ordinary non-time-travel single-world campaigns', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setLang('zh');
  });

  it('renders 0 .st3d-temporal-bar nodes and strictly 7 worldline tabs when no temporal travel exists', async () => {
    installMiniDom();
    const graph = makeSingleWorldGraph();
    const model = buildSpacetimeSceneModel(graph, {
      mode: 'current',
      spoilers: false,
      temporal: null,
    });
    expect(model.isMultiWorld).toBe(false);
    expect(model.hasTemporalBranches).toBe(false);
    expect(model.conduits).toHaveLength(1);

    // 1. Standalone SpacetimePanel: 0 temporal bar, 0 world bar, 0 temporal legend dots
    const hostEl = new FakeEl('div') as unknown as HTMLElement;
    const mock3d = makeMock3DApi();
    const ctrl = mountSpacetimePanel(hostEl, {
      model,
      loadSpacetime3D: mock3d.loadSpacetime3D,
      onFallbackTo2D: () => {},
    });
    await Promise.resolve();
    await Promise.resolve();

    expect(hostEl.querySelectorAll('.st3d-temporal-bar')).toHaveLength(0);
    expect(hostEl.querySelectorAll('.st3d-world-bar')).toHaveLength(0);
    expect(
      hostEl.querySelectorAll('.st3d-leg-dot.is-ghost, .st3d-leg-dot.is-corridor, .st3d-leg-dot.is-trial, .st3d-leg-dot.is-fog'),
    ).toHaveLength(0);
    ctrl.destroy();

    // 2. Full GraphPanel with Living World enabled: strictly 7 tabs & 0 .st3d-temporal-bar in 3D view
    const panel = new GraphPanel(
      () => ({ pack: graph, current: graph, spoilers: false }),
      () => {},
    );
    panel.loadSpacetime3D = mock3d.loadSpacetime3D;
    panel.getTemporalState = () => null;
    panel.livingWorld = {
      read: () => ({
        mode: 'auto',
        revision: 'r1',
        lastTick: tick(52, 9, 0),
        unreadCount: 0,
        pulses: [],
        archivedPulses: [],
        agendas: [],
        nsfwMode: false,
        busy: false,
        nowTick: tick(52, 9, 0),
        originDate: { y: 2026, m: 5, d: 1 },
      }),
      setMode: async () => {},
      evolveNow: async () => ({ ok: true }),
      toggleWatch: async () => {},
      markRead: async () => {},
    };
    panel.configureView({ spacetime3d: true }, () => {});
    panel.toggle(true);

    const tabButtons = [...panel.el.querySelectorAll<HTMLElement>('.cg-pages button')];
    expect(tabButtons).toHaveLength(7);
    expect(tabButtons.map((b) => b.dataset.act)).toEqual([
      'overview',
      'list',
      'map',
      'pulses',
      'relations',
      'nature',
      'members',
    ]);

    // Open 3D spacetime view -> strictly 0 .st3d-temporal-bar nodes
    panel.el.querySelector<HTMLElement>('[data-act="map"]')!.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(panel.el.querySelectorAll('.st3d-temporal-bar')).toHaveLength(0);
    expect(panel.el.querySelectorAll('.st3d-world-bar')).toHaveLength(0);

    panel.destroy();
  });

  it('keeps multi-world world pills clean of temporal conduits and invalidates GraphPanel spacetime cache when temporal state changes or rolls back', async () => {
    installMiniDom();
    const conv8 = makeEightWorldParallelConvergence();
    const graph8 = makeEightWorldGraph() as GraphData;
    const temporalWithBranches: TemporalState = {
      ...emptyTemporalState(),
      epoch: 2,
      ghostConduits: [
        {
          id: 'ghost_main_cache',
          kind: 'ghost',
          worldKey: 'main',
          label: '主世界残影',
          forkTick: tick(10, 8, 0),
          endTick: tick(30, 8, 0),
          travelerEntityIds: ['p_lead'],
          summary: '回溯旧线',
          events: [],
        },
      ],
      trialStubs: makeTrialStubs(4, 'main'),
    };

    // 1. In 8-world + temporal mode, .st3d-world-bar has strictly 10 pills (all + 8 worlds + cross), zero ghost/trial pollution!
    const model8t = buildSpacetimeSceneModel(graph8, {
      mode: 'current',
      spoilers: false,
      convergence: conv8,
      temporal: temporalWithBranches,
    });
    const hostEl = new FakeEl('div') as unknown as HTMLElement;
    const mock3d = makeMock3DApi();
    const ctrl = mountSpacetimePanel(hostEl, {
      model: model8t,
      loadSpacetime3D: mock3d.loadSpacetime3D,
      onFallbackTo2D: () => {},
    });
    await Promise.resolve();
    await Promise.resolve();

    const worldPills = [...hostEl.querySelectorAll<HTMLElement>('.st3d-world-pill')].map((b) => b.dataset.st3dWorld);
    expect(worldPills).toEqual(['all', 'main', 'sand', 'rift', 'frost', 'spire', 'vale', 'mesa', 'opal', 'cross']);
    expect(hostEl.querySelectorAll('.st3d-temporal-bar')).toHaveLength(1);
    expect(ctrl.getState().trialStubsExpanded).toBe(false);
    ctrl.destroy();

    // 2. GraphPanel spacetimeModelCache invalidates cleanly when getTemporalState transitions null -> temporal -> null
    let curTemporal: TemporalState | null = null;
    const graphSingle = makeSingleWorldGraph();
    const panelMock = makeMock3DApi();
    const panel = new GraphPanel(
      () => ({ pack: graphSingle, current: graphSingle, spoilers: false }),
      () => {},
    );
    panel.loadSpacetime3D = panelMock.loadSpacetime3D;
    panel.getTemporalState = () => curTemporal;
    panel.configureView({ spacetime3d: true }, () => {});
    panel.toggle(true);
    panel.el.querySelector<HTMLElement>('[data-act="map"]')!.click();
    await Promise.resolve();
    await Promise.resolve();

    expect(panelMock.mountedModels).toHaveLength(1);
    expect(panelMock.mountedModels[0].hasTemporalBranches).toBe(false);
    expect(panel.el.querySelectorAll('.st3d-temporal-bar')).toHaveLength(0);

    // Transition to temporal branches -> cache miss rebuilds model & mounts .st3d-temporal-bar
    curTemporal = temporalWithBranches;
    panel.refreshIfChanged('sig_temporal_on');
    await Promise.resolve();
    await Promise.resolve();
    expect(panelMock.mountedModels).toHaveLength(2);
    expect(panelMock.mountedModels[1].hasTemporalBranches).toBe(true);
    expect(panelMock.mountedModels[1].isMultiWorld).toBe(false);
    expect(panel.el.querySelectorAll('.st3d-temporal-bar')).toHaveLength(1);

    // Roll back to null temporal -> cache miss rebuilds clean single-world model with 0 temporal bar!
    curTemporal = null;
    panel.refreshIfChanged('sig_temporal_off');
    await Promise.resolve();
    await Promise.resolve();
    expect(panelMock.mountedModels).toHaveLength(3);
    expect(panelMock.mountedModels[2].hasTemporalBranches).toBe(false);
    expect(panel.el.querySelectorAll('.st3d-temporal-bar')).toHaveLength(0);

    panel.destroy();
  });
});
