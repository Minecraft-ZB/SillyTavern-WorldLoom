import { newId, sha256 } from '../../core';
import { account, hasIndexedDb, localRecord } from './world-files';
import { isUserFileStoreAvailable, readUserTextFile, withUserFileLock, writeUserTextFile } from './user-file-store';

/** A command is pinned to its original account and destination, including during readback. */
export interface Target {
  owner: string;
  server: boolean;
  current: () => boolean;
}
export function assertTarget(target: Target) {
  if (!target.owner || target.owner !== account() || !target.current()
      || target.server !== isUserFileStoreAvailable()) {
    throw Error('账户、聊天、档案或保存位置已切换。请回到原页面重新核对。');
  }
}

const key = (t: Target, file: string) => 'materials:'+t.owner+':'+file;
export const token = () => sha256(newId('material')).slice(0,24);

/** Only a confirmed absence is empty. In particular, a login page is not an empty index. */
export async function readMaterial(t: Target, file: string): Promise<unknown> {
  assertTarget(t);
  const raw = t.server ? await readUserTextFile(file) : await localRecord<string>(t.owner,key(t,file),'read');
  assertTarget(t);
  if (raw == null) return undefined;
  try {
    const data = JSON.parse(raw);
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch { /* never recreate a corrupt file */ }
  throw Error('资料文件无法辨认，请检查登录或恢复原文件。没有覆盖它。');
}

export async function writeVerified(t: Target, file: string, value: unknown) {
  assertTarget(t);
  const text = JSON.stringify(value);
  if (t.server) await writeUserTextFile(file,text);
  else await localRecord(t.owner,key(t,file),'write',text);
  const back = await readMaterial(t,file);
  if (JSON.stringify(back)!==text) throw Error('写入后读回不一致，可能有其他页面在操作。请重新检查。');
}

// The host has no conditional file writes. Serialize same-origin tabs, also
// on mobile LAN connections where navigator.locks may be unavailable.
export async function materialLock<T>(t: Target, file: string, work:()=>Promise<T>): Promise<T> {
  return withUserFileLock(file, async()=>{
    assertTarget(t);
    const name = key(t,file);
    const guarded = async()=>{assertTarget(t);return work();};
    if (typeof navigator !== 'undefined' && navigator.locks?.request)
      return navigator.locks.request(name,guarded);
    if (!hasIndexedDb()) {
      if (typeof window==='undefined') return guarded();
      throw Error('浏览器无法保护并发写入，请先下载应急草稿并检查本机存储权限。');
    }
    const k='lease:'+name, id=token();
    type Lease = {id:string; until:number};
    const lease=(seconds:number)=>({id,until:Date.now()+seconds*1000});
    try {
      await localRecord<Lease>(t.owner,k,'write',lease(120),old=>!old || old.until<Date.now());
    } catch { throw Error('另一个页面正在保存，或本机存储不可用。请稍后再试。'); }
    try { return await guarded(); }
    finally {
      if (t.owner===account()) await localRecord<Lease>(t.owner,k,'write',lease(-1),v=>v?.id===id).catch(()=>undefined);
    }
  });
}
