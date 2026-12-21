// Pure domain multi-world convergence weaver (WorldLoom M26).
// Zero external packages, zero DOM, zero Math.random(), 100% deterministic.
import type {
  CanonPack,
  CombatLink,
  CombatNode,
  Condition,
  Effect,
  Fact,
  FactValue,
  Id,
  LedgerRecord,
  Outcome,
  PackArc,
  PackCombat,
  PackEdge,
  PackEntity,
  PackEvent,
  PackFrame,
  PackIdentityLink,
  PackPredicate,
  PackRelation,
  PackTime,
  PackWhen,
  StoryTime,
  Until,
  Visibility,
} from './types';
import type { EventSummary } from './summary';
import { packAbilities, packSetting, remapEntityAspects, type AspectRemapOps } from './aspects';
import { DAY, fromTick, pad2, parseOriginLabel, toTick } from './time';
import { MAIN_FRAME, parseLocal } from './frames';
import { validatePackText, valuesEqual, type LintIssue, type LoadedPack } from './pack';
import { applyRecord, reduce } from './reducer';
import { adjudicateDefault, buildBootstrap, effectsToDeltas, isDue } from './schedule';
import { deepClone, uniq } from './util';
import {
  CONVERGENCE_WORLD_PREFIX_RE,
  CONVERGENCE_SYNTH_PREFIX,
  MAX_CONVERGENCE_WORLDS,
  DEFAULT_WORLD_COLORS,
  parseWorldPrefix,
  isSyntheticConvergenceId,
  worldKeyOfId,
} from './world-convergence-keys';

export {
  CONVERGENCE_WORLD_PREFIX_RE,
  CONVERGENCE_SYNTH_PREFIX,
  MAX_CONVERGENCE_WORLDS,
  DEFAULT_WORLD_COLORS,
  parseWorldPrefix,
  isSyntheticConvergenceId,
  worldKeyOfId,
};

// ---------------------------------------------------------------------------------------------
// Constants & Contracts

const WORLD_KEY_RE = /^[a-z0-9]{2,12}$/;
const PACK_ID_RE = /^[a-z][a-z0-9_.-]*$/;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
const RESERVED_SECONDARY_KEYS = new Set(['main', 'conv', 'cross']);
const RESERVED_PRIMARY_KEYS = new Set(['conv', 'cross']);
const MAX_SANDBOX_HINTS = 20000;

const SYNTH_SOURCE_ID: Id = `${CONVERGENCE_SYNTH_PREFIX}src`;
const SYNTH_NEXUS_ID: Id = `${CONVERGENCE_SYNTH_PREFIX}nexus`;
const SYNTH_CONVERGED_PRED: Id = `${CONVERGENCE_SYNTH_PREFIX}converged`;

export type ConvergenceLinkKind = 'full_merge' | 'bridge_portal' | 'high_tier_leak';
export type ConvergenceTopology = ConvergenceLinkKind;
export type ConvergenceTiming = 'past' | 'present' | 'future';
export type CalendarAlignMode = 'same_origin' | 'anchor_tick' | 'day_offset';

const MIN_CONVERGENCE_TIME_RATE = 0.1;
const MAX_CONVERGENCE_TIME_RATE = 10;
const YEAR_MINUTES = 365 * DAY;
const TWO_YEARS_MINUTES = 2 * YEAR_MINUTES;
const TEN_YEARS_MINUTES = 10 * YEAR_MINUTES;
const FIFTY_YEARS_MINUTES = 50 * YEAR_MINUTES;
const CENTURY_MINUTES = 100 * YEAR_MINUTES;
const JUMP_GAP_STRONG_DAYS = 120 * DAY;
const JUMP_GAP_SEASON_DAYS = 90 * DAY;

export const DEFAULT_OMEGA_COMPRESSED_MINUTES = 18 * DAY;
const MIN_OMEGA_COMPRESSED_MINUTES = DAY;
const MAX_OMEGA_COMPRESSED_MINUTES = 365 * DAY;
const MIN_TIME_SEGMENT_SPAN = 60;

export type ConvergenceTimeSegmentKind = 'omega' | 'rate';

export interface ConvergenceTimeSegment {
  id: string;
  kind: ConvergenceTimeSegmentKind;
  /** Original world tick start. */
  startTick: number;
  /** Original world tick end (strictly > startTick). */
  endTick: number;
  /** Active when kind === 'rate', clamped to [0.1, 10]. */
  rate?: number;
  /** Collapsed seam width on the stage axis when kind === 'omega' (defaults to 18 * DAY). */
  compressedMinutes?: number;
  label?: string;
}

export interface StageTickMappingInfo {
  realTick: number;
  inSegment: ConvergenceTimeSegment | null;
  segmentT: number;
}

/**
 * Resolve the effective secondary-world time rate for a convergence topology.
 * - `full_merge`: physically locked to 1x (merged worlds share one timeline and clock speed).
 * - `bridge_portal` / `high_tier_leak`: finite positive rate clamped to [0.1, 10], defaulting to 1.
 */
export function computeEffectiveTimeRate(
  topology: ConvergenceTopology,
  rawRate?: number,
): number {
  if (topology !== 'bridge_portal' && topology !== 'high_tier_leak') return 1;
  if (typeof rawRate !== 'number' || !Number.isFinite(rawRate) || rawRate <= 0) return 1;
  return Math.min(MAX_CONVERGENCE_TIME_RATE, Math.max(MIN_CONVERGENCE_TIME_RATE, rawRate));
}

function clampSegmentRate(rawRate: number | undefined): number {
  if (typeof rawRate !== 'number' || !Number.isFinite(rawRate) || rawRate <= 0) return 1;
  return Math.min(MAX_CONVERGENCE_TIME_RATE, Math.max(MIN_CONVERGENCE_TIME_RATE, rawRate));
}

/**
 * Validate, normalize, sort, and de-overlap optional TimeSegments (omega folds & local speed segments).
 * Returns a strictly ordered, non-overlapping list with valid positive spans.
 */
export function sanitizeTimeSegments(raw: unknown): ConvergenceTimeSegment[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const cleaned: ConvergenceTimeSegment[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const kind = o.kind === 'omega' || o.kind === 'rate' ? o.kind : null;
    if (!kind) continue;
    const startRaw = typeof o.startTick === 'number' && Number.isFinite(o.startTick) ? Math.round(o.startTick) : NaN;
    const endRaw = typeof o.endTick === 'number' && Number.isFinite(o.endTick) ? Math.round(o.endTick) : NaN;
    if (!Number.isFinite(startRaw) || !Number.isFinite(endRaw)) continue;
    if (endRaw - startRaw < MIN_TIME_SEGMENT_SPAN) continue;

    const idBase = typeof o.id === 'string' && o.id.trim() ? o.id.trim().slice(0, 64) : `seg_${kind}_${i + 1}`;
    const label = typeof o.label === 'string' && o.label.trim() ? o.label.trim().slice(0, 96) : undefined;
    if (kind === 'omega') {
      const rawSpan = endRaw - startRaw;
      const reqComp = typeof o.compressedMinutes === 'number' && Number.isFinite(o.compressedMinutes) && o.compressedMinutes > 0
        ? Math.round(o.compressedMinutes)
        : DEFAULT_OMEGA_COMPRESSED_MINUTES;
      const clampedComp = Math.min(MAX_OMEGA_COMPRESSED_MINUTES, Math.max(MIN_OMEGA_COMPRESSED_MINUTES, reqComp));
      // Guarantee omega fold strictly compresses its own raw span while remaining > 0 for bijective invertibility.
      const effComp = clampedComp < rawSpan ? clampedComp : Math.max(30, Math.round(rawSpan * 0.15));
      cleaned.push({
        id: idBase,
        kind: 'omega',
        startTick: startRaw,
        endTick: endRaw,
        compressedMinutes: effComp,
        ...(label ? { label } : {}),
      });
    } else {
      const rate = clampSegmentRate(typeof o.rate === 'number' ? o.rate : undefined);
      // Drop no-op 1x rate segments cleanly.
      if (Math.abs(rate - 1) < 1e-4) continue;
      cleaned.push({
        id: idBase,
        kind: 'rate',
        startTick: startRaw,
        endTick: endRaw,
        rate,
        ...(label ? { label } : {}),
      });
    }
  }
  if (cleaned.length === 0) return [];
  cleaned.sort((a, b) => a.startTick - b.startTick || a.endTick - b.endTick || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const out: ConvergenceTimeSegment[] = [];
  const usedIds = new Set<string>();
  for (const seg of cleaned) {
    if (out.length > 0 && seg.startTick < out[out.length - 1].endTick) {
      continue;
    }
    let id = seg.id;
    let n = 2;
    while (usedIds.has(id)) {
      id = `${seg.id}_${n++}`;
    }
    usedIds.add(id);
    out.push(id === seg.id ? seg : { ...seg, id });
  }
  return out;
}

function segmentTargetVirtSpan(seg: ConvergenceTimeSegment, baseRate: number): number {
  const safeBase = Number.isFinite(baseRate) && baseRate > 0 ? baseRate : 1;
  const raw = seg.endTick - seg.startTick;
  if (seg.kind === 'omega') {
    const comp = typeof seg.compressedMinutes === 'number' && Number.isFinite(seg.compressedMinutes) && seg.compressedMinutes > 0
      ? seg.compressedMinutes
      : DEFAULT_OMEGA_COMPRESSED_MINUTES;
    return Math.max(1, comp * safeBase);
  }
  const r = clampSegmentRate(seg.rate);
  return Math.max(1, (raw / r) * safeBase);
}

/**
 * Strictly monotonic piecewise-linear mapping from original world ticks to virtual ticks
 * (accounting for sorted non-overlapping `omega` folds and local `rate` segments).
 */
export function realToVirtTick(
  realTick: number,
  segs: readonly ConvergenceTimeSegment[] | undefined,
  baseRate = 1,
): number {
  if (!segs || segs.length === 0) return realTick;
  const safeBase = Number.isFinite(baseRate) && baseRate > 0 ? baseRate : 1;
  let shift = 0;
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    const raw = seg.endTick - seg.startTick;
    if (raw <= 0) continue;
    const target = segmentTargetVirtSpan(seg, safeBase);
    if (realTick <= seg.startTick) break;
    if (realTick >= seg.endTick) {
      shift += raw - target;
    } else {
      const f = (realTick - seg.startTick) / raw;
      return (seg.startTick - shift) + f * target;
    }
  }
  return realTick - shift;
}

/**
 * Exact inverse of `realToVirtTick`: recovers original `realTick` and reports whether
 * the point falls inside an `omega` or local `rate` segment (`segmentT` in [0, 1]).
 */
export function virtToRealTickInfo(
  virtTick: number,
  segs: readonly ConvergenceTimeSegment[] | undefined,
  baseRate = 1,
): StageTickMappingInfo {
  if (!segs || segs.length === 0) {
    return { realTick: virtTick, inSegment: null, segmentT: 0 };
  }
  const safeBase = Number.isFinite(baseRate) && baseRate > 0 ? baseRate : 1;
  let shift = 0;
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    const raw = seg.endTick - seg.startTick;
    if (raw <= 0) continue;
    const target = segmentTargetVirtSpan(seg, safeBase);
    const vStart = seg.startTick - shift;
    const vEnd = vStart + target;
    if (virtTick <= vStart) {
      return { realTick: virtTick + shift, inSegment: null, segmentT: 0 };
    }
    if (virtTick < vEnd) {
      const f = (virtTick - vStart) / target;
      return {
        realTick: seg.startTick + f * raw,
        inSegment: seg,
        segmentT: f,
      };
    }
    shift += raw - target;
  }
  return { realTick: virtTick + shift, inSegment: null, segmentT: 0 };
}

/**
 * Map a primary-world original tick to the shared stage coordinate.
 * Invariant: `mainToStage(clockTick, mainSegs, clockTick) === clockTick` (zero drift at current clock).
 */
export function mainToStage(
  mainTick: number,
  mainSegs: readonly ConvergenceTimeSegment[] | undefined,
  clockTick: number,
): number {
  if (!mainSegs || mainSegs.length === 0) return mainTick;
  const clockVirt = realToVirtTick(clockTick, mainSegs, 1);
  return clockTick + (realToVirtTick(mainTick, mainSegs, 1) - clockVirt);
}

/**
 * Exact inverse of `mainToStage`: maps a shared stage coordinate back to the primary world's
 * original tick and segment hit metadata.
 */
export function stageToMain(
  stageTick: number,
  mainSegs: readonly ConvergenceTimeSegment[] | undefined,
  clockTick: number,
): StageTickMappingInfo {
  if (!mainSegs || mainSegs.length === 0) {
    return { realTick: stageTick, inSegment: null, segmentT: 0 };
  }
  const clockVirt = realToVirtTick(clockTick, mainSegs, 1);
  const v = clockVirt + (stageTick - clockTick);
  return virtToRealTickInfo(v, mainSegs, 1);
}

/**
 * Map a secondary-world original tick to the shared stage coordinate using its global `baseRate`,
 * local `subSegs`, and anchor pivot `(anchorStage, anchorSubVirt)`.
 */
export function subToStage(
  subTick: number,
  subSegs: readonly ConvergenceTimeSegment[] | undefined,
  baseRate: number,
  anchorStage: number,
  anchorSubVirt: number,
): number {
  const safeBase = Number.isFinite(baseRate) && baseRate > 0 ? baseRate : 1;
  const v = realToVirtTick(subTick, subSegs, safeBase);
  return anchorStage + (v - anchorSubVirt) / safeBase;
}

/**
 * Exact inverse of `subToStage`: maps a shared stage coordinate back to the secondary world's
 * original tick and segment hit metadata.
 */
export function stageToSub(
  stageTick: number,
  subSegs: readonly ConvergenceTimeSegment[] | undefined,
  baseRate: number,
  anchorStage: number,
  anchorSubVirt: number,
): StageTickMappingInfo {
  const safeBase = Number.isFinite(baseRate) && baseRate > 0 ? baseRate : 1;
  const v = anchorSubVirt + (stageTick - anchorStage) * safeBase;
  return virtToRealTickInfo(v, subSegs, safeBase);
}

export interface CalendarAlignSpec {
  mode: CalendarAlignMode;
  anchorPrimaryTick?: number;
  anchorSecondaryTick?: number;
  dayOffset?: number;
  offsetMinutes?: number;
}

export interface ConvergenceWorld {
  worldKey: string;
  isPrimary: boolean;
  label: string;
  packId: string;
  packVersion: string;
  packHash?: string;
  packFile?: string;
  colorHex: string;
  calendarAlign: CalendarAlignSpec;
  offsetMinutes: number;
  timeRate?: number;
  /** M28.5: optional per-world bidirectional omega folds & local-speed segments (disabled for full_merge). */
  segments?: ConvergenceTimeSegment[];
  enteredAtTick?: number;
  enteredAtMessageId?: string;
  splitAtTick?: number;
  mainFrameId?: Id;
  entityCount?: number;
  eventCount?: number;
}

export interface ConvergenceEntityAnchor {
  worldKey: string;
  entityId: Id;
  label?: string;
}

export interface ConvergenceLink {
  id: string;
  kind: ConvergenceLinkKind;
  fromWorldKey: string;
  toWorldKey: string;
  timing: ConvergenceTiming;
  atTick: number;
  omenSpanMinutes?: number;
  title?: string;
  description?: string;
  anchors?: ConvergenceEntityAnchor[];
  eventId?: Id;
  omenEventId?: Id;
}

export interface ConvergenceConfig {
  version: 1;
  worlds: ConvergenceWorld[];
  links: ConvergenceLink[];
  /** M28.5: optional primary-world omega folds & local-speed segments. */
  mainSegments?: ConvergenceTimeSegment[];
  /** M28.5: anchor clock tick pinned invariant when mainSegments are active. */
  segmentClockTick?: number;
  splitEvents?: Record<string, Id>;
  wovenAtTick?: number;
  midGameMerged?: boolean;
}

export interface WeaveWorldInput {
  worldKey?: string;
  isPrimary: boolean;
  pack: CanonPack;
  label?: string;
  colorHex?: string;
  packHash?: string;
  packFile?: string;
  calendarAlign?: CalendarAlignSpec;
  timeRate?: number;
  /** M28.5: optional per-world omega folds & local-speed segments (ignored when linked via full_merge). */
  segments?: ConvergenceTimeSegment[];
  enteredAtTick?: number;
  enteredAtMessageId?: string;
  splitAtTick?: number;
}

export interface WeaveWorldOptions {
  /** Existing worlds already active in the campaign during incremental mid-game merges (used for strict duplicate rejection). */
  existingWorlds?: readonly ConvergenceWorld[];
  /** M28.5: optional primary-world omega folds & local-speed segments. */
  mainSegments?: readonly ConvergenceTimeSegment[];
  /** M28.5: invariant clock tick for primary-world segment mapping (defaults to primary coverage.start). */
  clockTick?: number;
}

