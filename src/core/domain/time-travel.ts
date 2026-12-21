// Pure domain model for M28 Temporal Navigation & Time-Travel Mechanics.
// Supports Fork & Ghost timeline resets, death-loop save anchors & trial stubs,
// historical/distant excursions, future-jump absence fog, and isolated traveler carry-over.
//
// Strict boundary invariants:
// - Zero external dependencies, zero host globals, zero Math.random(), 100% deterministic.
// - Never reads raw `.aspects` directly; reads aspects exclusively via aspectReader.
import type { Id } from './types';
import type { LoadedPack } from './pack';
import { normalizeName, pairKey } from './pack';
import type { WorldState } from './reducer';
import { factAt } from './reducer';
import { aspectReader } from './aspects';
import { mergeRelation, type RelationBody } from './world-query';
import { combatNodes, linksOf, statusesOf, styleOf } from '../combat/state';
import { parseWorldPrefix, worldKeyOfId } from './world-convergence-keys';
import { deepClone, hashObject, uniq } from './util';

// ---------------------------------------------------------------------------------------------
// Exported Pure Types

export interface TravelerAssetItem {
  name: string;
  qty?: number;
  kind?: 'item' | 'currency' | 'account';
  unit?: string;
  amount?: number;
  currency?: string;
  notes?: string;
}

export interface TravelerCarryEntity {
  entityId: Id;
  carriedFromTick: number;
  abilities?: string[];
  aspectsSummary?: string[];
  combatStyle?: string;
  lastingStatuses?: string[];
  personalFacts?: Array<{ predicate: Id; value: unknown }>;
  relationSees?: Array<{ otherId: Id; summary: string; warmth?: number }>;
  carriedItems?: TravelerAssetItem[];
}

export interface TravelerMemoryEntry {
  id: string;
  sourceKind: 'ghost' | 'trial' | 'excursion';
  sourceBranchId: string;
  attemptNo?: number;
  fromTick: number;
  toTick: number;
  summary: string;
  cause?: string;
  intelGained?: string;
  travelerEntityIds: Id[];
  createdAtSeq?: number;
}

export interface TravelerCarryBundle {
  travelerEntityIds: Id[];
  carriedFromTick: number;
  entities: TravelerCarryEntity[];
  memories: TravelerMemoryEntry[];
}

export interface GhostArchivedEvent {
  id: string;
  title: string;
  tick: number;
  summary: string;
  packEventId?: Id;
  participants?: Id[];
  worldKey?: string;
}

export interface GhostConduitArchive {
  id: string;
  kind: 'ghost' | 'excursion';
  worldKey: string;
  label: string;
  forkTick: number;
  endTick: number;
  returnTick?: number;
  targetTick?: number;
  travelerEntityIds: Id[];
  summary: string;
  events: GhostArchivedEvent[];
  carryBundle?: TravelerCarryBundle;
  active?: boolean;
}

export interface TrialStubArchive {
  id: string;
  worldKey: string;
  anchorId: string;
  attemptNo: number;
  anchorTick: number;
  endTick: number;
  cause: string;
  intelGained: string;
  travelerEntityIds: Id[];
  events: GhostArchivedEvent[];
}

export interface SafeSaveAnchor {
  id: string;
  worldKey: string;
  tick: number;
  label: string;
  anchorMessageId: string | null;
  travelerEntityIds: Id[];
  setAtSeq: number;
}

export interface FutureFogSegment {
  id: string;
  worldKey: string;
  fromTick: number;
  toTick: number;
  travelerEntityIds: Id[];
  summary?: string;
  revealedIds: string[];
  allRevealed?: boolean;
}

export interface TransitCorridorRecord {
  id: string;
  kind: 'rewind' | 'future_jump' | 'excursion';
  worldKey: string;
  fromTick: number;
  toTick: number;
  fromConduitId?: string;
  toConduitId?: string;
  travelerEntityIds: Id[];
  label: string;
}

export interface ActiveExcursionState {
  id: string;
  worldKey: string;
  departTick: number;
  targetTick: number;
  currentLocalTick: number;
  label: string;
  travelerEntityIds: Id[];
  carryBundle: TravelerCarryBundle;
}

export interface TemporalState {
  epoch: number;
  lastResetTick: number | null;
  lastResetSeq: number;
  saveAnchor: SafeSaveAnchor | null;
  activeExcursion: ActiveExcursionState | null;
  ghostConduits: GhostConduitArchive[];
  trialStubs: TrialStubArchive[];
  transitCorridors: TransitCorridorRecord[];
  fogSegments: FutureFogSegment[];
  travelerOverlays: Map<Id, TravelerCarryEntity>;
  privateMemories: TravelerMemoryEntry[];
}

