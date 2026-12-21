// Offline Playwright multi-viewport, dark/light, SwiftShader WebGL E2E + visual verification
// for WorldLoom M28 Temporal Navigation & Time-Travel Paradox Mechanics:
//   Scenario A: 3-Person Team Fork & Ghost Rewind (D38 -> D14) + 3-Person Parallel Transit Corridor
//               + 3-Tab Upgraded Spacetime Dialog + Native vs Traveler Entity Slice Isolation
//               + planMinds 0-Leak Firewall + Ghost Conduit α Focus & 2D Disc Isolation
//               + Delete-Floor 100% Atomic Rollback to D38.
//   Scenario B: Past Excursion Dual-Bounded Branch (D30 -> D10 -> D30), 0-Mutation on state.sceneFrame,
//               inOtherFrame() Suspension of Living World Auto-Tick & Horae Clock, and Auto-Fallback to Main Trunk.
//   Scenario C: Death Loop Safe Save Anchor (D20) + 5 Progressive Trial Stubs (D22->D24->D25->D26->D27 x -> D20)
//               + Native 0-Knowledge + 5 Private Intel Entries + gate.ts Prior-Loop Exemption vs Redline loop_leak Block
//               + Auto-Collapse (<=3 / >=4) Save-Anchor Badge <-> Expand 5 Stubs + #2 Drawer Detail + 0 HUD Overlap.
//   Scenario D: Future Absence Jump (D10 -> D50) + 8+ Fog-Veiled Pulses Exempt from PULSE_ACTIVE_MAX=5
//               + Blind Fog 3D Segment & Reassuring Card + 0 GM/Recall Leak + Single-Entry Manual Reveal
//               + Delete-Floor Re-Veil + Instant God-View Switch (0-Rebuild, +0 Draw Calls).
//   Scenario E: 0-Noise Beginner Single-World Baseline (<=15 DC, 0 new Hub buttons, 0 status pills, 0 temporal bar)
//               + 8-World + Ripples + Ghost + Trial Stubs + Fog Full Compatibility (<=28 DC / Axial <=18 DC)
//               + Dark 1440 / Daylight 1440 / Mobile 390x844 (0 horizontal overflow).
//
// 100% offline: ephemeral 127.0.0.1 loopback server using built dist/canon-core.mjs, dist/spacetime-3d.mjs,
// style.css, and in-memory esbuild bundle of real host UI & recall modules.
// Zero internet requests, zero ST server, zero paid calls, zero copyrighted/personal data.
// Writes ZERO files unless M28_SHOT_DIR is set in the environment.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = resolve(SCRIPT_DIR, '../..');

const { chromium } = createRequire(process.env.PLAYWRIGHT_PATH || import.meta.url)('playwright');
const SHOTS_DIR = process.env.M28_SHOT_DIR ? resolve(process.env.M28_SHOT_DIR) : '';
if (SHOTS_DIR) mkdirSync(SHOTS_DIR, { recursive: true });

const STYLE_CSS = readFileSync(resolve(PLUGIN_ROOT, 'style.css'), 'utf8');
const CANON_CORE_JS = readFileSync(resolve(PLUGIN_ROOT, 'dist/canon-core.mjs'), 'utf8');
const SPACETIME_3D_JS = readFileSync(resolve(PLUGIN_ROOT, 'dist/spacetime-3d.mjs'), 'utf8');

