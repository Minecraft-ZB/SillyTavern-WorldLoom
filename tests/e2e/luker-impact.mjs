// Disposable Luker only. No player data, external model or real save is needed.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { bind, logs, packText, send, mock, sleep, waitIdle } from './lib.mjs';
import { modelSession } from './model-session.mjs';

const target='conflict-begins',tool='submit_story_impact';
const tools={impact:tool};
const answers={impact:{
  changed:[],affected_anchors:[target],affected_steps:[],scope:'unknown',severity:'major',
  replan:true,explanation:'也许代表们已经和解，冲突不会发生。',anchor_erosions:[],
}};
const rules=Object.entries(answers).map(([task,submit])=>({task,submit,response:submit}));
const {browser,page,boot,current,open,root,tap,shot,enter,close,menu,fit,
  dispatch,traces,names,setup,saved,errors}=await modelSession();
const toggle=root.locator('[data-ucon-global-set="taskToolImpact"]');
const switches=()=>page.evaluate(()=>{
  const m=CanonEngine.host.model;
  return [m.taskToolPilot(),m.taskToolTurn(),m.taskToolPersona(),m.taskToolWorld(),m.taskToolReactions(),m.taskToolImpact()];
});
const reset=async()=>page.evaluate(async()=>{
  (await import('/script.js')).setUserName('User',{toastPersonaNameChange:false});
  const c=SillyTavern.getContext(), s=c.extensionSettings.canonEngine;
  Object.assign(s,{taskToolImpact:false,taskToolReactions:false,taskToolWorld:false,taskToolPersona:false,taskToolPilot:false,taskToolTurn:false,taskToolSubmit:true});
  delete s.taskPrePrompt;
  c.powerUserSettings.persona_description='';
  c.saveSettingsDebounced();
});
const closeInspector=async()=>{
  const x=page.locator('#canon-inspector [data-act="close"]');
  if(await x.isVisible()){await tap(x);await x.waitFor({state:'hidden'});}
};
const anchorsPanel=async()=>{
  await menu();
  await tap(root.locator('[data-ucon-act="inspect"]'));
  const panel=page.locator('#canon-inspector');
  await panel.waitFor();
  const chooser=panel.locator('.ci-chooser');
  if(await chooser.isVisible())await chooser.selectOption('anchors');
  else await tap(panel.locator('.ci-nav [data-tab="anchors"]'));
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
  const e=CanonEngine.engine,c=e.campaign();
  return {
    // Match JSON persistence: omit only undefined optional fields, not empty or false values.
    story:JSON.parse(JSON.stringify({records:c.ledgerRecords,manual:c.manualRecords,
      readings:c.interpretations,chat:SillyTavern.getContext().chat.map(m=>m.mes)})),
    plan:{status:e.activePlan()?.status,affected:c._affectedAnchors??[],forced:!!c._impactForced,
      banners:Object.values(c.interpretations).flat().filter(i=>i.banner).length,
      changes:c.ledgerRecords.filter(r=>r.kind==='causal_erosion').length,
      semantic:e.erosionView(true).get('conflict-begins')?.semantic?.status??null},
  };
});
const unchanged={status:'active',affected:[],forced:false,banners:0,changes:0,semantic:null};
const existing=async()=>{
  const snapshot=await inspect();
  assert.deepEqual(snapshot.plan,unchanged);
  return snapshot;
};
const checkHistory=()=>page.evaluate(async()=>{
  try{return await CanonEngine.engine.runCausalBackfill();}
  catch(e){return {error:e.message};}
});
const turn=async(label,story,player,review,impact,scene=[])=>{
  await setup([impact,{task:'evaluate',...review},
    {task:'extract_user',response:{statements:[],references:[],scene_entities:scene}}]);
  await mock('/control',{mainQueue:[story]});
  const before=await current(page);
  await send(page,player);
  const after=await current(page), counts=await logsByTask();
  console.log(label,JSON.stringify(counts),after.phase,after.messages-before.messages);
  assert.ok(after.phase==='idle'&&!after.conflict&&after.messages===before.messages+2);
  for(const task of ['main','evaluate','impact'])assert.equal(counts.filter(([t])=>t===task).length,1,task);
  assert.equal(names().filter(x=>x===tool).length,1);
  assert.ok((await page.locator('#chat .mes .mes_text').last().innerText()).includes(story));
  return (await logs()).find(x=>x.task==='impact');
};
const gathering=(minute,quote)=>{
  const time={day:1,minute};
  return {patch:{scene_end:{lo:time,hi:time,precision:'minute'},
    occurrences:[{ref:'o1',title:'港口的问候',account:quote,actors:['council','union'],affected:[],
      locations:['harbor'],time:null,causes:[],quote,pack_event_id:null,disposition:null,ref_phrases:[],
      visibility:'public',knowers:[],origin:'player'}],transitions:[]}};
};
const focus=async el=>{await el.evaluate(e=>e.scrollIntoView({block:'center'}));await sleep(310);};
let ready=false;
try{
  await boot();ready=true;await closeInspector();
  page.setDefaultTimeout(11000);
  const chat=(await current(page)).name;
  assert.deepEqual(await switches(),[false,false,false,false,false,false]);
  await setup(rules);
  for(const task of Object.keys(tools)) await dispatch(task);
  assert.deepEqual(names(),['']);
  console.log('PASS default routes impact through plain JSON.');
  await enter();await setup();saved.length=0;
  await tap(toggle);await focus(toggle);await fit(root);await focus(toggle);
  await shot('impact-switch');
  await close();await sleep(1650);
  assert.deepEqual(await switches(),[false,false,false,false,false,true]);
  assert.deepEqual(saved,[]);assert.deepEqual(await logs(),[]);
  await open(page,chat);await closeInspector();
  assert.deepEqual(await switches(),[false,false,false,false,false,true]);
  console.log('PASS opt-in persists on its own with zero model or campaign writes.');
  const pack=JSON.parse(packText());
  pack.pack_id='impact-'+randomUUID().slice(0,12);
  pack.title='海港日记';
  await setDescription('我叫林舟，住在港口，靠打鱼为生。');
  await bind(page,JSON.stringify(pack),1440+570);await waitIdle(page);
  const greeting='双方代表在码头互相点头问好';
  const response=await turn('IMPACT',greeting+'，随后各自回到船上。','我在码头旁观。',gathering(575,greeting),rules[0]);
  assert.deepEqual(response.submissionNames,[tool]);
  const id=response.input.accepted_occurrences.find(o=>o.title==='港口的问候')?.occurrence_id;
  assert.ok(id && response.input.candidate_anchors.includes(target));
  const first=await existing();
  await shot('impact-story');
  console.log('PASS a single greeting and an unknown-scope major replan request leave the route intact.');
  await setup();await open(page,chat);await closeInspector();await sleep(500);
  assert.deepEqual(await existing(),first);assert.deepEqual(await logs(),[]);
  console.log('PASS stored story and plan reopen unchanged without new model traffic.');
  await page.evaluate(()=>CanonEngine.engine.setSpoilers(true));
  const panel=await anchorsPanel();
  await fit(panel);
  assert.ok(await panel.locator('.ci-anchor-erosion[data-tier="intact"]').count()>=1);
  await shot('impact-plan');
  await closeInspector();await close();
  console.log('PASS future events remain visible as protected in the inspector.');
  const locked=await existing();
  await setup();saved.length=0;
  const rulesResult=await page.evaluate(()=>CanonEngine.engine.runCausalBackfill({rulesOnly:true}));
  assert.equal(rulesResult.batchesRun,0);assert.deepEqual(await logs(),[]);
  assert.deepEqual(await existing(),locked);
  console.log('PASS rules alone make no request and keep the plan intact.');
  const misuse={task:'impact',submit:{...answers.impact,scope:'local',explanation:'冲突已经不可能发生。',
    anchor_erosions:[{event_id:target,status:'severed',cited_occurrence_ids:[id],reason:'双方已经签署和约。'}]}};
  await setup([{...misuse,delayMs:240}]);
  const [a,b]=await page.evaluate(()=>Promise.all([CanonEngine.engine.runCausalBackfill(),CanonEngine.engine.runCausalBackfill()]));
  assert.deepEqual(a,b);assert.equal(a.semanticApplied,0);assert.equal(a.semanticRejected,1);
  assert.deepEqual(await logsByTask(),[['impact',[tool]]]);
  const byEvent=(await logs())[0].input.evidence_by_event;
  assert.ok(byEvent.some(x=>x.event_id===target&&x.occurrence_ids.includes(id)));
  assert.deepEqual(await existing(),locked);assert.deepEqual(saved,[]);
  console.log('PASS two concurrent reviews share one request and reject an authentic but insufficient citation.');
  for(const [label,rule] of [
    ['invalid boolean',{submit:{...misuse.submit,replan:'false'}}],
    ['busy history service',{status:503,providerReply:{error:{code:503,message:'Service unavailable'}}}],
  ]){
    await setup([{task:'impact',...rule}]);
    assert.ok((await checkHistory()).error,label);
    assert.deepEqual(names(),[tool]);
    assert.deepEqual((await logsByTask()).map(([t])=>t),['impact']);
    assert.deepEqual(await existing(),locked);
    console.log('PASS',label,'does not trigger a second attempt or replace state.');
  }
  await setup([{...misuse,delayMs:650}]);
  const outbound=page.waitForRequest(r=>r.url().includes('/api/backends/chat-completions/generate'));
  const inFlight=checkHistory();
  await outbound;
  await page.evaluate(()=>{SillyTavern.getContext().extensionSettings.canonEngine.taskToolImpact=false;});
  assert.ok((await inFlight).error);
  assert.deepEqual(names(),[tool]);
  assert.deepEqual(await inspect(),locked);
  // The simulated in-flight setting change bypassed the UI. Persist the restored
  // choice before the next page load, just like a real settings click.
  await page.evaluate(async()=>{
    const c=SillyTavern.getContext();c.extensionSettings.canonEngine.taskToolImpact=true;
    await c.saveSettings();
  });
  console.log('PASS switching off in flight discards a late answer without saving or retrying.');
  const farewell='码头的两位代表挥手道别';
  await turn('BUSY',farewell+'，船渐渐驶远。','我目送他们离开。',gathering(580,farewell),
    {task:'impact',status:503,providerReply:{error:{code:503,message:'Service unavailable'}}});
  const kept=await existing();
  await setup();await open(page,chat);await closeInspector();await sleep(400);
  assert.deepEqual(await existing(),kept);assert.deepEqual(await logs(),[]);
  console.log('PASS failed post-commit assessment keeps both messages after reload and never resends.');
  const story='你拉着 Mira 冲出包围，她安全了。海灯台的灯亮着。';
  const player='我把 Mira 从伏击中救出来。';
  const time={day:1,minute:610};
  const review={
    decision:'retain',claim_checks:[],state_claims:[],violations:[],hard_checks:[],
    scene_end:{lo:time,hi:time,precision:'minute'},flashback:false,
    player_actions:[{quote:'你拉着 Mira 冲出包围',authorized_by_quote:'我把 Mira 从伏击中救出来'}],
    occurrences:[{ref:'o1',title:'Ambush of Mira',account:'Mira survived.',actors:['mira'],
      affected:['mira'],locations:['harbor'],time:null,causes:[],quote:'你拉着 Mira 冲出包围',
      pack_event_id:'medic-ambush',disposition:'diverged',ref_phrases:[],visibility:'public',knowers:[],origin:'player'}],
    transitions:[{op:'set',entity_id:'mira',predicate:'alive',value:true,quote:'她安全了',occurrence_ref:'o1',until:'lasting'}]};
  const confirmed={...answers.impact,scope:'global',explanation:'原定的伏击结果改变，相关广播需要复核。',
    changed:[{entity_id:'mira',predicate:'alive'}]};
  await turn('RESCUE',story,player,{response:review},{task:'impact',submit:confirmed},['mira']);
  const result=await inspect();
  console.log('ROUTE',JSON.stringify(result.plan));
  assert.deepEqual(result.plan,{...unchanged,status:'stale',affected:[target],banners:1});
  const disposition=()=>page.evaluate(()=>CanonEngine.engine.current.replay.state.dispositions.get('medic-ambush')?.disposition);
  assert.equal(await disposition(),'diverged');
  console.log('PASS verified rescue changes only the dependent plan and does not force convergence.');
  await setup();await open(page,chat);await closeInspector();await sleep(500);
  assert.deepEqual(await inspect(),result);assert.deepEqual(await logs(),[]);
  assert.equal(await disposition(),'diverged');
  console.log('PASS rescue and targeted assessment survive a second load without replaying the request.');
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
  assert.deepEqual(errors,[]);
}catch(e){
  console.error('Trace',JSON.stringify(traces).slice(-1100));
  console.error('Engine',await page.evaluate(()=>CanonEngine.engine.status.message?.slice(0,240)).catch(()=>null));
  await shot('impact-failure').catch(()=>{});throw e;
}finally{
  if(ready){await reset().catch(()=>{});await sleep(1650);}
  await browser.close();
}
