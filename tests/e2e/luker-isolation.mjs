import assert from 'node:assert/strict';
import { bind, newChat, packText, waitIdle, mock, logs, sleep } from './lib.mjs';
import { testSession } from './luker-lab.mjs';

const { browser, page, boot, current, isolate, open } = await testSession();
const inspect = (p = page) => p.evaluate(() => {
  const { engine: e, host: h } = CanonEngine, c=e.campaign();
  return { branch:c.branchId, parent:c.parentBranch, session:c.sessionId, name:c.chatId,
    owner:h.localMemoryScope(), pacing:e.pacing(), mode:e.livingWorldMode(), policy:e.hardAnchorPolicy(),
    repairs:e.settings.maxRepairs, profile:c.worldProfileId, book:c.worldBaseline?.profileId,
    marker:h.loadMindPlans()?.fingerprint, duplicate:c.workshopSettings?.narrativePacing,
    phase:e.status.phase, conflict:h.writeConflict() };
});
async function switchTo(name) {
  await page.evaluate(async n => (await import('/script.js')).openCharacterChat(n),name);
  await sleep(1200);
  await waitIdle(page);
  const s=await current(page);
  assert.equal(s.name,name);
  assert.equal(s.conflict,false,JSON.stringify(s));
  assert.equal((await inspect()).name,name);
}
// Only use the stock account in the disposable host. Work on a file that is NOT currently open.
async function changeFile(oldName,newName,copy=false) {
  assert.notEqual((await current(page)).name,oldName);
  await page.evaluate(async ([oldName,newName,copy]) => {
    const c=SillyTavern.getContext(), ch=c.characters[c.characterId];
    const request=async (path,body)=>{
      const res=await fetch('/api/chats/'+path,{method:'POST',headers:c.getRequestHeaders(),
        body:JSON.stringify({ch_name:ch.name,avatar_url:ch.avatar,...body})});
      if(!res.ok)throw Error(path+' '+res.status);
      const result=await res.json();
      if(result.error)throw Error(path+' failed');
      return result;
    };
    if(copy) {
      const chat=await request('get',{file_name:oldName});
      if(!Array.isArray(chat)||!chat[0].chat_metadata)throw Error('missing metadata');
      await request('save',{file_name:newName,chat,force:false});
    } else {
      await request('rename',{original_file:oldName+'.jsonl',renamed_file:newName+'.jsonl',is_group:false});
    }
  },[oldName,newName,copy]);
}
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
async function notebook(expected,create=false) {
  const root=await menu(page);
  await root.locator('[data-ucon-act="workshop"]').click({timeout:6000});
  const dlg=page.locator('#ce-workshop[open]');
  await dlg.waitFor({timeout:6000});
  const count=async n=>page.waitForFunction(n=>document.querySelectorAll('#ce-workshop .sessions select option').length===n,n,{timeout:6500});
  await count(expected);
  if(create){
    await dlg.locator('[data-act="newThread"]').click({timeout:5000});
    await count(expected+1);
    await sleep(700);
    assert.equal(await dlg.locator('[data-history-error]').isVisible(),false);
  }
  await dlg.locator('[data-act="close"]').first().click({timeout:5000});
}
async function toggleSpoilers(enabled) {
  const root=await menu(page);
  await root.locator('[data-ucon-act="toggle-spoilers"]').first().click({timeout:5000});
  await page.waitForFunction(v=>CanonEngine.engine.campaign().uiPreferences.spoilers===v,enabled,{timeout:5000});
  await waitIdle(page);
  await root.locator('[data-ucon-act="close"]').click({timeout:5000});
}
async function vectorCheck(owner,sibling) {
  const root=await menu(page);
  await root.locator('[data-ucon-tab="settings"]:visible').first().click({timeout:5000});
  await root.locator('[data-ucon-act="vector-recall"]').click({timeout:5000});
  const dlg=page.locator('#ce-vector-recall[open]');
  await dlg.waitFor({timeout:6000});
  await dlg.locator('#vr-enabled').check({timeout:5000});
  const direct=dlg.locator('input[name="vr-transport"][value="direct"]');
  if(!await direct.isChecked())await dlg.locator('[data-vr-mode-opt="direct"]').click({timeout:5000});
  await dlg.locator('#vr-url').waitFor({timeout:5000});
  const url=await dlg.locator('#vr-url').inputValue(),model=await dlg.locator('#vr-model').inputValue();
  assert.ok(url && model);
  const keys=await page.evaluate(async({owner,sibling,url,model})=>{
    const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).map(b=>b.toString(16).padStart(2,'0')).join('');
    const legacy=(await digest(url)).slice(0,16);
    const ep=async x=>(await digest(JSON.stringify(['vectors-v2',x,legacy]))).slice(0,32);
    const text='5'.repeat(64), endpoints=[await ep(owner),await ep(sibling),legacy];
    const rows=endpoints.map(e=>{
      const space=[text,e,model].join('|');
      return {key:space+'|2',space,dim:2,scale:1/127,q:new Int8Array([127,0]),createdAt:1,lastUsedAt:1};
    });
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
    return rows.map(r=>r.key);
  },{owner,sibling,url,model});
  await dlg.locator('[data-vr="clear-cache-start"]').click({timeout:5000});
  await dlg.locator('[data-vr="clear-cache-confirm"]').click({timeout:5000});
  await dlg.locator('#vr-clear-confirm').waitFor({state:'hidden',timeout:8000});
  const left=await page.evaluate(()=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('canon-semantic-vectors-v1',1);
    req.onsuccess=()=>{
      const db=req.result;
      const r=db.transaction('vectors').objectStore('vectors').getAllKeys();
      r.onsuccess=()=>{db.close();resolve(r.result);};r.onerror=()=>reject(r.error);
    };
  }));
  assert.deepEqual(keys.map(k=>left.includes(k)),[false,true,true]);
  await dlg.locator('[data-vr="close"]').click();
  console.log('PASS confirmed vector removal in real browser storage kept sibling and legacy entries');
}
async function tune(p,value) {
  const root=await menu(p);
  const fold=root.locator('details[data-ucon-fold="playTuning"]');
  if(!await fold.evaluate(n=>n.open,undefined,{timeout:5000}))await fold.locator('summary').click();
  if(value)await root.locator('[data-ucon-camp-pacing]').selectOption(value);
  else await root.locator('[data-ucon-act="clear-pacing"]').click();
  await p.waitForFunction(value=> (CanonEngine.engine.campaign().pacing??'')===value,value,{timeout:6000});
  await waitIdle(p);
  await root.locator('[data-ucon-act="close"]').click({timeout:5000});
}
try {
  await boot();
  await bind(page,packText(),480);
  await waitIdle(page);
  const initial=await inspect();
  assert.ok(initial.owner,'no local owner on stock account');
  await tune(page,'chapter');
  await page.evaluate(async()=>{
    const {engine:e,host:h}=CanonEngine, c=e.campaign();
    c.workshopSettings={maxRepairs:5,narrativePacing:'slow'};
    c.confirmedLocalKeys=['maxRepairs'];
    await e.setLivingWorldMode('off');
    await e.setHardAnchorPolicy('strict');
    const set=async profileId=>e.setWorldBaseline({version:1,capturedAt:100,profileId,books:['shared'],
      includeDisabled:false,extractInitVar:false,unitHashes:[],entries:[{book:'shared',uid:'1',title:'test',
        enabled:true,contentHash:'a'.repeat(64)}]});
    await e.setWorldProfile('terra');
    await set('terra');
    // Simulate a pre-existing local mute, including on hosts that do not expose the new mute API.
    c.worldSettings={basis:'',at:1,changes:[],additions:[],checked:{lore:0,entities:0,events:0,generic:[]},
      overrides:[{kind:'lore',id:'entry-1',book:'shared',uid:1,title:'test',action:'disable',
        content:'',original:'entry',originalHash:'b'.repeat(64),reason:'test',edited:true}]};
    h.saveMindPlans({chatId:c.chatId,branchId:c.branchId,fingerprint:'A-only',plans:[{entityId:'test',innerVoice:'A'}]});
    await e.setWorldProfile('sea');
    if(c.worldBaseline||h.loadMindPlans()||e.loreScan()?.overrides.size)throw Error('old profile leaked');
    let refused=false;
    try{await set('terra');}catch{refused=true;}
    if(!refused)throw Error('wrong baseline accepted');
    await set('sea');
    await e.setWorldProfile('terra');
    if(e.loreScan()?.overrides.get('shared|1')?.action!=='disable')throw Error('original mute lost');
  });
  const a=await inspect();
  assert.equal(a.marker,'A-only');
  assert.equal(a.book,'terra');
  console.log('PASS worldbook with identical book name and uid kept per-world mute');
  assert.equal(a.pacing,'chapter');
  assert.equal(a.policy,'strict');
  assert.equal(a.mode,'off');
  console.log('PASS real settings control and per-profile baseline rejection, switch back restored original');
  await newChat(page);
  await bind(page,packText(),480);
  await waitIdle(page);
  const b=await inspect();
  assert.notEqual(a.owner,b.owner);
  assert.notEqual(b.branch,a.branch);
  for(const k of ['pacing','mode','policy','repairs','profile','book','marker'])assert.equal(b[k],initial[k],k);
  await mock('/control',{clearLogs:true});
  await switchTo(a.name);
  const back=await inspect();
  assert.equal(back.repairs,5);
  assert.equal(back.marker,'A-only');
  assert.equal(back.owner,a.owner);
  assert.equal(back.book,'terra');
  await tune(page,'');
  const reset=await inspect();
  assert.equal(reset.pacing,initial.pacing);
  assert.equal(reset.duplicate,undefined);
  console.log('PASS same pack A / B isolated and reset through the console removed hidden legacy value');
  await notebook(1,true);
  await toggleSpoilers(true);
  await notebook(1);
  await toggleSpoilers(false);
  await notebook(2);
  await vectorCheck(a.owner,b.owner);
  await switchTo(b.name);
  await notebook(1);
  const renamed='wl-renamed-'+Date.now(), copied=renamed+'-copy';
  await changeFile(a.name,renamed);
  await switchTo(renamed);
  await notebook(2);
  console.log('PASS private assistant threads isolated across visibility and sibling, retained on rename');
  const r=await inspect();
  assert.equal(r.branch,a.branch);
  assert.equal(r.owner,a.owner);
  assert.equal(r.marker,'A-only');
  assert.equal(r.policy,'strict');
  assert.equal(r.pacing,initial.pacing);
  console.log('PASS rename retained branch, private memory and preferences after reload');
  await switchTo(b.name);
  await changeFile(renamed,copied,true);
  const refuseList=route=>route.fulfill({status:503,json:{error:'offline'}});
  await page.route('**/api/characters/chats',refuseList);
  await page.evaluate(async n=>(await import('/script.js')).openCharacterChat(n),copied);
  await page.waitForFunction(()=>CanonEngine.engine.status.phase==='conflict',null,{timeout:9000});
  const withheld=await inspect();
  assert.equal(withheld.name,renamed);
  assert.equal(withheld.owner,'');
  assert.equal((await current(page)).canWrite,false);
  await assert.rejects(page.evaluate(()=>CanonEngine.engine.setPacing('slow')));
  await page.unroute('**/api/characters/chats',refuseList);
  await switchTo(b.name);
  console.log('PASS file list unavailable: copy stayed read-only and received no original memory');
  await switchTo(copied);
  await notebook(1);
  const copy=await inspect();
  assert.equal(copy.parent,a.branch);
  assert.notEqual(copy.owner,a.owner);
  assert.notEqual(copy.branch,a.branch);
  assert.equal(copy.marker,undefined);
  await page.evaluate(async()=>{
    await CanonEngine.engine.setPacing('slow');
    await CanonEngine.engine.setWorldProfile('sea');
    CanonEngine.host.saveMindPlans(null);
  });
  assert.equal((await inspect()).book,'sea');
  await switchTo(renamed);
  const restored=await inspect();
  assert.equal(restored.book,'terra');
  assert.equal(restored.marker,'A-only');
  assert.equal(restored.pacing,initial.pacing);
  await switchTo(copied);
  assert.equal((await inspect()).branch,copy.branch);
  assert.equal((await inspect()).pacing,'slow');
  console.log('PASS identical file copy isolated, edits and memory clearing left parent intact');
  await switchTo(renamed);
  const native=await page.evaluate(async()=> (await import('/scripts/bookmarks.js')).createBranch(SillyTavern.getContext().chat.length-1));
  assert.ok(native);
  await switchTo(native.replace(/\.jsonl$/i,''));
  const child=await inspect();
  assert.equal(child.parent,a.branch);
  assert.notEqual(child.owner,copy.owner);
  assert.notEqual(child.owner,a.owner);
  assert.equal(child.marker,undefined);
  console.log('PASS native Luker branch acquired independent memory');
  await page.close();
  const mobile=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  await isolate(mobile);
  const phone=await mobile.newPage();
  await open(phone,renamed);
  const original=await inspect(phone);
  assert.equal(original.owner,a.owner);
  assert.equal(original.policy,'strict');
  assert.equal(original.book,'terra');
  await tune(phone,'chapter');
  await open(phone,b.name);
  assert.equal((await inspect(phone)).pacing,b.pacing);
  assert.equal((await inspect(phone)).owner,b.owner);
  assert.equal((await logs()).filter(x=>['main','task','aux'].includes(x.type)).length,0);
  console.log('PASS 390px touch layout, original and sibling after reload, zero generation while switching');
} finally { await browser.close(); }
