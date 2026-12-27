import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SETTINGS,
  WorldIndex,
  detectLoreVariantGroups,
  isNonVariantLoreEntry,
  parseLoreVariantTitle,
  reduce,
  selectLoreVariantForState,
  textHash,
  trimFutureSpoilerLines,
  type CampaignData,
  type CanonPack,
  type LoreVariantSourceEntry,
  type WorldOverride,
  type WorldVariantRoute,
} from '../../src/core';
import { validatePack, type LoadedPack } from '../../src/core/domain/pack';
import { applyLoreScan, applyLoreVariantScan } from '../../src/hosts/sillytavern/lorescan';
import { buildCharacterPeekData } from '../../src/hosts/sillytavern/overview-cast';
import { renderCharacterPeekHtml } from '../../src/hosts/sillytavern/overview';
import { accountSettings } from '../../src/hosts/sillytavern/settings';
import { demoRaw, ordinary, T } from './helpers';

const BOOK = '泰拉大型角色库v0.6';

function wiEntry(overrides: {
  uid: number;
  comment: string;
  key: string[];
  content: string;
  disable?: boolean;
  constant?: boolean;
  world?: string;
  embedded?: boolean;
}) {
  return {
    uid: overrides.uid,
    world: overrides.world ?? BOOK,
    comment: overrides.comment,
    key: overrides.key,
    content: overrides.content,
    disable: overrides.disable ?? false,
    constant: overrides.constant ?? false,
    ...(overrides.embedded ? { embedded: true } : {}),
  };
}

function makeTalulahVariants() {
  return [
    wiEntry({
      uid: 101,
      comment: '[角色]:塔露拉(幼年,与斗士、本格、黑蛇、新整合运动选一开)',
      key: ['塔露拉', '塔露拉·雅特利亚斯'],
      content: '幼年时期的塔露拉，生活在龙门与乌萨斯乡间。时间：1078年。性格敏感而善良。',
      disable: true,
    }),
    wiEntry({
      uid: 102,
      comment: '[角色]:塔露拉(斗士,与幼年、本格、黑蛇、新整合运动选一开)',
      key: ['塔露拉', '塔露拉·雅特利亚斯', '整合运动领袖'],
      content: '时期：1096年。塔露拉在冻原聚集感染者建立早期整合运动，尚保有清醒意志，双臂完好，战斗方式刚烈。',
      disable: true,
    }),
    wiEntry({
      uid: 103,
      comment: '[角色]:塔露拉(本格,与幼年、斗士、黑蛇、新整合运动选一开)',
      key: ['塔露拉', '塔露拉·雅特利亚斯'],
      content: '背景：1102年。切尔诺伯格事变后的塔露拉，右臂完全消失（断臂），沉默寡言，背负沉重罪责。\n- 1102年：被囚禁后踏上赎罪之旅。',
      disable: false, // Disk default is the late 1102 spoiler version!
    }),
    wiEntry({
      uid: 104,
      comment: '[角色]:塔露拉(黑蛇,与幼年、斗士、本格、新整合运动选一开)',
      key: ['塔露拉', '黑蛇'],
      content: '被不死的黑蛇科西切完全占据心智的塔露拉，冷酷残忍，意图挑起乌萨斯与炎国大战。',
      disable: true,
    }),
    wiEntry({
      uid: 105,
      comment: '[角色]:塔露拉(新整合运动,与幼年、斗士、本格、黑蛇选一开)',
      key: ['塔露拉', '塔露拉·雅特利亚斯'],
      content: '1101年重组新整合运动后的塔露拉，历经劫难，行事更加沉稳克制。',
      disable: true,
    }),
  ];
}

