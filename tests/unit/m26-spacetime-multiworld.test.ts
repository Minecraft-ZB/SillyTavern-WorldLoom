import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ST3D_BASE_RADIUS,
  activeConduitAtU,
  buildSpacetimeSceneModel,
  computeDiscProjection,
  conduitLengthScaleForCount,
  isEntityInActiveConduit,
  isEventInActiveConduit,
  nearestEventInActiveConduit,
  setLang,
  spinePointAt,
  t,
  type ConvergenceConfig,
  type Spacetime3DCallbacks,
  type Spacetime3DController,
  type Spacetime3DMountApi,
  type Spacetime3DState,
  type SpacetimeConduit,
  type SpacetimeSceneModel,
  type SpacetimeGraphInput,
} from '../../src/core';
import { mountSpacetimePanel } from '../../src/core/ui/spacetime-panel';
import { tick } from './fake';

// -------------------------------------------------------------------------------------------------
// Lightweight Mini-DOM Shim (patterned after m25-spacetime-bundle-and-ui.test.ts)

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

const VOID_TAGS = new Set(['input', 'br', 'hr', 'img', 'meta', 'link', 'col', 'area', 'base']);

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
  style: Record<string, string> = { display: '', transform: '', cursor: '', background: '', color: '' };
  hidden = false;
  checked = false;
  disabled = false;
  value = '';
  clientWidth = 1280;
  clientHeight = 760;
  width = 320;
  height = 320;
  private _text = '';

  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
    this.classList = new FakeClassList(this);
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
  dispatchEvent(ev: { type: string; target?: FakeEl; preventDefault?: () => void; stopPropagation?: () => void }) {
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
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    disconnect() {}
  });
  return { doc, body };
}

// -------------------------------------------------------------------------------------------------
// Fixtures: Single-World & 4-World Convergence Scenarios

function makeSingleWorldGraph(): SpacetimeGraphInput {
  return {
    nodes: [
      {
        id: 'ev_a1',
        title: '星港启程',
        lane: 'HARD',
        tick: tick(1, 8),
        when: 'D1 08:00',
        short: 'D1',
        summary: '主世界启程',
        status: 'occurred',
        refs: [
          { id: 'p_a1', name: '林岚', type: 'Person', kind: 'Actor' },
          { id: 'org_a1', name: '晨曦行会', type: 'Organization', kind: 'Involves' },
        ],
      },
      {
        id: 'ev_a2',
        title: '港口条约',
        lane: 'RUNTIME',
        tick: tick(5, 10),
        when: 'D5 10:00',
        short: 'D5',
        summary: '签署港口条约',
        status: 'runtime',
        refs: [
          { id: 'p_a1', name: '林岚', type: 'Person', kind: 'Actor' },
          { id: 'org_a1', name: '晨曦行会', type: 'Organization', kind: 'Involves' },
        ],
      },
    ],
    edges: [{ from: 'ev_a1', to: 'ev_a2', kind: 'cause', note: '直接推进' }],
    nowTick: tick(5, 10),
    origin: { y: 2026, m: 4, d: 1 },
  };
}

