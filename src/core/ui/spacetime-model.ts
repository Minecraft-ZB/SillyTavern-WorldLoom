// Pure deterministic Spacetime Conduit scene model builder and shared 3D/2D spline math.
// Zero DOM, zero external packages, zero randomness. Shared by both the 2D optical disc and
// the lazy-loaded Three.js renderer (via src/core/index.ts).
import { formatTick } from '../domain/time';
import {
  DEFAULT_WORLD_COLORS,
  MAX_CONVERGENCE_WORLDS,
  isSyntheticConvergenceId,
  worldKeyOfId,
} from '../domain/world-convergence-keys';
import type { Id } from '../domain/types';
import {
  computeEffectiveTimeRate,
  mainToStage,
  realToVirtTick,
  sanitizeTimeSegments,
  subToStage,
  type ConvergenceConfig,
  type ConvergenceLink,
  type ConvergenceTimeSegment,
  type ConvergenceWorld,
} from '../domain/world-convergence';
import type { CrossWorldRipple } from '../domain/world-ripples';
import type {
  FutureFogSegment,
  GhostArchivedEvent,
  TemporalState,
} from '../domain/time-travel';
import type { TimelineOrgScaleTier } from './entity-timeline-card';
import type {
  SpacetimeConduit,
  SpacetimeConduitSpinePoint,
  SpacetimeEdge,
  SpacetimeEntityStage,
  SpacetimeEntityTrack,
  SpacetimeEventImportance,
  SpacetimeEventNode,
  SpacetimeFogSegment,
  SpacetimeOrgScalePoint,
  SpacetimePortalLink,
  SpacetimeRippleArc,
  SpacetimeSaveAnchorMarker,
  SpacetimeSceneModel,
  SpacetimeSpineFrame,
  SpacetimeTimeSegmentVisual,
  SpacetimeTransitCorridor,
  SpacetimeTravelerMemory,
  SpacetimeTrialStub,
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
  /** Optional entity display name map (e.g. from GraphData.entityNames). */
  entityNames?: Record<string, string>;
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
  /** Optional M26 multi-world convergence topology configuration. */
  convergence?: ConvergenceConfig | null;
  /** Optional M27 cross-world ripples for 3D pulse rings & cross-conduit arcs. */
  ripples?: readonly CrossWorldRipple[] | null;
  /** Optional M28 temporal travel state (ghost/excursion conduits, trial stubs, corridors, fog, anchors). */
  temporal?: TemporalState | null;
  /** Optional entity display name map for resolving M28 travelerEntityIds. */
  entityNames?: ReadonlyMap<Id, string>;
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

const ST3D_GHOST_COLORS = ['#a78bfa', '#c084fc', '#818cf8', '#a5b4fc'] as const;
const ST3D_EXCURSION_COLORS = ['#22d3ee', '#38bdf8', '#2dd4bf'] as const;
const ST3D_TRIAL_STUB_COLORS = ['#fb7185', '#fb923c', '#c084fc', '#f472b6', '#a78bfa'] as const;
const ST3D_TRAVELER_ORB_COLORS = ['#fbbf24', '#c084fc', '#fb923c', '#38bdf8', '#34d399'] as const;
const ST3D_FOG_MASKED_TITLE = '［迷雾未打听 · 已入账］';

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
  const hasSpine = Boolean(conduit && conduit.spinePoints.length >= 2);
  const loU = hasSpine ? conduit!.spinePoints[0].u : 0;
  const hiU = hasSpine ? conduit!.spinePoints[conduit!.spinePoints.length - 1].u : 1;
  const uc = Math.max(loU, Math.min(hiU, u));
  const p0 = spinePointAt(Math.max(loU, uc - eps), conduit);
  const p1 = spinePointAt(Math.min(hiU, uc + eps), conduit);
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

// -------------------------------------------------------------------------------------------------
// M26 Multi-World Strict Conduit Isolation Helpers (Shared by 3D Renderer, 2D Disc & Panel Shell)

const ENTITY_DEBUT_BUFFER = 0.025;

interface ModelIsolationIndex {
  evLen: number;
  cLen: number;
  pLen: number;
  eventById: Map<string, SpacetimeEventNode>;
  conduitById: Map<string, SpacetimeConduit>;
  crossEventIds: Set<string>;
}

const modelIsolationCache = new WeakMap<SpacetimeSceneModel, ModelIsolationIndex>();

function getIsolationIndex(model: SpacetimeSceneModel): ModelIsolationIndex {
  const pLen = model.portalLinks?.length ?? 0;
  const cached = modelIsolationCache.get(model);
  if (cached && cached.evLen === model.events.length && cached.cLen === model.conduits.length && cached.pLen === pLen) {
    return cached;
  }
  const eventById = new Map<string, SpacetimeEventNode>();
  const crossEventIds = new Set<string>();
  const portalEvIds = new Set<string>();
  for (const l of model.portalLinks || []) {
    if (l.eventId) portalEvIds.add(l.eventId);
  }
  for (const ev of model.events) {
    eventById.set(ev.id, ev);
    if (ev.isCrossWorld || portalEvIds.has(ev.id)) {
      crossEventIds.add(ev.id);
    }
  }
  const conduitById = new Map<string, SpacetimeConduit>();
  for (const c of model.conduits) {
    conduitById.set(c.id, c);
  }
  const next: ModelIsolationIndex = {
    evLen: model.events.length,
    cLen: model.conduits.length,
    pLen,
    eventById,
    conduitById,
    crossEventIds,
  };
  modelIsolationCache.set(model, next);
  return next;
}

function isTemporalConduit(c: SpacetimeConduit | null | undefined): boolean {
  return Boolean(c && (c.kind === 'ghost' || c.kind === 'trial'));
}

function findConduitByIdOrWorld(
  model: SpacetimeSceneModel,
  idOrWorld: string,
  u: number,
): SpacetimeConduit | null {
  const direct = getIsolationIndex(model).conduitById.get(idOrWorld);
  if (direct) return direct;
  const byWorld = model.conduits.filter((c) => !isTemporalConduit(c) && c.worldKey === idOrWorld);
  if (!byWorld.length) return null;
  const covering = byWorld.find((c) => u >= c.startU - 1e-6 && u <= c.endU + 1e-6);
  return covering ?? byWorld[0];
}

function findSplitConduitForWorld(
  model: SpacetimeSceneModel,
  worldKey: string | undefined,
): SpacetimeConduit | null {
  if (!worldKey) return null;
  return (
    model.conduits.find(
      (c) =>
        !isTemporalConduit(c)
        && c.worldKey === worldKey
        && Boolean(c.forkFrom)
        && (c.linkKind === 'split' || c.id === `${worldKey}_split`),
    ) ?? null
  );
}

function findPreMergeConduitForWorld(
  model: SpacetimeSceneModel,
  worldKey: string | undefined,
): SpacetimeConduit | null {
  if (!worldKey) return null;
  return model.conduits.find((c) => !isTemporalConduit(c) && c.worldKey === worldKey && Boolean(c.mergeTo)) ?? null;
}

function isPortalCrossEventForConduit(
  ev: SpacetimeEventNode,
  conduit: SpacetimeConduit,
  model: SpacetimeSceneModel,
): boolean {
  if (!ev.isCrossWorld) return false;
  const links = model.portalLinks;
  if (!links?.length) return ev.conduitId === conduit.id;
  for (const l of links) {
    if (l.fromConduitId !== conduit.id && l.toConduitId !== conduit.id) continue;
    if (l.eventId && l.eventId === ev.id) return true;
    if (l.omenU !== undefined && ev.id.startsWith('w_conv__omen_') && Math.abs(ev.u - l.omenU) <= 0.02) {
      return true;
    }
    if (!l.eventId && Math.abs(l.atU - ev.u) <= 0.005) return true;
  }
  return false;
}

function isAnyPortalEvent(ev: SpacetimeEventNode, model: SpacetimeSceneModel): boolean {
  if (ev.isCrossWorld) return true;
  return getIsolationIndex(model).crossEventIds.has(ev.id);
}

function effectiveFocusForFilter(
  model: SpacetimeSceneModel,
  focusedConduitId?: string,
  worldFilter?: string,
): string | undefined {
  const idx = getIsolationIndex(model);
  if (focusedConduitId) {
    const focused = idx.conduitById.get(focusedConduitId);
    if (isTemporalConduit(focused)) return focused!.id;
  }
  if (worldFilter && worldFilter !== 'all' && worldFilter !== 'cross') {
    const direct = idx.conduitById.get(worldFilter);
    if (direct) return direct.id;
    const byWorld = model.conduits.find((c) => !isTemporalConduit(c) && c.worldKey === worldFilter);
    if (byWorld) return byWorld.id;
  }
  return focusedConduitId;
}

/**
 * Resolve which conduit owns the active cross-section at normalized slice coordinate `u`.
 * Handles dual-bounded temporal excursions (`forkFrom && mergeTo`), seamless handoff across `mergeTo`
 * junctions into the shared main trunk, and `forkFrom` splits / ghost / trial branches.
 */
export function activeConduitAtU(
  model: SpacetimeSceneModel,
  u: number,
  focusedConduitId?: string,
): SpacetimeConduit | null {
  if (!model.conduits.length) return null;
  const idx = getIsolationIndex(model);
  const main = idx.conduitById.get('main') ?? model.conduits[0];
  if (model.conduits.length <= 1) return main;
  if (!focusedConduitId) return main;

  const focused = findConduitByIdOrWorld(model, focusedConduitId, u);
  if (!focused) return main;

  // Dual-bounded branch (e.g. M28 past excursion): stays on excursion inside [forkFrom.atU, mergeTo.atU],
  // automatically falls back to its parent trunk outside the interval.
  if (focused.forkFrom && focused.mergeTo) {
    const lo = Math.min(focused.forkFrom.atU, focused.mergeTo.atU);
    const hi = Math.max(focused.forkFrom.atU, focused.mergeTo.atU);
    if (u >= lo - 1e-6 && u <= hi + 1e-6) return focused;
    return idx.conduitById.get(focused.forkFrom.conduitId)
      ?? idx.conduitById.get(focused.mergeTo.conduitId)
      ?? main;
  }

  if (focused.mergeTo) {
    if (u < focused.mergeTo.atU) return focused;
    const splitBranch = findSplitConduitForWorld(model, focused.worldKey);
    if (splitBranch?.forkFrom && u > splitBranch.forkFrom.atU) return splitBranch;
    return idx.conduitById.get(focused.mergeTo.conduitId) ?? main;
  }

  if (focused.forkFrom) {
    const temporalBranch = isTemporalConduit(focused);
    if (temporalBranch ? (u >= focused.forkFrom.atU - 1e-6) : (u > focused.forkFrom.atU)) {
      return focused;
    }
    if (!temporalBranch) {
      const preMerge = findPreMergeConduitForWorld(model, focused.worldKey);
      if (preMerge?.mergeTo && u < preMerge.mergeTo.atU) return preMerge;
    }
    return idx.conduitById.get(focused.forkFrom.conduitId) ?? main;
  }

  // Parallel conduit (or 'main')
  if (focused.id !== 'main') {
    const splitBranch = findSplitConduitForWorld(model, focused.worldKey);
    if (splitBranch?.forkFrom && u > splitBranch.forkFrom.atU) return splitBranch;
  }
  return focused;
}

/**
 * Strict multi-conduit isolation check for an event node at `sliceU`.
 * Single-conduit always returns `true`. Before a `full_merge`, primary & secondary worlds never bleed into each other.
 * Temporal branches (ghost / excursion / trial) strictly isolate their own events.
 */
export function isEventInActiveConduit(
  ev: SpacetimeEventNode,
  model: SpacetimeSceneModel,
  sliceU: number,
  focusedConduitId?: string,
  worldFilter?: string,
): boolean {
  if (model.conduits.length <= 1) return true;
  if (worldFilter === 'cross') {
    return isAnyPortalEvent(ev, model);
  }

  const focusId = effectiveFocusForFilter(model, focusedConduitId, worldFilter);
  const active = activeConduitAtU(model, sliceU, focusId);
  if (!active) return true;

  if (isTemporalConduit(active)) {
    return ev.conduitId === active.id;
  }

  if (active.id === 'main') {
    if (ev.conduitId === 'main') return true;
    return isPortalCrossEventForConduit(ev, active, model);
  }

  if (active.mergeTo && sliceU < active.mergeTo.atU) {
    if (ev.conduitId === active.id) return true;
    if (ev.conduitId === active.mergeTo.conduitId && ev.u >= active.mergeTo.atU) return true;
    const splitBranch = findSplitConduitForWorld(model, active.worldKey);
    if (splitBranch && ev.conduitId === splitBranch.id) return true;
    return isPortalCrossEventForConduit(ev, active, model);
  }

  if (active.forkFrom) {
    if (ev.conduitId === active.id) return true;
    const preMerge = findPreMergeConduitForWorld(model, active.worldKey);
    if (preMerge?.mergeTo) {
      if (ev.conduitId === preMerge.id) return true;
      if (
        ev.conduitId === active.forkFrom.conduitId
        && ev.u >= preMerge.mergeTo.atU
        && ev.u <= active.forkFrom.atU
      ) {
        return true;
      }
    } else if (ev.conduitId === active.forkFrom.conduitId && ev.u <= active.forkFrom.atU) {
      return true;
    }
    return isPortalCrossEventForConduit(ev, active, model);
  }

  // Parallel conduit (bridge_portal / high_tier_leak)
  if (ev.conduitId === active.id) return true;
  return isPortalCrossEventForConduit(ev, active, model);
}

/**
 * Strict multi-conduit isolation check for an entity track at `sliceU`.
 * Checks the entity's nearest active stage at `sliceU` (with a small pre-debut buffer, strictly clamped at merge barriers)
 * so post-merge stages never leak a character back across the pre-merge boundary into another world,
 * and temporal branch stages never bleed into main/world conduits.
 */
export function isEntityInActiveConduit(
  ent: SpacetimeEntityTrack,
  model: SpacetimeSceneModel,
  sliceU: number,
  focusedConduitId?: string,
  worldFilter?: string,
): boolean {
  if (model.conduits.length <= 1) return true;
  if (!ent.stages.length) return false;

  const idx = getIsolationIndex(model);

  if (worldFilter === 'cross') {
    if (ent.worldKey === 'cross') return true;
    return ent.stages.some((st) => idx.crossEventIds.has(st.eventId));
  }

  const focusId = effectiveFocusForFilter(model, focusedConduitId, worldFilter);
  const active = activeConduitAtU(model, sliceU, focusId);
  if (!active) return true;

  if (isTemporalConduit(active)) {
    return ent.stages.some((st) => st.conduitId === active.id);
  }

  // Exclude stages belonging to ghost/trial temporal branches when evaluating a live world conduit
  const liveStages = ent.stages.filter((st) => !isTemporalConduit(idx.conduitById.get(st.conduitId)));
  if (!liveStages.length) return false;

  const ownMergeConduit = findPreMergeConduitForWorld(model, ent.worldKey);

  // Clamp debut buffer strictly below merge barriers so post-merge stages never leak pre-merge
  let scanLimit = sliceU + ENTITY_DEBUT_BUFFER;
  if (active.mergeTo && sliceU < active.mergeTo.atU) {
    scanLimit = Math.min(scanLimit, active.mergeTo.atU - 1e-6);
  }
  if (ownMergeConduit?.mergeTo && sliceU < ownMergeConduit.mergeTo.atU && active.id !== ownMergeConduit.id) {
    scanLimit = Math.min(scanLimit, ownMergeConduit.mergeTo.atU - 1e-6);
  }

  let activeStage: SpacetimeEntityStage | null = null;
  for (let i = 0; i < liveStages.length; i++) {
    if (liveStages[i].u <= scanLimit) activeStage = liveStages[i];
    else break;
  }

  const stageMatchesPortal = (st: SpacetimeEntityStage): boolean => {
    const ev = idx.eventById.get(st.eventId);
    return Boolean(ev && isPortalCrossEventForConduit(ev, active, model));
  };

  if (activeStage) {
    if (activeStage.conduitId === active.id) return true;
    const src = idx.conduitById.get(activeStage.conduitId);
    if (src?.mergeTo && src.mergeTo.conduitId === active.id && sliceU >= src.mergeTo.atU) {
      return true;
    }
    if (active.forkFrom && sliceU > active.forkFrom.atU) {
      if (
        ent.worldKey === active.worldKey
        && activeStage.conduitId === active.forkFrom.conduitId
        && activeStage.u <= active.forkFrom.atU
      ) {
        return true;
      }
    }
    return stageMatchesPortal(activeStage);
  }

  // No stage <= scanLimit yet (entity has not debuted at sliceU).
  // Allow upcoming debut only if its first stage is natively on the active conduit (and not from an unmerged other world).
  const firstStage = liveStages[0];
  if (ownMergeConduit?.mergeTo && sliceU < ownMergeConduit.mergeTo.atU && active.id !== ownMergeConduit.id) {
    return false;
  }
  if (firstStage.conduitId === active.id) return true;
  return stageMatchesPortal(firstStage);
}

/** Find the nearest event to `u` strictly within the active conduit / world filter. */
export function nearestEventInActiveConduit(
  model: SpacetimeSceneModel,
  u: number,
  focusedConduitId?: string,
  worldFilter?: string,
): SpacetimeEventNode | null {
  let best: SpacetimeEventNode | null = null;
  let bestDist = Infinity;
  for (const ev of model.events) {
    if (!isEventInActiveConduit(ev, model, u, focusedConduitId, worldFilter)) continue;
    const d = Math.abs(ev.u - u);
    if (d < bestDist) {
      bestDist = d;
      best = ev;
    }
  }
  return best;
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
  opts?: { totalEventCount?: number; colorHex?: string; worldKey?: string },
): SpacetimeConduit {
  const lengthScale = conduitLengthScaleForCount(opts?.totalEventCount ?? events.length);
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
    colorHex: opts?.colorHex || ST3D_COLOR_EVENT_DARK,
    startU: 0,
    endU: 1,
    ...(opts?.worldKey ? { worldKey: opts.worldKey } : {}),
    spinePoints,
  };
}

