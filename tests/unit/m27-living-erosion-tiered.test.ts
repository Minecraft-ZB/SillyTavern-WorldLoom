import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_WORLD_COLORS,
  MACRO_FACTION_BRIEF_MAX,
  MACRO_FACTION_BRIEF_MULTIWORLD_MAX,
  WorldIndex,
  allocateLivingWorldRegistryIds,
  buildBootstrap,
  buildColdWorldsMacroLine,
  collectVectorEligibleItems,
  isEntityAllowedAtTick,
  isEventAllowedAtTick,
  prioritizeMultiWorldItems,
  propagateCrossWorldRipples,
  reduce,
  scheduleWorldTiers,
  shouldTriggerLivingWorldTick,
  validatePackText,
  weaveWorldPacks,
  worldKeyOfId,
  type CampaignData,
  type CanonPack,
  type CommunityBrief,
  type ConvergenceConfig,
  type ConvergenceLink,
  type CrossWorldRipple,
  type FactionOverview,
  type LedgerRecord,
  type LoadedPack,
  type PackEntity,
  type PackEvent,
  type PackIdentityLink,
  type WeaveWorldInput,
  type WorldPulse,
} from '../../src/core';
import { applyRecord, emptyState } from '../../src/core/domain/reducer';
import { buildPacket, retrieve } from '../../src/core/runtime/context';
import {
  CROSS_RELATION_MAX,
  filterLivingWorldOutput,
  type RawLivingWorldOutput,
  type ReducedLivingWorld,
} from '../../src/core/runtime/living-world';
import { stateHash } from '../../src/core/runtime/replay';
import { DEFAULT_VECTOR_RECALL_SETTINGS, endpointKeyOf, type VectorRecallSettings } from '../../src/hosts/sillytavern/vector-config';
import {
  buildVectorWhitelistInput,
  cancelVectorRecallActivity,
  querySemanticCandidates,
  runStandaloneSemanticRecall,
  type VectorEngineLike,
} from '../../src/hosts/sillytavern/vector-recall';
import { VectorStore } from '../../src/hosts/sillytavern/vector-store';
import { D, at, deferred, makeEngine, occ, tick } from './fake';

// -------------------------------------------------------------------------------------------------
// Original Fictional World Pack Factories (100% schema-valid, zero copyrighted names)

function makeRealmPack(opts: {
  packId: string;
  title: string;
  startDay?: number;
  endDay?: number;
  extraPeopleCount?: number;
  withPerceiver?: boolean;
  withHighOrderOrg?: boolean;
  withSlotEvents?: {
    baseDay: number;
    hardDueCount?: number;
    hardLaterCount?: number;
  };
  identityLinks?: PackIdentityLink[];
  extraEntities?: PackEntity[];
  extraFacts?: CanonPack['initial_state']['facts'];
}): CanonPack {
  const startDay = opts.startDay ?? 0;
  const endDay = opts.endDay ?? 14;
  const srcId = 'src_main';

  const entities: PackEntity[] = [
    { id: 'realm', name: `${opts.title} 界域`, aliases: [], kind: 'world', static_description: `World of ${opts.title}.`, source_refs: [srcId] },
    { id: 'harbor', name: `${opts.title} 主港`, aliases: [], kind: 'place', static_description: `Main port of ${opts.title}.`, source_refs: [srcId] },
    { id: 'square', name: `${opts.title} 集市`, aliases: [], kind: 'place', static_description: `Market square of ${opts.title}.`, source_refs: [srcId] },
    { id: 'envoy', name: `${opts.title} 特使`, aliases: [], kind: 'person', static_description: `Diplomatic envoy of ${opts.title}.`, source_refs: [srcId] },
    { id: 'warden', name: `${opts.title} 执政官`, aliases: [], kind: 'person', static_description: `Civic warden of ${opts.title}.`, source_refs: [srcId] },
    { id: 'scout', name: `${opts.title} 哨兵`, aliases: [], kind: 'person', static_description: `Harbor scout of ${opts.title}.`, source_refs: [srcId] },
    { id: 'guild', name: `${opts.title} 商盟`, aliases: [], kind: 'organization', static_description: `Trade alliance of ${opts.title}.`, source_refs: [srcId] },
  ];

  const extraPeople = opts.extraPeopleCount ?? 0;
  for (let i = 1; i <= extraPeople; i++) {
    entities.push({
      id: `citizen_${i}`,
      name: `${opts.title} 市民_${i}`,
      aliases: [],
      kind: 'person',
      static_description: `Resident ${i} of ${opts.title}.`,
      source_refs: [srcId],
    });
  }

  if (opts.withPerceiver) {
    entities.push({
      id: 'seer',
      name: `${opts.title} 观星师`,
      aliases: [],
      kind: 'person',
      static_description: `Seer observing distant currents in ${opts.title}.`,
      source_refs: [srcId],
      aspects: {
        nature: [
          {
            from_event: null,
            habits: 'Tracks brass compass needles each hour.',
            uses: 'Senses distant realm tremors.',
            others: 'Quietly notes anomalies in a ledger.',
            limits: 'Only senses faint currents.',
            perceives: { kinds: ['hidden', 'whereabouts'], how: 'Through celestial instruments.' },
          },
        ],
      },
    });
  }

  if (opts.withHighOrderOrg) {
    entities.push({
      id: 'observatory',
      name: `${opts.title} 观测议会`,
      aliases: [],
      kind: 'organization',
      static_description: `High observatory council of ${opts.title}.`,
      source_refs: [srcId],
    });
  }

  if (opts.extraEntities?.length) entities.push(...opts.extraEntities);

  const facts: CanonPack['initial_state']['facts'] = [
    { fact: { entity_id: 'realm', predicate: 'exists', value: true }, source_refs: [srcId], note: '' },
    { fact: { entity_id: 'harbor', predicate: 'exists', value: true }, source_refs: [srcId], note: '' },
    { fact: { entity_id: 'square', predicate: 'exists', value: true }, source_refs: [srcId], note: '' },
    { fact: { entity_id: 'envoy', predicate: 'alive', value: true }, source_refs: [srcId], note: '' },
    { fact: { entity_id: 'warden', predicate: 'alive', value: true }, source_refs: [srcId], note: '' },
    { fact: { entity_id: 'scout', predicate: 'alive', value: true }, source_refs: [srcId], note: '' },
    { fact: { entity_id: 'guild', predicate: 'exists', value: true }, source_refs: [srcId], note: '' },
    { fact: { entity_id: 'guild', predicate: 'leader', value: 'warden' }, source_refs: [srcId], note: '' },
    { fact: { entity_id: 'guild', predicate: 'members', value: ['warden', 'envoy', 'scout'] }, source_refs: [srcId], note: '' },
    ...(opts.withPerceiver
      ? [{ fact: { entity_id: 'seer', predicate: 'alive', value: true }, source_refs: [srcId], note: '' }]
      : []),
    ...(opts.withHighOrderOrg
      ? [
          { fact: { entity_id: 'observatory', predicate: 'exists', value: true }, source_refs: [srcId], note: '' },
          { fact: { entity_id: 'observatory', predicate: 'leader', value: 'warden' }, source_refs: [srcId], note: '' },
          { fact: { entity_id: 'observatory', predicate: 'members', value: opts.withPerceiver ? ['warden', 'seer', 'envoy'] : ['warden', 'envoy'] }, source_refs: [srcId], note: '' },
        ]
      : []),
    ...(opts.extraFacts || []),
  ];

  const events: PackEvent[] = [
    {
      id: 'ev_dawn',
      title: `${opts.title} 晨鸣`,
      summary: `${opts.title} 清晨钟声响起。`,
      classification: 'FREE',
      required_description: null,
      when: { earliest: D(startDay, 6, 0), latest: D(startDay, 6, 0), precision: 'minute', label: 'Dawn', basis: 'editorial', notes: '' },
      entity_ids: ['warden', 'envoy'],
      location_ids: ['harbor'],
      arc_id: 'arc_main',
      canonical_preconditions: { all: [{ fact: { entity_id: 'realm', predicate: 'exists', value: true } }] },
      outcomes: [],
      canonical_effects: [],
      visibility: { mode: 'public', knower_ids: [] },
      participation: { offer: 'when_relevant', hook: 'Hear the bell.' },
      source_refs: [srcId],
      author_note: '',
    },
  ];

  if (opts.withSlotEvents) {
    const bd = opts.withSlotEvents.baseDay;
    // Slot 1: starting (within 120min after Day bd 10:00 -> Day bd 11:00)
    events.push({
      id: 'ev_slot_starting',
      title: `SLOT_START_${opts.packId}`,
      summary: `${opts.title} 即将启幕的航务集会。`,
      classification: 'SOFT',
      required_description: null,
      when: { earliest: D(bd, 11, 0), latest: D(bd, 11, 30), precision: 'range', label: 'Starting soon', basis: 'editorial', notes: '' },
      entity_ids: ['warden', 'envoy'],
      location_ids: ['harbor'],
      arc_id: 'arc_main',
      canonical_preconditions: { all: [{ fact: { entity_id: 'realm', predicate: 'exists', value: true } }] },
      outcomes: [],
      canonical_effects: [],
      visibility: { mode: 'public', knower_ids: [] },
      participation: { offer: 'when_relevant', hook: 'Attend assembly.' },
      source_refs: [srcId],
      author_note: '',
    });

    // Slot 2: openEvents (lo <= Day bd 10:00 < hi -> Day bd 08:00 - 14:00)
    events.push({
      id: 'ev_slot_open',
      title: `SLOT_OPEN_${opts.packId}`,
      summary: `${opts.title} 正在窗口内的集市盘点。`,
      classification: 'SOFT',
      required_description: null,
      when: { earliest: D(bd, 8, 0), latest: D(bd, 14, 0), precision: 'range', label: 'Open window', basis: 'editorial', notes: '' },
      entity_ids: ['envoy', 'scout'],
      location_ids: ['square'],
      arc_id: 'arc_main',
      canonical_preconditions: { all: [{ fact: { entity_id: 'realm', predicate: 'exists', value: true } }] },
      outcomes: [],
      canonical_effects: [],
      visibility: { mode: 'public', knower_ids: [] },
      participation: { offer: 'when_relevant', hook: 'Visit open market.' },
      source_refs: [srcId],
      author_note: '',
    });

    // Slot 3: soon (next 24h after starting -> Day bd 16:00)
    events.push({
      id: 'ev_slot_soon',
      title: `SLOT_SOON_${opts.packId}`,
      summary: `${opts.title} 今晚将举行的商盟晚宴。`,
      classification: 'SOFT',
      required_description: null,
      when: { earliest: D(bd, 16, 0), latest: D(bd, 17, 0), precision: 'range', label: 'Later today', basis: 'editorial', notes: '' },
      entity_ids: ['warden', 'guild'],
      location_ids: ['harbor'],
      arc_id: 'arc_main',
      canonical_preconditions: { all: [{ fact: { entity_id: 'realm', predicate: 'exists', value: true } }] },
      outcomes: [],
      canonical_effects: [],
      visibility: { mode: 'public', knower_ids: [] },
      participation: { offer: 'when_relevant', hook: 'Attend banquet.' },
      source_refs: [srcId],
      author_note: '',
    });

    // Slot 4A: FUTURE OBLIGATIONS dueSoon (within horizon -> Day bd+1)
    const dueCount = opts.withSlotEvents.hardDueCount ?? 2;
    for (let i = 1; i <= dueCount; i++) {
      events.push({
        id: `ev_hard_due_${i}`,
        title: `SLOT_HARD_DUE_${opts.packId}_${i}`,
        summary: `${opts.title} 必达盟约 #${i}。`,
        classification: 'HARD',
        required_description: `SLOT_HARD_REQ_${opts.packId}_${i}: 签署第 ${i} 号盟约。`,
        when: { earliest: D(bd + 1, 9 + i, 0), latest: D(bd + 1, 10 + i, 0), precision: 'range', label: 'Due soon', basis: 'editorial', notes: '' },
        entity_ids: ['warden', 'envoy', 'guild'],
        location_ids: ['harbor'],
        arc_id: 'arc_main',
        canonical_preconditions: { all: [{ fact: { entity_id: 'realm', predicate: 'exists', value: true } }] },
        outcomes: [{ entity_id: 'guild', predicate: 'active', value: true }],
        canonical_effects: [{ op: 'set', fact: { entity_id: 'guild', predicate: 'active', value: true }, until: 'lasting' }],
        visibility: { mode: 'public', knower_ids: [] },
        participation: { offer: 'when_relevant', hook: 'Witness treaty.' },
        source_refs: [srcId],
        author_note: '',
      });
    }

    // Slot 4B: FUTURE OBLIGATIONS later (beyond 48h horizon -> Day bd+6)
    const laterCount = opts.withSlotEvents.hardLaterCount ?? 1;
    for (let i = 1; i <= laterCount; i++) {
      events.push({
        id: `ev_hard_later_${i}`,
        title: `SLOT_HARD_LATER_${opts.packId}_${i}`,
        summary: `${opts.title} 远期必达仪式 #${i}。`,
        classification: 'HARD',
        required_description: `SLOT_HARD_LATER_REQ_${opts.packId}_${i}: 远期庆典。`,
        when: { earliest: D(bd + 6, 10 + i, 0), latest: D(bd + 6, 11 + i, 0), precision: 'range', label: 'Later', basis: 'editorial', notes: '' },
        entity_ids: ['warden', 'guild'],
        location_ids: ['harbor'],
        arc_id: 'arc_main',
        canonical_preconditions: { all: [{ fact: { entity_id: 'realm', predicate: 'exists', value: true } }] },
        outcomes: [{ entity_id: 'guild', predicate: 'active', value: true }],
        canonical_effects: [{ op: 'set', fact: { entity_id: 'guild', predicate: 'active', value: true }, until: 'lasting' }],
        visibility: { mode: 'public', knower_ids: [] },
        participation: { offer: 'when_relevant', hook: 'Witness ceremony.' },
        source_refs: [srcId],
        author_note: '',
      });
    }
  }

  const pack: CanonPack = {
    schema_version: '2.0.0',
    pack_id: opts.packId,
    pack_version: '1.0.0',
    title: opts.title,
    language: 'zh-CN',
    description: `Synthetic test realm ${opts.title}.`,
    calendar: { system: 'relative_day', origin_label: '2026-05-01', day_length_minutes: 1440, time_zone_label: `${opts.title} 时区`, notes: '' },
    coverage: { start: D(startDay, 5, 0), end: D(endDay, 22, 0), notes: '' },
    sources: [{ id: srcId, title: `${opts.title} 纪年`, locator: `synthetic/${opts.packId}`, kind: 'example', notes: '' }],
    predicates: [
      { id: 'exists', description: 'Entity exists.', value_type: 'boolean' },
      { id: 'alive', description: 'Person alive.', value_type: 'boolean' },
      { id: 'active', description: 'Active flag.', value_type: 'boolean' },
      { id: 'status', description: 'Status string.', value_type: 'string' },
      { id: 'leader', description: 'Org leader.', value_type: 'entity_ref' },
      { id: 'members', description: 'Org members.', value_type: 'entity_set' },
      { id: 'location', description: 'Current place.', value_type: 'entity_ref' },
    ],
    entities,
    initial_state: { at: D(startDay, 5, 0), facts },
    arcs: [{ id: 'arc_main', title: `${opts.title} 主线`, summary: 'Main arc.', event_ids: events.map((e) => e.id) }],
    events,
    edges: [],
    ...(opts.identityLinks?.length ? { identity_links: opts.identityLinks } : {}),
    combat: { none: 'No combat needed for tiered scheduling & living world tests.' },
  };

  const v = validatePackText(JSON.stringify(pack));
  if (!v.ok) throw new Error(`Invalid fixture ${opts.packId}: ${JSON.stringify(v.errors)}`);
  return pack;
}