// ---------------------------------------------------------------------------------------------
// Temporal Record Payloads (Discriminated Union over the 7 Temporal Operations)

export interface TimelineResetPayload {
  kind: 'timeline_reset';
  targetTick: number;
  targetSeq?: number;
  worldKey?: string;
  conduitId?: string;
  corridorId?: string;
  label?: string;
  summary?: string;
  travelerEntityIds: Id[];
  carryBundle?: TravelerCarryBundle;
  archivedEvents?: GhostArchivedEvent[];
  anchorMessageId?: string | null;
}

export interface LoopResetPayload {
  kind: 'loop_reset';
  targetTick?: number;
  anchorId?: string;
  anchorSeq?: number;
  worldKey?: string;
  stubId?: string;
  corridorId?: string;
  attemptNo?: number;
  cause: string;
  intelGained?: string;
  label?: string;
  travelerEntityIds?: Id[];
  carryBundle?: TravelerCarryBundle;
  archivedEvents?: GhostArchivedEvent[];
}

export interface SaveAnchorPayload {
  kind: 'save_anchor';
  id: string;
  worldKey?: string;
  tick: number;
  label: string;
  anchorMessageId?: string | null;
  travelerEntityIds: Id[];
}

export interface ExcursionEnterPayload {
  kind: 'excursion_enter';
  id: string;
  worldKey?: string;
  departTick?: number;
  targetTick: number;
  label: string;
  summary?: string;
  travelerEntityIds: Id[];
  carryBundle?: TravelerCarryBundle;
  corridorId?: string;
}

export interface ExcursionExitPayload {
  kind: 'excursion_exit';
  excursionId?: string;
  worldKey?: string;
  returnTick?: number;
  endLocalTick?: number;
  label?: string;
  summary?: string;
  travelerEntityIds?: Id[];
  carryBundle?: TravelerCarryBundle;
  archivedEvents?: GhostArchivedEvent[];
  corridorId?: string;
}

export interface FutureJumpPayload {
  kind: 'future_jump';
  id?: string;
  worldKey?: string;
  fromTick?: number;
  toTick: number;
  label?: string;
  summary?: string;
  travelerEntityIds: Id[];
  corridorId?: string;
  carryBundle?: TravelerCarryBundle;
}

export interface FogRevealPayload {
  kind: 'fog_reveal';
  segmentId?: string;
  worldKey?: string;
  revealedIds?: string[];
  allRevealed?: boolean;
  summary?: string;
}

export type TemporalRecordPayload =
  | TimelineResetPayload
  | LoopResetPayload
  | SaveAnchorPayload
  | ExcursionEnterPayload
  | ExcursionExitPayload
  | FutureJumpPayload
  | FogRevealPayload;

export interface CaptureCarryOptions {
  /** Optional runtime-layer asset items per entity (merged with domain-held objects). */
  extraItemsByEntity?: ReadonlyMap<Id, readonly TravelerAssetItem[]> | Record<Id, readonly TravelerAssetItem[]>;
  /** Optional additional memories to carry alongside matching existing privateMemories. */
  existingMemories?: readonly TravelerMemoryEntry[];
  /** Optional single memory entry created for this transit. */
  newMemory?: TravelerMemoryEntry | null;
  /** Optional explicit allowlist of personal fact predicates to capture. */
  includePersonalFacts?: readonly Id[];
  /** Optional worldKey metadata. */
  worldKey?: string;
}

// ---------------------------------------------------------------------------------------------
// Internal Constants & Readers

const READ_TRAVELER_ASPECTS = aspectReader([
  'nature',
  'mind',
  'combat_style',
  'abilities',
  'setting',
  'fighting',
] as const);

/** Spatial / biological / relational predicates that belong to the target timeline rather than personal carry-over. */
const NON_CARRY_FACT_PREDICATES = new Set<Id>([
  'alive',
  'exists',
  'location',
  'located_at',
  'at',
  'holder',
  'members',
  'leader',
]);

const cmpStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// ---------------------------------------------------------------------------------------------
// Pure Clone & Merge Helpers

