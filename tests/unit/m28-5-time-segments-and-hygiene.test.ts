import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_OMEGA_COMPRESSED_MINUTES,
  analyzeWorldEraStructure,
  buildSpacetimeSceneModel,
  extractWorldEraClusters,
  mainToStage,
  realToVirtTick,
  sanitizeConvergenceConfig,
  sanitizeTimeSegments,
  spinePointAt,
  stageToMain,
  stageToSub,
  subToStage,
  validatePackText,
  weaveWorldPacks,
  type ConvergenceConfig,
  type ConvergenceTimeSegment,
  type SpacetimeGraphInput,
} from '../../src/core/index';
import {
  clearMotherPackMemoryFallbackForTests,
  deduplicateStLibraryEntries,
  detectMergedMultiWorldPack,
  formatHumanCoverageLabel,
  isMotherMetaMergedMultiWorld,
  listMotherPacks,
  saveMotherPack,
} from '../../src/hosts/sillytavern/mother-pack-store';
import { PRIMARY_WORKSPACE_ITEMS } from '../../src/hosts/sillytavern/workspace-nav';

const DAY = 1440;

function makeSyntheticPack(opts: {
  packId: string;
  title: string;
  originLabel?: string;
  startDay?: number;
  endDay?: number;
  events: Array<{ id: string; title: string; day: number; classification?: 'HARD' | 'SOFT' | 'FREE' }>;
}) {
  const startDay = opts.startDay ?? (opts.events.length ? Math.min(...opts.events.map((e) => e.day)) - 1 : 0);
  const endDay = opts.endDay ?? (opts.events.length ? Math.max(...opts.events.map((e) => e.day)) + 1 : 1);
  return {
    schema_version: '2.0.0' as const,
    pack_id: opts.packId,
    pack_version: '1.0.0',
    title: opts.title,
    language: 'zh-CN',
    description: `${opts.title} 合成测试世界包`,
    calendar: {
      system: 'relative_day' as const,
      origin_label: opts.originLabel ?? '2020-01-01',
      day_length_minutes: 1440 as const,
      time_zone_label: 'UTC',
      notes: '',
    },
    coverage: {
      start: { day: startDay, minute: 0 },
      end: { day: endDay, minute: 1439 },
      notes: '',
    },
    sources: [{ id: 'src_1', title: '测试典籍', locator: 'ch1', kind: 'example' as const, notes: '' }],
    predicates: [{ id: 'status', description: '状态', value_type: 'string' as const }],
    entities: [
      { id: 'ent_hero', name: '观测者', aliases: [], kind: 'person' as const, static_description: '主角', source_refs: ['src_1'] },
      { id: 'ent_city', name: '星港城', aliases: [], kind: 'place' as const, static_description: '港口', source_refs: ['src_1'] },
    ],
    initial_state: { at: { day: startDay, minute: 0 }, facts: [] },
    arcs: [],
    events: opts.events.map((e) => ({
      id: e.id,
      title: e.title,
      summary: `${e.title}经过`,
      classification: e.classification ?? 'SOFT',
      required_description: e.classification === 'HARD' ? `${e.title}必达` : null,
      when: {
        earliest: { day: e.day, minute: 480 },
        latest: { day: e.day, minute: 540 },
        precision: 'range' as const,
        label: e.title,
        basis: 'editorial' as const,
        notes: '',
      },
      entity_ids: ['ent_hero'],
      location_ids: ['ent_city'],
      arc_id: null,
      canonical_preconditions: { all: [] },
      outcomes: e.classification === 'HARD' ? [{ entity_id: 'ent_hero', predicate: 'status', value: e.id }] : [],
      canonical_effects: e.classification === 'HARD'
        ? [{ op: 'set' as const, fact: { entity_id: 'ent_hero', predicate: 'status', value: e.id }, until: 'lasting' as const }]
        : [],
      visibility: { mode: 'public' as const, knower_ids: [] },
      participation: { offer: 'when_relevant' as const, hook: '参与' },
      source_refs: ['src_1'],
      author_note: '',
    })),
    edges: [],
    combat: { none: '测试无战斗' },
  };
}

