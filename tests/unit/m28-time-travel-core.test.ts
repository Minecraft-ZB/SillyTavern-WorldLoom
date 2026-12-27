import { describe, expect, it } from 'vitest';
import {
  PULSE_ACTIVE_MAX,
  WorldIndex,
  activeTimelineRecords,
  basisHashForAnchor,
  captureTravelerCarryBundle,
  cloneWorldState,
  collectVectorEligibleByIds,
  collectVectorEligibleItems,
  computePlayerAccess,
  detectFogDiscoveriesInText,
  emptyLivingWorldPrefs,
  emptyTemporalState,
  formatLeapTag,
  isOccurrenceVectorEligible,
  isRecordFogVeiled,
  isTickInFutureFog,
  isTravelerEntity,
  ledgerContext,
  parseLeap,
  projectLivingWorldView,
  reduce,
  reduceLivingWorld,
  selectVisibleRumorsForContext,
  temporalStateSignature,
  type CanonPack,
  type FutureFogSegment,
  type HostPort,
  type LedgerRecord,
  type LivingWorldBatch,
  type LivingWorldState,
  type TemporalState,
  type TravelerAssetItem,
  type TravelerMemoryEntry,
  type WorldPulse,
} from '../../src/core';
import { projectEntityDomainSlice } from '../../src/core/domain/entity-slice';
import { applyRecord, emptyState, factAt, type WorldState } from '../../src/core/domain/reducer';
import type { Occurrence, PackEntity } from '../../src/core/domain/types';
import { sha256 } from '../../src/core/domain/util';
import { hostileDue, roll } from '../../src/core/hostility/turn';
import { buildPacket, retrieve, type ClaimInput, type PacketInput } from '../../src/core/runtime/context';
import { batchEvaluateOrgScalesAt, entitySnapshotAt } from '../../src/core/runtime/entity-slice';
import { runGate, type EvalOutput } from '../../src/core/runtime/gate';
import { validatePlan, type PlanOutput, type PlanScope } from '../../src/core/runtime/planner';
import { baseKey, replay, stateHash } from '../../src/core/runtime/replay';
import type { Interpretation, ManualRecord, RecordDraft, SourceEntry } from '../../src/core/runtime/types';
import { playerVoice } from '../../src/core/runtime/voice';
import {
  directParents,
  planLanes,
  recallLivingWorldRumors,
  recallTravelerPrivateMemories,
  type Result as RecallResult,
} from '../../src/hosts/sillytavern/live-recall';
import { at, D, makeEngine, tick } from './fake';
import { demoRaw, load, ordinary } from './helpers';

// -------------------------------------------------------------------------------------------------
// Shared Original Fictional Fixtures (Zero Third-Party Proper Nouns / Zero Network Calls)

const PLAYER_ID = 'rt.player.hero';
const ALLY_ID = 'ally_lin';
const NATIVE_ID = 'mira';
const ORG_ID = 'union';
const ORIGIN = { y: 2026, m: 3, d: 1 };

function makeM28RawPack(): CanonPack {
  const raw = demoRaw();
  const src = raw.sources[0].id;
  raw.coverage.end = { day: 80, minute: 0 };

  const extraPreds: CanonPack['predicates'] = [
    { id: 'status', description: 'current entity status', value_type: 'string' },
    { id: 'location', description: 'current location', value_type: 'entity_ref' },
    { id: 'holder', description: 'entity holding an object', value_type: 'entity_ref' },
    { id: 'members', description: 'organization members', value_type: 'entity_set' },
    { id: 'leader', description: 'organization leader', value_type: 'entity_ref' },
    { id: 'controlled_by', description: 'place controlled by org', value_type: 'entity_ref' },
    { id: 'secret_note', description: 'personal traveler note', value_type: 'string' },
  ];
  for (const pr of extraPreds) {
    if (!raw.predicates.some((p) => p.id === pr.id)) raw.predicates.push(pr);
  }

  const extraEntities: PackEntity[] = [
    {
      id: ALLY_ID,
      name: 'Lin Lan',
      aliases: ['林岚'],
      kind: 'person',
      static_description: 'A calm navigator who accompanies the player across expeditions.',
      source_refs: [src],
      aspects: {
        mind: {
          deliberation: 'habitual',
          sharpness: 'sharp',
          approach: 'Checks tide charts and guard schedules before acting.',
        },
        abilities: [
          {
            id: 'ab_star_compass',
            name: 'Starlight Compass',
            gist: 'Reads faint temporal eddies and sea currents.',
            text: 'Can orient even inside dense fog.',
            parts: [{ part: 'effect', text: 'Locates landmarks reliably.' }],
            source_refs: [src],
          },
        ],
      },
    },
    {
      id: 'item_brass_key',
      name: 'Brass Belltower Key',
      aliases: ['黄铜钟楼钥匙'],
      kind: 'object',
      static_description: 'An engraved key to the harbor belltower.',
      source_refs: [src],
    },
    {
      id: 'fort_north',
      name: 'North Bastion',
      aliases: ['北岸堡垒'],
      kind: 'place',
      static_description: 'Northern seawall fortification.',
      source_refs: [src],
    },
    {
      id: 'belltower',
      name: 'Clockwork Belltower',
      aliases: ['钟楼'],
      kind: 'place',
      static_description: 'Old coastal belltower overlooking the pier.',
      source_refs: [src],
    },
  ];
  for (const e of extraEntities) {
    if (!raw.entities.some((x) => x.id === e.id)) raw.entities.push(e);
  }

  // Give Mira a mind aspect so planMinds triggers on her during engine turns
  const mira = raw.entities.find((e) => e.id === NATIVE_ID)!;
  mira.aspects = {
    ...(mira.aspects || {}),
    mind: {
      deliberation: 'habitual',
      sharpness: 'sharp',
      approach: 'Prioritizes injured patients and notices inconsistencies cautiously.',
    },
  };

  // Add a night danger node on harbor for hostility epoch-salt testing
  raw.combat!.nodes!.push({
    id: 'cb-harbor-raiders',
    kind: 'danger',
    name: 'Harbor raiders',
    gist: 'Smuggler raiders patrol the foggy breakwater after dusk.',
    text: 'Armed raiders ambush solitary travelers along the northern quay.',
    hours: { from: '20:00', to: '04:00' },
    frequency: 'common',
    source_refs: [src],
  } as never);
  const harbor = raw.entities.find((e) => e.id === 'harbor')!;
  (harbor.aspects ||= {}).setting = [
    ...(harbor.aspects.setting || []),
    { node: 'cb-harbor-raiders', label: 'danger' },
  ];

  // Add a late HARD anchor event around D26 and another around D45
  raw.arcs[0].event_ids.push('ev_d26_storm', 'ev_d45_treaty');
  raw.events.push(
    {
      id: 'ev_d26_storm',
      title: 'Breakwater Signal Raid',
      classification: 'HARD',
      when: {
        earliest: { day: 25, minute: 480 },
        latest: { day: 27, minute: 1200 },
        precision: 'range',
        label: 'Day 25–27',
        basis: 'editorial',
        notes: 'Synthetic M28 fixture timing.',
      },
      summary: 'Raiders strike the harbor signal beacon on Day 26.',
      required_description: 'The signal raid erupts at the harbor on Day 26.',
      entity_ids: [NATIVE_ID, ORG_ID, 'harbor'],
      location_ids: ['harbor'],
      arc_id: 'harbor-conflict',
      canonical_preconditions: { all: [] },
      outcomes: [{ entity_id: 'conflict', predicate: 'active', value: true }],
      canonical_effects: [
        { op: 'set', fact: { entity_id: 'conflict', predicate: 'active', value: true }, until: 'lasting' },
      ],
      visibility: { mode: 'public', knower_ids: [] },
      participation: { offer: 'when_relevant', hook: 'Alert arrives from the breakwater.' },
      source_refs: [src],
      author_note: 'Synthetic M28 test HARD anchor.',
    },
    {
      id: 'ev_d45_treaty',
      title: 'Harbor Accord Signing',
      classification: 'HARD',
      when: {
        earliest: { day: 44, minute: 480 },
        latest: { day: 46, minute: 1200 },
        precision: 'range',
        label: 'Day 44–46',
        basis: 'editorial',
        notes: 'Synthetic M28 fixture timing.',
      },
      summary: 'The harbor factions sign an emergency truce.',
      required_description: 'The harbor accord is signed by Day 46.',
      entity_ids: [ORG_ID, 'council', 'harbor'],
      location_ids: ['harbor'],
      arc_id: 'harbor-conflict',
      canonical_preconditions: { all: [] },
      outcomes: [{ entity_id: 'harbor', predicate: 'broadcast', value: true }],
      canonical_effects: [
        { op: 'set', fact: { entity_id: 'harbor', predicate: 'broadcast', value: true }, until: 'lasting' },
      ],
      visibility: { mode: 'public', knower_ids: [] },
      participation: { offer: 'when_relevant', hook: 'Factions summon delegates.' },
      source_refs: [src],
      author_note: 'Synthetic M28 test HARD anchor.',
    },
  );

  ordinary(raw);
  return raw;
}

function makeEntry(index: number, role: 'user' | 'gm', messageId: string, text: string, variantId = 'v0'): SourceEntry {
  return {
    index,
    messageId,
    variantId,
    contentHash: sha256(`${role}\u0000${text}`),
    role,
    name: role,
    text,
  };
}

function makeDraft(patch: Partial<RecordDraft> & Pick<RecordDraft, 'recordId' | 'kind'>): RecordDraft {
  return {
    storyTime: { lo: tick(1, 8, 0), hi: tick(1, 8, 0), precision: 'minute' },
    sourceRefs: [],
    factsSetOrUnset: [],
    eventOccurrenceIds: (patch.occurrences || []).map((o) => o.occurrenceId),
    visibility: { mode: 'public', knower_ids: [] },
    summary: patch.summary || patch.kind,
    evidenceKind: 'direct',
    ...patch,
  };
}

function makeLedgerRecord(
  patch: Partial<LedgerRecord> & Pick<LedgerRecord, 'recordId' | 'kind' | 'sequence'>,
): LedgerRecord {
  return {
    commitId: patch.commitId || `cmt_${patch.sequence}`,
    branchId: 'main',
    storyTime: { lo: tick(1, 8, 0), hi: tick(1, 8, 0), precision: 'minute' },
    sourceRefs: [],
    factsSetOrUnset: [],
    eventOccurrenceIds: (patch.occurrences || []).map((o) => o.occurrenceId),
    visibility: { mode: 'public', knower_ids: [] },
    summary: patch.summary || patch.kind,
    evidenceKind: 'direct',
    ...patch,
  };
}

function makeOcc(
  overrides: Partial<Occurrence> & Pick<Occurrence, 'occurrenceId' | 'title' | 'account'>,
): Occurrence {
  return {
    actors: [NATIVE_ID],
    affected: [],
    locations: ['harbor'],
    time: { lo: tick(10, 9, 0), hi: tick(10, 9, 0), precision: 'minute' },
    outcome: [],
    causes: [],
    refPhrases: [overrides.title],
    origin: 'gm',
    visibility: { mode: 'public', knower_ids: [] },
    ...overrides,
  };
}

function makeInterp(entry: SourceEntry, records: RecordDraft[], extra: Partial<Interpretation> = {}): Interpretation {
  const maxTick = records.reduce((m, r) => Math.max(m, r.storyTime.lo), tick(1, 8, 0));
  return {
    key: baseKey(entry),
    commitId: `cmt_${entry.messageId}`,
    messageId: entry.messageId,
    variantId: entry.variantId,
    contentHash: entry.contentHash,
    role: entry.role === 'user' ? 'user' : 'gm',
    origin: 'engine_commit',
    basisStateHash: '',
    records,
    stateClaims: [],
    playerActions: [],
    intents: [],
    dependsOn: [],
    offscreenBasis: [],
    sceneEntities: [],
    flashback: false,
    warnings: [],
    sceneEnd: entry.role === 'user' ? null : { lo: maxTick, hi: maxTick, precision: 'minute' },
    createdAt: 1000,
    ...extra,
  };
}

function makeBootstrapDrafts(): RecordDraft[] {
  return [
    makeDraft({
      recordId: 'boot_clock',
      kind: 'initial_bootstrap',
      storyTime: { lo: tick(1, 8, 0), hi: tick(1, 8, 0), precision: 'minute' },
      factsSetOrUnset: [
        { op: 'set', entity_id: NATIVE_ID, predicate: 'alive', value: true },
        { op: 'set', entity_id: NATIVE_ID, predicate: 'status', value: 'calm_d1' },
        { op: 'set', entity_id: ALLY_ID, predicate: 'alive', value: true },
        { op: 'set', entity_id: ALLY_ID, predicate: 'status', value: 'ready_d1' },
        { op: 'set', entity_id: ORG_ID, predicate: 'exists', value: true },
        { op: 'set', entity_id: ORG_ID, predicate: 'members', value: [NATIVE_ID] },
      ],
    }),
    makeDraft({
      recordId: 'boot_player',
      kind: 'persona_seed',
      storyTime: { lo: tick(1, 8, 0), hi: tick(1, 8, 0), precision: 'minute' },
      runtimeEntities: [
        { id: PLAYER_ID, name: 'Shen Yan', aliases: ['沈砚'], kind: 'person', description: 'Harbor cartographer.' },
      ],
      factsSetOrUnset: [
        { op: 'set', entity_id: PLAYER_ID, predicate: 'alive', value: true },
        { op: 'set', entity_id: PLAYER_ID, predicate: 'location', value: 'harbor' },
      ],
    }),
  ];
}

// -------------------------------------------------------------------------------------------------
// 1. Zero stateHash Drift (Non-Time-Travel vs Empty TemporalState)

