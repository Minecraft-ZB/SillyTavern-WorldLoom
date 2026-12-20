import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GNode, GraphData, RelationsView } from '../../src/core/ui/graph';
import {
  NETWORK_CANVAS_EDGE_THRESHOLD,
  NETWORK_CANVAS_NODE_THRESHOLD,
  edgeControlPoint,
  isIdentityEdgeKey,
  layoutNetwork,
  makeNetwork,
  netDefaults,
  networkHtml,
  shouldUseNetworkCanvas,
  type Link,
  type Network,
  type NetworkCommunityOverlay,
  type Vertex,
} from '../../src/core/ui/network';
import {
  buildSpatialIndex,
  computeLabelBox,
  computeLabelFontPx,
  computeVisibleBounds,
  estimateLabelMetrics,
  isEdgeInBounds,
  mountNetworkCanvas,
  querySpatialPoint,
  selectVisibleLabels,
  updateSpatialNode,
  type CanvasViewBox,
  type NetworkCanvasStats,
} from '../../src/core/ui/network-canvas';

// ---------------------------------------------------------------------------
// Mock Canvas 2D & Element Harness (Node-only Vitest, zero external deps)
// ---------------------------------------------------------------------------

interface DrawLog {
  clears: number;
  strokes: number;
  fills: number;
  arcs: number;
  rects: number;
  quadCurves: number;
  lineDashes: number[][];
  strokeTexts: Array<{ text: string; strokeStyle: string; x: number; y: number }>;
  fillTexts: Array<{ text: string; fillStyle: string; x: number; y: number }>;
  strokeStyles: string[];
  fillStyles: string[];
}

function createMockCtx(): { ctx: CanvasRenderingContext2D; log: DrawLog } {
  const log: DrawLog = {
    clears: 0,
    strokes: 0,
    fills: 0,
    arcs: 0,
    rects: 0,
    quadCurves: 0,
    lineDashes: [],
    strokeTexts: [],
    fillTexts: [],
    strokeStyles: [],
    fillStyles: [],
  };
  let strokeStyle = '#000';
  let fillStyle = '#000';
  const ctx: any = {
    lineWidth: 1,
    lineJoin: 'miter',
    lineCap: 'butt',
    globalAlpha: 1,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    get strokeStyle() { return strokeStyle; },
    set strokeStyle(v: string) { strokeStyle = String(v); log.strokeStyles.push(strokeStyle); },
    get fillStyle() { return fillStyle; },
    set fillStyle(v: string) { fillStyle = String(v); log.fillStyles.push(fillStyle); },
    setTransform() {},
    clearRect() { log.clears++; },
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() { log.quadCurves++; },
    arc() { log.arcs++; },
    rect() { log.rects++; },
    setLineDash(segments: number[]) { log.lineDashes.push([...segments]); },
    stroke() { log.strokes++; },
    fill() { log.fills++; },
    strokeText(text: string, x: number, y: number) { log.strokeTexts.push({ text, strokeStyle, x, y }); },
    fillText(text: string, x: number, y: number) { log.fillTexts.push({ text, fillStyle, x, y }); },
  };
  return { ctx: ctx as CanvasRenderingContext2D, log };
}

function createMockCanvas(width = 1000, height = 600) {
  const { ctx, log } = createMockCtx();
  const listeners = new Map<string, Set<EventListener>>();
  const captured = new Set<number>();
  const canvas: any = {
    width: 0,
    height: 0,
    clientWidth: width,
    clientHeight: height,
    parentElement: { clientWidth: width, clientHeight: height },
    dataset: {} as Record<string, string>,
    getContext(kind: string) { return kind === '2d' ? ctx : null; },
    getBoundingClientRect() {
      return { left: 10, top: 20, right: 10 + this.clientWidth, bottom: 20 + this.clientHeight, width: this.clientWidth, height: this.clientHeight };
    },
    setPointerCapture(id: number) { captured.add(id); },
    releasePointerCapture(id: number) { captured.delete(id); },
    hasPointerCapture(id: number) { return captured.has(id); },
    addEventListener(type: string, fn: EventListener) {
      let set = listeners.get(type);
      if (!set) { set = new Set(); listeners.set(type, set); }
      set.add(fn);
    },
    removeEventListener(type: string, fn: EventListener) {
      listeners.get(type)?.delete(fn);
    },
    dispatch(type: string, ev: Record<string, unknown> = {}) {
      const event = {
        type,
        target: canvas,
        preventDefault: vi.fn(),
        ...ev,
      };
      for (const fn of [...(listeners.get(type) || [])]) fn(event as unknown as Event);
      return event;
    },
    listenerCount() {
      let total = 0;
      for (const set of listeners.values()) total += set.size;
      return total;
    },
  };
  return { canvas: canvas as HTMLCanvasElement & typeof canvas, ctx, log };
}

function createMockWorkEl(tokens: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(tokens));
  const el: any = {
    dataset: { light: 'false' },
    _tokens: map,
  };
  return {
    workEl: el as HTMLElement,
    setTokens(next: Record<string, string>) {
      map.clear();
      for (const [k, v] of Object.entries(next)) map.set(k, v);
    },
  };
}