function makeFourWorldScenario(extraEventCount = 0): {
  graph: SpacetimeGraphInput;
  convergence: ConvergenceConfig;
  mergeTick: number;
  splitTick: number;
  bridgeTick: number;
  leakTick: number;
} {
  const mergeTick = tick(10, 0);
  const splitTick = tick(16, 0);
  const bridgeTick = tick(8, 0);
  const leakTick = tick(13, 0);

  const convergence: ConvergenceConfig = {
    version: 1,
    worlds: [
      {
        worldKey: 'main',
        isPrimary: true,
        label: '星港主界',
        packId: 'harbor-main',
        packVersion: '1.0.0',
        colorHex: '#38bdf8',
        calendarAlign: { mode: 'same_origin' },
        offsetMinutes: 0,
      },
      {
        worldKey: 'spire',
        isPrimary: false,
        label: '齿轮尖塔',
        packId: 'clockwork-spire',
        packVersion: '1.0.0',
        colorHex: '#fb923c',
        calendarAlign: { mode: 'same_origin' },
        offsetMinutes: 0,
        enteredAtTick: mergeTick,
        splitAtTick: splitTick,
      },
      {
        worldKey: 'vale',
        isPrimary: false,
        label: '翠林谷地',
        packId: 'verdant-vale',
        packVersion: '1.0.0',
        colorHex: '#a78bfa',
        calendarAlign: { mode: 'same_origin' },
        offsetMinutes: 0,
        enteredAtTick: bridgeTick,
      },
      {
        worldKey: 'astral',
        isPrimary: false,
        label: '星穹要塞',
        packId: 'astral-citadel',
        packVersion: '1.0.0',
        colorHex: '#34d399',
        calendarAlign: { mode: 'same_origin' },
        offsetMinutes: 0,
        enteredAtTick: leakTick,
      },
    ],
    links: [
      {
        id: 'link_merge_spire',
        kind: 'full_merge',
        fromWorldKey: 'main',
        toWorldKey: 'spire',
        timing: 'present',
        atTick: mergeTick,
        omenSpanMinutes: 360,
        title: '星港与齿轮尖塔全面合流',
        eventId: 'w_conv__link_merge_spire',
        omenEventId: 'w_conv__omen_merge_spire',
      },
      {
        id: 'link_bridge_vale',
        kind: 'bridge_portal',
        fromWorldKey: 'main',
        toWorldKey: 'vale',
        timing: 'present',
        atTick: bridgeTick,
        title: '翠林谷地跨界通道开启',
        eventId: 'w_conv__link_bridge_vale',
      },
      {
        id: 'link_leak_astral',
        kind: 'high_tier_leak',
        fromWorldKey: 'main',
        toWorldKey: 'astral',
        timing: 'future',
        atTick: leakTick,
        title: '星穹要塞高阶异象渗透',
        eventId: 'w_conv__link_leak_astral',
      },
    ],
    splitEvents: {
      spire: 'w_conv__split_spire',
    },
  };

  const nodes: SpacetimeGraphInput['nodes'] = [
    // --- World A (Primary: main) ---
    {
      id: 'ev_a_pre1',
      title: '主界开港典礼',
      lane: 'HARD',
      tick: tick(1, 8),
      when: 'D1 08:00',
      short: 'D1',
      summary: '主世界孤立期开端',
      status: 'occurred',
      refs: [
        { id: 'p_a1', name: '林岚', type: 'Person', kind: 'Actor' },
        { id: 'org_a1', name: '晨曦行会', type: 'Organization', kind: 'Involves' },
      ],
    },
    {
      id: 'ev_a_pre2',
      title: '主界海防演习',
      lane: 'SOFT',
      tick: tick(5, 10),
      when: 'D5 10:00',
      short: 'D5',
      summary: '主世界孤立期中段',
      status: 'occurred',
      refs: [
        { id: 'p_a1', name: '林岚', type: 'Person', kind: 'Actor' },
        { id: 'org_a1', name: '晨曦行会', type: 'Organization', kind: 'Involves' },
      ],
    },
    {
      id: 'ev_a_merged',
      title: '合流后主界议会',
      lane: 'RUNTIME',
      tick: tick(12, 10),
      when: 'D12 10:00',
      short: 'D12',
      summary: '两界合流后共同议事',
      status: 'runtime',
      refs: [
        { id: 'p_a1', name: '林岚', type: 'Person', kind: 'Actor' },
        { id: 'p_a_postonly', name: '苏衡', type: 'Person', kind: 'Actor' },
        { id: 'org_a1', name: '晨曦行会', type: 'Organization', kind: 'Involves' },
      ],
    },
    {
      id: 'ev_a_post_split',
      title: '分叉后主界重建',
      lane: 'SOFT',
      tick: tick(19, 10),
      when: 'D19 10:00',
      short: 'D19',
      summary: '主界独自继续推进',
      status: 'future',
      refs: [{ id: 'p_a1', name: '林岚', type: 'Person', kind: 'Actor' }],
    },

    // --- World B (Secondary: spire, full_merge at Day 10 + splitAtTick at Day 16) ---
    {
      id: 'w_spire__ev_pre1',
      title: '尖塔孤立启航',
      lane: 'HARD',
      tick: tick(2, 9),
      when: 'D2 09:00',
      short: 'D2',
      summary: '尖塔合流前独立旧史一',
      status: 'occurred',
      refs: [
        { id: 'w_spire__p_b1', name: '洛宁', type: 'Person', kind: 'Actor' },
        { id: 'w_spire__p_b_preonly', name: '旧守钟人', type: 'Person', kind: 'Involves' },
        { id: 'w_spire__org_b1', name: '发条工坊', type: 'Organization', kind: 'Involves' },
      ],
    },
    {
      id: 'w_spire__ev_pre2',
      title: '尖塔蒸汽议约',
      lane: 'SOFT',
      tick: tick(6, 14),
      when: 'D6 14:00',
      short: 'D6',
      summary: '尖塔合流前独立旧史二',
      status: 'occurred',
      refs: [
        { id: 'w_spire__p_b1', name: '洛宁', type: 'Person', kind: 'Actor' },
        { id: 'w_spire__org_b1', name: '发条工坊', type: 'Organization', kind: 'Involves' },
      ],
    },
    {
      id: 'w_spire__ev_merged',
      title: '尖塔工匠并入星港',
      lane: 'RUNTIME',
      tick: tick(12, 14),
      when: 'D12 14:00',
      short: 'D12',
      summary: '合流后共享主干中的尖塔事件',
      status: 'runtime',
      refs: [
        { id: 'w_spire__p_b1', name: '洛宁', type: 'Person', kind: 'Actor' },
        { id: 'w_spire__p_b_postonly', name: '新学徒', type: 'Person', kind: 'Actor' },
        { id: 'w_spire__org_b1', name: '发条工坊', type: 'Organization', kind: 'Involves' },
      ],
    },
    {
      id: 'w_spire__ev_split1',
      title: '尖塔分叉独立纪元',
      lane: 'SOFT',
      tick: tick(18, 12),
      when: 'D18 12:00',
      short: 'D18',
      summary: '尖塔从主干分叉后的独立支线',
      status: 'future',
      refs: [{ id: 'w_spire__p_b1', name: '洛宁', type: 'Person', kind: 'Actor' }],
    },

    // --- World C (Secondary: vale, parallel bridge_portal at Day 8) ---
    {
      id: 'w_vale__ev_c1',
      title: '翠林谷地春祭',
      lane: 'SOFT',
      tick: tick(3, 12),
      when: 'D3 12:00',
      short: 'D3',
      summary: '翠林谷地平行支线事件一',
      status: 'occurred',
      refs: [
        { id: 'w_vale__p_c1', name: '青禾', type: 'Person', kind: 'Actor' },
        { id: 'w_vale__org_c1', name: '林间公社', type: 'Organization', kind: 'Involves' },
      ],
    },
    {
      id: 'w_vale__ev_c2',
      title: '翠林使节启程',
      lane: 'SOFT',
      tick: tick(14, 9),
      when: 'D14 09:00',
      short: 'D14',
      summary: '翠林谷地平行支线事件二',
      status: 'future',
      refs: [{ id: 'w_vale__p_c1', name: '青禾', type: 'Person', kind: 'Actor' }],
    },

    // --- World D (Secondary: astral, parallel high_tier_leak at Day 13) ---
    {
      id: 'w_astral__ev_d1',
      title: '星穹要塞观星会',
      lane: 'FREE',
      tick: tick(4, 20),
      when: 'D4 20:00',
      short: 'D4',
      summary: '星穹要塞平行支线事件一',
      status: 'occurred',
      refs: [{ id: 'w_astral__p_d1', name: '辰星官', type: 'Person', kind: 'Actor' }],
    },
    {
      id: 'w_astral__ev_d2',
      title: '星穹余波观测',
      lane: 'SOFT',
      tick: tick(17, 15),
      when: 'D17 15:00',
      short: 'D17',
      summary: '星穹要塞平行支线事件二',
      status: 'future',
      refs: [{ id: 'w_astral__p_d1', name: '辰星官', type: 'Person', kind: 'Actor' }],
    },

    // --- Synthetic Convergence Topology Events ---
    {
      id: 'w_conv__link_bridge_vale',
      title: '翠林谷地跨界通道开启',
      lane: 'HARD',
      tick: bridgeTick,
      when: 'D8 00:00',
      short: 'D8',
      summary: '跨界通道稳定开启',
      status: 'occurred',
    },
    {
      id: 'w_conv__omen_merge_spire',
      title: '星港与齿轮尖塔全面合流（前兆）',
      lane: 'SOFT',
      tick: mergeTick - 360,
      tickHi: mergeTick,
      when: 'D9 18:00',
      short: 'D9',
      summary: '两界合流前兆窗口',
      status: 'occurred',
    },
    {
      id: 'w_conv__link_merge_spire',
      title: '星港与齿轮尖塔全面合流',
      lane: 'HARD',
      tick: mergeTick,
      when: 'D10 00:00',
      short: 'D10',
      summary: '主世界与齿轮尖塔合为一体',
      status: 'occurred',
    },
    {
      id: 'w_conv__link_leak_astral',
      title: '星穹要塞高阶异象渗透',
      lane: 'SOFT',
      tick: leakTick,
      when: 'D13 00:00',
      short: 'D13',
      summary: '高位异象渗透',
      status: 'future',
    },
    {
      id: 'w_conv__split_spire',
      title: '齿轮尖塔世界分叉分离',
      lane: 'SOFT',
      tick: splitTick,
      when: 'D16 00:00',
      short: 'D16',
      summary: '齿轮尖塔从主干分叉',
      status: 'future',
    },
  ];

  // Optional dense load to trigger 26x dynamic conduit stretch
  for (let i = 0; i < extraEventCount; i++) {
    const tk = tick(1, 0) + Math.floor((i / Math.max(1, extraEventCount)) * (19 * 1440));
    const bucket = i % 4;
    const id =
      bucket === 0
        ? `ev_bulk_${i}`
        : bucket === 1
          ? `w_spire__ev_bulk_${i}`
          : bucket === 2
            ? `w_vale__ev_bulk_${i}`
            : `w_astral__ev_bulk_${i}`;
    nodes.push({
      id,
      title: `密集节点_${i}`,
      lane: i % 20 === 0 ? 'HARD' : 'FREE',
      tick: tk,
      when: `D${Math.floor(tk / 1440)}`,
      short: `D${Math.floor(tk / 1440)}`,
      summary: `负载测试节点 ${i}`,
      status: tk <= tick(12, 14) ? 'occurred' : 'future',
    });
  }

  const edges: SpacetimeGraphInput['edges'] = [
    { from: 'ev_a_pre1', to: 'ev_a_pre2', kind: 'cause' },
    { from: 'ev_a_pre2', to: 'ev_a_merged', kind: 'precedes' },
    { from: 'w_spire__ev_pre1', to: 'w_spire__ev_pre2', kind: 'cause' },
    { from: 'w_conv__omen_merge_spire', to: 'w_conv__link_merge_spire', kind: 'precedes' },
    { from: 'w_conv__link_merge_spire', to: 'w_spire__ev_merged', kind: 'enables' },
  ];

  return {
    graph: {
      nodes,
      edges,
      nowTick: tick(12, 14),
      origin: { y: 2026, m: 4, d: 1 },
    },
    convergence,
    mergeTick,
    splitTick,
    bridgeTick,
    leakTick,
  };
}

