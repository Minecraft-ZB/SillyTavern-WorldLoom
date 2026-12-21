import { beforeEach, describe, expect, it } from 'vitest';
import {
  MAX_CONVERGENCE_WORLDS,
  sha256,
  validatePackText,
  weaveWorldPacks,
  type WeaveWorldInput,
  type ConvergenceLink,
} from '../../src/core';
import { groupWorldbookEntries, type GroupableEntry } from '../../src/hosts/sillytavern/atlas-groups';
import type { Cache, Item } from '../../src/hosts/sillytavern/atlas-pipeline';
import type { Scan, Unit } from '../../src/hosts/sillytavern/atlas-source';
import {
  ANCHOR_GROUP_KEY,
  buildReadingScopeForBucket,
  clearAtlasSplitSessionMemoryForTests,
  computeSplitBookHash,
  detectDisabledMultiWorldHint,
  detectShortFullNamePairs,
  executeSplitToMotherPacks,
  groupEntriesForMultiWorldSplit,
  isSystemRuleGroupLabel,
  sortGroupsForWizardDisplay,
  splitAtlasCacheByGroups,
  splitCanonPackByGroups,
  suggestDefaultGroupRoles,
  summarizeSkippedSplitEntries,
  validateSplitPlan,
  type SplitGroupRole,
  type SplitMergeMap,
} from '../../src/hosts/sillytavern/atlas-multiworld-split';
import {
  clearMotherPackMemoryFallbackForTests,
  detectMergedMultiWorldPack,
  findMotherPacksBySplitKeys,
  isMotherMetaMergedMultiWorld,
  listMotherPacks,
} from '../../src/hosts/sillytavern/mother-pack-store';

function makeUnit(book: string, uid: number, title: string, body: string): Unit {
  const hash = sha256(`${book}#${uid}:${title}:${body}`);
  return {
    hash,
    body,
    lane: '综合',
    keys: [title],
    refs: [{ book, uid: String(uid), title, part: 1 }],
  };
}

function makeApprovedBlock(items: Item[]) {
  return {
    items,
    skip: '',
    reviewed: true,
    approved: true,
    issues: [],
    model: 'test',
    reviewer: 'test',
  };
}

function makeItem(partial: Partial<Item> & Pick<Item, 'kind' | 'name' | 'text' | 'quote'>): Item {
  return {
    people: [],
    keys: [],
    condition: '',
    result: '',
    place: '',
    day: null,
    time: '',
    exclude: false,
    ...partial,
  };
}

interface StressFixture {
  bookTitle: string;
  units: Unit[];
  rawEntries: NonNullable<Scan['rawEntries']>;
  cache: Cache;
  groupEntries: GroupableEntry[];
  disabledCount: number;
}

/**
 * Build a 100% synthetic, franchise-free 12-group 620-entry stress fixture:
 * - 420+ disabled entries across sub-world branches
 * - 2 shared rule groups (including 1 rogue `history` item to assert zero event duplication)
 * - 1 ignore group (regex/status-bar) with sentinel entity/event to assert zero leakage
 * - 1 dense 300-event plot group (Year 2020)
 * - 1 secondary plot group in a distinct calendar era (Year 1097)
 * - 1 0-event pure sandbox group using suffix naming (`条目 - 晨雾自由港`)
 * - 1 long-title group sharing character name `阿尔法` with primary to prove 0 weave ID collision
 * - 5 additional candidate world groups so total candidate worlds > MAX_CONVERGENCE_WORLDS (8)
 */
