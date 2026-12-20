import { describe, expect, it } from 'vitest';
import { packedEntityId } from '../../src/core/domain/entity-id';
import {
  ORG_DISSOLVED_RE,
  ORG_SCALE_TIERS,
  ORG_TIER_MIDPOINT,
  computeOrgPeak,
  evaluateOrgGrowth,
  projectOrgGrowthChanges,
  tierForScaleWeight,
  type OrgGrowthEvalInput,
} from '../../src/core/domain/org-growth';
import { applyRecord, emptyState, reduce, type OrgGrowthEntry } from '../../src/core/domain/reducer';
import type { CanonPack, LedgerRecord } from '../../src/core/domain/types';
import { WorldIndex } from '../../src/core/domain/world-query';
import { projectCanonicalEntities } from '../../src/core/runtime/canonical-entities';
import { baseKey, replay, stateHash } from '../../src/core/runtime/replay';
import type { Interpretation, ManualRecord, SourceEntry } from '../../src/core/runtime/types';
import { load, T } from './helpers';

function makeOrgPack(): CanonPack {
  return {
    schema_version: '2.0.0',
    pack_id: 'm24-org-growth-fixture',
    pack_version: '1.0.0',
    title: 'M24 Org Growth Fixture',
    language: 'zh-CN',
    description: 'Genre-neutral fixture for M24 organization growth tests.',
    calendar: {
      system: 'relative_day',
      origin_label: 'Day 0',
      day_length_minutes: 1440,
      time_zone_label: 'Local',
      notes: 'Synthetic calendar.',
    },
    coverage: {
      start: { day: 0, minute: 0 },
      end: { day: 30, minute: 1439 },
      notes: '30-day window.',
    },
    sources: [{ id: 'src-1', title: 'Fixture', locator: 'fixture', kind: 'example', notes: '' }],
    predicates: [
      { id: 'exists', description: 'exists', value_type: 'boolean' },
      { id: 'status', description: 'status', value_type: 'string' },
      { id: 'members', description: 'members', value_type: 'entity_set' },
    ],
    entities: [
      {
        id: packedEntityId('organization', '北境商盟'),
        name: '北境商盟',
        aliases: ['旧北商社', '北盟'],
        kind: 'organization',
        static_description: '横跨数郡的区域商会联盟。',
        source_refs: ['src-1'],
      },
      {
        id: packedEntityId('place', '白港城'),
        name: '白港城',
        aliases: ['白港旧码头'],
        kind: 'place',
        static_description: '重要港口城池。',
        source_refs: ['src-1'],
      },
      {
        id: packedEntityId('place', '铁炉堡'),
        name: '铁炉堡',
        aliases: ['铁矿据点'],
        kind: 'place',
        static_description: '北方矿山要塞。',
        source_refs: ['src-1'],
      },
    ],
    initial_state: {
      at: { day: 0, minute: 0 },
      facts: [
        {
          fact: { entity_id: packedEntityId('organization', '北境商盟'), predicate: 'exists', value: true },
          source_refs: ['src-1'],
          note: '',
        },
      ],
    },
    arcs: [],
    events: [],
    edges: [],
    sandbox: { hints: [] },
    combat: { none: 'No combat needed for org growth fixture.' },
  };
}

function baseEval(overrides: Partial<OrgGrowthEvalInput> = {}): OrgGrowthEvalInput {
  return {
    orgId: 'org.test',
    name: '无名组织',
    tick: T(1, 12),
    exists: true,
    status: null,
    activeMemberCount: 0,
    hasActiveLeader: false,
    territoryCount: 0,
    totalEvents: 0,
    recentEvents: 0,
    ...overrides,
  };
}

function makeRecord(partial: Partial<LedgerRecord> & { recordId: string; sequence: number }): LedgerRecord {
  return {
    commitId: 'c1',
    branchId: 'main',
    kind: 'org_growth',
    storyTime: { lo: T(1, 12), hi: T(1, 12), precision: 'minute' },
    sourceRefs: [],
    factsSetOrUnset: [],
    eventOccurrenceIds: [],
    visibility: { mode: 'public', knower_ids: [] },
    summary: 'org growth update',
    evidenceKind: 'direct',
    ...partial,
  };
}

