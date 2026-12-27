// Pure history replay: baseline + ordered validated ledger records -> world state.
// Occurrences are kept separate from fluent state; a later reversal never erases an occurrence.
import type { AnchorOverrideMode, CausalErosionChange, Condition, ContactInfo, EngagementInfo, OrgGrowthChange, OrgGrowthMode, OrgGrowthSource, OrgScaleTier, RelationChange, ScheduledDuty, ScheduledDutyEntry, TieInfo, FactDelta, FactValue, Id, LedgerRecord, Occurrence, RuntimeEntity, StoryTime, Tri } from './types';
import { applyCombat, emptyCombatState, type CombatState } from '../combat/state';
import { applyHostility, emptyHostilityState, type HostilityState } from '../hostility/state';
import { UNKNOWN } from './types';
import type { LoadedPack } from './pack';
import { normalizeValue, valuesEqual } from './pack';
import { applyChange } from './delta';
import { applyNames, type NameEntry } from './names';
import type { IdentityLinkEntry } from './identity-links';
import {
  cloneGhostArchivedEvent,
  cloneTemporalState,
  cloneTravelerCarryBundle,
  cloneTravelerMemoryEntry,
  collectArchivedEvents,
  emptyTemporalState,
  mergeTravelerCarryEntity,
  type GhostConduitArchive,
  type LoopResetPayload,
  type TemporalRecordPayload,
  type TemporalState,
  type TimelineResetPayload,
  type TransitCorridorRecord,
  type TravelerMemoryEntry,
  type TrialStubArchive,
} from './time-travel';
import { uniq } from './util';
import { clothingValue, sceneSuperseded } from './scene-state';

export interface Transition {
  tick: number;
  tickHi: number;
  seq: number;
  op: 'set' | 'unset';
  value?: FactValue;
  recordId: string;
  kind: LedgerRecord['kind'];
  /** An add/remove as it was given. Its value is the fact as it stands before it with this applied, and is worked
   *  out again when a change is put in at an earlier time (a record's time can lie before changes already there). */
  change?: { op: 'add' | 'remove'; value: FactValue };
  /** Over from this tick on (its effect said for how long, or until when); then the fact is what it was before. */
  end?: number;
  /** Over once this event is settled, if that comes before `end` (its window end). */
  untilEvent?: Id;
}

export interface OccurrenceEntry extends Occurrence {
  recordId: string;
  seq: number;
  commitId: string;
  kind: LedgerRecord['kind'];
  sourceMessageIds: string[];
}

export interface Disposition {
  disposition: 'occurred' | 'diverged' | 'omitted';
  recordId: string;
  occurrenceId?: string;
  tick: number;
  reason?: string;
  seq: number;
}

/** A player decision or a contact as replayed (record order = sequence). */
export interface EngagementEntry extends EngagementInfo { recordId: string; seq: number; tick: number }
export interface ContactEntry extends ContactInfo { recordId: string; seq: number; tick: number }
export interface TieEntry extends TieInfo { recordId: string; seq: number; tick: number }
export interface RelationEntry extends RelationChange { recordId: string; seq: number; tick: number }

export interface CausalErosionEntry {
  eventId: Id;
  override?: Exclude<AnchorOverrideMode, 'auto'>;
  overrideReason?: string;
  overrideSeq?: number;
  semantic?: {
    status: 'weakened' | 'severed' | 'restored';
    citedOccurrenceIds: string[];
    reason: string;
    seq: number;
    source: 'impact' | 'backfill';
  };
}

export interface OrgGrowthEntry {
  orgId: Id;
  mode: OrgGrowthMode;
  tier?: OrgScaleTier;
  weightDelta?: number;
  territoryIds?: Id[];
  note?: string;
  tick: number;
  seq: number;
  recordId: string;
  source: OrgGrowthSource;
}

export interface WorldState {
  packHash: string;
  facts: Map<string, Transition[]>;
  /** add/remove changes that change nothing where they stand (not part of a fact's history; one may come to change
   *  something when an earlier change is put in before it). */
  idleChanges: Map<string, Transition[]>;
  occurrences: Map<string, OccurrenceEntry>;
  dispositions: Map<Id, Disposition>;
  declines: Map<Id, string>;
  /** Narrative integration: the player's decisions and the contacts that reached them, in record order. */
  engagements: EngagementEntry[];
  contacts: ContactEntry[];
  /** Who knows what about the player, as play changed it (record order). */
  ties: TieEntry[];
  /** Relations between two people as the Persona and play set them (record order; see WorldIndex.relationNow). */
  relations: RelationEntry[];
  /** Multi-identity links (same_body / linked_mind) created, revealed, or updated in play/persona/ui (record order). */
  identityLinks: IdentityLinkEntry[];
  /** Per-anchor manual overrides and semantic causal erosion states for original HARD anchors. */
  causalErosions: Map<Id, CausalErosionEntry>;
  /** Per-organization growth overrides/deltas/dissolutions ordered by (tick, seq). */
  orgGrowth: Map<Id, OrgGrowthEntry[]>;
  /** 战斗: this game's combat changes (combat/state.ts). */
  combat: CombatState;
  /** 主动敌对: grudges against the player and dangers that came to them (hostility/state.ts). */
  hostility: HostilityState;
  runtimeEntities: Map<Id, RuntimeEntity & { recordId: string }>;
  /** 称呼: whom words of the story were found to mean, in record order (names.ts; WorldIndex.whoIs reads them). */
  names: NameEntry[];
  /** M28.13i: Lightweight time-bounded scheduled duties / watches / appointments (clock-settled, 0 extra LLM calls). */
  schedules: ScheduledDuty[];
  enactedSteps: Map<string, string>;
  clock: StoryTime;
  /** The time frame the scene is in (scene_frame records; null: the main frame, never changed). */
  sceneFrame: { frameId: Id; since: number; recordId: string } | null;
  /** Per entity: a running digest of the messages so far that are about it (their text, in order). Kept by the
   *  replay; a later message about the entity is valid only for the digest it was examined with. */
  told: Map<Id, string>;
  /** The latest time of each event of the pack: an effect that holds until an event is over by then. */
  eventEnds: Map<Id, number>;
  records: LedgerRecord[];
  recordById: Map<string, LedgerRecord>;
  lastSeq: number;
  /** M28 temporal navigation / time-travel state (omitted on non-time-travel games for 0 memory & 0 hash drift). */
  temporal?: TemporalState;
}

export const factKey = (entity: Id, predicate: Id) => `${entity}|${predicate}`;
export const splitKey = (k: string) => { const i = k.indexOf('|'); return { entity_id: k.slice(0, i), predicate: k.slice(i + 1) }; };

export function emptyState(pack: LoadedPack): WorldState {
  return {
    packHash: pack.hash,
    facts: new Map(),
    idleChanges: new Map(),
    occurrences: new Map(),
    dispositions: new Map(),
    declines: new Map(),
    engagements: [],
    contacts: [],
    ties: [],
    relations: [],
    identityLinks: [],
    causalErosions: new Map(),
    orgGrowth: new Map(),
    combat: emptyCombatState(),
    hostility: emptyHostilityState(),
    runtimeEntities: new Map(),
    names: [],
    schedules: [],
    enactedSteps: new Map(),
    clock: { lo: pack.coverage.start, hi: pack.coverage.start, precision: 'minute' },
    sceneFrame: null,
    told: new Map(),
    eventEnds: new Map(pack.timeIndex.map((t) => [t.id, t.hi])),
    records: [],
    recordById: new Map(),
    lastSeq: 0,
  };
}

