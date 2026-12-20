import { describe, expect, it } from 'vitest';
import {
  CONTROLLED_UNAVAILABLE_RE,
  TERMINAL_UNAVAILABLE_RE,
  effectiveClassification,
  effectivePendingHard,
  evaluateAllHardErosions,
  evaluateCausalErosion,
  validateSemanticErosions,
} from '../../src/core/domain/causal-erosion';
import { applyRecord, emptyState, reduce } from '../../src/core/domain/reducer';
import {
  adjudicateDefault,
  buildBootstrap,
  focusedLive,
  hardDeadlinesReached,
  nearHard,
  pendingHard,
  upcomingRoute,
} from '../../src/core/domain/schedule';
import { WorldIndex } from '../../src/core/domain/world-query';
import type { CanonPack, LedgerRecord, Occurrence } from '../../src/core/domain/types';
import { baseKey, replay, stateHash } from '../../src/core/runtime/replay';
import { unavailableStatusReason } from '../../src/core/runtime/story-edges';
import type { Interpretation, ManualRecord, SourceEntry } from '../../src/core/runtime/types';
import { load, T } from './helpers';

function makeGenericPack(): CanonPack {
  return {
    schema_version: '2.0.0',
    pack_id: 'v210-generic-fixture',
    pack_version: '1.0.0',
    title: 'Generic Causal Erosion Fixture',
    language: 'zh-CN',
    description: 'Genre-neutral fixture for causal erosion unit tests.',
    calendar: {
      system: 'relative_day',
      origin_label: 'Day 0',
      day_length_minutes: 1440,
      time_zone_label: 'Local',
      notes: 'Synthetic relative timeline.',
    },
    coverage: {
      start: { day: 0, minute: 0 },
      end: { day: 10, minute: 1439 },
      notes: 'Ten-day window.',
    },
    sources: [
      { id: 'src-1', title: 'Fixture Source', locator: 'fixture', kind: 'example', notes: '' },
    ],
    predicates: [
      { id: 'alive', description: 'alive', value_type: 'boolean' },
      { id: 'exists', description: 'exists', value_type: 'boolean' },
      { id: 'status', description: 'status', value_type: 'string' },
      { id: 'condition', description: 'condition', value_type: 'string' },
      { id: 'location', description: 'location', value_type: 'string' },
      { id: 'sealed_pact', description: 'pact signed', value_type: 'boolean' },
      { id: 'investigated', description: 'investigated', value_type: 'boolean' },
    ],
    entities: [
      { id: 'hero-a', name: '林知遥', aliases: ['知遥'], kind: 'person', static_description: 'Core actor A', source_refs: ['src-1'] },
      { id: 'hero-a-alt', name: '夜鸦', aliases: ['黑衣人'], kind: 'person', static_description: 'Same-body alter ego of A', source_refs: ['src-1'] },
      { id: 'hero-a-mind', name: '星影分身', aliases: [], kind: 'person', static_description: 'Linked-mind remote avatar of A', source_refs: ['src-1'] },
      { id: 'hero-b', name: '沈砚', aliases: ['砚'], kind: 'person', static_description: 'Core actor B', source_refs: ['src-1'] },
      { id: 'support-1', name: '守卫甲', aliases: [], kind: 'person', static_description: 'Supporting guard 1', source_refs: ['src-1'] },
      { id: 'support-2', name: '守卫乙', aliases: [], kind: 'person', static_description: 'Supporting guard 2', source_refs: ['src-1'] },
      { id: 'support-3', name: '路人丙', aliases: [], kind: 'person', static_description: 'Bystander C', source_refs: ['src-1'] },
      { id: 'victim-x', name: '先王', aliases: [], kind: 'person', static_description: 'Deceased monarch for funeral test', source_refs: ['src-1'] },
      { id: 'citadel', name: '钟塔议厅', aliases: ['议厅'], kind: 'place', static_description: 'Unique landmark venue', source_refs: ['src-1'] },
      { id: 'harbor-north', name: '北港码头', aliases: [], kind: 'place', static_description: 'Secondary venue 1', source_refs: ['src-1'] },
      { id: 'harbor-south', name: '南港码头', aliases: [], kind: 'place', static_description: 'Secondary venue 2', source_refs: ['src-1'] },
    ],
    initial_state: {
      at: { day: 0, minute: 0 },
      facts: [
        { fact: { entity_id: 'hero-a', predicate: 'alive', value: true }, source_refs: ['src-1'], note: '' },
        { fact: { entity_id: 'hero-b', predicate: 'alive', value: true }, source_refs: ['src-1'], note: '' },
        { fact: { entity_id: 'hero-a', predicate: 'location', value: 'school' }, source_refs: ['src-1'], note: '' },
        { fact: { entity_id: 'citadel', predicate: 'exists', value: true }, source_refs: ['src-1'], note: '' },
        { fact: { entity_id: 'victim-x', predicate: 'alive', value: false }, source_refs: ['src-1'], note: '' },
      ],
    },
    identity_links: [
      { people: ['hero-a', 'hero-a-alt'], mode: 'same_body', secrecy: 'secret', knower_ids: [], note: 'alter ego' },
      { people: ['hero-a', 'hero-a-mind'], mode: 'linked_mind', secrecy: 'secret', knower_ids: [], note: 'remote avatar' },
    ],
    arcs: [
      {
        id: 'arc-1',
        title: 'Main Arc',
        summary: 'Test arc',
        event_ids: [
          'ev-pre-grand',
          'ev-pre-parent',
          'ev-pre-motive',
          'ev-pre-precedes',
          'ev-early-discharge',
          'ev-hard-summit',
          'ev-hard-occurred-req',
          'ev-hard-funeral',
          'ev-hard-multiloc',
          'ev-soft-side',
        ],
      },
    ],
    events: [
      {
        id: 'ev-pre-grand',
        title: '二跳前置：密信起草',
        summary: '起草密信。',
        classification: 'FREE',
        required_description: null,
        when: { earliest: { day: 1, minute: 60 }, latest: { day: 1, minute: 120 }, precision: 'range', label: 'D1 01:00-02:00', basis: 'editorial', notes: '' },
        entity_ids: ['hero-a'],
        location_ids: ['citadel'],
        arc_id: 'arc-1',
        canonical_preconditions: { all: [] },
        outcomes: [],
        canonical_effects: [],
        visibility: { mode: 'public', knower_ids: [] },
        participation: { offer: 'when_relevant', hook: '' },
        source_refs: ['src-1'],
        author_note: '',
      },
      {
        id: 'ev-pre-parent',
        title: '直连前置：密信送达',
        summary: '密信送达议厅。',
        classification: 'SOFT',
        required_description: null,
        when: { earliest: { day: 1, minute: 240 }, latest: { day: 1, minute: 300 }, precision: 'range', label: 'D1 04:00-05:00', basis: 'editorial', notes: '' },
        entity_ids: ['hero-a'],
        location_ids: ['citadel'],
        arc_id: 'arc-1',
        canonical_preconditions: { all: [] },
        outcomes: [],
        canonical_effects: [],
        visibility: { mode: 'public', knower_ids: [] },
        participation: { offer: 'when_relevant', hook: '' },
        source_refs: ['src-1'],
        author_note: '',
      },
      {
        id: 'ev-pre-motive',
        title: '动机前置：公开挑衅',
        summary: '引发双方对峙。',
        classification: 'FREE',
        required_description: null,
        when: { earliest: { day: 1, minute: 360 }, latest: { day: 1, minute: 420 }, precision: 'range', label: 'D1 06:00-07:00', basis: 'editorial', notes: '' },
        entity_ids: ['hero-b'],
        location_ids: ['citadel'],
        arc_id: 'arc-1',
        canonical_preconditions: { all: [] },
        outcomes: [],
        canonical_effects: [],
        visibility: { mode: 'public', knower_ids: [] },
        participation: { offer: 'when_relevant', hook: '' },
        source_refs: ['src-1'],
        author_note: '',
      },
      {
        id: 'ev-pre-precedes',
        title: '纯时序前置：晨钟敲响',
        summary: '普通晨钟。',
        classification: 'FREE',
        required_description: null,
        when: { earliest: { day: 1, minute: 480 }, latest: { day: 1, minute: 500 }, precision: 'range', label: 'D1 08:00-08:20', basis: 'editorial', notes: '' },
        entity_ids: ['support-1'],
        location_ids: ['citadel'],
        arc_id: 'arc-1',
        canonical_preconditions: { all: [] },
        outcomes: [],
        canonical_effects: [],
        visibility: { mode: 'public', knower_ids: [] },
        participation: { offer: 'when_relevant', hook: '' },
        source_refs: ['src-1'],
        author_note: '',
      },
      {
        id: 'ev-early-discharge',
        title: '短暂休养结束',
        summary: '窗口结束前出院恢复。',
        classification: 'FREE',
        required_description: null,
        when: { earliest: { day: 2, minute: 10 }, latest: { day: 2, minute: 30 }, precision: 'range', label: 'D2 00:10-00:30', basis: 'editorial', notes: '' },
        entity_ids: ['hero-a'],
        location_ids: ['citadel'],
        arc_id: 'arc-1',
        canonical_preconditions: { all: [] },
        outcomes: [],
        canonical_effects: [],
        visibility: { mode: 'public', knower_ids: [] },
        participation: { offer: 'when_relevant', hook: '' },
        source_refs: ['src-1'],
        author_note: '',
      },
      {
        id: 'ev-hard-summit',
        title: '钟塔议厅缔约',
        summary: '林知遥与沈砚在钟塔议厅签署协议。',
        classification: 'HARD',
        required_description: '林知遥与沈砚在钟塔议厅完成缔约。',
        when: { earliest: { day: 2, minute: 0 }, latest: { day: 2, minute: 720 }, precision: 'range', label: 'D2 00:00-12:00', basis: 'editorial', notes: '12-hour window' },
        entity_ids: ['hero-a', 'hero-b', 'support-1', 'support-2', 'support-3'],
        location_ids: ['citadel'],
        cast: [
          { entity_id: 'hero-a', at: { day: 2, minute: 0 }, role: '主谈代表' },
          { entity_id: 'hero-b', at: { day: 2, minute: 0 }, role: '盟约签署人' },
          { entity_id: 'support-3', at: { day: 2, minute: 0 }, role: '路人旁观者' },
        ],
        arc_id: 'arc-1',
        canonical_preconditions: {
          all: [
            { fact: { entity_id: 'hero-a', predicate: 'location', value: 'school' } },
            { fact: { entity_id: 'hero-a', predicate: 'alive', value: true } },
            { fact: { entity_id: 'hero-b', predicate: 'alive', value: true } },
            { not: { occurred: 'ev-pre-precedes' } },
          ],
        },
        outcomes: [{ entity_id: 'hero-a', predicate: 'sealed_pact', value: true }],
        canonical_effects: [
          { op: 'set', fact: { entity_id: 'hero-a', predicate: 'sealed_pact', value: true }, until: 'lasting' },
        ],
        visibility: { mode: 'public', knower_ids: [] },
        participation: { offer: 'when_relevant', hook: '' },
        source_refs: ['src-1'],
        author_note: '',
      },
      {
        id: 'ev-hard-occurred-req',
        title: '续约仪式',
        summary: '依赖钟塔议厅缔约发生的续约。',
        classification: 'HARD',
        required_description: '必须承接前置密信送达。',
        when: { earliest: { day: 3, minute: 0 }, latest: { day: 3, minute: 360 }, precision: 'range', label: 'D3 00:00-06:00', basis: 'editorial', notes: '' },
        entity_ids: ['hero-a'],
        location_ids: ['citadel'],
        arc_id: 'arc-1',
        canonical_preconditions: {
          all: [{ occurred: 'ev-pre-parent' }],
        },
        outcomes: [{ entity_id: 'hero-a', predicate: 'sealed_pact', value: true }],
        canonical_effects: [
          { op: 'set', fact: { entity_id: 'hero-a', predicate: 'sealed_pact', value: true }, until: 'lasting' },
        ],
        visibility: { mode: 'public', knower_ids: [] },
        participation: { offer: 'when_relevant', hook: '' },
        source_refs: ['src-1'],
        author_note: '',
      },
      {
        id: 'ev-hard-funeral',
        title: '先王葬礼与遗迹勘察',
        summary: '在先王已逝前提下举行的公开葬礼。',
        classification: 'HARD',
        required_description: '林知遥主持先王葬礼并勘察废墟。',
        when: { earliest: { day: 4, minute: 0 }, latest: { day: 4, minute: 360 }, precision: 'range', label: 'D4 00:00-06:00', basis: 'editorial', notes: '' },
        entity_ids: ['hero-a', 'victim-x'],
        location_ids: ['harbor-north', 'harbor-south'],
        arc_id: 'arc-1',
        canonical_preconditions: {
          all: [
            { fact: { entity_id: 'victim-x', predicate: 'alive', value: false } },
            { fact: { entity_id: 'harbor-north', predicate: 'exists', value: false } },
          ],
        },
        outcomes: [{ entity_id: 'hero-a', predicate: 'investigated', value: true }],
        canonical_effects: [
          { op: 'set', fact: { entity_id: 'hero-a', predicate: 'investigated', value: true }, until: 'lasting' },
        ],
        visibility: { mode: 'public', knower_ids: [] },
        participation: { offer: 'when_relevant', hook: '' },
        source_refs: ['src-1'],
        author_note: '',
      },
      {
        id: 'ev-hard-multiloc',
        title: '双港巡查',
        summary: '在两个备用港口之一完成巡查。',
        classification: 'HARD',
        required_description: '林知遥完成港口巡查。',
        when: { earliest: { day: 5, minute: 0 }, latest: { day: 5, minute: 360 }, precision: 'range', label: 'D5 00:00-06:00', basis: 'editorial', notes: '' },
        entity_ids: ['hero-a'],
        location_ids: ['harbor-north', 'harbor-south'],
        arc_id: 'arc-1',
        canonical_preconditions: { all: [] },
        outcomes: [{ entity_id: 'hero-a', predicate: 'investigated', value: true }],
        canonical_effects: [
          { op: 'set', fact: { entity_id: 'hero-a', predicate: 'investigated', value: true }, until: 'lasting' },
        ],
        visibility: { mode: 'public', knower_ids: [] },
        participation: { offer: 'when_relevant', hook: '' },
        source_refs: ['src-1'],
        author_note: '',
      },
      {
        id: 'ev-soft-side',
        title: '港口集市',
        summary: '普通软事件。',
        classification: 'SOFT',
        required_description: null,
        when: { earliest: { day: 2, minute: 60 }, latest: { day: 2, minute: 180 }, precision: 'range', label: 'D2 01:00-03:00', basis: 'editorial', notes: '' },
        entity_ids: ['support-1'],
        location_ids: ['harbor-north'],
        arc_id: 'arc-1',
        canonical_preconditions: { all: [] },
        outcomes: [],
        canonical_effects: [],
        visibility: { mode: 'public', knower_ids: [] },
        participation: { offer: 'when_relevant', hook: '' },
        source_refs: ['src-1'],
        author_note: '',
      },
    ],
    edges: [
      { id: 'e-grand-parent', from: 'ev-pre-grand', to: 'ev-pre-parent', relation: 'enables', basis: 'editorial', source_refs: ['src-1'], note: 'Drafting enables delivery.' },
      { id: 'e-parent-summit', from: 'ev-pre-parent', to: 'ev-hard-summit', relation: 'enables', basis: 'editorial', source_refs: ['src-1'], note: 'Delivery enables the summit.' },
      { id: 'e-motive-summit', from: 'ev-pre-motive', to: 'ev-hard-summit', relation: 'motivates', basis: 'editorial', source_refs: ['src-1'], note: 'Provocation motivates confrontation.' },
      { id: 'e-prec-summit', from: 'ev-pre-precedes', to: 'ev-hard-summit', relation: 'precedes', basis: 'editorial', source_refs: ['src-1'], note: 'Pure chronological ordering.' },
    ],
    combat: { none: 'No combat rules needed for pure causal erosion tests.' },
  };
}