export interface WorldIdRemapTable {
  entities: Record<Id, Id>;
  events: Record<Id, Id>;
  predicates: Record<Id, Id>;
  sources: Record<Id, Id>;
  arcs: Record<Id, Id>;
  frames: Record<Id, Id>;
  combatNodes: Record<Id, Id>;
  abilities: Record<Id, Id>;
}

export interface WeaveResult {
  ok: boolean;
  pack?: CanonPack;
  packText?: string;
  loaded?: LoadedPack;
  config?: ConvergenceConfig;
  errors: LintIssue[];
  warnings: LintIssue[];
  idMaps?: Record<string, WorldIdRemapTable>;
}

// ---------------------------------------------------------------------------------------------
// Pure Key / Prefix Helpers

/** Normalize a world display title for deterministic duplicate detection across Unicode widths, case, and separators. */
export function normalizeWorldTitle(raw: string): string {
  return String(raw || '')
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/[\s·・•\-_—–]+/g, ' ');
}

/** Normalize an arbitrary world name/id into a valid secondary worldKey matching ^[a-z0-9]{2,12}$ without colliding with main/conv/cross. */
export function normalizeWorldKey(raw: string, fallbackIdx: number): string {
  const idx = Number.isFinite(fallbackIdx) ? Math.max(0, Math.floor(fallbackIdx)) : 1;
  const fallback = `w${idx}`.slice(0, 12);
  let cleaned = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 12);
  if (cleaned.length === 1) {
    cleaned = `${cleaned}${idx}`.slice(0, 12);
  }
  if (cleaned.length < 2 || RESERVED_SECONDARY_KEYS.has(cleaned)) {
    return fallback.length >= 2 && !RESERVED_SECONDARY_KEYS.has(fallback) ? fallback : 'w1';
  }
  return cleaned;
}

/** Prefix a pack ID for secondary worlds while leaving World 0 (primary) IDs completely untouched. Ensures result matches $defs/id. */
export function prefixId(worldKey: string, id: Id, isPrimary: boolean): Id {
  if (isPrimary) return id;
  const wk = WORLD_KEY_RE.test(worldKey) && !RESERVED_SECONDARY_KEYS.has(worldKey)
    ? worldKey
    : normalizeWorldKey(worldKey, 1);
  const raw = String(id || 'x').toLowerCase();
  const safe = PACK_ID_RE.test(raw)
    ? raw
    : raw.replace(/[^a-z0-9_.-]/g, '_').replace(/^_+/, '') || 'x';
  return `w_${wk}__${safe}`;
}

// ---------------------------------------------------------------------------------------------
// Calendar Alignment

function utcEpochDay(o: { y: number; m: number; d: number }): number {
  const dt = new Date(0);
  dt.setUTCFullYear(o.y, o.m - 1, o.d);
  dt.setUTCHours(0, 0, 0, 0);
  return Math.round(dt.getTime() / 86400000);
}

/** Compute minute offset `offsetMinutes` such that `t_main = t_secondary + offsetMinutes`. */
export function computeCalendarOffsetMinutes(
  primary: CanonPack,
  secondary: CanonPack,
  align: {
    mode: CalendarAlignMode;
    anchorPrimaryTick?: number;
    anchorSecondaryTick?: number;
    dayOffset?: number;
    offsetMinutes?: number;
  },
): number {
  const mode: CalendarAlignMode = align?.mode || 'same_origin';
  if (mode === 'anchor_tick') {
    const hasP = typeof align.anchorPrimaryTick === 'number' && Number.isFinite(align.anchorPrimaryTick);
    const hasS = typeof align.anchorSecondaryTick === 'number' && Number.isFinite(align.anchorSecondaryTick);
    if (hasP || hasS) {
      const pTick = hasP ? align.anchorPrimaryTick! : toTick(primary.coverage.start);
      const sTick = hasS ? align.anchorSecondaryTick! : toTick(secondary.coverage.start);
      return Math.round(pTick - sTick);
    }
    if (typeof align.offsetMinutes === 'number' && Number.isFinite(align.offsetMinutes)) {
      return Math.round(align.offsetMinutes);
    }
    return Math.round(toTick(primary.coverage.start) - toTick(secondary.coverage.start));
  }
  if (mode === 'day_offset') {
    if (typeof align.dayOffset === 'number' && Number.isFinite(align.dayOffset)) {
      return Math.round(align.dayOffset * DAY);
    }
    if (typeof align.offsetMinutes === 'number' && Number.isFinite(align.offsetMinutes)) {
      return Math.round(align.offsetMinutes);
    }
    return 0;
  }
  // mode === 'same_origin'
  const po = parseOriginLabel(primary.calendar?.origin_label);
  const so = parseOriginLabel(secondary.calendar?.origin_label);
  if (po && so) {
    return (utcEpochDay(so) - utcEpochDay(po)) * DAY;
  }
  if (typeof align.offsetMinutes === 'number' && Number.isFinite(align.offsetMinutes)) {
    return Math.round(align.offsetMinutes);
  }
  return 0;
}

function resolveAlignmentPivot(
  primary: CanonPack,
  secondary: CanonPack,
  align: CalendarAlignSpec,
  offsetMinutes: number,
  mergeAtTick?: number,
  primaryClockTick?: number,
): number {
  const mode: CalendarAlignMode = align?.mode || 'same_origin';
  if (mode === 'anchor_tick') {
    if (typeof align.anchorPrimaryTick === 'number' && Number.isFinite(align.anchorPrimaryTick)) {
      return Math.round(align.anchorPrimaryTick);
    }
    if (typeof align.anchorSecondaryTick === 'number' && Number.isFinite(align.anchorSecondaryTick)) {
      return toTick(primary.coverage.start);
    }
  }
  if (typeof mergeAtTick === 'number' && Number.isFinite(mergeAtTick)) {
    return Math.round(mergeAtTick);
  }
  if (typeof primaryClockTick === 'number' && Number.isFinite(primaryClockTick)) {
    return Math.round(primaryClockTick);
  }
  return toTick(secondary.coverage.start) + offsetMinutes;
}

function mapSecondaryTick(
  tSub: number,
  offsetMinutes: number,
  anchorPivot: number,
  effectiveRate: number,
): number {
  if (effectiveRate === 1) return Math.round(tSub + offsetMinutes);
  return Math.round(anchorPivot + (tSub + offsetMinutes - anchorPivot) / effectiveRate);
}

// ---------------------------------------------------------------------------------------------
// World Era Clustering & Dual-Track Alignment Preview (0-Cost Deterministic)

export interface WorldEraCluster {
  id: string;
  startTick: number;
  endTick: number;
  eventCount: number;
  repEventId: Id;
  repEventTitle: string;
  repEventTick: number;
}

export interface WorldSparseOutlier {
  id: Id;
  title: string;
  tick: number;
  classification: 'HARD' | 'SOFT' | 'FREE';
}

export interface WorldNaturalGap {
  startTick: number;
  endTick: number;
  gapMinutes: number;
}

export interface WorldEraAnalysis {
  clusters: WorldEraCluster[];
  sparseOutliers: WorldSparseOutlier[];
  naturalGaps: WorldNaturalGap[];
}

export interface ExtractWorldEraClustersOptions {
  maxClusters?: number;
  worldKey?: string;
  convergence?: ConvergenceConfig | null;
}

interface EraEventItem {
  id: Id;
  lo: number;
  hi: number;
  origIdx: number;
  ev: PackEvent;
}

function clusterEventScore(loaded: LoadedPack, id: Id, ev: PackEvent): number {
  const clsScore =
    ev.classification === 'HARD' ? 1_000_000 : ev.classification === 'SOFT' ? 100_000 : 0;
  const entityWeight = ev.entity_ids.length;
  const edgeWeight =
    (loaded.edgesFrom.get(id)?.length ?? 0) + (loaded.edgesTo.get(id)?.length ?? 0);
  return clsScore + entityWeight + edgeWeight;
}

function findJumpGapCut(
  items: readonly EraEventItem[],
  start: number,
  end: number,
): { cutIdx: number; gap: number } | null {
  if (end <= start) return null;
  const spanStart = items[start].lo;
  const spanEnd = items[end].lo;
  const span = spanEnd - spanStart;
  if (span <= 0) return null;

  const positiveGaps: number[] = [];
  let maxGap = 0;
  for (let i = start; i < end; i++) {
    const g = items[i + 1].lo - items[i].lo;
    if (g > 0) {
      positiveGaps.push(g);
      if (g > maxGap) maxGap = g;
    }
  }
  if (maxGap <= 0 || positiveGaps.length === 0) return null;

  positiveGaps.sort((a, b) => a - b);
  const refGap = positiveGaps[Math.floor((positiveGaps.length - 1) * 0.5)];
  const isJump =
    maxGap >= YEAR_MINUTES
    || (maxGap >= JUMP_GAP_STRONG_DAYS && maxGap >= refGap * 3)
    || (maxGap >= JUMP_GAP_SEASON_DAYS && maxGap >= refGap * 4);
  if (!isJump) return null;

  let bestIdx = -1;
  let bestCentrality = -1;
  const tieFloor = maxGap * 0.999;
  for (let i = start; i < end; i++) {
    const g = items[i + 1].lo - items[i].lo;
    if (g < tieFloor) continue;
    const mid = (items[i].lo + items[i + 1].lo) / 2;
    const pos = (mid - spanStart) / span;
    const centrality = Math.min(pos, 1 - pos);
    if (centrality > bestCentrality) {
      bestCentrality = centrality;
      bestIdx = i;
    }
  }
  return bestIdx >= start ? { cutIdx: bestIdx, gap: maxGap } : null;
}