/** Apply one record. Idempotent: re-applying the same recordId is a no-op (P16). */
export function applyRecord(state: WorldState, rec: LedgerRecord): void {
  if (state.recordById.has(rec.recordId)) return;
  state.recordById.set(rec.recordId, rec);
  state.records.push(rec);
  state.lastSeq = Math.max(state.lastSeq, rec.sequence);

  const tp = rec.temporal;
  if (tp && (tp.kind === 'timeline_reset' || tp.kind === 'loop_reset')) {
    applyTemporalResetInPlace(state, rec, tp);
    applyRecordCoreFields(state, rec);
    return;
  }

  applyRecordCoreFields(state, rec);

  if (tp) {
    applyTemporalNonReset(state, rec, tp);
  }

  // The committed clock moves only through time-advance/bootstrap records and never backwards;
  // flashbacks change scene framing, not the world clock. While inside an active excursion,
  // time_advance updates the excursion's local clock without advancing the home timeline clock.
  if (rec.kind === 'time_advance' && state.temporal?.activeExcursion) {
    state.temporal.activeExcursion.currentLocalTick = Math.max(
      state.temporal.activeExcursion.currentLocalTick,
      rec.storyTime.lo,
    );
  } else if ((rec.kind === 'time_advance' || rec.kind === 'initial_bootstrap') && rec.storyTime.lo >= state.clock.lo) {
    state.clock = { ...rec.storyTime };
  }
}

function applyRecordCoreFields(state: WorldState, rec: LedgerRecord): void {
  const tick = rec.storyTime.lo;
  for (const d of rec.factsSetOrUnset) applyDelta(state, d, rec, tick);
  for (const occ of rec.occurrences || []) {
    if (state.occurrences.has(occ.occurrenceId)) continue;
    state.occurrences.set(occ.occurrenceId, {
      ...occ,
      recordId: rec.recordId,
      seq: rec.sequence,
      commitId: rec.commitId,
      kind: rec.kind,
      sourceMessageIds: rec.sourceRefs.map((s) => s.messageId),
    });
  }
  if (rec.packEventId && rec.disposition && (rec.override || !state.dispositions.has(rec.packEventId))) {
    state.dispositions.set(rec.packEventId, {
      disposition: rec.disposition,
      recordId: rec.recordId,
      occurrenceId: rec.eventOccurrenceIds[0],
      tick,
      reason: rec.dispositionReason,
      seq: rec.sequence,
    });
  }
  if (rec.kind === 'participation_decline' && rec.declinedEventId) state.declines.set(rec.declinedEventId, rec.recordId);
  if (rec.engagement) state.engagements.push({ ...rec.engagement, recordId: rec.recordId, seq: rec.sequence, tick });
  if (rec.contact) state.contacts.push({ ...rec.contact, recordId: rec.recordId, seq: rec.sequence, tick });
  if (rec.tie) state.ties.push({ ...rec.tie, recordId: rec.recordId, seq: rec.sequence, tick });
  for (const r of rec.relations || []) state.relations.push({ ...r, recordId: rec.recordId, seq: rec.sequence, tick });
  for (const l of rec.identityLinks || []) state.identityLinks.push({ ...l, recordId: rec.recordId, seq: rec.sequence, tick });
  for (const ce of rec.causalErosions || []) applyCausalErosionChange(state.causalErosions, ce, rec.sequence);
  for (const og of rec.orgGrowth || []) applyOrgGrowthChange(state.orgGrowth, og, rec, tick);
  applyCombat(state.combat, rec, tick);
  applyHostility(state.hostility, rec, tick);
  // a later Persona read describes the player (and the Persona's own people, groups, places) anew: it wins
  for (const re of rec.runtimeEntities || []) if (!state.runtimeEntities.has(re.id) || rec.kind === 'persona_seed') state.runtimeEntities.set(re.id, { ...re, recordId: rec.recordId });
  for (const r of rec.renames || []) {
    const re = state.runtimeEntities.get(r.id);
    if (re && re.name !== r.name) state.runtimeEntities.set(r.id, { ...re, name: r.name, aliases: [...new Set([...(re.aliases || []), re.name])].filter((x) => x !== r.name) });
  }
  applyNames(state.names, rec, tick);
  if (rec.schedules?.length) applySchedules(state, rec.schedules, rec, tick);
  for (const s of rec.enactedStepIds || []) if (!state.enactedSteps.has(s)) state.enactedSteps.set(s, rec.recordId);
  if (rec.kind === 'scene_frame' && rec.frameId) state.sceneFrame = { frameId: rec.frameId, since: tick, recordId: rec.recordId };
}

// ---------------------------------------------------------------------------------------------
// M28 Temporal Epoch Barrier, Pruning & Prefix-Snapshot Merge

function ensureTemporal(state: WorldState): TemporalState {
  if (!state.temporal) state.temporal = emptyTemporalState();
  return state.temporal;
}

/**
 * Filter a chronological record stream down to the surviving active timeline records,
 * discarding records from abandoned epochs pruned by `timeline_reset` / `loop_reset`.
 */
export function activeTimelineRecords(records: readonly LedgerRecord[]): LedgerRecord[] {
  let active: LedgerRecord[] = [];
  let saveAnchor: { id: string; tick: number; seq: number } | null = null;
  for (const r of records) {
    const tp = r.temporal;
    if (tp?.kind === 'save_anchor') {
      saveAnchor = { id: tp.id || `anchor_${r.recordId}`, tick: tp.tick, seq: r.sequence };
    } else if (tp && (tp.kind === 'timeline_reset' || tp.kind === 'loop_reset')) {
      const tTick = tp.kind === 'timeline_reset'
        ? tp.targetTick
        : (tp.targetTick ?? saveAnchor?.tick ?? r.storyTime.lo);
      const aSeq = tp.kind === 'timeline_reset'
        ? tp.targetSeq
        : (tp.anchorSeq ?? (saveAnchor && (!tp.anchorId || tp.anchorId === saveAnchor.id) ? saveAnchor.seq : undefined));
      active = active.filter((x) => {
        if (x.storyTime.lo > tTick) return false;
        if (aSeq !== undefined && x.sequence > aSeq) return false;
        return true;
      });
    }
    active.push(r);
  }
  return active;
}

function appendUniqueMemory(list: TravelerMemoryEntry[], entry: TravelerMemoryEntry, fallbackTravelers: readonly Id[]): void {
  if (!entry?.id || list.some((m) => m.id === entry.id)) return;
  const copy = cloneTravelerMemoryEntry(entry);
  if (!copy.travelerEntityIds.length && fallbackTravelers.length) {
    copy.travelerEntityIds = [...fallbackTravelers];
  }
  list.push(copy);
}

function appendUniqueCorridor(list: TransitCorridorRecord[], corridor: TransitCorridorRecord): void {
  if (!corridor?.id || list.some((c) => c.id === corridor.id)) return;
  list.push({ ...corridor, travelerEntityIds: [...corridor.travelerEntityIds] });
}

function mergeCarryBundleIntoTemporal(
  temporal: TemporalState,
  bundle: { entities?: readonly import('./time-travel').TravelerCarryEntity[]; memories?: readonly TravelerMemoryEntry[] } | undefined,
  fallbackTravelers: readonly Id[],
): void {
  if (!bundle) return;
  for (const ent of bundle.entities || []) {
    if (!ent?.entityId) continue;
    temporal.travelerOverlays.set(
      ent.entityId,
      mergeTravelerCarryEntity(temporal.travelerOverlays.get(ent.entityId), ent),
    );
  }
  for (const mem of bundle.memories || []) {
    appendUniqueMemory(temporal.privateMemories, mem, fallbackTravelers);
  }
}

