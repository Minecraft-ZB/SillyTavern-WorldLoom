// Disposable Luker only. No player data, external model or real save is needed.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { bind, logs, packText, send, mock, sleep, waitIdle } from './lib.mjs';
import { modelSession } from './model-session.mjs';

const tools={leap:'submit_time_skip',adjudicate:'submit_offscreen_event'};
const answers={leap:{events:[],mention:[],impossible:[],life:[],landing:''},
  adjudicate:{adjudications:[{event_id:'medic-ambush',decision:'occurred',account:'Mira 未能逃脱。',
    actors:['mira'],time:null,effects:[{op:'set',entity_id:'mira',predicate:'alive',value:false,until:'lasting'}],reason:'伏击发生。'}]}};
const rules=Object.entries(answers).map(([task,submit])=>({task,submit,response:submit}));
const {browser,page,boot,current,open,root,tap,shot,enter,close,menu,fit,
  dispatch,traces,names,setup,saved,errors}=await modelSession();
const toggle=root.locator('[data-ucon-global-set="taskToolTimeline"]');
const switches=()=>page.evaluate(()=>{
  const m=CanonEngine.host.model;
  return [m.taskToolPilot(),m.taskToolTurn(),m.taskToolPersona(),m.taskToolWorld(),m.taskToolReactions(),m.taskToolImpact(),m.taskToolTimeline()];
});
const reset=async()=>page.evaluate(async()=>{
  (await import('/script.js')).setUserName('User',{toastPersonaNameChange:false});
  const c=SillyTavern.getContext(), s=c.extensionSettings.canonEngine;
  Object.assign(s,{taskToolImpact:false,taskToolTimeline:false,taskToolReactions:false,taskToolWorld:false,taskToolPersona:false,taskToolPilot:false,taskToolTurn:false,taskToolSubmit:true});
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
  console.log('PASS default routes timeline through plain JSON.');
  await enter();await setup();saved.length=0;
  await tap(toggle);await focus(toggle);await fit(root);await focus(toggle);
  await shot('timeline-switch');
  await close();await sleep(1650);
  assert.deepEqual(await switches(),[false,false,false,false,false,false,true]);
  assert.deepEqual(saved,[]);assert.deepEqual(await logs(),[]);
  await open(page,chat);await closeInspector();
  assert.deepEqual(await switches(),[false,false,false,false,false,false,true]);
  console.log('PASS opt-in persists on its own with zero model or campaign writes.');

  const state=()=>page.evaluate(()=>{
    const s=CanonEngine.engine.current.replay.state;
    return {clock:s.clock.lo,events:[...s.dispositions].map(([k,d])=>[k,d.disposition]),
      messages:SillyTavern.getContext().chat.map(m=>m.mes)};
  });
  const pack=JSON.parse(packText());
  pack.pack_id='timeline-'+randomUUID().slice(0,10);
  const target=pack.events.find(e=>e.id==='medic-ambush');
  target.classification='HARD';
  target.required_description='Mira is lost in the ambush.';
  target.canonical_preconditions={all:[{fact:{entity_id:'mira',predicate:'alive',value:false}}]};
  await bind(page,JSON.stringify(pack),1440+540);await waitIdle(page);
  const original=await state();
  const wrong={...answers.leap,events:[{event_id:target.id,decision:'occurred',player_part:'签下协议',account:'他已经加入了议会。'}]};
  await setup([{task:'leap',submit:wrong}]);
  await send(page,'{{time_leap:D1 11:00}}\n我待在房间里看海。');
  const started=await state(), bad=await logsByTask();
  console.log('LEAP_REJECT',JSON.stringify(bad),(await current(page)).phase);
  assert.deepEqual(bad.filter(t=>['main','adjudicate','leap'].includes(t[0])),[['leap',[tools.leap]]]);
  assert.equal(started.clock,original.clock);assert.deepEqual(started.events,original.events);
  assert.equal(started.messages.length,original.messages.length+1);
  await shot('timeline-refused');
  console.log('PASS unsupported participation does not advance time, adjudicate, repeat or write a story.');
  const retry=async()=>{await page.evaluate(()=>CanonEngine.engine.retry());await waitIdle(page);};
  const contested={adjudications:[{...answers.adjudicate.adjudications[0],decision:'omitted',effects:[],account:'',reason:'也许没有发生。'}]};
  await setup([rules[0],{task:'adjudicate',submit:contested}]);await retry();
  const failed=await logsByTask();
  console.log('JUDGE_REJECT',JSON.stringify(failed),(await current(page)).phase);
  const selected=log=>log.filter(t=>['main','adjudicate','leap'].includes(t[0]));
  assert.deepEqual(selected(failed),[['leap',[tools.leap]],['adjudicate',[tools.adjudicate]]]);
  assert.deepEqual(await state(),started);
  await shot('timeline-conflict');
  console.log('PASS invalid ruling stops without a forced second ruling or a draft.');
  const story='你在房间里看海，窗外的水面渐渐亮起来。';
  await setup(rules);await mock('/control',{mainQueue:[story]});await retry();
  const ok=await state(), finished=await logsByTask();
  console.log('ARRIVE',JSON.stringify(finished),(await current(page)).phase,ok.clock,JSON.stringify(ok.events));
  assert.deepEqual(selected(finished),[...selected(failed),['main',[]]]);
  assert.ok(ok.clock>=1440+660);
  assert.equal(ok.messages.at(-1),story);assert.equal(ok.messages.length,started.messages.length+1);
  assert.deepEqual(ok.events.filter(([id])=>id===target.id),[[target.id,'occurred']]);
  assert.equal(ok.events.some(([id])=>id==='council-broadcast'),false);
  console.log('PASS manual retry lands at the requested time, one ruling, no unrelated future event.');
  await setup();await open(page,chat);await closeInspector();await sleep(420);
  assert.deepEqual(await state(),ok);assert.deepEqual(await logs(),[]);
  await shot('timeline-story');
  console.log('PASS reopened clock, decisions and messages match without further calls.');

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
  await shot('timeline-failure').catch(()=>{});throw e;
}finally{
  if(ready){await reset().catch(()=>{});await sleep(1650);}
  await browser.close();
}