function minDistanceToMain(conduit: SpacetimeConduit, main: SpacetimeConduit, filterFrac: (frac: number) => boolean): number {
  const pts = conduit.spinePoints;
  let minD = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const frac = pts.length > 1 ? i / (pts.length - 1) : 0;
    if (!filterFrac(frac)) continue;
    const sp = pts[i];
    const mp = spinePointAt(sp.u, main);
    const d = Math.hypot(sp.x - mp.x, sp.y - mp.y, sp.z - mp.z);
    if (d < minD) minD = d;
  }
  return minD;
}

// -------------------------------------------------------------------------------------------------
// 1. Single-World M25 Regression Guard

describe('M26 spacetime-model single-world backward compatibility', () => {
  it('keeps isMultiWorld falsy/undefined and preserves exact M25 single-world scene output', () => {
    const g = makeSingleWorldGraph();
    const mNoConv = buildSpacetimeSceneModel(g, { mode: 'current', spoilers: true });
    const mSingleConv = buildSpacetimeSceneModel(g, {
      mode: 'current',
      spoilers: true,
      convergence: {
        version: 1,
        worlds: [
          {
            worldKey: 'main',
            isPrimary: true,
            label: 'Single',
            packId: 'demo',
            packVersion: '1.0.0',
            colorHex: '#38bdf8',
            calendarAlign: { mode: 'same_origin' },
            offsetMinutes: 0,
          },
        ],
        links: [],
      },
    });

    expect(Boolean(mNoConv.isMultiWorld)).toBe(false);
    expect(Boolean(mSingleConv.isMultiWorld)).toBe(false);
    expect(mNoConv.conduits).toHaveLength(1);
    expect(mNoConv.conduits[0].id).toBe('main');
    expect(mNoConv.portalLinks ?? []).toHaveLength(0);
    expect(mSingleConv.conduits).toHaveLength(1);
    expect(mNoConv.events.every((e) => e.conduitId === 'main' && e.worldKey === undefined && e.isCrossWorld === undefined)).toBe(true);
    expect(mNoConv.events).toEqual(mSingleConv.events);
    expect(mNoConv.conduits[0].spinePoints).toEqual(mSingleConv.conduits[0].spinePoints);

    // Single-world isolation helpers always pass through
    expect(activeConduitAtU(mNoConv, 0.5, 'main')?.id).toBe('main');
    expect(isEventInActiveConduit(mNoConv.events[0], mNoConv, 0.5, 'main')).toBe(true);
    expect(isEntityInActiveConduit(mNoConv.entities[0], mNoConv, 0.5, 'main')).toBe(true);

    // Empty graph fallback also stays single-world
    const mEmpty = buildSpacetimeSceneModel({ nodes: [], edges: [], nowTick: null }, { mode: 'current', spoilers: true });
    expect(Boolean(mEmpty.isMultiWorld)).toBe(false);
  });
});

