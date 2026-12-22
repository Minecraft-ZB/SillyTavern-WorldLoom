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

export type Line={who:string;body:string;sources?:string[];status?:string};
export type Thread={id:string;updated:number;lines:Line[];pending?:{base:string;edits:Edit[]}};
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

export function addThread(book:Notebook){
  const thread:Thread={id:newId('thread'),updated:Date.now(),lines:[]};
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
export async function notebook(scope:string,write?:Notebook):Promise<Notebook>{
  if(!scope)throw Error('无法识别当前聊天，未读写历史。');
  if(!isUserFileStoreAvailable()){
    return idbNotebook(scope,write);
  }
  const fileName=workshopThreadsFileName(scope);
  try{
    return await withUserFileLock(fileName,async()=>{
      const remoteRaw=await readUserJsonFile<ServerNotebookFile|Notebook>(fileName);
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
  thread.lines.push({...line,body:clean(line.body)});
}
