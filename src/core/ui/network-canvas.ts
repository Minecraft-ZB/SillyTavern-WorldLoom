// Pure HTML5 Canvas 2D renderer for large WorldLoom causal & relationship networks.
// Zero third-party deps, zero host globals. Designed for 60 FPS (<16 ms/frame) on 3,500+ nodes / 8,000+ edges.
import { neutralBond } from '../runtime/relationship-map';
import { t } from './i18n';
import {
  communityPairKey,
  edgeControlPoint,
  isIdentityEdgeKey,
  vertexEntityId,
  type Kind,
  type Link,
  type Network,
  type NetworkCommunityOverlay,
  type Vertex,
} from './network';

export interface CanvasViewBox { x: number; y: number; w: number; h: number }

export interface NetworkCanvasState {
  selectedVertex: number;        // -1 when none
  hoveredVertex: number;         // -1 when none
  labels: boolean;
  light: boolean;
  colorByCommunity: boolean;
  people: boolean;
  communityOverlay?: NetworkCommunityOverlay;
}

export interface NetworkCanvasCallbacks {
  onSelectVertex: (index: number) => void;
  onClearSelection: () => void;
  onViewBoxChange: (vb: CanvasViewBox) => void;
  onHoverChange?: (index: number) => void;
  onDragEnd?: (index: number) => void;
}

export interface NetworkCanvasStats {
  lastFrameMs: number;
  renderCount: number;
  culledNodes: number;
  drawnNodes: number;
  drawnEdges: number;
  drawnLabels: number;
}

export interface NetworkCanvasController {
  setViewBox(vb: CanvasViewBox): void;
  getViewBox(): CanvasViewBox;
  fit(): CanvasViewBox;
  zoom(factor: number, clientX?: number, clientY?: number): CanvasViewBox;
  centerVertex(index: number): CanvasViewBox;
  centerCommunity(memberIds: ReadonlySet<string>): CanvasViewBox;
  updateState(patch: Partial<NetworkCanvasState>): void;
  refreshTheme(): void;
  syncLayout(): void;
  resize(): void;
  renderNow(): void;
  hitTestWorld(wx: number, wy: number): number;
  getStats(): NetworkCanvasStats;
  destroy(): void;
}

// ---------------------------------------------------------------------------
// Pure testable helpers: Spatial Hash Index, Viewport Culling & LOD Labels
// ---------------------------------------------------------------------------

export interface SpatialCellSpan {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export interface SpatialIndex {
  cellSize: number;
  invCellSize: number;
  hitPad: number;
  buckets: Map<number, number[]>;
  nodeCells: SpatialCellSpan[];
  nodes: Vertex[];
}

export interface VisibleBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface LabelSelectionParams {
  nodes: Vertex[];
  visibleIndices: number[];
  vb: CanvasViewBox;
  canvasWidth: number;
  canvasHeight: number;
  labels: boolean;
  selectedVertex: number;
  hoveredVertex: number;
  focusedMemberSet?: ReadonlySet<number> | null;
  dimmedSet?: ReadonlySet<number> | null;
  shortTitles?: readonly string[] | null;
  compact?: boolean;
  hugeGraph?: boolean;
}

export interface LabelBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  width: number;
  height: number;
}

const CELL_OFFSET = 32768;
const CELL_STRIDE = 65536;

function spatialKey(gx: number, gy: number): number {
  return (gx + CELL_OFFSET) * CELL_STRIDE + (gy + CELL_OFFSET);
}

function spanForNode(v: Vertex, invCellSize: number, hitPad: number): SpatialCellSpan {
  const r = (v.radius || 14) + hitPad;
  return {
    x0: Math.floor((v.x - r) * invCellSize),
    x1: Math.floor((v.x + r) * invCellSize),
    y0: Math.floor((v.y - r) * invCellSize),
    y1: Math.floor((v.y + r) * invCellSize),
  };
}

function insertSpan(buckets: Map<number, number[]>, nodeIdx: number, span: SpatialCellSpan): void {
  for (let gx = span.x0; gx <= span.x1; gx++) {
    for (let gy = span.y0; gy <= span.y1; gy++) {
      const k = spatialKey(gx, gy);
      let bucket = buckets.get(k);
      if (!bucket) {
        bucket = [];
        buckets.set(k, bucket);
      }
      bucket.push(nodeIdx);
    }
  }
}

function removeSpan(buckets: Map<number, number[]>, nodeIdx: number, span: SpatialCellSpan): void {
  for (let gx = span.x0; gx <= span.x1; gx++) {
    for (let gy = span.y0; gy <= span.y1; gy++) {
      const k = spatialKey(gx, gy);
      const bucket = buckets.get(k);
      if (!bucket) continue;
      const pos = bucket.indexOf(nodeIdx);
      if (pos >= 0) {
        const last = bucket.pop()!;
        if (pos < bucket.length) bucket[pos] = last;
        if (bucket.length === 0) buckets.delete(k);
      }
    }
  }
}

/** Build an O(1)-lookup fixed-cell spatial hash grid covering every vertex's hit radius. */
export function buildSpatialIndex(nodes: Vertex[], cellSize = 160, hitPad = 8): SpatialIndex {
  const cs = Math.max(24, Number.isFinite(cellSize) ? cellSize : 160);
  const invCellSize = 1 / cs;
  const pad = Math.max(0, Number.isFinite(hitPad) ? hitPad : 8);
  const buckets = new Map<number, number[]>();
  const nodeCells: SpatialCellSpan[] = new Array(nodes.length);
  for (let i = 0; i < nodes.length; i++) {
    const span = spanForNode(nodes[i], invCellSize, pad);
    nodeCells[i] = span;
    insertSpan(buckets, i, span);
  }
  return { cellSize: cs, invCellSize, hitPad: pad, buckets, nodeCells, nodes };
}

/** Incrementally re-index a single vertex after live node dragging (O(1)). */
export function updateSpatialNode(index: SpatialIndex, nodeIdx: number): void {
  const v = index.nodes[nodeIdx];
  if (!v) return;
  const prev = index.nodeCells[nodeIdx];
  const next = spanForNode(v, index.invCellSize, index.hitPad);
  if (prev && prev.x0 === next.x0 && prev.x1 === next.x1 && prev.y0 === next.y0 && prev.y1 === next.y1) {
    return;
  }
  if (prev) removeSpan(index.buckets, nodeIdx, prev);
  index.nodeCells[nodeIdx] = next;
  insertSpan(index.buckets, nodeIdx, next);
}

/** Query the topmost/closest vertex hit at world coordinate `(wx, wy)` in O(1) expected time. */
export function querySpatialPoint(index: SpatialIndex, wx: number, wy: number, extraPad = 0): number {
  if (!Number.isFinite(wx) || !Number.isFinite(wy) || !index.nodes.length) return -1;
  const pad = Math.max(0, Number.isFinite(extraPad) ? extraPad : 0);
  const gx = Math.floor(wx * index.invCellSize);
  const gy = Math.floor(wy * index.invCellSize);
  const cellReach = pad > 0 ? Math.min(2, Math.ceil(pad * index.invCellSize)) : 0;

  let bestIdx = -1;
  let bestDistSq = Infinity;
  for (let ox = -cellReach; ox <= cellReach; ox++) {
    for (let oy = -cellReach; oy <= cellReach; oy++) {
      const bucket = index.buckets.get(spatialKey(gx + ox, gy + oy));
      if (!bucket) continue;
      for (let i = 0; i < bucket.length; i++) {
        const idx = bucket[i];
        const v = index.nodes[idx];
        if (!v) continue;
        const r = (v.radius || 14) + index.hitPad + pad;
        const dx = wx - v.x;
        const dy = wy - v.y;
        const d2 = dx * dx + dy * dy;
        if (d2 <= r * r && (d2 < bestDistSq || (d2 === bestDistSq && idx > bestIdx))) {
          bestDistSq = d2;
          bestIdx = idx;
        }
      }
    }
  }
  return bestIdx;
}

/** Compute world-space visible bounds expanded by `margin`. */
export function computeVisibleBounds(vb: CanvasViewBox, margin = 0): VisibleBounds {
  const m = Number.isFinite(margin) ? Math.max(0, margin) : 0;
  return {
    minX: vb.x - m,
    maxX: vb.x + vb.w + m,
    minY: vb.y - m,
    maxY: vb.y + vb.h + m,
  };
}

/** Conservative AABB test for a straight or quadratic Bézier edge against visible bounds. */
export function isEdgeInBounds(
  e: Link,
  bounds: VisibleBounds,
  ctrl?: { cx: number; cy: number } | null,
): boolean {
  let minX = e.a.x < e.b.x ? e.a.x : e.b.x;
  let maxX = e.a.x > e.b.x ? e.a.x : e.b.x;
  let minY = e.a.y < e.b.y ? e.a.y : e.b.y;
  let maxY = e.a.y > e.b.y ? e.a.y : e.b.y;
  const c = ctrl !== undefined ? ctrl : edgeControlPoint(e);
  if (c) {
    if (c.cx < minX) minX = c.cx;
    if (c.cx > maxX) maxX = c.cx;
    if (c.cy < minY) minY = c.cy;
    if (c.cy > maxY) maxY = c.cy;
  }
  return maxX >= bounds.minX && minX <= bounds.maxX && maxY >= bounds.minY && minY <= bounds.maxY;
}

