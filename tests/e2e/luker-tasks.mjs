// M30.4: stock disposable Luker only. All model traffic is mocked inside the isolated host.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { launch, waitIdle, mock, logs, sleep } from './lib.mjs';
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
const pressTwice=async action=>control(action).evaluate(button=>{button.click();button.click();});
const workText=async re=>panel.filter({hasText:re}).waitFor({timeout:14000});
const assertPrivate=async()=>assert.doesNotMatch(await tasks.innerText(),/林岚|钟楼|窗外|PRIVATE|SERIAL|LAB[0-9]/);
const marks=[];
const pass=(label)=>{console.log('PASS',mode,label);marks.push(label);};
try{
  await boot();
  page.setDefaultTimeout(13000);
  const chat=(await current(page)).name;
  await openTasks();
  await fit(tasks);
  await shot('tasks-empty');
  assert.equal(await callCount(),0);
  await press('studio');
  await studio.waitFor();
  for(const label of ['第一','第二','第三','第四'])await input('PRIVATE'+label);
  await prepare(Array(4).fill(passage),2800);
  await click('extract');
  assert.match(await studio.locator('.ws-message').innerText(),/合计最多 12 次/);
  const start=studio.locator('.ws-layer').getByRole('button',{name:'开始整理',exact:true});
  await start.evaluate(b=>{b.click();b.click();});
  await expectCount(2);
  await tap(studio.locator('[data-do=pause]'));
  await page.keyboard.press('Escape');
  await box('studio-resume').waitFor();
  await openTasks();
  await workText(/已暂停派发/);
  await workText(/已确认保存 2 步/);
  await sleep(500);
  assert.equal(await callCount(),2);
  assert.equal((await disk()).passages.filter(s=>s==='done').length,2);
  await assertPrivate();
  assert.match(await panel.innerText(),/费用未知 2 次/);
  await fit(tasks);
  await shot('tasks-paused');
  pass('double start, two in flight drained, Esc fold, durable 2 of 4, unknown fees');
  await pressTwice('resume');
  await expectCount(4);
  await press('close');
  await tap(aim('tasks'));
  await workText(/本轮完成/);await assertPrivate();
  assert.equal(await callCount(),4);
  assert.equal((await disk()).passages.filter(s=>s==='done').length,4);
  await shot('tasks-done');
  await press('view');await studio.waitFor();
  assert.match(await footer.innerText(),/4 段成功/);
  pass('resume only remaining two, repeated click and reopening do not charge again');
  if(mobile)await tap(studio.locator('nav button[data-pane="0"]'));
  else await studio.locator('.ws-input').waitFor();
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

  await prepare([row,review],2400);
  await cmd('run');await atlas.locator('.ws-layer:not([hidden])').waitFor();await cmd('yes');
  await expectCount(1);
  await tap(atlas.locator('[data-do=tasks]'));await press('pause');
  await workText(/已暂停派发/);
  await sleep(500);assert.equal(await callCount(),1);
  await assertPrivate();await shot('tasks-atlas');
  await press('close');await tap(atlas.locator('[data-do=fold]'));
  await box('atlas-resume').waitFor();
  await openTasks();await press('resume');await workText(/成功 1 \/ 1 段/);
  await workText(/已确认保存 2 步/);
  assert.equal(await callCount(),2);
  assert.equal(await panel.locator('[data-work]').first().getAttribute('data-work'),'atlas');
  await tap(panel.locator('[data-work=atlas] [data-task=view]'));await atlas.waitFor();
  await atlas.locator('[data-do=stop]').waitFor({state:'hidden'});
  assert.match(await msg.innerText(),/完成|通过|终审|已解析/);
  pass('atlas held between extraction and review, folded and restored, one request each');
  await open(page,chat);
  await openTasks();
  await tasks.locator('[data-receipt=atlas]').waitFor();
  await tasks.locator('[data-receipt=extract]').waitFor();
  await assertPrivate();await shot('tasks-history');
  assert.equal(await callCount(),2);
  pass('reload reads only numeric receipts and never issues a model request');
  await press('studio');await studio.waitFor();
  await input('停止测试');
  await prepare([passage],2500);
  await click('extract');await yes('开始整理');
  await expectCount(1);
  await tap(studio.locator('[data-do=tasks]'));await press('stop');
  await press('back');assert.equal(await callCount(),1);
  await press('stop');await press('yes');
  await workText(/中止接收，可能计费/);
  await sleep(2900);
  assert.equal(await callCount(),1);
  assert.equal((await disk()).passages.filter(s=>s==='done').length,0);
  await shot('tasks-stopped');
  pass('stop cancellation, explicit confirmation and late reply cannot overwrite progress');
  await open(page,chat);
  await openTasks();await workText(/需核对回执/);
  assert.equal(await callCount(),1);
  await press('close');await tap(aim('close'));
  await append(3);
  await mock('/control',{mainDelayMs:0,taskDelayMs:1350,clearLogs:true});
  await menu();await tap(aim('chat-only-bind'));
  const wiz=box('binding');
  await wiz.locator('input[value="full"]').click();
  assert.equal(await callCount(),0);
  await tap(wiz.locator('.canon-confirm'));
  await tap(wiz.locator('[data-binding-tasks]'));
  await press('read-pause');
  await workText(/已暂停/);
  await page.waitForFunction(()=>window.CanonEngine.engine.backfillTask?.waiting);
  const checkpoint=await page.evaluate(()=>window.CanonEngine.engine.backfillTask.saved);
  assert.ok(checkpoint>0&&checkpoint<4);
  const n=await callCount();await sleep(1600);assert.equal(await callCount(),n);
  await assertPrivate();await shot('tasks-read');
  await pressTwice('read-resume');
  if(await tasks.isVisible())await press('close');
  await wiz.locator('.canon-follow').waitFor({timeout:60000});
  assert.equal((await logs()).filter(x=>['extract_user','evaluate'].includes(x.task)).length,4);
  await tap(wiz.locator('.canon-modal-x'));await waitIdle(page);
  await openTasks();await assertPrivate();
  assert.equal(await tasks.locator('[data-receipt]').count(),0);
  pass('history checkpoint, resume without duplicate reads, new binding hides original receipts');
  assert.deepEqual(errors,[]);
  if(process.env.LAB) await writeFile(join(process.env.LAB,mode+'-tasks.json'),JSON.stringify({mode,marks,checkpoint,errors}));
}catch(e){
  await shot('tasks-error').catch(()=>{});
  console.error((await page.locator('dialog[open]').last().innerText({timeout:1000}).catch(()=>'' )).slice(-500));
  throw e;
}finally{await browser.close();}