describe('M28 0 stateHash drift between non-time-travel state and empty temporal state', () => {
  it('produces 100% bit-identical stateHash for temporal=undefined and temporal=emptyTemporalState() across empty and rich states', () => {
    const pack = load(makeM28RawPack());

    // Empty initial state
    const emptyA = emptyState(pack);
    const emptyB = cloneWorldState(emptyA);
    emptyB.temporal = emptyTemporalState();

    expect(temporalStateSignature(undefined)).toBe('');
    expect(temporalStateSignature(emptyTemporalState())).toBe('');
    expect(stateHash(emptyA)).toBe(stateHash(emptyB));

    // Rich non-time-travel state (facts, dispositions, occurrences, grudges, causalErosions, orgGrowth)
    const richRecords: LedgerRecord[] = [
      ...makeBootstrapDrafts().map((d, i) => ({ ...d, sequence: i + 1, branchId: 'main', commitId: 'boot' })),
      makeLedgerRecord({
        recordId: 'rec_d14_rich',
        kind: 'canon_occurrence',
        sequence: 3,
        storyTime: { lo: tick(14, 10, 0), hi: tick(14, 10, 0), precision: 'minute' },
        packEventId: 'ev_d26_storm',
        disposition: 'occurred',
        factsSetOrUnset: [{ op: 'set', entity_id: NATIVE_ID, predicate: 'status', value: 'on_duty' }],
        occurrences: [makeOcc({ occurrenceId: 'occ_d14', title: 'Dockside Patrol', account: 'Routine watch.', time: { lo: tick(14, 10, 0), hi: tick(14, 10, 0), precision: 'minute' } })],
        causalErosions: [{ eventId: 'ev_d45_treaty', mode: 'override', override: 'soft', reason: 'test', source: 'ui' }],
        orgGrowth: [{ orgId: ORG_ID, mode: 'delta', weightDelta: 15, source: 'ui', note: 'expansion' }],
      }),
    ];
    const richA = reduce(pack, richRecords);
    const richB = cloneWorldState(richA);
    richB.temporal = emptyTemporalState();

    expect(richA.temporal).toBeUndefined();
    expect(stateHash(richA)).toBe(stateHash(richB));

    // Once temporal state becomes non-empty, signature and stateHash deterministically diverge
    const richWithAnchor = cloneWorldState(richA);
    applyRecord(
      richWithAnchor,
      makeLedgerRecord({
        recordId: 'rec_anchor',
        kind: 'save_anchor',
        sequence: 4,
        storyTime: { lo: tick(14, 10, 0), hi: tick(14, 10, 0), precision: 'minute' },
        temporal: {
          kind: 'save_anchor',
          id: 'anc_1',
          tick: tick(14, 10, 0),
          label: 'D14 Safe Pier',
          travelerEntityIds: [PLAYER_ID],
        },
      }),
    );
    expect(temporalStateSignature(richWithAnchor.temporal)).not.toBe('');
    expect(stateHash(richWithAnchor)).not.toBe(stateHash(richA));
  });
});

// -------------------------------------------------------------------------------------------------
// 2. Fork & Ghost (`timeline_reset`): Lossless Rollback + Anti-Zombie + Atomic Delete Restoration

describe('M28 Fork & Ghost (timeline_reset): lossless D38→D14 rollback, zero zombie resurrection, and atomic delete restore', () => {
  it('clears all D26 settled events/facts/grudges/causalErosions/orgGrowth, prevents resurrection when new branch β reaches D26–D38, archives α in ghostConduits, and atomically restores D38 upon deleting the reset message', () => {
    const pack = load(makeM28RawPack());
    const bootstrap = makeBootstrapDrafts();

    const m1 = makeEntry(0, 'gm', 'm_d14', 'Day 14: Harbor is peaceful before the storm.');
    const m2 = makeEntry(1, 'gm', 'm_d26', 'Day 26: Signal Raid erupts; Union expands; raider swears grudge.');
    const m3 = makeEntry(2, 'gm', 'm_d38', 'Day 38: Aftermath in the ruined pier.');
    const m4 = makeEntry(3, 'user', 'm_rewind', 'Rewind back to Day 14 with Shen Yan and Lin Lan.');
    const m5 = makeEntry(4, 'gm', 'm_beta_d26', 'Beta Day 26: Quiet fog over the harbor; no raid occurs.');
    const m6 = makeEntry(5, 'gm', 'm_beta_d38', 'Beta Day 38: Harbor thrives peacefully.');

    const store: Record<string, Interpretation[]> = {};
    const put = (e: SourceEntry, interp: Interpretation) => {
      store[baseKey(e)] = [interp];
    };

    // D14 baseline (before fork)
    put(
      m1,
      makeInterp(m1, [
        makeDraft({
          recordId: 'rec_d14_base',
          kind: 'world_event',
          storyTime: { lo: tick(14, 9, 0), hi: tick(14, 9, 0), precision: 'minute' },
          factsSetOrUnset: [
            { op: 'set', entity_id: NATIVE_ID, predicate: 'status', value: 'peaceful_d14' },
            { op: 'set', entity_id: ALLY_ID, predicate: 'status', value: 'steady_d14' },
          ],
          occurrences: [
            makeOcc({
              occurrenceId: 'occ_d14_tea',
              title: 'D14 Morning Briefing',
              account: 'Routine morning briefing at Harbor.',
              actors: [PLAYER_ID, NATIVE_ID, ALLY_ID],
              time: { lo: tick(14, 9, 0), hi: tick(14, 9, 0), precision: 'minute' },
            }),
          ],
        }),
        makeDraft({
          recordId: 'rec_d14_clk',
          kind: 'time_advance',
          storyTime: { lo: tick(14, 9, 0), hi: tick(14, 9, 0), precision: 'minute' },
        }),
      ]),
    );

    // D26 old timeline α mutations: canon disposition, fact, occurrence, grudge, causalErosion, orgGrowth
    put(
      m2,
      makeInterp(m2, [
        makeDraft({
          recordId: 'rec_d26_alpha',
          kind: 'canon_occurrence',
          storyTime: { lo: tick(26, 12, 0), hi: tick(26, 12, 0), precision: 'minute' },
          packEventId: 'ev_d26_storm',
          disposition: 'occurred',
          dispositionReason: 'Alpha raid occurred on D26',
          factsSetOrUnset: [
            { op: 'set', entity_id: NATIVE_ID, predicate: 'status', value: 'wounded_in_alpha_d26' },
            { op: 'set', entity_id: 'conflict', predicate: 'active', value: true },
            { op: 'set', entity_id: 'item_brass_key', predicate: 'holder', value: PLAYER_ID },
          ],
          occurrences: [
            makeOcc({
              occurrenceId: 'occ_alpha_d26_raid',
              title: 'Alpha D26 Signal Raid',
              account: 'Signal tower burned in old timeline alpha.',
              actors: [NATIVE_ID, PLAYER_ID],
              packEventId: 'ev_d26_storm',
              time: { lo: tick(26, 12, 0), hi: tick(26, 12, 0), precision: 'minute' },
            }),
          ],
          grudges: [
            {
              holder: NATIVE_ID,
              why: 'Alpha D26 misunderstanding grudge',
              quote: 'I will settle this score.',
              comes: tick(28, 20, 0),
              target: PLAYER_ID,
              source: 'play',
            },
          ],
          causalErosions: [
            {
              eventId: 'ev_d45_treaty',
              mode: 'override',
              override: 'soft',
              reason: 'Alpha D26 erosion',
              source: 'ui',
            },
          ],
          orgGrowth: [
            {
              orgId: ORG_ID,
              mode: 'delta',
              weightDelta: 40,
              source: 'living_world',
              note: 'Alpha D26 emergency mobilization',
            },
          ],
        }),
        makeDraft({
          recordId: 'rec_d26_clk',
          kind: 'time_advance',
          storyTime: { lo: tick(26, 12, 0), hi: tick(26, 12, 0), precision: 'minute' },
        }),
      ]),
    );

    // D38 old timeline α further progression
    put(
      m3,
      makeInterp(m3, [
        makeDraft({
          recordId: 'rec_d38_alpha',
          kind: 'world_event',
          storyTime: { lo: tick(38, 16, 0), hi: tick(38, 16, 0), precision: 'minute' },
          factsSetOrUnset: [
            { op: 'set', entity_id: PLAYER_ID, predicate: 'secret_note', value: 'alpha_code_774' },
          ],
          occurrences: [
            makeOcc({
              occurrenceId: 'occ_alpha_d38_ruin',
              title: 'Alpha D38 Harbor Collapse',
              account: 'Breakwater collapsed in timeline alpha.',
              actors: [PLAYER_ID, ALLY_ID],
              time: { lo: tick(38, 16, 0), hi: tick(38, 16, 0), precision: 'minute' },
            }),
          ],
        }),
        makeDraft({
          recordId: 'rec_d38_clk',
          kind: 'time_advance',
          storyTime: { lo: tick(38, 16, 0), hi: tick(38, 16, 0), precision: 'minute' },
        }),
      ]),
    );

    // Step 1: Replay pre-rewind D38 state and capture exact baseline snapshot hash
    const preRewind = replay({
      pack,
      branchId: 'main',
      bootstrap,
      entries: [m1, m2, m3],
      store,
    });
    expect(preRewind.issue).toBeNull();
    expect(preRewind.state.clock.lo).toBe(tick(38, 16, 0));
    expect(preRewind.state.dispositions.get('ev_d26_storm')?.disposition).toBe('occurred');
    expect(preRewind.state.occurrences.has('occ_alpha_d26_raid')).toBe(true);
    expect(preRewind.state.hostility.grudges).toHaveLength(1);
    expect(preRewind.state.causalErosions.get('ev_d45_treaty')?.override).toBe('soft');
    expect(preRewind.state.orgGrowth.get(ORG_ID)).toHaveLength(1);
    const preRewindHash = stateHash(preRewind.state);

    // Capture carry bundle at D38 before rewinding
    const carryBundle = captureTravelerCarryBundle(pack, preRewind.state, [PLAYER_ID, ALLY_ID], tick(38, 16, 0), {
      newMemory: {
        id: 'mem_alpha_d38',
        sourceKind: 'ghost',
        sourceBranchId: 'ghost_alpha',
        fromTick: tick(14, 9, 0),
        toTick: tick(38, 16, 0),
        summary: 'Remembered the D26 Signal Raid and D38 Harbor Collapse from timeline alpha.',
        travelerEntityIds: [PLAYER_ID, ALLY_ID],
      },
    });
    expect(carryBundle.entities.find((e) => e.entityId === PLAYER_ID)?.carriedItems?.some((it) => it.notes === 'item_brass_key')).toBe(true);
    expect(carryBundle.entities.find((e) => e.entityId === PLAYER_ID)?.personalFacts?.some((f) => f.predicate === 'secret_note' && f.value === 'alpha_code_774')).toBe(true);

    // Step 2: Rewind D38 -> D14 anchored on message m4 (`timeline_reset`)
    const resetManual: ManualRecord = {
      at: 1000,
      afterMessageId: m4.messageId,
      afterVariantId: m4.variantId,
      afterContentHash: m4.contentHash,
      record: makeDraft({
        recordId: 'rec_reset_d14',
        kind: 'timeline_reset',
        storyTime: { lo: tick(14, 9, 0), hi: tick(14, 9, 0), precision: 'minute' },
        visibility: { mode: 'secret', knower_ids: [PLAYER_ID, ALLY_ID] },
        summary: 'Fork & Ghost rewind D38 -> D14',
        temporal: {
          kind: 'timeline_reset',
          targetTick: tick(14, 9, 0),
          anchorMessageId: m1.messageId,
          conduitId: 'ghost_alpha',
          label: 'Alpha Failed Branch',
          summary: 'Abandoned D14..D38 timeline alpha',
          travelerEntityIds: [PLAYER_ID, ALLY_ID],
          carryBundle,
        },
      }),
    };
    put(m4, makeInterp(m4, []));

    const postRewind = replay({
      pack,
      branchId: 'main',
      bootstrap,
      entries: [m1, m2, m3, m4],
      store,
      manual: [resetManual],
    });
    expect(postRewind.issue).toBeNull();
    expect(postRewind.state.clock.lo).toBe(tick(14, 9, 0));
    expect(postRewind.state.temporal?.epoch).toBe(1);
    expect(postRewind.activeEpochStartIndex).toBe(3);
    expect(postRewind.excludedMessageIds?.has(m2.messageId)).toBe(true);
    expect(postRewind.excludedMessageIds?.has(m3.messageId)).toBe(true);

    // 100% clearance of D26 settled event, facts, occurrences, grudges, causalErosions, orgGrowth
    expect(postRewind.state.dispositions.has('ev_d26_storm')).toBe(false);
    expect(postRewind.state.occurrences.has('occ_alpha_d26_raid')).toBe(false);
    expect(postRewind.state.occurrences.has('occ_alpha_d38_ruin')).toBe(false);
    expect(factAt(postRewind.state, NATIVE_ID, 'status', { tick: tick(14, 9, 0) }).value).toBe('peaceful_d14');
    expect(factAt(postRewind.state, 'conflict', 'active', { tick: tick(14, 9, 0) }).value).not.toBe(true);
    expect(postRewind.state.hostility.grudges).toHaveLength(0);
    expect(postRewind.state.causalErosions.size).toBe(0);
    expect(postRewind.state.orgGrowth.size).toBe(0);

    // Ghost conduit archives alpha D26 & D38 events intact
    expect(postRewind.state.temporal?.ghostConduits).toHaveLength(1);
    const ghost = postRewind.state.temporal!.ghostConduits[0];
    expect(ghost.id).toBe('ghost_alpha');
    expect(ghost.forkTick).toBe(tick(14, 9, 0));
    expect(ghost.endTick).toBe(tick(38, 16, 0));
    expect(ghost.events.map((e) => e.id)).toEqual(['occ_alpha_d26_raid', 'occ_alpha_d38_ruin']);

    // Step 3: Advance new timeline β across D26–D38 -> ZERO resurrection of α state!
    put(
      m5,
      makeInterp(m5, [
        makeDraft({
          recordId: 'rec_beta_d26',
          kind: 'world_event',
          storyTime: { lo: tick(26, 14, 0), hi: tick(26, 14, 0), precision: 'minute' },
          factsSetOrUnset: [
            { op: 'set', entity_id: NATIVE_ID, predicate: 'status', value: 'safe_in_beta_d26' },
          ],
          occurrences: [
            makeOcc({
              occurrenceId: 'occ_beta_d26_watch',
              title: 'Beta D26 Reinforced Watch',
              account: 'Watch prevented any surprise strike.',
              actors: [PLAYER_ID, ALLY_ID, NATIVE_ID],
              time: { lo: tick(26, 14, 0), hi: tick(26, 14, 0), precision: 'minute' },
            }),
          ],
        }),
        makeDraft({
          recordId: 'rec_beta_d26_clk',
          kind: 'time_advance',
          storyTime: { lo: tick(26, 14, 0), hi: tick(26, 14, 0), precision: 'minute' },
        }),
      ]),
    );
    put(
      m6,
      makeInterp(m6, [
        makeDraft({
          recordId: 'rec_beta_d38',
          kind: 'world_event',
          storyTime: { lo: tick(38, 18, 0), hi: tick(38, 18, 0), precision: 'minute' },
          occurrences: [
            makeOcc({
              occurrenceId: 'occ_beta_d38_peace',
              title: 'Beta D38 Harbor Lantern Night',
              account: 'Harbor celebrates an intact seawall.',
              actors: [PLAYER_ID, NATIVE_ID],
              time: { lo: tick(38, 18, 0), hi: tick(38, 18, 0), precision: 'minute' },
            }),
          ],
        }),
        makeDraft({
          recordId: 'rec_beta_d38_clk',
          kind: 'time_advance',
          storyTime: { lo: tick(38, 18, 0), hi: tick(38, 18, 0), precision: 'minute' },
        }),
      ]),
    );

    const betaRes = replay({
      pack,
      branchId: 'main',
      bootstrap,
      entries: [m1, m2, m3, m4, m5, m6],
      store,
      manual: [resetManual],
    });
    expect(betaRes.issue).toBeNull();
    expect(betaRes.state.clock.lo).toBe(tick(38, 18, 0));
    // Anti-zombie checks at D26–D38 in branch β:
    expect(betaRes.state.dispositions.has('ev_d26_storm')).toBe(false);
    expect(betaRes.state.occurrences.has('occ_alpha_d26_raid')).toBe(false);
    expect(betaRes.state.occurrences.has('occ_alpha_d38_ruin')).toBe(false);
    expect(betaRes.state.occurrences.has('occ_beta_d26_watch')).toBe(true);
    expect(betaRes.state.occurrences.has('occ_beta_d38_peace')).toBe(true);
    expect(factAt(betaRes.state, NATIVE_ID, 'status', { tick: tick(38, 18, 0) }).value).toBe('safe_in_beta_d26');
    expect(factAt(betaRes.state, 'conflict', 'active', { tick: tick(38, 18, 0) }).value).not.toBe(true);
    expect(betaRes.state.hostility.grudges).toHaveLength(0);
    expect(betaRes.state.causalErosions.size).toBe(0);
    expect(betaRes.state.orgGrowth.size).toBe(0);

    // activeTimelineRecords excludes alpha D26 & D38 records, and entity slice at D38 has 0 alpha resurrection
    const activeIds = activeTimelineRecords(betaRes.state.records).map((r) => r.recordId);
    expect(activeIds).not.toContain('rec_d26_alpha');
    expect(activeIds).not.toContain('rec_d38_alpha');
    const miraBetaSlice = projectEntityDomainSlice(pack, betaRes.state, NATIVE_ID, { tick: tick(38, 18, 0) }, { mode: 'current' })!;
    expect(miraBetaSlice.occurrences.some((o) => o.occurrenceId === 'occ_alpha_d26_raid')).toBe(false);
    expect(miraBetaSlice.occurrences.some((o) => o.occurrenceId === 'occ_beta_d26_watch')).toBe(true);
    expect(miraBetaSlice.isTimeTraveler).toBeUndefined();

    // Step 4: Delete the rewind message m4 (and subsequent β messages) -> 100% atomic restoration of D38 α!
    const restoredAfterDelete = replay({
      pack,
      branchId: 'main',
      bootstrap,
      entries: [m1, m2, m3],
      store,
      // Keep resetManual in campaign.manualRecords to verify triple-anchored manualRecord is ignored when m4 is gone!
      manual: [resetManual],
    });
    expect(restoredAfterDelete.issue).toBeNull();
    expect(restoredAfterDelete.state.clock.lo).toBe(tick(38, 16, 0));
    expect(restoredAfterDelete.state.temporal).toBeUndefined();
    expect(stateHash(restoredAfterDelete.state)).toBe(preRewindHash);
    expect(restoredAfterDelete.state.dispositions.get('ev_d26_storm')?.disposition).toBe('occurred');
    expect(restoredAfterDelete.state.occurrences.has('occ_alpha_d26_raid')).toBe(true);
    expect(restoredAfterDelete.state.hostility.grudges).toHaveLength(1);
    expect(restoredAfterDelete.state.causalErosions.get('ev_d45_treaty')?.override).toBe('soft');
    expect(restoredAfterDelete.state.orgGrowth.get(ORG_ID)).toHaveLength(1);
  });

  it('also performs lossless in-place pruning without anchorMessageId (direct reducer fallback) with zero zombie resurrection', () => {
    const pack = load(makeM28RawPack());
    const recs: LedgerRecord[] = [
      ...makeBootstrapDrafts().map((d, i) => ({ ...d, sequence: i + 1, branchId: 'main', commitId: 'boot' })),
      makeLedgerRecord({
        recordId: 'rec_d14',
        kind: 'time_advance',
        sequence: 3,
        storyTime: { lo: tick(14, 9, 0), hi: tick(14, 9, 0), precision: 'minute' },
        factsSetOrUnset: [{ op: 'set', entity_id: NATIVE_ID, predicate: 'status', value: 'd14_ok' }],
      }),
      makeLedgerRecord({
        recordId: 'rec_d26',
        kind: 'canon_occurrence',
        sequence: 4,
        storyTime: { lo: tick(26, 12, 0), hi: tick(26, 12, 0), precision: 'minute' },
        packEventId: 'ev_d26_storm',
        disposition: 'occurred',
        factsSetOrUnset: [{ op: 'set', entity_id: NATIVE_ID, predicate: 'status', value: 'd26_alpha_hurt' }],
        occurrences: [makeOcc({ occurrenceId: 'occ_d26_alpha_fb', title: 'Alpha Fallback Raid', account: 'Raid.', time: { lo: tick(26, 12, 0), hi: tick(26, 12, 0), precision: 'minute' } })],
        grudges: [{ holder: NATIVE_ID, why: 'alpha grudge', quote: 'grudge', comes: tick(27, 12, 0), target: PLAYER_ID, source: 'play' }],
        causalErosions: [{ eventId: 'ev_d45_treaty', mode: 'override', override: 'soft', reason: 'alpha', source: 'ui' }],
        orgGrowth: [{ orgId: ORG_ID, mode: 'delta', weightDelta: 30, source: 'ui', note: 'alpha' }],
      }),
      makeLedgerRecord({
        recordId: 'rec_d38',
        kind: 'time_advance',
        sequence: 5,
        storyTime: { lo: tick(38, 12, 0), hi: tick(38, 12, 0), precision: 'minute' },
      }),
      makeLedgerRecord({
        recordId: 'rec_reset_inplace',
        kind: 'timeline_reset',
        sequence: 6,
        storyTime: { lo: tick(14, 9, 0), hi: tick(14, 9, 0), precision: 'minute' },
        temporal: {
          kind: 'timeline_reset',
          targetTick: tick(14, 9, 0),
          conduitId: 'ghost_fb',
          travelerEntityIds: [PLAYER_ID],
        },
      }),
      makeLedgerRecord({
        recordId: 'rec_beta_d30',
        kind: 'time_advance',
        sequence: 7,
        storyTime: { lo: tick(30, 12, 0), hi: tick(30, 12, 0), precision: 'minute' },
      }),
    ];

    const st = reduce(pack, recs);
    expect(st.clock.lo).toBe(tick(30, 12, 0));
    expect(st.temporal?.epoch).toBe(1);
    expect(st.dispositions.has('ev_d26_storm')).toBe(false);
    expect(st.occurrences.has('occ_d26_alpha_fb')).toBe(false);
    expect(st.hostility.grudges).toHaveLength(0);
    expect(st.causalErosions.size).toBe(0);
    expect(st.orgGrowth.size).toBe(0);
    expect(factAt(st, NATIVE_ID, 'status', { tick: tick(30, 12, 0) }).value).toBe('d14_ok');
    expect(st.temporal?.ghostConduits[0]?.events.map((e) => e.id)).toEqual(['occ_d26_alpha_fb']);
  });
});

