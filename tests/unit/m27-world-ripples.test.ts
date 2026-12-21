import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WORLD_COLORS,
  MAX_CONVERGENCE_WORLDS,
  areWorldsConnectedAt,
  classifyImpactRadius,
  collectRippleExposedHardAnchors,
  evaluateWorldConnectivity,
  findHighPerceptionSensors,
  isWorldPreMergeAt,
  propagateCrossWorldRipples,
  validatePackText,
  weaveWorldPacks,
  type CanonPack,
  type ConvergenceConfig,
  type ConvergenceLink,
  type CrossWorldRipple,
  type LedgerRecord,
  type LoadedPack,
  type PackEntity,
  type PackEvent,
  type WeaveWorldInput,
} from '../../src/core';
import { applyRecord, emptyState } from '../../src/core/domain/reducer';
import { D, tick } from './fake';

// -------------------------------------------------------------------------------------------------
// Original Fictional World Fixtures (100% schema-valid, zero copyrighted names)

function makeFictionalPack(opts: {
  packId: string;
  title: string;
  language?: string;
  startDay?: number;
  endDay?: number;
  extraEntities?: PackEntity[];
  extraFacts?: CanonPack['initial_state']['facts'];
  extraEvents?: PackEvent[];
  withHighOrderOrg?: boolean;
  withPerceiver?: boolean;
  extraHardAnchors?: number;
}): CanonPack {
  const startDay = opts.startDay ?? 0;
  const endDay = opts.endDay ?? 12;
  const srcId = 'src_chronicle';

  const entities: PackEntity[] = [
    {
      id: 'realm',
      name: `${opts.title} 界域`,
      aliases: [],
      kind: 'world',
      static_description: `The realm of ${opts.title}.`,
      source_refs: [srcId],
    },
    {
      id: 'citadel',
      name: `${opts.title} 主城`,
      aliases: [],
      kind: 'place',
      static_description: `Central harbor and plaza of ${opts.title}.`,
      source_refs: [srcId],
    },
    {
      id: 'outpost',
      name: `${opts.title} 外哨`,
      aliases: [],
      kind: 'place',
      static_description: `Border watchtower of ${opts.title}.`,
      source_refs: [srcId],
    },
    {
      id: 'anchor_ward',
      name: `${opts.title} 渡口守望者`,
      aliases: [],
      kind: 'person',
      static_description: `Bridge keeper stationed near the crossing of ${opts.title}.`,
      source_refs: [srcId],
    },
    {
      id: 'warden',
      name: `${opts.title} 执政官`,
      aliases: [],
      kind: 'person',
      static_description: `Civic leader of ${opts.title}.`,
      source_refs: [srcId],
    },
    {
      id: 'artisan',
      name: `${opts.title} 匠师`,
      aliases: [],
      kind: 'person',
      static_description: `An ordinary lantern maker in ${opts.title}.`,
      source_refs: [srcId],
    },
    {
      id: 'small_guild',
      name: `${opts.title} 柴火作坊`,
      aliases: [],
      kind: 'organization',
      static_description: `A modest neighborhood workshop in ${opts.title}.`,
      source_refs: [srcId],
    },
  ];

  if (opts.withPerceiver) {
    entities.push({
      id: 'oracle_seer',
      name: `${opts.title} 观星师`,
      aliases: [],
      kind: 'person',
      static_description: `A quiet seer who senses distant anomalies across ${opts.title}.`,
      source_refs: [srcId],
      aspects: {
        nature: [
          {
            from_event: null,
            habits: 'Keeps a bronze astrolabe beside the window.',
            uses: 'Traces atmospheric tremors and hidden currents.',
            others: 'Often pauses mid-sentence when distant tremors arrive.',
            limits: 'Only senses disturbances, never full conversations.',
            perceives: {
              kinds: ['hidden', 'whereabouts'],
              how: 'Feels resonances through celestial charts and brass needles.',
            },
          },
        ],
      },
    });
  }

  if (opts.withHighOrderOrg) {
    entities.push({
      id: 'star_observatory',
      name: `${opts.title} 星象观测议会`,
      aliases: [],
      kind: 'organization',
      static_description: `High observatory council monitoring realm-wide currents in ${opts.title}.`,
      source_refs: [srcId],
    });
  }

  if (opts.extraEntities?.length) {
    entities.push(...opts.extraEntities);
  }

  const facts: CanonPack['initial_state']['facts'] = [
    { fact: { entity_id: 'realm', predicate: 'exists', value: true }, source_refs: [srcId], note: '' },
    { fact: { entity_id: 'citadel', predicate: 'exists', value: true }, source_refs: [srcId], note: '' },
    { fact: { entity_id: 'outpost', predicate: 'exists', value: true }, source_refs: [srcId], note: '' },
    { fact: { entity_id: 'anchor_ward', predicate: 'alive', value: true }, source_refs: [srcId], note: '' },
    { fact: { entity_id: 'warden', predicate: 'alive', value: true }, source_refs: [srcId], note: '' },
    { fact: { entity_id: 'artisan', predicate: 'alive', value: true }, source_refs: [srcId], note: '' },
    { fact: { entity_id: 'small_guild', predicate: 'exists', value: true }, source_refs: [srcId], note: '' },
    { fact: { entity_id: 'small_guild', predicate: 'leader', value: 'artisan' }, source_refs: [srcId], note: '' },
    { fact: { entity_id: 'small_guild', predicate: 'members', value: ['artisan'] }, source_refs: [srcId], note: '' },
    ...(opts.withPerceiver
      ? [{ fact: { entity_id: 'oracle_seer', predicate: 'alive', value: true }, source_refs: [srcId], note: '' }]
      : []),
    ...(opts.withHighOrderOrg
      ? [
          { fact: { entity_id: 'star_observatory', predicate: 'exists', value: true }, source_refs: [srcId], note: '' },
          { fact: { entity_id: 'star_observatory', predicate: 'leader', value: 'warden' }, source_refs: [srcId], note: '' },
          {
            fact: {
              entity_id: 'star_observatory',
              predicate: 'members',
              value: opts.withPerceiver ? ['warden', 'anchor_ward', 'oracle_seer'] : ['warden', 'anchor_ward'],
            },
            source_refs: [srcId],
            note: '',
          },
        ]
      : []),
    ...(opts.extraFacts || []),
  ];

  const events: PackEvent[] = [
    {
      id: 'ev_dawn_bell',
      title: `${opts.title} 晨钟`,
      summary: '晨钟在城楼响起，港口恢复日常秩序。',
      classification: 'FREE',
      required_description: null,
      when: {
        earliest: D(startDay, 6, 0),
        latest: D(startDay, 6, 0),
        precision: 'minute',
        label: `Day ${startDay} 06:00`,
        basis: 'editorial',
        notes: '',
      },
      entity_ids: ['warden', 'artisan'],
      location_ids: ['citadel'],
      arc_id: 'arc_main',
      canonical_preconditions: { all: [{ fact: { entity_id: 'realm', predicate: 'exists', value: true } }] },
      outcomes: [],
      canonical_effects: [],
      visibility: { mode: 'public', knower_ids: [] },
      participation: { offer: 'when_relevant', hook: 'Hear the morning bell.' },
      source_refs: [srcId],
      author_note: '',
    },
  ];

  const extraHard = opts.extraHardAnchors ?? 0;
  for (let i = 1; i <= extraHard; i++) {
    events.push({
      id: `ev_hard_treaty_${i}`,
      title: `${opts.title} 联盟盟约仪式 #${i}`,
      summary: `${opts.title} 的核心观测与航路盟约将在主城签署。`,
      classification: 'HARD',
      required_description: `在主城正式完成第 ${i} 号盟约签署。`,
      when: {
        earliest: D(startDay + 6 + i, 10, 0),
        latest: D(startDay + 6 + i, 12, 0),
        precision: 'range',
        label: `Day ${startDay + 6 + i}`,
        basis: 'editorial',
        notes: '',
      },
      entity_ids: [
        'anchor_ward',
        'warden',
        ...(opts.withHighOrderOrg ? ['star_observatory'] : ['small_guild']),
        ...(opts.withPerceiver ? ['oracle_seer'] : []),
      ],
      location_ids: ['citadel'],
      arc_id: 'arc_main',
      canonical_preconditions: { all: [{ fact: { entity_id: 'realm', predicate: 'exists', value: true } }] },
      outcomes: [{ entity_id: 'small_guild', predicate: 'active', value: true }],
      canonical_effects: [{ op: 'set', fact: { entity_id: 'small_guild', predicate: 'active', value: true }, until: 'lasting' }],
      visibility: { mode: 'public', knower_ids: [] },
      participation: { offer: 'when_relevant', hook: `Attend treaty #${i}.` },
      source_refs: [srcId],
      author_note: '',
    });
  }

  if (opts.extraEvents?.length) {
    events.push(...opts.extraEvents);
  }

  const pack: CanonPack = {
    schema_version: '2.0.0',
    pack_id: opts.packId,
    pack_version: '1.0.0',
    title: opts.title,
    language: opts.language ?? 'zh-CN',
    description: `Original synthetic test realm ${opts.title}.`,
    calendar: {
      system: 'relative_day',
      origin_label: '2026-05-01',
      day_length_minutes: 1440,
      time_zone_label: `${opts.title} 标准时`,
      notes: '',
    },
    coverage: {
      start: D(startDay, 5, 0),
      end: D(endDay, 22, 0),
      notes: '',
    },
    sources: [
      { id: srcId, title: `${opts.title} 纪年`, locator: `synthetic/${opts.packId}`, kind: 'example', notes: '' },
    ],
    predicates: [
      { id: 'exists', description: 'Entity exists.', value_type: 'boolean' },
      { id: 'alive', description: 'Person is alive.', value_type: 'boolean' },
      { id: 'active', description: 'Initiative is active.', value_type: 'boolean' },
      { id: 'status', description: 'Entity status text.', value_type: 'string' },
      { id: 'leader', description: 'Organization leader.', value_type: 'entity_ref' },
      { id: 'members', description: 'Organization members.', value_type: 'entity_set' },
    ],
    entities,
    initial_state: { at: D(startDay, 5, 0), facts },
    arcs: [
      {
        id: 'arc_main',
        title: `${opts.title} 主线`,
        summary: 'Synthetic main arc.',
        event_ids: events.map((e) => e.id),
      },
    ],
    events,
    edges: [],
    combat: { none: 'Peaceful chronicles for ripple topology verification.' },
  };

  const check = validatePackText(JSON.stringify(pack));
  if (!check.ok) {
    throw new Error(`Fixture ${opts.packId} invalid: ${JSON.stringify(check.errors)}`);
  }
  return pack;
}

