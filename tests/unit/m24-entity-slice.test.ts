import { describe, expect, it } from 'vitest';
import type { CanonPack, LedgerRecord, Occurrence } from '../../src/core/domain/types';
import { reduce } from '../../src/core/domain/reducer';
import { WorldIndex } from '../../src/core/domain/world-query';
import type { AssetBatch } from '../../src/core/runtime/assets';
import {
  buildEntityTimelineData,
  buildFloorClockMap,
  diffEntitySnapshots,
  entityMilestones,
  entitySnapshotAt,
  sampleEntityTrack,
  sliceAssetsAt,
} from '../../src/core/runtime/entity-slice';
import { baseKey, stateHash, type ReplayResult } from '../../src/core/runtime/replay';
import type { CampaignData, Interpretation } from '../../src/core/runtime/types';
import { makeEngine, tick } from './fake';
import { demoRaw, load, ordinary } from './helpers';

// -------------------------------------------------------------------------------------------------
// Fixtures

function makeM24Pack(): CanonPack {
  const p = demoRaw();
  const src = p.sources[0].id;
  p.sources.push({
    id: 'gate_secret_org',
    title: 'Locked gate source',
    locator: 'hidden',
    kind: 'editorial',
    notes: '',
  });
  p.coverage.end = { day: 12, minute: 0 };
  const existingPreds = new Set(p.predicates.map((pr) => pr.id));
  const extraPreds: CanonPack['predicates'] = [
    { id: 'status', description: 'current entity status', value_type: 'string' },
    { id: 'exists', description: 'organization still exists', value_type: 'boolean' },
    { id: 'members', description: 'organization members', value_type: 'entity_set' },
    { id: 'leader', description: 'organization leader', value_type: 'entity_ref' },
    { id: 'headquarters', description: 'organization HQ', value_type: 'entity_ref' },
    { id: 'controlled_by', description: 'place controlled by org', value_type: 'entity_ref' },
    { id: 'influence', description: 'organization influence', value_type: 'string' },
  ];
  for (const pr of extraPreds) {
    if (!existingPreds.has(pr.id)) p.predicates.push(pr);
  }
  p.entities.push(
    {
      id: 'mask_a',
      name: 'Night Crow',
      aliases: ['Crow'],
      kind: 'person',
      static_description: 'Masked alter-ego of Mira.',
      source_refs: [src],
    },
    {
      id: 'victim',
      name: 'Dorian Clerk',
      aliases: [],
      kind: 'person',
      static_description: 'Harbor ledger clerk.',
      source_refs: [src],
    },
    {
      id: 'gate_hidden_person',
      name: 'Locked Phantom',
      aliases: [],
      kind: 'person',
      static_description: 'Should never appear when gate_ locked.',
      source_refs: ['gate_secret_org'],
    },
    {
      id: 'fort_north',
      name: 'North Watchtower',
      aliases: [],
      kind: 'place',
      static_description: 'Northern stronghold.',
      source_refs: [src],
    },
    {
      id: 'port_east',
      name: 'East Quay',
      aliases: [],
      kind: 'place',
      static_description: 'Eastern port.',
      source_refs: [src],
    },
    {
      id: 'warehouse_west',
      name: 'West Warehouse',
      aliases: [],
      kind: 'place',
      static_description: 'Waterfront warehouse.',
      source_refs: [src],
    },
    {
      id: 'shadow_guild',
      name: 'Shadow Guild',
      aliases: [],
      kind: 'organization',
      static_description: 'A small secret guild with no territories.',
      source_refs: [src],
    },
  );

  // Give Mira two-stage aspects (before & after a future event `ev_awaken`)
  const mira = p.entities.find((e) => e.id === 'mira')!;
  mira.static_description = 'Secret canon biography that must not leak in blind play.';
  mira.aspects = {
    nature: [
      {
        from_event: null,
        until_event: 'ev_awaken',
        habits: 'Walks the docks at dawn.',
        uses: 'Basic ledger tools.',
        others: 'Polite to sailors.',
        limits: 'No combat training.',
      },
      {
        from_event: 'ev_awaken',
        why: 'Awakened storm power',
        habits: 'Commands coastal lightning.',
        uses: 'Arc lantern.',
        others: 'Feared by smugglers.',
        limits: 'Drains stamina rapidly.',
      },
    ],
    abilities: [
      {
        id: 'ab_future_arc',
        name: 'Storm Arc',
        gist: 'Summons lightning.',
        text: 'Summons coastal lightning.',
        parts: [{ part: 'effect', text: 'Summons coastal lightning.' }],
        from_event: 'ev_awaken',
        source_refs: [src],
      },
    ],
  };

  p.events.push({
    id: 'ev_awaken',
    title: 'Storm Awakening',
    summary: 'Mira awakens storm power at the north tower.',
    classification: 'SOFT',
    required_description: null,
    when: {
      earliest: { day: 8, minute: 600 },
      latest: { day: 8, minute: 720 },
      precision: 'range',
      label: 'Day 8 morning',
      basis: 'documented',
      notes: '',
    },
    entity_ids: ['mira'],
    location_ids: ['fort_north'],
    arc_id: null,
    canonical_preconditions: { all: [] },
    outcomes: [],
    canonical_effects: [
      { op: 'set', fact: { entity_id: 'mira', predicate: 'status', value: 'awakened' }, until: 'lasting' },
    ],
    visibility: { mode: 'public', knower_ids: [] },
    participation: { offer: 'when_relevant', hook: '' },
    source_refs: [src],
    author_note: '',
  });

  // M15 secret same_body identity link between mira and mask_a
  p.identity_links = [
    {
      people: ['mira', 'mask_a'],
      mode: 'same_body',
      secrecy: 'secret',
      knower_ids: [],
      note: 'Mira secretly operates as Night Crow.',
      source_refs: [src],
    },
  ];

  // Initial facts: council has headquarters + both mira and mask_a as members
  p.initial_state.facts.push(
    { fact: { entity_id: 'council', predicate: 'members', value: ['mira', 'mask_a'] }, source_refs: [src], note: '' },
    { fact: { entity_id: 'council', predicate: 'leader', value: 'mira' }, source_refs: [src], note: '' },
    { fact: { entity_id: 'council', predicate: 'headquarters', value: 'harbor' }, source_refs: [src], note: '' },
  );

  ordinary(p);
  return p;
}