// -------------------------------------------------------------------------------------------------
// 3. Death Loop (`save_anchor` + 5x `loop_reset`): Trial Stubs, Traveler vs Native Slice, Carried Items, Hostility Epoch Salt

describe('M28 Death Loop (save_anchor + 5x loop_reset): 5 progressive stubs, epistemic isolation, carried assets, and hostility epoch salt', () => {
  it('records 5 consecutive loop attempts (D22→D24→D25→D26→D27) from D20 anchor, isolates native NPC slice, preserves traveler/team memories & carried items without mutating assets.ts, and salts hostility rolls per epoch', () => {
    const pack = load(makeM28RawPack());
    const state = reduce(
      pack,
      makeBootstrapDrafts().map((d, i) => ({ ...d, sequence: i + 1, branchId: 'main', commitId: 'boot' })),
    );
    let seq = 3;

    // Advance to D20 and set safe save anchor
    applyRecord(
      state,
      makeLedgerRecord({
        recordId: 'rec_d20',
        kind: 'time_advance',
        sequence: seq++,
        storyTime: { lo: tick(20, 8, 0), hi: tick(20, 8, 0), precision: 'minute' },
        factsSetOrUnset: [
          { op: 'set', entity_id: NATIVE_ID, predicate: 'status', value: 'calm_at_d20' },
          { op: 'set', entity_id: ALLY_ID, predicate: 'status', value: 'ally_at_d20' },
        ],
      }),
    );
    const anchorSeq = seq;
    applyRecord(
      state,
      makeLedgerRecord({
        recordId: 'rec_save_anchor_d20',
        kind: 'save_anchor',
        sequence: seq++,
        storyTime: { lo: tick(20, 8, 0), hi: tick(20, 8, 0), precision: 'minute' },
        temporal: {
          kind: 'save_anchor',
          id: 'anc_d20',
          worldKey: 'main',
          tick: tick(20, 8, 0),
          label: 'D20 Inn Safe Room',
          anchorMessageId: 'm_d20',
          travelerEntityIds: [PLAYER_ID, ALLY_ID],
        },
      }),
    );

    const carriedExtraByEntity = new Map<string, readonly TravelerAssetItem[]>([
      [
        PLAYER_ID,
        [
          { name: 'Clockwork Signet', qty: 1, kind: 'item' },
          { name: 'Emergency Gold', kind: 'currency', amount: 150, currency: '银币' },
        ],
      ],
      [ALLY_ID, [{ name: 'Tide Chart Scroll', qty: 2, kind: 'item', unit: '卷' }]],
    ]);

    const attempts = [
      { day: 22, cause: 'Ambushed at East Gate', intel: 'East Gate sentries rotate at 21:00.' },
      { day: 24, cause: 'Poisoned warehouse mist', intel: 'Gas valve sits behind the north crate.' },
      { day: 25, cause: 'Collapsed bridge trap', intel: 'Bridge pins fail under heavy cart weight.' },
      { day: 26, cause: 'Signal flare alarm', intel: 'Belltower lantern triggers the outer blockade.' },
      { day: 27, cause: 'Locked vault ambush', intel: 'Vault dial unlocks with reverse tide sequence.' },
    ];

    for (let i = 0; i < attempts.length; i++) {
      const att = attempts[i];
      const endTick = tick(att.day, 18, 0);

      // Events & mutations occurring during this failed loop attempt
      applyRecord(
        state,
        makeLedgerRecord({
          recordId: `rec_loop_${i + 1}_ev`,
          kind: 'world_event',
          sequence: seq++,
          storyTime: { lo: endTick, hi: endTick, precision: 'minute' },
          factsSetOrUnset: [
            { op: 'set', entity_id: NATIVE_ID, predicate: 'status', value: `saw_disaster_loop_${i + 1}` },
          ],
          occurrences: [
            makeOcc({
              occurrenceId: `occ_loop_${i + 1}`,
              title: `Loop #${i + 1} Failure at D${att.day}`,
              account: att.cause,
              actors: [PLAYER_ID, ALLY_ID, NATIVE_ID],
              time: { lo: endTick, hi: endTick, precision: 'minute' },
            }),
          ],
        }),
      );
      applyRecord(
        state,
        makeLedgerRecord({
          recordId: `rec_loop_${i + 1}_clk`,
          kind: 'time_advance',
          sequence: seq++,
          storyTime: { lo: endTick, hi: endTick, precision: 'minute' },
        }),
      );

      const newMemory: TravelerMemoryEntry = {
        id: `mem_loop_${i + 1}`,
        sourceKind: 'trial',
        sourceBranchId: `stub_${i + 1}`,
        attemptNo: i + 1,
        fromTick: tick(20, 8, 0),
        toTick: endTick,
        summary: att.intel,
        cause: att.cause,
        intelGained: att.intel,
        travelerEntityIds: [PLAYER_ID, ALLY_ID],
      };
      const bundle = captureTravelerCarryBundle(pack, state, [PLAYER_ID, ALLY_ID], endTick, {
        extraItemsByEntity: carriedExtraByEntity,
        newMemory,
      });

      applyRecord(
        state,
        makeLedgerRecord({
          recordId: `rec_loop_reset_${i + 1}`,
          kind: 'loop_reset',
          sequence: seq++,
          storyTime: { lo: tick(20, 8, 0), hi: tick(20, 8, 0), precision: 'minute' },
          temporal: {
            kind: 'loop_reset',
            anchorId: 'anc_d20',
            anchorSeq,
            targetTick: tick(20, 8, 0),
            stubId: `stub_${i + 1}`,
            attemptNo: i + 1,
            cause: att.cause,
            intelGained: att.intel,
            travelerEntityIds: [PLAYER_ID, ALLY_ID],
            carryBundle: bundle,
          },
        }),
      );
    }

    // 1. Verify 5 progressive trial stubs and 5 accumulated private memories
    expect(state.clock.lo).toBe(tick(20, 8, 0));
    expect(state.temporal?.epoch).toBe(5);
    expect(state.temporal?.trialStubs).toHaveLength(5);
    expect(state.temporal?.trialStubs.map((s) => s.attemptNo)).toEqual([1, 2, 3, 4, 5]);
    expect(state.temporal?.trialStubs.map((s) => s.endTick)).toEqual(attempts.map((a) => tick(a.day, 18, 0)));
    expect(state.temporal?.trialStubs.every((s) => s.anchorTick === tick(20, 8, 0))).toBe(true);
    expect(state.temporal?.privateMemories).toHaveLength(5);
    expect(state.temporal?.privateMemories.map((m) => m.attemptNo)).toEqual([1, 2, 3, 4, 5]);

    // 2. Native NPC (Mira) slice: 0 awareness of any loop, status strictly reset to D20
    const idx = new WorldIndex(pack, state);
    const nativeSnap = entitySnapshotAt(
      { pack, state, idx, playerId: PLAYER_ID, assetJournal: [] },
      NATIVE_ID,
      { tick: tick(20, 8, 0) },
      { mode: 'current', spoilers: false },
    )!;
    expect(isTravelerEntity(state.temporal, NATIVE_ID)).toBe(false);
    expect(nativeSnap.isTimeTraveler).toBeUndefined();
    expect(nativeSnap.carriedMemories).toBeUndefined();
    expect(nativeSnap.carriedItems).toBeUndefined();
    expect(nativeSnap.facts.find((f) => f.predicate === 'status')?.value).toBe('calm_at_d20');
    expect(nativeSnap.occurrences.some((o) => o.occurrenceId.startsWith('occ_loop_'))).toBe(false);
    expect(nativeSnap.assets?.items ?? []).toHaveLength(0);

    // 3. Player & Co-traveler slices: retain all 5 loop memories + carried items/currency (without touching assets.ts!)
    const heroSnap = entitySnapshotAt(
      { pack, state, idx, playerId: PLAYER_ID, assetJournal: [] },
      PLAYER_ID,
      { tick: tick(20, 8, 0) },
      { mode: 'current', spoilers: false },
    )!;
    expect(isTravelerEntity(state.temporal, PLAYER_ID)).toBe(true);
    expect(heroSnap.isTimeTraveler).toBe(true);
    expect(heroSnap.carriedMemories).toHaveLength(5);
    expect(heroSnap.carriedMemories!.map((m) => m.intelGained)).toEqual(attempts.map((a) => a.intel));
    expect(heroSnap.assets!.items.some((it) => it.name === 'Clockwork Signet' && it.temporalSource === 'carried')).toBe(true);
    expect(heroSnap.assets!.accounts.some((a) => a.name === 'Emergency Gold' && a.temporalSource === 'carried')).toBe(true);

    const allySnap = entitySnapshotAt(
      { pack, state, idx, playerId: PLAYER_ID, assetJournal: [] },
      ALLY_ID,
      { tick: tick(20, 8, 0) },
      { mode: 'current', spoilers: false },
    )!;
    expect(isTravelerEntity(state.temporal, ALLY_ID)).toBe(true);
    expect(allySnap.isTimeTraveler).toBe(true);
    expect(allySnap.carriedMemories).toHaveLength(5);
    expect(allySnap.assets!.items.some((it) => it.name === 'Tide Chart Scroll' && it.temporalSource === 'carried')).toBe(true);

    // card-bridge ledgerContext also formats traveler carried items cleanly without modifying assets.ts
    const carriedCtx = ledgerContext(
      { manifest: [], assetJournal: [] },
      'check gear',
      PLAYER_ID,
      [ALLY_ID],
      (id) => idx.entityName(id),
      undefined,
      undefined,
      [
        { name: 'Shen Yan', items: [...carriedExtraByEntity.get(PLAYER_ID)!] },
        { name: 'Lin Lan', items: [...carriedExtraByEntity.get(ALLY_ID)!] },
      ],
    );
    expect(carriedCtx).toContain('【回溯随身携带物】');
    expect(carriedCtx).toContain('Clockwork Signet');
    expect(carriedCtx).toContain('Emergency Gold 150银币');
    expect(carriedCtx).toContain('Tide Chart Scroll×2卷');

    // 4. hostility/turn.ts roll() & hostileDue() epoch salt independence
    const nightTick = tick(20, 22, 0);
    const seed = 'campaign-deathloop-seed';
    const node = 'cb-harbor-raiders';

    // Epoch 0 / undefined stays 100% bit-identical to pre-M28 roll
    expect(roll(seed, node, nightTick)).toBe(roll(seed, node, nightTick, 0));
    expect(roll(seed, node, nightTick)).toBe(roll(seed, node, nightTick, undefined));

    // Epochs 0..5 generate independent deterministic rolls
    const epochRolls = [0, 1, 2, 3, 4, 5].map((ep) => roll(seed, node, nightTick, ep));
    expect(new Set(epochRolls).size).toBe(6);
    expect(roll(seed, node, nightTick, 5)).toBe(epochRolls[5]); // deterministic replay within same epoch

    // hostileDue automatically uses index.state.temporal.epoch and produces distinct outcomes across epochs
    const dueResults = new Set<string>();
    for (let ep = 0; ep < 20; ep++) {
      const due = hostileDue({
        index: idx,
        tick: nightTick,
        playerId: PLAYER_ID,
        places: ['harbor'],
        orgs: [],
        dangers: { on: true, level: 'medium' },
        seed,
        epoch: ep,
      });
      dueResults.add(due ? due.kind : 'none');
    }
    expect(dueResults.has('danger')).toBe(true);
    expect(dueResults.has('none')).toBe(true);
  });

  it('CanonEngine setSaveAnchor() and triggerDeathLoop() reject missing anchor, archive progressive trial stubs, and expose temporalSummary()', async () => {
    const raw = makeM28RawPack();
    const x = makeEngine();
    await x.engine.bind(JSON.stringify(raw), { startTick: tick(20, 8, 0), originDate: ORIGIN, mode: 'new' });
    await x.engine.reconcile('init', { allowModel: true });

    // Without a save anchor, triggerDeathLoop rejects cleanly
    await expect(x.engine.triggerDeathLoop({ cause: 'no anchor yet' })).rejects.toThrow();

    const anchor = await x.engine.setSaveAnchor({ label: 'D20 Harbor Inn', travelerEntityIds: [ALLY_ID] });
    expect(anchor.tick).toBe(tick(20, 8, 0));
    expect(x.engine.temporalSummary().saveAnchor?.id).toBe(anchor.id);

    // Advance one turn to D22 and trigger death loop #1
    x.host.addUser('Two days later, we investigate the eastern warehouse.');
    x.model.draft('Two days later, a trap triggers in the eastern warehouse. [DL1]');
    x.model.on('evaluate', (i) => String(i.candidate).includes('[DL1]'), {
      scene_end: at(22, 14, 0),
      time_evidence: [{ quote: 'Two days later', kind: 'elapsed', minutes: 2 * 1440 + 6 * 60 }],
    });
    expect(await x.engine.runOperation('normal')).toBe(true);
    expect(x.engine.current!.replay.state.clock.lo).toBe(tick(22, 14, 0));

    const stub1 = await x.engine.triggerDeathLoop({
      cause: 'Eastern warehouse tripwire',
      intelGained: 'Tripwire is hidden behind crate #3',
    });
    expect(stub1.attemptNo).toBe(1);
    expect(stub1.anchorTick).toBe(tick(20, 8, 0));
    expect(stub1.endTick).toBe(tick(22, 14, 0));
    expect(x.engine.current!.replay.state.clock.lo).toBe(tick(20, 8, 0));
    expect(x.engine.temporalSummary().trialStubs).toHaveLength(1);
    expect(x.engine.temporalSummary().travelerMemories).toHaveLength(1);
  });

  it('CanonEngine setSaveAnchor({ tick }) supports retroactive historical checkpoints, rejects future ticks, archives intermediate events on triggerDeathLoop, and restores atomically on floor delete', async () => {
    const raw = makeM28RawPack();
    const x = makeEngine();
    await x.engine.bind(JSON.stringify(raw), { startTick: tick(14, 9, 0), originDate: ORIGIN, mode: 'new' });
    await x.engine.reconcile('init', { allowModel: true });

    // Turn 1: D14 baseline
    x.host.addUser('Day 14 morning, we inspect the harbor gate.');
    x.model.draft('Day 14 morning, harbor gate stands calm. [RETRO-D14]');
    x.model.on('evaluate', (i) => String(i.candidate).includes('[RETRO-D14]'), {
      scene_end: at(14, 10, 0),
    });
    expect(await x.engine.runOperation('normal')).toBe(true);
    const d14FloorMsgId = x.host.chat[x.host.chat.length - 1].mid;

    // Turn 2: D26 incident mutates state & creates occurrence
    x.host.addUser('Twelve days later, the storm hits the dock.');
    x.model.draft('Day 26 noon, the storm seals the harbor dock. [RETRO-D26]');
    x.model.on('evaluate', (i) => String(i.candidate).includes('[RETRO-D26]'), {
      scene_end: at(26, 12, 0),
      transitions: [
        { entity_id: NATIVE_ID, predicate: 'status', op: 'set', value: 'trapped_d26', quote: 'the storm seals the harbor dock', occurrence_ref: 'occ_retro_d26' },
      ],
      occurrences: [
        {
          ref: 'occ_retro_d26',
          title: 'Retroactive D26 Dock Trap',
          account: 'Storm sealed the harbor dock on Day 26.',
          actors: [NATIVE_ID],
          affected: [],
          locations: ['harbor'],
          time: { lo: { day: 26, minute: 720 }, hi: { day: 26, minute: 720 }, precision: 'minute' },
          causes: [],
          quote: 'the storm seals the harbor dock',
          pack_event_id: null,
          disposition: null,
          ref_phrases: [],
          visibility: 'public',
          knowers: [],
          origin: 'gm',
        },
      ],
    });
    expect(await x.engine.runOperation('normal')).toBe(true);

    // Turn 3: D38 escalation
    x.host.addUser('Day 38 evening, ambushed at the south pier.');
    x.model.draft('Day 38 evening, raiders spring a trap on the south pier. [RETRO-D38]');
    x.model.on('evaluate', (i) => String(i.candidate).includes('[RETRO-D38]'), {
      scene_end: at(38, 18, 0),
    });
    expect(await x.engine.runOperation('normal')).toBe(true);
    const floorsBeforeAnchor = x.host.chat.length;
    expect(x.engine.current!.replay.state.clock.lo).toBe(tick(38, 18, 0));

    // Dedicated floor where retroactive anchor & loop reset are triggered
    x.host.addUser('We prepare an emergency death-loop rewind.');
    x.model.draft('Day 38 18:30, the amulet pulses red. [RETRO-ANCHOR-FLOOR]');
    x.model.on('evaluate', (i) => String(i.candidate).includes('[RETRO-ANCHOR-FLOOR]'), {
      scene_end: at(38, 18, 30),
    });
    expect(await x.engine.runOperation('normal')).toBe(true);

    // Rejects future tick strictly > nowTick
    await expect(
      x.engine.setSaveAnchor({ tick: tick(50, 9, 0), label: 'Future invalid' }),
    ).rejects.toThrow();

    // Retroactively pin historical checkpoint at D14 10:00 while currently at D38 18:30!
    const histAnchor = await x.engine.setSaveAnchor({
      tick: tick(14, 10, 0),
      label: 'D14 Calm Harbor Checkpoint',
      travelerEntityIds: [ALLY_ID],
    });
    expect(histAnchor.tick).toBe(tick(14, 10, 0));
    expect(histAnchor.anchorMessageId).toBe(d14FloorMsgId);

    // Trigger Death Loop -> rewinds cleanly back to D14 10:00 and archives D26 occurrence into trial stub!
    const stub = await x.engine.triggerDeathLoop({
      cause: 'South pier ambush at D38',
      intelGained: 'Raiders wait behind the south bollards',
    });
    expect(stub.attemptNo).toBe(1);
    expect(stub.anchorTick).toBe(tick(14, 10, 0));
    expect(stub.endTick).toBe(tick(38, 18, 30));
    expect(stub.events.some((e) => e.title === 'Retroactive D26 Dock Trap')).toBe(true);
    expect(x.engine.current!.replay.state.clock.lo).toBe(tick(14, 10, 0));
    expect(factAt(x.engine.current!.replay.state, NATIVE_ID, 'status', { tick: tick(14, 10, 0) }).value).not.toBe('trapped_d26');

    // Deleting the floor where the retroactive anchor/reset happened restores D38 atomically!
    while (x.host.chat.length > floorsBeforeAnchor) {
      x.host.chat.pop();
    }
    await x.engine.reconcile('delete');
    expect(x.engine.current!.replay.state.clock.lo).toBe(tick(38, 18, 0));
    expect(factAt(x.engine.current!.replay.state, NATIVE_ID, 'status', { tick: tick(38, 18, 0) }).value).toBe('trapped_d26');
    expect(x.engine.temporalSummary().trialStubs).toHaveLength(0);
  });
});