function build8WorldWovenFixture(opts?: { withSlotsAtDay?: number; primaryExtraPeople?: number }) {
  const splitTick = tick(2, 6, 0);
  const preMergeAt = tick(5, 12, 0);
  const specs = [
    { key: 'main', title: '青穹港', isPrimary: true, extraPeople: opts?.primaryExtraPeople ?? 0 },
    { key: 'w1', title: '赤砂盟', isPrimary: false },
    { key: 'w2', title: '潮汐谷', isPrimary: false },
    { key: 'w3', title: '铁塔城', isPrimary: false },
    { key: 'w4', title: '提灯谷', isPrimary: false },
    { key: 'w5', title: '琥珀台', isPrimary: false },
    { key: 'w6', title: '寒雾屿', isPrimary: false, splitAtTick: splitTick },
    { key: 'w7', title: '霜原未至', isPrimary: false },
  ];

  const inputs: WeaveWorldInput[] = specs.map((s) => ({
    worldKey: s.key,
    isPrimary: s.isPrimary,
    label: s.title,
    ...(s.splitAtTick ? { splitAtTick: s.splitAtTick } : {}),
    pack: makeRealmPack({
      packId: `p_${s.key}`,
      title: s.title,
      extraPeopleCount: s.extraPeople,
      withHighOrderOrg: true,
      ...(opts?.withSlotsAtDay !== undefined
        ? {
            withSlotEvents: {
              baseDay: opts.withSlotsAtDay,
              hardDueCount: 2,
              // Give pre_merge w7 5 later HARD events so excluding it from `later` count is unmistakable
              hardLaterCount: s.key === 'w7' ? 5 : 1,
            },
          }
        : {}),
    }),
  }));

  const links: ConvergenceLink[] = [
    { id: 'l_w1', kind: 'full_merge', fromWorldKey: 'main', toWorldKey: 'w1', timing: 'present', atTick: tick(1, 8, 0) },
    { id: 'l_w2', kind: 'high_tier_leak', fromWorldKey: 'main', toWorldKey: 'w2', timing: 'present', atTick: tick(1, 8, 0) },
    { id: 'l_w3', kind: 'high_tier_leak', fromWorldKey: 'main', toWorldKey: 'w3', timing: 'present', atTick: tick(1, 8, 0) },
    { id: 'l_w4', kind: 'bridge_portal', fromWorldKey: 'main', toWorldKey: 'w4', timing: 'present', atTick: tick(1, 8, 0) },
    { id: 'l_w5', kind: 'high_tier_leak', fromWorldKey: 'main', toWorldKey: 'w5', timing: 'present', atTick: tick(1, 8, 0) },
    { id: 'l_w6', kind: 'full_merge', fromWorldKey: 'main', toWorldKey: 'w6', timing: 'present', atTick: tick(1, 8, 0) },
    { id: 'l_w7', kind: 'full_merge', fromWorldKey: 'main', toWorldKey: 'w7', timing: 'future', atTick: preMergeAt, omenSpanMinutes: 360 },
  ];

  const woven = weaveWorldPacks(inputs, links);
  if (!woven.ok || !woven.loaded || !woven.config) {
    throw new Error(`8-world weave failed: ${JSON.stringify(woven.errors)}`);
  }
  return { loaded: woven.loaded, conv: woven.config, packText: woven.packText! };
}

function makeFakeRipple(overrides: Partial<CrossWorldRipple> & Pick<CrossWorldRipple, 'id' | 'sourceWorldKey' | 'targetWorldKey'>): CrossWorldRipple {
  return {
    sourceKind: 'occurrence',
    sourceId: 'occ_src',
    sourceTitle: '大灾变',
    sourceSummary: '全境震荡',
    linkId: 'l_test',
    linkKind: 'full_merge',
    radius: 'global',
    radiusBasis: 'test',
    sourceTick: tick(2, 8, 0),
    delayMinutes: 30,
    arrivalTick: tick(2, 8, 30),
    arrived: true,
    maxVisibility: 'public',
    sensors: [],
    exposedHardEventIds: [],
    bridgeAnchorIds: [],
    ...overrides,
  };
}

function bootstrapState(pack: LoadedPack, startTick: number) {
  const boot = buildBootstrap(pack, startTick);
  const recs: LedgerRecord[] = boot.records.map((r, i) => ({
    ...r,
    sequence: i + 1,
    branchId: 'branch-1',
    commitId: `boot_${i + 1}`,
  }));
  return reduce(pack, recs);
}

// -------------------------------------------------------------------------------------------------
// 1. world-scheduler.ts (8-World Tiers, Fair Registry, Prioritizer, Cold Worlds Macro Line)

