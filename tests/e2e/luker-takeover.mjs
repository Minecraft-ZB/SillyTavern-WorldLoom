/**
 * Disposable Luker + local mockServer.mjs only. Never use a player's profile.
 * Same launch variables as luker-save.mjs. Only synthetic messages on fresh chats.
 */
import assert from 'node:assert/strict';
import { launch, dismissLukerOnboarding, connect, newChat, waitIdle, logs, mock, sleep, ST_URL, MOCK_URL } from './lib.mjs';

assert.equal(process.env.WL_DISPOSABLE_LUKER, '1');
for (const url of [process.env.ST_URL, process.env.MOCK_URL]) {
  assert.match(url ?? '', /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.notEqual(new URL(url).port, '8000');
}
const mockOrigin = process.env.LUKER_MOCK_PORT ? 'http://127.0.0.1:' + Number(process.env.LUKER_MOCK_PORT) : MOCK_URL;
const { browser, context, page, consoleLines } = await launch();
page.setDefaultTimeout(12000);
const bar = '#canon-engine-status ';
const clear = () => mock('/control', { clearLogs: true });
const noCalls = async () => assert.equal((await logs()).length, 0, 'unapproved model call');
const readCount = async () => (await logs()).filter(l => ['extract_user', 'evaluate'].includes(l.task)).length;
const click = selector => page.locator(selector).first().click();
async function ready() {
  await page.waitForFunction(() => !!window.CanonEngine?.engine && !!window.SillyTavern?.getContext, null, {timeout:60000});
  await sleep(1350);
  assert.ok(await page.evaluate(() => {
    const chars = SillyTavern.getContext().characters;
    return chars.length === 1 && chars[0].name === 'Seraphina';
  }), 'requires a stock disposable test account');
  await dismissLukerOnboarding(page);
  await connect(page, mockOrigin);
  await page.evaluate(() => {
    const $ = window.jQuery;
    $('#max_context_unlocked').prop('checked', true).trigger('change');
    $('#openai_max_context').val(64000).trigger('input').trigger('change');
  });
}
async function reopen() {
  const id = await page.evaluate(() => SillyTavern.getContext().getCurrentChatId());
  await page.reload({waitUntil:'domcontentloaded'});
  await ready();
  await page.evaluate(async name => {
    if (SillyTavern.getContext().characterId == null) await SillyTavern.getContext().selectCharacterById(0);
    if (SillyTavern.getContext().getCurrentChatId() !== name) await (await import('/script.js')).openCharacterChat(name);
  }, id);
  await sleep(1400);
  await dismissLukerOnboarding(page);
  await waitIdle(page);
  await page.waitForFunction(() => !!window.CanonEngine.engine.campaign());
}
async function append(n) {
  await page.evaluate(async count => {
    const c = SillyTavern.getContext();
    for (let k=0; k<count; k++) {
      const i = c.chat.length, user = i%2 !== 0;
      const text = (user ? '我看了一眼窗外。' : '窗外的海面很安静。') + ' [LAB' + i + ']';
      c.chat.push({is_user:user, is_system:false, name:user ? c.name1 : c.name2, send_date:new Date().toISOString(),
        mes:text, extra:{}, ...(!user ? {swipes:[text], swipe_id:0, swipe_info:[{extra:{}}]} : {})});
    }
    await c.saveChat();
  }, n);
  await sleep(400);
}
async function bindWizard(n, pay) {
  await newChat(page);
  await dismissLukerOnboarding(page);
  assert.equal(await page.evaluate(() => SillyTavern.getContext().chat.length), 1);
  await clear();
  if (n > 1) await append(n-1);
  await click('#extensionsMenuButton');
  await click('#ce-wand-menu-item');
  if (await page.locator('#ce-hub[open]').count()) await click('#ce-hub [data-act="open-unified-console"]');
  await click('[data-ucon-act="chat-only-bind"]:visible');
  const dlg = page.locator('#ce-binding');
  await dlg.waitFor({state:'visible'});
  assert.ok(await dlg.locator('input[value="latest"]').isChecked());
  assert.equal(await dlg.locator('input[name="ce-takeover-scope"]').count(), n === 1 ? 2 : 3);
  if (pay) await dlg.locator('input[value="full"]').click();
  await noCalls();
  await dlg.locator('.canon-confirm').click();
  await dlg.locator('.canon-follow').waitFor({timeout:75000});
  await dlg.locator('.canon-modal-x').click();
  await waitIdle(page);
  if (!pay) await noCalls();
  assert.equal(await readCount(), pay ? n : 0);
}
async function verify(expected, skipped) {
  await waitIdle(page);
  const state = await page.evaluate(async () => {
    const c = SillyTavern.getContext(), engine = window.CanonEngine.engine;
    const ch = c.characters[c.characterId];
    const res = await fetch('/api/chats/get', {method:'POST',headers:c.getRequestHeaders(),
      body:JSON.stringify({ch_name:ch.name, file_name:ch.chat, avatar_url:ch.avatar})});
    const [header,...rows] = await res.json();
    const disk = header.chat_metadata.canonEngine, live = engine.campaign();
    const ids = rows.map(m => m.extra?.canonEngine?.mid);
    return { phase:engine.status.phase, saved:disk.recoveryState.status, pending:engine.status.pendingBackfillCount,
      applied:engine.current.replay.applied.map(a => ids.indexOf(a.interp.messageId)),
      skipped:(disk.binding.takeoverBaselineIds || []).map(id => ids.indexOf(id)),
      exact:disk.saveToken === live.saveToken && disk.branchId === live.branchId && disk.revision === live.revision
        && disk.manifest.length === rows.length && rows.length === c.chat.length
        && rows.every((m,i) => m.mes === c.chat[i].mes && ids[i] === disk.manifest[i].messageId),
      original:engine.current.replay.applied.slice(0,2).map(a => a.interp.commitId)};
  });
  assert.deepEqual(state, {phase:'idle', saved:'ok', pending:undefined, applied:expected, skipped, exact:true, original:state.original});
  return state.original;
}
try {
  await context.route('**/*', r => r.request().url().startsWith(ST_URL + '/') ? r.continue() : r.abort());
  await page.goto(ST_URL, {waitUntil:'domcontentloaded'});
  await ready();
  await mock('/reset', {});
  await bindWizard(1, false);
  await verify([], [0]);
  await append(1);
  await reopen();
  await noCalls();
  assert.equal(await page.evaluate(() => CanonEngine.engine.status.pendingBackfillCount), 1);
  await click(bar+'[data-act="retry"]');
  await click('.ce-confirm-dialog .ce-confirm-cancel');
  await noCalls();
  await click(bar+'[data-act="retry"]');
  await click('.ce-confirm-dialog .ce-confirm-ok');
  await page.waitForFunction(() => CanonEngine.engine.status.phase === 'idle', null, {timeout:60000});
  assert.equal(await readCount(), 1);
  await verify([1], [0]);
  console.log('PASS opening skipped, one pending player message, cancel 0, confirmed 1, saved');
  for (const recent of [false, true]) {
    if (recent) await page.setViewportSize({width:390,height:844});
    await bindWizard(2, true);
    const original = await verify([0,1], []);
    await clear();
    await append(8);
    await reopen();
    assert.equal(await page.evaluate(() => CanonEngine.engine.status.pendingBackfillCount), 8);
    await noCalls();
    if (recent) {
      await click(bar+'[data-act="adopt-recent"]');
      await page.fill('[data-backfill-count]', '4');
      await click('.ce-confirm-cancel');
      await noCalls();
      await click(bar+'[data-act="adopt-recent"]');
      await page.fill('[data-backfill-count]', '4');
      await click('.ce-confirm-ok');
    } else await click(bar+'[data-act="adopt-latest"]');
    await page.waitForFunction(() => CanonEngine.engine.status.phase === 'idle', null, {timeout:75000});
    const applied = recent ? [0,1,6,7,8,9] : [0,1];
    const skipped = recent ? [2,3,4,5] : [2,3,4,5,6,7,8,9];
    if (!recent) await noCalls();
    assert.equal(await readCount(), recent ? 4 : 0);
    assert.deepEqual(await verify(applied, skipped), original);
    await clear();
    await reopen();
    assert.deepEqual(await verify(applied, skipped), original);
    await noCalls();
    console.log('PASS 2+8', recent ? 'recent 4 (390px)' : 'latest (1400px)', 'confirmed prefix, exact skip IDs, disk readback and reload without calls');
    if (recent) {
      // Simulate a user edit inside the accepted prefix and then a normal host refresh.
      const before = await page.evaluate(async () => {
        const c = SillyTavern.getContext(), engine = CanonEngine.engine;
        const manifest = JSON.stringify(engine.campaign().manifest);
        c.chat[1].mes += ' [EDIT]';
        await c.saveChat();
        return manifest;
      });
      await reopen();
      await noCalls();
      assert.equal(await page.evaluate(() => CanonEngine.engine.status.historyDivergenceIndex), 1);
      assert.ok(await page.locator(bar+'[data-act="adopt-latest"]').isDisabled());
      assert.ok(await page.locator(bar+'[data-act="adopt-recent"]').isDisabled());
      await click(bar+'[data-act="retry"]');
      await click('.ce-confirm-cancel');
      await noCalls();
      assert.equal(await page.evaluate(() => JSON.stringify(CanonEngine.engine.campaign().manifest)), before);
      console.log('PASS edited floor 2, skip actions disabled, cancelled rebuild leaves original manifest and no model calls');
    }
  }
} catch (e) {
  console.log(await page.evaluate(() => ({phase:window.CanonEngine?.engine.status.phase, message:window.CanonEngine?.engine.status.message?.slice(0,150),
    modal:[...document.querySelectorAll('dialog[open], .lw-onb-backdrop, .canon-wizard-status, .toast')].map(d => d.innerText.slice(0,140))})).catch(() => null));
  console.log(consoleLines.filter(s => s.includes('[pageerror]')).slice(-3).map(s => s.slice(0,130)));
  throw e;
} finally { await browser.close(); }