function makeLargeEventGraph(eventCount: number, uniquePeople = 1200, uniquePlaces = 400, uniqueOrgs = 200): GraphData {
  const nodes: GNode[] = [];
  const edges: GraphData['edges'] = [];
  const arcs = Array.from({ length: 20 }, (_, i) => ({ id: `arc_${i}`, title: `篇章_${i}` }));
  for (let i = 0; i < eventCount; i++) {
    const p1 = `p_${i % uniquePeople}`;
    const p2 = `p_${(i * 7 + 3) % uniquePeople}`;
    const place = `loc_${i % uniquePlaces}`;
    const org = `org_${i % uniqueOrgs}`;
    nodes.push({
      id: `ev_${i}`,
      title: `事件_${i}`,
      lane: i % 5 === 0 ? 'HARD' : 'SOFT',
      tick: i * 15,
      when: `D${Math.floor(i / 20)} 10:00`,
      summary: `记录 ${i}`,
      arc: arcs[i % arcs.length].id,
      status: 'occurred',
      refs: [
        { id: p1, name: `角色_${i % uniquePeople}`, type: 'Person', kind: 'Actor' },
        { id: p2, name: `角色_${(i * 7 + 3) % uniquePeople}`, type: 'Person', kind: 'Affected' },
        { id: place, name: `地点_${i % uniquePlaces}`, type: 'Place', kind: 'At' },
        ...(i % 2 === 0 ? [{ id: org, name: `组织_${i % uniqueOrgs}`, type: 'Organization' as const, kind: 'Involves' as const }] : []),
      ],
    });
    if (i > 0 && i % 2 === 0) {
      edges.push({ from: `ev_${i - 1}`, to: `ev_${i}`, kind: i % 4 === 0 ? 'cause' : 'enables' });
    }
  }
  return { nodes, edges, nowTick: eventCount * 15, arcs };
}

