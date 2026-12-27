// Offline Playwright multi-viewport, dark/light, SwiftShader WebGL E2E + visual verification
// for WorldLoom M28.5:
//   Scenario 1: Global UI Naming Unification (`世界书解析`), `#ce-atlas` desktop clean header
//               (no duplicate text right of `更多 ▾`), `#ce-convergence` mounted `.ce-ws-slot`,
//               and Mother Pack / ST Library hygiene (hash dedup, human-readable coverage ranges,
//               anti-nesting merged-pack protection).
//   Scenario 2: Fullscreen Premiere-style Multi-World NLE Aligner (`#ce-nle-aligner`):
//               50/50 fixed-divider monitors, pinned red playhead (0 hover drift), locked viewport
//               across drag/rate/Ω-fold/local-speed, PR I->O persistent selection box hiding inline
//               gap buttons, dual-track Ω arches + 2x/0.5x local speeds, full_merge 1x lock & undo,
//               and Apply reverse sync.
//   Scenario 3: True Three.js 3D Ω Detour Arches (main upward cyan + secondary outward gold) &
//               local-speed hoops (+1 batched DC), HUD badges, smooth slider glide, dark + daylight.
//
// 100% offline: ephemeral 127.0.0.1 loopback server using built dist/canon-core.mjs,
// dist/spacetime-3d.mjs, style.css, and in-memory esbuild bundle of real host UI modules.
// Zero internet requests, zero paid calls, zero third-party IP names, writes ZERO files unless
// M285_SHOT_DIR is set in the environment.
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
const SHOTS_DIR = process.env.M285_SHOT_DIR ? resolve(process.env.M285_SHOT_DIR) : '';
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
        buildSpacetimeSceneModel,
        newId,
        packGraph,
        parseOriginLabel,
        setLang,
        sha256,
        spinePointAt,
        weaveWorldPacks,
      } from './src/core';
      import {
        closeWorldConvergenceModal,
        openWorldConvergenceModal,
      } from './src/hosts/sillytavern/world-convergence-ui';
      import {
        MOTHER_PACK_DB_NAME,
        saveMotherPack,
      } from './src/hosts/sillytavern/mother-pack-store';
      import { setUserFileTransportForTests } from './src/hosts/sillytavern/user-file-store';
      import {
        mountWorkspaceNav,
        registerWorkspaceNav,
      } from './src/hosts/sillytavern/workspace-nav';

      setLang('zh');

      // Exercise the same account file round trip as Luker. This offline server
      // only serves static assets and has no real user files.
      const userFiles = new Map();
      setUserFileTransportForTests({
        async readText(name) { return userFiles.get(name) ?? null; },
        async writeText(name, text) { userFiles.set(name, text); },
        async deleteFile(name) { userFiles.delete(name); },
      });

      const DAY = 1440;
      const tickOf = (day, hour = 9, minute = 0) => day * DAY + hour * 60 + minute;

      function makeEvent({ id, title, day, hour = 9, classification = 'SOFT', summary, entityIds, placeId, arcId, sourceId, worldEntityId }) {
        const min = hour * 60;
        return {
          id,
          title,
          summary,
          classification,
          required_description: classification === 'HARD' ? title + '必须如期达成。' : null,
          when: {
            earliest: { day, minute: min },
            latest: { day, minute: min },
            precision: 'minute',
            label: title,
            basis: 'editorial',
            notes: '',
          },
          entity_ids: entityIds,
          location_ids: [placeId],
          arc_id: arcId,
          canonical_preconditions: {
            all: [{ fact: { entity_id: worldEntityId, predicate: 'exists', value: true } }],
          },
          outcomes: classification === 'HARD'
            ? [{ entity_id: worldEntityId, predicate: 'milestone_done', value: true }]
            : [],
          canonical_effects: classification === 'HARD'
            ? [{ op: 'set', fact: { entity_id: worldEntityId, predicate: 'milestone_done', value: true }, until: 'lasting' }]
            : [],
          visibility: { mode: 'public', knower_ids: [] },
          participation: { offer: 'when_relevant', hook: '主角可按剧情自然目击或参与。' },
          source_refs: [sourceId],
          author_note: 'M28.5 E2E 原创虚构样例。',
        };
      }

      function makePack({
        packId,
        title,
        description,
        originLabel = '2020-01-01',
        sourceId,
        worldEntityId,
        worldName,
        placeId,
        placeName,
        personId,
        personName,
        orgId,
        orgName,
        arcId,
        arcTitle,
        eventsSpec,
        coverageStartDay,
        coverageEndDay,
      }) {
        const events = eventsSpec.map((e) =>
          makeEvent({
            ...e,
            entityIds: [personId, orgId],
            placeId,
            arcId,
            sourceId,
            worldEntityId,
          }),
        );
        const edges = [];
        for (let i = 1; i < events.length; i++) {
          edges.push({
            id: packId + '_edge_' + i,
            from: events[i - 1].id,
            to: events[i].id,
            relation: 'precedes',
            basis: 'editorial',
            source_refs: [sourceId],
            note: '虚构主线前后因果推进。',
          });
        }
        const startDay = coverageStartDay ?? (events.length ? Math.min(...events.map((e) => e.when.earliest.day)) : -1);
        const endDay = coverageEndDay ?? (events.length ? Math.max(...events.map((e) => e.when.earliest.day)) : 1);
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
            time_zone_label: 'UTC',
            notes: '',
          },
          coverage: {
            start: { day: startDay, minute: events.length ? 0 : 1439 },
            end: { day: endDay, minute: 1439 },
            notes: '',
          },
          sources: [{ id: sourceId, title: title + '虚构编年注记', locator: 'synthetic://' + packId, kind: 'example', notes: '' }],
          predicates: [
            { id: 'exists', description: '存在性', value_type: 'boolean' },
            { id: 'milestone_done', description: '里程碑完成', value_type: 'boolean' },
            { id: 'members', description: '组织成员', value_type: 'entity_set' },
          ],
          entities: [
            { id: worldEntityId, name: worldName, aliases: [], kind: 'world', static_description: description, source_refs: [sourceId] },
            { id: placeId, name: placeName, aliases: [], kind: 'place', static_description: placeName, source_refs: [sourceId] },
            { id: personId, name: personName, aliases: [], kind: 'person', static_description: personName + '，编年观测者。', source_refs: [sourceId] },
            { id: orgId, name: orgName, aliases: [], kind: 'organization', static_description: orgName, source_refs: [sourceId] },
          ],
          initial_state: {
            at: { day: startDay, minute: events.length ? 0 : 1439 },
            facts: [
              { fact: { entity_id: worldEntityId, predicate: 'exists', value: true }, source_refs: [sourceId], note: '' },
              { fact: { entity_id: orgId, predicate: 'members', value: [personId] }, source_refs: [sourceId], note: '' },
            ],
          },
          arcs: events.length
            ? [{ id: arcId, title: arcTitle, summary: title + '主线编年。', event_ids: events.map((e) => e.id) }]
            : [],
          events,
          edges,
          ...(events.length ? {} : { sandbox: { hints: [] } }),
          combat: { none: '本虚构样例仅测试时间编年与多世界对轨。' },
        };
      }

      class MemoryHost {
        constructor(chatId = 'm285-e2e-chat') {
          this.model = {
            async complete() { throw new Error('E2E must not invoke LLM'); },
            async generateDraft() { throw new Error('E2E must not invoke LLM'); },
          };
          this.chat = [];
          this.campaignData = null;
          this.chatIdValue = chatId;
        }
        isWriter() { return true; }
        chatId() { return this.chatIdValue; }
        isGroup() { return false; }
        integrity() { return 'm285-int-1'; }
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
        async save() {}
        async publish() {}
        async restorePrior() {}
        async removeLastReply() { return null; }
        persona() { return { name: '星穹观测者', description: '虚构世界线记录员' }; }
        now() { return 1_760_000_000_000; }
        log() {}
      }

      let activePanel = null;
      let loaderPromise = null;
      let navSwitches = [];
      let atlasShell = null;

      function clearAtlasShell() {
        if (atlasShell) {
          atlasShell.remove();
          atlasShell = null;
        }
      }

      function destroyPanel() {
        if (activePanel) {
          try { activePanel.toggle(false); } catch {}
          try { activePanel.el?.remove?.(); } catch {}
          activePanel = null;
        }
      }

      async function wipeMotherDb() {
        userFiles.clear();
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
      }

      function buildSyntheticDataset() {
        // World A: 2,000-year span (AD 0001..2021) with 240 events:
        //   4 sparse ancient outliers + 96 Cluster-1 events (2019-05..10) + >240d gap + 140 Cluster-2 events (2020-07..2021-01)
        const skyEventsSpec = [
          { id: 'sky_anc_1', title: '元年观测碑立石', day: 12, classification: 'FREE', summary: '公元1年远古起算铭文与初历秘录。' },
          { id: 'sky_anc_2', title: '古潮天文阁落成', day: 150200, classification: 'FREE', summary: '公元412年旧历天文记录。' },
          { id: 'sky_anc_3', title: '银轨商约刻铜', day: 430800, classification: 'FREE', summary: '公元1180年远洋通商纪要。' },
          { id: 'sky_anc_4', title: '旧港星灯重燃', day: 591300, classification: 'FREE', summary: '公元1620年古港灯塔重修。' },
        ];
        // Cluster 1: 96 events from day 737180 (2019-05) to 737332 (2019-10)
        for (let i = 0; i < 96; i++) {
          const day = 737180 + Math.floor((i * 152) / 95);
          const hour = 8 + (i % 12);
          skyEventsSpec.push({
            id: 'sky_c1_' + (i + 1),
            title: i === 0 ? '星港初夏启航仪式' : i === 40 ? '环轨阵列校准危机' : i === 95 ? '东塔封航巡查令' : '星港第一季巡航纪事 #' + (i + 1),
            day,
            hour,
            classification: i === 40 ? 'HARD' : i % 15 === 0 ? 'FREE' : 'SOFT',
            summary: '第一季星轨观测常规记录 #' + (i + 1) + '。',
          });
        }
        // Natural gap: ~268 days (737332 .. 737600)
        // Cluster 2: 140 events from day 737600 (2020-07) to 737810 (2021-01), with clock day 737669 around index 120!
        for (let i = 0; i < 140; i++) {
          const day = i <= 20
            ? 737600 + Math.floor((i * 69) / 20)
            : 737670 + Math.floor(((i - 21) * 140) / 118);
          const hour = 8 + (i % 12);
          skyEventsSpec.push({
            id: 'sky_c2_' + (i + 1),
            title: i === 0
              ? '盛夏暗流协定重启'
              : i === 20
                ? '仲秋双塔共振大典'
                : i === 139
                  ? '星轨终极合龙密约'
                  : '星港第二季共振档案 #' + (i + 1),
            day,
            hour,
            classification: i === 20 || i === 139 ? 'HARD' : i % 12 === 0 ? 'FREE' : 'SOFT',
            summary: i === 139 ? '2021年1月远期轨道塔终章合龙密约。' : '第二季星轨观测记录 #' + (i + 1) + '。',
          });
        }

        const pack2k = makePack({
          packId: 'skyport-2000yr-m285',
          title: '星穹历两千年典',
          description: '公元元年零星碑记与 2019–2021 现代双章节（240 条事件）构成的原创测试世界。',
          originLabel: '0001-01-01',
          sourceId: 'src_sky',
          worldEntityId: 'w_sky',
          worldName: '星穹学都域',
          placeId: 'loc_sky_port',
          placeName: '星穹轨塔港',
          personId: 'p_chengkong',
          personName: '澄空',
          orgId: 'org_skywatch',
          orgName: '星穹观测议会',
          arcId: 'arc_sky',
          arcTitle: '星穹近世双篇',
          coverageStartDay: 0,
          coverageEndDay: 737840,
          eventsSpec: skyEventsSpec,
        });

        // World B: Ancient chronicle (1038-06..1102-01) with 230 events:
        //   2 ancient outliers + 112 Cluster-1 events (1096-12..1098-03) + >700d gap + 116 Cluster-2 events (1100-03..1101-12)
        const clEventsSpec = [
          { id: 'cl_anc_1', title: '沧澜奠基石碑落成', day: 15, classification: 'FREE', summary: '1038年6月荒原初建远古碑记。' },
          { id: 'cl_anc_2', title: '北岭风车旧盟立约', day: 9900, classification: 'FREE', summary: '1065年荒原商路旧盟。' },
        ];
        for (let i = 0; i < 112; i++) {
          const day = 21375 + Math.floor((i * 465) / 111);
          const hour = 8 + (i % 12);
          clEventsSpec.push({
            id: 'cl_c1_' + (i + 1),
            title: i === 0 ? '冬盟车队破雪启程' : i === 55 ? '矿脉风暴应急调度' : i === 111 ? '铁轨南线贯通庆典' : '沧澜荒原南线纪行 #' + (i + 1),
            day,
            hour,
            classification: i === 55 ? 'HARD' : i % 14 === 0 ? 'FREE' : 'SOFT',
            summary: '沧澜荒原第一阶段商路记事 #' + (i + 1) + '。',
          });
        }
        // Natural gap: ~720 days (21840 .. 22560)
        for (let i = 0; i < 116; i++) {
          const day = 22560 + Math.floor((i * 635) / 115);
          const hour = 8 + (i % 12);
          clEventsSpec.push({
            id: 'cl_c2_' + (i + 1),
            title: i === 0 ? '高塔议会春分表决' : i === 58 ? '边境灯塔全线合鸣' : i === 115 ? '荒原远期灯塔终约' : '沧澜高塔北境纪事 #' + (i + 1),
            day,
            hour,
            classification: i === 58 || i === 115 ? 'HARD' : i % 13 === 0 ? 'FREE' : 'SOFT',
            summary: i === 115 ? '1101年12月荒原远期收官灯塔终约。' : '沧澜荒原第二阶段记事 #' + (i + 1) + '。',
          });
        }

        const packAncient = makePack({
          packId: 'canglan-city-m285',
          title: '沧澜移动城历',
          description: '1038 年建城碑记与 1096–1101 荒原双篇（230 条事件）构成的原创测试世界。',
          originLabel: '1038-06-01',
          sourceId: 'src_canglan',
          worldEntityId: 'w_canglan',
          worldName: '沧澜荒原域',
          placeId: 'loc_canglan_hub',
          placeName: '沧澜中央车站',
          personId: 'p_yanlan',
          personName: '岩岚',
          orgId: 'org_canglan',
          orgName: '沧澜行者商盟',
          arcId: 'arc_canglan',
          arcTitle: '沧澜荒原双章',
          coverageStartDay: 0,
          coverageEndDay: 23240,
          eventsSpec: clEventsSpec,
        });

        // World C: 0-event pure sandbox with legacy D-1..D1 coverage (must display 「无预设时间线（纯沙盒）」!)
        const packSandbox = makePack({
          packId: 'mist-isle-sandbox-m285',
          title: '雾屿自由沙盒',
          description: '零预设事件、完全自由探索的纯沙盒世界包。',
          originLabel: '相对纪元',
          sourceId: 'src_sandbox',
          worldEntityId: 'w_sandbox',
          worldName: '雾屿自由境',
          placeId: 'loc_mist_dock',
          placeName: '雾屿木桥码头',
          personId: 'p_wuyu',
          personName: '雾羽',
          orgId: 'org_mist',
          orgName: '雾屿旅者社',
          arcId: 'arc_sandbox',
          arcTitle: '自由航程',
          coverageStartDay: -1,
          coverageEndDay: 1,
          eventsSpec: [],
        });

        // Already-merged multi-world pack (must be detected as merged & blocked from secondary selection!)
        const mergedWoven = weaveWorldPacks(
          [
            { worldKey: 'main', isPrimary: true, pack: pack2k, label: '星穹历两千年典' },
            {
              worldKey: 'canglan',
              isPrimary: false,
              pack: packAncient,
              label: '沧澜移动城历',
              calendarAlign: { mode: 'anchor_tick', anchorPrimaryTick: tickOf(737669, 9), anchorSecondaryTick: tickOf(21375, 9) },
            },
          ],
          [{ id: 'link_merged_demo', kind: 'bridge_portal', fromWorldKey: 'main', toWorldKey: 'canglan', timing: 'present', atTick: tickOf(737669, 9) }],
        );
        if (!mergedWoven.ok || !mergedWoven.packText) throw new Error('Failed weaving synthetic merged demo pack: ' + (mergedWoven.errors || []).map((e) => e.message || JSON.stringify(e)).join('; '));

        return { pack2k, packAncient, packSandbox, mergedPackText: mergedWoven.packText, mergedPack: mergedWoven.pack };
      }

      async function mountAtlasHeaderTest() {
        destroyPanel();
        closeWorldConvergenceModal();
        clearAtlasShell();
        navSwitches = [];
        registerWorkspaceNav({
          isEnabled: () => true,
          switchTo: (target, from) => {
            navSwitches.push({ target, from });
            if (from === 'convergence') closeWorldConvergenceModal();
          },
        });

        atlasShell = document.createElement('dialog');
        atlasShell.id = 'ce-atlas';
        atlasShell.setAttribute('open', '');
        atlasShell.innerHTML = [
          '<header>',
          '  <span id="at-scope-label">当前作用域：星穹演示卡</span>',
          '  <div class="ce-ws-slot"></div>',
          '  <button type="button" class="at-close-btn">关闭</button>',
          '</header>',
          '<div class="at-body" style="padding:20px;">',
          '  <p style="margin:0;color:var(--ce-muted);">世界书解析主工作区（用于验证桌面顶栏「更多 ▾」右侧无残留重复静态文本）。</p>',
          '</div>',
        ].join('');
        document.body.appendChild(atlasShell);
        const slot = atlasShell.querySelector('.ce-ws-slot');
        mountWorkspaceNav(slot, 'atlas');
        return true;
      }

      let scenarioDataset = null;
      let scenarioEngine = null;
      let savedMotherIds = {};

      async function setupLibraryAndForgeScenario() {
        clearAtlasShell();
        destroyPanel();
        closeWorldConvergenceModal();
        await wipeMotherDb();

        navSwitches = [];
        registerWorkspaceNav({
          isEnabled: () => true,
          switchTo: (target, from) => {
            navSwitches.push({ target, from });
            if (from === 'convergence') closeWorldConvergenceModal();
          },
        });

        scenarioDataset = buildSyntheticDataset();
        const { pack2k, packAncient, packSandbox, mergedPackText, mergedPack } = scenarioDataset;

        // Seed ST library with 4 duplicate-hash entries + 1 single + 1 merged multi-world entry
        const h2k = await sha256(JSON.stringify(pack2k));
        const hAnc = await sha256(JSON.stringify(packAncient));
        const hMerged = await sha256(mergedPackText);
        const baseTs = Date.UTC(2026, 4, 18, 10, 30, 0);
        window.__M285_ST_LIB = [
          { file: 'user/files/canon-pack-sky-1.json', title: pack2k.title, packId: pack2k.pack_id, version: '1.0.0', hash: h2k, size: JSON.stringify(pack2k).length, added: baseTs - 3600_000 * 3 },
          { file: 'user/files/canon-pack-sky-2.json', title: pack2k.title, packId: pack2k.pack_id, version: '1.0.0', hash: h2k, size: JSON.stringify(pack2k).length, added: baseTs - 3600_000 * 2 },
          { file: 'user/files/canon-pack-sky-3.json', title: pack2k.title, packId: pack2k.pack_id, version: '1.0.0', hash: h2k, size: JSON.stringify(pack2k).length, added: baseTs - 3600_000 },
          { file: 'user/files/canon-pack-sky-4.json', title: pack2k.title, packId: pack2k.pack_id, version: '1.0.0', hash: h2k, size: JSON.stringify(pack2k).length, added: baseTs },
          { file: 'user/files/canon-pack-canglan.json', title: packAncient.title, packId: packAncient.pack_id, version: '1.0.0', hash: hAnc, size: JSON.stringify(packAncient).length, added: baseTs - 1200_000 },
          { file: 'user/files/canon-pack-merged-pair.json', title: mergedPack.title, packId: mergedPack.pack_id, version: '1.0.0', hash: hMerged, size: mergedPackText.length, added: baseTs - 600_000 },
        ];

        const sA = await saveMotherPack(JSON.stringify(pack2k), { sourceKind: 'current', colorHex: DEFAULT_WORLD_COLORS[0] });
        const sB = await saveMotherPack(JSON.stringify(packAncient), { sourceKind: 'upload', colorHex: DEFAULT_WORLD_COLORS[1] });
        const sC = await saveMotherPack(JSON.stringify(packSandbox), { sourceKind: 'upload', colorHex: DEFAULT_WORLD_COLORS[2] });
        const sM = await saveMotherPack(mergedPackText, { sourceKind: 'library', colorHex: DEFAULT_WORLD_COLORS[3] });
        if (!sA.ok || !sB.ok || !sC.ok || !sM.ok) {
          throw new Error('Failed seeding M28.5 mother packs: ' + JSON.stringify({ a: sA, b: sB, c: sC, m: sM }));
        }
        savedMotherIds = {
          skyId: sA.meta.id,
          canglanId: sB.meta.id,
          sandboxId: sC.meta.id,
          mergedId: sM.meta.id,
        };

        const host = new MemoryHost('m285-nle-e2e');
        scenarioEngine = new CanonEngine(host, { taskTimeoutMs: 5000, draftTimeoutMs: 5000 });
        await scenarioEngine.bind(JSON.stringify(pack2k), {
          startTick: tickOf(737669, 9),
          mode: 'new',
          originDate: { y: 1, m: 1, d: 1 },
        });
        await scenarioEngine.reconcile('init');

        openWorldConvergenceModal({
          engine: scenarioEngine,
          initialTab: 'library',
          onMerged: () => {},
        });
        return { ...savedMotherIds };
      }

      function reopenConvergenceModal(initialTab = 'library') {
        openWorldConvergenceModal({
          engine: scenarioEngine,
          initialTab,
          onMerged: () => {},
        });
        return true;
      }

      function setupThreeDOmegaScenario() {
        clearAtlasShell();
        closeWorldConvergenceModal();
        destroyPanel();

        // Build clean 2-world pack (500-day main span with a 300-day gap + secondary with 280-day gap, 2x fast & 0.5x slow)
        const packMain = makePack({
          packId: 'omega-3d-main-m285',
          title: '苍穹主星轨',
          description: '验证 3D 向上青色 Ω 绕行环的主世界。',
          originLabel: '2026-01-01',
          sourceId: 'src_om_m',
          worldEntityId: 'w_om_m',
          worldName: '苍穹主域',
          placeId: 'loc_om_m',
          placeName: '主星港',
          personId: 'p_om_m',
          personName: '星澈',
          orgId: 'org_om_m',
          orgName: '星轨观测团',
          arcId: 'arc_om_m',
          arcTitle: '双季星轨',
          coverageStartDay: 0,
          coverageEndDay: 760,
          eventsSpec: [
            { id: 'om_m1', title: '初春观测站启幕', day: 20, classification: 'SOFT', summary: '主世界第一阶段开启。' },
            { id: 'om_m2', title: '春潮星门校验', day: 55, classification: 'HARD', summary: '首次星门同步测试。' },
            { id: 'om_m3', title: '静默休眠期封存', day: 95, classification: 'SOFT', summary: '进入漫长休眠窗口。' },
            { id: 'om_m4', title: '休眠期微弱脉动', day: 250, classification: 'FREE', summary: '位于 Ω 绕行环内的留存旧史记录。' },
            { id: 'om_m5', title: '双界通道重开大典', day: 460, classification: 'HARD', summary: '跨越 Ω 折叠后主线重新交汇。' },
            { id: 'om_m6', title: '深空联合巡航', day: 540, classification: 'SOFT', summary: '两界联合开展巡航行动。' },
            { id: 'om_m7', title: '星轨合龙终章', day: 680, classification: 'HARD', summary: '主世界决战收官。' },
          ],
        });

        const packSub = makePack({
          packId: 'omega-3d-sub-m285',
          title: '赤金副星环',
          description: '验证 3D 外拱金色 Ω 环与局部 2x/0.5x 流速环带的副世界。',
          originLabel: '2026-01-01',
          sourceId: 'src_om_s',
          worldEntityId: 'w_om_s',
          worldName: '赤金副域',
          placeId: 'loc_om_s',
          placeName: '赤金塔港',
          personId: 'p_om_s',
          personName: '曜羽',
          orgId: 'org_om_s',
          orgName: '赤金铸星会',
          arcId: 'arc_om_s',
          arcTitle: '副界星环纪',
          coverageStartDay: 0,
          coverageEndDay: 760,
          eventsSpec: [
            { id: 'om_s1', title: '赤金熔炉初燃', day: 25, classification: 'SOFT', summary: '副世界开端。' },
            { id: 'om_s2', title: '荒原漫长迁徙', day: 210, classification: 'FREE', summary: '位于副轨 Ω 绕行环内的完整历史记录。' },
            { id: 'om_s3', title: '跨界桥接信号联通', day: 460, classification: 'HARD', summary: '与主世界接通跨界通道。' },
            { id: 'om_s4', title: '高能加速试炼战', day: 530, classification: 'SOFT', summary: '处于 2× 局部加速段内的事件。' },
            { id: 'om_s5', title: '静默慢放密谈夜', day: 640, classification: 'SOFT', summary: '处于 0.5× 局部慢放段内的事件。' },
            { id: 'om_s6', title: '赤金终幕协议', day: 710, classification: 'HARD', summary: '副世界终章。' },
          ],
        });

        const mainSegments = [
          { id: 'seg_m_omega', kind: 'omega', startTick: tickOf(100), endTick: tickOf(430), compressedMinutes: 28 * DAY },
        ];
        const subSegments = [
          { id: 'seg_s_omega', kind: 'omega', startTick: tickOf(50), endTick: tickOf(410), compressedMinutes: 26 * DAY },
          { id: 'seg_s_fast', kind: 'rate', startTick: tickOf(480), endTick: tickOf(585), rate: 2 },
          { id: 'seg_s_slow', kind: 'rate', startTick: tickOf(600), endTick: tickOf(685), rate: 0.5 },
        ];

        const woven = weaveWorldPacks(
          [
            { worldKey: 'main', isPrimary: true, pack: packMain, label: '苍穹主星轨', colorHex: '#38bdf8' },
            {
              worldKey: 'chijin',
              isPrimary: false,
              pack: packSub,
              label: '赤金副星环',
              colorHex: '#f472b6',
              calendarAlign: { mode: 'anchor_tick', anchorPrimaryTick: tickOf(460), anchorSecondaryTick: tickOf(460) },
              timeRate: 1,
              segments: subSegments,
            },
          ],
          [{ id: 'link_om_bridge', kind: 'bridge_portal', fromWorldKey: 'main', toWorldKey: 'chijin', timing: 'present', atTick: tickOf(460) }],
          { mainSegments, clockTick: tickOf(460) },
        );
        if (!woven.ok || !woven.loaded || !woven.config) {
          throw new Error('Failed weaving 3D Ω test packs: ' + woven.errors.join('; '));
        }

        const origin = parseOriginLabel(woven.loaded.pack.calendar?.origin_label) || { y: 2026, m: 1, d: 1 };
        const graph = packGraph(woven.loaded, origin);
        graph.nowTick = tickOf(460);

        const sceneModel = buildSpacetimeSceneModel(graph, {
          mode: 'current',
          spoilers: true,
          convergence: woven.config,
        });
        const baseModel = buildSpacetimeSceneModel(graph, {
          mode: 'current',
          spoilers: true,
          convergence: {
            ...woven.config,
            mainSegments: undefined,
            worlds: woven.config.worlds.map((w) => ({ ...w, segments: undefined })),
          },
        });

        const mainC = sceneModel.conduits.find((c) => c.id === 'main');
        const subC = sceneModel.conduits.find((c) => c.id === 'chijin');
        const baseMain = baseModel.conduits.find((c) => c.id === 'main');
        const segM = mainC?.timeSegments?.[0];
        const midU = segM ? (segM.startU + segM.endU) * 0.5 : 0.5;
        const pArch = mainC ? spinePointAt(midU, mainC) : { x: 0, y: 0, z: 0 };
        const pBase = baseMain ? spinePointAt(midU, baseMain) : { x: 0, y: 0, z: 0 };
        const archDeflection = Math.hypot(pArch.x - pBase.x, pArch.y - pBase.y, pArch.z - pBase.z);

        let savedPrefs = { spacetime3d: true };
        activePanel = new GraphPanel(
          () => ({ pack: graph, current: graph, spoilers: true }),
          () => {},
        );
        activePanel.setHeaderAddon((slot) => mountWorkspaceNav(slot, 'graph'));
        activePanel.configureView(savedPrefs, (patch) => {
          savedPrefs = { ...savedPrefs, ...patch };
        });
        activePanel.getConvergence = () => woven.config;
        activePanel.onOpenConvergence = () => {};
        activePanel.loadSpacetime3D = () => {
          if (!loaderPromise) {
            loaderPromise = import(new URL('/spacetime-3d.mjs', location.origin).href);
          }
          return loaderPromise;
        };
        activePanel.toggle(true);

        return {
          archDeflection,
          mainTimeSegments: mainC?.timeSegments || [],
          subTimeSegments: subC?.timeSegments || [],
          mainOmegaMidU: midU,
        };
      }

      window.__M285 = {
        mountAtlasHeaderTest,
        setupLibraryAndForgeScenario,
        reopenConvergenceModal,
        setupThreeDOmegaScenario,
        getNavSwitches: () => [...navSwitches],
        setTheme(theme) {
          document.documentElement.dataset.ceTheme = theme;
          document.documentElement.dataset.theme = theme;
          document.body.dataset.ceTheme = theme;
        },
        get3DStats() {
          const sh = document.querySelector('.st3d-shell');
          return sh && typeof sh.__st3dStats === 'function' ? sh.__st3dStats() : null;
        },
        set3DSliderU(u) {
          const sl = document.querySelector('.st3d-slider');
          if (!sl) return false;
          sl.value = String(Math.round(u * 1000));
          sl.dispatchEvent(new Event('input', { bubbles: true }));
          return true;
        },
        getHudTexts() {
          return Array.isArray(window.__M285_HUD_TEXTS) ? [...window.__M285_HUD_TEXTS] : [];
        },
        clearHudTexts() {
          window.__M285_HUD_TEXTS = [];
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
  <title>WorldLoom M28.5 PR NLE Aligner & 3D Ω E2E</title>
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
    window.__M285_HUD_TEXTS = [];
    window.__M285_ST_LIB = [];
    (function installHudObserver() {
      const origFillText = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
        try {
          if (this && this.canvas && this.canvas.classList && this.canvas.classList.contains('st3d-hud-canvas')) {
            const s = String(text ?? '');
            if (s) {
              if (window.__M285_HUD_TEXTS.length > 300) window.__M285_HUD_TEXTS.splice(0, 150);
              window.__M285_HUD_TEXTS.push(s);
            }
          }
        } catch {}
        return origFillText.apply(this, arguments);
      };
    })();
    window.SillyTavern = {
      getContext() {
        return {
          currentUser: { handle: 'm285-e2e-user' },
          accountsEnabled: false,
          extensionSettings: {
            canonEngine: {
              get library() { return window.__M285_ST_LIB; },
              set library(v) { window.__M285_ST_LIB = v; },
            },
          },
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
const baseUrl = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch({
  headless: true,
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-webgl',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
  ],
});

const shotsTaken = [];
async function takeShot(page, name) {
  if (!SHOTS_DIR) return;
  const full = resolve(SHOTS_DIR, name);
  await page.screenshot({ path: full });
  shotsTaken.push(name);
}

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(String(err)));

  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.__M285), { timeout: 10000 });

  // ============================================================================================
  // SCENARIO 1: Global Naming (`世界书解析`) + Clean `#ce-atlas` Header + `#ce-convergence` Nav
  //             + Mother Pack & ST Library Hygiene
  // ============================================================================================
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.evaluate(() => window.__M285.setTheme('dark'));
  await page.evaluate(() => window.__M285.mountAtlasHeaderTest());
  await page.waitForSelector('#ce-atlas .ce-ws-nav', { timeout: 5000 });
  await page.waitForTimeout(120);

  const atlasHeaderCheck = await page.evaluate(() => {
    const dlg = document.getElementById('ce-atlas');
    const atlasBtn = dlg?.querySelector('.ce-ws-desktop .ce-ws-btn[data-ws-target="atlas"]');
    const sel = dlg?.querySelector('.ce-ws-select');
    const headerText = (dlg?.querySelector('header')?.innerText || '').trim();
    const selDisplay = sel ? getComputedStyle(sel).display : 'missing';
    return {
      atlasBtnText: (atlasBtn?.textContent || '').trim(),
      selDisplay,
      headerText,
      hasLegacyTerm: /解析世界书|世界解析中心|解析中心/.test(headerText),
    };
  });
  assert.equal(atlasHeaderCheck.atlasBtnText, '世界书解析', `Atlas workspace nav button must read 世界书解析, got "${atlasHeaderCheck.atlasBtnText}"`);
  assert.equal(atlasHeaderCheck.selDisplay, 'none', `Desktop #ce-atlas mobile <select> MUST be display:none (no duplicate text right of 更多 ▾), got "${atlasHeaderCheck.selDisplay}"`);
  assert.equal(atlasHeaderCheck.hasLegacyTerm, false, `Legacy Atlas naming leaked in #ce-atlas header: "${atlasHeaderCheck.headerText}"`);
  await takeShot(page, '01-atlas-clean-header-dark-1280.png');

  // Open Convergence modal on Library tab
  const ids = await page.evaluate(() => window.__M285.setupLibraryAndForgeScenario());
  await page.waitForSelector('#ce-convergence .m26-pack-card', { timeout: 6000 });
  await page.waitForTimeout(160);

  // Verify mounted top-bar workspace nav inside #ce-convergence & switchTo action
  const convNavCheck = await page.evaluate(() => {
    const root = document.getElementById('ce-convergence');
    const nav = root?.querySelector('.ce-ws-slot .ce-ws-nav');
    const sel = nav?.querySelector('.ce-ws-select');
    const atlasBtn = nav?.querySelector('.ce-ws-desktop .ce-ws-btn[data-ws-target="atlas"]');
    return {
      hasNav: Boolean(nav),
      selDisplay: sel ? getComputedStyle(sel).display : 'missing',
      atlasBtnText: (atlasBtn?.textContent || '').trim(),
    };
  });
  assert.equal(convNavCheck.hasNav, true, '#ce-convergence header must mount standard .ce-ws-nav');
  assert.equal(convNavCheck.selDisplay, 'none', '#ce-convergence desktop mobile <select> must be hidden');
  assert.equal(convNavCheck.atlasBtnText, '世界书解析', '#ce-convergence nav must display unified 世界书解析');

  await page.click('#ce-convergence .ce-ws-desktop .ce-ws-btn[data-ws-target="graph"]');
  await page.waitForFunction(() => !document.getElementById('ce-convergence'), { timeout: 4000 });
  const navSwitches = await page.evaluate(() => window.__M285.getNavSwitches());
  assert.deepEqual(navSwitches, [{ target: 'graph', from: 'convergence' }], 'Clicking top-bar nav in #ce-convergence must call switchTo');

  // Reopen on Library tab & open ST Library import drawer to verify deduplication + badges + timestamps
  await page.evaluate(() => window.__M285.reopenConvergenceModal('library'));
  await page.waitForSelector('#ce-convergence .m26-pack-card', { timeout: 6000 });
  await page.click('[data-m26-act="toggle-import-drawer"]');
  await page.waitForSelector('.m26-import-row', { timeout: 5000 });
  await page.waitForTimeout(160);

  const hygieneCheck = await page.evaluate((mIds) => {
    const importRows = [...document.querySelectorAll('.m26-import-row')].map((row) => ({
      text: (row.innerText || '').trim(),
    }));
    const cards = [...document.querySelectorAll('.m26-pack-card')].map((c) => ({
      id: c.dataset.motherId,
      mergedAttr: c.dataset.mergedMulti,
      name: (c.querySelector('.m26-pack-name')?.textContent || '').trim(),
      meta: (c.querySelector('.m26-pack-meta')?.textContent || '').trim(),
      kindBadge: (c.querySelector('[data-m285-pack-kind]')?.textContent || '').trim(),
      kindAttr: c.querySelector('[data-m285-pack-kind]')?.getAttribute('data-m285-pack-kind') || '',
      subDisabled: Boolean(c.querySelector('[data-m26-act="set-secondary"]')?.disabled),
      warnText: (c.querySelector('.m26-pack-warn')?.textContent || '').trim(),
    }));
    const skyCard = cards.find((c) => c.id === mIds.skyId);
    const canglanCard = cards.find((c) => c.id === mIds.canglanId);
    const sandboxCard = cards.find((c) => c.id === mIds.sandboxId);
    const mergedCard = cards.find((c) => c.id === mIds.mergedId);
    const allCardMetaText = cards.map((c) => c.meta).join(' | ');
    return {
      importRows,
      skyCard,
      canglanCard,
      sandboxCard,
      mergedCard,
      hasRawGarbage: /0-12-31|D-737625|D-1\s+23:59/.test(allCardMetaText),
      docScrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
    };
  }, ids);

  assert.equal(hygieneCheck.importRows.length, 3, `6 ST library entries (4 dup hashes + 2 unique) must deduplicate into 3 rows, got ${hygieneCheck.importRows.length}`);
  assert.ok(hygieneCheck.importRows.some((r) => r.text.includes('已自动合并 4 条同内容记录') && r.text.includes('保存于') && r.text.includes('单世界母包')), `Expected dedup count, timestamp, and single-world badge: ${JSON.stringify(hygieneCheck.importRows)}`);
  assert.ok(hygieneCheck.importRows.some((r) => r.text.includes('已合成多世界包')), `Import drawer must tag merged multi-world entry: ${JSON.stringify(hygieneCheck.importRows)}`);
  assert.equal(hygieneCheck.hasRawGarbage, false, `Human-readable coverage must NEVER show 0-12-31 / D-737625 / D-1 23:59`);
  assert.ok(hygieneCheck.skyCard?.meta.includes('0001年') && hygieneCheck.skyCard?.meta.includes('2021-01'), `Expected 0001年 ～ 2021-01 on 2k-yr card, got "${hygieneCheck.skyCard?.meta}"`);
  assert.ok(hygieneCheck.canglanCard?.meta.includes('1038-06') && /110[12]-/.test(hygieneCheck.canglanCard?.meta || ''), `Expected 1038-06 ～ 1102-01 on ancient card, got "${hygieneCheck.canglanCard?.meta}"`);
  assert.ok(hygieneCheck.sandboxCard?.meta.includes('无预设时间线（纯沙盒）'), `Expected pure sandbox range label, got "${hygieneCheck.sandboxCard?.meta}"`);
  assert.equal(hygieneCheck.mergedCard?.kindAttr, 'merged', 'Merged pack card must be marked merged');
  assert.equal(hygieneCheck.mergedCard?.subDisabled, true, 'Merged multi-world pack MUST disable 设为副世界 to prevent nesting');
  assert.ok(hygieneCheck.mergedCard?.warnText.includes('已合成多世界包'), `Merged pack card must display anti-nesting tip, got "${hygieneCheck.mergedCard?.warnText}"`);
  assert.ok(hygieneCheck.docScrollW <= hygieneCheck.innerW + 1, 'Library view must have 0 horizontal overflow');

  await takeShot(page, '02a-library-hygiene-dark-1280.png');
  await page.evaluate(() => window.__M285.setTheme('light'));
  await page.waitForTimeout(160);
  await takeShot(page, '02b-library-hygiene-light-1280.png');
  await page.evaluate(() => window.__M285.setTheme('dark'));

  // Switch to Forge tab -> verify merged multi-world pack is excluded from secondary dropdown
  await page.click('[data-m26-tab="forge"]');
  await page.waitForSelector('[data-m26-add-sub-select]', { timeout: 5000 });
  const forgeDropdownValues = await page.evaluate(() => {
    const sel = document.querySelector('[data-m26-add-sub-select]');
    return sel ? [...sel.options].filter((o) => o.value).map((o) => ({ value: o.value, text: o.textContent.trim() })) : [];
  });
  assert.equal(forgeDropdownValues.some((o) => o.value === ids.mergedId), false, 'Merged multi-world pack MUST be excluded from forge secondary dropdown');

  // ============================================================================================
  // SCENARIO 2: Fullscreen Premiere-style Multi-World NLE Aligner (`#ce-nle-aligner`)
  //             240x230 Events Bidirectional Auto-Load Scroll, Dual Instant Search,
  //             Resizable Vertical Splitter + Collapse Toggle, PR I->O Ω/Local-Speed, 3 Visual Fixes
  // ============================================================================================
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => {
    try { localStorage.removeItem('worldloom.nle.monitorLayout.v1'); } catch {}
  });
  await page.selectOption('[data-m26-add-sub-select]', ids.canglanId);
  await page.click('[data-m26-act="add-sub-from-select"]');
  await page.waitForSelector('[data-m26-act="quick-align-mainplot"]', { timeout: 6000 });
  await page.click('[data-m26-act="quick-align-mainplot"]');
  await page.waitForSelector('[data-m26-act="open-pr-nle"]', { timeout: 6000 });
  await page.waitForSelector('.m26-preview-card.is-ready', { timeout: 8000 });
  await page.click('[data-m26-act="open-pr-nle"]');
  await page.waitForSelector('#ce-nle-aligner[open]', { timeout: 6000 });
  await page.waitForTimeout(260);

  const nle0 = await page.evaluate(() => document.getElementById('ce-nle-aligner')?.__nleDebug?.());
  assert.ok(nle0, 'NLE debug handle must exist');
  assert.ok(nle0.mainOutlierCount >= 4, `2,000-year pack must isolate 4 ancient outliers (zero fake 2000-yr bar), got ${nle0.mainOutlierCount}`);
  assert.ok(nle0.subOutlierCount >= 2, `Ancient secondary pack must isolate 2 ancient outliers, got ${nle0.subOutlierCount}`);
  assert.ok(Math.abs(nle0.leftMonitorWidth - nle0.rightMonitorWidth) <= 2, `Monitors must stay strictly 50/50 split (left=${nle0.leftMonitorWidth}, right=${nle0.rightMonitorWidth})`);
  assert.equal(nle0.outlierPillOverlapsClip, false, 'Ancient outlier pill MUST NEVER overlap any era clip text');
  assert.ok(nle0.monitorsHeight <= 270, `Default compact monitors height must yield space to timeline (<=270px), got ${nle0.monitorsHeight}`);
  assert.ok(nle0.timelineRect.height >= 260, `Default timeline canvas must receive primary height (>=260px at 1440x900), got ${nle0.timelineRect.height}`);

  // --- 2A. Bidirectional Auto-Loading Scroll Verification (240 main / 230 sub events) ---
  assert.equal(nle0.mainMonitor.total, 240, `Main monitor must hold all 240 events, got ${nle0.mainMonitor.total}`);
  assert.equal(nle0.subMonitor.total, 230, `Sub monitor must hold all 230 events, got ${nle0.subMonitor.total}`);
  assert.ok(nle0.mainMonitor.renderedCount >= 115 && nle0.mainMonitor.renderedCount <= 125, `Initial main window must render ~120 rows (NOT 33 or 240), got ${nle0.mainMonitor.renderedCount}`);
  assert.ok(nle0.mainMonitor.winStart > 0 && nle0.mainMonitor.winEnd < 239, `Initial main window must have both earlier & later events unloaded: [${nle0.mainMonitor.winStart}, ${nle0.mainMonitor.winEnd}]`);

  // Scroll UP to top of main monitor -> auto-loads 60 earlier rows with exact scrollTop compensation (0px jump!)
  const upScrollCheck = await page.evaluate(() => {
    const list = document.querySelector('#ce-nle-aligner [data-nle-main-list]');
    const dbgBefore = document.getElementById('ce-nle-aligner').__nleDebug();
    const anchorIdx = dbgBefore.mainMonitor.winStart;
    list.scrollTop = 40;
    const anchorElBefore = list.querySelector(`[data-nle-ev-idx="${anchorIdx}"]`);
    const relTopBefore = anchorElBefore.getBoundingClientRect().top - list.getBoundingClientRect().top;
    list.dispatchEvent(new Event('scroll'));
    const dbgAfter = document.getElementById('ce-nle-aligner').__nleDebug();
    const anchorElAfter = list.querySelector(`[data-nle-ev-idx="${anchorIdx}"]`);
    const relTopAfter = anchorElAfter.getBoundingClientRect().top - list.getBoundingClientRect().top;
    return {
      winStartBefore: dbgBefore.mainMonitor.winStart,
      winStartAfter: dbgAfter.mainMonitor.winStart,
      renderedBefore: dbgBefore.mainMonitor.renderedCount,
      renderedAfter: dbgAfter.mainMonitor.renderedCount,
      scrollTopAfter: Math.round(list.scrollTop),
      anchorShiftPx: Math.abs(relTopAfter - relTopBefore),
    };
  });
  assert.ok(upScrollCheck.winStartAfter < upScrollCheck.winStartBefore, `Scrolling up must load earlier events: ${JSON.stringify(upScrollCheck)}`);
  assert.ok(upScrollCheck.renderedAfter >= upScrollCheck.renderedBefore + 50, `Scrolling up must prepend ~60 earlier events: ${JSON.stringify(upScrollCheck)}`);
  assert.ok(upScrollCheck.scrollTopAfter > 1000, `Prepending earlier events must compensate scrollTop upward, got ${upScrollCheck.scrollTopAfter}`);
  assert.ok(upScrollCheck.anchorShiftPx <= 2, `Anchor row must NOT jump/flicker during upward auto-load (shift=${upScrollCheck.anchorShiftPx}px)`);

  // Scroll DOWN to bottom of main monitor -> auto-loads 60 later rows!
  const downScrollCheck = await page.evaluate(() => {
    const list = document.querySelector('#ce-nle-aligner [data-nle-main-list]');
    const dbgBefore = document.getElementById('ce-nle-aligner').__nleDebug();
    list.scrollTop = list.scrollHeight - list.clientHeight - 20;
    list.dispatchEvent(new Event('scroll'));
    const dbgAfter = document.getElementById('ce-nle-aligner').__nleDebug();
    return {
      winEndBefore: dbgBefore.mainMonitor.winEnd,
      winEndAfter: dbgAfter.mainMonitor.winEnd,
      renderedBefore: dbgBefore.mainMonitor.renderedCount,
      renderedAfter: dbgAfter.mainMonitor.renderedCount,
      homeVisible: dbgAfter.mainMonitor.homeVisible,
      savedScrollTop: Math.round(list.scrollTop),
    };
  });
  assert.ok(downScrollCheck.winEndAfter > downScrollCheck.winEndBefore, `Scrolling down must load later events: ${JSON.stringify(downScrollCheck)}`);
  assert.ok(downScrollCheck.renderedAfter >= downScrollCheck.renderedBefore + 50, `Scrolling down must append ~60 later events: ${JSON.stringify(downScrollCheck)}`);
  assert.equal(downScrollCheck.homeVisible, true, 'Scrolling far away from playhead must show 「回到红线」 button');

  // Non-playhead operations (toggle magnet, switch mode, rate) MUST NOT reset user's manual scrollTop!
  await page.click('#ce-nle-aligner [data-nle-act="toggle-magnet"]');
  await page.click('#ce-nle-aligner [data-nle-act="toggle-magnet"]');
  await page.waitForTimeout(80);
  const scrollPreserved = await page.evaluate(() => document.getElementById('ce-nle-aligner').__nleDebug().mainMonitor.scrollTop);
  assert.ok(Math.abs(scrollPreserved - downScrollCheck.savedScrollTop) <= 4, `Non-playhead redraw must preserve user scrollTop (before=${downScrollCheck.savedScrollTop}, after=${scrollPreserved})`);

  // Click 「回到红线」 -> recenters back to playhead and hides home button
  await page.click('#ce-nle-aligner [data-nle-mon-home="main"]');
  await page.waitForTimeout(80);
  const afterHomeMain = await page.evaluate(() => document.getElementById('ce-nle-aligner').__nleDebug().mainMonitor);
  assert.equal(afterHomeMain.homeVisible, false, 'Clicking 「回到红线」 must recenter playhead row and hide home button');

  // --- 2B. Dual Monitor Instant Search (Out-of-Window Ancient & Future Events + Click Jump) ---
  // Left monitor search: find out-of-window future landmark 「星轨终极合龙密约」 (index 239) AND ancient 「元年观测碑立石」 (index 0)
  await page.fill('#ce-nle-aligner [data-nle-search="main"]', '星轨终极合龙密约');
  await page.waitForTimeout(180);
  const mainSearchFuture = await page.evaluate(() => ({
    dbg: document.getElementById('ce-nle-aligner').__nleDebug().mainMonitor,
    countText: (document.querySelector('#ce-nle-aligner [data-nle-mon-count="main"]')?.textContent || '').trim(),
    rowTexts: [...document.querySelectorAll('#ce-nle-aligner [data-nle-main-list] .nle-ev-row')].map((r) => (r.textContent || '').trim()),
  }));
  assert.equal(mainSearchFuture.dbg.matchCount, 1, `Main search must find out-of-window future event across all 240 events, got ${JSON.stringify(mainSearchFuture)}`);
  assert.ok(mainSearchFuture.countText.includes('命中 1 条'), `Main count must read 命中 1 条, got "${mainSearchFuture.countText}"`);

  // Click main search result -> red playhead jumps to future event!
  const stageBeforeSearchJump = (await page.evaluate(() => document.getElementById('ce-nle-aligner').__nleDebug())).playheadStage;
  await page.click('#ce-nle-aligner [data-nle-main-list] .nle-ev-row');
  await page.waitForTimeout(100);
  const stageAfterMainSearchJump = (await page.evaluate(() => document.getElementById('ce-nle-aligner').__nleDebug())).playheadStage;
  assert.notEqual(stageAfterMainSearchJump, stageBeforeSearchJump, 'Clicking main search result must jump red playhead');

  // Left monitor search pagination (> 80 hits): search 「星港」 (230+ hits) -> 80 loaded initially, scroll down loads +80!
  await page.fill('#ce-nle-aligner [data-nle-search="main"]', '星港');
  await page.waitForTimeout(180);
  const searchPageCheck = await page.evaluate(() => {
    const list = document.querySelector('#ce-nle-aligner [data-nle-main-list]');
    const before = document.getElementById('ce-nle-aligner').__nleDebug().mainMonitor;
    list.scrollTop = list.scrollHeight - list.clientHeight - 10;
    list.dispatchEvent(new Event('scroll'));
    const after = document.getElementById('ce-nle-aligner').__nleDebug().mainMonitor;
    return { beforeLoaded: before.searchLoaded, beforeMatches: before.matchCount, afterLoaded: after.searchLoaded };
  });
  assert.equal(searchPageCheck.beforeLoaded, 80, `Search > 80 hits must paginate at 80 initially, got ${JSON.stringify(searchPageCheck)}`);
  assert.equal(searchPageCheck.afterLoaded, 160, `Scrolling search results must append +80, got ${JSON.stringify(searchPageCheck)}`);
  await page.click('#ce-nle-aligner [data-nle-search-clear="main"]');
  await page.waitForTimeout(80);

  // Right monitor search: find out-of-window future landmark 「荒原远期灯塔终约」 (index 229) & click jump, then clear
  await page.fill('#ce-nle-aligner [data-nle-search="sub"]', '荒原远期灯塔终约');
  await page.waitForTimeout(180);
  const subSearchFuture = await page.evaluate(() => ({
    dbg: document.getElementById('ce-nle-aligner').__nleDebug().subMonitor,
    countText: (document.querySelector('#ce-nle-aligner [data-nle-mon-count="sub"]')?.textContent || '').trim(),
  }));
  assert.equal(subSearchFuture.dbg.matchCount, 1, `Sub search must find out-of-window future event across all 230 events, got ${JSON.stringify(subSearchFuture)}`);
  assert.ok(subSearchFuture.countText.includes('命中 1 条'), `Sub count must read 命中 1 条, got "${subSearchFuture.countText}"`);
  await page.click('#ce-nle-aligner [data-nle-sub-list] .nle-ev-row');
  await page.waitForTimeout(80);
  const stageAfterSubSearchJump = (await page.evaluate(() => document.getElementById('ce-nle-aligner').__nleDebug())).playheadStage;
  assert.notEqual(stageAfterSubSearchJump, stageAfterMainSearchJump, 'Clicking sub search result must jump red playhead');
  await page.click('#ce-nle-aligner [data-nle-search-clear="sub"]');
  // Restore clean focus zoom on mainline before track-editing assertions
  await page.click('#ce-nle-aligner [data-nle-zoom="focus"]');
  await page.waitForTimeout(100);

  // --- 2C. Draggable Vertical Splitter + 1-Click Collapse Monitors / Highlight Timeline ---
  const beforeSplit = await page.evaluate(() => document.getElementById('ce-nle-aligner').__nleDebug());
  const splitBox = await page.locator('#ce-nle-aligner [data-nle-splitter]').boundingBox();
  assert.ok(splitBox && splitBox.height >= 16, 'Horizontal splitter bar must be visible');
  // Drag splitter upward by 110px (click away from center toggle button -> left side of splitter!)
  await page.mouse.move(splitBox.x + 80, splitBox.y + splitBox.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(splitBox.x + 80, splitBox.y + splitBox.height * 0.5 - 110, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(140);
  const afterSplitDrag = await page.evaluate(() => document.getElementById('ce-nle-aligner').__nleDebug());
  assert.ok(afterSplitDrag.monitorsHeight <= beforeSplit.monitorsHeight - 80, `Dragging splitter up must shrink monitors (before=${beforeSplit.monitorsHeight}, after=${afterSplitDrag.monitorsHeight})`);
  assert.ok(afterSplitDrag.timelineRect.height >= beforeSplit.timelineRect.height + 80, `Dragging splitter up must expand timeline canvas (before=${beforeSplit.timelineRect.height}, after=${afterSplitDrag.timelineRect.height})`);

  // Click 「收起事件框 · 突出时间轴」 -> monitors collapse to slim readout bar, timeline expands >= 480px!
  await page.click('#ce-nle-aligner [data-nle-act="toggle-monitors"]');
  await page.waitForTimeout(160);
  const afterCollapse = await page.evaluate(() => document.getElementById('ce-nle-aligner').__nleDebug());
  assert.equal(afterCollapse.monitorsCollapsed, true, 'Toggle button must collapse monitors');
  assert.ok(afterCollapse.monitorsHeight <= 52, `Collapsed monitors must shrink to slim clock bar (<=52px), got ${afterCollapse.monitorsHeight}`);
  assert.ok(afterCollapse.timelineRect.height >= 480, `Collapsed monitors must expand timeline canvas >= 480px, got ${afterCollapse.timelineRect.height}`);
  assert.equal(afterCollapse.outlierPillOverlapsClip, false, 'Collapsed big-timeline view must keep 0 outlier-clip overlap');
  await takeShot(page, '03c-pr-nle-collapsed-big-timeline-dark-1440.png');

  // Double-click splitter to restore default comfortable height
  const splitBox2 = await page.locator('#ce-nle-aligner [data-nle-splitter]').boundingBox();
  await page.mouse.dblclick(splitBox2.x + 80, splitBox2.y + splitBox2.height * 0.5);
  await page.waitForTimeout(160);
  const afterResetSplit = await page.evaluate(() => document.getElementById('ce-nle-aligner').__nleDebug());
  assert.equal(afterResetSplit.monitorsCollapsed, false, 'Double-clicking splitter must restore expanded monitors');
  assert.ok(afterResetSplit.monitorsHeight >= 220, `Double-clicking splitter must restore comfortable default monitor height (>=220px), got ${afterResetSplit.monitorsHeight}`);

  // --- 2D. Hover 0-Drift, Locked Viewport Drag/Rate, PR I->O Dual-Track Ω + Local Speeds ---
  const tl = afterResetSplit.timelineRect;
  const lay = afterResetSplit.laneLayout;
  const mainMidY = tl.top + lay.mainTop + lay.mainH * 0.5;
  const subMidY = tl.top + lay.subTop + lay.subH * 0.5;

  await page.mouse.move(tl.left + tl.width * 0.25, mainMidY);
  await page.mouse.move(tl.left + tl.width * 0.72, subMidY);
  await page.mouse.move(afterResetSplit.leftMonitorRightX - 180, 140);
  await page.mouse.move(afterResetSplit.rightMonitorLeftX + 180, 140);
  await page.waitForTimeout(100);
  const nleHover = await page.evaluate(() => document.getElementById('ce-nle-aligner')?.__nleDebug?.());
  assert.equal(nleHover.playheadStage, afterResetSplit.playheadStage, 'Hovering over tracks or monitors MUST NEVER drift playhead');
  assert.equal(nleHover.leftMonitorRightX, afterResetSplit.leftMonitorRightX, 'Left monitor divider X must remain 0px jitter on hover');
  assert.equal(nleHover.rightMonitorLeftX, afterResetSplit.rightMonitorLeftX, 'Right monitor divider X must remain 0px jitter on hover');

  // Explicit ruler click + keyboard ArrowRight -> playhead moves cleanly, divider stays 0px jitter
  await page.mouse.click(tl.left + tl.width * 0.62, tl.top + 14);
  await page.waitForTimeout(80);
  const nleAfterRuler = await page.evaluate(() => document.getElementById('ce-nle-aligner')?.__nleDebug?.());
  assert.notEqual(nleAfterRuler.playheadStage, afterResetSplit.playheadStage, 'Clicking ruler must explicitly move red playhead');
  assert.equal(nleAfterRuler.leftMonitorRightX, afterResetSplit.leftMonitorRightX, 'Divider X must remain 0px jitter after ruler click');

  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(80);
  const nleAfterKey = await page.evaluate(() => document.getElementById('ce-nle-aligner')?.__nleDebug?.());
  assert.ok(nleAfterKey.playheadStage > nleAfterRuler.playheadStage, 'ArrowRight must advance playhead cleanly');
  assert.equal(nleAfterKey.leftMonitorRightX, afterResetSplit.leftMonitorRightX, 'Divider X must remain 0px jitter after ArrowRight');

  // Switch to bridge_portal -> lock viewport viewMin/viewMax across track drag & global rate change
  await page.click('#ce-nle-aligner [data-nle-mode="bridge_portal"]');
  await page.waitForTimeout(80);
  const locked = await page.evaluate(() => document.getElementById('ce-nle-aligner')?.__nleDebug?.());

  await page.mouse.move(tl.left + tl.width * 0.48, subMidY);
  await page.mouse.down();
  await page.mouse.move(tl.left + tl.width * 0.56, subMidY, { steps: 8 });
  await page.mouse.up();
  await page.click('#ce-nle-aligner [data-nle-rate="2"]');
  await page.waitForTimeout(100);
  const afterDragRate = await page.evaluate(() => document.getElementById('ce-nle-aligner')?.__nleDebug?.());
  assert.equal(afterDragRate.viewMin, locked.viewMin, 'viewMin MUST stay strictly locked across drag & global rate change');
  assert.equal(afterDragRate.viewMax, locked.viewMax, 'viewMax MUST stay strictly locked across drag & global rate change');
  assert.equal(afterDragRate.timeRate, 2, 'Global rate button must set bridge_portal rate to 2x');
  assert.equal(afterDragRate.leftMonitorRightX, afterResetSplit.leftMonitorRightX, 'Divider X must stay 0px jitter across drag & rate');

  // Reset global rate back to 1x so local 2x/0.5x stand out crisply
  await page.click('#ce-nle-aligner [data-nle-rate="1"]');
  await page.waitForTimeout(80);

  // Enter PR I -> O Selection Mode: verify inline gap fold buttons auto-hide!
  await page.click('#ce-nle-aligner [data-nle-act="toggle-cut"]');
  await page.waitForTimeout(100);
  const cutOpen = await page.evaluate(() => document.getElementById('ce-nle-aligner')?.__nleDebug?.());
  assert.equal(cutOpen.cutMode, true, 'Selection mode must activate');
  assert.equal(cutOpen.inlineFoldCount, 0, 'Inline gap fold buttons MUST hide while PR I->O selection mode is active');
  const tlCut = cutOpen.timelineRect;
  const layCut = cutOpen.laneLayout;
  const mainCutY = tlCut.top + layCut.mainTop + layCut.mainH * 0.5;
  const subCutY = tlCut.top + layCut.subTop + layCut.subH * 0.5;

  // 1) Main track I -> O -> Ω Fold (upward cyan arch)
  await page.mouse.click(tlCut.left + tlCut.width * 0.24, mainCutY);
  await page.mouse.click(tlCut.left + tlCut.width * 0.44, mainCutY);
  await page.waitForTimeout(80);
  const cutMainReady = await page.evaluate(() => document.getElementById('ce-nle-aligner')?.__nleDebug?.());
  assert.equal(cutMainReady.cutDraft.stage, 'ready', 'Main track I->O selection box MUST persist after mouse-up');
  assert.equal(cutMainReady.cutDraft.track, 'main', 'Selection track must be main');
  await page.click('#ce-nle-aligner [data-nle-cut-apply="omega"]');
  await page.waitForTimeout(100);

  // 2) Secondary track I -> O -> Ω Fold (downward gold arch)
  await page.mouse.click(tlCut.left + tlCut.width * 0.14, subCutY);
  await page.mouse.click(tlCut.left + tlCut.width * 0.30, subCutY);
  await page.waitForTimeout(60);
  await page.click('#ce-nle-aligner [data-nle-cut-apply="omega"]');
  await page.waitForTimeout(100);

  // 3) Secondary track I -> O -> local 2x fast segment
  await page.mouse.click(tlCut.left + tlCut.width * 0.46, subCutY);
  await page.mouse.click(tlCut.left + tlCut.width * 0.62, subCutY);
  await page.waitForTimeout(60);
  await page.click('#ce-nle-aligner [data-nle-cut-rate="2"]');
  await page.waitForTimeout(100);

  // 4) Secondary track I -> O -> local 0.5x slow segment
  await page.mouse.click(tlCut.left + tlCut.width * 0.68, subCutY);
  await page.mouse.click(tlCut.left + tlCut.width * 0.84, subCutY);
  await page.waitForTimeout(60);
  await page.click('#ce-nle-aligner [data-nle-cut-rate="0.5"]');
  await page.waitForTimeout(100);

  // Exit cut mode so badges & clean dual conduits shine; click ruler onto main Ω segment to display monitor segment banner & test Ω pill playhead avoidance!
  await page.click('#ce-nle-aligner [data-nle-act="cut-exit"]');
  await page.waitForTimeout(100);
  const afterSegs = await page.evaluate(() => document.getElementById('ce-nle-aligner')?.__nleDebug?.());
  assert.equal(afterSegs.viewMin, locked.viewMin, 'viewMin MUST stay strictly locked after dual-track Ω + local-speed edits');
  assert.equal(afterSegs.viewMax, locked.viewMax, 'viewMax MUST stay strictly locked after dual-track Ω + local-speed edits');
  assert.equal(afterSegs.mainSegments.length, 1, `Expected 1 main Ω segment, got ${JSON.stringify(afterSegs.mainSegments)}`);
  assert.equal(afterSegs.mainSegments[0].kind, 'omega', 'Main segment must be omega');
  assert.equal(afterSegs.subSegments.length, 3, `Expected 3 secondary segments (Ω + 2x + 0.5x), got ${JSON.stringify(afterSegs.subSegments)}`);
  assert.ok(afterSegs.subSegments.some((s) => s.kind === 'omega'), 'Secondary must contain omega fold');
  assert.ok(afterSegs.subSegments.some((s) => s.kind === 'rate' && s.rate === 2), 'Secondary must contain 2x local rate');
  assert.ok(afterSegs.subSegments.some((s) => s.kind === 'rate' && s.rate === 0.5), 'Secondary must contain 0.5x local rate');
  assert.equal(afterSegs.outlierPillOverlapsClip, false, 'Outlier pill must remain 0 overlap after adding Ω & rate segments');

  // Position playhead inside the main Ω segment so monitor shows the Ω banner AND bottom 3D strip tests red-ring vs Ω-pill avoidance!
  const mainOmegaX = await page.evaluate(() => {
    const dbg = document.getElementById('ce-nle-aligner').__nleDebug();
    const seg = dbg.mainSegments[0];
    const mid = (seg.startTick + seg.endTick) * 0.5;
    return dbg.timelineRect.left + dbg.stageToX(dbg.mainToStage(mid));
  });
  await page.mouse.click(mainOmegaX, afterSegs.timelineRect.top + 14);
  await page.waitForTimeout(180);

  await takeShot(page, '03a-pr-nle-workbench-dark-1440.png');
  await page.evaluate(() => window.__M285.setTheme('light'));
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(180);
  await takeShot(page, '03b-pr-nle-workbench-light-1440.png');
  await page.evaluate(() => window.__M285.setTheme('dark'));
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');

  // Test full_merge 1x physical redline lock inside NLE, then Undo to restore bridge_portal + all 4 segments!
  await page.click('#ce-nle-aligner [data-nle-mode="full_merge"]');
  await page.waitForTimeout(100);
  const fullMergeNle = await page.evaluate(() => ({
    dbg: document.getElementById('ce-nle-aligner')?.__nleDebug?.(),
    rateDisabledCount: document.querySelectorAll('#ce-nle-aligner [data-nle-rate]:disabled').length,
  }));
  assert.equal(fullMergeNle.dbg.linkKind, 'full_merge');
  assert.equal(fullMergeNle.dbg.timeRate, 1, 'full_merge inside NLE MUST lock timeRate to 1x');
  assert.equal(fullMergeNle.dbg.subSegments.length, 0, 'full_merge inside NLE MUST clear/suppress secondary segments');
  assert.ok(fullMergeNle.rateDisabledCount >= 6, 'full_merge inside NLE must disable all global rate preset buttons');

  await page.click('#ce-nle-aligner [data-nle-act="undo"]');
  await page.waitForTimeout(100);
  const afterUndo = await page.evaluate(() => document.getElementById('ce-nle-aligner')?.__nleDebug?.());
  assert.equal(afterUndo.linkKind, 'bridge_portal', 'Undo must restore bridge_portal');
  assert.equal(afterUndo.mainSegments.length, 1, 'Undo must restore main Ω segment');
  assert.equal(afterUndo.subSegments.length, 3, 'Undo must restore all 3 secondary segments');

  // Apply alignment & return -> verify Forge card badges & .is-ready preview!
  await page.click('#ce-nle-aligner [data-nle-act="apply"]');
  await page.waitForFunction(() => !document.getElementById('ce-nle-aligner'), { timeout: 5000 });
  await page.waitForSelector('.m26-preview-card.is-ready', { timeout: 8000 });
  await page.waitForTimeout(160);

  const afterApplyForge = await page.evaluate(() => ({
    launchCardText: (document.querySelector('.m28-nle-launch-card')?.innerText || '').trim(),
    previewReady: Boolean(document.querySelector('.m26-preview-card.is-ready')),
  }));
  assert.ok(afterApplyForge.launchCardText.includes('主轨 Ω 折环 ×1'), `Launch card must display main Ω badge, got: "${afterApplyForge.launchCardText}"`);
  assert.ok(afterApplyForge.launchCardText.includes('副轨 Ω 折环 ×1'), `Launch card must display secondary Ω badge, got: "${afterApplyForge.launchCardText}"`);
  assert.ok(afterApplyForge.launchCardText.includes('副轨局部变速 ×2'), `Launch card must display local speed badge, got: "${afterApplyForge.launchCardText}"`);
  assert.equal(afterApplyForge.previewReady, true, 'Forge preview must reach .is-ready after applying NLE segments');

  // ============================================================================================
  // SCENARIO 3: True Three.js 3D Ω Detour Arches + Local-Speed Hoops (Dark + Daylight)
  // ============================================================================================
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.evaluate(() => {
    window.__M285.setTheme('dark');
    window.__M285.clearHudTexts();
  });

  const threeMeta = await page.evaluate(() => window.__M285.setupThreeDOmegaScenario());
  assert.ok(threeMeta.archDeflection > 2.0, `Main 3D Ω arch must genuinely deflect >2 units off baseline, got ${threeMeta.archDeflection}`);
  assert.equal(threeMeta.mainTimeSegments.length, 1, 'Main conduit must carry 1 Ω segment visual');
  assert.equal(threeMeta.subTimeSegments.length, 3, 'Secondary conduit must carry 3 segment visuals (Ω + 2x + 0.5x)');

  await page.waitForSelector('#canon-graph-panel', { timeout: 6000 });
  await page.click('#canon-graph-panel [data-act="map"]');
  await page.waitForSelector('.st3d-gl-canvas', { timeout: 12000 });
  await page.waitForTimeout(550);
  assert.equal(spacetime3dRequests, 1, 'Built dist/spacetime-3d.mjs must be lazily loaded once');

  // Orbit slightly to frame upward cyan main Ω arch + outward gold secondary Ω arch + orange/violet speed hoops clearly
  const glBox = await page.locator('.st3d-gl-canvas').boundingBox();
  assert.ok(glBox && glBox.width > 300 && glBox.height > 200, '3D canvas must have valid viewport box');
  await page.mouse.move(glBox.x + glBox.width * 0.5, glBox.y + glBox.height * 0.5);
  for (let i = 0; i < 4; i++) {
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(25);
  }
  await page.mouse.down();
  await page.mouse.move(glBox.x + glBox.width * 0.5 - 95, glBox.y + glBox.height * 0.5 + 32, { steps: 10 });
  await page.mouse.up();
  await page.mouse.move(glBox.x + 12, glBox.y + 12);
  await page.waitForTimeout(450);

  // Glide slider smoothly across Ω arch apex and check stats + HUD labels!
  await page.evaluate((u) => window.__M285.set3DSliderU(u), threeMeta.mainOmegaMidU);
  await page.waitForTimeout(350);

  const threeStatsDark = await page.evaluate(() => ({
    stats: window.__M285.get3DStats(),
    hudTexts: window.__M285.getHudTexts(),
  }));
  assert.ok(threeStatsDark.stats && threeStatsDark.stats.webglAvailable === true, 'WebGL must be available');
  assert.equal(threeStatsDark.stats.contextLost, false, 'WebGL context must not be lost');
  assert.ok(threeStatsDark.stats.drawCalls > 0 && threeStatsDark.stats.drawCalls <= 22, `3D Ω scene drawCalls must stay batched <= 22, got ${threeStatsDark.stats.drawCalls}`);
  const hudBlob = threeStatsDark.hudTexts.join(' | ');
  assert.ok(hudBlob.includes('Ω 绕行') && hudBlob.includes('历史完整保留'), `3D HUD must draw Ω detour label, got: ${hudBlob.slice(0, 320)}`);
  assert.ok(hudBlob.includes('⚡ 局部加速') || hudBlob.includes('🐢 局部慢放'), `3D HUD must draw local speed label, got: ${hudBlob.slice(0, 320)}`);

  await takeShot(page, '04a-3d-omega-arches-dark-1280.png');

  // Switch to daylight star-chart + light theme & capture 04b!
  await page.evaluate(() => window.__M285.setTheme('light'));
  const themeBtn = page.locator('[data-st3d-act="theme"]');
  if (await themeBtn.count()) {
    await themeBtn.click();
    await page.waitForTimeout(350);
  }
  const threeStatsLight = await page.evaluate(() => window.__M285.get3DStats());
  assert.equal(threeStatsLight.contextLost, false, 'Daylight star-chart must keep WebGL context healthy');
  await takeShot(page, '04b-3d-omega-arches-light-1280.png');

  // Final zero-error gate
  assert.equal(consoleErrors.length, 0, `Unexpected console errors: ${consoleErrors.join(' | ')}`);
  assert.equal(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join(' | ')}`);

  console.log(JSON.stringify({
    ok: true,
    spacetime3dRequests,
    scenario1: {
      atlasBtnText: atlasHeaderCheck.atlasBtnText,
      atlasDesktopSelectDisplay: atlasHeaderCheck.selDisplay,
      convNavMounted: convNavCheck.hasNav,
      navSwitches,
      dedupedImportRows: hygieneCheck.importRows.length,
      skyMeta: hygieneCheck.skyCard?.meta,
      canglanMeta: hygieneCheck.canglanCard?.meta,
      sandboxMeta: hygieneCheck.sandboxCard?.meta,
      mergedSubDisabled: hygieneCheck.mergedCard?.subDisabled,
    },
    scenario2: {
      mainTotalEvents: nle0.mainMonitor.total,
      subTotalEvents: nle0.subMonitor.total,
      initialMainRendered: nle0.mainMonitor.renderedCount,
      upScrollAnchorShiftPx: Number(upScrollCheck.anchorShiftPx.toFixed(2)),
      upScrollLoadedTo: upScrollCheck.renderedAfter,
      downScrollLoadedTo: downScrollCheck.renderedAfter,
      mainSearchFutureHit: mainSearchFuture.dbg.matchCount,
      subSearchFutureHit: subSearchFuture.dbg.matchCount,
      searchPagination: `${searchPageCheck.beforeLoaded}->${searchPageCheck.afterLoaded}/${searchPageCheck.beforeMatches}`,
      defaultMonitorsHeight: nle0.monitorsHeight,
      defaultTimelineHeight: Math.round(nle0.timelineRect.height),
      afterSplitDragMonitorsHeight: afterSplitDrag.monitorsHeight,
      afterSplitDragTimelineHeight: Math.round(afterSplitDrag.timelineRect.height),
      collapsedMonitorsHeight: afterCollapse.monitorsHeight,
      collapsedTimelineHeight: Math.round(afterCollapse.timelineRect.height),
      outlierPillOverlapsClip: afterSegs.outlierPillOverlapsClip,
      mainOutliers: nle0.mainOutlierCount,
      subOutliers: nle0.subOutlierCount,
      hoverDriftZero: nleHover.playheadStage === afterResetSplit.playheadStage,
      dividerJitterZero: afterDragRate.leftMonitorRightX === afterResetSplit.leftMonitorRightX,
      viewportLockedAcrossEdits: afterSegs.viewMin === locked.viewMin && afterSegs.viewMax === locked.viewMax,
      inlineFoldHiddenInCutMode: cutOpen.inlineFoldCount === 0,
      mainSegmentsCount: afterSegs.mainSegments.length,
      subSegmentsCount: afterSegs.subSegments.length,
      fullMergeLocked: fullMergeNle.dbg.timeRate === 1 && fullMergeNle.dbg.subSegments.length === 0,
      undoRestored: afterUndo.subSegments.length === 3 && afterUndo.mainSegments.length === 1,
      applyPreviewReady: afterApplyForge.previewReady,
    },
    scenario3: {
      archDeflection: Number(threeMeta.archDeflection.toFixed(2)),
      drawCallsDark: threeStatsDark.stats.drawCalls,
      drawCallsLight: threeStatsLight.drawCalls,
      hudOmegaShown: hudBlob.includes('Ω 绕行'),
      hudSpeedShown: hudBlob.includes('⚡ 局部加速') || hudBlob.includes('🐢 局部慢放'),
    },
    shotsDir: SHOTS_DIR || null,
    shotsTaken,
  }, null, 2));
} finally {
  await browser.close();
  server.close();
}
