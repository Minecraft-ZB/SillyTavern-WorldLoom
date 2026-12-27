import {sha256} from '../../core';
import type {Draft} from './world-draft';
import {account, hasIndexedDb, localMaterialKeys, localRecord} from './world-files';
import {assertTarget, materialLock, readMaterial, token, writeVerified, type Target} from './material-store';

export const draftIndex = 'canon-studio-index-v2.json';
export type DraftArea = 'chat'|'profile'|'account';
export interface Shelf extends Target {profile:string; chat:string}
export function draftScope(owner:string, profile:string, chat:string) {
  return {
    profile:owner && profile ? sha256(JSON.stringify([owner,profile])) : '',
    chat:owner && profile && chat ? sha256(JSON.stringify([owner,profile,chat])) : '',
  };
}
export interface DraftRow {
  id:string; rev:string; file:string; hash:string; area:DraftArea; scope:string;
  title:string; project:string; saved:number; passages:number; events:number;
}
export type Ticket = Pick<DraftRow,'id'|'area'|'scope'|'project'> & {writer:string; base?:DraftRow};
const hex=/^[a-f0-9]{24}$/;
const hash=/^[a-f0-9]{64}$/;
const scopeFor=(s:Shelf,area:DraftArea)=>area==='account'?'account':s[area];
export function fits(s:Shelf,row:Pick<DraftRow,'area'|'scope'>) {
  return !!row.scope && scopeFor(s,row.area)===row.scope;
}
export function newTicket(s:Shelf,area:DraftArea,project:string):Ticket {
  const scope=scopeFor(s,area);
  if(!scope)throw Error('当前没有可用的角色卡或聊天，请选择账号项目。');
  return {id:token(),writer:token(),area,scope,project:project.trim().slice(0,60)||'未分类'};
}
export function editTicket(s:Shelf,row:DraftRow):Ticket {
  if(!fits(s,row))throw Error('这份草稿不属于当前范围，请从副本继续。');
  return {...newTicket(s,row.area,row.project),id:row.id,base:row};
}
function validRow(r:DraftRow) {
  return !!r && typeof r.id==='string' && hex.test(r.id) && typeof r.rev==='string' && hex.test(r.rev)
    && typeof r.hash==='string' && hash.test(r.hash) && typeof r.scope==='string'
    && [r.events,r.passages].every(n=>Number.isSafeInteger(n) && n>=0)
    && typeof r.file==='string' && /^canon-studio-[a-f0-9]{24}-[a-f0-9]{24}-[01]\.json$/.test(r.file)
    && r.file.startsWith('canon-studio-'+r.id+'-')
    && typeof r.title==='string' && !!r.title && r.title.length<=180
    && typeof r.project==='string' && !!r.project && r.project.length<=60 && Number.isFinite(r.saved)
    && ['chat','profile','account'].includes(r.area)
    && (r.area==='account'?r.scope==='account':hash.test(r.scope));
}
export function checkDraft(raw:unknown):Draft {
  const d=raw as Draft;
  const w=d?.world;
  if(!w || typeof w.title!=='string' || typeof w.pack_id!=='string' || !w.pack_id || !w.calendar ||
     ![w.sources,w.entities,w.events,w.edges,d.passages,d.pending].every(Array.isArray) ||
     !w.events.every(e=>e && typeof e.id==='string' && e.when && typeof e.title==='string') ||
     !w.sources.every(x=>x && typeof x.id==='string') ||
     !d.proof || typeof d.proof!=='object' || !d.passages.every(p=>p && typeof p.body==='string' && typeof p.id==='string'))
    throw Error('这份草稿缺少必要内容。请核对文件，当前编辑内容还在。');
  for(const p of d.passages){
    if(p.skipped!==undefined&&typeof p.skipped!=='boolean'||
      p.identity!==undefined&&(!p.identity||typeof p.identity.from!=='string'||typeof p.identity.as!=='string')||
      p.chapterTitle!==undefined&&typeof p.chapterTitle!=='string'||
      p.chapterStart!==undefined&&(!Number.isSafeInteger(p.chapterStart)||p.chapterStart<0||p.chapterStart>p.offset)||
      p.eventIds!==undefined&&(!Array.isArray(p.eventIds)||!p.eventIds.every(id=>typeof id==='string'))){
      throw Error('这份草稿的分章信息不完整，请核对文件。当前编辑内容还在。');
    }
  }
  return d;
}
export async function draftRows(s:Shelf):Promise<DraftRow[]> {
  const data=await readMaterial(s,draftIndex) as {version:number;owner:string;rows:DraftRow[]}|undefined;
  if (data===undefined)return [];
  if(data.version!==2 || data.owner!==s.owner || !Array.isArray(data.rows) || !data.rows.every(validRow)
      || new Set(data.rows.map(r=>r.id)).size!==data.rows.length)
    throw Error('草稿目录与当前账号不符或内容异常，已停止写入。');
  return data.rows;
}
async function snapshot(s:Shelf,row:DraftRow):Promise<Draft> {
  if(!validRow(row))throw Error('草稿信息异常，请重新打开目录。');
  const body=await readMaterial(s,row.file) as {version:number;owner:string;row:DraftRow;draft:Draft}|undefined;
  if (!body || body.version!==2 || body.owner!==s.owner || JSON.stringify(body.row)!==JSON.stringify(row)
      || !body.draft || sha256(JSON.stringify(body.draft))!==row.hash)
    throw Error('草稿文件缺失或与目录不符，请重新检查或打开本机副本。');
  return checkDraft(body.draft);
}
const changed=()=>Error('其他页面已更新这份草稿。请另存副本，或重新打开最新版本。');
export async function readDraft(s:Shelf,row:DraftRow) {
  const found=(await draftRows(s)).find(x=>x.id===row.id);
  if(!found || found.rev!==row.rev)throw changed();
  return snapshot(s,found);
}