function applyTemporalResetMeta(
  temporal: TemporalState,
  rec: LedgerRecord,
  payload: TimelineResetPayload | LoopResetPayload,
  abandonedState: WorldState,
): { targetTick: number; anchorSeq?: number; travelerEntityIds: Id[] } {
  const prevClock = Math.max(abandonedState.clock.lo, abandonedState.clock.hi);

  if (payload.kind === 'timeline_reset') {
    const targetTick = payload.targetTick;
    const anchorSeq = payload.targetSeq;
    const worldKey = payload.worldKey || 'main';
    const travelerEntityIds = uniq((payload.travelerEntityIds || []).filter(Boolean));
    const events = payload.archivedEvents
      ? payload.archivedEvents.map(cloneGhostArchivedEvent)
      : collectArchivedEvents(abandonedState, targetTick, prevClock, payload.worldKey);
    const conduitId = payload.conduitId || `ghost_${rec.recordId}`;
    if (!temporal.ghostConduits.some((g) => g.id === conduitId)) {
      const conduit: GhostConduitArchive = {
        id: conduitId,
        kind: 'ghost',
        worldKey,
        label: payload.label || rec.summary || `Timeline rewind #${temporal.epoch + 1}`,
        forkTick: targetTick,
        endTick: Math.max(targetTick, prevClock),
        travelerEntityIds,
        summary: payload.summary || rec.summary || '',
        events,
        ...(payload.carryBundle ? { carryBundle: cloneTravelerCarryBundle(payload.carryBundle) } : {}),
      };
      temporal.ghostConduits.push(conduit);
    }

    temporal.epoch += 1;
    temporal.lastResetTick = targetTick;
    temporal.lastResetSeq = rec.sequence;
    temporal.activeExcursion = null;

    mergeCarryBundleIntoTemporal(temporal, payload.carryBundle, travelerEntityIds);
    appendUniqueCorridor(temporal.transitCorridors, {
      id: payload.corridorId || `corridor_${rec.recordId}`,
      kind: 'rewind',
      worldKey,
      fromTick: prevClock,
      toTick: targetTick,
      fromConduitId: conduitId,
      travelerEntityIds,
      label: payload.label || rec.summary || `Rewind #${temporal.epoch}`,
    });

    return { targetTick, anchorSeq, travelerEntityIds };
  }

  // loop_reset (death-loop return to safe save anchor)
  const anchor = temporal.saveAnchor;
  const anchorId = payload.anchorId || anchor?.id || 'default_anchor';
  const targetTick = payload.targetTick ?? anchor?.tick ?? rec.storyTime.lo;
  const anchorSeq = payload.anchorSeq ?? (anchor && anchor.id === anchorId ? anchor.setAtSeq : undefined);
  const worldKey = payload.worldKey || anchor?.worldKey || 'main';
  const travelerEntityIds = uniq(
    (payload.travelerEntityIds?.length ? payload.travelerEntityIds : anchor?.travelerEntityIds || []).filter(Boolean),
  );
  let nextAttempt = 1;
  if (typeof payload.attemptNo === 'number' && Number.isFinite(payload.attemptNo) && payload.attemptNo >= 1) {
    nextAttempt = Math.floor(payload.attemptNo);
  } else {
    for (const s of temporal.trialStubs) {
      if (s.anchorId === anchorId && s.attemptNo >= nextAttempt) {
        nextAttempt = s.attemptNo + 1;
      }
    }
  }

  const events = payload.archivedEvents
    ? payload.archivedEvents.map(cloneGhostArchivedEvent)
    : collectArchivedEvents(abandonedState, targetTick, prevClock, payload.worldKey || anchor?.worldKey);
  const stubId = payload.stubId || `trial_${anchorId}_${nextAttempt}_${rec.recordId}`;
  const cause = payload.cause || rec.summary || '';
  const intelGained = payload.intelGained || '';
  if (!temporal.trialStubs.some((s) => s.id === stubId)) {
    const stub: TrialStubArchive = {
      id: stubId,
      worldKey,
      anchorId,
      attemptNo: nextAttempt,
      anchorTick: targetTick,
      endTick: Math.max(targetTick, prevClock),
      cause,
      intelGained,
      travelerEntityIds,
      events,
    };
    temporal.trialStubs.push(stub);
  }

  temporal.epoch += 1;
  temporal.lastResetTick = targetTick;
  temporal.lastResetSeq = rec.sequence;
  temporal.activeExcursion = null;

  if (payload.carryBundle) {
    mergeCarryBundleIntoTemporal(temporal, payload.carryBundle, travelerEntityIds);
  } else if (travelerEntityIds.length && (intelGained || cause)) {
    appendUniqueMemory(
      temporal.privateMemories,
      {
        id: `mem_${stubId}`,
        sourceKind: 'trial',
        sourceBranchId: stubId,
        attemptNo: nextAttempt,
        fromTick: targetTick,
        toTick: Math.max(targetTick, prevClock),
        summary: intelGained || cause,
        ...(cause ? { cause } : {}),
        ...(intelGained ? { intelGained } : {}),
        travelerEntityIds: [...travelerEntityIds],
        createdAtSeq: rec.sequence,
      },
      travelerEntityIds,
    );
  }

  appendUniqueCorridor(temporal.transitCorridors, {
    id: payload.corridorId || `corridor_${rec.recordId}`,
    kind: 'rewind',
    worldKey,
    fromTick: prevClock,
    toTick: targetTick,
    fromConduitId: stubId,
    travelerEntityIds,
    label: payload.label || `Loop #${nextAttempt}: ${cause || rec.summary || 'reset'}`,
  });

  return { targetTick, anchorSeq, travelerEntityIds };
}

