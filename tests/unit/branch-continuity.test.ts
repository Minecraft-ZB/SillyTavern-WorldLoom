import { describe, expect, it, vi } from 'vitest';
import { demoRaw, load, T } from './helpers';
import { at, occ } from './fake';
import { WorldIndex } from '../../src/core/domain/world-query';
import { factAt, reduce } from '../../src/core/domain/reducer';
import { adjudicateDefault } from '../../src/core/domain/schedule';
import type { LedgerRecord, StoryTime } from '../../src/core/domain/types';
import { adjudicateInterval } from '../../src/core/runtime/adjudicator';
import { buildPacket, retrieve } from '../../src/core/runtime/context';
import { runGate, type EvalOutput } from '../../src/core/runtime/gate';
import { playerVoice } from '../../src/core/runtime/voice';

const raw = demoRaw();
raw.predicates.push({ id: 'location', description: 'where', value_type: 'entity_ref' },
  { id: 'affiliation', description: 'allegiance', value_type: 'entity_ref' });
raw.entities.push({ ...raw.entities.find(e => e.id === 'harbor')!, id: 'base', name: 'North Base' });
const ev = raw.events[0];
ev.classification = 'SOFT';
ev.outcomes = [];
ev.canonical_preconditions = { all: [] };
ev.canonical_effects = [{ op: 'set', fact: { entity_id: 'mira', predicate: 'location', value: 'harbor' }, until: 'lasting' }];
raw.events[1].canonical_preconditions = { all: [] }; // unrelated event must still run
const pack = load(raw);
const now = T(1, 9), due = T(1, 10);
const time = (lo: number): StoryTime => ({ lo, hi: lo, precision: 'minute' });
const pub = { mode: 'public' as const, knower_ids: [] };
function rec(n: number, patch: Partial<LedgerRecord> = {}): LedgerRecord {
  return { recordId: 'r' + n, commitId: 'c' + n, sequence: n, branchId: 'b', storyTime: time(now - 12 + n), kind: 'world_event',
    factsSetOrUnset: [], sourceRefs: [], eventOccurrenceIds: [], evidenceKind: 'direct', visibility: pub, summary: 'test', ...patch };
}
function home(patch: Partial<LedgerRecord> = {}) {
  return rec(1, { summary: 'Mira 已经撤回基地，任务结束。', factsSetOrUnset: [
    { op: 'set', entity_id: 'mira', predicate: 'location', value: 'base' },
    { op: 'set', entity_id: 'mira', predicate: 'affiliation', value: 'union' },
  ], ...patch });
}
const route = { event: pack.events.get(ev.id)!, lo: due, hi: due };
const decide = (history: LedgerRecord[]) => adjudicateDefault(pack, reduce(pack, history), route, time(due)).record;
function scene(history: LedgerRecord[], tick = now) {
  const index = new WorldIndex(pack, reduce(pack, history));
  const retrieval = retrieve(index, { refs: [], claims: [], sceneEntityIds: [], causalSeedEntityIds: [], freeText: [], checkpointTick: tick });
  return { pack, index, retrieval };
}
function packet(history: LedgerRecord[]) {
  return buildPacket({ ...scene(history), checkpointTick: now, origin: null, sceneLabel: '', playerScope: [], plan: null, forced: false,
    stagedNotes: [], opportunities: [], budgetChars: 50000, horizon: 0 }).text;
}
function gate(history: LedgerRecord[], text: string, actors: string[], patch: Partial<EvalOutput> = {}, status: 'occurred' | 'ongoing' = 'occurred') {
  const evaluation: EvalOutput = { decision: 'retain', scene_end: { ...at(1, 10), precision: 'minute' }, claim_checks: [], transitions: [], state_claims: [],
    occurrences: [occ('o', 'Waves', text, { actors, locations: ['harbor'], pack_event_id: ev.id, disposition: status })],
    player_actions: [], violations: [], hard_checks: [], scene_entities: [], present: [], ...patch };
  return runGate({ ...scene(history), text, userText: 'I watch.', userSource: { messageId: 'u', contentHash: 'h' },
    evaluation, claims: [], plan: null, clockTick: now, stagedHard: new Map(), voice: playerVoice(undefined), mode: 'draft', forced: false, playerId: null });
}
const interval = (history: LedgerRecord[], until: number, options: Partial<Parameters<typeof adjudicateInterval>[0]> = {}) =>
  adjudicateInterval({ pack, state: reduce(pack, history), fromExclusive: now, toInclusive: until, exclude: new Set(),
    port: null, plan: null, forcedAllowed: false, operationId: 'proof', facts: '', ...options });