function makeRelationsRows(count: number, people = 320): RelationsView['rows'] {
  const rows: RelationsView['rows'] = [];
  for (let i = 0; i < count; i++) {
    const aIdx = i % people;
    const bIdx = (i * 5 + 1) % people;
    if (aIdx === bIdx) continue;
    rows.push({
      ids: [`p_${aIdx}`, `p_${bIdx}`],
      a: `人物_${aIdx}`,
      b: `人物_${bIdx}`,
      state: i % 9 === 0 ? 'later' : 'now',
      ended: i % 11 === 0,
      overlay: i % 7 === 0,
      source: i % 5 === 0 ? 'panel' : 'play',
      bond: i % 5 === 0 ? '同行者' : '宿敌',
      when: 'D1',
      ...(i === 0 ? { player: true, playerId: `p_${aIdx}` } : {}),
      ...(i === 1 ? {
        identityLink: { mode: 'same_body', secrecy: 'public', knowerNames: [], note: '同体双面', source: 'pack' },
      } : {}),
      ...(i === 2 ? {
        identityLink: { mode: 'linked_mind', secrecy: 'public', knowerNames: [], note: '共感连结', source: 'pack' },
      } : {}),
    });
  }
  return rows;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// ===========================================================================
// 1. Threshold Switching & Dual-Renderer HTML Output
// ===========================================================================
describe('Threshold switching & networkHtml dual-renderer contract', () => {
  it('switches cleanly at 240 nodes / 450 edges thresholds', () => {
    expect(NETWORK_CANVAS_NODE_THRESHOLD).toBe(240);
    expect(NETWORK_CANVAS_EDGE_THRESHOLD).toBe(450);

    expect(shouldUseNetworkCanvas(0, 0)).toBe(false);
    expect(shouldUseNetworkCanvas(240, 450)).toBe(false);
    expect(shouldUseNetworkCanvas(241, 10)).toBe(true);
    expect(shouldUseNetworkCanvas(10, 451)).toBe(true);
    expect(shouldUseNetworkCanvas(3500, 8000)).toBe(true);
  });

  it('emits SVG + data-renderer="svg" for small graphs and Canvas + data-renderer="canvas" with zero SVG elements for large graphs', () => {
    // Small graph: well below threshold -> SVG mode
    const smallG = makeLargeEventGraph(12, 10, 4, 2);
    const smallOpts = netDefaults();
    const smallNet = makeNetwork(smallG, [], smallOpts, 1000, 600);
    expect(smallNet.useCanvas).toBe(false);
    const smallHtml = networkHtml(smallNet, smallOpts, false);
    expect(smallHtml).toContain('data-renderer="svg"');
    expect(smallHtml).toContain('<svg class="cg-svg cn-svg"');
    expect(smallHtml).toContain('class="cn-node ');
    expect(smallHtml).toContain('class="cn-wire ');
    expect(smallHtml).not.toContain('<canvas class="cn-canvas"');

    // Large graph: above threshold -> Canvas mode
    const rows = makeRelationsRows(520, 280);
    const largeOpts = { ...netDefaults(), showAll: true, colorByCommunity: true };
    const largeNet = makeNetwork(null, rows, largeOpts, 1280, 760);
    expect(largeNet.useCanvas).toBe(true);
    const overlay: NetworkCommunityOverlay = {
      slotByEntity: new Map([['p_0', 0], ['p_1', 1]]),
      communityByEntity: new Map([['p_0', 'c0'], ['p_1', 'c1']]),
      hasCommunities: true,
      focused: {
        id: 'c0',
        name: '北港同盟',
        colorIndex: 0,
        memberIds: new Set(['p_0']),
      },
    };
    const largeHtml = networkHtml(largeNet, largeOpts, true, overlay);
    expect(largeHtml).toContain('data-renderer="canvas"');
    expect(largeHtml).toContain('<canvas class="cn-canvas"');
    expect(largeHtml).toContain('role="img"');
    expect(largeHtml).toContain('class="cn-comm-pill"');
    expect(largeHtml).toContain('class="cn-zoom"');
    expect(largeHtml).not.toContain('<svg');
    expect(largeHtml).not.toContain('class="cn-node');
    expect(largeHtml).not.toContain('class="cn-wire');
    expect(largeHtml).not.toContain('class="cn-wire-aura');
  });

  it('exports edgeControlPoint matching parallel curved edges and allows layoutNetwork without svg', () => {
    expect(isIdentityEdgeKey('SameBody')).toBe(true);
    expect(isIdentityEdgeKey('LinkedMind')).toBe(true);
    expect(isIdentityEdgeKey('Bond')).toBe(false);

    const a: Vertex = { id: 'entity:a', title: 'A', kind: 'Person', degree: 2, x: 100, y: 200, radius: 16 };
    const b: Vertex = { id: 'entity:b', title: 'B', kind: 'Person', degree: 2, x: 300, y: 200, radius: 16 };
    const straight: Link = { a, b, key: 'Bond', directed: false, curve: 0 };
    const curved: Link = { a, b, key: 'SameBody', directed: false, curve: 18 };
    expect(edgeControlPoint(straight)).toBeNull();
    const ctrl = edgeControlPoint(curved);
    expect(ctrl).not.toBeNull();
    expect(ctrl!.cx).toBeCloseTo(200, 5);
    expect(ctrl!.cy).toBeCloseTo(218, 5);

    const rows = makeRelationsRows(500, 260);
    const net = makeNetwork(null, rows, { ...netDefaults(), showAll: true }, 1000, 600);
    expect(() => layoutNetwork(net, '', 800, 500, null)).not.toThrow();
    expect(() => layoutNetwork(net, '', 900, 550)).not.toThrow();
    expect(net.width).toBeGreaterThanOrEqual(900);
    expect(net.height).toBeGreaterThanOrEqual(550);
  });
});

// ===========================================================================
// 2. Spatial Hash Grid O(1) Hit Testing
// ===========================================================================
describe('Spatial hash index hit testing & live node drag update', () => {
  it('finds exact center, padded hits, misses empty space, and updates incrementally on drag', () => {
    const nodes: Vertex[] = [
      { id: 'n0', title: 'Zero', kind: 'Person', degree: 4, x: 100, y: 100, radius: 16 },
      { id: 'n1', title: 'One', kind: 'Event', degree: 2, x: 420, y: 310, radius: 14 },
      { id: 'n2', title: 'Two', kind: 'Place', degree: 3, x: 120, y: 100, radius: 16 },
    ];
    const index = buildSpatialIndex(nodes, 160, 8);

    // Exact center hits
    expect(querySpatialPoint(index, 100, 100)).toBe(0);
    expect(querySpatialPoint(index, 420, 310)).toBe(1);

    // Hit within radius + hitPad (14 + 8 = 22)
    expect(querySpatialPoint(index, 420 + 21, 310)).toBe(1);
    expect(querySpatialPoint(index, 420 + 25, 310)).toBe(-1);

    // Extra padding widens reach cleanly across cell boundaries
    expect(querySpatialPoint(index, 420 + 30, 310, 12)).toBe(1);

    // Empty space miss
    expect(querySpatialPoint(index, 999, 999)).toBe(-1);

    // Overlapping pair: closest center wins
    expect(querySpatialPoint(index, 118, 100)).toBe(2);
    expect(querySpatialPoint(index, 103, 100)).toBe(0);

    // Incremental drag update across multiple cells
    nodes[1].x = 1240;
    nodes[1].y = 880;
    updateSpatialNode(index, 1);
    expect(querySpatialPoint(index, 420, 310)).toBe(-1);
    expect(querySpatialPoint(index, 1240, 880)).toBe(1);
  });
});

// ===========================================================================
// 3. Viewport Culling
// ===========================================================================
describe('Viewport culling helpers', () => {
  it('culls off-screen edges while keeping visible, viewport-crossing, and curved edges', () => {
    const bounds = computeVisibleBounds({ x: 100, y: 100, w: 400, h: 300 }, 20);
    expect(bounds).toEqual({ minX: 80, maxX: 520, minY: 80, maxY: 420 });

    const mk = (id: string, x: number, y: number): Vertex => ({ id, title: id, kind: 'Event', degree: 1, x, y, radius: 12 });

    // Completely off-screen left
    const offLeft: Link = { a: mk('a', -200, 150), b: mk('b', 10, 200), key: 'Bond', directed: false };
    expect(isEdgeInBounds(offLeft, bounds)).toBe(false);

    // Completely off-screen bottom
    const offBottom: Link = { a: mk('a', 150, 600), b: mk('b', 300, 800), key: 'Bond', directed: false };
    expect(isEdgeInBounds(offBottom, bounds)).toBe(false);

    // Endpoint inside
    const inside: Link = { a: mk('a', 200, 200), b: mk('b', 900, 900), key: 'Bond', directed: false };
    expect(isEdgeInBounds(inside, bounds)).toBe(true);

    // Both endpoints outside, segment spans across viewport
    const spanning: Link = { a: mk('a', 0, 250), b: mk('b', 700, 250), key: 'Bond', directed: false };
    expect(isEdgeInBounds(spanning, bounds)).toBe(true);

    // Both endpoints slightly above bounds, but Bézier control point arcs into bounds
    const curvedIn: Link = { a: mk('a', 200, 60), b: mk('b', 400, 60), key: 'SameBody', directed: false, curve: 40 };
    expect(isEdgeInBounds(curvedIn, bounds)).toBe(true);
  });
});

// ===========================================================================
// 4. LOD Label Selection & Screen-Space Collision Deduplication
// ===========================================================================
describe('LOD label selection', () => {
  function makeClusterNodes(count: number): Vertex[] {
    return Array.from({ length: count }, (_, i) => ({
      id: `v_${i}`,
      title: `节点_${i}`,
      kind: 'Person' as const,
      degree: (i * 13) % 50,
      x: (i % 20) * 140,
      y: Math.floor(i / 20) * 140,
      radius: 16,
      ...(i === 5 ? { player: true } : {}),
    }));
  }

  it('shows only selected & hovered labels when labels=false', () => {
    const nodes = makeClusterNodes(40);
    const allIdx = nodes.map((_, i) => i);
    const vb: CanvasViewBox = { x: -50, y: -50, w: 1200, h: 800 };

    expect(selectVisibleLabels({
      nodes, visibleIndices: allIdx, vb, canvasWidth: 1000, canvasHeight: 600,
      labels: false, selectedVertex: -1, hoveredVertex: -1,
    })).toEqual([]);

    expect(selectVisibleLabels({
      nodes, visibleIndices: allIdx, vb, canvasWidth: 1000, canvasHeight: 600,
      labels: false, selectedVertex: 3, hoveredVertex: 7,
    })).toEqual([7, 3]);

    // Deduplicates when selected === hovered
    expect(selectVisibleLabels({
      nodes, visibleIndices: allIdx, vb, canvasWidth: 1000, canvasHeight: 600,
      labels: false, selectedVertex: 3, hoveredVertex: 3,
    })).toEqual([3]);
  });

  it('caps & prioritizes hubs when zoomed far out (scale < 0.28) and shows more non-overlapping labels when zoomed in', () => {
    const nodes = makeClusterNodes(200);
    const allIdx = nodes.map((_, i) => i);

    // Zoomed far out: scale = 1000 / 5000 = 0.2 < 0.28
    const farLabels = selectVisibleLabels({
      nodes,
      visibleIndices: allIdx,
      vb: { x: -200, y: -200, w: 5000, h: 3000 },
      canvasWidth: 1000,
      canvasHeight: 600,
      labels: true,
      selectedVertex: 2,
      hoveredVertex: 1,
    });
    expect(farLabels.length).toBeGreaterThan(0);
    expect(farLabels.length).toBeLessThanOrEqual(28);
    expect(farLabels[0]).toBe(1); // hovered first
    expect(farLabels[1]).toBe(2); // selected second
    expect(farLabels).toContain(5); // player prioritized

    // Overlapping vertices at identical coords get deduplicated to 1 label (except forced selected/hovered)
    const stacked: Vertex[] = Array.from({ length: 12 }, (_, i) => ({
      id: `s_${i}`, title: `叠_${i}`, kind: 'Event', degree: 12 - i, x: 500, y: 500, radius: 14,
    }));
    const deduped = selectVisibleLabels({
      nodes: stacked,
      visibleIndices: stacked.map((_, i) => i),
      vb: { x: 0, y: 0, w: 1000, h: 600 },
      canvasWidth: 1000,
      canvasHeight: 600,
      labels: true,
      selectedVertex: -1,
      hoveredVertex: -1,
    });
    expect(deduped).toEqual([0]); // only highest-degree node wins the shared cell

    // Zoomed in: scale = 1000 / 900 = 1.11 >= 0.72 -> far more labels visible than zoomed-out cap
    const spreadNodes: Vertex[] = Array.from({ length: 140 }, (_, i) => ({
      id: `z_${i}`,
      title: `近_${i}`,
      kind: 'Person',
      degree: 140 - i,
      x: (i % 14) * 90,
      y: Math.floor(i / 14) * 55,
      radius: 14,
    }));
    const tightLabels = selectVisibleLabels({
      nodes: spreadNodes,
      visibleIndices: spreadNodes.map((_, i) => i),
      vb: { x: -20, y: -20, w: 1300, h: 780 },
      canvasWidth: 1200,
      canvasHeight: 720,
      labels: true,
      selectedVertex: -1,
      hoveredVertex: -1,
    });
    expect(tightLabels.length).toBeGreaterThan(40);
    expect(tightLabels.length).toBeLessThanOrEqual(220);
  });

  it('enforces narrow 390x539 overview cap <= 12, zero screen-space AABB overlaps, and zero left/right clipping', () => {
    const cw = 390;
    const ch = 539;
    const vb: CanvasViewBox = { x: 0, y: 0, w: 4800, h: 6634 }; // scale ≈ 0.08125 < 0.28
    const scale = cw / vb.w;
    const basePx = computeLabelFontPx(scale);

    // Pure width/height metric sanity (CJK vs ASCII, min width 48, height basePx + 10)
    const shortAscii = estimateLabelMetrics('A1', 12);
    expect(shortAscii.width).toBe(48);
    expect(shortAscii.height).toBe(22);
    const cjkTitle = estimateLabelMetrics('第11篇·渡口盐仓巡防全录', 12);
    expect(cjkTitle.width).toBeGreaterThan(100);
    expect(cjkTitle.height).toBe(22);

    // Dense mobile cluster with long Chinese labels, edge-hugging nodes & cross-cell neighbors
    const sampleTitles = [
      '第8篇·盐仓巡防实录',
      '第11篇·渡口密议录',
      '云梯巡守017',
      '赤岩巡守019',
      '沙洲巡守011',
      '钟楼协约9',
      '石阶巡守015',
      '北港协约1',
    ];
    const nodes: Vertex[] = [];
    // Edge-hugging nodes near x=0 and x=4780 (would clip left/right if unguarded)
    for (let i = 0; i < 16; i++) {
      nodes.push({
        id: `edge_l_${i}`,
        title: sampleTitles[i % sampleTitles.length],
        kind: 'Person',
        degree: 90 - i,
        x: 60 + (i % 3) * 80,
        y: 300 + i * 360,
        radius: 16,
      });
      nodes.push({
        id: `edge_r_${i}`,
        title: sampleTitles[(i + 2) % sampleTitles.length],
        kind: 'Arc',
        degree: 88 - i,
        x: 4720 - (i % 3) * 80,
        y: 300 + i * 360,
        radius: 16,
      });
    }
    // Dense interior nodes spanning entire 390x539 canvas
    for (let i = 0; i < 180; i++) {
      nodes.push({
        id: `mid_${i}`,
        title: sampleTitles[i % sampleTitles.length],
        kind: i % 2 === 0 ? 'Person' : 'Arc',
        degree: 60 - (i % 45),
        x: 300 + (i % 15) * 290,
        y: 250 + Math.floor(i / 15) * 480,
        radius: 16,
      });
    }

    const picked = selectVisibleLabels({
      nodes,
      visibleIndices: nodes.map((_, i) => i),
      vb,
      canvasWidth: cw,
      canvasHeight: ch,
      labels: true,
      selectedVertex: -1,
      hoveredVertex: -1,
    });

    expect(picked.length).toBeGreaterThan(0);
    expect(picked.length).toBeLessThanOrEqual(12);

    const boxes = picked.map((idx) => computeLabelBox(nodes[idx], vb, cw, basePx));
    for (const box of boxes) {
      // Zero left/right/top/bottom clipping
      expect(box.x0).toBeGreaterThanOrEqual(8);
      expect(box.x1).toBeLessThanOrEqual(cw - 8);
      expect(box.y0).toBeGreaterThanOrEqual(6);
      expect(box.y1).toBeLessThanOrEqual(ch - 6);
    }

    // Zero AABB overlap between any pair of accepted labels
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        const intersects = a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
        expect(intersects).toBe(false);
      }
    }

    // Cross-grid-boundary pair on 1440px desktop overview (e.g. 云梯巡守017 / 赤岩巡守019 touching)
    const desktopNodes: Vertex[] = [
      { id: 'h1', title: '云梯巡守017', kind: 'Person', degree: 40, x: 1080, y: 2000, radius: 16 },
      { id: 'h2', title: '赤岩巡守019', kind: 'Person', degree: 38, x: 1150, y: 2000, radius: 16 },
    ];
    const desktopPicked = selectVisibleLabels({
      nodes: desktopNodes,
      visibleIndices: [0, 1],
      vb: { x: 0, y: 0, w: 14400, h: 8600 }, // scale = 0.1 -> screen dx = 7px, crosses cell boundary
      canvasWidth: 1440,
      canvasHeight: 860,
      labels: true,
      selectedVertex: -1,
      hoveredVertex: -1,
    });
    expect(desktopPicked).toEqual([0]);
  });
});