export function cloneTravelerAssetItem(item: TravelerAssetItem): TravelerAssetItem {
  return {
    name: item.name,
    ...(item.qty !== undefined ? { qty: item.qty } : {}),
    ...(item.kind !== undefined ? { kind: item.kind } : {}),
    ...(item.unit !== undefined ? { unit: item.unit } : {}),
    ...(item.amount !== undefined ? { amount: item.amount } : {}),
    ...(item.currency !== undefined ? { currency: item.currency } : {}),
    ...(item.notes !== undefined ? { notes: item.notes } : {}),
  };
}

export function cloneTravelerCarryEntity(e: TravelerCarryEntity): TravelerCarryEntity {
  return {
    entityId: e.entityId,
    carriedFromTick: e.carriedFromTick,
    ...(e.abilities ? { abilities: [...e.abilities] } : {}),
    ...(e.aspectsSummary ? { aspectsSummary: [...e.aspectsSummary] } : {}),
    ...(e.combatStyle !== undefined ? { combatStyle: e.combatStyle } : {}),
    ...(e.lastingStatuses ? { lastingStatuses: [...e.lastingStatuses] } : {}),
    ...(e.personalFacts
      ? { personalFacts: e.personalFacts.map((f) => ({ predicate: f.predicate, value: deepClone(f.value) })) }
      : {}),
    ...(e.relationSees
      ? {
          relationSees: e.relationSees.map((r) => ({
            otherId: r.otherId,
            summary: r.summary,
            ...(r.warmth !== undefined ? { warmth: r.warmth } : {}),
          })),
        }
      : {}),
    ...(e.carriedItems ? { carriedItems: e.carriedItems.map(cloneTravelerAssetItem) } : {}),
  };
}

export function cloneTravelerMemoryEntry(m: TravelerMemoryEntry): TravelerMemoryEntry {
  return {
    id: m.id,
    sourceKind: m.sourceKind,
    sourceBranchId: m.sourceBranchId,
    ...(m.attemptNo !== undefined ? { attemptNo: m.attemptNo } : {}),
    fromTick: m.fromTick,
    toTick: m.toTick,
    summary: m.summary,
    ...(m.cause !== undefined ? { cause: m.cause } : {}),
    ...(m.intelGained !== undefined ? { intelGained: m.intelGained } : {}),
    travelerEntityIds: [...m.travelerEntityIds],
    ...(m.createdAtSeq !== undefined ? { createdAtSeq: m.createdAtSeq } : {}),
  };
}

export function cloneTravelerCarryBundle(b: TravelerCarryBundle): TravelerCarryBundle {
  return {
    travelerEntityIds: [...b.travelerEntityIds],
    carriedFromTick: b.carriedFromTick,
    entities: b.entities.map(cloneTravelerCarryEntity),
    memories: b.memories.map(cloneTravelerMemoryEntry),
  };
}

export function cloneGhostArchivedEvent(ev: GhostArchivedEvent): GhostArchivedEvent {
  return {
    id: ev.id,
    title: ev.title,
    tick: ev.tick,
    summary: ev.summary,
    ...(ev.packEventId !== undefined ? { packEventId: ev.packEventId } : {}),
    ...(ev.participants ? { participants: [...ev.participants] } : {}),
    ...(ev.worldKey !== undefined ? { worldKey: ev.worldKey } : {}),
  };
}

function assetItemKey(it: TravelerAssetItem): string {
  return `${it.kind || 'item'}|${normalizeName(it.name)}|${it.currency || ''}`;
}

function dedupeAssetItems(items: readonly TravelerAssetItem[]): TravelerAssetItem[] {
  const byKey = new Map<string, TravelerAssetItem>();
  for (const raw of items) {
    const name = String(raw?.name || '').trim();
    if (!name) continue;
    byKey.set(assetItemKey(raw), cloneTravelerAssetItem({ ...raw, name }));
  }
  return [...byKey.values()];
}

function dedupeStringList(list: readonly string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const s of list) {
    const t = String(s || '').trim();
    if (!t) continue;
    const k = normalizeName(t) || t;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(t);
  }
  return out;
}