let recCounter = 0;
function makeRecord(patch: Partial<LedgerRecord> & { sequence: number; tick?: number }): LedgerRecord {
  const tick = patch.tick ?? T(1, 12);
  return {
    recordId: `rec-${++recCounter}`,
    commitId: 'c1',
    branchId: 'main',
    kind: 'world_event',
    storyTime: { lo: tick, hi: tick, precision: 'minute' },
    sourceRefs: [],
    factsSetOrUnset: [],
    eventOccurrenceIds: [],
    visibility: { mode: 'public', knower_ids: [] },
    summary: 'test record',
    evidenceKind: 'direct',
    ...patch,
  };
}

function makeOcc(id: string, patch: Partial<Occurrence> = {}): Occurrence {
  return {
    occurrenceId: id,
    title: `Event ${id}`,
    account: `Account ${id}`,
    actors: ['hero-a'],
    affected: [],
    locations: ['citadel'],
    time: { lo: T(1, 12), hi: T(1, 12), precision: 'minute' },
    outcome: [],
    causes: [],
    refPhrases: [],
    origin: 'player',
    visibility: { mode: 'public', knower_ids: [] },
    ...patch,
  };
}

function baseState() {
  const L = load(makeGenericPack());
  const boot = buildBootstrap(L, T(1, 0)).records;
  const recs = boot.map((r, i) => ({ ...r, sequence: i + 1, branchId: 'main', commitId: 'boot' }) as LedgerRecord);
  return { L, boot, s: reduce(L, recs) };
}

