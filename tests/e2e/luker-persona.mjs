// M31 · exercise the real host, synthetic Persona and a new chat only. See luker-lab.mjs.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { bind, logs, packText, send, mock, sleep, waitIdle } from './lib.mjs';
import { modelSession } from './model-session.mjs';

const tool = {
  profile:'submit_player_profile',
  affiliations:'submit_player_affiliations',
  persona_abilities:'submit_player_abilities',
};
const sample = {
  profile: {
    player:{name:'林舟',summary:'港口的夜班信号员。',public_identity:'负责引导靠岸的渔船。'},
    affiliations:[{name:'港口信号队',existing_id:'union',status:'member',role:'夜班信号员'}],
    relationships:[],knowers:[],
  },
  affiliations:{organizations:[
    {ref:'union',status:'member',role:'夜班信号员',secrecy:'public'},
    {ref:'council',status:'none'},
  ]},
  persona_abilities:{abilities:[{
    name:'听潮辨位',gist:'通过海浪的回声判断浅滩的位置。',
    parts:[{part:'effect',text:'判断浅滩的位置。'},{part:'limits',text:'大风时听不清。',secret:true}],
  }]},
};
const rules=Object.entries(sample).map(([task,submit])=>({task,submit,response:submit}));
const {browser,page,boot,current,open,root,tap,shot,enter,close,menu,trial,fit,
  dispatch,traces,names,setup,ok,saved,errors}=await modelSession();