describe('M27 world-scheduler 8-world tiered scheduling & macro brief', () => {
  it('scheduleWorldTiers partitions 8 worlds into hot / warm / cold / pre_merge simultaneously and enforces admission guards', () => {
    const { conv } = build8WorldWovenFixture();
    const nowTick = tick(2, 10, 0);

    const plan = scheduleWorldTiers({
      convergence: conv,
      nowTick,
      presentIds: ['warden', 'w_w1__envoy'], // hot: main + w1 (capped at 2)
      sceneEntityIds: ['harbor', 'w_w1__harbor', 'w_w7__warden'], // pre_merge w7 ignored even if passed
      activeRipples: [
        makeFakeRipple({ id: 'rip_w2', sourceWorldKey: 'main', targetWorldKey: 'w2', linkKind: 'high_tier_leak', arrivalTick: tick(2, 9, 0) }),
      ], // warm #1: w2 (recent ripple)
      userMentionedEntityIds: ['w_w3__envoy', 'w_w7__envoy'], // warm #2: w3 (user mention); w7 ignored!
      // warm #3: w4 (active unsplit bridge_portal direct link to hot 'main')
      // cold: w5 (connected high_tier_leak distant), w6 (split distant)
      // pre_merge: w7 (merges Day 5 12:00)
    });

    expect(plan.isMultiWorld).toBe(true);
    expect(plan.hotWorlds).toEqual(['main', 'w1']);
    expect(plan.warmWorlds).toEqual(['w2', 'w3', 'w4']);
    expect(plan.coldWorlds).toEqual(['w5', 'w6']);
    expect(plan.preMergeWorlds).toEqual(['w7']);

    expect(plan.tiersByWorld.get('main')?.tier).toBe('hot');
    expect(plan.tiersByWorld.get('w1')?.tier).toBe('hot');
    expect(plan.tiersByWorld.get('w2')?.tier).toBe('warm');
    expect(plan.tiersByWorld.get('w5')?.tier).toBe('cold');
    expect(plan.tiersByWorld.get('w6')).toMatchObject({ tier: 'cold', isSplit: true });
    expect(plan.tiersByWorld.get('w7')?.tier).toBe('pre_merge');

    expect(plan.allowedWorlds.has('w7')).toBe(false);
    for (const wk of ['main', 'w1', 'w2', 'w3', 'w4', 'w5', 'w6']) {
      expect(plan.allowedWorlds.has(wk)).toBe(true);
    }

    // Admission guards block pre_merge entities/events while permitting connected worlds & w_conv__*
    expect(isEntityAllowedAtTick('w_w7__warden', conv, nowTick)).toBe(false);
    expect(isEventAllowedAtTick('w_w7__ev_dawn', conv, nowTick)).toBe(false);
    expect(isEntityAllowedAtTick('w_w5__warden', conv, nowTick)).toBe(true);
    expect(isEventAllowedAtTick('w_conv__link_l_w1', conv, nowTick)).toBe(true);
  });

  it('allocateLivingWorldRegistryIds gives every connected world in an 8-world campaign fair quota and 0 to pre_merge', () => {
    // Primary world has 35 extra citizens so naive single-world slicing would starve secondary worlds
    const { loaded, conv } = build8WorldWovenFixture({ primaryExtraPeople: 35 });
    const state = emptyState(loaded);
    const nowTick = tick(2, 10, 0);

    const plan = scheduleWorldTiers({
      convergence: conv,
      nowTick,
      presentIds: ['warden', 'w_w1__envoy'],
      activeRipples: [
        makeFakeRipple({ id: 'rip_w2', sourceWorldKey: 'main', targetWorldKey: 'w2', linkKind: 'high_tier_leak', arrivalTick: tick(2, 9, 0) }),
      ],
      userMentionedEntityIds: ['w_w3__envoy'],
    });

    const allocated = allocateLivingWorldRegistryIds(
      loaded,
      state,
      plan,
      [],
      ['warden', 'w_w7__warden'], // pre_merge priorityId must be stripped!
      80,
    );

    expect(allocated.length).toBeGreaterThan(0);
    expect(allocated.length).toBeLessThanOrEqual(80);
    expect(new Set(allocated).size).toBe(allocated.length);

    const byWorld = new Map<string, string[]>();
    for (const id of allocated) {
      const wk = worldKeyOfId(id, conv);
      byWorld.set(wk, [...(byWorld.get(wk) || []), id]);
    }

    // All 7 connected worlds (main + w1..w6) receive >= 1 registry entry
    for (const wk of ['main', 'w1', 'w2', 'w3', 'w4', 'w5', 'w6']) {
      expect((byWorld.get(wk) || []).length).toBeGreaterThanOrEqual(1);
    }
    // Cold worlds only pull top org/place (never minor NPC flood)
    for (const coldWk of ['w5', 'w6']) {
      const coldIds = byWorld.get(coldWk) || [];
      expect(coldIds.length).toBeLessThanOrEqual(2);
      for (const id of coldIds) {
        expect(['organization', 'place']).toContain(loaded.entities.get(id)?.kind);
      }
    }
    // Strictly 0 entries from pre_merge world w7
    expect(byWorld.get('w7') || []).toEqual([]);
  });

  it('prioritizeMultiWorldItems strips pre_merge and stably sorts hot/cross -> warm -> cold', () => {
    const { conv } = build8WorldWovenFixture();
    const plan = scheduleWorldTiers({
      convergence: conv,
      nowTick: tick(2, 10, 0),
      presentIds: ['warden', 'w_w1__envoy'],
      userMentionedEntityIds: ['w_w3__envoy'],
    });

    const items = [
      { id: 'w_w5__ev_cold_1' },
      { id: 'w_w7__ev_pre_secret' },
      { id: 'w_w3__ev_warm_1' },
      { id: 'ev_main_hot_1' },
      { id: 'w_conv__nexus_1' },
      { id: 'w_w1__ev_hot_2' },
      { id: 'w_w4__ev_warm_2' },
    ];
    const ranked = prioritizeMultiWorldItems(items, (x) => x.id, plan, conv, 5);
    expect(ranked.map((x) => x.id)).toEqual([
      'ev_main_hot_1',
      'w_conv__nexus_1',
      'w_w1__ev_hot_2',
      'w_w3__ev_warm_1',
      'w_w4__ev_warm_2',
    ]);
    expect(ranked.some((x) => x.id.includes('w_w7__'))).toBe(false);

    // Single-world returns slice untouched with 0 reordering
    const singlePlan = scheduleWorldTiers({ convergence: null, nowTick: 0 });
    expect(prioritizeMultiWorldItems(items, (x) => x.id, singlePlan, null, 3).map((x) => x.id)).toEqual([
      'w_w5__ev_cold_1',
      'w_w7__ev_pre_secret',
      'w_w3__ev_warm_1',
    ]);
  });

  it('buildColdWorldsMacroLine is blind-safe, strips pre_merge worlds/bridges, and enforces character cap', () => {
    const { conv } = build8WorldWovenFixture();
    const plan = scheduleWorldTiers({
      convergence: conv,
      nowTick: tick(2, 10, 0),
      presentIds: ['warden', 'w_w1__envoy'],
      activeRipples: [makeFakeRipple({ id: 'r_w2', sourceWorldKey: 'main', targetWorldKey: 'w2', linkKind: 'high_tier_leak', arrivalTick: tick(2, 9, 0) })],
      userMentionedEntityIds: ['w_w3__envoy'],
    });

    const makeComm = (id: string, name: string, memberIds: string[], conflictCount = 0): CommunityBrief => ({
      id,
      name,
      namingBasis: 'org',
      namingSource: { labels: [name], orgIds: [] },
      colorIndex: 0,
      memberIds,
      memberCount: memberIds.length,
      hasPlayer: false,
      primaryOrgs: [],
      coreHubs: [],
      internalBondTendency: conflictCount > 0 ? 'mixed' : 'ally',
      internalEdgeCount: 2,
      internalConflictCount: conflictCount,
      cohesion: 0.7,
      bridges: [],
      totalBridgeCount: 0,
      recentAnchors: [],
    });

    const overview: FactionOverview = {
      scope: 'story',
      spoilers: false,
      includeCanonBase: true,
      revision: 'rev_test',
      communities: [
        makeComm('c_hot', '青穹商盟', ['warden', 'envoy']),
        makeComm('c_cold_w5', '琥珀高台工团', ['w_w5__warden', 'w_w5__envoy', 'w_w5__scout'], 1),
        makeComm('c_cold_w6', '寒雾残部', ['w_w6__warden', 'w_w6__envoy'], 0),
        makeComm('c_pre_w7', '霜原秘密议会', ['w_w7__warden', 'w_w7__envoy'], 2),
        makeComm('c_mixed_pre', '混入未汇流团', ['w_w5__warden', 'w_w7__scout'], 1),
      ],
      unclustered: { count: 0, preview: [] },
      bridges: [
        {
          id: 'b_pre',
          kind: 'conflict',
          personA: 'w_w6__warden',
          personB: 'w_w7__warden',
          personAName: '寒雾屿 执政官',
          personBName: '霜原未至 执政官',
          communityA: 'c_cold_w6',
          communityB: 'c_pre_w7',
          communityAName: '寒雾残部',
          communityBName: '霜原秘密议会',
          label: 'hostile',
          strength: 2,
          source: 'relation',
        },
      ],
      totalBridgeCount: 1,
      stats: {
        communityCount: 5,
        clusteredPeople: 12,
        unclusteredPeople: 0,
        allyBridges: 0,
        conflictBridges: 1,
      },
    };

    // Spoiler overview MUST return empty string (blind-play safe!)
    expect(buildColdWorldsMacroLine({ ...overview, spoilers: true }, plan, conv, 160, 'zh')).toBe('');

    const zhLine = buildColdWorldsMacroLine(overview, plan, conv, 160, 'zh');
    expect(zhLine).toContain('远界简报：');
    expect(zhLine).toContain('琥珀台');
    expect(zhLine).toContain('琥珀高台工团');
    expect(zhLine).toContain('存在对立');
    expect(zhLine).not.toContain('霜原');
    expect(zhLine).not.toContain('混入未汇流团');
    expect(zhLine.length).toBeLessThanOrEqual(160);

    // Tight cap check (<= 55 chars)
    const tightZh = buildColdWorldsMacroLine(overview, plan, conv, 55, 'zh');
    expect(tightZh.length).toBeLessThanOrEqual(55);
    expect(tightZh).not.toContain('霜原');

    // English format check
    const enLine = buildColdWorldsMacroLine(overview, plan, conv, 120, 'en');
    expect(enLine).toMatch(/^Distant worlds:/);
    expect(enLine.length).toBeLessThanOrEqual(120);
  });
});

// -------------------------------------------------------------------------------------------------
// 2. context.ts Safety Valves (320 vs 420 macro brief, 4 Dynamic Slots Zero-Leak & 8-World Budget)

