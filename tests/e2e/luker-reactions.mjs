// Disposable Luker only. No player data, external model or real save is needed.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { bind, logs, packText, send, mock, sleep, waitIdle } from './lib.mjs';
import { modelSession } from './model-session.mjs';

const tools={integrate:'submit_world_reactions',ends:'submit_state_expiries'};
const contact='米拉想借一条小船。';
const invitation={ref:'r1',scope_kind:'event',scope_ref:'medic-ambush',target_event_id:'medic-ambush',
  actors:['mira'],kind:'invitation',motivation:'去对岸拿药。',knowledge:'认识这位渔夫。',contact,
  required:true,required_basis:'玩家一定答应过。',direct_impact:true};
const answers={
  integrate:{assessments:[],opportunities:[invitation]},
  ends:{ends:[{n:1,until:{minutes:30}}]},
};
const rules=Object.entries(answers).map(([task,submit])=>({task,submit,response:submit}));
const {browser,page,boot,current,open,root,tap,shot,enter,close,menu,fit,
  dispatch,traces,names,setup,saved,errors}=await modelSession();
const toggle=root.locator('[data-ucon-global-set="taskToolReactions"]');
const switches=()=>page.evaluate(()=>{
  const m=CanonEngine.host.model;
  return [m.taskToolPilot(),m.taskToolTurn(),m.taskToolPersona(),m.taskToolWorld(),m.taskToolReactions()];
});
const reset=async()=>page.evaluate(async()=>{
  (await import('/script.js')).setUserName('User',{toastPersonaNameChange:false});
  const c=SillyTavern.getContext(), s=c.extensionSettings.canonEngine;
  Object.assign(s,{taskToolReactions:false,taskToolWorld:false,taskToolPersona:false,taskToolPilot:false,taskToolTurn:false,taskToolSubmit:true});
  delete s.taskPrePrompt;
  c.powerUserSettings.persona_description='';
  c.saveSettingsDebounced();
});
const closeInspector=async()=>{
  const x=page.locator('#canon-inspector [data-act="close"]');
  if(await x.isVisible()){await tap(x);await x.waitFor({state:'hidden'});}
};
const contactsPanel=async()=>{
  await menu();
  await tap(root.locator('[data-ucon-act="inspect"]'));
  const panel=page.locator('#canon-inspector');
  await panel.waitFor();
  const chooser=panel.locator('.ci-chooser');
  if(await chooser.isVisible())await chooser.selectOption('contacts');
  else await tap(panel.locator('.ci-nav [data-tab="contacts"]'));
  return panel;
};
const logsByTask=async()=> (await logs()).map(x=>[x.task||x.type,x.submissionNames??[]]);
const setDescription=description=>page.evaluate(async value=>{
  (await import('/script.js')).setUserName('林舟',{toastPersonaNameChange:false});
  const c=SillyTavern.getContext();
  c.powerUserSettings.persona_description=value;
  // The next step can reload the page faster than a debounced host settings write.
  await c.saveSettings();
},description);
const inspect=()=>page.evaluate(()=>{
  const e=CanonEngine.engine,c=e.campaign(), state=e.current.replay.state;
  const fact=state.facts.get('mira|status')?.at(-1);
  const status=min=>e.current.index.entityState('mira',{tick:fact.tick+min}).facts.find(f=>f.predicate==='status')?.value??null;
  return {
    story:{records:c.ledgerRecords,manual:c.manualRecords,readings:c.interpretations,profiles:c.playerProfiles,
      chat:SillyTavern.getContext().chat.map(m=>m.mes)},
    cache:c.integrationCache, fact, nearEnd:fact&&status(29), end:fact&&status(30),
  };
});
const refresh=()=>page.evaluate(async()=>{
  try{return {count:await CanonEngine.engine.refreshIntegration()};}
  catch(e){return {error:String(e.message).slice(0,160)};}
});
const focus=async el=>{await el.evaluate(e=>e.scrollIntoView({block:'center'}));await sleep(310);};
let ready=false;
try{
  await boot();ready=true;await closeInspector();
  page.setDefaultTimeout(11000);
  const chat=(await current(page)).name;
  assert.deepEqual(await switches(),[false,false,false,false,false]);
  await setup(rules);
  for(const task of Object.keys(tools)) await dispatch(task);
  assert.deepEqual(names(),['','']);
  console.log('PASS default routes both tasks through plain JSON.');
  await enter();await setup();saved.length=0;
  await tap(toggle);await focus(toggle);await fit(root);await focus(toggle);
  await shot('reaction-switch');
  await close();await sleep(1650);
  assert.deepEqual(await switches(),[false,false,false,false,true]);
  assert.deepEqual(saved,[]);assert.deepEqual(await logs(),[]);
  await open(page,chat);await closeInspector();
  assert.deepEqual(await switches(),[false,false,false,false,true]);
  console.log('PASS opt-in persists on its own with zero model or campaign writes.');
  await page.evaluate(()=>{SillyTavern.getContext().extensionSettings.canonEngine.taskPrePrompt={
    enabled:true,text:'CALM_LAB',scope:'selected',groups:['other','review']};});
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

  const pack=JSON.parse(packText());
  pack.pack_id='reaction-'+randomUUID().slice(0,12);
  pack.title='海港日记';
  pack.predicates.push({id:'status',description:'A person’s situation.',value_type:'string'});
  await setDescription('我叫林舟，住在港口，靠打鱼为生。');
  await bind(page,JSON.stringify(pack),1440+570);await waitIdle(page);
  const story='Mira 在长椅上睡着了。远处的潮声一阵接一阵。';
  const player='我在港口安静地听着潮声。';
  const time={day:1,minute:575};
  const review={task:'evaluate',patch:{scene_end:{lo:time,hi:time,precision:'minute'},
    transitions:[{op:'set',entity_id:'mira',predicate:'status',value:'熟睡',quote:'Mira 在长椅上睡着了',occurrence_ref:null}]}};
  await setup([...rules,review,
    {task:'extract_user',response:{statements:[],references:[],scene_entities:['mira']}}]);
  await mock('/control',{mainQueue:[story]});
  const before=await current(page);
  await send(page,player);
  const after=await current(page), counts=await logsByTask();
  console.log('REACTIONS',JSON.stringify(counts),after.phase,after.messages-before.messages);
  assert.ok(after.phase==='idle'&&!after.conflict&&after.messages===before.messages+2);
  for(const [task,name] of Object.entries(tools)){
    assert.deepEqual(counts.filter(([t])=>t===task),[[task,[name]]]);
    assert.equal(names().filter(t=>t===name).length,1);
  }
  assert.equal(counts.filter(([t])=>t==='main').length,1);
  assert.equal(counts.filter(([t])=>t==='evaluate').length,1);
  const expiry=(await logs()).find(x=>x.task==='ends');
  assert.match(JSON.stringify(expiry.messages),/CANON_ENGINE_TASK:evaluate/);
  assert.match(expiry.input.question,/mira.status/);
  assert.ok((await page.locator('#chat .mes .mes_text').last().innerText()).includes(story));
  await shot('reaction-story');
  console.log('PASS one live turn, one review, one nested expiry question and one story on screen.');
  const good=await inspect();
  assert.equal(good.fact.tick,1440+575);
  assert.equal(good.fact.end-good.fact.tick,30);
  assert.equal(good.nearEnd,'熟睡');
  assert.equal(good.end,null);
  console.log('PASS status is live at +29 minutes, gone at +30.');
  const offer=good.cache.opportunities[0];
  assert.equal(offer.contact,contact);assert.equal(offer.directImpact,false);
  assert.ok(!offer.required);
  console.log('PASS no fabricated commitment can force the player to accept the invitation.');
  await open(page,chat);await sleep(600);
  assert.deepEqual(await inspect(),good);assert.deepEqual(await logsByTask(),counts);
  await closeInspector();
  console.log('PASS reopen keeps the story, exact expiry and local reaction without a new request.');
  await page.evaluate(()=>CanonEngine.engine.setSpoilers(true));
  const panel=await contactsPanel(), button=panel.locator('[data-act="ni-refresh"]');
  await focus(button);await fit(panel);await focus(button);
  assert.ok((await panel.innerText()).includes(contact));
  await shot('reaction-review');
  await setup(rules);
  await tap(button);
  await waitIdle(page);
  assert.deepEqual(await logsByTask(),[['integrate',[tools.integrate]]]);
  const locked=await inspect();
  assert.deepEqual(locked.story,good.story);
  assert.equal(locked.cache.opportunities[0].contact,contact);
  assert.ok(!locked.cache.opportunities[0].required);
  await closeInspector();
  console.log('PASS inspector refresh makes a single checked call without replacing story facts.');

  for(const [label,rule] of [
    ['wrong target',{submit:{assessments:[],opportunities:[{...invitation,target_event_id:'bad-event'}]}}],
    ['invented actor',{submit:{assessments:[],opportunities:[{...invitation,actors:['mira','unknown']} ]}}],
    ['service busy',{status:503,providerReply:{error:{code:503,message:'Service unavailable'}}}],
  ]){
    await setup([{task:'integrate',...rule}]);
    const result=await refresh();
    assert.ok(result.error,label);
    assert.deepEqual(names(),[tools.integrate]);
    assert.deepEqual((await logsByTask()).map(([t])=>t),['integrate']);
    assert.deepEqual(await inspect(),locked);
    console.log('PASS',label,'cannot replace prior reactions, no resend.');
  }
  await setup([{...rules[0],delayMs:650}]);
  const outbound=page.waitForRequest(r=>r.url().includes('/api/backends/chat-completions/generate'));
  const inFlight=refresh();
  await outbound;
  await page.evaluate(()=>{SillyTavern.getContext().extensionSettings.canonEngine.taskToolReactions=false;});
  assert.ok((await inFlight).error);
  assert.deepEqual(names(),[tools.integrate]);
  assert.deepEqual(await inspect(),locked);
  // The simulated in-flight setting change bypassed the UI. Persist the restored
  // choice before the next page load, just like a real settings click.
  await page.evaluate(async()=>{
    const c=SillyTavern.getContext();c.extensionSettings.canonEngine.taskToolReactions=true;
    await c.saveSettings();
  });
  console.log('PASS switching off in flight discards a late answer without saving or retrying.');
  await setup();await open(page,chat);await closeInspector();await sleep(500);
  assert.deepEqual(await inspect(),locked);assert.deepEqual(await logs(),[]);
  await enter();await focus(toggle);
  assert.equal(await toggle.isChecked(),true,'persisted switch after the in-flight test');
  await tap(toggle);await toggle.waitFor();
  assert.equal(await toggle.isChecked(),false,'unchecked after a real click');
  await close();await sleep(1600);
  assert.deepEqual(await switches(),[false,false,false,false,false]);
  assert.deepEqual(await inspect(),locked);assert.deepEqual(await logs(),[]);
  console.log('PASS turning off keeps history and sends nothing on its own.');
  await enter();await focus(toggle);await tap(toggle);await close();await sleep(1600);
  assert.deepEqual(await switches(),[false,false,false,false,true]);
  const second='Mira 站了起来，看起来很疲惫。';
  await setup([rules[0],{task:'ends',submit:{ends:[{n:1,until:'1m'},{n:1,until:'lasting'}]}},
    {task:'evaluate',patch:{transitions:[{op:'set',entity_id:'mira',predicate:'status',value:'疲惫',quote:'看起来很疲惫',occurrence_ref:null}]}}]);
  await mock('/control',{mainQueue:[second]});
  await send(page,'我望向长椅。');
  const held=await inspect(), stopped=await logsByTask();
  assert.deepEqual(stopped.filter(([t])=>t==='ends'),[['ends',[tools.ends]]]);
  assert.equal(stopped.filter(([t])=>t==='main').length,1);
  assert.equal(stopped.filter(([t])=>t==='evaluate').length,1);
  assert.equal(names().filter(t=>t===tools.ends).length,1);
  assert.deepEqual(held.fact,good.fact);
  assert.equal(held.end,null);
  assert.ok(held.story.chat.includes(story));
  const failure=await page.evaluate(()=>CanonEngine.engine.campaign().recoveryState);
  assert.equal(failure.errorKind,'invalid_model_json');
  assert.match(failure.reason,/编号重复/);
  assert.deepEqual(errors,[]);
  console.log('PASS duplicate expiry answers stop after one follow-up, retaining prior story and timed fact.');
}catch(e){
  console.error('Trace',JSON.stringify(traces).slice(-1100));
  console.error('Engine',await page.evaluate(()=>CanonEngine.engine.status.message?.slice(0,240)).catch(()=>null));
  await shot('reaction-failure').catch(()=>{});throw e;
}finally{
  if(ready){await reset().catch(()=>{});await sleep(1650);}
  await browser.close();
}
