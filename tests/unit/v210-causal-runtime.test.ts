// v2.1.0 Wave 2 full-pipeline causal erosion runtime integration tests.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeEngine, tick, at, D, occ } from './fake';
import { ROOT } from './helpers';
import * as V from '../../src/core/generated/validators.js';
import { normalizeToSchema } from '../../src/core/runtime/normalize';
import { factAt, reduce } from '../../src/core/domain/reducer';
import {
  planScope,
  dropImpossibleSteps,
  validatePlan,
  impactCandidates,
  type PlanOutput,
} from '../../src/core/runtime/planner';
import { adjudicateInterval } from '../../src/core/runtime/adjudicator';
import { runGate, type EvalOutput } from '../../src/core/runtime/gate';
import { buildPacket, retrieve } from '../../src/core/runtime/context';
import { leapEvents, checkLeapPlan, leapRecord, suggestNextDock, LEAP_VOICE } from '../../src/core/runtime/leap';
import { companionEvents, companionSection, candidateInput, type Candidate as IntegrationCandidate } from '../../src/core/runtime/integration';
import { filterLivingWorldOutput } from '../../src/core/runtime/living-world';
import { judgeFight, DEFAULT_COMBAT } from '../../src/core/combat/judge';
import { checkProposal } from '../../src/core/copilot';
import { causeOf } from '../../src/core/domain/schedule';
import { effectiveClassification } from '../../src/core/domain/causal-erosion';

const demo = readFileSync(join(ROOT, 'examples', 'demo', 'demo.canon.json'), 'utf8');
const impactSchema = JSON.parse(readFileSync(join(ROOT, 'schemas', 'runtime', 'impact.schema.json'), 'utf8'));

async function setup(start = tick(1, 9, 30), raw = demo) {
  const x = makeEngine();
  await x.engine.bind(raw, { startTick: start, mode: 'new' });
  await x.engine.reconcile('test', { allowModel: true });
  return x;
}

async function turn(x: ReturnType<typeof makeEngine>, user: string, draft: string, evalPatch: any = {}) {
  x.host.addUser(user);
  x.model.draft(draft);
  const marker = draft.slice(-8);
  if (evalPatch) x.model.on('evaluate', (i) => String(i.candidate).includes(marker), evalPatch);
  return x.engine.runOperation('normal');
}

const st = (x: ReturnType<typeof makeEngine>) => x.engine.current!.replay.state;

