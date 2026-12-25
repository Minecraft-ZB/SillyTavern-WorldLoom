// Deterministic replay of the selected transcript over the pinned pack + binding seed.
// Unchanged, still-valid prefixes replay without model calls.
import type { LoadedPack } from '../domain/pack';
import { claimComparable, claimMatches, valuesEqual, coerceClaimValue } from '../domain/pack';
import type { LedgerRecord } from '../domain/types';
import type { WorldState } from '../domain/reducer';
import { applyRecord, cloneWorldState, emptyState, evalCondition, factAt, mergePreservedTemporalIntoBase, triLabel } from '../domain/reducer';
import { temporalStateSignature } from '../domain/time-travel';
import { hashObject, quickHash, quoteInText, sha256, stableStringify } from '../domain/util';
import type { Interpretation, ManualRecord, RecordDraft, SourceEntry } from './types';

export const baseKey = (e: { messageId: string; variantId: string; contentHash: string }) => `${e.messageId}:${e.variantId}:${e.contentHash}`;

export interface InterpretationStore {
  [baseKey: string]: Interpretation[] | Interpretation;
}

export function interpretationsFor(store: Record<string, unknown>, key: string): Interpretation[] {
  const v = store[key] as Interpretation[] | Interpretation | undefined;
  if (!v) return [];
  return Array.isArray(v) ? v : [v];
}

export type MessageStatus = 'applied' | 'skipped' | 'missing' | 'needs_reeval' | 'conflict';

export interface ReplayIssue {
  index: number;
  entry: SourceEntry;
  status: Exclude<MessageStatus, 'applied' | 'skipped'>;
  reasons: string[];
  candidates: Interpretation[];
}

export interface ReplayResult {
  state: WorldState;
  ledger: LedgerRecord[];
  prefixHashes: string[];
  stateHashes: string[];
  applied: { index: number; key: string; interp: Interpretation }[];
  issue: ReplayIssue | null;
  fingerprint: string;
  /** Index in manifest of the most recent effective timeline_reset / loop_reset barrier (omitted when none). */
  activeEpochStartIndex?: number;
  /** Message IDs inside abandoned epochs (anchorMessageId .. resetMessageId] excluded by temporal reset barriers. */
  excludedMessageIds?: Set<string>;
}

