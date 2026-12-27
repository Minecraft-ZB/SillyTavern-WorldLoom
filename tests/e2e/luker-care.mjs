// Only the stock disposable account served via luker-lab. No external models or player folders.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { launch, waitIdle, mock, logs, packText, bind, sleep } from './lib.mjs';
import { testSession, writes } from './luker-lab.mjs';

const mobile = !process.env.BENCH_PC, mode = mobile ? 'phone' : 'desktop';
const { browser, page, boot, current, context, open } = await testSession(async () => {
  const { browser } = await launch();
  const context = await browser.newContext(mobile
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
    : { viewport: { width: 1366, height: 888 } });
  const page = await context.newPage();
  page.setDefaultNavigationTimeout(80000);
  page.on('dialog', d => d.accept());
  return { browser, context, page };
});
const marker = '未来秘密Loom3721';
const data = JSON.parse(packText());
data.title = marker + '资料';
data.events.at(-1).title = marker + '未发生事件';
data.predicates.push({id:'location',description:'where',value_type:'entity_ref'});
const raw = JSON.stringify(data);
const alt = JSON.stringify({...data,pack_version:'1.0.1',description:marker+'同名不同内容'});
const errors = [], saved = [];
page.on('pageerror', e => { console.error('page error',e.stack?.slice(0,480)); errors.push(e.message.slice(0,200)); });
page.on('response', r=>{ if(r.status()>=500) console.error('host error',new URL(r.url()).pathname,r.status()); });
page.on('request', req => { if (writes.test(new URL(req.url()).pathname)) saved.push(req.url()); });
const tap = link => mobile ? link.tap() : link.click();
const box = id => page.locator('#ce-' + id);
const root = box('unified-console');
const aim = key => root.locator('[data-ucon-act="'+key+'"]').first();
const fold = root.locator('[data-ucon-fold="saveMaint"]');
const item = key => fold.locator('[data-ucon-act="'+key+'"]');
const tab = name => tap(root.locator('[data-ucon-tab="'+name+'"]:visible').first());
const shot = async label => {
  if (process.env.LAB) await page.screenshot({path:join(process.env.LAB,mode+'-'+label+'.png')});
};
const menu = async () => {
  if (!await root.isVisible()) {
    if (await page.locator('#canon-engine-top-button').isVisible()) await tap(page.locator('#canon-engine-top-button'));
    else { await tap(page.locator('#extensionsMenuButton')); await tap(page.locator('#ce-wand-menu-item')); }
    if (await page.locator('#ce-hub[open]').count()) await tap(page.locator('#ce-hub [data-act="open-unified-console"]'));
  }
  await tab('play');
};
const opened = () => fold.evaluate(d=>d.open);
const maintain = async () => {
  await menu();
  if (!await opened()) await tap(fold.locator('summary'));
};
const noLeak = async where => {
  const hits = await page.evaluate(token=>[...document.querySelectorAll(
    '#ce-unified-console,#canon-engine-status,#ce-hub,#canon-engine-settings,#ce-settings-panel,.canon-modal-backdrop,#canon-inspector,#canon-report,#ce-workshop,#canon-graph-panel'
  )].flatMap(el=>{
    const i=el.outerHTML.indexOf(token);
    return i<0?[]:[el.id + ' ' + el.outerHTML.slice(Math.max(i-55,0),i+70)];
  }),marker);
  assert.deepEqual(hits,[],where+' '+JSON.stringify(hits));
};
const close = async dialog => {
  await tap(dialog.locator('[data-close]').last());
  await dialog.waitFor({state:'detached'});
};
const download = async btn => {
  const [file]=await Promise.all([page.waitForEvent('download'),tap(btn)]);
  const json = await readFile(await file.path(),'utf8');
  assert.ok(json.includes(marker));
  return json;
};
const file = (raw,name=marker+'.json') => ({name,mimeType:'application/json',buffer:Buffer.from(raw)});
const state = () => page.evaluate(()=>{
  const c=CanonEngine.engine.campaign();
  return c && {rev:c.revision,paused:!c.enabled,pack:c.packHash,blind:!c.uiPreferences.spoilers,manual:JSON.stringify(c.manualRecords)};
});
const confirmState = async (k,v) => {
  await waitIdle(page);
  assert.equal((await state())[k],v);
};
const fit = async (dlg,label) => {
  const sizes = await dlg.evaluate(d=>{
    const el = d.querySelector('.canon-modal')||d.querySelector('.ce-ucon-body');
    const rect=el.getBoundingClientRect();
    return [el.scrollWidth-el.clientWidth, rect.left,innerWidth-rect.right,rect.top,innerHeight-rect.bottom];
  });
  assert.ok(sizes[0]<=2 && sizes.slice(1).every(n=>n>=-2), label+' '+sizes);
};
const rescue = box('rescue-wizard'), apply = rescue.locator('[data-rescue-act="apply"]');
const select = value => tap(rescue.locator('input[value="'+value+'"]'));
const input = rescue.locator('[data-rescue-pack-input]');
const pick = async (kind,text) => {
  const [chooser]=await Promise.all([page.waitForEvent('filechooser'),tap(item(kind))]);
  await chooser.setFiles(file(text));
};
const assertNoEffects = async (saves, label) => {
  assert.equal(saved.length,saves,label+' writes');
  assert.equal((await logs()).length,0,label+' model');
};
try {
  // Exercise the browser download path (no native OS file picker in Playwright).
  await page.addInitScript(()=>{ window.showSaveFilePicker=undefined; });
  await boot();
  page.setDefaultTimeout(10000);
  await bind(page,raw,480);
  await waitIdle(page);
  assert.equal(await page.evaluate(()=>CanonEngine.engine.correctByHand([
    {entityId:'mira',predicate:'location',text:'harbor'},
  ])),'recorded');
  await waitIdle(page);
  const original=await state();
  assert.ok(original.blind && original.manual.length>2);
  await mock('/control',{clearLogs:true});
  const base=saved.length;
  await menu();
  assert.equal(await opened(),false);
  for (const t of ['play','world','ops','settings']) { await tab(t); await noLeak(t); }
  await tab('play');
  await shot('blind');
  await tab('settings');
  await tap(root.locator('[data-ucon-fold="advSettings"] summary').first());
  await tap(aim('open-legacy-settings'));
  const old=box('settings-panel');
  await old.waitFor();
  await noLeak('old panel');
  const oldExport=old.locator('[data-act="export"]').first();
  if (!await oldExport.isVisible()) {
    const details=oldExport.locator('xpath=ancestor::details[1]');
    await tap(details.locator('summary').first());
  }
  await tap(oldExport);
  await close(box('export-backup'));
  await old.waitFor();
  await tap(old.locator('[data-sp-act="close"]'));
  await menu();
  await tap(aim('inspect'));
  const inspect=page.locator('#canon-inspector');
  await inspect.waitFor();
  await inspect.locator('.ci-filter').fill('3721');
  await noLeak('inspector search');
  await tap(inspect.locator('.ci-x'));
  await assertNoEffects(base,'all tabs');
  await menu();
  await tap(aim('toggle-spoilers'));
  await confirmState('blind',false);
  assert.ok((await root.innerHTML()).includes(marker),'positive control');
  const rich = await page.evaluate(()=>CanonEngine.engine.exportBackupBundle().json);
  assert.ok(JSON.parse(rich).campaign.uiPreferences.spoilers);
  await tap(aim('inspect'));
  await inspect.waitFor();
  await inspect.locator('.ci-filter').fill(marker);
  await tap(inspect.locator('[data-act="spoilers"]'));
  await confirmState('blind',true);
  assert.equal(await inspect.locator('.ci-filter').inputValue(),'');
  await noLeak('previous search in inspector');
  await tap(inspect.locator('.ci-x'));
  await menu();
  await noLeak('back to blind');
  console.log('PASS',mode,'blind tabs, search, full control and back, including collapsed drawer');
  await maintain();
  const before=saved.length;
  await tap(item('export'));
  const exp=box('export-backup');
  await exp.waitFor();
  await fit(exp,'export');
  await noLeak('export');
  assert.equal(await exp.locator('[data-exp-ack-wrap]').isVisible(),false);
  const backup=await download(exp.locator('[data-exp-act="download"]'));
  assert.equal(JSON.stringify(JSON.parse(backup).campaign.manualRecords),original.manual);
  await close(exp);
  await root.waitFor();
  assert.ok(await item('export').evaluate(e=>document.activeElement===e));
  await pick('import',rich);
  const imp=box('import-preview');
  await imp.waitFor();
  await fit(imp,'import');
  if (mobile) {
    for (const [width,height] of [[320,568],[360,660],[780,352],[390,275],[390,844]]) {
      await page.setViewportSize({width,height});
      await sleep(100);
      await fit(imp,'preview '+width);
      for (const button of ['[data-close]','[data-modal-x]']) {
        const b = imp.locator(button);
        await b.scrollIntoViewIfNeeded();
        const rect=await b.boundingBox();
        assert.ok(rect.y >= -1 && rect.y+rect.height <= height+1, 'exit reachable '+width);
      }
    }
    console.log('PASS phone 320 / 360 / 390 / landscape / reduced viewport exit and return');
  }
  await noLeak('import');
  assert.match(await imp.innerText(),/⑥/);
  await shot('import');
  await close(imp);
  await root.waitFor();
  await assertNoEffects(before,'cancel import');
  await tap(item('rebuild'));
  const confirm=page.locator('.ce-confirm-dialog[open]');
  await confirm.waitFor();
  assert.match(await confirm.innerText(),/费用/);
  await tap(confirm.locator('.ce-confirm-cancel'));
  await assertNoEffects(before,'cancel rebuild');
  console.log('PASS',mode,'download kept contents, return focus, six checks, cancelled import and rebuild');
  await maintain();
  await tap(item('toggle'));
  await confirmState('paused',true);
  await menu();
  assert.ok(await opened());
  assert.ok(await item('rebuild').isDisabled());
  await item('export').scrollIntoViewIfNeeded();
  await shot('paused');
  const paused=saved.length;
  // Fault injection at the disposable host's pack-read boundary. UI, cache invalidation,
  // replay, file checks, confirmations, actual writes and readback all use the real extension.
  const failPack = async status => page.evaluate(async ({status,marker})=>{
    const store = CanonEngine.host.packStore;
    if (!store) throw Error('packStore missing');
    if (status === 'ok') { store.inspect=window.__labInspect; delete window.__labInspect; }
    else {
      window.__labInspect ??= store.inspect;
      store.inspect=async()=>({status,transient:status==='auth_expired',text:null,detail:marker});
    }
    return (await CanonEngine.engine.recheckPackStatus()).status;
  },{status,marker});
  assert.equal(await failPack('auth_expired'),'auth_expired');
  assert.ok(await opened());
  await noLeak('auth error');
  assert.match(await root.innerText(),/重新登录/);
  for (const k of ['update','unbind','rescue-wizard','rebuild']) assert.ok(await item(k).isDisabled(),k);
  assert.ok(await item('export').isEnabled());
  await tap(item('toggle'));
  const unavailable = box('resume-preview');
  await unavailable.waitFor();
  await noLeak('resume error');
  assert.ok(await unavailable.locator('.canon-resume-confirm').isDisabled());
  await close(unavailable);
  await root.waitFor();
  assert.equal(await failPack('file_not_found'),'file_not_found');
  assert.ok(await item('rescue-wizard').isEnabled());
  await tap(item('export'));
  await exp.waitFor();
  assert.match(await exp.innerText(),/抢救包/);
  await close(exp);
  await root.waitFor();
  assert.equal(await failPack('hash_mismatch'),'hash_mismatch');
  await noLeak('hash mismatch');
  assert.match(await root.innerText(),/同名/);
  await shot('wrong-pack');
  assert.equal(await failPack('ok'),'ok');
  await assertNoEffects(paused,'failed probes');
  console.log('PASS',mode,'simulated login loss / missing file / wrong content, disabled resume, fallback backup and reconnect');
  await tap(item('toggle'));
  const resume=box('resume-preview');
  await resume.waitFor();
  await noLeak('resume');
  await close(resume);
  await root.waitFor();
  await assertNoEffects(paused,'preview resume');
  // Change the file after the preview, without emitting an engine/UI event.
  await tap(item('toggle'));
  await resume.waitFor();
  await page.evaluate(()=>{
    const store = CanonEngine.host.packStore;
    window.__labInspect=store.inspect;
    store.inspect=async()=>({status:'file_not_found',transient:false,text:null});
  });
  await tap(resume.locator('.canon-resume-confirm'));
  await resume.getByText(/恢复预览已失效/).waitFor();
  assert.ok(await resume.locator('.canon-resume-confirm').isDisabled());
  await close(resume);
  await root.waitFor();
  assert.ok((await state()).paused);
  await assertNoEffects(paused,'file removed between preview and apply');
  await page.evaluate(()=>{CanonEngine.host.packStore.inspect=window.__labInspect;delete window.__labInspect;});
  await tap(item('recheck-pack'));
  await waitIdle(page);
  console.log('PASS',mode,'removed file after preview blocked with zero writes, rechecked on return');
  await tap(item('toggle'));
  await tap(resume.locator('.canon-resume-confirm'));
  await resume.waitFor({state:'detached'});
  await confirmState('paused',false);
  console.log('PASS',mode,'pause, rebuild disabled, resume cancel and confirm');
  await maintain();
  await tap(item('rescue-wizard'));
  await rescue.waitFor();
  const preRescue=saved.length;
  await input.setInputFiles(file(alt));
  await rescue.locator('[data-rescue-preview] .err').waitFor();
  await select('replacement_pack');
  await rescue.locator('[data-rescue-preview]').filter({hasText:'只读恢复预览'}).waitFor();
  await noLeak('replacement');
  await select('chat_only');
  assert.ok(await apply.isDisabled());
  const backupFirst=rescue.locator('[data-rescue-act="export-first"]');
  const savedRescue=await download(backupFirst);
  assert.equal(JSON.parse(savedRescue).format,'canon-engine-rescue-backup');
  assert.ok(await apply.isDisabled());
  await tap(rescue.locator('[data-rescue-dl-ack]'));
  assert.ok(await apply.isEnabled());
  await select('same_pack');
  assert.ok(await apply.isDisabled());
  await input.setInputFiles(file(raw));
  await rescue.locator('[data-rescue-act="apply"]:enabled').waitFor();
  await noLeak('same pack');
  await fit(rescue,'rescue');
  await shot('rescue');
  await close(rescue);
  await root.waitFor();
  await assertNoEffects(preRescue,'rescue previews');
  console.log('PASS',mode,'same-name mismatch, replacement, chat only, original, download acknowledgement');
  await pick('import',savedRescue);
  await rescue.waitFor();
  await select('chat_only');
  assert.ok(await apply.isDisabled());
  assert.ok(await rescue.locator('[data-rescue-step1]').isVisible());
  await close(rescue);
  await root.waitFor();
  await pick('update',alt);
  const update=box('update-pack');
  await update.locator('.canon-exp').waitFor();
  await noLeak('update');
  await download(update.locator('.canon-exp'));
  assert.ok(await update.locator('.canon-apply').isDisabled());
  await tap(update.locator('[data-upd-dl-ack]'));
  await tap(update.locator('.canon-apply'));
  await update.waitFor({state:'detached'});
  await waitIdle(page);
  assert.notEqual((await state()).pack,original.pack);
  await maintain();
  await tap(item('rollback-upgrade'));
  const rollback=box('rollback-upgrade');
  await rollback.waitFor();
  await noLeak('rollback');
  if (await rollback.locator('[data-rb-discard-ack]').count()) await tap(rollback.locator('[data-rb-discard-ack]'));
  await tap(rollback.locator('[data-rb-confirm]'));
  await rollback.waitFor({state:'detached'});
  await confirmState('pack',original.pack);
  await confirmState('manual',original.manual);
  await confirmState('blind',true);
  console.log('PASS',mode,'backed up, updated, rolled back, preserved manual record');
  await maintain();
  await pick('import',rich);
  await imp.waitFor();
  await tap(imp.locator('[value="restore_original"]'));
  await tap(imp.locator('[data-imp-act="confirm"]'));
  await imp.waitFor({state:'detached'});
  await confirmState('blind',true);
  await confirmState('manual',original.manual);
  await noLeak('restored');
  const fileState = await current(page);
  assert.ok(fileState.canWrite);
  assert.equal(await page.evaluate(()=>CanonEngine.lock.observe(CanonEngine.host.writerKey())),'here');
  const other = await context.newPage();
  await open(other,fileState.name);
  assert.equal((await current(other)).canWrite,false);
  assert.equal(await other.evaluate(()=>CanonEngine.engine.campaign().uiPreferences.spoilers),false);
  assert.equal(await other.evaluate(()=>JSON.stringify(CanonEngine.engine.campaign().manualRecords)),original.manual);
  await other.close();
  await page.bringToFront();
  await maintain();
  await tap(item('toggle'));
  await confirmState('paused',true);
  assert.ok((await current(page)).canWrite);
  console.log('PASS',mode,'same chat after import, second tab read-only, manual record persisted, first tab can still save');
  await maintain();
  await tap(item('unbind'));
  await tap(confirm.locator('.ce-confirm-cancel'));
  assert.ok((await current(page)).bound);
  await maintain();
  await tap(item('unbind'));
  await tap(confirm.locator('.ce-confirm-ok'));
  await page.waitForFunction(()=>!CanonEngine.engine.campaign());
  await waitIdle(page);
  assert.ok(!(await current(page)).bound);
  assert.ok((await current(page)).canWrite,'same chat file remains writable after unbind');
  await maintainUnbound();
  async function maintainUnbound() {
    await menu();
    const [again]=await Promise.all([page.waitForEvent('filechooser'),tap(aim('import'))]);
    await again.setFiles(file(backup));
    await imp.waitFor();
    assert.ok(!(await imp.innerHTML()).includes(marker));
    await tap(imp.locator('[data-imp-act="confirm"]'));
    await imp.waitFor({state:'detached'});
    await waitIdle(page);
    assert.ok((await current(page)).bound && (await current(page)).canWrite);
    await confirmState('manual',original.manual);
  }
  for (const route of ['replacement_pack','chat_only','same_pack']) {
    await maintain();
    await tap(item('rescue-wizard'));
    await rescue.waitFor();
    await select(route);
    if (route!=='chat_only') await input.setInputFiles(file(route==='same_pack'?raw:alt));
    await rescue.locator('[data-rescue-preview]').filter({hasText:'只读恢复预览'}).waitFor();
    await download(backupFirst);
    await tap(rescue.locator('[data-rescue-dl-ack]'));
    const collisions=rescue.locator('[data-rescue-collision-ack]');
    if (await apply.isDisabled() && await collisions.isVisible()) await tap(collisions);
    await tap(apply);
    await rescue.waitFor({state:'detached'});
    await confirmState('blind',true);
    assert.equal((await state()).pack === original.pack,route==='same_pack');
    assert.ok((await current(page)).canWrite);
    await maintain();
    await tap(item('rollback-upgrade'));
    await rollback.waitFor();
    if (await rollback.locator('[data-rb-discard-ack]').count()) await tap(rollback.locator('[data-rb-discard-ack]'));
    await tap(rollback.locator('[data-rb-confirm]'));
    await rollback.waitFor({state:'detached'});
    await confirmState('pack',original.pack);
    await confirmState('manual',original.manual);
    await confirmState('blind',true);
    console.log('PASS',mode,route,'applied and reverted, manual correction recovered');
  }
  assert.equal((await logs()).length,0);
  assert.deepEqual(errors,[]);
  console.log('PASS',mode,'spoiler donor restored blind, cancel then confirm unbind, zero model calls during maintenance');
} catch(e) {
  console.error('case',mode,errors,await current(page).catch(()=>null), (await page.locator('.canon-modal:visible').last().innerText({timeout:500}).catch(()=>'' )).slice(-300));
  await shot('failed').catch(()=>{});
  throw e;
} finally { await browser.close(); }