const MIN_CONDUIT_CLEARANCE = 3.5 * ST3D_BASE_RADIUS; // >= 5.425 safe separation across all 8 dual-ring slots

/**
 * Dual-ring concentric constellation offsets for up to 8 worlds (primary at (0, 0), slots 1..7).
 * Inner ring (slots 1..3): radius 5.6 (balanced 2–4 world composition, >= 5.5).
 * Outer ring (slots 4..7): staggered radius 9.8–10.6.
 * All 28 center-to-center pairs satisfy Euclidean distance >= 5.600 >= 3.5 * ST3D_BASE_RADIUS (5.425).
 */
const DUAL_RING_SLOTS: ReadonlyArray<{ deg: number; radius: number }> = [
  { deg: -25, radius: 5.6 },   // slot 1: inner right-down
  { deg: 145, radius: 5.6 },   // slot 2: inner left-up
  { deg: -145, radius: 5.6 },  // slot 3: inner left-down
  { deg: 32, radius: 9.8 },    // slot 4: outer right-up
  { deg: 88, radius: 9.8 },    // slot 5: outer top
  { deg: -85, radius: 9.8 },   // slot 6: outer bottom
  { deg: 180, radius: 10.6 },  // slot 7: outer far-left
];

function clampNum(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lateralSlotOffset(slot: number): { dn: number; db: number } {
  const idx = Math.max(1, Math.floor(slot)) - 1;
  const spec =
    idx < DUAL_RING_SLOTS.length
      ? DUAL_RING_SLOTS[idx]
      : {
          deg: ((idx - DUAL_RING_SLOTS.length) * 51.43 + 15) % 360,
          radius: 14.5 + Math.floor((idx - DUAL_RING_SLOTS.length) / 7) * 4.5,
        };
  const rad = (spec.deg * Math.PI) / 180;
  const r = Math.max(spec.radius, MIN_CONDUIT_CLEARANCE);
  return {
    dn: Math.cos(rad) * r,
    db: Math.sin(rad) * r,
  };
}

function rippleArcColorHex(rip: Pick<CrossWorldRipple, 'linkKind' | 'radius'>): string {
  if (rip.linkKind === 'high_tier_leak') return '#c084fc';
  if (rip.radius === 'global') return '#facc15';
  if (rip.radius === 'regional') return '#22d3ee';
  return '#38bdf8';
}

function formatRippleDelayPlain(delayMinutes: number): string {
  const mins = Math.max(0, Math.round(Number.isFinite(delayMinutes) ? delayMinutes : 0));
  if (mins < 60) return `${mins} 分钟`;
  if (mins < 1440) {
    const h = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem > 0 ? `${h} 小时 ${rem} 分钟` : `${h} 小时`;
  }
  const d = Math.floor(mins / 1440);
  const remH = Math.floor((mins % 1440) / 60);
  return remH > 0 ? `${d} 天 ${remH} 小时` : `${d} 天`;
}

function rippleRadiusPlainLabel(radius: CrossWorldRipple['radius']): string {
  if (radius === 'global') return '全境巨变';
  if (radius === 'regional') return '区域震荡';
  return '局部';
}

function linkPriority(kind: ConvergenceLink['kind']): number {
  if (kind === 'full_merge') return 3;
  if (kind === 'bridge_portal') return 2;
  return 1;
}

function pickPrimaryLinkForWorld(
  worldKey: string,
  links: readonly ConvergenceLink[],
): ConvergenceLink | null {
  let best: ConvergenceLink | null = null;
  let bestPrio = -1;
  for (const l of links) {
    if (l.toWorldKey !== worldKey && l.fromWorldKey !== worldKey) continue;
    const p = linkPriority(l.kind);
    if (
      p > bestPrio
      || (p === bestPrio && best && (l.atTick < best.atTick || (l.atTick === best.atTick && l.id < best.id)))
    ) {
      best = l;
      bestPrio = p;
    }
  }
  return best;
}

/** Monotonic first-occurrence tick -> u mapper over sorted events for convergence junction placement. */
function tickToUInternal(
  events: readonly SpacetimeEventNode[],
  minTick: number,
  maxTick: number,
  tick: number,
): number {
  if (!events.length) {
    const span = maxTick - minTick;
    return span > 0 ? clampNum((tick - minTick) / span, 0, 1) : 0.5;
  }
  if (tick <= events[0].tick) return events[0].u;
  const last = events[events.length - 1];
  if (tick > last.tick) return last.u;
  // Binary search lower_bound: first event with ev.tick >= tick
  let lo = 0;
  let hi = events.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (events[mid].tick < tick) lo = mid + 1;
    else hi = mid;
  }
  const hiEv = events[lo];
  if (hiEv.tick === tick || lo === 0) return hiEv.u;
  const loEv = events[lo - 1];
  const span = Math.max(1e-6, hiEv.tick - loEv.tick);
  const f = (tick - loEv.tick) / span;
  return clampNum(loEv.u + (hiEv.u - loEv.u) * f, 0, 1);
}

