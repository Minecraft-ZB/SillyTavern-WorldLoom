// Offline Playwright multi-viewport & dark/light E2E + visual audit for WorldLoom M24:
// Temporal Entity Slices (Person + Organization), 5-Tier Org Growth & Inline Manual Override/Revert,
// Anti-Spoiler Blind-Play Gate, and 3-Entry GraphPanel Integration (Members / Nature / Map Detail Drawer)
// with real CanonEngine, real entity-slice, real GraphPanel, real mountWorkspaceNav, and real style.css.
//
// 100% offline: zero internet requests, zero ST server, zero paid LLM calls, zero personal/copyrighted data.
// Writes ZERO files unless CANON_M24_SHOTS is set in the environment.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';

const { chromium } = createRequire(process.env.PLAYWRIGHT_PATH || import.meta.url)('playwright');
const SHOTS_DIR = process.env.CANON_M24_SHOTS ? resolve(process.env.CANON_M24_SHOTS) : '';
if (SHOTS_DIR) mkdirSync(SHOTS_DIR, { recursive: true });

const HARNESS_JS = buildSync({
  stdin: {
    contents: `
      import {
        CanonEngine,
        DEFAULT_SETTINGS,
        GraphPanel,
        timelineData,
        setLang,
        sha256,
        newId,
      } from './src/core';
      import {
        registerWorkspaceNav,
        mountWorkspaceNav,
      } from './src/hosts/sillytavern/workspace-nav';

      setLang('zh');

      const DAY = 1440;
      const tickOf = (day, hour = 8, minute = 0) => day * DAY + hour * 60 + minute;

      function makeSyntheticPack() {
        const src = 'src_harbor_chronicle';
        return {
          schema_version: '2.0.0',
          pack_id: 'pack_m24_cangchao_synthetic',
          pack_version: '1.0.0',
          title: '苍潮港航运纪事',
          language: 'zh',
          description: '纯合成原创架空海港测试世界观，用于验证 M24 实体时序档案与组织规模演进。',
          calendar: {
            system: 'relative_day',
            origin_label: '2026-06-01',
            day_length_minutes: 1440,
            time_zone_label: '苍潮港当地时间',
            notes: '纯合成海港相对日历。',
          },
          coverage: {
            start: { day: 0, minute: 480 },
            end: { day: 12, minute: 0 },
            notes: '',
          },
          sources: [
            {
              id: src,
              title: '旧港航海志',
              locator: '卷一',
              kind: 'example',
              notes: '',
            },
          ],
          predicates: [
            { id: 'status', description: '当前状态', value_type: 'string' },
            { id: 'location', description: '所在地点', value_type: 'entity_ref' },
            { id: 'title', description: '职务头衔', value_type: 'string' },
            { id: 'exists', description: '是否存在', value_type: 'boolean' },
            { id: 'members', description: '组织成员', value_type: 'entity_set' },
            { id: 'leader', description: '组织首领', value_type: 'entity_ref' },
            { id: 'headquarters', description: '组织总部', value_type: 'entity_ref' },
            { id: 'controlled_by', description: '据点归属', value_type: 'entity_ref' },
            { id: 'influence', description: '影响力描述', value_type: 'string' },
            { id: 'relation', description: '人际关系', value_type: 'string' },
          ],
          arcs: [
            {
              id: 'arc_harbor',
              title: '苍潮航道篇',
              summary: '苍潮旧港商会的重组与远洋航线开辟。',
              event_ids: ['ev_charter', 'ev_expansion', 'ev_storm_council', 'ev_tide_awakening'],
            },
          ],
          entities: [
            {
              id: 'linlan',
              name: '林岚',
              aliases: ['澜掌舵', '东港领航'],
              kind: 'person',
              static_description: '苍潮旧港出身的年轻航海士。',
              source_refs: [src],
              aspects: {
                nature: [
                  {
                    from_event: null,
                    until_event: 'ev_tide_awakening',
                    habits: '黎明前核对潮汐表与风向旗，习惯把航线草图折成三折收进袖袋。',
                    uses: '黄铜六分仪与防水油布海图。',
                    others: '对船工温和讲理，但绝不容忍隐瞒暗礁情报。',
                    limits: '在陆地官僚议会中缺乏强硬靠山。',
                    perceives: { kinds: ['hidden', 'whereabouts'], how: '凭浪声与桅杆微震即可判断暗潮与来船方位。' },
                  },
                  {
                    from_event: 'ev_tide_awakening',
                    why: '潮汐觉醒之夜后掌握海流共鸣',
                    habits: '站立于主帆瞭望台统筹跨海编队，不再只守旧港一隅。',
                    uses: '潮汐星盘与远洋信号灯。',
                    others: '被各大船队敬为航道裁决者。',
                    limits: '长时引导潮汐共鸣会迅速透支精力。',
                  },
                ],
                mind: {
                  deliberation: 'habitual',
                  sharpness: 'sharp',
                  approach: '以实测航线换取船队信任',
                  thinks_hard_about: '如何在多方商会夹缝中保住自由航道',
                  pushed: '被逼到绝境时会主动夺回舵轮',
                  notices: '船员微小的犹豫与货物配重偏差',
                  blind: '容易低估内陆贵族的幕后施压',
                  speaks: '简短利落，喜欢用潮位与航距打比方',
                },
                abilities: [
                  {
                    id: 'ab_star_chart',
                    name: '星象测绘',
                    gist: '无灯塔时仍可凭星位精确校准航向。',
                    text: '能在迷雾与无灯夜航中凭星位与流向绘制可靠航线。',
                    parts: [{ part: 'effect', text: '精准校对远洋航线与避开暗礁。' }],
                    from_event: null,
                    source_refs: [src],
                  },
                  {
                    id: 'ab_tide_resonance',
                    name: '潮汐共鸣',
                    gist: '感知百里海流脉动并引导船队顺潮疾行。',
                    text: '在潮汐觉醒之夜后获得的进阶能力，可借海流波动预判风暴。',
                    parts: [{ part: 'effect', text: '预判极端海况并引导编队突破封锁。' }],
                    from_event: 'ev_tide_awakening',
                    source_refs: [src],
                  },
                ],
              },
            },
            {
              id: 'shenyan',
              name: '沈砚',
              aliases: ['砚副手'],
              kind: 'person',
              static_description: '精通造船与账务的领航副手。',
              source_refs: [src],
            },
            {
              id: 'luheng',
              name: '陆衡',
              aliases: ['老舵主'],
              kind: 'person',
              static_description: '星舵商会初代会首，后退居二线。',
              source_refs: [src],
            },
            {
              id: 'qinmo',
              name: '秦墨',
              aliases: ['北岬信使'],
              kind: 'person',
              static_description: '负责北岬灯塔联络的情报员。',
              source_refs: [src],
            },
            {
              id: 'harbor',
              name: '苍潮旧港',
              aliases: ['旧港'],
              kind: 'place',
              static_description: '东海沿岸的自由商港。',
              source_refs: [src],
            },
            {
              id: 'north_fort',
              name: '北岬灯塔',
              aliases: ['北岬'],
              kind: 'place',
              static_description: '扼守北侧海峡的石砌灯塔与泊位。',
              source_refs: [src],
            },
            {
              id: 'east_quay',
              name: '东汐船坞',
              aliases: ['东坞'],
              kind: 'place',
              static_description: '可停泊远洋双桅船的深水船坞。',
              source_refs: [src],
            },
            {
              id: 'dawn_cell',
              name: '晨雾互助组',
              aliases: [],
              kind: 'organization',
              static_description: '由码头零工自发组成的初创互助小组，尚无固定据点。',
              source_refs: [src],
            },
            {
              id: 'tidal_union',
              name: '沧澜行省航运公会',
              aliases: ['沧澜公会'],
              kind: 'organization',
              static_description: '统筹行省沿海航道与税卡的区域大商会与公会联盟。',
              source_refs: [src],
            },
            {
              id: 'astral_empire',
              name: '穹海帝国跨国财团',
              aliases: ['穹海财团'],
              kind: 'organization',
              static_description: '垄断大陆南北海贸与造船金融的跨国巨型财团。',
              source_refs: [src],
            },
            {
              id: 'celestial_pact',
              name: '诸天星海联邦议会',
              aliases: ['星海联邦'],
              kind: 'organization',
              static_description: '跨越位面与星海航路的超维星际联邦最高议会。',
              source_refs: [src],
            },
            {
              id: 'star_guild',
              name: '星舵商行',
              aliases: ['星舵'],
              kind: 'organization',
              static_description: '扎根苍潮旧港的地方航运商行，正谋划向北侧海峡扩张。',
              source_refs: [src],
            },
          ],
          initial_state: {
            at: { day: 0, minute: 480 },
            facts: [
              { fact: { entity_id: 'linlan', predicate: 'status', value: '见习领航' }, source_refs: [src], note: '' },
              { fact: { entity_id: 'linlan', predicate: 'location', value: 'harbor' }, source_refs: [src], note: '' },
              { fact: { entity_id: 'linlan', predicate: 'title', value: '东港测绘员' }, source_refs: [src], note: '' },
              { fact: { entity_id: 'shenyan', predicate: 'status', value: '驻港副手' }, source_refs: [src], note: '' },
              { fact: { entity_id: 'dawn_cell', predicate: 'status', value: '筹建中' }, source_refs: [src], note: '' },
              { fact: { entity_id: 'dawn_cell', predicate: 'members', value: ['qinmo'] }, source_refs: [src], note: '' },
              { fact: { entity_id: 'star_guild', predicate: 'leader', value: 'luheng' }, source_refs: [src], note: '' },
              { fact: { entity_id: 'star_guild', predicate: 'members', value: ['luheng', 'linlan'] }, source_refs: [src], note: '' },
              { fact: { entity_id: 'star_guild', predicate: 'headquarters', value: 'harbor' }, source_refs: [src], note: '' },
              { fact: { entity_id: 'star_guild', predicate: 'status', value: '立足旧港' }, source_refs: [src], note: '' },
              { fact: { entity_id: 'tidal_union', predicate: 'leader', value: 'luheng' }, source_refs: [src], note: '' },
              { fact: { entity_id: 'tidal_union', predicate: 'members', value: ['luheng', 'shenyan'] }, source_refs: [src], note: '' },
              { fact: { entity_id: 'tidal_union', predicate: 'headquarters', value: 'east_quay' }, source_refs: [src], note: '' },
              { fact: { entity_id: 'tidal_union', predicate: 'status', value: '控扼行省航道' }, source_refs: [src], note: '' },
              { fact: { entity_id: 'astral_empire', predicate: 'leader', value: 'luheng' }, source_refs: [src], note: '' },
              { fact: { entity_id: 'astral_empire', predicate: 'members', value: ['luheng', 'shenyan', 'qinmo'] }, source_refs: [src], note: '' },
              { fact: { entity_id: 'astral_empire', predicate: 'status', value: '执掌跨洲海贸' }, source_refs: [src], note: '' },
              { fact: { entity_id: 'celestial_pact', predicate: 'leader', value: 'linlan' }, source_refs: [src], note: '' },
              { fact: { entity_id: 'celestial_pact', predicate: 'members', value: ['linlan', 'shenyan', 'qinmo'] }, source_refs: [src], note: '' },
              { fact: { entity_id: 'celestial_pact', predicate: 'status', value: '俯瞰星海航路' }, source_refs: [src], note: '' },
            ],
          },
          relations: [
            {
              people: ['linlan', 'shenyan'],
              stages: [
                {
                  from_event: null,
                  bond: '同船搭档',
                  views: [
                    { who: 'linlan', sees: '值得信赖的账务与造船搭档。' },
                    { who: 'shenyan', sees: '领航判断精准的年轻掌舵。' },
                  ],
                  together: '共同值守苍潮旧港夜班航道。',
                },
              ],
              source_refs: [src],
            },
            {
              people: ['linlan', 'luheng'],
              stages: [
                {
                  from_event: null,
                  bond: '师徒旧识',
                  views: [
                    { who: 'linlan', sees: '提携后辈的老舵主。' },
                    { who: 'luheng', sees: '可托付商行未来的接班人。' },
                  ],
                  together: '陆衡曾传授林岚旧港潮表算法。',
                },
              ],
              source_refs: [src],
            },
          ],
          combat: { none: '纯海港商贸叙事，不涉及战斗数值判定。' },
          edges: [
            {
              id: 'edge_1',
              from: 'ev_charter',
              to: 'ev_expansion',
              relation: 'enables',
              basis: 'editorial',
              source_refs: [src],
              note: '旧港签约奠定了向北岬扩张的船队基础。',
            },
            {
              id: 'edge_2',
              from: 'ev_expansion',
              to: 'ev_storm_council',
              relation: 'precedes',
              basis: 'editorial',
              source_refs: [src],
              note: '北岬开通后引出秋潮议会东汐船坞共管表决。',
            },
          ],
          events: [
            {
              id: 'ev_charter',
              title: '苍潮港签约',
              summary: '星舵商行在苍潮旧港签下首份自由航道契约。',
              classification: 'SOFT',
              required_description: null,
              when: {
                earliest: { day: 0, minute: 540 },
                latest: { day: 0, minute: 660 },
                precision: 'range',
                label: '第1日 上午',
                basis: 'documented',
                notes: '',
              },
              entity_ids: ['linlan', 'luheng', 'star_guild'],
              location_ids: ['harbor'],
              arc_id: 'arc_harbor',
              canonical_preconditions: { all: [] },
              outcomes: [],
              canonical_effects: [],
              visibility: { mode: 'public', knower_ids: [] },
              participation: { offer: 'when_relevant', hook: '' },
              source_refs: [src],
              author_note: '',
            },
            {
              id: 'ev_expansion',
              title: '北岬航道开通',
              summary: '林岚接任星舵商行首领，吸纳沈砚与秦墨并启用北岬灯塔泊位，陆衡退居二线。',
              classification: 'SOFT',
              required_description: null,
              when: {
                earliest: { day: 2, minute: 600 },
                latest: { day: 2, minute: 720 },
                precision: 'range',
                label: '第3日 上午',
                basis: 'documented',
                notes: '',
              },
              entity_ids: ['linlan', 'shenyan', 'luheng', 'qinmo', 'star_guild'],
              location_ids: ['north_fort'],
              arc_id: 'arc_harbor',
              canonical_preconditions: { all: [] },
              outcomes: [],
              canonical_effects: [
                { op: 'set', fact: { entity_id: 'star_guild', predicate: 'leader', value: 'linlan' }, until: 'lasting' },
                { op: 'add', entity_id: 'star_guild', predicate: 'members', value: ['shenyan', 'qinmo'], until: 'lasting' },
                { op: 'remove', entity_id: 'star_guild', predicate: 'members', value: ['luheng'], until: 'lasting' },
                { op: 'set', fact: { entity_id: 'star_guild', predicate: 'status', value: '联合航运扩张' }, until: 'lasting' },
                { op: 'set', fact: { entity_id: 'north_fort', predicate: 'controlled_by', value: 'star_guild' }, until: 'lasting' },
                { op: 'set', fact: { entity_id: 'linlan', predicate: 'status', value: '资深掌舵' }, until: 'lasting' },
                { op: 'set', fact: { entity_id: 'linlan', predicate: 'location', value: 'north_fort' }, until: 'lasting' },
              ],
              visibility: { mode: 'public', knower_ids: [] },
              participation: { offer: 'when_relevant', hook: '' },
              source_refs: [src],
              author_note: '',
            },
            {
              id: 'ev_storm_council',
              title: '秋潮议会表决',
              summary: '多方商会在东汐船坞召开秋潮航运表决会。',
              classification: 'SOFT',
              required_description: null,
              when: {
                earliest: { day: 5, minute: 600 },
                latest: { day: 5, minute: 720 },
                precision: 'range',
                label: '第6日 上午',
                basis: 'documented',
                notes: '',
              },
              entity_ids: ['linlan', 'shenyan', 'star_guild', 'tidal_union'],
              location_ids: ['east_quay'],
              arc_id: 'arc_harbor',
              canonical_preconditions: { all: [] },
              outcomes: [],
              canonical_effects: [
                { op: 'set', fact: { entity_id: 'east_quay', predicate: 'controlled_by', value: 'star_guild' }, until: 'lasting' },
              ],
              visibility: { mode: 'public', knower_ids: [] },
              participation: { offer: 'when_relevant', hook: '' },
              source_refs: [src],
              author_note: '',
            },
            {
              id: 'ev_tide_awakening',
              title: '潮汐觉醒之夜',
              summary: '林岚在极夜风暴中领悟潮汐共鸣，彻底重塑东海航道格局。',
              classification: 'SOFT',
              required_description: null,
              when: {
                earliest: { day: 9, minute: 1200 },
                latest: { day: 9, minute: 1320 },
                precision: 'range',
                label: '第10日 深夜',
                basis: 'documented',
                notes: '',
              },
              entity_ids: ['linlan'],
              location_ids: ['north_fort'],
              arc_id: 'arc_harbor',
              canonical_preconditions: { all: [] },
              outcomes: [],
              canonical_effects: [
                { op: 'set', fact: { entity_id: 'linlan', predicate: 'status', value: '潮汐裁决者' }, until: 'lasting' },
              ],
              visibility: { mode: 'public', knower_ids: [] },
              participation: { offer: 'when_relevant', hook: '' },
              source_refs: [src],
              author_note: '',
            },
          ],
        };
      }

      class MemoryHost {
        constructor() {
          this.chat = [
            { role: 'gm', text: '第1日上午，星舵商行在苍潮旧港签下首份自由航道契约。', mid: 'msg_0', vid: 'var_0' },
          ];
          this.campaignData = null;
          this.saves = 0;
        }
        isWriter() { return true; }
        chatId() { return 'm24-e2e-chat'; }
        isGroup() { return false; }
        integrity() { return 'm24-int'; }
        readTranscript() {
          return this.chat.map((m, index) => ({
            index,
            messageId: m.mid,
            variantId: m.vid,
            contentHash: sha256(m.role + '\\u0000' + m.text),
            role: m.role,
            name: m.role,
            text: m.text,
          }));
        }
        hashAssistant(text) { return sha256('gm\\u0000' + text); }
        getCampaign() { return this.campaignData; }
        setCampaign(d) { this.campaignData = d; }
        async save() { this.saves++; }
        async publish() {}
        async restorePrior() {}
        async removeLastReply() { return null; }
        persona() { return { name: '旅者', description: '远道而来的海图记录者' }; }
        now() { return 1_750_000_000_000; }
        log() {}
        addTurn(role, text, mid, vid) {
          this.chat.push({ role, text, mid, vid });
        }
      }

      class NullModel {
        async runTask() { return '{}'; }
        async generateDraft() { return ''; }
      }

      function makeInterp(entry, commitId, records) {
        return {
          key: entry.messageId + ':' + entry.variantId + ':' + entry.contentHash,
          messageId: entry.messageId,
          variantId: entry.variantId,
          contentHash: entry.contentHash,
          role: entry.role,
          commitId,
          createdAt: 1000,
          origin: 'engine_commit',
          records,
          intents: [],
          stateClaims: [],
          playerActions: [],
          dependsOn: [],
          sceneEnd: null,
          flashback: false,
          sceneEntities: [],
          offscreenBasis: [],
          warnings: [],
        };
      }

      window.bootM24Harness = async function bootM24Harness(opts = {}) {
        const light = Boolean(opts.light);
        const host = new MemoryHost();
        const model = new NullModel();
        const engine = new CanonEngine(host, model, () => ({ ...DEFAULT_SETTINGS }));
        const packText = JSON.stringify(makeSyntheticPack());

        await engine.bind(packText, { startTick: tickOf(0, 8), mode: 'new', originDate: { y: 2026, m: 6, d: 1 } });

        // Advance transcript through Day 0 -> Day 2 -> Day 5 (all deterministic, 0 LLM calls)
        host.addTurn('gm', '第3日清晨，北岬航道正式贯通。林岚接过星舵商行舵印，沈砚与秦墨入列，陆衡功成退席。', 'msg_1', 'var_1');
        host.addTurn('gm', '第6日上午，秋潮议会在东汐船坞召开，星舵商行获准共管东汐船坞。', 'msg_2', 'var_2');

        const transcript = host.readTranscript();
        const e0 = transcript[0];
        const e1 = transcript[1];
        const e2 = transcript[2];

        const c = engine.campaign();
        c.uiPreferences.spoilers = false;

        // Commit deterministic interpretations for floors 0, 1, 2 (each with time_advance + event_occurrence)
        const interp0 = makeInterp(e0, 'commit_m0', [
          {
            recordId: 'rec_m0_time',
            kind: 'time_advance',
            storyTime: { lo: tickOf(0, 10), hi: tickOf(0, 10), precision: 'minute' },
            sourceRefs: [{ messageId: e0.messageId, variantId: e0.variantId, contentHash: e0.contentHash, spans: [] }],
            factsSetOrUnset: [],
            eventOccurrenceIds: [],
            visibility: { mode: 'public', knower_ids: [] },
            summary: '时间推进至第1日 10:00',
            evidenceKind: 'direct',
          },
          {
            recordId: 'rec_m0_charter',
            kind: 'event_occurrence',
            storyTime: { lo: tickOf(0, 10), hi: tickOf(0, 10), precision: 'minute' },
            sourceRefs: [{ messageId: e0.messageId, variantId: e0.variantId, contentHash: e0.contentHash, spans: [] }],
            factsSetOrUnset: [],
            eventOccurrenceIds: ['occ_charter'],
            occurrences: [
              {
                occurrenceId: 'occ_charter',
                packEventId: 'ev_charter',
                title: '苍潮港签约',
                account: '星舵商行在苍潮旧港签下首份自由航道契约。',
                actors: ['linlan', 'luheng', 'star_guild'],
                affected: [],
                locations: ['harbor'],
                time: { lo: tickOf(0, 10), hi: tickOf(0, 10), precision: 'minute' },
                outcome: [],
                causes: [],
                refPhrases: [],
                visibility: { mode: 'public', knower_ids: [] },
                origin: 'gm',
              },
            ],
            visibility: { mode: 'public', knower_ids: [] },
            summary: '苍潮港签约完成',
            evidenceKind: 'direct',
            packEventId: 'ev_charter',
            disposition: 'occurred',
          },
        ]);

        const interp1 = makeInterp(e1, 'commit_m1', [
          {
            recordId: 'rec_m1_time',
            kind: 'time_advance',
            storyTime: { lo: tickOf(2, 10), hi: tickOf(2, 10), precision: 'minute' },
            sourceRefs: [{ messageId: e1.messageId, variantId: e1.variantId, contentHash: e1.contentHash, spans: [] }],
            factsSetOrUnset: [],
            eventOccurrenceIds: [],
            visibility: { mode: 'public', knower_ids: [] },
            summary: '时间推进至第3日 10:00',
            evidenceKind: 'direct',
          },
          {
            recordId: 'rec_m1_expand',
            kind: 'event_occurrence',
            storyTime: { lo: tickOf(2, 10), hi: tickOf(2, 10), precision: 'minute' },
            sourceRefs: [{ messageId: e1.messageId, variantId: e1.variantId, contentHash: e1.contentHash, spans: [] }],
            factsSetOrUnset: [
              { op: 'set', entity_id: 'star_guild', predicate: 'leader', value: 'linlan' },
              { op: 'add', entity_id: 'star_guild', predicate: 'members', value: ['shenyan', 'qinmo'] },
              { op: 'remove', entity_id: 'star_guild', predicate: 'members', value: ['luheng'] },
              { op: 'set', entity_id: 'star_guild', predicate: 'status', value: '联合航运扩张' },
              { op: 'set', entity_id: 'north_fort', predicate: 'controlled_by', value: 'star_guild' },
              { op: 'set', entity_id: 'linlan', predicate: 'status', value: '资深掌舵' },
              { op: 'set', entity_id: 'linlan', predicate: 'location', value: 'north_fort' },
              { op: 'set', entity_id: 'linlan', predicate: 'title', value: '星舵商行首领' },
            ],
            relations: [
              {
                people: ['linlan', 'shenyan'],
                bond: '生死之交',
                views: [],
                together: '共同开通北岬海峡远洋航道。',
                quote: '两人并肩守住北岬灯塔夜航。',
              },
              {
                people: ['linlan', 'qinmo'],
                bond: '北岬情报联络',
                views: [],
                together: '秦墨定期向林岚传递北岬潮汛与商船动向。',
                quote: '秦墨入列星舵商行负责北岬联络。',
              },
            ],
            eventOccurrenceIds: ['occ_expansion'],
            occurrences: [
              {
                occurrenceId: 'occ_expansion',
                packEventId: 'ev_expansion',
                title: '北岬航道开通',
                account: '林岚接任星舵商行首领，吸纳沈砚与秦墨并控制北岬灯塔。',
                actors: ['linlan', 'shenyan', 'luheng', 'qinmo', 'star_guild'],
                affected: [],
                locations: ['north_fort'],
                time: { lo: tickOf(2, 10), hi: tickOf(2, 10), precision: 'minute' },
                outcome: [],
                causes: ['occ_charter'],
                refPhrases: [],
                visibility: { mode: 'public', knower_ids: [] },
                origin: 'gm',
              },
            ],
            visibility: { mode: 'public', knower_ids: [] },
            summary: '北岬航道开通，星舵商行改组扩张',
            evidenceKind: 'direct',
            packEventId: 'ev_expansion',
            disposition: 'occurred',
          },
        ]);

        const interp2 = makeInterp(e2, 'commit_m2', [
          {
            recordId: 'rec_m2_time',
            kind: 'time_advance',
            storyTime: { lo: tickOf(5, 11), hi: tickOf(5, 11), precision: 'minute' },
            sourceRefs: [{ messageId: e2.messageId, variantId: e2.variantId, contentHash: e2.contentHash, spans: [] }],
            factsSetOrUnset: [],
            eventOccurrenceIds: [],
            visibility: { mode: 'public', knower_ids: [] },
            summary: '时间推进至第6日 11:00',
            evidenceKind: 'direct',
          },
          {
            recordId: 'rec_m2_council',
            kind: 'event_occurrence',
            storyTime: { lo: tickOf(5, 11), hi: tickOf(5, 11), precision: 'minute' },
            sourceRefs: [{ messageId: e2.messageId, variantId: e2.variantId, contentHash: e2.contentHash, spans: [] }],
            factsSetOrUnset: [
              { op: 'set', entity_id: 'east_quay', predicate: 'controlled_by', value: 'star_guild' },
              { op: 'set', entity_id: 'linlan', predicate: 'location', value: 'east_quay' },
            ],
            eventOccurrenceIds: ['occ_council'],
            occurrences: [
              {
                occurrenceId: 'occ_council',
                packEventId: 'ev_storm_council',
                title: '秋潮议会表决',
                account: '星舵商行获准共管东汐船坞并列席秋潮议会。',
                actors: ['linlan', 'shenyan', 'star_guild', 'tidal_union'],
                affected: [],
                locations: ['east_quay'],
                time: { lo: tickOf(5, 11), hi: tickOf(5, 11), precision: 'minute' },
                outcome: [],
                causes: ['occ_expansion'],
                refPhrases: [],
                visibility: { mode: 'public', knower_ids: [] },
                origin: 'gm',
              },
            ],
            visibility: { mode: 'public', knower_ids: [] },
            summary: '秋潮议会表决通过东汐船坞共管协议',
            evidenceKind: 'direct',
            packEventId: 'ev_storm_council',
            disposition: 'occurred',
          },
        ]);

        c.interpretations[interp0.key] = [interp0];
        c.interpretations[interp1.key] = [interp1];
        c.interpretations[interp2.key] = [interp2];

        await engine.reconcile('m24_e2e_boot_pre_assets', { allowModel: false });
        const actualPlayerId = engine.playerProfile()?.profile.playerId || engine.current?.index?.playerId || 'player';
        const playerKnown = [actualPlayerId];
        const m0 = { messageId: e0.messageId, variantId: e0.variantId, contentHash: e0.contentHash, role: e0.role };
        const m1 = { messageId: e1.messageId, variantId: e1.variantId, contentHash: e1.contentHash, role: e1.role };

        // Add synthetic multi-floor asset journal matching real AssetBatch schema
        c.assetJournal = [
          {
            id: 'b_m0',
            at: 1,
            anchor: m0,
            ops: [
              { op: 'open', owner: 'star_guild', name: '星舵商行公账', currency: '银币', amount: '1200.00' },
              { op: 'open', owner: 'linlan', name: '林岚私账', currency: '银币', amount: '350.00' },
              { op: 'register', owner: 'linlan', name: '黄铜六分仪', kind: 'item', count: 1, known: playerKnown },
            ],
          },
          {
            id: 'b_m1',
            at: 2,
            anchor: m1,
            ops: [
              { op: 'register', owner: 'star_guild', name: '北岬补给仓', kind: 'property', location: 'north_fort', known: playerKnown },
              { op: 'register', owner: 'linlan', name: '北岬海图手札', kind: 'item', count: 1, known: playerKnown },
            ],
          },
        ];

        await engine.reconcile('m24_e2e_boot', { allowModel: false });

        // Register real workspace nav handlers so .cg-ws-slot renders the real top quick-switcher
        window.__wsSwitches = [];
        registerWorkspaceNav({
          isEnabled: () => true,
          switchTo: (target, from) => window.__wsSwitches.push({ target, from }),
        });

        const panel = new GraphPanel(
          (sp) => {
            void sp;
            return timelineData(engine);
          },
          (v) => {
            const camp = engine.campaign();
            if (camp) camp.uiPreferences.spoilers = v;
          },
          async () => {},
          () => [],
          (sp) => {
            try { return engine.membershipView(sp); } catch { return null; }
          },
          (sp) => {
            try { return engine.natureView(sp); } catch { return null; }
          },
          (sp, scope, includeCanonBase) => engine.relationshipMap(scope, sp, includeCanonBase),
        );

        // Enable 7th tab ('pulses') so 320px 7-Tab single-row gate is genuinely exercised
        panel.livingWorld = {
          read: () => ({
            mode: 'passive',
            unread: 0,
            pulses: [],
            watches: [],
            canEvolve: false,
            disabledReason: '',
          }),
          setMode: async () => {},
          evolveNow: async () => null,
          toggleWatch: async () => {},
          markRead: async () => {},
          dismiss: async () => {},
        };

        panel.getEntityTimeline = (req) => {
          try { return engine.entityTimeline(req); } catch { return null; }
        };
        panel.onRecordOrgGrowth = async (orgId, payload) => {
          const ok = await engine.recordOrgGrowth(orgId, { ...payload, source: 'ui' });
          if (ok) panel.refresh();
        };
        panel.onRevertOrgGrowth = async (orgId, recordId) => {
          const ok = await engine.revertOrgGrowth(orgId, recordId);
          if (ok) panel.refresh();
        };
        panel.setHeaderAddon((slot) => mountWorkspaceNav(slot, 'graph'));
        panel.configureView({ light }, () => {});

        panel.toggle(true);
        window.__engine = engine;
        window.__panel = panel;
        window.__host = host;
        return {
          nowTick: engine.current?.replay.state.clock.hi ?? null,
          orgTiers: (engine.membershipView(false)?.now || []).map((o) => ({
            id: o.id,
            name: o.name,
            tier: o.scale?.tier,
            weight: o.scale?.scaleWeight,
          })),
        };
      };
    `,
    resolveDir: process.cwd(),
  },
  write: false,
  platform: 'browser',
  bundle: true,
}).outputFiles[0].text;

