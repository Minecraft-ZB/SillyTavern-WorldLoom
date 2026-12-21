// Offline Playwright multi-viewport, dark/light, SwiftShader WebGL E2E + visual verification
// for WorldLoom M27 Cross-World Ripples & 8-World Dual-Ring Spacetime Constellation:
//   Scenario A: Cross-World Ripple -> Living World Response (with high_tier_leak public_open
//               hard lock) -> Cross-World Relations Network & Causal Graph -> Cross-World
//               HARD Anchor Causal Erosion -> Delete-Floor 100% Atomic Rollback.
//   Scenario B: 8-World Dual-Ring Concentric 3D Constellation + 3-Layer Expanding Pulse Ripple
//               Rings + Cross-Conduit Transmission Beams + Draw Call Budgets (<=26 / <=24 / <=16)
//               + Pure Axial Clipping + Daylight Star-Chart + 390x844 Mobile Layout.
//   Scenario C: 8-World Collapsible Convergence Composer Modal (8 Mother Packs, 7 Secondary Max
//               + Friendly 8th Block, 4x2 8-Color Grid, Collapse-All Summary Chips, Focus-Safe
//               .m27-sub-filter, 0-Cost 8-World Preview, 0 Internal Code Tokens in Chinese DOM).
//
// 100% offline: ephemeral 127.0.0.1 loopback server using built dist/canon-core.mjs,
// dist/spacetime-3d.mjs, style.css, and in-memory esbuild bundle of world-convergence-ui.ts.
// Zero internet requests, zero ST server, zero paid calls, zero copyrighted/personal data.
// Writes ZERO files unless M27_SHOT_DIR is set in the environment.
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
const SHOTS_DIR = process.env.M27_SHOT_DIR ? resolve(process.env.M27_SHOT_DIR) : '';
if (SHOTS_DIR) mkdirSync(SHOTS_DIR, { recursive: true });

const STYLE_CSS = readFileSync(resolve(PLUGIN_ROOT, 'style.css'), 'utf8');
const CANON_CORE_JS = readFileSync(resolve(PLUGIN_ROOT, 'dist/canon-core.mjs'), 'utf8');
const SPACETIME_3D_JS = readFileSync(resolve(PLUGIN_ROOT, 'dist/spacetime-3d.mjs'), 'utf8');

