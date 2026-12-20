// Pure deterministic Spacetime Conduit scene model builder and shared 3D/2D spline math.
// Zero DOM, zero external packages, zero randomness. Shared by both the 2D optical disc and
// the lazy-loaded Three.js renderer (via src/core/index.ts).
import { formatTick } from '../domain/time';
import type { TimelineOrgScaleTier } from './entity-timeline-card';
import type {
  SpacetimeConduit,
  SpacetimeConduitSpinePoint,
  SpacetimeEdge,
  SpacetimeEntityStage,
  SpacetimeEntityTrack,
  SpacetimeEventImportance,
  SpacetimeEventNode,
  SpacetimeOrgScalePoint,
  SpacetimeSceneModel,
  SpacetimeSpineFrame,
  SpacetimeVec3,
} from './spacetime-contract';

/** Minimal duck-typed GraphData input so spacetime-model never creates a circular import with graph.ts. */
export interface SpacetimeGraphInput {
  nodes: Array<{
    id: string;
    title: string;
    lane: 'HARD' | 'SOFT' | 'FREE' | 'RUNTIME';
    tick: number;
    tickHi?: number;
    when: string;
    short?: string;
    summary: string;
    account?: string;
    status?: string;
    masked?: boolean;
    orderRank?: number;
    floor?: number;
    refs?: Array<{ id: string; name: string; type: 'Person' | 'Place' | 'Organization'; kind: 'At' | 'Actor' | 'Affected' | 'Involves' | string }>;
  }>;
  edges: Array<{ from: string; to: string; kind: string; note?: string }>;
  nowTick: number | null;
  origin?: { y: number; m: number; d: number } | null;
  order?: {
    start: number;
    at: number;
    scenes: Array<{ title: string; summary: string; source: string; cause?: string }>;
  };
}

export interface BuildSpacetimeModelOptions {
  mode: 'current' | 'pack';
  spoilers: boolean;
  /** Optional sampled M24 organization scale tracks (keyed by org entityId). */
  orgScaleTracks?: ReadonlyMap<string, readonly SpacetimeOrgScalePoint[]>;
  /** Max entities manifested per single event cross-section (overflow reported cleanly). Defaults to 12. */
  maxEntitiesPerEvent?: number;
  /** Conduit display label. */
  conduitLabel?: string;
}

// Strictly unified semantic palette: 1 entity category = 1 color + 1 3D geometry
export const ST3D_COLOR_EVENT_DARK = '#38bdf8';
export const ST3D_COLOR_EVENT_LIGHT = '#0284c7';
export const ST3D_COLOR_HARD_DARK = '#f59e0b';
export const ST3D_COLOR_HARD_LIGHT = '#d97706';
export const ST3D_COLOR_MASKED_DARK = '#64748b';
export const ST3D_COLOR_MASKED_LIGHT = '#94a3b8';
export const ST3D_COLOR_PERSON = '#fb923c'; // Warm coral orange (3D sphere)
export const ST3D_COLOR_ORG = '#2dd4bf';    // Jade emerald cyan (flatShading 3D octahedron prism)
export const ST3D_COLOR_PERSON_ACTIVE = '#fde68a';
export const ST3D_COLOR_ORG_ACTIVE = '#a5f3fc';

export const ST3D_BASE_RADIUS = 1.55;

const CAUSAL_EDGE_KINDS = new Set(['cause', 'enables', 'motivates', 'precedes', 'triggers', 'cross']);

const DEFAULT_MAX_ENTITIES_PER_EVENT = 12;
const SPINE_SAMPLES = 64;
const TWO_PI = Math.PI * 2;

