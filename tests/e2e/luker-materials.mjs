// Requires a disposable Luker with only the lab card. Never point at a live Tavern.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { launch, waitIdle, mock, logs, packText, newChat, dismissLukerOnboarding, sleep } from './lib.mjs';
import { testSession, writes } from './luker-lab.mjs';

const mobile = !process.env.BENCH_PC, mode = mobile ? 'phone' : 'desktop';
const { browser, page, boot, current, context, open, isolate } = await testSession(async () => {
  const { browser } = await launch();
  const context = await browser.newContext(mobile
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
    : { viewport: { width: 1366, height: 888 } });
  const page = await context.newPage();
  page.setDefaultNavigationTimeout(80000);
  page.on('dialog', d => d.accept());
  return { browser, context, page };
});
const errors = [], saved = [];
page.on('pageerror', e => { console.error('page error',e.stack?.slice(0,480)); errors.push(e.message.slice(0,200)); });
page.on('response', r=>{ if(r.status()>=500) console.error('host error',new URL(r.url()).pathname,r.status()); });
page.on('request', req => { if (writes.test(new URL(req.url()).pathname)) saved.push(req.url()); });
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
const wiz=box('binding'), upd=box('update-pack');
const next=key=>root.locator('[data-start-next="'+key+'"]').waitFor({timeout:4000});
const choose=async(key,text)=>{
  const [pick]=await Promise.all([page.waitForEvent('filechooser'),tap(aim(key))]);
  await pick.setFiles({name:'demo.canon.json',mimeType:'application/json',buffer:Buffer.from(text)});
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
const index='canon-studio-index-v2.json', links='canon-material-links-v1.json';
const legacy='canon-world-studio-draft-v1.json';
const read=(file,p=page)=>p.evaluate(async filename=>{
  const res=await fetch('/user/files/'+filename,{cache:'no-store'});
  if(!res.ok)throw Error(filename+' '+res.status);
  return res.json();
},file);
const upload=async(name,obj)=>page.evaluate(async({name,data})=>{
  const r=await fetch('/api/files/upload',{method:'POST',headers:SillyTavern.getContext().getRequestHeaders(),body:JSON.stringify({name,data})});
  if(!r.ok)throw Error('seed failed '+r.status);
},{name,data:Buffer.from(JSON.stringify(obj)).toString('base64')});
const freshChat=async()=>{await newChat(page);await dismissLukerOnboarding(page);};
const studio=p=>p.locator('#ce-studio');
function actions(p){
  const ws=studio(p), title=ws.locator('#ws-title');
  const cmd=k=>tap(ws.locator('[data-do="'+k+'"]').first());
  const button=name=>ws.locator('.ws-layer').getByRole('button',{name,exact:typeof name==='string'});
  const yes=name=>tap(button(name));
  const saved=()=>ws.locator('footer span').filter({hasText:'账号草稿已保存'}).waitFor();
  async function start(){
    await p.waitForFunction(()=>!!document.querySelector('[data-act=studio]'));
    await p.evaluate(()=>document.querySelector('[data-act=studio]').click());
    await ws.waitFor();
  }
  return {ws,title,cmd,yes,button,start,saved,
    async pick(group){await cmd('load');await yes(group+' · 1 份');},
    async update(name){await title.fill(name);await cmd('save');await yes('确认更新本稿');},
    async copy(group){
      await cmd('copy');await ws.locator('#ws-group').fill(group);await yes('保存为副本');await saved();
    },
  };
}
const q=actions(page), {ws,title,cmd,yes,button}=q;
const review=box('material-review');
const reuse=root.locator('[data-opening-pack]');
const file=join(process.env.LAB||'.','for-restart-'+mode+'.json');
const check=async seed=>{
  await open(page,seed.name);
  await menu();
  await root.locator('[data-start-next="reuse"]').waitFor();
  assert.equal(await reuse.getAttribute('data-opening-pack'),seed.hash);
  assert.equal((await current(page)).bound,false);
  await shot('material-restart');
  await tab('world');
  await tap(root.locator('[data-ucon-act="studio"]:visible').first());
  await ws.waitFor();
  // The new chat can copy the first chat's draft but can edit the account-wide one.
  await q.pick(seed.group);assert.equal(await button('继续编辑').count(),0);
  await yes('从副本打开');await yes('从副本继续');
  await ws.locator(':scope > main:not([inert])').waitFor();
  assert.equal(await title.inputValue(),seed.title);
  const shared=seed.rows.find(x=>x.area==='account');
  await q.pick(shared.project);await yes('继续编辑');await yes('放弃并继续');
  await ws.locator(':scope > main:not([inert])').waitFor();
  assert.equal(await title.inputValue(),shared.title);
  const rows=(await read(index)).rows;
  for(const expected of seed.rows)assert.deepEqual(rows.find(x=>x.id===expected.id),expected);
  await noModel();
  assert.deepEqual(errors,[]);
  console.log('PASS',mode,'new browser retained verified recommendation, no auto-bind and correct independent drafts',seed.rows.length);
};
async function scenario(){
  await boot();await mock('/control',{clearLogs:true});
  const stamp=String(Date.now()).slice(-6);
  const group='潮汐计划'+stamp, group2='夜航计划'+stamp, same='海岸手记';
  const first=(await current(page)).name;
  let before=saved.length;
  await menu();await tab('world');
  await tap(root.locator('[data-ucon-act="studio"]:visible').first());
  await ws.waitFor();
  await title.fill(same);
  await ws.locator('#ws-text').fill('黎明，向导和船长从海湾启航。');
  await cmd('paste');await cmd('save');
  assert.equal(await ws.locator('#ws-area').inputValue(),'chat');
  await ws.locator('#ws-group').fill(group);
  await fit(ws.locator('.ws-layer article'));await shot('draft-save');
  await yes('保存为新草稿');await q.saved();
  const a=(await read(index)).rows[0];
  assert.equal(a.project,group);assert.equal(a.passages,1);
  const select=()=>ws.locator('#ws-file').setInputFiles({name:'海岸手记.txt',mimeType:'text/plain',buffer:Buffer.from('远山的灯塔亮了，码头上聚着好多人。')});
  await select();await button('导入新稿').waitFor();await yes('返回');
  assert.equal(await title.inputValue(),same);
  assert.equal((await read(index)).rows[0].rev,a.rev);
  await select();
  await ws.locator('#ws-group').fill(group2);
  await ws.locator('#ws-area').selectOption('account');
  await shot('draft-import');
  await yes('导入新稿');
  await title.fill(same);await cmd('save');
  assert.equal(await ws.locator('#ws-group').inputValue(),group2);
  assert.equal(await ws.locator('#ws-area').inputValue(),'account');
  await yes('保存为新草稿');await q.saved();
  const catalog=await read(index);
  const b=catalog.rows[0];
  assert.notEqual(a.id,b.id);assert.equal(a.title,b.title);
  assert.equal(b.area,'account');
  assert.match((await read(b.file)).draft.passages[0].body,/灯塔/);
  assert.match((await read(a.file)).draft.passages[0].body,/启航/);
  await cmd('load');await button(group+' · 1 份').waitFor();
  await yes(/^查看全部草稿/);
  await fit(ws.locator('.ws-layer article'));await shot('draft-list');await yes('返回');
  assert.equal(saved.length,before);
  console.log('PASS',mode,'two same-title manuscripts, import preview cancelled then independent ownership, no chat write');
  const old={version:1,owner:catalog.owner,draft:(await read(a.file)).draft};
  old.draft.world.title='旧版海图'+stamp;
  await upload(legacy,old);
  await cmd('load');await yes('旧版与应急草稿');await yes('旧版账号草稿 · '+old.draft.world.title);
  assert.equal(await button('继续编辑').count(),0);
  await ws.locator('#ws-group').fill('旧版另存'+stamp);
  await yes('从副本继续');await cmd('save');await yes('保存为新草稿');await q.saved();
  assert.deepEqual(await read(legacy),old);
  await q.pick(group);await yes('继续编辑');await ws.locator(':scope > main:not([inert])').waitFor();
  const other=await context.newPage();
  other.setDefaultTimeout(9500);other.on('pageerror',e=>errors.push(e.message));
  await open(other,first);
  const second=actions(other);
  await second.start();await second.pick(group);await second.yes('继续编辑');
  await second.ws.locator(':scope > main:not([inert])').waitFor();
  await q.update('海岸手记 · 正稿');await q.saved();
  await second.update('海岸手记 · 另一版');
  await second.ws.locator('footer span').filter({hasText:/其他页面/}).waitFor();
  if(process.env.LAB) await other.screenshot({path:join(process.env.LAB,mode+'-draft-conflict.png')});
  const written=(await read(index)).rows[0];
  assert.equal(written.id,a.id);assert.equal(written.title,'海岸手记 · 正稿');
  await second.cmd('load');await second.yes('旧版与应急草稿');
  await second.button(/^本机应急稿 · 海岸手记 · 另一版/).waitFor();await second.yes('返回');
  await second.copy('保留的另一版'+stamp);
  assert.equal((await read(index)).rows[0].title,'海岸手记 · 另一版');
  await other.close();
  await cmd('close');await ws.waitFor({state:'detached'});
  await freshChat();
  await q.start();await q.pick(group);
  assert.equal(await button('继续编辑').count(),0);
  await shot('draft-other');await yes('从副本打开');await yes('从副本继续');
  await cmd('save');await ws.locator('#ws-group').fill('新局'+stamp);await yes('保存为新草稿');await q.saved();
  const rows=(await read(index)).rows;
  assert.notEqual(rows[0].scope,a.scope);assert.notEqual(rows[0].id,a.id);
  assert.deepEqual(rows.find(x=>x.id===a.id),written);
  // The header stays usable to fold a busy task. Only the editor unlocks
  // after its asynchronous draft read. Force that gap even on fast machines.
  const target='**/user/files/'+b.file+'*';
  let reads=0;
  await page.route(target,async route=>{reads++;await sleep(350);await route.continue();});
  await q.pick(group2);await yes('继续编辑');await ws.locator(':scope > main:not([inert])').waitFor();
  await page.unroute(target);
  assert.equal(reads,1);
  assert.deepEqual((await read(index)).rows.find(x=>x.id===b.id),b);
  assert.equal(await title.inputValue(),same);
  await cmd('close');await ws.waitFor({state:'detached'});
  await noModel();
  console.log('PASS',mode,'v1 preserved, two actual tabs, stale save blocked, emergency + saved copy, two chats and account scope');

  const data=JSON.parse(packText());
  data.title='远海航记'+stamp;
  const raw=JSON.stringify(data);
  await menu();await choose('enable',raw);await wiz.waitFor();
  const remember=wiz.locator('[data-remember-material]');
  await remember.check();
  await tap(wiz.locator('.canon-confirm'));
  await wiz.locator('.canon-follow').waitFor({timeout:14000});
  assert.match(await wiz.locator('[data-material-saved]').innerText(),/已记住/);
  await tap(wiz.locator('.canon-modal-x'));await waitIdle(page);
  const hash=await page.evaluate(()=>CanonEngine.engine.campaign().packHash);
  const firstLink=await read(links);
  assert.ok(firstLink.links.some(x=>x.hash===hash && x.books));
  await freshChat();
  const name=(await current(page)).name;
  await menu();await next('reuse');
  before=saved.length;
  await tab('world');
  const reviewButton=root.locator('[data-material-hash="'+hash+'"]');
  await tap(reviewButton);
  const action=k=>review.locator('[data-material-action="'+k+'"]');
  await action('unlink').waitFor();
  await shot('material-review');
  await tap(review.locator('.canon-modal-x'));
  await root.waitFor();
  assert.deepEqual(await read(links),firstLink);
  await tab('world');await tap(reviewButton);
  await tap(action('unlink'));await root.waitFor();
  assert.ok(!(await read(links)).links.some(x=>x.hash===hash));
  await tab('world');await tap(reviewButton);await action('link').waitFor();
  assert.match(await review.innerText(),/归属待确认/);
  await tap(action('link'));await root.waitFor();
  const after=await read(links);
  assert.ok(after.links.some(x=>x.hash===hash && x.books));
  assert.equal(saved.length,before);
  assert.equal((await current(page)).bound,false);
  console.log('PASS',mode,'manual cancel / unlink / verified association, no campaign, file retained');
  await open(page,name);await menu();await next('reuse');
  assert.equal(await reuse.getAttribute('data-opening-pack'),hash);
  await page.evaluate(()=>{
    const c=SillyTavern.getContext();
    // A mounted external main book takes precedence over a dormant embedded copy.
    c.characters[c.characterId].data.extensions.world='';
    c.characters[c.characterId].data.character_book={entries:[{id:123,keys:['潮'],comment:'海图',enabled:true,content:'海图发生变动'}]};
  });
  await tap(reuse);
  await root.waitFor();
  await root.getByText('先核对变动的世界书',{exact:true}).waitFor();
  assert.equal(await reuse.count(),0);
  await shot('material-changed');
  assert.equal((await current(page)).bound,false);
  assert.deepEqual(await read(links),after);
  await open(page,name);
  const mask='**/user/files/canon-pack-*'+hash.slice(0,10)+'.json*';
  await page.route(mask,r=>r.fulfill({status:200,body:packText(),contentType:'application/json'}));
  await menu();await root.getByText(/上次资料包暂时无法核实/).first().waitFor();
  assert.equal(await reuse.count(),0);
  await page.unroute(mask);assert.deepEqual(await read(links),after);
  assert.deepEqual(await read(legacy),old);
  assert.equal((await current(page)).bound,false);
  await noModel();assert.deepEqual(errors,[]);
  assert.ok(process.env.LAB);
  await writeFile(file,JSON.stringify({name,hash,group,title:written.title,rows:rows.slice(0,5)}));
  console.log('PASS',mode,'late book change and wrong file content both prevent reuse without erasing previous association');
}
// Simulate mobile HTTP where navigator.locks is missing. While the first
// tab holds the lease, the second must not even start its own upload.
async function fallbackLock(){
  await boot();
  const original=(await current(page)).name, other=await context.newPage();
  other.setDefaultTimeout(9000);
  await open(other,original);
  const second=actions(other);
  const disable=p=>p.evaluate(()=>{Object.defineProperty(navigator,'locks',{value:undefined});});
  await disable(page);await disable(other);
  await q.start();await second.start();
  const group='临时冲突'+Date.now();
  const prepare=async(a,suffix)=>{
    await a.title.fill(group+suffix);await a.cmd('save');await a.ws.locator('#ws-group').fill(group);
  };
  await prepare(q,'甲');await prepare(second,'乙');
  let release,signal;
  const arrived=new Promise(res=>{signal=res;}), hold=new Promise(res=>{release=res;});
  let deniedUploads=0;
  const draft=/^canon-studio-[a-f0-9]{24}-/;
  await page.route('**/api/files/upload',async r=>{
    if(draft.test(r.request().postDataJSON().name)){signal();await hold;}
    await r.fallback();
  });
  other.on('request',r=>{
    if(r.url().endsWith('/api/files/upload') && draft.test(r.postDataJSON().name))deniedUploads++;
  });
  try{
    await q.yes('保存为新草稿');
    await Promise.race([arrived,sleep(5400).then(()=>{throw Error('missing pending upload');})]);
    await second.yes('保存为新草稿');
    await second.ws.locator('footer span').filter({hasText:/保存未确认|另一个页面/}).waitFor();
    assert.equal(deniedUploads,0);
    await second.ws.locator('[data-do="saveOnly"]').waitFor();
    await second.ws.locator('[data-do="rescue"]').waitFor();
  }finally{release();}
  await q.saved();
  await second.cmd('saveOnly');
  await second.ws.locator('footer span').filter({hasText:/补存成功/}).waitFor();
  const both=(await read(index)).rows.filter(x=>x.project===group);
  assert.deepEqual(both.map(x=>x.title),[group+'乙',group+'甲']);
  await second.cmd('load');await second.yes(group+' · 2 份');
  assert.equal(await second.ws.locator('.ws-options button[data-action]:not([data-action="back"])').count(),2);
  await noModel();assert.deepEqual(errors,[]);
  console.log('PASS',mode,'two tabs without Web Locks, blocked during upload, safe retry keeps both works in one project');
}
try{
  page.setDefaultTimeout(8500);
  if(process.env.LAN_M303==='1')await fallbackLock();
  else if(process.env.RECHECK_M303==='1'){
    await isolate(context);
    await mock('/reset',{});
    await check(JSON.parse(await readFile(file,'utf8')));
  }else await scenario();
}catch(e){
  for(const p of context.pages()){
    console.error((await p.locator('.canon-modal:visible,dialog[open]').last().innerText({timeout:470}).catch(()=>'' )).slice(0,640));
  }
  await shot('materials-failed');throw e;
}finally{await browser.close();}
