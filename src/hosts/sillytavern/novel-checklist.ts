import {chapterFilters,chapterList,matchesChapter,packageState,type Chapter} from './novel-chapters';
import type {Draft} from './world-draft';
import {synthesisNames,synthesisSummary,hasUnsynthesizedDossier} from './world-novel-deep';

const esc=(s:unknown)=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const perPage=8;
export const chapterView=()=>({filter:0,page:0,query:'',selected:-1,part:0});
export type ChapterView=ReturnType<typeof chapterView>;
export function deepProgress(d:Draft,unsaved:boolean){
  const s=synthesisSummary(d);
  const merged=!hasUnsynthesizedDossier(d)&&!d.synthesis;
  const label=merged?(unsaved?'已合成，待补存':'已合成到草稿'):s.total?
    (unsaved?'本页暂有 ':'可复用 ')+s.ready+' / '+s.total+' 批'+(s.ready===s.total?' · 待校验合并':' · 合成未完成'):'只需本地合并';
  return `<div id="ws-deep-progress"><strong>${label}</strong>
    ${[...s.groups].map(([k,g])=>`<small>${synthesisNames[k]}　${merged?g.total:g.ready} / ${g.total} 批${g.deferred?' · '+g.deferred+' 批等人物结果再核对':''}</small>`).join('')}
    ${s.invalid?'<small>有 '+s.invalid+' 批原结果格式不符，需重新核对。</small>':''}
    ${s.excluded?'<small>有 '+s.excluded+' 条线索超出本轮合成上限，仍保留在草稿中。</small>':''}
    </div>`;
}
function chapterDetails(c:Chapter,view:ChapterView,packed:string){
  const pending=c.parts.filter(t=>t.passage.status!=='done');
  const choice=pending.find(t=>t.passage.identity)?.passage.identity;
  view.part=Math.max(0,Math.min(view.part,Math.ceil(c.parts.length/perPage)-1));
  const start=view.part*perPage;
  return `<div class="ws-ch-parts">
  ${pending.length?`<button data-ch-name="${c.index}">${choice?'本章区分为 '+esc(choice.as):'区分本章同名人物'}</button>`:''}
  ${c.parts.slice(start,start+perPage).map((p,i)=>`<div>
    <button data-part="${p.index}">第 ${start+i+1} 段 · ${p.label}${p.unmatched?' · 引文缺失或不符':''}
    ${p.pending.length?' · '+p.pending.length+' 待核对':p.ids.length&&!p.unmatched?' · '+(packed||'已核对，保留在草稿'):''}</button>
    ${p.target?`<button data-ch-evidence="${p.index}">定位事件</button>`:''}
    ${p.passage.status!=='done'?`<button data-ch-skip="${p.index}">${p.passage.skipped?p.passage.status==='failed'?'恢复为失败段':'恢复待办':'略过此段'}</button>`:''}
  </div>`).join('')}
  ${c.parts.length>perPage?pager('chunks',view.part,c.parts.length):''}</div>`;
}
function pager(kind:string,n:number,total:number){
  return `<div class="ws-ch-pages">
    <button data-${kind}="${n-1}" ${n?'':'disabled'}>上一页</button>
    <small>${n+1} / ${Math.ceil(total/perPage)}</small>
    <button data-${kind}="${n+1}" ${(n+1)*perPage<total?'':'disabled'}>下一页</button></div>`;
}
export function renderChapters(root:HTMLElement,d:Draft,view:ChapterView,rebuild=true){
  const chapters=chapterList(d),packed=packageState(d);
  const skipped=chapters.reduce((n,c)=>n+c.skipped,0);
  if(rebuild)root.innerHTML=`<div class="ws-ch-line"><strong>逐章清单 · ${chapters.length} 章</strong>
    <small>失败 ${chapters.filter(c=>c.failed).length} 章 · 略过 ${skipped} 段</small></div>
    <small>按原文位置分章，点章名看各段。遇到同名的不同人物，可先展开本章区分。${packed?'当前版本'+packed+'。':''}</small>
    <div class="ws-ch-search"><input id="ws-ch-query" value="${esc(view.query)}" placeholder="搜章节或文件" aria-label="搜章节或文件">
    <select id="ws-ch-filter" aria-label="筛选章节">${chapterFilters.map((f,i)=>`<option value="${i}" ${view.filter===i?'selected':''}>${f}</option>`).join('')}</select></div>
    <div id="ws-ch-rows"></div>`;
  const q=view.query.toLowerCase().trim();
  const hits=chapters.filter(c=>matchesChapter(c,view.filter)&&(!q||[c.title,c.parts[0].passage.source,String(c.index+1)].join(' ').toLowerCase().includes(q)));
  view.page=Math.max(0,Math.min(view.page,Math.ceil(hits.length/perPage)-1));
  root.querySelector('#ws-ch-rows')!.innerHTML=hits.slice(view.page*perPage,(view.page+1)*perPage).map(c=>{
    const p=c.parts[0].passage,expanded=c.index===view.selected;
    const flags=[c.failed?'失败 '+c.failed:'',c.ready?'待整理 '+c.ready:'',c.skipped?'略过 '+c.skipped:'',
      c.review?'待核对 '+c.review:'',c.unmatched?'缺少引文 '+c.unmatched:''].filter(Boolean);
    return `<section data-chapter="${c.index}"><button data-ch-open="${c.index}" aria-expanded="${expanded}">
      <strong>${c.index+1}. ${esc(c.title)}</strong>
      <small>${esc(p.source)} · 字符 ${c.start+1} 起</small>
      <span>已整理 ${c.done} / ${c.parts.length} 段</span>${flags.length?' · '+flags.join(' · '):' · '+(packed||'已整理到草稿')}</button>
      ${c.failed?`<button class="ws-ch-fix" data-ch-fix="${c.index}">只修本章失败的 ${c.failed} 段</button>`:''}
      ${expanded?chapterDetails(c,view,packed):''}</section>`;
  }).join('')+(hits.length>perPage?pager('chapters',view.page,hits.length):hits.length?'':'<p>没有符合条件的章节。</p>');
}