export function smoothstep(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

/** Deterministic 32-bit FNV-1a hash returning [0, 1). */
export function deterministicHash01(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return ((h >>> 0) % 1000003) / 1000003;
}

// -------------------------------------------------------------------------------------------------
// Shared 3D Conduit Geometry Math (Bottom-Left Near -> Top-Right Far Oblique Perspective)

/** Evaluate spine center point at normalized coordinate u in [0, 1] along a conduit. */
export function spinePointAt(u: number, conduit?: SpacetimeConduit | null): SpacetimeVec3 {
  const uc = Math.max(0, Math.min(1, u));
  if (conduit && conduit.spinePoints.length >= 2) {
    const pts = conduit.spinePoints;
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (uc <= first.u) return { x: first.x, y: first.y, z: first.z };
    if (uc >= last.u) return { x: last.x, y: last.y, z: last.z };
    let lo = 0;
    let hi = pts.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >>> 1;
      if (pts[mid].u <= uc) lo = mid;
      else hi = mid;
    }
    const a = pts[lo];
    const b = pts[hi];
    const span = Math.max(1e-6, b.u - a.u);
    const f = (uc - a.u) / span;
    return {
      x: a.x + (b.x - a.x) * f,
      y: a.y + (b.y - a.y) * f,
      z: a.z + (b.z - a.z) * f,
    };
  }
  // Canonical spacious oblique "bottom-left near -> top-right far" S-curve (~11.0 unit base span)
  return {
    x: -4.40 + uc * 8.80 + Math.sin(uc * Math.PI * 1.35) * 0.26,
    y: -1.55 + uc * 3.55 + Math.cos(uc * Math.PI * 1.15) * 0.15,
    z: 2.75 - uc * 5.85 + Math.sin(uc * Math.PI * 1.90) * 0.20,
  };
}

/** Evaluate conduit cross-section radius at u in [0, 1]. */
export function tubeRadiusAt(u: number, conduit?: SpacetimeConduit | null): number {
  const uc = Math.max(0, Math.min(1, u));
  if (conduit && conduit.spinePoints.length >= 2) {
    const pts = conduit.spinePoints;
    if (uc <= pts[0].u) return pts[0].radius;
    if (uc >= pts[pts.length - 1].u) return pts[pts.length - 1].radius;
    let lo = 0;
    let hi = pts.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >>> 1;
      if (pts[mid].u <= uc) lo = mid;
      else hi = mid;
    }
    const a = pts[lo];
    const b = pts[hi];
    const f = (uc - a.u) / Math.max(1e-6, b.u - a.u);
    return a.radius + (b.radius - a.radius) * f;
  }
  return ST3D_BASE_RADIUS;
}

/** Orthonormal tangent / normal / binormal frame at u along a conduit (matches prototype frame). */
export function spineFrameAt(u: number, conduit?: SpacetimeConduit | null): SpacetimeSpineFrame {
  const eps = 0.004;
  const p0 = spinePointAt(Math.max(0, u - eps), conduit);
  const p1 = spinePointAt(Math.min(1, u + eps), conduit);
  let tx = p1.x - p0.x;
  let ty = p1.y - p0.y;
  let tz = p1.z - p0.z;
  const tl = Math.hypot(tx, ty, tz) || 1;
  tx /= tl;
  ty /= tl;
  tz /= tl;

  let nx = tz;
  let ny = 0;
  let nz = -tx;
  const nl = Math.hypot(nx, ny, nz) || 1;
  nx /= nl;
  ny /= nl;
  nz /= nl;

  const bx = ty * nz - tz * ny;
  const by = tz * nx - tx * nz;
  const bz = tx * ny - ty * nx;
  return {
    t: { x: tx, y: ty, z: tz },
    n: { x: nx, y: ny, z: nz },
    b: { x: bx, y: by, z: bz },
  };
}

/** 3D point inside or on the conduit cross-section at (u, angle, radialFrac). */
export function offsetPointOnConduit(
  u: number,
  angle: number,
  radialFrac: number,
  conduit?: SpacetimeConduit | null,
): SpacetimeVec3 {
  const c = spinePointAt(u, conduit);
  const f = spineFrameAt(u, conduit);
  const rad = tubeRadiusAt(u, conduit) * radialFrac;
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  return {
    x: c.x + (f.n.x * ca + f.b.x * sa) * rad,
    y: c.y + (f.n.y * ca + f.b.y * sa) * rad,
    z: c.z + (f.n.z * ca + f.b.z * sa) * rad,
  };
}

// -------------------------------------------------------------------------------------------------
// Focus Curve & Lookup Helpers (Shared by 3D Renderer & 2D Optical Disc)

/** C+D Gaussian smooth falloff focus score in [0.12, 1.0]. */
export function eventFocusScore(u: number, sliceU: number, windowHalfSpan: number): number {
  const dist = Math.abs(u - sliceU);
  const sigma = Math.max(0.002, windowHalfSpan * 0.92);
  return 0.12 + 0.88 * Math.exp(-0.5 * Math.pow(dist / sigma, 2));
}

/** Nearest event in `events` to `u` (filtered to `conduitId` if provided). */
export function nearestEventAtU(
  events: readonly SpacetimeEventNode[],
  u: number,
  conduitId?: string,
): SpacetimeEventNode | null {
  let best: SpacetimeEventNode | null = null;
  let bestDist = Infinity;
  for (const ev of events) {
    if (conduitId && ev.conduitId !== conduitId) continue;
    const d = Math.abs(ev.u - u);
    if (d < bestDist) {
      bestDist = d;
      best = ev;
    }
  }
  return best;
}

