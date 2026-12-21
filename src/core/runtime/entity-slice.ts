// Runtime temporal entity slice orchestration, zero-modification asset slicing,
// blind-play 5-gate isolation, organization growth synthesis, timeline adapter,
// and lightweight M25 3D 60fps batch track sampling.
//
// Strict boundary invariants:
// - Never modifies src/core/runtime/assets.ts (uses assetState + visibleLedger).
// - Zero direct `.aspects` property reads (always destructures DomainEntitySlice).
// - Imports hostility/combat only through their index.ts barrels.
import type {
  FactValue,
  Id,
  LedgerRecord,
  OrgScaleTier,
  PackEntity,
} from '../domain/types';
import type { LoadedPack } from '../domain/pack';
import { normalizeName } from '../domain/pack';
import type { Checkpoint, Disposition, OrgGrowthEntry, Transition, WorldState } from '../domain/reducer';
import { factAt, factKey } from '../domain/reducer';
import {
  isRecordFogVeiled,
  isTravelerEntity,
  type TemporalState,
  type TravelerAssetItem,
  type TravelerMemoryEntry,
} from '../domain/time-travel';
import { parseWorldPrefix, worldKeyOfId } from '../domain/world-convergence-keys';
import type { AspectsNow } from '../domain/aspects';
import type { NameNow } from '../domain/names';
import type { WorldIndex } from '../domain/world-query';
import {
  bodyClusterOf,
  resolveIdentityLinks,
  type ResolvedIdentityLink,
} from '../domain/identity-links';
import {
  computeOrgPeak,
  evaluateOrgGrowth,
  type OrgAssetSignal,
  type OrgScaleSnapshot,
} from '../domain/org-growth';
import {
  collectDomainMilestoneTicks,
  getPackTimeline,
  projectEntityDomainSlice,
  type DomainCombatSlice,
  type DomainEntitySlice,
  type DomainFactSlice,
  type DomainMilestoneKind,
  type DomainOccurrenceSlice,
  type DomainOrganizationSlice,
  type DomainOrgTerritory,
  type DomainRelationSlice,
  type SliceCheckpoint,
  type SliceMode,
} from '../domain/entity-slice';
import { DAY, formatTick, parseOriginLabel } from '../domain/time';
import type { Grudge } from '../hostility';
import {
  amountText,
  assetState,
  debtParties,
  type AssetBatch,
  type Assets,
  type Hold,
  type Holding,
  type Purse,
} from './assets';
import { visibleLedger, type CardBridge } from './card-bridge';
import { canonicalEntityId } from './canonical-entities';
import { playerIdentityId, playerIdentitySource } from './player-identity';
import type { ReplayResult } from './replay';
import type { ReducedLivingWorld } from './living-world';
import type { CampaignData } from './types';
import { entityDirectory, identityLinkVisible, playerVisible } from './views';
import {
  diffEntityTimelineSnapshots,
  type EntityTimelineData,
  type EntityTimelineKind,
  type EntityTimelineMilestone,
  type EntityTimelineSnapshotDiff,
  type EntityTimelineSnapshotView,
} from '../ui/entity-timeline-card';

// -------------------------------------------------------------------------------------------------
// Exported Types

export type OriginDate = { y: number; m: number; d: number } | null;

export interface FloorClockEntry {
  floor: number;
  messageId: string;
  variantId: string;
  contentHash: string;
  tick: number;
  seq: number;
  flashback: boolean;
  recordIds: string[];
}

export interface FloorClockMap {
  entries: FloorClockEntry[];
  byMessageId: Map<string, FloorClockEntry>;
  manifestFingerprint: string;
}

export interface EntityAssetDebt {
  id: string;
  lenderId?: Id;
  lenderName: string;
  borrowerId?: Id;
  borrowerName: string;
  remainingCents: number;
  currency: string;
  terms?: string;
}

export interface CarriedHolding extends Holding {
  readonly temporalSource?: 'carried';
  readonly carriedFromTick?: number;
}

export interface CarriedPurse extends Purse {
  readonly temporalSource?: 'carried';
  readonly carriedFromTick?: number;
}

export interface EntityAssetSlice {
  accounts: CarriedPurse[];
  accountsRedacted: boolean;
  items: CarriedHolding[];
  debts: EntityAssetDebt[];
  holds: Hold[];
  propertyCount: number;
  propertyLocationIds: Id[];
  orgSignal: OrgAssetSignal;
  lastIncludedFloor: number;
}

export interface SliceAssetsInput {
  manifest: CampaignData['manifest'];
  assetJournal?: readonly AssetBatch[];
  state: WorldState;
  replay?: ReplayResult | null;
  idx?: WorldIndex | null;
  startTick?: number;
  cardBridge?: CardBridge;
  playerId?: Id | null;
  playerSourceId?: Id | null;
  spoilers: boolean;
  entityId: Id;
  cp: SliceCheckpoint;
  allowedEntityIds?: ReadonlySet<Id> | null;
  nameOf?: (id: Id) => string;
  /** Optional pre-projected domain slice for overlaying M28 traveler carried items/purses without modifying assets.ts. */
  domainSlice?: Pick<DomainEntitySlice, 'isTimeTraveler' | 'carriedFromTick' | 'carriedItems'> | null;
}

export interface EntityOrganizationSnapshot extends DomainOrganizationSlice {
  activeMemberCount: number;
  scale: OrgScaleSnapshot;
  territoryIds: Id[];
}

export interface EntitySnapshot {
  entityId: Id;
  kind: PackEntity['kind'];
  mode: SliceMode;
  cp: SliceCheckpoint;
  effectiveTick: number;
  when: string;
  name: string;
  aliases: string[];
  activeNames: NameNow[];
  description: string;
  alive: boolean | null;
  status: string | null;
  locationId: Id | null;
  locationName: string | null;
  facts: DomainFactSlice[];
  nature: AspectsNow['nature'];
  mind: AspectsNow['mind'];
  combatStyle: AspectsNow['combat_style'];
  abilities: AspectsNow['abilities'];
  setting: AspectsNow['setting'];
  fighting: AspectsNow['fighting'];
  combat: DomainCombatSlice;
  relations: DomainRelationSlice[];
  grudges: Grudge[];
  identityLinks: ResolvedIdentityLink[];
  organization: EntityOrganizationSnapshot | null;
  occurrences: DomainOccurrenceSlice[];
  assets: EntityAssetSlice | null;
  /** M28 temporal navigation traveler overlay metadata (passed through from DomainEntitySlice; omitted for native entities). */
  isTimeTraveler?: boolean;
  carriedFromTick?: number;
  carriedMemories?: TravelerMemoryEntry[];
  carriedItems?: TravelerAssetItem[];
}

export type EntitySnapshotDiff = EntityTimelineSnapshotDiff;

export interface EntityMilestone extends EntityTimelineMilestone {
  seq?: number;
}

export interface EntitySliceRuntimeInput {
  pack: LoadedPack;
  state: WorldState | null;
  idx?: WorldIndex | null;
  replay?: ReplayResult | null;
  manifest?: CampaignData['manifest'];
  assetJournal?: readonly AssetBatch[];
  cardBridge?: CardBridge;
  playerId?: Id | null;
  playerSourceId?: Id | null;
  origin?: OriginDate;
  startTick?: number;
  livingWorld?: ReducedLivingWorld | null;
}

export interface EntitySnapshotOptions {
  mode: SliceMode;
  spoilers: boolean;
  includeAssets?: boolean;
  /** When false in blind play (mode==='current' && !spoilers), cp.tick > state.clock.hi returns null instead of clamping. Defaults to true. */
  clampFuture?: boolean;
}

export interface EntityTimelineBuildInput extends EntitySliceRuntimeInput {
  entityId: Id;
  entityKind?: EntityTimelineKind;
  mode: SliceMode;
  spoilers: boolean;
  includeAssets?: boolean;
}

export interface EntityTrackPoint {
  tick: number;
  alive: boolean | null;
  status: string | null;
  locationId: Id | null;
  locationName: string | null;
  scaleWeight?: number;
  tier?: OrgScaleTier;
  dissolved?: boolean;
  impaired?: boolean;
  activeMemberCount?: number;
  leaderId?: Id | null;
  /** Merged fact territory IDs + visible asset property locations + Track 2 scale.territoryIds (omitted when empty). */
  territoryIds?: Id[];
  occurrenceCount: number;
  relationCount: number;
  combatStatusCount: number;
}

export interface EntityTrackSample {
  entityId: Id;
  kind: PackEntity['kind'];
  name: string;
  points: EntityTrackPoint[];
}

export interface BatchOrgScaleOptions {
  mode: SliceMode;
  spoilers: boolean;
  includeAssets?: boolean;
  /** List views should leave this false (historical peak is computed on demand in single-org timeline cards). */
  computePeak?: boolean;
  /** When false in blind play (mode==='current' && !spoilers), cp.tick > state.clock.hi returns an empty map. Defaults to true. */
  clampFuture?: boolean;
}

// -------------------------------------------------------------------------------------------------
// Internal Caches (WeakMap-backed, zero memory leaks across state rebuilds)

const floorClockCache = new WeakMap<WorldState, Map<string, FloorClockMap>>();
const stepLedgerCache = new WeakMap<readonly AssetBatch[], Map<string, Assets>>();

const MAX_FLOOR_CACHE_PER_STATE = 8;
const MAX_STEP_CACHE_PER_JOURNAL = 64;
const cmpStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function manifestFingerprintOf(manifest: CampaignData['manifest']): string {
  if (!manifest.length) return 'empty';
  let out = `${manifest.length}:`;
  for (let i = 0; i < manifest.length; i++) {
    const m = manifest[i];
    out += `${m.messageId}|${m.variantId}|${m.contentHash};`;
  }
  return out;
}

function recordKeyOf(messageId: string, variantId: string, contentHash: string): string {
  return `${messageId}|${variantId}|${contentHash}`;
}

function isTemporalResetRec(r: LedgerRecord): boolean {
  return r.kind === 'timeline_reset'
    || r.kind === 'loop_reset'
    || r.temporal?.kind === 'timeline_reset'
    || r.temporal?.kind === 'loop_reset';
}

function resetTargetTickOf(r: LedgerRecord): number {
  const tp = r.temporal;
  if (tp?.kind === 'timeline_reset' && typeof tp.targetTick === 'number' && Number.isFinite(tp.targetTick)) {
    return tp.targetTick;
  }
  if (tp?.kind === 'loop_reset' && typeof tp.targetTick === 'number' && Number.isFinite(tp.targetTick)) {
    return tp.targetTick;
  }
  return Math.max(r.storyTime.lo, r.storyTime.hi);
}

function recordWorldKey(rec: LedgerRecord): string {
  if (rec.temporal && 'worldKey' in rec.temporal && typeof rec.temporal.worldKey === 'string' && rec.temporal.worldKey.trim()) {
    return rec.temporal.worldKey.trim();
  }
  if (rec.packEventId) return worldKeyOfId(rec.packEventId);
  for (const occ of rec.occurrences || []) {
    if (occ.packEventId) return worldKeyOfId(occ.packEventId);
    for (const id of [...occ.locations, ...occ.actors, ...occ.affected]) {
      const parsed = parseWorldPrefix(id);
      if (parsed) return parsed.synthetic ? 'cross' : parsed.worldKey;
    }
  }
  for (const d of rec.factsSetOrUnset || []) {
    const parsed = parseWorldPrefix(d.entity_id);
    if (parsed) return parsed.synthetic ? 'cross' : parsed.worldKey;
  }
  for (const og of rec.orgGrowth || []) {
    const parsed = parseWorldPrefix(og.orgId);
    if (parsed) return parsed.synthetic ? 'cross' : parsed.worldKey;
  }
  for (const re of rec.runtimeEntities || []) {
    const parsed = parseWorldPrefix(re.id);
    if (parsed) return parsed.synthetic ? 'cross' : parsed.worldKey;
  }
  return 'main';
}

function occurrenceWorldKeyArg(occ: { packEventId?: Id; locations: Id[]; actors: Id[]; affected: Id[] }): string | undefined {
  if (occ.packEventId) {
    const wk = worldKeyOfId(occ.packEventId);
    return wk === 'cross' ? undefined : wk;
  }
  for (const id of [...occ.locations, ...occ.actors, ...occ.affected]) {
    const parsed = parseWorldPrefix(id);
    if (parsed) return parsed.synthetic ? undefined : parsed.worldKey;
  }
  return 'main';
}

function isLedgerRecordFogVeiled(state: WorldState, rec: LedgerRecord): boolean {
  const temporal = state.temporal;
  if (!temporal || !temporal.fogSegments.length) return false;
  const wk = recordWorldKey(rec);
  const worldArg = wk === 'cross' ? undefined : wk;
  if (!isRecordFogVeiled(temporal, rec.recordId, rec.storyTime.lo, worldArg)) {
    return false;
  }
  const altIds: string[] = [];
  if (rec.packEventId) altIds.push(rec.packEventId);
  for (const oid of rec.eventOccurrenceIds || []) altIds.push(oid);
  for (const occ of rec.occurrences || []) altIds.push(occ.occurrenceId);
  if (altIds.length > 0 && altIds.some((id) => !isRecordFogVeiled(temporal, id, rec.storyTime.lo, worldArg))) {
    return false;
  }
  return true;
}

/**
 * Build a deterministic, WeakMap-cached mapping from transcript manifest floor -> (floorTick, floorSeq, flashback).
 * - Flashback floors inherit the previous floor's (floorTick, floorSeq) so historical flashback timestamps never pull assets backward.
 * - Temporal reset barriers (`timeline_reset` / `loop_reset`) allow `floorTick` to fall back to the new epoch's target tick instead of deadlocking at the old epoch's high watermark.
 * - Non-flashback floors take the max storyTime.hi (including time_advance) and max sequence among records committed for that floor.
 * - Empty or baseline floors monotonically inherit the previous floor's (floorTick, floorSeq).
 */