function findSpanSubdivisionCut(
  items: readonly EraEventItem[],
  start: number,
  end: number,
): { cutIdx: number; span: number } | null {
  if (end <= start) return null;
  const spanStart = items[start].lo;
  const spanEnd = items[end].lo;
  const span = spanEnd - spanStart;
  if (span <= TWO_YEARS_MINUTES) return null;

  let bestIdx = -1;
  let bestScore = -1;
  for (let i = start; i < end; i++) {
    const g = items[i + 1].lo - items[i].lo;
    if (g <= 0) continue;
    const mid = (items[i].lo + items[i + 1].lo) / 2;
    const pos = (mid - spanStart) / span;
    const centrality = Math.min(pos, 1 - pos);
    const score = g * (0.35 + 1.3 * centrality);
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx >= start ? { cutIdx: bestIdx, span } : null;
}

/**
 * Deterministically analyze a world pack's dated events into:
 * - `clusters`: genuinely dense chronological era blocks (NEVER stretching isolated ancient dots into a 2,000-year fake bar)
 * - `sparseOutliers`: isolated ancient / multi-century sparse entries emitted as discrete points
 * - `naturalGaps`: long blank stretches (> 120 days) between consecutive dense era clusters suitable for one-click Ω folding
 */
export function analyzeWorldEraStructure(
  loaded: LoadedPack,
  opts?: ExtractWorldEraClustersOptions,
): WorldEraAnalysis {
  const filterWorld = typeof opts?.worldKey === 'string' && opts.worldKey.trim()
    ? opts.worldKey.trim()
    : null;
  const items: EraEventItem[] = [];
  for (let idx = 0; idx < loaded.timeIndex.length; idx++) {
    const te = loaded.timeIndex[idx];
    if (!Number.isFinite(te.lo)) continue;
    if (isSyntheticConvergenceId(te.id)) continue;
    if (filterWorld && worldKeyOfId(te.id, opts?.convergence) !== filterWorld) continue;
    const ev = loaded.events.get(te.id);
    if (!ev) continue;
    items.push({
      id: te.id,
      lo: te.lo,
      hi: Number.isFinite(te.hi) ? te.hi : te.lo,
      origIdx: idx,
      ev,
    });
  }
  if (items.length === 0) {
    return { clusters: [], sparseOutliers: [], naturalGaps: [] };
  }

  items.sort((a, b) => a.lo - b.lo || a.origIdx - b.origIdx);

  const rawMax = typeof opts?.maxClusters === 'number' && Number.isFinite(opts.maxClusters)
    ? Math.floor(opts.maxClusters)
    : 8;
  const maxClusters = Math.max(1, Math.min(items.length, rawMax));

  // Step 1: Split strictly across multi-decade / 10-year voids first so isolated ancient points
  // (e.g. AD 1, AD 829, 1955) are NEVER glued to dense modern eras or to each other into a 2,000-year bar.
  const coarseIslands: { start: number; end: number }[] = [];
  let islandStart = 0;
  for (let i = 0; i < items.length - 1; i++) {
    if (items[i + 1].lo - items[i].lo >= TEN_YEARS_MINUTES) {
      coarseIslands.push({ start: islandStart, end: i });
      islandStart = i + 1;
    }
  }
  coarseIslands.push({ start: islandStart, end: items.length - 1 });

  // Step 2: Classify sparse outlier islands vs genuinely dense eras (only when pack has >= 6 dated events
  // and at least one dense era remains, so small test packs keep full coverage).
  const sparseOutliers: WorldSparseOutlier[] = [];
  const denseSegments: { start: number; end: number }[] = [];
  const islandIsSparse: boolean[] = coarseIslands.map((seg, idx) => {
    if (items.length < 6 || coarseIslands.length <= 1) return false;
    const cnt = seg.end - seg.start + 1;
    const span = items[seg.end].lo - items[seg.start].lo;
    const prevGap = idx > 0 ? items[seg.start].lo - items[coarseIslands[idx - 1].end].lo : Infinity;
    const nextGap = idx + 1 < coarseIslands.length ? items[coarseIslands[idx + 1].start].lo - items[seg.end].lo : Infinity;
    const nearestGap = Math.min(prevGap, nextGap);
    if (cnt === 1 && nearestGap >= TEN_YEARS_MINUTES) return true;
    if (span >= TEN_YEARS_MINUTES && (cnt <= 5 || span / Math.max(1, cnt - 1) >= 5 * YEAR_MINUTES)) return true;
    if (cnt <= 3 && cnt / items.length <= 0.03 && nearestGap >= FIFTY_YEARS_MINUTES) return true;
    if (cnt <= 2 && span < YEAR_MINUTES && nearestGap >= CENTURY_MINUTES && items.length >= 10) return true;
    return false;
  });

  const hasAnyDense = islandIsSparse.some((s) => !s);
  for (let idx = 0; idx < coarseIslands.length; idx++) {
    const seg = coarseIslands[idx];
    if (hasAnyDense && islandIsSparse[idx]) {
      for (let k = seg.start; k <= seg.end; k++) {
        const it = items[k];
        sparseOutliers.push({
          id: it.id,
          title: it.ev.title.trim(),
          tick: it.lo,
          classification: it.ev.classification,
        });
      }
    } else {
      denseSegments.push({ start: seg.start, end: seg.end });
    }
  }

  // Step 3: If denseSegments already exceed maxClusters, merge ONLY close pairs (< 10 years);
  // never glue across a multi-century void! Any excess tiny islands beyond maxClusters become outliers.
  const segments: { start: number; end: number }[] = [...denseSegments];
  while (segments.length > maxClusters) {
    let bestMergeIdx = -1;
    let bestMergeGap = Infinity;
    for (let i = 0; i < segments.length - 1; i++) {
      const gap = items[segments[i + 1].start].lo - items[segments[i].end].lo;
      if (gap < TEN_YEARS_MINUTES && gap < bestMergeGap) {
        bestMergeGap = gap;
        bestMergeIdx = i;
      }
    }
    if (bestMergeIdx >= 0) {
      segments.splice(bestMergeIdx, 2, {
        start: segments[bestMergeIdx].start,
        end: segments[bestMergeIdx + 1].end,
      });
    } else {
      // Cannot merge without bridging >= 10-year void; demote smallest-count island to sparseOutliers.
      let minIdx = 0;
      let minCount = Infinity;
      for (let i = 0; i < segments.length; i++) {
        const c = segments[i].end - segments[i].start + 1;
        if (c < minCount) {
          minCount = c;
          minIdx = i;
        }
      }
      const [dropped] = segments.splice(minIdx, 1);
      for (let k = dropped.start; k <= dropped.end; k++) {
        const it = items[k];
        sparseOutliers.push({
          id: it.id,
          title: it.ev.title.trim(),
          tick: it.lo,
          classification: it.ev.classification,
        });
      }
    }
  }

  // Step 4: Subdivide remaining dense clusters cleanly up to maxClusters.
  while (segments.length < maxClusters) {
    let bestJumpSeg = -1;
    let bestJumpCut = -1;
    let bestJumpGap = -1;
    let bestJumpSpan = -1;
    let bestJumpCount = -1;

    for (let sIdx = 0; sIdx < segments.length; sIdx++) {
      const seg = segments[sIdx];
      const found = findJumpGapCut(items, seg.start, seg.end);
      if (!found) continue;
      const segSpan = items[seg.end].lo - items[seg.start].lo;
      const segCount = seg.end - seg.start + 1;
      if (
        found.gap > bestJumpGap
        || (found.gap === bestJumpGap && segSpan > bestJumpSpan)
        || (found.gap === bestJumpGap && segSpan === bestJumpSpan && segCount > bestJumpCount)
      ) {
        bestJumpSeg = sIdx;
        bestJumpCut = found.cutIdx;
        bestJumpGap = found.gap;
        bestJumpSpan = segSpan;
        bestJumpCount = segCount;
      }
    }

    if (bestJumpSeg >= 0) {
      const seg = segments[bestJumpSeg];
      segments.splice(
        bestJumpSeg,
        1,
        { start: seg.start, end: bestJumpCut },
        { start: bestJumpCut + 1, end: seg.end },
      );
      continue;
    }

    let bestSpanSeg = -1;
    let bestSpanCut = -1;
    let bestSpanVal = -1;
    let bestSpanCount = -1;

    for (let sIdx = 0; sIdx < segments.length; sIdx++) {
      const seg = segments[sIdx];
      const found = findSpanSubdivisionCut(items, seg.start, seg.end);
      if (!found) continue;
      const segCount = seg.end - seg.start + 1;
      if (
        found.span > bestSpanVal
        || (found.span === bestSpanVal && segCount > bestSpanCount)
      ) {
        bestSpanSeg = sIdx;
        bestSpanCut = found.cutIdx;
        bestSpanVal = found.span;
        bestSpanCount = segCount;
      }
    }

    if (bestSpanSeg >= 0) {
      const seg = segments[bestSpanSeg];
      segments.splice(
        bestSpanSeg,
        1,
        { start: seg.start, end: bestSpanCut },
        { start: bestSpanCut + 1, end: seg.end },
      );
      continue;
    }

    break;
  }

  // Re-sort sparseOutliers chronologically for deterministic UI rendering
  sparseOutliers.sort((a, b) => a.tick - b.tick || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const clusters: WorldEraCluster[] = segments.map((seg, idx) => {
    let bestItem = items[seg.start];
    let bestScore = clusterEventScore(loaded, bestItem.id, bestItem.ev);
    for (let i = seg.start + 1; i <= seg.end; i++) {
      const cand = items[i];
      const score = clusterEventScore(loaded, cand.id, cand.ev);
      if (score > bestScore) {
        bestScore = score;
        bestItem = cand;
      }
    }
    return {
      id: `era_${idx + 1}`,
      startTick: items[seg.start].lo,
      endTick: items[seg.end].lo,
      eventCount: seg.end - seg.start + 1,
      repEventId: bestItem.id,
      repEventTitle: bestItem.ev.title.trim(),
      repEventTick: bestItem.lo,
    };
  });

  const naturalGaps: WorldNaturalGap[] = [];
  for (let i = 0; i < clusters.length - 1; i++) {
    const gap = clusters[i + 1].startTick - clusters[i].endTick;
    if (gap > JUMP_GAP_STRONG_DAYS) {
      naturalGaps.push({
        startTick: clusters[i].endTick,
        endTick: clusters[i + 1].startTick,
        gapMinutes: gap,
      });
    }
  }

  return { clusters, sparseOutliers, naturalGaps };
}

/**
 * Deterministically cluster a world pack's dated events into chronological era clusters (0 cost, 0 randomness).
 * Skips synthetic convergence events and isolated ancient sparse outliers (preventing fake 2,000-year solid bars),
 * picking one high-weight landmark event per cluster (`HARD > SOFT > FREE`, boosted by entities + edges).
 */
export function extractWorldEraClusters(
  loaded: LoadedPack,
  opts?: ExtractWorldEraClustersOptions,
): WorldEraCluster[] {
  return analyzeWorldEraStructure(loaded, opts).clusters;
}

export type DualTrackViewMode = 'focus_mainline' | 'full_span';

export interface DualTrackBinSample {
  id: Id;
  title: string;
  /** Original tick in this world's own calendar (for secondary, unaligned original tick). */
  origTick: number;
  /** Aligned tick on the primary timeline axis. */
  alignedTick: number;
}

export interface DualTrackBinDetail {
  binIndex: number;
  startTick: number;
  endTick: number;
  midTick: number;
  primaryCount: number;
  primarySamples: DualTrackBinSample[];
  secondaryCount: number;
  secondarySamples: DualTrackBinSample[];
  /** Original secondary-calendar tick corresponding to midTick (useful for hover date readout on empty bins). */
  secondaryOrigMidTick: number;
}

export interface DualTrackPreview {
  binCount: number;
  viewMode: DualTrackViewMode;
  minTick: number;
  maxTick: number;
  fullMinTick: number;
  fullMaxTick: number;
  focusMinTick: number;
  focusMaxTick: number;
  primaryBins: number[];
  secondaryBins: number[];
  bins: DualTrackBinDetail[];
  primaryCount: number;
  secondaryCount: number;
  outOfViewPrimaryCount: number;
  outOfViewSecondaryCount: number;
  primarySpan: [number, number] | null;
  primaryDenseSpan: [number, number] | null;
  primaryDenseU: [number, number] | null;
  secondaryAlignedSpan: [number, number] | null;
  secondaryDenseAlignedSpan: [number, number] | null;
  secondaryDenseAlignedU: [number, number] | null;
  secondaryOrigDenseSpan: [number, number] | null;
  overlapU: [number, number] | null;
  overlapPrimaryEvents: number;
  overlapSecondaryEvents: number;
  clockU: number | null;
  mergeU: number | null;
  effectiveTimeRate: number;
  offsetMinutes: number;
  anchorPivot: number;
}

export interface DualTrackAlignmentPreviewInput {
  mode: CalendarAlignMode;
  anchorPrimaryTick?: number;
  anchorSecondaryTick?: number;
  dayOffset?: number;
  offsetMinutes?: number;
  topology?: ConvergenceTopology;
  timeRate?: number;
  mergeAtTick?: number;
  primaryClockTick?: number;
  primaryWorldKey?: string;
  convergence?: ConvergenceConfig | null;
  binCount?: number;
  viewMode?: DualTrackViewMode;
  /** Optional explicit viewport bounds (e.g. user zoom/pan override) in primary timeline ticks. */
  viewMinTick?: number;
  viewMaxTick?: number;
}

interface DualTrackIndexedEvent {
  id: Id;
  title: string;
  origTick: number;
  alignedTick: number;
  weight: number;
}

/**
 * Compute a 0-cost deterministic dual-track event density, per-bin representative events & overlap preview
 * after aligning `secondary` onto `primary` using the exact same calendar offset, pivot, and effective
 * time-rate mapping as `weaveWorldPacks`.
 */
export function computeDualTrackAlignmentPreview(
  primary: LoadedPack,
  secondary: LoadedPack,
  align: DualTrackAlignmentPreviewInput,
): DualTrackPreview {
  const binCount =
    typeof align?.binCount === 'number' && Number.isFinite(align.binCount)
      ? Math.max(1, Math.min(512, Math.floor(align.binCount)))
      : 48;
  const viewMode: DualTrackViewMode =
    align?.viewMode === 'full_span' ? 'full_span' : 'focus_mainline';
  const topology: ConvergenceTopology = align?.topology ?? 'full_merge';
  const effectiveTimeRate = computeEffectiveTimeRate(topology, align?.timeRate);
  const offsetMinutes = computeCalendarOffsetMinutes(primary.pack, secondary.pack, align);
  const anchorPivot = resolveAlignmentPivot(
    primary.pack,
    secondary.pack,
    align,
    offsetMinutes,
    align?.mergeAtTick,
    align?.primaryClockTick,
  );

  const primaryFilter =
    typeof align?.primaryWorldKey === 'string' && align.primaryWorldKey.trim()
      ? align.primaryWorldKey.trim()
      : null;

  const primaryEvents: DualTrackIndexedEvent[] = [];
  for (const te of primary.timeIndex) {
    if (!Number.isFinite(te.lo)) continue;
    if (isSyntheticConvergenceId(te.id)) continue;
    if (primaryFilter && worldKeyOfId(te.id, align?.convergence) !== primaryFilter) continue;
    const ev = primary.events.get(te.id);
    primaryEvents.push({
      id: te.id,
      title: (ev?.title || te.id).trim(),
      origTick: te.lo,
      alignedTick: te.lo,
      weight: ev ? clusterEventScore(primary, te.id, ev) : 0,
    });
  }
  primaryEvents.sort((a, b) => a.alignedTick - b.alignedTick || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const secondaryEvents: DualTrackIndexedEvent[] = [];
  for (const te of secondary.timeIndex) {
    if (!Number.isFinite(te.lo)) continue;
    if (isSyntheticConvergenceId(te.id)) continue;
    const ev = secondary.events.get(te.id);
    const alignedTick = mapSecondaryTick(te.lo, offsetMinutes, anchorPivot, effectiveTimeRate);
    secondaryEvents.push({
      id: te.id,
      title: (ev?.title || te.id).trim(),
      origTick: te.lo,
      alignedTick,
      weight: ev ? clusterEventScore(secondary, te.id, ev) : 0,
    });
  }
  secondaryEvents.sort((a, b) => a.alignedTick - b.alignedTick || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const primaryCount = primaryEvents.length;
  const secondaryCount = secondaryEvents.length;
  const primarySpan: [number, number] | null =
    primaryCount > 0 ? [primaryEvents[0].alignedTick, primaryEvents[primaryCount - 1].alignedTick] : null;
  const secondaryAlignedSpan: [number, number] | null =
    secondaryCount > 0
      ? [secondaryEvents[0].alignedTick, secondaryEvents[secondaryCount - 1].alignedTick]
      : null;

  const pSummary = summarizeWorldTimeSpan(primary, {
    ...(primaryFilter ? { worldKey: primaryFilter, convergence: align?.convergence } : {}),
  });
  const sSummary = summarizeWorldTimeSpan(secondary);

  const primaryDenseSpan: [number, number] | null =
    pSummary.denseStart !== null && pSummary.denseEnd !== null
      ? [pSummary.denseStart, pSummary.denseEnd]
      : primarySpan;
  const secondaryOrigDenseSpan: [number, number] | null =
    sSummary.denseStart !== null && sSummary.denseEnd !== null
      ? [sSummary.denseStart, sSummary.denseEnd]
      : (secondaryCount > 0
        ? [
            Math.min(...secondaryEvents.map((e) => e.origTick)),
            Math.max(...secondaryEvents.map((e) => e.origTick)),
          ]
        : null);
  const secondaryDenseAlignedSpan: [number, number] | null = secondaryOrigDenseSpan
    ? (() => {
        const a = mapSecondaryTick(secondaryOrigDenseSpan[0], offsetMinutes, anchorPivot, effectiveTimeRate);
        const b = mapSecondaryTick(secondaryOrigDenseSpan[1], offsetMinutes, anchorPivot, effectiveTimeRate);
        return a <= b ? [a, b] : [b, a];
      })()
    : secondaryAlignedSpan;

  const clockTick =
    typeof align?.primaryClockTick === 'number' && Number.isFinite(align.primaryClockTick)
      ? Math.round(align.primaryClockTick)
      : null;
  const mergeTick =
    typeof align?.mergeAtTick === 'number' && Number.isFinite(align.mergeAtTick)
      ? Math.round(align.mergeAtTick)
      : null;

  const fullBounds: number[] = [];
  if (primarySpan) fullBounds.push(primarySpan[0], primarySpan[1]);
  if (secondaryAlignedSpan) fullBounds.push(secondaryAlignedSpan[0], secondaryAlignedSpan[1]);
  if (clockTick !== null) fullBounds.push(clockTick);
  if (mergeTick !== null) fullBounds.push(mergeTick);
  if (fullBounds.length === 0) {
    const fallbackStart = Number.isFinite(primary.coverage.start) ? primary.coverage.start : 0;
    const fallbackEnd = Number.isFinite(primary.coverage.end) ? primary.coverage.end : fallbackStart;
    fullBounds.push(fallbackStart, fallbackEnd);
  }
  const fullMinTick = Math.min(...fullBounds);
  const fullMaxTick = Math.max(...fullBounds);

  // Focus-mainline viewport: primary dense mainline (with current clock) ∪ aligned secondary dense mainline
  // plus ~15% breathing margin on each side, stripping out ancient/far-future empty voids.
  const focusBounds: number[] = [];
  if (primaryDenseSpan) focusBounds.push(primaryDenseSpan[0], primaryDenseSpan[1]);
  if (secondaryDenseAlignedSpan) focusBounds.push(secondaryDenseAlignedSpan[0], secondaryDenseAlignedSpan[1]);
  if (clockTick !== null) focusBounds.push(clockTick);
  if (mergeTick !== null) {
    if (focusBounds.length === 0) {
      focusBounds.push(mergeTick);
    } else {
      const fLo = Math.min(...focusBounds);
      const fHi = Math.max(...focusBounds);
      const fSpan = Math.max(30 * DAY, fHi - fLo);
      if (mergeTick >= fLo - fSpan * 1.5 && mergeTick <= fHi + fSpan * 1.5) {
        focusBounds.push(mergeTick);
      }
    }
  }
  if (focusBounds.length === 0) {
    focusBounds.push(fullMinTick, fullMaxTick);
  }
  const focusRawLo = Math.min(...focusBounds);
  const focusRawHi = Math.max(...focusBounds);
  const focusRawSpan = Math.max(14 * DAY, focusRawHi - focusRawLo);
  const focusPad = Math.max(7 * DAY, Math.round(focusRawSpan * 0.15));
  const focusMinTick = focusRawLo - focusPad;
  const focusMaxTick = focusRawHi + focusPad;

  const hasExplicitView =
    typeof align?.viewMinTick === 'number'
    && typeof align?.viewMaxTick === 'number'
    && Number.isFinite(align.viewMinTick)
    && Number.isFinite(align.viewMaxTick)
    && align.viewMaxTick > align.viewMinTick;

  const minTick = hasExplicitView
    ? Math.round(align.viewMinTick!)
    : (viewMode === 'focus_mainline' ? focusMinTick : fullMinTick);
  const maxTick = hasExplicitView
    ? Math.round(align.viewMaxTick!)
    : (viewMode === 'focus_mainline' ? focusMaxTick : fullMaxTick);

  const span = maxTick - minTick;
  const toU = (t: number): number => {
    if (span <= 0) return 0.5;
    return Math.max(0, Math.min(1, (t - minTick) / span));
  };
  const toUOptional = (t: number): number | null => {
    if (span <= 0) return 0.5;
    if (t < minTick || t > maxTick) return null;
    return Math.max(0, Math.min(1, (t - minTick) / span));
  };
  const toURange = (lo: number, hi: number): [number, number] | null => {
    if (hi < minTick || lo > maxTick) return null;
    return [toU(Math.max(minTick, lo)), toU(Math.min(maxTick, hi))];
  };

  const primaryRaw = new Array<number>(binCount).fill(0);
  const secondaryRaw = new Array<number>(binCount).fill(0);
  const primaryBuckets: DualTrackIndexedEvent[][] = Array.from({ length: binCount }, () => []);
  const secondaryBuckets: DualTrackIndexedEvent[][] = Array.from({ length: binCount }, () => []);
  let outOfViewPrimaryCount = 0;
  let outOfViewSecondaryCount = 0;

  let primaryPeak = 0;
  for (const item of primaryEvents) {
    if (item.alignedTick < minTick || item.alignedTick > maxTick) {
      outOfViewPrimaryCount++;
      continue;
    }
    const u = toU(item.alignedTick);
    const idx = Math.max(0, Math.min(binCount - 1, Math.floor(u * binCount)));
    const next = ++primaryRaw[idx];
    if (next > primaryPeak) primaryPeak = next;
    primaryBuckets[idx].push(item);
  }

  let secondaryPeak = 0;
  for (const item of secondaryEvents) {
    if (item.alignedTick < minTick || item.alignedTick > maxTick) {
      outOfViewSecondaryCount++;
      continue;
    }
    const u = toU(item.alignedTick);
    const idx = Math.max(0, Math.min(binCount - 1, Math.floor(u * binCount)));
    const next = ++secondaryRaw[idx];
    if (next > secondaryPeak) secondaryPeak = next;
    secondaryBuckets[idx].push(item);
  }

  const primaryBins = primaryPeak > 0 ? primaryRaw.map((v) => v / primaryPeak) : primaryRaw;
  const secondaryBins = secondaryPeak > 0 ? secondaryRaw.map((v) => v / secondaryPeak) : secondaryRaw;

  const pickSamples = (bucket: DualTrackIndexedEvent[]): DualTrackBinSample[] => {
    if (bucket.length === 0) return [];
    const ranked = [...bucket].sort(
      (a, b) => b.weight - a.weight || a.alignedTick - b.alignedTick || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
    return ranked.slice(0, 3).map((e) => ({
      id: e.id,
      title: e.title,
      origTick: e.origTick,
      alignedTick: e.alignedTick,
    }));
  };

  const bins: DualTrackBinDetail[] = [];
  for (let i = 0; i < binCount; i++) {
    const startTick = Math.round(minTick + (span * i) / binCount);
    const endTick = Math.round(minTick + (span * (i + 1)) / binCount);
    const midTick = Math.round((startTick + endTick) / 2);
    const secondaryOrigMidTick = Math.round(
      anchorPivot + (midTick - anchorPivot) * effectiveTimeRate - offsetMinutes,
    );
    bins.push({
      binIndex: i,
      startTick,
      endTick,
      midTick,
      primaryCount: primaryRaw[i],
      primarySamples: pickSamples(primaryBuckets[i]),
      secondaryCount: secondaryRaw[i],
      secondarySamples: pickSamples(secondaryBuckets[i]),
      secondaryOrigMidTick,
    });
  }

  let overlapU: [number, number] | null = null;
  let overlapPrimaryEvents = 0;
  let overlapSecondaryEvents = 0;

  if (primarySpan && secondaryAlignedSpan) {
    const overlapLo = Math.max(primarySpan[0], secondaryAlignedSpan[0]);
    const overlapHi = Math.min(primarySpan[1], secondaryAlignedSpan[1]);
    if (overlapLo <= overlapHi) {
      overlapU = toURange(overlapLo, overlapHi);
      for (const item of primaryEvents) {
        if (item.alignedTick >= overlapLo && item.alignedTick <= overlapHi) overlapPrimaryEvents++;
      }
      for (const item of secondaryEvents) {
        if (item.alignedTick >= overlapLo && item.alignedTick <= overlapHi) overlapSecondaryEvents++;
      }
    }
  }

  return {
    binCount,
    viewMode,
    minTick,
    maxTick,
    fullMinTick,
    fullMaxTick,
    focusMinTick,
    focusMaxTick,
    primaryBins,
    secondaryBins,
    bins,
    primaryCount,
    secondaryCount,
    outOfViewPrimaryCount,
    outOfViewSecondaryCount,
    primarySpan,
    primaryDenseSpan,
    primaryDenseU: primaryDenseSpan ? toURange(primaryDenseSpan[0], primaryDenseSpan[1]) : null,
    secondaryAlignedSpan,
    secondaryDenseAlignedSpan,
    secondaryDenseAlignedU: secondaryDenseAlignedSpan
      ? toURange(secondaryDenseAlignedSpan[0], secondaryDenseAlignedSpan[1])
      : null,
    secondaryOrigDenseSpan,
    overlapU,
    overlapPrimaryEvents,
    overlapSecondaryEvents,
    clockU: clockTick !== null ? toUOptional(clockTick) : null,
    mergeU: mergeTick !== null ? toUOptional(mergeTick) : null,
    effectiveTimeRate,
    offsetMinutes,
    anchorPivot,
  };
}

// ---------------------------------------------------------------------------------------------
// World Time-Span Summary & Cross-Era Mismatch Detection (0-Cost Deterministic)

export interface WorldTimeSpanSummary {
  origin: { y: number; m: number; d: number } | null;
  coverageStart: number;
  coverageEnd: number;
  eventCount: number;
  /** Dense main-plot event interval excluding ancient/far-future outliers (null when eventCount === 0). */
  denseStart: number | null;
  denseEnd: number | null;
  denseCenter: number | null;
}

export interface EraMismatchAssessment {
  mismatch: boolean;
  gapDays: number;
  gapYears: number;
  suggestedPrimaryTick: number;
  suggestedSecondaryTick: number;
}

/**
 * Compute a world pack's total coverage span and deterministic dense main-plot event interval (0 cost).
 * Filters out synthetic convergence events and optionally scopes to one worldKey on an already-merged pack.
 * Uses the shortest 75%-event core window expanded cleanly across adjacent same-era gaps so ancient lore
 * outliers (e.g. AD 1 backstory) never distort the main-plot era.
 */
export function summarizeWorldTimeSpan(
  loaded: LoadedPack,
  opts?: { worldKey?: string; convergence?: ConvergenceConfig | null },
): WorldTimeSpanSummary {
  const origin = parseOriginLabel(loaded.pack.calendar?.origin_label);
  const coverageStart = Number.isFinite(loaded.coverage.start) ? loaded.coverage.start : 0;
  const coverageEnd = Number.isFinite(loaded.coverage.end) ? loaded.coverage.end : coverageStart;

  const filterWorld = opts?.worldKey && opts?.convergence ? opts.worldKey : null;
  const ticks: number[] = [];
  for (const te of loaded.timeIndex) {
    if (!Number.isFinite(te.lo)) continue;
    if (isSyntheticConvergenceId(te.id)) continue;
    if (filterWorld && worldKeyOfId(te.id, opts!.convergence!) !== filterWorld) continue;
    ticks.push(te.lo);
  }
  ticks.sort((a, b) => a - b);

  if (ticks.length === 0) {
    return {
      origin,
      coverageStart,
      coverageEnd,
      eventCount: 0,
      denseStart: null,
      denseEnd: null,
      denseCenter: null,
    };
  }

  if (ticks.length <= 2) {
    const lo = ticks[0];
    const hi = ticks[ticks.length - 1];
    return {
      origin,
      coverageStart,
      coverageEnd,
      eventCount: ticks.length,
      denseStart: lo,
      denseEnd: hi,
      denseCenter: Math.round((lo + hi) / 2),
    };
  }

  // Shortest window containing >= 75% of dated events (ties prefer the later main-story cluster).
  const winSize = Math.max(2, Math.ceil(ticks.length * 0.75));
  let bestLoIdx = 0;
  let bestHiIdx = winSize - 1;
  let bestSpan = ticks[bestHiIdx] - ticks[bestLoIdx];
  for (let i = 1; i + winSize - 1 < ticks.length; i++) {
    const j = i + winSize - 1;
    const span = ticks[j] - ticks[i];
    if (span <= bestSpan) {
      bestSpan = span;
      bestLoIdx = i;
      bestHiIdx = j;
    }
  }

  // Gently absorb contiguous same-era neighboring events while stopping sharply at multi-year jumps.
  const gapLimit = Math.max(90 * DAY, Math.min(365 * DAY, Math.round(bestSpan * 0.35)));
  while (bestLoIdx > 0 && ticks[bestLoIdx] - ticks[bestLoIdx - 1] <= gapLimit) {
    bestLoIdx--;
  }
  while (bestHiIdx + 1 < ticks.length && ticks[bestHiIdx + 1] - ticks[bestHiIdx] <= gapLimit) {
    bestHiIdx++;
  }

  const denseStart = ticks[bestLoIdx];
  const denseEnd = ticks[bestHiIdx];
  return {
    origin,
    coverageStart,
    coverageEnd,
    eventCount: ticks.length,
    denseStart,
    denseEnd,
    denseCenter: Math.round((denseStart + denseEnd) / 2),
  };
}

/**
 * Detect whether aligning `secondaryPack` onto `primaryPack` with `same_origin` leaves their dense main plots
 * (or the active story clock vs secondary dense main plot) more than `thresholdDays` (default 365d) apart.
 */
export function detectCrossEraMismatch(
  primaryPack: CanonPack,
  secondaryPack: CanonPack,
  primarySpan: WorldTimeSpanSummary,
  secondarySpan: WorldTimeSpanSummary,
  opts?: { primaryClockTick?: number; thresholdDays?: number },
): EraMismatchAssessment {
  const thresholdDays = typeof opts?.thresholdDays === 'number' && Number.isFinite(opts.thresholdDays) && opts.thresholdDays > 0
    ? opts.thresholdDays
    : 365;
  const hasClock = typeof opts?.primaryClockTick === 'number' && Number.isFinite(opts.primaryClockTick);
  const suggestedPrimaryTick = hasClock
    ? Math.round(opts!.primaryClockTick!)
    : (primarySpan.denseStart ?? primarySpan.coverageStart);
  const suggestedSecondaryTick = secondarySpan.denseStart ?? secondarySpan.coverageStart;

  if (
    secondarySpan.denseStart === null
    || secondarySpan.denseEnd === null
    || secondarySpan.denseCenter === null
  ) {
    return {
      mismatch: false,
      gapDays: 0,
      gapYears: 0,
      suggestedPrimaryTick,
      suggestedSecondaryTick,
    };
  }

  const sameOriginOffset = computeCalendarOffsetMinutes(primaryPack, secondaryPack, { mode: 'same_origin' });
  const mappedSubStart = secondarySpan.denseStart + sameOriginOffset;
  const mappedSubEnd = secondarySpan.denseEnd + sameOriginOffset;
  const mappedSubCenter = secondarySpan.denseCenter + sameOriginOffset;

  let intervalDistDays: number;
  let centerGapDays: number;

  if (hasClock) {
    const refTick = Math.round(opts!.primaryClockTick!);
    intervalDistDays = refTick < mappedSubStart
      ? (mappedSubStart - refTick) / DAY
      : refTick > mappedSubEnd
        ? (refTick - mappedSubEnd) / DAY
        : 0;
    centerGapDays = Math.abs(mappedSubCenter - refTick) / DAY;
  } else if (primarySpan.denseStart !== null && primarySpan.denseEnd !== null && primarySpan.denseCenter !== null) {
    intervalDistDays = primarySpan.denseEnd < mappedSubStart
      ? (mappedSubStart - primarySpan.denseEnd) / DAY
      : mappedSubEnd < primarySpan.denseStart
        ? (primarySpan.denseStart - mappedSubEnd) / DAY
        : 0;
    centerGapDays = Math.abs(mappedSubCenter - primarySpan.denseCenter) / DAY;
  } else {
    const refTick = primarySpan.coverageStart;
    intervalDistDays = refTick < mappedSubStart
      ? (mappedSubStart - refTick) / DAY
      : refTick > mappedSubEnd
        ? (refTick - mappedSubEnd) / DAY
        : 0;
    centerGapDays = Math.abs(mappedSubCenter - refTick) / DAY;
  }

  const mismatch = intervalDistDays > thresholdDays;
  const gapDays = Math.round(centerGapDays);
  const rawYears = centerGapDays / 365.25;
  const gapYears = rawYears >= 10 ? Math.round(rawYears) : Math.round(rawYears * 10) / 10;

  return {
    mismatch,
    gapDays,
    gapYears,
    suggestedPrimaryTick,
    suggestedSecondaryTick,
  };
}

// ---------------------------------------------------------------------------------------------
// Config Sanitization

const LINK_KINDS = new Set<ConvergenceLinkKind>(['full_merge', 'bridge_portal', 'high_tier_leak']);
const TIMINGS = new Set<ConvergenceTiming>(['past', 'present', 'future']);
const ALIGN_MODES = new Set<CalendarAlignMode>(['same_origin', 'anchor_tick', 'day_offset']);

function sanitizeCalendarAlign(raw: unknown): CalendarAlignSpec {
  if (!raw || typeof raw !== 'object') return { mode: 'same_origin' };
  const o = raw as Record<string, unknown>;
  const mode: CalendarAlignMode = ALIGN_MODES.has(o.mode as CalendarAlignMode)
    ? (o.mode as CalendarAlignMode)
    : 'same_origin';
  const out: CalendarAlignSpec = { mode };
  if (typeof o.anchorPrimaryTick === 'number' && Number.isFinite(o.anchorPrimaryTick)) {
    out.anchorPrimaryTick = Math.round(o.anchorPrimaryTick);
  }
  if (typeof o.anchorSecondaryTick === 'number' && Number.isFinite(o.anchorSecondaryTick)) {
    out.anchorSecondaryTick = Math.round(o.anchorSecondaryTick);
  }
  if (typeof o.dayOffset === 'number' && Number.isFinite(o.dayOffset)) {
    out.dayOffset = o.dayOffset;
  }
  if (typeof o.offsetMinutes === 'number' && Number.isFinite(o.offsetMinutes)) {
    out.offsetMinutes = Math.round(o.offsetMinutes);
  }
  return out;
}

/** Validate and sanitize persisted ConvergenceConfig JSON; returns undefined if unusable. */
export function sanitizeConvergenceConfig(raw: unknown): ConvergenceConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.worlds) || !obj.worlds.length) return undefined;

  const usedKeys = new Set<string>();
  const worlds: ConvergenceWorld[] = [];
  let sawPrimary = false;

  for (let i = 0; i < obj.worlds.length && worlds.length < MAX_CONVERGENCE_WORLDS; i++) {
    const item = obj.worlds[i];
    if (!item || typeof item !== 'object') continue;
    const w = item as Record<string, unknown>;
    let isPrimary = Boolean(w.isPrimary);
    if (isPrimary) {
      if (sawPrimary) isPrimary = false;
      else sawPrimary = true;
    }
    const rawKey = typeof w.worldKey === 'string' ? w.worldKey.trim().toLowerCase() : '';
    let worldKey: string;
    if (isPrimary) {
      worldKey = rawKey && WORLD_KEY_RE.test(rawKey) && !RESERVED_PRIMARY_KEYS.has(rawKey) ? rawKey : 'main';
    } else {
      worldKey = rawKey && WORLD_KEY_RE.test(rawKey) && !RESERVED_SECONDARY_KEYS.has(rawKey)
        ? rawKey
        : normalizeWorldKey(rawKey || (typeof w.packId === 'string' ? w.packId : ''), worlds.length + 1);
    }
    if (usedKeys.has(worldKey)) {
      let n = worlds.length + 1;
      let candidate = normalizeWorldKey(`w${n}`, n);
      while (usedKeys.has(candidate)) {
        n++;
        candidate = normalizeWorldKey(`w${n}`, n);
      }
      worldKey = candidate;
    }
    usedKeys.add(worldKey);

    const colorHex = typeof w.colorHex === 'string' && HEX_COLOR_RE.test(w.colorHex.trim())
      ? w.colorHex.trim()
      : DEFAULT_WORLD_COLORS[worlds.length % DEFAULT_WORLD_COLORS.length];
    const label = typeof w.label === 'string' && w.label.trim() ? w.label.trim() : worldKey;
    const packId = typeof w.packId === 'string' && w.packId.trim() ? w.packId.trim() : worldKey;
    const packVersion = typeof w.packVersion === 'string' && w.packVersion.trim() ? w.packVersion.trim() : '1.0.0';
    const offsetMinutes = isPrimary
      ? 0
      : typeof w.offsetMinutes === 'number' && Number.isFinite(w.offsetMinutes)
        ? Math.round(w.offsetMinutes)
        : 0;
    const calendarAlign = isPrimary ? { mode: 'same_origin' as const, offsetMinutes: 0 } : sanitizeCalendarAlign(w.calendarAlign);

    const entry: ConvergenceWorld = {
      worldKey,
      isPrimary,
      label,
      packId,
      packVersion,
      colorHex,
      calendarAlign,
      offsetMinutes,
    };
    if (typeof w.packHash === 'string' && w.packHash.trim()) entry.packHash = w.packHash.trim();
    if (typeof w.packFile === 'string' && w.packFile.trim()) entry.packFile = w.packFile.trim();
    if (typeof w.timeRate === 'number' && Number.isFinite(w.timeRate) && w.timeRate > 0) entry.timeRate = w.timeRate;
    const cleanWorldSegs = !isPrimary ? sanitizeTimeSegments(w.segments) : [];
    if (cleanWorldSegs.length) entry.segments = cleanWorldSegs;
    if (typeof w.enteredAtTick === 'number' && Number.isFinite(w.enteredAtTick)) entry.enteredAtTick = Math.round(w.enteredAtTick);
    if (typeof w.enteredAtMessageId === 'string' && w.enteredAtMessageId.trim()) entry.enteredAtMessageId = w.enteredAtMessageId.trim();
    if (typeof w.splitAtTick === 'number' && Number.isFinite(w.splitAtTick)) entry.splitAtTick = Math.round(w.splitAtTick);
    if (typeof w.mainFrameId === 'string' && w.mainFrameId.trim()) entry.mainFrameId = w.mainFrameId.trim();
    if (typeof w.entityCount === 'number' && Number.isFinite(w.entityCount) && w.entityCount >= 0) entry.entityCount = Math.floor(w.entityCount);
    if (typeof w.eventCount === 'number' && Number.isFinite(w.eventCount) && w.eventCount >= 0) entry.eventCount = Math.floor(w.eventCount);
    worlds.push(entry);
  }

  if (!worlds.length) return undefined;
  if (!sawPrimary) {
    worlds[0].isPrimary = true;
    worlds[0].offsetMinutes = 0;
  }
  // Keep primary at index 0.
  const pIdx = worlds.findIndex((w) => w.isPrimary);
  if (pIdx > 0) {
    const [p] = worlds.splice(pIdx, 1);
    worlds.unshift(p);
  }

  const validWorldKeys = new Set(worlds.map((w) => w.worldKey));
  const primaryKey = worlds[0].worldKey;

  const links: ConvergenceLink[] = [];
  const seenLinkIds = new Set<string>();
  if (Array.isArray(obj.links)) {
    for (let i = 0; i < obj.links.length; i++) {
      const item = obj.links[i];
      if (!item || typeof item !== 'object') continue;
      const l = item as Record<string, unknown>;
      if (!LINK_KINDS.has(l.kind as ConvergenceLinkKind)) continue;
      if (typeof l.atTick !== 'number' || !Number.isFinite(l.atTick)) continue;
      const toWorldKey = typeof l.toWorldKey === 'string' ? l.toWorldKey.trim() : '';
      if (!toWorldKey || !validWorldKeys.has(toWorldKey)) continue;
      const fromCandidate = typeof l.fromWorldKey === 'string' && l.fromWorldKey.trim() ? l.fromWorldKey.trim() : primaryKey;
      const fromWorldKey = validWorldKeys.has(fromCandidate) ? fromCandidate : primaryKey;
      let id = typeof l.id === 'string' && l.id.trim() ? l.id.trim() : `link_${i + 1}`;
      if (seenLinkIds.has(id)) id = `${id}_${i + 1}`;
      seenLinkIds.add(id);
      const timing: ConvergenceTiming = TIMINGS.has(l.timing as ConvergenceTiming)
        ? (l.timing as ConvergenceTiming)
        : 'present';
      const cleaned: ConvergenceLink = {
        id,
        kind: l.kind as ConvergenceLinkKind,
        fromWorldKey,
        toWorldKey,
        timing,
        atTick: Math.round(l.atTick),
      };
      if (typeof l.omenSpanMinutes === 'number' && Number.isFinite(l.omenSpanMinutes) && l.omenSpanMinutes > 0) {
        cleaned.omenSpanMinutes = Math.round(l.omenSpanMinutes);
      }
      if (typeof l.title === 'string' && l.title.trim()) cleaned.title = l.title.trim();
      if (typeof l.description === 'string' && l.description.trim()) cleaned.description = l.description.trim();
      if (typeof l.eventId === 'string' && l.eventId.trim()) cleaned.eventId = l.eventId.trim();
      if (typeof l.omenEventId === 'string' && l.omenEventId.trim()) cleaned.omenEventId = l.omenEventId.trim();
      if (Array.isArray(l.anchors)) {
        const anchors: ConvergenceEntityAnchor[] = [];
        for (const a of l.anchors) {
          if (!a || typeof a !== 'object') continue;
          const ao = a as Record<string, unknown>;
          if (typeof ao.entityId !== 'string' || !ao.entityId.trim()) continue;
          const wk = typeof ao.worldKey === 'string' && validWorldKeys.has(ao.worldKey.trim())
            ? ao.worldKey.trim()
            : worldKeyOfId(ao.entityId.trim());
          anchors.push({
            worldKey: wk,
            entityId: ao.entityId.trim(),
            ...(typeof ao.label === 'string' && ao.label.trim() ? { label: ao.label.trim() } : {}),
          });
        }
        if (anchors.length) cleaned.anchors = anchors;
      }
      links.push(cleaned);
    }
  }

  // Enforce topology-dependent timeRate & segment invariants on persisted configs:
  // full_merge physically locks to 1x and strips all per-world segments; others clamp to [0.1, 10].
  for (const w of worlds) {
    if (w.isPrimary) {
      if (w.timeRate !== undefined) w.timeRate = 1;
      delete w.segments;
      continue;
    }
    const touching = links.filter((l) => l.toWorldKey === w.worldKey || l.fromWorldKey === w.worldKey);
    const topo: ConvergenceTopology = touching.some((l) => l.kind === 'full_merge')
      ? 'full_merge'
      : touching.some((l) => l.kind === 'bridge_portal')
        ? 'bridge_portal'
        : touching.some((l) => l.kind === 'high_tier_leak')
          ? 'high_tier_leak'
          : 'bridge_portal';
    if (w.timeRate !== undefined) {
      w.timeRate = computeEffectiveTimeRate(topo, w.timeRate);
    }
    if (topo === 'full_merge') {
      delete w.segments;
    }
  }

  let splitEvents: Record<string, Id> | undefined;
  if (obj.splitEvents && typeof obj.splitEvents === 'object' && !Array.isArray(obj.splitEvents)) {
    const entries: [string, Id][] = [];
    for (const [k, v] of Object.entries(obj.splitEvents as Record<string, unknown>)) {
      if (validWorldKeys.has(k) && typeof v === 'string' && v.trim()) {
        entries.push([k, v.trim()]);
      }
    }
    if (entries.length) splitEvents = Object.fromEntries(entries);
  }

  const mainSegments = sanitizeTimeSegments(obj.mainSegments);
  const result: ConvergenceConfig = {
    version: 1,
    worlds,
    links,
  };
  if (mainSegments.length) {
    result.mainSegments = mainSegments;
    if (typeof obj.segmentClockTick === 'number' && Number.isFinite(obj.segmentClockTick)) {
      result.segmentClockTick = Math.round(obj.segmentClockTick);
    }
  }
  if (splitEvents) result.splitEvents = splitEvents;
  if (typeof obj.wovenAtTick === 'number' && Number.isFinite(obj.wovenAtTick)) {
    result.wovenAtTick = Math.round(obj.wovenAtTick);
  }
  if (typeof obj.midGameMerged === 'boolean') {
    result.midGameMerged = obj.midGameMerged;
  }
  return result;
}

// ---------------------------------------------------------------------------------------------
// Internal Weaving Helpers

type AuthoredEvent = Omit<PackEvent, 'summary' | 'sections'> & { summary: string | EventSummary };
type AuthoredPack = Omit<CanonPack, 'events'> & { events: AuthoredEvent[] };

function cleanSlug(raw: string, fallback: string): string {
  const s = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_.-]+|[_.-]+$/g, '');
  return s || fallback;
}

