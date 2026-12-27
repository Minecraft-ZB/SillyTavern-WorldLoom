// Interval adjudication for story-time advances: every crossed finite-time canonical event is
// adjudicated against actual state in chronological order (deterministic default, model when the
// actual state requires it). Results stay staged until the triggering reply is accepted.
import type { FactDelta, FactValue, HardAnchorPolicy, Id, Occurrence, StoryTime } from '../domain/types';
import { effectiveClassification, evaluateCausalErosion } from '../domain/causal-erosion';
import type { LoadedPack } from '../domain/pack';
import { coerceClaimValue, valuesEqual } from '../domain/pack';
import { WorldIndex } from '../domain/world-query';
import type { WorldState } from '../domain/reducer';
import { applyRecord, factAt, reduce } from '../domain/reducer';
import { deltaMeets } from '../domain/delta';
import { adjudicateDefault, crossedCandidates, occurrenceWindow, type Candidate } from '../domain/schedule';
import { routeObstacles, routeNote } from '../domain/branch-continuity';
import { formatTick, toTick } from '../domain/time';
import { EngineError, newId } from '../domain/util';
import { callStructured, taskMessages, type ModelPort } from './model';
import { askEnds, needsUntil, readUntil, withUntil } from './ends';
import { mutablePredicate, overridesStory, planContinuity, reverses } from './plan-safety';
import { PROMPTS } from './prompts';
import type { PlanRevision, RecordDraft } from './types';
import { toStoryTime } from './gate';

export interface AdjudicationResult {
  records: RecordDraft[];
  basis: { eventId: Id; precondition: string; mode: 'deterministic' | 'model' }[];
  stagedHard: Map<Id, Occurrence>;
  notes: string[];
  forcedUsed: boolean;
}

interface ModelAdj {
  event_id: string; decision: 'occurred' | 'diverged' | 'omitted' | 'postponed'; time?: { lo: { day: number; minute: number }; hi: { day: number; minute: number }; precision: StoryTime['precision'] } | null;
  account: string; actors?: string[]; causes?: string[]; effects: { op: 'set' | 'unset' | 'add' | 'remove'; entity_id: string; predicate: string; value?: never; until?: unknown }[];
  plan_step_ids?: string[]; reason: string; extraordinary?: boolean;
}

function cloneState(pack: LoadedPack, s: WorldState): WorldState {
  return reduce(pack, s.records);
}