async function openHarnessPage(browser, { width, height, theme }) {
  const isLight = theme === 'light';
  const isMobile = width <= 768;
  const page = await browser.newPage({
    viewport: { width, height },
    colorScheme: isLight ? 'light' : 'dark',
    isMobile,
    hasTouch: isMobile,
  });
  page.setDefaultTimeout(6000);

  const pageErrors = [];
  const consoleErrors = [];
  const unexpectedUrls = [];
  const nativeDialogs = [];

  page.on('pageerror', (err) => pageErrors.push(String(err?.stack || err?.message || err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('dialog', async (dlg) => {
    nativeDialogs.push(`${dlg.type()}:${dlg.message()}`);
    await dlg.dismiss().catch(() => {});
  });

  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (!url.startsWith('http://localhost/')) {
      unexpectedUrls.push(url);
      return route.abort('blockedbyclient');
    }
    if (url === 'http://localhost/m24') {
      return route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: `<!doctype html>
<html lang="zh-CN" data-theme="${theme}" data-ce-theme="${theme}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  html, body {
    margin: 0; padding: 0; width: 100%; height: 100%;
    background: ${isLight ? '#eef1f6' : '#090f18'};
    color: ${isLight ? '#181c26' : '#eee'};
    font-family: "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
  }
</style>
</head>
<body></body>
</html>`,
      });
    }
    return route.abort('blockedbyclient');
  });

  await page.goto('http://localhost/m24', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    window.__nativeDialogCalls = [];
    window.alert = (m) => { window.__nativeDialogCalls.push('alert:' + String(m)); };
    window.confirm = (m) => { window.__nativeDialogCalls.push('confirm:' + String(m)); return false; };
    window.prompt = (m) => { window.__nativeDialogCalls.push('prompt:' + String(m)); return null; };
  });

  await page.addStyleTag({ path: resolve('style.css') });
  await page.addScriptTag({ content: HARNESS_JS });

  const bootInfo = await page.evaluate((light) => window.bootM24Harness({ light }), isLight);
  await page.waitForSelector('#canon-graph-panel');

  return {
    page,
    bootInfo,
    assertHealthy: async (ctxLabel) => {
      const dialogCalls = await page.evaluate(() => window.__nativeDialogCalls || []);
      assert.deepEqual(dialogCalls, [], `${ctxLabel}: native alert/confirm/prompt must never be called`);
      assert.deepEqual(nativeDialogs, [], `${ctxLabel}: browser dialog event must never fire`);
      assert.deepEqual(unexpectedUrls, [], `${ctxLabel}: zero external network requests allowed`);
      assert.deepEqual(pageErrors, [], `${ctxLabel}: zero pageerror allowed`);
      assert.deepEqual(consoleErrors, [], `${ctxLabel}: zero console.error allowed`);
    },
  };
}