function makeFloorRecord(
  seq: number,
  msg: { messageId: string; variantId: string; contentHash: string },
  storyTick: number,
  patch: Partial<LedgerRecord> = {},
): LedgerRecord {
  return {
    recordId: `rec-${seq}`,
    commitId: `c-${msg.messageId}`,
    branchId: 'b1',
    sequence: seq,
    kind: 'time_advance',
    storyTime: { lo: storyTick, hi: storyTick, precision: 'minute' },
    sourceRefs: [{ messageId: msg.messageId, variantId: msg.variantId, contentHash: msg.contentHash, spans: [] }],
    factsSetOrUnset: [],
    eventOccurrenceIds: [],
    visibility: { mode: 'public', knower_ids: [] },
    summary: `floor ${msg.messageId}`,
    evidenceKind: 'direct',
    ...patch,
  };
}

function makeInterp(
  msg: { messageId: string; variantId: string; contentHash: string; role: 'user' | 'gm' },
  opts: { flashback?: boolean; records?: LedgerRecord[] } = {},
): Interpretation {
  return {
    key: baseKey(msg),
    messageId: msg.messageId,
    variantId: msg.variantId,
    contentHash: msg.contentHash,
    role: msg.role,
    commitId: `c-${msg.messageId}`,
    createdAt: 1000,
    origin: 'engine_commit',
    records: (opts.records || []).map(({ sequence: _s, branchId: _b, commitId: _c, ...rest }) => rest),
    intents: [],
    stateClaims: [],
    playerActions: [],
    dependsOn: [],
    sceneEnd: null,
    flashback: opts.flashback === true,
    sceneEntities: [],
    offscreenBasis: [],
    warnings: [],
  };
}

// -------------------------------------------------------------------------------------------------
// 1. Zero-modification assets.ts temporal slicing (sliceAssetsAt + buildFloorClockMap)