describe('v2.1.0 cross-genre unavailability vocabulary & story-edges reuse', () => {
  it('matches cross-genre terminal and controlled vocabularies without false positives', () => {
    for (const term of ['死亡', '已死', '魂飞魄散', '摧毁', '坍塌', '报废', 'dead', 'executed', 'destroyed', 'obliterated']) {
      expect(TERMINAL_UNAVAILABLE_RE.test(term)).toBe(true);
      expect(unavailableStatusReason(term)).toBeTruthy();
    }
    for (const term of ['失踪', '昏迷', '被捕入狱', '封印', '流放', 'missing', 'imprisoned', 'sealed', 'exiled']) {
      expect(CONTROLLED_UNAVAILABLE_RE.test(term)).toBe(true);
      expect(unavailableStatusReason(term)).toBeTruthy();
    }
    for (const ok of ['健康', '轻伤', '疲惫', '正常', 'alive', 'undead', 'active']) {
      expect(TERMINAL_UNAVAILABLE_RE.test(ok)).toBe(false);
      expect(CONTROLLED_UNAVAILABLE_RE.test(ok)).toBe(false);
      expect(unavailableStatusReason(ok)).toBeUndefined();
    }
  });
});

describe('v2.1.0 Layer 1 anti-false-positive guardrails (防误触)', () => {
  it('ignores 30-minute coma and half-window recovery ending at c.lo+10m before checkTick = c.hi', () => {
    const { L, s } = baseState();
    // 30-minute coma fact starting at D2 00:00 (ends D2 00:30, well before c.hi = D2 12:00)
    applyRecord(s, makeRecord({
      sequence: 100,
      tick: T(2, 0),
      factsSetOrUnset: [{ op: 'set', entity_id: 'hero-a', predicate: 'status', value: '重伤昏迷', until: { minutes: 30 } }],
    }));
    // Combat status ending at c.lo + 10m (D2 00:10) on hero-b
    applyRecord(s, makeRecord({
      sequence: 101,
      tick: T(2, 0),
      statuses: [{ entity: 'hero-b', text: '昏迷', until: { minutes: 10 }, source: 'play' }],
    }));
    // Combat status lasting until an event whose window ends at D2 00:30 (< c.hi = D2 12:00)
    applyRecord(s, makeRecord({
      sequence: 102,
      tick: T(1, 22),
      statuses: [{ entity: 'hero-a', text: '失能', until: { event: 'ev-early-discharge' }, source: 'play' }],
    }));

    const rep = evaluateCausalErosion(L, s, 'ev-hard-summit', 'causal', T(2, 0));
    expect(rep.effective).toBe('HARD');
    expect(rep.tier).toBe('intact');
    expect(rep.score).toBe(0);
    expect(rep.layer1Reasons).toEqual([]);
  });

  it('never erodes due to mutable fluent mismatch (location=home vs precondition location=school)', () => {
    const { L, s } = baseState();
    applyRecord(s, makeRecord({
      sequence: 100,
      tick: T(1, 15),
      factsSetOrUnset: [{ op: 'set', entity_id: 'hero-a', predicate: 'location', value: 'home', until: 'lasting' }],
    }));
    const rep = evaluateCausalErosion(L, s, 'ev-hard-summit', 'causal', T(1, 16));
    expect(rep.effective).toBe('HARD');
    expect(rep.tier).toBe('intact');
    expect(rep.score).toBe(0);
  });

  it('caps supporting cast unavailability (single or multiple + bystander cast) at +1 (stays HARD)', () => {
    const { L, s } = baseState();
    applyRecord(s, makeRecord({
      sequence: 100,
      tick: T(1, 12),
      factsSetOrUnset: [
        { op: 'set', entity_id: 'support-1', predicate: 'alive', value: false, until: 'lasting' },
        { op: 'set', entity_id: 'support-2', predicate: 'status', value: '被捕入狱', until: 'lasting' },
        { op: 'set', entity_id: 'support-3', predicate: 'alive', value: false, until: 'lasting' },
      ],
    }));
    const rep = evaluateCausalErosion(L, s, 'ev-hard-summit', 'causal', T(1, 13));
    expect(rep.score).toBe(1);
    expect(rep.tier).toBe('intact');
    expect(rep.effective).toBe('HARD');
    expect(rep.layer1Terminal).toBe(false);
  });

  it('protects reflexive preconditions requiring alive=false or exists=false (funeral / ruins)', () => {
    const { L, s } = baseState();
    applyRecord(s, makeRecord({
      sequence: 100,
      tick: T(1, 12),
      factsSetOrUnset: [
        { op: 'set', entity_id: 'victim-x', predicate: 'alive', value: false, until: 'lasting' },
        { op: 'set', entity_id: 'harbor-north', predicate: 'exists', value: false, until: 'lasting' },
      ],
    }));
    const rep = evaluateCausalErosion(L, s, 'ev-hard-funeral', 'causal', T(1, 13));
    expect(rep.effective).toBe('HARD');
    expect(rep.tier).toBe('intact');
    expect(rep.score).toBe(0);
    expect(rep.layer1Terminal).toBe(false);
  });

  it('ignores precedes edges, negated occurred, non-unique locations, and caps 2-hop enables / motivates diverged at +1', () => {
    const { L, s } = baseState();
    // precedes edge omitted + negated { not: { occurred: 'ev-pre-precedes' } } -> 0
    applyRecord(s, makeRecord({
      sequence: 100,
      tick: T(1, 9),
      kind: 'canon_disposition',
      packEventId: 'ev-pre-precedes',
      disposition: 'omitted',
    }));
    expect(evaluateCausalErosion(L, s, 'ev-hard-summit', 'causal').score).toBe(0);

    // 2-hop enables omitted alone -> +1 -> still intact/HARD
    applyRecord(s, makeRecord({
      sequence: 101,
      tick: T(1, 3),
      kind: 'canon_disposition',
      packEventId: 'ev-pre-grand',
      disposition: 'omitted',
    }));
    const rep2hop = evaluateCausalErosion(L, s, 'ev-hard-summit', 'causal');
    expect(rep2hop.score).toBe(1);
    expect(rep2hop.effective).toBe('HARD');

    // Non-unique location (harbor-north destroyed while harbor-south exists) -> 0 on ev-hard-multiloc
    applyRecord(s, makeRecord({
      sequence: 102,
      tick: T(1, 10),
      factsSetOrUnset: [{ op: 'set', entity_id: 'harbor-north', predicate: 'exists', value: false, until: 'lasting' }],
    }));
    expect(evaluateCausalErosion(L, s, 'ev-hard-multiloc', 'causal').effective).toBe('HARD');
  });

  it('strict policy and single-event lock_hard override keep HARD intact even under terminal death', () => {
    const { L, s } = baseState();
    applyRecord(s, makeRecord({
      sequence: 100,
      tick: T(1, 12),
      factsSetOrUnset: [{ op: 'set', entity_id: 'hero-a', predicate: 'alive', value: false, until: 'lasting' }],
    }));

    const strictRep = evaluateCausalErosion(L, s, 'ev-hard-summit', 'strict');
    expect(strictRep.effective).toBe('HARD');
    expect(strictRep.tier).toBe('intact');

    // Without lock_hard under causal, it is severed/FREE
    expect(effectiveClassification(L, s, 'ev-hard-summit', 'causal')).toBe('FREE');

    // With lock_hard override, causal keeps HARD
    applyRecord(s, makeRecord({
      sequence: 101,
      kind: 'causal_erosion',
      causalErosions: [{ eventId: 'ev-hard-summit', mode: 'override', override: 'lock_hard', reason: '关键主线锁定', source: 'ui' }],
    }));
    const lockedRep = evaluateCausalErosion(L, s, 'ev-hard-summit', 'causal');
    expect(lockedRep.effective).toBe('HARD');
    expect(lockedRep.tier).toBe('intact');
    expect(lockedRep.override).toBe('lock_hard');

    // Clearing override with 'auto' restores causal erosion and removes empty entry
    applyRecord(s, makeRecord({
      sequence: 102,
      kind: 'causal_erosion',
      causalErosions: [{ eventId: 'ev-hard-summit', mode: 'override', override: 'auto', reason: '恢复自动', source: 'ui' }],
    }));
    expect(s.causalErosions.has('ev-hard-summit')).toBe(false);
    expect(effectiveClassification(L, s, 'ev-hard-summit', 'causal')).toBe('FREE');
  });
});