async function assertNoHorizontalOverflow(page, label) {
  const report = await page.evaluate(() => {
    const docOverflow = document.documentElement.scrollWidth - window.innerWidth;
    const panel = document.getElementById('canon-graph-panel');
    const panelOverflow = panel ? panel.scrollWidth - panel.clientWidth : 0;
    const cards = [...document.querySelectorAll('.etc-card')].map((el) => ({
      id: el.dataset.entityId || '',
      overflow: el.scrollWidth - el.clientWidth,
    }));
    const wrap = document.querySelector('.cg-memberswrap');
    const wrapOverflow = wrap ? wrap.scrollWidth - wrap.clientWidth : 0;
    return { docOverflow, panelOverflow, wrapOverflow, cards };
  });
  assert.ok(report.docOverflow <= 1, `${label}: document horizontal overflow (${report.docOverflow}px)`);
  assert.ok(report.panelOverflow <= 1, `${label}: #canon-graph-panel horizontal overflow (${report.panelOverflow}px)`);
  assert.ok(report.wrapOverflow <= 1, `${label}: .cg-memberswrap horizontal overflow (${report.wrapOverflow}px)`);
  for (const c of report.cards) {
    assert.ok(c.overflow <= 1, `${label}: .etc-card[${c.id}] horizontal overflow (${c.overflow}px)`);
  }
}

