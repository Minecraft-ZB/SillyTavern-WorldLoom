import {newId,sha256} from '../../core';
import {clean} from './monitor-model';
import {
  assertSafeUserFileName,
  isUserFileStoreAvailable,
  readUserJsonFile,
  withUserFileLock,
  writeUserJsonFile,
} from './user-file-store';
import type {Edit,Library} from './workshop-data';

export type Visibility='blind'|'spoiler';
export type Line={visibility?:Visibility;who:string;body:string;sources?:string[];status?:string};
export type Thread={visibility?:Visibility;id:string;updated:number;lines:Line[];pending?:{visibility?:Visibility;base:string;edits:Edit[]}};
export type Notebook={active:string;threads:Thread[];serial:number};

interface ServerNotebookFile {
  version?: number;
  scope?: string;
  updatedAt?: number;
  book?: Notebook;
}

class NotebookConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotebookConflictError';
  }
}

const CONFLICT_MESSAGE = '此聊天的工作台历史已在其他页面更新。请先复制本页未保存的内容，再重新打开。';

/** Deterministic single-segment server filename for a workshop conversation scope under `user/files/`. */
export function workshopThreadsFileName(scope: string): string {
  return assertSafeUserFileName('canon-workshop-threads-' + sha256(String(scope ?? '')).slice(0, 12) + '.json');
}

export function addThread(book:Notebook,visibility?:Visibility){
  const thread:Thread={...(visibility?{visibility}:{}),id:newId('thread'),updated:Date.now(),lines:[]};
  book.threads.unshift(thread);
  book.active=thread.id;
  return thread;
}
export function emptyBook(){
  const book:Notebook={active:'',serial:0,threads:[]};
  addThread(book);
  return book;
}
export function currentThread(book:Notebook){
  return book.threads.find(t=>t.id===book.active)!;
}
// Bind restored proposals to the selected variants AND current editable values,
// including world-book fields which can change without advancing the game.
export function proposalBase(id:string,sheets:Library,edits:Edit[]){
  return sha256(JSON.stringify([id,edits.map(e=>[e.id,e.field,sheets.get(e.id)?.values[e.field]])]));
}
export function restorable(thread:Thread,id:string,sheets:Library){
  const p=thread.pending;
  return !p||p.base===proposalBase(id,sheets,p.edits);
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && typeof indexedDB.open === 'function';
}

function sanitizeNotebook(raw: unknown): Notebook | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = 'book' in raw ? (raw as ServerNotebookFile).book : (raw as Notebook);
  if (!candidate || typeof candidate !== 'object') return null;
  if (
    typeof candidate.active !== 'string'
    || typeof candidate.serial !== 'number'
    || !Number.isFinite(candidate.serial)
    || !Array.isArray(candidate.threads)
    || candidate.threads.length === 0
  ) {
    return null;
  }
  const threads: Thread[] = [];
  for (const t of candidate.threads) {
    if (!t || typeof t !== 'object' || typeof t.id !== 'string' || !Array.isArray(t.lines)) continue;
    threads.push({
      ...(t.visibility==='blind'||t.visibility==='spoiler'?{visibility:t.visibility}:{}),
      id: t.id,
      updated: typeof t.updated === 'number' && Number.isFinite(t.updated) ? t.updated : 0,
      lines: t.lines,
      ...(t.pending ? { pending: t.pending } : {}),
    });
  }
  if (!threads.length) return null;
  const active = threads.some((t) => t.id === candidate.active) ? candidate.active : threads[0].id;
  return { active, serial: candidate.serial, threads };
}

function hasNotebookContent(book: Notebook | null | undefined): boolean {
  if (!book) return false;
  if (book.serial > 0) return true;
  return book.threads.some((t) => (t.lines?.length ?? 0) > 0 || Boolean(t.pending));
}

function idbNotebook(scope: string, write?: Notebook): Promise<Notebook> {
  return new Promise((resolve, reject) => {
    if (!hasIndexedDb()) {
      reject(Error('浏览器无法保存会话。请检查站点存储空间。'));
      return;
    }
    let msg = '浏览器无法保存会话。请检查站点存储空间。';
    const fail = () => reject(Error(msg));
    const req = indexedDB.open('canon-workshop-threads', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('books');
    req.onerror = fail;
    let blocked = false;
    req.onblocked = () => { blocked = true; fail(); };
    req.onsuccess = () => {
      const db = req.result;
      if (blocked) { db.close(); return; }
      try {
        const tx = db.transaction('books', write ? 'readwrite' : 'readonly');
        const store = tx.objectStore('books'), get = store.get(scope);
        let result: Notebook;
        tx.onabort = () => { db.close(); fail(); };
        tx.oncomplete = () => { db.close(); resolve(result); };
        get.onsuccess = () => {
          const saved: Notebook = get.result || emptyBook();
          if (!write) { result = saved; return; }
          if (saved.serial !== write.serial) {
            msg = CONFLICT_MESSAGE;
            tx.abort();
            return;
          }
          result = { ...write, serial: write.serial + 1 };
          store.put(result, scope);
        };
      } catch { db.close(); fail(); }
    };
  });
}

function mirrorNotebookToIdb(scope: string, book: Notebook): Promise<void> {
  if (!hasIndexedDb()) return Promise.resolve();
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open('canon-workshop-threads', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('books');
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
      req.onsuccess = () => {
        const db = req.result;
        try {
          const tx = db.transaction('books', 'readwrite');
          tx.objectStore('books').put(book, scope);
          tx.oncomplete = () => { db.close(); resolve(); };
          tx.onabort = () => { db.close(); resolve(); };
          tx.onerror = () => { db.close(); resolve(); };
        } catch {
          try { db.close(); } catch { /* ignore */ }
          resolve();
        }
      };
    } catch {
      resolve();
    }
  });
}