function mapPackTime(t: PackTime, mapTick: (tick: number) => number): PackTime {
  const orig = toTick(t);
  const mapped = mapTick(orig);
  return mapped === orig ? { day: t.day, minute: t.minute } : fromTick(mapped);
}

function mapPackWhen(w: PackWhen, mapTick: (tick: number) => number): PackWhen {
  if (w.precision === 'unknown' || !w.earliest || !w.latest) {
    return {
      earliest: w.earliest ? mapPackTime(w.earliest, mapTick) : null,
      latest: w.latest ? mapPackTime(w.latest, mapTick) : null,
      precision: w.precision,
      label: w.label,
      basis: w.basis,
      notes: w.notes,
    };
  }
  const lo = mapTick(toTick(w.earliest));
  const hi = Math.max(lo, mapTick(toTick(w.latest)));
  const earliest = fromTick(lo);
  const latest = fromTick(hi);
  const span = hi - lo;
  let precision = w.precision;
  // Preserve pack lint precision invariants under shift and time-rate scaling.
  if (span === 0) {
    precision = 'minute';
  } else if (precision === 'minute') {
    precision = 'range';
  } else if (
    precision === 'day'
    && (earliest.day !== latest.day || earliest.minute !== 0 || latest.minute !== 1439)
  ) {
    precision = 'range';
  } else if (precision === 'part_of_day' && !(span > 0 && span < DAY)) {
    precision = 'range';
  } else if (precision === 'days' && span < DAY) {
    precision = 'range';
  } else if (precision === 'month' && span < 27 * DAY) {
    precision = 'range';
  } else if (precision === 'year' && span < 364 * DAY) {
    precision = 'range';
  }
  return {
    earliest,
    latest,
    precision,
    label: w.label,
    basis: w.basis,
    notes: w.notes,
  };
}

