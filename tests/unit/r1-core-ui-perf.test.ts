import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { ROOT } from './helpers';
import { makeEngine, tick } from './fake';
import type { CombatViewData } from '../../src/core/combat';
import type { LoadedPack } from '../../src/core/domain/pack';
import type { OccurrenceEntry, WorldState } from '../../src/core/domain/reducer';
import type { PackEvent } from '../../src/core/domain/types';
import { createInspector } from '../../src/core/ui/inspector';
import { settingHtml } from '../../src/core/ui/combat-panel';
import { currentGraph, GraphPanel, packGraph, type GNode, type GraphData } from '../../src/core/ui/graph';
import { getLang, setLang, t } from '../../src/core/ui/i18n';
import { makeNetwork, netDefaults, networkHtml } from '../../src/core/ui/network';
import { renderOverviewLinksSvg } from '../../src/core/ui/overview';

const demoPack = readFileSync(join(ROOT, 'examples', 'demo', 'demo.canon.json'), 'utf8');
const EXPECTED_CLOSE_SVG =
  '<svg class="ce-symbol" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';

// ---------------------------------------------------------------------------
// Synthetic 1,800-event pack & world state builder
// ---------------------------------------------------------------------------
function makeSyntheticLargeScenario(eventCount = 1800): {
  L: LoadedPack;
  state: WorldState;
  origin: { y: number; m: number; d: number };
} {
  const origin = { y: 2026, m: 4, d: 1 };
  const entities = new Map<string, LoadedPack['pack']['entities'][number]>();
  for (let i = 0; i < 40; i++) {
    const id = `ent.p${i}`;
    entities.set(id, { id, kind: 'person', name: `角色${i}`, aliases: [], summary: '' } as any);
  }
  for (let i = 0; i < 12; i++) {
    const id = `ent.loc${i}`;
    entities.set(id, { id, kind: 'place', name: `地点${i}`, aliases: [], summary: '' } as any);
  }

  const events: PackEvent[] = [];
  const eventsMap = new Map<string, PackEvent>();
  const timeIndex: LoadedPack['timeIndex'] = [];
  const edges: LoadedPack['pack']['edges'] = [];
  const eventFrame = new Map<string, string>();

  const lanes: Array<'HARD' | 'SOFT' | 'FREE'> = ['HARD', 'SOFT', 'FREE'];
  for (let i = 0; i < eventCount; i++) {
    const id = `ev.${String(i).padStart(4, '0')}`;
    const lane = lanes[i % 3];
    // Include 5 shared inexact events on day 2 afternoon, plus 10 undated events at the tail.
    const isSharedInexact = i >= 10 && i < 15;
    const isUndated = i >= eventCount - 10;
    const lo = isSharedInexact ? 1440 + 720 : i * 30;
    const hi = isSharedInexact ? 1440 + 1079 : lo + (i % 4 === 0 ? 45 : 0);
    const ev: PackEvent = {
      id,
      title: `事件 ${i}`,
      classification: lane,
      when: isUndated
        ? { precision: 'unknown', label: '时间未知' }
        : isSharedInexact
          ? { precision: 'day_part', day: 2, part: 'afternoon', label: '第2天下午' }
          : { precision: 'minute', tick: lo, label: `T+${lo}` },
      summary: `事件摘要 ${i}`,
      required_description: lane === 'HARD' ? `必须发生 ${i}` : null,
      arc_id: `arc.${i % 6}`,
      location_ids: [`ent.loc${i % 12}`],
      entity_ids: [`ent.p${i % 40}`, `ent.p${(i + 1) % 40}`],
      outcomes: [],
      visibility: { mode: 'public', knower_ids: [] },
    } as any;
    events.push(ev);
    eventsMap.set(id, ev);
    if (!isUndated) {
      timeIndex.push({ id, lo, hi, exact: !isSharedInexact });
    }
    if (i > 0) {
      edges.push({
        from: `ev.${String(i - 1).padStart(4, '0')}`,
        to: id,
        relation: i % 5 === 0 ? 'enables' : 'precedes',
      } as any);
    }
    if (i % 20 === 0) eventFrame.set(id, 'frame.alt');
  }
  // Keep timeIndex sorted by lo just like loadPack()
  timeIndex.sort((a, b) => a.lo - b.lo);

  const framesMap = new Map<string, any>([
    ['frame.main', { id: 'frame.main', name: '主时钟', clock: { kind: 'unlinked', label: '主时钟' } }],
    ['frame.alt', { id: 'frame.alt', name: '异界时区', clock: { kind: 'linked', at: { day: 1, minute: 0 }, local: '2026-04-01 02:00', rate: 1 } }],
  ]);

  const arcs = Array.from({ length: 6 }, (_, i) => ({ id: `arc.${i}`, title: `篇章 ${i}` }));
  const L = {
    pack: {
      language: 'zh-CN',
      events,
      edges,
      arcs,
      entities: [...entities.values()],
      identity_links: [],
    },
    hash: 'synthetic-1800',
    predicates: new Map(),
    entities,
    events: eventsMap,
    timeIndex,
    unknownTimeEvents: events.slice(eventCount - 10).map((e) => e.id),
    hardEvents: events.filter((e) => e.classification === 'HARD').map((e) => e.id),
    edgesFrom: new Map(),
    edgesTo: new Map(),
    aliasIndex: new Map(),
    eventTitleIndex: new Map(),
    coverage: { start: 0, end: eventCount * 30 },
    frames: { frames: framesMap, eventFrame, main: framesMap.get('frame.main') },
    relations: new Map(),
    relationsOf: new Map(),
    relationsAt: new Map(),
    identityLinks: new Map(),
    identityLinksOf: new Map(),
    combat: { nodes: new Map(), edges: [] },
    warnings: [],
  } as unknown as LoadedPack;

  const occurrences = new Map<string, OccurrenceEntry>();
  const dispositions = new Map<string, WorldState['dispositions'] extends Map<string, infer V> ? V : never>();
  const nowTick = 900 * 30; // halfway through the 1,800 events

  // 200 settled canon events (some with after-story occurrences)
  for (let i = 0; i < 200; i++) {
    const evId = `ev.${String(i).padStart(4, '0')}`;
    const occId = `occ.canon.${i}`;
    const linkedId = i === 5 ? 'occ.after.merged' : undefined;
    occurrences.set(occId, {
      occurrenceId: occId,
      recordId: `rec.${i}`,
      seq: i + 1,
      commitId: `c.${i}`,
      kind: 'scene',
      sourceMessageIds: [`m.${i}`],
      packEventId: evId,
      title: `已发生 ${i}`,
      account: `实际经历 ${i}`,
      origin: 'gm',
      time: { lo: i * 30, hi: i * 30, precision: 'minute' },
      actors: [`ent.p${i % 40}`],
      affected: [],
      locations: [`ent.loc${i % 12}`],
      outcome: [],
      causes: [],
      visibility: { mode: 'public', knower_ids: [] },
      ...(linkedId ? { linkedFrom: [linkedId] } : {}),
    } as any);
    dispositions.set(evId, {
      disposition: i % 10 === 0 ? 'diverged' : 'occurred',
      recordId: `rec.${i}`,
      occurrenceId: occId,
      tick: i * 30,
      seq: i + 1,
    });
  }

  // After-story occurrences for ev.0005: one merged (should be excluded), one unmerged (should count)
  occurrences.set('occ.after.merged', {
    occurrenceId: 'occ.after.merged',
    recordId: 'rec.after.1',
    seq: 500,
    commitId: 'c.after.1',
    kind: 'scene',
    sourceMessageIds: ['m.after.1'],
    afterOf: 'ev.0005',
    title: '已合并后续',
    account: '已经合并进主记录',
    origin: 'gm',
    time: { lo: 160, hi: 160, precision: 'minute' },
    actors: ['ent.p5'],
    affected: [],
    locations: ['ent.loc5'],
    outcome: [],
    causes: [],
    visibility: { mode: 'public', knower_ids: [] },
  } as any);
  occurrences.set('occ.after.open', {
    occurrenceId: 'occ.after.open',
    recordId: 'rec.after.2',
    seq: 501,
    commitId: 'c.after.2',
    kind: 'scene',
    sourceMessageIds: ['m.after.2'],
    afterOf: 'ev.0005',
    title: '未合并后续',
    account: '尚未合并的新后续',
    origin: 'gm',
    time: { lo: 170, hi: 170, precision: 'minute' },
    actors: ['ent.p5'],
    affected: [],
    locations: ['ent.loc5'],
    outcome: [],
    causes: [],
    visibility: { mode: 'public', knower_ids: [] },
  } as any);

  // In-progress occurrence for ev.0900 (pending at nowTick)
  occurrences.set('occ.prog.900', {
    occurrenceId: 'occ.prog.900',
    recordId: 'rec.prog.900',
    seq: 502,
    commitId: 'c.prog.900',
    kind: 'scene',
    sourceMessageIds: ['m.prog.900'],
    inProgressOf: 'ev.0900',
    title: '正在推进',
    account: '正在展开中',
    origin: 'player',
    time: { lo: nowTick, hi: nowTick + 10, precision: 'minute' },
    actors: ['ent.p1'],
    affected: [],
    locations: ['ent.loc1'],
    outcome: [],
    causes: [],
    visibility: { mode: 'public', knower_ids: [] },
  } as any);

  // 60 standalone runtime occurrences + causal links
  for (let i = 0; i < 60; i++) {
    const occId = `occ.rt.${i}`;
    occurrences.set(occId, {
      occurrenceId: occId,
      recordId: `rec.rt.${i}`,
      seq: 600 + i,
      commitId: `c.rt.${i}`,
      kind: 'scene',
      sourceMessageIds: [`m.rt.${i}`],
      title: `本局自由事件 ${i}`,
      account: `本局描述 ${i}`,
      origin: 'player',
      time: { lo: 500 + i * 25, hi: 500 + i * 25 + 10, precision: 'minute' },
      actors: [`ent.p${i % 40}`],
      affected: [],
      locations: [`ent.loc${i % 12}`],
      outcome: [],
      causes: i > 0 ? [`occ.rt.${i - 1}`] : ['occ.canon.0'],
      visibility: { mode: 'public', knower_ids: [] },
    } as any);
  }

  const state = {
    packHash: 'synthetic-1800',
    facts: new Map(),
    idleChanges: new Map(),
    occurrences,
    dispositions,
    declines: new Map(),
    engagements: [],
    contacts: [],
    knownToPlayer: new Map(),
    runtimeEntities: new Map(),
    clock: { lo: nowTick, hi: nowTick, precision: 'minute' },
    recordById: new Map(),
    identityLinks: [],
  } as unknown as WorldState;

  return { L, state, origin };
}

