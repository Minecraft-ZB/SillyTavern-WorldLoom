import { describe, expect, it } from 'vitest';
import {
  LOCATION,
  WorldIndex,
  factAt,
  reduce,
  resolveSchedulesAt,
  schedulesForIntegrate,
  schedulesSection,
  type CampaignData,
  type CanonPack,
  type LedgerRecord,
} from '../../src/core';
import { validatePack, type LoadedPack } from '../../src/core/domain/pack';
import { HOLDER, currentFacts } from '../../src/core/domain/reducer';
import { projectEntityDomainSlice } from '../../src/core/domain/entity-slice';
import { buildPacket, type Retrieval } from '../../src/core/runtime/context';
import { runGate, type EvalOutput } from '../../src/core/runtime/gate';
import { integrationKey } from '../../src/core/runtime/integration';
import { PROMPTS, UNTIL_RULE } from '../../src/core/runtime/prompts';
import { DEFAULT_PLAYER_VOICE } from '../../src/core/runtime/voice';
import { evaluate as validateEvaluate } from '../../src/core/generated/validators';
import { buildCharacterPeekData, buildOffscreenCast } from '../../src/hosts/sillytavern/overview-cast';
import type { PlayerProfile } from '../../src/core/runtime/types';
import { demoRaw, ordinary, T } from './helpers';

function makeTestPack(): LoadedPack {
  const raw = demoRaw() as CanonPack;
  raw.predicates.push(
    { id: 'location', description: 'Current location of an entity', value_type: 'string' },
    { id: 'injury', description: 'Physical injury status', value_type: 'string' },
    { id: 'holder', description: 'Who holds an object', value_type: 'string' },
  );
  raw.entities.push(
    {
      id: 'person-lin',
      name: '林岚',
      aliases: ['阿岚'],
      kind: 'person',
      static_description: '外勤护卫队长',
      source_refs: ['example-source'],
    },
    {
      id: 'person-shen',
      name: '沈清',
      aliases: ['清霜'],
      kind: 'person',
      static_description: '外环警戒员',
      source_refs: ['example-source'],
    },
    {
      id: 'place-north-gate',
      name: '旧货场北门',
      aliases: ['北侧铁门'],
      kind: 'place',
      static_description: '旧货场北侧入口哨卡',
      source_refs: ['example-source'],
    },
    {
      id: 'place-sector5',
      name: '五区关口',
      aliases: [],
      kind: 'place',
      static_description: '五区外环防线哨卡',
      source_refs: ['example-source'],
    },
    {
      id: 'obj-lantern',
      name: '信号灯',
      aliases: [],
      kind: 'object',
      static_description: '便携战术信号灯',
      source_refs: ['example-source'],
    },
  );
  ordinary(raw);
  const res = validatePack(raw);
  if (!res.ok || !res.loaded) throw new Error('invalid test pack: ' + JSON.stringify(res.errors));
  return res.loaded;
}

function makeRec(seq: number, tick: number, overrides: Partial<LedgerRecord> = {}): LedgerRecord {
  return {
    recordId: `rec_${seq}`,
    commitId: `c_${seq}`,
    branchId: 'main',
    sequence: seq,
    kind: 'world_event',
    storyTime: { lo: tick, hi: tick, precision: 'minute' },
    sourceRefs: [],
    factsSetOrUnset: [],
    eventOccurrenceIds: [],
    visibility: { mode: 'public', knower_ids: [] },
    summary: `record ${seq}`,
    evidenceKind: 'direct',
    ...overrides,
  };
}

function emptyRetrieval(entityIds: string[] = []): Retrieval {
  const entities = new Map<string, Set<'scene' | 'mentioned' | 'causal'>>();
  for (const id of entityIds) entities.set(id, new Set<'scene' | 'mentioned' | 'causal'>(['mentioned']));
  return { entities, occurrences: new Map(), canonEvents: new Set(), entries: [], claims: [], ambiguous: [] };
}