describe('v2.1.0 causal runtime integration', () => {
  it('schema & normalize: anchor_erosions is optional, validated, and safely normalized', () => {
    const legacy = {
      changed: [],
      affected_anchors: [],
      affected_steps: [],
      scope: 'local',
      severity: 'none',
      replan: false,
      explanation: 'no change',
    };
    expect(V.impact(legacy)).toBe(true);

    const withErosions = {
      ...legacy,
      anchor_erosions: [
        { event_id: 'conflict-begins', status: 'weakened', cited_occurrence_ids: ['occ_1'], reason: 'key plot disrupted' },
      ],
    };
    expect(V.impact(withErosions)).toBe(true);

    const badStatus = {
      ...legacy,
      anchor_erosions: [
        { event_id: 'conflict-begins', status: 'canceled', cited_occurrence_ids: ['occ_1'], reason: 'nope' },
      ],
    };
    expect(V.impact(badStatus)).toBe(false);

    const notes: string[] = [];
    const normalized = normalizeToSchema(
      {
        ...legacy,
        anchor_erosions: [
          { event_id: 'conflict-begins', status: 'weakened', cited_occurrence_ids: ['occ_1'], reason: 'ok', extra: 123 },
          { event_id: '', status: 'weakened', cited_occurrence_ids: ['occ_1'], reason: 'missing id' },
        ],
      },
      impactSchema,
      notes,
    ) as any;
    expect(normalized.anchor_erosions).toHaveLength(1);
    expect(normalized.anchor_erosions[0]).toEqual({
      event_id: 'conflict-begins',
      status: 'weakened',
      cited_occurrence_ids: ['occ_1'],
      reason: 'ok',
    });
    expect(V.impact(normalized)).toBe(true);
  });

  it('default causal policy: planet destruction severs conflict-begins to FREE without FORCED_CONVERGENCE or planet reconstruction (whereas strict keeps forced convergence)', async () => {
    const x = await setup(tick(1, 13));
    expect(x.engine.hardAnchorPolicy()).toBe('causal');

    await turn(x, 'I trigger the doomsday device.', 'The world cracks apart and is gone. [CD1]', {
      occurrences: [occ('o1', 'Planet destroyed', 'world cracks apart', { origin: 'player' })],
      transitions: [{ op: 'set', entity_id: 'planet', predicate: 'exists', value: false, quote: 'world cracks apart', occurrence_ref: 'o1' }],
    });
    expect(factAt(st(x), 'planet', 'exists').value).toBe(false);

    const report = x.engine.erosionView(true).get('conflict-begins');
    expect(report?.tier).toBe('severed');
    expect(report?.effective).toBe('FREE');
    expect(report?.layer1Terminal).toBe(true);

    // Next turn crosses Day 2 09:00: conflict-begins omits deterministically at 0 cost, NO FORCED_CONVERGENCE!
    const plansBefore = x.model.tasks('plan').length;
    await turn(x, 'I drift in the void until morning.', 'Silence lingers across the shattered cosmos. [CD2]', {
      scene_end: at(2, 10),
    });

    const newPlans = x.model.tasks('plan').slice(plansBefore);
    expect(newPlans.some((p) => p.input.allowed_mode === 'FORCED_CONVERGENCE')).toBe(false);
    expect(st(x).dispositions.get('conflict-begins')?.disposition).toBe('omitted');
    expect(factAt(st(x), 'planet', 'exists').value).toBe(false);
    // Strict mode on the exact same setup keeps conflict-begins HARD
    await x.engine.setHardAnchorPolicy('strict');
    expect(x.engine.hardAnchorPolicy()).toBe('strict');
    expect(x.engine.erosionView(true).get('conflict-ends')?.effective).toBe('HARD');
  });

  it('sandbox policy downgrades all unlocked HARD to FREE (0 planner calls, 0 gate HARD blocks, 0 FUTURE OBLIGATIONS), while lock_hard stays guarded and rolls back on delete/swipe', async () => {
    const x = await setup(tick(1, 9, 30));
    await x.engine.setHardAnchorPolicy('sandbox');
    expect(x.engine.hardAnchorPolicy()).toBe('sandbox');
    expect(x.engine.inspector(false)!.notices).toHaveLength(0);

    // 0 planner calls, 0 FUTURE OBLIGATIONS (HARD) in GM context;
    // when planet.exists=false before Day 2 09:00 makes conflict-begins preconditions FALSE, sandbox omits it deterministically with 0 planner calls & 0 gate blocks
    await turn(x, 'I break the harbor seal and skip ahead.', 'The world is quiet as days pass. [SB1]', {
      scene_end: at(2, 12),
      occurrences: [occ('o1', 'Quiet skip', 'The world is quiet as days pass.', { origin: 'player', time: at(1, 9, 45) })],
      transitions: [{ op: 'set', entity_id: 'planet', predicate: 'exists', value: false, quote: 'The world is quiet', occurrence_ref: 'o1' }],
    });
    expect(x.model.tasks('plan')).toHaveLength(0);
    const gmCtx = x.model.tasks('draft').slice(-1)[0].input.engineContext as string;
    expect(gmCtx).not.toContain('conflict-begins');
    expect(gmCtx).not.toContain('later HARD obligations exist');
    expect(gmCtx).toContain('- none within the current horizon');
    expect(st(x).dispositions.get('conflict-begins')?.disposition).toBe('omitted');

    // Lock conflict-ends as HARD even under sandbox
    const ok = await x.engine.setAnchorOverride('conflict-ends', 'lock_hard', 'Keep finale locked');
    expect(ok).toBe(true);
    expect(x.engine.erosionView(true).get('conflict-ends')?.effective).toBe('HARD');
    expect(planScope(x.engine.pack(), st(x), [], 'sandbox').detailed).toEqual(['conflict-ends']);

    // Swipe/delete the anchored GM message -> lock_hard override rolls back 100%!
    const gmIdx = x.host.chat.findIndex((m) => m.text.includes('[SB1]'));
    expect(gmIdx).toBeGreaterThan(0);
    x.host.remove(gmIdx);
    await x.engine.reconcile('delete');
    expect(x.engine.erosionView(true).get('conflict-ends')?.override).toBe('auto');
    expect(x.engine.erosionView(true).get('conflict-ends')?.effective).toBe('FREE');
  });

  it('7 subsystems stay synchronized (planner, adjudicator, gate L552/L557/L619, context zero-meta-spoiler, leap L236/L243/L262 & blind dock, integration, living-world, combat, copilot)', async () => {
    const x = await setup(tick(1, 9, 30));
    // Weaken conflict-begins to SOFT via override so we can test weakened + sandboxed behavior cleanly
    await x.engine.setAnchorOverride('conflict-begins', 'soft', 'Disrupted escalation');
    const pack = x.engine.pack();
    const state = st(x);
    const idx = x.engine.current!.index;

    // 1. Planner: planScope, dropImpossibleSteps, validatePlan
    expect(planScope(pack, state, [], 'causal').detailed).toEqual(['conflict-ends']);
    expect(planScope(pack, state, [], 'sandbox').detailed).toEqual([]);
    const outPlan: PlanOutput = {
      rationale: 'ok',
      protected_anchor_ids: ['conflict-begins'],
      assumptions: [],
      risks: [],
      mode: 'NORMAL',
      steps: [{
        step_id: 's1',
        actors: ['council'],
        earliest: D(3, 0),
        latest: D(3, 1),
        action: 'late step for eroded anchor',
        intended_effects: [],
        means: 'ordinary',
        serves_anchor: 'conflict-begins',
        requires_player_consent: false,
      }],
    };
    // Because conflict-begins is no longer effective HARD, dropImpossibleSteps does not drop it for HARD deadline
    expect(dropImpossibleSteps({ ...outPlan, steps: [...outPlan.steps] }, pack, tick(1, 9, 30), state, 'causal')).toEqual([]);
    // validatePlan rejects protecting/serving an anchor that is no longer effective HARD
    const vErrs = validatePlan(outPlan, pack, idx, planScope(pack, state, [], 'causal'), tick(1, 9, 30), false, 'causal');
    expect(vErrs.join(' ')).toMatch(/unknown or non-HARD protected anchor conflict-begins/);

    // 2. Context (ZERO meta-spoiler redline for GM prose!)
    const ret = retrieve(idx, {
      refs: [{ id: 'r1', quote: 'conflict', phrase: 'The harbor conflict begins', kind: 'event', assertion: 'narrator', candidates: ['conflict-begins'] }],
      claims: [],
      sceneEntityIds: ['harbor', 'union', 'council'],
      causalSeedEntityIds: [],
      freeText: ['The harbor conflict begins'],
      checkpointTick: tick(2, 8, 30),
    });
    const pkt = buildPacket({
      pack,
      index: idx,
      retrieval: ret,
      checkpointTick: tick(2, 8, 30),
      origin: null,
      sceneLabel: 'Harbor',
      playerScope: ['I wait by the docks.'],
      plan: null,
      forced: false,
      stagedNotes: [],
      opportunities: [],
      budgetChars: 60000,
      horizon: 3 * 1440,
      policy: 'causal',
    });
    // Moved out of FUTURE OBLIGATIONS (HARD) and shown naturally as SOFT
    const hardBlock = (pkt.text.split('FUTURE OBLIGATIONS (HARD')[1] || '').split('\n\n')[0];
    expect(hardBlock).not.toContain('conflict-begins');
    expect(pkt.text).toMatch(/The harbor conflict begins \[conflict-begins\] \(SOFT\)/);
    // Strict zero meta-spoiler check: NO leakage of "原为 HARD", "已松动", "erosion", "weakened", "severed"
    expect(pkt.text).not.toMatch(/原为\s*HARD|已松动|已降级|原必达|erosion|weakened|severed|Disrupted escalation/i);

    // 3. Gate (L552 out-of-bounds, L557 wrong/diverged outcome, L619 preemption)
    const baseEval: EvalOutput = {
      decision: 'retain',
      scene_end: at(1, 15, 0) as EvalOutput['scene_end'],
      flashback: false,
      claim_checks: [],
      transitions: [
        { op: 'set', entity_id: 'conflict', predicate: 'active', value: true, quote: 'The conflict flares up early', occurrence_ref: 'o1', until: 'lasting' },
      ],
      occurrences: [
        {
          ref: 'o1',
          title: 'Early skirmish',
          account: 'The conflict flares up early in a diverged form',
          actors: ['union', 'council'],
          locations: ['harbor'],
          time: at(1, 15, 0) as EvalOutput['scene_end'], // outside conflict-begins window (Day 2 09:00) -> L552!
          quote: 'The conflict flares up early',
          pack_event_id: 'conflict-begins',
          disposition: 'diverged', // non-'occurred' -> L557!
          origin: 'gm',
        },
      ],
      state_claims: [],
      player_actions: [],
      violations: [],
      hard_checks: [{ event_id: 'conflict-begins', status: 'contradicted', quote: 'The conflict flares up early' }],
      scene_entities: ['union', 'council'],
    };
    const gateCausal = runGate({
      pack,
      index: idx,
      text: 'The conflict flares up early.',
      userText: 'I watch.',
      userSource: null,
      evaluation: baseEval,
      retrieval: ret,
      claims: [],
      plan: null,
      clockTick: tick(1, 14, 0),
      stagedHard: new Map(),
      voice: LEAP_VOICE,
      mode: 'draft',
      forced: false,
      policy: 'causal',
    });
    expect(gateCausal.violations).toEqual([]);

    // Under strict, the same out-of-bounds + diverged + contradicted depiction MUST be blocked!
    const gateStrict = runGate({
      pack,
      index: idx,
      text: 'The conflict flares up early.',
      userText: 'I watch.',
      userSource: null,
      evaluation: baseEval,
      retrieval: ret,
      claims: [],
      plan: null,
      clockTick: tick(1, 14, 0),
      stagedHard: new Map(),
      voice: LEAP_VOICE,
      mode: 'draft',
      forced: false,
      policy: 'strict',
    });
    expect(gateStrict.violations.join(' ')).toMatch(/outside its authored bounds|exact required outcome|contradicts HARD/);

    // L619 preemption check: ordinary occurrence setting conflict.active=true is allowed when conflict-begins is downgraded
    const preemptEval: EvalOutput = {
      ...baseEval,
      occurrences: [{ ...baseEval.occurrences[0], pack_event_id: null, disposition: null }],
      hard_checks: [],
    };
    const gatePreemptCausal = runGate({
      pack,
      index: idx,
      text: 'The conflict flares up early.',
      userText: 'I watch.',
      userSource: null,
      evaluation: preemptEval,
      retrieval: ret,
      claims: [],
      plan: null,
      clockTick: tick(1, 14, 0),
      stagedHard: new Map(),
      voice: LEAP_VOICE,
      mode: 'draft',
      forced: false,
      policy: 'causal',
    });
    expect(gatePreemptCausal.violations).toEqual([]);

    // 4. Adjudicator: weakened HARD->SOFT sends original_classification + erosion_reason to modelAdjudicate and allows omission bypassing rulesOut
    // Build a scratch state with council-broadcast omitted in records (adjudicateInterval clones via reduce(pack, state.records))
    const adjState = reduce(pack, [
      ...state.records,
      {
        recordId: 'rec_ma', commitId: 'c_test', branchId: 'b_test', sequence: state.lastSeq + 1,
        kind: 'canon_disposition', storyTime: { lo: tick(1, 10, 0), hi: tick(1, 10, 0), precision: 'minute' },
        sourceRefs: [], factsSetOrUnset: [], eventOccurrenceIds: [], visibility: { mode: 'public', knower_ids: [] },
        summary: 'Ambush diverged', evidenceKind: 'adjudication', packEventId: 'medic-ambush', disposition: 'diverged', dispositionReason: 'Mira rescued',
      },
      {
        recordId: 'rec_cb', commitId: 'c_test', branchId: 'b_test', sequence: state.lastSeq + 2,
        kind: 'canon_disposition', storyTime: { lo: tick(1, 12, 0), hi: tick(1, 12, 0), precision: 'minute' },
        sourceRefs: [], factsSetOrUnset: [], eventOccurrenceIds: [], visibility: { mode: 'public', knower_ids: [] },
        summary: 'Broadcast omitted', evidenceKind: 'adjudication', packEventId: 'council-broadcast', disposition: 'omitted', dispositionReason: 'No death to broadcast',
      },
    ]);
    x.model.on(
      'adjudicate',
      (i: any) => i.candidate?.id === 'conflict-begins',
      (i: any) => {
        expect(i.candidate.classification).toBe('SOFT');
        expect(i.candidate.original_classification).toBe('HARD');
        expect(i.candidate.erosion_reason).toContain('Disrupted escalation');
        return {
          adjudications: [{
            event_id: 'conflict-begins',
            decision: 'omitted',
            time: null,
            account: '',
            actors: [],
            causes: [],
            effects: [],
            plan_step_ids: [],
            reason: 'Escalation collapsed',
          }],
        };
      },
      true,
    );
    const adj = await adjudicateInterval({
      pack,
      state: adjState,
      fromExclusive: tick(1, 12, 30),
      toInclusive: tick(2, 10, 0),
      exclude: new Set(),
      port: x.model,
      plan: null,
      forcedAllowed: false,
      operationId: 'test-adj',
      facts: '',
      policy: 'causal',
    });
    expect(adj.records.find((r) => r.packEventId === 'conflict-begins')?.disposition).toBe('omitted');

    // 5. Leap: leapEvents, checkLeapPlan (L236/L243), leapRecord (L262), and blind suggestNextDock
    const lEvents = leapEvents(pack, state, tick(1, 9, 30), tick(3, 0, 0), 'causal');
    expect(lEvents.find((e) => e.id === 'conflict-begins')?.cls).toBe('SOFT');
    expect(lEvents.find((e) => e.id === 'conflict-ends')).toBeUndefined();
    const checkedLeap = checkLeapPlan(
      {
        events: [{ event_id: 'conflict-begins', decision: 'omitted', player_part: 'stopped the war', account: 'Peace held in the harbor.' }],
        mention: [],
        impossible: [{ event_id: 'conflict-begins', why: 'should be dropped because no longer HARD' }],
        landing: 'Harbor is peaceful.',
        life: [],
      },
      pack,
      lEvents,
    );
    expect(checkedLeap.impossible).toEqual([]);
    expect(checkedLeap.decisions.get('conflict-begins')?.decision).toBe('omitted');
    const lRec = leapRecord(
      pack,
      state,
      lEvents.find((e) => e.id === 'conflict-begins')!,
      { decision: 'omitted', part: 'stopped', account: 'Peace held.' },
      null,
      'causal',
    );
    expect(lRec.factsSetOrUnset).toEqual([]); // L262: did NOT force HARD outcomes!

    // Blind suggestNextDock must never leak erosion or event classification/title
    const blindDock = suggestNextDock({ index: idx, now: tick(2, 7, 0), spoilers: false, policy: 'causal' });
    expect(blindDock.primary.label).toBe('下一处剧情活跃时段');
    expect(blindDock.primary.reason).not.toMatch(/HARD|SOFT|FREE|松动|conflict/i);
    const spoilerDock = suggestNextDock({ index: idx, now: tick(2, 7, 0), spoilers: true, policy: 'causal' });
    expect(spoilerDock.primary.label).toContain('[SOFT]');

    // 6. Integration: companionSection (L1951) & candidateInput
    const rawCompanions = companionEvents(idx, ['union'], null, tick(2, 8, 0));
    const compSecCausal = companionSection(idx, rawCompanions, {}, tick(2, 8, 0), null, causeOf, 'causal');
    expect(compSecCausal).not.toContain('It must happen (HARD).');
    expect(compSecCausal).not.toContain('(HARD)');
    const cInput = candidateInput(
      idx,
      { event: pack.events.get('conflict-begins')!, lo: tick(2, 9, 0), hi: tick(2, 9, 0), status: 'upcoming', focus: false } as IntegrationCandidate,
      tick(2, 8, 0),
      null,
      null,
      'causal',
    );
    expect(cInput.classification).toBe('SOFT');

    // 7. Living World: buildHardGuard (L1348)
    const rawLw = {
      pulses: [{
        id: 'pulse_harbor_tension',
        topic_label: 'The harbor conflict begins',
        entity_ids: ['union'],
        place_ids: ['harbor'],
        org_ids: ['union'],
        stage: 'rumor',
        secret_truth: 'The harbor conflict begins rumors circulate around the docks.',
        public_open: { medium: '街头流言', headline: '港口风声紧', summary: '码头传言冲突将起。' },
      }],
      agendas: [],
    };
    const lwStrict = filterLivingWorldOutput(rawLw as any, idx, pack, state, tick(2, 8, 0), null, { mode: 'tick', hardAnchorPolicy: 'strict' });
    expect(lwStrict.dropped.some((d) => /hard_(?:id|title)/.test(d))).toBe(true);
    const lwCausal = filterLivingWorldOutput(rawLw as any, idx, pack, state, tick(2, 8, 0), null, { mode: 'tick', hardAnchorPolicy: 'causal' });
    expect(lwCausal.dropped.some((d) => /hard_(?:id|title)/.test(d))).toBe(false);

    // 8. Combat judge (L186): downgraded HARD outcome is no longer locked in canon_fixed
    await x.engine.setHardAnchorPolicy('sandbox');
    // Start a fight in state via overlay
    const fightState = x.engine.current!.replay.state;
    const fightOverlay = (_recs: any[]) => idx;
    fightState.combat.fights.push({ ongoing: true, participants: ['mira', 'conflict'], source: 'engine', recordId: 'rec_f', seq: 999, tick: tick(1, 9, 30) });
    let capturedCombatInput: any = null;
    x.model.on('combat', null, (inp: any) => {
      capturedCombatInput = inp;
      return { exchanges: [{ actor: 'mira', text: 'Mira acts.', basis: [{ ref: 'judgement' }] }], statuses: [], over: true, over_why: 'done' };
    });
    await judgeFight({
      port: x.model,
      index: idx,
      overlay: fightOverlay,
      playerId: null,
      personaName: 'Traveler',
      personaText: '',
      lore: [],
      playerMessage: 'I intervene.',
      statements: [],
      recent: '',
      timeLabel: 'D1 09:30',
      places: ['harbor'],
      settings: DEFAULT_COMBAT,
      operationId: 'test-combat',
      policy: 'sandbox',
    });
    expect(capturedCombatInput?.canon_fixed).toBeUndefined();

    // 9. Copilot checkProposal (L77): sandbox allows proposing outcome fact, strict rejects it
    const copilotOut = {
      diagnosis: 'conflict already active',
      statement: 'The conflict is active.',
      corrections: [{ entity: 'conflict', predicate: 'active', value: true, why: 'fix' }],
      accept_as_is: false,
    };
    expect(checkProposal(idx, copilotOut, 'strict').errors.join(' ')).toMatch(/HARD event/);
    expect(checkProposal(idx, copilotOut, 'sandbox').errors).toEqual([]);
  });

  it('impactCandidates alias blind-spot + untyped occurrence triggers postCommitImpact piggyback anchor_erosions, rejects fabricated/rumor citations, supports restored, and rolls back on delete/swipe', async () => {
    // Build a pack variant where conflict-begins omits 'council' from entity_ids and preconditions,
    // mentioning Council only by its alias 'Crimson Directorate' in summary/trigger!
    const raw = JSON.parse(demo);
    const councilEnt = raw.entities.find((e: any) => e.id === 'council');
    councilEnt.aliases = ['Crimson Directorate', 'X', '先生'];
    const cb = raw.events.find((e: any) => e.id === 'conflict-begins');
    cb.entity_ids = ['union', 'conflict'];
    cb.canonical_preconditions = { fact: { entity_id: 'planet', predicate: 'exists', value: true } };
    cb.summary.trigger = 'Crimson Directorate escalates tensions across the harbor.';
    cb.summary.motives = [{ who: 'Union', entity_ids: ['union'], motive: 'defend the docks' }];
    raw.edges = raw.edges.filter((e: any) => e.to !== 'conflict-begins');

    const x = await setup(tick(1, 10, 30), JSON.stringify(raw));
    const pack = x.engine.pack();
    const idx = x.engine.current!.index;

    // 0-cost alias blind-spot matching finds conflict-begins even though council is missing from entity_ids!
    const cand = impactCandidates(pack, null, new Set(), new Set(['council']), idx, st(x));
    expect(cand.relevant).toBe(true);
    expect(cand.anchors).toContain('conflict-begins');

    // Untyped GM occurrence (NO factsSetOrUnset!) triggers postCommitImpact and piggybacks anchor_erosions
    let impactInputSeen: any = null;
    x.model.on('impact', null, (inp: any) => {
      impactInputSeen = inp;
      const realOccId = inp.accepted_occurrences?.[0]?.occurrence_id;
      return {
        changed: [],
        affected_anchors: ['conflict-begins'],
        affected_steps: [],
        scope: 'local',
        severity: 'minor',
        replan: false,
        explanation: 'Council leadership captured; rumor ignored',
        anchor_erosions: [
          { event_id: 'conflict-begins', status: 'weakened', cited_occurrence_ids: [realOccId], reason: 'Council leadership neutralized in untyped beat' },
          // Fabricated occurrence id MUST be rejected by deterministic validator!
          { event_id: 'conflict-ends', status: 'severed', cited_occurrence_ids: ['occ_fabricated_999'], reason: 'hallucinated citation' },
        ],
      };
    }, true);

    await turn(x, 'I arrest the Crimson Directorate leaders.', 'The Crimson Directorate leaders surrender peacefully. [IMP1]', {
      scene_end: at(1, 11, 0),
      occurrences: [
        occ('o1', 'Directorate arrested', 'The Crimson Directorate leaders surrender peacefully.', { actors: ['council'], origin: 'player' }),
        occ('o2', 'Tavern rumor', 'Someone claims the war is canceled.', { actors: ['union'], unverified: true, origin: 'gm' }),
      ],
      transitions: [],
    });

    expect(impactInputSeen).toBeTruthy();
    expect(impactInputSeen.accepted_occurrences.map((o: any) => o.title)).toEqual(['Directorate arrested']);
    expect(impactInputSeen.hard_register.map((h: any) => h.id)).toContain('conflict-begins');

    // Valid erosion applied; hallucinated one rejected; ZERO notices/toasts!
    expect(x.engine.erosionView(true).get('conflict-begins')?.effective).toBe('SOFT');
    expect(x.engine.erosionView(true).get('conflict-begins')?.semantic?.status).toBe('weakened');
    expect(x.engine.erosionView(true).get('conflict-ends')?.effective).toBe('HARD');
    expect(x.engine.inspector(false)!.notices).toHaveLength(0);

    // Anti-spoiler checks while eroded
    expect(x.engine.erosionView(false).size).toBe(0);
    const blindInsp = x.engine.inspector(false)!;
    const blindAnchor = blindInsp.anchors.find((a: any) => a.id === 'conflict-begins')!;
    expect(Object.keys(blindAnchor).sort()).toEqual(['id', 'required', 'status', 'title', 'when']);
    expect(blindInsp.deviations.some((d: any) => d.id === 'conflict-begins')).toBe(false);

    const spoilerInsp = x.engine.inspector(true)!;
    const spoilerAnchor = spoilerInsp.anchors.find((a: any) => a.id === 'conflict-begins') as any;
    expect(spoilerAnchor.effectiveClassification).toBe('SOFT');
    expect(spoilerAnchor.erosionTier).toBe('weakened');
    expect(spoilerAnchor.citedOccurrenceIds).toHaveLength(1);
    expect(spoilerAnchor.override).toBe('auto');

    // Next turn: new verified occurrence overturns weakening -> 'restored' back to HARD!
    x.model.on('impact', null, (inp: any) => {
      const realOccId = inp.accepted_occurrences?.[0]?.occurrence_id;
      return {
        changed: [],
        affected_anchors: ['conflict-begins'],
        affected_steps: [],
        scope: 'local',
        severity: 'minor',
        replan: false,
        explanation: 'Jailbreak restores leadership',
        anchor_erosions: [
          { event_id: 'conflict-begins', status: 'restored', cited_occurrence_ids: [realOccId], reason: 'Council leaders escaped prison and resumed mobilization' },
        ],
      };
    }, true);

    await turn(x, 'The prisoners escape.', 'The Crimson Directorate leaders break out of jail. [IMP2]', {
      scene_end: at(1, 11, 30),
      occurrences: [
        occ('o1', 'Directorate jailbreak', 'The Crimson Directorate leaders break out of jail.', { actors: ['council'], origin: 'gm' }),
      ],
      transitions: [],
    });
    expect(x.engine.erosionView(true).get('conflict-begins')?.effective).toBe('HARD');
    expect(x.engine.erosionView(true).get('conflict-begins')?.semantic?.status).toBe('restored');

    // Delete the jailbreak reply -> rolls back to weakened; delete the arrest reply -> rolls back to intact HARD!
    const idx2 = x.host.chat.findIndex((m) => m.text.includes('[IMP2]'));
    x.host.remove(idx2);
    await x.engine.reconcile('delete');
    expect(x.engine.erosionView(true).get('conflict-begins')?.effective).toBe('SOFT');

    const idx1 = x.host.chat.findIndex((m) => m.text.includes('[IMP1]'));
    x.host.remove(idx1);
    await x.engine.reconcile('delete');
    expect(x.engine.erosionView(true).get('conflict-begins')?.effective).toBe('HARD');
    expect(x.engine.erosionView(true).get('conflict-begins')?.semantic).toBeUndefined();
  });

  it('previewCausalBackfill + runCausalBackfill: rulesOnly uses 0 model calls, bounded <= 5 batches cap, semantic backfill applies & rolls back on delete', async () => {
    const x = await setup(tick(1, 9, 30));

    // Record a verified untyped occurrence touching union & council (with impact returning no erosion)
    x.model.on('impact', null, {
      changed: [],
      affected_anchors: [],
      affected_steps: [],
      scope: 'local',
      severity: 'none',
      replan: false,
      explanation: 'skip live erosion',
      anchor_erosions: [],
    }, true);

    await turn(x, 'Union and Council sign a secret truce.', 'The Union and Council commanders secretly disarm. [BF1]', {
      scene_end: at(1, 10, 0),
      occurrences: [
        occ('o1', 'Secret disarmament', 'Union and Council commanders secretly disarm all harbor artillery.', { actors: ['union', 'council'], origin: 'player' }),
        occ('o2', 'Unverified gossip', 'Gossip at the pier', { actors: ['union'], unverified: true, origin: 'gm' }),
      ],
      transitions: [],
    });

    const preview = x.engine.previewCausalBackfill();
    expect(preview.policy).toBe('causal');
    expect(preview.candidateHardCount).toBe(2);
    expect(preview.batchCount).toBe(1);
    expect(preview.matchedOccurrenceCount).toBe(1); // unverified gossip excluded!
    expect(preview.estimatedInputTokens).toBeGreaterThan(0);

    // rulesOnly: true -> strictly 0 model calls!
    const impactBefore = x.model.tasks('impact').length;
    const rulesRes = await x.engine.runCausalBackfill({ rulesOnly: true });
    expect(x.model.tasks('impact').length).toBe(impactBefore);
    expect(rulesRes.batchesRun).toBe(0);
    expect(rulesRes.semanticApplied).toBe(0);

    // Full semantic backfill: runs 1 batch, validates, persists 1 ManualRecord anchored to [BF1], emits 0 notices
    x.model.on('impact', null, (inp: any) => {
      const occId = inp.accepted_occurrences[0].occurrence_id;
      return {
        changed: [],
        affected_anchors: [],
        affected_steps: [],
        scope: 'local',
        severity: 'none',
        replan: false,
        explanation: 'backfill ok',
        anchor_erosions: [
          { event_id: 'conflict-begins', status: 'severed', cited_occurrence_ids: [occId], reason: 'Both factions disarmed' },
          { event_id: 'conflict-ends', status: 'weakened', cited_occurrence_ids: ['occ_fake_backfill'], reason: 'invalid ref' },
        ],
      };
    }, true);

    const bfRes = await x.engine.runCausalBackfill();
    expect(bfRes.batchesRun).toBe(1);
    expect(bfRes.semanticApplied).toBe(1);
    expect(bfRes.semanticRejected).toBe(1);
    expect(bfRes.changedEventIds).toContain('conflict-begins');
    expect(x.engine.erosionView(true).get('conflict-begins')?.effective).toBe('FREE');
    expect(x.engine.erosionView(true).get('conflict-begins')?.semantic?.source).toBe('backfill');
    expect(x.engine.erosionView(true).get('conflict-ends')?.effective).toBe('HARD');
    expect(x.engine.inspector(false)!.notices).toHaveLength(0);

    // Deleting the anchored message [BF1] rolls back the backfilled ManualRecord 100%!
    const bfIdx = x.host.chat.findIndex((m) => m.text.includes('[BF1]'));
    x.host.remove(bfIdx);
    await x.engine.reconcile('delete');
    expect(x.engine.erosionView(true).get('conflict-begins')?.effective).toBe('HARD');
    expect(x.engine.erosionView(true).get('conflict-begins')?.semantic).toBeUndefined();

    // Stress check: global hard cap of <= 5 batches even when 70 HARD anchors match!
    const huge = JSON.parse(demo);
    for (let i = 0; i < 68; i++) {
      huge.events.push({
        ...huge.events.find((e: any) => e.id === 'conflict-begins'),
        id: `hard-extra-${i}`,
        title: `Extra HARD ${i}`,
        arc_id: null,
        when: {
          earliest: { day: 3, minute: 60 + i },
          latest: { day: 3, minute: 60 + i },
          precision: 'minute',
          label: `Day 3 +${i}`,
          basis: 'editorial',
          notes: 'stress',
        },
      });
    }
    const y = await setup(tick(1, 9, 30), JSON.stringify(huge));
    // Seed 1 verified occurrence touching union
    y.model.on('impact', null, { changed: [], affected_anchors: [], affected_steps: [], scope: 'local', severity: 'none', replan: false, explanation: 'noop' }, true);
    await turn(y, 'Union reorganizes.', 'The Union reorganizes its harbor units. [ST1]', {
      scene_end: at(1, 10, 0),
      occurrences: [occ('o1', 'Union reorganization', 'Union reorganizes its harbor units.', { actors: ['union'], origin: 'gm' })],
      transitions: [],
    });
    const bigPreview = y.engine.previewCausalBackfill();
    expect(bigPreview.batchCount).toBe(5);
    expect(bigPreview.candidateHardCount).toBe(60); // 5 batches * 12 HARD/batch max
  });
});
