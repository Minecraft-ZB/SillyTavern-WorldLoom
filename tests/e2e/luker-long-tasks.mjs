import assert from 'node:assert/strict';
import { testSession } from './luker-lab.mjs';
import { logs, mock, sleep } from './lib.mjs';

const { browser, page, boot, open, current } = await testSession();
page.setDefaultTimeout(8500);
const callCount = async () => (await logs()).length;
const studio = page.locator('#ce-studio');
const click = key => studio.locator('[data-do="'+key+'"]').first().click();
const yes = name => studio.locator('.ws-layer').getByRole('button',{name,exact:true}).click();
const footer = studio.locator('footer span');
const wait = async () => {
  await studio.locator('main:not([inert])').waitFor({timeout:18000});
  console.log((await footer.innerText()).slice(0,145));
};
const report = () => studio.locator('.ws-message').innerText();
const start = async (deep=false) => {
  await click('extract');
  assert.match(await report(),deep?/合计最多 48 次/:/合计最多 3 次/);
  assert.match(await report(),/费用/);
  await yes('开始整理');
};
const setup = async () => {
  await page.waitForFunction(()=>!!document.querySelector('[data-act=studio]'));
  await page.evaluate(()=>document.querySelector('[data-act=studio]').click());
  await studio.waitFor();
};
async function input(label, deep=false) {
  await page.fill('#ws-text',label+'：林岚在钟楼遇到了钟楼学会。');
  await click('paste');
  await studio.locator('#ws-count').selectOption('0');
  await studio.locator('#ws-deep').setChecked(deep);
}
const disk = () => page.evaluate(async()=>{
  const idx=await fetch('/user/files/canon-studio-index-v2.json',{cache:'no-store'});
  if(!idx.ok)throw Error('missing draft index '+idx.status);
  const {rows,owner}=await idx.json();
  const res=await fetch('/user/files/'+rows[0].file,{cache:'no-store'});
  if(!res.ok)throw Error('missing draft '+res.status);
  const body=await res.json(), {draft}=body;
  if(body.owner!==owner || body.row.rev!==rows[0].rev)throw Error('mismatched checkpoint');
  return {passages:draft.passages.map(p=>p.status),events:draft.world.events.length,
    partial:Object.keys(draft.synthesis??{}).length,applied:!!draft.dossier?.synthesizedAt};
});
const passage=JSON.stringify({events:[{title:'钟楼',day:0,time:'08:30',when:'',dayExact:false,timeExact:false,
  people:['林岚'],places:['钟楼'],course:'林岚在钟楼遇到了钟楼学会。',result:'两方会面。',quote:'林岚在钟楼遇到了钟楼学会'}]});