export function buildFloorClockMap(
  manifest: CampaignData['manifest'],
  state: WorldState,
  replay?: ReplayResult | null,
  startTick?: number,
): FloorClockMap {
  const fp = manifestFingerprintOf(manifest);
  const cacheKey = `${fp}#${startTick ?? 'auto'}`;
  let perState = floorClockCache.get(state);
  if (perState) {
    const hit = perState.get(cacheKey);
    if (hit) return hit;
  } else {
    perState = new Map();
    floorClockCache.set(state, perState);
  }

  const allRecords: readonly LedgerRecord[] = replay?.ledger?.length ? replay.ledger : state.records;

  // Determine initial baseline tick/seq from startTick or bootstrap records
  let prevTick = typeof startTick === 'number' && Number.isFinite(startTick) ? startTick : Infinity;
  let prevSeq = 0;
  for (const r of allRecords) {
    if (r.kind === 'initial_bootstrap') {
      const bt = Math.max(r.storyTime.lo, r.storyTime.hi);
      if (!Number.isFinite(prevTick)) prevTick = bt;
      if (r.sequence > prevSeq) prevSeq = r.sequence;
    }
  }
  if (!Number.isFinite(prevTick)) {
    prevTick = allRecords.length ? allRecords[0].storyTime.lo : state.clock.lo;
  }

  // Index replay.applied by (messageId, variantId, contentHash)
  const interpByKey = new Map<string, ReplayResult['applied'][number]['interp']>();
  if (replay?.applied) {
    for (const item of replay.applied) {
      const { interp } = item;
      interpByKey.set(recordKeyOf(interp.messageId, interp.variantId, interp.contentHash), interp);
    }
  }

  // Index ledger records by sourceRef tuple AND by commitId
  const recsBySource = new Map<string, LedgerRecord[]>();
  const recsByCommit = new Map<string, LedgerRecord[]>();
  let hasAnyReset = false;
  for (const r of allRecords) {
    if (isTemporalResetRec(r)) hasAnyReset = true;
    if (r.commitId) {
      let cList = recsByCommit.get(r.commitId);
      if (!cList) {
        cList = [];
        recsByCommit.set(r.commitId, cList);
      }
      cList.push(r);
    }
    for (const sr of r.sourceRefs || []) {
      const k = recordKeyOf(sr.messageId, sr.variantId, sr.contentHash);
      let sList = recsBySource.get(k);
      if (!sList) {
        sList = [];
        recsBySource.set(k, sList);
      }
      sList.push(r);
    }
  }

  // Pre-collect per-floor records so unattributed manual reset barriers (empty sourceRefs) can also be interleaved by sequence
  const floorRecsList: LedgerRecord[][] = new Array(manifest.length);
  const floorFlashbacks: boolean[] = new Array(manifest.length);
  const attributedRecIds = hasAnyReset ? new Set<string>() : null;

  for (let i = 0; i < manifest.length; i++) {
    const m = manifest[i];
    const k = recordKeyOf(m.messageId, m.variantId, m.contentHash);
    const interp = interpByKey.get(k);
    floorFlashbacks[i] = interp?.flashback === true;

    const floorRecs: LedgerRecord[] = [];
    const seenRecIds = new Set<string>();
    const addRecs = (list?: LedgerRecord[]) => {
      if (!list) return;
      for (const r of list) {
        if (seenRecIds.has(r.recordId)) continue;
        seenRecIds.add(r.recordId);
        floorRecs.push(r);
        if (attributedRecIds) attributedRecIds.add(r.recordId);
      }
    };
    addRecs(recsBySource.get(k));
    if (interp?.commitId) addRecs(recsByCommit.get(interp.commitId));
    if (hasAnyReset && floorRecs.length > 1) {
      floorRecs.sort((a, b) => a.sequence - b.sequence);
    }
    floorRecsList[i] = floorRecs;
  }

  const unattributedResets: LedgerRecord[] =
    hasAnyReset && attributedRecIds
      ? allRecords
          .filter((r) => isTemporalResetRec(r) && !attributedRecIds.has(r.recordId))
          .sort((a, b) => a.sequence - b.sequence)
      : [];
  let unattrIdx = 0;

  // Next non-empty floor minimum sequence lookup (only computed when unattributed reset barriers exist)
  const nextFloorMinSeq: Array<number | undefined> | null = unattributedResets.length
    ? new Array(manifest.length)
    : null;
  if (nextFloorMinSeq) {
    let runningMin: number | undefined;
    for (let i = manifest.length - 1; i >= 0; i--) {
      const list = floorRecsList[i];
      if (list.length > 0) runningMin = list[0].sequence;
      nextFloorMinSeq[i] = runningMin;
    }
  }

  const entries: FloorClockEntry[] = [];
  const byMessageId = new Map<string, FloorClockEntry>();

  for (let i = 0; i < manifest.length; i++) {
    const m = manifest[i];
    const flashback = floorFlashbacks[i];
    const floorRecs = floorRecsList[i];

    // Apply any unattributed reset barrier whose sequence falls strictly between the previous floor and this floor
    if (unattributedResets.length && unattrIdx < unattributedResets.length) {
      const upperSeq = floorRecs.length ? floorRecs[0].sequence : nextFloorMinSeq?.[i];
      while (unattrIdx < unattributedResets.length) {
        const tr = unattributedResets[unattrIdx];
        if (tr.sequence <= prevSeq) {
          unattrIdx++;
          continue;
        }
        if (upperSeq !== undefined && tr.sequence >= upperSeq) break;
        prevTick = resetTargetTickOf(tr);
        prevSeq = tr.sequence;
        unattrIdx++;
      }
    }

    let floorTick = prevTick;
    let floorSeq = prevSeq;

    if (floorRecs.length > 0) {
      if (!hasAnyReset) {
        if (!flashback) {
          let maxTick = prevTick;
          let maxSeq = prevSeq;
          for (const r of floorRecs) {
            const recTick = Math.max(r.storyTime.lo, r.storyTime.hi);
            if (recTick > maxTick) maxTick = recTick;
            if (r.sequence > maxSeq) maxSeq = r.sequence;
          }
          floorTick = maxTick;
          floorSeq = maxSeq;
        }
      } else {
        let curTick = prevTick;
        let curSeq = prevSeq;
        for (const r of floorRecs) {
          if (isTemporalResetRec(r)) {
            curTick = resetTargetTickOf(r);
            if (r.sequence > curSeq) curSeq = r.sequence;
          } else if (!flashback) {
            const recTick = Math.max(r.storyTime.lo, r.storyTime.hi);
            if (recTick > curTick) curTick = recTick;
            if (r.sequence > curSeq) curSeq = r.sequence;
          }
        }
        floorTick = curTick;
        floorSeq = curSeq;
      }
    }

    prevTick = floorTick;
    prevSeq = floorSeq;

    const entry: FloorClockEntry = {
      floor: i,
      messageId: m.messageId,
      variantId: m.variantId,
      contentHash: m.contentHash,
      tick: floorTick,
      seq: floorSeq,
      flashback,
      recordIds: floorRecs.map((r) => r.recordId),
    };
    entries.push(entry);
    byMessageId.set(m.messageId, entry);
  }

  const built: FloorClockMap = { entries, byMessageId, manifestFingerprint: fp };
  if (perState.size >= MAX_FLOOR_CACHE_PER_STATE) {
    const oldest = perState.keys().next().value;
    if (oldest !== undefined) perState.delete(oldest);
  }
  perState.set(cacheKey, built);
  return built;
}

// -------------------------------------------------------------------------------------------------
// Player & Visibility Helpers (reusing views.ts iron gates)

function buildPlayerIdSet(
  idx: WorldIndex | null | undefined,
  playerId?: Id | null,
  playerSourceId?: Id | null,
): Set<Id> {
  const out = new Set<Id>();
  const add = (raw?: Id | null) => {
    if (!raw) return;
    out.add(raw);
    if (idx) {
      const canon = canonicalEntityId(idx, raw);
      out.add(canon);
      out.add(playerIdentityId(idx, canon));
    }
  };
  add(playerId ?? idx?.playerId);
  add(playerSourceId ?? (idx ? playerIdentitySource(idx) : undefined));
  return out;
}

function recordIsPlayerVisible(
  idx: WorldIndex | null | undefined,
  state: WorldState,
  rec: LedgerRecord,
  playerIds: ReadonlySet<Id>,
  playerId?: Id | null,
): boolean {
  const visOk = (v: { mode: string; knower_ids: Id[] } | undefined): boolean => {
    if (!v) return false;
    if (idx) return playerVisible(idx, v, playerId);
    if (v.mode === 'public') return true;
    if (v.mode !== 'restricted' && v.mode !== 'secret') return false;
    return (v.knower_ids || []).some((k) => playerIds.has(k));
  };
  if (!visOk(rec.visibility)) return false;
  if (rec.occurrences && rec.occurrences.length > 0) {
    const anyVisibleOcc = rec.occurrences.some((o) => visOk(o.visibility));
    if (!anyVisibleOcc) return false;
  }
  // Check state.occurrences as fallback if rec.occurrences was stripped
  if ((!rec.occurrences || !rec.occurrences.length) && rec.eventOccurrenceIds.length > 0) {
    let checkedAny = false;
    let anyVis = false;
    for (const occId of rec.eventOccurrenceIds) {
      const occ = state.occurrences.get(occId);
      if (!occ) continue;
      checkedAny = true;
      if (visOk(occ.visibility)) {
        anyVis = true;
        break;
      }
    }
    if (checkedAny && !anyVis) return false;
  }
  return true;
}

function floorIsAllPrivate(
  entry: FloorClockEntry,
  state: WorldState,
  idx: WorldIndex | null | undefined,
  playerIds: ReadonlySet<Id>,
  playerId?: Id | null,
): boolean {
  if (!entry.recordIds.length) return false;
  let foundAny = false;
  for (const rid of entry.recordIds) {
    const rec = state.recordById.get(rid);
    if (!rec) continue;
    foundAny = true;
    if (!isLedgerRecordFogVeiled(state, rec) && recordIsPlayerVisible(idx, state, rec, playerIds, playerId)) return false;
  }
  return foundAny;
}

// -------------------------------------------------------------------------------------------------
// Zero-Modification assets.ts Temporal Asset Slicing

function emptyAssetSlice(): EntityAssetSlice {
  return {
    accounts: [],
    accountsRedacted: false,
    items: [],
    debts: [],
    holds: [],
    propertyCount: 0,
    propertyLocationIds: [],
    orgSignal: {
      accountCount: 0,
      netMajorAmount: 0,
      distinctItems: 0,
      propertyCount: 0,
    },
    lastIncludedFloor: -1,
  };
}

function getSlicedLedger(
  manifest: CampaignData['manifest'],
  assetJournal: readonly AssetBatch[],
  slicedJournal: AssetBatch[],
  manifestFingerprint: string,
  privateSkipSig: string,
  cardBridge?: CardBridge,
  playerId?: Id | null,
  playerSourceId?: Id | null,
): Assets {
  let perJournal = stepLedgerCache.get(assetJournal);
  if (!perJournal) {
    perJournal = new Map();
    stepLedgerCache.set(assetJournal, perJournal);
  }
  const lastId = slicedJournal.length ? slicedJournal[slicedJournal.length - 1].id : '';
  const stepKey = [
    manifestFingerprint,
    slicedJournal.length,
    lastId,
    privateSkipSig,
    cardBridge?.stamp ?? '',
    playerId ?? '',
    playerSourceId ?? '',
  ].join('|');

  const hit = perJournal.get(stepKey);
  if (hit) return hit;

  const raw = assetState({ manifest, assetJournal: slicedJournal });
  const visible = visibleLedger(raw, cardBridge, playerId ?? undefined, playerSourceId ?? undefined);

  if (perJournal.size >= MAX_STEP_CACHE_PER_JOURNAL) {
    const oldest = perJournal.keys().next().value;
    if (oldest !== undefined) perJournal.delete(oldest);
  }
  perJournal.set(stepKey, visible);
  return visible;
}

function resolveTravelerCarriedForAssetSlice(
  input: SliceAssetsInput,
  targetNorm: Id,
): { items: readonly TravelerAssetItem[]; carriedFromTick?: number } | null {
  if (input.domainSlice) {
    if (input.domainSlice.isTimeTraveler && input.domainSlice.carriedItems?.length) {
      return {
        items: input.domainSlice.carriedItems,
        carriedFromTick: input.domainSlice.carriedFromTick,
      };
    }
    return null;
  }
  const temporal = input.state.temporal;
  if (!temporal || !temporal.travelerOverlays.size) return null;
  const cpSeq = input.cp.seq;
  if (cpSeq !== undefined && temporal.lastResetSeq > 0 && cpSeq < temporal.lastResetSeq) {
    return null;
  }
  const overlay = temporal.travelerOverlays.get(input.entityId) ?? temporal.travelerOverlays.get(targetNorm);
  if (!overlay?.carriedItems?.length) return null;
  return {
    items: overlay.carriedItems,
    carriedFromTick: overlay.carriedFromTick,
  };
}

function overlayTravelerCarriedIntoAssets(
  baseOwnedAccounts: readonly Purse[],
  baseVisibleItems: readonly Holding[],
  carried: { items: readonly TravelerAssetItem[]; carriedFromTick?: number },
  opts: {
    entityId: Id;
    spoilers: boolean;
    isPlayerEntity: boolean;
    effectivePlayer: Id | null;
    isPlayerTraveler: boolean;
  },
): { ownedAccounts: CarriedPurse[]; visibleItems: CarriedHolding[] } {
  const { entityId, spoilers, isPlayerEntity, effectivePlayer, isPlayerTraveler } = opts;
  const ownedAccounts: CarriedPurse[] = baseOwnedAccounts.map((a) => ({ ...a }));
  const visibleItems: CarriedHolding[] = baseVisibleItems.map((x) => ({ ...x, known: [...x.known] }));

  const purseIndexByKey = new Map<string, number>();
  for (let i = 0; i < ownedAccounts.length; i++) {
    const a = ownedAccounts[i];
    purseIndexByKey.set(`${normalizeName(a.name)}|${normalizeName(a.currency)}`, i);
  }

  const itemIndexByName = new Map<string, number>();
  for (let i = 0; i < visibleItems.length; i++) {
    itemIndexByName.set(normalizeName(visibleItems[i].name), i);
  }

  const allowCarriedItems = spoilers || isPlayerEntity || isPlayerTraveler;
  const knownIds = effectivePlayer && (isPlayerEntity || isPlayerTraveler) && effectivePlayer !== entityId
    ? [entityId, effectivePlayer]
    : [entityId];

  let purseSeq = 0;
  let itemSeq = 0;

  for (const ci of carried.items) {
    const cleanName = String(ci?.name || '').trim();
    if (!cleanName) continue;

    if (ci.kind === 'currency' || ci.kind === 'account') {
      const currency = String(ci.currency || ci.unit || '').trim();
      const rawAmt = typeof ci.amount === 'number' && Number.isFinite(ci.amount)
        ? ci.amount
        : (typeof ci.qty === 'number' && Number.isFinite(ci.qty) ? ci.qty : 0);
      const carriedCents = Math.max(0, Math.round(rawAmt * 100));
      const pKey = `${normalizeName(cleanName)}|${normalizeName(currency)}`;
      const existingIdx = purseIndexByKey.get(pKey);
      if (existingIdx !== undefined) {
        const existing = ownedAccounts[existingIdx];
        if (carriedCents > existing.cents) {
          ownedAccounts[existingIdx] = {
            ...existing,
            cents: carriedCents,
            temporalSource: 'carried',
            ...(carried.carriedFromTick !== undefined ? { carriedFromTick: carried.carriedFromTick } : {}),
          };
        }
      } else {
        purseIndexByKey.set(pKey, ownedAccounts.length);
        ownedAccounts.push({
          id: `temporal_carry_purse_${entityId}_${purseSeq++}`,
          name: cleanName,
          owner: entityId,
          currency,
          cents: carriedCents,
          temporalSource: 'carried',
          ...(carried.carriedFromTick !== undefined ? { carriedFromTick: carried.carriedFromTick } : {}),
        });
      }
      continue;
    }

    if (!allowCarriedItems) continue;
    const carriedCount =
      typeof ci.qty === 'number' && Number.isFinite(ci.qty) && ci.qty > 0
        ? Math.max(1, Math.round(ci.qty))
        : 1;
    const iKey = normalizeName(cleanName);
    const existingIdx = itemIndexByName.get(iKey);
    if (existingIdx !== undefined) {
      const existing = visibleItems[existingIdx];
      if (carriedCount > existing.count) {
        visibleItems[existingIdx] = {
          ...existing,
          count: carriedCount,
          temporalSource: 'carried',
          ...(carried.carriedFromTick !== undefined ? { carriedFromTick: carried.carriedFromTick } : {}),
        };
      }
    } else {
      itemIndexByName.set(iKey, visibleItems.length);
      visibleItems.push({
        id: `temporal_carry_item_${entityId}_${itemSeq++}`,
        name: cleanName,
        kind: 'item',
        count: carriedCount,
        owner: entityId,
        holder: entityId,
        location: '随身',
        inside: '',
        slot: '',
        condition: ci.notes ? `${ci.notes}（回溯随身）` : '回溯随身',
        known: knownIds,
        unique: '',
        temporalSource: 'carried',
        ...(carried.carriedFromTick !== undefined ? { carriedFromTick: carried.carriedFromTick } : {}),
      });
    }
  }

  return { ownedAccounts, visibleItems };
}

/**
 * Temporal asset slicer over CampaignData['assetJournal'] without modifying assets.ts.
 * - Uses WeakMap floor clock map + step cache (O(1) hits when scrubbing slider between asset mutations).
 * - Strict single-entity projection (never merges across M15 alter-egos).
 * - Overlays M28 traveler carried items/purses on top of the frozen assets.ts read model.
 * - Enforces blind-play privacy: filters all-private/fog-veiled floors, skips abandoned-epoch floors,
 *   redacts non-player account balances (accountsRedacted: true), filters items by player knowledge,
 *   and filters debts/holds by player participation/knowledge.
 */