export async function adjudicateInterval(args: {
  pack: LoadedPack; state: WorldState; fromExclusive: number; toInclusive: number; exclude: Set<Id>;
  port: ModelPort | null; plan: PlanRevision | null; forcedAllowed: boolean; signal?: AbortSignal; operationId: string; facts: string; log?: (l: unknown) => void;
  /** Time leap: events the leap plan decided (their record, built on the state so far), settled in time order with
   *  the rest; the other events are not re-judged from recent play (the plan already weighed the player's part). */
  leap?: { decided: Map<Id, (s: WorldState) => RecordDraft> };
  /** The people with the player character for the whole reply that crosses this interval (with them at its start and
   *  at its end): they were not anywhere else in it, whatever the reply recorded as beats. */
  companions?: Id[];
  policy?: HardAnchorPolicy;
}): Promise<AdjudicationResult> {
  const { pack } = args;
  const policy: HardAnchorPolicy = args.policy ?? 'causal';
  const verify = args.port?.captureTimelineRead?.();
  const scratch = cloneState(pack, args.state);
  let seq = scratch.lastSeq;
  const records: RecordDraft[] = [];
  const basis: AdjudicationResult['basis'] = [];
  const stagedHard = new Map<Id, Occurrence>();
  const notes: string[] = [];
  let forcedUsed = false;
  // An event the story shows under way is closed when its window passes, like any other: its result is judged once
  // from its beats so far, never "still going on" (the player's design: no open-ended "is it done yet?" judgement
  // that could keep an event forever). What the story shows of it afterwards is its after story (gate), merged by
  // 重新分析.
  const underWay = new Set([...scratch.occurrences.values()].map((o) => o.inProgressOf).filter(Boolean) as Id[]);
  const cands = crossedCandidates(pack, scratch, args.fromExclusive, args.toInclusive).filter((c) => !args.exclude.has(c.event.id));
  // Only events whose window has closed by the end. An event whose window is still open stays pending
  // (it may still happen later inside its bounds, offscreen or in the story): a whole-day event is
  // not settled as done the moment the day begins.
  for (const c of cands) {
    if (args.signal?.aborted) throw new EngineError('cancelled','已停止幕后事件裁定。');
    verify?.();
    // Check before leap/under-way/model paths can recreate a displaced cast.
    // Keep open windows open and keep all played beats. Only the unplayed
    // original result is omitted. No extra request or invented replacement.
    const blocks = routeObstacles(pack, scratch, c.event, c.lo, c.hi, args.toInclusive);
    if (blocks.length) {
      if (c.hi > args.toInclusive || (underWay.has(c.event.id) && c.hi === args.toInclusive)) continue;
      const p = adjudicateDefault(pack, scratch, c, occurrenceWindow(c, -Infinity, args.toInclusive), 'offscreen', policy);
      if (p.record?.disposition === 'omitted') {
        records.push(p.record);
        basis.push({ eventId: c.event.id, precondition: p.precondition, mode: 'deterministic' });
        applyRecord(scratch, { ...p.record, sequence: ++seq, branchId: 'stage', commitId: 'stage' });
        notes.push(`${c.event.title}: original route omitted due to conflicting branch evidence. Keep actual observations separate.`);
        continue;
      }
    }
    const decided = args.leap?.decided.get(c.event.id);
    if (decided) {
      const decidedEff = effectiveClassification(pack, scratch, c.event.id, policy, c.lo);
      const r = decided(scratch);
      records.push(r);
      basis.push({ eventId: c.event.id, precondition: 'unknown', mode: 'model' });
      applyRecord(scratch, { ...r, sequence: ++seq, branchId: 'stage', commitId: 'stage' });
      if (decidedEff === 'HARD' && r.occurrences?.[0]) stagedHard.set(c.event.id, r.occurrences[0]);
      notes.push(`${formatTick(r.storyTime.lo)} ${c.event.title}: ${r.disposition} (time leap)`);
      continue;
    }
    // the whole window: it went by without the event being settled, so it may have happened at any point in it
    const when = occurrenceWindow(c, -Infinity, args.toInclusive);
    const windowStillOpen = c.hi > args.toInclusive;
    if (windowStillOpen) continue;
    // under way: closed once story time is PAST its window (a reply ending at 10:00 is still inside a 10:00 window)
    if (underWay.has(c.event.id) && args.toInclusive <= c.hi) continue;
    if (underWay.has(c.event.id) && args.port) {
      const r = await judgeUnderWay(args, scratch, c, UNDER_WAY_CLOSED);
      if (r && 'record' in r) {
        records.push(r.record);
        basis.push({ eventId: c.event.id, precondition: 'unknown', mode: 'model' });
        applyRecord(scratch, { ...r.record, sequence: ++seq, branchId: 'stage', commitId: 'stage' });
        notes.push(`${formatTick(r.record.storyTime.lo)} ${c.event.title}: ${r.record.disposition} — ${r.record.occurrences?.[0]?.account?.slice(0, 160) || r.record.dispositionReason}`);
        continue;
      }
      // no valid judgement: the ordinary handling of a closed window below
    }
    const p = adjudicateDefault(pack, scratch, c, when, 'offscreen', policy);
    const erosion = evaluateCausalErosion(pack, scratch, c.event.id, policy, when.lo);
    const eff = erosion.effective;
    // live: the player kept 美琴 with them the whole afternoon, and 美琴与食蜂同车前往会场 (14:00) was settled as in the
    // original story — the reply recorded no beat of the afternoon, so nothing ruled it out. Who was with the player
    // at the start and at the end of the reply was with them in between: an event that needs one of them in that time
    // cannot go as the original story has it (a HARD event finds its own way: the gate and the forced route).
    const inReply = c.lo > args.fromExclusive && c.hi <= args.toInclusive;
    const scratchIndex = new WorldIndex(pack, scratch);
    const companionList = args.companions || [];
    const companionBodyOwner = new Map<Id, Id>();
    for (const cid of companionList) {
      for (const bid of scratchIndex.bodyClusterOf(cid)) {
        if (!companionBodyOwner.has(bid)) companionBodyOwner.set(bid, cid);
      }
    }
    const kept = inReply && eff !== 'HARD' && !args.leap ? c.event.entity_ids.filter((id) => companionBodyOwner.has(id)) : [];
    const keptNote = kept.length ? [`${kept.map((id) => {
      const via = companionBodyOwner.get(id);
      return via && via !== id ? `${scratchIndex.entityName(id)} (sharing the same physical body as ${scratchIndex.entityName(via)})` : scratchIndex.entityName(id);
    }).join(', ')} stayed with the player character the whole time from ${formatTick(args.fromExclusive)} to ${formatTick(args.toInclusive)} (with them at the start and at the end of the story's latest reply), so not at this event as the original story has it: it went otherwise without them, or did not happen.`] : [];
    // The original route assumes the original situation. When actual play has recently involved this
    // event's characters, what they know or do may no longer fit it: let the model judge from actual play
    // (falling back to the original route if it cannot).
    const play = (p.mode === 'deterministic' && p.record?.disposition === 'occurred' || kept.length) && eff !== 'HARD' && args.port && !args.leap ? [...keptNote, ...recentPlay(pack, scratch, c)] : [];
    if (play.length) {
      let judged = await modelAdjudicate(args, scratch, c, when, p.precondition, p.explanation, false, play);
      // live: 索绮特接受首个任务 was dropped because 佐天 "was at the track with 御坂" — she had been with them the
      // night before, and nothing in play put her anywhere at 09:00. The preconditions hold, so the event happens
      // offscreen unless an actual record rules it out: a participant shown busy during its window, or a lasting
      // change to one of its people (dead, injured, captured, moved), or one of its people with the player all along.
      if (judged?.record?.disposition === 'omitted' && !kept.length && erosion.tier === 'intact' && !rulesOut(scratch, c, judged.cited || [])) {
        notes.push(`${c.event.title}: omission not backed by an actual record (${judged.record.dispositionReason || 'no reason'}) — original route kept`);
        if (verify) throw new EngineError('invalid_model_json','取消原定事件缺少实际依据，未采用该裁定。');
        judged = null;
      }
      if (judged && !judged.postponed) {
        records.push(judged.record);
        basis.push({ eventId: c.event.id, precondition: p.precondition, mode: 'model' });
        applyRecord(scratch, { ...judged.record, sequence: ++seq, branchId: 'stage', commitId: 'stage' });
        notes.push(`${formatTick(judged.record.storyTime.lo)} ${c.event.title}: ${judged.record.disposition} — ${judged.record.occurrences?.[0]?.account?.slice(0, 160) || judged.record.dispositionReason}`);
        continue;
      }
      if (judged?.postponed) { notes.push(`${c.event.title}: postponed within its bounds`); continue; }
    }
    if (p.mode === 'deterministic' && p.record) {
      records.push(p.record);
      basis.push({ eventId: c.event.id, precondition: p.precondition, mode: 'deterministic' });
      applyRecord(scratch, { ...p.record, sequence: ++seq, branchId: 'stage', commitId: 'stage' });
      if (eff === 'HARD' && p.record.occurrences?.[0]) stagedHard.set(c.event.id, p.record.occurrences[0]);
      notes.push(`${formatTick(when.lo)} ${c.event.title}: ${p.record.disposition}${p.record.disposition !== 'occurred' ? ' — ' + p.record.dispositionReason : ''}`);
      continue;
    }
    if (!args.port) throw new EngineError('provider_failure', `Event "${c.event.title}" needs model adjudication but no model is available`);
    // what actual play did with this event's characters matters as much when its preconditions are unknown
    const playU = eff !== 'HARD' && !args.leap ? recentPlay(pack, scratch, c) : [];
    const rec = await modelAdjudicate(args, scratch, c, when, p.precondition, p.explanation, false, playU);
    let result = rec;
    if (!result && !verify && eff === 'HARD' && args.forcedAllowed) {
      forcedUsed = true;
      result = await modelAdjudicate(args, scratch, c, when, p.precondition, p.explanation, true);
    }
    if (!result) {
      if (eff === 'HARD') throw new EngineError('narrative_validation_failure', `Could not produce a valid adjudication for HARD "${c.event.title}" at ${formatTick(c.hi)}. The deadline cannot be skipped; retry or adjust the scene.`);
      // No valid answer decides nothing: "the model did not answer" is not "the event did not happen". The turn
      // fails and can be retried; the event stays open.
      throw new EngineError('invalid_model_json', `The model gave no valid adjudication for "${c.event.title}" (${formatTick(c.lo)}); whether it happens is not decided without one. Use Retry.`);
    }
    if (result.postponed) { notes.push(`${c.event.title}: postponed within its bounds`); continue; }
    records.push(result.record);
    basis.push({ eventId: c.event.id, precondition: p.precondition, mode: 'model' });
    applyRecord(scratch, { ...result.record, sequence: ++seq, branchId: 'stage', commitId: 'stage' });
    if (eff === 'HARD' && result.record.occurrences?.[0]) stagedHard.set(c.event.id, result.record.occurrences[0]);
    notes.push(`${formatTick(result.record.storyTime.lo)} ${c.event.title}: ${result.record.disposition} — ${result.record.occurrences?.[0]?.account?.slice(0, 160) || result.record.dispositionReason}`);
  }
  return { records, basis, stagedHard, notes, forcedUsed };
}