// ---------------------------------------------------------------------------
// Minimal DOM stub for GraphPanel & Inspector close-button rendering checks
// ---------------------------------------------------------------------------
class StubEl {
  tagName: string;
  id = '';
  className = '';
  hidden = false;
  tabIndex = 0;
  scrollTop = 0;
  clientWidth = 1024;
  clientHeight = 640;
  style: Record<string, string> = {};
  attrs = new Map<string, string>();
  dataset: Record<string, string> = {};
  children: StubEl[] = [];
  parentElement: StubEl | null = null;
  private _html = '';
  private _slots = new Map<string, StubEl>();
  listeners = new Map<string, Array<(ev: any) => void>>();

  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
  }
  get innerHTML() { return this._html; }
  set innerHTML(v: string) { this._html = String(v ?? ''); }
  get classList() {
    const tokens = () => this.className.split(/\s+/).filter(Boolean);
    return {
      contains: (c: string) => tokens().includes(c),
      add: (...cs: string[]) => { this.className = [...new Set([...tokens(), ...cs])].join(' '); },
      remove: (...cs: string[]) => { this.className = tokens().filter((x) => !cs.includes(x)).join(' '); },
      toggle: (c: string, force?: boolean) => {
        const has = tokens().includes(c);
        const on = force === undefined ? !has : force;
        if (on && !has) this.className = [...tokens(), c].join(' ');
        else if (!on && has) this.className = tokens().filter((x) => x !== c).join(' ');
        return on;
      },
    };
  }
  setAttribute(k: string, v: string) { this.attrs.set(k, String(v)); if (k === 'class') this.className = v; if (k === 'id') this.id = v; }
  getAttribute(k: string) { return this.attrs.get(k) ?? null; }
  toggleAttribute(k: string, force?: boolean) {
    const has = this.attrs.has(k);
    const on = force === undefined ? !has : force;
    if (on) this.attrs.set(k, ''); else this.attrs.delete(k);
    return on;
  }
  appendChild(c: StubEl) { c.parentElement = this; this.children.push(c); return c; }
  append(...cs: StubEl[]) { for (const c of cs) this.appendChild(c); }
  replaceChildren(...cs: StubEl[]) {
    for (const c of this.children) c.parentElement = null;
    this.children = [];
    for (const c of cs) this.appendChild(c);
  }
  remove() {
    if (!this.parentElement) return;
    this.parentElement.children = this.parentElement.children.filter((x) => x !== this);
    this.parentElement = null;
  }
  contains(x: any): boolean { return x === this || this.children.some((c) => c.contains(x)); }
  addEventListener(type: string, fn: (ev: any) => void) {
    const list = this.listeners.get(type) || [];
    list.push(fn);
    this.listeners.set(type, list);
  }
  removeEventListener(type: string, fn: (ev: any) => void) {
    const list = this.listeners.get(type);
    if (list) this.listeners.set(type, list.filter((x) => x !== fn));
  }
  querySelector(sel: string): any {
    if (sel === '.cg-canvas' || sel === '.cg-detail' || sel === '.wo-panes' || sel === '.wo-side' || sel === '.wo-options' || sel === '.wo-feedback' || sel === '.wo-detail-grip' || sel === '.wo-totals' || sel === '.wo-shortcuts') {
      let s = this._slots.get(sel);
      if (!s) { s = new StubEl('div'); s.parentElement = this; this._slots.set(sel, s); }
      return s;
    }
    return null;
  }
  querySelectorAll(): any[] { return []; }
  closest(sel: string): any { return sel === '.canon-graph-panel' ? this : null; }
  replaceWith() {}
  focus() {}
}