describe('v2.1.0 Layer 1 anti-false-negative detection (防漏触)', () => {
  it('single core character arrested/imprisoned through checkTick -> weakened (SOFT); all core characters controlled -> severed (FREE)', () => {
    const { L, s } = baseState();
    applyRecord(s, makeRecord({
      sequence: 100,
      tick: T(1, 18),
      factsSetOrUnset: [{ op: 'set', entity_id: 'hero-a', predicate: 'status', value: '被捕入狱', until: 'lasting' }],
    }));
    const oneRep = evaluateCausalErosion(L, s, 'ev-hard-summit', 'causal', T(1, 19));
    expect(oneRep.score).toBe(2);
    expect(oneRep.tier).toBe('weakened');
    expect(oneRep.effective).toBe('SOFT');
    expect(oneRep.layer1Terminal).toBe(false);

    // Second (all) core character sealed via combat status lasting past c.hi -> +4 -> severed (FREE)
    applyRecord(s, makeRecord({
      sequence: 101,
      tick: T(1, 19),
      statuses: [{ entity: 'hero-b', text: '被封印', until: 'lasting', source: 'play' }],
    }));
    const allRep = evaluateCausalErosion(L, s, 'ev-hard-summit', 'causal', T(1, 20));
    expect(allRep.score).toBe(4);
    expect(allRep.tier).toBe('severed');
    expect(allRep.effective).toBe('FREE');
    expect(allRep.layer1Terminal).toBe(false);
  });

  it('core death, unique location destruction, and conjunctive occurred=omitted all yield severed (FREE) with layer1Terminal=true', () => {
    // 1. Core death
    {
      const { L, s } = baseState();
      applyRecord(s, makeRecord({
        sequence: 100,
        factsSetOrUnset: [{ op: 'set', entity_id: 'hero-b', predicate: 'alive', value: false, until: 'lasting' }],
      }));
      const rep = evaluateCausalErosion(L, s, 'ev-hard-summit', 'causal');
      expect(rep.effective).toBe('FREE');
      expect(rep.tier).toBe('severed');
      expect(rep.layer1Terminal).toBe(true);
    }

    // 2. Unique location destroyed
    {
      const { L, s } = baseState();
      applyRecord(s, makeRecord({
        sequence: 100,
        factsSetOrUnset: [{ op: 'set', entity_id: 'citadel', predicate: 'status', value: '炸毁坍塌', until: 'lasting' }],
      }));
      const rep = evaluateCausalErosion(L, s, 'ev-hard-summit', 'causal');
      expect(rep.effective).toBe('FREE');
      expect(rep.tier).toBe('severed');
      expect(rep.layer1Terminal).toBe(true);
    }

    // 3. Conjunctive { occurred: U } with U omitted
    {
      const { L, s } = baseState();
      applyRecord(s, makeRecord({
        sequence: 100,
        kind: 'canon_disposition',
        packEventId: 'ev-pre-parent',
        disposition: 'omitted',
      }));
      const rep = evaluateCausalErosion(L, s, 'ev-hard-occurred-req', 'causal');
      expect(rep.effective).toBe('FREE');
      expect(rep.tier).toBe('severed');
      expect(rep.layer1Terminal).toBe(true);
    }
  });

  it('scores direct enables omitted (+3 -> SOFT), enables diverged (+2 -> SOFT), motivates omitted (+2 -> SOFT)', () => {
    // direct enables omitted (+3)
    {
      const { L, s } = baseState();
      applyRecord(s, makeRecord({ sequence: 100, kind: 'canon_disposition', packEventId: 'ev-pre-parent', disposition: 'omitted' }));
      const rep = evaluateCausalErosion(L, s, 'ev-hard-summit', 'causal');
      expect(rep.score).toBe(3);
      expect(rep.tier).toBe('weakened');
      expect(rep.effective).toBe('SOFT');
    }
    // direct enables diverged (+2)
    {
      const { L, s } = baseState();
      applyRecord(s, makeRecord({ sequence: 100, kind: 'canon_disposition', packEventId: 'ev-pre-parent', disposition: 'diverged' }));
      const rep = evaluateCausalErosion(L, s, 'ev-hard-summit', 'causal');
      expect(rep.score).toBe(2);
      expect(rep.tier).toBe('weakened');
      expect(rep.effective).toBe('SOFT');
    }
    // direct motivates omitted (+2)
    {
      const { L, s } = baseState();
      applyRecord(s, makeRecord({ sequence: 100, kind: 'canon_disposition', packEventId: 'ev-pre-motive', disposition: 'omitted' }));
      const rep = evaluateCausalErosion(L, s, 'ev-hard-summit', 'causal');
      expect(rep.score).toBe(2);
      expect(rep.tier).toBe('weakened');
      expect(rep.effective).toBe('SOFT');
    }
  });

  it('propagates same_body alter-ego death/arrest via M15 bodyClusterOf without conflating linked_mind', () => {
    const { L, s } = baseState();
    // linked_mind peer dying does NOT affect hero-a's physical body
    applyRecord(s, makeRecord({
      sequence: 100,
      factsSetOrUnset: [{ op: 'set', entity_id: 'hero-a-mind', predicate: 'alive', value: false, until: 'lasting' }],
    }));
    expect(evaluateCausalErosion(L, s, 'ev-hard-summit', 'causal').effective).toBe('HARD');

    // same_body alter-ego arrested -> hero-a controlled -> SOFT (+2)
    applyRecord(s, makeRecord({
      sequence: 101,
      factsSetOrUnset: [{ op: 'set', entity_id: 'hero-a-alt', predicate: 'status', value: '羁押', until: 'lasting' }],
    }));
    const repArrest = evaluateCausalErosion(L, s, 'ev-hard-summit', 'causal');
    expect(repArrest.effective).toBe('SOFT');
    expect(repArrest.tier).toBe('weakened');

    // same_body alter-ego killed -> hero-a terminal -> FREE (+4, layer1Terminal=true)
    applyRecord(s, makeRecord({
      sequence: 102,
      factsSetOrUnset: [{ op: 'set', entity_id: 'hero-a-alt', predicate: 'alive', value: false, until: 'lasting' }],
    }));
    const repDead = evaluateCausalErosion(L, s, 'ev-hard-summit', 'causal');
    expect(repDead.effective).toBe('FREE');
    expect(repDead.layer1Terminal).toBe(true);
  });
});

