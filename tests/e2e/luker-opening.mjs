// M30.2 III. Use only with luker-lab in a disposable, isolated Luker and its mock.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { launch, waitIdle, mock, logs, packText, newChat, dismissLukerOnboarding, sleep } from './lib.mjs';
import { testSession, writes } from './luker-lab.mjs';

const mobile = !process.env.BENCH_PC, mode = mobile ? 'phone' : 'desktop';
const { browser, page, boot, current, context, open } = await testSession(async () => {
  const { browser } = await launch();
  const context = await browser.newContext(mobile
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
    : { viewport: { width: 1366, height: 888 } });
  const page = await context.newPage();
  page.setDefaultNavigationTimeout(80000);
  page.on('dialog', d => d.accept());
  return { browser, context, page };
});
const marker = '未来秘密Loom3721';
const data = JSON.parse(packText());
data.title = marker + '资料';
data.events.at(-1).title = marker + '未发生事件';
data.predicates.push({id:'location',description:'where',value_type:'entity_ref'});
const raw = JSON.stringify(data).replaceAll('"planet"','"world"');
const errors = [], saved = [];
page.on('pageerror', e => { console.error('page error',e.stack?.slice(0,480)); errors.push(e.message.slice(0,200)); });
page.on('response', r=>{ if(r.status()>=500) console.error('host error',new URL(r.url()).pathname,r.status()); });
page.on('request', req => { if (writes.test(new URL(req.url()).pathname)) saved.push(req.url()); });
const tap = link => mobile ? link.tap() : link.click();
const box = id => page.locator('#ce-' + id);
const root = box('unified-console');
const aim = key => root.locator('[data-ucon-act="'+key+'"]').first();
const fold = root.locator('[data-ucon-fold="saveMaint"]');
const item = key => fold.locator('[data-ucon-act="'+key+'"]');
const tab = name => tap(root.locator('[data-ucon-tab="'+name+'"]:visible').first());
const shot = async label => {
  if (process.env.LAB) await page.screenshot({path:join(process.env.LAB,mode+'-'+label+'.png')});
};
const menu = async () => {
  if (!await root.isVisible()) {
    if (await page.locator('#canon-engine-top-button').isVisible()) await tap(page.locator('#canon-engine-top-button'));
    else { await tap(page.locator('#extensionsMenuButton')); await tap(page.locator('#ce-wand-menu-item')); }
    if (await page.locator('#ce-hub[open]').count()) await tap(page.locator('#ce-hub [data-act="open-unified-console"]'));
  }
  await tab('play');
};
const opened = () => fold.evaluate(d=>d.open);
const maintain = async () => {
  await menu();
  if (!await opened()) await tap(fold.locator('summary'));
};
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
const wiz=box('binding'), upd=box('update-pack');
const next=key=>root.locator('[data-start-next="'+key+'"]').waitFor({timeout:4000});
const choose=async(key,text)=>{
  const [pick]=await Promise.all([page.waitForEvent('filechooser'),tap(aim(key))]);
  await pick.setFiles({name:'demo.canon.json',mimeType:'application/json',buffer:Buffer.from(text)});
};
const snapshot=()=>page.evaluate(()=>{
  const c=CanonEngine.engine.campaign();
  return {
    story:SillyTavern.getContext().chat.map(m=>m.mes), branch:c?.branchId,
    tick:c?.binding.startTick, skipped:c?.binding.takeoverBaselineIds, hash:c?.packHash,
    manual:JSON.stringify(c?.manualRecords), past:c?.bootstrapRecords.filter(x=>x.packEventId).length,
    held:c ? [...(CanonEngine.engine.pack().referenceOnly ?? [])] : [],
  };
});
const setup=async(stage)=>{
  await page.evaluate(async stage=>{
    const c=SillyTavern.getContext(), ch=c.characters[c.characterId], settings=c.extensionSettings.canonEngine;
    settings.ignoreFirstMessage=stage===0;
    if(!stage)settings.taskProfileId='';
    // The disposable account may already have a saved recommendation for the stock card.
    // Keep the synthetic tutorial distinct from the stock definition used by the final reuse check.
    ch.data.description='独立的开局向导测试卡';
    ch.data.extensions={...ch.data.extensions,world:''};
    ch.data.character_book={entries:stage>=2
      ? [{id:1,keys:['海'],content:'近海',comment:'近海',enabled:true},{id:2,keys:['岛'],content:'岛屿',comment:'岛屿',enabled:false}] : []};
    ch.data.alternate_greetings=stage>=2?['另一种开场']:[];
    const msg=stage===3?'请先捏人，选择世界观。<status>体力</status><selection>开局</selection>':'晨光照亮海面。';
    c.chat[0].mes=msg;
    c.chat[0].swipes=[msg];
    await c.saveChat();
  },stage);
  await sleep(440);
  await menu();
};
const confirm=()=>tap(wiz.locator('.canon-confirm'));
const closePreview=async()=>{await tap(wiz.locator('.canon-modal-x'));await root.waitFor();};
const finish=async()=>{
  await wiz.locator('.canon-follow').waitFor({timeout:14000});
  await tap(wiz.locator('.canon-modal-x'));
  await waitIdle(page);
};
const fit=async selector=>{
  if(!mobile)return;
  for(const [width,height] of [[320,568],[780,352],[390,844]]){
    await page.setViewportSize({width,height});
    await sleep(140);
    const bounds=await selector.evaluate(el=>{
      const rect=el.getBoundingClientRect();
      return [rect.left,rect.right-innerWidth,el.scrollWidth-el.clientWidth];
    });
    assert.ok(bounds[0]>=-2 && bounds[1]<=2 && bounds[2]<=2,JSON.stringify({width,bounds}));
  }
};
const noModel=async()=>assert.equal((await logs()).length,0,'model call');
let step='';
try {
  await page.addInitScript(()=>{window.showSaveFilePicker=undefined;});
  await boot();
  page.setDefaultTimeout(8000);
  await mock('/control',{clearLogs:true});
  step='empty, no connection';
  await setup(0);
  await next('connection');
  const missingConnection=saved.length;
  await tap(aim('chat-only-bind'));
  await confirm();
  assert.match(await wiz.locator('.canon-wizard-status').innerText(),/分析连接/);
  await closePreview();
  assert.equal(saved.length,missingConnection);
  await root.locator('[data-ucon-global-set="taskProfileId"]').selectOption('__chat__');
  await next('chat-only-bind');
  assert.match(await root.innerText(),/0 条有效消息/);
  let before=saved.length;
  await tap(aim('chat-only-bind'));
  await wiz.waitFor();
  assert.equal(await wiz.locator('input[name="ce-takeover-scope"]').count(),0);
  await closePreview();
  assert.equal(saved.length,before);
  step='one greeting';
  await setup(1);
  await next('chat-only-bind');
  await tap(aim('chat-only-bind'));
  await wiz.waitFor();
  assert.equal(await wiz.locator('input[name="ce-takeover-scope"]').count(),2);
  await closePreview();
  step='worldbook';
  await setup(2);
  await next('atlas');
  assert.match(await root.innerText(),/候选/);
  step='creation';
  await setup(3);
  await next('later');
  assert.match(await root.innerText(),/状态栏/);
  await fit(root.locator('.ce-start'));
  await shot('start');
  before=saved.length;
  await tap(aim('later'));
  await root.waitFor({state:'detached'});
  assert.equal(saved.length,before);
  assert.equal((await current(page)).bound,false);
  await noModel();
  console.log('PASS',mode,'empty / inline connection / greeting / book / setup defer');
  step='multi-world';
  await append(14);
  await menu();
  await next('world-profiles');
  await tap(aim('world-profiles'));
  await tap(box('world-profiles').locator('[data-wp="close"]').first());
  await root.waitFor();
  before=saved.length;
  await tap(aim('chat-only-bind'));
  await wiz.waitFor();
  assert.equal(await wiz.locator('input[name="ce-takeover-scope"]').count(),3);
  assert.ok(await wiz.locator('input[value="latest"]').isChecked());
  await tap(wiz.locator('input[value="recent"]'));
  await closePreview();
  await tap(aim('chat-only-bind'));
  await wiz.waitFor();
  await wiz.locator('.canon-start').fill('D1 11:00');
  await confirm();
  await wiz.locator('.canon-wizard-status').filter({hasText:'请先确认当前世界'}).waitFor();
  assert.equal(saved.length,before);
  await tap(wiz.locator('[data-confirm-world]'));
  await shot('world-check');
  const old=await snapshot();
  await confirm();
  await finish();
  const base=await snapshot();
  assert.deepEqual(base.story,old.story);
  assert.equal(base.skipped.length,15);
  assert.equal(base.tick,2100);
  await noModel();
  console.log('PASS',mode,'15 / profile / review / skip with no model');
  step='hand correction';
  assert.equal(await page.evaluate(()=>CanonEngine.engine.correctByHand([
    {entityId:'world',predicate:'exists',text:'false'},
  ])),'recorded');
  await waitIdle(page);
  const initial=await snapshot(), name=(await current(page)).name;
  assert.ok(initial.manual.length>2);
  step='supplement';
  await menu();
  await tab('world');
  assert.match(await aim('update').innerText(),/补充原作/);
  before=saved.length;
  // Incompatible file deliberately lacks the entity used by the hand correction.
  await choose('update',JSON.stringify(data));
  const preview=upd.locator('[data-update-continuity]');
  await preview.waitFor();
  assert.ok(await preview.locator('[role="alert"]').count());
  assert.ok(await upd.locator('.canon-apply').isDisabled());
  assert.ok(await upd.locator('.canon-exp').isDisabled());
  await tap(upd.locator('.canon-modal-x'));
  await root.waitFor();
  assert.deepEqual(await snapshot(),initial);
  assert.equal(saved.length,before);
  console.log('PASS',mode,'wrong file would orphan correction, stopped before writing');
  await choose('update',raw);
  await preview.waitFor();
  assert.match(await preview.innerText(),/手动记录 1 条/);
  assert.match(await preview.innerText(),/未写进开局经历/);
  assert.ok(!(await upd.evaluate(el=>el.outerHTML)).includes(marker));
  await fit(preview);
  await shot('supplement');
  await tap(upd.locator('.canon-modal-x'));
  await root.waitFor();
  assert.equal(saved.length,before);
  assert.deepEqual(await snapshot(),initial);
  await choose('update',raw);
  await preview.waitFor();
  const [file]=await Promise.all([page.waitForEvent('download'),tap(upd.locator('.canon-exp'))]);
  const bak=JSON.parse(await readFile(await file.path(),'utf8'));
  assert.deepEqual(bak.campaign.manualRecords,JSON.parse(initial.manual));
  const ack=upd.locator('[data-upd-dl-ack]'), apply=upd.locator('.canon-apply'), review=upd.locator('[data-upd-review]');
  await tap(ack);
  assert.ok(await apply.isDisabled());
  await tap(review);
  assert.ok(await apply.isEnabled());
  await tap(review);
  assert.ok(await apply.isDisabled());
  await tap(review);
  assert.equal(saved.length,before);
  await tap(apply);
  await upd.waitFor({state:'detached'});
  await waitIdle(page);
  const after=await snapshot();
  assert.notEqual(after.hash,initial.hash);
  assert.deepEqual({...after,hash:initial.hash,held:[]},initial);
  assert.deepEqual(after.held,['medic-ambush']);
  assert.equal(after.past,0);
  await noModel();
  console.log('PASS',mode,'preview / cancel / private backup / double check / no retroactive events');
  step='reload and rollback';
  await open(page,name);
  assert.deepEqual(await snapshot(),after);
  await maintain();
  await tap(item('rollback-upgrade'));
  const rollback=box('rollback-upgrade');
  await rollback.waitFor();
  if (await rollback.locator('[data-rb-discard-ack]').count()) await tap(rollback.locator('[data-rb-discard-ack]'));
  await tap(rollback.locator('[data-rb-confirm]'));
  await rollback.waitFor({state:'detached'});
  await waitIdle(page);
  assert.deepEqual(await snapshot(),initial);
  await noModel();
  console.log('PASS',mode,'reload / rollback retained story, branch, manual and scope');
  step='reuse';
  await newChat(page);
  await dismissLukerOnboarding(page);
  await menu();
  await choose('enable',raw);
  await wiz.waitFor();
  assert.ok(!(await wiz.evaluate(el=>el.outerHTML)).includes(marker));
    await wiz.locator('[data-remember-material]').check();
  await confirm();
  await finish();
  const other=await snapshot();
  assert.equal(other.hash,after.hash);
  await newChat(page);
  await dismissLukerOnboarding(page);
  await menu();
  await next('reuse');
  before=saved.length;
  await tap(root.locator('[data-opening-pack]'));
  await wiz.waitFor();
  await closePreview();
  assert.equal(saved.length,before);
  assert.equal((await current(page)).bound,false);
  await noModel();
  assert.deepEqual(errors,[]);
  console.log('PASS',mode,'second chat reuses only verified same-card material, preview stays free');
} catch(e){
  console.error(step,e.stack,await current(page));
  console.error((await page.locator('.canon-modal:visible,dialog[open]').last().innerText({timeout:500}).catch(()=>'' )).slice(0,930));
  await shot('opening-failed');
  throw e;
} finally {await browser.close();}
