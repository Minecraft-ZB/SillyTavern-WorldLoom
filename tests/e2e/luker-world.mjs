// Disposable Luker only. No player data, external model or real save is needed.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { bind, logs, packText, send, mock, sleep, waitIdle } from './lib.mjs';
import { modelSession } from './model-session.mjs';

const change='海灯台的值班员改为青禾。';
const original='海灯台的值班员是老周。每晚点灯。';
const local='海灯台的值班员是青禾。每晚点灯。';
const hand='青禾负责值班，海灯台每晚点灯。';
const tools={world_changes:'submit_world_changes',world_check:'submit_world_check',world_confirm:'submit_world_confirmation'};
const answers={
  world_changes:{world_changes:[{text:change,terms:['海灯台'],alters:['海灯台']}]},
  world_check:{items:[{ref:'e1',action:'replace',untrue:['老周'],content:local,reason:'本局指定了新的值班员。'}],additions:[]},
  world_confirm:{ok:true,change_says:change},
};
const rules=Object.entries(answers).map(([task,submit])=>({task,submit,response:submit}));
const {browser,page,boot,current,open,root,tap,shot,enter,close,menu,fit,
  dispatch,traces,names,setup,saved,errors}=await modelSession();
const world=root.locator('[data-ucon-global-set="taskToolWorld"]');
const switches=()=>page.evaluate(()=>{
  const m=CanonEngine.host.model;
  return [m.taskToolPilot(),m.taskToolTurn(),m.taskToolPersona(),m.taskToolWorld()];
});
const reset=async()=>page.evaluate(async()=>{
  (await import('/script.js')).setUserName('User',{toastPersonaNameChange:false});
  const c=SillyTavern.getContext(), s=c.extensionSettings.canonEngine;
  Object.assign(s,{taskToolWorld:false,taskToolPersona:false,taskToolPilot:false,taskToolTurn:false,taskToolSubmit:true});
  delete s.taskPrePrompt;
  c.powerUserSettings.persona_description='';
  c.saveSettingsDebounced();
});
const closeInspector=async()=>{
  const x=page.locator('#canon-inspector [data-act="close"]');
  if(await x.isVisible()){await tap(x);await x.waitFor({state:'hidden'});}
};
const worldPanel=async()=>{
  await menu();
  await tap(root.locator('[data-ucon-act="inspect"]'));
  const panel=page.locator('#canon-inspector');
  await panel.waitFor();
  const chooser=panel.locator('.ci-chooser');
  if(await chooser.isVisible())await chooser.selectOption('world');
  else await tap(panel.locator('.ci-nav [data-tab="world"]'));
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
  return {
    override:c.worldSettings?.overrides,unchecked:c.worldSettings?.unchecked,rejected:c.worldSettings?.rejected,
    terms:e.worldView()?.changes, effective:e.pack().entities.get('council').static_description,
    base:e.basePack().entities.get('council').static_description,
    story:{records:c.ledgerRecords,manual:c.manualRecords,readings:c.interpretations,profiles:c.playerProfiles,
      chat:SillyTavern.getContext().chat.map(m=>m.mes),disposition:state.dispositions.get('medic-ambush')?.disposition}
  };
});
const focus=async el=>{await el.evaluate(e=>e.scrollIntoView({block:'center'}));await sleep(310);};
const expand=async el=>{if(!await el.evaluate(e=>e.open)) await tap(el.locator('summary'));};
let ready=false;
try{
  await boot();ready=true;await closeInspector();
  page.setDefaultTimeout(11000);
  const chat=(await current(page)).name;
  assert.deepEqual(await switches(),[false,false,false,false]);
  await setup(rules);
  for(const task of Object.keys(tools)) await dispatch(task);
  assert.deepEqual(names(),['','','']);
  console.log('PASS default routes all three world tasks through plain JSON.');
  await enter();await setup();saved.length=0;
  await tap(world);await focus(world);await fit(root);await focus(world);
  await shot('world-switch');
  await close();await sleep(1650);
  assert.deepEqual(await switches(),[false,false,false,true]);
  assert.deepEqual(saved,[]);assert.deepEqual(await logs(),[]);
  await open(page,chat);await closeInspector();
  assert.deepEqual(await switches(),[false,false,false,true]);
  console.log('PASS opt-in persists on its own with zero model or campaign writes.');
  await page.evaluate(()=>{SillyTavern.getContext().extensionSettings.canonEngine.taskPrePrompt={
    enabled:true,text:'CALM_LAB',scope:'selected',groups:['other']};});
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
  pack.pack_id='world-'+randomUUID().slice(0,12);pack.title='海港日记';
  Object.assign(pack.entities.find(e=>e.id==='council'),{name:'海灯台',aliases:[],static_description:original});
  await setDescription('(本局设定) '+change);
  await bind(page,JSON.stringify(pack),1440+570);await waitIdle(page);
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
    transitions:[{op:'set',entity_id:'mira',predicate:'alive',value:true,quote:'她安全了',occurrence_ref:'o1'}]};
  await setup([...rules,{task:'evaluate',response:review},
    {task:'extract_user',response:{statements:[],references:[],scene_entities:['mira']}}]);
  await mock('/control',{mainQueue:[story]});
  const before=await current(page);
  await send(page,player);
  const after=await current(page), counts=await logsByTask();
  console.log('WORLD',JSON.stringify(counts),after.phase,after.messages-before.messages);
  assert.ok(after.phase==='idle'&&!after.conflict&&after.messages===before.messages+2);
  for(const [task,name] of Object.entries(tools))
    assert.deepEqual(counts.filter(([t])=>t===task),[[task,[name]]]);
  assert.equal(counts.filter(([t])=>t==='main').length,1);
  assert.ok((await page.locator('#chat .mes .mes_text').last().innerText()).includes(story));
  const good=await inspect();
  assert.equal(good.story.disposition,'diverged');
  assert.equal(good.effective,local);assert.equal(good.base,original);
  assert.equal(good.terms[0].source,'marked');
  assert.equal(good.override.length,1);
  assert.equal((await logs()).find(x=>x.task==='world_confirm').input.replacement.content,local);
  console.log('PASS live send produces one story, one checked replacement, untouched base, and diverged rescue.');
  await shot('world-story');
  await open(page,chat);await sleep(600);
  assert.deepEqual(await inspect(),good);assert.deepEqual(await logsByTask(),counts);
  await closeInspector();
  console.log('PASS reload keeps all profile, chat, event and manual records without another request.');
  await page.evaluate(()=>CanonEngine.engine.setSpoilers(true));
  const panel=await worldPanel();
  const cmp=panel.locator('[data-key^="wo-cmp-"]').first();
  await expand(cmp);await focus(cmp);
  const diff=await cmp.innerText();assert.ok(diff.includes(original)&&diff.includes(local),diff);
  await shot('world-diff');
  console.log('PASS inspector shows source and local description side by side.');
  const again=async()=>{
    await tap(panel.locator('[data-act="ws-recheck"]'));
    await waitIdle(page);await sleep(550);
  };
  await setup([rules[1],{task:'world_confirm',status:503,providerReply:{error:{code:503,message:'Service unavailable'}}}]);
  await again();
  await panel.locator('[data-sec="unchecked"]').waitFor();
  const warning=await panel.locator('[data-sec="unchecked"]').innerText();
  assert.match(warning,/未完成核对|Review incomplete/);
  assert.doesNotMatch(warning,/两次|twice/i);
  assert.match(warning,/已保留上次结果|Previous result retained/);
  const failed=await inspect();
  assert.equal(failed.unchecked.length,1);assert.equal(failed.effective,local);
  assert.deepEqual(failed.override,good.override);assert.deepEqual(failed.story,good.story);
  assert.deepEqual((await logsByTask()).map(([t])=>t),['world_check','world_confirm']);
  assert.deepEqual(names(),[tools.world_check,tools.world_confirm]);
  await focus(panel.locator('[data-sec="unchecked"]'));await shot('world-held');
  console.log('PASS recheck button with 503 keeps last approved change and complete ledger. One review, no resend.');
  await setup([rules[1],{task:'world_confirm',submit:{ok:true,change_says:'老周从未存在。'}}]);
  await again();
  await panel.locator('[data-sec="rejected"]').waitFor();
  assert.doesNotMatch(await panel.locator('[data-sec="rejected"]').innerText(),/改了原文中不矛盾的部分/);
  const refused=await inspect();
  assert.equal(refused.rejected.length,1);assert.deepEqual(refused.override,good.override);
  assert.deepEqual(refused.story,good.story);assert.deepEqual(names(),[tools.world_check,tools.world_confirm]);
  console.log('PASS fabricated evidence refused without disturbing earlier changes or sending another request.');
  await setup();
  await expand(panel.locator('[data-key^="wo-edit-"]').first());
  await panel.locator('.canon-ws-edit').first().fill(hand);
  await tap(panel.locator('[data-act="ws-save"]').first());await sleep(670);
  await page.waitForFunction(v=>CanonEngine.engine.worldView().overrides[0]?.content===v,hand);
  await expand(panel.locator('[data-key="ws-manual"]'));
  await panel.locator('.canon-ws-manual').fill('Mira is a medic.');
  await tap(panel.locator('[data-act="ws-manual"]'));await sleep(620);
  await page.waitForFunction(()=>CanonEngine.engine.worldView().manual.length===1);
  assert.deepEqual(await logs(),[]);
  assert.deepEqual((await inspect()).story,good.story);
  console.log('PASS hand edit and manual world note persist through native controls without a model call.');
  await setup([{task:'world_check',submit:{items:[{ref:'v999',action:'disable'}]}}]);
  await again();
  const requests=await logs();
  assert.equal(requests.length,1);
  const titles=requests[0].input.items.map(it=>it.title);
  console.log('CHECK allowed candidates',JSON.stringify(titles));
  assert.ok(titles.length>0&&!titles.includes('Ambush of Mira')&&!titles.includes('海灯台'));
  const locked=await inspect();
  assert.deepEqual(locked.story,good.story);assert.equal(locked.base,original);
  assert.equal(locked.effective,hand);assert.equal(locked.override[0].edited,true);
  assert.equal(locked.unchecked.length,titles.length);
  await expand(cmp);await focus(cmp);await shot('world-manual');
  console.log('PASS wrong ref cannot target the player-edited text or the rescued character’s settled event.');
  await setup();await open(page,chat);await sleep(650);
  assert.deepEqual(await inspect(),locked);
  await closeInspector();await enter();await tap(world);await close();await sleep(1650);
  assert.deepEqual(await switches(),[false,false,false,false]);
  assert.deepEqual(await inspect(),locked);assert.deepEqual(await logs(),[]);
  assert.deepEqual(errors,[]);
  console.log('PASS reopen and switch-off preserve exact story, corrections and overrides without analysis.');
}catch(e){
  console.error('Trace',JSON.stringify(traces).slice(-1100));
  console.error('Engine',await page.evaluate(()=>CanonEngine.engine.status.message?.slice(0,240)).catch(()=>null));
  await shot('world-failure').catch(()=>{});throw e;
}finally{
  if(ready){await reset().catch(()=>{});await sleep(1650);}
  await browser.close();
}
