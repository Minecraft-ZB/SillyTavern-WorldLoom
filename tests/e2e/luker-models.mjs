// M31-a: stock disposable Luker, mock provider.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { send, bind, packText, waitIdle, mock, logs, sleep } from './lib.mjs';
import { modelSession } from './model-session.mjs';
const discover={references:[],claims:[]},digest={groups:[]};
const { browser, page, boot, current, open, root, tap, shot, menu, fit, trial, close, enter, state, dispatch, traces, names, setup, ok, mode, saved, errors } = await modelSession();

try{
  await boot();
  page.setDefaultTimeout(9000);
  const chat=(await current(page)).name;
  const host=await page.evaluate(()=>{
    const c=SillyTavern.getContext();
    const symbols={'SillyTavern.getContext':SillyTavern.getContext,getRequestHeaders:c.getRequestHeaders,
      getCurrentChatId:c.getCurrentChatId,saveChat:c.saveChat,'HTMLDialogElement.showModal':HTMLDialogElement.prototype.showModal,
      'IndexedDB.open':indexedDB.open,AbortController,'generateTaskSenders.sendOpenAIRequest':c.generateTaskSenders?.sendOpenAIRequest};
    return {schemaVersion:1,versions:{},capturedAt:new Date().toISOString(),symbols:Object.keys(symbols).filter(k=>typeof symbols[k]==='function')};
  });
  if(process.env.LAB)await writeFile(join(process.env.LAB,mode+'-capabilities.json'),JSON.stringify(host));
  await enter();assert.equal(await trial.isChecked(),false);
  await setup();assert.deepEqual(JSON.parse((await dispatch()).result),discover);
  assert.deepEqual(names(),['']);assert.equal(traces[0].guided,false);
  await tap(trial);assert.equal(await state(),true);
  await trial.evaluate(e=>e.scrollIntoView({block:'center'}));await fit(root);await shot('trial');
  await close();await sleep(1650);await open(page,chat);
  assert.equal(await state(),true);
  console.log('PASS disabled by default, opted in from settings, persisted across reload.');
  saved.length=0;
  await page.evaluate(()=>{SillyTavern.getContext().extensionSettings.canonEngine.taskPrePrompt={enabled:true,text:'CALM_LAB',scope:'all'};});
  for(const [task,result,name] of [['discover',discover,'submit_story_clues'],['digest',digest,'submit_event_groups']]){
    await setup([{task,submit:result}]);
    const a=await dispatch(task);
    assert.ok(a.result,JSON.stringify(a));assert.deepEqual(JSON.parse(a.result),result);
    assert.deepEqual(names(),[name]);assert.ok(traces[0].guided&&traces[0].preset,JSON.stringify(traces));
    const log=(await logs()).filter(row=>row.task===task);
    assert.equal(log.length,1);assert.deepEqual(log[0].submissionNames,[name]);
  }
  await setup();assert.deepEqual(JSON.parse((await dispatch('digest')).result),digest);
  assert.equal(traces.length,1);
  await dispatch('evaluate');assert.deepEqual(names(),['submit_event_groups','']);
  console.log('PASS real Luker request to isolated model, each pilot tool alone, preset preserved, plain response accepted and evaluate excluded.');
  await setup([{task:'discover',submit:discover,rejectTools:true}]);
  const plain=await dispatch();
  assert.ok(plain.result);assert.deepEqual(JSON.parse(plain.result),discover);
  assert.deepEqual(names(),['submit_story_clues','']);assert.equal(traces[1].guided,false);
  assert.ok(traces[1].preset);assert.equal((await logs()).length,2);
  console.log('PASS explicit rejection fallback once, original messages without tool guidance.');

  for(const [body,status,label] of [
    [ok({content:null,refusal:'private'}),200,/拒绝回答/],
    [ok({content:'<think>calculation</think>'}),200,/空白|思考/],
    [ok({content:'{"groups":['},'length'),200,/截断/],
    [ok({content:'[object Object]'}),200,/格式/],
    [ok({tool_calls:[{id:'wrong',type:'function',function:{name:'other_tool',arguments:'{}'}}]},'tool_calls'),200,/格式/],
    [{error:{code:422,message:'Invalid max output parameter'}},422,/参数|422/],
    [{error:{code:400,message:'Unsupported temperature; tools enabled'}},400,/参数|400/],
    [{error:{code:400,message:'tools not supported'},usage:{total_tokens:5}},400,/参数|400/],
    [{error:{code:429,message:'too many requests'}},429,/429|频繁/],
    [{error:{code:503,message:'tools not supported'}},503,/503|回执/],
  ]){
    await setup([{task:'digest',providerReply:body,status}]);
    const out=await dispatch('digest');
    assert.match(out.error||'',label,JSON.stringify({body,out}));assert.equal(traces.length,1);assert.equal((await logs()).length,1);
  }
  console.log('PASS seven failure categories across isolated provider through Luker, no second request.');
  await setup([{task:'discover',submit:discover,delayMs:1100}]);
  const changing=dispatch();
  for(let i=0;!traces.length&&i<20;i++)await sleep(60);
  await page.evaluate(()=>{SillyTavern.getContext().extensionSettings.canonEngine.taskPrePrompt.text='CHANGED_LAB';});
  assert.match((await changing).error||'',/预设已切换/);
  assert.equal(traces.length,1);
  await setup([{task:'discover',submit:discover,delayMs:800}]);
  const aborted=await dispatch('discover','lab',260);
  assert.match(aborted.error||'',/取消|abort/i);
  await sleep(900);assert.equal(traces.length,1);
  assert.deepEqual(saved,[]);
  console.log('PASS late reply discarded after preset switch and stop, no chat writes during model checks.');
  await setup();await enter();await tap(trial);assert.equal(await state(),false);
  await close();await page.evaluate(()=>{delete SillyTavern.getContext().extensionSettings.canonEngine.taskPrePrompt;
    SillyTavern.getContext().saveSettingsDebounced();});
  await sleep(1500);
  assert.deepEqual(JSON.parse((await dispatch()).result),discover);
  assert.deepEqual(names(),['']);assert.equal(traces[0].guided,false);assert.equal(traces[0].preset,false);
  console.log('PASS plain path restored, no extra tools or trial prompt.');
  await bind(page,packText(),480);await waitIdle(page);
  await enter();await tap(trial);assert.equal(await state(),true);await close();
  const turn='你沿着港口散步，又在码头边吃了烤鱼。';
  const event=(ref,title,quote)=>({ref,title,account:quote,actors:[],affected:[],locations:['harbor'],time:null,
    causes:[],quote,pack_event_id:null,disposition:null,ref_phrases:[],visibility:'public',knowers:[],origin:'player'});
  const events=[event('o1','港口散步','沿着港口散步'),event('o2','码头午餐','在码头边吃了烤鱼')];
  const group={title:'游览港口',summary:turn,member_ids:['e1','e2']};
  await setup([{task:'discover',submit:discover},{task:'evaluate',patch:{occurrences:events}},
    {task:'digest',submit:{groups:[group]}}]);
  await mock('/control',{mainQueue:[turn]});
  const before=(await current(page)).messages;
  await send(page,'我沿港口散步，在码头边吃一份烤鱼。');
  const after=await current(page);
  assert.ok(after.messages>=before+2&&after.phase==='idle'&&!after.conflict,JSON.stringify(after));
  const displayed=await page.locator('#chat .mes .mes_text').last().innerText();
  assert.ok(displayed.includes(turn),displayed.slice(0,150));
  await shot('story');
  const result=await page.evaluate(()=>CanonEngine.engine.digestEvents());
  assert.deepEqual(result,{groups:1,events:2});
  const verify=async()=>{
    const c=await page.evaluate(()=>{
      const ctx=SillyTavern.getContext();
      return {last:ctx.chat.at(-1).mes,group:CanonEngine.engine.campaign().eventDigest?.groups?.[0]};
    });
    assert.ok(c.last.includes(turn));
    assert.equal(c.group.title,group.title);assert.equal(new Set(c.group.members).size,2);
  };
  await verify();await sleep(850);await open(page,chat);await verify();
  assert.equal((await current(page)).messages,after.messages);
  const history=await logs();
  assert.equal(history.filter(t=>t.type==='main').length,1);
  for(const [task,key] of [['discover','submit_story_clues'],['digest','submit_event_groups']]){
    assert.deepEqual(history.filter(t=>t.task===task).map(t=>t.submissionNames),[[key]]);
  }
  console.log('PASS actual chat turn, visible story, discovery, grouping two events, save and reopen with no duplicate requests.');
  await setup([{task:'digest',providerReply:ok({content:'[object Object]'})}]);
  const prior=(await current(page)).version;
  await assert.rejects(page.evaluate(()=>CanonEngine.engine.digestEvents()),/格式/);
  assert.equal((await logs()).length,1);assert.equal((await current(page)).version,prior);
  await verify();
  await enter();await tap(trial);assert.equal(await state(),false);await close();await sleep(1650);
  console.log('PASS failed re-summarization preserves prior summary, revision and chat, no second request.');
  saved.length=0;
  await setup();
  const setError=reason=>page.evaluate(reason=>{
    const E=CanonEngine.engine;
    const c=E.campaign();c.uiPreferences={...c.uiPreferences,spoilers:false};
    E.setStatus('error',reason+' LAB_PRIVATE_DETAIL',{errorKind:'provider_failure',canRetry:true});
  },reason);
  for(const [s,key] of [['模型拒绝回答','拒绝回答'],['No message generated','没有可用'],['模型回复被截断','被截断'],
    ['schema violation','格式不符'],['HTTP 422','不兼容'],['HTTP 429','频繁'],['timed out','超时'],
    ['operation cancelled','已取消'],['network error','回执不明']]){
    await setError(s);await menu();
    const card=root.locator('[data-ucon-rescue]:visible').first();
    const label=await card.innerText();
    assert.ok(label.includes(key),label);
    assert.ok(!(await card.textContent()).includes('LAB_PRIVATE_DETAIL'));
    if(s==='timed out'){
      const fold=card.locator('details');
      if(!await fold.evaluate(el=>el.open))await tap(fold.locator('summary'));
      assert.equal(await fold.locator('li').count(),6);
      await card.evaluate(el=>el.scrollIntoView({block:'start'}));await fit(root);await shot('timeout');
    }
    await close();
  }
  assert.deepEqual(saved,[]);assert.equal(traces.length,0);assert.deepEqual(errors,[]);
  console.log('PASS nine simulated error states on a bound disposable chat, spoiler-safe rescue card, no implicit requests or writes.');

} catch(e){
  await shot('model-error').catch(()=>{});console.error('last requests',JSON.stringify(traces));throw e;
} finally { await browser.close(); }
