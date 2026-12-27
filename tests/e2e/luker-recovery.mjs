// Only via luker-lab: isolated stock profile, synthetic chats and a local mock.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { launch, dismissLukerOnboarding, waitIdle, mock, logs, packText, bind, send, sleep } from './lib.mjs';
import { testSession, writes } from './luker-lab.mjs';

const mobile = !process.env.BENCH_PC, mode = mobile ? 'phone' : 'desktop';
const { browser, page, boot, current, open, context, isolate } = await testSession(async () => {
  const { browser } = await launch();
  const context = await browser.newContext(mobile
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
    : { viewport: { width: 1366, height: 888 } });
  const page = await context.newPage();
  page.on('dialog', d => d.accept());
  return { browser, context, page };
});
const body = '山下的灯亮了，窗外是一条河。', draft = '去看山灯';
const err = [], writesSeen = [], uploads = [];
page.on('pageerror', e => err.push(e.message.slice(0, 180)));
const shot = async label => {
  if (process.env.LAB) await page.screenshot({ path: join(process.env.LAB, mode + '-' + label + '.png') });
};
const read = name => page.evaluate(async name => {
  const c = SillyTavern.getContext(), card = c.characters[c.characterId ?? 0];
  return (await fetch('/api/chats/get', { method: 'POST', headers: c.getRequestHeaders(),
    body: JSON.stringify({ ch_name: card.name, avatar_url: card.avatar, file_name: name }) })).json();
}, name);
const dialog = page.locator('#ce-unsaved-emergency'), consoleUI = page.locator('#ce-unified-console');
const act = name => dialog.locator('[data-emg-act="' + name + '"]');
const ack = dialog.locator('[data-emg-ack]');
const verify = act('safe-refresh');
const download = async () => {
  const [file] = await Promise.all([page.waitForEvent('download'), act('export').click()]);
  return JSON.parse(await readFile(await file.path(), 'utf8'));
};
const waitText = async (el, text) => el.filter({ hasText: text }).first().waitFor({ state: 'visible', timeout: 10000 });
const openConsole = async () => {
  await page.locator('#canon-engine-top-button').click();
  if (await page.locator('#ce-hub[open]').count()) await page.locator('#ce-hub [data-act="open-unified-console"]').click();
  await consoleUI.locator('[data-ucon-tab="ops"]:visible').click();
};
const launchRecovery = () => page.locator('#canon-engine-status [data-act="emergency-export"]').click();
try {
  await boot();
  page.setDefaultTimeout(9000);
  const pack = JSON.parse(packText());
  pack.predicates.push({id:'location',description:'where',value_type:'entity_ref'});
  await bind(page, JSON.stringify(pack), 480);
  await waitIdle(page);
  await mock('/control', {clearLogs:true, mainQueue:[body]});
  await send(page, '看窗外。');
  await waitIdle(page);
  assert.equal((await logs()).filter(r => r.type === 'main').length, 1);
  const name = (await current(page)).name;
  assert.equal(await page.evaluate(() => CanonEngine.engine.correctByHand([
    {entityId:'mira', predicate:'location', text:'harbor'},
  ])), 'recorded');
  await waitIdle(page);
  const original = await read(name), source = original[0].chat_metadata.canonEngine;
  assert.ok(source.manualRecords.length && original.at(-1).mes.includes(body));
  // Create a genuine version mismatch on this disposable server (before counting all rescue writes).
  await page.evaluate(async () => {
    const c = SillyTavern.getContext(), card = c.characters[c.characterId];
    const data = {ch_name:card.name, avatar_url:card.avatar, file_name:card.chat};
    const post = async (path, payload) => {
      const res = await fetch('/api/chats/' + path, {method:'POST',headers:c.getRequestHeaders(),body:JSON.stringify(payload)});
      if (!res.ok) throw Error(path + ' HTTP ' + res.status);
      return res.json();
    };
    const chat = await post('get', data);
    chat[0].chat_metadata.canonEngine.revision++;
    chat.push({name:card.name, is_user:false, is_system:true, mes:'另一端的测试记录',extra:{}});
    await post('save', {...data,chat,force:false});
  });
  const server = await read(name);
  assert.equal(server.length, original.length + 1);
  await mock('/control',{clearLogs:true});
  page.on('request', req => {
    const path = new URL(req.url()).pathname;
    if (writes.test(path)) writesSeen.push({path, data:req.postDataJSON()});
    if (path === '/api/files/upload') {
      const uploaded = req.postDataJSON();
      const filename = uploaded.name || uploaded.file_name || 'unknown';
      console.log('account write observed',filename);
      const text = Buffer.from(uploaded.data || '', 'base64').toString('utf8');
      uploads.push({filename,containsText:[body,draft,'去看河灯','canon-engine-unsaved-emergency'].some(s=>text.includes(s))});
    }
  });
  await page.evaluate(async draft => {
    window.showSaveFilePicker = undefined;
    const E = CanonEngine.engine, state = E.campaign();
    state.recoveryState = {status:'unsaved',op:'normal',reason:'保存结果未知'.repeat(80)};
    document.querySelector('#send_textarea').value = draft;
    await E.retrySaveOnly();
  },draft);
  assert.ok((await current(page)).conflict);
  assert.equal((await current(page)).state,'unsaved');
  await openConsole();
  const rescue = consoleUI.locator('[data-ucon-rescue]');
  assert.equal(await rescue.locator('.ce-ucon-rescue-lines p').count(),3);
  assert.equal(await rescue.locator('[data-ucon-act="retry"],[data-ucon-act="save-only"]').count(),0);
  await shot('alert');
  await rescue.locator('[data-ucon-act="emergency-export"]').click();
  await dialog.locator('[data-close]').click();
  await consoleUI.locator('[data-ucon-tab="ops"][aria-selected="true"]:visible').waitFor();
  await consoleUI.locator('[data-ucon-tab="play"]:visible').click();
  const fold = consoleUI.locator('[data-ucon-fold="saveMaint"]');
  if (!await fold.evaluate(el=>el.open)) await fold.locator('summary').click();
  const entry = fold.locator('[data-ucon-act="emergency-export"]');
  await entry.scrollIntoViewIfNeeded();
  const top = await consoleUI.locator('.ce-ucon-body').evaluate(e=>e.scrollTop);
  await entry.click();
  await dialog.locator('[data-emg-advanced] summary').click();
  await dialog.locator('[data-emg-priv="reasoning"]').check();
  await dialog.locator('[data-modal-x]').click();
  await consoleUI.waitFor();
  assert.ok(await fold.evaluate(el=>el.open));
  assert.ok(Math.abs(await consoleUI.locator('.ce-ucon-body').evaluate(e=>e.scrollTop)-top)<4);
  assert.ok(await entry.evaluate(e=>document.activeElement===e));
  await page.keyboard.press('Escape');
  await launchRecovery();
  await dialog.waitFor();
  assert.equal(await dialog.locator('input:checked').count(),0);
  console.log('PASS',mode,'three lines, return tab + selection + scroll, privacy reset');
  if (mobile) {
    for (const [width,height] of [[320,568],[360,660],[780,352],[390,275],[390,844]]) {
      await page.setViewportSize({width,height});
      await sleep(130);
      const fit = await dialog.evaluate(async el=>{
        const body = el.querySelector('.ce-emg-body');
        body.scrollTo({top:body.scrollHeight,behavior:'instant'});
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const close = el.querySelector('[data-modal-x]').getBoundingClientRect();
        const bottom = el.querySelector('[data-close]').getBoundingClientRect();
        return {area:[body.scrollHeight,body.clientHeight,body.scrollTop,window.innerWidth,window.visualViewport.height,getComputedStyle(body).overflow],overflow:body.scrollWidth-body.clientWidth,x:close.right,y:close.top,bottom:bottom.bottom,hit:close.height};
      });
      assert.ok(fit.overflow<=1 && fit.x<=width && fit.y>=0 && fit.hit>=40 && fit.bottom<=height, JSON.stringify(fit));
      await dialog.locator('.ce-emg-body').evaluate(e=>{e.scrollTop=0;});
      if (width===320) await shot('small');
    }
    console.log('PASS 320/360/390, landscape, short keyboard-sized viewport');
  }
  await shot('initial');
  assert.ok(await verify.isDisabled());
  await context.setOffline(true);
  await waitText(dialog.locator('[data-emg-help]'), /网络已断开/);
  const emg = await download();
  assert.ok(emg.primaryTextToRescue.includes(body) && emg.primaryTextToRescue.includes(draft));
  assert.ok(Object.values(emg.privacyIncluded).every(x=>x===false));
  assert.ok(await verify.isDisabled());
  await ack.check();
  assert.ok(await verify.isDisabled());
  await context.setOffline(false);
  await page.waitForFunction(()=>navigator.onLine);
  await page.evaluate(()=>{
    const ta=document.querySelector('#send_textarea');
    ta.value='去看河灯';
    ta.dispatchEvent(new Event('input',{bubbles:true}));
  });
  assert.ok(await verify.isDisabled());
  assert.ok(!await ack.isVisible());
  await dialog.locator('[data-emg-retrieve] summary').click();
  const chooser = dialog.locator('[data-emg-file]');
  const selectFile = data => chooser.setInputFiles({
    name:'应急.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(data)),
  });
  await selectFile({...emg, primaryTextToRescue:'损坏的内容'});
  await waitText(dialog.locator('[data-emg-file-note]'),/无法核对/);
  assert.ok(await dialog.locator('[data-emg-previous]').isHidden());
  await selectFile(emg);
  await waitText(dialog.locator('[data-emg-file-note]'),/仅供复制/);
  assert.equal(await dialog.locator('[data-emg-previous]').inputValue(),emg.primaryTextToRescue);
  assert.equal(await page.locator('#send_textarea').inputValue(),'去看河灯');
  assert.ok(await verify.isDisabled());
  assert.equal(writesSeen.length,0);
  await dialog.locator('[data-emg-retrieve] summary').click();
  console.log('PASS damaged file rejected, old local file opens as read-only, new draft preserved and refresh still locked');
  const newer = await download();
  assert.ok(newer.primaryTextToRescue.includes('去看河灯'));
  await ack.check();
  const refuse = r => r.fulfill({status:503,json:{error:'test'}});
  await page.route('**/api/chats/get',refuse,{times:1});
  await verify.click();
  await waitText(dialog.locator('[data-emg-version]'),/暂时无法核对/);
  assert.ok(!await act('fork').isVisible());
  await verify.click();
  await waitText(dialog.locator('[data-emg-version]'),/服务器版本/);
  await act('fork').click();
  await act('cancel-fork').click();
  assert.equal(writesSeen.length,0);
  console.log('PASS offline emergency file, equal-length draft edit invalidates, failed read + cancelled fork write nothing');
  await verify.click();
  await waitText(dialog.locator('[data-emg-version]'),/服务器版本/);
  await act('fork').click();
  let releaseList, signalList;
  const listing = new Promise(resolve=>{signalList=resolve;});
  const released = new Promise(resolve=>{releaseList=resolve;});
  await page.route('**/api/characters/chats',async r=>{
    signalList(); await released; await r.continue();
  },{times:1});
  await act('confirm-fork').click();
  await Promise.race([listing,sleep(7000).then(()=>{throw Error('no list read');})]);
  await dialog.locator('[data-modal-x]').click();
  await launchRecovery();
  releaseList();
  await sleep(450);
  assert.ok(await verify.isDisabled());
  assert.equal(writesSeen.length,0);
  console.log('PASS closing during list read prevents a late dispatch or unlocking the next dialog');
  await download();
  await ack.check();
  await verify.click();
  await waitText(dialog.locator('[data-emg-version]'),/服务器版本/);
  await act('fork').click();
  await shot('choice');
  await act('confirm-fork').click();
  const result = dialog.locator('[data-emg-result]');
  await waitText(result,/已读回核对|无法确认|，未另存|已停止|读不到|无法另存/);
  console.log('result',await result.innerText());
  assert.match(await result.innerText(),/已读回核对/);
  assert.equal(writesSeen.length,1);
  const {path, data} = writesSeen[0], copy = data.file_name;
  assert.equal(path,'/api/chats/save');
  assert.equal(data.force,false);
  assert.notEqual(copy,name);
  assert.notEqual(data.chat[0].chat_metadata.integrity,server[0].chat_metadata.integrity);
  const saved = await read(copy), fork = saved[0].chat_metadata.canonEngine;
  assert.equal(fork.recoveryState.status,'ok');
  assert.notEqual(fork.sessionId,source.sessionId);
  assert.notEqual(fork.branchId,source.branchId);
  assert.deepEqual(fork.manualRecords,source.manualRecords);
  assert.deepEqual(saved.slice(1), original.slice(1));
  assert.deepEqual(await read(name),server);
  assert.equal((await current(page)).name,name);
  assert.ok((await current(page)).conflict);
  for (const {filename,containsText} of uploads) {
    assert.match(filename,/^canon-monitor-v2-[a-f0-9]+\.json$/);
    assert.equal(containsText,false,'even the normal retry monitor must not receive emergency text');
  }
  assert.equal((await logs()).length,0);
  console.log('PASS verified full copy, distinct session + branch, original byte-equivalent JSON, zero source writes or generation');
  const fresh = await browser.newContext();
  await isolate(fresh);
  const other = await fresh.newPage();
  await open(other,copy);
  assert.equal((await current(other)).state,'ok');
  assert.ok(await other.evaluate(()=>SillyTavern.getContext().chat.at(-1).mes).then(v=>v.includes(body)));
  assert.deepEqual(await other.evaluate(()=>CanonEngine.engine.campaign().manualRecords),source.manualRecords);
  assert.equal((await logs()).length,0);
  assert.deepEqual(err,[]);
  assert.ok((await other.locator('#chat .mes').last().innerText()).includes(body));
  console.log('PASS re-opened independent copy with original correction and visible text, no model replay');
  await fresh.close();
  await verify.click();
  await waitText(dialog.locator('[data-emg-version]'),/服务器版本/);
  // Same count, same version, equal-length text replacement must force review before reload.
  await page.route('**/api/chats/get', async route=>{
    const altered=structuredClone(server);
    altered.at(-1).mes=altered.at(-1).mes.replace('另一端','另两端');
    await route.fulfill({json:altered});
  },{times:1});
  await verify.click();
  await waitText(dialog.locator('[data-emg-version]'), /又变了/);
  assert.equal((await current(page)).state,'unsaved');
  await verify.click();
  await waitText(dialog.locator('[data-emg-version]'),/又变了/);
  assert.equal(writesSeen.length,1);
  assert.ok(await dialog.isVisible());
  await Promise.all([page.waitForEvent('domcontentloaded'),verify.click()]);
  await page.waitForFunction(()=>!!window.CanonEngine?.engine && !!window.SillyTavern?.getContext,null,{timeout:45000});
  await sleep(1500);
  assert.equal(await dialog.count(),0);
  assert.deepEqual(await read(name),server);
  assert.equal(writesSeen.length,1);
  assert.equal((await logs()).length,0);
  await dismissLukerOnboarding(page);
  const welcome = (await current(page)).name!==name;
  if (welcome) {
    await page.locator('.recentChat:visible').filter({hasText:name}).first().click();
    await page.waitForFunction(name=>SillyTavern.getContext().getCurrentChatId()===name,name);
  }
  await waitIdle(page);
  assert.equal((await current(page)).name,name);
  assert.equal(await page.evaluate(()=>SillyTavern.getContext().chat.at(-1).mes),'另一端的测试记录');
  assert.deepEqual(await page.evaluate(()=>CanonEngine.engine.campaign().manualRecords),source.manualRecords);
  assert.equal((await logs()).length,0);
  assert.equal(writesSeen.length,1);
  assert.deepEqual(await read(name),server);
  console.log('PASS server recheck blocked stale refresh, explicit reload without any original write',welcome?'via recent chat':'in chat', 'writes after user reopens:',writesSeen.length-1);
} catch(e) {
  await shot('failure').catch(()=>{});
  console.error('STATE',await current(page).catch(()=>null),await dialog.innerText({timeout:300}).catch(()=>''),err);
  throw e;
} finally { await browser.close(); }