function remapVisibility(v: Visibility | undefined, mapEntityId: (id: Id) => Id): Visibility | undefined {
  if (!v) return undefined;
  return {
    mode: v.mode,
    knower_ids: uniq(v.knower_ids.map(mapEntityId)),
  };
}

function remapFactValueByType(
  valueType: PackPredicate['value_type'] | undefined,
  val: FactValue,
  mapEntityId: (id: Id) => Id,
): FactValue {
  if (valueType === 'entity_ref') {
    return typeof val === 'string' ? mapEntityId(val) : val;
  }
  if (valueType === 'entity_set') {
    if (Array.isArray(val)) return uniq(val.map((x) => (typeof x === 'string' ? mapEntityId(x) : x)));
    return typeof val === 'string' ? mapEntityId(val) : val;
  }
  return Array.isArray(val) ? [...val] : val;
}

function remapEventSummary(
  ev: PackEvent,
  mapEntityId: (id: Id) => Id,
): string | EventSummary {
  const rawSummary = ev.summary as unknown;
  const structured: EventSummary | null =
    ev.sections && typeof ev.sections === 'object'
      ? ev.sections
      : rawSummary && typeof rawSummary === 'object'
        ? (rawSummary as EventSummary)
        : null;
  if (!structured) {
    return typeof ev.summary === 'string' ? ev.summary : '';
  }
  const out: EventSummary = {};
  if (structured.background !== undefined) out.background = structured.background;
  if (structured.trigger !== undefined) out.trigger = structured.trigger;
  if (structured.motives !== undefined) {
    out.motives = structured.motives.map((m) => ({
      who: m.who,
      entity_ids: m.entity_ids.map(mapEntityId),
      motive: m.motive,
    }));
  }
  if (structured.course !== undefined) out.course = structured.course;
  if (structured.result !== undefined) out.result = structured.result;
  if (structured.aftermath !== undefined) out.aftermath = structured.aftermath;
  if (structured.impact !== undefined) out.impact = structured.impact;
  if (structured.note !== undefined) out.note = structured.note;
  return out;
}

function originToLocalString(origin: { y: number; m: number; d: number } | null, atMinute: number): string | null {
  if (!origin) return null;
  const yStr = origin.y < 0 ? `-${String(-origin.y).padStart(4, '0')}` : String(origin.y).padStart(4, '0');
  const candidate = `${yStr}-${pad2(origin.m)}-${pad2(origin.d)} 00:00`;
  return parseLocal(candidate, atMinute) !== null ? candidate : null;
}

function hasRealCombat(pack: CanonPack): boolean {
  return Boolean(pack.combat && pack.combat.none === undefined && (pack.combat.basis || pack.combat.nodes?.length));
}

function defaultLinkTitle(
  kind: ConvergenceLinkKind,
  fromLabel: string,
  toLabel: string,
  zh: boolean,
): string {
  if (zh) {
    if (kind === 'full_merge') return `${fromLabel}与${toLabel}全面合流`;
    if (kind === 'bridge_portal') return `通往${toLabel}的跨界通道开启`;
    return `来自${toLabel}的高阶异象渗透`;
  }
  if (kind === 'full_merge') return `Full convergence of ${fromLabel} and ${toLabel}`;
  if (kind === 'bridge_portal') return `Bridge portal opens to ${toLabel}`;
  return `High-tier leak from ${toLabel}`;
}

function defaultLinkSummary(
  kind: ConvergenceLinkKind,
  fromLabel: string,
  toLabel: string,
  description: string | undefined,
  zh: boolean,
): EventSummary {
  const extra = description?.trim() ? (zh ? ` ${description.trim()}` : ` ${description.trim()}`) : '';
  if (zh) {
    if (kind === 'full_merge') {
      return {
        trigger: `${fromLabel}与${toLabel}的时空边界到达临界点。`,
        course: `两方世界的地理、人物与法则发生全面合流，原本各自独立的历史从此共享同一条主干。${extra}`.trim(),
        result: `${fromLabel}与${toLabel}完成合流，跨界往来与因果相互交织。`,
      };
    }
    if (kind === 'bridge_portal') {
      return {
        trigger: `${fromLabel}与${toLabel}之间出现可通行的界域节点。`,
        course: `一条稳定的跨界通道在两方世界间架设成形，双方人物与情报可经此往来。${extra}`.trim(),
        result: `${fromLabel}与${toLabel}建立起跨界通道，双方世界仍保有各自本土秩序。`,
      };
    }
    return {
      trigger: `${toLabel}的高位力量波动穿透了世界屏障。`,
      course: `少量高阶异常现象、物件或信息从${toLabel}渗漏至${fromLabel}，未引发全面公开合流。${extra}`.trim(),
      result: `${fromLabel}出现来自${toLabel}的高阶渗透痕迹，局部知情者开始察觉异样。`,
    };
  }
  if (kind === 'full_merge') {
    return {
      trigger: `The boundary between ${fromLabel} and ${toLabel} reaches its convergence threshold.`,
      course: `Both worlds merge into one shared timeline, linking their places, people, and laws.${extra}`.trim(),
      result: `${fromLabel} and ${toLabel} now run along a single combined worldline.`,
    };
  }
  if (kind === 'bridge_portal') {
    return {
      trigger: `A navigable dimensional junction stabilizes between ${fromLabel} and ${toLabel}.`,
      course: `A bridge portal connects ${fromLabel} and ${toLabel}, allowing crossing while each world keeps its local realm.${extra}`.trim(),
      result: `Travel and contact between ${fromLabel} and ${toLabel} become possible through the portal.`,
    };
  }
  return {
    trigger: `High-tier ripples from ${toLabel} bleed across the barrier into ${fromLabel}.`,
    course: `Isolated high-tier anomalies, artifacts, or echoes leak from ${toLabel} into ${fromLabel} without a full merge.${extra}`.trim(),
    result: `Subtle cross-world traces from ${toLabel} take root in ${fromLabel}.`,
  };
}

// ---------------------------------------------------------------------------------------------
// Multi-World Pack Weaver

