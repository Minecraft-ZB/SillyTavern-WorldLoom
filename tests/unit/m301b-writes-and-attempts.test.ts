import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { callStructured, type ModelPort } from '../../src/core/runtime/model';
import { chatWriteKey } from '../../src/hosts/sillytavern/chat-write';
import { WriterLock } from '../../src/hosts/browser/lock';
import { StModel } from '../../src/hosts/sillytavern/st';
import { beginRequest, requestSummary } from '../../src/hosts/sillytavern/request-log';
import { VectorStore } from '../../src/hosts/sillytavern/vector-store';
import { ensureCampaignVectorHydrated, syncCampaignVectorSnapshot, flushPendingVectorSync } from '../../src/hosts/sillytavern/vector-recall';
import { setUserFileTransportForTests } from '../../src/hosts/sillytavern/user-file-store';
import { makeEngine } from './fake';
import { ROOT } from './helpers';

const demo = readFileSync(join(ROOT,'examples/demo/demo.canon.json'),'utf8');
afterEach(async () => {
  await flushPendingVectorSync();
  setUserFileTransportForTests(undefined);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
describe('one file, one writer', () => {
  it('ignores session, integrity and JSONL suffix, separates checkpoint, rename and character', () => {
    const file = {chatId:'a',avatar:'CTest.png',fileName:'a',integrity:'old'};
    const other = {...file,chatId:'a.jsonl',fileName:'a.JSONL',integrity:'rotated',sessionId:'s2',branchId:'b'};
    expect(chatWriteKey(file)).toBeTruthy();
    expect(chatWriteKey(other)).toBe(chatWriteKey(file));
    for(const name of ['a - Checkpoint #1','new name','separate copy']){
      expect(chatWriteKey({...file, chatId:name,fileName:name})).not.toBe(chatWriteKey(file));
    }
    expect(chatWriteKey({...file,avatar:'other.png'})).not.toBe(chatWriteKey(file));
    expect(chatWriteKey({...file,chatId:'changing'})).toBeNull();
  });
  it('cannot write on an unresolved Web Lock or inherit the result of a prior acquire', async () => {
    const callbacks: ((lock: object|null)=>unknown)[] = [];
    vi.stubGlobal('navigator',{locks:{request:async (_:unknown,_opts:unknown,cb:(v:object|null)=>unknown)=>{callbacks.push(cb);}}});
    const lock=new WriterLock('t');
    try {
      const stale=lock.acquire('a');
      expect(lock.owns('a')).toBe(false);
      const next=lock.acquire('b');
      callbacks[1]({}); callbacks[0]({});
      expect(await next).toBe(true);
      expect(await stale).toBe(false);
      expect(lock.owns('a')).toBe(false);
    } finally {lock.release();}
  });
  it('fails closed without browser lock storage', async () => {
    vi.stubGlobal('navigator',{});
    vi.stubGlobal('localStorage',{getItem(){throw Error('denied');},setItem(){throw Error('denied');}});
    const lock=new WriterLock('t');
    try {expect(await lock.acquire('a')).toBe(false);} finally {lock.release();}
  });
  it('save-only cannot fall through to a previously failed operation, even on double click', async () => {
    const {host,model,engine}=makeEngine();
    await engine.bind(demo,{mode:'new', startTick:480});
    await engine.reconcile('setup',{allowModel:true});
    host.addUser('I wait.');
    engine.campaign()!.recoveryState={status:'unsaved',op:'normal',reason:'offline'};
    const before=host.saves;
    const calls=model.tasks('extract_user').length;
    expect(await engine.runOperation('normal')).toBe(false);
    await Promise.all([engine.retry(),engine.retry()]);
    expect(host.saves-before).toBe(1);
    expect(model.tasks('draft')).toHaveLength(0);
    expect(model.tasks('extract_user')).toHaveLength(calls);
    expect(engine.campaign()!.recoveryState.status).toBe('ok');
  });
});
describe('provider dispatch is counted once per real attempt', () => {
  it.each(['HTTP 400','HTTP 401','HTTP 403','HTTP 408','HTTP 500','HTTP 502','503 Service Unavailable',
    'HTTP 504','network error','socket hang up','ETIMEDOUT','failed to fetch','HTTP 429 after timeout'])(
    'does not fall back or repeat %s',async msg=>{
      const sendRequest=vi.fn(async()=>{throw Error(msg);});
      vi.stubGlobal('SillyTavern',{getContext:()=>({ConnectionManagerRequestService:{sendRequest,getProfile:()=>({})}})});
      const m=new StModel();
      m.taskProfileId=()=> 'main';
      m.taskBackupProfileId=()=> 'backup';
      await expect(callStructured(m,'discover','sys',{})).rejects.toThrow();
      expect(sendRequest).toHaveBeenCalledTimes(1);
    });
  it('counts a configured fallback and malformed replies against the same ceiling',async()=>{
    const seen:string[]=[];
    const svc={
      getProfile:()=>({}),
      sendRequest:async(id:string)=>{ seen.push(id); return {content:id==='main'?'抱歉，无法处理请求':'{"wrong":'}; },
    };
    vi.stubGlobal('SillyTavern',{getContext:()=>({ConnectionManagerRequestService:svc})});
    const m=new StModel();
    m.taskProfileId=()=> 'main';m.taskBackupProfileId=()=> 'backup';
    await expect(callStructured(m,'discover','sys',{})).rejects.toThrow();
    expect(seen).toEqual(['main','backup','main']);
  });
  it('never retries a 429 outside maxAttempts',async()=>{
    const runTask=vi.fn(async()=>{throw Error('HTTP 429 Too Many Requests');});
    const port:ModelPort={runTask,generateDraft:async()=>''};
    await expect(callStructured(port,'discover','sys',{},{maxAttempts:1})).rejects.toThrow(/429/);
    expect(runTask).toHaveBeenCalledTimes(1);
  });
  it('an outer deadline actually aborts the child transport and prevents late JSON repair', async()=>{
    vi.useFakeTimers();
    const {engine}=makeEngine();
    const parent=new AbortController();
    let aborted=false;
    const runTask=vi.fn((_t:unknown,_m:unknown,opts:{signal?:AbortSignal})=>new Promise<string>(resolve=>{
      opts.signal?.addEventListener('abort',()=>{aborted=true;});
      setTimeout(()=>resolve('{"invalid":'),1000);
    }));
    const port:ModelPort={runTask,generateDraft:async()=>''};
    const work=(engine as any).withTimeout((signal:AbortSignal)=>callStructured(port,'discover','sys',{}, {signal}),50,parent.signal);
    const result=expect(work).rejects.toThrow(/timed out/);
    await vi.advanceTimersByTimeAsync(1100);
    await result;
    expect(parent.signal.aborted).toBe(false);
    expect(aborted).toBe(true);
    expect(runTask).toHaveBeenCalledTimes(1);
  });
});
function files() {
  const store=new Map<string,string>();
  const readText=vi.fn(async(k:string)=>store.get(k)??null);
  const writeText=vi.fn(async(k:string,v:string)=>{store.set(k,v);});
  const deleteFile=vi.fn(async()=>{throw Error('unexpected delete');});
  setUserFileTransportForTests({readText,writeText,deleteFile});
  return {store,readText,writeText,deleteFile};
}
describe('history receipts and vector isolation',()=>{
  it('writes intent before dispatch, fails closed on storage failure and stores no message text',async()=>{
    const {writeText}=files();
    const scope={id:'target',current:()=>true,history:true};
    const done=await beginRequest(scope,'evaluate',false);
    const row=JSON.parse(writeText.mock.calls[0][1])[0];
    expect(Object.keys(row).sort()).toEqual(['at','backup','id','state','task']);
    expect(row.state).toBe('pending');
    expect(await requestSummary('target')).toContain('结果待核实');
    done('unknown');
    await vi.waitFor(()=>expect(writeText).toHaveBeenCalledTimes(2));
    expect(await requestSummary('target')).toContain('可能计费');
    writeText.mockRejectedValueOnce(Error('offline'));
    await expect(beginRequest(scope,'discover',true)).rejects.toThrow(/未向模型发送/);
  });
  it('empty or absent eligibility never migrates, imports, uploads, or deletes another chat’s data',async()=>{
    const {readText,writeText,deleteFile}=files();
    const store=new VectorStore();
    const model={endpointKey:'a',model:'b'};
    await store.putRawVector({...model,textHash:'one',raw:[1,2]});
    const opts={...model,chatId:'empty',branchId:'x',store};
    for (const eligible of [[],undefined]) {
      await ensureCampaignVectorHydrated({...opts,eligible});
      expect(await syncCampaignVectorSnapshot({...opts,eligible})).toBe(0);
    }
    await flushPendingVectorSync();
    expect(await store.exportSnapshotRecords({spaces:new Set()})).toEqual([]);
    expect(readText).not.toHaveBeenCalled();
    expect(writeText).not.toHaveBeenCalled();
    expect(deleteFile).not.toHaveBeenCalled();
    expect(await store.count()).toBe(1);
  });
  it('filters a mixed snapshot on load and merge, retries offline reads, and rechecks changed eligibility',async()=>{
    const {store:remote,readText,writeText}=files();
    const source=new VectorStore(), store=new VectorStore();
    const model={endpointKey:'a',model:'b'};
    for(const textHash of ['one','two'])await source.putRawVector({...model,textHash,raw:[1,2]});
    const [a,b]=await source.exportSnapshotRecords();
    const opts={...model,chatId:'test',branchId:'x',store,eligible:[{textHash:a.space.split('|')[0]}] as any};
    readText.mockRejectedValueOnce(Error('offline'));
    await ensureCampaignVectorHydrated(opts);
    const key=readText.mock.calls[0][0];
    remote.set(key,JSON.stringify({records:[a,b,{...b,space:a.space}]}));
    await ensureCampaignVectorHydrated(opts);
    expect((await store.exportSnapshotRecords()).map(r=>r.key)).toEqual([a.key]);
    await ensureCampaignVectorHydrated({...opts,eligible:[{textHash:b.space.split('|')[0]}] as any});
    expect(await store.count()).toBe(2);
    expect(await syncCampaignVectorSnapshot(opts)).toBe(1);
    expect(JSON.parse(writeText.mock.calls[0][1]).records.map((r:any)=>r.key)).toEqual([a.key]);
    expect(await syncCampaignVectorSnapshot({...opts,endpointKey:'changed'})).toBe(0);
    expect(await source.count()).toBe(2);
  });
});
