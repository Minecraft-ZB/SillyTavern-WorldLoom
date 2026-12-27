// Only in a stock disposable Luker. These two module entry points are intentionally
// private. Bundle the same source for the test page without publishing debug hooks.
import { buildSync } from 'esbuild';
import assert from 'node:assert/strict';
import { testSession, writes } from './luker-lab.mjs';
import { logs, mock, sleep } from './lib.mjs';

const script = buildSync({
  stdin: {resolveDir:process.cwd(), contents:`
    import {openAI} from './src/hosts/sillytavern/workshop-model';
    import {reviewChannel} from './src/hosts/sillytavern/alignment-channel';
    window.__wlTestChannels={openAI,reviewChannel};
  `}, write:false, platform:'browser',bundle:true,format:'iife',minify:true,
}).outputFiles[0].text;
const {page,browser,boot}=await testSession();
const traces=[],errors=[],saved=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',req=>{
  const path=new URL(req.url()).pathname;
  if(writes.test(path)) saved.push(path);
  if(!path.endsWith('/chat-completions/generate'))return;
  const body=req.postDataJSON();
  traces.push({tools:body.tools?.length||0, injected:/TOOL SUBMISSION|TRIAL_PROMPT/.test(JSON.stringify(body.messages))});
});
async function run(key,status,extra={},stop=false){
  const providerReply=status===200?extra:{error:{code:status,message:status===400?'tools not supported':'busy'}};
  await mock('/control',{clearLogs:true,mainRules:[{status,providerReply}],mainDelayMs:stop?1350:0});
  traces.length=0;
  const result=await page.evaluate(async ({key,stop})=>{
    const controller=new AbortController();
    const {openAI,reviewChannel}=window.__wlTestChannels;
    const ctx=SillyTavern.getContext();
    const prompt=[{role:'system',content:'LAB_ONLY return JSON.'},{role:'user',content:'One pair.'}];
    let channel;
    const call=async()=>{
      if(key==='control')return ctx.generateTaskSenders.sendOpenAIRequest('quiet',prompt,controller.signal,
        {requestScope:'extension_internal',replaceTools:true,tools:[],allowStreamingForQuiet:false});
      if(key==='atlas_alias'){
        const ask=await openAI(controller.signal,undefined,{model:'story',mode:'json'});
        return ask('atlas_alias',prompt,0,controller.signal);
      }
      channel=await reviewChannel('story',controller.signal);
      return channel.send(prompt,key==='alignment_first'?'first':'check');
    };
    const timer=stop&&setTimeout(()=>controller.abort(),560);
    let failed=false,duplicate='';
    try{await call();}catch{failed=true;}
    if(channel&&!stop){
      try{await channel.send(prompt,key==='alignment_first'?'first':'check');}
      catch(e){duplicate=e.message;}
    }
    if(timer)clearTimeout(timer);
    channel?.close();
    return {failed,duplicate};
  },{key,stop});
  if(stop)await sleep(1100);
  const count=(await logs()).length;
  console.log('CHECK',key,status,'browser',traces.length,'provider',count,'failed',result.failed);
  if(key==='control'){assert.equal(count,2,'positive control must retry');return;}
  assert.equal(count,1);assert.deepEqual(traces,[{tools:0,injected:false}]);
  assert.equal(result.failed,status!==200||stop||!!extra.choices?.[0]?.message?.tool_calls);
  if(key!=='atlas_alias'&&!stop)assert.match(result.duplicate,/阻止重复/);
}
try{
  await boot();await page.addScriptTag({content:script});
  await page.evaluate(async()=>{
    const c=SillyTavern.getContext(),es=c.extensionSettings;
    const mgr=es.connectionManager??={};
    window.__prior={profiles:mgr.profiles,selectedProfile:mgr.selectedProfile,canon:{...es.canonEngine}};
    mgr.profiles=[...(mgr.profiles??[]),{id:'lab-retries',name:'lab-retries',mode:'cc','max-request-retries':1,'retry-status-whitelist':'503'}];
    mgr.selectedProfile='lab-retries';
    Object.assign(es.canonEngine,{taskToolPilot:true,taskToolTurn:true,taskToolPersona:true,taskToolWorld:true,taskToolReactions:true,taskToolImpact:true,taskToolPlan:true,taskToolTimeline:true,taskToolLiving:true,taskToolCopilot:true,taskToolCombat:true,taskToolSubmit:true,taskToolStudio:true,taskPrefixStudio:true,taskPrefixWorkshop:true,taskPrefixRecall:true,taskPrePrompt:{enabled:true,text:'TRIAL_PROMPT',scope:'all'}});
    const mod=await import('/scripts/extensions/connection-manager/max-retries.js');
    if(mod.getMaxRequestRetries()!==1)throw Error('retry not active');
  });
  saved.length=0;
  await run('control',503);
  console.log('PASS positive control confirms a simulated profile can retry HTTP 503.');
  for(const task of ['combat','combat_fill','combat_who','copilot','living_world','adjudicate','leap','evaluate','discover','profile','affiliations','persona_abilities','world_changes','world_check','world_confirm','integrate','ends','impact','plan']){
    traces.length=0;
    await mock('/control',{clearLogs:true,mainRules:[],taskRules:[{task,status:503,providerReply:{error:{code:503,message:'busy'}}}]});
    const error=await page.evaluate(async task=>{
      try{
        await CanonEngine.host.model.runTask(task,[
          ...(task==='ends' ? [
          {role:'system',content:'[CANON_ENGINE_TASK:evaluate] review'},
          {role:'user',content:'{}'}, {role:'assistant',content:'{}'},
        ] : []),
        {role:'system',content:'[CANON_ENGINE_TASK:'+task+'] SHAPE'},
          {role:'user',content:'{}'},
        ],{signal:new AbortController().signal});
      }catch(e){return e.message;}
    },task);
    assert.ok(error);assert.equal((await logs()).length,1);
    assert.deepEqual(traces,[{tools:1,injected:true}]);
  }
  console.log('PASS all eleven optional task groups stop after HTTP 503 even with host retries enabled.');
  for(const key of ['alignment_first','alignment_check','atlas_alias']){
    await run(key,503);await run(key,400);await run(key,429);
    const ok={choices:[{message:{role:'assistant',content:'{"pairs":[]}'},finish_reason:'stop'}]};
    await run(key,200,ok);await run(key,200,ok,true);
    await run(key,200,{choices:[{message:{tool_calls:[{id:'demo',type:'function',function:{name:'submit_reply_review',arguments:'{}'}}]},finish_reason:'tool_calls'}]});
    console.log('PASS',key,'one outbound, no tool or trial prompt, rejects unsolicited calls.');
  }
  assert.deepEqual(saved,[]);assert.deepEqual(errors,[]);
}finally{
  await page.evaluate(()=>{
    if(!window.__prior)return;
    const es=SillyTavern.getContext().extensionSettings;
    const {profiles,selectedProfile,canon}=window.__prior;
    Object.assign(es.connectionManager,{profiles,selectedProfile});
    es.canonEngine=canon;
    SillyTavern.getContext().saveSettingsDebounced();
  }).catch(()=>{});
  await sleep(1800);await browser.close();
}
