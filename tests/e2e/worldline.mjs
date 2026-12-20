// Offline browser coverage. No host, user data or model connection required.
import { buildSync } from 'esbuild';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(process.env.PLAYWRIGHT_PATH || import.meta.url)('playwright');
const script = buildSync({ stdin: { contents: `
import { GraphPanel } from './src/core/ui/graph';
import { setLang } from './src/core/ui/i18n';
window.setLang = setLang;
const points = [
  ['信使抵达旧港','来自北方的信使带来一封密封的信。','occurred'],
  ['灯塔熄灭','守塔人没有按时点灯，远洋船队被迫在港外停泊。','diverged'],
  ['在钟楼发现线索','一张潮汐表夹在值班记录里，上面的时间被人改过。','runtime'],
  ['潮水退去，旧航道重新开放','巡逻队确认退潮时间，比原定计划提前打开了东侧闸门。','diverged'],
  ['码头上的会面','傍晚的雾散了，船长带来一份新的航线图。','runtime'],
  ['议会表决','各方仍在讨论港口的开放方案。','pending'],
];
const nodes = points.map(([title,summary,status],i) => ({
  title,summary:i===3?'议会要求巡逻队等到天亮再打开闸门。':summary,account:i===3?summary:undefined,status,id:'e'+i,arc:'a',lane:status==='runtime'?'RUNTIME':'SOFT',
  refs: [{name:i%2?'信使':'船长',type:'Person',id:i%2?'p1':'p2',kind:'Actor'},
    {name:i%3?'防波堤':'码头',type:'Place',id:i%3?'l1':'l2',kind:'At'},
    ...(i<3?[{name:'守塔人',type:'Person',id:'p3',kind:'Actor'}]:[])],
  tick: i < 2 ? -1200+i*180 : i*180, when:'旧港 · 第七区', detail:['目击记录已归档。'], focused:i===5
}));
nodes.push({id:'secret',tick:1860, title:'隐藏的船队',summary:'港湾',lane:'HARD',status:'future',when:'明天'});
const data = { nodes, arcs:[{id:'a', title:'旧港纪事'}],origin:{y:2026,m:6,d:4}, nowTick:795,
 edges: [{from:'e2',to:'e3',kind:'cause'},{from:'e3',to:'e4',kind:'enables'}] };
let sp = false;
const panel = new GraphPanel(()=>({current: sp ? data : {...data,nodes:nodes.map(n=>n.id==='secret'?{...n,title:'???',summary:'',masked:true}:n)},
  pack:{...data,order:window.testOrder,nodes:nodes.filter(n=>n.lane!=='RUNTIME').map(n=>({...n,status:undefined,account:undefined}))},spoilers:sp}),v=>sp=v,
  async(action,id)=>window.actions.push([action,id]),()=>[],
  ()=>({now:[{name:'商船队',leader:'信使',members:['船长','守塔人'],status:'巡航'}],changes:[],hidden:0}),
  ()=>({people:[{name:'信使',versions:[]}],hidden:0}),
  (spoilers,scope)=>scope==='canon' ? {rows:[{a:'先代船长',b:'镇长',source:'pack',bond:'原作邻居',state:'now'}],hidden:0}
    : scope==='shared' ? {rows:[{a:'船长',b:'守塔人',source:'shared',state:'now',bond:'',shared:{count:2,recent:['昨日 · 灯塔熄灭']}}],hidden:0}
    : ({rows:[{a:'船长',b:'信使',ids:['p2','p1'],playerId:'p2',player:true,source:'panel',panel:{affinity:52,trust:80,bond:'旧识',floor:15},bond:'旧识',state:'now',ab:{sees:'可靠的同伴',address:[{term:'老朋友',use:'always'}]},ba:{sees:'对港口很熟悉。'},together:'两人共同调查了潮汐记录。'.repeat(10)}],hidden:0}));
window.preferences={};
panel.configureView({light:false},value=>Object.assign(window.preferences,value));
window.actions=[];window.panel=panel;window.data=data;panel.toggle(true);
`,resolveDir:process.cwd() },write:false,platform:'browser',bundle:true}).outputFiles[0].text;
const browser=await chromium.launch({headless:true});
const failures=[];
try {
  for (const [width,height] of [[390,844],[1366,850],[2514,1326],[320,568],[360,740],[768,1024],[844,390],[1024,768],[1280,720]]) {
    const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
    page.setDefaultTimeout(2400);
    page.on('pageerror',e=>failures.push(String(e)));
    await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#090f18;color:#eee;font-family:"Microsoft YaHei",sans-serif}</style>');
    await page.addStyleTag({path:resolve('style.css')});
    await page.addScriptTag({content:script});
    const $=s=>page.locator(s);
    const click=a=>$('[data-act="'+a+'"]').filter({visible:true}).first().click();
    const shot = async name=>{
      if(process.env.CANON_PREVIEW && [390,1366,320,844,2514].includes(width))await page.screenshot({path:resolve(process.env.CANON_PREVIEW,name+'-'+width+'.png')});
    };
    assert.ok(await $('.wo-app').isVisible());
    await click('list');
    await shot('events');
    await click('compare');
    await click('overview');
    await click('alignment-toggle');
    assert.ok(await $('.wo-double').isVisible());
    await click('map');
    const tracks=$('.cg-track .cg-svg');
    assert.equal(await tracks.count(),2);
    const aligned=async()=>{
      const boxes=await tracks.evaluateAll(ss=>ss.map(s=>[s.viewBox.baseVal.x,s.viewBox.baseVal.width,s.querySelector('.cg-now').getAttribute('x1')]));
      assert.deepEqual(boxes[0],boxes[1]);
      return boxes[0];
    };
    const initial=await aligned();
    assert.equal(await $('.cg-track[data-track=play] .cg-node[data-id="play:secret"]').count(),0);
    assert.equal(await $('.cg-track[data-track=play] .cg-edge-enables').count(),0);
    await shot('compare-plot');
    await click('in');
    assert.ok((await aligned())[1]<initial[1]);
    await click('now');
    await click('list');
    assert.equal(await $('.cg-comparison').count(),1);
    assert.equal(await $('.cg-comparison article section').count()%2,0);
    assert.equal(await $('.cg-comparison').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
    await shot('compare');
    await click('map');
    assert.equal(await tracks.count(),2);
    await $('.cg-q').fill('旧航道');
    await page.waitForTimeout(250);
    await $('.cg-node[data-id="play:e3"]').tap();
    assert.match(await $('.cg-detail').innerText(),/本局经历/);
    assert.match(await $('.cg-detail').innerText(),/提前打开/);
    assert.doesNotMatch(await $('.cg-detail').innerText(),/等到天亮/);
    assert.equal(await $('.cg-detail [data-act=force]').count(),0);
    await click('back');
    await $('.cg-node[data-id="pack:e3"]').tap();
    assert.match(await $('.cg-detail').innerText(),/原作参考/);
    assert.match(await $('.cg-detail').innerText(),/等到天亮/);
    assert.doesNotMatch(await $('.cg-detail').innerText(),/提前打开/);
    await click('back');
    await $('[data-mode=current]').click();
    await click('list');
    const bounds=async sel=>page.locator(sel).evaluateAll(xs=>xs.filter(e=>e.offsetWidth).map(e=>e.getBoundingClientRect()).every(r=>r.left>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1));
    const layout='.cg-pages button,.cg-head > button,.cg-source,.cg-bar > *, .cg-body';
    assert.ok(await bounds(layout), 'layout '+width);
    assert.equal(await $('.cg-stream').getByText('隐藏的船队').count(),0);
    const stickyCheck=async (selector,header)=>assert.ok(await $(selector).evaluate((port,sel)=>{
      const h=port.querySelector(sel),prev=port.scrollTop;
      port.style.overflowAnchor='none';port.scrollTop=0;
      const spacer=document.createElement('div');
      spacer.style.height='1600px';h.after(spacer);
      port.scrollTop+=h.getBoundingClientRect().top-port.getBoundingClientRect().top+250;
      const r=h.getBoundingClientRect(),y=port.getBoundingClientRect().top;
      const ok=port.scrollTop>0&&Math.abs(r.top-y)<=1&&h.contains(document.elementFromPoint(r.left+8,y+3));
      spacer.remove();port.scrollTop=prev;port.style.removeProperty('overflow-anchor');
      return ok;
    },header),header+' covers scrolled content '+width);
    await stickyCheck('.cg-stream','.cg-day');
    const pos=()=>$('.cg-stream').evaluate(el=>el.scrollTop);
    const row=$('.cg-event[data-index="3"]');
    await row.scrollIntoViewIfNeeded();
    const before=await pos();
    await row.tap();
    await shot('detail');
    assert.match(await $('.cg-detail h3').innerText(),/旧航道/);
    await stickyCheck('.cg-detail','.cg-detailbar');
    assert.match(await $('.cg-account').innerText(),/提前/);
    assert.match(await $('.cg-original').innerText(),/天亮/);
    await click('back');
    assert.ok(Math.abs(await pos()-before)<2,'restore scroll '+width);
    await row.tap();await $('[data-related="e4"]').click();
    assert.match(await $('.cg-detail h3').innerText(),/会面/);
    await click('back');
    await $('.cg-q').fill('不存在的事件');
    await page.waitForTimeout(250);
    await click('reset');
    await $('.cg-filters summary').click();
    await shot('filter');
    assert.ok(await bounds('.cg-filters .cg-options'),'filters '+width);
    await $('[data-scope=diverged]').click();
    assert.equal(await $('.cg-event').count(),2);
    await click('now');
    await $('.cg-date').selectOption('0');
    await click('relations');
    assert.equal(await $('.cn-node.cn-Person').count(),2);
    await $('.cn-node.cn-Person').first().tap();
    assert.match(await $('.cg-detail').innerText(),/旧识/);
    assert.match(await $('.cn-scores').innerText(),/信任\s*80/);
    if(width<=760){
      assert.equal(await $('.cn-bar').isVisible(),false);
      assert.equal((await $('.cg-detail').boundingBox()).width,width);
    }
    await click('back');
    // Since v2.0.1 (2865743), .cg-spoil stays accessible (default unchecked) on non-event tabs too.
    assert.equal(await $('.cg-spoil').count(),1);
    assert.equal(await $('.cg-spoil').isChecked(),false);
    // Verify <select> interaction inside Top Layer #canon-graph-panel while a z-index:2147483647 floater sits directly over it
    const selectHit=await $('.cn-scope').evaluate(el=>{
      const b=el.getBoundingClientRect(),ball=document.createElement('div');
      ball.id='test-select-floater';
      ball.style.cssText='position:fixed;z-index:2147483647;pointer-events:auto;width:80px;height:40px;left:'+(b.left+b.width/2-40)+'px;top:'+(b.top+b.height/2-20)+'px';
      document.body.append(ball);
      const hit=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);
      return {hitSelect:hit===el||!!hit?.closest('.cn-scope'),hitFloater:hit===ball};
    });
    assert.equal(selectHit.hitSelect,true,'elementFromPoint hits <select> inside Top Layer panel '+width);
    assert.equal(selectHit.hitFloater,false,'z-index:2147483647 floater must not block <select> '+width);
    await $('.cn-scope').selectOption('shared');
    assert.equal(await $('.cn-scope').inputValue(),'shared');
    await $('#test-select-floater').evaluate(el=>el.remove());
    await $('.cn-node.cn-Person').first().tap();
    await $('.cn-recent summary').click();
    assert.match(await $('.cn-recent').innerText(),/灯塔熄灭/);
    assert.doesNotMatch(await $('.cg-detail').innerText(),/旧识/);
    await click('back');
    await $('[data-mode=pack]').click();
    assert.ok(await $('.cn-node').filter({hasText:'镇长'}).count());
    await click('classic');
    assert.equal(await page.evaluate(()=>preferences.table),true);
    assert.match(await $('.cg-relations').innerText(),/原作邻居/);
    await $('[data-mode=current]').click();
    await $('.cn-scope').selectOption('story');
    assert.match(await $('.cg-relations').innerText(),/好感\s*52/);
    assert.doesNotMatch(await $('.cg-relations').innerText(),/原作邻居/);
    await shot('relations');
    assert.ok(await $('.cg-memberswrap').evaluate(e=>{
      const bar=document.querySelector('.cg-pager'),row=e.querySelector('tr:last-child');
      for(let i=0;i<22;i++)row.after(row.cloneNode(true));
      e.scrollTop=240;
      return e.scrollTop>0&&bar.getBoundingClientRect().bottom<=e.getBoundingClientRect().top+1;
    }),'pagination must stay outside the scrolling list '+width);
    assert.ok(await $('.cg-memberswrap').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'no horizontal table '+width);
    await click('nature');
    // A character-card floating launcher with max z-index (2147483647) added later by the host must not occlude Top Layer panel controls.
    const hitInfo=await $('.cg-members-btn').evaluate(el=>{
      const b=el.getBoundingClientRect(),ball=document.createElement('div');
      ball.id='test-floating-launcher';
      ball.style.cssText='position:fixed;z-index:2147483647;pointer-events:auto;width:52px;height:52px;left:'+(b.left+b.width/2-26)+'px;top:'+(b.top+b.height/2-26)+'px';
      document.body.append(ball);
      const cx=b.left+b.width/2,cy=b.top+b.height/2;
      const hit=document.elementFromPoint(cx,cy);
      const panel=document.getElementById('canon-graph-panel');
      return {
        popoverOpen:!!panel?.matches(':popover-open'),
        hitInsidePanel:!!(panel&&hit&&panel.contains(hit)),
        hitFloater:hit===ball||!!hit?.closest('#test-floating-launcher'),
      };
    });
    assert.equal(hitInfo.popoverOpen,true,'graph panel in Top Layer :popover-open '+width);
    assert.equal(hitInfo.hitInsidePanel,true,'elementFromPoint hits #canon-graph-panel above z-index 2147483647 floater '+width);
    assert.equal(hitInfo.hitFloater,false,'floater must not intercept hit-testing '+width);
    await click('members');
    await $('#test-floating-launcher').evaluate(el=>el.remove());
    await $('.cg-q').fill('商船');
    await page.waitForTimeout(250);
    assert.match(await $('.cg-memberswrap').innerText(),/商船队/);
    await click('list');
    await $('.cg-spoil').check();
    assert.ok(await $('.cg-event').getByText('隐藏的船队').count());
    await $('.cg-spoil').uncheck();
    await click('map');
    await shot('network');
    assert.equal(await $('.cn-node.cn-Event').count(),7);
    assert.equal(await $('.cn-node.cn-Person').count(),3);
    assert.equal(await $('.cn-node.cn-Place').count(),2);
    assert.equal(await $('.cn-node.cn-Arc').count(),1);
    assert.equal(await $('.cg-detail').isVisible(),false);
    assert.ok(await $('.canon-graph-panel').evaluate(el=>el.clientWidth===innerWidth && el.clientHeight===innerHeight),'full screen '+width);
    const node=$('.cn-node.cn-Person').first();
    const hit=await node.locator('.cn-hit').boundingBox();
    const x=hit.x+hit.width/2,y=hit.y+hit.height/2;
    const transform=await node.getAttribute('transform');
    const wires=()=>$('.cn-wire').evaluateAll(xs=>xs.map(e=>e.getAttribute('d')).join(','));
    const original=await wires();
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+16,y+12,{steps:4});
    await page.mouse.up();
    assert.notEqual(await node.getAttribute('transform'),transform);
    assert.notEqual(await wires(),original);
    assert.equal(await $('.cg-detail').isVisible(),false);
    if(width<=760){
      const moved=await node.getAttribute('transform');
      await node.tap();
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      await page.keyboard.press('Escape');
      assert.equal(await $('.cg-detail').isVisible(),false);
      assert.equal(await node.getAttribute('transform'),moved);
    }
    await click('net-focus');
    assert.equal(await $('.cn-sidebar').isVisible(),false);
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    await shot('focus');
    await $('.cn-node.cn-Person').first().tap();
    assert.ok(await $('.cg-detail').isVisible());
    await click('net-center');
    await click('net-focus');
    if(!await $('.cn-sidebar').isVisible())await click('layers');
    assert.equal(await $('[data-layer=light]').isChecked(),false);
    await $('[data-layer=light]').check();await $('[data-layer=labels]').uncheck();
    assert.deepEqual(await page.evaluate(()=>[preferences.light,preferences.labels]),[true,false]);
    await $('[data-layer=labels]').check();
    await $('[data-layer=Place]').uncheck();
    assert.equal(await $('.cn-node.cn-Place').count(),0);
    await click('all-layers');
    await click('layers');
    const box=()=>$('.cg-svg').getAttribute('viewBox');
    const b=await box();
    await click('in');assert.notEqual(await box(),b);
    await click('fit');
    await shot('map');
    await click('now');
    const c=await box(),r=await $('.cg-svg').boundingBox();
    const cdp=await page.context().newCDPSession(page);
    const point=(x,y)=>({x:r.x+x,y:r.y+y});
    const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    const gap=await $('.cg-svg').evaluate(svg=>{
      const r=svg.getBoundingClientRect();
      for(let y=10;y<r.height-5;y+=10)for(let x=75;x<r.width-5;x+=15){
        if(!document.elementFromPoint(r.x+x,r.y+y)?.closest('.cn-node')) return [x,y];
      }
    });
    await touch('touchStart',point(...gap)); await touch('touchMove',point(gap[0]-50,gap[1]+2)); await touch('touchEnd');
    assert.notEqual(await box(),c);
    const d=await box();
    await touch('touchStart',point(40,50),point(105,50));await touch('touchMove',point(20,50),point(155,50));await touch('touchEnd');
    assert.notEqual((await box()).split(' ')[2],d.split(' ')[2]);
    await click('classic');
    assert.ok(await $('.cg-node').count()>0);
    await click('compare');
    await click('map');
    assert.equal(await tracks.count(),2);
    await click('net-focus');
    assert.equal(await $('.cg-source').isVisible(),false);
    await click('net-focus');
    await $('[data-mode=current]').click();
    assert.equal(await $('.cg-svg').count(),1);
    await click('list');
    await $('[data-mode=pack]').click();
    assert.equal(await $('.cg-event').count(),5);
    assert.equal(await $('[data-act=force]').count(),0);
    await $('[data-mode=current]').click();
    assert.deepEqual(await page.evaluate(()=>window.actions),[]);
    if (width === 390 || width === 1366) {
      await page.evaluate(()=>{
        const g = window.data;
        for(let i=0;i<240;i++)g.nodes.unshift({...g.nodes[0], id:'new'+i, title:'较早的事件', tick:-3000-i});
        window.panel.refresh();
      });
      assert.ok(await $('.cg-event').count() <= 110);
      await click('earlier');
      assert.ok(await $('.cg-event').count() > 110);
      await $('.cg-date').selectOption('0');
      await click('later');
      await click('now');
      assert.ok(await $('.cg-marker').isVisible());
      await $('.cg-tools summary').click();
      assert.ok(await bounds('.cg-tools .cg-options'));
      await page.keyboard.press('Escape');
      assert.equal(await $('.cg-tools .cg-options').isVisible(),false);
      await click('map');
      await click('web');
      await click('net-next');
      assert.ok(await $('.cn-pagination button').first().isEnabled());
      await click('net-prev');
      await $('.cg-q').fill('防波堤');
      await page.waitForTimeout(250);
      assert.ok(await $('.cn-Place.cn-node').count()>0);
      await click('now');
      await click('list');
      await $('.cg-q').fill('议会表决');
      await page.waitForTimeout(250);
      await $('.cg-event').tap();
      await click('force');
      assert.deepEqual(await page.evaluate(()=>window.actions),[]);
      await click('force');
      assert.deepEqual(await page.evaluate(()=>window.actions),[['force','e5']]);
      await click('back');
      await page.evaluate(()=>{
        const g=window.data;
        // Large reference set, a far past prologue, several dozen events at once.
        for(let i=0;i<1804;i++)g.nodes.push({...g.nodes[0],id:'past'+i,status:'pending',lane:'FREE',tick:i?i*720:-1e9});
        for(let i=0;i<90;i++)g.nodes.push({...g.nodes[0],id:'active'+i,status:'runtime',lane:'RUNTIME',tick:795});
        window.panel.refresh();
      });
      await click('compare');
      await click('map');
      const start=await aligned();
      assert.ok(await $('.cg-node').count()<250);
      const upper=await tracks.first().getAttribute('viewBox');
      const lower=await tracks.last().getAttribute('viewBox');
      await tracks.last().press('ArrowDown');
      assert.notEqual(lower,await tracks.last().getAttribute('viewBox'));
      assert.equal(upper,await tracks.first().getAttribute('viewBox'));
      const pane=await tracks.last().boundingBox();
      const anchor={x:pane.x+100,y:pane.y+50};
      await touch('touchStart',anchor);
      await touch('touchMove',{...anchor,x:anchor.x-65});
      await touch('touchEnd');
      assert.notEqual((await aligned())[0],start[0]);
      await click('fit');
      assert.ok(await $('.cg-far').count()>0);
      await click('now');
      assert.equal((await aligned())[1],start[1]);
      assert.ok(await $('.cg-track[data-track=play] .cg-node').count()>0);
      assert.deepEqual(await page.evaluate(()=>window.actions),[['force','e5']]);
    }
    await click('close');
    assert.equal(await $('.canon-graph-panel').isVisible(),false);
    assert.equal(await page.evaluate(()=>typeof preferences.temporal),'boolean');
    await page.evaluate(()=>{ window.setLang('en');window.panel.toggle(true); });
    await click('list');
    assert.ok(await bounds(layout), 'English layout '+width);
    await $('.cg-filters summary').click();
    assert.ok(await bounds('.cg-filters .cg-options'),'English filters '+width);
    await click('close');
    await page.evaluate(()=>{
      window.setLang('zh');
      window.testOrder={start:5,at:9,scenes:Array.from({length:28},(_,i)=>({
        title:'序幕'+i,summary:'密约'+i+'<img src=x onerror=bad()>',source:'剧本',
      }))};
      window.panel.toggle(true);
    });
    assert.equal(await $('.cg-story-strip').count(),0);
    await click('compare');
    await click('overview');
    await click('alignment-toggle');
    assert.ok(await $('[data-track-id=order]').isVisible());
    await click('map');
    await $('.cg-story-strip').waitFor();
    if(await $('.cg-story-strip.is-collapsed').count())await $('[data-story-toggle]').click();
    assert.equal(await $('.cg-story-scene').count(),6);
    assert.match(await $('.cg-story-steps [aria-current]').textContent(),/序幕9/);
    await $('.cg-story-steps [aria-current]').click();
    assert.equal(await $('.cg-detail img').count(),0);
    assert.match(await $('.cg-detail').innerText(),/密约9/);
    await click('back');
    assert.ok(await bounds('.cg-story-strip,.cg-story-stack,.cg-body'),'ordered comparison '+width);
    await $('.cg-story-strip header button:not(.cg-story-toggle)').last().click();
    assert.match(await $('.cg-story-steps').textContent(),/序幕14/);
    await $('.cg-q').fill('密约27');
    await page.waitForTimeout(250);
    assert.equal(await $('.cg-story-scene').count(),1);
    assert.match(await $('.cg-story-steps').textContent(),/序幕27/);
    await $('.cg-q').fill('');
    await page.waitForTimeout(250);
    await shot('order');
    await click('close');
    await page.close();
    console.log('ok',width,height);
  }

  // v2.1.0 Top Layer & overlay interaction gate under position:fixed;z-index:2147483647 character-card floaters
  const topLayerScript = buildSync({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
        import { DEFAULT_SETTINGS } from './src/core';
        import { mountUi, openLeapDialog, openCausalBackfillDialog } from './src/hosts/sillytavern/ui';
        import { createInspector } from './src/core/ui/inspector';

        window.SillyTavern = {
          getContext: () => ({
            chatId: 'tl-chat',
            characters: [{ avatar: 'demo.png', name: 'Harbor' }],
            characterId: 0,
            this_chid: 0,
            chat: [{ is_user: false, mes: 'Opening scene.' }],
            extensionSettings: { canonEngine: {} },
            saveSettingsDebounced: () => {},
            ConnectionManagerRequestService: {
              getSupportedProfiles: () => [{ id: 'p1', name: 'Fast', model: 'synth' }],
            },
          }),
        };
        window.toastr = { info() {}, warning() {}, error() {}, success() {} };

        const campaign = {
          chatId: 'tl-chat',
          branchId: 'b1',
          enabled: true,
          packVersion: '1.0.0',
          packHash: 'abcdef1234',
          hardAnchorPolicy: 'causal',
          binding: { startTick: 600, originDate: { y: 2026, m: 6, d: 4 } },
          recoveryState: { status: 'ok' },
          uiPreferences: { spoilers: true, inspectorOpen: false },
          worldSettings: { overrides: [] },
          transcriptFingerprint: 'fp-tl',
        };

        const engine = {
          settings: { ...DEFAULT_SETTINGS, hardAnchorPolicy: 'causal' },
          status: { phase: 'idle', message: '', canCancel: false },
          copilot: { phase: 'idle', message: '' },
          notices: [],
          noticeSeq: 0,
          isBusy: () => false,
          campaign: () => campaign,
          packInfo: () => ({ title: '旧港纪事', version: '1.0.0' }),
          packMissing: () => false,
          packOutdated: () => false,
          stuck: () => null,
          corrections: () => [],
          pendingLeap: () => null,
          storyNow: () => 600,
          pacing: () => 'episodic',
          setPacing: async () => {},
          livingWorldMode: () => 'auto',
          setLivingWorldMode: async () => {},
          livingWorldUnreadCount: () => 0,
          livingWorldRevision: () => '0',
          nsfwMode: () => false,
          setNsfwMode: async () => {},
          hardAnchorPolicy: () => campaign.hardAnchorPolicy,
          setHardAnchorPolicy: async (p) => { campaign.hardAnchorPolicy = p; },
          setAnchorOverride: async () => true,
          previewCausalBackfill: () => ({
            policy: 'causal',
            deterministicHits: [{ eventId: 'e1', title: '港口戒严', effective: 'FREE', tier: 'severed', reasons: ['harbor.open = false'] }],
            candidateHardCount: 1,
            matchedOccurrenceCount: 2,
            batchCount: 1,
            estimatedInputTokens: 480,
            batches: [{ eventIds: ['e2'], occurrenceIds: ['o1'], estimatedInputTokens: 480 }],
          }),
          runCausalBackfill: async () => ({ deterministicCount: 1, semanticApplied: 0, semanticRejected: 0, batchesRun: 0, changedEventIds: ['e1'] }),
          erosionView: () => new Map(),
          worldView: () => ({ unchecked: [], overrides: [] }),
          namesView: () => ({ now: [], denied: [] }),
          fighting: () => 0,
          hostilityView: () => ({ threats: [], dangers: [], active: [] }),
          combatView: () => ({
            none: null,
            basis: '测试规则',
            fights: [],
            people: [],
            setting: {
              focus: {
                id: 'n1', kind: 'ability', name: '潮汐仪', gist: '潮汐仪测试', text: '潮汐仪测试', parts: [],
                knowers: null, who: ['信使'], event: '', out: [], in: [],
              },
              graph: { nodes: [{ id: 'n1', name: '潮汐仪', kind: 'ability', depth: 0 }], edges: [], morePeople: 0 },
              wide: { nodes: [{ id: 'n1', name: '潮汐仪', kind: 'ability', depth: 0 }], edges: [], morePeople: 0 },
              starts: [], byKind: [], total: 1, hidden: 0,
            },
          }),
          inspector: () => ({
            time: '2026-06-04 10:00',
            title: '旧港纪事',
            packHash: 'abcdef1234',
            revision: 3,
            branchId: 'b1',
            occurrences: [],
            facts: [],
            deviations: [],
            anchors: [],
            notices: [],
            recovery: { status: 'ok' },
            plan: null,
            integration: null,
          }),
          graphSource: () => null,
          current: { replay: { state: { clock: { lo: 600 } } } },
          integrationView: () => ({ topicBlocks: [] }),
          sourceChanged: () => {},
        };

        const host = {
          chatId: () => 'tl-chat',
          isGroup: () => false,
          getCampaign: () => campaign,
          setCampaign: () => {},
          save: async () => {},
          chat: () => [],
          readTranscript: () => [],
        };

        const settings = { ...DEFAULT_SETTINGS, taskProfileId: 'p1', uiLang: 'zh', inspectorOpen: false };
        mountUi(engine, host, () => settings, () => null);

        const inspector = createInspector({
          engine: () => engine,
          settings: () => settings,
          saveSettings: () => {},
          refreshUi: () => {},
          toast: () => {},
          tip: () => '<button type="button" class="canon-info" data-tip="检查面板提示说明">i</button>',
          lastDraftPrompt: () => null,
        });

        window.__tl = {
          openInspector: (tab) => inspector.toggle(true, tab),
          closeInspector: () => inspector.toggle(false),
          openLeap: () => openLeapDialog(),
          openBackfill: () => openCausalBackfillDialog(engine.previewCausalBackfill()),
        };
      `,
    },
    write: false,
    platform: 'browser',
    bundle: true,
  }).outputFiles[0].text;

  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width <= 768, isMobile: width <= 768 });
    page.setDefaultTimeout(3000);
    page.on('pageerror', e => failures.push('toplayer(' + width + '): ' + String(e)));
    await page.setContent(
      '<meta name="viewport" content="width=device-width,initial-scale=1">'
      + '<style>body{margin:0;background:#0d131d;color:#eee;font-family:"Microsoft YaHei",sans-serif}</style>'
      + '<form id="send_form"></form><div id="extensions_settings2"></div><div id="extensionsMenu"></div>'
      + '<div id="card-floater-blocker" style="position:fixed;inset:0;z-index:2147483647;pointer-events:auto;background:rgba(255,0,0,0.08)"></div>',
    );
    await page.addStyleTag({ path: resolve('style.css') });
    await page.addScriptTag({ content: topLayerScript });

    const hitTestInside = (selector) => page.evaluate((sel) => {
      const target = document.querySelector(sel);
      if (!target) return { exists: false };
      const r = target.getBoundingClientRect();
      const cx = Math.max(1, Math.min(window.innerWidth - 2, r.left + r.width / 2));
      const cy = Math.max(1, Math.min(window.innerHeight - 2, r.top + r.height / 2));
      const hit = document.elementFromPoint(cx, cy);
      const blocker = document.getElementById('card-floater-blocker');
      return {
        exists: true,
        width: r.width,
        height: r.height,
        inViewport: r.left >= -1 && r.top >= -1 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1,
        popoverOpen: target.matches(':popover-open'),
        hitInside: !!(hit && (target === hit || target.contains(hit))),
        hitBlocker: hit === blocker,
        hitTag: hit?.tagName || '',
        hitId: hit?.id || '',
      };
    }, selector);

    // 1. #canon-inspector in Top Layer above z-index:2147483647 blocker + <select> interaction
    await page.evaluate(() => window.__tl.openInspector('setting'));
    const inspHit = await hitTestInside('#canon-inspector .ci-x');
    assert.equal(inspHit.exists, true, 'inspector close button exists ' + width);
    assert.equal(inspHit.hitBlocker, false, 'blocker must not occlude #canon-inspector ' + width);
    const inspContainerHit = await page.evaluate(() => {
      const el = document.getElementById('canon-inspector');
      const btn = el?.querySelector('.ci-x');
      const r = btn?.getBoundingClientRect();
      const hit = r ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
      return { popoverOpen: !!el?.matches(':popover-open'), hitInInspector: !!(el && hit && el.contains(hit)) };
    });
    assert.equal(inspContainerHit.popoverOpen, true, '#canon-inspector :popover-open ' + width);
    assert.equal(inspContainerHit.hitInInspector, true, 'elementFromPoint hits inside #canon-inspector ' + width);

    // Test <select class="ci-chooser"> when narrow or <select> in settings/modal
    if (width <= 768) {
      await page.locator('#canon-inspector .ci-chooser').selectOption('facts');
      assert.equal(await page.locator('#canon-inspector .ci-chooser').inputValue(), 'facts');
      await page.locator('#canon-inspector .ci-chooser').selectOption('setting');
    }

    // 2. .ci-big-backdrop promoted above #canon-inspector & blocker
    await page.locator('#canon-inspector [data-act="cb-big"]').click();
    const bigHit = await page.evaluate(() => {
      const el = document.querySelector('.ci-big-backdrop');
      const closeBtn = el?.querySelector('[data-act="cb-big-close"]');
      const r = closeBtn?.getBoundingClientRect();
      const hit = r ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
      return {
        popoverOpen: !!el?.matches(':popover-open'),
        hitInBig: !!(el && hit && el.contains(hit)),
        hitBlocker: hit?.id === 'card-floater-blocker',
      };
    });
    assert.equal(bigHit.popoverOpen, true, '.ci-big-backdrop :popover-open ' + width);
    assert.equal(bigHit.hitInBig, true, 'elementFromPoint hits inside .ci-big-backdrop ' + width);
    assert.equal(bigHit.hitBlocker, false, 'blocker must not occlude .ci-big-backdrop ' + width);
    await page.locator('.ci-big-backdrop [data-act="cb-big-close"]').click();
    assert.equal(await page.locator('.ci-big-backdrop').count(), 0);

    // 3. .canon-tip promoted above #canon-inspector & blocker (check BOTH 1st and 2nd open!)
    const tipIcon = page.locator('#canon-inspector .canon-info').first();
    for (const attempt of [1, 2]) {
      if (width <= 768) await tipIcon.focus();
      else await tipIcon.hover();
      const tipState = await page.evaluate(() => {
        const tip = document.querySelector('.canon-tip');
        if (!tip) return { exists: false };
        const r = tip.getBoundingClientRect();
        const pe = getComputedStyle(tip).pointerEvents;
        const cx = r.left + Math.min(12, r.width / 2);
        const cy = r.top + Math.min(10, r.height / 2);
        const passThroughHit = document.elementFromPoint(cx, cy);
        tip.style.pointerEvents = 'auto';
        const stackedHit = document.elementFromPoint(cx, cy);
        tip.style.pointerEvents = '';
        return {
          exists: true,
          popoverOpen: tip.matches(':popover-open'),
          pointerEvents: pe,
          width: r.width,
          height: r.height,
          inViewport: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1,
          hitTipWhenInteractive: stackedHit === tip || !!stackedHit?.closest('.canon-tip'),
          hitBlocker: passThroughHit?.id === 'card-floater-blocker' || stackedHit?.id === 'card-floater-blocker',
        };
      });
      assert.equal(tipState.exists, true, '.canon-tip exists attempt ' + attempt + ' ' + width);
      assert.equal(tipState.popoverOpen, true, '.canon-tip :popover-open attempt ' + attempt + ' ' + width);
      assert.equal(tipState.pointerEvents, 'none', '.canon-tip stays pointer-events:none attempt ' + attempt + ' ' + width);
      assert.ok(tipState.width > 20 && tipState.height > 12, '.canon-tip measured dimensions > 0 attempt ' + attempt + ' ' + width);
      assert.equal(tipState.inViewport, true, '.canon-tip stays inside viewport attempt ' + attempt + ' ' + width);
      assert.equal(tipState.hitTipWhenInteractive, true, '.canon-tip stacks above #canon-inspector and z-index:2147483647 blocker attempt ' + attempt + ' ' + width);
      assert.equal(tipState.hitBlocker, false, 'blocker must not occlude .canon-tip attempt ' + attempt + ' ' + width);
      // Close tooltip
      if (width <= 768) await tipIcon.evaluate((el) => el.blur());
      else await page.mouse.move(4, 4);
    }
    await page.evaluate(() => window.__tl.closeInspector());

    // 4. .canon-modal-backdrop (openLeapDialog) above blocker + interactive input/close inside modal
    await page.evaluate(() => window.__tl.openLeap());
    const modalHit = await page.evaluate(() => {
      const mb = document.querySelector('.canon-modal-backdrop');
      const btn = mb?.querySelector('[data-close]') || mb?.querySelector('button');
      const r = btn?.getBoundingClientRect();
      const hit = r ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
      return {
        popoverOpen: !!mb?.matches(':popover-open'),
        hitInModal: !!(mb && hit && mb.contains(hit)),
        hitBlocker: hit?.id === 'card-floater-blocker',
        hasSelect: !!mb?.querySelector('select'),
      };
    });
    assert.equal(modalHit.popoverOpen, true, '.canon-modal-backdrop :popover-open ' + width);
    assert.equal(modalHit.hitInModal, true, 'elementFromPoint hits inside .canon-modal-backdrop ' + width);
    assert.equal(modalHit.hitBlocker, false, 'blocker must not occlude .canon-modal-backdrop ' + width);
    if (modalHit.hasSelect) {
      const sel = page.locator('.canon-modal-backdrop select').first();
      const optVal = await sel.evaluate((s) => s.options[s.options.length - 1]?.value || '');
      if (optVal) {
        await sel.selectOption(optVal);
        assert.equal(await sel.inputValue(), optVal, '<select> inside Top Layer modal works ' + width);
      }
    }
    await page.locator('.canon-modal-backdrop [data-close]').first().click();
    assert.equal(await page.locator('.canon-modal-backdrop').count(), 0);

    // 5. Native <dialog>.showModal() (openCausalBackfillDialog) above blocker
    const dlgPromise = page.evaluate(() => {
      window.__backfillChoice = null;
      window.__tl.openBackfill().then((res) => { window.__backfillChoice = res; });
    });
    await dlgPromise;
    await page.locator('dialog.ce-confirm-dialog.ce-erosion-dialog').waitFor();
    const dlgHit = await page.evaluate(() => {
      const dlg = document.querySelector('dialog.ce-confirm-dialog.ce-erosion-dialog');
      const btn = dlg?.querySelector('[data-backfill="cancel"]');
      const r = btn?.getBoundingClientRect();
      const hit = r ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
      return {
        open: !!dlg?.open,
        hitInDialog: !!(dlg && hit && dlg.contains(hit)),
        hitBlocker: hit?.id === 'card-floater-blocker',
      };
    });
    assert.equal(dlgHit.open, true, '<dialog>.showModal() open ' + width);
    assert.equal(dlgHit.hitInDialog, true, 'elementFromPoint hits inside <dialog> above z-index 2147483647 blocker ' + width);
    assert.equal(dlgHit.hitBlocker, false, 'blocker must not occlude <dialog> ' + width);
    await page.locator('dialog.ce-confirm-dialog.ce-erosion-dialog [data-backfill="cancel"]').click();
    await page.waitForFunction(() => window.__backfillChoice === 'cancel');
    assert.equal(await page.locator('dialog.ce-confirm-dialog.ce-erosion-dialog').count(), 0);

    await page.close();
    console.log('toplayer ok', width, height);
  }

  // v2.0.3 / v2.1.0 Hosted Workspace Switcher (.cg-ws-slot:not([hidden])) Grid layout & focus-mode regression
  const wsGridScript = buildSync({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
        import { GraphPanel } from './src/core/ui/graph';
        import { setLang } from './src/core/ui/i18n';
        import { mountWorkspaceNav } from './src/hosts/sillytavern/workspace-nav';
        setLang('zh');
        const points = [
          ['信使抵达旧港','来自北方的信使带来一封密封的信。','occurred'],
          ['灯塔熄灭','守塔人没有按时点灯，远洋船队被迫在港外停泊。','diverged'],
          ['在钟楼发现线索','一张潮汐表夹在值班记录里，上面的时间被人改过。','runtime'],
          ['潮水退去，旧航道重新开放','巡逻队确认退潮时间，比原定计划提前打开了东侧闸门。','diverged'],
          ['码头上的会面','傍晚的雾散了，船长带来一份新的航线图。','runtime'],
          ['议会表决','各方仍在讨论港口的开放方案。','pending'],
        ];
        const nodes = points.map(([title,summary,status],i) => ({
          title,summary:i===3?'议会要求巡逻队等到天亮再打开闸门。':summary,account:i===3?summary:undefined,status,id:'e'+i,arc:'a',lane:status==='runtime'?'RUNTIME':'SOFT',
          refs: [{name:i%2?'信使':'船长',type:'Person',id:i%2?'p1':'p2',kind:'Actor'},
            {name:i%3?'防波堤':'码头',type:'Place',id:i%3?'l1':'l2',kind:'At'},
            ...(i<3?[{name:'守塔人',type:'Person',id:'p3',kind:'Actor'}]:[])],
          tick: i < 2 ? -1200+i*180 : i*180, when:'旧港 · 第七区', detail:['目击记录已归档。'], focused:i===5
        }));
        nodes.push({id:'hard-1',tick:1860, title:'远洋舰队封港',summary:'港湾封锁线启动',lane:'HARD',status:'future',when:'明天'});
        const data = { nodes, arcs:[{id:'a', title:'旧港纪事'}], origin:{y:2026,m:6,d:4}, nowTick:795,
          edges: [{from:'e0',to:'e1',kind:'enables'},{from:'e2',to:'e3',kind:'cause'},{from:'e3',to:'e4',kind:'enables'},{from:'e4',to:'hard-1',kind:'motivates'}] };
        let sp = true;
        const panel = new GraphPanel(
          ()=>({
            current: data,
            pack: {...data, nodes: nodes.filter(n=>n.lane!=='RUNTIME').map(n=>({...n, status:undefined, account:undefined}))},
            spoilers: sp,
          }),
          v => sp = v,
          async () => undefined,
          () => [],
          () => ({ now:[{name:'商船队',leader:'信使',members:['船长','守塔人'],status:'巡航'}], changes:[], hidden:0 }),
          () => ({ people:[{name:'信使',versions:[]}], hidden:0 }),
          (_sp, scope) => scope === 'canon'
            ? { rows:[
                {a:'先代船长',b:'镇长',source:'pack',bond:'旧港同盟',state:'now'},
                {a:'守塔人',b:'信使',source:'pack',bond:'旧日线人',state:'now'},
                {a:'船长',b:'先代船长',source:'pack',bond:'师徒',state:'now'},
              ], hidden:0 }
            : { rows:[{a:'船长',b:'信使',ids:['p2','p1'],playerId:'p2',player:true,source:'panel',panel:{affinity:52,trust:80,bond:'旧识',floor:15},bond:'旧识',state:'now'}], hidden:0 },
        );
        panel.configureView({ light: false, table: false }, () => {});
        panel.setHeaderAddon((slot) => mountWorkspaceNav(slot, 'graph', { isEnabled: () => true, switchTo: () => {} }));
        window.wsPanel = panel;
        panel.toggle(true);
      `,
    },
    write: false,
    platform: 'browser',
    bundle: true,
  }).outputFiles[0].text;

  const wsShotDir = process.env.CANON_WS_GRID_SHOTS || '';
  for (const [width, height] of [[1440, 900], [768, 1024], [844, 390], [390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width <= 768, isMobile: width <= 768 });
    page.setDefaultTimeout(3000);
    page.on('pageerror', e => failures.push('ws-grid(' + width + 'x' + height + '): ' + String(e)));
    await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#090f18;color:#eee;font-family:"Microsoft YaHei",sans-serif}</style>');
    await page.addStyleTag({ path: resolve('style.css') });
    await page.addScriptTag({ content: wsGridScript });

    const $ = s => page.locator(s);
    const click = a => $('[data-act="' + a + '"]').filter({ visible: true }).first().click();
    const waitFrame = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const measureLayout = () => page.evaluate(() => {
      const panel = document.getElementById('canon-graph-panel');
      const head = panel?.querySelector('.cg-head')?.getBoundingClientRect();
      const ws = panel?.querySelector('.cg-ws-slot');
      const wsRect = ws?.getBoundingClientRect();
      const src = panel?.querySelector('.cg-source')?.getBoundingClientRect();
      const cnBar = panel?.querySelector('.cn-bar')?.getBoundingClientRect();
      const body = panel?.querySelector('.cg-body')?.getBoundingClientRect();
      const canvas = panel?.querySelector('.cg-canvas')?.getBoundingClientRect();
      const svg = panel?.querySelector('.cg-body svg')?.getBoundingClientRect();
      const tracks = [...(panel?.querySelectorAll('.cg-track .cg-svg') || [])].map(s => s.getBoundingClientRect().height);
      const hitBtn = (sel) => {
        const b = panel?.querySelector(sel);
        if (!b) return null;
        const r = b.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return {
          pressed: b.getAttribute('aria-pressed'),
          hitSelf: !!(hit && (hit === b || b.contains(hit))),
          rect: { top: r.top, height: r.height, width: r.width },
        };
      };
      return {
        wsHidden: ws ? ws.hidden : true,
        wsOverlapSrc: !!(wsRect && src && wsRect.width > 0 && src.width > 0 && !(wsRect.bottom <= src.top + 1 || src.bottom <= wsRect.top + 1 || wsRect.right <= src.left + 1 || src.right <= wsRect.left + 1)),
        headH: head?.height ?? 0,
        cnBarTop: cnBar?.top ?? -1,
        cnBarH: cnBar?.height ?? 0,
        bodyH: body?.height ?? 0,
        canvasH: canvas?.height ?? 0,
        svgH: svg?.height ?? 0,
        tracks,
        focusMode: !!panel?.classList.contains('cg-focus-mode'),
        woFocus: !!panel?.classList.contains('wo-focus'),
        webBtn: hitBtn('.cn-bar [data-act="web"]'),
        classicBtn: hitBtn('.cn-bar [data-act="classic"]'),
        nodeCount: panel?.querySelectorAll('.cn-node, .cg-node').length ?? 0,
      };
    });

    const isDesktop = width >= 1031;
    const isShortLandscape = height <= 520;
    const maxCnBarH = isDesktop ? 90 : 112;
    const minBodyH = isDesktop ? 550 : isShortLandscape ? 160 : width >= 768 ? 550 : 400;
    const minFocusBodyH = isDesktop ? 720 : isShortLandscape ? 280 : height - 120;

    // 0. Overview sanity + no overlap between .cg-ws-slot and .cg-source
    await waitFrame();
    const ovM = await measureLayout();
    assert.equal(ovM.wsHidden, false, 'ws-slot mounted ' + width + 'x' + height);
    assert.equal(ovM.wsOverlapSrc, false, '.cg-ws-slot must not overlap .cg-source ' + width + 'x' + height);
    assert.ok(ovM.bodyH >= minBodyH, 'overview .cg-body height ' + ovM.bodyH + ' >= ' + minBodyH + ' at ' + width + 'x' + height);

    // 1. Causal diagram -> By time (classic) + elementFromPoint toggle between web & classic
    await click('map');
    await waitFrame();
    await click('classic');
    await waitFrame();
    const mapClassic = await measureLayout();
    assert.equal(mapClassic.wsOverlapSrc, false, 'map-classic no ws/src overlap ' + width + 'x' + height);
    assert.ok(mapClassic.cnBarH >= 32 && mapClassic.cnBarH <= maxCnBarH, 'map-classic .cn-bar height ' + mapClassic.cnBarH + ' in 32..' + maxCnBarH + ' at ' + width + 'x' + height);
    assert.ok(mapClassic.bodyH >= minBodyH, 'map-classic .cg-body height ' + mapClassic.bodyH + ' >= ' + minBodyH + ' at ' + width + 'x' + height);
    assert.equal(mapClassic.classicBtn?.pressed, 'true', 'classic button active ' + width);
    assert.equal(mapClassic.webBtn?.hitSelf, true, 'web button elementFromPoint hit ' + width);
    assert.equal(mapClassic.classicBtn?.hitSelf, true, 'classic button elementFromPoint hit ' + width);
    if (isDesktop && wsShotDir) await page.screenshot({ path: resolve(wsShotDir, '01-ws-causal-timeline-1440.png') });
    // Toggle web <-> classic via real clicks
    await $('.cn-bar [data-act="web"]').click();
    await waitFrame();
    assert.equal((await measureLayout()).webBtn?.pressed, 'true', 'toggled to web ' + width);
    await $('.cn-bar [data-act="classic"]').click();
    await waitFrame();
    assert.equal((await measureLayout()).classicBtn?.pressed, 'true', 'toggled back to classic ' + width);

    // 2. Compare -> Causal diagram (map)
    await click('compare');
    await click('map');
    await waitFrame();
    const cmpMap = await measureLayout();
    assert.ok(cmpMap.cnBarH >= 32 && cmpMap.cnBarH <= maxCnBarH, 'compare-map .cn-bar height ' + cmpMap.cnBarH + ' in 32..' + maxCnBarH + ' at ' + width + 'x' + height);
    assert.ok(cmpMap.bodyH >= minBodyH, 'compare-map .cg-body height ' + cmpMap.bodyH + ' >= ' + minBodyH + ' at ' + width + 'x' + height);
    assert.equal(cmpMap.tracks.length, 2, 'compare-map 2 tracks ' + width);
    assert.ok(cmpMap.tracks.every(h => h >= (isShortLandscape ? 55 : 180)), 'compare-map track heights healthy ' + JSON.stringify(cmpMap.tracks) + ' at ' + width + 'x' + height);
    if (isDesktop && wsShotDir) await page.screenshot({ path: resolve(wsShotDir, '02-ws-compare-causal-1440.png') });

    // 3. Pack -> Relations (network view)
    await $('[data-mode="pack"]').click();
    await click('relations');
    await waitFrame();
    if (await $('.cn-bar [data-act="web"]').count()) {
      const pressed = await $('.cn-bar [data-act="web"]').getAttribute('aria-pressed');
      if (pressed !== 'true') { await $('.cn-bar [data-act="web"]').click(); await waitFrame(); }
    }
    const packRel = await measureLayout();
    assert.ok(packRel.cnBarH >= 32 && packRel.cnBarH <= maxCnBarH, 'pack-relations .cn-bar height ' + packRel.cnBarH + ' in 32..' + maxCnBarH + ' at ' + width + 'x' + height);
    assert.ok(packRel.bodyH >= minBodyH, 'pack-relations .cg-body height ' + packRel.bodyH + ' >= ' + minBodyH + ' at ' + width + 'x' + height);
    assert.ok(packRel.nodeCount >= 2, 'pack-relations nodes visible ' + packRel.nodeCount + ' at ' + width + 'x' + height);
    if (isDesktop && wsShotDir) await page.screenshot({ path: resolve(wsShotDir, '03-ws-pack-relations-1440.png') });

    // 4. Focus mode (.cg-focus-mode) enter & exit
    await click('net-focus');
    await waitFrame();
    const focusM = await measureLayout();
    assert.equal(focusM.focusMode, true, 'focus mode active ' + width + 'x' + height);
    assert.ok(focusM.cnBarTop >= -1 && focusM.cnBarTop <= 16, 'focus .cn-bar pinned near top ' + focusM.cnBarTop + ' at ' + width + 'x' + height);
    assert.ok(focusM.cnBarH >= 32 && focusM.cnBarH <= maxCnBarH, 'focus .cn-bar height ' + focusM.cnBarH + ' <= ' + maxCnBarH + ' at ' + width + 'x' + height);
    assert.ok(focusM.bodyH >= minFocusBodyH, 'focus .cg-body height ' + focusM.bodyH + ' >= ' + minFocusBodyH + ' at ' + width + 'x' + height);
    assert.ok(focusM.svgH >= minFocusBodyH - 40, 'focus canvas svg non-collapsed ' + focusM.svgH + ' at ' + width + 'x' + height);
    assert.ok(focusM.nodeCount >= 2, 'focus nodes visible ' + focusM.nodeCount + ' at ' + width + 'x' + height);
    if (isDesktop && wsShotDir) await page.screenshot({ path: resolve(wsShotDir, '04-ws-focus-mode-1440.png') });
    // Exit focus mode -> restores cleanly
    await click('net-focus');
    await waitFrame();
    const restoredM = await measureLayout();
    assert.equal(restoredM.focusMode, false, 'focus mode exited ' + width + 'x' + height);
    assert.ok(restoredM.cnBarH >= 32 && restoredM.cnBarH <= maxCnBarH, 'restored .cn-bar height ' + restoredM.cnBarH + ' at ' + width + 'x' + height);
    assert.ok(restoredM.bodyH >= minBodyH, 'restored .cg-body height ' + restoredM.bodyH + ' at ' + width + 'x' + height);

    // 5. Desktop extras: .wo-focus & .cg-source:empty row alignment
    if (isDesktop) {
      await $('[data-mode="current"]').click();
      await click('overview');
      await waitFrame();
      if (await $('[data-act="focus"]').filter({ visible: true }).count()) {
        await click('focus');
        await waitFrame();
        const woF = await measureLayout();
        assert.equal(woF.woFocus, true, 'wo-focus active 1440');
        assert.ok(woF.bodyH >= 850, 'wo-focus .cg-body fills screen: ' + woF.bodyH);
        await click('focus');
        await waitFrame();
      }
      // Verify :has(> .cg-source:empty) collapses row cleanly on both normal & diagram views
      await click('map');
      await waitFrame();
      const emptySrcM = await page.evaluate(() => {
        const src = document.querySelector('#canon-graph-panel > .cg-source');
        const saved = src ? src.innerHTML : '';
        if (src) src.innerHTML = '';
        const cnBar = document.querySelector('#canon-graph-panel .cn-bar')?.getBoundingClientRect();
        const body = document.querySelector('#canon-graph-panel .cg-body')?.getBoundingClientRect();
        if (src) src.innerHTML = saved;
        return { cnBarH: cnBar?.height ?? 0, bodyH: body?.height ?? 0 };
      });
      assert.ok(emptySrcM.cnBarH >= 32 && emptySrcM.cnBarH <= 90, 'empty .cg-source diagram .cn-bar ' + emptySrcM.cnBarH);
      assert.ok(emptySrcM.bodyH >= 600, 'empty .cg-source diagram .cg-body ' + emptySrcM.bodyH);
    }

    await page.close();
    console.log('ws-grid ok', width, height);
  }
  assert.deepEqual(failures,[]);
} finally { await browser.close(); }