function pruneWorldStateToTarget(
  state: WorldState,
  targetTick: number,
  anchorSeq: number | undefined,
  currentResetRec: LedgerRecord,
  travelerEntityIds: readonly Id[],
): void {
  const isAfter = (entryTick: number | undefined, entrySeq: number | undefined, recordId?: string): boolean => {
    const rec = recordId ? state.recordById.get(recordId) : undefined;
    const t = entryTick !== undefined ? entryTick : rec?.storyTime.lo;
    const s = entrySeq !== undefined ? entrySeq : rec?.sequence;
    if (t !== undefined && t > targetTick) return true;
    if (anchorSeq !== undefined && s !== undefined && s > anchorSeq) return true;
    return false;
  };

  // Surviving prefix records from earlier active timeline (excluding current reset record itself)
  const survivingPrefix = activeTimelineRecords(state.records).filter((r) => r.recordId !== currentResetRec.recordId);

  // 1. facts & idleChanges
  for (const map of [state.facts, state.idleChanges]) {
    for (const [k, list] of [...map.entries()]) {
      const kept = list.filter((tr) => !isAfter(tr.tick, tr.seq, tr.recordId));
      if (kept.length) map.set(k, kept);
      else map.delete(k);
    }
  }

  // 2. occurrences
  for (const [occId, occ] of [...state.occurrences.entries()]) {
    if (isAfter(occ.time.lo, occ.seq, occ.recordId)) state.occurrences.delete(occId);
  }

  // 3. dispositions (restore earlier surviving disposition if an override was pruned)
  const prunedDispositions = new Set<Id>();
  for (const [evId, d] of [...state.dispositions.entries()]) {
    if (isAfter(d.tick, d.seq, d.recordId)) {
      state.dispositions.delete(evId);
      prunedDispositions.add(evId);
    }
  }
  if (prunedDispositions.size) {
    for (const r of survivingPrefix) {
      if (!r.packEventId || !r.disposition || !prunedDispositions.has(r.packEventId)) continue;
      if (r.override || !state.dispositions.has(r.packEventId)) {
        state.dispositions.set(r.packEventId, {
          disposition: r.disposition,
          recordId: r.recordId,
          occurrenceId: r.eventOccurrenceIds[0],
          tick: r.storyTime.lo,
          reason: r.dispositionReason,
          seq: r.sequence,
        });
      }
    }
  }

  // 4. declines
  const prunedDeclines = new Set<Id>();
  for (const [evId, recId] of [...state.declines.entries()]) {
    if (isAfter(undefined, undefined, recId)) {
      state.declines.delete(evId);
      prunedDeclines.add(evId);
    }
  }
  if (prunedDeclines.size) {
    for (const r of survivingPrefix) {
      if (r.kind === 'participation_decline' && r.declinedEventId && prunedDeclines.has(r.declinedEventId)) {
        state.declines.set(r.declinedEventId, r.recordId);
      }
    }
  }

  // 5-9. engagements, contacts, ties, relations, identityLinks
  state.engagements = state.engagements.filter((e) => !isAfter(e.tick, e.seq, e.recordId));
  state.contacts = state.contacts.filter((c) => !isAfter(c.tick, c.seq, c.recordId));
  state.ties = state.ties.filter((t) => !isAfter(t.tick, t.seq, t.recordId));
  state.relations = state.relations.filter((r) => !isAfter(r.tick, r.seq, r.recordId));
  state.identityLinks = state.identityLinks.filter((l) => !isAfter(l.tick, l.seq, l.recordId));

  // 10. causalErosions (lossless rebuild from surviving prefix)
  if (state.causalErosions.size) {
    state.causalErosions.clear();
    for (const r of survivingPrefix) {
      for (const ce of r.causalErosions || []) applyCausalErosionChange(state.causalErosions, ce, r.sequence);
    }
  }

  // 11. orgGrowth
  for (const [orgId, list] of [...state.orgGrowth.entries()]) {
    const kept = list.filter((e) => !isAfter(e.tick, e.seq, e.recordId));
    if (kept.length) state.orgGrowth.set(orgId, kept);
    else state.orgGrowth.delete(orgId);
  }

  // 12. combat
  state.combat.links = state.combat.links.filter((x) => !isAfter(x.tick, x.seq, x.recordId));
  state.combat.statuses = state.combat.statuses.filter((x) => !isAfter(x.tick, x.seq, x.recordId));
  state.combat.styles = state.combat.styles.filter((x) => !isAfter(x.tick, x.seq, x.recordId));
  state.combat.fights = state.combat.fights.filter((x) => !isAfter(x.tick, x.seq, x.recordId));
  state.combat.witnessed = state.combat.witnessed.filter((x) => !isAfter(x.tick, x.seq, x.recordId));

  // 13. hostility (grudges & dangers)
  state.hostility.grudges = state.hostility.grudges.filter((g) => !isAfter(g.tick, g.seq, g.recordId));
  state.hostility.dangers = state.hostility.dangers.filter((d) => !isAfter(d.tick, d.seq, d.recordId));

  // 14. names
  state.names = state.names.filter((n) => !isAfter(n.tick, n.seq, n.recordId));

  // 14b. schedules (lossless rebuild from surviving prefix so pruned 'end' records restore earlier active duties)
  if (state.schedules.length) {
    state.schedules = [];
    for (const r of survivingPrefix) {
      if (r.schedules?.length) applySchedules(state, r.schedules, r, r.storyTime.lo);
    }
  }

  // 15. enactedSteps
  const prunedSteps = new Set<string>();
  for (const [stepId, recId] of [...state.enactedSteps.entries()]) {
    if (isAfter(undefined, undefined, recId)) {
      state.enactedSteps.delete(stepId);
      prunedSteps.add(stepId);
    }
  }
  if (prunedSteps.size) {
    for (const r of survivingPrefix) {
      for (const s of r.enactedStepIds || []) {
        if (prunedSteps.has(s) && !state.enactedSteps.has(s)) state.enactedSteps.set(s, r.recordId);
      }
    }
  }

  // Runtime entities: rebuild from surviving prefix while keeping any traveler entity created after targetTick
  const travelerSet = new Set<Id>(travelerEntityIds);
  const keptTravelerEntities = new Map<Id, RuntimeEntity & { recordId: string }>();
  for (const [id, re] of state.runtimeEntities) {
    if (travelerSet.has(id)) keptTravelerEntities.set(id, re);
  }
  const rebuiltEntities = new Map<Id, RuntimeEntity & { recordId: string }>();
  for (const r of survivingPrefix) {
    for (const re of r.runtimeEntities || []) {
      if (!rebuiltEntities.has(re.id) || r.kind === 'persona_seed') {
        rebuiltEntities.set(re.id, { ...re, recordId: r.recordId });
      }
    }
    for (const rn of r.renames || []) {
      const cur = rebuiltEntities.get(rn.id);
      if (cur && cur.name !== rn.name) {
        rebuiltEntities.set(rn.id, {
          ...cur,
          name: rn.name,
          aliases: [...new Set([...(cur.aliases || []), cur.name])].filter((x) => x !== rn.name),
        });
      }
    }
  }
  for (const [id, re] of keptTravelerEntities) {
    if (!rebuiltEntities.has(id)) rebuiltEntities.set(id, re);
  }
  state.runtimeEntities = rebuiltEntities;

  // sceneFrame: restore latest surviving scene_frame if post-target frame was pruned
  if (state.sceneFrame && isAfter(state.sceneFrame.since, undefined, state.sceneFrame.recordId)) {
    let restored: { frameId: Id; since: number; recordId: string } | null = null;
    for (const r of survivingPrefix) {
      if (r.kind === 'scene_frame' && r.frameId) {
        restored = { frameId: r.frameId, since: r.storyTime.lo, recordId: r.recordId };
      }
    }
    state.sceneFrame = restored;
  }

  // Explicit committed clock rollback to targetTick
  state.clock = { lo: targetTick, hi: targetTick, precision: 'minute' };
}

function applyTemporalResetInPlace(
  state: WorldState,
  rec: LedgerRecord,
  payload: TimelineResetPayload | LoopResetPayload,
): void {
  const temporal = ensureTemporal(state);
  const { targetTick, anchorSeq, travelerEntityIds } = applyTemporalResetMeta(temporal, rec, payload, state);
  pruneWorldStateToTarget(state, targetTick, anchorSeq, rec, travelerEntityIds);
}