describe('M27 context.ts macro brief limits and 4 dynamic slots pre_merge isolation', () => {
  it('keeps single-world buildPacket bit-identical with MACRO_FACTION_BRIEF_MAX=320 and supports 420 chars in multi-world GM + review', () => {
    expect(MACRO_FACTION_BRIEF_MAX).toBe(320);
    expect(MACRO_FACTION_BRIEF_MULTIWORLD_MAX).toBe(420);

    const singlePack = validatePackText(JSON.stringify(makeRealmPack({ packId: 'solo', title: '单界港' }))).loaded!;
    const singleState = emptyState(singlePack);
    singleState.clock = { lo: tick(1, 10, 0), hi: tick(1, 10, 0), precision: 'minute' };
    const singleIdx = new WorldIndex(singlePack, singleState);
    const singleRet = retrieve(singleIdx, {
      refs: [],
      claims: [],
      sceneEntityIds: ['harbor', 'warden'],
      causalSeedEntityIds: [],
      freeText: [],
      checkpointTick: tick(1, 10, 0),
    });

    const brief390 = '甲'.repeat(390);
    const brief460 = '乙'.repeat(460);

    const baseArgs = {
      pack: singlePack,
      index: singleIdx,
      retrieval: singleRet,
      checkpointTick: tick(1, 10, 0),
      origin: { y: 2026, m: 5, d: 1 },
      sceneLabel: 'Main Harbor',
      playerScope: ['I inspect the ledger.'],
      plan: null,
      forced: false,
      stagedNotes: [],
      opportunities: [],
      budgetChars: 40000,
      horizon: 2 * 1440,
      macroFactionBrief: brief390,
    };

    // Single-world bit-identical parity with/without null convergence/worldSchedule
    const pktA = buildPacket(baseArgs);
    const pktB = buildPacket({ ...baseArgs, convergence: null, worldSchedule: null });
    expect(pktA.text).toBe(pktB.text);
    expect(pktA.hash).toBe(pktB.hash);
    expect(pktA.includedMacroFactionBrief?.length).toBe(320);
    expect(pktA.includedMacroFactionBrief?.endsWith('…')).toBe(true);

    // Multi-world GM & review packets support up to 420 chars
    const { loaded: mwPack, conv } = build8WorldWovenFixture();
    const mwState = emptyState(mwPack);
    mwState.clock = { lo: tick(2, 10, 0), hi: tick(2, 10, 0), precision: 'minute' };
    const mwIdx = new WorldIndex(mwPack, mwState);
    const mwRet = retrieve(mwIdx, {
      refs: [],
      claims: [],
      sceneEntityIds: ['harbor', 'warden'],
      causalSeedEntityIds: [],
      freeText: [],
      checkpointTick: tick(2, 10, 0),
    });
    const plan = scheduleWorldTiers({ convergence: conv, nowTick: tick(2, 10, 0), presentIds: ['warden'] });

    const mwPkt390 = buildPacket({
      pack: mwPack,
      index: mwIdx,
      retrieval: mwRet,
      checkpointTick: tick(2, 10, 0),
      origin: { y: 2026, m: 5, d: 1 },
      sceneLabel: 'Main Harbor',
      playerScope: ['I look across the bay.'],
      plan: null,
      forced: false,
      stagedNotes: [],
      opportunities: [],
      budgetChars: 40000,
      horizon: 2 * 1440,
      macroFactionBrief: brief390,
      convergence: conv,
      worldSchedule: plan,
    });
    expect(mwPkt390.includedMacroFactionBrief).toBe(brief390);
    expect(mwPkt390.includedMacroFactionBrief?.length).toBe(390);

    const mwPkt460 = buildPacket({
      pack: mwPack,
      index: mwIdx,
      retrieval: mwRet,
      checkpointTick: tick(2, 10, 0),
      origin: { y: 2026, m: 5, d: 1 },
      sceneLabel: 'Main Harbor',
      playerScope: ['I look across the bay.'],
      plan: null,
      forced: false,
      stagedNotes: [],
      opportunities: [],
      budgetChars: 40000,
      horizon: 2 * 1440,
      macroFactionBrief: brief460,
      convergence: conv,
      worldSchedule: plan,
    });
    expect(mwPkt460.includedMacroFactionBrief?.length).toBe(420);

    const mwReview460 = buildPacket({
      pack: mwPack,
      index: mwIdx,
      retrieval: mwRet,
      checkpointTick: tick(2, 10, 0),
      origin: { y: 2026, m: 5, d: 1 },
      sceneLabel: 'Main Harbor',
      playerScope: ['I look across the bay.'],
      plan: null,
      forced: false,
      stagedNotes: [],
      opportunities: [],
      budgetChars: 40000,
      horizon: 2 * 1440,
      review: true,
      macroFactionReviewBrief: brief460,
      convergence: conv,
      worldSchedule: plan,
    });
    const revBody = mwReview460.text.split('## FACTION OVERVIEW GIVEN TO GM (READ-ONLY BACKGROUND — DO NOT FLAG AS UNSUPPORTED)\n')[1]?.split('\n\n')[0] || '';
    expect(revBody.length).toBe(420);
  });

  it('enforces 0 bytes & 0 spoilers for pre_merge across all 4 dynamic slots (starting, FUTURE OBLIGATIONS+later, openEvents, soon) and caps 8 worlds without capacity error', () => {
    const baseDay = 2;
    const cp = tick(baseDay, 10, 0);
    const { loaded, conv } = build8WorldWovenFixture({ withSlotsAtDay: baseDay });
    // Apply bootstrap records at cp so Day 1 historical convergence links are settled as occurred
    const state = bootstrapState(loaded, cp);
    state.clock = { lo: cp, hi: cp, precision: 'minute' };
    const idx = new WorldIndex(loaded, state);
    const ret = retrieve(idx, {
      refs: [],
      claims: [],
      sceneEntityIds: ['harbor', 'warden', 'w_w1__envoy'],
      causalSeedEntityIds: [],
      freeText: [],
      checkpointTick: cp,
    });
    const plan = scheduleWorldTiers({
      convergence: conv,
      nowTick: cp,
      presentIds: ['warden', 'w_w1__envoy'], // hot: main, w1
      activeRipples: [makeFakeRipple({ id: 'r_w2', sourceWorldKey: 'main', targetWorldKey: 'w2', linkKind: 'high_tier_leak', arrivalTick: tick(2, 9, 0) })],
      userMentionedEntityIds: ['w_w3__envoy'], // warm: w2, w3, w4; cold: w5, w6; pre_merge: w7
    });

    const pkt = buildPacket({
      pack: loaded,
      index: idx,
      retrieval: ret,
      checkpointTick: cp,
      origin: { y: 2026, m: 5, d: 1 },
      sceneLabel: '青穹港主码头',
      playerScope: ['我站在码头查看各方来信。'],
      plan: null,
      forced: false,
      stagedNotes: [],
      opportunities: [],
      budgetChars: 24000, // modest budget must NOT throw capacity error for 8 worlds!
      horizon: 2 * 1440,
      convergence: conv,
      worldSchedule: plan,
    });

    // Strict 0 bytes / 0 spoilers for pre_merge world w7 anywhere in the entire packet!
    expect(pkt.text).not.toContain('p_w7');
    expect(pkt.text).not.toContain('w_w7__');
    expect(pkt.text).not.toContain('霜原未至');

    // Slot 1: CANON EVENTS ABOUT TO START — capped at 6, hot worlds (main, w1) come before warm/cold
    const startSec = pkt.text.split('CANON EVENTS ABOUT TO START')[1]?.split('\n\n')[0] || '';
    const startLines = startSec.split('\n').filter((l) => l.startsWith('- '));
    expect(startLines).toHaveLength(6);
    expect(startLines.join('\n')).not.toContain('p_w7');
    expect(startLines[0]).toContain('SLOT_START_p_main');
    expect(startLines[1]).toContain('SLOT_START_p_w1');

    // Slot 2: FUTURE OBLIGATIONS — dueSoon capped at 8 (hot->warm->cold: 4 hot first, then 4 warm, 0 cold, 0 pre_merge),
    // AND later count excludes all 5 of w7's later HARD events!
    // Connected worlds (7) each have 1 later HARD event + 1 synthetic cross link w_conv__link_l_w7 = 8 (never 13!)
    const hardSec = pkt.text.split('FUTURE OBLIGATIONS (HARD')[1]?.split('\n\n')[0] || '';
    const hardLines = hardSec.split('\n').filter((l) => l.startsWith('- ['));
    expect(hardLines).toHaveLength(8);
    expect(hardSec).not.toContain('p_w7');
    // First 4 lines must all be hot worlds (main & w1, 2 each in chronological order)
    for (const line of hardLines.slice(0, 4)) {
      expect(line).toMatch(/SLOT_HARD_REQ_p_(?:main|w1)_/);
    }
    // Next 4 lines must all be warm worlds (w2, w3, w4), ahead of cold worlds (w5, w6)
    for (const line of hardLines.slice(4, 8)) {
      expect(line).toMatch(/SLOT_HARD_REQ_p_(?:w2|w3|w4)_/);
    }
    expect(hardSec).toContain('later HARD obligations exist (8)');

    // Slot 3: CANON EVENTS WITHIN THEIR WINDOW (openEvents) — capped at 4, hot first, 0 w7
    const openSec = pkt.text.split('CANON EVENTS WITHIN THEIR WINDOW')[1]?.split('\n\n')[0] || '';
    const openLines = openSec.split('\n').filter((l) => l.startsWith('- '));
    expect(openLines).toHaveLength(4);
    expect(openSec).not.toContain('p_w7');
    expect(openLines[0]).toContain('SLOT_OPEN_p_main');
    expect(openLines[1]).toContain('SLOT_OPEN_p_w1');

    // Slot 4: WHERE OTHER CHARACTERS STAND (soon) — capped at 6, hot first, 0 w7
    const soonSec = pkt.text.split('WHERE OTHER CHARACTERS STAND')[1]?.split('\n\n')[0] || '';
    const soonLines = soonSec.split('\n').filter((l) => l.startsWith('- '));
    expect(soonLines).toHaveLength(6);
    expect(soonSec).not.toContain('p_w7');
    expect(soonLines[0]).toContain('SLOT_SOON_p_main');
    expect(soonLines[1]).toContain('SLOT_SOON_p_w1');
  });
});

// -------------------------------------------------------------------------------------------------
// 3. living-world.ts 6-Gate & Cross-World Ripple Guards

