// Offline Playwright E2E + dark/light + desktop (1440x900) & narrow mobile (390x844) visual verification for M28.8:
//   - Slim extension drawer (`#canon-engine-settings`) with prominent `打开设置中心（宽屏版）` & `世界线工作台`,
//     quick `扮演倾向` select, and collapsed-by-default foldout `<details class="canon-drawer-full">`.
//   - Workspace top bar -> `更多 ▾` -> `设置` (desktop) and `<select class="ce-ws-select">` -> `设置` (mobile)
//     opens Top Layer `#ce-settings-panel` with single clean scroll (zero double scrollbar, zero overflow).
//   - Bidirectional sync between `#ce-settings-panel` and `#canon-engine-settings` (including clearing EXT_LIVING_KEY).
//
// 100% offline: ephemeral 127.0.0.1 loopback server using real `style.css` and real TS source bundled in-memory via esbuild.
// Writes ZERO files unless `M288_SHOT_DIR` is set in the environment.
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
const SHOTS_DIR = process.env.M288_SHOT_DIR ? resolve(process.env.M288_SHOT_DIR) : '';
if (SHOTS_DIR) mkdirSync(SHOTS_DIR, { recursive: true });

const STYLE_CSS = readFileSync(resolve(PLUGIN_ROOT, 'style.css'), 'utf8');

