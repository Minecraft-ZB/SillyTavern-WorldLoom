// Offline Playwright E2E + dark/light + 1280x720 visual verification for WorldLoom M28.6:
//   Scenario 1: Trailing-axis multi-world book (country prefixes + trailing 【World】 / - World +
//               meta-note brackets + system rules like 物价标尺/⚙️舞台背景/怪物设定 + --/开始 anchors +
//               short/full-name pairs):
//               - Auto-detects Trailing Axis (`主轴：末尾世界标签`)
//               - Top 6 rows are 100% pure major worlds (0 system rules or anchors in primary/secondary)
//               - 1280x720 dark + light zero-overflow screenshots
//               - 1-click `一键合并简称/全称同名组` merges short/full pairs onto host tracks
//               - Live search for out-of-viewport group (`赤沙王庭`) + >8-world track limit blocking
//               - Mode B reading scope check + Mode A 0-cost split into 4 single-world mother packs
//                 (consolidating merged full-name sub-group + 0-event pure sandbox)
//   Scenario 2: 1-click handoff `前往多世界合成并打开 PR 对轨` -> `#ce-convergence` pre-populated
//               with 1 primary + 3 secondary tracks AND auto-opens `#ce-nle-aligner` where all 3
//               secondary tracks are switchable cleanly in `.nle-sub-switcher`.
//   Scenario 3: Mother World Library provenance badge (`按分组拆轨` + `来源：按分组拆轨 · ...`,
//               never misclassified as merged multi-world) + idempotent re-split conflict bar
//               with 0 duplicate records in IndexedDB.
//
// 100% offline: ephemeral 127.0.0.1 loopback server using real `style.css` and real TS source
// bundled in-memory via esbuild. Zero network requests, zero paid calls, zero third-party IP names,
// writes ZERO files unless `M286_SHOT_DIR` is set in the environment.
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
const SHOTS_DIR = process.env.M286_SHOT_DIR ? resolve(process.env.M286_SHOT_DIR) : '';
if (SHOTS_DIR) mkdirSync(SHOTS_DIR, { recursive: true });

const STYLE_CSS = readFileSync(resolve(PLUGIN_ROOT, 'style.css'), 'utf8');