/** Merge an incoming TravelerCarryEntity onto an existing overlay for chained temporal transits. */
export function mergeTravelerCarryEntity(
  prev: TravelerCarryEntity | undefined,
  next: TravelerCarryEntity,
): TravelerCarryEntity {
  if (!prev) return cloneTravelerCarryEntity(next);
  const abilities = dedupeStringList([...(prev.abilities || []), ...(next.abilities || [])]);
  const aspectsSummary = dedupeStringList([...(prev.aspectsSummary || []), ...(next.aspectsSummary || [])]);
  const lastingStatuses = dedupeStringList([...(prev.lastingStatuses || []), ...(next.lastingStatuses || [])]);

  const factMap = new Map<Id, { predicate: Id; value: unknown }>();
  for (const f of prev.personalFacts || []) factMap.set(f.predicate, { predicate: f.predicate, value: deepClone(f.value) });
  for (const f of next.personalFacts || []) factMap.set(f.predicate, { predicate: f.predicate, value: deepClone(f.value) });
  const personalFacts = [...factMap.values()];

  const relMap = new Map<Id, { otherId: Id; summary: string; warmth?: number }>();
  for (const r of prev.relationSees || []) relMap.set(r.otherId, { ...r });
  for (const r of next.relationSees || []) relMap.set(r.otherId, { ...r });
  const relationSees = [...relMap.values()];

  const carriedItems = dedupeAssetItems([...(prev.carriedItems || []), ...(next.carriedItems || [])]);
  const combatStyle = next.combatStyle !== undefined ? next.combatStyle : prev.combatStyle;

  return {
    entityId: next.entityId,
    carriedFromTick: next.carriedFromTick,
    ...(abilities.length ? { abilities } : {}),
    ...(aspectsSummary.length ? { aspectsSummary } : {}),
    ...(combatStyle !== undefined ? { combatStyle } : {}),
    ...(lastingStatuses.length ? { lastingStatuses } : {}),
    ...(personalFacts.length ? { personalFacts } : {}),
    ...(relationSees.length ? { relationSees } : {}),
    ...(carriedItems.length ? { carriedItems } : {}),
  };
}

// ---------------------------------------------------------------------------------------------
// Exported Pure Temporal Helpers

export function emptyTemporalState(): TemporalState {
  return {
    epoch: 0,
    lastResetTick: null,
    lastResetSeq: 0,
    saveAnchor: null,
    activeExcursion: null,
    ghostConduits: [],
    trialStubs: [],
    transitCorridors: [],
    fogSegments: [],
    travelerOverlays: new Map<Id, TravelerCarryEntity>(),
    privateMemories: [],
  };
}

export function cloneTemporalState(t?: TemporalState): TemporalState | undefined {
  if (!t) return undefined;
  const overlays = new Map<Id, TravelerCarryEntity>();
  for (const [id, ent] of t.travelerOverlays) {
    overlays.set(id, cloneTravelerCarryEntity(ent));
  }
  return {
    epoch: t.epoch,
    lastResetTick: t.lastResetTick,
    lastResetSeq: t.lastResetSeq,
    saveAnchor: t.saveAnchor
      ? { ...t.saveAnchor, travelerEntityIds: [...t.saveAnchor.travelerEntityIds] }
      : null,
    activeExcursion: t.activeExcursion
      ? {
          ...t.activeExcursion,
          travelerEntityIds: [...t.activeExcursion.travelerEntityIds],
          carryBundle: cloneTravelerCarryBundle(t.activeExcursion.carryBundle),
        }
      : null,
    ghostConduits: t.ghostConduits.map((g) => ({
      ...g,
      travelerEntityIds: [...g.travelerEntityIds],
      events: g.events.map(cloneGhostArchivedEvent),
      ...(g.carryBundle ? { carryBundle: cloneTravelerCarryBundle(g.carryBundle) } : {}),
    })),
    trialStubs: t.trialStubs.map((s) => ({
      ...s,
      travelerEntityIds: [...s.travelerEntityIds],
      events: s.events.map(cloneGhostArchivedEvent),
    })),
    transitCorridors: t.transitCorridors.map((c) => ({
      ...c,
      travelerEntityIds: [...c.travelerEntityIds],
    })),
    fogSegments: t.fogSegments.map((f) => ({
      ...f,
      travelerEntityIds: [...f.travelerEntityIds],
      revealedIds: [...f.revealedIds],
    })),
    travelerOverlays: overlays,
    privateMemories: t.privateMemories.map(cloneTravelerMemoryEntry),
  };
}

function isTemporalStateEmpty(t?: TemporalState | null): boolean {
  if (!t) return true;
  return (
    t.epoch === 0
    && t.lastResetTick === null
    && t.lastResetSeq === 0
    && t.saveAnchor === null
    && t.activeExcursion === null
    && t.ghostConduits.length === 0
    && t.trialStubs.length === 0
    && t.transitCorridors.length === 0
    && t.fogSegments.length === 0
    && t.travelerOverlays.size === 0
    && t.privateMemories.length === 0
  );
}