/** Whether cited actual occurrences rule an event out: one of its people shown during its window (an hour either
 *  side), or a lasting change to one of its people or places. */
function rulesOut(s: WorldState, c: Candidate, cited: string[]): boolean {
  const ents = new Set([...c.event.entity_ids, ...c.event.location_ids]);
  return cited.some((id) => {
    const o = s.occurrences.get(id);
    if (!o) return false;
    const involved = [...o.actors, ...o.affected].some((x) => ents.has(x));
    const during = o.time.hi >= c.lo - 60 && o.time.lo <= c.hi + 60;
    return (involved && during) || o.outcome.some((d) => ents.has(d.entity_id));
  });
}

/** Actual play (player/GM scenes, not canon records) involving this event's people from 2 days before its window
 *  (each line starts with its occurrence id, for the judgement's causes). */
function recentPlay(pack: LoadedPack, s: WorldState, c: Candidate): string[] {
  const people = new Set(c.event.entity_ids.filter((id) => pack.entities.get(id)?.kind === 'person'));
  if (!people.size) return [];
  const out: string[] = [];
  for (const o of s.occurrences.values()) {
    if (o.unverified || o.undated || o.time.lo > c.hi || o.packEventId || (o.origin !== 'player' && o.origin !== 'gm') || o.time.hi < c.lo - 2 * 1440) continue;
    if (![...o.actors, ...o.affected].some((x) => people.has(x))) continue;
    out.push(`[${o.occurrenceId}] ${formatTick(o.time.lo)}–${formatTick(o.time.hi)} ${o.title}: ${o.account.length > 300 ? o.account.slice(0, 297) + '…' : o.account}`);
  }
  return out.slice(-12);
}

