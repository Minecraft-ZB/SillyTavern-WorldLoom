// Offline Playwright multi-viewport, dark/light, SwiftShader WebGL E2E + visual verification
// for WorldLoom M26 Multi-World Convergence (4-World 3D Spacetime Conduits, Strict Pre-Merge
// Isolation, Axial Pure Tunnel View, Mother-World Pack Library & Mid-Game Convergence Forge).
//
// 100% offline: ephemeral 127.0.0.1 loopback server using built dist/canon-core.mjs,
// dist/spacetime-3d.mjs, style.css, and in-memory esbuild bundle of world-convergence-ui.ts.
// Zero internet requests, zero ST server, zero paid calls, zero copyrighted/personal data.
// Writes ZERO files unless M26_SHOT_DIR is set in the environment.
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
const SHOTS_DIR = process.env.M26_SHOT_DIR ? resolve(process.env.M26_SHOT_DIR) : '';
if (SHOTS_DIR) mkdirSync(SHOTS_DIR, { recursive: true });

const STYLE_CSS = readFileSync(resolve(PLUGIN_ROOT, 'style.css'), 'utf8');
const CANON_CORE_JS = readFileSync(resolve(PLUGIN_ROOT, 'dist/canon-core.mjs'), 'utf8');
const SPACETIME_3D_JS = readFileSync(resolve(PLUGIN_ROOT, 'dist/spacetime-3d.mjs'), 'utf8');

