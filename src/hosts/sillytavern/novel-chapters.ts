import {normalizeName,sha256} from '../../core';
import type {Draft,Passage} from './world-draft';
import {uncertain,rateLimited} from './work-policy';

export function issueLabel(message=''){
  if(/回执|结果未知|可能已经计费|未知|网络|断网/.test(message)||uncertain(Error(message)))return '回执待核对';
  if(rateLimited(Error(message)))return '请求限流';
  if(/JSON|字段|格式|事件|列表|数组|标题|结果|答复|无效|events/i.test(message))return '格式有误';
  return '整理失败';
}
export const chapterFilters=['全部','有失败','待整理','待核对','已略过','缺少引文'] as const;
export interface ChapterPart{
  index:number;passage:Passage;pending:string[];unmatched:boolean;target?:string;ids:string[];label:string;
}
export interface Chapter{
  title:string;start:number;index:number;parts:ChapterPart[];
  done:number;failed:number;ready:number;skipped:number;review:number;unmatched:number;
}
export function matchesChapter(c:Chapter,filter:number){
  return filter===0||[c.failed,c.ready,c.review,c.skipped,c.unmatched][filter-1]>0;
}
export const failedParts=(c:Chapter)=>c.parts.map(x=>x.passage).filter(p=>p.status==='failed'&&!p.skipped);
export function identityChoice(from:string,as:string){
  from=from.trim();as=as.trim();
  if(!from&&!as)return;
  if(!normalizeName(from)||!normalizeName(as)||normalizeName(from)===normalizeName(as)||
    [from,as].some(s=>s.length>80||/[<>{}\[\]\r\n,，、]/.test(s)))throw Error('请输入两个不同的人名，每个最多 80 字。不需要区分时可同时留空。');
  return {from,as};
}
export function chapterList(d:Draft):Chapter[]{
  const out:Chapter[]=[],groups=new Map<string,Chapter>(),live=new Set(d.world.events.map(e=>e.id));
  const pending=new Set(d.pending);
  const legacy=new Map<string,{id:string;pos:number}[]>();
  // Old drafts have no event id list. Only link an exact quote position in
  // this source and mode. A failed quote match is never attached by name.
  if(d.passages.some(p=>p.status==='done'&&!p.eventIds)){
    for(const [id,pr] of Object.entries(d.proof)){
      if(!pr||!live.has(id)||!(pr.offset>=0))continue;
      const k=pr.hash+':'+!!pr.creative;
      const hits=legacy.get(k)??[];hits.push({id,pos:pr.offset});legacy.set(k,hits);
    }
    for(const hits of legacy.values())hits.sort((a,b)=>a.pos-b.pos);
  }
  for(const [index,p] of d.passages.entries()){
    const source=p.hash+':'+!!p.creative,prev=d.passages[index-1],last=out.at(-1);
    const explicit=Number.isSafeInteger(p.chapterStart)&&p.chapterStart!>=0&&p.chapterStart!<=p.offset;
    const continuation=!explicit&&last&&prev&&prev.hash===p.hash&&prev.creative===p.creative&&
      prev.offset+prev.body.length===p.offset&&p.chapter===last.title+' · '+(last.parts.length+1)&&
      !p.body.trimStart().startsWith(p.chapter);
    const start=explicit?p.chapterStart!:continuation?last.start:p.offset;
    const key=source+':'+start;
    let c=groups.get(key);
    if(!c){
      c={index:out.length,title:p.chapterTitle||p.chapter,start,parts:[],done:0,failed:0,ready:0,skipped:0,review:0,unmatched:0};
      groups.set(key,c);out.push(c);
    }
    let ids:string[]=[],unmatched=false,label='',bad:string|undefined;
    if(p.status==='done'){
      if(Array.isArray(p.eventIds))ids=p.eventIds.filter(id=>live.has(id));
      else{
        const rows=legacy.get(source)??[];
        let lo=0,hi=rows.length;
        while(lo<hi){const m=(lo+hi)>>1;if(rows[m].pos<p.offset)lo=m+1;else hi=m;}
        for(let i=lo;i<rows.length&&rows[i].pos<p.offset+p.body.length;i++)ids.push(rows[i].id);
      }
      const missing=ids.length<(p.count??0);
      if(!p.creative)bad=ids.find(id=>{
        const pr=d.proof[id],at=pr?.offset-p.offset;
        return !pr?.quote||pr.hash!==p.hash||!Number.isInteger(at)||at<0||!p.body.startsWith(pr.quote,at);
      });
      unmatched=!!bad||(!p.creative&&missing&&!p.eventIds);
      label=missing?'事件已移除或定位待核对':ids.length?ids.length+' 个事件':p.hasClues?'仅设定线索':'未提取到事件';
      c.done++;
    }else if(p.skipped){label='已略过';c.skipped++;}
    else if(p.status==='failed'){label=issueLabel(p.error);c.failed++;}
    else{label='待整理';c.ready++;}
    const review=ids.filter(id=>pending.has(id));
    if(unmatched)c.unmatched++;
    if(p.status==='done'&&(review.length||unmatched||!ids.length&&!p.hasClues||ids.length<(p.count??0)))c.review++;
    c.parts.push({index,passage:p,ids,pending:review,label,unmatched,target:bad??review[0]});
  }
  return out;
}
export const packageKey=(d:Draft)=>sha256(JSON.stringify([d.world,d.fresh,!!d.expand]));
export function packageState(d:Draft){
  if(!d.lastPackage||d.lastPackage.hash!==packageKey(d))return '';
  return d.lastPackage.where==='download'?'已请求下载，需核对文件':
    d.lastPackage.where==='mother'?'已入母世界包库':d.lastPackage.where==='library'?'已入历史包库':'';
}