const harnessBuild = await build({
  stdin: {
    contents: String.raw`
      import {
        CanonEngine,
        DEFAULT_WORLD_COLORS,
        GraphPanel,
        PULSE_ACTIVE_MAX,
        activeConduitAtU,
        buildBootstrap,
        buildSpacetimeSceneModel,
        computeDiscProjection,
        entitySnapshotAt,
        formatLeapTag,
        newId,
        packGraph,
        parseOriginLabel,
        propagateCrossWorldRipples,
        reduce,
        reduceLivingWorld,
        setLang,
        sha256,
        temporalStateSignature,
        timelineData,
        weaveWorldPacks,
      } from './src/core';
      import {
        mountUi,
        openLeapDialog,
        refreshUi,
      } from './src/hosts/sillytavern/ui';
      import { planLanes } from './src/hosts/sillytavern/live-recall';
      import {
        registerWorkspaceNav,
        mountWorkspaceNav,
      } from './src/hosts/sillytavern/workspace-nav';

      setLang('zh');

      const DAY = 1440;
      const tickOf = (day, hour = 9, minute = 0) => day * DAY + hour * 60 + minute;
      function readFactValue(st, entityId, pred) {
        const hist = st?.facts?.get(entityId + '|' + pred);
        if (!hist || !hist.length) return null;
        const last = hist[hist.length - 1];
        return last.op === 'set' ? last.value : null;
      }

      // -----------------------------------------------------------------------------------------
      // 100% Original Fictional World Pack Builders (Schema 2.0.0, zero 3rd-party IP)

      function makeEvent({
        id,
        title,
        day,
        hour,
        minute = 0,
        classification = 'SOFT',
        summary,
        required = null,
        entityIds = [],
        locationIds = [],
        arcId,
        sourceId,
        worldEntityId,
        outcomePred,
        outcomeEntityId,
      }) {
        const min = hour * 60 + minute;
        const hh = String(hour).padStart(2, '0');
        const mm = String(minute).padStart(2, '0');
        const outEnt = outcomeEntityId || worldEntityId;
        const outcomes = outcomePred
          ? [{ entity_id: outEnt, predicate: outcomePred, value: true }]
          : [];
        const effects = outcomePred
          ? [{ op: 'set', fact: { entity_id: outEnt, predicate: outcomePred, value: true }, until: 'lasting' }]
          : [];
        return {
          id,
          title,
          summary: {
            trigger: summary,
            course: summary,
            result: title + '已入星港史录。',
          },
          classification,
          required_description: classification === 'HARD' ? (required || title + '按时发生。') : null,
          when: {
            earliest: { day, minute: min },
            latest: { day, minute: min },
            precision: 'minute',
            label: '第 ' + day + ' 天 ' + hh + ':' + mm,
            basis: 'editorial',
            notes: '虚构编年测试节点。',
          },
          entity_ids: entityIds,
          location_ids: locationIds,
          arc_id: arcId,
          canonical_preconditions: {
            all: [{ fact: { entity_id: worldEntityId, predicate: 'exists', value: true } }],
          },
          outcomes,
          canonical_effects: effects,
          visibility: { mode: 'public', knower_ids: [] },
          participation: {
            offer: 'when_relevant',
            hook: '主角可按剧情自然目击或参与此节点。',
          },
          source_refs: [sourceId],
          author_note: 'M28 E2E 原创虚构节点。',
        };
      }

      function buildStarportPack() {
        const sourceId = 'src_starport';
        const worldEntityId = 'world_starport';
        const arcId = 'arc_starport';
        const predicates = [
          { id: 'exists', description: '主体或地点是否存在。', value_type: 'boolean' },
          { id: 'alive', description: '人物是否存活。', value_type: 'boolean' },
          { id: 'sealed', description: '港务区是否处于封港戒严状态。', value_type: 'boolean' },
          { id: 'holder', description: '信物或道具当前持有者。', value_type: 'entity_ref' },
          { id: 'milestone_done', description: '阶段节点是否达成。', value_type: 'boolean' },
          { id: 'members', description: '组织在册成员集合。', value_type: 'entity_set' },
          { id: 'leader', description: '组织现任负责人。', value_type: 'entity_ref' },
        ];
        const entities = [
          { id: worldEntityId, name: '星汐海境', aliases: [], kind: 'world', static_description: '潮汐航道与远洋星港构成的海境群岛世界。', source_refs: [sourceId] },
          { id: 'loc_starport', name: '星汐东港', aliases: ['东港'], kind: 'place', static_description: '星汐海境的核心远洋枢纽港。', source_refs: [sourceId] },
          { id: 'loc_clocktower', name: '汐鸣钟塔', aliases: ['钟塔'], kind: 'place', static_description: '俯瞰东港航道与潮汐标尺的高塔。', source_refs: [sourceId] },
          { id: 'loc_vault', name: '港务密库', aliases: ['密库'], kind: 'place', static_description: '存放旧海图与潮汐仪器的地下石库。', source_refs: [sourceId] },
          { id: 'p_linlan', name: '林岚', aliases: [], kind: 'person', static_description: '星汐航联首席领航长，擅长星轨导航。', source_refs: [sourceId] },
          { id: 'p_shenhe', name: '沈禾', aliases: [], kind: 'person', static_description: '汐鸣钟塔星图测绘官，掌管灯塔气压校表。', source_refs: [sourceId] },
          {
            id: 'p_qiaomu',
            name: '乔木',
            aliases: [],
            kind: 'person',
            static_description: '星汐东港灯塔总管，守望外海航标二十载。',
            aspects: {
              mind: {
                deliberation: 'habitual',
                sharpness: 'sharp',
                approach: '冷静核对灯塔值班薄与眼见实证，绝不轻信空穴来风。',
              },
            },
            source_refs: [sourceId],
          },
          { id: 'org_harbor', name: '星汐航联', aliases: [], kind: 'organization', static_description: '统辖东港远洋船队与航道灯塔的港务联盟。', source_refs: [sourceId] },
          { id: 'item_chronocompass', name: '星晷怀表', aliases: [], kind: 'object', static_description: '刻有双环潮汐刻度的精密星晷怀表。', source_refs: [sourceId] },
          { id: 'item_tide_key', name: '潮汐密匙', aliases: [], kind: 'object', static_description: '可开启外海灯塔密室的青铜潮汐密匙。', source_refs: [sourceId] },
          { id: 'item_star_lens', name: '星图棱镜', aliases: [], kind: 'object', static_description: '折射星港航标暗纹的水晶棱镜。', source_refs: [sourceId] },
        ];
        const eventsSpec = [
          { id: 'ev_d02_open', title: '星汐航季启幕', day: 2, hour: 9, classification: 'SOFT', summary: '星汐东港举行年度开航礼，林岚主持航标校验。', entityIds: ['p_linlan', 'p_shenhe', 'org_harbor'], locationIds: ['loc_starport'] },
          { id: 'ev_d08_tide', title: '外海初潮测录', day: 8, hour: 10, classification: 'SOFT', summary: '沈禾在汐鸣钟塔完成外海初潮测录。', entityIds: ['p_shenhe', 'p_qiaomu'], locationIds: ['loc_clocktower'] },
          { id: 'ev_d13_fog1', title: '北礁雾标失灵', day: 13, hour: 11, classification: 'SOFT', summary: '北礁外海三座雾标突发故障，巡航船队临时改道。', entityIds: ['p_qiaomu', 'org_harbor'], locationIds: ['loc_starport'] },
          { id: 'ev_d16_fog2', title: '潮汐议会紧急听证', day: 16, hour: 14, classification: 'SOFT', summary: '星汐航联就外海异常气压召开闭门听证会。', entityIds: ['p_linlan', 'org_harbor'], locationIds: ['loc_clocktower'] },
          { id: 'ev_d20_fog3', title: '东港商船夜航停泊令', day: 20, hour: 10, classification: 'SOFT', summary: '东港港务署颁布夜航停泊令以防暗流事故。', entityIds: ['p_qiaomu', 'p_linlan'], locationIds: ['loc_starport'] },
          { id: 'ev_d24_fog4', title: '密库旧星图清点', day: 24, hour: 15, classification: 'SOFT', summary: '沈禾在港务密库清点上世纪海难旧星图。', entityIds: ['p_shenhe'], locationIds: ['loc_vault'] },
          { id: 'ev_d26_storm', title: '东港封港潮灾', day: 26, hour: 14, classification: 'SOFT', summary: '剧烈潮涌袭击星汐东港，航联被迫宣布封港戒严。', entityIds: ['p_linlan', 'p_qiaomu', 'org_harbor'], locationIds: ['loc_starport'], outcomePred: 'sealed', outcomeEntityId: 'loc_starport' },
          { id: 'ev_d28_fog5', title: '外海灯塔补给断航', day: 28, hour: 12, classification: 'SOFT', summary: '风浪持续导致外海灯塔补给船延误两日。', entityIds: ['p_qiaomu'], locationIds: ['loc_starport'] },
          { id: 'ev_d32_fog6', title: '钟塔星盘齿轮重铸', day: 32, hour: 11, classification: 'SOFT', summary: '工匠团在汐鸣钟塔完成主星盘青铜齿轮重铸。', entityIds: ['p_shenhe', 'org_harbor'], locationIds: ['loc_clocktower'] },
          { id: 'ev_d37_fog7', title: '南湾商盟援助舰队抵港', day: 37, hour: 16, classification: 'SOFT', summary: '南湾商盟派遣三艘补给船协助东港疏浚航道。', entityIds: ['p_linlan', 'org_harbor'], locationIds: ['loc_starport'] },
          { id: 'ev_d38_ceremony', title: '星汐信物封存仪式', day: 38, hour: 16, classification: 'SOFT', summary: '航联在港务密库清点三枚航道信物。', entityIds: ['p_linlan', 'p_shenhe'], locationIds: ['loc_vault'] },
          { id: 'ev_d42_fog8', title: '东港新堤防合龙', day: 42, hour: 10, classification: 'SOFT', summary: '东港外海防波新堤顺利合龙通航。', entityIds: ['p_linlan', 'p_qiaomu', 'org_harbor'], locationIds: ['loc_starport'] },
          { id: 'ev_d46_fog9', title: '汐鸣钟塔重鸣复航礼', day: 46, hour: 15, classification: 'SOFT', summary: '汐鸣钟塔鸣响七声，宣告东港全面复航。', entityIds: ['p_linlan', 'p_shenhe', 'p_qiaomu'], locationIds: ['loc_clocktower'] },
          { id: 'ev_d52_post', title: '深秋远洋星图大校', day: 52, hour: 10, classification: 'FREE', summary: '星汐航联开启年度远洋星图联合校准。', entityIds: ['p_linlan', 'p_shenhe'], locationIds: ['loc_starport'] },
          { id: 'ev_d58_end', title: '冬潮封航前夜祭', day: 58, hour: 18, classification: 'FREE', summary: '港务各方于钟塔广场举杯告别秋航季。', entityIds: ['p_linlan', 'p_qiaomu'], locationIds: ['loc_clocktower'] },
        ];
        const events = eventsSpec.map((e) => makeEvent({ ...e, arcId, sourceId, worldEntityId }));
        const edges = [];
        for (let i = 1; i < events.length; i++) {
          edges.push({
            id: 'sp_edge_' + i,
            from: events[i - 1].id,
            to: events[i].id,
            relation: i % 2 === 1 ? 'enables' : 'precedes',
            basis: 'editorial',
            source_refs: [sourceId],
            note: '星汐东港编年推进。',
          });
        }
        return {
          schema_version: '2.0.0',
          pack_id: 'starport-chronicle-m28',
          pack_version: '1.0.0',
          title: '星汐港历',
          language: 'zh-CN',
          description: '潮汐航道、汐鸣钟塔与远洋星港构成的原创群岛世界。',
          calendar: {
            system: 'relative_day',
            origin_label: '2026-06-01',
            day_length_minutes: 1440,
            time_zone_label: '星汐港本地星时',
            notes: 'M28 离线 E2E 纯虚构相对日历。',
          },
          coverage: {
            start: { day: 0, minute: 480 },
            end: { day: 60, minute: 1380 },
            notes: '覆盖完整 60 天测试周期。',
          },
          sources: [{ id: sourceId, title: '星汐港历虚构编年注记', locator: 'synthetic://starport-m28', kind: 'example', notes: '100% 原创虚构样例。' }],
          predicates,
          entities,
          initial_state: {
            at: { day: 0, minute: 480 },
            facts: [
              { fact: { entity_id: worldEntityId, predicate: 'exists', value: true }, source_refs: [sourceId], note: '世界存在。' },
              { fact: { entity_id: 'loc_starport', predicate: 'sealed', value: false }, source_refs: [sourceId], note: '初始港务通畅。' },
              { fact: { entity_id: 'org_harbor', predicate: 'leader', value: 'p_linlan' }, source_refs: [sourceId], note: '领航长。' },
              { fact: { entity_id: 'org_harbor', predicate: 'members', value: ['p_linlan', 'p_shenhe', 'p_qiaomu'] }, source_refs: [sourceId], note: '航联成员。' },
              { fact: { entity_id: 'p_linlan', predicate: 'alive', value: true }, source_refs: [sourceId], note: '' },
              { fact: { entity_id: 'p_shenhe', predicate: 'alive', value: true }, source_refs: [sourceId], note: '' },
              { fact: { entity_id: 'p_qiaomu', predicate: 'alive', value: true }, source_refs: [sourceId], note: '' },
            ],
          },
          arcs: [{ id: arcId, title: '星汐东港航纪', summary: '星汐东港六十日编年主线。', event_ids: events.map((e) => e.id) }],
          events,
          edges,
          combat: { none: '侧重编年时空演进，无额外战斗裁决规则。' },
        };
      }

      function makeSimpleWorldPack({ packId, title, desc, sourceId, worldEntityId, worldName, placeId, placeName, personId, personName, orgId, orgName, eventsSpec }) {
        const arcId = 'arc_' + packId;
        const events = eventsSpec.map((e) =>
          makeEvent({ ...e, arcId, sourceId, worldEntityId, locationIds: [placeId] }),
        );
        const edges = [];
        for (let i = 1; i < events.length; i++) {
          edges.push({ id: packId + '_e_' + i, from: events[i - 1].id, to: events[i].id, relation: 'precedes', basis: 'editorial', source_refs: [sourceId], note: title + '编年衔接。' });
        }
        return {
          schema_version: '2.0.0',
          pack_id: packId,
          pack_version: '1.0.0',
          title,
          language: 'zh-CN',
          description: desc,
          calendar: { system: 'relative_day', origin_label: '2026-06-01', day_length_minutes: 1440, time_zone_label: title + '星时', notes: '' },
          coverage: { start: { day: 0, minute: 480 }, end: { day: 55, minute: 1380 }, notes: '' },
          sources: [{ id: sourceId, title: title + '注记', locator: 'synthetic://' + packId, kind: 'example', notes: '' }],
          predicates: [
            { id: 'exists', description: '存在', value_type: 'boolean' },
            { id: 'milestone_done', description: '达成', value_type: 'boolean' },
            { id: 'members', description: '成员', value_type: 'entity_set' },
            { id: 'leader', description: '领袖', value_type: 'entity_ref' },
          ],
          entities: [
            { id: worldEntityId, name: worldName, aliases: [], kind: 'world', static_description: desc, source_refs: [sourceId] },
            { id: placeId, name: placeName, aliases: [], kind: 'place', static_description: worldName + '枢纽。', source_refs: [sourceId] },
            { id: personId, name: personName, aliases: [], kind: 'person', static_description: title + '代表人物。', source_refs: [sourceId] },
            { id: orgId, name: orgName, aliases: [], kind: 'organization', static_description: title + '中枢组织。', source_refs: [sourceId] },
          ],
          initial_state: {
            at: { day: 0, minute: 480 },
            facts: [
              { fact: { entity_id: worldEntityId, predicate: 'exists', value: true }, source_refs: [sourceId], note: '' },
              { fact: { entity_id: orgId, predicate: 'leader', value: personId }, source_refs: [sourceId], note: '' },
              { fact: { entity_id: orgId, predicate: 'members', value: [personId] }, source_refs: [sourceId], note: '' },
            ],
          },
          arcs: [{ id: arcId, title: title + '纪事', summary: title + '主线。', event_ids: events.map((e) => e.id) }],
          events,
          edges,
          combat: { none: '纯编年世界。' },
        };
      }

      function buildEightWorldsForM28() {
        const p1 = buildStarportPack();
        p1.events.push({
          ...makeEvent({
            id: 'a_ev_cataclysm',
            title: '星汐东港灭世潮裂',
            day: 12,
            hour: 10,
            classification: 'HARD',
            summary: '星汐东港外海骤发灭世天灾与时空裂隙，界域震荡瞬间传遍八界枢纽。',
            required: '星汐东港爆发全境级时空潮裂。',
            entityIds: ['p_linlan', 'p_shenhe', 'org_harbor', 'world_starport'],
            locationIds: ['loc_starport'],
            arcId: 'arc_starport',
            sourceId: 'src_starport',
            worldEntityId: 'world_starport',
            outcomePred: 'milestone_done',
          }),
        });
        p1.arcs[0].event_ids.push('a_ev_cataclysm');

        const others = [
          ['chisha-m28', '赤砂商盟', '赤砂瀚海商道世界。', 'src_w2', 'world_w2', '赤砂瀚海', 'loc_w2', '赤砂绿洲站', 'p_w2', '沙彦', 'org_w2', '赤砂驼商盟'],
          ['xingwu-m28', '星雾尖塔', '高空星云观测塔群。', 'src_w3', 'world_w3', '星雾云层', 'loc_w3', '星雾尖塔', 'p_w3', '雾歌', 'org_w3', '星雾观测团'],
          ['chaoxi-m28', '潮汐裂谷', '深潮回声渊隐秘域。', 'src_w4', 'world_w4', '潮汐裂谷域', 'loc_w4', '深潮回声渊', 'p_w4', '澜汐', 'org_w4', '潮汐观测守望院'],
          ['shuangyuan-m28', '霜原议会', '极北冰川寒晶联邦。', 'src_w5', 'world_w5', '霜原极北域', 'loc_w5', '霜原圣坛', 'p_w5', '霜衡', 'org_w5', '霜原寒晶议会'],
          ['yunjing-m28', '云境钟城', '云海齿轮星历城邦。', 'src_w6', 'world_w6', '云境浮城域', 'loc_w6', '大钟摆广场', 'p_w6', '钟鸣', 'org_w6', '云境司时院'],
          ['jinhuo-m28', '烬火铸域', '熔岩长廊工匠联盟。', 'src_w7', 'world_w7', '烬火锻炉境', 'loc_w7', '赤熔星砧城', 'p_w7', '炎炉', 'org_w7', '烬火观测院'],
          ['muyu-m28', '暮羽星庭', '风帆信使云林庭院。', 'src_w8', 'world_w8', '暮羽风林域', 'loc_w8', '暮羽风信庭', 'p_w8', '翎羽', 'org_w8', '暮羽风信联盟'],
        ].map(([packId, title, desc, sourceId, worldEntityId, worldName, placeId, placeName, personId, personName, orgId, orgName], idx) =>
          makeSimpleWorldPack({
            packId, title, desc, sourceId, worldEntityId, worldName, placeId, placeName, personId, personName, orgId, orgName,
            eventsSpec: [
              { id: 'ev_' + idx + '_1', title: title + '开历典礼', day: 4 + idx, hour: 10, classification: 'SOFT', summary: personName + '主持' + title + '星历校对。', entityIds: [personId, orgId] },
              { id: 'ev_' + idx + '_2', title: title + '跨界谐振测录', day: 18 + idx, hour: 13, classification: 'SOFT', summary: orgName + '记录异界潮裂脉冲。', entityIds: [personId, orgId] },
              { id: 'ev_' + idx + '_3', title: title + '岁末星门合议', day: 42 + idx, hour: 15, classification: 'FREE', summary: personName + '召开多界航道合议。', entityIds: [personId, orgId] },
            ],
          }),
        );
        return [p1, ...others];
      }

      // -----------------------------------------------------------------------------------------
      // Deterministic Offline Mock Model & MemoryHost (0 network, 0 paid calls)

      class DeterministicM28Model {
        constructor() {
          this.calls = [];
          this.drafts = [];
          this.draftContexts = [];
          this.mindInputs = [];
          this.livingWorldInputs = [];
          this.nextDiscover = null;
          this.nextEvaluate = null;
          this.nextLivingWorld = null;
          this.evaluateQueue = [];
        }
        draft(text) {
          this.drafts.push(text);
          return this;
        }
        async runTask(task, messages) {
          const last = messages[messages.length - 1]?.content || '';
          let input = {};
          if (task === 'ends') {
            input = { question: last, items: [...last.matchAll(/^(\d+)\. (.*)$/gm)].map((m) => ({ n: Number(m[1]), text: m[2] })) };
          } else {
            try {
              input = JSON.parse((messages[1]?.content || '{}').replace(/^INPUT[^\n]*\n/, ''));
            } catch {
              input = { raw: messages[1]?.content || '' };
            }
          }
          this.calls.push({ task, input });
          switch (task) {
            case 'extract_user':
              return JSON.stringify({ statements: [], references: [], scene_entities: [] });
            case 'discover': {
              if (this.nextDiscover) return JSON.stringify(this.nextDiscover(input));
              return JSON.stringify({ references: [], claims: [] });
            }
            case 'mind': {
              this.mindInputs.push(input);
              const plans = (input.people || []).map((p) => ({
                entity_id: p.id,
                stance: '按当下已知事实谨慎应对。',
                move: '询问访客来意并核对今日值班薄。',
              }));
              return JSON.stringify({ plans });
            }
            case 'evaluate': {
              const now = input.current_time ? { day: input.current_time.day, minute: input.current_time.minute } : { day: 1, minute: 540 };
              const base = {
                decision: 'retain',
                scene_end: { lo: now, hi: now, precision: 'minute' },
                flashback: false,
                claim_checks: (input.claims || []).map((c) => ({ claim_id: c.id, verdict: 'consistent', record_ids: [], note: '' })),
                transitions: [],
                occurrences: [],
                state_claims: [],
                player_actions: [],
                step_enactments: [],
                new_entities: [],
                violations: [],
                hard_checks: (input.due_hard || []).map((h) => ({ event_id: h.event_id, status: 'not_due', occurrence_ref: null, quote: null })),
                scene_entities: [],
                summary: '',
              };
              const fn = this.evaluateQueue.length ? this.evaluateQueue.shift() : this.nextEvaluate;
              const out = fn ? { ...base, ...fn(input, base) } : base;
              const e = out.scene_end;
              const txt = String(input.candidate || '').trim();
              if (e?.lo && e?.hi && !out.time_evidence && txt.length >= 2) {
                const q = txt.slice(0, Math.min(txt.length, 8)).trim();
                out.time_evidence = [{ quote: q.length >= 2 ? q : txt.slice(0, 4), kind: 'now', at: { lo: e.lo, hi: e.hi } }];
              }
              return JSON.stringify(out);
            }
            case 'adjudicate': {
              const c = input.candidate || {};
              return JSON.stringify({
                adjudications: c.id
                  ? [{
                      event_id: c.id,
                      decision: 'occurred',
                      time: null,
                      account: '幕后演进：' + c.title,
                      actors: c.entities || [],
                      causes: [],
                      effects: (c.original_outcomes || []).map((o) => ({ op: 'set', entity_id: o.entity_id, predicate: o.predicate, value: o.value, until: 'lasting' })),
                      plan_step_ids: [],
                      reason: 'scripted',
                      extraordinary: Boolean(input.authorized_forced),
                    }]
                  : [],
              });
            }
            case 'plan':
              return JSON.stringify({
                rationale: 'scripted',
                protected_anchor_ids: [],
                assumptions: [],
                risks: [],
                mode: input.allowed_mode || 'NORMAL',
                steps: [],
                inadequacy_note: '',
              });
            case 'profile':
              return JSON.stringify({
                player: { name: '陆沉', aliases: ['旅者'], summary: '星汐东港远洋星图测绘师', public_identity: '星图测绘师' },
                affiliations: [],
                places: [{ entity_id: 'loc_starport', name: '星汐东港' }],
                resources: [],
                goals: [],
                relationships: [],
                knowers: [],
                uncertain: [],
              });
            case 'integrate':
              return JSON.stringify({ assessments: [], opportunities: [] });
            case 'leap':
              return JSON.stringify({ events: [], mention: [], impossible: [], life: [], landing: '时空跃迁落点平稳。' });
            case 'living_world': {
              this.livingWorldInputs.push(input);
              if (this.nextLivingWorld) return JSON.stringify(this.nextLivingWorld(input));
              return JSON.stringify({ pulses: [], agendas: [], cross_relations: [] });
            }
            case 'impact':
              return JSON.stringify({ changed: [], affected_anchors: [], affected_steps: [], scope: 'local', severity: 'none', replan: false, explanation: 'scripted' });
            case 'ends':
              return JSON.stringify({ ends: (input.items || []).map((x) => ({ n: x.n, until: 'lasting', why: 'scripted' })) });
            default:
              return JSON.stringify({});
          }
        }
        async generateDraft(req) {
          this.calls.push({ task: 'draft', input: req });
          this.draftContexts.push(String(req?.engineContext || ''));
          const next = this.drafts.shift();
          return next || '晨雾漫过星汐东港的栈桥，远处的汐鸣钟塔静静矗立。';
        }
      }

      class MemoryHost {
        constructor(model, chatId = 'm28-e2e-chat') {
          this.model = model;
          this.chat = [
            { role: 'gm', text: '欢迎抵达星汐东港，潮汐灯塔正按节律闪烁。', mid: newId('msg'), vid: newId('var') },
          ];
          this.campaignData = null;
          this.saves = 0;
          this.chatIdValue = chatId;
          this.integrityValue = 'm28-int-1';
          this.lore = { entries: async () => [], update: async () => {} };
          this.cardDateImpl = null;
          this.sceneTracker = null;
        }
        isWriter() { return true; }
        chatId() { return this.chatIdValue; }
        isGroup() { return false; }
        integrity() { return this.integrityValue; }
        cardDate(floor) { return this.cardDateImpl ? this.cardDateImpl(floor) : null; }
        readTranscript() {
          return this.chat.map((m, index) => ({
            index,
            messageId: m.mid,
            variantId: m.vid,
            contentHash: sha256(m.role + '\u0000' + m.text),
            role: m.role,
            name: m.role === 'user' ? '陆沉' : 'Narrator',
            text: m.text,
          }));
        }
        hashAssistant(text) { return sha256('gm\u0000' + text); }
        getCampaign() { return this.campaignData; }
        setCampaign(d) { this.campaignData = d; }
        async save() { this.saves++; }
        async publish(req) {
          if (req.op === 'swipe' || req.op === 'continue') {
            const last = this.chat[this.chat.length - 1];
            last.text = req.text;
            last.vid = req.variantId;
          } else {
            this.chat.push({ role: 'gm', text: req.text, mid: req.messageId, vid: req.variantId });
          }
          await this.save();
        }
        async restorePrior(op, prior) {
          if (op === 'regenerate' && prior?.message) this.chat.push(prior.message);
        }
        async removeLastReply() {
          const last = this.chat[this.chat.length - 1];
          if (!last || last.role !== 'gm') return null;
          this.chat.pop();
          return { message: last };
        }
        persona() { return { name: '陆沉', description: '星汐东港远洋星图测绘师' }; }
        now() { return 1_760_000_000_000; }
        log() {}
        addUser(text) {
          const m = { role: 'user', text, mid: newId('msg'), vid: 'v0' };
          this.chat.push(m);
          return m;
        }
        removeLast() {
          return this.chat.pop();
        }
      }

      registerWorkspaceNav({
        onSwitch: () => {},
        isEnabled: () => true,
      });

      let activePanel = null;
      let loaderPromise = null;
      let savedPrefs = {};
      let ctxA = null;
      let ctxB = null;
      let ctxC = null;
      let ctxD = null;
      let ctxE = null;

      function destroyPanel() {
        if (activePanel) {
          activePanel.destroy();
          activePanel = null;
        }
        document.querySelectorAll('#canon-graph-panel').forEach((n) => n.remove());
        document.querySelectorAll('.canon-modal-backdrop').forEach((n) => n.remove());
      }

      function loadSpacetime3DModule() {
        if (!loaderPromise) {
          const url = new URL('/spacetime-3d.mjs', location.origin).href;
          loaderPromise = import(url);
        }
        return loaderPromise;
      }

      function mount3DGraphPanel({ engine, customGraph, convergence, ripples, temporal, spoilers, onSpoilersChange, onRevealFogEntry }) {
        destroyPanel();
        let sp = Boolean(spoilers);
        savedPrefs = { spacetime3d: true };
        activePanel = new GraphPanel(
          () => {
            if (customGraph) {
              return { pack: customGraph, current: customGraph, spoilers: sp };
            }
            const camp = engine.campaign();
            if (camp) camp.uiPreferences.spoilers = sp;
            return timelineData(engine);
          },
          (v) => {
            sp = Boolean(v);
            if (engine?.campaign?.()) engine.campaign().uiPreferences.spoilers = sp;
            onSpoilersChange?.(sp);
          },
        );
        activePanel.setHeaderAddon((slot) => mountWorkspaceNav(slot, 'graph'));
        activePanel.configureView(savedPrefs, (patch) => {
          savedPrefs = { ...savedPrefs, ...patch };
        });
        if (convergence) activePanel.getConvergence = () => convergence;
        if (ripples) activePanel.getCrossWorldRipples = () => ripples;
        if (temporal !== undefined) {
          activePanel.getTemporalState = () => (typeof temporal === 'function' ? temporal() : temporal);
        } else if (engine) {
          activePanel.getTemporalState = () => engine.temporalState?.() ?? null;
        }
        if (onRevealFogEntry) {
          activePanel.onRevealFogEntry = onRevealFogEntry;
        } else if (engine) {
          activePanel.onRevealFogEntry = async (req) => {
            await engine.revealFogEntry(req);
            activePanel?.refresh?.();
          };
        }
        activePanel.loadSpacetime3D = loadSpacetime3DModule;
        activePanel.toggle(true);
        return activePanel;
      }

      function activePlayerId(engine) {
        return engine.playerProfile()?.profile?.playerId || engine.current?.index?.playerId || 'p_linlan';
      }

      function enableIntegration(engine) {
        const c = engine.campaign();
        if (c) c.integration = { since: '2.1.0' };
      }

      function makeSettingsGetter() {
        const settings = { uiLang: 'zh', livingWorldMode: 'manual', hardAnchorPolicy: 'causal', showBarWhenUnbound: false };
        return () => settings;
      }

      // =========================================================================================
      // SCENARIO A: 3-Person Team Fork & Ghost Rewind (D38 -> D14) + 3-Tab Dialog + Rollback

      async function setupScenarioA() {
        destroyPanel();
        const pack = buildStarportPack();
        const model = new DeterministicM28Model();
        const host = new MemoryHost(model, 'm28-scenario-a');
        const engine = new CanonEngine(host, { taskTimeoutMs: 6000, draftTimeoutMs: 6000 });

        await engine.bind(JSON.stringify(pack), {
          startTick: tickOf(1, 8),
          originDate: { y: 2026, m: 6, d: 1 },
          mode: 'new',
        });
        enableIntegration(engine);
        await engine.setLivingWorldMode('manual');
        await engine.reconcile('m28_a_init');

        // Turn 1: D14 baseline with team + native NPC乔木
        host.addUser('第十四天上午，陆沉、林岚、沈禾与乔木在星汐东港核对常规潮汐记录。');
        model.draft('第十四天上午十时，陆沉、林岚、沈禾与灯塔总管乔木在星汐东港核对完常规潮汐标尺，港口航道风平浪静。[M28-A-D14]');
        model.nextEvaluate = () => {
          const pid = activePlayerId(engine);
          return {
            scene_end: { lo: { day: 14, minute: 600 }, hi: { day: 14, minute: 600 }, precision: 'minute' },
            occurrences: [{
              ref: 'occ_d14_check',
              title: '星汐东港常规潮汐核查',
              account: '陆沉与林岚、沈禾、乔木完成常规航标核对，港务平稳。',
              actors: [pid, 'p_linlan', 'p_shenhe', 'p_qiaomu'],
              affected: ['loc_starport'],
              locations: ['loc_starport'],
              time: { lo: { day: 14, minute: 600 }, hi: { day: 14, minute: 600 }, precision: 'minute' },
              causes: [],
              quote: '在星汐东港核对完常规潮汐标尺',
              pack_event_id: null,
              disposition: null,
              ref_phrases: [],
              visibility: 'public',
              knowers: [],
              origin: 'gm',
            }],
            scene_entities: [pid, 'p_linlan', 'p_shenhe', 'p_qiaomu', 'loc_starport'],
            present: [pid, 'p_linlan', 'p_shenhe', 'p_qiaomu'],
          };
        };
        assert(await engine.runOperation('normal'), 'Scenario A D14 turn failed');
        const pidA = activePlayerId(engine);

        // Turn 2: D26 storm settles ev_d26_storm, sets loc_starport.sealed = true, and creates grudge from native NPC 乔木!
        host.addUser('第二十六天午后，潮灾突袭东港，乔木因封港决断与小队爆发激烈争执。');
        model.draft('第二十六天十四时，剧烈潮涌冲毁东港外堤，星汐东港被迫宣布封港戒严。灯塔总管乔木怒斥陆沉擅动灯塔闸门，冷声立誓第四十天讨回公道。[M28-A-D26]');
        model.nextEvaluate = () => ({
          scene_end: { lo: { day: 26, minute: 840 }, hi: { day: 26, minute: 840 }, precision: 'minute' },
          transitions: [
            { entity_id: 'loc_starport', predicate: 'sealed', op: 'set', value: true, quote: '星汐东港被迫宣布封港戒严', occurrence_ref: 'occ_d26_storm' },
          ],
          grudges: [
            { who: 'p_qiaomu', why: '东港封港闸门争执结怨', quote: '冷声立誓第四十天讨回公道', comes: { day: 40, minute: 1080 } },
          ],
          occurrences: [{
            ref: 'occ_d26_storm',
            title: '东港封港潮灾',
            account: '剧烈潮涌袭击星汐东港，东港正式封港戒严，乔木与陆沉结怨。',
            actors: ['p_linlan', 'p_qiaomu', pidA],
            affected: ['loc_starport'],
            locations: ['loc_starport'],
            time: { lo: { day: 26, minute: 840 }, hi: { day: 26, minute: 840 }, precision: 'minute' },
            causes: [],
            quote: '剧烈潮涌冲毁东港外堤，星汐东港被迫宣布封港戒严',
            pack_event_id: 'ev_d26_storm',
            disposition: 'occurred',
            ref_phrases: [],
            visibility: 'public',
            knowers: [],
            origin: 'gm',
          }],
          scene_entities: [pidA, 'p_linlan', 'p_shenhe', 'p_qiaomu', 'loc_starport'],
          present: [pidA, 'p_linlan', 'p_shenhe', 'p_qiaomu'],
        });
        assert(await engine.runOperation('normal'), 'Scenario A D26 turn failed');

        // Turn 3: D38 16:00 — 3 travelers obtain their 3 signature items in 港务密库!
        host.addUser('第三十八天午后，陆沉、林岚、沈禾在港务密库取出三枚时空信物准备共同回溯。');
        model.draft('第三十八天十六时，在港务密库深处，陆沉佩好星晷怀表，林岚执掌潮汐密匙，沈禾收起星图棱镜，三人立约携记忆与信物回溯至第十四天改写潮灾。[M28-A-D38]');
        model.nextEvaluate = () => ({
          scene_end: { lo: { day: 38, minute: 960 }, hi: { day: 38, minute: 960 }, precision: 'minute' },
          transitions: [
            { entity_id: 'item_chronocompass', predicate: 'holder', op: 'set', value: pidA, quote: '陆沉佩好星晷怀表', occurrence_ref: 'occ_d38_relics' },
            { entity_id: 'item_tide_key', predicate: 'holder', op: 'set', value: 'p_linlan', quote: '林岚执掌潮汐密匙', occurrence_ref: 'occ_d38_relics' },
            { entity_id: 'item_star_lens', predicate: 'holder', op: 'set', value: 'p_shenhe', quote: '沈禾收起星图棱镜', occurrence_ref: 'occ_d38_relics' },
          ],
          occurrences: [{
            ref: 'occ_d38_relics',
            title: '三枚星港信物合契',
            account: '陆沉、林岚、沈禾分别取得星晷怀表、潮汐密匙与星图棱镜，准备三人小队回溯至第 14 天。',
            actors: [pidA, 'p_linlan', 'p_shenhe'],
            affected: ['item_chronocompass', 'item_tide_key', 'item_star_lens'],
            locations: ['loc_vault'],
            time: { lo: { day: 38, minute: 960 }, hi: { day: 38, minute: 960 }, precision: 'minute' },
            causes: [],
            quote: '陆沉佩好星晷怀表，林岚执掌潮汐密匙，沈禾收起星图棱镜',
            pack_event_id: 'ev_d38_ceremony',
            disposition: 'occurred',
            ref_phrases: [],
            visibility: 'restricted',
            knowers: [pidA, 'p_linlan', 'p_shenhe'],
            origin: 'gm',
          }],
          scene_entities: [pidA, 'p_linlan', 'p_shenhe', 'loc_vault'],
          present: [pidA, 'p_linlan', 'p_shenhe'],
        });
        assert(await engine.runOperation('normal'), 'Scenario A D38 turn failed');
        const floorsBeforeRewindAnchor = host.chat.length;

        // Turn 4 (Dedicated anchor floor at D38 17:00 so deleting this floor rolls back the rewind 100% cleanly back to D38 16:00!)
        host.addUser('三人启动星晷怀表共鸣阵，准备踏入回溯光廊。');
        model.draft('第三十八天十七时，星晷怀表与潮汐密匙、星图棱镜同时亮起银紫辉光，三人站入回溯阵心。[M28-A-ANCHOR]');
        model.nextEvaluate = () => ({
          scene_end: { lo: { day: 38, minute: 1020 }, hi: { day: 38, minute: 1020 }, precision: 'minute' },
          scene_entities: [pidA, 'p_linlan', 'p_shenhe', 'loc_vault'],
          present: [pidA, 'p_linlan', 'p_shenhe'],
        });
        assert(await engine.runOperation('normal'), 'Scenario A anchor turn failed');
        model.nextEvaluate = null;

        // Mount real ST host UI so openLeapDialog renders the real 3-tab spacetime dialog
        mountUi(engine, host, makeSettingsGetter(), () => ({ isOwner: () => true }));
        refreshUi();

        const pid = activePlayerId(engine);
        const preState = engine.current.replay.state;
        ctxA = { engine, host, model, floorsBeforeRewindAnchor, playerId: pid };
        return {
          playerId: pid,
          clockTick: preState.clock.lo,
          sealedBefore: readFactValue(preState, 'loc_starport', 'sealed'),
          grudgesBefore: engine.hostilityView()?.grudges?.length ?? 0,
          d26SettledBefore: preState.dispositions.has('ev_d26_storm'),
          floorsBeforeRewindAnchor,
          chatLenAtAnchor: host.chat.length,
        };
      }

      function assert(cond, msg) {
        if (!cond) throw new Error(msg || 'assertion failed');
      }

      function openScenarioALeapDialog(initialTab = 'rewind') {
        openLeapDialog({ initialTab });
        return true;
      }

      async function verifyScenarioAPostRewindAndPlanMinds() {
        const { engine, host, model } = ctxA;
        const st = engine.current.replay.state;
        const idx = engine.current.index;
        const camp = engine.campaign();
        const origin = camp.binding.originDate;
        const nowTick = st.clock.lo;

        // Entity snapshots at D14: native NPC p_qiaomu vs 3 travelers
        const snapInput = {
          pack: idx.pack,
          state: st,
          idx,
          campaign: camp,
          manifest: camp.manifest,
          origin,
        };
        const snapCp = { tick: nowTick };
        const snapOpts = { mode: 'current', spoilers: true };
        const snapNative = entitySnapshotAt(snapInput, 'p_qiaomu', snapCp, snapOpts);
        const snapT1 = entitySnapshotAt(snapInput, ctxA.playerId, snapCp, snapOpts);
        const snapT2 = entitySnapshotAt(snapInput, 'p_linlan', snapCp, snapOpts);
        const snapT3 = entitySnapshotAt(snapInput, 'p_shenhe', snapCp, snapOpts);

        // Trigger a post-rewind turn at D14 11:00 naming native NPC 乔木 to verify planMinds 0-leak firewall!
        const mindCountBefore = model.mindInputs.length;
        const draftCountBefore = model.draftContexts.length;
        host.addUser('回到第十四天，陆沉迎面遇见灯塔总管乔木，试探地打招呼询问港口近况。');
        model.draft('第十四天十一时，乔木正提着油灯从灯塔栈桥走来，神色如常地向陆沉、林岚与沈禾点头致意，全然不知任何未来封港潮灾。[M28-A-POST-REWIND]');
        model.nextEvaluate = () => ({
          scene_end: { lo: { day: 14, minute: 660 }, hi: { day: 14, minute: 660 }, precision: 'minute' },
          scene_entities: [ctxA.playerId, 'p_linlan', 'p_shenhe', 'p_qiaomu', 'loc_starport'],
          present: [ctxA.playerId, 'p_linlan', 'p_shenhe', 'p_qiaomu'],
        });
        const postTurnOk = await engine.runOperation('normal');
        model.nextEvaluate = null;
        if (!postTurnOk) throw new Error('Scenario A post-rewind turn failed: ' + JSON.stringify(engine.lastTrace));

        const mindAfter = model.mindInputs.slice(mindCountBefore);
        const mindCtxText = mindAfter.map((m) => String(m.context || '')).join('\n');
        const gmCtxText = model.draftContexts.slice(draftCountBefore).join('\n');
        const forbiddenInMind = ['TRAVELER PRIVATE MEMORY', '星晷怀表', '潮汐密匙', '星图棱镜', '封港潮灾', '三枚星港信物合契', '东港封港闸门争执'].filter((tok) =>
          mindCtxText.includes(tok),
        );

        // Build 3D scene model & mount GraphPanel
        const graphA = timelineData(engine).current;
        const sceneModelA = buildSpacetimeSceneModel(graphA, {
          mode: 'current',
          spoilers: true,
          temporal: engine.temporalState(),
        });
        const ghostConduit = sceneModelA.conduits.find((c) => c.kind === 'ghost' && c.subKind === 'rewind_ghost') || null;
        const teamCorridor = (sceneModelA.transitCorridors || []).find((c) => c.isTeam) || null;

        mount3DGraphPanel({ engine, spoilers: true });

        return {
          clockDay: Math.floor(st.clock.lo / DAY),
          sealedAfterRewind: readFactValue(st, 'loc_starport', 'sealed'),
          grudgesAfterRewind: engine.hostilityView()?.grudges?.length ?? 0,
          d26SettledAfterRewind: st.dispositions.has('ev_d26_storm'),
          nativeSlice: {
            isTimeTraveler: Boolean(snapNative?.isTimeTraveler),
            carriedItemsCount: snapNative?.carriedItems?.length ?? 0,
            carriedMemoriesCount: snapNative?.carriedMemories?.length ?? 0,
          },
          travelerSlices: [snapT1, snapT2, snapT3].map((s) => ({
            id: s?.entityId,
            isTimeTraveler: Boolean(s?.isTimeTraveler),
            carriedFromDay: s?.carriedFromTick !== undefined ? Math.floor(s.carriedFromTick / DAY) : null,
            carriedItems: (s?.carriedItems || []).map((i) => i.name),
            carriedMemoriesCount: s?.carriedMemories?.length ?? 0,
          })),
          planMindsCalledCount: mindAfter.length,
          planMindsTargetIds: mindAfter.flatMap((m) => (m.people || []).map((p) => p.id)),
          planMindsLeaks: forbiddenInMind,
          gmContextHasTravelerMemory: gmCtxText.includes('TRAVELER PRIVATE MEMORY'),
          ghostConduitId: ghostConduit?.id ?? null,
          ghostEventCount: ghostConduit ? sceneModelA.events.filter((e) => e.conduitId === ghostConduit.id).length : 0,
          teamCorridor: teamCorridor
            ? { id: teamCorridor.id, isTeam: teamCorridor.isTeam, travelerCount: teamCorridor.travelerEntityIds.length, names: teamCorridor.travelerNames }
            : null,
          discIsolationCheck: (() => {
            if (!ghostConduit) return null;
            const ghostEvs = sceneModelA.events.filter((e) => e.conduitId === ghostConduit.id);
            const midU = ghostEvs.length ? ghostEvs[0].u : (ghostConduit.startU + ghostConduit.endU) * 0.5;
            const discAlpha = computeDiscProjection(
              sceneModelA,
              {
                sliceU: midU,
                windowHalfSpan: 0.25,
                selectedEntityId: null,
                focusedConduitId: ghostConduit.id,
                canvasTheme: 'deep',
              },
              240,
              240,
            );
            const allOnAlpha = discAlpha.visibleEvents.every((e) => e.ev.conduitId === ghostConduit.id);
            const mainOnAlphaCount = discAlpha.visibleEvents.filter((e) => e.ev.conduitId === 'main').length;
            return { alphaDiscEventCount: discAlpha.visibleEvents.length, allOnAlpha, mainOnAlphaCount };
          })(),
        };
      }

      async function runScenarioADeleteFloorRollback() {
        const { engine, host, model, floorsBeforeRewindAnchor } = ctxA;
        destroyPanel();
        const llmBefore = model.calls.length;
        // Remove post-rewind turn + rewind-anchor floor -> rolls back 100% atomically to D38 16:00!
        while (host.chat.length > floorsBeforeRewindAnchor) {
          host.removeLast();
        }
        await engine.reconcile('delete');
        const llmAfter = model.calls.length;
        const st = engine.current.replay.state;
        const idx = engine.current.index;
        const temp = engine.temporalState();
        return {
          replayIssue: engine.current.replay.issue ?? null,
          llmCallsDuringRollback: llmAfter - llmBefore,
          clockDay: Math.floor(st.clock.lo / DAY),
          sealedRestored: readFactValue(st, 'loc_starport', 'sealed'),
          grudgesRestored: engine.hostilityView()?.grudges?.length ?? 0,
          d26SettledRestored: st.dispositions.has('ev_d26_storm'),
          temporalEmpty: !temp || (temp.ghostConduits.length === 0 && temp.transitCorridors.length === 0 && temp.travelerOverlays.size === 0),
        };
      }

      // =========================================================================================
      // SCENARIO B: Past Excursion Dual-Bounded Branch (0 sceneFrame touch + inOtherFrame suspend)

      async function runScenarioB() {
        destroyPanel();
        const pack = buildStarportPack();
        const model = new DeterministicM28Model();
        const host = new MemoryHost(model, 'm28-scenario-b');
        const engine = new CanonEngine(host, { taskTimeoutMs: 6000, draftTimeoutMs: 6000 });
        await engine.bind(JSON.stringify(pack), {
          startTick: tickOf(30, 10),
          originDate: { y: 2026, m: 6, d: 1 },
          mode: 'new',
        });
        enableIntegration(engine);
        await engine.setLivingWorldMode('manual');
        await engine.reconcile('m28_b_init');

        // Baseline D30 turn to materialize player profile before installing Horae mock & auto Living World
        host.addUser('第三十天十时，陆沉在汐鸣钟塔整理本航季潮汐档。');
        model.draft('第三十天十时，陆沉翻阅完灯塔最新潮汐档，准备溯回第 10 天查证旧海图。[M28-B-INIT]');
        model.nextEvaluate = () => {
          const pid = activePlayerId(engine);
          return {
            scene_end: { lo: { day: 30, minute: 600 }, hi: { day: 30, minute: 600 }, precision: 'minute' },
            scene_entities: [pid, 'loc_clocktower'],
            present: [pid],
          };
        };
        assert(await engine.runOperation('normal'), 'Scenario B init turn failed');
        model.nextEvaluate = null;
        const pidB = activePlayerId(engine);
        await engine.setLivingWorldMode('auto');

        // Install mock Horae / cardDate reporting D31 09:00 AFTER initial bind/reconcile so engine clock stays D30,
        // proving main-frame storyNow() follows Horae (D31) while excursion inOtherFrame() suspends Horae (returns D30)!
        host.cardDateImpl = () => '2026-07-02 09:00'; // D31
        host.sceneTracker = {
          status: () => ({
            available: true,
            busy: false,
            staleIndexes: [],
            scene: { date: '2026-07-02', time: '09:00' },
          }),
        };

        const sceneFrameBefore = engine.current.replay.state.sceneFrame ?? null;
        const storyNowBeforeExcursion = engine.storyNow(); // Should reflect D31 (Horae/cardDate active in main frame!)

        // Enter Past Excursion to D10 09:00
        await engine.rewindTimeline({
          targetTick: tickOf(10, 9),
          mode: 'past_excursion',
          label: '旧港灯塔档案游历',
          summary: '前往第 10 天核查外海暗礁原始测录',
          travelerEntityIds: [pidB],
        });

        const stateDuring = engine.current.replay.state;
        const sceneFrameDuring = stateDuring.sceneFrame ?? null;
        const storyNowDuring = engine.storyNow(); // Must ignore Horae D31 and stay on engine clock!
        const activeExcDuring = engine.temporalState()?.activeExcursion ?? null;

        // Run a turn during excursion at past local time D10 11:00 -> Living World auto-tick MUST be suspended (0 calls)!
        const lwCallsBefore = model.livingWorldInputs.length;
        host.addUser('在第 10 天的灯塔档案室查阅旧海图并抄录暗礁经纬。');
        model.draft('第十天十一时，陆沉在灯塔档案室翻出完整的北礁暗流原图，仔细抄录了暗礁坐标。[M28-B-EXC]');
        model.nextEvaluate = () => ({
          scene_end: { lo: { day: 10, minute: 660 }, hi: { day: 10, minute: 660 }, precision: 'minute' },
          occurrences: [{
            ref: 'occ_exc_chart',
            title: '抄录旧港暗礁坐标',
            account: '陆沉在过去游历期间抄录了北礁外海暗礁原图坐标。',
            actors: [pidB],
            affected: ['loc_clocktower'],
            locations: ['loc_clocktower'],
            time: { lo: { day: 10, minute: 660 }, hi: { day: 10, minute: 660 }, precision: 'minute' },
            causes: [],
            quote: '翻出完整的北礁暗流原图，仔细抄录了暗礁坐标',
            pack_event_id: null,
            disposition: null,
            ref_phrases: [],
            visibility: 'restricted',
            knowers: [pidB],
            origin: 'gm',
          }],
          scene_entities: [pidB, 'loc_clocktower'],
          present: [pidB],
        });
        const excTurnOk = await engine.runOperation('normal');
        model.nextEvaluate = null;
        if (!excTurnOk) throw new Error('Scenario B excursion turn failed: ' + JSON.stringify(engine.lastTrace));
        const lwCallsDuring = model.livingWorldInputs.length - lwCallsBefore;

        // Exit Past Excursion back to main trunk D30
        await engine.exitPastExcursion({
          summary: '顺利取得北礁暗礁原图并返回主线',
          causalImpact: '带回北礁暗礁精确坐标，提前规避外海触礁风险',
        });

        const stateAfter = engine.current.replay.state;
        const sceneFrameAfter = stateAfter.sceneFrame ?? null;
        const graphB = timelineData(engine).current;
        const sceneModelB = buildSpacetimeSceneModel(graphB, {
          mode: 'current',
          spoilers: true,
          temporal: engine.temporalState(),
        });
        const excConduit = sceneModelB.conduits.find((c) => c.kind === 'ghost' && c.subKind === 'excursion') || null;
        const insideU = excConduit ? (excConduit.startU + excConduit.endU) * 0.5 : 0.5;
        const outsideU = excConduit ? Math.min(0.98, excConduit.endU + 0.08) : 0.98;
        const activeInside = excConduit ? activeConduitAtU(sceneModelB, insideU, excConduit.id)?.id : null;
        const activeOutside = excConduit ? activeConduitAtU(sceneModelB, outsideU, excConduit.id)?.id : null;

        mount3DGraphPanel({ engine, spoilers: true });
        ctxB = { engine, sceneModelB, excConduit };

        return {
          sceneFrameBefore,
          sceneFrameDuring,
          sceneFrameAfter,
          storyNowBeforeDay: Math.floor(storyNowBeforeExcursion / DAY),
          storyNowDuringDay: Math.floor(storyNowDuring / DAY),
          activeExcursionDuring: Boolean(activeExcDuring),
          activeExcursionAfter: Boolean(engine.temporalState()?.activeExcursion),
          lwCallsDuringExcursion: lwCallsDuring,
          returnClockDay: Math.floor(stateAfter.clock.lo / DAY),
          excConduit: excConduit
            ? {
                id: excConduit.id,
                subKind: excConduit.subKind,
                hasForkFrom: Boolean(excConduit.forkFrom),
                hasMergeTo: Boolean(excConduit.mergeTo),
                startU: excConduit.startU,
                endU: excConduit.endU,
              }
            : null,
          activeInsideId: activeInside,
          activeOutsideId: activeOutside,
        };
      }

      // =========================================================================================
      // SCENARIO C: Death Loop — 5 Progressive Trial Stubs + Auto-Collapse / Expand + gate.ts

      async function setupScenarioC() {
        destroyPanel();
        const pack = buildStarportPack();
        const model = new DeterministicM28Model();
        const host = new MemoryHost(model, 'm28-scenario-c');
        const engine = new CanonEngine(host, { taskTimeoutMs: 6000, draftTimeoutMs: 6000 });

        await engine.bind(JSON.stringify(pack), {
          startTick: tickOf(20, 9),
          originDate: { y: 2026, m: 6, d: 1 },
          mode: 'new',
        });
        enableIntegration(engine);
        await engine.setLivingWorldMode('manual');
        await engine.reconcile('m28_c_init');

        // Baseline D20 turn to materialize player profile before setting safe anchor
        host.addUser('第二十天九时，陆沉抵达汐鸣钟塔门前，准备设立安全回溯锚点。');
        model.draft('第二十天九时，陆沉立于汐鸣钟塔石阶前，记下此刻气压与钟摆刻位。[M28-C-INIT]');
        model.nextEvaluate = () => {
          const pid = activePlayerId(engine);
          return {
            scene_end: { lo: { day: 20, minute: 540 }, hi: { day: 20, minute: 540 }, precision: 'minute' },
            scene_entities: [pid, 'p_qiaomu', 'loc_clocktower'],
            present: [pid, 'p_qiaomu'],
          };
        };
        assert(await engine.runOperation('normal'), 'Scenario C init turn failed');
        model.nextEvaluate = null;
        const pidC = activePlayerId(engine);

        // Set Safe Save Anchor at D20 09:00
        const anchor = await engine.setSaveAnchor({
          label: '汐鸣钟塔门前安全点',
          travelerEntityIds: [pidC],
        });

        const trials = [
          { day: 22, hour: 11, cause: '西廊暗弩埋伏身亡', intel: '西廊第三块青石砖连接暗弩机关', title: '西廊暗弩试探' },
          { day: 24, hour: 13, cause: '地窖毒雾窒息身亡', intel: '地窖通风阀藏在壁炉左侧铁环后', title: '地窖通风道潜入' },
          { day: 25, hour: 15, cause: '误信伪装守卫遭背刺', intel: '值夜守卫右袖有赤铜印记才是内鬼', title: '守卫哨所接头' },
          { day: 26, hour: 16, cause: '密库机关锁死被困', intel: '密库暗门密码为三短一长敲击声', title: '港务密库暗门破译' },
          { day: 27, hour: 18, cause: '钟塔顶层伏兵合围', intel: '顶层伏兵戌时二刻换防留出三分钟空隙', title: '钟塔顶层强攻' },
        ];

        const perLoopChecks = [];
        for (let i = 0; i < trials.length; i++) {
          const tr = trials[i];
          host.addUser('第 ' + (i + 1) + ' 次尝试：推进至第 ' + tr.day + ' 天探查汐鸣钟塔内情。');
          model.draft('第 ' + tr.day + ' 天 ' + tr.hour + ':00，陆沉潜入钟塔深处，遭遇' + tr.cause + '，临终前记下情报：' + tr.intel + '。[M28-C-L' + (i + 1) + ']');
          model.nextEvaluate = () => ({
            scene_end: { lo: { day: tr.day, minute: tr.hour * 60 }, hi: { day: tr.day, minute: tr.hour * 60 }, precision: 'minute' },
            transitions: [
              { entity_id: 'loc_starport', predicate: 'sealed', op: 'set', value: true, quote: tr.cause, occurrence_ref: 'occ_c_' + i },
            ],
            occurrences: [{
              ref: 'occ_c_' + i,
              title: tr.title,
              account: '第 ' + (i + 1) + ' 周目探索至第 ' + tr.day + ' 天：' + tr.cause + '。',
              actors: [pidC, 'p_qiaomu'],
              affected: ['loc_clocktower'],
              locations: ['loc_clocktower'],
              time: { lo: { day: tr.day, minute: tr.hour * 60 }, hi: { day: tr.day, minute: tr.hour * 60 }, precision: 'minute' },
              causes: [],
              quote: tr.cause,
              pack_event_id: null,
              disposition: null,
              ref_phrases: [],
              visibility: 'public',
              knowers: [],
              origin: 'gm',
            }],
            scene_entities: [pidC, 'p_qiaomu', 'loc_clocktower'],
            present: [pidC, 'p_qiaomu'],
          });
          assert(await engine.runOperation('normal'), 'Trial run #' + (i + 1) + ' failed');
          model.nextEvaluate = null;

          await engine.triggerDeathLoop({
            cause: tr.cause,
            intelGained: tr.intel,
            travelerEntityIds: [pidC],
          });

          const stLoop = engine.current.replay.state;
          const nativeSnap = entitySnapshotAt(
            {
              pack: engine.current.index.pack,
              state: stLoop,
              idx: engine.current.index,
              campaign: engine.campaign(),
              manifest: engine.campaign().manifest,
              origin: engine.campaign().binding.originDate,
            },
            'p_qiaomu',
            { tick: stLoop.clock.lo },
            { mode: 'current', spoilers: true },
          );
          perLoopChecks.push({
            attemptNo: i + 1,
            resetClockDay: Math.floor(stLoop.clock.lo / DAY),
            sealedResetFalse: readFactValue(stLoop, 'loc_starport', 'sealed') === false,
            nativeZeroAware: !nativeSnap?.isTimeTraveler && (nativeSnap?.carriedMemories?.length ?? 0) === 0,
          });
        }

        // Gate Verification 1: Valid prior-loop recall by traveler MUST PASS (non-blocking)
        host.addUser('回到安全点后，陆沉暗自回忆起第二周目地窖通风阀的位置，先不动声色地观察钟塔。');
        model.draft('第二十天十时，陆沉站在汐鸣钟塔门前，脑海中清晰浮现出上个周目地窖通风阀藏在壁炉左侧铁环后的记忆，随即冷静推开木门。[M28-C-GATE-PASS]');
        model.nextDiscover = () => ({
          references: [],
          claims: [{
            id: 'cl_prev_loop',
            kind: 'recollection',
            assertion: 'narrator',
            quote: '上个周目地窖通风阀藏在壁炉左侧铁环后的记忆',
            entity_phrases: ['陆沉'],
          }],
        });
        model.nextEvaluate = () => ({
          scene_end: { lo: { day: 20, minute: 600 }, hi: { day: 20, minute: 600 }, precision: 'minute' },
          claim_checks: [{
            claim_id: 'cl_prev_loop',
            verdict: 'prior_timeline_memory',
            record_ids: [],
            note: '回溯者前世循环记忆，非本时间线既定事件',
          }],
          scene_entities: [pidC, 'p_qiaomu', 'loc_clocktower'],
          present: [pidC, 'p_qiaomu'],
        });
        const gatePassOk = await engine.runOperation('normal');
        const gatePassTrace = engine.lastTrace;
        const gatePassAttempts = gatePassTrace?.attempts?.length ?? 0;
        model.nextDiscover = null;
        model.nextEvaluate = null;

        // Gate Verification 2: Native NPC loop_leak MUST BE REDLINE BLOCKED (triggers repair!)
        host.addUser('陆沉向门前的灯塔总管乔木打听密库情况。');
        model.draft('乔木神秘一笑：“你上一周目在地窖毒雾里差点送命，这次总算学乖了吧。”[M28-C-LEAK-BAD]');
        model.draft('第二十天九时半，乔木按例翻开灯塔值班薄，神色平和地询问陆沉今日前来查阅哪一年的潮汐记录。[M28-C-LEAK-FIXED]');
        model.nextEvaluate = (input) => {
          const isBad = String(input.candidate || '').includes('[M28-C-LEAK-BAD]');
          return {
            scene_end: { lo: { day: 20, minute: 570 }, hi: { day: 20, minute: 570 }, precision: 'minute' },
            violations: isBad
              ? [{
                  code: 'loop_leak',
                  detail: '本土非回溯人物乔木提前知晓前一周目地窖毒雾细节',
                  quote: '你上一周目在地窖毒雾里差点送命',
                  blocking: true,
                }]
              : [],
            scene_entities: [pidC, 'p_qiaomu', 'loc_clocktower'],
            present: [pidC, 'p_qiaomu'],
          };
        };
        const gateLeakFixedOk = await engine.runOperation('normal');
        const gateLeakTrace = engine.lastTrace;
        model.nextEvaluate = null;

        const tempC = engine.temporalState();
        const graphC = timelineData(engine).current;
        const sceneModelC = buildSpacetimeSceneModel(graphC, {
          mode: 'current',
          spoilers: true,
          temporal: tempC,
        });

        mount3DGraphPanel({ engine, spoilers: true });
        ctxC = { engine, sceneModelC };

        const stub2 = (sceneModelC.trialStubs || []).find((s) => s.attemptNo === 2) || null;
        return {
          anchorId: anchor.id,
          anchorDay: Math.floor(anchor.tick / DAY),
          perLoopChecks,
          privateMemoriesCount: tempC?.privateMemories?.length ?? 0,
          trialStubsCount: tempC?.trialStubs?.length ?? 0,
          trialEndDays: (tempC?.trialStubs || []).map((s) => Math.floor(s.endTick / DAY)),
          gatePassOk,
          gatePassAttempts,
          gatePassTrace,
          gateLeakFixedOk,
          gateLeakTrace,
          gateLeakAttemptsCount: gateLeakTrace?.attempts?.length ?? 0,
          gateLeakAttempt1Violations: gateLeakTrace?.attempts?.[0]?.violations ?? [],
          stub2Id: stub2?.id ?? null,
          anchorU: sceneModelC.saveAnchors?.[0]?.u ?? null,
        };
      }

      // =========================================================================================
      // SCENARIO D: Future Absence Jump (D10 -> D50) + 8+ Fog Pulses + Blind Fog vs God-View

      async function setupScenarioD() {
        destroyPanel();
        const pack = buildStarportPack();
        const model = new DeterministicM28Model();
        const host = new MemoryHost(model, 'm28-scenario-d');
        const engine = new CanonEngine(host, { taskTimeoutMs: 6000, draftTimeoutMs: 6000 });

        await engine.bind(JSON.stringify(pack), {
          startTick: tickOf(10, 8),
          originDate: { y: 2026, m: 6, d: 1 },
          mode: 'new',
        });
        enableIntegration(engine);
        await engine.setLivingWorldMode('manual');
        await engine.reconcile('m28_d_init');

        // Baseline D10 turn to materialize player profile before enabling auto Living World & D10->D50 absence jump
        host.addUser('第十天清晨，陆沉站在星汐东港，准备触发时空跃迁直赴第五十天。');
        model.draft('第十天清晨八时，星汐东港晨钟初响，陆沉调校完毕星晷刻度。[M28-D-INIT]');
        model.nextEvaluate = () => {
          const pid = activePlayerId(engine);
          return {
            scene_end: { lo: { day: 10, minute: 480 }, hi: { day: 10, minute: 480 }, precision: 'minute' },
            scene_entities: [pid, 'loc_starport'],
            present: [pid],
          };
        };
        assert(await engine.runOperation('normal'), 'Scenario D init turn failed');
        model.nextEvaluate = null;
        const pidD = activePlayerId(engine);
        await engine.setLivingWorldMode('auto');

        // Configure mock living_world to return 4 fog-veiled pulses on batch 1 (D30) & 4 on batch 2 (D50) = 8 total (> PULSE_ACTIVE_MAX = 5!)
        let lwBatchIdx = 0;
        model.nextLivingWorld = () => {
          lwBatchIdx++;
          const base = (lwBatchIdx - 1) * 4;
          const topics = [
            ['北礁雾标失灵调查', '北礁航标连夜抢修', '外海三座雾标突发故障，巡航船队临时改道。'],
            ['潮汐议会紧急听证', '港务议会闭门商议异常气压', '星汐航联就外海异常气压召开闭门听证会。'],
            ['东港夜航停泊管制', '港务署颁布外海夜航停泊令', '东港港务署颁布夜航停泊令以防暗流事故。'],
            ['密库旧星图秘密清点', '测绘官清点旧海难星图', '沈禾在港务密库清点上世纪海难旧星图。'],
            ['封港潮灾紧急救援', '东港外堤遭遇潮涌冲击', '剧烈潮涌袭击星汐东港，东港临时封港抢险。'],
            ['外海灯塔补给航线调整', '灯塔补给船绕道南湾', '风浪持续导致外海灯塔补给船延误两日。'],
            ['钟塔主星盘青铜重铸', '汐鸣钟塔完成星盘大修', '工匠团在汐鸣钟塔完成主星盘青铜齿轮重铸。'],
            ['东港防波新堤全面合龙', '东港复航筹备全面完成', '东港外海防波新堤顺利合龙，即将鸣钟复航。'],
          ];
          const batchPulses = [];
          for (let k = 0; k < 4; k++) {
            const idx = base + k;
            const [topic, headline, truth] = topics[idx];
            batchPulses.push({
              op: 'spawn',
              id: 'fog_pulse_' + (idx + 1),
              stage: 'escalating',
              topic_label: topic,
              entity_ids: ['p_linlan'],
              place_ids: ['loc_starport'],
              org_ids: ['org_harbor'],
              secret_truth: 'SECRET_FOG_TRUTH_' + (idx + 1) + '_' + truth,
              circle_scoped: null,
              public_open: {
                medium: '东港航报',
                public_basis: '星汐东港航务公告栏公开发布航道通报',
                headline,
                summary: truth,
                scheduled_time: null,
              },
              expires_time: { day: 55, minute: 720 },
            });
          }
          return { pulses: batchPulses, agendas: [] };
        };

        // Execute real D10 -> D50 instant future absence jump via {{time_leap:D50 08:00 | mode=absence_jump | travelers=<pidD>}}!
        const jumpTag = formatLeapTag({ target: 'D50 08:00', mode: 'absence_jump', travelerEntityIds: [pidD] });
        host.addUser(jumpTag + '\n星光骤闪，陆沉瞬间跨越四十天直接现身于第 50 天清晨的星汐东港。');
        model.draft('第五十天清晨八时，耀眼的银白折光散去，陆沉骤然现身在星汐东港广场，四周人流如织，而过去四十天发生的一切对你而言仍是一片未知。[M28-D-JUMP]');
        model.nextEvaluate = () => ({
          scene_end: { lo: { day: 50, minute: 480 }, hi: { day: 50, minute: 480 }, precision: 'minute' },
          scene_entities: [pidD, 'loc_starport'],
          present: [pidD],
        });
        const jumpOk = await engine.runOperation('normal');
        model.nextEvaluate = null;
        model.nextLivingWorld = null;
        if (!jumpOk) throw new Error('Scenario D absence jump turn failed: ' + JSON.stringify(engine.lastTrace));

        const floorsBeforeRevealTurn = host.chat.length;
        const camp = engine.campaign();
        const reducedLw = reduceLivingWorld(camp.livingWorld, camp.manifest, engine.current.replay, engine.storyNow());
        const blindLwView = engine.livingWorldView(false);
        const godLwView = engine.livingWorldView(true);

        // Run a D50 09:00 follow-up turn (proves GM packet & live-recall 0 leak, AND anchors subsequent manual fog reveal!)
        const draftIdxBefore = model.draftContexts.length;
        host.addUser('陆沉站在广场边缘环顾四周，好奇过去这四十天东港和钟塔究竟经历了什么变化。');
        model.draft('第五十天九时，陆沉沿着栈桥外侧缓步观察，远处港湾海鸥掠过，钟塔指针正迎着晨风缓缓转动。[M28-D-AFTER-JUMP]');
        model.nextEvaluate = () => ({
          scene_end: { lo: { day: 50, minute: 540 }, hi: { day: 50, minute: 540 }, precision: 'minute' },
          scene_entities: [pidD, 'loc_starport'],
          present: [pidD],
        });
        const afterJumpOk = await engine.runOperation('normal');
        model.nextEvaluate = null;
        if (!afterJumpOk) throw new Error('Scenario D post-jump turn failed: ' + JSON.stringify(engine.lastTrace));

        const gmPacketAfterJump = model.draftContexts.slice(draftIdxBefore).join('\n');
        const fogSecretTokens = [
          '北礁雾标失灵',
          '潮汐议会紧急听证',
          '密库旧星图清点',
          '钟塔星盘齿轮重铸',
          '汐鸣钟塔重鸣复航礼',
          'SECRET_FOG_TRUTH_',
        ];
        const gmLeaks = fogSecretTokens.filter((tok) => gmPacketAfterJump.includes(tok));
        const gmLeakLines = gmPacketAfterJump
          .split('\n')
          .filter((ln) => gmLeaks.some((tok) => ln.includes(tok)))
          .slice(0, 12);

        // Check live-recall planLanes 0-leak on skipped-gap events & fog pulses!
        const recallLanes = planLanes(
          engine.current.index,
          '北礁雾标失灵 潮汐议会紧急听证 钟塔星盘齿轮重铸 东港新堤防合龙',
          [pidD],
          engine.storyNow(),
          pidD,
          { livingWorld: reducedLw },
        );
        const recallBlob = JSON.stringify(recallLanes);
        const recallLeaks = fogSecretTokens.filter((tok) => recallBlob.includes(tok));

        const graphDBlind = timelineData(engine).current;
        const sceneModelDBlind = buildSpacetimeSceneModel(graphDBlind, {
          mode: 'current',
          spoilers: false,
          temporal: engine.temporalState(),
        });
        const fogEvents = sceneModelDBlind.events.filter((e) => e.fogSkipped && !e.fogUnlocked && e.masked);
        const targetFogEv = fogEvents.find((e) => e.id === 'ev_d32_fog6') || fogEvents[Math.floor(fogEvents.length / 2)] || fogEvents[0] || null;

        mount3DGraphPanel({
          engine,
          spoilers: false,
        });

        ctxD = { engine, host, model, floorsBeforeRevealTurn, targetFogEvId: targetFogEv?.id ?? null };

        return {
          jumpTag,
          pulseActiveMaxConst: PULSE_ACTIVE_MAX,
          fogSegmentsCount: engine.temporalState()?.fogSegments?.length ?? 0,
          fogChronicleCount: reducedLw.fogChronicle?.length ?? 0,
          blindLwPulsesCount: blindLwView?.pulses?.length ?? 0,
          godLwPulsesCount: (godLwView?.pulses?.length ?? 0) + (godLwView?.archivedPulses?.length ?? 0),
          gmHasAbsenceFogRule: gmPacketAfterJump.includes('ABSENCE FOG'),
          gmLeaks,
          gmLeakLines,
          recallLeaks,
          fogMaskedEventsCount: fogEvents.length,
          allMaskedTitleCorrect: fogEvents.length > 0 && fogEvents.every((e) => e.title === '［迷雾未打听 · 已入账］'),
          targetFogEv: targetFogEv ? { id: targetFogEv.id, u: targetFogEv.u, title: targetFogEv.title, fogSegmentId: targetFogEv.fogSegmentId } : null,
        };
      }

      async function verifyScenarioDRevealAndDeleteReVeil() {
        const { engine, host, model, floorsBeforeRevealTurn, targetFogEvId } = ctxD;
        const revealedAfterClick = [...(engine.temporalState()?.fogSegments?.[0]?.revealedIds || [])];
        const graphAfterReveal = timelineData(engine).current;
        const sceneAfterReveal = buildSpacetimeSceneModel(graphAfterReveal, {
          mode: 'current',
          spoilers: false,
          temporal: engine.temporalState(),
        });
        const unlockedEv = sceneAfterReveal.events.find((e) => e.id === targetFogEvId) || null;
        const stillMaskedCount = sceneAfterReveal.events.filter((e) => e.fogSkipped && !e.fogUnlocked && e.masked).length;

        // Delete the D50 09:00 anchor floor -> manual fog reveal MUST auto-rollback & re-veil!
        const llmBefore = model.calls.length;
        while (host.chat.length > floorsBeforeRevealTurn) {
          host.removeLast();
        }
        await engine.reconcile('delete');
        const llmAfter = model.calls.length;
        activePanel?.refresh?.();

        const revealedAfterDelete = [...(engine.temporalState()?.fogSegments?.[0]?.revealedIds || [])];
        const sceneAfterDelete = buildSpacetimeSceneModel(timelineData(engine).current, {
          mode: 'current',
          spoilers: false,
          temporal: engine.temporalState(),
        });
        const reVeiledEv = sceneAfterDelete.events.find((e) => e.id === targetFogEvId) || null;

        return {
          revealedAfterClick,
          unlockedEv: unlockedEv ? { id: unlockedEv.id, fogUnlocked: Boolean(unlockedEv.fogUnlocked), masked: Boolean(unlockedEv.masked), title: unlockedEv.title } : null,
          stillMaskedCount,
          llmCallsDuringDelete: llmAfter - llmBefore,
          revealedAfterDelete,
          fogRevealManuals: (engine.campaign()?.manualRecords || []).filter((m) => m.record?.kind === 'fog_reveal').map((m) => ({ afterMessageId: m.afterMessageId, hasVar: m.afterVariantId !== undefined, ids: m.record?.temporal?.revealedIds })),
          chatIdsAfterDelete: host.chat.map((m) => m.mid),
          reVeiledEv: reVeiledEv ? { id: reVeiledEv.id, fogUnlocked: Boolean(reVeiledEv.fogUnlocked), masked: Boolean(reVeiledEv.masked), title: reVeiledEv.title } : null,
        };
      }

      async function verifyScenarioDZeroRebuildGodToggle() {
        // Prove directly on a single live Spacetime3DController that updateState({ spoilers: true })
        // toggles fog blind -> god-view with 0 geometry rebuild and strictly +0 draw calls!
        const { engine } = ctxD;
        const api = await loadSpacetime3DModule();
        const box = document.createElement('div');
        box.style.cssText = 'position:fixed;left:-2000px;top:0;width:640px;height:400px;';
        document.body.appendChild(box);
        const sceneModel = buildSpacetimeSceneModel(timelineData(engine).current, {
          mode: 'current',
          spoilers: false,
          temporal: engine.temporalState(),
        });
        const ctrl = api.mountSpacetime3D(
          box,
          sceneModel,
          {
            sliceU: 0.5,
            windowHalfSpan: 0.14,
            selectedEntityId: null,
            selectedStageIdx: 0,
            selectedEventId: null,
            autoAxisAlign: false,
            followSlice: false,
            playing: false,
            canvasTheme: 'deep',
            focusedConduitId: 'main',
            spoilers: false,
          },
          {
            onSelectEvent: () => {},
            onSelectEntity: () => {},
            onSliceChange: () => {},
          },
        );
        ctrl.renderNow();
        const dcBlind = ctrl.getStats().drawCalls;
        const canvasBefore = box.querySelector('canvas.st3d-gl-canvas');
        ctrl.updateState({ spoilers: true });
        ctrl.renderNow();
        const dcGod = ctrl.getStats().drawCalls;
        const canvasAfter = box.querySelector('canvas.st3d-gl-canvas');
        ctrl.destroy();
        box.remove();
        return {
          sameCanvasZeroRebuild: canvasBefore === canvasAfter && Boolean(canvasBefore),
          dcBlind,
          dcGod,
          dcDelta: dcGod - dcBlind,
        };
      }

      // =========================================================================================
      // SCENARIO E: 0-Noise Single-World Beginner Baseline + 8-World Full Temporal Compatibility

      async function setupScenarioEBeginnerZeroNoise() {
        destroyPanel();
        document.getElementById('canon-engine-status')?.remove();
        document.getElementById('ce-hub')?.remove();

        const pack = buildStarportPack();
        const model = new DeterministicM28Model();
        const host = new MemoryHost(model, 'm28-beginner-baseline');
        const engine = new CanonEngine(host, { taskTimeoutMs: 5000, draftTimeoutMs: 5000 });
        await engine.bind(JSON.stringify(pack), {
          startTick: tickOf(2, 9),
          originDate: { y: 2026, m: 6, d: 1 },
          mode: 'new',
        });
        await engine.setLivingWorldMode('manual');
        await engine.reconcile('m28_e_beginner');

        mountUi(engine, host, makeSettingsGetter(), () => ({ isOwner: () => true }));
        refreshUi();

        // Open #ce-hub and audit button counts
        document.querySelector('#canon-engine-top-button')?.click();
        const hub = document.querySelector('#ce-hub');
        const hubButtons = hub ? [...hub.querySelectorAll('button[data-act]')].map((b) => b.getAttribute('data-act')) : [];
        const temporalButtonsInHub = hubButtons.filter((a) => /rewind|loop|excursion|temporal/i.test(a || ''));
        const leapBtnCount = hubButtons.filter((a) => a === 'leap').length;
        if (hub?.open) hub.close();

        const statusTemporalPills = document.querySelectorAll('#canon-engine-status .ce-temporal-pill').length;

        // Open 3D view on zero-time-travel single world
        mount3DGraphPanel({ engine, spoilers: false });

        return {
          temporalStateUndefined: engine.temporalState() === undefined,
          statusTemporalPills,
          leapBtnCount,
          temporalButtonsInHub,
          hubTotalButtons: hubButtons.length,
        };
      }

      function setupScenarioEEightWorldTemporal() {
        destroyPanel();
        const packs = buildEightWorldsForM28();
        const woven8 = weaveWorldPacks(
          [
            { worldKey: 'main', isPrimary: true, pack: packs[0], label: '星汐港历', colorHex: DEFAULT_WORLD_COLORS[0] },
            { worldKey: 'chisha', isPrimary: false, pack: packs[1], label: '赤砂商盟', colorHex: DEFAULT_WORLD_COLORS[1], splitAtTick: tickOf(44, 12) },
            { worldKey: 'xingwu', isPrimary: false, pack: packs[2], label: '星雾尖塔', colorHex: DEFAULT_WORLD_COLORS[2] },
            { worldKey: 'chaoxi', isPrimary: false, pack: packs[3], label: '潮汐裂谷', colorHex: DEFAULT_WORLD_COLORS[3] },
            { worldKey: 'shuangyuan', isPrimary: false, pack: packs[4], label: '霜原议会', colorHex: DEFAULT_WORLD_COLORS[4] },
            { worldKey: 'yunjing', isPrimary: false, pack: packs[5], label: '云境钟城', colorHex: DEFAULT_WORLD_COLORS[5] },
            { worldKey: 'jinhuo', isPrimary: false, pack: packs[6], label: '烬火铸域', colorHex: DEFAULT_WORLD_COLORS[6] },
            { worldKey: 'muyu', isPrimary: false, pack: packs[7], label: '暮羽星庭', colorHex: DEFAULT_WORLD_COLORS[7] },
          ],
          [
            { id: 'lnk_chisha', kind: 'full_merge', fromWorldKey: 'main', toWorldKey: 'chisha', timing: 'present', atTick: tickOf(14, 12), omenSpanMinutes: 2 * DAY, title: '星汐与赤砂全面合流' },
            { id: 'lnk_xingwu', kind: 'bridge_portal', fromWorldKey: 'main', toWorldKey: 'xingwu', timing: 'present', atTick: tickOf(8, 10), title: '星雾跨界通道' },
            { id: 'lnk_chaoxi', kind: 'high_tier_leak', fromWorldKey: 'main', toWorldKey: 'chaoxi', timing: 'present', atTick: tickOf(9, 10), title: '潮汐裂谷高阶渗透' },
            { id: 'lnk_shuangyuan', kind: 'bridge_portal', fromWorldKey: 'main', toWorldKey: 'shuangyuan', timing: 'present', atTick: tickOf(10, 10), title: '霜原跨界通道' },
            { id: 'lnk_yunjing', kind: 'full_merge', fromWorldKey: 'main', toWorldKey: 'yunjing', timing: 'present', atTick: tickOf(16, 12), title: '云境钟城全面合流' },
            { id: 'lnk_jinhuo', kind: 'high_tier_leak', fromWorldKey: 'main', toWorldKey: 'jinhuo', timing: 'present', atTick: tickOf(11, 10), title: '烬火铸域高阶渗透' },
            { id: 'lnk_muyu', kind: 'bridge_portal', fromWorldKey: 'main', toWorldKey: 'muyu', timing: 'present', atTick: tickOf(12, 10), title: '暮羽风帆通道' },
          ],
        );
        if (!woven8.ok || !woven8.loaded || !woven8.config) {
          throw new Error('Scenario E 8-world weave failed: ' + JSON.stringify(woven8.errors));
        }

        const nowTick = tickOf(48, 10);
        const boot = buildBootstrap(woven8.loaded, tickOf(1, 8));
        const ledger = [
          ...boot.records,
          {
            recordId: 'rec_e_cat',
            seq: boot.records.length + 1,
            branchId: 'br_e',
            kind: 'event',
            storyTime: { lo: tickOf(12, 10), hi: tickOf(12, 10), precision: 'minute' },
            sourceRefs: [],
            factsSetOrUnset: [],
            eventOccurrenceIds: ['occ_e_cat'],
            visibility: { mode: 'public', knower_ids: [] },
            summary: '星汐东港灭世潮裂',
            evidenceKind: 'adjudication',
            packEventId: 'a_ev_cataclysm',
            disposition: 'occurred',
            occurrences: [{
              occurrenceId: 'occ_e_cat',
              seq: boot.records.length + 1,
              title: '星汐东港灭世潮裂',
              account: '星汐东港外海爆发灭世天灾与时空裂隙，界域震荡迅速波及诸界。',
              actors: ['p_linlan', 'p_shenhe', 'org_harbor'],
              affected: ['world_starport', 'loc_starport'],
              locations: ['loc_starport'],
              time: { lo: tickOf(12, 10), hi: tickOf(12, 10), precision: 'minute' },
              causes: [],
              outcome: [],
              packEventId: 'a_ev_cataclysm',
              visibility: { mode: 'public', knower_ids: [] },
              origin: 'gm',
              recordId: 'rec_e_cat',
            }],
          },
        ];
        const state8 = reduce(woven8.loaded, ledger);
        const ripples8 = propagateCrossWorldRipples(woven8.loaded, state8, woven8.config, nowTick, {
          includePendingInFlight: true,
          maxRipples: 16,
        });

        // Full M28 TemporalState combined with 8 worlds + ripples: ghost α + 3-person team corridor + 5 trial stubs + future fog!
        const temporalAll = {
          epoch: 6,
          lastResetTick: tickOf(14, 10),
          lastResetSeq: 12,
          saveAnchor: {
            id: 'anc_e_20',
            worldKey: 'main',
            tick: tickOf(20, 9),
            label: '钟塔安全点',
            anchorMessageId: null,
            travelerEntityIds: ['p_linlan'],
            setAtSeq: 8,
          },
          activeExcursion: null,
          ghostConduits: [
            {
              id: 'ghost_e_alpha',
              kind: 'ghost',
              worldKey: 'main',
              label: 'α 废弃旧线（D14→D38）',
              forkTick: tickOf(14, 10),
              endTick: tickOf(38, 16),
              travelerEntityIds: ['p_linlan', 'p_shenhe', 'p_qiaomu'],
              summary: '三人小队自第 38 天携信物回溯至第 14 天。',
              events: [
                { id: 'ge_e_1', title: '旧线东港封港潮灾', tick: tickOf(26, 14), summary: '废弃旧线的封港潮灾。', participants: ['p_linlan', 'p_qiaomu'], worldKey: 'main' },
                { id: 'ge_e_2', title: '旧线三信物合契', tick: tickOf(38, 16), summary: '三人启动回溯光廊。', participants: ['p_linlan', 'p_shenhe', 'p_qiaomu'], worldKey: 'main' },
              ],
            },
          ],
          trialStubs: [22, 24, 25, 26, 27].map((d, i) => ({
            id: 'trial_e_' + (i + 1),
            worldKey: 'main',
            anchorId: 'anc_e_20',
            attemptNo: i + 1,
            anchorTick: tickOf(20, 9),
            endTick: tickOf(d, 14),
            cause: '第 ' + (i + 1) + ' 周目钟塔试错失利',
            intelGained: '第 ' + (i + 1) + ' 条钟塔破局情报',
            travelerEntityIds: ['p_linlan'],
            events: [{ id: 'te_e_' + (i + 1), title: '试错推进至 D' + d, tick: tickOf(d, 14), summary: '试错推进。', worldKey: 'main' }],
          })),
          transitCorridors: [
            {
              id: 'corr_e_team',
              kind: 'rewind',
              worldKey: 'main',
              fromTick: tickOf(38, 16),
              toTick: tickOf(14, 10),
              fromConduitId: 'ghost_e_alpha',
              toConduitId: 'main',
              travelerEntityIds: ['p_linlan', 'p_shenhe', 'p_qiaomu'],
              label: '三人团队回溯光廊',
            },
          ],
          fogSegments: [
            {
              id: 'fog_e_seg',
              worldKey: 'main',
              fromTick: tickOf(30, 8),
              toTick: tickOf(48, 8),
              travelerEntityIds: ['p_linlan'],
              summary: '跨越未来 18 天迷雾段',
              revealedIds: [],
              allRevealed: false,
            },
          ],
          travelerOverlays: new Map(),
          privateMemories: [],
        };

        const origin8 = parseOriginLabel(woven8.loaded.pack.calendar?.origin_label) || { y: 2026, m: 6, d: 1 };
        const graph8 = packGraph(woven8.loaded, origin8);
        graph8.nowTick = nowTick;

        const sceneModel8 = buildSpacetimeSceneModel(graph8, {
          mode: 'current',
          spoilers: false,
          convergence: woven8.config,
          ripples: ripples8,
          temporal: temporalAll,
        });

        mount3DGraphPanel({
          customGraph: graph8,
          convergence: woven8.config,
          ripples: ripples8,
          temporal: temporalAll,
          spoilers: false,
        });
        ctxE = { sceneModel8 };

        return {
          worldCount: woven8.config.worlds.length,
          conduitCount: sceneModel8.conduits.length,
          rippleArcsCount: sceneModel8.rippleArcs?.length ?? 0,
          trialStubsCount: sceneModel8.trialStubs?.length ?? 0,
          fogSegmentsCount: sceneModel8.fogSegments?.length ?? 0,
          corridorsCount: sceneModel8.transitCorridors?.length ?? 0,
          hasTemporalBranches: Boolean(sceneModel8.hasTemporalBranches),
        };
      }

      window.__M28 = {
        setupScenarioA,
        openScenarioALeapDialog,
        verifyScenarioAPostRewindAndPlanMinds,
        runScenarioADeleteFloorRollback,
        runScenarioB,
        setupScenarioC,
        setupScenarioD,
        verifyScenarioDRevealAndDeleteReVeil,
        verifyScenarioDZeroRebuildGodToggle,
        setupScenarioEBeginnerZeroNoise,
        setupScenarioEEightWorldTemporal,
        setTheme(theme) {
          document.documentElement.dataset.ceTheme = theme;
          document.documentElement.dataset.theme = theme;
          document.body.dataset.ceTheme = theme;
        },
        getStats() {
          const sh = document.querySelector('.st3d-shell');
          return sh && typeof sh.__st3dStats === 'function' ? sh.__st3dStats() : null;
        },
        setSliderU(u) {
          const sl = document.querySelector('.st3d-slider');
          if (!sl) return false;
          sl.value = String(Math.round(u * 1000));
          sl.dispatchEvent(new Event('input', { bubbles: true }));
          return true;
        },
        getHudTexts() {
          return Array.isArray(window.__M28_HUD_TEXTS) ? [...window.__M28_HUD_TEXTS] : [];
        },
        clearHudTexts() {
          window.__M28_HUD_TEXTS = [];
        },
      };
    `,
    resolveDir: PLUGIN_ROOT,
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  write: false,
  plugins: [
    {
      name: 'external-canon-core',
      setup(b) {
        b.onResolve({ filter: /(?:^|\/)core(?:\/index)?$/ }, () => ({
          path: '/canon-core.mjs',
          external: true,
        }));
      },
    },
  ],
});

const HARNESS_JS = harnessBuild.outputFiles[0].text;

const INDEX_HTML = `<!doctype html>
<html lang="zh-CN" data-ce-theme="dark" data-theme="dark">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>WorldLoom M28 Temporal Navigation & Time-Travel E2E</title>
  <link rel="stylesheet" href="/style.css" />
  <style>
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      background: #0f1320;
      color: #eef2ff;
      font-family: system-ui, "Microsoft YaHei", sans-serif;
    }
    html[data-ce-theme="light"], html[data-ce-theme="light"] body {
      background: #f4f6fa;
      color: #181c26;
    }
    main#sheld {
      width: min(860px, calc(100vw - 24px));
      margin: 14px auto 0;
    }
    #send_form {
      padding: 8px;
      border: 1px solid #2b3344;
      border-radius: 10px;
      background: #1a202c;
    }
    #send_textarea {
      width: 100%;
      min-height: 48px;
      box-sizing: border-box;
      border-radius: 8px;
      border: 1px solid #384155;
      background: #12161f;
      color: #f4f5fa;
      padding: 8px;
    }
  </style>
  <script>
    window.__M28_HUD_TEXTS = [];
    (function installHudObserver() {
      const origFillText = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
        try {
          if (this && this.canvas && this.canvas.classList && this.canvas.classList.contains('st3d-hud-canvas')) {
            const s = String(text ?? '');
            if (s) {
              if (window.__M28_HUD_TEXTS.length > 260) window.__M28_HUD_TEXTS.splice(0, 120);
              window.__M28_HUD_TEXTS.push(s);
            }
          }
        } catch {}
        return origFillText.apply(this, arguments);
      };
    })();
    window.SillyTavern = {
      getContext() {
        return {
          currentUser: { handle: 'm28-e2e-user' },
          accountsEnabled: false,
          chatMetadata: {},
          chat: [],
          characters: [{ name: '星汐东港', avatar: 'starport.png', data: { extensions: { world: '' } } }],
          characterId: 0,
          extensionSettings: { canonEngine: { library: [], uiLang: 'zh', livingWorldMode: 'manual' } },
          saveSettingsDebounced() {},
          getRequestHeaders() { return {}; },
          ConnectionManagerRequestService: { getSupportedProfiles: () => [] },
        };
      },
    };
  </script>
</head>
<body>
  <main id="sheld">
    <div id="send_form">
      <textarea id="send_textarea" placeholder="输入消息…"></textarea>
    </div>
  </main>
  <div id="extensions_settings"></div>
  <script type="module" src="/harness.js"></script>
</body>
</html>`;

let spacetime3dRequests = 0;
let canonCoreRequests = 0;

const server = createServer((req, res) => {
  const path = (req.url || '/').split('?')[0];
  if (path === '/' || path === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(INDEX_HTML);
    return;
  }
  if (path === '/style.css') {
    res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' });
    res.end(STYLE_CSS);
    return;
  }
  if (path === '/canon-core.mjs') {
    canonCoreRequests++;
    res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
    res.end(CANON_CORE_JS);
    return;
  }
  if (path === '/harness.js') {
    res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
    res.end(HARNESS_JS);
    return;
  }
  if (path === '/spacetime-3d.mjs') {
    spacetime3dRequests++;
    res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
    res.end(SPACETIME_3D_JS);
    return;
  }
  res.writeHead(404);
  res.end('Not found');
});

await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}/`;

const browser = await chromium.launch({
  headless: true,
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--no-sandbox',
  ],
});

const consoleErrors = [];
const pageErrors = [];
const shotsTaken = [];

async function takeShot(page, filename) {
  if (!SHOTS_DIR) return;
  const fullPath = resolve(SHOTS_DIR, filename);
  await page.screenshot({ path: fullPath });
  shotsTaken.push(fullPath);
}

function checkZeroHudOverlap(boxes, label) {
  assert.ok(Array.isArray(boxes), `${label}: expected hudBoxes array in stats`);
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      const hit = !(a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0);
      assert.equal(hit, false, `${label}: HUD boxes #${i} and #${j} overlap! a=${JSON.stringify(a)}, b=${JSON.stringify(b)}`);
    }
  }
}