describe('M28.5 TimeSegment engine, era outlier filtering, mother-pack hygiene & 3D Ω arches', () => {
  beforeEach(() => {
    clearMotherPackMemoryFallbackForTests();
  });

  it('mainToStage / stageToMain & subToStage / stageToSub are strictly monotonic, exactly invertible, and pin clockTick invariant', () => {
    const clockTick = 500 * DAY;
    const mainSegs = sanitizeTimeSegments([
      { id: 'm_omega_1', kind: 'omega', startTick: 100 * DAY, endTick: 400 * DAY, compressedMinutes: 18 * DAY },
      { id: 'm_rate_1', kind: 'rate', startTick: 520 * DAY, endTick: 720 * DAY, rate: 2 },
      { id: 'm_rate_2', kind: 'rate', startTick: 800 * DAY, endTick: 900 * DAY, rate: 0.5 },
    ]);
    expect(mainSegs).toHaveLength(3);

    // Hard invariant: clockTick NEVER drifts on stage
    expect(mainToStage(clockTick, mainSegs, clockTick)).toBe(clockTick);
    expect(stageToMain(clockTick, mainSegs, clockTick).realTick).toBeCloseTo(clockTick, 6);

    // Strict monotonicity + exact round-trip invertibility across all regions
    let prevStage = -Infinity;
    for (let day = 0; day <= 1100; day += 13) {
      const tk = day * DAY + 321;
      const st = mainToStage(tk, mainSegs, clockTick);
      expect(st).toBeGreaterThan(prevStage);
      prevStage = st;
      const inv = stageToMain(st, mainSegs, clockTick);
      expect(inv.realTick).toBeCloseTo(tk, 5);
      if (tk > 100 * DAY && tk < 400 * DAY) {
        expect(inv.inSegment?.id).toBe('m_omega_1');
        expect(inv.segmentT).toBeGreaterThan(0);
        expect(inv.segmentT).toBeLessThan(1);
      }
      if (tk > 520 * DAY && tk < 720 * DAY) {
        expect(inv.inSegment?.id).toBe('m_rate_1');
      }
    }

    // Secondary world with global 1.5x + omega fold + local 3x fast + local 0.25x slow
    const baseRate = 1.5;
    const subSegs = sanitizeTimeSegments([
      { id: 's_omega', kind: 'omega', startTick: 50 * DAY, endTick: 450 * DAY, compressedMinutes: DEFAULT_OMEGA_COMPRESSED_MINUTES },
      { id: 's_fast', kind: 'rate', startTick: 500 * DAY, endTick: 620 * DAY, rate: 3 },
      { id: 's_slow', kind: 'rate', startTick: 700 * DAY, endTick: 760 * DAY, rate: 0.25 },
    ]);
    const anchorStage = clockTick;
    const anchorSubOrig = 480 * DAY;
    const anchorSubVirt = realToVirtTick(anchorSubOrig, subSegs, baseRate);
    expect(subToStage(anchorSubOrig, subSegs, baseRate, anchorStage, anchorSubVirt)).toBeCloseTo(anchorStage, 6);

    // Omega stage span is strictly 18 days regardless of baseRate; local 3x span is 120/3 = 40 days; local 0.25x is 60/0.25 = 240 days
    const omSpan = subToStage(450 * DAY, subSegs, baseRate, anchorStage, anchorSubVirt)
      - subToStage(50 * DAY, subSegs, baseRate, anchorStage, anchorSubVirt);
    expect(omSpan).toBeCloseTo(18 * DAY, 4);

    const fastSpan = subToStage(620 * DAY, subSegs, baseRate, anchorStage, anchorSubVirt)
      - subToStage(500 * DAY, subSegs, baseRate, anchorStage, anchorSubVirt);
    expect(fastSpan).toBeCloseTo(40 * DAY, 4);

    const slowSpan = subToStage(760 * DAY, subSegs, baseRate, anchorStage, anchorSubVirt)
      - subToStage(700 * DAY, subSegs, baseRate, anchorStage, anchorSubVirt);
    expect(slowSpan).toBeCloseTo(240 * DAY, 4);

    let prevSubStage = -Infinity;
    for (let day = -20; day <= 900; day += 17) {
      const tk = day * DAY + 111;
      const st = subToStage(tk, subSegs, baseRate, anchorStage, anchorSubVirt);
      expect(st).toBeGreaterThan(prevSubStage);
      prevSubStage = st;
      const inv = stageToSub(st, subSegs, baseRate, anchorStage, anchorSubVirt);
      expect(inv.realTick).toBeCloseTo(tk, 5);
    }
  });

  it('enforces full_merge 1x & zero-segment physical redline while preserving all events under bridge_portal omega + local-rate weaving', () => {
    const pPack = makeSyntheticPack({
      packId: 'alpha_realm',
      title: '星穹纪元',
      originLabel: '2020-01-01',
      events: [
        { id: 'p_e1', title: '序幕启程', day: 10 },
        { id: 'p_e2', title: '空白中段暗记', day: 200 },
        { id: 'p_e3', title: '中盘集结', day: 500, classification: 'HARD' },
        { id: 'p_e4', title: '终局前夕', day: 620 },
      ],
    });
    const sPack = makeSyntheticPack({
      packId: 'beta_realm',
      title: '沧澜古邦',
      originLabel: '1090-01-01',
      events: [
        { id: 's_e1', title: '古邦黎明', day: 10 },
        { id: 's_e2', title: '尘封间章', day: 240 },
        { id: 's_e3', title: '高塔议会', day: 500, classification: 'HARD' },
        { id: 's_e4', title: '商队远行', day: 600 },
      ],
    });

    const subSegs: ConvergenceTimeSegment[] = [
      { id: 'sub_om', kind: 'omega', startTick: 30 * DAY, endTick: 470 * DAY, compressedMinutes: 18 * DAY },
      { id: 'sub_fast', kind: 'rate', startTick: 500 * DAY, endTick: 620 * DAY, rate: 2 },
    ];
    const mainSegs: ConvergenceTimeSegment[] = [
      { id: 'main_om', kind: 'omega', startTick: 30 * DAY, endTick: 470 * DAY, compressedMinutes: 18 * DAY },
    ];

    // 1. full_merge MUST lock timeRate = 1 and strip/ignore all secondary segments
    const mergedLocked = weaveWorldPacks(
      [
        { isPrimary: true, pack: pPack, label: '星穹纪元' },
        {
          worldKey: 'beta',
          isPrimary: false,
          pack: sPack,
          label: '沧澜古邦',
          timeRate: 3,
          segments: subSegs,
          calendarAlign: { mode: 'anchor_tick', anchorPrimaryTick: 500 * DAY, anchorSecondaryTick: 500 * DAY },
        },
      ],
      [{ id: 'l1', kind: 'full_merge', fromWorldKey: 'main', toWorldKey: 'beta', timing: 'present', atTick: 500 * DAY }],
    );
    expect(mergedLocked.ok).toBe(true);
    expect(mergedLocked.config!.worlds[1].timeRate).toBe(1);
    expect(mergedLocked.config!.worlds[1].segments).toBeUndefined();

    // Sanitizer also enforces full_merge zero-segment & 1x invariant on tampered configs
    const tampered = sanitizeConvergenceConfig({
      ...mergedLocked.config!,
      worlds: [
        mergedLocked.config!.worlds[0],
        { ...mergedLocked.config!.worlds[1], timeRate: 4, segments: subSegs },
      ],
    });
    expect(tampered!.worlds[1].timeRate).toBe(1);
    expect(tampered!.worlds[1].segments).toBeUndefined();

    // 2. bridge_portal preserves ALL events (including events inside omega folds!) with strictly monotonic mapped timestamps
    const parallelWoven = weaveWorldPacks(
      [
        { isPrimary: true, pack: pPack, label: '星穹纪元' },
        {
          worldKey: 'beta',
          isPrimary: false,
          pack: sPack,
          label: '沧澜古邦',
          timeRate: 1.5,
          segments: subSegs,
          calendarAlign: { mode: 'anchor_tick', anchorPrimaryTick: 500 * DAY, anchorSecondaryTick: 500 * DAY },
        },
      ],
      [{ id: 'l_bridge', kind: 'bridge_portal', fromWorldKey: 'main', toWorldKey: 'beta', timing: 'present', atTick: 500 * DAY }],
      { mainSegments: mainSegs, clockTick: 500 * DAY },
    );
    expect(parallelWoven.ok).toBe(true);
    expect(parallelWoven.config!.mainSegments).toHaveLength(1);
    expect(parallelWoven.config!.worlds[1].segments).toHaveLength(2);
    // Zero events deleted (4 primary + 4 secondary + 1 synth link = 9)
    expect(parallelWoven.pack!.events.length).toBe(9);
    const p2 = parallelWoven.loaded!.events.get('p_e2');
    const s2 = parallelWoven.loaded!.events.get('w_beta__s_e2');
    expect(p2).toBeDefined();
    expect(s2).toBeDefined();
    // Events inside compressed omega span remain strictly between start & end!
    const p1Tick = parallelWoven.loaded!.timeIndex.find((t) => t.id === 'p_e1')!.lo;
    const p2Tick = parallelWoven.loaded!.timeIndex.find((t) => t.id === 'p_e2')!.lo;
    const p3Tick = parallelWoven.loaded!.timeIndex.find((t) => t.id === 'p_e3')!.lo;
    expect(p1Tick).toBeLessThan(p2Tick);
    expect(p2Tick).toBeLessThan(p3Tick);
    // Compressed span p1..p3 should be dramatically shorter than original 490 days (~58 days)
    expect((p3Tick - p1Tick) / DAY).toBeLessThan(80);
  });

  it('analyzeWorldEraStructure isolates multi-century ancient outliers as discrete dots instead of fake 2,000-year solid bars', () => {
    const events: Array<{ id: string; title: string; day: number; classification?: 'HARD' | 'SOFT' }> = [
      // Ancient sparse outliers across 2,000 years (AD 0001, AD 0829, 1955)
      { id: 'anc_1', title: '远古创世铭文', day: -737000, classification: 'SOFT' },
      { id: 'anc_2', title: '中古失落手稿', day: -435000, classification: 'SOFT' },
      { id: 'anc_3', title: '旧时代遗留档案', day: -23700, classification: 'SOFT' },
      // Dense modern main plot (2019-2021, 30 events)
      ...Array.from({ length: 30 }, (_, i) => ({
        id: `mod_${i}`,
        title: `现代主线节点 #${i + 1}`,
        day: 0 + i * 18,
        classification: (i % 10 === 0 ? 'HARD' : 'SOFT') as 'HARD' | 'SOFT',
      })),
    ];
    const pack = makeSyntheticPack({
      packId: 'two_millennia_pack',
      title: '双千年编年测试',
      originLabel: '2019-06-01',
      startDay: -737005,
      endDay: 600,
      events,
    });
    const loaded = validatePackText(JSON.stringify(pack)).loaded!;
    const analysis = analyzeWorldEraStructure(loaded);

    expect(analysis.sparseOutliers.map((o) => o.id)).toEqual(['anc_1', 'anc_2', 'anc_3']);
    expect(analysis.clusters.length).toBeGreaterThanOrEqual(1);
    // NO cluster may span more than 10 years (zero fake 2,000-year solid bar!)
    for (const c of analysis.clusters) {
      expect(c.endTick - c.startTick).toBeLessThan(10 * 365 * DAY);
    }
    expect(extractWorldEraClusters(loaded)).toEqual(analysis.clusters);
  });

  it('deduplicates ST library imports by hash, detects merged multi-world packs, formats human-readable dates, and unifies 世界书解析 nav', async () => {
    // 1. Unified workspace nav naming
    expect(PRIMARY_WORKSPACE_ITEMS.find((i) => i.id === 'atlas')?.zh).toBe('世界书解析');

    // 2. ST Library deduplication keeping newest timestamp + merged multi-world tagging
    const deduped = deduplicateStLibraryEntries([
      { file: 'a1.json', title: '星穹纪元', packId: 'alpha', version: '1.0.0', hash: 'h_alpha', size: 10240, added: 1000 },
      { file: 'a2.json', title: '星穹纪元', packId: 'alpha', version: '1.0.0', hash: 'h_alpha', size: 10240, added: 4000 },
      { file: 'a3.json', title: '星穹纪元', packId: 'alpha', version: '1.0.0', hash: 'h_alpha', size: 10240, added: 2000 },
      { file: 'a4.json', title: '星穹纪元', packId: 'alpha', version: '1.0.0', hash: 'h_alpha', size: 10240, added: 3000 },
      { file: 'm1.json', title: '星穹纪元 × 沧澜古邦', packId: 'alpha__conv_beta', version: '1.0.0', hash: 'h_merged', size: 20480, added: 5000 },
    ]);
    expect(deduped).toHaveLength(2);
    expect(deduped[0].isMergedMultiWorld).toBe(true);
    expect(deduped[1].entry.hash).toBe('h_alpha');
    expect(deduped[1].entry.added).toBe(4000);
    expect(deduped[1].duplicateCount).toBe(4);
    expect(deduped[1].isMergedMultiWorld).toBe(false);

    // 3. Human-readable coverage labels (ZERO machine codes like 0-12-31 / D-737625 / D-1 23:59)
    const ancientLabel = formatHumanCoverageLabel({
      start: -737425 * DAY, // 2020-01-01 - 737425 days = 0000-12-31 (-1 day/min wrap of AD 0001-01-01)
      end: 366 * DAY, // 2020 is leap year -> 2021-01-01
      originLabel: '2020-01-01',
      eventCount: 100,
    });
    expect(ancientLabel).toBe('0001年 ～ 2021-01');
    expect(ancientLabel).not.toMatch(/\(D-?\d+\)|0-12-31/);

    const sandboxLabel = formatHumanCoverageLabel({
      start: -DAY,
      end: DAY,
      originLabel: '',
      eventCount: 0,
    });
    expect(sandboxLabel).toBe('无预设时间线（纯沙盒）');
    expect(sandboxLabel).not.toMatch(/D-1|23:59/);

    // 4. Merged multi-world detection & persistence in Mother Pack Store
    const p1 = makeSyntheticPack({ packId: 'alpha', title: '星穹纪元', events: [{ id: 'e1', title: '事件1', day: 5 }] });
    const p2 = makeSyntheticPack({ packId: 'beta', title: '沧澜古邦', originLabel: '1038-06-01', events: [{ id: 'e2', title: '事件2', day: 20000 }] });
    const woven = weaveWorldPacks(
      [
        { isPrimary: true, pack: p1, label: '星穹纪元' },
        { worldKey: 'beta', isPrimary: false, pack: p2, label: '沧澜古邦' },
      ],
      [{ id: 'l1', kind: 'bridge_portal', fromWorldKey: 'main', toWorldKey: 'beta', timing: 'present', atTick: 10 * DAY }],
    );
    expect(woven.ok).toBe(true);
    expect(detectMergedMultiWorldPack(p1).isMergedMultiWorld).toBe(false);
    expect(detectMergedMultiWorldPack(woven.pack!).isMergedMultiWorld).toBe(true);
    expect(detectMergedMultiWorldPack(woven.pack!).worldCount).toBe(2);

    const savedSingle = await saveMotherPack(JSON.stringify(p1), { owner: 'qa_test' });
    const savedMerged = await saveMotherPack(woven.packText!, { owner: 'qa_test' });
    expect(savedSingle.ok && savedMerged.ok).toBe(true);
    if (!savedSingle.ok || !savedMerged.ok) throw new Error('expected saved packs');
    const list = await listMotherPacks('qa_test');
    const mSingle = list.find((m) => m.id === savedSingle.meta.id)!;
    const mMerged = list.find((m) => m.id === savedMerged.meta.id)!;
    expect(isMotherMetaMergedMultiWorld(mSingle)).toBe(false);
    expect(isMotherMetaMergedMultiWorld(mMerged)).toBe(true);
    expect(mMerged.worldCount).toBe(2);
    expect(mSingle.coverageLabel).not.toMatch(/\(D-?\d+\)/);
  });

  it('buildSpacetimeSceneModel bends 3D conduit spinePoints into true Ω detour arches & skips full_merge segments', () => {
    const graph: SpacetimeGraphInput = {
      nowTick: 500 * DAY,
      origin: { y: 2020, m: 1, d: 1 },
      nodes: [
        { id: 'p_1', title: '主线起点', lane: 'SOFT', tick: 10 * DAY, when: '2020-01-11', summary: '' },
        { id: 'p_2', title: '主线中点', lane: 'HARD', tick: 500 * DAY, when: '2021-05-15', summary: '' },
        { id: 'p_3', title: '主线终点', lane: 'SOFT', tick: 700 * DAY, when: '2021-12-01', summary: '' },
        { id: 'w_beta__s_1', title: '副界起点', lane: 'SOFT', tick: 20 * DAY, when: '2020-01-21', summary: '' },
        { id: 'w_beta__s_2', title: '副界中点', lane: 'HARD', tick: 500 * DAY, when: '2021-05-15', summary: '' },
        { id: 'w_beta__s_3', title: '副界终点', lane: 'SOFT', tick: 680 * DAY, when: '2021-11-11', summary: '' },
      ],
      edges: [],
    };
    const conv: ConvergenceConfig = {
      version: 1,
      mainSegments: [
        { id: 'm_om', kind: 'omega', startTick: 30 * DAY, endTick: 460 * DAY, compressedMinutes: 18 * DAY },
      ],
      segmentClockTick: 500 * DAY,
      worlds: [
        { worldKey: 'main', isPrimary: true, label: '星穹纪元', packId: 'alpha', packVersion: '1.0.0', colorHex: '#38bdf8', calendarAlign: { mode: 'same_origin' }, offsetMinutes: 0, timeRate: 1 },
        {
          worldKey: 'beta',
          isPrimary: false,
          label: '沧澜古邦',
          packId: 'beta',
          packVersion: '1.0.0',
          colorHex: '#f472b6',
          calendarAlign: { mode: 'anchor_tick', anchorPrimaryTick: 500 * DAY, anchorSecondaryTick: 500 * DAY },
          offsetMinutes: 0,
          timeRate: 1,
          segments: [
            { id: 's_om', kind: 'omega', startTick: 40 * DAY, endTick: 450 * DAY, compressedMinutes: 18 * DAY },
            { id: 's_fast', kind: 'rate', startTick: 510 * DAY, endTick: 650 * DAY, rate: 2 },
          ],
        },
      ],
      links: [{ id: 'l1', kind: 'bridge_portal', fromWorldKey: 'main', toWorldKey: 'beta', timing: 'present', atTick: 500 * DAY }],
    };

    const baseModel = buildSpacetimeSceneModel(graph, {
      mode: 'current',
      spoilers: true,
      convergence: { ...conv, mainSegments: undefined, worlds: conv.worlds.map((w) => ({ ...w, segments: undefined })) },
    });
    const omegaModel = buildSpacetimeSceneModel(graph, {
      mode: 'current',
      spoilers: true,
      convergence: conv,
    });

    const mainC = omegaModel.conduits.find((c) => c.id === 'main')!;
    const betaC = omegaModel.conduits.find((c) => c.id === 'beta')!;
    expect(mainC.timeSegments).toHaveLength(1);
    expect(mainC.timeSegments![0].kind).toBe('omega');
    expect(mainC.timeSegments![0].label).toContain('Ω 绕行');
    expect(mainC.timeSegments![0].label).toContain('历史完整保留');

    expect(betaC.timeSegments).toHaveLength(2);
    expect(betaC.timeSegments!.some((s) => s.kind === 'omega')).toBe(true);
    expect(betaC.timeSegments!.some((s) => s.kind === 'rate' && s.rate === 2)).toBe(true);

    // Verify genuine 3D geometric arch deflection at apex vs smooth baseline conduit!
    const baseMain = baseModel.conduits.find((c) => c.id === 'main')!;
    const segM = mainC.timeSegments![0];
    const midU = (segM.startU + segM.endU) * 0.5;
    const pBase = spinePointAt(midU, baseMain);
    const pArch = spinePointAt(midU, mainC);
    const dist = Math.hypot(pArch.x - pBase.x, pArch.y - pBase.y, pArch.z - pBase.z);
    expect(dist).toBeGreaterThan(2.0);
  });
});
