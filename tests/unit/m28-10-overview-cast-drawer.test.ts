import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CanonEngine,
  WorldIndex,
  baseKey,
  type CampaignData,
  type CanonPack,
  type LivingWorldState,
  type TurnMindPlanNote,
} from '../../src/core';
import { replay } from '../../src/core/runtime/replay';
import { basisHashForAnchor } from '../../src/core/runtime/living-world';
import { demoRaw, load, ordinary } from './helpers';
import {
  mountOverview,
  renderCharacterPeekHtml,
} from '../../src/hosts/sillytavern/overview';
import {
  OFFSCREEN_INITIAL_LIMIT,
  buildCharacterPeekData,
  buildOffscreenCast,
  resolveCurrentLocation,
  resolvePresentCast,
} from '../../src/hosts/sillytavern/overview-cast';

// ---------------------------------------------------------------------------
// Minimal DOM harness for mountOverview interaction tests (Node Vitest env)
// ---------------------------------------------------------------------------

class MiniClassList {
  private set = new Set<string>();
  add(...tokens: string[]) { for (const t of tokens) if (t) this.set.add(t); }
  remove(...tokens: string[]) { for (const t of tokens) this.set.delete(t); }
  contains(token: string) { return this.set.has(token); }
  toString() { return [...this.set].join(' '); }
  setFromString(raw: string) {
    this.set.clear();
    for (const t of raw.split(/\s+/).filter(Boolean)) this.set.add(t);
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
  disabled = false;
  hidden = false;
  open = false;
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
  onkeydown: ((ev: any) => void) | null = null;
  private _text = '';
  private _rawHtml = '';
  private _parts: Array<string | MiniEl> = [];

  constructor(tag: string) { this.tagName = tag.toUpperCase(); }
  get className() { return this.classList.toString(); }
  set className(v: string) { this.classList.setFromString(String(v ?? '')); }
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
    else if (k.startsWith('data-')) this.dataset[camelDataKey(k.slice(5))] = s;
  }
  getAttribute(name: string): string | null {
    const k = name.toLowerCase();
    if (k === 'id') return this.id || null;
    if (k === 'class') return this.className || null;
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
    if (k === 'hidden') this.hidden = false;
    if (k === 'open') this.open = false;
    if (k.startsWith('data-')) delete this.dataset[camelDataKey(k.slice(5))];
  }
  getBoundingClientRect() { return { top: 0, left: 0, right: 300, bottom: 200, width: 300, height: 200 }; }
  hasPointerCapture() { return false; }
  setPointerCapture() {}
  releasePointerCapture() {}
  focus() {}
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
  replaceChildren(...nodes: MiniEl[]) {
    for (const c of this.children) c.parentElement = null;
    this.children = [];
    this._parts = [];
    this._text = '';
    this._rawHtml = '';
    this.append(...nodes);
  }
  remove() {
    if (this.parentElement) {
      const idx = this.parentElement.children.indexOf(this);
      if (idx >= 0) this.parentElement.children.splice(idx, 1);
      this.parentElement = null;
    }
    this.isConnected = false;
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
      key: typeof evOrName === 'string' ? undefined : evOrName.key,
      target,
      defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { stopped = true; },
    };
    let cur: MiniEl | null = target;
    while (cur && !stopped) {
      if (evName === 'click') cur.onclick?.(ev);
      if (evName === 'change') cur.onchange?.(ev);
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
    return selector.split(',').map((s) => s.trim()).filter(Boolean).some((part) => matchCompound(this, part));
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
  querySelector<T = MiniEl>(selector: string): T | null { return this.querySelectorAll<T>(selector)[0] ?? null; }
}

function matchSimple(el: MiniEl, token: string): boolean {
  let rest = token.trim().replace(/^:scope/, '');
  if (!rest) return false;
  const tagMatch = rest.match(/^([a-zA-Z][a-zA-Z0-9-]*)/);
  if (tagMatch) {
    if (el.tagName !== tagMatch[1].toUpperCase()) return false;
    rest = rest.slice(tagMatch[0].length);
  }
  while (rest.length) {
    if (rest.startsWith('#')) {
      const m = rest.match(/^#([a-zA-Z0-9_-]+)/);
      if (!m || el.id !== m[1]) return false;
      rest = rest.slice(m[0].length);
    } else if (rest.startsWith('.')) {
      const m = rest.match(/^\.([a-zA-Z0-9_-]+)/);
      if (!m || !el.classList.contains(m[1])) return false;
      rest = rest.slice(m[0].length);
    } else if (rest.startsWith('[')) {
      const m = rest.match(/^\[([a-zA-Z0-9_-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]+)))?\]/);
      if (!m) return false;
      const attrVal = el.getAttribute(m[1]);
      if (attrVal === null) return false;
      const want = m[2] ?? m[3] ?? m[4];
      if (want !== undefined && attrVal !== want) return false;
      rest = rest.slice(m[0].length);
    } else return false;
  }
  return true;
}

function matchCompound(el: MiniEl, sel: string): boolean {
  const segs = sel.trim().replace(/\s*>\s*/g, ' ').split(/\s+/).filter(Boolean);
  if (segs.length === 1) return matchSimple(el, segs[0]);
  return matchDescendant(el, segs.join(' '), null);
}