function buildSecondaryConduit(
  mainConduit: SpacetimeConduit,
  world: ConvergenceWorld,
  slot: number,
  opts: {
    id: string;
    startU: number;
    endU: number;
    linkKind?: SpacetimeConduit['linkKind'];
    mergeTo?: { conduitId: string; atU: number };
    forkFrom?: { conduitId: string; atU: number };
    enteredAtU?: number;
    events: readonly SpacetimeEventNode[];
  },
): SpacetimeConduit {
  const { dn, db } = lateralSlotOffset(slot);
  const uSpan = Math.max(1e-4, opts.endU - opts.startU);
  const baseSamples = Math.max(SPINE_SAMPLES, mainConduit.spinePoints.length - 1);
  const sampleCount = Math.max(24, Math.round(baseSamples * uSpan));
  const density = new Float64Array(sampleCount + 1);
  for (const ev of opts.events) {
    const frac = clampNum((ev.u - opts.startU) / uSpan, 0, 1);
    const idx = Math.max(0, Math.min(sampleCount, Math.round(frac * sampleCount)));
    const w = ev.importance === 'global' ? 1.5 : ev.importance === 'major' ? 1.0 : 0.45;
    for (let k = -3; k <= 3; k++) {
      const j = idx + k;
      if (j < 0 || j > sampleCount) continue;
      density[j] += w * Math.exp(-0.5 * (k / 2.0) * (k / 2.0));
    }
  }
  let maxDens = 1;
  for (let i = 0; i <= sampleCount; i++) {
    if (density[i] > maxDens) maxDens = density[i];
  }

  const spinePoints: SpacetimeConduitSpinePoint[] = [];
  for (let i = 0; i <= sampleCount; i++) {
    const frac = i / sampleCount;
    const u = i === 0 ? opts.startU : i === sampleCount ? opts.endU : opts.startU + frac * uSpan;
    const p = spinePointAt(u, mainConduit);
    const f = spineFrameAt(u, mainConduit);

    let offsetFactor = 1.0;
    let radiusTaper = 1.0;
    if (opts.mergeTo) {
      // Hold full safe clearance across isolated pre-merge history, then smoothly converge into mainConduit via 1 - smoothstep(t)
      const rampStart = 0.55;
      const t = frac <= rampStart ? 0 : (frac - rampStart) / (1 - rampStart);
      offsetFactor = 1 - smoothstep(t);
      if (frac > 0.88) {
        radiusTaper = 1 - 0.24 * smoothstep((frac - 0.88) / 0.12);
      }
    } else if (opts.forkFrom) {
      // Smoothly fork out from mainConduit via smoothstep(t) into full lateral slot clearance
      const rampEnd = 0.45;
      const t = frac >= rampEnd ? 1 : frac / rampEnd;
      offsetFactor = smoothstep(t);
      if (frac < 0.12) {
        radiusTaper = 0.78 + 0.22 * smoothstep(frac / 0.12);
      }
    }

    const ox = (f.n.x * dn + f.b.x * db) * offsetFactor;
    const oy = (f.n.y * dn + f.b.y * db) * offsetFactor;
    const oz = (f.n.z * dn + f.b.z * db) * offsetFactor;
    const bulge = Math.min(0.16, (density[i] / maxDens) * 0.14);
    const radius = (ST3D_BASE_RADIUS * 0.94 + bulge) * radiusTaper;
    spinePoints.push({
      u,
      x: p.x + ox,
      y: p.y + oy,
      z: p.z + oz,
      radius,
    });
  }

  return {
    id: opts.id,
    label: world.label || world.worldKey,
    kind: 'branch',
    colorHex: world.colorHex || DEFAULT_WORLD_COLORS[slot % DEFAULT_WORLD_COLORS.length],
    startU: opts.startU,
    endU: opts.endU,
    worldKey: world.worldKey,
    ...(opts.linkKind ? { linkKind: opts.linkKind } : {}),
    ...(opts.mergeTo ? { mergeTo: opts.mergeTo } : {}),
    ...(opts.forkFrom ? { forkFrom: opts.forkFrom } : {}),
    ...(opts.enteredAtU !== undefined ? { enteredAtU: opts.enteredAtU } : {}),
    spinePoints,
  };
}

function formatOmegaDurationZh(days: number): string {
  const d = Math.max(1, Math.round(days));
  if (d >= 730) {
    const yrs = Math.round((d / 365.25) * 10) / 10;
    return `${yrs} 年`;
  }
  if (d >= 60) {
    const mos = Math.round((d / 30.4) * 10) / 10;
    return `${mos} 个月`;
  }
  return `${d} 天`;
}

/**
 * M28.5: Deform a conduit's 3D spine into genuine smooth Ω detour arches for `omega` segments
 * and attach `timeSegments` visual metadata for both `omega` folds and local `rate` segments.
 * Strictly skipped for `full_merge` secondary worlds.
 */
function applyConduitTimeSegments(
  conduit: SpacetimeConduit,
  rawSegments: readonly ConvergenceTimeSegment[] | undefined,
  opts: {
    archDir: 'up' | 'out';
    slot?: number;
    toStage: (origTick: number) => number;
    stageToU: (stageTick: number) => number;
  },
): void {
  const segs = sanitizeTimeSegments(rawSegments);
  if (!segs.length || conduit.spinePoints.length < 2) return;

  const uLoBound = conduit.spinePoints[0].u;
  const uHiBound = conduit.spinePoints[conduit.spinePoints.length - 1].u;
  const uTotal = uHiBound - uLoBound;
  if (uTotal <= 0.04) return;

  // Determine outward normal/binormal direction for Ω arches (primary: +b upward; secondary: radially outward)
  let dirN = 0;
  let dirB = 1;
  if (opts.archDir === 'out' && typeof opts.slot === 'number' && opts.slot >= 1) {
    const off = lateralSlotOffset(opts.slot);
    const len = Math.max(1e-4, Math.hypot(off.dn, off.db));
    dirN = off.dn / len;
    dirB = off.db / len;
  }

  // Snapshot base smooth spine BEFORE deforming so multiple segments never compound on each other
  const baseConduit: SpacetimeConduit = {
    ...conduit,
    spinePoints: conduit.spinePoints.map((p) => ({ ...p })),
  };

  interface MappedSeg {
    seg: ConvergenceTimeSegment;
    startU: number;
    endU: number;
    durationDays: number;
    archHeight: number;
  }
  const mapped: MappedSeg[] = [];
  const margin = Math.min(0.015, uTotal * 0.05);
  for (const seg of segs) {
    const st0 = opts.toStage(seg.startTick);
    const st1 = opts.toStage(seg.endTick);
    let u0 = clampNum(opts.stageToU(Math.min(st0, st1)), uLoBound + margin, uHiBound - margin);
    let u1 = clampNum(opts.stageToU(Math.max(st0, st1)), uLoBound + margin, uHiBound - margin);
    const minVisualWidth = seg.kind === 'omega' ? Math.min(0.042, uTotal * 0.14) : Math.min(0.024, uTotal * 0.08);
    if (u1 - u0 < minVisualWidth) {
      const mid = (u0 + u1) * 0.5;
      u0 = clampNum(mid - minVisualWidth * 0.5, uLoBound + margin, uHiBound - margin - minVisualWidth);
      u1 = clampNum(u0 + minVisualWidth, uLoBound + margin, uHiBound - margin);
    }
    if (u1 - u0 <= 0.005) continue;
    // Prevent visual overlap with already-placed segments on the same conduit
    if (mapped.length > 0 && u0 < mapped[mapped.length - 1].endU + 0.004) {
      u0 = mapped[mapped.length - 1].endU + 0.004;
      if (u1 - u0 <= 0.006) continue;
    }
    const durationDays = Math.max(1, Math.round((seg.endTick - seg.startTick) / 1440));
    const archHeight = seg.kind === 'omega'
      ? clampNum(ST3D_BASE_RADIUS * 1.9 + Math.log1p(durationDays / 180) * 0.48, 2.6, 4.8)
      : 0;
    mapped.push({ seg, startU: u0, endU: u1, durationDays, archHeight });
  }
  if (!mapped.length) return;

  const omegaSegs = mapped.filter((m) => m.seg.kind === 'omega');
  if (omegaSegs.length > 0) {
    // Build merged sorted u-sample set containing base spine points outside omega intervals + 17 dense points per omega arch
    const sampleUs: number[] = [];
    for (const p of baseConduit.spinePoints) {
      const insideAny = omegaSegs.some((m) => p.u > m.startU - 1e-4 && p.u < m.endU + 1e-4);
      if (!insideAny) sampleUs.push(p.u);
    }
    const ARCH_STEPS = 16;
    for (const m of omegaSegs) {
      for (let k = 0; k <= ARCH_STEPS; k++) {
        sampleUs.push(m.startU + (k / ARCH_STEPS) * (m.endU - m.startU));
      }
    }
    sampleUs.sort((a, b) => a - b);
    const dedupUs: number[] = [];
    for (const u of sampleUs) {
      if (!dedupUs.length || u - dedupUs[dedupUs.length - 1] > 1e-5) {
        dedupUs.push(u);
      }
    }

    const nextSpine: SpacetimeConduitSpinePoint[] = [];
    for (const u of dedupUs) {
      const baseP = spinePointAt(u, baseConduit);
      const baseRad = tubeRadiusAt(u, baseConduit);
      const hitOmega = omegaSegs.find((m) => u >= m.startU - 1e-5 && u <= m.endU + 1e-5);
      if (!hitOmega) {
        nextSpine.push({ u, x: baseP.x, y: baseP.y, z: baseP.z, radius: baseRad });
      } else {
        const f = clampNum((u - hitOmega.startU) / Math.max(1e-5, hitOmega.endU - hitOmega.startU), 0, 1);
        const frame = spineFrameAt(u, baseConduit);
        const s = Math.sin(f * Math.PI);
        const lift = Math.pow(Math.max(0, s), 1.35) * hitOmega.archHeight;
        const ox = (frame.n.x * dirN + frame.b.x * dirB) * lift;
        const oy = (frame.n.y * dirN + frame.b.y * dirB) * lift;
        const oz = (frame.n.z * dirN + frame.b.z * dirB) * lift;
        const radScale = 1 - 0.14 * s;
        nextSpine.push({
          u,
          x: baseP.x + ox,
          y: baseP.y + oy,
          z: baseP.z + oz,
          radius: baseRad * radScale,
        });
      }
    }
    conduit.spinePoints = nextSpine;
  }

  // Emit visual descriptors computed against the FINAL deformed spine so apex/collars match geometry 1:1
  const visuals: SpacetimeTimeSegmentVisual[] = mapped.map((m) => {
    const midU = (m.startU + m.endU) * 0.5;
    const entryPos = spinePointAt(m.startU, conduit);
    const exitPos = spinePointAt(m.endU, conduit);
    const apexPos = spinePointAt(midU, conduit);
    if (m.seg.kind === 'omega') {
      const colorHex = opts.archDir === 'up' ? '#22d3ee' : '#fbbf24';
      return {
        id: m.seg.id,
        kind: 'omega',
        startU: m.startU,
        endU: m.endU,
        origStartTick: m.seg.startTick,
        origEndTick: m.seg.endTick,
        durationDays: m.durationDays,
        label: `Ω 绕行 ${formatOmegaDurationZh(m.durationDays)}（历史完整保留）`,
        colorHex,
        archDir: opts.archDir,
        apexPos,
        entryPos,
        exitPos,
      };
    }
    const r = Math.round((m.seg.rate ?? 1) * 100) / 100;
    const isFast = r > 1;
    return {
      id: m.seg.id,
      kind: 'rate',
      startU: m.startU,
      endU: m.endU,
      origStartTick: m.seg.startTick,
      origEndTick: m.seg.endTick,
      durationDays: m.durationDays,
      rate: r,
      label: isFast ? `⚡ 局部加速 ${r}×` : `🐢 局部慢放 ${r}×`,
      colorHex: isFast ? '#fb923c' : '#a78bfa',
      archDir: opts.archDir,
      apexPos,
      entryPos,
      exitPos,
    };
  });
  conduit.timeSegments = visuals;
}