describe('M27 living-world.ts trigger, pre_merge scrub, high_tier_leak lock, and cross_relations 6 gates', () => {
  it('shouldTriggerLivingWorldTick honors hasNewCrossRipple in auto mode while respecting off/manual/nsfw/otherFrame/continuing guards', () => {
    const base = { nsfwMode: false, inOtherFrame: false, continuing: false, isLeap: false, targetTick: 1000, lastTick: 1000 };
    expect(shouldTriggerLivingWorldTick('auto', base)).toBe(false);
    expect(shouldTriggerLivingWorldTick('auto', { ...base, hasNewCrossRipple: true })).toBe(true);
    expect(shouldTriggerLivingWorldTick('manual', { ...base, hasNewCrossRipple: true })).toBe(false);
    expect(shouldTriggerLivingWorldTick('off', { ...base, hasNewCrossRipple: true })).toBe(false);
    expect(shouldTriggerLivingWorldTick('auto', { ...base, nsfwMode: true, hasNewCrossRipple: true })).toBe(false);
    expect(shouldTriggerLivingWorldTick('auto', { ...base, inOtherFrame: true, hasNewCrossRipple: true })).toBe(false);
    expect(shouldTriggerLivingWorldTick('auto', { ...base, continuing: true, hasNewCrossRipple: true })).toBe(false);
  });

  it('filterLivingWorldOutput scrubs pre_merge entities and hard-locks high_tier_leak publicOpen=null across follow-up advance turns even when source_ripple_id is omitted', () => {
    const pMain = makeRealmPack({ packId: 'p_main', title: '青穹港' });
    const pLeak = makeRealmPack({ packId: 'p_leak', title: '潮汐谷', withPerceiver: true, withHighOrderOrg: true });
    const pFuture = makeRealmPack({ packId: 'p_future', title: '霜原未至' });

    const woven = weaveWorldPacks(
      [
        { worldKey: 'main', isPrimary: true, label: '青穹港', pack: pMain },
        { worldKey: 'leak', isPrimary: false, label: '潮汐谷', pack: pLeak },
        { worldKey: 'future', isPrimary: false, label: '霜原未至', pack: pFuture },
      ],
      [
        { id: 'l_leak', kind: 'high_tier_leak', fromWorldKey: 'main', toWorldKey: 'leak', timing: 'present', atTick: tick(1, 8, 0) },
        { id: 'l_future', kind: 'full_merge', fromWorldKey: 'main', toWorldKey: 'future', timing: 'future', atTick: tick(6, 12, 0), omenSpanMinutes: 360 },
      ],
    );
    expect(woven.ok).toBe(true);
    const pack = woven.loaded!;
    const state = emptyState(pack);
    const nowTick = tick(2, 14, 0);
    state.clock = { lo: nowTick, hi: nowTick, precision: 'minute' };
    const idx = new WorldIndex(pack, state);
    const conv = woven.config!;
    const plan = scheduleWorldTiers({ convergence: conv, nowTick, presentIds: ['warden'] });

    const leakRipple = makeFakeRipple({
      id: 'rip_main_leak_cataclysm',
      sourceWorldKey: 'main',
      targetWorldKey: 'leak',
      linkId: 'l_leak',
      linkKind: 'high_tier_leak',
      radius: 'global',
      maxVisibility: 'circle',
      arrived: true,
      sourceTick: tick(2, 8, 0),
      arrivalTick: tick(2, 12, 0),
    });

    const rawTurn1: RawLivingWorldOutput = {
      pulses: [
        // 1. Pure pre_merge pulse -> completely dropped
        {
          op: 'spawn',
          id: 'p_pre_only',
          stage: 'brewing',
          topic_label: '霜原异动',
          entity_ids: ['w_future__warden'],
          place_ids: ['w_future__harbor'],
          org_ids: ['w_future__guild'],
          secret_truth: '未汇流世界的内部筹划',
          circle_scoped: null,
          public_open: null,
          expires_time: null,
        },
        // 2. high_tier_leak pulse where LLM tries to emit public_open AND sneaks a pre_merge entity
        {
          op: 'spawn',
          id: 'p_leak_echo',
          stage: 'foreshadowed',
          topic_label: '潮汐星象异变',
          entity_ids: ['w_leak__seer', 'w_future__envoy'],
          place_ids: ['w_leak__harbor', 'w_future__harbor'],
          org_ids: ['w_leak__observatory'],
          secret_truth: '青穹港灾变震荡穿透屏障，被潮汐谷观测议会捕获。',
          circle_scoped: {
            medium: '观测议会星历密笺',
            headline: '星象仪录得界外巨震残波',
            summary: '潮汐谷观星师发现高穹罗盘剧烈偏转，推测界外发生了大型震荡。',
            access: { org_ids: ['w_leak__observatory', 'w_future__guild'] },
          },
          public_open: {
            medium: '街市号外',
            public_basis: '街市公告栏公开发布了异界巨震快报',
            headline: '全城通报青穹大灾变',
            summary: '潮汐谷街头传言异界发生大灾变。',
            scheduled_time: null,
          },
          expires_time: D(10, 0, 0),
          source_ripple_id: leakRipple.id,
        },
      ],
      agendas: [
        // Pre-merge agenda -> dropped
        {
          entity_id: 'w_future__envoy',
          goal: '整理冰原航线',
          progress: '已清点船只',
          next_move: '启程',
          expected_beat: '傍晚出发',
          public_summary: null,
          private_plan: '秘行',
          location_id: 'w_future__harbor',
        },
        // Connected NPC agenda with pre_merge location -> location cleared to null
        {
          entity_id: 'w_leak__seer',
          goal: '校准星盘',
          progress: '记录了异常偏角',
          next_move: '汇报议会',
          expected_beat: '入夜前呈递',
          public_summary: '近期频繁观测天象',
          private_plan: '追查界外震源',
          location_id: 'w_future__harbor',
        },
      ],
    };

    const res1 = filterLivingWorldOutput(rawTurn1, idx, pack, state, nowTick, null, {
      mode: 'tick',
      startTick: tick(1, 0, 0),
      convergence: conv,
      activeRipples: [leakRipple],
      allowedWorlds: plan.allowedWorlds,
    });

    expect(res1.dropped).toContain('pulse:p_pre_only:pre_merge_world');
    expect(res1.dropped).toContain('pulse:p_leak_echo:pre_merge_entity:w_future__envoy');
    expect(res1.dropped).toContain('pulse:p_leak_echo:ripple_max_visibility_circle_public_null');
    expect(res1.dropped).toContain('agenda:w_future__envoy:pre_merge_world');
    expect(res1.dropped).toContain('agenda:w_leak__seer:pre_merge_location_cleared');

    const upsertedPulse = res1.ops.find((o) => o.kind === 'upsert_pulse' && o.pulse.id === 'p_leak_echo');
    expect(upsertedPulse?.kind).toBe('upsert_pulse');
    if (upsertedPulse?.kind === 'upsert_pulse') {
      expect(upsertedPulse.pulse.entityIds).toEqual(['w_leak__seer']);
      expect(upsertedPulse.pulse.placeIds).toEqual(['w_leak__harbor']);
      expect(upsertedPulse.pulse.circleScoped?.access.orgIds).toEqual(['w_leak__observatory']);
      // Hard-locked to null while preserving circleScoped & sourceRippleId!
      expect(upsertedPulse.pulse.publicOpen).toBeNull();
      expect(upsertedPulse.pulse.circleScoped).not.toBeNull();
      expect(upsertedPulse.pulse.sourceRippleId).toBe(leakRipple.id);
    }

    // Turn 2: advance the SAME pulse while OMITTING source_ripple_id and attempting to sneak public_open back in!
    const existingReduced: ReducedLivingWorld = {
      pulses: upsertedPulse?.kind === 'upsert_pulse' ? [upsertedPulse.pulse] : [],
      archivedPulses: [],
      agendas: [],
      lastTick: nowTick,
      activeBatchIds: new Set(['b1']),
      revision: 'rev1',
    };
    const rawTurn2: RawLivingWorldOutput = {
      pulses: [
        {
          op: 'advance',
          id: 'p_leak_echo',
          stage: 'escalating',
          topic_label: '潮汐星象异变',
          entity_ids: ['w_leak__seer'],
          place_ids: ['w_leak__harbor'],
          org_ids: ['w_leak__observatory'],
          secret_truth: '观星师确认震波持续增强。',
          circle_scoped: {
            medium: '观测议会密报',
            headline: '界外余波仍在扩散',
            summary: '高阶星象师已加派夜班记录偏角变化。',
            access: { org_ids: ['w_leak__observatory'] },
          },
          public_open: {
            medium: '港口快报',
            public_basis: '港口公告栏贴出公开新闻',
            headline: '试图偷渡公开的异界新闻',
            summary: '试图在续推回合绕过 high_tier_leak 锁。',
            scheduled_time: null,
          },
          expires_time: D(10, 0, 0),
          // source_ripple_id intentionally OMITTED!
        },
      ],
      agendas: [],
    };

    const res2 = filterLivingWorldOutput(rawTurn2, idx, pack, state, nowTick + 120, existingReduced, {
      mode: 'tick',
      startTick: tick(1, 0, 0),
      convergence: conv,
      activeRipples: [leakRipple],
      allowedWorlds: plan.allowedWorlds,
    });
    expect(res2.dropped).toContain('pulse:p_leak_echo:ripple_max_visibility_circle_public_null');
    const advOp = res2.ops.find((o) => o.kind === 'upsert_pulse' && o.pulse.id === 'p_leak_echo');
    expect(advOp?.kind).toBe('upsert_pulse');
    if (advOp?.kind === 'upsert_pulse') {
      expect(advOp.pulse.publicOpen).toBeNull();
      expect(advOp.pulse.sourceRippleId).toBe(leakRipple.id);
      expect(advOp.pulse.circleScoped).not.toBeNull();
    }
  });

  it('enforces all 6 cross_relations validation gates and CROSS_RELATION_MAX === 2 cap', () => {
    expect(CROSS_RELATION_MAX).toBe(2);

    const pMain = makeRealmPack({
      packId: 'p_main',
      title: '青穹港',
      extraEntities: [
        { id: 'envoy_mask', name: '黑羽密使', aliases: [], kind: 'person', static_description: 'Secret guise of envoy.', source_refs: ['src_main'] },
        { id: 'dead_npc', name: '故去船长', aliases: [], kind: 'person', static_description: 'Deceased captain.', source_refs: ['src_main'] },
      ],
      extraFacts: [
        { fact: { entity_id: 'envoy_mask', predicate: 'alive', value: true }, source_refs: ['src_main'], note: '' },
        { fact: { entity_id: 'dead_npc', predicate: 'alive', value: false }, source_refs: ['src_main'], note: '' },
      ],
      identityLinks: [
        { people: ['envoy', 'envoy_mask'], mode: 'same_body', secrecy: 'secret', knower_ids: ['envoy'], note: 'covert guise' },
      ],
    });
    const pSand = makeRealmPack({ packId: 'p_sand', title: '赤砂盟' });
    const pSplit = makeRealmPack({ packId: 'p_split', title: '分叉域' });
    const pFuture = makeRealmPack({ packId: 'p_future', title: '霜原未至' });

    const splitAt = tick(2, 6, 0);
    const woven = weaveWorldPacks(
      [
        { worldKey: 'main', isPrimary: true, label: '青穹港', pack: pMain },
        { worldKey: 'sand', isPrimary: false, label: '赤砂盟', pack: pSand },
        { worldKey: 'split', isPrimary: false, label: '分叉域', pack: pSplit, splitAtTick: splitAt },
        { worldKey: 'future', isPrimary: false, label: '霜原未至', pack: pFuture },
      ],
      [
        { id: 'l_sand', kind: 'full_merge', fromWorldKey: 'main', toWorldKey: 'sand', timing: 'present', atTick: tick(1, 8, 0) },
        { id: 'l_split', kind: 'full_merge', fromWorldKey: 'main', toWorldKey: 'split', timing: 'present', atTick: tick(1, 8, 0) },
        { id: 'l_future', kind: 'full_merge', fromWorldKey: 'main', toWorldKey: 'future', timing: 'future', atTick: tick(6, 12, 0) },
      ],
    );
    expect(woven.ok).toBe(true);
    const pack = woven.loaded!;
    const nowTick = tick(2, 12, 0);
    // Bootstrap initial_state.facts so dead_npc.alive === false is live in state
    const state = bootstrapState(pack, tick(1, 8, 0));

    // Seed player entity + one pre-existing relation between scout & w_sand__scout
    applyRecord(state, {
      recordId: 'rec_seed',
      commitId: 'cmt_seed',
      branchId: 'branch-1',
      sequence: 99,
      kind: 'persona_seed',
      storyTime: { lo: tick(1, 9, 0), hi: tick(1, 9, 0), precision: 'minute' },
      sourceRefs: [],
      factsSetOrUnset: [],
      eventOccurrenceIds: [],
      visibility: { mode: 'public', knower_ids: [] },
      summary: 'seed',
      evidenceKind: 'direct',
      runtimeEntities: [{ id: 'rt.player.mc', name: '旅人主角', aliases: [], kind: 'person', description: 'player' }],
      relations: [{ people: ['scout', 'w_sand__scout'], bond: '灾后互通情报', views: [], quote: 'seed', source: 'play' }],
    });
    state.clock = { lo: nowTick, hi: nowTick, precision: 'minute' };
    const idx = new WorldIndex(pack, state);
    const conv = woven.config!;
    const plan = scheduleWorldTiers({ convergence: conv, nowTick, presentIds: ['warden'] });

    const arrivedRipple = makeFakeRipple({ id: 'rip_sand_arrived', sourceWorldKey: 'main', targetWorldKey: 'sand', linkId: 'l_sand', arrived: true });
    const unarrivedRipple = makeFakeRipple({ id: 'rip_sand_inflight', sourceWorldKey: 'main', targetWorldKey: 'sand', linkId: 'l_sand', arrived: false });
    const splitHeritageRipple = makeFakeRipple({ id: 'rip_split_old', sourceWorldKey: 'main', targetWorldKey: 'split', linkId: 'l_split', arrived: true, preservedHeritage: true });

    const raw: RawLivingWorldOutput = {
      pulses: [],
      agendas: [],
      cross_relations: [
        // Gate 1 rejects: unknown ripple & unarrived ripple
        { a: 'warden', b: 'w_sand__warden', relation: '临时协防', source_ripple_id: 'rip_missing' },
        { a: 'warden', b: 'w_sand__warden', relation: '临时协防', source_ripple_id: unarrivedRipple.id },
        // Gate 2 rejects: non-person (place), same mind cluster, includes player
        { a: 'harbor', b: 'w_sand__warden', relation: '地理相连', source_ripple_id: arrivedRipple.id },
        { a: 'envoy', b: 'envoy_mask', relation: '自言自语', source_ripple_id: arrivedRipple.id },
        { a: 'rt.player.mc', b: 'w_sand__warden', relation: '私交', source_ripple_id: arrivedRipple.id },
        // Gate 3 rejects: same world, pre_merge world, post-split disconnected world
        { a: 'warden', b: 'envoy', relation: '同界协防', source_ripple_id: arrivedRipple.id },
        { a: 'warden', b: 'w_future__warden', relation: '未汇流联络', source_ripple_id: arrivedRipple.id },
        { a: 'warden', b: 'w_split__warden', relation: '分裂后联络', source_ripple_id: splitHeritageRipple.id },
        // Gate 4 rejects: dead endpoint
        { a: 'dead_npc', b: 'w_sand__warden', relation: '亡者传信', source_ripple_id: arrivedRipple.id },
        // Gate 5 rejects: M15 secret identity leak (names both envoy & envoy_mask / reveal cue)
        { a: 'envoy', b: 'w_sand__warden', relation: '青穹港 特使其实是黑羽密使的真实身份', source_ripple_id: arrivedRipple.id },
        // Gate 6 rejects: duplicate of existing active relation in index.relationsOf
        { a: 'scout', b: 'w_sand__scout', relation: '灾后互通情报', source_ripple_id: arrivedRipple.id },
        // Valid #1 -> ACCEPTED
        { a: 'warden', b: 'w_sand__warden', relation: '灾后联手重建航路', view_a: '互派使节', view_b: '共同稳住商队', source_ripple_id: arrivedRipple.id },
        // Gate 6 rejects: duplicate pair in same batch (reversed order)
        { a: 'w_sand__warden', b: 'warden', relation: '重复写入', source_ripple_id: arrivedRipple.id },
        // Valid #2 -> ACCEPTED
        { a: 'envoy', b: 'w_sand__envoy', relation: '跨界通商联络官', source_ripple_id: arrivedRipple.id },
        // Valid #3 -> REJECTED by CROSS_RELATION_MAX = 2 cap!
        { a: 'scout', b: 'w_sand__warden', relation: '第三条超出每拍上限', source_ripple_id: arrivedRipple.id },
      ],
    };

    const res = filterLivingWorldOutput(raw, idx, pack, state, nowTick, null, {
      mode: 'tick',
      playerId: 'rt.player.mc',
      convergence: conv,
      activeRipples: [arrivedRipple, unarrivedRipple, splitHeritageRipple],
      allowedWorlds: plan.allowedWorlds,
    });

    expect(res.crossRelations).toHaveLength(2);
    expect(res.crossRelations[0]).toMatchObject({
      a: 'warden',
      b: 'w_sand__warden',
      relation: '灾后联手重建航路',
      sourceRippleId: arrivedRipple.id,
      sourceWorldKey: 'main',
      targetWorldKey: 'sand',
    });
    expect(res.crossRelations[1]).toMatchObject({
      a: 'envoy',
      b: 'w_sand__envoy',
      relation: '跨界通商联络官',
      sourceRippleId: arrivedRipple.id,
    });

    expect(res.dropped.some((d) => d.includes(':unknown_ripple'))).toBe(true);
    expect(res.dropped.some((d) => d.includes(':ripple_not_arrived'))).toBe(true);
    expect(res.dropped.some((d) => d.includes(':unknown_or_non_person'))).toBe(true);
    expect(res.dropped.some((d) => d.includes(':same_person'))).toBe(true);
    expect(res.dropped.some((d) => d.includes(':includes_player'))).toBe(true);
    expect(res.dropped.some((d) => d.includes(':same_world'))).toBe(true);
    expect(res.dropped.some((d) => d.includes(':pre_merge_entity'))).toBe(true);
    expect(res.dropped.some((d) => d.includes(':worlds_not_connected:split'))).toBe(true);
    expect(res.dropped.some((d) => d.includes(':unavailable:dead'))).toBe(true);
    expect(res.dropped.some((d) => d.includes(':m15_secret_leak'))).toBe(true);
    expect(res.dropped.some((d) => d.includes(':duplicate_existing_relation'))).toBe(true);
    expect(res.dropped.some((d) => d.includes(':duplicate_in_batch'))).toBe(true);
    expect(res.dropped.some((d) => d.includes(':cap_reached'))).toBe(true);
  });
});

