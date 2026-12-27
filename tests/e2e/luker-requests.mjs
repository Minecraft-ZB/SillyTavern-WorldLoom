import assert from 'node:assert/strict';
import { dismissLukerOnboarding, newChat, waitIdle, logs, mock, sleep, packText, bind, send, mainLogs } from './lib.mjs';
import { testSession, ready } from './luker-lab.mjs';
const { browser, page, current, open, boot } = await testSession();

const count=async task=>(await logs()).filter(r=>r.task===task).length;
const tail=()=>page.evaluate(()=>SillyTavern.getContext().chat.at(-1).mes);
async function message(){
  await page.evaluate(async ()=>{
    const c=SillyTavern.getContext();
    c.chat.push({name:c.name1,mes:'统计本局用量的测试消息。',is_user:true,is_system:false,extra:{},send_date:new Date().toISOString()});
    await c.saveChat();
  });
  await sleep(300);
}
async function waitForTask(task){
  for(let i=0;i<150;i++){
    if(await count(task))return;
    await sleep(100);
  }
  throw Error('mock did not receive '+task);
}
async function prepare(){
  await newChat(page);
  await dismissLukerOnboarding(page);
  await bind(page,packText(),480);
  await waitIdle(page);
  await mock('/reset',{});
}
try {
  await boot();
  await bind(page,packText(),480);
  await waitIdle(page);
  await mock('/reset',{});
  await message();
  await mock('/control',{emptyNext:{extract_user:1}});
  await page.evaluate(()=>Promise.all([CanonEngine.engine.retry(),CanonEngine.engine.retry()]));
  await waitIdle(page);
  assert.equal(await count('extract_user'),1);
  assert.equal((await mainLogs()).length,0);
  console.log('PASS empty analysis, concurrent retry clicks, one request');
  await mock('/control',{clearLogs:true,malformedNext:{extract_user:1}});
  await page.evaluate(()=>CanonEngine.engine.retry());
  await waitIdle(page);
  assert.equal(await count('extract_user'),2);
  const rec=await page.evaluate(()=>CanonEngine.host.recentRequests());
  assert.ok(rec.includes('extract_user')&&!rec.includes('测试消息'));
  console.log('PASS explicit retry, one bad-format repair, receipt without body');
  const id=(await current(page)).name;
  await open(page,id);
  assert.equal(await count('extract_user'),2);
  const persisted=await page.evaluate(()=>CanonEngine.host.recentRequests());
  assert.ok(persisted.includes('extract_user'),persisted);
  console.log('PASS reload with history receipts, zero additional requests');
  await mock('/reset',{});
  await message();
  await mock('/control',{taskDelayMs:2200});
  const pending=page.evaluate(()=>CanonEngine.engine.retry());
  await waitForTask('extract_user');
  await page.evaluate(()=>CanonEngine.engine.cancel());
  await pending;
  await sleep(2600);
  assert.equal(await count('extract_user'),1);
  assert.equal((await current(page)).messages,3);
  console.log('PASS cancelled backfill, late response did not append or retry');
  await mock('/reset',{});
  await mock('/control',{taskDelayMs:2800});
  const interrupted = page.evaluate(()=>CanonEngine.engine.retry()).catch(()=>{});
  await waitForTask('extract_user');
  await page.reload({waitUntil:'domcontentloaded'});
  await interrupted;
  await ready(page);
  await page.evaluate(async name=>{
    if(SillyTavern.getContext().characterId==null)await SillyTavern.getContext().selectCharacterById(0);
    if(SillyTavern.getContext().getCurrentChatId()!==name)await (await import('/script.js')).openCharacterChat(name);
  },id);
  await sleep(1600);
  await waitIdle(page);
  const recovered=await page.evaluate(()=>CanonEngine.host.recentRequests());
  assert.ok(recovered.includes('结果待核实') || recovered.includes('已停止接收') || recovered.includes('结果未知'), recovered);
  assert.equal(await count('extract_user'),1);
  console.log('PASS reload in flight retained intent and did not re-dispatch');
  await prepare();
  await mock('/control',{mainQueue:['', '重复生成不可见']});
  await send(page,'我打开窗户。');
  assert.equal((await mainLogs()).length,1);
  assert.equal((await current(page)).messages,2);
  console.log('PASS empty story, one request, no empty GM floor');
  await prepare();
  await mock('/control',{mainQueue:['迟到的正文'],mainDelayMs:2600});
  await page.evaluate(()=>{CanonEngine.engine.settings.draftTimeoutMs=700;});
  await send(page,'我向门口挥手。');
  await sleep(3200);
  assert.equal((await mainLogs()).length,1);
  assert.equal((await current(page)).messages,2);
  assert.ok(!(await tail()).includes('迟到的正文'));
  console.log('PASS draft timeout, one request, ignored late response');
  await page.evaluate(()=>{CanonEngine.engine.settings.draftTimeoutMs=20000;});
  await prepare();
  await page.evaluate(()=>{window.__canonStreamStallMs=650;});
  await mock('/control',{mainStallNext:1});
  await send(page,'我等待着风停下。');
  await sleep(800);
  assert.equal((await mainLogs()).length,1);
  assert.ok((await mainLogs())[0].stream);
  assert.equal((await current(page)).messages,2);
  console.log('PASS stalled stream, no automatic second draft');
} finally { await browser.close(); }