function matchDescendant(el: MiniEl, sel: string, root: MiniEl | null): boolean {
  const segs = sel.trim().replace(/\s*>\s*/g, ' ').split(/\s+/).filter((s) => s && s !== ':scope');
  if (!segs.length) return false;
  if (!matchSimple(el, segs[segs.length - 1])) return false;
  if (segs.length === 1) return true;
  let idx = segs.length - 2;
  let cur = el.parentElement;
  while (cur && cur !== root && idx >= 0) {
    if (matchSimple(cur, segs[idx])) idx--;
    cur = cur.parentElement;
  }
  return idx < 0;
}

function parseHtmlInto(root: MiniEl, html: string) {
  const stack: MiniEl[] = [root];
  const tokenRe = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)([^>]*?)(\/?)>|([^<]+)/g;
  for (const m of html.matchAll(tokenRe)) {
    const parent = stack[stack.length - 1];
    if (m[5] !== undefined) {
      const txt = unescHtml(m[5]);
      if (txt) parent.appendText(txt);
      continue;
    }
    const isClose = m[1] === '/';
    const tag = m[2].toLowerCase();
    const rawAttrs = m[3] || '';
    const selfClose = m[4] === '/' || VOID_TAGS.has(tag);
    if (isClose) {
      for (let i = stack.length - 1; i >= 1; i--) {
        if (stack[i].tagName === tag.toUpperCase()) { stack.length = i; break; }
      }
      continue;
    }
    const el = new MiniEl(tag);
    for (const a of rawAttrs.matchAll(/([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
      const k = a[1];
      const v = a[2] ?? a[3] ?? a[4] ?? '';
      el.setAttribute(k, unescHtml(v));
    }
    parent.appendChild(el);
    if (!selfClose) stack.push(el);
  }
}

const cleanups: Array<() => void> = [];

function installMiniDom() {
  const body = new MiniEl('body');
  const docEl = new MiniEl('html');
  docEl.clientWidth = 1440;
  const store = new Map<string, string>();
  const rafQueue: Array<() => void> = [];
  const doc: any = {
    body,
    documentElement: docEl,
    hidden: false,
    createElement: (tag: string) => new MiniEl(tag),
    getElementById: (id: string) => body.querySelector(`#${id}`),
    querySelector: (sel: string) => body.querySelector(sel),
    querySelectorAll: (sel: string) => body.querySelectorAll(sel),
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  const win: any = {
    innerWidth: 1440,
    innerHeight: 900,
    document: doc,
    addEventListener: () => {},
    removeEventListener: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, String(v)); },
      removeItem: (k: string) => { store.delete(k); },
    },
  };
  const prev = {
    window: (globalThis as any).window,
    document: (globalThis as any).document,
    localStorage: (globalThis as any).localStorage,
    innerWidth: (globalThis as any).innerWidth,
    innerHeight: (globalThis as any).innerHeight,
    ResizeObserver: (globalThis as any).ResizeObserver,
    MutationObserver: (globalThis as any).MutationObserver,
    requestAnimationFrame: (globalThis as any).requestAnimationFrame,
    cancelAnimationFrame: (globalThis as any).cancelAnimationFrame,
    getComputedStyle: (globalThis as any).getComputedStyle,
  };
  Object.assign(globalThis, {
    window: win,
    document: doc,
    localStorage: win.localStorage,
    innerWidth: 1440,
    innerHeight: 900,
    ResizeObserver: class { observe() {} disconnect() {} },
    MutationObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame: (fn: () => void) => { rafQueue.push(fn); return rafQueue.length; },
    cancelAnimationFrame: () => {},
    getComputedStyle: () => ({ getPropertyValue: () => '0px' }),
  });
  cleanups.push(() => Object.assign(globalThis, prev));
  return {
    body,
    flushRaf: () => { while (rafQueue.length) rafQueue.shift()!(); },
  };
}

afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
});

// ---------------------------------------------------------------------------
// Generic synthetic fixture (zero real-work hardcoding)
// ---------------------------------------------------------------------------

function buildPack(extraPeopleCount = 0) {
  const base = demoRaw();
  const srcId = base.sources[0].id;
  const entities: CanonPack['entities'] = [
    ...base.entities,
    { id: 'ent_player', kind: 'person', name: '林夏', aliases: [], static_description: '旅人', source_refs: [srcId] },
    { id: 'ent_lu', kind: 'person', name: '陆沉', aliases: [], static_description: '钟楼书店店主', source_refs: [srcId] },
    { id: 'ent_su', kind: 'person', name: '苏青', aliases: [], static_description: '港口事务所调查员', source_refs: [srcId] },
    { id: 'ent_zhou', kind: 'person', name: '周屿', aliases: [], static_description: '灯塔技师', source_refs: [srcId] },
    { id: 'ent_secret_future', kind: 'person', name: '未登场密使', aliases: [], static_description: '尚未露面的未来人物', source_refs: [srcId] },
    { id: 'pl_port', kind: 'place', name: '港城', aliases: [], static_description: '海港城市', source_refs: [srcId] },
    { id: 'pl_oldtown', kind: 'place', name: '旧城区', aliases: [], static_description: '石板旧街', source_refs: [srcId] },
    { id: 'pl_shop', kind: 'place', name: '钟楼书店', aliases: [], static_description: '临街书店', source_refs: [srcId] },
    { id: 'pl_office', kind: 'place', name: '港口事务所', aliases: [], static_description: '登记与调查处', source_refs: [srcId] },
    { id: 'pl_dock', kind: 'place', name: '西码头', aliases: [], static_description: '货运码头', source_refs: [srcId] },
  ];
  for (let i = 0; i < extraPeopleCount; i++) {
    entities.push({
      id: `ent_extra_${i}`,
      kind: 'person',
      name: `市民${String(i + 1).padStart(2, '0')}`,
      aliases: [],
      static_description: '港城居民',
      source_refs: [srcId],
    });
  }
  const raw: CanonPack = {
    ...base,
    pack_id: 'pack-m28-10',
    entities,
    predicates: [
      ...base.predicates,
      { id: 'outfit', description: 'Character outfit', value_type: 'string' },
    ],
  };
  return load(ordinary(raw));
}