describe('M24 Org Growth: constants, thresholds, and Track 1 auto derivation', () => {
  it('maps boundary scale weights cleanly across the 5 tiers', () => {
    expect(ORG_SCALE_TIERS).toEqual(['nascent', 'local', 'regional', 'continental', 'transcendent']);
    expect(ORG_TIER_MIDPOINT).toEqual({
      nascent: 10,
      local: 30,
      regional: 52,
      continental: 74,
      transcendent: 92,
    });
    expect(tierForScaleWeight(-5)).toBe('nascent');
    expect(tierForScaleWeight(0)).toBe('nascent');
    expect(tierForScaleWeight(19)).toBe('nascent');
    expect(tierForScaleWeight(20)).toBe('local');
    expect(tierForScaleWeight(39)).toBe('local');
    expect(tierForScaleWeight(40)).toBe('regional');
    expect(tierForScaleWeight(64)).toBe('regional');
    expect(tierForScaleWeight(65)).toBe('continental');
    expect(tierForScaleWeight(84)).toBe('continental');
    expect(tierForScaleWeight(85)).toBe('transcendent');
    expect(tierForScaleWeight(100)).toBe('transcendent');
    expect(tierForScaleWeight(120)).toBe('transcendent');
  });

  it('derives appropriate tiers across 8 cross-genre archetypes without IP hardcoding', () => {
    // 1. Modern club -> nascent
    const modernClub = evaluateOrgGrowth(
      baseEval({
        orgId: 'org.club',
        name: '星光推理社团',
        visibleLoreText: '由几名大学生发起的课余兴趣社团。',
        activeMemberCount: 3,
        hasActiveLeader: true,
        totalEvents: 1,
        recentEvents: 1,
      }),
    );
    expect(modernClub.tier).toBe('nascent');
    expect(modernClub.scaleWeight).toBeLessThan(20);
    expect(modernClub.source).toBe('auto');

    // 2. Modern conglomerate -> continental
    const modernCorp = evaluateOrgGrowth(
      baseEval({
        orgId: 'org.conglomerate',
        name: '天穹跨国财团',
        visibleLoreText: '控股能源与航运的现代跨国财团。',
        activeMemberCount: 6,
        hasActiveLeader: true,
        territoryCount: 2,
      }),
    );
    expect(modernCorp.tier).toBe('continental');
    expect(modernCorp.scaleWeight).toBeGreaterThanOrEqual(65);
    expect(modernCorp.scaleWeight).toBeLessThan(85);

    // 3. Fantasy party -> nascent
    const fantasyParty = evaluateOrgGrowth(
      baseEval({
        orgId: 'org.party',
        name: '霜刃冒险小队',
        visibleLoreText: '刚接下委托的四人冒险小队。',
        activeMemberCount: 4,
        hasActiveLeader: true,
        totalEvents: 1,
      }),
    );
    expect(fantasyParty.tier).toBe('nascent');
    expect(fantasyParty.scaleWeight).toBeLessThan(20);

    // 4. Fantasy empire -> continental
    const fantasyEmpire = evaluateOrgGrowth(
      baseEval({
        orgId: 'org.empire',
        name: '奥尔兰帝国',
        visibleLoreText: '统御大陆北境的古老帝国。',
        activeMemberCount: 5,
        hasActiveLeader: true,
        territoryCount: 3,
      }),
    );
    expect(fantasyEmpire.tier).toBe('continental');
    expect(fantasyEmpire.scaleWeight).toBeGreaterThanOrEqual(65);

    // 5. Xianxia minor sect -> local (must NOT falsely trigger L3 宗门)
    const xianxiaMinor = evaluateOrgGrowth(
      baseEval({
        orgId: 'org.minor-sect',
        name: '青竹小宗门',
        visibleLoreText: '偏居灵脉末端的修仙小宗。',
        activeMemberCount: 4,
        hasActiveLeader: true,
        territoryCount: 1,
      }),
    );
    expect(xianxiaMinor.tier).toBe('local');
    expect(xianxiaMinor.scaleWeight).toBeGreaterThanOrEqual(20);
    expect(xianxiaMinor.scaleWeight).toBeLessThan(40);

    // 6. Xianxia immortal dynasty -> transcendent
    const xianxiaDynasty = evaluateOrgGrowth(
      baseEval({
        orgId: 'org.dynasty',
        name: '太初诸天仙朝',
        visibleLoreText: '执掌九域气运的诸天仙朝。',
        activeMemberCount: 3,
        hasActiveLeader: true,
      }),
    );
    expect(xianxiaDynasty.tier).toBe('transcendent');
    expect(xianxiaDynasty.scaleWeight).toBeGreaterThanOrEqual(85);

    // 7. Sci-fi gang -> local
    const scifiGang = evaluateOrgGrowth(
      baseEval({
        orgId: 'org.gang',
        name: '铁锈街区帮派',
        visibleLoreText: '活跃在轨道港下层的改造人帮派。',
        activeMemberCount: 6,
        hasActiveLeader: true,
        territoryCount: 1,
      }),
    );
    expect(scifiGang.tier).toBe('local');
    expect(scifiGang.scaleWeight).toBeGreaterThanOrEqual(20);
    expect(scifiGang.scaleWeight).toBeLessThan(40);

    // 8. Sci-fi federation (planetary federation = continental, interstellar federation = transcendent)
    const planetaryFed = evaluateOrgGrowth(
      baseEval({
        orgId: 'org.fed',
        name: '太阳系地球联邦',
        visibleLoreText: '统合殖民地的地球联邦政府。',
        activeMemberCount: 5,
        hasActiveLeader: true,
      }),
    );
    expect(planetaryFed.tier).toBe('continental');

    const starFed = evaluateOrgGrowth(
      baseEval({
        orgId: 'org.starfed',
        name: '猎户座星际联邦',
        visibleLoreText: '横跨多个悬臂的星际联邦。',
        activeMemberCount: 5,
        hasActiveLeader: true,
      }),
    );
    expect(starFed.tier).toBe('transcendent');
  });

  it('supports pure dynamic scaling from asset signals, resource facts, sub-orgs, and events', () => {
    const withResourceFacts = evaluateOrgGrowth(
      baseEval({
        name: '无先验组织',
        activeMemberCount: 8,
        hasActiveLeader: true,
        territoryCount: 2,
        subOrgCount: 2,
        resourceFactCount: 4, // fallback capped at 6
        totalEvents: 5,
        recentEvents: 2,
        activePulses: 1,
      }),
    );
    expect(withResourceFacts.breakdown.find((b) => b.key === 'assets')?.score).toBe(6);
    expect(withResourceFacts.tier).toBe('regional');

    const wealthyOrg = evaluateOrgGrowth(
      baseEval({
        name: '无先验组织',
        activeMemberCount: 40,
        hasActiveLeader: true,
        territoryCount: 15,
        subOrgCount: 6,
        assetSignal: {
          accountCount: 4,
          netMajorAmount: 5_000_000,
          distinctItems: 12,
          propertyCount: 6,
        },
        totalEvents: 30,
        recentEvents: 10,
        activePulses: 3,
      }),
    );
    expect(wealthyOrg.breakdown.find((b) => b.key === 'membership')?.score).toBe(26);
    expect(wealthyOrg.breakdown.find((b) => b.key === 'territory')?.score).toBe(24);
    expect(wealthyOrg.breakdown.find((b) => b.key === 'assets')?.score).toBe(18);
    expect(wealthyOrg.breakdown.find((b) => b.key === 'activity')?.score).toBe(17);
    expect(wealthyOrg.scaleWeight).toBe(85);
    expect(wealthyOrg.tier).toBe('transcendent');
  });

  it('applies 0.45 hollow-org decay only when historical members existed and none remain', () => {
    const unmodeledEmpire = evaluateOrgGrowth(
      baseEval({
        name: '古老帝国',
        visibleLoreText: '统治广袤疆域的古老帝国。',
        hadHistoricalMembers: false,
        activeMemberCount: 0,
        hasActiveLeader: false,
      }),
    );
    expect(unmodeledEmpire.scaleWeight).toBe(65);
    expect(unmodeledEmpire.tier).toBe('continental');

    const hollowEmpire = evaluateOrgGrowth(
      baseEval({
        name: '古老帝国',
        visibleLoreText: '统治广袤疆域的古老帝国。',
        hadHistoricalMembers: true,
        activeMemberCount: 0,
        hasActiveLeader: false,
      }),
    );
    expect(hollowEmpire.scaleWeight).toBe(Math.round(65 * 0.45));
    expect(hollowEmpire.tier).toBe('local');
    expect(hollowEmpire.breakdown.find((b) => b.key === 'prior')?.detail).toContain('0.45');
  });

  it('applies 0.75 impaired factor, 0 dissolved weight, and computes historical peak', () => {
    expect(ORG_DISSOLVED_RE.test('已解散')).toBe(true);
    expect(ORG_DISSOLVED_RE.test('被取缔破产')).toBe(true);
    expect(ORG_DISSOLVED_RE.test('officially disbanded')).toBe(true);
    expect(ORG_DISSOLVED_RE.test('bankrupt and defunct')).toBe(true);

    const healthy = evaluateOrgGrowth(
      baseEval({
        name: '烈阳军团',
        visibleLoreText: '镇守南境的区域军团。',
        activeMemberCount: 10,
        hasActiveLeader: true,
        territoryCount: 2,
      }),
    );
    const impaired = evaluateOrgGrowth(
      baseEval({
        name: '烈阳军团',
        visibleLoreText: '镇守南境的区域军团。',
        activeMemberCount: 10,
        hasActiveLeader: true,
        territoryCount: 2,
        status: '主力被封印镇压',
      }),
    );
    expect(impaired.dissolved).toBe(false);
    expect(impaired.impaired).toBe(true);
    expect(impaired.scaleWeight).toBe(Math.round(healthy.scaleWeight * 0.75));

    const dissolvedByStatus = evaluateOrgGrowth(
      baseEval({
        name: '烈阳军团',
        visibleLoreText: '镇守南境的区域军团。',
        activeMemberCount: 10,
        hasActiveLeader: true,
        status: '已在战乱中覆灭解散',
      }),
    );
    expect(dissolvedByStatus.dissolved).toBe(true);
    expect(dissolvedByStatus.impaired).toBe(false);
    expect(dissolvedByStatus.scaleWeight).toBe(0);
    expect(dissolvedByStatus.tier).toBe('nascent');

    const dissolvedByExists = evaluateOrgGrowth(
      baseEval({
        name: '烈阳军团',
        exists: false,
        activeMemberCount: 10,
        hasActiveLeader: true,
      }),
    );
    expect(dissolvedByExists.dissolved).toBe(true);
    expect(dissolvedByExists.scaleWeight).toBe(0);

    expect(computeOrgPeak([])).toBeNull();
    const peak = computeOrgPeak([healthy, impaired, dissolvedByStatus]);
    expect(peak).toEqual({
      peakTier: healthy.tier,
      peakWeight: healthy.scaleWeight,
    });
  });
});

