// Run on a dedicated, disposable Luker + model fixture only.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { launch, mock, logs, sleep } from './lib.mjs';
import { testSession, writes } from './luker-lab.mjs';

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
const callCount = async () => (await logs()).length;
const studio = page.locator('#ce-studio');
const click = key => studio.locator('[data-do="'+key+'"]').first().click();
const yes = name => studio.locator('.ws-layer').getByRole('button',{name,exact:true}).click();
const footer = studio.locator('footer span');
const disk = () => page.evaluate(async()=>{
  const idx=await fetch('/user/files/canon-studio-index-v2.json',{cache:'no-store'});
  if(!idx.ok)throw Error('missing draft index '+idx.status);
  const {rows,owner}=await idx.json();
  const res=await fetch('/user/files/'+rows[0].file,{cache:'no-store'});
  if(!res.ok)throw Error('missing draft '+res.status);
  const body=await res.json(), {draft}=body;
  if(body.owner!==owner || body.row.rev!==rows[0].rev)throw Error('mismatched checkpoint');
  return {names:draft.world.entities.map(e=>e.name),skipped:draft.passages.map(p=>!!p.skipped),passages:draft.passages.map(p=>p.status),events:draft.world.events.length,
    partial:Object.keys(draft.synthesis??{}).length,applied:!!draft.dossier?.synthesizedAt};
});
const passage=JSON.stringify({events:[{title:'钟楼',day:0,time:'08:30',when:'',dayExact:false,timeExact:false,
  people:['林岚'],places:['钟楼'],course:'林岚在钟楼遇到了钟楼学会。',result:'两方会面。',quote:'林岚在钟楼遇到了钟楼学会'}]});
const prepare = async (mainQueue, mainDelayMs=0) => mock('/control',{mainQueue,mainDelayMs,clearLogs:true});
const tasks=box('tasks'),panel=tasks.locator('#tc-live');
const control=action=>tasks.locator('[data-task="'+action+'"]:visible').first();
const press=async action=>tap(control(action));
const expectCount=async n=>{
  for(let i=0;i<65;i++){
    const count=await callCount();if(count>=n)break;
    await sleep(200);
  }
  assert.equal(await callCount(),n);
};
const openTasks=async()=>{
  await menu();await tap(aim('tasks'));await tasks.waitFor();
};
const wait = async () => {
  await studio.locator('main:not([inert])').waitFor({timeout:18000});
  console.log((await footer.innerText()).slice(0,145));
};
const report = () => studio.locator('.ws-message').innerText();
const rejectAt = new Set();
let uploads=0;
await page.route('**/api/files/upload', async r=>{
  if(/^canon-studio-[a-f0-9]{24}-[a-f0-9]{24}-[01]\.json$/.test(r.request().postDataJSON().name) && rejectAt.has(++uploads)) {
    return r.fulfill({status:503,json:{error:'lab write denied'}});
  }
  return r.fallback();
});

