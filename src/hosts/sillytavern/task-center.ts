import {synthesisNames} from './world-novel-deep';
import {feeReport} from './server-fees';
import type {CanonEngine} from '../../core';
import type {StHost} from './st';
import {account} from './world-files';
import {cardKey} from './atlas-source';
import {memoryBinding,monitorCenter} from './checkpoint';
import {historyKind,outcome,type Entry} from './monitor-model';
import {checkJob,phases,type JobAction,type JobResult} from './atlas-background';
import {pageHistory,ticketList,taskSpace} from './page-tasks';
import {costs,priceTotals,phaseText,requestLabels,workTitle,type WorkSnapshot,type Totals,type RequestState} from './task-progress';

type Links={leave:()=>void;monitor:()=>void;atlas:()=>void;studio:()=>void};
const button=(act:string,label:string,primary=false)=>
  `<button type="button" data-task="${act}"${primary?' class="tc-main"':''}>${label}</button>`;
const safe=(n=0)=>Number.isSafeInteger(n)&&n>=0?n:0;
const progress=(n:number,total:number)=>total?`<progress max="${total}" value="${Math.min(n,total)}"></progress>`:'';
const badge=(name:string,phase:string)=>`<div class="tc-row"><strong>${name}</strong><b>${phase}</b></div>`;
const fees=(x:Totals)=>`<div class="tc-fee">${costs(x).map(r=>`<span data-price="${r.kind}">${r.text.replace('<','&lt;')}</span>`).join('')||'还没有费用回执'}</div>`;
const atlas=(v:WorkSnapshot)=>v.kind==='atlas'||v.kind==='scout';
export function renderWork(v:WorkSnapshot){
  const detail=(Object.keys(requestLabels) as RequestState[]).filter(k=>k!=='succeeded_valid'&&v.states[k])
    .map(k=>requestLabels[k]+' '+v.states[k]).join(' · ');
  return `${badge(workTitle[v.kind],phaseText[v.phase])}
    ${v.total?`<p>成功 ${v.done} / ${v.total} 段 · 失败 ${v.failed} 段</p>${progress(v.done+v.failed,v.total)}`:''}
    <p>${v.kind==='synthesis'?(v.synthStage?synthesisNames[v.synthStage]+' · ':'')+'已完成或复用 '+(v.batches??0)+(v.totalBatches?' / '+v.totalBatches:'')+' 批合成 · ':''}已确认保存 ${v.saved} 步</p>
    <p>已发 ${v.sent} / 上限 ${v.limit} 次 · 其中重试 ${v.retries} · 另复用 ${v.reused}</p>
    ${fees(v)}${detail?`<p>${detail}</p>`:''}
    ${v.phase==='saving'?'<p class="tc-warn">先回工坊只补存或导出，别重新发送。</p>':''}
    ${v.phase==='review'||v.phase==='interrupted'?'<p class="tc-warn">这里只显示上次记录。请核对原草稿和服务商用量，打开任务中心不会重发。</p>':''}`;
}
export function renderRun(e:Entry,insideRead=false){
  const cached=e.calls.flatMap(c=>c.cached==null?[]:[safe(c.cached)]);
  const retries=e.steps.filter(s=>s.state==='retry'&&s.key!=='backup').length;
  const backup=e.steps.filter(s=>s.key==='backup'&&s.state!=='skipped').length;
  return `${insideRead?'':badge(historyKind(e.op)+' · '+(e.ended?'最近一次':'当前'),outcome(e))}
    <p>已记录 ${e.calls.length} 次请求 · 重试标记 ${retries} · 切换备用 ${backup}</p>
    ${fees(priceTotals(e.calls))}
    <p>缓存命中 ${cached.length?cached.reduce((a,b)=>a+b,0)+' 个词元（'+cached.length+' 次有报告）':'未报告'}</p>`;
}
export function renderJob(result:JobResult){
  const j=result.job;
  if(!j)return '<p>当前世界没有服务器任务。</p>';
  const pending=result.pending?.length??0,n=safe(j.done)!,total=safe(j.total)!;
  const state=Object.hasOwn(phases,j.phase)?phases[j.phase]:'待核对';
  const bill=feeReport(j);
  const active=Object.keys(j.active??{}).length;
  return `${badge(j.kind==='line'?'原作线编排':j.kind==='scout'?'世界书粗读':'世界书解析',state)}
    <p>进度 ${n} / ${total} · 失败 ${safe(j.failed)} · 在途 ${active}</p>${progress(n,total)}
    <p>已发 ${safe(j.calls)} / 上限 ${safe(j.limit)} 次 · 重试 ${safe(j.retries)}</p>
    ${bill.totals?fees(bill.totals):''}
    ${bill.lines.map(line=>'<p>'+line.replaceAll('<','&lt;')+'</p>').join('')}
    ${pending&&j.phase==='paused'?`<p class="tc-warn">有 ${pending} 条回执不明，重发可能重复计费。</p>`:''}
    <div class="tc-actions">${j.phase==='running'?button('server-pause','暂停派发'):j.phase==='paused'?button('server-resume','继续服务器任务',true):''}
    ${['paused','running','pausing'].includes(j.phase)?button('server-cancel','结束本轮'):''}</div>`;
}