function computeTemporalLateralOffset(opts: {
  isMultiWorld: boolean;
  parentSlot: number | null;
  branchKind: 'rewind_ghost' | 'excursion' | 'trial_stub';
  indexInGroup: number;
}): { dn: number; db: number } {
  const { isMultiWorld, parentSlot, branchKind, indexInGroup: k } = opts;

  if (!isMultiWorld) {
    // Single-world spatial offsets:
    // - rewind_ghost: curves upper-left (-0.25n + 3.1b)
    // - excursion: arches upper-right (+2.2n + 2.3b) and smoothly rejoins parent
    // - trial_stub: fans downward along -b with alternating ±0.45n stagger
    if (branchKind === 'rewind_ghost') {
      return { dn: -0.25 - k * 0.65, db: 3.1 + k * 0.45 };
    }
    if (branchKind === 'excursion') {
      return { dn: 2.2 + k * 0.65, db: 2.3 + k * 0.45 };
    }
    const sign = k % 2 === 0 ? -1 : 1;
    return {
      dn: sign * 0.45 * (1 + Math.floor(k / 2) * 0.35),
      db: -(2.45 + k * 0.62),
    };
  }

  if (parentSlot === null) {
    // 2–8 worlds primary conduit: strictly inside inner-ring clearance (< 5.6 - 1.55 = 4.05)
    // Uses +60° (ghost) / +30° (excursion) / -85° (trial_stub), radius 2.4..3.4
    if (branchKind === 'rewind_ghost') {
      const deg = 60 + (k % 3) * 11;
      const rad = (deg * Math.PI) / 180;
      const r = clampNum(2.75 + k * 0.24, 2.4, 3.4);
      return { dn: Math.cos(rad) * r, db: Math.sin(rad) * r };
    }
    if (branchKind === 'excursion') {
      const deg = 28 + (k % 3) * 10;
      const rad = (deg * Math.PI) / 180;
      const r = clampNum(2.65 + k * 0.22, 2.4, 3.35);
      return { dn: Math.cos(rad) * r, db: Math.sin(rad) * r };
    }
    const sign = k % 2 === 0 ? -1 : 1;
    const deg = -85 + sign * (7 + Math.floor(k / 2) * 6);
    const rad = (deg * Math.PI) / 180;
    const r = clampNum(2.45 + k * 0.24, 2.4, 3.4);
    return { dn: Math.cos(rad) * r, db: Math.sin(rad) * r };
  }

  // Secondary world (slots 1..7): grow radially outward along (cos θ, sin θ) of its slot
  const slotIdx = Math.max(1, Math.floor(parentSlot)) - 1;
  const spec =
    slotIdx < DUAL_RING_SLOTS.length
      ? DUAL_RING_SLOTS[slotIdx]
      : {
          deg: ((slotIdx - DUAL_RING_SLOTS.length) * 51.43 + 15) % 360,
          radius: 14.5 + Math.floor((slotIdx - DUAL_RING_SLOTS.length) / 7) * 4.5,
        };
  const theta = (spec.deg * Math.PI) / 180;
  const urN = Math.cos(theta);
  const urB = Math.sin(theta);
  const utN = -urB;
  const utB = urN;

  if (branchKind === 'rewind_ghost') {
    const out = 2.65 + k * 0.45;
    const tan = (k % 2 === 0 ? 1 : -1) * 0.42;
    return { dn: urN * out + utN * tan, db: urB * out + utB * tan };
  }
  if (branchKind === 'excursion') {
    const out = 2.55 + k * 0.45;
    const tan = (k % 2 === 0 ? -1 : 1) * 0.68;
    return { dn: urN * out + utN * tan, db: urB * out + utB * tan };
  }
  const out = 2.25 + k * 0.44;
  const tan = (k % 2 === 0 ? -1 : 1) * 0.45;
  return { dn: urN * out + utN * tan, db: urB * out + utB * tan };
}

function buildTemporalBranchSpine(
  parentConduit: SpacetimeConduit,
  frameRefConduit: SpacetimeConduit,
  opts: {
    startU: number;
    endU: number;
    dn: number;
    db: number;
    shape: 'rewind_ghost' | 'excursion' | 'trial_stub';
  },
): SpacetimeConduitSpinePoint[] {
  const uSpan = Math.max(1e-4, opts.endU - opts.startU);
  const sampleCount =
    opts.shape === 'trial_stub'
      ? Math.max(16, Math.round(38 * uSpan))
      : Math.max(20, Math.round(52 * uSpan));
  const spinePoints: SpacetimeConduitSpinePoint[] = [];

  for (let i = 0; i <= sampleCount; i++) {
    const frac = i / sampleCount;
    const u = i === 0 ? opts.startU : i === sampleCount ? opts.endU : opts.startU + frac * uSpan;
    const p = spinePointAt(u, parentConduit);
    const f = spineFrameAt(u, frameRefConduit);

    let offsetFactor = 1.0;
    let radius = 0.88;
    if (opts.shape === 'excursion') {
      const rampIn = smoothstep(Math.min(1, frac / 0.28));
      const rampOut = smoothstep(Math.min(1, (1 - frac) / 0.28));
      offsetFactor = rampIn * rampOut;
      radius = 0.66 + 0.24 * offsetFactor;
      spinePoints.push({
        u,
        x: p.x + (f.n.x * opts.dn + f.b.x * opts.db) * offsetFactor,
        y: p.y + (f.n.y * opts.dn + f.b.y * opts.db) * offsetFactor,
        z: p.z + (f.n.z * opts.dn + f.b.z * opts.db) * offsetFactor,
        radius,
      });
    } else if (opts.shape === 'rewind_ghost') {
      // Smooth wall-branching S-curve: begins tangentially flush on the outer wall of the main landing ring
      // (never diagonally piercing inside the trunk!) and gracefully curves out to full (dn, db) offset.
      const targetDist = Math.max(0.001, Math.hypot(opts.dn, opts.db));
      const parentRad = tubeRadiusAt(u, parentConduit);
      const wallStartFrac = Math.min(0.68, (parentRad * 0.94) / targetDist);
      const t = Math.min(1, frac / 0.44);
      // C2-continuous quintic ease (zero radial slope at departure => strictly tangent to trunk wall)
      const quintic = t * t * t * (t * (t * 6 - 15) + 10);
      offsetFactor = wallStartFrac + (1 - wallStartFrac) * quintic;
      const collarT = Math.min(1, frac / 0.24);
      const collarEase = collarT * collarT * (3 - 2 * collarT);
      radius = 0.44 + (0.88 - 0.44) * collarEase;
      spinePoints.push({
        u,
        x: p.x + (f.n.x * opts.dn + f.b.x * opts.db) * offsetFactor,
        y: p.y + (f.n.y * opts.dn + f.b.y * opts.db) * offsetFactor,
        z: p.z + (f.n.z * opts.dn + f.b.z * opts.db) * offsetFactor,
        radius,
      });
    } else {
      // Progressive death-loop trial stub: smoothly steps out from anchorU and grows forward to endU
      offsetFactor = smoothstep(Math.min(1, frac / 0.36));
      radius = 0.33 + 0.05 * (1 - frac * 0.5);
      spinePoints.push({
        u,
        x: p.x + (f.n.x * opts.dn + f.b.x * opts.db) * offsetFactor,
        y: p.y + (f.n.y * opts.dn + f.b.y * opts.db) * offsetFactor,
        z: p.z + (f.n.z * opts.dn + f.b.z * opts.db) * offsetFactor,
        radius,
      });
    }
  }
  return spinePoints;
}

/**
 * Logarithmic gap compression + event-volume floor monotonic axis in [0.03, 0.97].
 * Prevents multi-century ancient-history gaps from hogging the conduit while spreading dense
 * modern arcs smoothly across the tube.
 */