/** Find the stage index of an entity track active at normalized slice coordinate u. */
export function activeStageForU(ent: SpacetimeEntityTrack, u: number): number {
  if (!ent.stages.length) return 0;
  let idx = 0;
  for (let i = 0; i < ent.stages.length; i++) {
    if (ent.stages[i].u <= u + 0.012) idx = i;
  }
  return idx;
}

/** Map normalized u back to approximate tick via piecewise linear interpolation over sorted events. */
export function uToTick(model: SpacetimeSceneModel, u: number): number {
  const uc = Math.max(0, Math.min(1, u));
  if (!model.events.length) {
    return Math.round(model.minTick + (model.maxTick - model.minTick) * uc);
  }
  const evs = model.events;
  if (uc <= evs[0].u) return evs[0].tick;
  if (uc >= evs[evs.length - 1].u) return evs[evs.length - 1].tick;
  let lo = 0;
  let hi = evs.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >>> 1;
    if (evs[mid].u <= uc) lo = mid;
    else hi = mid;
  }
  const a = evs[lo];
  const b = evs[hi];
  const span = Math.max(1e-6, b.u - a.u);
  const f = (uc - a.u) / span;
  return Math.round(a.tick + (b.tick - a.tick) * f);
}

/** Map a real tick to normalized u on the model's monotonic hybrid axis. */
export function tickToU(model: SpacetimeSceneModel, tick: number): number {
  const evs = model.events;
  if (!evs.length) {
    const span = model.maxTick - model.minTick;
    return span > 0 ? Math.max(0, Math.min(1, (tick - model.minTick) / span)) : 0.5;
  }
  if (tick <= evs[0].tick) return evs[0].u;
  if (tick >= evs[evs.length - 1].tick) return evs[evs.length - 1].u;
  let lo = 0;
  let hi = evs.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >>> 1;
    if (evs[mid].tick <= tick) lo = mid;
    else hi = mid;
  }
  const a = evs[lo];
  const b = evs[hi];
  const span = Math.max(1e-6, b.tick - a.tick);
  const f = (tick - a.tick) / span;
  return Math.max(0, Math.min(1, a.u + (b.u - a.u) * f));
}

// -------------------------------------------------------------------------------------------------
// Internal Helpers for Scene Model Construction

function interpolateOrgScale(
  track: readonly SpacetimeOrgScalePoint[] | undefined,
  tick: number,
): { scaleWeight: number; tier: TimelineOrgScaleTier; dissolved: boolean } | null {
  if (!track || !track.length) return null;
  if (track.length === 1 || tick <= track[0].tick) {
    const p = track[0];
    return { scaleWeight: p.scaleWeight, tier: p.tier, dissolved: p.dissolved };
  }
  const last = track[track.length - 1];
  if (tick >= last.tick) {
    return { scaleWeight: last.scaleWeight, tier: last.tier, dissolved: last.dissolved };
  }
  let lo = 0;
  let hi = track.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >>> 1;
    if (track[mid].tick <= tick) lo = mid;
    else hi = mid;
  }
  const a = track[lo];
  const b = track[hi];
  const span = Math.max(1e-6, b.tick - a.tick);
  const f = (tick - a.tick) / span;
  const scaleWeight = Math.round(a.scaleWeight + (b.scaleWeight - a.scaleWeight) * f);
  const pick = f >= 0.5 ? b : a;
  return { scaleWeight, tier: pick.tier, dissolved: pick.dissolved };
}

/** Dynamic conduit stretch factor: 1.0x for small cards (<= 20 events), smoothly up to ~26x (~280 units for 1,800 events). */
export function conduitLengthScaleForCount(eventCount: number): number {
  if (eventCount <= 20) return 1.0;
  return Math.min(26, 1.0 + Math.pow(eventCount - 20, 0.72) * 0.11);
}

