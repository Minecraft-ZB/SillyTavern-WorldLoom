// Disposable Luker with scripted model responses. No existing accounts or packs.
import assert from 'node:assert/strict';
import { launch, dismissLukerOnboarding, sleep, newChat, waitIdle, logs, mock, ST_URL, packText, bind, send, chat } from './lib.mjs';
import { ready } from './luker-lab.mjs';

const { browser } = await launch();
const mobile = !process.env.BENCH_PC;
const context = await browser.newContext(mobile ? {viewport:{width:390,height:844},isMobile:true,hasTouch:true} : {viewport:{width:1400,height:1000}});
const page = await context.newPage();
page.on('dialog', d => d.accept());
const errors=[]; page.on('pageerror', e => errors.push(e.message.slice(0,160)));
const root = page.locator('#ce-overview');
const click = el => mobile ? el.tap({timeout:6000}) : el.click({timeout:6000});
async function menu(p) {
  await p.locator('#extensionsMenuButton').click({timeout:5000});
  await p.locator('#ce-wand-menu-item').click({timeout:5000});
  if(await p.locator('#ce-hub[open]').count())await p.locator('#ce-hub [data-act="open-unified-console"]').click({timeout:5000});
  const root=p.locator('#ce-unified-console');
  await root.waitFor({timeout:5000});
  const play=root.locator('[data-ucon-tab="play"]:visible').first();
  if(await play.isVisible())await play.click();
  return root;
}
async function toggleSpoilers(enabled) {
  const root=await menu(page);
  await root.locator('[data-ucon-act="toggle-spoilers"]').first().click({timeout:5000});
  await page.waitForFunction(v=>CanonEngine.engine.campaign().uiPreferences.spoilers===v,enabled,{timeout:5000});
  await waitIdle(page);
  await root.locator('[data-ucon-act="close"]').click({timeout:5000});
}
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
  const reply='Mira 端来一份蓝莓早餐。她答应去银塔接应。';
  const scene={present:['mira'],scene_entities:['mira','harbor']};
  const event=(title,quote)=>({ref:title.includes('早餐')?'meal':'meet',title,account:quote,quote,actors:['mira'],
    affected:[],locations:['harbor'],causes:[],ref_phrases:[],origin:'gm',visibility:'public',knowers:['mira']});
  await mock('/control',{clearLogs:true,mainQueue:[reply],taskRules:[{task:'evaluate',patch:{
    ...scene,occurrences:[event('蓝莓早餐','Mira 端来一份蓝莓早餐。'),event('答应去银塔接应','她答应去银塔接应。')]}
  }]});
  await send(page,'先问问 Mira 接下来的安排。');
  const snapshot=()=>page.evaluate(()=>{
    const e=CanonEngine.engine,c=e.campaign();
    return {history:[...e.current.index.state.occurrences.values()].map(o=>o.title),revision:c.revision,
      changes:(c.manualRecords||[]).filter(m=>m.record.correction?.memory).map(m=>m.record.correction.memory),
      phase:e.status.phase,spoilers:c.uiPreferences.spoilers};
  });
  const initial=await snapshot();
  assert.ok(initial.history.includes('蓝莓早餐'),JSON.stringify(initial));
  assert.equal(initial.phase,'idle');
  const count=(await logs()).length;
  const original=(await chat(page)).map(m=>m.mes);
  const panel=root.locator('[data-peek-memory]');
  async function peek(){
    if (await root.locator('[data-open]').isVisible()) await click(root.locator('[data-open]'));
    await click(root.locator('[data-cast-id="mira"]').first());
    await root.locator('[data-peek-name]').waitFor({state:'visible',timeout:5000});
  }
  async function reveal(){
    if (!await panel.evaluate(d=>d.open)) await click(panel.locator('summary'));
    await panel.locator('[data-memory-ability]').waitFor({timeout:4000});
  }
  const act=key=>panel.locator('[data-memory-action="'+key+'"]').first();
  const apply=async(key,n)=>{
    await click(act(key));
    await click(panel.locator('[data-memory-apply]'));
    await page.waitForFunction(n=>CanonEngine.engine.campaign().manualRecords?.filter(m=>m.record.correction?.memory).length===n,n,{timeout:6500});
    await waitIdle(page);
    await reveal();
  };
  if(initial.spoilers) await toggleSpoilers(false);
  await peek();
  assert.equal(await panel.count(),0);
  await click(root.locator('[data-peek-close]'));
  await toggleSpoilers(true);
  await peek(); await reveal();
  assert.match(await panel.innerText(),/第 \d+ 楼.*记得细节/);
  const beforeCancel=await snapshot();
  await panel.locator('[data-memory-ability]').selectOption('1');
  await click(act('ability'));
  await click(panel.locator('[data-memory-cancel]'));
  assert.deepEqual(await snapshot(),beforeCancel);
  await apply('ability',1);
  assert.match(await panel.innerText(),/当前记性 · 过目不忘/);
  await panel.locator('[data-memory-search]').fill('蓝莓');
  await apply('block',2);
  assert.match(await panel.innerText(),/已封存/);
  assert.deepEqual((await snapshot()).history,initial.history);
  assert.deepEqual((await chat(page)).map(m=>m.mes),original);
  console.log('PASS blind panel absent, entered full mode, cancel, profile, anchored seal, unchanged source');
  const name=await page.evaluate(()=>SillyTavern.getContext().getCurrentChatId());
  await page.reload({waitUntil:'domcontentloaded'});
  await ready(page);
  await page.evaluate(async name=>{
    if(SillyTavern.getContext().characterId==null) await SillyTavern.getContext().selectCharacterById(0);
    if(SillyTavern.getContext().getCurrentChatId()!==name) await (await import('/script.js')).openCharacterChat(name);
  },name);
  await sleep(1100);await waitIdle(page);
  assert.equal((await snapshot()).changes.length,2);
  await peek(); await reveal();
  assert.match(await panel.innerText(),/已封存/);
  await apply('release',3);
  assert.doesNotMatch(await panel.locator('[data-memory-hits]').innerText(),/已封存/);
  await apply('undo',2);
  assert.match(await panel.innerText(),/已封存/);
  assert.deepEqual((await chat(page)).map(m=>m.mes),original);
  assert.equal((await logs()).length,count);
  console.log('PASS reload, release and undo affected only one memory, zero model requests on edits');
  await click(root.locator('[data-peek-close]'));
  await toggleSpoilers(false);
  async function ask(){
    const main='Mira 停下来想了想。';
    await mock('/control',{mainQueue:[main],clearLogs:true,taskRules:[{task:'evaluate',patch:{...scene,occurrences:[]}}]});
    await send(page,'Mira，还记得那次蓝莓早餐和银塔接应的约定吗？');
    const req=await logs();
    const mainReq=req.filter(r=>r.type==='main');
    assert.equal(mainReq.length,1);
    const text=JSON.stringify(mainReq[0].messages);
    assert.match(text,/人物回想/);
    return text;
  }
  const sealed=await ask();
  assert.match(sealed,/这段已封存/);
  assert.match(sealed,/按原约核对/);
  console.log('PASS next story request respected seal and separate promise');
  await toggleSpoilers(true);await peek();await reveal();
  await apply('release',3);
  await click(root.locator('[data-peek-close]'));
  await toggleSpoilers(false);
  const released=await ask();
  assert.doesNotMatch(released,/这段已封存/);
  assert.match(released,/Mira·记得/);
  assert.deepEqual(errors,[]);
  console.log('PASS',mobile?'390x844 touch':'desktop','next story request after release and zero page errors');
} catch (e) {
  console.log('panel', (await root.locator('[data-peek]').textContent({timeout:900}).catch(()=>''))?.slice(-540));
  throw e;
} finally { await browser.close(); }