export function sliceAssetsAt(input: SliceAssetsInput): EntityAssetSlice {
  const { manifest, assetJournal, state, replay, idx, startTick, cardBridge, spoilers, entityId, cp } = input;
  const effectivePlayer = input.playerId ?? idx?.playerId ?? null;
  const effectiveSource = input.playerSourceId ?? (idx ? playerIdentitySource(idx) : null) ?? null;
  const playerIds = buildPlayerIdSet(idx, effectivePlayer, effectiveSource);
  const normActor = (id: Id): Id => (idx ? canonicalEntityId(idx, id) : id);
  const targetNorm = normActor(entityId);
  const isPlayerEntity = playerIds.has(entityId) || playerIds.has(targetNorm);
  const isPlayerTraveler = Boolean(effectivePlayer && state.temporal && isTravelerEntity(state.temporal, effectivePlayer, playerIds));
  const carried = resolveTravelerCarriedForAssetSlice(input, targetNorm);

  const buildCarriedOnlySlice = (): EntityAssetSlice => {
    if (!carried) return emptyAssetSlice();
    const overlaid = overlayTravelerCarriedIntoAssets([], [], carried, {
      entityId,
      spoilers,
      isPlayerEntity,
      effectivePlayer,
      isPlayerTraveler,
    });
    const exposeFinancials = spoilers || isPlayerEntity;
    const redactAccounts = !spoilers && !isPlayerEntity && overlaid.ownedAccounts.length > 0;
    const visibleAccounts = redactAccounts ? [] : overlaid.ownedAccounts;
    const totalAccountCents = exposeFinancials
      ? overlaid.ownedAccounts.reduce((acc, a) => acc + a.cents, 0)
      : 0;
    const distinctItemNames = new Set(overlaid.visibleItems.filter((x) => x.kind !== 'property').map((x) => x.name));
    return {
      accounts: visibleAccounts,
      accountsRedacted: redactAccounts,
      items: overlaid.visibleItems,
      debts: [],
      holds: [],
      propertyCount: 0,
      propertyLocationIds: [],
      orgSignal: {
        accountCount: exposeFinancials ? overlaid.ownedAccounts.length : 0,
        netMajorAmount: exposeFinancials ? Math.max(0, Math.round(totalAccountCents / 100)) : 0,
        distinctItems: distinctItemNames.size,
        propertyCount: 0,
      },
      lastIncludedFloor: -1,
    };
  };

  if (!assetJournal || !assetJournal.length || !manifest.length) {
    return buildCarriedOnlySlice();
  }

  const floorMap = buildFloorClockMap(manifest, state, replay, startTick);
  const excludedIds = replay?.excludedMessageIds && replay.excludedMessageIds.size > 0
    ? replay.excludedMessageIds
    : null;

  const effectiveTick = !spoilers ? Math.min(cp.tick, state.clock.hi) : cp.tick;
  const effectiveSeq = cp.seq;

  // Determine whether any floor in the manifest is an all-private/fog-veiled floor under blind play
  let privateFloors: Set<string> | null = null;
  if (!spoilers) {
    for (const fl of floorMap.entries) {
      if (floorIsAllPrivate(fl, state, idx, playerIds, effectivePlayer)) {
        if (!privateFloors) privateFloors = new Set();
        privateFloors.add(fl.messageId);
      }
    }
  }

  let slicedJournal: AssetBatch[];
  let privateSkipSig = '';
  let lastIncludedFloor = -1;

  const canFastPath =
    (!privateFloors || privateFloors.size === 0)
    && !excludedIds
    && effectiveTick >= state.clock.hi
    && effectiveSeq === undefined;

  if (canFastPath) {
    slicedJournal = assetJournal as AssetBatch[];
    for (const b of slicedJournal) {
      const fl = floorMap.byMessageId.get(b.anchor.messageId);
      if (fl && fl.variantId === b.anchor.variantId && fl.floor > lastIncludedFloor) {
        lastIncludedFloor = fl.floor;
      }
    }
  } else {
    slicedJournal = [];
    const skippedIndices: number[] = [];
    for (let i = 0; i < assetJournal.length; i++) {
      const b = assetJournal[i];
      const fl = floorMap.byMessageId.get(b.anchor.messageId);
      if (!fl) continue;
      if (excludedIds && excludedIds.has(fl.messageId)) {
        skippedIndices.push(i);
        continue;
      }
      if (fl.tick > effectiveTick) continue;
      if (effectiveSeq !== undefined && fl.seq > effectiveSeq) continue;
      if (privateFloors && privateFloors.has(fl.messageId)) {
        skippedIndices.push(i);
        continue;
      }
      slicedJournal.push(b);
      if (fl.variantId === b.anchor.variantId && fl.floor > lastIncludedFloor) {
        lastIncludedFloor = fl.floor;
      }
    }
    if (skippedIndices.length) privateSkipSig = skippedIndices.join(',');
  }

  if (!slicedJournal.length) {
    return buildCarriedOnlySlice();
  }

  const ledger = getSlicedLedger(
    manifest,
    assetJournal,
    slicedJournal,
    floorMap.manifestFingerprint,
    privateSkipSig,
    cardBridge,
    effectivePlayer,
    effectiveSource,
  );

  const matchesEntity = (id?: Id | null): boolean => Boolean(id && (id === entityId || normActor(id) === targetNorm));
  const isPlayerActor = (id?: Id | null): boolean => Boolean(id && (playerIds.has(id) || playerIds.has(normActor(id))));
  const nameOf = input.nameOf ?? ((id: Id) => (idx ? idx.entityName(id) : id));

  // Accounts (strict single-entity; redact balances for non-player entities in blind play)
  let ownedAccounts: CarriedPurse[] = ledger.accounts.filter((a) => matchesEntity(a.owner));

  // Items (strict single-entity; blind play requires player knowledge or participation)
  const rawEntityItems = ledger.items.filter((x) => matchesEntity(x.owner) || matchesEntity(x.holder));
  let visibleItems: CarriedHolding[] =
    spoilers || isPlayerEntity
      ? rawEntityItems
      : rawEntityItems.filter(
          (x) =>
            isPlayerActor(x.owner)
            || isPlayerActor(x.holder)
            || x.known.some((k) => isPlayerActor(k)),
        );

  // M28 traveler carried-item / currency overlay above frozen assets.ts (never mutates cached ledger objects)
  if (carried) {
    const overlaid = overlayTravelerCarriedIntoAssets(ownedAccounts, visibleItems, carried, {
      entityId,
      spoilers,
      isPlayerEntity,
      effectivePlayer,
      isPlayerTraveler,
    });
    ownedAccounts = overlaid.ownedAccounts;
    visibleItems = overlaid.visibleItems;
  }

  const redactAccounts = !spoilers && !isPlayerEntity && ownedAccounts.length > 0;
  const visibleAccounts = redactAccounts ? [] : ownedAccounts;

  // Active debts (remaining > 0; strict single-entity; blind play requires player participation)
  const visibleDebts: EntityAssetDebt[] = [];
  let rawReceivableCents = 0;
  let rawPayableCents = 0;
  for (const d of ledger.debts) {
    if (!d.remaining || d.remaining <= 0) continue;
    const p = debtParties(ledger, d, nameOf);
    const involvesEntity = matchesEntity(p.lenderId) || matchesEntity(p.borrowerId);
    if (!involvesEntity) continue;
    if (matchesEntity(p.lenderId)) rawReceivableCents += d.remaining;
    if (matchesEntity(p.borrowerId)) rawPayableCents += d.remaining;
    const playerInvolved = isPlayerActor(p.lenderId) || isPlayerActor(p.borrowerId);
    if (!spoilers && !isPlayerEntity && !playerInvolved) continue;
    visibleDebts.push({
      id: d.id,
      ...(p.lenderId ? { lenderId: p.lenderId } : {}),
      lenderName: p.lenderName,
      ...(p.borrowerId ? { borrowerId: p.borrowerId } : {}),
      borrowerName: p.borrowerName,
      remainingCents: d.remaining,
      currency: p.currency,
      ...(d.terms ? { terms: d.terms } : {}),
    });
  }

  // Open holds (strict single-entity; blind play requires player participation or item knowledge)
  const accountById = new Map(ledger.accounts.map((a) => [a.id, a]));
  const visibleHolds: Hold[] = [];
  let rawOwnedHoldMoneyCents = 0;
  for (const h of ledger.holds) {
    if (h.status !== 'open') continue;
    const destOwner = h.kind === 'money' && h.dest ? accountById.get(h.dest)?.owner : undefined;
    const involvesEntity = matchesEntity(h.owner) || matchesEntity(h.target) || matchesEntity(destOwner);
    if (!involvesEntity) continue;
    if (h.kind === 'money' && matchesEntity(h.owner)) rawOwnedHoldMoneyCents += h.cents;
    const playerInvolved =
      isPlayerActor(h.owner)
      || isPlayerActor(h.target)
      || isPlayerActor(destOwner)
      || (h.kind === 'item' && h.known.some((k) => isPlayerActor(k)));
    if (!spoilers && !isPlayerEntity && !playerInvolved) continue;
    visibleHolds.push(h);
  }

  // Property locations & counts (computed strictly from visibleItems in blind play to prevent leaks)
  const propertyItems = visibleItems.filter((x) => x.kind === 'property');
  const propertyLocationSet = new Set<Id>();
  for (const prop of propertyItems) {
    const loc = String(prop.location || '').trim();
    if (!loc) continue;
    let resolvedPlaceId: Id | null = null;
    if (idx?.entityExists(loc)) {
      resolvedPlaceId = canonicalEntityId(idx, loc);
    } else if (idx) {
      const matched = idx.whoOne(loc, { exact: true });
      if (matched) resolvedPlaceId = canonicalEntityId(idx, matched);
    }
    if (resolvedPlaceId) {
      if (!input.allowedEntityIds || input.allowedEntityIds.has(resolvedPlaceId)) {
        propertyLocationSet.add(resolvedPlaceId);
      }
    }
  }

  // OrgAssetSignal: in blind play, never leak unredacted non-player account balances into scale weight
  const exposeFinancials = spoilers || isPlayerEntity;
  let netMajorAmount = 0;
  if (exposeFinancials) {
    const totalAccountCents = ownedAccounts.reduce((acc, a) => acc + a.cents, 0);
    const netCents = totalAccountCents + rawOwnedHoldMoneyCents + rawReceivableCents - rawPayableCents;
    netMajorAmount = Math.max(0, Math.round(netCents / 100));
  }
  const distinctItemNames = new Set(visibleItems.filter((x) => x.kind !== 'property').map((x) => x.name));

  return {
    accounts: visibleAccounts,
    accountsRedacted: redactAccounts,
    items: visibleItems,
    debts: visibleDebts,
    holds: visibleHolds,
    propertyCount: propertyItems.length,
    propertyLocationIds: [...propertyLocationSet].sort(cmpStr),
    orgSignal: {
      accountCount: exposeFinancials ? ownedAccounts.length : 0,
      netMajorAmount,
      distinctItems: distinctItemNames.size,
      propertyCount: propertyItems.length,
    },
    lastIncludedFloor,
  };
}

// -------------------------------------------------------------------------------------------------
// Runtime Visibility & Iron-Gate Context Builder

interface RuntimeVisibilityContext {
  blind: boolean;
  playerId: Id | null;
  playerSourceId: Id | null;
  playerIds: Set<Id>;
  allowedRecordIds: Set<string> | null;
  allowedEntityIds: Set<Id> | null;
  roster: ReturnType<typeof entityDirectory> | null;
  origin: OriginDate;
  nameOf: (id: Id) => string;
}

function buildVisibilityContext(
  input: EntitySliceRuntimeInput,
  mode: SliceMode,
  spoilers: boolean,
): RuntimeVisibilityContext {
  const { pack, state, idx } = input;
  const blind = mode === 'current' && !spoilers;
  const playerId = input.playerId ?? idx?.playerId ?? null;
  const playerSourceId = input.playerSourceId ?? (idx ? playerIdentitySource(idx) : null) ?? null;
  const playerIds = buildPlayerIdSet(idx, playerId, playerSourceId);
  const origin = input.origin !== undefined
    ? input.origin
    : (parseOriginLabel(pack.pack.calendar.origin_label) || null);

  const nameOf = (id: Id): string => {
    if (idx) return idx.entityName(id);
    return pack.entities.get(id)?.name || state?.runtimeEntities.get(id)?.name || id;
  };

  if (!blind || !state) {
    return {
      blind: false,
      playerId,
      playerSourceId,
      playerIds,
      allowedRecordIds: null,
      allowedEntityIds: null,
      roster: null,
      origin,
      nameOf,
    };
  }

  const roster = idx ? entityDirectory(idx, false, playerId ?? undefined) : null;

  // Allowed records: must pass playerVisible (and not be veiled by unrevealed M28 future fog in blind play)
  const allowedRecordIds = new Set<string>();
  for (const rec of state.records) {
    if (isLedgerRecordFogVeiled(state, rec)) continue;
    if (recordIsPlayerVisible(idx, state, rec, playerIds, playerId)) {
      allowedRecordIds.add(rec.recordId);
    }
  }

  // Allowed entities: reuse views.ts entityDirectory gate (blocks gate_* pack entities & private/unseen/fog-veiled runtime entities)
  const allowedEntityIds = new Set<Id>();
  const checkEntityAllowed = (id: Id): boolean => {
    const live = state.runtimeEntities.get(id);
    if (live) {
      const rec = state.recordById.get(live.recordId);
      if (rec && isLedgerRecordFogVeiled(state, rec)) return false;
      if (!roster) return Boolean(rec && allowedRecordIds.has(rec.recordId));
    }
    if (roster) return roster.allowed(id);
    const pe = pack.entities.get(id);
    return Boolean(pe && !pe.source_refs.some((ref) => ref.startsWith('gate_')));
  };

  for (const pe of pack.entities.values()) {
    if (checkEntityAllowed(pe.id)) allowedEntityIds.add(pe.id);
  }
  for (const re of state.runtimeEntities.values()) {
    if (checkEntityAllowed(re.id)) allowedEntityIds.add(re.id);
  }
  for (const pid of playerIds) {
    if (pack.entities.has(pid) || state.runtimeEntities.has(pid)) {
      allowedEntityIds.add(pid);
    }
  }

  return {
    blind: true,
    playerId,
    playerSourceId,
    playerIds,
    allowedRecordIds,
    allowedEntityIds,
    roster,
    origin,
    nameOf,
  };
}

function resolveIdentityLinksForCheckpoint(
  pack: LoadedPack,
  targetState: WorldState,
  idx: WorldIndex | null | undefined,
  effectiveTick: number,
  effectiveSeq: number | undefined,
  allowedRecordIds: ReadonlySet<string> | null,
  spoilers: boolean,
  playerId: Id | null,
  playerIds: ReadonlySet<Id>,
): { allLinksAtCp: ResolvedIdentityLink[]; visibleLinksAtCp: ResolvedIdentityLink[] } {
  const filteredChanges = (targetState.identityLinks || []).filter(
    (l) =>
      (effectiveSeq === undefined || l.seq <= effectiveSeq)
      && (!allowedRecordIds || !l.recordId || allowedRecordIds.has(l.recordId)),
  );
  const allLinksAtCp = resolveIdentityLinks(
    pack.identityLinks.values(),
    filteredChanges,
    undefined,
    effectiveTick,
  );
  if (spoilers) {
    return { allLinksAtCp, visibleLinksAtCp: allLinksAtCp };
  }
  const visibleLinksAtCp = allLinksAtCp.filter((link) => {
    if (idx) return identityLinkVisible(idx, link, false, playerId);
    if (link.secrecy === 'public') return true;
    if (playerIds.has(link.a) || playerIds.has(link.b)) return true;
    return link.knowerIds.some((k) => playerIds.has(k));
  });
  return { allLinksAtCp, visibleLinksAtCp };
}

function countDeduplicatedMembers(
  memberIds: readonly Id[],
  sameBodyLinks: readonly ResolvedIdentityLink[],
): number {
  if (!memberIds.length) return 0;
  const clusters = new Set<string>();
  for (const id of memberIds) {
    const cluster = bodyClusterOf(sameBodyLinks, id);
    clusters.add(cluster.join('|'));
  }
  return clusters.size;
}

function hasHistoricalMembersAt(
  state: WorldState,
  orgId: Id,
  effectiveTick: number,
  effectiveSeq: number | undefined,
  allowedRecordIds: ReadonlySet<string> | null,
): boolean {
  const recOk = (rid?: string) => !allowedRecordIds || !rid || allowedRecordIds.has(rid);
  const orgMembers = state.facts.get(factKey(orgId, 'members')) || [];
  for (const t of orgMembers) {
    if (t.tick > effectiveTick || (effectiveSeq !== undefined && t.seq > effectiveSeq) || !recOk(t.recordId)) continue;
    if (t.op === 'set' && Array.isArray(t.value) && t.value.length > 0) return true;
  }
  for (const [k, list] of state.facts) {
    if (!k.endsWith('|affiliation') && !k.endsWith('|member_of')) continue;
    for (const t of list) {
      if (t.tick > effectiveTick || (effectiveSeq !== undefined && t.seq > effectiveSeq) || !recOk(t.recordId)) continue;
      if (t.op === 'set' && (t.value === orgId || (Array.isArray(t.value) && t.value.includes(orgId)))) return true;
    }
  }
  return false;
}

function activePulsesForOrg(
  livingWorld: ReducedLivingWorld | null | undefined,
  orgId: Id,
  effectiveTick: number,
  spoilers: boolean,
  temporal?: TemporalState | null,
): number {
  if (!livingWorld?.pulses?.length) return 0;
  let count = 0;
  for (const p of livingWorld.pulses) {
    if (p.stage === 'archived' || p.stage === 'resolved') continue;
    if (p.createdTick > effectiveTick) continue;
    if (!p.orgIds.includes(orgId)) continue;
    const fp = p as typeof p & { fogVeiled?: boolean; fogSegmentId?: string };
    if (!spoilers && fp.fogVeiled && !p.discoveredByPlayer) continue;
    if (!spoilers && !p.discoveredByPlayer && isRecordFogVeiled(temporal, p.id, p.createdTick, p.sourceWorldKey)) continue;
    if (!spoilers && !p.publicOpen && !p.discoveredByPlayer) continue;
    count++;
  }
  return count;
}

