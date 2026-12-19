import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import {
  assetState,
  type Assets,
  type CampaignData,
  type CanonPack,
  type CardBridge,
  type LoadedPack,
} from '../../src/core';
import { validatePack } from '../../src/core/domain/pack';
import {
  baseKey,
  replay,
  stateHash,
  validateAgainstPrefix,
  validateDependencies,
} from '../../src/core/runtime/replay';
import { emptyState } from '../../src/core/domain/reducer';
import type { Interpretation, SourceEntry } from '../../src/core/runtime/types';
import {
  emptyAliasConfig,
  findDuplicatePersonCandidates,
} from '../../src/hosts/sillytavern/atlas-aliases';
import {
  extractInitVarLore,
  parseInitVarData,
  sanitizeInitVarData,
  selectInitVarOps,
  sniffInitVarAssets,
  type InitVarRawEntry,
} from '../../src/hosts/sillytavern/atlas-initvar';
import type { Cache, Item } from '../../src/hosts/sillytavern/atlas-pipeline';
import type { Unit } from '../../src/hosts/sillytavern/atlas-source';
import { demoRaw, ordinary } from './helpers';

function makeUnit(hash: string, uid: number, title: string, body: string): Unit {
  return {
    hash,
    body,
    lane: '人物关系',
    keys: [title],
    refs: [{ book: '港口设定集', uid: String(uid), title, part: 1 }],
  };
}

function makeItem(over: Partial<Item> & Pick<Item, 'kind' | 'name' | 'text' | 'quote'>): Item {
  return {
    people: [],
    keys: [],
    place: '',
    condition: '',
    day: null,
    time: '',
    result: '',
    ...over,
  };
}

function makeCampaign(assetJournal: CampaignData['assetJournal'] = []): Pick<CampaignData, 'manifest' | 'assetJournal'> {
  return {
    manifest: [{ messageId: 'm0', variantId: 'v0', role: 'gm', contentHash: 'h0' }],
    assetJournal,
  };
}

function emptyAssets(): Assets {
  return assetState(makeCampaign());
}

function makeBridge(money: boolean, items: boolean): CardBridge {
  return {
    stamp: 'bridge-stamp',
    money,
    items,
    context: '',
    rows: [],
    floor: 0,
    swipe: 0,
  };
}

function loadDemoPack(): LoadedPack {
  const raw = demoRaw() as CanonPack;
  ordinary(raw);
  const res = validatePack(raw);
  if (!res.ok || !res.loaded) throw new Error('invalid demo pack: ' + JSON.stringify(res.errors));
  return res.loaded;
}