describe('M24 zero-modification assets.ts temporal slicing', () => {
  it('slices multi-floor open/buy/hold/settle chronologically, keeps flashback floors aligned, and enforces blind-play privacy', () => {
    const pack = load(makeM24Pack());
    const playerId = 'rt.player.hero';

    const m0 = { messageId: 'm0', variantId: 'v0', contentHash: 'h0', role: 'gm' as const }; // D0: open + buy
    const m1 = { messageId: 'm1', variantId: 'v1', contentHash: 'h1', role: 'gm' as const }; // D2: hold_money + NPC secret debt + org property
    const m2 = { messageId: 'm2', variantId: 'v2', contentHash: 'h2', role: 'gm' as const }; // Flashback to D0! (must inherit D2)
    const m3 = { messageId: 'm3', variantId: 'v3', contentHash: 'h3', role: 'gm' as const }; // D4: settle_hold + private commit floor
    const m4 = { messageId: 'm4', variantId: 'v4', contentHash: 'h4', role: 'gm' as const }; // D6: public settle_hold

    const manifest: CampaignData['manifest'] = [m0, m1, m2, m3, m4];

    const records: LedgerRecord[] = [
      {
        recordId: 'rec-boot',
        commitId: 'bootstrap',
        branchId: 'b1',
        sequence: 1,
        kind: 'initial_bootstrap',
        storyTime: { lo: tick(0, 8), hi: tick(0, 8), precision: 'minute' },
        sourceRefs: [],
        factsSetOrUnset: pack.pack.initial_state.facts.map((f) => ({
          op: 'set' as const,
          entity_id: f.fact.entity_id,
          predicate: f.fact.predicate,
          value: f.fact.value,
        })),
        eventOccurrenceIds: [],
        visibility: { mode: 'public', knower_ids: [] },
        summary: 'bootstrap',
        evidenceKind: 'bootstrap',
        runtimeEntities: [
          { id: playerId, name: 'Traveler', aliases: [], kind: 'person', description: 'player' },
        ],
      },
      makeFloorRecord(2, m0, tick(0, 10)),
      makeFloorRecord(3, m1, tick(2, 10)),
      // Flashback floor m2 talks about Day 0 (tick(0, 9)), MUST NOT drag floorTick back to D0!
      makeFloorRecord(4, m2, tick(0, 9), { kind: 'world_event' }),
      // Floor m3 is an ALL-PRIVATE commit floor (secret to Mira only, not player)
      makeFloorRecord(5, m3, tick(4, 10), {
        kind: 'world_event',
        visibility: { mode: 'secret', knower_ids: ['mira'] },
      }),
      // Floor m4 is public at Day 6
      makeFloorRecord(6, m4, tick(6, 10)),
    ];

    const state = reduce(pack, records);
    const idx = new WorldIndex(pack, state);
    const replay: ReplayResult = {
      state,
      ledger: records,
      prefixHashes: [],
      stateHashes: [],
      applied: [
        { index: 0, key: baseKey(m0), interp: makeInterp(m0, { records: [records[1]] }) },
        { index: 1, key: baseKey(m1), interp: makeInterp(m1, { records: [records[2]] }) },
        { index: 2, key: baseKey(m2), interp: makeInterp(m2, { flashback: true, records: [records[3]] }) },
        { index: 3, key: baseKey(m3), interp: makeInterp(m3, { records: [records[4]] }) },
        { index: 4, key: baseKey(m4), interp: makeInterp(m4, { records: [records[5]] }) },
      ],
      issue: null,
      fingerprint: 'fp',
    };

    // Verify floor clock map: m2 flashback inherits D2 (tick(2, 10), seq=3), NOT D0!
    const fcm = buildFloorClockMap(manifest, state, replay, tick(0, 8));
    expect(fcm.byMessageId.get('m0')!.tick).toBe(tick(0, 10));
    expect(fcm.byMessageId.get('m1')!.tick).toBe(tick(2, 10));
    expect(fcm.byMessageId.get('m2')!.flashback).toBe(true);
    expect(fcm.byMessageId.get('m2')!.tick).toBe(tick(2, 10));
    expect(fcm.byMessageId.get('m2')!.seq).toBe(3);
    expect(fcm.byMessageId.get('m3')!.tick).toBe(tick(4, 10));
    expect(fcm.byMessageId.get('m4')!.tick).toBe(tick(6, 10));

    // WeakMap cache returns identical object reference on repeat call
    expect(buildFloorClockMap(manifest, state, replay, tick(0, 8))).toBe(fcm);

    const assetJournal: AssetBatch[] = [
      // Floor 0 (D0): open player purse, mira purse, mask_a purse, council treasury; same-floor buy for player
      {
        id: 'b0',
        at: 1,
        anchor: m0,
        ops: [
          { op: 'open', owner: playerId, name: 'Traveler Purse', currency: 'G', amount: '1000.00' },
          { op: 'buy', account: 'ab0-0', amount: '200.00', name: 'Brass Compass', kind: 'item', count: 1 },
          { op: 'open', owner: 'mira', name: 'Mira Vault', currency: 'G', amount: '500.00' },
          { op: 'open', owner: 'mask_a', name: 'Crow Stash', currency: 'G', amount: '900.00' },
          { op: 'open', owner: 'council', name: 'Council Treasury', currency: 'G', amount: '5000.00' },
          { op: 'register', owner: 'mira', name: 'Secret Cipher', kind: 'item', count: 1 },
          { op: 'register', owner: 'mira', name: 'Harbor Pass', kind: 'item', count: 1, known: [playerId] },
        ],
      },
      // Floor 1 (D2): hold_money from player to mira, NPC-only debt mira->victim, council property at warehouse_west
      {
        id: 'b1',
        at: 2,
        anchor: m1,
        ops: [
          { op: 'hold_money', account: 'ab0-0', amount: '150.00', dest: 'ab0-2', reason: 'Escrow deposit' },
          { op: 'open', owner: 'victim', name: 'Clerk Purse', currency: 'G', amount: '50.00' },
          { op: 'loan', account: 'ab0-2', dest: 'ab1-1', amount: '100.00', terms: 'Private loan' },
          { op: 'register', owner: 'council', name: 'West Depot', kind: 'property', location: 'warehouse_west', known: [playerId] },
        ],
      },
      // Floor 2 (Flashback about D0! Inherits D2 tick): income +300 to player
      {
        id: 'b2',
        at: 3,
        anchor: m2,
        ops: [{ op: 'income', account: 'ab0-0', amount: '300.00' }],
      },
      // Floor 3 (D4, ALL-PRIVATE commit floor): secret register item for mira
      {
        id: 'b3',
        at: 4,
        anchor: m3,
        ops: [{ op: 'register', owner: 'mira', name: 'Private Relic', kind: 'item', count: 1, known: [playerId] }],
      },
      // Floor 4 (D6): settle the escrow hold from player to mira
      {
        id: 'b4',
        at: 5,
        anchor: m4,
        ops: [{ op: 'settle_hold', hold: 'hmb1-0', reason: 'Delivered' }],
      },
    ];

    const baseSliceReq = { manifest, assetJournal, state, replay, idx, startTick: tick(0, 8), playerId };

    // At D0 (tick(0, 10)): player has 800G (1000 - 200) and Brass Compass; flashback b2 (+300) MUST NOT leak to D0!
    const pD0 = sliceAssetsAt({ ...baseSliceReq, spoilers: false, entityId: playerId, cp: { tick: tick(0, 10) } });
    expect(pD0.accountsRedacted).toBe(false);
    expect(pD0.accounts).toHaveLength(1);
    expect(pD0.accounts[0].cents).toBe(80000);
    expect(pD0.items.map((x) => x.name)).toEqual(['Brass Compass']);
    expect(pD0.holds).toHaveLength(0);

    // Slider scrubbing between D0 and D1 (no asset change) hits step cache and produces identical result
    const pD1 = sliceAssetsAt({ ...baseSliceReq, spoilers: false, entityId: playerId, cp: { tick: tick(1, 12) } });
    expect(pD1.accounts[0].cents).toBe(80000);

    // At D2 (tick(2, 10)): hold_money (-150) + flashback b2 (+300) => 800 - 150 + 300 = 950G, 1 open hold
    const pD2 = sliceAssetsAt({ ...baseSliceReq, spoilers: false, entityId: playerId, cp: { tick: tick(2, 10) } });
    expect(pD2.accounts[0].cents).toBe(95000);
    expect(pD2.holds).toHaveLength(1);
    expect(pD2.holds[0].id).toBe('hmb1-0');

    // At D6 (tick(6, 10)): hold settled -> 0 open holds, player still 950G; mira has 500 - 100 + 150 = 550G (with spoilers)
    const pD6 = sliceAssetsAt({ ...baseSliceReq, spoilers: false, entityId: playerId, cp: { tick: tick(6, 10) } });
    expect(pD6.holds).toHaveLength(0);
    expect(pD6.accounts[0].cents).toBe(95000);

    // Blind play for NPC Mira at D6:
    // - Account balances redacted (accountsRedacted: true, accounts: [])
    // - Secret Cipher hidden (player not in known), Harbor Pass visible (player in known)
    // - Private Relic on all-private floor m3 FILTERED OUT in blind play!
    // - NPC-to-NPC debt (mira -> victim) hidden in blind play
    // - Strictly single entity: Crow Stash (mask_a) NEVER merged into mira even with spoilers!
    const miraBlindD6 = sliceAssetsAt({ ...baseSliceReq, spoilers: false, entityId: 'mira', cp: { tick: tick(6, 10) } });
    expect(miraBlindD6.accountsRedacted).toBe(true);
    expect(miraBlindD6.accounts).toEqual([]);
    expect(miraBlindD6.items.map((x) => x.name)).toEqual(['Harbor Pass']);
    expect(miraBlindD6.debts).toHaveLength(0);

    // Spoilers=true for Mira at D6: sees 550G account, all 3 items (incl. Private Relic on m3), debt to victim,
    // and STILL does NOT merge mask_a's 900G Crow Stash!
    const miraSpoilD6 = sliceAssetsAt({ ...baseSliceReq, spoilers: true, entityId: 'mira', cp: { tick: tick(6, 10) } });
    expect(miraSpoilD6.accountsRedacted).toBe(false);
    expect(miraSpoilD6.accounts.map((a) => [a.name, a.cents])).toEqual([['Mira Vault', 55000]]);
    expect(miraSpoilD6.items.map((x) => x.name).sort()).toEqual(['Harbor Pass', 'Private Relic', 'Secret Cipher']);
    expect(miraSpoilD6.debts).toHaveLength(1);

    // Organization OrgAssetSignal (council): propertyCount = 1, propertyLocationIds = ['warehouse_west']
    const councilBlind = sliceAssetsAt({ ...baseSliceReq, spoilers: false, entityId: 'council', cp: { tick: tick(6, 10) } });
    expect(councilBlind.accountsRedacted).toBe(true);
    expect(councilBlind.propertyCount).toBe(1);
    expect(councilBlind.propertyLocationIds).toEqual(['warehouse_west']);
    expect(councilBlind.orgSignal.accountCount).toBe(0);
    expect(councilBlind.orgSignal.netMajorAmount).toBe(0);
    expect(councilBlind.orgSignal.propertyCount).toBe(1);

    const councilSpoil = sliceAssetsAt({ ...baseSliceReq, spoilers: true, entityId: 'council', cp: { tick: tick(6, 10) } });
    expect(councilSpoil.accountsRedacted).toBe(false);
    expect(councilSpoil.orgSignal.accountCount).toBe(1);
    expect(councilSpoil.orgSignal.netMajorAmount).toBe(5000);
    expect(councilSpoil.orgSignal.propertyCount).toBe(1);
  });
});

