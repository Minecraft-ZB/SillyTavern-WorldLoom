// A real workbench, stock throwaway Luker, bundled demo pack and local fake provider only.
import assert from 'node:assert/strict';
import { bind, logs, mock, packText, sleep, waitIdle } from './lib.mjs';
import { modelSession } from './model-session.mjs';

const {browser,page,boot,root,tap,shot,menu,names,ok,saved,errors,traces}=await modelSession();
const desk=page.locator('#ce-workshop');
const hint=desk.locator('.hint');
const question=desk.getByLabel('工作台问题');
const channel=desk.getByLabel('工具模式');
const ask=desk.locator('[data-act=ask]');
const native='canon_search,canon_read,canon_propose';
const answer={answer:'港口守卫仍按约定在北门等候。',edits:[]};
const call=(name,args)=>({id:'wl-demo',type:'function',function:{name,arguments:JSON.stringify(args)}});
const reply=(object=answer)=>ok({content:JSON.stringify(object)});
const tool=(name,args)=>ok({tool_calls:[call(name,args)]},'tool_calls');
const refuse=status=>({status,providerReply:{error:{code:status,message:status===400?'tools not supported':'busy'}}});
const snapshot=()=>page.evaluate(()=>{
  const c=CanonEngine.engine.campaign();
  return [c.revision,c.planRevisions,c.ledgerRecords,c.manualRecords??[],SillyTavern.getContext().chat.map(m=>m.mes)];
});
async function inquiry(name,mode,rules,count=1,pass=false,stop=false){
  await channel.selectOption(mode);
  await question.fill(name);
  await mock('/control',{clearLogs:true,taskRules:[],mainDelayMs:stop?2400:0,mainRules:rules.map(r=>({once:true,...(r.status?r:{providerReply:r})}))});
  traces.length=0;
  await tap(ask);
  if(stop){
    for(let i=0;i<50&&!(await logs()).length;i++)await sleep(45);
    await tap(desk.locator('[data-act=stop]:visible').first());
  }
  await page.waitForFunction(()=>!document.querySelector('#ce-workshop [data-act="ask"]')?.disabled,null,{timeout:25000});
  await sleep(stop?2700:300);
  const calls=await logs();
  console.log('WORK',mode,name,JSON.stringify(names()),'provider',calls.length,'notice',await hint.innerText());
  assert.equal(calls.length,count);
  assert.deepEqual(names(),Array(count).fill(mode==='native'?native:''));
  assert.ok(!traces.some(t=>t.guided||t.task));
  assert.ok(calls.every(x=>x.type==='main'&&x.messages.some(m=>m.content.includes(name))));
  if(stop)assert.match(await hint.innerText(),/中止|取消|停止/);
  else if(pass)assert.match(await hint.innerText(),/查询结束/);
  else assert.equal(await hint.getAttribute('data-error'),'yes');
  assert.equal(await desk.locator('[data-act=commit]').count(),0);
  return calls;
}
try{
  await boot();await bind(page,packText(),1440+570);await waitIdle(page);
  await page.evaluate(async()=>{
    const c=SillyTavern.getContext(),mgr=c.extensionSettings.connectionManager??={};
    window.__prior={profiles:mgr.profiles,selectedProfile:mgr.selectedProfile};
    mgr.profiles=[...(mgr.profiles??[]),{id:'lab-wl-work',name:'lab-wl-work',mode:'cc','max-request-retries':1,'retry-status-whitelist':'503'}];
    mgr.selectedProfile='lab-wl-work';
    const mod=await import('/scripts/extensions/connection-manager/max-retries.js');
    if(mod.getMaxRequestRetries()!==1)throw Error('retry not enabled');
  });
  const original=await snapshot();
  await menu();await tap(root.locator('[data-ucon-act=workshop]:visible'));
  await question.waitFor({timeout:9000});
  await desk.getByLabel('工作台模型').selectOption('story');
  saved.length=0;
  console.log('PASS real workbench open on demo save and host 503 retry enabled.');
  await inquiry('请核对守卫和北门的约定','json',[refuse(503),reply()]);
  assert.match(await hint.innerText(),/重发.*拦住.*核对用量/);
  await shot('workshop-blocked');
  console.log('PASS a delayed success after a 503 is never requested.');
  await inquiry('仅查询北门','native',[refuse(400),reply()]);
  assert.match(await hint.innerText(),/不支持.*兼容工具/);
  await inquiry('只读查阅北门','read',[refuse(429)]);
  assert.match(await hint.innerText(),/频繁/);
  console.log('PASS explicit tool refusal and throttling end the question.');
  const chain=await inquiry('北门守卫在哪里','native',[tool('canon_search',{q:'守卫'}),reply()],2,true);
  assert.ok(chain[1].messages.some(m=>m.content.includes('hits')&&m.content.includes('守卫')));
  await shot('workshop-lookup');
  console.log('PASS native search adds evidence before a distinct answer request.');
  const lookup=reply({search:[{q:'约定'}]});
  await inquiry('核对约定','tools',[lookup,lookup,reply()],2);
  assert.match(await hint.innerText(),/重复查阅/);
  console.log('PASS identical searches cannot buy another round.');
  await inquiry('读取当前线索','read',[reply()],1,true);
  await shot('workshop-read');
  await inquiry('当前情况','json',[reply()],1,true);
  console.log('PASS read-only and compatible text queries use no tools.');
  await inquiry('查阅资料','native',[tool('save_chat',{id:'here'})]);
  assert.match(await hint.innerText(),/未授权的工具/);
  await inquiry('只读核对','read',[reply({answer:'建议',edits:[{id:'settings',field:'maxRepairs',before:'2',after:'3'}]})]);
  assert.match(await hint.innerText(),/只读模式/);
  console.log('PASS unapproved tools and read-only edits cannot change campaign.');
  await inquiry('稍后再查','tools',[reply()],1,false,true);
  console.log('PASS stop late reply without retry.');
  assert.deepEqual(await snapshot(),original);assert.deepEqual(saved,[]);assert.deepEqual(errors,[]);
  await tap(desk.locator('[data-act=close]').first());
  console.log('PASS no chat writes or script errors throughout the questions.');
} catch(e){
  await shot('workshop-check');
  console.log('details',await desk.count(),await hint.allTextContents(),errors);
  throw e;
} finally{
  await page.evaluate(()=>{
    if(window.__prior)Object.assign(SillyTavern.getContext().extensionSettings.connectionManager,window.__prior);
    SillyTavern.getContext().saveSettingsDebounced();
  }).catch(()=>{});
  await sleep(1500);await browser.close();
}