let seqCounter = 1;
function appendWorldOccurrence(
  state: ReturnType<typeof emptyState>,
  opts: {
    occurrenceId: string;
    recordId?: string;
    title: string;
    account: string;
    atTick: number;
    actors?: string[];
    affected?: string[];
    locations?: string[];
    packEventId?: string;
    visibility?: 'public' | 'restricted' | 'secret';
    factsSetOrUnset?: LedgerRecord['factsSetOrUnset'];
    orgGrowth?: LedgerRecord['orgGrowth'];
  },
) {
  const seq = seqCounter++;
  const recId = opts.recordId ?? `rec_${seq}`;
  const rec: LedgerRecord = {
    recordId: recId,
    commitId: `cmt_${seq}`,
    branchId: 'branch-1',
    sequence: seq,
    kind: 'world_event',
    storyTime: { lo: opts.atTick, hi: opts.atTick, precision: 'minute' },
    sourceRefs: [],
    factsSetOrUnset: opts.factsSetOrUnset || [],
    eventOccurrenceIds: [opts.occurrenceId],
    visibility: { mode: opts.visibility ?? 'public', knower_ids: [] },
    summary: opts.title,
    evidenceKind: 'direct',
    ...(opts.orgGrowth ? { orgGrowth: opts.orgGrowth } : {}),
    occurrences: [
      {
        occurrenceId: opts.occurrenceId,
        ...(opts.packEventId ? { packEventId: opts.packEventId } : {}),
        title: opts.title,
        account: opts.account,
        actors: opts.actors || [],
        affected: opts.affected || [],
        locations: opts.locations || [],
        time: { lo: opts.atTick, hi: opts.atTick, precision: 'minute' },
        outcome: opts.factsSetOrUnset || [],
        causes: [],
        refPhrases: [],
        origin: 'gm',
        visibility: { mode: opts.visibility ?? 'public', knower_ids: [] },
      },
    ],
  };
  applyRecord(state, rec);
  return rec;
}

// -------------------------------------------------------------------------------------------------
// 1. 8-World Constants & weaveWorldPacks Boundary