function buildScenario(opts?: {
  spoilers?: boolean;
  latestPlaces?: string[];
  latestFlashback?: boolean;
  extraOffscreen?: number;
  mindPlans?: Record<string, TurnMindPlanNote>;
  withNoThoughtsTarget?: boolean;
}) {
  const pack = buildPack(opts?.extraOffscreen ?? 0);
  const entries = [
    { index: 0, name: 'GM', messageId: 'm0', variantId: 'v0', contentHash: 'h0', role: 'gm' as const, text: '在港口事务所与苏青交换档案。' },
    { index: 1, name: '林夏', messageId: 'm1', variantId: 'v0', contentHash: 'h1', role: 'user' as const, text: '前往钟楼书店见陆沉。' },
    { index: 2, name: 'GM', messageId: 'm2', variantId: 'v0', contentHash: 'h2', role: 'gm' as const, text: '旧城区钟楼书店内，陆沉正在擦拭银怀表。' },
  ];
  const m0Key = baseKey(entries[0]);
  const m1Key = baseKey(entries[1]);
  const m2Key = baseKey(entries[2]);

  const extraActors = Array.from({ length: opts?.extraOffscreen ?? 0 }, (_, i) => `ent_extra_${i}`);

  const baseInterp = {
    intents: [],
    stateClaims: [],
    playerActions: [],
    dependsOn: [],
    sceneEntities: [],
    offscreenBasis: [],
    warnings: [],
    flashback: false,
  };

  const interpretations: CampaignData['interpretations'] = {
    [m0Key]: {
      ...baseInterp,
      messageId: 'm0',
      variantId: 'v0',
      contentHash: 'h0',
      role: 'gm',
      sceneStart: { lo: 600, hi: 600, precision: 'minute' },
      sceneEnd: { lo: 620, hi: 620, precision: 'minute' },
      present: ['ent_player', 'ent_su', 'ent_zhou', ...extraActors],
      places: ['pl_office', 'pl_port'],
      records: [
        {
          recordId: 'rec_m0',
          kind: 'narrative',
          storyTime: { lo: 610, hi: 620, precision: 'minute' },
          sourceRefs: [],
          factsSetOrUnset: [],
          eventOccurrenceIds: ['occ_m0'],
          visibility: { mode: 'public', knower_ids: [] },
          summary: '在港口事务所交接港口航运清单',
          evidenceKind: 'direct',
        },
        // Private + future record that MUST NEVER leak under !spoilers
        {
          recordId: 'rec_future_secret',
          kind: 'narrative',
          storyTime: { lo: 1200, hi: 1200, precision: 'minute' },
          sourceRefs: [],
          factsSetOrUnset: [],
          eventOccurrenceIds: ['occ_future_secret'],
          visibility: { mode: 'private', knower_ids: ['ent_secret_future'] },
          summary: '密使秘密抵港',
          evidenceKind: 'direct',
        },
      ],
      occurrences: [
        {
          id: 'occ_m0',
          recordId: 'rec_m0',
          title: '在港口事务所核对航运账册',
          account: '苏青与林夏核对了港口航运记录，周屿顺路送来灯塔维护单。',
          origin: 'gm',
          time: { lo: 615, hi: 620, precision: 'minute' },
          actors: ['ent_player', 'ent_su', 'ent_zhou', ...extraActors],
          affected: [],
          places: ['pl_office'],
          visibility: { mode: 'public', knower_ids: [] },
        },
        {
          id: 'occ_future_secret',
          recordId: 'rec_future_secret',
          title: '未公开密使抵达西码头',
          account: '未来秘密情节',
          origin: 'gm',
          time: { lo: 1200, hi: 1200, precision: 'minute' },
          actors: ['ent_secret_future'],
          affected: [],
          places: ['pl_dock'],
          visibility: { mode: 'private', knower_ids: ['ent_secret_future'] },
        },
      ],
    } as any,
    [m1Key]: {
      ...baseInterp,
      messageId: 'm1',
      variantId: 'v0',
      contentHash: 'h1',
      role: 'user',
      sceneEnd: null,
      records: [],
      occurrences: [],
    } as any,
    [m2Key]: {
      ...baseInterp,
      messageId: 'm2',
      variantId: 'v0',
      contentHash: 'h2',
      role: 'gm',
      flashback: Boolean(opts?.latestFlashback),
      sceneStart: { lo: 640, hi: 640, precision: 'minute' },
      sceneEnd: { lo: 660, hi: 660, precision: 'minute' },
      present: ['ent_player', 'ent_lu'],
      places: opts?.latestPlaces ?? ['pl_shop', 'pl_oldtown', 'pl_port'],
      records: [
        {
          recordId: 'rec_m2',
          kind: 'narrative',
          storyTime: { lo: 650, hi: 660, precision: 'minute' },
          sourceRefs: [],
          factsSetOrUnset: [],
          eventOccurrenceIds: ['occ_m2'],
          visibility: { mode: 'public', knower_ids: [] },
          summary: '在钟楼书店与陆沉会面',
          evidenceKind: 'direct',
        },
      ],
      occurrences: [
        {
          id: 'occ_m2',
          recordId: 'rec_m2',
          title: '在钟楼书店翻阅旧航海志',
          account: '陆沉泡了红茶并递来一张折页地图。',
          origin: 'gm',
          time: { lo: 655, hi: 660, precision: 'minute' },
          actors: ['ent_player', 'ent_lu'],
          affected: [],
          places: ['pl_shop'],
          visibility: { mode: 'public', knower_ids: [] },
        },
      ],
    } as any,
  };

  const livingWorld: LivingWorldState = {
    prefs: { mode: 'auto' } as any,
    batches: [
      {
        id: 'lwb-1',
        at: 1000,
        kind: 'evolve',
        tick: 660,
        anchor: { messageId: 'm2', variantId: 'v0', contentHash: 'h2' },
        basisStateHash: 'basis-1',
        ops: [
          {
            kind: 'upsert_agenda',
            agenda: {
              entityId: 'ent_lu',
              clusterKey: 'ent_lu',
              active: true,
              goal: '追查旧钟楼底层的失踪清单',
              progress: '已拼合两页残卷',
              nextMove: '趁今晚闭店后去地下室核对编号',
              privatePlan: '暂不把地下室暗格的事全盘托出，先试探你对港城旧案的态度。',
              publicSummary: '白天照常看店，顺带整理一批刚收购的旧海图。',
              expectedBeat: '',
              source: 'evolve',
              locationId: 'pl_shop',
              lastTick: 660,
            },
          },
          {
            kind: 'upsert_agenda',
            agenda: {
              entityId: 'ent_su',
              clusterKey: 'ent_su',
              active: true,
              goal: '核查西码头走私货单',
              progress: '调取了近三个月关税底簿',
              nextMove: '明日上午约谈仓储主管',
              privatePlan: '怀疑事务所内部有人提前走漏了风声。',
              publicSummary: '正在港口事务所加班核对近月的货运台账。',
              expectedBeat: '',
              source: 'evolve',
              locationId: 'pl_office',
              lastTick: 650,
            },
          },
          {
            kind: 'upsert_agenda',
            agenda: {
              entityId: 'ent_secret_future',
              clusterKey: 'ent_secret_future',
              active: true,
              goal: '秘密接触码头商会',
              progress: '尚未登陆',
              nextMove: '夜里停靠外港',
              privatePlan: '绝密潜入方案',
              publicSummary: '',
              expectedBeat: '',
              source: 'evolve',
              locationId: 'pl_dock',
              lastTick: 655,
              fogVeiled: true,
              discoveredByPlayer: false,
            },
          },
        ],
      },
    ],
  };

  const bootstrapRecords: any[] = [
    {
      recordId: 'boot_rels',
      kind: 'bootstrap',
      storyTime: { lo: 500, hi: 500, precision: 'minute' },
      sourceRefs: [],
      factsSetOrUnset: [],
      eventOccurrenceIds: [],
      visibility: { mode: 'public', knower_ids: [] },
      summary: 'Initial player relations',
      evidenceKind: 'direct',
      relations: [
        {
          people: ['ent_lu', 'ent_player'],
          bond: '默契搭档',
          together: '在旧城区共事半年，互信甚深',
          views: [
            { who: 'ent_lu', address: [{ term: '林顾问', use: 'usually' }, { term: '夏', use: 'sometimes', when: '私下交谈时' }], sees: '认为你直觉敏锐但有时过于冒险，愿意暗中照应。' },
            { who: 'ent_player', sees: '可靠的旧书店情报源。' },
          ],
        },
        {
          people: ['ent_su', 'ent_player'],
          bond: '合作联络人',
          views: [
            { who: 'ent_su', address: [{ term: '林先生', use: 'always' }], sees: '公事公办，但欣赏你的守信。' },
          ],
        },
      ],
    },
  ];

  const r = replay({
    pack,
    branchId: 'main',
    bootstrap: bootstrapRecords,
    manual: [],
    entries,
    store: interpretations,
  });
  const index = new WorldIndex(pack, r.state);
  const manifest = entries.map((e) => ({ messageId: e.messageId, variantId: e.variantId, contentHash: e.contentHash, role: e.role }));
  livingWorld.batches[0].basisStateHash = basisHashForAnchor(manifest, r, 'm2');

  const campaign: CampaignData = {
    schemaVersion: '1',
    chatId: 'chat-m28-10',
    branchId: 'main',
    revision: 3,
    enabled: true,
    binding: { packId: pack.pack.pack_id, originDate: '2026-05-01', boundAt: 1 },
    playerProfiles: [{ rev: 1, profile: { playerId: 'ent_player', personaName: '林夏', relationships: [], knowers: [] } }],
    manifest,
    transcriptFingerprint: r.fingerprint,
    bootstrapRecords: [],
    manualRecords: [],
    ledgerRecords: r.ledger,
    interpretations,
    planRevisions: [],
    uiPreferences: { spoilers: Boolean(opts?.spoilers) },
    livingWorld,
    assetJournal: [
      {
        id: 'ab-1',
        at: 645,
        anchor: { messageId: 'm2', variantId: 'v0', contentHash: 'h2' },
        ops: [
          { op: 'open', owner: 'ent_lu', name: '书店钱匣', currency: '银币', amount: '240.50' },
          { op: 'register', owner: 'ent_lu', name: '怀表链', count: 1, location: '随身', slot: '胸袋', condition: '雕花纯银，走时精准' },
          { op: 'register', owner: 'ent_lu', name: '防雨短靴', count: 1, location: '随身', condition: '靴底沾有石板水渍' },
          { op: 'register', owner: 'ent_lu', name: '黄铜放大镜', count: 1, location: '随身', condition: '镜柄略旧' },
          { op: 'register', owner: 'ent_lu', name: '旧折页地图', count: 2, location: '随身' },
          { op: 'open', owner: 'ent_player', name: '随身钱袋', currency: '银币', amount: '80' },
        ],
      },
    ],
  } as unknown as CampaignData;

  const mindPlanMap = new Map<string, TurnMindPlanNote>(
    Object.entries(
      opts?.mindPlans ?? {
        ent_lu: {
          entityId: 'ent_lu',
          wants: '确认你是否已经察觉旧钟楼异响',
          move: '不动声色地把旧海图推到你面前观察反应',
          next: '若你主动追问，就顺势透露地下室线索',
          hiddenThoughts: ['千万别现在提起那枚失踪的铜钥匙', '得先确认门外有没有事务所的眼线'],
          shownCues: ['指尖在怀表盖上轻轻敲了两下'],
        },
      },
    ),
  );

  const modelSpy = { complete: vi.fn(), draft: vi.fn() };
  const engine: any = {
    current: { replay: r, index },
    campaign: () => campaign,
    storyNow: () => 660,
    originalProgress: () => null,
    pacing: () => 'episodic',
    setPacing: vi.fn(),
    nextDock: () => null,
    isBusy: () => false,
    livingWorldMode: () => 'auto',
    livingWorldUnreadCount: () => 0,
    livingWorldRevision: () => 'rev-1',
    nsfwMode: () => false,
    mindPlanFor: (id: string) => mindPlanMap.get(id) ?? null,
    entitySnapshotAt: (id: string) => {
      if (id === 'ent_lu') {
        return {
          entityId: 'ent_lu',
          name: '陆沉',
          alive: true,
          status: '神色从容但保持戒备',
          locationName: '',
          facts: [{ predicate: 'outfit', value: '深灰呢子长风衣、黑框眼镜' }],
          combat: { statuses: [] },
          relations: [],
        };
      }
      if (id === 'ent_su') {
        return {
          entityId: 'ent_su',
          name: '苏青',
          alive: true,
          status: '整理卷宗中',
          locationName: '港口事务所',
          facts: [],
          combat: { statuses: [] },
          relations: [],
        };
      }
      if (id === 'ent_zhou') {
        return {
          entityId: 'ent_zhou',
          name: '周屿',
          alive: true,
          status: '值班检修',
          locationName: '西码头',
          facts: [],
          combat: { statuses: [] },
          relations: [],
        };
      }
      return null;
    },
    model: modelSpy,
  };

  return { pack, entries, replay: r, index, campaign, engine, modelSpy };
}

