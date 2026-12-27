import assert from 'node:assert/strict';
import { bind, packText, waitIdle, mock, logs, sleep } from './lib.mjs';
import { testSession } from './luker-lab.mjs';

const { browser, page, boot, isolate, open } = await testSession();
const inspect = (p = page) => p.evaluate(() => {
  const { engine: e, host: h } = CanonEngine, c=e.campaign();
  return { branch:c.branchId, parent:c.parentBranch, session:c.sessionId, name:c.chatId,
    owner:h.localMemoryScope(), pacing:e.pacing(), mode:e.livingWorldMode(), policy:e.hardAnchorPolicy(),
    repairs:e.settings.maxRepairs, profile:c.worldProfileId, book:c.worldBaseline?.profileId,
    marker:h.loadMindPlans()?.fingerprint, duplicate:c.workshopSettings?.narrativePacing,
    phase:e.status.phase, conflict:h.writeConflict() };
});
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
}const canary='FUTURE_SEAL_715';
const requests=[];

async function useMock(p){
  p.setDefaultTimeout(7000);
  p.on('pageerror',err=>console.log('browser error',err.message.slice(0,140)));
  p.on('request',req=>{
    if(req.url().includes('/api/backends/chat-completions/generate'))requests.push(req.postData()||'');
  });
}
const close=async root=>root.locator('[data-ucon-act="close"]').click();
const click=async(p,l)=>p.viewportSize().width<500?l.tap():l.click();
async function settings(p){
  const root=await menu(p);
  await click(p,root.locator('[data-ucon-tab="settings"]:visible').first());
  const details=root.locator('[data-ucon-fold="localOptions"]');
  const visible=await details.evaluate(d=>d.open);
  if(!visible)await click(p,details.locator('summary').first());
  assert.equal(await details.locator('[data-local-key]').count(),39);
  return root;
}
async function option(p,key,act,value){
  const root=await settings(p);
  const row=root.locator('[data-local-key="'+key+'"]');
  await click(p,row.locator('summary'));
  if(value!==undefined){
    const input=row.locator('[data-local-value]');
    if(await input.evaluate(x=>x.tagName==='SELECT'))await input.selectOption(value);
    else await input.fill(value);
  }
  await click(p,row.locator('[data-ucon-act="local-'+act+'"]'));
  await waitIdle(p);
  await close(root);
}
async function workshop(p){
  const root=await menu(p);
  await click(p,root.locator('[data-ucon-act="workshop"]'));
  const dlg=p.locator('#ce-workshop[open]');
  await dlg.locator('.sessions option').first().waitFor({state:'attached'});
  await dlg.locator('[data-version]').filter({hasText:'版本'}).waitFor({state:'attached'});
  await dlg.locator('[data-act="ask"]:enabled').waitFor({state:'attached'});
  return dlg;
}
async function ask(p,dlg,q,answer,delayed=false){
  await mock('/control',{mainQueue:[JSON.stringify({answer,edits:[]})],mainDelayMs:delayed?3200:0});
  await dlg.locator('textarea[aria-label="工作台问题"]').fill(q);
  const pending=p.waitForRequest('**/api/backends/chat-completions/generate*');
  await click(p,dlg.locator('[data-act="ask"]'));
  try{await pending;
    if(delayed){
      for(let i=0;i<50&&(await logs()).length<requests.length;i++)await sleep(100);
      assert.equal((await logs()).length,requests.length);
    }
    if(!delayed){
      await dlg.locator('[data-thread]').getByText(answer,{exact:true}).waitFor({state:'attached'});
      await dlg.locator('[data-act="ask"]:enabled').waitFor({state:'attached'});
      assert.equal(await dlg.locator('[data-history-error]').isVisible(),false);
    }
  }catch(e){console.log('workshop',await dlg.locator('.hint').textContent(),(await dlg.locator('[data-thread]').textContent()).slice(-240));throw e;}
}
async function legacy(p){
  await p.evaluate(async mark=>{
    const scope=JSON.stringify(['threads-v2',CanonEngine.host.localMemoryScope(),'blind']);
    const key=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(scope)))).map(x=>x.toString(16).padStart(2,'0')).join('');
    const book={active:'old',serial:3,threads:[{id:'old',updated:1,lines:[
      {who:'你',body:mark+' 旧问答',sources:[mark]}],pending:{base:mark,edits:[{id:'settings',field:'maxRepairs',before:'2',after:mark}]}}]};
    await new Promise((resolve,reject)=>{
      const r=indexedDB.open('canon-workshop-threads',1);
      r.onupgradeneeded=()=>r.result.createObjectStore('books');
      r.onsuccess=()=>{
        const tx=r.result.transaction('books','readwrite');
        tx.objectStore('books').add(book,key);
        tx.oncomplete=()=>{r.result.close();resolve();};tx.onabort=()=>reject(tx.error);
      };
      r.onerror=()=>reject(r.error);
    });
  },canary);
}
async function checkDiagnostic(p){
  // Intercept writes inside this throwaway page, never the operating system clipboard.
  const old=await p.evaluate(mark=>{
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__copied=text;}}});
    const status=CanonEngine.engine.status,old=status.message;status.message=mark;return old;
  },canary);
  const root=await menu(p);
  await click(p,root.locator('[data-ucon-tab="ops"]:visible').first());
  await click(p,root.locator('[data-ucon-act="diagnostic"]').first());
  const box=p.locator('#canon-report');
  await box.waitFor();
  assert.ok(!(await box.innerHTML()).includes(canary));
  await click(p,box.locator('[data-r="copy"]'));
  const copied=await p.evaluate(()=>window.__copied);
  assert.ok(copied.includes('盲玩诊断')&&!copied.includes(canary));
  await click(p,box.locator('[data-r="close"]'));
  await p.evaluate(old=>{CanonEngine.engine.status.message=old;},old);
  console.log('PASS diagnostic details and intercepted clipboard exclude raw error');
}
async function blind(p,askNow=true){
  const dlg=await workshop(p);
  const check=async()=>assert.ok(!(await dlg.innerHTML()).includes(canary),'blind DOM leaked future');
  await check();
  const search=dlg.locator('[aria-label="搜索资料"]');
  const tabs=dlg.locator('.tabs [data-act="tab"]');
  if(!await search.isVisible())await click(p,tabs.nth(1));
  await search.fill(canary);await sleep(280);
  assert.equal(await dlg.locator('.list [data-act="open"]').count(),0);
  await search.fill('');
  if(!await dlg.locator('[data-act="ask"]').isVisible())await click(p,tabs.first());
  if(askNow){
    await ask(p,dlg,'回顾已知进度','已核对可见进度');
    assert.ok(requests.at(-1).includes('回顾已知进度'));
    assert.ok(!requests.at(-1).includes(canary),'blind request leaked future information');
  }
  await check();
  await click(p,dlg.locator('[data-act="close"]').first());
}
async function vector(p){
  const root=await menu(p);
  await click(p,root.locator('[data-ucon-tab="settings"]:visible').first());
  await click(p,root.locator('[data-ucon-act="vector-recall"]'));
  const dlg=p.locator('#ce-vector-recall[open]');
  await dlg.locator('#vr-enabled').check();
  const direct=dlg.locator('input[name="vr-transport"][value="direct"]');
  if(!await direct.isChecked())await dlg.locator('[data-vr-mode-opt="direct"]').click();
  const url=await dlg.locator('#vr-url').inputValue(),model=await dlg.locator('#vr-model').inputValue();
  const owner=await p.evaluate(()=>CanonEngine.host.localMemoryScope());
  assert.ok(owner&&url&&model);
  const keys=await p.evaluate(async({owner,url,model})=>{
    const idx=CanonEngine.engine.current.index,lo=idx.state.clock.lo;
    const o={occurrenceId:'privacy-past',title:'到港',account:'检查票据',time:{lo,hi:lo,precision:'minute'},
      origin:'gm',visibility:{mode:'public',knower_ids:[]},locations:[],actors:[],affected:[],outcome:[],causes:[],refPhrases:[]};
    idx.state.occurrences.set(o.occurrenceId,o);
    const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).map(b=>b.toString(16).padStart(2,'0')).join('');
    const legacy=(await digest(url)).slice(0,16);
    const ep=async x=>(await digest(JSON.stringify(['vectors-v2',x,legacy]))).slice(0,32);
    const text=await digest('到港 — 检查票据'),other=await digest('未公开的秘密');
    const source=text+'|'+legacy+'|'+model,dest=text+'|'+await ep(owner)+'|'+model;
    const dim=Number(document.querySelector('#vr-dims')?.value)||1024;
    const rows=[source,other+'|'+legacy+'|'+model,text+'|'+await ep('other')+'|'+model].map(space=>
      ({key:space+'|'+dim,space,dim,scale:1/127,q:new Int8Array(dim).fill(127,0,1),createdAt:1,lastUsedAt:1}));
    const db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open('canon-semantic-vectors-v1',1);
      req.onupgradeneeded=()=>{
        const s=req.result.createObjectStore('vectors',{keyPath:'key'});
        s.createIndex('byLastUsed','lastUsedAt');s.createIndex('bySpace','space');
      };
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    });
    await new Promise((resolve,reject)=>{
      const tx=db.transaction('vectors','readwrite');
      for(const row of rows)tx.objectStore('vectors').put(row);
      tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);
    });
    db.close();
    return {before:rows.map(r=>r.key),after:dest+'|'+dim};
  },{owner,url,model});
  const read=async()=>p.evaluate(()=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('canon-semantic-vectors-v1',1);
    req.onsuccess=()=>{
      const db=req.result;
      const r=db.transaction('vectors').objectStore('vectors').getAllKeys();
      r.onsuccess=()=>{db.close();resolve(r.result);};r.onerror=()=>reject(r.error);
    };
  }));
  const panel=dlg.locator('details').filter({has:dlg.page().locator('[data-vr="claim-preview"]')}).last();
  await click(p,panel.locator('summary').first());
  const scan=dlg.locator('[data-vr="claim-preview"]'),copy=dlg.locator('[data-vr="claim-confirm"]');
  const result=dlg.locator('#vr-claim-result');
  await click(p,scan);
  await result.filter({hasText:/./}).waitFor();
  assert.match(await result.textContent(),/可复制 1 条/);
  assert.equal((await read()).includes(keys.after),false);
  await click(p,copy);
  await result.filter({hasText:/./}).waitFor();
  assert.match(await result.textContent(),/已复制 1 条/);
  const stored=await read();
  for(const k of [...keys.before,keys.after])assert.ok(stored.includes(k));
  await click(p,scan);
  await result.filter({hasText:'可复制 0 条'}).waitFor();
  assert.ok(!await copy.isVisible());
  await dlg.locator('[data-vr="close"]').click();
  console.log('PASS browser IndexedDB preview-only, confirm, own copy, foreign & old originals retained, repeated preview zero');
}
try{
  await boot();await bind(page,packText(),480);await waitIdle(page);
  const a=await inspect();assert.ok(a.owner);
  await mock('/control',{clearLogs:true});
  await useMock(page);
  await page.evaluate(async mark=>{
    const {engine:e}=CanonEngine,c=e.campaign();
    c.workshopSettings={maxRepairs:5};c.workshopPanel={recordPanelTies:false,promptNotes:{workshop:mark}};
    await e.setLivingWorldMode('off');
  },canary);
  assert.equal((await inspect()).repairs,2);
  await option(page,'maxRepairs','adopt');
  assert.equal((await inspect()).repairs,5);
  await option(page,'recordPanelTies','adopt');
  assert.equal(await page.evaluate(()=>CanonEngine.host.settings().recordPanelTies),false);
  await open(page,a.name);
  assert.equal((await inspect()).repairs,5);
  await option(page,'maxRepairs','follow');
  assert.equal((await inspect()).repairs,2);
  await option(page,'maxRepairs','set','4');
  assert.equal((await inspect()).repairs,4);
  console.log('PASS desktop settings inactive until confirmation, restored after reload, follow and edit');
  await vector(page);
  await toggleSpoilers(true);
  let dlg=await workshop(page);
  await ask(page,dlg,'未来的密信'+canary,canary+' 全知回答');
  await dlg.locator('[data-act="close"]').first().click();
  await toggleSpoilers(false);
  await legacy(page);
  await open(page,a.name);
  await checkDiagnostic(page);
  await blind(page);
  console.log('PASS full answer and prompt note absent in blind menu, results, DOM, next outgoing request after reload');
  await toggleSpoilers(true);dlg=await workshop(page);
  assert.ok((await dlg.innerHTML()).includes(canary+' 全知回答'));
  await dlg.locator('[data-legacy-threads] summary').click();
  await dlg.locator('[data-act="readLegacy"]').click();
  await dlg.locator('[data-legacy-body]').filter({hasText:canary+' 旧问答'}).waitFor({state:'attached'});
  await dlg.locator('[data-legacy-threads] summary').click();
  console.log('PASS untagged old question survived in read-only view, pending proposal and sources did not cross into blind mode');

  await ask(page,dlg,'未完成的问题','迟到'+canary,true);
  await page.evaluate(()=>CanonEngine.engine.setSpoilers(false));
  await sleep(3450);
  await waitIdle(page);
  assert.equal(await page.locator('#ce-workshop[open]').count(),0);
  await blind(page,false);
  console.log('PASS a delayed full-mode response lost access on switch, historical full answer preserved');
  await page.close();
  const mobile=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  await isolate(mobile);
  const phone=await mobile.newPage();
  await open(phone,a.name);await useMock(phone);
  assert.equal((await inspect(phone)).repairs,4);
  await blind(phone);
  await option(phone,'autoRecall','set','false');
  assert.equal(await phone.evaluate(()=>CanonEngine.engine.campaign().workshopPanel.autoRecall),false);
  const blocked=await phone.evaluate(async()=>{
    const host=CanonEngine.host;
    const globals=SillyTavern.getContext().extensionSettings.canonEngine;
    const cfg=globals.vectorRecall;
    globals.vectorRecall={...cfg,enabled:true};
    try{return await host.recallForTurn({index:CanonEngine.engine.current.index,query:'关闭自动检索',operationId:'off',scene:[],signal:new AbortController().signal});}
    finally{globals.vectorRecall=cfg;}
  });
  assert.equal(blocked,'');
  const root=await settings(phone);
  await click(phone,root.locator('[data-ucon-act="local-reset"]'));
  await waitIdle(phone);await close(root);
  await open(phone,a.name);
  const check=await phone.evaluate(()=>{
    const {engine:e,host:h}=CanonEngine,c=e.campaign();
    return [e.settings.maxRepairs,h.settings().recordPanelTies,c.workshopPanel??null,c.workshopSettings??null,c.confirmedLocalKeys??null,c.uiPreferences.spoilers];
  });
  assert.deepEqual(check,[2,true,null,null,null,false]);
  assert.equal(requests.length,4);
  const server=(await logs()).filter(x=>['main','task','aux'].includes(x.type));
  assert.equal(server.length,4);
  assert.ok(!JSON.stringify(server[1].messages).includes(canary)&&!JSON.stringify(server[3].messages).includes(canary));
  assert.ok(JSON.stringify(server[0].messages).includes(canary));
  console.log('PASS touch 390x844 history, search, request isolation, panel save and confirmed reset survive reload, 4 explicit mock calls including late reply');
}finally{await browser.close();}