async function assertVisibleButtonsMinSize(page, label, minPx = 20) {
  const tooSmall = await page.evaluate((min) => {
    const panel = document.getElementById('canon-graph-panel');
    if (!panel) return [{ text: 'MISSING_PANEL', w: 0, h: 0 }];
    const bad = [];
    for (const btn of panel.querySelectorAll('button')) {
      const cs = getComputedStyle(btn);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
      if (btn.closest('[hidden]')) continue;
      const r = btn.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.width < min - 0.5 || r.height < min - 0.5) {
        bad.push({
          cls: btn.className,
          act: btn.dataset.act || btn.dataset.etcAct || '',
          text: (btn.textContent || '').trim().slice(0, 24),
          w: Math.round(r.width * 10) / 10,
          h: Math.round(r.height * 10) / 10,
        });
      }
    }
    return bad;
  }, minPx);
  assert.deepEqual(tooSmall, [], `${label}: all visible buttons must be >= ${minPx}x${minPx}px`);
}

async function assertLayoutContract(page, width, label) {
  const info = await page.evaluate(() => {
    const panel = document.getElementById('canon-graph-panel');
    const popoverOpen = Boolean(panel?.matches(':popover-open'));
    const wsSlot = panel?.querySelector('.cg-ws-slot');
    const wsNav = wsSlot?.querySelector('.ce-ws-nav');
    const wsVisible = Boolean(wsSlot && !wsSlot.hidden && wsNav && wsNav.getBoundingClientRect().width > 0);
    const tabs = [...(panel?.querySelectorAll('.cg-pages > button') || [])].map((b) => {
      const r = b.getBoundingClientRect();
      return {
        act: b.dataset.act || '',
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        left: Math.round(r.left),
        right: Math.round(r.right),
        width: Math.round(r.width),
        height: Math.round(r.height),
      };
    });
    const sections = ['.cg-head', '.cg-source', '.cg-pages', '.cg-bar', '.cg-body'].map((sel) => {
      const el = panel?.querySelector(sel);
      if (!el) return { sel, present: false };
      const r = el.getBoundingClientRect();
      return {
        sel,
        present: true,
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        width: Math.round(r.width),
        height: Math.round(r.height),
      };
    });
    return { popoverOpen, wsVisible, tabs, sections, innerWidth: window.innerWidth, innerHeight: window.innerHeight };
  });

  assert.equal(info.popoverOpen, true, `${label}: #canon-graph-panel must be in Top Layer :popover-open`);
  assert.equal(info.wsVisible, true, `${label}: real .cg-ws-slot workspace switcher must be mounted & visible`);
  assert.equal(info.tabs.length, 7, `${label}: expected all 7 tabs including pulses`);

  // All 7 tabs on a single horizontal row (critical at 320px!)
  const minTop = Math.min(...info.tabs.map((x) => x.top));
  const maxTop = Math.max(...info.tabs.map((x) => x.top));
  assert.ok(maxTop - minTop <= 2, `${label}: 7 tabs must remain on a single row (top spread=${maxTop - minTop}px)`);
  for (const tb of info.tabs) {
    assert.ok(tb.left >= -1 && tb.right <= info.innerWidth + 1, `${label}: tab ${tb.act} within viewport width`);
  }

  // Desktop 5-row grid layout integrity
  if (width >= 1024) {
    for (const s of info.sections) {
      assert.equal(s.present, true, `${label}: section ${s.sel} present`);
      assert.ok(s.height > 0 && s.width > 0, `${label}: section ${s.sel} non-empty`);
    }
    const body = info.sections.find((s) => s.sel === '.cg-body');
    assert.ok(body.height >= 450, `${label}: desktop .cg-body occupies main grid area (${body.height}px)`);
  }
}