const harnessBuild = await build({
  stdin: {
    contents: String.raw`
      import { setLang } from './src/core';
      import { ST_DEFAULTS } from './src/hosts/sillytavern/settings';
      import { EXT_LIVING_KEY, LIVING_IMPULSE_TEMPLATES } from './src/hosts/sillytavern/living-impulse';
      import { writeLivingPromptSync } from './src/hosts/sillytavern/st';
      import { mountWorkspaceNav } from './src/hosts/sillytavern/workspace-nav';
      import { closeSettingsPanel, mountUi, openSettingsPanel } from './src/hosts/sillytavern/ui';

      setLang('zh');

      const settings = {
        ...structuredClone(ST_DEFAULTS),
        taskProfileId: 'profile-1',
        livingMode: 'compliant',
      };
      const extPrompts = {};

      window.SillyTavern = {
        getContext: () => ({
          extension_prompt_types: { IN_PROMPT: 0, IN_CHAT: 1, BEFORE_PROMPT: 2, NONE: -1 },
          extension_prompt_roles: { SYSTEM: 0, USER: 1, ASSISTANT: 2 },
          extensionSettings: { canonEngine: settings },
          chat: [],
          characters: [],
          saveSettingsDebounced: () => {},
          setExtensionPrompt: (k, v) => { extPrompts[k] = v; },
          ConnectionManagerRequestService: {
            getSupportedProfiles: () => [{ id: 'profile-1', name: 'DeepSeek-V3', model: 'deepseek-chat' }],
          },
        }),
      };

      const campaign = {
        enabled: true,
        packVersion: '2.1.0',
        packHash: 'e2e-pack-hash',
        recoveryState: { status: 'ok' },
        uiPreferences: { spoilers: false },
        binding: { originDate: null },
      };

      const engineStub = {
        settings: { ...settings },
        status: { phase: 'idle', message: '已就绪', canCancel: false },
        copilot: { phase: 'idle' },
        campaign: () => campaign,
        packInfo: () => ({ title: '星环测试世界线' }),
        packMissing: () => false,
        packOutdated: () => false,
        isBusy: () => false,
        stuck: () => false,
        pacing: () => 'episodic',
        livingWorldMode: () => 'auto',
        hardAnchorPolicy: () => settings.hardAnchorPolicy,
        nsfwMode: () => false,
        pendingLeap: () => null,
        storyNow: () => 480,
        onChange: () => {},
      };

      const hostStub = {
        chatId: () => 'e2e-m288-chat',
        isGroup: () => false,
        getCampaign: () => campaign,
        readTranscript: () => [],
        sceneTracker: null,
      };

      mountUi(engineStub, hostStub, () => settings, () => null);

      // Mount a realistic workspace header bar simulating the Worldline Workspace top nav
      const wsHeaderSlot = document.getElementById('mock-workspace-slot');
      mountWorkspaceNav(wsHeaderSlot, 'graph');

      window.__M288__ = {
        setTheme(theme) {
          document.documentElement.setAttribute('data-ce-theme', theme);
        },
        seedLivingPrompt() {
          writeLivingPromptSync(LIVING_IMPULSE_TEMPLATES.daily);
          return extPrompts[EXT_LIVING_KEY] || '';
        },
        getLivingPrompt() {
          return extPrompts[EXT_LIVING_KEY] ?? '';
        },
        getSettings() {
          return { livingMode: settings.livingMode, hardAnchorPolicy: settings.hardAnchorPolicy };
        },
        openPanel() {
          openSettingsPanel();
        },
        closePanel() {
          closeSettingsPanel();
        },
      };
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
  <title>M28.8 Unified Settings E2E</title>
  <link rel="stylesheet" href="/style.css">
  <style>
    html, body { margin: 0; padding: 14px; background: #101116; color: #f4f5fa; font-family: system-ui, "Microsoft YaHei", sans-serif; box-sizing: border-box; }
    html[data-ce-theme="light"], html[data-ce-theme="light"] body { background: #f4f6fa; color: #181c26; }
    .mock-ws-bar { display: flex; align-items: center; justify-content: space-between; gap: 10px; max-width: 1120px; margin: 0 auto 14px; padding: 10px 14px; border-radius: 12px; border: 1px solid #353947; background: #181a22; }
    html[data-ce-theme="light"] .mock-ws-bar { border-color: #d3dae6; background: #ffffff; }
    #extensions_settings2 { max-width: 390px; margin: 0 auto; }
    #canon-engine-settings .inline-drawer-header { padding: 8px 10px; font-weight: 700; border-bottom: 1px solid #353947; }
    html[data-ce-theme="light"] #canon-engine-settings .inline-drawer-header { border-color: #d3dae6; }
  </style>
</head>
<body>
  <header class="mock-ws-bar">
    <b>世界线工作台</b>
    <div id="mock-workspace-slot" class="ce-ws-slot"></div>
  </header>
  <div id="extensions_settings2"></div>
  <form id="send_form"></form>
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
const baseUrl = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({ headless: true });
const pageErrors = [];
const consoleErrors = [];

try {
  // 1. Desktop 1440x900
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });

  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForSelector('#canon-engine-settings .canon-drawer-quick');

  // Verify slim drawer: collapsed by default, prominent buttons + quick livingMode visible
  const drawerCheck = await page.evaluate(() => {
    const drawer = document.getElementById('canon-engine-settings');
    const fold = drawer.querySelector('details.canon-drawer-full');
    const quickCard = drawer.querySelector('.canon-drawer-quick');
    const rect = drawer.getBoundingClientRect();
    return {
      foldOpen: fold.open,
      hasOpenSettingsBtn: Boolean(quickCard.querySelector('[data-act="open-settings-panel"]')),
      hasWorkspaceBtn: Boolean(quickCard.querySelector('[data-act="open-workspace"]')),
      quickLivingVal: quickCard.querySelector('[data-living-quick="1"]')?.value,
      drawerHeight: Math.round(rect.height),
      noHorizOverflow: drawer.scrollWidth <= drawer.clientWidth + 2,
    };
  });
  assert.equal(drawerCheck.foldOpen, false, 'drawer foldout must start collapsed');
  assert.equal(drawerCheck.hasOpenSettingsBtn, true);
  assert.equal(drawerCheck.hasWorkspaceBtn, true);
  assert.equal(drawerCheck.quickLivingVal, 'compliant');
  assert.equal(drawerCheck.noHorizOverflow, true);
  assert.ok(drawerCheck.drawerHeight < 420, `expected slim collapsed drawer < 420px, got ${drawerCheck.drawerHeight}px`);

  if (SHOTS_DIR) {
    await page.screenshot({ path: resolve(SHOTS_DIR, '01-slim-drawer-1440-dark.png') });
  }

  // Open #ce-settings-panel from Workspace top bar -> 更多 ▾ -> 设置
  await page.click('#mock-workspace-slot [data-ws-more]');
  await page.waitForSelector('#mock-workspace-slot .ce-ws-more-item[data-ws-target="settings"]:not([hidden])');
  await page.click('#mock-workspace-slot .ce-ws-more-item[data-ws-target="settings"]');
  await page.waitForSelector('dialog#ce-settings-panel[open]');

  // Inspect layout: zero overflow, single clean scrollbar, guide row aligned inline, initial focus NOT on top-bar nav button!
  const panelCheck = await page.evaluate(() => {
    const dlg = document.getElementById('ce-settings-panel');
    const scroll = dlg.querySelector('.sp-scroll');
    const livingSel = dlg.querySelector('[data-set="livingMode"]');
    const guideBtn = dlg.querySelector('[data-act="guide"]');
    const guideLabel = dlg.querySelector('.canon-guide-check');
    const rect = dlg.getBoundingClientRect();
    const livingRect = livingSel ? livingSel.getBoundingClientRect() : null;
    const guideBtnRect = guideBtn ? guideBtn.getBoundingClientRect() : null;
    const guideLabelRect = guideLabel ? guideLabel.getBoundingClientRect() : null;
    const activeEl = document.activeElement;
    return {
      fitsViewport: rect.left >= 0 && rect.top >= 0 && rect.right <= window.innerWidth + 1 && rect.bottom <= window.innerHeight + 1,
      dlgNoOuterScroll: dlg.scrollHeight <= dlg.clientHeight + 2 && dlg.scrollWidth <= dlg.clientWidth + 2,
      scrollNoHorizOverflow: scroll.scrollWidth <= scroll.clientWidth + 2,
      livingVisible: Boolean(livingRect && livingRect.height > 10 && livingRect.width > 60),
      livingVal: livingSel?.value,
      guideBtnWidth: guideBtnRect ? Math.round(guideBtnRect.width) : 0,
      guideSameRow: Boolean(guideBtnRect && guideLabelRect && Math.abs(guideBtnRect.top - guideLabelRect.top) < 16),
      guideLabelHeight: guideLabelRect ? Math.round(guideLabelRect.height) : 0,
      focusOnScrollHost: activeEl === scroll,
      focusNotOnWsNav: !(activeEl && activeEl.closest && activeEl.closest('.ce-ws-nav')),
    };
  });
  assert.equal(panelCheck.fitsViewport, true, 'settings panel must fit 1440x900 viewport');
  assert.equal(panelCheck.dlgNoOuterScroll, true, 'dialog must not have an outer double scrollbar');
  assert.equal(panelCheck.scrollNoHorizOverflow, true, 'settings scroll area must have 0 horizontal overflow');
  assert.equal(panelCheck.livingVisible, true, 'livingMode dropdown must be visible on panel open');
  assert.equal(panelCheck.livingVal, 'compliant');
  assert.ok(panelCheck.guideBtnWidth > 40 && panelCheck.guideBtnWidth < 220, `guide button must stay compact, got ${panelCheck.guideBtnWidth}px`);
  assert.equal(panelCheck.guideSameRow, true, 'guide button and guideOff checkbox must stay aligned on the same row');
  assert.ok(panelCheck.guideLabelHeight > 12 && panelCheck.guideLabelHeight < 36, `guideOff checkbox+text must stay single-line on desktop, got ${panelCheck.guideLabelHeight}px`);
  assert.equal(panelCheck.focusOnScrollHost, true, 'initial focus must land cleanly on .sp-scroll');
  assert.equal(panelCheck.focusNotOnWsNav, true, 'initial focus must NOT jump onto top-bar workspace nav buttons');

  // Toggle livingMode -> 'natural' inside #ce-settings-panel & verify instant sync to drawer!
  await page.selectOption('#ce-settings-panel [data-set="livingMode"]', 'natural');
  const afterNatural = await page.evaluate(() => ({
    settings: window.__M288__.getSettings(),
    panelVal: document.querySelector('#ce-settings-panel [data-set="livingMode"]')?.value,
    drawerQuickVal: document.querySelector('#canon-engine-settings [data-living-quick="1"]')?.value,
    drawerFoldVal: document.querySelector('#canon-engine-settings .canon-drawer-full-inner [data-set="livingMode"]')?.value,
  }));
  assert.equal(afterNatural.settings.livingMode, 'natural');
  assert.equal(afterNatural.panelVal, 'natural');
  assert.equal(afterNatural.drawerQuickVal, 'natural');
  assert.equal(afterNatural.drawerFoldVal, 'natural');

  if (SHOTS_DIR) {
    await page.screenshot({ path: resolve(SHOTS_DIR, '02-settings-panel-1440-dark.png') });
    await page.evaluate(() => window.__M288__.setTheme('light'));
    await page.waitForTimeout(80);
    await page.screenshot({ path: resolve(SHOTS_DIR, '03-settings-panel-1440-light.png') });
    await page.evaluate(() => window.__M288__.setTheme('dark'));
    await page.waitForTimeout(60);
  }

  // Close panel via Escape, test switching livingMode back to 'compliant' in drawer clears EXT_LIVING_KEY, and test button open
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('ce-settings-panel'));
  const clearedCheck = await page.evaluate(() => {
    const seeded = window.__M288__.seedLivingPrompt();
    const sel = document.querySelector('#canon-engine-settings [data-living-quick="1"]');
    sel.value = 'compliant';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    return { seededLen: seeded.length, afterClear: window.__M288__.getLivingPrompt() };
  });
  assert.ok(clearedCheck.seededLen > 0);
  assert.equal(clearedCheck.afterClear, '', 'switching livingMode back to compliant must clear EXT_LIVING_KEY');

  // Click drawer's `打开设置中心（宽屏版）` button -> opens panel with compliant synced
  await page.click('#canon-engine-settings [data-act="open-settings-panel"]');
  await page.waitForSelector('dialog#ce-settings-panel[open]');
  const syncedBackVal = await page.locator('#ce-settings-panel [data-set="livingMode"]').inputValue();
  assert.equal(syncedBackVal, 'compliant');
  await page.click('#ce-settings-panel [data-sp-act="close"]');
  await page.waitForFunction(() => !document.getElementById('ce-settings-panel'));

  // 2. Narrow mobile viewport 390x844: switch via mobile <select class="ce-ws-select"> -> 'settings'
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(80);
  await page.selectOption('#mock-workspace-slot select.ce-ws-select', 'settings');
  await page.waitForSelector('dialog#ce-settings-panel[open]');

  const mobileCheck = await page.evaluate(() => {
    const dlg = document.getElementById('ce-settings-panel');
    const scroll = dlg.querySelector('.sp-scroll');
    const rect = dlg.getBoundingClientRect();
    return {
      fitsViewport: rect.left >= 0 && rect.top >= 0 && rect.right <= window.innerWidth + 1 && rect.bottom <= window.innerHeight + 1,
      dlgNoOuterScroll: dlg.scrollHeight <= dlg.clientHeight + 2 && dlg.scrollWidth <= dlg.clientWidth + 2,
      scrollNoHorizOverflow: scroll.scrollWidth <= scroll.clientWidth + 2,
      mobileSelectVal: dlg.querySelector('.sp-ws-slot select.ce-ws-select')?.value,
    };
  });
  assert.equal(mobileCheck.fitsViewport, true, 'mobile settings panel must fit 390x844 viewport');
  assert.equal(mobileCheck.dlgNoOuterScroll, true, 'mobile dialog must have no outer double scrollbar');
  assert.equal(mobileCheck.scrollNoHorizOverflow, true, 'mobile scroll area must have 0 horizontal overflow');
  assert.equal(mobileCheck.mobileSelectVal, 'settings');

  if (SHOTS_DIR) {
    await page.screenshot({ path: resolve(SHOTS_DIR, '04-settings-panel-390-mobile-dark.png') });
  }

  assert.equal(pageErrors.length, 0, `unexpected page errors: ${pageErrors.join(' | ')}`);
  assert.equal(consoleErrors.length, 0, `unexpected console errors: ${consoleErrors.join(' | ')}`);

  console.log(JSON.stringify({
    ok: true,
    drawerHeight: drawerCheck.drawerHeight,
    desktopFit: panelCheck.fitsViewport && panelCheck.dlgNoOuterScroll && panelCheck.scrollNoHorizOverflow,
    mobileFit: mobileCheck.fitsViewport && mobileCheck.dlgNoOuterScroll && mobileCheck.scrollNoHorizOverflow,
    shotsDir: SHOTS_DIR || null,
  }));
} finally {
  await browser.close();
  server.close();
}