/** Deterministically weave 1–8 CanonPacks + convergence links into one schema-valid, lint-clean CanonPack (0 cost). */
export function weaveWorldPacks(
  inputs: WeaveWorldInput[],
  links: ConvergenceLink[] = [],
  opts?: WeaveWorldOptions,
): WeaveResult {
  const err = (path: string, message: string): WeaveResult => ({
    ok: false,
    errors: [{ level: 'error', path, message }],
    warnings: [],
  });

  if (!Array.isArray(inputs) || inputs.length < 1 || inputs.length > MAX_CONVERGENCE_WORLDS) {
    return err('/worlds', `Expected 1 to ${MAX_CONVERGENCE_WORLDS} worlds, received ${Array.isArray(inputs) ? inputs.length : 0}`);
  }
  for (let i = 0; i < inputs.length; i++) {
    if (!inputs[i] || !inputs[i].pack || typeof inputs[i].pack !== 'object') {
      return err(`/worlds/${i}/pack`, 'Missing pack object');
    }
  }
  const primaries = inputs.filter((w) => w.isPrimary);
  if (primaries.length !== 1) {
    return err('/worlds', `Expected exactly 1 primary world (isPrimary: true), found ${primaries.length}`);
  }

  // Order with primary world strictly at index 0.
  const orderedInputs: WeaveWorldInput[] = [
    primaries[0],
    ...inputs.filter((w) => !w.isPrimary),
  ];

  // Validate and assign unique worldKeys.
  const usedWorldKeys = new Set<string>();
  const resolvedWorlds: {
    input: WeaveWorldInput;
    worldKey: string;
    isPrimary: boolean;
    label: string;
    colorHex: string;
    calendarAlign: CalendarAlignSpec;
    offsetMinutes: number;
    timeRate: number;
    anchorPivot: number;
    linkTopology: ConvergenceTopology;
    segments: ConvergenceTimeSegment[];
    mainFrameId?: Id;
  }[] = [];

  const primaryPack = orderedInputs[0].pack;
  const zh = /^zh/i.test(primaryPack.language || 'zh-CN');

  // Strict duplicate-world guard (blocks re-merging an already-included pack hash, source pack_id, or normalized title).
  const seenHashes = new Set<string>();
  const seenSourcePackIds = new Set<string>();
  const seenNormLabels = new Map<string, string>();
  const isMergedPackId = (pid: string): boolean => pid.includes('__conv_');

  if (opts?.existingWorlds?.length) {
    for (const ew of opts.existingWorlds) {
      if (!ew) continue;
      const h = typeof ew.packHash === 'string' ? ew.packHash.trim() : '';
      if (h) seenHashes.add(h);
      const pid = typeof ew.packId === 'string' ? ew.packId.trim().toLowerCase() : '';
      if (pid && !isMergedPackId(pid)) seenSourcePackIds.add(pid);
      const nl = normalizeWorldTitle(ew.label || '');
      if (nl && !seenNormLabels.has(nl)) seenNormLabels.set(nl, ew.label || ew.worldKey);
    }
  }

  for (let i = 0; i < orderedInputs.length; i++) {
    const inp = orderedInputs[i];
    const isPrimary = i === 0;
    const rawKey = typeof inp.worldKey === 'string' ? inp.worldKey.trim() : '';
    let worldKey: string;
    if (isPrimary) {
      if (!rawKey) {
        worldKey = 'main';
      } else {
        if (!WORLD_KEY_RE.test(rawKey) || RESERVED_PRIMARY_KEYS.has(rawKey)) {
          return err(`/worlds/${i}/worldKey`, `Invalid primary worldKey "${rawKey}": must match ^[a-z0-9]{2,12}$ and not be "conv" or "cross"`);
        }
        worldKey = rawKey;
      }
    } else {
      if (rawKey) {
        if (!WORLD_KEY_RE.test(rawKey) || RESERVED_SECONDARY_KEYS.has(rawKey)) {
          return err(`/worlds/${i}/worldKey`, `Invalid secondary worldKey "${rawKey}": must match ^[a-z0-9]{2,12}$ and not be "main", "conv" or "cross"`);
        }
        worldKey = rawKey;
      } else {
        let candidate = normalizeWorldKey(inp.pack.pack_id || inp.label || '', i + 1);
        let suffix = i + 1;
        while (usedWorldKeys.has(candidate)) {
          suffix++;
          candidate = normalizeWorldKey(`w${suffix}`, suffix);
        }
        worldKey = candidate;
      }
    }
    if (usedWorldKeys.has(worldKey)) {
      return err(`/worlds/${i}/worldKey`, `Duplicate worldKey "${worldKey}"`);
    }
    usedWorldKeys.add(worldKey);

    const alignInput: CalendarAlignSpec = isPrimary
      ? { mode: 'same_origin', offsetMinutes: 0 }
      : (inp.calendarAlign ? { ...inp.calendarAlign } : { mode: 'same_origin' });
    const offsetMinutes = isPrimary ? 0 : computeCalendarOffsetMinutes(primaryPack, inp.pack, alignInput);
    const timeRate = 1;
    const colorHex = inp.colorHex && HEX_COLOR_RE.test(inp.colorHex.trim())
      ? inp.colorHex.trim()
      : DEFAULT_WORLD_COLORS[i % DEFAULT_WORLD_COLORS.length];
    const label = (inp.label || inp.pack.title || worldKey).trim();
    const normLabel = normalizeWorldTitle(label);
    const packHashTrim = typeof inp.packHash === 'string' ? inp.packHash.trim() : '';
    const sourcePackId = typeof inp.pack.pack_id === 'string' ? inp.pack.pack_id.trim().toLowerCase() : '';

    if (isPrimary) {
      if (packHashTrim) seenHashes.add(packHashTrim);
      if (sourcePackId && !isMergedPackId(sourcePackId)) seenSourcePackIds.add(sourcePackId);
      if (normLabel && !seenNormLabels.has(normLabel)) seenNormLabels.set(normLabel, label);
    } else {
      if (packHashTrim && seenHashes.has(packHashTrim)) {
        return err(
          `/worlds/${i}/packHash`,
          zh
            ? `不能重复并入相同的世界包「${label}」（该世界包已存在于本局或已选槽位中）。`
            : `Duplicate world pack "${label}": this pack is already included.`,
        );
      }
      if (sourcePackId && !isMergedPackId(sourcePackId) && seenSourcePackIds.has(sourcePackId)) {
        return err(
          `/worlds/${i}/pack`,
          zh
            ? `不能重复并入同一个母世界包「${label}」（pack_id 重复：${inp.pack.pack_id}）。`
            : `Duplicate world pack_id "${inp.pack.pack_id}" for "${label}".`,
        );
      }
      if (normLabel && seenNormLabels.has(normLabel)) {
        return err(
          `/worlds/${i}/label`,
          zh
            ? `不能重复并入同名世界「${label}」，请移除重复项或更换其他世界。`
            : `Duplicate world title "${label}": remove the duplicate or choose another world.`,
        );
      }
      if (packHashTrim) seenHashes.add(packHashTrim);
      if (sourcePackId && !isMergedPackId(sourcePackId)) seenSourcePackIds.add(sourcePackId);
      if (normLabel) seenNormLabels.set(normLabel, label);
    }

    const mainFrameId = isPrimary ? undefined : `w_${worldKey}__main_frame`;

    resolvedWorlds.push({
      input: inp,
      worldKey,
      isPrimary,
      label,
      colorHex,
      calendarAlign: { ...alignInput, offsetMinutes },
      offsetMinutes,
      timeRate,
      anchorPivot: 0,
      linkTopology: 'bridge_portal',
      segments: [],
      mainFrameId,
    });
  }

  const worldByKey = new Map(resolvedWorlds.map((w) => [w.worldKey, w]));
  const primaryWorld = resolvedWorlds[0];

  // Validate links early before weaving.
  const inputLinks = Array.isArray(links) ? links : [];
  for (let i = 0; i < inputLinks.length; i++) {
    const l = inputLinks[i];
    if (!l || typeof l !== 'object') return err(`/links/${i}`, 'Invalid convergence link entry');
    if (!LINK_KINDS.has(l.kind)) return err(`/links/${i}/kind`, `Unknown convergence link kind "${String(l.kind)}"`);
    if (typeof l.atTick !== 'number' || !Number.isFinite(l.atTick)) {
      return err(`/links/${i}/atTick`, 'Convergence link atTick must be a finite number');
    }
    const fromKey = l.fromWorldKey?.trim() || primaryWorld.worldKey;
    const toKey = l.toWorldKey?.trim() || '';
    if (!worldByKey.has(fromKey)) return err(`/links/${i}/fromWorldKey`, `Unknown fromWorldKey "${fromKey}"`);
    if (!worldByKey.has(toKey)) return err(`/links/${i}/toWorldKey`, `Unknown toWorldKey "${toKey}"`);
  }

  // Resolve effective timeRate, segments & alignment pivot per world using validated link topologies.
  // Physical redline: full_merge strictly locks secondary timeRate to 1x and disables all omega/rate segments;
  // only bridge_portal / high_tier_leak activate segmented time mapping & local speeds.
  const sanitizedMainSegments = sanitizeTimeSegments(opts?.mainSegments);
  const segClockTick =
    typeof opts?.clockTick === 'number' && Number.isFinite(opts.clockTick)
      ? Math.round(opts.clockTick)
      : toTick(primaryPack.coverage.start);

  for (const w of resolvedWorlds) {
    if (w.isPrimary) {
      w.timeRate = 1;
      w.anchorPivot = toTick(primaryPack.coverage.start);
      w.linkTopology = 'bridge_portal';
      w.segments = sanitizedMainSegments;
      continue;
    }
    const touchingLinks = inputLinks.filter((l) => {
      const fk = l.fromWorldKey?.trim() || primaryWorld.worldKey;
      const tk = l.toWorldKey.trim();
      return tk === w.worldKey || fk === w.worldKey;
    });
    const linkTopology: ConvergenceTopology = touchingLinks.some((l) => l.kind === 'full_merge')
      ? 'full_merge'
      : touchingLinks.some((l) => l.kind === 'bridge_portal')
        ? 'bridge_portal'
        : touchingLinks.some((l) => l.kind === 'high_tier_leak')
          ? 'high_tier_leak'
          : 'bridge_portal';
    w.linkTopology = linkTopology;
    w.timeRate = computeEffectiveTimeRate(linkTopology, w.input.timeRate);
    w.segments = linkTopology === 'full_merge' ? [] : sanitizeTimeSegments(w.input.segments);
    const primaryTargetLink =
      touchingLinks.find((l) => l.toWorldKey.trim() === w.worldKey) ?? touchingLinks[0];
    const mergeAtTick = primaryTargetLink ? Math.round(primaryTargetLink.atTick) : w.input.enteredAtTick;
    w.anchorPivot = resolveAlignmentPivot(
      primaryPack,
      w.input.pack,
      w.calendarAlign,
      w.offsetMinutes,
      mergeAtTick,
    );
  }

  // Determine merged combat mode: discard `none` if ANY world defines real combat.
  const combatWorlds = resolvedWorlds.filter((w) => hasRealCombat(w.input.pack));
  const mergedHasCombat = combatWorlds.length > 0;

  // Containers for merged pack.
  const mergedSources: CanonPack['sources'] = [];
  const mergedSourceIds = new Set<Id>();
  const mergedPredicates: PackPredicate[] = [];
  const mergedPredById = new Map<Id, PackPredicate>();
  const mergedEntities: PackEntity[] = [];
  const mergedEntityById = new Map<Id, PackEntity>();
  const mergedInitialFacts: CanonPack['initial_state']['facts'] = [];
  const mergedArcs: PackArc[] = [];
  const mergedEvents: AuthoredEvent[] = [];
  const mergedEventIds = new Set<Id>();
  const mergedEdges: PackEdge[] = [];
  const mergedEdgeIds = new Set<Id>();
  const mergedRelations: PackRelation[] = [];
  const mergedIdentityLinks: PackIdentityLink[] = [];
  const mergedFrames: PackFrame[] = [];
  const mergedSandboxHints: NonNullable<CanonPack['sandbox']>['hints'] = [];
  let sawSandbox = false;
  const mergedCombatNodes: CombatNode[] = [];
  const mergedCombatLinks: CombatLink[] = [];
  const idMaps: Record<string, WorldIdRemapTable> = {};
  const allCoverageStarts: number[] = [];
  const allCoverageEnds: number[] = [];

  for (const w of resolvedWorlds) {
    const pack = w.input.pack;
    const wk = w.worldKey;
    const isP = w.isPrimary;
    const offset = w.offsetMinutes;
    const hasMainSegs = sanitizedMainSegments.length > 0;
    const hasSubSegs = !isP && w.segments.length > 0;
    const anchorStage = hasMainSegs ? mainToStage(w.anchorPivot, sanitizedMainSegments, segClockTick) : w.anchorPivot;
    const anchorSubOrig = w.anchorPivot - offset;
    const anchorSubVirt = hasSubSegs ? realToVirtTick(anchorSubOrig, w.segments, w.timeRate) : anchorSubOrig;
    const mapTick = isP
      ? (hasMainSegs ? (t: number) => Math.round(mainToStage(t, sanitizedMainSegments, segClockTick)) : (t: number) => t)
      : (!hasMainSegs && !hasSubSegs)
        ? (t: number) => mapSecondaryTick(t, offset, w.anchorPivot, w.timeRate)
        : w.linkTopology === 'full_merge'
          ? (t: number) => Math.round(mainToStage(t + offset, sanitizedMainSegments, segClockTick))
          : (t: number) => Math.round(subToStage(t, w.segments, w.timeRate, anchorStage, anchorSubVirt));

    allCoverageStarts.push(mapTick(toTick(pack.coverage.start)));
    allCoverageEnds.push(mapTick(toTick(pack.coverage.end)));

    // Build remap tables for this world.
    const table: WorldIdRemapTable = {
      entities: {},
      events: {},
      predicates: {},
      sources: {},
      arcs: {},
      frames: {},
      combatNodes: {},
      abilities: {},
    };

    const mapSourceId = (id: Id): Id => {
      if (isP) return id;
      if (!table.sources[id]) table.sources[id] = prefixId(wk, id, false);
      return table.sources[id];
    };
    const mapEntityId = (id: Id): Id => {
      if (isP) return id;
      if (!table.entities[id]) table.entities[id] = prefixId(wk, id, false);
      return table.entities[id];
    };
    const mapEventId = (id: Id): Id => {
      if (isP) return id;
      if (!table.events[id]) table.events[id] = prefixId(wk, id, false);
      return table.events[id];
    };
    const mapArcId = (id: Id): Id => {
      if (isP) return id;
      if (!table.arcs[id]) table.arcs[id] = prefixId(wk, id, false);
      return table.arcs[id];
    };
    const mapFrameId = (id: Id): Id => {
      if (isP) return id;
      if (id === MAIN_FRAME) return w.mainFrameId!;
      if (!table.frames[id]) table.frames[id] = prefixId(wk, id, false);
      return table.frames[id];
    };
    const mapCombatNodeId = (id: Id): Id => {
      if (isP) return id;
      if (!table.combatNodes[id]) table.combatNodes[id] = prefixId(wk, id, false);
      return table.combatNodes[id];
    };
    const mapAbilityId = (id: Id): Id => {
      if (isP) return id;
      if (!table.abilities[id]) table.abilities[id] = prefixId(wk, id, false);
      return table.abilities[id];
    };

    // Pre-populate known sets for combat reference resolution (nodes, abilities, fighting entities).
    const secCombatNodeIds = new Set((pack.combat?.nodes || []).map((n) => n.id));
    const secAbilityIds = new Set(packAbilities(pack).map((x) => x.ability.id));
    const secFightingIds = new Set(packSetting(pack).filter((x) => x.fighting).map((x) => x.owner));
    const secEntityIdSet = new Set(pack.entities.map((e) => e.id));

    const mapCombatRef = (id: Id): Id => {
      if (isP) return id;
      if (secCombatNodeIds.has(id)) return mapCombatNodeId(id);
      if (secAbilityIds.has(id)) return mapAbilityId(id);
      if (secFightingIds.has(id)) return mapEntityId(id);
      return mapCombatNodeId(id);
    };

    // 1. Sources
    for (const s of pack.sources) {
      const nid = mapSourceId(s.id);
      if (!mergedSourceIds.has(nid)) {
        mergedSourceIds.add(nid);
        mergedSources.push({
          id: nid,
          title: s.title,
          locator: s.locator,
          kind: s.kind,
          notes: s.notes,
        });
      }
    }

    // 2. Predicates (reuse when name + value_type + allowed_values compatible; namespace secondary on conflict)
    const predTypeByOrig = new Map<Id, PackPredicate['value_type']>();
    for (const p of pack.predicates) {
      predTypeByOrig.set(p.id, p.value_type);
      const remappedAllowed = p.allowed_values
        ? p.allowed_values.map((v) => remapFactValueByType(p.value_type, v, mapEntityId))
        : undefined;
      const existing = mergedPredById.get(p.id);
      if (!existing) {
        const cloned: PackPredicate = {
          id: p.id,
          description: p.description,
          value_type: p.value_type,
          ...(remappedAllowed ? { allowed_values: remappedAllowed } : {}),
        };
        mergedPredicates.push(cloned);
        mergedPredById.set(cloned.id, cloned);
        if (!isP) table.predicates[p.id] = p.id;
      } else {
        const sameType = existing.value_type === p.value_type;
        const bothUnrestricted = !existing.allowed_values && !remappedAllowed;
        const bothRestricted = Boolean(existing.allowed_values && remappedAllowed);
        if (sameType && (bothUnrestricted || bothRestricted)) {
          if (bothRestricted) {
            const combined = [...existing.allowed_values!];
            for (const v of remappedAllowed!) {
              if (!combined.some((x) => valuesEqual(x, v))) combined.push(v);
            }
            existing.allowed_values = combined;
          }
          if (!isP) table.predicates[p.id] = existing.id;
        } else {
          // Conflict: namespace secondary predicate.
          const nid = prefixId(wk, p.id, false);
          const namespaced: PackPredicate = {
            id: nid,
            description: p.description,
            value_type: p.value_type,
            ...(remappedAllowed ? { allowed_values: remappedAllowed } : {}),
          };
          mergedPredicates.push(namespaced);
          mergedPredById.set(nid, namespaced);
          table.predicates[p.id] = nid;
        }
      }
    }

    const mapPredId = (id: Id): Id => (isP ? id : table.predicates[id] ?? id);
    const remapFact = (f: Fact): Fact => ({
      entity_id: mapEntityId(f.entity_id),
      predicate: mapPredId(f.predicate),
      value: remapFactValueByType(predTypeByOrig.get(f.predicate), f.value, mapEntityId),
    });
    const remapOutcome = (o: Outcome): Outcome => ({
      ...(o.op !== undefined ? { op: o.op } : {}),
      entity_id: mapEntityId(o.entity_id),
      predicate: mapPredId(o.predicate),
      value: remapFactValueByType(predTypeByOrig.get(o.predicate), o.value, mapEntityId),
    });
    const remapUntil = (u: Until): Until => {
      if (u === 'lasting') return 'lasting';
      if ('minutes' in u) {
        const scaled = isP || w.timeRate === 1 ? u.minutes : Math.max(1, Math.round(u.minutes / w.timeRate));
        return { minutes: scaled };
      }
      return { event: mapEventId(u.event) };
    };
    const remapEffect = (ef: Effect): Effect => {
      if (ef.op === 'set') {
        return {
          op: 'set',
          fact: remapFact(ef.fact),
          ...(ef.until !== undefined ? { until: remapUntil(ef.until) } : {}),
        };
      }
      if (ef.op === 'unset') {
        return {
          op: 'unset',
          entity_id: mapEntityId(ef.entity_id),
          predicate: mapPredId(ef.predicate),
        };
      }
      return {
        op: ef.op,
        entity_id: mapEntityId(ef.entity_id),
        predicate: mapPredId(ef.predicate),
        value: remapFactValueByType(predTypeByOrig.get(ef.predicate), ef.value, mapEntityId),
        ...(ef.until !== undefined ? { until: remapUntil(ef.until) } : {}),
      };
    };
    const remapCondition = (c: Condition): Condition => {
      if ('all' in c) return { all: c.all.map(remapCondition) };
      if ('any' in c) return { any: c.any.map(remapCondition) };
      if ('not' in c) return { not: remapCondition(c.not) };
      if ('fact' in c) return { fact: remapFact(c.fact) };
      return { occurred: mapEventId(c.occurred) };
    };

    // 3. Time frames (register secondary main frame + remap secondary sub-frames)
    if (!isP && w.mainFrameId) {
      const atTime = fromTick(mapTick(0));
      const localDate =
        originToLocalString(parseOriginLabel(pack.calendar?.origin_label), atTime.minute) ||
        originToLocalString(parseOriginLabel(primaryPack.calendar?.origin_label), atTime.minute) ||
        '2000-01-01 00:00';
      const frameDisplayName = (pack.calendar?.main_frame_name || w.label || pack.title || wk).trim();
      const origOriginLabel = pack.calendar?.origin_label?.trim() || '';
      mergedFrames.push({
        id: w.mainFrameId,
        name: frameDisplayName,
        description: origOriginLabel
          ? (zh ? `${w.label}的本土时间框架（原纪年：${origOriginLabel}）。` : `Local time frame of ${w.label} (origin: ${origOriginLabel}).`)
          : (zh ? `${w.label}的本土时间框架。` : `Local time frame of ${w.label}.`),
        clock: {
          kind: 'linked',
          at: atTime,
          local: localDate,
          rate: w.timeRate,
        },
        ...(pack.calendar?.notes ? { notes: pack.calendar.notes } : {}),
      });
    }
    for (const f of pack.frames || []) {
      const fid = isP ? f.id : mapFrameId(f.id);
      if (f.clock.kind === 'linked') {
        const baseRate = f.clock.rate ?? 1;
        const effectiveRate = isP ? f.clock.rate : baseRate * w.timeRate;
        mergedFrames.push({
          id: fid,
          name: f.name,
          description: f.description,
          clock: {
            kind: 'linked',
            at: mapPackTime(f.clock.at, mapTick),
            local: f.clock.local,
            ...(effectiveRate !== undefined ? { rate: effectiveRate } : {}),
          },
          ...(f.notes !== undefined ? { notes: f.notes } : {}),
        });
      } else {
        mergedFrames.push({
          id: fid,
          name: f.name,
          description: f.description,
          clock: { kind: 'unlinked', label: f.clock.label },
          ...(f.notes !== undefined ? { notes: f.notes } : {}),
        });
      }
    }

    // 4. Entities (via remapEntityAspects so this file never accesses raw `.aspects`)
    const aspectOps: AspectRemapOps = {
      mapEventId,
      mapEntityId,
      mapSourceId,
      mapCombatNodeId: mapCombatRef,
      mapAbilityId,
      ensureCombatStyleForPerson: mergedHasCombat,
    };
    const remappedPlaceFrame = new Map<Id, Id>();
    for (const e of pack.entities) {
      const eid = mapEntityId(e.id);
      let frameId: Id | undefined;
      if (e.frame_id !== undefined) {
        frameId = mapFrameId(e.frame_id);
      } else if (!isP && e.kind === 'place' && w.mainFrameId) {
        frameId = w.mainFrameId;
      }
      if (e.kind === 'place' && frameId) {
        remappedPlaceFrame.set(eid, frameId);
      }
      const remappedAspects = remapEntityAspects(e, aspectOps);
      const nextEntity: PackEntity = {
        id: eid,
        name: e.name,
        aliases: [...e.aliases],
        kind: e.kind,
        static_description: e.static_description,
        source_refs: uniq(e.source_refs.map(mapSourceId)),
        ...(frameId !== undefined ? { frame_id: frameId } : {}),
        ...(remappedAspects ? { aspects: remappedAspects } : {}),
      };
      mergedEntities.push(nextEntity);
      mergedEntityById.set(eid, nextEntity);
    }

    // 5. Initial state facts
    for (const item of pack.initial_state.facts) {
      mergedInitialFacts.push({
        fact: remapFact(item.fact),
        source_refs: uniq(item.source_refs.map(mapSourceId)),
        note: item.note,
      });
    }

    // 6. Arcs
    for (const a of pack.arcs) {
      mergedArcs.push({
        id: mapArcId(a.id),
        title: a.title,
        summary: a.summary,
        event_ids: uniq(a.event_ids.map(mapEventId)),
      });
    }

    // 7. Events
    for (const ev of pack.events) {
      const evId = mapEventId(ev.id);
      const locIds = uniq(ev.location_ids.map(mapEntityId));
      let frameId: Id | undefined;
      if (ev.frame_id !== undefined) {
        frameId = mapFrameId(ev.frame_id);
      } else if (!isP && w.mainFrameId) {
        const placeFrames = uniq(locIds.map((l) => remappedPlaceFrame.get(l)).filter((x): x is Id => Boolean(x)));
        frameId = placeFrames.length ? placeFrames[0] : w.mainFrameId;
      }
      const mappedWhen = mapPackWhen(ev.when, mapTick);
      const mappedLo = mappedWhen.earliest ? toTick(mappedWhen.earliest) : null;
      const mappedHi = mappedWhen.latest ? toTick(mappedWhen.latest) : null;
      const nextEv: AuthoredEvent = {
        id: evId,
        title: ev.title,
        summary: remapEventSummary(ev, mapEntityId),
        classification: ev.classification,
        required_description: ev.required_description,
        when: mappedWhen,
        entity_ids: uniq(ev.entity_ids.map(mapEntityId)),
        location_ids: locIds,
        arc_id: ev.arc_id ? mapArcId(ev.arc_id) : null,
        canonical_preconditions: remapCondition(ev.canonical_preconditions),
        outcomes: ev.outcomes.map(remapOutcome),
        canonical_effects: ev.canonical_effects.map(remapEffect),
        visibility: remapVisibility(ev.visibility, mapEntityId)!,
        participation: { offer: ev.participation.offer, hook: ev.participation.hook },
        source_refs: uniq(ev.source_refs.map(mapSourceId)),
        author_note: ev.author_note,
        ...(ev.cast !== undefined
          ? {
              cast: ev.cast.map((c) => {
                let cTick = mapTick(toTick(c.at));
                if (mappedLo !== null && cTick < mappedLo) cTick = mappedLo;
                if (mappedHi !== null && cTick > mappedHi) cTick = mappedHi;
                return {
                  entity_id: mapEntityId(c.entity_id),
                  at: fromTick(cTick),
                  role: c.role,
                };
              }),
            }
          : {}),
        ...(frameId !== undefined ? { frame_id: frameId } : {}),
        ...(ev.review !== undefined ? { review: ev.review } : {}),
      };
      mergedEvents.push(nextEv);
      mergedEventIds.add(evId);
    }

    // 8. Edges
    for (const ed of pack.edges) {
      const edId = isP ? ed.id : prefixId(wk, ed.id, false);
      mergedEdges.push({
        id: edId,
        from: mapEventId(ed.from),
        to: mapEventId(ed.to),
        relation: ed.relation,
        basis: ed.basis,
        source_refs: uniq(ed.source_refs.map(mapSourceId)),
        note: ed.note,
      });
      mergedEdgeIds.add(edId);
    }

    // 9. Relations
    for (const r of pack.relations || []) {
      mergedRelations.push({
        people: [mapEntityId(r.people[0]), mapEntityId(r.people[1])],
        stages: r.stages.map((st) => ({
          from_event: st.from_event ? mapEventId(st.from_event) : null,
          ...(st.why !== undefined ? { why: st.why } : {}),
          bond: st.bond,
          views: st.views.map((v) => ({
            who: mapEntityId(v.who),
            ...(v.address !== undefined ? { address: deepClone(v.address) } : {}),
            sees: v.sees,
          })),
          ...(st.together !== undefined ? { together: st.together } : {}),
        })),
        source_refs: uniq(r.source_refs.map(mapSourceId)),
      });
    }

    // 10. Identity links
    for (const il of pack.identity_links || []) {
      mergedIdentityLinks.push({
        people: [mapEntityId(il.people[0]), mapEntityId(il.people[1])],
        mode: il.mode,
        secrecy: il.secrecy,
        knower_ids: uniq(il.knower_ids.map(mapEntityId)),
        ...(il.note !== undefined ? { note: il.note } : {}),
        ...(il.source_refs !== undefined ? { source_refs: uniq(il.source_refs.map(mapSourceId)) } : {}),
      });
    }

    // 11. Sandbox hints
    if (pack.sandbox) {
      sawSandbox = true;
      for (const h of pack.sandbox.hints) {
        if (mergedSandboxHints.length >= MAX_SANDBOX_HINTS) break;
        mergedSandboxHints.push({
          kind: h.kind,
          title: h.title,
          text: h.text,
          condition: h.condition,
          keys: [...h.keys],
          knowers: h.knowers.map((k) => (!isP && secEntityIdSet.has(k) ? mapEntityId(k).slice(0, 120) : k)),
          source_refs: uniq(h.source_refs.map(mapSourceId)),
        });
      }
    }

    // 12. Combat (only worlds that have real combat contribute nodes & links)
    if (hasRealCombat(pack)) {
      for (const n of pack.combat.nodes || []) {
        const vis = remapVisibility(n.visibility, mapEntityId);
        const mappedNode: CombatNode = {
          id: mapCombatNodeId(n.id),
          kind: n.kind,
          name: n.name,
          gist: n.gist,
          text: n.text,
          ...(n.parts !== undefined
            ? {
                parts: n.parts.map((p) => {
                  const pVis = remapVisibility(p.visibility, mapEntityId);
                  return {
                    part: p.part,
                    text: p.text,
                    ...(pVis ? { visibility: pVis } : {}),
                  };
                }),
              }
            : {}),
          ...(n.who !== undefined ? { who: uniq(n.who.map(mapEntityId)) } : {}),
          ...(n.event_id !== undefined ? { event_id: mapEventId(n.event_id) } : {}),
          ...(n.hours !== undefined ? { hours: { from: n.hours.from, to: n.hours.to } } : {}),
          ...(n.frequency !== undefined ? { frequency: n.frequency } : {}),
          ...(vis ? { visibility: vis } : {}),
          source_refs: uniq(n.source_refs.map(mapSourceId)),
          ...(n.generated !== undefined ? { generated: n.generated } : {}),
        };
        mergedCombatNodes.push(mappedNode);
      }
      for (const cl of pack.combat.links || []) {
        const mappedLink: CombatLink = {
          from: mapCombatRef(cl.from),
          to: mapCombatRef(cl.to),
          label: cl.label,
        };
        mergedCombatLinks.push(mappedLink);
      }
    }

    if (!isP) {
      idMaps[wk] = table;
    }
  }

  // Step 5: Synthesize 0-cost convergence topology events & edges from links[] and splitAtTick.
  const splitWorlds = resolvedWorlds.filter(
    (w) => typeof w.input.splitAtTick === 'number' && Number.isFinite(w.input.splitAtTick),
  );
  const needSynthTopology = inputLinks.length > 0 || splitWorlds.length > 0;
  const ensureSynthSource = () => {
    if (!mergedSourceIds.has(SYNTH_SOURCE_ID)) {
      mergedSourceIds.add(SYNTH_SOURCE_ID);
      mergedSources.push({
        id: SYNTH_SOURCE_ID,
        title: zh ? '多世界合成拓扑' : 'Multi-world convergence topology',
        locator: 'world-convergence',
        kind: 'editorial',
        notes: zh ? '由多世界合成编织器确定性生成的跨界节点来源。' : 'Deterministically generated cross-world topology source.',
      });
    }
  };
  const ensureSynthNexus = () => {
    ensureSynthSource();
    if (!mergedEntityById.has(SYNTH_NEXUS_ID)) {
      const nexus: PackEntity = {
        id: SYNTH_NEXUS_ID,
        name: zh ? '跨界汇流枢纽' : 'Convergence Nexus',
        aliases: [],
        kind: 'world',
        static_description: zh
          ? '多世界交汇、跨界通道与高阶渗透的拓扑锚点。'
          : 'Topological anchor for multi-world junctions, portals, and leaks.',
        source_refs: [SYNTH_SOURCE_ID],
      };
      mergedEntities.push(nexus);
      mergedEntityById.set(SYNTH_NEXUS_ID, nexus);
    }
  };
  const ensureSynthPredicate = () => {
    if (!mergedPredById.has(SYNTH_CONVERGED_PRED)) {
      const pred: PackPredicate = {
        id: SYNTH_CONVERGED_PRED,
        description: zh ? '跨界交汇节点是否已触发。' : 'Whether a cross-world convergence junction has activated.',
        value_type: 'boolean',
      };
      mergedPredicates.push(pred);
      mergedPredById.set(SYNTH_CONVERGED_PRED, pred);
    }
  };

  if (needSynthTopology) {
    ensureSynthNexus();
  }

  const usedTitles = new Set(mergedEvents.map((e) => e.title.trim().toLowerCase()));
  const uniqueTitle = (base: string): string => {
    let candidate = base.trim() || (zh ? '跨界交汇' : 'Convergence');
    let n = 2;
    while (usedTitles.has(candidate.toLowerCase())) {
      candidate = `${base.trim()} #${n++}`;
    }
    usedTitles.add(candidate.toLowerCase());
    return candidate;
  };
  const uniqueEventId = (base: Id): Id => {
    let candidate = base;
    let n = 2;
    while (mergedEventIds.has(candidate)) {
      candidate = `${base}_${n++}`;
    }
    mergedEventIds.add(candidate);
    return candidate;
  };
  const uniqueEdgeId = (base: Id): Id => {
    let candidate = base;
    let n = 2;
    while (mergedEdgeIds.has(candidate)) {
      candidate = `${base}_${n++}`;
    }
    mergedEdgeIds.add(candidate);
    return candidate;
  };

  const resolveAnchorEntity = (a: ConvergenceEntityAnchor): Id | null => {
    if (mergedEntityById.has(a.entityId)) return a.entityId;
    const w = worldByKey.get(a.worldKey);
    if (w && !w.isPrimary) {
      const prefixed = prefixId(w.worldKey, a.entityId, false);
      if (mergedEntityById.has(prefixed)) return prefixed;
    }
    return null;
  };

  const configLinks: ConvergenceLink[] = [];
  const usedCleanLinkIds = new Set<string>();

  for (let i = 0; i < inputLinks.length; i++) {
    const l = inputLinks[i];
    const fromKey = l.fromWorldKey?.trim() || primaryWorld.worldKey;
    const toKey = l.toWorldKey.trim();
    const fromWorld = worldByKey.get(fromKey)!;
    const toWorld = worldByKey.get(toKey)!;
    const timing: ConvergenceTiming = TIMINGS.has(l.timing) ? l.timing : 'present';
    const atTick = Math.round(l.atTick);

    let cleanId = cleanSlug(l.id, `l${i + 1}`);
    if (usedCleanLinkIds.has(cleanId)) {
      cleanId = `${cleanId}_${i + 1}`;
    }
    usedCleanLinkIds.add(cleanId);

    const resolvedAnchors: ConvergenceEntityAnchor[] = [];
    const anchorEntityIds: Id[] = [];
    const anchorPlaceIds: Id[] = [];
    for (const a of l.anchors || []) {
      const rid = resolveAnchorEntity(a);
      if (!rid) continue;
      resolvedAnchors.push({ worldKey: a.worldKey, entityId: rid, ...(a.label ? { label: a.label } : {}) });
      anchorEntityIds.push(rid);
      if (mergedEntityById.get(rid)?.kind === 'place') anchorPlaceIds.push(rid);
    }

    const baseTitle = l.title?.trim() || defaultLinkTitle(l.kind, fromWorld.label, toWorld.label, zh);
    const linkTitle = uniqueTitle(baseTitle);
    const linkEventId = uniqueEventId(`${CONVERGENCE_SYNTH_PREFIX}link_${cleanId}`);
    const cls: 'HARD' | 'SOFT' =
      l.kind === 'full_merge'
        ? 'HARD'
        : l.kind === 'bridge_portal'
          ? (timing === 'past' || timing === 'present' ? 'HARD' : 'SOFT')
          : 'SOFT';

    let omenEventId: Id | undefined;
    const omenSpan = typeof l.omenSpanMinutes === 'number' && Number.isFinite(l.omenSpanMinutes) && l.omenSpanMinutes > 0
      ? Math.max(1, Math.round(l.omenSpanMinutes))
      : 0;

    if (omenSpan > 0) {
      omenEventId = uniqueEventId(`${CONVERGENCE_SYNTH_PREFIX}omen_${cleanId}`);
      const omenLo = atTick - omenSpan;
      const omenHi = atTick;
      const omenTitle = uniqueTitle(zh ? `${baseTitle}（前兆）` : `${baseTitle} (Omen)`);
      const omenEntities = uniq([SYNTH_NEXUS_ID, ...anchorEntityIds]);
      const omenLocations = uniq(anchorPlaceIds);
      const omenSummary: EventSummary = zh
        ? {
            trigger: `${fromWorld.label}与${toWorld.label}之间的界域屏障开始出现异动。`,
            course: `在正式交汇之前，两方世界交界处持续出现异常波动与前兆景象，敏感者已隐约察觉。`,
            result: `异象逐步凝聚，指向即将到来的「${linkTitle}」。`,
          }
        : {
            trigger: `Dimensional stress builds between ${fromWorld.label} and ${toWorld.label}.`,
            course: `Anomalies and early omens ripple across the boundary prior to "${linkTitle}".`,
            result: `The signs converge toward the imminent junction.`,
          };

      mergedEvents.push({
        id: omenEventId,
        title: omenTitle,
        summary: omenSummary,
        classification: 'SOFT',
        required_description: null,
        when: {
          earliest: fromTick(omenLo),
          latest: fromTick(omenHi),
          precision: 'range',
          label: zh ? `${baseTitle}前兆期` : `Omen window before ${baseTitle}`,
          basis: 'editorial',
          notes: zh ? '由多世界合成编织器生成的征兆窗口。' : 'Omen window generated by world-convergence weaver.',
        },
        entity_ids: omenEntities,
        location_ids: omenLocations,
        arc_id: null,
        canonical_preconditions: { all: [] },
        outcomes: [],
        canonical_effects: [],
        visibility: { mode: 'public', knower_ids: [] },
        participation: {
          offer: 'when_relevant',
          hook: zh ? `留意${fromWorld.label}与${toWorld.label}之间的异象前兆。` : `Notice the early omens between ${fromWorld.label} and ${toWorld.label}.`,
        },
        source_refs: [SYNTH_SOURCE_ID],
        author_note: `convergence:omen:${l.kind}:${fromKey}->${toKey}`,
        ...(mergedFrames.length > 0 && omenLocations.length > 0 ? { frame_id: MAIN_FRAME } : {}),
      });

      const edgeId = uniqueEdgeId(`${CONVERGENCE_SYNTH_PREFIX}edge_omen_${cleanId}`);
      mergedEdges.push({
        id: edgeId,
        from: omenEventId,
        to: linkEventId,
        relation: 'precedes',
        basis: 'editorial',
        source_refs: [SYNTH_SOURCE_ID],
        note: zh ? `前兆窗口预示并导引「${linkTitle}」。` : `Omen window precedes and foreshadows "${linkTitle}".`,
      });
    }

    const linkEntities = uniq([SYNTH_NEXUS_ID, ...anchorEntityIds]);
    const linkLocations = uniq(anchorPlaceIds);
    const linkOutcomes: Outcome[] = [];
    const linkEffects: Effect[] = [];
    let requiredDesc: string | null = null;
    if (cls === 'HARD') {
      ensureSynthPredicate();
      linkOutcomes.push({ entity_id: SYNTH_NEXUS_ID, predicate: SYNTH_CONVERGED_PRED, value: true });
      linkEffects.push({
        op: 'set',
        fact: { entity_id: SYNTH_NEXUS_ID, predicate: SYNTH_CONVERGED_PRED, value: true },
        until: 'lasting',
      });
      requiredDesc = zh
        ? `${linkTitle}（${fromWorld.label} × ${toWorld.label}）在此刻成为既定跨界事实。`
        : `${linkTitle} (${fromWorld.label} x ${toWorld.label}) activates as a fixed cross-world junction.`;
    }

    mergedEvents.push({
      id: linkEventId,
      title: linkTitle,
      summary: defaultLinkSummary(l.kind, fromWorld.label, toWorld.label, l.description, zh),
      classification: cls,
      required_description: requiredDesc,
      when: {
        earliest: fromTick(atTick),
        latest: fromTick(atTick),
        precision: 'minute',
        label: linkTitle,
        basis: 'editorial',
        notes: zh ? '由多世界合成编织器生成的跨界节点。' : 'Cross-world junction generated by world-convergence weaver.',
      },
      entity_ids: linkEntities,
      location_ids: linkLocations,
      arc_id: null,
      canonical_preconditions: { all: [] },
      outcomes: linkOutcomes,
      canonical_effects: linkEffects,
      visibility: { mode: 'public', knower_ids: [] },
      participation: {
        offer: 'when_relevant',
        hook: zh ? `亲历或应对「${linkTitle}」。` : `Witness or respond to "${linkTitle}".`,
      },
      source_refs: [SYNTH_SOURCE_ID],
      author_note: `convergence:link:${l.kind}:${timing}:${fromKey}->${toKey}`,
      ...(mergedFrames.length > 0 && linkLocations.length > 0 ? { frame_id: MAIN_FRAME } : {}),
    });

    configLinks.push({
      id: l.id?.trim() || cleanId,
      kind: l.kind,
      fromWorldKey: fromKey,
      toWorldKey: toKey,
      timing,
      atTick,
      ...(omenSpan > 0 ? { omenSpanMinutes: omenSpan } : {}),
      title: linkTitle,
      ...(l.description?.trim() ? { description: l.description.trim() } : {}),
      ...(resolvedAnchors.length ? { anchors: resolvedAnchors } : {}),
      eventId: linkEventId,
      ...(omenEventId ? { omenEventId } : {}),
    });
  }

  // Optional split nodes for worlds with splitAtTick.
  const splitEvents: Record<string, Id> = {};
  for (const w of splitWorlds) {
    const atTick = Math.round(w.input.splitAtTick!);
    const splitId = uniqueEventId(`${CONVERGENCE_SYNTH_PREFIX}split_${w.worldKey}`);
    const splitTitle = uniqueTitle(zh ? `${w.label}世界分叉分离` : `${w.label} world split`);
    mergedEvents.push({
      id: splitId,
      title: splitTitle,
      summary: zh
        ? {
            trigger: `${w.label}与主干之间的跨界连接开始松动收缩。`,
            course: `${w.label}的时空轨迹在此刻与共享主干分叉，各自恢复相对独立演进。`,
            result: `${w.label}形成独立分叉点，既有跨界影响仍保留在双方历史中。`,
          }
        : {
            trigger: `The cross-world bond holding ${w.label} to the shared trunk weakens.`,
            course: `${w.label} diverges from the combined timeline at this junction.`,
            result: `${w.label} branches onto its own path while prior cross-world consequences remain.`,
          },
      classification: 'SOFT',
      required_description: null,
      when: {
        earliest: fromTick(atTick),
        latest: fromTick(atTick),
        precision: 'minute',
        label: splitTitle,
        basis: 'editorial',
        notes: zh ? '由多世界合成编织器生成的世界分叉点。' : 'World split point generated by world-convergence weaver.',
      },
      entity_ids: [SYNTH_NEXUS_ID],
      location_ids: [],
      arc_id: null,
      canonical_preconditions: { all: [] },
      outcomes: [],
      canonical_effects: [],
      visibility: { mode: 'public', knower_ids: [] },
      participation: {
        offer: 'when_relevant',
        hook: zh ? `在${w.label}分叉分离前做出抉择。` : `Act before ${w.label} splits away.`,
      },
      source_refs: [SYNTH_SOURCE_ID],
      author_note: `convergence:split:${w.worldKey}`,
    });
    splitEvents[w.worldKey] = splitId;
  }

  // Step 6: Unified coverage and initial_state.at.
  let minEventLo = Infinity;
  let maxEventHi = -Infinity;
  for (const ev of mergedEvents) {
    if (ev.when.earliest && ev.when.latest) {
      const lo = toTick(ev.when.earliest);
      const hi = toTick(ev.when.latest);
      if (lo < minEventLo) minEventLo = lo;
      if (hi > maxEventHi) maxEventHi = hi;
    }
  }
  const covStartTick = Math.min(
    ...allCoverageStarts,
    ...(Number.isFinite(minEventLo) ? [minEventLo - 1] : []),
  );
  const covEndTick = Math.max(
    ...allCoverageEnds,
    ...(Number.isFinite(maxEventHi) ? [maxEventHi] : []),
    covStartTick,
  );
  const unifiedStart = fromTick(covStartTick);
  const unifiedEnd = fromTick(covEndTick);

  // Assemble merged combat section.
  let mergedCombat: PackCombat;
  if (!mergedHasCombat) {
    const reasons = uniq(resolvedWorlds.map((w) => w.input.pack.combat?.none?.trim()).filter((x): x is string => Boolean(x)));
    mergedCombat = {
      none: reasons.join(' / ') || (zh ? '本世界合集无需要裁定的战斗。' : 'No combat requiring adjudication in this woven pack.'),
    };
  } else {
    const basisList = uniq(
      combatWorlds.map((w) => {
        const b = w.input.pack.combat.basis?.trim() || '';
        return combatWorlds.length > 1 && b ? `[${w.label}] ${b}` : b;
      }).filter(Boolean),
    );
    mergedCombat = {
      basis: basisList.join(zh ? '；' : '; ') || (zh ? '按各参与世界既有规则共同裁定。' : 'Judged under the combined combat rules of participating worlds.'),
      nodes: mergedCombatNodes,
      ...(mergedCombatLinks.length ? { links: mergedCombatLinks } : {}),
    };
  }

  // Build pack metadata.
  const secondaryWorlds = resolvedWorlds.slice(1);
  const basePackId = primaryPack.pack_id.replace(/__conv_[a-z0-9_]+$/, '');
  const mergedPackId = secondaryWorlds.length
    ? cleanSlug(`${basePackId}__conv_${secondaryWorlds.map((w) => w.worldKey).join('_')}`, primaryPack.pack_id)
    : primaryPack.pack_id;
  const safePackId = PACK_ID_RE.test(mergedPackId) ? mergedPackId : `w_${mergedPackId}`;
  const mergedTitle = secondaryWorlds.length
    ? `${primaryWorld.label} × ${secondaryWorlds.map((w) => w.label).join(' × ')}`
    : primaryPack.title;
  const mergedDescription = secondaryWorlds.length
    ? (zh
        ? `${primaryPack.description}（多世界合成：${resolvedWorlds.map((w) => w.label).join(' + ')}）`
        : `${primaryPack.description} (Multi-world convergence: ${resolvedWorlds.map((w) => w.label).join(' + ')})`)
    : primaryPack.description;

  const calendar: CanonPack['calendar'] = {
    system: 'relative_day',
    origin_label: primaryPack.calendar.origin_label,
    day_length_minutes: 1440,
    time_zone_label: primaryPack.calendar.time_zone_label,
    notes: primaryPack.calendar.notes,
    ...(primaryPack.calendar.main_frame_name
      ? { main_frame_name: primaryPack.calendar.main_frame_name }
      : mergedFrames.length > 0 && primaryWorld.label
        ? { main_frame_name: primaryWorld.label }
        : {}),
  };

  const authoredPack: AuthoredPack = {
    ...(primaryPack.$schema ? { $schema: primaryPack.$schema } : {}),
    schema_version: '2.0.0',
    pack_id: safePackId,
    pack_version: primaryPack.pack_version || '1.0.0',
    title: mergedTitle,
    language: primaryPack.language || 'zh-CN',
    description: mergedDescription,
    calendar,
    ...(mergedFrames.length ? { frames: mergedFrames } : {}),
    coverage: {
      start: unifiedStart,
      end: unifiedEnd,
      notes: primaryPack.coverage.notes || '',
    },
    sources: mergedSources,
    predicates: mergedPredicates,
    entities: mergedEntities,
    initial_state: {
      at: { ...unifiedStart },
      facts: mergedInitialFacts,
    },
    arcs: mergedArcs,
    events: mergedEvents,
    edges: mergedEdges,
    ...(mergedRelations.length ? { relations: mergedRelations } : {}),
    ...(mergedIdentityLinks.length ? { identity_links: mergedIdentityLinks } : {}),
    ...(sawSandbox ? { sandbox: { hints: mergedSandboxHints } } : {}),
    combat: mergedCombat,
  };

  const config: ConvergenceConfig = {
    version: 1,
    worlds: resolvedWorlds.map((w) => ({
      worldKey: w.worldKey,
      isPrimary: w.isPrimary,
      label: w.label,
      packId: w.input.pack.pack_id,
      packVersion: w.input.pack.pack_version,
      ...(w.input.packHash ? { packHash: w.input.packHash } : {}),
      ...(w.input.packFile ? { packFile: w.input.packFile } : {}),
      colorHex: w.colorHex,
      calendarAlign: w.calendarAlign,
      offsetMinutes: w.offsetMinutes,
      timeRate: w.timeRate,
      ...(!w.isPrimary && w.linkTopology !== 'full_merge' && w.segments.length
        ? { segments: w.segments.map((seg) => ({ ...seg })) }
        : {}),
      ...(typeof w.input.enteredAtTick === 'number' && Number.isFinite(w.input.enteredAtTick)
        ? { enteredAtTick: Math.round(w.input.enteredAtTick) }
        : {}),
      ...(typeof w.input.enteredAtMessageId === 'string' && w.input.enteredAtMessageId.trim()
        ? { enteredAtMessageId: w.input.enteredAtMessageId.trim() }
        : {}),
      ...(typeof w.input.splitAtTick === 'number' && Number.isFinite(w.input.splitAtTick)
        ? { splitAtTick: Math.round(w.input.splitAtTick) }
        : {}),
      ...(w.mainFrameId ? { mainFrameId: w.mainFrameId } : {}),
      entityCount: w.input.pack.entities.length,
      eventCount: w.input.pack.events.length,
    })),
    links: configLinks,
    ...(sanitizedMainSegments.length
      ? {
          mainSegments: sanitizedMainSegments.map((seg) => ({ ...seg })),
          segmentClockTick: segClockTick,
        }
      : {}),
    ...(Object.keys(splitEvents).length ? { splitEvents } : {}),
  };

  // Step 7: Force schema + semantic lint validation via validatePackText.
  const packText = JSON.stringify(authoredPack);
  const validation = validatePackText(packText);
  if (!validation.ok || !validation.loaded) {
    return {
      ok: false,
      packText,
      config,
      errors: validation.errors,
      warnings: validation.warnings,
      idMaps,
    };
  }

  return {
    ok: true,
    pack: validation.loaded.pack,
    packText,
    loaded: validation.loaded,
    config,
    errors: [],
    warnings: validation.warnings,
    idMaps,
  };
}