function buildPrimaryConduit(
  label: string,
  events: readonly SpacetimeEventNode[],
): SpacetimeConduit {
  const lengthScale = conduitLengthScaleForCount(events.length);
  const sampleCount = Math.round(SPINE_SAMPLES * Math.min(3.5, Math.sqrt(lengthScale)));
  const spinePoints: SpacetimeConduitSpinePoint[] = [];
  // Bucket event density along the spine with soft organic breathing (radius 1.55 ~ 1.73)
  const density = new Float64Array(sampleCount + 1);
  for (const ev of events) {
    const idx = Math.max(0, Math.min(sampleCount, Math.round(ev.u * sampleCount)));
    const w = ev.importance === 'global' ? 1.6 : ev.importance === 'major' ? 1.0 : 0.45;
    for (let k = -4; k <= 4; k++) {
      const j = idx + k;
      if (j < 0 || j > sampleCount) continue;
      density[j] += w * Math.exp(-0.5 * (k / 2.2) * (k / 2.2));
    }
  }
  let maxDens = 1;
  for (let i = 0; i <= sampleCount; i++) {
    if (density[i] > maxDens) maxDens = density[i];
  }

  const waveScale = Math.min(2.2, Math.sqrt(lengthScale));
  for (let i = 0; i <= sampleCount; i++) {
    const u = i / sampleCount;
    const x = (-4.40 + u * 8.80) * lengthScale + Math.sin(u * Math.PI * 1.35) * (0.26 * waveScale);
    const y = (-1.55 + u * 3.55) * lengthScale + Math.cos(u * Math.PI * 1.15) * (0.15 * waveScale);
    const z = (2.75 - u * 5.85) * lengthScale + Math.sin(u * Math.PI * 1.90) * (0.20 * waveScale);
    const bulge = Math.min(0.20, (density[i] / maxDens) * 0.18);
    spinePoints.push({ u, x, y, z, radius: ST3D_BASE_RADIUS + bulge });
  }
  return {
    id: 'main',
    label,
    kind: 'primary',
    colorHex: ST3D_COLOR_EVENT_DARK,
    startU: 0,
    endU: 1,
    spinePoints,
  };
}

/**
 * Logarithmic gap compression + event-volume floor monotonic axis in [0.03, 0.97].
 * Prevents multi-century ancient-history gaps from hogging the conduit while spreading dense
 * modern arcs smoothly across the tube.
 */
function computeLogCompressedAxis(sortedTicks: readonly number[]): {
  uOf: (tick: number, index: number) => number;
  nextGapOf: (tick: number) => number;
} {
  const n = sortedTicks.length;
  const pad = 0.03;
  const usable = 1 - pad * 2;
  if (n <= 1) return { uOf: () => 0.5, nextGapOf: () => 0 };

  const uniqueTicks: number[] = [];
  const counts: number[] = [];
  for (const t of sortedTicks) {
    if (!uniqueTicks.length || uniqueTicks[uniqueTicks.length - 1] !== t) {
      uniqueTicks.push(t);
      counts.push(1);
    } else {
      counts[counts.length - 1]++;
    }
  }
  const m = uniqueTicks.length;
  if (m <= 1) {
    return {
      uOf: (_t, idx) => pad + (idx / Math.max(1, n - 1)) * usable,
      nextGapOf: () => usable / Math.max(1, n - 1),
    };
  }

  // Compute median positive tick gap (robust to multi-century outliers)
  const posGaps: number[] = [];
  for (let i = 1; i < m; i++) {
    const dt = uniqueTicks[i] - uniqueTicks[i - 1];
    if (dt > 0) posGaps.push(dt);
  }
  posGaps.sort((a, b) => a - b);
  let medGap = 1;
  if (posGaps.length) {
    const mid = posGaps.length >>> 1;
    medGap = posGaps.length % 2 === 1
      ? posGaps[mid]
      : (posGaps[mid - 1] + posGaps[mid]) * 0.5;
    if (!Number.isFinite(medGap) || medGap <= 0) medGap = 1;
  }

  const cum = new Float64Array(m);
  cum[0] = 0;
  for (let i = 1; i < m; i++) {
    const dt = Math.max(0, uniqueTicks[i] - uniqueTicks[i - 1]);
    const segWeight = Math.max(0.05, 0.45 * Math.log1p(dt / medGap) + 0.55 * Math.sqrt(counts[i]));
    cum[i] = cum[i - 1] + segWeight;
  }
  const totalW = Math.max(1e-6, cum[m - 1]);

  const uByTick = new Map<number, number>();
  const gapByTick = new Map<number, number>();
  for (let i = 0; i < m; i++) {
    const ui = pad + (cum[i] / totalW) * usable;
    uByTick.set(uniqueTicks[i], ui);
    const nextU = i + 1 < m ? pad + (cum[i + 1] / totalW) * usable : (1 - pad);
    gapByTick.set(uniqueTicks[i], Math.max(0, nextU - ui));
  }

  return {
    uOf: (tick: number, idx: number) => uByTick.get(tick) ?? (pad + (idx / Math.max(1, n - 1)) * usable),
    nextGapOf: (tick: number) => gapByTick.get(tick) ?? 0,
  };
}

