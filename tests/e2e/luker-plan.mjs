// Disposable Luker only. No player data, external model or real save is needed.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { bind, logs, packText, send, mock, sleep, waitIdle } from './lib.mjs';
import { modelSession } from './model-session.mjs';

const tools={plan:'submit_future_plan'};
const target='conflict-begins', second='conflict-ends';
const step=(id,anchor,action,day,minute)=>({
  step_id:id,actors:['council'],targets:['harbor'],earliest:{day,minute},latest:{day:day+1,minute:day===1?540:1080},
  prerequisites:[],action,intended_effects:[],visibility:'secret',knowers:['council'],depends_on:[],
  means:'ordinary',serves_anchor:anchor,requires_player_consent:false,
});
const aged=process.env.WL_PLAN_AGED==='1';
const first=step('route-one',target,'议会派出一名守卫去检查北门。',1,580);
const retained=step('route-two',second,'议会在东码头准备另一艘补给船。',3,600);
const fresh=step('route-one',target,'议会让港口调度员检查北门的值班表。',1,660);
if(process.env.WL_PLAN_SEPARATE==='1')Object.assign(fresh,{targets:['mira'],action:'今天两人在书店偶遇，明天仍按约在港口会合。'});
if(aged)Object.assign(first,{targets:['mira'],action:'安排双方在港口偶遇。'});
const answers={plan:{rationale:'守卫与补给各自安排。',protected_anchor_ids:[target,second],assumptions:[],risks:[],
  mode:'NORMAL',steps:[first,retained],inadequacy_note:''}};
const rules=Object.entries(answers).map(([task,submit])=>({task,submit,response:submit}));
const {browser,page,boot,current,open,root,tap,shot,enter,close,menu,fit,
  dispatch,traces,names,setup,saved,errors}=await modelSession();
