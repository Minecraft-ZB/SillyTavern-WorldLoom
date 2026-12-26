// Pure domain temporal slice projection engine (M24 / M25).
// Projects an entity's state at any checkpoint (tick, optional eventId/seq) over either:
//   - 'pack': deterministic original-story timeline (cached per LoadedPack via WeakMap)
//   - 'current': live replayed WorldState with strict checkpoint & visibility filtering
//
// Strict boundary invariants:
// - Pure domain layer: imports only domain/*, ../combat/state, and ../hostility/state.
// - Never reads `.aspects` directly; reads aspects exclusively via aspectWritten + versionNow/holdsNow.
// - Zero side effects, zero mutation of pack or state.
import { clothingValue, sceneSuperseded } from './scene-state';
import type {
  CombatSource,
  FactDelta,
  FactValue,
  Id,
  LedgerRecord,
  Occurrence,
  PackEntity,
  StoryTime,
} from './types';
import type { LoadedPack } from './pack';
import { normalizeName, pairKey } from './pack';
import type { Checkpoint, Disposition, OccurrenceEntry, Transition, WorldState } from './reducer';
import { activeTimelineRecords, applyRecord, emptyState, factAt, factKey, LOCATION } from './reducer';
import { aspectWritten, holdsNow, versionNow, type Ability, type AspectsNow } from './aspects';
import { NAMED_KINDS, namesAt, type NameNow } from './names';
import { mergeRelation, PLAYER_PREFIX, type RelationBody, type RelationNow } from './world-query';
import {
  identityLinkPairKey,
  mindClusterOf,
  resolveIdentityLinks,
  sameBodyPeers,
  type ResolvedIdentityLink,
} from './identity-links';
import {
  cloneTravelerAssetItem,
  cloneTravelerMemoryEntry,
  isTravelerEntity,
  temporalStateSignature,
  type TravelerAssetItem,
  type TravelerCarryEntity,
  type TravelerMemoryEntry,
} from './time-travel';
import { effectToDelta, withOutcomes } from './delta';
import { toTick } from './time';
import { combatNodes, type LinkNow, type StatusNow, type Style } from '../combat/state';
import { grudgesNow, type Grudge } from '../hostility/state';

// -------------------------------------------------------------------------------------------------
// Exported Types

export type SliceMode = 'current' | 'pack';

export interface SliceCheckpoint {
  tick: number;
  eventId?: Id;
  seq?: number;
  milestoneId?: string;
}

export interface DomainSliceOptions {
  mode: SliceMode;
  allowedRecordIds?: ReadonlySet<string> | null;
  allowedEntityIds?: ReadonlySet<Id> | null;
  visibleIdentityLinks?: readonly ResolvedIdentityLink[] | null;
  hideFutureUntilEvent?: boolean;
}

export interface PackTimelineEventEntry {
  eventId: Id;
  seq: number;
  lo: number;
  hi: number;
  exact: boolean;
  recordId: string;
  occurrenceId: string;
}

export interface PackTimelineCache {
  packHash: string;
  state: WorldState;
  eventSeqMap: Map<Id, number>;
  eventTimeMap: Map<Id, PackTimelineEventEntry>;
  /** Ordered pack events by (lo, seq) for O(log T) checkpoint queries. */
  events: PackTimelineEventEntry[];
  startTick: number;
  endTick: number;
}

export interface DomainFactSlice {
  predicate: Id;
  value: FactValue;
  validFrom: number;
  endsAt?: number;
  supportRecordId?: string;
  uncertain: boolean;
}

export interface DomainCombatSlice {
  statuses: StatusNow[];
  links: LinkNow[];
  style: { style: Style; source: CombatSource | 'pack' } | null;
}

export interface DomainRelationSlice {
  other: Id;
  otherName: string;
  rel: RelationNow;
}

export interface DomainOrgTerritory {
  predicate: Id;
  targetId?: Id;
  targetName?: string;
  value: FactValue;
  direction: 'direct' | 'reverse';
}

export interface DomainOrganizationSlice {
  leaderId: Id | null;
  leaderName: string | null;
  memberIds: Id[];
  memberNames: string[];
  memberSource: 'members' | 'affiliation' | 'member_of' | 'none';
  exists: boolean | null;
  status: string | null;
  territories: DomainOrgTerritory[];
  subOrgIds: Id[];
  subOrgCount: number;
  resources: DomainFactSlice[];
}

export type DomainOccurrenceRole = 'actor' | 'affected' | 'location' | 'pack';

export interface DomainOccurrenceSlice {
  occurrenceId: string;
  recordId: string;
  seq: number;
  title: string;
  account: string;
  time: StoryTime;
  origin: Occurrence['origin'];
  roles: DomainOccurrenceRole[];
  packEventId?: Id;
  actors: Id[];
  affected: Id[];
  locations: Id[];
  anonymous?: true;
  unverified?: true;
  channel?: Occurrence['channel'];
  channelNote?: string;
  undated?: true;
}

export interface DomainEntitySlice {
  entityId: Id;
  kind: PackEntity['kind'];
  mode: SliceMode;
  cp: SliceCheckpoint;
  effectiveTick: number;
  name: string;
  aliases: string[];
  activeNames: NameNow[];
  description: string;
  alive: boolean | null;
  status: string | null;
  locationId: Id | null;
  locationName: string | null;
  facts: DomainFactSlice[];
  aspects: AspectsNow;
  combat: DomainCombatSlice;
  relations: DomainRelationSlice[];
  grudges: Grudge[];
  identityLinks: ResolvedIdentityLink[];
  organization: DomainOrganizationSlice | null;
  occurrences: DomainOccurrenceSlice[];
  /** M28 temporal navigation traveler overlay metadata (strictly omitted for non-traveler native entities). */
  isTimeTraveler?: boolean;
  carriedFromTick?: number;
  carriedMemories?: TravelerMemoryEntry[];
  carriedItems?: TravelerAssetItem[];
}

export type DomainMilestoneKind = 'start' | 'fact' | 'aspect' | 'relation' | 'combat' | 'occurrence';

export interface DomainMilestoneTick {
  tick: number;
  seq?: number;
  eventId?: Id;
  kind: DomainMilestoneKind;
  title: string;
  occurrenceIds?: string[];
}

// -------------------------------------------------------------------------------------------------
// Constants & Readers

const READ_WRITTEN = aspectWritten([
  'nature',
  'mind',
  'combat_style',
  'abilities',
  'setting',
  'fighting',
] as const);

const RANK: Record<CombatSource | 'pack', number> = {
  ui: 5,
  persona: 4,
  play: 3,
  pack: 2,
  fill: 1,
};

const CONTAINMENT_RE = /(located|location|parent|part.?of|within|inside|contain|district|area|region|位于|所在|属于|内)/i;
const ORG_TERRITORY_RE = /(located|location|headquarters|hq|base|territory|territories|district|area|region|parent|part.?of|within|inside|contain|domain|stronghold|turf|位于|所在|属于|内|据点|驻地|总部|领地|辖区|地盘)/i;
const REVERSE_CONTROL_RE = /(controlled_by|controller|owner|owned_by|ruled_by|faction|organization|org|affiliation|belongs_to|held_by|governed_by|occupied_by|控制|所属|归属|管辖|占领)/i;
const ORG_RESOURCE_RE = /(influence|reputation|prestige|wealth|resources|funding|assets|strength|power|manpower|size|scale|treasury|影响力|声望|威望|财富|资源|资金|实力|规模)/i;

const LOCATION_PRED_PRIORITY = ['location', 'located_at', 'at', 'headquarters', 'hq', 'base'] as const;

const MILESTONE_KIND_ORDER: Record<DomainMilestoneKind, number> = {
  start: 0,
  occurrence: 1,
  aspect: 2,
  fact: 3,
  relation: 4,
  combat: 5,
};

const cmpStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// -------------------------------------------------------------------------------------------------
// Pack Timeline Cache (WeakMap<LoadedPack, PackTimelineCache>)

const packTimelineCache = new WeakMap<LoadedPack, PackTimelineCache>();

/**
 * Deterministic original-story WorldState and event sequence index for a LoadedPack.
 * Built once per LoadedPack instance and cached in a WeakMap for O(log T) slice queries.
 */
export function getPackTimeline(pack: LoadedPack): PackTimelineCache {
  const cached = packTimelineCache.get(pack);
  if (cached) return cached;

  const startTick = Math.min(pack.coverage.start, toTick(pack.pack.initial_state.at));
  let endTick = pack.coverage.end;
  const state = emptyState(pack);
  const packShort = pack.hash.slice(0, 12);

  const initRec: LedgerRecord = {
    recordId: `pack-init-${packShort}`,
    commitId: `pack-init-${packShort}`,
    branchId: 'pack',
    sequence: 1,
    kind: 'initial_bootstrap',
    storyTime: { lo: startTick, hi: startTick, precision: 'minute' },
    sourceRefs: [],
    factsSetOrUnset: pack.pack.initial_state.facts.map((f) => ({
      op: 'set',
      entity_id: f.fact.entity_id,
      predicate: f.fact.predicate,
      value: f.fact.value,
    })),
    eventOccurrenceIds: [],
    visibility: { mode: 'public', knower_ids: [] },
    summary: `Pack baseline (${pack.pack.pack_id}@${pack.pack.pack_version})`,
    evidenceKind: 'bootstrap',
  };
  applyRecord(state, initRec);

  const eventSeqMap = new Map<Id, number>();
  const eventTimeMap = new Map<Id, PackTimelineEventEntry>();
  const events: PackTimelineEventEntry[] = [];
  let nextSeq = 2;

  for (const t of pack.timeIndex) {
    const ev = pack.events.get(t.id);
    if (!ev) continue;
    const seq = nextSeq++;
    const recordId = `pack-ev-${ev.id}`;
    const occurrenceId = `pack-occ-${ev.id}`;
    const when: StoryTime = {
      lo: t.lo,
      hi: t.hi,
      precision: t.lo === t.hi ? 'minute' : 'range',
    };
    const deltas: FactDelta[] = withOutcomes(ev.canonical_effects.map(effectToDelta), ev.outcomes);
    const occ: Occurrence = {
      occurrenceId,
      title: ev.title,
      account: ev.summary,
      actors: [...ev.entity_ids],
      affected: [...ev.entity_ids],
      locations: [...ev.location_ids],
      time: when,
      outcome: deltas,
      causes: [],
      refPhrases: [ev.title],
      packEventId: ev.id,
      origin: 'canon',
      visibility: ev.visibility,
    };
    const rec: LedgerRecord = {
      recordId,
      commitId: recordId,
      branchId: 'pack',
      sequence: seq,
      kind: 'canon_occurrence',
      storyTime: when,
      sourceRefs: [],
      factsSetOrUnset: deltas,
      eventOccurrenceIds: [occurrenceId],
      occurrences: [occ],
      visibility: ev.visibility,
      summary: ev.title,
      evidenceKind: 'adjudication',
      packEventId: ev.id,
      disposition: 'occurred',
      dispositionReason: 'original pack timeline',
    };
    applyRecord(state, rec);
    if (t.hi > endTick) endTick = t.hi;

    const entry: PackTimelineEventEntry = {
      eventId: ev.id,
      seq,
      lo: t.lo,
      hi: t.hi,
      exact: t.exact,
      recordId,
      occurrenceId,
    };
    eventSeqMap.set(ev.id, seq);
    eventTimeMap.set(ev.id, entry);
    events.push(entry);
  }

  state.clock = { lo: endTick, hi: endTick, precision: 'minute' };

  const result: PackTimelineCache = {
    packHash: pack.hash,
    state,
    eventSeqMap,
    eventTimeMap,
    events,
    startTick,
    endTick,
  };
  packTimelineCache.set(pack, result);
  return result;
}