// -------------------------------------------------------------------------------------------------
// 2. Blind-play 5 Physical Iron Gates

describe('M24 blind-play 5 physical iron gates', () => {
  it('enforces future clamp/rejection, unoccurred aspect hiding, unrevealed M15 member dedup, and anonymous actor concealment', () => {
    const pack = load(makeM24Pack());
    const playerId = 'rt.player.hero';
    const anonOcc: Occurrence = {
      occurrenceId: 'occ-anon-1',
      title: 'Anonymous Tip-Off',
      account: 'A masked informant slipped a note to Dorian.',
      actors: ['mira'],
      affected: ['victim'],
      locations: ['harbor'],
      time: { lo: tick(1, 12), hi: tick(1, 12), precision: 'minute' },
      outcome: [],
      causes: [],
      refPhrases: [],
      origin: 'gm',
      visibility: { mode: 'public', knower_ids: [] },
      anonymous: true,
    };

    const records: LedgerRecord[] = [
      {
        recordId: 'r1',
        commitId: 'c1',
        branchId: 'b1',
        sequence: 1,
        kind: 'initial_bootstrap',
        storyTime: { lo: tick(0, 8), hi: tick(0, 8), precision: 'minute' },
        sourceRefs: [],
        factsSetOrUnset: pack.pack.initial_state.facts.map((f) => ({
          op: 'set' as const,
          entity_id: f.fact.entity_id,
          predicate: f.fact.predicate,
          value: f.fact.value,
        })),
        eventOccurrenceIds: [],
        visibility: { mode: 'public', knower_ids: [] },
        summary: 'boot',
        evidenceKind: 'bootstrap',
        runtimeEntities: [{ id: playerId, name: 'Traveler', aliases: [], kind: 'person', description: 'player' }],
      },
      {
        recordId: 'r2',
        commitId: 'c2',
        branchId: 'b1',
        sequence: 2,
        kind: 'time_advance',
        storyTime: { lo: tick(2, 10), hi: tick(2, 10), precision: 'minute' },
        sourceRefs: [],
        factsSetOrUnset: [],
        eventOccurrenceIds: ['occ-anon-1'],
        occurrences: [anonOcc],
        visibility: { mode: 'public', knower_ids: [] },
        summary: 'Day 2 anonymous note',
        evidenceKind: 'direct',
      },
      {
        recordId: 'r3',
        commitId: 'c3',
        branchId: 'b1',
        sequence: 3,
        kind: 'world_event',
        storyTime: { lo: tick(2, 11), hi: tick(2, 11), precision: 'minute' },
        sourceRefs: [],
        factsSetOrUnset: [{ op: 'set', entity_id: 'mira', predicate: 'status', value: 'secretly plotting' }],
        eventOccurrenceIds: [],
        visibility: { mode: 'secret', knower_ids: ['mira'] },
        summary: 'secret fact',
        evidenceKind: 'direct',
      },
    ];

    const state = reduce(pack, records);
    const idx = new WorldIndex(pack, state);
    const runtimeInput = { pack, state, idx, playerId };

    // Iron Gate #1: Future tick clamped by default, rejected when clampFuture: false
    const futureTick = tick(9, 0);
    const clamped = entitySnapshotAt(runtimeInput, 'mira', { tick: futureTick }, { mode: 'current', spoilers: false });
    expect(clamped).not.toBeNull();
    expect(clamped!.effectiveTick).toBe(state.clock.hi);

    const rejected = entitySnapshotAt(
      runtimeInput,
      'mira',
      { tick: futureTick },
      { mode: 'current', spoilers: false, clampFuture: false },
    );
    expect(rejected).toBeNull();

    // Milestones: blind play NEVER generates future nodes; spoilers=true includes future ev_awaken
    const blindMs = entityMilestones(runtimeInput, 'mira', { mode: 'current', spoilers: false });
    expect(blindMs.every((m) => m.phase !== 'future' && m.tick <= state.clock.hi)).toBe(true);

    const spoilMs = entityMilestones(runtimeInput, 'mira', { mode: 'current', spoilers: true });
    expect(spoilMs.some((m) => m.phase === 'future' && m.eventId === 'ev_awaken')).toBe(true);

    // Iron Gate #2: Future aspects hidden (only stage 0 nature, until_event stripped, no ab_future_arc, no secret status, no gate_ entity)
    expect(clamped!.nature?.index).toBe(0);
    expect(clamped!.nature?.version.until_event).toBeUndefined();
    expect(clamped!.abilities).toHaveLength(0);
    expect(clamped!.status).toBeNull(); // secret 'secretly plotting' hidden
    expect(clamped!.description).toBe(''); // hidden pack biography scrubbed in blind play
    expect(entitySnapshotAt(runtimeInput, 'gate_hidden_person', { tick: tick(2, 10) }, { mode: 'current', spoilers: false })).toBeNull();

    // Iron Gate #3: M15 unrevealed same_body (mira <-> mask_a)
    // - Blind play: identityLinks empty, council activeMemberCount = 2 (does NOT leak same body!)
    // - Spoilers=true: identityLinks shows mask_a, council activeMemberCount = 1 (deduplicated physical body!)
    expect(clamped!.identityLinks).toHaveLength(0);
    const councilBlind = entitySnapshotAt(runtimeInput, 'council', { tick: tick(2, 10) }, { mode: 'current', spoilers: false });
    const councilSpoil = entitySnapshotAt(runtimeInput, 'council', { tick: tick(2, 10) }, { mode: 'current', spoilers: true });
    expect(councilBlind!.organization!.activeMemberCount).toBe(2);
    expect(councilSpoil!.organization!.activeMemberCount).toBe(1);

    // Once link is revealed to player at current story clock -> blind play also deduplicates to 1!
    const revealRec: LedgerRecord = {
      recordId: 'r4',
      commitId: 'c4',
      branchId: 'b1',
      sequence: 4,
      kind: 'identity_link',
      storyTime: { lo: tick(2, 10), hi: tick(2, 10), precision: 'minute' },
      sourceRefs: [],
      factsSetOrUnset: [],
      eventOccurrenceIds: [],
      visibility: { mode: 'public', knower_ids: [] },
      summary: 'Player uncovered Mira = Night Crow',
      evidenceKind: 'direct',
      identityLinks: [{ a: 'mira', b: 'mask_a', addKnowers: [playerId], quote: 'Unmasked!', source: 'play' }],
    };
    const stateRevealed = reduce(pack, [...records, revealRec]);
    const idxRevealed = new WorldIndex(pack, stateRevealed);
    const councilBlindAfterReveal = entitySnapshotAt(
      { pack, state: stateRevealed, idx: idxRevealed, playerId },
      'council',
      { tick: tick(2, 10) },
      { mode: 'current', spoilers: false },
    );
    expect(councilBlindAfterReveal!.organization!.activeMemberCount).toBe(1);

    // Iron Gate #4: Anonymous event NEVER appears in actor Mira's occurrences or milestones, but DOES appear for affected Dorian
    expect(clamped!.occurrences.some((o) => o.occurrenceId === 'occ-anon-1')).toBe(false);
    expect(blindMs.some((m) => m.label.includes('Anonymous Tip-Off'))).toBe(false);
    const victimSnap = entitySnapshotAt(runtimeInput, 'victim', { tick: tick(2, 10) }, { mode: 'current', spoilers: false });
    expect(victimSnap!.occurrences.some((o) => o.occurrenceId === 'occ-anon-1')).toBe(true);
    expect(victimSnap!.occurrences.find((o) => o.occurrenceId === 'occ-anon-1')!.actors).toEqual([]);
  });
});