function shortDateLabel(tick: number, origin: { y: number; m: number; d: number } | null): string {
  const full = formatTick(tick, origin).replace(/ \(D-?\d+\)$/, '');
  return full.split(' ')[0] || full;
}

/** Collect all unique organization entity IDs referenced by events in `graph` (for pre-sampling M24 scales). */
export function collectGraphOrgIds(graph: SpacetimeGraphInput | null | undefined): string[] {
  if (!graph?.nodes?.length) return [];
  const seen = new Set<string>();
  for (const n of graph.nodes) {
    if (n.masked || !n.refs?.length) continue;
    for (const r of n.refs) {
      if (r.type === 'Organization' && r.id) seen.add(r.id);
    }
  }
  return [...seen].sort();
}

/** Pick up to `maxSamples` (default 12) evenly spaced ticks across a graph's time span for fast org scale sampling. */
export function selectOrgSampleTicks(graph: SpacetimeGraphInput | null | undefined, maxSamples = 12): number[] {
  if (!graph?.nodes?.length) return [];
  const ticks: number[] = [];
  for (const n of graph.nodes) {
    if (Number.isFinite(n.tick)) ticks.push(n.tick);
  }
  if (graph.nowTick !== null && Number.isFinite(graph.nowTick)) ticks.push(graph.nowTick);
  if (!ticks.length) return [];
  ticks.sort((a, b) => a - b);
  const uniq: number[] = [];
  for (const t of ticks) {
    if (!uniq.length || uniq[uniq.length - 1] !== t) uniq.push(t);
  }
  if (uniq.length <= maxSamples) return uniq;
  const out: number[] = [];
  for (let i = 0; i < maxSamples; i++) {
    const idx = Math.round((i / (maxSamples - 1)) * (uniq.length - 1));
    const val = uniq[idx];
    if (!out.length || out[out.length - 1] !== val) out.push(val);
  }
  return out;
}

// -------------------------------------------------------------------------------------------------
// Public Scene Model Builder

/**
 * Convert the currently filtered WorldLoom causal graph + optional M24 organization scale tracks into
 * a deterministic, blind-play safe `SpacetimeSceneModel` ready for both 3D WebGL & 2D Disc rendering.
 */
