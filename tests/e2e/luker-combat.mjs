// Disposable Luker only. No player data, external model or real save is needed.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { bind, logs, packText, send, mock, sleep, waitIdle } from './lib.mjs';
import { modelSession } from './model-session.mjs';

const tools={combat_who:'submit_combat_identity',combat_fill:'submit_combat_background',combat:'submit_combat_ruling'};
const answers={combat_who:{people:[{name:'medic woman',id:'mira',why:'The medic wears a white coat.'}],things:[]},
 combat_fill:{people:[]},combat:{reasoning:'A training session by the pier.',player_outcomes:[{quote:'挡住木剑',stands:true}],exchanges:[{actor:'mira',text:'Mira 收回木剑。',basis:[{ref:'judgement'}]}],statuses:[],witnessed:[],over:true,over_why:'The drill ends.',stop_at:''}};
const rules=Object.entries(answers).map(([task,submit])=>({task,submit,response:submit}));
const {browser,page,boot,current,open,root,tap,shot,enter,close,menu,fit,
  dispatch,traces,names,setup,saved,errors}=await modelSession();
const toggle=root.locator('[data-ucon-global-set="taskToolCombat"]');
const switches=()=>page.evaluate(()=>{
  const m=CanonEngine.host.model;
  return [m.taskToolPilot(),m.taskToolTurn(),m.taskToolPersona(),m.taskToolWorld(),m.taskToolReactions(),m.taskToolImpact(),m.taskToolCombat()];
});
const reset=async()=>page.evaluate(async()=>{
  (await import('/script.js')).setUserName('User',{toastPersonaNameChange:false});
  const c=SillyTavern.getContext(), s=c.extensionSettings.canonEngine;
  Object.assign(s,{taskToolImpact:false,taskToolCombat:false,taskToolReactions:false,taskToolWorld:false,taskToolPersona:false,taskToolPilot:false,taskToolTurn:false,taskToolSubmit:true});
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
  console.log('PASS default routes combat through plain JSON.');
  await enter();await setup();saved.length=0;
  await tap(toggle);await focus(toggle);await fit(root);await focus(toggle);
  await shot('combat-switch');
  await close();await sleep(1650);
  assert.deepEqual(await switches(),[false,false,false,false,false,false,true]);
  assert.deepEqual(saved,[]);assert.deepEqual(await logs(),[]);
  await open(page,chat);await closeInspector();
  assert.deepEqual(await switches(),[false,false,false,false,false,false,true]);
  console.log('PASS opt-in persists on its own with zero model or campaign writes.');

  const pack=JSON.parse(packText());
  pack.pack_id='fight-'+randomUUID().slice(0,12);
  await page.evaluate(()=>{SillyTavern.getContext().powerUserSettings.persona_description='我是港口的守卫，正在练习木剑。';});
  await bind(page,JSON.stringify(pack),1440+360);await waitIdle(page);
  const view=()=>page.evaluate(()=>{const e=CanonEngine.engine;
    return {messages:SillyTavern.getContext().chat.map(m=>m.mes),judgments:e.current.replay.applied
      .filter(r=>r.interp.combat).map(r=>({fighters:r.interp.combat.fighters,outcomes:r.interp.combat.outcomes}))};});
  const start=await view();
  const extract={task:'extract_user',patch:{fight:{state:'starts',participants:['medic woman'],new_people:[
    {name:'medic woman',description:'medic woman with first aid kit',quote:'穿白外套、背着急救箱的女医生'}],why:'比试木剑'}}};
  const invalid={...answers.combat,player_outcomes:[{quote:'挡住木剑',stands:false,basis:[{ref:'judgement'}],why:'I prefer another result.'}]};
  await setup([extract,rules[0],rules[1],{task:'combat',submit:invalid}]);
  await send(page,'我和穿白外套、背着急救箱的女医生练习。我抬手挡住木剑。');
  const bad=await logsByTask(), after=await view();
  const selected=xs=>xs.filter(([t])=>t.startsWith('combat')||t==='main');
  console.log('BAD_RULING',JSON.stringify(bad),(await current(page)).phase);
  assert.deepEqual(selected(bad),Object.entries(tools).map(([t,k])=>[t,[k]]));
  assert.equal((await current(page)).phase,'error');
  assert.equal(after.messages.length,start.messages.length+1);assert.deepEqual(after.judgments,[]);
  await shot('combat-refused');
  console.log('PASS recognized the medic and requested missing background; an unfounded reversal stopped before the story with no new ruling.');
  const retry=async()=>{await page.evaluate(()=>CanonEngine.engine.retry());await waitIdle(page);};
  await setup([extract,rules[0],{task:'combat_fill',submit:{people:[{who:'missing',links:[]}]}}]);
  await retry();
  const blocked=await logsByTask();
  console.log('BAD_FILL',JSON.stringify(blocked),(await current(page)).phase);
  assert.deepEqual(selected(blocked),[['combat_fill',[tools.combat_fill]]]);
  assert.deepEqual(await view(),after);
  console.log('PASS unrelated background stops before judgement and reuses the accepted identity.');
  const story='你稳稳挡住了木剑。Mira 收回木剑，笑着结束了练习。';
  await setup([extract,...rules]);await mock('/control',{mainQueue:[story]});
  await retry();
  const good=await logsByTask(),ok=await view();
  console.log('GOOD_RULING',JSON.stringify(good),(await current(page)).phase,JSON.stringify(ok.judgments));
  assert.deepEqual(selected(good),[['combat_fill',[tools.combat_fill]],['combat',[tools.combat]],['main',[]]]);
  assert.equal(ok.judgments.length,1);assert.ok(ok.judgments[0].fighters.includes('mira'));
  assert.equal(ok.judgments[0].outcomes[0].stands,true);
  assert.equal(ok.messages.length,after.messages.length+1);assert.equal(ok.messages.at(-1),story);
  console.log('PASS one voluntary retry, one reply and one supported ruling.');
  await setup();await open(page,chat);await closeInspector();await sleep(380);
  assert.deepEqual(await view(),ok);assert.deepEqual(await logs(),[]);
  await shot('combat-story');
  console.log('PASS fighters, accepted action and reply agree after reopening without a further call.');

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
  await shot('combat-failure').catch(()=>{});throw e;
}finally{
  if(ready){await reset().catch(()=>{});await sleep(1650);}
  await browser.close();
}
