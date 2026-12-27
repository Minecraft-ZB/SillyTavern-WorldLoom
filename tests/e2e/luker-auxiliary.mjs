// Uses a stock disposable Luker and a synthetic story. Only the memory capability
// advertisement is stubbed, with no database or external model.
import assert from 'node:assert/strict';
import {bind,waitIdle,logs,mock,packText,send,sleep} from './lib.mjs';
import {modelSession} from './model-session.mjs';
const {browser,page,boot,menu,tab,tap,enter,close,root,shot,errors,saved,traces}=await modelSession();
const setting=k=>root.locator('[data-ucon-global-set="'+k+'"]');
const go=act=>tap(root.locator('[data-ucon-act="'+act+'"]:visible').first());
const box=page.locator('#ce-recall');
const button=act=>box.locator('[data-rc="'+act+'"]');
const desk=page.locator('#ce-workshop');
const popup=async()=>{
  await menu();await tab('ops');await go('recall');await box.waitFor();
  await box.locator('[data-connection]').selectOption('profile:lab-aux');
  await box.getByLabel('试跑问题').fill('Mira 的蓝莓早餐和银塔约定');
};
const setView=async full=>{
  if(await page.evaluate(()=>CanonEngine.engine.campaign().uiPreferences.spoilers===true)!==full){
    await menu();await go('toggle-spoilers');
    await page.waitForFunction(full=>CanonEngine.engine.campaign().uiPreferences.spoilers===full,full);
    await waitIdle(page);await close();
  }
};
const ask=async full=>{
  const answer={answer:'可以核对已读正文。',edits:[]};
  await mock('/control',{mainQueue:[JSON.stringify(answer)],mainDelayMs:0,clearLogs:true,mainRules:[],taskRules:[]});
  traces.length=0;
  await menu();await go('workshop');
  await desk.getByLabel('工具模式').selectOption('json');
  await desk.getByLabel('工作台模型').selectOption('story');
  await desk.getByLabel('工作台问题').fill('核对银塔之约');
  await tap(desk.locator('[data-act=ask]'));
  await desk.locator('.hint').filter({hasText:'查询结束'}).waitFor();
  const rows=await logs();assert.equal(rows.length,1);assert.equal(traces.length,1);
  assert.equal(JSON.stringify(rows[0].messages).includes('CALM_LAB'),full);
  await tap(desk.locator('[data-act=close]').first());
};
const probe=async(full,stop=false)=>{
  await popup();
  const reply=JSON.stringify({ids:[1]});
  await mock('/control',{mainQueue:[reply,reply,reply],mainDelayMs:stop?2000:0,clearLogs:true,mainRules:[],taskRules:[]});
  traces.length=0;
  await tap(button('probe'));
  for(let i=0;i<46&&!(await logs()).length;i++)await sleep(80);
  if(stop){await tap(button('stop'));await sleep(2250);}
  await page.waitForFunction(()=>!document.querySelector('#ce-recall [data-rc=probe]')?.disabled,null,{timeout:7000});
  const rows=await logs();
  const report=await box.innerText();
  console.log('PROBE',full,stop,rows.length,traces.length,report.slice(-218));
  assert.ok(rows.length>0&&rows.length<=2);
  assert.equal(rows.length,traces.length);
  for(const row of rows){
    assert.equal(JSON.stringify(row.messages).includes('CALM_LAB'),full);
    assert.equal(JSON.stringify(row.messages).includes('WORK_FIXTURE_RULE'),false);
  }
  assert.ok(traces.every(t=>!t.guided&&t.tools.length===0));
  if(!stop)assert.match(report,/选中 1/);
  else assert.match(report,/停止|取消|中止|超时/);
  await button('probe').scrollIntoViewIfNeeded();
  await shot(stop?'recall-stop':full?'recall-open':'recall-blind');
  await tap(button('close'));
};
try{
  await page.route('**/dist/checkpoint.local.json*',r=>r.fulfill({json:{universal:true,version:2}}));
  await page.route('**/api/plugins/canon-memory/capabilities*',r=>r.fulfill({json:{version:2,namespace:'a'.repeat(64)}}));
  await boot();page.setDefaultTimeout(7500);
  await bind(page,packText(),480);await waitIdle(page);
  const scene={present:['mira'],scene_entities:['mira','harbor']};
  const event=(title,quote)=>({ref:title.includes('早餐')?'meal':'meet',title,account:quote,quote,actors:['mira'],
    affected:[],locations:['harbor'],causes:[],ref_phrases:[],origin:'gm',visibility:'public',knowers:['mira']});
  await mock('/control',{clearLogs:true,mainQueue:['Mira 端来一份蓝莓早餐。她答应去银塔接应。'],taskRules:[{task:'evaluate',patch:{
    ...scene,occurrences:[event('蓝莓早餐','Mira 端来一份蓝莓早餐。'),event('答应去银塔接应','她答应去银塔接应。')]}}]});
  await send(page,'先问问 Mira 接下来的安排。');await waitIdle(page);
  assert.ok(await page.evaluate(()=>[...CanonEngine.engine.current.index.state.occurrences.values()].some(o=>o.title.includes('银塔'))));
  await page.evaluate(()=>{
    const c=SillyTavern.getContext(),es=c.extensionSettings;
    const api=Object.keys(c.CONNECT_API_MAP).find(k=>c.CONNECT_API_MAP[k].selected==='openai'&&c.CONNECT_API_MAP[k].source==='custom');
    const url=c.chatCompletionSettings.custom_url;
    if(!api||!/^http:\/\/127\.0\.0\.1:\d+\/v1/.test(url))throw Error('missing lab URL or profile');
    const profiles=es.connectionManager.profiles;
    window.__aux={profiles};
    es.connectionManager.profiles=[...profiles,{api,id:'lab-aux',mode:'cc',name:'模拟记忆连接',model:'mock-main','api-url':url}];
    if(!c.ConnectionManagerRequestService.getSupportedProfiles().some(p=>p.id==='lab-aux'))throw Error('missing local fixture');
    Object.assign(es.canonEngine,{taskPrefixRecall:false,taskPrefixWorkshop:false,taskPrePrompt:{enabled:true,scope:'all',groups:[],text:'CALM_LAB'}});
  });
  await mock('/control',{clearLogs:true});
  await enter();await tap(setting('taskPrefixRecall'));await tap(setting('taskPrefixWorkshop'));
  assert.equal(await setting('taskPrefixStudio').isChecked(),false);await close();
  assert.equal((await logs()).length,0);
  console.log('PASS two areas explicitly enabled without contacting a model.');
  await setView(false);saved.length=0;
  await ask(false);await probe(false);
  assert.deepEqual(saved,[]);
  console.log('PASS blind workshop and recall withhold the optional preset even when enabled.');
  await setView(true);saved.length=0;
  await ask(true);await probe(true);
  console.log('PASS full view includes the chosen preset and keeps profile calls tool-free.');
  await probe(true,true);assert.deepEqual(saved,[]);assert.deepEqual(errors,[]);
  console.log('PASS stopped recall cannot dispatch again or write to the campaign.');
}catch(e){
  await shot('aux-check');console.log('DIAG',errors,await box.count(),await desk.count(),(await box.allTextContents()).join('').slice(-190),traces.slice(-3));throw e;
}finally{
  await page.evaluate(()=>{
    const c=SillyTavern.getContext(),es=c.extensionSettings;
    if(window.__aux)es.connectionManager.profiles=window.__aux.profiles;
    if(es.canonEngine){delete es.canonEngine.taskPrePrompt;es.canonEngine.taskPrefixRecall=es.canonEngine.taskPrefixWorkshop=false;}
    c.saveSettingsDebounced();
  }).catch(()=>{});await sleep(1600);await browser.close();
}