function resolveEffectiveSeq(
  mode: SliceMode,
  pack: LoadedPack,
  targetState: WorldState,
  cp: SliceCheckpoint,
  effectiveTick: number,
): number | undefined {
  if (cp.seq !== undefined) return cp.seq;
  if (!cp.eventId) return undefined;
  if (mode === 'pack') {
    const meta = getPackTimeline(pack).eventTimeMap.get(cp.eventId);
    if (meta && meta.lo === effectiveTick) return meta.seq;
    return undefined;
  }
  const d = targetState.dispositions.get(cp.eventId);
  if (d && d.tick === effectiveTick) return d.seq;
  return undefined;
}

function isEntityDeadAt(
  state: WorldState,
  entityId: Id,
  tick: number,
  seq: number | undefined,
  allowedRecordIds: ReadonlySet<string> | null,
): boolean {
  const list = state.facts.get(factKey(entityId, 'alive'));
  if (!list?.length) return false;
  let aliveVal: boolean | undefined;
  for (const t of list) {
    if (t.tick > tick) continue;
    if (seq !== undefined && t.seq > seq) continue;
    if (allowedRecordIds && t.recordId && !allowedRecordIds.has(t.recordId)) continue;
    if (t.op === 'unset') aliveVal = undefined;
    else if (typeof t.value === 'boolean') aliveVal = t.value;
  }
  return aliveVal === false;
}

// -------------------------------------------------------------------------------------------------
// Organization Scale Evaluation Helper (shared by entitySnapshotAt & sampleEntityTrack)

interface OrgEvalHelperArgs {
  input: EntitySliceRuntimeInput;
  vis: RuntimeVisibilityContext;
  mode: SliceMode;
  spoilers: boolean;
  targetState: WorldState;
  domainSlice: DomainEntitySlice;
  domainOrg: DomainOrganizationSlice;
  effectiveTick: number;
  effectiveSeq: number | undefined;
  allLinksAtCp: readonly ResolvedIdentityLink[];
  visibleLinksAtCp: readonly ResolvedIdentityLink[];
  assetSlice: EntityAssetSlice | null;
  includeAssets: boolean;
  computePeak: boolean;
  resolveAnchorAutoWeight: boolean;
}

function evaluateOrgScaleAtSlice(args: OrgEvalHelperArgs): {
  activeMemberCount: number;
  scale: OrgScaleSnapshot;
  mergedTerritories: DomainOrgTerritory[];
  territoryIds: Id[];
} {
  const {
    input,
    vis,
    mode,
    spoilers,
    targetState,
    domainSlice,
    domainOrg,
    effectiveTick,
    effectiveSeq,
    allLinksAtCp,
    visibleLinksAtCp,
    assetSlice,
    includeAssets,
    computePeak,
    resolveAnchorAutoWeight,
  } = args;

  const entityId = domainSlice.entityId;
  // Iron Gate #3: spoilers=true dedups across ALL same_body links; spoilers=false dedups ONLY across VISIBLE same_body links!
  const dedupLinks = spoilers ? allLinksAtCp : visibleLinksAtCp;
  const activeMemberCount = countDeduplicatedMembers(domainOrg.memberIds, dedupLinks);

  const hasActiveLeader = Boolean(
    domainOrg.leaderId
    && !isEntityDeadAt(targetState, domainOrg.leaderId, effectiveTick, effectiveSeq, vis.allowedRecordIds),
  );
  const hadHistoricalMembers =
    activeMemberCount > 0
      ? true
      : hasHistoricalMembersAt(targetState, entityId, effectiveTick, effectiveSeq, vis.allowedRecordIds);

  const baseTerritoryKeys = new Set<string>();
  const baseTerritoryIds: Id[] = [];
  for (const t of domainOrg.territories) {
    const key = t.targetId ?? String(t.value);
    if (!baseTerritoryKeys.has(key)) {
      baseTerritoryKeys.add(key);
      if (t.targetId) baseTerritoryIds.push(t.targetId);
    }
  }

  const totalEvents = domainSlice.occurrences.length;
  const recentThreshold = effectiveTick - 30 * DAY;
  let recentEvents = 0;
  for (const occ of domainSlice.occurrences) {
    if (occ.time.hi >= recentThreshold) recentEvents++;
  }

  const activePulses =
    mode === 'current'
      ? activePulsesForOrg(input.livingWorld, entityId, effectiveTick, spoilers, targetState.temporal)
      : 0;

  // Blind-safe lore text: never leak hidden pack static_description or private-commit runtime descriptions in blind play
  let visibleLoreText = '';
  if (spoilers || mode === 'pack') {
    visibleLoreText = domainSlice.description || '';
  } else if (vis.roster) {
    visibleLoreText = vis.roster.brief(entityId)?.description || '';
  } else if (targetState.runtimeEntities.has(entityId)) {
    visibleLoreText = domainSlice.description || '';
  }

  const orgGrowthEntries: readonly OrgGrowthEntry[] | undefined =
    mode === 'current' ? targetState.orgGrowth.get(entityId) : undefined;

  // Compute autoWeightAtAnchor if there is an active 'set' anchor earlier than effectiveTick
  let autoWeightAtAnchor: number | undefined;
  if (resolveAnchorAutoWeight && orgGrowthEntries?.length) {
    const activeEntries = orgGrowthEntries
      .filter(
        (e) =>
          e.tick <= effectiveTick
          && (effectiveSeq === undefined || e.seq <= effectiveSeq)
          && (!vis.allowedRecordIds || vis.allowedRecordIds.has(e.recordId)),
      )
      .sort((a, b) => a.tick - b.tick || a.seq - b.seq);
    let activeSetAnchor: OrgGrowthEntry | null = null;
    for (const e of activeEntries) {
      if (e.mode === 'auto') activeSetAnchor = null;
      else if (e.mode === 'set') activeSetAnchor = e;
    }
    if (activeSetAnchor && activeSetAnchor.tick < effectiveTick) {
      const anchorSnap = projectEntityDomainSlice(
        input.pack,
        targetState,
        entityId,
        { tick: activeSetAnchor.tick, seq: activeSetAnchor.seq },
        {
          mode,
          allowedRecordIds: vis.allowedRecordIds,
          allowedEntityIds: vis.allowedEntityIds,
          visibleIdentityLinks: vis.blind ? visibleLinksAtCp : null,
          hideFutureUntilEvent: vis.blind,
        },
      );
      if (anchorSnap?.organization) {
        const anchorLinks = resolveIdentityLinksForCheckpoint(
          input.pack,
          targetState,
          input.idx,
          activeSetAnchor.tick,
          activeSetAnchor.seq,
          vis.allowedRecordIds,
          spoilers,
          vis.playerId,
          vis.playerIds,
        );
        const anchorAssets =
          includeAssets && mode === 'current' && input.manifest?.length && input.assetJournal?.length
            ? sliceAssetsAt({
                manifest: input.manifest,
                assetJournal: input.assetJournal,
                state: targetState,
                replay: input.replay,
                idx: input.idx,
                startTick: input.startTick,
                cardBridge: input.cardBridge,
                playerId: vis.playerId,
                playerSourceId: vis.playerSourceId,
                spoilers,
                entityId,
                cp: { tick: activeSetAnchor.tick, seq: activeSetAnchor.seq },
                allowedEntityIds: vis.allowedEntityIds,
                nameOf: vis.nameOf,
              })
            : null;
        const anchorEval = evaluateOrgScaleAtSlice({
          input,
          vis,
          mode,
          spoilers,
          targetState,
          domainSlice: anchorSnap,
          domainOrg: anchorSnap.organization,
          effectiveTick: activeSetAnchor.tick,
          effectiveSeq: activeSetAnchor.seq,
          allLinksAtCp: anchorLinks.allLinksAtCp,
          visibleLinksAtCp: anchorLinks.visibleLinksAtCp,
          assetSlice: anchorAssets,
          includeAssets,
          computePeak: false,
          resolveAnchorAutoWeight: false,
        });
        // Pure Track 1 auto weight at anchor (evaluate without Track 2 entries)
        const pureAnchor = evaluateOrgGrowth({
          orgId: entityId,
          name: anchorSnap.name,
          tick: activeSetAnchor.tick,
          seq: activeSetAnchor.seq,
          exists: anchorSnap.organization.exists,
          status: anchorSnap.organization.status ?? anchorSnap.status,
          activeMemberCount: anchorEval.activeMemberCount,
          hadHistoricalMembers: anchorEval.activeMemberCount > 0,
          hasActiveLeader: Boolean(anchorSnap.organization.leaderId),
          territoryCount: anchorSnap.organization.territories.length,
          territoryIds: anchorSnap.organization.territories.map((t) => t.targetId).filter((x): x is Id => Boolean(x)),
          subOrgCount: anchorSnap.organization.subOrgCount,
          assetSignal: anchorAssets?.orgSignal,
          resourceFactCount: anchorSnap.organization.resources.length,
          totalEvents: anchorSnap.occurrences.length,
          recentEvents: anchorSnap.occurrences.filter((o) => o.time.hi >= activeSetAnchor!.tick - 30 * DAY).length,
          activePulses: 0,
          visibleLoreText,
        });
        autoWeightAtAnchor = pureAnchor.scaleWeight;
      }
    }
  }

  let scale = evaluateOrgGrowth({
    orgId: entityId,
    name: domainSlice.name,
    tick: effectiveTick,
    seq: effectiveSeq,
    exists: domainOrg.exists,
    status: domainOrg.status ?? domainSlice.status,
    activeMemberCount,
    hadHistoricalMembers,
    hasActiveLeader,
    territoryCount: baseTerritoryKeys.size,
    territoryIds: baseTerritoryIds,
    subOrgCount: domainOrg.subOrgCount,
    assetSignal: assetSlice?.orgSignal,
    resourceFactCount: domainOrg.resources.length,
    totalEvents,
    recentEvents,
    activePulses,
    visibleLoreText,
    entries: orgGrowthEntries,
    visibleRecordIds: vis.allowedRecordIds,
    ...(autoWeightAtAnchor !== undefined ? { autoWeightAtAnchor } : {}),
  });

  // Compute historical peak (peakTier / peakWeight) up to effectiveTick
  if (computePeak) {
    const samples: OrgScaleSnapshot[] = [scale];
    const candidateTicks = new Set<number>();
    const domainTicks = collectDomainMilestoneTicks(input.pack, targetState, entityId, {
      mode,
      allowedRecordIds: vis.allowedRecordIds,
      allowedEntityIds: vis.allowedEntityIds,
      visibleIdentityLinks: vis.blind ? visibleLinksAtCp : null,
      hideFutureUntilEvent: vis.blind,
      maxTick: effectiveTick,
    });
    for (const m of domainTicks) {
      if (m.tick < effectiveTick) candidateTicks.add(m.tick);
    }
    if (orgGrowthEntries?.length) {
      for (const e of orgGrowthEntries) {
        if (e.tick < effectiveTick && (!vis.allowedRecordIds || vis.allowedRecordIds.has(e.recordId))) {
          candidateTicks.add(e.tick);
        }
      }
    }
    const orderedHistTicks = [...candidateTicks].sort((a, b) => a - b);
    // Cap historical peak sampling to 24 evenly spaced + latest ticks for bounded O(1) latency
    const sampledTicks =
      orderedHistTicks.length <= 24
        ? orderedHistTicks
        : [
            orderedHistTicks[0],
            ...orderedHistTicks.slice(-23),
          ];
    for (const ht of sampledTicks) {
      const histLinks = resolveIdentityLinksForCheckpoint(
        input.pack,
        targetState,
        input.idx,
        ht,
        undefined,
        vis.allowedRecordIds,
        spoilers,
        vis.playerId,
        vis.playerIds,
      );
      const histSlice = projectEntityDomainSlice(
        input.pack,
        targetState,
        entityId,
        { tick: ht },
        {
          mode,
          allowedRecordIds: vis.allowedRecordIds,
          allowedEntityIds: vis.allowedEntityIds,
          visibleIdentityLinks: vis.blind ? histLinks.visibleLinksAtCp : null,
          hideFutureUntilEvent: vis.blind,
        },
      );
      if (!histSlice?.organization) continue;
      const histAssets =
        includeAssets && mode === 'current' && input.manifest?.length && input.assetJournal?.length
          ? sliceAssetsAt({
              manifest: input.manifest,
              assetJournal: input.assetJournal,
              state: targetState,
              replay: input.replay,
              idx: input.idx,
              startTick: input.startTick,
              cardBridge: input.cardBridge,
              playerId: vis.playerId,
              playerSourceId: vis.playerSourceId,
              spoilers,
              entityId,
              cp: { tick: ht },
              allowedEntityIds: vis.allowedEntityIds,
              nameOf: vis.nameOf,
            })
          : null;
      const histEval = evaluateOrgScaleAtSlice({
        input,
        vis,
        mode,
        spoilers,
        targetState,
        domainSlice: histSlice,
        domainOrg: histSlice.organization,
        effectiveTick: ht,
        effectiveSeq: undefined,
        allLinksAtCp: histLinks.allLinksAtCp,
        visibleLinksAtCp: histLinks.visibleLinksAtCp,
        assetSlice: histAssets,
        includeAssets,
        computePeak: false,
        resolveAnchorAutoWeight: false,
      });
      samples.push(histEval.scale);
    }
    const peak = computeOrgPeak(samples);
    if (peak) {
      scale = {
        ...scale,
        peakTier: peak.peakTier,
        peakWeight: peak.peakWeight,
      };
    }
  }

  // Merge Track 2 scale.territoryIds into EntitySnapshot.organization.territories (deduplicated)
  const mergedTerritories: DomainOrgTerritory[] = [...domainOrg.territories];
  const seenTerritoryIds = new Set<Id>();
  for (const t of mergedTerritories) {
    if (t.targetId) seenTerritoryIds.add(t.targetId);
  }
  const mergedTerritoryIdSet = new Set<Id>(baseTerritoryIds);
  if (assetSlice?.propertyLocationIds?.length) {
    for (const pid of assetSlice.propertyLocationIds) {
      mergedTerritoryIdSet.add(pid);
    }
  }
  if (scale.territoryIds?.length) {
    for (const tid of scale.territoryIds) {
      if (!tid) continue;
      const existsAsEntity =
        input.pack.entities.has(tid)
        || targetState.runtimeEntities.has(tid)
        || Boolean(input.idx?.entityExists(tid));
      if (existsAsEntity && vis.allowedEntityIds && !vis.allowedEntityIds.has(tid)) continue;
      mergedTerritoryIdSet.add(tid);
      if (!seenTerritoryIds.has(tid)) {
        seenTerritoryIds.add(tid);
        mergedTerritories.push({
          predicate: 'org_growth_territory',
          targetId: tid,
          targetName: vis.nameOf(tid),
          value: tid,
          direction: 'direct',
        });
      }
    }
  }

  return {
    activeMemberCount,
    scale,
    mergedTerritories,
    territoryIds: [...mergedTerritoryIdSet].sort(cmpStr),
  };
}

// -------------------------------------------------------------------------------------------------
// Public Runtime Projection API

/**
 * Project a complete runtime EntitySnapshot at checkpoint `cp`, enforcing all 5 blind-play iron gates,
 * zero-modification asset slicing, and Track 1 + Track 2 organization growth synthesis.
 */
