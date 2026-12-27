// Disposable Luker only. No player data, external model or real save is needed.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { bind, logs, packText, send, mock, sleep, waitIdle } from './lib.mjs';
import { modelSession } from './model-session.mjs';

const tools={copilot:'submit_correction_proposal'};
const answers={copilot:{diagnosis:'本局记载需要更正。',statement:'Mira 已经去世。',corrections:[{entity:'mira',predicate:'alive',value:false,why:'玩家明确希望这样更正。'}],accept_as_is:false}};
const rules=Object.entries(answers).map(([task,submit])=>({task,submit,response:submit}));
const {browser,page,boot,current,open,root,tap,shot,enter,close,menu,fit,
  dispatch,traces,names,setup,saved,errors}=await modelSession();
const toggle=root.locator('[data-ucon-global-set="taskToolCopilot"]');
const switches=()=>page.evaluate(()=>{
  const m=CanonEngine.host.model;
  return [m.taskToolPilot(),m.taskToolTurn(),m.taskToolPersona(),m.taskToolWorld(),m.taskToolReactions(),m.taskToolImpact(),m.taskToolCopilot()];
});
const reset=async()=>page.evaluate(async()=>{
  (await import('/script.js')).setUserName('User',{toastPersonaNameChange:false});
  const c=SillyTavern.getContext(), s=c.extensionSettings.canonEngine;
  Object.assign(s,{taskToolImpact:false,taskToolCopilot:false,taskToolReactions:false,taskToolWorld:false,taskToolPersona:false,taskToolPilot:false,taskToolTurn:false,taskToolSubmit:true});
  delete s.taskPrePrompt;
  c.powerUserSettings.persona_description='';
  c.saveSettingsDebounced();
});
const closeInspector=async()=>{
  const x=page.locator('#canon-inspector [data-act="close"]');
  if(await x.isVisible()){await tap(x);await x.waitFor({state:'hidden'});}
};
const logsByTask=async()=> (await logs()).map(x=>[x.task||x.type,x.submissionNames??[]]);
const focus=async el=>{await el.evaluate(e=>e.scrollIntoView({block:'center'}));await sleep(310);};
let ready=false;
try{
  await boot();ready=true;await closeInspector();
  page.setDefaultTimeout(11000);
  const chat=(await current(page)).name;
  assert.deepEqual(await switches(),[false,false,false,false,false,false,false]);
  await setup(rules);
  for(const task of Object.keys(tools)) await dispatch(task);
  assert.deepEqual(names(),Object.keys(tools).map(()=>''));
  console.log('PASS default routes copilot through plain JSON.');
  await enter();await setup();saved.length=0;
  await tap(toggle);await focus(toggle);await fit(root);await focus(toggle);
  await shot('copilot-switch');
  await close();await sleep(1650);
  assert.deepEqual(await switches(),[false,false,false,false,false,false,true]);
  assert.deepEqual(saved,[]);assert.deepEqual(await logs(),[]);
  await open(page,chat);await closeInspector();
  assert.deepEqual(await switches(),[false,false,false,false,false,false,true]);
  console.log('PASS opt-in persists on its own with zero model or campaign writes.');

  const pack=JSON.parse(packText());
  pack.pack_id='assist-'+randomUUID().slice(0,12);
  await bind(page,JSON.stringify(pack),480);await waitIdle(page);
  await page.evaluate(()=>CanonEngine.engine.setSpoilers(true));
  const story='Mira 早已不在人世，诊所的门锁着。DEAD_G';
  const review={task:'evaluate',match:'DEAD_G',patch:{state_claims:[{entity_id:'mira',predicate:'alive',value:false,quote:'早已不在人世',at:null}]}};
  const view=()=>page.evaluate(()=>{const e=CanonEngine.engine;return {phase:e.copilot.phase,
    message:e.copilot.message?.slice(0,125),changes:e.corrections().length,chat:SillyTavern.getContext().chat.map(m=>m.mes)};});
  await setup([review]);await mock('/control',{mainQueue:Array(12).fill(story)});
  await send(page,'我去诊所找 Mira。');
  const before=await view();
  console.log('CONFLICT',(await current(page)).phase,JSON.stringify(await logsByTask()));
  assert.equal((await current(page)).phase,'error');assert.ok(!before.chat.includes(story));
  const btn=page.locator('.canon-status [data-act="copilot"]').first();
  await tap(btn);
  const panel=page.locator('#canon-copilot');
  const wish=async()=>{
    await panel.locator('.canon-wish').fill('Mira 在这局里已经去世，按这个来。');
    await tap(panel.locator('[data-c="wish"]'));
  };
  const wait=async phase=>page.waitForFunction(p=>CanonEngine.engine.copilot.phase===p,phase,{timeout:30000});
  assert.match(await panel.innerText(),/每次只请模型提议一次|One proposal/);
  await setup([{task:'copilot',submit:{...answers.copilot,corrections:[{entity:'unknown',predicate:'alive',value:false}]}}]);
  await wish();await wait('failed');
  console.log('CP_INVALID',JSON.stringify(await logsByTask()));
  assert.deepEqual(await logsByTask(),[['copilot',[tools.copilot]]]);assert.deepEqual((await view()).chat,before.chat);
  await shot('copilot-refused');
  console.log('PASS invalid proposal does not retry, accept as-is, run a draft or write a correction.');
  await setup([review,...rules]);await mock('/control',{mainQueue:[story]});
  await wish();await wait('pending');await sleep(340);
  const checked=await view(),calls=await logsByTask();
  console.log('CP_PREVIEW',JSON.stringify(calls));
  assert.deepEqual(calls.filter(t=>t[0]==='copilot'),[['copilot',[tools.copilot]]]);
  assert.equal(calls.filter(t=>t[0]==='main').length,1);
  assert.deepEqual(checked.chat,before.chat);assert.equal(checked.changes,before.changes);
  await shot('copilot-preview');
  console.log('PASS one proposal and one pending reply; no published story or approved change before confirmation.');
  await tap(panel.locator('[data-c="approve"]'));
  await waitIdle(page);await wait('idle');
  const done=await view();
  assert.equal(done.chat.at(-1),story);assert.equal(done.changes,before.changes+1);
  assert.equal(done.chat.length,before.chat.length+1);
  console.log('PASS approval releases one tested reply and one correction.');
  await setup();await open(page,chat);await closeInspector();await sleep(480);
  const reopened=await view();assert.deepEqual(reopened.chat,done.chat);
  assert.equal(reopened.changes,done.changes);assert.deepEqual(await logs(),[]);
  await shot('copilot-story');
  console.log('PASS correction and text survive reopen without another request.');

  await page.evaluate(()=>{SillyTavern.getContext().extensionSettings.canonEngine.taskPrePrompt={
    enabled:true,text:'CALM_LAB',scope:'all'};});
  for (const r of rules){
    await setup([{...r,rejectTools:true}]);
    const out=await dispatch(r.task);
    assert.deepEqual(JSON.parse(out.result),r.submit);
    assert.deepEqual(names(),[tools[r.task],'']);
    assert.ok(traces[0].guided&&!traces[1].guided&&traces.every(t=>t.preset));
    assert.deepEqual(await logsByTask(),[[r.task,[tools[r.task]]],[r.task,[]]]);
    console.log('PASS',r.task,'explicit 400 allows one ordinary answer with the same preset.');
  }
  await page.evaluate(()=>{delete SillyTavern.getContext().extensionSettings.canonEngine.taskPrePrompt;});
  assert.deepEqual(errors,[]);
}catch(e){
  console.error('Trace',JSON.stringify(traces).slice(-1100));
  console.error('Engine',await page.evaluate(()=>CanonEngine.engine.status.message?.slice(0,240)).catch(()=>null));
  await shot('copilot-failure').catch(()=>{});throw e;
}finally{
  if(ready){await reset().catch(()=>{});await sleep(1650);}
  await browser.close();
}