/** Compact hash of the projected state (current facts, dispositions, occurrences, clock). */
export function stateHash(s: WorldState): string {
  const facts: [string, unknown][] = [];
  for (const [k, list] of s.facts) {
    const last = list[list.length - 1];
    facts.push([k, last ? (last.op === 'set' ? last.value : null) : null]);
  }
  facts.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const ttSig = temporalStateSignature(s.temporal);
  return hashObject({
    facts,
    d: [...s.dispositions].map(([k, v]) => [k, v.disposition]).sort(),
    o: [...s.occurrences.keys()].length,
    c: s.clock,
    x: [...s.declines.keys()].sort(),
    // narrative integration: decisions and contacts change what later replies may do
    ...(s.engagements.length ? { e: s.engagements.map((g) => `${g.scopeKind}:${g.scopeRef}:${g.stance}${g.strong ? ':strong' : ''}${g.bindingReason ? `:${g.bindingReason}` : ''}`) } : {}),
    ...(s.contacts.length ? { k: s.contacts.length } : {}),
    // time frames: the frame the scene is in changes what the next replies are told
    ...(s.sceneFrame ? { f: s.sceneFrame.frameId } : {}),
    // identity links: only hashed when runtime link changes exist (zero churn on existing saves)
    ...(s.identityLinks.length ? {
      il: s.identityLinks.map((l) => [
        l.a < l.b ? l.a : l.b,
        l.a < l.b ? l.b : l.a,
        l.mode ?? '',
        l.secrecy ?? '',
        [...(l.addKnowers || [])].sort(),
        [...(l.removeKnowers || [])].sort(),
        l.note ?? '',
        l.removed ? 1 : 0,
        l.source,
      ]),
    } : {}),
    // causal erosion: only hashed when overrides or semantic erosions exist (zero drift on existing saves)
    ...(s.causalErosions?.size ? {
      ce: [...s.causalErosions.values()]
        .sort((a, b) => (a.eventId < b.eventId ? -1 : a.eventId > b.eventId ? 1 : 0))
        .map((e) => [
          e.eventId,
          e.override ?? '',
          e.overrideReason ?? '',
          e.semantic ? [e.semantic.status, [...e.semantic.citedOccurrenceIds].sort(), e.semantic.reason, e.semantic.source] : null,
        ]),
    } : {}),
    // org growth: only hashed when org growth entries exist (zero drift on existing saves)
    ...(s.orgGrowth?.size ? {
      og: [...s.orgGrowth.entries()]
        .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
        .map(([orgId, entries]) => [
          orgId,
          entries.map((e) => [
            e.mode,
            e.tier ?? '',
            e.weightDelta ?? null,
            e.note ?? '',
            e.tick,
            e.seq,
            e.recordId,
            e.source,
            ...(e.territoryIds?.length ? [[...e.territoryIds].sort()] : []),
          ]),
        ]),
    } : {}),
    // M28 temporal state: only hashed when non-empty (zero stateHash drift on non-time-travel / legacy saves)
    ...(ttSig ? { tt: ttSig } : {}),
    // M28.13i schedules: only hashed when non-empty (zero stateHash drift on saves without schedules)
    ...(s.schedules.length ? {
      sch: s.schedules.map((sc) => [
        sc.scheduleId,
        sc.status,
        sc.endedAt ?? null,
        sc.starts,
        sc.ends ?? null,
        sc.actors,
        sc.task,
        sc.place ?? '',
        sc.after ?? '',
      ]),
    } : {}),
  });
}

export function entryIdentity(e: SourceEntry): string {
  return `${e.role}|${e.messageId}|${e.variantId}|${e.contentHash}`;
}

export function fingerprintPrefix(entries: SourceEntry[]): string[] {
  const out: string[] = [];
  let h = 'root';
  for (const e of entries) {
    h = sha256(h + '\n' + entryIdentity(e));
    out.push(h);
  }
  return out;
}

export interface ReplayInput {
  pack: LoadedPack;
  branchId: string;
  bootstrap: RecordDraft[];
  entries: SourceEntry[];
  store: Record<string, unknown>;
  /** Records the player added by hand, applied after their anchor message (or at the end). */
  manual?: ManualRecord[];
  /** Stable messageIds of pre-takeover baseline messages skipped during replay. */
  skipMessageIds?: ReadonlySet<string> | readonly string[];
  /** M30.1a L1 true read-only preview mode: never mutates stored Interpretation objects (e.g. basisScope). */
  readOnly?: boolean;
}

export function interpretationEntities(i: Interpretation): Set<string> {
  const s = new Set<string>([...i.sceneEntities, ...(i.named || [])]);
  for (const c of i.stateClaims) s.add(c.entity_id);
  for (const r of i.records) {
    for (const d of r.factsSetOrUnset) s.add(d.entity_id);
    for (const o of r.occurrences || []) [...o.actors, ...o.affected, ...o.locations].forEach((x) => s.add(x));
    for (const l of r.identityLinks || []) {
      s.add(l.a);
      s.add(l.b);
      for (const k of l.addKnowers || []) s.add(k);
      for (const k of l.removeKnowers || []) s.add(k);
    }
    for (const og of r.orgGrowth || []) {
      s.add(og.orgId);
      for (const t of og.territoryIds || []) s.add(t);
    }
    for (const sc of r.schedules || []) {
      for (const a of sc.actors || []) s.add(a);
    }
  }
  return s;
}

/** What the messages so far have told about an interpretation's entities (see Interpretation.basisScope). */
export function scopeOf(state: WorldState, i: Interpretation): Record<string, string> {
  const out: Record<string, string> = {};
  for (const e of [...interpretationEntities(i)].sort()) out[e] = state.told.get(e) || '';
  return out;
}