describe('M24 Org Growth: Track 2 synthesis, territories, and visibility gating', () => {
  it('supports set, drift propagation with autoWeightAtAnchor, delta, dissolve, restore, and auto reset', () => {
    const entries: OrgGrowthEntry[] = [
      {
        orgId: 'org.guild',
        mode: 'set',
        tier: 'regional',
        territoryIds: ['place.a', 'place.b'],
        note: '吞并邻镇商行后晋升区域级',
        tick: T(2, 10),
        seq: 10,
        recordId: 'r-set',
        source: 'ui',
      },
      {
        orgId: 'org.guild',
        mode: 'delta',
        weightDelta: 15,
        territoryIds: ['place.b', 'place.c'],
        note: '赢得王城特许权',
        tick: T(3, 10),
        seq: 20,
        recordId: 'r-delta',
        source: 'living_world',
      },
      {
        orgId: 'org.guild',
        mode: 'dissolve',
        note: '总部遭焚毁后宣告解散',
        tick: T(4, 10),
        seq: 30,
        recordId: 'r-dissolve',
        source: 'convergence',
      },
      {
        orgId: 'org.guild',
        mode: 'restore',
        note: '旧部重组复号',
        tick: T(5, 10),
        seq: 40,
        recordId: 'r-restore',
        source: 'ui',
      },
      {
        orgId: 'org.guild',
        mode: 'auto',
        tick: T(6, 10),
        seq: 50,
        recordId: 'r-auto',
        source: 'ui',
      },
    ];

    // Before first entry: pure Track 1
    const atT1 = evaluateOrgGrowth(baseEval({ orgId: 'org.guild', name: '商社', tick: T(1, 10), entries }));
    expect(atT1.source).toBe('auto');
    expect(atT1.territoryIds).toBeUndefined();

    // At T2: set to regional midpoint (52) + territoryIds
    const atT2 = evaluateOrgGrowth(
      baseEval({
        orgId: 'org.guild',
        name: '商社',
        tick: T(2, 10),
        territoryCount: 1,
        territoryIds: ['place.a'],
        entries,
      }),
    );
    expect(atT2.scaleWeight).toBe(52);
    expect(atT2.tier).toBe('regional');
    expect(atT2.source).toBe('ui');
    expect(atT2.overrideRecordId).toBe('r-set');
    expect(atT2.note).toBe('吞并邻镇商行后晋升区域级');
    expect(atT2.territoryIds).toEqual(['place.a', 'place.b']);
    // Track 1 territoryScore deduplicates place.a (1 base + 1 extra place.b = 2 sites)
    expect(atT2.breakdown.find((b) => b.key === 'territory')?.detail).toContain('据点 2');

    // Drift propagation when autoWeightAtAnchor is supplied (clamped to [-20, +20])
    const atT2Drift = evaluateOrgGrowth(
      baseEval({
        orgId: 'org.guild',
        name: '商社',
        tick: T(2, 18),
        activeMemberCount: 40,
        hasActiveLeader: true,
        territoryCount: 10,
        entries,
        autoWeightAtAnchor: 10,
      }),
    );
    // autoWeight grew by > 20 from 10, clamped to +20 -> 52 + 20 = 72
    expect(atT2Drift.scaleWeight).toBe(72);
    expect(atT2Drift.tier).toBe('continental');

    // At T3: set(52) + delta(+15) = 67 -> continental, deduplicated territories [a, b, c]
    const atT3 = evaluateOrgGrowth(
      baseEval({
        orgId: 'org.guild',
        name: '商社',
        tick: T(3, 10),
        entries,
      }),
    );
    expect(atT3.scaleWeight).toBe(67);
    expect(atT3.tier).toBe('continental');
    expect(atT3.source).toBe('living_world');
    expect(atT3.territoryIds).toEqual(['place.a', 'place.b', 'place.c']);

    // At T4: dissolved -> weight 0
    const atT4 = evaluateOrgGrowth(
      baseEval({
        orgId: 'org.guild',
        name: '商社',
        tick: T(4, 10),
        entries,
      }),
    );
    expect(atT4.dissolved).toBe(true);
    expect(atT4.scaleWeight).toBe(0);
    expect(atT4.tier).toBe('nascent');

    // At T5: restored -> recovers anchored + delta weight (67)
    const atT5 = evaluateOrgGrowth(
      baseEval({
        orgId: 'org.guild',
        name: '商社',
        tick: T(5, 10),
        entries,
      }),
    );
    expect(atT5.dissolved).toBe(false);
    expect(atT5.scaleWeight).toBe(67);
    expect(atT5.tier).toBe('continental');

    // At T6: auto clears override, note, overrideRecordId, and manual territoryIds
    const atT6 = evaluateOrgGrowth(
      baseEval({
        orgId: 'org.guild',
        name: '商社',
        tick: T(6, 10),
        entries,
      }),
    );
    expect(atT6.source).toBe('auto');
    expect(atT6.overrideRecordId).toBeUndefined();
    expect(atT6.note).toBeUndefined();
    expect(atT6.territoryIds).toBeUndefined();
    expect(atT6.scaleWeight).toBe(atT1.scaleWeight);

    // Visibility gating: hiding r-delta keeps state at T2 (52)
    const hiddenDelta = evaluateOrgGrowth(
      baseEval({
        orgId: 'org.guild',
        name: '商社',
        tick: T(3, 10),
        entries,
        visibleRecordIds: new Set(['r-set']),
      }),
    );
    expect(hiddenDelta.scaleWeight).toBe(52);
    expect(hiddenDelta.territoryIds).toEqual(['place.a', 'place.b']);
  });
});

