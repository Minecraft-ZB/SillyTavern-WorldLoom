// Pure deterministic 0-cost 4–8 world hot/warm/cold tier scheduler (WorldLoom M27).
// Zero external packages, zero DOM, zero Math.random(), zero direct entity-aspect property reads.
import { MAIN_FRAME } from '../domain/frames';
import type { LoadedPack } from '../domain/pack';
import { factAt, type WorldState } from '../domain/reducer';
import type { Id } from '../domain/types';
import type { ConvergenceConfig, ConvergenceWorld } from '../domain/world-convergence';
import {
  isSyntheticConvergenceId,
  worldKeyOfId,
  type MinimalConvergenceConfigRef,
} from '../domain/world-convergence-keys';
import {
  evaluateWorldConnectivity,
  isWorldPreMergeAt,
  type CrossWorldRipple,
  type WorldConnectivityState,
} from '../domain/world-ripples';
import type { CommunityBrief, FactionOverview } from './community-graph';

// -------------------------------------------------------------------------------------------------
// Public Contracts

export type WorldHeatTier = 'hot' | 'warm' | 'cold' | 'pre_merge';

export interface ScheduledWorldEntry {
  worldKey: string;
  label: string;
  tier: WorldHeatTier;
  isPrimary: boolean;
  isSplit: boolean;
  activeRippleCount: number;
  reason: string;
}

export interface WorldSchedulePlan {
  isMultiWorld: boolean;
  hotWorlds: string[];
  warmWorlds: string[];
  coldWorlds: string[];
  preMergeWorlds: string[];
  tiersByWorld: Map<string, ScheduledWorldEntry>;
  allowedWorlds: ReadonlySet<string>;
}

export interface WorldScheduleInput {
  convergence: ConvergenceConfig | null | undefined;
  nowTick: number;
  sceneEntityIds?: readonly Id[];
  presentIds?: readonly Id[];
  sceneFrameId?: Id | null;
  activeRipples?: readonly CrossWorldRipple[];
  userMentionedEntityIds?: readonly Id[];
}

// -------------------------------------------------------------------------------------------------
// Constants & Helpers

const WARM_RIPPLE_WINDOW_MINUTES = 72 * 60; // 72 hours
const MAX_HOT_WORLDS = 2;
const MAX_WARM_WORLDS = 3;
const MAX_COLD_SUMMARY_WORLDS = 2;
const MAX_COLD_WORLD_SEGMENT_CHARS = 75;
const MAX_COLD_REGISTRY_PER_WORLD = 2;

const REGISTRY_KINDS = ['place', 'organization', 'person'] as const;
type RegistryKind = (typeof REGISTRY_KINDS)[number];

function isMultiWorldConfig(convergence: ConvergenceConfig | null | undefined): convergence is ConvergenceConfig {
  return Boolean(convergence && Array.isArray(convergence.worlds) && convergence.worlds.length > 1);
}

function primaryWorldKeyOf(convergence: ConvergenceConfig): string {
  return convergence.worlds.find((w) => w.isPrimary)?.worldKey || convergence.worlds[0]?.worldKey || 'main';
}

function resolveFrameWorldKey(frameId: Id | null | undefined, convergence: ConvergenceConfig): string | null {
  if (!frameId || typeof frameId !== 'string') return null;
  const trimmed = frameId.trim();
  if (!trimmed) return null;
  const primaryKey = primaryWorldKeyOf(convergence);
  if (trimmed === MAIN_FRAME) return primaryKey;
  const byMainFrame = convergence.worlds.find((w) => w.mainFrameId === trimmed);
  if (byMainFrame) return byMainFrame.worldKey;
  const wk = worldKeyOfId(trimmed, convergence);
  if (wk === 'cross') return null;
  return convergence.worlds.some((w) => w.worldKey === wk) ? wk : null;
}

function isWorldSplitAt(
  worldKey: string,
  worldByKey: ReadonlyMap<string, ConvergenceWorld>,
  connectivity: ReadonlyMap<string, WorldConnectivityState>,
  nowTick: number,
): boolean {
  const conn = connectivity.get(worldKey);
  if (conn) return conn.isSplit;
  const w = worldByKey.get(worldKey);
  return Boolean(w && typeof w.splitAtTick === 'number' && Number.isFinite(w.splitAtTick) && nowTick >= w.splitAtTick);
}

function convergenceRefFromPlan(plan: WorldSchedulePlan): MinimalConvergenceConfigRef | null {
  if (!plan.isMultiWorld || plan.tiersByWorld.size === 0) return null;
  const worlds: { worldKey: string; isPrimary: boolean }[] = [];
  for (const entry of plan.tiersByWorld.values()) {
    worlds.push({ worldKey: entry.worldKey, isPrimary: entry.isPrimary });
  }
  return { worlds };
}

function cleanInline(s: string): string {
  return String(s ?? '').replace(/\s+/g, ' ').trim();
}