/** "结束事件": the player says this canonical event has ended in the story. The offscreen judgement decides
 *  from actual play how it ended (occurred / diverged / omitted); the beats shown as under way and recent play
 *  with its characters are its evidence. Returns the record, "still under way" when the model says it has not
 *  ended yet (only possible inside its window), or null when no valid judgement came back. */
const UNDER_WAY_FINISHED = 'The player marked this event as FINISHED in the story: decide from recent_actual_play how it actually ended — occurred (original result), diverged (different result) or omitted (it did not happen) — and give the actual account; do not postpone unless the story clearly shows it is still going on.';
const UNDER_WAY_CLOSED = 'The story showed this event under way and its time window has now closed, so it is closed now: decide from recent_actual_play what its result is — occurred (original result), diverged (different result) or omitted (it did not happen) — and give the actual account of what the story has shown. Never postpone. If the story is still in the middle of it, judge from what has been shown so far and give only effects the story has already shown; what follows is recorded as its after story.';
const AFTER_STORY = 'Re-judge this event\'s result from everything the story has shown of it, including its after story (later developments, the last entries of recent_actual_play): occurred (original result), diverged (different result) or omitted (it did not happen), with the actual account. Never postpone.';

/** Judge an event the story showed under way from its beats and recent play. */
async function judgeUnderWay(args: Parameters<typeof adjudicateInterval>[0], scratch: WorldState, c: Candidate, note: string, when?: StoryTime): Promise<{ record: RecordDraft } | { stillUnderWay: true } | null> {
  const beats = [...scratch.occurrences.values()].filter((o) => o.inProgressOf === c.event.id).sort((a, b) => a.time.lo - b.time.lo);
  const w: StoryTime = when || { lo: Math.min(beats[0]?.time.lo ?? c.lo, c.hi), hi: Math.max(c.hi, ...beats.map((b) => b.time.hi)), precision: 'range' };
  const p = adjudicateDefault(args.pack, scratch, c, w, 'offscreen', args.policy ?? 'causal');
  const play = [...new Set([...beats.map((o) => `${formatTick(o.time.lo)} ${o.title}: ${o.account}`), ...recentPlay(args.pack, scratch, c)])].slice(-16);
  const r = await modelAdjudicate({ ...args, toInclusive: w.hi }, scratch, c, w, p.precondition, [note, ...p.explanation], false, play);
  if (!r) return null;
  if (r.postponed) return { stillUnderWay: true };
  const occ = r.record.occurrences?.[0];
  if (occ) { occ.causes = [...new Set([...occ.causes, ...beats.map((b) => b.occurrenceId)])]; if (beats.length) occ.linkedFrom = beats.map((b) => b.occurrenceId); }
  return { record: r.record };
}

/** 重新分析 with an after story: re-judge a closed event from its beats and its after story; the new result
 *  includes (links) them all. */
