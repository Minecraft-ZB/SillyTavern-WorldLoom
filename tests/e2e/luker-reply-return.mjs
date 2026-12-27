// The shared lab guard requires a stock, disposable account on non-production loopback ports.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { chromium, bind, packText, waitIdle, mock, send, logs, mainLogs, chat, sleep } from './lib.mjs';
import { testSession, writes, ready } from './luker-lab.mjs';

// Playwright normally forces all tabs to look focused. Use Chromium's actual
// tab visibility in a fresh local test profile. Never attach to a running browser.
let cleanup;
async function visibleTabs() {
  const dir = await mkdtemp(join(tmpdir(), 'wl-disposable-'));
  const proc = spawn(chromium.executablePath(), [
    '--user-data-dir=' + dir, '--headless=new', '--window-size=1440,1050', '--remote-debugging-port=0',
    '--disable-background-networking', '--disable-default-apps', '--disable-sync', '--no-first-run',
    '--no-default-browser-check', '--disable-component-update', '--disable-extensions',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', 'about:blank',
  ], {windowsHide: true, stdio: ['ignore', 'ignore', 'pipe']});
  const finished = new Promise(r => proc.once('close', r));
  let browser;
  cleanup = async () => {
    if (browser?.isConnected()) {
      const driver = await browser.newBrowserCDPSession().catch(() => null);
      await driver?.send('Browser.close').catch(() => {});
      await browser.close().catch(() => {});
      await Promise.race([finished, sleep(1500)]);
    }
    if (proc.pid && proc.exitCode == null) proc.kill();
    await finished;
    assert.equal(dirname(dir), tmpdir());
    await rm(dir, {recursive:true, force:true, maxRetries:5});
  };
  try {
    const ws = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Disposable Chromium timed out')), 15000);
      proc.stderr.on('data', d => {
        const url = String(d).match(/DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/devtools\/browser\/[-a-z0-9]+)/);
        if (url) { clearTimeout(timer); resolve(url[1]); }
      });
      proc.once('error', reject);
      proc.once('exit', () => reject(Error('Disposable Chromium exited')));
    });
    browser = await chromium.connectOverCDP(ws, {noDefaults:true});
    const context = browser.contexts()[0], page = context.pages()[0];
    page.on('dialog', d => d.accept());
    return {browser,context,page};
  } catch (err) { await cleanup(); throw err; }
}
const { context, page, boot, open, current } = await testSession(visibleTabs);
const story = '海风吹过。等我，等我。';
const tool = (id, text = story) => ({
  id, type: 'function',
  function: { name: 'reply_tool', arguments: JSON.stringify({ story_scene: text, status: '港口晴天' }) },
});
const changes = [];
const errors = [];
const monitor = p => {
  p.on('pageerror', e => errors.push(e.message.slice(0, 100)));
  p.on('request', r => {
    const path = new URL(r.url()).pathname;
    if (writes.test(path)) changes.push(path);
  });
};
async function report(p) {
  const tap = s => p.locator(s).first().click({timeout: 6000});
  await tap('#extensionsMenuButton');
  await tap('#ce-wand-menu-item');
  if (await p.locator('#ce-hub[open]').count()) await tap('#ce-hub [data-act="open-unified-console"]');
  await tap('[data-ucon-tab="ops"]:visible');
  await p.locator('[data-ucon-act="diagnostic"]:visible').last().click({timeout: 6000});
  await tap('#canon-report [data-page-recovery] summary');
  const out = await p.locator('#canon-report [data-page-history]').innerText({timeout: 4000});
  const full = await p.locator('#canon-report .canon-report-text').textContent();
  assert.ok(full.includes(out));
  assert.doesNotMatch(out, /private-marker|海风吹过|港口晴天|Seraphina|我站在码头/);
  await tap('#canon-report [data-r="close"]');
  return out;
}
async function checkReply(p, expected) {
  const raw = (await chat(p)).at(-1);
  assert.equal(raw.is_user, false);
  assert.equal(raw.mes.split(story).length, 2);
  assert.equal(raw.mes.split('港口晴天').length, 2);
  if (expected) assert.equal(raw.mes, expected);
  const view = await p.locator('#chat .mes .mes_text').last().innerText({timeout: 6000});
  assert.equal(view.split(story).length, 2, 'visible reply includes both intentional repeats exactly once');
  return raw.mes;
}
async function noSideEffects() {
  await sleep(350);
  assert.deepEqual(changes, [], 'no automatic save');
  assert.equal((await logs()).length, 0, 'no model request');
}
try {
  await boot();
  await bind(page, packText(), 480);
  await waitIdle(page);
  const other = '钟声传来。';
  const anonymous = '路灯亮了。';
  const ambiguous = [
    tool('private-marker', other), tool('private-marker', '风停了。'), tool('another', other),
    tool(undefined, anonymous), tool(undefined, anonymous),
  ];
  await mock('/control', {clearLogs:true, mainQueue:[{content:'', toolCalls:ambiguous}]});
  await send(page, '我听着。');
  const kept = (await chat(page)).at(-1).mes;
  assert.equal(kept.split(other).length, 3, 'different IDs preserve identical prose');
  assert.ok(kept.includes('风停了。'));
  assert.equal(kept.split(anonymous).length, 3, 'missing IDs preserve identical prose');
  const warning = await report(page);
  assert.match(warning, /同一编号返回了不同内容/);
  assert.match(warning, /缺少编号或名称/);
  assert.doesNotMatch(warning, /钟声传来|路灯亮了|风停了/);
  assert.equal((await mainLogs()).length, 1);
  console.log('PASS different IDs, conflicting payloads and missing IDs preserved and diagnosed');
  await mock('/control', {clearLogs: true, mainQueue: [{content: '', toolCalls: [tool('private-marker'), tool('private-marker')]}]});
  await send(page, '我站在码头。');
  assert.equal((await mainLogs()).length, 1);
  const before = await current(page);
  assert.equal(before.state, 'ok');
  const original = await checkReply(page);
  await mock('/control', {clearLogs: true});
  monitor(page);
  const first = await report(page);
  assert.match(first, /相同调用已合并/);
  await noSideEffects();
  console.log('PASS single visible story, repeated dialogue preserved, one main request, private diagnostic');

  const blank = await context.newPage();
  await blank.bringToFront();
  await page.waitForFunction(() => document.hidden, null, {timeout: 4500, polling: 100});
  await page.bringToFront();
  await page.waitForFunction(() => !document.hidden, null, {timeout: 4500});
  await blank.close();
  const back = await report(page);
  assert.match(back, /转到后台[\s\S]+返回前台/);
  await checkReply(page, original);
  await noSideEffects();
  console.log('PASS background and foreground, no save or model request');

  await context.setOffline(true);
  await page.waitForFunction(() => !navigator.onLine, null, {timeout: 4000});
  await checkReply(page, original);
  await context.setOffline(false);
  await page.waitForFunction(() => navigator.onLine, null, {timeout: 4000});
  assert.match(await report(page), /浏览器报告离线[\s\S]+浏览器报告恢复联网/);
  await noSideEffects();
  console.log('PASS offline and online, no save or model request');

  await page.reload({waitUntil: 'domcontentloaded'});
  await ready(page);
  await page.evaluate(async name => {
    const c = SillyTavern.getContext();
    if (c.characterId == null) await c.selectCharacterById(0);
    if (SillyTavern.getContext().getCurrentChatId() !== name) await (await import('/script.js')).openCharacterChat(name);
  }, before.name);
  await sleep(1250);
  await waitIdle(page);
  const reloaded = await report(page);
  assert.match(reloaded, /本页启动方式为重新加载/);
  assert.doesNotMatch(reloaded, /相同调用已合并|浏览器报告离线/);
  await checkReply(page, original);
  assert.equal((await current(page)).version, before.version);
  await noSideEffects();
  console.log('PASS cold reload, exact saved reply and revision, old diagnostic cleared');

  const second = await context.newPage();
  monitor(second);
  await open(second, before.name);
  assert.equal((await current(second)).canWrite, false);
  assert.match(await report(second), /查看时.*其他页面持锁/);
  await noSideEffects();
  await page.close();
  await second.bringToFront();
  await second.waitForFunction(() => {
    const {lock, host} = CanonEngine;
    return lock.observe(host.writerKey()) === 'here';
  }, null, {timeout: 10000});
  assert.match(await report(second), /查看时.*本页持锁/);
  await checkReply(second, original);
  assert.equal((await current(second)).version, before.version);
  await noSideEffects();
  assert.deepEqual(errors, []);
  console.log('PASS other tab read-only then takes ownership, no write, no model request, no page error');
} finally {
  await context.setOffline(false).catch(() => {});
  await cleanup();
}