function applyTemporalNonReset(
  state: WorldState,
  rec: LedgerRecord,
  payload: Exclude<TemporalRecordPayload, TimelineResetPayload | LoopResetPayload>,
): void {
  const temporal = ensureTemporal(state);

  if (payload.kind === 'save_anchor') {
    temporal.saveAnchor = {
      id: payload.id || `anchor_${rec.recordId}`,
      worldKey: payload.worldKey || 'main',
      tick: payload.tick,
      label: payload.label || rec.summary || '',
      anchorMessageId: payload.anchorMessageId ?? null,
      travelerEntityIds: uniq((payload.travelerEntityIds || []).filter(Boolean)),
      setAtSeq: rec.sequence,
    };
    return;
  }

  if (payload.kind === 'excursion_enter') {
    // Strictly never modifies state.sceneFrame (avoids conflicting with M26 multi-world w_<key>__main_frame).
    const worldKey = payload.worldKey || 'main';
    const departTick = payload.departTick ?? state.clock.lo;
    const targetTick = payload.targetTick;
    const travelerEntityIds = uniq((payload.travelerEntityIds || []).filter(Boolean));
    const excursionId = payload.id || `exc_${rec.recordId}`;
    const carryBundle = payload.carryBundle
      ? cloneTravelerCarryBundle(payload.carryBundle)
      : { travelerEntityIds: [...travelerEntityIds], carriedFromTick: departTick, entities: [], memories: [] };

    temporal.activeExcursion = {
      id: excursionId,
      worldKey,
      departTick,
      targetTick,
      currentLocalTick: targetTick,
      label: payload.label || rec.summary || '',
      travelerEntityIds,
      carryBundle,
    };

    mergeCarryBundleIntoTemporal(temporal, carryBundle, travelerEntityIds);

    const existingIdx = temporal.ghostConduits.findIndex((g) => g.id === excursionId);
    const activeConduit: GhostConduitArchive = {
      id: excursionId,
      kind: 'excursion',
      worldKey,
      label: payload.label || rec.summary || 'Excursion',
      forkTick: departTick,
      targetTick,
      endTick: targetTick,
      travelerEntityIds,
      summary: payload.summary || rec.summary || '',
      events: [],
      carryBundle: cloneTravelerCarryBundle(carryBundle),
      active: true,
    };
    if (existingIdx >= 0) temporal.ghostConduits[existingIdx] = activeConduit;
    else temporal.ghostConduits.push(activeConduit);

    appendUniqueCorridor(temporal.transitCorridors, {
      id: payload.corridorId || `corridor_${rec.recordId}`,
      kind: 'excursion',
      worldKey,
      fromTick: departTick,
      toTick: targetTick,
      toConduitId: excursionId,
      travelerEntityIds,
      label: payload.label || rec.summary || 'Excursion depart',
    });
    return;
  }

  if (payload.kind === 'excursion_exit') {
    // Strictly never modifies state.sceneFrame.
    const active = temporal.activeExcursion;
    const excursionId = payload.excursionId || active?.id || `exc_${rec.recordId}`;
    const worldKey = payload.worldKey || active?.worldKey || 'main';
    const departTick = active?.departTick ?? rec.storyTime.lo;
    const targetTick = active?.targetTick ?? rec.storyTime.lo;
    const endLocalTick = payload.endLocalTick ?? active?.currentLocalTick ?? targetTick;
    const returnTick = payload.returnTick ?? departTick;
    const travelerEntityIds = uniq(
      (payload.travelerEntityIds?.length ? payload.travelerEntityIds : active?.travelerEntityIds || []).filter(Boolean),
    );

    let enterSeq: number | undefined;
    for (let i = state.records.length - 1; i >= 0; i--) {
      const r = state.records[i];
      if (r.temporal?.kind === 'excursion_enter' && (r.temporal.id || `exc_${r.recordId}`) === excursionId) {
        enterSeq = r.sequence;
        break;
      }
    }

    const loTick = Math.min(targetTick, endLocalTick);
    const hiTick = Math.max(targetTick, endLocalTick);
    const events = payload.archivedEvents
      ? payload.archivedEvents.map(cloneGhostArchivedEvent)
      : collectArchivedEvents(state, loTick - 1, hiTick, payload.worldKey || active?.worldKey, enterSeq);

    const effectiveBundle = payload.carryBundle
      ? cloneTravelerCarryBundle(payload.carryBundle)
      : active?.carryBundle
        ? cloneTravelerCarryBundle(active.carryBundle)
        : undefined;

    const archived: GhostConduitArchive = {
      id: excursionId,
      kind: 'excursion',
      worldKey,
      label: payload.label || active?.label || rec.summary || 'Excursion',
      forkTick: departTick,
      targetTick,
      endTick: endLocalTick,
      returnTick,
      travelerEntityIds,
      summary: payload.summary || rec.summary || '',
      events,
      ...(effectiveBundle ? { carryBundle: effectiveBundle } : {}),
      active: false,
    };

    const idx = temporal.ghostConduits.findIndex((g) => g.id === excursionId);
    if (idx >= 0) temporal.ghostConduits[idx] = archived;
    else temporal.ghostConduits.push(archived);

    if (payload.carryBundle) {
      mergeCarryBundleIntoTemporal(temporal, payload.carryBundle, travelerEntityIds);
    }

    temporal.activeExcursion = null;

    appendUniqueCorridor(temporal.transitCorridors, {
      id: payload.corridorId || `corridor_${rec.recordId}`,
      kind: 'excursion',
      worldKey,
      fromTick: endLocalTick,
      toTick: returnTick,
      fromConduitId: excursionId,
      travelerEntityIds,
      label: payload.label || `Return: ${archived.label}`,
    });

    if (returnTick > state.clock.lo) {
      state.clock = { lo: returnTick, hi: returnTick, precision: 'minute' };
    }
    return;
  }

  if (payload.kind === 'future_jump') {
    const worldKey = payload.worldKey || 'main';
    const fromTick = payload.fromTick ?? state.clock.lo;
    const toTick = payload.toTick;
    const travelerEntityIds = uniq((payload.travelerEntityIds || []).filter(Boolean));
    const segId = payload.id || `fog_${rec.recordId}`;

    if (!temporal.fogSegments.some((f) => f.id === segId)) {
      temporal.fogSegments.push({
        id: segId,
        worldKey,
        fromTick,
        toTick,
        travelerEntityIds,
        ...(payload.summary ? { summary: payload.summary } : {}),
        revealedIds: [],
      });
    }

    appendUniqueCorridor(temporal.transitCorridors, {
      id: payload.corridorId || `corridor_${rec.recordId}`,
      kind: 'future_jump',
      worldKey,
      fromTick,
      toTick,
      toConduitId: segId,
      travelerEntityIds,
      label: payload.label || rec.summary || 'Future jump',
    });

    if (payload.carryBundle) {
      mergeCarryBundleIntoTemporal(temporal, payload.carryBundle, travelerEntityIds);
    }

    if (toTick > state.clock.lo) {
      state.clock = { lo: toTick, hi: toTick, precision: 'minute' };
    }
    return;
  }

  if (payload.kind === 'fog_reveal') {
    const targets = temporal.fogSegments.filter((seg) => {
      if (payload.segmentId) return seg.id === payload.segmentId;
      if (payload.worldKey) return seg.worldKey === payload.worldKey;
      return true;
    });
    const toAdd = (payload.revealedIds || []).filter(Boolean);
    for (const seg of targets) {
      if (toAdd.length) {
        seg.revealedIds = uniq([...seg.revealedIds, ...toAdd]);
      }
      if (payload.allRevealed === true) {
        seg.allRevealed = true;
      }
      if (payload.summary !== undefined) {
        seg.summary = payload.summary;
      }
    }
  }
}

function cloneFactValue(v: FactValue | undefined): FactValue | undefined {
  return Array.isArray(v) ? [...v] : v;
}

function cloneTransitionsMap(src: Map<string, Transition[]>): Map<string, Transition[]> {
  const out = new Map<string, Transition[]>();
  for (const [k, list] of src) {
    out.set(
      k,
      list.map((t) => ({
        ...t,
        ...(t.value !== undefined ? { value: cloneFactValue(t.value) } : {}),
        ...(t.change ? { change: { op: t.change.op, value: cloneFactValue(t.change.value)! } } : {}),
      })),
    );
  }
  return out;
}

/** Pure deep clone of a WorldState snapshot (never mutates the source snapshot). */
export function cloneWorldState(s: WorldState): WorldState {
  const occurrences = new Map<string, OccurrenceEntry>();
  for (const [id, o] of s.occurrences) {
    occurrences.set(id, {
      ...o,
      actors: [...o.actors],
      affected: [...o.affected],
      locations: [...o.locations],
      time: { ...o.time },
      outcome: o.outcome.map((d) => ({ ...d, ...('value' in d ? { value: cloneFactValue(d.value)! } : {}) })),
      causes: [...o.causes],
      refPhrases: [...o.refPhrases],
      ...(o.linkedFrom ? { linkedFrom: [...o.linkedFrom] } : {}),
      visibility: { mode: o.visibility.mode, knower_ids: [...o.visibility.knower_ids] },
      sourceMessageIds: [...o.sourceMessageIds],
    });
  }
  const dispositions = new Map<Id, Disposition>();
  for (const [id, d] of s.dispositions) dispositions.set(id, { ...d });

  const causalErosions = new Map<Id, CausalErosionEntry>();
  for (const [id, ce] of s.causalErosions) {
    causalErosions.set(id, {
      ...ce,
      ...(ce.semantic ? { semantic: { ...ce.semantic, citedOccurrenceIds: [...ce.semantic.citedOccurrenceIds] } } : {}),
    });
  }

  const orgGrowth = new Map<Id, OrgGrowthEntry[]>();
  for (const [id, list] of s.orgGrowth) {
    orgGrowth.set(
      id,
      list.map((e) => ({ ...e, ...(e.territoryIds ? { territoryIds: [...e.territoryIds] } : {}) })),
    );
  }

  const runtimeEntities = new Map<Id, RuntimeEntity & { recordId: string }>();
  for (const [id, re] of s.runtimeEntities) {
    runtimeEntities.set(id, { ...re, aliases: [...re.aliases] });
  }

  const clonedTemporal = cloneTemporalState(s.temporal);
  return {
    packHash: s.packHash,
    facts: cloneTransitionsMap(s.facts),
    idleChanges: cloneTransitionsMap(s.idleChanges),
    occurrences,
    dispositions,
    declines: new Map(s.declines),
    engagements: s.engagements.map((e) => ({
      ...e,
      ...(e.linkedEvents ? { linkedEvents: [...e.linkedEvents] } : {}),
      ...(e.linkedEntities ? { linkedEntities: [...e.linkedEntities] } : {}),
      ...(e.linkedSideLines ? { linkedSideLines: [...e.linkedSideLines] } : {}),
    })),
    contacts: s.contacts.map((c) => ({ ...c, actors: [...c.actors] })),
    ties: s.ties.map((t) => ({ ...t })),
    relations: s.relations.map((r) => ({
      ...r,
      people: [r.people[0], r.people[1]] as [Id, Id],
      views: r.views.map((v) => ({
        ...v,
        ...(v.address ? { address: v.address.map((a) => ({ ...a })) } : {}),
      })),
    })),
    identityLinks: s.identityLinks.map((l) => ({
      ...l,
      ...(l.addKnowers ? { addKnowers: [...l.addKnowers] } : {}),
      ...(l.removeKnowers ? { removeKnowers: [...l.removeKnowers] } : {}),
    })),
    causalErosions,
    orgGrowth,
    combat: {
      links: s.combat.links.map((x) => ({ ...x })),
      statuses: s.combat.statuses.map((x) => ({ ...x })),
      styles: s.combat.styles.map((x) => ({ ...x, style: { ...x.style } })),
      fights: s.combat.fights.map((x) => ({
        ...x,
        participants: [...x.participants],
        ...(x.things ? { things: x.things.map((th) => ({ ...th })) } : {}),
        ...(x.ended ? { ended: [...x.ended] } : {}),
      })),
      witnessed: s.combat.witnessed.map((x) => ({ ...x, who: [...x.who] })),
    },
    hostility: {
      grudges: s.hostility.grudges.map((g) => ({ ...g })),
      dangers: s.hostility.dangers.map((d) => ({ ...d })),
    },
    runtimeEntities,
    names: s.names.map((n) => ({ ...n })),
    schedules: s.schedules.map((sc) => ({ ...sc, actors: [...sc.actors] })),
    enactedSteps: new Map(s.enactedSteps),
    clock: { ...s.clock },
    sceneFrame: s.sceneFrame ? { ...s.sceneFrame } : null,
    told: new Map(s.told),
    eventEnds: new Map(s.eventEnds),
    records: [...s.records],
    recordById: new Map(s.recordById),
    lastSeq: s.lastSeq,
    ...(clonedTemporal ? { temporal: clonedTemporal } : {}),
  };
}

