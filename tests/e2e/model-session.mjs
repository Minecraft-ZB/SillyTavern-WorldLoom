// Shared browser controls for the optional task groups. Enforced by luker-lab.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { launch, mock, sleep } from './lib.mjs';
import { testSession, writes } from './luker-lab.mjs';
export async function modelSession(){
  const mobile = !process.env.BENCH_PC, mode = mobile ? 'phone' : 'desktop';
  const { browser, page, boot, current, open } = await testSession(async () => {
    const { browser } = await launch();
    const context = await browser.newContext(mobile
      ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
      : { viewport: { width: 1366, height: 888 } });
    const page = await context.newPage();
    page.setDefaultNavigationTimeout(80000);
    page.on('dialog', d => d.accept());
    return { browser, context, page };
  });
  const errors = [], saved = [];
  page.on('pageerror', e => { console.error('page error',e.stack?.slice(0,480)); errors.push(e.message.slice(0,200)); });
  page.on('response', r=>{ if(r.status()>=500) console.error('host error',new URL(r.url()).pathname,r.status()); });
  page.on('request', req => { if (writes.test(new URL(req.url()).pathname)) saved.push(req.url()); });
  const tap = link => mobile ? link.tap() : link.click();
  const box = id => page.locator('#ce-' + id);
  const root = box('unified-console');
  const aim = key => root.locator('[data-ucon-act="'+key+'"]').first();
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
  const fit=async selector=>{
    if(!mobile)return;
    for(const [width,height] of [[320,568],[780,352],[390,844]]){
      await page.setViewportSize({width,height});
      await sleep(140);
      const bounds=await selector.evaluate(el=>{
        const rect=el.getBoundingClientRect();
        return [rect.left,rect.right-innerWidth,el.scrollWidth-el.clientWidth];
      });
      assert.ok(bounds[0]>=-2 && bounds[1]<=2 && bounds[2]<=2,JSON.stringify({width,bounds}));
    }
  };

  const trial=root.locator('[data-ucon-global-set="taskToolPilot"]');
  const close=async()=>{if(await root.isVisible())await tap(aim('close'));};
  const enter=async()=>{await menu();await tab('settings');await trial.waitFor();};
  const state=()=>page.evaluate(()=>CanonEngine.host.model.taskToolPilot());
  const dispatch=async(task='discover',tag='lab',timeout=0)=>page.evaluate(async({task,tag,timeout})=>{
    const controller=new AbortController();
    const timer=timeout&&setTimeout(()=>controller.abort(),timeout);
    try{
      const result=await CanonEngine.host.model.runTask(task,[
        {role:'system',content:'[CANON_ENGINE_TASK:'+task+'] Return strict JSON matching SHAPE.'},
        {role:'user',content:JSON.stringify({tag})}
      ],{signal:controller.signal,maxTokens:1024});
      return {result};
    }catch(e){return {error:e.message};}finally{if(timer)clearTimeout(timer);}
  },{task,tag,timeout});
  const traces=[];
  page.on('request',req=>{
    if(!req.url().includes('/api/backends/chat-completions/generate'))return;
    const b=req.postDataJSON();
    const first=JSON.stringify(b.messages);
    traces.push({tools:b.tools?.map(t=>t.function.name)??[],guided:first.includes('[TOOL SUBMISSION]'),
      preset:first.includes('CALM_LAB'),task:first.match(/\[CANON_ENGINE_TASK:(\w+)\]/)?.[1]});
  });
  const skip=()=>traces.splice(0);
  const names=()=>traces.map(t=>t.tools.join(','));
  const setup=async(taskRules=[])=>{skip();await mock('/control',{taskRules,clearLogs:true});};

  const ok=(msg,finish_reason='stop')=>({choices:[{message:{role:'assistant',...msg},finish_reason}]});
  return { browser, page, boot, current, open, root, tab, tap, shot, menu, fit, trial, close, enter, state, dispatch, traces, names, setup, ok, mode, saved, errors };
}