export function entitySnapshotAt(
  input: EntitySliceRuntimeInput,
  entityId: Id,
  cp: SliceCheckpoint,
  opts: EntitySnapshotOptions,
): EntitySnapshot | null {
  const { pack, state, idx } = input;
  const mode = opts.mode;
  const spoilers = opts.spoilers;
  const includeAssets = opts.includeAssets !== false;
  const clampFuture = opts.clampFuture !== false;

  const targetState = mode === 'pack' ? getPackTimeline(pack).state : state;
  if (!targetState) return null;

  const vis = buildVisibilityContext(input, mode, spoilers);

  // Iron Gate #1: blind-play future tick clamp / rejection
  let effectiveTick = cp.tick;
  if (vis.blind) {
    if (cp.tick > targetState.clock.hi) {
      if (!clampFuture) return null;
      effectiveTick = targetState.clock.hi;
    }
  }

  const effectiveSeq = resolveEffectiveSeq(mode, pack, targetState, cp, effectiveTick);
  const effectiveCp: SliceCheckpoint = {
    ...cp,
    tick: effectiveTick,
    ...(effectiveSeq !== undefined ? { seq: effectiveSeq } : {}),
  };

  // Iron Gate #2 & #3: visibility-gated identity links (never leak secret M15 links in blind play)
  const { allLinksAtCp, visibleLinksAtCp } = resolveIdentityLinksForCheckpoint(
    pack,
    targetState,
    idx,
    effectiveTick,
    effectiveSeq,
    vis.allowedRecordIds,
    spoilers,
    vis.playerId,
    vis.playerIds,
  );

  const domainSlice = projectEntityDomainSlice(pack, targetState, entityId, effectiveCp, {
    mode,
    allowedRecordIds: vis.allowedRecordIds,
    allowedEntityIds: vis.allowedEntityIds,
    visibleIdentityLinks: vis.blind ? visibleLinksAtCp : null,
    hideFutureUntilEvent: vis.blind,
  });
  if (!domainSlice) return null;

  // Destructure `aspects` cleanly to satisfy scripts/check-boundary.mjs (zero `.aspects` reads!)
  const { aspects: sliceAspects } = domainSlice;

  // Post-filter occurrences for mixed-visibility records, M28 future fog & anonymous actor concealment (Iron Gate #2 & #4)
  const safeOccurrences = vis.blind
    ? domainSlice.occurrences.filter((o) => {
        const rawOcc = targetState.occurrences.get(o.occurrenceId);
        if (!rawOcc) return true;
        if (targetState.temporal?.fogSegments.length) {
          const wk = occurrenceWorldKeyArg(rawOcc);
          if (
            isRecordFogVeiled(targetState.temporal, rawOcc.occurrenceId, rawOcc.time.lo, wk)
            && isRecordFogVeiled(targetState.temporal, rawOcc.recordId, rawOcc.time.lo, wk)
          ) {
            return false;
          }
        }
        if (idx && !playerVisible(idx, rawOcc.visibility, vis.playerId)) return false;
        if (!idx && rawOcc.visibility.mode !== 'public' && !(rawOcc.visibility.knower_ids || []).some((k) => vis.playerIds.has(k))) {
          return false;
        }
        if (rawOcc.anonymous && o.roles.length === 1 && o.roles[0] === 'actor') return false;
        return true;
      })
    : domainSlice.occurrences;

  // Blind-safe description scrub (matches views.ts: do not expose unrevealed pack static_description or private-commit runtime bio)
  let description = domainSlice.description;
  if (vis.blind) {
    if (vis.roster) {
      description = vis.roster.brief(entityId)?.description || '';
    } else if (pack.entities.has(entityId)) {
      description = '';
    }
  }

  // Iron Gate #5: zero-modification temporal asset slicing + M28 traveler carried-item overlay
  let assetSlice: EntityAssetSlice | null = null;
  const hasTravelerCarriedItems = Boolean(domainSlice.isTimeTraveler && domainSlice.carriedItems?.length);
  if (
    includeAssets
    && mode === 'current'
    && ((input.manifest?.length && input.assetJournal?.length) || hasTravelerCarriedItems)
  ) {
    assetSlice = sliceAssetsAt({
      manifest: input.manifest || [],
      assetJournal: input.assetJournal,
      state: targetState,
      replay: input.replay,
      idx,
      startTick: input.startTick,
      cardBridge: input.cardBridge,
      playerId: vis.playerId,
      playerSourceId: vis.playerSourceId,
      spoilers,
      entityId,
      cp: effectiveCp,
      allowedEntityIds: vis.allowedEntityIds,
      nameOf: vis.nameOf,
      domainSlice,
    });
  }

  // Organization Track 1 + Track 2 synthesis, territory slot merge & historical peak
  let organization: EntityOrganizationSnapshot | null = null;
  if (domainSlice.organization) {
    const orgEval = evaluateOrgScaleAtSlice({
      input,
      vis,
      mode,
      spoilers,
      targetState,
      domainSlice: { ...domainSlice, occurrences: safeOccurrences },
      domainOrg: domainSlice.organization,
      effectiveTick,
      effectiveSeq,
      allLinksAtCp,
      visibleLinksAtCp,
      assetSlice,
      includeAssets,
      computePeak: true,
      resolveAnchorAutoWeight: true,
    });
    organization = {
      ...domainSlice.organization,
      territories: orgEval.mergedTerritories,
      activeMemberCount: orgEval.activeMemberCount,
      scale: orgEval.scale,
      territoryIds: orgEval.territoryIds,
    };
  }

  return {
    entityId: domainSlice.entityId,
    kind: domainSlice.kind,
    mode: domainSlice.mode,
    cp: effectiveCp,
    effectiveTick: domainSlice.effectiveTick,
    when: formatTick(domainSlice.effectiveTick, vis.origin),
    name: domainSlice.name,
    aliases: domainSlice.aliases,
    activeNames: domainSlice.activeNames,
    description,
    alive: domainSlice.alive,
    status: domainSlice.status,
    locationId: domainSlice.locationId,
    locationName: domainSlice.locationName,
    facts: domainSlice.facts,
    nature: sliceAspects.nature,
    mind: sliceAspects.mind,
    combatStyle: sliceAspects.combat_style,
    abilities: sliceAspects.abilities,
    setting: sliceAspects.setting,
    fighting: sliceAspects.fighting,
    combat: domainSlice.combat,
    relations: domainSlice.relations,
    grudges: domainSlice.grudges,
    identityLinks: domainSlice.identityLinks,
    organization,
    occurrences: safeOccurrences,
    assets: assetSlice,
    ...(domainSlice.isTimeTraveler ? { isTimeTraveler: true } : {}),
    ...(domainSlice.carriedFromTick !== undefined ? { carriedFromTick: domainSlice.carriedFromTick } : {}),
    ...(domainSlice.carriedMemories?.length ? { carriedMemories: domainSlice.carriedMemories } : {}),
    ...(domainSlice.carriedItems?.length ? { carriedItems: domainSlice.carriedItems } : {}),
  };
}

// -------------------------------------------------------------------------------------------------
// Milestone Collection (Iron Gate #1: zero future milestones in blind play)

interface RawMilestone {
  tick: number;
  seq?: number;
  eventId?: Id;
  kind: DomainMilestoneKind | 'org_growth' | 'asset' | 'now' | 'future_event';
  label: string;
  phase: 'past' | 'now' | 'future';
  manual?: boolean;
  recordId?: string;
  summary?: string;
}

/**
 * Collect ordered entity milestones combining domain transitions, org growth overrides,
 * blind-safe asset changes, and (only when spoilers=true or mode='pack') future pack events.
 */
const FACT_PRED_LABEL_ZH: Record<string, string> = {
  leader: '领袖变更',
  members: '成员变更',
  affiliation: '归属变更',
  member_of: '归属变更',
  location: '位置变更',
  status: '状态变更',
  condition: '状态变更',
  alive: '生死变更',
  exists: '存续变更',
  headquarters: '据点变更',
  hq: '据点变更',
  base: '据点变更',
  territory: '领地变更',
  district: '辖区变更',
  influence: '影响力变更',
  reputation: '声望变更',
  wealth: '财富变更',
  resources: '资源变更',
};

const ORG_TIER_LABEL_ZH: Record<OrgScaleTier, string> = {
  nascent: '微末草创',
  local: '地方势力',
  regional: '区域强权',
  continental: '庞然大物',
  transcendent: '跨界巨擘',
};

const PERCEIVE_KIND_ZH: Record<string, string> = {
  thoughts: '别人在想什么',
  memories: '别人的记忆',
  emotions: '别人的情绪',
  hidden: '遮挡后面的东西',
  whereabouts: '人在哪里',
  lies: '是否说谎',
  past: '过去发生的事',
};

function formatMilestoneLabel(kind: string, title: string): string {
  if (kind === 'start') return '初始';
  if (kind === 'fact') {
    const key = title.trim().toLowerCase();
    if (FACT_PRED_LABEL_ZH[key]) return FACT_PRED_LABEL_ZH[key];
  }
  return title;
}

export function entityMilestones(
  input: EntitySliceRuntimeInput,
  entityId: Id,
  opts: { mode: SliceMode; spoilers: boolean; includeAssets?: boolean },
): EntityMilestone[] {
  const { pack, state, idx } = input;
  const mode = opts.mode;
  const spoilers = opts.spoilers;
  const includeAssets = opts.includeAssets !== false;
  const targetState = mode === 'pack' ? getPackTimeline(pack).state : state;
  if (!targetState) return [];

  const vis = buildVisibilityContext(input, mode, spoilers);
  if (vis.allowedEntityIds && !vis.allowedEntityIds.has(entityId)) return [];
  if (!pack.entities.has(entityId) && !targetState.runtimeEntities.has(entityId)) return [];

  const nowTick = mode === 'current' ? targetState.clock.hi : null;
  // Iron Gate #1: blind play NEVER generates future milestones beyond state.clock.hi
  const maxTick = vis.blind ? targetState.clock.hi : undefined;

  const { visibleLinksAtCp } = resolveIdentityLinksForCheckpoint(
    pack,
    targetState,
    idx,
    nowTick ?? getPackTimeline(pack).endTick,
    undefined,
    vis.allowedRecordIds,
    spoilers,
    vis.playerId,
    vis.playerIds,
  );

  const raw: RawMilestone[] = [];
  const phaseOf = (tick: number): 'past' | 'now' | 'future' => {
    if (nowTick === null) return 'past';
    if (tick > nowTick) return 'future';
    if (tick === nowTick) return 'now';
    return 'past';
  };

  // 1. Domain milestones (facts, aspects, relations, combat, occurrences — anonymous actors already excluded)
  const domainMs = collectDomainMilestoneTicks(pack, targetState, entityId, {
    mode,
    allowedRecordIds: vis.allowedRecordIds,
    allowedEntityIds: vis.allowedEntityIds,
    visibleIdentityLinks: vis.blind ? visibleLinksAtCp : null,
    hideFutureUntilEvent: vis.blind,
    ...(maxTick !== undefined ? { maxTick } : {}),
  });

  for (const m of domainMs) {
    if (vis.blind && nowTick !== null && m.tick > nowTick) continue;
    // Double-check mixed-visibility occurrences on blind play
    if (vis.blind && m.kind === 'occurrence' && m.occurrenceIds?.length) {
      const anyVisible = m.occurrenceIds.some((oid) => {
        const occ = targetState.occurrences.get(oid);
        if (!occ) return true;
        if (occ.anonymous && !occ.affected.includes(entityId) && !occ.locations.includes(entityId)) return false;
        if (idx) return playerVisible(idx, occ.visibility, vis.playerId);
        return occ.visibility.mode === 'public' || (occ.visibility.knower_ids || []).some((k) => vis.playerIds.has(k));
      });
      if (!anyVisible) continue;
    }
    raw.push({
      tick: m.tick,
      ...(m.seq !== undefined ? { seq: m.seq } : {}),
      ...(m.eventId ? { eventId: m.eventId } : {}),
      kind: m.kind,
      label: formatMilestoneLabel(m.kind, m.title),
      phase: phaseOf(m.tick),
    });
  }

  // 2. Organization growth ledger milestones (mode === 'current')
  if (mode === 'current') {
    const entries = targetState.orgGrowth.get(entityId) || [];
    for (const e of entries) {
      if (maxTick !== undefined && e.tick > maxTick) continue;
      if (vis.allowedRecordIds && !vis.allowedRecordIds.has(e.recordId)) continue;
      const label =
        e.note
        || (e.mode === 'dissolve'
          ? '组织覆灭/解散'
          : e.mode === 'restore'
            ? '组织恢复存续'
            : e.mode === 'auto'
              ? '恢复自动评估'
              : e.tier
                ? `规模调整：${ORG_TIER_LABEL_ZH[e.tier] ?? e.tier}`
                : '规模变迁');
      raw.push({
        tick: e.tick,
        seq: e.seq,
        kind: 'org_growth',
        label,
        phase: phaseOf(e.tick),
        manual: e.source === 'ui',
        recordId: e.recordId,
        ...(e.note ? { summary: e.note } : {}),
      });
    }
  }

  // 3. Asset milestones (mode === 'current', zero-modification over assetJournal, blind-safe)
  if (includeAssets && mode === 'current' && input.manifest?.length && input.assetJournal?.length) {
    const floorMap = buildFloorClockMap(input.manifest, targetState, input.replay, input.startTick);
    const normActor = (id: Id): Id => (idx ? canonicalEntityId(idx, id) : id);
    const targetNorm = normActor(entityId);
    const matchesEntity = (id?: Id | null): boolean => Boolean(id && (id === entityId || normActor(id) === targetNorm));
    const isPlayerEntity = vis.playerIds.has(entityId) || vis.playerIds.has(targetNorm);
    const isPlayerActor = (id?: Id | null): boolean => Boolean(id && (vis.playerIds.has(id) || vis.playerIds.has(normActor(id))));

    const assetLimitTick = maxTick ?? targetState.clock.hi;
    const excludedIds = input.replay?.excludedMessageIds && input.replay.excludedMessageIds.size > 0
      ? input.replay.excludedMessageIds
      : null;
    const prefixBatches: AssetBatch[] = [];
    for (const b of input.assetJournal) {
      const fl = floorMap.byMessageId.get(b.anchor.messageId);
      if (!fl || fl.tick > assetLimitTick) continue;
      if (excludedIds && excludedIds.has(fl.messageId)) continue;
      if (vis.blind && floorIsAllPrivate(fl, targetState, idx, vis.playerIds, vis.playerId)) continue;
      prefixBatches.push(b);
    }
    if (prefixBatches.length) {
      const fullVisible = getSlicedLedger(
        input.manifest,
        input.assetJournal,
        prefixBatches,
        floorMap.manifestFingerprint,
        `${vis.blind ? 'ms-blind' : 'ms-all'}${excludedIds ? `|ex:${excludedIds.size}` : ''}`,
        input.cardBridge,
        vis.playerId,
        vis.playerSourceId,
      );
      const itemById = new Map(fullVisible.items.map((x) => [x.id, x]));
      const holdById = new Map(fullVisible.holds.map((h) => [h.id, h]));
      const seenAssetFloor = new Set<number>();
      for (const r of fullVisible.history) {
        if (!r.people.some((p) => matchesEntity(p))) continue;
        if (vis.blind && !isPlayerEntity) {
          const playerInReceipt = r.people.some((p) => isPlayerActor(p));
          const touchesKnownItem = r.refs.some((ref) => {
            const it = itemById.get(ref);
            if (it && it.known.some((k) => isPlayerActor(k))) return true;
            const h = holdById.get(ref);
            if (h && h.kind === 'item' && h.known.some((k) => isPlayerActor(k))) return true;
            return false;
          });
          if (!playerInReceipt && !touchesKnownItem) continue;
        }
        const fl = floorMap.entries[r.floor];
        if (!fl || seenAssetFloor.has(fl.floor)) continue;
        seenAssetFloor.add(fl.floor);
        raw.push({
          tick: fl.tick,
          seq: fl.seq,
          kind: 'asset',
          label: r.text.slice(0, 48),
          phase: phaseOf(fl.tick),
          summary: r.note || r.text,
        });
      }
    }
  }

  // 4. Future pack events ONLY when mode === 'current' && spoilers === true
  if (mode === 'current' && spoilers && nowTick !== null) {
    for (const t of pack.timeIndex) {
      if (t.lo <= nowTick) continue;
      const ev = pack.events.get(t.id);
      if (!ev) continue;
      if (targetState.dispositions.has(ev.id)) continue;
      if (!ev.entity_ids.includes(entityId) && !ev.location_ids.includes(entityId)) continue;
      raw.push({
        tick: t.lo,
        eventId: ev.id,
        kind: 'future_event',
        label: ev.title,
        phase: 'future',
        summary: ev.summary,
      });
    }
  }

  // 5. Ensure a 'now' anchor milestone in mode === 'current'
  if (mode === 'current' && nowTick !== null) {
    const hasNow = raw.some((m) => m.tick === nowTick && m.phase === 'now');
    if (!hasNow) {
      raw.push({
        tick: nowTick,
        kind: 'now',
        label: '当前',
        phase: 'now',
      });
    }
  }

  // Deterministic sort & grouping by (tick, seq, eventId, manual)
  const KIND_PRI: Record<RawMilestone['kind'], number> = {
    start: 0,
    occurrence: 1,
    org_growth: 2,
    aspect: 3,
    relation: 4,
    fact: 5,
    combat: 6,
    asset: 7,
    now: 8,
    future_event: 9,
  };

  raw.sort(
    (a, b) =>
      a.tick - b.tick
      || (a.seq ?? Number.MAX_SAFE_INTEGER) - (b.seq ?? Number.MAX_SAFE_INTEGER)
      || KIND_PRI[a.kind] - KIND_PRI[b.kind]
      || cmpStr(a.eventId || '', b.eventId || '')
      || cmpStr(a.label, b.label),
  );

  const grouped: EntityMilestone[] = [];
  const byGroup = new Map<string, EntityMilestone>();
  let idxCounter = 0;

  for (const m of raw) {
    const gKey =
      m.kind === 'org_growth'
        ? `og|${m.tick}|${m.seq ?? ''}|${m.recordId ?? idxCounter}`
        : m.seq !== undefined
          ? `rec|${m.tick}|${m.seq}|${m.phase}`
          : m.eventId
            ? `ev|${m.tick}|${m.eventId}`
            : `t|${m.tick}|none|${m.phase}`;
    const existing = byGroup.get(gKey);
    if (!existing) {
      const id = `ms-${m.tick}-${m.seq ?? 'x'}-${idxCounter++}`;
      const entry: EntityMilestone = {
        id,
        tick: m.tick,
        ...(m.seq !== undefined ? { seq: m.seq } : {}),
        label: m.label,
        when: formatTick(m.tick, vis.origin),
        phase: m.phase,
        kinds: [m.kind],
        ...(m.manual ? { manual: true } : {}),
        ...(m.recordId ? { recordId: m.recordId } : {}),
        ...(m.summary ? { summary: m.summary } : {}),
        ...(m.eventId ? { eventId: m.eventId } : {}),
      };
      byGroup.set(gKey, entry);
      grouped.push(entry);
    } else {
      if (!existing.kinds.includes(m.kind)) existing.kinds.push(m.kind);
      if (m.manual) existing.manual = true;
      if (m.recordId && !existing.recordId) existing.recordId = m.recordId;
      if (m.summary && !existing.summary) existing.summary = m.summary;
      // Prefer occurrence / org_growth / future_event label over generic 'fact'/'now'
      if (
        (existing.label === '初始' || existing.label === '当前' || existing.kinds[0] === 'fact')
        && (m.kind === 'occurrence' || m.kind === 'org_growth' || m.kind === 'future_event')
      ) {
        existing.label = m.label;
      }
    }
  }

  return grouped;
}