function entityDisplayName(pack: LoadedPack, state: WorldState, id: Id): string {
  return pack.entities.get(id)?.name || state.runtimeEntities.get(id)?.name || id;
}

function captureEntityRelationSees(
  pack: LoadedPack,
  state: WorldState,
  entityId: Id,
  fromTick: number,
): Array<{ otherId: Id; summary: string; warmth?: number }> {
  const others = new Set<Id>();
  for (const k of pack.relationsOf.get(entityId) || []) {
    const [a, b] = k.split('|');
    const other = a === entityId ? b : a;
    if (other) others.add(other);
  }
  for (const c of state.relations) {
    if (c.tick > fromTick) continue;
    if (!c.people.includes(entityId)) continue;
    const other = c.people[0] === entityId ? c.people[1] : c.people[0];
    if (other) others.add(other);
  }

  const out: Array<{ otherId: Id; summary: string; warmth?: number }> = [];
  for (const otherId of [...others].sort(cmpStr)) {
    const k = pairKey(entityId, otherId);
    const pr = pack.relations.get(k);
    const stageBody = (i: number): RelationBody | null =>
      pr && i >= 0
        ? {
            bond: pr.stages[i].bond,
            views: pr.stages[i].views,
            ...(pr.stages[i].together ? { together: pr.stages[i].together } : {}),
          }
        : null;

    const changes = state.relations
      .filter(
        (c) =>
          pairKey(c.people[0], c.people[1]) === k
          && c.tick <= fromTick
          && (!c.event || state.dispositions.get(c.event)?.recordId === c.eventRecord),
      )
      .sort((a, b) => a.seq - b.seq);

    const beforeSeq = changes.length ? changes[0].seq : Infinity;
    let stageIdx = -1;
    if (pr) {
      for (let i = 0; i < pr.stages.length; i++) {
        const stg = pr.stages[i];
        if (stg.from_event === null) {
          if (i === 0) stageIdx = 0;
          continue;
        }
        const d = state.dispositions.get(stg.from_event);
        if (!d || d.tick > fromTick || d.seq >= beforeSeq) continue;
        if (d.disposition !== 'occurred') break;
        stageIdx = i;
      }
    }

    let body = stageBody(stageIdx);
    for (const c of changes) body = mergeRelation(body, c);
    if (!body) continue;

    const ownView = body.views.find((v) => v.who === entityId);
    const parts = [body.bond?.trim(), ownView?.sees?.trim()].filter(Boolean) as string[];
    if (!parts.length) continue;
    out.push({ otherId, summary: parts.join(': ') });
  }
  return out;
}

function extraItemsForEntity(
  extra: CaptureCarryOptions['extraItemsByEntity'],
  entityId: Id,
): readonly TravelerAssetItem[] {
  if (!extra) return [];
  if (extra instanceof Map) return extra.get(entityId) || [];
  return (extra as Record<Id, readonly TravelerAssetItem[]>)[entityId] || [];
}

/**
 * Deterministically capture a TravelerCarryBundle for `travelerEntityIds` from `(pack, state)` at `fromTick`.
 * Reads aspects strictly through `aspectReader` (never touches raw `.aspects`).
 */