// In-memory bundle of real ST host UI modules (world-convergence-ui.ts, mother-pack-store.ts, workspace-nav.ts)
// linked externally against the real built /canon-core.mjs so browser & UI share one runtime instance.
const harnessBuild = await build({
  stdin: {
    contents: String.raw`
      import {
        CanonEngine,
        DEFAULT_WORLD_COLORS,
        GraphPanel,
        MAX_CONVERGENCE_WORLDS,
        buildBootstrap,
        buildSpacetimeSceneModel,
        evaluateCausalErosion,
        isValidPublicOpen,
        newId,
        packGraph,
        parseOriginLabel,
        propagateCrossWorldRipples,
        reduce,
        reduceLivingWorld,
        setLang,
        sha256,
        timelineData,
        weaveWorldPacks,
      } from './src/core';
      import {
        openWorldConvergenceModal,
        closeWorldConvergenceModal,
      } from './src/hosts/sillytavern/world-convergence-ui';
      import {
        MOTHER_PACK_DB_NAME,
        MOTHER_PACK_STORE_NAME,
        listMotherPacks,
        saveMotherPack,
      } from './src/hosts/sillytavern/mother-pack-store';
      import {
        registerWorkspaceNav,
        mountWorkspaceNav,
      } from './src/hosts/sillytavern/workspace-nav';

      setLang('zh');

      const DAY = 1440;
      const tickOf = (day, hour = 9, minute = 0) => day * DAY + hour * 60 + minute;

      // -----------------------------------------------------------------------------------------
      // 8 100% Original Fictional World Pack Builders (Schema 2.0.0 compliant, zero 3rd-party IP)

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
            result: title + '已成既定史实。',
          },
          classification,
          required_description: classification === 'HARD' ? (required || title + '按时发生。') : null,
          when: {
            earliest: { day, minute: min },
            latest: { day, minute: min },
            precision: 'minute',
            label: '第 ' + day + ' 天 ' + hh + ':' + mm,
            basis: 'editorial',
            notes: '虚构世界编年示例时刻。',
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
          author_note: 'M27 E2E 原创虚构设定节点。',
        };
      }

      function makeWorldPack({
        packId,
        title,
        description,
        originLabel = '2026-06-01',
        sourceId,
        worldEntityId,
        worldName,
        placeId,
        placeName,
        persons,
        orgs,
        relations = [],
        initialExtraFacts = [],
        arcId,
        arcTitle,
        eventsSpec,
        coverageEndDay = 30,
      }) {
        const predicates = [
          { id: 'exists', description: '世界或主体是否存在。', value_type: 'boolean' },
          { id: 'milestone_done', description: '阶段事件是否达成。', value_type: 'boolean' },
          { id: 'treaty_signed', description: '关键协约是否生效。', value_type: 'boolean' },
          { id: 'members', description: '组织在册成员集合。', value_type: 'entity_set' },
          { id: 'leader', description: '组织现任负责人。', value_type: 'entity_ref' },
        ];
        const entities = [
          {
            id: worldEntityId,
            name: worldName,
            aliases: [],
            kind: 'world',
            static_description: description,
            source_refs: [sourceId],
          },
          {
            id: placeId,
            name: placeName,
            aliases: [],
            kind: 'place',
            static_description: worldName + '的核心枢纽地点。',
            source_refs: [sourceId],
          },
          ...persons.map((p) => ({
            id: p.id,
            name: p.name,
            aliases: [],
            kind: 'person',
            static_description: p.desc,
            source_refs: [sourceId],
          })),
          ...orgs.map((o) => ({
            id: o.id,
            name: o.name,
            aliases: [],
            kind: 'organization',
            static_description: o.desc,
            source_refs: [sourceId],
          })),
        ];

        const events = eventsSpec.map((e) =>
          makeEvent({
            ...e,
            arcId,
            sourceId,
            worldEntityId,
            locationIds: e.locationIds || [placeId],
            outcomePred: e.outcomePred,
            outcomeEntityId: e.outcomeEntityId,
          }),
        );

        const edges = [];
        for (let i = 1; i < events.length; i++) {
          edges.push({
            id: packId + '_edge_' + i,
            from: events[i - 1].id,
            to: events[i].id,
            relation: i % 2 === 1 ? 'enables' : 'precedes',
            basis: 'editorial',
            source_refs: [sourceId],
            note: '虚构主线前后因果推进。',
          });
        }

        const initialFacts = [
          {
            fact: { entity_id: worldEntityId, predicate: 'exists', value: true },
            source_refs: [sourceId],
            note: '世界初始存在。',
          },
          {
            fact: { entity_id: placeId, predicate: 'treaty_signed', value: false },
            source_refs: [sourceId],
            note: '初始尚未定约。',
          },
          ...initialExtraFacts.map((f) => ({
            fact: f,
            source_refs: [sourceId],
            note: '初始世界组织关系。',
          })),
        ];

        const out = {
          schema_version: '2.0.0',
          pack_id: packId,
          pack_version: '1.0.0',
          title,
          language: 'zh-CN',
          description,
          calendar: {
            system: 'relative_day',
            origin_label: originLabel,
            day_length_minutes: 1440,
            time_zone_label: title + '本地星时',
            notes: '纯虚构相对日历，仅用于离线测试。',
          },
          coverage: {
            start: { day: 0, minute: 480 },
            end: { day: coverageEndDay, minute: 1380 },
            notes: '覆盖完整测试周期。',
          },
          sources: [
            {
              id: sourceId,
              title: title + '虚构编年注记',
              locator: 'synthetic://' + packId,
              kind: 'example',
              notes: '100% 原创虚构测试样例。',
            },
          ],
          predicates,
          entities,
          initial_state: {
            at: { day: 0, minute: 480 },
            facts: initialFacts,
          },
          arcs: [
            {
              id: arcId,
              title: arcTitle,
              summary: title + '主干剧情章节。',
              event_ids: events.map((e) => e.id),
            },
          ],
          events,
          edges,
          combat: {
            none: title + '侧重编年演进与跨界交互，无专门战斗裁决规则。',
          },
        };
        if (relations.length) {
          out.relations = relations.map((r) => ({
            ...r,
            source_refs: r.source_refs || [sourceId],
          }));
        }
        return out;
      }

      // Build 4 original worlds specifically tuned for Scenario A (Ripple -> Living World -> Relations -> Erosion -> Rollback)
      function buildScenarioAPacks() {
        const packA = makeWorldPack({
          packId: 'qingqiong-harbor-a',
          title: '青穹港历',
          description: '群岛潮汐航道与远洋天文港构成的海洋贸易世界。',
          sourceId: 'src_qingqiong',
          worldEntityId: 'world_qingqiong',
          worldName: '青穹海境',
          placeId: 'loc_east_port',
          placeName: '青穹东港',
          persons: [
            { id: 'p_linlan', name: '林岚', desc: '青穹航联首席领航长，总揽东港航道调度。' },
            { id: 'p_shenhe', name: '沈禾', desc: '远洋港务院星图测绘官，负责灯塔气压与海图校准。' },
            { id: 'p_qiaomu', name: '乔木', desc: '青穹东港灯塔总管，常年守望外海航标。' },
          ],
          orgs: [
            { id: 'org_chenxi', name: '青穹航联', desc: '统辖东港远洋船队的跨海枢纽联盟。' },
            { id: 'org_harbor_court', name: '远洋港务院', desc: '主持灯塔与海道法则的港务议事中枢。' },
          ],
          initialExtraFacts: [
            { entity_id: 'org_chenxi', predicate: 'leader', value: 'p_linlan' },
            { entity_id: 'org_chenxi', predicate: 'members', value: ['p_linlan', 'p_shenhe', 'p_qiaomu'] },
          ],
          relations: [
            {
              people: ['p_linlan', 'p_shenhe'],
              stages: [
                {
                  from_event: null,
                  bond: '东港远洋测绘搭档',
                  why: '多年合作绘制青穹航道星图。',
                  views: [
                    { who: 'p_linlan', sees: '沈禾的星图测绘精准可靠。' },
                    { who: 'p_shenhe', sees: '林岚总能在风暴前稳住航队。' },
                  ],
                  together: '同守青穹东港航务中枢。',
                },
              ],
            },
            {
              people: ['p_linlan', 'p_qiaomu'],
              stages: [
                {
                  from_event: null,
                  bond: '灯塔港务协防旧友',
                  why: '共同维系青穹东港外海导航信号。',
                  views: [
                    { who: 'p_linlan', sees: '乔木坐镇灯塔令人安心。' },
                    { who: 'p_qiaomu', sees: '林岚是最值得信赖的领航长。' },
                  ],
                  together: '值守东港十余载。',
                },
              ],
            },
          ],
          arcId: 'arc_qingqiong',
          arcTitle: '青穹潮汐航纪',
          eventsSpec: [
            { id: 'a_ev_1', title: '青穹星港启航礼', day: 1, hour: 9, classification: 'HARD', summary: '青穹东港举行年度启航礼，林岚正式接掌领航仪。', entityIds: ['p_linlan', 'p_shenhe', 'org_chenxi'], outcomePred: 'milestone_done' },
            { id: 'a_ev_2', title: '东港冬潮复航筹议', day: 8, hour: 10, classification: 'SOFT', summary: '林岚与港务院商讨东港深水泊位扩建事宜。', entityIds: ['p_linlan', 'p_shenhe', 'org_harbor_court'] },
            { id: 'a_ev_3', title: '北境星海远航', day: 18, hour: 14, classification: 'FREE', summary: '青穹旗舰队向北境群岛启程勘测新航道。', entityIds: ['p_linlan', 'org_chenxi'] },
          ],
        });

        const packB = makeWorldPack({
          packId: 'chisha-guild-a',
          title: '赤砂商盟',
          description: '横贯赤红盐漠与绿洲驿站的驼队商盟世界。',
          sourceId: 'src_chisha',
          worldEntityId: 'world_chisha',
          worldName: '赤砂瀚海',
          placeId: 'loc_red_oasis',
          placeName: '赤砂绿洲站',
          persons: [
            { id: 'p_shayan', name: '沙彦', desc: '赤砂驼商盟总护队使，执掌双界陆桥护航。' },
            { id: 'p_huoqin', name: '火琴', desc: '绿洲驿站星盐契约师，统筹晶盐仓储与定约。' },
          ],
          orgs: [
            { id: 'org_caravan', name: '赤砂驼商盟', desc: '连通盐漠七座绿洲的跨界枢纽商业联盟。' },
          ],
          initialExtraFacts: [
            { entity_id: 'org_caravan', predicate: 'leader', value: 'p_shayan' },
            { entity_id: 'org_caravan', predicate: 'members', value: ['p_shayan', 'p_huoqin'] },
          ],
          relations: [
            {
              people: ['p_shayan', 'p_huoqin'],
              stages: [
                {
                  from_event: null,
                  bond: '赤砂绿洲契约护航搭档',
                  why: '共同打理赤砂驼商盟跨界晶盐干线。',
                  views: [
                    { who: 'p_shayan', sees: '火琴拟定的商契滴水不漏。' },
                    { who: 'p_huoqin', sees: '沙彦带队从未折损过一车晶盐。' },
                  ],
                  together: '携手执掌赤砂绿洲站商路。',
                },
              ],
            },
          ],
          arcId: 'arc_chisha',
          arcTitle: '赤砂星盐商道',
          eventsSpec: [
            { id: 'b_ev_1', title: '赤砂商道开契', day: 1, hour: 15, classification: 'SOFT', summary: '沙彦与火琴在赤砂绿洲站立下新季驼队通行契约。', entityIds: ['p_shayan', 'p_huoqin', 'org_caravan'] },
            {
              id: 'b_ev_hard_treaty',
              title: '赤砂双界晶盐大定约',
              day: 12,
              hour: 14,
              classification: 'HARD',
              summary: '沙彦与火琴代表赤砂驼商盟在赤砂绿洲站与青穹东港使团签署双界晶盐贸易定约。',
              required: '赤砂驼商盟须在青穹东港航道畅通前提下于赤砂绿洲站完成晶盐大定约签署。',
              entityIds: ['p_shayan', 'p_huoqin', 'org_caravan'],
              outcomePred: 'treaty_signed',
              outcomeEntityId: 'loc_red_oasis',
            },
            { id: 'b_ev_3', title: '盐漠绿洲秋汛盘点', day: 20, hour: 11, classification: 'FREE', summary: '火琴完成秋汛晶盐入库盘点。', entityIds: ['p_huoqin', 'org_caravan'] },
          ],
        });

        const packC = makeWorldPack({
          packId: 'chaoxi-rift-a',
          title: '潮汐裂谷',
          description: '深海地热渊谷与高频回声水晶构成的隐秘渊域。',
          sourceId: 'src_chaoxi',
          worldEntityId: 'world_chaoxi',
          worldName: '潮汐裂谷域',
          placeId: 'loc_echo_rift',
          placeName: '深潮回声渊',
          persons: [
            { id: 'p_lanxi', name: '澜汐', desc: '潮汐观测守望院高阶听潮官，专司监测异界星象余波。' },
          ],
          orgs: [
            { id: 'org_rift_observatory', name: '潮汐观测守望院', desc: '监控异界星象波动与深渊高阶余波的秘密观测守望机构。' },
          ],
          initialExtraFacts: [
            { entity_id: 'org_rift_observatory', predicate: 'leader', value: 'p_lanxi' },
            { entity_id: 'org_rift_observatory', predicate: 'members', value: ['p_lanxi'] },
          ],
          arcId: 'arc_chaoxi',
          arcTitle: '深潮余波录',
          eventsSpec: [
            { id: 'c_ev_1', title: '深渊回声阵启封', day: 1, hour: 16, classification: 'SOFT', summary: '澜汐校准深潮回声水晶阵列。', entityIds: ['p_lanxi', 'org_rift_observatory'] },
            { id: 'c_ev_2', title: '渊底星标重塑', day: 19, hour: 15, classification: 'SOFT', summary: '潮汐观测守望院更新深渊星轨读数。', entityIds: ['p_lanxi', 'org_rift_observatory'] },
          ],
        });

        const packD = makeWorldPack({
          packId: 'shuangyuan-council-a',
          title: '霜原议会',
          description: '极北冰川高台与寒晶议事厅构成的封冻国度。',
          sourceId: 'src_shuangyuan',
          worldEntityId: 'world_shuangyuan',
          worldName: '霜原极北域',
          placeId: 'loc_frost_altar',
          placeName: '霜原极光圣坛',
          persons: [
            { id: 'p_shuangheng', name: '霜衡', desc: '霜原寒晶议会凛冬大议长。' },
          ],
          orgs: [
            { id: 'org_frost_council', name: '霜原寒晶议会', desc: '统领极北冰原的凛冬议事会。' },
          ],
          arcId: 'arc_shuangyuan',
          arcTitle: '霜原凛冬典志',
          eventsSpec: [
            { id: 'd_ev_past', title: '霜原冰灯初祭', day: 1, hour: 12, classification: 'SOFT', summary: '霜衡在霜原极光圣坛点燃年度冰灯。', entityIds: ['p_shuangheng', 'org_frost_council'] },
            { id: 'd_ev_near', title: '霜原寒晶法典宣读', day: 2, hour: 10, classification: 'SOFT', summary: '霜原寒晶议会在极光圣坛宣读新季冰原法典。', entityIds: ['p_shuangheng', 'org_frost_council'] },
            { id: 'd_ev_future', title: '霜原冬至寒晶立约', day: 26, hour: 12, classification: 'HARD', summary: '霜原议会于极光圣坛开启冰原界门。', entityIds: ['p_shuangheng', 'org_frost_council'], outcomePred: 'milestone_done' },
          ],
        });

        return { packA, packB, packC, packD };
      }

      // Build 8 100% original fictional worlds for Scenario B (8-World 3D Constellation) & Scenario C (8-World Composer)
      function buildEightOriginalPacks() {
        const p1 = makeWorldPack({
          packId: 'qingqiong-harbor',
          title: '青穹港历',
          description: '群岛潮汐航道与远洋天文港构成的海洋贸易世界。',
          sourceId: 'src_w1',
          worldEntityId: 'world_w1',
          worldName: '青穹海境',
          placeId: 'loc_east_port',
          placeName: '青穹东港',
          persons: [
            { id: 'p_linlan', name: '林岚', desc: '青穹航联首席领航长。' },
            { id: 'p_shenhe', name: '沈禾', desc: '远洋港务院星图测绘官。' },
          ],
          orgs: [
            { id: 'org_chenxi', name: '青穹航联', desc: '统辖东港远洋商船队的跨海枢纽联盟。' },
            { id: 'org_harbor_court', name: '远洋港务院', desc: '主持灯塔与海道法则的港务议事中枢。' },
          ],
          initialExtraFacts: [
            { entity_id: 'org_chenxi', predicate: 'leader', value: 'p_linlan' },
            { entity_id: 'org_chenxi', predicate: 'members', value: ['p_linlan', 'p_shenhe'] },
          ],
          arcId: 'arc_w1',
          arcTitle: '青穹星港航纪',
          eventsSpec: [
            { id: 'a_ev_1', title: '青穹星港启航礼', day: 2, hour: 9, classification: 'HARD', summary: '青穹东港举行年度启航礼，林岚接掌领航仪。', entityIds: ['p_linlan', 'p_shenhe', 'org_chenxi'], outcomePred: 'milestone_done' },
            {
              id: 'a_ev_cataclysm',
              title: '青穹东港灭世潮灾与界域裂变',
              day: 12,
              hour: 10,
              classification: 'HARD',
              summary: '青穹东港外海突发灭世天灾与时空裂隙，海啸与界域崩塌瞬间震动多界航道枢纽。',
              required: '青穹东港遭遇灭世级潮汐裂变，引发全境级跨界震荡。',
              entityIds: ['p_linlan', 'p_shenhe', 'org_chenxi', 'org_harbor_court', 'world_w1'],
              outcomePred: 'milestone_done',
            },
            {
              id: 'a_ev_regional',
              title: '青穹港务区全城戒严封锁',
              day: 22,
              hour: 11,
              classification: 'SOFT',
              summary: '青穹航联与远洋港务院发布全城戒严与航道封锁令，紧急管控双界货流。',
              entityIds: ['p_linlan', 'org_chenxi', 'org_harbor_court'],
            },
            { id: 'a_ev_4', title: '八界航道星图重校', day: 25, hour: 14, classification: 'FREE', summary: '沈禾汇总多界星象坐标完成新航图重校。', entityIds: ['p_shenhe', 'org_harbor_court'] },
          ],
        });

        const p2 = makeWorldPack({
          packId: 'chisha-guild',
          title: '赤砂商盟',
          description: '横贯赤红盐漠与绿洲驿站的驼队商盟世界。',
          sourceId: 'src_w2',
          worldEntityId: 'world_w2',
          worldName: '赤砂瀚海',
          placeId: 'loc_red_oasis',
          placeName: '赤砂绿洲站',
          persons: [
            { id: 'p_shayan', name: '沙彦', desc: '赤砂驼商盟总护队使。' },
            { id: 'p_huoqin', name: '火琴', desc: '绿洲驿站星盐契约师。' },
          ],
          orgs: [
            { id: 'org_caravan', name: '赤砂驼商盟', desc: '连通盐漠七座绿洲的商业枢纽联盟。' },
          ],
          arcId: 'arc_w2',
          arcTitle: '赤砂星盐商道',
          eventsSpec: [
            { id: 'b_ev_1', title: '赤砂商道开契', day: 3, hour: 11, classification: 'SOFT', summary: '沙彦立下新季驼队晶盐通行契约。', entityIds: ['p_shayan', 'org_caravan'] },
            { id: 'b_ev_2', title: '炎风沙暴护队', day: 9, hour: 15, classification: 'SOFT', summary: '沙彦率驼队穿越炎风谷沙暴。', entityIds: ['p_shayan', 'p_huoqin', 'org_caravan'] },
            { id: 'b_ev_3', title: '砂海商团进驻东港', day: 18, hour: 10, classification: 'SOFT', summary: '赤砂驼商盟首批车队沿合流陆桥驶入港务区。', entityIds: ['p_shayan', 'p_huoqin', 'org_caravan'] },
            { id: 'b_ev_4', title: '赤砂商盟分叉回迁', day: 27, hour: 13, classification: 'HARD', summary: '分叉后赤砂商盟重返独立盐漠星轨。', entityIds: ['p_shayan', 'org_caravan'], outcomePred: 'treaty_signed', outcomeEntityId: 'loc_red_oasis' },
          ],
        });

        const p3 = makeWorldPack({
          packId: 'xingwu-spire',
          title: '星雾尖塔',
          description: '悬于高空星云带中的光棱镜观测塔群世界。',
          sourceId: 'src_w3',
          worldEntityId: 'world_w3',
          worldName: '星雾云层',
          placeId: 'loc_prism_spire',
          placeName: '星雾观星尖塔',
          persons: [{ id: 'p_wuge', name: '雾歌', desc: '星雾观测团首席光棱调律者。' }],
          orgs: [{ id: 'org_spire_order', name: '星雾观测团', desc: '执掌高空折跃棱镜的星象观测联盟。' }],
          arcId: 'arc_w3',
          arcTitle: '星雾折跃纪事',
          eventsSpec: [
            { id: 'c_ev_1', title: '星雾棱镜校准', day: 4, hour: 10, classification: 'SOFT', summary: '雾歌校准七重星雾棱镜捕捉跨界脉冲。', entityIds: ['p_wuge', 'org_spire_order'] },
            { id: 'c_ev_2', title: '尖塔折跃门稳航', day: 13, hour: 14, classification: 'HARD', summary: '星雾观测团稳固跨界通道光门应对潮灾余波。', entityIds: ['p_wuge', 'org_spire_order'], outcomePred: 'milestone_done' },
            { id: 'c_ev_3', title: '星雾云海年鉴互通', day: 22, hour: 16, classification: 'FREE', summary: '星雾使节向诸界传递星象年鉴。', entityIds: ['p_wuge', 'org_spire_order'] },
          ],
        });

        const p4 = makeWorldPack({
          packId: 'chaoxi-rift',
          title: '潮汐裂谷',
          description: '深海地热渊谷与高频回声水晶构成的隐秘渊域。',
          sourceId: 'src_w4',
          worldEntityId: 'world_w4',
          worldName: '潮汐裂谷域',
          placeId: 'loc_echo_rift',
          placeName: '深潮回声渊',
          persons: [{ id: 'p_lanxi', name: '澜汐', desc: '潮汐观测守望院高阶听潮官。' }],
          orgs: [{ id: 'org_rift_keepers', name: '潮汐观测守望院', desc: '监控深渊高阶余波的秘密观测守望机构。' }],
          arcId: 'arc_w4',
          arcTitle: '深潮余波录',
          eventsSpec: [
            { id: 'd_ev_1', title: '裂谷回声阵苏醒', day: 5, hour: 14, classification: 'SOFT', summary: '深潮回声渊检测到远方世界海潮谐振。', entityIds: ['p_lanxi', 'org_rift_keepers'] },
            { id: 'd_ev_2', title: '深潮高阶波纹测录', day: 14, hour: 18, classification: 'SOFT', summary: '澜汐测录到来自青穹东港的高阶裂变余波。', entityIds: ['p_lanxi', 'org_rift_keepers'] },
            { id: 'd_ev_3', title: '渊底星标收束', day: 24, hour: 12, classification: 'FREE', summary: '守望院封存过载回声晶柱。', entityIds: ['p_lanxi', 'org_rift_keepers'] },
          ],
        });

        const p5 = makeWorldPack({
          packId: 'shuangyuan-council',
          title: '霜原议会',
          description: '极北冰川高台与寒晶议事厅构成的凛冬联邦。',
          sourceId: 'src_w5',
          worldEntityId: 'world_w5',
          worldName: '霜原极北域',
          placeId: 'loc_frost_altar',
          placeName: '霜原极光圣坛',
          persons: [{ id: 'p_shuangheng', name: '霜衡', desc: '霜原寒晶议会首席议长。' }],
          orgs: [{ id: 'org_frost_council', name: '霜原寒晶议会', desc: '统领极北冰原的议会中枢机构。' }],
          arcId: 'arc_w5',
          arcTitle: '霜原极光纪事',
          eventsSpec: [
            { id: 'e_ev_1', title: '霜原冰港通廊奠基', day: 6, hour: 9, classification: 'SOFT', summary: '霜衡主持极光圣坛通廊仪式。', entityIds: ['p_shuangheng', 'org_frost_council'] },
            { id: 'e_ev_2', title: '凛冬寒晶应急议案', day: 15, hour: 11, classification: 'SOFT', summary: '霜原议会就异界潮灾波动启动冰原预警。', entityIds: ['p_shuangheng', 'org_frost_council'] },
            { id: 'e_ev_3', title: '极光星桥冬祭', day: 26, hour: 15, classification: 'FREE', summary: '极北冰原举办跨界冬祭。', entityIds: ['p_shuangheng', 'org_frost_council'] },
          ],
        });

        const p6 = makeWorldPack({
          packId: 'yunjing-clockcity',
          title: '云境钟城',
          description: '悬浮于云海齿轮群岛上的精密报时与星历城邦。',
          sourceId: 'src_w6',
          worldEntityId: 'world_w6',
          worldName: '云境浮城域',
          placeId: 'loc_clock_plaza',
          placeName: '大钟摆广场',
          persons: [{ id: 'p_zhongming', name: '钟鸣', desc: '云境司时院总校时师。' }],
          orgs: [{ id: 'org_clock_academy', name: '云境司时研究院', desc: '掌管浮城星历与齿轮钟楼的学院中枢。' }],
          arcId: 'arc_w6',
          arcTitle: '云境齿轮纪年',
          eventsSpec: [
            { id: 'f_ev_1', title: '浮城大钟摆校历', day: 7, hour: 12, classification: 'SOFT', summary: '钟鸣校对云境浮城星历主摆。', entityIds: ['p_zhongming', 'org_clock_academy'] },
            { id: 'f_ev_2', title: '云港双历合轨', day: 19, hour: 10, classification: 'SOFT', summary: '云境钟城与青穹主干完成星历合轨。', entityIds: ['p_zhongming', 'org_clock_academy'] },
            { id: 'f_ev_3', title: '高空齿轮共鸣礼', day: 28, hour: 16, classification: 'FREE', summary: '浮城钟塔齐鸣庆贺多界稳态。', entityIds: ['p_zhongming', 'org_clock_academy'] },
          ],
        });

        const p7 = makeWorldPack({
          packId: 'jinhuo-foundry',
          title: '烬火铸域',
          description: '地幔熔岩长廊与秘银锻炉林立的工匠联盟域。',
          sourceId: 'src_w7',
          worldEntityId: 'world_w7',
          worldName: '烬火锻炉境',
          placeId: 'loc_ember_anvil',
          placeName: '赤熔星砧城',
          persons: [{ id: 'p_yanlu', name: '炎炉', desc: '烬火监理院首席熔晶匠师。' }],
          orgs: [{ id: 'org_ember_watch', name: '烬火熔晶观测院', desc: '监测地脉与高阶位面震波的工匠观测中枢。' }],
          arcId: 'arc_w7',
          arcTitle: '烬火熔晶纪略',
          eventsSpec: [
            { id: 'g_ev_1', title: '星砧炉心点火', day: 8, hour: 13, classification: 'SOFT', summary: '炎炉点燃赤熔星砧城第七炉心。', entityIds: ['p_yanlu', 'org_ember_watch'] },
            { id: 'g_ev_2', title: '熔晶地脉异动记录', day: 14, hour: 20, classification: 'SOFT', summary: '烬火观测院捕捉到青穹潮灾引发的微弱熔晶谐振。', entityIds: ['p_yanlu', 'org_ember_watch'] },
            { id: 'g_ev_3', title: '跨界合金试铸成器', day: 23, hour: 14, classification: 'FREE', summary: '熔炉域铸成新型航标合金。', entityIds: ['p_yanlu', 'org_ember_watch'] },
          ],
        });

        const p8 = makeWorldPack({
          packId: 'muyu-starcourt',
          title: '暮羽星庭',
          description: '暮色云林与风帆回廊交织的候鸟信使庭院世界。',
          sourceId: 'src_w8',
          worldEntityId: 'world_w8',
          worldName: '暮羽风林域',
          placeId: 'loc_feather_court',
          placeName: '暮羽风信庭',
          persons: [{ id: 'p_lingyu', name: '翎羽', desc: '暮羽风信联盟首席跨界驿使。' }],
          orgs: [{ id: 'org_feather_league', name: '暮羽风信联盟', desc: '经营风帆信使网络的跨界枢纽联盟。' }],
          arcId: 'arc_w8',
          arcTitle: '暮羽风信纪闻',
          eventsSpec: [
            { id: 'h_ev_1', title: '暮羽风帆驿路开通', day: 9, hour: 10, classification: 'SOFT', summary: '翎羽率风帆信使开辟高空驿路。', entityIds: ['p_lingyu', 'org_feather_league'] },
            { id: 'h_ev_2', title: '风信庭跨界急报汇集', day: 16, hour: 13, classification: 'SOFT', summary: '暮羽风信联盟汇总诸界关于东港潮灾的驿报。', entityIds: ['p_lingyu', 'org_feather_league'] },
            { id: 'h_ev_3', title: '暮羽秋风换羽典', day: 29, hour: 11, classification: 'FREE', summary: '风信庭举行年度风帆大阅。', entityIds: ['p_lingyu', 'org_feather_league'] },
          ],
        });

        return [p1, p2, p3, p4, p5, p6, p7, p8];
      }

      // -----------------------------------------------------------------------------------------
      // Deterministic Offline Mock Model & In-Memory Host (0 network, 0 paid calls)

      class DeterministicM27Model {
        constructor() {
          this.calls = [];
          this.drafts = [];
          this.draftContexts = [];
          this.nextEvaluate = null;
          this.nextLivingWorld = null;
          this.nextImpact = null;
        }
        draft(text) {
          this.drafts.push(text);
          return this;
        }
        async runTask(task, messages) {
          const last = messages[messages.length - 1]?.content || '';
          const input = task === 'ends'
            ? { question: last, items: [...last.matchAll(/^(\d+)\. (.*)$/gm)].map((m) => ({ n: Number(m[1]), text: m[2] })) }
            : JSON.parse((messages[1]?.content || '{}').replace(/^INPUT[^\n]*\n/, ''));
          this.calls.push({ task, input });
          switch (task) {
            case 'extract_user':
              return JSON.stringify({ statements: [], references: [], scene_entities: [] });
            case 'discover':
              return JSON.stringify({ references: [], claims: [] });
            case 'evaluate': {
              const now = input.current_time ? { day: input.current_time.day, minute: input.current_time.minute } : { day: 2, minute: 480 };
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
              const out = this.nextEvaluate ? { ...base, ...this.nextEvaluate(input, base) } : base;
              const e = out.scene_end;
              const txt = String(input.candidate || '').trim();
              if (e?.lo && e?.hi && !out.time_evidence && txt.length >= 2) {
                out.time_evidence = [{ quote: txt.slice(0, 2), kind: 'now', at: { lo: e.lo, hi: e.hi } }];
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
                      account: '幕后推进：' + c.title,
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
            case 'plan': {
              const nowTick = input.now?.tick ?? 0;
              const toT = (tk) => ({ day: Math.floor(tk / DAY), minute: ((tk % DAY) + DAY) % DAY });
              const tkOf = (t) => (t ? t.day * DAY + t.minute : 0);
              const steps = (input.protected_hard_detailed || []).map((h, i) => ({
                step_id: 's' + (i + 1),
                actors: [],
                targets: [],
                earliest: toT(Math.max(nowTick, tkOf(h.earliest) - 60)),
                latest: h.latest,
                prerequisites: [],
                action: '稳步推进节点 ' + h.id,
                intended_effects: [],
                visibility: 'secret',
                knowers: [],
                depends_on: [],
                means: 'ordinary',
                serves_anchor: h.id,
                requires_player_consent: false,
              }));
              return JSON.stringify({
                rationale: 'scripted plan',
                protected_anchor_ids: (input.protected_hard_detailed || []).map((h) => h.id),
                assumptions: [],
                risks: [],
                mode: input.allowed_mode || 'NORMAL',
                steps,
                inadequacy_note: '',
              });
            }
            case 'profile':
              return JSON.stringify({
                player: { name: input.persona?.name || '旅者', aliases: [], summary: '青穹港航图测绘旅者', public_identity: '' },
                affiliations: [], places: [], resources: [], goals: [], relationships: [], knowers: [], uncertain: [],
              });
            case 'integrate':
              return JSON.stringify({ assessments: [], opportunities: [] });
            case 'living_world': {
              if (this.nextLivingWorld) return JSON.stringify(this.nextLivingWorld(input));
              return JSON.stringify({ pulses: [], agendas: [], cross_relations: [] });
            }
            case 'impact': {
              if (this.nextImpact) return JSON.stringify(this.nextImpact(input));
              return JSON.stringify({ changed: [], affected_anchors: [], affected_steps: [], scope: 'local', severity: 'none', replan: false, explanation: 'scripted' });
            }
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
          return next || '海风轻拂青穹东港，灯塔信号如常闪烁。';
        }
      }

      class MemoryHost {
        constructor(model, chatId = 'm27-e2e-chat') {
          this.model = model;
          this.chat = [
            { role: 'gm', text: '欢迎来到青穹东港，潮汐航标如常闪烁。', mid: newId('msg'), vid: newId('var') },
          ];
          this.campaignData = null;
          this.saves = 0;
          this.chatIdValue = chatId;
          this.integrityValue = 'm27-int-1';
        }
        isWriter() { return true; }
        chatId() { return this.chatIdValue; }
        isGroup() { return false; }
        integrity() { return this.integrityValue; }
        readTranscript() {
          return this.chat.map((m, index) => ({
            index,
            messageId: m.mid,
            variantId: m.vid,
            contentHash: sha256(m.role + '\u0000' + m.text),
            role: m.role,
            name: m.role,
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
        persona() { return { name: '旅者', description: '远海航图测绘师' }; }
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
      let scenarioACtx = null;
      let scenarioBCtx = null;
      let scenarioCCtx = null;

      function destroyPanel() {
        if (activePanel) {
          activePanel.destroy();
          activePanel = null;
        }
      }

      // -----------------------------------------------------------------------------------------
      // SCENARIO A: Cross-World Ripple -> Living World -> Relations Network -> Causal Erosion -> Rollback

      async function runScenarioASetupAndCataclysm() {
        destroyPanel();
        closeWorldConvergenceModal();

        const packs = buildScenarioAPacks();
        const wovenA = weaveWorldPacks(
          [
            { worldKey: 'main', isPrimary: true, pack: packs.packA, label: '青穹港历', colorHex: '#38bdf8' },
            { worldKey: 'chisha', isPrimary: false, pack: packs.packB, label: '赤砂商盟', colorHex: '#fb923c' },
            { worldKey: 'chaoxi', isPrimary: false, pack: packs.packC, label: '潮汐裂谷', colorHex: '#34d399' },
            { worldKey: 'shuangyuan', isPrimary: false, pack: packs.packD, label: '霜原议会', colorHex: '#a78bfa' },
          ],
          [
            {
              id: 'link_chisha_a',
              kind: 'full_merge',
              fromWorldKey: 'main',
              toWorldKey: 'chisha',
              timing: 'present',
              atTick: tickOf(2, 8),
              title: '青穹与赤砂全面合流',
              description: '潮汐海境与赤砂盐漠已合流为同一舞台。',
            },
            {
              id: 'link_chaoxi_a',
              kind: 'high_tier_leak',
              fromWorldKey: 'main',
              toWorldKey: 'chaoxi',
              timing: 'present',
              atTick: tickOf(2, 8),
              title: '潮汐裂谷高阶渗透',
              description: '深潮回声渊仅对异界全境级巨变产生高阶感知余波。',
            },
            {
              id: 'link_shuangyuan_a',
              kind: 'full_merge',
              fromWorldKey: 'main',
              toWorldKey: 'shuangyuan',
              timing: 'future',
              atTick: tickOf(25, 12),
              title: '霜原议会未来汇流',
              description: '极北冰原要到第 25 天才正式汇入。',
            },
          ],
        );

        if (!wovenA.ok || !wovenA.packText || !wovenA.config || !wovenA.loaded) {
          throw new Error('Scenario A weaveWorldPacks failed: ' + JSON.stringify(wovenA.errors));
        }

        const model = new DeterministicM27Model();
        const host = new MemoryHost(model, 'm27-scenario-a');
        const engine = new CanonEngine(host, { taskTimeoutMs: 6000, draftTimeoutMs: 6000 });

        await engine.bind(wovenA.packText, {
          startTick: tickOf(2, 8),
          originDate: { y: 2026, m: 6, d: 1 },
          mode: 'new',
          convergence: wovenA.config,
        });
        await engine.setLivingWorldMode('manual');
        await engine.reconcile('m27_a_init');

        const hardIdB = 'w_chisha__b_ev_hard_treaty';
        const beforePack = engine.current.index.pack;
        const beforeState = engine.current.replay.state;
        const beforeErosion = evaluateCausalErosion(beforePack, beforeState, hardIdB, 'causal', engine.storyNow());
        const ripplesBefore = engine.crossWorldRipples();

        // Prepare deterministic Mock impact handler (1 call during postCommitImpact)
        const impactCaptured = [];
        model.nextImpact = (input) => {
          impactCaptured.push(input);
          const exposedFromRipples = (input.cross_world_ripples || []).flatMap((r) => r.exposed_hard_event_ids || []);
          const citedOccId =
            (input.cross_world_ripples || []).find((r) => r.target_world === 'chisha')?.source_occurrence_id
            || input.accepted_occurrences?.[0]?.occurrence_id
            || '';
          return {
            changed: [{ entity_id: 'loc_east_port', predicate: 'status' }],
            affected_anchors: exposedFromRipples.length ? exposedFromRipples : [hardIdB],
            affected_steps: [],
            scope: 'global',
            severity: 'major',
            replan: true,
            explanation: '青穹东港灭世潮灾摧毁双界枢纽，赤砂晶盐大定约前提瓦解。',
            anchor_erosions: [
              {
                event_id: hardIdB,
                status: 'severed',
                cited_occurrence_ids: citedOccId ? [citedOccId] : [],
                reason: '青穹东港灭世潮灾彻底摧毁双界航道枢纽，赤砂晶盐大定约实现前提已瓦解。',
              },
            ],
          };
        };

        // Turn 1: write a global cataclysmic event in World A at Day 5 09:00, scene ends Day 5 18:00
        // (9 hours later so both full_merge ~30min and high_tier_leak ~420min ripples have arrived!)
        const userFloorCountBefore = host.chat.length;
        host.addUser('青穹东港外海骤现时空裂隙与灭世潮啸，青穹航联总港务区全面崩塌。');
        model.draft('第五日晨间九时，青穹东港外海骤发灭世级天灾与界域崩塌，青穹航联与远洋港务院总港务区在海啸与时空裂隙中彻底摧毁，林岚率众紧急抢救残余星图并维持海道通讯直至傍晚十八时。[M27-CATACLYSM]');
        model.nextEvaluate = () => ({
          scene_end: { lo: { day: 5, minute: 1080 }, hi: { day: 5, minute: 1080 }, precision: 'minute' },
          occurrences: [
            {
              ref: 'occ_harbor_cataclysm',
              title: '青穹东港灭世潮灾与界域崩塌',
              account: '青穹东港外海突发灭世天灾与时空裂隙，青穹航联与远洋港务院总港务区在海啸中全面崩塌摧毁，全境航道中断。',
              actors: ['p_linlan', 'p_shenhe', 'org_chenxi', 'org_harbor_court'],
              affected: ['world_qingqiong', 'loc_east_port'],
              locations: ['loc_east_port'],
              time: { lo: { day: 5, minute: 540 }, hi: { day: 5, minute: 540 }, precision: 'minute' },
              causes: [],
              quote: '青穹东港外海骤发灭世级天灾与界域崩塌',
              pack_event_id: null,
              disposition: null,
              ref_phrases: [],
              visibility: 'public',
              knowers: [],
              origin: 'gm',
            },
          ],
          scene_entities: ['p_linlan', 'p_shenhe', 'loc_east_port'],
          present: ['p_linlan', 'p_shenhe'],
        });

        const turnOk = await engine.runOperation('normal');
        model.nextEvaluate = null;
        if (!turnOk) {
          throw new Error('Scenario A cataclysm turn failed: ' + JSON.stringify(engine.lastTrace));
        }

        const packetText = model.draftContexts[0] || '';
        const worldDForbiddenTerms = ['霜原议会', '霜原极光圣坛', '霜原寒晶法典', '霜原冬至寒晶立约', '霜原冰灯初祭', '霜衡', 'w_shuangyuan__'];
        const worldDLeaksInPacket = worldDForbiddenTerms.filter((term) => packetText.includes(term));

        const ripplesAfter = engine.crossWorldRipples();
        const afterPack = engine.current.index.pack;
        const afterState = engine.current.replay.state;
        const afterErosion = evaluateCausalErosion(afterPack, afterState, hardIdB, 'causal', engine.storyNow());
        const scheduleAtNow = engine.worldScheduleAt();

        scenarioACtx = {
          model,
          host,
          engine,
          wovenA,
          hardIdB,
          userFloorCountBefore,
          impactCaptured,
          ripplesAfter,
        };

        return {
          beforeErosion: {
            tier: beforeErosion.tier,
            effective: beforeErosion.effective,
            semanticStatus: beforeErosion.semantic?.status ?? null,
          },
          ripplesBeforeCount: ripplesBefore.length,
          packetLength: packetText.length,
          worldDLeaksInPacket,
          worldDTier: scheduleAtNow.tiersByWorld?.get('shuangyuan')?.tier ?? null,
          ripplesAfter: ripplesAfter.map((r) => ({
            id: r.id,
            sourceWorldKey: r.sourceWorldKey,
            targetWorldKey: r.targetWorldKey,
            linkKind: r.linkKind,
            radius: r.radius,
            maxVisibility: r.maxVisibility,
            arrived: r.arrived,
            delayMinutes: r.delayMinutes,
            sensorIds: r.sensors.map((s) => s.entityId),
          })),
          impactCallCount: impactCaptured.length,
          impactCandidateAnchors: impactCaptured[0]?.candidate_anchors || [],
          impactRippleExposedHard: (impactCaptured[0]?.cross_world_ripples || []).flatMap((r) => r.exposed_hard_event_ids || []),
          afterErosion: {
            tier: afterErosion.tier,
            effective: afterErosion.effective,
            semanticStatus: afterErosion.semantic?.status ?? null,
          },
        };
      }

      async function runScenarioALivingWorldAndIdempotency() {
        if (!scenarioACtx) throw new Error('scenarioACtx not initialized');
        const { model, engine, ripplesAfter } = scenarioACtx;

        const ripB = ripplesAfter.find((r) => r.targetWorldKey === 'chisha');
        const ripC = ripplesAfter.find((r) => r.targetWorldKey === 'chaoxi');
        if (!ripB || !ripC) {
          throw new Error('Missing expected ripples for chisha/chaoxi: ' + JSON.stringify(ripplesAfter));
        }

        const mockPublicOpenForC = {
          medium: '深渊集市号外',
          public_basis: '深潮回声渊外围水文观测站公开张贴潮汐告警通知',
          headline: '远海异象引发深渊回声水晶共振告警',
          summary: '水文公告栏刊出今日深渊监测读数异常，提醒沿海渔船留意潮汐起伏。',
          scheduled_time: null,
        };
        // Prove the mock public_open for World C passes isValidPublicOpen on its own,
        // so its forced nullification proves M27 high_tier_leak maxVisibility='circle' hard lock!
        const mockCPublicOpenValidStandalone = isValidPublicOpen(mockPublicOpenForC, engine.current.index);

        const lwCapturedInputs = [];
        const makeLivingWorldResponse = (input) => {
          lwCapturedInputs.push(input);
          return {
            pulses: [
              {
                op: 'spawn',
                id: 'pulse_b_harbor_shock',
                stage: 'escalating',
                topic_label: '赤砂商路应对东港潮灾',
                entity_ids: ['w_chisha__p_shayan'],
                place_ids: ['w_chisha__loc_red_oasis'],
                org_ids: ['w_chisha__org_caravan'],
                secret_truth: '青穹东港爆发灭世潮灾的消息经合流商路迅速传抵赤砂绿洲站，沙彦紧急部署改道护航方案。',
                circle_scoped: {
                  medium: '商盟急电',
                  headline: '东港潮灾冲击赤砂驼队干线',
                  summary: '沙彦召集驼队管事通报东港航道中断实情，紧急调配驰援补给队。',
                  access: {
                    org_ids: ['w_chisha__org_caravan'],
                    place_ids: ['w_chisha__loc_red_oasis'],
                  },
                },
                public_open: {
                  medium: '绿洲公报',
                  public_basis: '赤砂绿洲站公开张贴航道停运告示并由商队广播通知',
                  headline: '青穹东港海啸阻断商路，绿洲驿站暂缓驼队发车',
                  summary: '绿洲市集公开告示称青穹东港遭遇罕见海啸，近期前往东港的驼队暂缓启程并改由护航队支援。',
                  scheduled_time: null,
                },
                expires_time: { day: 15, minute: 720 },
                source_ripple_id: ripB.id,
              },
              {
                op: 'spawn',
                id: 'pulse_c_rift_echo',
                stage: 'escalating',
                topic_label: '潮汐观测守望院捕捉异界巨变余波',
                entity_ids: ['w_chaoxi__p_lanxi'],
                place_ids: ['w_chaoxi__loc_echo_rift'],
                org_ids: ['w_chaoxi__org_rift_observatory'],
                secret_truth: '潮汐观测守望院的深潮回声水晶捕捉到青穹东港界域崩塌引发的高阶跨界震荡波纹。',
                circle_scoped: {
                  medium: '观测院星录',
                  headline: '回声水晶捕捉到异界海境高阶崩塌余波',
                  summary: '澜汐向观测守望院呈报高频潮汐共振读数，确认异界主港突发全境级天灾。',
                  access: {
                    org_ids: ['w_chaoxi__org_rift_observatory'],
                    place_ids: ['w_chaoxi__loc_echo_rift'],
                  },
                },
                // Intentionally provide a valid public_open to prove M27 hard-locks it to null for high_tier_leak!
                public_open: mockPublicOpenForC,
                expires_time: { day: 15, minute: 720 },
                source_ripple_id: ripC.id,
              },
            ],
            agendas: [],
            cross_relations: [
              {
                a: 'p_linlan',
                b: 'w_chisha__p_shayan',
                relation: '跨界潮灾应急护航盟友',
                view_a: '认可沙彦在潮灾后第一时间调遣赤砂商队驰援东港的担当。',
                view_b: '敬佩林岚在港务崩塌之际仍稳住跨界航图与商队撤离路线。',
                source_ripple_id: ripB.id,
              },
              // Intentional duplicate in same batch to verify Gate 6 in-batch dedup
              {
                a: 'p_linlan',
                b: 'w_chisha__p_shayan',
                relation: '跨界潮灾应急护航盟友',
                view_a: '重复条目应被幂等拦截。',
                view_b: '重复条目应被幂等拦截。',
                source_ripple_id: ripB.id,
              },
            ],
          };
        };

        model.nextLivingWorld = makeLivingWorldResponse;
        const callsBefore = model.calls.filter((c) => c.task === 'living_world').length;
        const evolve1 = await engine.evolveLivingWorld();
        const callsAfter1 = model.calls.filter((c) => c.task === 'living_world').length;

        const c = engine.campaign();
        const reduced1 = reduceLivingWorld(c?.livingWorld, c?.manifest || [], engine.current.replay, engine.storyNow());
        const lwView1 = engine.livingWorldView(true);
        const pulseB = (reduced1?.pulses || []).find((p) => p.id === 'pulse_b_harbor_shock') || null;
        const pulseC = (reduced1?.pulses || []).find((p) => p.id === 'pulse_c_rift_echo') || null;
        const pulseBView = (lwView1?.pulses || []).find((p) => p.id === 'pulse_b_harbor_shock') || null;
        const pulseCView = (lwView1?.pulses || []).find((p) => p.id === 'pulse_c_rift_echo') || null;

        const storyRels1 = engine.relationshipMap('story', true, false);
        const crossManuals1 = (engine.campaign()?.manualRecords || []).filter((m) => Boolean(m.convergenceRippleId));

        // Second evolveLivingWorld() call returning exact same cross_relations to prove cross-tick idempotency
        const evolve2 = await engine.evolveLivingWorld();
        model.nextLivingWorld = null;
        const storyRels2 = engine.relationshipMap('story', true, false);
        const crossManuals2 = (engine.campaign()?.manualRecords || []).filter((m) => Boolean(m.convergenceRippleId));

        const lwDataJson = JSON.stringify({
          registry: lwCapturedInputs[0]?.registry || [],
          hard_register: lwCapturedInputs[0]?.hard_register || [],
          cross_world_ripples: lwCapturedInputs[0]?.cross_world_ripples || [],
          unavailable_entities: lwCapturedInputs[0]?.unavailable_entities || [],
        });
        // Check strictly 0 World D entities, places, orgs, or native events in living_world input (synthetic convergence junction event is allowed in hard_register as anti-spoiler guardrail)
        const worldDLeakInLwInput = ['霜原极光圣坛', '霜原寒晶法典', '霜原冬至寒晶立约', '霜原冰灯初祭', '霜原寒晶议会', '霜衡', 'w_shuangyuan__'].filter((w) => lwDataJson.includes(w));

        return {
          evolve1,
          evolve2,
          livingWorldCallsFirst: callsAfter1 - callsBefore,
          mockCPublicOpenValidStandalone,
          worldDLeakInLwInput,
          lwInputRippleTargets: (lwCapturedInputs[0]?.cross_world_ripples || []).map((r) => r.target_world),
          rawBatchOpsCount: (c?.livingWorld?.batches || []).map((b) => ({ id: b.id, ops: b.ops.length, anchor: b.anchor.messageId, basis: b.basisStateHash })),
          reducedPulseIds: (reduced1?.pulses || []).map((p) => p.id),
          viewPulseIds: (lwView1?.pulses || []).map((p) => p.id),
          pulseB: pulseB
            ? {
                id: pulseB.id,
                sourceRippleId: pulseB.sourceRippleId ?? null,
                targetWorldKeys: pulseB.targetWorldKeys ?? [],
                hasPublicOpen: Boolean(pulseB.publicOpen),
                publicHeadline: pulseB.publicOpen?.headline ?? null,
                hasCircleScoped: Boolean(pulseB.circleScoped),
                inView: Boolean(pulseBView),
              }
            : null,
          pulseC: pulseC
            ? {
                id: pulseC.id,
                sourceRippleId: pulseC.sourceRippleId ?? null,
                targetWorldKeys: pulseC.targetWorldKeys ?? [],
                hasPublicOpen: Boolean(pulseC.publicOpen),
                hasCircleScoped: Boolean(pulseC.circleScoped),
                circleHeadline: pulseC.circleScoped?.headline ?? null,
                inView: Boolean(pulseCView),
              }
            : null,
          storyRelsAfterFirst: storyRels1.rows.map((r) => ({ ids: r.ids, a: r.a, b: r.b, bond: r.bond, source: r.source })),
          crossManualCountAfterFirst: crossManuals1.length,
          storyRelsAfterSecond: storyRels2.rows.map((r) => ({ ids: r.ids, a: r.a, b: r.b, bond: r.bond, source: r.source })),
          crossManualCountAfterSecond: crossManuals2.length,
        };
      }

      function mountScenarioAGraphPanel() {
        if (!scenarioACtx) throw new Error('scenarioACtx not initialized');
        const { engine } = scenarioACtx;
        destroyPanel();
        savedPrefs = { spacetime3d: false };
        activePanel = new GraphPanel(
          () => timelineData(engine),
          (v) => {
            const camp = engine.campaign();
            if (camp) camp.uiPreferences.spoilers = v;
          },
          async () => {},
          () => [],
          (sp) => engine.membershipView(sp),
          (sp) => engine.natureView(sp),
          (spoilers, scope, includeCanonBase) => engine.relationshipMap(scope, spoilers, includeCanonBase),
        );
        activePanel.setHeaderAddon((slot) => mountWorkspaceNav(slot, 'graph'));
        activePanel.configureView(savedPrefs, (patch) => {
          savedPrefs = { ...savedPrefs, ...patch };
        });
        activePanel.getConvergence = () => engine.getConvergence();
        activePanel.getCrossWorldRipples = (spoilers) => engine.crossWorldRipples({ includePendingInFlight: spoilers });
        activePanel.livingWorld = (spoilers) => engine.livingWorldView(spoilers);
        activePanel.toggle(true);
        return true;
      }

      async function runScenarioADeleteFloorRollback() {
        if (!scenarioACtx) throw new Error('scenarioACtx not initialized');
        const { engine, host, model, hardIdB, userFloorCountBefore } = scenarioACtx;
        destroyPanel();

        const llmBefore = model.calls.length;
        // Remove the cataclysm GM reply and user prompt back to pre-cataclysm transcript
        while (host.chat.length > userFloorCountBefore) {
          host.removeLast();
        }
        await engine.reconcile('delete');
        const llmAfter = model.calls.length;

        const ripplesAfterRollback = engine.crossWorldRipples();
        const lwViewAfterRollback = engine.livingWorldView(true);
        const crossPulsesAfterRollback = (lwViewAfterRollback?.pulses || []).filter((p) => Boolean(p.sourceRippleId));
        const storyRelsAfterRollback = engine.relationshipMap('story', true, false);
        const activeRelationLedgerAfterRollback = (engine.current?.replay?.ledger || []).filter((r) => r.kind === 'relation');
        const pack = engine.current.index.pack;
        const state = engine.current.replay.state;
        const erosionAfterRollback = evaluateCausalErosion(pack, state, hardIdB, 'causal', engine.storyNow());

        return {
          replayIssue: engine.current?.replay?.issue ?? null,
          llmCallsDuringRollback: llmAfter - llmBefore,
          ripplesCount: ripplesAfterRollback.length,
          totalActivePulsesCount: lwViewAfterRollback?.pulses?.length ?? 0,
          crossPulsesCount: crossPulsesAfterRollback.length,
          storyRelsCount: storyRelsAfterRollback.rows.length,
          activeRelationLedgerCount: activeRelationLedgerAfterRollback.length,
          erosionAfterRollback: {
            tier: erosionAfterRollback.tier,
            effective: erosionAfterRollback.effective,
            semanticStatus: erosionAfterRollback.semantic?.status ?? null,
          },
        };
      }

      // -----------------------------------------------------------------------------------------
      // SCENARIO B: 8-World Dual-Ring Concentric 3D Constellation + Pulse Ripples + Axial Clip

      function initEightWorld3D() {
        destroyPanel();
        closeWorldConvergenceModal();
        loaderPromise = null;

        const packs = buildEightOriginalPacks();
        const SPLIT_CHISHA = tickOf(25, 12);

        const woven8 = weaveWorldPacks(
          [
            { worldKey: 'main', isPrimary: true, pack: packs[0], label: '青穹港历', colorHex: DEFAULT_WORLD_COLORS[0] },
            { worldKey: 'chisha', isPrimary: false, pack: packs[1], label: '赤砂商盟', colorHex: DEFAULT_WORLD_COLORS[1], splitAtTick: SPLIT_CHISHA },
            { worldKey: 'xingwu', isPrimary: false, pack: packs[2], label: '星雾尖塔', colorHex: DEFAULT_WORLD_COLORS[2] },
            { worldKey: 'chaoxi', isPrimary: false, pack: packs[3], label: '潮汐裂谷', colorHex: DEFAULT_WORLD_COLORS[3] },
            { worldKey: 'shuangyuan', isPrimary: false, pack: packs[4], label: '霜原议会', colorHex: DEFAULT_WORLD_COLORS[4] },
            { worldKey: 'yunjing', isPrimary: false, pack: packs[5], label: '云境钟城', colorHex: DEFAULT_WORLD_COLORS[5] },
            { worldKey: 'jinhuo', isPrimary: false, pack: packs[6], label: '烬火铸域', colorHex: DEFAULT_WORLD_COLORS[6] },
            { worldKey: 'muyu', isPrimary: false, pack: packs[7], label: '暮羽星庭', colorHex: DEFAULT_WORLD_COLORS[7] },
          ],
          [
            {
              id: 'link_chisha',
              kind: 'full_merge',
              fromWorldKey: 'main',
              toWorldKey: 'chisha',
              timing: 'present',
              atTick: tickOf(14, 12),
              omenSpanMinutes: 2 * DAY,
              title: '青穹与赤砂全面合流',
            },
            {
              id: 'link_xingwu',
              kind: 'bridge_portal',
              fromWorldKey: 'main',
              toWorldKey: 'xingwu',
              timing: 'present',
              atTick: tickOf(6, 10),
              title: '星雾跨界通道开启',
              anchors: [{ worldKey: 'main', entityId: 'loc_east_port', label: '青穹东港光门锚点' }],
            },
            {
              id: 'link_chaoxi',
              kind: 'high_tier_leak',
              fromWorldKey: 'main',
              toWorldKey: 'chaoxi',
              timing: 'present',
              atTick: tickOf(7, 9),
              title: '潮汐裂谷高阶渗透',
            },
            {
              id: 'link_shuangyuan',
              kind: 'bridge_portal',
              fromWorldKey: 'main',
              toWorldKey: 'shuangyuan',
              timing: 'present',
              atTick: tickOf(8, 10),
              title: '霜原极光跨界通道',
              anchors: [{ worldKey: 'main', entityId: 'loc_east_port', label: '东港极光锚点' }],
            },
            {
              id: 'link_yunjing',
              kind: 'full_merge',
              fromWorldKey: 'main',
              toWorldKey: 'yunjing',
              timing: 'present',
              atTick: tickOf(16, 12),
              title: '云境钟城全面合流',
            },
            {
              id: 'link_jinhuo',
              kind: 'high_tier_leak',
              fromWorldKey: 'main',
              toWorldKey: 'jinhuo',
              timing: 'present',
              atTick: tickOf(9, 10),
              title: '烬火铸域高阶渗透',
            },
            {
              id: 'link_muyu',
              kind: 'bridge_portal',
              fromWorldKey: 'main',
              toWorldKey: 'muyu',
              timing: 'present',
              atTick: tickOf(10, 10),
              title: '暮羽风帆跨界通道',
              anchors: [{ worldKey: 'main', entityId: 'loc_east_port', label: '风帆驿站锚点' }],
            },
          ],
        );

        if (!woven8.ok || !woven8.loaded || !woven8.config) {
          throw new Error('8-world weaveWorldPacks failed: ' + JSON.stringify(woven8.errors));
        }

        // Build real deterministic WorldState with occurred global + regional events so propagateCrossWorldRipples
        // computes genuine global (gold), regional (cyan), and high_tier_leak (violet) cross-world ripples!
        const nowTick = tickOf(23, 12);
        const boot = buildBootstrap(woven8.loaded, tickOf(1, 8));
        const syntheticLedger = [
          ...boot.records,
          {
            recordId: 'rec_m27_cataclysm',
            seq: boot.records.length + 1,
            branchId: 'br_m27_8w',
            kind: 'event',
            storyTime: { lo: tickOf(12, 10), hi: tickOf(12, 10), precision: 'minute' },
            sourceRefs: [],
            factsSetOrUnset: [],
            eventOccurrenceIds: ['occ_m27_cataclysm'],
            visibility: { mode: 'public', knower_ids: [] },
            summary: '青穹东港灭世潮灾与界域裂变',
            evidenceKind: 'adjudication',
            packEventId: 'a_ev_cataclysm',
            disposition: 'occurred',
            occurrences: [
              {
                occurrenceId: 'occ_m27_cataclysm',
                seq: boot.records.length + 1,
                title: '青穹东港灭世潮灾与界域裂变',
                account: '青穹东港外海突发灭世天灾与时空裂隙，海啸与界域崩塌瞬间震动多界航道枢纽。',
                actors: ['p_linlan', 'p_shenhe', 'org_chenxi', 'org_harbor_court'],
                affected: ['world_w1', 'loc_east_port'],
                locations: ['loc_east_port'],
                time: { lo: tickOf(12, 10), hi: tickOf(12, 10), precision: 'minute' },
                causes: [],
                outcome: [],
                packEventId: 'a_ev_cataclysm',
                visibility: { mode: 'public', knower_ids: [] },
                origin: 'gm',
                recordId: 'rec_m27_cataclysm',
              },
            ],
          },
          {
            recordId: 'rec_m27_regional',
            seq: boot.records.length + 2,
            branchId: 'br_m27_8w',
            kind: 'event',
            storyTime: { lo: tickOf(22, 11), hi: tickOf(22, 11), precision: 'minute' },
            sourceRefs: [],
            factsSetOrUnset: [],
            eventOccurrenceIds: ['occ_m27_regional'],
            visibility: { mode: 'public', knower_ids: [] },
            summary: '青穹港务区全城戒严封锁',
            evidenceKind: 'adjudication',
            packEventId: 'a_ev_regional',
            disposition: 'occurred',
            occurrences: [
              {
                occurrenceId: 'occ_m27_regional',
                seq: boot.records.length + 2,
                title: '青穹港务区全城戒严封锁',
                account: '青穹航联与远洋港务院发布全城戒严与航道封锁令，紧急管控双界货流。',
                actors: ['p_linlan', 'org_chenxi', 'org_harbor_court'],
                affected: ['loc_east_port'],
                locations: ['loc_east_port'],
                time: { lo: tickOf(22, 11), hi: tickOf(22, 11), precision: 'minute' },
                causes: ['occ_m27_cataclysm'],
                outcome: [],
                packEventId: 'a_ev_regional',
                visibility: { mode: 'public', knower_ids: [] },
                origin: 'gm',
                recordId: 'rec_m27_regional',
              },
            ],
          },
        ];
        const state8 = reduce(woven8.loaded, syntheticLedger);
        const ripples8 = propagateCrossWorldRipples(woven8.loaded, state8, woven8.config, nowTick, {
          includePendingInFlight: true,
          maxRipples: 16,
        });

        const origin8 = parseOriginLabel(woven8.loaded.pack.calendar?.origin_label) || { y: 2026, m: 6, d: 1 };
        const graph8 = packGraph(woven8.loaded, origin8);
        graph8.nowTick = nowTick;

        const sceneModel8 = buildSpacetimeSceneModel(graph8, {
          mode: 'current',
          spoilers: true,
          convergence: woven8.config,
          ripples: ripples8,
        });

        savedPrefs = { spacetime3d: true };
        activePanel = new GraphPanel(
          () => ({ pack: graph8, current: graph8, spoilers: true }),
          () => {},
        );
        activePanel.setHeaderAddon((slot) => mountWorkspaceNav(slot, 'graph'));
        activePanel.configureView(savedPrefs, (patch) => {
          savedPrefs = { ...savedPrefs, ...patch };
        });
        activePanel.getConvergence = () => woven8.config;
        activePanel.getCrossWorldRipples = () => ripples8;
        activePanel.onOpenConvergence = () => {};
        activePanel.loadSpacetime3D = () => {
          if (!loaderPromise) {
            const url = new URL('/spacetime-3d.mjs', location.origin).href;
            loaderPromise = import(url);
          }
          return loaderPromise;
        };
        activePanel.toggle(true);

        const catEv = sceneModel8.events.find((e) => e.id === 'a_ev_cataclysm') || null;
        const regEv = sceneModel8.events.find((e) => e.id === 'a_ev_regional') || null;
        scenarioBCtx = { woven8, ripples8, sceneModel8, graph8 };

        return {
          worldCount: woven8.config.worlds.length,
          conduitCount: sceneModel8.conduits.length,
          conduitIds: sceneModel8.conduits.map((c) => c.id),
          portalKinds: [...new Set((sceneModel8.portalLinks || []).map((p) => p.kind))],
          ripplesCount: ripples8.length,
          rippleRadii: [...new Set(ripples8.map((r) => r.radius))],
          rippleLinkKinds: [...new Set(ripples8.map((r) => r.linkKind))],
          rippleArcsCount: sceneModel8.rippleArcs?.length ?? 0,
          cataclysmEvent: catEv ? { id: catEv.id, title: catEv.title, u: catEv.u, conduitId: catEv.conduitId } : null,
          regionalEvent: regEv ? { id: regEv.id, title: regEv.title, u: regEv.u, conduitId: regEv.conduitId } : null,
          cataclysmOutgoingRipples: (sceneModel8.rippleArcs || []).filter((a) => a.sourceEventId === 'a_ev_cataclysm').map((a) => ({
            id: a.id,
            toConduitId: a.toConduitId,
            targetWorldLabel: a.targetWorldLabel,
            radius: a.radius,
            linkKind: a.linkKind,
          })),
        };
      }

      // -----------------------------------------------------------------------------------------
      // SCENARIO C: 8-World Collapsible Convergence Composer Modal E2E

      async function setupEightWorldComposerModal() {
        destroyPanel();
        closeWorldConvergenceModal();

        // Wipe IndexedDB mother pack store for deterministic 8-pack count
        await new Promise((res) => {
          try {
            const req = indexedDB.deleteDatabase(MOTHER_PACK_DB_NAME);
            req.onsuccess = () => res();
            req.onerror = () => res();
            req.onblocked = () => res();
          } catch {
            res();
          }
        });

        const packs = buildEightOriginalPacks();
        const savedMetas = [];
        for (let i = 0; i < packs.length; i++) {
          const res = await saveMotherPack(JSON.stringify(packs[i]), {
            sourceKind: 'upload',
            colorHex: DEFAULT_WORLD_COLORS[i % DEFAULT_WORLD_COLORS.length],
          });
          if (!res.ok) {
            throw new Error('saveMotherPack failed for pack #' + i + ': ' + JSON.stringify(res));
          }
          savedMetas.push(res.meta);
        }

        const idbCount = await new Promise((res, rej) => {
          const req = indexedDB.open(MOTHER_PACK_DB_NAME, 1);
          req.onerror = () => rej(req.error);
          req.onsuccess = () => {
            const db = req.result;
            const tx = db.transaction(MOTHER_PACK_STORE_NAME, 'readonly');
            const cReq = tx.objectStore(MOTHER_PACK_STORE_NAME).count();
            cReq.onerror = () => { db.close(); rej(cReq.error); };
            cReq.onsuccess = () => {
              const cnt = cReq.result;
              db.close();
              res(cnt);
            };
          };
        });

        const listed = await listMotherPacks();
        const model = new DeterministicM27Model();
        const host = new MemoryHost(model, 'm27-composer-unbound');
        const unboundEngine = new CanonEngine(host, { taskTimeoutMs: 5000, draftTimeoutMs: 5000 });

        scenarioCCtx = { model, host, unboundEngine, savedMetas };

        openWorldConvergenceModal({
          engine: unboundEngine,
          initialTab: 'forge',
          onOpenGraph3D: () => {},
        });

        return {
          maxConvergenceWorlds: MAX_CONVERGENCE_WORLDS,
          defaultColorsCount: DEFAULT_WORLD_COLORS.length,
          idbCount,
          listedCount: listed.length,
          llmCalls: model.calls.length,
          savedIds: savedMetas.map((m) => ({ id: m.id, title: m.title })),
        };
      }

      // -----------------------------------------------------------------------------------------
      // SCENARIO D: Live-Playtest 5-Fix Regression (Big-Org 0-FP, 0-Floor Spoiler Preview + Same-Trunk
      // Arc, Duplicate Mother-Pack Blocking, 0-Floor 1-Click Secondary Removal, 2-Step Guide & Opaque Banner)

      let scenarioDCtx = null;

      async function setupScenarioDZeroFloorPreview() {
        destroyPanel();
        closeWorldConvergenceModal();

        const packs = buildEightOriginalPacks();
        const primary = packs[0]; // 青穹港历 (has a_ev_cataclysm at Day 12)
        const secondary = packs[1]; // 赤砂商盟
        const third = packs[2]; // 潮汐裂谷

        // 1. Verify big-org (12 members) ordinary daily event produces 0 cross-world ripples in browser runtime
        const bigOrgPack = structuredClone(primary);
        const bigMembers = [];
        for (let i = 1; i <= 12; i++) {
          const mid = 'p_patrol_' + i;
          bigMembers.push(mid);
          bigOrgPack.entities.push({
            id: mid,
            name: '巡逻员' + i,
            aliases: [],
            kind: 'person',
            static_description: '普通街道巡逻成员。',
            source_refs: ['src_w1'],
          });
          bigOrgPack.initial_state.facts.push({
            fact: { entity_id: mid, predicate: 'exists', value: true },
            source_refs: ['src_w1'],
            note: '',
          });
        }
        bigOrgPack.entities.push({
          id: 'org_big_watch',
          name: '港务风纪监察团',
          aliases: [],
          kind: 'organization',
          static_description: '12人大型城市治安巡逻组织。',
          source_refs: ['src_w1'],
        });
        bigOrgPack.initial_state.facts.push(
          { fact: { entity_id: 'org_big_watch', predicate: 'exists', value: true }, source_refs: ['src_w1'], note: '' },
          { fact: { entity_id: 'org_big_watch', predicate: 'leader', value: 'p_linlan' }, source_refs: ['src_w1'], note: '' },
          { fact: { entity_id: 'org_big_watch', predicate: 'members', value: bigMembers }, source_refs: ['src_w1'], note: '' },
        );
        const dailyWoven = weaveWorldPacks(
          [
            { worldKey: 'main', isPrimary: true, pack: bigOrgPack, label: '青穹港历' },
            { worldKey: 'chisha', isPrimary: false, pack: secondary, label: '赤砂商盟' },
          ],
          [{ id: 'link_daily', kind: 'full_merge', fromWorldKey: 'main', toWorldKey: 'chisha', timing: 'past', atTick: tickOf(0, 8) }],
        );
        const dailyBoot = buildBootstrap(dailyWoven.loaded, tickOf(0, 8));
        const dailyState = reduce(dailyWoven.loaded, [
          ...dailyBoot.records.map((r, i) => ({ ...r, sequence: i + 1, branchId: 'd', commitId: 'd_b_' + i })),
          {
            recordId: 'rec_daily_meal',
            sequence: dailyBoot.records.length + 1,
            branchId: 'd',
            commitId: 'd_meal',
            kind: 'world_event',
            storyTime: { lo: tickOf(3, 12), hi: tickOf(3, 12), precision: 'minute' },
            sourceRefs: [],
            factsSetOrUnset: [],
            eventOccurrenceIds: ['occ_daily_meal'],
            visibility: { mode: 'public', knower_ids: [] },
            summary: '向巡逻成员说明待餐并聊搬家',
            evidenceKind: 'direct',
            occurrences: [
              {
                occurrenceId: 'occ_daily_meal',
                seq: dailyBoot.records.length + 1,
                title: '向巡逻成员说明待餐并聊搬家',
                account: '在街头餐馆向巡逻成员说明合餐，同伴悄声聊起搬家琐事。',
                actors: ['p_shenhe', 'org_big_watch', 'p_patrol_1', 'p_patrol_2', 'p_patrol_3'],
                affected: ['p_shenhe'],
                locations: ['loc_east_port'],
                time: { lo: tickOf(3, 12), hi: tickOf(3, 12), precision: 'minute' },
                causes: [],
                outcome: [],
                visibility: { mode: 'public', knower_ids: [] },
                origin: 'gm',
                recordId: 'rec_daily_meal',
              },
            ],
          },
        ]);
        const dailyRipples = propagateCrossWorldRipples(dailyWoven.loaded, dailyState, dailyWoven.config, tickOf(4, 12), {
          includePendingInFlight: true,
        });

        // 2. Wipe Mother Pack Library & save 3 standalone worlds (primary + secondary + third)
        await new Promise((res) => {
          try {
            const req = indexedDB.deleteDatabase(MOTHER_PACK_DB_NAME);
            req.onsuccess = () => res();
            req.onerror = () => res();
            req.onblocked = () => res();
          } catch {
            res();
          }
        });
        const mPrimary = await saveMotherPack(JSON.stringify(primary), { sourceKind: 'current', colorHex: DEFAULT_WORLD_COLORS[0] });
        const mSecondary = await saveMotherPack(JSON.stringify(secondary), { sourceKind: 'upload', colorHex: DEFAULT_WORLD_COLORS[1] });
        const mThird = await saveMotherPack(JSON.stringify(third), { sourceKind: 'upload', colorHex: DEFAULT_WORLD_COLORS[2] });
        if (!mPrimary.ok || !mSecondary.ok || !mThird.ok) {
          throw new Error('Failed saving Scenario D mother packs');
        }

        // 3. Bind a 0-floor single-world campaign and apply mid-game full_merge at past tick Day 0 08:00
        const model = new DeterministicM27Model();
        const host = new MemoryHost(model, 'm27-zero-floor-conv');
        const engine = new CanonEngine(host, { taskTimeoutMs: 5000, draftTimeoutMs: 5000 });
        await engine.bind(JSON.stringify(primary), {
          startTick: tickOf(0, 8),
          mode: 'new',
          originDate: { y: 2026, m: 6, d: 1 },
        });
        await engine.reconcile('init');

        const woven2 = weaveWorldPacks(
          [
            { worldKey: 'main', isPrimary: true, pack: primary, label: '青穹港历', packHash: mPrimary.meta.hash },
            { worldKey: 'chisha', isPrimary: false, pack: secondary, label: '赤砂商盟', packHash: mSecondary.meta.hash },
          ],
          [
            {
              id: 'link_d_merge',
              kind: 'full_merge',
              fromWorldKey: 'main',
              toWorldKey: 'chisha',
              timing: 'past',
              atTick: tickOf(0, 8),
            },
          ],
        );
        if (!woven2.ok || !woven2.packText || !woven2.config) {
          throw new Error('Scenario D weave failed: ' + JSON.stringify(woven2.errors));
        }
        await engine.applyConvergence(woven2.packText, woven2.config, {
          addedWorldKeys: ['chisha'],
          mergeTick: tickOf(0, 8),
        });

        // Verify domain hard duplicate rejection against existingWorlds too
        const dupDomain = weaveWorldPacks(
          [
            { worldKey: 'main', isPrimary: true, pack: woven2.pack, label: '青穹港历', packHash: woven2.loaded.hash },
            { worldKey: 'chisha2', isPrimary: false, pack: secondary, label: '赤砂商盟', packHash: mSecondary.meta.hash },
          ],
          [{ id: 'link_dup', kind: 'full_merge', fromWorldKey: 'main', toWorldKey: 'chisha2', timing: 'present', atTick: tickOf(1, 8) }],
          { existingWorlds: engine.getConvergence().worlds },
        );

        let spoilersOn = false;
        const mountZeroFloorGraph = () => {
          destroyPanel();
          const origin = parseOriginLabel(woven2.loaded.pack.calendar?.origin_label) || { y: 2026, m: 6, d: 1 };
          const curGraph = packGraph(woven2.loaded, origin);
          curGraph.nowTick = tickOf(0, 8);
          savedPrefs = { spacetime3d: true };
          activePanel = new GraphPanel(
            () => ({ pack: curGraph, current: curGraph, spoilers: spoilersOn }),
            () => {},
          );
          activePanel.setHeaderAddon((slot) => mountWorkspaceNav(slot, 'graph'));
          activePanel.configureView(savedPrefs, (patch) => {
            savedPrefs = { ...savedPrefs, ...patch };
          });
          activePanel.getConvergence = () => engine.getConvergence();
          activePanel.getCrossWorldRipples = (sp, playedOnly) =>
            engine.crossWorldRipples({
              includePendingInFlight: sp,
              includeCanonPreview: Boolean(sp && !playedOnly),
            });
          activePanel.onOpenConvergence = () => {};
          activePanel.loadSpacetime3D = () => {
            if (!loaderPromise) {
              const url = new URL('/spacetime-3d.mjs', location.origin).href;
              loaderPromise = import(url);
            }
            return loaderPromise;
          };
          activePanel.toggle(true);
        };

        mountZeroFloorGraph();
        const previewWhenBlind = engine.crossWorldRipples({ includePendingInFlight: false, includeCanonPreview: false });
        const previewWhenSpoiler = engine.crossWorldRipples({ includePendingInFlight: true, includeCanonPreview: true });
        const origin2 = parseOriginLabel(woven2.loaded.pack.calendar?.origin_label) || { y: 2026, m: 6, d: 1 };
        const graph2 = packGraph(woven2.loaded, origin2);
        graph2.nowTick = tickOf(0, 8);
        const spoilerScene = buildSpacetimeSceneModel(graph2, {
          mode: 'current',
          spoilers: true,
          convergence: engine.getConvergence(),
          ripples: previewWhenSpoiler,
        });
        const catEv = spoilerScene.events.find((e) => e.id === 'a_ev_cataclysm') || null;
        const catArc = (spoilerScene.rippleArcs || []).find((a) => a.sourceEventId === 'a_ev_cataclysm') || null;

        scenarioDCtx = {
          engine,
          model,
          host,
          setSpoilers(val) {
            spoilersOn = Boolean(val);
            mountZeroFloorGraph();
          },
          openMidgameComposer() {
            destroyPanel();
            closeWorldConvergenceModal();
            openWorldConvergenceModal({
              engine,
              initialTab: 'forge',
              onMerged: () => {},
              onImportBackup: () => {},
              onUnbindCampaign: () => {},
            });
          },
        };

        return {
          dailyBigOrgRippleCount: dailyRipples.length,
          dupDomainRejected: !dupDomain.ok,
          floorCount: engine.storyMessageSummary().count,
          userFloorCount: engine.storyMessageSummary().userCount,
          blindRippleCount: previewWhenBlind.length,
          spoilerPreviewCount: previewWhenSpoiler.length,
          allPreviewFlag: previewWhenSpoiler.length > 0 && previewWhenSpoiler.every((r) => r.isPreview === true && r.arrived === false),
          catEventU: catEv ? catEv.u : null,
          catArcSameTrunk: Boolean(catArc && catArc.fromConduitId === catArc.toConduitId && catArc.isPreview === true),
        };
      }

      // -----------------------------------------------------------------------------------------
      // SCENARIO E: Cross-Era (~921 Years Apart) Time-Range Display + Mismatch Alert + 1-Click
      //             Quick-Align to Main Plot + Quick-Fill Anchor Preset Buttons

      async function setupScenarioECrossEraAlignment() {
        destroyPanel();
        closeWorldConvergenceModal();

        const modernEvents = [
          { id: 'mev_early', title: '千禧前序纪事', day: 10, hour: 9, classification: 'FREE', summary: '世纪初的早期背景注记。', entityIds: ['p_m1'] },
          { id: 'mev_1', title: '星穹学都初夏开学', day: 7060, hour: 9, classification: 'SOFT', summary: '2019年5月主线拉开序幕。', entityIds: ['p_m1'] },
          { id: 'mev_2', title: '学都环轨实验风波', day: 7180, hour: 10, classification: 'HARD', summary: '主线中期关键测试启动。', entityIds: ['p_m1'], outcomePred: 'milestone_done' },
          { id: 'mev_3', title: '星港联防演习', day: 7300, hour: 11, classification: 'SOFT', summary: '2020年初学都举行联合演习。', entityIds: ['p_m1'] },
          { id: 'mev_4', title: '深空信号校准', day: 7420, hour: 14, classification: 'SOFT', summary: '观测站捕获异常频段。', entityIds: ['p_m1'] },
          { id: 'mev_5', title: '仲秋都市庆典', day: 7549, hour: 9, classification: 'SOFT', summary: '2020年9月庆典启幕。', entityIds: ['p_m1'] },
          { id: 'mev_6', title: '冬至核心协议', day: 7620, hour: 16, classification: 'SOFT', summary: '各学院签署联合议定书。', entityIds: ['p_m1'] },
          { id: 'mev_7', title: '新年轨道启航', day: 7680, hour: 10, classification: 'FREE', summary: '2021年初新阶段开启。', entityIds: ['p_m1'] },
        ];
        const packModern = makeWorldPack({
          packId: 'era-modern-city-e2e',
          title: '星穹学都',
          description: '跨越 2000–2021、主线密集在 2019–2021 的近未来都市世界。',
          originLabel: '2000-01-01',
          sourceId: 'src_modern_e',
          worldEntityId: 'world_modern_e',
          worldName: '星穹学都域',
          placeId: 'loc_modern_e',
          placeName: '星穹中央广场',
          persons: [{ id: 'p_m1', name: '澄空', desc: '星穹学都观测员。' }],
          orgs: [{ id: 'org_m1', name: '学都天文会', desc: '负责都市观测网络。' }],
          arcId: 'arc_modern_e',
          arcTitle: '星穹近世篇',
          eventsSpec: modernEvents,
          coverageEndDay: 7700,
        });

        const ancientEvents = [
          { id: 'aev_ancient', title: '旧历奠基碑刻', day: 10, hour: 8, classification: 'FREE', summary: '1038年远古旧史开端。', entityIds: ['p_a1'] },
          { id: 'aev_1', title: '泰岳冬盟初立', day: 21520, hour: 9, classification: 'SOFT', summary: '1096年12月主线正式开篇。', entityIds: ['p_a1'] },
          { id: 'aev_2', title: '铁轨移动城启程', day: 21820, hour: 10, classification: 'HARD', summary: '1097年移动城邦跨越荒原。', entityIds: ['p_a1'], outcomePred: 'milestone_done' },
          { id: 'aev_3', title: '矿脉风暴应急令', day: 22120, hour: 12, classification: 'SOFT', summary: '1098年矿区发布防灾令。', entityIds: ['p_a1'] },
          { id: 'aev_4', title: '霜岭商路复通', day: 22450, hour: 11, classification: 'SOFT', summary: '1099年北境商路恢复。', entityIds: ['p_a1'] },
          { id: 'aev_5', title: '高塔议会表决', day: 22780, hour: 15, classification: 'SOFT', summary: '1100年各方城邦代表集会。', entityIds: ['p_a1'] },
          { id: 'aev_6', title: '边境灯塔合鸣', day: 23080, hour: 14, classification: 'SOFT', summary: '1101年荒原灯塔全线贯通。', entityIds: ['p_a1'] },
          { id: 'aev_7', title: '岁末星火大典', day: 23345, hour: 18, classification: 'FREE', summary: '1101年12月主线阶段收官。', entityIds: ['p_a1'] },
        ];
        const packAncient = makeWorldPack({
          packId: 'era-ancient-chronicle-e2e',
          title: '泰岳纪年',
          description: '总跨度 1038–1102、主线密集在 1096–1101 的移动城邦世界。',
          originLabel: '1038-01-01',
          sourceId: 'src_ancient_e',
          worldEntityId: 'world_ancient_e',
          worldName: '泰岳原野域',
          placeId: 'loc_ancient_e',
          placeName: '泰岳中枢站',
          persons: [{ id: 'p_a1', name: '岩岚', desc: '泰岳远行队领队。' }],
          orgs: [{ id: 'org_a1', name: '泰岳行者盟', desc: '穿行移动城邦的互助商盟。' }],
          arcId: 'arc_ancient_e',
          arcTitle: '泰岳主线纪',
          eventsSpec: ancientEvents,
          coverageEndDay: 23400,
        });

        await new Promise((res) => {
          try {
            const req = indexedDB.deleteDatabase(MOTHER_PACK_DB_NAME);
            req.onsuccess = () => res();
            req.onerror = () => res();
            req.onblocked = () => res();
          } catch {
            res();
          }
        });
        await saveMotherPack(JSON.stringify(packModern), { sourceKind: 'current', colorHex: DEFAULT_WORLD_COLORS[0] });
        const savedAncient = await saveMotherPack(JSON.stringify(packAncient), { sourceKind: 'upload', colorHex: DEFAULT_WORLD_COLORS[1] });
        if (!savedAncient.ok) throw new Error('Failed saving Scenario E secondary pack');

        const model = new DeterministicM27Model();
        const host = new MemoryHost(model, 'm27-cross-era-e2e');
        const engine = new CanonEngine(host, { taskTimeoutMs: 5000, draftTimeoutMs: 5000 });
        await engine.bind(JSON.stringify(packModern), {
          startTick: tickOf(7549, 9), // 2020-09-01 09:00
          mode: 'new',
          originDate: { y: 2000, m: 1, d: 1 },
        });
        await engine.reconcile('init');

        openWorldConvergenceModal({
          engine,
          initialTab: 'forge',
          onMerged: () => {},
        });

        return {
          secondaryMotherId: savedAncient.meta.id,
        };
      }

      // SCENARIO E2: 2,000-Year Span (AD 0001..2021) x Ancient Chronicle (1038..1102)
      // Editor-Style Dual-Track: Focus Mainline (>=50% width), Hover Crosshair + Event Comparison,
      // Lower-Track Drag Alignment & Reverse Form Sync, Bridge Portal Rate-Handle Drag vs Full Merge 0 Handles.
      async function setupScenarioE2TwoMillenniaDualTrack() {
        destroyPanel();
        closeWorldConvergenceModal();

        const modern2kEvents = [
          { id: 'm2k_ancient', title: '公元元年星历石碑', day: 10, hour: 8, classification: 'FREE', summary: '公元1年远古起算碑记。', entityIds: ['p_m2k'] },
          { id: 'm2k_1', title: '学园都市初夏启幕', day: 737180, hour: 9, classification: 'SOFT', summary: '2019年5月主线开篇。', entityIds: ['p_m2k'] },
          { id: 'm2k_2', title: '环轨粒子演习冲突', day: 737300, hour: 10, classification: 'HARD', summary: '2019年9月核心实验风波。', entityIds: ['p_m2k'], outcomePred: 'milestone_done' },
          { id: 'm2k_3', title: '冬港防卫联席会议', day: 737420, hour: 11, classification: 'SOFT', summary: '2020年1月各区代表会商。', entityIds: ['p_m2k'] },
          { id: 'm2k_4', title: '深空频段校准异常', day: 737540, hour: 14, classification: 'SOFT', summary: '2020年5月监测站警报。', entityIds: ['p_m2k'] },
          { id: 'm2k_5', title: '大霸星祭仲秋开幕', day: 737669, hour: 9, classification: 'SOFT', summary: '2020年9月大型盛典开幕。', entityIds: ['p_m2k'] },
          { id: 'm2k_6', title: '冬至暗潮协定签署', day: 737740, hour: 16, classification: 'SOFT', summary: '2020年11月紧急协定。', entityIds: ['p_m2k'] },
          { id: 'm2k_7', title: '新年轨塔合龙仪式', day: 737800, hour: 10, classification: 'FREE', summary: '2021年1月轨道塔合龙。', entityIds: ['p_m2k'] },
        ];
        const packModern2k = makeWorldPack({
          packId: 'era-2000yr-primary-e2e',
          title: '双千年星穹学都',
          description: '总跨度公元0001–2021、主线密集在 2019–2021 的大跨度世界。',
          originLabel: '0001-01-01',
          sourceId: 'src_modern_2k',
          worldEntityId: 'world_modern_2k',
          worldName: '星穹学都域',
          placeId: 'loc_modern_2k',
          placeName: '中央星轨站',
          persons: [{ id: 'p_m2k', name: '澄空', desc: '观测员。' }],
          orgs: [{ id: 'org_m2k', name: '星穹观测会', desc: '都市观测机构。' }],
          arcId: 'arc_modern_2k',
          arcTitle: '星穹近世主线',
          eventsSpec: modern2kEvents,
          coverageEndDay: 737850,
        });

        const ancientEvents = [
          { id: 'a2k_ancient', title: '旧历奠基碑刻', day: 10, hour: 8, classification: 'FREE', summary: '1038年远古旧史开端。', entityIds: ['p_a2k'] },
          { id: 'a2k_1', title: '泰岳冬盟初立', day: 21520, hour: 9, classification: 'SOFT', summary: '1096年12月主线正式开篇。', entityIds: ['p_a2k'] },
          { id: 'a2k_2', title: '铁轨移动城启程', day: 21820, hour: 10, classification: 'HARD', summary: '1097年移动城邦跨越荒原。', entityIds: ['p_a2k'], outcomePred: 'milestone_done' },
          { id: 'a2k_3', title: '矿脉风暴应急令', day: 22120, hour: 12, classification: 'SOFT', summary: '1098年矿区发布防灾令。', entityIds: ['p_a2k'] },
          { id: 'a2k_4', title: '霜岭商路复通', day: 22450, hour: 11, classification: 'SOFT', summary: '1099年北境商路恢复。', entityIds: ['p_a2k'] },
          { id: 'a2k_5', title: '高塔议会表决', day: 22780, hour: 15, classification: 'SOFT', summary: '1100年各方城邦代表集会。', entityIds: ['p_a2k'] },
          { id: 'a2k_6', title: '边境灯塔合鸣', day: 23080, hour: 14, classification: 'SOFT', summary: '1101年荒原灯塔全线贯通。', entityIds: ['p_a2k'] },
          { id: 'a2k_7', title: '岁末星火大典', day: 23345, hour: 18, classification: 'FREE', summary: '1101年12月主线阶段收官。', entityIds: ['p_a2k'] },
        ];
        const packAncient2k = makeWorldPack({
          packId: 'era-2000yr-secondary-e2e',
          title: '泰岳纪年',
          description: '总跨度 1038–1102、主线密集在 1096–1101 的移动城邦世界。',
          originLabel: '1038-01-01',
          sourceId: 'src_ancient_2k',
          worldEntityId: 'world_ancient_2k',
          worldName: '泰岳原野域',
          placeId: 'loc_ancient_2k',
          placeName: '泰岳中枢站',
          persons: [{ id: 'p_a2k', name: '岩岚', desc: '领队。' }],
          orgs: [{ id: 'org_a2k', name: '泰岳行者盟', desc: '商盟。' }],
          arcId: 'arc_ancient_2k',
          arcTitle: '泰岳正篇',
          eventsSpec: ancientEvents,
          coverageEndDay: 23400,
        });

        await new Promise((res) => {
          try {
            const req = indexedDB.deleteDatabase(MOTHER_PACK_DB_NAME);
            req.onsuccess = () => res();
            req.onerror = () => res();
            req.onblocked = () => res();
          } catch {
            res();
          }
        });
        await saveMotherPack(JSON.stringify(packModern2k), { sourceKind: 'current', colorHex: DEFAULT_WORLD_COLORS[0] });
        const savedAncient = await saveMotherPack(JSON.stringify(packAncient2k), { sourceKind: 'upload', colorHex: DEFAULT_WORLD_COLORS[1] });
        if (!savedAncient.ok) throw new Error('Failed saving Scenario E2 secondary pack');

        const model = new DeterministicM27Model();
        const host = new MemoryHost(model, 'm27-2000yr-dualtrack-e2e');
        const engine = new CanonEngine(host, { taskTimeoutMs: 5000, draftTimeoutMs: 5000 });
        await engine.bind(JSON.stringify(packModern2k), {
          startTick: tickOf(737669, 9),
          mode: 'new',
          originDate: { y: 1, m: 1, d: 1 },
        });
        await engine.reconcile('init');

        openWorldConvergenceModal({
          engine,
          initialTab: 'forge',
          onMerged: () => {},
        });

        return {
          secondaryMotherId: savedAncient.meta.id,
          getLlmCalls: () => model.calls.length,
        };
      }

      window.__M27 = {
        runScenarioASetupAndCataclysm,
        runScenarioALivingWorldAndIdempotency,
        mountScenarioAGraphPanel,
        runScenarioADeleteFloorRollback,
        initEightWorld3D,
        setupEightWorldComposerModal,
        setupScenarioDZeroFloorPreview,
        setupScenarioECrossEraAlignment,
        setupScenarioE2TwoMillenniaDualTrack,
        setScenarioDSpoilers(val) {
          scenarioDCtx?.setSpoilers(val);
        },
        openScenarioDMidgameComposer() {
          scenarioDCtx?.openMidgameComposer();
        },
        getScenarioDStatus() {
          if (!scenarioDCtx) return null;
          const conv = scenarioDCtx.engine.getConvergence();
          return {
            worldCount: conv ? conv.worlds.length : 1,
            worldKeys: conv ? conv.worlds.map((w) => w.worldKey) : ['main'],
            llmCalls: scenarioDCtx.model.calls.length,
          };
        },
        getComposerLlmCalls() {
          return scenarioCCtx ? scenarioCCtx.model.calls.length : 0;
        },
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
          return Array.isArray(window.__M27_HUD_TEXTS) ? [...window.__M27_HUD_TEXTS] : [];
        },
        clearHudTexts() {
          window.__M27_HUD_TEXTS = [];
        },
        getPanelReadout() {
          const rippleChips = [...document.querySelectorAll('.st3d-ripple-list .st3d-ripple-chip')].map((el) => ({
            id: el.getAttribute('data-st3d-ripple'),
            text: (el.textContent || '').trim(),
          }));
          return {
            evTitle: (document.querySelector('.st3d-ev-title')?.textContent || '').trim(),
            isoBadge: (document.querySelector('[data-st3d-iso-badge]')?.textContent || '').trim(),
            camBadge: (document.querySelector('[data-st3d-cam]')?.textContent || '').trim(),
            rippleListPresent: Boolean(document.querySelector('.st3d-ripple-list')),
            rippleChips,
            rippleTogglePressed: document.querySelector('[data-st3d-act="toggle-ripples"]')?.getAttribute('aria-pressed') ?? null,
          };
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
        b.onResolve({ filter: /(?:^|\/)core$/ }, () => ({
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
  <title>WorldLoom M27 Cross-World Ripples & 8-World E2E</title>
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
  </style>
  <script>
    window.__M27_HUD_TEXTS = [];
    (function installHudObserver() {
      const origFillText = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
        try {
          if (this && this.canvas && this.canvas.classList && this.canvas.classList.contains('st3d-hud-canvas')) {
            const s = String(text ?? '');
            if (s) {
              if (window.__M27_HUD_TEXTS.length > 200) window.__M27_HUD_TEXTS.splice(0, 100);
              window.__M27_HUD_TEXTS.push(s);
            }
          }
        } catch {}
        return origFillText.apply(this, arguments);
      };
    })();
    window.SillyTavern = {
      getContext() {
        return {
          currentUser: { handle: 'm27-e2e-user' },
          accountsEnabled: false,
          extensionSettings: { canonEngine: { library: [] } },
          saveSettingsDebounced() {},
          getRequestHeaders() { return {}; },
        };
      },
    };
  </script>
</head>
<body>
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
const FORBIDDEN_INTERNAL_RE = /\b(full_merge|bridge_portal|high_tier_leak|deltaTick|anchor_tick)\b|w_1__|w_[a-z0-9]{2,12}__/;

const shotsTaken = [];
const ONLY_SCENARIO_E_SHOT = process.env.M27_ONLY_SCENARIO_E_SHOT === '1';
async function takeShot(page, filename) {
  if (!SHOTS_DIR) return;
  if (ONLY_SCENARIO_E_SHOT && filename !== '05-composer-dualtrack-fullmerge-lock-dark-1280.png') return;
  const fullPath = resolve(SHOTS_DIR, filename);
  await page.screenshot({ path: fullPath });
  shotsTaken.push(fullPath);
}

try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(String(err)));

  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  assert.equal(canonCoreRequests, 1, 'Built dist/canon-core.mjs must be loaded once by the harness');

  // ============================================================================================
  // SCENARIO A: Cross-World Ripple -> Living World -> Cross-World Relations Network ->
  //             Cross-World Causal Erosion -> Delete-Floor 100% Atomic Rollback
  // ============================================================================================

  const scenACataclysm = await page.evaluate(() => window.__M27.runScenarioASetupAndCataclysm());
  assert.equal(scenACataclysm.ripplesBeforeCount, 0, 'Pre-cataclysm ripples must be 0');
  assert.equal(scenACataclysm.beforeErosion.tier, 'intact', 'World B HARD anchor must start intact');
  assert.equal(scenACataclysm.beforeErosion.effective, 'HARD', 'World B HARD anchor must start effectively HARD');
  assert.ok(scenACataclysm.packetLength > 100, 'buildPacket must generate non-empty GM context');
  assert.deepEqual(
    scenACataclysm.worldDLeaksInPacket,
    [],
    `Unmerged World D (霜原议会) MUST have strictly 0 bytes in buildPacket! Found leaks: ${JSON.stringify(scenACataclysm.worldDLeaksInPacket)}`,
  );
  assert.equal(scenACataclysm.worldDTier, 'pre_merge', 'World D must be scheduled as pre_merge');

  const ripB = scenACataclysm.ripplesAfter.find((r) => r.targetWorldKey === 'chisha');
  const ripC = scenACataclysm.ripplesAfter.find((r) => r.targetWorldKey === 'chaoxi');
  const ripD = scenACataclysm.ripplesAfter.find((r) => r.targetWorldKey === 'shuangyuan');
  assert.ok(ripB, 'Deterministic ripple must arrive at World B (chisha)');
  assert.equal(ripB.linkKind, 'full_merge', 'World B ripple linkKind must be full_merge');
  assert.equal(ripB.radius, 'global', 'Cataclysm ripple radius must be global');
  assert.equal(ripB.maxVisibility, 'public', 'World B full_merge ripple maxVisibility must be public');
  assert.equal(ripB.arrived, true, 'World B ripple must have arrived');

  assert.ok(ripC, 'Deterministic ripple must arrive at World C (chaoxi)');
  assert.equal(ripC.linkKind, 'high_tier_leak', 'World C ripple linkKind must be high_tier_leak');
  assert.equal(ripC.radius, 'global', 'World C leak ripple radius must be global');
  assert.equal(ripC.maxVisibility, 'circle', 'World C high_tier_leak ripple maxVisibility must be strictly circle');
  assert.equal(ripC.arrived, true, 'World C ripple must have arrived');
  assert.ok(
    ripC.sensorIds.includes('w_chaoxi__org_rift_observatory'),
    `World C high-perception observatory must be selected as sensor, got: ${JSON.stringify(ripC.sensorIds)}`,
  );
  assert.equal(ripD, undefined, 'Unmerged World D (shuangyuan) must receive strictly 0 ripples');

  // Assert Mock assessImpact piggybacked World B's exposed HARD anchor and degraded it from intact -> severed
  assert.equal(scenACataclysm.impactCallCount, 1, `assessImpact must be called strictly once, got ${scenACataclysm.impactCallCount}`);
  assert.ok(
    scenACataclysm.impactCandidateAnchors.includes('w_chisha__b_ev_hard_treaty'),
    `assessImpact candidate_anchors must include World B HARD anchor, got: ${JSON.stringify(scenACataclysm.impactCandidateAnchors)}`,
  );
  assert.ok(
    scenACataclysm.impactRippleExposedHard.includes('w_chisha__b_ev_hard_treaty'),
    `assessImpact cross_world_ripples must expose World B HARD anchor, got: ${JSON.stringify(scenACataclysm.impactRippleExposedHard)}`,
  );
  assert.ok(
    scenACataclysm.afterErosion.semanticStatus === 'severed' || scenACataclysm.afterErosion.semanticStatus === 'weakened',
    `World B HARD anchor must erode to severed/weakened, got ${JSON.stringify(scenACataclysm.afterErosion)}`,
  );
  assert.equal(scenACataclysm.afterErosion.tier, 'severed', 'World B HARD anchor erosion tier must be severed');
  assert.equal(scenACataclysm.afterErosion.effective, 'FREE', 'Severed World B HARD anchor must demote from HARD to FREE');

  // Trigger evolveLivingWorld() (1 Mock living_world call + idempotency check)
  const scenALw = await page.evaluate(() => window.__M27.runScenarioALivingWorldAndIdempotency());
  assert.equal(scenALw.evolve1.ok, true, `evolveLivingWorld #1 failed: ${JSON.stringify(scenALw.evolve1)}`);
  assert.equal(scenALw.livingWorldCallsFirst, 1, `Expected strictly 1 Mock living_world call on first evolve, got ${scenALw.livingWorldCallsFirst}`);
  assert.deepEqual(scenALw.worldDLeakInLwInput, [], `World D must have 0 bytes in living_world input: ${JSON.stringify(scenALw.worldDLeakInLwInput)}`);
  assert.ok(
    scenALw.lwInputRippleTargets.includes('chisha') && scenALw.lwInputRippleTargets.includes('chaoxi') && !scenALw.lwInputRippleTargets.includes('shuangyuan'),
    `living_world input ripples must target chisha & chaoxi only, got: ${JSON.stringify(scenALw.lwInputRippleTargets)}`,
  );
  assert.ok(
    scenALw.pulseB && scenALw.pulseB.hasPublicOpen && scenALw.pulseB.inView,
    `World B full_merge pulse must retain valid public_open: ${JSON.stringify({ pulseB: scenALw.pulseB, evolve1: scenALw.evolve1, rawBatchOpsCount: scenALw.rawBatchOpsCount, reducedPulseIds: scenALw.reducedPulseIds, viewPulseIds: scenALw.viewPulseIds })}`,
  );
  assert.equal(scenALw.pulseB.sourceRippleId, ripB.id, 'World B pulse must carry exact sourceRippleId');

  // Critical M27 Guardrail 2 proof: Mock returned a standalone-valid public_open for World C, yet code hard-locked it to null!
  assert.equal(scenALw.mockCPublicOpenValidStandalone, true, 'Mock World C public_open fixture itself must be valid standalone');
  assert.ok(scenALw.pulseC, 'World C high_tier_leak pulse must be created');
  assert.equal(scenALw.pulseC.sourceRippleId, ripC.id, 'World C pulse must carry exact sourceRippleId');
  assert.equal(
    scenALw.pulseC.hasPublicOpen,
    false,
    `M27 Guardrail 2 VIOLATION: World C high_tier_leak pulse publicOpen MUST be forced to null even when Mock returns valid public_open!`,
  );
  assert.equal(scenALw.pulseC.hasCircleScoped, true, 'World C high_tier_leak pulse must preserve circleScoped rumor');

  // Assert World A <-> World B cross-world relation edge & idempotency (never writes duplicate edges)
  assert.equal(scenALw.storyRelsAfterFirst.length, 1, `Expected 1 cross-world relation edge, got ${JSON.stringify(scenALw.storyRelsAfterFirst)}`);
  assert.equal(scenALw.crossManualCountAfterFirst, 1, 'Expected 1 convergenceRippleId manual record');
  const crossRel = scenALw.storyRelsAfterFirst[0];
  assert.ok(
    (crossRel.ids.includes('p_linlan') && crossRel.ids.includes('w_chisha__p_shayan')),
    `Cross-world relation must link World A 林岚 & World B 沙彦, got ${JSON.stringify(crossRel)}`,
  );
  assert.equal(scenALw.evolve2.ok, true, 'Idempotency evolveLivingWorld #2 must succeed cleanly');
  assert.equal(scenALw.storyRelsAfterSecond.length, 1, 'Repeated evolveLivingWorld MUST NOT write duplicate cross-world relation edges');
  assert.equal(scenALw.crossManualCountAfterSecond, 1, 'Repeated evolveLivingWorld MUST NOT write duplicate manualRecords');

  // Mount real GraphPanel -> open 「关系」 view & 「因果图」 view -> capture Shot 5 (05-crossworld-relations-network-1440.png)
  await page.evaluate(() => window.__M27.mountScenarioAGraphPanel());
  await page.waitForSelector('#canon-graph-panel', { timeout: 5000 });
  await page.click('#canon-graph-panel [data-act="relations"]');
  await page.waitForTimeout(260);

  // Enable 「叠看原作底图」 so World A cluster & World B cluster both appear bridged by the solid cross-world thread
  const canonBaseChk = page.locator('#canon-graph-panel .cn-canon-base');
  if (await canonBaseChk.count()) {
    await canonBaseChk.check();
    await page.waitForTimeout(260);
  }

  // Click vertex 「林岚」 so the cross-world relation thread & right detail panel visibly highlight 林岚 <-> 沙彦
  const relUiCheck = await page.evaluate(() => {
    const svg = document.querySelector('#canon-graph-panel .cn-svg');
    const canvas = document.querySelector('#canon-graph-panel .cn-canvas');
    const vertices = [...document.querySelectorAll('#canon-graph-panel [data-vertex]')];
    const linlanVertex = vertices.find((el) => (el.textContent || '').includes('林岚'));
    const shayanVertex = vertices.find((el) => (el.textContent || '').includes('沙彦'));
    if (linlanVertex) {
      linlanVertex.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }
    return {
      hasSvg: Boolean(svg),
      hasCanvas: Boolean(canvas),
      vertexCount: vertices.length,
      hasLinlan: Boolean(linlanVertex),
      hasShayan: Boolean(shayanVertex),
      svgText: (svg?.textContent || '').trim(),
    };
  });
  await page.waitForTimeout(260);

  const relDetailCheck = await page.evaluate(() => {
    const detail = document.querySelector('#canon-graph-panel .cg-detail');
    const detailText = detail && !detail.hidden ? (detail.innerText || '') : '';
    const edgeCount = document.querySelectorAll('#canon-graph-panel .cn-svg .cn-edge, #canon-graph-panel .cn-svg path.cn-e').length;
    const svgPaths = document.querySelectorAll('#canon-graph-panel .cn-svg path, #canon-graph-panel .cn-svg line').length;
    return {
      detailVisible: Boolean(detail && !detail.hidden),
      detailText,
      edgeCount,
      svgPaths,
      docScrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
    };
  });
  assert.ok(relUiCheck.hasSvg || relUiCheck.hasCanvas, 'GraphPanel 「关系」 view must render network graph');
  assert.ok(relUiCheck.hasLinlan && relUiCheck.hasShayan, `Relations network must show World A 林岚 and World B 沙彦 vertices: ${JSON.stringify(relUiCheck)}`);
  assert.ok(relDetailCheck.detailVisible, 'Clicking 林岚 vertex must open relation detail card');
  assert.ok(
    relDetailCheck.detailText.includes('沙彦') && relDetailCheck.detailText.includes('跨界潮灾应急护航盟友'),
    `Relation detail card must display cross-world edge 林岚 <-> 沙彦, got: ${relDetailCheck.detailText}`,
  );
  assert.ok(relDetailCheck.docScrollW <= relDetailCheck.innerW + 1, 'Relations view must have 0 horizontal overflow');

  // Shot 5: 05-crossworld-relations-network-1440.png
  await takeShot(page, '05-crossworld-relations-network-1440.png');

  // Switch to 「因果图」 view (map + 2D web graph, spoilers ON) and confirm cataclysm & eroded anchor render cleanly
  await page.click('#canon-graph-panel [data-act="map"]');
  await page.waitForTimeout(240);
  const webBtn = page.locator('#canon-graph-panel [data-act="web"]');
  if (await webBtn.count()) {
    await webBtn.click();
    await page.waitForTimeout(240);
  }
  const spoilChk = page.locator('#canon-graph-panel .cg-spoil');
  if ((await spoilChk.count()) && !(await spoilChk.isChecked())) {
    await spoilChk.check();
    await page.waitForTimeout(240);
  }
  const causalCheck = await page.evaluate(() => {
    const panelText = document.querySelector('#canon-graph-panel')?.textContent || '';
    const hasGraph = Boolean(document.querySelector('#canon-graph-panel .cn-svg, #canon-graph-panel .cn-canvas, #canon-graph-panel .cg-svg'));
    return {
      hasGraph,
      hasCataclysm: panelText.includes('青穹东港灭世潮灾与界域崩塌'),
      hasWorldBHard: panelText.includes('赤砂双界晶盐大定约'),
    };
  });
  assert.equal(causalCheck.hasGraph, true, 'GraphPanel 「因果图」 view must render causal graph');
  assert.equal(causalCheck.hasCataclysm, true, 'Causal graph must include the World A cataclysm occurrence');
  assert.equal(causalCheck.hasWorldBHard, true, 'Causal graph with spoilers must include World B eroded HARD anchor');

  // Delete-Floor 100% Atomic Rollback
  const rollbackA = await page.evaluate(() => window.__M27.runScenarioADeleteFloorRollback());
  assert.equal(rollbackA.replayIssue, null, `Rollback reconcile must have null issue, got ${JSON.stringify(rollbackA.replayIssue)}`);
  assert.equal(rollbackA.llmCallsDuringRollback, 0, 'Rollback reconcile must invoke 0 LLM calls');
  assert.equal(rollbackA.ripplesCount, 0, `Deterministic ripples must drop to 0 after floor deletion, got ${rollbackA.ripplesCount}`);
  assert.equal(rollbackA.crossPulsesCount, 0, `Cross-world Living World pulses must drop to 0 after rollback, got ${rollbackA.crossPulsesCount}`);
  assert.equal(rollbackA.totalActivePulsesCount, 0, `All anchored Living World pulses must drop to 0 after rollback, got ${rollbackA.totalActivePulsesCount}`);
  assert.equal(rollbackA.storyRelsCount, 0, `Cross-world relation edges must drop to 0 after rollback, got ${rollbackA.storyRelsCount}`);
  assert.equal(rollbackA.activeRelationLedgerCount, 0, `Active replayed relation ledger records must drop to 0 after rollback, got ${rollbackA.activeRelationLedgerCount}`);
  assert.equal(rollbackA.erosionAfterRollback.tier, 'intact', `World B HARD anchor must auto-restore to intact, got ${JSON.stringify(rollbackA.erosionAfterRollback)}`);
  assert.equal(rollbackA.erosionAfterRollback.effective, 'HARD', 'Restored World B HARD anchor must return to HARD');
  assert.equal(rollbackA.erosionAfterRollback.semanticStatus, null, 'Restored World B HARD anchor semantic erosion must clear');

  // ============================================================================================
  // SCENARIO B: 8-World Dual-Ring Concentric 3D Constellation + Pulse Ripple Rings +
  //             Cross-Conduit Transmission Beams + Axial Pure Clip + Daylight + Mobile 390
  // ============================================================================================

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => {
    window.__M27.setTheme('dark');
    window.__M27.clearHudTexts();
  });

  const meta8 = await page.evaluate(() => window.__M27.initEightWorld3D());
  assert.equal(meta8.worldCount, 8, `Expected 8 woven worlds, got ${meta8.worldCount}`);
  assert.equal(meta8.conduitCount, 9, `Expected 9 conduits (8 worlds + 1 split branch), got ${meta8.conduitCount}`);
  for (const kind of ['full_merge', 'bridge_portal', 'high_tier_leak', 'split']) {
    assert.ok(meta8.portalKinds.includes(kind), `Expected portal kind "${kind}" in 8-world constellation, got ${JSON.stringify(meta8.portalKinds)}`);
  }
  assert.ok(meta8.rippleRadii.includes('global'), `Expected global ripples in 8-world scene, got ${JSON.stringify(meta8.rippleRadii)}`);
  assert.ok(meta8.rippleRadii.includes('regional'), `Expected regional ripples in 8-world scene, got ${JSON.stringify(meta8.rippleRadii)}`);
  assert.ok(meta8.rippleLinkKinds.includes('high_tier_leak'), `Expected high_tier_leak ripples in 8-world scene, got ${JSON.stringify(meta8.rippleLinkKinds)}`);
  assert.ok(meta8.cataclysmEvent, 'Expected cataclysm event in 8-world scene model');
  assert.ok(
    meta8.cataclysmOutgoingRipples.length >= 4,
    `Cataclysm event must emit >= 4 cross-conduit ripple arcs, got ${meta8.cataclysmOutgoingRipples.length}`,
  );

  await page.waitForSelector('#canon-graph-panel', { timeout: 6000 });
  await page.click('#canon-graph-panel [data-act="map"]');
  await page.waitForSelector('.st3d-gl-canvas', { timeout: 12000 });
  await page.waitForTimeout(550);
  assert.equal(spacetime3dRequests, 1, 'Built dist/spacetime-3d.mjs must be lazily loaded once');

  // Verify WebGL health + 8-world + portals + ripples drawCalls <= 26
  const orbitStats8 = await page.evaluate(() => window.__M27.getStats());
  assert.ok(orbitStats8 && orbitStats8.webglAvailable === true, 'WebGL must be available');
  assert.equal(orbitStats8.contextLost, false, 'WebGL context must not be lost');
  assert.ok(orbitStats8.renderCount >= 1, '3D renderer must have painted >= 1 frame');
  assert.ok(
    orbitStats8.drawCalls > 0 && orbitStats8.drawCalls <= 26,
    `8-world + portals + pulse ripples draw calls must be in (0, 26], got ${orbitStats8.drawCalls}`,
  );

  // Verify dense 8-world top bar: .st3d-world-bar.is-dense + 8 world pills + 涟漪波纹 toggle
  const denseBarInfo = await page.evaluate(() => {
    const bar = document.querySelector('.st3d-world-bar');
    if (!bar) return null;
    const pills = [...bar.querySelectorAll('.st3d-world-pill')].map((el) => ({
      key: el.getAttribute('data-st3d-world'),
      text: (el.textContent || '').trim(),
      hasColorDot: Boolean(el.querySelector('.st3d-pill-dot')),
      visible: el.offsetWidth > 0 && el.offsetHeight > 0,
    }));
    const toggle = bar.querySelector('[data-st3d-act="toggle-ripples"]');
    return {
      isDense: bar.classList.contains('is-dense'),
      worldCountAttr: bar.getAttribute('data-world-count'),
      pills,
      togglePresent: Boolean(toggle && toggle.offsetWidth > 0 && toggle.offsetHeight > 0),
      toggleText: (toggle?.textContent || '').trim(),
      togglePressed: toggle?.getAttribute('aria-pressed') ?? null,
    };
  });
  assert.ok(denseBarInfo && denseBarInfo.isDense, 'Top .st3d-world-bar must have .is-dense class for 8 worlds');
  assert.equal(denseBarInfo.worldCountAttr, '8', 'data-world-count must equal 8');
  assert.equal(denseBarInfo.pills.length, 10, `Expected 10 pills (all + 8 worlds + cross), got ${denseBarInfo.pills.length}`);
  for (const [key, label] of [
    ['main', '青穹港历'],
    ['chisha', '赤砂商盟'],
    ['xingwu', '星雾尖塔'],
    ['chaoxi', '潮汐裂谷'],
    ['shuangyuan', '霜原议会'],
    ['yunjing', '云境钟城'],
    ['jinhuo', '烬火铸域'],
    ['muyu', '暮羽星庭'],
  ]) {
    const found = denseBarInfo.pills.find((p) => p.key === key);
    assert.ok(found && found.visible && found.hasColorDot && found.text.includes(label), `Missing colored world pill ${key} (${label})`);
  }
  assert.equal(denseBarInfo.togglePresent, true, '涟漪波纹 toggle button must be visible');
  assert.ok(denseBarInfo.toggleText.includes('涟漪波纹'), `Expected 涟漪波纹 toggle label, got "${denseBarInfo.toggleText}"`);
  assert.equal(denseBarInfo.togglePressed, 'true', '涟漪波纹 must be enabled by default');

  // Frame full 8-world dual-ring concentric constellation for Shot 1 (01-8world-constellation-orbit-dark-1440.png)
  const glBox = await page.locator('.st3d-gl-canvas').boundingBox();
  assert.ok(glBox && glBox.width > 300 && glBox.height > 200, '3D WebGL canvas must have valid viewport box');
  await page.mouse.move(glBox.x + glBox.width * 0.5, glBox.y + glBox.height * 0.5);
  for (let i = 0; i < 6; i++) {
    await page.mouse.wheel(0, 145);
    await page.waitForTimeout(25);
  }
  await page.mouse.down();
  await page.mouse.move(glBox.x + glBox.width * 0.5 - 115, glBox.y + glBox.height * 0.5 + 34, { steps: 10 });
  await page.mouse.up();
  await page.mouse.move(glBox.x + 12, glBox.y + 12);
  await page.waitForTimeout(550);

  // Shot 1: 01-8world-constellation-orbit-dark-1440.png
  await takeShot(page, '01-8world-constellation-orbit-dark-1440.png');

  // Reset camera & focus the multi-ripple cataclysm event so pulse rings + cross-conduit beams + HUD + detail card shine!
  await page.click('[data-st3d-act="reset"]');
  await page.waitForTimeout(300);
  await page.evaluate(() => window.__M27.clearHudTexts());
  await page.evaluate((u) => window.__M27.setSliderU(u), meta8.cataclysmEvent.u);
  await page.waitForTimeout(500);

  // Slight zoom-out & gentle 3/4 orbit so 3 concentric pulse rings AND outgoing beams to inner & outer rings frame cleanly
  await page.mouse.move(glBox.x + glBox.width * 0.5, glBox.y + glBox.height * 0.5);
  for (let i = 0; i < 4; i++) {
    await page.mouse.wheel(0, 130);
    await page.waitForTimeout(25);
  }
  await page.mouse.down();
  await page.mouse.move(glBox.x + glBox.width * 0.5 - 88, glBox.y + glBox.height * 0.5 + 26, { steps: 10 });
  await page.mouse.up();
  await page.mouse.move(glBox.x + 12, glBox.y + 12);
  await page.waitForTimeout(550);

  const catReadout = await page.evaluate(() => ({
    panel: window.__M27.getPanelReadout(),
    hudTexts: window.__M27.getHudTexts(),
    stats: window.__M27.getStats(),
  }));
  assert.equal(
    catReadout.panel.evTitle,
    meta8.cataclysmEvent.title,
    `Expected focused event "${meta8.cataclysmEvent.title}", got "${catReadout.panel.evTitle}"`,
  );
  assert.equal(catReadout.panel.rippleListPresent, true, 'Right detail card must display .st3d-ripple-list');
  assert.ok(
    catReadout.panel.rippleChips.length >= 4,
    `Expected >= 4 cross-world ripple chips on cataclysm detail card, got ${catReadout.panel.rippleChips.length}`,
  );
  assert.ok(
    catReadout.panel.rippleChips.some((c) => c.text.includes('全境巨变')),
    `Ripple chips must show plain-language 全境巨变 badge, got: ${JSON.stringify(catReadout.panel.rippleChips)}`,
  );
  assert.ok(
    catReadout.hudTexts.some((txt) => txt.includes('跨界波及')),
    `3D HUD overlay must render plain-language 跨界波及 summary, captured HUD texts: ${JSON.stringify(catReadout.hudTexts.slice(-20))}`,
  );
  // Strict mathematical 0-overlap HUD card check
  const checkZeroHudOverlap = (boxes, label) => {
    assert.ok(Array.isArray(boxes), `${label}: expected hudBoxes array in stats`);
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        const hit = !(a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0);
        assert.equal(hit, false, `${label}: HUD boxes #${i} and #${j} overlap! a=${JSON.stringify(a)}, b=${JSON.stringify(b)}`);
      }
    }
  };
  checkZeroHudOverlap(catReadout.stats.hudBoxes, 'Scenario B focused cataclysm');

  // Scroll right detail inspector slightly so .st3d-ripple-list chips are completely unclipped in Shot 2
  await page.evaluate(() => {
    const side = document.querySelector('.st3d-side');
    const ripList = document.querySelector('.st3d-ripple-list');
    if (side && ripList) {
      side.scrollTop = Math.max(0, ripList.offsetTop - 220);
    }
    const insp = document.querySelector('.st3d-inspector');
    if (insp && insp.scrollHeight > insp.clientHeight) {
      insp.scrollTop = Math.min(insp.scrollHeight - insp.clientHeight, 95);
    }
  });
  await page.waitForTimeout(140);

  // Shot 2: 02-ripple-pulse-beams-closeup-dark-1440.png
  await takeShot(page, '02-ripple-pulse-beams-closeup-dark-1440.png');

  // Toggle 涟漪波纹 OFF -> assert drawCalls drops by 2 (<= 24), then toggle ON -> restores!
  const dcBeforeToggle = catReadout.stats.drawCalls;
  assert.ok(dcBeforeToggle > 0 && dcBeforeToggle <= 26, `Ripples ON drawCalls must be <= 26, got ${dcBeforeToggle}`);

  await page.click('[data-st3d-act="toggle-ripples"]');
  await page.waitForTimeout(350);
  const statsRipplesOff = await page.evaluate(() => ({
    stats: window.__M27.getStats(),
    pressed: document.querySelector('[data-st3d-act="toggle-ripples"]')?.getAttribute('aria-pressed'),
  }));
  assert.equal(statsRipplesOff.pressed, 'false', '涟漪波纹 aria-pressed must become false');
  assert.equal(
    statsRipplesOff.stats.drawCalls,
    dcBeforeToggle - 2,
    `Turning off 涟漪波纹 must drop drawCalls by exactly 2 (rings + beams): before=${dcBeforeToggle}, after=${statsRipplesOff.stats.drawCalls}`,
  );
  assert.ok(statsRipplesOff.stats.drawCalls <= 24, `Ripples OFF drawCalls must be <= 24, got ${statsRipplesOff.stats.drawCalls}`);

  await page.click('[data-st3d-act="toggle-ripples"]');
  await page.waitForTimeout(350);
  const statsRipplesBackOn = await page.evaluate(() => ({
    stats: window.__M27.getStats(),
    pressed: document.querySelector('[data-st3d-act="toggle-ripples"]')?.getAttribute('aria-pressed'),
  }));
  assert.equal(statsRipplesBackOn.pressed, 'true', '涟漪波纹 aria-pressed must restore to true');
  assert.equal(
    statsRipplesBackOn.stats.drawCalls,
    dcBeforeToggle,
    `Re-enabling 涟漪波纹 must restore drawCalls from ${statsRipplesOff.stats.drawCalls} back to ${dcBeforeToggle}, got ${statsRipplesBackOn.stats.drawCalls}`,
  );

  // Pure Axial Tunnel View -> assert axialBlend > 0.5, axialDrawCalls <= 16, alien ripples/conduits clipped
  await page.click('[data-st3d-act="axial"]');
  await page.waitForFunction(
    () => {
      const st = window.__M27.getStats();
      return Boolean(st && typeof st.axialBlend === 'number' && st.axialBlend > 0.85);
    },
    { timeout: 6000 },
  );
  await page.waitForTimeout(350);
  const axialStats8 = await page.evaluate(() => window.__M27.getStats());
  assert.ok(axialStats8 && axialStats8.axialBlend > 0.5, `Expected axialBlend > 0.5, got ${axialStats8?.axialBlend}`);
  assert.ok(
    axialStats8.drawCalls <= 16,
    `Pure axial tunnel view draw calls must be <= 16 (alien conduits & ripples cleanly clipped), got ${axialStats8.drawCalls} | debug=${JSON.stringify({ orbitDC: orbitStats8.drawCalls, focusedDC: dcBeforeToggle, offDC: statsRipplesOff.stats.drawCalls, axialStats8 })}`,
  );
  assert.ok(axialStats8.clippedOutEventCount > 0, `Expected clippedOutEventCount > 0 in axial mode, got ${axialStats8.clippedOutEventCount}`);

  // Exit axial view cleanly
  await page.click('[data-st3d-act="axial"]');
  await page.waitForFunction(
    () => {
      const st = window.__M27.getStats();
      return Boolean(st && typeof st.axialBlend === 'number' && st.axialBlend < 0.15);
    },
    { timeout: 6000 },
  );
  await page.waitForTimeout(300);

  // Daylight Light Star-Chart Theme + NormalBlending ripples -> Shot 3 (03-8world-ripples-daylight-1440.png)
  await page.evaluate(() => window.__M27.setTheme('light'));
  await page.click('[data-st3d-act="theme"]');
  await page.waitForTimeout(320);
  const daylightAttr = await page.getAttribute('.st3d-stage', 'data-canvas-theme');
  assert.equal(daylightAttr, 'daylight', '3D stage must switch to daylight theme');

  await page.click('[data-st3d-act="reset"]');
  await page.waitForTimeout(260);
  await page.evaluate((u) => window.__M27.setSliderU(u), meta8.cataclysmEvent.u);
  await page.waitForTimeout(320);

  await page.mouse.move(glBox.x + glBox.width * 0.5, glBox.y + glBox.height * 0.5);
  for (let i = 0; i < 6; i++) {
    await page.mouse.wheel(0, 140);
    await page.waitForTimeout(25);
  }
  await page.mouse.down();
  await page.mouse.move(glBox.x + glBox.width * 0.5 - 105, glBox.y + glBox.height * 0.5 + 30, { steps: 10 });
  await page.mouse.up();
  await page.mouse.move(glBox.x + 12, glBox.y + 12);
  await page.waitForTimeout(520);

  const daylightLayout = await page.evaluate(() => ({
    docScrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
    stats: window.__M27.getStats(),
  }));
  assert.ok(
    daylightLayout.docScrollW <= daylightLayout.innerW + 1,
    `Daylight desktop view must have 0 horizontal overflow (${daylightLayout.docScrollW} > ${daylightLayout.innerW})`,
  );
  assert.ok(daylightLayout.stats.drawCalls <= 26, `Daylight 8-world drawCalls must stay <= 26, got ${daylightLayout.stats.drawCalls}`);

  // Shot 3: 03-8world-ripples-daylight-1440.png
  await takeShot(page, '03-8world-ripples-daylight-1440.png');

  // Mobile 390x844 Dark Theme with 8-World Dense Bar + Ripples -> Shot 6 (06-8world-ripples-mobile-390.png)
  await page.click('[data-st3d-act="theme"]'); // back to deep cosmic
  await page.evaluate(() => window.__M27.setTheme('dark'));
  await page.click('[data-st3d-act="reset"]');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(480);

  // Frame cleanly on mobile so 3D pulse ripples & dual-ring conduits read sharply
  const mobGlBox = await page.locator('.st3d-gl-canvas').boundingBox();
  if (mobGlBox) {
    await page.mouse.move(mobGlBox.x + mobGlBox.width * 0.5, mobGlBox.y + mobGlBox.height * 0.5);
    for (let i = 0; i < 6; i++) {
      await page.mouse.wheel(0, 140);
      await page.waitForTimeout(25);
    }
    await page.mouse.down();
    await page.mouse.move(mobGlBox.x + mobGlBox.width * 0.5 - 48, mobGlBox.y + mobGlBox.height * 0.5 + 16, { steps: 8 });
    await page.mouse.up();
    await page.mouse.move(mobGlBox.x + 8, mobGlBox.y + 8);
    await page.waitForTimeout(450);
  }

  const mobileLayout = await page.evaluate(() => {
    const worldBar = document.querySelector('.st3d-world-bar');
    const controls = document.querySelector('.st3d-controls');
    const gl = document.querySelector('.st3d-gl-canvas');
    const disc = document.querySelector('.st3d-disc-canvas');
    const glRect = gl?.getBoundingClientRect();
    const discRect = disc?.getBoundingClientRect();
    const barRect = worldBar?.getBoundingClientRect();
    const ctrlRect = controls?.getBoundingClientRect();
    const discVisible = Boolean(discRect && discRect.width >= 100 && discRect.height >= 100);
    return {
      docScrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
      barIsDense: Boolean(worldBar?.classList.contains('is-dense')),
      barVisible: Boolean(barRect && barRect.width > 0 && barRect.height > 0 && barRect.right <= window.innerWidth + 1),
      glVisible: Boolean(glRect && glRect.width >= 200 && glRect.height >= 150),
      barAboveGl: Boolean(barRect && glRect && glRect.top >= barRect.bottom - 2),
      ctrlAboveBar: Boolean(ctrlRect && barRect && barRect.top >= ctrlRect.bottom - 2),
      discVisible,
      nonOverlapping: !discVisible || Boolean(glRect && discRect && discRect.top >= glRect.bottom - 2),
    };
  });
  assert.equal(mobileLayout.docScrollW, 390, `Mobile 390x844 must have strictly 0 horizontal overflow (docScrollW=${mobileLayout.docScrollW})`);
  assert.equal(mobileLayout.barIsDense, true, 'Mobile .st3d-world-bar must have .is-dense');
  assert.equal(mobileLayout.barVisible, true, 'Mobile .st3d-world-bar must stay inside 390px viewport');
  assert.equal(mobileLayout.glVisible, true, 'Mobile 3D canvas must be visible');
  assert.equal(mobileLayout.barAboveGl, true, 'Mobile world bar must not overlap 3D canvas');
  assert.equal(mobileLayout.nonOverlapping, true, 'Mobile 3D stage and 2D disc must not overlap');

  // Shot 6: 06-8world-ripples-mobile-390.png
  await takeShot(page, '06-8world-ripples-mobile-390.png');

  // ============================================================================================
  // SCENARIO C: 8-World Collapsible Convergence Composer Modal E2E (1280x800 Dark)
  // ============================================================================================

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.evaluate(() => window.__M27.setTheme('dark'));
  await page.waitForTimeout(160);

  const compInit = await page.evaluate(() => window.__M27.setupEightWorldComposerModal());
  assert.equal(compInit.maxConvergenceWorlds, 8, 'MAX_CONVERGENCE_WORLDS must be 8');
  assert.equal(compInit.defaultColorsCount, 8, 'DEFAULT_WORLD_COLORS must contain 8 colors');
  assert.equal(compInit.idbCount, 8, `Expected 8 mother packs persisted in IndexedDB, got ${compInit.idbCount}`);
  assert.equal(compInit.listedCount, 8, `Expected listMotherPacks().length === 8, got ${compInit.listedCount}`);

  await page.waitForSelector('.m26-modal', { timeout: 5000 });
  await page.waitForFunction(
    () => (document.querySelector('[data-m26-lib-count]')?.textContent || '').trim() === '8',
    { timeout: 6000 },
  );
  await page.waitForSelector('[data-m26-mode="new"].is-active', { timeout: 5000 });

  // Add all 7 remaining worlds as secondary worlds (reaching full 8-world capacity: 1 primary + 7 secondary)
  for (let added = 1; added <= 7; added++) {
    const nextVal = await page.evaluate(() => {
      const sel = document.querySelector('[data-m26-add-sub-select]');
      if (!sel || sel.disabled) return '';
      const opt = [...sel.options].find((o) => o.value);
      return opt ? opt.value : '';
    });
    assert.ok(nextVal, `Expected available secondary option #${added} in select`);
    await page.selectOption('[data-m26-add-sub-select]', nextVal);
    await page.click('[data-m26-act="add-sub-from-select"]');
    await page.waitForFunction(
      (expected) => document.querySelectorAll('.m26-sub-card').length === expected,
      added,
      { timeout: 5000 },
    );
  }

  // Assign varied convergence link kinds across slots 2 & 3 so collapsed chips display rich variety
  await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.m26-sub-card')];
    const btnBridge = cards[1]?.querySelector('[data-sub-choice="linkKind"][data-val="bridge_portal"]');
    if (btnBridge) btnBridge.click();
  });
  await page.waitForTimeout(80);
  await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.m26-sub-card')];
    const btnLeak = cards[2]?.querySelector('[data-sub-choice="linkKind"][data-val="high_tier_leak"]');
    if (btnLeak) btnLeak.click();
  });
  await page.waitForTimeout(80);

  // Verify 7/7 capacity reached & attempting to add an 8th secondary world is intercepted with a friendly warning!
  const capDisabled = await page.evaluate(() => ({
    selectDisabled: Boolean(document.querySelector('[data-m26-add-sub-select]')?.disabled),
    addBtnDisabled: Boolean(document.querySelector('[data-m26-act="add-sub-from-select"]')?.disabled),
    subCountBadge: (document.querySelector('[data-m26-sub-count]')?.textContent || '').trim(),
  }));
  assert.equal(capDisabled.selectDisabled, true, 'Secondary selector must disable once 7 secondary worlds are added');
  assert.equal(capDisabled.addBtnDisabled, true, 'Add secondary button must disable once 7 secondary worlds are added');
  assert.equal(capDisabled.subCountBadge, '7', 'Tab badge must show 7 secondary worlds');

  // Switch to Library tab and try clicking 「设为副世界」 on the 8th pack (primary world, not in secondaryDrafts)
  // to verify friendly max-8-worlds warning interception!
  await page.click('[data-m26-tab="library"]');
  await page.waitForSelector('.m26-pack-card', { timeout: 5000 });
  const primaryCardId = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.m26-pack-card')];
    const primaryCard = cards.find((c) => c.querySelector('.m26-badge.is-good'));
    return primaryCard?.getAttribute('data-mother-id') || '';
  });
  assert.ok(primaryCardId, 'Primary world card must be identifiable in library tab');
  await page.click(`.m26-pack-card[data-mother-id="${primaryCardId}"] [data-m26-act="set-secondary"]`);
  await page.waitForTimeout(160);

  const eighthBlockCheck = await page.evaluate(() => {
    const fb = document.querySelector('[data-m26-feedback]');
    return {
      hidden: Boolean(fb?.hidden),
      isWarning: Boolean(fb?.classList.contains('is-warning')),
      text: (fb?.textContent || '').trim(),
      subCount: (document.querySelector('[data-m26-sub-count]')?.textContent || '').trim(),
    };
  });
  assert.equal(eighthBlockCheck.hidden, false, 'Friendly warning banner must appear when attempting 8th secondary world');
  assert.equal(eighthBlockCheck.isWarning, true, 'Interception banner must have .is-warning severity');
  assert.ok(
    eighthBlockCheck.text.includes('最多同时编织 8 个世界'),
    `Expected friendly 8-world limit warning, got "${eighthBlockCheck.text}"`,
  );
  assert.equal(eighthBlockCheck.subCount, '7', 'Secondary count must stay clamped at 7');

  // Return to Forge tab & wait for real-time 0-cost 8-world preview to pass
  await page.click('[data-m26-tab="forge"]');
  await page.waitForSelector('.m26-preview-card.is-ready', { timeout: 10000 });
  await page.waitForTimeout(180);

  // Verify 8-color 4x2 swatch grid geometry on primary card
  const colorGridCheck = await page.evaluate(() => {
    const grid = document.querySelector('.m26-primary-card .m27-color-grid');
    if (!grid) return null;
    const swatches = [...grid.querySelectorAll('.m26-swatch')];
    const rects = swatches.map((s) => s.getBoundingClientRect());
    const rowTops = [];
    for (const r of rects) {
      if (!rowTops.some((t) => Math.abs(t - r.top) < 6)) rowTops.push(r.top);
    }
    const countsPerRow = rowTops.map((t) => rects.filter((r) => Math.abs(r.top - t) < 6).length);
    return {
      swatchCount: swatches.length,
      rowCount: rowTops.length,
      countsPerRow,
    };
  });
  assert.ok(colorGridCheck, 'Expected .m27-color-grid in composer');
  assert.equal(colorGridCheck.swatchCount, 8, `Expected 8 color swatches, got ${colorGridCheck.swatchCount}`);
  assert.equal(colorGridCheck.rowCount, 2, `Expected 4x2 (2 rows) color swatch grid, got ${JSON.stringify(colorGridCheck)}`);
  assert.deepEqual(colorGridCheck.countsPerRow, [4, 4], `Expected strictly 4x2 swatch layout, got ${JSON.stringify(colorGridCheck)}`);

  // Verify Collapse All -> compact summary chips on all 7 secondary cards
  await page.click('[data-m26-act="collapse-all-sub"]');
  await page.waitForTimeout(160);
  const collapsedCheck = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.m26-sub-card')];
    return {
      total: cards.length,
      allCollapsed: cards.every((c) => c.classList.contains('is-collapsed')),
      chipsPerCard: cards.map((c) => c.querySelectorAll('.m27-sub-chip:not([hidden])').length),
      sampleChips: [...(cards[1]?.querySelectorAll('.m27-sub-chip:not([hidden])') || [])].map((e) => (e.textContent || '').trim()),
    };
  });
  assert.equal(collapsedCheck.total, 7, 'All 7 secondary cards must remain rendered when collapsed');
  assert.equal(collapsedCheck.allCollapsed, true, 'All 7 secondary cards must collapse after clicking 全部折叠');
  assert.ok(
    collapsedCheck.chipsPerCard.every((n) => n === 3),
    `Each collapsed secondary header must render 3 summary chips, got ${JSON.stringify(collapsedCheck.chipsPerCard)}`,
  );

  // Verify .m27-sub-filter filters by world name WITHOUT losing focus!
  const filterSelector = '.m27-sub-filter [data-m27-sub-filter]';
  await page.waitForSelector(filterSelector, { timeout: 4000 });
  await page.click(filterSelector);
  await page.keyboard.type('星雾');
  await page.waitForTimeout(140);

  const filterActiveCheck = await page.evaluate(() => {
    const input = document.querySelector('[data-m27-sub-filter]');
    const cards = [...document.querySelectorAll('.m26-sub-card')];
    return {
      focused: document.activeElement === input,
      value: input?.value || '',
      visibleCount: cards.length,
      firstCardText: (cards[0]?.textContent || '').trim(),
      countText: (document.querySelector('[data-m27-sub-filter-count]')?.textContent || '').trim(),
    };
  });
  assert.equal(filterActiveCheck.focused, true, '.m27-sub-filter input MUST NOT lose focus while typing');
  assert.equal(filterActiveCheck.visibleCount, 1, `Filtering by "星雾" must match 1 card, got ${filterActiveCheck.visibleCount}`);
  assert.ok(filterActiveCheck.firstCardText.includes('星雾尖塔'), `Filtered card must be 星雾尖塔, got "${filterActiveCheck.firstCardText}"`);
  assert.ok(filterActiveCheck.countText.includes('1 / 7'), `Filter count must display "1 / 7", got "${filterActiveCheck.countText}"`);

  // Clear filter with keyboard while keeping focus
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(140);

  const filterClearedCheck = await page.evaluate(() => {
    const input = document.querySelector('[data-m27-sub-filter]');
    return {
      focused: document.activeElement === input,
      visibleCount: document.querySelectorAll('.m26-sub-card').length,
      countText: (document.querySelector('[data-m27-sub-filter-count]')?.textContent || '').trim(),
    };
  });
  assert.equal(filterClearedCheck.focused, true, '.m27-sub-filter input MUST retain focus when clearing filter');
  assert.equal(filterClearedCheck.visibleCount, 7, 'Clearing filter must restore all 7 secondary cards');

  // Verify single-card expand/collapse toggle works cleanly, then re-collapse all 7 so Shot 4 showcases
  // the 4x2 8-color swatch grid (primary card), .m27-sub-filter, ALL 7 collapsed summary-chip cards & 8-world preview in one frame!
  await page.click('.m26-sub-card:first-child [data-m26-act="toggle-sub"]');
  await page.waitForTimeout(120);
  const singleExpandCount = await page.evaluate(() => ({
    expanded: document.querySelectorAll('.m26-sub-card.is-expanded').length,
    collapsed: document.querySelectorAll('.m26-sub-card.is-collapsed').length,
  }));
  assert.equal(singleExpandCount.expanded, 1, 'Expected 1 expanded secondary card after clicking header toggle');
  assert.equal(singleExpandCount.collapsed, 6, 'Expected 6 collapsed secondary cards');

  await page.click('.m26-sub-card:first-child [data-m26-act="toggle-sub"]');
  await page.waitForTimeout(140);

  // Verify real-time 0-cost 8-world preview passed & ZERO internal code tokens in visible Chinese DOM!
  const composerFinalCheck = await page.evaluate(() => {
    const modal = document.querySelector('.m26-modal');
    const text = modal ? modal.innerText : '';
    const previewText = (document.querySelector('.m26-preview-card')?.innerText || '').trim();
    const expandedCount = document.querySelectorAll('.m26-sub-card.is-expanded').length;
    const collapsedCount = document.querySelectorAll('.m26-sub-card.is-collapsed').length;
    return {
      text,
      previewReady: Boolean(document.querySelector('.m26-preview-card.is-ready')),
      previewText,
      expandedCount,
      collapsedCount,
      llmCalls: window.__M27.getComposerLlmCalls(),
      docScrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
    };
  });
  assert.equal(composerFinalCheck.previewReady, true, '8-world 0-cost preview must reach .is-ready state');
  assert.ok(composerFinalCheck.previewText.includes('共 8 个世界'), `Preview must report 共 8 个世界, got: ${composerFinalCheck.previewText}`);
  assert.equal(composerFinalCheck.llmCalls, 0, `8-world composer preview must invoke 0 LLM calls, got ${composerFinalCheck.llmCalls}`);
  assert.equal(composerFinalCheck.expandedCount, 0, 'All 7 secondary cards should be compactly collapsed for panoramic Shot 4');
  assert.equal(composerFinalCheck.collapsedCount, 7, 'Expected all 7 collapsed secondary summary cards');
  assert.equal(
    FORBIDDEN_INTERNAL_RE.test(composerFinalCheck.text),
    false,
    `Composer visible Chinese DOM must contain ZERO internal code tokens! Matched: ${composerFinalCheck.text.match(FORBIDDEN_INTERNAL_RE)?.[0]}`,
  );
  assert.ok(composerFinalCheck.docScrollW <= composerFinalCheck.innerW + 1, 'Composer modal at 1280x800 must have 0 horizontal overflow');

  // Frame the primary 8-color 4x2 grid + secondary controls + .m27-sub-filter + all 7 collapsed summary-chip cards cleanly!
  await page.evaluate(() => {
    const body = document.querySelector('.m26-body');
    const primaryGrid = document.querySelector('.m26-primary-card .m27-color-grid');
    if (body && primaryGrid) {
      const bodyRect = body.getBoundingClientRect();
      const gridRect = primaryGrid.getBoundingClientRect();
      const relTop = gridRect.top - bodyRect.top + body.scrollTop;
      body.scrollTop = Math.max(0, relTop - 36);
    }
  });
  await page.waitForTimeout(200);

  // Shot 4: 04-8world-composer-collapsible-dark-1280.png
  await takeShot(page, '04-8world-composer-collapsible-dark-1280.png');

  // ============================================================================================
  // SCENARIO D: Live-Playtest 5-Fix End-to-End Regressions (1440x900 3D + 1280x800 Composer)
  // ============================================================================================

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => window.__M27.setTheme('dark'));
  await page.waitForTimeout(140);

  const scenD = await page.evaluate(() => window.__M27.setupScenarioDZeroFloorPreview());
  assert.equal(scenD.dailyBigOrgRippleCount, 0, 'Ordinary daily meal with 12-member big org MUST produce strictly 0 ripples');
  assert.equal(scenD.dupDomainRejected, true, 'weaveWorldPacks must reject duplicate already-merged secondary world against existingWorlds');
  assert.equal(scenD.userFloorCount, 0, 'Scenario D must start on a 0-user-turn fresh save');
  assert.equal(scenD.blindRippleCount, 0, '0-floor save with spoilers=false must emit strictly 0 ripples');
  assert.ok(scenD.spoilerPreviewCount >= 1, `0-floor save with spoilers=true must project >= 1 preview ripple, got ${scenD.spoilerPreviewCount}`);
  assert.equal(scenD.allPreviewFlag, true, 'All 0-floor projected ripples must have isPreview=true and arrived=false');
  assert.equal(scenD.catArcSameTrunk, true, 'Merged 2-world post-merge preview ripple must travel along same main trunk with isPreview=true');

  // Blind 0-floor 3D view -> strictly 0 ripple toggle / 0 ripple list!
  await page.waitForSelector('#canon-graph-panel', { timeout: 6000 });
  await page.click('#canon-graph-panel [data-act="map"]');
  await page.waitForSelector('.st3d-gl-canvas', { timeout: 10000 });
  await page.waitForTimeout(420);
  const blindZeroCheck = await page.evaluate(() => ({
    hasToggle: Boolean(document.querySelector('[data-st3d-act="toggle-ripples"]')),
    hasList: Boolean(document.querySelector('.st3d-ripple-list')),
  }));
  assert.equal(blindZeroCheck.hasToggle, false, 'Blind 0-floor view must NOT show ripple toggle or preview ripples');
  assert.equal(blindZeroCheck.hasList, false, 'Blind 0-floor view must NOT render .st3d-ripple-list');

  // Enable spoilers on 0-floor 3D view -> preview ripples appear immediately on same merged trunk!
  await page.evaluate(() => {
    window.__M27.clearHudTexts();
    window.__M27.setScenarioDSpoilers(true);
  });
  await page.waitForSelector('#canon-graph-panel', { timeout: 6000 });
  await page.click('#canon-graph-panel [data-act="map"]');
  await page.waitForSelector('[data-st3d-act="toggle-ripples"]', { timeout: 10000 });
  await page.waitForFunction(() => {
    const s = window.__M27.getStats();
    return Boolean(s && s.renderCount > 0);
  }, { timeout: 10000 });
  await page.evaluate((u) => window.__M27.setSliderU(u), scenD.catEventU);
  await page.waitForTimeout(480);

  const previewZeroCheck = await page.evaluate(() => ({
    panel: window.__M27.getPanelReadout(),
    hudTexts: window.__M27.getHudTexts(),
    stats: window.__M27.getStats(),
    previewHead: (document.querySelector('.st3d-ripple-list .st3d-ripple-head')?.textContent || '').trim(),
    previewTag: (document.querySelector('.st3d-ripple-tag.is-preview')?.textContent || '').trim(),
  }));
  assert.equal(previewZeroCheck.panel.rippleListPresent, true, '0-floor spoiler 3D view must render .st3d-ripple-list');
  assert.ok(
    previewZeroCheck.previewHead.includes('预计跨界波及') && previewZeroCheck.previewHead.includes('剧透预览'),
    `Expected preview heading 「预计跨界波及（剧透预览）」, got "${previewZeroCheck.previewHead}"`,
  );
  assert.equal(previewZeroCheck.previewTag, '剧透预览', `Expected preview tag 「剧透预览」, got "${previewZeroCheck.previewTag}"`);
  assert.ok(
    previewZeroCheck.hudTexts.some((txt) => txt.includes('预计跨界波及')),
    `Expected 3D HUD preview text 「预计跨界波及」, got: ${JSON.stringify(previewZeroCheck.hudTexts.slice(-20))}`,
  );
  checkZeroHudOverlap(previewZeroCheck.stats.hudBoxes, 'Scenario D 0-floor same-trunk preview');

  // Shot 7: 07-0floor-spoiler-preview-same-trunk-1440.png (slim shockwaves + lifted same-trunk arc + uncluttered HUD)
  await takeShot(page, '07-0floor-spoiler-preview-same-trunk-1440.png');

  // Uncheck spoilers -> preview ripples vanish back to 0 immediately!
  await page.evaluate(() => window.__M27.setScenarioDSpoilers(false));
  await page.waitForSelector('#canon-graph-panel', { timeout: 6000 });
  await page.click('#canon-graph-panel [data-act="map"]');
  await page.waitForSelector('.st3d-gl-canvas', { timeout: 10000 });
  await page.waitForTimeout(300);
  const blindRevertedCheck = await page.evaluate(() => ({
    hasToggle: Boolean(document.querySelector('[data-st3d-act="toggle-ripples"]')),
    hasList: Boolean(document.querySelector('.st3d-ripple-list')),
  }));
  assert.equal(blindRevertedCheck.hasToggle, false, 'Disabling spoilers must immediately remove preview ripples');
  assert.equal(blindRevertedCheck.hasList, false, 'Disabling spoilers must immediately hide .st3d-ripple-list');

  // Scenario D2: Mid-game Composer on 0-floor 2-world save -> Duplicate exclusion, 2-step guide, opaque sticky banner & 1-click removal!
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.evaluate(() => window.__M27.openScenarioDMidgameComposer());
  await page.waitForSelector('.m26-modal', { timeout: 5000 });
  await page.waitForFunction(
    () => (document.querySelector('[data-m26-lib-count]')?.textContent || '').trim() === '3',
    { timeout: 6000 },
  );

  const midComposerCheck = await page.evaluate(() => {
    const guideText = (document.querySelector('[data-m26-guide]')?.textContent || '').trim();
    const sel = document.querySelector('[data-m26-add-sub-select]');
    const optionTexts = sel ? [...sel.options].filter((o) => o.value).map((o) => o.textContent.trim()) : [];
    const existingChips = [...document.querySelectorAll('[data-m26-existing-worlds] .m26-world-chip')].map((el) => el.textContent.trim());
    const hasRemoveBtn = Boolean(document.querySelector('[data-m26-act="remove-active-world"][data-world-key="chisha"]'));
    const hasRevertBtn = Boolean(document.querySelector('[data-m26-act="revert-single-world"]'));
    return { guideText, optionTexts, existingChips, hasRemoveBtn, hasRevertBtn };
  });
  assert.ok(midComposerCheck.guideText.includes('①') && midComposerCheck.guideText.includes('②'), `Expected 2-step guide bar, got "${midComposerCheck.guideText}"`);
  assert.equal(midComposerCheck.optionTexts.length, 1, `Picker must exclude both primary and already-merged secondary world (only 星雾尖塔 left), got ${JSON.stringify(midComposerCheck.optionTexts)}`);
  assert.ok(midComposerCheck.optionTexts[0].includes('星雾尖塔'), `Only unmerged world 星雾尖塔 should be selectable, got "${midComposerCheck.optionTexts[0]}"`);
  assert.equal(midComposerCheck.hasRemoveBtn, true, 'Already-merged secondary world chip must offer direct remove button');
  assert.equal(midComposerCheck.hasRevertBtn, true, '0-floor 2-world save must offer 1-click revert-to-single-world button');

  // Check Library tab shows 「已在本局」 badge & disabled add button for already-merged worlds
  await page.click('[data-m26-tab="library"]');
  await page.waitForSelector('.m26-pack-card', { timeout: 4000 });
  const libDupCheck = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.m26-pack-card')];
    return cards.map((c) => ({
      name: (c.querySelector('.m26-pack-name')?.textContent || '').trim(),
      inCurrentBadge: (c.textContent || '').includes('已在本局'),
      addSubDisabled: Boolean(c.querySelector('[data-m26-act="set-secondary"]')?.disabled),
    }));
  });
  const chishaCard = libDupCheck.find((c) => c.name.includes('赤砂商盟'));
  const thirdCard = libDupCheck.find((c) => c.name.includes('星雾尖塔'));
  assert.equal(chishaCard?.inCurrentBadge, true, 'Already-merged world 赤砂商盟 must show 已在本局 badge in Library tab');
  assert.equal(chishaCard?.addSubDisabled, true, 'Already-merged world 赤砂商盟 must disable 设为副世界 in midgame mode');
  assert.equal(thirdCard?.addSubDisabled, false, 'Unmerged world 星雾尖塔 must remain enabled in Library tab');

  // Switch back to Forge tab, trigger warning sticky banner, scroll body & assert 100% opaque background + paint containment!
  await page.click('[data-m26-tab="forge"]');
  await page.waitForSelector('[data-m26-existing-worlds]', { timeout: 4000 });
  await page.evaluate(() => {
    // Trigger a visible warning state on the top sticky feedback bar and scroll .m26-body to verify 0 bleed-through
    const fb = document.querySelector('[data-m26-feedback]');
    if (fb) {
      fb.hidden = false;
      fb.className = 'm26-feedback is-warning';
      fb.textContent = '请先下载回滚备份，或点击下方「移除 / 恢复为并入前单世界」按钮无损调整本局世界。';
    }
    const body = document.querySelector('.m26-body');
    if (body) body.scrollTop = 48;
  });
  await page.waitForTimeout(160);
  const opaqueCheck = await page.evaluate(() => {
    const fb = document.querySelector('[data-m26-feedback]');
    const body = document.querySelector('.m26-body');
    const bg = fb ? getComputedStyle(fb).backgroundColor : '';
    const zFb = fb ? Number(getComputedStyle(fb).zIndex || 0) : 0;
    const zBody = body ? Number(getComputedStyle(body).zIndex || 0) : 0;
    const bodyContain = body ? getComputedStyle(body).contain : '';
    // Parse both CSS Color 4 `color(srgb r g b [/ a])` and legacy `rgb(r,g,b)` / `rgba(r,g,b,a)`
    let alpha = 0;
    const cm = bg.match(/^color\(\s*srgb\s+[\d.]+\s+[\d.]+\s+[\d.]+(?:\s*\/\s*([\d.]+))?\s*\)$/i);
    if (cm) {
      alpha = cm[1] === undefined ? 1 : Number(cm[1]);
    } else {
      const rm = bg.match(/rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+(?:\s*,\s*([\d.]+))?\s*\)/i);
      alpha = rm ? (rm[1] === undefined ? 1 : Number(rm[1])) : 0;
    }
    return { bg, alpha, zFb, zBody, bodyContain };
  });
  assert.equal(opaqueCheck.alpha, 1, `Sticky warning banner must be 100% opaque solid background (alpha=1), got ${JSON.stringify(opaqueCheck)}`);
  assert.ok(opaqueCheck.zFb > opaqueCheck.zBody, `Sticky feedback bar z-index (${opaqueCheck.zFb}) must exceed scrolling body (${opaqueCheck.zBody})`);

  // Shot 8: 08-composer-remove-guide-opaque-dark-1280.png
  await takeShot(page, '08-composer-remove-guide-opaque-dark-1280.png');

  const llmCallsBeforeRemove = await page.evaluate(() => window.__M27.getScenarioDStatus()?.llmCalls ?? 0);
  // Click 1-click remove on already-merged secondary world 「赤砂商盟」 -> reverts cleanly to single-world at 0 LLM calls!
  await page.click('[data-m26-act="remove-active-world"][data-world-key="chisha"]');
  await page.waitForFunction(() => {
    const st = window.__M27.getScenarioDStatus();
    return Boolean(st && st.worldCount === 1);
  }, { timeout: 6000 });
  const afterRemoveCheck = await page.evaluate(() => {
    const st = window.__M27.getScenarioDStatus();
    const sel = document.querySelector('[data-m26-add-sub-select]');
    const optionTexts = sel ? [...sel.options].filter((o) => o.value).map((o) => o.textContent.trim()) : [];
    const fbText = (document.querySelector('[data-m26-feedback]')?.textContent || '').trim();
    return { st, optionTexts, fbText };
  });
  assert.equal(afterRemoveCheck.st.worldCount, 1, 'After 1-click removal of sole secondary world, campaign must revert to 1 world');
  assert.equal(
    afterRemoveCheck.st.llmCalls - llmCallsBeforeRemove,
    0,
    `Lossless secondary world removal must invoke 0 LLM calls (before=${llmCallsBeforeRemove}, after=${afterRemoveCheck.st.llmCalls})`,
  );
  assert.ok(afterRemoveCheck.optionTexts.some((t) => t.includes('赤砂商盟')), `Removed world 赤砂商盟 must reappear in picker, got ${JSON.stringify(afterRemoveCheck.optionTexts)}`);
  assert.ok(afterRemoveCheck.fbText.includes('已恢复为并入前的单世界'), `Expected plain-Chinese revert receipt, got "${afterRemoveCheck.fbText}"`);

  // ============================================================================================
  // SCENARIO E: Cross-Era (~921 Years Apart) Time Ranges + Mismatch Alert + 1-Click Quick-Align
  //             + Anchor Quick-Fill Presets (1280x800 Dark)
  // ============================================================================================

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.evaluate(() => window.__M27.setTheme('dark'));
  const scenEInit = await page.evaluate(() => window.__M27.setupScenarioECrossEraAlignment());
  await page.waitForSelector('.m26-modal', { timeout: 5000 });
  await page.waitForFunction(
    () => (document.querySelector('[data-m26-lib-count]')?.textContent || '').trim() === '2',
    { timeout: 6000 },
  );

  // Add the cross-era secondary world (1038..1102, dense 1096-12..1101-12)
  await page.selectOption('[data-m26-add-sub-select]', scenEInit.secondaryMotherId);
  await page.click('[data-m26-act="add-sub-from-select"]');
  await page.waitForSelector('.m27-era-grid', { timeout: 6000 });
  await page.waitForSelector('.m27-era-warn', { timeout: 6000 });

  const eraWarnCheck = await page.evaluate(() => {
    const grid = document.querySelector('.m27-era-grid');
    const warn = document.querySelector('.m27-era-warn');
    const body = document.querySelector('.m26-body');
    if (body && grid) {
      const br = body.getBoundingClientRect();
      const gr = grid.getBoundingClientRect();
      body.scrollTop = Math.max(0, gr.top - br.top + body.scrollTop - 28);
    }
    return {
      gridText: (grid?.textContent || '').trim(),
      warnText: (warn?.textContent || '').trim(),
      hasQuickAlignBtn: Boolean(document.querySelector('[data-m26-act="quick-align-mainplot"]')),
      docScrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
    };
  });
  await page.waitForTimeout(160);
  assert.ok(eraWarnCheck.gridText.includes('2019-05') && eraWarnCheck.gridText.includes('2021-01'), `Primary dense range (2019-05..2021-01) must be shown, got: ${eraWarnCheck.gridText}`);
  assert.ok(eraWarnCheck.gridText.includes('1038-01-01') && eraWarnCheck.gridText.includes('1096-12') && eraWarnCheck.gridText.includes('1101-12'), `Secondary total & dense range (1038 / 1096-12..1101-12) must be shown, got: ${eraWarnCheck.gridText}`);
  assert.ok(eraWarnCheck.gridText.includes('2020-09-01'), `Mid-game current clock (2020-09-01) must be shown, got: ${eraWarnCheck.gridText}`);
  assert.ok(/9\d\d\s*年/.test(eraWarnCheck.warnText), `Cross-era warning must mention ~900+ years gap, got: ${eraWarnCheck.warnText}`);
  assert.equal(eraWarnCheck.hasQuickAlignBtn, true, 'Cross-era warning must include 「一键切换并对齐到主线」 button');
  assert.ok(eraWarnCheck.docScrollW <= eraWarnCheck.innerW + 1, 'Cross-era warning view must have 0 horizontal overflow');

  // Shot 9a: 09a-cross-era-warn-dark-1280.png (time-range boxes + ~921-year mismatch alert)
  await takeShot(page, '09a-cross-era-warn-dark-1280.png');

  // Click 「一键切换并对齐到主线」 -> switches to anchor_tick, fills main=2020-09-01 & sub=1096-12-xx, clears warning, preview ready!
  await page.click('[data-m26-act="quick-align-mainplot"]');
  await page.waitForSelector('.m27-anchor-quick', { timeout: 6000 });
  await page.waitForSelector('.m26-preview-card.is-ready', { timeout: 8000 });
  await page.waitForTimeout(180);

  const afterQuickAlign = await page.evaluate(() => {
    const grid = document.querySelector('.m27-era-grid');
    const body = document.querySelector('.m26-body');
    if (body && grid) {
      const br = body.getBoundingClientRect();
      const gr = grid.getBoundingClientRect();
      body.scrollTop = Math.max(0, gr.top - br.top + body.scrollTop - 24);
    }
    return {
      warnStillPresent: Boolean(document.querySelector('.m27-era-warn')),
      mainAnchorVal: document.querySelector('[data-sub-field="anchorMainInput"]')?.value || '',
      subAnchorVal: document.querySelector('[data-sub-field="anchorSubInput"]')?.value || '',
      mainPresets: [...document.querySelectorAll('[data-anchor-quick="main"] .m27-quick-pill')].map((b) => b.textContent.trim()),
      subPresets: [...document.querySelectorAll('[data-anchor-quick="sub"] .m27-quick-pill')].map((b) => b.textContent.trim()),
      alignReadout: (document.querySelector('[data-align-readout]')?.textContent || '').trim(),
      previewReady: Boolean(document.querySelector('.m26-preview-card.is-ready')),
      docScrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
    };
  });
  await page.waitForTimeout(160);
  assert.equal(afterQuickAlign.warnStillPresent, false, 'Switching to anchor_tick must dismiss the same_origin mismatch alert');
  assert.ok(afterQuickAlign.mainAnchorVal.startsWith('2020-09-01'), `Main anchor must auto-fill current clock 2020-09-01, got "${afterQuickAlign.mainAnchorVal}"`);
  assert.ok(afterQuickAlign.subAnchorVal.startsWith('1096-12'), `Sub anchor must auto-fill dense main-plot start 1096-12 (NOT 1038), got "${afterQuickAlign.subAnchorVal}"`);
  assert.deepEqual(afterQuickAlign.mainPresets, ['当前时钟', '主线密集起点', '总跨度起点']);
  assert.deepEqual(afterQuickAlign.subPresets, ['主线密集起点', '总跨度起点', '总跨度终点']);
  assert.equal(afterQuickAlign.previewReady, true, 'Preview must remain .is-ready after quick-align');
  assert.ok(afterQuickAlign.docScrollW <= afterQuickAlign.innerW + 1, 'Expanded anchor quick-fill view must have 0 horizontal overflow');

  // Shot 9b: 09b-cross-era-anchor-quickfill-dark-1280.png (time ranges + anchor inputs + quick-fill pills)
  await takeShot(page, '09b-cross-era-anchor-quickfill-dark-1280.png');

  // Test clicking quick-fill presets (总跨度终点 on sub, 主线密集起点 on main, then restore) -> values update & preview stays ready!
  await page.click('[data-anchor-quick="sub"] [data-anchor-preset="cov_end"]');
  await page.click('[data-anchor-quick="main"] [data-anchor-preset="dense_start"]');
  await page.waitForSelector('.m26-preview-card.is-ready', { timeout: 8000 });
  const afterQuickFill = await page.evaluate(() => ({
    mainAnchorVal: document.querySelector('[data-sub-field="anchorMainInput"]')?.value || '',
    subAnchorVal: document.querySelector('[data-sub-field="anchorSubInput"]')?.value || '',
    previewReady: Boolean(document.querySelector('.m26-preview-card.is-ready')),
  }));
  assert.ok(afterQuickFill.mainAnchorVal.startsWith('2019-05'), `Clicking main 主线密集起点 must fill 2019-05, got "${afterQuickFill.mainAnchorVal}"`);
  assert.ok(afterQuickFill.subAnchorVal.startsWith('1102-01'), `Clicking sub 总跨度终点 must fill 1102-01, got "${afterQuickFill.subAnchorVal}"`);
  assert.equal(afterQuickFill.previewReady, true, 'Preview must stay .is-ready after quick-fill preset clicks');

  // --- M28 Workbench Extension: full_merge 1x rate lock, bridge_portal unlock & custom rate,
  //     representative era/event cluster dropdown, and 48-bar live dual-track SVG preview ---
  // Restore clean overlap alignment (main current clock 2020-09-01 <-> sub dense main plot 1096-12) under full_merge
  await page.click('[data-anchor-quick="main"] [data-anchor-preset="clock"]');
  await page.click('[data-anchor-quick="sub"] [data-anchor-preset="dense_start"]');
  await page.click('[data-sub-choice="linkKind"][data-val="full_merge"]');
  await page.waitForSelector('.m27-dual-track .m27-dt-svg', { timeout: 6000 });
  await page.waitForTimeout(180);

  const fullMergeDualTrack = await page.evaluate(() => {
    const rateInput = document.querySelector('[data-sub-field="timeRate"]');
    const lockNote = document.querySelector('.m27-rate-locked-note');
    const dt = document.querySelector('.m27-dual-track');
    const svg = dt?.querySelector('.m27-dt-svg');
    const primaryBars = svg ? [...svg.querySelectorAll('.m27-dt-bar-primary')] : [];
    const secondaryBars = svg ? [...svg.querySelectorAll('.m27-dt-bar-secondary')] : [];
    const nonZeroPrimary = primaryBars.filter((r) => Number(r.getAttribute('height') || 0) > 0).length;
    const nonZeroSecondary = secondaryBars.filter((r) => Number(r.getAttribute('height') || 0) > 0).length;
    const summaryText = (dt?.querySelector('.m27-dt-summary')?.textContent || '').trim();
    const sel = document.querySelector('select[data-m26-act="pick-era-cluster"]');
    const clusterOptions = sel
      ? [...sel.options].filter((o) => o.value).map((o) => ({
          value: o.value,
          repTick: Number(o.dataset.repTick || NaN),
          text: (o.textContent || '').trim(),
        }))
      : [];
    // Scroll composer body so anchor inputs, era cluster dropdown, 1x rate lock & dual-track SVG frame cleanly
    const body = document.querySelector('.m26-body');
    const alignExtra = document.querySelector('.m26-align-extra');
    if (body && alignExtra) {
      const br = body.getBoundingClientRect();
      const ar = alignExtra.getBoundingClientRect();
      body.scrollTop = Math.max(0, ar.top - br.top + body.scrollTop - 22);
    }
    return {
      rateDisabled: Boolean(rateInput?.disabled),
      rateValue: rateInput?.value || '',
      hasLockNote: Boolean(lockNote && lockNote.offsetHeight > 0),
      lockNoteText: (lockNote?.textContent || '').trim(),
      primaryBarCount: primaryBars.length,
      secondaryBarCount: secondaryBars.length,
      nonZeroPrimary,
      nonZeroSecondary,
      hasOverlapRect: Boolean(svg?.querySelector('.m27-dt-overlap')),
      hasClockLine: Boolean(svg?.querySelector('.m27-dt-clock')),
      summaryText,
      svgHtml: svg?.innerHTML || '',
      clusterOptions,
      docScrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
    };
  });
  await page.waitForTimeout(160);

  assert.equal(fullMergeDualTrack.rateDisabled, true, 'full_merge MUST disable timeRate input');
  assert.equal(fullMergeDualTrack.rateValue, '1', `full_merge MUST lock timeRate to "1", got "${fullMergeDualTrack.rateValue}"`);
  assert.equal(fullMergeDualTrack.hasLockNote, true, 'full_merge MUST render visible .m27-rate-locked-note');
  assert.ok(fullMergeDualTrack.lockNoteText.includes('全面合流') && fullMergeDualTrack.lockNoteText.includes('1'), `Unexpected lock note text: "${fullMergeDualTrack.lockNoteText}"`);
  assert.equal(fullMergeDualTrack.primaryBarCount, 64, `Dual-track SVG must render strictly 64 primary density bars, got ${fullMergeDualTrack.primaryBarCount}`);
  assert.equal(fullMergeDualTrack.secondaryBarCount, 64, `Dual-track SVG must render strictly 64 secondary density bars, got ${fullMergeDualTrack.secondaryBarCount}`);
  assert.ok(fullMergeDualTrack.nonZeroPrimary > 0 && fullMergeDualTrack.nonZeroSecondary > 0, `Dual-track SVG must display non-zero density bars on both tracks: ${JSON.stringify({ p: fullMergeDualTrack.nonZeroPrimary, s: fullMergeDualTrack.nonZeroSecondary })}`);
  assert.equal(fullMergeDualTrack.hasOverlapRect, true, 'Aligned dual-track SVG must render overlap highlight band');
  assert.ok(/主世界\s*\d+\s*条\s*\/\s*副世界\s*\d+\s*条/.test(fullMergeDualTrack.summaryText), `Expected live dual-track overlap counts, got "${fullMergeDualTrack.summaryText}"`);
  assert.ok(fullMergeDualTrack.clusterOptions.length >= 2, `Expected >= 2 representative era cluster options, got ${JSON.stringify(fullMergeDualTrack.clusterOptions)}`);
  assert.ok(fullMergeDualTrack.docScrollW <= fullMergeDualTrack.innerW + 1, 'Dual-track composer view must have 0 horizontal overflow');

  // Shot 05 (M28 workbench): 05-composer-dualtrack-fullmerge-lock-dark-1280.png
  await takeShot(page, '05-composer-dualtrack-fullmerge-lock-dark-1280.png');

  // Switch to bridge_portal -> timeRate input unlocks, accepts custom rate 2x, dual-track SVG redraws live!
  await page.click('[data-sub-choice="linkKind"][data-val="bridge_portal"]');
  await page.waitForTimeout(140);
  const unlockedRateCheck = await page.evaluate(() => ({
    rateDisabled: Boolean(document.querySelector('[data-sub-field="timeRate"]')?.disabled),
    hasLockNote: Boolean(document.querySelector('.m27-rate-locked-note')),
    svgBeforeRate: document.querySelector('.m27-dual-track .m27-dt-svg')?.innerHTML || '',
  }));
  assert.equal(unlockedRateCheck.rateDisabled, false, 'Switching to bridge_portal MUST unlock timeRate input');
  assert.equal(unlockedRateCheck.hasLockNote, false, 'Switching to bridge_portal MUST hide .m27-rate-locked-note');

  await page.fill('[data-sub-field="timeRate"]', '2');
  await page.dispatchEvent('[data-sub-field="timeRate"]', 'change');
  await page.waitForTimeout(160);
  const customRateCheck = await page.evaluate(() => ({
    rateValue: document.querySelector('[data-sub-field="timeRate"]')?.value || '',
    rateTagText: (document.querySelector('.m27-dt-rate-tag')?.textContent || '').trim(),
    alignReadout: (document.querySelector('[data-align-readout]')?.textContent || '').trim(),
    primaryBars: document.querySelectorAll('.m27-dual-track .m27-dt-bar-primary').length,
    secondaryBars: document.querySelectorAll('.m27-dual-track .m27-dt-bar-secondary').length,
    svgAfterRate: document.querySelector('.m27-dual-track .m27-dt-svg')?.innerHTML || '',
    summaryText: (document.querySelector('.m27-dual-track .m27-dt-summary')?.textContent || '').trim(),
  }));
  assert.equal(customRateCheck.rateValue, '2', `Custom bridge_portal timeRate must stay "2", got "${customRateCheck.rateValue}"`);
  assert.equal(customRateCheck.rateTagText, '2×', `Dual-track legend must display 2× rate badge, got "${customRateCheck.rateTagText}"`);
  assert.ok(customRateCheck.alignReadout.includes('2×'), `Align readout must reflect 2× rate, got "${customRateCheck.alignReadout}"`);
  assert.equal(customRateCheck.primaryBars, 64, 'Dual-track must keep 64 primary bars after rate redraw');
  assert.equal(customRateCheck.secondaryBars, 64, 'Dual-track must keep 64 secondary bars after rate redraw');
  assert.notEqual(customRateCheck.svgAfterRate, unlockedRateCheck.svgBeforeRate, 'Changing bridge_portal timeRate to 2× MUST redraw dual-track SVG live');

  // Test representative era/landmark event dropdown: pick early 1038 cluster -> anchorSubInput auto-fills & overlap count refreshes!
  const earlyCluster = fullMergeDualTrack.clusterOptions.find((o) => o.text.includes('1038')) || fullMergeDualTrack.clusterOptions[0];
  const mainCluster = fullMergeDualTrack.clusterOptions.find((o) => /109[6-9]|110[0-2]/.test(o.text)) || fullMergeDualTrack.clusterOptions[fullMergeDualTrack.clusterOptions.length - 1];
  assert.ok(earlyCluster && mainCluster && earlyCluster.value !== mainCluster.value, `Need two distinct era clusters to test switching, got ${JSON.stringify(fullMergeDualTrack.clusterOptions)}`);

  await page.selectOption('select[data-m26-act="pick-era-cluster"]', earlyCluster.value);
  await page.waitForTimeout(160);
  const afterEarlyCluster = await page.evaluate(() => ({
    subAnchorVal: document.querySelector('[data-sub-field="anchorSubInput"]')?.value || '',
    summaryText: (document.querySelector('.m27-dual-track .m27-dt-summary')?.textContent || '').trim(),
    svgHtml: document.querySelector('.m27-dual-track .m27-dt-svg')?.innerHTML || '',
  }));
  assert.ok(afterEarlyCluster.subAnchorVal.startsWith('1038-'), `Picking 1038 era cluster must auto-fill anchorSubInput to 1038-*, got "${afterEarlyCluster.subAnchorVal}"`);
  assert.notEqual(afterEarlyCluster.summaryText, customRateCheck.summaryText, `Picking early 1038 era cluster must refresh dual-track overlap summary (before="${customRateCheck.summaryText}", after="${afterEarlyCluster.summaryText}")`);

  await page.selectOption('select[data-m26-act="pick-era-cluster"]', mainCluster.value);
  await page.waitForTimeout(160);
  const afterMainCluster = await page.evaluate(() => ({
    subAnchorVal: document.querySelector('[data-sub-field="anchorSubInput"]')?.value || '',
    summaryText: (document.querySelector('.m27-dual-track .m27-dt-summary')?.textContent || '').trim(),
  }));
  assert.ok(/^109[6-9]-|^110[0-2]-/.test(afterMainCluster.subAnchorVal), `Picking main-plot era cluster must auto-fill anchorSubInput to 1096..1102, got "${afterMainCluster.subAnchorVal}"`);
  assert.notEqual(afterMainCluster.summaryText, afterEarlyCluster.summaryText, `Switching back to main-plot era cluster must refresh overlap summary again`);
  assert.ok(/主世界\s*\d+\s*条\s*\/\s*副世界\s*\d+\s*条/.test(afterMainCluster.summaryText), `Main-plot era cluster must restore positive overlap summary, got "${afterMainCluster.summaryText}"`);

  // Switch back to full_merge -> timeRate MUST snap back to locked 1x!
  await page.click('[data-sub-choice="linkKind"][data-val="full_merge"]');
  await page.waitForTimeout(140);
  const relockedCheck = await page.evaluate(() => ({
    rateDisabled: Boolean(document.querySelector('[data-sub-field="timeRate"]')?.disabled),
    rateValue: document.querySelector('[data-sub-field="timeRate"]')?.value || '',
    hasLockNote: Boolean(document.querySelector('.m27-rate-locked-note')),
    modalText: document.querySelector('.m26-modal')?.innerText || '',
  }));
  assert.equal(relockedCheck.rateDisabled, true, 'Returning to full_merge must re-disable timeRate');
  assert.equal(relockedCheck.rateValue, '1', 'Returning to full_merge must reset timeRate to 1');
  assert.equal(relockedCheck.hasLockNote, true, 'Returning to full_merge must show .m27-rate-locked-note again');
  assert.equal(FORBIDDEN_INTERNAL_RE.test(relockedCheck.modalText), false, `Scenario E composer DOM leaked internal token: ${relockedCheck.modalText.match(FORBIDDEN_INTERNAL_RE)?.[0]}`);

  // ============================================================================================
  // SCENARIO E2: 2,000-Year (AD 0001..2021) x Ancient (1038..1102) Editor-Style Dual-Track
  //              Focus Mainline (>=50% width), Hover Crosshair + Event Comparison,
  //              Lower-Track Drag Alignment + Reverse Sync, Bridge Portal Rate-Handle Drag
  // ============================================================================================
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.evaluate(() => window.__M27.setTheme('dark'));
  const scenE2 = await page.evaluate(() => window.__M27.setupScenarioE2TwoMillenniaDualTrack());
  await page.waitForSelector('.m26-modal', { timeout: 5000 });
  await page.waitForFunction(
    () => (document.querySelector('[data-m26-lib-count]')?.textContent || '').trim() === '2',
    { timeout: 6000 },
  );
  await page.selectOption('[data-m26-add-sub-select]', scenE2.secondaryMotherId);
  await page.click('[data-m26-act="add-sub-from-select"]');
  await page.waitForSelector('[data-m26-act="quick-align-mainplot"]', { timeout: 6000 });
  await page.click('[data-m26-act="quick-align-mainplot"]');
  await page.waitForSelector('.m27-dual-track .m27-dt-svg', { timeout: 6000 });
  await page.waitForSelector('.m26-preview-card.is-ready', { timeout: 8000 });
  await page.waitForTimeout(180);

  // Scroll dual-track editor cleanly into view
  const e2FocusState = await page.evaluate(() => {
    const dt = document.querySelector('.m27-dual-track');
    const body = document.querySelector('.m26-body');
    if (body && dt) {
      const br = body.getBoundingClientRect();
      const dr = dt.getBoundingClientRect();
      body.scrollTop = Math.max(0, dr.top - br.top + body.scrollTop - 60);
    }
    const pBars = [...document.querySelectorAll('.m27-dt-bar-primary')].filter((r) => Number(r.getAttribute('height') || 0) > 0);
    const sBars = [...document.querySelectorAll('.m27-dt-bar-secondary')].filter((r) => Number(r.getAttribute('height') || 0) > 0);
    const allPopulated = [...pBars, ...sBars];
    const minX = allPopulated.length ? Math.min(...allPopulated.map((r) => Number(r.getAttribute('x') || 0))) : 0;
    const maxX = allPopulated.length ? Math.max(...allPopulated.map((r) => Number(r.getAttribute('x') || 0) + Number(r.getAttribute('width') || 0))) : 0;
    return {
      viewMode: dt?.getAttribute('data-dt-view-mode') || '',
      primaryDensePct: Number(dt?.getAttribute('data-dt-primary-dense-pct') || 0),
      secondaryDensePct: Number(dt?.getAttribute('data-dt-secondary-dense-pct') || 0),
      visualCoveragePct: Math.round(((maxX - minX) / 480) * 100),
      rateHandleCountFullMerge: document.querySelectorAll('.m27-dt-rate-handle').length,
      outlierNote: (document.querySelector('.m27-dt-outlier-note')?.textContent || '').trim(),
      startTick: (document.querySelector('[data-dt-tick="start"]')?.textContent || '').trim(),
      endTick: (document.querySelector('[data-dt-tick="end"]')?.textContent || '').trim(),
    };
  });
  await page.waitForTimeout(160);
  assert.equal(e2FocusState.viewMode, 'focus_mainline', 'Default dual-track view must be focus_mainline');
  assert.ok(e2FocusState.visualCoveragePct >= 50, `2,000-year focus_mainline must spread mainlines across >=50% width, got ${e2FocusState.visualCoveragePct}%`);
  assert.ok(e2FocusState.secondaryDensePct >= 50, `Aligned secondary mainline must fill >=50% width in focus_mainline, got ${e2FocusState.secondaryDensePct}%`);
  assert.equal(e2FocusState.rateHandleCountFullMerge, 0, 'full_merge MUST render 0 .m27-dt-rate-handle elements');
  assert.ok(e2FocusState.outlierNote.includes('视野外'), `Expected out-of-view ancient outlier note, got "${e2FocusState.outlierNote}"`);

  // Hover over a populated overlap bin on SVG -> crosshair visible & readout shows BOTH worlds' dates + titles!
  const hoverTarget = await page.evaluate(() => {
    const svg = document.querySelector('.m27-dt-svg');
    const pBars = [...document.querySelectorAll('.m27-dt-bar-primary')].filter((r) => Number(r.getAttribute('height') || 0) > 0);
    const sBars = [...document.querySelectorAll('.m27-dt-bar-secondary')].filter((r) => Number(r.getAttribute('height') || 0) > 0);
    const sSet = new Set(sBars.map((r) => r.getAttribute('data-bin')));
    const shared = pBars.find((r) => sSet.has(r.getAttribute('data-bin'))) || pBars[Math.floor(pBars.length / 2)];
    const rect = svg.getBoundingClientRect();
    const binIdx = Number(shared?.getAttribute('data-bin') || 20);
    return {
      x: rect.left + ((binIdx + 0.5) / 64) * rect.width,
      y: rect.top + rect.height * 0.35,
      svgRect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
    };
  });
  await page.mouse.move(hoverTarget.x, hoverTarget.y);
  await page.waitForTimeout(160);
  const hoverCheck = await page.evaluate(() => {
    const readout = (document.querySelector('[data-m27-dt-readout]')?.textContent || '').trim();
    const crosshair = document.querySelector('[data-dt-crosshair]');
    const hoverCol = document.querySelector('[data-dt-hover-col]');
    return {
      readout,
      crosshairVisible: Boolean(crosshair && !crosshair.hasAttribute('hidden')),
      hoverColVisible: Boolean(hoverCol && !hoverCol.hasAttribute('hidden')),
    };
  });
  assert.equal(hoverCheck.crosshairVisible, true, 'Hovering SVG must display vertical crosshair');
  assert.equal(hoverCheck.hoverColVisible, true, 'Hovering SVG must highlight hovered bin column');
  assert.ok(
    hoverCheck.readout.includes('主世界') && hoverCheck.readout.includes('副世界') && /20(19|20|21)-/.test(hoverCheck.readout) && /109[6-9]-|110[0-2]-/.test(hoverCheck.readout),
    `Hover readout must display BOTH worlds' original dates & event titles, got "${hoverCheck.readout}"`,
  );

  // Shot 05a: 05a-dualtrack-2000yr-focus-hover-dark-1280.png (2000-yr focus_mainline + hover crosshair + live comparison bar!)
  await takeShot(page, '05a-dualtrack-2000yr-focus-hover-dark-1280.png');

  // Toggle 全跨度 -> ancient outlier appears & mainline compresses to < 5%; toggle back to 聚焦主线 -> restores >= 50%!
  await page.click('[data-m27-dt-view="full_span"]');
  await page.waitForTimeout(140);
  const fullSpanCheck = await page.evaluate(() => ({
    viewMode: document.querySelector('.m27-dual-track')?.getAttribute('data-dt-view-mode') || '',
    primaryDensePct: Number(document.querySelector('.m27-dual-track')?.getAttribute('data-dt-primary-dense-pct') || 0),
    startTick: (document.querySelector('[data-dt-tick="start"]')?.textContent || '').trim(),
  }));
  assert.equal(fullSpanCheck.viewMode, 'full_span', 'Clicking 全跨度 must switch viewMode to full_span');
  assert.ok(fullSpanCheck.primaryDensePct <= 5, `Under full_span, 2000-yr primary dense pct should be <=5%, got ${fullSpanCheck.primaryDensePct}%`);
  await page.click('[data-m27-dt-view="focus_mainline"]');
  await page.waitForTimeout(140);

  // Test compact zoom + / reset buttons
  const beforeZoomFoot = await page.evaluate(() => (document.querySelector('[data-dt-tick="start"]')?.textContent || '') + '|' + (document.querySelector('[data-dt-tick="end"]')?.textContent || ''));
  await page.click('[data-m27-dt-zoom="in"]');
  await page.waitForTimeout(120);
  const afterZoomInFoot = await page.evaluate(() => (document.querySelector('[data-dt-tick="start"]')?.textContent || '') + '|' + (document.querySelector('[data-dt-tick="end"]')?.textContent || ''));
  assert.notEqual(afterZoomInFoot, beforeZoomFoot, `Clicking + zoom button must narrow visible tick bounds (${beforeZoomFoot} -> ${afterZoomInFoot})`);
  await page.click('[data-m27-dt-zoom="reset"]');
  await page.waitForTimeout(120);

  // Real mouse drag on lower track ([data-dt-drag="shift"]) -> shifts alignment & reverse-syncs anchorSubInput!
  const beforeDrag = await page.evaluate(() => {
    const svg = document.querySelector('.m27-dt-svg');
    const r = svg.getBoundingClientRect();
    return {
      subAnchorVal: document.querySelector('[data-sub-field="anchorSubInput"]')?.value || '',
      alignReadout: (document.querySelector('[data-align-readout]')?.textContent || '').trim(),
      startX: r.left + r.width * 0.45,
      startY: r.top + r.height * 0.74,
      endX: r.left + r.width * 0.72,
    };
  });
  await page.mouse.move(beforeDrag.startX, beforeDrag.startY);
  await page.mouse.down();
  await page.mouse.move(beforeDrag.endX, beforeDrag.startY, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(320);
  const afterDrag = await page.evaluate(() => ({
    subAnchorVal: document.querySelector('[data-sub-field="anchorSubInput"]')?.value || '',
    alignReadout: (document.querySelector('[data-align-readout]')?.textContent || '').trim(),
    previewReady: Boolean(document.querySelector('.m26-preview-card.is-ready')),
  }));
  assert.notEqual(afterDrag.subAnchorVal, beforeDrag.subAnchorVal, `Dragging lower track MUST reverse-sync anchorSubInput (before="${beforeDrag.subAnchorVal}", after="${afterDrag.subAnchorVal}")`);
  assert.notEqual(afterDrag.alignReadout, beforeDrag.alignReadout, 'Dragging lower track MUST update align readout live');
  assert.equal(afterDrag.previewReady, true, 'After releasing drag, debounced 0-cost weave preview must stay .is-ready');

  // Switch to bridge_portal -> verify right-edge rate handle appears, drag it -> reverse-syncs timeRate!
  await page.click('[data-anchor-quick="main"] [data-anchor-preset="clock"]');
  await page.click('[data-anchor-quick="sub"] [data-anchor-preset="dense_start"]');
  await page.click('[data-sub-choice="linkKind"][data-val="bridge_portal"]');
  await page.waitForSelector('.m27-dt-rate-handle', { timeout: 5000 });
  await page.evaluate(() => {
    const dt = document.querySelector('.m27-dual-track');
    const body = document.querySelector('.m26-body');
    if (body && dt) {
      const br = body.getBoundingClientRect();
      const dr = dt.getBoundingClientRect();
      body.scrollTop = Math.max(0, dr.top - br.top + body.scrollTop - 80);
    }
  });
  await page.waitForTimeout(160);
  const rateDragTarget = await page.evaluate(() => {
    const grip = document.querySelector('.m27-dt-rate-handle .m27-dt-rate-grip');
    const svg = document.querySelector('.m27-dt-svg');
    const gr = grip.getBoundingClientRect();
    const sr = svg.getBoundingClientRect();
    return {
      handleCount: document.querySelectorAll('.m27-dt-rate-handle').length,
      rateBefore: document.querySelector('[data-sub-field="timeRate"]')?.value || '',
      inViewport: gr.top >= 0 && gr.bottom <= window.innerHeight,
      startX: gr.left + gr.width / 2,
      startY: gr.top + gr.height / 2,
      endX: Math.max(sr.left + 40, gr.left - sr.width * 0.28),
    };
  });
  assert.equal(rateDragTarget.handleCount, 1, 'bridge_portal MUST render exactly 1 right-edge rate drag handle');
  assert.equal(rateDragTarget.inViewport, true, 'Rate handle must be scrolled into visible viewport before dragging');
  await page.mouse.move(rateDragTarget.startX, rateDragTarget.startY);
  await page.mouse.down();
  await page.mouse.move(rateDragTarget.endX, rateDragTarget.startY, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(320);
  const afterRateDrag = await page.evaluate(() => ({
    rateAfter: document.querySelector('[data-sub-field="timeRate"]')?.value || '',
    rateTag: (document.querySelector('.m27-dt-rate-tag')?.textContent || '').trim(),
    previewReady: Boolean(document.querySelector('.m26-preview-card.is-ready')),
  }));
  assert.notEqual(afterRateDrag.rateAfter, rateDragTarget.rateBefore, `Dragging right-edge rate handle MUST reverse-sync timeRate input (before=${rateDragTarget.rateBefore}, after=${afterRateDrag.rateAfter})`);
  assert.ok(Number(afterRateDrag.rateAfter) > 1.1, `Dragging right-edge handle left must increase rate > 1.1x, got ${afterRateDrag.rateAfter}`);
  assert.equal(afterRateDrag.previewReady, true, 'Preview must remain .is-ready after rate handle drag');

  // Shot 05b: 05b-dualtrack-bridge-rate-drag-dark-1280.png (bridge_portal with visible right-edge rate handle & synced rate!)
  await takeShot(page, '05b-dualtrack-bridge-rate-drag-dark-1280.png');

  // Final zero-error gate
  assert.equal(consoleErrors.length, 0, `Unexpected console errors: ${consoleErrors.join(' | ')}`);
  assert.equal(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join(' | ')}`);

  console.log(JSON.stringify({
    ok: true,
    canonCoreRequests,
    spacetime3dRequests,
    scenarioA: {
      packetLength: scenACataclysm.packetLength,
      worldDLeaksInPacket: scenACataclysm.worldDLeaksInPacket.length,
      ripplesTargets: scenACataclysm.ripplesAfter.map((r) => `${r.targetWorldKey}:${r.linkKind}:${r.maxVisibility}`),
      livingWorldCallsFirst: scenALw.livingWorldCallsFirst,
      worldBHasPublicOpen: scenALw.pulseB.hasPublicOpen,
      worldCHighTierLeakPublicOpenNull: !scenALw.pulseC.hasPublicOpen,
      worldCHasCircleScoped: scenALw.pulseC.hasCircleScoped,
      crossWorldRelationCountAfterIdempotency: scenALw.storyRelsAfterSecond.length,
      impactCallCount: scenACataclysm.impactCallCount,
      worldBHardBefore: scenACataclysm.beforeErosion.tier,
      worldBHardAfterImpact: scenACataclysm.afterErosion.tier,
      rollbackRipples: rollbackA.ripplesCount,
      rollbackPulses: rollbackA.totalActivePulsesCount,
      rollbackRelations: rollbackA.storyRelsCount,
      rollbackWorldBHard: rollbackA.erosionAfterRollback.tier,
    },
    scenarioB: {
      worldCount: meta8.worldCount,
      conduitCount: meta8.conduitCount,
      rippleArcsCount: meta8.rippleArcsCount,
      orbitDrawCalls: orbitStats8.drawCalls,
      focusedDrawCalls: dcBeforeToggle,
      hudBoxesCount: catReadout.stats.hudBoxes?.length ?? 0,
      ripplesOffDrawCalls: statsRipplesOff.stats.drawCalls,
      ripplesRestoredDrawCalls: statsRipplesBackOn.stats.drawCalls,
      axialBlend: axialStats8.axialBlend,
      axialDrawCalls: axialStats8.drawCalls,
      axialClippedEvents: axialStats8.clippedOutEventCount,
      daylightDrawCalls: daylightLayout.stats.drawCalls,
      mobileScrollW: mobileLayout.docScrollW,
    },
    scenarioC: {
      idbMotherPacks: compInit.idbCount,
      colorGrid: colorGridCheck,
      eighthSecondaryBlocked: eighthBlockCheck.isWarning,
      filterFocusRetained: filterActiveCheck.focused && filterClearedCheck.focused,
      previewLlmCalls: composerFinalCheck.llmCalls,
      zeroInternalTokens: !FORBIDDEN_INTERNAL_RE.test(composerFinalCheck.text),
    },
    scenarioD: {
      dailyBigOrgRipples: scenD.dailyBigOrgRippleCount,
      dupDomainRejected: scenD.dupDomainRejected,
      zeroFloorBlindRipples: scenD.blindRippleCount,
      zeroFloorSpoilerPreviews: scenD.spoilerPreviewCount,
      sameTrunkPreviewArc: scenD.catArcSameTrunk,
      previewHudBoxes: previewZeroCheck.stats.hudBoxes?.length ?? 0,
      opaqueBannerAlpha: opaqueCheck.alpha,
      afterRemoveWorldCount: afterRemoveCheck.st.worldCount,
      afterRemoveLlmCalls: afterRemoveCheck.st.llmCalls,
    },
    scenarioE: {
      eraWarnShown: Boolean(eraWarnCheck.warnText),
      quickAlignedMain: afterQuickAlign.mainAnchorVal,
      quickAlignedSub: afterQuickAlign.subAnchorVal,
      quickFilledMain: afterQuickFill.mainAnchorVal,
      quickFilledSub: afterQuickFill.subAnchorVal,
      previewReady: afterQuickFill.previewReady,
      fullMergeRateLocked: fullMergeDualTrack.rateDisabled && fullMergeDualTrack.rateValue === '1' && fullMergeDualTrack.hasLockNote,
      bridgePortalRateUnlocked: !unlockedRateCheck.rateDisabled && customRateCheck.rateValue === '2',
      fullMergeRelocked: relockedCheck.rateDisabled && relockedCheck.rateValue === '1',
      dualTrackBars: [fullMergeDualTrack.primaryBarCount, fullMergeDualTrack.secondaryBarCount],
      eraClusterCount: fullMergeDualTrack.clusterOptions.length,
      earlyClusterAnchor: afterEarlyCluster.subAnchorVal,
      mainClusterAnchor: afterMainCluster.subAnchorVal,
      overlapFullMerge: fullMergeDualTrack.summaryText,
      overlapEarlyCluster: afterEarlyCluster.summaryText,
      overlapMainCluster: afterMainCluster.summaryText,
    },
    shotsDir: SHOTS_DIR || null,
    shotsTaken,
  }, null, 2));
} finally {
  await browser.close();
  server.close();
}