export async function rejudgeWithAfterStory(args: Parameters<typeof adjudicateInterval>[0], eventId: Id): Promise<{ record: RecordDraft } | null> {
  const ev = args.pack.events.get(eventId);
  const t = args.pack.timeIndex.find((x) => x.id === eventId);
  const d = args.state.dispositions.get(eventId);
  if (!ev || !t || !d) return null;
  const scratch = cloneState(args.pack, args.state);
  const prev = d.occurrenceId ? scratch.occurrences.get(d.occurrenceId) : undefined;
  const parts = [...new Set([...(prev?.linkedFrom || []), ...[...scratch.occurrences.values()].filter((o) => o.inProgressOf === eventId || o.afterOf === eventId).map((o) => o.occurrenceId)])]
    .flatMap((id) => { const o = scratch.occurrences.get(id); return o ? [o] : []; }).sort((a, b) => a.time.lo - b.time.lo);
  const c: Candidate = { event: ev, lo: t.lo, hi: t.hi };
  const w: StoryTime = { lo: Math.min(parts[0]?.time.lo ?? t.lo, t.hi), hi: Math.max(t.hi, ...parts.map((o) => o.time.hi)), precision: 'range' };
  const p = adjudicateDefault(args.pack, scratch, c, w, 'offscreen', args.policy ?? 'causal');
  const play = [...new Set([...(prev ? [`${formatTick(prev.time.lo)} result so far (${d.disposition}): ${prev.account}`] : []), ...parts.map((o) => `${formatTick(o.time.lo)}${o.afterOf ? ' [after story]' : ''} ${o.title}: ${o.account}`)])].slice(-20);
  const r = await modelAdjudicate({ ...args, toInclusive: w.hi }, scratch, c, w, p.precondition, [AFTER_STORY, ...p.explanation], false, play);
  if (!r || r.postponed) return null;
  r.record.override = true;
  r.record.dispositionReason = `re-analysed with its after story: ${r.record.dispositionReason || ''}`.slice(0, 500);
  const occ = r.record.occurrences?.[0];
  const ids = parts.map((o) => o.occurrenceId);
  if (occ) { occ.causes = [...new Set([...occ.causes, ...ids])]; occ.linkedFrom = ids; }
  return { record: r.record };
}

export async function concludeFromPlay(args: Parameters<typeof adjudicateInterval>[0], eventId: Id, when: StoryTime): Promise<{ record: RecordDraft } | { stillUnderWay: true } | null> {
  const ev = args.pack.events.get(eventId);
  const t = args.pack.timeIndex.find((x) => x.id === eventId);
  if (!ev || !t) return null;
  const r = await judgeUnderWay(args, cloneState(args.pack, args.state), { event: ev, lo: t.lo, hi: t.hi }, UNDER_WAY_FINISHED, when);
  if (!r || 'stillUnderWay' in r) return r;
  r.record.override = true;
  r.record.dispositionReason = `concluded by the player from the story: ${r.record.dispositionReason || ''}`.slice(0, 500);
  return r;
}

function occurredIds(c: import('../domain/types').Condition): string[] {
  if ('all' in c) return c.all.flatMap(occurredIds);
  if ('any' in c) return c.any.flatMap(occurredIds);
  if ('not' in c) return [];
  return 'occurred' in c ? [c.occurred] : [];
}