// -------------------------------------------------------------------------------------------------
// Lightweight State Index Cache (O(1) entity lookup for 60fps sampling, auto-invalidated on mutation)

interface StateIndexCache {
  sigRecords: number;
  sigLastSeq: number;
  sigFacts: number;
  sigOccurrences: number;
  sigEpoch: number;
  sigTemporal: string;
  activeRecords: LedgerRecord[];
  predsByEntity: Map<Id, Id[]>;
  holderEntities: Id[];
  membersEntities: Id[];
  affiliationEntities: Id[];
  memberOfEntities: Id[];
  controlFactKeys: { entity: Id; predicate: Id }[];
  occurrencesByEntity: Map<Id, OccurrenceEntry[]>;
}

const stateIndexCache = new WeakMap<WorldState, StateIndexCache>();

function getStateIndex(pack: LoadedPack, state: WorldState): StateIndexCache {
  const curEpoch = state.temporal?.epoch ?? 0;
  const curTemporalSig = temporalStateSignature(state.temporal);
  const existing = stateIndexCache.get(state);
  if (
    existing
    && existing.sigRecords === state.records.length
    && existing.sigLastSeq === state.lastSeq
    && existing.sigFacts === state.facts.size
    && existing.sigOccurrences === state.occurrences.size
    && existing.sigEpoch === curEpoch
    && existing.sigTemporal === curTemporalSig
  ) {
    return existing;
  }

  const predsByEntity = new Map<Id, Id[]>();
  const holderEntities: Id[] = [];
  const membersEntities: Id[] = [];
  const affiliationEntities: Id[] = [];
  const memberOfEntities: Id[] = [];
  const controlFactKeys: { entity: Id; predicate: Id }[] = [];

  for (const k of state.facts.keys()) {
    const idx = k.indexOf('|');
    if (idx < 0) continue;
    const entity = k.slice(0, idx);
    const pred = k.slice(idx + 1);
    let list = predsByEntity.get(entity);
    if (!list) {
      list = [];
      predsByEntity.set(entity, list);
    }
    list.push(pred);
    if (pred === 'holder') holderEntities.push(entity);
    else if (pred === 'members') membersEntities.push(entity);
    else if (pred === 'affiliation') affiliationEntities.push(entity);
    else if (pred === 'member_of') memberOfEntities.push(entity);
    if (REVERSE_CONTROL_RE.test(pred) || CONTAINMENT_RE.test(pred)) {
      controlFactKeys.push({ entity, predicate: pred });
    }
  }
  for (const list of predsByEntity.values()) list.sort(cmpStr);

  const occurrencesByEntity = new Map<Id, OccurrenceEntry[]>();
  const addOccFor = (id: Id, occ: OccurrenceEntry, seen: Set<Id>) => {
    if (seen.has(id)) return;
    seen.add(id);
    let list = occurrencesByEntity.get(id);
    if (!list) {
      list = [];
      occurrencesByEntity.set(id, list);
    }
    list.push(occ);
  };
  for (const occ of state.occurrences.values()) {
    const seen = new Set<Id>();
    if (!occ.anonymous) {
      for (const id of occ.actors) addOccFor(id, occ, seen);
    }
    for (const id of occ.affected) addOccFor(id, occ, seen);
    for (const id of occ.locations) addOccFor(id, occ, seen);
    if (occ.packEventId && !occ.anonymous) {
      const pe = pack.events.get(occ.packEventId);
      if (pe) {
        for (const id of pe.entity_ids) addOccFor(id, occ, seen);
        for (const id of pe.location_ids) addOccFor(id, occ, seen);
      }
    }
  }
  for (const list of occurrencesByEntity.values()) {
    list.sort((a, b) => a.time.lo - b.time.lo || a.seq - b.seq || cmpStr(a.occurrenceId, b.occurrenceId));
  }

  const built: StateIndexCache = {
    sigRecords: state.records.length,
    sigLastSeq: state.lastSeq,
    sigFacts: state.facts.size,
    sigOccurrences: state.occurrences.size,
    sigEpoch: curEpoch,
    sigTemporal: curTemporalSig,
    activeRecords: curEpoch > 0 ? activeTimelineRecords(state.records) : state.records,
    predsByEntity,
    holderEntities,
    membersEntities,
    affiliationEntities,
    memberOfEntities,
    controlFactKeys,
    occurrencesByEntity,
  };
  stateIndexCache.set(state, built);
  return built;
}