function makeMonitor(): any {
  return {
    latest: null,
    needsAttention: false,
    liveLabel: () => '',
    stages: () => '',
    observe: () => () => {},
    show: vi.fn(),
  };
}

// ===========================================================================
// 1. Current Location resolution (latest GM places, fallback, flashback, rollback)
// ===========================================================================

describe('M28.10: Current location resolution', () => {
  it('resolves deduplicated hierarchy (parent -> specific) from latest non-flashback GM turn', () => {
    const { campaign, replay: r, index } = buildScenario();
    const loc = resolveCurrentLocation(campaign, r, index);
    expect(loc.located).toBe(true);
    expect(loc.label).toBe('港城 · 旧城区 · 钟楼书店');
    expect(loc.query).toBe('钟楼书店');
    expect(loc.placeIds).toEqual(['pl_shop', 'pl_oldtown', 'pl_port']);
  });

  it('walks backward when latest GM turn has empty places or is a flashback, and falls back to 暂未定位 when none exist', () => {
    const emptyLatest = buildScenario({ latestPlaces: [] });
    const loc1 = resolveCurrentLocation(emptyLatest.campaign, emptyLatest.replay, emptyLatest.index);
    expect(loc1.located).toBe(true);
    expect(loc1.label).toBe('港城 · 港口事务所');
    expect(loc1.query).toBe('港口事务所');

    const flashbackLatest = buildScenario({ latestFlashback: true });
    const loc2 = resolveCurrentLocation(flashbackLatest.campaign, flashbackLatest.replay, flashbackLatest.index);
    expect(loc2.located).toBe(true);
    expect(loc2.label).toBe('港城 · 港口事务所');

    // Removing all GM turns from manifest -> 暂未定位 (delete-floor / rollback safe)
    const rolled = buildScenario();
    const locNone = resolveCurrentLocation({ manifest: [] }, { applied: [] }, rolled.index);
    expect(locNone.located).toBe(false);
    expect(locNone.label).toBe('暂未定位');
    expect(locNone.query).toBe('');

    // Deleting only the latest GM floor rolls location back to m0's 港口事务所
    const afterDeleteManifest = rolled.campaign.manifest.slice(0, 1);
    const locRolled = resolveCurrentLocation({ manifest: afterDeleteManifest }, rolled.replay, rolled.index);
    expect(locRolled.label).toBe('港城 · 港口事务所');
  });
});