async function modelAdjudicate(
  args: Parameters<typeof adjudicateInterval>[0], scratch: WorldState, c: Candidate, when: StoryTime, pre: string, explanation: string[], forced: boolean, play: string[] = [],
): Promise<{ record: RecordDraft; postponed?: boolean; cited?: string[] } | null> {
  const { pack } = args;
  const policy: HardAnchorPolicy = args.policy ?? 'causal';
  const ev = c.event;
  const erosion = evaluateCausalErosion(pack, scratch, ev.id, policy, when.lo);
  const eff = erosion.effective;
  const verify = args.port?.captureTimelineRead?.();
  const check = () => {
    if(args.signal?.aborted) throw new EngineError('cancelled','已停止幕后事件裁定。');
    try { verify?.(); } catch { throw new EngineError('stale_response','人设或连接已变化，未采用幕后裁定。'); }
  };
  const reject = (why:string):never => {throw new EngineError('invalid_model_json',`幕后事件裁定未生效，${why}。`);};
  const idx = new WorldIndex(pack, scratch);
  const history = verify ? planContinuity(idx,when.lo) : undefined;
  const input = {
    branch_history:history?.input,
    candidate: {
      id: ev.id, title: ev.title, classification: eff,
      ...(ev.classification === 'HARD' && erosion.tier !== 'intact' ? { original_classification: 'HARD' as const, erosion_reason: erosion.reasons.join('; ') } : {}),
      required_description: ev.required_description, original_summary: ev.summary, window: { lo: ev.when.earliest, hi: ev.when.latest }, adjudication_window: { lo: formatTick(when.lo), hi: formatTick(when.hi) }, original_outcomes: ev.outcomes, original_effects: ev.canonical_effects, entities: ev.entity_ids,
    },
    original_preconditions_now: pre,
    ...(ev.classification !== 'HARD' && { branch_constraints: routeNote(pack, scratch, routeObstacles(pack, scratch, ev, c.lo, c.hi), when.lo) || undefined }),
    ...(play.length ? { recent_actual_play_with_these_characters: play } : {}),
    // prerequisite events that happened differently in this playthrough: judge from what actually happened
    upstream_happened_differently: occurredIds(ev.canonical_preconditions).map((id) => ({ id, d: scratch.dispositions.get(id) })).filter((x) => x.d?.disposition === 'diverged')
      .map((x) => ({ id: x.id, title: pack.events.get(x.id)?.title, actual: (x.d!.occurrenceId && scratch.occurrences.get(x.d!.occurrenceId)?.account) || x.d!.reason || '' })),
    unmet_conditions: explanation,
    actual_world: args.facts,
    // Old replies must see the plan they were actually written under. Background
    // context alone is never authority to mark an unrelated or future step done.
    plan_steps: (args.plan?.steps || []).filter(s=>(s.serves_anchor===ev.id||s.latest>=when.lo)
      && (s.status==='ready'||s.status==='proposed') && !scratch.enactedSteps.has(s.step_id)).slice(0,10)
      .map(s=>({...s,can_enact:s.serves_anchor===ev.id && s.earliest<=when.hi && s.latest>=when.lo
        && s.depends_on.every(id=>scratch.enactedSteps.has(id))})),
    authorized_forced: forced,
    predicates: [...pack.predicates.values()].map((p) => ({ id: p.id, type: p.value_type, allowed: p.allowed_values })),
  };
  let out: { adjudications: ModelAdj[] };
  try {
    check();
    out = await callStructured<{ adjudications: ModelAdj[] }>(args.port!, 'adjudicate', PROMPTS.adjudicate, input, { signal: args.signal, operationId: args.operationId, log: args.log });
  } catch (e) {
    if (verify || (e as EngineError).kind === 'cancelled' || (e as EngineError).kind === 'provider_failure') throw e;
    return null;
  }
  check();
  if(verify && (out.adjudications.length!==1 || out.adjudications[0].event_id!==ev.id)) reject('事件编号或数量不符');
  const a = out.adjudications.find((x) => x.event_id === ev.id);
  if (!a) return null;
  // a non-HARD event the model would put off, in a window that cannot be put off (not SOFT, or closing now): by the
  // model's own judgement it does not happen in its window
  if(verify && history){
    const actual = a.decision==='occurred'||a.decision==='diverged';
    const end = a.time ? toTick(a.time.hi) : when.hi;
    const start = a.time ? toTick(a.time.lo) : when.lo;
    if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>end||start<when.lo||end>when.hi||
        (a.time?.precision==='minute'&&start!==end)) reject('裁定时间超出当前事件');
    if((actual && !a.account.trim()) || (!actual && (!a.reason.trim() || a.effects.length || a.plan_step_ids?.length))
       || a.decision==='postponed' || (eff==='HARD' && a.decision!=='occurred') || (a.extraordinary && !forced))
      reject('裁定与事件的要求不符');
    if (overridesStory(a.account) || overridesStory(a.reason)) reject('不能抹去本局事实或替玩家答应');
    const keyOf = (f:{entity_id:string;predicate:string}) => JSON.stringify([f.entity_id,f.predicate]);
    const targets = [...ev.outcomes,...ev.canonical_effects.map(d=>d.op==='set'?d.fact:d)];
    const scope = new Set([...ev.entity_ids,...targets.map(t=>t.entity_id)]);
    const local = new Set(targets.map(keyOf));
    // A shared participant or location is not permission to settle another event.
    const belongsElsewhere = (key:string) => !local.has(key) && [...pack.events.values()].some(other=>
      other.id!==ev.id && (other.outcomes.some(f=>keyOf(f)===key) ||
        other.canonical_effects.some(d=>keyOf(d.op==='set'?d.fact:d)===key)));
    if(a.actors?.some(id=>!scope.has(id)||!idx.entityExists(id))) reject('参与人不属于本次事件');
    for(const id of a.causes||[]){
      const cause = scratch.occurrences.get(id);
      if(!cause||cause.unverified||cause.undated||cause.time.hi>start||
        !(cause.packEventId===ev.id || cause.inProgressOf===ev.id || [...cause.actors,...cause.affected].some(k=>scope.has(k))))
        reject('引用的原因无法核实');
    }
    const keys = new Set<string>();
    for (const e of a.effects) {
      const p = pack.predicates.get(e.predicate);
      const id = e.entity_id, key = JSON.stringify([id,e.predicate]);
      if(!scope.has(id)||!idx.entityExists(id)||!p||keys.has(key)||belongsElsewhere(key)) return reject('人物、属性或变更范围有误');
      keys.add(key);
      const v:unknown=e.value;
      if(e.op==='unset') {
        if(v!==undefined || history.changed.has(key) || e.predicate==='alive'||e.predicate==='exists') reject('不允许删除已确认的状态');
        continue;
      }
      const ref=(id:unknown)=>typeof id==='string' && idx.entityExists(id);
      if(p.value_type==='entity_set'){
        if((e.op!=='add'&&e.op!=='remove')||!Array.isArray(v)||!v.length||!v.every(ref)||(history.changed.has(key)&&!mutablePredicate(e.predicate))) reject('成员变更有误');
      } else {
        if(e.op!=='set'||v==null || (p.value_type==='entity_ref' ? !ref(v) : typeof v!==p.value_type)
           || (p.allowed_values && !p.allowed_values.some(x=>valuesEqual(x,v as FactValue)))) reject('状态值格式有误');
        if(reverses({entity_id:id,predicate:e.predicate,value:v as FactValue},idx,start,history.changed))reject('状态与本局已确认的结果相冲突');
      }
    }
    for(const id of a.plan_step_ids||[]){
      const step=input.plan_steps.find(s=>s.step_id===id);
      if(!step?.can_enact||step.earliest>end||step.latest<start||step.means==='extraordinary'&&!forced||
        !step.actors.every(who=>(a.actors||ev.entity_ids).includes(who)) ||
        !(a.account.includes(step.action) || (step.intended_effects.length>0 && step.intended_effects.every(f=>a.effects.some(e=>e.op==='set' && e.entity_id===f.entity_id&&e.predicate===f.predicate&&valuesEqual(e.value!,f.value))))))
        reject('没有证据证明该计划步骤已经完成');
    }
  }
  if (a.decision === 'postponed' && eff !== 'HARD' && (eff !== 'SOFT' || c.hi <= args.toInclusive)) a.decision = 'omitted';
  // an event that does not happen has a reason, not an account
  if (!a.account?.trim() && !(a.decision === 'omitted' && eff !== 'HARD' && a.reason?.trim())) return null;
  const effects: FactDelta[] = [];
  const asked = new Map<FactDelta, unknown>();
  // One bad effect no longer voids the whole judgement (live finding: "nana" for a character created in play,
  // whose id is rt.entity.…): an entity given by name is resolved; an effect that still does not fit is dropped.
  const known = (id: string) => pack.entities.has(id) || scratch.runtimeEntities.has(id);
  const resolve = (id: unknown): string | null => {
    if (typeof id !== 'string' || !id) return null;
    if (known(id)) return id;
    return idx.whoOne(id);
  };
  for (const e of a.effects) {
    const p = pack.predicates.get(e.predicate);
    const eid = resolve(e.entity_id);
    if (!p || !eid) continue;
    if (e.op === 'unset') { effects.push({ op: 'unset', entity_id: eid, predicate: e.predicate }); continue; }
    let v: unknown = p.value_type === 'entity_set' ? e.value : coerceClaimValue(pack, e.predicate, e.value as never);
    if (p.value_type === 'entity_ref') v = resolve(v);
    else if (p.value_type === 'entity_set') { const arr = Array.isArray(v) ? v : [v]; v = arr.length && arr.every((x) => resolve(x)) ? [...new Set(arr.map((x) => resolve(x)!))] : null; }
    const typeOk = v !== null && v !== undefined && (p.value_type === 'boolean' ? typeof v === 'boolean' : p.value_type === 'number' ? typeof v === 'number' : p.value_type === 'string' ? typeof v === 'string' : true);
    if (!typeOk || (p.value_type !== 'entity_set' && p.allowed_values && !p.allowed_values.some((x) => valuesEqual(x, v as never)))) continue;
    if (p.value_type === 'entity_set' && e.op === 'set') {
      // an entity set changes by who joins and who leaves: a whole list is read against the list as it stands
      const cur = factAt(scratch, eid, p.id, { tick: when.lo });
      const had: string[] = cur.known && Array.isArray(cur.value) ? cur.value : [];
      const ids = v as string[];
      const joins = ids.filter((x) => !had.includes(x)), leaves = had.filter((x) => !ids.includes(x));
      if (joins.length) effects.push({ op: 'add', entity_id: eid, predicate: p.id, value: joins });
      if (leaves.length) effects.push({ op: 'remove', entity_id: eid, predicate: p.id, value: leaves });
      continue;
    }
    const d = { op: e.op, entity_id: eid, predicate: e.predicate, value: v as never } as FactDelta;
    if (needsUntil(d.op)) asked.set(d, e.until);
    effects.push(d);
  }
  let time = toStoryTime(a.time) || when;
  if (!verify && (time.lo < c.lo || time.hi > c.hi)) time = when;
  // how long each value it sets holds: the original effect's own end when it is that effect, else the model's (asked
  // again in its conversation when missing; a model that cannot say fails the turn — ends.ts)
  if (verify && eff==='HARD' && ev.outcomes.some(o=>!effects.some(d=>deltaMeets(d,o)))) reject('原定必要结果缺失');
  if (asked.size && (a.decision === 'occurred' || a.decision === 'diverged')) {
    const isOpen = (id: string) => !scratch.dispositions.has(id) && id !== ev.id && (pack.timeIndex.find((t) => t.id === id)?.hi ?? -Infinity) > time.lo;
    const read = (raw: unknown) => readUntil(raw, pack, isOpen);
    const own = (d: FactDelta) => ev.canonical_effects.find((x) => x.op === 'set' && x.fact.entity_id === d.entity_id && x.fact.predicate === d.predicate && valuesEqual(x.fact.value, (d as { value: FactValue }).value));
    const items = [...asked].map(([d, raw]) => {
      const o = own(d);
      const u = o && o.op === 'set' ? (o.until ?? 'lasting') : d.predicate === 'holder' ? 'lasting' : read(raw);
      return { d, u, text: `${d.entity_id}.${d.predicate} = ${JSON.stringify((d as { value: unknown }).value)}` };
    });
    const asks = items.map((x, i) => ({ n: i + 1, text: x.text })).filter((x) => !items[x.n - 1].u);
    if (asks.length) {
      check();
      const got = await askEnds(args.port!, [...taskMessages('adjudicate', PROMPTS.adjudicate, input), { role: 'assistant', content: JSON.stringify(out) }], asks, read,
        { signal: args.signal, operationId: args.operationId, log: args.log, what: `how long the results of "${ev.title}" hold` });
      check();
      for (const [n, u] of got) items[n - 1].u = u;
    }
    for (const x of items) { const i = effects.indexOf(x.d); if (i >= 0) effects[i] = withUntil(x.d, x.u); }
  }
  if (eff === 'HARD') {
    if (a.decision !== 'occurred') return null;
    for (const o of ev.outcomes) if (!effects.some((d) => deltaMeets(d, o))) return null;
    if (a.extraordinary && !forced) return null;
  }
  if (a.decision === 'postponed') {
    if (eff !== 'SOFT' || c.hi <= args.toInclusive) return null;
    return { record: null as never, postponed: true };
  }
  const occId = newId('occ');
  const occurred = a.decision === 'occurred' || a.decision === 'diverged';
  const occ: Occurrence | undefined = occurred ? {
    occurrenceId: occId, title: ev.title, account: a.account, actors: (a.actors || ev.entity_ids).filter((x) => pack.entities.has(x) || scratch.runtimeEntities.has(x)),
    affected: ev.entity_ids, locations: ev.location_ids, time, outcome: effects, causes: (a.causes || []).filter((x) => scratch.occurrences.has(x)),
    refPhrases: [ev.title], packEventId: ev.id, origin: forced ? 'intervention' : 'offscreen', visibility: ev.visibility,
  } : undefined;
  return {
    record: {
      recordId: newId('rec'), kind: occurred ? 'canon_occurrence' : 'canon_disposition', storyTime: time, sourceRefs: [], factsSetOrUnset: occurred ? effects : [],
      eventOccurrenceIds: occ ? [occId] : [], occurrences: occ ? [occ] : undefined, visibility: ev.visibility,
      summary: `${ev.title}: ${a.decision} (offscreen adjudication${forced ? ', forced convergence' : ''})`, evidenceKind: 'adjudication', packEventId: ev.id,
      disposition: a.decision === 'occurred' ? 'occurred' : a.decision === 'diverged' ? 'diverged' : 'omitted', dispositionReason: a.reason,
      adjudicationId: newId('adj'), enactedStepIds: occurred ? [...new Set(a.plan_step_ids || [])].filter(id =>
        input.plan_steps.some(s=>s.can_enact && s.step_id===id && s.earliest<=time.hi && s.latest>=time.lo)) : [],
    },
    cited: (a.causes || []).filter((x) => scratch.occurrences.has(x)),
  };
}

export { toTick };