// -------------------------------------------------------------------------------------------------
// 4. Past Excursion (`excursion_enter` / `excursion_exit`): Zero sceneFrame Mutation + inOtherFrame() + Dual-Bounded Archive

describe('M28 Past Excursion (excursion_enter / excursion_exit): zero sceneFrame touch, inOtherFrame(), native era slice, and archive', () => {
  it('never touches state.sceneFrame (including M26 w_<key>__main_frame), rolls native NPC slices back to targetTick during excursion, activates inOtherFrame(), and archives a dual-bounded excursion conduit on exit', async () => {
    const raw = makeM28RawPack();
    const x = makeEngine();
    await x.engine.bind(JSON.stringify(raw), { startTick: tick(10, 8, 0), originDate: ORIGIN, mode: 'new' });
    await x.engine.reconcile('init', { allowModel: true });

    // Inject an M26-style multi-world sceneFrame and a D10->D25 native status evolution
    const camp = x.engine.campaign()!;
    const anchor = {
      at: 1000,
      afterMessageId: x.host.chat[0].mid,
      afterVariantId: x.host.chat[0].vid,
      afterContentHash: sha256(`gm\u0000${x.host.chat[0].text}`),
    };
    camp.manualRecords = [
      ...(camp.manualRecords || []),
      {
        ...anchor,
        record: makeDraft({
          recordId: 'rec_m26_frame',
          kind: 'scene_frame',
          frameId: 'w_alt__main_frame',
          storyTime: { lo: tick(10, 8, 0), hi: tick(10, 8, 0), precision: 'minute' },
          factsSetOrUnset: [{ op: 'set', entity_id: NATIVE_ID, predicate: 'status', value: 'era_d10_medic' }],
        }),
      },
      {
        ...anchor,
        record: makeDraft({
          recordId: 'rec_advance_d25',
          kind: 'time_advance',
          storyTime: { lo: tick(25, 14, 0), hi: tick(25, 14, 0), precision: 'minute' },
          factsSetOrUnset: [{ op: 'set', entity_id: NATIVE_ID, predicate: 'status', value: 'era_d25_director' }],
        }),
      },
    ];
    await x.engine.reconcile('setup_excursion', { allowModel: true });

    const beforeState = x.engine.current!.replay.state;
    const beforeFrame = { ...beforeState.sceneFrame! };
    expect(beforeFrame.frameId).toBe('w_alt__main_frame');
    expect(beforeState.clock.lo).toBe(tick(25, 14, 0));

    // Attach Horae reporting D26 to verify inOtherFrame() suspends Horae during excursion
    x.host.sceneTracker = {
      name: 'Horae',
      status: () => ({
        available: true,
        version: '1.0',
        mode: 'metadata',
        staleIndexes: [],
        busy: false,
        scene: { date: '2026-03-27', time: '10:00' },
      }),
      waitForIdle: async () => true,
      reanalyze: async () => undefined,
    } as never;

    // Enter past excursion from D25 -> D10 (departTick=D25, targetTick=D10)
    const entered = await x.engine.rewindTimeline({
      targetTick: tick(10, 8, 0),
      mode: 'past_excursion',
      label: 'D10 Belltower Investigation',
      travelerEntityIds: [ALLY_ID],
    });
    expect(entered.kind).toBe('excursion');
    expect(entered.active).toBe(true);

    const duringState = x.engine.current!.replay.state;
    // 1. state.sceneFrame is 100% untouched (zero conflict with M26 w_<key>__main_frame)
    expect(duringState.sceneFrame).toEqual(beforeFrame);
    // 2. activeExcursion set & inOtherFrame() active (Horae suspended -> storyNow stays at main clock D25)
    expect(duringState.temporal?.activeExcursion).not.toBeNull();
    expect(duringState.temporal?.activeExcursion?.departTick).toBe(tick(25, 14, 0));
    expect(duringState.temporal?.activeExcursion?.targetTick).toBe(tick(10, 8, 0));
    expect((x.engine as unknown as { inOtherFrame(): boolean }).inOtherFrame()).toBe(true);
    expect(x.engine.storyNow()).toBe(tick(25, 14, 0));

    // 3. Native NPC (Mira) slice rolls back strictly to targetTick (D10), while traveler (ALLY_ID) keeps D25 overlay
    const pack = x.engine.current!.index.pack;
    const miraDuring = projectEntityDomainSlice(pack, duringState, NATIVE_ID, { tick: tick(25, 14, 0) }, { mode: 'current' })!;
    expect(miraDuring.facts.find((f) => f.predicate === 'status')?.value).toBe('era_d10_medic');
    expect(miraDuring.isTimeTraveler).toBeUndefined();

    const allyDuring = projectEntityDomainSlice(pack, duringState, ALLY_ID, { tick: tick(25, 14, 0) }, { mode: 'current' })!;
    expect(allyDuring.isTimeTraveler).toBe(true);
    expect(allyDuring.carriedFromTick).toBe(tick(25, 14, 0));

    // Advance local time inside excursion (D10 -> D12): updates currentLocalTick without moving main clock or sceneFrame
    const localAdvanceState = cloneWorldState(duringState);
    applyRecord(
      localAdvanceState,
      makeLedgerRecord({
        recordId: 'rec_exc_local_d12',
        kind: 'time_advance',
        sequence: localAdvanceState.lastSeq + 1,
        storyTime: { lo: tick(12, 10, 0), hi: tick(12, 10, 0), precision: 'minute' },
      }),
    );
    expect(localAdvanceState.temporal?.activeExcursion?.currentLocalTick).toBe(tick(12, 10, 0));
    expect(localAdvanceState.clock.lo).toBe(tick(25, 14, 0));
    expect(localAdvanceState.sceneFrame).toEqual(beforeFrame);

    // 4. Exit excursion -> archives dual-bounded excursion conduit, keeps sceneFrame untouched
    // Also verify guardrails while active: cannot set main-timeline save anchor or nest a second excursion
    await expect(x.engine.setSaveAnchor({ label: 'Blocked inside excursion' })).rejects.toThrow();
    await expect(
      x.engine.rewindTimeline({ targetTick: tick(5, 8, 0), mode: 'past_excursion', label: 'Nested' }),
    ).rejects.toThrow();

    const exited = await x.engine.exitPastExcursion({
      summary: 'Recovered original ledger seal from Day 10.',
      causalImpact: 'Exposed hidden harbor route.',
    });
    expect(exited).not.toBeNull();
    expect(exited!.kind).toBe('excursion');
    expect(exited!.active).toBe(false);
    expect(exited!.forkTick).toBe(tick(25, 14, 0));
    expect(exited!.targetTick).toBe(tick(10, 8, 0));
    expect(exited!.returnTick).toBe(tick(25, 14, 0));

    const afterState = x.engine.current!.replay.state;
    expect(afterState.temporal?.activeExcursion).toBeNull();
    expect(afterState.sceneFrame).toEqual(beforeFrame);
    expect(afterState.clock.lo).toBe(tick(25, 14, 0));
    const excCorridors = (afterState.temporal?.transitCorridors || []).filter((c) => c.kind === 'excursion');
    expect(excCorridors).toHaveLength(2); // departure + return corridors
  });
});