function truncateClean(s: string, limit: number): string {
  const max = Math.max(0, Math.floor(limit));
  if (max === 0) return '';
  if (s.length <= max) return s;
  if (max === 1) return s.slice(0, 1);
  return `${s.slice(0, max - 1).trimEnd()}…`;
}

function clampNumber(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

// -------------------------------------------------------------------------------------------------
// 1. Hot / Warm / Cold / Pre-Merge Tier Scheduler

/** Deterministically partition 2–8 worlds into hot (1–2), warm (<=3), cold, and strict pre_merge tiers. */
export function scheduleWorldTiers(input: WorldScheduleInput): WorldSchedulePlan {
  const { convergence, nowTick } = input;
  if (!isMultiWorldConfig(convergence)) {
    return {
      isMultiWorld: false,
      hotWorlds: [],
      warmWorlds: [],
      coldWorlds: [],
      preMergeWorlds: [],
      tiersByWorld: new Map(),
      allowedWorlds: new Set<string>(),
    };
  }

  const worlds = convergence.worlds;
  const primaryKey = primaryWorldKeyOf(convergence);
  const worldByKey = new Map<string, ConvergenceWorld>(worlds.map((w) => [w.worldKey, w]));
  const worldOrder = new Map<string, number>(worlds.map((w, idx) => [w.worldKey, idx]));
  const connectivity = evaluateWorldConnectivity(convergence, nowTick);

  // Step 1: Strictly isolate pre_merge worlds (0 bytes, 0 spoilers, never in allowedWorlds).
  const preMergeWorlds: string[] = [];
  const preMergeSet = new Set<string>();
  for (const w of worlds) {
    if (isWorldPreMergeAt(convergence, w.worldKey, nowTick)) {
      preMergeWorlds.push(w.worldKey);
      preMergeSet.add(w.worldKey);
    }
  }

  // Step 2: Count arrived ripples within the 72-hour warm promotion window (ignoring pre_merge touches).
  const recentRippleCount = new Map<string, number>();
  for (const r of input.activeRipples || []) {
    if (!r || !r.arrived) continue;
    if (typeof r.arrivalTick !== 'number' || !Number.isFinite(r.arrivalTick)) continue;
    if (r.arrivalTick > nowTick) continue;
    if (nowTick - r.arrivalTick > WARM_RIPPLE_WINDOW_MINUTES) continue;
    if (preMergeSet.has(r.sourceWorldKey) || preMergeSet.has(r.targetWorldKey)) continue;
    if (worldByKey.has(r.sourceWorldKey)) {
      recentRippleCount.set(r.sourceWorldKey, (recentRippleCount.get(r.sourceWorldKey) ?? 0) + 1);
    }
    if (r.targetWorldKey !== r.sourceWorldKey && worldByKey.has(r.targetWorldKey)) {
      recentRippleCount.set(r.targetWorldKey, (recentRippleCount.get(r.targetWorldKey) ?? 0) + 1);
    }
  }

  // Step 3: Select 1–2 hot worlds from presentIds / sceneEntityIds / sceneFrameId (excluding pre_merge).
  const hotScores = new Map<string, { score: number; reasons: Set<string> }>();
  const addHotSignal = (wk: string | null, weight: number, reason: string) => {
    if (!wk || wk === 'cross' || !worldByKey.has(wk) || preMergeSet.has(wk)) return;
    let rec = hotScores.get(wk);
    if (!rec) {
      rec = { score: 0, reasons: new Set<string>() };
      hotScores.set(wk, rec);
    }
    rec.score += weight;
    rec.reasons.add(reason);
  };

  const frameWk = resolveFrameWorldKey(input.sceneFrameId, convergence);
  if (frameWk) {
    const isExplicitNonMain = Boolean(input.sceneFrameId && input.sceneFrameId.trim() !== MAIN_FRAME);
    addHotSignal(frameWk, isExplicitNonMain ? 20 : 5, 'scene_frame');
  }

  const seenPresent = new Set<Id>();
  for (const id of input.presentIds || []) {
    if (!id || seenPresent.has(id)) continue;
    seenPresent.add(id);
    addHotSignal(worldKeyOfId(id, convergence), 10, 'scene_present');
  }

  const seenScene = new Set<Id>();
  for (const id of input.sceneEntityIds || []) {
    if (!id || seenScene.has(id)) continue;
    seenScene.add(id);
    addHotSignal(worldKeyOfId(id, convergence), 3, 'scene_entity');
  }

  const hotRanked = [...hotScores.entries()].sort(
    (a, b) =>
      b[1].score - a[1].score ||
      (worldOrder.get(a[0]) ?? 0) - (worldOrder.get(b[0]) ?? 0),
  );

  const hotWorlds: string[] = [];
  const hotReasonByWorld = new Map<string, string>();
  for (const [wk, info] of hotRanked.slice(0, MAX_HOT_WORLDS)) {
    hotWorlds.push(wk);
    hotReasonByWorld.set(wk, [...info.reasons].join('+'));
  }
  if (hotWorlds.length === 0) {
    hotWorlds.push(primaryKey);
    hotReasonByWorld.set(primaryKey, 'default_primary');
  }
  const hotSet = new Set<string>(hotWorlds);

  // Step 4: Select up to 3 warm worlds (recent arrived ripples / user mentions / active unsplit direct link to hot).
  const mentionedByWorld = new Map<string, Set<Id>>();
  for (const id of input.userMentionedEntityIds || []) {
    if (!id) continue;
    const wk = worldKeyOfId(id, convergence);
    if (wk === 'cross' || !worldByKey.has(wk) || preMergeSet.has(wk) || hotSet.has(wk)) continue;
    let bucket = mentionedByWorld.get(wk);
    if (!bucket) {
      bucket = new Set<Id>();
      mentionedByWorld.set(wk, bucket);
    }
    bucket.add(id);
  }

  const directHotLinked = new Set<string>();
  for (const link of convergence.links || []) {
    if (link.kind !== 'full_merge' && link.kind !== 'bridge_portal') continue;
    if (typeof link.atTick !== 'number' || !Number.isFinite(link.atTick) || link.atTick > nowTick) continue;
    const from = link.fromWorldKey;
    const to = link.toWorldKey;
    if (!worldByKey.has(from) || !worldByKey.has(to)) continue;
    if (preMergeSet.has(from) || preMergeSet.has(to)) continue;
    if (isWorldSplitAt(from, worldByKey, connectivity, nowTick) || isWorldSplitAt(to, worldByKey, connectivity, nowTick)) {
      continue;
    }
    if (hotSet.has(from) && !hotSet.has(to)) directHotLinked.add(to);
    if (hotSet.has(to) && !hotSet.has(from)) directHotLinked.add(from);
  }

  const warmCandidates: {
    worldKey: string;
    ripples: number;
    mentions: number;
    direct: boolean;
    reason: string;
  }[] = [];

  for (const w of worlds) {
    const wk = w.worldKey;
    if (preMergeSet.has(wk) || hotSet.has(wk)) continue;
    const ripples = recentRippleCount.get(wk) ?? 0;
    const mentions = mentionedByWorld.get(wk)?.size ?? 0;
    const direct = directHotLinked.has(wk);
    if (ripples === 0 && mentions === 0 && !direct) continue;
    const parts: string[] = [];
    if (ripples > 0) parts.push('recent_ripple');
    if (mentions > 0) parts.push('user_mentioned');
    if (direct) parts.push('active_direct_link');
    warmCandidates.push({
      worldKey: wk,
      ripples,
      mentions,
      direct,
      reason: parts.join('+'),
    });
  }

  warmCandidates.sort(
    (a, b) =>
      b.ripples - a.ripples ||
      (b.mentions > 0 ? 1 : 0) - (a.mentions > 0 ? 1 : 0) ||
      b.mentions - a.mentions ||
      (worldOrder.get(a.worldKey) ?? 0) - (worldOrder.get(b.worldKey) ?? 0),
  );

  const warmWorlds: string[] = [];
  const warmReasonByWorld = new Map<string, string>();
  for (const cand of warmCandidates.slice(0, MAX_WARM_WORLDS)) {
    warmWorlds.push(cand.worldKey);
    warmReasonByWorld.set(cand.worldKey, cand.reason);
  }
  const warmSet = new Set<string>(warmWorlds);

  // Step 5: Remaining non-pre_merge worlds become cold worlds (still allowed for async recall & brief).
  const coldWorlds: string[] = [];
  for (const w of worlds) {
    const wk = w.worldKey;
    if (!preMergeSet.has(wk) && !hotSet.has(wk) && !warmSet.has(wk)) {
      coldWorlds.push(wk);
    }
  }

  const allowedWorlds = new Set<string>([...hotWorlds, ...warmWorlds, ...coldWorlds]);

  // Step 6: Build ScheduledWorldEntry map in deterministic config order.
  const tiersByWorld = new Map<string, ScheduledWorldEntry>();
  for (const w of worlds) {
    const wk = w.worldKey;
    const isSplit = isWorldSplitAt(wk, worldByKey, connectivity, nowTick);
    let tier: WorldHeatTier;
    let reason: string;
    if (preMergeSet.has(wk)) {
      tier = 'pre_merge';
      reason = 'pre_merge';
    } else if (hotSet.has(wk)) {
      tier = 'hot';
      reason = hotReasonByWorld.get(wk) || 'scene_hot';
    } else if (warmSet.has(wk)) {
      tier = 'warm';
      reason = warmReasonByWorld.get(wk) || 'warm_neighbor';
    } else {
      tier = 'cold';
      reason = isSplit ? 'split_distant' : 'connected_distant';
    }
    tiersByWorld.set(wk, {
      worldKey: wk,
      label: w.label || wk,
      tier,
      isPrimary: Boolean(w.isPrimary),
      isSplit,
      activeRippleCount: preMergeSet.has(wk) ? 0 : (recentRippleCount.get(wk) ?? 0),
      reason,
    });
  }

  return {
    isMultiWorld: true,
    hotWorlds,
    warmWorlds,
    coldWorlds,
    preMergeWorlds,
    tiersByWorld,
    allowedWorlds,
  };
}

// -------------------------------------------------------------------------------------------------
// 2 & 3. Pre-Merge Entity / Event Admission Guards

/** Single-world: always true. Multi-world: blocks entities from any pre_merge world (0 leaks). */
export function isEntityAllowedAtTick(
  entityId: Id,
  convergence: ConvergenceConfig | null | undefined,
  nowTick: number,
): boolean {
  if (!isMultiWorldConfig(convergence)) return true;
  if (!entityId || isSyntheticConvergenceId(entityId)) return true;
  const wk = worldKeyOfId(entityId, convergence);
  if (wk === 'cross') return true;
  return !isWorldPreMergeAt(convergence, wk, nowTick);
}

/** Single-world: always true. Multi-world: blocks pre_merge world events while allowing w_conv__* cross events. */
export function isEventAllowedAtTick(
  eventId: Id,
  convergence: ConvergenceConfig | null | undefined,
  nowTick: number,
): boolean {
  if (!isMultiWorldConfig(convergence)) return true;
  if (!eventId || isSyntheticConvergenceId(eventId)) return true;
  const wk = worldKeyOfId(eventId, convergence);
  if (wk === 'cross') return true;
  return !isWorldPreMergeAt(convergence, wk, nowTick);
}

// -------------------------------------------------------------------------------------------------
// 4. Fair Multi-World Living World Registry Allocator

interface WorldEntityBuckets {
  place: Id[];
  organization: Id[];
  person: Id[];
}

function buildEntityProminence(
  pack: LoadedPack,
  state: WorldState,
  allowedWorlds: ReadonlySet<string>,
  isMultiWorld: boolean,
  convRef: MinimalConvergenceConfigRef | null,
): Map<Id, number> {
  const eventRefs = new Map<Id, number>();
  for (const ev of pack.events?.values() || []) {
    if (isMultiWorld && convRef) {
      const evWk = worldKeyOfId(ev.id, convRef);
      if (evWk !== 'cross' && !allowedWorlds.has(evWk)) continue;
    }
    for (const eid of ev.entity_ids || []) {
      eventRefs.set(eid, (eventRefs.get(eid) ?? 0) + 1);
    }
    for (const lid of ev.location_ids || []) {
      eventRefs.set(lid, (eventRefs.get(lid) ?? 0) + 1);
    }
    for (const c of ev.cast || []) {
      eventRefs.set(c.entity_id, (eventRefs.get(c.entity_id) ?? 0) + 1);
    }
  }

  const scoreById = new Map<Id, number>();
  for (const e of pack.entities?.values() || []) {
    let score = (eventRefs.get(e.id) ?? 0) * 2;
    if (e.kind === 'organization') {
      const members = factAt(state, e.id, 'members');
      if (members.known && Array.isArray(members.value)) score += members.value.length * 3;
      const leader = factAt(state, e.id, 'leader');
      if (leader.known && leader.value) score += 2;
      const growth = state.orgGrowth?.get(e.id);
      if (growth?.length) score += growth.length * 2;
    } else if (e.kind === 'person') {
      score += (pack.relationsOf?.get(e.id)?.length ?? 0) * 2;
    } else if (e.kind === 'place') {
      score += e.aliases?.length ?? 0;
    }
    scoreById.set(e.id, score);
  }
  return scoreById;
}

/**
 * Fairly allocate up to `maxCount` entity IDs for the Living World registry across 1–8 worlds.
 * Eliminates single-world `.slice(0, 20)` monopolization and strictly strips pre_merge entities.
 */
export function allocateLivingWorldRegistryIds(
  pack: LoadedPack,
  state: WorldState,
  plan: WorldSchedulePlan,
  ripples: readonly CrossWorldRipple[],
  priorityIds: readonly Id[],
  maxCount = 80,
): Id[] {
  const cap = Math.max(0, Math.floor(maxCount));
  if (cap === 0) return [];

  const convRef = convergenceRefFromPlan(plan);
  const preMergeSet = new Set<string>(plan.preMergeWorlds);

  const entityExists = (id: Id): boolean => Boolean(pack.entities?.has(id) || state.runtimeEntities?.has(id));

  const isAllowed = (id: Id): boolean => {
    if (!id || !entityExists(id)) return false;
    if (!plan.isMultiWorld || !convRef) return true;
    if (isSyntheticConvergenceId(id)) return true;
    const wk = worldKeyOfId(id, convRef);
    if (wk === 'cross') return true;
    if (preMergeSet.has(wk)) return false;
    return plan.allowedWorlds.size === 0 || plan.allowedWorlds.has(wk);
  };

  const selected: Id[] = [];
  const seen = new Set<Id>();
  const tryAdd = (id: Id): boolean => {
    if (selected.length >= cap) return false;
    if (!id || seen.has(id) || !isAllowed(id)) return false;
    seen.add(id);
    selected.push(id);
    return true;
  };

  // Stage 1: Priority IDs (acquaintances / present / active pulses).
  for (const id of priorityIds || []) {
    if (selected.length >= cap) return selected;
    tryAdd(id);
  }

  // Stage 2: Active ripples' sensors and bridgeAnchorIds (strictly skipping pre_merge worlds).
  for (const r of ripples || []) {
    if (selected.length >= cap) return selected;
    if (!r || r.arrived === false) continue;
    if (plan.isMultiWorld && (preMergeSet.has(r.sourceWorldKey) || preMergeSet.has(r.targetWorldKey))) continue;
    for (const s of r.sensors || []) {
      if (selected.length >= cap) return selected;
      tryAdd(s.entityId);
    }
    for (const anchorId of r.bridgeAnchorIds || []) {
      if (selected.length >= cap) return selected;
      tryAdd(anchorId);
    }
  }

  if (selected.length >= cap) return selected;

  // Single-world fast path (preserves original balanced place/org/person behavior without intervention).
  if (!plan.isMultiWorld || !convRef) {
    for (const kind of REGISTRY_KINDS) {
      let addedOfKind = 0;
      for (const e of pack.entities.values()) {
        if (selected.length >= cap || addedOfKind >= 20) break;
        if (e.kind !== kind) continue;
        if (tryAdd(e.id)) addedOfKind++;
      }
    }
    for (const e of state.runtimeEntities?.values() || []) {
      if (selected.length >= cap) break;
      if (e.kind === 'place' || e.kind === 'organization' || e.kind === 'person') {
        tryAdd(e.id);
      }
    }
    return selected;
  }

  // Multi-world path: group remaining allowed entities by worldKey and kind, ranked deterministically.
  const prominence = buildEntityProminence(pack, state, plan.allowedWorlds, true, convRef);
  const bucketsByWorld = new Map<string, WorldEntityBuckets>();
  const ensureBucket = (wk: string): WorldEntityBuckets => {
    let b = bucketsByWorld.get(wk);
    if (!b) {
      b = { place: [], organization: [], person: [] };
      bucketsByWorld.set(wk, b);
    }
    return b;
  };

  const declOrder = new Map<Id, number>();
  let orderIdx = 0;
  for (const e of pack.entities?.values() || []) {
    declOrder.set(e.id, orderIdx++);
    if (seen.has(e.id)) continue;
    if (e.kind !== 'place' && e.kind !== 'organization' && e.kind !== 'person') continue;
    if (!isAllowed(e.id)) continue;
    const wk = worldKeyOfId(e.id, convRef);
    if (wk === 'cross') continue;
    ensureBucket(wk)[e.kind].push(e.id);
  }
  for (const e of state.runtimeEntities?.values() || []) {
    if (!declOrder.has(e.id)) declOrder.set(e.id, orderIdx++);
    if (seen.has(e.id)) continue;
    if (e.kind !== 'place' && e.kind !== 'organization' && e.kind !== 'person') continue;
    if (!isAllowed(e.id)) continue;
    const wk = worldKeyOfId(e.id, convRef);
    if (wk === 'cross') continue;
    ensureBucket(wk)[e.kind].push(e.id);
  }

  const cmpCandidate = (a: Id, b: Id): number =>
    (prominence.get(b) ?? 0) - (prominence.get(a) ?? 0) ||
    (declOrder.get(a) ?? 0) - (declOrder.get(b) ?? 0) ||
    a.localeCompare(b);

  for (const b of bucketsByWorld.values()) {
    b.place.sort(cmpCandidate);
    b.organization.sort(cmpCandidate);
    b.person.sort(cmpCandidate);
  }

  // Cursors per world and kind so round-robin pulls never re-scan.
  const cursors = new Map<string, Record<RegistryKind, number>>();
  const nextFromWorldKind = (wk: string, kind: RegistryKind): Id | null => {
    const b = bucketsByWorld.get(wk);
    if (!b) return null;
    let cur = cursors.get(wk);
    if (!cur) {
      cur = { place: 0, organization: 0, person: 0 };
      cursors.set(wk, cur);
    }
    const list = b[kind];
    while (cur[kind] < list.length) {
      const id = list[cur[kind]++];
      if (!seen.has(id) && isAllowed(id)) return id;
    }
    return null;
  };

  const pullRoundRobin = (worldKeys: readonly string[], budget: number): number => {
    if (budget <= 0 || worldKeys.length === 0 || selected.length >= cap) return 0;
    let taken = 0;
    let kindOffset = 0;
    while (taken < budget && selected.length < cap) {
      let progressed = false;
      for (const wk of worldKeys) {
        if (taken >= budget || selected.length >= cap) break;
        for (let k = 0; k < REGISTRY_KINDS.length; k++) {
          const kind = REGISTRY_KINDS[(kindOffset + k) % REGISTRY_KINDS.length];
          const id = nextFromWorldKind(wk, kind);
          if (id && tryAdd(id)) {
            taken++;
            progressed = true;
            break;
          }
        }
      }
      if (!progressed) break;
      kindOffset = (kindOffset + 1) % REGISTRY_KINDS.length;
    }
    return taken;
  };

  const rem = cap - selected.length;
  const activeHot = plan.hotWorlds.filter((wk) => {
    const b = bucketsByWorld.get(wk);
    return Boolean(b && (b.place.length + b.organization.length + b.person.length) > 0);
  });
  const activeWarm = plan.warmWorlds.filter((wk) => {
    const b = bucketsByWorld.get(wk);
    return Boolean(b && (b.place.length + b.organization.length + b.person.length) > 0);
  });
  const activeCold = plan.coldWorlds.filter((wk) => {
    const b = bucketsByWorld.get(wk);
    return Boolean(b && (b.organization.length + b.place.length) > 0);
  });

  const coldNeed = activeCold.reduce((sum, wk) => {
    const b = bucketsByWorld.get(wk)!;
    return sum + Math.min(MAX_COLD_REGISTRY_PER_WORLD, b.organization.length + b.place.length);
  }, 0);

  // Reserve fair tier quotas so hot worlds never monopolize warm/cold slots when space permits.
  const minHotWarm = activeHot.length * 3 + activeWarm.length * 2;
  const coldQuota =
    activeCold.length > 0 && rem > minHotWarm
      ? Math.min(coldNeed, rem - minHotWarm, Math.max(activeCold.length, Math.floor(rem * 0.25)))
      : 0;
  const hotWarmBudget = Math.max(0, rem - coldQuota);

  let hotQuota = 0;
  let warmQuota = 0;
  if (activeHot.length === 0) {
    warmQuota = hotWarmBudget;
  } else if (activeWarm.length === 0) {
    hotQuota = hotWarmBudget;
  } else {
    const hotRatio = clampNumber(activeHot.length / (activeHot.length + activeWarm.length * 0.75), 0.45, 0.65);
    hotQuota = Math.round(hotWarmBudget * hotRatio);
    warmQuota = hotWarmBudget - hotQuota;
  }

  // Stage 3: Hot worlds place/org/person (round-robin across hot worlds).
  const hotTaken = pullRoundRobin(activeHot, hotQuota);
  const hotRollover = Math.max(0, hotQuota - hotTaken);

  // Stage 4: Warm worlds round-robin place/org/person (inherits any unused hot quota).
  const warmBudget = warmQuota + hotRollover;
  const warmTaken = pullRoundRobin(activeWarm, warmBudget);
  const warmRollover = Math.max(0, warmBudget - warmTaken);

  // Stage 5: Connected cold worlds — up to 1–2 top organizations/landmarks each (never flooding with minor NPCs).
  if (activeCold.length > 0 && selected.length < cap) {
    const coldBudget = Math.min(coldNeed, coldQuota + warmRollover, cap - selected.length);
    const coldTakenPerWorld = new Map<string, number>();
    let coldTaken = 0;
    // Pass 1: 1 top organization (fallback place) for every cold world; Pass 2: 1 top place (fallback organization).
    const passKinds: readonly (readonly [RegistryKind, RegistryKind])[] = [
      ['organization', 'place'],
      ['place', 'organization'],
    ];
    for (const [primaryKind, fallbackKind] of passKinds) {
      if (coldTaken >= coldBudget || selected.length >= cap) break;
      for (const wk of activeCold) {
        if (coldTaken >= coldBudget || selected.length >= cap) break;
        const already = coldTakenPerWorld.get(wk) ?? 0;
        if (already >= MAX_COLD_REGISTRY_PER_WORLD) continue;
        const picked = nextFromWorldKind(wk, primaryKind) ?? nextFromWorldKind(wk, fallbackKind);
        if (picked && tryAdd(picked)) {
          coldTakenPerWorld.set(wk, already + 1);
          coldTaken++;
        }
      }
    }
  }

  // Stage 6: Roll over any remaining unused slots back into hot, then warm worlds (never pre_merge).
  if (selected.length < cap) {
    pullRoundRobin(activeHot, cap - selected.length);
  }
  if (selected.length < cap) {
    pullRoundRobin(activeWarm, cap - selected.length);
  }

  return selected;
}

// -------------------------------------------------------------------------------------------------
// 5. Multi-World List Prioritizer (upcomingRoute / openEvents / dueSoon / soon)

/**
 * Filter out all pre_merge world items, stably sort by hot/'cross' (0) -> warm (1) -> cold (2),
 * and truncate to `maxCount`. Single-world returns `items.slice(0, maxCount)` with 0 reordering.
 */
export function prioritizeMultiWorldItems<T>(
  items: readonly T[],
  getId: (item: T) => Id,
  plan: WorldSchedulePlan,
  convergence: ConvergenceConfig | null | undefined,
  maxCount: number,
): T[] {
  const cap = Math.max(0, Math.floor(maxCount));
  if (cap === 0 || !items.length) return [];
  if (!plan.isMultiWorld || !isMultiWorldConfig(convergence)) {
    return items.slice(0, cap);
  }

  const preMergeSet = new Set<string>(plan.preMergeWorlds);
  const hotSet = new Set<string>(plan.hotWorlds);
  const warmSet = new Set<string>(plan.warmWorlds);

  const decorated: { item: T; weight: number; idx: number }[] = [];
  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    const id = getId(item);
    if (!id || isSyntheticConvergenceId(id)) {
      decorated.push({ item, weight: 0, idx });
      continue;
    }
    const wk = worldKeyOfId(id, convergence);
    if (wk === 'cross') {
      decorated.push({ item, weight: 0, idx });
      continue;
    }
    if (preMergeSet.has(wk) || plan.tiersByWorld.get(wk)?.tier === 'pre_merge') {
      continue;
    }
    if (plan.allowedWorlds.size > 0 && !plan.allowedWorlds.has(wk)) {
      continue;
    }
    const weight = hotSet.has(wk) ? 0 : warmSet.has(wk) ? 1 : 2;
    decorated.push({ item, weight, idx });
  }

  decorated.sort((a, b) => a.weight - b.weight || a.idx - b.idx);
  return decorated.slice(0, cap).map((d) => d.item);
}