export function captureTravelerCarryBundle(
  pack: LoadedPack,
  state: WorldState,
  travelerEntityIds: readonly Id[],
  fromTick: number,
  opts?: CaptureCarryOptions,
): TravelerCarryBundle {
  const uniqueIds = uniq((travelerEntityIds || []).filter(Boolean));
  const idSet = new Set<Id>(uniqueIds);
  const nodes = combatNodes(pack, state);
  const factAllow = opts?.includePersonalFacts ? new Set<Id>(opts.includePersonalFacts) : null;

  // Pre-collect objects held via `holder` fact at `fromTick`
  const heldByEntity = new Map<Id, TravelerAssetItem[]>();
  for (const k of state.facts.keys()) {
    const sep = k.indexOf('|');
    if (sep < 0) continue;
    const objId = k.slice(0, sep);
    const pred = k.slice(sep + 1);
    if (pred !== 'holder') continue;
    const f = factAt(state, objId, 'holder', { tick: fromTick });
    if (!f.known || f.value === undefined) continue;
    const holders = Array.isArray(f.value) ? f.value : [f.value];
    for (const h of holders) {
      if (typeof h !== 'string' || !idSet.has(h)) continue;
      const list = heldByEntity.get(h) || [];
      list.push({
        name: entityDisplayName(pack, state, objId),
        qty: 1,
        kind: 'item',
        notes: objId,
      });
      heldByEntity.set(h, list);
    }
  }

  const entities: TravelerCarryEntity[] = [];
  for (const entityId of uniqueIds) {
    const asp = READ_TRAVELER_ASPECTS({ pack, state }, entityId);

    // 1. Abilities (active pack/runtime aspects + non-pack runtime combat ability links)
    const abilityList: string[] = [];
    for (const ab of asp.abilities) {
      abilityList.push(ab.gist ? `${ab.name} — ${ab.gist}` : ab.name);
    }
    for (const l of linksOf(pack, state, entityId, fromTick)) {
      if (l.source === 'pack' || l.source === 'fill') continue;
      const node = nodes.get(l.node);
      if (!node || node.kind !== 'ability') continue;
      abilityList.push(node.gist ? `${node.name} — ${node.gist}` : node.name);
    }
    const abilities = dedupeStringList(abilityList);

    // 2. Concise aspects summary (nature, mind, setting links, fighting)
    const aspectsSummaryRaw: string[] = [];
    if (asp.nature?.version) {
      const nv = asp.nature.version;
      const parts = [nv.habits, nv.uses, nv.limits].map((x) => x?.trim()).filter(Boolean);
      if (parts.length) aspectsSummaryRaw.push(`nature: ${parts.join('; ')}`);
    }
    if (asp.mind?.approach?.trim()) {
      aspectsSummaryRaw.push(`mind: ${asp.mind.approach.trim()}`);
    }
    for (const sl of asp.setting) {
      const nodeName = nodes.get(sl.node)?.name || sl.node;
      aspectsSummaryRaw.push(`${sl.label}: ${nodeName}`);
    }
    if (asp.fighting?.gist?.trim()) {
      aspectsSummaryRaw.push(`fighting: ${asp.fighting.gist.trim()}`);
    }
    const aspectsSummary = dedupeStringList(aspectsSummaryRaw);

    // 3. Combat style
    const stInfo = styleOf(pack, state, entityId);
    let combatStyle: string | undefined;
    if (stInfo?.style) {
      const s = stInfo.style;
      const parts = [
        s.start ? `start: ${s.start}` : '',
        s.force ? `force: ${s.force}` : '',
        s.response ? `response: ${s.response}` : '',
        s.limit ? `limit: ${s.limit}` : '',
        s.stop ? `stop: ${s.stop}` : '',
      ].filter(Boolean);
      if (parts.length) combatStyle = parts.join(' | ');
    }

    // 4. Lasting statuses at fromTick
    const lastingStatuses = dedupeStringList(
      statusesOf(state, entityId, fromTick)
        .filter((s) => !s.until || s.until === 'lasting')
        .map((s) => (s.count != null ? `${s.text} ×${s.count}` : s.text)),
    );

    // 5. Personal facts (excluding biological/spatial world-bound predicates unless explicitly allowlisted)
    const personalFacts: Array<{ predicate: Id; value: unknown }> = [];
    const prefix = `${entityId}|`;
    const predList: Id[] = [];
    for (const k of state.facts.keys()) {
      if (!k.startsWith(prefix)) continue;
      predList.push(k.slice(prefix.length));
    }
    predList.sort(cmpStr);
    for (const pred of predList) {
      if (factAllow ? !factAllow.has(pred) : NON_CARRY_FACT_PREDICATES.has(pred)) continue;
      const f = factAt(state, entityId, pred, { tick: fromTick });
      if (!f.known || f.value === undefined) continue;
      personalFacts.push({ predicate: pred, value: deepClone(f.value) });
    }

    // 6. Unilateral relation views (how this traveler sees others)
    const relationSees = captureEntityRelationSees(pack, state, entityId, fromTick);

    // 7. Carried items (held objects + caller-supplied runtime items)
    const carriedItems = dedupeAssetItems([
      ...(heldByEntity.get(entityId) || []),
      ...extraItemsForEntity(opts?.extraItemsByEntity, entityId),
    ]);

    const fresh: TravelerCarryEntity = {
      entityId,
      carriedFromTick: fromTick,
      ...(abilities.length ? { abilities } : {}),
      ...(aspectsSummary.length ? { aspectsSummary } : {}),
      ...(combatStyle !== undefined ? { combatStyle } : {}),
      ...(lastingStatuses.length ? { lastingStatuses } : {}),
      ...(personalFacts.length ? { personalFacts } : {}),
      ...(relationSees.length ? { relationSees } : {}),
      ...(carriedItems.length ? { carriedItems } : {}),
    };

    // Preserve prior carried gains across chained rewinds while letting fresh capture win on conflict.
    const priorOverlay = state.temporal?.travelerOverlays.get(entityId);
    entities.push(mergeTravelerCarryEntity(priorOverlay, fresh));
  }

  // Merge existing matching private memories + opts memories
  const memoryById = new Map<string, TravelerMemoryEntry>();
  const addMemory = (m: TravelerMemoryEntry) => {
    if (!m?.id || memoryById.has(m.id)) return;
    memoryById.set(m.id, cloneTravelerMemoryEntry(m));
  };
  for (const m of state.temporal?.privateMemories || []) {
    if (m.travelerEntityIds.some((tid) => idSet.has(tid))) addMemory(m);
  }
  for (const m of opts?.existingMemories || []) addMemory(m);
  if (opts?.newMemory) addMemory(opts.newMemory);

  return {
    travelerEntityIds: uniqueIds,
    carriedFromTick: fromTick,
    entities,
    memories: [...memoryById.values()],
  };
}