function makeTestPack(): LoadedPack {
  const raw = demoRaw() as CanonPack;
  raw.entities.push(
    {
      id: 'char-talulah',
      name: '塔露拉',
      aliases: ['塔露拉·雅特利亚斯'],
      kind: 'person',
      static_description: '红龙感染者领袖',
      source_refs: ['example-source'],
    },
    {
      id: 'char-bystander',
      name: '普通信使',
      aliases: [],
      kind: 'person',
      static_description: '路过的信使',
      source_refs: ['example-source'],
    },
  );
  ordinary(raw);
  const res = validatePack(raw);
  if (!res.ok || !res.loaded) throw new Error('invalid pack: ' + JSON.stringify(res.errors));
  return res.loaded;
}

function makeCampaign(packHash: string, routes?: Record<string, WorldVariantRoute>): CampaignData {
  return {
    storageVersion: 1,
    engineVersion: '2.2.0',
    enabled: true,
    sessionId: 'sess_m28_15',
    branchId: 'main',
    parentBranch: null,
    chatId: 'chat_m28_15',
    integrity: null,
    packRef: { packId: packHash, title: 'Test Pack', version: '1.0.0', file: 'test.pack.json' },
    packHash,
    packVersion: '1.0.0',
    binding: {
      startTick: T(0, 8, 0),
      originDate: { y: 1096, m: 5, d: 1 },
      startLabel: '1096-05-01 08:00 (D0)',
      confirmedAt: 0,
      examinedMessages: 0,
      unresolved: [],
      mode: 'new',
    },
    bootstrapRecords: [],
    revision: 1,
    acceptedHead: null,
    transcriptFingerprint: 'fp_m28_15',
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
    ...(routes ? { worldVariantRoutes: routes } : {}),
  };
}

