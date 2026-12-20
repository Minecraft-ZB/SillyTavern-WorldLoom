// Offline Playwright multi-viewport, dark/light, SwiftShader WebGL E2E + 1,800-event perf & visual audit
// for WorldLoom M25 True 3D Spacetime Conduit View & 2D Optical Cross-Section Disc.
//
// 100% offline: ephemeral 127.0.0.1 loopback server, zero internet requests, zero ST server, zero paid calls,
// zero personal/copyrighted data. Writes ZERO files unless CANON_M25_SHOTS is set in the environment.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';

const { chromium } = createRequire(process.env.PLAYWRIGHT_PATH || import.meta.url)('playwright');
const SHOTS_DIR = process.env.CANON_M25_SHOTS ? resolve(process.env.CANON_M25_SHOTS) : '';
if (SHOTS_DIR) mkdirSync(SHOTS_DIR, { recursive: true });

const STYLE_CSS = readFileSync(resolve('style.css'), 'utf8');
const SPACETIME_3D_JS = readFileSync(resolve('dist/spacetime-3d.mjs'), 'utf8');

const HARNESS_JS = buildSync({
  stdin: {
    contents: `
      import {
        GraphPanel,
        setLang,
      } from './src/core';
      import {
        registerWorkspaceNav,
        mountWorkspaceNav,
      } from './src/hosts/sillytavern/workspace-nav';

      setLang('zh');

      const DAY = 1440;
      const tickOf = (day, hour = 9, minute = 0) => day * DAY + hour * 60 + minute;

      function makeStoryGraph() {
        const nodes = [
          {
            id: 'ev_1', title: '星港启航典礼', lane: 'HARD', tick: tickOf(0, 8), when: '2026-06-01 08:00', short: '06-01',
            summary: '晨曦航运商会在苍潮东港召开启航会，林岚正式担任领航长。', status: 'occurred', floor: 1,
            refs: [
              { id: 'p_linlan', name: '林岚', type: 'Person', kind: 'Actor' },
              { id: 'p_shenhe', name: '沈禾', type: 'Person', kind: 'Actor' },
              { id: 'org_chenxi', name: '晨曦商会', type: 'Organization', kind: 'Involves' },
            ],
          },
          {
            id: 'ev_2', title: '旧灯塔密谈', lane: 'RUNTIME', tick: tickOf(1, 21), when: '2026-06-02 21:00', short: '06-02',
            summary: '林岚与潮声铁工社代表在旧灯塔交换星图碎片，商定航线护卫协议。', status: 'runtime', floor: 4,
            refs: [
              { id: 'p_linlan', name: '林岚', type: 'Person', kind: 'Actor' },
              { id: 'p_luoyun', name: '洛云', type: 'Person', kind: 'Actor' },
              { id: 'org_chenxi', name: '晨曦商会', type: 'Organization', kind: 'Involves' },
              { id: 'org_iron', name: '潮声铁工社', type: 'Organization', kind: 'Involves' },
            ],
          },
          {
            id: 'ev_3', title: '海峡关税风波', lane: 'SOFT', tick: tickOf(3, 14), when: '2026-06-04 14:00', short: '06-04',
            summary: '远洋公署宣布临时调整海峡通航税率，多家商会联合抗议。', status: 'occurred', floor: 9,
            refs: [
              { id: 'p_shenhe', name: '沈禾', type: 'Person', kind: 'Actor' },
              { id: 'p_luoyun', name: '洛云', type: 'Person', kind: 'Involves' },
              { id: 'org_chenxi', name: '晨曦商会', type: 'Organization', kind: 'Involves' },
              { id: 'org_council', name: '远洋公署', type: 'Organization', kind: 'Actor' },
            ],
          },
          {
            id: 'ev_4', title: '白雾暗礁救援', lane: 'RUNTIME', tick: tickOf(5, 6), when: '2026-06-06 06:00', short: '06-06',
            summary: '林岚率快艇冲入白雾暗礁，救回搁浅的铁工社货轮，两家结盟。', status: 'runtime', floor: 15,
            refs: [
              { id: 'p_linlan', name: '林岚', type: 'Person', kind: 'Actor' },
              { id: 'p_luoyun', name: '洛云', type: 'Person', kind: 'Actor' },
              { id: 'org_chenxi', name: '晨曦商会', type: 'Organization', kind: 'Involves' },
              { id: 'org_iron', name: '潮声铁工社', type: 'Organization', kind: 'Involves' },
            ],
          },
          {
            id: 'ev_5', title: '苍潮联合议会定约', lane: 'HARD', tick: tickOf(8, 10), when: '2026-06-09 10:00', short: '06-09',
            summary: '晨曦商会正式升格为区域核心枢纽，与远洋公署签署自由航道公约。', status: 'pending',
            refs: [
              { id: 'p_linlan', name: '林岚', type: 'Person', kind: 'Actor' },
              { id: 'p_shenhe', name: '沈禾', type: 'Person', kind: 'Actor' },
              { id: 'org_chenxi', name: '晨曦商会', type: 'Organization', kind: 'Actor' },
              { id: 'org_council', name: '远洋公署', type: 'Organization', kind: 'Actor' },
            ],
          },
          {
            id: 'ev_6', title: '北极星远航启程', lane: 'FREE', tick: tickOf(11, 7), when: '2026-06-12 07:00', short: '06-12',
            summary: '首支跨洲联合船队鸣笛起航，开启全新北境航线。', status: 'future',
            refs: [
              { id: 'p_linlan', name: '林岚', type: 'Person', kind: 'Actor' },
              { id: 'org_chenxi', name: '晨曦商会', type: 'Organization', kind: 'Involves' },
            ],
          },
        ];
        const edges = [
          { from: 'ev_1', to: 'ev_2', kind: 'enables', note: '启航后促成密谈' },
          { from: 'ev_2', to: 'ev_3', kind: 'precedes' },
          { from: 'ev_3', to: 'ev_4', kind: 'cause', note: '改道引发险情' },
          { from: 'ev_4', to: 'ev_5', kind: 'cause', note: '救援促成结盟定约' },
          { from: 'ev_5', to: 'ev_6', kind: 'enables', note: '公约开启远航' },
        ];
        return { nodes, edges, nowTick: tickOf(5, 6), arcs: [], origin: { y: 2026, m: 6, d: 1 } };
      }

      function makeSparseOrderGraph() {
        return {
          nodes: [],
          edges: [],
          nowTick: null,
          arcs: [],
          origin: null,
          order: {
            start: 1,
            at: 3,
            scenes: [
              { title: '第一幕：旧钟楼来信', summary: '一封盖着蜡封的来信打破平静。', source: 'pack' },
              { title: '第二幕：雨夜码头会面', summary: '双方在钟声响起前交换情报。', source: 'pack' },
              { title: '第三幕：雾桥对峙', summary: '真相浮出水面。', source: 'pack' },
              { title: '第四幕：黎明钟响', summary: '新秩序建立。', source: 'pack' },
            ],
          },
        };
      }

      function makeHeavyGraph(count = 1800) {
        // Real extreme distribution: 25 ancient events (Year 1 -> 1900) + 1,775 dense modern events (2020-2021)
        // with same-day bursts of 24 events and 6,000+ entity stage manifestations!
        const YEAR_MIN = 365 * 1440;
        const nodes = [];
        const edges = [];
        const ancientCount = Math.min(25, Math.floor(count * 0.05));
        for (let i = 0; i < ancientCount; i++) {
          const year = 1 + Math.round((i / Math.max(1, ancientCount - 1)) * 1899);
          const t = (year - 2020) * YEAR_MIN;
          nodes.push({
            id: 'anc_' + i,
            title: '古史纪事_' + year + '年',
            lane: i % 6 === 0 ? 'HARD' : 'SOFT',
            tick: t,
            when: String(year).padStart(4, '0') + '-01-01 08:00',
            short: year + '年',
            summary: '跨越千年的古史脉络节点 ' + i,
            status: 'occurred',
            refs: [
              { id: 'ho_0', name: '远洋古议会', type: 'Organization', kind: 'Actor' },
              { id: 'hp_0', name: '林岚', type: 'Person', kind: 'Involves' },
            ],
          });
          if (i > 0) edges.push({ from: 'anc_' + (i - 1), to: 'anc_' + i, kind: 'precedes' });
        }
        const modernCount = count - ancientCount;
        const modernBase = 0;
        for (let i = 0; i < modernCount; i++) {
          // Put a dense 24-event burst right at the middle (nowTick) to stress Top-3 flare anti-bloom!
          const burstDay = i >= 850 && i < 874 ? 280 : Math.floor(i / 3);
          const t = modernBase + burstDay * 1440 + (i % 6) * 120;
          const lane = i % 18 === 0 ? 'HARD' : i % 5 === 0 ? 'SOFT' : i % 3 === 0 ? 'RUNTIME' : 'FREE';
          const month = (Math.floor(burstDay / 30) % 12) + 1;
          const day = (burstDay % 28) + 1;
          const year = 2020 + Math.floor(burstDay / 365);
          const dateLabel = year + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');
          nodes.push({
            id: 'hv_' + i,
            title: i >= 850 && i < 874 ? '星港决战高峰_' + (i - 849) : '现代主线节点_' + i,
            lane,
            tick: t,
            when: dateLabel + ' 10:00',
            short: dateLabel,
            summary: '高密度现代主线事件摘要 ' + i,
            status: i < 862 ? 'occurred' : 'future',
            refs: [
              { id: 'hp_' + (i % 20), name: i % 20 === 0 ? '林岚' : '测试角色' + (i % 20), type: 'Person', kind: 'Actor' },
              { id: 'hp_' + ((i + 5) % 20), name: '测试角色' + ((i + 5) % 20), type: 'Person', kind: 'Involves' },
              { id: 'ho_' + (i % 6), name: i % 6 === 0 ? '远洋古议会' : '测试组织' + (i % 6), type: 'Organization', kind: 'Involves' },
              { id: 'ho_' + ((i + 2) % 6), name: '测试组织' + ((i + 2) % 6), type: 'Organization', kind: 'Involves' },
            ],
          });
          if (i > 0 && i % 2 === 0) edges.push({ from: 'hv_' + (i - 1), to: 'hv_' + i, kind: 'cause' });
        }
        return {
          nodes,
          edges,
          nowTick: modernBase + 280 * 1440 + 240,
          arcs: [],
          origin: { y: 2020, m: 1, d: 1 },
        };
      }

      const ORG_SCALES = new Map([
        ['org_chenxi', [
          { tick: tickOf(0, 8), scaleWeight: 22, tier: 'local', dissolved: false },
          { tick: tickOf(5, 6), scaleWeight: 54, tier: 'regional', dissolved: false },
          { tick: tickOf(11, 7), scaleWeight: 86, tier: 'continental', dissolved: false },
        ]],
        ['org_iron', [
          { tick: tickOf(0, 8), scaleWeight: 32, tier: 'local', dissolved: false },
          { tick: tickOf(8, 10), scaleWeight: 50, tier: 'regional', dissolved: false },
        ]],
        ['org_council', [
          { tick: tickOf(0, 8), scaleWeight: 78, tier: 'continental', dissolved: false },
          { tick: tickOf(11, 7), scaleWeight: 74, tier: 'continental', dissolved: false },
        ]],
      ]);

      function makeEntityTimeline(entityId, entityKind) {
        const isOrg = entityKind === 'organization';
        const milestones = [
          { id: 'ms_1', tick: tickOf(0, 8), label: '星港启航典礼', when: '2026-06-01 08:00', phase: 'past', kinds: ['event'] },
          { id: 'ms_2', tick: tickOf(3, 14), label: '海峡关税风波', when: '2026-06-04 14:00', phase: 'past', kinds: ['event'] },
          { id: 'ms_3', tick: tickOf(5, 6), label: '白雾暗礁救援', when: '2026-06-06 06:00', phase: 'now', kinds: ['event'] },
          { id: 'ms_4', tick: tickOf(8, 10), label: '苍潮联合议会定约', when: '2026-06-09 10:00', phase: 'future', kinds: ['event'] },
        ];
        return {
          entityId,
          entityKind,
          entityName: entityId === 'org_chenxi' ? '晨曦商会' : entityId === 'p_linlan' ? '林岚' : entityId,
          milestones,
          nowTick: tickOf(5, 6),
          getSnapshot: (tick) => ({
            tick,
            when: tick <= tickOf(1) ? '2026-06-01 08:00' : tick <= tickOf(4) ? '2026-06-04 14:00' : tick <= tickOf(6) ? '2026-06-06 06:00' : '2026-06-09 10:00',
            facts: [
              { predicate: 'status', label: '当前状态', value: tick >= tickOf(8) ? '航道公约核心签字方' : tick >= tickOf(5) ? '与铁工社正式结盟' : '东港起步筹建期' },
            ],
            events: [
              { id: 'ev_sync', title: tick >= tickOf(8) ? '苍潮联合议会定约' : tick >= tickOf(5) ? '白雾暗礁救援' : '星港启航典礼', when: '阶段节点', role: '核心参与' },
            ],
            ...(isOrg ? {
              scale: {
                tier: tick >= tickOf(8) ? 'continental' : tick >= tickOf(5) ? 'regional' : 'local',
                scaleWeight: tick >= tickOf(8) ? 86 : tick >= tickOf(5) ? 54 : 22,
                dissolved: false,
                source: 'auto',
              },
              leader: { id: 'p_linlan', name: '林岚' },
              members: [{ id: 'p_linlan', name: '林岚' }, { id: 'p_shenhe', name: '沈禾' }],
            } : {
              nature: ['沉着果决', '熟悉星港暗礁航道'],
            }),
          }),
        };
      }

      let activeMode = 'story';
      let savedPrefs = {};
      let loaderPromise = null;
      let panel = null;

      registerWorkspaceNav({
        onSwitch: () => {},
        isEnabled: () => true,
      });

      function buildPanel(initialPrefs = {}) {
        if (panel) panel.destroy();
        savedPrefs = { ...initialPrefs };
        panel = new GraphPanel(
          () => {
            if (activeMode === 'sparse') {
              const sg = makeSparseOrderGraph();
              return { pack: sg, current: null, spoilers: true };
            }
            if (activeMode === 'heavy') {
              const hg = makeHeavyGraph(1800);
              return { pack: hg, current: hg, spoilers: true };
            }
            const g = makeStoryGraph();
            return { pack: g, current: g, spoilers: true };
          },
          () => {},
        );
        panel.setHeaderAddon((slot) => mountWorkspaceNav(slot, 'graph'));
        panel.configureView(savedPrefs, (patch) => {
          savedPrefs = { ...savedPrefs, ...patch };
        });
        panel.getEntityTimeline = (req) => makeEntityTimeline(req.entityId, req.entityKind);
        panel.getSpacetimeOrgScales = (orgIds, ticks) => {
          const out = new Map();
          for (const id of orgIds) {
            if (ORG_SCALES.has(id)) {
              out.set(id, ORG_SCALES.get(id));
            } else {
              out.set(id, ticks.map((tk, idx) => ({ tick: tk, scaleWeight: 20 + idx * 6, tier: idx > 6 ? 'regional' : 'local', dissolved: false })));
            }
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

      window.__M25 = {
        init(mode = 'story', prefs = {}) {
          activeMode = mode;
          loaderPromise = null;
          buildPanel(prefs);
        },
        setTheme(theme) {
          document.documentElement.dataset.ceTheme = theme;
          document.documentElement.dataset.theme = theme;
          document.body.dataset.ceTheme = theme;
        },
        getSavedPrefs() {
          return { ...savedPrefs };
        },
        getStats() {
          const sh = document.querySelector('.st3d-shell');
          return sh && typeof sh.__st3dStats === 'function' ? sh.__st3dStats() : null;
        },
      };
    `,
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  write: false,
}).outputFiles[0].text;

const INDEX_HTML = `<!doctype html>
<html lang="zh-CN" data-ce-theme="dark" data-theme="dark">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>WorldLoom M25 E2E</title>
  <link rel="stylesheet" href="/style.css" />
  <style>
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: #0f1320; color: #eef2ff; font-family: system-ui, "Microsoft YaHei", sans-serif; }
    html[data-ce-theme="light"], html[data-ce-theme="light"] body { background: #f4f6fa; color: #181c26; }
  </style>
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

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(String(err)));

  await page.goto(baseUrl, { waitUntil: 'networkidle' });

  // 1. Verify persisted spacetime3d=true causes ZERO network fetch of /spacetime-3d.mjs while on Overview!
  await page.evaluate(() => window.__M25.init('story', { spacetime3d: true }));
  await page.waitForSelector('#canon-graph-panel');
  await page.waitForTimeout(150);
  assert.equal(spacetime3dRequests, 0, 'spacetime-3d.mjs must NOT be fetched before entering Causal Graph tab');

  // 2. Click Causal Graph tab -> restores persisted 3D Spacetime & lazily fetches /spacetime-3d.mjs ONCE!
  await page.click('#canon-graph-panel [data-act="map"]');
  await page.waitForSelector('.st3d-gl-canvas', { timeout: 10000 });
  await page.waitForTimeout(350);
  assert.equal(spacetime3dRequests, 1, 'spacetime-3d.mjs should be lazily fetched once');

  const statsStory = await page.evaluate(() => window.__M25.getStats());
  assert.ok(statsStory && statsStory.webglAvailable && !statsStory.contextLost, 'WebGL stats must be active');
  assert.ok(statsStory.renderCount >= 1, '3D renderer must have painted at least 1 frame');
  assert.ok(statsStory.drawCalls > 0 && statsStory.drawCalls <= 15, `Draw calls must be <= 15 (got ${statsStory.drawCalls})`);

  // Verify 2D Disc canvas painted non-empty pixels
  const discNonEmpty = await page.evaluate(() => {
    const c = document.querySelector('.st3d-disc-canvas');
    if (!c || c.width === 0 || c.height === 0) return false;
    const ctx = c.getContext('2d');
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    let nonZero = 0;
    for (let i = 3; i < data.length; i += 64) if (data[i] > 20) nonZero++;
    return nonZero > 20;
  });
  assert.equal(discNonEmpty, true, '2D optical cross-section disc must render visible pixels');

  // Shot 1: 1440 Dark (Default Deep Cosmic Canvas)
  if (SHOTS_DIR) {
    await page.screenshot({ path: resolve(SHOTS_DIR, '1440-dark.png') });
  }

  // 3. Test Axial Align toggle
  await page.click('[data-st3d-act="axial"]');
  await page.waitForTimeout(350);
  const camBadgeAxial = await page.textContent('[data-st3d-cam]');
  assert.ok(camBadgeAxial && camBadgeAxial.includes('轴向'), `Expected axial badge, got: ${camBadgeAxial}`);
  await page.click('[data-st3d-act="axial"]');
  await page.waitForTimeout(250);

  // 4. Test Entity Selection -> M24 EntityTimelineCard mount + bidirectional time-point sync!
  await page.click('.st3d-pill[data-st3d-entity="org_chenxi"]');
  await page.waitForSelector('.st3d-ent-card-slot .etc-card', { timeout: 5000 });
  await page.waitForTimeout(280);
  const sliderBefore = Number(await page.inputValue('.st3d-slider'));
  // Click first milestone pill inside M24 EntityTimelineCard -> must glide 3D slider to earliest tick!
  const firstMs = page.locator('.st3d-ent-card-slot .etc-pill').first();
  if (await firstMs.count()) {
    await firstMs.click();
    await page.waitForTimeout(220);
    const sliderAfter = Number(await page.inputValue('.st3d-slider'));
    assert.notEqual(sliderAfter, sliderBefore, 'Clicking M24 milestone must bidirectionally move 3D slice slider');
  }

  // Shot 4: 1440 Dark with Entity Selected + M24 Timeline Card
  if (SHOTS_DIR) {
    await page.screenshot({ path: resolve(SHOTS_DIR, '1440-entity-selected.png') });
  }

  // Clear entity selection back to section overview
  await page.click('[data-st3d-act="clear-entity"]');
  await page.waitForTimeout(180);

  // 5. Shot 2: 1440 Light Theme (outer UI Light, inner 3D deep cosmic default)
  await page.evaluate(() => window.__M25.setTheme('light'));
  await page.waitForTimeout(260);
  if (SHOTS_DIR) {
    await page.screenshot({ path: resolve(SHOTS_DIR, '1440-light.png') });
  }

  // 6. Shot 3: 1440 Light Theme + Daylight 3D Canvas Toggle
  await page.click('[data-st3d-act="theme"]');
  await page.waitForTimeout(300);
  const canvasTheme = await page.getAttribute('.st3d-stage', 'data-canvas-theme');
  assert.equal(canvasTheme, 'daylight', 'Canvas theme must switch to daylight');
  if (SHOTS_DIR) {
    await page.screenshot({ path: resolve(SHOTS_DIR, '1440-daylight-canvas.png') });
  }
  // Toggle back to deep cosmic for dark narrow shots
  await page.click('[data-st3d-act="theme"]');
  await page.evaluate(() => window.__M25.setTheme('dark'));
  await page.waitForTimeout(200);

  // 7. Shot 5: 768x900 Tablet Dark
  await page.setViewportSize({ width: 768, height: 900 });
  await page.waitForTimeout(300);
  if (SHOTS_DIR) {
    await page.screenshot({ path: resolve(SHOTS_DIR, '768-dark.png') });
  }

  // 8. Shot 6: 390x844 Phone Dark
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  if (SHOTS_DIR) {
    await page.screenshot({ path: resolve(SHOTS_DIR, '390-dark.png') });
  }

  // 9. Shot 7: 320x700 Ultra-narrow Phone Light
  await page.evaluate(() => window.__M25.setTheme('light'));
  await page.setViewportSize({ width: 320, height: 700 });
  await page.waitForTimeout(300);
  if (SHOTS_DIR) {
    await page.screenshot({ path: resolve(SHOTS_DIR, '320-light.png') });
  }

  // Restore 1440 dark for persistence, stress & edge-case checks
  await page.evaluate(() => window.__M25.setTheme('dark'));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(200);

  // 9.5 Full Switch Persistence + Tab-Switch Retention + Reload Persistence E2E
  await page.click('[data-st3d-opt="autoAxisAlign"]');
  await page.click('[data-st3d-opt="followSlice"]');
  await page.click('[data-st3d-act="theme"]'); // -> daylight
  await page.click('[data-st3d-act="toggle-disc"]'); // -> collapsed
  await page.click('.cn-played-only-input'); // -> playedOnly=true
  await page.waitForSelector('.st3d-gl-canvas', { timeout: 5000 });
  await page.waitForTimeout(160);
  // Adjust time slider & soft-focus slider
  await page.evaluate(() => {
    const sl = document.querySelector('.st3d-slider');
    if (sl) { sl.value = '260'; sl.dispatchEvent(new Event('input', { bubbles: true })); }
    const sp = document.querySelector('.st3d-span-slider');
    if (sp) { sp.value = '68'; sp.dispatchEvent(new Event('input', { bubbles: true })); }
  });
  await page.waitForTimeout(120);
  const sliderPreSwitch = Number(await page.inputValue('.st3d-slider'));
  const spanPreSwitch = Number(await page.inputValue('.st3d-span-slider'));

  // Switch to Overview tab and back to Causal Graph -> ALL switches + sliders must survive!
  await page.click('#canon-graph-panel [data-act="overview"]');
  await page.waitForTimeout(100);
  await page.click('#canon-graph-panel [data-act="map"]');
  await page.waitForSelector('.st3d-gl-canvas', { timeout: 5000 });
  await page.waitForTimeout(220);

  assert.equal(await page.isChecked('[data-st3d-opt="autoAxisAlign"]'), false, 'autoAxisAlign must survive tab switch');
  assert.equal(await page.isChecked('[data-st3d-opt="followSlice"]'), false, 'followSlice must survive tab switch');
  assert.equal(await page.getAttribute('.st3d-stage', 'data-canvas-theme'), 'daylight', 'canvasTheme must survive tab switch');
  assert.equal(await page.isVisible('.st3d-side'), false, 'discCollapsed must survive tab switch');
  assert.equal(await page.isChecked('.cn-played-only-input'), true, 'playedOnly must survive tab switch');
  assert.ok(Math.abs(Number(await page.inputValue('.st3d-slider')) - sliderPreSwitch) <= 8, 'slice position must survive tab switch');
  assert.equal(Number(await page.inputValue('.st3d-span-slider')), spanPreSwitch, 'soft-focus slider must survive tab switch');

  // Simulate full browser reload restoring savedPrefs -> ALL 5 persisted settings must restore!
  const savedBeforeReload = await page.evaluate(() => window.__M25.getSavedPrefs());
  assert.equal(savedBeforeReload.st3dAutoAxial, false);
  assert.equal(savedBeforeReload.st3dFollowSlice, false);
  assert.equal(savedBeforeReload.st3dCanvasTheme, 'daylight');
  assert.equal(savedBeforeReload.st3dDiscCollapsed, true);
  assert.equal(savedBeforeReload.playedOnly, true);

  await page.evaluate((prefs) => window.__M25.init('story', prefs), savedBeforeReload);
  await page.click('#canon-graph-panel [data-act="map"]');
  await page.waitForSelector('.st3d-gl-canvas', { timeout: 5000 });
  await page.waitForTimeout(220);
  assert.equal(await page.isChecked('[data-st3d-opt="autoAxisAlign"]'), false, 'autoAxisAlign must persist across reload');
  assert.equal(await page.isChecked('[data-st3d-opt="followSlice"]'), false, 'followSlice must persist across reload');
  assert.equal(await page.getAttribute('.st3d-stage', 'data-canvas-theme'), 'daylight', 'canvasTheme must persist across reload');
  assert.equal(await page.isVisible('.st3d-side'), false, 'discCollapsed must persist across reload');
  assert.equal(await page.isChecked('.cn-played-only-input'), true, 'playedOnly must persist across reload');

  // Reset to clean defaults for churn test
  await page.evaluate(() => window.__M25.init('story', { spacetime3d: true }));
  await page.click('#canon-graph-panel [data-act="map"]');
  await page.waitForSelector('.st3d-gl-canvas', { timeout: 5000 });
  await page.waitForTimeout(160);

  // 10. 10 consecutive tab switches -> 0 WebGL errors / context leaks
  for (let i = 0; i < 5; i++) {
    await page.click('#canon-graph-panel [data-act="web"]');
    await page.waitForTimeout(40);
    await page.click('#canon-graph-panel [data-act="spacetime3d"]');
    await page.waitForSelector('.st3d-gl-canvas', { timeout: 5000 });
    await page.waitForTimeout(40);
    await page.click('#canon-graph-panel [data-act="overview"]');
    await page.waitForTimeout(40);
    await page.click('#canon-graph-panel [data-act="map"]');
    await page.waitForSelector('.st3d-gl-canvas', { timeout: 5000 });
    await page.waitForTimeout(40);
  }
  const statsAfterChurn = await page.evaluate(() => window.__M25.getStats());
  assert.ok(statsAfterChurn && statsAfterChurn.webglAvailable && !statsAfterChurn.contextLost, 'WebGL must remain healthy after 10 tab switches');

  // 11. Simulate webglcontextlost -> fallback card appears & switches cleanly to 2D Network with persisted spacetime3d=false
  await page.evaluate(() => {
    const glCanvas = document.querySelector('.st3d-gl-canvas');
    glCanvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
  });
  await page.waitForSelector('[data-st3d-act="fallback-2d"]', { timeout: 3000 });
  await page.click('[data-st3d-act="fallback-2d"]');
  await page.waitForTimeout(150);
  const prefsAfterFallback = await page.evaluate(() => window.__M25.getSavedPrefs());
  assert.equal(prefsAfterFallback.spacetime3d, false, 'Fallback must persist spacetime3d=false to prevent reload loops');
  assert.equal(await page.locator('.st3d-shell').count(), 0, '3D shell should unmount after switching to 2D');

  // 12. Sparse pure-order card fallback test
  await page.evaluate(() => window.__M25.init('sparse', { spacetime3d: true }));
  await page.click('#canon-graph-panel [data-act="map"]');
  await page.waitForSelector('.st3d-order-badge', { timeout: 5000 });
  const orderText = await page.textContent('.st3d-order-badge');
  assert.ok(orderText && orderText.includes('顺位'), `Expected order badge, got: ${orderText}`);

  // 13. Real Extreme Mega-Card Benchmark: 2,000-year ancient history + 1,775 dense modern events + 6,000+ entity stages
  const heavyStart = Date.now();
  await page.evaluate(() => window.__M25.init('heavy', { spacetime3d: true }));
  await page.click('#canon-graph-panel [data-act="map"]');
  await page.waitForSelector('.st3d-gl-canvas', { timeout: 10000 });
  await page.waitForTimeout(450);
  const heavyMountMs = Date.now() - heavyStart;
  const heavyStats = await page.evaluate(() => window.__M25.getStats());
  assert.ok(heavyStats && heavyStats.eventCount === 1800, `Expected 1800 events, got ${heavyStats?.eventCount}`);
  assert.ok(heavyStats.entityInstanceCount >= 6000, `Expected >= 6000 entity stages, got ${heavyStats?.entityInstanceCount}`);
  assert.ok(heavyStats.drawCalls <= 15, `1800-event drawCalls must be <= 15 (got ${heavyStats.drawCalls})`);

  // Verify adaptive mega-card windowHalfSpan slider initialized tightly (~0.014, NOT 0.14!)
  const megaSpanSliderVal = Number(await page.inputValue('.st3d-span-slider'));
  assert.ok(megaSpanSliderVal <= 28, `Expected tight adaptive mega-card focus slider <= 28, got ${megaSpanSliderVal}`);

  // Shot 8: 1440 Dark Mega-Card Local Cruise View (right inside the 24-event burst at nowTick — 0 candy bar, 0 white nuclear bloom!)
  if (SHOTS_DIR) {
    await page.screenshot({ path: resolve(SHOTS_DIR, '1440-mega-local.png') });
  }

  // Shot 9: 1440 Dark Mega-Card Entity Selected (full-conduit cross-time trace across 6,000+ instances + M24 card)
  const megaPill = page.locator('.st3d-pill[data-st3d-entity="hp_0"]');
  if (await megaPill.count()) {
    await megaPill.click();
    await page.waitForTimeout(350);
  }
  if (SHOTS_DIR) {
    await page.screenshot({ path: resolve(SHOTS_DIR, '1440-mega-entity.png') });
  }
  await page.click('[data-st3d-act="clear-entity"]');
  await page.waitForTimeout(200);

  // Shot 10a: 1440 Dark Mega-Card Close-Up (zoom ~ 3.1x oblique — huge longitudinal spacing, lit 3D spheres & diamonds, NO axial hijack!)
  const glBox = await page.locator('.st3d-gl-canvas').boundingBox();
  if (glBox) {
    await page.mouse.move(glBox.x + glBox.width * 0.5, glBox.y + glBox.height * 0.5);
    for (let w = 0; w < 6; w++) {
      await page.mouse.wheel(0, -130);
      await page.waitForTimeout(24);
    }
    await page.mouse.move(glBox.x + 12, glBox.y + 12);
    await page.waitForTimeout(450);
    const closeBadge = (await page.textContent('[data-st3d-cam]')) || '';
    const closeZoomMatch = /([0-9.]+)×/.exec(closeBadge);
    const closeZoom = closeZoomMatch ? Number(closeZoomMatch[1]) : 0;
    assert.ok(closeZoom >= 2.8 && closeZoom <= 4.19, `Expected close-up zoom in [2.8, 4.19], got "${closeBadge}"`);
    assert.ok(closeBadge.includes('自由斜视'), `Close-up at ${closeZoom}× must remain free oblique (auto-axial threshold is 4.2×), got "${closeBadge}"`);
    const closeStats = await page.evaluate(() => window.__M25.getStats());
    assert.equal(closeStats.clippedOutEventCount, 0, 'Oblique close-up must NOT clip events');
    assert.equal(closeStats.visibleEventCount, 1800, 'Oblique close-up must keep all 1800 events active');
  }
  if (SHOTS_DIR) {
    await page.screenshot({ path: resolve(SHOTS_DIR, '1440-mega-closeup.png') });
  }

  // Shot 10b: 1440 Dark Mega-Card Auto-Axial Clean Optical Cross-Section (zoom >= 4.5x -> pure slice, 0 out-of-range clutter!)
  if (glBox) {
    await page.mouse.move(glBox.x + glBox.width * 0.5, glBox.y + glBox.height * 0.5);
    for (let w = 0; w < 4; w++) {
      await page.mouse.wheel(0, -130);
      await page.waitForTimeout(24);
    }
    await page.mouse.move(glBox.x + 12, glBox.y + 12);
    // Allow damped axialBlend to reach 1.0 cleanly
    await page.waitForTimeout(750);
    const axialBadge = (await page.textContent('[data-st3d-cam]')) || '';
    const axialZoomMatch = /([0-9.]+)×/.exec(axialBadge);
    const axialZoom = axialZoomMatch ? Number(axialZoomMatch[1]) : 0;
    assert.ok(axialZoom >= 4.5, `Expected auto-axial zoom >= 4.5×, got "${axialBadge}"`);
    assert.ok(axialBadge.includes('自动端平'), `Expected auto-axial badge at ${axialZoom}×, got "${axialBadge}"`);

    const axialStats = await page.evaluate(() => window.__M25.getStats());
    assert.ok(axialStats.axialBlend >= 0.95, `Expected axialBlend >= 0.95, got ${axialStats.axialBlend}`);
    assert.ok(axialStats.clippedOutEventCount >= 1700, `Expected >= 1700 out-of-range events clipped to 0 in axial mode, got ${axialStats.clippedOutEventCount}`);
    assert.ok(axialStats.visibleEventCount >= 1 && axialStats.visibleEventCount <= 80, `Expected clean axial slice [1..80] events, got ${axialStats.visibleEventCount}`);
    assert.ok(axialStats.renderedPersonCount <= 24, `Expected anti-grape person cap <= 24, got ${axialStats.renderedPersonCount}`);
    assert.ok(axialStats.renderedOrgCount <= 12, `Expected anti-grape org cap <= 12, got ${axialStats.renderedOrgCount}`);
  }
  if (SHOTS_DIR) {
    await page.screenshot({ path: resolve(SHOTS_DIR, '1440-mega-axial-clean.png') });
  }

  // Shot 10c: 1440 Dark Mega-Card Full 280-Unit Cosmic Panorama (exit axial -> verify 1,800 events restored + entire 25x river framed!)
  if (glBox) {
    await page.mouse.move(glBox.x + glBox.width * 0.5, glBox.y + glBox.height * 0.5);
    for (let w = 0; w < 28; w++) {
      await page.mouse.wheel(0, 145);
      await page.waitForTimeout(18);
    }
    await page.mouse.move(glBox.x + 12, glBox.y + 12);
    await page.waitForTimeout(750);
    const wideBadge = (await page.textContent('[data-st3d-cam]')) || '';
    const wideZoomMatch = /([0-9.]+)×/.exec(wideBadge);
    const wideZoom = wideZoomMatch ? Number(wideZoomMatch[1]) : 99;
    assert.ok(wideZoom > 0 && wideZoom <= 0.06, `Expected ultra-wide 280-unit panorama zoom in (0, 0.06], got "${wideBadge}"`);
    assert.ok(!wideBadge.includes('0.0×'), `Badge must show 2 decimals below 0.2× instead of 0.0×, got "${wideBadge}"`);
    const wideStats = await page.evaluate(() => window.__M25.getStats());
    assert.ok(wideStats.axialBlend <= 0.05, `Expected axialBlend <= 0.05 after exiting axial, got ${wideStats.axialBlend}`);
    assert.equal(wideStats.clippedOutEventCount, 0, 'Exiting axial must smoothly restore all clipped events');
    assert.equal(wideStats.visibleEventCount, 1800, 'Exiting axial must restore all 1,800 events');
  }
  if (SHOTS_DIR) {
    await page.screenshot({ path: resolve(SHOTS_DIR, '1440-mega-overview.png') });
  }

  assert.equal(consoleErrors.length, 0, `Unexpected console errors: ${consoleErrors.join(' | ')}`);
  assert.equal(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join(' | ')}`);

  console.log(JSON.stringify({
    ok: true,
    spacetime3dRequests,
    storyStats: statsStory,
    heavyStats,
    heavyMountMs,
    shotsDir: SHOTS_DIR || null,
  }, null, 2));
} finally {
  await browser.close();
  server.close();
}