function occurrenceWorldKey(occ: { packEventId?: Id; locations: Id[]; actors: Id[]; affected: Id[] }): string {
  if (occ.packEventId) return worldKeyOfId(occ.packEventId);
  for (const id of [...occ.locations, ...occ.actors, ...occ.affected]) {
    const parsed = parseWorldPrefix(id);
    if (parsed) return parsed.synthetic ? 'cross' : parsed.worldKey;
  }
  return 'main';
}

/**
 * Collect read-only GhostArchivedEvent entries from `state.occurrences` strictly in
 * `(fromExclusiveTick, toInclusiveTick]`, optionally scoped to `worldKey` (and optional `minSeq`).
 */
export function collectArchivedEvents(
  state: WorldState,
  fromExclusiveTick: number,
  toInclusiveTick: number,
  worldKey?: string,
  minSeq?: number,
): GhostArchivedEvent[] {
  if (!Number.isFinite(fromExclusiveTick) || !Number.isFinite(toInclusiveTick) || toInclusiveTick < fromExclusiveTick) {
    return [];
  }
  const wkFilter = typeof worldKey === 'string' && worldKey.trim() ? worldKey.trim() : undefined;
  const rows: Array<{ seq: number; ev: GhostArchivedEvent }> = [];
  for (const occ of state.occurrences.values()) {
    if (occ.time.lo <= fromExclusiveTick || occ.time.lo > toInclusiveTick) continue;
    if (minSeq !== undefined && occ.seq < minSeq) continue;
    const evWorld = occurrenceWorldKey(occ);
    if (wkFilter && evWorld !== wkFilter && evWorld !== 'cross') continue;
    const participants = uniq([...occ.actors, ...occ.affected].filter(Boolean));
    rows.push({
      seq: occ.seq,
      ev: {
        id: occ.occurrenceId,
        title: occ.title,
        tick: occ.time.lo,
        summary: occ.account,
        ...(occ.packEventId ? { packEventId: occ.packEventId } : {}),
        ...(participants.length ? { participants } : {}),
        worldKey: evWorld,
      },
    });
  }
  rows.sort((a, b) => a.ev.tick - b.ev.tick || a.seq - b.seq || cmpStr(a.ev.id, b.ev.id));
  return rows.map((r) => r.ev);
}

/**
 * True when `entityId` (or any linked identity in `linkedIds`) is an active time traveler
 * with carried overlays, an active excursion, private temporal memories, or a future-jump fog transit.
 */
export function isTravelerEntity(
  temporal: TemporalState | null | undefined,
  entityId: Id,
  linkedIds?: Iterable<Id>,
): boolean {
  if (!temporal || !entityId) return false;
  const candidates = new Set<Id>([entityId]);
  if (linkedIds) {
    for (const id of linkedIds) {
      if (id) candidates.add(id);
    }
  }
  for (const id of candidates) {
    if (temporal.travelerOverlays.has(id)) return true;
  }
  if (temporal.activeExcursion?.travelerEntityIds.some((tid) => candidates.has(tid))) {
    return true;
  }
  if (temporal.privateMemories.some((m) => m.travelerEntityIds.some((tid) => candidates.has(tid)))) {
    return true;
  }
  if (temporal.fogSegments.some((f) => f.travelerEntityIds.some((tid) => candidates.has(tid)))) {
    return true;
  }
  return false;
}

/**
 * Returns the covering unrevealed FutureFogSegment if `tick` falls strictly inside a future-jump
 * absence interval `(fromTick, toTick)` (optionally scoped by `worldKey`), else `null`.
 */