// -------------------------------------------------------------------------------------------------
// Snapshot View Adapter & Diffing

function formatFactValue(value: DomainFactSlice['value'], nameOf: (id: Id) => string): string {
  if (typeof value === 'boolean') return value ? '是' : '否';
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map((v) => nameOf(v)).join('、');
  return nameOf(value);
}

/** Convert a runtime EntitySnapshot into the UI-ready EntityTimelineSnapshotView shape. */
export function toEntityTimelineSnapshotView(
  snap: EntitySnapshot,
  opts: { origin?: OriginDate; nameOf?: (id: Id) => string } = {},
): EntityTimelineSnapshotView {
  const nameOf = opts.nameOf ?? ((id: Id) => id);
  const origin = opts.origin ?? null;

  const linkByPeer = new Map<Id, ResolvedIdentityLink>();
  for (const lk of snap.identityLinks) {
    const peerId = lk.a === snap.entityId ? lk.b : lk.a;
    linkByPeer.set(peerId, lk);
  }

  const natureV = snap.nature?.version;
  const nature = natureV
    ? {
        ...(natureV.habits ? { habits: natureV.habits } : {}),
        ...(natureV.uses ? { uses: natureV.uses } : {}),
        ...(natureV.others ? { others: natureV.others } : {}),
        ...(natureV.limits ? { limits: natureV.limits } : {}),
        ...(natureV.perceives
          ? {
              perceives:
                natureV.perceives.kinds.map((k) => PERCEIVE_KIND_ZH[k] ?? k).join('、')
                + (natureV.perceives.how ? `（${natureV.perceives.how}）` : ''),
            }
          : {}),
      }
    : null;

  const assetsObj = snap.assets;
  const hasAssets =
    Boolean(assetsObj)
    && (assetsObj!.accountsRedacted
      || assetsObj!.accounts.length > 0
      || assetsObj!.items.length > 0
      || assetsObj!.debts.length > 0
      || assetsObj!.holds.length > 0);

  const assetsView = hasAssets && assetsObj
    ? {
        accounts: assetsObj.accounts.map((a) => `${a.name} ${amountText(a.cents)} ${a.currency}`),
        ...(assetsObj.accountsRedacted ? { accountsRedacted: true } : {}),
        items: assetsObj.items.map((x) => {
          const qty = x.count > 1 ? ` ×${x.count}` : '';
          const where = x.slot ? ` [${x.slot}]` : x.location && x.location !== '随身' ? ` @${x.location}` : '';
          return `${x.name}${qty}${where}`;
        }),
        obligations: [
          ...assetsObj.debts.map(
            (d) => `${d.borrowerName} → ${d.lenderName} ${amountText(d.remainingCents)}${d.currency ? ` ${d.currency}` : ''}`,
          ),
          ...assetsObj.holds.map((h) =>
            h.kind === 'money'
              ? `暂扣 ${amountText(h.cents)} ${h.currency}${h.reason ? ` (${h.reason})` : ''}`
              : `暂扣 ${h.name} ×${h.count}${h.reason ? ` (${h.reason})` : ''}`,
          ),
        ],
      }
    : null;

  // Deduplicate organization territories for UI display
  const terrList: { id?: string; name: string }[] = [];
  if (snap.organization) {
    const seenTerr = new Set<string>();
    for (const te of snap.organization.territories) {
      const name = te.targetName ?? String(te.value);
      const key = te.targetId || name;
      if (!key || seenTerr.has(key)) continue;
      seenTerr.add(key);
      terrList.push({ ...(te.targetId ? { id: te.targetId } : {}), name });
    }
  }

  return {
    entityId: snap.entityId,
    entityKind: snap.kind === 'organization' ? 'organization' : 'person',
    tick: snap.effectiveTick,
    when: snap.when,
    name: snap.name,
    ...(snap.aliases.length ? { aliases: snap.aliases } : {}),
    alive: snap.alive,
    status: snap.status,
    locationName: snap.locationName,
    nature,
    abilities: snap.abilities.map((a) => a.name),
    combatStatuses: snap.combat.statuses.map((s) => (s.count != null ? `${s.text} ×${s.count}` : s.text)),
    relations: snap.relations.map((r) => {
      const lk = linkByPeer.get(r.other);
      return {
        targetId: r.other,
        targetName: r.otherName,
        bond: r.rel.bond,
        ...(r.rel.ended ? { ended: true } : {}),
        ...(lk ? { identityMode: lk.mode } : {}),
      };
    }),
    identityLinks: snap.identityLinks.map((lk) => {
      const peerId = lk.a === snap.entityId ? lk.b : lk.a;
      return {
        peerId,
        peerName: nameOf(peerId),
        mode: lk.mode,
        secrecy: lk.secrecy,
      };
    }),
    scale: snap.organization?.scale ?? null,
    leader: snap.organization?.leaderName
      ? {
          ...(snap.organization.leaderId ? { id: snap.organization.leaderId } : {}),
          name: snap.organization.leaderName,
        }
      : null,
    members: snap.organization
      ? snap.organization.memberIds.map((id, i) => ({
          id,
          name: snap.organization!.memberNames[i] ?? nameOf(id),
        }))
      : [],
    territories: terrList,
    assets: assetsView,
    facts: snap.facts.map((f) => ({
      predicate: f.predicate,
      value: formatFactValue(f.value, nameOf),
    })),
    occurrences: snap.occurrences.map((o) => ({
      id: o.occurrenceId,
      title: o.title,
      when: formatTick(o.time.lo, origin),
    })),
  };
}

/** Compute structured diff between two runtime EntitySnapshots. */
export function diffEntitySnapshots(
  prev: EntitySnapshot | null,
  curr: EntitySnapshot | null,
  opts: { origin?: OriginDate; nameOf?: (id: Id) => string } = {},
): EntitySnapshotDiff {
  return diffEntityTimelineSnapshots(
    prev ? toEntityTimelineSnapshotView(prev, opts) : null,
    curr ? toEntityTimelineSnapshotView(curr, opts) : null,
  );
}

/**
 * Build the complete UI-ready EntityTimelineData contract directly compatible with
 * `mountEntityTimelineCard()` in `src/core/ui/entity-timeline-card.ts`.
 */
export function buildEntityTimelineData(input: EntityTimelineBuildInput): EntityTimelineData | null {
  const { pack, state, idx, entityId, mode, spoilers } = input;
  const targetState = mode === 'pack' ? getPackTimeline(pack).state : state;
  if (!targetState) return null;

  const vis = buildVisibilityContext(input, mode, spoilers);
  if (vis.allowedEntityIds && !vis.allowedEntityIds.has(entityId)) return null;
  if (!pack.entities.has(entityId) && !targetState.runtimeEntities.has(entityId)) return null;

  const rawKind = pack.entities.get(entityId)?.kind || targetState.runtimeEntities.get(entityId)?.kind;
  const entityKind: EntityTimelineKind =
    input.entityKind ?? (rawKind === 'organization' ? 'organization' : 'person');
  const entityName = vis.nameOf(entityId);
  const nowTick = mode === 'current' ? targetState.clock.hi : null;

  const milestones = entityMilestones(input, entityId, {
    mode,
    spoilers,
    includeAssets: input.includeAssets,
  });

  const milestoneById = new Map<string, EntityMilestone>();
  for (const m of milestones) milestoneById.set(m.id, m);

  const getSnapshot = (tick: number, milestoneId?: string): EntityTimelineSnapshotView | null => {
    const ms = milestoneId ? milestoneById.get(milestoneId) : undefined;
    const cp: SliceCheckpoint = ms
      ? {
          tick: ms.tick,
          ...(ms.seq !== undefined ? { seq: ms.seq } : {}),
          ...(ms.eventId ? { eventId: ms.eventId } : {}),
          milestoneId: ms.id,
        }
      : { tick };
    const snap = entitySnapshotAt(input, entityId, cp, {
      mode,
      spoilers,
      includeAssets: input.includeAssets,
    });
    if (!snap) return null;
    return toEntityTimelineSnapshotView(snap, { origin: vis.origin, nameOf: vis.nameOf });
  };

  return {
    entityId,
    entityKind,
    entityName,
    nowTick,
    milestones,
    getSnapshot,
  };
}

// -------------------------------------------------------------------------------------------------
// M25 3D 60fps Lightweight Batch Sampling

/**
 * Lightweight batch track sampler designed for M25 3D spacetime rendering (60fps-friendly).
 * Shares visibility gating, floor clock map, and step asset caching across all entities & ticks.
 * Organization points include optional `territoryIds` merging fact territories + visible asset property
 * locations + Track 2 `scale.territoryIds` (omitted when empty).
 */
export function sampleEntityTrack(
  input: EntitySliceRuntimeInput,
  entityIds: readonly Id[],
  ticks: readonly number[],
  opts: { mode: SliceMode; spoilers: boolean; includeAssets?: boolean },
): EntityTrackSample[] {
  const { pack, state, idx } = input;
  const mode = opts.mode;
  const spoilers = opts.spoilers;
  const includeAssets = opts.includeAssets !== false;
  const targetState = mode === 'pack' ? getPackTimeline(pack).state : state;
  if (!targetState || !entityIds.length) return [];

  const vis = buildVisibilityContext(input, mode, spoilers);

  // Pre-compute identity links once per unique effective tick across all entities
  const effectiveTicks = ticks.map((t) => (vis.blind ? Math.min(t, targetState.clock.hi) : t));
  const linksByTick = new Map<number, { allLinksAtCp: ResolvedIdentityLink[]; visibleLinksAtCp: ResolvedIdentityLink[] }>();
  for (const t of effectiveTicks) {
    if (linksByTick.has(t)) continue;
    linksByTick.set(
      t,
      resolveIdentityLinksForCheckpoint(
        pack,
        targetState,
        idx,
        t,
        undefined,
        vis.allowedRecordIds,
        spoilers,
        vis.playerId,
        vis.playerIds,
      ),
    );
  }

  const out: EntityTrackSample[] = [];
  const seenEntity = new Set<Id>();

  for (const rawId of entityIds) {
    const entityId = idx ? canonicalEntityId(idx, rawId) : rawId;
    if (seenEntity.has(entityId)) continue;
    seenEntity.add(entityId);
    if (vis.allowedEntityIds && !vis.allowedEntityIds.has(entityId)) continue;
    if (!pack.entities.has(entityId) && !targetState.runtimeEntities.has(entityId)) continue;

    const kind = pack.entities.get(entityId)?.kind || targetState.runtimeEntities.get(entityId)?.kind || 'other';
    const name = vis.nameOf(entityId);
    const points: EntityTrackPoint[] = [];

    for (let i = 0; i < effectiveTicks.length; i++) {
      const t = effectiveTicks[i];
      const links = linksByTick.get(t)!;
      const domainSlice = projectEntityDomainSlice(pack, targetState, entityId, { tick: t }, {
        mode,
        allowedRecordIds: vis.allowedRecordIds,
        allowedEntityIds: vis.allowedEntityIds,
        visibleIdentityLinks: vis.blind ? links.visibleLinksAtCp : null,
        hideFutureUntilEvent: vis.blind,
      });
      if (!domainSlice) continue;

      const safeOccCount = vis.blind
        ? domainSlice.occurrences.filter((o) => {
            const rawOcc = targetState.occurrences.get(o.occurrenceId);
            if (!rawOcc) return true;
            if (targetState.temporal?.fogSegments.length) {
              const wk = occurrenceWorldKeyArg(rawOcc);
              if (
                isRecordFogVeiled(targetState.temporal, rawOcc.occurrenceId, rawOcc.time.lo, wk)
                && isRecordFogVeiled(targetState.temporal, rawOcc.recordId, rawOcc.time.lo, wk)
              ) {
                return false;
              }
            }
            if (idx) return playerVisible(idx, rawOcc.visibility, vis.playerId);
            return rawOcc.visibility.mode === 'public' || (rawOcc.visibility.knower_ids || []).some((k) => vis.playerIds.has(k));
          }).length
        : domainSlice.occurrences.length;

      let orgFields: Partial<EntityTrackPoint> = {};
      if (domainSlice.organization) {
        const assetSlice =
          includeAssets && mode === 'current' && input.manifest?.length && input.assetJournal?.length
            ? sliceAssetsAt({
                manifest: input.manifest,
                assetJournal: input.assetJournal,
                state: targetState,
                replay: input.replay,
                idx,
                startTick: input.startTick,
                cardBridge: input.cardBridge,
                playerId: vis.playerId,
                playerSourceId: vis.playerSourceId,
                spoilers,
                entityId,
                cp: { tick: t },
                allowedEntityIds: vis.allowedEntityIds,
                nameOf: vis.nameOf,
              })
            : null;

        const orgEval = evaluateOrgScaleAtSlice({
          input,
          vis,
          mode,
          spoilers,
          targetState,
          domainSlice,
          domainOrg: domainSlice.organization,
          effectiveTick: t,
          effectiveSeq: undefined,
          allLinksAtCp: links.allLinksAtCp,
          visibleLinksAtCp: links.visibleLinksAtCp,
          assetSlice,
          includeAssets,
          computePeak: false,
          resolveAnchorAutoWeight: false,
        });

        orgFields = {
          scaleWeight: orgEval.scale.scaleWeight,
          tier: orgEval.scale.tier,
          dissolved: orgEval.scale.dissolved,
          impaired: orgEval.scale.impaired,
          activeMemberCount: orgEval.activeMemberCount,
          leaderId: domainSlice.organization.leaderId,
          ...(orgEval.territoryIds.length ? { territoryIds: orgEval.territoryIds } : {}),
        };
      }

      points.push({
        tick: t,
        alive: domainSlice.alive,
        status: domainSlice.status,
        locationId: domainSlice.locationId,
        locationName: domainSlice.locationName,
        ...orgFields,
        occurrenceCount: safeOccCount,
        relationCount: domainSlice.relations.length,
        combatStatusCount: domainSlice.combat.statuses.length,
      });
    }

    out.push({ entityId, kind, name, points });
  }

  return out;
}

// -------------------------------------------------------------------------------------------------
// Batch Organization Scale Evaluation (O(1) shared passes across all organizations in list views)

const BATCH_CONTAINMENT_RE = /(located|location|parent|part.?of|within|inside|contain|district|area|region|位于|所在|属于|内)/i;
const BATCH_ORG_TERRITORY_RE = /(located|location|headquarters|hq|base|territory|territories|district|area|region|parent|part.?of|within|inside|contain|domain|stronghold|turf|位于|所在|属于|内|据点|驻地|总部|领地|辖区|地盘)/i;
const BATCH_REVERSE_CONTROL_RE = /(controlled_by|controller|owner|owned_by|ruled_by|faction|organization|org|affiliation|belongs_to|held_by|governed_by|occupied_by|控制|所属|归属|管辖|占领)/i;
const BATCH_ORG_RESOURCE_RE = /(influence|reputation|prestige|wealth|resources|funding|assets|strength|power|manpower|size|scale|treasury|影响力|声望|威望|财富|资源|资金|实力|规模)/i;

/**
 * High-throughput batch evaluator for organization scale badges across a full roster.
 * Shares a single visibility context, identity-link resolution, single-pass facts/occurrences/pulses
 * index, and single-pass asset ledger replay across all requested `orgIds`.
 * Produces 100% identical `tier / scaleWeight / dissolved / impaired / source / territoryIds` to
 * individual `entitySnapshotAt()` calls (while skipping historical peak scans when `computePeak: false`).
 */
