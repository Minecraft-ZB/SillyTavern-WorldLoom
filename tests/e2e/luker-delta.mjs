// Requires a disposable Luker with only the lab card. Never point at a live Tavern.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { launch, waitIdle, mock, logs, packText, newChat, dismissLukerOnboarding, sleep } from './lib.mjs';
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
const wiz=box('binding');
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
const links='canon-material-links-v1.json';
const read=(file,p=page)=>p.evaluate(async filename=>{
  const res=await fetch('/user/files/'+filename,{cache:'no-store'});
  if(!res.ok)throw Error(filename+' '+res.status);
  return res.json();
},file);
const freshChat=async()=>{
  await page.evaluate(()=>{const c=SillyTavern.getContext();delete c.characters[c.characterId].data.character_book;});
  await newChat(page);await dismissLukerOnboarding(page);
};
const atlas=box('atlas'),banner=atlas.locator('#at-diff-banner'),notice=atlas.locator('footer span').first();
const act=k=>atlas.locator('[data-do="'+k+'"]').first();
const cmd=k=>tap(act(k));
const yes=()=>cmd('yes'),back=()=>cmd('back'),sync=()=>cmd('incrementalSync');
const layer=atlas.locator('.ws-layer:not([hidden])');
const book=(id,name,content,enabled=true)=>({id,uid:id,keys:[name],comment:'人物 · '+name,content,enabled,constant:true});
const old='林岚过去负责修理铜钟。', edit='林岚在港口守护蓝色灯塔。', stable='叶航在草原经营马场。';
const rows=[book(1,'林岚',old),book(2,'叶航',stable),book(3,'星原','星原在海上扬帆。'),book(4,'迟月','迟月是画家。')];
const changed=[book(1,'林岚',edit),rows[1],{...rows[2],enabled:false}];
const reduced=[changed[0],{...rows[1],enabled:false},changed[2]];
async function setup(entries){
  await page.evaluate(entries=>{
    const c=SillyTavern.getContext(),d=c.characters[c.characterId].data,settings=c.extensionSettings.canonEngine;
    settings.ignoreFirstMessage=false;
    settings.taskProfileId='__chat__';
    d.description='独立的版本比较测试卡';
    d.extensions={...d.extensions,world:''};
    d.character_book={entries};
    const msg='出发前请先核对名单。<status>体力</status><selection>出发</selection>';
    c.chat[0].mes=msg;c.chat[0].swipes=[msg];
  },entries);
  await sleep(390);
  await menu();
}
const compare=async()=>{
  await tap(root.locator('[data-compare-books]'));
  await banner.waitFor();
  await notice.filter({hasText:/扫描完成/}).waitFor();
};
const bind=async()=>{
  await tap(wiz.locator('.canon-confirm'));
  await wiz.locator('.canon-follow').waitFor({timeout:14000});
};
const closeBind=async()=>{await tap(wiz.locator('.canon-modal-x'));await waitIdle(page);};
const tip=wiz.locator('[data-first-tip]');
const loadAgain=async(name,entries)=>{await open(page,name);await setup(entries);};
async function scenario(){
  // Headless Chromium cannot accept a native picker. Exercise the host's download path.
  await page.addInitScript(()=>{window.showSaveFilePicker=undefined;});
  await boot();page.setDefaultTimeout(11000);
  await mock('/control',{clearLogs:true});
  await setup(rows);
  const data=JSON.parse(packText());data.title='远帆记录'+Date.now();
  await choose('enable',JSON.stringify(data));await wiz.waitFor();
  await wiz.locator('[data-remember-material]').check();
  await bind();
  assert.match(await wiz.locator('[data-material-saved]').innerText(),/已记住/);
  const hash=await page.evaluate(()=>CanonEngine.engine.campaign().packHash);
  const prior=await read(links),entry=prior.links.find(x=>x.hash===hash);
  assert.ok(entry?.snapshot);
  await tip.waitFor();assert.doesNotMatch(await tip.innerText(),/林岚|叶航|蓝色灯塔|铜钟/);
  await fit(tip);await tip.scrollIntoViewIfNeeded();await shot('after-bind');
  const revision=(await current(page)).version;
  await tap(tip.locator('[data-ignore-checkup]'));await closeBind();
  await menu();assert.equal(await root.locator('[data-first-tip]').count(),0);
  assert.equal((await current(page)).version,revision);
  await noModel();
  console.log('PASS',mode,'verified snapshot, short guidance, ignore without campaign changes or model');
  await tap(aim('close'));
  await freshChat();const name=(await current(page)).name;
  await setup(changed);
  await root.locator('[data-compare-books]').waitFor();
  const openingOld=root.locator('[data-opening-old]');
  await tap(openingOld);await wiz.locator('[data-opening-kept]').waitFor();
  await closeBind();await menu();assert.deepEqual(await read(links),prior);
  const before=saved.length;
  await compare();await fit(banner);
  assert.match(await banner.innerText(),/未变 1 条/);
  await tap(banner.locator('summary'));
  const text=await banner.innerText();
  for(const token of ['内容或关键词有变 1','停用 1','移除 1','林岚','星原','迟月','缺少旧成果 1'])assert.ok(text.includes(token),text);
  assert.ok(!text.includes(stable)&&!text.includes(old));
  await banner.scrollIntoViewIfNeeded();await shot('delta-list');
  await sync();await layer.waitFor();
  assert.match(await layer.innerText(),/只处理变动的 1 段/);
  assert.match(await layer.innerText(),/最多/);
  await fit(layer.locator('article'));
  const visible=await layer.locator('h3').evaluate(h=>{
    const b=h.getBoundingClientRect();
    return h.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2));
  });
  assert.ok(visible,'confirmation title obscured');
  await shot('delta-cost');await back();await noModel();
  assert.equal(saved.length,before);
  await sync();await layer.waitFor();
  const mutate=value=>page.evaluate(v=>{const c=SillyTavern.getContext();c.characters[c.characterId].data.character_book.entries[0].content=v;},value);
  await mutate('确认时又改了资料。');await yes();
  await notice.filter({hasText:/重新扫描|重新打开/}).waitFor();
  await noModel();assert.deepEqual(await read(links),prior);
  console.log('PASS',mode,'same-card comparison, old preview, cancel and late source change blocked before billing');
  await mutate(edit);
  await sync();await layer.waitFor();
  const row=JSON.stringify({entries:[{id:1,items:[{kind:'person',name:'林岚',text:edit,quote:edit}]}]});
  const review=JSON.stringify({reviews:[{id:1,issues:[]}]});
  await mock('/control',{mainQueue:[row,review],mainDelayMs:0,clearLogs:true});
  await yes();
  await notice.filter({hasText:/变动已处理/}).waitFor({timeout:22000});
  await act('stop').waitFor({state:'hidden',timeout:25000});
  await sleep(380);
  const calls=await logs(), payload=JSON.stringify(calls);
  assert.equal(calls.length,2);
  assert.ok(payload.includes(edit),Object.keys(calls[0]));
  for(const item of rows) assert.ok(!payload.includes(item.content),'leaked old, stable, disabled or removed text');
  console.log('PASS',mode,'one changed segment in two requests, full payloads exclude stable/old/disabled/removed');
  await mock('/control',{clearLogs:true});
  await loadAgain(name,changed);await compare();
  assert.match(await banner.innerText(),/待核对 1 段/);
  await sync();await act('approve').waitFor();await shot('delta-review');await cmd('approve');
  await notice.filter({hasText:/已在本机确认/}).waitFor();
  await noModel();
  await loadAgain(name,changed);await compare();
  assert.match(await banner.innerText(),/缺少旧成果 1/);
  assert.equal(await act('incrementalSync').count(),0);
  await noModel();assert.deepEqual(await read(links),prior);
  console.log('PASS',mode,'review restored after reload, approval reused, incomplete set cannot replace existing pack');
  await loadAgain(name,reduced);
  await tap(root.locator('[data-opening-old]'));await wiz.locator('[data-opening-kept]').waitFor();await bind();
  const base=()=>page.evaluate(()=>CanonEngine.engine.campaign().worldBaseline);
  assert.equal((await base()).entries.length,4);
  assert.deepEqual(await read(links),prior);
  await tip.waitFor();assert.doesNotMatch(await tip.innerText(),/林岚|叶航|星原|迟月/);
  await closeBind();await menu();
  const hint=root.locator('[data-first-tip]');await hint.waitFor();
  await tap(hint.locator('[data-ucon-act="checkup"]'));
  const drift=page.locator('[data-check-id="worldbook_drift"]');
  await drift.waitFor();assert.match(await drift.innerText(),/变动/);
  assert.doesNotMatch(await drift.innerText(),/林岚|叶航|星原|迟月/);
  await tap(drift.locator('[data-ck="incrementalSync"]'));assert.equal(await atlas.count(),0);
  await tap(box('checkup').locator('[data-ck="close"]'));
  await noModel();
  console.log('PASS',mode,'kept old version and comparison point, guidance links to checkup');
  await freshChat();await setup(reduced);await compare();
  assert.match(await banner.innerText(),/另存新版资料包/);
  await sync();await layer.waitFor();assert.match(await layer.innerText(),/确认另存新版/);
  await back();assert.deepEqual(await read(links),prior);
  await sync();await yes();await layer.filter({hasText:'确认推荐新版'}).waitFor();
  await shot('delta-save');
  assert.deepEqual(await read(links),prior);
  await yes();
  await notice.filter({hasText:/已记住新版推荐/}).waitFor();
  const now=await read(links);
  const latest=now.links.find(x=>x.key===entry.key);
  assert.ok(latest?.snapshot && latest.hash!==hash && latest.snapshot!==entry.snapshot);
  assert.equal((await current(page)).bound,false);
  await loadAgain((await current(page)).name,reduced);await next('reuse');
  assert.equal(await root.locator('[data-opening-pack]').first().getAttribute('data-opening-pack'),latest.hash);
  await noModel();assert.deepEqual(errors,[]);
  console.log('PASS',mode,'separate save and explicit new recommendation, no auto-bind or repeat calls after reload');

  await tap(root.locator('[data-opening-pack]').first());
  await bind();await closeBind();await menu();
  const pack=()=>page.evaluate(()=>CanonEngine.engine.campaign().packHash);
  assert.equal(await pack(),latest.hash);
  const remembered=await read(links);
  const previous=await base();
  await tap(aim('toggle-spoilers'));
  await aim('toggle-spoilers').filter({hasText:'剧透显示已开'}).waitFor();
  await waitIdle(page);
  await page.evaluate(entries=>{const c=SillyTavern.getContext();c.characters[c.characterId].data.character_book={entries};},changed);
  await tab('ops');await tap(aim('checkup'));
  await tap(drift.locator('[data-ck="incrementalSync"]'));
  await banner.waitFor();assert.match(await banner.innerText(),/重新启用 1/);
  await sync();await layer.waitFor();
  const restored=JSON.stringify({entries:[{id:1,items:[{kind:'person',name:'叶航',text:stable,quote:stable}]}]});
  await mock('/control',{mainQueue:[restored,review],mainDelayMs:0,clearLogs:true});
  await yes();
  await notice.filter({hasText:/变动已处理/}).waitFor({timeout:24000});
  await act('stop').waitFor({state:'hidden',timeout:18000});
  const second=await logs();
  assert.equal(second.length,2);
  for(const r of second){
    assert.ok(JSON.stringify(r).includes(stable));
    assert.ok(!JSON.stringify(r).includes(edit));
  }
  await mock('/control',{clearLogs:true});
  const config=atlas.locator('nav button[data-pane="0"]');
  if(await config.isVisible())await tap(config);
  await sync();await cmd('approve');await notice.filter({hasText:/已在本机确认/}).waitFor();
  if(await config.isVisible())await tap(config);
  await sync();await layer.filter({hasText:'继续核对本局'}).waitFor();
  assert.equal(await pack(),latest.hash);
  await yes();
  const update=box('update-pack'), apply=update.locator('.canon-apply');
  await update.waitFor();await apply.waitFor();
  assert.equal(await pack(),latest.hash);
  assert.deepEqual(await base(),previous);
  assert.ok(await apply.isDisabled());
  assert.ok(await update.locator('.canon-exp').isEnabled());
  await shot('delta-apply');
  console.log('PASS',mode,'bound comparison, re-enabled source only, unchanged result reused, pack held at preview');
  async function unlock(){
    const [file]=await Promise.all([page.waitForEvent('download'),tap(update.locator('.canon-exp'))]);
    const bak=JSON.parse(await readFile(await file.path(),'utf8'));
    assert.equal(bak.campaign.packHash,latest.hash);
    await tap(update.locator('[data-upd-dl-ack]'));
    const review=update.locator('[data-upd-review]');
    if(await review.isVisible()&&!await review.isChecked())await tap(review);
    assert.ok(await apply.isEnabled());
  }
  await unlock();
  await mutate('更新确认期间又发生了变化。');
  await tap(apply);await update.locator('[data-upd-apply-status]').filter({hasText:/重新扫描|已变化/}).waitFor();
  assert.equal(await pack(),latest.hash);assert.deepEqual(await base(),previous);
  await mutate(edit);await unlock();await tap(apply);
  await update.waitFor({state:'detached'});await waitIdle(page);
  const updated=await pack();assert.notEqual(updated,latest.hash);
  assert.equal((await base()).entries.filter(x=>x.enabled).length,2);
  assert.deepEqual(await read(links),remembered);
  await open(page,(await current(page)).name);
  assert.equal(await pack(),updated);
  assert.equal((await base()).entries.filter(x=>x.enabled).length,2);
  await noModel();assert.deepEqual(errors,[]);
  console.log('PASS',mode,'backup, late source check, explicit apply, persisted baseline and unchanged shared recommendation');
}
try{await scenario();}catch(e){
  await shot('delta-error');
  for(const loc of [notice,banner,layer,page.locator('.canon-modal:visible,dialog[open]').last()]){
    if(await loc.isVisible())console.error((await loc.innerText({timeout:460}).catch(()=>'' )).slice(0,490));
  }
  throw e;
}finally{await browser.close();}
