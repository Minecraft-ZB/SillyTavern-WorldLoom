/**
 * Disposable Luker only. Use the stock test character and a loopback mockServer.mjs.
 * ST_URL and MOCK_URL must explicitly select non-production local ports. If the
 * mock runs inside the Luker container, set LUKER_MOCK_PORT to its internal port.
 * Set WL_DISPOSABLE_LUKER=1 to allow creating test chats on that instance.
 */
import assert from 'node:assert/strict';
import { launch, dismissLukerOnboarding, newChat, bind, packText, connect, waitIdle, send, sleep, mock, mainLogs, ST_URL, MOCK_URL } from './lib.mjs';

assert.equal(process.env.WL_DISPOSABLE_LUKER, '1');
for (const url of [process.env.ST_URL, process.env.MOCK_URL]) {
  assert.match(url ?? '', /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.notEqual(new URL(url).port, '8000');
}
const mockOrigin = process.env.LUKER_MOCK_PORT ? 'http://127.0.0.1:' + Number(process.env.LUKER_MOCK_PORT) : MOCK_URL;
const { browser, context, page } = await launch();
const writes = [];
const failures = [];
const replies = ['屋外的雨刚停，桌上放着蓝色茶杯。', '她推开窗户，空气里透着松木香。'];
const ready = async () => {
  await page.waitForFunction(() => !!window.CanonEngine?.engine && !!window.SillyTavern?.getContext);
  await sleep(1200);
  await dismissLukerOnboarding(page);
};
async function verifyTurn(count) {
  await waitIdle(page);
  const result = await page.evaluate(async () => {
    const c = SillyTavern.getContext(), engine = window.CanonEngine.engine, campaign = engine.campaign();
    const ch = c.characters[c.characterId];
    const response = await fetch('/api/chats/get', {
      method: 'POST', headers: c.getRequestHeaders(),
      body: JSON.stringify({ ch_name: ch.name, file_name: ch.chat, avatar_url: ch.avatar }),
    });
    const [header, ...disk] = await response.json();
    const saved = header.chat_metadata.canonEngine;
    return {
      status: engine.status.phase, recovery: saved.recoveryState.status,
      live: c.chat.length, saved: disk.length, manifest: saved.manifest.length,
      same: saved.saveToken === campaign.saveToken && saved.revision === campaign.revision
        && saved.acceptedHead === campaign.acceptedHead && saved.branchId === campaign.branchId
        && disk.every((m, i) => m.mes === c.chat[i].mes && m.extra?.canonEngine?.mid === saved.manifest[i]?.messageId),
    };
  });
  assert.deepEqual(result, { status: 'idle', recovery: 'ok', live: count, saved: count, manifest: count, same: true });
  for (let i = 0; i < (count - 1) / 2; i++) {
    const body = page.locator('#chat .mes[mesid="' + (i * 2 + 2) + '"] .mes_text');
    assert.equal(await body.count(), 1);
    assert.ok(await body.isVisible());
    assert.ok((await body.innerText()).includes(replies[i]), 'missing rendered text');
  }
}
try {
  await context.route('**/*', r => r.request().url().startsWith(ST_URL + '/') ? r.continue() : r.abort());
  page.on('response', response => {
    const path = new URL(response.url()).pathname;
    if (/^\/api\/chats\/(save|patch|meta\/patch)$/.test(path)) {
      if (response.ok()) writes.push(path);
      else failures.push(response.status());
    }
  });
  await mock('/reset', {});
  await page.goto(ST_URL, { waitUntil: 'domcontentloaded' });
  await ready();
  assert.ok(await page.evaluate(() => {
    const chars = SillyTavern.getContext().characters;
    return chars.length === 1 && chars[0].name === 'Seraphina';
  }), 'the test must run against a disposable stock profile');
  await connect(page, mockOrigin);
  await page.evaluate(() => {
    const $ = window.jQuery;
    $('#max_context_unlocked').prop('checked', true).trigger('change');
    $('#openai_max_context').val(64000).trigger('input').trigger('change');
  });
  await newChat(page);
  await dismissLukerOnboarding(page);
  await bind(page, packText(), 480);
  await waitIdle(page);
  const id = await page.evaluate(() => SillyTavern.getContext().getCurrentChatId());
  await mock('/control', { clearLogs: true });
  for (const [i, text] of replies.entries()) {
    await mock('/control', { mainQueue: [text] });
    // Drop the rendered body, then the entire last block. Do not modify chat data.
    await page.evaluate(mode => {
      const c = SillyTavern.getContext();
      c.eventSource.once(c.eventTypes.CHARACTER_MESSAGE_RENDERED, index => {
        const el = document.querySelector('#chat .mes[mesid="' + index + '"]');
        if (!el) return;
        if (mode === 0) el.querySelector('.mes_text').replaceChildren();
        else {
          el.remove();
          document.querySelector('#chat .mes[mesid="' + (index - 1) + '"]').classList.add('last_mes');
        }
        window.__wlRenderFault = mode;
      });
    }, i);
    await send(page, i ? '我看了看窗户。' : '我走进小屋。');
    assert.equal(await page.evaluate(() => window.__wlRenderFault), i);
    await verifyTurn(3 + i * 2);
    assert.equal((await mainLogs()).length, i + 1);
    console.log('PASS turn', i + 1, 'one reply, disk and view agree');
  }
  const before = (await mainLogs()).length;
  await page.reload({ waitUntil: 'domcontentloaded' });
  await ready();
  await page.evaluate(async name => {
    let c = SillyTavern.getContext();
    if (c.characterId == null) await c.selectCharacterById(0);
    c = SillyTavern.getContext();
    if (c.getCurrentChatId() !== name) await (await import('/script.js')).openCharacterChat(name);
  }, id);
  await sleep(1100);
  await verifyTurn(5);
  assert.equal((await mainLogs()).length, before);
  assert.deepEqual(failures, []);
  assert.ok(writes.includes('/api/chats/patch') && writes.includes('/api/chats/meta/patch'));
  console.log('PASS both Luker patch paths, two turns, reload without extra generation');
  await connect(page, mockOrigin);
  await dismissLukerOnboarding(page);
  // After native publication succeeds, reject the final world-state write.
  // A save-only retry must not consume a second draft or append the reply twice.
  let published = false, refused = 0;
  const rejectCommit = async route => {
    const request = route.request(), url = new URL(request.url()).pathname;
    if (published && /^\/api\/chats\/(patch|meta\/patch|save)$/.test(url)) {
      refused++;
      return route.fulfill({ status: 507, json: { error: 'test: insufficient storage' } });
    }
    if (url === '/api/chats/get') {
      const response = await route.fetch();
      const rows = await response.json();
      if (rows?.length === 8 && rows[0].chat_metadata?.canonEngine?.pendingTransaction) published = true;
      return route.fulfill({ response });
    }
    return route.continue();
  };
  await page.route('**/api/chats/**', rejectCommit);
  const last = '第三回合，屋檐下响起风铃声。';
  replies.push(last);
  await mock('/control', { mainQueue: [last] });
  await send(page, '我听了听屋檐下的声音。');
  await waitIdle(page);
  await page.unroute('**/api/chats/**', rejectCommit);
  assert.ok(refused > 0 && failures.length > 0 && failures.every(x => x === 507), 'expected isolated write failure');
  assert.equal(await page.evaluate(() => CanonEngine.engine.campaign().recoveryState.status), 'unsaved');
  const tail = page.locator('#chat .mes[mesid="6"] .mes_text');
  assert.ok(await tail.isVisible() && (await tail.innerText()).includes(last));
  const callsAtFailure = (await mainLogs()).length;
  assert.equal(callsAtFailure, before + 1);
  const attempts = writes.length + failures.length;
  await context.setOffline(true);
  await page.waitForFunction(() => !navigator.onLine, null, {timeout: 5000});
  await page.locator('#canon-engine-status [data-act="diagnostic"]').click({timeout:8000});
  const diag = page.locator('#canon-report');
  await diag.locator('[data-page-recovery] summary').click({timeout:5000});
  const seen = await diag.locator('[data-page-history]').innerText();
  assert.match(seen, /先保留本页/);
  assert.match(seen, /浏览器报告离线.*存在未存更改/);
  assert.ok(!seen.includes(last));
  assert.equal(await diag.locator('[data-r="retry"]').count(), 0);
  await diag.locator('[data-r="close"]').click();
  await context.setOffline(false);
  await page.waitForFunction(() => navigator.onLine, null, {timeout:5000});
  await sleep(600);
  assert.equal(writes.length + failures.length, attempts);
  assert.equal(await page.evaluate(() => CanonEngine.engine.campaign().recoveryState.status), 'unsaved');
  assert.ok(await tail.isVisible() && (await tail.innerText()).includes(last));
  console.log('PASS unsaved + offline diagnostic, no retry offered, reconnect left text and writes alone');
  await page.locator('#canon-engine-status [data-act="save-only"]').click({timeout:8000});
  await page.waitForFunction(()=>CanonEngine.engine.campaign().recoveryState.status === 'ok' && !CanonEngine.engine.isBusy());
  await verifyTurn(7);
  assert.equal((await mainLogs()).length, callsAtFailure);
  console.log('PASS rejected write leaves reply visible and Retry only saves');
} finally {
  await browser.close();
}
