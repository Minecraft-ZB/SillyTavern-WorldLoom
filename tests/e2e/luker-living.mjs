// Disposable Luker only. No player data, external model or real save is needed.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { bind, logs, packText, send, mock, sleep, waitIdle } from './lib.mjs';
import { modelSession } from './model-session.mjs';

const tools={living_world:'submit_living_world'};
const answers={living_world:{pulses:[],agendas:[],cross_relations:[]}};
const rules=Object.entries(answers).map(([task,submit])=>({task,submit,response:submit}));
const {browser,page,boot,current,open,root,tap,shot,enter,close,menu,fit,
  dispatch,traces,names,setup,saved,errors}=await modelSession();
const toggle=root.locator('[data-ucon-global-set="taskToolLiving"]');
const switches=()=>page.evaluate(()=>{
  const m=CanonEngine.host.model;
  return [m.taskToolPilot(),m.taskToolTurn(),m.taskToolPersona(),m.taskToolWorld(),m.taskToolReactions(),m.taskToolImpact(),m.taskToolLiving()];
});
const reset=async()=>page.evaluate(async()=>{
  (await import('/script.js')).setUserName('User',{toastPersonaNameChange:false});
  const c=SillyTavern.getContext(), s=c.extensionSettings.canonEngine;
  Object.assign(s,{taskToolImpact:false,taskToolLiving:false,taskToolReactions:false,taskToolWorld:false,taskToolPersona:false,taskToolPilot:false,taskToolTurn:false,taskToolSubmit:true});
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
  console.log('PASS default routes living through plain JSON.');
  await enter();await setup();saved.length=0;
  await tap(toggle);await focus(toggle);await fit(root);await focus(toggle);
  await shot('living-switch');
  await close();await sleep(1650);
  assert.deepEqual(await switches(),[false,false,false,false,false,false,true]);
  assert.deepEqual(saved,[]);assert.deepEqual(await logs(),[]);
  await open(page,chat);await closeInspector();
  assert.deepEqual(await switches(),[false,false,false,false,false,false,true]);
  console.log('PASS opt-in persists on its own with zero model or campaign writes.');

  const pack=JSON.parse(packText());
  pack.pack_id='living-'+randomUUID().slice(0,12);
  await bind(page,JSON.stringify(pack),1440+480);await waitIdle(page);
  await page.evaluate(()=>CanonEngine.engine.setLivingWorldMode('manual'));
  const state=()=>page.evaluate(()=>({batches:CanonEngine.engine.campaign().livingWorld?.batches||[],
    messages:SillyTavern.getContext().chat.map(m=>m.mes)}));
  const pulse={op:'spawn',id:'harbor-sale',stage:'escalating',topic_label:'码头拍卖',entity_ids:['council'],place_ids:['harbor'],
    secret_truth:'议会正在准备拍卖会。',circle_scoped:null,public_open:{medium:'告示板',public_basis:'议会张贴了公告',
    headline:'港口公告',summary:'码头将拍卖一批补给箱。',scheduled_time:{day:2,minute:660}},expires_time:{day:5,minute:720}};
  const run=async (pulses,valid)=>{
    await setup([{task:'living_world',submit:{pulses,agendas:[]}}]);
    const r=await page.evaluate(()=>CanonEngine.engine.evolveLivingWorld());
    const calls=await logsByTask();
    console.log('WORLD_UPDATE',JSON.stringify(calls),JSON.stringify(r).slice(0,190));
    assert.deepEqual(calls,[['living_world',[tools.living_world]]]);assert.equal(r.ok,valid);
  };
  const initial=await state();
  await run([pulse],true);
  const active=await state();assert.equal(active.batches.length,initial.batches.length+1);
  assert.deepEqual(active.messages,initial.messages);
  console.log('PASS one manual update created one topic without changing the story.');
  for(const [why,replies] of [
    ['duplicate spawn',[pulse]],
    ['unrelated update',[{...pulse,id:'missing',op:'advance'}]],
    ['invalid date',[{...pulse,op:'advance',expires_time:{day:0,minute:30}}]],
    ['mixed identity',[{...pulse,op:'advance',entity_ids:['council','unknown']}]],
  ]){
    await run(replies,false);assert.deepEqual(await state(),active);
    console.log('PASS',why,'keeps the previously saved topic without another call.');
  }
  await run([{...pulse,op:'advance',secret_truth:'议会已经清点完毕。'}],true);
  const ok=await state();assert.equal(ok.batches.length,active.batches.length+1);
  assert.deepEqual(ok.messages,initial.messages);
  await setup();await open(page,chat);await closeInspector();await sleep(390);
  assert.deepEqual(await state(),ok);assert.deepEqual(await logs(),[]);
  console.log('PASS valid update, durable batches, no replay request after reopening.');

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
  await shot('living-failure').catch(()=>{});throw e;
}finally{
  if(ready){await reset().catch(()=>{});await sleep(1650);}
  await browser.close();
}