// Keep dialogue off the shared game save and out of diagnostic exports.
// Server-First (`user/files/`) when SillyTavern user file store is available, with serial CAS conflict
// protection and automatic one-time migration from legacy IndexedDB; falls back to IndexedDB offline.
/** Explicit read-only inspection. Never mirror, restore proposals, or supply this text to a prompt. */
export async function readLegacyThreadText(scope:string):Promise<string> {
  if (!scope) return '';
  const remote=isUserFileStoreAvailable()
    ? await readUserJsonFile<ServerNotebookFile>(workshopThreadsFileName(scope)) : null;
  if (remote!==null && remote.scope!==scope) throw new NotebookConflictError('旧记录无法核实归属，已保留原件。');
  const book=sanitizeNotebook(remote??(hasIndexedDb()?await idbNotebook(scope):null));
  if(!book)return '';
  return book.threads.map(t=>t.lines.filter(l=>typeof l?.body==='string'&&typeof l?.who==='string')
    .map(l=>clean(l.who)+'  '+clean(l.body)).join('\n')).filter(Boolean).join('\n\n————\n\n');
}

export async function notebook(scope:string,write?:Notebook):Promise<Notebook>{
  if(!scope)throw Error('无法识别当前聊天，未读写历史。');
  if(!isUserFileStoreAvailable()){
    return idbNotebook(scope,write);
  }
  const fileName=workshopThreadsFileName(scope);
  try{
    return await withUserFileLock(fileName,async()=>{
      const remoteRaw=await readUserJsonFile<ServerNotebookFile|Notebook>(fileName);
      if(remoteRaw && 'scope' in remoteRaw && remoteRaw.scope!==scope)
        throw new NotebookConflictError('会话历史的归属不一致，已停止读写。');
      const remoteBook=remoteRaw!==null?sanitizeNotebook(remoteRaw):null;
      let legacyBook:Notebook|null=null;
      if(remoteRaw===null&&hasIndexedDb()){
        const localOld=await idbNotebook(scope).catch(()=>null);
        if(hasNotebookContent(localOld)){
          legacyBook=localOld;
          if(!write){
            await writeUserJsonFile(fileName,{version:1,scope,updatedAt:Date.now(),book:legacyBook}).catch(()=>undefined);
          }
        }
      }
      const saved=remoteBook??legacyBook??emptyBook();
      if(!write){
        await mirrorNotebookToIdb(scope,saved);
        return saved;
      }
      if(saved.serial!==write.serial){
        throw new NotebookConflictError(CONFLICT_MESSAGE);
      }
      const next:Notebook={...write,serial:write.serial+1};
      await writeUserJsonFile(fileName,{version:1,scope,updatedAt:Date.now(),book:next});
      await mirrorNotebookToIdb(scope,next);
      return next;
    });
  }catch(err){
    if(err instanceof NotebookConflictError)throw err;
    if(hasIndexedDb())return idbNotebook(scope,write);
    throw err;
  }
}
export function remember(thread:Thread,line:Line){
  thread.updated=Date.now();
  thread.lines.push({...line,...(thread.visibility?{visibility:thread.visibility}:{}),body:clean(line.body)});
}

// Mixed and pre-tag histories stay intact. Only the separated view is interactive.
export function verifiedThread(t:Thread,v:Visibility) {
  return t.visibility===v && (!t.pending||t.pending.visibility===v) &&
    t.lines.every(l=>l?.visibility===v&&typeof l.who==='string'&&typeof l.body==='string');
}
export function splitNotebook(book:Notebook,v:Visibility) {
  const threads=book.threads.filter(t=>verifiedThread(t,v));
  const hidden=book.threads.filter(t=>!verifiedThread(t,v)&&(t.lines.length||t.pending));
  const visible={...book,threads};
  if(!threads.length)addThread(visible,v);
  if(!threads.some(t=>t.id===visible.active))visible.active=threads[0].id;
  return {visible,hidden};
}
export function recentHistory(t:Thread,v:Visibility){
  return verifiedThread(t,v)?t.lines.filter(l=>l.who==='你'||l.who==='本局助手').slice(-6).map(l=>l.who+' '+l.body):[];
}
export function historicalText(threads:Thread[]){
  return threads.map(t=>t.lines.filter(l=>typeof l?.body==='string'&&typeof l?.who==='string')
    .map(l=>clean(l.who)+'  '+clean(l.body)).join('\n')).filter(Boolean).join('\n\n————\n\n');
}
export async function readUnverified(scope:string,v:Visibility){
  if(!scope)return '';
  const raw=isUserFileStoreAvailable()?await readUserJsonFile<ServerNotebookFile>(workshopThreadsFileName(scope)):null;
  if(raw&&raw.scope!==scope)throw new NotebookConflictError('无法确认记录归属。');
  const book=sanitizeNotebook(raw??(hasIndexedDb()?await idbNotebook(scope):null));
  return book?historicalText(splitNotebook(book,v).hidden):'';
}