const LABEL_EDGE_PAD_X = 8;
const LABEL_EDGE_PAD_Y = 6;
const LABEL_GAP_X = 8;
const LABEL_GAP_Y = 6;

function capText(v: string, maxChars: number): string {
  const chars = [...v];
  return chars.length > maxChars ? chars.slice(0, maxChars).join('') + '…' : v;
}

function shortLabelTitle(rawTitle: string, compact = false): string {
  return capText((rawTitle || '').replace(/\s+/g, ' '), compact ? 6 : 9);
}

/** Screen-space base label font size matching Canvas label rendering. */
export function computeLabelFontPx(scale: number, hugeGraph = false): number {
  return Math.max(
    11,
    Math.min(14, Math.round((hugeGraph ? 12.5 : 13.5) * Math.min(1.05, Math.max(0.84, Math.sqrt(scale))))),
  );
}

function measureShortTitleMetrics(shortTitle: string, basePx: number): { width: number; height: number } {
  let textW = 0;
  for (const ch of shortTitle) {
    const cp = ch.codePointAt(0) ?? 0;
    textW += cp <= 0x7f ? basePx * 0.6 : basePx;
  }
  const width = Math.max(48, Math.ceil(textW + 12));
  const height = Math.ceil(basePx + 10);
  return { width, height };
}

/** Pure screen-space width/height estimator using the same truncated title rules as label rendering. */
export function estimateLabelMetrics(
  title: string,
  basePx: number,
  compact = false,
): { width: number; height: number } {
  return measureShortTitleMetrics(shortLabelTitle(title, compact), basePx);
}

/** Compute screen-space label bounding box `[x0, x1] x [y0, y1]` for a vertex. */
export function computeLabelBox(
  v: Vertex,
  vb: CanvasViewBox,
  canvasWidth: number,
  basePx: number,
  shortTitle?: string,
  compact = false,
): LabelBox {
  const cw = Math.max(1, canvasWidth);
  const scale = cw / Math.max(vb.w, 1e-6);
  const sx = (v.x - vb.x) * scale;
  const sy = (v.y - vb.y) * scale + Math.max((v.radius || 14) * scale + 8, 11);
  const { width, height } = shortTitle !== undefined
    ? measureShortTitleMetrics(shortTitle, basePx)
    : estimateLabelMetrics(v.title, basePx, compact);
  const halfW = width * 0.5;
  return {
    x0: sx - halfW,
    y0: sy,
    x1: sx + halfW,
    y1: sy + height,
    width,
    height,
  };
}

/** Screen-space LOD label selector with width-adaptive caps and exact AABB collision & edge-clipping guards. */
export function selectVisibleLabels(params: LabelSelectionParams): number[] {
  const {
    nodes,
    visibleIndices,
    vb,
    canvasWidth,
    canvasHeight,
    labels,
    selectedVertex,
    hoveredVertex,
    focusedMemberSet,
    dimmedSet,
    shortTitles,
    compact = false,
    hugeGraph = false,
  } = params;
  const cw = Math.max(1, canvasWidth);
  const ch = Math.max(1, canvasHeight);
  const scale = cw / Math.max(vb.w, 1e-6);
  const basePx = computeLabelFontPx(scale, hugeGraph);

  const labelPos = (v: Vertex) => ({
    sx: (v.x - vb.x) * scale,
    sy: (v.y - vb.y) * scale + Math.max((v.radius || 14) * scale + 8, 11),
  });
  const onScreen = (sx: number, sy: number) => sx >= -120 && sx <= cw + 120 && sy >= -40 && sy <= ch + 40;

  if (!labels) {
    const out: number[] = [];
    for (const idx of [hoveredVertex, selectedVertex]) {
      if (idx < 0 || idx >= nodes.length || out.includes(idx)) continue;
      const p = labelPos(nodes[idx]);
      if (onScreen(p.sx, p.sy)) out.push(idx);
    }
    return out;
  }

  let cap: number;
  if (scale < 0.28) {
    cap = cw < 520 ? 12 : cw < 860 ? 20 : 28;
  } else if (scale < 0.72) {
    cap = cw < 520 ? 45 : 120;
  } else {
    cap = cw < 520 ? 90 : 220;
  }

  const placed: Array<{ x0: number; y0: number; x1: number; y1: number }> = [];
  const picked = new Set<number>();
  const result: number[] = [];

  const tryAccept = (idx: number, force = false): boolean => {
    if (idx < 0 || idx >= nodes.length || picked.has(idx)) return false;
    if (!force && result.length >= cap) return false;
    const v = nodes[idx];
    const title = shortTitles ? (shortTitles[idx] ?? '') : shortLabelTitle(v.title, compact);
    if (!title) return false;
    const box = computeLabelBox(v, vb, cw, basePx, title, compact);

    if (force) {
      const cx = (box.x0 + box.x1) * 0.5;
      if (!onScreen(cx, box.y0)) return false;
      let x0 = box.x0;
      let x1 = box.x1;
      if (cw >= box.width + LABEL_EDGE_PAD_X * 2) {
        const halfW = box.width * 0.5;
        const clampedCx = Math.max(LABEL_EDGE_PAD_X + halfW, Math.min(cw - LABEL_EDGE_PAD_X - halfW, cx));
        x0 = clampedCx - halfW;
        x1 = clampedCx + halfW;
      }
      placed.push({ x0, y0: box.y0, x1, y1: box.y1 });
      picked.add(idx);
      result.push(idx);
      return true;
    }

    // Strict canvas-bounds check prevents partial left/right/top/bottom text clipping
    if (
      box.x0 < LABEL_EDGE_PAD_X
      || box.x1 > cw - LABEL_EDGE_PAD_X
      || box.y0 < LABEL_EDGE_PAD_Y
      || box.y1 > ch - LABEL_EDGE_PAD_Y
    ) {
      return false;
    }

    // Exact screen-space AABB collision check with safety spacing
    for (let i = 0; i < placed.length; i++) {
      const p = placed[i];
      if (
        box.x0 < p.x1 + LABEL_GAP_X
        && box.x1 + LABEL_GAP_X > p.x0
        && box.y0 < p.y1 + LABEL_GAP_Y
        && box.y1 + LABEL_GAP_Y > p.y0
      ) {
        return false;
      }
    }

    placed.push({ x0: box.x0, y0: box.y0, x1: box.x1, y1: box.y1 });
    picked.add(idx);
    result.push(idx);
    return true;
  };

  // Tier 1: hovered & selected labels always win
  tryAccept(hoveredVertex, true);
  tryAccept(selectedVertex, true);

  // Tier 2: players & focused community members
  const priorityCandidates: number[] = [];
  const regularCandidates: number[] = [];
  const dimmedCandidates: number[] = [];

  let prevDeg = Infinity;
  let regularAlreadyDesc = true;

  for (let i = 0; i < visibleIndices.length; i++) {
    const idx = visibleIndices[i];
    if (picked.has(idx)) continue;
    const v = nodes[idx];
    if (!v) continue;
    if (v.player || focusedMemberSet?.has(idx)) {
      priorityCandidates.push(idx);
    } else if (dimmedSet?.has(idx)) {
      dimmedCandidates.push(idx);
    } else {
      if (v.degree > prevDeg) regularAlreadyDesc = false;
      prevDeg = v.degree;
      regularCandidates.push(idx);
    }
  }

  const byDegreeDesc = (a: number, b: number) =>
    (nodes[b].degree - nodes[a].degree) || (a - b);

  if (priorityCandidates.length > 1) priorityCandidates.sort(byDegreeDesc);
  for (let i = 0; i < priorityCandidates.length && result.length < cap; i++) {
    tryAccept(priorityCandidates[i]);
  }

  if (result.length < cap) {
    if (!regularAlreadyDesc && regularCandidates.length > 1) {
      regularCandidates.sort(byDegreeDesc);
    }
    for (let i = 0; i < regularCandidates.length && result.length < cap; i++) {
      tryAccept(regularCandidates[i]);
    }
  }

  // Only fill remaining slots with dimmed nodes when zoomed in tightly
  if (result.length < cap && scale >= 0.6 && dimmedCandidates.length) {
    if (dimmedCandidates.length > 1) dimmedCandidates.sort(byDegreeDesc);
    for (let i = 0; i < dimmedCandidates.length && result.length < cap; i++) {
      tryAccept(dimmedCandidates[i]);
    }
  }

  return result;
}

// ---------------------------------------------------------------------------
// Live CSS Theme Palette Sampling (cached; never called inside rAF loop)
// ---------------------------------------------------------------------------

interface CanvasThemePalette {
  bg: string;
  pane: string;
  text: string;
  sub: string;
  wire: string;
  on: string;
  select: string;
  packBase: string;
  idBody: string;
  idMind: string;
  bridgeConflict: string;
  bridgeAlly: string;
  comm: string[];
  kind: Record<Kind, string>;
  edgeCause: string;
  edgeMotivates: string;
  edgeAt: string;
  edgePart: string;
  edgePanel: string;
  edgeShared: string;
  edgeNeutral: string;
  fontFamily: string;
}