/** Is the history of the interpretation's entities, as the earlier messages tell it, the one it was examined with?
 *  Decided from the chat and the stored interpretations alone (not from what changed since the last rebuild). A
 *  player message is read by itself: this applies to replies. */
export function scopeHolds(state: WorldState, i: Interpretation): boolean {
  if (i.role !== 'gm' || !i.basisScope) return true;
  for (const e in i.basisScope) if ((state.told.get(e) || '') !== i.basisScope[e]) return false;
  return true;
}

/** The same basis: validated against the same prefix state and the same history of its entities. */
export function sameBasis(a: Interpretation, b: Interpretation): boolean {
  return a.basisStateHash === b.basisStateHash && stableStringify(a.basisScope || null) === stableStringify(b.basisScope || null);
}

function buildPriorById(entries: SourceEntry[], uptoIndex: number): Map<string, SourceEntry> {
  const byId = new Map<string, SourceEntry>();
  const limit = uptoIndex < 0 ? Math.max(0, entries.length + uptoIndex) : Math.min(entries.length, uptoIndex);
  for (let k = 0; k < limit; k++) {
    const e = entries[k];
    byId.set(e.messageId, e);
  }
  return byId;
}

/** Source-dependency check (provenance + agency authorization); never skipped, even on the fast path. */
export function validateDependencies(
  interp: Interpretation,
  entries: SourceEntry[],
  uptoIndex: number,
  priorById?: ReadonlyMap<string, SourceEntry>,
): string[] {
  const reasons: string[] = [];
  const hasAuthAction = interp.playerActions.some((a) => Boolean(a.authorizedBy));
  if (!interp.dependsOn.length && !hasAuthAction) return reasons;
  const byId = priorById ?? buildPriorById(entries, uptoIndex);
  for (const d of interp.dependsOn) {
    const e = byId.get(d.messageId);
    if (!e) reasons.push(`depends on message ${d.messageId}, which is no longer in the selected transcript`);
    else if (e.contentHash !== d.contentHash) reasons.push(`depends on message ${d.messageId}, whose content changed`);
  }
  for (const a of interp.playerActions) {
    if (!a.authorizedBy) continue;
    const e = byId.get(a.authorizedBy.messageId);
    if (!e || !quoteInText(a.authorizedBy.quote, e.text)) reasons.push(`player action "${a.quote}" is no longer authorized by the user's text`);
  }
  return reasons;
}

function isTemporalResetDraft(r: Pick<RecordDraft, 'kind' | 'temporal'>): boolean {
  return r.kind === 'timeline_reset'
    || r.kind === 'loop_reset'
    || r.temporal?.kind === 'timeline_reset'
    || r.temporal?.kind === 'loop_reset';
}

function isBackwardClockAllowedDraft(r: Pick<RecordDraft, 'kind' | 'temporal'>): boolean {
  return isTemporalResetDraft(r)
    || r.kind === 'excursion_enter'
    || r.temporal?.kind === 'excursion_enter';
}

function hasTrailingManualTemporalTransit(state: WorldState): boolean {
  for (let k = state.records.length - 1; k >= 0; k--) {
    const r = state.records[k];
    if (r.commitId !== 'manual') break;
    if (isBackwardClockAllowedDraft(r)) return true;
  }
  return false;
}

function resolveResetAnchorMessageId(rec: LedgerRecord, currentState: WorldState): string | null | undefined {
  const tp = rec.temporal;
  if (!tp) return undefined;
  if (tp.kind === 'timeline_reset') {
    return tp.anchorMessageId;
  }
  if (tp.kind === 'loop_reset') {
    const explicit = (tp as { anchorMessageId?: string | null }).anchorMessageId;
    if (explicit !== undefined) return explicit;
    const anchor = currentState.temporal?.saveAnchor;
    if (anchor && (!tp.anchorId || anchor.id === tp.anchorId)) {
      return anchor.anchorMessageId;
    }
  }
  return undefined;
}