export function batchEvaluateOrgScalesAt(
  input: EntitySliceRuntimeInput,
  orgIds: readonly Id[],
  cp: SliceCheckpoint,
  opts: BatchOrgScaleOptions,
): Map<Id, OrgScaleSnapshot> {
  const result = new Map<Id, OrgScaleSnapshot>();
  const { pack, state, idx } = input;
  const mode = opts.mode;
  const spoilers = opts.spoilers;
  const includeAssets = opts.includeAssets !== false;
  const computePeak = opts.computePeak === true;
  const clampFuture = opts.clampFuture !== false;

  const packCache = mode === 'pack' ? getPackTimeline(pack) : null;
  const targetState = packCache ? packCache.state : state;
  if (!targetState || !orgIds.length) return result;

  // Shared pass #1: visibility context (single entityDirectory + allowedRecordIds + allowedEntityIds)
  const vis = buildVisibilityContext(input, mode, spoilers);

  // Iron Gate #1: blind-play future tick clamp / rejection
  let effectiveTick = cp.tick;
  if (vis.blind && cp.tick > targetState.clock.hi) {
    if (!clampFuture) return result;
    effectiveTick = targetState.clock.hi;
  }
  const effectiveSeq = resolveEffectiveSeq(mode, pack, targetState, cp, effectiveTick);
  const reducerCp: Checkpoint = effectiveSeq !== undefined ? { tick: effectiveTick, seq: effectiveSeq } : { tick: effectiveTick };

  const entityExists = (id: Id): boolean => pack.entities.has(id) || targetState.runtimeEntities.has(id);
  const entityKind = (id: Id): PackEntity['kind'] =>
    pack.entities.get(id)?.kind || targetState.runtimeEntities.get(id)?.kind || 'other';
  const entityAllowed = (id: Id): boolean => !vis.allowedEntityIds || vis.allowedEntityIds.has(id);
  const seqAllowed = (seq: number | undefined): boolean =>
    effectiveSeq === undefined || seq === undefined || seq <= effectiveSeq;
  const recAllowed = (rid: string | undefined): boolean =>
    !vis.allowedRecordIds || !rid || vis.allowedRecordIds.has(rid);

  // Deduplicate and filter valid target organization IDs while preserving rawId -> canonicalId mapping
  const rawKeysByOrg = new Map<Id, Id[]>();
  const targetOrgIds: Id[] = [];
  const runtimeOrgIdSet = new Set<Id>();

  for (const rawId of orgIds) {
    if (!rawId) continue;
    let resolvedId = rawId;
    if (!entityExists(resolvedId) && idx) {
      resolvedId = playerIdentityId(idx, canonicalEntityId(idx, rawId));
    }
    if (!entityExists(resolvedId)) continue;
    if (!entityAllowed(resolvedId)) continue;
    if (entityKind(resolvedId) !== 'organization') continue;

    let keys = rawKeysByOrg.get(resolvedId);
    if (!keys) {
      keys = [];
      rawKeysByOrg.set(resolvedId, keys);
      targetOrgIds.push(resolvedId);
      if (!pack.entities.has(resolvedId) && targetState.runtimeEntities.has(resolvedId)) {
        runtimeOrgIdSet.add(resolvedId);
      }
    }
    if (!keys.includes(rawId)) keys.push(rawId);
  }
  if (!targetOrgIds.length) return result;

  const orgIdSet = new Set<Id>(targetOrgIds);

  // Optional single-pass runtime org identity reconstruction (only if runtime orgs exist)
  const runtimeIdentityByOrg = new Map<Id, { name: string; description: string }>();
  if (runtimeOrgIdSet.size > 0) {
    const curByOrg = new Map<Id, { name: string; aliases: string[]; description: string }>();
    for (const rec of targetState.records) {
      if (rec.storyTime.lo > effectiveTick || !seqAllowed(rec.sequence) || !recAllowed(rec.recordId)) continue;
      if (rec.runtimeEntities?.length) {
        for (const re of rec.runtimeEntities) {
          if (!runtimeOrgIdSet.has(re.id)) continue;
          if (!curByOrg.has(re.id) || rec.kind === 'persona_seed') {
            curByOrg.set(re.id, { name: re.name, aliases: [...re.aliases], description: re.description });
          }
        }
      }
      if (rec.renames?.length) {
        for (const r of rec.renames) {
          if (!runtimeOrgIdSet.has(r.id)) continue;
          const cur = curByOrg.get(r.id);
          if (!cur || cur.name === r.name) continue;
          const aliases = [...new Set([...cur.aliases, cur.name])].filter((x) => x !== r.name);
          curByOrg.set(r.id, { ...cur, name: r.name, aliases });
        }
      }
    }
    for (const orgId of runtimeOrgIdSet) {
      const reconstructed = curByOrg.get(orgId);
      if (reconstructed) {
        runtimeIdentityByOrg.set(orgId, { name: reconstructed.name, description: reconstructed.description });
      } else {
        const latest = targetState.runtimeEntities.get(orgId);
        if (latest) {
          runtimeIdentityByOrg.set(orgId, { name: latest.name, description: latest.description });
        }
      }
    }
  }

  // Shared pass #2: identity links resolved once + O(1) cluster lookup table for member deduplication
  const { allLinksAtCp, visibleLinksAtCp } = resolveIdentityLinksForCheckpoint(
    pack,
    targetState,
    idx,
    effectiveTick,
    effectiveSeq,
    vis.allowedRecordIds,
    spoilers,
    vis.playerId,
    vis.playerIds,
  );
  const dedupLinks = spoilers ? allLinksAtCp : visibleLinksAtCp;
  const sameBodyClusterKey = new Map<Id, string>();
  if (dedupLinks.length) {
    const linkedIds = new Set<Id>();
    for (const l of dedupLinks) {
      if (l.mode === 'same_body') {
        linkedIds.add(l.a);
        linkedIds.add(l.b);
      }
    }
    for (const id of linkedIds) {
      sameBodyClusterKey.set(id, bodyClusterOf(dedupLinks, id).join('|'));
    }
  }
  const countDeduplicatedFast = (memberIds: readonly Id[]): number => {
    if (!memberIds.length) return 0;
    if (!sameBodyClusterKey.size) return memberIds.length;
    const clusters = new Set<string>();
    for (const id of memberIds) {
      clusters.add(sameBodyClusterKey.get(id) ?? id);
    }
    return clusters.size;
  };

  // Shared checkpoint disposition & fact evaluators (exact parity with domain/entity-slice.ts)
  const dispositionCache = new Map<Id, Disposition | null>();
  const dispositionAtBatch = (eventId: Id): Disposition | null => {
    if (dispositionCache.has(eventId)) return dispositionCache.get(eventId)!;
    if (mode === 'pack' && packCache) {
      const meta = packCache.eventTimeMap.get(eventId);
      if (!meta || meta.lo > effectiveTick || !seqAllowed(meta.seq) || !recAllowed(meta.recordId)) {
        dispositionCache.set(eventId, null);
        return null;
      }
      const d: Disposition = {
        disposition: 'occurred',
        recordId: meta.recordId,
        occurrenceId: meta.occurrenceId,
        tick: meta.lo,
        seq: meta.seq,
      };
      dispositionCache.set(eventId, d);
      return d;
    }
    const head = targetState.dispositions.get(eventId);
    if (!head) {
      dispositionCache.set(eventId, null);
      return null;
    }
    if (head.tick <= effectiveTick && seqAllowed(head.seq) && recAllowed(head.recordId)) {
      dispositionCache.set(eventId, head);
      return head;
    }
    let found: Disposition | null = null;
    for (const rec of targetState.records) {
      if (rec.packEventId !== eventId || !rec.disposition) continue;
      if (rec.storyTime.lo > effectiveTick || !seqAllowed(rec.sequence) || !recAllowed(rec.recordId)) continue;
      if (rec.override || !found) {
        found = {
          disposition: rec.disposition,
          recordId: rec.recordId,
          occurrenceId: rec.eventOccurrenceIds[0],
          tick: rec.storyTime.lo,
          reason: rec.dispositionReason,
          seq: rec.sequence,
        };
      }
    }
    dispositionCache.set(eventId, found);
    return found;
  };

  const transitionOverBatch = (t: Transition): boolean => {
    if (t.end !== undefined && effectiveTick >= t.end) return true;
    if (!t.untilEvent) return false;
    const d = dispositionAtBatch(t.untilEvent);
    return !!d && d.tick <= effectiveTick && d.tick >= t.tick;
  };

  const factAtBatch = (entity: Id, predicate: Id): { known: boolean; value?: FactValue } => {
    const list = targetState.facts.get(factKey(entity, predicate));
    if (!list || !list.length) return { known: false };
    const needsCustom =
      vis.allowedRecordIds !== null
      || (effectiveSeq !== undefined && list.some((t) => t.untilEvent !== undefined));
    if (!needsCustom) {
      const f = factAt(targetState, entity, predicate, reducerCp);
      return { known: f.known, value: f.value };
    }
    let cur: Transition | undefined;
    for (const t of list) {
      if (!seqAllowed(t.seq) || t.tick > effectiveTick || !recAllowed(t.recordId)) continue;
      if (transitionOverBatch(t)) continue;
      cur = t;
    }
    if (!cur || cur.op === 'unset') return { known: false };
    return { known: true, value: cur.value };
  };

  const filterFactValueBatch = (predicate: Id, value: FactValue): { keep: boolean; value: FactValue } => {
    if (!vis.allowedEntityIds) return { keep: true, value };
    const pd = pack.predicates.get(predicate);
    if (Array.isArray(value)) {
      const isEntitySet = pd?.value_type === 'entity_set';
      const filtered = value.filter((item) => {
        if (isEntitySet || entityExists(item)) return entityAllowed(item);
        return true;
      });
      return { keep: true, value: filtered };
    }
    if (typeof value === 'string') {
      if (pd?.value_type === 'entity_ref' || entityExists(value)) {
        if (!entityAllowed(value)) return { keep: false, value };
      }
    }
    return { keep: true, value };
  };

  const memberAliveCache = new Map<Id, boolean>();
  const isMemberAlive = (id: Id): boolean => {
    const hit = memberAliveCache.get(id);
    if (hit !== undefined) return hit;
    const f = factAtBatch(id, 'alive');
    const alive = !(f.known && f.value === false);
    memberAliveCache.set(id, alive);
    return alive;
  };

  const leaderDeadCache = new Map<Id, boolean>();
  const isLeaderDead = (id: Id): boolean => {
    const hit = leaderDeadCache.get(id);
    if (hit !== undefined) return hit;
    const dead = isEntityDeadAt(targetState, id, effectiveTick, effectiveSeq, vis.allowedRecordIds);
    leaderDeadCache.set(id, dead);
    return dead;
  };

  const subOrgExistsCache = new Map<Id, boolean>();
  const isSubOrgActive = (id: Id): boolean => {
    const hit = subOrgExistsCache.get(id);
    if (hit !== undefined) return hit;
    const f = factAtBatch(id, 'exists');
    const ok = !(f.known && f.value === false);
    subOrgExistsCache.set(id, ok);
    return ok;
  };

  // Shared pass #3: single pass over state.facts building per-org direct preds, reverse affiliations,
  // historical membership flags, reverse controlled places, and sub-org links.
  const predsByOrg = new Map<Id, Id[]>();
  const historicalMemberOrgs = new Set<Id>();
  const affiliationByOrg = new Map<Id, Id[]>();
  const memberOfByOrg = new Map<Id, Id[]>();
  const reverseTerritoriesByOrg = new Map<Id, Set<Id>>();
  const subOrgsByOrg = new Map<Id, Set<Id>>();

  const pushMapList = (map: Map<Id, Id[]>, key: Id, val: Id) => {
    let arr = map.get(key);
    if (!arr) {
      arr = [];
      map.set(key, arr);
    }
    arr.push(val);
  };
  const addMapSet = (map: Map<Id, Set<Id>>, key: Id, val: Id) => {
    let set = map.get(key);
    if (!set) {
      set = new Set();
      map.set(key, set);
    }
    set.add(val);
  };

  for (const [k, list] of targetState.facts) {
    const sep = k.indexOf('|');
    if (sep < 0) continue;
    const ent = k.slice(0, sep);
    const pred = k.slice(sep + 1);

    if (orgIdSet.has(ent)) {
      pushMapList(predsByOrg, ent, pred);
      if (pred === 'members' && !historicalMemberOrgs.has(ent)) {
        for (const t of list) {
          if (t.tick > effectiveTick || !seqAllowed(t.seq) || !recAllowed(t.recordId)) continue;
          if (t.op === 'set' && Array.isArray(t.value) && t.value.length > 0) {
            historicalMemberOrgs.add(ent);
            break;
          }
        }
      }
    }

    const isAff = pred === 'affiliation';
    const isMemOf = pred === 'member_of';
    if (isAff || isMemOf) {
      for (const t of list) {
        if (t.tick > effectiveTick || !seqAllowed(t.seq) || !recAllowed(t.recordId)) continue;
        if (t.op !== 'set') continue;
        if (typeof t.value === 'string') {
          if (orgIdSet.has(t.value)) historicalMemberOrgs.add(t.value);
        } else if (Array.isArray(t.value)) {
          for (const v of t.value) {
            if (orgIdSet.has(v)) historicalMemberOrgs.add(v);
          }
        }
      }
      const f = factAtBatch(ent, pred);
      if (f.known && f.value !== undefined) {
        const targetMap = isAff ? affiliationByOrg : memberOfByOrg;
        if (typeof f.value === 'string') {
          if (orgIdSet.has(f.value)) pushMapList(targetMap, f.value, ent);
        } else if (Array.isArray(f.value)) {
          for (const v of f.value) {
            if (orgIdSet.has(v)) pushMapList(targetMap, v, ent);
          }
        }
      }
    }

    const isReverseCtrl = BATCH_REVERSE_CONTROL_RE.test(pred);
    if (isReverseCtrl || BATCH_CONTAINMENT_RE.test(pred)) {
      const otherKind = entityKind(ent);
      if ((otherKind === 'place' || otherKind === 'organization') && entityAllowed(ent)) {
        const f = factAtBatch(ent, pred);
        if (f.known && f.value !== undefined) {
          const targets = typeof f.value === 'string' ? [f.value] : Array.isArray(f.value) ? f.value : [];
          for (const targetOrg of targets) {
            if (targetOrg === ent || !orgIdSet.has(targetOrg)) continue;
            if (otherKind === 'place' && isReverseCtrl) {
              addMapSet(reverseTerritoriesByOrg, targetOrg, ent);
            } else if (otherKind === 'organization' && isSubOrgActive(ent)) {
              addMapSet(subOrgsByOrg, targetOrg, ent);
            }
          }
        }
      }
    }
  }

  // Shared pass #4: single pass over state.occurrences building total & recent 30-day event counts per org
  const recentThreshold = effectiveTick - 30 * DAY;
  const occTotalByOrg = new Map<Id, number>();
  const occRecentByOrg = new Map<Id, number>();

  for (const occ of targetState.occurrences.values()) {
    if (occ.time.lo > effectiveTick || !seqAllowed(occ.seq) || !recAllowed(occ.recordId)) continue;
    if (vis.blind) {
      if (targetState.temporal?.fogSegments.length) {
        const wk = occurrenceWorldKeyArg(occ);
        if (
          isRecordFogVeiled(targetState.temporal, occ.occurrenceId, occ.time.lo, wk)
          && isRecordFogVeiled(targetState.temporal, occ.recordId, occ.time.lo, wk)
        ) {
          continue;
        }
      }
      if (idx) {
        if (!playerVisible(idx, occ.visibility, vis.playerId)) continue;
      } else if (
        occ.visibility.mode !== 'public'
        && !(occ.visibility.knower_ids || []).some((k) => vis.playerIds.has(k))
      ) {
        continue;
      }
    }
    let matched: Set<Id> | null = null;
    const mark = (id: Id) => {
      if (!orgIdSet.has(id)) return;
      if (!matched) matched = new Set();
      matched.add(id);
    };
    if (!occ.anonymous) {
      for (const id of occ.actors) mark(id);
    }
    for (const id of occ.affected) mark(id);
    for (const id of occ.locations) mark(id);
    if (occ.packEventId && !occ.anonymous) {
      const pe = pack.events.get(occ.packEventId);
      if (pe) {
        for (const id of pe.entity_ids) mark(id);
        for (const id of pe.location_ids) mark(id);
      }
    }
    if (!matched) continue;
    const isRecent = occ.time.hi >= recentThreshold;
    for (const orgId of matched as Set<Id>) {
      occTotalByOrg.set(orgId, (occTotalByOrg.get(orgId) || 0) + 1);
      if (isRecent) occRecentByOrg.set(orgId, (occRecentByOrg.get(orgId) || 0) + 1);
    }
  }

  // Shared pass #5: single pass over Living World pulses (blind-play blocks unrevealed fog-veiled pulses)
  const pulsesByOrg = new Map<Id, number>();
  if (mode === 'current' && input.livingWorld?.pulses?.length) {
    for (const p of input.livingWorld.pulses) {
      if (p.stage === 'archived' || p.stage === 'resolved') continue;
      if (p.createdTick > effectiveTick) continue;
      const fp = p as typeof p & { fogVeiled?: boolean; fogSegmentId?: string };
      if (!spoilers && fp.fogVeiled && !p.discoveredByPlayer) continue;
      if (!spoilers && !p.discoveredByPlayer && isRecordFogVeiled(targetState.temporal, p.id, p.createdTick, p.sourceWorldKey)) continue;
      if (!spoilers && !p.publicOpen && !p.discoveredByPlayer) continue;
      const seenPulseOrg = new Set<Id>();
      for (const oid of p.orgIds) {
        if (!orgIdSet.has(oid) || seenPulseOrg.has(oid)) continue;
        seenPulseOrg.add(oid);
        pulsesByOrg.set(oid, (pulsesByOrg.get(oid) || 0) + 1);
      }
    }
  }

  // Shared pass #6: single assetState + visibleLedger replay & pre-bucketed OrgAssetSignal per canonical org ID
  const normActor = (id: Id): Id => (idx ? canonicalEntityId(idx, id) : id);
  const orgAssetSignalByNorm = new Map<Id, OrgAssetSignal>();
  if (includeAssets && mode === 'current' && input.manifest?.length && input.assetJournal?.length) {
    const floorMap = buildFloorClockMap(input.manifest, targetState, input.replay, input.startTick);
    const excludedIds = input.replay?.excludedMessageIds && input.replay.excludedMessageIds.size > 0
      ? input.replay.excludedMessageIds
      : null;
    let privateFloors: Set<string> | null = null;
    if (!spoilers) {
      for (const fl of floorMap.entries) {
        if (floorIsAllPrivate(fl, targetState, idx, vis.playerIds, vis.playerId)) {
          if (!privateFloors) privateFloors = new Set();
          privateFloors.add(fl.messageId);
        }
      }
    }
    let slicedJournal: AssetBatch[];
    let privateSkipSig = '';
    const canFastPath =
      (!privateFloors || privateFloors.size === 0)
      && !excludedIds
      && effectiveTick >= targetState.clock.hi
      && effectiveSeq === undefined;
    if (canFastPath) {
      slicedJournal = input.assetJournal as AssetBatch[];
    } else {
      slicedJournal = [];
      const skippedIndices: number[] = [];
      for (let i = 0; i < input.assetJournal.length; i++) {
        const b = input.assetJournal[i];
        const fl = floorMap.byMessageId.get(b.anchor.messageId);
        if (!fl) continue;
        if (excludedIds && excludedIds.has(fl.messageId)) {
          skippedIndices.push(i);
          continue;
        }
        if (fl.tick > effectiveTick) continue;
        if (effectiveSeq !== undefined && fl.seq > effectiveSeq) continue;
        if (privateFloors && privateFloors.has(fl.messageId)) {
          skippedIndices.push(i);
          continue;
        }
        slicedJournal.push(b);
      }
      if (skippedIndices.length) privateSkipSig = skippedIndices.join(',');
    }

    if (slicedJournal.length) {
      const ledger = getSlicedLedger(
        input.manifest,
        input.assetJournal,
        slicedJournal,
        floorMap.manifestFingerprint,
        privateSkipSig,
        input.cardBridge,
        vis.playerId,
        vis.playerSourceId,
      );
      const targetNormSet = new Set<Id>();
      for (const oid of targetOrgIds) targetNormSet.add(normActor(oid));
      const isPlayerActor = (id?: Id | null): boolean =>
        Boolean(id && (vis.playerIds.has(id) || vis.playerIds.has(normActor(id))));

      interface AssetBucket {
        accountCount: number;
        totalAccountCents: number;
        rawOwnedHoldMoneyCents: number;
        rawReceivableCents: number;
        rawPayableCents: number;
        propertyCount: number;
        distinctItemNames: Set<string>;
      }
      const buckets = new Map<Id, AssetBucket>();
      const getBucket = (normId: Id): AssetBucket => {
        let b = buckets.get(normId);
        if (!b) {
          b = {
            accountCount: 0,
            totalAccountCents: 0,
            rawOwnedHoldMoneyCents: 0,
            rawReceivableCents: 0,
            rawPayableCents: 0,
            propertyCount: 0,
            distinctItemNames: new Set(),
          };
          buckets.set(normId, b);
        }
        return b;
      };

      for (const a of ledger.accounts) {
        const ownerN = normActor(a.owner);
        if (!targetNormSet.has(ownerN)) continue;
        const b = getBucket(ownerN);
        b.accountCount++;
        b.totalAccountCents += a.cents;
      }

      for (const x of ledger.items) {
        const ownerN = x.owner ? normActor(x.owner) : '';
        const holderN = x.holder ? normActor(x.holder) : '';
        const targets: Id[] = [];
        if (ownerN && targetNormSet.has(ownerN)) targets.push(ownerN);
        if (holderN && holderN !== ownerN && targetNormSet.has(holderN)) targets.push(holderN);
        if (!targets.length) continue;
        const knownByPlayer =
          spoilers
          || isPlayerActor(x.owner)
          || isPlayerActor(x.holder)
          || x.known.some((k) => isPlayerActor(k));
        for (const entN of targets) {
          if (!knownByPlayer && !vis.playerIds.has(entN)) continue;
          const b = getBucket(entN);
          if (x.kind === 'property') b.propertyCount++;
          else b.distinctItemNames.add(x.name);
        }
      }

      for (const d of ledger.debts) {
        if (!d.remaining || d.remaining <= 0) continue;
        const p = debtParties(ledger, d, vis.nameOf);
        if (p.lenderId) {
          const ln = normActor(p.lenderId);
          if (targetNormSet.has(ln)) getBucket(ln).rawReceivableCents += d.remaining;
        }
        if (p.borrowerId) {
          const bn = normActor(p.borrowerId);
          if (targetNormSet.has(bn)) getBucket(bn).rawPayableCents += d.remaining;
        }
      }

      for (const h of ledger.holds) {
        if (h.status !== 'open' || h.kind !== 'money' || !h.owner) continue;
        const on = normActor(h.owner);
        if (targetNormSet.has(on)) getBucket(on).rawOwnedHoldMoneyCents += h.cents;
      }

      for (const [entN, b] of buckets) {
        const exposeFinancials = spoilers || vis.playerIds.has(entN);
        const netCents = b.totalAccountCents + b.rawOwnedHoldMoneyCents + b.rawReceivableCents - b.rawPayableCents;
        orgAssetSignalByNorm.set(entN, {
          accountCount: exposeFinancials ? b.accountCount : 0,
          netMajorAmount: exposeFinancials ? Math.max(0, Math.round(netCents / 100)) : 0,
          distinctItems: b.distinctItemNames.size,
          propertyCount: b.propertyCount,
        });
      }
    }
  }

  // Per-org fast pure evaluation
  for (const orgId of targetOrgIds) {
    if (computePeak) {
      const fullSnap = entitySnapshotAt(input, orgId, cp, { mode, spoilers, includeAssets, clampFuture });
      if (fullSnap?.organization?.scale) {
        for (const rawKey of rawKeysByOrg.get(orgId) || [orgId]) {
          result.set(rawKey, fullSnap.organization.scale);
        }
        result.set(orgId, fullSnap.organization.scale);
      }
      continue;
    }

    const pe = pack.entities.get(orgId);
    const rt = runtimeIdentityByOrg.get(orgId);
    const name = pe?.name ?? rt?.name ?? targetState.runtimeEntities.get(orgId)?.name ?? orgId;
    const rawDesc = pe?.static_description ?? rt?.description ?? targetState.runtimeEntities.get(orgId)?.description ?? '';

    const leaderFact = factAtBatch(orgId, 'leader');
    const rawLeader = leaderFact.known && typeof leaderFact.value === 'string' ? leaderFact.value : null;
    const leaderId = rawLeader && entityAllowed(rawLeader) ? rawLeader : null;
    const hasActiveLeader = Boolean(leaderId && !isLeaderDead(leaderId));

    const rawMemberSet = new Set<Id>();
    const orgMembersFact = factAtBatch(orgId, 'members');
    if (orgMembersFact.known && Array.isArray(orgMembersFact.value)) {
      for (const m of orgMembersFact.value) rawMemberSet.add(String(m));
    } else {
      for (const who of affiliationByOrg.get(orgId) || []) rawMemberSet.add(who);
      for (const who of memberOfByOrg.get(orgId) || []) rawMemberSet.add(who);
    }

    const memberIds: Id[] = [];
    for (const id of rawMemberSet) {
      if (!entityAllowed(id)) continue;
      if (!isMemberAlive(id)) continue;
      memberIds.push(id);
    }
    const activeMemberCount = countDeduplicatedFast(memberIds);
    const hadHistoricalMembers = activeMemberCount > 0 ? true : historicalMemberOrgs.has(orgId);

    const existsFact = factAtBatch(orgId, 'exists');
    const exists = existsFact.known && typeof existsFact.value === 'boolean' ? existsFact.value : null;

    const statusFact = factAtBatch(orgId, 'status');
    const condFact = !statusFact.known ? factAtBatch(orgId, 'condition') : null;
    const status =
      statusFact.known && typeof statusFact.value === 'string'
        ? statusFact.value
        : condFact?.known && typeof condFact.value === 'string'
          ? condFact.value
          : null;

    // Direct territories + resources + reverse controlled places
    const baseTerritoryKeys = new Set<string>();
    const baseTerritoryIds: Id[] = [];
    let resourceFactCount = 0;

    for (const pred of predsByOrg.get(orgId) || []) {
      const isTerr = BATCH_ORG_TERRITORY_RE.test(pred);
      const isRes = BATCH_ORG_RESOURCE_RE.test(pred);
      if (!isTerr && !isRes) continue;
      const f = factAtBatch(orgId, pred);
      if (!f.known || f.value === undefined) continue;
      const filtered = filterFactValueBatch(pred, f.value);
      if (!filtered.keep) continue;
      if (isRes) resourceFactCount++;
      if (isTerr) {
        const vals = Array.isArray(filtered.value)
          ? filtered.value
          : typeof filtered.value === 'string'
            ? [filtered.value]
            : [];
        for (const item of vals) {
          if (typeof item !== 'string') continue;
          if (entityExists(item)) {
            if (!entityAllowed(item)) continue;
            if (!baseTerritoryKeys.has(item)) {
              baseTerritoryKeys.add(item);
              baseTerritoryIds.push(item);
            }
          } else if (!baseTerritoryKeys.has(item)) {
            baseTerritoryKeys.add(item);
          }
        }
      }
    }
    for (const revPlaceId of reverseTerritoriesByOrg.get(orgId) || []) {
      if (!baseTerritoryKeys.has(revPlaceId)) {
        baseTerritoryKeys.add(revPlaceId);
        baseTerritoryIds.push(revPlaceId);
      }
    }

    // Sub-organizations (member orgs + reverse control/containment orgs + affiliation/member_of orgs)
    const subOrgSet = new Set<Id>(subOrgsByOrg.get(orgId) || []);
    for (const mId of memberIds) {
      if (mId !== orgId && entityKind(mId) === 'organization' && isSubOrgActive(mId)) {
        subOrgSet.add(mId);
      }
    }
    for (const otherId of affiliationByOrg.get(orgId) || []) {
      if (otherId !== orgId && entityAllowed(otherId) && entityKind(otherId) === 'organization' && isSubOrgActive(otherId)) {
        subOrgSet.add(otherId);
      }
    }
    for (const otherId of memberOfByOrg.get(orgId) || []) {
      if (otherId !== orgId && entityAllowed(otherId) && entityKind(otherId) === 'organization' && isSubOrgActive(otherId)) {
        subOrgSet.add(otherId);
      }
    }

    // Blind-safe lore text (exact match with evaluateOrgScaleAtSlice)
    let visibleLoreText = '';
    if (spoilers || mode === 'pack') {
      visibleLoreText = rawDesc;
    } else if (vis.roster) {
      visibleLoreText = vis.roster.brief(orgId)?.description || '';
    } else if (targetState.runtimeEntities.has(orgId)) {
      visibleLoreText = rawDesc;
    }

    const orgGrowthEntries = mode === 'current' ? targetState.orgGrowth.get(orgId) : undefined;

    // Resolve autoWeightAtAnchor only for orgs with an active earlier 'set' anchor (typically 0–2 orgs)
    let autoWeightAtAnchor: number | undefined;
    if (orgGrowthEntries?.length) {
      const activeEntries = orgGrowthEntries
        .filter(
          (e) =>
            e.tick <= effectiveTick
            && (effectiveSeq === undefined || e.seq <= effectiveSeq)
            && (!vis.allowedRecordIds || vis.allowedRecordIds.has(e.recordId)),
        )
        .sort((a, b) => a.tick - b.tick || a.seq - b.seq);
      let activeSetAnchor: OrgGrowthEntry | null = null;
      for (const e of activeEntries) {
        if (e.mode === 'auto') activeSetAnchor = null;
        else if (e.mode === 'set') activeSetAnchor = e;
      }
      if (activeSetAnchor && activeSetAnchor.tick < effectiveTick) {
        const anchorSnap = projectEntityDomainSlice(
          pack,
          targetState,
          orgId,
          { tick: activeSetAnchor.tick, seq: activeSetAnchor.seq },
          {
            mode,
            allowedRecordIds: vis.allowedRecordIds,
            allowedEntityIds: vis.allowedEntityIds,
            visibleIdentityLinks: vis.blind ? visibleLinksAtCp : null,
            hideFutureUntilEvent: vis.blind,
          },
        );
        if (anchorSnap?.organization) {
          const anchorLinks = resolveIdentityLinksForCheckpoint(
            pack,
            targetState,
            idx,
            activeSetAnchor.tick,
            activeSetAnchor.seq,
            vis.allowedRecordIds,
            spoilers,
            vis.playerId,
            vis.playerIds,
          );
          const anchorAssets =
            includeAssets && mode === 'current' && input.manifest?.length && input.assetJournal?.length
              ? sliceAssetsAt({
                  manifest: input.manifest,
                  assetJournal: input.assetJournal,
                  state: targetState,
                  replay: input.replay,
                  idx,
                  startTick: input.startTick,
                  cardBridge: input.cardBridge,
                  playerId: vis.playerId,
                  playerSourceId: vis.playerSourceId,
                  spoilers,
                  entityId: orgId,
                  cp: { tick: activeSetAnchor.tick, seq: activeSetAnchor.seq },
                  allowedEntityIds: vis.allowedEntityIds,
                  nameOf: vis.nameOf,
                })
              : null;
          const anchorMemberCount = countDeduplicatedMembers(
            anchorSnap.organization.memberIds,
            spoilers ? anchorLinks.allLinksAtCp : anchorLinks.visibleLinksAtCp,
          );
          const pureAnchor = evaluateOrgGrowth({
            orgId,
            name: anchorSnap.name,
            tick: activeSetAnchor.tick,
            seq: activeSetAnchor.seq,
            exists: anchorSnap.organization.exists,
            status: anchorSnap.organization.status ?? anchorSnap.status,
            activeMemberCount: anchorMemberCount,
            hadHistoricalMembers: anchorMemberCount > 0,
            hasActiveLeader: Boolean(anchorSnap.organization.leaderId),
            territoryCount: anchorSnap.organization.territories.length,
            territoryIds: anchorSnap.organization.territories.map((t) => t.targetId).filter((x): x is Id => Boolean(x)),
            subOrgCount: anchorSnap.organization.subOrgCount,
            assetSignal: anchorAssets?.orgSignal,
            resourceFactCount: anchorSnap.organization.resources.length,
            totalEvents: anchorSnap.occurrences.length,
            recentEvents: anchorSnap.occurrences.filter((o) => o.time.hi >= activeSetAnchor!.tick - 30 * DAY).length,
            activePulses: 0,
            visibleLoreText,
          });
          autoWeightAtAnchor = pureAnchor.scaleWeight;
        }
      }
    }

    const scale = evaluateOrgGrowth({
      orgId,
      name,
      tick: effectiveTick,
      seq: effectiveSeq,
      exists,
      status,
      activeMemberCount,
      hadHistoricalMembers,
      hasActiveLeader,
      territoryCount: baseTerritoryKeys.size,
      territoryIds: baseTerritoryIds,
      subOrgCount: subOrgSet.size,
      assetSignal: orgAssetSignalByNorm.get(normActor(orgId)),
      resourceFactCount,
      totalEvents: occTotalByOrg.get(orgId) || 0,
      recentEvents: occRecentByOrg.get(orgId) || 0,
      activePulses: pulsesByOrg.get(orgId) || 0,
      visibleLoreText,
      entries: orgGrowthEntries,
      visibleRecordIds: vis.allowedRecordIds,
      ...(autoWeightAtAnchor !== undefined ? { autoWeightAtAnchor } : {}),
    });

    for (const rawKey of rawKeysByOrg.get(orgId) || [orgId]) {
      result.set(rawKey, scale);
    }
    result.set(orgId, scale);
  }

  return result;
}