// -------------------------------------------------------------------------------------------------
// 6. Blind-Safe Cold Worlds Macro Line

function communityWorldKey(
  comm: CommunityBrief,
  convergence: ConvergenceConfig,
  worldOrder: ReadonlyMap<string, number>,
): string | null {
  const counts = new Map<string, number>();
  const tally = (id: Id | undefined) => {
    if (!id || isSyntheticConvergenceId(id)) return;
    const wk = worldKeyOfId(id, convergence);
    if (wk === 'cross') return;
    counts.set(wk, (counts.get(wk) ?? 0) + 1);
  };

  for (const m of comm.memberIds || []) tally(m);
  if (counts.size === 0) {
    for (const org of comm.primaryOrgs || []) tally(org.orgId);
    for (const oid of comm.namingSource?.orgIds || []) tally(oid);
    tally(comm.namingSource?.placeId);
    tally(comm.namingSource?.hubId);
  }
  if (counts.size === 0) return null;

  let bestWk: string | null = null;
  let bestCount = -1;
  let bestOrder = Number.MAX_SAFE_INTEGER;
  for (const [wk, cnt] of counts.entries()) {
    const ord = worldOrder.get(wk) ?? Number.MAX_SAFE_INTEGER;
    if (cnt > bestCount || (cnt === bestCount && ord < bestOrder)) {
      bestWk = wk;
      bestCount = cnt;
      bestOrder = ord;
    }
  }
  return bestWk;
}