/** Deterministic validity check of a stored interpretation against the replayed prefix. */
export function validateAgainstPrefix(
  interp: Interpretation,
  state: WorldState,
  pack: LoadedPack,
  entries: SourceEntry[],
  uptoIndex: number,
  priorById?: ReadonlyMap<string, SourceEntry>,
  allowBackwardClock?: boolean,
): string[] {
  const reasons = validateDependencies(interp, entries, uptoIndex, priorById);
  const now = state.clock.lo;
  for (const c of interp.stateClaims) {
    const f = factAt(state, c.entity_id, c.predicate, { tick: Number.MAX_SAFE_INTEGER });
    const cv = coerceClaimValue(pack, c.predicate, c.value);
    if (f.known && !claimMatches(f.value!, cv) && claimComparable(pack, c.predicate, cv)) reasons.push(`presupposes ${c.entity_id}.${c.predicate}=${JSON.stringify(c.value)} but actual state is ${JSON.stringify(f.value)} ("${c.quote}")`);
  }
  for (const r of interp.records) {
    if (r.packEventId && r.disposition && state.dispositions.has(r.packEventId)) reasons.push(`canonical event ${r.packEventId} already has a disposition in the new prefix`);
  }
  for (const b of interp.offscreenBasis) {
    if (b.mode !== 'deterministic') continue;
    const ev = pack.events.get(b.eventId);
    if (!ev) { reasons.push(`unknown event ${b.eventId}`); continue; }
    const rec = interp.records.find((r) => r.packEventId === b.eventId);
    const tick = rec ? rec.storyTime.lo : now;
    const v = triLabel(evalCondition(ev.canonical_preconditions, state, pack, { tick }));
    if (v !== b.precondition) reasons.push(`offscreen adjudication of ${b.eventId} assumed preconditions ${b.precondition} but they are now ${v}`);
  }
  const bypassBackwardClock = Boolean(
    allowBackwardClock
    || state.temporal?.activeExcursion
    || interp.records.some(isBackwardClockAllowedDraft)
    || hasTrailingManualTemporalTransit(state),
  );
  if (interp.sceneEnd && !interp.flashback && !bypassBackwardClock && interp.sceneEnd.hi < now) {
    reasons.push('scene ends before the current committed story time');
  }
  return reasons;
}

export function draftToRecord(d: RecordDraft, seq: number, branchId: string, commitId: string): LedgerRecord {
  return { ...d, sequence: seq, branchId, commitId };
}