// ===========================================================================
// 2. Offscreen Cast projection & blind-play isolation
// ===========================================================================

describe('M28.10: Offscreen cast roster & blind-play isolation', () => {
  it('excludes present cast, player, future/private occurrences & fog-veiled agendas, and ranks relations first', () => {
    const { engine, campaign, replay: r, index } = buildScenario({ spoilers: false });
    const present = resolvePresentCast(campaign, r, index, 'ent_player');
    expect(present?.map((p) => p.name)).toEqual(['陆沉']);

    const off = buildOffscreenCast(engine, campaign, r, index, present, 'ent_player', 660, false);
    const names = off.items.map((p) => p.name);
    // Player and present cast excluded
    expect(names).not.toContain('林夏');
    expect(names).not.toContain('陆沉');
    // Private future / fog-veiled character strictly excluded in blind play
    expect(names).not.toContain('未登场密使');
    // Known offscreen characters included, with player-related 苏青 ranked ahead of 周屿
    expect(names).toEqual(['苏青', '周屿']);
    expect(off.items[0].location).toBe('港口事务所');
    expect(off.items[0].status).toBe('整理卷宗中');
    expect(off.items[1].location).toBe('西码头');
    expect(off.items[1].status).toBe('值班检修');
  });

  it('caps default list cleanly when offscreen roster exceeds OFFSCREEN_INITIAL_LIMIT', () => {
    const { engine, campaign, replay: r, index } = buildScenario({ extraOffscreen: 30 });
    const present = resolvePresentCast(campaign, r, index, 'ent_player');
    const off = buildOffscreenCast(engine, campaign, r, index, present, 'ent_player', 660, false);
    expect(off.total).toBe(32); // 苏青 + 周屿 + 30 extra citizens
    expect(off.items.length).toBeGreaterThan(OFFSCREEN_INITIAL_LIMIT);
    expect(off.items.length).toBeLessThanOrEqual(48);
  });
});