function buildStressFixture(): StressFixture {
  const bookTitle = '星环多界合集测试书';
  const units: Unit[] = [];
  const rawEntries: NonNullable<Scan['rawEntries']> = [];
  const cache: Cache = {};
  const groupEntries: GroupableEntry[] = [];
  let uid = 1;
  let disabledCount = 0;

  const pushEntry = (title: string, body: string, enabled: boolean, items?: Item[]) => {
    const curUid = uid++;
    if (!enabled) disabledCount++;
    const u = makeUnit(bookTitle, curUid, title, body);
    rawEntries.push({
      book: bookTitle,
      uid: curUid,
      title,
      keys: [title],
      content: body,
      enabled,
      unitHashes: [u.hash],
    });
    units.push(u);
    groupEntries.push({
      key: u.hash,
      title,
      enabled,
      unitId: u.hash,
    });
    if (items) {
      cache[u.hash] = makeApprovedBlock(items);
    }
  };

  // Group 1 (Primary candidate, enabled): 霜港纪元 — 300 dense timed events (Year 2020) + character 阿尔法
  pushEntry(
    '霜港纪元 - 人物：阿尔法',
    '霜港纪元的守塔人阿尔法常驻北港灯塔，负责监测潮汐异常。',
    true,
    [
      makeItem({
        kind: 'person',
        name: '阿尔法',
        text: '霜港北港灯塔守塔人，负责监测潮汐异常。',
        quote: '霜港纪元的守塔人阿尔法常驻北港灯塔',
      }),
      makeItem({
        kind: 'place',
        name: '北港灯塔',
        text: '霜港北端的百年航标塔。',
        quote: '常驻北港灯塔',
      }),
    ],
  );
  for (let i = 0; i < 300; i++) {
    const month = String((i % 12) + 1).padStart(2, '0');
    const day = String((i % 27) + 1).padStart(2, '0');
    const dateStr = `2020-${month}-${day}`;
    const body = `${dateStr}，霜港编年记录第 ${i + 1} 号事件：阿尔法在北港灯塔完成第 ${i + 1} 次信号巡检。`;
    const enabled = i < 150;
    pushEntry(
      `霜港纪元 - 编年事件${String(i + 1).padStart(3, '0')}`,
      body,
      enabled,
      [
        makeItem({
          kind: 'history',
          name: `霜港巡检事件${i + 1}`,
          text: `阿尔法完成第 ${i + 1} 次信号巡检。`,
          quote: `霜港编年记录第 ${i + 1} 号事件`,
          people: ['阿尔法'],
          place: '北港灯塔',
          result: `第 ${i + 1} 次巡检无异常`,
          day: i,
          time: '09:00',
        }),
      ],
    );
  }

  // Group 2 (Secondary candidate, mostly disabled, distinct era 1097): 星海联域
  pushEntry(
    '星海联域 - 人物：贝塔',
    '星海联域的航道领航员贝塔驻守在深空驿站。',
    false,
    [
      makeItem({
        kind: 'person',
        name: '贝塔',
        text: '星海联域深空驿站领航员。',
        quote: '星海联域的航道领航员贝塔驻守在深空驿站',
      }),
      makeItem({
        kind: 'place',
        name: '深空驿站',
        text: '星海联域外环补给站。',
        quote: '驻守在深空驿站',
      }),
    ],
  );
  for (let i = 0; i < 35; i++) {
    const day = String((i % 25) + 1).padStart(2, '0');
    const dateStr = `1097-03-${day}`;
    const body = `${dateStr}，星海联域航志第 ${i + 1} 条：贝塔在深空驿站校准跃迁灯标。`;
    pushEntry(
      `星海联域 - 航志${String(i + 1).padStart(2, '0')}`,
      body,
      false,
      [
        makeItem({
          kind: 'history',
          name: `星海校准${i + 1}`,
          text: `贝塔校准第 ${i + 1} 座跃迁灯标。`,
          quote: `星海联域航志第 ${i + 1} 条`,
          people: ['贝塔'],
          place: '深空驿站',
          result: '航标校准完毕',
          day: i,
          time: '14:30',
        }),
      ],
    );
  }

  // Group 3 (0-event pure sandbox, SUFFIX style `xxx - 晨雾自由港`): entities + rules only
  for (let i = 0; i < 18; i++) {
    const isPerson = i < 6;
    const body = isPerson
      ? `晨雾自由港的商队成员雾行者${i + 1}在港口自由集市往来交易。`
      : `晨雾自由港通行条款第 ${i + 1} 条：凡入港商船须在雾钟敲响前登记货单。`;
    pushEntry(
      `${isPerson ? `人物档案${i + 1}` : `自由港条例${i + 1}`} - 晨雾自由港`,
      body,
      false,
      [
        isPerson
          ? makeItem({
              kind: 'person',
              name: `雾行者${i + 1}`,
              text: '自由港商队成员。',
              quote: `雾行者${i + 1}在港口自由集市往来交易`,
            })
          : makeItem({
              kind: 'rule',
              name: `自由港条例${i + 1}`,
              text: `入港商船须登记第 ${i + 1} 类货单。`,
              quote: `晨雾自由港通行条款第 ${i + 1} 条`,
              keys: ['晨雾自由港', `货单${i + 1}`],
            }),
      ],
    );
  }

  // Group 4 (Long title + duplicate character name `阿尔法`):
  const longGroupPrefix = '云渊长廊超长界域名称测试之无尽星塔编年史卷轴';
  pushEntry(
    `${longGroupPrefix} - 人物：阿尔法`,
    '云渊长廊的星塔学者阿尔法常年在观星回廊整理古籍。',
    false,
    [
      makeItem({
        kind: 'person',
        name: '阿尔法',
        text: '云渊长廊星塔学者（与霜港阿尔法为同名不同世界人物）。',
        quote: '云渊长廊的星塔学者阿尔法常年在观星回廊整理古籍',
      }),
      makeItem({
        kind: 'place',
        name: '观星回廊',
        text: '云渊长廊高层的星象资料室。',
        quote: '常年在观星回廊整理古籍',
      }),
    ],
  );
  for (let i = 0; i < 12; i++) {
    const body = `2025-05-${String(i + 1).padStart(2, '0')}，云渊长廊纪事${i + 1}：学者阿尔法译出古星图残页。`;
    pushEntry(
      `${longGroupPrefix} - 纪事${i + 1}`,
      body,
      false,
      [
        makeItem({
          kind: 'history',
          name: `云渊译图${i + 1}`,
          text: `学者阿尔法译出第 ${i + 1} 份古星图残页。`,
          quote: `云渊长廊纪事${i + 1}`,
          people: ['阿尔法'],
          place: '观星回廊',
          result: '残页归档完成',
          day: i,
          time: '11:00',
        }),
      ],
    );
  }

  // Groups 5..9 (5 more disabled world branches -> total 9 candidate worlds > MAX_CONVERGENCE_WORLDS=8)
  const extraWorldNames = ['裂隙荒原', '翡翠城邦', '穹顶工坊', '潮汐群岛', '赤沙王庭'];
  for (const wName of extraWorldNames) {
    for (let i = 0; i < 40; i++) {
      const body = `${wName}基础条文与风物志第 ${i + 1} 节：记载${wName}的地理、城镇与旅人守则。`;
      pushEntry(
        `${wName} - 风物志${String(i + 1).padStart(2, '0')}`,
        body,
        false,
        i < 2
          ? [
              makeItem({
                kind: 'place',
                name: `${wName}据点${i + 1}`,
                text: `${wName}的重要城镇据点。`,
                quote: `记载${wName}的地理、城镇与旅人守则`,
              }),
            ]
          : undefined,
      );
    }
  }

  // Group 10 (Shared rule group #1): 通用规则 — includes rules, a shared place, AND 1 rogue history event!
  for (let i = 0; i < 16; i++) {
    const isRogueEvent = i === 0;
    const body = isRogueEvent
      ? '2019-01-01，共享历法纪念日：这是写在通用规则组里的误放历史事件，绝不能复制到每个世界。'
      : `通用世界法则第 ${i} 条：能量守恒与跨界传送需要经过锚点校验。`;
    pushEntry(
      `通用规则 - 法则${String(i + 1).padStart(2, '0')}`,
      body,
      true,
      [
        isRogueEvent
          ? makeItem({
              kind: 'history',
              name: '共享组误放的重复剧情事件',
              text: '此事件位于共享规则组，不应重复复制进每个拆出世界。',
              quote: '共享历法纪念日',
              day: 0,
              time: '08:00',
            })
          : makeItem({
              kind: 'rule',
              name: `通用法则${i}`,
              text: `跨界传送第 ${i} 号锚点校验法则。`,
              quote: `通用世界法则第 ${i} 条`,
              keys: ['跨界传送', `法则${i}`],
            }),
      ],
    );
  }

  // Group 11 (Shared rule group #2): 世界设定总览 — shared entity & item
  for (let i = 0; i < 12; i++) {
    const body = `世界设定总览第 ${i + 1} 条：所有旅人携带的共用器物「指南星盘${i + 1}」可在任意界域指向北极。`;
    pushEntry(
      `世界设定总览 - 器物${String(i + 1).padStart(2, '0')}`,
      body,
      true,
      [
        makeItem({
          kind: 'item',
          name: `指南星盘${i + 1}`,
          text: '可在任意界域指向北极的共用器物。',
          quote: `共用器物「指南星盘${i + 1}」`,
        }),
      ],
    );
  }

  // Group 12 (Ignore group): 输出格式与状态栏正则 — sentinel entity & sentinel event that MUST NOT leak!
  for (let i = 0; i < 25; i++) {
    const body = `状态栏渲染模板第 ${i + 1} 项：绝密不应泄漏体在绝密不应泄漏事件中渲染折叠框。`;
    pushEntry(
      `输出格式与状态栏正则 - 模板${String(i + 1).padStart(2, '0')}`,
      body,
      i < 5,
      i === 0
        ? [
            makeItem({
              kind: 'person',
              name: '绝密不应泄漏体',
              text: '仅存在于忽略分组中的测试实体。',
              quote: '绝密不应泄漏体',
            }),
            makeItem({
              kind: 'history',
              name: '绝密不应泄漏事件',
              text: '仅存在于忽略分组中的测试事件。',
              quote: '绝密不应泄漏事件',
              people: ['绝密不应泄漏体'],
              day: 1,
              time: '12:00',
            }),
          ]
        : undefined,
    );
  }

  return { bookTitle, units, rawEntries, cache, groupEntries, disabledCount };
}