describe('M28.15 — Worldbook Temporal Variant Router', () => {
  // =========================================================================
  // Group 1: Dual-track grouping, preference vs temporal, anti-false-merge & safety excluder
  // =========================================================================
  describe('1. deterministic grouping, preference classification, anti-false-merge & safety excluder', () => {
    it('groups 5 Talulah forms, cross-name Nearl/Specter/Theresa alters, and English multi-era entries while never merging relatives/factions or utility entries', () => {
      const entries: LoreVariantSourceEntry[] = [
        // 5 Talulah variants (Track 1)
        ...makeTalulahVariants(),

        // Track 2: Nearl + Radiant Knight Nearl
        wiEntry({
          uid: 201,
          comment: '[角色]:临光(本格,与异格选一开)',
          key: ['临光', '玛嘉烈', '玛嘉烈·临光'],
          content: '罗德岛防卫干员临光，使用战锤与盾牌。',
          disable: false,
        }),
        wiEntry({
          uid: 202,
          comment: '[角色]:耀骑士临光(异格,与本格选一开)',
          key: ['耀骑士临光', '临光', '玛嘉烈'],
          content: '1099年卡西米尔锦标赛归来的耀骑士临光，手持光剑。',
          disable: true,
        }),

        // Track 2: Specter + Specter the Unchained
        wiEntry({
          uid: 203,
          comment: '[角色]:幽灵鲨(本格,与异格选一开)',
          key: ['幽灵鲨', '劳伦缇娜'],
          content: '失去记忆的修女装深海猎人。',
          disable: false,
        }),
        wiEntry({
          uid: 204,
          comment: '[角色]:归溟幽灵鲨(异格,与本格选一开)',
          key: ['归溟幽灵鲨', '幽灵鲨', '劳伦缇娜'],
          content: '恢复清醒意识的深海猎人歌者。',
          disable: true,
        }),

        // Track 2: Theresa + Civilight Eterna (魔王)
        wiEntry({
          uid: 205,
          comment: '[角色]:特蕾西娅(本格,与898年、巴别塔、魔王选一开)',
          key: ['特蕾西娅', '魔王'],
          content: '萨卡兹殿下，温和坚定。',
          disable: false,
        }),
        wiEntry({
          uid: 206,
          comment: '[角色]:魔王(与特蕾西娅选一开)',
          key: ['魔王', '特蕾西娅'],
          content: '留存于文明的存续中的回响化身。',
          disable: true,
        }),

        // Preference group 1: Doctor gender choice
        wiEntry({
          uid: 301,
          comment: '[角色]:博士(男，与女博选一开)',
          key: ['博士', 'Doctor'],
          content: '男性博士基础设定。',
          disable: false,
        }),
        wiEntry({
          uid: 302,
          comment: '[角色]:博士(女，与男博选一开)',
          key: ['博士', 'Doctor'],
          content: '女性博士基础设定。',
          disable: true,
        }),

        // Preference group 2: Collab / race AU switch
        wiEntry({
          uid: 303,
          comment: '[联动角色]:星辰使者(原版,与联动种族AU选一开)',
          key: ['星辰使者'],
          content: '原版种族设定。',
          disable: false,
        }),
        wiEntry({
          uid: 304,
          comment: '[联动角色]:星辰使者(联动种族AU,与原版选一开)',
          key: ['星辰使者'],
          content: '平行联动种族 AU 设定。',
          disable: true,
        }),

        // Generic English temporal group
        wiEntry({
          uid: 310,
          comment: 'Character: Elena (Young, choose one with Adult)',
          key: ['Elena'],
          content: 'Year 1012 academy apprentice Elena.',
          disable: true,
        }),
        wiEntry({
          uid: 311,
          comment: 'Character: Elena (Adult, choose one with Young)',
          key: ['Elena'],
          content: 'Year 1024 veteran guildmaster Elena.',
          disable: false,
        }),

        // ANTI-FALSE-MERGE 1: Reed vs Eblana (share Dublinn & Deep Pool!)
        wiEntry({
          uid: 401,
          comment: '[角色]:苇草(本格,与异格选一开)',
          key: ['苇草', '拉芙希妮', '拉芙希妮·都柏林', '都柏林', '深池'],
          content: '红龙妹妹拉芙希妮。',
          disable: false,
        }),
        wiEntry({
          uid: 402,
          comment: '[角色]:死芒(本格,与异格选一开)',
          key: ['死芒', '爱布拉娜', '爱布拉娜·都柏林', '都柏林', '深池'],
          content: '深池领袖爱布拉娜。',
          disable: false,
        }),

        // ANTI-FALSE-MERGE 2: SilverAsh vs Pramanix (share Silverash clan!)
        wiEntry({
          uid: 403,
          comment: '[角色]:银灰(本格,与异格选一开)',
          key: ['银灰', '恩希欧迪斯', '希瓦艾什'],
          content: '喀兰贸易董事长。',
          disable: false,
        }),
        wiEntry({
          uid: 404,
          comment: '[角色]:初雪(本格,与异格选一开)',
          key: ['初雪', '恩雅', '希瓦艾什'],
          content: '谢拉格圣女。',
          disable: false,
        }),

        // ANTI-FALSE-MERGE 3: Mlynar Nearl must NEVER merge with Margaret Nearl!
        wiEntry({
          uid: 405,
          comment: '[角色]:玛恩纳(本格,与异格选一开)',
          key: ['玛恩纳', '玛恩纳·临光'],
          content: '临光家叔叔玛恩纳。',
          disable: false,
        }),

        // Utility / script / rule / wardrobe / MVU / constant entries (MUST be excluded!)
        wiEntry({
          uid: 901,
          comment: '[规则] 战斗判定与检定(简略,与详细选一开)',
          key: ['规则'],
          content: '通用规则。',
        }),
        wiEntry({
          uid: 902,
          comment: '[状态栏] 顶部状态展示(简略,与详细选一开)',
          key: ['状态栏'],
          content: '状态栏说明。',
        }),
        wiEntry({
          uid: 903,
          comment: '阿米娅的衣柜(春季,与冬季选一开)',
          key: ['阿米娅'],
          content: '衣柜穿搭清单。',
        }),
        wiEntry({
          uid: 904,
          comment: 'MVU 变量更新规则(标准,与严格选一开)',
          key: ['变量'],
          content: '<UpdateVariable>...</UpdateVariable>',
        }),
        wiEntry({
          uid: 905,
          comment: '[角色]:测试脚本(早期,与后期选一开)',
          key: ['测试脚本'],
          content: '<script>console.log("ui")</script>',
        }),
        wiEntry({
          uid: 906,
          comment: '世界观常驻总纲(第一版)',
          key: ['泰拉'],
          content: '常驻总纲。',
          constant: true,
        }),
        wiEntry({
          uid: 907,
          comment: '世界观常驻总纲(第二版)',
          key: ['泰拉'],
          content: '常驻总纲二。',
          constant: true,
        }),
        wiEntry({
          uid: 908,
          comment: '[角色]:内嵌角色(早期,与后期选一开)',
          key: ['内嵌角色'],
          content: '早期内嵌。',
          embedded: true,
        }),
        wiEntry({
          uid: 909,
          comment: '[角色]:内嵌角色(后期,与早期选一开)',
          key: ['内嵌角色'],
          content: '后期内嵌。',
          embedded: true,
        }),
      ];

      // Check title parser directly
      const parsed魔王 = parseLoreVariantTitle('[角色]:魔王(与特蕾西娅选一开)');
      expect(parsed魔王.baseName).toBe('魔王');
      expect(parsed魔王.variantLabel).toBe('魔王');
      expect(parsed魔王.hasMutualExclusion).toBe(true);
      expect(parsed魔王.referencedPeers).toContain('特蕾西娅');

      // Check safety excluder directly
      expect(isNonVariantLoreEntry(entries.find((e) => e.uid === 901)!)).toBe(true);
      expect(isNonVariantLoreEntry(entries.find((e) => e.uid === 902)!)).toBe(true);
      expect(isNonVariantLoreEntry(entries.find((e) => e.uid === 903)!)).toBe(true);
      expect(isNonVariantLoreEntry(entries.find((e) => e.uid === 904)!)).toBe(true);
      expect(isNonVariantLoreEntry(entries.find((e) => e.uid === 905)!)).toBe(true);
      expect(isNonVariantLoreEntry(entries.find((e) => e.uid === 906)!)).toBe(true);

      const groups = detectLoreVariantGroups(entries);
      const findGroup = (name: string) => groups.find((g) => g.characterName === name);

      // Talulah 5 forms -> 1 temporal group
      const talulah = findGroup('塔露拉');
      expect(talulah).toBeDefined();
      expect(talulah!.groupKind).toBe('temporal');
      expect(talulah!.variants.map((v) => v.uid).sort((a, b) => Number(a) - Number(b))).toEqual([101, 102, 103, 104, 105]);

      // Nearl + Radiant Knight Nearl -> 1 temporal group (WITHOUT Mlynar!)
      const nearl = findGroup('临光');
      expect(nearl).toBeDefined();
      expect(nearl!.groupKind).toBe('temporal');
      expect(nearl!.variants.map((v) => v.uid).sort((a, b) => Number(a) - Number(b))).toEqual([201, 202]);

      // Specter + Specter the Unchained -> 1 temporal group
      const specter = findGroup('幽灵鲨');
      expect(specter).toBeDefined();
      expect(specter!.groupKind).toBe('temporal');
      expect(specter!.variants.map((v) => v.uid).sort((a, b) => Number(a) - Number(b))).toEqual([203, 204]);

      // Theresa + 魔王 -> 1 temporal group
      const theresa = findGroup('特蕾西娅');
      expect(theresa).toBeDefined();
      expect(theresa!.groupKind).toBe('temporal');
      expect(theresa!.variants.map((v) => v.uid).sort((a, b) => Number(a) - Number(b))).toEqual([205, 206]);

      // English Elena -> 1 temporal group
      const elena = findGroup('Elena');
      expect(elena).toBeDefined();
      expect(elena!.groupKind).toBe('temporal');
      expect(elena!.variants.map((v) => v.uid).sort((a, b) => Number(a) - Number(b))).toEqual([310, 311]);

      // Doctor gender & Collab AU -> preference groups (auto mode never flips gender!)
      const doctor = findGroup('博士');
      expect(doctor).toBeDefined();
      expect(doctor!.groupKind).toBe('preference');
      const docAuto = selectLoreVariantForState(doctor!, { currentYear: 1096, ledgerContextText: '女性同伴' });
      expect(docAuto.mode).toBe('disk');
      expect(docAuto.selected?.uid).toBe(301);
      expect(docAuto.changedFromDisk).toBe(false);

      const collab = findGroup('星辰使者');
      expect(collab).toBeDefined();
      expect(collab!.groupKind).toBe('preference');

      // Anti-false-merge assertions: Reed vs Eblana, SilverAsh vs Pramanix, Nearl vs Mlynar NEVER merged
      const allGroupedUids = groups.flatMap((g) => g.variants.map((v) => v.uid));
      expect(allGroupedUids).not.toContain(401);
      expect(allGroupedUids).not.toContain(402);
      expect(allGroupedUids).not.toContain(403);
      expect(allGroupedUids).not.toContain(404);
      expect(allGroupedUids).not.toContain(405);
      // Utility / script / embedded entries excluded
      for (const excludedUid of [901, 902, 903, 904, 905, 906, 907, 908, 909]) {
        expect(allGroupedUids).not.toContain(excludedUid);
      }
    });
  });

  // =========================================================================
  // Group 2: Automatic selection by story year & ledger + gentle future-spoiler trimming
  // =========================================================================
  describe('2. automatic selection by story year/ledger & future-spoiler line trimming', () => {
    it('selects 斗士 over disk-default 1102 断臂本格 in 1096 without mutating original disk objects', () => {
      const diskOriginals = makeTalulahVariants();
      const diskSnapshotBefore = JSON.stringify(diskOriginals);

      // SillyTavern passes per-scan clones to WORLDINFO_ENTRIES_LOADED
      const scanCopies = diskOriginals.map((e) => ({ ...e, key: [...e.key] }));
      const lists = { globalLore: scanCopies, characterLore: [], chatLore: [], personaLore: [] };

      const resolvedRoutes: WorldVariantRoute[] = [];
      const res = applyLoreVariantScan(lists, {
        enabled: true,
        routes: {},
        currentYear: 1096,
        triggerText: '我们在冻原边缘终于见到了塔露拉。',
        ledgerContextText: '1096年，经过治疗已彻底抹除黑蛇意识，塔露拉痊愈且未断臂，仍带领早期队伍行动。',
        spoilers: false,
        onRouteResolved: (r) => resolvedRoutes.push(r),
      });

      expect(res.appliedGroups).toBe(1);
      expect(resolvedRoutes).toHaveLength(1);
      expect(resolvedRoutes[0].mode).toBe('auto');
      expect(resolvedRoutes[0].selectedUid).toBe(102); // 斗士
      expect(resolvedRoutes[0].selectedLabel).toBe('斗士');

      // In-memory scan copies: ONLY 斗士 (102) is enabled, all 4 siblings disabled
      const byUid = new Map(scanCopies.map((e) => [e.uid, e]));
      expect(byUid.get(102)!.disable).toBe(false);
      expect(byUid.get(101)!.disable).toBe(true);
      expect(byUid.get(103)!.disable).toBe(true);
      expect(byUid.get(104)!.disable).toBe(true);
      expect(byUid.get(105)!.disable).toBe(true);

      // Original disk objects remain 100% untouched!
      expect(JSON.stringify(diskOriginals)).toBe(diskSnapshotBefore);
    });

    it('gently trims future-year lines in blind play, preserves under spoilers:true, and aborts via >50% circuit breaker', () => {
      const mixedContent = [
        '基础外貌：银白色长发，龙角与赤红双瞳，身披深色大衣。',
        '性格特征：坚毅果断，在同伴面前极具号召力。',
        '- 1095年：在冻原建立初期营地，收留无家可归的感染者。',
        '- 1096年：与各路游击队会合，确立行动纲领。',
        '- 1102年：切尔诺伯格之后右臂断裂，被押送至舰上。',
        '  后续细节：此阶段仅限终章剧情。',
      ].join('\n');

      // Blind play at 1096 -> strips 1102 line + indented sub-line, keeps 1095/1096 & appearance/personality
      const trimmed = trimFutureSpoilerLines(mixedContent, 1096, { spoilers: false });
      expect(trimmed.trimmed).toBe(true);
      expect(trimmed.removedLines).toBe(2);
      expect(trimmed.content).toContain('银白色长发');
      expect(trimmed.content).toContain('1095年');
      expect(trimmed.content).toContain('1096年');
      expect(trimmed.content).not.toContain('1102年');
      expect(trimmed.content).not.toContain('仅限终章剧情');

      // Spoiler mode ON -> keeps original untouched
      const withSpoilers = trimFutureSpoilerLines(mixedContent, 1096, { spoilers: true });
      expect(withSpoilers.trimmed).toBe(false);
      expect(withSpoilers.content).toBe(mixedContent);

      // Circuit breaker: >50% of text is future-year lines -> abort trimming & return intact original
      const mostlyFuture = [
        '简介：角色条目。',
        '- 1101年：这里是一段非常长非常长的未来剧透正文，用来测试超过百分之五十字符占比时的安全熔断机制是否生效。',
        '- 1102年：这里还有另一段同样很长的终章剧透描述，保证被移除字符占比明显超过一半。',
      ].join('\n');
      const aborted = trimFutureSpoilerLines(mostlyFuture, 1096, { spoilers: false });
      expect(aborted.trimmed).toBe(false);
      expect(aborted.content).toBe(mostlyFuture);
    });
  });

  // =========================================================================
  // Group 3: Lazy trigger, manual lock persistence, worldSettings.overrides precedence & enable action
  // =========================================================================
  describe('3. lazy trigger, manual lock immunity, overrides precedence & applyLoreScan enable support', () => {
    it('skips unmentioned groups lazily, honors manual locks across time jumps, and never overwrites worldSettings.overrides', () => {
      const talulahCopies1 = makeTalulahVariants();
      const routes: Record<string, WorldVariantRoute> = {};

      // Scan 1: Talulah NOT mentioned -> lazy skip (0 routes written, disk defaults untouched)
      const scan1 = applyLoreVariantScan(
        { globalLore: talulahCopies1 },
        {
          enabled: true,
          routes,
          currentYear: 1096,
          triggerText: '今天我们在市集买了几袋干粮，什么特别的事都没发生。',
          onRouteResolved: (r) => { routes[r.groupKey] = r; },
        },
      );
      expect(scan1.appliedGroups).toBe(0);
      expect(scan1.newlyResolved).toHaveLength(0);
      expect(Object.keys(routes)).toHaveLength(0);
      expect(talulahCopies1.find((e) => e.uid === 103)!.disable).toBe(false); // untouched disk default

      // Scan 2: Talulah mentioned -> lazily resolves once as mode:'auto' -> uid 102 (斗士)
      const talulahCopies2 = makeTalulahVariants();
      const scan2 = applyLoreVariantScan(
        { globalLore: talulahCopies2 },
        {
          enabled: true,
          routes,
          currentYear: 1096,
          triggerText: '前方传来消息，塔露拉带着小队过来了。',
          ledgerContextText: '已抹除黑蛇，未断臂。',
          onRouteResolved: (r) => { routes[r.groupKey] = r; },
        },
      );
      expect(scan2.appliedGroups).toBe(1);
      expect(scan2.newlyResolved).toHaveLength(1);
      const gk = scan2.newlyResolved[0].groupKey;
      expect(routes[gk].mode).toBe('auto');
      expect(routes[gk].selectedUid).toBe(102);

      // User manually locks uid 105 (新整合运动) -> subsequent time jump to 1096 or 1102 NEVER overrides manual lock!
      routes[gk] = {
        ...routes[gk],
        selectedUid: 105,
        selectedLabel: '新整合运动',
        mode: 'manual',
        reason: '已在本局手动锁定「新整合运动」',
      };
      const talulahCopies3 = makeTalulahVariants();
      const onResolvedAfterManual = vi.fn();
      const scan3 = applyLoreVariantScan(
        { globalLore: talulahCopies3 },
        {
          enabled: true,
          routes,
          currentYear: 1096,
          triggerText: '塔露拉再次现身。',
          ledgerContextText: '1096年，未断臂，已抹除黑蛇。',
          onRouteResolved: onResolvedAfterManual,
        },
      );
      expect(scan3.appliedGroups).toBe(1);
      expect(onResolvedAfterManual).not.toHaveBeenCalled();
      expect(talulahCopies3.find((e) => e.uid === 105)!.disable).toBe(false);
      expect(talulahCopies3.find((e) => e.uid === 102)!.disable).toBe(true);
      expect(talulahCopies3.find((e) => e.uid === 103)!.disable).toBe(true);

      // Clearing manual lock back to auto restores year/ledger selection (102 斗士)
      const group = scan3.groups[0];
      const backToAuto = selectLoreVariantForState(group, {
        currentYear: 1096,
        ledgerContextText: '已抹除黑蛇，未断臂。',
        existingRoute: null,
      });
      expect(backToAuto.mode).toBe('auto');
      expect(backToAuto.selected?.uid).toBe(102);

      // Coexistence with worldSettings.overrides: protected entry uid 103 MUST NOT be overwritten by variant router!
      const talulahCopies4 = makeTalulahVariants();
      talulahCopies4.find((e) => e.uid === 103)!.content = '【本局设定手动改写后的正文】';
      const protectedKeys = new Set<string>([`${BOOK}|103`]);
      applyLoreVariantScan(
        { globalLore: talulahCopies4 },
        {
          enabled: true,
          routes: { [gk]: { ...backToAuto.route! } },
          currentYear: 1096,
          protectedOverrideKeys: protectedKeys,
        },
      );
      expect(talulahCopies4.find((e) => e.uid === 102)!.disable).toBe(false);
      // uid 103 was protected by worldSettings.overrides so router left its disable & content untouched
      expect(talulahCopies4.find((e) => e.uid === 103)!.disable).toBe(false);
      expect(talulahCopies4.find((e) => e.uid === 103)!.content).toBe('【本局设定手动改写后的正文】');
    });

    it('supports WorldOverride action:"enable" in applyLoreScan and defaults loreVariantRouting to true', () => {
      const origContent = '初始关闭的早期条目正文。';
      const scanList = {
        globalLore: [
          { world: BOOK, uid: 102, comment: '塔露拉(斗士)', content: origContent, disable: true },
        ],
        characterLore: [],
        chatLore: [],
        personaLore: [],
      };
      const override: WorldOverride = {
        id: 'ov_enable_1',
        kind: 'lore',
        book: BOOK,
        uid: 102,
        title: '塔露拉(斗士)',
        action: 'enable',
        content: '启用并微调后的早期条目正文。',
        original: origContent,
        originalHash: textHash(origContent),
        reason: '本局形态启用',
      };
      const applied = applyLoreScan(
        scanList,
        { overrides: new Map([[`${BOOK}|102`, override]]), additions: [] },
        {},
      );
      expect(applied.applied).toBe(1);
      expect(scanList.globalLore[0].disable).toBe(false);
      expect(scanList.globalLore[0].content).toBe('启用并微调后的早期条目正文。');

      // Settings default check
      expect(DEFAULT_SETTINGS.loreVariantRouting).toBe(true);
      const stSettings = accountSettings({});
      expect(stSettings.loreVariantRouting).toBe(true);
    });
  });

  // =========================================================================
  // Group 4: Character Peek data projection & HTML rendering
  // =========================================================================
  describe('4. Character Peek data & interactive HTML rendering', () => {
    it('projects loreVariant for matched characters, returns null for non-variant characters, and renders buttons/badges/auto-reset', () => {
      const pack = makeTestPack();
      const state = reduce(pack, []);
      const index = new WorldIndex(pack, state);
      const groups = detectLoreVariantGroups(makeTalulahVariants());
      const talulahGroup = groups[0];

      const manualRoute: WorldVariantRoute = {
        groupKey: talulahGroup.groupKey,
        characterName: '塔露拉',
        book: BOOK,
        selectedUid: 102,
        selectedLabel: '斗士',
        mode: 'manual',
        reason: '已在本局手动锁定「斗士」（仅本局内存生效，不改动原世界书）',
        updatedAt: Date.now(),
        currentYear: 1096,
      };
      const campaign = makeCampaign(pack.hash, { [talulahGroup.groupKey]: manualRoute });
      const stubEngine = { entitySnapshotAt: () => null, mindPlanFor: () => null };
      const curLoc = { located: true, label: '冻原营地', query: '冻原营地', placeIds: [] };

      // Matched character -> complete loreVariant payload
      const peekTalulah = buildCharacterPeekData({
        engine: stubEngine,
        campaign,
        replay: { state, applied: [] },
        index,
        entityId: 'char-talulah',
        present: true,
        currentLocation: curLoc,
        player: null,
        nowTick: T(0, 8, 0),
        spoilers: false,
        loreVariantGroups: groups,
      });
      expect(peekTalulah.loreVariant).not.toBeNull();
      expect(peekTalulah.loreVariant!.mode).toBe('manual');
      expect(peekTalulah.loreVariant!.options).toHaveLength(5);
      expect(peekTalulah.loreVariant!.options.find((o) => o.uid === 102)?.selected).toBe(true);
      expect(peekTalulah.loreVariant!.options.find((o) => o.uid === 103)?.diskDefault).toBe(true);
      expect(peekTalulah.loreVariant!.options.find((o) => o.uid === 103)?.selected).toBe(false);

      // HTML rendering checks: section header, manual badge, aria-pressed, group/uid data attrs, and 恢复自动 button
      const html = renderCharacterPeekHtml(peekTalulah, { spoilers: false, thoughtsRevealed: false });
      expect(html).toContain('世界书形态（仅本局生效）');
      expect(html).toContain('本局锁定');
      expect(html).not.toContain(talulahGroup.groupKey);
      expect(html).toContain('data-peek-variant-group="current"');
      expect(html).toContain('data-peek-variant-auto="current"');
      const revealed = renderCharacterPeekHtml(peekTalulah, { spoilers: true, thoughtsRevealed: false });
      expect(revealed).toContain(`data-peek-variant-group="${talulahGroup.groupKey}"`);
      expect(html).toContain('data-peek-variant-uid="102" aria-pressed="true"');
      expect(html).toContain('data-peek-variant-uid="103" aria-pressed="false"');
      expect(revealed).toContain(`data-peek-variant-auto="${talulahGroup.groupKey}"`);
      expect(html).toContain('恢复自动');

      // Non-variant character -> loreVariant is null and HTML omits variant section
      const peekBystander = buildCharacterPeekData({
        engine: stubEngine,
        campaign,
        replay: { state, applied: [] },
        index,
        entityId: 'char-bystander',
        present: false,
        currentLocation: curLoc,
        player: null,
        nowTick: T(0, 8, 0),
        spoilers: false,
        loreVariantGroups: groups,
      });
      expect(peekBystander.loreVariant).toBeNull();
      const htmlBystander = renderCharacterPeekHtml(peekBystander, { spoilers: false, thoughtsRevealed: false });
      expect(htmlBystander).not.toContain('世界书形态（仅本局生效）');
    });
  });
});
