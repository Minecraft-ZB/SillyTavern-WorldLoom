// Disposable Luker. Network boundary is real, only the optional jobs service
// and its capability response are simulated. No start plan may be sent.
import assert from 'node:assert/strict';
import { writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { launch, logs, sleep } from './lib.mjs';
import { testSession } from './luker-lab.mjs';

const mobile = !process.env.BENCH_PC, mode = mobile ? 'phone' : 'desktop';
const { browser, page, boot, current, open } = await testSession(async () => {
  const { browser } = await launch();
  const context = await browser.newContext(mobile
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
    : { viewport: { width: 1366, height: 888 } });
  const page = await context.newPage();
  page.setDefaultNavigationTimeout(80000);
  page.on('dialog', d => d.accept());
  return { browser, context, page };
});
const errors = [];
page.on('pageerror', e => { console.error('page error',e.stack?.slice(0,480)); errors.push(e.message.slice(0,200)); });
page.on('response', r=>{ if(r.status()>=500) console.error('host error',new URL(r.url()).pathname,r.status()); });

const tap = link => mobile ? link.tap() : link.click();
const box = id => page.locator('#ce-' + id);
const root = box('unified-console');
const aim = key => root.locator('[data-ucon-act="'+key+'"]').first();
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

const tasks=box('tasks'),server=tasks.locator('#tc-server');
const btn=action=>tasks.locator('[data-task="'+action+'"]');
const press=action=>tap(btn(action));
const show=async()=>{await menu();await tap(aim('tasks'));await tasks.waitFor();};
const twice=op=>btn(op).evaluate(b=>{b.click();b.click();});
const verify=async re=>server.filter({hasText:re}).waitFor({timeout:9500});
const calls=[];
const writes=()=>calls.filter(x=>x.action!=='status');
const job={id:'SERIAL',epoch:5,phase:'running',kind:'read',total:8,done:3,failed:0,calls:6,limit:25,spent:0.003,unknown:1,
  retries:1,title:'PRIVATE',message:'PRIVATE',active:{},errors:[],models:[]};
let pending=[],lost=false;
const state=()=>({version:1,rev:'123',job,pending});
await page.route('**/dist/checkpoint.local.json*',r=>r.fulfill({json:{universal:true,version:2}}));
await page.route('**/api/plugins/canon-memory/capabilities*',r=>r.fulfill({json:{version:2,namespace:'a'.repeat(64)}}));
await page.route('**/api/plugins/canon-memory/jobs',async r=>{
  const body=r.request().postDataJSON();
  calls.push(body);
  if(body.action!=='status'){
    if(body.epoch!==job.epoch||body.id!==job.id||!body.space||body.space!==calls[0].space)
      return r.fulfill({status:409,json:{error:'stale'}});
    if(body.action==='pause'){job.phase='paused';pending=['read:PRIVATE'];}
    if(body.action==='resume'){job.phase='running';job.epoch++;pending=[];}
    if(body.action==='cancel')job.phase='cancelled';
    if(lost){lost=false;return r.abort();}
  }
  return r.fulfill({json:state()});
});
try{
  await boot();page.setDefaultTimeout(12500);
  const chat=(await current(page)).name;
  if(process.env.LAB){
    const snapshot=await page.evaluate(()=>{
      const c=SillyTavern.getContext();
      const symbols={'SillyTavern.getContext':SillyTavern.getContext,getRequestHeaders:c.getRequestHeaders,
        getCurrentChatId:c.getCurrentChatId,saveChat:c.saveChat,'HTMLDialogElement.showModal':HTMLDialogElement.prototype.showModal,
        'IndexedDB.open':indexedDB.open,'AbortController':AbortController};
      return {schemaVersion:1,versions:{},capturedAt:new Date().toISOString(),symbols:Object.keys(symbols).filter(k=>typeof symbols[k]==='function')};
    });
    await writeFile(join(process.env.LAB,mode+'-capabilities.json'),JSON.stringify(snapshot));
  }
  await show();await verify(/运行中/);assert.equal(writes().length,0);
  assert.match(await server.innerText(),/旧记录.+未分开报价与估算/);
  await twice('server-pause');await verify(/已暂停/);
  assert.deepEqual(writes().map(x=>x.action),['pause']);
  await press('server-resume');assert.match(await tasks.locator('aside').innerText(),/重复计费/);
  assert.doesNotMatch(await tasks.innerText(),/PRIVATE|SERIAL/);
  await shot('tasks-server');await press('back');
  await open(page,chat);await show();await verify(/已暂停/);
  assert.equal(writes().length,1);
  console.log('PASS',mode,'reconnect to paused job, never resubmit, hidden titles, verified confirmation');
  await press('server-resume');
  pending=['read:CHANGED'];
  await press('yes');await verify(/未能确认/);
  assert.equal(writes().length,1);
  await press('refresh');await verify(/已暂停/);
  await press('server-resume');await twice('yes');await verify(/运行中/);
  assert.deepEqual(writes()[1].confirm,['read:CHANGED']);
  console.log('PASS',mode,'new pending set requires a new confirmation, one verified resume');
  lost=true;await press('server-pause');await verify(/未能确认/);
  await sleep(500);
  assert.equal(writes().length,3);
  await press('refresh');await verify(/已暂停/);
  await press('server-cancel');await press('yes');await verify(/已结束/);
  assert.deepEqual(writes().map(x=>x.action),['pause','resume','pause','cancel']);
  assert.equal((await logs()).length,0);
  assert.deepEqual(errors,[]);
  console.log('PASS',mode,'lost acknowledgement, status refresh only, stop preserved plan results, zero model calls');
  // Replay only the sanitized bill captured by the isolated PG fixture.
  if(process.env.WL_TEST_FEE_REPLAY==='1'){
    const text=await readFile(join(process.env.LAB,'pg-status.json'),'utf8');
    const {jobs,lines}=JSON.parse(text.replace(/^\uFEFF/,''));
    Object.assign(job,jobs[0]);
    await press('refresh');await verify(/缓存命中 600/);
    const report=await server.innerText();
    for(const line of lines)assert.ok(report.includes(line),report);
    assert.match(report,/已报告 \$0\.010000/);assert.match(report,/费用未知 1 次/);assert.match(report,/估算 \$/);
    assert.doesNotMatch(report,/钟楼|PRIVATE|deepseek/);
    await server.evaluate(el=>el.scrollIntoView({block:'center'}));
    await shot('fees');
    assert.ok(await server.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    assert.equal(writes().length,4);assert.equal((await logs()).length,0);assert.deepEqual(errors,[]);
    console.log('PASS',mode,'PostgreSQL fee replay, reported / estimate / missing, token and cache totals, private book title hidden.');
  }
}catch(e){
  await shot('server-error').catch(()=>{});
  console.error(calls.map(x=>x.action));throw e;
}finally{await browser.close();}