describe('M28.6 One-Book Multi-World Group Splitter (stress & invariants)', () => {
  beforeEach(() => {
    clearMotherPackMemoryFallbackForTests();
    clearAtlasSplitSessionMemoryForTests();
  });

  it('detects disabled multi-world branches at 0 cost before includeDisabled is enabled', () => {
    const fx = buildStressFixture();
    expect(fx.units.length).toBeGreaterThanOrEqual(600);
    expect(fx.disabledCount).toBeGreaterThanOrEqual(400);

    const hintBefore = detectDisabledMultiWorldHint(
      { disabled: fx.disabledCount, total: fx.rawEntries.length, rawEntries: fx.rawEntries },
      false,
    );
    expect(hintBefore.shouldSuggest).toBe(true);
    expect(hintBefore.disabledCount).toBe(fx.disabledCount);
    expect(hintBefore.message).toContain('已停用分支');

    const hintWhenIncluded = detectDisabledMultiWorldHint(
      { disabled: fx.disabledCount, total: fx.rawEntries.length, rawEntries: fx.rawEntries },
      true,
    );
    expect(hintWhenIncluded.shouldSuggest).toBe(false);
  });

  it('produces valid 0-cost smart defaults, recognizes prefix+suffix groups, and enforces the 8-world track cap', () => {
    const fx = buildStressFixture();
    const summary = groupWorldbookEntries(fx.groupEntries);
    expect(summary.meaningfulGroupCount).toBeGreaterThanOrEqual(12);

    const labels = summary.groups.map((g) => g.label);
    expect(labels).toContain('霜港纪元');
    expect(labels).toContain('星海联域');
    expect(labels).toContain('晨雾自由港'); // suffix style `xxx - B`
    expect(labels).toContain('通用规则');
    expect(labels).toContain('世界设定总览');
    expect(labels).toContain('输出格式与状态栏正则');

    const defaults = suggestDefaultGroupRoles(summary);
    const byLabel = (lbl: string) => summary.groups.find((g) => g.label === lbl)!;

    expect(defaults[byLabel('霜港纪元').key]).toBe('primary');
    expect(defaults[byLabel('通用规则').key]).toBe('shared');
    expect(defaults[byLabel('世界设定总览').key]).toBe('shared');
    expect(defaults[byLabel('输出格式与状态栏正则').key]).toBe('ignore');

    // Default suggestion must ALWAYS be immediately valid (<= MAX_CONVERGENCE_WORLDS = 8 tracks)
    const defaultPlan = validateSplitPlan(summary, defaults);
    expect(defaultPlan.valid).toBe(true);
    expect(defaultPlan.totalTracks).toBeLessThanOrEqual(MAX_CONVERGENCE_WORLDS);
    expect(defaultPlan.errors).toHaveLength(0);

    // Explicitly assigning 1 primary + 8 secondary = 9 tracks MUST be blocked with plain-Chinese error
    const overLimitRoles: Record<string, SplitGroupRole> = { ...defaults };
    let secAssigned = 0;
    for (const g of summary.groups) {
      if (g.label === '霜港纪元') {
        overLimitRoles[g.key] = 'primary';
      } else if (g.label !== '通用规则' && g.label !== '世界设定总览' && g.label !== '输出格式与状态栏正则') {
        overLimitRoles[g.key] = 'secondary';
        secAssigned++;
      }
    }
    expect(secAssigned).toBeGreaterThanOrEqual(8);
    const blockedPlan = validateSplitPlan(summary, overLimitRoles);
    expect(blockedPlan.valid).toBe(false);
    expect(blockedPlan.errors.some((e) => e.includes('超出上限') && e.includes('8'))).toBe(true);

    // 0 primary groups MUST also be blocked
    const noPrimaryRoles: Record<string, SplitGroupRole> = {};
    for (const g of summary.groups) noPrimaryRoles[g.key] = 'ignore';
    const noPrimaryPlan = validateSplitPlan(summary, noPrimaryRoles);
    expect(noPrimaryPlan.valid).toBe(false);
    expect(noPrimaryPlan.errors.some((e) => e.includes('主世界'))).toBe(true);
  });

  it('Mode B: builds exact reading scope (target + shared, excluding ignore and other worlds)', () => {
    const fx = buildStressFixture();
    const summary = groupWorldbookEntries(fx.groupEntries);
    const byLabel = (lbl: string) => summary.groups.find((g) => g.label === lbl)!;

    const roles: Record<string, SplitGroupRole> = {};
    for (const g of summary.groups) roles[g.key] = 'ignore';
    roles[byLabel('霜港纪元').key] = 'primary';
    roles[byLabel('星海联域').key] = 'secondary';
    roles[byLabel('通用规则').key] = 'shared';
    roles[byLabel('世界设定总览').key] = 'shared';

    const secScope = buildReadingScopeForBucket(summary, roles, byLabel('星海联域').key);
    expect(secScope.keys.has(byLabel('星海联域').key)).toBe(true);
    expect(secScope.keys.has(byLabel('通用规则').key)).toBe(true);
    expect(secScope.keys.has(byLabel('世界设定总览').key)).toBe(true);
    expect(secScope.keys.has(byLabel('霜港纪元').key)).toBe(false);
    expect(secScope.keys.has(byLabel('输出格式与状态栏正则').key)).toBe(false);
  });

  it('Mode A1 stress split: 300-event primary + distinct-era secondary + 0-event pure sandbox + long-title dup-name, shared rules without duplicate events, 0 ignore leakage, and 0-collision weaveWorldPacks', async () => {
    const fx = buildStressFixture();
    const summary = groupWorldbookEntries(fx.groupEntries);
    const byLabel = (lbl: string) => summary.groups.find((g) => g.label === lbl)!;
    const longGroup = summary.groups.find((g) => g.label.includes('云渊长廊'))!;
    expect(longGroup).toBeDefined();

    const roles: Record<string, SplitGroupRole> = {};
    for (const g of summary.groups) roles[g.key] = 'ignore';
    roles[byLabel('霜港纪元').key] = 'primary';
    roles[byLabel('星海联域').key] = 'secondary';
    roles[byLabel('晨雾自由港').key] = 'secondary';
    roles[longGroup.key] = 'secondary';
    roles[byLabel('通用规则').key] = 'shared';
    roles[byLabel('世界设定总览').key] = 'shared';
    roles[byLabel('输出格式与状态栏正则').key] = 'ignore';

    const sourceBookHash = computeSplitBookHash(fx.bookTitle, fx.units.map((u) => u.hash));
    const bundle = splitAtlasCacheByGroups({
      bookTitle: fx.bookTitle,
      sourceBookHash,
      units: fx.units,
      cache: fx.cache,
      groupSummary: summary,
      roles,
    });

    expect(bundle.ok, bundle.errors.join(' | ')).toBe(true);
    expect(bundle.worlds).toHaveLength(4);

    const primary = bundle.worlds.find((w) => w.role === 'primary')!;
    const starSea = bundle.worlds.find((w) => w.title.includes('星海联域'))!;
    const sandbox = bundle.worlds.find((w) => w.title.includes('晨雾自由港'))!;
    const longWorld = bundle.worlds.find((w) => w.title.includes('云渊长廊'))!;

    expect(primary.eventCount).toBe(300);
    expect(primary.pack.calendar.origin_label).toContain('2020');

    expect(starSea.eventCount).toBe(35);
    expect(starSea.pack.calendar.origin_label).toContain('1097');

    // Pure sandbox check
    expect(sandbox.eventCount).toBe(0);
    expect(sandbox.isPureSandbox).toBe(true);
    expect(sandbox.coverageLabel).toBe('无预设时间线（纯沙盒）');
    expect(sandbox.entityCount).toBeGreaterThan(5);
    expect(sandbox.hintCount).toBeGreaterThan(10);

    // Every split world MUST pass validatePackText, be single-world, attach shared rules/items WITHOUT duplicating shared plot events, and have 0 ignore leakage!
    const packIds = new Set<string>();
    for (const w of bundle.worlds) {
      const v = validatePackText(w.packText);
      expect(v.ok, `pack ${w.title} invalid: ${v.errors.map((e) => e.message).join(';')}`).toBe(true);
      expect(detectMergedMultiWorldPack(w.pack, w.packText).isMergedMultiWorld).toBe(false);
      expect(packIds.has(w.pack.pack_id)).toBe(false);
      packIds.add(w.pack.pack_id);

      // Shared rule & item attached to every world
      expect(w.pack.sandbox?.hints.some((h) => h.title.includes('通用法则'))).toBe(true);
      expect(w.pack.entities.some((e) => e.name.includes('指南星盘'))).toBe(true);

      // Rogue `history` event inside shared group MUST NOT be duplicated into any world!
      expect(w.pack.events.some((ev) => ev.title.includes('共享组误放'))).toBe(false);

      // Ignore group MUST have 0 leakage!
      expect(w.packText).not.toContain('绝密不应泄漏体');
      expect(w.packText).not.toContain('绝密不应泄漏事件');
    }

    // Both primary and longWorld have entity `阿尔法`; feeding all 4 split worlds into `weaveWorldPacks` MUST succeed with 0 ID collision!
    expect(primary.pack.entities.some((e) => e.name === '阿尔法')).toBe(true);
    expect(longWorld.pack.entities.some((e) => e.name === '阿尔法')).toBe(true);

    const weaveInputs: WeaveWorldInput[] = [
      { worldKey: 'main', isPrimary: true, pack: primary.pack, label: primary.title, colorHex: '#6366f1' },
      { worldKey: 'starsea', isPrimary: false, pack: starSea.pack, label: starSea.title, colorHex: '#10b981' },
      { worldKey: 'sandbox', isPrimary: false, pack: sandbox.pack, label: sandbox.title, colorHex: '#f59e0b' },
      { worldKey: 'cloud', isPrimary: false, pack: longWorld.pack, label: longWorld.title, colorHex: '#ec4899' },
    ];
    const weaveLinks: ConvergenceLink[] = [
      { id: 'link_starsea', kind: 'bridge_portal', fromWorldKey: 'main', toWorldKey: 'starsea', timing: 'past', atTick: 480 },
      { id: 'link_sandbox', kind: 'full_merge', fromWorldKey: 'main', toWorldKey: 'sandbox', timing: 'past', atTick: 480 },
      { id: 'link_cloud', kind: 'bridge_portal', fromWorldKey: 'main', toWorldKey: 'cloud', timing: 'past', atTick: 480 },
    ];
    const woven = weaveWorldPacks(weaveInputs, weaveLinks);
    expect(woven.ok, woven.errors.map((e) => e.message).join('; ')).toBe(true);
    expect(woven.packText).toBeTruthy();
    expect(validatePackText(woven.packText!).ok).toBe(true);

    // Persist to Mother World Pack Library + verify idempotent overwrite vs save_as
    const receipt1 = await executeSplitToMotherPacks(bundle, { owner: 'tester-m286', onSplitConflict: 'overwrite' });
    expect(receipt1.ok, receipt1.errors.join(';')).toBe(true);
    expect(receipt1.items).toHaveLength(4);
    expect(receipt1.primaryMotherId).toBeTruthy();
    expect(receipt1.secondaryMotherIds).toHaveLength(3);

    const listed1 = await listMotherPacks('tester-m286');
    expect(listed1).toHaveLength(4);
    for (const meta of listed1) {
      expect(meta.sourceKind).toBe('split');
      expect(meta.splitSourceBook).toBe(fx.bookTitle);
      expect(meta.splitKey).toBeTruthy();
      expect(isMotherMetaMergedMultiWorld(meta)).toBe(false);
    }

    // Lookup by splitKeys finds all 4 existing records
    const matched = await findMotherPacksBySplitKeys(
      bundle.worlds.map((w) => w.splitKey),
      'tester-m286',
    );
    expect(matched.size).toBe(4);

    // Re-splitting identical content deduplicates without adding duplicates
    const receipt2 = await executeSplitToMotherPacks(bundle, { owner: 'tester-m286', onSplitConflict: 'overwrite' });
    expect(receipt2.ok).toBe(true);
    expect(receipt2.items.every((it) => it.deduplicated)).toBe(true);
    expect((await listMotherPacks('tester-m286')).length).toBe(4);

    // Re-splitting updated content with `overwrite` updates in-place keeping the exact same IDs (0 duplicates!)
    const mutatedBundle = {
      ...bundle,
      worlds: bundle.worlds.map((w) => {
        if (w.role !== 'primary') return w;
        const pClone = JSON.parse(w.packText);
        pClone.description = '更新后的霜港纪元描述';
        const nextText = JSON.stringify(pClone, null, 2);
        return { ...w, packText: nextText, pack: pClone };
      }),
    };
    const receiptOverwrite = await executeSplitToMotherPacks(mutatedBundle, {
      owner: 'tester-m286',
      onSplitConflict: 'overwrite',
    });
    expect(receiptOverwrite.ok).toBe(true);
    expect(receiptOverwrite.primaryMotherId).toBe(receipt1.primaryMotherId);
    expect(receiptOverwrite.items.find((it) => it.artifact.role === 'primary')?.overwritten).toBe(true);
    expect((await listMotherPacks('tester-m286')).length).toBe(4);

    // Re-splitting mutated content with `save_as` creates a new mother pack instead of overwriting
    const mutatedAgain = {
      ...bundle,
      worlds: bundle.worlds.slice(0, 1).map((w) => {
        const pClone = JSON.parse(w.packText);
        pClone.description = '另存新包的霜港纪元描述';
        return { ...w, packText: JSON.stringify(pClone, null, 2), pack: pClone };
      }),
    };
    const receiptSaveAs = await executeSplitToMotherPacks(mutatedAgain, {
      owner: 'tester-m286',
      onSplitConflict: 'save_as',
    });
    expect(receiptSaveAs.ok).toBe(true);
    expect(receiptSaveAs.primaryMotherId).not.toBe(receipt1.primaryMotherId);
    expect((await listMotherPacks('tester-m286')).length).toBe(5);
  });

  it('Mode A2: splits an already-built CanonPack cleanly via source_refs tracing (shared rules attached, shared events excluded, ignore zero-leak, pure sandbox supported)', () => {
    const entries: GroupableEntry[] = [
      { key: 'u_main_1', title: '灰烬半岛 - 主线序幕', enabled: true, unitId: 'u_main_1' },
      { key: 'u_main_2', title: '灰烬半岛 - 人物设定', enabled: true, unitId: 'u_main_2' },
      { key: 'u_sub_1', title: '极光冰原 - 人物档案', enabled: true, unitId: 'u_sub_1' },
      { key: 'u_sub_2', title: '极光冰原 - 寒冬条约', enabled: true, unitId: 'u_sub_2' },
      { key: 'u_shared_1', title: '通用规则 - 世界法则', enabled: true, unitId: 'u_shared_1' },
      { key: 'u_shared_2', title: '通用规则 - 误放历史', enabled: true, unitId: 'u_shared_2' },
      { key: 'u_ign_1', title: '状态栏正则 - 隐藏设定', enabled: true, unitId: 'u_ign_1' },
      { key: 'u_ign_2', title: '状态栏正则 - 隐藏剧情', enabled: true, unitId: 'u_ign_2' },
    ];
    const summary = groupWorldbookEntries(entries);
    const byLabel = (lbl: string) => summary.groups.find((g) => g.label === lbl)!;

    const roles: Record<string, SplitGroupRole> = {
      [byLabel('灰烬半岛').key]: 'primary',
      [byLabel('极光冰原').key]: 'secondary',
      [byLabel('通用规则').key]: 'shared',
      [byLabel('状态栏正则').key]: 'ignore',
    };

    const sourceToGroup = new Map<string, string>([
      ['src_main_1', byLabel('灰烬半岛').key],
      ['src_sub_1', byLabel('极光冰原').key],
      ['src_shared_1', byLabel('通用规则').key],
      ['src_ign_1', byLabel('状态栏正则').key],
    ]);

    const combinedPack = {
      schema_version: '2.0.0' as const,
      pack_id: 'world_combined_source_test',
      pack_version: '1.0.0',
      title: '多界合集历史包',
      language: 'zh',
      description: '已构建的单包测试',
      calendar: {
        system: 'relative_day' as const,
        origin_label: '2022-04-01',
        day_length_minutes: 1440 as const,
        time_zone_label: '当地时间',
        notes: '',
      },
      coverage: { start: { day: -1, minute: 1439 }, end: { day: 10, minute: 1439 }, notes: '' },
      sources: [
        { id: 'author', title: '基准来源', locator: 'base', kind: 'editorial', notes: '' },
        { id: 'src_main_1', title: '灰烬半岛 - 主线序幕', locator: 'book · #1', kind: 'primary', notes: '' },
        { id: 'src_sub_1', title: '极光冰原 - 人物档案', locator: 'book · #2', kind: 'primary', notes: '' },
        { id: 'src_shared_1', title: '通用规则 - 世界法则', locator: 'book · #3', kind: 'primary', notes: '' },
        { id: 'src_ign_1', title: '状态栏正则 - 隐藏设定', locator: 'book · #4', kind: 'primary', notes: '' },
      ],
      predicates: [{ id: 'exists', description: '是否存在', value_type: 'boolean' as const }],
      entities: [
        { id: 'world', kind: 'world' as const, name: '合集世界', aliases: [], static_description: '合集', source_refs: ['author'] },
        { id: 'p_ash', kind: 'person' as const, name: '灰烬旅者', aliases: [], static_description: '灰烬半岛人物', source_refs: ['src_main_1'] },
        { id: 'p_ice', kind: 'person' as const, name: '冰原守望者', aliases: [], static_description: '极光冰原人物', source_refs: ['src_sub_1'] },
        { id: 'obj_shared', kind: 'object' as const, name: '通用传讯符', aliases: [], static_description: '跨界共用物品', source_refs: ['src_shared_1'] },
        { id: 'p_ign', kind: 'person' as const, name: '忽略测试幽灵', aliases: [], static_description: '不应泄漏', source_refs: ['src_ign_1'] },
      ],
      initial_state: {
        at: { day: -1, minute: 1439 },
        facts: [{ fact: { entity_id: 'world', predicate: 'exists', value: true }, source_refs: ['author'], note: '' }],
      },
      arcs: [],
      events: [
        {
          id: 'ev_main_1',
          title: '灰烬港口启航',
          summary: '灰烬旅者从港口启航。',
          classification: 'SOFT' as const,
          required_description: null,
          when: { earliest: { day: 1, minute: 480 }, latest: { day: 1, minute: 480 }, precision: 'minute' as const, label: '第 1 天', basis: 'documented' as const, notes: '' },
          entity_ids: ['p_ash'],
          location_ids: [],
          arc_id: null,
          canonical_preconditions: { all: [] },
          outcomes: [],
          canonical_effects: [],
          visibility: { mode: 'public' as const, knower_ids: [] },
          participation: { offer: 'when_relevant' as const, hook: '港口启航' },
          source_refs: ['src_main_1'],
          author_note: '',
        },
        {
          id: 'ev_shared_rogue',
          title: '共享规则组误放事件',
          summary: '不应进入任何拆出世界。',
          classification: 'SOFT' as const,
          required_description: null,
          when: { earliest: { day: 2, minute: 480 }, latest: { day: 2, minute: 480 }, precision: 'minute' as const, label: '第 2 天', basis: 'documented' as const, notes: '' },
          entity_ids: ['obj_shared'],
          location_ids: [],
          arc_id: null,
          canonical_preconditions: { all: [] },
          outcomes: [],
          canonical_effects: [],
          visibility: { mode: 'public' as const, knower_ids: [] },
          participation: { offer: 'when_relevant' as const, hook: '' },
          source_refs: ['src_shared_1'],
          author_note: '',
        },
        {
          id: 'ev_ign_1',
          title: '忽略组不应泄漏事件',
          summary: '不应泄漏。',
          classification: 'SOFT' as const,
          required_description: null,
          when: { earliest: { day: 3, minute: 480 }, latest: { day: 3, minute: 480 }, precision: 'minute' as const, label: '第 3 天', basis: 'documented' as const, notes: '' },
          entity_ids: ['p_ign'],
          location_ids: [],
          arc_id: null,
          canonical_preconditions: { all: [] },
          outcomes: [],
          canonical_effects: [],
          visibility: { mode: 'public' as const, knower_ids: [] },
          participation: { offer: 'when_relevant' as const, hook: '' },
          source_refs: ['src_ign_1'],
          author_note: '',
        },
      ],
      edges: [],
      sandbox: {
        hints: [
          { kind: 'rule' as const, title: '通用重力法则', text: '全界通用法则', condition: '', keys: ['法则'], knowers: [], source_refs: ['src_shared_1'] },
          { kind: 'rule' as const, title: '极光冰原严寒条约', text: '冰原专属规则', condition: '', keys: ['冰原'], knowers: [], source_refs: ['src_sub_1'] },
          { kind: 'rule' as const, title: '忽略组规则', text: '绝不可泄漏', condition: '', keys: ['正则'], knowers: [], source_refs: ['src_ign_1'] },
        ],
      },
      combat: { none: '叙事测试包' },
    };

    const res = splitCanonPackByGroups({
      pack: combinedPack,
      groupSummary: summary,
      roles,
      sourceToGroup,
      bookTitle: '多界合集测试书',
    });
    expect(res.ok, res.errors.join(' | ')).toBe(true);
    expect(res.worlds).toHaveLength(2);

    const wMain = res.worlds.find((w) => w.role === 'primary')!;
    const wSub = res.worlds.find((w) => w.role === 'secondary')!;

    expect(wMain.eventCount).toBe(1);
    expect(wMain.pack.events[0].id).toBe('ev_main_1');
    expect(wMain.pack.entities.some((e) => e.id === 'p_ash')).toBe(true);
    expect(wMain.pack.entities.some((e) => e.id === 'obj_shared')).toBe(true);
    expect(wMain.pack.entities.some((e) => e.id === 'p_ice')).toBe(false);
    expect(wMain.pack.entities.some((e) => e.id === 'p_ign')).toBe(false);
    expect(wMain.pack.sandbox?.hints.some((h) => h.title === '通用重力法则')).toBe(true);
    expect(wMain.packText).not.toContain('忽略测试幽灵');
    expect(wMain.packText).not.toContain('忽略组规则');
    expect(wMain.packText).not.toContain('ev_shared_rogue');

    // Secondary world has 0 events -> pure sandbox!
    expect(wSub.eventCount).toBe(0);
    expect(wSub.isPureSandbox).toBe(true);
    expect(wSub.coverageLabel).toBe('无预设时间线（纯沙盒）');
    expect(wSub.pack.entities.some((e) => e.id === 'p_ice')).toBe(true);
    expect(wSub.pack.entities.some((e) => e.id === 'obj_shared')).toBe(true);
    expect(wSub.pack.sandbox?.hints.some((h) => h.title === '通用重力法则')).toBe(true);
    expect(wSub.pack.sandbox?.hints.some((h) => h.title === '极光冰原严寒条约')).toBe(true);
    expect(wSub.packText).not.toContain('忽略测试幽灵');
    expect(wSub.packText).not.toContain('ev_shared_rogue');
  });

  it('supports merging multiple groups into a single primary track without double-counting tracks', () => {
    const fx = buildStressFixture();
    const summary = groupWorldbookEntries(fx.groupEntries);
    const byLabel = (lbl: string) => summary.groups.find((g) => g.label === lbl)!;

    const roles: Record<string, SplitGroupRole> = {};
    for (const g of summary.groups) roles[g.key] = 'ignore';
    roles[byLabel('霜港纪元').key] = 'primary';
    roles[byLabel('晨雾自由港').key] = 'primary';
    roles[byLabel('星海联域').key] = 'secondary';
    roles[byLabel('通用规则').key] = 'shared';

    const plan = validateSplitPlan(summary, roles);
    expect(plan.valid).toBe(true);
    expect(plan.primaryGroups).toHaveLength(2);
    expect(plan.secondaryGroups).toHaveLength(1);
    expect(plan.totalTracks).toBe(2);

    const bundle = splitAtlasCacheByGroups({
      bookTitle: fx.bookTitle,
      units: fx.units,
      cache: fx.cache,
      groupSummary: summary,
      roles,
    });
    expect(bundle.ok, bundle.errors.join(' | ')).toBe(true);
    expect(bundle.worlds).toHaveLength(2);
    const mergedPrimary = bundle.worlds.find((w) => w.role === 'primary')!;
    expect(mergedPrimary.groupKeys).toHaveLength(2);
    expect(mergedPrimary.eventCount).toBe(300);
    expect(mergedPrimary.pack.entities.some((e) => e.name.includes('雾行者'))).toBe(true);
    expect(mergedPrimary.pack.entities.some((e) => e.name === '阿尔法')).toBe(true);
    expect(validatePackText(mergedPrimary.packText).ok).toBe(true);
  });

  it('auto-selects Trailing Axis on country-prefix + trailing-world-tag books, excludes all system rules & anchors, and supports short/full-name mergeInto', () => {
    const book = '多界末尾标签仿真测试书';
    const entries: GroupableEntry[] = [];
    const units: Unit[] = [];
    const cache: Cache = {};
    let uid = 1;

    const add = (title: string, enabled: boolean, items?: Item[]) => {
      const idNum = uid++;
      const body = `${title}：原始虚构资料内容编号 ${idNum}。`;
      const u = makeUnit(book, idNum, title, body);
      units.push(u);
      entries.push({ key: u.hash, title, enabled, unitId: u.hash });
      if (items) cache[u.hash] = makeApprovedBlock(items);
    };

    // Structural dividers / anchors (must go to __anchors__ -> ignore, never vote)
    add('--/星海甲开始', true);
    add('--/星海甲结束', true);
    add('--/苍原乙开始', false);
    add('--/苍原乙结束', false);
    add('⚙️--/系统模块开始', true);
    add('⚙️--/系统模块结束', true);

    // System & meta rules (must 100% stay out of primary/secondary!)
    add('⚙️舞台背景', true);
    add('⚙️物价标尺', true);
    add('⚙️战力层级', true);
    add('⚙️怪物设定', true);
    add('⚙️基本设置', true);
    add('⚙️世界观融合', true);
    add('⚙️创作文体', true);
    add('⚙️合理性审查', true);
    add('⚙️严酷世界', false);
    add('⚙️经验值', false);
    add('⚙️装备生成', false);
    add('⚙️自学技能', false);
    add('⚙️附加角色（推荐预设）', true);
    add('⚙️额外思考（省token）', false);
    add('⚙️标签规则', true);
    add('⚙️格式要求', true);
    add('⚙️NPC生成 - 模板A', true);
    add('⚙️NPC生成 - 模板B', true);
    add('⚙️委托生成 - 规则1', true);
    add('⚙️委托生成 - 规则2', false);
    add('物价标尺 - 饮食', true);
    add('物价标尺 - 旅店', true);
    add('物价标尺 - 武器', true);
    add('怪物设定 - 低阶魔物', true);
    add('怪物设定 - 高阶魔物', true);
    add('地图静态 - 北部', false);
    add('地图静态 - 南部', false);
    add('地图加载 - 开关', false);

    // World 1 (enabled, 48 entries across 12 different country prefixes + trailing 【星海甲】 + meta brackets!)
    for (let i = 0; i < 48; i++) {
      const country = `王国${String((i % 12) + 1).padStart(2, '0')}`;
      const suffixMeta = i % 6 === 0 ? '（推荐预设）' : i % 6 === 1 ? '(旧)' : i % 6 === 2 ? '（哈基米插画）' : '';
      const title = i % 4 === 0
        ? `人物${i + 1}【星海甲】${suffixMeta}`
        : `${country} - 城镇${i + 1}【星海甲】${suffixMeta}`;
      add(title, true, [
        makeItem({
          kind: 'person',
          name: `星海居民${i + 1}`,
          text: `${country}的居民。`,
          quote: `${title}：原始虚构资料内容`,
        }),
      ]);
    }

    // World 1 full-name sibling (`星海甲之传`, 6 entries -> should be detected as short/full pair with `星海甲`)
    for (let i = 0; i < 6; i++) {
      add(`支线传闻${i + 1} - 星海甲之传`, false, [
        makeItem({
          kind: 'person',
          name: `星海传闻者${i + 1}`,
          text: '星海甲外传角色。',
          quote: `支线传闻${i + 1} - 星海甲之传`,
        }),
      ]);
    }

    // World 2 (disabled, 60 entries across 10 duchy prefixes + trailing 【苍原乙】 + mixed `- 苍原乙` unified!)
    for (let i = 0; i < 60; i++) {
      const duchy = `公国${String((i % 10) + 1).padStart(2, '0')}`;
      const title = i < 40
        ? `${duchy} - 要塞${i + 1}【苍原乙】${i % 5 === 0 ? '（可选）' : ''}`
        : `游侠${i + 1} - 苍原乙${i % 5 === 0 ? '（省token可关）' : ''}`;
      add(title, false, [
        makeItem({
          kind: 'place',
          name: `苍原据点${i + 1}`,
          text: `${duchy}要塞。`,
          quote: `原始虚构资料内容`,
        }),
      ]);
    }

    // World 2 full-name sibling (`苍原乙志异`, 5 entries)
    for (let i = 0; i < 5; i++) {
      add(`异闻${i + 1} - 苍原乙志异`, false);
    }

    // World 3 & World 4 (disabled, trailing suffix style `- 银帆丙`, `- 雾岛丁`)
    for (let i = 0; i < 20; i++) {
      add(`航线${i + 1} - 银帆丙`, false, [
        makeItem({ kind: 'place', name: `银帆港${i + 1}`, text: '银帆丙港口。', quote: `航线${i + 1} - 银帆丙` }),
      ]);
    }
    for (let i = 0; i < 14; i++) {
      add(`岛民${i + 1} - 雾岛丁`, false);
    }

    // Untagged plain entries (must NOT be chopped by CJK common prefix!)
    add('关于本合集的使用说明', true);
    add('关于本合集的更新记录', true);
    add('关于本合集的致谢名单', true);

    const summary = groupEntriesForMultiWorldSplit(entries);
    expect(summary.detectedAxis).toBe('trailing');
    expect(summary.axisScores.trailing).toBeGreaterThan(summary.axisScores.leading);
    expect(summary.anchorCount).toBe(6);

    const labels = summary.groups.map((g) => g.label);
    // Country prefixes MUST NOT become worlds!
    expect(labels.some((l) => /^王国\d+/.test(l))).toBe(false);
    expect(labels.some((l) => /^公国\d+/.test(l))).toBe(false);
    // CJK common prefix `关于本合集的` MUST NOT become a fake group!
    expect(labels.some((l) => l.startsWith('关于本合集'))).toBe(false);
    // Core worlds MUST be unified cleanly (`【苍原乙】` + `- 苍原乙` = 60 entries in ONE group!)
    const gA = summary.groups.find((g) => g.label === '星海甲')!;
    const gB = summary.groups.find((g) => g.label === '苍原乙')!;
    const gC = summary.groups.find((g) => g.label === '银帆丙')!;
    const gD = summary.groups.find((g) => g.label === '雾岛丁')!;
    expect(gA?.total).toBe(48);
    expect(gB?.total).toBe(60);
    expect(gC?.total).toBe(20);
    expect(gD?.total).toBe(14);

    // Roles: 0 system rules or anchors in primary/secondary!
    const roles = suggestDefaultGroupRoles(summary);
    expect(roles[gA.key]).toBe('primary');
    expect(roles[gB.key]).toBe('secondary');
    expect(roles[gC.key]).toBe('secondary');
    expect(roles[gD.key]).toBe('secondary');
    expect(roles[ANCHOR_GROUP_KEY]).toBe('ignore');

    for (const g of summary.groups) {
      if (isSystemRuleGroupLabel(g.label) || g.key === ANCHOR_GROUP_KEY) {
        expect(roles[g.key], `system/anchor group "${g.label}" must NOT be primary/secondary`).not.toBe('primary');
        expect(roles[g.key], `system/anchor group "${g.label}" must NOT be primary/secondary`).not.toBe('secondary');
      }
    }

    // Default display sort: primary first, then secondary descending by total, then shared, then ignore
    const ordered = sortGroupsForWizardDisplay(summary.groups, roles);
    expect(ordered[0].label).toBe('星海甲');
    expect(ordered[1].label).toBe('苍原乙');
    expect(ordered[2].label).toBe('银帆丙');
    expect(ordered[3].label).toBe('雾岛丁');

    // Short/full-name detection catches BOTH pairs without mutating roles silently
    const pairs = detectShortFullNamePairs(summary, roles);
    expect(pairs.length).toBe(2);
    const pairA = pairs.find((p) => p.shortGroup.label === '星海甲' && p.fullGroup.label === '星海甲之传')!;
    const pairB = pairs.find((p) => p.shortGroup.label === '苍原乙' && p.fullGroup.label === '苍原乙志异')!;
    expect(pairA?.recommendedHostKey).toBe(gA.key);
    expect(pairB?.recommendedHostKey).toBe(gB.key);

    // Applying mergeInto merges child groups onto their host tracks (reducing track count by 2!)
    const planBefore = validateSplitPlan(summary, roles);
    const mergeInto: SplitMergeMap = {
      [pairA.recommendedChildKey]: pairA.recommendedHostKey,
      [pairB.recommendedChildKey]: pairB.recommendedHostKey,
    };
    const planAfter = validateSplitPlan(summary, roles, mergeInto);
    expect(planAfter.valid).toBe(true);
    expect(planAfter.mergedGroupCount).toBe(2);
    expect(planAfter.totalTracks).toBe(planBefore.totalTracks - 2);

    // Splitting with mergeInto consolidates `星海甲之传` entities right into `星海甲` single-world pack!
    const splitRes = splitAtlasCacheByGroups({
      bookTitle: book,
      units,
      cache,
      groupSummary: summary,
      roles,
      mergeInto,
    });
    expect(splitRes.ok, splitRes.errors.join(' | ')).toBe(true);
    const mainPack = splitRes.worlds.find((w) => w.role === 'primary')!;
    expect(mainPack.title).toBe('星海甲');
    expect(mainPack.groupLabels).toContain('星海甲');
    expect(mainPack.groupLabels).toContain('星海甲之传');
    expect(mainPack.pack.entities.some((e) => e.name === '星海居民1')).toBe(true);
    expect(mainPack.pack.entities.some((e) => e.name === '星海传闻者1')).toBe(true);
    expect(validatePackText(mainPack.packText).ok).toBe(true);
  });

  it('auto-selects Leading Axis on prefix-structured 15-world books without being fooled by generic category suffixes', () => {
    const entries: GroupableEntry[] = [];
    const categories = ['人物', '地点', '势力', '剧情', '设定', '道具'];
    let uid = 1;
    for (let w = 1; w <= 15; w++) {
      const worldName = `星域S${String(w).padStart(2, '0')}`;
      const count = w === 1 ? 18 : w <= 5 ? 12 : 6;
      for (let i = 0; i < count; i++) {
        const cat = categories[i % categories.length];
        entries.push({
          key: `u_${uid++}`,
          title: `${worldName} - ${cat}`,
          enabled: w === 1,
          unitId: `u_${uid}`,
        });
      }
    }
    // Add a tiny 2-entry enabled stub and a 120-entry disabled world check separately too
    const summary = groupEntriesForMultiWorldSplit(entries);
    expect(summary.detectedAxis).toBe('leading');
    expect(summary.axisScores.leading).toBeGreaterThan(summary.axisScores.trailing);
    expect(summary.meaningfulGroupCount).toBe(15);

    const roles = suggestDefaultGroupRoles(summary);
    const plan = validateSplitPlan(summary, roles);
    expect(plan.valid).toBe(true);
    expect(plan.totalTracks).toBe(MAX_CONVERGENCE_WORLDS);
    expect(plan.primaryGroups[0].label).toBe('星域S01');
  });

  it('prevents a tiny 2-entry enabled stub from beating a 120-entry major disabled world for primary', () => {
    const entries: GroupableEntry[] = [];
    let uid = 1;
    for (let i = 0; i < 2; i++) {
      entries.push({ key: `k_${uid++}`, title: `零星短篇 - 片段${i + 1}`, enabled: true });
    }
    for (let i = 0; i < 120; i++) {
      entries.push({ key: `k_${uid++}`, title: `宏大主界 - 篇章${i + 1}`, enabled: false });
    }
    for (let i = 0; i < 60; i++) {
      entries.push({ key: `k_${uid++}`, title: `宏大副界 - 篇章${i + 1}`, enabled: false });
    }
    const summary = groupEntriesForMultiWorldSplit(entries);
    const roles = suggestDefaultGroupRoles(summary);
    const majorMain = summary.groups.find((g) => g.label === '宏大主界')!;
    const majorSub = summary.groups.find((g) => g.label === '宏大副界')!;
    expect(roles[majorMain.key]).toBe('primary');
    expect(roles[majorSub.key]).toBe('secondary');
  });

  it('deduplicates 7,600-char sliced chunks by rawEntryKey before voting/ranking, quarantines data-only dumps, and summarizes EJS-held skipped entries', () => {
    const book = '长文切片防膨胀仿真测试书';
    const entries: GroupableEntry[] = [];
    let uid = 1;

    const addSliced = (title: string, enabled: boolean, chunkCount: number) => {
      const curUid = uid++;
      const rawKey = `${book}\0${curUid}`;
      for (let part = 1; part <= chunkCount; part++) {
        const hash = sha256(`${rawKey}#p${part}:${title}`);
        entries.push({
          key: hash,
          rawEntryKey: rawKey,
          title,
          enabled,
          unitId: hash,
        });
      }
    };

    // 1. Primary world (12 real entries; 1 long entry sliced into 4 chunks -> 12 entries / 15 units)
    addSliced('北境港口 - 编年总纲【星海主域】', true, 4);
    for (let i = 2; i <= 12; i++) {
      addSliced(`北境港口 - 纪事${i}【星海主域】`, true, 1);
    }

    // 2. Seven real secondary worlds (30, 20, 15, 10, 6, 5, 4 real entries -> exact 1 + 7 = 8 tracks!)
    const realWorlds: [string, number][] = [
      ['苍穹原', 30],
      ['赤岩谷', 20],
      ['霜雾海', 15],
      ['碧波群岛', 10],
      ['银弧域', 6],
      ['青铜城', 5],
      ['风铃岛', 4],
    ];
    for (const [wName, count] of realWorlds) {
      for (let i = 1; i <= count; i++) {
        addSliced(`区域${(i % 5) + 1} - 条目${i}【${wName}】`, false, 1);
      }
    }

    // 3. Three huge 1-entry static map dumps sliced into 17, 9, and 6 chunks (MUST NEVER beat 6/5/4-entry real worlds!)
    addSliced('地图静态资料 - 孤立巨图甲', false, 17);
    addSliced('地图静态资料 - 孤立巨图乙', false, 9);
    addSliced('地图静态资料 - 孤立巨图丙', false, 6);

    // 4. One 1-entry non-map megadump sliced into 15 chunks (MUST NEVER form a standalone secondary world!)
    addSliced('远古长卷 - 单条长卷域', false, 15);

    // 5. One 2-entry pure data-only group (`仅数据界` -> 2 entries / 6 units -> isDataOnly === true -> MUST default to ignore!)
    addSliced('地图静态资料 - 仅数据界', false, 3);
    addSliced('地图加载 - 仅数据界', false, 3);

    const summary = groupEntriesForMultiWorldSplit(entries);
    expect(summary.detectedAxis).toBe('trailing');
    expect(summary.uniqueEntryCount).toBe(12 + 30 + 20 + 15 + 10 + 6 + 5 + 4 + 3 + 1 + 2);
    expect(summary.totalUnitCount).toBe(15 + 30 + 20 + 15 + 10 + 6 + 5 + 4 + 17 + 9 + 6 + 15 + 6);

    // Primary world carries all 15 chunks while reporting true 12 logical entries!
    const primaryGroup = summary.groups.find((g) => g.label === '星海主域')!;
    expect(primaryGroup.entryCount).toBe(12);
    expect(primaryGroup.enabledEntryCount).toBe(12);
    expect(primaryGroup.unitCount).toBe(15);
    expect(primaryGroup.unitIds).toHaveLength(15);
    expect(primaryGroup.total).toBe(12);

    const roles = suggestDefaultGroupRoles(summary);
    const plan = validateSplitPlan(summary, roles);
    expect(plan.valid).toBe(true);
    expect(plan.totalTracks).toBe(MAX_CONVERGENCE_WORLDS);

    // All 7 real secondary worlds (including 6/5/4-entry small worlds) MUST occupy the 7 secondary tracks!
    const activeWorldLabels = new Set([
      ...plan.primaryGroups.map((g) => g.label),
      ...plan.secondaryGroups.map((g) => g.label),
    ]);
    expect(activeWorldLabels.has('星海主域')).toBe(true);
    expect(activeWorldLabels.has('银弧域')).toBe(true);
    expect(activeWorldLabels.has('青铜城')).toBe(true);
    expect(activeWorldLabels.has('风铃岛')).toBe(true);

    // None of the chunk-inflated 1-entry dumps or data-only groups may steal a primary/secondary track!
    for (const forbidden of ['孤立巨图甲', '孤立巨图乙', '孤立巨图丙', '单条长卷域', '仅数据界', '地图静态资料']) {
      expect(activeWorldLabels.has(forbidden), `"${forbidden}" must never enter primary/secondary`).toBe(false);
    }

    const staticMapGroup = summary.groups.find((g) => g.label === '地图静态资料')!;
    expect(staticMapGroup).toBeDefined();
    expect(staticMapGroup.isDataOnly).toBe(true);
    expect(staticMapGroup.entryCount).toBe(3);
    expect(staticMapGroup.unitCount).toBe(32);
    expect(roles[staticMapGroup.key]).toBe('ignore');

    const dataOnlyWorld = summary.groups.find((g) => g.label === '仅数据界')!;
    expect(dataOnlyWorld).toBeDefined();
    expect(dataOnlyWorld.isDataOnly).toBe(true);
    expect(dataOnlyWorld.entryCount).toBe(2);
    expect(dataOnlyWorld.unitCount).toBe(6);
    expect(roles[dataOnlyWorld.key]).toBe('ignore');

    // Transparent summary of EJS-held & mechanism-skipped entries (excluding disabled & structural dividers)
    const dropped: NonNullable<Scan['dropped']> = [];
    for (let i = 1; i <= 86; i++) {
      dropped.push({ stage: 'scan', code: 'held_all', book, uid: `h_${i}`, title: `动态事件${i}【星海主域】`, detail: '动态条件' });
    }
    for (let i = 1; i <= 6; i++) {
      dropped.push({ stage: 'scan', code: 'held_all', book, uid: `hc_${i}`, title: `脚本支线${i}【苍穹原】`, detail: '动态条件' });
    }
    dropped.push({ stage: 'scan', code: 'mechanism', book, uid: 'm_1', title: '变量初始化【星海主域】', detail: '机制条目' });
    dropped.push({ stage: 'scan', code: 'mechanism', book, uid: 'm_2', title: '⚙️系统脚本', detail: '机制条目' });
    for (let i = 1; i <= 5; i++) {
      dropped.push({ stage: 'scan', code: 'format', book, uid: `a_${i}`, title: `--/分割段${i}开始`, detail: '格式条目' });
    }
    for (let i = 1; i <= 20; i++) {
      dropped.push({ stage: 'scan', code: 'disabled', book, uid: `d_${i}`, title: `停用条目${i}【赤岩谷】`, detail: '已停用' });
    }

    const skipped = summarizeSkippedSplitEntries({ held: [], dropped, skipped: 2, mechanisms: 2, unsafe: 0, format: 5, heldAll: 92 }, 'trailing');
    expect(skipped.totalSkippedEntries).toBe(94);
    expect(skipped.heldEntryCount).toBe(92);
    expect(skipped.mechanismSkippedCount).toBe(2);
    expect(skipped.droppedAnchorCount).toBe(5);
    expect(skipped.byWorld[0]).toEqual({ label: '星海主域', count: 87 });
    expect(skipped.byWorld[1]).toEqual({ label: '苍穹原', count: 6 });
    expect(skipped.noticeText).toContain('94 条');
    expect(skipped.noticeText).toContain('星海主域 87 条');
    expect(skipped.noticeText).toContain('苍穹原 6 条');
  });
});
