import {sha256} from '../../core';
import {extractTextFromDocx} from './docx-reader';
import {ctx} from './st';
import {
  deleteUserFile,
  isUserFileStoreAvailable,
  readUserJsonFile,
  readUserTextFile,
  withUserFileLock,
  writeUserJsonFile,
} from './user-file-store';
import type {Draft} from './world-draft';
import type {TimeCheck} from './world-time';

interface ServerWorldDraftFile {
  version?: number;
  owner?: string;
  updatedAt?: number;
  draft?: Draft;
}

/** Account-scoped server filename for unpublished World Studio drafts under `user/files/`. */
export function worldStudioDraftFileName(): string {
  return 'canon-world-studio-draft-v1.json';
}

export function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && typeof indexedDB.open === 'function';
}

export async function readSource(file:File){
  if(file.size>32*1024*1024)throw Error('单份文件上限 32 MB，请拆分后导入。');
  const ext=file.name.split('.').at(-1)?.toLowerCase();
  if(ext==='doc'){
    throw Error('暂不支持旧版二进制 .doc 格式，请在 Word 或 WPS 中「另存为 .docx 或 .txt」后再导入。');
  }
  if(ext==='docx'){
    const bytes=await file.arrayBuffer();
    let timer;
    try{
      const timeout=new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('文件读取超时。请检查格式或转为 TXT。')),60000);});
      return await Promise.race([extractTextFromDocx(bytes),timeout]);
    }finally{clearTimeout(timer);}
  }
  if(ext==='pdf'||ext==='epub'){
    const path='/scripts/utils.js';
    const u=await import(/* @vite-ignore */ path);
    const extract=ext==='pdf'?u.extractTextFromPDF:u.extractTextFromEpub;
    if(typeof extract!=='function')throw Error('当前酒馆缺少此格式的读取工具，请转为 TXT。');
    let timer;
    try{
      const timeout=new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('文件读取超时。请检查格式或转为 TXT。')),60000);});
      const body=await Promise.race([extract(file),timeout]);
      if(!body?.trim())throw Error('没有提取到文字，请使用有文本层的 PDF 或转为 TXT。');
      return String(body);
    }finally{clearTimeout(timer);}
  }
  if(!ext||!['txt','md','markdown','json'].includes(ext))throw Error('请使用 TXT、Markdown、DOCX、EPUB、PDF 或历史包 JSON。');
  const bytes=await file.arrayBuffer();
  try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
  catch{return new TextDecoder('gb18030',{fatal:true}).decode(bytes);}
}
export const changedPanel:{save?:(key:string,data:Record<string,unknown>)=>void}={};
export function account(){
  const c=ctx();
  return c.currentUser?.handle?sha256(c.currentUser.handle):c.accountsEnabled===false?'single':'';
}
// This is a private, opt-in authoring draft. It never participates in campaign retrieval.
export function localRecord<T>(owner:string,key:string,action:'read'|'write'|'delete',value?:T,accept?:(old?:T)=>boolean):Promise<T|undefined>{
  if(!owner||owner!==account())throw Error('无法确认当前酒馆账户，请导出历史包到文件。');
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('canon-world-studio-v1',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('drafts');
    req.onerror=()=>reject(Error('浏览器无法打开草稿。'));
    req.onsuccess=()=>{
      const db=req.result;
      try{
        const tx=db.transaction('drafts',action==='read'?'readonly':'readwrite'),store=tx.objectStore('drafts');
        const op=action==='read'||accept?store.get(key):action==='write'?store.put(value,key):store.delete(key);
        if(accept)op.onsuccess=()=>{
          try{
            if(action!=='write'||!accept(op.result)||owner!==account()){tx.abort();return;}
            store.put(value,key);
          }catch{tx.abort();}
        };
        tx.oncomplete=()=>resolve(action==='read'?op.result:undefined);
        tx.onabort=()=>reject(Error('未能读写草稿，请检查浏览器存储空间。'));
      }catch(e){reject(e);}finally{db.close();}
    };
  });
}
// The new workbench only reads legacy records. Unlike the old migration API,
// inspection must never upload a local copy or replace a different local draft.
export async function localMaterialKeys(owner:string,prefix:string):Promise<string[]> {
  if(!owner || owner!==account() || !hasIndexedDb())return [];
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('canon-world-studio-v1',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('drafts');
    req.onerror=()=>reject(Error('本机记录不可用。'));
    req.onsuccess=()=>{
      const db=req.result;
      try {
        const query=db.transaction('drafts','readonly').objectStore('drafts')
          .getAllKeys(IDBKeyRange.bound(prefix,prefix+'\uffff'));
        query.onsuccess=()=>resolve(owner===account()?query.result.map(String):[]);
        query.onerror=()=>reject(Error('未能检查本机记录。'));
      } finally {db.close();}
    };
  });
}