// ===========================================================================
// 5. mountNetworkCanvas Full Lifecycle, Theme Switch, Coalescing & Gestures
// ===========================================================================
describe('mountNetworkCanvas lifecycle, camera, theme switching & pointer gestures', () => {
  it('supports fit, cursor-centered zoom, centerVertex, centerCommunity, dark/light theme sampling, rAF coalescing & clean destroy', () => {
    const rafQueue = new Map<number, FrameRequestCallback>();
    let nextRafId = 1;
    const cancelledIds: number[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      cancelledIds.push(id);
      rafQueue.delete(id);
    });
    vi.stubGlobal('window', { devicePixelRatio: 3 });

    const { workEl, setTokens } = createMockWorkEl({
      '--cn-bg': '#101219',
      '--cn-pane': '#171a24',
      '--cn-text': '#f3f5fc',
      '--cn-on': '#b8b5ff',
      '--cn-comm-0': '#38b2ac',
    });
    vi.stubGlobal('getComputedStyle', (el: any) => ({
      getPropertyValue: (k: string) => el?._tokens?.get(k) ?? '',
    }));

    const rows = makeRelationsRows(480, 260);
    const net = makeNetwork(null, rows, { ...netDefaults(), showAll: true }, 1000, 600);
    const { canvas, log } = createMockCanvas(1000, 600);
    const onSelectVertex = vi.fn();
    const onClearSelection = vi.fn();
    const onViewBoxChange = vi.fn();
    const onHoverChange = vi.fn();
    const onDragEnd = vi.fn();

    const overlay: NetworkCommunityOverlay = {
      slotByEntity: new Map([['p_0', 0], ['p_1', 0], ['p_2', 1]]),
      communityByEntity: new Map([['p_0', 'c0'], ['p_1', 'c0'], ['p_2', 'c1']]),
      hasCommunities: true,
      focused: {
        id: 'c0',
        name: '北港',
        colorIndex: 0,
        memberIds: new Set(['p_0', 'p_1']),
        bridgeKindByPair: new Map([['p_0|p_2', 'conflict']]),
      },
    };

    const ctrl = mountNetworkCanvas(
      canvas,
      workEl,
      net,
      {
        selectedVertex: -1,
        hoveredVertex: -1,
        labels: true,
        light: false,
        colorByCommunity: true,
        people: true,
        communityOverlay: overlay,
      },
      { onSelectVertex, onClearSelection, onViewBoxChange, onHoverChange, onDragEnd },
    );

    // HiDPI capped at 2x (1000*2 = 2000, 600*2 = 1200) and immediate first paint
    expect(canvas.width).toBe(2000);
    expect(canvas.height).toBe(1200);
    expect(ctrl.getStats().renderCount).toBe(1);
    expect(log.clears).toBe(1);
    expect(((canvas as any).__cnStats() as NetworkCanvasStats).renderCount).toBe(1);
    expect(log.strokeStyles).toContain('#101219');

    // Cursor-centered zoom preserves world point under cursor
    const vbBefore = ctrl.getViewBox();
    const clientX = 310; // rect.left=10 -> sx=300
    const clientY = 220; // rect.top=20 -> sy=200
    const worldBeforeX = vbBefore.x + (300 / 1000) * vbBefore.w;
    const worldBeforeY = vbBefore.y + (200 / 600) * vbBefore.h;
    const vbAfter = ctrl.zoom(0.5, clientX, clientY);
    const worldAfterX = vbAfter.x + (300 / 1000) * vbAfter.w;
    const worldAfterY = vbAfter.y + (200 / 600) * vbAfter.h;
    expect(worldAfterX).toBeCloseTo(worldBeforeX, 4);
    expect(worldAfterY).toBeCloseTo(worldBeforeY, 4);

    // Invalid zoom factors are safely ignored
    expect(ctrl.zoom(0)).toEqual(vbAfter);
    expect(ctrl.zoom(Number.NaN)).toEqual(vbAfter);
    expect(ctrl.zoom(-2)).toEqual(vbAfter);

    // rAF coalescing: multiple state/camera updates queue only 1 pending rAF
    ctrl.centerVertex(0);
    ctrl.updateState({ selectedVertex: 0 });
    ctrl.centerCommunity(new Set(['p_0', 'p_1']));
    expect(rafQueue.size).toBe(1);
    const [pendingId, pendingCb] = [...rafQueue.entries()][0];
    rafQueue.delete(pendingId);
    pendingCb(performance.now());
    expect(ctrl.getStats().renderCount).toBe(2);

    // Viewport culling works when zoomed tightly onto a single vertex
    ctrl.centerVertex(0);
    ctrl.zoom(0.35);
    ctrl.renderNow();
    expect(ctrl.getStats().culledNodes).toBeGreaterThan(0);
    expect(ctrl.getStats().drawnNodes).toBeLessThan(net.nodes.length);

    // Dark -> Light live theme switch updates sampled CSS vars
    setTokens({
      '--cn-bg': '#f9fafb',
      '--cn-pane': '#ffffff',
      '--cn-text': '#202b3b',
      '--cn-on': '#007d70',
      '--cn-comm-0': '#0d7a74',
    });
    log.strokeStyles.length = 0;
    ctrl.updateState({ light: true, selectedVertex: 0 });
    ctrl.refreshTheme();
    ctrl.renderNow();
    expect(log.strokeStyles).toContain('#f9fafb');
    expect(log.fillStyles).toContain('#007d70');

    // Pointer click on node 0 -> onSelectVertex(0)
    const vbNow = ctrl.getViewBox();
    const v0 = net.nodes[0];
    const v0ClientX = 10 + ((v0.x - vbNow.x) / vbNow.w) * 1000;
    const v0ClientY = 20 + ((v0.y - vbNow.y) / vbNow.h) * 600;

    // Hover mouse move -> onHoverChange(0) & dataset.hover='true'
    canvas.dispatch('pointermove', { pointerId: 1, pointerType: 'mouse', buttons: 0, clientX: v0ClientX, clientY: v0ClientY });
    expect(onHoverChange).toHaveBeenCalledWith(0);
    expect(canvas.dataset.hover).toBe('true');

    // Click (<5px movement) -> onSelectVertex(0)
    canvas.dispatch('pointerdown', { pointerId: 1, button: 0, clientX: v0ClientX, clientY: v0ClientY });
    canvas.dispatch('pointerup', { pointerId: 1, button: 0, clientX: v0ClientX + 1, clientY: v0ClientY + 1 });
    expect(onSelectVertex).toHaveBeenCalledWith(0);

    // Live drag of node 0 (>5px) moves vertex & fires onDragEnd
    const oldX = v0.x;
    const oldY = v0.y;
    canvas.dispatch('pointerdown', { pointerId: 2, button: 0, clientX: v0ClientX, clientY: v0ClientY });
    canvas.dispatch('pointermove', { pointerId: 2, button: 0, clientX: v0ClientX + 40, clientY: v0ClientY + 25 });
    expect(canvas.dataset.dragging).toBe('true');
    canvas.dispatch('pointerup', { pointerId: 2, button: 0, clientX: v0ClientX + 40, clientY: v0ClientY + 25 });
    expect(v0.x).not.toBeCloseTo(oldX, 2);
    expect(v0.y).not.toBeCloseTo(oldY, 2);
    expect(onDragEnd).toHaveBeenCalledWith(0);
    expect(ctrl.hitTestWorld(v0.x, v0.y)).toBe(0);

    // Click on guaranteed empty far corner -> onClearSelection
    ctrl.setViewBox({ x: -5000, y: -5000, w: 800, h: 500 });
    canvas.dispatch('pointerdown', { pointerId: 3, button: 0, clientX: 50, clientY: 50 });
    canvas.dispatch('pointerup', { pointerId: 3, button: 0, clientX: 50, clientY: 50 });
    expect(onClearSelection).toHaveBeenCalledTimes(1);

    // Wheel zoom around cursor
    const vbBeforeWheel = ctrl.getViewBox();
    const wheelEv = canvas.dispatch('wheel', { deltaY: -120, deltaX: 0, shiftKey: false, clientX: 510, clientY: 320 });
    expect(wheelEv.preventDefault).toHaveBeenCalled();
    expect(ctrl.getViewBox().w).toBeLessThan(vbBeforeWheel.w);

    // 2-finger touch pinch zoom-in (spread fingers apart -> smaller viewBox width)
    const vbBeforePinch = ctrl.getViewBox();
    canvas.dispatch('pointerdown', { pointerId: 10, pointerType: 'touch', button: 0, clientX: 400, clientY: 300 });
    canvas.dispatch('pointerdown', { pointerId: 11, pointerType: 'touch', button: 0, clientX: 500, clientY: 300 });
    canvas.dispatch('pointermove', { pointerId: 11, pointerType: 'touch', button: 0, clientX: 600, clientY: 300 });
    expect(ctrl.getViewBox().w).toBeLessThan(vbBeforePinch.w);
    canvas.dispatch('pointerup', { pointerId: 10, pointerType: 'touch', button: 0, clientX: 400, clientY: 300 });
    canvas.dispatch('pointerup', { pointerId: 11, pointerType: 'touch', button: 0, clientX: 600, clientY: 300 });

    // Destroy cancels pending rAF, removes ALL listeners & clears __cnStats
    expect(rafQueue.size).toBe(1);
    const idBeforeDestroy = [...rafQueue.keys()][0];
    expect(canvas.listenerCount()).toBeGreaterThan(0);
    ctrl.destroy();
    expect(cancelledIds).toContain(idBeforeDestroy);
    expect(canvas.listenerCount()).toBe(0);
    expect((canvas as any).__cnStats).toBeUndefined();
  });
});

