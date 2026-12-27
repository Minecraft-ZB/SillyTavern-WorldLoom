// Extra recovery entry and cancellation coverage. Only on the disposable stock Luker account.
// Intercept the clipboard inside this browser context. Never touch the user's clipboard.
import assert from 'node:assert/strict';
import { packText, mock, logs, bind, waitIdle, sleep } from './lib.mjs';
import { testSession, writes } from './luker-lab.mjs';

const { browser, page, boot, current } = await testSession();
const win = page.locator('#ce-unsaved-emergency');
const ops = page.locator('#ce-unified-console');
const panel = page.locator('#ce-settings-panel[open]');
const action = name => win.locator('[data-emg-act="' + name + '"]');
const ack = win.locator('[data-emg-ack]');
const verify = action('safe-refresh');
const observed = [];
try {
  await boot();
  await bind(page,packText(),480);
  await waitIdle(page);
  await page.evaluate(()=>CanonEngine.engine.setEnabled(false));
  await waitIdle(page);
  const original = await current(page);
  assert.equal(original.state,'ok');
  page.setDefaultTimeout(8500);
  await mock('/control',{clearLogs:true});
  page.on('request', r=>{
    const path=new URL(r.url()).pathname;
    if(writes.test(path) || path==='/api/files/upload' && r.postDataJSON().name.includes('emergency')) observed.push(path);
  });
  await page.evaluate(()=>{
    const E=CanonEngine.engine;
    E.campaign().recoveryState={status:'unsaved',op:'normal',reason:'暂停时未保存'};
    document.querySelector('#send_textarea').value='暂停期间的草稿';
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
      async writeText(s) {
        if(window.failCopy) throw Error('permission denied');
        window.testCopy=s;
      },
    }});
    document.execCommand=()=>false;
    window.dispatchEvent(new Event('online'));
  });
  await page.locator('#canon-engine-top-button').click();
  if(await page.locator('#ce-hub[open]').count()) await page.locator('#ce-hub [data-act="open-unified-console"]').click();
  assert.match(await ops.locator('[data-ucon-rescue]').innerText(),/本局已暂停/);
  await ops.locator('[data-ucon-tab=settings]:visible').click();
  const details = ops.locator('[data-ucon-fold=advSettings]');
  if(!await details.evaluate(e=>e.open)) await details.locator('summary').click();
  await ops.locator('[data-ucon-act=open-legacy-settings]').click();
  const oldEntry=panel.locator('[data-unsaved-guard] [data-act=emergency-export]');
  await oldEntry.click();
  await win.waitFor();
  assert.equal(await panel.count(),0);
  await action('copy').click();
  await ack.check();
  assert.ok((await page.evaluate(()=>window.testCopy)).includes('暂停期间的草稿'));
  assert.ok(await verify.isEnabled());
  await page.evaluate(()=>{window.failCopy=true;});
  await action('copy').click();
  assert.ok(await verify.isDisabled());
  assert.ok(await ack.isHidden());
  assert.ok((await win.locator('[data-emg-feedback] textarea').inputValue()).includes('暂停期间的草稿'));
  await page.keyboard.press('Escape');
  await oldEntry.waitFor();
  assert.ok(await oldEntry.evaluate(b=>document.activeElement===b));
  console.log('PASS paused alert, classic settings entry and exact return, clipboard success and failure re-lock');
  await oldEntry.click();
  await page.evaluate(()=>{
    window.showSaveFilePicker=async()=>new Promise(resolve=>{window.finishPicker=()=>{
      let text;
      resolve({createWritable:async()=>({write:async v=>{text=v;},close:async()=>{}}),getFile:async()=>({text:async()=>text})});
    };});
  });
  await action('export').click();
  await page.waitForFunction(()=>typeof window.finishPicker==='function');
  await win.locator('[data-close]').click();
  await oldEntry.click();
  await page.evaluate(()=>window.finishPicker());
  await sleep(200);
  assert.ok(await verify.isDisabled());
  assert.ok(await ack.isHidden());
  assert.equal(await win.locator('[data-emg-feedback]').textContent(),'');
  assert.equal(await page.evaluate(()=>CanonEngine.engine.campaign().enabled),false);
  assert.equal((await current(page)).state,'unsaved');
  assert.equal((await current(page)).name,original.name);
  assert.deepEqual(observed,[]);
  assert.equal((await logs()).length,0);
  console.log('PASS paused, delayed file picker completion cannot authorize another dialog, zero chat writes or generation');
} catch(e) {
  if(process.env.LAB) await page.screenshot({path:process.env.LAB+'/paused-failure.png'}).catch(()=>{});
  throw e;
} finally { await browser.close(); }