export async function legacyDrafts(owner:string) {
  if(!owner || owner!==account())throw Error('无法确认当前账号。');
  const items:{label:string; draft:Draft}[]=[];
  const issues:string[]=[];
  const add=(label:string,raw:unknown)=>{
    if(!raw)return;
    const value=raw as ServerWorldDraftFile;
    if (value.owner && value.owner!==owner) return;
    const draft=(value.draft ?? raw) as Draft;
    if (draft.world?.title && Array.isArray(draft.world.events) && Array.isArray(draft.passages))
      items.push({label,draft});
    else issues.push(label+'格式异常');
  };
  if(isUserFileStoreAvailable()){
    try {
      const raw=await readUserTextFile(worldStudioDraftFileName());
      if (raw!==null) add('旧版账号草稿',JSON.parse(raw));
    } catch { issues.push('旧版账号草稿读取失败'); }
  }
  if(hasIndexedDb()){
    for (const [key,label] of [[owner,'旧版本机草稿'],['rescue:'+owner,'旧版应急草稿']]){
      try { add(label,await localRecord(owner,key,'read')); } catch { issues.push(label+'读取失败'); }
    }
  }
  if(owner!==account())throw Error('账号已切换，已停止读取。');
  return {items,issues};
}

/** @deprecated Pre-M30.3 compatibility only. Do not use from editor or checkpoint code. */
export async function draftFile(owner:string,action:'read'|'write'|'delete',draft?:Draft):Promise<Draft|undefined>{
  if(!owner||owner!==account())throw Error('无法确认当前酒馆账户，请导出历史包到文件。');
  if(!isUserFileStoreAvailable()){
    return localRecord<Draft>(owner,owner,action,draft);
  }
  const fileName=worldStudioDraftFileName();
  return withUserFileLock(fileName,async()=>{
    if(action==='read'){
      try{
        const raw=await readUserJsonFile<ServerWorldDraftFile|Draft>(fileName);
        if(raw===null){
          const legacy=hasIndexedDb()?await localRecord<Draft>(owner,owner,'read').catch(()=>undefined):undefined;
          if(legacy){
            await writeUserJsonFile(fileName,{version:1,owner,updatedAt:Date.now(),draft:legacy}).catch(()=>undefined);
          }
          return legacy;
        }
        let found:Draft|undefined;
        if(raw&&typeof raw==='object'&&'draft' in raw){
          const env=raw as ServerWorldDraftFile;
          if(typeof env.owner==='string'&&env.owner&&env.owner!==owner){
            return undefined;
          }
          found=env.draft;
        }else if(raw&&typeof raw==='object'){
          found=raw as Draft;
        }
        if(found&&hasIndexedDb()){
          await localRecord<Draft>(owner,owner,'write',found).catch(()=>undefined);
        }
        return found;
      }catch{
        return hasIndexedDb()?localRecord<Draft>(owner,owner,'read'):undefined;
      }
    }
    if(action==='write'){
      if(!draft)throw Error('找不到要保存的草稿。');
      const snapshot=structuredClone(draft);
      if(owner!==account())throw Error('账号已切换，未写入。');
      try{
        const receipt={version:1,owner,updatedAt:Date.now(),draft:snapshot};
        await writeUserJsonFile(fileName,receipt);
        const back=await readUserJsonFile<ServerWorldDraftFile>(fileName);
        if(owner!==account()||back?.owner!==owner||back.updatedAt!==receipt.updatedAt||
          JSON.stringify(back.draft)!==JSON.stringify(snapshot))throw Error('账号草稿读回不一致。');
      }catch{
        const kept=hasIndexedDb()&&await localRecord(owner,'rescue:'+owner,'write',snapshot).then(()=>true,()=>false);
        throw Error(kept?'账号保存未确认，已另存本机应急草稿。请先补存，可在「打开」中找回。':'草稿未能确认保存。请保留页面，先补存或导出。');
      }
      if(hasIndexedDb()){
        await localRecord(owner,owner,'write',snapshot).catch(()=>undefined);
        const rescue=await localRecord<Draft>(owner,'rescue:'+owner,'read').catch(()=>undefined);
        if(rescue && JSON.stringify(rescue)===JSON.stringify(snapshot))
          await localRecord(owner,'rescue:'+owner,'delete').catch(()=>undefined);
      }
      return undefined;
    }

    let serverErr:unknown=null;
    try{
      await deleteUserFile(fileName);
    }catch(e){serverErr=e;}
    if(hasIndexedDb()){
      await localRecord<Draft>(owner,owner,'delete').catch(()=>undefined);
    }
    if(serverErr&&!hasIndexedDb()){
      throw serverErr;
    }
    return undefined;
  });
}
// A re-opened library pack or download recovers only this account's private flags.
// Byte-for-byte keying prevents matching a different revision by id or title.
export async function timeIndex(owner:string,text:string,checks?:Draft['checks']){
  const key='dates:'+owner+':'+sha256(text);
  if(checks){
    const flags=Object.fromEntries(Object.entries(checks).map(([id,c])=>[id,{day:c.day,clock:c.clock,end:c.end}]));
    await localRecord(owner,key,'write',flags);
    changedPanel.save?.('dates.'+sha256(text),flags);
    return;
  }
  return localRecord<Record<string,TimeCheck>>(owner,key,'read');
}
export function downloadPack(title:string,text:string,suffix='.canon.json'){
  const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
  const a=document.createElement('a');
  a.download=(title.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,80)||'world')+suffix;
  a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