export function buildSpacetimeSceneModel(
  graph: SpacetimeGraphInput | null,
  opts: BuildSpacetimeModelOptions,
): SpacetimeSceneModel {
  const conduitLabel = opts.conduitLabel || (opts.mode === 'pack' ? '原作主线星带' : '本局时空星带');
  const maxEntsPerEv = Math.max(4, opts.maxEntitiesPerEvent ?? DEFAULT_MAX_ENTITIES_PER_EVENT);
  const origin = graph?.origin ?? null;

  // Fallback #1: Sparse / pure-order pack with no meaningful calendar dates
  const rawNodes = graph?.nodes || [];
  const finiteNodes = rawNodes.filter((n) => Number.isFinite(n.tick));
  const distinctFiniteTicks = new Set(finiteNodes.map((n) => n.tick));
  const useOrderFallback =
    Boolean(graph?.order?.scenes?.length)
    && (rawNodes.length === 0 || (opts.mode === 'pack' && rawNodes.length <= 3 && graph!.order!.scenes.length > rawNodes.length));

  if (useOrderFallback && graph?.order?.scenes?.length) {
    const scenes = graph.order.scenes;
    const n = scenes.length;
    const pad = 0.04;
    const usable = 1 - pad * 2;
    const events: SpacetimeEventNode[] = scenes.map((sc, i) => {
      const u = n <= 1 ? 0.5 : pad + (i / (n - 1)) * usable;
      const h = deterministicHash01(`order:${i}:${sc.title}`);
      const isFuture = i >= (graph.order?.at ?? 0);
      const masked = !opts.spoilers && isFuture;
      return {
        id: `order:${i}`,
        title: masked ? '未来事件已隐藏' : sc.title,
        conduitId: 'main',
        u,
        tick: i,
        when: `第 ${i + 1} 幕`,
        short: `第 ${i + 1} 幕`,
        summary: masked ? '' : (sc.summary || ''),
        lane: 'SOFT',
        status: isFuture ? 'future' : 'occurred',
        ...(masked ? { masked: true } : {}),
        importance: i === 0 || i === n - 1 ? 'global' : 'major',
        angle: ((h * TWO_PI) + i * 2.399963) % TWO_PI - Math.PI,
        rad: 0.20 + h * 0.36,
        entityIds: [],
        orderRank: i + 1,
      };
    });
    const causalEdges: SpacetimeEdge[] = [];
    for (let i = 0; i < events.length - 1; i++) {
      causalEdges.push({ from: events[i].id, to: events[i + 1].id, kind: 'precedes' });
    }
    const conduit = buildPrimaryConduit(conduitLabel, events);
    const atIdx = Math.max(0, Math.min(n - 1, (graph.order.at ?? 1) - 1));
    return {
      timeAxisKind: 'order',
      minTick: 0,
      maxTick: Math.max(0, n - 1),
      nowTick: graph.order.at > 0 ? atIdx : null,
      nowU: graph.order.at > 0 && events[atIdx] ? events[atIdx].u : null,
      origin: null,
      startLabel: '第 1 幕',
      endLabel: `第 ${n} 幕`,
      conduits: [conduit],
      events,
      causalEdges,
      entities: [],
      totalEventCount: events.length,
    };
  }

  // Fallback #2: Empty filtered graph
  if (!rawNodes.length) {
    const emptyConduit = buildPrimaryConduit(conduitLabel, []);
    return {
      timeAxisKind: 'calendar',
      minTick: 0,
      maxTick: 0,
      nowTick: graph?.nowTick ?? null,
      nowU: null,
      origin,
      startLabel: '起点',
      endLabel: '未来',
      conduits: [emptyConduit],
      events: [],
      causalEdges: [],
      entities: [],
      totalEventCount: 0,
    };
  }

  // Standard chronological or same-tick sequence mode
  const isCalendar = distinctFiniteTicks.size >= 2;
  const sortedNodes = [...rawNodes].sort((a, b) => {
    const ta = Number.isFinite(a.tick) ? a.tick : 0;
    const tb = Number.isFinite(b.tick) ? b.tick : 0;
    if (ta !== tb) return ta - tb;
    const ra = a.orderRank ?? Number.MAX_SAFE_INTEGER;
    const rb = b.orderRank ?? Number.MAX_SAFE_INTEGER;
    if (ra !== rb) return ra - rb;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  const sortedTicks = sortedNodes.map((n, i) => (Number.isFinite(n.tick) ? n.tick : i));
  const minTick = sortedTicks[0];
  const maxTick = sortedTicks[sortedTicks.length - 1];
  const axis = isCalendar
    ? computeLogCompressedAxis(sortedTicks)
    : {
        uOf: (_t: number, idx: number) => 0.04 + (idx / Math.max(1, sortedNodes.length - 1)) * 0.92,
        nextGapOf: () => 0.92 / Math.max(1, sortedNodes.length - 1),
      };

  // Pre-collect entities across all visible events to assign stable non-colliding base polar angles
  const entityMeta = new Map<string, { id: string; name: string; kind: 'person' | 'organization'; count: number }>();
  for (const n of sortedNodes) {
    if (n.masked || !n.refs?.length) continue;
    for (const r of n.refs) {
      if ((r.type !== 'Person' && r.type !== 'Organization') || !r.id) continue;
      const kind = r.type === 'Organization' ? 'organization' : 'person';
      const existing = entityMeta.get(r.id);
      if (existing) {
        existing.count++;
        if (!existing.name && r.name) existing.name = r.name;
      } else {
        entityMeta.set(r.id, { id: r.id, name: r.name || r.id, kind, count: 1 });
      }
    }
  }

  // Deterministic sector allocation sorted by hash so entities stay evenly distributed around the disc
  const orderedEntities = [...entityMeta.values()].sort(
    (a, b) => deterministicHash01(a.id) - deterministicHash01(b.id) || (a.id < b.id ? -1 : 1),
  );
  const entityBaseAngle = new Map<string, number>();
  const entityColor = new Map<string, string>();
  for (let i = 0; i < orderedEntities.length; i++) {
    const e = orderedEntities[i];
    const angle = (i / Math.max(1, orderedEntities.length)) * TWO_PI - Math.PI;
    entityBaseAngle.set(e.id, angle);
    entityColor.set(e.id, e.kind === 'organization' ? ST3D_COLOR_ORG : ST3D_COLOR_PERSON);
  }

  // Build event nodes + entity stage manifestations
  const events: SpacetimeEventNode[] = [];
  const eventById = new Map<string, SpacetimeEventNode>();
  const stagesByEntity = new Map<string, SpacetimeEntityStage[]>();
  let totalCappedEntities = 0;

  // Group events sharing the same tick so bursts spread cleanly without ever inverting order
  const sameTickTotal = new Map<number, number>();
  for (let i = 0; i < sortedNodes.length; i++) {
    const tk = sortedTicks[i];
    sameTickTotal.set(tk, (sameTickTotal.get(tk) || 0) + 1);
  }
  const sameTickCounter = new Map<number, number>();
  for (let i = 0; i < sortedNodes.length; i++) {
    const n = sortedNodes[i];
    const tick = sortedTicks[i];
    const baseU = axis.uOf(tick, i);
    const sameIdx = sameTickCounter.get(tick) || 0;
    const sameTotal = sameTickTotal.get(tick) || 1;
    sameTickCounter.set(tick, sameIdx + 1);
    const maxBurstSpan = Math.min(axis.nextGapOf(tick) * 0.65, 0.004);
    const burstOffset = sameTotal > 1 ? (sameIdx / sameTotal) * maxBurstSpan : 0;
    const u = Math.max(0.015, Math.min(0.985, baseU + burstOffset));

    const h = deterministicHash01(`ev:${n.id}`);
    const h2 = deterministicHash01(`evR:${n.id}`);
    const angle = ((h * TWO_PI) + (i * 0.618034 + sameIdx) * 2.399963) % TWO_PI - Math.PI; // golden-angle spiral spread
    const importance: SpacetimeEventImportance =
      n.lane === 'HARD' ? 'global'
        : n.lane === 'SOFT' || n.lane === 'RUNTIME' ? 'major'
          : 'minor';
    // Spacious cross-section radial distribution [0.18..0.62] with burst ring stratification
    const burstLayer = sameTotal > 1 ? ((sameIdx % 5) / 4) * 0.34 : h2 * 0.34;
    const rad = importance === 'global'
      ? 0.18 + burstLayer * 0.65 + h * 0.08
      : Math.min(0.62, 0.20 + burstLayer + h * 0.08);

    // Collect deduplicated person/organization participants for this event
    const rawParticipants: Array<{ id: string; kind: 'person' | 'organization'; prio: number }> = [];
    const seenEnt = new Set<string>();
    if (!n.masked && n.refs?.length) {
      for (const r of n.refs) {
        if ((r.type !== 'Person' && r.type !== 'Organization') || !r.id || seenEnt.has(r.id)) continue;
        seenEnt.add(r.id);
        const kind = r.type === 'Organization' ? 'organization' : 'person';
        const prio = (kind === 'organization' ? 4 : 0) + (r.kind === 'Actor' ? 2 : 1);
        rawParticipants.push({ id: r.id, kind, prio });
      }
    }
    rawParticipants.sort((a, b) => b.prio - a.prio || (a.id < b.id ? -1 : 1));
    const capped = rawParticipants.slice(0, maxEntsPerEv);
    const overflowCount = Math.max(0, rawParticipants.length - capped.length);
    if (overflowCount > 0) totalCappedEntities += overflowCount;

    const entityIds = capped.map((p) => p.id);
    const evNode: SpacetimeEventNode = {
      id: n.id,
      title: n.masked ? '未来事件已隐藏' : n.title,
      conduitId: 'main',
      u,
      tick,
      ...(n.tickHi !== undefined ? { tickHi: n.tickHi } : {}),
      when: n.masked ? (n.short || n.when) : n.when,
      short: n.short || n.when,
      summary: n.masked ? '' : n.summary,
      ...(n.account && !n.masked ? { account: n.account } : {}),
      lane: n.lane,
      ...(n.status ? { status: n.status } : {}),
      ...(n.masked ? { masked: true } : {}),
      importance,
      angle,
      rad,
      entityIds,
      ...(overflowCount > 0 ? { overflowEntityCount: overflowCount } : {}),
      ...(n.orderRank !== undefined ? { orderRank: n.orderRank } : {}),
      ...(n.floor !== undefined ? { floor: n.floor } : {}),
    };
    events.push(evNode);
    eventById.set(evNode.id, evNode);

    for (const p of capped) {
      const baseAng = entityBaseAngle.get(p.id) ?? 0;
      const jitter = (deterministicHash01(`${p.id}@${n.id}`) - 0.5) * 0.26;
      // Push entities onto a spacious outer ring [0.74..0.92] well clear of the inner event cluster [0.18..0.62]
      const stRad = p.kind === 'organization'
        ? 0.83 + deterministicHash01(`r:${p.id}@${n.id}`) * 0.09
        : 0.74 + deterministicHash01(`r:${p.id}@${n.id}`) * 0.11;
      const scaleInfo =
        p.kind === 'organization'
          ? interpolateOrgScale(opts.orgScaleTracks?.get(p.id), tick)
          : null;
      const stage: SpacetimeEntityStage = {
        eventId: evNode.id,
        conduitId: 'main',
        u,
        tick,
        when: evNode.when,
        angle: baseAng + jitter,
        rad: stRad,
        ...(scaleInfo
          ? {
              scaleWeight: scaleInfo.scaleWeight,
              tier: scaleInfo.tier,
              dissolved: scaleInfo.dissolved,
            }
          : p.kind === 'organization'
            ? { scaleWeight: 26, tier: 'local', dissolved: false }
            : {}),
      };
      let list = stagesByEntity.get(p.id);
      if (!list) {
        list = [];
        stagesByEntity.set(p.id, list);
      }
      list.push(stage);
    }
  }

  // Pure causal edges: ONLY Event -> Event edges from the causal graph (never entity cross-time links!)
  const causalEdges: SpacetimeEdge[] = [];
  const seenEdge = new Set<string>();
  for (const e of graph?.edges || []) {
    if (!e.from || !e.to || e.from === e.to) continue;
    if (!eventById.has(e.from) || !eventById.has(e.to)) continue;
    const key = `${e.from}|${e.to}|${e.kind}`;
    if (seenEdge.has(key)) continue;
    seenEdge.add(key);
    if (!CAUSAL_EDGE_KINDS.has(e.kind) && e.kind !== 'related') continue;
    const a = eventById.get(e.from)!;
    const b = eventById.get(e.to)!;
    causalEdges.push({
      from: e.from,
      to: e.to,
      kind: e.kind,
      ...(e.note ? { note: e.note } : {}),
      ...(a.conduitId !== b.conduitId ? { crossConduit: true } : {}),
    });
  }

  // Assemble entity tracks sorted by activity count descending
  const entities: SpacetimeEntityTrack[] = [];
  for (const meta of orderedEntities) {
    const stages = stagesByEntity.get(meta.id);
    if (!stages?.length) continue;
    stages.sort((a, b) => a.u - b.u || a.tick - b.tick);
    entities.push({
      entityId: meta.id,
      kind: meta.kind,
      name: meta.name,
      colorHex: entityColor.get(meta.id) || (meta.kind === 'organization' ? ST3D_COLOR_ORG : ST3D_COLOR_PERSON),
      baseAngle: entityBaseAngle.get(meta.id) ?? 0,
      baseRad: meta.kind === 'organization' ? 0.86 : 0.78,
      stages,
    });
  }
  entities.sort((a, b) => b.stages.length - a.stages.length || (a.entityId < b.entityId ? -1 : 1));

  const conduit = buildPrimaryConduit(conduitLabel, events);
  const nowTick = graph?.nowTick ?? null;
  let nowU: number | null = null;
  if (nowTick !== null && Number.isFinite(nowTick)) {
    const tmpModel: SpacetimeSceneModel = {
      timeAxisKind: isCalendar ? 'calendar' : 'order',
      minTick,
      maxTick,
      nowTick,
      nowU: null,
      origin,
      startLabel: '',
      endLabel: '',
      conduits: [conduit],
      events,
      causalEdges,
      entities,
      totalEventCount: events.length,
    };
    nowU = tickToU(tmpModel, nowTick);
  }

  const startLabel = isCalendar ? shortDateLabel(minTick, origin) : (events[0]?.short || '第 1 幕');
  const endLabel = isCalendar ? shortDateLabel(maxTick, origin) : (events[events.length - 1]?.short || `第 ${events.length} 幕`);
  const overflowNote = totalCappedEntities > 0
    ? `高密截面已按权重展示前 ${maxEntsPerEv} 位核心在场角色/组织（其余请点右侧档案查看）`
    : undefined;

  return {
    timeAxisKind: isCalendar ? 'calendar' : 'order',
    minTick,
    maxTick,
    nowTick,
    nowU,
    origin,
    startLabel,
    endLabel,
    conduits: [conduit],
    events,
    causalEdges,
    entities,
    totalEventCount: events.length,
    ...(overflowNote ? { overflowNote } : {}),
  };
}
