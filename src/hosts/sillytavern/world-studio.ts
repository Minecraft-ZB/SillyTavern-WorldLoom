import {openTasks} from './task-center';
import {pageBusy,registerPageTask,type PageHandle} from './page-tasks';
import {DispatchHold,localPhase} from './task-progress';
import {modelId,panelStore,selectModelId} from './panel-preferences';
import {cardKey} from './atlas-source';
import {newId,validatePackText,storyLabels,type CanonEngine,type LoadedPack,type PackEdge} from '../../core';
import type {StHost} from './st';
import {WorkSteps} from './work-steps';
import {attemptsPerUnit,extractionPlan} from './work-policy';
import {estimateRunCost,openAtlas} from './atlas-ui';
import {briefId} from './atlas-pack';
import {symbol} from './symbol';
import {listLibrary,loadFromLibrary,saveToLibrary} from './library';
import {saveMotherPack} from './mother-pack-store';
import {monitorCenter} from './checkpoint';
import {clean} from './monitor-model';
import {isUserFileStoreAvailable} from './user-file-store';
import {modelChoices,openAI,studioRoute} from './workshop-model';
import {emptyWorld,loadWorld,encodeWorld,connect,removeScene,blankScene,timing,timeText,sceneTime,sortedEvents,
  names,resolveNames,splitBook,type Draft,type Scene,type Passage} from './world-draft';
import {checkReply,runAutoExtraction} from './world-extract';
import {account,legacyDrafts,readSource,downloadPack,timeIndex} from './world-files';
import {checkDraft,draftRows,draftScope,editTicket,fits,newTicket,readDraft,recoveryRows,saveDraft,
  type DraftArea,type DraftRow,type Shelf,type Ticket} from './draft-shelf';
import {parseStage,synthesisSummary,type SynthesisStage,deepPackStats,dossierStats,hasUnsynthesizedDossier,synthesizeNovelDeepPack} from './world-novel-deep';
import {chapterList,failedParts,identityChoice,packageKey} from './novel-chapters';
import {chapterView,renderChapters,deepProgress} from './novel-checklist';
import {checkLabel,hasEstimate,editedTime,upgradeDraft,timeReviewMessages,readTimeReview} from './world-time';

const esc=(v:unknown)=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const option=(id:string,name:string)=>`<option value="${esc(id)}">${esc(name)}</option>`;
const labels={precedes:'先于',motivates:'促成',enables:'使之成为可能',related:'关联'};
const referenceLabels=[storyLabels.side,storyLabels.past,storyLabels.fiction,storyLabels.rule,storyLabels.unknown];

// Keep the reading list separate from both playable scenes and passages
// awaiting extraction. Never expose arbitrary editorial notes or raw JSON.
export function studioReadings(sources:Draft['world']['sources']){
  const readings:Draft['world']['sources']=[];
  for(const {kind,id,title,locator,notes} of sources){
    if(kind!=='editorial'||!notes?.trim())continue;
    if(/^story_[\w.-]+$/.test(id)&&referenceLabels.some(label=>title.startsWith(label+' · '))){
      readings.push({id,kind,title,locator,notes});
      continue;
    }
    const prefix=/^fiction_[a-f0-9]{24}$/.test(id)?storyLabels.fiction+' · ':/^dream_[a-f0-9]{24}$/.test(id)?'梦境幻象 · ':'';
    if(!prefix||!title.startsWith(prefix))continue;
    try{
      const data=JSON.parse(notes),r=data?.record;
      if(data?.version!==1||data.gate!==undefined||!r||r.exclude||
         !['history','quest','person','org','place','item','relation','rule'].includes(r.kind)||
         typeof r.name!=='string'||title!==prefix+r.name||
         typeof r.text!=='string'||!r.text.trim()||typeof r.result!=='string'||typeof r.condition!=='string')continue;
      if(r.kind==='quest'){
        if(!/^原作进程(?:·.+)?$/.test(r.condition)||/如果|假如|分支|选择|好感|变量|解锁|(?:getvar|stat_data|unlock|branch|choice)\b|[><≥≤=!&|{}]/i.test(r.condition))continue;
      }else if(r.condition)continue;
      readings.push({id,kind,title,locator,notes:[r.text,r.result].filter(Boolean).join('\n')});
    }catch{/* An unrecognised source is kept in the draft, never displayed. */}
  }
  return readings;
}
const panes=['素材','时间线','编辑'];
const shell=()=>`<header><b>${symbol('graph')} 世界线工作台</b>
<button data-do="reset">新建</button><button data-do="load">打开</button><button data-do="save">保存草稿</button>
<button class="ws-primary" data-do="publish">检查与导出</button>
<button data-do="close" aria-label="关闭">${symbol('close')}</button></header>
<nav>${panes.map((s,i)=>`<button data-pane="${i}">${s}</button>`).join('')}</nav>
<main>
<section class="ws-input">
<h3>作品设置</h3>
<div class="ws-ticket"><div><strong id="ws-project"></strong><small id="ws-range"></small></div><button data-do="copy">另存副本</button></div>
<label>世界线名称<input id="ws-title" maxlength="180"></label>
<div class="ws-pair"><label>第 0 天的含义<input id="ws-origin" placeholder="如 2020-01-01"></label><label>版本<input id="ws-version"></label></div>
<details><summary>作品简介</summary><textarea id="ws-desc" aria-label="作品简介" rows="3"></textarea></details>
<label class="ws-expand" hidden><input type="checkbox" id="ws-expand">按新增事件扩展时间范围</label>
<div id="ws-sandbox" hidden></div>
<button data-do="brief" hidden>简略时间线 · 选择补全</button>
<button data-do="readings" hidden>仅作资料</button>
<h3>导入素材</h3>
<button class="ws-file" data-do="atlas">世界书解析<small>读取当前角色卡的世界书</small></button>
<label>整理方式<select id="ws-method"><option value="read">提取原文事件</option><option value="write">按设想创作</option></select></label>
<button class="ws-file" data-do="choose">＋ 选择书稿或小说<small>TXT · Markdown · DOCX · EPUB · 文字 PDF</small></button>
<input type="file" id="ws-file" accept=".txt,.md,.markdown,.docx,.epub,.pdf,.json" hidden>
<textarea id="ws-text" rows="4" aria-label="文字素材" placeholder="粘贴原文，或切换到「按设想创作」后描述你想要的故事。"></textarea>
<button data-do="paste">添加文字素材</button>
<div id="ws-queue"></div>
</section>
<section class="ws-timeline">
<div class="ws-row"><h3>事件时间线</h3><button data-do="add">＋ 新事件</button></div>
<div class="ws-row"><input type="search" id="ws-find" aria-label="搜索事件" placeholder="搜索事件、人物或地点"><select id="ws-filter" aria-label="筛选事件"><option value="all">全部事件</option><option value="brief" hidden>简略时间线</option><option value="readings" hidden>仅作资料</option><option value="review">待核对</option><option value="estimate">含推定时间</option><option value="date">时间待定</option></select></div>
<div class="ws-row"><small id="ws-stats"></small><button data-do="review">批量核对</button></div>
<div id="ws-events"></div>
</section>
<section class="ws-edit"></section>
</main>
<footer><span role="status"></span><button data-do="tasks" hidden>任务</button><button data-do="fold" hidden>收起</button><button data-do="pause" hidden>暂停派发</button><button data-do="stop" hidden>停止整理</button></footer>
<div class="ws-layer" hidden><article><h3></h3><div class="ws-message"></div><div id="ws-form" hidden></div><div class="ws-options"></div></article></div>`;