describe('v2.1.0 Layer 2 semantic erosion validation & restoration', () => {
  it('rejects hallucinated citations, unverified rumors, undated backstory, bootstrap, settled/non-HARD events, and invalid restores', () => {
    const { L, s } = baseState();
    applyRecord(s, makeRecord({
      sequence: 100,
      occurrences: [
        makeOcc('occ-rumor', { unverified: true }),
        makeOcc('occ-undated', { undated: true }),
        makeOcc('occ-boot', { origin: 'bootstrap' }),
        makeOcc('occ-valid', { origin: 'player' }),
      ],
    }));
    // Settle ev-hard-multiloc so it's no longer pending
    applyRecord(s, makeRecord({
      sequence: 101,
      kind: 'canon_disposition',
      packEventId: 'ev-hard-multiloc',
      disposition: 'occurred',
    }));

    const res = validateSemanticErosions(L, s, [
      { event_id: 'non-existent', status: 'severed', cited_occurrence_ids: ['occ-valid'], reason: 'fake event' },
      { event_id: 'ev-soft-side', status: 'severed', cited_occurrence_ids: ['occ-valid'], reason: 'not HARD' },
      { event_id: 'ev-hard-multiloc', status: 'severed', cited_occurrence_ids: ['occ-valid'], reason: 'already settled' },
      { event_id: 'ev-hard-summit', status: 'weakened', cited_occurrence_ids: [], reason: 'empty cites' },
      { event_id: 'ev-hard-occurred-req', status: 'weakened', cited_occurrence_ids: ['occ-fabricated'], reason: 'fabricated occId' },
      { event_id: 'ev-hard-funeral', status: 'weakened', cited_occurrence_ids: ['occ-rumor'], reason: 'rumor' },
    ]);
    expect(res.accepted).toHaveLength(0);
    expect(res.rejected).toHaveLength(6);

    const res2 = validateSemanticErosions(L, s, [
      { event_id: 'ev-hard-summit', status: 'weakened', cited_occurrence_ids: ['occ-undated'], reason: 'undated' },
      { event_id: 'ev-hard-occurred-req', status: 'weakened', cited_occurrence_ids: ['occ-boot'], reason: 'bootstrap' },
      { event_id: 'ev-hard-funeral', status: 'restored', cited_occurrence_ids: ['occ-valid'], reason: 'no prior semantic' },
    ]);
    expect(res2.accepted).toHaveLength(0);
    expect(res2.rejected).toHaveLength(3);
  });

  it('restores prior semantic erosion with newer verified occurrence, but cannot overturn layer1Terminal death', () => {
    const { L, s } = baseState();
    applyRecord(s, makeRecord({
      sequence: 100,
      occurrences: [makeOcc('occ-break', { title: '盟约破裂' })],
    }));

    const v1 = validateSemanticErosions(L, s, [
      { event_id: 'ev-hard-summit', status: 'severed', cited_occurrence_ids: ['occ-break'], reason: '双方彻底决裂' },
    ]);
    expect(v1.accepted).toHaveLength(1);
    applyRecord(s, makeRecord({ sequence: 101, kind: 'causal_erosion', causalErosions: v1.accepted }));
    expect(evaluateCausalErosion(L, s, 'ev-hard-summit', 'causal').effective).toBe('FREE');

    // Stale citation (seq 100 <= prior semantic seq 101) must be rejected for restored
    const vStale = validateSemanticErosions(L, s, [
      { event_id: 'ev-hard-summit', status: 'restored', cited_occurrence_ids: ['occ-break'], reason: '旧事件重试' },
    ]);
    expect(vStale.accepted).toHaveLength(0);
    expect(vStale.rejected).toHaveLength(1);

    // Newer verified occurrence (seq 102 > 101) restores back to HARD
    applyRecord(s, makeRecord({
      sequence: 102,
      occurrences: [makeOcc('occ-reconcile', { title: '重新议和' })],
    }));
    const vRestore = validateSemanticErosions(L, s, [
      { event_id: 'ev-hard-summit', status: 'restored', cited_occurrence_ids: ['occ-reconcile'], reason: '双方重归于好' },
    ]);
    expect(vRestore.accepted).toHaveLength(1);
    applyRecord(s, makeRecord({ sequence: 103, kind: 'causal_erosion', causalErosions: vRestore.accepted }));
    expect(evaluateCausalErosion(L, s, 'ev-hard-summit', 'causal').effective).toBe('HARD');

    // Now test that restored CANNOT overturn Layer 1 terminal death
    const { L: L2, s: s2 } = baseState();
    applyRecord(s2, makeRecord({
      sequence: 100,
      occurrences: [makeOcc('occ-1')],
      factsSetOrUnset: [{ op: 'set', entity_id: 'hero-a', predicate: 'alive', value: false, until: 'lasting' }],
    }));
    const sev = validateSemanticErosions(L2, s2, [
      { event_id: 'ev-hard-summit', status: 'severed', cited_occurrence_ids: ['occ-1'], reason: '主角身亡' },
    ]);
    applyRecord(s2, makeRecord({ sequence: 101, kind: 'causal_erosion', causalErosions: sev.accepted }));
    applyRecord(s2, makeRecord({ sequence: 102, occurrences: [makeOcc('occ-2')] }));
    const resTry = validateSemanticErosions(L2, s2, [
      { event_id: 'ev-hard-summit', status: 'restored', cited_occurrence_ids: ['occ-2'], reason: '试图替代' },
    ]);
    applyRecord(s2, makeRecord({ sequence: 103, kind: 'causal_erosion', causalErosions: resTry.accepted }));
    const rep = evaluateCausalErosion(L2, s2, 'ev-hard-summit', 'causal');
    expect(rep.layer1Terminal).toBe(true);
    expect(rep.effective).toBe('FREE');
    expect(rep.tier).toBe('severed');
  });
});