// ===========================================================================
// 6. Scale & Performance Sanity (1,800 Events -> 3,500+ Nodes / 8,000+ Edges)
// ===========================================================================
describe('Large-scale performance benchmark (3,500+ nodes / 8,000+ edges)', () => {
  it('builds network, emits < 15 KB canvas HTML, indexes spatial grid, and renders full frame rapidly', () => {
    const hugeG = makeLargeEventGraph(1800, 1200, 400, 200);
    const opts = { ...netDefaults(), showAll: true };

    const tNet0 = performance.now();
    const net = makeNetwork(hugeG, [], opts, 1440, 860);
    const netMs = performance.now() - tNet0;

    expect(net.nodes.length).toBeGreaterThanOrEqual(3500);
    expect(net.edges.length).toBeGreaterThanOrEqual(8000);
    expect(net.useCanvas).toBe(true);
    expect(netMs).toBeLessThan(2000);

    // HTML creation skips all SVG DOM strings -> tiny payload (< 15 KB) & instant (< 20 ms)
    const tHtml0 = performance.now();
    const html = networkHtml(net, opts, false);
    const htmlMs = performance.now() - tHtml0;
    expect(html.length).toBeLessThan(15 * 1024);
    expect(htmlMs).toBeLessThan(50);
    expect(html).toContain('data-renderer="canvas"');
    expect(html).toContain('<canvas class="cn-canvas"');
    expect(html).not.toContain('cn-node');

    // Spatial index build + 1,000 O(1) queries
    const tSp0 = performance.now();
    const idx = buildSpatialIndex(net.nodes, 160, 8);
    const spBuildMs = performance.now() - tSp0;
    const tQ0 = performance.now();
    for (let i = 0; i < 1000; i++) {
      const v = net.nodes[(i * 7) % net.nodes.length];
      expect(querySpatialPoint(idx, v.x, v.y)).toBeGreaterThanOrEqual(0);
    }
    const spQueryMs = performance.now() - tQ0;
    expect(spBuildMs).toBeLessThan(100);
    expect(spQueryMs).toBeLessThan(100);

    // Full canvas frame render timing with mock 2D context
    const { canvas } = createMockCanvas(1440, 860);
    const { workEl } = createMockWorkEl();
    const ctrl = mountNetworkCanvas(
      canvas,
      workEl,
      net,
      {
        selectedVertex: 0,
        hoveredVertex: -1,
        labels: true,
        light: false,
        colorByCommunity: false,
        people: false,
      },
      {
        onSelectVertex: () => {},
        onClearSelection: () => {},
        onViewBoxChange: () => {},
      },
    );
    const firstStats = ctrl.getStats();
    expect(firstStats.drawnNodes).toBeGreaterThan(0);
    expect(firstStats.drawnEdges).toBeGreaterThan(0);
    expect(firstStats.drawnLabels).toBeLessThanOrEqual(28); // far-out LOD cap keeps overview clean!
    expect(firstStats.lastFrameMs).toBeLessThan(50);
    ctrl.destroy();
  });

  it('skips non-empty setLineDash & Bézier curves on background edges in fastLod, uses rect for micro-dots, and cleans up settleTimer on destroy', () => {
    vi.useFakeTimers();
    const rafQueue = new Map<number, FrameRequestCallback>();
    let nextRafId = 1;
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      rafQueue.delete(id);
    });

    const flushRaf = () => {
      const batch = [...rafQueue.entries()];
      rafQueue.clear();
      for (const [, cb] of batch) cb(performance.now());
    };

    // Build a synthetic network with dashed background edges, short <2.5px edges, causal edges & M15 edges
    const nodes: Vertex[] = Array.from({ length: 120 }, (_, i) => ({
      id: `entity:n_${i}`,
      title: `角色_${i}`,
      kind: 'Person' as const,
      degree: 10,
      x: (i % 12) * 320 + 200,
      y: Math.floor(i / 12) * 260 + 200,
      radius: 14,
    }));
    // Add an ultra-close neighbor pair (world distance 10 -> at scale=0.1, screen length = 1px < 2.5px)
    nodes.push({ id: 'entity:tiny_a', title: '微点甲', kind: 'Person', degree: 1, x: 500, y: 500, radius: 14 });
    nodes.push({ id: 'entity:tiny_b', title: '微点乙', kind: 'Person', degree: 1, x: 510, y: 500, radius: 14 });

    const edges: Link[] = [];
    const bgKeys = ['Part', 'Involves', 'Affected', 'PackBase', 'Shared', 'Neutral'];
    for (let i = 0; i < 2700; i++) {
      const a = nodes[i % 100];
      const b = nodes[(i * 7 + 13) % 100];
      if (a === b) continue;
      edges.push({ a, b, key: bgKeys[i % bgKeys.length], directed: false, curve: i % 5 === 0 ? 18 : 0 });
    }
    for (let i = 0; i < 120; i++) {
      edges.push({ a: nodes[i % 100], b: nodes[(i + 1) % 100], key: 'g_rel_cause', directed: true, curve: 0 });
    }
    const tinyEdge: Link = { a: nodes[120], b: nodes[121], key: 'g_rel_cause', directed: false };
    edges.push(tinyEdge);

    const net: Network = {
      nodes,
      edges,
      kinds: new Map([['Person', nodes.length]]),
      types: new Map([['Part', 450], ['g_rel_cause', 121]]),
      width: 4600,
      height: 3200,
      compact: false,
      page: 0,
      pages: 1,
      total: nodes.length,
      size: nodes.length,
      showAll: true,
      largeGraph: true,
      hugeGraph: true,
      useCanvas: true,
    };

    const { canvas, log } = createMockCanvas(1000, 600);
    const { workEl } = createMockWorkEl();
    const ctrl = mountNetworkCanvas(
      canvas,
      workEl,
      net,
      {
        selectedVertex: -1,
        hoveredVertex: -1,
        labels: false,
        light: false,
        colorByCommunity: false,
        people: false,
      },
      {
        onSelectVertex: () => {},
        onClearSelection: () => {},
        onViewBoxChange: () => {},
      },
    );

    // 1. fastLod (scale = 1000 / 4000 = 0.25 < 0.32): ordinary background edges MUST NOT use non-empty setLineDash or quadraticCurveTo
    log.lineDashes.length = 0;
    log.quadCurves = 0;
    log.rects = 0;
    log.arcs = 0;
    ctrl.setViewBox({ x: 0, y: 0, w: 4000, h: 2400 });
    ctrl.renderNow(); // explicit renderNow paints full non-degraded fastLod frame
    expect(log.lineDashes.length).toBeGreaterThan(0);
    expect(log.lineDashes.every((d) => d.length === 0)).toBe(true);
    expect(log.quadCurves).toBe(0);
    // At scale=0.25, r*scale = 3.5 >= 2.0 -> exact circles (arc), not micro-dot rects
    expect(log.arcs).toBeGreaterThan(0);
    expect(log.rects).toBe(0);

    // 2. Micro-dot fast path & short-edge skip at scale = 0.1 (r * scale = 1.4 < 2.0)
    log.lineDashes.length = 0;
    log.rects = 0;
    log.arcs = 0;
    ctrl.setViewBox({ x: -1000, y: -1000, w: 10000, h: 6000 });
    ctrl.renderNow();
    const fullOverviewEdges = ctrl.getStats().drawnEdges;
    expect(log.lineDashes.every((d) => d.length === 0)).toBe(true);
    expect(log.rects).toBeGreaterThan(0);
    expect(log.arcs).toBe(0);
    // Tiny <2.5px edge skipped in fastLod
    expect(fullOverviewEdges).toBeLessThan(edges.length);

    // 3. Interactive transient degrade during high-frequency wheel/setViewBox at scale < 0.22 + 110ms settle redraw
    ctrl.setViewBox({ x: -950, y: -1000, w: 10000, h: 6000 }); // marks interacting = true & queues rAF
    flushRaf();
    const degradedEdges = ctrl.getStats().drawnEdges;
    expect(degradedEdges).toBeGreaterThan(0); // keeps causal edges
    expect(degradedEdges).toBeLessThan(fullOverviewEdges * 0.5); // skips bulk background web

    // After 110ms settle, full background edges are automatically redrawn
    vi.advanceTimersByTime(115);
    flushRaf();
    expect(ctrl.getStats().drawnEdges).toBe(fullOverviewEdges);

    // 4. Zoomed in (scale = 0.5 >= 0.32): dashed background edges & Bézier curves restore normally
    log.lineDashes.length = 0;
    log.quadCurves = 0;
    ctrl.setViewBox({ x: 0, y: 0, w: 2000, h: 1200 });
    ctrl.renderNow();
    expect(log.lineDashes.some((d) => d.length > 0)).toBe(true);
    expect(log.quadCurves).toBeGreaterThan(0);

    // 5. Pending settleTimer is cleanly cleared on destroy() without firing or throwing
    ctrl.setViewBox({ x: -900, y: -1000, w: 10000, h: 6000 });
    const rendersBeforeDestroy = ctrl.getStats().renderCount;
    ctrl.destroy();
    expect(() => vi.advanceTimersByTime(500)).not.toThrow();
    expect(rafQueue.size).toBe(0);
    expect(ctrl.getStats().renderCount).toBe(rendersBeforeDestroy);
  });
});
