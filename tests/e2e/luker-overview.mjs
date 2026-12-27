import assert from 'node:assert/strict';
import { launch, dismissLukerOnboarding, newChat, waitIdle, logs, mock, sleep, ST_URL, packText, bind } from './lib.mjs';
import { ready } from './luker-lab.mjs';

const { browser } = await launch();
const mobile = !process.env.BENCH_PC;
const context = await browser.newContext(mobile ? {viewport:{width:390,height:844},isMobile:true,hasTouch:true} : {viewport:{width:1400,height:1000}});
const page = await context.newPage();
page.on('dialog', d=>d.accept());
page.on('pageerror', e=>console.log('pageerror',e.message.slice(0,160)));
try {
  await context.addInitScript(() => { globalThis.__canonNoInstallCheck=true; for (const key of ['visible','collapsed','compact']) localStorage.setItem('canon.overview.'+key,'1'); });
  await context.route('**/*', r => r.request().url().startsWith(ST_URL + '/') ? r.continue() : r.abort());
  // Enable the real overview using a synthetic account namespace, without a memory database.
  await context.route('**/dist/checkpoint.local.json*',r=>r.fulfill({json:{universal:true,version:2}}));
  await context.route('**/api/plugins/canon-memory/capabilities*',r=>r.fulfill({json:{version:2,namespace:'a'.repeat(64)}}));
  await page.goto(ST_URL, {waitUntil:'domcontentloaded'});
  await ready(page);
  await mock('/reset',{});
  await newChat(page);
  await dismissLukerOnboarding(page);
  const pack=JSON.parse(packText());
  for (let i=0;i<150;i++) pack.entities.push({...pack.entities.find(e=>e.id==='mira'),aspects:{...pack.entities.find(e=>e.id==='mira').aspects,abilities:undefined},id:'lab_'+i,name:'测试船员'+i,aliases:[]});
  await bind(page, JSON.stringify(pack),480);
  await waitIdle(page);
  await mock('/control',{clearLogs:true});
  console.log('fixture',await page.evaluate(()=>{
    const E=CanonEngine.engine, H=CanonEngine.host, c=SillyTavern.getContext(), camp=E.campaign();
    const it=E.current.replay.applied.at(-1).interp;
    it.present=['mira','lab_1','lab_2'];
    it.mindPlans=it.present.map(entityId=>({entityId,innerVoice:'船已经靠岸，她看向窗外。'.repeat(24),wants:'前往甲板',move:'打开舱门',next:'整理笔记'}));
    E.lastTurnMindPlans=null;
    for(let i=1;i<400;i++)c.chat.push({name:'LAB',is_user:i%2===1,is_system:false,mes:'合成消息第'+i+'条。'+'锚地上停着一艘船，远处的天空亮了。'.repeat(200),extra:{}});
    const costs=window.costs={};
    for (const [obj,k] of [[E,'entitySnapshotAt'],[E,'pack'],[E,'mindPlanFor'],[E,'nextDock'],[H,'cardBridge'],[H,'readTranscript']]) {
      const fn=obj[k]; if (!fn) continue;
      obj[k]=function(...args){const t=performance.now();try{return fn.apply(this,args);}finally{const cost=costs[k]??={n:0,ms:0};cost.n++;cost.ms+=performance.now()-t;}};
    }
    return [innerWidth,c.chat.length,camp.manifest.length,it.role,document.querySelector('#ce-overview')?.dataset.mode];
  }));
  const cdp=await context.newCDPSession(page);
  if (mobile) await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
  if(process.env.COSTS){await cdp.send('Profiler.enable');await cdp.send('Profiler.start');}
  const results=await page.evaluate(async legacy=>{
    const root=document.querySelector('#ce-overview'),report={};
    const frame=()=>new Promise(r=>requestAnimationFrame(r));
    const step=async (name,sel)=>{
      const node=root.querySelector(sel);
      if(!node||!node.getClientRects().length)throw Error(sel+' missing '+root.innerText.slice(0,180));
      await frame();
      const a=performance.now();node.click();const sync=performance.now()-a;
      await frame();await frame();
      (report[name]??=[]).push([Math.round(sync),Math.round(performance.now()-a)]);
    };
    for(let j=0;j<5;j++){
      await step('open','[data-open]');
      await step('cast','[data-cast-id="mira"]');
      if (root.querySelector('[data-peek-inner-voice]')) throw Error('隐私内容提前渲染');
      const drawer = root.querySelector('.co-peek-body');
      await step('reveal','[data-peek-reveal]');
      if (!legacy && drawer!==root.querySelector('.co-peek-body')) throw Error('角色滚动容器被整体替换');
      if(!root.querySelector('[data-peek-inner-voice]')) throw Error('揭示失败');
      if(j===4)break;
      await step('hide','[data-peek-hide-thoughts]');
      await step('close','[data-peek-close]');
      await step('fold','[data-hide]');
    }
    return {report,costs:window.costs};
  },!!process.env.BENCH_LEGACY);
  console.log(JSON.stringify(results));
  console.log('scroll',await page.locator('#ce-overview .co-peek-body').evaluate(e=>[e.scrollHeight,e.clientHeight,e.scrollTop]));
  const body=page.locator('#ce-overview .co-peek-body');
  await body.evaluate(e=>e.scrollTop=0);
  if (mobile) {
    const box=await body.boundingBox();
    const swipe = async (direction) => {
      const fire = (type, dy) => cdp.send('Input.dispatchTouchEvent', {
        type, touchPoints: type === 'touchEnd' ? [] : [{
          x: box.x + box.width / 2, y: box.y + box.height * (direction > 0 ? .84 : .16) - direction * dy,
        }],
      });
      await page.evaluate(() => {
        window.samples = [];
        window.sampling = true;
        requestAnimationFrame(function tick(t) { samples.push(t); if (window.sampling) requestAnimationFrame(tick); });
      });
      await fire('touchStart', 0);
      for (let j = 1; j <= 20; j++) await fire('touchMove', j * 12);
      await fire('touchEnd', 0);
      await sleep(350);
      const stats = await body.evaluate(e => {
        window.sampling = false;
        return {scroll:e.scrollTop, frames:samples.length, slow:samples.filter((t,i) => t-samples[i-1] > 40).length};
      });
      console.log('swipe', direction, stats);
      return stats.scroll;
    };
    const down = await swipe(1);
    assert.ok(down > 50);
    assert.ok(await swipe(-1) < down - 50);
    assert.ok(await swipe(1) > 50);
    const tap = sel => page.locator('#ce-overview ' + sel).first().tap({timeout:5000});
    await page.evaluate(() => {
      const root = document.querySelector('#ce-overview');
      window.tapMs = [];
      let started;
      root.addEventListener('touchend', () => { started = performance.now(); }, {capture:true, passive:true});
      root.addEventListener('touchend', () => window.tapMs.push(Math.round(performance.now()-started)), {passive:true});
    });
    await tap('[data-peek-close]');
    await page.locator('#ce-overview:not([data-peek-open])').waitFor({timeout:3000});
    await tap('[data-hide]');
    await tap('[data-open]');
    await tap('[data-cast-id="lab_1"]');
    assert.equal(await page.locator('#ce-overview [data-peek-name]').innerText(), '测试船员1');
    assert.equal(await page.locator('#ce-overview [data-peek-inner-voice]').count(), 0);
    await tap('[data-peek-reveal]');
    assert.ok(await page.locator('#ce-overview [data-peek-inner-voice]').isVisible());
    const tapMs=await page.evaluate(()=>window.tapMs);
    assert.equal(tapMs.length,5);
    console.log('Touch handlers ms: close/fold/open/cast/reveal',JSON.stringify(tapMs));
    console.log('PASS touch open, switch character, reveal and scroll');
  } else {
    console.log('PASS desktop overview');
  }
  if(!process.env.BENCH_LEGACY) {
    assert.equal(results.costs.mindPlanFor.n,5);
    assert.equal(results.costs.entitySnapshotAt.n,5);
  }
  // A touch tap should not change keyboard focus. A hardware keyboard should still navigate and restore it.
  if(mobile)assert.equal(await page.locator('#ce-overview [data-peek-hide-thoughts]:focus').count(),0);
  await page.locator('#ce-overview [data-peek-close]').press('Enter');
  await page.locator('#ce-overview [data-hide]:focus').waitFor({timeout:3000});
  await page.locator('#ce-overview [data-hide]').press('Enter');
  await page.locator('#ce-overview [data-open]:focus').waitFor({timeout:3000});
  await page.keyboard.press('Enter');
  await page.locator('#ce-overview [data-hide]:focus').waitFor({timeout:3000});
  console.log('PASS overview keyboard focus');
  if(process.env.COSTS){
    const {profile}=await cdp.send('Profiler.stop');
    console.log(profile.nodes.sort((a,b)=>b.hitCount-a.hitCount).slice(0,22).map(n=>[n.hitCount,n.callFrame.functionName,n.callFrame.url.split('/').pop().slice(0,40),n.callFrame.lineNumber]));
  }
  assert.equal((await logs()).length,0);
} finally { await browser.close(); }