async function wait3DReady(page) {
  await page.waitForSelector('#canon-graph-panel', { timeout: 6000 });
  await page.click('#canon-graph-panel [data-act="map"]');
  await page.waitForSelector('.st3d-gl-canvas', { timeout: 12000 });
  await page.waitForFunction(() => {
    const s = window.__M28.getStats();
    return Boolean(s && s.webglAvailable && s.renderCount >= 1);
  }, undefined, { timeout: 10000 });
  await page.waitForTimeout(350);
}

async function frameOrbit(page, { wheelSteps = 5, wheelDelta = 135, dragDx = -95, dragDy = 26 } = {}) {
  const glBox = await page.locator('.st3d-gl-canvas').boundingBox();
  assert.ok(glBox && glBox.width > 240 && glBox.height > 180, '3D WebGL canvas must have valid viewport box');
  await page.mouse.move(glBox.x + glBox.width * 0.5, glBox.y + glBox.height * 0.5);
  for (let i = 0; i < wheelSteps; i++) {
    await page.mouse.wheel(0, wheelDelta);
    await page.waitForTimeout(20);
  }
  await page.mouse.down();
  await page.mouse.move(glBox.x + glBox.width * 0.5 + dragDx, glBox.y + glBox.height * 0.5 + dragDy, { steps: 10 });
  await page.mouse.up();
  await page.mouse.move(glBox.x + 12, glBox.y + 12);
  await page.waitForTimeout(420);
}

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(String(err)));

  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  assert.equal(canonCoreRequests, 1, 'Built dist/canon-core.mjs must be loaded once by harness');

  // ============================================================================================
  // SCENARIO A: 3-Person Team Fork & Ghost Rewind (D38 -> D14) + 3-Tab Dialog + Rollback
  // ============================================================================================

  const preA = await page.evaluate(() => window.__M28.setupScenarioA());
  assert.equal(Math.floor(preA.clockTick / 1440), 38, 'Pre-rewind clock must be at D38');
  assert.equal(preA.sealedBefore, true, 'D26 fact loc_starport.sealed must be true before rewind');
  assert.equal(preA.grudgesBefore, 1, 'D26 native NPC grudge must exist before rewind');
  assert.equal(preA.d26SettledBefore, true, 'D26 canon event must be settled before rewind');

  // Open upgraded 3-tab spacetime dialog at 1280x800 dark, select D14 milestone & 3 travelers -> capture Shot 06!
  await page.evaluate(() => window.__M28.openScenarioALeapDialog());
  await page.waitForSelector('.m28-leap-tabs', { timeout: 5000 });
  const dialogCheck = await page.evaluate((playerId) => {
    const tabs = [...document.querySelectorAll('[data-m28-tab]')].map((b) => ({
      tab: b.dataset.m28Tab,
      active: b.classList.contains('is-active'),
      text: (b.textContent || '').trim(),
    }));
    // Pick D14 milestone chip (or enter D14 10:00)
    const chips = [...document.querySelectorAll('.m28-milestone-chip')];
    const d14Chip = chips.find((c) => Number(c.dataset.milestoneTick) === 14 * 1440 + 600);
    if (d14Chip) {
      d14Chip.click();
    } else {
      const inp = document.querySelector('.m28-rewind-to');
      if (inp) {
        inp.value = '2026-06-15 10:00';
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
    // Check all 3 travelers: playerId (陆沉), p_linlan (林岚), p_shenhe (沈禾); leave native NPC p_qiaomu UNCHECKED!
    const teamIds = new Set([playerId, 'p_linlan', 'p_shenhe']);
    for (const cb of document.querySelectorAll('.m28-traveler-cb[data-traveler-cb="rewind"]')) {
      const want = teamIds.has(cb.value);
      if (cb.checked !== want) {
        cb.checked = want;
        cb.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
    const sumInp = document.querySelector('.m28-rewind-summary');
    if (sumInp) sumInp.value = '携星晷怀表与三枚信物自第 38 天回溯至第 14 天，改写东港封港潮灾';
    return {
      tabs,
      badge: (document.querySelector('[data-traveler-badge="rewind"]')?.textContent || '').trim(),
      rewindOkDisabled: Boolean(document.querySelector('.m28-rewind-ok')?.disabled),
      rewindToVal: document.querySelector('.m28-rewind-to')?.value || '',
      checkedIds: [...document.querySelectorAll('.m28-traveler-cb[data-traveler-cb="rewind"]:checked')].map((c) => c.value),
    };
  }, preA.playerId);
  await page.waitForTimeout(180);
  assert.equal(dialogCheck.tabs.length, 3, 'Upgraded spacetime dialog must render 3 tabs');
  assert.deepEqual(dialogCheck.tabs.map((t) => t.tab), ['future', 'rewind', 'loop'], '3 tabs must be future/rewind/loop');
  assert.ok(dialogCheck.badge.includes('3 人'), `Expected 3-person team badge, got "${dialogCheck.badge}"`);
  assert.equal(dialogCheck.rewindOkDisabled, false, 'Rewind submit button must be enabled for valid past target');
  assert.equal(dialogCheck.checkedIds.length, 3, `Expected 3 checked travelers, got ${JSON.stringify(dialogCheck.checkedIds)}`);

  // Shot 06: 06-leap-3tab-dialog-dark-1280.png
  await takeShot(page, '06-leap-3tab-dialog-dark-1280.png');

  // Execute real 3-person rewind via the dialog submit button!
  await page.click('.m28-rewind-ok');
  await page.waitForFunction(() => !document.querySelector('.m28-leap-tabs'), undefined, { timeout: 6000 });
  await page.waitForTimeout(160);

  // Switch viewport to 1440x900 dark for 3D verification & Shot 01
  await page.setViewportSize({ width: 1440, height: 900 });
  const postA = await page.evaluate(() => window.__M28.verifyScenarioAPostRewindAndPlanMinds());

  assert.equal(postA.clockDay, 14, `Active WorldState clock must reset to D14, got D${postA.clockDay}`);
  assert.equal(postA.sealedAfterRewind, false, 'D26 fact loc_starport.sealed must have 0 residual after rewind');
  assert.equal(postA.grudgesAfterRewind, 0, 'D26 grudge must have 0 residual after rewind');
  assert.equal(postA.d26SettledAfterRewind, false, 'D26 settled disposition must have 0 residual after rewind');
  assert.equal(postA.nativeSlice.isTimeTraveler, false, 'Native NPC 乔木 must NOT be marked as time traveler');
  assert.equal(postA.nativeSlice.carriedItemsCount, 0, 'Native NPC 乔木 must have 0 carried items');
  assert.equal(postA.nativeSlice.carriedMemoriesCount, 0, 'Native NPC 乔木 must have 0 carried memories');
  assert.equal(postA.travelerSlices.length, 3, 'Must verify all 3 travelers');
  for (const ts of postA.travelerSlices) {
    assert.equal(ts.isTimeTraveler, true, `Traveler ${ts.id} must have isTimeTraveler=true`);
    assert.equal(ts.carriedFromDay, 38, `Traveler ${ts.id} carriedFromDay must be D38, got D${ts.carriedFromDay}`);
    assert.ok(ts.carriedMemoriesCount >= 1, `Traveler ${ts.id} must retain D38 carried memories`);
    assert.ok(ts.carriedItems.length >= 1, `Traveler ${ts.id} must retain D38 carried item, got ${JSON.stringify(ts.carriedItems)}`);
  }
  assert.ok(postA.planMindsCalledCount >= 1, 'planMinds must execute for native NPC 乔木');
  assert.ok(postA.planMindsTargetIds.includes('p_qiaomu'), `planMinds must target native NPC p_qiaomu, got ${JSON.stringify(postA.planMindsTargetIds)}`);
  assert.deepEqual(postA.planMindsLeaks, [], `planMinds context MUST have 0 leak of traveler memories/items! Found: ${JSON.stringify(postA.planMindsLeaks)}`);
  assert.equal(postA.gmContextHasTravelerMemory, true, 'GM draft context must include TRAVELER PRIVATE MEMORY for authorized travelers');
  assert.ok(postA.ghostConduitId, 'SceneModel must contain silver-violet ghost conduit α');
  assert.ok(postA.teamCorridor && postA.teamCorridor.isTeam && postA.teamCorridor.travelerCount === 3, `Expected 3-person team transit corridor, got ${JSON.stringify(postA.teamCorridor)}`);
  assert.ok(postA.discIsolationCheck && postA.discIsolationCheck.allOnAlpha && postA.discIsolationCheck.mainOnAlphaCount === 0, `2D disc must isolate α branch strictly, got ${JSON.stringify(postA.discIsolationCheck)}`);

  await wait3DReady(page);
  await frameOrbit(page, { wheelSteps: 4, wheelDelta: 130, dragDx: -86, dragDy: 24 });
  const statsA = await page.evaluate(() => window.__M28.getStats());
  assert.ok(statsA.drawCalls > 0 && statsA.drawCalls <= 17, `Scenario A ghost + 3-person corridor draw calls must be <= 17, got ${statsA.drawCalls}`);
  checkZeroHudOverlap(statsA.hudBoxes, 'Scenario A rewind ghost + team corridor');
  // Verify 3D backtrack clarity landmarks: Future end-cap on main timeline + ghost origin landmark + main fork landing landmark
  const labelsA = Array.isArray(statsA.hudLabels) ? statsA.hudLabels : [];
  const futureLabelBefore = labelsA.find((l) => l.text.includes('未来 ▶'));
  const ghostOriginLabelBefore = labelsA.find((l) => l.text.includes('旧线出发点') && l.text.includes('已封存'));
  const forkLandingLabelBefore = labelsA.find((l) => l.text.includes('★ 新线重启落点'));
  assert.ok(futureLabelBefore, `Scenario A 3D HUD must display 未来 ▶ on main timeline, got ${JSON.stringify(labelsA.map((l) => l.text))}`);
  assert.ok(ghostOriginLabelBefore, `Scenario A 3D HUD must display 旧线出发点 · <日期>（已封存）, got ${JSON.stringify(labelsA.map((l) => l.text))}`);
  assert.ok(forkLandingLabelBefore, `Scenario A 3D HUD must display ★ 新线重启落点 · <日期>, got ${JSON.stringify(labelsA.map((l) => l.text))}`);

  // Shot 01: 01-rewind-ghost-team-corridor-dark-1440.png
  await takeShot(page, '01-rewind-ghost-team-corridor-dark-1440.png');

  // Click ghost conduit α pill -> verify focus switches to α, drawer lists travelers,
  // AND 未来 ▶ strictly stays pinned on active main timeline (NEVER drifts onto ghost tip!)
  await page.click(`[data-st3d-temporal-conduit="${postA.ghostConduitId}"]`);
  await page.waitForSelector('.st3d-temporal-card.is-ghost', { timeout: 5000 });
  await page.waitForTimeout(320);
  const ghostDrawerA = await page.evaluate(() => ({
    cardText: (document.querySelector('.st3d-temporal-card.is-ghost')?.innerText || '').trim(),
    discSub: (document.querySelector('[data-st3d-disc-sub]')?.textContent || '').trim(),
    stats: window.__M28.getStats(),
  }));
  assert.ok(ghostDrawerA.cardText.includes('陆沉') && ghostDrawerA.cardText.includes('林岚') && ghostDrawerA.cardText.includes('沈禾'), `Ghost drawer must list all 3 travelers, got: ${ghostDrawerA.cardText}`);
  assert.ok(ghostDrawerA.cardText.includes('其余本土人物毫不知情'), `Ghost drawer must state native 0-awareness, got: ${ghostDrawerA.cardText}`);
  checkZeroHudOverlap(ghostDrawerA.stats.hudBoxes, 'Scenario A ghost-focused view');
  const labelsAGhost = Array.isArray(ghostDrawerA.stats.hudLabels) ? ghostDrawerA.stats.hudLabels : [];
  const futureLabelFocused = labelsAGhost.find((l) => l.text.includes('未来 ▶'));
  const ghostOriginFocused = labelsAGhost.find((l) => l.text.includes('旧线出发点') && l.text.includes('已封存'));
  assert.ok(futureLabelFocused, `Focused ghost view MUST keep 未来 ▶ anchored on main timeline, got ${JSON.stringify(labelsAGhost.map((l) => l.text))}`);
  assert.ok(ghostOriginFocused, `Focused ghost view MUST keep 旧线出发点（已封存） at ghost tip, got ${JSON.stringify(labelsAGhost.map((l) => l.text))}`);
  // Ensure 未来 ▶ box stays distinct from ghost tip box (not drifting onto the ghost branch tip!)
  const distFutureToGhost = Math.hypot(
    (futureLabelFocused.box.x0 + futureLabelFocused.box.x1) * 0.5 - (ghostOriginFocused.box.x0 + ghostOriginFocused.box.x1) * 0.5,
    (futureLabelFocused.box.y0 + futureLabelFocused.box.y1) * 0.5 - (ghostOriginFocused.box.y0 + ghostOriginFocused.box.y1) * 0.5,
  );
  assert.ok(distFutureToGhost > 30, `未来 ▶ must remain cleanly separated from ghost tip 旧线出发点 (dist=${distFutureToGhost.toFixed(1)}px)`);

  // Shot 01b: 01b-rewind-ghost-focused-landmarks-dark-1440.png
  await takeShot(page, '01b-rewind-ghost-focused-landmarks-dark-1440.png');

  // Delete-floor atomic rollback -> 100% restore to D38!
  const rollbackA = await page.evaluate(() => window.__M28.runScenarioADeleteFloorRollback());
  assert.equal(rollbackA.replayIssue, null, `Scenario A delete-floor rollback must have null issue, got ${JSON.stringify(rollbackA.replayIssue)}`);
  assert.equal(rollbackA.llmCallsDuringRollback, 0, 'Delete-floor rollback must invoke 0 LLM calls');
  assert.equal(rollbackA.clockDay, 38, `Rollback must restore clock to D38, got D${rollbackA.clockDay}`);
  assert.equal(rollbackA.sealedRestored, true, 'Rollback must restore D26 fact loc_starport.sealed = true');
  assert.equal(rollbackA.grudgesRestored, 1, 'Rollback must restore D26 grudge');
  assert.equal(rollbackA.d26SettledRestored, true, 'Rollback must restore D26 settled disposition');
  assert.equal(rollbackA.temporalEmpty, true, 'Rollback must cleanly clear temporal state');

  // Verify upgraded Death Loop tab at D38:
  // 1) Clicking 📌 设为此刻 pins D38 -> triggers anti-deadlock warning & disables ↻ 触发死亡回归!
  // 2) Picking earlier historical milestone D14 + saving -> clears deadlock warning & enables ↻ 触发死亡回归!
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.evaluate(() => window.__M28.openScenarioALeapDialog('loop'));
  await page.waitForSelector('.m28-leap-tabs', { timeout: 5000 });
  await page.waitForSelector('[data-m28-act="set-anchor-now"]', { timeout: 5000 });
  await page.click('[data-m28-act="set-anchor-now"]');
  await page.waitForTimeout(220);

  const deadlockState = await page.evaluate(() => {
    const warn = document.querySelector('.m28-loop-deadlock-warn');
    const loopBtn = document.querySelector('.m28-loop-ok');
    const chips = [...document.querySelectorAll('.m28-loop-milestone-chip')].map((c) => ({
      tick: Number(c.dataset.loopMilestoneTick || NaN),
      text: (c.textContent || '').trim(),
    }));
    const anchorTimeVal = document.querySelector('.m28-anchor-time')?.value || '';
    const statusText = (document.querySelector('.m28-anchor-status')?.textContent || '').trim();
    return {
      warnVisible: Boolean(warn && !warn.hidden && warn.offsetHeight > 0),
      warnText: (warn?.textContent || '').trim(),
      loopDisabled: Boolean(loopBtn?.disabled),
      chips,
      anchorTimeVal,
      statusText,
      docScrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
    };
  });
  assert.equal(deadlockState.warnVisible, true, 'Pinning current clock as save anchor MUST display .m28-loop-deadlock-warn');
  assert.ok(deadlockState.warnText.includes('就是此刻'), `Deadlock warning must explain anchor === now in plain Chinese, got "${deadlockState.warnText}"`);
  assert.equal(deadlockState.loopDisabled, true, 'When saveAnchor.tick >= now, ↻ 触发死亡回归 button MUST be disabled');
  assert.ok(deadlockState.chips.length >= 2, `Death Loop tab must display historical milestone quick-pick chips, got ${JSON.stringify(deadlockState.chips)}`);
  assert.ok(deadlockState.docScrollW <= deadlockState.innerW + 1, 'Death Loop dialog at 1280x800 must have 0 horizontal overflow');

  // Shot 06b: 06b-deathloop-deadlock-and-milestones-dark-1280.png
  await takeShot(page, '06b-deathloop-deadlock-and-milestones-dark-1280.png');

  // Click earlier D14 milestone chip & save historical anchor -> deadlock clears, trigger enables!
  await page.evaluate(() => {
    const chips = [...document.querySelectorAll('.m28-loop-milestone-chip')];
    const earlier = chips.find((c) => Number(c.dataset.loopMilestoneTick) === 14 * 1440 + 600) || chips[chips.length - 1];
    if (earlier) earlier.click();
  });
  await page.waitForTimeout(120);
  await page.click('[data-m28-act="set-anchor"]');
  await page.waitForTimeout(240);
  const unlockedLoopState = await page.evaluate(() => {
    const warn = document.querySelector('.m28-loop-deadlock-warn');
    const loopBtn = document.querySelector('.m28-loop-ok');
    return {
      warnHidden: !warn || warn.hidden,
      loopDisabled: Boolean(loopBtn?.disabled),
      anchorTimeVal: document.querySelector('.m28-anchor-time')?.value || '',
      statusText: (document.querySelector('.m28-anchor-status')?.textContent || '').trim(),
    };
  });
  assert.equal(unlockedLoopState.warnHidden, true, 'Saving earlier historical anchor MUST dismiss deadlock warning');
  assert.equal(unlockedLoopState.loopDisabled, false, 'Saving earlier historical anchor MUST enable ↻ 触发死亡回归 button');
  assert.ok(unlockedLoopState.statusText.includes('2026-06-15'), `Saved anchor status must reflect D14 (2026-06-15), got "${unlockedLoopState.statusText}"`);
  await page.click('.m28-loop-ok');
  await page.waitForFunction(() => !document.querySelector('.m28-leap-tabs'), undefined, { timeout: 6000 });
  await page.setViewportSize({ width: 1440, height: 900 });

  // ============================================================================================
  // SCENARIO B: Past Excursion Dual-Bounded Branch
  // ============================================================================================

  const resB = await page.evaluate(() => window.__M28.runScenarioB());
  assert.equal(resB.sceneFrameDuring, resB.sceneFrameBefore, 'Entering past excursion must NOT touch state.sceneFrame');
  assert.equal(resB.sceneFrameAfter, resB.sceneFrameBefore, 'Exiting past excursion must NOT touch state.sceneFrame');
  assert.equal(resB.activeExcursionDuring, true, 'activeExcursion must be active during past excursion');
  assert.equal(resB.activeExcursionAfter, false, 'activeExcursion must clear after exiting excursion');
  assert.equal(resB.storyNowBeforeDay, 31, 'Before excursion, Horae/cardDate advances storyNow to D31');
  assert.equal(resB.storyNowDuringDay, 30, 'During excursion, inOtherFrame() MUST suspend Horae/cardDate');
  assert.equal(resB.lwCallsDuringExcursion, 0, 'During excursion, inOtherFrame() MUST suspend Living World auto-ticks');
  assert.equal(resB.returnClockDay, 30, 'Exiting excursion must return cleanly to D30 main trunk');
  assert.ok(resB.excConduit && resB.excConduit.hasForkFrom && resB.excConduit.hasMergeTo, `Excursion conduit must be dual-bounded (forkFrom + mergeTo), got ${JSON.stringify(resB.excConduit)}`);
  assert.equal(resB.activeInsideId, resB.excConduit.id, 'Inside excursion span, activeConduitAtU must resolve to excursion conduit');
  assert.equal(resB.activeOutsideId, 'main', 'Outside excursion span, activeConduitAtU must auto-fallback to main trunk');

  await wait3DReady(page);
  const statsB = await page.evaluate(() => window.__M28.getStats());
  assert.ok(statsB.drawCalls > 0 && statsB.drawCalls <= 17, `Scenario B excursion 3D draw calls must be <= 17, got ${statsB.drawCalls}`);

  // ============================================================================================
  // SCENARIO C: Death Loop — 5 Progressive Trial Stubs + Auto-Collapse / Expand + gate.ts
  // ============================================================================================

  await page.evaluate(() => window.__M28.clearHudTexts());
  const resC = await page.evaluate(() => window.__M28.setupScenarioC());
  assert.equal(resC.anchorDay, 20, 'Save anchor must be set at D20');
  assert.equal(resC.trialStubsCount, 5, 'Must archive strictly 5 trial stubs');
  assert.equal(resC.privateMemoriesCount, 5, 'Private ledger must accumulate all 5 intel memories');
  assert.deepEqual(resC.trialEndDays, [22, 24, 25, 26, 27], `Trial stubs must advance progressively D22->D27, got ${JSON.stringify(resC.trialEndDays)}`);
  for (const ck of resC.perLoopChecks) {
    assert.equal(ck.resetClockDay, 20, `Loop #${ck.attemptNo} must reset clock to D20`);
    assert.equal(ck.sealedResetFalse, true, `Loop #${ck.attemptNo} must reset world facts cleanly`);
    assert.equal(ck.nativeZeroAware, true, `Loop #${ck.attemptNo} native NPC must have 0 awareness`);
  }
  assert.equal(resC.gatePassOk, true, `gate.ts must accept valid traveler prior_timeline_memory claim | trace=${JSON.stringify(resC.gatePassTrace)}`);
  assert.equal(resC.gatePassAttempts, 1, 'Valid prior-loop recall must pass on attempt 1 without repair');
  assert.equal(resC.gateLeakFixedOk, true, 'Turn must recover after redline loop_leak repair');
  assert.equal(resC.gateLeakAttemptsCount, 2, `gate.ts MUST redline-block native loop_leak on attempt 1 (expected 2 attempts, got ${resC.gateLeakAttemptsCount}) | leakTrace=${JSON.stringify(resC.gateLeakTrace)}`);
  assert.ok(resC.gateLeakAttempt1Violations.length >= 1, 'Attempt 1 loop_leak must record blocking violation');

  await wait3DReady(page);
  if (resC.anchorU !== null) {
    await page.evaluate((u) => window.__M28.setSliderU(u), resC.anchorU);
    await page.waitForTimeout(300);
  }
  await frameOrbit(page, { wheelSteps: 3, wheelDelta: 120, dragDx: -84, dragDy: 24 });

  // Verify default AUTO-COLLAPSED state for 5 trial stubs (>= 4) + save-anchor badge!
  const collapsedC = await page.evaluate(() => ({
    toggleExpanded: document.querySelector('[data-st3d-act="toggle-trial-stubs"]')?.getAttribute('aria-expanded'),
    toggleText: (document.querySelector('[data-st3d-act="toggle-trial-stubs"]')?.textContent || '').trim(),
    hiddenStubPills: [...document.querySelectorAll('[data-st3d-trial-stub]')].filter((b) => b.hidden).length,
    totalStubPills: document.querySelectorAll('[data-st3d-trial-stub]').length,
    hudTexts: window.__M28.getHudTexts(),
    stats: window.__M28.getStats(),
  }));
  assert.equal(collapsedC.toggleExpanded, 'false', '5 trial stubs MUST auto-collapse by default (aria-expanded=false)');
  assert.equal(collapsedC.totalStubPills, 5, '5 trial stub pills must exist');
  assert.equal(collapsedC.hiddenStubPills, 5, 'All 5 trial stub pills must be hidden while collapsed');
  assert.ok(collapsedC.hudTexts.some((txt) => txt.includes('×5 次回归')), `HUD must render collapsed ★ ×5 次回归 badge, got ${JSON.stringify(collapsedC.hudTexts.slice(-20))}`);
  assert.ok(collapsedC.stats.drawCalls > 0 && collapsedC.stats.drawCalls <= 17, `Collapsed death-loop draw calls must be <= 17, got ${collapsedC.stats.drawCalls}`);
  checkZeroHudOverlap(collapsedC.stats.hudBoxes, 'Scenario C collapsed 5 stubs');

  // Shot 02b: 02b-deathloop-5stubs-collapsed-dark-1440.png
  await takeShot(page, '02b-deathloop-5stubs-collapsed-dark-1440.png');

  // Click expand toggle -> all 5 progressive stubs + 5 X markers + 5 return lines appear; select #2 stub!
  await page.click('[data-st3d-act="toggle-trial-stubs"]');
  await page.waitForTimeout(260);
  assert.ok(resC.stub2Id, 'Trial stub #2 id must exist');
  await page.click(`[data-st3d-trial-stub="${resC.stub2Id}"]`);
  await page.waitForSelector('.st3d-temporal-card.is-trial', { timeout: 5000 });
  await page.waitForTimeout(300);
  await frameOrbit(page, { wheelSteps: 3, wheelDelta: 120, dragDx: -96, dragDy: 28 });

  const expandedC = await page.evaluate(() => ({
    toggleExpanded: document.querySelector('[data-st3d-act="toggle-trial-stubs"]')?.getAttribute('aria-expanded'),
    visibleStubPills: [...document.querySelectorAll('[data-st3d-trial-stub]')].filter((b) => !b.hidden).length,
    drawerText: (document.querySelector('.st3d-temporal-card.is-trial')?.innerText || '').trim(),
    stats: window.__M28.getStats(),
  }));
  assert.equal(expandedC.toggleExpanded, 'true', 'Trial stubs must expand after clicking toggle');
  assert.equal(expandedC.visibleStubPills, 5, 'All 5 trial stub pills must be visible when expanded');
  assert.ok(expandedC.drawerText.includes('第 2 次回归'), `Drawer must show #2 loop title, got: ${expandedC.drawerText}`);
  assert.ok(expandedC.drawerText.includes('地窖毒雾窒息身亡'), `Drawer must show #2 death cause, got: ${expandedC.drawerText}`);
  assert.ok(expandedC.drawerText.includes('地窖通风阀藏在壁炉左侧铁环后'), `Drawer must show #2 intel gained, got: ${expandedC.drawerText}`);
  assert.ok(expandedC.stats.drawCalls > 0 && expandedC.stats.drawCalls <= 17, `Expanded 5-stub draw calls must be <= 17, got ${expandedC.stats.drawCalls}`);
  checkZeroHudOverlap(expandedC.stats.hudBoxes, 'Scenario C expanded 5 stubs + #2 selected');

  // Shot 02a: 02a-deathloop-5stubs-expanded-dark-1440.png
  await takeShot(page, '02a-deathloop-5stubs-expanded-dark-1440.png');

  // ============================================================================================
  // SCENARIO D: Future Absence Jump (D10 -> D50) + 8+ Fog Pulses + Blind Fog vs God-View
  // ============================================================================================

  await page.evaluate(() => window.__M28.clearHudTexts());
  const resD = await page.evaluate(() => window.__M28.setupScenarioD());
  assert.equal(resD.pulseActiveMaxConst, 5, 'PULSE_ACTIVE_MAX constant must remain 5');
  assert.equal(resD.fogSegmentsCount, 1, 'D10->D50 absence jump must create 1 fog segment');
  assert.ok(resD.fogChronicleCount >= 8, `Skipped-interval fog pulses MUST be exempt from PULSE_ACTIVE_MAX=5 pruning (expected >= 8, got ${resD.fogChronicleCount})`);
  assert.equal(resD.blindLwPulsesCount, 0, 'Blind Living World view must hide all unrevealed fog pulses');
  assert.ok(resD.godLwPulsesCount >= 8, `God-view Living World must expose all 8+ recorded fog pulses, got ${resD.godLwPulsesCount}`);
  assert.equal(resD.gmHasAbsenceFogRule, true, 'Post-jump GM packet must include ABSENCE FOG isolation block');
  assert.deepEqual(resD.gmLeaks, [], `Post-jump GM packet must have 0 fog leak! Found: ${JSON.stringify(resD.gmLeaks)} | lines=${JSON.stringify(resD.gmLeakLines)}`);
  assert.deepEqual(resD.recallLeaks, [], `Live recall planLanes must have 0 fog leak! Found: ${JSON.stringify(resD.recallLeaks)}`);
  assert.ok(resD.fogMaskedEventsCount >= 8, `Expected >= 8 fog-veiled events inside (D10, D50), got ${resD.fogMaskedEventsCount}`);
  assert.equal(resD.allMaskedTitleCorrect, true, 'All blind fog events must display ［迷雾未打听 · 已入账］');
  assert.ok(resD.targetFogEv, 'Must identify a target fog event inside (D10, D50)');

  await wait3DReady(page);
  await page.evaluate((u) => window.__M28.setSliderU(u), resD.targetFogEv.u);
  await page.waitForSelector('.st3d-temporal-card.is-fog', { timeout: 6000 });
  await frameOrbit(page, { wheelSteps: 4, wheelDelta: 125, dragDx: -84, dragDy: 24 });

  const blindFogUI = await page.evaluate(() => ({
    cardText: (document.querySelector('.st3d-temporal-card.is-fog')?.innerText || '').trim(),
    hasRevealBtn: Boolean(document.querySelector('[data-st3d-reveal-fog]')),
    fogPillText: (document.querySelector('[data-st3d-act="toggle-spoilers"]')?.textContent || '').trim(),
    hudTexts: window.__M28.getHudTexts(),
    stats: window.__M28.getStats(),
  }));
  assert.ok(blindFogUI.cardText.includes('［迷雾未打听 · 已入账］'), `Blind fog drawer must show fog title, got: ${blindFogUI.cardText}`);
  assert.ok(blindFogUI.cardText.includes('完整入账'), `Blind fog drawer must reassure player data is 100% recorded, got: ${blindFogUI.cardText}`);
  assert.equal(blindFogUI.hasRevealBtn, true, 'Blind fog drawer must include manual single-entry reveal button');
  assert.ok(blindFogUI.hudTexts.some((txt) => txt.includes('［迷雾未打听 · 已入账］')), `3D HUD must display ［迷雾未打听 · 已入账］, got ${JSON.stringify(blindFogUI.hudTexts.slice(-20))}`);
  checkZeroHudOverlap(blindFogUI.stats.hudBoxes, 'Scenario D blind fog view');

  // Shot 03a: 03a-future-jump-blind-fog-dark-1440.png
  await takeShot(page, '03a-future-jump-blind-fog-dark-1440.png');

  // Click manual reveal button -> unlocks ONLY this single entry in place; then delete anchor floor -> re-veils automatically!
  await page.click('[data-st3d-reveal-fog]');
  await page.waitForFunction(() => !document.querySelector('.st3d-temporal-card.is-fog'), undefined, { timeout: 6000 });
  const revealAndRollbackD = await page.evaluate(() => window.__M28.verifyScenarioDRevealAndDeleteReVeil());
  assert.ok(revealAndRollbackD.unlockedEv && revealAndRollbackD.unlockedEv.fogUnlocked && !revealAndRollbackD.unlockedEv.masked, `Manual reveal must unlock target event: ${JSON.stringify(revealAndRollbackD.unlockedEv)}`);
  assert.ok(revealAndRollbackD.stillMaskedCount >= 7, `Manual single reveal must keep other fog events veiled, got ${revealAndRollbackD.stillMaskedCount}`);
  assert.equal(revealAndRollbackD.llmCallsDuringDelete, 0, 'Deleting reveal floor must invoke 0 LLM calls');
  assert.equal(revealAndRollbackD.revealedAfterDelete.length, 0, `Deleting reveal floor must clear revealedIds, got ${JSON.stringify(revealAndRollbackD.revealedAfterDelete)}`);
  assert.ok(revealAndRollbackD.reVeiledEv && !revealAndRollbackD.reVeiledEv.fogUnlocked && revealAndRollbackD.reVeiledEv.masked, `Deleting reveal floor must re-veil target event: ${JSON.stringify(revealAndRollbackD.reVeiledEv)}`);

  // Prove 0-rebuild +0 draw-call direct controller toggle first
  const zeroRebuildD = await page.evaluate(() => window.__M28.verifyScenarioDZeroRebuildGodToggle());
  assert.equal(zeroRebuildD.sameCanvasZeroRebuild, true, 'Direct updateState({ spoilers: true }) must keep exact same WebGL canvas (0 rebuild)');
  assert.equal(zeroRebuildD.dcDelta, 0, `God-view toggle MUST add strictly +0 draw calls (blind=${zeroRebuildD.dcBlind}, god=${zeroRebuildD.dcGod})`);

  // Now check 「剧透」 checkbox in GraphPanel -> switches live UI to omniscient God View with +0 draw calls!
  const dcBeforeGodPanel = await page.evaluate(() => window.__M28.getStats()?.drawCalls ?? 0);
  await page.check('#canon-graph-panel .cg-spoil');
  await page.waitForSelector('.st3d-temporal-pill.is-god', { timeout: 8000 });
  await page.waitForFunction(() => {
    const s = window.__M28.getStats();
    return Boolean(s && s.webglAvailable && s.renderCount >= 1);
  }, undefined, { timeout: 8000 });
  await page.evaluate((u) => window.__M28.setSliderU(u), resD.targetFogEv.u);
  await page.waitForTimeout(300);
  await frameOrbit(page, { wheelSteps: 4, wheelDelta: 125, dragDx: -84, dragDy: 24 });

  const godFogUI = await page.evaluate(() => ({
    godPillText: (document.querySelector('[data-st3d-act="toggle-spoilers"]')?.textContent || '').trim(),
    evTitle: (document.querySelector('.st3d-ev-title')?.textContent || '').trim(),
    hasFogCard: Boolean(document.querySelector('.st3d-temporal-card.is-fog')),
    stats: window.__M28.getStats(),
  }));
  assert.ok(godFogUI.godPillText.includes('上帝透视'), `Expected 上帝透视 pill in God View, got "${godFogUI.godPillText}"`);
  assert.equal(godFogUI.hasFogCard, false, 'God View must reveal real event card instead of fog mask card');
  assert.ok(godFogUI.evTitle && !godFogUI.evTitle.includes('迷雾未打听'), `God View must show real unmasked event title, got "${godFogUI.evTitle}"`);
  assert.equal(godFogUI.stats.drawCalls, dcBeforeGodPanel, `God View panel drawCalls must stay +0 (before=${dcBeforeGodPanel}, after=${godFogUI.stats.drawCalls})`);
  checkZeroHudOverlap(godFogUI.stats.hudBoxes, 'Scenario D God View');

  // Shot 03b: 03b-future-jump-godview-dark-1440.png
  await takeShot(page, '03b-future-jump-godview-dark-1440.png');

  // ============================================================================================
  // SCENARIO E: 0-Noise Beginner Baseline + 8-World Full Temporal (Dark / Daylight / Mobile 390)
  // ============================================================================================

  // E1: 0-Noise Beginner Single-World Baseline
  const beginnerE = await page.evaluate(() => window.__M28.setupScenarioEBeginnerZeroNoise());
  assert.equal(beginnerE.temporalStateUndefined, true, 'Beginner zero-time-travel game must have undefined temporalState');
  assert.equal(beginnerE.statusTemporalPills, 0, '#canon-engine-status must have 0 temporal pills on zero-time-travel game');
  assert.equal(beginnerE.leapBtnCount, 1, '#ce-hub must keep exactly 1 existing leap entry button');
  assert.deepEqual(beginnerE.temporalButtonsInHub, [], `#ce-hub must add 0 new temporal buttons, found ${JSON.stringify(beginnerE.temporalButtonsInHub)}`);

  await wait3DReady(page);
  const beginner3D = await page.evaluate(() => ({
    temporalBarCount: document.querySelectorAll('.st3d-temporal-bar').length,
    stats: window.__M28.getStats(),
  }));
  assert.equal(beginner3D.temporalBarCount, 0, 'Single-world zero-time-travel 3D view must render 0 .st3d-temporal-bar elements');
  assert.ok(beginner3D.stats.drawCalls > 0 && beginner3D.stats.drawCalls <= 15, `Zero-time-travel baseline draw calls must be <= 15, got ${beginner3D.stats.drawCalls}`);

  // E2: 8 Worlds + Ripples + Ghost Conduit + 5 Trial Stubs + Future Fog ALL ACTIVE
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => window.__M28.setTheme('dark'));
  const meta8E = await page.evaluate(() => window.__M28.setupScenarioEEightWorldTemporal());
  assert.equal(meta8E.worldCount, 8, 'Expected 8 worlds in Scenario E');
  assert.equal(meta8E.hasTemporalBranches, true, 'Expected hasTemporalBranches=true');
  assert.equal(meta8E.trialStubsCount, 5, 'Expected 5 trial stubs in 8-world scene');
  assert.equal(meta8E.fogSegmentsCount, 1, 'Expected 1 fog segment in 8-world scene');
  assert.equal(meta8E.corridorsCount, 1, 'Expected 1 3-person team corridor in 8-world scene');

  await wait3DReady(page);
  // Expand 5 trial stubs so ALL 8 worlds + ripples + ghost + 5 stubs + fog render simultaneously!
  await page.click('[data-st3d-act="toggle-trial-stubs"]');
  await page.waitForTimeout(260);
  await frameOrbit(page, { wheelSteps: 6, wheelDelta: 145, dragDx: -108, dragDy: 32 });

  const stats8Dark = await page.evaluate(() => window.__M28.getStats());
  assert.ok(stats8Dark.drawCalls > 0 && stats8Dark.drawCalls <= 28, `8-world + ripples + full M28 draw calls must be <= 28, got ${stats8Dark.drawCalls}`);
  checkZeroHudOverlap(stats8Dark.hudBoxes, 'Scenario E 8-world + M28 dark 1440');

  // Shot 04a: 04a-8world-temporal-dark-1440.png
  await takeShot(page, '04a-8world-temporal-dark-1440.png');

  // Pure Axial Isolation Draw Calls <= 18
  await page.click('[data-st3d-act="axial"]');
  await page.waitForFunction(() => {
    const s = window.__M28.getStats();
    return Boolean(s && typeof s.axialBlend === 'number' && s.axialBlend > 0.85);
  }, undefined, { timeout: 6000 });
  await page.waitForTimeout(320);
  const axialStats8E = await page.evaluate(() => window.__M28.getStats());
  assert.ok(axialStats8E.drawCalls <= 18, `8-world + M28 pure axial draw calls must be <= 18, got ${axialStats8E.drawCalls}`);

  // Exit axial view cleanly
  await page.click('[data-st3d-act="axial"]');
  await page.waitForFunction(() => {
    const s = window.__M28.getStats();
    return Boolean(s && typeof s.axialBlend === 'number' && s.axialBlend < 0.15);
  }, undefined, { timeout: 6000 });
  await page.waitForTimeout(260);

  // Daylight Star-Chart Theme (1440x900)
  await page.evaluate(() => window.__M28.setTheme('light'));
  await page.click('[data-st3d-act="theme"]');
  await page.waitForTimeout(280);
  const daylightStageAttr = await page.getAttribute('.st3d-stage', 'data-canvas-theme');
  assert.equal(daylightStageAttr, 'daylight', '3D stage must switch to daylight theme');
  await page.click('[data-st3d-act="reset"]');
  await page.waitForTimeout(220);
  await frameOrbit(page, { wheelSteps: 6, wheelDelta: 145, dragDx: -102, dragDy: 30 });
  const lightCheckE = await page.evaluate(() => ({
    docScrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
    stats: window.__M28.getStats(),
  }));
  assert.ok(lightCheckE.docScrollW <= lightCheckE.innerW + 1, `Daylight 1440 must have 0 horizontal overflow (${lightCheckE.docScrollW} > ${lightCheckE.innerW})`);
  assert.ok(lightCheckE.stats.drawCalls <= 28, `Daylight 8-world + M28 draw calls must be <= 28, got ${lightCheckE.stats.drawCalls}`);

  // Shot 04b: 04b-8world-temporal-light-1440.png
  await takeShot(page, '04b-8world-temporal-light-1440.png');

  // Mobile 390x844 Dark Viewport (strictly scrollWidth <= 390, 0 overflow!)
  await page.click('[data-st3d-act="theme"]');
  await page.evaluate(() => window.__M28.setTheme('dark'));
  await page.click('[data-st3d-act="reset"]');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(450);
  await frameOrbit(page, { wheelSteps: 5, wheelDelta: 140, dragDx: -46, dragDy: 18 });

  const mobileCheckE = await page.evaluate(() => {
    const gl = document.querySelector('.st3d-gl-canvas');
    const glRect = gl?.getBoundingClientRect();
    const worldBar = document.querySelector('.st3d-world-bar');
    const tempBar = document.querySelector('.st3d-temporal-bar');
    const wbRect = worldBar?.getBoundingClientRect();
    const tbRect = tempBar?.getBoundingClientRect();
    return {
      docScrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
      glVisible: Boolean(glRect && glRect.width >= 200 && glRect.height >= 150),
      worldBarInside: Boolean(wbRect && wbRect.right <= window.innerWidth + 1),
      tempBarInside: Boolean(tbRect && tbRect.right <= window.innerWidth + 1),
      barsAboveGl: Boolean(tbRect && glRect && glRect.top >= tbRect.bottom - 2),
      stats: window.__M28.getStats(),
    };
  });
  assert.ok(mobileCheckE.docScrollW <= 390, `Mobile 390x844 MUST have scrollWidth <= 390, got ${mobileCheckE.docScrollW}`);
  assert.equal(mobileCheckE.glVisible, true, 'Mobile 3D canvas must be visible');
  assert.equal(mobileCheckE.worldBarInside, true, 'Mobile .st3d-world-bar must fit within 390px');
  assert.equal(mobileCheckE.tempBarInside, true, 'Mobile .st3d-temporal-bar must fit within 390px');
  assert.equal(mobileCheckE.barsAboveGl, true, 'Mobile bars must not overlap 3D stage');

  // Shot 04c: 04c-8world-temporal-mobile-390.png
  await takeShot(page, '04c-8world-temporal-mobile-390.png');

  // Final zero-error gate
  assert.equal(spacetime3dRequests, 1, `Built dist/spacetime-3d.mjs must be lazily loaded strictly once, got ${spacetime3dRequests}`);
  assert.equal(consoleErrors.length, 0, `Unexpected console errors: ${consoleErrors.join(' | ')}`);
  assert.equal(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join(' | ')}`);

  console.log(JSON.stringify({
    ok: true,
    canonCoreRequests,
    spacetime3dRequests,
    scenarioA: {
      preClockDay: Math.floor(preA.clockTick / 1440),
      postClockDay: postA.clockDay,
      d26ResidualZero: !postA.sealedAfterRewind && postA.grudgesAfterRewind === 0 && !postA.d26SettledAfterRewind,
      nativeZeroCarry: !postA.nativeSlice.isTimeTraveler && postA.nativeSlice.carriedItemsCount === 0 && postA.nativeSlice.carriedMemoriesCount === 0,
      travelersCount: postA.travelerSlices.length,
      travelerItems: postA.travelerSlices.map((s) => `${s.id}:${s.carriedItems.join(',')}`),
      planMindsCalled: postA.planMindsCalledCount,
      planMindsLeaks: postA.planMindsLeaks.length,
      drawCalls: statsA.drawCalls,
      hudBoxes: statsA.hudBoxes?.length ?? 0,
      alphaDiscIsolated: postA.discIsolationCheck?.allOnAlpha ?? false,
      rollbackRestoredD38: rollbackA.clockDay === 38 && rollbackA.sealedRestored && rollbackA.grudgesRestored === 1 && rollbackA.temporalEmpty,
      rollbackLlmCalls: rollbackA.llmCallsDuringRollback,
    },
    scenarioB: {
      sceneFrameUntouched: resB.sceneFrameBefore === resB.sceneFrameDuring && resB.sceneFrameBefore === resB.sceneFrameAfter,
      horaeSuspendedDuringExcursion: resB.storyNowBeforeDay === 31 && resB.storyNowDuringDay === 30,
      livingWorldSuspendedCalls: resB.lwCallsDuringExcursion,
      dualBoundedExcursion: Boolean(resB.excConduit?.hasForkFrom && resB.excConduit?.hasMergeTo),
      autoFallbackToMain: resB.activeInsideId === resB.excConduit?.id && resB.activeOutsideId === 'main',
      drawCalls: statsB.drawCalls,
    },
    scenarioC: {
      anchorDay: resC.anchorDay,
      trialStubsCount: resC.trialStubsCount,
      trialEndDays: resC.trialEndDays,
      privateMemoriesCount: resC.privateMemoriesCount,
      gatePriorMemoryPassAttempts: resC.gatePassAttempts,
      gateLoopLeakBlockedAttempts: resC.gateLeakAttemptsCount,
      collapsedByDefault: collapsedC.toggleExpanded === 'false',
      collapsedDrawCalls: collapsedC.stats.drawCalls,
      expandedDrawCalls: expandedC.stats.drawCalls,
      expandedHudBoxes: expandedC.stats.hudBoxes?.length ?? 0,
    },
    scenarioD: {
      fogChronicleCount: resD.fogChronicleCount,
      exemptFromPulseActiveMax: resD.fogChronicleCount > resD.pulseActiveMaxConst,
      gmLeaks: resD.gmLeaks.length,
      recallLeaks: resD.recallLeaks.length,
      fogMaskedEventsCount: resD.fogMaskedEventsCount,
      singleRevealUnlocked: Boolean(revealAndRollbackD.unlockedEv?.fogUnlocked),
      deleteFloorReVeiled: Boolean(revealAndRollbackD.reVeiledEv?.masked && !revealAndRollbackD.reVeiledEv?.fogUnlocked),
      zeroRebuildGodToggle: zeroRebuildD.sameCanvasZeroRebuild,
      godToggleDrawCallDelta: zeroRebuildD.dcDelta,
      blindDrawCalls: dcBeforeGodPanel,
      godPanelDrawCalls: godFogUI.stats.drawCalls,
    },
    scenarioE: {
      beginnerStatusTemporalPills: beginnerE.statusTemporalPills,
      beginnerHubTemporalButtons: beginnerE.temporalButtonsInHub.length,
      beginnerTemporalBarCount: beginner3D.temporalBarCount,
      beginnerDrawCalls: beginner3D.stats.drawCalls,
      eightWorldDarkDrawCalls: stats8Dark.drawCalls,
      eightWorldAxialBlend: axialStats8E.axialBlend,
      eightWorldAxialDrawCalls: axialStats8E.drawCalls,
      eightWorldDaylightDrawCalls: lightCheckE.stats.drawCalls,
      eightWorldMobileScrollW: mobileCheckE.docScrollW,
    },
    shotsDir: SHOTS_DIR || null,
    shotsTaken,
  }, null, 2));
} finally {
  await browser.close();
  server.close();
}
