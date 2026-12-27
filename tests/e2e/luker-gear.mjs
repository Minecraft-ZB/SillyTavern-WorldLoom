// Disposable Luker with scripted model responses. No existing accounts or packs.
import assert from 'node:assert/strict';
import { launch, dismissLukerOnboarding, sleep, newChat, waitIdle, logs, mock, ST_URL, packText, bind, send, chat } from './lib.mjs';
import { ready } from './luker-lab.mjs';

const { browser } = await launch();
const mobile = !process.env.BENCH_PC;
const context = await browser.newContext(mobile ? {viewport:{width:390,height:844},isMobile:true,hasTouch:true} : {viewport:{width:1400,height:1000}});
const page = await context.newPage();
page.on('dialog', d => d.accept());
page.on('pageerror', e => console.log('pageerror',e.message.slice(0,150)));
const root = page.locator('#ce-overview');
const gear = root.locator('[data-player-gear]');
const open = async () => {
  if (await root.locator('[data-open]').isVisible()) await root.locator('[data-open]').click({timeout:4000});
  await gear.waitFor({state:'visible',timeout:6500});
};
const click = el => mobile ? el.tap({timeout:6000}) : el.click({timeout:6000});
const ledger = () => page.evaluate(() => {
  const E = CanonEngine.engine, c=E.campaign(), it=E.current.replay.applied.at(-1).interp;
  return { assets:c.assetJournal?.length||0, phase:E.status.phase, changes:it.records.flatMap(r=>r.factsSetOrUnset)
    .filter(d=>d.predicate==='carried'), notes:it.gearNotes, fixes:(c.manualRecords||[]).filter(m=>m.record.correction).length };
});
try {
  await context.addInitScript(() => { globalThis.__canonNoInstallCheck=true; for(const key of ['visible','collapsed','compact']) localStorage.setItem('canon.overview.'+key,'1'); });
  await context.route('**/*', r => r.request().url().startsWith(ST_URL + '/') ? r.continue() : r.abort());
  // Same isolated overview entitlement stub as luker-overview (no memory server).
  await context.route('**/dist/checkpoint.local.json*',r=>r.fulfill({json:{universal:true,version:2}}));
  await context.route('**/api/plugins/canon-memory/capabilities*',r=>r.fulfill({json:{version:2,namespace:'a'.repeat(64)}}));
  await page.goto(ST_URL,{waitUntil:'domcontentloaded'});
  await ready(page);
  await mock('/reset',{});
  await newChat(page);
  await dismissLukerOnboarding(page);
  await bind(page,packText(),480);
  await waitIdle(page);
  // On first activation the user profile is intentionally deferred until a confirmed send.
  if (!await page.evaluate(()=>CanonEngine.engine.current.index.playerId)) {
    await mock('/control',{mainQueue:['风吹过码头。']});
    await send(page,'我到了码头。');
  }
  const player=await page.evaluate(()=>CanonEngine.engine.current.index.playerId);
  assert.ok(player);
  const run=async (user,reply,own,other,omitGiver=false) => {
    await mock('/control',{clearLogs:true, mainQueue:[reply], taskRules:[
      {task:'evaluate',patch:omitGiver ? {present:[],scene_entities:['harbor']} : {present:['mira'],scene_entities:['mira','harbor']}},
      {task:'gear',response:{updates:[{entity_id:player,carried:own},{entity_id:'mira',carried:other}]}}
    ]});
    await send(page,user);
    const reqs=await logs();
    const primary=reqs.filter(x=>x.type==='main');
    const inventory=reqs.filter(x=>x.task==='gear');
    console.log('turn',reqs.map(x=>x.task||x.type).join(','), JSON.stringify(await ledger()));
    assert.equal(primary.length,1);
    assert.match(JSON.stringify(primary[0].messages),/未决定的做法/);
    assert.equal(inventory.length,1);
    if (omitGiver) assert.ok(!inventory[0].input.targets.some(t=>t.entity_id==='mira'));
    assert.equal((await chat(page)).at(-1).mes.trim(),reply);
    for (const x of reqs.filter(x=>['gear','discover','evaluate'].includes(x.task)))
      assert.doesNotMatch(JSON.stringify(x.input), /虚构的徽章|刚好顺路/);
    assert.equal((await ledger()).assets,0);
  };
  await run('我和 Mira 约定同行，我负责外围接应。','你随身带着终端、蓝皮书。Mira 手持联络卡。她问：“备用频道呢？”<selection>A. 接过虚构的徽章 B. 说是刚好顺路</selection>',
    ['终端','蓝皮书','虚构的徽章'],['联络卡']);
  await open();
  assert.match(await root.locator('.co-owner').innerText(),/正式登记 0 项.*剧情清单 2 项/);
  assert.doesNotMatch(await gear.innerText(),/虚构的徽章/);
  await run('我确认接应任务，报出备用频道。','你把蓝皮书放在桌边。Mira 向你递出联络卡，你还没有接过。你用消毒棉按在伤口上。<selection>A. 接过联络卡 B. 带走虚构的徽章</selection>',
    ['蓝皮书','消毒棉','联络卡','虚构的徽章'],['联络卡']);
  await open();
  assert.match(await root.locator('.co-owner').innerText(),/正式登记 0 项.*剧情清单 1 项/);
  assert.match(await gear.innerText(),/递出待接/);
  assert.match(await gear.innerText(),/本轮护理/);
  assert.doesNotMatch(await gear.innerText(),/蓝皮书|虚构的徽章/);
  const remove=gear.locator('[data-gear-remove]').filter({hasText:'终端'});
  const prev=(await logs()).length;
  await click(remove);
  assert.match(await gear.locator('[data-gear-preview]').innerText(),/正式账本和原文不会改变/);
  await click(gear.locator('[data-gear-cancel]'));
  await waitIdle(page);
  assert.equal((await ledger()).fixes,0);
  await click(remove);
  await click(gear.locator('[data-gear-apply]'));
  await waitIdle(page);
  assert.equal((await ledger()).fixes,1);
  assert.equal(await remove.count(),0);
  await click(gear.locator('[data-gear-undo]'));
  await waitIdle(page);
  assert.equal((await ledger()).fixes,0);
  assert.equal(await remove.count(),1);
  assert.equal((await logs()).length,prev);
  await run('我接过联络卡。','你接过联络卡，收进衣兜。',['终端','联络卡','虚构的徽章'],['联络卡'],true);
  const last=await ledger();
  assert.deepEqual(last.changes.find(x=>x.entity_id===player).value.sort(),['终端','联络卡'].sort());
  assert.equal(last.changes.find(x=>x.entity_id==='mira').op,'unset');
  assert.match(await root.locator('.co-owner').innerText(),/正式登记 0 项.*剧情清单 2 项/);
  assert.doesNotMatch(await gear.innerText(),/护理|递出待接|虚构的徽章/);
  const beforeReload=(await logs()).length;
  const original=await chat(page);
  const name=await page.evaluate(()=>SillyTavern.getContext().getCurrentChatId());
  await page.reload({waitUntil:'domcontentloaded'});
  await ready(page);
  await page.evaluate(async name=>{
    const c=SillyTavern.getContext();
    if(c.characterId==null) await c.selectCharacterById(0);
    if(SillyTavern.getContext().getCurrentChatId()!==name) await (await import('/script.js')).openCharacterChat(name);
  },name);
  await sleep(1100);
  await waitIdle(page);
  await open();
  assert.deepEqual((await chat(page)).map(m=>m.mes),original.map(m=>m.mes));
  assert.deepEqual(await ledger(),last);
  assert.equal((await logs()).length,beforeReload);
  assert.match(await root.locator('.co-owner').innerText(),/正式登记 0 项.*剧情清单 2 项/);
  console.log('PASS',mobile?'mobile':'desktop','3 measured sends, reload without calls, options intact, offer/accept, cancel/remove/undo, zero assets');
} catch(e) {
  console.error('status',await page.evaluate(()=>window.CanonEngine?.engine?.status?.message?.slice(0,150)),(await root.textContent({timeout:1200}).catch(()=>''))?.slice(-310));
  throw e;
} finally { await browser.close(); }