describe('M27 8-world constants and weaveWorldPacks limit', () => {
  it('enforces MAX_CONVERGENCE_WORLDS === 8 and DEFAULT_WORLD_COLORS.length === 8', () => {
    expect(MAX_CONVERGENCE_WORLDS).toBe(8);
    expect(DEFAULT_WORLD_COLORS).toHaveLength(8);
    expect(new Set(DEFAULT_WORLD_COLORS).size).toBe(8);
    for (const hex of DEFAULT_WORLD_COLORS) {
      expect(hex).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
  });

  it('weaves 8 worlds cleanly (ok: true, validatePackText 0 errors) and rejects 9 worlds (ok: false)', () => {
    const worldSpecs = [
      { key: 'main', title: '青穹港', isPrimary: true },
      { key: 'sand', title: '赤砂盟', isPrimary: false },
      { key: 'rift', title: '潮汐谷', isPrimary: false },
      { key: 'frost', title: '霜原议', isPrimary: false },
      { key: 'spire', title: '铁塔城', isPrimary: false },
      { key: 'vale', title: '提灯谷', isPrimary: false },
      { key: 'mesa', title: '琥珀台', isPrimary: false },
      { key: 'opal', title: '玉髓盆', isPrimary: false },
    ];

    const inputs8: WeaveWorldInput[] = worldSpecs.map((w) => ({
      worldKey: w.key,
      isPrimary: w.isPrimary,
      label: w.title,
      pack: makeFictionalPack({ packId: `pack_${w.key}`, title: w.title }),
    }));

    const links8: ConvergenceLink[] = [
      { id: 'l_sand', kind: 'full_merge', fromWorldKey: 'main', toWorldKey: 'sand', timing: 'present', atTick: tick(1, 10, 0) },
      { id: 'l_rift', kind: 'bridge_portal', fromWorldKey: 'main', toWorldKey: 'rift', timing: 'present', atTick: tick(1, 12, 0) },
      { id: 'l_frost', kind: 'high_tier_leak', fromWorldKey: 'main', toWorldKey: 'frost', timing: 'present', atTick: tick(2, 8, 0) },
      { id: 'l_spire', kind: 'full_merge', fromWorldKey: 'main', toWorldKey: 'spire', timing: 'future', atTick: tick(4, 12, 0), omenSpanMinutes: 360 },
      { id: 'l_vale', kind: 'bridge_portal', fromWorldKey: 'main', toWorldKey: 'vale', timing: 'present', atTick: tick(1, 14, 0) },
      { id: 'l_mesa', kind: 'high_tier_leak', fromWorldKey: 'main', toWorldKey: 'mesa', timing: 'present', atTick: tick(2, 16, 0) },
      { id: 'l_opal', kind: 'bridge_portal', fromWorldKey: 'main', toWorldKey: 'opal', timing: 'future', atTick: tick(5, 10, 0) },
    ];

    const res8 = weaveWorldPacks(inputs8, links8);
    expect(res8.ok).toBe(true);
    expect(res8.errors).toEqual([]);
    expect(res8.config?.worlds).toHaveLength(8);
    expect(res8.packText).toBeTruthy();

    const validated = validatePackText(res8.packText!);
    expect(validated.ok).toBe(true);
    expect(validated.errors).toEqual([]);

    // 9th world must be rejected cleanly
    const inputs9: WeaveWorldInput[] = [
      ...inputs8,
      {
        worldKey: 'ninth',
        isPrimary: false,
        label: '第九界',
        pack: makeFictionalPack({ packId: 'pack_ninth', title: '第九界' }),
      },
    ];
    const res9 = weaveWorldPacks(inputs9, links8);
    expect(res9.ok).toBe(false);
    expect(res9.errors.some((e) => e.path === '/worlds' && /1 to 8/.test(e.message))).toBe(true);
  });
});

// -------------------------------------------------------------------------------------------------
// 2. Connectivity Graph, Strict Pre-Merge Omen Window, Two-Hop & Split

describe('M27 evaluateWorldConnectivity, isWorldPreMergeAt, and areWorldsConnectedAt', () => {
  const mergeTick = tick(3, 12, 0);
  const omenSpan = 360; // 6 hours before mergeTick
  const splitTick = tick(5, 18, 0);

  const convergence: ConvergenceConfig = {
    version: 1,
    worlds: [
      { worldKey: 'main', isPrimary: true, label: '主世界', packId: 'p_main', packVersion: '1.0.0', colorHex: DEFAULT_WORLD_COLORS[0], calendarAlign: { mode: 'same_origin' }, offsetMinutes: 0 },
      { worldKey: 'sand', isPrimary: false, label: '赤砂盟', packId: 'p_sand', packVersion: '1.0.0', colorHex: DEFAULT_WORLD_COLORS[1], calendarAlign: { mode: 'same_origin' }, offsetMinutes: 0, splitAtTick: splitTick },
      { worldKey: 'portal', isPrimary: false, label: '雾桥域', packId: 'p_portal', packVersion: '1.0.0', colorHex: DEFAULT_WORLD_COLORS[2], calendarAlign: { mode: 'same_origin' }, offsetMinutes: 0 },
      { worldKey: 'veil', isPrimary: false, label: '高穹幕', packId: 'p_veil', packVersion: '1.0.0', colorHex: DEFAULT_WORLD_COLORS[3], calendarAlign: { mode: 'same_origin' }, offsetMinutes: 0 },
      { worldKey: 'future', isPrimary: false, label: '未至霜原', packId: 'p_future', packVersion: '1.0.0', colorHex: DEFAULT_WORLD_COLORS[4], calendarAlign: { mode: 'same_origin' }, offsetMinutes: 0 },
      { worldKey: 'island', isPrimary: false, label: '孤岛域', packId: 'p_island', packVersion: '1.0.0', colorHex: DEFAULT_WORLD_COLORS[5], calendarAlign: { mode: 'same_origin' }, offsetMinutes: 0 },
    ],
    links: [
      { id: 'l_sand', kind: 'full_merge', fromWorldKey: 'main', toWorldKey: 'sand', timing: 'present', atTick: tick(1, 8, 0) },
      { id: 'l_portal', kind: 'bridge_portal', fromWorldKey: 'main', toWorldKey: 'portal', timing: 'present', atTick: tick(1, 10, 0) },
      { id: 'l_veil', kind: 'high_tier_leak', fromWorldKey: 'main', toWorldKey: 'veil', timing: 'present', atTick: tick(1, 12, 0) },
      { id: 'l_future', kind: 'full_merge', fromWorldKey: 'main', toWorldKey: 'future', timing: 'future', atTick: mergeTick, omenSpanMinutes: omenSpan },
    ],
  };

  it('strictly keeps isWorldPreMergeAt === true throughout the entire omen window [atTick - omenSpan, atTick)', () => {
    // Well before omen window
    expect(isWorldPreMergeAt(convergence, 'future', mergeTick - omenSpan - 60)).toBe(true);
    // Exact start of omen window
    expect(isWorldPreMergeAt(convergence, 'future', mergeTick - omenSpan)).toBe(true);
    // Midpoint of omen window
    expect(isWorldPreMergeAt(convergence, 'future', mergeTick - omenSpan / 2)).toBe(true);
    // 1 minute before mergeTick — zero early leak!
    expect(isWorldPreMergeAt(convergence, 'future', mergeTick - 1)).toBe(true);

    // Exact mergeTick -> now merged!
    expect(isWorldPreMergeAt(convergence, 'future', mergeTick)).toBe(false);
    expect(isWorldPreMergeAt(convergence, 'future', mergeTick + 60)).toBe(false);

    // Primary, synthetic 'cross', and single-world are never pre_merge
    expect(isWorldPreMergeAt(convergence, 'main', 0)).toBe(false);
    expect(isWorldPreMergeAt(convergence, 'cross', 0)).toBe(false);
    expect(isWorldPreMergeAt(null, 'future', 0)).toBe(false);

    // Unlinked secondary world remains pre_merge
    expect(isWorldPreMergeAt(convergence, 'island', tick(10, 0, 0))).toBe(true);
  });

  it('evaluates connectivity states across pre-merge, live connected, and post-split ticks', () => {
    // Inside future's omen window, before sand splits
    const beforeSplit = evaluateWorldConnectivity(convergence, mergeTick - 10);
    expect(beforeSplit.get('main')?.connectedToPrimary).toBe(true);
    expect(beforeSplit.get('sand')).toMatchObject({
      connectedToPrimary: true,
      connectTick: tick(1, 8, 0),
      isPreMerge: false,
      isSplit: false,
      activeLinkKinds: ['full_merge'],
    });
    expect(beforeSplit.get('future')).toMatchObject({
      connectedToPrimary: false,
      connectTick: mergeTick,
      isPreMerge: true,
      isSplit: false,
      activeLinkKinds: [],
    });

    // At and after splitTick, sand flips to isSplit: true and connectedToPrimary: false
    const afterSplit = evaluateWorldConnectivity(convergence, splitTick);
    expect(afterSplit.get('sand')).toMatchObject({
      connectedToPrimary: false,
      isPreMerge: false,
      isSplit: true,
      splitAtTick: splitTick,
      activeLinkKinds: [],
    });
    expect(afterSplit.get('future')?.connectedToPrimary).toBe(true);
    expect(afterSplit.get('future')?.isPreMerge).toBe(false);
  });

  it('resolves direct links, 2-hop via primary hub with stricter link kind, pre_merge, split, and edge reasons', () => {
    const tLive = tick(2, 0, 0);

    // Direct connection main <-> sand
    const direct = areWorldsConnectedAt(convergence, 'main', 'sand', tLive);
    expect(direct.connected).toBe(true);
    expect(direct.viaHub).toBe(false);
    expect(direct.effectiveKind).toBe('full_merge');

    // 2-hop via primary hub: sand (full_merge) <-> main <-> portal (bridge_portal) => stricter is bridge_portal
    const twoHopPortal = areWorldsConnectedAt(convergence, 'sand', 'portal', tLive);
    expect(twoHopPortal.connected).toBe(true);
    expect(twoHopPortal.viaHub).toBe(true);
    expect(twoHopPortal.effectiveKind).toBe('bridge_portal');

    // 2-hop via primary hub: sand (full_merge) <-> main <-> veil (high_tier_leak) => stricter is high_tier_leak
    const twoHopLeak = areWorldsConnectedAt(convergence, 'sand', 'veil', tLive);
    expect(twoHopLeak.connected).toBe(true);
    expect(twoHopLeak.viaHub).toBe(true);
    expect(twoHopLeak.effectiveKind).toBe('high_tier_leak');

    // Pre-merge during omen window
    const pre = areWorldsConnectedAt(convergence, 'main', 'future', mergeTick - 1);
    expect(pre).toEqual({ connected: false, reason: 'pre_merge' });

    // Split after splitTick (both direct and 2-hop return reason: 'split')
    expect(areWorldsConnectedAt(convergence, 'main', 'sand', splitTick)).toEqual({ connected: false, reason: 'split' });
    expect(areWorldsConnectedAt(convergence, 'sand', 'portal', splitTick + 60)).toEqual({ connected: false, reason: 'split' });

    // Boundary cases
    expect(areWorldsConnectedAt(null, 'main', 'sand', tLive)).toEqual({ connected: false, reason: 'no_convergence' });
    expect(areWorldsConnectedAt(convergence, 'main', 'main', tLive)).toEqual({ connected: false, reason: 'same_world' });
    expect(areWorldsConnectedAt(convergence, 'main', 'island', tLive)).toEqual({ connected: false, reason: 'no_link' });
  });
});

// -------------------------------------------------------------------------------------------------
// 3. classifyImpactRadius Multi-Signal Classification

describe('M27 classifyImpactRadius structural, bilingual, and secrecy guard signals', () => {
  function setupWorldWithLargeOrg() {
    const members = Array.from({ length: 8 }, (_, i) => `member_${i + 1}`);
    const extraEntities: PackEntity[] = [
      ...members.map((id, i) => ({
        id,
        name: `议员_${i + 1}`,
        aliases: [],
        kind: 'person' as const,
        static_description: 'Council member.',
        source_refs: ['src_chronicle'],
      })),
      {
        id: 'grand_league',
        name: '跨洋贸易联合会',
        aliases: [],
        kind: 'organization',
        static_description: 'A continental merchant federation.',
        source_refs: ['src_chronicle'],
      },
    ];
    const extraFacts: CanonPack['initial_state']['facts'] = [
      ...members.map((id) => ({ fact: { entity_id: id, predicate: 'alive', value: true }, source_refs: ['src_chronicle'], note: '' })),
      { fact: { entity_id: 'grand_league', predicate: 'exists', value: true }, source_refs: ['src_chronicle'], note: '' },
      { fact: { entity_id: 'grand_league', predicate: 'leader', value: 'warden' }, source_refs: ['src_chronicle'], note: '' },
      { fact: { entity_id: 'grand_league', predicate: 'members', value: members }, source_refs: ['src_chronicle'], note: '' },
    ];
    const packRaw = makeFictionalPack({ packId: 'impact_test', title: '青穹港', extraEntities, extraFacts });
    const loaded = validatePackText(JSON.stringify(packRaw)).loaded!;
    const state = emptyState(loaded);
    state.clock = { lo: tick(2, 10, 0), hi: tick(2, 10, 0), precision: 'minute' };
    return { pack: loaded, state };
  }

  it('classifies structural signals: HARD+public -> regional; HARD+public + large org / terminal dissolution -> global', () => {
    const { pack, state } = setupWorldWithLargeOrg();

    // Ordinary local scene
    const localRes = classifyImpactRadius(pack, state, {
      id: 'occ_tea',
      title: '午后茶会',
      summary: '两人在巷口小馆喝了一壶茶并交换普通近况。',
      classification: 'FREE',
      visibilityMode: 'public',
      actors: ['artisan'],
      locations: ['citadel'],
    });
    expect(localRes.radius).toBe('local');
    expect(localRes.score).toBeLessThan(3);

    // Structural signal #1: HARD + public (+3) -> regional without needing any magnitude keyword
    const hardPublic = classifyImpactRadius(pack, state, {
      id: 'ev_hard_only',
      title: '港务章程定稿',
      summary: '书吏当众签下新的普通港务日程表。',
      classification: 'HARD',
      visibilityMode: 'public',
      actors: ['artisan'],
      locations: ['citadel'],
    });
    expect(hardPublic.radius).toBe('regional');
    expect(hardPublic.score).toBe(3);

    // Structural signal #2: HARD + public (+3) + continental/large org (+3) -> global (score >= 6)
    const hardLargeOrg = classifyImpactRadius(pack, state, {
      id: 'ev_hard_org',
      title: '联合会重大改组',
      summary: '联合会各分会同时调整全部章程与航运配额。',
      classification: 'HARD',
      visibilityMode: 'public',
      actors: ['grand_league'],
      locations: ['citadel'],
    });
    expect(hardLargeOrg.radius).toBe('global');
    expect(hardLargeOrg.score).toBeGreaterThanOrEqual(6);

    // Structural signal #3: terminal org dissolution (+4) + large org (+3) -> global even without magnitude keywords
    const recDissolve = appendWorldOccurrence(state, {
      occurrenceId: 'occ_dissolve',
      title: '联合会正式闭幕',
      account: '全体代表交还印信后各奔东西。',
      atTick: tick(2, 10, 0),
      actors: ['grand_league'],
      locations: ['citadel'],
      orgGrowth: [{ orgId: 'grand_league', mode: 'dissolve', source: 'living_world', note: 'dissolved' }],
    });
    const dissolveRes = classifyImpactRadius(pack, state, {
      id: 'occ_dissolve',
      title: '联合会正式闭幕',
      summary: '全体代表交还印信后各奔东西。',
      visibilityMode: 'public',
      actors: ['grand_league'],
      locations: ['citadel'],
      recordId: recDissolve.recordId,
    });
    expect(dissolveRes.radius).toBe('global');
    expect(dissolveRes.score).toBeGreaterThanOrEqual(6);

    // Structural signal #4: terminal place/world destruction (+4) + HARD public (+3) -> global
    const recDestroy = appendWorldOccurrence(state, {
      occurrenceId: 'occ_citadel_gone',
      title: '主城沉没',
      account: '港湾地基彻底消失在海面之下。',
      atTick: tick(2, 10, 0),
      locations: ['citadel'],
      factsSetOrUnset: [{ op: 'set', entity_id: 'citadel', predicate: 'exists', value: false }],
    });
    const destroyRes = classifyImpactRadius(pack, state, {
      id: 'occ_citadel_gone',
      title: '主城沉没',
      summary: '港湾地基彻底消失在海面之下。',
      classification: 'HARD',
      visibilityMode: 'public',
      locations: ['citadel'],
      recordId: recDestroy.recordId,
    });
    expect(destroyRes.radius).toBe('global');
    expect(destroyRes.score).toBeGreaterThanOrEqual(7);
  });

  it('recognizes bilingual cross-genre magnitude vocabulary and clamps secret non-cataclysm events back to local', () => {
    const { pack, state } = setupWorldWithLargeOrg();

    // Chinese & English global terms
    expect(classifyImpactRadius(pack, state, {
      id: 'occ_zh_global',
      title: '天崩地裂与界域崩塌',
      summary: '整片大陆的天穹裂开，大灾变席卷全境。',
      visibilityMode: 'public',
    }).radius).toBe('global');

    expect(classifyImpactRadius(pack, state, {
      id: 'occ_en_global',
      title: 'Continental Cataclysm',
      summary: 'A sudden dimensional rift triggers a nationwide emergency across the realm.',
      visibilityMode: 'public',
    }).radius).toBe('global');

    // Chinese & English regional terms
    expect(classifyImpactRadius(pack, state, {
      id: 'occ_zh_regional',
      title: '港口全城戒严',
      summary: '守备队宣布封城与紧急状态。',
      visibilityMode: 'public',
    }).radius).toBe('regional');

    expect(classifyImpactRadius(pack, state, {
      id: 'occ_en_regional',
      title: 'Harbor Martial Law',
      summary: 'A citywide lockdown and blockade halt maritime traffic.',
      visibilityMode: 'public',
    }).radius).toBe('regional');

    // Secret event WITHOUT physical cataclysm (even with HARD + large org + political global word) -> clamped to local!
    const secretPolitical = classifyImpactRadius(pack, state, {
      id: 'occ_secret_plot',
      title: '密室密议政权更迭',
      summary: 'Secret regime collapse plan discussed silently behind locked doors.',
      classification: 'HARD',
      visibilityMode: 'secret',
      actors: ['grand_league'],
      locations: ['citadel'],
    });
    expect(secretPolitical.radius).toBe('local');
    expect(secretPolitical.basis).toContain('私密事件且无物理巨变');

    // Secret event WITH undeniable physical cataclysm -> NOT clamped back to local
    const secretCataclysm = classifyImpactRadius(pack, state, {
      id: 'occ_secret_boom',
      title: '地下试爆引发时空裂隙',
      summary: 'A concealed nuclear detonation tears open a dimensional breach.',
      visibilityMode: 'secret',
      locations: ['citadel'],
    });
    expect(secretCataclysm.radius).toBe('global');
  });
});

// -------------------------------------------------------------------------------------------------
// 4. findHighPerceptionSensors Priority & Strict high_tier_leak Gate

describe('M27 findHighPerceptionSensors priority and high_tier_leak strict gating', () => {
  it('ranks link anchors > aspectReader perceivers > high-order organizations, and returns [] for high_tier_leak with no high-perception window', () => {
    const pMain = makeFictionalPack({ packId: 'p_main', title: '青穹港' });
    const pRich = makeFictionalPack({ packId: 'p_rich', title: '观星界', withPerceiver: true, withHighOrderOrg: true });
    const pPlain = makeFictionalPack({ packId: 'p_plain', title: '平庸村', withPerceiver: false, withHighOrderOrg: false });

    const linkRich: ConvergenceLink = {
      id: 'link_rich',
      kind: 'high_tier_leak',
      fromWorldKey: 'main',
      toWorldKey: 'rich',
      timing: 'present',
      atTick: tick(1, 8, 0),
      anchors: [{ worldKey: 'rich', entityId: 'w_rich__anchor_ward', label: '星门守望者' }],
    };
    const linkPlainLeak: ConvergenceLink = {
      id: 'link_plain_leak',
      kind: 'high_tier_leak',
      fromWorldKey: 'main',
      toWorldKey: 'plain',
      timing: 'present',
      atTick: tick(1, 8, 0),
    };
    const linkPlainMerge: ConvergenceLink = {
      id: 'link_plain_merge',
      kind: 'full_merge',
      fromWorldKey: 'main',
      toWorldKey: 'plain',
      timing: 'present',
      atTick: tick(1, 8, 0),
    };

    const woven = weaveWorldPacks(
      [
        { worldKey: 'main', isPrimary: true, label: '青穹港', pack: pMain },
        { worldKey: 'rich', isPrimary: false, label: '观星界', pack: pRich },
        { worldKey: 'plain', isPrimary: false, label: '平庸村', pack: pPlain },
      ],
      [linkRich, linkPlainLeak],
    );
    expect(woven.ok).toBe(true);
    const loaded = woven.loaded!;
    const state = emptyState(loaded);
    const conv = woven.config!;

    // Priority order in rich world: anchor (100) > aspectReader perceiver (80+) > high-order observatory org (60+)
    const ranked = findHighPerceptionSensors(loaded, state, 'rich', conv, tick(2, 0, 0), linkRich, 3);
    expect(ranked.map((s) => s.entityId)).toEqual([
      'w_rich__anchor_ward',
      'w_rich__oracle_seer',
      'w_rich__star_observatory',
    ]);
    expect(ranked[0].reason).toContain('跨界锚点');
    expect(ranked[1].reason).toContain('高感知者');
    expect(ranked[2].reason).toContain('高阶观测/枢纽机构');

    // Plain world under high_tier_leak (no anchors, no perceiver, no high-order/large org) -> strictly empty []
    const leakEmpty = findHighPerceptionSensors(loaded, state, 'plain', conv, tick(2, 0, 0), linkPlainLeak, 3);
    expect(leakEmpty).toEqual([]);

    // Same plain world under full_merge falls back gracefully to civic guild / landmark
    const mergeFallback = findHighPerceptionSensors(loaded, state, 'plain', conv, tick(2, 0, 0), linkPlainMerge, 3);
    expect(mergeFallback.length).toBeGreaterThan(0);
    expect(mergeFallback[0].entityId).toBe('w_plain__small_guild');
  });
});

// -------------------------------------------------------------------------------------------------
// 5. propagateCrossWorldRipples Full Topology Matrix & collectRippleExposedHardAnchors

describe('M27 propagateCrossWorldRipples topology matrix, split heritage, and exposed HARD anchors', () => {
  function buildTopologyFixture(opts?: { splitFullAt?: number }) {
    const pMain = makeFictionalPack({ packId: 'p_main', title: '青穹港', withHighOrderOrg: true });
    const pMerge = makeFictionalPack({ packId: 'p_merge', title: '赤砂盟', withHighOrderOrg: true, extraHardAnchors: 3 });
    const pPortal = makeFictionalPack({ packId: 'p_portal', title: '雾桥域', withHighOrderOrg: true, extraHardAnchors: 3 });
    const pLeak = makeFictionalPack({ packId: 'p_leak', title: '潮汐谷', withPerceiver: true, withHighOrderOrg: true, extraHardAnchors: 2 });
    const pPlainLeak = makeFictionalPack({ packId: 'p_pleak', title: '静默村', withPerceiver: false, withHighOrderOrg: false });
    const pFuture = makeFictionalPack({ packId: 'p_future', title: '未至霜原', withHighOrderOrg: true, extraHardAnchors: 2 });

    const mergeConnect = tick(1, 8, 0);
    const futureConnect = tick(4, 12, 0);
    const futureOmen = 360;

    const links: ConvergenceLink[] = [
      {
        id: 'l_merge',
        kind: 'full_merge',
        fromWorldKey: 'main',
        toWorldKey: 'merge',
        timing: 'present',
        atTick: mergeConnect,
        anchors: [
          { worldKey: 'main', entityId: 'anchor_ward', label: '主世界渡口锚' },
          { worldKey: 'merge', entityId: 'w_merge__anchor_ward', label: '赤砂渡口锚' },
        ],
      },
      {
        id: 'l_portal',
        kind: 'bridge_portal',
        fromWorldKey: 'main',
        toWorldKey: 'portal',
        timing: 'present',
        atTick: mergeConnect,
        anchors: [
          { worldKey: 'main', entityId: 'anchor_ward', label: '雾桥主锚' },
          { worldKey: 'portal', entityId: 'w_portal__anchor_ward', label: '雾桥副锚' },
        ],
      },
      {
        id: 'l_leak',
        kind: 'high_tier_leak',
        fromWorldKey: 'main',
        toWorldKey: 'leak',
        timing: 'present',
        atTick: mergeConnect,
      },
      {
        id: 'l_pleak',
        kind: 'high_tier_leak',
        fromWorldKey: 'main',
        toWorldKey: 'pleak',
        timing: 'present',
        atTick: mergeConnect,
      },
      {
        id: 'l_future',
        kind: 'full_merge',
        fromWorldKey: 'main',
        toWorldKey: 'future',
        timing: 'future',
        atTick: futureConnect,
        omenSpanMinutes: futureOmen,
      },
    ];

    const woven = weaveWorldPacks(
      [
        { worldKey: 'main', isPrimary: true, label: '青穹港', pack: pMain },
        { worldKey: 'merge', isPrimary: false, label: '赤砂盟', pack: pMerge, ...(opts?.splitFullAt ? { splitAtTick: opts.splitFullAt } : {}) },
        { worldKey: 'portal', isPrimary: false, label: '雾桥域', pack: pPortal },
        { worldKey: 'leak', isPrimary: false, label: '潮汐谷', pack: pLeak },
        { worldKey: 'pleak', isPrimary: false, label: '静默村', pack: pPlainLeak },
        { worldKey: 'future', isPrimary: false, label: '未至霜原', pack: pFuture },
      ],
      links,
    );
    if (!woven.ok || !woven.loaded || !woven.config) {
      throw new Error(`Weave failed: ${JSON.stringify(woven.errors)}`);
    }
    const state = emptyState(woven.loaded);
    return { pack: woven.loaded, state, conv: woven.config, mergeConnect, futureConnect, futureOmen };
  }

  it('produces 0 ripples before merge (including omen window) across all topologies', () => {
    const { pack, state, conv, futureConnect, futureOmen } = buildTopologyFixture();

    // Global cataclysm in main during future's omen window (strictly before futureConnect)
    const omenTick = futureConnect - Math.floor(futureOmen / 2);
    appendWorldOccurrence(state, {
      occurrenceId: 'occ_omen_cataclysm',
      title: '青穹大灾变',
      account: '天崩地裂与界域崩塌同时爆发。',
      atTick: omenTick,
      actors: ['warden'],
      locations: ['citadel'],
    });

    // Check right before futureConnect (still inside omen window)
    const ripplesBefore = propagateCrossWorldRipples(pack, state, conv, futureConnect - 1, { includePendingInFlight: true });
    expect(ripplesBefore.some((r) => r.targetWorldKey === 'future')).toBe(false);

    // Even after futureConnect, an event that occurred BEFORE future merged never retroactively jumps across
    const ripplesAfter = propagateCrossWorldRipples(pack, state, conv, futureConnect + 1440, { includePendingInFlight: true });
    expect(ripplesAfter.some((r) => r.targetWorldKey === 'future')).toBe(false);

    // Also test before ANY world has connected (tick(0, 12, 0) < mergeConnect)
    const stateEarly = emptyState(pack);
    appendWorldOccurrence(stateEarly, {
      occurrenceId: 'occ_pre_all',
      title: '早年灭世地震',
      account: '全境大灾变在合流之前发生。',
      atTick: tick(0, 12, 0),
      actors: ['warden'],
      locations: ['citadel'],
    });
    expect(propagateCrossWorldRipples(pack, stateEarly, conv, tick(3, 0, 0), { includePendingInFlight: true })).toEqual([]);
  });

  it('enforces full_merge / bridge_portal / high_tier_leak x local / regional / global matrix, delays, and visibility ceilings', () => {
    const { pack, state, conv } = buildTopologyFixture();
    const t0 = tick(2, 8, 0);

    // 1. Local event NOT touching any anchor -> 0 ripples anywhere
    appendWorldOccurrence(state, {
      occurrenceId: 'occ_local_plain',
      title: '街角修灯',
      account: '匠师修好了一盏旧路灯。',
      atTick: t0,
      actors: ['artisan'],
      locations: ['outpost'],
    });
    expect(propagateCrossWorldRipples(pack, state, conv, t0 + 1440, { includePendingInFlight: true })).toEqual([]);

    // 2. Local event TOUCHING bridge anchor -> ONLY bridge_portal accepts (delay 60, maxVisibility 'circle'); full_merge & high_tier_leak drop it!
    const stateAnchorLocal = emptyState(pack);
    appendWorldOccurrence(stateAnchorLocal, {
      occurrenceId: 'occ_local_anchor',
      title: '渡口私语',
      account: '渡口守望者低声交接了一封信笺。',
      atTick: t0,
      actors: ['anchor_ward'],
      locations: ['citadel'],
    });
    const localAnchorRipples = propagateCrossWorldRipples(pack, stateAnchorLocal, conv, t0 + 1440);
    expect(localAnchorRipples).toHaveLength(1);
    expect(localAnchorRipples[0]).toMatchObject({
      targetWorldKey: 'portal',
      linkKind: 'bridge_portal',
      radius: 'local',
      delayMinutes: 60,
      maxVisibility: 'circle',
      arrived: true,
    });

    // 3. Regional event NOT touching anchor or regional org -> full_merge accepts (public, 60..180); bridge_portal & high_tier_leak drop it!
    const stateRegPlain = emptyState(pack);
    appendWorldOccurrence(stateRegPlain, {
      occurrenceId: 'occ_reg_plain',
      title: '外哨封城戒严',
      account: '外哨突发骚乱，地方宣布紧急状态与全城戒严。',
      atTick: t0,
      actors: ['artisan'],
      locations: ['outpost'],
    });
    const regPlainRipples = propagateCrossWorldRipples(pack, stateRegPlain, conv, t0 + 1440);
    expect(regPlainRipples.map((r) => r.targetWorldKey)).toEqual(['merge']);
    expect(regPlainRipples[0].linkKind).toBe('full_merge');
    expect(regPlainRipples[0].radius).toBe('regional');
    expect(regPlainRipples[0].maxVisibility).toBe('public');
    expect(regPlainRipples[0].delayMinutes).toBeGreaterThanOrEqual(60);
    expect(regPlainRipples[0].delayMinutes).toBeLessThanOrEqual(180);

    // 4. Regional event touching anchor -> full_merge (public) + bridge_portal (circle, 120..360); high_tier_leak still drops regional!
    const stateRegAnchor = emptyState(pack);
    appendWorldOccurrence(stateRegAnchor, {
      occurrenceId: 'occ_reg_anchor',
      title: '渡口封锁戒严',
      account: '渡口守望者遭遇暴动，港口宣布封城戒严。',
      atTick: t0,
      actors: ['anchor_ward'],
      locations: ['citadel'],
    });
    const regAnchorRipples = propagateCrossWorldRipples(pack, stateRegAnchor, conv, t0 + 1440);
    const byTargetReg = new Map(regAnchorRipples.map((r) => [r.targetWorldKey, r]));
    expect(byTargetReg.has('merge')).toBe(true);
    expect(byTargetReg.has('portal')).toBe(true);
    expect(byTargetReg.has('leak')).toBe(false);
    expect(byTargetReg.get('portal')!.maxVisibility).toBe('circle');
    expect(byTargetReg.get('portal')!.delayMinutes).toBeGreaterThanOrEqual(120);
    expect(byTargetReg.get('portal')!.delayMinutes).toBeLessThanOrEqual(360);

    // 5. Global cataclysm -> full_merge (15..60, public), bridge_portal (60..240, public), high_tier_leak with perceiver (180..720, STRICTLY 'circle'), plain high_tier_leak (0 ripples!)
    const stateGlobal = emptyState(pack);
    appendWorldOccurrence(stateGlobal, {
      occurrenceId: 'occ_global_main',
      title: '青穹港全境大灾变与联盟盟约震荡',
      account: '天崩地裂与界域崩塌席卷主城，全部航路中断。',
      atTick: t0,
      actors: ['warden'],
      locations: ['citadel'],
    });

    // At t0 + 10 (before earliest arrival): default excludes in-flight, includePendingInFlight exposes them with arrived=false
    expect(propagateCrossWorldRipples(pack, stateGlobal, conv, t0 + 10)).toEqual([]);
    const inFlight = propagateCrossWorldRipples(pack, stateGlobal, conv, t0 + 10, { includePendingInFlight: true });
    expect(inFlight.length).toBe(3);
    expect(inFlight.every((r) => r.arrived === false)).toBe(true);

    // At t0 + 1440 (all arrived)
    const arrivedGlobal = propagateCrossWorldRipples(pack, stateGlobal, conv, t0 + 1440);
    const byTargetGlobal = new Map(arrivedGlobal.map((r) => [r.targetWorldKey, r]));
    expect([...byTargetGlobal.keys()].sort()).toEqual(['leak', 'merge', 'portal']);
    // Plain high_tier_leak world with no sensors gets strictly 0 ripples
    expect(byTargetGlobal.has('pleak')).toBe(false);

    const rMerge = byTargetGlobal.get('merge')!;
    expect(rMerge.delayMinutes).toBeGreaterThanOrEqual(15);
    expect(rMerge.delayMinutes).toBeLessThanOrEqual(60);
    expect(rMerge.maxVisibility).toBe('public');

    const rPortal = byTargetGlobal.get('portal')!;
    expect(rPortal.delayMinutes).toBeGreaterThanOrEqual(60);
    expect(rPortal.delayMinutes).toBeLessThanOrEqual(240);
    expect(rPortal.maxVisibility).toBe('public');

    const rLeak = byTargetGlobal.get('leak')!;
    expect(rLeak.linkKind).toBe('high_tier_leak');
    expect(rLeak.delayMinutes).toBeGreaterThanOrEqual(180);
    expect(rLeak.delayMinutes).toBeLessThanOrEqual(720);
    // Iron law: high_tier_leak NEVER has maxVisibility === 'public'
    expect(rLeak.maxVisibility).toBe('circle');
    expect(rLeak.maxVisibility).not.toBe('public');
    expect(rLeak.sensors.some((s) => s.entityId === 'w_leak__oracle_seer')).toBe(true);

    // 6. collectRippleExposedHardAnchors deduplicates and caps at limit=4
    const dedupTop4 = collectRippleExposedHardAnchors(arrivedGlobal);
    expect(dedupTop4.length).toBe(4);
    expect(new Set(dedupTop4).size).toBe(4);

    // Verify duplicate IDs across multiple ripples and unarrived ripples are handled properly
    const syntheticRipples: CrossWorldRipple[] = [
      { ...rMerge, id: 'r1', arrived: true, exposedHardEventIds: ['ev_a', 'ev_b', 'ev_c'] },
      { ...rPortal, id: 'r2', arrived: false, exposedHardEventIds: ['ev_unarrived'] },
      { ...rLeak, id: 'r3', arrived: true, exposedHardEventIds: ['ev_b', 'ev_d', 'ev_e', 'ev_f'] },
    ];
    expect(collectRippleExposedHardAnchors(syntheticRipples)).toEqual(['ev_a', 'ev_b', 'ev_c', 'ev_d']);
    expect(collectRippleExposedHardAnchors(syntheticRipples, 2)).toEqual(['ev_a', 'ev_b']);
  });

  it('enforces post-split isolation: 0 new ripples after splitAtTick, snaps in-flight across split, and preserves pre-split arrived ripples with preservedHeritage === true', () => {
    const splitAt = tick(3, 12, 0);
    const { pack, state, conv } = buildTopologyFixture({ splitFullAt: splitAt });

    // Event 1: global cataclysm well BEFORE split (arrives well before splitAt)
    const tPreArrived = splitAt - 180;
    appendWorldOccurrence(state, {
      occurrenceId: 'occ_pre_split_arrived',
      title: '分裂前大灾变',
      account: '天崩地裂在合流期间震撼全境。',
      atTick: tPreArrived,
      actors: ['warden'],
      locations: ['citadel'],
    });

    // Event 2: global cataclysm 5 minutes BEFORE split (delay >= 15 => arrivalTick >= splitAt => bridge snaps in transit!)
    const tInFlightSnap = splitAt - 5;
    appendWorldOccurrence(state, {
      occurrenceId: 'occ_inflight_snapped',
      title: '临分裂前五分钟大灾变',
      account: '世界崩塌发生在分离前夕，涟漪尚未抵达即告断链。',
      atTick: tInFlightSnap,
      actors: ['warden'],
      locations: ['citadel'],
    });

    // Event 3: global cataclysm AFTER splitAt -> strictly 0 propagation to split world 'merge'
    const tPostSplit = splitAt + 60;
    appendWorldOccurrence(state, {
      occurrenceId: 'occ_post_split',
      title: '分裂后灭世巨变',
      account: '分裂之后发生的末日风暴。',
      atTick: tPostSplit,
      actors: ['warden'],
      locations: ['citadel'],
    });

    // Before split: Event 1 arrived with preservedHeritage undefined
    const beforeSplit = propagateCrossWorldRipples(pack, state, conv, splitAt - 60);
    const preMergeRip = beforeSplit.find((r) => r.sourceId === 'occ_pre_split_arrived' && r.targetWorldKey === 'merge');
    expect(preMergeRip).toBeDefined();
    expect(preMergeRip!.arrived).toBe(true);
    expect(preMergeRip!.preservedHeritage).toBeUndefined();

    // After split: Event 1 preserved with preservedHeritage === true; Event 2 & Event 3 strictly absent for 'merge'!
    const afterSplit = propagateCrossWorldRipples(pack, state, conv, splitAt + 720, { includePendingInFlight: true });
    const mergeRipplesAfter = afterSplit.filter((r) => r.targetWorldKey === 'merge');
    expect(mergeRipplesAfter).toHaveLength(1);
    expect(mergeRipplesAfter[0].sourceId).toBe('occ_pre_split_arrived');
    expect(mergeRipplesAfter[0].arrived).toBe(true);
    expect(mergeRipplesAfter[0].preservedHeritage).toBe(true);

    // Meanwhile unsplit 'portal' still receives post-split events cleanly
    expect(afterSplit.some((r) => r.sourceId === 'occ_post_split' && r.targetWorldKey === 'portal')).toBe(true);
  });

  it('propagates 2-hop ripples from secondary world through primary hub using stricter link kind', () => {
    const { pack, state, conv } = buildTopologyFixture();
    const t0 = tick(2, 10, 0);

    // Global event in secondary world 'merge' (full_merge to main) -> propagates to main (full_merge) AND 2-hop via main to 'leak' (stricter: high_tier_leak, maxVisibility: 'circle')
    appendWorldOccurrence(state, {
      occurrenceId: 'occ_secondary_cataclysm',
      title: '赤砂盟界域崩塌',
      account: '赤砂盟首都沦陷并爆发全境大灾变。',
      atTick: t0,
      actors: ['w_merge__warden'],
      locations: ['w_merge__citadel'],
    });

    const ripples = propagateCrossWorldRipples(pack, state, conv, t0 + 1440);
    const toMain = ripples.find((r) => r.sourceWorldKey === 'merge' && r.targetWorldKey === 'main');
    const toLeak = ripples.find((r) => r.sourceWorldKey === 'merge' && r.targetWorldKey === 'leak');
    const toPortal = ripples.find((r) => r.sourceWorldKey === 'merge' && r.targetWorldKey === 'portal');

    expect(toMain).toBeDefined();
    expect(toMain!.linkKind).toBe('full_merge');
    expect(toMain!.maxVisibility).toBe('public');

    expect(toPortal).toBeDefined();
    expect(toPortal!.linkKind).toBe('bridge_portal');

    expect(toLeak).toBeDefined();
    expect(toLeak!.linkKind).toBe('high_tier_leak');
    expect(toLeak!.maxVisibility).toBe('circle');
    expect(toLeak!.delayMinutes).toBeGreaterThanOrEqual(180);
  });

  it('regression: ordinary daily meal/chat mentioning a large org (activeMembers >= 10) clamps strictly to local and produces 0 cross-world ripples', () => {
    const bigMembers = Array.from({ length: 12 }, (_, i) => `patrol_${i + 1}`);
    const extraEntities: PackEntity[] = [
      ...bigMembers.map((id, i) => ({
        id,
        name: `巡逻员_${i + 1}`,
        aliases: [],
        kind: 'person' as const,
        static_description: 'Civic patrol officer.',
        source_refs: ['src_chronicle'],
      })),
      {
        id: 'civic_watch',
        name: '港务风纪监察团',
        aliases: [],
        kind: 'organization',
        static_description: 'A large citywide civic patrol organization.',
        source_refs: ['src_chronicle'],
      },
    ];
    const extraFacts: CanonPack['initial_state']['facts'] = [
      ...bigMembers.map((id) => ({ fact: { entity_id: id, predicate: 'alive', value: true }, source_refs: ['src_chronicle'], note: '' })),
      { fact: { entity_id: 'civic_watch', predicate: 'exists', value: true }, source_refs: ['src_chronicle'], note: '' },
      { fact: { entity_id: 'civic_watch', predicate: 'leader', value: 'warden' }, source_refs: ['src_chronicle'], note: '' },
      { fact: { entity_id: 'civic_watch', predicate: 'members', value: bigMembers }, source_refs: ['src_chronicle'], note: '' },
    ];

    const pMain = makeFictionalPack({ packId: 'daily_main', title: '青穹港', extraEntities, extraFacts, withHighOrderOrg: true });
    const pSub = makeFictionalPack({ packId: 'daily_sub', title: '赤砂盟', withHighOrderOrg: true, withPerceiver: true });
    const woven = weaveWorldPacks(
      [
        { worldKey: 'main', isPrimary: true, pack: pMain, label: '青穹港' },
        { worldKey: 'sand', isPrimary: false, pack: pSub, label: '赤砂盟' },
      ],
      [
        { id: 'l_sand', kind: 'full_merge', fromWorldKey: 'main', toWorldKey: 'sand', timing: 'past', atTick: tick(0, 6, 0) },
      ],
    );
    expect(woven.ok).toBe(true);
    const loaded = woven.loaded!;
    const conv = woven.config!;
    const state = emptyState(loaded);
    state.clock = { lo: tick(2, 18, 0), hi: tick(2, 18, 0), precision: 'minute' };

    // Everyday dinner & casual chat referencing a 12-member large org & multiple people/places (zero shock signals!)
    const dailyRec = appendWorldOccurrence(state, {
      occurrenceId: 'occ_casual_meal',
      title: '向巡逻成员说明待餐并聊搬家',
      account: '主角在街边餐馆向路过的巡逻人员说明合餐情况，同伴轻声聊起下周搬家租房的琐事。',
      atTick: tick(2, 12, 30),
      actors: ['artisan', 'civic_watch', 'patrol_1', 'patrol_2', 'patrol_3', 'patrol_4'],
      locations: ['citadel', 'outpost'],
      visibility: 'public',
    });

    const impact = classifyImpactRadius(loaded, state, {
      id: 'occ_casual_meal',
      title: '向巡逻成员说明待餐并聊搬家',
      summary: '主角在街边餐馆向路过的巡逻人员说明合餐情况，同伴轻声聊起下周搬家租房的琐事。',
      classification: 'FREE',
      visibilityMode: 'public',
      actors: ['artisan', 'civic_watch', 'patrol_1', 'patrol_2', 'patrol_3', 'patrol_4'],
      locations: ['citadel', 'outpost'],
      recordId: dailyRec.recordId,
    });
    expect(impact.radius).toBe('local');
    expect(impact.score).toBeLessThan(3);

    // Strictly 0 cross-world ripples emitted for this casual daily event!
    const ripples = propagateCrossWorldRipples(loaded, state, conv, tick(3, 18, 0), { includePendingInFlight: true });
    expect(ripples).toHaveLength(0);
  });

  it('regression: 0-floor spoiler preview (includeCanonPreview) defaults to false and projects only post-merge major canon events when explicitly true', () => {
    const pMain = makeFictionalPack({
      packId: 'prev_main',
      title: '青穹港',
      withHighOrderOrg: true,
      extraEvents: [
        {
          id: 'ev_pre_merge_major',
          title: '合流前全境风暴',
          summary: '合流前夕爆发的大灾变，按隔离铁律绝不可预览跨界。',
          classification: 'HARD',
          required_description: '合流前发生。',
          when: { earliest: D(1, 8, 0), latest: D(1, 9, 0), precision: 'range', label: 'Day 1', basis: 'editorial', notes: '' },
          entity_ids: ['warden', 'star_observatory'],
          location_ids: ['citadel'],
          arc_id: 'arc_main',
          canonical_preconditions: { all: [{ fact: { entity_id: 'realm', predicate: 'exists', value: true } }] },
          outcomes: [{ entity_id: 'small_guild', predicate: 'active', value: true }],
          canonical_effects: [{ op: 'set', fact: { entity_id: 'small_guild', predicate: 'active', value: true }, until: 'lasting' }],
          visibility: { mode: 'public', knower_ids: [] },
          participation: { offer: 'when_relevant', hook: 'Pre-merge storm.' },
          source_refs: ['src_chronicle'],
          author_note: '',
        },
        {
          id: 'ev_post_merge_daily',
          title: '合流后普通午饭',
          summary: '合流后几人在港务食堂吃了一顿普通便饭。',
          classification: 'FREE',
          required_description: null,
          when: { earliest: D(4, 12, 0), latest: D(4, 13, 0), precision: 'range', label: 'Day 4', basis: 'editorial', notes: '' },
          entity_ids: ['artisan', 'star_observatory'],
          location_ids: ['citadel'],
          arc_id: 'arc_main',
          canonical_preconditions: { all: [{ fact: { entity_id: 'realm', predicate: 'exists', value: true } }] },
          outcomes: [],
          canonical_effects: [],
          visibility: { mode: 'public', knower_ids: [] },
          participation: { offer: 'when_relevant', hook: 'Casual lunch.' },
          source_refs: ['src_chronicle'],
          author_note: '',
        },
        {
          id: 'ev_post_merge_cataclysm',
          title: '合流后港口灭世潮灾',
          summary: '天崩地裂与界域崩塌席卷整座主城，震撼多界。',
          classification: 'HARD',
          required_description: '主城遭遇大灾变。',
          when: { earliest: D(5, 10, 0), latest: D(5, 12, 0), precision: 'range', label: 'Day 5', basis: 'editorial', notes: '' },
          entity_ids: ['warden', 'star_observatory'],
          location_ids: ['citadel'],
          arc_id: 'arc_main',
          canonical_preconditions: { all: [{ fact: { entity_id: 'realm', predicate: 'exists', value: true } }] },
          outcomes: [{ entity_id: 'small_guild', predicate: 'active', value: true }],
          canonical_effects: [{ op: 'set', fact: { entity_id: 'small_guild', predicate: 'active', value: true }, until: 'lasting' }],
          visibility: { mode: 'public', knower_ids: [] },
          participation: { offer: 'when_relevant', hook: 'Cataclysm.' },
          source_refs: ['src_chronicle'],
          author_note: '',
        },
      ],
    });
    const pSub = makeFictionalPack({ packId: 'prev_sub', title: '赤砂盟', withHighOrderOrg: true, withPerceiver: true });
    const woven = weaveWorldPacks(
      [
        { worldKey: 'main', isPrimary: true, pack: pMain, label: '青穹港' },
        { worldKey: 'sand', isPrimary: false, pack: pSub, label: '赤砂盟' },
      ],
      [
        { id: 'l_sand', kind: 'full_merge', fromWorldKey: 'main', toWorldKey: 'sand', timing: 'future', atTick: tick(3, 0, 0) },
      ],
    );
    expect(woven.ok).toBe(true);
    const loaded = woven.loaded!;
    const conv = woven.config!;
    // 0-floor brand-new save (empty occurrences!)
    const state = emptyState(loaded);
    state.clock = { lo: tick(0, 8, 0), hi: tick(0, 8, 0), precision: 'minute' };

    // Default (includeCanonPreview omitted / false): strictly 0 ripples (runtime & blind-play safe!)
    expect(propagateCrossWorldRipples(loaded, state, conv, tick(0, 8, 0))).toHaveLength(0);
    expect(propagateCrossWorldRipples(loaded, state, conv, tick(0, 8, 0), { includePendingInFlight: true })).toHaveLength(0);

    // Explicit opt-in includeCanonPreview: true -> projects ONLY post-merge major canon event (never pre-merge, never casual lunch!)
    const previews = propagateCrossWorldRipples(loaded, state, conv, tick(0, 8, 0), {
      includePendingInFlight: true,
      includeCanonPreview: true,
    });
    expect(previews.length).toBeGreaterThanOrEqual(1);
    expect(previews.some((r) => r.packEventId === 'ev_post_merge_cataclysm' && r.isPreview === true && r.arrived === false)).toBe(true);
    expect(previews.some((r) => r.packEventId === 'ev_pre_merge_major')).toBe(false);
    expect(previews.some((r) => r.packEventId === 'ev_post_merge_daily')).toBe(false);

    // Belt-and-suspenders: collectRippleExposedHardAnchors strictly ignores preview ripples!
    expect(collectRippleExposedHardAnchors(previews)).toEqual([]);
  });
});