describe('M24 Org Growth: reducer, canonical projection, stateHash, and ManualRecord rollback', () => {
  it('enforces (tick, seq) order, note <= 300 truncation, omitted empty territories, and no-op auto omission', () => {
    const pack = load(makeOrgPack());
    const orgId = packedEntityId('organization', '北境商盟');
    const s = emptyState(pack);

    // Standalone auto on an org with no prior non-auto entry must NOT be stored -> state.orgGrowth.size === 0
    applyRecord(
      s,
      makeRecord({
        recordId: 'r-noop-auto',
        sequence: 1,
        storyTime: { lo: T(1, 0), hi: T(1, 0), precision: 'minute' },
        orgGrowth: [{ orgId, mode: 'auto', source: 'ui' }],
      }),
    );
    expect(s.orgGrowth.size).toBe(0);

    const longNote = '测'.repeat(350);
    // Later tick applied first (seq 2, tick T(3,0))
    applyRecord(
      s,
      makeRecord({
        recordId: 'r-late',
        sequence: 2,
        storyTime: { lo: T(3, 0), hi: T(3, 0), precision: 'minute' },
        orgGrowth: [
          {
            orgId,
            mode: 'delta',
            weightDelta: 12,
            territoryIds: [], // empty -> must be omitted
            note: longNote,
            source: 'living_world',
          },
        ],
      }),
    );
    // Backdated atTick applied second (seq 3, atTick T(2,0))
    applyRecord(
      s,
      makeRecord({
        recordId: 'r-early',
        sequence: 3,
        storyTime: { lo: T(4, 0), hi: T(4, 0), precision: 'minute' },
        orgGrowth: [
          {
            orgId,
            mode: 'set',
            tier: 'regional',
            atTick: T(2, 0),
            territoryIds: ['loc.1', 'loc.1', 'loc.2'],
            source: 'ui',
          },
        ],
      }),
    );

    const entries = s.orgGrowth.get(orgId)!;
    expect(entries).toHaveLength(2);
    expect(entries[0].recordId).toBe('r-early');
    expect(entries[0].tick).toBe(T(2, 0));
    expect(entries[0].territoryIds).toEqual(['loc.1', 'loc.2']);

    expect(entries[1].recordId).toBe('r-late');
    expect(entries[1].tick).toBe(T(3, 0));
    expect('territoryIds' in entries[1]).toBe(false);
    expect(entries[1].note?.length).toBe(300);
  });

  it('remaps aliased orgId and territoryIds in canonical-entities projection without polluting raw state', () => {
    const pack = load(makeOrgPack());
    const canonOrgId = packedEntityId('organization', '北境商盟');
    const legacyOrgId = packedEntityId('organization', '旧北商社');
    const rtOrgId = 'rt.entity.org_alias';
    const canonPlaceA = packedEntityId('place', '白港城');
    const legacyPlaceA = packedEntityId('place', '白港旧码头');
    const canonPlaceB = packedEntityId('place', '铁炉堡');
    const legacyPlaceB = packedEntityId('place', '铁矿据点');

    const records: LedgerRecord[] = [
      makeRecord({
        recordId: 'r-rt',
        sequence: 1,
        kind: 'runtime_entity',
        storyTime: { lo: T(1, 0), hi: T(1, 0), precision: 'minute' },
        runtimeEntities: [
          {
            id: rtOrgId,
            name: '北盟',
            aliases: [],
            kind: 'organization',
            description: '运行时生成的别名组织',
          },
        ],
      }),
      makeRecord({
        recordId: 'r-legacy-set',
        sequence: 2,
        storyTime: { lo: T(2, 0), hi: T(2, 0), precision: 'minute' },
        orgGrowth: [
          {
            orgId: legacyOrgId,
            mode: 'set',
            tier: 'regional',
            territoryIds: [legacyPlaceA, canonPlaceA, legacyPlaceB],
            note: '旧别名建账',
            source: 'ui',
          },
        ],
      }),
      makeRecord({
        recordId: 'r-rt-delta',
        sequence: 3,
        storyTime: { lo: T(3, 0), hi: T(3, 0), precision: 'minute' },
        orgGrowth: [
          {
            orgId: rtOrgId,
            mode: 'delta',
            weightDelta: 10,
            note: '运行时别名扩张',
            source: 'living_world',
          },
        ],
      }),
    ];

    const rawState = reduce(pack, records);
    const projected = projectCanonicalEntities(new WorldIndex(pack, rawState));

    // Raw state stays untouched
    expect(rawState.orgGrowth.has(legacyOrgId)).toBe(true);
    expect(rawState.orgGrowth.has(rtOrgId)).toBe(true);
    expect(rawState.orgGrowth.has(canonOrgId)).toBe(false);

    // Projected state merges both aliased histories under canonOrgId in (tick, seq) order
    const merged = projected.state.orgGrowth.get(canonOrgId);
    expect(merged).toBeDefined();
    expect(merged).toHaveLength(2);
    expect(merged![0]).toMatchObject({
      orgId: canonOrgId,
      mode: 'set',
      tier: 'regional',
      territoryIds: [canonPlaceA, canonPlaceB],
      recordId: 'r-legacy-set',
    });
    expect(merged![1]).toMatchObject({
      orgId: canonOrgId,
      mode: 'delta',
      weightDelta: 10,
      recordId: 'r-rt-delta',
    });
    // Optional omission semantics preserved when territoryIds was not set
    expect('territoryIds' in merged![1]).toBe(false);

    // Record-level helper preserves omission and remaps ids
    const mappedChanges = projectOrgGrowthChanges(
      [
        { orgId: legacyOrgId, territoryIds: [legacyPlaceA, canonPlaceA] },
        { orgId: rtOrgId },
      ],
      (id) => (id === legacyOrgId || id === rtOrgId ? canonOrgId : id === legacyPlaceA ? canonPlaceA : id),
    );
    expect(mappedChanges[0]).toEqual({ orgId: canonOrgId, territoryIds: [canonPlaceA] });
    expect('territoryIds' in mappedChanges[1]).toBe(false);
  });

  it('guarantees 100% bit-level zero drift on stateHash when orgGrowth is empty and changes hash when active', () => {
    const pack = load(makeOrgPack());
    const orgId = packedEntityId('organization', '北境商盟');

    const baseline = emptyState(pack);
    const hashBefore = stateHash(baseline);

    // Legacy state lacking orgGrowth property at runtime (simulated save) produces identical hash
    const legacyLike = { ...baseline } as Record<string, unknown>;
    delete legacyLike.orgGrowth;
    expect(stateHash(legacyLike as unknown as typeof baseline)).toBe(hashBefore);

    // Applying a no-op auto record leaves orgGrowth.size === 0 and hash 100% identical
    const withNoopAuto = emptyState(pack);
    applyRecord(
      withNoopAuto,
      makeRecord({
        recordId: 'r-auto-only',
        sequence: 1,
        orgGrowth: [{ orgId, mode: 'auto', source: 'ui' }],
      }),
    );
    expect(withNoopAuto.orgGrowth.size).toBe(0);
    expect(stateHash(withNoopAuto)).toBe(hashBefore);

    // Applying a real set record changes stateHash; empty territoryIds[] matches omitted territoryIds
    const sOmitted = emptyState(pack);
    applyRecord(
      sOmitted,
      makeRecord({
        recordId: 'r-set-1',
        sequence: 1,
        orgGrowth: [{ orgId, mode: 'set', tier: 'continental', source: 'ui' }],
      }),
    );
    const sEmptyTerr = emptyState(pack);
    applyRecord(
      sEmptyTerr,
      makeRecord({
        recordId: 'r-set-1',
        sequence: 1,
        orgGrowth: [{ orgId, mode: 'set', tier: 'continental', territoryIds: [], source: 'ui' }],
      }),
    );
    expect(stateHash(sOmitted)).not.toBe(hashBefore);
    expect(stateHash(sOmitted)).toBe(stateHash(sEmptyTerr));
  });

  it('rolls back ManualRecord org_growth 100% on message delete, swipe/reroll, edit, and branch switch', () => {
    const pack = load(makeOrgPack());
    const orgId = packedEntityId('organization', '北境商盟');

    const msg1: SourceEntry = {
      index: 0,
      messageId: 'm1',
      variantId: 'v1',
      contentHash: 'h1',
      role: 'user',
      name: 'Player',
      text: '我们前往白港城谈判。',
    };
    const msg2: SourceEntry = {
      index: 1,
      messageId: 'm2',
      variantId: 'v1',
      contentHash: 'h2',
      role: 'gm',
      name: 'GM',
      text: '北境商盟正式签下海运契约。',
    };

    const makeInterp = (e: SourceEntry, commitId: string): Interpretation => ({
      key: baseKey(e),
      messageId: e.messageId,
      variantId: e.variantId,
      contentHash: e.contentHash,
      role: e.role === 'user' ? 'user' : 'gm',
      commitId,
      createdAt: 1,
      origin: 'engine_commit',
      records: [],
      intents: [],
      stateClaims: [],
      playerActions: [],
      dependsOn: [],
      sceneEnd: null,
      flashback: false,
      sceneEntities: [orgId],
      offscreenBasis: [],
      warnings: [],
    });

    const msg2Swiped: SourceEntry = { ...msg2, variantId: 'v2' };
    const msg2Edited: SourceEntry = { ...msg2, contentHash: 'h2-edited', text: '谈判破裂了。' };
    const msgBranch: SourceEntry = {
      index: 1,
      messageId: 'm2-branch',
      variantId: 'v1',
      contentHash: 'h2-branch',
      role: 'gm',
      name: 'GM',
      text: '我们转向南方路线。',
    };

    const store: Record<string, Interpretation[]> = {
      [baseKey(msg1)]: [makeInterp(msg1, 'c1')],
      [baseKey(msg2)]: [makeInterp(msg2, 'c2')],
      [baseKey(msg2Swiped)]: [makeInterp(msg2Swiped, 'c2-swipe')],
      [baseKey(msg2Edited)]: [makeInterp(msg2Edited, 'c2-edit')],
      [baseKey(msgBranch)]: [makeInterp(msgBranch, 'c2-branch')],
    };

    const manual: ManualRecord[] = [
      {
        afterMessageId: msg2.messageId,
        afterVariantId: msg2.variantId,
        afterContentHash: msg2.contentHash,
        at: 1000,
        record: {
          recordId: 'manual-og-1',
          kind: 'org_growth',
          storyTime: { lo: T(2, 12), hi: T(2, 12), precision: 'minute' },
          sourceRefs: [],
          factsSetOrUnset: [],
          eventOccurrenceIds: [],
          visibility: { mode: 'public', knower_ids: [] },
          summary: '签下海运契约后晋升洲级',
          evidenceKind: 'direct',
          orgGrowth: [
            {
              orgId,
              mode: 'set',
              tier: 'continental',
              territoryIds: [packedEntityId('place', '白港城')],
              note: '海运契约落地',
              source: 'ui',
            },
          ],
        },
      },
    ];

    // 1. Original transcript: manual org_growth applies
    const appliedRes = replay({
      pack,
      branchId: 'main',
      bootstrap: [],
      entries: [msg1, msg2],
      store,
      manual,
    });
    expect(appliedRes.issue).toBeNull();
    expect(appliedRes.state.orgGrowth.get(orgId)).toHaveLength(1);
    expect(appliedRes.state.orgGrowth.get(orgId)![0].tier).toBe('continental');

    const cleanBaselineHash = stateHash(
      replay({ pack, branchId: 'main', bootstrap: [], entries: [msg1], store, manual: [] }).state,
    );

    // 2. Delete anchored message -> 100% rolled back
    const deletedRes = replay({
      pack,
      branchId: 'main',
      bootstrap: [],
      entries: [msg1],
      store,
      manual,
    });
    expect(deletedRes.issue).toBeNull();
    expect(deletedRes.state.orgGrowth.size).toBe(0);
    expect(stateHash(deletedRes.state)).toBe(cleanBaselineHash);

    // 3. Swipe / reroll anchored message (variantId changed) -> 100% rolled back
    const swipedRes = replay({
      pack,
      branchId: 'main',
      bootstrap: [],
      entries: [msg1, msg2Swiped],
      store,
      manual,
    });
    expect(swipedRes.issue).toBeNull();
    expect(swipedRes.state.orgGrowth.size).toBe(0);

    // 4. Edit anchored message (contentHash changed) -> 100% rolled back
    const editedRes = replay({
      pack,
      branchId: 'main',
      bootstrap: [],
      entries: [msg1, msg2Edited],
      store,
      manual,
    });
    expect(editedRes.issue).toBeNull();
    expect(editedRes.state.orgGrowth.size).toBe(0);

    // 5. Switch branch (different messageId) -> 100% rolled back
    const branchRes = replay({
      pack,
      branchId: 'alt-branch',
      bootstrap: [],
      entries: [msg1, msgBranch],
      store,
      manual,
    });
    expect(branchRes.issue).toBeNull();
    expect(branchRes.state.orgGrowth.size).toBe(0);
  });
});