// Retain a local recovery path for interrupted uploads or a server whose
// index was overwritten concurrently on another device. Never auto-restore.
interface Receipt {row:DraftRow; draft?:Draft}
const prefix=(s:Shelf)=>'studio-history:'+s.owner+':'+(s.server?'account:':'local:');
export async function recoveryRows(s:Shelf,rows:DraftRow[]) {
  assertTarget(s);
  const keys=await localMaterialKeys(s.owner,prefix(s));
  const copies:{row:DraftRow; local:boolean; read:()=>Promise<Draft>}[]=[];
  for(const key of keys){
    assertTarget(s);
    const receipt=await localRecord<Receipt>(s.owner,key,'read');
    if(!receipt || !validRow(receipt.row))continue;
    const row=receipt.row;
    if(rows.some(r=>r.id===row.id && r.hash===row.hash && r.scope===row.scope))continue;
    copies.push({row,local:!!receipt.draft,read:async()=>{
      assertTarget(s);
      if(!receipt.draft)return snapshot(s,row);
      if(sha256(JSON.stringify(receipt.draft))!==row.hash)throw Error('本机草稿未通过核对。');
      return checkDraft(receipt.draft);
    }});
  }
  assertTarget(s);
  return copies;
}

export async function saveDraft(s:Shelf,ticket:Ticket,input:Draft):Promise<DraftRow> {
  assertTarget(s);
  if(!fits(s,ticket) || !hex.test(ticket.id) || !hex.test(ticket.writer))throw Error('草稿归属已变化，请另存副本。');
  const draft=checkDraft(JSON.parse(JSON.stringify(input)));
  const digest=sha256(JSON.stringify(draft));
  const fileBase='canon-studio-'+ticket.id+'-'+ticket.writer+'-';
  const row:DraftRow={
    id:ticket.id,rev:token(),hash:digest,scope:ticket.scope,area:ticket.area,project:ticket.project,
    title:draft.world.title.trim().slice(0,180)||'未命名世界线',saved:Date.now(),
    passages:draft.passages.length,events:draft.world.events.length,
    file:fileBase+(ticket.base?.file===fileBase+'0.json'?'1':'0')+'.json',
  };
  if(!validRow(row))throw Error('请重新核对草稿名称和保存范围。');
  const pending=prefix(s)+'pending:'+ticket.writer;
  try {
    const written=await materialLock(s,draftIndex,async()=>{
      const rows=await draftRows(s);
      const old=rows.find(r=>r.id===ticket.id);
      // A lost upload response can be retried without paying for the task again.
      if(old && old.rev!==ticket.base?.rev && old.hash===digest && old.scope===row.scope
          && old.file.startsWith(fileBase)) { await snapshot(s,old); return old; }
      if(old?.rev!==ticket.base?.rev || old && !fits(s,old))throw changed();
      // New writers never reuse another editor's file. Alternate the two
      // checkpoint files within a single session to bound large novel writes.
      await writeVerified(s,row.file,{version:2,owner:s.owner,row,draft});
      const latest=await draftRows(s);
      if(latest.find(r=>r.id===ticket.id)?.rev!==old?.rev)throw changed();
      await writeVerified(s,draftIndex,{version:2,owner:s.owner,rows:[row,...latest.filter(r=>r.id!==row.id)]});
      return row;
    });
    if(hasIndexedDb() && s.owner===account()) {
      await localRecord(s.owner,prefix(s)+'saved:'+ticket.id,'write',{row:written}).catch(()=>undefined);
      await localRecord(s.owner,pending,'delete').catch(()=>undefined);
    }
    assertTarget(s);
    return written;
  } catch(e) {
    let kept=false;
    if (s.server && s.owner===account() && hasIndexedDb())
      kept=await localRecord(s.owner,pending,'write',{row,draft}).then(()=>true,()=>false);
    const reason=String((e as Error)?.message||'');
    throw Error((/^(其他页面|另一个页面|写入后读回|浏览器无法保护)/.test(reason)?reason:'保存未确认，请检查账号、目录和网络。')+
      (kept?' 已留本机应急稿，见「打开」。':' 请保留当前页面并另存或导出。'));
  }
}