export function openTasks(host:StHost,engine:CanonEngine,links?:Links){
  if(document.getElementById('ce-tasks'))return;
  const space=taskSpace(host),owner=account(),card=cardKey(),epoch=engine.getNavigationEpoch?.();
  const dialog=document.createElement('dialog');
  dialog.id='ce-tasks';dialog.setAttribute('aria-labelledby','tc-title');
  dialog.innerHTML=`<header><div><small>世界织机</small><h2 id="tc-title">任务中心</h2></div>${button('close','收起')}</header>
    <main><h3>此网页 · 当前聊天</h3>
    <p>收起后仍在本页运行。请勿关页、刷新或切换聊天。暂停只拦新请求，已发出的仍可能计费。</p>
    <div id="tc-live"></div><div id="tc-monitor"></div>
    <div class="tc-row"><h3>服务器 · 当前世界</h3>${button('refresh','刷新进度')}</div>
    <p>服务器接单后可关页。酒馆服务需要保持运行，用同一账号打开本世界可重新查询。</p>
    <article id="tc-server"></article>
    <p>金额单位为美元。「已报告」来自服务商回执，「估算」由插件按用量计算，最终以账单为准。复用已有成果不另发请求。</p></main>
    <aside hidden role="alert"></aside>`;
  document.body.append(dialog);
  const box=(sel:string)=>dialog.querySelector<HTMLElement>(sel)!;
  const session=host.getCampaign?.(),branch=session?.branchId;
  const current=()=>session===host.getCampaign?.()&&branch===session?.branchId&&dialog.open&&dialog.isConnected&&owner===account()&&epoch===engine.getNavigationEpoch?.()&&taskSpace(host)===space;
  const connected=()=>!!(owner&&card&&memoryBinding())&&card===cardKey();
  const monitor=monitorCenter(host);
  const markup=new WeakMap<Element,string>();
  const set=(selector:string,html:string)=>{
    const area=box(selector);
    if(markup.get(area)===html)return;
    markup.set(area,html);const focus=area.contains(document.activeElement)?(document.activeElement as HTMLElement)?.dataset.task:'';
    area.innerHTML=html;
    if(focus)area.querySelector<HTMLElement>('[data-task="'+CSS.escape(focus)+'"]')?.focus({preventScroll:true});
  };
  let history:WorkSnapshot[]=[],remote:JobResult|undefined,connecting=false,offline=false,checked=0;
  let timer:number,confirmation:(()=>void)|undefined,readKey:AbortSignal|undefined;
  const close=()=>{window.clearInterval(timer);dialog.close();dialog.remove();};
  const ask=(text:string,ok?:()=>void,label='确认')=>{
    confirmation=ok;
    const area=box('aside');area.hidden=false;
    area.innerHTML=`<p>${text}</p><div class="tc-actions">${button('back',ok?'返回':'知道了')}${ok?button('yes',label,true):''}</div>`;
    area.querySelector('button')?.focus();
  };
  const dismiss=()=>{confirmation=undefined;box('aside').hidden=true;};
  async function refresh(command?:{action:JobAction;seen:JobResult}){
    if(!current()||!connected()||connecting)return;
    connecting=true;drawServer();
    const binding=memoryBinding();
    try{
      remote=await checkJob(card,()=>current()&&connected()&&binding===memoryBinding(),command);
      offline=false;
    }catch{offline=true;remote=undefined;}
    finally{
      checked=Date.now();connecting=false;
      if(current())drawServer();
    }
  }
  function drawServer(){
    box('[data-task=refresh]').hidden=!connected();
    (box('[data-task=refresh]') as HTMLButtonElement).disabled=connecting;
    set('#tc-server',!connected()?'<p>未连接当前世界的服务器任务。网页任务可单独使用。</p>':
      connecting&&!remote?'<p>正在核对服务器进度…</p>':
      offline?'<p class="tc-warn">未能确认最新状态。请刷新进度后核对，不会自动重发操作。</p>':
      remote?renderJob(remote):'<p>等待查询</p>');
    box('#tc-server').inert=connecting;
  }
  function draw(){
    if(!current()){close();return;}
    const live=ticketList(space),read=engine.backfillTask;
    const e=monitor?.current?.entry??monitor?.latest;
    const rows:string[]=[];
    readKey=read?.signal;
    if(read){
      const {current:n,total}=read.progress;
      rows.push(`<article data-work="backfill">
        ${badge('历史补读',read.signal.aborted?'停止中':read.waiting?'已暂停':read.requested?'本条读完后暂停':'运行中')}
        <p>${read.waiting?'已读到':'正在核对'}第 ${n} / ${total} 条 · 本轮已存 ${read.saved} 条</p>
        ${progress(n,total)}${e&&!e.ended&&e.op==='rebuild'?renderRun(e,true):''}<p>按消息暂停，同一条里的步骤会先完成。保持本页打开。</p>
        <div class="tc-actions">${read.signal.aborted?'':button(read.requested?'read-resume':'read-pause',read.requested?'继续补读':'读完这条暂停',true)+button('read-stop','停止补读')}</div>
      </article>`);
    }
    for(const task of live){
      const v=task.snapshot(),id=task.id,paused=v.phase==='paused'||v.phase==='pausing';
      rows.push(`<article data-work="${v.kind}" data-run="${id}">${renderWork(v)}
        <div class="tc-actions">${task.active&&v.phase!=='stopping'&&v.phase!=='saving'?
          button(paused?'resume':'pause',paused?'继续派发':'暂停派发',true)+button('stop','停止'):''}
          ${button('view',atlas(v)?'查看解析':'查看书稿')}</div></article>`);
    }
    for(const v of history){
      if(live.some(t=>atlas(t.snapshot())===atlas(v)))continue;
      rows.push(`<article data-receipt="${v.kind}"><small>上次记录 · ${new Date(v.started).toLocaleString()}</small>
        ${renderWork(v)}
        ${links?button(atlas(v)?'atlas':'studio',atlas(v)?'核对解析进度':'打开工作台核对草稿'):''}</article>`);
    }
    set('#tc-live',rows.join('')||'<p>本页没有可接管的长任务。</p>');
    set('#tc-monitor',(!read&&e&&e.op!=='studio'?`<article>${renderRun(e)}</article>`:'')+
      (links?`<div class="tc-actions">${button('monitor','运行记录与用量')}${button('studio','书稿工作台')}${button('atlas','世界书解析')}</div>`:''));
    if(!connecting&&!confirmation&&connected()&&Date.now()-checked>4000&&
      (!checked||!document.hidden&&['running','pausing','cancelling'].includes(remote?.job?.phase??'')))void refresh();
  }
  function act(el:HTMLElement){
    if(!current()){close();return;}
    const op=el.dataset.task;
    if(op==='close'){close();return;}
    if(op==='back'){dismiss();return;}
    if(op==='yes'){const fn=confirmation;dismiss();fn?.();return;}
    if(!box('aside').hidden)return;
    if(op==='refresh'){void refresh();return;}
    if(op==='monitor'||op==='studio'||op==='atlas'){
      if(links){close();links.leave();links[op]();}
      return;
    }
    if(op==='server-pause'||op==='server-resume'||op==='server-cancel'){
      if(connecting||!remote?.job)return;
      const seen=remote,send=(action:JobAction)=>void refresh({action,seen});
      if(op==='server-pause')send('pause');
      else if(op==='server-cancel')ask('结束本轮会移除后续计划，保留已保存成果。已发送的请求仍可能计费。',()=>send('cancel'),'结束并保留结果');
      else {
        const n=seen.pending?.length??0;
        ask(n?`${n} 条回执不明。请先向服务商核实，继续将重发这些请求，可能重复计费。`:
          '沿用提交时的模型和设置，继续处理未完成部分，可能产生费用。',()=>send('resume'),n?'已核实，允许重发':'确认继续');
      }
      return;
    }
    if(op==='read-pause'||op==='read-resume'||op==='read-stop'){
      const key=readKey;
      if(!key)return;
      if(op==='read-stop')ask('停止补读并保留已存进度，已发请求仍可能计费。',()=>engine.controlBackfill(key,'stop'),'确认停止');
      else engine.controlBackfill(key,op==='read-pause'?'pause':'resume');
      return;
    }
    const t=ticketList(space).find(t=>t.id===el.closest<HTMLElement>('[data-run]')?.dataset.run);
    if(!t)return;
    if(op==='view'){close();links?.leave();t.open();return;}
    if(!t.active)return;
    if(op==='stop')ask('将停止派发并中止接收。在途请求仍可能扣费，请先核对回执再重试。',()=>{
      if(t.active&&t.valid())t.stop();
    },'确认停止');
    else {
      const state=t.snapshot().phase;
      if(op==='pause'&&state==='running'||op==='resume'&&(state==='paused'||state==='pausing'))t.toggle();
    }
  }
  dialog.onclick=event=>{
    const el=(event.target as Element).closest<HTMLElement>('[data-task]');
    if(!el||!dialog.contains(el))return;
    act(el);if(dialog.open)draw();
  };
  dialog.oncancel=ev=>{ev.preventDefault();if(box('aside').hidden)close();else dismiss();};
  dialog.onclose=()=>{window.clearInterval(timer);dialog.remove();};
  dialog.showModal();drawServer();draw();
  timer=window.setInterval(draw,750);
  void pageHistory(space).then(list=>{if(current()){history=list;draw();}});
}