function baseEval(overrides: Partial<EvalOutput> = {}): EvalOutput {
  return {
    decision: 'retain',
    scene_end: { lo: { day: 8, minute: 23 * 60 }, hi: { day: 8, minute: 23 * 60 + 5 }, precision: 'minute' },
    flashback: false,
    claim_checks: [],
    transitions: [],
    occurrences: [],
    state_claims: [],
    player_actions: [],
    violations: [],
    hard_checks: [],
    scene_entities: [],
    ...overrides,
  };
}

function makeProfile(): PlayerProfile {
  return {
    personaHash: 'p_hash_m28_13i',
    personaName: '陈默',
    personaText: '驻舰联络员',
    source: 'standard_persona',
    playerId: 'rt.player.chenmo',
    summary: '驻舰联络员',
    publicIdentity: '',
    affiliations: [],
    places: [],
    resources: [],
    goals: [],
    relationships: [],
    knowers: [],
    uncertain: [],
    notes: [],
  };
}

function makeMinimalCampaign(packHash: string): CampaignData {
  return {
    storageVersion: 1,
    engineVersion: '2.2.0',
    enabled: true,
    sessionId: 'sess_m28_13i',
    branchId: 'main',
    parentBranch: null,
    chatId: 'chat_m28_13i',
    integrity: null,
    packRef: { packId: packHash, title: 'Test Pack', version: '1.0.0', file: 'test.pack.json' },
    packHash,
    packVersion: '1.0.0',
    binding: {
      startTick: T(0, 8, 0),
      originDate: null,
      startLabel: 'D0 08:00',
      confirmedAt: 0,
      examinedMessages: 0,
      unresolved: [],
      mode: 'new',
    },
    bootstrapRecords: [],
    revision: 1,
    acceptedHead: null,
    transcriptFingerprint: 'fp_m28_13i',
    manifest: [],
    interpretations: {},
    ledgerRecords: [],
    planRevisions: [],
    activePlanId: null,
    manifests: {},
    pendingTransaction: null,
    recoveryState: { status: 'ok' },
    uiPreferences: { inspectorOpen: false, spoilers: false },
    configRevisions: [],
  };
}