/**
 * Lossless prefix-snapshot merge helper for Wave 2 `replay.ts`:
 * Takes an exact prefix snapshot `baseState` (never mutated), preserves `priorTemporal` across the reset,
 * archives the abandoned interval from `abandonedState`, increments `epoch`, applies `carryBundle` overlays/memories
 * & transit corridors, and returns the fresh post-reset `WorldState`.
 */
export function mergePreservedTemporalIntoBase(
  baseState: WorldState,
  priorTemporal: TemporalState | undefined,
  resetRecord: LedgerRecord,
  abandonedState?: WorldState | null,
): WorldState {
  const next = cloneWorldState(baseState);
  const temporal = cloneTemporalState(priorTemporal ?? abandonedState?.temporal ?? baseState.temporal) ?? emptyTemporalState();
  next.temporal = temporal;

  if (abandonedState) {
    next.records = [...abandonedState.records];
    next.recordById = new Map(abandonedState.recordById);
    next.lastSeq = Math.max(next.lastSeq, abandonedState.lastSeq);
  }
  if (!next.recordById.has(resetRecord.recordId)) {
    next.recordById.set(resetRecord.recordId, resetRecord);
    next.records.push(resetRecord);
  }
  next.lastSeq = Math.max(next.lastSeq, resetRecord.sequence);

  const tp = resetRecord.temporal;
  if (tp && (tp.kind === 'timeline_reset' || tp.kind === 'loop_reset')) {
    const sourceForArchive = abandonedState ?? next;
    const { targetTick, travelerEntityIds } = applyTemporalResetMeta(temporal, resetRecord, tp, sourceForArchive);
    if (abandonedState) {
      for (const tid of travelerEntityIds) {
        if (!next.runtimeEntities.has(tid) && abandonedState.runtimeEntities.has(tid)) {
          const re = abandonedState.runtimeEntities.get(tid)!;
          next.runtimeEntities.set(tid, { ...re, aliases: [...re.aliases] });
        }
      }
    }
    next.clock = { lo: targetTick, hi: targetTick, precision: 'minute' };
    applyRecordCoreFields(next, resetRecord);
  } else {
    applyRecordCoreFields(next, resetRecord);
    if (tp) applyTemporalNonReset(next, resetRecord, tp);
  }

  return next;
}

function applyCausalErosionChange(map: Map<Id, CausalErosionEntry>, ce: CausalErosionChange, seq: number): void {
  if (!ce?.eventId) return;
  const prev = map.get(ce.eventId);
  const next: CausalErosionEntry = prev
    ? {
        ...prev,
        ...(prev.semantic ? { semantic: { ...prev.semantic, citedOccurrenceIds: [...prev.semantic.citedOccurrenceIds] } } : {}),
      }
    : { eventId: ce.eventId };
  if (ce.mode === 'override') {
    if (!ce.override || ce.override === 'auto') {
      delete next.override;
      delete next.overrideReason;
      delete next.overrideSeq;
    } else {
      next.override = ce.override;
      next.overrideReason = ce.reason;
      next.overrideSeq = seq;
    }
  } else if (ce.mode === 'semantic') {
    if (!ce.status || ce.status === 'intact') {
      delete next.semantic;
    } else {
      next.semantic = {
        status: ce.status,
        citedOccurrenceIds: [...new Set((ce.citedOccurrenceIds || []).filter(Boolean))],
        reason: ce.reason,
        seq,
        source: ce.source === 'backfill' ? 'backfill' : 'impact',
      };
    }
  }
  if (!next.override && !next.semantic) map.delete(ce.eventId);
  else map.set(ce.eventId, next);
}

function applyOrgGrowthChange(
  map: Map<Id, OrgGrowthEntry[]>,
  og: OrgGrowthChange,
  rec: LedgerRecord,
  fallbackTick: number,
): void {
  if (!og?.orgId) return;
  const prev = map.get(og.orgId);
  if (og.mode === 'auto' && (!prev || !prev.some((e) => e.mode !== 'auto'))) return;
  const entryTick = typeof og.atTick === 'number' && Number.isFinite(og.atTick) ? og.atTick : fallbackTick;
  const territories = Array.isArray(og.territoryIds)
    ? [...new Set(og.territoryIds.map((id) => String(id || '').trim()).filter(Boolean))]
    : [];
  const rawNote = typeof og.note === 'string' ? og.note.trim() : '';
  const note = rawNote ? rawNote.slice(0, 300) : undefined;
  let weightDelta: number | undefined;
  if (typeof og.weightDelta === 'number' && Number.isFinite(og.weightDelta)) {
    if (og.mode === 'set') weightDelta = Math.max(0, Math.min(100, og.weightDelta));
    else if (og.mode === 'delta') weightDelta = Math.max(-100, Math.min(100, og.weightDelta));
  }
  const entry: OrgGrowthEntry = {
    orgId: og.orgId,
    mode: og.mode,
    ...(og.tier ? { tier: og.tier } : {}),
    ...(weightDelta !== undefined ? { weightDelta } : {}),
    ...(territories.length ? { territoryIds: territories } : {}),
    ...(note !== undefined ? { note } : {}),
    tick: entryTick,
    seq: rec.sequence,
    recordId: rec.recordId,
    source: og.source,
  };
  const next = prev ? [...prev, entry] : [entry];
  next.sort((a, b) => a.tick - b.tick || a.seq - b.seq);
  map.set(og.orgId, next);
}