const toggle=root.locator('[data-ucon-global-set="taskToolPlan"]');
const switches=()=>page.evaluate(()=>{
  const m=CanonEngine.host.model;
  return [m.taskToolPilot(),m.taskToolTurn(),m.taskToolPersona(),m.taskToolWorld(),m.taskToolReactions(),m.taskToolImpact(),m.taskToolPlan()];
});
const reset=async()=>page.evaluate(async()=>{
  (await import('/script.js')).setUserName('User',{toastPersonaNameChange:false});
  const c=SillyTavern.getContext(), s=c.extensionSettings.canonEngine;
  Object.assign(s,{taskToolImpact:false,taskToolPlan:false,taskToolReactions:false,taskToolWorld:false,taskToolPersona:false,taskToolPilot:false,taskToolTurn:false,taskToolSubmit:true});
  delete s.taskPrePrompt;
  c.powerUserSettings.persona_description='';
  c.saveSettingsDebounced();
});
const closeInspector=async()=>{
  const x=page.locator('#canon-inspector [data-act="close"]');
  if(await x.isVisible()){await tap(x);await x.waitFor({state:'hidden'});}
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
  const e=CanonEngine.engine,c=e.campaign(),s=e.current.replay.state;
  return JSON.parse(JSON.stringify({
    records:c.ledgerRecords,manual:c.manualRecords,plan:e.activePlan(),affected:c._affectedAnchors??[],
    revisions:c.planRevisions.length,history:SillyTavern.getContext().chat.map(m=>m.mes),
    rescue:s.dispositions.get('medic-ambush')?.disposition,alive:s.facts.get('mira|alive')?.at(-1)?.value,
  }));
});
const planLog=async()=> {
  const calls=await logs();
  const proposals=calls.filter(x=>x.task==='plan');
  assert.equal(proposals.length,1);
  assert.deepEqual(proposals[0].submissionNames,[tools.plan]);
  assert.equal(names().filter(x=>x===tools.plan).length,1);
  return proposals[0].input;
};
const focus=async el=>{await el.evaluate(e=>e.scrollIntoView({block:'center'}));await sleep(310);};
let ready=false;
try{
  await boot();ready=true;await closeInspector();
  page.setDefaultTimeout(11000);
  const chat=(await current(page)).name;
  assert.deepEqual(await switches(),[false,false,false,false,false,false,false]);
  await setup(rules);
  for(const task of Object.keys(tools)) await dispatch(task);
  assert.deepEqual(names(),['']);
  console.log('PASS default routes plan through plain JSON.');
  await enter();await setup();saved.length=0;
  await tap(toggle);await focus(toggle);await fit(root);await focus(toggle);
  await shot('plan-switch');
  await close();await sleep(1650);
  assert.deepEqual(await switches(),[false,false,false,false,false,false,true]);
  assert.deepEqual(saved,[]);assert.deepEqual(await logs(),[]);
  await open(page,chat);await closeInspector();
  assert.deepEqual(await switches(),[false,false,false,false,false,false,true]);
  console.log('PASS opt-in persists on its own with zero model or campaign writes.');
  const pack=JSON.parse(packText());
  pack.pack_id='plan-'+randomUUID().slice(0,12);
  pack.title='海港日记';
  await setDescription('我叫林舟，住在港口，靠打鱼为生。');
  await bind(page,JSON.stringify(pack),1440+570);await waitIdle(page);
  let story='你拉着 Mira 冲出包围，她安全了。她与议会约好明天在港口会合。';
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
  review.occurrences.push({ref:'o2',title:'约好在港口会合',account:'她与议会约好明天在港口会合。',
    actors:['mira','council'],affected:[],locations:['harbor'],time:null,causes:[],quote:'她与议会约好明天在港口会合',
    pack_event_id:null,disposition:null,ref_phrases:[],visibility:'public',knowers:[],origin:'gm'});
  if(aged)for(let i=0;i<22;i++){
    const quote='议会与工会约好归还编号'+(100+i)+'的货箱';
    story+=quote+'。';
    review.occurrences.push({...review.occurrences[1],ref:'o'+(i+3),title:quote,account:quote,quote,actors:['council','union']});
  }
  const extract={task:'extract_user',response:{statements:[],references:[],scene_entities:['mira']}};
  const consequence={scope:'local',severity:'major',explanation:'原定的伏击结果改变，相关广播需要复核。',
    changed:[{entity_id:'mira',predicate:'alive'}],affected_anchors:[target],affected_steps:[],replan:true,anchor_erosions:[]};
  await setup([...rules,extract,{task:'evaluate',response:review},{task:'impact',response:consequence}]);
  await mock('/control',{mainQueue:[story]});
  const before=await current(page);
  await send(page,player);
  const after=await current(page), stored=await inspect();
  console.log('FIRST',JSON.stringify(await logsByTask()),after.phase,after.messages-before.messages);
  assert.ok(after.phase==='idle'&&!after.conflict&&after.messages===before.messages+2);
  assert.deepEqual((await planLog()).protected_hard_detailed.map(h=>h.id),[target,second]);
  assert.equal(stored.rescue,'diverged');assert.equal(stored.alive,true);
  assert.deepEqual(stored.affected,[target]);assert.equal(stored.plan.status,'stale');
  const other=stored.plan.steps.find(s=>s.step_id===retained.step_id);
  assert.equal(other.action,retained.action);
  assert.ok((await page.locator('#chat .mes .mes_text').last().innerText()).includes(story));
  await shot('plan-rescue');
  console.log('PASS rescue recorded, agreement visible, only the first route needs review.');
  const proposal={...answers.plan,protected_anchor_ids:[target],steps:[fresh]};
  if(process.env.WL_PLAN_SEPARATE==='1')proposal.rationale='禁止强行回归原著，按本局事实继续。';
  const rollback={...proposal,steps:[{...fresh,action:'Mira 重新遭遇伏击。',
    intended_effects:[{entity_id:'mira',predicate:'alive',value:false}]}]};
  const next='我留在港口等候。';
  await setup([extract,{task:'plan',submit:rollback}]);
  await send(page,next);
  const rejected=await current(page),failed=await inspect(), input=await planLog();
  console.log('REJECT',JSON.stringify(await logsByTask()),rejected.phase,rejected.messages-after.messages);
  assert.deepEqual(input.protected_hard_detailed.map(x=>x.id),[target]);
  assert.ok(input.continuity.settled.some(x=>x.id==='medic-ambush'&&x.disposition==='diverged'));
  if(aged){
    assert.equal(input.continuity.commitments.length,20);
    assert.doesNotMatch(JSON.stringify(input.continuity.commitments),/明天在港口会合/);
    const evidence=stored.records.flatMap(r=>r.occurrences||[]).filter(o=>o.title.includes('约好'));
    assert.equal(evidence.length,23);
    console.log('PASS old appointment remains in the 23 actual records, prompt limited to 20.');
  }else assert.match(JSON.stringify(input.continuity.commitments),/明天在港口会合/);
  assert.equal(input.continuity.retained_steps[0].step_id,other.step_id);
  assert.equal(rejected.messages,after.messages+1);
  assert.equal(failed.history.at(-1),next);
  assert.equal(failed.alive,true);assert.deepEqual(failed.affected,[target]);
  assert.deepEqual(failed.plan,stored.plan);assert.equal(failed.revisions,1);
  assert.equal((await logs()).filter(x=>x.type==='main').length,0);
  const notice=page.locator('#canon-engine-status .canon-msg');
  await notice.waitFor({state:'visible'});
  const publicMessage=await notice.getAttribute('title');
  console.log('BLIND',publicMessage);
  assert.match(publicMessage,/新计划未通过核对.*重试可能收费/);
  assert.doesNotMatch(publicMessage,/Mira|补给船|偶遇|港口|伏击|conflict-begins/i);
  await shot('plan-rejected');
  console.log('PASS invalid proposal stopped after one request, before drafting. Prior plan and rescue intact.');
  const retry=async()=>{await page.evaluate(()=>CanonEngine.engine.retry());await waitIdle(page);};
  for(const [label,response] of [
    ['invented consent',{...proposal,steps:[{...fresh,requires_player_consent:true}]}],
    ['unrelated rewrite',{...proposal,steps:[fresh,{...retained,action:'取消补给船。'}]}],
    ['misread promise',{...proposal,steps:[{...fresh,targets:['mira'],action:'让双方在港口偶遇。'}]}],
    ['bad format',{...proposal,steps:null}],
  ]){
    await setup([{task:'plan',submit:response}]);await retry();await planLog();
    const held=await inspect();
    assert.equal((await logs()).filter(x=>x.type==='main').length,0);
    assert.deepEqual(held.plan,stored.plan);
    assert.deepEqual(held.history,failed.history);
    assert.deepEqual(held.affected,[target]);
    console.log('PASS',label,'cannot change the story or schedule.');
  }
  const outcome='Mira 安全地留在码头。议会按约准备明天的会合。';
  await setup([{task:'plan',submit:proposal}]);await mock('/control',{mainQueue:[outcome]});
  await retry();await planLog();
  const ok=await inspect(),complete=await current(page);
  console.log('RETRY',JSON.stringify(await logsByTask()),complete.phase,complete.messages-rejected.messages);
  assert.deepEqual(ok.plan.steps.find(s=>s.step_id===other.step_id),other);
  assert.equal(ok.plan.steps.filter(s=>s.action===fresh.action).length,1);
  assert.equal(ok.plan.steps.length,2);assert.equal(ok.revisions,2);
  assert.equal(ok.rescue,'diverged');assert.equal(ok.alive,true);
  assert.deepEqual(ok.affected,[]);assert.equal(ok.plan.status,'active');
  assert.equal(ok.history.at(-1),outcome);
  assert.ok((await page.locator('#chat .mes .mes_text').last().innerText()).includes(outcome));
  assert.equal((await logsByTask()).filter(([t])=>t==='main').length,1);
  console.log('PASS explicit retry retains the independent route exactly and publishes a single reply.');
  await setup();await open(page,chat);await closeInspector();await sleep(400);
  assert.deepEqual(await inspect(),ok);assert.deepEqual(await logs(),[]);
  await shot('plan-story');
  console.log('PASS reopened chat, rescue, steps and transcript agree without a new request.');
  await page.evaluate(()=>CanonEngine.engine.setSpoilers(true));
  await menu();await tap(root.locator('[data-ucon-act="inspect"]'));
  const panel=page.locator('#canon-inspector');await panel.waitFor();
  const chooser=panel.locator('.ci-chooser');
  if(await chooser.isVisible())await chooser.selectOption('plan');
  else await tap(panel.locator('.ci-nav [data-tab="plan"]'));
  assert.ok((await panel.innerText()).includes(retained.action));
  assert.ok((await panel.innerText()).includes(fresh.action));
  assert.ok(!(await panel.innerText()).includes(first.action));
  await closeInspector();await close();
  if(aged)console.log('PASS replaced the incompatible route and kept the separate supply route.');
  console.log('PASS inspector shows both the corrected route and the retained original side plan.');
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
  await shot('plan-failure').catch(()=>{});throw e;
}finally{
  if(ready){await reset().catch(()=>{});await sleep(1650);}
  await browser.close();
}