describe('v2.1.0 sandbox policy, schedule integration & WorldIndex.canonStatus', () => {
  it('sandbox downgrades all unsettled non-locked HARD anchors to FREE (never SOFT), respecting lock_hard and soft overrides', () => {
    const { L, s } = baseState();
    applyRecord(s, makeRecord({
      sequence: 100,
      kind: 'causal_erosion',
      causalErosions: [
        { eventId: 'ev-hard-occurred-req', mode: 'override', override: 'lock_hard', reason: 'lock', source: 'ui' },
        { eventId: 'ev-hard-funeral', mode: 'override', override: 'soft', reason: 'soft', source: 'ui' },
      ],
    }));

    const rSummit = evaluateCausalErosion(L, s, 'ev-hard-summit', 'sandbox');
    expect(rSummit.effective).toBe('FREE');
    expect(rSummit.tier).toBe('severed');
    expect(rSummit.policyDowngraded).toBe(true);

    const rLocked = evaluateCausalErosion(L, s, 'ev-hard-occurred-req', 'sandbox');
    expect(rLocked.effective).toBe('HARD');
    expect(rLocked.policyDowngraded).toBe(false);

    const rSoft = evaluateCausalErosion(L, s, 'ev-hard-funeral', 'sandbox');
    expect(rSoft.effective).toBe('SOFT');
    expect(rSoft.policyDowngraded).toBe(false);

    // effectivePendingHard / pendingHard under sandbox only keeps lock_hard
    expect(effectivePendingHard(L, s, 'sandbox').map((c) => c.event.id)).toEqual(['ev-hard-occurred-req']);
    expect(pendingHard(L, s, 'sandbox').map((c) => c.event.id)).toEqual(['ev-hard-occurred-req']);
    expect(nearHard(pendingHard(L, s, 'sandbox'), T(1, 0), 'sandbox').map((c) => c.event.id)).toEqual(['ev-hard-occurred-req']);

    // evaluateAllHardErosions includes all 4 original HARD events
    const all = evaluateAllHardErosions(L, s, 'sandbox');
    expect([...all.keys()].sort()).toEqual(['ev-hard-funeral', 'ev-hard-multiloc', 'ev-hard-occurred-req', 'ev-hard-summit']);
  });

  it('wires policy through hardDeadlinesReached, adjudicateDefault, focusedLive, upcomingRoute, and WorldIndex.canonStatus', () => {
    const { L, s } = baseState();
    // Kill hero-a -> ev-hard-summit becomes FREE under causal, stays HARD under strict
    applyRecord(s, makeRecord({
      sequence: 100,
      factsSetOrUnset: [{ op: 'set', entity_id: 'hero-a', predicate: 'alive', value: false, until: 'lasting' }],
    }));

    expect(hardDeadlinesReached(L, s, T(2, 13), 'causal').map((c) => c.event.id)).not.toContain('ev-hard-summit');
    expect(hardDeadlinesReached(L, s, T(2, 13), 'strict').map((c) => c.event.id)).toContain('ev-hard-summit');

    const ev = L.events.get('ev-hard-summit')!;
    const cand = { event: ev, lo: T(2, 0), hi: T(2, 12) };
    const when = { lo: T(2, 0), hi: T(2, 12), precision: 'range' as const };
    const adjCausal = adjudicateDefault(L, s, cand, when, 'offscreen', 'causal');
    expect(adjCausal.mode).toBe('deterministic');
    expect(adjCausal.record?.disposition).toBe('omitted');

    const adjStrict = adjudicateDefault(L, s, cand, when, 'offscreen', 'strict');
    expect(adjStrict.mode).toBe('needs_model');

    // Tier distinction in adjudicateDefault: HARD->SOFT returns needs_model, HARD->FREE returns deterministic omitted
    const { L: L3, s: s3 } = baseState();
    applyRecord(s3, makeRecord({
      sequence: 100,
      factsSetOrUnset: [
        { op: 'set', entity_id: 'hero-a', predicate: 'location', value: 'home', until: 'lasting' },
        { op: 'set', entity_id: 'hero-a', predicate: 'status', value: '被捕入狱', until: 'lasting' },
      ],
    }));
    expect(effectiveClassification(L3, s3, 'ev-hard-summit', 'causal')).toBe('SOFT');
    const adjWeakened = adjudicateDefault(L3, s3, cand, when, 'offscreen', 'causal');
    expect(adjWeakened.precondition).toBe('FALSE');
    expect(adjWeakened.mode).toBe('needs_model');

    const adjSandboxFree = adjudicateDefault(L3, s3, cand, when, 'offscreen', 'sandbox');
    expect(adjSandboxFree.precondition).toBe('FALSE');
    expect(adjSandboxFree.mode).toBe('deterministic');
    expect(adjSandboxFree.record?.disposition).toBe('omitted');

    // Under sandbox, an original HARD event with satisfied preconditions appears in focusedLive / upcomingRoute
    const { L: L2, s: s2 } = baseState();
    expect(focusedLive(L2, s2, ['ev-hard-summit'], T(1, 12), 24 * 60, 'strict')).toHaveLength(0);
    expect(focusedLive(L2, s2, ['ev-hard-summit'], T(1, 12), 24 * 60, 'sandbox').map((x) => x.event.id)).toEqual(['ev-hard-summit']);
    expect(upcomingRoute(L2, s2, T(1, 12), 24 * 60, 6, 'sandbox').map((x) => x.event.id)).toContain('ev-hard-summit');

    // WorldIndex.canonStatus returns effective classification + originalClassification + erosion report
    const idx = new WorldIndex(L, s);
    const stCausal = idx.canonStatus('ev-hard-summit', T(1, 12), 'causal')!;
    expect(stCausal.classification).toBe('FREE');
    expect(stCausal.originalClassification).toBe('HARD');
    expect(stCausal.erosion?.tier).toBe('severed');

    const stStrict = idx.canonStatus('ev-hard-summit', T(1, 12), 'strict')!;
    expect(stStrict.classification).toBe('HARD');
    expect(stStrict.originalClassification).toBe('HARD');
    expect(stStrict.erosion?.tier).toBe('intact');
  });
});