interface Actions {refresh():void;configured():boolean;preview(pack:LoadedPack,back:()=>void):void;start(text:string):void}
export function openWorldStudio(host:StHost,engine:CanonEngine,actions:Actions,initial?:Draft){
  const folded=document.getElementById('ce-atlas-resume');
  if(folded){folded.click();return;}
  if(document.getElementById('ce-studio')){document.getElementById('ce-studio-resume')?.click();return;}
  const owner=account(),chat=host.chatId(),dialog=document.createElement('dialog');
  dialog.id='ce-studio';dialog.setAttribute('aria-label','世界线工作台');dialog.innerHTML=shell();
  const find=<T extends HTMLElement=HTMLElement>(sel:string)=>dialog.querySelector<T>(sel)!;
  const field=(name:string)=>find<HTMLInputElement>('#ws-'+name);
  const value=(name:string)=>field(name).value.trim();
  const command=(name:string)=>find<HTMLButtonElement>('[data-do="'+name+'"]');
  const layer=find('.ws-layer'),editor=find('.ws-edit'),list=find('#ws-events'),queue=find('#ws-queue');
  const status=(message:string,bad=false)=>{
    const box=find('footer span');box.textContent=message;box.classList.toggle('ws-error',bad);
  };
  let d=emptyWorld(),selected='',page=0,model='story',count=0,deep=true,dirty=false,editing=false,adding=false;
  let readings:ReturnType<typeof studioReadings>=[];
  const limits=[0,1,2,4,8,16,32,64],prefs=panelStore('studio.'+(cardKey()||'unbound'));
  const previous=prefs.read();
  if(modelId(previous?.model))model=previous.model;
  if(typeof previous?.count==='number'&&limits.includes(previous.count))count=previous.count;
  if(previous?.mode==='events')deep=false;
  else if(previous?.mode==='deep')deep=true;
  else if(typeof previous?.deep==='boolean')deep=previous.deep;
  if(previous?.method==='write')field('method').value='write';
  function rememberSettings(){
    if(!prefs.write({model,count,method:value('method'),mode:deep?'deep':'events'},true))status('设置仅本次生效，浏览器未能保存。',true);
  }
  const profile=cardKey(), epoch=engine.getNavigationEpoch?.(), campaign=host.getCampaign();
  const active=()=>dialog.isConnected && account()===owner && host.chatId()===chat && cardKey()===profile
    && epoch===engine.getNavigationEpoch?.() && host.getCampaign()===campaign;
  const shelf:Shelf={owner,server:isUserFileStoreAvailable(),current:active,...draftScope(owner,profile,chat||'')};
  const draftLabel=()=>shelf.server?'账号草稿':'本机草稿';
  const defaultArea:DraftArea=shelf.chat?'chat':shelf.profile?'profile':'account';
  const areaName:Record<DraftArea,string>={chat:'仅这局',profile:'同卡同世界',account:'本账号通用'};
  const projectName=()=>String(d.world.title||'').trim().slice(0,60)||'未分类';
  let ticket:Ticket;
  function showTicket(){
    field('project').textContent=ticket.project+' · '+areaName[ticket.area];
    const state=needsSave?'保存未确认':dirty||editing?'改动尚未保存':ticket.base?'已保存':'新稿，尚未保存';
    field('range').textContent=draftLabel()+' · '+state+(ticket.base?' #'+ticket.id.slice(-6):'');
  }
  let lastWork:WorkSteps|undefined, needsSave=false;
  let busy=false,controller:AbortController|undefined;
  const live=active;
  function pane(n:number){
    dialog.dataset.pane=String(n);
    for(const b of dialog.querySelectorAll<HTMLButtonElement>('nav button'))b.setAttribute('aria-pressed',String(b.dataset.pane===String(n)));
  }
  let work:PageHandle|undefined,gate:DispatchHold|undefined,minimized=false;
  const bubble=document.createElement('button');
  bubble.id='ce-studio-resume';bubble.type='button';
  let parent:HTMLDialogElement|null=null;
  function close(){controller?.abort();work?.dispose();bubble.remove();dialog.close();dialog.remove();}
  function restore(){
    if(!minimized){
      // A nested atlas owns its parent dialogs while folded.
      document.getElementById('ce-atlas-resume')?.click();
      return;
    }
    if(!live()){close();return;}
    if(campaign&&!campaign.uiPreferences?.spoilers){bubble.textContent='查看书稿请先在本局开启剧透';return;}
    if(parent?.isConnected&&!parent.open)parent.showModal();
    minimized=false;bubble.remove();dialog.showModal();
  }
  bubble.onclick=restore;
  dialog.addEventListener('ce-leave',()=>{controller?.abort();work?.dispose();bubble.remove();});
  function fold(){
    if(!gate||minimized)return;
    minimized=true;
    parent=document.querySelector<HTMLDialogElement>('#ce-guide[open]');
    dialog.close();parent?.close();document.body.append(bubble);lock();
  }
  function toggle(){
    if(!gate||!live()||controller?.signal.aborted)return;
    if(gate.paused)gate.resume();else gate.pause();
    lock();work?.save();
  }
  dialog.onclose=()=>{if(!minimized&&!dialog.open)controller?.abort();};
  function lock(){
    for(const el of dialog.querySelectorAll<HTMLElement>(':scope > header > :not([data-do=close]),:scope > main,:scope > nav'))el.inert=busy||!layer.hidden;
    command('close').disabled=!gate&&(busy||!layer.hidden);
    command('close').setAttribute('aria-label',gate?'收起，继续在本页运行':'关闭');
    command('stop').hidden=!controller;
    command('pause').hidden=command('tasks').hidden=command('fold').hidden=!gate;
    command('pause').textContent=gate?.paused?'继续整理':'暂停派发';
    if(minimized)bubble.textContent='书稿 · '+(gate?(gate.paused?'已暂停派发':'本页运行中'):needsSave?'需要补存':'本轮结束')+'　查看';
    if(ticket)showTicket();
    layer.inert=busy;
  }
  type Choice=[string,()=>unknown];
  let choices:Choice[]=[];
  function ask(title:string,message:string,...options:Choice[]){
    field('form').hidden=true;field('form').innerHTML='';
    find('.ws-layer h3').textContent=title;
    find('.ws-message').textContent=message;
    choices=options;find('.ws-options').classList.remove('ws-rows');
    find('.ws-options').innerHTML='<button data-action="back">返回</button>'+options.map(([name],i)=>`<button data-action="${i}" class="${i===options.length-1?'ws-primary':''}">${esc(name)}</button>`).join('');
    layer.hidden=false;lock();find('article').scrollTop=0;find('[data-action=back]').focus();
  }
  function dismiss(){layer.hidden=true;choices=[];lock();}
  function fail(e:unknown){status(clean(String((e as Error)?.message||e)),true);}
  async function run(fn:()=>unknown){
    if(busy)return;
    try{
      if(!live() && fn!==close)throw Error('当前聊天、账号或世界观已切换，请关闭工作台后重新打开。');
      const work=fn();
      if(work instanceof Promise){busy=true;lock();await work;}
    }catch(e){fail(e);}finally{busy=false;lock();}
  }
  function guard(next:()=>unknown){
    if(editing)ask('事件尚未应用','可以返回完成编辑，或丢弃这一条尚未应用的修改。',['丢弃修改',()=>{editing=false;adding=false;return next();}]);
    else return next();
  }
  function replace(next:()=>unknown){
    if(dirty||editing||value('text'))ask('离开这份草稿','当前未保存的改动会丢失。需要保留时请先返回并保存草稿。',['放弃并继续',next]);
    else return next();
  }
  function change(){
    dirty=true;showTicket();status('草稿已更改 · 尚未保存');
  }
  function drawSummary(){
    const summary=find('#ws-sandbox'),w=d.world;
    const dp=deepPackStats(w);
    if(dp.hasDeepContent){
      summary.hidden=false;
      summary.textContent='深度世界要素 · '+dp.people+' 个人物（含 '+dp.profiledPeople+' 份常态/心智）· '+dp.orgs+' 个组织 · '+dp.relations+' 组关系 · '+dp.combatNodes+' 条战斗/战略节点 · '+dp.hints+' 条世界法则';
    }else if(w.sandbox){
      summary.hidden=false;
      summary.textContent='沙盒资料 · '+Math.max(0,w.entities.length-1)+' 个实体 · '+(w.relations?.length||0)+' 组关系 · '+w.sandbox.hints.length+' 条条件与设定';
    }else{
      summary.hidden=true;
      summary.textContent='';
    }
  }
  let chapters=chapterView();
  function reset(next:Draft,target?:Ticket){
    chapters=chapterView();
    work?.dispose();work=undefined;
    d=next;editing=adding=dirty=needsSave=false;lastWork=undefined;
    ticket=target??newTicket(shelf,defaultArea,projectName());
    showTicket();
    selected=sortedEvents(d.world)[0]?.id||'';page=0;field('filter').value='all';
    field('title').value=d.world.title;field('origin').value=d.world.calendar.origin_label;field('version').value=d.world.pack_version;
    field('desc').value=d.world.description;field('find').value=field('text').value='';
    field('expand').parentElement!.hidden=d.fresh;field('expand').checked=!!d.expand;
    const w=d.world;
    const briefCount=w.sources.filter(briefId).length;
    command('brief').hidden=find('#ws-filter option[value=brief]').hidden=!briefCount;
    command('brief').textContent='简略时间线 · '+briefCount+' 条可补全';
    readings=studioReadings(w.sources);
    command('readings').hidden=find('#ws-filter option[value=readings]').hidden=!readings.length;
    command('readings').textContent='仅作资料 · '+readings.length+' 条可查看';
    drawSummary();
    draw();pane(selected?1:0);status('编辑独立草稿 · 不改变当前聊天');
  }
  async function reopen(text:string,target:Ticket){
    const next=loadWorld(text);
    let failed=false;
    try{next.checks=await timeIndex(owner,text);}catch{failed=true;}
    if(!live())return;
    reset(next,target);
    if(failed)status('已打开历史包，本机时间标记不可用。',true);
    else if(!next.checks)status('本机没有此包的时间标记，无法判断哪些时间有原文依据。');
  }
  async function remember(text:string){
    if(!d.checks||!Object.keys(d.checks).length)return '';
    try{await timeIndex(owner,text,d.checks);return ' · 时间标记已留在本机';}
    catch{return ' · 时间标记未能在本机保存，请保留工作台草稿';}
  }
  const entities=(ids:string[])=>ids.map(id=>d.world.entities.find(x=>x.id===id)?.name||id).join('、');
  function visible(){
    const filter=value('filter'),q=value('find').toLowerCase(),pending=new Set(d.pending);
    return sortedEvents(d.world).filter(e=>(filter==='all'||(filter==='date'?!e.when.earliest:filter==='estimate'?hasEstimate(d.checks?.[e.id]):pending.has(e.id)))&&
      (!q||[e.title,e.when.label,JSON.stringify(e.summary),entities([...e.entity_ids,...e.location_ids])].join(' ').toLowerCase().includes(q)));
  }
  function drawList(){
    const reading=value('filter')==='readings';
    field('find').placeholder=reading?'搜索资料或来源':'搜索事件、人物或地点';
    field('find').setAttribute('aria-label',reading?'搜索资料或来源':'搜索事件');
    find('.ws-timeline h3').textContent=reading?'仅作资料':'事件时间线';
    command('add').hidden=reading;
    if(reading||value('filter')==='brief'){
      const q=value('find').toLowerCase();
      const lines=(reading?readings:d.world.sources.filter(briefId)).filter(s=>
        !q||[s.title,s.notes,s.locator].join(' ').toLowerCase().includes(q));
      const pages=Math.max(1,Math.ceil(lines.length/80));page=Math.min(pages-1,Math.max(0,page));
      command('review').hidden=true;
      find('#ws-stats').textContent=reading?lines.length+' 条只读资料 · 展开查看，不计入事件':lines.length+' 条原文线索 · 未作为已发生事件 · 点击补全';
      list.innerHTML=lines.slice(page*80,page*80+80).map(s=>reading?
        `<details class="ws-proof" style="overflow-wrap:anywhere;margin-bottom:10px"><summary>${esc(s.title)}</summary><small>${esc(s.locator)}</small><p>${esc(s.notes)}</p></details>`:
        `<button class="ws-node" data-expand="${briefId(s)}">
        <small>${esc(s.locator)} <em>补全</em></small><strong>${esc(s.title)}</strong><span>${esc(s.notes)}</span></button>`).join('')+
        (pages>1?`<div class="ws-row"><button data-do="prev" ${page?'':'disabled'}>上一页</button>${page+1} / ${pages}<button data-do="next" ${page+1<pages?'':'disabled'}>下一页</button></div>`:'');
      return;
    }
    const all=d.world.events,items=visible(),per=80;
    page=Math.min(page,Math.max(0,Math.ceil(items.length/per)-1));
    const unknown=all.filter(e=>!e.when.earliest).length;
    find('#ws-stats').textContent=all.length+' 个事件 · '+d.pending.length+' 待核对 · '+all.filter(e=>hasEstimate(d.checks?.[e.id])).length+' 含推定'+(unknown?' · '+unknown+' 待定':'');
    command('review').hidden=!d.pending.length;
    list.innerHTML=items.length?items.slice(page*per,(page+1)*per).map(e=>{
      const details=entities([...e.entity_ids,...e.location_ids]);
      const label=!e.when.earliest&&e.when.label!=='时间待定'?' · '+e.when.label:'';
      return `<button class="ws-node" data-id="${esc(e.id)}" aria-pressed="${!adding&&e.id===selected}"><small>${esc(sceneTime(e)+label)} ${d.pending.includes(e.id)?'<em>待核对</em>':''}</small>
        <strong>${esc(e.title)}</strong>${d.checks?.[e.id]?'<span class="ws-clock" data-estimate="'+hasEstimate(d.checks[e.id])+'">'+esc(checkLabel(d.checks[e.id]))+'</span>':''}<span>${esc(details||e.when.label)}</span></button>`;
    }).join('')+(items.length>per?`<div class="ws-row"><button data-do="prev" ${page?'':'disabled'}>上一页</button>${page+1} / ${Math.ceil(items.length/per)}<button data-do="next" ${(page+1)*per<items.length?'':'disabled'}>下一页</button></div>`:''):
    `<div class="ws-empty">${symbol('graph')}<strong>${all.length?'没有符合条件的事件':'从第一个事件开始'}</strong>
    <p>${all.length?'换个搜索词或筛选条件。':'导入书稿交给 AI 整理，或亲手写下一个故事节点。'}</p>${!all.length?'<button data-do="add" class="ws-primary">手动创建事件</button>':''}</div>`;
  }
  const batch=()=>{
    const ready=d.passages.filter(p=>p.status==='ready'&&!p.skipped);
    return count===0?ready:ready.slice(0,count);
  };
  function refreshChapters(rebuild=true){
    const root=queue.querySelector<HTMLElement>('#ws-chapters');
    if(root)renderChapters(root,d,chapters,rebuild);
  }
  function nameChapter(index:number){
    checkEdit();
    const chapter=chapterList(d)[index];if(!chapter)return;
    const items=chapter.parts.map(p=>p.passage).filter(p=>p.status!=='done');
    if(!items.length)return;
    const old=items.find(p=>p.identity)?.identity;
    ask('区分本章同名人物',chapter.title+' · 仅用于本章尚未整理成功的段落。每章可设置一组，只替换完全一致的人物名称。原文、引文和已完成内容不变。两项留空可取消。',[
      '应用到本章',()=>{
        const choice=identityChoice(value('alias-from'),value('alias-as'));
        for(const item of items)if(choice)item.identity=choice;else delete item.identity;
        change();refreshChapters();
      }]);
    field('form').innerHTML='<label>原文人名<input id="ws-alias-from" maxlength="80" placeholder="林岚"></label><label>本章记录为<input id="ws-alias-as" maxlength="80" placeholder="林岚（船长）"></label>';
    field('form').hidden=false;field('alias-from').value=old?.from||'';field('alias-as').value=old?.as||'';
  }
  function rememberPackage(where:NonNullable<Draft['lastPackage']>['where']){
    if(!d.passages.length||!live())return;
    d.lastPackage={where,hash:packageKey(d)};
    refreshChapters();
  }
  function drawQueue(){
    const ps=d.passages;
    const ds=dossierStats(d.dossier);
    const dossierHtml=ds.total?`<div class="ws-dossier">
      <small>深度设定线索 · ${ds.characters} 人物 · ${ds.orgs} 组织 · ${ds.relations} 关系 · ${ds.systems} 体系 · ${ds.rules} 法则 · ${ds.synthesizedAt?(hasUnsynthesizedDossier(d)?'有新增待合成':'已合成'):'尚未合成'}</small>
      ${deepProgress(d,needsSave)}
      <button data-do="synthesize">深度合成母世界包要素</button>
    </div>`:'';
    // Save protection belongs to the draft, including empty templates and hand-written events.
    const recovery=needsSave?'<div class="ws-error">进度未确认，请先保住成果。<button data-do="saveOnly">只补存（不调用模型）</button><button data-do="rescue">导出应急草稿</button></div>':'';
    if(!ps.length){
      queue.innerHTML=recovery+'<small>先在本机分段。只有确认整理后才会把所选内容发给模型。</small>'+dossierHtml;
      return;
    }
    const done=ps.filter(p=>p.status==='done').length,errors=ps.filter(p=>p.status==='failed'&&!p.skipped);
    const n=batch().length;
    const retryN=count===0?errors.length:Math.min(errors.length,count);
    const countLabel=(x:number)=>x===0?'全本自动（剩余全部 · 每 8 段自动存盘）':x+' 段'+(x>8?' · 连续整理':'');
    queue.innerHTML=recovery+`
      ${lastWork?'<details><summary>本轮请求 · '+esc(lastWork.summary())+'</summary><pre>'+esc(lastWork.detail())+'</pre></details>':''}
      <h3>分段进度 · ${done} / ${ps.length}</h3>
      <progress value="${done}" max="${ps.length}"></progress>
      <label>整理模型<select id="ws-model">${modelChoices().map(o=>option(o.id,o.label)).join('')}</select></label>
      <label>本次整理段数<select id="ws-count">${limits.map(x=>option(String(x),countLabel(x))).join('')}</select></label>
      <label class="ws-expand"><input type="checkbox" id="ws-deep" ${deep?'checked':''}><span>深度母世界包模式（同步提取人物常态/思考方式、关系网、组织规模与战略/能力体系）</span></label>
      <button class="ws-primary" data-do="extract" ${n?'':'disabled'}>${n?(count===0?'全本自动整理剩余 '+n+' 段':'AI 整理接下来的 '+n+' 段'):'没有待处理段落'}</button>
      ${errors.length?`<button data-do="retry">重试失败段 · ${retryN}</button>`:''}
      ${dossierHtml}
      <div id="ws-chapters"></div>`;
    refreshChapters();
    selectModelId(find<HTMLSelectElement>('#ws-model'),model);field('count').value=String(count);
  }

  const current=()=>d.world.events.find(e=>e.id===selected);
  function drawEditor(){
    const existing=current(),e=adding?blankScene('author'):existing;
    if(!e){
      editor.innerHTML='<h3>事件详情</h3><p>选择事件后，在这里编辑时间、人物、地点和起因经过，核对出处，并连接前后事件。</p>';
      return;
    }
    const s=e.summary,a=e.when.earliest,b=e.when.latest,exact=e.when.precision==='minute',whole=e.when.precision==='day';
    const proof=d.proof[e.id],src=d.world.sources.filter(x=>e.source_refs.includes(x.id));
    const marks=d.checks?.[e.id];
    const input=(id:string,title:string,text:unknown,kind='text',placeholder='')=>`<label>${title}<input id="ws-${id}" type="${kind}" value="${esc(text)}" placeholder="${esc(placeholder)}"></label>`;
    const area=(id:string,title:string,text:unknown,rows=2)=>`<label>${title}<textarea id="ws-${id}" rows="${rows}">${esc(text)}</textarea></label>`;
    const people=e.entity_ids.filter(id=>d.world.entities.find(x=>x.id===id)?.kind==='person');
    const other=d.world.events.filter(x=>x!==e);
    const links=d.world.edges.filter(x=>x.to===e.id||x.from===e.id);
    const title=(id:string)=>d.world.events.find(x=>x.id===id)?.title||id;
    editor.innerHTML=`<div class="ws-row"><h3>${adding?'新事件':'编辑事件'}</h3>${adding?'':'<button class="ws-remove" data-do="delete">删除</button>'}</div>
      ${!adding?`<details class="ws-proof" ${d.pending.includes(e.id)?'open':''}><summary>${proof?.creative?'创作提案':proof&&proof.offset<0?'引文未匹配 · 需核对':'来源与依据'}</summary>
        <small>${esc(src.map(x=>x.title+' · '+x.locator).join(' / '))}</small>${proof?.editorial?`<small>${esc(proof.editorial)}</small>`:''}${proof?.quote?`<blockquote>${esc(proof.quote)}</blockquote>`:''}
        ${proof?'<button data-do="source">查看素材上下文</button>':''}</details>`:''}
      ${input('event','事件标题 *',e.title)}
      ${marks?`<div class="ws-clock ws-audit" data-estimate="${hasEstimate(marks)}">
        <strong>${esc(checkLabel(marks))}</strong>
        ${marks.wording?'<small>原文摘录　'+esc(marks.wording)+'</small>':''}
        <small>来源标记仅供你和时间检修 AI 查看。剧情使用下方的实际时间。</small>
        ${hasEstimate(marks)?'<button data-do="audit">AI 检修时间</button>':''}
      </div>`:''}
      <div class="ws-pair">${input('day','相对日',a?.day,'number','时间待定')}${input('time','开始时刻',a&&!whole?timeText(a.minute):'','time')}</div>
      <details ${a&&!exact&&!whole?'open':''}><summary>时间范围与原文表述</summary>
        <div class="ws-pair">${input('end','结束日',b&&!exact&&!whole?b.day:'','number')}${input('until','结束时刻',b&&!exact&&!whole?timeText(b.minute):'','time')}</div>
        ${input('label','时间表述',a||e.when.label!=='时间待定'?e.when.label:'')}
        <small>相对日从 0 开始，负数表示前传。${marks?'整理事件请保留日期和时刻。':'只填日期表示一整天。日期留空时只作背景参考。'}</small></details>
      ${input('people','人物 · 用顿号分隔',entities(people))}
      ${input('places','地点',entities(e.location_ids))}
      ${typeof s==='string'?area('course','原有叙述 *',s,6):
        area('trigger','起因',s.trigger)+area('course','经过 *',s.course,4)+area('result','结果 *',s.result)+area('impact','后续影响',s.impact)}
      <details><summary>作者备注与手写出处</summary>${area('note','备注',e.author_note)}</details>
      <div class="ws-pair"><label>剧情约束<select id="ws-kind">${e.classification==='HARD'?option('HARD','必达 · 保留'):option('FREE','自由发展')+option('SOFT','倾向发生')}</select></label>
      <label>知情范围<select id="ws-visibility"><option value="secret">保密</option><option value="restricted">指定人物</option><option value="public">公开</option></select></label></div>
      ${input('know','知情人物',entities(e.visibility.knower_ids))}
      <div class="ws-row ws-apply"><button data-do="cancel">取消</button><button class="ws-primary" data-do="apply">${adding?'添加到时间线':d.pending.includes(e.id)?'确认并应用':'应用修改'}</button></div>
      ${!adding&&other.length?`<h3>事件联系</h3>${links.map(l=>`<button class="ws-link" data-unlink="${esc(l.id)}">${esc(title(l.from))} → ${labels[l.relation]} → ${esc(title(l.to))}　×</button>`).join('')}
      <label>从这个事件出发<select id="ws-from">${other.map(x=>option(x.id,x.title)).join('')}</select></label>
      <label>与当前事件的关系<select id="ws-rel">${Object.entries(labels).map(([k,v])=>option(k,v)).join('')}</select></label>
      ${input('why','联系说明','')}<button data-do="link">添加联系</button>`:''}`;
    field('kind').value=e.classification;field('visibility').value=e.visibility.mode;
    field('know').parentElement!.hidden=e.visibility.mode==='public';
    editor.scrollTop=0;
  }
  function draw(){drawQueue();drawList();drawEditor();}
  function choose(id:string,create=false){
    selected=id;adding=create;editing=false;
    drawList();drawEditor();pane(2);
  }
  function apply(){
    const old=adding?undefined:current();
    if(!value('event')||!value('course'))throw Error('请填写事件标题和经过。');
    if(!value('title'))throw Error('请填写世界线名称。');
    if(!old&&!adding)throw Error('请先选择事件。');
    const w=d.world;
    const sid=old?.source_refs[0]||w.sources.find(s=>s.id==='author')?.id||newId('author');
    const e=old?structuredClone(old):blankScene(sid);
    e.title=value('event');
    if(!old||field('note').defaultValue!==field('note').value)e.author_note=value('note');
    if(typeof e.summary==='string')e.summary=value('course');
    else{
      if(!value('result'))throw Error('请填写结果。若尚未揭晓，可注明未揭晓。');
      if(value('kind')!=='FREE'&&!value('trigger'))throw Error('倾向或必达事件需要填写起因。');
      for(const k of ['trigger','course','result','impact'] as const){
        if(value(k))e.summary[k]=value(k);else delete e.summary[k];
      }
    }
    if(!old||['day','time','end','until'].some(k=>field(k).defaultValue!==field(k).value)){
      const label=value('label');
      const generated=old&&label===old.when.label&&(label==='时间待定'||/^第 -?\d+ 天( \d\d:\d\d)?$/.test(label));
      e.when=timing(value('day')?Number(value('day')):null,value('time'),generated?'':label,value('end')?Number(value('end')):null,value('until'));
    }else if(field('label').defaultValue!==field('label').value)e.when.label=value('label')||sceneTime(e);
    e.classification=value('kind') as Scene['classification'];
    const temp={...w,entities:[...w.entities]};
    const refs=(key:string,kind:'person'|'place')=>resolveNames(temp,names(value(key)),kind,sid);
    if(!old||field('people').defaultValue!==field('people').value){
      e.entity_ids=[...e.entity_ids.filter(id=>w.entities.find(x=>x.id===id)?.kind!=='person'),...refs('people','person')];
    }
    if(!old||field('places').defaultValue!==field('places').value)e.location_ids=refs('places','place');
    const mode=value('visibility') as Scene['visibility']['mode'];
    if(!old||mode!==e.visibility.mode||field('know').defaultValue!==field('know').value){
      const known=mode==='public'?[]:refs('know','person');
      if(mode==='restricted'&&!known.length)throw Error('指定知情范围时，请填写知情人物。');
      e.visibility={mode,knower_ids:known};
    }
    if(old&&d.checks?.[old.id]){
      if(!value('day')||!value('time'))throw Error('请保留事件的日期与开始时刻。');
      d.checks[old.id]=editedTime(d.checks[old.id],old.when,e.when);
    }
    if(!w.sources.some(x=>x.id===sid))w.sources.push({id:sid,title:'工作台手稿',kind:'editorial',locator:'手写事件',notes:''});
    w.entities=temp.entities;
    if(old)w.events[w.events.indexOf(old)]=e;else w.events.push(e);
    d.pending=d.pending.filter(x=>x!==e.id);
    field('filter').value='all';field('find').value='';
    page=Math.floor(sortedEvents(w).indexOf(e)/80);
    choose(e.id);change();refreshChapters();pane(1);list.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
  }
  function checkEdit(){
    if(editing||adding)throw Error('请先应用当前事件或取消编辑。');
    if(value('text'))throw Error('输入框还有素材，请先添加或清空。');
  }
  function addText(text:string,name:string,ps=splitBook(text,name,value('method')==='write')){
    const seen=new Set(d.passages.map(p=>p.id));
    const added=ps.filter(p=>!seen.has(p.id));
    if(!added.length)throw Error('这份素材已经导入。');
    if(ps.length+d.passages.length>5000)throw Error('这份草稿的分段超过 5000，请按卷建立工作台草稿。');
    d.passages.push(...added);
    if(d.world.title==='未命名世界线'&&name!=='文字输入')field('title').value=d.world.title=name.replace(/\.[^.]+$/,'');
    drawQueue();change();status('已在本机分为 '+added.length+' 段，尚未请求模型。');
    queue.scrollIntoView({block:'nearest'});
  }
  function openPassage(p:Passage){
    ask(p.source+' · '+p.chapter,(p.error?'失败 · '+p.error+'\n\n':'')+p.body,
      ...(p.status==='done'||p.skipped?[]:[['仅整理本段',()=>prepare([p],true)] as Choice]),
      ['移除这段素材',()=>ask('移除这段素材','已生成的事件和摘录仍保留，移除后将无法从这里查看整段原文。',['确认移除',()=>{
        d.passages=d.passages.filter(x=>x!==p);change();drawQueue();
      }])]);
  }
  function projectForm(initial:string,area:DraftArea=defaultArea) {
    const form=field('form');
    form.hidden=false;
    form.innerHTML=`<label>项目名称<input id="ws-group" maxlength="60" value="${esc(initial)}"></label>
      <label>原稿可在哪些聊天中编辑<select id="ws-area">${(Object.keys(areaName) as DraftArea[])
        .filter(k=>k==='account'||shelf[k]).map(k=>option(k,areaName[k])).join('')}</select></label>
      <small>范围外的聊天只能另存副本。同名项目里的书稿仍各自保存。</small>`;
    field('area').value=area;
  }
  const picked=()=>newTicket(shelf,value('area') as DraftArea,value('group'));
  function independent(next:Draft,project:string,heading:string){
    checkDraft(next);
    ask(heading,next.world.title+' · '+next.passages.length+' 段素材。独立副本不会更改原件。',['从副本继续',()=>{
      const target=picked();
      return replace(()=>{reset(next,target);change();});
    }]);
    projectForm(project);
  }
  function importPack(text:string){
    const pack=loadWorld(text);
    ask('导入为新草稿',pack.world.title+' · '+pack.world.events.length+' 个事件。选择归属后再导入，不改原包。', ['导入新稿',()=>{
      const target=picked();
      return replace(()=>reopen(text,target));
    }]);
    projectForm(pack.world.title);
  }
  async function read(file:File){
    status('正在读取文件…');
    const text=await readSource(file);
    if(!live())return;
    status('文件已读取，确认导入前不会改动草稿。');
    if(/\.json$/i.test(file.name)){
      const env=JSON.parse(text);
      if(env?.version===1 && env.draft){
        const data=checkDraft(env.draft);
        return independent(data,data.world.title,'导入应急稿');
      }
      return importPack(text);
    }
    const title=file.name.replace(/\.[^.]+$/,'');
    const opts:Choice[]=[];
    if(ticket.base || dirty || d.passages.length || d.world.events.length)
      opts.push(['追加到当前草稿',()=>{checkEdit();addText(text,file.name);}]);
    ask('这份书稿放在哪里？',file.name+' · 仅导入原文，不会调用模型。选择新稿会和正在编辑的内容分开。',...opts,['导入新稿',()=>{
      const target=picked();
      const parts=splitBook(text,file.name,value('method')==='write');
      if(!parts.length)throw Error('没有可导入的原文。');
      if(parts.length>5000)throw Error('这份书稿超过 5000 段，请先分卷。当前草稿未变。');
      return replace(()=>{reset(emptyWorld(),target);addText(text,file.name,parts);});
    }]);
    projectForm(title);
  }

  const autoDeep=()=>count===0&&deep;
  function storageNote(){
    return '会保存整份书稿、引文和进度到'+draftLabel()+'「'+ticket.project+'」· '+areaName[ticket.area]+
      (ticket.base?'，仅更新这份草稿。':'，使用独立新稿。')+
      '模型结果先暂存在本机，核对存盘后清理。网络中断或结果未知会停止，不会自动重发。收起后在本页继续，关页或刷新会中断。';
  }
  function prepare(items:Passage[],targeted=false){
    checkEdit();
    if(!items.length)return;
    if(needsSave)throw Error('成果还未确认保存，请先只补存或导出。');
    const selectedParts=new Set(items),all=new Set(d.passages);
    if(selectedParts.size!==items.length||items.some(p=>p.skipped||p.status==='done'||!all.has(p)))throw Error('处理范围已变，请重新选择。');
    if(items.length>5000)throw Error('一次最多整理 5000 段。请先选择较少的段数。');
    const withSynthesis=!targeted&&autoDeep()&&d.passages.every(p=>p.status==='done'||selectedParts.has(p));
    const dest=modelChoices().find(x=>x.id===model);
    if(!dest)throw Error('请选择可用模型。');
    const chars=items.reduce((n,p)=>n+p.body.length,0);
    const previewLines=items.length>18?[...items.slice(0,12),'……',...items.slice(-3)]:items;
    const plan=extractionPlan(items.length,withSynthesis);
    const route=studioRoute(model);
    ask('确认发送给模型',[
      dest.label+' · '+items.length+' 段 · 原文 '+chars.toLocaleString()+' 字符',
      route.note,
      targeted?'保留已成功的结果，只处理本次选中的段落。':'',
      '预计提取 '+plan.base+' 次。每段最多 3 次（含适用的文字替代、限流或格式重试），同时最多 2 路。',
      withSynthesis?'所有段落成功后才自动深度合成，按线索另需 0–15 批，每批最多 3 次。':'本轮不自动合成。',
      '合计最多 '+plan.max+' 次请求。每段会附带基准日和最多 220 字的相邻上下文。',
      estimateRunCost(dest.label,chars+items.length*route.prefix,items.length).note+' 仅估算基础提取，额外尝试和后续合成可能另行计费。没有报价时费用未知。',
      storageNote()+' 开始前、每 8 段、每批合成后和结束时保存进度。',
      items.some(p=>p.status==='failed')?'包含上次失败的段落。请先核对用量，重新发送可能重复计费。':'',
      ...previewLines.map(p=>typeof p==='string'?p:p.source+' · '+(p.creative?'创作 · ':'提取 · ')+p.chapter+' · 字符 '+(p.offset+1)+' 起'+(p.identity?' · '+p.identity.from+' 记为 '+p.identity.as:'')),
      '请确认有权交给该模型处理。生成内容只进入待核对草稿。',
    ].filter(Boolean).join('\n'),['开始整理',()=>processBook(items,withSynthesis,plan.max,dest.label,route.fingerprint)]);
  }

  function synthesize(){
    checkEdit();
    if(needsSave)throw Error('请先只补存或导出，不必重新合成。');
    const ds=dossierStats(d.dossier);
    if(!ds.total)throw Error('请先勾选深度模式整理书稿，积累设定线索。');
    if(!hasUnsynthesizedDossier(d)&&!d.synthesis)throw Error('本版线索已完成合成，不需要重复请求。');
    const plan=synthesisSummary(d),stages=plan.remaining,max=stages*attemptsPerUnit;
    const dest=stages?modelChoices().find(x=>x.id===model):{label:'本地合并'};
    if(!dest)throw Error('请选择可用模型。');
    const route=stages?studioRoute(model):undefined;
    ask('深度合成母世界包要素',[
      dest.label+' · '+ds.characters+' 人物、'+ds.orgs+' 组织、'+ds.relations+' 关系、'+ds.systems+' 体系线索。',
      route?.note??'',
      '共 '+plan.total+' 批，可直接复用 '+plan.ready+' 批。还需至多 '+stages+' 批，每批最多 3 次，合计最多 '+max+' 次请求。',
      plan.invalid?'其中 '+plan.invalid+' 批已有结果无法校验，确认后会重新请求，可能再次计费。':'',
      plan.excluded?'另有 '+plan.excluded+' 条线索超过合成上限，会保留在草稿中。':'',
      d.passages.some(p=>p.status!=='done')?'仍有未处理或已略过的段落。本次只合成已有线索。':'',
      stages?estimateRunCost(dest.label,JSON.stringify(d.dossier).length+stages*(route?.prefix??0),stages).note+' 费用以实际用量为准。没有报价时费用未知。':'只校验并合并，不请求模型。',
      stages?'仅发送累计设定线索、世界名和相关人名，不发送整本小说。'+storageNote():'合并完成后保存到'+draftLabel()+'。',
    ].join('\n'),['开始深度合成',()=>processBook([],true,max,dest.label,route?.fingerprint)]);
  }

  async function checkpoint(units:string[],manual=false){
    dirty=true;
    try{
      if(!live())throw Error('账号或聊天已变化。');
      const saved=await saveDraft(shelf,ticket,d);
      ticket.base=saved;
      showTicket();
      if(!live())throw Error('账号或聊天已变化。');
      dirty=false;
      await lastWork?.settle(units);
      needsSave=false;
      if(manual)work?.save();
    }catch(e){
      needsSave=true;
      if(live()){showTicket();drawQueue();}
      if(manual)throw e;
      throw Error('暂停整理。'+String((e as Error).message)+' 不会重新调用模型。');
    }
  }

  async function processBook(items:Passage[],synthesis:boolean,max:number,label:string,fingerprint?:string){
    const routeCurrent=()=>{
      if(!max)return true;
      try{return studioRoute(model).fingerprint===fingerprint;}catch{return false;}
    };
    if(!routeCurrent())throw Error('整理连接或后台预设已变，未发送，请重新确认。');
    if(needsSave)throw Error('请先补存本页成果，不需要再请求模型。');
    if(pageBusy()||engine.isBusy()||engine.status.phase==='reconciling')throw Error('请等待当前回合结束。');
    const center=monitorCenter(host);
    if(center?.current&&!center.current.entry.ended)throw Error('运行监控中仍有任务，请稍后重试。');
    const ac=controller=new AbortController(),camp=host.getCampaign(),draft=d;
    const current=()=>routeCurrent()&&live()&&d===draft&&host.getCampaign()===camp&&(!max||modelChoices().some(o=>o.id===model&&o.label===label));
    const steps=lastWork=new WorkSteps(owner,'novel:'+ticket.id,ac.signal,current,max);
    const rec=center?.begin({id:newId('studio'),op:'studio',started:Date.now(),messages:camp?.manifest.length??0,revision:camp?.revision??0,pack:camp?.packVersion??''});
    const before=d.pending.length, useDeep=deep;
    const completed:string[]=[], invalid:string[]=[];
    let n=0, note='', failed=0, saved=0, batches=0, synthesizing=false,ended=false,ok=false;
    let synthStage:SynthesisStage|undefined,totalBatches=0,applied=false;
    const started=Date.now(),hold=gate=steps.hold=new DispatchHold();
    work=registerPageTask('studio',host,{
      valid:()=>live()&&d===draft,open:restore,toggle,stop:()=>ac.abort(),
      snapshot:()=>{
        const counts=steps.counts();
        return {...counts,kind:synthesizing||!items.length?'synthesis':'extract',started,limit:max,
          phase:localPhase(counts,!ended,hold.paused,ac.signal.aborted,needsSave,ok||applied&&!dirty),
          total:items.length,done:n-failed,failed,saved:Math.max(saved,needsSave?0:counts.states.succeeded_valid??0),batches,totalBatches,synthStage};
      },
    });
    steps.onDispatch=work.save;
    const save=async()=>{
      await steps.settle(invalid.splice(0),false);
      await checkpoint(completed);
      saved+=completed.length;
      completed.length=0;
    };
    status('正在确认起点和存储位置…');lock();
    try{
      if(!current())throw Error('模型或聊天已切换，请重新确认。');
      await checkpoint([]);
      ac.signal.throwIfAborted();
      const send=max?await openAI(ac.signal,rec,{model,mode:'json'}):undefined;
      if(items.length){
        const stats=await runAutoExtraction(d,items,ac.signal,(messages,p)=>
          steps.request('passage',[p.id],messages,
            bill=>send!('studio_ai',messages,useDeep?6144:4608,undefined,undefined,bill),checkReply),
        (p,s)=>{
          if(s!=='start'){
            n++;if(s!=='ok')failed++;dirty=true;
            (s==='ok'?completed:invalid).push(p.id);
            rec?.add('studio_check',s==='ok'?'ok':'failed',s==='ok'?p.count+' 个事件':'本段未完成');
            const bar=dialog.querySelector<HTMLProgressElement>('progress');
            if(bar)bar.value=d.passages.filter(x=>x.status==='done').length;
            if(n%4===0)drawList();
          }
          status('已处理 '+n+' / '+items.length+' · '+p.chapter+' · '+steps.summary());
        },{hold,deep:useDeep,checkpointEvery:8,onCheckpoint:save});
        note=stats.succeeded+' 段成功，'+stats.failed+' 段失败。';
        if(stats.failed || stats.pausedReason)throw Error(note+'失败段落可单独核对。未自动合成。');
      }
      if(synthesis&&(!items.length||d.passages.every(p=>p.status==='done'))&&(hasUnsynthesizedDossier(d)||d.synthesis)){
        synthesizing=true;
        const result=await synthesizeNovelDeepPack(d,ac.signal,(messages,stage,id)=>
          steps.request(stage,[id],messages,bill=>send!('studio_ai',messages,6144,undefined,undefined,bill),raw=>parseStage(raw,stage)),
          (stage,n,total)=>status(stage+' '+n+' / '+total+' · '+steps.summary()),{
            hold,onBatch:(s,_,total)=>{synthStage=s;totalBatches=total;work?.save();},
            onCheckpoint:async id=>{completed.push(id);batches++;await save();work?.save();},
            onReuse:()=>{steps.reused++;batches++;},
          });
        synthStage=undefined;applied=true;
        await checkpoint([]);
        note+='合成完成 · '+result.charactersUpdated+' 人物 / '+result.orgsUpdated+' 组织 / '+result.relationsWritten+' 关系。';
      }
      if(steps.reason)throw Error(steps.reason);
      ok=true;
      rec?.finish({outcome:'committed',notes:[steps.summary(),'草稿保存已确认，未改动聊天'],revision:camp?.revision??0});
      status(note+draftLabel()+'已保存 · '+steps.summary());
    }catch(e){
      let reason=ac.signal.aborted?'已停止接收。已发出的请求仍可能计费。':clean((e as Error).message);
      if(live()&&d===draft&&!needsSave&&dirty)try{await save();}catch(error){reason=clean((error as Error).message);}
      rec?.finish({outcome:ac.signal.aborted?'cancelled':'failed',where:'studio_ai',reason,notes:[steps.summary()],revision:camp?.revision??0});
      status(reason+' · '+steps.summary()+(needsSave?' · 请先补存或导出':' · 请从最近确认的进度继续'),true);
    }finally{
      ended=true;gate=undefined;controller=undefined;work.finish();
      if(live()){
        const first=d.pending[before];
        if(first)selected=first;
        field('filter').value='all';field('find').value='';page=0;
        if(first)page=Math.floor(sortedEvents(d.world).findIndex(e=>e.id===first)/80);
        drawSummary();draw();
        if(needsSave||failed)pane(0);
        else if(first){pane(1);list.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});}
      }
    }
  }

  function audit(){
    checkEdit();
    const e=current(),dest=modelChoices().find(o=>o.id===model);
    if(!e||!hasEstimate(d.checks?.[e.id]))throw Error('请先选择含推定时间的事件。');
    if(!dest)throw Error('请选择可用的整理模型。');
    const route=studioRoute(model),review=timeReviewMessages(d,e),draft=d;
    const unchanged=()=>live()&&draft===d&&e===current()&&route.fingerprint===studioRoute(model).fingerprint&&
      JSON.stringify(review)===JSON.stringify(timeReviewMessages(d,e));
    ask('检修「'+e.title+'」的时间',dest.label+' · '+route.note+' 最多 1 次请求，可能计费。\n\n只发送当前事件摘要、时间来源标记、基准日、已有短引文和前后各一条事件的标题与时间。检修建议需你采纳，原文和手动修改的部分保留。',[
      '开始检修',async()=>{
        if(engine.isBusy()||engine.status.phase==='reconciling')throw Error('请等待当前回合结束。');
        if(!unchanged())throw Error('资料、连接或预设已变，请重新确认。');
        if(modelChoices().find(o=>o.id===model)?.label!==dest.label)throw Error('模型已切换，请重新确认。');
        const center=monitorCenter(host),camp=host.getCampaign();
        if(center?.current&&!center.current.entry.ended)throw Error('运行监控中仍有任务，请稍后重试。');
        const rec=center?.begin({id:newId('studio'),op:'studio',started:Date.now(),messages:camp?.manifest.length??0,revision:camp?.revision??0,pack:camp?.packVersion??''});
        const ac=controller=new AbortController();
        status('正在检修事件时间…');lock();
        try{
          const send=await openAI(ac.signal,rec,{model,mode:'json'});
          if(!unchanged()||host.getCampaign()!==camp)ac.abort();
          ac.signal.throwIfAborted();
          const raw=await send('studio_time',review,768);
          if(!unchanged()||host.getCampaign()!==camp)ac.abort();
          ac.signal.throwIfAborted();
          const result=readTimeReview(raw,e,d.checks![e.id]);
          const from=sceneTime(e),to=sceneTime({...e,when:result.when});
          const options:Choice[]=from===to?[]:[['采纳到草稿',()=>{
            if(!unchanged())throw Error('资料、连接或预设已变，旧建议已失效。');
            e.when=result.when;d.checks![e.id]=result.check;
            field('filter').value='all';field('find').value='';
            page=Math.floor(sortedEvents(d.world).indexOf(e)/80);
            choose(e.id);change();status('已采纳到草稿 · 时间来源标记保留');
          }]];
          ask('时间检修建议',from+(from===to?' · 建议保留原时间':' → '+to)+'\n'+result.reason,...options);
          rec?.finish({outcome:'committed',notes:['建议仅供核对，未改动聊天'],revision:camp?.revision??0});
          status('检修完成 · 草稿尚未改动');
        }catch(e){
          rec?.finish({outcome:ac.signal.aborted?'cancelled':'failed',where:'studio_time',reason:clean((e as Error).message),notes:[],revision:camp?.revision??0});
          if(ac.signal.aborted)status('已停止检修，草稿未改动。');else throw e;
        }finally{controller=undefined;}
      }]);
  }
  function publish(){
    if(needsSave)throw Error('请先只补存或导出应急草稿，核对本轮成果。');
    checkEdit();
    if(!d.world.events.length&&!d.world.sandbox)throw Error('请先写下事件，或导入素材后点击 AI 整理。');
    if(d.pending.length){
      field('filter').value='review';field('find').value='';page=0;drawList();pane(1);
      throw Error('还有 '+d.pending.length+' 个 AI 事件待核对。可逐条应用或批量核对。');
    }
    const text=encodeWorld(d);
    const result=validatePackText(text);
    if(!result.loaded||!result.ok){
      ask('需要修正 · '+result.errors.length+' 项',result.errors.slice(0,16).map(x=>{
        const match=x.path.match(/^\/events\/(\d+)/);
        const event=match?d.world.events[Number(match[1])]:undefined;
        return (event?event.title+' · ':'')+x.path+' '+(x.message.includes('within coverage')?'超出原包时间。可在素材栏勾选「按新增事件扩展时间范围」。':x.message);
      }).join('\n'));
      return;
    }
    const pack=result.loaded,w=pack.pack;
    const dp=deepPackStats(d.world);
    const missing=w.events.filter(e=>!e.when.earliest).length,unfinished=d.passages.filter(p=>p.status!=='done').length;
    const info=[w.title+'  v'+w.pack_version,w.events.length+' 个事件 · '+w.entities.length+' 个实体 · '+w.edges.length+' 条联系',
      d.passages.some(p=>p.skipped)?'手动略过了 '+d.passages.filter(p=>p.skipped).length+' 段。':'',
      chapterList(d).some(c=>c.unmatched)?'有引文缺失或未匹配的段落。可返回逐章清单定位核对。':'',
      dp.hasDeepContent?'深度世界要素 · '+dp.people+' 个人物（含 '+dp.profiledPeople+' 份常态/心智）· '+dp.orgs+' 个组织 · '+dp.relations+' 组关系 · '+dp.combatNodes+' 条战斗/战略节点 · '+dp.hints+' 条世界法则':'',
      hasUnsynthesizedDossier(d)?'提示：草稿中有新累计的深度设定线索尚未合成。可返回点击「深度合成母世界包要素」进一步补全人物常态、组织与关系网，也可直接导出当前版本。':'',
      missing?missing+' 个时间待定的事件只作背景参考，不会按时间自动推进。':'',
      unfinished?unfinished+' 段尚未处理，导出只包含已整理的事件。':'',
      d.expand?'已允许向前或向后扩展原包时间。初始状态将沿用原包的事实，请核对前传是否适用。':'',
      ...result.warnings.slice(0,5).map(x=>x.path+' '+x.message),
      d.checks?'含推定时间的事件有 '+w.events.filter(e=>hasEstimate(d.checks?.[e.id])).length+' 个。导出或入库时，时间来源标记单独保存，接入同步后同一账户可跨设备核对。历史包只含排好的时间。':'',
      '将生成独立历史包。不会改动现有聊天、人物记忆或绑定。书稿全文及工作台提取的引文不随新包导出。'].filter(Boolean).join('\n\n');
    ask('通过校验',info,
      ['下载历史包',async()=>{downloadPack(w.title,text);rememberPackage('download');status('已请求下载 .canon.json，可从「打开」重新编辑'+await remember(text));}],
      ['预览世界线',()=>{
        dialog.close();
        try{actions.preview(pack,()=>{if(live())dialog.showModal();else dialog.remove();});}
        catch(e){dialog.showModal();throw e;}
      }],
      ['存入母世界包库',async()=>{
        const saved=await saveMotherPack(text,{title:w.title,sourceKind:'studio',owner});
        if(!saved.ok){
          ask('存入母世界包库失败',saved.errors.join('\n'));
          status('存入母世界包库失败，请先修正校验问题。',true);
          return;
        }
        rememberPackage('mother');
        const notice=await remember(text);
        if(!d.passages.length && !d.dossier && !d.synthesis && !ticket.base)dirty=false;
        actions.refresh();
        if(!live())return;
        const detail=saved.deduplicated
          ?'当前账号的「母世界包库」中已有完全一致的历史包（已自动去重并同步元数据）。'
          :'已存入当前账号的「母世界包库」（可单世界游玩，也可直接用于多世界合流）。';
        ask('已存入母世界包库',detail+'\n\n标题：'+saved.meta.title+'\n事件：'+saved.meta.eventCount+' 个 · 实体：'+saved.meta.entityCount+' 个');
        status((saved.deduplicated?'母世界包库已去重同步':'已存入母世界包库 · 可单世界开局或多世界合流')+notice);
      }],
      ['存入历史包库',async()=>{
        const checked=engine.previewPack(text);
        if(!checked.summary||!checked.ok)throw Error('引擎校验未通过。');
        await saveToLibrary(text,checked.summary);
        rememberPackage('library');
        const notice=await remember(text);
        if(!d.passages.length && !d.dossier && !d.synthesis && !ticket.base)dirty=false;
        actions.refresh();
        if(!live())return;
        const canBind=!!host.chatId()&&!host.getCampaign()&&!host.isGroup()&&actions.configured();
        const options:Choice[]=canBind?[['进入启用向导',()=>replace(()=>{close();actions.start(text);})]]:[];
        ask('已存入历史包库',canBind?'可在当前聊天进入启用向导，或稍后从扩展设置选择此包。':'已有对话保持原样。请在单人新聊天中配置分析连接，然后在历史包库选择「用此包启用」。',...options);
        status('已存入历史包库 · 本局未改动'+notice);
      }]);
  }
  function review(){
    const ids=new Set(visible().filter(e=>d.pending.includes(e.id)).map(e=>e.id));
    if(!ids.size)throw Error('当前筛选结果中没有待核对事件。');
    const events=d.world.events.filter(e=>ids.has(e.id));
    const risky=events.filter(e=>d.proof[e.id]?.offset<0&&!d.proof[e.id].creative);
    if(risky.length){
      ask('有 '+risky.length+' 条引文未匹配','请在事件详情中核对原文，再单独确认或删除。',['查看第一条',()=>choose(risky[0].id)]);
      return;
    }
    const titles=new Map(d.world.events.map(e=>[e.id,e.title]));
    const reviewText=events.map(e=>{
      const summary=typeof e.summary==='string'?e.summary:[e.summary.trigger,e.summary.course,e.summary.result,e.summary.impact].filter(Boolean).join(' ');
      const proof=d.proof[e.id];
      const links=d.world.edges.filter(x=>x.to===e.id).map(x=>titles.get(x.from)+' → '+labels[x.relation]+' → '+e.title);
      return [sceneTime(e)+' · '+e.title,d.checks?.[e.id]?checkLabel(d.checks[e.id]):'',entities([...e.entity_ids,...e.location_ids]),
        e.visibility.mode==='public'?'公开':'非公开',summary,...links,proof?.creative?'设想扩写':'摘录 · '+proof?.quote].filter(Boolean).join('\n');
    });
    ask('核对筛选中的 '+ids.size+' 个事件',reviewText.join('\n\n'),
      ['确认这 '+ids.size+' 条',()=>{d.pending=d.pending.filter(id=>!ids.has(id));field('filter').value='all';change();draw();}]);
  }
  function describe(row:DraftRow){
    return row.title+' · '+row.project+' · '+(fits(shelf,row)?areaName[row.area]:'其他聊天或世界')+
      ' · '+row.passages+' 段 / '+row.events+' 个事件 · #'+row.id.slice(-6);
  }
  function loadCopy(label:string,source:Draft,project:string){
    const copy=checkDraft(structuredClone(source));
    upgradeDraft(copy);
    independent(copy,project,label+' · 原件只读');
  }
  async function library(){
    let rows:DraftRow[]=[],notice='';
    try {rows=await draftRows(shelf);}catch{notice='目录读取失败，请检查网络或账号。可以先查看本机应急稿。';}
    if(!live())return;
    const opts:Choice[]=[];
    const show=(row:DraftRow)=>{
      const controls:Choice[]=[['从副本打开',async()=>{
        const data=await readDraft(shelf,row);
        if(live()) loadCopy('独立副本',data,row.project);
      }]];
      if(fits(shelf,row))controls.push(['继续编辑',async()=>{
        const data=await readDraft(shelf,row);
        if(!live())return;
        const n=upgradeDraft(data);
        return replace(()=>{
          reset(data,editTicket(shelf,row));
          if(n){dirty=true;status('已补齐 '+n+' 条时间，请核对后保存。');}
        });
      }]);
      ask('查看草稿',describe(row)+'\n保存于 '+new Date(row.saved).toLocaleString()+
        (fits(shelf,row)?'。':'。\n这份稿子属于其他聊天或世界，只能从副本继续。'),...controls);
    };
    function styleList(){
      const buttons=find('.ws-options');
      buttons.classList.add('ws-rows');
      buttons.querySelector('.ws-primary')?.classList.remove('ws-primary');
    }
    const list=(filter:string)=>{
      const shown=rows.filter(r=>!filter||r.project===filter);
      ask('草稿目录',filter||'全部项目 · 最近保存的排在前面',...shown.map(r=>[describe(r),()=>show(r)] as Choice));
      styleList();
    };
    if(rows.length)opts.push(['查看全部草稿（'+rows.length+'）',()=>list('')]);
    const projects=new Map<string,DraftRow[]>();
    for(const row of rows){
      const group=projects.get(row.project)??[];
      group.push(row);
      projects.set(row.project,group);
    }
    for(const [project,group] of projects){
      opts.push([project+' · '+group.length+' 份',()=>group.length===1?show(group[0]):list(project)]);
    }
    opts.push(['旧版与应急草稿',async()=>{
      const legacy=await legacyDrafts(owner);
      let copies:Awaited<ReturnType<typeof recoveryRows>>=[];
      try{copies=await recoveryRows(shelf,rows);}catch{legacy.issues.push('无法检查本机保存点');}
      if(!live())return;
      const items:Choice[]=legacy.items.map(x=>[x.label+' · '+x.draft.world.title,()=>loadCopy(x.label,x.draft,x.draft.world.title)]);
      for(const copy of copies){
        const label=copy.local?'本机应急稿':'本机记录的另一个版本';
        items.push([label+' · '+describe(copy.row),async()=>{
          const data=await copy.read();
          if(live())loadCopy(label,data,copy.row.project);
        }]);
      }
      ask('旧版与应急草稿',[(items.length?'只读保留原件。请核对内容后从副本继续。':'没有找到可用的旧版或应急稿。'),...legacy.issues].join('\n'),...items);
      styleList();
    }],['从历史包或文件导入',()=>{
      const entries=listLibrary();
      ask('从历史包导入','只生成独立草稿，保留已有历史包。',...entries.map(x=>[x.title+' · '+x.version+' #'+x.hash.slice(0,8),async()=>{
        const text=await loadFromLibrary(x);
        if(!live())return;
        const pack=validatePackText(text);
        if(pack.loaded?.hash!==x.hash)throw Error('资料包文件已变化，未导入。');
        importPack(text);
      }] as Choice),['选择文件',()=>field('file').click()]);
    }]);
    ask('打开 · '+draftLabel(),notice || (rows.length?'选择项目查看草稿。切换前会提醒保留未保存的内容。':'还没有新稿。旧稿可从下方只读打开。'),...opts);
    styleList();
  }
  function saveAs(copy:boolean){
    checkEdit();
    const active=ticket;
    const save=async(mode:'current'|'new')=>{
      if(mode==='new')ticket=picked();
      showTicket();
      await checkpoint([...d.passages.filter(p=>p.status==='done').map(p=>p.id),...Object.keys(d.synthesis??{})],true);
      drawQueue();status(draftLabel()+'已保存 · '+ticket.project+' · #'+ticket.id.slice(-6)+' · 从「打开」继续');
    };
    const msg='保存书稿、引文和处理进度。'+(shelf.server?'写入当前酒馆账号。':'仅保留在当前浏览器。')+'不会改动聊天。';
    if(active.base && !copy){
      ask('更新当前草稿',describe(active.base)+'\n'+msg+'确认后只更新这一份，发现其他页面的新版本会停止。',
        ['另存副本',()=>saveAs(true)],['确认更新本稿',()=>save('current')]);
    }else{
      ask(copy?'另存副本':'保存新草稿',msg+(copy?'保存后继续编辑副本。':''),[copy?'保存为副本':'保存为新草稿',()=>save('new')]);
      projectForm(ticket.project==='未命名世界线'?projectName():ticket.project,ticket.area);
    }
  }
  function browse(filter:'brief'|'readings'){
    page=0;field('filter').value=filter;field('find').value='';drawList();pane(1);list.scrollTop=0;
  }
  const controls:Record<string,()=>unknown>={
    atlas:()=>openAtlas(host,engine,next=>replace(()=>{reset(next);change();})),
    brief:()=>browse('brief'),readings:()=>browse('readings'),
    close:()=>replace(close),reset:()=>{
      ask('新建独立草稿','选好项目后开始，原来保存的草稿仍能从「打开」找回。',['开始新稿',()=>{
        const target=picked();
        return replace(()=>reset(emptyWorld(),target));
      }]);
      projectForm('');
    },load:library,copy:()=>saveAs(true),
    saveOnly:async()=>{
      if(!needsSave)return;
      checkEdit();
      await checkpoint([...d.passages.filter(p=>p.status==='done').map(p=>p.id),...Object.keys(d.synthesis??{})],true);
      drawQueue();status(draftLabel()+'补存成功，未调用模型。');
    },
    rescue:()=>ask('导出应急草稿','含书稿、引文、处理进度和已合成的批次，请私下保管。不是可直接启用的历史包。',['下载文件',()=>{
      downloadPack(d.world.title,JSON.stringify({version:1,draft:d}),'.worldloom-draft.json');
      status('已请求下载。请确认文件完整后再离开。');
    }]),
    save:()=>saveAs(false),
    choose:()=>field('file').click(),paste:()=>{addText(value('text'),'文字输入');field('text').value='';},
    add:()=>guard(()=>choose(selected,true)),apply,cancel:()=>{choose(selected);pane(1);status('已取消这次编辑');},
    review:()=>{checkEdit();review();},publish,audit,synthesize,
    extract:()=>prepare(batch()),retry:()=>{const f=d.passages.filter(p=>p.status==='failed'&&!p.skipped);prepare(count===0?f:f.slice(0,count),true);},
    prev:()=>{page--;drawList();list.scrollTop=0;},next:()=>{page++;drawList();list.scrollTop=0;},
    delete:()=>ask('删除事件','「'+current()!.title+'」和它的连线将从草稿移除。',['确认删除',()=>{
      removeScene(d,selected);choose(sortedEvents(d.world)[0]?.id||'');change();drawQueue();pane(1);
    }]),
    link:()=>{
      if(editing)throw Error('请先应用当前事件的修改。');
      connect(d.world,value('from'),selected,value('rel') as PackEdge['relation'],value('why'));
      change();refreshChapters();drawEditor();editor.scrollTop=editor.scrollHeight;
    },
    source:()=>{
      const e=current()!,proof=d.proof[e.id];
      const source=e.source_refs.map(id=>d.world.sources.find(x=>x.id===id)).find(Boolean);
      const p=d.passages.find(x=>x.eventIds?.includes(e.id))??d.passages.find(x=>!x.eventIds&&x.hash===proof.hash&&!!x.creative===!!proof.creative&&(proof.offset>=0?proof.offset>=x.offset&&proof.offset<x.offset+x.body.length:source?.locator===x.chapter+' · 字符 '+(x.offset+1)));
      if(!p)throw Error('未找到该段素材。');
      ask(p.chapter,p.body);
    }
  };
  dialog.onclick=ev=>{
    const b=(ev.target as Element).closest('button');
    if(!b)return;
    const t=b.dataset;
    if(gate&&(t.do==='close'||t.do==='fold')){fold();return;}
    if(t.do==='tasks'){openTasks(host,engine);return;}
    if(t.do==='pause'){toggle();return;}
    if(t.do==='stop'){controller?.abort();return;}
    if(t.do==='close' && !live()){close();return;}
    void run(()=>{
      if(t.action!==undefined){
        const next=choices[Number(t.action)]?.[1];dismiss();return next?.();
      }
      if(t.chFix!==undefined){
        const index=Number(t.chFix),chapter=chapterList(d)[index];if(!chapter)return;
        chapters.selected=index;chapters.part=0;
        return prepare(failedParts(chapter),true);
      }
      if(t.chName!==undefined)return nameChapter(Number(t.chName));
      if(t.chSkip!==undefined){
        checkEdit();
        const p=d.passages[Number(t.chSkip)];if(!p||p.status==='done')return;
        p.skipped=!p.skipped;change();drawQueue();return;
      }
      if(t.chEvidence!==undefined){
        const part=chapterList(d).flatMap(c=>c.parts).find(p=>p.index===Number(t.chEvidence));
        const id=part?.target;
        if(id)return guard(()=>choose(id));
        return;
      }
      if(t.chOpen!==undefined||t.chapters!==undefined||t.chunks!==undefined){
        if(t.chOpen!==undefined){chapters.selected=chapters.selected===Number(t.chOpen)?-1:Number(t.chOpen);chapters.part=0;}
        if(t.chapters!==undefined){chapters.page=Number(t.chapters);chapters.selected=-1;}
        if(t.chunks!==undefined)chapters.part=Number(t.chunks);
        refreshChapters(false);return;
      }
      if(t.do)return controls[t.do]?.();
      if(t.expand){
        checkEdit();
        return openAtlas(host,engine,next=>{reset(next,ticket);change();status('补全已加入草稿 · 尚未导出或应用到聊天');},{hash:t.expand,base:d});
      }
      if(t.pane!==undefined)return pane(Number(t.pane));
      if(t.id)return guard(()=>choose(t.id!));
      if(t.part!==undefined)return openPassage(d.passages[Number(t.part)]);
      if(t.unlink)return guard(()=>ask('移除联系',b.textContent||'',['确认移除',()=>{
        d.world.edges=d.world.edges.filter(x=>x.id!==t.unlink);change();refreshChapters();drawEditor();
      }]));
    });
  };
  dialog.oncancel=ev=>{ev.preventDefault();if(gate)fold();else if(busy)controller?.abort();else if(!layer.hidden)dismiss();else replace(close);};
  field('file').onchange=()=>{
    const file=field('file').files?.[0];field('file').value='';
    if(file)void run(()=>read(file));
  };
  dialog.onchange=ev=>{
    const id=(ev.target as HTMLInputElement).id;
    if(id==='ws-title'&&d.synthesis)drawQueue();
    else if(d.lastPackage&&['ws-title','ws-origin','ws-desc','ws-version','ws-expand'].includes(id))refreshChapters();
  };
  dialog.oninput=ev=>{
    const el=ev.target as HTMLInputElement;
    if(editor.contains(el)&&!['ws-from','ws-rel','ws-why'].includes(el.id)){
      editing=true;showTicket();status('事件正在编辑 · 请应用修改');
      if(el.id==='ws-visibility')field('know').parentElement!.hidden=el.value==='public';
    }
    switch(el.id){
      case 'ws-ch-query':chapters.query=el.value;chapters.page=0;refreshChapters(false);break;
      case 'ws-ch-filter':chapters.filter=Number(el.value);chapters.page=0;refreshChapters(false);break;
      case 'ws-title':d.world.title=el.value.trim();change();break;
      case 'ws-origin':d.world.calendar.origin_label=el.value.trim();change();break;
      case 'ws-desc':d.world.description=el.value.trim();change();break;
      case 'ws-version':d.world.pack_version=el.value.trim();change();break;
      case 'ws-expand':d.expand=el.checked;change();break;
      case 'ws-deep':deep=el.checked;rememberSettings();break;
      case 'ws-method':rememberSettings();break;
      case 'ws-model':model=el.value;rememberSettings();break;
      case 'ws-count':count=Number(el.value);rememberSettings();drawQueue();break;
      case 'ws-find':case 'ws-filter':page=0;drawList();list.scrollTop=0;break;
    }
  };
  document.body.append(dialog);dialog.showModal();reset(initial||d);if(initial)change();
}