const prepare = async (mainQueue, mainDelayMs=0) => mock('/control',{mainQueue,mainDelayMs,clearLogs:true});
const rejectAt = new Set();
let uploads=0;
await page.route('**/api/files/upload', async r=>{
  if(/^canon-studio-[a-f0-9]{24}-[a-f0-9]{24}-[01]\.json$/.test(r.request().postDataJSON().name) && rejectAt.has(++uploads)) {
    return r.fulfill({status:503,json:{error:'lab write denied'}});
  }
  return r.fallback();
});
try {
  await boot();
  const chat = (await current(page)).name;
  await setup();
  await input('片段一');
  await prepare(['{"events":',passage]);
  await start();
  await wait();
  assert.equal(await callCount(),2);
  assert.deepEqual((await disk()).passages,['done']);
  console.log('PASS one malformed reply repaired once and persisted to the Luker account.');
  await page.setViewportSize({width:390,height:844});
  const pane0=()=>studio.locator('nav button[data-pane="0"]').click();
  const restore=async()=>{
    await open(page,chat);
    await setup();
    await click('load');
    await studio.getByRole('button',{name:/^查看全部草稿/}).click();
    await studio.locator('.ws-options button[data-action="0"]').click();
    await yes('继续编辑');
    await pane0();
  };
  await pane0();await input('片段二');
  await prepare([passage]);
  rejectAt.add(uploads+2);
  await start();await wait();
  assert.match(await footer.innerText(),/补存/);
  assert.equal(await callCount(),1);
  assert.deepEqual((await disk()).passages,['done','ready']);
  const [download]=await Promise.all([
    page.waitForEvent('download'),(async()=>{await click('rescue');await yes('下载文件');})(),
  ]);
  const rescued=JSON.parse(await (await import('node:fs/promises')).readFile(await download.path(),'utf8'));
  assert.equal(rescued.draft.world.events.length,2);
  await click('saveOnly');await wait();
  assert.equal(await callCount(),1);
  assert.deepEqual((await disk()).passages,['done','done']);
  console.log('PASS rejected final upload, rescued both events and save-only without new request.');
  await input('片段三',true);
  const deep=JSON.stringify({...JSON.parse(passage),dossier:{
    characters:[{name:'林岚',roles:['调查员'],personality:['冷静']}],
    orgs:[{name:'钟楼学会',summaries:['调查机关'],members:['林岚']}],
  }});
  const person=JSON.stringify({characters:[{name:'林岚',static_description:'冷静的调查员。'}]});
  const org=JSON.stringify({orgs:[{name:'钟楼学会',static_description:'地方调查机关。'}]});
  await prepare([deep,person,org]);
  rejectAt.add(uploads+3);
  await start(true);await wait();
  assert.match(await footer.innerText(),/补存/);
  assert.equal(await callCount(),2);
  assert.equal((await disk()).partial,0);
  await click('saveOnly');await wait();
  assert.equal((await disk()).partial,1);
  assert.equal(await callCount(),2);
  await restore();
  assert.equal(await callCount(),2);
  await click('synthesize');await yes('开始深度合成');await wait();
  assert.equal(await callCount(),3);
  assert.equal((await disk()).applied,true);
  assert.equal((await disk()).partial,0);
  assert.ok(JSON.stringify((await logs()).at(-1)).includes('组织'));
  console.log('PASS synthesis checkpoint interrupted and recovered, only remaining organization was requested.');
  await input('片段四');
  await prepare([passage]);
  rejectAt.add(uploads+2);
  await start();await wait();
  assert.match(await footer.innerText(),/补存/);
  assert.equal((await disk()).events,3);
  assert.equal(await callCount(),1);
  await restore();
  await start();await wait();
  assert.match(await footer.innerText(),/复用 1 次/);
  assert.equal(await callCount(),1);
  assert.equal((await disk()).events,4);
  console.log('PASS reload before materialization, cached model answer applied with zero re-dispatch.');
  await pane0();
  await input('片段五');
  await prepare([passage],2600);
  await start();
  for(let i=0;i<80&&!(await callCount());i++)await sleep(100);
  assert.equal(await callCount(),1);
  await click('stop');await wait();await sleep(2800);
  assert.equal(await callCount(),1);
  assert.equal((await disk()).events,4);
  await restore();
  assert.equal(await callCount(),1);
  page.removeAllListeners('dialog');
  let declined=0;
  page.on('dialog',async d=>{if(d.message().includes('重复费用'))declined++;await d.dismiss();});
  await start();await wait();
  assert.equal(declined,1);
  assert.equal(await callCount(),1);
  assert.equal((await disk()).events,4);
  console.log('PASS in-flight stop, late response and reopen, declined uncertain retry with zero repeat requests.');
  await page.evaluate(()=>{
    const c=SillyTavern.getContext();
    const data=c.characters[c.characterId].data;
    data.extensions.world='';
    data.character_book={entries:[{id:1,uid:1,comment:'人物 · 林岚',keys:['林岚'],content:'林岚在钟楼学会工作。',enabled:true,constant:true}]};
  });
  await click('atlas');
  const atlas=page.locator('#ce-atlas');
  const cmd=key=>atlas.locator('[data-do="'+key+'"]').first().evaluate(e=>e.click());
  const msg=atlas.locator('footer span').first();
  await atlas.waitFor();
  await msg.filter({hasText:/扫描完成/}).waitFor();
  console.log('scanned',await msg.innerText());
  const row=JSON.stringify({entries:[{id:1,items:[{kind:'person',name:'林岚',text:'林岚在钟楼学会工作。',quote:'林岚在钟楼学会工作。'}]}]});
  const review=JSON.stringify({reviews:[{id:1,issues:[]}]});
  await prepare([row,review]);
  // Reject exactly one materialized result commit, after the provider replied.
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(data,key){
      if(String(key).startsWith('atlas-v1:') && Object.values(data).some(b=>b?.reviewed)) {
        IDBObjectStore.prototype.put=put;
        throw new Error('isolated cache rejection');
      }
      return put.apply(this,arguments);
    };
  });
  await cmd('run');
  await atlas.locator('.ws-layer:not([hidden])').waitFor();
  assert.match(await atlas.locator('.ws-message').innerText(),/最多/);
  await cmd('yes');
  await atlas.locator('[data-do=stop]').waitFor({state:'hidden',timeout:20000});
  console.log('atlas',await msg.innerText());
  assert.equal(await callCount(),2);
  assert.match(await msg.innerText(),/未确认保存/);
  const save=atlas.locator('[data-do=saveResults]');
  await save.click();
  await msg.filter({hasText:/补存成功/}).waitFor();
  assert.equal(await callCount(),2);
  assert.ok(await page.evaluate(()=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('canon-world-studio-v1',1);
    req.onsuccess=()=>{
      const op=req.result.transaction('drafts').objectStore('drafts').openCursor();
      op.onsuccess=()=>{
        const c=op.result;
        if(!c)return resolve(false);
        if(String(c.key).startsWith('atlas-v1:')&&Object.values(c.value).some(b=>b.reviewed))return resolve(true);
        c.continue();
      };
      op.onerror=()=>reject(op.error);
    };
  })));
  console.log('PASS worldbook rejected write and save-only, reviewed data in IndexedDB.');
  await cmd('run');
  await sleep(400);
  assert.equal(await callCount(),2);
  console.log('PASS isolated worldbook extraction and review, repeat run did not dispatch.');
} catch (e) {
  console.log('lab',await callCount(),uploads,await page.evaluate(()=>({
    account:!!SillyTavern.getContext().currentUser?.handle,
    buttons:[...document.querySelectorAll('[data-act*=studio],#ce-studio footer,#ce-atlas footer,.ws-layer:not([hidden])')].map(e=>e.innerText.slice(0,128)),
    toast:document.querySelector('.toast')?.innerText?.slice(0,120)
  })));
  throw e;
} finally {await browser.close();}