function computeLogCompressedAxis(sortedTicks: readonly number[]): {
  uOf: (tick: number, index: number) => number;
  nextGapOf: (tick: number) => number;
  mapTick: (tick: number) => number;
} {
  const n = sortedTicks.length;
  const pad = 0.03;
  const usable = 1 - pad * 2;
  if (n <= 1) return { uOf: () => 0.5, nextGapOf: () => 0, mapTick: () => 0.5 };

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
      mapTick: () => 0.5,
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

  const mapTick = (tick: number): number => {
    const exact = uByTick.get(tick);
    if (exact !== undefined) return exact;
    if (tick <= uniqueTicks[0]) return uByTick.get(uniqueTicks[0]) ?? pad;
    const lastTk = uniqueTicks[m - 1];
    if (tick >= lastTk) return uByTick.get(lastTk) ?? (1 - pad);
    let lo = 0;
    let hi = m - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >>> 1;
      if (uniqueTicks[mid] <= tick) lo = mid;
      else hi = mid;
    }
    const ta = uniqueTicks[lo];
    const tb = uniqueTicks[hi];
    const ua = uByTick.get(ta) ?? pad;
    const ub = uByTick.get(tb) ?? (1 - pad);
    const f = (tick - ta) / Math.max(1e-6, tb - ta);
    return clampNum(ua + (ub - ua) * f, pad, 1 - pad);
  };

  return {
    uOf: (tick: number, idx: number) => uByTick.get(tick) ?? (pad + (idx / Math.max(1, n - 1)) * usable),
    nextGapOf: (tick: number) => gapByTick.get(tick) ?? 0,
    mapTick,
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
  const temporal = opts.temporal ?? null;
  const convergence = opts.convergence ?? null;
  const hasMultiWorld = Boolean(convergence && Array.isArray(convergence.worlds) && convergence.worlds.length > 1);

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

  // Collect M28 temporal ticks (if any) so ghost/trial/fog/corridor spans never collapse at the axis boundary
  const temporalAxisTicks: number[] = [];
  if (temporal) {
    const pushTk = (v: number | undefined | null) => {
      if (typeof v === 'number' && Number.isFinite(v)) temporalAxisTicks.push(v);
    };
    if (temporal.saveAnchor) pushTk(temporal.saveAnchor.tick);
    if (temporal.activeExcursion) {
      pushTk(temporal.activeExcursion.departTick);
      pushTk(temporal.activeExcursion.targetTick);
      pushTk(temporal.activeExcursion.currentLocalTick);
    }
    for (const g of temporal.ghostConduits || []) {
      pushTk(g.forkTick);
      pushTk(g.endTick);
      pushTk(g.returnTick);
      pushTk(g.targetTick);
      for (const ae of g.events || []) pushTk(ae.tick);
    }
    for (const s of temporal.trialStubs || []) {
      pushTk(s.anchorTick);
      pushTk(s.endTick);
      for (const ae of s.events || []) pushTk(ae.tick);
    }
    for (const tc of temporal.transitCorridors || []) {
      pushTk(tc.fromTick);
      pushTk(tc.toTick);
    }
    for (const fg of temporal.fogSegments || []) {
      pushTk(fg.fromTick);
      pushTk(fg.toTick);
    }
  }

  const axisTicks = temporalAxisTicks.length
    ? [...sortedTicks, ...temporalAxisTicks].sort((a, b) => a - b)
    : sortedTicks;
  const distinctAxisTicks = temporalAxisTicks.length ? new Set(axisTicks) : distinctFiniteTicks;
  const isCalendar = distinctAxisTicks.size >= 2;
  const minTick = axisTicks[0];
  const maxTick = axisTicks[axisTicks.length - 1];
  const axis = isCalendar
    ? computeLogCompressedAxis(axisTicks)
    : {
        uOf: (_t: number, idx: number) => 0.04 + (idx / Math.max(1, sortedNodes.length - 1)) * 0.92,
        nextGapOf: () => 0.92 / Math.max(1, sortedNodes.length - 1),
        mapTick: (tk: number) => {
          const span = maxTick - minTick;
          return span > 0 ? clampNum(0.04 + ((tk - minTick) / span) * 0.92, 0.04, 0.96) : 0.5;
        },
      };

  // M28 Future-Jump Fog matcher for main-trunk events (blind-play safe masking, 100% revealed under spoilers === true)
  const rawFogSegments = temporal?.fogSegments || [];
  const findCoveringFog = (
    evId: string,
    evTick: number,
    evWorldKey: string | undefined,
  ): { seg: FutureFogSegment; unlocked: boolean } | null => {
    if (!rawFogSegments.length || !Number.isFinite(evTick)) return null;
    const bareId = evId.startsWith('play:') ? evId.slice(5) : evId;
    let matched: { seg: FutureFogSegment; unlocked: boolean } | null = null;
    for (const seg of rawFogSegments) {
      if (!Number.isFinite(seg.fromTick) || !Number.isFinite(seg.toTick)) continue;
      const lo = Math.min(seg.fromTick, seg.toTick);
      const hi = Math.max(seg.fromTick, seg.toTick);
      if (evTick < lo || evTick > hi) continue;
      if (hasMultiWorld && seg.worldKey && evWorldKey && evWorldKey !== 'cross' && seg.worldKey !== evWorldKey) {
        continue;
      }
      const unlocked = Boolean(seg.allRevealed)
        || seg.revealedIds.includes(evId)
        || (bareId !== evId && seg.revealedIds.includes(bareId));
      if (!matched) {
        matched = { seg, unlocked };
      } else if (!unlocked && matched.unlocked) {
        matched = { seg, unlocked: false };
      }
    }
    return matched;
  };

  const nodeFogInfo = new Map<string, { seg: FutureFogSegment; unlocked: boolean; fogMasked: boolean }>();
  if (rawFogSegments.length) {
    for (let i = 0; i < sortedNodes.length; i++) {
      const n = sortedNodes[i];
      const tk = sortedTicks[i];
      const wk = hasMultiWorld && convergence
        ? (isSyntheticConvergenceId(n.id) ? 'cross' : worldKeyOfId(n.id, convergence))
        : 'main';
      const hit = findCoveringFog(n.id, tk, wk);
      if (hit) {
        nodeFogInfo.set(n.id, {
          seg: hit.seg,
          unlocked: hit.unlocked,
          fogMasked: !opts.spoilers && !hit.unlocked,
        });
      }
    }
  }

  // Pre-collect entity display names (opts.entityNames + graph.entityNames + node refs)
  const entityDisplayNames = new Map<string, string>();
  if (graph?.entityNames) {
    for (const [id, nm] of Object.entries(graph.entityNames)) {
      if (id && nm) entityDisplayNames.set(id, nm);
    }
  }
  if (opts.entityNames) {
    for (const [id, nm] of opts.entityNames) {
      if (id && nm) entityDisplayNames.set(id, nm);
    }
  }

  // Pre-collect entities across all visible events to assign stable non-colliding base polar angles
  const entityMeta = new Map<string, { id: string; name: string; kind: 'person' | 'organization'; count: number }>();
  for (const n of sortedNodes) {
    const fogInfo = nodeFogInfo.get(n.id);
    if (n.masked || fogInfo?.fogMasked || !n.refs?.length) continue;
    for (const r of n.refs) {
      if ((r.type !== 'Person' && r.type !== 'Organization') || !r.id) continue;
      if (r.name && !entityDisplayNames.has(r.id)) entityDisplayNames.set(r.id, r.name);
      const kind = r.type === 'Organization' ? 'organization' : 'person';
      const existing = entityMeta.get(r.id);
      if (existing) {
        existing.count++;
        if (!existing.name && r.name) existing.name = r.name;
      } else {
        entityMeta.set(r.id, { id: r.id, name: r.name || entityDisplayNames.get(r.id) || r.id, kind, count: 1 });
      }
    }
  }

  // Also register known participants from archived temporal branches so branch-focused 2D disc displays them cleanly
  if (temporal) {
    const registerTemporalParticipants = (evs: readonly GhostArchivedEvent[] | undefined) => {
      for (const ae of evs || []) {
        for (const pid of ae.participants || []) {
          if (!pid) continue;
          const existing = entityMeta.get(pid);
          if (existing) {
            existing.count++;
          } else {
            const kind: 'person' | 'organization' = /^organization_/i.test(pid) ? 'organization' : 'person';
            entityMeta.set(pid, { id: pid, name: entityDisplayNames.get(pid) || pid, kind, count: 1 });
          }
        }
      }
    };
    for (const g of temporal.ghostConduits || []) registerTemporalParticipants(g.events);
    for (const s of temporal.trialStubs || []) registerTemporalParticipants(s.events);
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
    const fogInfo = nodeFogInfo.get(n.id);
    const fogMasked = Boolean(fogInfo?.fogMasked);
    const effectiveMasked = Boolean(n.masked || fogMasked);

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
    if (!effectiveMasked && n.refs?.length) {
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
      title: fogMasked ? ST3D_FOG_MASKED_TITLE : (n.masked ? '未来事件已隐藏' : n.title),
      conduitId: 'main',
      u,
      tick,
      ...(n.tickHi !== undefined ? { tickHi: n.tickHi } : {}),
      when: effectiveMasked ? (n.short || n.when) : n.when,
      short: n.short || n.when,
      summary: effectiveMasked ? '' : n.summary,
      ...(n.account && !effectiveMasked ? { account: n.account } : {}),
      lane: n.lane,
      ...(n.status ? { status: n.status } : {}),
      ...(effectiveMasked ? { masked: true } : {}),
      ...(fogInfo
        ? {
            fogSkipped: true,
            fogUnlocked: fogInfo.unlocked,
            fogSegmentId: fogInfo.seg.id,
          }
        : {}),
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

  // M26/M27 multi-world conduit topology (up to 8 worlds), worldKey/conduitId assignment, portalLinks & rippleArcs
  const nowTick = graph?.nowTick ?? null;
  let conduits: SpacetimeConduit[] = [];
  const portalLinks: SpacetimePortalLink[] = [];
  const rippleArcs: SpacetimeRippleArc[] = [];
  const slotByWorldKey = new Map<string, number>();
  let primaryWorldKey = 'main';
  let resolveLiveConduitIdForWorldAtU = (_wk: string, _u: number): string => 'main';

  if (hasMultiWorld && convergence) {
    const primaryWorld = convergence.worlds.find((w) => w.isPrimary) ?? convergence.worlds[0];
    primaryWorldKey = primaryWorld.worldKey;
    const secondaryWorlds = convergence.worlds
      .filter((w) => w !== primaryWorld)
      .slice(0, MAX_CONVERGENCE_WORLDS - 1);
    const worldByKey = new Map<string, ConvergenceWorld>([
      [primaryWorld.worldKey, primaryWorld],
      ...secondaryWorlds.map((w): [string, ConvergenceWorld] => [w.worldKey, w]),
    ]);
    const conduitIdForWorld = (wk: string) => (wk === primaryWorld.worldKey ? 'main' : wk);

    const syntheticEventIds = new Set<string>();
    for (const l of convergence.links || []) {
      if (l.eventId) syntheticEventIds.add(l.eventId);
      if (l.omenEventId) syntheticEventIds.add(l.omenEventId);
    }
    if (convergence.splitEvents) {
      for (const sid of Object.values(convergence.splitEvents)) {
        if (sid) syntheticEventIds.add(sid);
      }
    }

    // Compute per-secondary-world mergeU / splitU / primaryLink before assigning events
    interface SecondaryPlan {
      world: ConvergenceWorld;
      slot: number;
      primaryLink: ConvergenceLink | null;
      mergeU?: number;
      splitU?: number;
      enteredAtU?: number;
    }
    const secondaryPlans: SecondaryPlan[] = [];
    const planByKey = new Map<string, SecondaryPlan>();
    for (let idx = 0; idx < secondaryWorlds.length; idx++) {
      const w = secondaryWorlds[idx];
      const slot = idx + 1;
      const primaryLink = pickPrimaryLinkForWorld(w.worldKey, convergence.links || []);
      let mergeU: number | undefined;
      if (primaryLink && primaryLink.kind === 'full_merge') {
        mergeU = clampNum(tickToUInternal(events, minTick, maxTick, primaryLink.atTick), 0.08, 0.94);
      }
      let splitU: number | undefined;
      if (typeof w.splitAtTick === 'number' && Number.isFinite(w.splitAtTick)) {
        const minSplit = mergeU !== undefined ? Math.min(0.95, mergeU + 0.06) : 0.35;
        splitU = clampNum(tickToUInternal(events, minTick, maxTick, w.splitAtTick), minSplit, 0.95);
      }
      const enteredAtU =
        typeof w.enteredAtTick === 'number' && Number.isFinite(w.enteredAtTick)
          ? clampNum(tickToUInternal(events, minTick, maxTick, w.enteredAtTick), 0, 1)
          : mergeU !== undefined
            ? mergeU
            : primaryLink
              ? clampNum(tickToUInternal(events, minTick, maxTick, primaryLink.atTick), 0.04, 0.96)
              : undefined;
      const plan: SecondaryPlan = { world: w, slot, primaryLink, mergeU, splitU, enteredAtU };
      secondaryPlans.push(plan);
      planByKey.set(w.worldKey, plan);
      slotByWorldKey.set(w.worldKey, slot);
    }

    // Tag every event with worldKey, isCrossWorld & conduitId
    for (const ev of events) {
      const isSynth = isSyntheticConvergenceId(ev.id) || syntheticEventIds.has(ev.id);
      if (isSynth) {
        ev.worldKey = 'cross';
        ev.isCrossWorld = true;
        ev.conduitId = 'main';
        continue;
      }
      const wk = worldKeyOfId(ev.id, convergence);
      ev.worldKey = wk;
      // Detect genuine cross-world scenes involving entities from >= 2 distinct worlds
      if (ev.entityIds.length >= 2) {
        const entWorlds = new Set<string>();
        for (const eid of ev.entityIds) {
          const ewk = worldKeyOfId(eid, convergence);
          if (ewk && ewk !== 'cross') entWorlds.add(ewk);
          if (entWorlds.size >= 2) break;
        }
        if (entWorlds.size >= 2) ev.isCrossWorld = true;
      }
      if (wk === primaryWorld.worldKey || !planByKey.has(wk)) {
        ev.conduitId = 'main';
      } else {
        const plan = planByKey.get(wk)!;
        if (plan.splitU !== undefined && ev.u > plan.splitU) {
          ev.conduitId = `${wk}_split`;
        } else if (plan.mergeU !== undefined) {
          ev.conduitId = ev.u < plan.mergeU ? wk : 'main';
        } else {
          ev.conduitId = wk;
        }
      }
    }

    // Propagate finalized event conduitId onto every entity stage
    for (const stages of stagesByEntity.values()) {
      for (const st of stages) {
        const ev = eventById.get(st.eventId);
        if (ev) st.conduitId = ev.conduitId;
      }
    }

    // Build primary conduit first, then smooth accompanying secondary & split conduits
    const mainEvents = events.filter((e) => e.conduitId === 'main');
    const mainConduit = buildPrimaryConduit(primaryWorld.label || conduitLabel, mainEvents.length ? mainEvents : events, {
      totalEventCount: events.length,
      colorHex: primaryWorld.colorHex || ST3D_COLOR_EVENT_DARK,
      worldKey: primaryWorld.worldKey,
    });
    conduits = [mainConduit];

    for (const plan of secondaryPlans) {
      const w = plan.world;
      if (plan.mergeU !== undefined) {
        const branchEvents = events.filter((e) => e.conduitId === w.worldKey);
        conduits.push(
          buildSecondaryConduit(mainConduit, w, plan.slot, {
            id: w.worldKey,
            startU: 0,
            endU: plan.mergeU,
            linkKind: 'full_merge',
            mergeTo: { conduitId: 'main', atU: plan.mergeU },
            enteredAtU: plan.enteredAtU,
            events: branchEvents,
          }),
        );
      } else {
        const branchEvents = events.filter((e) => e.conduitId === w.worldKey);
        conduits.push(
          buildSecondaryConduit(mainConduit, w, plan.slot, {
            id: w.worldKey,
            startU: 0,
            endU: 1,
            ...(plan.primaryLink ? { linkKind: plan.primaryLink.kind } : {}),
            enteredAtU: plan.enteredAtU,
            events: branchEvents,
          }),
        );
      }

      if (plan.splitU !== undefined) {
        const splitId = `${w.worldKey}_split`;
        const splitEventsList = events.filter((e) => e.conduitId === splitId);
        conduits.push(
          buildSecondaryConduit(mainConduit, w, plan.slot, {
            id: splitId,
            startU: plan.splitU,
            endU: 1,
            linkKind: 'split',
            forkFrom: { conduitId: 'main', atU: plan.splitU },
            events: splitEventsList,
          }),
        );
      }
    }

    // M28.5: Apply true 3D Ω detour arches & local-speed segment visuals AFTER all base secondary spines are generated
    // (so secondary conduits never inherit primary Ω bumps, and full_merge conduits strictly skip all segments).
    const cleanMainSegs = sanitizeTimeSegments(convergence.mainSegments);
    const segClockTick = convergence.segmentClockTick ?? (nowTick ?? minTick);
    const stageToU = (tk: number) => clampNum(tickToUInternal(events, minTick, maxTick, tk), 0.015, 0.985);
    if (cleanMainSegs.length > 0) {
      applyConduitTimeSegments(mainConduit, cleanMainSegs, {
        archDir: 'up',
        toStage: (orig) => mainToStage(orig, cleanMainSegs, segClockTick),
        stageToU,
      });
    }
    for (const plan of secondaryPlans) {
      const w = plan.world;
      // Physical redline: full_merge is strictly 1x single tube — skip all omega & rate segments!
      if (plan.mergeU !== undefined || plan.primaryLink?.kind === 'full_merge') continue;
      const cleanSubSegs = sanitizeTimeSegments(w.segments);
      if (!cleanSubSegs.length) continue;
      const secConduit = conduits.find((c) => c.id === w.worldKey);
      if (!secConduit) continue;
      const effRate = computeEffectiveTimeRate(plan.primaryLink?.kind ?? 'bridge_portal', w.timeRate);
      const anchorPivot =
        typeof w.calendarAlign?.anchorPrimaryTick === 'number' && Number.isFinite(w.calendarAlign.anchorPrimaryTick)
          ? w.calendarAlign.anchorPrimaryTick
          : (plan.primaryLink ? plan.primaryLink.atTick : segClockTick);
      const anchorStage = cleanMainSegs.length
        ? mainToStage(anchorPivot, cleanMainSegs, segClockTick)
        : anchorPivot;
      const anchorSubOrig = anchorPivot - (w.offsetMinutes || 0);
      const anchorSubVirt = realToVirtTick(anchorSubOrig, cleanSubSegs, effRate);
      applyConduitTimeSegments(secConduit, cleanSubSegs, {
        archDir: 'out',
        slot: plan.slot,
        toStage: (orig) => subToStage(orig, cleanSubSegs, effRate, anchorStage, anchorSubVirt),
        stageToU,
      });
    }

    // Build portalLinks for every ConvergenceLink & every splitAtTick
    const validConduitIds = new Set(conduits.map((c) => c.id));
    resolveLiveConduitIdForWorldAtU = (wk: string, u: number): string => {
      if (wk === primaryWorld.worldKey || !planByKey.has(wk)) return 'main';
      const plan = planByKey.get(wk)!;
      if (plan.splitU !== undefined && u > plan.splitU && validConduitIds.has(`${wk}_split`)) {
        return `${wk}_split`;
      }
      if (plan.mergeU !== undefined) {
        return u < plan.mergeU && validConduitIds.has(wk) ? wk : 'main';
      }
      return validConduitIds.has(wk) ? wk : 'main';
    };
    for (let idx = 0; idx < (convergence.links || []).length; idx++) {
      const l = convergence.links[idx];
      const fromC = conduitIdForWorld(l.fromWorldKey);
      const toC = conduitIdForWorld(l.toWorldKey);
      if (!validConduitIds.has(fromC) || !validConduitIds.has(toC)) continue;
      const toPlan = planByKey.get(l.toWorldKey);
      const fromPlan = planByKey.get(l.fromWorldKey);
      const atU =
        l.kind === 'full_merge' && toPlan?.primaryLink === l && toPlan.mergeU !== undefined
          ? toPlan.mergeU
          : l.kind === 'full_merge' && fromPlan?.primaryLink === l && fromPlan.mergeU !== undefined
            ? fromPlan.mergeU
            : clampNum(tickToUInternal(events, minTick, maxTick, l.atTick), 0.04, 0.96);
      const omenU =
        typeof l.omenSpanMinutes === 'number' && Number.isFinite(l.omenSpanMinutes) && l.omenSpanMinutes > 0
          ? clampNum(tickToUInternal(events, minTick, maxTick, l.atTick - l.omenSpanMinutes), 0.02, atU)
          : undefined;
      const accentWorld =
        (l.toWorldKey !== primaryWorld.worldKey ? worldByKey.get(l.toWorldKey) : null)
        ?? (l.fromWorldKey !== primaryWorld.worldKey ? worldByKey.get(l.fromWorldKey) : null)
        ?? primaryWorld;
      const linkEvTitle = l.eventId ? eventById.get(l.eventId)?.title : undefined;
      const fallbackTitle =
        l.kind === 'full_merge'
          ? `${accentWorld.label} 汇流`
          : l.kind === 'bridge_portal'
            ? `${accentWorld.label} 跨界通道`
            : `${accentWorld.label} 高阶渗透`;
      portalLinks.push({
        id: l.id || `portal_${idx + 1}`,
        fromConduitId: fromC,
        toConduitId: toC,
        kind: l.kind,
        atU,
        atTick: l.atTick,
        ...(omenU !== undefined ? { omenU } : {}),
        ...(l.eventId ? { eventId: l.eventId } : {}),
        title: l.title || linkEvTitle || fallbackTitle,
        colorHex: accentWorld.colorHex || ST3D_COLOR_EVENT_DARK,
      });
    }

    for (const plan of secondaryPlans) {
      if (plan.splitU === undefined || plan.world.splitAtTick === undefined) continue;
      const splitConduitId = `${plan.world.worldKey}_split`;
      const splitEvId = convergence.splitEvents?.[plan.world.worldKey];
      const splitEvTitle = splitEvId ? eventById.get(splitEvId)?.title : undefined;
      portalLinks.push({
        id: `split_${plan.world.worldKey}`,
        fromConduitId: 'main',
        toConduitId: splitConduitId,
        kind: 'split',
        atU: plan.splitU,
        atTick: plan.world.splitAtTick,
        ...(splitEvId ? { eventId: splitEvId } : {}),
        title: splitEvTitle || `${plan.world.label} 分叉`,
        colorHex: plan.world.colorHex || DEFAULT_WORLD_COLORS[plan.slot % DEFAULT_WORLD_COLORS.length],
      });
    }

    // M27: Build cross-world rippleArcs (strictly multi-world & blind-play safe)
    if (conduits.length > 1 && opts.ripples?.length) {
      const resolveConduitIdForWorldAtU = (wk: string, u: number): string => {
        if (wk === primaryWorld.worldKey || !planByKey.has(wk)) return 'main';
        const plan = planByKey.get(wk)!;
        if (plan.splitU !== undefined && u > plan.splitU && validConduitIds.has(`${wk}_split`)) {
          return `${wk}_split`;
        }
        if (plan.mergeU !== undefined) {
          return u < plan.mergeU && validConduitIds.has(wk) ? wk : 'main';
        }
        return validConduitIds.has(wk) ? wk : 'main';
      };

      const findNearestRealSourceEvent = (
        worldKey: string,
        expectedConduitId: string,
        sourceTick: number,
        rawSourceU: number,
      ): SpacetimeEventNode | null => {
        const pickBest = (pred: (ev: SpacetimeEventNode) => boolean): SpacetimeEventNode | null => {
          let best: SpacetimeEventNode | null = null;
          let bestTickDist = Infinity;
          let bestUDist = Infinity;
          for (const ev of events) {
            if (!opts.spoilers && ev.masked) continue;
            if (isSyntheticConvergenceId(ev.id) || syntheticEventIds.has(ev.id)) continue;
            if (!pred(ev)) continue;
            const td = Math.abs(ev.tick - sourceTick);
            const ud = Math.abs(ev.u - rawSourceU);
            if (
              td < bestTickDist
              || (td === bestTickDist && (ud < bestUDist || (ud === bestUDist && best && ev.id < best.id)))
            ) {
              best = ev;
              bestTickDist = td;
              bestUDist = ud;
            }
          }
          return best;
        };

        return (
          pickBest((ev) => ev.conduitId === expectedConduitId && ev.worldKey === worldKey)
          ?? pickBest((ev) => ev.conduitId === expectedConduitId)
          ?? pickBest((ev) => ev.worldKey === worldKey)
        );
      };

      const seenRippleIds = new Set<string>();
      for (const rip of opts.ripples) {
        if (!rip || !rip.id || seenRippleIds.has(rip.id)) continue;
        if (!Number.isFinite(rip.sourceTick)) continue;
        // Hard blind-play protection: never surface spoiler preview ripples or future ripples when spoilers === false.
        if (rip.isPreview && !opts.spoilers) {
          continue;
        }
        if (!opts.spoilers && nowTick !== null && Number.isFinite(nowTick) && rip.sourceTick > nowTick) {
          continue;
        }
        seenRippleIds.add(rip.id);

        const rawSourceU = clampNum(tickToUInternal(events, minTick, maxTick, rip.sourceTick), 0.015, 0.985);
        const expectedFromConduit = resolveConduitIdForWorldAtU(rip.sourceWorldKey, rawSourceU);

        // Priority 1: exact match via packEventId or sourceId
        const exactEv =
          (rip.packEventId ? eventById.get(rip.packEventId) : undefined)
          ?? eventById.get(rip.sourceId);
        if (exactEv && !opts.spoilers && exactEv.masked) {
          continue;
        }
        // Priority 2: nearest real event on the source world conduit
        const sourceEv =
          exactEv
          ?? findNearestRealSourceEvent(rip.sourceWorldKey, expectedFromConduit, rip.sourceTick, rawSourceU);

        const sourceU = sourceEv ? sourceEv.u : rawSourceU;
        const fromConduitId = sourceEv ? sourceEv.conduitId : expectedFromConduit;
        const arrivalTick = Number.isFinite(rip.arrivalTick)
          ? rip.arrivalTick
          : rip.sourceTick + Math.max(0, Number.isFinite(rip.delayMinutes) ? rip.delayMinutes : 0);
        const rawArrivalU = clampNum(tickToUInternal(events, minTick, maxTick, arrivalTick), 0.015, 0.985);
        const arrivalU = Math.max(sourceU, rawArrivalU);
        const toConduitId = resolveConduitIdForWorldAtU(rip.targetWorldKey, arrivalU);

        if (!validConduitIds.has(fromConduitId) || !validConduitIds.has(toConduitId)) continue;

        const sourceWorldLabel = worldByKey.get(rip.sourceWorldKey)?.label || rip.sourceWorldKey;
        const targetWorldLabel = worldByKey.get(rip.targetWorldKey)?.label || rip.targetWorldKey;
        const delayMins = Number.isFinite(rip.delayMinutes)
          ? Math.max(0, Math.round(rip.delayMinutes))
          : Math.max(0, Math.round(arrivalTick - rip.sourceTick));
        const summary = rip.isPreview
          ? `预计跨界波及：${sourceWorldLabel} ${rippleRadiusPlainLabel(rip.radius)} → ${targetWorldLabel}（延迟 ${formatRippleDelayPlain(delayMins)} · 剧透预览）`
          : `${sourceWorldLabel} ${rippleRadiusPlainLabel(rip.radius)} → ${targetWorldLabel}（延迟 ${formatRippleDelayPlain(delayMins)}）`;

        rippleArcs.push({
          id: rip.id,
          sourceEventId: sourceEv ? sourceEv.id : (rip.packEventId || rip.sourceId),
          fromConduitId,
          toConduitId,
          sourceU,
          arrivalU,
          sourceTick: rip.sourceTick,
          arrivalTick,
          radius: rip.radius,
          linkKind: rip.linkKind,
          colorHex: rippleArcColorHex(rip),
          sourceWorldLabel,
          targetWorldLabel,
          summary,
          ...(rip.preservedHeritage ? { preservedHeritage: true } : {}),
          ...(rip.isPreview ? { isPreview: true } : {}),
        });
      }
    }
  } else {
    const mainConduit = buildPrimaryConduit(conduitLabel, events);
    const cleanMainSegs = sanitizeTimeSegments(convergence?.mainSegments);
    if (cleanMainSegs.length > 0) {
      const segClockTick = convergence?.segmentClockTick ?? (nowTick ?? minTick);
      applyConduitTimeSegments(mainConduit, cleanMainSegs, {
        archDir: 'up',
        toStage: (orig) => mainToStage(orig, cleanMainSegs, segClockTick),
        stageToU: (tk) => clampNum(tickToUInternal(events, minTick, maxTick, tk), 0.015, 0.985),
      });
    }
    conduits = [mainConduit];
  }

  // M28 Temporal Navigation 3D Geometry Models:
  // ① Fork & Ghost rewind branches, ② Past Excursion dual-bounded loops,
  // ③ Progressive Death-Loop Trial Stubs + Save Anchor Markers,
  // ④ Solo / Team Transit Corridors, ⑤ Future-Jump Absence Fog Segments + Traveler Memories.
  const transitCorridors: SpacetimeTransitCorridor[] = [];
  const trialStubs: SpacetimeTrialStub[] = [];
  const fogSegments: SpacetimeFogSegment[] = [];
  const saveAnchors: SpacetimeSaveAnchorMarker[] = [];
  const travelerMemories: SpacetimeTravelerMemory[] = [];
  let ghostConduitCount = 0;

  if (temporal) {
    const mainConduit = conduits.find((c) => c.id === 'main') ?? conduits[0];
    const conduitByIdLive = new Map<string, SpacetimeConduit>(conduits.map((c) => [c.id, c]));
    const resolveNames = (ids: readonly Id[] | undefined): string[] =>
      (ids || []).map((id) => entityDisplayNames.get(id) || entityMeta.get(id)?.name || id);
    const mapTemporalU = (tk: number): number => clampNum(axis.mapTick(tk), 0.015, 0.985);
    const resolveParentForWorldAtU = (worldKey: string | undefined, u: number): { conduit: SpacetimeConduit; slot: number | null } => {
      const wk = worldKey && worldKey.trim() ? worldKey.trim() : primaryWorldKey;
      if (!hasMultiWorld || wk === primaryWorldKey || wk === 'main') {
        return { conduit: mainConduit, slot: null };
      }
      const cid = resolveLiveConduitIdForWorldAtU(wk, u);
      const conduit = conduitByIdLive.get(cid) ?? mainConduit;
      const slot = conduit.id === 'main' ? null : (slotByWorldKey.get(wk) ?? null);
      return { conduit, slot };
    };

    const appendBranchEvents = (
      branchId: string,
      branchConduitId: string,
      branchWorldKey: string,
      startU: number,
      endU: number,
      archivedEvents: readonly GhostArchivedEvent[] | undefined,
    ) => {
      if (!archivedEvents?.length) return;
      const sortedArch = [...archivedEvents].sort((a, b) => a.tick - b.tick || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
      const nArch = sortedArch.length;
      const uSpan = Math.max(1e-4, endU - startU);

      for (let j = 0; j < nArch; j++) {
        const ae = sortedArch[j];
        const rawU = clampNum(mapTemporalU(ae.tick), startU, endU);
        // Subtle monotonic tie-break only when multiple archived events share the same tick
        const sameTickTie = j > 0 && sortedArch[j - 1].tick === ae.tick
          ? Math.min(uSpan * 0.08, 0.0015) * j
          : 0;
        const evU = clampNum(rawU + sameTickTie, startU, endU);
        const evId = eventById.has(ae.id) ? `${branchId}::${ae.id}` : ae.id;
        const h = deterministicHash01(`tev:${evId}`);
        const h2 = deterministicHash01(`tevR:${evId}`);
        const angle = ((h * TWO_PI) + j * 2.399963) % TWO_PI - Math.PI;
        const rad = Math.min(0.56, 0.22 + h2 * 0.30);
        const whenStr = isCalendar ? formatTick(ae.tick, origin).replace(/ \(D-?\d+\)$/, '') : `D${Math.floor(ae.tick / 1440)}`;
        const shortStr = isCalendar ? shortDateLabel(ae.tick, origin) : whenStr;
        const participants = (ae.participants || []).filter(Boolean).slice(0, maxEntsPerEv);

        const evNode: SpacetimeEventNode = {
          id: evId,
          title: ae.title || '过往片段',
          conduitId: branchConduitId,
          u: evU,
          tick: ae.tick,
          when: whenStr,
          short: shortStr,
          summary: ae.summary || '',
          lane: 'RUNTIME',
          status: 'occurred',
          importance: 'major',
          angle,
          rad,
          entityIds: participants,
          worldKey: ae.worldKey || branchWorldKey,
          temporalBranchId: branchId,
        };
        events.push(evNode);
        eventById.set(evNode.id, evNode);

        for (const pid of participants) {
          const meta = entityMeta.get(pid);
          if (!meta) continue;
          const baseAng = entityBaseAngle.get(pid) ?? 0;
          const jitter = (deterministicHash01(`${pid}@${evId}`) - 0.5) * 0.24;
          const stRad = meta.kind === 'organization'
            ? 0.82 + deterministicHash01(`r:${pid}@${evId}`) * 0.08
            : 0.74 + deterministicHash01(`r:${pid}@${evId}`) * 0.10;
          const stage: SpacetimeEntityStage = {
            eventId: evNode.id,
            conduitId: branchConduitId,
            u: evU,
            tick: ae.tick,
            when: evNode.when,
            angle: baseAng + jitter,
            rad: stRad,
            ...(meta.kind === 'organization' ? { scaleWeight: 26, tier: 'local', dissolved: false } : {}),
          };
          let list = stagesByEntity.get(pid);
          if (!list) {
            list = [];
            stagesByEntity.set(pid, list);
          }
          list.push(stage);
        }
      }
    };

    // ① Fork & Ghost rewind conduits + ② Past Excursion dual-bounded conduits
    const ghostIndexByParent = new Map<string, number>();
    const excursionIndexByParent = new Map<string, number>();

    for (const g of temporal.ghostConduits || []) {
      if (!g || !g.id) continue;
      const wk = g.worldKey || primaryWorldKey;

      if (g.kind === 'excursion') {
        const loTick = Math.min(g.forkTick, g.targetTick ?? g.forkTick, g.endTick);
        const hiTick = Math.max(g.forkTick, g.returnTick ?? g.forkTick, g.endTick);
        const departU = clampNum(mapTemporalU(loTick), 0.02, 0.91);
        const returnU = Math.min(0.985, Math.max(departU + 0.07, clampNum(mapTemporalU(hiTick), departU, 0.985)));
        const { conduit: parentConduit, slot: parentSlot } = resolveParentForWorldAtU(wk, (departU + returnU) * 0.5);
        const groupKey = parentConduit.id;
        const idxInGroup = excursionIndexByParent.get(groupKey) || 0;
        excursionIndexByParent.set(groupKey, idxInGroup + 1);

        const { dn, db } = computeTemporalLateralOffset({
          isMultiWorld: hasMultiWorld,
          parentSlot,
          branchKind: 'excursion',
          indexInGroup: idxInGroup,
        });
        const spinePoints = buildTemporalBranchSpine(parentConduit, mainConduit, {
          startU: departU,
          endU: returnU,
          dn,
          db,
          shape: 'excursion',
        });
        const colorHex = ST3D_EXCURSION_COLORS[idxInGroup % ST3D_EXCURSION_COLORS.length];
        const conduit: SpacetimeConduit = {
          id: g.id,
          label: g.label || `过去游历 #${idxInGroup + 1}`,
          kind: 'ghost',
          subKind: 'excursion',
          colorHex,
          startU: departU,
          endU: returnU,
          forkFrom: { conduitId: parentConduit.id, atU: departU },
          mergeTo: { conduitId: parentConduit.id, atU: returnU },
          worldKey: wk,
          parentWorldKey: wk,
          travelerEntityIds: [...(g.travelerEntityIds || [])],
          travelerNames: resolveNames(g.travelerEntityIds),
          anchorTick: loTick,
          endTick: hiTick,
          spinePoints,
        };
        conduits.push(conduit);
        conduitByIdLive.set(conduit.id, conduit);
        ghostConduitCount++;
        appendBranchEvents(g.id, conduit.id, wk, departU, returnU, g.events);
      } else {
        const forkTick = g.forkTick;
        const endTick = Math.max(g.forkTick, g.endTick);
        const forkU = clampNum(mapTemporalU(forkTick), 0.02, 0.92);
        const endU = Math.min(0.985, Math.max(forkU + 0.06, clampNum(mapTemporalU(endTick), forkU, 0.985)));
        const { conduit: parentConduit, slot: parentSlot } = resolveParentForWorldAtU(wk, forkU);
        const groupKey = parentConduit.id;
        const idxInGroup = ghostIndexByParent.get(groupKey) || 0;
        ghostIndexByParent.set(groupKey, idxInGroup + 1);

        const { dn, db } = computeTemporalLateralOffset({
          isMultiWorld: hasMultiWorld,
          parentSlot,
          branchKind: 'rewind_ghost',
          indexInGroup: idxInGroup,
        });
        const spinePoints = buildTemporalBranchSpine(parentConduit, mainConduit, {
          startU: forkU,
          endU,
          dn,
          db,
          shape: 'rewind_ghost',
        });
        const colorHex = ST3D_GHOST_COLORS[idxInGroup % ST3D_GHOST_COLORS.length];
        const conduit: SpacetimeConduit = {
          id: g.id,
          label: g.label || `回溯旧线 #${idxInGroup + 1}`,
          kind: 'ghost',
          subKind: 'rewind_ghost',
          colorHex,
          startU: forkU,
          endU,
          forkFrom: { conduitId: parentConduit.id, atU: forkU },
          worldKey: wk,
          parentWorldKey: wk,
          travelerEntityIds: [...(g.travelerEntityIds || [])],
          travelerNames: resolveNames(g.travelerEntityIds),
          anchorTick: forkTick,
          endTick,
          spinePoints,
        };
        conduits.push(conduit);
        conduitByIdLive.set(conduit.id, conduit);
        ghostConduitCount++;
        appendBranchEvents(g.id, conduit.id, wk, forkU, endU, g.events);
      }
    }

    // ③ Progressive Death-Loop Trial Stubs + Save Anchor Markers
    const sortedStubs = [...(temporal.trialStubs || [])].sort(
      (a, b) => a.attemptNo - b.attemptNo || a.anchorTick - b.anchorTick || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
    const trialIndexByParent = new Map<string, number>();
    const loopCountByAnchor = new Map<string, number>();
    const anchorInfoById = new Map<string, { worldKey: string; tick: number; conduitId: string; u: number; label: string }>();

    for (let i = 0; i < sortedStubs.length; i++) {
      const stub = sortedStubs[i];
      if (!stub || !stub.id) continue;
      const wk = stub.worldKey || primaryWorldKey;
      const anchorU = clampNum(mapTemporalU(stub.anchorTick), 0.02, 0.93);
      const rawEndU = clampNum(mapTemporalU(Math.max(stub.anchorTick, stub.endTick)), anchorU, 0.985);
      const endU = Math.min(0.985, Math.max(anchorU + 0.045, rawEndU));
      const { conduit: parentConduit, slot: parentSlot } = resolveParentForWorldAtU(wk, anchorU);
      const groupKey = parentConduit.id;
      const idxInGroup = trialIndexByParent.get(groupKey) || 0;
      trialIndexByParent.set(groupKey, idxInGroup + 1);
      loopCountByAnchor.set(stub.anchorId, (loopCountByAnchor.get(stub.anchorId) || 0) + 1);

      if (!anchorInfoById.has(stub.anchorId)) {
        anchorInfoById.set(stub.anchorId, {
          worldKey: wk,
          tick: stub.anchorTick,
          conduitId: parentConduit.id,
          u: anchorU,
          label: shortDateLabel(stub.anchorTick, origin),
        });
      }

      const { dn, db } = computeTemporalLateralOffset({
        isMultiWorld: hasMultiWorld,
        parentSlot,
        branchKind: 'trial_stub',
        indexInGroup: idxInGroup,
      });
      const spinePoints = buildTemporalBranchSpine(parentConduit, mainConduit, {
        startU: anchorU,
        endU,
        dn,
        db,
        shape: 'trial_stub',
      });
      const colorHex = ST3D_TRIAL_STUB_COLORS[i % ST3D_TRIAL_STUB_COLORS.length];
      const travelerIds = [...(stub.travelerEntityIds || [])];
      const travelerNames = resolveNames(travelerIds);
      const endShort = shortDateLabel(stub.endTick, origin);

      const conduit: SpacetimeConduit = {
        id: stub.id,
        label: `#${stub.attemptNo} ${endShort}`,
        kind: 'trial',
        subKind: 'trial_stub',
        colorHex,
        startU: anchorU,
        endU,
        forkFrom: { conduitId: parentConduit.id, atU: anchorU },
        worldKey: wk,
        parentWorldKey: wk,
        attemptNo: stub.attemptNo,
        deathCause: stub.cause || '',
        intelGained: stub.intelGained || '',
        travelerEntityIds: travelerIds,
        travelerNames,
        anchorTick: stub.anchorTick,
        endTick: stub.endTick,
        spinePoints,
      };
      conduits.push(conduit);
      conduitByIdLive.set(conduit.id, conduit);

      trialStubs.push({
        id: stub.id,
        conduitId: conduit.id,
        worldKey: wk,
        parentConduitId: parentConduit.id,
        anchorId: stub.anchorId,
        attemptNo: stub.attemptNo,
        anchorU,
        endU,
        anchorTick: stub.anchorTick,
        endTick: stub.endTick,
        cause: stub.cause || '',
        intelGained: stub.intelGained || '',
        travelerEntityIds: travelerIds,
        travelerNames,
        colorHex,
        label: `#${stub.attemptNo} ${endShort}`,
        events: (stub.events || []).map((ae) => ({
          id: ae.id,
          title: ae.title,
          tick: ae.tick,
          summary: ae.summary || '',
        })),
      });

      appendBranchEvents(stub.id, conduit.id, wk, anchorU, endU, stub.events);
    }

    // Save Anchor Markers (active saveAnchor + any historical anchor owning trialStubs)
    const emittedAnchorIds = new Set<string>();
    if (temporal.saveAnchor) {
      const sa = temporal.saveAnchor;
      const wk = sa.worldKey || primaryWorldKey;
      const u = mapTemporalU(sa.tick);
      const { conduit: parentConduit } = resolveParentForWorldAtU(wk, u);
      saveAnchors.push({
        id: sa.id,
        conduitId: parentConduit.id,
        worldKey: wk,
        u,
        tick: sa.tick,
        label: sa.label || shortDateLabel(sa.tick, origin),
        loopCount: loopCountByAnchor.get(sa.id) || 0,
      });
      emittedAnchorIds.add(sa.id);
    }
    for (const [aid, info] of anchorInfoById) {
      if (emittedAnchorIds.has(aid)) continue;
      saveAnchors.push({
        id: aid,
        conduitId: info.conduitId,
        worldKey: info.worldKey,
        u: info.u,
        tick: info.tick,
        label: info.label,
        loopCount: loopCountByAnchor.get(aid) || 0,
      });
    }

    // ④ Solo & Team Transit Corridors
    for (const tc of temporal.transitCorridors || []) {
      if (!tc || !tc.id) continue;
      const wk = tc.worldKey || primaryWorldKey;
      const fromU = mapTemporalU(tc.fromTick);
      const toU = mapTemporalU(tc.toTick);
      const fromConduitId =
        tc.fromConduitId && conduitByIdLive.has(tc.fromConduitId)
          ? tc.fromConduitId
          : resolveParentForWorldAtU(wk, fromU).conduit.id;
      const toConduitId =
        tc.toConduitId && conduitByIdLive.has(tc.toConduitId)
          ? tc.toConduitId
          : resolveParentForWorldAtU(wk, toU).conduit.id;
      const travelerIds = [...(tc.travelerEntityIds || [])];
      const travelerNames = resolveNames(travelerIds);
      const travelerColors = travelerIds.map((_, idx) => ST3D_TRAVELER_ORB_COLORS[idx % ST3D_TRAVELER_ORB_COLORS.length]);
      const isTeam = travelerIds.length > 1;
      const colorHex =
        tc.kind === 'future_jump'
          ? '#fbbf24'
          : tc.kind === 'excursion'
            ? '#22d3ee'
            : '#c084fc';
      transitCorridors.push({
        id: tc.id,
        kind: tc.kind,
        worldKey: wk,
        fromConduitId,
        toConduitId,
        fromU,
        toU,
        fromTick: tc.fromTick,
        toTick: tc.toTick,
        travelerEntityIds: travelerIds,
        travelerNames,
        travelerColors,
        isTeam,
        label: tc.label || (tc.kind === 'future_jump' ? '未来跃迁' : tc.kind === 'excursion' ? '过去游历' : '时空回溯'),
        colorHex,
      });
    }

    // ⑤ Future-Jump Absence Fog Segments
    for (const seg of rawFogSegments) {
      if (!seg || !seg.id || !Number.isFinite(seg.fromTick) || !Number.isFinite(seg.toTick)) continue;
      const wk = seg.worldKey || primaryWorldKey;
      const loTick = Math.min(seg.fromTick, seg.toTick);
      const hiTick = Math.max(seg.fromTick, seg.toTick);
      const fromU = mapTemporalU(loTick);
      const toU = Math.max(fromU, mapTemporalU(hiTick));
      const { conduit: parentConduit } = resolveParentForWorldAtU(wk, (fromU + toU) * 0.5);
      let totalEvents = 0;
      let revealedCount = 0;
      for (const ev of events) {
        if (ev.temporalBranchId) continue;
        if (ev.tick < loTick || ev.tick > hiTick) continue;
        if (hasMultiWorld && wk && ev.worldKey && ev.worldKey !== 'cross' && ev.worldKey !== wk) continue;
        totalEvents++;
        const bareId = ev.id.startsWith('play:') ? ev.id.slice(5) : ev.id;
        const unlocked = Boolean(seg.allRevealed)
          || seg.revealedIds.includes(ev.id)
          || (bareId !== ev.id && seg.revealedIds.includes(bareId));
        if (unlocked) revealedCount++;
      }
      fogSegments.push({
        id: seg.id,
        conduitId: parentConduit.id,
        worldKey: wk,
        fromU,
        toU,
        fromTick: loTick,
        toTick: hiTick,
        totalEvents,
        revealedCount,
        travelerEntityIds: [...(seg.travelerEntityIds || [])],
        travelerNames: resolveNames(seg.travelerEntityIds),
        ...(seg.summary ? { summary: seg.summary } : {}),
      });
    }

    // ⑥ Normalized Private Traveler Memories
    for (const mem of temporal.privateMemories || []) {
      if (!mem || !mem.id) continue;
      travelerMemories.push({
        id: mem.id,
        sourceKind: mem.sourceKind,
        sourceBranchId: mem.sourceBranchId,
        ...(mem.attemptNo !== undefined ? { attemptNo: mem.attemptNo } : {}),
        fromTick: mem.fromTick,
        toTick: mem.toTick,
        summary: mem.summary,
        ...(mem.cause ? { cause: mem.cause } : {}),
        ...(mem.intelGained ? { intelGained: mem.intelGained } : {}),
        travelerEntityIds: [...(mem.travelerEntityIds || [])],
        travelerNames: resolveNames(mem.travelerEntityIds),
      });
    }

    // Keep events strictly monotonically sorted in u for uToTick/tickToU binary searches
    if (ghostConduitCount > 0 || trialStubs.length > 0) {
      events.sort((a, b) => a.u - b.u || a.tick - b.tick || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    }
  }

  const hasTemporalBranches = Boolean(
    ghostConduitCount > 0
    || trialStubs.length > 0
    || transitCorridors.length > 0
    || fogSegments.length > 0
    || saveAnchors.length > 0,
  );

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
      ...(hasMultiWorld && convergence ? { worldKey: worldKeyOfId(meta.id, convergence) } : {}),
    });
  }
  entities.sort((a, b) => b.stages.length - a.stages.length || (a.entityId < b.entityId ? -1 : 1));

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
      conduits,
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
    conduits,
    events,
    causalEdges,
    entities,
    totalEventCount: events.length,
    isMultiWorld: hasMultiWorld,
    hasTemporalBranches,
    portalLinks,
    ...(rippleArcs.length ? { rippleArcs } : {}),
    ...(transitCorridors.length ? { transitCorridors } : {}),
    ...(trialStubs.length ? { trialStubs } : {}),
    ...(fogSegments.length ? { fogSegments } : {}),
    ...(saveAnchors.length ? { saveAnchors } : {}),
    ...(travelerMemories.length ? { travelerMemories } : {}),
    ...(overflowNote ? { overflowNote } : {}),
  };
}