const item = sel=>studio.locator(sel);
const pick = sel=>tap(item(sel));
const pane = async()=>{if(mobile)await pick('nav button[data-pane="0"]');};
const setup = async()=>{await openTasks();await press('studio');await studio.waitFor();};
const checkList = item('#ws-chapters');
const flip = async n=>{
  const b=item('[data-ch-open="'+n+'"]');
  if(await b.getAttribute('aria-expanded')!=='true')await tap(b);
};
const single = async n=>{
  await flip(n);await pick('[data-part="'+n+'"]');await yes('仅整理本段');
  assert.match(await report(),/合计最多 3 次/);
  await yes('开始整理');await wait();await pane();
};
try {
  await boot();
  page.setDefaultTimeout(8500);
  const chat = (await current(page)).name;
  await setup();saved.length=0;
  await page.fill('#ws-text','第一章 重逢\n甲地。林岚在钟楼遇到了钟楼学会。\n第一章 重逢\n乙地。林岚在钟楼遇到了钟楼学会。\n第三章 远航\n待处理的第三章。');
  await click('paste');
  assert.equal(await item('[data-ch-open]').count(),3);
  await flip(2);await pick('[data-ch-skip="2"]');
  await item('#ws-ch-filter').selectOption('4');
  assert.equal(await item('[data-ch-open]').count(),1);
  await pick('[data-ch-skip="2"]');
  await item('#ws-ch-filter').selectOption('0');
  await flip(2);await pick('[data-ch-skip="2"]');
  await item('#ws-ch-query').fill('重逢');
  assert.equal(await item('[data-ch-open]').count(),2);
  await item('#ws-ch-query').fill('');
  await item('#ws-deep').setChecked(true);
  await prepare([passage]);await single(0);
  assert.deepEqual((await disk()).passages,['done','ready','ready']);
  assert.deepEqual((await disk()).skipped,[false,false,true]);
  assert.equal(await callCount(),1);
  console.log('PASS repeated titles, filters, skip / restore, selected passage, no extra synthesis.');
  await flip(1);await pick('[data-ch-name="1"]');
  await item('#ws-alias-from').fill('林岚');await item('#ws-alias-as').fill('林岚（船长）');
  await yes('应用到本章');
  await prepare(['{}','{}','{}']);await single(1);
  assert.deepEqual((await disk()).passages,['done','failed','ready']);
  await item('#ws-ch-filter').selectOption('1');
  assert.equal(await item('[data-ch-open]').count(),1);
  await flip(1);await fit(checkList);
  await item('[data-ch-fix="1"]').evaluate(x=>x.scrollIntoView({block:'center'}));
  await shot('chapters');
  await pick('[data-ch-fix="1"]');
  const confirm=await report();
  assert.match(confirm,/合计最多 3 次/);assert.match(confirm,/本轮不自动合成/);
  assert.match(confirm,/林岚（船长）/);
  await shot('repair');
  // Let the isolated model answer, then lose the reply between Luker and the page.
  const url='**/api/backends/chat-completions/generate*';
  let dropped=0;
  await page.route(url,async route=>{
    const answer=await route.fetch();assert.equal(answer.status(),200);await answer.dispose();
    dropped++;await route.abort('connectionclosed');
  },{times:1});
  await prepare([passage]);await yes('开始整理');await wait();await pane();
  assert.equal(dropped,1);assert.equal(await callCount(),1);
  assert.deepEqual((await disk()).passages,['done','failed','ready']);assert.equal((await disk()).events,1);
  await flip(1);
  assert.match(await checkList.innerText(),/回执待核对/);
  await item('[data-ch-fix="1"]').evaluate(x=>x.scrollIntoView({block:'center'}));
  await shot('lost');
  let declined=0,confirmed=0,allow=false;
  page.removeAllListeners('dialog');
  page.on('dialog',async d=>{
    if(!d.message().includes('重复费用'))return d.dismiss();
    if(allow){confirmed++;await d.accept();}else{declined++;await d.dismiss();}
  });
  await pick('[data-ch-fix="1"]');await yes('开始整理');await wait();await pane();
  assert.equal(declined,1);assert.equal(await callCount(),1);
  assert.equal((await disk()).events,1);
  allow=true;await pick('[data-ch-fix="1"]');
  console.log('PASS dropped reply from completed model call, declining an uncertain retry dispatched nothing.');
  const deep=JSON.stringify({...JSON.parse(passage),dossier:{
    characters:[{name:'林岚',roles:['调查员'],personality:['冷静']}],
    orgs:[{name:'钟楼学会',summaries:['调查机关'],members:['林岚']}],
  }});
  const person=JSON.stringify({characters:[{name:'林岚（船长）',static_description:'冷静的调查员。'}]});
  const org=JSON.stringify({orgs:[{name:'钟楼学会',static_description:'地方调查机关。'}]});

  await prepare([deep]);await yes('开始整理');await wait();await pane();
  assert.equal(confirmed,1);
  const after=await disk();
  assert.equal(after.events,2);
  assert.ok(after.names.includes('林岚')&&after.names.includes('林岚（船长）'),JSON.stringify(after.names));
  assert.deepEqual(after.passages,['done','done','ready']);assert.equal(await callCount(),1);
  assert.equal(await item('[data-ch-fix]').count(),0);
  assert.match(await item('#ws-deep-progress').innerText(),/0 \/ 2/);
  await item('#ws-ch-filter').selectOption('0');
  await flip(1);await pick('[data-ch-evidence="1"]');await pane();
  assert.equal(await callCount(),1);
  console.log('PASS failed chapter only, exact scoped name, skipped + completed segments untouched, navigate to evidence.');
  rejectAt.add(uploads+2);
  await prepare([person,org],1900);
  await click('synthesize');await yes('开始深度合成');await expectCount(1);
  await click('tasks');await tasks.waitFor();
  console.log('live',await panel.innerText());
  assert.match(await panel.innerText(),/人物/);await shot('live');await press('close');
  await wait();await pane();
  assert.match(await footer.innerText(),/补存/);assert.equal(await callCount(),1);
  assert.equal((await disk()).partial,0);
  await click('saveOnly');await wait();await pane();
  assert.equal((await disk()).partial,1);assert.equal(await callCount(),1);
  const progress=item('#ws-deep-progress');
  assert.match(await progress.innerText(),/可复用 1 \/ 2/);
  await progress.evaluate(x=>x.scrollIntoView({block:'center'}));await fit(progress);await shot('merge');
  console.log('PASS live synthesis stage, rejected first checkpoint, save-only preserved without a duplicate call.');
  assert.deepEqual(saved,[]);
  await open(page,chat);await setup();saved.length=0;await click('load');
  await studio.getByRole('button',{name:/^查看全部草稿/}).click();
  await pick('.ws-options button[data-action="0"]');await yes('继续编辑');await pane();
  await click('synthesize');
  assert.match(await report(),/可直接复用 1 批/);assert.match(await report(),/合计最多 3 次/);
  await prepare([org]);await yes('开始深度合成');await wait();await pane();
  assert.equal(await callCount(),1);assert.ok(JSON.stringify((await logs())[0]).includes('组织'));
  assert.equal((await disk()).applied,true);assert.equal((await disk()).partial,0);
  assert.match(await progress.innerText(),/已合成到草稿/);
  assert.deepEqual(saved,[]);assert.deepEqual(errors,[]);
  console.log('PASS reloaded the saved checkpoint and requested only the organization, no chat writes.');
} catch(e) {
  console.error('Last status',await footer.innerText({timeout:600}).catch(()=>''),await studio.locator('.ws-message').innerText({timeout:600}).catch(()=>''));await shot('failed');throw e;
} finally { await browser.close(); }