describe('R1 Perf Fix · atlas-aliases findDuplicatePersonCandidates (900 persons / 350 units)', () => {
  it('scans 900 synthetic persons across 350 units in < 250ms with exact deterministic detection', () => {
    const units: Unit[] = [];
    const cache: Cache = {};

    // Seed 350 units with 900 total synthetic persons (~2-3 per unit, plus dense faction roster units)
    const familyNames = ['陆', '顾', '林', '沈', '周', '苏', '唐', '许', '贺', '韩', '叶', '江', '谢', '温', '程', '宋', '严', '魏'];
    const givenA = ['清', '明', '远', '安', '知', '行', '云', '景', '寒', '星', '澜', '深', '舟', '白', '霜', '墨', '言', '尘', '青', '微'];
    const givenB = ['河', '山', '川', '泽', '岚', '风', '竹', '松', '鹤', '影', '桥', '港', '帆', '灯', '石', '羽', '亭', '轩', '渊', '洲'];

    // Deterministic unique names for 888 synthetic filler characters + 12 structured test characters = 900 persons
    const fillerNames: string[] = [];
    outer: for (const f of familyNames) {
      for (const a of givenA) {
        for (const b of givenB) {
          if (a === b) continue;
          const candidate = `${f}${a}${b}`;
          if (
            candidate === '严青梧' ||
            candidate === '宋云澜' ||
            candidate === '顾寒鸦' ||
            candidate === '林深海' ||
            candidate === '贺苍羽'
          ) {
            continue;
          }
          fillerNames.push(candidate);
          if (fillerNames.length >= 888) break outer;
        }
      }
    }
    expect(fillerNames).toHaveLength(888);

    // 345 regular units + 5 structured signal/noise units = 350 units
    let cursor = 0;
    for (let uIdx = 0; uIdx < 345; uIdx++) {
      const count = uIdx < 198 ? 3 : 2; // 198*3 + 147*2 = 594 + 294 = 888
      const group = fillerNames.slice(cursor, cursor + count);
      cursor += count;

      // Include parentheticals, narrative cues, and co-occurrence noise to exercise hot paths
      const bodyParts = [
        `${group.join('、')}同驻北境第 ${uIdx + 1} 哨站（冬季换防编组），负责日常巡逻与补给护送。`,
        `档案备注：本组值守成员均来自外海商团，执行港务厅编外任务（常规轮换）。`,
      ];
      // Periodically inject dense multi-person roster co-occurrence with unrelated cue words
      if (uIdx % 15 === 0 && uIdx > 0) {
        const prevGroup = fillerNames.slice(Math.max(0, cursor - 24), cursor);
        bodyParts.push(
          `联席名单：${prevGroup.join('、')}曾于港区集结，期间由港务长宣布代号轮换制度。`,
        );
      }
      const hash = `u_syn_${uIdx}`;
      units.push(makeUnit(hash, uIdx + 1, `哨站档案_${uIdx + 1}`, bodyParts.join('\n')));

      const items: Item[] = group.map((name, idx) =>
        makeItem({
          kind: 'person',
          name,
          text: `第 ${uIdx + 1} 哨站值守人员，编号 ${idx + 1}，擅长航海观测与常规防务。`,
          quote: bodyParts[0],
        }),
      );
      if (group.length >= 2) {
        items.push(
          makeItem({
            kind: 'relation',
            name: `${group[0]}与${group[1]}`,
            text: '同哨站值守搭档',
            people: [group[0], group[1]],
            quote: bodyParts[0],
          }),
        );
      }
      cache[hash] = {
        items,
        skip: '',
        issues: [],
        reviewed: true,
        approved: true,
        model: 'test',
      };
    }
    expect(cursor).toBe(888);

    // Unit 346: Explicit parenthetical alias + bystander (reuses fillerNames[0] as shared neighbor -> exact 900 persons)
    const sharedPeer = fillerNames[0];
    units.push(
      makeUnit(
        'u_sig_1',
        346,
        '督察档案',
        `严青梧（简称青梧）长期担任港务督察，与同僚${sharedPeer}共事多年。`,
      ),
    );
    cache.u_sig_1 = {
      items: [
        makeItem({ kind: 'person', name: '严青梧', text: '港务督察', quote: '严青梧（简称青梧）长期担任港务督察' }),
        makeItem({ kind: 'person', name: '青梧', text: '督察简称', quote: '严青梧（简称青梧）长期担任港务督察' }),
        makeItem({ kind: 'relation', name: '共事', text: '同僚', people: ['严青梧', sharedPeer], quote: `与同僚${sharedPeer}共事多年。` }),
        makeItem({ kind: 'relation', name: '共事2', text: '同僚', people: ['青梧', sharedPeer], quote: `与同僚${sharedPeer}共事多年。` }),
      ],
      skip: '',
      issues: [],
      reviewed: true,
      approved: true,
      model: 'test',
    };

    // Unit 347: Explicit bridge alias ("本名A，代号B") + partial-name false positive ("苍" vs "苍羽皇")
    units.push(
      makeUnit(
        'u_sig_2',
        347,
        '代号档案',
        '本名宋云澜，代号云澜，负责北境通讯。本名贺苍羽，代号苍羽皇，驻守南塔。',
      ),
    );
    cache.u_sig_2 = {
      items: [
        makeItem({ kind: 'person', name: '宋云澜', text: '北境通讯官', quote: '本名宋云澜，代号云澜' }),
        makeItem({ kind: 'person', name: '云澜', text: '通讯官代号', quote: '本名宋云澜，代号云澜' }),
        makeItem({ kind: 'person', name: '贺苍羽', text: '南塔守望者', quote: '本名贺苍羽，代号苍羽皇' }),
        makeItem({ kind: 'person', name: '苍羽皇', text: '南塔称号', quote: '本名贺苍羽，代号苍羽皇' }),
        makeItem({ kind: 'person', name: '苍', text: '另一位独立斥候', quote: '本名贺苍羽，代号苍羽皇' }),
      ],
      skip: '',
      issues: [],
      reviewed: true,
      approved: true,
      model: 'test',
    };

    // Unit 348: Subject-bio codename ("代号寒鸦，..." on 顾寒鸦)
    units.push(
      makeUnit('u_sig_3', 348, '巡逻队简介', '港口夜巡队由经验丰富的老兵组成。'),
    );
    cache.u_sig_3 = {
      items: [
        makeItem({ kind: 'person', name: '顾寒鸦', text: '代号寒鸦，港口夜巡队老兵', quote: '港口夜巡队由经验丰富的老兵组成。' }),
        makeItem({ kind: 'person', name: '寒鸦', text: '夜巡队老兵简称', quote: '港口夜巡队由经验丰富的老兵组成。' }),
      ],
      skip: '',
      issues: [],
      reviewed: true,
      approved: true,
      model: 'test',
    };

    // Unit 349: Title variant with shared neighbor ("林深海督察" vs "林深海")
    units.push(
      makeUnit('u_sig_4', 349, '港务会议', `林深海督察与${sharedPeer}商讨冬防。林深海曾与${sharedPeer}巡查外堤。`),
    );
    cache.u_sig_4 = {
      items: [
        makeItem({ kind: 'person', name: '林深海督察', text: '港务冬防负责人', quote: `林深海督察与${sharedPeer}商讨冬防。` }),
        makeItem({ kind: 'person', name: '林深海', text: '港务外堤巡查负责人', quote: `林深海曾与${sharedPeer}巡查外堤。` }),
        makeItem({ kind: 'relation', name: '会议1', text: '同僚', people: ['林深海督察', sharedPeer], quote: `林深海督察与${sharedPeer}商讨冬防。` }),
        makeItem({ kind: 'relation', name: '会议2', text: '同僚', people: ['林深海', sharedPeer], quote: `林深海曾与${sharedPeer}巡查外堤。` }),
      ],
      skip: '',
      issues: [],
      reviewed: true,
      approved: true,
      model: 'test',
    };

    // Unit 350: Slash-list false positive ("本名：甲号/乙号/丙号") — 1 extra person (total 900!)
    units.push(
      makeUnit('u_sig_5', 350, '编号名单', '本名：甲号/乙号/丙号，分属不同分队。'),
    );
    cache.u_sig_5 = {
      items: [
        makeItem({ kind: 'person', name: '甲号', text: '本名：甲号/乙号/丙号，第一分队', quote: '本名：甲号/乙号/丙号' }),
      ],
      skip: '',
      issues: [],
      reviewed: true,
      approved: true,
      model: 'test',
    };

    expect(units).toHaveLength(350);

    const t0 = performance.now();
    const scan1 = findDuplicatePersonCandidates(units, cache, emptyAliasConfig());
    const elapsedMs = performance.now() - t0;

    expect(scan1.persons).toHaveLength(900);
    expect(elapsedMs).toBeLessThan(250);

    const pairs = scan1.candidates.map((c) => `${c.from}->${c.to}`);
    expect(pairs).toContain('青梧->严青梧');
    expect(pairs).toContain('云澜->宋云澜');
    expect(pairs).toContain('苍羽皇->贺苍羽');
    expect(pairs).toContain('寒鸦->顾寒鸦');
    expect(pairs).toContain('林深海督察->林深海');

    // Exact signals & quotes verified
    const qingwu = scan1.candidates.find((c) => c.from === '青梧' && c.to === '严青梧')!;
    expect(qingwu.signals).toContain('explicit_alias');
    expect(qingwu.evidenceQuote).toContain('严青梧（简称青梧）');

    const hanya = scan1.candidates.find((c) => c.from === '寒鸦' && c.to === '顾寒鸦')!;
    expect(hanya.signals).toContain('explicit_alias');
    expect(hanya.evidenceQuote).toContain('顾寒鸦：代号寒鸦');

    const titleCand = scan1.candidates.find((c) => c.from === '林深海督察' && c.to === '林深海')!;
    expect(titleCand.signals).toContain('title_variant');
    expect(titleCand.signals).toContain('shared_relations');

    // Partial-name boundary & bystander noise MUST stay rejected
    expect(pairs.some((p) => p === '苍->贺苍羽' || p === '贺苍羽->苍')).toBe(false);
    expect(pairs.some((p) => p.includes(sharedPeer) && (p.includes('严青梧') || p.includes('青梧')))).toBe(false);

    // 100% deterministic output across repeated invocations
    const scan2 = findDuplicatePersonCandidates(units, cache, emptyAliasConfig());
    expect(scan2).toEqual(scan1);
  });

  it('preserves exact matching for case-insensitive English cues and nested parentheses', () => {
    const u = makeUnit(
      'u_edge',
      1,
      'English & Nested Parens',
      [
        'Elena Vance, AKA Vesper, leads the harbor watch.',
        'Archive note: OuterName（InnerAlias（SubTag）） was spotted near the pier.',
      ].join('\n'),
    );
    const cache: Cache = {
      u_edge: {
        items: [
          makeItem({ kind: 'person', name: 'Elena Vance', text: 'Harbor watch captain', quote: 'Elena Vance, AKA Vesper' }),
          makeItem({ kind: 'person', name: 'Vesper', text: 'Watch codename', quote: 'Elena Vance, AKA Vesper' }),
          makeItem({ kind: 'person', name: 'InnerAlias', text: 'Pier scout', quote: 'OuterName（InnerAlias（SubTag））' }),
          makeItem({ kind: 'person', name: 'SubTag', text: 'Scout tag', quote: 'OuterName（InnerAlias（SubTag））' }),
        ],
        skip: '',
        issues: [],
        reviewed: true,
        approved: true,
        model: 'test',
      },
    };
    const res = findDuplicatePersonCandidates([u], cache);
    const pairs = res.candidates.map((c) => `${c.from}->${c.to}`);
    expect(pairs).toContain('Vesper->Elena Vance');
    expect(pairs).toContain('SubTag->InnerAlias');
  });
});