// In-memory bundle of real ST host UI modules (world-convergence-ui.ts, mother-pack-store.ts, workspace-nav.ts)
// linked against the real built /canon-core.mjs so browser & UI share a single core runtime instance.
const harnessBuild = await build({
  stdin: {
    contents: String.raw`
      import {
        CanonEngine,
        GraphPanel,
        buildSpacetimeSceneModel,
        computeDiscProjection,
        deepClone,
        newId,
        packGraph,
        parseOriginLabel,
        setLang,
        sha256,
        validatePackText,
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
      // 4 Original Fictional Worlds (Schema 2.0.0 compliant, zero third-party IP)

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
          author_note: 'M26 E2E 虚构设定节点。',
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
        arcId,
        arcTitle,
        eventsSpec,
        coverageEndDay = 30,
      }) {
        const predicates = [
          { id: 'exists', description: '世界是否存在。', value_type: 'boolean' },
          { id: 'milestone_done', description: '阶段事件是否达成。', value_type: 'boolean' },
          { id: 'treaty_signed', description: '关键协约是否生效。', value_type: 'boolean' },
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
            locationIds: [placeId],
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

        return {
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
            facts: [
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
            ],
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
      }

      function buildFourOriginalPacks() {
        const packA = makeWorldPack({
          packId: 'qingqiong-harbor',
          title: '青穹港历',
          description: '群岛潮汐航道与远洋天文港构成的海洋贸易世界。',
          sourceId: 'src_qingqiong',
          worldEntityId: 'world_qingqiong',
          worldName: '青穹海境',
          placeId: 'loc_east_port',
          placeName: '青穹东港',
          persons: [
            { id: 'p_linlan', name: '林岚', desc: '青穹航联首席领航长。' },
            { id: 'p_shenhe', name: '沈禾', desc: '远洋港务院星图测绘官。' },
          ],
          orgs: [
            { id: 'org_chenxi', name: '青穹航联', desc: '统辖东港商船队的海运同盟。' },
            { id: 'org_harbor_court', name: '远洋港务院', desc: '主持灯塔与海道法则的港务议事机构。' },
          ],
          arcId: 'arc_qingqiong',
          arcTitle: '青穹潮汐航纪',
          eventsSpec: [
            { id: 'a_ev_1', title: '青穹星港启航礼', day: 1, hour: 9, classification: 'HARD', summary: '青穹东港举行年度启航礼，林岚正式接掌领航仪。', entityIds: ['p_linlan', 'p_shenhe', 'org_chenxi'], outcomePred: 'milestone_done' },
            { id: 'a_ev_2', title: '白汐灯塔密约', day: 3, hour: 10, classification: 'SOFT', summary: '林岚与港务院在白汐灯塔校验远海航路协议。', entityIds: ['p_linlan', 'org_chenxi', 'org_harbor_court'] },
            { id: 'a_ev_3', title: '东港潮雾测绘', day: 6, hour: 14, classification: 'SOFT', summary: '沈禾带队完成暗礁带星图校准，记录到异常气压。', entityIds: ['p_shenhe', 'org_harbor_court'] },
            { id: 'a_ev_4', title: '双界港务共议', day: 16, hour: 11, classification: 'SOFT', summary: '汇流后的青穹东港召开联合港务共议，确立跨界通行章程。', entityIds: ['p_linlan', 'p_shenhe', 'org_chenxi', 'org_harbor_court'] },
            { id: 'a_ev_5', title: '青穹联合航道定约', day: 19, hour: 15, classification: 'HARD', summary: '青穹航联与多界代表共同签署自由航道公约。', entityIds: ['p_linlan', 'org_chenxi', 'org_harbor_court'], outcomePred: 'treaty_signed', outcomeEntityId: 'loc_east_port' },
            { id: 'a_ev_6', title: '北境星海远航', day: 27, hour: 9, classification: 'FREE', summary: '远洋旗舰队沿新定航道向北境群岛扬帆起航。', entityIds: ['p_linlan', 'org_chenxi'] },
          ],
        });

        const packB = makeWorldPack({
          packId: 'chisha-guild',
          title: '赤砂商盟',
          description: '横贯赤红盐漠与绿洲驿站的驼队商盟世界。',
          sourceId: 'src_chisha',
          worldEntityId: 'world_chisha',
          worldName: '赤砂瀚海',
          placeId: 'loc_red_oasis',
          placeName: '赤砂绿洲站',
          persons: [
            { id: 'p_shayan', name: '沙彦', desc: '赤砂驼商盟总护队使。' },
            { id: 'p_huoqin', name: '火琴', desc: '绿洲驿站星盐契约师。' },
          ],
          orgs: [
            { id: 'org_caravan', name: '赤砂驼商盟', desc: '连通盐漠七座绿洲的大型商旅联合体。' },
          ],
          arcId: 'arc_chisha',
          arcTitle: '赤砂星盐商道',
          eventsSpec: [
            { id: 'b_ev_1', title: '赤砂商道开契', day: 1, hour: 15, classification: 'HARD', summary: '沙彦与火琴在赤砂绿洲站立下新季驼队通行契约。', entityIds: ['p_shayan', 'p_huoqin', 'org_caravan'], outcomePred: 'milestone_done' },
            { id: 'b_ev_2', title: '炎风沙暴护队', day: 3, hour: 16, classification: 'SOFT', summary: '沙彦率驼队穿越炎风谷沙暴，保住整批晶盐货箱。', entityIds: ['p_shayan', 'org_caravan'] },
            { id: 'b_ev_3', title: '盐漠绿洲勘水', day: 5, hour: 11, classification: 'SOFT', summary: '火琴在旧盐井测得地下暗河转向，提醒商盟提前备水。', entityIds: ['p_huoqin', 'org_caravan'] },
            { id: 'b_ev_4', title: '赤砂蜃楼异兆', day: 8, hour: 17, classification: 'SOFT', summary: '赤砂地平线连续三夜浮现潮汐星港海市蜃楼。', entityIds: ['p_shayan', 'p_huoqin', 'org_caravan'] },
            { id: 'b_ev_5', title: '砂海商团进驻东港', day: 17, hour: 10, classification: 'SOFT', summary: '汇流完成后，赤砂驼商盟首批晶盐车队沿新陆桥驶入港务区。', entityIds: ['p_shayan', 'p_huoqin', 'org_caravan'] },
            { id: 'b_ev_6', title: '双界晶盐贸易会', day: 20, hour: 14, classification: 'SOFT', summary: '沙彦与火琴在联合港口主持双界晶盐与星图互换盛会。', entityIds: ['p_shayan', 'org_caravan'] },
            { id: 'b_ev_7', title: '赤砂商盟回迁裂谷', day: 26, hour: 11, classification: 'HARD', summary: '世界分叉后，赤砂商盟携新航图重返独立盐漠轨道。', entityIds: ['p_shayan', 'p_huoqin', 'org_caravan'], outcomePred: 'treaty_signed', outcomeEntityId: 'loc_red_oasis' },
            { id: 'b_ev_8', title: '新赤砂星历纪元', day: 29, hour: 13, classification: 'FREE', summary: '赤砂绿洲站竖起双界纪念碑，开启独立商历新纪元。', entityIds: ['p_huoqin', 'org_caravan'] },
          ],
        });

        const packC = makeWorldPack({
          packId: 'xingwu-spire',
          title: '星雾尖塔',
          description: '悬于高空星云带中的光棱镜观测塔群世界。',
          sourceId: 'src_xingwu',
          worldEntityId: 'world_xingwu',
          worldName: '星雾云层',
          placeId: 'loc_prism_spire',
          placeName: '星雾观星尖塔',
          persons: [
            { id: 'p_wuge', name: '雾歌', desc: '星雾观测团首席光棱调律者。' },
          ],
          orgs: [
            { id: 'org_spire_order', name: '星雾观测团', desc: '执掌高空折跃棱镜的学者结社。' },
          ],
          arcId: 'arc_xingwu',
          arcTitle: '星雾折跃纪事',
          eventsSpec: [
            { id: 'c_ev_1', title: '星雾棱镜校准', day: 2, hour: 10, classification: 'SOFT', summary: '雾歌调试七重星雾棱镜，捕捉到异界海岸脉冲。', entityIds: ['p_wuge', 'org_spire_order'] },
            { id: 'c_ev_2', title: '尖塔折跃门试航', day: 11, hour: 18, classification: 'HARD', summary: '星雾观测团成功维持跨界通道光门稳定运行。', entityIds: ['p_wuge', 'org_spire_order'], outcomePred: 'milestone_done' },
            { id: 'c_ev_3', title: '云港星历互通', day: 18, hour: 12, classification: 'SOFT', summary: '星雾使节通过跨界拱门向青穹东港递送星象年鉴。', entityIds: ['p_wuge', 'org_spire_order'] },
            { id: 'c_ev_4', title: '星雾深空回响', day: 28, hour: 16, classification: 'FREE', summary: '尖塔阵列记录下四界共振的长期星轨参数。', entityIds: ['p_wuge', 'org_spire_order'] },
          ],
        });

        const packD = makeWorldPack({
          packId: 'chaoxi-rift',
          title: '潮汐裂谷',
          description: '深海地热渊谷与高频回声水晶构成的隐秘渊域。',
          sourceId: 'src_chaoxi',
          worldEntityId: 'world_chaoxi',
          worldName: '潮汐裂谷域',
          placeId: 'loc_echo_rift',
          placeName: '深潮回声渊',
          persons: [
            { id: 'p_lanxi', name: '澜汐', desc: '潮汐守渊会高阶听潮者。' },
          ],
          orgs: [
            { id: 'org_rift_keepers', name: '潮汐守渊会', desc: '监控深渊高阶余波的隐秘守望团。' },
          ],
          arcId: 'arc_chaoxi',
          arcTitle: '深潮余波录',
          eventsSpec: [
            { id: 'd_ev_1', title: '裂谷潮声苏醒', day: 4, hour: 15, classification: 'SOFT', summary: '深潮回声渊检测到远方世界海潮的微弱谐振。', entityIds: ['p_lanxi', 'org_rift_keepers'] },
            { id: 'd_ev_2', title: '深潮高阶波纹逸散', day: 15, hour: 20, classification: 'HARD', summary: '高位回声水晶穿透屏障，在青穹外海留下微弱潮汐印记。', entityIds: ['p_lanxi', 'org_rift_keepers'], outcomePred: 'milestone_done' },
            { id: 'd_ev_3', title: '渊底星标重塑', day: 24, hour: 14, classification: 'SOFT', summary: '澜汐封印过载晶柱，将渗漏余波收束于深渊观测带。', entityIds: ['p_lanxi', 'org_rift_keepers'] },
          ],
        });

        return { packA, packB, packC, packD };
      }

      const PACKS = buildFourOriginalPacks();

      // -----------------------------------------------------------------------------------------
      // Scenario 1: 4-World Complex Topology (weaveWorldPacks -> GraphPanel -> Spacetime3D + Disc)

      const MERGE_TICK = tickOf(14, 12);
      const SPLIT_TICK = tickOf(23, 12);
      const BRIDGE_TICK = tickOf(12, 10);
      const LEAK_TICK = tickOf(15, 9);

      const woven4 = weaveWorldPacks(
        [
          { worldKey: 'main', isPrimary: true, pack: PACKS.packA, label: '青穹港历', colorHex: '#38bdf8' },
          { worldKey: 'chisha', isPrimary: false, pack: PACKS.packB, label: '赤砂商盟', colorHex: '#fb923c', splitAtTick: SPLIT_TICK },
          { worldKey: 'xingwu', isPrimary: false, pack: PACKS.packC, label: '星雾尖塔', colorHex: '#a78bfa' },
          { worldKey: 'chaoxi', isPrimary: false, pack: PACKS.packD, label: '潮汐裂谷', colorHex: '#34d399' },
        ],
        [
          {
            id: 'link_chisha',
            kind: 'full_merge',
            fromWorldKey: 'main',
            toWorldKey: 'chisha',
            timing: 'present',
            atTick: MERGE_TICK,
            omenSpanMinutes: 2 * DAY,
            title: '青穹与赤砂全面合流',
            description: '潮汐海境与赤砂盐漠在星标潮峰处合流为同一主干舞台。',
          },
          {
            id: 'link_xingwu',
            kind: 'bridge_portal',
            fromWorldKey: 'main',
            toWorldKey: 'xingwu',
            timing: 'present',
            atTick: BRIDGE_TICK,
            title: '星雾跨界折跃门开启',
            description: '高空观星尖塔架起双向跨界光桥。',
          },
          {
            id: 'link_chaoxi',
            kind: 'high_tier_leak',
            fromWorldKey: 'main',
            toWorldKey: 'chaoxi',
            timing: 'future',
            atTick: LEAK_TICK,
            title: '潮汐裂谷高阶渗透',
            description: '深渊回声波纹悄然渗入主世界外海。',
          },
        ],
      );

      if (!woven4.ok || !woven4.loaded || !woven4.config) {
        throw new Error('4-world weaveWorldPacks failed: ' + JSON.stringify(woven4.errors));
      }

      const origin4 = parseOriginLabel(woven4.loaded.pack.calendar?.origin_label) || { y: 2026, m: 6, d: 1 };
      const graph4 = packGraph(woven4.loaded, origin4);
      graph4.nowTick = tickOf(17, 10);

      const ORG_SCALES = new Map([
        ['org_chenxi', [
          { tick: tickOf(1, 9), scaleWeight: 30, tier: 'local', dissolved: false },
          { tick: tickOf(16, 11), scaleWeight: 62, tier: 'regional', dissolved: false },
          { tick: tickOf(27, 9), scaleWeight: 84, tier: 'continental', dissolved: false },
        ]],
        ['org_harbor_court', [
          { tick: tickOf(1, 9), scaleWeight: 72, tier: 'continental', dissolved: false },
          { tick: tickOf(27, 9), scaleWeight: 78, tier: 'continental', dissolved: false },
        ]],
        ['w_chisha__org_caravan', [
          { tick: tickOf(1, 15), scaleWeight: 38, tier: 'local', dissolved: false },
          { tick: tickOf(17, 10), scaleWeight: 68, tier: 'regional', dissolved: false },
          { tick: tickOf(29, 13), scaleWeight: 80, tier: 'continental', dissolved: false },
        ]],
        ['w_xingwu__org_spire_order', [
          { tick: tickOf(2, 10), scaleWeight: 52, tier: 'regional', dissolved: false },
          { tick: tickOf(28, 16), scaleWeight: 66, tier: 'regional', dissolved: false },
        ]],
        ['w_chaoxi__org_rift_keepers', [
          { tick: tickOf(4, 15), scaleWeight: 48, tier: 'regional', dissolved: false },
          { tick: tickOf(24, 14), scaleWeight: 60, tier: 'regional', dissolved: false },
        ]],
      ]);

      const sceneModel4 = buildSpacetimeSceneModel(graph4, {
        mode: 'current',
        spoilers: true,
        orgScaleTracks: ORG_SCALES,
        convergence: woven4.config,
      });

      let panel = null;
      let loaderPromise = null;
      let savedPrefs = {};

      registerWorkspaceNav({
        onSwitch: () => {},
        isEnabled: () => true,
      });

      function mountFourWorldPanel(initialPrefs = { spacetime3d: true }) {
        if (panel) panel.destroy();
        savedPrefs = { ...initialPrefs };
        panel = new GraphPanel(
          () => ({ pack: graph4, current: graph4, spoilers: true }),
          () => {},
        );
        panel.setHeaderAddon((slot) => mountWorkspaceNav(slot, 'graph'));
        panel.configureView(savedPrefs, (patch) => {
          savedPrefs = { ...savedPrefs, ...patch };
        });
        panel.getConvergence = () => woven4.config;
        panel.onOpenConvergence = () => {};
        panel.getSpacetimeOrgScales = (orgIds, ticks) => {
          const out = new Map();
          for (const id of orgIds) {
            if (ORG_SCALES.has(id)) out.set(id, ORG_SCALES.get(id));
            else out.set(id, ticks.map((tk) => ({ tick: tk, scaleWeight: 32, tier: 'local', dissolved: false })));
          }
          return out;
        };
        panel.loadSpacetime3D = () => {
          if (!loaderPromise) {
            const url = new URL('/spacetime-3d.mjs', location.origin).href;
            loaderPromise = import(url);
          }
          return loaderPromise;
        };
        panel.toggle(true);
        return panel;
      }

      // -----------------------------------------------------------------------------------------
      // Scenario 2: Real CanonEngine (in-memory host + scripted model) + IndexedDB Mother Packs
      //             + real openWorldConvergenceModal

      class MemoryScriptedModel {
        constructor() {
          this.calls = [];
          this.drafts = [];
          this.nextEvaluate = null;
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
              const now = input.current_time ? { day: input.current_time.day, minute: input.current_time.minute } : { day: 1, minute: 600 };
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
                      effects: (c.original_outcomes || []).map((o) => ({ op: 'set', entity_id: o.entity_id, predicate: o.predicate, value: o.value })),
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
          const next = this.drafts.shift();
          return next || '海风轻拂青穹东港，灯塔信号如常闪烁。';
        }
      }

      class MemoryHost {
        constructor(model) {
          this.model = model;
          this.chat = [
            { role: 'gm', text: '欢迎来到青穹东港，星港潮声正起。', mid: newId('msg'), vid: newId('var') },
          ];
          this.campaignData = null;
          this.saves = 0;
          this.chatIdValue = 'm26-e2e-chat';
          this.integrityValue = 'm26-int-1';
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
        now() { return 1_750_000_000_000; }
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

      let composerCtx = null;

      async function setupComposerScenario() {
        if (panel) {
          panel.destroy();
          panel = null;
        }
        closeWorldConvergenceModal();

        // Start from a clean IndexedDB canon-mother-packs-v1 so counts are deterministic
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

        const model = new MemoryScriptedModel();
        const host = new MemoryHost(model);
        const engine = new CanonEngine(host, { taskTimeoutMs: 5000, draftTimeoutMs: 5000 });

        // Bind World A at Day 1 10:00 (after a_ev_1 Day 1 09:00), then play 1 real turn advancing to Day 6 12:00
        // so World B's Day 1 15:00 (b_ev_1), Day 3 16:00 (b_ev_2), Day 5 11:00 (b_ev_3) all sit strictly in (startTick, mergeTick].
        const packAJson = JSON.stringify(PACKS.packA);
        const packBJson = JSON.stringify(PACKS.packB);
        const packCJson = JSON.stringify(PACKS.packC);

        await engine.bind(packAJson, { startTick: tickOf(1, 10), mode: 'new' });
        await engine.reconcile('m26_e2e_init');

        host.addUser('我们在青穹东港核对完灯塔航标，静待潮汐转稳。');
        model.draft('林岚与沈禾在青穹东港校完远洋航表，潮雾渐散，时间已至第六日正午。[M26-T1]');
        model.nextEvaluate = () => ({
          scene_end: { lo: { day: 6, minute: 720 }, hi: { day: 6, minute: 720 }, precision: 'minute' },
          occurrences: [
            {
              ref: 'occ_port_log',
              title: '东港航表复核',
              account: '林岚与沈禾核对完东港航表，静待后续海况。',
              actors: ['p_linlan', 'p_shenhe'],
              affected: [],
              locations: ['loc_east_port'],
              time: { lo: { day: 6, minute: 720 }, hi: { day: 6, minute: 720 }, precision: 'minute' },
              causes: [],
              quote: '林岚与沈禾在青穹东港校完远洋航表',
              pack_event_id: null,
              disposition: null,
              ref_phrases: [],
              visibility: 'public',
              knowers: [],
              origin: 'gm',
            },
          ],
        });
        const turnOk = await engine.runOperation('normal');
        model.nextEvaluate = null;
        if (!turnOk) {
          throw new Error('Initial campaign turn failed: ' + JSON.stringify(engine.lastTrace));
        }

        // Save 2 fictional Mother World Packs into IndexedDB canon-mother-packs-v1
        const savedB = await saveMotherPack(packBJson, { sourceKind: 'upload', colorHex: '#fb923c' });
        const savedC = await saveMotherPack(packCJson, { sourceKind: 'upload', colorHex: '#a78bfa' });
        if (!savedB.ok || !savedC.ok) {
          throw new Error('saveMotherPack failed: ' + JSON.stringify({ savedB, savedC }));
        }

        // Verify actual IndexedDB persistence (not memory fallback)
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
        composerCtx = {
          model,
          host,
          engine,
          savedB,
          savedC,
          idbCount,
          listedCount: listed.length,
          lastFloorMsgId: host.chat[host.chat.length - 1].mid,
          llmCallsBeforeMerge: model.calls.length,
        };

        openWorldConvergenceModal({
          engine,
          initialTab: 'library',
          onOpenGraph3D: () => {},
        });

        return {
          idbCount,
          listedCount: listed.length,
          storyNow: engine.storyNow(),
          chatLen: host.chat.length,
          llmCallsBeforeMerge: model.calls.length,
        };
      }

      window.__M26 = {
        initFourWorld() {
          closeWorldConvergenceModal();
          loaderPromise = null;
          mountFourWorldPanel({ spacetime3d: true });
          const chishaConduit = sceneModel4.conduits.find((c) => c.id === 'chisha');
          const chishaSplit = sceneModel4.conduits.find((c) => c.id === 'chisha_split');
          const bPreEvents = sceneModel4.events
            .filter((e) => e.conduitId === 'chisha')
            .map((e) => ({ id: e.id, title: e.title, u: e.u, tick: e.tick, worldKey: e.worldKey }));
          const postMergeMainEvents = sceneModel4.events
            .filter((e) => e.conduitId === 'main' && e.u >= (chishaConduit?.mergeTo?.atU ?? 0.5) && e.u < (chishaSplit?.forkFrom?.atU ?? 0.9))
            .map((e) => ({ id: e.id, title: e.title, u: e.u, tick: e.tick, worldKey: e.worldKey }));
          return {
            worldCount: woven4.config.worlds.length,
            linkCount: woven4.config.links.length,
            conduitIds: sceneModel4.conduits.map((c) => c.id),
            portalKinds: (sceneModel4.portalLinks || []).map((p) => p.kind),
            mergeU: chishaConduit?.mergeTo?.atU ?? null,
            splitU: chishaSplit?.forkFrom?.atU ?? null,
            bPreEvents,
            postMergeMainEvents,
          };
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
        computeDiscAt(sliceU, focusedConduitId, worldFilter, windowHalfSpan) {
          const span = windowHalfSpan ?? (sceneModel4.events.length ? Math.max(0.0045, Math.min(0.16, 10 / sceneModel4.events.length)) : 0.14);
          const proj = computeDiscProjection(
            sceneModel4,
            {
              sliceU,
              windowHalfSpan: span,
              selectedEntityId: null,
              focusedConduitId,
              canvasTheme: document.querySelector('.st3d-stage')?.getAttribute('data-canvas-theme') === 'daylight' ? 'daylight' : 'deep',
              worldFilter,
            },
            300,
            260,
          );
          return {
            visibleEvents: proj.visibleEvents.map((v) => ({
              id: v.ev.id,
              title: v.ev.title,
              conduitId: v.ev.conduitId,
              worldKey: v.ev.worldKey,
              isCrossWorld: Boolean(v.ev.isCrossWorld),
              u: v.ev.u,
            })),
            activeEntities: proj.activeEntities.map((a) => ({
              entityId: a.ent.entityId,
              name: a.ent.name,
              worldKey: a.ent.worldKey,
            })),
          };
        },
        setSliderU(u) {
          const sl = document.querySelector('.st3d-slider');
          if (!sl) return false;
          sl.value = String(Math.round(u * 1000));
          sl.dispatchEvent(new Event('input', { bubbles: true }));
          return true;
        },
        getPanelReadout() {
          return {
            isoBadge: (document.querySelector('[data-st3d-iso-badge]')?.textContent || '').trim(),
            isoClass: document.querySelector('[data-st3d-iso-badge]')?.className || '',
            evTitle: (document.querySelector('.st3d-ev-title')?.textContent || '').trim(),
            readout: (document.querySelector('[data-st3d-readout]')?.textContent || '').trim(),
            discSub: (document.querySelector('[data-st3d-disc-sub]')?.textContent || '').trim(),
            camBadge: (document.querySelector('[data-st3d-cam]')?.textContent || '').trim(),
            sliderVal: Number(document.querySelector('.st3d-slider')?.value || 0),
          };
        },
        setupComposerScenario,
        markLlmBaseline() {
          if (!composerCtx) return 0;
          composerCtx.llmCallsBeforeMerge = composerCtx.model.calls.length;
          return composerCtx.llmCallsBeforeMerge;
        },
        inspectComposerEngine() {
          if (!composerCtx) return null;
          const { engine, model, host, llmCallsBeforeMerge, lastFloorMsgId } = composerCtx;
          const conv = engine.getConvergence();
          const replay = engine.current?.replay;
          const preMergeLedger = (replay?.ledger || []).filter((r) => String(r.recordId || '').startsWith('rec_conv_'));
          const preMergeDisps = [...(replay?.state?.dispositions?.keys() || [])].filter((id) => String(id).startsWith('w_chisha__'));
          const anchoredManuals = (engine.campaign()?.manualRecords || []).filter((m) => m.convergenceWorldKey === 'chisha');
          return {
            worldsCount: conv?.worlds?.length ?? 0,
            worldLabels: (conv?.worlds || []).map((w) => w.label),
            llmCallsDelta: model.calls.length - llmCallsBeforeMerge,
            replayIssue: replay?.issue ?? null,
            appliedCount: replay?.applied?.length ?? 0,
            preMergeLedgerCount: preMergeLedger.length,
            preMergeLedgerIds: preMergeLedger.map((r) => r.recordId),
            preMergeDispositions: preMergeDisps,
            anchoredManualCount: anchoredManuals.length,
            anchoredToLastFloor: anchoredManuals.every((m) => m.afterMessageId === lastFloorMsgId),
            chatLen: host.chat.length,
          };
        },
        async deleteLastFloorAndReconcile() {
          if (!composerCtx) throw new Error('composerCtx not initialized');
          const { engine, host } = composerCtx;
          const removed = host.removeLast();
          await engine.reconcile('delete');
          return {
            removedMsgId: removed?.mid || null,
            after: window.__M26.inspectComposerEngine(),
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
  <title>WorldLoom M26 Multi-World E2E</title>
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
    window.SillyTavern = {
      getContext() {
        return {
          currentUser: { handle: 'm26-e2e-user' },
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
async function takeShot(page, filename) {
  if (!SHOTS_DIR) return;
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
  // SCENARIO 1: 4-World Complex Topology Real WebGL + 2D Optical Disc E2E
  // ============================================================================================

  const meta4 = await page.evaluate(() => window.__M26.initFourWorld());
  assert.equal(meta4.worldCount, 4, 'Expected 4 woven worlds');
  assert.equal(meta4.linkCount, 3, 'Expected 3 convergence links');
  assert.ok(meta4.conduitIds.includes('main'), 'Expected main conduit');
  assert.ok(meta4.conduitIds.includes('chisha'), 'Expected World B pre-merge conduit');
  assert.ok(meta4.conduitIds.includes('chisha_split'), 'Expected World B split conduit');
  assert.ok(meta4.conduitIds.includes('xingwu'), 'Expected World C parallel bridge conduit');
  assert.ok(meta4.conduitIds.includes('chaoxi'), 'Expected World D parallel leak conduit');
  assert.ok(meta4.portalKinds.includes('full_merge'), 'Expected full_merge portal');
  assert.ok(meta4.portalKinds.includes('bridge_portal'), 'Expected bridge_portal portal');
  assert.ok(meta4.portalKinds.includes('high_tier_leak'), 'Expected high_tier_leak portal');
  assert.ok(meta4.portalKinds.includes('split'), 'Expected split portal');
  assert.ok(meta4.mergeU !== null && meta4.splitU !== null && meta4.mergeU < meta4.splitU, 'Expected mergeU < splitU');

  await page.waitForSelector('#canon-graph-panel');
  await page.click('#canon-graph-panel [data-act="map"]');
  await page.waitForSelector('.st3d-gl-canvas', { timeout: 12000 });
  await page.waitForTimeout(450);
  assert.equal(spacetime3dRequests, 1, 'Built dist/spacetime-3d.mjs must be lazily loaded once');

  // 1a. Verify WebGL health + Draw Calls gate (<= 20 for 4 worlds + rings + bridge + leak + split)
  const orbitStats = await page.evaluate(() => window.__M26.getStats());
  assert.ok(orbitStats && orbitStats.webglAvailable === true, 'WebGL must be available');
  assert.equal(orbitStats.contextLost, false, 'WebGL context must not be lost');
  assert.ok(orbitStats.renderCount >= 1, '3D renderer must have painted >= 1 frame');
  assert.ok(
    orbitStats.drawCalls > 0 && orbitStats.drawCalls <= 20,
    `4-world draw calls must be in (0, 20], got ${orbitStats.drawCalls}`,
  );

  // 1b. Verify top multi-world pill bar: 全部世界 + 4 colored world pills + 仅看跨界 + .st3d-iso-badge
  const worldBarInfo = await page.evaluate(() => {
    const bar = document.querySelector('.st3d-world-bar');
    if (!bar) return null;
    const pills = [...bar.querySelectorAll('.st3d-world-pill')].map((el) => ({
      key: el.getAttribute('data-st3d-world'),
      text: (el.textContent || '').trim(),
      hasColorDot: Boolean(el.querySelector('.st3d-pill-dot')),
      visible: el.offsetWidth > 0 && el.offsetHeight > 0,
    }));
    const badge = bar.querySelector('.st3d-iso-badge');
    return {
      pills,
      badgeVisible: Boolean(badge && badge.offsetWidth > 0 && badge.offsetHeight > 0),
      badgeText: (badge?.textContent || '').trim(),
    };
  });
  assert.ok(worldBarInfo, 'Top .st3d-world-bar must be present');
  assert.equal(worldBarInfo.pills.length, 6, `Expected 6 pills (all + 4 worlds + cross), got ${worldBarInfo.pills.length}`);
  assert.ok(worldBarInfo.pills.some((p) => p.key === 'all' && p.text.includes('全部世界') && p.visible), 'Missing 全部世界 pill');
  assert.ok(worldBarInfo.pills.some((p) => p.key === 'cross' && p.text.includes('仅看跨界') && p.visible), 'Missing 仅看跨界 pill');
  for (const [key, label] of [['main', '青穹港历'], ['chisha', '赤砂商盟'], ['xingwu', '星雾尖塔'], ['chaoxi', '潮汐裂谷']]) {
    const found = worldBarInfo.pills.find((p) => p.key === key);
    assert.ok(found && found.visible && found.hasColorDot && found.text.includes(label), `Missing colored world pill ${key} (${label})`);
  }
  assert.equal(worldBarInfo.badgeVisible, true, '.st3d-iso-badge must be visible');

  // Frame all 4 glass conduits, merge ring, bridge arch, leak filaments & split fork nicely for Shot 1
  const glBox = await page.locator('.st3d-gl-canvas').boundingBox();
  assert.ok(glBox && glBox.width > 300 && glBox.height > 200, '3D WebGL canvas must have valid viewport box');
  await page.mouse.move(glBox.x + glBox.width * 0.5, glBox.y + glBox.height * 0.5);
  for (let i = 0; i < 4; i++) {
    await page.mouse.wheel(0, 130);
    await page.waitForTimeout(25);
  }
  // Gentle 3/4 diagonal orbit so all 4 colored tubes, merge ring, bridge arch, leak filaments & split fork separate cleanly
  await page.mouse.down();
  await page.mouse.move(glBox.x + glBox.width * 0.5 - 110, glBox.y + glBox.height * 0.5 + 32, { steps: 10 });
  await page.mouse.up();
  await page.mouse.move(glBox.x + 12, glBox.y + 12);
  await page.waitForTimeout(550);

  // Shot 1: 01-multiworld-orbit-dark-1440.png
  await takeShot(page, '01-multiworld-orbit-dark-1440.png');

  // Reset camera before switching to World B pre-merge
  await page.click('[data-st3d-act="reset"]');
  await page.waitForTimeout(300);

  // 1c. Strict Pre-Merge Isolation on World B (赤砂商盟, sliceU < mergeU)
  await page.click('.st3d-world-pill[data-st3d-world="chisha"]');
  await page.waitForTimeout(250);

  // Move slider explicitly to World B's 2nd pre-merge event (b_ev_2: 炎风沙暴护队, Day 3, strictly < mergeU & far from omenU)
  assert.ok(meta4.bPreEvents.length >= 3, 'World B should have >= 3 pre-merge events');
  const bEv1 = meta4.bPreEvents[0];
  const bEv2 = meta4.bPreEvents[1];
  const bEv3 = meta4.bPreEvents[2];
  assert.ok(bEv2.u < meta4.mergeU, 'bEv2.u must be strictly before mergeU');

  await page.evaluate((u) => window.__M26.setSliderU(u), bEv2.u);
  await page.waitForTimeout(450);

  const preMergeReadout = await page.evaluate(() => window.__M26.getPanelReadout());
  assert.ok(
    preMergeReadout.isoBadge.includes('汇流前各自独立'),
    `Expected pre-merge isolation badge, got "${preMergeReadout.isoBadge}"`,
  );
  assert.equal(
    preMergeReadout.evTitle,
    bEv2.title,
    `Expected focused pre-merge World B event "${bEv2.title}", got "${preMergeReadout.evTitle}"`,
  );

  // Verify 2D Optical Disc projection strictly isolates World B before merge:
  // - 0 World A (main), World C (xingwu), or World D (chaoxi) events
  // - 0 events at/after mergeU (including foreign cross-world links like w_conv__link_link_chaoxi)
  // - only World B native events (and at wide span, at most World B's own pre-merge omen)
  const discPreMerge = await page.evaluate((u) => window.__M26.computeDiscAt(u, 'chisha', 'chisha'), bEv2.u);
  assert.ok(discPreMerge.visibleEvents.length > 0, '2D disc must project World B events before merge');
  assert.equal(
    discPreMerge.visibleEvents.filter((e) => e.worldKey === 'main' || e.worldKey === 'xingwu' || e.worldKey === 'chaoxi').length,
    0,
    `ZERO foreign-world events may leak into World B pre-merge disc! Got: ${JSON.stringify(discPreMerge.visibleEvents)}`,
  );
  assert.equal(
    discPreMerge.visibleEvents.filter((e) => e.u >= meta4.mergeU).length,
    0,
    `ZERO post-merge events (>= mergeU) may leak into World B pre-merge disc! Got: ${JSON.stringify(discPreMerge.visibleEvents)}`,
  );
  assert.ok(
    discPreMerge.visibleEvents.every(
      (e) => (e.worldKey === 'chisha' && e.conduitId === 'chisha') || (e.id === 'w_conv__omen_link_chisha' && e.u < meta4.mergeU),
    ),
    `Only World B pre-merge events (or World B's own pre-merge omen) may appear in World B's pre-merge disc, got: ${JSON.stringify(discPreMerge.visibleEvents)}`,
  );
  // Under normal local focus span well before omenU, 100% of disc events belong purely to World B
  const discPreMergePure = await page.evaluate((u) => window.__M26.computeDiscAt(u, 'chisha', 'chisha', 0.08), bEv2.u);
  assert.ok(discPreMergePure.visibleEvents.length >= 2, 'Pure pre-merge disc slice must project World B events');
  assert.ok(
    discPreMergePure.visibleEvents.every((e) => e.worldKey === 'chisha' && e.conduitId === 'chisha'),
    `100% of pure pre-merge 2D disc events must belong to World B (chisha), got: ${JSON.stringify(discPreMergePure.visibleEvents)}`,
  );
  assert.ok(discPreMerge.activeEntities.length > 0, '2D disc must project World B entities before merge');
  assert.ok(
    discPreMerge.activeEntities.every((ent) => ent.worldKey === 'chisha'),
    `100% of active 2D disc entities must belong to World B (chisha), got: ${JSON.stringify(discPreMerge.activeEntities)}`,
  );

  // Verify 2D disc canvas painted non-empty pixels
  const discPixelsOk = await page.evaluate(() => {
    const c = document.querySelector('.st3d-disc-canvas');
    if (!c || c.width === 0 || c.height === 0) return false;
    const ctx = c.getContext('2d');
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    let nonZero = 0;
    for (let i = 3; i < data.length; i += 64) if (data[i] > 20) nonZero++;
    return nonZero > 20;
  });
  assert.equal(discPixelsOk, true, '2D optical disc canvas must render visible pixels');

  // Shot 2: 02-premerge-worldb-isolated-dark-1440.png
  await takeShot(page, '02-premerge-worldb-isolated-dark-1440.png');

  // Verify 上一幕 / 下一幕 strictly stay on World B and never bleed into World A's Day 1 / Day 3 events!
  await page.click('[data-st3d-act="prev"]');
  await page.waitForTimeout(220);
  const afterPrev = await page.evaluate(() => window.__M26.getPanelReadout());
  assert.equal(afterPrev.evTitle, bEv1.title, `Prev act must stay in World B (${bEv1.title}), got "${afterPrev.evTitle}"`);
  assert.ok(afterPrev.isoBadge.includes('汇流前各自独立'), 'Iso badge must remain isolated after Prev act');

  await page.click('[data-st3d-act="next"]');
  await page.waitForTimeout(220);
  const afterNext1 = await page.evaluate(() => window.__M26.getPanelReadout());
  assert.equal(afterNext1.evTitle, bEv2.title, `Next act #1 must land on World B (${bEv2.title}), got "${afterNext1.evTitle}"`);

  await page.click('[data-st3d-act="next"]');
  await page.waitForTimeout(220);
  const afterNext2 = await page.evaluate(() => window.__M26.getPanelReadout());
  assert.equal(afterNext2.evTitle, bEv3.title, `Next act #2 must stay in World B (${bEv3.title}), got "${afterNext2.evTitle}"`);

  // Step back to bEv2 before entering pure axial tunnel view
  await page.click('[data-st3d-act="prev"]');
  await page.waitForTimeout(260);

  // 1d. Pure Axial Tunnel View on World B Pre-Merge
  await page.click('[data-st3d-act="axial"]');
  await page.waitForFunction(
    () => {
      const st = window.__M26.getStats();
      return Boolean(st && typeof st.axialBlend === 'number' && st.axialBlend > 0.85);
    },
    { timeout: 6000 },
  );
  await page.waitForTimeout(350);

  const axialStats = await page.evaluate(() => window.__M26.getStats());
  const axialReadout = await page.evaluate(() => window.__M26.getPanelReadout());
  assert.ok(axialStats && axialStats.axialBlend > 0.5, `Expected axialBlend > 0.5, got ${axialStats?.axialBlend}`);
  assert.ok(axialStats.clippedOutEventCount > 0, `Expected alien/out-of-slice events clipped (>0), got ${axialStats.clippedOutEventCount}`);
  assert.ok(axialStats.drawCalls <= 16, `Pure axial tunnel draw calls must be <= 16, got ${axialStats.drawCalls}`);
  assert.ok(axialReadout.camBadge.includes('轴向'), `Expected axial camera badge, got "${axialReadout.camBadge}"`);

  // Shot 3: 03-premerge-worldb-axial-tunnel-1440.png
  await takeShot(page, '03-premerge-worldb-axial-tunnel-1440.png');

  // Exit axial view cleanly
  await page.click('[data-st3d-act="axial"]');
  await page.waitForFunction(
    () => {
      const st = window.__M26.getStats();
      return Boolean(st && typeof st.axialBlend === 'number' && st.axialBlend < 0.15);
    },
    { timeout: 6000 },
  );
  await page.waitForTimeout(260);

  // 1e. Cross Merge Point into Unified Main Trunk (mergeU < sliceU < splitU) + Daylight Light Theme
  const postMergeU = (meta4.mergeU + meta4.splitU) * 0.5;
  assert.ok(postMergeU > meta4.mergeU && postMergeU < meta4.splitU, 'postMergeU must sit strictly between mergeU and splitU');
  await page.evaluate((u) => window.__M26.setSliderU(u), postMergeU);
  await page.waitForTimeout(380);

  const postMergeReadout = await page.evaluate(() => window.__M26.getPanelReadout());
  assert.ok(
    postMergeReadout.isoBadge.includes('已汇入同一主干'),
    `Expected post-merge unified badge "已汇入同一主干", got "${postMergeReadout.isoBadge}"`,
  );

  // Verify 2D Optical Disc now naturally projects BOTH World A (main) and World B (chisha) events & participants!
  const discPostMerge = await page.evaluate((u) => window.__M26.computeDiscAt(u, 'chisha', 'chisha'), postMergeU);
  const postEvWorlds = new Set(discPostMerge.visibleEvents.map((e) => e.worldKey));
  const postEntWorlds = new Set(discPostMerge.activeEntities.map((e) => e.worldKey));
  assert.ok(
    postEvWorlds.has('main') && postEvWorlds.has('chisha'),
    `Post-merge 2D disc must project both main & chisha events, got: ${JSON.stringify([...postEvWorlds])}`,
  );
  assert.ok(
    postEntWorlds.has('main') && postEntWorlds.has('chisha'),
    `Post-merge 2D disc must project both main & chisha participants, got: ${JSON.stringify([...postEntWorlds])}`,
  );

  // Switch outer UI to Light Theme + 3D Canvas to Daylight Star-Chart Theme
  await page.evaluate(() => window.__M26.setTheme('light'));
  await page.click('[data-st3d-act="theme"]');
  await page.waitForTimeout(320);
  const daylightAttr = await page.getAttribute('.st3d-stage', 'data-canvas-theme');
  assert.equal(daylightAttr, 'daylight', '3D stage must switch to daylight theme');

  // Zoom out slightly to show the converged main trunk + merge/split rings + surrounding conduits clearly in daylight
  await page.mouse.move(glBox.x + glBox.width * 0.5, glBox.y + glBox.height * 0.5);
  for (let i = 0; i < 6; i++) {
    await page.mouse.wheel(0, 140);
    await page.waitForTimeout(25);
  }
  await page.mouse.move(glBox.x + 12, glBox.y + 12);
  await page.waitForTimeout(500);

  const lightOverflow = await page.evaluate(() => ({
    docScrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
  }));
  assert.ok(
    lightOverflow.docScrollW <= lightOverflow.innerW + 1,
    `Light desktop view must have 0 horizontal overflow (${lightOverflow.docScrollW} > ${lightOverflow.innerW})`,
  );

  // Shot 4: 04-postmerge-unified-daylight-1440.png
  await takeShot(page, '04-postmerge-unified-daylight-1440.png');

  // 1f. Cross-World Only filter check (仅看跨界)
  await page.click('.st3d-world-pill[data-st3d-world="cross"]');
  await page.waitForTimeout(300);
  const crossReadout = await page.evaluate(() => window.__M26.getPanelReadout());
  assert.ok(crossReadout.isoBadge.includes('仅看跨界'), `Expected cross-world badge, got "${crossReadout.isoBadge}"`);
  assert.ok(crossReadout.evTitle.length > 0, 'Cross-world filter must focus a cross-world event');

  // 1g. Mobile 390x844 Multi-World Responsive Check + Shot 7
  await page.click('.st3d-world-pill[data-st3d-world="all"]');
  await page.click('[data-st3d-act="theme"]'); // back to deep cosmic
  await page.click('[data-st3d-act="reset"]');
  await page.evaluate(() => window.__M26.setTheme('dark'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(450);

  // Slightly zoom out in mobile viewport so conduits look clean
  const mobGlBox = await page.locator('.st3d-gl-canvas').boundingBox();
  if (mobGlBox) {
    await page.mouse.move(mobGlBox.x + mobGlBox.width * 0.5, mobGlBox.y + mobGlBox.height * 0.5);
    for (let i = 0; i < 4; i++) {
      await page.mouse.wheel(0, 140);
      await page.waitForTimeout(25);
    }
    await page.mouse.move(mobGlBox.x + 8, mobGlBox.y + 8);
    await page.waitForTimeout(450);
  }

  const mobileLayout = await page.evaluate(() => {
    const worldBar = document.querySelector('.st3d-world-bar');
    const gl = document.querySelector('.st3d-gl-canvas');
    const disc = document.querySelector('.st3d-disc-canvas');
    const glRect = gl?.getBoundingClientRect();
    const discRect = disc?.getBoundingClientRect();
    const barRect = worldBar?.getBoundingClientRect();
    return {
      docScrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
      barVisible: Boolean(barRect && barRect.width > 0 && barRect.height > 0 && barRect.right <= window.innerWidth + 2),
      glVisible: Boolean(glRect && glRect.width >= 200 && glRect.height >= 150),
      discVisible: Boolean(discRect && discRect.width >= 120 && discRect.height >= 120),
      nonOverlapping: Boolean(glRect && discRect && discRect.top >= glRect.bottom - 2),
    };
  });
  assert.ok(
    mobileLayout.docScrollW <= mobileLayout.innerW + 1,
    `Mobile 390x844 must have 0 horizontal page overflow (${mobileLayout.docScrollW} > ${mobileLayout.innerW})`,
  );
  assert.equal(mobileLayout.barVisible, true, 'Mobile .st3d-world-bar must be visible inside viewport');
  assert.equal(mobileLayout.glVisible, true, 'Mobile 3D canvas must be visible');
  assert.equal(mobileLayout.discVisible, true, 'Mobile 2D optical disc must be visible');
  assert.equal(mobileLayout.nonOverlapping, true, 'Mobile 3D stage and 2D disc must stack cleanly without overlap');

  // Shot 7: 07-multiworld-mobile-390.png
  await takeShot(page, '07-multiworld-mobile-390.png');

  // ============================================================================================
  // SCENARIO 2: Real Mother-World Pack Library & Multi-World Forge Modal E2E
  // ============================================================================================

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.evaluate(() => window.__M26.setTheme('dark'));
  await page.waitForTimeout(150);

  const composerInit = await page.evaluate(() => window.__M26.setupComposerScenario());
  assert.equal(composerInit.idbCount, 2, `Expected 2 mother packs persisted in IndexedDB canon-mother-packs-v1, got ${composerInit.idbCount}`);
  assert.equal(composerInit.listedCount, 2, `Expected listMotherPacks() length === 2, got ${composerInit.listedCount}`);

  // Wait for Tab 1 (母世界包库) cards to finish async IndexedDB hydration
  await page.waitForSelector('.m26-modal', { timeout: 5000 });
  await page.waitForFunction(
    () => document.querySelectorAll('.m26-pack-card').length === 2,
    { timeout: 5000 },
  );
  await page.waitForTimeout(160);

  const libTabCheck = await page.evaluate(() => {
    const modal = document.querySelector('.m26-modal');
    const text = modal ? modal.innerText : '';
    const cards = [...document.querySelectorAll('.m26-pack-card .m26-pack-name')].map((e) => (e.textContent || '').trim());
    const libCount = (document.querySelector('[data-m26-lib-count]')?.textContent || '').trim();
    return { text, cards, libCount };
  });
  assert.equal(libTabCheck.libCount, '2', 'Tab 1 count badge must show 2');
  assert.ok(libTabCheck.cards.includes('赤砂商盟') && libTabCheck.cards.includes('星雾尖塔'), `Expected both mother packs in Tab 1, got ${JSON.stringify(libTabCheck.cards)}`);
  assert.equal(
    FORBIDDEN_INTERNAL_RE.test(libTabCheck.text),
    false,
    `Tab 1 visible text must contain ZERO internal code tokens! Matched: ${libTabCheck.text.match(FORBIDDEN_INTERNAL_RE)?.[0]}`,
  );

  // Switch to Tab 2 (多世界合成与中途并入)
  await page.click('[data-m26-tab="forge"]');
  await page.waitForSelector('[data-m26-mode="midgame"].is-active', { timeout: 5000 });

  // Add secondary world 赤砂商盟 via select + add button
  const chishaOptionValue = await page.evaluate(() => {
    const sel = document.querySelector('[data-m26-add-sub-select]');
    if (!sel) return '';
    const opt = [...sel.options].find((o) => (o.textContent || '').includes('赤砂商盟'));
    return opt ? opt.value : '';
  });
  assert.ok(chishaOptionValue, 'Expected 赤砂商盟 option in secondary world selector');
  await page.selectOption('[data-m26-add-sub-select]', chishaOptionValue);
  await page.click('[data-m26-act="add-sub-from-select"]');

  // Wait for 0-cost preview to complete, and explicitly click 刷新预览 to test manual preview trigger
  await page.waitForSelector('.m26-preview-card.is-ready', { timeout: 8000 });
  await page.click('[data-m26-act="run-preview"]');
  await page.waitForSelector('.m26-preview-card.is-ready', { timeout: 8000 });
  await page.waitForTimeout(180);

  // Verify Tab 2 visible Chinese text has ZERO internal code tokens
  const forgeTextCheck = await page.evaluate(() => {
    const modal = document.querySelector('.m26-modal');
    return {
      text: modal ? modal.innerText : '',
      previewText: (document.querySelector('.m26-preview-card')?.innerText || '').trim(),
      backupDisabled: Boolean(document.querySelector('[data-m26-act="apply-midgame"]')?.disabled),
      backupUnlockedClass: Boolean(document.querySelector('.m26-backup-guard.is-unlocked')),
      docScrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
    };
  });
  assert.equal(
    FORBIDDEN_INTERNAL_RE.test(forgeTextCheck.text),
    false,
    `Tab 2 visible text must contain ZERO internal code tokens! Matched: ${forgeTextCheck.text.match(FORBIDDEN_INTERNAL_RE)?.[0]}`,
  );
  assert.ok(forgeTextCheck.previewText.includes('共 2 个世界'), `Expected 0-cost preview showing 2 worlds, got: ${forgeTextCheck.previewText}`);
  assert.equal(forgeTextCheck.backupDisabled, true, '「确认并入当前局」MUST be disabled before downloading rollback backup');
  assert.equal(forgeTextCheck.backupUnlockedClass, false, 'Backup guard must remain locked before download');
  assert.ok(forgeTextCheck.docScrollW <= forgeTextCheck.innerW + 1, 'Dark modal at 1280x800 must have 0 horizontal overflow');

  // Scroll modal body cleanly so plain-language alignment options + 0-cost preview + backup safety lock are all unclipped
  await page.evaluate(() => {
    const body = document.querySelector('.m26-body');
    const groups = document.querySelectorAll('.m26-sub-card .m26-group');
    const lastGroup = groups[groups.length - 1];
    if (body && lastGroup) {
      const targetTop = lastGroup.offsetTop - 8;
      body.scrollTop = Math.max(0, Math.min(targetTop, body.scrollHeight - body.clientHeight));
    } else if (body) {
      body.scrollTop = body.scrollHeight;
    }
  });
  await page.waitForTimeout(200);

  // Shot 5: 05-composer-modal-dark-1280.png
  await takeShot(page, '05-composer-modal-dark-1280.png');

  // Switch to Light Theme at 1280x800 and verify contrast + zero overflow
  await page.evaluate(() => window.__M26.setTheme('light'));
  await page.waitForTimeout(240);

  const lightModalCheck = await page.evaluate(() => {
    const modal = document.querySelector('.m26-modal');
    if (!modal) return null;
    const cs = getComputedStyle(modal);
    const parseRgb = (s) => {
      const m = s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
    };
    const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const bgLum = lum(parseRgb(cs.backgroundColor));
    const fgLum = lum(parseRgb(cs.color));
    return {
      bg: cs.backgroundColor,
      fg: cs.color,
      bgLum,
      fgLum,
      docScrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
    };
  });
  assert.ok(lightModalCheck && lightModalCheck.bgLum > 190 && lightModalCheck.fgLum < 90, `Light modal contrast check failed: ${JSON.stringify(lightModalCheck)}`);
  assert.ok(lightModalCheck.docScrollW <= lightModalCheck.innerW + 1, 'Light modal at 1280x800 must have 0 horizontal overflow');

  // Shot 6: 06-composer-modal-light-1280.png
  await takeShot(page, '06-composer-modal-light-1280.png');

  // Click 「先下载回滚备份」 -> verify genuine backup download triggers and unlocks 「确认并入当前局」
  const downloadPromise = page.waitForEvent('download', { timeout: 5000 });
  await page.click('[data-m26-act="download-backup"]');
  const download = await downloadPromise;
  const backupFilename = download.suggestedFilename();
  assert.ok(backupFilename.includes('canon-backup-before-convergence'), `Unexpected backup filename: ${backupFilename}`);
  await download.delete().catch(() => {});
  await page.waitForTimeout(160);

  const unlockedAfterBackup = await page.evaluate(() => ({
    disabled: Boolean(document.querySelector('[data-m26-act="apply-midgame"]')?.disabled),
    unlockedClass: Boolean(document.querySelector('.m26-backup-guard.is-unlocked')),
  }));
  assert.equal(unlockedAfterBackup.disabled, false, '「确认并入当前局」must automatically unlock after downloading rollback backup');
  assert.equal(unlockedAfterBackup.unlockedClass, true, 'Backup guard must display unlocked state');

  // Record LLM call baseline -> execute Mid-Game Merge -> assert 2 worlds, 0 LLM calls, pre-merge records anchored
  await page.evaluate(() => window.__M26.markLlmBaseline());
  await page.click('[data-m26-act="apply-midgame"]');
  await page.waitForSelector('.m26-receipt', { timeout: 8000 });
  await page.waitForTimeout(160);

  const afterMerge = await page.evaluate(() => window.__M26.inspectComposerEngine());
  assert.equal(afterMerge.worldsCount, 2, `Expected engine.getConvergence().worlds.length === 2, got ${afterMerge.worldsCount}`);
  assert.equal(afterMerge.llmCallsDelta, 0, `Mid-game merge must invoke ZERO LLM calls (got ${afterMerge.llmCallsDelta})`);
  assert.equal(afterMerge.replayIssue, null, `Main world existing floors must verify cleanly at 0 cost, got issue: ${JSON.stringify(afterMerge.replayIssue)}`);
  assert.ok(afterMerge.preMergeLedgerCount >= 2, `Expected >= 2 secondary pre-merge records settled, got ${afterMerge.preMergeLedgerCount}`);
  assert.equal(afterMerge.anchoredToLastFloor, true, 'All secondary pre-merge records must be anchored to the latest played floor');

  // Delete the anchored floor & reconcile -> assert secondary world pre-merge anchored records auto-clear to 0!
  const rollbackResult = await page.evaluate(() => window.__M26.deleteLastFloorAndReconcile());
  assert.equal(rollbackResult.after.replayIssue, null, 'Reconcile after deleting floor must succeed with null issue');
  assert.equal(rollbackResult.after.llmCallsDelta, 0, 'Deleting floor + reconcile must invoke ZERO LLM calls');
  assert.equal(
    rollbackResult.after.preMergeLedgerCount,
    0,
    `Deleting the anchored floor must clear all secondary pre-merge ledger records to 0, got ${rollbackResult.after.preMergeLedgerCount}`,
  );
  assert.equal(
    rollbackResult.after.preMergeDispositions.length,
    0,
    `Deleting the anchored floor must clear all secondary pre-merge dispositions to 0, got ${JSON.stringify(rollbackResult.after.preMergeDispositions)}`,
  );

  // Final zero-error gate
  assert.equal(consoleErrors.length, 0, `Unexpected console errors: ${consoleErrors.join(' | ')}`);
  assert.equal(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join(' | ')}`);

  console.log(JSON.stringify({
    ok: true,
    canonCoreRequests,
    spacetime3dRequests,
    fourWorldStats: {
      orbitDrawCalls: orbitStats.drawCalls,
      axialDrawCalls: axialStats.drawCalls,
      axialBlend: axialStats.axialBlend,
      clippedOutEventCount: axialStats.clippedOutEventCount,
      visibleEventCountAxial: axialStats.visibleEventCount,
      preMergeDiscEvents: discPreMerge.visibleEvents.length,
      preMergeDiscMainLeaks: 0,
      postMergeDiscWorlds: [...postEvWorlds].sort(),
    },
    composerStats: {
      idbMotherPacks: composerInit.idbCount,
      backupFilename,
      worldsAfterMerge: afterMerge.worldsCount,
      llmCallsDelta: afterMerge.llmCallsDelta,
      preMergeSettledBeforeDelete: afterMerge.preMergeLedgerCount,
      preMergeSettledAfterDelete: rollbackResult.after.preMergeLedgerCount,
      preMergeDispositionsAfterDelete: rollbackResult.after.preMergeDispositions.length,
    },
    mobileLayout,
    shotsDir: SHOTS_DIR || null,
    shotsTaken,
  }, null, 2));
} finally {
  await browser.close();
  server.close();
}