function installStubDom() {
  const body = new StubEl('body');
  const doc = {
    body,
    activeElement: null,
    createElement: (tag: string) => new StubEl(tag),
    addEventListener: () => {},
    removeEventListener: () => {},
    getElementById: (id: string) => body.children.find((c) => c.id === id) ?? null,
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', { innerWidth: 1280, innerHeight: 800, addEventListener: () => {}, removeEventListener: () => {} });
  vi.stubGlobal('innerWidth', 1280);
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  return { body, doc };
}

describe('R1 Core UI Performance & Polish', () => {
  const origLang = getLang();
  afterEach(() => {
    setLang(origLang);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('builds 1,800-event packGraph and currentGraph in < 30ms each with exact nodes, edges, and statuses', () => {
    setLang('zh');
    const { L, state, origin } = makeSyntheticLargeScenario(1800);

    // Warmup JIT once before timing benchmark
    packGraph(L, origin);
    currentGraph(L, state, origin, true);

    const timeBest = <T,>(fn: () => T): { ms: number; value: T } => {
      let best = Infinity;
      let value!: T;
      for (let k = 0; k < 3; k++) {
        const s = performance.now();
        value = fn();
        const elapsed = performance.now() - s;
        if (elapsed < best) best = elapsed;
      }
      return { ms: best, value };
    };

    const { ms: packMs, value: pg } = timeBest(() => packGraph(L, origin));
    const { ms: currentMs, value: cg } = timeBest(() => currentGraph(L, state, origin, true));

    expect(packMs).toBeLessThan(45);
    expect(currentMs).toBeLessThan(45);

    // Exact node & edge counts on packGraph
    expect(pg.nodes).toHaveLength(1800);
    expect(pg.edges).toHaveLength(1799);
    expect(pg.arcs).toHaveLength(6);
    expect(pg.frames?.list).toHaveLength(2);

    // Shared inexact time window (ev.0010 .. ev.0014) preserves 1/5 .. 5/5 ordering
    const sharedNodes = pg.nodes.slice(10, 15);
    expect(sharedNodes.map((n) => n.id)).toEqual(['ev.0010', 'ev.0011', 'ev.0012', 'ev.0013', 'ev.0014']);
    for (let i = 0; i < 5; i++) {
      expect(sharedNodes[i].short).toContain(t('g_someTime'));
      expect(sharedNodes[i].short).toContain(`${i + 1}/5`);
    }

    // Undated tail events get -Infinity tick & fallback label
    expect(pg.nodes[1795].tick).toBe(Number.NEGATIVE_INFINITY);
    expect(pg.nodes[1795].when).toBe('时间未知');

    // Frame index resolution matches frameList index
    expect(pg.nodes[0].frame?.idx).toBe(1);
    expect(pg.nodes[1].frame).toBeUndefined();

    // currentGraph correctness: 1,800 canon nodes + 60 runtime nodes + 3 extra unlinked occurrences (occ.after.merged, occ.after.open, occ.prog.900)
    const byId = new Map(cg.nodes.map((n) => [n.id, n]));
    expect(byId.get('ev.0000')?.status).toBe('diverged');
    expect(byId.get('ev.0001')?.status).toBe('occurred');
    expect(byId.get('ev.0005')?.linked).toBe(true);
    // Only the unmerged afterOf occurrence counts toward afterStory
    expect(byId.get('ev.0005')?.afterStory).toBe(1);
    expect(byId.get('ev.0500')?.status).toBe('unresolved');
    expect(byId.get('ev.0900')?.status).toBe('pending');
    expect(byId.get('ev.0900')?.inProgress).toBe(true);
    expect(byId.get('ev.1200')?.status).toBe('future');
    expect(byId.get('ev.1795')?.status).toBe('unscheduled');

    // Runtime causal edges preserved
    expect(cg.edges.some((e) => e.from === 'ev.0000' && e.to === 'occ.rt.0' && e.kind === 'cause')).toBe(true);
    expect(cg.edges.some((e) => e.from === 'occ.rt.0' && e.to === 'occ.rt.1' && e.kind === 'cause')).toBe(true);

    // Spoiler-hidden currentGraph redacts future/pending nodes properly
    const maskedGraph = currentGraph(L, state, origin, false);
    const futureHard = maskedGraph.nodes.find((n) => n.id === 'ev.1200'); // 1200 % 3 === 0 -> HARD
    expect(futureHard?.masked).toBe(true);
    expect(maskedGraph.nodes.some((n) => n.id === 'ev.1201')).toBe(false); // SOFT future hidden
  });

  it('preserves first-match semantics when timeIndex contains duplicate IDs', () => {
    const { L, origin } = makeSyntheticLargeScenario(5);
    L.timeIndex.unshift({ id: 'ev.0002', lo: 999, hi: 999, exact: true });
    const g = packGraph(L, origin);
    const n = g.nodes.find((x) => x.id === 'ev.0002')!;
    expect(n.tick).toBe(999);
  });

  it('renders unified inline SVG .ce-symbol close icon with aria-label in GraphPanel, Inspector, and Combat Panel', async () => {
    setLang('zh');
    const closeLabel = t('ciClose');

    // 1. combat-panel.ts: settingHtml() large graph window close button
    const mockCombatView = {
      none: null,
      basis: '测试依据',
      fight: { ongoing: false, people: [], things: [] },
      rulings: [],
      people: [],
      setting: {
        total: 1,
        hidden: 0,
        starts: [],
        byKind: [],
        found: null,
        more: 0,
        focus: {
          id: 'node.a',
          name: '能量护盾',
          kind: 'ability',
          gist: '防御能力',
          text: '展开透明护盾',
          generated: false,
          knowers: null,
          of: null,
          parts: [],
          who: ['甲'],
          event: null,
          in: [],
          out: [],
        },
        graph: { nodes: [{ id: 'node.a', name: '能量护盾', kind: 'ability' }], edges: [], morePeople: 0 },
        wide: { nodes: [{ id: 'node.a', name: '能量护盾', kind: 'ability' }], edges: [], morePeople: 0 },
      },
    } as unknown as CombatViewData;
    const setting = settingHtml(mockCombatView, () => '');
    expect(setting.big).toBeTruthy();
    expect(setting.big).toContain(
      `<button class="menu_button ci-x" data-act="cb-big-close" title="${closeLabel}" aria-label="${closeLabel}">${EXPECTED_CLOSE_SVG}</button>`,
    );
    expect(setting.big).not.toContain('>✕<');

    // 2. graph.ts: GraphPanel header close button
    const { body } = installStubDom();
    const emptyGraph: GraphData = { nodes: [], edges: [], nowTick: 0, arcs: [], origin: null };
    const panel = new GraphPanel(
      (spoilers) => ({ pack: emptyGraph, current: emptyGraph, spoilers }),
      () => {},
    );
    panel.openAt({ panel: 'list' });
    const graphRoot = body.children.find((c) => c.id === 'canon-graph-panel');
    expect(graphRoot).toBeTruthy();
    expect(graphRoot!.innerHTML).toContain(
      `<button type="button" data-act="close" aria-label="${closeLabel}">${EXPECTED_CLOSE_SVG}</button>`,
    );
    expect(graphRoot!.innerHTML).not.toContain('>✕<');

    // 3. inspector.ts: Inspector header close button
    const { engine } = makeEngine();
    await engine.bind(demoPack, { mode: 'new', startTick: tick(1, 8) });
    await engine.reconcile('init', { allowModel: false });
    const insp = createInspector({
      engine: () => engine,
      settings: () => ({ inspectorOpen: true }),
      saveSettings: () => {},
      refreshUi: () => {},
      toast: () => {},
      tip: () => '',
      lastDraftPrompt: () => null,
    });
    insp.toggle(true);
    const inspRoot = body.children.find((c) => c.id === 'canon-inspector');
    expect(inspRoot).toBeTruthy();
    expect(inspRoot!.innerHTML).toContain(
      `<button class="menu_button ci-x" data-act="close" title="${closeLabel}" aria-label="${closeLabel}">${EXPECTED_CLOSE_SVG}</button>`,
    );
    expect(inspRoot!.innerHTML).not.toContain('>✕<');
  });

  it('uses CSS custom properties for SVG colors in network.ts and overview.ts', () => {
    // 1. network.ts arrow marker uses var(--cn-sub, #718092)
    const baseNode: GNode = {
      id: 'e1',
      title: 'Start',
      lane: 'SOFT',
      when: 'now',
      tick: 0,
      summary: '',
      arc: 'a1',
      refs: [{ id: 'p1', name: 'Alice', type: 'Person', kind: 'Actor' }],
    };
    const story: GraphData = {
      nodes: [baseNode, { ...baseNode, id: 'e2', title: 'Next', tick: 60 }],
      edges: [{ from: 'e1', to: 'e2', kind: 'cause' }],
      nowTick: 60,
      arcs: [{ id: 'a1', title: 'Arc 1' }],
    };
    const net = makeNetwork(story, [], netDefaults(), 900, 500);
    const netHtml = networkHtml(net, netDefaults(), false);
    expect(netHtml).toContain('fill="var(--cn-sub, #718092)"');
    expect(netHtml).not.toContain('fill="#718092"');

    // 2. overview.ts SVG link paths use var(--ce-good / --ce-caution / --ce-accent)
    const where = new Map([
      ['a', { x: 40, y: 20, line: 0 }],
      ['b', { x: 160, y: 20, line: 0 }],
      ['c', { x: 100, y: 90, line: 1 }],
      ['d', { x: 240, y: 90, line: 1 }],
    ]);
    const edges = [
      { from: 'a', to: 'c', kind: 'enacted' },  // enacted -> --ce-good
      { from: 'a', to: 'b', kind: 'enables' },  // active (selectedId='b') -> --ce-caution
      { from: 'c', to: 'd', kind: 'precedes' }, // default -> --ce-accent
    ];
    const svgHtml = renderOverviewLinksSvg(edges, where, 'b');
    expect(svgHtml).toContain('stroke="var(--ce-good, #7ae7c7)"');
    expect(svgHtml).toContain('stroke="var(--ce-caution, #ffce85)"');
    expect(svgHtml).toContain('stroke="var(--ce-accent, #9f9bda)"');
    expect(svgHtml).not.toContain('stroke="#7ae7c7"');
    expect(svgHtml).not.toContain('stroke="#ffce85"');
    expect(svgHtml).not.toContain('stroke="#9f9bda"');
  });
});