// ===========================================================================
// 3. Character Peek Card projection & spoiler/privacy rules
// ===========================================================================

describe('M28.10: Character peek card projection', () => {
  it('splits worn/equipment + outfit facts from carried items + wallets, formats address without affinity bars, and respects blind-play agenda rules', () => {
    const { engine, campaign, replay: r, index } = buildScenario({ spoilers: false });
    const loc = resolveCurrentLocation(campaign, r, index);

    const peekBlind = buildCharacterPeekData({
      engine,
      campaign,
      replay: r,
      index,
      entityId: 'ent_lu',
      present: true,
      currentLocation: loc,
      player: 'ent_player',
      nowTick: 660,
      spoilers: false,
    });

    // Present character falls back to current scene location when own snapshot location is empty
    expect(peekBlind.locationLabel).toBe('港城 · 旧城区 · 钟楼书店');
    expect(peekBlind.statusSummary).toBe('神色从容但保持戒备');

    // Clothing & equipment vs carried items + wallets
    expect(peekBlind.wornAndEquipped.map((x) => x.name)).toEqual([]);
    expect(peekBlind.outfitNotes).toContain('深灰呢子长风衣、黑框眼镜');
    expect(peekBlind.carriedItems.map((x) => x.name)).toEqual([]);
    expect(peekBlind.wallets).toEqual([]);

    // Relation to player: address + bond + sees + together (ZERO affinity numbers)
    expect(peekBlind.relationToPlayer?.bond).toBe('默契搭档');
    expect(peekBlind.relationToPlayer?.address).toEqual(['「林顾问」', '「夏」（私下交谈时）']);
    expect(peekBlind.relationToPlayer?.sees).toContain('直觉敏锐');

    // Blind-play public update shows publicSummary only, withholds internal goal/nextMove
    expect(peekBlind.publicUpdate?.publicSummary).toContain('整理一批刚收购的旧海图');
    expect(peekBlind.publicUpdate?.goal).toBe('');
    expect(peekBlind.publicUpdate?.nextMove).toBe('');

    // Inner thoughts payload exists (both mindPlan and privatePlan)
    expect(peekBlind.hasInnerThoughts).toBe(true);
    expect(peekBlind.innerThoughts?.mindPlan?.wants).toContain('旧钟楼异响');
    expect(peekBlind.innerThoughts?.privatePlan).toContain('地下室暗格');

    // Rendered HTML under !spoilers hides thoughts behind 1-click button and has ZERO affinity bars
    const veiledHtml = renderCharacterPeekHtml(peekBlind, { spoilers: false, thoughtsRevealed: false });
    expect(veiledHtml).toContain('点击偷看心里话（含内心盘算）');
    expect(veiledHtml).not.toContain('地下室暗格');
    expect(veiledHtml).not.toContain('千万别现在提起');
    expect(veiledHtml).not.toContain('好感度');
    expect(veiledHtml).not.toContain('<progress');

    // Rendered HTML after clicking reveal shows mindPlan & privatePlan
    const revealedHtml = renderCharacterPeekHtml(peekBlind, { spoilers: false, thoughtsRevealed: true });
    expect(revealedHtml).toContain('千万别现在提起那枚失踪的铜钥匙');
    expect(revealedHtml).toContain('地下室暗格');
    expect(revealedHtml).toContain('收起');

    // Under spoilers === true, goal/nextMove & inner thoughts render directly without veil button
    const peekSpoiler = buildCharacterPeekData({
      engine,
      campaign,
      replay: r,
      index,
      entityId: 'ent_lu',
      present: true,
      currentLocation: loc,
      player: 'ent_player',
      nowTick: 660,
      spoilers: true,
    });
    expect(peekSpoiler.wornAndEquipped.map((x) => x.name)).toEqual(['怀表链', '防雨短靴']);
    expect(peekSpoiler.carriedItems.map((x) => x.name)).toEqual(['黄铜放大镜', '旧折页地图']);
    expect(peekSpoiler.wallets).toEqual([{ name: '书店钱匣', amount: '240.50', currency: '银币' }]);
    expect(peekSpoiler.publicUpdate?.goal).toContain('失踪清单');
    const spoilerHtml = renderCharacterPeekHtml(peekSpoiler, { spoilers: true, thoughtsRevealed: false });
    expect(spoilerHtml).not.toContain('点击偷看心里话（含内心盘算）');
    expect(spoilerHtml).toContain('地下室暗格');
    expect(spoilerHtml).toContain('剧透直显');

    // Character with no items, no wallets, and no inner thoughts shows honest empty states
    const peekEmpty = buildCharacterPeekData({
      engine,
      campaign,
      replay: r,
      index,
      entityId: 'ent_zhou',
      present: false,
      currentLocation: loc,
      player: 'ent_player',
      nowTick: 660,
      spoilers: false,
    });
    expect(peekEmpty.hasInnerThoughts).toBe(false);
    const emptyHtml = renderCharacterPeekHtml(peekEmpty, { spoilers: false, thoughtsRevealed: false });
    expect(emptyHtml).toContain('暂无记录');
    expect(emptyHtml).toContain('暂无记录的心里话');
    expect(emptyHtml).not.toContain('点击偷看心里话');
  });
});