describe('R1 Perf Fix · replay.ts incremental seenById map across 400+ floors', () => {
  it('replays 440 floors with system messages, cross-floor dependencies, and agency quotes cleanly and detects every invalidation', () => {
    const pack = loadDemoPack();
    const baseStateHash = stateHash(emptyState(pack));
    const entries: SourceEntry[] = [];
    const store: Record<string, Interpretation[]> = {};

    const totalFloors = 440;
    for (let i = 0; i < totalFloors; i++) {
      const role: SourceEntry['role'] = i % 25 === 10 ? 'system' : i % 2 === 0 ? 'user' : 'gm';
      const entry: SourceEntry = {
        index: i,
        messageId: `msg_${i}`,
        variantId: 'v0',
        contentHash: `hash_${i}`,
        role,
        name: role === 'user' ? 'Player' : role === 'gm' ? 'GM' : 'System',
        text:
          role === 'user'
            ? `Floor ${i}: I check ledger entry #${i} and inspect the dock.`
            : role === 'gm'
              ? `Floor ${i}: The harbor stays quiet while lantern #${i} glows.`
              : `System note at floor ${i}.`,
      };
      entries.push(entry);
      if (role === 'system') continue;

      const dependsOn: { messageId: string; contentHash: string }[] = [];
      const playerActions: Interpretation['playerActions'] = [];
      if (i > 0) {
        // Depend on immediately preceding floor (including when preceding floor is a system message!)
        dependsOn.push({ messageId: entries[i - 1].messageId, contentHash: entries[i - 1].contentHash });
      }
      if (i >= 20 && i % 20 === 1) {
        // Long-range dependency on floor 0 and an earlier user floor
        dependsOn.push({ messageId: entries[0].messageId, contentHash: entries[0].contentHash });
        const priorUser = entries[i - 1];
        if (priorUser.role === 'user') {
          playerActions.push({
            quote: `checked ledger entry #${i - 1}`,
            authorizedBy: { messageId: priorUser.messageId, quote: `I check ledger entry #${i - 1}` },
          });
        }
      }

      const key = baseKey(entry);
      store[key] = [
        {
          key,
          messageId: entry.messageId,
          variantId: entry.variantId,
          contentHash: entry.contentHash,
          role,
          commitId: `c_${i}`,
          createdAt: 1000 + i,
          origin: 'engine_commit',
          records: [],
          intents: [],
          stateClaims: [],
          playerActions,
          dependsOn,
          sceneEnd: null,
          flashback: false,
          sceneEntities: [],
          offscreenBasis: [],
          warnings: [],
          basisStateHash: baseStateHash,
          basisScope: {},
        },
      ];
    }

    // 1. Valid 440-floor replay completes with zero issues
    const t0 = performance.now();
    const okRes = replay({ pack, branchId: 'main', bootstrap: [], entries, store });
    const replayMs = performance.now() - t0;
    expect(okRes.issue).toBeNull();
    const nonSystemCount = entries.filter((e) => e.role !== 'system').length;
    expect(okRes.applied).toHaveLength(nonSystemCount);
    expect(replayMs).toBeLessThan(1500);

    // 2. Direct validateDependencies() parity with and without prebuilt Map at floor 421
    const targetIdx = 421;
    const targetInterp = store[baseKey(entries[targetIdx])][0];
    const manualMap = new Map(entries.slice(0, targetIdx).map((e) => [e.messageId, e]));
    expect(validateDependencies(targetInterp, entries, targetIdx)).toEqual([]);
    expect(validateDependencies(targetInterp, entries, targetIdx, manualMap)).toEqual([]);

    // 3. Forward dependency on floor >= i MUST be rejected (seenById must only contain floors < i!)
    const forwardInterp: Interpretation = {
      ...targetInterp,
      dependsOn: [{ messageId: entries[targetIdx].messageId, contentHash: entries[targetIdx].contentHash }],
    };
    const forwardStore = { ...store, [baseKey(entries[targetIdx])]: [forwardInterp] };
    const forwardRes = replay({ pack, branchId: 'main', bootstrap: [], entries, store: forwardStore });
    expect(forwardRes.issue).not.toBeNull();
    expect(forwardRes.issue!.index).toBe(targetIdx);
    expect(forwardRes.issue!.status).toBe('needs_reeval');
    expect(forwardRes.issue!.reasons.some((r) => r.includes(`depends on message ${entries[targetIdx].messageId}`))).toBe(true);
    expect(validateDependencies(forwardInterp, entries, targetIdx)).toEqual(
      validateDependencies(forwardInterp, entries, targetIdx, manualMap),
    );

    // 4. Edited contentHash on earlier floor (floor 0) invalidates dependent floor (floor 21, first long-range dep)
    const editedEntries = entries.map((e, idx) => (idx === 0 ? { ...e, contentHash: 'hash_0_edited' } : e));
    const editedKey0 = baseKey(editedEntries[0]);
    const editedStore: Record<string, Interpretation[]> = {
      ...store,
      [editedKey0]: [{ ...store[baseKey(entries[0])][0], key: editedKey0, contentHash: 'hash_0_edited' }],
    };
    // Keep floor 1 depending on new hash_0_edited so we specifically hit floor 21's stale hash_0 dependency!
    const key1 = baseKey(editedEntries[1]);
    editedStore[key1] = [
      { ...store[key1][0], dependsOn: [{ messageId: 'msg_0', contentHash: 'hash_0_edited' }] },
    ];
    const hashMismatchRes = replay({ pack, branchId: 'main', bootstrap: [], entries: editedEntries, store: editedStore });
    expect(hashMismatchRes.issue).not.toBeNull();
    expect(hashMismatchRes.issue!.index).toBe(21);
    expect(hashMismatchRes.issue!.status).toBe('needs_reeval');
    expect(hashMismatchRes.issue!.reasons.some((r) => r.includes('whose content changed'))).toBe(true);

    // 5. Broken playerActions.authorizedBy quote at floor 421 caught cleanly
    const brokenQuoteEntries = entries.map((e, idx) =>
      idx === 420 ? { ...e, text: 'Floor 420: Completely different player action.' } : e,
    );
    const quoteRes = replay({ pack, branchId: 'main', bootstrap: [], entries: brokenQuoteEntries, store });
    expect(quoteRes.issue).not.toBeNull();
    expect(quoteRes.issue!.index).toBe(421);
    expect(quoteRes.issue!.status).toBe('needs_reeval');
    expect(quoteRes.issue!.reasons.some((r) => r.includes('is no longer authorized'))).toBe(true);

    // 6. validateAgainstPrefix with/without priorById produces identical reasons
    const state0 = emptyState(pack);
    const brokenMap = new Map(brokenQuoteEntries.slice(0, 421).map((e) => [e.messageId, e]));
    expect(validateAgainstPrefix(targetInterp, state0, pack, brokenQuoteEntries, 421)).toEqual(
      validateAgainstPrefix(targetInterp, state0, pack, brokenQuoteEntries, 421, brokenMap),
    );
  });
});