const DARK_COMM_FALLBACK = ['#38b2ac', '#5a9cf8', '#f06e6e', '#52c788', '#977ef2', '#eb8c54', '#62b8e0', '#9bc254'];
const LIGHT_COMM_FALLBACK = ['#0d7a74', '#2563c9', '#c23838', '#1c8551', '#6246c9', '#ba571c', '#1f749c', '#5b7d1a'];

function readCssToken(style: CSSStyleDeclaration | null, prop: string, fallback: string): string {
  if (!style) return fallback;
  try {
    const raw = style.getPropertyValue(prop);
    const val = typeof raw === 'string' ? raw.trim() : '';
    if (val && !val.includes('var(')) return val;
  } catch { /* ignore stub DOM errors */ }
  return fallback;
}

function sampleCanvasTheme(workEl: HTMLElement | null, light: boolean): CanvasThemePalette {
  let st: CSSStyleDeclaration | null = null;
  const gcs = typeof getComputedStyle === 'function'
    ? getComputedStyle
    : (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function' ? window.getComputedStyle : null);
  if (gcs && workEl) {
    try { st = gcs(workEl); } catch { st = null; }
  }
  const commFallback = light ? LIGHT_COMM_FALLBACK : DARK_COMM_FALLBACK;
  const comm = commFallback.map((fb, i) => readCssToken(st, `--cn-comm-${i}`, fb));
  return {
    bg: readCssToken(st, '--cn-bg', light ? '#f9fafb' : '#101219'),
    pane: readCssToken(st, '--cn-pane', light ? '#ffffff' : '#171a24'),
    text: readCssToken(st, '--cn-text', light ? '#202b3b' : '#f3f5fc'),
    sub: readCssToken(st, '--cn-sub', light ? '#586779' : '#b3b9cf'),
    wire: readCssToken(st, '--cn-wire', light ? '#69768c' : '#8b95b2'),
    on: readCssToken(st, '--cn-on', light ? '#007d70' : '#b8b5ff'),
    select: readCssToken(st, '--cn-select', light ? '#e1f6f0' : '#323152'),
    packBase: readCssToken(st, '--cn-pack-base', light ? '#4e7ca8' : '#8bb4d8'),
    idBody: readCssToken(st, '--cn-id-body', light ? '#b87414' : '#e5a94c'),
    idMind: readCssToken(st, '--cn-id-mind', light ? '#a13a86' : '#d473b8'),
    bridgeConflict: readCssToken(st, '--cn-bridge-conflict', light ? '#c23838' : '#ff7b7b'),
    bridgeAlly: readCssToken(st, '--cn-bridge-ally', light ? '#1c8551' : '#6ee0b2'),
    comm,
    kind: {
      Person: readCssToken(st, '--cn-node-person', '#e97550'),
      Place: readCssToken(st, '--cn-node-place', '#31aa80'),
      Organization: readCssToken(st, '--cn-node-org', '#388ac4'),
      Arc: readCssToken(st, '--cn-node-arc', '#9271df'),
      Event: readCssToken(st, '--cn-node-event', '#7a879b'),
    },
    edgeCause: '#008c83',
    edgeMotivates: '#dc8d35',
    edgeAt: '#2ba379',
    edgePart: '#9874d8',
    edgePanel: '#008c83',
    edgeShared: '#8965c7',
    edgeNeutral: '#8c99ae',
    fontFamily: readCssToken(st, '--ce-font', 'system-ui,"Segoe UI","Microsoft YaHei",sans-serif'),
  };
}

// ---------------------------------------------------------------------------
// Shape & Edge Geometry Helpers
// ---------------------------------------------------------------------------

const DASH_NONE: number[] = [];
const DASH_STD: number[] = [4, 4];
const DASH_PACK: number[] = [5, 4];
const DASH_SHARED: number[] = [6, 4];
const DASH_NEUTRAL: number[] = [3, 5];
const DASH_SAME_BODY: number[] = [9, 3, 2, 3];
const DASH_LINKED_MIND: number[] = [2, 4];
const DASH_CONFLICT: number[] = [6, 3];
const DASH_PLAYER: number[] = [3, 4];
const DASH_ID_RING: number[] = [4, 3];

const NODE_DIM = 1;
const NODE_SELECTED = 2;
const NODE_HOVERED = 4;
const NODE_COMM_FOCUS = 8;

const EDGE_DIM = 1;
const EDGE_HIGHLIGHT = 2;
const EDGE_BRIDGE_ALLY = 4;
const EDGE_BRIDGE_CONFLICT = 8;

// Style bucket IDs for ultra-fast batched edge drawing
const BUCKET_DIM = 0;
const BUCKET_DEFAULT = 1;
const BUCKET_DASHED = 2;
const BUCKET_CAUSE = 3;
const BUCKET_MOTIVATES = 4;
const BUCKET_AT = 5;
const BUCKET_PART = 6;
const BUCKET_PANEL = 7;
const BUCKET_SHARED = 8;
const BUCKET_NEUTRAL = 9;
const BUCKET_PACKBASE = 10;
const BUCKET_SAMEBODY = 11;
const BUCKET_LINKEDMIND = 12;
const BUCKET_BRIDGE_ALLY = 13;
const BUCKET_BRIDGE_CONFLICT = 14;
const BUCKET_COUNT = 15;

function bucketForEdgeKey(key: string): number {
  switch (key) {
    case 'g_rel_cause':
    case 'g_rel_enables':
      return BUCKET_CAUSE;
    case 'g_rel_motivates':
      return BUCKET_MOTIVATES;
    case 'At':
      return BUCKET_AT;
    case 'Part':
      return BUCKET_PART;
    case 'Panel':
      return BUCKET_PANEL;
    case 'Shared':
      return BUCKET_SHARED;
    case 'Neutral':
      return BUCKET_NEUTRAL;
    case 'PackBase':
      return BUCKET_PACKBASE;
    case 'SameBody':
      return BUCKET_SAMEBODY;
    case 'LinkedMind':
      return BUCKET_LINKEDMIND;
    case 'Affected':
    case 'Future':
    case 'Ended':
    case 'Involves':
      return BUCKET_DASHED;
    default:
      return BUCKET_DEFAULT;
  }
}

function isBackgroundBucket(bucketId: number): boolean {
  return (
    bucketId === BUCKET_DIM
    || bucketId === BUCKET_PACKBASE
    || bucketId === BUCKET_PART
    || bucketId === BUCKET_AT
    || bucketId === BUCKET_DASHED
    || bucketId === BUCKET_DEFAULT
  );
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rx = Math.min(r, w * 0.5, h * 0.5);
  ctx.moveTo(x + rx, y);
  ctx.lineTo(x + w - rx, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rx);
  ctx.lineTo(x + w, y + h - rx);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rx, y + h);
  ctx.lineTo(x + rx, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rx);
  ctx.lineTo(x, y + rx);
  ctx.quadraticCurveTo(x, y, x + rx, y);
  ctx.closePath();
}

function traceNodeShape(ctx: CanvasRenderingContext2D, v: Vertex, fastLod: boolean, scale: number): void {
  const x = v.x;
  const y = v.y;
  const r = v.radius || 14;
  if (fastLod && r * scale < 2.0) {
    ctx.rect(x - r, y - r, r * 2, r * 2);
    return;
  }
  if (v.kind === 'Person') {
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, Math.PI * 2);
    return;
  }
  if (v.kind === 'Event') {
    const s = r * 0.8;
    if (fastLod) {
      ctx.rect(x - s, y - s, s * 2, s * 2);
    } else {
      traceRoundedRect(ctx, x - s, y - s, s * 2, s * 2, 5);
    }
    return;
  }
  if (v.kind === 'Place') {
    const s = r * 0.8;
    if (fastLod) {
      const d = s * Math.SQRT2;
      ctx.moveTo(x, y - d);
      ctx.lineTo(x + d, y);
      ctx.lineTo(x, y + d);
      ctx.lineTo(x - d, y);
      ctx.closePath();
    } else {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI * 0.25);
      traceRoundedRect(ctx, -s, -s, s * 2, s * 2, 5);
      ctx.restore();
    }
    return;
  }
  if (v.kind === 'Organization') {
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y - r * 0.35);
    ctx.lineTo(x + r * 0.65, y + r * 0.85);
    ctx.lineTo(x - r * 0.65, y + r * 0.85);
    ctx.lineTo(x - r, y - r * 0.35);
    ctx.closePath();
    return;
  }
  // Arc: regular flat-top hexagon matching SVG shape(v)
  const hr = r * 0.5;
  const vr = r * 0.86;
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + hr, y - vr);
  ctx.lineTo(x - hr, y - vr);
  ctx.lineTo(x - r, y);
  ctx.lineTo(x - hr, y + vr);
  ctx.lineTo(x + hr, y + vr);
  ctx.closePath();
}

function edgeEndAndTangent(e: Link, ctrl: { cx: number; cy: number } | null): {
  ex: number;
  ey: number;
  ux: number;
  uy: number;
} {
  const dx = e.b.x - e.a.x;
  const dy = e.b.y - e.a.y;
  const dist = Math.max(1, Math.hypot(dx, dy));
  const pull = (e.b.radius + 5) / dist;
  const ex = e.b.x - dx * pull;
  const ey = e.b.y - dy * pull;
  if (ctrl) {
    const tdx = ex - ctrl.cx;
    const tdy = ey - ctrl.cy;
    const td = Math.max(1, Math.hypot(tdx, tdy));
    return { ex, ey, ux: tdx / td, uy: tdy / td };
  }
  return { ex, ey, ux: dx / dist, uy: dy / dist };
}

