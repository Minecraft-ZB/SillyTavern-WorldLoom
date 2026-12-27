// M31-b: fresh account and synthetic campaign in a disposable Luker only.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import { send, bind, packText, waitIdle, mock, logs, sleep } from './lib.mjs';
import { modelSession } from './model-session.mjs';

const examples = {
  extract_user: { statements:[], references:[], scene_entities:[] },
  evaluate: { decision:'retain', scene_end:null, claim_checks:[], transitions:[], occurrences:[], state_claims:[], player_actions:[], violations:[], hard_checks:[] },
  foreknow: { judgements:[{ id:'k1', knows:false }] },
  relate: { pairs:[{ n:1, changed:false }] },
};
const expected = {
  extract_user:'submit_player_input',
  evaluate:'submit_reply_review',
  foreknow:'submit_prior_knowledge',
  relate:'submit_relation_pairs',
};
const { browser,page,boot,current,open,root,tap,shot,enter,close,trial,fit,state,
  dispatch,traces,names,setup,ok,saved,errors }=await modelSession();
const turn=root.locator('[data-ucon-global-set="taskToolTurn"]');
const enabled=()=>page.evaluate(()=>CanonEngine.host.model.taskToolTurn());
const logTasks=async()=> (await logs()).map(x=>[x.task||x.type,x.submissionNames]);
const reset=async()=>page.evaluate(()=>{
  const c=SillyTavern.getContext();
  Object.assign(c.extensionSettings.canonEngine,{taskToolTurn:false,taskToolPilot:false,taskToolSubmit:true});
  delete c.extensionSettings.canonEngine.taskPrePrompt;
  c.saveSettingsDebounced();
});
try{
  await boot();
  const chat=(await current(page)).name;
  await enter();
  assert.equal(await turn.isChecked(),false);assert.equal(await trial.isChecked(),false);
  await setup();saved.length=0;
  await tap(turn);assert.equal(await enabled(),true);assert.equal(await state(),false);
  await turn.evaluate(el=>el.scrollIntoView({block:'center'}));await fit(root);
  await shot('turn-switch');
  await close();await sleep(1550);
  assert.deepEqual(saved,[]);assert.equal((await logs()).length,0);
  await open(page,chat);assert.equal(await enabled(),true);assert.equal(await state(),false);
  assert.equal((await logs()).length,0);
  console.log('PASS account opt-in is independent, persists after reload, opening settings does not start requests.');
  await setup();await dispatch('discover');await dispatch('digest');
  assert.deepEqual(names(),['','']);
  await page.evaluate(()=>{SillyTavern.getContext().extensionSettings.canonEngine.taskPrePrompt={
    enabled:true,text:'CALM_LAB',scope:'selected',groups:['review']};});
  for(const [task,submit] of Object.entries(examples)){
    await setup([{task,submit}]);
    const out=await dispatch(task);
    assert.ok(out.result,JSON.stringify(out));assert.deepEqual(JSON.parse(out.result),submit);
    assert.deepEqual(names(),[expected[task]]);
    assert.deepEqual(await logTasks(),[[task,[expected[task]]]]);
    assert.equal(traces[0].preset,task==='evaluate');
    console.log('PASS direct Luker analysis',task,'one authorized result tool, honors preset group.');
  }
  await setup([{task:'extract_user',rejectTools:true,submit:examples.extract_user}]);
  const fallback=await dispatch('extract_user');
  assert.deepEqual(JSON.parse(fallback.result),examples.extract_user);
  assert.deepEqual(names(),[expected.extract_user,'']);assert.equal(traces[1].guided,false);
  assert.equal((await logs()).length,2);
  console.log('PASS explicit tool rejection, one clean plain fallback.');
  for(const [task,status,providerReply] of [
    ['extract_user',503,{error:{code:503,message:'overloaded'}}],
    ['foreknow',429,{error:{code:429,message:'slow down'}}],
    ['relate',400,{error:{code:400,message:'tools unsupported'},usage:{total_tokens:8}}],
    ['evaluate',200,ok({content:null,refusal:'no'})],
    ['evaluate',200,ok({content:'<think>no text</think>'})],
    ['evaluate',200,ok({content:'{"decision":"retain"}'},'length')],
    ['relate',200,ok({tool_calls:[{id:'a',type:'function',function:{name:expected.foreknow,arguments:'{}'}}]},'tool_calls')],
  ]){
    await setup([{task,status,providerReply}]);
    assert.ok((await dispatch(task)).error,task);
    assert.equal((await logs()).length,1);assert.equal(traces.length,1);
  }
  console.log('PASS seven uncertain replies including billed rejection, no added requests.');
  await setup([{task:'relate',delayMs:900,submit:examples.relate}]);
  const pending=dispatch('relate');
  for(let i=0;i<25&&!traces.length;i++)await sleep(50);
  await page.evaluate(()=>{SillyTavern.getContext().extensionSettings.canonEngine.taskToolTurn=false;});
  assert.match((await pending).error,/预设已切换|配置已变/);
  assert.equal((await logs()).length,1);
  await setup([{task:'relate',submit:examples.relate}]);await dispatch('relate');assert.deepEqual(names(),['']);
  await page.evaluate(()=>{Object.assign(SillyTavern.getContext().extensionSettings.canonEngine,{
    taskToolPilot:true,taskToolTurn:true,taskToolSubmit:false});});
  await setup();await dispatch('discover');await dispatch('evaluate');
  assert.deepEqual(names(),['','']);
  await enter();assert.ok(await turn.isDisabled()&&await trial.isDisabled());await close();
  console.log('PASS stale result discarded after switch-off, main switch disables both groups.');
  await reset();await sleep(1650);await open(page,chat);
  await enter();await tap(turn);await tap(trial);
  assert.ok(await state()&&await enabled());await close();
  const pack=JSON.parse(packText());
  // The previous run may already know the answer for this exact pack. Give
  // each test a distinct pack and question, without clearing any memo store.
  const caseId=randomUUID().slice(0,12);
  pack.pack_id='turn-test-'+caseId;
  pack.events.find(e=>e.id==='medic-ambush').title+=' '+caseId;
  const source_refs=[pack.sources[0].id];
  pack.entities.push({id:'tomas',name:'Tomas',aliases:[],kind:'person',static_description:'A net mender.',source_refs,
    aspects:{combat_style:[{from_event:null,start:'照常人',force:'照常人',response:'照常人',limit:'照常人',stop:'照常人'}]}});
  pack.events.find(e=>e.id==='medic-ambush').entity_ids.push('tomas');
  pack.relations=[{people:['mira','tomas'],source_refs,stages:[
    {from_event:null,bond:'港口邻居',views:[{who:'tomas',sees:'保持距离'}]},
    {from_event:'medic-ambush',why:'协力脱险',bond:'生死之交',views:[{who:'mira',sees:'托付性命的伙伴'}]},
  ]}];
  await bind(page,JSON.stringify(pack),1440+570);await waitIdle(page);
  const story='你拉着 Mira 冲出包围，她安全了。Tomas 守住了港口的小路。';
  const player='我把 Mira 从伏击中救出来。';
  const time={day:1,minute:610};
  const review={...examples.evaluate,
    scene_end:{lo:time,hi:time,precision:'minute'},flashback:false,
    player_actions:[{quote:'你拉着 Mira 冲出包围',authorized_by_quote:'我把 Mira 从伏击中救出来'}],
    occurrences:[{ref:'o1',title:'Ambush of Mira',account:'Mira survived.',actors:['mira','tomas'],
      affected:['mira'],locations:['harbor'],time:null,causes:[],quote:'你拉着 Mira 冲出包围',
      pack_event_id:'medic-ambush',disposition:'diverged',ref_phrases:[],visibility:'public',knowers:[],origin:'player'}],
    transitions:[{op:'set',entity_id:'mira',predicate:'alive',value:true,quote:'她安全了',occurrence_ref:'o1'}]};
  const rules=[
    {task:'extract_user',submit:{...examples.extract_user,scene_entities:['mira']}},
    {task:'discover',submit:{references:[],claims:[]}},
    {task:'evaluate',submit:review},
    {task:'foreknow',submit:examples.foreknow},
    {task:'relate',submit:{pairs:[{n:1,changed:true,bond:'相互信赖的邻居'}]}},
  ];
  await setup(rules);await mock('/control',{mainQueue:[story]});
  const before=await current(page);
  await send(page,player);
  const after=await current(page),counts=await logTasks();
  console.log('TURN',JSON.stringify(counts),after.phase,after.messages-before.messages);
  const inspect=async()=>page.evaluate(()=>{
    const E=CanonEngine.engine,st=E.current.replay.state,idx=E.current.index;
    return {last:SillyTavern.getContext().chat.at(-1).mes,disposition:st.dispositions.get('medic-ambush')?.disposition,
      knows:E.campaign().foreknowledge?.['medic-ambush|mira']?.knows,relation:idx.relationNow('mira','tomas')?.bond};
  });
  const kept=await inspect();
  console.log('LEDGER',JSON.stringify(kept).slice(0,250));
  assert.ok(after.phase==='idle'&&!after.conflict&&after.messages===before.messages+2);
  assert.ok((await page.locator('#chat .mes .mes_text').last().innerText()).includes(story));
  assert.equal(counts.filter(([key])=>key==='main').length,1);
  for(const [key,name] of Object.entries({...expected,discover:'submit_story_clues'})){
    assert.deepEqual(counts.filter(([t])=>t===key),[[key,[name]]]);
  }
  assert.equal(kept.disposition,'diverged');assert.equal(kept.knows,false);
  assert.equal(kept.relation,'相互信赖的邻居');
  console.log('PASS complete playable turn, four turn tasks and discovery submitted once each, one visible story.');
  await open(page,chat);await sleep(600);
  assert.deepEqual(await inspect(),kept);assert.deepEqual(await logTasks(),counts);
  await shot('turn-story');
  console.log('PASS reopen keeps player-changed outcome, knowledge and relationship, no repeated analysis.');
  await enter();await tap(turn);await tap(trial);await close();await sleep(1600);
  assert.ok(!(await state())&&!(await enabled()));assert.deepEqual(errors,[]);
}catch(e){
  console.error('Trace',JSON.stringify(traces).slice(-900));
  console.error('Engine',await page.evaluate(()=>CanonEngine.engine.status.message?.slice(0,240)).catch(()=>null));
  await shot('turn-failure').catch(()=>{});throw e;
}finally{
  await reset().catch(()=>{});await sleep(1500);await browser.close();
}
