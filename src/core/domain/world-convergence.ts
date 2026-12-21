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
export type ConvergenceTiming = 'past' | 'present' | 'future';
export type CalendarAlignMode = 'same_origin' | 'anchor_tick' | 'day_offset';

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
  enteredAtTick?: number;
  enteredAtMessageId?: string;
  splitAtTick?: number;
}

export interface WeaveWorldOptions {
  /** Existing worlds already active in the campaign during incremental mid-game merges (used for strict duplicate rejection). */
  existingWorlds?: readonly ConvergenceWorld[];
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

  const result: ConvergenceConfig = {
    version: 1,
    worlds,
    links,
  };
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

function shiftPackTime(t: PackTime, offsetMinutes: number): PackTime {
  if (!offsetMinutes) return { day: t.day, minute: t.minute };
  return fromTick(toTick(t) + offsetMinutes);
}

function shiftPackWhen(w: PackWhen, offsetMinutes: number): PackWhen {
  if (w.precision === 'unknown' || !w.earliest || !w.latest) {
    return {
      earliest: w.earliest ? shiftPackTime(w.earliest, offsetMinutes) : null,
      latest: w.latest ? shiftPackTime(w.latest, offsetMinutes) : null,
      precision: w.precision,
      label: w.label,
      basis: w.basis,
      notes: w.notes,
    };
  }
  const earliest = shiftPackTime(w.earliest, offsetMinutes);
  const latest = shiftPackTime(w.latest, offsetMinutes);
  let precision = w.precision;
  // Lint requires 'day' precision to stay on one calendar day [0, 1439]; sub-day shift downgrades cleanly to 'range'.
  if (precision === 'day' && (earliest.day !== latest.day || earliest.minute !== 0 || latest.minute !== 1439)) {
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
    const timeRate = typeof inp.timeRate === 'number' && Number.isFinite(inp.timeRate) && inp.timeRate > 0
      ? inp.timeRate
      : 1;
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

    allCoverageStarts.push(toTick(pack.coverage.start) + offset);
    allCoverageEnds.push(toTick(pack.coverage.end) + offset);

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
      if ('minutes' in u) return { minutes: u.minutes };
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
      const atTime = fromTick(offset);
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
            at: shiftPackTime(f.clock.at, offset),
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
      const nextEv: AuthoredEvent = {
        id: evId,
        title: ev.title,
        summary: remapEventSummary(ev, mapEntityId),
        classification: ev.classification,
        required_description: ev.required_description,
        when: shiftPackWhen(ev.when, offset),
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
              cast: ev.cast.map((c) => ({
                entity_id: mapEntityId(c.entity_id),
                at: shiftPackTime(c.at, offset),
                role: c.role,
              })),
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
      ...(w.timeRate !== 1 ? { timeRate: w.timeRate } : {}),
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