// -------------------------------------------------------------------------------------------------
// 3. CanonEngine integration: entityTimeline, recordOrgGrowth, revertOrgGrowth, territoryIds,
//    sampleEntityTrack, historical peak, 0 stateHash drift, and delete/swipe/edit/branch rollback

describe('M24 CanonEngine integration, territoryIds, sampleEntityTrack & deterministic rollback', () => {
  async function bindAndAdvance() {
    const rawPack = makeM24Pack();
    const { model, host, engine } = makeEngine();
    await engine.bind(JSON.stringify(rawPack), { startTick: tick(0, 8), mode: 'new' });
    await engine.reconcile('init', { allowModel: true });
    // Advance one turn so we have a committed GM reply floor to anchor against
    model.draft('The council meets at the harbor.');
    model.on('evaluate', null, {
      scene_end: { lo: { day: 1, minute: 600 }, hi: { day: 1, minute: 600 }, precision: 'minute' },
      occurrences: [
        {
          ref: 'o1',
          title: 'Council Harbor Assembly',
          account: 'The council convened at the harbor.',
          actors: ['mira', 'council'],
          affected: [],
          locations: ['harbor'],
          time: null,
          causes: [],
          quote: 'The council meets',
          pack_event_id: null,
          disposition: null,
          ref_phrases: [],
          visibility: 'public',
          knowers: [],
          origin: 'gm',
        },
      ],
    });
    host.addUser('I observe the harbor.');
    const ok = await engine.runOperation('normal');
    expect(ok).toBe(true);
    return { model, host, engine };
  }

  it('merges territoryIds into snapshot & sampleEntityTrack, computes peakTier on dissolution, and reverts with 0 stateHash drift', async () => {
    const { model, host, engine } = await bindAndAdvance();

    // Attach an asset property owned by council at warehouse_west on the latest floor
    const c = engine.campaign()!;
    const lastManifest = c.manifest[c.manifest.length - 1];
    c.assetJournal = [
      {
        id: 'b-org-prop',
        at: 100,
        anchor: { ...lastManifest },
        ops: [
          {
            op: 'register',
            owner: 'council',
            name: 'Council Depot',
            kind: 'property',
            location: 'warehouse_west',
            known: [engine.playerProfile()?.profile.playerId || 'mira'],
          },
        ],
      },
    ];

    const hashBefore = stateHash(engine.current!.replay.state);
    const modelCallsBefore = model.calls.length;
    const noticesBefore = engine.notices.length;

    // 1. Record org growth with tier='continental' and manual territoryIds (0 LLM calls, 0 notices)
    const recorded = await engine.recordOrgGrowth('council', {
      atTick: tick(1, 10),
      tier: 'continental',
      territoryIds: ['fort_north', 'port_east'],
      note: 'Expanded across the northern watchtower and eastern quay',
    });
    expect(recorded).toBe(true);
    expect(model.calls.length).toBe(modelCallsBefore);
    expect(engine.notices.length).toBe(noticesBefore);

    // Verify manual record carries full (messageId, variantId, contentHash) anchor
    const manualRec = engine.campaign()!.manualRecords!.find((m) => m.record.kind === 'org_growth')!;
    expect(manualRec.afterMessageId).toBe(lastManifest.messageId);
    expect(manualRec.afterVariantId).toBe(lastManifest.variantId);
    expect(manualRec.afterContentHash).toBe(lastManifest.contentHash);

    // Snapshot reflects continental tier + merged territories (harbor + fort_north + port_east)
    const snapExpanded = engine.entitySnapshotAt('council', { tick: tick(1, 10) }, { mode: 'current', spoilers: true });
    expect(snapExpanded).not.toBeNull();
    expect(snapExpanded!.organization!.scale.tier).toBe('continental');
    expect(snapExpanded!.organization!.scale.source).toBe('ui');
    expect(snapExpanded!.organization!.territories.map((t) => t.targetId)).toEqual(
      expect.arrayContaining(['harbor', 'fort_north', 'port_east']),
    );
    expect(snapExpanded!.organization!.territories.find((t) => t.targetId === 'fort_north')?.targetName).toBe('North Watchtower');

    // membershipView automatically carries 0-cost scale snapshot on active orgs
    const mv = engine.membershipView(true)!;
    const councilRow = mv.now.find((o) => o.id === 'council')!;
    expect(councilRow.scale?.tier).toBe('continental');

    // sampleEntityTrack merges fact territory (harbor) + asset property location (warehouse_west) + Track 2 territoryIds (fort_north, port_east)
    // and omits territoryIds for orgs with no territories (shadow_guild)
    const tracks = engine.sampleEntityTrack(
      ['council', 'shadow_guild', 'mira'],
      [tick(0, 8), tick(1, 10)],
      { mode: 'current', spoilers: true },
    );
    const councilTrack = tracks.find((t) => t.entityId === 'council')!;
    expect(councilTrack.points).toHaveLength(2);
    expect(councilTrack.points[1].tier).toBe('continental');
    expect(councilTrack.points[1].territoryIds).toEqual(
      expect.arrayContaining(['harbor', 'fort_north', 'port_east', 'warehouse_west']),
    );
    const shadowTrack = tracks.find((t) => t.entityId === 'shadow_guild')!;
    expect(shadowTrack.points[1].territoryIds).toBeUndefined();

    // 2. Dissolve council later (at tick(1, 11)) -> scaleWeight drops to 0, but peakTier/peakWeight remembers continental!
    const dissolvedOk = await engine.recordOrgGrowth('council', {
      atTick: tick(1, 11),
      tier: 'nascent',
      dissolved: true,
      note: 'Council disbanded after coup',
    });
    expect(dissolvedOk).toBe(true);
    const snapDissolved = engine.entitySnapshotAt('council', { tick: tick(1, 11) }, { mode: 'current', spoilers: true });
    expect(snapDissolved!.organization!.scale.dissolved).toBe(true);
    expect(snapDissolved!.organization!.scale.scaleWeight).toBe(0);
    expect(snapDissolved!.organization!.scale.peakTier).toBe('continental');
    expect(snapDissolved!.organization!.scale.peakWeight).toBeGreaterThanOrEqual(65);

    // diffEntitySnapshots detects scale dissolution change cleanly
    const diff = diffEntitySnapshots(snapExpanded, snapDissolved);
    expect(diff.hasChanges).toBe(true);
    expect(diff.scaleChanged?.afterDissolved).toBe(true);

    // entityTimeline builds UI-ready EntityTimelineData with getSnapshot(tick, milestoneId)
    const tl = engine.entityTimeline({ entityId: 'council', entityKind: 'organization', mode: 'current', spoilers: true });
    expect(tl).not.toBeNull();
    expect(tl!.entityId).toBe('council');
    expect(tl!.milestones.some((m) => m.manual === true)).toBe(true);
    const manualMs = tl!.milestones.find((m) => m.manual === true)!;
    const tlSnap = tl!.getSnapshot(manualMs.tick, manualMs.id);
    expect(tlSnap).not.toBeNull();
    expect(tlSnap!.entityKind).toBe('organization');

    // 3. Revert both manual records -> state.orgGrowth.size === 0 AND stateHash returns to EXACT pre-mutation hash (0 drift!)
    expect(await engine.revertOrgGrowth('council')).toBe(true); // reverts latest (dissolve)
    expect(await engine.revertOrgGrowth('council')).toBe(true); // reverts continental override
    expect(engine.current!.replay.state.orgGrowth.size).toBe(0);
    expect(stateHash(engine.current!.replay.state)).toBe(hashBefore);
    expect(model.calls.length).toBe(modelCallsBefore);
    expect(engine.notices.length).toBe(noticesBefore);
    // Reverting again when nothing exists returns false
    expect(await engine.revertOrgGrowth('council')).toBe(false);

    // 4. Pack mode timeline works independently without play mutations
    const packTl = buildEntityTimelineData({
      pack: engine.current!.index.pack,
      state: engine.current!.index.state,
      idx: engine.current!.index,
      entityId: 'mira',
      mode: 'pack',
      spoilers: true,
    });
    expect(packTl).not.toBeNull();
    expect(packTl!.nowTick).toBeNull();
    expect(packTl!.milestones.some((m) => m.eventId === 'ev_awaken')).toBe(true);
    const afterAwaken = packTl!.getSnapshot(tick(8, 12));
    expect(afterAwaken!.abilities).toContain('Storm Arc');

    // Ensure host reference stays used cleanly
    expect(host.saves).toBeGreaterThan(0);
  });

  it('deterministically rolls back floor-anchored org_growth on delete floor, swipe, edit, and branch switch', async () => {
    const { host, engine } = await bindAndAdvance();
    const hashBeforeGrowth = stateHash(engine.current!.replay.state);

    expect(
      await engine.recordOrgGrowth('council', {
        tier: 'transcendent',
        note: 'Anchored to latest GM reply',
      }),
    ).toBe(true);
    expect(engine.current!.replay.state.orgGrowth.get('council')?.[0]?.tier).toBe('transcendent');

    // Save snapshot of chat + campaign to test each rollback mutation independently
    const savedChat = structuredClone(host.chat);
    const savedCampaign = structuredClone(host.campaignData!);

    // A) Edit anchored floor (contentHash changes) -> org_growth rolls back 100%
    host.chat[host.chat.length - 1].text = 'Edited GM reply text with different hash.';
    await engine.reconcile('test_edit', { allowModel: false });
    expect(engine.current!.replay.state.orgGrowth.size).toBe(0);

    // B) Swipe anchored floor (variantId changes) -> org_growth rolls back 100%
    host.chat = structuredClone(savedChat);
    host.campaignData = structuredClone(savedCampaign);
    host.chat[host.chat.length - 1].vid = 'var-alt-swipe';
    await engine.reconcile('test_swipe', { allowModel: false });
    expect(engine.current!.replay.state.orgGrowth.size).toBe(0);

    // C) Delete anchored floor -> org_growth rolls back 100%
    host.chat = structuredClone(savedChat);
    host.campaignData = structuredClone(savedCampaign);
    host.remove(host.chat.length - 1);
    await engine.reconcile('test_delete', { allowModel: false });
    expect(engine.current!.replay.state.orgGrowth.size).toBe(0);

    // D) Switch back to original branch -> org_growth deterministically replays back to transcendent!
    host.chat = structuredClone(savedChat);
    host.campaignData = structuredClone(savedCampaign);
    await engine.reconcile('test_branch_restore', { allowModel: false });
    expect(engine.current!.replay.state.orgGrowth.get('council')?.[0]?.tier).toBe('transcendent');

    // Revert restores exact pre-growth hash
    expect(await engine.revertOrgGrowth('council')).toBe(true);
    expect(stateHash(engine.current!.replay.state)).toBe(hashBeforeGrowth);
  });

  it('reverts a non-manual org_growth record by appending an anchored auto ManualRecord', async () => {
    const { engine } = await bindAndAdvance();
    const c = engine.campaign()!;
    const lastApplied = engine.current!.replay.applied[engine.current!.replay.applied.length - 1];
    // Inject a non-manual org_growth record inside the latest interpretation
    lastApplied.interp.records.push({
      recordId: 'rec-lw-org',
      kind: 'org_growth',
      storyTime: { lo: tick(1, 10), hi: tick(1, 10), precision: 'minute' },
      sourceRefs: [],
      factsSetOrUnset: [],
      eventOccurrenceIds: [],
      visibility: { mode: 'public', knower_ids: [] },
      summary: 'Living world boosted council',
      evidenceKind: 'direct',
      orgGrowth: [{ orgId: 'council', mode: 'set', tier: 'continental', atTick: tick(1, 10), source: 'living_world' }],
    });
    await engine.reconcile('inject_lw', { allowModel: false });
    expect(engine.entitySnapshotAt('council', { tick: tick(1, 10) }, { mode: 'current', spoilers: true })!.organization!.scale.tier).toBe('continental');

    // Calling revertOrgGrowth on non-manual record writes an anchored mode:'auto' manual record
    expect(await engine.revertOrgGrowth('council', 'rec-lw-org')).toBe(true);
    const autoManual = c.manualRecords!.find((m) => m.record.kind === 'org_growth' && m.record.orgGrowth?.[0]?.mode === 'auto');
    expect(autoManual).toBeDefined();
    expect(autoManual!.afterMessageId).toBe(lastApplied.interp.messageId);
    expect(autoManual!.afterVariantId).toBe(lastApplied.interp.variantId);
    expect(autoManual!.afterContentHash).toBe(lastApplied.interp.contentHash);

    const afterRevert = engine.entitySnapshotAt('council', { tick: tick(1, 10) }, { mode: 'current', spoilers: true })!;
    expect(afterRevert.organization!.scale.source).toBe('auto');
  });
});
