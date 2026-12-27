// Only run with a disposable account and synthetic material (enforced by modelSession).
import assert from 'node:assert/strict';
import {mock,logs,sleep} from './lib.mjs';
import {modelSession} from './model-session.mjs';
const {browser,page,boot,root,enter,close,menu,fit,tap,shot,traces,names,errors,saved,ok,mode}=await modelSession();
const mobile=mode==='phone';
const option=key=>root.locator('[data-ucon-global-set="'+key+'"]');
const keys=['taskToolStudio','taskPrefixStudio','taskPrefixWorkshop','taskPrefixRecall'];
const message={events:[{title:'钟楼',day:0,time:'08:30',when:'',dayExact:false,timeExact:false,
  people:['林岚'],places:['钟楼'],course:'林岚在钟楼遇到了钟楼学会。',result:'两方会面。',quote:'林岚在钟楼遇到了钟楼学会'}]};
const batch='submit_studio_batch',review='submit_studio_time';
const tool=(name,value)=>({once:true,providerReply:ok({tool_calls:[{type:'function',id:'demo',function:{
  name,arguments:JSON.stringify({content:JSON.stringify(value)})}}]},'tool_calls')});
const rejected={once:true,status:400,providerReply:{error:{code:400,param:'tools',message:'tools not supported'}}};
const prepare=async(...mainRules)=>{
  traces.length=0;
  await mock('/control',{mainRules,clearLogs:true,mainDelayMs:0});
};
const check=async expected=>{
  const actual=await logs();
  console.log('OUTBOUND',JSON.stringify(names()),'provider',actual.length);
  assert.deepEqual(names(),expected);
  assert.equal(actual.length,expected.length);
  for(const row of actual)assert.equal(JSON.stringify(row.messages).split('CALM_LAB').length,2);
};
const studio=page.locator('#ce-studio'),item=sel=>studio.locator(sel);
const click=key=>item('[data-do="'+key+'"]').first().click();
const yes=name=>studio.locator('.ws-layer').getByRole('button',{name,exact:true}).click();
const report=()=>item('.ws-message').innerText();
const footer=item('footer span');
const wait=async()=>{
  await item('main:not([inert])').waitFor({timeout:18000});
  await sleep(250);console.log('STUDIO',(await footer.innerText()).slice(0,185));
};
const pane=async n=>{if(mobile)await tap(item('nav button[data-pane="'+n+'"]'));};
const single=async n=>{
  await pane(0);
  const b=item('[data-ch-open="'+n+'"]');
  if(await b.getAttribute('aria-expanded')!=='true')await tap(b);
  await tap(item('[data-part="'+n+'"]'));
  await yes('仅整理本段');
  assert.match(await report(),/合计最多 3 次/);
  assert.match(await report(),/书稿工具试用.*前置预设/);
  assert.equal((await logs()).length,0);
};
const disk=()=>page.evaluate(async()=>{
  const idx=await (await fetch('/user/files/canon-studio-index-v2.json',{cache:'no-store'})).json();
  const body=await (await fetch('/user/files/'+idx.rows[0].file,{cache:'no-store'})).json();
  if(body.owner!==idx.owner||body.row.rev!==idx.rows[0].rev)throw Error('stale draft');
  return {statuses:body.draft.passages.map(p=>p.status),events:body.draft.world.events.length};
});
const reset=()=>page.evaluate(()=>{
  const c=SillyTavern.getContext(),s=c.extensionSettings.canonEngine;
  s.taskToolStudio=s.taskPrefixWorkshop=s.taskPrefixStudio=s.taskPrefixRecall=false;
  s.taskToolSubmit=true;delete s.taskPrePrompt;c.saveSettingsDebounced();
});
try{
  await boot();await reset();await enter();
  for(const k of keys)assert.equal(await option(k).isChecked(),false);
  await page.evaluate(()=>{SillyTavern.getContext().extensionSettings.canonEngine.taskPrePrompt={enabled:true,scope:'all',groups:[],text:'CALM_LAB'};});
  await tap(option('taskToolStudio'));await tap(option('taskPrefixStudio'));
  assert.equal(await option('taskPrefixRecall').isChecked(),false);
  assert.equal(await option('taskPrefixWorkshop').isChecked(),false);
  await fit(option('taskToolStudio'));
  await option('taskToolStudio').scrollIntoViewIfNeeded();await shot('studio-switch');
  await close();await enter();
  assert.ok(await option('taskToolStudio').isChecked()&&await option('taskPrefixStudio').isChecked());
  assert.equal((await logs()).length,0);await close();
  console.log('PASS independent book tool and preset opt-ins, no dispatch for settings.');
  await menu();await tap(root.locator('[data-ucon-act=tasks]:visible').first());
  const tasks=page.locator('#ce-tasks');
  await tap(tasks.locator('[data-task=studio]:visible').first());
  await studio.waitFor();saved.length=0;
  await item('#ws-text').fill('第一章 初见\n甲地。林岚在钟楼遇到了钟楼学会。\n第二章 约定\n乙地。林岚在钟楼遇到了钟楼学会。\n第三章 归来\n丙地。林岚在钟楼遇到了钟楼学会。\n第四章 疑点\n丁地。林岚在钟楼遇到了钟楼学会。');
  await click('paste');
  await item('#ws-deep').setChecked(false);
  await prepare(tool(batch,message));await single(0);
  await shot('studio-budget');await yes('开始整理');await wait();await check([batch]);
  assert.deepEqual(await disk(),{statuses:['done','ready','ready','ready'],events:1});
  console.log('PASS one bounded book tool reply validated and read back from the temporary account.');
  await pane(2);
  const time=item('#ws-time'),before=await time.inputValue();
  assert.equal(before,'08:30');
  await prepare(rejected,tool(review,{time:'22:00',day:5,reason:'不得自动重发'}));
  await click('audit');assert.match(await report(),/最多 1 次/);
  await yes('开始检修');await wait();await check([review]);assert.equal(await time.inputValue(),before);
  console.log('PASS unsupported time tool stopped at the confirmed one-request limit.');
  await prepare(tool(review,{day:0,time:'09:10',reason:'合成资料标明会面时间。'}));
  await click('audit');await yes('开始检修');
  await item('.ws-layer').getByText('采纳到草稿',{exact:true}).waitFor();
  assert.equal(await time.inputValue(),before);await check([review]);
  // Let Luker's notification from the deliberately failed previous review expire.
  await page.getByText('tools not supported',{exact:true}).first().waitFor({state:'hidden',timeout:20000});
  await shot('studio-review');
  await yes('返回');assert.equal(await time.inputValue(),before);
  console.log('PASS a proposed time changes nothing until accepted.');
  const changeRule=text=>page.evaluate(text=>{SillyTavern.getContext().extensionSettings.canonEngine.taskPrePrompt.text=text;},text);
  for(const stale of [true,false]){
    await prepare(tool(review,{day:0,time:'09:10',reason:'合成资料标明会面时间。'}));
    await click('audit');await yes('开始检修');
    await item('.ws-layer').getByText('采纳到草稿',{exact:true}).waitFor();
    if(stale)await changeRule('DIFFERENT_RULE');
    await yes('采纳到草稿');await wait();await check([review]);
    assert.match(await footer.innerText(),stale?/旧建议已失效/:/已采纳到草稿/);
    assert.equal(await time.inputValue(),stale?before:'09:10');
    assert.deepEqual(saved,[]);
    if(stale)await changeRule('CALM_LAB');
    console.log(stale?'PASS changed preset blocks stale adoption without another dispatch.':
      'PASS explicit adoption changes only the selected draft event without a second call.');
  }
  await prepare(rejected,{once:true,providerReply:ok({content:JSON.stringify(message)})});
  await single(1);await yes('开始整理');await wait();await check([batch,'']);
  assert.deepEqual((await disk()).statuses,['done','done','ready','ready']);
  assert.match(await footer.innerText(),/2 次|2\s*\/|已发 2|已请求 2/);
  console.log('PASS explicit unsupported tool falls back inside the confirmed budget and stays on the selected passage.');
  await prepare(tool(batch,message));await single(2);
  await changeRule('CHANGED_LAB');
  await yes('开始整理');await wait();await check([]);
  assert.deepEqual((await disk()).statuses,['done','done','ready','ready']);
  console.log('PASS changing a preset after preview invalidates prior authorization.');
  await changeRule('CALM_LAB');
  await prepare(tool(review,{day:4,time:'10:20'}),tool(batch,message));
  await single(2);await yes('开始整理');await wait();await check([batch]);
  assert.deepEqual((await disk()).statuses,['done','done','failed','ready']);
  assert.deepEqual(saved,[]);assert.deepEqual(errors,[]);
  console.log('PASS time tool cannot submit a chapter, no chat write or unrequested repair.');
  await prepare({...rejected,providerReply:{...rejected.providerReply,usage:{prompt_tokens:12,completion_tokens:4,cost:0.001}}},tool(batch,message));
  await single(3);await yes('开始整理');await wait();await check([batch]);
  assert.deepEqual((await disk()).statuses,['done','done','failed','failed']);
  assert.deepEqual(saved,[]);assert.deepEqual(errors,[]);
  assert.match(await footer.innerText(),/已报告 \$0\.001000/);
  assert.match(await footer.innerText(),/未自动重发/);
  console.log('PASS mixed tool error and usage cannot authorize text fallback.');
} catch(e){
  await shot('studio-check');
  console.log('STUDIO CHECK',await footer.allTextContents(),await item('.ws-message').allTextContents(),names(),errors);throw e;
} finally{
  await reset().catch(()=>{});await sleep(1350);await browser.close();
}