const person=root.locator('[data-ucon-global-set="taskToolPersona"]');
const turn=root.locator('[data-ucon-global-set="taskToolTurn"]');
const switches=()=>page.evaluate(()=>{
  const m=CanonEngine.host.model;
  return [m.taskToolPilot(),m.taskToolTurn(),m.taskToolPersona()];
});
const reset=async()=>page.evaluate(async()=>{
  (await import('/script.js')).setUserName('User',{toastPersonaNameChange:false});
  const c=SillyTavern.getContext(), s=c.extensionSettings.canonEngine;
  Object.assign(s,{taskToolPersona:false,taskToolPilot:false,taskToolTurn:false,taskToolSubmit:true});
  delete s.taskPrePrompt;
  c.powerUserSettings.persona_description='';
  c.saveSettingsDebounced();
});
const inspect=()=>page.evaluate(()=>{
  const E=CanonEngine.engine,c=E.campaign();
  return {version:c.revision,records:c.manualRecords,profiles:c.playerProfiles,
    current:E.integrationView(true)?.profile,chat:SillyTavern.getContext().chat.map(m=>m.mes)};
});
// Luker can restore the foreground inspector after a refresh. Close it
// like a player before interacting with the toolbar underneath it.
const closeInspector=async()=>{
  const x=page.locator('#canon-inspector [data-act="close"]');
  if(await x.isVisible()){await tap(x);await x.waitFor({state:'hidden'});}
};
const identity=async()=>{
  await menu();
  await tap(root.locator('[data-ucon-act="inspect"]'));
  const panel=page.locator('#canon-inspector');
  await panel.waitFor();
  const chooser=panel.locator('.ci-chooser');
  if(await chooser.isVisible())await chooser.selectOption('identity');
  else await tap(panel.locator('.ci-nav [data-tab="identity"]'));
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
const update=()=>page.evaluate(async()=>{
  try{await CanonEngine.engine.updateIdentity();return 'ok';}
  catch(e){return e.message;}
});
let ready=false;
try{
  await boot();ready=true;
  await closeInspector();
  page.setDefaultTimeout(9000);
  const chat=(await current(page)).name;
  await enter();
  assert.deepEqual(await switches(),[false,false,false]);
  await setup();saved.length=0;
  await tap(trial);await tap(turn);await close();await sleep(1700);
  await open(page,chat);
  assert.deepEqual(await switches(),[true,true,false]);
  for(const task of Object.keys(sample))await dispatch(task);
  assert.deepEqual(names(),['','','']);
  console.log('PASS first two choices persist without opting into Persona. All three stay plain.');
  await setup();saved.length=0;
  await enter();await tap(trial);await tap(turn);await tap(person);
  assert.deepEqual(await switches(),[false,false,true]);
  await person.evaluate(el=>el.scrollIntoView({block:'center'}));
  await fit(root);
  await person.evaluate(el=>el.scrollIntoView({block:'center'}));
  await shot('persona-switch');
  await close();await sleep(1650);
  assert.deepEqual(saved,[]);assert.deepEqual(await logs(),[]);
  await open(page,chat);
  assert.deepEqual(await switches(),[false,false,true]);assert.deepEqual(await logs(),[]);
  console.log('PASS isolated account can select only Persona. No model request or campaign write on toggle.');
  await page.evaluate(()=>{SillyTavern.getContext().extensionSettings.canonEngine.taskPrePrompt={
    enabled:true,text:'CALM_LAB',scope:'selected',groups:['other']};});
  for(const [task,expected] of Object.entries(tool)){
    await setup(rules);
    const out=await dispatch(task);
    assert.ok(out.result,JSON.stringify(out));
    assert.deepEqual(JSON.parse(out.result),sample[task]);
    assert.deepEqual(await logsByTask(),[[task,[expected]]]);
    assert.deepEqual(names(),[expected]);
    assert.ok(traces[0].guided&&traces[0].preset);
    console.log('PASS',task,'one authorized tool, preset applies, provider and browser agree.');
  }
  await setup();
  for(const key of ['world_changes','integrate','evaluate','discover'])await dispatch(key);
  assert.deepEqual(names(),['','','','']);assert.ok(traces.every(t=>!t.guided));
  console.log('PASS nearby world, reaction, turn and discovery tasks stay plain.');
  for(const r of rules){
    await setup([{...r,rejectTools:true}]);
    const out=await dispatch(r.task);
    assert.deepEqual(JSON.parse(out.result),r.submit);
    assert.deepEqual(await logsByTask(),[[r.task,[tool[r.task]]],[r.task,[]]]);
    assert.deepEqual(names(),[tool[r.task],'']);
    assert.ok(!traces[1].guided&&traces[1].preset);
  }
  console.log('PASS all three explicit tool rejections use one clean text fallback each.');
  for (const [task,status,providerReply] of [
    ['profile',400,{error:{code:400,message:'tools unsupported'},usage:{total_tokens:7}}],
    ['affiliations',429,{error:{code:429,message:'limit'}}],
    ['persona_abilities',503,{error:{code:503,message:'unavailable'}}],
    ['profile',200,ok({content:'{"player":{}'},'length')],
    ['persona_abilities',200,ok({content:'<think>silent</think>'})],
    ['affiliations',200,ok({tool_calls:[{id:'lab',type:'function',function:{name:tool.profile,arguments:'{}'}}]},'tool_calls')],
  ]){
    await setup([{task,status,providerReply}]);
    assert.ok((await dispatch(task)).error,task);
    assert.equal((await logs()).length,1);assert.equal(traces.length,1);
  }
  console.log('PASS billed rejection, limit, outage, truncated, thinking-only and wrong tool do not resend.');
  await setup([{...rules[2],delayMs:950}]);
  const pending=dispatch('persona_abilities');
  for(let i=0;i<25&&!traces.length;i++)await sleep(50);
  await page.evaluate(()=>{SillyTavern.getContext().extensionSettings.canonEngine.taskToolPersona=false;});
  assert.match((await pending).error,/预设已切换|配置已变/);
  assert.equal((await logs()).length,1);
  await page.evaluate(()=>{const s=SillyTavern.getContext().extensionSettings.canonEngine;
    Object.assign(s,{taskToolPilot:true,taskToolTurn:true,taskToolPersona:true,taskToolSubmit:false});delete s.taskPrePrompt;});
  await setup(rules);
  for(const key of Object.keys(tool))await dispatch(key);
  assert.deepEqual(names(),['','','']);
  await enter();for(const s of [trial,turn,person])assert.ok(await s.isDisabled()&&await s.isChecked());
  await close();
  console.log('PASS switch-off discards a late answer. Master off pauses all groups without clearing choices.');
  await reset();await sleep(1600);await open(page,chat);
  await enter();await tap(person);await close();await sleep(1600);
  assert.deepEqual(await switches(),[false,false,true]);
  const pack=JSON.parse(packText()), testId=randomUUID().slice(0,12);
  pack.pack_id='persona-'+testId;
  pack.title='海港日记';
  for (const [id,name] of [['union','港口信号队'],['council','港务议会']]) {
    const entry=pack.entities.find(e=>e.id===id);
    entry.name=name;entry.aliases=[];
  }
  const first='我叫林舟，是港口信号队的夜班信号员，负责引导靠岸的渔船。我只协助港务议会，不是议员。会听潮辨位，大风时听不清是自己的秘密。';
  await setDescription(first);
  await bind(page,JSON.stringify(pack),1440+360);await waitIdle(page);
  assert.deepEqual(await page.evaluate(()=>{const {name,description}=CanonEngine.host.persona();return [name,description];}),['林舟',first]);
  assert.equal(await page.evaluate(()=>CanonEngine.engine.playerProfile()),null);
  await setup(rules);
  const story='灯塔亮了起来。船头闪过两点白光，值班员在记录本上写下靠岸时间。';
  const message='我在港口值夜班，看看返航的船。';
  await mock('/control',{mainQueue:[story]});
  const before=await current(page);
  await send(page,message);
  const after=await current(page);
  const counts=await logsByTask();
  console.log('FIRST',JSON.stringify(counts),after.phase,after.messages-before.messages);
  assert.ok(after.phase==='idle'&&!after.conflict&&after.messages===before.messages+2);
  assert.ok((await page.locator('#chat .mes .mes_text').last().innerText()).includes(story));
  for(const [task,name] of Object.entries(tool))
    assert.deepEqual(counts.filter(([t])=>t===task),[[task,[name]]]);
  assert.deepEqual(counts.filter(([task])=>task==='world_changes'),[['world_changes',[]]]);
  assert.equal(counts.filter(([task])=>task==='main').length,1);
  const kept=await inspect();
  console.log('IDENTITY',JSON.stringify({name:kept.current.name,roles:kept.current.affiliations,abilities:kept.current.abilities}).slice(0,410));
  assert.equal(kept.profiles.length,1);
  assert.deepEqual(kept.profiles[0].profile.affiliations.map(a=>[a.entityId,a.status,a.role]),[['union','member','夜班信号员']]);
  assert.equal(kept.current.abilities[0].name,'听潮辨位');
  assert.equal(kept.current.name,'林舟');
  assert.ok(kept.current.abilities[0].parts.some(p=>p.includes('大风时听不清')));
  console.log('PASS new playable turn: three separate submissions and one visible reply. Affiliation excludes a collaborator, skill keeps its limit.');
  await shot('persona-story');
  await open(page,chat);await sleep(500);
  assert.deepEqual(await inspect(),kept);
  assert.deepEqual(await logsByTask(),counts);
  console.log('PASS reload preserves Persona and ledger without additional requests.');

  // Use the actual inspector and its update action on the synthetic save.
  await page.evaluate(()=>CanonEngine.engine.setSpoilers(true));
  const panel=await identity();
  const text=await panel.locator('.ci-page').innerText();
  for(const phrase of ['林舟','夜班信号员','听潮辨位'])assert.ok(text.includes(phrase),text.slice(0,500));
  await shot('persona-id');
  await tap(panel.locator('[data-act="close"]'));
  console.log('PASS player inspector shows the new identity, organization and ability.');
  const old=await inspect();
  const changed=first+' 后来我改任港口信号队教员，仍然只协助港务议会。';
  await setDescription(changed);
  const revised={...sample.profile,player:{...sample.profile.player,summary:'港口信号队的教员。'}};
  const newer=[{...rules[0],submit:revised},{...rules[1],submit:{organizations:[
    {ref:'council',status:'none'},{ref:'union',status:'member',role:'教员',secrecy:'public'},
  ]}},rules[2]];
  await setup([newer[0],{task:'affiliations',submit:{organizations:[{ref:'union',status:'member'}]}}]);
  assert.match(await update(),/组织归属/);
  assert.deepEqual(await inspect(),old);
  assert.deepEqual((await logsByTask()).map(([t])=>t),['profile','world_changes','affiliations']);
  console.log('PASS omitted organization stops before ability read, no partial save or change to old records.');
  await setup([newer[1],{task:'persona_abilities',submit:{setting:[]}}]);
  assert.match(await update(),/缺项|格式错误/);
  assert.deepEqual(await inspect(),old);
  assert.deepEqual((await logsByTask()).map(([t])=>t),['affiliations','persona_abilities']);
  console.log('PASS missing ability list does not clear existing skill. Only valid intermediate answers reused.');
  await open(page,chat);await sleep(450);
  assert.deepEqual(await inspect(),old);
  assert.equal((await logs()).length,2);
  assert.equal(await page.evaluate(()=>CanonEngine.host.persona().description),changed);
  await setup(newer);
  const change=await identity();
  await tap(change.locator('[data-act="ni-update"]'));
  await page.waitForFunction(()=>CanonEngine.engine.playerProfile()?.rev===2,null,{timeout:30000});
  await waitIdle(page);
  const updated=await inspect(), requests=await logsByTask();
  console.log('UPDATE',JSON.stringify(requests));
  assert.deepEqual(updated.profiles[0],old.profiles[0]);
  assert.deepEqual(updated.records.slice(0,old.records.length),old.records);
  assert.deepEqual(updated.chat,old.chat);
  assert.equal(updated.profiles.length,2);
  assert.equal(updated.profiles[1].profile.personaText,changed);
  assert.equal(updated.current.summary,revised.player.summary);
  assert.equal(updated.profiles[1].profile.affiliations[0].role,'教员');
  assert.deepEqual(updated.current.abilities,old.current.abilities);
  assert.equal(requests.filter(([t])=>t==='persona_abilities').length,1);
  assert.equal(new Set(requests.map(([t])=>t)).size,requests.length);
  await change.locator('.ci-page').getByText(/港口信号队的教员/).first().waitFor();
  await shot('persona-updated');
  console.log('PASS native update button records the new role once, keeps old revision, manual records and messages.');
  await open(page,chat);await sleep(500);
  assert.deepEqual(await inspect(),updated);assert.deepEqual(await logsByTask(),requests);
  await closeInspector();
  await enter();await tap(person);await close();await sleep(1650);
  assert.deepEqual(await switches(),[false,false,false]);assert.deepEqual(await inspect(),updated);
  assert.deepEqual(await logsByTask(),requests);
  assert.deepEqual(errors,[]);
  console.log('PASS reopening and turning the trial off do not rewrite or re-analyze the campaign.');
}catch(e){
  console.error('Trace',JSON.stringify(traces).slice(-1190));
  console.error('Engine',await page.evaluate(()=>CanonEngine.engine.status.message?.slice(0,240)).catch(()=>null));
  await shot('persona-failure').catch(()=>{});throw e;
}finally{
  if(ready){await reset().catch(()=>{});await sleep(1650);}
  await browser.close();
}