// -------------------------------------------------------------------------------------------------
// 5. Future Jump Fog (`absence_jump` + `future_jump` + `fog_reveal`):
//    10+ Fog Chronicle Exemption, 6-Layer Blind Zero-Leak, Auto-Discovery, Floor-Anchored Unlock/Re-Veil, God View

describe('M28 Future Jump Absence Fog (absence_jump + future_jump + fog_reveal): full pipeline anti-leak & floor-anchored unlock', () => {
  it('parses & formats absence_jump tags cleanly while keeping normal leaps bit-identical', () => {
    expect(formatLeapTag({ target: 'D50 08:00' })).toBe('{{time_leap:D50 08:00}}');
    expect(formatLeapTag({ target: 'D50 08:00', mode: 'normal' })).toBe('{{time_leap:D50 08:00}}');

    const tag = formatLeapTag({
      target: 'D50 08:00',
      mode: 'absence_jump',
      travelerEntityIds: [PLAYER_ID, ALLY_ID],
    });
    expect(tag).toBe(`{{time_leap:D50 08:00 | mode=absence_jump | travelers=${PLAYER_ID},${ALLY_ID}}}`);

    const parsed = parseLeap(`We step into the stasis gate. ${tag}`, ORIGIN);
    expect(parsed?.target).toBe(tick(50, 8, 0));
    expect(parsed?.mode).toBe('absence_jump');
    expect(parsed?.travelerEntityIds).toEqual([PLAYER_ID, ALLY_ID]);
  });

  it('retains 12 skipped-gap pulses in fogChronicle (exempt from PULSE_ACTIVE_MAX=5), enforces 0 blind leakage across 6 consumers, auto-detects discoveries, unlocks on floor-anchored reveal_fog, re-veils on floor deletion, and reveals 100% under spoilers=true', () => {
    const pack = load(makeM28RawPack());
    const bootstrap = makeBootstrapDrafts();
    const fogFrom = tick(10, 8, 0);
    const fogTo = tick(50, 8, 0);
    const fogSegId = 'fog_d10_d50';

    const m0 = makeEntry(0, 'gm', 'm_d10', 'Day 10: Travelers enter stasis chamber.');
    const m1 = makeEntry(1, 'user', 'm_jump', `Jump to D50 {{time_leap:D50 08:00 | mode=absence_jump | travelers=${PLAYER_ID}}}`);
    const m2 = makeEntry(2, 'gm', 'm_d50', 'Day 50: Shen Yan awakens in a changed harbor.');
    const m3 = makeEntry(3, 'user', 'm_inquire', '我向码头工人打听红帆船队封锁北岸堡垒的消息。');

    const store: Record<string, Interpretation[]> = {};
    const put = (e: SourceEntry, i: Interpretation) => {
      store[baseKey(e)] = [i];
    };

    put(
      m0,
      makeInterp(m0, [
        makeDraft({
          recordId: 'rec_d10_pre',
          kind: 'world_event',
          storyTime: { lo: fogFrom, hi: fogFrom, precision: 'minute' },
          occurrences: [
            makeOcc({
              occurrenceId: 'occ_d10_before',
              title: 'Day 10 Harbor Departure',
              account: 'Visible departure before the jump.',
              actors: [PLAYER_ID, NATIVE_ID],
              time: { lo: fogFrom, hi: fogFrom, precision: 'minute' },
            }),
          ],
        }),
        makeDraft({
          recordId: 'rec_d10_clk',
          kind: 'time_advance',
          storyTime: { lo: fogFrom, hi: fogFrom, precision: 'minute' },
        }),
      ]),
    );
    put(
      m1,
      makeInterp(m1, [], {
        leapTo: fogTo,
        leapKind: 'absence_jump',
        travelerEntityIds: [PLAYER_ID],
      }),
    );

    // Inside (D10, D50): fog-veiled occurrence + orgGrowth + runtimeEntity + future_jump record landing at D50
    const fogOccRecord = makeDraft({
      recordId: 'rec_fog_d28_org',
      kind: 'world_event',
      storyTime: { lo: tick(28, 12, 0), hi: tick(28, 12, 0), precision: 'minute' },
      fogInterval: [fogFrom, fogTo],
      runtimeEntities: [
        { id: 'rt.person.fog_captain', name: 'Captain Vane', aliases: [], kind: 'person', description: 'Arrived during skipped gap.' },
      ],
      factsSetOrUnset: [
        { op: 'set', entity_id: NATIVE_ID, predicate: 'status', value: 'fog_secret_d28_chief' },
        { op: 'set', entity_id: 'fort_north', predicate: 'controlled_by', value: ORG_ID },
      ],
      occurrences: [
        makeOcc({
          occurrenceId: 'occ_fog_d28_blockade',
          title: '红帆船队封锁北岸堡垒',
          account: 'During the skipped 40 days, The Union fortified North Bastion against red-sail raiders.',
          actors: [NATIVE_ID],
          affected: [ORG_ID],
          locations: ['fort_north'],
          time: { lo: tick(28, 12, 0), hi: tick(28, 12, 0), precision: 'minute' },
        }),
      ],
      orgGrowth: [
        {
          orgId: ORG_ID,
          mode: 'delta',
          weightDelta: 55,
          territoryIds: ['fort_north'],
          source: 'living_world',
          note: 'Skipped-gap fortification of North Bastion',
        },
      ],
    });
    const futureJumpRec = makeDraft({
      recordId: 'rec_future_jump_d50',
      kind: 'future_jump',
      storyTime: { lo: fogTo, hi: fogTo, precision: 'minute' },
      visibility: { mode: 'secret', knower_ids: [PLAYER_ID] },
      temporal: {
        kind: 'future_jump',
        id: fogSegId,
        worldKey: 'main',
        fromTick: fogFrom,
        toTick: fogTo,
        label: 'D10 → D50 Stasis Jump',
        travelerEntityIds: [PLAYER_ID],
      },
    });
    const postLandingOcc = makeDraft({
      recordId: 'rec_d50_wake',
      kind: 'world_event',
      storyTime: { lo: fogTo, hi: fogTo, precision: 'minute' },
      occurrences: [
        makeOcc({
          occurrenceId: 'occ_d50_wake',
          title: 'Day 50 Stasis Awakening',
          account: 'Shen Yan wakes up on Day 50 and notices fresh salt crusts on the pier.',
          actors: [PLAYER_ID],
          causes: ['occ_fog_d28_blockade'], // causal parent lies inside fog -> directParents MUST NOT leak it!
          time: { lo: fogTo, hi: fogTo, precision: 'minute' },
        }),
      ],
    });
    put(m2, makeInterp(m2, [fogOccRecord, futureJumpRec, postLandingOcc]));
    put(m3, makeInterp(m3, []));

    // Replay BEFORE inquiry (blind state at D50)
    const repBlind = replay({
      pack,
      branchId: 'main',
      bootstrap,
      entries: [m0, m1, m2],
      store,
    });
    expect(repBlind.issue).toBeNull();
    expect(repBlind.state.clock.lo).toBe(fogTo);
    expect(isTickInFutureFog(repBlind.state.temporal, tick(28, 12, 0), 'main')?.id).toBe(fogSegId);
    expect(isRecordFogVeiled(repBlind.state.temporal, 'occ_fog_d28_blockade', tick(28, 12, 0), 'main')).toBe(true);

    // Build LivingWorldState with 12 fogVeiled skipped-gap pulses + 6 normal active pulses + 1 fogVeiled agenda
    const fogPulses: WorldPulse[] = Array.from({ length: 12 }, (_, i) => ({
      id: `fp_${i + 1}`,
      stage: 'escalating',
      topicLabel: i === 0 ? '红帆船队封锁北岸堡垒' : `迷雾往事第${i + 1}幕：钟楼盐税风暴${i + 1}`,
      entityIds: i === 0 ? [NATIVE_ID] : [ALLY_ID],
      placeIds: i === 0 ? ['fort_north'] : ['belltower'],
      orgIds: [ORG_ID],
      secretTruth: `绝密缺席真相#${i + 1}`,
      circleScoped: null,
      publicOpen: {
        medium: '港口告示',
        publicBasis: '码头张贴的公开通告',
        headline: i === 0 ? '红帆船队封锁北岸堡垒通告' : `缺席期间公开公告#${i + 1}`,
        summary: i === 0 ? '北岸堡垒在缺席期间遭遇红帆船队封锁并加筑工事。' : `缺席区间第${i + 1}条完整后台记录。`,
        scheduledTick: null,
      },
      createdTick: tick(12 + i * 3, 10, 0),
      updatedTick: tick(12 + i * 3, 12, 0),
      expiresTick: null,
      fogVeiled: true,
      fogSegmentId: fogSegId,
      fogInterval: [fogFrom, fogTo],
    }));

    const normalPulses: WorldPulse[] = Array.from({ length: 6 }, (_, i) => ({
      id: `np_${i + 1}`,
      stage: 'brewing',
      topicLabel: `当下港口行情#${i + 1}`,
      entityIds: [NATIVE_ID],
      placeIds: ['harbor'],
      orgIds: [],
      secretTruth: `当下暗线#${i + 1}`,
      circleScoped: null,
      publicOpen: {
        medium: '码头闲谈',
        publicBasis: '街头公开议论',
        headline: `D50 码头市集动态#${i + 1}`,
        summary: `第五十天码头货船按时靠岸#${i + 1}。`,
        scheduledTick: null,
      },
      createdTick: fogTo,
      updatedTick: fogTo + i,
      expiresTick: null,
    }));

    const lwAnchorM2 = {
      messageId: m2.messageId,
      variantId: m2.variantId,
      contentHash: m2.contentHash,
    };
    const baseBatch: LivingWorldBatch = {
      id: 'lwb_fog_seed',
      at: 1000,
      kind: 'evolve',
      tick: fogTo,
      anchor: lwAnchorM2,
      basisStateHash: basisHashForAnchor([m0, m1, m2], repBlind, m2.messageId),
      ops: [
        ...fogPulses.map((p) => ({ kind: 'upsert_pulse' as const, pulse: p })),
        ...normalPulses.map((p) => ({ kind: 'upsert_pulse' as const, pulse: p })),
        {
          kind: 'upsert_agenda',
          agenda: {
            clusterKey: NATIVE_ID,
            entityId: NATIVE_ID,
            goal: 'Rebuild northern clinic',
            progress: 'Stockpiled herbs during the 40-day absence',
            nextMove: 'Inspect bastion supplies',
            expectedBeat: 'Meet dock couriers',
            publicSummary: 'Mira organized medical rations during the skipped blockade.',
            privatePlan: 'Hidden clinic ledger',
            locationId: 'fort_north',
            lastTick: tick(32, 9, 0),
            active: true,
            source: 'evolve',
            fogVeiled: true,
            fogSegmentId: fogSegId,
            fogInterval: [fogFrom, fogTo],
          },
        },
      ],
    };
    const lwStateBlind: LivingWorldState = { batches: [baseBatch], prefs: emptyLivingWorldPrefs() };

    // Verify 12 fog pulses ALL survive in fogChronicle (100% exempt from PULSE_ACTIVE_MAX=5) while normal pulses cap at 5!
    const reducedBlind = reduceLivingWorld(lwStateBlind, [m0, m1, m2], repBlind, fogTo);
    expect(reducedBlind.fogChronicle).toHaveLength(12);
    expect(reducedBlind.pulses).toHaveLength(PULSE_ACTIVE_MAX);
    expect(reducedBlind.pulses.every((p) => !p.fogVeiled)).toBe(true);

    const idxBlind = new WorldIndex(pack, repBlind.state);
    const accessBlind = computePlayerAccess(idxBlind, PLAYER_ID, null, null, repBlind.state);

    // Consumer 1: projectLivingWorldView (blind) -> 0 fog pulses, 0 fog agendas leaked
    const lwViewBlind = projectLivingWorldView(reducedBlind, accessBlind, idxBlind, {
      mode: 'auto',
      spoilers: false,
      playerId: PLAYER_ID,
    });
    const allBlindViewIds = [...lwViewBlind.pulses, ...lwViewBlind.archivedPulses].map((p) => p.id);
    expect(allBlindViewIds.some((id) => id.startsWith('fp_'))).toBe(false);
    expect(lwViewBlind.agendas).toHaveLength(0);

    // Consumer 2: selectVisibleRumorsForContext (blind) -> 0 fog rumors leaked
    const ctxRumors = selectVisibleRumorsForContext(reducedBlind, accessBlind, idxBlind, {
      playerId: PLAYER_ID,
      tick: fogTo,
      limit: 10,
    });
    expect(ctxRumors.some((r) => r.pulseId.startsWith('fp_'))).toBe(false);

    // Consumer 3: vector-whitelist (blind) -> 0 veiled occurrences & 0 veiled fogChronicle pulses
    const fogOccObj = repBlind.state.occurrences.get('occ_fog_d28_blockade')!;
    expect(isOccurrenceVectorEligible(fogOccObj, idxBlind, new Set([PLAYER_ID]), PLAYER_ID).ok).toBe(false);
    const eligibleItems = collectVectorEligibleItems({
      index: idxBlind,
      playerId: PLAYER_ID,
      livingWorld: {
        pulses: reducedBlind.pulses,
        archivedPulses: reducedBlind.archivedPulses,
        fogChronicle: reducedBlind.fogChronicle,
        dismissedIds: new Set(),
        mode: 'auto',
        nsfwMode: false,
      },
    });
    expect(eligibleItems.some((it) => it.id === 'occ_fog_d28_blockade')).toBe(false);
    expect(eligibleItems.some((it) => it.id.startsWith('fp_'))).toBe(false);
    expect(eligibleItems.some((it) => it.id === 'occ_d50_wake')).toBe(true);

    const byIdAttempt = collectVectorEligibleByIds(
      {
        index: idxBlind,
        playerId: PLAYER_ID,
        livingWorld: {
          pulses: reducedBlind.pulses,
          archivedPulses: reducedBlind.archivedPulses,
          fogChronicle: reducedBlind.fogChronicle,
          dismissedIds: new Set(),
          mode: 'auto',
          nsfwMode: false,
        },
      },
      new Set(['occ_fog_d28_blockade']),
      new Set(['fp_1', 'fp_2']),
    );
    expect(byIdAttempt).toHaveLength(0);

    // Consumer 4: live-recall (`planLanes`, `recallLivingWorldRumors`, `directParents`) -> 0 fog leakage
    const lanes = planLanes(
      idxBlind,
      '红帆船队封锁北岸堡垒 缺席期间发生了什么',
      [NATIVE_ID, 'fort_north'],
      PLAYER_ID,
      undefined,
      { reduced: reducedBlind, access: accessBlind, playerId: PLAYER_ID },
    );
    const allLaneRowIds = lanes.flatMap((l) => l.rows.map((r) => r.id));
    expect(allLaneRowIds).not.toContain('occ_fog_d28_blockade');
    expect(allLaneRowIds.some((id) => id.includes('fp_'))).toBe(false);

    const lwRecallRows = recallLivingWorldRumors(
      idxBlind,
      '红帆船队封锁北岸堡垒',
      ['fort_north'],
      { reduced: reducedBlind, access: accessBlind, playerId: PLAYER_ID },
    );
    expect(lwRecallRows.some((r) => r.id.includes('fp_'))).toBe(false);

    const wakeRow = {
      id: 'occ_d50_wake',
      title: 'Day 50 Stasis Awakening',
      detail: 'Wakes up.',
      seq: repBlind.state.occurrences.get('occ_d50_wake')!.seq,
      age: 0,
      score: 10,
      cue: 'wake',
    };
    const parentResult = directParents(
      [
        {
          role: 'world',
          candidates: 1,
          selected: [wakeRow],
          requested: [wakeRow],
          started: 0,
          ended: 1,
        } satisfies RecallResult,
      ],
      {
        index: idxBlind,
        indexed: new Set(['occ_d50_wake', 'occ_fog_d28_blockade']),
        read: async () => {},
      },
    );
    expect(parentResult.rows.some((r) => r.id === 'occ_fog_d28_blockade')).toBe(false);

    // Consumer 5: entitySnapshotAt (blind) -> 0 fog-veiled occurrences, facts, or runtime entities leaked
    const miraSnapBlind = entitySnapshotAt(
      { pack, state: repBlind.state, idx: idxBlind, playerId: PLAYER_ID },
      NATIVE_ID,
      { tick: fogTo },
      { mode: 'current', spoilers: false },
    )!;
    expect(miraSnapBlind.occurrences.some((o) => o.occurrenceId === 'occ_fog_d28_blockade')).toBe(false);
    expect(miraSnapBlind.facts.find((f) => f.predicate === 'status')?.value).not.toBe('fog_secret_d28_chief');
    const fogCaptainSnapBlind = entitySnapshotAt(
      { pack, state: repBlind.state, idx: idxBlind, playerId: PLAYER_ID },
      'rt.person.fog_captain',
      { tick: fogTo },
      { mode: 'current', spoilers: false },
    );
    expect(fogCaptainSnapBlind).toBeNull();

    // Consumer 6: batchEvaluateOrgScalesAt (blind vs spoilers) -> 0 fog-veiled growth/occurrences/pulses leaked in blind
    const orgBlind = batchEvaluateOrgScalesAt(
      { pack, state: repBlind.state, idx: idxBlind, playerId: PLAYER_ID, livingWorld: reducedBlind },
      [ORG_ID],
      { tick: fogTo },
      { mode: 'current', spoilers: false },
    ).get(ORG_ID)!;
    const orgGod = batchEvaluateOrgScalesAt(
      { pack, state: repBlind.state, idx: idxBlind, playerId: PLAYER_ID, livingWorld: reducedBlind },
      [ORG_ID],
      { tick: fogTo },
      { mode: 'current', spoilers: true },
    ).get(ORG_ID)!;
    expect(orgBlind.scaleWeight).toBeLessThan(orgGod.scaleWeight);
    expect(orgBlind.territoryIds?.length ?? 0).toBe(0);
    expect(orgGod.territoryIds?.length ?? 0).toBeGreaterThanOrEqual(1);

    // Auto-discovery matcher: detectFogDiscoveriesInText (Channel A title core, Channel B >=2 entity slots, noise reject, cap=5, skip revealed)
    const noiseHits = detectFogDiscoveriesInText('今天天气不错，大家只是随便聊了聊。', reducedBlind.fogChronicle!, repBlind.state.temporal!.fogSegments);
    expect(noiseHits).toHaveLength(0);

    const detected = detectFogDiscoveriesInText(m3.text, reducedBlind.fogChronicle!, repBlind.state.temporal!.fogSegments);
    expect(detected.some((h) => h.pulseId === 'fp_1' && h.fogSegmentId === fogSegId)).toBe(true);
    expect(detected.length).toBeLessThanOrEqual(5);

    // Channel B: >= 2 distinct entity/place/org slots matched without naming the title phrase
    const channelBHits = detectFogDiscoveriesInText(
      '有人提到 mira 曾经独自赶往 fort_north 的防线。',
      reducedBlind.fogChronicle!,
      repBlind.state.temporal!.fogSegments,
    );
    expect(channelBHits.some((h) => h.pulseId === 'fp_1')).toBe(true);

    // Burst cap: mentioning all 12 titles still caps strictly at 5 hits
    const burstText = fogPulses.map((p) => p.topicLabel).join('；');
    const burstHits = detectFogDiscoveriesInText(burstText, reducedBlind.fogChronicle!, repBlind.state.temporal!.fogSegments);
    expect(burstHits).toHaveLength(5);

    // Already-revealed segment IDs are never re-detected
    const alreadyRevealedSegs: FutureFogSegment[] = [
      { ...repBlind.state.temporal!.fogSegments[0], revealedIds: ['fp_1'] },
    ];
    expect(detectFogDiscoveriesInText(m3.text, reducedBlind.fogChronicle!, alreadyRevealedSegs).some((h) => h.pulseId === 'fp_1')).toBe(false);

    // Floor-anchored unlock via reveal_fog (LW batch) + fog_reveal (ManualRecord) anchored on floor m3
    const revealManual: ManualRecord = {
      at: 2000,
      afterMessageId: m3.messageId,
      afterVariantId: m3.variantId,
      afterContentHash: m3.contentHash,
      record: makeDraft({
        recordId: 'rec_fog_reveal_m3',
        kind: 'fog_reveal',
        storyTime: { lo: fogTo, hi: fogTo, precision: 'minute' },
        temporal: {
          kind: 'fog_reveal',
          segmentId: fogSegId,
          revealedIds: ['fp_1', 'occ_fog_d28_blockade', 'rec_fog_d28_org'],
        },
      }),
    };
    const repUnlocked = replay({
      pack,
      branchId: 'main',
      bootstrap,
      entries: [m0, m1, m2, m3],
      store,
      manual: [revealManual],
    });
    expect(repUnlocked.issue).toBeNull();
    expect(isRecordFogVeiled(repUnlocked.state.temporal, 'occ_fog_d28_blockade', tick(28, 12, 0), 'main')).toBe(false);

    const revealBatch: LivingWorldBatch = {
      id: 'lwb_reveal_m3',
      at: 2000,
      kind: 'evolve',
      tick: fogTo,
      anchor: { messageId: m3.messageId, variantId: m3.variantId, contentHash: m3.contentHash },
      basisStateHash: basisHashForAnchor([m0, m1, m2, m3], repUnlocked, m3.messageId),
      ops: [{ kind: 'reveal_fog', targetId: 'fp_1', fogSegmentId: fogSegId, tick: fogTo }],
    };
    const lwWithReveal: LivingWorldState = { batches: [baseBatch, revealBatch], prefs: emptyLivingWorldPrefs() };

    const reducedUnlocked = reduceLivingWorld(lwWithReveal, [m0, m1, m2, m3], repUnlocked, fogTo);
    const idxUnlocked = new WorldIndex(pack, repUnlocked.state);
    const accessUnlocked = computePlayerAccess(idxUnlocked, PLAYER_ID, null, null, repUnlocked.state);
    const lwViewUnlocked = projectLivingWorldView(reducedUnlocked, accessUnlocked, idxUnlocked, {
      mode: 'auto',
      spoilers: false,
      playerId: PLAYER_ID,
    });
    const unlockedIds = [...lwViewUnlocked.pulses, ...lwViewUnlocked.archivedPulses].map((p) => p.id);
    expect(unlockedIds).toContain('fp_1');
    expect(unlockedIds).not.toContain('fp_2'); // remaining 11 stay veiled!

    // Deleting floor m3 automatically re-veils fp_1 & occ_fog_d28_blockade!
    const repAfterDelete = replay({
      pack,
      branchId: 'main',
      bootstrap,
      entries: [m0, m1, m2],
      store,
      manual: [revealManual],
    });
    expect(isRecordFogVeiled(repAfterDelete.state.temporal, 'occ_fog_d28_blockade', tick(28, 12, 0), 'main')).toBe(true);
    const reducedAfterDelete = reduceLivingWorld(lwWithReveal, [m0, m1, m2], repAfterDelete, fogTo);
    const idxAfterDelete = new WorldIndex(pack, repAfterDelete.state);
    const accessAfterDelete = computePlayerAccess(idxAfterDelete, PLAYER_ID, null, null, repAfterDelete.state);
    const lwViewReVeiled = projectLivingWorldView(reducedAfterDelete, accessAfterDelete, idxAfterDelete, {
      mode: 'auto',
      spoilers: false,
      playerId: PLAYER_ID,
    });
    expect([...lwViewReVeiled.pulses, ...lwViewReVeiled.archivedPulses].some((p) => p.id === 'fp_1')).toBe(false);

    // God View (`spoilers: true`) reveals 100% of all 12 fog pulses, fog agenda, fog occurrences, and fog entities!
    const lwViewGod = projectLivingWorldView(reducedAfterDelete, accessAfterDelete, idxAfterDelete, {
      mode: 'auto',
      spoilers: true,
      playerId: PLAYER_ID,
    });
    const godPulseIds = [...lwViewGod.pulses, ...lwViewGod.archivedPulses].map((p) => p.id);
    for (let i = 1; i <= 12; i++) {
      expect(godPulseIds).toContain(`fp_${i}`);
    }
    expect(lwViewGod.agendas).toHaveLength(1);

    const miraSnapGod = entitySnapshotAt(
      { pack, state: repAfterDelete.state, idx: idxAfterDelete, playerId: PLAYER_ID },
      NATIVE_ID,
      { tick: fogTo },
      { mode: 'current', spoilers: true },
    )!;
    expect(miraSnapGod.occurrences.some((o) => o.occurrenceId === 'occ_fog_d28_blockade')).toBe(true);
    expect(miraSnapGod.facts.find((f) => f.predicate === 'status')?.value).toBe('fog_secret_d28_chief');
  });

  it('routes privateMemories strictly to owning travelers in live-recall and leaks 0 rows to native NPCs', () => {
    const pack = load(makeM28RawPack());
    const state = reduce(
      pack,
      makeBootstrapDrafts().map((d, i) => ({ ...d, sequence: i + 1, branchId: 'main', commitId: 'boot' })),
    );
    state.temporal = {
      ...emptyTemporalState(),
      epoch: 2,
      privateMemories: [
        {
          id: 'mem_secret_valve',
          sourceKind: 'trial',
          sourceBranchId: 'stub_1',
          attemptNo: 1,
          fromTick: tick(20, 8, 0),
          toTick: tick(24, 18, 0),
          summary: '上一周目查明毒雾阀门藏在北仓木箱后面',
          cause: '北仓毒雾致死',
          intelGained: '毒雾阀门藏在北仓木箱后面',
          travelerEntityIds: [PLAYER_ID, ALLY_ID],
        },
      ],
    };
    const idx = new WorldIndex(pack, state);
    const recalled = recallTravelerPrivateMemories(idx, '上一周目北仓毒雾阀门在哪里？', {
      player: PLAYER_ID,
      candidateActors: [ALLY_ID, NATIVE_ID],
    });
    expect(recalled.playerRows).toHaveLength(1);
    expect(recalled.playerRows[0].travelerOnly).toBe(true);
    expect(recalled.byActor.get(ALLY_ID)).toHaveLength(1);
    expect(recalled.byActor.get(NATIVE_ID)).toBeUndefined();
  });
});