describe('v2.1.0 zero-drift stateHash & 100% deterministic ManualRecord rollback', () => {
  it('preserves zero-drift stateHash when causalErosions is empty or cleared back to empty', () => {
    const { L, s } = baseState();
    const hBefore = stateHash(s);

    // Clone without causalErosions -> identical hash
    const sClean = emptyState(L);
    for (const r of s.records) applyRecord(sClean, r);
    expect(stateHash(sClean)).toBe(hBefore);

    // Adding an override changes stateHash
    applyRecord(s, makeRecord({
      sequence: 200,
      kind: 'causal_erosion',
      causalErosions: [{ eventId: 'ev-hard-summit', mode: 'override', override: 'soft', reason: '降权', source: 'ui' }],
    }));
    const hWithOverride = stateHash(s);
    expect(hWithOverride).not.toBe(hBefore);

    // Clearing the override back to 'auto' deletes the map entry and restores exact original stateHash (0 drift)
    applyRecord(s, makeRecord({
      sequence: 201,
      kind: 'causal_erosion',
      causalErosions: [{ eventId: 'ev-hard-summit', mode: 'override', override: 'auto', reason: '恢复', source: 'ui' }],
    }));
    expect(s.causalErosions.size).toBe(0);
    expect(stateHash(s)).toBe(hBefore);
  });

  it('rolls back anchored ManualRecord 100% deterministically on delete, swipe, edit, and branch switch while keeping legacy compatibility', () => {
    const { L, boot } = baseState();

    const makeEntry = (messageId: string, variantId: string, contentHash: string, text: string): SourceEntry => ({
      index: 0,
      messageId,
      variantId,
      contentHash,
      role: 'gm',
      name: 'GM',
      text,
    });

    const makeInterp = (e: SourceEntry, basisStateHash: string): Interpretation => ({
      key: baseKey(e),
      messageId: e.messageId,
      variantId: e.variantId,
      contentHash: e.contentHash,
      role: 'gm',
      commitId: `commit-${e.messageId}`,
      createdAt: 1,
      origin: 'engine_commit',
      records: [],
      intents: [],
      stateClaims: [],
      playerActions: [],
      dependsOn: [],
      sceneEnd: null,
      flashback: false,
      sceneEntities: [],
      offscreenBasis: [],
      warnings: [],
      basisStateHash,
    });

    const baseReplay = replay({ pack: L, branchId: 'main', bootstrap: boot, entries: [], store: {} });
    const sh0 = stateHash(baseReplay.state);

    const e1Orig = makeEntry('m1', 'v1', 'hash-orig', 'GM reply v1');
    const e1Swiped = makeEntry('m1', 'v2', 'hash-swipe', 'GM reply v2');
    const e1Edited = makeEntry('m1', 'v1', 'hash-edited', 'GM reply v1 edited');
    const eOtherBranch = makeEntry('m-other', 'v1', 'hash-other', 'Other branch reply');

    const store: Record<string, Interpretation[]> = {
      [baseKey(e1Orig)]: [makeInterp(e1Orig, sh0)],
      [baseKey(e1Swiped)]: [makeInterp(e1Swiped, sh0)],
      [baseKey(e1Edited)]: [makeInterp(e1Edited, sh0)],
      [baseKey(eOtherBranch)]: [makeInterp(eOtherBranch, sh0)],
    };

    const anchoredManual: ManualRecord = {
      afterMessageId: 'm1',
      afterVariantId: 'v1',
      afterContentHash: 'hash-orig',
      at: 1000,
      record: {
        recordId: 'rec-manual-anchored',
        kind: 'causal_erosion',
        storyTime: { lo: T(1, 1), hi: T(1, 1), precision: 'minute' },
        sourceRefs: [],
        factsSetOrUnset: [],
        eventOccurrenceIds: [],
        visibility: { mode: 'public', knower_ids: [] },
        summary: 'manual erosion override',
        evidenceKind: 'direct',
        causalErosions: [{ eventId: 'ev-hard-summit', mode: 'override', override: 'free', reason: 'anchored', source: 'ui' }],
      },
    };

    // 1. Exact match -> applied
    const rMatch = replay({ pack: L, branchId: 'main', bootstrap: boot, entries: [e1Orig], store, manual: [anchoredManual] });
    expect(rMatch.issue).toBeNull();
    expect(rMatch.state.causalErosions.get('ev-hard-summit')?.override).toBe('free');

    // 2. Deleted message -> skipped (100% rolled back, NOT appended to end)
    const rDeleted = replay({ pack: L, branchId: 'main', bootstrap: boot, entries: [], store, manual: [anchoredManual] });
    expect(rDeleted.state.causalErosions.size).toBe(0);

    // 3. Swiped message (variantId changed) -> skipped
    const rSwiped = replay({ pack: L, branchId: 'main', bootstrap: boot, entries: [e1Swiped], store, manual: [anchoredManual] });
    expect(rSwiped.state.causalErosions.size).toBe(0);

    // 4. Edited message (same messageId + variantId, contentHash changed) -> skipped
    const rEdited = replay({ pack: L, branchId: 'main', bootstrap: boot, entries: [e1Edited], store, manual: [anchoredManual] });
    expect(rEdited.state.causalErosions.size).toBe(0);

    // 5. Switched branch (anchor message absent) -> skipped
    const rBranch = replay({ pack: L, branchId: 'alt', bootstrap: boot, entries: [eOtherBranch], store, manual: [anchoredManual] });
    expect(rBranch.state.causalErosions.size).toBe(0);

    // 6. ContentHash-only anchored ManualRecord (without afterVariantId) also rolls back on delete/edit
    const hashOnlyManual: ManualRecord = {
      afterMessageId: 'm1',
      afterContentHash: 'hash-orig',
      at: 1001,
      record: { ...anchoredManual.record, recordId: 'rec-manual-hash-only' },
    };
    expect(replay({ pack: L, branchId: 'main', bootstrap: boot, entries: [e1Orig], store, manual: [hashOnlyManual] }).state.causalErosions.size).toBe(1);
    expect(replay({ pack: L, branchId: 'main', bootstrap: boot, entries: [e1Edited], store, manual: [hashOnlyManual] }).state.causalErosions.size).toBe(0);
    expect(replay({ pack: L, branchId: 'main', bootstrap: boot, entries: [], store, manual: [hashOnlyManual] }).state.causalErosions.size).toBe(0);

    // 7. Legacy ManualRecord (neither afterVariantId nor afterContentHash) keeps backward-compatible fallback
    const legacyManual: ManualRecord = {
      afterMessageId: 'gone-msg',
      at: 1002,
      record: { ...anchoredManual.record, recordId: 'rec-manual-legacy' },
    };
    const rLegacy = replay({ pack: L, branchId: 'main', bootstrap: boot, entries: [], store, manual: [legacyManual] });
    expect(rLegacy.state.causalErosions.get('ev-hard-summit')?.override).toBe('free');
  });
});