// -------------------------------------------------------------------------------------------------
// 2. 4-World Geometry, Clearance & Portal Links (including 26x stretch stress test)

describe('M26 spacetime-model 4-world conduit geometry, clearance & portalLinks', () => {
  it('generates finite spines, >= 3.4 * ST3D_BASE_RADIUS clearance (even under 26x stretch), and complete portalLinks', () => {
    const { graph, convergence } = makeFourWorldScenario(0);
    const model = buildSpacetimeSceneModel(graph, { mode: 'current', spoilers: true, convergence });

    expect(model.isMultiWorld).toBe(true);
    // 5 conduits: main + spire (pre-merge) + spire_split (post-split) + vale (parallel) + astral (parallel)
    expect(model.conduits.map((c) => c.id)).toEqual(['main', 'spire', 'spire_split', 'vale', 'astral']);

    // Every spine point across every conduit is finite, monotonic in u, and positive radius
    for (const c of model.conduits) {
      expect(c.spinePoints.length).toBeGreaterThanOrEqual(24);
      for (let i = 0; i < c.spinePoints.length; i++) {
        const sp = c.spinePoints[i];
        expect(Number.isFinite(sp.u)).toBe(true);
        expect(Number.isFinite(sp.x)).toBe(true);
        expect(Number.isFinite(sp.y)).toBe(true);
        expect(Number.isFinite(sp.z)).toBe(true);
        expect(Number.isFinite(sp.radius) && sp.radius > 0).toBe(true);
        if (i > 0) expect(sp.u).toBeGreaterThanOrEqual(c.spinePoints[i - 1].u);
      }
    }

    const mainC = model.conduits.find((c) => c.id === 'main')!;
    const spireC = model.conduits.find((c) => c.id === 'spire')!;
    const spireSplitC = model.conduits.find((c) => c.id === 'spire_split')!;
    const valeC = model.conduits.find((c) => c.id === 'vale')!;
    const astralC = model.conduits.find((c) => c.id === 'astral')!;
    const minReqClearance = 3.4 * ST3D_BASE_RADIUS;

    expect(minDistanceToMain(spireC, mainC, (f) => f <= 0.55)).toBeGreaterThanOrEqual(minReqClearance);
    expect(minDistanceToMain(spireSplitC, mainC, (f) => f >= 0.45)).toBeGreaterThanOrEqual(minReqClearance);
    expect(minDistanceToMain(valeC, mainC, () => true)).toBeGreaterThanOrEqual(minReqClearance);
    expect(minDistanceToMain(astralC, mainC, () => true)).toBeGreaterThanOrEqual(minReqClearance);

    // Pairwise clearance between distinct secondary slots (vale vs astral vs spire pre-merge)
    for (const sp of valeC.spinePoints) {
      const ap = spinePointAt(sp.u, astralC);
      expect(Math.hypot(sp.x - ap.x, sp.y - ap.y, sp.z - ap.z)).toBeGreaterThanOrEqual(minReqClearance);
    }

    // Complete portalLinks: full_merge + split + bridge_portal + high_tier_leak
    const kinds = new Set((model.portalLinks || []).map((l) => l.kind));
    expect(kinds).toEqual(new Set(['full_merge', 'split', 'bridge_portal', 'high_tier_leak']));
    const mergePortal = model.portalLinks!.find((l) => l.kind === 'full_merge')!;
    expect(mergePortal.omenU).toBeDefined();
    expect(mergePortal.omenU!).toBeLessThan(mergePortal.atU);
    expect(mergePortal.eventId).toBe('w_conv__link_merge_spire');
    const splitPortal = model.portalLinks!.find((l) => l.kind === 'split')!;
    expect(splitPortal.fromConduitId).toBe('main');
    expect(splitPortal.toConduitId).toBe('spire_split');
    expect(splitPortal.atU).toBeCloseTo(spireSplitC.forkFrom!.atU, 6);
    expect(splitPortal.eventId).toBe('w_conv__split_spire');

    // Heavy 26x dynamic stretch stress test (1,800+ events): zero clipping / interpenetration!
    const heavy = makeFourWorldScenario(1800);
    expect(conduitLengthScaleForCount(heavy.graph.nodes.length)).toBeGreaterThanOrEqual(22);
    const heavyModel = buildSpacetimeSceneModel(heavy.graph, {
      mode: 'current',
      spoilers: true,
      convergence: heavy.convergence,
    });
    const hMain = heavyModel.conduits.find((c) => c.id === 'main')!;
    const hSpire = heavyModel.conduits.find((c) => c.id === 'spire')!;
    const hSpireSplit = heavyModel.conduits.find((c) => c.id === 'spire_split')!;
    const hVale = heavyModel.conduits.find((c) => c.id === 'vale')!;
    const hAstral = heavyModel.conduits.find((c) => c.id === 'astral')!;
    const p0 = hMain.spinePoints[0];
    const pEnd = hMain.spinePoints[hMain.spinePoints.length - 1];
    expect(Math.hypot(pEnd.x - p0.x, pEnd.y - p0.y, pEnd.z - p0.z)).toBeGreaterThan(250);

    expect(minDistanceToMain(hSpire, hMain, (f) => f <= 0.55)).toBeGreaterThanOrEqual(minReqClearance);
    expect(minDistanceToMain(hSpireSplit, hMain, (f) => f >= 0.45)).toBeGreaterThanOrEqual(minReqClearance);
    expect(minDistanceToMain(hVale, hMain, () => true)).toBeGreaterThanOrEqual(minReqClearance);
    expect(minDistanceToMain(hAstral, hMain, () => true)).toBeGreaterThanOrEqual(minReqClearance);
  });
});