/** Binary search: count of items with `item.time.lo <= tick` in a list sorted by `time.lo`. */
function upperBoundOccurrences(list: readonly OccurrenceEntry[], tick: number): number {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (list[mid].time.lo <= tick) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

// -------------------------------------------------------------------------------------------------
// Internal Helpers

interface SliceContext {
  pack: LoadedPack;
  state: WorldState;
  packCache: PackTimelineCache | null;
  mode: SliceMode;
  tick: number;
  seq: number | undefined;
  allowedRecordIds: ReadonlySet<string> | null;
  allowedEntityIds: ReadonlySet<Id> | null;
  visibleIdentityLinks: readonly ResolvedIdentityLink[] | null;
  hideFutureUntilEvent: boolean;
  index: StateIndexCache;
  dispositionCache: Map<Id, Disposition | null>;
}

function recordAllowed(ctx: SliceContext, recordId: string | undefined): boolean {
  if (!ctx.allowedRecordIds) return true;
  if (!recordId) return true;
  return ctx.allowedRecordIds.has(recordId);
}

function entityAllowed(ctx: SliceContext, id: Id): boolean {
  if (!ctx.allowedEntityIds) return true;
  return ctx.allowedEntityIds.has(id);
}

function seqAllowed(ctx: SliceContext, seq: number | undefined): boolean {
  return ctx.seq === undefined || seq === undefined || seq <= ctx.seq;
}

function entityExistsIn(pack: LoadedPack, state: WorldState, id: Id): boolean {
  return pack.entities.has(id) || state.runtimeEntities.has(id);
}

function entityKindOf(pack: LoadedPack, state: WorldState, id: Id): PackEntity['kind'] {
  return pack.entities.get(id)?.kind || state.runtimeEntities.get(id)?.kind || 'other';
}

function resolveEntityIdentityAt(
  ctx: SliceContext,
  id: Id,
): { name: string; aliases: string[]; description: string; kind: PackEntity['kind'] } {
  const pe = ctx.pack.entities.get(id);
  if (pe) {
    return {
      name: pe.name,
      aliases: [...pe.aliases],
      description: pe.static_description,
      kind: pe.kind,
    };
  }
  const latest = ctx.state.runtimeEntities.get(id);
  if (!latest) {
    return { name: id, aliases: [], description: '', kind: 'other' };
  }
  // Reconstruct runtime entity name/aliases/description up to checkpoint so future renames do not bleed backwards.
  let cur: { name: string; aliases: string[]; description: string; kind: PackEntity['kind'] } | null = null;
  for (const rec of ctx.index.activeRecords) {
    if (rec.storyTime.lo > ctx.tick || !seqAllowed(ctx, rec.sequence) || !recordAllowed(ctx, rec.recordId)) continue;
    for (const re of rec.runtimeEntities || []) {
      if (re.id !== id) continue;
      if (!cur || rec.kind === 'persona_seed') {
        cur = { name: re.name, aliases: [...re.aliases], description: re.description, kind: re.kind };
      }
    }
    for (const r of rec.renames || []) {
      if (r.id !== id || !cur || cur.name === r.name) continue;
      const aliases = [...new Set([...cur.aliases, cur.name])].filter((x) => x !== r.name);
      cur = { ...cur, name: r.name, aliases };
    }
  }
  if (cur) return cur;
  return {
    name: latest.name,
    aliases: [...latest.aliases],
    description: latest.description,
    kind: latest.kind,
  };
}

function entityNameAt(ctx: SliceContext, id: Id): string {
  const pe = ctx.pack.entities.get(id);
  if (pe) return pe.name;
  if (!ctx.state.runtimeEntities.has(id)) return id;
  return resolveEntityIdentityAt(ctx, id).name;
}

/** Disposition of a pack event as it stands at the checkpoint (respecting tick, seq, allowedRecordIds, and overrides). */
function dispositionAt(ctx: SliceContext, eventId: Id): Disposition | null {
  if (ctx.dispositionCache.has(eventId)) return ctx.dispositionCache.get(eventId)!;

  if (ctx.mode === 'pack' && ctx.packCache) {
    const meta = ctx.packCache.eventTimeMap.get(eventId);
    if (!meta || meta.lo > ctx.tick || !seqAllowed(ctx, meta.seq) || !recordAllowed(ctx, meta.recordId)) {
      ctx.dispositionCache.set(eventId, null);
      return null;
    }
    const d: Disposition = {
      disposition: 'occurred',
      recordId: meta.recordId,
      occurrenceId: meta.occurrenceId,
      tick: meta.lo,
      seq: meta.seq,
    };
    ctx.dispositionCache.set(eventId, d);
    return d;
  }

  const head = ctx.state.dispositions.get(eventId);
  if (!head) {
    ctx.dispositionCache.set(eventId, null);
    return null;
  }
  if (head.tick <= ctx.tick && seqAllowed(ctx, head.seq) && recordAllowed(ctx, head.recordId)) {
    ctx.dispositionCache.set(eventId, head);
    return head;
  }
  // Head disposition is after checkpoint or disallowed: check if an earlier disposition record existed before cp.
  let found: Disposition | null = null;
  for (const rec of ctx.index.activeRecords) {
    if (rec.packEventId !== eventId || !rec.disposition) continue;
    if (rec.storyTime.lo > ctx.tick || !seqAllowed(ctx, rec.sequence) || !recordAllowed(ctx, rec.recordId)) continue;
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
  ctx.dispositionCache.set(eventId, found);
  return found;
}

function occurredAt(ctx: SliceContext, eventId?: Id | null): boolean {
  if (!eventId) return false;
  return dispositionAt(ctx, eventId)?.disposition === 'occurred';
}

function transitionOverAt(ctx: SliceContext, t: Transition): boolean {
  if (t.end !== undefined && ctx.tick >= t.end) return true;
  if (!t.untilEvent) return false;
  const d = dispositionAt(ctx, t.untilEvent);
  return !!d && d.tick <= ctx.tick && d.tick >= t.tick;
}

/**
 * Checkpoint-exact fact query reusing reducer.factAt on the fast path, and falling back to
 * visibility/seq-aware transition filtering when allowedRecordIds or checkpoint-bounded untilEvent applies.
 */
function factAtSlice(
  ctx: SliceContext,
  entity: Id,
  predicate: Id,
): { known: boolean; value?: FactValue; validFrom?: number; endsAt?: number; supportRecordId?: string; uncertain: boolean } {
  const reducerCp: Checkpoint = ctx.seq !== undefined ? { tick: ctx.tick, seq: ctx.seq } : { tick: ctx.tick };
  const list = ctx.state.facts.get(factKey(entity, predicate));
  if (!list || !list.length) return { known: false, uncertain: false };

  // Fast path: when no record filter is active and no transition has an untilEvent needing seq-bounded disposition check
  const needsCustomFilter =
    ctx.allowedRecordIds !== null
    || (ctx.seq !== undefined && list.some((t) => t.untilEvent !== undefined));

  if (!needsCustomFilter) {
    const f = factAt(ctx.state, entity, predicate, reducerCp);
    return {
      known: f.known,
      value: f.value,
      validFrom: f.validFrom,
      endsAt: f.endsAt,
      supportRecordId: f.supportRecordId,
      uncertain: f.uncertain.length > 0,
    };
  }

  if (predicate === LOCATION) {
    let latest: Transition | undefined;
    let uncertain = false;
    for (const t of list) {
      if (!seqAllowed(ctx, t.seq)) continue;
      if (t.tick > ctx.tick) continue;
      if (!recordAllowed(ctx, t.recordId)) continue;
      if (t.tickHi > ctx.tick && t.tick < ctx.tick) uncertain = true;
      latest = t;
    }
    if (!latest || latest.op === 'unset' || transitionOverAt(ctx, latest)) {
      return { known: false, supportRecordId: latest?.recordId, uncertain };
    }
    return {
      known: true,
      value: latest.value,
      validFrom: latest.tick,
      ...(latest.end !== undefined ? { endsAt: latest.end } : {}),
      supportRecordId: latest.recordId,
      uncertain,
    };
  }

  let cur: Transition | undefined;
  let uncertain = false;
  for (const t of list) {
    if (!seqAllowed(ctx, t.seq)) continue;
    if (t.tick > ctx.tick) continue;
    if (!recordAllowed(ctx, t.recordId)) continue;
    if (t.tickHi > ctx.tick && t.tick < ctx.tick) uncertain = true;
    if (transitionOverAt(ctx, t)) continue;
    cur = t;
  }
  const value = clothingValue(predicate, cur?.value);
  if (!cur || cur.op === 'unset' || value === undefined || sceneSuperseded(ctx.state, entity, predicate, cur.value, cur, reducerCp, id => recordAllowed(ctx, id))) {
    return { known: false, supportRecordId: cur?.recordId, uncertain };
  }
  return {
    known: true,
    value,
    validFrom: cur.tick,
    ...(cur.end !== undefined ? { endsAt: cur.end } : {}),
    supportRecordId: cur.recordId,
    uncertain,
  };
}

function filterFactValueByAllowedEntities(ctx: SliceContext, predicate: Id, value: FactValue): { keep: boolean; value: FactValue } {
  if (!ctx.allowedEntityIds) return { keep: true, value };
  const pd = ctx.pack.predicates.get(predicate);
  if (Array.isArray(value)) {
    const isEntitySet = pd?.value_type === 'entity_set';
    const filtered = value.filter((item) => {
      if (isEntitySet || entityExistsIn(ctx.pack, ctx.state, item)) return entityAllowed(ctx, item);
      return true;
    });
    return { keep: true, value: filtered };
  }
  if (typeof value === 'string') {
    if (pd?.value_type === 'entity_ref' || entityExistsIn(ctx.pack, ctx.state, value)) {
      if (!entityAllowed(ctx, value)) return { keep: false, value };
    }
  }
  return { keep: true, value };
}

function stripFutureUntil<T extends { until_event?: Id | null }>(ctx: SliceContext, item: T): T {
  if (!ctx.hideFutureUntilEvent || !item.until_event || occurredAt(ctx, item.until_event)) return item;
  const copy = { ...item };
  delete copy.until_event;
  return copy;
}

/** Checkpoint-aware aspects reader built exclusively on aspectWritten + versionNow/holdsNow (0 direct `.aspects`). */
function aspectsAt(ctx: SliceContext, entityId: Id): AspectsNow {
  const written = READ_WRITTEN({ pack: ctx.pack, state: ctx.state }, entityId);
  const occ = (evId?: Id | null) => occurredAt(ctx, evId);

  const rawNature = versionNow(written.nature, occ);
  const nature = rawNature ? { version: stripFutureUntil(ctx, rawNature.version), index: rawNature.index } : null;

  const rawStyle = versionNow(written.combat_style, occ);
  const combat_style = rawStyle ? { version: stripFutureUntil(ctx, rawStyle.version), index: rawStyle.index } : null;

  const activeAbilitiesRaw = (written.abilities || []).filter((a) => holdsNow(a, occ));
  const activeAbilityIds = new Set(activeAbilitiesRaw.map((a) => a.id));
  const abilities = activeAbilitiesRaw
    .filter((a) => a.of === undefined || activeAbilityIds.has(a.of))
    .map((a) => stripFutureUntil(ctx, a));

  const setting = (written.setting || [])
    .filter((s) => holdsNow(s, occ))
    .map((s) => stripFutureUntil(ctx, s));

  return {
    nature,
    mind: written.mind || null,
    combat_style,
    abilities,
    setting,
    fighting: written.fighting || null,
  };
}

/** Checkpoint-aware combat statuses (fixes combat/state.ts:172 missing eventEnds check + seq/allowedRecordIds). */
function combatStatusesAt(ctx: SliceContext, entityId: Id): StatusNow[] {
  const by = new Map<string, StatusNow>();
  const ordered = ctx.state.combat.statuses
    .filter((s) => s.entity === entityId && s.tick <= ctx.tick && seqAllowed(ctx, s.seq) && recordAllowed(ctx, s.recordId))
    .sort((a, b) => a.seq - b.seq);

  for (const s of ordered) {
    const k = normalizeName(s.text);
    if (s.removed) by.delete(k);
    else by.set(k, s);
  }

  const fightsUpToCp = ctx.state.combat.fights.filter(
    (f) => f.tick <= ctx.tick && seqAllowed(ctx, f.seq) && recordAllowed(ctx, f.recordId),
  );

  const out: StatusNow[] = [];
  for (const s of by.values()) {
    if (sceneSuperseded(ctx.state, entityId, 'combat', s.text, s, { tick: ctx.tick, seq: ctx.seq }, id => recordAllowed(ctx, id))) continue;
    const u = s.until;
    if (u && u !== 'lasting' && 'minutes' in u) {
      const end = s.tick + Math.max(1, Math.round(u.minutes));
      if (ctx.tick >= end) continue;
      out.push({ ...s, endsAt: end });
      continue;
    }
    if (u && u !== 'lasting' && 'event' in u) {
      const eventEnd = ctx.state.eventEnds.get(u.event);
      if (eventEnd !== undefined && ctx.tick >= eventEnd) continue;
      const d = dispositionAt(ctx, u.event);
      if (d && d.tick >= s.tick && d.tick <= ctx.tick) continue;
      if (s.while && fightsUpToCp.some((f) => f.seq >= s.seq && (!f.ongoing || f.ended?.includes(s.while!)))) continue;
      out.push(eventEnd !== undefined ? { ...s, endsAt: eventEnd } : s);
      continue;
    }
    if (s.while && fightsUpToCp.some((f) => f.seq >= s.seq && (!f.ongoing || f.ended?.includes(s.while!)))) continue;
    out.push(s);
  }
  return out;
}

/** Objects held by `entityId` and organizations `entityId` belongs to (transitively) at checkpoint. */
function combatTiesAt(ctx: SliceContext, entityId: Id): { holds: Id[]; memberOf: Id[] } {
  const holds: Id[] = [];
  for (const objId of ctx.index.holderEntities) {
    if (!entityAllowed(ctx, objId)) continue;
    const f = factAtSlice(ctx, objId, 'holder');
    if (!f.known) continue;
    if (f.value === entityId || (Array.isArray(f.value) && f.value.includes(entityId))) {
      holds.push(objId);
    }
  }

  const directMemberOf = new Map<Id, Id[]>();
  for (const orgId of ctx.index.membersEntities) {
    if (!entityAllowed(ctx, orgId)) continue;
    const f = factAtSlice(ctx, orgId, 'members');
    if (!f.known) continue;
    for (const who of [f.value].flat()) {
      if (typeof who !== 'string') continue;
      const list = directMemberOf.get(who);
      if (list) list.push(orgId);
      else directMemberOf.set(who, [orgId]);
    }
  }

  const initial = directMemberOf.get(entityId) || [];
  const all = new Set<Id>(initial);
  const todo = [...initial];
  while (todo.length) {
    const cur = todo.pop()!;
    for (const parent of directMemberOf.get(cur) || []) {
      if (!all.has(parent) && parent !== entityId) {
        all.add(parent);
        todo.push(parent);
      }
    }
  }
  return { holds, memberOf: [...all] };
}

/** Checkpoint-aware combat links preserving RANK precedence and checkpoint-sliced aspects/ties/statuses. */
function combatLinksAt(
  ctx: SliceContext,
  entityId: Id,
  entityAspects: AspectsNow,
  statuses: readonly StatusNow[],
): LinkNow[] {
  const now = new Map<Id, LinkNow>();
  const nodes = combatNodes(ctx.pack, ctx.state);
  const baseSource: CombatSource | 'pack' = ctx.pack.entities.has(entityId) ? 'pack' : 'persona';

  const applyOwn = (a: AspectsNow, source: CombatSource | 'pack', via?: { id: Id; how: 'holds' | 'member' }) => {
    const through = via ? { via: via.id } : {};
    for (const l of a.setting) {
      if (!now.has(l.node)) {
        now.set(l.node, { node: l.node, label: l.label, source, ...through, ...(via ? { how: via.how } : {}) });
      }
    }
    const powers = a.abilities.filter((x) => x.of === undefined);
    const ordered = [
      ...powers.flatMap((p) => [p, ...a.abilities.filter((x) => x.of === p.id)]),
      ...a.abilities.filter((x) => x.of !== undefined && !powers.some((p) => p.id === x.of)),
    ];
    for (const x of ordered) {
      if (!now.has(x.id)) {
        now.set(
          x.id,
          x.of !== undefined
            ? { node: x.id, label: `use of ${x.of}`, source, ...through, how: via ? via.how : 'use' }
            : { node: x.id, label: 'has', source, ...through, how: via ? via.how : 'has' },
        );
      }
    }
  };

  applyOwn(entityAspects, baseSource);

  const ties = combatTiesAt(ctx, entityId);
  for (const [ids, how, label] of [
    [ties.holds, 'holds', 'holds'],
    [ties.memberOf, 'member', 'belongs to'],
  ] as const) {
    for (const id of ids) {
      if (nodes.has(id) && !now.has(id)) {
        now.set(id, { node: id, label, source: 'pack', via: id, how });
      }
      applyOwn(aspectsAt(ctx, id), 'pack', { id, how });
    }
  }

  const removedBy = new Map<Id, number>();
  const replayedLinks = ctx.state.combat.links
    .filter((c) => c.entity === entityId && c.tick <= ctx.tick && seqAllowed(ctx, c.seq) && recordAllowed(ctx, c.recordId))
    .sort((a, b) => a.seq - b.seq);

  for (const c of replayedLinks) {
    if (!nodes.has(c.node)) continue;
    const cur = now.get(c.node);
    const curRank = cur ? RANK[cur.source] : removedBy.get(c.node) ?? 0;
    if (c.source === 'fill' && (c.removed || curRank > RANK.fill)) continue;
    if (c.removed) {
      now.delete(c.node);
      removedBy.set(c.node, RANK[c.source]);
      continue;
    }
    now.set(c.node, { node: c.node, label: c.label, source: c.source, ...(c.quote ? { quote: c.quote } : {}) });
  }

  for (const s of statuses) {
    if (s.node && nodes.has(s.node) && !now.has(s.node)) {
      now.set(s.node, { node: s.node, label: s.text, source: s.source });
    }
  }
  return [...now.values()];
}

/** Checkpoint-aware combat style (pack/persona baseline + seq/tick-filtered runtime overrides). */
function combatStyleAt(
  ctx: SliceContext,
  entityId: Id,
  entityAspects: AspectsNow,
): { style: Style; source: CombatSource | 'pack' } | null {
  let best: { style: Style; source: CombatSource | 'pack'; rank: number } | null = null;
  const v = entityAspects.combat_style?.version;
  if (v) {
    const isPack = ctx.pack.entities.has(entityId);
    best = {
      style: { start: v.start, force: v.force, response: v.response, limit: v.limit, stop: v.stop },
      source: isPack ? 'pack' : 'persona',
      rank: isPack ? RANK.pack : RANK.persona,
    };
  }
  const styles = ctx.state.combat.styles
    .filter((s) => s.entity === entityId && s.tick <= ctx.tick && seqAllowed(ctx, s.seq) && recordAllowed(ctx, s.recordId))
    .sort((a, b) => a.seq - b.seq);
  for (const s of styles) {
    if (!best || RANK[s.source] >= best.rank) {
      best = { style: s.style, source: s.source, rank: RANK[s.source] };
    }
  }
  return best ? { style: best.style, source: best.source } : null;
}

/** Checkpoint-aware relations for `entityId` in both 'pack' and 'current' modes. */
function relationsAt(ctx: SliceContext, entityId: Id): DomainRelationSlice[] {
  const others = new Set<Id>();
  for (const k of ctx.pack.relationsOf.get(entityId) || []) {
    const [x, y] = k.split('|');
    const other = x === entityId ? y : x;
    if (entityAllowed(ctx, other)) others.add(other);
  }
  if (ctx.mode === 'current') {
    for (const c of ctx.state.relations) {
      if (c.tick > ctx.tick || !seqAllowed(ctx, c.seq) || !recordAllowed(ctx, c.recordId)) continue;
      if (!c.people.includes(entityId)) continue;
      const other = c.people[0] === entityId ? c.people[1] : c.people[0];
      if (entityAllowed(ctx, other)) others.add(other);
    }
  }

  const canonLineAt = (k: string, beforeSeq = Infinity): { index: number; since: number | null; broken: boolean } => {
    const r = ctx.pack.relations.get(k);
    let index = -1;
    let since: number | null = null;
    if (!r) return { index, since, broken: false };
    for (let i = 0; i < r.stages.length; i++) {
      const s = r.stages[i];
      if (s.from_event === null) {
        if (i === 0) index = 0;
        continue;
      }
      const d = dispositionAt(ctx, s.from_event);
      if (!d || d.seq >= beforeSeq) continue;
      if (d.disposition !== 'occurred') return { index, since, broken: true };
      index = i;
      since = d.tick;
    }
    return { index, since, broken: false };
  };

  const out: DomainRelationSlice[] = [];
  for (const other of [...others].sort(cmpStr)) {
    const k = pairKey(entityId, other);
    const r = ctx.pack.relations.get(k);
    const stageBody = (i: number): RelationBody | null =>
      r && i >= 0
        ? {
            bond: r.stages[i].bond,
            views: r.stages[i].views,
            ...(r.stages[i].together ? { together: r.stages[i].together } : {}),
          }
        : null;

    if (ctx.mode === 'pack') {
      let index = -1;
      let since: number | null = null;
      if (r) {
        for (let i = 0; i < r.stages.length; i++) {
          const s = r.stages[i];
          if (s.from_event === null) {
            if (i === 0) index = 0;
            continue;
          }
          if (!occurredAt(ctx, s.from_event)) continue;
          index = i;
          since = ctx.packCache?.eventTimeMap.get(s.from_event)?.lo ?? null;
        }
      }
      const body = stageBody(index);
      if (body && r) {
        out.push({
          other,
          otherName: entityNameAt(ctx, other),
          rel: { people: r.people, ...body, since, source: 'pack' },
        });
      }
      continue;
    }

    const changes = ctx.state.relations
      .filter(
        (c) =>
          pairKey(c.people[0], c.people[1]) === k
          && c.tick <= ctx.tick
          && seqAllowed(ctx, c.seq)
          && recordAllowed(ctx, c.recordId)
          && (!c.event || dispositionAt(ctx, c.event)?.recordId === c.eventRecord),
      )
      .sort((a, b) => a.seq - b.seq);

    if (!changes.length) {
      const line = canonLineAt(k);
      const body = stageBody(line.index);
      if (body && r) {
        out.push({
          other,
          otherName: entityNameAt(ctx, other),
          rel: { people: r.people, ...body, since: line.since, source: 'pack' },
        });
      }
      continue;
    }

    const line = canonLineAt(k, changes[0].seq);
    let body = stageBody(line.index);
    for (const c of changes) body = mergeRelation(body, c);
    const last = changes[changes.length - 1];
    if (body) {
      out.push({
        other,
        otherName: entityNameAt(ctx, other),
        rel: { people: r?.people || last.people, ...body, since: last.tick, source: last.source },
      });
    }
  }
  return out;
}

/** Checkpoint-aware grudges using explicit visibility-filtered identity links (0 secret alter-ego death side-channel). */
function grudgesAt(
  ctx: SliceContext,
  entityId: Id,
  allLinksAtCp: readonly ResolvedIdentityLink[],
): Grudge[] {
  const filteredGrudges = ctx.state.hostility.grudges
    .filter((g) => g.tick <= ctx.tick && seqAllowed(ctx, g.seq) && recordAllowed(ctx, g.recordId))
    .sort((a, b) => a.seq - b.seq);
  if (!filteredGrudges.length) return [];

  // Explicitly pass caller's visibility-filtered links (never undefined -> never fallback to raw state.identityLinks).
  const linksForGrudges: readonly ResolvedIdentityLink[] =
    ctx.visibleIdentityLinks !== null ? ctx.visibleIdentityLinks : allLinksAtCp;

  // Build minimal filtered alive-fact map so grudgesNow respects seq + allowedRecordIds on death checks too.
  const holders = new Set<Id>();
  for (const g of filteredGrudges) {
    holders.add(g.holder);
    for (const peer of sameBodyPeers(linksForGrudges, g.holder)) holders.add(peer);
  }

  const aliveFacts = new Map<string, Transition[]>();
  for (const id of holders) {
    const k = factKey(id, 'alive');
    const rawList = ctx.state.facts.get(k);
    if (!rawList?.length) continue;
    const filtered = rawList.filter((t) => seqAllowed(ctx, t.seq) && recordAllowed(ctx, t.recordId));
    if (filtered.length) aliveFacts.set(k, filtered);
  }

  const filteredDispositions = new Map<Id, Disposition>();
  for (const tList of aliveFacts.values()) {
    for (const t of tList) {
      if (!t.untilEvent || filteredDispositions.has(t.untilEvent)) continue;
      const d = dispositionAt(ctx, t.untilEvent);
      if (d) filteredDispositions.set(t.untilEvent, d);
    }
  }

  const proxyState: WorldState = {
    ...ctx.state,
    facts: aliveFacts,
    dispositions: filteredDispositions,
    hostility: { grudges: filteredGrudges, dangers: [] },
  };

  const active = grudgesNow(proxyState, ctx.tick, linksForGrudges);
  const isPlayer = entityId.startsWith(PLAYER_PREFIX);
  return active.filter((g) => {
    if (!entityAllowed(ctx, g.holder)) return false;
    if (g.target && !entityAllowed(ctx, g.target)) return false;
    if (g.holder === entityId || g.target === entityId) return true;
    return isPlayer && !g.target;
  });
}

/** Checkpoint-aware organization slice (leader, members with affiliation/member_of fallback, territories, sub-orgs, resources). */
function organizationAt(
  ctx: SliceContext,
  entityId: Id,
  entityFacts: readonly DomainFactSlice[],
): DomainOrganizationSlice {
  const leaderFact = factAtSlice(ctx, entityId, 'leader');
  const rawLeader = leaderFact.known && typeof leaderFact.value === 'string' ? leaderFact.value : null;
  const leaderId = rawLeader && entityAllowed(ctx, rawLeader) ? rawLeader : null;
  const leaderName = leaderId ? entityNameAt(ctx, leaderId) : null;

  // Members: prioritize org-side `members`; fallback to person-side `affiliation` + `member_of`.
  let memberSource: DomainOrganizationSlice['memberSource'] = 'none';
  const rawMemberSet = new Set<Id>();
  const orgMembersFact = factAtSlice(ctx, entityId, 'members');
  if (orgMembersFact.known && Array.isArray(orgMembersFact.value)) {
    memberSource = 'members';
    for (const m of orgMembersFact.value) rawMemberSet.add(String(m));
  } else {
    let hasAffiliation = false;
    for (const who of ctx.index.affiliationEntities) {
      const f = factAtSlice(ctx, who, 'affiliation');
      if (!f.known) continue;
      const matches = f.value === entityId || (Array.isArray(f.value) && f.value.includes(entityId));
      if (matches) {
        rawMemberSet.add(who);
        hasAffiliation = true;
      }
    }
    let hasMemberOf = false;
    for (const who of ctx.index.memberOfEntities) {
      const f = factAtSlice(ctx, who, 'member_of');
      if (!f.known) continue;
      const matches = f.value === entityId || (Array.isArray(f.value) && f.value.includes(entityId));
      if (matches) {
        rawMemberSet.add(who);
        hasMemberOf = true;
      }
    }
    if (hasAffiliation) memberSource = 'affiliation';
    else if (hasMemberOf) memberSource = 'member_of';
  }

  const memberIds = [...rawMemberSet]
    .filter((id) => {
      if (!entityAllowed(ctx, id)) return false;
      const aliveF = factAtSlice(ctx, id, 'alive');
      return !(aliveF.known && aliveF.value === false);
    })
    .sort(cmpStr);
  const memberNames = memberIds.map((id) => entityNameAt(ctx, id));

  const existsFact = factAtSlice(ctx, entityId, 'exists');
  const exists = existsFact.known && typeof existsFact.value === 'boolean' ? existsFact.value : null;

  const statusFact = factAtSlice(ctx, entityId, 'status');
  const condFact = !statusFact.known ? factAtSlice(ctx, entityId, 'condition') : null;
  const status =
    statusFact.known && typeof statusFact.value === 'string'
      ? statusFact.value
      : condFact?.known && typeof condFact.value === 'string'
        ? condFact.value
        : null;

  // Territories / strongholds: direct org facts + reverse controlled places.
  const territories: DomainOrgTerritory[] = [];
  const seenTerritory = new Set<string>();
  const addTerritory = (t: DomainOrgTerritory) => {
    const key = `${t.direction}|${t.predicate}|${t.targetId ?? String(t.value)}`;
    if (seenTerritory.has(key)) return;
    seenTerritory.add(key);
    territories.push(t);
  };

  for (const f of entityFacts) {
    if (!ORG_TERRITORY_RE.test(f.predicate)) continue;
    if (Array.isArray(f.value)) {
      for (const item of f.value) {
        if (entityExistsIn(ctx.pack, ctx.state, item)) {
          if (entityAllowed(ctx, item)) {
            addTerritory({
              predicate: f.predicate,
              targetId: item,
              targetName: entityNameAt(ctx, item),
              value: item,
              direction: 'direct',
            });
          }
        } else {
          addTerritory({ predicate: f.predicate, value: item, direction: 'direct' });
        }
      }
    } else if (typeof f.value === 'string') {
      if (entityExistsIn(ctx.pack, ctx.state, f.value)) {
        if (entityAllowed(ctx, f.value)) {
          addTerritory({
            predicate: f.predicate,
            targetId: f.value,
            targetName: entityNameAt(ctx, f.value),
            value: f.value,
            direction: 'direct',
          });
        }
      } else {
        addTerritory({ predicate: f.predicate, value: f.value, direction: 'direct' });
      }
    }
  }

  // Reverse controlled places & sub-organizations.
  const subOrgSet = new Set<Id>();
  for (const mId of memberIds) {
    if (mId !== entityId && entityKindOf(ctx.pack, ctx.state, mId) === 'organization') {
      const subExists = factAtSlice(ctx, mId, 'exists');
      if (!(subExists.known && subExists.value === false)) subOrgSet.add(mId);
    }
  }

  for (const { entity: otherId, predicate: pred } of ctx.index.controlFactKeys) {
    if (otherId === entityId || !entityAllowed(ctx, otherId)) continue;
    const otherKind = entityKindOf(ctx.pack, ctx.state, otherId);
    if (otherKind !== 'place' && otherKind !== 'organization') continue;
    const f = factAtSlice(ctx, otherId, pred);
    if (!f.known) continue;
    const pointsToOrg = f.value === entityId || (Array.isArray(f.value) && f.value.includes(entityId));
    if (!pointsToOrg) continue;

    if (otherKind === 'place' && REVERSE_CONTROL_RE.test(pred)) {
      addTerritory({
        predicate: pred,
        targetId: otherId,
        targetName: entityNameAt(ctx, otherId),
        value: otherId,
        direction: 'reverse',
      });
    } else if (otherKind === 'organization') {
      const subExists = factAtSlice(ctx, otherId, 'exists');
      if (!(subExists.known && subExists.value === false)) subOrgSet.add(otherId);
    }
  }

  // Also check sub-orgs referenced via member_of / affiliation on organization entities.
  for (const [list, pred] of [
    [ctx.index.affiliationEntities, 'affiliation'],
    [ctx.index.memberOfEntities, 'member_of'],
  ] as const) {
    for (const otherId of list) {
      if (otherId === entityId || !entityAllowed(ctx, otherId)) continue;
      if (entityKindOf(ctx.pack, ctx.state, otherId) !== 'organization') continue;
      const f = factAtSlice(ctx, otherId, pred);
      if (!f.known) continue;
      if (f.value === entityId || (Array.isArray(f.value) && f.value.includes(entityId))) {
        const subExists = factAtSlice(ctx, otherId, 'exists');
        if (!(subExists.known && subExists.value === false)) subOrgSet.add(otherId);
      }
    }
  }

  territories.sort(
    (a, b) =>
      cmpStr(a.direction, b.direction)
      || cmpStr(a.predicate, b.predicate)
      || cmpStr(a.targetId ?? String(a.value), b.targetId ?? String(b.value)),
  );
  const subOrgIds = [...subOrgSet].sort(cmpStr);
  const resources = entityFacts.filter((f) => ORG_RESOURCE_RE.test(f.predicate));

  return {
    leaderId,
    leaderName,
    memberIds,
    memberNames,
    memberSource,
    exists,
    status,
    territories,
    subOrgIds,
    subOrgCount: subOrgIds.length,
    resources,
  };
}

/** Checkpoint-aware occurrences associated with `entityId` (anonymous events never record `actors` on character tracks). */
function occurrencesAt(ctx: SliceContext, entityId: Id): DomainOccurrenceSlice[] {
  const list = ctx.index.occurrencesByEntity.get(entityId);
  if (!list || !list.length) return [];
  const limit = upperBoundOccurrences(list, ctx.tick);
  const out: DomainOccurrenceSlice[] = [];
  for (let i = 0; i < limit; i++) {
    const occ = list[i];
    if (!seqAllowed(ctx, occ.seq) || !recordAllowed(ctx, occ.recordId)) continue;
    const roles: DomainOccurrenceRole[] = [];
    if (!occ.anonymous && occ.actors.includes(entityId)) roles.push('actor');
    if (occ.affected.includes(entityId)) roles.push('affected');
    if (occ.locations.includes(entityId)) roles.push('location');
    if (occ.packEventId && !occ.anonymous) {
      const pe = ctx.pack.events.get(occ.packEventId);
      if (
        roles.length > 0
        || pe?.entity_ids.includes(entityId)
        || pe?.location_ids.includes(entityId)
      ) {
        roles.push('pack');
      }
    }
    if (!roles.length) continue;

    out.push({
      occurrenceId: occ.occurrenceId,
      recordId: occ.recordId,
      seq: occ.seq,
      title: occ.title,
      account: occ.account,
      time: occ.time,
      origin: occ.origin,
      roles,
      ...(occ.packEventId ? { packEventId: occ.packEventId } : {}),
      actors: occ.anonymous ? [] : occ.actors.filter((id) => entityAllowed(ctx, id)),
      affected: occ.affected.filter((id) => entityAllowed(ctx, id)),
      locations: occ.locations.filter((id) => entityAllowed(ctx, id)),
      ...(occ.anonymous ? { anonymous: true } : {}),
      ...(occ.unverified ? { unverified: true } : {}),
      ...(occ.channel ? { channel: occ.channel } : {}),
      ...(occ.channelNote ? { channelNote: occ.channelNote } : {}),
      ...(occ.undated ? { undated: true } : {}),
    });
  }
  return out;
}

// -------------------------------------------------------------------------------------------------
// M28 Temporal Overlay Helpers (Traveler-only Isolation)

function isFactValue(v: unknown): v is FactValue {
  if (typeof v === 'boolean' || typeof v === 'number' || typeof v === 'string') return true;
  return Array.isArray(v) && v.every((x) => typeof x === 'string');
}

function parseCarriedCombatStyle(raw: string, base: Style | null): Style {
  const trimmed = raw.trim();
  const parsed: Partial<Style> = {};
  let matched = false;
  for (const part of trimmed.split('|')) {
    const m = /^\s*(start|force|response|limit|stop)\s*:\s*(.+?)\s*$/i.exec(part);
    if (!m) continue;
    const key = m[1].toLowerCase() as keyof Style;
    parsed[key] = m[2];
    matched = true;
  }
  if (matched) {
    return {
      start: parsed.start ?? base?.start ?? '',
      force: parsed.force ?? base?.force ?? '',
      response: parsed.response ?? base?.response ?? '',
      limit: parsed.limit ?? base?.limit ?? '',
      stop: parsed.stop ?? base?.stop ?? '',
    };
  }
  return {
    start: base?.start ? `${base.start} (${trimmed})` : trimmed,
    force: base?.force || trimmed,
    response: base?.response || trimmed,
    limit: base?.limit || trimmed,
    stop: base?.stop || trimmed,
  };
}

function mergeCarriedAbilities(
  ctx: SliceContext,
  entityId: Id,
  clusterIds: readonly Id[],
  baseAbilities: readonly Ability[],
  carried: readonly string[],
): Ability[] {
  if (!carried.length) return [...baseAbilities];
  const out: Ability[] = [...baseAbilities];
  const existingKeys = new Set<string>();
  for (const a of out) {
    existingKeys.add(a.id);
    const nk = normalizeName(a.name);
    if (nk) existingKeys.add(nk);
  }

  // Gather written pack/runtime abilities across the entity's identity cluster via READ_WRITTEN (0 raw `.aspects` reads)
  const writtenPool: Ability[] = [];
  for (const cid of clusterIds) {
    const w = READ_WRITTEN({ pack: ctx.pack, state: ctx.state }, cid);
    for (const a of w.abilities || []) writtenPool.push(a);
  }

  let synthIdx = 0;
  for (const rawEntry of carried) {
    const entry = String(rawEntry || '').trim();
    if (!entry) continue;
    const sepMatch = /^(.+?)\s*(?:—|:)\s*(.+)$/.exec(entry);
    const namePart = sepMatch ? sepMatch[1].trim() : entry;
    const gistPart = sepMatch ? sepMatch[2].trim() : entry;
    const nameKey = normalizeName(namePart) || namePart;
    const entryKey = normalizeName(entry) || entry;
    if (existingKeys.has(entry) || existingKeys.has(namePart) || existingKeys.has(nameKey) || existingKeys.has(entryKey)) {
      continue;
    }

    const foundWritten = writtenPool.find(
      (a) =>
        a.id === entry
        || a.id === namePart
        || normalizeName(a.name) === nameKey
        || normalizeName(a.name) === entryKey,
    );
    if (foundWritten) {
      out.push(stripFutureUntil(ctx, foundWritten));
      existingKeys.add(foundWritten.id);
      const fk = normalizeName(foundWritten.name);
      if (fk) existingKeys.add(fk);
      continue;
    }

    const synthId = `carried_ab_${entityId}_${synthIdx++}`;
    out.push({
      id: synthId,
      name: namePart,
      gist: gistPart,
      text: gistPart,
      parts: [{ part: 'effect', text: gistPart }],
      source_refs: [],
      generated: true,
    });
    existingKeys.add(synthId);
    existingKeys.add(nameKey);
  }
  return out;
}

function mergeCarriedStatuses(
  entityId: Id,
  baseStatuses: readonly StatusNow[],
  overlay: TravelerCarryEntity,
  resetSeq: number,
): StatusNow[] {
  const carried = overlay.lastingStatuses || [];
  if (!carried.length) return [...baseStatuses];
  const out: StatusNow[] = [...baseStatuses];
  const seen = new Set<string>(out.map((s) => normalizeName(s.text)));
  for (const raw of carried) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) continue;
    const countMatch = /^(.+?)\s*×\s*(\d+)\s*$/.exec(trimmed);
    const text = countMatch ? countMatch[1].trim() : trimmed;
    const count = countMatch ? Number(countMatch[2]) : undefined;
    const key = normalizeName(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({
      entity: entityId,
      text,
      ...(count !== undefined ? { count } : {}),
      until: 'lasting',
      source: 'play',
      recordId: `temporal_carry_${overlay.entityId}`,
      seq: resetSeq,
      tick: overlay.carriedFromTick,
    });
  }
  return out;
}

function mergeCarriedRelations(
  ctx: SliceContext,
  entityId: Id,
  baseRelations: readonly DomainRelationSlice[],
  overlay: TravelerCarryEntity,
): DomainRelationSlice[] {
  const carried = overlay.relationSees || [];
  if (!carried.length) return [...baseRelations];
  const out: DomainRelationSlice[] = baseRelations.map((r) => ({
    ...r,
    rel: {
      ...r.rel,
      views: r.rel.views.map((v) => ({ ...v, ...(v.address ? { address: v.address.map((a) => ({ ...a })) } : {}) })),
    },
  }));
  for (const rs of carried) {
    if (!rs.otherId || rs.otherId === entityId || !entityAllowed(ctx, rs.otherId)) continue;
    const summary = String(rs.summary || '').trim();
    if (!summary) continue;
    const existing = out.find((r) => r.other === rs.otherId);
    if (existing) {
      // Strictly asymmetric: update only the traveler's own view; never mutate the native NPC's view.
      const myIdx = existing.rel.views.findIndex((v) => v.who === entityId);
      if (myIdx >= 0) {
        existing.rel.views[myIdx] = { ...existing.rel.views[myIdx], sees: summary };
      } else {
        existing.rel.views.push({ who: entityId, sees: summary });
      }
    } else {
      out.push({
        other: rs.otherId,
        otherName: entityNameAt(ctx, rs.otherId),
        rel: {
          people: [entityId, rs.otherId],
          bond: summary,
          views: [{ who: entityId, sees: summary }],
          since: overlay.carriedFromTick,
          source: 'play',
        },
      });
    }
  }
  out.sort((a, b) => cmpStr(a.other, b.other));
  return out;
}

// -------------------------------------------------------------------------------------------------
// Public Projection API

/**
 * Pure temporal slice projection of a single entity at `cp` under `opts.mode` ('current' | 'pack').
 * Returns `null` if the entity does not exist, is excluded by `allowedEntityIds`, or `mode === 'current'` with null state.
 */
export function projectEntityDomainSlice(
  pack: LoadedPack,
  state: WorldState | null,
  entityId: Id,
  cp: SliceCheckpoint,
  opts: DomainSliceOptions,
): DomainEntitySlice | null {
  let packCache: PackTimelineCache | null = null;
  let targetState: WorldState;

  if (opts.mode === 'pack') {
    packCache = getPackTimeline(pack);
    targetState = packCache.state;
  } else {
    if (!state) return null;
    targetState = state;
  }

  if (opts.allowedEntityIds && !opts.allowedEntityIds.has(entityId)) return null;
  if (!entityExistsIn(pack, targetState, entityId)) return null;

  const temporal = opts.mode === 'current' ? targetState.temporal : undefined;
  const excursion = temporal?.activeExcursion ?? null;
  let excursionEnterSeq: number | undefined;
  if (excursion) {
    for (let i = targetState.records.length - 1; i >= 0; i--) {
      const r = targetState.records[i];
      if (r.temporal?.kind === 'excursion_enter' && (r.temporal.id || `exc_${r.recordId}`) === excursion.id) {
        excursionEnterSeq = r.sequence;
        break;
      }
    }
  }

  let effectiveTick = cp.tick;
  if (excursion) {
    const inExcursionCp =
      (cp.tick >= excursion.departTick || cp.tick === targetState.clock.lo || cp.tick === targetState.clock.hi)
      && (cp.seq === undefined || excursionEnterSeq === undefined || cp.seq >= excursionEnterSeq);
    if (inExcursionCp) {
      const preLinks = opts.visibleIdentityLinks ?? resolveIdentityLinks(
        pack.identityLinks.values(),
        (targetState.identityLinks || []).filter(
          (l) =>
            (cp.seq === undefined || l.seq <= cp.seq)
            && (!opts.allowedRecordIds || opts.allowedRecordIds.has(l.recordId)),
        ),
        undefined,
        cp.tick,
      );
      const preCluster = mindClusterOf(preLinks, entityId);
      const isExcursionTraveler = preCluster.some(
        (id) => excursion.travelerEntityIds.includes(id) || Boolean(temporal?.travelerOverlays.has(id)),
      );
      if (!isExcursionTraveler) {
        // Native entity during an active excursion: slice strictly at the excursion's target era tick.
        effectiveTick = excursion.targetTick;
      }
    }
  }

  let effectiveSeq = cp.seq;
  if (effectiveSeq === undefined && cp.eventId) {
    if (opts.mode === 'pack' && packCache) {
      const meta = packCache.eventTimeMap.get(cp.eventId);
      if (meta && meta.lo === effectiveTick) effectiveSeq = meta.seq;
    } else {
      const d = targetState.dispositions.get(cp.eventId);
      if (d && d.tick === effectiveTick) effectiveSeq = d.seq;
    }
  }

  const ctx: SliceContext = {
    pack,
    state: targetState,
    packCache,
    mode: opts.mode,
    tick: effectiveTick,
    seq: effectiveSeq,
    allowedRecordIds: opts.allowedRecordIds ?? null,
    allowedEntityIds: opts.allowedEntityIds ?? null,
    visibleIdentityLinks: opts.visibleIdentityLinks ?? null,
    hideFutureUntilEvent: opts.hideFutureUntilEvent === true,
    index: getStateIndex(pack, targetState),
    dispositionCache: new Map(),
  };

  const identity = resolveEntityIdentityAt(ctx, entityId);
  const kind = identity.kind;

  // Dark-pit fix #1: strictly pre-filter state.names by tick/seq/allowedRecordIds before namesAt
  // so future name bindings cannot back-bleed into past ticks (where tick - n.last <= SCENE_GAP is negative).
  const filteredNames = (targetState.names || []).filter(
    (n) =>
      n.tick <= effectiveTick
      && seqAllowed(ctx, n.seq)
      && recordAllowed(ctx, n.recordId)
      && NAMED_KINDS.has(entityKindOf(pack, targetState, n.id)),
  );
  const nameTable = namesAt(filteredNames, effectiveTick);
  const activeNames: NameNow[] = [...nameTable.now.values()]
    .filter((n) => n.id === entityId)
    .sort((a, b) => b.last - a.last || cmpStr(a.words, b.words));

  // Facts at checkpoint
  const preds = ctx.index.predsByEntity.get(entityId) || [];
  const facts: DomainFactSlice[] = [];
  const factByPred = new Map<Id, DomainFactSlice>();
  for (const pred of preds) {
    const f = factAtSlice(ctx, entityId, pred);
    if (!f.known || f.value === undefined) continue;
    const filtered = filterFactValueByAllowedEntities(ctx, pred, f.value);
    if (!filtered.keep) continue;
    const item: DomainFactSlice = {
      predicate: pred,
      value: filtered.value,
      validFrom: f.validFrom!,
      ...(f.endsAt !== undefined ? { endsAt: f.endsAt } : {}),
      ...(f.supportRecordId !== undefined ? { supportRecordId: f.supportRecordId } : {}),
      uncertain: f.uncertain,
    };
    facts.push(item);
    factByPred.set(pred, item);
  }

  const aliveFact = factByPred.get('alive');
  const alive = aliveFact && typeof aliveFact.value === 'boolean' ? aliveFact.value : null;

  const statusFact = factByPred.get('status') || factByPred.get('condition');
  const status = statusFact && typeof statusFact.value === 'string' ? statusFact.value : null;

  let locationId: Id | null = null;
  let locationName: string | null = null;
  for (const pred of LOCATION_PRED_PRIORITY) {
    const lf = factByPred.get(pred);
    if (!lf || typeof lf.value !== 'string') continue;
    if (entityExistsIn(pack, targetState, lf.value)) {
      if (entityAllowed(ctx, lf.value)) {
        locationId = lf.value;
        locationName = entityNameAt(ctx, lf.value);
        break;
      }
    } else if (pred === 'location' && lf.value.trim()) {
      locationName = lf.value;
      break;
    }
  }
  if (locationId === null && locationName === null) {
    for (const f of facts) {
      if (typeof f.value !== 'string') continue;
      const pd = pack.predicates.get(f.predicate);
      if (
        (pd?.value_type === 'entity_ref' || entityKindOf(pack, targetState, f.value) === 'place')
        && CONTAINMENT_RE.test(f.predicate + ' ' + (pd?.description || ''))
        && entityExistsIn(pack, targetState, f.value)
        && entityAllowed(ctx, f.value)
      ) {
        locationId = f.value;
        locationName = entityNameAt(ctx, f.value);
        break;
      }
    }
  }

  // Dark-pit fix #2: aspects via aspectWritten + versionNow/holdsNow (0 direct `.aspects` reads)
  const entityAspects = aspectsAt(ctx, entityId);

  // Dark-pit fix #3: checkpoint-exact combat statuses (incl. eventEnds), links, and style
  const statuses = combatStatusesAt(ctx, entityId);
  const links = combatLinksAt(ctx, entityId, entityAspects, statuses);
  const style = combatStyleAt(ctx, entityId, entityAspects);

  // Relations
  const relations = relationsAt(ctx, entityId);

  // Identity links sliced by seq + maxTick (native resolveIdentityLinks support)
  const filteredIdLinkChanges = (targetState.identityLinks || []).filter(
    (l) => seqAllowed(ctx, l.seq) && recordAllowed(ctx, l.recordId),
  );
  const allLinksAtCp = resolveIdentityLinks(
    pack.identityLinks.values(),
    filteredIdLinkChanges,
    undefined,
    effectiveTick,
  );
  const visiblePairKeys =
    ctx.visibleIdentityLinks !== null
      ? new Set(ctx.visibleIdentityLinks.map((l) => identityLinkPairKey(l.a, l.b)))
      : null;
  const identityLinks = allLinksAtCp.filter((l) => {
    if (l.a !== entityId && l.b !== entityId) return false;
    if (!entityAllowed(ctx, l.a) || !entityAllowed(ctx, l.b)) return false;
    if (visiblePairKeys && !visiblePairKeys.has(identityLinkPairKey(l.a, l.b))) return false;
    return true;
  });

  // Grudges with explicit visibility-filtered links
  const grudges = grudgesAt(ctx, entityId, allLinksAtCp);

  // Organization projection
  const organization = kind === 'organization' ? organizationAt(ctx, entityId, facts) : null;

  // Associated occurrences (anonymous occurrences never record actors)
  const occurrences = occurrencesAt(ctx, entityId);

  // M28 Traveler-only temporal overlay merge (native NPCs receive zero leakage & unmodified target-tick slice)
  const temporalActiveAtCp = Boolean(
    temporal
    && (
      effectiveSeq === undefined
      || temporal.lastResetSeq === 0
      || effectiveSeq >= temporal.lastResetSeq
      || (excursion !== null && (excursionEnterSeq === undefined || effectiveSeq >= excursionEnterSeq))
    ),
  );

  let finalFacts = facts;
  let finalAspects = entityAspects;
  let finalStatuses = statuses;
  let finalStyle = style;
  let finalRelations = relations;
  let temporalFields: {
    isTimeTraveler?: boolean;
    carriedFromTick?: number;
    carriedMemories?: TravelerMemoryEntry[];
    carriedItems?: TravelerAssetItem[];
  } = {};

  if (temporal && temporalActiveAtCp) {
    const linksForTraveler = ctx.visibleIdentityLinks ?? allLinksAtCp;
    const clusterIds = mindClusterOf(linksForTraveler, entityId);
    const clusterSet = new Set<Id>(clusterIds);

    let matchedOverlay: TravelerCarryEntity | undefined = temporal.travelerOverlays.get(entityId);
    if (!matchedOverlay) {
      for (const peer of clusterIds) {
        const candidate = temporal.travelerOverlays.get(peer);
        if (candidate) {
          matchedOverlay = candidate;
          break;
        }
      }
    }

    const isTraveler = Boolean(matchedOverlay) || isTravelerEntity(temporal, entityId, clusterIds);
    if (isTraveler) {
      const carriedMemories = temporal.privateMemories
        .filter((m) => m.travelerEntityIds.some((tid) => clusterSet.has(tid)))
        .map(cloneTravelerMemoryEntry);

      let carriedFromTick: number | undefined = matchedOverlay?.carriedFromTick;
      if (carriedFromTick === undefined && excursion && excursion.travelerEntityIds.some((tid) => clusterSet.has(tid))) {
        carriedFromTick = excursion.departTick;
      }

      const carriedItems = matchedOverlay?.carriedItems?.length
        ? matchedOverlay.carriedItems.map(cloneTravelerAssetItem)
        : undefined;

      if (matchedOverlay) {
        if (matchedOverlay.abilities?.length) {
          finalAspects = {
            ...finalAspects,
            abilities: mergeCarriedAbilities(ctx, entityId, clusterIds, finalAspects.abilities, matchedOverlay.abilities),
          };
        }
        if (matchedOverlay.combatStyle?.trim()) {
          finalStyle = {
            style: parseCarriedCombatStyle(matchedOverlay.combatStyle, finalStyle?.style ?? null),
            source: 'play',
          };
        }
        if (matchedOverlay.lastingStatuses?.length) {
          finalStatuses = mergeCarriedStatuses(entityId, finalStatuses, matchedOverlay, temporal.lastResetSeq);
        }
        if (matchedOverlay.relationSees?.length) {
          finalRelations = mergeCarriedRelations(ctx, entityId, finalRelations, matchedOverlay);
        }
        if (matchedOverlay.personalFacts?.length) {
          const mergedFacts = [...finalFacts];
          const byPred = new Map<Id, number>(mergedFacts.map((f, i) => [f.predicate, i]));
          for (const pf of matchedOverlay.personalFacts) {
            if (!pf?.predicate || !isFactValue(pf.value)) continue;
            const filtered = filterFactValueByAllowedEntities(ctx, pf.predicate, pf.value);
            if (!filtered.keep) continue;
            const item: DomainFactSlice = {
              predicate: pf.predicate,
              value: filtered.value,
              validFrom: matchedOverlay.carriedFromTick,
              supportRecordId: `temporal_carry_${matchedOverlay.entityId}`,
              uncertain: false,
            };
            const idx = byPred.get(pf.predicate);
            if (idx !== undefined) mergedFacts[idx] = item;
            else {
              byPred.set(pf.predicate, mergedFacts.length);
              mergedFacts.push(item);
            }
          }
          mergedFacts.sort((a, b) => cmpStr(a.predicate, b.predicate));
          finalFacts = mergedFacts;
        }
      }

      temporalFields = {
        isTimeTraveler: true,
        ...(carriedFromTick !== undefined ? { carriedFromTick } : {}),
        ...(carriedMemories.length ? { carriedMemories } : {}),
        ...(carriedItems ? { carriedItems } : {}),
      };
    }
  }

  return {
    entityId,
    kind,
    mode: opts.mode,
    cp,
    effectiveTick,
    name: identity.name,
    aliases: identity.aliases,
    activeNames,
    description: identity.description,
    alive,
    status,
    locationId,
    locationName,
    facts: finalFacts,
    aspects: finalAspects,
    combat: { statuses: finalStatuses, links, style: finalStyle },
    relations: finalRelations,
    grudges,
    identityLinks,
    organization,
    occurrences,
    ...temporalFields,
  };
}

/**
 * Collect ordered, deduplicated milestone ticks where `entityId`'s state changes or participates
 * in an event, bounded by `opts.maxTick` and respecting `allowedRecordIds`, `allowedEntityIds`,
 * and anonymous occurrence concealment.
 */
export function collectDomainMilestoneTicks(
  pack: LoadedPack,
  state: WorldState | null,
  entityId: Id,
  opts: DomainSliceOptions & { maxTick?: number },
): DomainMilestoneTick[] {
  let packCache: PackTimelineCache | null = null;
  let targetState: WorldState;

  if (opts.mode === 'pack') {
    packCache = getPackTimeline(pack);
    targetState = packCache.state;
  } else {
    if (!state) return [];
    targetState = state;
  }

  if (opts.allowedEntityIds && !opts.allowedEntityIds.has(entityId)) return [];
  if (!entityExistsIn(pack, targetState, entityId)) return [];

  const limitTick = opts.maxTick ?? Infinity;
  const allowedRecs = opts.allowedRecordIds ?? null;
  const allowedEnts = opts.allowedEntityIds ?? null;
  const recOk = (id?: string) => !allowedRecs || !id || allowedRecs.has(id);
  const entOk = (id: Id) => !allowedEnts || allowedEnts.has(id);
  const index = getStateIndex(pack, targetState);
  const kind = entityKindOf(pack, targetState, entityId);

  const eventTiming = (eventId: Id): { tick: number; seq?: number } | null => {
    if (opts.mode === 'pack' && packCache) {
      const meta = packCache.eventTimeMap.get(eventId);
      if (!meta || meta.lo > limitTick || !recOk(meta.recordId)) return null;
      return { tick: meta.lo, seq: meta.seq };
    }
    const d = targetState.dispositions.get(eventId);
    if (!d || d.disposition !== 'occurred' || d.tick > limitTick || !recOk(d.recordId)) return null;
    return { tick: d.tick, seq: d.seq };
  };

  const nameOf = (id: Id) => pack.entities.get(id)?.name || targetState.runtimeEntities.get(id)?.name || id;

  const raw: DomainMilestoneTick[] = [];

  // 1. Start milestone
  const initRec = targetState.records.find((r) => r.kind === 'initial_bootstrap' && recOk(r.recordId));
  const startTick = initRec ? initRec.storyTime.lo : Math.min(pack.coverage.start, toTick(pack.pack.initial_state.at));
  if (startTick <= limitTick) {
    raw.push({
      tick: startTick,
      ...(initRec ? { seq: initRec.sequence } : {}),
      kind: 'start',
      title: 'Start',
    });
  }

  // 2. Fact transition milestones
  for (const pred of index.predsByEntity.get(entityId) || []) {
    const list = targetState.facts.get(factKey(entityId, pred)) || [];
    for (const t of list) {
      if (t.tick > limitTick || !recOk(t.recordId)) continue;
      if (t.kind === 'initial_bootstrap' && t.tick === startTick) continue;
      raw.push({
        tick: t.tick,
        seq: t.seq,
        kind: 'fact',
        title: pred,
      });
    }
  }
  if (kind === 'organization') {
    for (const [entities, pred] of [
      [index.affiliationEntities, 'affiliation'],
      [index.memberOfEntities, 'member_of'],
    ] as const) {
      for (const who of entities) {
        if (!entOk(who)) continue;
        for (const t of targetState.facts.get(factKey(who, pred)) || []) {
          if (t.tick > limitTick || !recOk(t.recordId)) continue;
          if (t.kind === 'initial_bootstrap' && t.tick === startTick) continue;
          const matches = t.value === entityId || (Array.isArray(t.value) && t.value.includes(entityId));
          if (matches) raw.push({ tick: t.tick, seq: t.seq, kind: 'fact', title: `${nameOf(who)}.${pred}` });
        }
      }
    }
  }

  // 3. Aspect transition milestones (strictly via READ_WRITTEN, 0 direct `.aspects` reads)
  const written = READ_WRITTEN({ pack, state: targetState }, entityId);
  const aspectEvents = new Set<Id>();
  for (const v of written.nature || []) {
    if (v.from_event) aspectEvents.add(v.from_event);
    if (v.until_event) aspectEvents.add(v.until_event);
  }
  for (const v of written.combat_style || []) {
    if (v.from_event) aspectEvents.add(v.from_event);
    if (v.until_event) aspectEvents.add(v.until_event);
  }
  for (const a of written.abilities || []) {
    if (a.from_event) aspectEvents.add(a.from_event);
    if (a.until_event) aspectEvents.add(a.until_event);
  }
  for (const s of written.setting || []) {
    if (s.from_event) aspectEvents.add(s.from_event);
    if (s.until_event) aspectEvents.add(s.until_event);
  }
  for (const evId of aspectEvents) {
    const timing = eventTiming(evId);
    if (!timing) continue;
    raw.push({
      tick: timing.tick,
      ...(timing.seq !== undefined ? { seq: timing.seq } : {}),
      eventId: evId,
      kind: 'aspect',
      title: pack.events.get(evId)?.title || evId,
    });
  }

  // 4. Relation milestones
  for (const k of pack.relationsOf.get(entityId) || []) {
    const r = pack.relations.get(k);
    if (!r) continue;
    const other = r.people[0] === entityId ? r.people[1] : r.people[0];
    if (!entOk(other)) continue;
    for (const s of r.stages) {
      if (!s.from_event) continue;
      const timing = eventTiming(s.from_event);
      if (!timing) continue;
      raw.push({
        tick: timing.tick,
        ...(timing.seq !== undefined ? { seq: timing.seq } : {}),
        eventId: s.from_event,
        kind: 'relation',
        title: `${nameOf(other)}: ${s.bond}`,
      });
    }
  }
  if (opts.mode === 'current') {
    for (const c of targetState.relations) {
      if (c.tick > limitTick || !recOk(c.recordId)) continue;
      if (!c.people.includes(entityId)) continue;
      const other = c.people[0] === entityId ? c.people[1] : c.people[0];
      if (!entOk(other)) continue;
      raw.push({
        tick: c.tick,
        seq: c.seq,
        ...(c.event ? { eventId: c.event } : {}),
        kind: 'relation',
        title: `${nameOf(other)}: ${c.bond || 'relation'}`,
      });
    }
  }

  // 5. Combat & hostility milestones
  if (opts.mode === 'current') {
    for (const s of targetState.combat.statuses) {
      if (s.entity !== entityId || s.tick > limitTick || !recOk(s.recordId)) continue;
      raw.push({ tick: s.tick, seq: s.seq, kind: 'combat', title: s.text });
    }
    for (const c of targetState.combat.links) {
      if (c.entity !== entityId || c.tick > limitTick || !recOk(c.recordId)) continue;
      raw.push({ tick: c.tick, seq: c.seq, kind: 'combat', title: c.label || c.node });
    }
    for (const s of targetState.combat.styles) {
      if (s.entity !== entityId || s.tick > limitTick || !recOk(s.recordId)) continue;
      raw.push({ tick: s.tick, seq: s.seq, kind: 'combat', title: 'combat_style' });
    }
    const isPlayer = entityId.startsWith(PLAYER_PREFIX);
    for (const g of targetState.hostility.grudges) {
      if (g.tick > limitTick || !recOk(g.recordId)) continue;
      if (!entOk(g.holder) || (g.target && !entOk(g.target))) continue;
      if (g.holder === entityId || g.target === entityId || (isPlayer && !g.target)) {
        raw.push({ tick: g.tick, seq: g.seq, kind: 'combat', title: g.why || 'grudge' });
      }
    }
  }

  // 6. Occurrence milestones (anonymous occurrences never record actors)
  const entityOccs = index.occurrencesByEntity.get(entityId) || [];
  const occLimit = Number.isFinite(limitTick) ? upperBoundOccurrences(entityOccs, limitTick) : entityOccs.length;
  for (let i = 0; i < occLimit; i++) {
    const occ = entityOccs[i];
    if (!recOk(occ.recordId)) continue;
    raw.push({
      tick: occ.time.lo,
      seq: occ.seq,
      ...(occ.packEventId ? { eventId: occ.packEventId } : {}),
      kind: 'occurrence',
      title: occ.title,
      occurrenceIds: [occ.occurrenceId],
    });
  }

  // Deterministic sort + deduplicate by (tick, seq, kind, eventId)
  raw.sort(
    (a, b) =>
      a.tick - b.tick
      || (a.seq ?? -1) - (b.seq ?? -1)
      || MILESTONE_KIND_ORDER[a.kind] - MILESTONE_KIND_ORDER[b.kind]
      || cmpStr(a.eventId || '', b.eventId || '')
      || cmpStr(a.title, b.title),
  );

  const merged: DomainMilestoneTick[] = [];
  const byKey = new Map<string, DomainMilestoneTick>();
  for (const m of raw) {
    const key = `${m.tick}|${m.seq ?? ''}|${m.kind}|${m.eventId ?? ''}`;
    const prev = byKey.get(key);
    if (!prev) {
      const copy: DomainMilestoneTick = {
        ...m,
        ...(m.occurrenceIds ? { occurrenceIds: [...m.occurrenceIds] } : {}),
      };
      byKey.set(key, copy);
      merged.push(copy);
    } else if (m.occurrenceIds?.length) {
      prev.occurrenceIds = [...new Set([...(prev.occurrenceIds || []), ...m.occurrenceIds])];
    }
  }
  return merged;
}