function traceArrowHead(
  ctx: CanvasRenderingContext2D,
  ex: number,
  ey: number,
  ux: number,
  uy: number,
  len = 7,
  halfW = 3.5,
): void {
  const bx = ex - ux * len;
  const by = ey - uy * len;
  const px = -uy * halfW;
  const py = ux * halfW;
  ctx.moveTo(ex, ey);
  ctx.lineTo(bx + px, by + py);
  ctx.lineTo(bx - px, by - py);
  ctx.closePath();
}

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function safeRaf(cb: FrameRequestCallback): number {
  if (typeof requestAnimationFrame === 'function') return requestAnimationFrame(cb);
  return setTimeout(() => cb(nowMs()), 16) as unknown as number;
}

function safeCancelRaf(id: number): void {
  if (!id) return;
  if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id);
  else clearTimeout(id as unknown as ReturnType<typeof setTimeout>);
}

function normCommSlot(n: number): number {
  return Number.isFinite(n) ? ((Math.trunc(n) % 8) + 8) % 8 : 0;
}

// ---------------------------------------------------------------------------
// Main Canvas Controller Mount
// ---------------------------------------------------------------------------

export function mountNetworkCanvas(
  canvas: HTMLCanvasElement,
  workEl: HTMLElement,
  net: Network,
  initialState: NetworkCanvasState,
  callbacks: NetworkCanvasCallbacks,
): NetworkCanvasController {
  const state: NetworkCanvasState = {
    selectedVertex: initialState.selectedVertex ?? -1,
    hoveredVertex: initialState.hoveredVertex ?? -1,
    labels: !!initialState.labels,
    light: !!initialState.light,
    colorByCommunity: !!initialState.colorByCommunity,
    people: !!initialState.people,
    communityOverlay: initialState.communityOverlay,
  };

  let destroyed = false;
  let rafId = 0;
  let interacting = false;
  let settleTimer: ReturnType<typeof setTimeout> | null = null;
  const INTERACT_SETTLE_MS = 110;
  let cw = 1;
  let ch = 1;
  let dpr = 1;
  let vb: CanvasViewBox = { x: 0, y: 0, w: Math.max(1, net.width || 800), h: Math.max(1, net.height || 500) };

  const stats: NetworkCanvasStats = {
    lastFrameMs: 0,
    renderCount: 0,
    culledNodes: 0,
    drawnNodes: 0,
    drawnEdges: 0,
    drawnLabels: 0,
  };

  let theme = sampleCanvasTheme(workEl, state.light);
  let spatial: SpatialIndex = buildSpatialIndex(net.nodes, 160, 8);

  // Precomputed topology caches (rebuilt only on mount / syncLayout)
  let nodeEntityId: string[] = [];
  let nodeShortTitle: string[] = [];
  let nodeDetailText: string[] = [];
  let nodeDetailMuted = new Uint8Array(0);
  let nodeHasId = new Uint8Array(0);
  let edgeEndpoints = new Int32Array(0);
  let edgeBaseBucket = new Uint8Array(0);
  let incidentEdges: number[][] = [];

  // Visual state masks (rebuilt only when selection / hover / overlay / layout changes)
  let nodeMask = new Uint8Array(0);
  let edgeMask = new Uint8Array(0);
  let nodeCommSlot = new Int8Array(0);
  const focusedMemberSet = new Set<number>();
  const dimmedNodeSet = new Set<number>();

  // Reusable per-frame scratch buffers (zero GC churn per frame)
  const visibleNodeIndices: number[] = [];
  const edgeBuckets: number[][] = Array.from({ length: BUCKET_COUNT }, () => []);
  const highlightedEdges: number[] = [];
  const normalArrowEdges: number[] = [];
  const highlightedArrowEdges: number[] = [];
  const specialNodes: number[] = [];
  const batchedNodesByKey = new Map<string, number[]>();

  function getCtx(): CanvasRenderingContext2D | null {
    try {
      return typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    } catch {
      return null;
    }
  }

  function measureCanvas(): void {
    const parent = canvas.parentElement;
    const rawW = canvas.clientWidth || parent?.clientWidth || Math.round(net.width) || 800;
    const rawH = canvas.clientHeight || parent?.clientHeight || Math.round(net.height) || 500;
    cw = Math.max(1, rawW);
    ch = Math.max(1, rawH);
    const rawDpr = typeof window !== 'undefined' && Number.isFinite(window.devicePixelRatio) && window.devicePixelRatio > 0
      ? window.devicePixelRatio
      : 1;
    dpr = Math.min(rawDpr, 2);
    const targetW = Math.max(1, Math.round(cw * dpr));
    const targetH = Math.max(1, Math.round(ch * dpr));
    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;
  }

  function rebuildTopology(): void {
    const n = net.nodes.length;
    const m = net.edges.length;
    const nodeMap = new Map<Vertex, number>();
    nodeEntityId = new Array(n);
    nodeShortTitle = new Array(n);
    nodeDetailText = new Array(n);
    nodeDetailMuted = new Uint8Array(n);
    nodeHasId = new Uint8Array(n);
    incidentEdges = Array.from({ length: n }, () => []);
    const titleCap = net.compact ? 6 : 9;
    const captionCap = net.compact ? 7 : 10;

    for (let i = 0; i < n; i++) {
      const v = net.nodes[i];
      nodeMap.set(v, i);
      nodeEntityId[i] = vertexEntityId(v) ?? '';
      nodeShortTitle[i] = capText(v.title.replace(/\s+/g, ' '), titleCap);
      const detail = v.player ? t('relPlayer') : (v.caption || '');
      if (detail) {
        nodeDetailText[i] = capText(detail, captionCap);
        nodeDetailMuted[i] = neutralBond(detail) ? 1 : 0;
      } else {
        nodeDetailText[i] = '';
        nodeDetailMuted[i] = 0;
      }
    }

    edgeEndpoints = new Int32Array(m * 2);
    edgeBaseBucket = new Uint8Array(m);
    for (let i = 0; i < m; i++) {
      const e = net.edges[i];
      const ai = nodeMap.get(e.a) ?? -1;
      const bi = nodeMap.get(e.b) ?? -1;
      edgeEndpoints[i * 2] = ai;
      edgeEndpoints[i * 2 + 1] = bi;
      edgeBaseBucket[i] = bucketForEdgeKey(e.key);
      if (ai >= 0) incidentEdges[ai].push(i);
      if (bi >= 0 && bi !== ai) incidentEdges[bi].push(i);
      if (isIdentityEdgeKey(e.key)) {
        if (ai >= 0) nodeHasId[ai] = 1;
        if (bi >= 0) nodeHasId[bi] = 1;
      }
    }

    nodeMask = new Uint8Array(n);
    edgeMask = new Uint8Array(m);
    nodeCommSlot = new Int8Array(n);
    spatial = buildSpatialIndex(net.nodes, 160, 8);
    recomputeVisualMasks();
  }

  function recomputeVisualMasks(): void {
    const n = net.nodes.length;
    const m = net.edges.length;
    if (nodeMask.length !== n) nodeMask = new Uint8Array(n);
    if (edgeMask.length !== m) edgeMask = new Uint8Array(m);
    if (nodeCommSlot.length !== n) nodeCommSlot = new Int8Array(n);

    nodeMask.fill(0);
    edgeMask.fill(0);
    focusedMemberSet.clear();
    dimmedNodeSet.clear();

    const overlay = state.communityOverlay;
    const colorOn = state.people && state.colorByCommunity && !!overlay?.hasCommunities;
    if (colorOn && overlay) {
      for (let i = 0; i < n; i++) {
        const eid = nodeEntityId[i];
        const slot = eid ? overlay.slotByEntity.get(eid) : undefined;
        nodeCommSlot[i] = slot !== undefined ? normCommSlot(slot) : -1;
      }
    } else {
      nodeCommSlot.fill(-1);
    }

    if (state.selectedVertex >= 0 && state.selectedVertex < n) {
      nodeMask[state.selectedVertex] |= NODE_SELECTED;
    }
    if (state.hoveredVertex >= 0 && state.hoveredVertex < n) {
      nodeMask[state.hoveredVertex] |= NODE_HOVERED;
    }

    const activeIdx = state.hoveredVertex >= 0 && state.hoveredVertex < n
      ? state.hoveredVertex
      : (state.selectedVertex >= 0 && state.selectedVertex < n ? state.selectedVertex : -1);

    if (activeIdx >= 0) {
      // O(V + deg) instead of scanning all edges
      nodeMask.fill(NODE_DIM);
      edgeMask.fill(EDGE_DIM);
      nodeMask[activeIdx] &= ~NODE_DIM;
      if (state.selectedVertex >= 0 && state.selectedVertex < n) nodeMask[state.selectedVertex] |= NODE_SELECTED;
      if (state.hoveredVertex >= 0 && state.hoveredVertex < n) nodeMask[state.hoveredVertex] |= NODE_HOVERED;

      const inc = incidentEdges[activeIdx] || [];
      for (let k = 0; k < inc.length; k++) {
        const ei = inc[k];
        edgeMask[ei] = EDGE_HIGHLIGHT;
        const ai = edgeEndpoints[ei * 2];
        const bi = edgeEndpoints[ei * 2 + 1];
        if (ai >= 0) nodeMask[ai] &= ~NODE_DIM;
        if (bi >= 0) nodeMask[bi] &= ~NODE_DIM;
      }
      for (let i = 0; i < n; i++) {
        if (nodeMask[i] & NODE_DIM) dimmedNodeSet.add(i);
      }
      return;
    }

    const focused = state.people && overlay?.focused ? overlay.focused : null;
    if (focused) {
      for (let i = 0; i < n; i++) {
        const eid = nodeEntityId[i];
        if (eid && focused.memberIds.has(eid)) {
          focusedMemberSet.add(i);
          nodeMask[i] |= NODE_COMM_FOCUS;
        }
      }
      const adjacentSet = new Set<number>();
      for (let i = 0; i < m; i++) {
        const ai = edgeEndpoints[i * 2];
        const bi = edgeEndpoints[i * 2 + 1];
        const aIn = ai >= 0 && focusedMemberSet.has(ai);
        const bIn = bi >= 0 && focusedMemberSet.has(bi);
        const touches = aIn || bIn;
        const isCross = aIn !== bIn;
        if (isCross) {
          if (aIn && bi >= 0) adjacentSet.add(bi);
          else if (bIn && ai >= 0) adjacentSet.add(ai);
          const e = net.edges[i];
          if (!isIdentityEdgeKey(e.key) && focused.bridgeKindByPair) {
            const aEid = ai >= 0 ? nodeEntityId[ai] : '';
            const bEid = bi >= 0 ? nodeEntityId[bi] : '';
            if (aEid && bEid) {
              const bk = focused.bridgeKindByPair.get(communityPairKey(aEid, bEid));
              if (bk === 'ally') edgeMask[i] |= EDGE_BRIDGE_ALLY;
              else if (bk === 'conflict') edgeMask[i] |= EDGE_BRIDGE_CONFLICT;
            }
          }
        }
        if (!touches) edgeMask[i] |= EDGE_DIM;
      }
      for (let i = 0; i < n; i++) {
        if (!focusedMemberSet.has(i) && !adjacentSet.has(i)) {
          nodeMask[i] |= NODE_DIM;
          dimmedNodeSet.add(i);
        }
      }
    }
  }

  function bucketStyle(bucketId: number): {
    stroke: string;
    width: number;
    alpha: number;
    dash: number[];
    lineCap?: CanvasLineCap;
  } {
    const large = net.largeGraph;
    switch (bucketId) {
      case BUCKET_DIM:
        return { stroke: theme.wire, width: large ? 1.15 : 1.4, alpha: large ? 0.05 : 0.1, dash: DASH_NONE };
      case BUCKET_CAUSE:
        return { stroke: theme.edgeCause, width: large ? 1.55 : 2.4, alpha: large ? 0.24 : 0.78, dash: DASH_NONE };
      case BUCKET_MOTIVATES:
        return { stroke: theme.edgeMotivates, width: large ? 1.35 : 1.6, alpha: large ? 0.22 : 0.76, dash: DASH_NONE };
      case BUCKET_AT:
        return { stroke: theme.edgeAt, width: large ? 1.25 : 1.55, alpha: large ? 0.18 : 0.76, dash: DASH_NONE };
      case BUCKET_PART:
        return { stroke: theme.edgePart, width: large ? 1.25 : 1.55, alpha: large ? 0.18 : 0.76, dash: DASH_STD };
      case BUCKET_PANEL:
        return { stroke: theme.edgePanel, width: large ? 1.65 : 2.6, alpha: large ? 0.26 : 0.82, dash: DASH_NONE };
      case BUCKET_SHARED:
        return { stroke: theme.edgeShared, width: large ? 1.25 : 1.55, alpha: large ? 0.18 : 0.76, dash: DASH_SHARED };
      case BUCKET_NEUTRAL:
        return { stroke: theme.edgeNeutral, width: large ? 1.2 : 1.5, alpha: large ? 0.16 : 0.72, dash: DASH_NEUTRAL };
      case BUCKET_PACKBASE:
        return { stroke: theme.packBase, width: large ? 1.25 : 1.55, alpha: large ? 0.14 : 0.76, dash: DASH_PACK };
      case BUCKET_SAMEBODY:
        return { stroke: theme.idBody, width: large ? 2.0 : 2.2, alpha: large ? 0.48 : 0.92, dash: DASH_SAME_BODY };
      case BUCKET_LINKEDMIND:
        return { stroke: theme.idMind, width: large ? 2.0 : 2.2, alpha: large ? 0.48 : 0.92, dash: DASH_LINKED_MIND, lineCap: 'round' };
      case BUCKET_BRIDGE_ALLY:
        return { stroke: theme.bridgeAlly, width: large ? 1.9 : 1.8, alpha: large ? 0.78 : 0.75, dash: DASH_NONE };
      case BUCKET_BRIDGE_CONFLICT:
        return { stroke: theme.bridgeConflict, width: large ? 2.1 : 1.9, alpha: large ? 0.82 : 0.78, dash: DASH_CONFLICT };
      case BUCKET_DASHED:
        return { stroke: theme.wire, width: large ? 1.2 : 1.55, alpha: large ? 0.16 : 0.76, dash: DASH_STD };
      case BUCKET_DEFAULT:
      default:
        return { stroke: theme.wire, width: large ? 1.25 : 1.55, alpha: large ? 0.16 : 0.76, dash: DASH_NONE };
    }
  }

  function strokeEdgePath(ctx: CanvasRenderingContext2D, e: Link): void {
    const ctrl = edgeControlPoint(e);
    const { ex, ey } = edgeEndAndTangent(e, ctrl);
    ctx.moveTo(e.a.x, e.a.y);
    if (ctrl) ctx.quadraticCurveTo(ctrl.cx, ctrl.cy, ex, ey);
    else ctx.lineTo(ex, ey);
  }

  function nodeFillColor(i: number, v: Vertex): string {
    const slot = nodeCommSlot[i];
    if (slot >= 0 && slot < theme.comm.length) return theme.comm[slot];
    return theme.kind[v.kind] || theme.kind.Event;
  }

  function renderFrame(allowTransientDegrade: boolean): void {
    if (destroyed) return;
    if (rafId) {
      safeCancelRaf(rafId);
      rafId = 0;
    }
    const t0 = nowMs();
    const ctx = getCtx();
    if (!ctx) {
      stats.renderCount++;
      stats.lastFrameMs = nowMs() - t0;
      return;
    }

    const scale = cw / Math.max(vb.w, 1e-6);
    const fastLod = scale < 0.32;
    const drawArrows = scale >= 0.35;
    const cullMargin = 90 / Math.max(scale, 0.05);
    const bounds = computeVisibleBounds(vb, cullMargin);
    const edges = net.edges;
    const skipBgNet = allowTransientDegrade && interacting && scale < 0.22 && edges.length > 2500;
    const minEdgeLenSqWorld = fastLod ? (2.5 / Math.max(scale, 1e-6)) ** 2 : 0;

    // 1. Clear full backing store with transparent background so CSS dotted stage shines through
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 2. Apply HiDPI world-to-screen transform
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, -vb.x * dpr * scale, -vb.y * dpr * scale);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'butt';

    // 3. Bucket & cull edges
    for (let b = 0; b < BUCKET_COUNT; b++) edgeBuckets[b].length = 0;
    highlightedEdges.length = 0;
    normalArrowEdges.length = 0;
    highlightedArrowEdges.length = 0;

    let drawnEdges = 0;
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      const mask = edgeMask[i];
      const isHighlight = (mask & EDGE_HIGHLIGHT) !== 0;
      const ctrl = (!fastLod || isHighlight) && e.curve ? edgeControlPoint(e) : null;
      if (!isEdgeInBounds(e, bounds, ctrl)) continue;
      if (isHighlight) {
        drawnEdges++;
        highlightedEdges.push(i);
        if (e.directed) highlightedArrowEdges.push(i);
        continue;
      }
      if (fastLod) {
        const dx = e.b.x - e.a.x;
        const dy = e.b.y - e.a.y;
        if (dx * dx + dy * dy < minEdgeLenSqWorld) continue;
      }
      if (mask & EDGE_DIM) {
        if (skipBgNet) continue;
        drawnEdges++;
        edgeBuckets[BUCKET_DIM].push(i);
        continue;
      }
      let bucket = edgeBaseBucket[i];
      if (mask & EDGE_BRIDGE_CONFLICT) bucket = BUCKET_BRIDGE_CONFLICT;
      else if (mask & EDGE_BRIDGE_ALLY) bucket = BUCKET_BRIDGE_ALLY;
      if (skipBgNet && isBackgroundBucket(bucket)) continue;
      drawnEdges++;
      edgeBuckets[bucket].push(i);
      if (drawArrows && e.directed) normalArrowEdges.push(i);
    }

    // 4. Draw M15 Identity Link auras under non-highlighted identity wires
    const drawIdentityAura = (indices: number[], stroke: string, width: number, alpha: number) => {
      if (!indices.length) return;
      ctx.save();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.globalAlpha = alpha;
      ctx.setLineDash(DASH_NONE);
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (fastLod) {
        for (let k = 0; k < indices.length; k++) {
          const e = edges[indices[k]];
          ctx.moveTo(e.a.x, e.a.y);
          ctx.lineTo(e.b.x, e.b.y);
        }
      } else {
        for (let k = 0; k < indices.length; k++) strokeEdgePath(ctx, edges[indices[k]]);
      }
      ctx.stroke();
      ctx.restore();
    };
    if (edgeBuckets[BUCKET_SAMEBODY].length) {
      drawIdentityAura(edgeBuckets[BUCKET_SAMEBODY], theme.idBody, 5.5, net.largeGraph ? 0.12 : 0.22);
    }
    if (edgeBuckets[BUCKET_LINKEDMIND].length) {
      drawIdentityAura(edgeBuckets[BUCKET_LINKEDMIND], theme.idMind, 5.0, net.largeGraph ? 0.12 : 0.20);
    }

    // 5. Batched background / normal edge passes
    for (let b = 0; b < BUCKET_COUNT; b++) {
      const list = edgeBuckets[b];
      if (!list.length) continue;
      const st = bucketStyle(b);
      const keepDashInFastLod =
        scale >= 0.18
        && (b === BUCKET_SAMEBODY || b === BUCKET_LINKEDMIND || b === BUCKET_BRIDGE_CONFLICT);
      const dash = fastLod && !keepDashInFastLod ? DASH_NONE : st.dash;
      ctx.strokeStyle = st.stroke;
      ctx.lineWidth = st.width;
      ctx.globalAlpha = st.alpha;
      ctx.setLineDash(dash);
      ctx.lineCap = fastLod && !keepDashInFastLod ? 'butt' : (st.lineCap || 'butt');
      ctx.beginPath();
      if (fastLod) {
        for (let k = 0; k < list.length; k++) {
          const e = edges[list[k]];
          ctx.moveTo(e.a.x, e.a.y);
          ctx.lineTo(e.b.x, e.b.y);
        }
      } else {
        for (let k = 0; k < list.length; k++) strokeEdgePath(ctx, edges[list[k]]);
      }
      ctx.stroke();
    }

    // 6. Normal directed arrowheads (batched)
    if (normalArrowEdges.length) {
      ctx.setLineDash(DASH_NONE);
      ctx.fillStyle = theme.sub;
      ctx.globalAlpha = net.largeGraph ? 0.35 : 0.78;
      ctx.beginPath();
      for (let k = 0; k < normalArrowEdges.length; k++) {
        const e = edges[normalArrowEdges[k]];
        const { ex, ey, ux, uy } = edgeEndAndTangent(e, e.curve ? edgeControlPoint(e) : null);
        traceArrowHead(ctx, ex, ey, ux, uy);
      }
      ctx.fill();
    }

    // 7. Highlighted incident edges drawn ON TOP
    if (highlightedEdges.length) {
      for (let k = 0; k < highlightedEdges.length; k++) {
        const ei = highlightedEdges[k];
        const e = edges[ei];
        const mask = edgeMask[ei];
        const isSB = e.key === 'SameBody';
        const isLM = e.key === 'LinkedMind';
        if (isSB || isLM) {
          ctx.strokeStyle = isSB ? theme.idBody : theme.idMind;
          ctx.lineWidth = isSB ? 5.5 : 5.0;
          ctx.globalAlpha = 0.34;
          ctx.setLineDash(DASH_NONE);
          ctx.lineCap = 'round';
          ctx.beginPath();
          strokeEdgePath(ctx, e);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.lineCap = isLM ? 'round' : 'butt';
        if (isSB) {
          ctx.strokeStyle = theme.idBody;
          ctx.lineWidth = 2.8;
          ctx.setLineDash(DASH_SAME_BODY);
        } else if (isLM) {
          ctx.strokeStyle = theme.idMind;
          ctx.lineWidth = 2.8;
          ctx.setLineDash(DASH_LINKED_MIND);
        } else if (mask & EDGE_BRIDGE_CONFLICT) {
          ctx.strokeStyle = theme.bridgeConflict;
          ctx.lineWidth = 2.6;
          ctx.setLineDash(DASH_CONFLICT);
        } else if (mask & EDGE_BRIDGE_ALLY) {
          ctx.strokeStyle = theme.bridgeAlly;
          ctx.lineWidth = 2.5;
          ctx.setLineDash(DASH_NONE);
        } else {
          ctx.strokeStyle = theme.on;
          ctx.lineWidth = 2.6;
          const baseB = edgeBaseBucket[ei];
          ctx.setLineDash(bucketStyle(baseB).dash);
        }
        ctx.beginPath();
        strokeEdgePath(ctx, e);
        ctx.stroke();
      }
      if (highlightedArrowEdges.length) {
        ctx.setLineDash(DASH_NONE);
        ctx.fillStyle = theme.on;
        ctx.globalAlpha = 1;
        ctx.beginPath();
        for (let k = 0; k < highlightedArrowEdges.length; k++) {
          const e = edges[highlightedArrowEdges[k]];
          const { ex, ey, ux, uy } = edgeEndAndTangent(e, e.curve ? edgeControlPoint(e) : null);
          traceArrowHead(ctx, ex, ey, ux, uy, 8, 4);
        }
        ctx.fill();
      }
    }

    // 8. Cull visible nodes & separate plain batched nodes from accented/special nodes
    visibleNodeIndices.length = 0;
    specialNodes.length = 0;
    for (const arr of batchedNodesByKey.values()) arr.length = 0;

    let culledNodes = 0;
    const nodes = net.nodes;
    for (let i = 0; i < nodes.length; i++) {
      const v = nodes[i];
      const padR = (v.radius || 14) + 12;
      if (v.x + padR < bounds.minX || v.x - padR > bounds.maxX || v.y + padR < bounds.minY || v.y - padR > bounds.maxY) {
        culledNodes++;
        continue;
      }
      visibleNodeIndices.push(i);
      const mask = nodeMask[i];
      const isSpecial =
        !!v.player
        || nodeHasId[i] === 1
        || (mask & (NODE_SELECTED | NODE_HOVERED | NODE_COMM_FOCUS)) !== 0
        || (v.kind === 'Place' && !fastLod);
      if (isSpecial) {
        specialNodes.push(i);
      } else {
        const dimBit = (mask & NODE_DIM) ? '1' : '0';
        const fill = nodeFillColor(i, v);
        const batchKey = `${dimBit}|${fill}`;
        let list = batchedNodesByKey.get(batchKey);
        if (!list) {
          list = [];
          batchedNodesByKey.set(batchKey, list);
        }
        list.push(i);
      }
    }

    // 9. Draw batched plain nodes (dimmed first, then full-opacity)
    ctx.setLineDash(DASH_NONE);
    ctx.lineCap = 'butt';
    ctx.strokeStyle = theme.pane;
    ctx.lineWidth = 1.8;

    for (const dimPass of ['1', '0'] as const) {
      ctx.globalAlpha = dimPass === '1' ? 0.16 : 1;
      for (const [batchKey, list] of batchedNodesByKey) {
        if (!list.length || batchKey[0] !== dimPass) continue;
        ctx.fillStyle = batchKey.slice(2);
        ctx.beginPath();
        for (let k = 0; k < list.length; k++) {
          traceNodeShape(ctx, nodes[list[k]], fastLod, scale);
        }
        ctx.fill();
        if (!fastLod || scale >= 0.18) ctx.stroke();
      }
    }

    // 10. Draw special / accented / selected / hovered nodes on top
    for (let k = 0; k < specialNodes.length; k++) {
      const i = specialNodes[k];
      const v = nodes[i];
      const mask = nodeMask[i];
      const isSelected = (mask & NODE_SELECTED) !== 0;
      const isHovered = (mask & NODE_HOVERED) !== 0;
      const isFocus = (mask & NODE_COMM_FOCUS) !== 0;
      const isDim = (mask & NODE_DIM) !== 0 && !isSelected && !isHovered;
      const r = v.radius || 14;

      ctx.globalAlpha = isDim ? 0.16 : 1;

      // Selection / hover / player outer hit ring
      if (isSelected || isHovered) {
        ctx.fillStyle = theme.select;
        ctx.strokeStyle = theme.on;
        ctx.lineWidth = 2;
        ctx.setLineDash(DASH_NONE);
        ctx.beginPath();
        ctx.arc(v.x, v.y, r + 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (v.player) {
        ctx.strokeStyle = theme.on;
        ctx.lineWidth = 2;
        ctx.setLineDash(DASH_PLAYER);
        ctx.beginPath();
        ctx.arc(v.x, v.y, r + 8, 0, Math.PI * 2);
        ctx.stroke();
      }

      // M15 identity halo ring
      if (nodeHasId[i] === 1) {
        ctx.save();
        ctx.strokeStyle = theme.idBody;
        ctx.lineWidth = isSelected ? 1.8 : 1.4;
        ctx.globalAlpha = isDim ? 0.14 : (isSelected ? 1 : 0.68);
        ctx.setLineDash(DASH_ID_RING);
        ctx.beginPath();
        ctx.arc(v.x, v.y, r + 4.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Node core shape
      ctx.fillStyle = nodeFillColor(i, v);
      ctx.strokeStyle = isFocus ? (state.light ? theme.text : theme.on) : theme.pane;
      ctx.lineWidth = isFocus ? 2.6 : 1.8;
      ctx.setLineDash(DASH_NONE);
      ctx.beginPath();
      traceNodeShape(ctx, v, fastLod, scale);
      ctx.fill();
      ctx.stroke();
    }

    // 11. Screen-space crisp LOD label pass with halo
    const labelIndices = selectVisibleLabels({
      nodes,
      visibleIndices: visibleNodeIndices,
      vb,
      canvasWidth: cw,
      canvasHeight: ch,
      labels: state.labels,
      selectedVertex: state.selectedVertex,
      hoveredVertex: state.hoveredVertex,
      focusedMemberSet: focusedMemberSet.size ? focusedMemberSet : null,
      dimmedSet: dimmedNodeSet.size ? dimmedNodeSet : null,
      shortTitles: nodeShortTitle,
      compact: net.compact,
      hugeGraph: net.hugeGraph,
    });

    if (labelIndices.length) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.setLineDash(DASH_NONE);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.lineJoin = 'round';
      const basePx = computeLabelFontPx(scale, net.hugeGraph);
      const regularFont = `500 ${basePx}px ${theme.fontFamily}`;
      const boldFont = `650 ${basePx + (scale >= 0.45 ? 1 : 0)}px ${theme.fontFamily}`;
      const capPx = Math.max(10, basePx - 1.5);
      const captionFont = `600 ${capPx}px ${theme.fontFamily}`;
      const captionMutedFont = `400 ${capPx}px ${theme.fontFamily}`;
      const showCaptions = scale >= 0.35;

      for (let k = 0; k < labelIndices.length; k++) {
        const i = labelIndices[k];
        const v = nodes[i];
        const mask = nodeMask[i];
        const isSelected = (mask & NODE_SELECTED) !== 0;
        const isHovered = (mask & NODE_HOVERED) !== 0;
        const isDim = (mask & NODE_DIM) !== 0 && !isSelected && !isHovered;

        const title = nodeShortTitle[i];
        if (!title) continue;

        let sx = (v.x - vb.x) * scale;
        const sy = (v.y - vb.y) * scale + Math.max((v.radius || 14) * scale + 8, 11);
        if (isSelected || isHovered) {
          const { width } = measureShortTitleMetrics(title, basePx);
          if (cw >= width + LABEL_EDGE_PAD_X * 2) {
            const halfW = width * 0.5;
            sx = Math.max(LABEL_EDGE_PAD_X + halfW, Math.min(cw - LABEL_EDGE_PAD_X - halfW, sx));
          }
        }

        ctx.globalAlpha = isDim ? 0.35 : 1;
        ctx.font = (isSelected || isHovered || v.kind === 'Person') ? boldFont : regularFont;
        ctx.strokeStyle = theme.bg;
        ctx.lineWidth = 3.8;
        ctx.strokeText(title, sx, sy);
        ctx.fillStyle = isSelected ? theme.on : theme.text;
        ctx.fillText(title, sx, sy);

        const detail = nodeDetailText[i];
        if (detail && (showCaptions || isSelected || isHovered)) {
          const muted = nodeDetailMuted[i] === 1;
          ctx.font = muted ? captionMutedFont : captionFont;
          ctx.lineWidth = 3.2;
          const cy = sy + basePx + 3;
          ctx.strokeText(detail, sx, cy);
          ctx.fillStyle = muted ? theme.sub : theme.on;
          ctx.fillText(detail, sx, cy);
        }
      }
    }

    ctx.globalAlpha = 1;
    stats.renderCount++;
    stats.culledNodes = culledNodes;
    stats.drawnNodes = visibleNodeIndices.length;
    stats.drawnEdges = drawnEdges;
    stats.drawnLabels = labelIndices.length;
    stats.lastFrameMs = nowMs() - t0;
  }

  function clearSettleTimer(): void {
    if (settleTimer !== null) {
      clearTimeout(settleTimer);
      settleTimer = null;
    }
  }

  function markInteracting(): void {
    if (destroyed) return;
    interacting = true;
    clearSettleTimer();
    settleTimer = setTimeout(() => {
      settleTimer = null;
      if (destroyed) return;
      interacting = false;
      scheduleRender();
    }, INTERACT_SETTLE_MS);
  }

  function renderNow(): void {
    if (destroyed) return;
    if (!dragged) {
      interacting = false;
      clearSettleTimer();
    }
    renderFrame(false);
  }

  function scheduleRender(): void {
    if (destroyed || rafId) return;
    rafId = safeRaf(() => {
      rafId = 0;
      renderFrame(true);
    });
  }

  function computeFitViewBox(): CanvasViewBox {
    const W = Math.max(1, net.width || cw);
    const H = Math.max(1, net.height || ch);
    const k = Math.max(W / cw, H / ch, 0.05);
    return { x: (W - cw * k) / 2, y: (H - ch * k) / 2, w: cw * k, h: ch * k };
  }

  function setViewBox(nextVb: CanvasViewBox): void {
    if (
      !nextVb
      || !Number.isFinite(nextVb.x)
      || !Number.isFinite(nextVb.y)
      || !Number.isFinite(nextVb.w)
      || !Number.isFinite(nextVb.h)
      || nextVb.w <= 0
      || nextVb.h <= 0
    ) {
      return;
    }
    vb = { x: nextVb.x, y: nextVb.y, w: nextVb.w, h: nextVb.h };
    markInteracting();
    scheduleRender();
  }

  function getViewBox(): CanvasViewBox {
    return { ...vb };
  }

  function fit(): CanvasViewBox {
    measureCanvas();
    vb = computeFitViewBox();
    interacting = false;
    clearSettleTimer();
    callbacks.onViewBoxChange({ ...vb });
    scheduleRender();
    return { ...vb };
  }

  function zoom(factor: number, clientX?: number, clientY?: number): CanvasViewBox {
    if (!Number.isFinite(factor) || factor <= 0) return { ...vb };
    const W = Math.max(1, net.width || cw);
    const H = Math.max(1, net.height || ch);
    let ax = cw * 0.5;
    let ay = ch * 0.5;
    if (clientX !== undefined && clientY !== undefined) {
      const rect = canvas.getBoundingClientRect();
      ax = clientX - rect.left;
      ay = clientY - rect.top;
    }
    const k = vb.w / cw;
    const minK = 0.25;
    const maxK = Math.max(W / cw, H / ch, 1) * 1.4;
    const next = Math.max(minK, Math.min(k * factor, maxK));
    if (!Number.isFinite(next) || next <= 0) return { ...vb };
    vb = {
      x: vb.x + ax * (k - next),
      y: vb.y + ay * (k - next),
      w: cw * next,
      h: ch * next,
    };
    markInteracting();
    callbacks.onViewBoxChange({ ...vb });
    scheduleRender();
    return { ...vb };
  }

  function centerVertex(index: number): CanvasViewBox {
    const v = net.nodes[index];
    if (!v) return { ...vb };
    measureCanvas();
    const curK = vb.w / cw;
    const targetK = !Number.isFinite(curK) || curK <= 0 || curK > 1.25 ? 1.05 : Math.max(0.45, curK);
    const w = cw * targetK;
    const h = ch * targetK;
    vb = { x: v.x - w * 0.5, y: v.y - h * 0.5, w, h };
    interacting = false;
    clearSettleTimer();
    callbacks.onViewBoxChange({ ...vb });
    scheduleRender();
    return { ...vb };
  }

  function centerCommunity(memberIds: ReadonlySet<string>): CanvasViewBox {
    if (!memberIds || !memberIds.size) return { ...vb };
    measureCanvas();
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let count = 0;
    for (let i = 0; i < net.nodes.length; i++) {
      const eid = nodeEntityId[i];
      if (!eid || !memberIds.has(eid)) continue;
      const v = net.nodes[i];
      const r = v.radius || 18;
      if (v.x - r < minX) minX = v.x - r;
      if (v.x + r > maxX) maxX = v.x + r;
      if (v.y - r < minY) minY = v.y - r;
      if (v.y + r + 38 > maxY) maxY = v.y + r + 38;
      count++;
    }
    if (!count) return { ...vb };
    const pad = 96;
    const boxW = Math.max(260, (maxX - minX) + pad * 2);
    const boxH = Math.max(200, (maxY - minY) + pad * 2);
    const scale = Math.max(0.55, boxW / cw, boxH / ch);
    const w = cw * scale;
    const h = ch * scale;
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    vb = { x: cx - w * 0.5, y: cy - h * 0.5, w, h };
    interacting = false;
    clearSettleTimer();
    callbacks.onViewBoxChange({ ...vb });
    scheduleRender();
    return { ...vb };
  }

  function updateState(patch: Partial<NetworkCanvasState>): void {
    const prevLight = state.light;
    let masksDirty = false;
    if (patch.selectedVertex !== undefined && patch.selectedVertex !== state.selectedVertex) {
      state.selectedVertex = patch.selectedVertex;
      masksDirty = true;
    }
    if (patch.hoveredVertex !== undefined && patch.hoveredVertex !== state.hoveredVertex) {
      state.hoveredVertex = patch.hoveredVertex;
      masksDirty = true;
    }
    if (patch.labels !== undefined) state.labels = !!patch.labels;
    if (patch.light !== undefined) state.light = !!patch.light;
    if (patch.colorByCommunity !== undefined && patch.colorByCommunity !== state.colorByCommunity) {
      state.colorByCommunity = !!patch.colorByCommunity;
      masksDirty = true;
    }
    if (patch.people !== undefined && patch.people !== state.people) {
      state.people = !!patch.people;
      masksDirty = true;
    }
    if ('communityOverlay' in patch) {
      state.communityOverlay = patch.communityOverlay;
      masksDirty = true;
    }
    if (state.light !== prevLight) {
      theme = sampleCanvasTheme(workEl, state.light);
    }
    if (masksDirty) recomputeVisualMasks();
    scheduleRender();
  }

  function refreshTheme(): void {
    theme = sampleCanvasTheme(workEl, state.light);
    scheduleRender();
  }

  function syncLayout(): void {
    rebuildTopology();
    scheduleRender();
  }

  function resize(): void {
    const prevCw = cw;
    const prevK = vb.w / Math.max(prevCw, 1);
    measureCanvas();
    if (Number.isFinite(prevK) && prevK > 0) {
      vb = { ...vb, w: cw * prevK, h: ch * prevK };
    }
    scheduleRender();
  }

  function hitTestWorld(wx: number, wy: number): number {
    const scale = cw / Math.max(vb.w, 1e-6);
    const extraPad = scale < 0.7 ? Math.min(28, 10 / Math.max(scale, 0.15)) : 0;
    return querySpatialPoint(spatial, wx, wy, extraPad);
  }

  function getStats(): NetworkCanvasStats {
    return { ...stats };
  }

  // -------------------------------------------------------------------------
  // Pointer, Touch Pinch & Wheel Interaction
  // -------------------------------------------------------------------------

  const pointers = new Map<number, { x: number; y: number; startX: number; startY: number }>();
  let draggingNode = -1;
  let downHitNode = -1;
  let dragged = false;

  const pinchDistance = (): number => {
    if (pointers.size < 2) return 0;
    const it = pointers.values();
    const a = it.next().value!;
    const b = it.next().value!;
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  const clientToWorld = (clientX: number, clientY: number) => {
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      wx: vb.x + (sx / cw) * vb.w,
      wy: vb.y + (sy / ch) * vb.h,
    };
  };

  const tryCapture = (id: number) => {
    try { canvas.setPointerCapture?.(id); } catch { /* pointer ended */ }
  };

  const onPointerDown = (e: PointerEvent) => {
    if (destroyed || e.button !== 0 || pointers.size >= 2) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY });
    if (pointers.size === 1) {
      const { wx, wy } = clientToWorld(e.clientX, e.clientY);
      downHitNode = hitTestWorld(wx, wy);
      draggingNode = downHitNode;
      dragged = false;
      if (draggingNode >= 0) {
        interacting = false;
        clearSettleTimer();
      }
    } else {
      // 2-finger pinch takes over from single-node drag
      downHitNode = -1;
      draggingNode = -1;
      dragged = true;
      canvas.dataset.dragging = 'true';
      for (const id of pointers.keys()) tryCapture(id);
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    if (destroyed) return;
    const prev = pointers.get(e.pointerId);
    if (prev) {
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      if (!dragged && Math.hypot(e.clientX - prev.startX, e.clientY - prev.startY) < 5) return;
      if (!dragged) {
        dragged = true;
        canvas.dataset.dragging = 'true';
        if (!canvas.hasPointerCapture?.(e.pointerId)) tryCapture(e.pointerId);
      }
      const prevDist = pinchDistance();
      prev.x = e.clientX;
      prev.y = e.clientY;

      if (draggingNode >= 0 && pointers.size === 1) {
        const v = net.nodes[draggingNode];
        if (v) {
          v.x += dx * (vb.w / cw);
          v.y += dy * (vb.h / ch);
          updateSpatialNode(spatial, draggingNode);
          scheduleRender();
        }
        return;
      }

      const k = vb.w / cw / pointers.size;
      vb.x -= dx * k;
      vb.y -= dy * k;
      if (pointers.size === 2) {
        const nextDist = pinchDistance();
        if (prevDist > 1 && nextDist > 1) {
          const it = pointers.values();
          const a = it.next().value!;
          const b = it.next().value!;
          zoom(prevDist / nextDist, (a.x + b.x) * 0.5, (a.y + b.y) * 0.5);
          return;
        }
      }
      markInteracting();
      callbacks.onViewBoxChange({ ...vb });
      scheduleRender();
      return;
    }

    // Hover hit test for idle mouse move
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const { wx, wy } = clientToWorld(e.clientX, e.clientY);
    const idx = hitTestWorld(wx, wy);
    if (idx !== state.hoveredVertex) {
      state.hoveredVertex = idx;
      canvas.dataset.hover = idx >= 0 ? 'true' : 'false';
      recomputeVisualMasks();
      callbacks.onHoverChange?.(idx);
      scheduleRender();
    }
  };

  const resetPointerState = () => {
    pointers.clear();
    draggingNode = -1;
    downHitNode = -1;
    dragged = false;
    canvas.dataset.dragging = 'false';
  };

  const onPointerUp = (e: PointerEvent) => {
    if (destroyed || !pointers.has(e.pointerId)) return;
    const wasDragged = dragged;
    const wasDraggingNode = draggingNode;
    const wasDownHit = downHitNode;
    pointers.delete(e.pointerId);
    if (pointers.size === 0) {
      resetPointerState();
      if (wasDragged) {
        if (wasDraggingNode >= 0) callbacks.onDragEnd?.(wasDraggingNode);
      } else if (wasDownHit >= 0) {
        callbacks.onSelectVertex(wasDownHit);
      } else {
        callbacks.onClearSelection();
      }
    }
  };

  const onPointerCancel = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    if (pointers.size === 0) resetPointerState();
  };

  const onLostPointerCapture = (e: PointerEvent) => {
    if (e.target === canvas) onPointerCancel(e);
  };

  const onPointerLeave = (e: PointerEvent) => {
    if (!canvas.hasPointerCapture?.(e.pointerId)) {
      pointers.delete(e.pointerId);
      if (pointers.size === 0) resetPointerState();
    }
    if (pointers.size === 0 && state.hoveredVertex >= 0) {
      state.hoveredVertex = -1;
      canvas.dataset.hover = 'false';
      recomputeVisualMasks();
      callbacks.onHoverChange?.(-1);
      scheduleRender();
    }
  };

  const onWheel = (e: WheelEvent) => {
    if (destroyed) return;
    e.preventDefault();
    if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      vb.x += (e.deltaX || e.deltaY) * (vb.w / cw);
      markInteracting();
      callbacks.onViewBoxChange({ ...vb });
      scheduleRender();
      return;
    }
    const factor = e.deltaY < 0 ? 0.85 : 1 / 0.85;
    zoom(factor, e.clientX, e.clientY);
  };

  canvas.addEventListener?.('pointerdown', onPointerDown as EventListener);
  canvas.addEventListener?.('pointermove', onPointerMove as EventListener);
  canvas.addEventListener?.('pointerup', onPointerUp as EventListener);
  canvas.addEventListener?.('pointercancel', onPointerCancel as EventListener);
  canvas.addEventListener?.('lostpointercapture', onLostPointerCapture as EventListener);
  canvas.addEventListener?.('pointerleave', onPointerLeave as EventListener);
  canvas.addEventListener?.('wheel', onWheel as EventListener, { passive: false });

  function destroy(): void {
    if (destroyed) return;
    destroyed = true;
    interacting = false;
    clearSettleTimer();
    if (rafId) {
      safeCancelRaf(rafId);
      rafId = 0;
    }
    pointers.clear();
    canvas.removeEventListener?.('pointerdown', onPointerDown as EventListener);
    canvas.removeEventListener?.('pointermove', onPointerMove as EventListener);
    canvas.removeEventListener?.('pointerup', onPointerUp as EventListener);
    canvas.removeEventListener?.('pointercancel', onPointerCancel as EventListener);
    canvas.removeEventListener?.('lostpointercapture', onLostPointerCapture as EventListener);
    canvas.removeEventListener?.('pointerleave', onPointerLeave as EventListener);
    canvas.removeEventListener?.('wheel', onWheel as EventListener);
    try {
      delete (canvas as unknown as Record<string, unknown>).__cnStats;
    } catch { /* ignore */ }
  }

  // Expose lightweight benchmark stats hook cleanly on the canvas element
  try {
    Object.defineProperty(canvas, '__cnStats', {
      value: () => getStats(),
      configurable: true,
      writable: true,
      enumerable: false,
    });
  } catch { /* ignore sealed stub */ }

  // Initial layout indexing, fit & immediate first paint
  measureCanvas();
  rebuildTopology();
  vb = computeFitViewBox();
  callbacks.onViewBoxChange({ ...vb });
  renderNow();

  return {
    setViewBox,
    getViewBox,
    fit,
    zoom,
    centerVertex,
    centerCommunity,
    updateState,
    refreshTheme,
    syncLayout,
    resize,
    renderNow,
    hitTestWorld,
    getStats,
    destroy,
  };
}