const harnessBuild = await build({
  stdin: {
    contents: String.raw`
      import {
        CanonEngine,
        entryCompositeKey,
        setLang,
        sha256,
      } from './src/core';
      import {
        ANCHOR_GROUP_KEY,
        buildReadingScopeForBucket,
        clearAtlasSplitSessionMemoryForTests,
        computeSplitBookHash,
        detectDisabledMultiWorldHint,
        groupEntriesForMultiWorldSplit,
        isSystemRuleGroupLabel,
        openAtlasMultiWorldSplitWizard,
      } from './src/hosts/sillytavern/atlas-multiworld-split';
      import {
        MOTHER_PACK_DB_NAME,
        isMotherMetaMergedMultiWorld,
        listMotherPacks,
      } from './src/hosts/sillytavern/mother-pack-store';
      import {
        closeWorldConvergenceModal,
        openWorldConvergenceModal,
      } from './src/hosts/sillytavern/world-convergence-ui';
      import { closeWorldAlignerNle } from './src/hosts/sillytavern/world-aligner-nle';

      setLang('zh');

      function makeItem(partial) {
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

      function makeApproved(items) {
        return {
          items,
          skip: '',
          reviewed: true,
          approved: true,
          issues: [],
          model: 'e2e-test',
          reviewer: 'e2e-test',
        };
      }

      function buildE2eDataset() {
        const bookTitle = '星环多界合集测试书';
        const units = [];
        const rawEntries = [];
        const cache = {};
        let uid = 1;
        let disabledCount = 0;

        const add = (title, body, enabled, items, chunkCount = 1) => {
          const curUid = uid++;
          if (!enabled) disabledCount++;
          const unitHashes = [];
          for (let part = 1; part <= chunkCount; part++) {
            const partBody = chunkCount > 1 ? body + '（第 ' + part + ' 段）' : body;
            const hash = sha256(bookTitle + '#' + curUid + ':p' + part + ':' + title + ':' + partBody);
            const u = {
              hash,
              body: partBody,
              lane: '综合',
              keys: [title],
              refs: [{ book: bookTitle, uid: String(curUid), title, part }],
            };
            units.push(u);
            unitHashes.push(hash);
            if (items && part === 1) cache[hash] = makeApproved(items);
          }
          rawEntries.push({
            book: bookTitle,
            uid: String(curUid),
            title,
            keys: [title],
            content: body,
            enabled,
            unitHashes,
          });
        };

        // 0. Structural dividers / anchors (must render ONLY as compact read-only footnote, never 4 buttons!)
        add('--/霜港纪元开始', '结构开始标记', true);
        add('--/霜港纪元结束', '结构结束标记', true);
        add('⚙️--/系统模块开始', '系统开始标记', true);
        add('⚙️--/系统模块结束', '系统结束标记', true);

        // 1. Primary world (enabled, country prefixes + trailing 【霜港纪元】 + meta brackets, 1 entry sliced into 4 chunks!)
        add('北境王国 - 守塔人阿尔法【霜港纪元】（推荐预设）', '霜港纪元的守塔人阿尔法驻守在北港灯塔。', true, [
          makeItem({ kind: 'person', name: '阿尔法', text: '北港灯塔守塔人。', quote: '守塔人阿尔法驻守在北港灯塔' }),
          makeItem({ kind: 'place', name: '北港灯塔', text: '霜港航标塔。', quote: '驻守在北港灯塔' }),
        ], 4);
        const countries = ['北境王国', '寒风公国', '礁石领', '冰湾联盟', '雪原议会', '海岬城邦'];
        for (let i = 0; i < 16; i++) {
          const d = String(i + 1).padStart(2, '0');
          const c = countries[i % countries.length];
          const metaTag = i % 4 === 0 ? '（旧）' : i % 4 === 1 ? '（省token可关）' : '';
          add(c + ' - 编年事件' + d + '【霜港纪元】' + metaTag, '2020-04-' + d + '，霜港完成第 ' + (i + 1) + ' 次潮汐灯塔巡检。', true, [
            makeItem({
              kind: 'history',
              name: '霜港巡检' + (i + 1),
              text: '阿尔法在北港灯塔完成潮汐巡检。',
              quote: '2020-04-' + d + '，霜港完成第 ' + (i + 1) + ' 次潮汐灯塔巡检',
              people: ['阿尔法'],
              place: '北港灯塔',
              result: '灯塔正常运行',
              day: i * 2,
              time: '09:00',
            }),
          ]);
        }

        // 1b. Short/full-name sibling (霜港纪元外传 — must be detected for 1-click merge into 霜港纪元!)
        for (let i = 0; i < 3; i++) {
          add('外传人物' + (i + 1) + ' - 霜港纪元外传', '霜港外传的灯塔学徒寒风' + (i + 1) + '负责记录潮位。', false, [
            makeItem({ kind: 'person', name: '灯塔学徒寒风' + (i + 1), text: '霜港外传人物。', quote: '灯塔学徒寒风' + (i + 1) }),
          ]);
        }

        // 2. Secondary world 1 (disabled branch, mixed 【星海联域】 + '- 星海联域', 1097 era, 12 events)
        add('外环星区 - 领航员贝塔【星海联域】', '星海联域的领航员贝塔驻守在深空驿站。', false, [
          makeItem({ kind: 'person', name: '贝塔', text: '深空驿站领航员。', quote: '领航员贝塔驻守在深空驿站' }),
          makeItem({ kind: 'place', name: '深空驿站', text: '星海联域前哨。', quote: '驻守在深空驿站' }),
        ]);
        for (let i = 0; i < 12; i++) {
          const d = String(i + 1).padStart(2, '0');
          const title = i < 6
            ? '外环星区 - 航志' + d + '【星海联域】（可选）'
            : '航志' + d + ' - 星海联域';
          add(title, '1097-06-' + d + '，贝塔在深空驿站校准跃迁灯标。', false, [
            makeItem({
              kind: 'history',
              name: '星海灯标校准' + (i + 1),
              text: '贝塔校准第 ' + (i + 1) + ' 座跃迁灯标。',
              quote: '1097-06-' + d + '，贝塔在深空驿站校准跃迁灯标',
              people: ['贝塔'],
              place: '深空驿站',
              result: '校准完成',
              day: i * 3,
              time: '14:00',
            }),
          ]);
        }

        // 2b. Short/full-name sibling (星海联域志异 — must be detected for 1-click merge into 星海联域!)
        for (let i = 0; i < 3; i++) {
          add('星海异闻' + (i + 1) + ' - 星海联域志异', '星海联域志异收录的深空见闻第 ' + (i + 1) + ' 篇。', false, [
            makeItem({ kind: 'place', name: '星海残骸站' + (i + 1), text: '深空遗迹站点。', quote: '深空见闻第 ' + (i + 1) + ' 篇' }),
          ]);
        }

        // 3. Secondary world 2 (disabled branch, 0-event pure sandbox, trailing suffix): 晨雾自由港 (8 entries)
        for (let i = 0; i < 8; i++) {
          add('旅人档案' + (i + 1) + ' - 晨雾自由港', '晨雾自由港的自由旅人雾行者' + (i + 1) + '在港湾自由集市贸易。', false, [
            makeItem({ kind: 'person', name: '雾行者' + (i + 1), text: '自由港旅人。', quote: '自由旅人雾行者' + (i + 1) }),
            makeItem({
              kind: 'rule',
              name: '自由港章程' + (i + 1),
              text: '入港商船须遵守自由港贸易章程。',
              quote: '在港湾自由集市贸易',
              keys: ['晨雾自由港', '章程' + (i + 1)],
            }),
          ]);
        }

        // 4. Secondary world 3 (disabled branch, 2025 era, duplicate person name 阿尔法): 云渊长廊 (11 entries)
        add('星塔区 - 星塔学者阿尔法【云渊长廊】（哈基米插画）', '云渊长廊的星塔学者阿尔法在观星回廊译解星图。', false, [
          makeItem({ kind: 'person', name: '阿尔法', text: '云渊长廊星塔学者。', quote: '星塔学者阿尔法在观星回廊译解星图' }),
          makeItem({ kind: 'place', name: '观星回廊', text: '云渊星塔顶层资料厅。', quote: '在观星回廊译解星图' }),
        ]);
        for (let i = 0; i < 10; i++) {
          const d = String(i + 1).padStart(2, '0');
          add('星塔区 - 星图纪事' + d + '【云渊长廊】', '2025-05-' + d + '，阿尔法译出古星图残页。', false, [
            makeItem({
              kind: 'history',
              name: '云渊古图译解' + (i + 1),
              text: '阿尔法在观星回廊译解第 ' + (i + 1) + ' 页星图。',
              quote: '2025-05-' + d + '，阿尔法译出古星图残页',
              people: ['阿尔法'],
              place: '观星回廊',
              result: '古图归档',
              day: i * 2,
              time: '11:00',
            }),
          ]);
        }

        // 5..14. Ten additional trailing-tagged candidate worlds -> scrollable 18+ groups!
        const extraWorlds = [
          '裂隙荒原', '翡翠城邦', '穹顶工坊', '潮汐群岛', '暮光塔林',
          '白银航道', '琥珀山谷', '风铃高原', '静谧林海', '赤沙王庭',
        ];
        for (let wIdx = 0; wIdx < extraWorlds.length; wIdx++) {
          const wName = extraWorlds[wIdx];
          for (let j = 0; j < 4; j++) {
            add('区域' + (j + 1) + ' - 卷目' + (j + 1) + '【' + wName + '】', wName + '卷目第 ' + (j + 1) + ' 篇：记载该界域风土与城镇守则。', false, [
              makeItem({ kind: 'place', name: wName + '主城' + (j + 1), text: wName + '核心据点。', quote: '记载该界域风土' }),
            ]);
          }
        }

        // 15. System / meta rule groups (MUST 100% land in shared/ignore, NEVER primary/secondary!)
        add('⚙️舞台背景', '通用舞台背景说明：跨界探索遵循基准时间法则。', true, [
          makeItem({ kind: 'rule', name: '通用舞台法则', text: '跨界探索遵循基准时间法则。', quote: '跨界探索遵循基准时间法则', keys: ['舞台法则'] }),
        ]);
        add('⚙️战力层级', '通用战力标尺与境界换算说明。', true);
        add('⚙️合理性审查', '剧情演进须保持逻辑自洽。', true);
        add('⚙️NPC生成 - 姓名池', '随机角色姓名生成模板。', true);
        add('⚙️NPC生成 - 性格池', '随机角色性格生成模板。', true);
        add('物价标尺 - 饮食', '全界通用的基础饮食价格换算表。', true, [
          makeItem({ kind: 'rule', name: '通用物价法则', text: '全界通用的基础饮食价格换算表。', quote: '全界通用的基础饮食价格换算表', keys: ['物价标尺'] }),
        ]);
        add('物价标尺 - 旅店', '全界通用的旅店住宿价格换算表。', true);
        add('物价标尺 - 武器', '全界通用的基础装备价格换算表。', true);
        add('怪物设定 - 低阶魔物', '通用野外低阶怪物生态设定。', true);
        add('怪物设定 - 高阶魔物', '通用野外高阶怪物生态设定。', true);
        add('地图静态 - 北部坐标', '静态地图坐标辅助数据。', false);
        add('地图静态 - 南部坐标', '静态地图坐标辅助数据。', false);

        // 15b. Chunk-inflated 1-entry static map dumps (17, 9, 6 chunks -> MUST NEVER steal secondary slots!)
        add('地图静态资料 - 孤立巨图甲', '超长静态坐标表甲', false, undefined, 17);
        add('地图静态资料 - 孤立巨图乙', '超长静态坐标表乙', false, undefined, 9);
        add('地图静态资料 - 孤立巨图丙', '超长静态坐标表丙', false, undefined, 6);

        // 16. Ignore technical regex/status-bar group (must have 0 leakage!)
        for (let i = 0; i < 3; i++) {
          add('输出格式与状态栏正则 - 模板' + (i + 1), '状态栏输出模板：绝密不应泄漏体模板 ' + (i + 1), true, [
            makeItem({ kind: 'person', name: '绝密不应泄漏体', text: '不应泄漏的测试角色。', quote: '绝密不应泄漏体' }),
          ]);
        }

        // 17. Mock scan telemetry with EJS-held & mechanism-skipped entries + dropped format anchors
        const dropped = [];
        for (let i = 1; i <= 18; i++) {
          dropped.push({ stage: 'scan', code: 'held_all', book: bookTitle, uid: 'ejs_a_' + i, title: '动态分支' + i + '【霜港纪元】', detail: '含动态脚本' });
        }
        for (let i = 1; i <= 4; i++) {
          dropped.push({ stage: 'scan', code: 'held_all', book: bookTitle, uid: 'ejs_b_' + i, title: '动态分支' + i + '【星海联域】', detail: '含动态脚本' });
        }
        dropped.push({ stage: 'scan', code: 'mechanism', book: bookTitle, uid: 'mech_1', title: '⚙️系统初始化脚本', detail: '机制条目' });
        dropped.push({ stage: 'scan', code: 'mechanism', book: bookTitle, uid: 'mech_2', title: '⚙️变量同步脚本', detail: '机制条目' });
        dropped.push({ stage: 'scan', code: 'format', book: bookTitle, uid: 'fmt_1', title: '--/星海联域开始', detail: '格式分隔' });
        dropped.push({ stage: 'scan', code: 'format', book: bookTitle, uid: 'fmt_2', title: '--/星海联域结束', detail: '格式分隔' });
        dropped.push({ stage: 'scan', code: 'format', book: bookTitle, uid: 'fmt_3', title: '--/云渊长廊开始', detail: '格式分隔' });
        dropped.push({ stage: 'scan', code: 'format', book: bookTitle, uid: 'fmt_4', title: '--/云渊长廊结束', detail: '格式分隔' });
        const scanTelemetry = {
          held: [],
          dropped,
          skipped: 6,
          mechanisms: 2,
          unsafe: 0,
          format: 4,
          heldAll: 22,
        };

        return { bookTitle, units, rawEntries, cache, disabledCount, scanTelemetry };
      }

      const dataset = buildE2eDataset();
      const sourceBookHash = computeSplitBookHash(dataset.bookTitle, dataset.units.map((u) => u.hash));
      const rawEnabledByKey = new Map();
      for (const r of dataset.rawEntries) {
        rawEnabledByKey.set(entryCompositeKey(r.book, r.uid), Boolean(r.enabled));
      }
      const allGroupSummary = groupEntriesForMultiWorldSplit(
        dataset.units.map((u) => {
          const ref = u.refs[0];
          const compKey = ref ? entryCompositeKey(ref.book, ref.uid) : '';
          return {
            key: u.hash,
            title: ref.title,
            enabled: compKey ? (rawEnabledByKey.get(compKey) ?? true) : true,
            unitId: u.hash,
            rawEntryKey: compKey || u.hash,
          };
        }),
      );
      const interactiveGroupCount = allGroupSummary.groups.filter((g) => g.key !== ANCHOR_GROUP_KEY).length;

      let lastAppliedScope = null;
      let lastHandoff = null;

      function createStubEngine() {
        const host = {
          chatId: () => 'e2e-m286-chat',
          isGroup: () => false,
          getCampaign: () => null,
          saveCampaign: async () => {},
          getMessages: () => [],
          persona: () => ({ name: '旅者', description: '' }),
          lore: () => null,
          settings: () => ({}),
        };
        const model = {
          complete: async () => { throw new Error('E2E must never invoke real LLM calls'); },
          stream: async () => { throw new Error('E2E must never invoke real LLM calls'); },
        };
        return new CanonEngine(host, model);
      }

      const engine = createStubEngine();

      function clearIdb() {
        return new Promise((resolve) => {
          try {
            const req = indexedDB.deleteDatabase(MOTHER_PACK_DB_NAME);
            req.onsuccess = () => resolve(true);
            req.onerror = () => resolve(false);
            req.onblocked = () => resolve(false);
          } catch {
            resolve(false);
          }
        });
      }

      function renderAtlasHostShell() {
        const host = document.getElementById('atlas-host-shell');
        const hint = detectDisabledMultiWorldHint(
          { disabled: dataset.disabledCount, total: dataset.rawEntries.length, rawEntries: dataset.rawEntries },
          false,
        );
        host.innerHTML =
          '<div id="ce-atlas" open class="e2e-atlas-box">' +
          '<div id="at-multiworld-hint" class="at-multiworld-hint"' + (hint.shouldSuggest ? '' : ' hidden') + '>' +
          '<div class="at-mw-hint-head"><strong>发现多世界观停用分支（0 费用检测）</strong><span>' + hint.message + '</span></div>' +
          '<div class="at-mw-hint-actions"><button type="button" id="e2e-open-from-banner" class="ws-primary">勾选包含停用条目并按分组拆轨</button></div>' +
          '</div>' +
          '<details id="at-groups-wrap" class="at-groups" open>' +
          '<summary id="at-groups-summary">按标题分组筛选（共 ' + allGroupSummary.groups.length + ' 组）</summary>' +
          '<div class="at-groups-actions"><button type="button" id="at-groups-split" class="ws-primary">一本多界拆轨</button></div>' +
          '</details>' +
          '</div>';

        const launchWizard = () => {
          openAtlasMultiWorldSplitWizard({
            bookTitle: dataset.bookTitle,
            sourceBookHash,
            units: dataset.units,
            scan: dataset.scanTelemetry,
            cache: dataset.cache,
            groupSummary: allGroupSummary,
            onApplyReadingScope: (keys, label, unitHashes) => {
              lastAppliedScope = { keys: [...keys], label, unitCount: unitHashes.size };
            },
            onOpenConvergence: (handoff) => {
              lastHandoff = handoff;
              openWorldConvergenceModal({
                engine,
                initialTab: handoff.secondaryMotherIds.length >= 1 ? 'forge' : 'library',
                presetHandoff: handoff,
              });
            },
          });
        };

        document.getElementById('e2e-open-from-banner').onclick = launchWizard;
        document.getElementById('at-groups-split').onclick = launchWizard;
      }

      window.__M286_HARNESS__ = {
        async resetAll() {
          closeWorldAlignerNle();
          closeWorldConvergenceModal();
          const old = document.getElementById('ce-atlas-split');
          if (old) old.remove();
          clearAtlasSplitSessionMemoryForTests();
          lastAppliedScope = null;
          lastHandoff = null;
          await clearIdb();
          renderAtlasHostShell();
          return {
            groupCount: allGroupSummary.groups.length,
            interactiveGroupCount,
            meaningfulGroupCount: allGroupSummary.meaningfulGroupCount,
            detectedAxis: allGroupSummary.detectedAxis,
            disabledCount: dataset.disabledCount,
            hintVisible: !document.getElementById('at-multiworld-hint').hidden,
          };
        },
        openWizardDirectly() {
          document.getElementById('at-groups-split').click();
        },
        setTheme(theme) {
          document.documentElement.setAttribute('data-ce-theme', theme);
        },
        async getMotherPacks() {
          const list = await listMotherPacks();
          return list.map((m) => ({
            id: m.id,
            title: m.title,
            sourceKind: m.sourceKind,
            splitSourceBook: m.splitSourceBook,
            splitKey: m.splitKey,
            eventCount: m.eventCount,
            entityCount: m.entityCount,
            coverageLabel: m.coverageLabel,
            isMerged: isMotherMetaMergedMultiWorld(m),
          }));
        },
        isRuleLabel(lbl) {
          return isSystemRuleGroupLabel(lbl);
        },
        checkModeBScopeForSecondary(label) {
          const dlg = document.getElementById('ce-atlas-split');
          const dbg = dlg && dlg.__splitDebug ? dlg.__splitDebug() : null;
          if (!dbg) return null;
          const g = allGroupSummary.groups.find((x) => x.label === label);
          if (!g) return null;
          const res = buildReadingScopeForBucket(allGroupSummary, dbg.roles, g.key, dbg.mergeInto);
          return { label: res.label, size: res.keys.size, unitCount: res.unitHashes.size };
        },
        closeNle() {
          closeWorldAlignerNle();
        },
      };

      renderAtlasHostShell();
    `,
    resolveDir: PLUGIN_ROOT,
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: ['es2022'],
  write: false,
  logLevel: 'silent',
});

const HARNESS_JS = harnessBuild.outputFiles[0].text;

const HTML_PAGE = `<!doctype html>
<html lang="zh-CN" data-ce-theme="dark">
<head>
  <meta charset="utf-8">
  <title>M28.6 One-Book Multi-World Split E2E</title>
  <link rel="stylesheet" href="/style.css">
  <style>
    html, body { margin: 0; padding: 16px; background: #101116; color: #f4f5fa; font-family: system-ui, "Microsoft YaHei", sans-serif; }
    html[data-ce-theme="light"], html[data-ce-theme="light"] body { background: #f4f6fa; color: #181c26; }
    .e2e-atlas-box { display: flex !important; position: static !important; width: 100%; max-width: 780px; height: auto !important; margin: 0 auto; flex-direction: column; gap: 10px; padding: 14px; border-radius: 12px; border: 1px solid var(--ce-line); background: var(--ce-panel); }
  </style>
</head>
<body>
  <div id="atlas-host-shell"></div>
  <script type="module" src="/harness.mjs"></script>
</body>
</html>`;

const server = createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  if (url === '/' || url === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(HTML_PAGE);
    return;
  }
  if (url === '/style.css') {
    res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' });
    res.end(STYLE_CSS);
    return;
  }
  if (url === '/harness.mjs') {
    res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
    res.end(HARNESS_JS);
    return;
  }
  res.writeHead(404);
  res.end('Not found');
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}`;

const browser = await chromium.launch({ headless: true });
const pageErrors = [];
const consoleErrors = [];

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();

  await page.addInitScript(() => {
    window.SillyTavern = {
      getContext: () => ({
        currentUser: { handle: 'e2e-m286' },
        accountsEnabled: true,
        extensionSettings: { canonEngine: {} },
      }),
    };
  });

  page.on('pageerror', (err) => pageErrors.push(String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  const initInfo = await page.evaluate(() => window.__M286_HARNESS__.resetAll());
  assert.ok(initInfo.groupCount >= 18, `expected >= 18 groups, got ${initInfo.groupCount}`);
  assert.equal(initInfo.detectedAxis, 'trailing', 'trailing-tagged book must auto-select Trailing Axis');
  assert.equal(initInfo.hintVisible, true, 'disabled multi-world hint banner must be visible');

  // 1. Open wizard from disabled-branch banner CTA
  await page.click('#e2e-open-from-banner');
  await page.waitForSelector('dialog#ce-atlas-split[open]');

  // Verify Trailing Axis badge, zero truncation, 1280x720 fit, chunk-inflation fix, skipped note, read-only anchor footnote, and scrollTop=0!
  const layoutCheck = await page.evaluate(() => {
    const dlg = document.getElementById('ce-atlas-split');
    const list = document.getElementById('as-list-wrap');
    const rect = dlg.getBoundingClientRect();
    const rowMeta = Array.from(list.querySelectorAll('.as-group-row')).map((r) => ({
      name: r.querySelector('.as-group-name')?.textContent?.trim() || '',
      role: r.dataset.role || '',
      entryCount: Number(r.dataset.entryCount || '0'),
      unitCount: Number(r.dataset.unitCount || '0'),
      entryPill: r.querySelector('[data-as-entry-pill]')?.textContent?.trim() || '',
      unitPill: r.querySelector('[data-as-unit-pill]')?.textContent?.trim() || '',
      dataOnlyPill: r.querySelector('[data-as-dataonly-pill]')?.textContent?.trim() || '',
    }));
    const axisPill = dlg.querySelector('.as-axis-pill')?.textContent?.trim() || '';
    const aliasBar = document.getElementById('as-alias-merge-bar');
    const skippedNote = document.getElementById('as-skipped-note');
    const anchorNote = list.querySelector('[data-as-anchor-note]');
    return {
      rows: rowMeta.length,
      rowMeta,
      top6: rowMeta.slice(0, 6),
      allPrimaryOrSecondary: rowMeta.filter((r) => r.role === 'primary' || r.role === 'secondary').map((r) => r.name),
      axisPill,
      aliasBarHidden: aliasBar.hidden,
      aliasBarText: aliasBar.textContent || '',
      skippedNoteHidden: skippedNote.hidden,
      skippedNoteText: skippedNote.textContent?.trim() || '',
      anchorNoteVisible: Boolean(anchorNote),
      anchorNoteText: anchorNote?.textContent?.trim() || '',
      anchorNoteHasButtons: Boolean(anchorNote && anchorNote.querySelector('button')),
      scrollTop: list.scrollTop,
      listScrollable: list.scrollHeight > list.clientHeight,
      dlgFitsViewport: rect.left >= 0 && rect.top >= 0 && rect.right <= window.innerWidth + 1 && rect.bottom <= window.innerHeight + 1,
      noHorizOverflow: dlg.scrollWidth <= dlg.clientWidth + 2,
      dbg: dlg.__splitDebug(),
    };
  });
  assert.equal(layoutCheck.rows, initInfo.interactiveGroupCount, 'all interactive groups must render with 0 truncation (excluding read-only anchor footnote)');
  assert.equal(layoutCheck.scrollTop, 0, 'list wrap must open cleanly at scrollTop === 0');
  assert.equal(layoutCheck.axisPill, '主轴：末尾世界标签', 'axis badge must show trailing axis');
  assert.equal(layoutCheck.aliasBarHidden, false, 'short/full-name merge bar must be visible');
  assert.equal(layoutCheck.dbg.shortFullPairCount, 2, 'must detect both short/full-name pairs');
  assert.equal(layoutCheck.skippedNoteHidden, false, 'skipped EJS/mechanism info note must be visible');
  assert.ok(layoutCheck.skippedNoteText.includes('24 条') && layoutCheck.skippedNoteText.includes('霜港纪元 18 条'), `unexpected skipped note: ${layoutCheck.skippedNoteText}`);
  assert.equal(layoutCheck.anchorNoteVisible, true, 'structural anchor footnote must render at bottom of list');
  assert.equal(layoutCheck.anchorNoteHasButtons, false, 'structural anchor footnote must be read-only without 4 role buttons');
  assert.ok(layoutCheck.anchorNoteText.includes('8 条'), `expected 8 total skipped structural dividers, got: ${layoutCheck.anchorNoteText}`);
  assert.equal(layoutCheck.rowMeta.some((r) => r.name.includes('结构分隔')), false, 'structural anchor group must NOT render as interactive .as-group-row');
  assert.equal(layoutCheck.listScrollable, true, 'group list must be scrollable');
  assert.equal(layoutCheck.dlgFitsViewport, true, 'dialog must fit within 1280x720 viewport');
  assert.equal(layoutCheck.noHorizOverflow, true, 'dialog must have 0 horizontal overflow');
  assert.equal(layoutCheck.dbg.plan.valid, true, 'smart defaults must start valid (<= 8 tracks)');

  // Zero system rules or chunk-inflated static map dumps in primary/secondary and top 6 rows must be pure major worlds!
  const forbiddenInWorlds = ['物价标尺', '舞台背景', '怪物设定', 'NPC生成', '地图静态', '输出格式', '结构分隔', '孤立巨图甲', '孤立巨图乙', '孤立巨图丙'];
  for (const wName of layoutCheck.allPrimaryOrSecondary) {
    for (const bad of forbiddenInWorlds) {
      assert.ok(!wName.includes(bad), `system rule / chunk dump "${wName}" leaked into primary/secondary!`);
    }
  }
  assert.equal(layoutCheck.top6[0].name, '霜港纪元');
  assert.equal(layoutCheck.top6[0].role, 'primary');
  assert.equal(layoutCheck.top6[0].entryCount, 17, 'primary must count 17 real entries (not 20 chunks)');
  assert.equal(layoutCheck.top6[0].unitCount, 20, 'primary must track 20 underlying sliced chunks');
  assert.equal(layoutCheck.top6[0].unitPill, '切 20 段', 'sliced group must display subtle 切 Y 段 pill');
  assert.equal(layoutCheck.top6[1].name, '星海联域');
  assert.equal(layoutCheck.top6[2].name, '云渊长廊');
  assert.equal(layoutCheck.top6[3].name, '晨雾自由港');

  const staticMapRow = layoutCheck.rowMeta.find((r) => r.name === '地图静态资料');
  assert.ok(staticMapRow, 'static map group must exist in list');
  assert.equal(staticMapRow.role, 'ignore', 'data-only static map group must default to ignore');
  assert.equal(staticMapRow.entryCount, 3, 'static map group must report 3 unique entries, not 32 chunks');
  assert.equal(staticMapRow.unitCount, 32, 'static map group must report 32 chunks as secondary hint');
  assert.equal(staticMapRow.unitPill, '切 32 段');
  assert.ok(staticMapRow.dataOnlyPill.includes('纯数据块'), 'data-only group must show 纯数据块 pill');

  if (SHOTS_DIR) {
    await page.screenshot({ path: resolve(SHOTS_DIR, '01-split-wizard-trailing-1280-dark.png') });
    await page.evaluate(() => window.__M286_HARNESS__.setTheme('light'));
    await page.waitForTimeout(80);
    await page.screenshot({ path: resolve(SHOTS_DIR, '02-split-wizard-trailing-1280-light.png') });
    await page.evaluate(() => {
      window.__M286_HARNESS__.setTheme('dark');
      const list = document.getElementById('as-list-wrap');
      if (list) list.scrollTop = list.scrollHeight;
    });
    await page.waitForTimeout(60);
    await page.screenshot({ path: resolve(SHOTS_DIR, '02b-split-wizard-bottom-footnote-dark.png') });
    await page.evaluate(() => {
      const list = document.getElementById('as-list-wrap');
      if (list) list.scrollTop = 0;
    });
    await page.waitForTimeout(40);
  }

  // 2. Scroll down intentionally, then click 1-click short/full-name merge -> must merge pairs AND reset scrollTop to 0!
  await page.evaluate(() => {
    const list = document.getElementById('as-list-wrap');
    if (list) list.scrollTop = 320;
  });
  await page.click('[data-as-act="merge-short-full"]');
  await page.waitForTimeout(60);
  const afterAliasMerge = await page.evaluate(() => {
    const dlg = document.getElementById('ce-atlas-split');
    const list = document.getElementById('as-list-wrap');
    const aliasBar = document.getElementById('as-alias-merge-bar');
    const mergedBadges = Array.from(dlg.querySelectorAll('[data-as-merged-badge]')).map((el) => el.textContent?.trim());
    return {
      aliasBarHidden: aliasBar.hidden,
      scrollTop: list ? list.scrollTop : -1,
      mergedBadges,
      dbg: dlg.__splitDebug(),
    };
  });
  assert.equal(afterAliasMerge.aliasBarHidden, true, 'alias merge bar must hide after merging all pairs');
  assert.equal(afterAliasMerge.scrollTop, 0, 'list wrap must reset to scrollTop === 0 after merge-short-full');
  assert.equal(afterAliasMerge.dbg.plan.mergedGroupCount, 2, 'must have 2 merged child groups');
  assert.ok(afterAliasMerge.mergedBadges.some((b) => b.includes('霜港纪元')));
  assert.ok(afterAliasMerge.mergedBadges.some((b) => b.includes('星海联域')));

  if (SHOTS_DIR) {
    await page.screenshot({ path: resolve(SHOTS_DIR, '03-split-wizard-after-alias-merge-dark.png') });
  }

  // 3. Live search for out-of-viewport group (`赤沙王庭`)
  await page.fill('#as-search', '赤沙王庭');
  const searchedRows = await page.locator('#ce-atlas-split .as-group-row').count();
  assert.equal(searchedRows, 1, 'search must narrow directly to out-of-viewport group 赤沙王庭');
  const searchedLabel = await page.locator('#ce-atlas-split .as-group-row .as-group-name').first().textContent();
  assert.equal(searchedLabel.trim(), '赤沙王庭');
  await page.click('#as-search-clear');
  const restoredRows = await page.locator('#ce-atlas-split .as-group-row').count();
  assert.equal(restoredRows, initInfo.interactiveGroupCount, 'clearing search must restore all interactive groups');

  // 4. Test > 8-world limit block (1 primary + 8 secondary = 9 tracks -> blocked!)
  await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll('#ce-atlas-split .as-group-row'));
    let secCount = 0;
    for (const row of rows) {
      const name = row.querySelector('.as-group-name')?.textContent?.trim() || '';
      if (row.dataset.mergedInto) continue;
      if (name === '霜港纪元') {
        row.querySelector('[data-as-role-val="primary"]')?.click();
      } else if (window.__M286_HARNESS__.isRuleLabel(name) || name.includes('结构分隔')) {
        row.querySelector('[data-as-role-val="shared"]')?.click();
      } else if (secCount < 8) {
        row.querySelector('[data-as-role-val="secondary"]')?.click();
        secCount++;
      } else {
        row.querySelector('[data-as-role-val="ignore"]')?.click();
      }
    }
  });
  const overLimitState = await page.evaluate(() => {
    const alert = document.getElementById('as-alert-box');
    const btn = document.getElementById('as-btn-split');
    return {
      alertHidden: alert.hidden,
      alertText: alert.textContent || '',
      splitDisabled: btn.disabled,
    };
  });
  assert.equal(overLimitState.alertHidden, false, '> 8 worlds must show blocking alert');
  assert.ok(overLimitState.alertText.includes('超出上限') && overLimitState.alertText.includes('8'));
  assert.equal(overLimitState.splitDisabled, true, 'execute split button must be disabled when > 8 worlds');

  // 5. Configure clean 1 primary (霜港纪元 + merged 霜港纪元外传) + 3 secondary (星海联域 + merged 星海联域志异, 晨雾自由港 [pure sandbox], 云渊长廊) + shared rules + ignore regex
  await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll('#ce-atlas-split .as-group-row'));
    const secSet = new Set(['星海联域', '晨雾自由港', '云渊长廊']);
    for (const row of rows) {
      if (row.dataset.mergedInto) continue; // keep the 2 merged short/full children!
      const name = row.querySelector('.as-group-name')?.textContent?.trim() || '';
      const role = name === '霜港纪元'
        ? 'primary'
        : secSet.has(name)
          ? 'secondary'
          : name.includes('物价标尺') || name.includes('系统与通用规则')
            ? 'shared'
            : 'ignore';
      row.querySelector(`[data-as-role-val="${role}"]`)?.click();
    }
  });

  // Mode B scope check on 星海联域 must include 星海联域 + merged 星海联域志异 + 2 shared groups = 4 groups
  const modeBCheck = await page.evaluate(() => window.__M286_HARNESS__.checkModeBScopeForSecondary('星海联域'));
  assert.equal(modeBCheck.size, 4, `expected 4 groups in Mode B scope (host + merged child + 2 shared), got ${modeBCheck.size}`);

  // 6. Execute Mode A split (0 LLM calls) -> 4 single-world mother packs (consolidating merged aliases!)
  await page.click('#as-btn-split');
  await page.waitForSelector('#as-receipt-view:not([hidden])');

  const receiptCheck = await page.evaluate(async () => {
    const cards = Array.from(document.querySelectorAll('#as-receipt-view .as-receipt-card')).map((c) => ({
      title: c.querySelector('.as-receipt-name')?.textContent?.trim(),
      text: c.textContent || '',
    }));
    const saved = await window.__M286_HARNESS__.getMotherPacks();
    return { cards, saved };
  });
  assert.equal(receiptCheck.cards.length, 4, 'receipt must display 4 split world cards');
  const mainCard = receiptCheck.cards.find((c) => c.title === '霜港纪元');
  assert.ok(mainCard && mainCard.text.includes('霜港纪元外传'), 'primary receipt must show merged child group 霜港纪元外传');
  const sandboxCard = receiptCheck.cards.find((c) => c.title.includes('晨雾自由港'));
  assert.ok(sandboxCard && sandboxCard.text.includes('无预设时间线（纯沙盒）'), '0-event sandbox must be clearly labeled');
  assert.equal(receiptCheck.saved.length, 4, 'IndexedDB must contain 4 single-world mother packs');
  for (const m of receiptCheck.saved) {
    assert.equal(m.sourceKind, 'split');
    assert.equal(m.isMerged, false, `split pack ${m.title} must NEVER be classified as merged multi-world`);
    assert.equal(m.splitSourceBook, '星环多界合集测试书');
  }

  if (SHOTS_DIR) {
    await page.screenshot({ path: resolve(SHOTS_DIR, '04-split-receipt-dark.png') });
  }

  // 7. Click 1-click handoff -> opens #ce-convergence + auto-opens #ce-nle-aligner with 3 switchable secondary tracks
  await page.click('[data-as-act="goto-convergence-nle"]');
  await page.waitForSelector('#ce-nle-aligner[open]', { timeout: 10000 });

  const nleTabs = await page.locator('#ce-nle-aligner .nle-sub-switcher [data-nle-pick-sub]').count();
  assert.equal(nleTabs, 3, `expected 3 secondary track tabs in #ce-nle-aligner, got ${nleTabs}`);
  for (let i = 0; i < 3; i++) {
    await page.locator('#ce-nle-aligner .nle-sub-switcher [data-nle-pick-sub]').nth(i).click();
    await page.waitForTimeout(70);
  }
  await page.locator('#ce-nle-aligner .nle-sub-switcher [data-nle-pick-sub]').first().click();
  await page.waitForTimeout(80);
  if (SHOTS_DIR) {
    await page.screenshot({ path: resolve(SHOTS_DIR, '05-handoff-nle-aligner-dark.png') });
  }

  // 8. Close NLE, inspect Mother World Library split badges, and test idempotent re-split conflict bar
  await page.evaluate(() => window.__M286_HARNESS__.closeNle());
  await page.click('#ce-convergence [data-m26-tab="library"]');
  await page.waitForSelector('#ce-convergence .m26-pack-card');
  const libAudit = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('#ce-convergence .m26-pack-card'));
    return {
      count: cards.length,
      allSingle: cards.every((c) => c.dataset.mergedMulti === '0'),
      allHaveSplitBadge: cards.every((c) => (c.textContent || '').includes('按分组拆轨')),
      allHaveSourceNote: cards.every((c) => (c.textContent || '').includes('来源：按分组拆轨 · 星环多界合集测试书')),
    };
  });
  assert.equal(libAudit.count, 4);
  assert.equal(libAudit.allSingle, true);
  assert.equal(libAudit.allHaveSplitBadge, true);
  assert.equal(libAudit.allHaveSourceNote, true);

  await page.click('#ce-convergence [data-m26-act="close"]');
  await page.evaluate(() => window.__M286_HARNESS__.openWizardDirectly());
  await page.waitForSelector('dialog#ce-atlas-split[open]');
  await page.waitForSelector('#as-conflict-bar:not([hidden])', { timeout: 5000 });
  const conflictText = await page.locator('#as-conflict-bar').textContent();
  assert.ok(conflictText.includes('已有') && conflictText.includes('4'), `unexpected conflict bar: ${conflictText}`);
  await page.click('#as-btn-split');
  await page.waitForSelector('#as-receipt-view:not([hidden])');
  const afterResplit = await page.evaluate(() => window.__M286_HARNESS__.getMotherPacks());
  assert.equal(afterResplit.length, 4, 'idempotent re-split must keep count at 4 with 0 duplicates');

  assert.equal(pageErrors.length, 0, `unexpected page errors: ${pageErrors.join(' | ')}`);
  assert.equal(consoleErrors.length, 0, `unexpected console errors: ${consoleErrors.join(' | ')}`);

  console.log(
    JSON.stringify({
      ok: true,
      detectedAxis: initInfo.detectedAxis,
      groupsRendered: layoutCheck.rows,
      top6Worlds: layoutCheck.top6.map((x) => `${x.name}(${x.role})`),
      mergedAliases: afterAliasMerge.dbg.plan.mergedGroupCount,
      splitWorlds: receiptCheck.saved.length,
      nleSecondaryTracks: nleTabs,
      resplitCount: afterResplit.length,
      shotsDir: SHOTS_DIR || null,
    }),
  );
} finally {
  await browser.close();
  server.close();
}