describe('R1 Generic [InitVar] Fixes · $-prefixed data subtrees & generic protagonist bag assets', () => {
  it('preserves generic $-prefixed data subtrees ($角色档案 / $characters) while stripping MVU & JSON-Schema $-meta keys', () => {
    const raw = JSON.stringify({
      $meta: { extensible: true },
      $META: { strictSet: true },
      $schema: 'https://example.com/schema.json',
      $ref: '#/defs/char',
      $defs: { char: {} },
      $id: 'urn:test:schema',
      $comment: 'internal schema comment',
      $vocabulary: { core: true },
      $dynamicRef: '#meta',
      $dynamicAnchor: 'meta',
      $anchor: 'root',
      $recursiveRef: '#',
      $recursiveAnchor: true,
      $template: { hp: 100 },
      $extensible: true,
      $strictSet: true,
      $strictTemplate: true,
      $required: ['系统'],
      $: 'bare-dollar-should-strip',
      $_private: 'secret',
      $updateRule: '每轮更新',
      $api_key: ['sk', '1234567890abcdefghij'].join('-'),
      系统: {
        $角色档案: {
          林晚: { 身份: '港务测绘师', 出身: '白帆港', hp: 100 },
        },
      },
      $characters: {
        Captain: { role: 'Harbor Master', origin: 'North Pier' },
      },
    });

    const parsed = parseInitVarData(raw);
    expect(parsed.ok).toBe(true);

    const cleanLore = sanitizeInitVarData(parsed.data!, 'lore');
    // All MVU / JSON-Schema / private / credential $-keys MUST be stripped
    for (const stripped of [
      '$meta', '$META', '$schema', '$ref', '$defs', '$id', '$comment',
      '$vocabulary', '$dynamicRef', '$dynamicAnchor', '$anchor',
      '$recursiveRef', '$recursiveAnchor', '$template', '$extensible',
      '$strictSet', '$strictTemplate', '$required', '$', '$_private',
      '$updateRule', '$api_key',
    ]) {
      expect(Object.prototype.hasOwnProperty.call(cleanLore, stripped)).toBe(false);
    }

    // Legitimate $-prefixed data trees MUST be preserved!
    const sys = cleanLore.系统 as Record<string, unknown>;
    expect(sys).toBeDefined();
    const archive = sys.$角色档案 as Record<string, Record<string, unknown>>;
    expect(archive).toBeDefined();
    expect(archive.林晚).toMatchObject({ 身份: '港务测绘师', 出身: '白帆港' });

    const chars = cleanLore.$characters as Record<string, Record<string, unknown>>;
    expect(chars).toBeDefined();
    expect(chars.Captain).toMatchObject({ role: 'Harbor Master', origin: 'North Pier' });

    // Route 1 lore extraction outputs static lore from both `$角色档案` and `$characters`
    const lore = extractInitVarLore('[InitVar] 世界与档案', raw);
    expect(lore).not.toBeNull();
    expect(lore!.body).toContain('港务测绘师');
    expect(lore!.body).toContain('白帆港');
    expect(lore!.body).toContain('Harbor Master');
    expect(lore!.body).not.toContain('$meta');
    expect(lore!.body).not.toContain('internal schema comment');
    expect(lore!.body).not.toContain('hp');

    // Unwrapping `stat_data` still ignores `$meta` while preserving sibling `$角色档案`
    const wrappedWithMeta = parseInitVarData(JSON.stringify({ $meta: { extensible: true }, stat_data: { 世界: { 地点: '白帆港' } } }));
    expect(wrappedWithMeta.ok).toBe(true);
    expect(wrappedWithMeta.data!.世界).toBeDefined();

    const wrappedWithData = parseInitVarData(
      JSON.stringify({ $角色档案: { 旅人: { 身份: '测绘师' } }, stat_data: { 世界: { 地点: '白帆港' } } }),
    );
    expect(wrappedWithData.ok).toBe(true);
    expect(wrappedWithData.data!.$角色档案).toBeDefined();
  });

  it('detects Route 2 starting currency and items nested under 人物.背包.* while respecting CardBridge locks and avoiding NPC list false positives', () => {
    const entries: InitVarRawEntry[] = [
      {
        book: '主世界书',
        uid: '101',
        title: '[InitVar] 角色初始状态',
        content: JSON.stringify({
          人物: {
            姓名: '探索者',
            背包: {
              通用币: 10,
              急救包: 2,
              物品: ['手电筒', '压缩干粮 × 3'],
              纪念币: '刻有旧港徽记的黄铜牌',
            },
          },
        }),
      },
    ];

    // 1. Unrestricted player sniff: 通用币 -> purse, 急救包/手电筒/压缩干粮/纪念币 -> items
    const prop = sniffInitVarAssets(entries, {
      actor: { id: 'p1', name: '林晚', kind: 'person', player: true },
      player: 'p1',
      state: emptyAssets(),
    });
    const purses = prop.candidates.filter((c) => c.kind === 'purse');
    const items = prop.candidates.filter((c) => c.kind === 'item' || c.kind === 'gear');
    expect(purses).toHaveLength(1);
    expect(purses[0].op).toMatchObject({ op: 'open', owner: 'p1', currency: '通用币', amount: '10' });
    expect(items.some((i) => i.op.name === '通用币')).toBe(false);
    expect(items.map((i) => [i.op.name, i.op.count])).toEqual([
      ['急救包', 2],
      ['手电筒', 1],
      ['压缩干粮', 3],
      ['纪念币', 1],
    ]);

    // Replay selected ops through assetState() cleanly
    const sel = selectInitVarOps(prop.candidates, prop.candidates.map((c) => c.id));
    const replayed = assetState(makeCampaign(), {
      id: 'b-init',
      at: 1,
      anchor: { messageId: 'm0', variantId: 'v0', role: 'gm', contentHash: 'h0' },
      ops: sel.ops,
    });
    expect(replayed.accounts).toHaveLength(1);
    expect(replayed.accounts[0]).toMatchObject({ owner: 'p1', currency: '通用币', cents: 1000 });
    expect(replayed.items.map((x) => [x.name, x.count])).toEqual([
      ['急救包', 2],
      ['手电筒', 1],
      ['压缩干粮', 3],
      ['纪念币', 1],
    ]);

    // 2. CardBridge money=true, items=false -> blocks 人物.背包.通用币 purse, keeps items unlocked!
    const propMoneyLocked = sniffInitVarAssets(entries, {
      actor: { id: 'p1', name: '林晚', kind: 'person', player: true },
      player: 'p1',
      state: emptyAssets(),
      bridge: makeBridge(true, false),
    });
    const lockedPurse = propMoneyLocked.candidates.find((c) => c.kind === 'purse')!;
    expect(lockedPurse.blockedByBridge).toBe(true);
    expect(lockedPurse.defaultSelected).toBe(false);
    expect(propMoneyLocked.candidates.filter((c) => c.kind === 'item').every((c) => !c.blockedByBridge && c.defaultSelected)).toBe(true);
    const forcedMoneySel = selectInitVarOps(propMoneyLocked.candidates, propMoneyLocked.candidates.map((c) => c.id));
    expect(forcedMoneySel.skippedBlocked).toBe(1);
    expect(forcedMoneySel.ops.every((o) => o.op === 'register')).toBe(true);

    // 3. CardBridge money=false, items=true -> blocks items, keeps 通用币 purse unlocked!
    const propItemsLocked = sniffInitVarAssets(entries, {
      actor: { id: 'p1', name: '林晚', kind: 'person', player: true },
      player: 'p1',
      state: emptyAssets(),
      bridge: makeBridge(false, true),
    });
    expect(propItemsLocked.candidates.find((c) => c.kind === 'purse')!.blockedByBridge).toBe(false);
    expect(propItemsLocked.candidates.filter((c) => c.kind === 'item').every((c) => c.blockedByBridge && !c.defaultSelected)).toBe(true);

    // 4. Generic English containers (`character`, `char`) with direct asset fields work too
    for (const containerKey of ['角色', 'character', 'char']) {
      const p = sniffInitVarAssets(
        [
          {
            book: '主世界书',
            uid: `g-${containerKey}`,
            title: '[InitVar] generic char',
            content: JSON.stringify({ [containerKey]: { bag: { credits: 45, Compass: 1 } } }),
          },
        ],
        {
          actor: { id: 'p1', name: '林晚', kind: 'person', player: true },
          player: 'p1',
          state: emptyAssets(),
        },
      );
      expect(p.candidates.filter((c) => c.kind === 'purse').map((c) => [c.op.currency, c.op.amount])).toEqual([
        ['credits', '45'],
      ]);
      expect(p.candidates.filter((c) => c.kind === 'item').map((c) => [c.op.name, c.op.count])).toEqual([
        ['Compass', 1],
      ]);
    }

    // 5. Multi-NPC map under `角色` / `人物` MUST NOT produce player false positives, while NPC target still matches!
    const npcListEntries: InitVarRawEntry[] = [
      {
        book: '主世界书',
        uid: '102',
        title: '[InitVar] 多角色表',
        content: JSON.stringify({
          角色: {
            船长: { 金币: 999, 背包: ['望远镜'] },
            大副: { 金币: 200, 背包: ['罗盘'] },
          },
        }),
      },
    ];
    const playerOnNpcList = sniffInitVarAssets(npcListEntries, {
      actor: { id: 'p1', name: '林晚', kind: 'person', player: true },
      player: 'p1',
      state: emptyAssets(),
    });
    expect(playerOnNpcList.candidates).toEqual([]);

    const npcOnNpcList = sniffInitVarAssets(npcListEntries, {
      actor: { id: 'npc-cap', name: '船长', kind: 'person' },
      player: 'p1',
      state: emptyAssets(),
    });
    expect(npcOnNpcList.candidates.map((c) => c.op.name)).toEqual(['金币账户', '望远镜']);

    // 6. When explicit `玩家` container exists alongside `角色` with direct assets, `玩家` strictly wins without ambiguity!
    const dualPlayerAndChar = sniffInitVarAssets(
      [
        {
          book: '主世界书',
          uid: '103',
          title: '[InitVar] 主角与搭档',
          content: JSON.stringify({
            玩家: { 金币: 50, 背包: ['行军壶'] },
            角色: { 金币: 999, 背包: ['长杖'] },
          }),
        },
      ],
      {
        actor: { id: 'p1', name: '林晚', kind: 'person', player: true },
        player: 'p1',
        state: emptyAssets(),
      },
    );
    expect(dualPlayerAndChar.candidates.map((c) => c.op.name)).toEqual(['金币账户', '行军壶']);
    expect(dualPlayerAndChar.candidates.find((c) => c.kind === 'purse')!.op.amount).toBe('50');

    // 7. Two generic character containers both carrying direct assets emit multi-container warning safely
    const ambigGeneric = sniffInitVarAssets(
      [
        {
          book: '主世界书',
          uid: '104',
          title: '[InitVar] 歧义通用容器',
          content: JSON.stringify({
            人物: { 金币: 10 },
            角色: { 银币: 20 },
          }),
        },
      ],
      {
        actor: { id: 'p1', name: '林晚', kind: 'person', player: true },
        player: 'p1',
        state: emptyAssets(),
      },
    );
    expect(ambigGeneric.candidates).toEqual([]);
    expect(ambigGeneric.warnings.some((w) => w.includes('多个玩家容器'))).toBe(true);
  });
});