function applyDelta(state: WorldState, d: FactDelta, rec: LedgerRecord, tick: number) {
  const k = factKey(d.entity_id, d.predicate);
  const t: Transition = {
    tick,
    tickHi: rec.storyTime.hi,
    seq: rec.sequence,
    op: d.op === 'unset' ? 'unset' : 'set',
    value: d.op === 'set' ? normalizeValue(d.value) : undefined,
    recordId: rec.recordId,
    kind: rec.kind,
  };
  if (d.op === 'add' || d.op === 'remove') t.change = { op: d.op, value: d.value };
  if (d.op !== 'unset' && d.until && d.until !== 'lasting') {
    // Who holds an object does not end by the clock: it changes when the object changes hands. (A model filled in
    // minutes because every change must say how long; when they ran out, the object was "back" with whoever the
    // record before named, and a reply weeks later failed on it.) Until an event still ends it.
    if ('minutes' in d.until) { if (d.predicate !== HOLDER) t.end = tick + Math.max(1, Math.round(d.until.minutes)); }
    else { t.untilEvent = d.until.event; t.end = state.eventEnds.get(d.until.event); }
  }
  // ordered by (tick, seq), with the changes that change nothing in their places
  const all = [...(state.facts.get(k) || []), ...(state.idleChanges.get(k) || []), t].sort((a, b) => a.tick - b.tick || a.seq - b.seq);
  // add/remove apply to the fact as it stands at their time: this one, and those after it up to the next set/unset
  // (which stands on nothing before it)
  const list: Transition[] = [], idle: Transition[] = [];
  let at = all.indexOf(t), settled = false;
  for (let i = 0; i < all.length; i++) {
    const x = all[i];
    if (i > at && !x.change) settled = true;
    if (x.change && i >= at && !settled) {
      const cur = list[list.length - 1];
      const r = applyChange(cur && cur.op === 'set' ? cur.value : undefined, { ...x.change, entity_id: d.entity_id, predicate: d.predicate });
      if (r === 'same') { idle.push(x); continue; }
      x.op = r.value === undefined ? 'unset' : 'set';
      x.value = r.value === undefined ? undefined : normalizeValue(r.value);
    } else if (x.change && (state.idleChanges.get(k) || []).includes(x)) { idle.push(x); continue; }
    list.push(x);
  }
  if (list.length) state.facts.set(k, list); else state.facts.delete(k);
  if (idle.length) state.idleChanges.set(k, idle); else state.idleChanges.delete(k);
}

export function reduce(pack: LoadedPack, records: LedgerRecord[]): WorldState {
  const s = emptyState(pack);
  const ordered = [...records].sort((a, b) => a.sequence - b.sequence);
  for (const r of ordered) applyRecord(s, r);
  return s;
}

export interface Checkpoint { tick: number; seq?: number }

export interface FactAt {
  known: boolean;
  value?: FactValue;
  validFrom?: number;
  /** When what holds now is over (it was set for a while); absent: until it is changed. */
  endsAt?: number;
  supportRecordId?: string;
  /** Transitions whose uncertain time overlaps the checkpoint (reported, never silently resolved). */
  uncertain: Transition[];
  /** For `location`: set when the latest location transition expired instead of snapping back to an older location. */
  expiredLocation?: { value: FactValue; validFrom: number; endedAt: number; recordId: string };
}

/** Who holds an object (a pack's and a game's objects alike). */
export const HOLDER = 'holder';
/** Where an entity is located. When a timed stay ends, location never snaps back to an earlier historical location. */
export const LOCATION = 'location';

/** Value of a fact at a checkpoint (tick, optional sequence bound). */
/** Whether a transition is over at a time: its end has come, or the event it lasted until is settled by then. */
export function transitionOver(state: WorldState, t: Transition, tick: number): boolean {
  if (t.end !== undefined && tick >= t.end) return true;
  const d = t.untilEvent ? state.dispositions.get(t.untilEvent) : undefined;
  return !!d && d.tick <= tick && d.tick >= t.tick;
}

/** Value of a fact at a checkpoint (tick, optional sequence bound; none: the current clock). A change that held only
 *  for a while is over at its end: for non-location predicates the fact falls back to the last change still holding;
 *  for `location`, an expired latest transition proves the entity left any older place and never snaps back to it. */
export function factAt(state: WorldState, entity: Id, predicate: Id, cp?: Checkpoint): FactAt {
  const list = state.facts.get(factKey(entity, predicate)) || [];
  const now = cp ? cp.tick : state.clock.lo;
  const uncertain: Transition[] = [];
  if (predicate === LOCATION) {
    let latest: Transition | undefined;
    for (const t of list) {
      if (cp) {
        if (cp.seq !== undefined && t.seq > cp.seq) continue;
        if (t.tick > cp.tick) continue;
        if (t.tickHi > cp.tick && t.tick < cp.tick) uncertain.push(t);
      }
      latest = t;
    }
    if (!latest || latest.op === 'unset') return { known: false, uncertain, supportRecordId: latest?.recordId };
    if (transitionOver(state, latest, now)) {
      const endedAt = latest.end !== undefined
        ? latest.end
        : (latest.untilEvent ? state.dispositions.get(latest.untilEvent)?.tick ?? now : now);
      return {
        known: false,
        uncertain,
        supportRecordId: latest.recordId,
        expiredLocation: {
          value: latest.value!,
          validFrom: latest.tick,
          endedAt,
          recordId: latest.recordId,
        },
      };
    }
    const endsAt = latest.end !== undefined ? latest.end : undefined;
    return { known: true, value: latest.value, validFrom: latest.tick, supportRecordId: latest.recordId, uncertain, ...(endsAt !== undefined ? { endsAt } : {}) };
  }
  let cur: Transition | undefined;
  for (const t of list) {
    if (cp) {
      if (cp.seq !== undefined && t.seq > cp.seq) continue;
      if (t.tick > cp.tick) continue;
      if (t.tickHi > cp.tick && t.tick < cp.tick) uncertain.push(t);
    }
    if (transitionOver(state, t, now)) continue;
    cur = t;
  }
  const value = clothingValue(predicate, cur?.value);
  if (!cur || cur.op === 'unset' || value === undefined || sceneSuperseded(state, entity, predicate, cur.value, cur, cp ?? { tick: now })) {
    return { known: false, uncertain, supportRecordId: cur?.recordId };
  }
  const endsAt = cur.end !== undefined ? cur.end : undefined;
  return { known: true, value, validFrom: cur.tick, supportRecordId: cur.recordId, uncertain, ...(endsAt !== undefined ? { endsAt } : {}) };
}

// ---- M28.13i Lightweight Scheduled Duties / Appointments ---------------------------------------

function normScheduleText(s: string): string {
  return String(s || '').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
}

function scheduleTokens(s: string): Set<string> {
  const clean = String(s || '').normalize('NFKC').toLowerCase();
  const out = new Set<string>();
  for (const w of clean.match(/[a-z0-9]{2,}/g) || []) out.add(w);
  const cjkRuns = clean.match(/[\u3400-\u9fff\u3040-\u30ff]+/g) || [];
  for (const run of cjkRuns) {
    if (run.length === 1) out.add(run);
    for (let i = 0; i + 1 < run.length; i++) out.add(run.slice(i, i + 2));
  }
  return out;
}

function taskOverlapScore(a: string, b: string): number {
  const na = normScheduleText(a);
  const nb = normScheduleText(b);
  if (!na || !nb) return 0;
  if (na === nb) return 200;
  if (Math.min(na.length, nb.length) >= 3 && (na.includes(nb) || nb.includes(na))) return 150;
  const ta = scheduleTokens(a);
  const tb = scheduleTokens(b);
  if (!ta.size || !tb.size) return 0;
  let overlap = 0;
  for (const tok of ta) if (tb.has(tok)) overlap++;
  if (overlap === 0) return 0;
  const ratio = overlap / Math.min(ta.size, tb.size);
  if (overlap >= 2 && ratio >= 0.5) return 100 + overlap;
  if (overlap >= 2 || ratio >= 0.25) return overlap;
  return 0;
}

function tasksSimilar(a: string, b: string): boolean {
  return taskOverlapScore(a, b) >= 100;
}

function scheduleRangesOverlap(aStart: number, aEnd: number | null, bStart: number, bEnd: number | null): boolean {
  const ae = aEnd ?? Infinity;
  const be = bEnd ?? Infinity;
  if (aEnd !== null && aStart === aEnd) return bStart <= aStart && aStart < be;
  if (bEnd !== null && bStart === bEnd) return aStart <= bStart && bStart < ae;
  return aStart < be && bStart < ae;
}