// -------------------------------------------------------------------------------------------------
// 4. CanonEngine End-to-End Integration: 4 Worlds -> Ripples -> LivingWorld -> CrossRelations ->
//    Piggyback Causal Erosion -> Atomic Delete Rollback + Vector Recall + Single-World Zero-Drift

describe('M27 CanonEngine 4-world full lifecycle, atomic rollback, vector-recall isolation, and single-world zero drift', () => {
  afterEach(() => {
    cancelVectorRecallActivity();
    vi.restoreAllMocks();
  });

  it('runs 4-world ripple -> living_world -> concurrent anchor guard & idempotent cross-relations -> piggyback HARD erosion -> 100% atomic rollback on message delete', async () => {
    const pMain = makeRealmPack({ packId: 'p_main', title: '青穹港', withHighOrderOrg: true });
    const pSand = makeRealmPack({
      packId: 'p_sand',
      title: '赤砂盟',
      withHighOrderOrg: true,
      withSlotEvents: { baseDay: 4, hardDueCount: 1, hardLaterCount: 0 },
    });
    const pRift = makeRealmPack({ packId: 'p_rift', title: '潮汐谷', withPerceiver: true, withHighOrderOrg: true });
    const pFrost = makeRealmPack({ packId: 'p_frost', title: '霜原议会', withHighOrderOrg: true });

    const woven = weaveWorldPacks(
      [
        { worldKey: 'main', isPrimary: true, label: '青穹港', pack: pMain },
        { worldKey: 'sand', isPrimary: false, label: '赤砂盟', pack: pSand },
        { worldKey: 'rift', isPrimary: false, label: '潮汐谷', pack: pRift },
        { worldKey: 'frost', isPrimary: false, label: '霜原议会', pack: pFrost },
      ],
      [
        {
          id: 'l_sand',
          kind: 'full_merge',
          fromWorldKey: 'main',
          toWorldKey: 'sand',
          timing: 'present',
          atTick: tick(1, 6, 0),
          anchors: [
            { worldKey: 'main', entityId: 'warden', label: '青穹锚点' },
            { worldKey: 'sand', entityId: 'w_sand__warden', label: '赤砂锚点' },
          ],
        },
        {
          id: 'l_rift',
          kind: 'high_tier_leak',
          fromWorldKey: 'main',
          toWorldKey: 'rift',
          timing: 'present',
          atTick: tick(1, 6, 0),
        },
        {
          id: 'l_frost',
          kind: 'full_merge',
          fromWorldKey: 'main',
          toWorldKey: 'frost',
          timing: 'future',
          atTick: tick(8, 12, 0),
          omenSpanMinutes: 360,
        },
      ],
    );
    expect(woven.ok).toBe(true);
    const worldBHardId = 'w_sand__ev_hard_due_1';

    const { engine, host, model } = makeEngine();
    await engine.bind(woven.packText!, { startTick: tick(2, 8, 0), mode: 'new', convergence: woven.config! });
    await engine.reconcile('init', { allowModel: true });
    expect(engine.crossWorldRipples()).toEqual([]);

    // Step 1: Ordinary quiet local turn -> 0 impact calls (0 extra ordinary-turn cost!)
    model.draft('清晨的码头风平浪静，人们如常搬运货箱。[QUIET_1]');
    model.on('evaluate', (inp) => String(inp.candidate).includes('[QUIET_1]'), {
      scene_end: at(2, 8, 15),
      occurrences: [occ('o_quiet', '码头清晨装货', '码头风平浪静', { actors: ['scout'], locations: ['harbor'], time: at(2, 8, 10) })],
    });
    host.addUser('我去码头散步看海。');
    expect(await engine.runOperation('normal')).toBe(true);
    expect(model.tasks('impact')).toHaveLength(0);
    expect(engine.crossWorldRipples()).toEqual([]);

    // Step 2: Global cataclysm in World A (at Day 2 09:00, scene_end Day 2 16:00 so both full_merge & high_tier_leak arrive!)
    // Piggyback postCommitImpact must carry World B's exposed HARD anchor into candidate_anchors & cross_world_ripples
    let seenImpactInput: any = null;
    model.on('impact', null, (inp: any) => {
      seenImpactInput = inp;
      const citedOccId = inp.accepted_occurrences?.[0]?.occurrence_id || inp.cross_world_ripples?.[0]?.source_occurrence_id;
      return {
        changed: ['青穹港全境大灾变波及赤砂盟航路'],
        affected_anchors: [worldBHardId],
        affected_steps: [],
        scope: 'global',
        severity: 'major',
        replan: false,
        explanation: '跨界巨变震荡赤砂盟盟约前提',
        anchor_erosions: [
          {
            event_id: worldBHardId,
            status: 'weakened',
            cited_occurrence_ids: [citedOccId],
            reason: '青穹港大灾变切断了赤砂盟签字航路',
          },
        ],
      };
    });

    model.draft('青穹港天空裂开，天崩地裂与界域崩塌席卷全境，持续到傍晚才稍歇。[CATACLYSM_1]');
    model.on('evaluate', (inp) => String(inp.candidate).includes('[CATACLYSM_1]'), {
      scene_end: at(2, 16, 0),
      occurrences: [
        occ('o_cataclysm', '青穹港全境大灾变', '天崩地裂与界域崩塌席卷全境', {
          account: '天崩地裂与界域崩塌席卷青穹港主城，全境航路中断。',
          actors: ['warden'],
          locations: ['harbor'],
          time: at(2, 9, 0),
        }),
      ],
    });
    host.addUser('天空突然变色，我奔向主港高台查看。');
    expect(await engine.runOperation('normal')).toBe(true);

    // Assert deterministic ripples arrived to World B (full_merge, public) & World C (high_tier_leak, circle); World D (frost) 0 ripples
    const ripples = engine.crossWorldRipples();
    const ripSand = ripples.find((r) => r.targetWorldKey === 'sand');
    const ripRift = ripples.find((r) => r.targetWorldKey === 'rift');
    expect(ripSand).toBeDefined();
    expect(ripSand!.arrived).toBe(true);
    expect(ripSand!.maxVisibility).toBe('public');
    expect(ripRift).toBeDefined();
    expect(ripRift!.arrived).toBe(true);
    expect(ripRift!.linkKind).toBe('high_tier_leak');
    expect(ripRift!.maxVisibility).toBe('circle');
    expect(ripples.some((r) => r.targetWorldKey === 'frost')).toBe(false);

    // Assert piggyback assessImpact ran ONCE, received exposed HARD anchor + cross_world_ripples, and persisted causal_erosion
    expect(model.tasks('impact')).toHaveLength(1);
    expect(seenImpactInput.candidate_anchors).toContain(worldBHardId);
    const sentSandRipple = seenImpactInput.cross_world_ripples.find((r: any) => r.target_world === 'sand');
    expect(sentSandRipple).toBeDefined();
    expect(sentSandRipple.exposed_hard_event_ids).toContain(worldBHardId);
    const erosionAfter = engine.erosionView(true).get(worldBHardId);
    expect(erosionAfter?.effective).toBe('SOFT');
    expect(erosionAfter?.semantic?.status).toBe('weakened');
    expect(engine.erosionView(false).size).toBe(0); // blind-safe!
    // Once weakened from HARD -> SOFT, worldBHardId is no longer listed in active exposedHardEventIds
    expect(ripSand!.exposedHardEventIds).not.toContain(worldBHardId);

    // Step 3: Manual evolveLivingWorld — first verify CONCURRENT WRONG-ANCHOR rejection!
    const lwPayload = () => ({
      pulses: [
        {
          op: 'spawn',
          id: 'pulse_sand_public',
          stage: 'escalating',
          topic_label: '赤砂商路危机',
          entity_ids: ['w_sand__warden'],
          place_ids: ['w_sand__harbor'],
          org_ids: ['w_sand__guild'],
          secret_truth: '青穹港灾变震波已抵达赤砂盟。',
          circle_scoped: null,
          public_open: {
            medium: '赤砂商报',
            public_basis: '赤砂商盟在港口公开张贴停航公告',
            headline: '青穹港巨震致赤砂商路紧急改道',
            summary: '赤砂商盟公告各船队暂停驶往青穹港。',
            scheduled_time: null,
          },
          expires_time: D(10, 0, 0),
          source_ripple_id: ripSand!.id,
        },
        {
          op: 'spawn',
          id: 'pulse_rift_leak',
          stage: 'foreshadowed',
          topic_label: '潮汐星象预警',
          entity_ids: ['w_rift__seer'],
          place_ids: ['w_rift__harbor'],
          org_ids: ['w_rift__observatory'],
          secret_truth: '潮汐谷观测议会捕获界外灾变余波。',
          circle_scoped: {
            medium: '观测议会密报',
            headline: '界外高阶震荡已触及潮汐裂谷',
            summary: '观星师记录到罕见的跨界星盘偏转。',
            access: { org_ids: ['w_rift__observatory'] },
          },
          public_open: {
            medium: '街头小报',
            public_basis: '潮汐谷街头张贴公开快报',
            headline: '试图公开的渗漏消息',
            summary: '这条公开层必须被代码强锁为 null。',
            scheduled_time: null,
          },
          expires_time: D(10, 0, 0),
          source_ripple_id: ripRift!.id,
        },
      ],
      agendas: [],
      cross_relations: [
        {
          a: 'warden',
          b: 'w_sand__warden',
          relation: '灾后紧急联合通商',
          view_a: '仰赖赤砂盟补给',
          view_b: '派船支援青穹港',
          source_ripple_id: ripSand!.id,
        },
      ],
    });
    model.on('living_world', null, lwPayload);

    // 3a. Concurrent transcript drift during evolveLivingWorld -> stageOrCommitCrossRelations MUST reject wrong anchor!
    const gate = deferred<void>();
    model.taskGate.living_world = () => gate.promise;
    const staleEvolvePromise = engine.evolveLivingWorld();
    await Promise.resolve();
    await Promise.resolve();
    const strayUserMsg = host.addUser('并发插入的临时消息');
    gate.resolve();
    model.taskGate.living_world = undefined;
    await staleEvolvePromise;

    const crossManualAfterDrift = (engine.campaign()!.manualRecords || []).filter((m) => m.convergenceRippleId);
    expect(crossManualAfterDrift).toHaveLength(0);
    expect(engine.current!.index.relationsOf('warden').some((r) => r.other === 'w_sand__warden')).toBe(false);

    // Remove the stray user message so transcript head returns cleanly to the cataclysm GM reply
    const strayIdx = host.chat.findIndex((m) => m.mid === strayUserMsg.mid);
    host.remove(strayIdx);

    // 3b. Clean evolveLivingWorld -> commits cross-world pulses (with high_tier_leak locked) + cross-world relation ManualRecord
    const evRes1 = await engine.evolveLivingWorld();
    expect(evRes1.ok).toBe(true);

    const lwView = engine.livingWorldView(true)!;
    const sandPulse = lwView.pulses.find((p) => p.id === 'pulse_sand_public');
    const riftPulse = lwView.pulses.find((p) => p.id === 'pulse_rift_leak');
    expect(sandPulse?.publicOpen).not.toBeNull();
    expect(riftPulse).toBeDefined();
    expect(riftPulse!.publicOpen).toBeNull(); // high_tier_leak hard-locked to null!
    expect(riftPulse!.circleScoped).not.toBeNull();

    const crossManualAfter1 = (engine.campaign()!.manualRecords || []).filter((m) => m.convergenceRippleId);
    expect(crossManualAfter1).toHaveLength(1);
    expect(crossManualAfter1[0].afterMessageId).toBeTruthy();
    expect(crossManualAfter1[0].afterVariantId).toBeTruthy();
    expect(crossManualAfter1[0].afterContentHash).toBeTruthy();
    // Immediately visible in index.relationsOf!
    expect(engine.current!.index.relationsOf('warden').some((r) => r.other === 'w_sand__warden' && r.rel.bond.includes('灾后紧急联合通商'))).toBe(true);

    // 3c. Idempotent retry: running evolveLivingWorld again with the exact same (rippleId, pairKey) MUST NOT duplicate ManualRecord!
    const evRes2 = await engine.evolveLivingWorld();
    expect(evRes2.ok).toBe(true);
    const crossManualAfter2 = (engine.campaign()!.manualRecords || []).filter((m) => m.convergenceRippleId);
    expect(crossManualAfter2).toHaveLength(1);

    // Step 4: ATOMIC ROLLBACK on deleting the cataclysm GM message + reconcile!
    const cataclysmGmIdx = host.chat.findIndex((m) => m.text.includes('[CATACLYSM_1]'));
    expect(cataclysmGmIdx).toBeGreaterThan(0);
    host.remove(cataclysmGmIdx);
    await engine.reconcile('delete');

    // Verify all 4 cross-world effects rolled back 100% atomically to zero:
    // (1) Deterministic ripples -> 0
    expect(engine.crossWorldRipples()).toEqual([]);
    // (2) Cross-world Living World pulses -> 0
    expect(engine.livingWorldView(true)!.pulses).toEqual([]);
    // (3) Cross-world relation edge -> gone from index.relationsOf
    expect(engine.current!.index.relationsOf('warden').some((r) => r.other === 'w_sand__warden')).toBe(false);
    // (4) Cross-world causal erosion -> World B HARD anchor restored to intact HARD!
    const restoredErosion = engine.erosionView(true).get(worldBHardId);
    expect(restoredErosion?.tier).toBe('intact');
    expect(restoredErosion?.effective).toBe('HARD');
    expect(restoredErosion?.semantic).toBeUndefined();
  });

  it('auto-triggers living_world on a short follow-up turn when an unconsumed cross-world ripple arrives and commits cross_relations atomically', async () => {
    const pMain = makeRealmPack({ packId: 'p_main', title: '青穹港', withHighOrderOrg: true });
    const pSand = makeRealmPack({ packId: 'p_sand', title: '赤砂盟', withHighOrderOrg: true });
    const woven = weaveWorldPacks(
      [
        { worldKey: 'main', isPrimary: true, label: '青穹港', pack: pMain },
        { worldKey: 'sand', isPrimary: false, label: '赤砂盟', pack: pSand },
      ],
      [{ id: 'l_sand', kind: 'full_merge', fromWorldKey: 'main', toWorldKey: 'sand', timing: 'present', atTick: tick(1, 6, 0) }],
    );
    expect(woven.ok).toBe(true);

    const { engine, host, model } = makeEngine();
    await engine.bind(woven.packText!, { startTick: tick(2, 8, 0), mode: 'new', convergence: woven.config! });
    await engine.reconcile('init', { allowModel: true });

    // Turn 1: World A global cataclysm at 09:00, scene_end 10:00 (only +2h from startTick, < 12h auto delta)
    model.draft('青穹港遭遇天崩地裂与界域崩塌，全城停摆。[AUTO_CAT_1]');
    model.on('evaluate', (inp) => String(inp.candidate).includes('[AUTO_CAT_1]'), {
      scene_end: at(2, 10, 0),
      occurrences: [
        occ('o_auto_cat', '青穹大灾变', '天崩地裂与界域崩塌', {
          actors: ['warden'],
          locations: ['harbor'],
          time: at(2, 9, 0),
        }),
      ],
    });
    host.addUser('天空突然撕裂。');
    expect(await engine.runOperation('normal')).toBe(true);
    expect(model.tasks('living_world')).toHaveLength(0);

    const arrivedRip = engine.crossWorldRipples().find((r) => r.targetWorldKey === 'sand')!;
    expect(arrivedRip).toBeDefined();

    // Turn 2: Only +10 min later (still well below 12h), unconsumed cross-world ripple auto-triggers living_world!
    model.on('living_world', null, () => ({
      pulses: [
        {
          op: 'spawn',
          id: 'pulse_auto_sand',
          stage: 'escalating',
          topic_label: '赤砂应急通航',
          entity_ids: ['w_sand__warden'],
          place_ids: ['w_sand__harbor'],
          org_ids: ['w_sand__guild'],
          secret_truth: '赤砂盟已收到青穹灾变消息并派员接应。',
          circle_scoped: null,
          public_open: {
            medium: '赤砂港口告示',
            public_basis: '赤砂盟港口公开发布救援通告',
            headline: '赤砂盟紧急派遣救援船队',
            summary: '赤砂盟向青穹港方向派出补给船队。',
            scheduled_time: null,
          },
          expires_time: D(10, 0, 0),
          source_ripple_id: arrivedRip.id,
        },
      ],
      agendas: [],
      cross_relations: [
        {
          a: 'envoy',
          b: 'w_sand__envoy',
          relation: '自动触发跨界联络',
          source_ripple_id: arrivedRip.id,
        },
      ],
    }));
    model.draft('十分钟后，港务钟楼传来远方传讯号角。[AUTO_CAT_2]');
    model.on('evaluate', (inp) => String(inp.candidate).includes('[AUTO_CAT_2]'), {
      scene_end: at(2, 10, 10),
    });
    host.addUser('我听见远方传讯声，侧耳细听。');
    expect(await engine.runOperation('normal')).toBe(true);

    expect(model.tasks('living_world')).toHaveLength(1);
    expect(engine.livingWorldView(true)!.pulses.some((p) => p.id === 'pulse_auto_sand')).toBe(true);
    expect(engine.current!.index.relationsOf('envoy').some((r) => r.other === 'w_sand__envoy')).toBe(true);

    // Deleting Turn 2 GM reply rolls back the cross-relation anchored to Turn 2's GM commit;
    // deleting Turn 1's cataclysm GM reply shifts upstream basisStateHash and rolls back the pre-draft pulse + ripple too!
    const turn2Idx = host.chat.findIndex((m) => m.text.includes('[AUTO_CAT_2]'));
    host.remove(turn2Idx);
    await engine.reconcile('delete');
    expect(engine.current!.index.relationsOf('envoy').some((r) => r.other === 'w_sand__envoy')).toBe(false);

    const turn1Idx = host.chat.findIndex((m) => m.text.includes('[AUTO_CAT_1]'));
    host.remove(turn1Idx);
    await engine.reconcile('delete');
    expect(engine.crossWorldRipples()).toEqual([]);
    expect(engine.livingWorldView(true)!.pulses.some((p) => p.id === 'pulse_auto_sand')).toBe(false);
    expect(engine.current!.index.relationsOf('envoy').some((r) => r.other === 'w_sand__envoy')).toBe(false);
  });

  it('vector-recall.ts strictly filters pre_merge world occurrences & pulses while retrieving connected cold-world items', async () => {
    const { loaded, conv } = build8WorldWovenFixture();
    const state = emptyState(loaded);
    const nowTick = tick(2, 12, 0);
    const playerId = 'rt.player.tester';

    applyRecord(state, {
      recordId: 'rec_p',
      commitId: 'cmt_p',
      branchId: 'branch-1',
      sequence: 1,
      kind: 'persona_seed',
      storyTime: { lo: tick(1, 8, 0), hi: tick(1, 8, 0), precision: 'minute' },
      sourceRefs: [],
      factsSetOrUnset: [],
      eventOccurrenceIds: [],
      visibility: { mode: 'public', knower_ids: [] },
      summary: 'seed player',
      evidenceKind: 'direct',
      runtimeEntities: [{ id: playerId, name: '行者', aliases: [], kind: 'person', description: 'player' }],
    });

    // Connected cold world (w5) public occurrence
    applyRecord(state, {
      recordId: 'rec_cold_occ',
      commitId: 'cmt_cold_occ',
      branchId: 'branch-1',
      sequence: 2,
      kind: 'world_event',
      storyTime: { lo: tick(2, 9, 0), hi: tick(2, 9, 0), precision: 'minute' },
      sourceRefs: [],
      factsSetOrUnset: [],
      eventOccurrenceIds: ['occ_cold_w5'],
      visibility: { mode: 'public', knower_ids: [] },
      summary: '琥珀台古钟共振',
      evidenceKind: 'direct',
      occurrences: [
        {
          occurrenceId: 'occ_cold_w5',
          title: '琥珀台古钟共振',
          account: '远方琥珀台的青铜古钟在晨雾中自行鸣响三声。',
          actors: ['w_w5__warden'],
          affected: [],
          locations: ['w_w5__harbor'],
          time: { lo: tick(2, 9, 0), hi: tick(2, 9, 0), precision: 'minute' },
          outcome: [],
          causes: [],
          refPhrases: [],
          origin: 'gm',
          visibility: { mode: 'public', knower_ids: [] },
        },
      ],
    });

    // Unmerged pre_merge world (w7) public occurrence — MUST BE FILTERED OUT!
    applyRecord(state, {
      recordId: 'rec_pre_occ',
      commitId: 'cmt_pre_occ',
      branchId: 'branch-1',
      sequence: 3,
      kind: 'world_event',
      storyTime: { lo: tick(2, 9, 30), hi: tick(2, 9, 30), precision: 'minute' },
      sourceRefs: [],
      factsSetOrUnset: [],
      eventOccurrenceIds: ['occ_pre_w7'],
      visibility: { mode: 'public', knower_ids: [] },
      summary: '霜原冰冠密约',
      evidenceKind: 'direct',
      occurrences: [
        {
          occurrenceId: 'occ_pre_w7',
          title: '霜原未至冰冠密约',
          account: '未汇流霜原议会签署了绝密冰原航路令。',
          actors: ['w_w7__warden'],
          affected: [],
          locations: ['w_w7__harbor'],
          time: { lo: tick(2, 9, 30), hi: tick(2, 9, 30), precision: 'minute' },
          outcome: [],
          causes: [],
          refPhrases: [],
          origin: 'gm',
          visibility: { mode: 'public', knower_ids: [] },
        },
      ],
    });
    state.clock = { lo: nowTick, hi: nowTick, precision: 'minute' };
    const index = new WorldIndex(loaded, state);

    const coldPulse: WorldPulse = {
      id: 'pulse_cold_w5',
      stage: 'foreshadowed',
      topicLabel: '琥珀台矿脉公告',
      entityIds: ['w_w5__warden'],
      placeIds: ['w_w5__harbor'],
      orgIds: ['w_w5__guild'],
      secretTruth: '暗线底牌不公开',
      circleScoped: null,
      publicOpen: {
        medium: '远洋商报',
        publicBasis: '琥珀台商盟公开张贴矿脉公告',
        headline: '琥珀台开放南翼琥珀矿道',
        summary: '琥珀台商盟对外宣布重新启用南翼古矿道。',
        scheduledTick: null,
      },
      createdTick: tick(2, 8, 0),
      updatedTick: tick(2, 10, 0),
      expiresTick: null,
      sourceWorldKey: 'w5',
    };

    const prePulse: WorldPulse = {
      id: 'pulse_pre_w7',
      stage: 'escalating',
      topicLabel: '霜原冻港公告',
      entityIds: ['w_w7__warden'],
      placeIds: ['w_w7__harbor'],
      orgIds: ['w_w7__guild'],
      secretTruth: '未汇流暗线',
      circleScoped: null,
      publicOpen: {
        medium: '霜原公报',
        publicBasis: '霜原议会公开张贴公告',
        headline: '未汇流霜原议会公开声明',
        summary: '霜原冻港宣布封冰。',
        scheduledTick: null,
      },
      createdTick: tick(2, 8, 0),
      updatedTick: tick(2, 10, 0),
      expiresTick: null,
      sourceWorldKey: 'w7',
    };

    const campaign = {
      branchId: 'branch-1',
      livingWorldMode: 'auto',
      nsfwMode: false,
      convergence: conv,
      livingWorld: { prefs: { followedIds: [], readIds: [], dismissedIds: [] } },
    } as unknown as CampaignData;

    const fakeEngine: VectorEngineLike = {
      campaign: () => campaign,
      livingWorldMode: () => 'auto',
      current: { index } as VectorEngineLike['current'],
      livingWorldRecallInput: () => ({
        reduced: {
          pulses: [coldPulse, prePulse],
          archivedPulses: [],
          agendas: [],
          lastTick: nowTick,
          activeBatchIds: new Set<string>(),
          revision: '1',
        },
        access: {} as any,
        prefs: { followedIds: [], readIds: [], dismissedIds: [] },
        playerId,
      }),
    };

    const vecSettings: VectorRecallSettings = {
      ...DEFAULT_VECTOR_RECALL_SETTINGS,
      enabled: true,
      presetId: 'siliconflow_qwen3_8b',
      baseUrl: 'https://api.siliconflow.cn/v1/embeddings',
      model: 'Qwen/Qwen3-Embedding-8B',
      dimensions: 8,
    };
    const store = new VectorStore({ idbFactory: null });
    const epKey = endpointKeyOf(vecSettings.baseUrl);
    const queryVec = [1, 0, 0, 0, 0, 0, 0, 0];

    // Seed identical high-similarity vectors for ALL raw whitelist items (including pre_merge items)
    // so ONLY the M27 pre_merge filter can block w7!
    const rawItems = collectVectorEligibleItems(buildVectorWhitelistInput(fakeEngine, index, playerId));
    expect(rawItems.some((x) => x.id === 'occ_cold_w5')).toBe(true);
    expect(rawItems.some((x) => x.id === 'occ_pre_w7')).toBe(true);
    expect(rawItems.some((x) => x.id === 'pulse_cold_w5')).toBe(true);
    expect(rawItems.some((x) => x.id === 'pulse_pre_w7')).toBe(true);

    for (const item of rawItems) {
      await store.putRawVector({
        textHash: item.textHash,
        endpointKey: epKey,
        model: vecSettings.model,
        raw: queryVec,
      });
    }

    const mockFetch = vi.fn(async () => new Response(
      JSON.stringify({ data: [{ index: 0, embedding: queryVec }] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    ));

    const res = await querySemanticCandidates({
      engine: fakeEngine,
      index,
      query: '远方古钟与矿道最近有什么动静？',
      player: playerId,
      settings: vecSettings,
      apiKey: ['pk', 'unit', 'vector', '12345'].join('-'),
      store,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(res.state).toBe('ok');
    const hitIds = res.hits.map((h) => h.item.id);
    // Connected cold world (w5) occurrence & pulse ARE semantically recalled!
    expect(hitIds).toContain('occ_cold_w5');
    expect(hitIds).toContain('pulse_cold_w5');
    // Unmerged pre_merge world (w7) occurrence & pulse are STRICTLY blocked!
    expect(hitIds).not.toContain('occ_pre_w7');
    expect(hitIds).not.toContain('pulse_pre_w7');

    // Also verify runStandaloneSemanticRecall output never mentions w7
    const note = await runStandaloneSemanticRecall({
      engine: fakeEngine,
      input: {
        index,
        query: '远方古钟与矿道最近有什么动静？',
        scene: [],
        player: playerId,
        signal: new AbortController().signal,
        operationId: 'op_vec_m27',
      },
      settings: vecSettings,
      apiKey: ['pk', 'unit', 'vector', '12345'].join('-'),
      store,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    expect(note).toContain('琥珀台');
    expect(note).not.toContain('霜原');
  });

  it('maintains 100% zero stateHash drift on single-world campaigns', async () => {
    const soloPackText = JSON.stringify(makeRealmPack({ packId: 'solo_drift', title: '静海港' }));

    const runSolo = async () => {
      const { engine, host, model } = makeEngine();
      await engine.bind(soloPackText, { startTick: tick(1, 8, 0), mode: 'new' });
      await engine.reconcile('init', { allowModel: true });
      expect(engine.crossWorldRipples()).toEqual([]);
      expect(engine.worldScheduleAt().isMultiWorld).toBe(false);

      model.draft('静海港的晨雾缓缓散去。[SOLO_1]');
      model.on('evaluate', (inp) => String(inp.candidate).includes('[SOLO_1]'), {
        scene_end: at(1, 9, 0),
        occurrences: [occ('o_solo_1', '晨雾散去', '港口恢复通航', { actors: ['warden'], locations: ['harbor'], time: at(1, 8, 30) })],
        transitions: [{ op: 'set', entity_id: 'guild', predicate: 'active', value: true, quote: '港口恢复通航', occurrence_ref: 'o_solo_1' }],
      });
      host.addUser('我走到防波堤尽头。');
      expect(await engine.runOperation('normal')).toBe(true);
      expect(engine.crossWorldRipples()).toEqual([]);
      return stateHash(engine.current!.replay.state);
    };

    const hashA = await runSolo();
    const hashB = await runSolo();
    expect(hashA).toBe(hashB);
    expect(hashA).toMatch(/^[0-9a-f]{64}$/);
  });
});