// ===========================================================================
// 4. Full mountOverview DOM interactions + Zero-LLM & Zero-Mutation invariant
// ===========================================================================

describe('M28.10: mountOverview interactive HUD, zero LLM calls, zero state mutation', () => {
  it('renders location, collapsed offscreen cast, interactive peek card (present & offscreen), Esc handling, and mutates ZERO state', () => {
    const { body, flushRaf } = installMiniDom();
    const { engine, campaign, modelSpy } = buildScenario({ extraOffscreen: 26, spoilers: false });
    const fakeChat = [{ mes: '在港口事务所与苏青交换档案。' }, { mes: '前往钟楼书店见陆沉。' }];
    const chatBefore = JSON.stringify(fakeChat);
    const campaignBefore = JSON.stringify(campaign);

    const graphCalls: any[] = [];
    const hud = mountOverview(engine, vi.fn(), undefined, undefined, undefined, {
      graph: (opts) => graphCalls.push(opts),
    });
    hud.update(makeMonitor());
    hud.open();
    flushRaf();

    const root = body.querySelector('#ce-overview')!;

    // 1) Current location sits inside .co-clock (preserving .co-quick-bar immediately after .co-clock)
    const scroll = root.querySelector('.co-scroll')!;
    const clockIdx = scroll.children.findIndex((c) => c.classList.contains('co-clock'));
    const quickIdx = scroll.children.findIndex((c) => c.classList.contains('co-quick-bar'));
    expect(quickIdx).toBe(clockIdx + 1);

    const locLabel = root.querySelector('[data-location]')!;
    expect(locLabel.textContent).toBe('港城 · 旧城区 · 钟楼书店');

    // Clicking location filters Worldline by specific place without double-triggering .co-clock
    root.querySelector('[data-loc-jump]')!.click();
    expect(graphCalls).toEqual([{ mode: 'current', panel: 'list', query: '钟楼书店' }]);
    graphCalls.length = 0;

    // 2) Offscreen cast <details> is collapsed by default & bounded to 24 + expand more + worldline link
    const offDetails = root.querySelector('[data-offscreen]')!;
    expect(offDetails.hidden).toBe(false);
    expect(offDetails.open).toBe(false);
    expect(root.querySelector('[data-offscreen-label]')!.textContent).toBe('不在场角色（28 人）');
    expect(root.querySelectorAll('.co-off-row').length).toBe(OFFSCREEN_INITIAL_LIMIT);
    expect(root.querySelector('[data-offscreen-more]')!.textContent).toContain('展开其余 4 人');

    // Expand remaining offscreen characters
    root.querySelector('[data-offscreen-more]')!.click();
    expect(root.querySelectorAll('.co-off-row').length).toBe(28);

    // Jump to Worldline -> nature for all characters
    root.querySelector('[data-offscreen-worldline]')!.click();
    expect(graphCalls).toEqual([{ mode: 'current', panel: 'nature' }]);
    graphCalls.length = 0;

    // 3) Clicking present cast chip opens Character Peek Card in place (does NOT call nav.graph!)
    const luChip = root.querySelector('.co-cast-chip[data-cast-id="ent_lu"]')!;
    luChip.click();
    expect(graphCalls).toEqual([]);
    expect(root.dataset.peekOpen).toBe('1');
    const peekEl = root.querySelector('[data-peek]')!;
    expect(peekEl.hidden).toBe(false);
    expect(peekEl.querySelector('[data-peek-name]')!.textContent).toBe('陆沉');
    expect(peekEl.innerHTML).not.toContain('怀表链');
    expect(peekEl.innerHTML).toContain('深灰呢子长风衣');
    expect(peekEl.innerHTML).not.toContain('黄铜放大镜');
    expect(peekEl.innerHTML).not.toContain('240.50');
    expect(peekEl.innerHTML).toContain('点击偷看心里话（含内心盘算）');
    expect(peekEl.innerHTML).not.toContain('地下室暗格');

    // Clicking reveal button expands inner thoughts in place
    const drawerBody = peekEl.querySelector('.co-peek-body');
    const section = peekEl.querySelector('[data-peek-thoughts]')!;
    peekEl.querySelector('[data-peek-reveal]')!.click();
    expect(peekEl.querySelector('.co-peek-body')).toBe(drawerBody);
    expect(section.innerHTML).toContain('地下室暗格');
    expect(section.innerHTML).toContain('千万别现在提起那枚失踪的铜钥匙');
    section.querySelector('[data-peek-hide-thoughts]')!.click();
    expect(section.innerHTML).not.toContain('地下室暗格');

    // Clicking bottom full-profile button jumps to Worldline -> nature filtered by character name
    peekEl.querySelector('[data-peek-worldline]')!.click();
    expect(graphCalls).toEqual([{ mode: 'current', panel: 'nature', query: '陆沉' }]);
    graphCalls.length = 0;

    // Pressing Escape closes ONLY the Peek Card (keeps HUD open, not tab)
    root.dispatchEvent({ type: 'keydown', key: 'Escape' }, root);
    expect(root.dataset.peekOpen).toBeUndefined();
    expect(peekEl.hidden).toBe(true);
    expect(root.dataset.mode).not.toBe('tab');

    // Clicking an offscreen row (周屿) opens Peek Card with honest empty thoughts message
    root.querySelector('.co-off-row[data-cast-id="ent_zhou"]')!.click();
    expect(root.dataset.peekOpen).toBe('1');
    expect(peekEl.querySelector('[data-peek-name]')!.textContent).toBe('周屿');
    expect(peekEl.innerHTML).toContain('不在场');
    expect(peekEl.innerHTML).toContain('西码头');
    expect(peekEl.innerHTML).toContain('暂无记录的心里话');
    expect(peekEl.querySelector('[data-peek-reveal]')).toBeNull();

    // Closing peek via back button restores list view
    peekEl.querySelector('[data-peek-close]')!.click();
    expect(root.dataset.peekOpen).toBeUndefined();
    expect(peekEl.hidden).toBe(true);

    // Second Escape minimizes the overview panel to tab mode
    root.dispatchEvent({ type: 'keydown', key: 'Escape' }, root);
    expect(root.dataset.mode).toBe('tab');

    // Strict zero-LLM and zero-mutation checks
    expect(modelSpy.complete).not.toHaveBeenCalled();
    expect(modelSpy.draft).not.toHaveBeenCalled();
    expect(JSON.stringify(fakeChat)).toBe(chatBefore);
    expect(JSON.stringify(campaign)).toBe(campaignBefore);

    hud.destroy();
  });
});