/**
 * Extract an ultra-compact, blind-play-safe macro brief for up to 2 connected cold worlds
 * (<= 75 chars per world, <= `maxChars` total; never leaks secret_truth or pre_merge worlds).
 */
export function buildColdWorldsMacroLine(
  overview: FactionOverview | null | undefined,
  plan: WorldSchedulePlan,
  convergence: ConvergenceConfig | null | undefined,
  maxChars = 160,
  lang: 'zh' | 'en' = 'zh',
): string {
  const budget = Math.floor(maxChars);
  if (budget < 16) return '';
  if (!plan.isMultiWorld || !plan.coldWorlds.length || !isMultiWorldConfig(convergence)) return '';
  if (!overview || overview.spoilers || !overview.communities?.length) return '';

  const preMergeSet = new Set<string>(plan.preMergeWorlds);
  const coldSet = new Set<string>(plan.coldWorlds);
  const worldOrder = new Map<string, number>(convergence.worlds.map((w, i) => [w.worldKey, i]));
  const coldOrder = new Map<string, number>(plan.coldWorlds.map((wk, i) => [wk, i]));

  const isPreMergeId = (id: Id | undefined): boolean => {
    if (!id || isSyntheticConvergenceId(id)) return false;
    const wk = worldKeyOfId(id, convergence);
    return wk !== 'cross' && preMergeSet.has(wk);
  };

  // Map each community to its dominant world and strictly discard any touching pre_merge.
  const commWorldById = new Map<string, string>();
  const coldCommsByWorld = new Map<string, CommunityBrief[]>();

  for (const c of overview.communities) {
    const hasPreMergeMember =
      (c.memberIds || []).some((m) => isPreMergeId(m)) ||
      (c.primaryOrgs || []).some((o) => isPreMergeId(o.orgId)) ||
      (c.coreHubs || []).some((h) => isPreMergeId(h.entityId)) ||
      (c.namingSource?.orgIds || []).some((oid) => isPreMergeId(oid)) ||
      isPreMergeId(c.namingSource?.placeId) ||
      isPreMergeId(c.namingSource?.hubId);
    const worldKey = communityWorldKey(c, convergence, worldOrder);
    if (worldKey) commWorldById.set(c.id, worldKey);
    if (hasPreMergeMember || !worldKey || preMergeSet.has(worldKey) || !coldSet.has(worldKey)) continue;
    let list = coldCommsByWorld.get(worldKey);
    if (!list) {
      list = [];
      coldCommsByWorld.set(worldKey, list);
    }
    list.push(c);
  }

  if (coldCommsByWorld.size === 0) return '';

  // Collect safe (non-pre_merge) bridges from overview & cold communities.
  const safeBridgeById = new Map<string, FactionOverview['bridges'][number]>();
  const considerBridge = (b: FactionOverview['bridges'][number]) => {
    if (safeBridgeById.has(b.id)) return;
    if (isPreMergeId(b.personA) || isPreMergeId(b.personB)) return;
    const wa = commWorldById.get(b.communityA);
    const wb = commWorldById.get(b.communityB);
    if ((wa && preMergeSet.has(wa)) || (wb && preMergeSet.has(wb))) return;
    safeBridgeById.set(b.id, b);
  };
  for (const b of overview.bridges || []) considerBridge(b);
  for (const list of coldCommsByWorld.values()) {
    for (const c of list) {
      for (const b of c.bridges || []) considerBridge(b);
    }
  }
  const safeBridges = [...safeBridgeById.values()];

  // Rank cold worlds with usable communities and select up to 2.
  const rankedColdWorlds = [...coldCommsByWorld.entries()].map(([wk, comms]) => {
    const sortedComms = [...comms].sort(
      (a, b) =>
        b.memberCount - a.memberCount ||
        (b.internalConflictCount + b.totalBridgeCount) - (a.internalConflictCount + a.totalBridgeCount) ||
        a.id.localeCompare(b.id),
    );
    const commIds = new Set(sortedComms.map((c) => c.id));
    const worldBridges = safeBridges.filter((b) => commIds.has(b.communityA) || commIds.has(b.communityB));
    const hasConflict =
      worldBridges.some((b) => b.kind === 'conflict') ||
      sortedComms.some((c) => c.internalConflictCount > 0);
    const hasAlly = worldBridges.some((b) => b.kind === 'ally');
    const totalMembers = sortedComms.reduce((s, c) => s + c.memberCount, 0);
    return { wk, sortedComms, hasConflict, hasAlly, totalMembers };
  });

  rankedColdWorlds.sort(
    (a, b) =>
      (a.hasConflict ? 0 : 1) - (b.hasConflict ? 0 : 1) ||
      b.totalMembers - a.totalMembers ||
      (coldOrder.get(a.wk) ?? 0) - (coldOrder.get(b.wk) ?? 0),
  );

  const chosen = rankedColdWorlds.slice(0, MAX_COLD_SUMMARY_WORLDS);
  const segCap = Math.min(MAX_COLD_WORLD_SEGMENT_CHARS, budget);

  const segments: string[] = [];
  for (const item of chosen) {
    const label = cleanInline(
      plan.tiersByWorld.get(item.wk)?.label ||
        convergence.worlds.find((w) => w.worldKey === item.wk)?.label ||
        item.wk,
    );
    const topNames: string[] = [];
    for (const c of item.sortedComms) {
      const name = cleanInline(c.name);
      if (name && !topNames.includes(name)) topNames.push(name);
      if (topNames.length >= 2) break;
    }
    if (!topNames.length) continue;

    let seg: string;
    if (lang === 'en') {
      const status = item.hasConflict ? 'tension' : item.hasAlly ? 'linked' : '';
      seg = `[${label}] ${topNames.join(', ')}${status ? ` (${status})` : ''}`;
    } else {
      const status = item.hasConflict ? '存在对立' : item.hasAlly ? '有联络' : '';
      seg = `【${label}】${topNames.join('、')}${status ? `（${status}）` : ''}`;
    }
    segments.push(truncateClean(seg, segCap));
  }

  if (!segments.length) return '';

  const prefix = lang === 'en' ? 'Distant worlds: ' : '远界简报：';
  const sep = lang === 'en' ? '; ' : '；';

  let out = `${prefix}${segments[0]}`;
  if (out.length > budget) {
    return truncateClean(out, budget);
  }
  if (segments.length > 1) {
    const nextPiece = `${sep}${segments[1]}`;
    if (out.length + nextPiece.length <= budget) {
      out += nextPiece;
    } else {
      const avail = budget - out.length - sep.length;
      if (avail >= 16) {
        out += `${sep}${truncateClean(segments[1], avail)}`;
      }
    }
  }
  return out.length > budget ? truncateClean(out, budget) : out;
}
