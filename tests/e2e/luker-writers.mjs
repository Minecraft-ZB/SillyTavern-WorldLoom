import assert from 'node:assert/strict';
import { waitIdle, logs, mock, sleep, packText, bind } from './lib.mjs';
import { testSession, writes } from './luker-lab.mjs';
const { browser, page, current, open, boot, context, isolate } = await testSession();

const tryWrite = p=>p.evaluate(async()=>{
  const host=CanonEngine.host;
  try { await host.save();return 'ok'; }
  catch(e) {return String(e.message).slice(0,140);}
});
const countWrites=p=>{
  const list=[];
  p.on('request',req=>{if (writes.test(new URL(req.url()).pathname)) list.push(req.method());});
  return list;
};
try {
  await boot();
  const name=(await current(page)).name;
  const second=await context.newPage();
  await open(second,name);
  const blocked=countWrites(second);
  assert.equal((await current(second)).canWrite,false,'unbound file has only one writer');
  await bind(page,packText(),480);
  await waitIdle(page);
  assert.equal((await current(page)).canWrite,true);
  await mock('/control',{clearLogs:true});
  assert.equal(await second.evaluate(async text=>{
    try{await CanonEngine.engine.bind(text,{mode:'new',startTick:480});return 'unsafe';}
    catch{return 'blocked';}
  },packText()),'blocked');
  assert.equal(blocked.length,0);
  assert.equal((await logs()).length,0);
  await open(second,name);
  assert.ok((await current(second)).bound);
  assert.equal((await current(second)).canWrite,false,'reload retains read-only lock');
  assert.ok((await tryWrite(second)).includes('写入权限'));
  console.log('PASS two tabs, before binding, after binding and reload');
  await second.close();
  const remote=await browser.newContext({viewport:{width:390,height:844}, isMobile:true,hasTouch:true});
  await isolate(remote);
  const other=await remote.newPage();
  await open(other,name);
  assert.ok((await current(other)).canWrite);
  const otherWrites=countWrites(other);
  await page.evaluate(()=>CanonEngine.engine.campaign().revision++);
  assert.equal(await tryWrite(page),'ok');
  await other.evaluate(()=>{
    const c=SillyTavern.getContext();
    c.chat.push({name:c.name2,mes:'隔离测试未保存的一句话',extra:{},is_user:false,is_system:false});
    CanonEngine.engine.campaign().recoveryState={status:'unsaved',op:'normal',reason:'测试断网'};
  });
  await other.evaluate(()=>CanonEngine.engine.retry());
  const old=await current(other);
  console.log('stale',old.state,old.canWrite,old.conflict,otherWrites.length);
  assert.equal(old.state,'unsaved');
  assert.equal(old.conflict,true);
  assert.equal(otherWrites.length,0);
  assert.equal(await other.evaluate(()=>SillyTavern.getContext().chat.at(-1).mes),'隔离测试未保存的一句话');
  assert.equal((await logs()).length,0);
  console.log('PASS stale mobile cannot overwrite server or re-run model, local text intact');
  const rescue=other.locator('#canon-engine-status [data-act="emergency-export"]');
  await rescue.click({timeout:8000});
  const modal=other.locator('#ce-unsaved-emergency');
  const refresh=modal.locator('[data-emg-act="safe-refresh"]');
  assert.ok(await refresh.isDisabled());
  await other.evaluate(()=>{window.showSaveFilePicker=undefined;});
  const [download]=await Promise.all([other.waitForEvent('download',{timeout:8000}),modal.locator('[data-emg-act="export"]').click()]);
  const saved=JSON.parse(await (await import('node:fs/promises')).readFile(await download.path(),'utf8'));
  assert.ok(JSON.stringify(saved).includes('隔离测试未保存的一句话'));
  await modal.locator('[data-emg-ack]').check();
  await refresh.click();
  await modal.getByText(/服务器版本.*条消息/).first().waitFor({timeout:5000});
  assert.equal((await current(other)).messages,2);
  assert.equal(otherWrites.length,0);
  console.log('PASS emergency copy downloaded before checking server, no auto refresh');
  await other.close();
  const racer=await remote.newPage();
  await open(racer,name);
  // Both clients finish preflight while neither write has arrived. Only the
  // host can arbitrate this race. Delay B until A gets a positive receipt.
  let release,meet;
  const gate=new Promise(r=>{release=r;});
  const waiting=new Promise(r=>{meet=r;});
  await racer.route('**/api/chats/**',async route=>{
    if(writes.test(new URL(route.request().url()).pathname)) {meet();await gate;}
    return route.continue();
  });
  const raceWrites=countWrites(racer);
  await page.evaluate(()=>CanonEngine.engine.campaign().revision+=5);
  const late=tryWrite(racer);
  try{
    await Promise.race([waiting,sleep(6000).then(()=>{throw Error('writer did not reach the host');})]);
    assert.equal(await tryWrite(page),'ok');
  }finally{release();}
  const msg=await late;
  console.log('race reply',msg);
  assert.notEqual(msg,'ok');
  assert.equal(raceWrites.length,1);
  const expected=await current(page);
  const disk=await page.evaluate(()=>CanonEngine.host.readServerHead(CanonEngine.host.captureTarget()));
  assert.equal(disk.revision,expected.version);
  assert.ok((await current(racer)).conflict);
  assert.equal((await logs()).length,0);
  console.log('PASS both preflights cleared, Luker refused stale submission');
} finally { await browser.close(); }