// Resolve one duty only. A name or place on its own is never proof that
// an explicitly different task ended. Preserve ties for a later correction.
export function matchDuty(
  duties: readonly ScheduledDuty[], actors: readonly Id[], task: string, place: string | null, tick: number,
  scheduleId?: string,
): ScheduledDuty | undefined {
  if (!task && !scheduleId) return undefined;
  let best: ScheduledDuty | undefined, score = -1;
  for (const d of duties) {
    if (scheduleId && scheduleId !== d.scheduleId) continue;
    if (d.status !== 'active' || d.starts > tick || (d.ends !== null && d.ends < tick)) continue;
    if (!d.actors.some(a => actors.includes(a))) continue;
    if (place && d.place && normScheduleText(place) !== normScheduleText(d.place)) continue;
    const overlap = task ? Math.max(taskOverlapScore(d.task, task),
      taskOverlapScore(d.task, task.replace(/(?:提前)?(?:换班|交接)?(?:已)?结束$/u, ''))) : 0;
    if (task && overlap < 100) continue;
    const rank = overlap + Number(!!place && !!d.place);
    if (rank > score) { best = d; score = rank; }
    else if (rank === score) best = undefined;
  }
  return best;
}

// Canonicalization happens at the read boundary. Reconcile both sides of a
// duty there, including a historical end that used the new pack's id.
export function projectSchedules(state: WorldState, mapId: (id: Id) => Id): ScheduledDuty[] {
  if (!state.schedules.length) return state.schedules;
  const view: Pick<WorldState, 'schedules'> = { schedules: [] };
  for (const rec of activeTimelineRecords(state.records)) {
    if (!rec.schedules?.length) continue;
    const entries = rec.schedules.map(entry => ({
      ...entry, actors: entry.actors.map(mapId), place: entry.place ? mapId(entry.place) : entry.place,
    }));
    applySchedules(view, entries, rec, rec.storyTime.lo, true);
  }
  return view.schedules;
}

function applySchedules(
  state: Pick<WorldState, 'schedules'>,
  entries: readonly ScheduledDutyEntry[],
  rec: LedgerRecord,
  tick: number,
  forPlay = false,
): void {
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (!entry || (entry.action !== 'set' && entry.action !== 'end')) continue;
    const actors = uniq((entry.actors || []).map((a) => String(a || '').trim()).filter(Boolean));
    if (!actors.length) continue;
    const task = String(entry.task || '').trim().slice(0, 160);
    const place = entry.place ? String(entry.place).trim().slice(0, 160) || null : null;
    if (entry.action === 'set') {
      if (!task) continue;
      const starts = typeof entry.starts === 'number' && Number.isFinite(entry.starts) ? entry.starts : tick;
      const ends = typeof entry.ends === 'number' && Number.isFinite(entry.ends) && entry.ends >= starts
        ? entry.ends
        : null;
      for (const existing of state.schedules) {
        if (existing.status !== 'active') continue;
        const actorOverlap = existing.actors.some((a) => actors.includes(a));
        if (!actorOverlap) continue;
        const sameTask = tasksSimilar(existing.task, task);
        // A repeated post at a later time is a separate shift, even with an identical task.
        const overlap = scheduleRangesOverlap(existing.starts, existing.ends, starts, ends);
        const sameSoloActor = actors.length === 1 && existing.actors.length === 1 && existing.actors[0] === actors[0];
        // The raw ledger feeds historical basis hashes. Resolve repeat shifts only
        // in the play projection, so an older save never has to re-interpret a turn.
        if ((sameTask && (!forPlay || overlap)) || (sameSoloActor && overlap)) {
          existing.status = 'ended';
          existing.endedAt = tick;
        }
      }
      state.schedules.push({
        scheduleId: `${rec.recordId}:sch:${i}`,
        recordId: rec.recordId,
        actors,
        task,
        place,
        starts,
        ends,
        after: entry.after ? String(entry.after).trim().slice(0, 160) || null : null,
        quote: String(entry.quote || '').trim().slice(0, 300),
        createdTick: tick,
        status: 'active',
      });
    } else {
      const duty = matchDuty(state.schedules, actors, task, place, tick, entry.scheduleId);
      if (duty) {
        duty.status = 'ended';
        duty.endedAt = tick;
      }
    }
  }
}

export interface ResolvedSchedules {
  active: ScheduledDuty[];
  upcoming: ScheduledDuty[];
  recentlyEnded: ScheduledDuty[];
}

export const DEFAULT_UPCOMING_SCHEDULE_WINDOW_MIN = 12 * 60;
export const DEFAULT_RECENT_ENDED_SCHEDULE_WINDOW_MIN = 18 * 60;

/** Clock-settle lightweight scheduled duties at `tick` (0 extra LLM calls, 100% deterministic). */
export function resolveSchedulesAt(
  state: WorldState,
  tick: number,
  opts?: { upcomingWindowMin?: number; recentEndedWindowMin?: number },
): ResolvedSchedules {
  const upcomingWindowMin = opts?.upcomingWindowMin ?? DEFAULT_UPCOMING_SCHEDULE_WINDOW_MIN;
  const recentEndedWindowMin = opts?.recentEndedWindowMin ?? DEFAULT_RECENT_ENDED_SCHEDULE_WINDOW_MIN;
  const active: ScheduledDuty[] = [];
  const upcoming: ScheduledDuty[] = [];
  const recentlyEnded: ScheduledDuty[] = [];
  for (const s of state.schedules || []) {
    if (s.status === 'ended') continue;
    if (s.createdTick > tick) continue;
    if (s.starts <= tick && (s.ends === null || tick < s.ends)) {
      active.push(s);
    } else if (s.starts > tick && s.starts <= tick + upcomingWindowMin) {
      upcoming.push(s);
    } else if (s.ends !== null && tick >= s.ends && tick - s.ends <= recentEndedWindowMin) {
      recentlyEnded.push(s);
    }
  }
  return { active, upcoming, recentlyEnded };
}

export function currentFacts(state: WorldState, cp?: Checkpoint): Map<string, FactAt> {
  const out = new Map<string, FactAt>();
  for (const k of state.facts.keys()) {
    const { entity_id, predicate } = splitKey(k);
    const f = factAt(state, entity_id, predicate, cp);
    if (f.known) out.set(k, f);
  }
  return out;
}

/** All transitions (history) of a fact, independent of the current value. */
export function factHistory(state: WorldState, entity: Id, predicate: Id): Transition[] {
  return [...(state.facts.get(factKey(entity, predicate)) || [])];
}

// ---- Three-valued condition evaluation ---------------------------------------------------------

export function evalCondition(c: Condition, state: WorldState, pack: LoadedPack, cp: Checkpoint): Tri {
  if ('all' in c) {
    let unknown = false;
    for (const x of c.all) {
      const v = evalCondition(x, state, pack, cp);
      if (v === false) return false;
      if (v === UNKNOWN) unknown = true;
    }
    return unknown ? UNKNOWN : true;
  }
  if ('any' in c) {
    let unknown = false;
    for (const x of c.any) {
      const v = evalCondition(x, state, pack, cp);
      if (v === true) return true;
      if (v === UNKNOWN) unknown = true;
    }
    return unknown ? UNKNOWN : false;
  }
  if ('not' in c) {
    const v = evalCondition(c.not, state, pack, cp);
    return v === UNKNOWN ? UNKNOWN : !v;
  }
  if ('fact' in c) {
    const f = factAt(state, c.fact.entity_id, c.fact.predicate, cp);
    if (!f.known) return UNKNOWN;
    return valuesEqual(f.value!, c.fact.value);
  }
  // occurred
  const d = state.dispositions.get(c.occurred);
  if (d) {
    if (d.tick > cp.tick) return false;
    // happened differently: it did happen, but whether what depends on it still follows is a judgement on
    // the actual state (adjudicated with the model), not a deterministic yes/no from the original route
    return d.disposition === 'occurred' ? true : d.disposition === 'diverged' ? UNKNOWN : false;
  }
  const ev = pack.events.get(c.occurred);
  const idx = pack.timeIndex.find((t) => t.id === c.occurred);
  if (!ev || !idx) return false; // unknown-time canon is never accomplished history
  if (idx.lo > cp.tick) return false; // future
  return UNKNOWN; // window reached/passed but unresolved
}

export function triLabel(v: Tri): 'TRUE' | 'FALSE' | 'UNKNOWN' {
  return v === UNKNOWN ? 'UNKNOWN' : v ? 'TRUE' : 'FALSE';
}