// -------------------------------------------------------------------------------------------------
// 3. Strict Pre-Merge Isolation & Post-Merge Handoff (Model Helpers + 2D Optical Disc)

describe('M26 strict pre-merge isolation, post-merge handoff & 2D optical disc projection', () => {
  it('enforces zero pre-merge bleed in activeConduitAtU, isEventInActiveConduit, isEntityInActiveConduit, and nearestEventInActiveConduit', () => {
    const { graph, convergence } = makeFourWorldScenario(0);
    const model = buildSpacetimeSceneModel(graph, { mode: 'current', spoilers: true, convergence });

    const spireC = model.conduits.find((c) => c.id === 'spire')!;
    const spireSplitC = model.conduits.find((c) => c.id === 'spire_split')!;
    const mergeU = spireC.mergeTo!.atU;
    const splitU = spireSplitC.forkFrom!.atU;

    const evAPre1 = model.events.find((e) => e.id === 'ev_a_pre1')!;
    const evAPre2 = model.events.find((e) => e.id === 'ev_a_pre2')!;
    const evAMerged = model.events.find((e) => e.id === 'ev_a_merged')!;
    const evBPre1 = model.events.find((e) => e.id === 'w_spire__ev_pre1')!;
    const evBPre2 = model.events.find((e) => e.id === 'w_spire__ev_pre2')!;
    const evBMerged = model.events.find((e) => e.id === 'w_spire__ev_merged')!;
    const evBSplit = model.events.find((e) => e.id === 'w_spire__ev_split1')!;
    const evC1 = model.events.find((e) => e.id === 'w_vale__ev_c1')!;
    const evD1 = model.events.find((e) => e.id === 'w_astral__ev_d1')!;

    const entA1 = model.entities.find((e) => e.entityId === 'p_a1')!;
    const entAPost = model.entities.find((e) => e.entityId === 'p_a_postonly')!;
    const entB1 = model.entities.find((e) => e.entityId === 'w_spire__p_b1')!;
    const entBPre = model.entities.find((e) => e.entityId === 'w_spire__p_b_preonly')!;
    const entBPost = model.entities.find((e) => e.entityId === 'w_spire__p_b_postonly')!;
    const entC1 = model.entities.find((e) => e.entityId === 'w_vale__p_c1')!;
    const entD1 = model.entities.find((e) => e.entityId === 'w_astral__p_d1')!;

    // Verify event conduit assignments across mergeU & splitU
    expect(evBPre1.conduitId).toBe('spire');
    expect(evBPre2.conduitId).toBe('spire');
    expect(evBMerged.conduitId).toBe('main');
    expect(evBSplit.conduitId).toBe('spire_split');
    expect(evC1.conduitId).toBe('vale');
    expect(evD1.conduitId).toBe('astral');

    // A) Pre-merge (uPre < mergeU): test both early u and near-barrier (mergeU - 0.004)
    for (const uPre of [evBPre1.u, Math.max(evBPre2.u, mergeU - 0.004)]) {
      expect(uPre).toBeLessThan(mergeU);

      // Focused on World B ('spire'): 0 World A / C / D pre-merge bleed
      expect(activeConduitAtU(model, uPre, 'spire')?.id).toBe('spire');
      expect(isEventInActiveConduit(evBPre1, model, uPre, 'spire')).toBe(true);
      expect(isEventInActiveConduit(evBPre2, model, uPre, 'spire')).toBe(true);
      expect(isEventInActiveConduit(evAPre1, model, uPre, 'spire')).toBe(false);
      expect(isEventInActiveConduit(evAPre2, model, uPre, 'spire')).toBe(false);
      expect(isEventInActiveConduit(evC1, model, uPre, 'spire')).toBe(false);
      expect(isEventInActiveConduit(evD1, model, uPre, 'spire')).toBe(false);

      expect(isEntityInActiveConduit(entB1, model, uPre, 'spire')).toBe(true);
      expect(isEntityInActiveConduit(entBPre, model, uPre, 'spire')).toBe(true);
      expect(isEntityInActiveConduit(entA1, model, uPre, 'spire')).toBe(false);
      expect(isEntityInActiveConduit(entAPost, model, uPre, 'spire')).toBe(false);
      expect(isEntityInActiveConduit(entC1, model, uPre, 'spire')).toBe(false);
      expect(isEntityInActiveConduit(entD1, model, uPre, 'spire')).toBe(false);

      const nearB = nearestEventInActiveConduit(model, uPre, 'spire');
      expect(nearB).not.toBeNull();
      expect(nearB!.worldKey === 'spire' || nearB!.isCrossWorld).toBe(true);
      expect(nearB!.worldKey).not.toBe('main');

      // Focused on World A ('main'): 0 World B / C / D pre-merge bleed
      expect(activeConduitAtU(model, uPre, 'main')?.id).toBe('main');
      expect(isEventInActiveConduit(evAPre1, model, uPre, 'main')).toBe(true);
      expect(isEventInActiveConduit(evAPre2, model, uPre, 'main')).toBe(true);
      expect(isEventInActiveConduit(evBPre1, model, uPre, 'main')).toBe(false);
      expect(isEventInActiveConduit(evBPre2, model, uPre, 'main')).toBe(false);
      expect(isEventInActiveConduit(evC1, model, uPre, 'main')).toBe(false);
      expect(isEventInActiveConduit(evD1, model, uPre, 'main')).toBe(false);

      expect(isEntityInActiveConduit(entA1, model, uPre, 'main')).toBe(true);
      expect(isEntityInActiveConduit(entB1, model, uPre, 'main')).toBe(false);
      expect(isEntityInActiveConduit(entBPre, model, uPre, 'main')).toBe(false);
      expect(isEntityInActiveConduit(entBPost, model, uPre, 'main')).toBe(false);
      expect(isEntityInActiveConduit(entC1, model, uPre, 'main')).toBe(false);
      expect(isEntityInActiveConduit(entD1, model, uPre, 'main')).toBe(false);

      const nearA = nearestEventInActiveConduit(model, uPre, 'main');
      expect(nearA).not.toBeNull();
      expect(nearA!.conduitId).toBe('main');
      expect(nearA!.worldKey).not.toBe('spire');
    }

    // B) Post-merge (mergeU <= uMerged <= splitU): 'spire' auto-hands off to 'main', both worlds share screen
    const uMerged = evAMerged.u;
    expect(uMerged).toBeGreaterThanOrEqual(mergeU);
    expect(uMerged).toBeLessThanOrEqual(splitU);

    expect(activeConduitAtU(model, uMerged, 'spire')?.id).toBe('main');
    expect(activeConduitAtU(model, uMerged, 'main')?.id).toBe('main');
    expect(isEventInActiveConduit(evAMerged, model, uMerged, 'spire')).toBe(true);
    expect(isEventInActiveConduit(evBMerged, model, uMerged, 'spire')).toBe(true);
    expect(isEventInActiveConduit(evBMerged, model, uMerged, 'main')).toBe(true);
    expect(isEntityInActiveConduit(entA1, model, uMerged, 'spire')).toBe(true);
    expect(isEntityInActiveConduit(entB1, model, uMerged, 'spire')).toBe(true);
    expect(isEntityInActiveConduit(entB1, model, uMerged, 'main')).toBe(true);
    // Parallel Worlds C & D remain isolated on their own conduits
    expect(isEventInActiveConduit(evC1, model, uMerged, 'main')).toBe(false);
    expect(isEntityInActiveConduit(entC1, model, uMerged, 'main')).toBe(false);
    expect(isEntityInActiveConduit(entD1, model, uMerged, 'main')).toBe(false);

    // C) Post-split (uPostSplit > splitU): 'spire' enters 'spire_split', separated from 'main'
    const uPostSplit = evBSplit.u;
    expect(uPostSplit).toBeGreaterThan(splitU);
    expect(activeConduitAtU(model, uPostSplit, 'spire')?.id).toBe('spire_split');
    expect(activeConduitAtU(model, uPostSplit, 'main')?.id).toBe('main');
    expect(isEventInActiveConduit(evBSplit, model, uPostSplit, 'spire')).toBe(true);
    expect(isEventInActiveConduit(evBSplit, model, uPostSplit, 'main')).toBe(false);
  });

  it('strictly isolates 2D computeDiscProjection pre-merge even under wide soft-focus windows, then merges post-merge', () => {
    const { graph, convergence } = makeFourWorldScenario(0);
    const model = buildSpacetimeSceneModel(graph, { mode: 'current', spoilers: true, convergence });

    const spireC = model.conduits.find((c) => c.id === 'spire')!;
    const mergeU = spireC.mergeTo!.atU;
    const evBPre1 = model.events.find((e) => e.id === 'w_spire__ev_pre1')!;
    const evAPre1 = model.events.find((e) => e.id === 'ev_a_pre1')!;
    const evAMerged = model.events.find((e) => e.id === 'ev_a_merged')!;

    // 1. Pre-merge focused on World B ('spire') with HUGE soft-focus window (0.45) and alien selectedEntityId
    const discSpirePre = computeDiscProjection(
      model,
      {
        sliceU: evBPre1.u,
        windowHalfSpan: 0.45,
        selectedEntityId: 'p_a1', // even forcing selection of a World A entity MUST NOT bleed!
        focusedConduitId: 'spire',
        canvasTheme: 'deep',
      },
      320,
      320,
    );
    expect(evBPre1.u).toBeLessThan(mergeU);
    expect(discSpirePre.visibleEvents.some((v) => v.ev.id === 'w_spire__ev_pre1')).toBe(true);
    expect(
      discSpirePre.visibleEvents.filter((v) => !v.ev.isCrossWorld && v.ev.worldKey !== 'spire'),
    ).toEqual([]);
    expect(discSpirePre.activeEntities.some((a) => a.ent.entityId === 'w_spire__p_b1')).toBe(true);
    expect(discSpirePre.activeEntities.filter((a) => a.ent.worldKey !== 'spire')).toEqual([]);

    // 2. Pre-merge focused on World A ('main') with HUGE soft-focus window (0.45) and alien selectedEntityId
    const discMainPre = computeDiscProjection(
      model,
      {
        sliceU: evAPre1.u,
        windowHalfSpan: 0.45,
        selectedEntityId: 'w_spire__p_b1', // MUST NOT bleed!
        focusedConduitId: 'main',
        canvasTheme: 'deep',
      },
      320,
      320,
    );
    expect(discMainPre.visibleEvents.some((v) => v.ev.id === 'ev_a_pre1')).toBe(true);
    // Neither pre-merge NOR post-merge World B events (nor C/D) may bleed backward into pre-merge 'main'!
    expect(
      discMainPre.visibleEvents.filter((v) => !v.ev.isCrossWorld && v.ev.worldKey !== 'main'),
    ).toEqual([]);
    expect(discMainPre.activeEntities.some((a) => a.ent.entityId === 'p_a1')).toBe(true);
    expect(discMainPre.activeEntities.filter((a) => a.ent.worldKey !== 'main')).toEqual([]);

    // 3. Post-merge focused on 'main' (and 'spire' auto-mapped to 'main'): both World A and World B appear together!
    const discMerged = computeDiscProjection(
      model,
      {
        sliceU: evAMerged.u,
        windowHalfSpan: 0.12,
        selectedEntityId: null,
        focusedConduitId: 'spire',
        canvasTheme: 'daylight',
      },
      320,
      320,
    );
    expect(discMerged.visibleEvents.some((v) => v.ev.id === 'ev_a_merged')).toBe(true);
    expect(discMerged.visibleEvents.some((v) => v.ev.id === 'w_spire__ev_merged')).toBe(true);
    expect(discMerged.activeEntities.some((a) => a.ent.entityId === 'p_a1')).toBe(true);
    expect(discMerged.activeEntities.some((a) => a.ent.entityId === 'w_spire__p_b1')).toBe(true);
    // Parallel worlds C & D still do not bleed into merged 'main'
    expect(discMerged.activeEntities.some((a) => a.ent.worldKey === 'vale' || a.ent.worldKey === 'astral')).toBe(false);
  });
});