async function takeShot(page, filename) {
  if (!SHOTS_DIR) return;
  const dest = resolve(SHOTS_DIR, filename);
  await page.screenshot({ path: dest, fullPage: false });
  return dest;
}

const browser = await chromium.launch({ headless: true });
const shotFiles = [];

try {
  // =========================================================================
  // 1. 1440x900 Dark: Full M24 Workflow (Org 5-tier + Timeline + Diff + Inline Form + Override + Revert + Pack Readonly + Person Nature + Anti-Spoiler + Map Detail Drawer)
  // =========================================================================
  {
    const ctx = await openHarnessPage(browser, { width: 1440, height: 900, theme: 'dark' });
    const { page, bootInfo } = ctx;
    const label = '1440-dark';

    // Verify all 5 organization tiers exist from real deterministic evaluateOrgGrowth
    const tiers = new Set(bootInfo.orgTiers.map((o) => o.tier));
    for (const expectedTier of ['nascent', 'local', 'regional', 'continental', 'transcendent']) {
      assert.ok(tiers.has(expectedTier), `${label}: missing org scale tier "${expectedTier}" in ${JSON.stringify(bootInfo.orgTiers)}`);
    }

    await assertLayoutContract(page, 1440, `${label}/initial`);

    // --- Tab: Members (组织) ---
    await page.locator('.cg-pages button[data-act="members"]').click();
    await page.waitForSelector('.cg-members');

    // Verify 5-level scale badges + mini progress bars
    for (const tier of ['nascent', 'local', 'regional', 'continental', 'transcendent']) {
      assert.ok(
        await page.locator(`.cg-org-scale-badge[data-tier="${tier}"]`).count() >= 1,
        `${label}: visible scale badge for tier=${tier}`,
      );
      const fillWidth = await page.locator(`.cg-org-scale-fill[data-tier="${tier}"]`).first().evaluate((el) => el.style.width);
      assert.match(fillWidth, /^\d+%$/, `${label}: mini scale bar width for tier=${tier} (${fillWidth})`);
    }

    // Expand 星舵商行 timeline
    const starBtn = page.locator('[data-act="org-timeline"][data-entity-id="star_guild"]');
    await starBtn.click();
    await page.waitForSelector('.cg-org-expand-row[data-entity-id="star_guild"] .etc-card');
    assert.equal(await starBtn.getAttribute('aria-expanded'), 'true');
    await assertNoHorizontalOverflow(page, `${label}/org-expanded`);
    await assertVisibleButtonsMinSize(page, `${label}/org-expanded`);

    // Switch to Day 2 milestone (北岬航道开通) and verify add / mod / rem Delta Diff
    const pillLabels = await page.locator('.cg-org-expand-row .etc-pill').allInnerTexts();
    // P2 regression guard: no raw English predicate pills like 'leader' / 'location'
    assert.equal(
      pillLabels.some((txt) => /^(leader|location|members|status)$/i.test(txt.trim())),
      false,
      `${label}: milestone rail must not expose raw English predicate labels (${JSON.stringify(pillLabels)})`,
    );
    const expandPill = page.locator('.cg-org-expand-row .etc-pill').filter({ hasText: '北岬航道开通' }).first();
    assert.ok(
      await expandPill.count() >= 1,
      `${label}: expected milestone pill '北岬航道开通', got pills=${JSON.stringify(pillLabels)}, diag=${JSON.stringify(await page.evaluate(() => ({
        issue: window.__engine?.current?.replay?.issue || null,
        applied: window.__engine?.current?.replay?.applied?.length || 0,
        ledgerLen: window.__engine?.current?.replay?.ledger?.length || 0,
        clock: window.__engine?.current?.replay?.state?.clock || null,
        tl: window.__engine?.entityTimeline({ entityId: 'star_guild', entityKind: 'organization', mode: 'current', spoilers: false })?.milestones || [],
      })))}`,
    );
    await expandPill.click();
    await page.waitForSelector('.cg-org-expand-row .etc-delta-add');
    assert.ok(await page.locator('.cg-org-expand-row .etc-delta-add').count() >= 1, `${label}: .etc-delta-add present`);
    assert.ok(await page.locator('.cg-org-expand-row .etc-delta-mod').count() >= 1, `${label}: .etc-delta-mod present`);
    assert.ok(await page.locator('.cg-org-expand-row .etc-delta-rem').count() >= 1, `${label}: .etc-delta-rem present`);

    // Toggle "仅看本阶段变化"
    const changesBtn = page.locator('.cg-org-expand-row [data-etc-act="toggle-changes"]');
    await changesBtn.click();
    assert.equal(await changesBtn.getAttribute('aria-pressed'), 'true');
    assert.match(await changesBtn.innerText(), /查看完整档案/);
    assert.ok(await page.locator('.cg-org-expand-row .etc-delta-add').count() >= 1);
    assert.equal(await page.locator('.cg-org-expand-row .etc-section-events').count(), 0, `${label}: events hidden in changes-only`);
    await changesBtn.click();
    assert.equal(await changesBtn.getAttribute('aria-pressed'), 'false');

    // Switch to latest focused milestone (Day 5 秋潮议会表决), open inline org growth form
    const latestPill = page.locator('.cg-org-expand-row .etc-pill').last();
    await latestPill.click();
    await page.locator('.cg-org-expand-row [data-etc-act="toggle-growth-form"]').click();
    await page.waitForSelector('.cg-org-expand-row .etc-growth-form');
    const rollbackHint = await page.locator('.cg-org-expand-row .etc-rollback-hint').innerText();
    assert.match(rollbackHint, /删楼或切分支时会自动回滚/, `${label}: rollback hint text`);

    // Pre-fill inline form nicely for Shot 01 (position so org scale badges + expanded timeline + inline form & rollback hint are all visible)
    await page.locator('.cg-org-expand-row .etc-growth-tier').selectOption('continental');
    await page.locator('.cg-org-expand-row .etc-growth-note').fill('共管东汐船坞并贯通南北跨洲航运网络');
    await page.evaluate(() => {
      const wrap = document.querySelector('.cg-memberswrap');
      const form = document.querySelector('.cg-org-expand-row .etc-growth-form');
      if (wrap && form) {
        const wr = wrap.getBoundingClientRect();
        const fr = form.getBoundingClientRect();
        const needed = fr.bottom - wr.bottom + 24;
        if (needed > 0) wrap.scrollTop += needed;
      }
    });

    const s1 = await takeShot(page, '01-org-tab-1440-dark.png');
    if (s1) shotFiles.push(s1);

    // Submit manual override to continental
    await page.locator('.cg-org-expand-row [data-etc-act="submit-growth"]').click();
    await page.waitForTimeout(300);
    const afterSubmitDiag = await page.evaluate(() => ({
      orgGrowth: [...(window.__engine?.current?.replay?.state?.orgGrowth?.entries() || [])],
      manualRecords: window.__engine?.campaign()?.manualRecords || [],
      badgeTier: document.querySelector('.cg-org-expand-row .etc-scale-badge')?.getAttribute('data-tier') || null,
      pills: [...document.querySelectorAll('.cg-org-expand-row .etc-pill')].map((el) => ({
        text: el.innerText.trim(),
        active: el.classList.contains('is-active'),
        tick: el.dataset.tick,
        id: el.dataset.milestoneId,
      })),
    }));
    assert.equal(
      afterSubmitDiag.badgeTier,
      'continental',
      `${label}: expected continental badge after submit, diag=${JSON.stringify(afterSubmitDiag)}`,
    );
    assert.ok(
      await page.locator('.cg-org-expand-row .etc-pill-manual').count() >= 1,
      `${label}: manual milestone pill appears immediately after override`,
    );
    // Verify the parent org table row badge also updated to continental
    const starRowBadgeTier = await page.locator('tr', { has: page.locator('[data-entity-id="star_guild"]') })
      .first()
      .locator('.cg-org-scale-badge')
      .getAttribute('data-tier');
    assert.equal(starRowBadgeTier, 'continental', `${label}: org row scale badge updates to continental`);

    // Two-step revert manual override (zero native dialogs!)
    const revertBtn = page.locator('.cg-org-expand-row [data-etc-act="revert-growth"]');
    await revertBtn.click();
    await page.waitForSelector('.cg-org-expand-row [data-etc-act="confirm-revert-growth"]');
    await page.locator('.cg-org-expand-row [data-etc-act="confirm-revert-growth"]').click();
    await page.waitForFunction(() => {
      const b = document.querySelector('.cg-org-expand-row .etc-scale-badge');
      return Boolean(b && b.getAttribute('data-tier') !== 'continental');
    });
    const revertedSource = await page.locator('.cg-org-expand-row .etc-scale-source').getAttribute('data-source');
    assert.equal(revertedSource, 'auto', `${label}: reverted org scale returns to auto`);

    // Switch to Pack (原作) mode -> manual record & revert buttons completely hidden
    await page.locator('.cg-tabs button[data-mode="pack"]').click();
    await page.waitForSelector('[data-act="org-timeline"][data-entity-id="star_guild"]');
    await page.locator('[data-act="org-timeline"][data-entity-id="star_guild"]').click();
    await page.waitForSelector('.cg-org-expand-row .etc-card[data-mode="pack"][data-readonly="true"]');
    assert.equal(await page.locator('.cg-org-expand-row [data-etc-act="toggle-growth-form"]').count(), 0, `${label}: pack mode hides record button`);
    assert.equal(await page.locator('.cg-org-expand-row [data-etc-act="revert-growth"]').count(), 0, `${label}: pack mode hides revert button`);

    // Switch back to Current mode
    await page.locator('.cg-tabs button[data-mode="current"]').click();

    // --- Tab: Nature (人物) ---
    await page.locator('.cg-pages button[data-act="nature"]').click();
    await page.waitForSelector('.cg-naturewrap');
    const linlanCard = page.locator('.cg-nperson').filter({ hasText: '林岚' }).first();
    // Ensure details is open so existing version / mind text is visible
    const isDetailsOpen = await linlanCard.evaluate((el) => el.tagName === 'DETAILS' ? el.open : true);
    if (!isDetailsOpen) await linlanCard.locator('summary').click();

    const natureText = await linlanCard.innerText();
    assert.match(natureText, /当前生效/, `${label}: nature tab preserves 当前生效`);
    assert.match(natureText, /思考方式/, `${label}: nature tab preserves 思考方式`);

    // Click "时序档案" to lazily mount person multi-dimensional timeline
    await linlanCard.locator('[data-act="person-timeline"][data-entity-id="linlan"]').click();
    const personEtc = linlanCard.locator('.etc-card[data-entity-id="linlan"]');
    await personEtc.waitFor({ state: 'visible' });

    // Select Day 2 milestone so aliases / nature / abilities / status / relations / assets are all populated
    await personEtc.locator('.etc-pill').filter({ hasText: '北岬航道开通' }).first().click();
    assert.ok(await personEtc.locator('.etc-aliases').count() >= 1, `${label}: person aliases visible`);
    assert.ok(await personEtc.locator('.etc-section-nature').count() >= 1, `${label}: person nature visible`);
    assert.ok(await personEtc.locator('.etc-section-abilities').count() >= 1, `${label}: person abilities visible`);
    assert.ok(await personEtc.locator('.etc-section-facts').count() >= 1, `${label}: person status/facts visible`);
    assert.ok(await personEtc.locator('.etc-section-relations').count() >= 1, `${label}: person relations visible`);
    assert.ok(await personEtc.locator('.etc-section-assets').count() >= 1, `${label}: person assets slice visible`);

    // Blind-play anti-spoiler gate: NO future milestone and NO future ability leak
    assert.equal(await personEtc.locator('.etc-pill[data-phase="future"]').count(), 0, `${label}: blind play hides future milestones`);
    const blindBodyText = await personEtc.innerText();
    assert.doesNotMatch(blindBodyText, /潮汐觉醒之夜/, `${label}: blind play hides future event title`);
    assert.doesNotMatch(blindBodyText, /潮汐共鸣/, `${label}: blind play hides future ability`);
    // P2 regression guard: perceives kinds localized to Chinese (no raw 'hidden'/'whereabouts')
    assert.doesNotMatch(blindBodyText, /\b(hidden|whereabouts)\b/i, `${label}: perceives kinds must be localized`);
    assert.match(blindBodyText, /遮挡后面的东西/, `${label}: perceives kinds localized to Chinese`);

    await assertNoHorizontalOverflow(page, `${label}/person-tab`);
    await assertVisibleButtonsMinSize(page, `${label}/person-tab`);

    await page.evaluate(() => {
      const wrap = document.querySelector('.cg-naturewrap');
      if (wrap) wrap.scrollTop = 260;
    });

    const s3 = await takeShot(page, '03-person-tab-1440-dark.png');
    if (s3) shotFiles.push(s3);

    // Enable spoilers -> future milestone appears and reveals future ability
    await page.locator('.cg-spoil').check();
    // Re-expand if details collapsed on re-render
    const linlanCardSpoil = page.locator('.cg-nperson').filter({ hasText: '林岚' }).first();
    const openAfterSpoil = await linlanCardSpoil.evaluate((el) => el.tagName === 'DETAILS' ? el.open : true);
    if (!openAfterSpoil) await linlanCardSpoil.locator('summary').click();
    const personEtcSpoil = linlanCardSpoil.locator('.etc-card[data-entity-id="linlan"]');
    await personEtcSpoil.waitFor({ state: 'visible' });
    const futurePill = personEtcSpoil.locator('.etc-pill[data-phase="future"]').first();
    assert.ok(await futurePill.count() >= 1, `${label}: spoilers enabled reveals future milestone`);
    await futurePill.click();
    assert.match(await personEtcSpoil.innerText(), /潮汐共鸣/, `${label}: spoilers enabled shows future ability`);
    await page.locator('.cg-spoil').uncheck();

    // --- Tab: Map (因果图 / 关系网) .cg-detail Drawer ---
    await page.locator('.cg-pages button[data-act="map"]').click();
    await page.waitForSelector('.cn-node.cn-Person');
    await assertLayoutContract(page, 1440, `${label}/map`);

    // Click Person node (林岚) to open .cg-detail compact timeline card
    const personNode = page.locator('.cn-node.cn-Person').filter({ hasText: '林岚' }).first();
    await personNode.click();
    await page.waitForSelector('.cg-detail .cg-detail-timeline .etc-card.is-compact');
    const compactCard = page.locator('.cg-detail .cg-detail-timeline .etc-card.is-compact');
    assert.equal(await compactCard.getAttribute('data-entity-kind'), 'person');
    // Switch milestone inside compact card
    const compactPills = compactCard.locator('.etc-pill');
    if (await compactPills.count() >= 2) {
      await compactPills.first().click();
      assert.equal(await compactPills.first().getAttribute('aria-pressed'), 'true');
      await compactPills.last().click();
      assert.equal(await compactPills.last().getAttribute('aria-pressed'), 'true');
    }

    await assertNoHorizontalOverflow(page, `${label}/detail-person`);
    await assertVisibleButtonsMinSize(page, `${label}/detail-person`);

    const s4 = await takeShot(page, '04-detail-drawer-1440-dark.png');
    if (s4) shotFiles.push(s4);

    // Close detail, then click Organization node (星舵商行) and verify compact org timeline mounts & switches
    await page.locator('.cg-detail [data-act="back"]').click();
    await page.waitForSelector('.cn-node.cn-Organization');
    const orgNode = page.locator('.cn-node.cn-Organization').filter({ hasText: '星舵商行' }).first();
    await orgNode.click();
    await page.waitForSelector('.cg-detail .cg-detail-timeline .etc-card.is-compact[data-entity-kind="organization"]');
    const compactOrgPills = page.locator('.cg-detail .etc-card.is-compact .etc-pill');
    if (await compactOrgPills.count() >= 2) {
      await compactOrgPills.first().click();
      assert.equal(await compactOrgPills.first().getAttribute('aria-pressed'), 'true');
    }
    await assertNoHorizontalOverflow(page, `${label}/detail-org`);
    await assertVisibleButtonsMinSize(page, `${label}/detail-org`);

    await ctx.assertHealthy(label);
    await page.close();
  }

  // =========================================================================
  // 2. 1440x900 Light: Org Tab + Expanded Timeline + Delta Diff Highlights
  // =========================================================================
  {
    const ctx = await openHarnessPage(browser, { width: 1440, height: 900, theme: 'light' });
    const { page } = ctx;
    const label = '1440-light';

    await assertLayoutContract(page, 1440, `${label}/initial`);
    await page.locator('.cg-pages button[data-act="members"]').click();
    await page.waitForSelector('.cg-members');

    await page.locator('[data-act="org-timeline"][data-entity-id="star_guild"]').click();
    await page.waitForSelector('.cg-org-expand-row .etc-card');
    await page.locator('.cg-org-expand-row .etc-pill').filter({ hasText: '北岬航道开通' }).first().click();
    await page.waitForSelector('.cg-org-expand-row .etc-delta-add');

    assert.ok(await page.locator('.cg-org-expand-row .etc-delta-add').count() >= 1);
    assert.ok(await page.locator('.cg-org-expand-row .etc-delta-mod').count() >= 1);
    assert.ok(await page.locator('.cg-org-expand-row .etc-delta-rem').count() >= 1);

    // Verify light theme background actually resolved to light palette
    const panelBg = await page.locator('#canon-graph-panel').evaluate((el) => getComputedStyle(el).backgroundColor);
    assert.notEqual(panelBg, 'rgb(9, 15, 24)', `${label}: light theme palette applied (${panelBg})`);

    await assertNoHorizontalOverflow(page, `${label}/org-diff`);
    await assertVisibleButtonsMinSize(page, `${label}/org-diff`);

    await page.locator('.cg-org-expand-row .etc-card').evaluate((el) => {
      el.scrollIntoView({ block: 'start', behavior: 'instant' });
    });

    const s2 = await takeShot(page, '02-org-tab-1440-light.png');
    if (s2) shotFiles.push(s2);

    await ctx.assertHealthy(label);
    await page.close();
  }

  // =========================================================================
  // 3. 768x1024 Dark: Tablet Viewport Layout, Org + Person + Map Detail Checks
  // =========================================================================
  {
    const ctx = await openHarnessPage(browser, { width: 768, height: 1024, theme: 'dark' });
    const { page } = ctx;
    const label = '768-dark';

    await assertLayoutContract(page, 768, `${label}/initial`);
    await page.locator('.cg-pages button[data-act="members"]').click();
    await page.waitForSelector('.cg-members');
    await page.locator('[data-act="org-timeline"][data-entity-id="star_guild"]').click();
    await page.waitForSelector('.cg-org-expand-row .etc-card');
    await assertNoHorizontalOverflow(page, `${label}/org`);
    await assertVisibleButtonsMinSize(page, `${label}/org`);

    await page.locator('.cg-pages button[data-act="nature"]').click();
    const linlan = page.locator('.cg-nperson').filter({ hasText: '林岚' }).first();
    if (await linlan.evaluate((el) => el.tagName === 'DETAILS' && !el.open)) await linlan.locator('summary').click();
    await linlan.locator('[data-act="person-timeline"][data-entity-id="linlan"]').click();
    await linlan.locator('.etc-card').waitFor({ state: 'visible' });
    await assertNoHorizontalOverflow(page, `${label}/person`);
    await assertVisibleButtonsMinSize(page, `${label}/person`);

    await ctx.assertHealthy(label);
    await page.close();
  }

  // =========================================================================
  // 4. 390x844 Dark: Narrow Mobile Org Card + Expanded Timeline Zero Fake Labels & Zero Overflow
  // =========================================================================
  {
    const ctx = await openHarnessPage(browser, { width: 390, height: 844, theme: 'dark' });
    const { page } = ctx;
    const label = '390-dark';

    await assertLayoutContract(page, 390, `${label}/initial`);
    await page.locator('.cg-pages button[data-act="members"]').click();
    await page.waitForSelector('.cg-members');
    await page.locator('[data-act="org-timeline"][data-entity-id="star_guild"]').click();
    await page.waitForSelector('.cg-org-expand-row .etc-card');
    await page.locator('.cg-org-expand-row .etc-pill').filter({ hasText: '北岬航道开通' }).first().click();

    // Verify @container narrow table card: expand row has ZERO fake td::before label
    const fakeLabelCheck = await page.evaluate(() => {
      const td = document.querySelector('.cg-org-expand-row td');
      if (!td) return { exists: false };
      const beforeContent = getComputedStyle(td, '::before').content;
      return {
        exists: true,
        hasDataLabel: td.hasAttribute('data-label'),
        dataLabel: td.dataset.label || '',
        beforeContent,
      };
    });
    assert.equal(fakeLabelCheck.exists, true, `${label}: expand row td exists`);
    assert.equal(fakeLabelCheck.hasDataLabel, false, `${label}: expand row td must not have data-label`);
    assert.ok(
      fakeLabelCheck.beforeContent === 'none' || fakeLabelCheck.beforeContent === '""' || fakeLabelCheck.beforeContent === '',
      `${label}: expand row td::before must be empty/none (got ${fakeLabelCheck.beforeContent})`,
    );

    await page.locator('.cg-org-expand-row').scrollIntoViewIfNeeded();
    await assertNoHorizontalOverflow(page, `${label}/org-expanded`);
    await assertVisibleButtonsMinSize(page, `${label}/org-expanded`);

    const s5 = await takeShot(page, '05-mobile-390-dark.png');
    if (s5) shotFiles.push(s5);

    await ctx.assertHealthy(label);
    await page.close();
  }

  // =========================================================================
  // 5. 320x568 Light: Extreme Narrow 7-Tab Single Row + .etc-card + Horizontal Pill Rail Zero Overflow
  // =========================================================================
  {
    const ctx = await openHarnessPage(browser, { width: 320, height: 568, theme: 'light' });
    const { page } = ctx;
    const label = '320-light';

    await assertLayoutContract(page, 320, `${label}/initial`);
    await page.locator('.cg-pages button[data-act="members"]').click();
    await page.waitForSelector('.cg-members');
    await page.locator('[data-act="org-timeline"][data-entity-id="star_guild"]').click();
    await page.waitForSelector('.cg-org-expand-row .etc-card');
    await page.locator('.cg-org-expand-row .etc-pill').filter({ hasText: '北岬航道开通' }).first().click();

    // Verify horizontal pill rail stays contained inside .etc-stepper with zero card overflow
    const railMetrics = await page.evaluate(() => {
      const card = document.querySelector('.cg-org-expand-row .etc-card');
      const stepper = card?.querySelector('.etc-stepper');
      const rail = card?.querySelector('.etc-rail');
      const cr = card?.getBoundingClientRect();
      const sr = stepper?.getBoundingClientRect();
      const rr = rail?.getBoundingClientRect();
      return {
        cardOverflow: card ? card.scrollWidth - card.clientWidth : 999,
        stepperRightDelta: cr && sr ? sr.right - cr.right : 999,
        railRightDelta: cr && rr ? rr.right - cr.right : 999,
        railOverflowX: rail ? getComputedStyle(rail).overflowX : '',
      };
    });
    assert.ok(railMetrics.cardOverflow <= 1, `${label}: .etc-card zero overflow (${railMetrics.cardOverflow})`);
    assert.ok(railMetrics.stepperRightDelta <= 2, `${label}: .etc-stepper contained in card`);
    assert.ok(railMetrics.railRightDelta <= 2, `${label}: .etc-rail contained in card`);

    await page.locator('.cg-org-expand-row').scrollIntoViewIfNeeded();
    await assertNoHorizontalOverflow(page, `${label}/org-expanded`);
    await assertVisibleButtonsMinSize(page, `${label}/org-expanded`);

    const s6 = await takeShot(page, '06-mobile-320-light.png');
    if (s6) shotFiles.push(s6);

    await ctx.assertHealthy(label);
    await page.close();
  }

  console.log(
    `m24-entity-timeline E2E PASS: 5 viewports/themes (1440-dark, 1440-light, 768-dark, 390-dark, 320-light), 0 errors, ${shotFiles.length} shots`,
  );
} finally {
  await browser.close();
}