// ===========================================================================
// 5. Real CanonEngine.mindPlanFor() rollback / fingerprint-mismatch safety
// ===========================================================================

describe('M28.10: CanonEngine.mindPlanFor() transient fingerprint safety', () => {
  it('returns null when transcript fingerprint or branch changes (rollback/swipe safe)', () => {
    const { replay: r, index, campaign } = buildScenario();
    const savedCamp = { ...campaign, storageVersion: 1 };
    const host: any = {
      getCampaign: () => savedCamp,
      setCampaign: vi.fn(),
      readTranscript: () => [],
      log: vi.fn(),
      now: () => 1000,
    };
    const eng = new CanonEngine(host);
    (eng as any).current = { replay: r, index };
    const plan: TurnMindPlanNote = {
      entityId: 'ent_lu',
      wants: '试探来意',
      move: '递茶观察',
      hiddenThoughts: ['不露声色'],
      shownCues: ['微抬眼帘'],
    };
    (eng as any).lastTurnMindPlans = {
      chatId: campaign.chatId,
      branchId: campaign.branchId,
      fingerprint: r.fingerprint,
      plans: new Map([['ent_lu', plan]]),
    };

    // Valid on exact chatId + branchId + fingerprint (returns defensive copy)
    const hit = eng.mindPlanFor('ent_lu');
    expect(hit).toEqual(plan);
    hit!.hiddenThoughts.push('mutated');
    expect(eng.mindPlanFor('ent_lu')!.hiddenThoughts).toEqual(['不露声色']);

    // Fingerprint mismatch (e.g. deleted floor or swiped reply) -> immediately returns null!
    (eng as any).current = { replay: { ...r, fingerprint: 'fp-after-delete' }, index };
    expect(eng.mindPlanFor('ent_lu')).toBeNull();
  });
});