export function isTickInFutureFog(
  temporal: TemporalState | null | undefined,
  tick: number,
  worldKey?: string,
): FutureFogSegment | null {
  if (!temporal || !temporal.fogSegments.length || !Number.isFinite(tick)) return null;
  const wk = typeof worldKey === 'string' && worldKey.trim() ? worldKey.trim() : undefined;
  for (const seg of temporal.fogSegments) {
    if (seg.allRevealed) continue;
    if (wk && seg.worldKey !== wk) continue;
    if (tick > seg.fromTick && tick < seg.toTick) return seg;
  }
  return null;
}

/**
 * True when a record/occurrence at `(recordId, tick, worldKey)` is still veiled behind at least one
 * future-jump fog segment (neither `allRevealed` nor listed in `revealedIds`).
 */
export function isRecordFogVeiled(
  temporal: TemporalState | null | undefined,
  recordId: string,
  tick: number,
  worldKey?: string,
): boolean {
  if (!temporal || !temporal.fogSegments.length || !Number.isFinite(tick)) return false;
  const wk = typeof worldKey === 'string' && worldKey.trim() ? worldKey.trim() : undefined;
  let veiled = false;
  for (const seg of temporal.fogSegments) {
    if (wk && seg.worldKey !== wk) continue;
    if (!(tick > seg.fromTick && tick < seg.toTick)) continue;
    if (seg.allRevealed) continue;
    if (recordId && seg.revealedIds.includes(recordId)) continue;
    veiled = true;
    break;
  }
  return veiled;
}

/**
 * Deterministic compact signature of `TemporalState` for `stateHash` and UI cache keys.
 * Returns `""` when `temporal` is undefined or empty (guarantees zero hash drift on non-time-travel games).
 */
export function temporalStateSignature(temporal?: TemporalState): string {
  if (isTemporalStateEmpty(temporal)) return '';
  const t = temporal!;
  const sortedOverlays = [...t.travelerOverlays.entries()]
    .sort((a, b) => cmpStr(a[0], b[0]))
    .map(([id, ent]) => [
      id,
      {
        entityId: ent.entityId,
        carriedFromTick: ent.carriedFromTick,
        abilities: ent.abilities ? [...ent.abilities] : undefined,
        aspectsSummary: ent.aspectsSummary ? [...ent.aspectsSummary] : undefined,
        combatStyle: ent.combatStyle,
        lastingStatuses: ent.lastingStatuses ? [...ent.lastingStatuses] : undefined,
        personalFacts: ent.personalFacts
          ? [...ent.personalFacts].sort((a, b) => cmpStr(a.predicate, b.predicate))
          : undefined,
        relationSees: ent.relationSees
          ? [...ent.relationSees].sort((a, b) => cmpStr(a.otherId, b.otherId))
          : undefined,
        carriedItems: ent.carriedItems ? [...ent.carriedItems] : undefined,
      },
    ]);

  return hashObject({
    epoch: t.epoch,
    lastResetTick: t.lastResetTick,
    lastResetSeq: t.lastResetSeq,
    saveAnchor: t.saveAnchor
      ? {
          ...t.saveAnchor,
          travelerEntityIds: [...t.saveAnchor.travelerEntityIds].sort(cmpStr),
        }
      : null,
    activeExcursion: t.activeExcursion
      ? {
          ...t.activeExcursion,
          travelerEntityIds: [...t.activeExcursion.travelerEntityIds].sort(cmpStr),
        }
      : null,
    ghostConduits: t.ghostConduits.map((g) => ({
      ...g,
      travelerEntityIds: [...g.travelerEntityIds].sort(cmpStr),
    })),
    trialStubs: t.trialStubs.map((s) => ({
      ...s,
      travelerEntityIds: [...s.travelerEntityIds].sort(cmpStr),
    })),
    transitCorridors: t.transitCorridors.map((c) => ({
      ...c,
      travelerEntityIds: [...c.travelerEntityIds].sort(cmpStr),
    })),
    fogSegments: t.fogSegments.map((f) => ({
      ...f,
      travelerEntityIds: [...f.travelerEntityIds].sort(cmpStr),
      revealedIds: [...f.revealedIds].sort(cmpStr),
    })),
    travelerOverlays: sortedOverlays,
    privateMemories: t.privateMemories.map((m) => ({
      ...m,
      travelerEntityIds: [...m.travelerEntityIds].sort(cmpStr),
    })),
  });
}