// ---------------------------------------------------------------------------------------------
// Mid-Game Pre-Merge History Settling (0-Cost Deterministic)

/**
 * Plan deterministic 0-cost canon records for a secondary world's events that fell strictly between
 * campaign `startTick` and mid-game `mergeTick` (`!isDue(t, startTick) && isDue(t, mergeTick)`),
 * preventing an offscreen adjudication storm on the turn immediately following a mid-game merge.
 */
export function planMidGamePreMergeRecords(
  mergedLoaded: LoadedPack,
  worldKey: string,
  startTick: number,
  mergeTick: number,
): Omit<LedgerRecord, 'sequence' | 'branchId' | 'commitId'>[] {
  if (!worldKey || RESERVED_SECONDARY_KEYS.has(worldKey)) return [];
  if (!Number.isFinite(startTick) || !Number.isFinite(mergeTick) || mergeTick <= startTick) return [];

  const boot = buildBootstrap(mergedLoaded, startTick);
  const scratch = reduce(
    mergedLoaded,
    boot.records.map((r, i) => ({
      ...r,
      sequence: i + 1,
      branchId: 'premerge',
      commitId: 'premerge',
    })),
  );
  let seq = boot.records.length;
  const out: Omit<LedgerRecord, 'sequence' | 'branchId' | 'commitId'>[] = [];

  for (const t of mergedLoaded.timeIndex) {
    const parsed = parseWorldPrefix(t.id);
    if (!parsed || parsed.synthetic || parsed.worldKey !== worldKey) continue;
    if (isDue(t, startTick) || !isDue(t, mergeTick)) continue;
    if (scratch.dispositions.has(t.id)) continue;

    const ev = mergedLoaded.events.get(t.id);
    if (!ev) continue;

    const when: StoryTime = {
      lo: t.lo,
      hi: t.hi,
      precision: t.lo === t.hi ? 'minute' : 'range',
    };
    const prop = adjudicateDefault(mergedLoaded, scratch, { event: ev, lo: t.lo, hi: t.hi }, when, 'bootstrap', 'strict');
    let rec = prop.record;
    const detRecId = `rec_conv_${worldKey}_${ev.id}`;
    const detOccId = `occ_conv_${worldKey}_${ev.id}`;

    if (!rec && ev.classification === 'HARD') {
      const deltas = effectsToDeltas(ev.canonical_effects);
      rec = {
        recordId: detRecId,
        kind: 'canon_occurrence',
        storyTime: when,
        sourceRefs: [],
        factsSetOrUnset: deltas,
        eventOccurrenceIds: [detOccId],
        occurrences: [
          {
            occurrenceId: detOccId,
            title: ev.title,
            account: ev.summary,
            actors: ev.entity_ids,
            affected: ev.entity_ids,
            locations: ev.location_ids,
            time: when,
            outcome: deltas,
            causes: [],
            refPhrases: [ev.title],
            packEventId: ev.id,
            origin: 'bootstrap',
            visibility: ev.visibility,
          },
        ],
        visibility: ev.visibility,
        summary: `${ev.title}: HARD baseline occurrence prior to merge`,
        evidenceKind: 'bootstrap',
        packEventId: ev.id,
        disposition: 'occurred',
        dispositionReason: 'HARD secondary-world event due prior to mid-game merge (deterministic pre-merge)',
      };
    }

    if (!rec) continue;

    // Assign deterministic record & occurrence IDs so repeated plans are 100% identical.
    rec.recordId = detRecId;
    if (rec.occurrences?.length) {
      rec.occurrences = rec.occurrences.map((o, idx) => ({
        ...o,
        occurrenceId: idx === 0 ? detOccId : `${detOccId}_${idx}`,
      }));
      rec.eventOccurrenceIds = rec.occurrences.map((o) => o.occurrenceId);
    }
    rec.evidenceKind = 'bootstrap';
    rec.summary = '[pre-merge] ' + rec.summary;

    out.push(rec);
    applyRecord(scratch, {
      ...rec,
      sequence: ++seq,
      branchId: 'premerge',
      commitId: 'premerge',
    });
  }

  return out;
}