describe('M28.13i — location expiration no snap-back & zero-cost clock-settled schedules', () => {
  // =========================================================================
  // Group 1: location expiration never snaps back to an older room
  // =========================================================================
  describe('1. location expiration does not snap back while non-location predicates keep fallback', () => {
    it('returns known:false with expiredLocation after timed stay ends instead of snapping back to D5 ICU ward', () => {
      const pack = makeTestPack();
      const records: LedgerRecord[] = [
        makeRec(1, T(5, 10, 0), {
          factsSetOrUnset: [
            { op: 'set', entity_id: 'person-shen', predicate: LOCATION, value: '医疗中心底层隔离重症监护室', until: 'lasting' },
            { op: 'set', entity_id: 'person-shen', predicate: 'injury', value: 'healthy', until: 'lasting' },
            { op: 'set', entity_id: 'obj-lantern', predicate: HOLDER, value: 'person-lin', until: { minutes: 30 } },
          ],
          summary: 'D5 住进医疗中心底层隔离重症监护室',
        }),
        makeRec(2, T(8, 19, 0), {
          factsSetOrUnset: [
            { op: 'set', entity_id: 'person-shen', predicate: LOCATION, value: '下层临时隔离舱区', until: { minutes: 60 } },
            { op: 'set', entity_id: 'person-shen', predicate: 'injury', value: 'wounded', until: { minutes: 60 } },
          ],
          summary: 'D8 19:00 暂赴下层临时隔离舱区 60 分钟',
        }),
        makeRec(3, T(9, 7, 33), {
          kind: 'time_advance',
          summary: '次日清晨 D9 07:33',
        }),
      ];

      const state = reduce(pack, records);

      // Before expiry (D8 19:30): temporary location & injury are both active
      const locBefore = factAt(state, 'person-shen', LOCATION, { tick: T(8, 19, 30) });
      expect(locBefore.known).toBe(true);
      expect(locBefore.value).toBe('下层临时隔离舱区');
      expect(locBefore.endsAt).toBe(T(8, 20, 0));
      expect(locBefore.expiredLocation).toBeUndefined();

      const injBefore = factAt(state, 'person-shen', 'injury', { tick: T(8, 19, 30) });
      expect(injBefore.known).toBe(true);
      expect(injBefore.value).toBe('wounded');

      // After expiry (D9 07:33): location MUST NOT snap back to D5 ward!
      const locAfter = factAt(state, 'person-shen', LOCATION, { tick: T(9, 7, 33) });
      expect(locAfter.known).toBe(false);
      expect(locAfter.value).toBeUndefined();
      expect(locAfter.supportRecordId).toBe('rec_2');
      expect(locAfter.expiredLocation).toEqual({
        value: '下层临时隔离舱区',
        validFrom: T(8, 19, 0),
        endedAt: T(8, 20, 0),
        recordId: 'rec_2',
      });

      // Control check: non-location predicate `injury` STILL falls back to earlier lasting 'healthy'
      const injAfter = factAt(state, 'person-shen', 'injury', { tick: T(9, 7, 33) });
      expect(injAfter.known).toBe(true);
      expect(injAfter.value).toBe('healthy');

      // Control check: HOLDER still ignores timed minutes and remains lasting
      const holderAfter = factAt(state, 'obj-lantern', HOLDER, { tick: T(9, 7, 33) });
      expect(holderAfter.known).toBe(true);
      expect(holderAfter.value).toBe('person-lin');

      // Downstream consumers (currentFacts, WorldIndex.entityState, blind-play projectEntitySlice) all avoid stale ward
      const curFacts = currentFacts(state, { tick: T(9, 7, 33) });
      expect(curFacts.has('person-shen|location')).toBe(false);
      expect(curFacts.get('person-shen|injury')?.value).toBe('healthy');

      const idx = new WorldIndex(pack, state);
      const entView = idx.entityState('person-shen', { tick: T(9, 7, 33) });
      expect(entView.facts.find((f) => f.predicate === LOCATION)).toBeUndefined();

      // Blind-play custom-filtered entity-slice path (allowedRecordIds !== null) must also never snap back!
      const slice = projectEntityDomainSlice(pack, state, 'person-shen', { tick: T(9, 7, 33) }, {
        mode: 'current',
        allowedRecordIds: new Set(['rec_1', 'rec_2', 'rec_3']),
      });
      expect(slice).not.toBeNull();
      expect(slice!.locationName).toBeNull();
      expect(slice!.facts.find((f) => f.predicate === LOCATION)).toBeUndefined();
      expect(slice!.facts.find((f) => f.predicate === 'injury')?.value).toBe('healthy');
    });
  });

  // =========================================================================
  // Group 2: Scheduled duties replay, dawn rollover, timeJumpTo preview, end & rollback
  // =========================================================================
  describe('2. scheduled duties replay, dawn auto-settlement, timeJumpTo preview, end & rollback', () => {
    it('settles night watches from active -> timeJumpTo warning -> recentlyEnded -> expired (>18h) with 0 LLM calls', () => {
      const pack = makeTestPack();
      const recSchedule = makeRec(1, T(8, 22, 30), {
        schedules: [
          {
            action: 'set',
            actors: ['person-lin'],
            task: '旧货场北门值守夜防',
            place: 'place-north-gate',
            starts: T(8, 22, 30),
            ends: T(9, 6, 30),
            after: '清晨换防后撤回本舰休整',
            quote: '林岚会在旧货场北门值守夜防到天亮，清晨换防后撤回本舰休整。',
          },
          {
            action: 'set',
            actors: ['person-shen'],
            task: '五区关口夜防',
            place: 'place-sector5',
            starts: T(8, 22, 30),
            ends: T(9, 6, 30),
            after: '清晨换防后撤回本舰休整',
            quote: '沈清在五区关口负责夜防，守到清晨换防后撤回本舰休整。',
          },
        ],
        summary: '林岚与沈清安排夜防至清晨换防',
      });

      const state = reduce(pack, [recSchedule]);
      const idx = new WorldIndex(pack, state);

      // D9 00:20 — both are active
      const atMidnight = resolveSchedulesAt(state, T(9, 0, 20));
      expect(atMidnight.active).toHaveLength(2);
      expect(atMidnight.recentlyEnded).toHaveLength(0);
      expect(atMidnight.upcoming).toHaveLength(0);

      // D9 00:20 with timeJumpTo = D9 07:25 — schedulesSection & buildPacket warn GM/reviewer that shifts end during jump
      const jumpBlock = schedulesSection(idx, T(9, 0, 20), null, T(9, 7, 25));
      expect(jumpBlock).toContain('SCHEDULED DUTIES & APPOINTMENTS');
      expect(jumpBlock).toContain('WILL END / BE RELIEVED DURING THIS TIME JUMP');
      expect(jumpBlock).toContain('林岚');
      expect(jumpBlock).toContain('沈清');
      expect(jumpBlock).toContain('清晨换防后撤回本舰休整');

      const packetWithJump = buildPacket({
        pack,
        index: idx,
        retrieval: emptyRetrieval(['person-lin', 'person-shen']),
        checkpointTick: T(9, 0, 20),
        origin: null,
        sceneLabel: '深夜宿舍',
        playerScope: ['睡到明天早上七点多'],
        plan: null,
        forced: false,
        stagedNotes: [],
        opportunities: [],
        budgetChars: 40000,
        horizon: 1440,
        timeJumpTo: T(9, 7, 25),
      });
      expect(packetWithJump.text).toContain('WILL END / BE RELIEVED DURING THIS TIME JUMP');
      // Verify section sits right after ENTITY / SCENE STATE (not corrupting static prefix)
      expect(packetWithJump.text.indexOf('SCHEDULED DUTIES & APPOINTMENTS')).toBeGreaterThan(
        packetWithJump.text.indexOf('ENTITY / SCENE STATE'),
      );

      // D9 07:25 — zero-cost automatic rollover to recentlyEnded
      const atMorning = resolveSchedulesAt(state, T(9, 7, 25));
      expect(atMorning.active).toHaveLength(0);
      expect(atMorning.recentlyEnded).toHaveLength(2);
      expect(atMorning.recentlyEnded.map((s) => s.actors[0])).toEqual(['person-lin', 'person-shen']);

      const morningBlock = schedulesSection(idx, T(9, 7, 25), null);
      expect(morningBlock).toContain('ENDED BY CLOCK (ALREADY RELIEVED/OVER)');
      expect(morningBlock).toContain('清晨换防后撤回本舰休整');
      expect(morningBlock).not.toContain('\nACTIVE:\n');

      const intSummary = schedulesForIntegrate(idx, T(9, 7, 25), null);
      expect(intSummary?.active).toHaveLength(0);
      expect(intSummary?.recently_ended).toHaveLength(2);
      expect(intSummary?.recently_ended[0].after).toBe('清晨换防后撤回本舰休整');

      // D10 02:00 (>18h past D9 06:30) — cleanly expires out of context (0 token cost)
      const after18h = resolveSchedulesAt(state, T(10, 2, 0));
      expect(after18h.active).toHaveLength(0);
      expect(after18h.recentlyEnded).toHaveLength(0);
      expect(after18h.upcoming).toHaveLength(0);
      expect(schedulesSection(idx, T(10, 2, 0), null)).toBe('');
      expect(schedulesForIntegrate(idx, T(10, 2, 0), null)).toBeNull();
    });

    it('supports overlapping duty replacement, explicit action:"end", and exact rollback on record deletion', () => {
      const pack = makeTestPack();
      const r1 = makeRec(1, T(8, 22, 0), {
        schedules: [
          {
            action: 'set',
            actors: ['person-lin'],
            task: '旧货场北门值守夜防',
            place: 'place-north-gate',
            starts: T(8, 22, 0),
            ends: T(9, 6, 30),
            after: '清晨换防后撤回本舰休整',
            quote: '林岚值守旧货场北门。',
          },
          {
            action: 'set',
            actors: ['person-lin'],
            task: '明早九点医疗部复诊',
            place: '医疗部',
            starts: T(9, 9, 0),
            ends: T(9, 9, 30),
            quote: '明早九点复诊半小时。',
          },
        ],
      });
      // Reassign solo actor to an overlapping night post -> auto-ends old night watch, keeps non-overlapping 09:00 appointment
      const r2 = makeRec(2, T(8, 23, 0), {
        schedules: [
          {
            action: 'set',
            actors: ['person-lin'],
            task: '改赴五区关口接替夜防',
            place: 'place-sector5',
            starts: T(8, 23, 0),
            ends: T(9, 6, 30),
            quote: '临时改赴五区关口接替夜防。',
          },
        ],
      });
      // Explicit early end of the night watch
      const r3 = makeRec(3, T(9, 2, 0), {
        schedules: [
          {
            action: 'end',
            actors: ['person-lin'],
            task: '五区关口夜防提前换班结束',
            quote: '林岚提前交接，结束五区关口夜防。',
          },
        ],
      });

      const afterR2 = reduce(pack, [r1, r2]);
      const activeAt2330 = resolveSchedulesAt(afterR2, T(8, 23, 30));
      expect(activeAt2330.active).toHaveLength(1);
      expect(activeAt2330.active[0].task).toBe('改赴五区关口接替夜防');
      expect(activeAt2330.upcoming).toHaveLength(1);
      expect(activeAt2330.upcoming[0].task).toBe('明早九点医疗部复诊');

      const afterR3 = reduce(pack, [r1, r2, r3]);
      const at0230 = resolveSchedulesAt(afterR3, T(9, 2, 30));
      expect(at0230.active).toHaveLength(0);
      // 09:00 appointment is still intact because r3 matched the night watch task!
      expect(at0230.upcoming).toHaveLength(1);
      expect(at0230.upcoming[0].task).toBe('明早九点医疗部复诊');

      // Floor deletion rollback: removing r2 & r3 restores original r1 schedule cleanly; removing all yields empty
      const rolledBackToR1 = reduce(pack, [r1]);
      expect(resolveSchedulesAt(rolledBackToR1, T(8, 23, 30)).active[0].task).toBe('旧货场北门值守夜防');
      const rolledBackEmpty = reduce(pack, []);
      expect(rolledBackEmpty.schedules).toHaveLength(0);
    });
  });

  // =========================================================================
  // Group 3: Schema compatibility, gate quote validation, and integrationKey invalidation
  // =========================================================================
  describe('3. evaluate schema, gate quote validation & integrationKey phase invalidation', () => {
    it('keeps evaluate schema backward-compatible and prompt annotations intact', () => {
      // Legacy payload WITHOUT schedules remains 100% valid
      const legacyPayload = {
        decision: 'retain',
        scene_end: { lo: { day: 8, minute: 600 }, hi: { day: 8, minute: 605 }, precision: 'minute' },
        claim_checks: [],
        transitions: [],
        occurrences: [],
        state_claims: [],
        player_actions: [],
        violations: [],
        hard_checks: [],
      };
      expect(validateEvaluate(legacyPayload)).toBe(true);

      // New payload WITH schedules is valid
      const withSchedules = {
        ...legacyPayload,
        schedules: [
          {
            action: 'set',
            actors: ['person-lin'],
            task: '值守夜防',
            place: 'place-north-gate',
            starts: { day: 8, minute: 1350 },
            ends: { day: 9, minute: 390 },
            after: '清晨换防后撤回本舰休整',
            quote: '林岚值守到天亮',
          },
        ],
      };
      expect(validateEvaluate(withSchedules)).toBe(true);

      // Invalid minute > 1439 is rejected
      const badMinute = {
        ...legacyPayload,
        schedules: [
          {
            action: 'set',
            actors: ['person-lin'],
            task: '值守夜防',
            ends: { day: 9, minute: 2000 },
            quote: '林岚值守到天亮',
          },
        ],
      };
      expect(validateEvaluate(badMinute)).toBe(false);

      // Prompt checks: UNTIL_RULE, PROMPTS.evaluate (preserving identity_links reveal|create!), PROMPTS.integrate
      expect(UNTIL_RULE).toContain('480–540');
      expect(PROMPTS.evaluate).toContain('"action":"reveal|create"');
      expect(PROMPTS.evaluate).toContain('"schedules":[]');
      expect(PROMPTS.evaluate).toContain('schedules (optional, default [])');
      expect(PROMPTS.integrate).toContain('recently_ended');
    });

    it('accepts verbatim-quoted schedules in runGate and drops hallucinated quotes', () => {
      const pack = makeTestPack();
      const state = reduce(pack, [makeRec(1, T(8, 22, 0), { kind: 'initial_bootstrap' })]);
      const index = new WorldIndex(pack, state);
      const replyText = '林岚整了整护甲，对你说：“今晚我留在旧货场北门值守夜防，守到清晨换防就撤回本舰休整。”';
      const userText = '我点点头，先回舱房休息。';

      const gate = runGate({
        pack,
        index,
        text: replyText,
        userText,
        userSource: { messageId: 'u1', contentHash: 'h_u1' },
        evaluation: baseEval({
          schedules: [
            {
              action: 'set',
              actors: ['林岚'],
              task: '旧货场北门值守夜防',
              place: '旧货场北门',
              starts: { day: 8, minute: 23 * 60 },
              ends: { day: 9, minute: 6 * 60 + 30 },
              after: '清晨换防后撤回本舰休整',
              quote: '今晚我留在旧货场北门值守夜防，守到清晨换防就撤回本舰休整。',
            },
            {
              action: 'set',
              actors: ['person-shen'],
              task: '编造的午夜巡逻',
              place: '五区关口',
              starts: { day: 8, minute: 23 * 60 },
              ends: { day: 9, minute: 4 * 60 },
              quote: '这段原文里根本不存在的捏造台词',
            },
          ],
        }),
        retrieval: emptyRetrieval(['person-lin', 'person-shen']),
        claims: [],
        plan: null,
        clockTick: T(8, 22, 0),
        stagedHard: new Map(),
        forced: false,
        voice: DEFAULT_PLAYER_VOICE,
        mode: 'draft',
      });

      const schRec = gate.records.find((r) => r.schedules && r.schedules.length > 0);
      expect(schRec).toBeDefined();
      expect(schRec!.schedules).toHaveLength(1);
      expect(schRec!.schedules![0]).toMatchObject({
        action: 'set',
        actors: ['person-lin'],
        task: '旧货场北门值守夜防',
        place: 'place-north-gate',
        starts: T(8, 23, 0),
        ends: T(9, 6, 30),
        after: '清晨换防后撤回本舰休整',
      });
      // Hallucinated entry was rejected with a clear warning
      expect(gate.warnings.some((w) => w.includes('编造的午夜巡逻') && w.includes('evidence not found'))).toBe(true);
    });

    it('invalidates integrationKey when crossing a schedule ends deadline (00:20 active -> 07:25 recentlyEnded)', () => {
      const pack = makeTestPack();
      const profile = makeProfile();
      const schRec = makeRec(1, T(8, 22, 30), {
        schedules: [
          {
            action: 'set',
            actors: ['person-lin'],
            task: '旧货场北门值守夜防',
            place: 'place-north-gate',
            starts: T(8, 22, 30),
            ends: T(9, 6, 30),
            after: '清晨换防后撤回本舰休整',
            quote: '林岚值守到天亮',
          },
        ],
      });

      const midnightState = reduce(pack, [
        schRec,
        makeRec(2, T(9, 0, 20), { kind: 'time_advance' }),
      ]);
      const morningState = reduce(pack, [
        schRec,
        makeRec(2, T(9, 0, 20), { kind: 'time_advance' }),
        makeRec(3, T(9, 7, 25), { kind: 'time_advance' }),
      ]);

      const idxMidnight = new WorldIndex(pack, midnightState);
      const idxMorning = new WorldIndex(pack, morningState);

      const keyMidnight = integrationKey(idxMidnight, profile, [], [], null, false);
      const keyMorning = integrationKey(idxMorning, profile, [], [], null, false);
      const keyJumpToMorning = integrationKey(idxMidnight, profile, [], [], T(9, 7, 25), false);

      expect(keyMidnight).not.toBe(keyMorning);
      expect(keyMidnight).not.toBe(keyJumpToMorning);
    });
  });

  // =========================================================================
  // Group 4: overview-cast.ts offscreen list & character peek card
  // =========================================================================
  describe('4. overview-cast.ts avoids stale ward fallback and renders active / recentlyEnded duties', () => {
    it('never echoes expired D5 ward and accurately displays active vs recentlyEnded schedule states', () => {
      const pack = makeTestPack();
      const campaign = makeMinimalCampaign(pack.hash);

      const baseRecords: LedgerRecord[] = [
        makeRec(1, T(5, 10, 0), {
          factsSetOrUnset: [
            { op: 'set', entity_id: 'person-shen', predicate: LOCATION, value: '医疗中心底层隔离重症监护室', until: 'lasting' },
          ],
          occurrences: [
            {
              occurrenceId: 'occ_1',
              title: '沈清入住医疗中心',
              account: '沈清在医疗中心底层隔离重症监护室静养。',
              actors: ['person-shen'],
              affected: [],
              locations: [],
              time: { lo: T(5, 10, 0), hi: T(5, 10, 5), precision: 'minute' },
              outcome: [],
              causes: [],
              refPhrases: ['沈清入住医疗中心'],
              origin: 'gm',
              visibility: { mode: 'public', knower_ids: [] },
            },
          ],
        }),
        makeRec(2, T(8, 19, 0), {
          factsSetOrUnset: [
            { op: 'set', entity_id: 'person-shen', predicate: LOCATION, value: '下层临时隔离舱区', until: { minutes: 60 } },
          ],
        }),
        makeRec(3, T(8, 22, 30), {
          schedules: [
            {
              action: 'set',
              actors: ['person-lin'],
              task: '旧货场北门值守夜防',
              place: 'place-north-gate',
              starts: T(8, 22, 30),
              ends: T(9, 6, 30),
              after: '清晨换防后撤回本舰休整',
              quote: '林岚值守夜防到天亮。',
            },
          ],
          occurrences: [
            {
              occurrenceId: 'occ_2',
              title: '林岚前往旧货场北门值夜',
              account: '林岚出发前往旧货场北门接班值守。',
              actors: ['person-lin'],
              affected: [],
              locations: ['place-north-gate'],
              time: { lo: T(8, 22, 30), hi: T(8, 22, 35), precision: 'minute' },
              outcome: [],
              causes: [],
              refPhrases: ['林岚前往旧货场北门值夜'],
              origin: 'gm',
              visibility: { mode: 'public', knower_ids: [] },
            },
          ],
        }),
      ];

      const state = reduce(pack, baseRecords);
      const index = new WorldIndex(pack, state);
      const replayObj = { state, applied: [] as any[] };
      const stubEngine = {
        entitySnapshotAt: (entityId: string, cp: { tick: number }) =>
          projectEntityDomainSlice(pack, state, entityId, cp, { mode: 'current' }) as any,
        mindPlanFor: () => null,
      };
      const curLoc = { located: true, label: '指挥室', query: '指挥室', placeIds: [] };

      // At D9 00:20:
      // - person-shen's temporary D8 19:00 location expired -> MUST NOT fall back to D5 ICU ward
      // - person-lin's night watch is ACTIVE -> shows 旧货场北门 & 旧货场北门值守夜防
      const offMidnight = buildOffscreenCast(stubEngine, campaign, replayObj, index, [], null, T(9, 0, 20), false);
      const shenMid = offMidnight.items.find((x) => x.id === 'person-shen');
      const linMid = offMidnight.items.find((x) => x.id === 'person-lin');
      expect(shenMid).toBeDefined();
      expect(shenMid!.location).toBe('');
      expect(shenMid!.location).not.toContain('医疗中心');
      expect(linMid).toBeDefined();
      expect(linMid!.location).toBe('旧货场北门');
      expect(linMid!.status).toBe('旧货场北门值守夜防');

      const peekShenMid = buildCharacterPeekData({
        engine: stubEngine,
        campaign,
        replay: replayObj,
        index,
        entityId: 'person-shen',
        present: false,
        currentLocation: curLoc,
        player: null,
        nowTick: T(9, 0, 20),
        spoilers: false,
      });
      expect(peekShenMid.locationLabel).toBe('暂未定位');
      expect(peekShenMid.locationLabel).not.toContain('医疗中心');

      // Also verify when entitySnapshotAt returns null (fallback to latestVisibleFact directly)
      const nullSnapEngine = { entitySnapshotAt: () => null, mindPlanFor: () => null };
      const peekShenNoSnap = buildCharacterPeekData({
        engine: nullSnapEngine,
        campaign,
        replay: replayObj,
        index,
        entityId: 'person-shen',
        present: false,
        currentLocation: curLoc,
        player: null,
        nowTick: T(9, 7, 33),
        spoilers: false,
      });
      expect(peekShenNoSnap.locationLabel).toBe('暂未定位');
      expect(peekShenNoSnap.locationLabel).not.toContain('医疗中心');

      // At D9 07:25:
      // - person-lin's night watch ended at 06:30 -> shows 已到点结束：清晨换防后撤回本舰休整
      const offMorning = buildOffscreenCast(stubEngine, campaign, replayObj, index, [], null, T(9, 7, 25), false);
      const linMorning = offMorning.items.find((x) => x.id === 'person-lin');
      expect(linMorning).toBeDefined();
      expect(linMorning!.status).toBe('已到点结束：清晨换防后撤回本舰休整');
      expect(linMorning!.location).not.toBe('旧货场北门');

      const peekLinMorning = buildCharacterPeekData({
        engine: stubEngine,
        campaign,
        replay: replayObj,
        index,
        entityId: 'person-lin',
        present: false,
        currentLocation: curLoc,
        player: null,
        nowTick: T(9, 7, 25),
        spoilers: false,
      });
      expect(peekLinMorning.statusSummary).toBe('已到点结束：清晨换防后撤回本舰休整');
      expect(peekLinMorning.locationLabel).toBe('暂未定位');

      // At D9 07:40 with a newer location fact at D9 07:30 -> yields to the new live location instead of recentlyEnded banner
      const updatedState = reduce(pack, [
        ...baseRecords,
        makeRec(4, T(9, 7, 30), {
          factsSetOrUnset: [
            { op: 'set', entity_id: 'person-lin', predicate: LOCATION, value: '本舰食堂', until: { minutes: 60 } },
          ],
        }),
      ]);
      const updatedIndex = new WorldIndex(pack, updatedState);
      const updatedReplay = { state: updatedState, applied: [] as any[] };
      const updatedEngine = {
        entitySnapshotAt: (entityId: string, cp: { tick: number }) =>
          projectEntityDomainSlice(pack, updatedState, entityId, cp, { mode: 'current' }) as any,
        mindPlanFor: () => null,
      };
      const peekLinAfterArrival = buildCharacterPeekData({
        engine: updatedEngine,
        campaign,
        replay: updatedReplay,
        index: updatedIndex,
        entityId: 'person-lin',
        present: false,
        currentLocation: curLoc,
        player: null,
        nowTick: T(9, 7, 40),
        spoilers: false,
      });
      expect(peekLinAfterArrival.locationLabel).toBe('本舰食堂');
      expect(peekLinAfterArrival.statusSummary).not.toContain('已到点结束');
    });
  });
});