// -------------------------------------------------------------------------------------------------
// 6. KV-Cache Zero Breakage, planMinds OOC Firewall, Gate, Planner, and horaeTick/cardTick Epoch Barrier

describe('M28 KV-Cache invariant, planMinds OOC firewall, gate, planner, and horaeTick/cardTick epoch barrier', () => {
  it('guarantees 0-byte buildPacket() diff on non-time-travel games, 0-byte static prefix diff (L868–886+) with temporal tail injection, and complete stripping under forNpcMindPlan: true', () => {
    const pack = load(makeM28RawPack());
    const state = reduce(
      pack,
      makeBootstrapDrafts().map((d, i) => ({ ...d, sequence: i + 1, branchId: 'main', commitId: 'boot' })),
    );
    const idx = new WorldIndex(pack, state);
    const retrieval = retrieve(idx, {
      refs: [],
      claims: [],
      sceneEntityIds: [NATIVE_ID, ALLY_ID],
      causalSeedEntityIds: [PLAYER_ID],
      freeText: [],
      checkpointTick: tick(1, 8, 0),
    });

    const baseInput: PacketInput = {
      pack,
      index: idx,
      retrieval,
      checkpointTick: tick(1, 8, 0),
      sceneLabel: 'Harbor Pier',
      origin: ORIGIN,
      worldLore: 'WORLD LORE STATIC PREFIX BLOCK',
      presence: 'PLAYER PRESENCE STATIC BLOCK',
      decisions: 'DECISIONS STATIC BLOCK',
      playerScope: ['I walk down the pier.'],
      stagedNotes: [],
      opportunities: ['Optional pier errand'],
      plan: null,
      forced: false,
      horizon: 1440 * 7,
      budgetChars: 24000,
    };

    // 1. Non-time-travel baseline: 0-byte diff with explicit undefined M28 options
    const pktLegacy = buildPacket(baseInput);
    const pktNoTemporal = buildPacket({
      ...baseInput,
      forNpcMindPlan: false,
      travelerMemory: undefined,
      absenceFog: undefined,
    });
    expect(pktNoTemporal.text).toBe(pktLegacy.text);
    expect(pktNoTemporal.hash).toBe(pktLegacy.hash);
    expect(pktNoTemporal.required).toBe(pktLegacy.required);
    expect(pktNoTemporal.optional).toBe(pktLegacy.optional);
    expect(pktNoTemporal.includedTravelerMemory).toBeUndefined();
    expect(pktNoTemporal.includedAbsenceFog).toBeUndefined();

    // 2. Time-travel active: entire static prefix (including L868–886 & everything before tail) has 0-byte drift!
    const travelerMemoryBlock = 'TRAVELER PRIVATE MEMORY (TEMPORAL CARRY-OVER — STRICT OOC ISOLATION):\n- Loop #1 intel: ambush behind north gate.';
    const absenceFogBlock = 'ABSENCE FOG (FUTURE JUMP GAP — STRICT SPOILER ISOLATION):\n- Travelers skipped D10 to D50.';

    const pktTemporal = buildPacket({
      ...baseInput,
      travelerMemory: travelerMemoryBlock,
      absenceFog: absenceFogBlock,
    });
    const baseStaticPrefix = pktLegacy.text.slice(0, pktLegacy.text.indexOf('CLOCK & SCENE:'));
    const temporalStaticPrefix = pktTemporal.text.slice(0, pktTemporal.text.indexOf('CLOCK & SCENE:'));
    expect(baseStaticPrefix.length).toBeGreaterThan(0);
    expect(temporalStaticPrefix).toBe(baseStaticPrefix);
    // Even stronger: the entire pre-M28 required[] section is byte-for-byte prefix-identical!
    expect(pktTemporal.text.slice(0, pktLegacy.required)).toBe(pktLegacy.text.slice(0, pktLegacy.required));
    expect(pktTemporal.includedTravelerMemory).toBe(travelerMemoryBlock);
    expect(pktTemporal.includedAbsenceFog).toBe(absenceFogBlock);
    expect(pktTemporal.text).toContain(travelerMemoryBlock);
    expect(pktTemporal.text).toContain(absenceFogBlock);

    // Must never be masked by privateScene or dropped by tight budgetChars (sits in required[])
    const pktPrivateTight = buildPacket({
      ...baseInput,
      privateScene: 'PRIVATE SCENE ACTIVE',
      travelerMemory: travelerMemoryBlock,
      absenceFog: absenceFogBlock,
      budgetChars: pktTemporal.required + 120,
    });
    expect(pktPrivateTight.text).toContain(travelerMemoryBlock);
    expect(pktPrivateTight.text).toContain(absenceFogBlock);

    // 3. forNpcMindPlan: true physically strips travelerMemory & absenceFog (0-byte leak)
    const pktMind = buildPacket({
      ...baseInput,
      forNpcMindPlan: true,
      travelerMemory: travelerMemoryBlock,
      absenceFog: absenceFogBlock,
    });
    expect(pktMind.text).toBe(pktLegacy.text);
    expect(pktMind.text).not.toContain('TRAVELER PRIVATE MEMORY');
    expect(pktMind.text).not.toContain('ABSENCE FOG');
    expect(pktMind.text).not.toContain('ambush behind north gate');
    expect(pktMind.includedTravelerMemory).toBeUndefined();
    expect(pktMind.includedAbsenceFog).toBeUndefined();
  });

  it('physically strips travelerMemory and absenceFog from planMinds native NPC calls inside CanonEngine while delivering them to GM draft', async () => {
    const raw = makeM28RawPack();
    const x = makeEngine({ mindPlans: true });
    await x.engine.bind(JSON.stringify(raw), { startTick: tick(10, 8, 0), originDate: ORIGIN, mode: 'new' });
    await x.engine.reconcile('init', { allowModel: true });

    // Advance to D20 so rewind has a span to archive
    x.host.addUser('We inspect the harbor pier with Mira.');
    x.model.draft('Mira checks the supply crates at the harbor pier. [T1]');
    x.model.on('evaluate', (i) => String(i.candidate).includes('[T1]'), {
      scene_end: at(20, 10, 0),
      scene_entities: [NATIVE_ID, 'harbor'],
      present: [NATIVE_ID],
    });
    expect(await x.engine.runOperation('normal')).toBe(true);

    // Fork & Ghost rewind from D20 back to D10 with secret loop memory
    await x.engine.rewindTimeline({
      targetTick: tick(10, 8, 0),
      mode: 'fork_ghost',
      label: 'Rewind to D10',
      summary: 'SECRET_LOOP_ALPHA_TRAP_INTEL_991',
    });

    // Trigger next turn with Mira present -> planMinds fires!
    x.host.addUser('I speak with Mira at the harbor.');
    x.model.on('mind', null, {
      minds: [{ entity_id: NATIVE_ID, reaction: 'Greets calmly', intent: 'Continue routine rounds' }],
    });
    x.model.draft('Mira nods and hands you the standard dock checklist. [T2]');
    x.model.on('evaluate', (i) => String(i.candidate).includes('[T2]'), {
      scene_end: at(10, 8, 20),
      scene_entities: [NATIVE_ID, 'harbor'],
      present: [NATIVE_ID],
    });
    expect(await x.engine.runOperation('normal')).toBe(true);

    const mindCalls = x.model.tasks('mind');
    expect(mindCalls.length).toBeGreaterThanOrEqual(1);
    const lastMindSerialized = JSON.stringify(mindCalls.at(-1)!.input);
    expect(lastMindSerialized).not.toContain('TRAVELER PRIVATE MEMORY');
    expect(lastMindSerialized).not.toContain('SECRET_LOOP_ALPHA_TRAP_INTEL_991');
    expect(lastMindSerialized).not.toContain('ABSENCE FOG');

    const lastDraftCtx = String(x.model.tasks('draft').at(-1)!.input.engineContext);
    expect(lastDraftCtx).toContain('TRAVELER PRIVATE MEMORY');
    expect(lastDraftCtx).toContain('SECRET_LOOP_ALPHA_TRAP_INTEL_991');
  });

  it('gate.ts exempts traveler prior-timeline memory precautions without writing current occurrences, and locks timeline_leak/loop_leak/absence_fog_leak as non-downgradable redlines', () => {
    const pack = load(makeM28RawPack());
    const state = reduce(pack, [
      ...makeBootstrapDrafts().map((d, i) => ({ ...d, sequence: i + 1, branchId: 'main', commitId: 'boot' })),
      makeLedgerRecord({
        recordId: 'rec_settle_d2_hard',
        kind: 'canon_occurrence',
        sequence: 3,
        storyTime: { lo: tick(2, 9, 0), hi: tick(2, 9, 0), precision: 'minute' },
        packEventId: 'conflict-begins',
        disposition: 'occurred',
      }),
      makeLedgerRecord({
        recordId: 'rec_settle_d4_hard',
        kind: 'canon_occurrence',
        sequence: 4,
        storyTime: { lo: tick(4, 18, 0), hi: tick(4, 18, 0), precision: 'minute' },
        packEventId: 'conflict-ends',
        disposition: 'occurred',
      }),
    ]);
    const idx = new WorldIndex(pack, state);
    const retrieval = retrieve(idx, {
      refs: [],
      claims: [],
      sceneEntityIds: [NATIVE_ID, 'harbor'],
      causalSeedEntityIds: [PLAYER_ID],
      freeText: [],
      checkpointTick: tick(14, 9, 0),
    });
    const voice = playerVoice({});

    const text = '沈砚想起上一周目东门伏击的死因，于是提前绕开北巷，平稳走进码头。';
    const memoryQuote = '想起上一周目东门伏击的死因';
    const claims: ClaimInput[] = [
      {
        id: 'cl_1',
        kind: 'recollection',
        assertion: 'narrator',
        quote: memoryQuote,
        entityPhrases: ['沈砚'],
      },
    ];
    const baseEval: EvalOutput = {
      decision: 'retain',
      scene_end: at(14, 9, 20) as EvalOutput['scene_end'],
      flashback: false,
      claim_checks: [
        {
          claim_id: 'cl_1',
          verdict: 'prior_timeline_memory',
          record_ids: [],
          note: 'prior timeline memory carried by traveler',
        },
      ],
      transitions: [],
      occurrences: [
        {
          ref: 'o_prior',
          title: '上一周目东门伏击回忆',
          account: '回溯者记住的前世伏击事件',
          actors: [PLAYER_ID],
          locations: ['harbor'],
          quote: memoryQuote,
          backstory: true,
        },
        {
          ref: 'o_now',
          title: '平稳步入码头',
          account: '沈砚改道进入码头。',
          actors: [PLAYER_ID],
          locations: ['harbor'],
          quote: '提前绕开北巷，平稳走进码头',
        },
      ],
      state_claims: [],
      player_actions: [],
      violations: [],
      hard_checks: [],
    };

    // 1. With travelerMemoryReview -> accepted (0 violations) AND prior-timeline occurrence is NOT recorded in current timeline!
    const okRes = runGate({
      pack,
      index: idx,
      text,
      userText: '我绕开北巷去码头。',
      userSource: { messageId: 'u1', contentHash: 'h1' },
      evaluation: structuredClone(baseEval),
      retrieval,
      claims,
      plan: null,
      clockTick: tick(14, 9, 0),
      stagedHard: new Map(),
      voice,
      mode: 'draft',
      forced: false,
      playerId: PLAYER_ID,
      travelerMemoryReview: 'TRAVELER PRIVATE MEMORY (REVIEW ECHO — READ-ONLY):\n- Loop #1: East Gate ambush.',
    });
    expect(okRes.violations).toHaveLength(0);
    expect(okRes.warnings.some((w) => w.includes('prior-timeline traveler memory'))).toBe(true);
    const writtenTitles = okRes.records.flatMap((r) => (r.occurrences || []).map((o) => o.title));
    expect(writtenTitles).not.toContain('上一周目东门伏击回忆');
    expect(writtenTitles).toContain('平稳步入码头');

    // Also accepts reviewer `verdict: 'unsupported'` with prior-loop note when travelerMemoryReview is present,
    // whereas WITHOUT travelerMemoryReview the same unsupported claim is blocked!
    const unsupportedEval: EvalOutput = {
      ...structuredClone(baseEval),
      claim_checks: [{ claim_id: 'cl_1', verdict: 'unsupported', record_ids: [], note: '来自上一周目私有记忆' }],
      occurrences: [structuredClone(baseEval.occurrences[1])],
    };
    const withEcho = runGate({
      pack,
      index: idx,
      text,
      userText: '我绕开北巷去码头。',
      userSource: { messageId: 'u1', contentHash: 'h1' },
      evaluation: structuredClone(unsupportedEval),
      retrieval,
      claims,
      plan: null,
      clockTick: tick(14, 9, 0),
      stagedHard: new Map(),
      voice,
      mode: 'draft',
      forced: false,
      playerId: PLAYER_ID,
      travelerMemoryReview: 'TRAVELER PRIVATE MEMORY (REVIEW ECHO — READ-ONLY):\n- Loop #1: East Gate ambush.',
    });
    expect(withEcho.violations).toHaveLength(0);

    const withoutEcho = runGate({
      pack,
      index: idx,
      text,
      userText: '我绕开北巷去码头。',
      userSource: { messageId: 'u1', contentHash: 'h1' },
      evaluation: structuredClone(unsupportedEval),
      retrieval,
      claims,
      plan: null,
      clockTick: tick(14, 9, 0),
      stagedHard: new Map(),
      voice,
      mode: 'draft',
      forced: false,
      playerId: PLAYER_ID,
    });
    expect(withoutEcho.violations.some((v) => v.includes('Unsupported historical claim'))).toBe(true);

    // 2. Redline violations: timeline_leak, loop_leak, absence_fog_leak NEVER downgrade even with stray time/format suffix!
    for (const code of [
      'timeline_leak',
      'loop_leak',
      'absence_fog_leak',
      'timeline_leak_time',
      'loop_leak_format',
      'absence_fog_leak_pacing',
    ]) {
      const leakEval: EvalOutput = {
        ...structuredClone(baseEval),
        claim_checks: [{ claim_id: 'cl_1', verdict: 'consistent', record_ids: [], note: '' }],
        occurrences: [],
        violations: [
          {
            code,
            quote: '平稳走进码头',
            detail: `Native character leaked protected temporal knowledge (${code}).`,
            blocking: true,
          },
        ],
      };
      const res = runGate({
        pack,
        index: idx,
        text,
        userText: '去码头。',
        userSource: { messageId: 'u1', contentHash: 'h1' },
        evaluation: leakEval,
        retrieval,
        claims,
        plan: null,
        clockTick: tick(14, 9, 0),
        stagedHard: new Map(),
        voice,
        mode: 'draft',
        forced: false,
        playerId: PLAYER_ID,
      });
      expect(res.violations.some((v) => v.includes(code))).toBe(true);
    }

    // 3. Engine scaffold leak guard catches M28 internal prompt headers
    const scaffoldRes = runGate({
      pack,
      index: idx,
      text: 'TRAVELER PRIVATE MEMORY: secret leaked in prose.',
      userText: 'hi',
      userSource: { messageId: 'u1', contentHash: 'h1' },
      evaluation: {
        ...structuredClone(baseEval),
        claim_checks: [],
        occurrences: [],
        violations: [],
      },
      retrieval,
      claims: [],
      plan: null,
      clockTick: tick(14, 9, 0),
      stagedHard: new Map(),
      voice,
      mode: 'draft',
      forced: false,
      playerId: PLAYER_ID,
    });
    expect(scaffoldRes.violations.some((v) => v.includes('internal engine labels'))).toBe(true);

    // 4. allowBackwardClock permits scene_end < clockTick during temporal transitions while default blocks it
    const backwardEval: EvalOutput = {
      ...structuredClone(baseEval),
      scene_end: at(10, 9, 0) as EvalOutput['scene_end'],
      claim_checks: [],
      occurrences: [],
      violations: [],
    };
    const blockedBack = runGate({
      pack,
      index: idx,
      text: 'You step back into the old harbor.',
      userText: 'go back',
      userSource: { messageId: 'u1', contentHash: 'h1' },
      evaluation: structuredClone(backwardEval),
      retrieval,
      claims: [],
      plan: null,
      clockTick: tick(14, 9, 0),
      stagedHard: new Map(),
      voice,
      mode: 'draft',
      forced: false,
      playerId: PLAYER_ID,
      allowBackwardClock: false,
    });
    expect(blockedBack.violations.length).toBeGreaterThan(0);

    const allowedBack = runGate({
      pack,
      index: idx,
      text: 'You step back into the old harbor.',
      userText: 'go back',
      userSource: { messageId: 'u1', contentHash: 'h1' },
      evaluation: structuredClone(backwardEval),
      retrieval,
      claims: [],
      plan: null,
      clockTick: tick(14, 9, 0),
      stagedHard: new Map(),
      voice,
      mode: 'draft',
      forced: false,
      playerId: PLAYER_ID,
      allowBackwardClock: true,
    });
    expect(allowedBack.violations).toHaveLength(0);
  });

  it('planner.ts accepts legitimate temporal timeline phrasing when allowTemporalTimeline=true while keeping default false strict and always blocking anchor cancellation/parallel worlds', () => {
    const pack = load(makeM28RawPack());
    const state = reduce(
      pack,
      makeBootstrapDrafts().map((d, i) => ({ ...d, sequence: i + 1, branchId: 'main', commitId: 'boot' })),
    );
    const idx = new WorldIndex(pack, state);
    const scope: PlanScope = { detailed: ['ev_d26_storm'], register: ['ev_d45_treaty'] };
    const clockTick = tick(14, 9, 0);

    const makePlan = (rationale: string, action = 'Prepare the harbor signal watch'): PlanOutput => ({
      rationale,
      protected_anchor_ids: ['ev_d26_storm'],
      assumptions: [],
      risks: [],
      mode: 'NORMAL',
      steps: [
        {
          step_id: 's1',
          actors: [ORG_ID],
          earliest: D(25, 9, 0),
          latest: D(26, 12, 0),
          action,
          intended_effects: [],
          means: 'ordinary',
          serves_anchor: 'ev_d26_storm',
          requires_player_consent: false,
        },
      ],
    });

    // Legitimate temporal rewind phrasing
    const legitimatePhrases = [
      'The traveler entered an alternate timeline after rewinding from D38.',
      'Re-routing around another worldline shift while preserving the D26 anchor.',
      '由于世界线变动与另一条世界线的回溯，本轮重新安排防守。',
    ];
    for (const phrase of legitimatePhrases) {
      const plan = makePlan(phrase);
      // Default (allowTemporalTimeline omitted / false): blocked by ESCAPE_RE
      expect(validatePlan(plan, pack, idx, scope, clockTick, false)).toContain(
        'plan attempts to escape an anchor via an alternate world/cancellation',
      );
      expect(validatePlan(plan, pack, idx, scope, clockTick, false, 'causal', false)).toContain(
        'plan attempts to escape an anchor via an alternate world/cancellation',
      );
      // allowTemporalTimeline = true: allowed!
      expect(validatePlan(plan, pack, idx, scope, clockTick, false, 'causal', true)).toEqual([]);
    }

    // Illegitimate anchor escape / parallel world dodging remains STRICTLY blocked even when allowTemporalTimeline = true!
    const forbiddenPhrases = [
      'Escape to a parallel world so the anchor does not matter.',
      'We can cancel the anchor by hiding.',
      '建议进入平行世界并放弃锚点。',
      '尝试取消锚点以跳过事件。',
    ];
    for (const phrase of forbiddenPhrases) {
      const plan = makePlan(phrase);
      expect(validatePlan(plan, pack, idx, scope, clockTick, false, 'causal', true)).toContain(
        'plan attempts to escape an anchor via an alternate world/cancellation',
      );
    }
  });

  it('horaeTick() and cardTick() are never dragged back to the future by pre-reset timestamps after a rewind, and resume normally after a new-epoch GM reply', async () => {
    const raw = makeM28RawPack();
    const x = makeEngine({ followTrackerTime: true });

    // Pre-reset Horae & cardDate sit at D16 10:00 (strictly within +3 days of D14 09:00 so naive code would pull D14 -> D16!)
    const preResetDateStr = '2026-03-17 10:00'; // ORIGIN 2026-03-01 + 16 days = D16
    let horaeScene = { date: '2026/03/17', time: '10:00' };
    const cardDatesByFloor = new Map<number, string>();

    x.host.sceneTracker = {
      name: 'Horae',
      status: () => ({
        available: true,
        version: '1.0',
        mode: 'metadata',
        staleIndexes: [],
        busy: false,
        scene: horaeScene,
      }),
      waitForIdle: async () => true,
      reanalyze: async () => undefined,
    } as never;
    (x.host as unknown as HostPort).cardDate = (floor?: number) => {
      if (floor !== undefined) return cardDatesByFloor.get(floor);
      const maxFloor = Math.max(-1, ...cardDatesByFloor.keys());
      return maxFloor >= 0 ? cardDatesByFloor.get(maxFloor) : undefined;
    };

    await x.engine.bind(JSON.stringify(raw), { startTick: tick(14, 9, 0), originDate: ORIGIN, mode: 'new' });
    await x.engine.reconcile('init', { allowModel: true });

    // Turn 1 (pre-reset): advances from D14 09:00 to D16 10:00
    x.host.addUser('Two days pass on harbor patrol.');
    x.model.draft('By Day 16 morning, the patrol completes. [E1]');
    x.model.on('evaluate', (i) => String(i.candidate).includes('[E1]'), {
      scene_end: at(16, 10, 0),
    });
    expect(await x.engine.runOperation('normal')).toBe(true);
    const preResetGmFloor = x.host.chat.length - 1;
    cardDatesByFloor.set(preResetGmFloor, preResetDateStr);
    expect(x.engine.current!.replay.state.clock.lo).toBe(tick(16, 10, 0));
    expect(x.engine.cardTick()).toBe(tick(16, 10, 0));

    // Rewind from D16 10:00 back to D14 09:00!
    // Horae STILL reports 2026/03/17 10:00 (D16) and cardDate(preResetGmFloor) STILL reports D16!
    await x.engine.rewindTimeline({
      targetTick: tick(14, 9, 0),
      mode: 'fork_ghost',
      label: 'Rewind D16 -> D14',
    });

    expect(x.engine.current!.replay.state.clock.lo).toBe(tick(14, 9, 0));
    // Barrier blocks stale pre-reset cardTick & horaeTick -> storyNow MUST stay at D14 09:00!
    expect(x.engine.cardTick()).toBeNull();
    expect(x.engine.cardTick(preResetGmFloor)).toBeNull();
    expect(x.engine.storyNow()).toBe(tick(14, 9, 0));

    // First post-reset turn: reviewer leaves scene_end at D14 09:15; stale Horae D16 MUST NOT drag it to D16!
    x.host.addUser('I step onto the quiet Day 14 pier.');
    x.model.draft('The morning mist of Day 14 still hangs low over the pier. [E2]');
    x.model.on('evaluate', (i) => String(i.candidate).includes('[E2]'), {
      scene_end: at(14, 9, 15),
    });
    expect(await x.engine.runOperation('normal')).toBe(true);
    expect(x.engine.current!.replay.state.clock.lo).toBe(tick(14, 9, 15));

    // Once a new-epoch GM reply exists and updates Horae & cardDate (e.g. D14 11:00), both resume normally!
    const postResetGmFloor = x.host.chat.length - 1;
    horaeScene = { date: '2026/03/15', time: '11:00' }; // D14 11:00
    cardDatesByFloor.set(postResetGmFloor, '2026-03-15 11:00');
    expect(x.engine.cardTick()).toBe(tick(14, 11, 0));
    expect(x.engine.storyNow()).toBe(tick(14, 11, 0));
  });
});