// -------------------------------------------------------------------------------------------------
// 4. mountSpacetimePanel Multi-World UI & stepMilestone Isolation

describe('M26 mountSpacetimePanel world bar, auto-conduit switch & stepMilestone isolation', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setLang('zh');
  });

  function makeMock3DApi() {
    let capturedCallbacks: Spacetime3DCallbacks | null = null;
    const api: Spacetime3DMountApi = {
      isWebGLSupported: () => true,
      mountSpacetime3D: (_el: HTMLElement, m: SpacetimeSceneModel, _st: Spacetime3DState, cb: Spacetime3DCallbacks): Spacetime3DController => {
        capturedCallbacks = cb;
        return {
          updateModel: () => {},
          updateState: () => {},
          toggleAxialView: () => false,
          resetCamera: () => {},
          focusSliceU: () => {},
          resize: () => {},
          renderNow: () => {},
          getStats: () => ({
            drawCalls: 8,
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
    return {
      loadSpacetime3D: async () => api,
      getCallbacks: () => capturedCallbacks,
    };
  }

  it('does not render .st3d-world-bar for single-world models', async () => {
    installMiniDom();
    const hostEl = new FakeEl('div') as unknown as HTMLElement;
    const singleModel = buildSpacetimeSceneModel(makeSingleWorldGraph(), { mode: 'current', spoilers: true });
    const mock3d = makeMock3DApi();

    const ctrl = mountSpacetimePanel(hostEl, {
      model: singleModel,
      loadSpacetime3D: mock3d.loadSpacetime3D,
      onFallbackTo2D: () => {},
    });
    await Promise.resolve();
    await Promise.resolve();

    expect(hostEl.querySelector('.st3d-world-bar')).toBeNull();
    expect(ctrl.getState().worldFilter).toBeUndefined();
    ctrl.destroy();
  });

  it('renders world switch pills + status badge, auto-switches conduit on cross-conduit event click, and isolates stepMilestone pre-merge', async () => {
    installMiniDom();
    const hostEl = new FakeEl('div') as unknown as HTMLElement;
    const { graph, convergence } = makeFourWorldScenario(0);
    const model = buildSpacetimeSceneModel(graph, { mode: 'current', spoilers: true, convergence });
    const mock3d = makeMock3DApi();
    const worldFilterChanges: string[] = [];

    const ctrl = mountSpacetimePanel(hostEl, {
      model,
      loadSpacetime3D: mock3d.loadSpacetime3D,
      onFallbackTo2D: () => {},
      onWorldFilterChange: (wf) => worldFilterChanges.push(wf),
    });
    await Promise.resolve();
    await Promise.resolve();

    // 1. World bar renders pills for all + 4 base world conduits (excluding spire_split) + cross, plus status badge
    const worldBar = hostEl.querySelector('.st3d-world-bar');
    expect(worldBar).not.toBeNull();
    const pillKeys = [...hostEl.querySelectorAll<HTMLElement>('.st3d-world-pill')].map((b) => b.dataset.st3dWorld);
    expect(pillKeys).toEqual(['all', 'main', 'spire', 'vale', 'astral', 'cross']);

    const badge = hostEl.querySelector<HTMLElement>('[data-st3d-iso-badge]')!;
    expect(badge).not.toBeNull();
    // Initial nowTick is Day 12 14:00 (post-merge on 'main') -> merged badge
    expect(badge.classList.contains('is-merged')).toBe(true);
    expect(badge.textContent).toBe(t('st3d_worldMergedHint'));

    // 2. Clicking 'spire' pill while past mergeU automatically jumps into spire's pre-merge conduit + isolated badge
    const spireConduit = model.conduits.find((c) => c.id === 'spire')!;
    const mergeU = spireConduit.mergeTo!.atU;
    hostEl.querySelector<HTMLElement>('[data-st3d-world="spire"]')!.click();
    expect(ctrl.getState().focusedConduitId).toBe('spire');
    expect(ctrl.getState().sliceU).toBeLessThan(mergeU);
    expect(badge.classList.contains('is-isolated')).toBe(true);
    expect(badge.textContent).toBe(t('st3d_worldIsolatedHint'));

    // 3. Clicking an event on another conduit via 3D onSelectEvent automatically switches focusedConduitId!
    const cb = mock3d.getCallbacks();
    expect(cb).not.toBeNull();
    const valeEv1 = model.events.find((e) => e.id === 'w_vale__ev_c1')!;
    cb!.onSelectEvent(valeEv1.id, valeEv1.u, valeEv1.tick);
    expect(ctrl.getState().focusedConduitId).toBe('vale');
    expect(ctrl.getState().worldFilter).toBe('vale');
    expect(ctrl.getState().selectedEventId).toBe(valeEv1.id);

    // focusEvent on a World A pre-merge event also switches cleanly back to 'main'
    ctrl.focusEvent('ev_a_pre1');
    expect(ctrl.getState().focusedConduitId).toBe('main');
    expect(ctrl.getState().selectedEventId).toBe('ev_a_pre1');

    // 4. stepMilestone in World A ('main') pre-merge strictly steps within 'main' (NEVER visits World B pre-merge or C/D!)
    const mainVisited: string[] = [ctrl.getState().selectedEventId!];
    for (let i = 0; i < 6; i++) {
      ctrl.stepMilestone(1);
      mainVisited.push(ctrl.getState().selectedEventId!);
    }
    expect(mainVisited).toContain('ev_a_pre1');
    expect(mainVisited).toContain('ev_a_pre2');
    expect(mainVisited).not.toContain('w_spire__ev_pre1');
    expect(mainVisited).not.toContain('w_spire__ev_pre2');
    expect(mainVisited).not.toContain('w_vale__ev_c1');
    expect(mainVisited).not.toContain('w_astral__ev_d1');

    // 5. stepMilestone in World B ('spire') pre-merge strictly steps through World B pre-merge events (0 World A pre-merge!)
    ctrl.focusEvent('w_spire__ev_pre1');
    expect(ctrl.getState().focusedConduitId).toBe('spire');
    const spirePreVisited: string[] = [ctrl.getState().selectedEventId!];
    for (let i = 0; i < 5; i++) {
      ctrl.stepMilestone(1);
      spirePreVisited.push(ctrl.getState().selectedEventId!);
    }
    expect(spirePreVisited[0]).toBe('w_spire__ev_pre1');
    expect(spirePreVisited[1]).toBe('w_spire__ev_pre2');
    expect(spirePreVisited).not.toContain('ev_a_pre1');
    expect(spirePreVisited).not.toContain('ev_a_pre2');
    expect(spirePreVisited).not.toContain('w_vale__ev_c1');
    expect(spirePreVisited).not.toContain('w_astral__ev_d1');
    // Stepping past mergeU enters merged trunk naturally
    expect(spirePreVisited.some((id) => id === 'w_conv__link_merge_spire' || id === 'ev_a_merged' || id === 'w_spire__ev_merged')).toBe(true);

    // 6. stepMilestone in parallel World C ('vale') strictly steps within World C (+ its bridge portal), 0 other worlds!
    ctrl.focusEvent('w_vale__ev_c1');
    expect(ctrl.getState().focusedConduitId).toBe('vale');
    const valeVisited: string[] = [ctrl.getState().selectedEventId!];
    for (let i = 0; i < 4; i++) {
      ctrl.stepMilestone(1);
      valeVisited.push(ctrl.getState().selectedEventId!);
    }
    expect(valeVisited).toContain('w_vale__ev_c1');
    expect(valeVisited).toContain('w_vale__ev_c2');
    expect(valeVisited).not.toContain('ev_a_pre1');
    expect(valeVisited).not.toContain('w_spire__ev_pre1');
    expect(valeVisited).not.toContain('w_astral__ev_d1');

    // 7. Cross-world pill updates badge to .is-cross
    hostEl.querySelector<HTMLElement>('[data-st3d-world="cross"]')!.click();
    expect(ctrl.getState().worldFilter).toBe('cross');
    expect(badge.classList.contains('is-cross')).toBe(true);
    expect(worldFilterChanges).toContain('cross');

    ctrl.destroy();
  });

  it('strictly blocks post-merge and unrelated foreign-world cross events on 2D disc before mergeU even with wide window', () => {
    const { graph, convergence } = makeFourWorldScenario();
    const model = buildSpacetimeSceneModel(graph, { mode: 'pack', spoilers: true, convergence });
    const spireConduit = model.conduits.find((c) => c.id === 'spire')!;
    const mergeU = spireConduit.mergeTo!.atU;
    const preEv = model.events.find((e) => e.id === 'w_spire__ev_pre1')!;
    expect(preEv.u).toBeLessThan(mergeU);

    const disc = computeDiscProjection(
      model,
      {
        sliceU: preEv.u,
        windowHalfSpan: 0.22,
        selectedEntityId: null,
        focusedConduitId: 'spire',
        worldFilter: 'spire',
        canvasTheme: 'deep',
      },
      420,
      420,
    );

    const evIds = disc.visibleEvents.map((v) => v.ev.id);
    expect(evIds).toContain('w_spire__ev_pre1');
    // Must NEVER bleed events at/after mergeU or unrelated foreign-world cross events
    for (const v of disc.visibleEvents) {
      expect(v.ev.u).toBeLessThan(mergeU);
      expect(v.ev.id).not.toContain('bridge');
      expect(v.ev.id).not.toContain('leak');
      expect(v.ev.id).not.toBe('w_conv__link_merge_spire');
    }
    for (const a of disc.activeEntities) {
      expect(a.stage.u).toBeLessThan(mergeU);
      expect(a.ent.worldKey).toBe('spire');
    }
  });
});