export function replay(input: ReplayInput): ReplayResult {
  const { pack, branchId, bootstrap, entries, store } = input;
  const skippedIds: ReadonlySet<string> | null = input.skipMessageIds
    ? (input.skipMessageIds instanceof Set ? input.skipMessageIds : new Set(input.skipMessageIds))
    : null;
  const manual = input.manual || [];

  // Only capture per-message prefix snapshots when a timeline_reset / loop_reset record exists (zero cloning overhead otherwise).
  // Furthermore, collect explicit anchorMessageIds so a 500+ floor save only clones WorldState at actual reset anchor floors.
  let hasTemporalReset = false;
  let hasUnanchoredReset = false;
  let sawExplicitSaveAnchor = false;
  const neededAnchorMsgIds = new Set<string>();
  const scanTemporalDraft = (r: Pick<RecordDraft, 'kind' | 'temporal'>) => {
    const tp = r.temporal;
    if (tp?.kind === 'save_anchor') {
      if (tp.anchorMessageId !== undefined) sawExplicitSaveAnchor = true;
      if (typeof tp.anchorMessageId === 'string' && tp.anchorMessageId.length > 0) {
        neededAnchorMsgIds.add(tp.anchorMessageId);
      }
    }
    if (isTemporalResetDraft(r)) {
      hasTemporalReset = true;
      const explicitAnchor = (tp as { anchorMessageId?: string | null } | undefined)?.anchorMessageId;
      if (typeof explicitAnchor === 'string' && explicitAnchor.length > 0) {
        neededAnchorMsgIds.add(explicitAnchor);
      } else if (explicitAnchor === undefined) {
        hasUnanchoredReset = true;
      }
    }
  };
  for (const b of bootstrap) scanTemporalDraft(b);
  for (const m of manual) scanTemporalDraft(m.record);
  for (const e of entries) {
    if (e.role === 'system' || (skippedIds && skippedIds.has(e.messageId))) continue;
    const cands = interpretationsFor(store, baseKey(e));
    for (const c of cands) {
      for (const r of c.records) scanTemporalDraft(r);
    }
  }
  const cloneAllPrefixes = hasTemporalReset && hasUnanchoredReset && !sawExplicitSaveAnchor;

  let state = emptyState(pack);
  let seq = 0;
  const ledger: LedgerRecord[] = [];
  const prefixStateByMsgId: Map<string, WorldState> | null = hasTemporalReset ? new Map() : null;
  const prefixMsgIndexById: Map<string, number> | null = hasTemporalReset ? new Map() : null;
  const msgEndMeta: Array<{ tick: number; seq: number } | undefined> | null = hasTemporalReset ? [] : null;
  let bootstrapSnapshot: WorldState | null = null;
  let hasEpochBarrier = false;
  let activeEpochStartIndex = 0;
  let excludedMessageIds: Set<string> | null = null;

  const markExcludedRange = (fromExclusiveIdx: number, toInclusiveIdx: number) => {
    if (toInclusiveIdx < 0) return;
    const start = Math.max(0, fromExclusiveIdx + 1);
    const end = Math.min(entries.length - 1, toInclusiveIdx);
    if (start > end) return;
    if (!excludedMessageIds) excludedMessageIds = new Set<string>();
    for (let k = start; k <= end; k++) {
      excludedMessageIds.add(entries[k].messageId);
    }
  };

  const commitRecord = (rec: LedgerRecord, currentMsgIdx: number, isManualAfterEntry = false) => {
    if (state.recordById.has(rec.recordId)) {
      ledger.push(rec);
      return;
    }
    const tp = rec.temporal;
    if (tp && (tp.kind === 'timeline_reset' || tp.kind === 'loop_reset')) {
      const preResetClock = state.clock.lo;
      const anchorMessageId = resolveResetAnchorMessageId(rec, state);
      const anchorSeq = tp.kind === 'timeline_reset'
        ? tp.targetSeq
        : (tp.anchorSeq ?? (state.temporal?.saveAnchor && (!tp.anchorId || state.temporal.saveAnchor.id === tp.anchorId)
            ? state.temporal.saveAnchor.setAtSeq
            : undefined));
      const targetTickHint = tp.kind === 'timeline_reset'
        ? tp.targetTick
        : (tp.targetTick ?? state.temporal?.saveAnchor?.tick ?? rec.storyTime.lo);

      let baseSnapshot: WorldState | undefined;
      let anchorMsgIdx: number | undefined;

      if (typeof anchorMessageId === 'string' && anchorMessageId.length > 0 && prefixStateByMsgId && prefixMsgIndexById) {
        const snap = prefixStateByMsgId.get(anchorMessageId);
        const idx = prefixMsgIndexById.get(anchorMessageId);
        if (snap && idx !== undefined) {
          baseSnapshot = snap;
          anchorMsgIdx = idx;
        } else if (currentMsgIdx >= 0 && entries[currentMsgIdx]?.messageId === anchorMessageId) {
          baseSnapshot = state;
          anchorMsgIdx = currentMsgIdx;
        }
      } else if (
        anchorMessageId === null
        && bootstrapSnapshot
        && (tp.kind === 'loop_reset' || targetTickHint <= bootstrapSnapshot.clock.lo)
      ) {
        baseSnapshot = bootstrapSnapshot;
        anchorMsgIdx = -1;
      }

      if (baseSnapshot && anchorMsgIdx !== undefined) {
        state = mergePreservedTemporalIntoBase(baseSnapshot, state.temporal, rec, state);
        markExcludedRange(anchorMsgIdx, currentMsgIdx);
      } else {
        applyRecord(state, rec);
        if (currentMsgIdx >= 0 && msgEndMeta) {
          const postResetTick = state.clock.lo;
          for (let k = 0; k <= currentMsgIdx && k < entries.length; k++) {
            const meta = msgEndMeta[k];
            if (meta && (meta.tick > postResetTick || (anchorSeq !== undefined && meta.seq > anchorSeq))) {
              if (!excludedMessageIds) excludedMessageIds = new Set<string>();
              excludedMessageIds.add(entries[k].messageId);
            }
          }
          if (isManualAfterEntry && postResetTick < preResetClock && currentMsgIdx < entries.length) {
            if (!excludedMessageIds) excludedMessageIds = new Set<string>();
            excludedMessageIds.add(entries[currentMsgIdx].messageId);
          }
        }
      }

      if (currentMsgIdx >= 0) {
        hasEpochBarrier = true;
        activeEpochStartIndex = currentMsgIdx;
      }
      ledger.push(rec);
      return;
    }

    applyRecord(state, rec);
    ledger.push(rec);
  };

  for (const b of bootstrap) {
    const rec = draftToRecord(b, ++seq, branchId, 'bootstrap');
    commitRecord(rec, -1, false);
  }
  const present = new Set(entries.filter((e) => e.role !== 'system').map((e) => e.messageId));
  const applyManual = (pred: (m: ManualRecord) => boolean, currentMsgIdx: number, anchorEntry?: SourceEntry): boolean => {
    let hadTemporalTransit = false;
    for (const m of manual) if (pred(m)) {
      const rec = draftToRecord(m.record, ++seq, branchId, 'manual');
      if (anchorEntry && !rec.sourceRefs.length && isTemporalResetDraft(rec)) {
        rec.sourceRefs = [{ messageId: anchorEntry.messageId, variantId: anchorEntry.variantId, contentHash: anchorEntry.contentHash, spans: [] }];
      }
      if (isBackwardClockAllowedDraft(rec)) hadTemporalTransit = true;
      commitRecord(rec, currentMsgIdx, Boolean(anchorEntry));
    }
    return hadTemporalTransit;
  };
  const matchesManualAnchor = (m: ManualRecord, e: SourceEntry): boolean =>
    m.afterMessageId === e.messageId
    && (m.afterVariantId === undefined || m.afterVariantId === e.variantId)
    && (m.afterContentHash === undefined || m.afterContentHash === e.contentHash);
  let prevHadTemporalTransit = applyManual((m) => m.afterMessageId === null, -1);
  if (hasTemporalReset) {
    bootstrapSnapshot = cloneWorldState(state);
  }
  const prefixHashes = fingerprintPrefix(entries);
  const stateHashes: string[] = [];
  const applied: ReplayResult['applied'] = [];
  const seenById = new Map<string, SourceEntry>();
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const sh = stateHash(state);
    stateHashes.push(sh);
    if (e.role === 'system' || (skippedIds && skippedIds.has(e.messageId))) {
      if (e.role !== 'system') {
        if (msgEndMeta) msgEndMeta[i] = { tick: state.clock.lo, seq };
        const manualTransit = applyManual((m) => matchesManualAnchor(m, e), i, e);
        if (manualTransit) prevHadTemporalTransit = true;
        if (msgEndMeta && !manualTransit) msgEndMeta[i] = { tick: state.clock.lo, seq };
      } else if (msgEndMeta) {
        msgEndMeta[i] = { tick: state.clock.lo, seq };
      }
      if (prefixStateByMsgId && prefixMsgIndexById) {
        if (cloneAllPrefixes || neededAnchorMsgIds.has(e.messageId)) {
          prefixStateByMsgId.set(e.messageId, cloneWorldState(state));
        }
        prefixMsgIndexById.set(e.messageId, i);
      }
      seenById.set(e.messageId, e);
      continue;
    }
    const key = baseKey(e);
    const cands = interpretationsFor(store, key);
    if (!cands.length) {
      return finish({ index: i, entry: e, status: 'missing', reasons: ['no interpretation for this message variant'], candidates: [] });
    }
    // Fast path: an interpretation validated against exactly this prefix state and this history of its entities.
    let chosen = cands.find((c) => c.basisStateHash === sh && scopeHolds(state, c) && !validateDependencies(c, entries, i, seenById).length);
    if (chosen && chosen.conflict) {
      return finish({ index: i, entry: e, status: 'conflict', reasons: [(chosen as unknown as { conflict: { reason: string } }).conflict.reason], candidates: cands });
    }
    if (!chosen) {
      const reasons: string[] = [];
      for (const c of cands) {
        if ((c as Interpretation & { conflict?: unknown }).conflict) continue;
        const r = validateAgainstPrefix(c, state, pack, entries, i, seenById, prevHadTemporalTransit);
        if (!scopeHolds(state, c)) r.push('references entities whose history changed earlier in the transcript');
        if (!r.length) { chosen = c; break; }
        reasons.push(...r);
      }
      if (!chosen) return finish({ index: i, entry: e, status: 'needs_reeval', reasons: [...new Set(reasons)], candidates: cands });
    }
    for (const d of chosen.records) {
      const rec = draftToRecord(d, ++seq, branchId, chosen.commitId);
      rec.sourceRefs = rec.sourceRefs.length ? rec.sourceRefs : [{ messageId: e.messageId, variantId: e.variantId, contentHash: e.contentHash, spans: [] }];
      commitRecord(rec, i, false);
    }
    // written without a scope (an older version, an import): nothing is known of what it was examined with; from
    // now on it is this (skipped in L1 readOnly preview so stored interpretations remain untouched)
    if (!input.readOnly && chosen.role === 'gm' && !chosen.basisScope) chosen.basisScope = scopeOf(state, chosen);
    for (const x of interpretationEntities(chosen)) state.told.set(x, quickHash((state.told.get(x) || '') + '\n' + e.contentHash));
    applied.push({ index: i, key, interp: chosen });
    if (msgEndMeta) msgEndMeta[i] = { tick: state.clock.lo, seq };
    const manualTransit = applyManual((m) => matchesManualAnchor(m, e), i, e);
    prevHadTemporalTransit = manualTransit;
    if (prefixStateByMsgId && prefixMsgIndexById) {
      if (cloneAllPrefixes || neededAnchorMsgIds.has(e.messageId)) {
        prefixStateByMsgId.set(e.messageId, cloneWorldState(state));
      }
      prefixMsgIndexById.set(e.messageId, i);
      if (msgEndMeta && !manualTransit) msgEndMeta[i] = { tick: state.clock.lo, seq };
    }
    seenById.set(e.messageId, e);
  }
  applyManual(
    (m) => m.afterVariantId === undefined && m.afterContentHash === undefined && m.afterMessageId !== null && !present.has(m.afterMessageId),
    entries.length - 1,
  );
  return finish(null);

  function finish(issue: ReplayIssue | null): ReplayResult {
    return {
      state,
      ledger,
      prefixHashes,
      stateHashes,
      applied,
      issue,
      fingerprint: prefixHashes[prefixHashes.length - 1] || 'root',
      ...(hasEpochBarrier ? { activeEpochStartIndex } : {}),
      ...(excludedMessageIds && excludedMessageIds.size > 0 ? { excludedMessageIds } : {}),
    };
  }
}

/** Earliest position where two manifests differ (by identity and hash, not array index). */
export function earliestChange(oldM: { messageId: string; variantId: string; contentHash: string }[], newM: SourceEntry[]): number {
  const n = Math.min(oldM.length, newM.length);
  for (let i = 0; i < n; i++) {
    const a = oldM[i], b = newM[i];
    if (a.messageId !== b.messageId || a.variantId !== b.variantId || a.contentHash !== b.contentHash) return i;
  }
  if (oldM.length !== newM.length) return n;
  return -1;
}