describe('Changed premises follow the current branch', () => {
  it('keeps the default route with no evidence, a mere change of side, or a stale / speculative position', () => {
    expect(decide([])?.disposition).toBe('occurred');
    for (const r of [home({ summary: 'Morning roll call' }), home({ evidenceKind: 'belief' }), home({ storyTime: time(due + 1) }),
      home({ storyTime: time(due - 2 * 1440) }), home({ evidenceKind: 'bootstrap' }),
      home({ factsSetOrUnset: [{ op: 'set', entity_id: 'mira', predicate: 'affiliation', value: 'union' }] }),
    ]) expect(decide([r])?.disposition).toBe('occurred');
  });
  it('compares the actual return with the route before drafting, without leaking private details', () => {
    const line = packet([home()]);
    expect(line).toContain('BRANCH CONFLICT');
    expect(line).toContain('North Base');
    expect(line).toContain('The Union');
    const privateLine = packet([home({ visibility: { mode: 'secret', knower_ids: ['mira'] } })]);
    expect(privateLine).toContain('BRANCH CONFLICT');
    expect(privateLine.split('\n').find(s => s.includes('BRANCH CONFLICT'))).not.toContain('North Base');
  });
  it('keeps unrelated witnesses and environmental clues independent, including the ongoing path', () => {
    const quote = 'Two strangers watch from the ice.';
    for (const status of ['ongoing', 'occurred'] as const) {
      const g = gate([home()], quote, ['union'], { transitions: [
        { op: 'set', entity_id: 'mira', predicate: 'location', value: 'harbor', occurrence_ref: 'o', quote },
        { op: 'set', entity_id: 'mira', predicate: 'location', value: 'harbor', quote },
      ] }, status);
      const o = g.records.flatMap(r => r.occurrences || [])[0];
      expect(o).toMatchObject({ actors: ['union'], account: 'Waves' });
      expect(o.packEventId || o.inProgressOf).toBeUndefined();
      expect(g.records.flatMap(r => r.factsSetOrUnset)).toEqual([]);
      expect(g.violations).toEqual([]);
    }
  });
  it('rechecks the same evidence after staging an omission rather than filing a false after-story', async () => {
    const quote = 'Passengers leave their footprints on the ice.';
    const staged = (await interval([home()], due)).records[0];
    expect(staged.disposition).toBe('omitted');
    const patch: Partial<EvalOutput> = { occurrences: [occ('o', 'Ice', quote, { actors: ['union'], locations: ['harbor'], pack_event_id: ev.id })],
      transitions: [{ op: 'set', entity_id: 'mira', predicate: 'location', value: 'harbor', occurrence_ref: 'o', quote }] };
    // The host checks the *same* review twice after staging. Both passes must
    // have the same evidence even if the first one discarded an association.
    for (let i = 0; i < 2; i++) {
      const g = gate([home(), rec(2, staged)], quote, ['union'], patch);
      expect(g.records.flatMap(r => r.factsSetOrUnset)).toEqual([]);
      expect(g.records[0].occurrences?.[0].afterOf).toBeUndefined();
    }
    expect(patch.occurrences![0].pack_event_id).toBe(ev.id);
  });
  it('prevents an unsupported ID or a shared location from identifying a stranger, even without a previous conflict', () => {
    const g = gate([], 'A courier watches from Harbor.', ['union']);
    expect(g.records[0].occurrences?.[0].packEventId).toBeUndefined();
  });
  it('permits an evidenced new trip, including a subsequent independent trip with only a partial match', () => {
    const text = 'Mira returned to Harbor.';
    const g = gate([home()], text, ['mira'], { transitions: [{ op: 'set', entity_id: 'mira', predicate: 'location', value: 'harbor', quote: text, occurrence_ref: 'o' }] }, 'ongoing');
    const evidence = g.records.find(r => r.occurrences?.length)!;
    expect(evidence.occurrences![0].inProgressOf).toBe(ev.id);
    expect(evidence.disposition).toBeUndefined();
    expect(decide([home(), rec(2, evidence)])?.disposition).toBe('occurred');
  });
  it('uses a named in-person return even without a location edit, but never a rumor, later departure or private tip', () => {
    const move = (n: number, place: string, account: string) => rec(n, { occurrences: [{
      occurrenceId: 'o' + n, title: 'Travel', account, locations: [place], actors: ['mira'], affected: [], outcome: [], causes: [],
      time: time(now - 12 + n), refPhrases: [], origin: 'gm', visibility: pub,
    }] });
    const back = move(1, 'base', 'Mira returned to North Base.');
    expect(decide([back])?.disposition).toBe('omitted');
    expect(decide([move(1, 'base', 'Mira might have returned to North Base.')])?.disposition).toBe('occurred');
    expect(decide([home(), move(2, 'harbor', 'Mira reached Harbor.')])?.disposition).toBe('occurred');
    const tip = move(1, 'base', 'Mira returned to North Base.');
    tip.occurrences![0].channel = 'direct_message';
    expect(decide([tip])?.disposition).toBe('occurred');
    const rumor = move(1, 'base', 'Mira returned to North Base.');
    rumor.occurrences![0].unverified = true;
    expect(decide([rumor])?.disposition).toBe('occurred');
  });
  it('does not let a weak observation identify or relocate a displaced actor', () => {
    const text = 'The watch sees a pair of shapes in the fog.';
    const g = gate([home()], text, ['mira'], { present: ['mira'],
      occurrences: [{ ...occ('o', 'Shapes', text, { actors: ['mira'], locations: ['harbor'], pack_event_id: ev.id }), channel: 'in_person' }], transitions: [
      { op: 'set', entity_id: 'mira', predicate: 'location', value: 'harbor', occurrence_ref: 'o', quote: text },
    ] });
    const o = g.records.flatMap(r => r.occurrences || [])[0];
    expect(o.actors).not.toContain('mira');
    expect(o.packEventId).toBeUndefined();
    expect(g.present).not.toContain('mira');
    expect(g.records.flatMap(r => r.factsSetOrUnset)).toEqual([]);
  });
  it('does not switch an active guard to another post, but a completed shift unlocks them', () => {
    const shift = (ends: number) => rec(1, { schedules: [{ action: 'set', actors: ['mira'], task: 'Gate watch', place: 'base', starts: now, ends, quote: 'Gate watch' }] });
    expect(decide([shift(due + 5)])?.disposition).toBe('omitted');
    expect(decide([shift(due)])?.disposition).toBe('occurred');
  });
  it('avoids replaying a blocked route through time skip, and respects unrelated events and undo', async () => {
    expect((await interval([home()], due - 1)).records).toHaveLength(0);
    const leap = { decided: new Map([[ev.id, () => decide([])!]]) };
    const past = await interval([home()], T(1, 12), { leap });
    expect(past.records.map(r => r.disposition)).toEqual(['omitted', 'occurred']);
    const history = [home(), ...past.records.map((r, i) => rec(i + 2, r))];
    expect(factAt(reduce(pack, history), 'mira', 'location', { tick: T(1, 12) }).value).toBe('base');
    expect((await interval(history, T(1, 12))).records).toEqual([]);
    expect((await interval([], due)).records[0].disposition).toBe('occurred');
  });
  it('settles a conflict even with a model available, without requesting another judgement or creating an occurrence', async () => {
    const call = vi.fn(() => { throw new Error('unexpected model call'); });
    const r = await interval([home()], due, { port: { runTask: call, generateDraft: call } });
    expect(r.records[0]).toMatchObject({ disposition: 'omitted', factsSetOrUnset: [], eventOccurrenceIds: [] });
    expect(call).not.toHaveBeenCalled();
  });
});
