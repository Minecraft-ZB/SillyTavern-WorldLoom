import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {makeEngine,tick} from './fake';
import {ROOT} from './helpers';
import {WorkSteps} from '../../src/hosts/sillytavern/work-steps';
import {AtlasRun} from '../../src/hosts/sillytavern/atlas-run';
import {costs,priceTotals,localPhase,DispatchHold,type WorkSnapshot} from '../../src/hosts/sillytavern/task-progress';
import {readReceipt,taskSpace} from '../../src/hosts/sillytavern/page-tasks';
import {renderWork,renderJob,renderRun} from '../../src/hosts/sillytavern/task-center';
import {checkJob,type JobResult} from '../../src/hosts/sillytavern/atlas-background';

const store=vi.hoisted(()=>({db:new Map<string,any>(),owner:'me',card:'card',atWrite:()=>{}}));
vi.mock('../../src/hosts/sillytavern/atlas-source',()=>({cardKey:()=>store.card}));
vi.mock('../../src/hosts/sillytavern/st',async orig=>({...await orig<object>(),ctx:()=>({getRequestHeaders:()=>({})})}));
vi.mock('../../src/hosts/sillytavern/world-files',async orig=>({...await orig<object>(),account:()=>store.owner,
  localRecord:async(owner:string,key:string,action:string,value?:any,accept?:(prior:any)=>boolean)=>{
    const k=owner+':'+key,old=store.db.get(k);
    if(action==='read')return structuredClone(old);
    if(accept&&!accept(old))throw Error('stale');
    store.db.set(k,structuredClone(value));
    store.atWrite();
  },
}));
beforeEach(()=>{store.db.clear();store.atWrite=()=>{};store.owner='me';store.card='card';});
afterEach(()=>vi.unstubAllGlobals());
const snapshot=():WorkSnapshot=>({kind:'extract',started:1,limit:8,total:4,done:1,failed:0,saved:1,phase:'running',
  states:{pending:1,succeeded_valid:1},reused:0,retries:0,...priceTotals([{usd:0.1},{}])});
const next=()=>new Promise<void>(r=>setTimeout(r,0));
const atlas=()=>new AtlasRun({calls:5,rpm:0,usd:1,retries:0,split:false,timeout:30},new AbortController().signal,
  {extract:1,review:1,scout:1});
describe('M30.4 · truthful costs and read-only recovery',()=>{
  it('keeps reported, zero, estimated and unpriced requests distinct',()=>{
    const totals=priceTotals([{usd:0.01},{usd:0.02,estimated:true},{usd:0},{usd:-1},{usd:NaN},{}]);
    expect(totals).toEqual({sent:6,actual:0.01,estimate:0.02,reported:2,estimated:1,unknown:3});
    expect(costs(totals).map(x=>x.kind)).toEqual(['known','estimate','unknown']);
    expect(costs(priceTotals([{}]))).toEqual([{kind:'unknown',text:'费用未知 1 次'}]);
    expect(costs(priceTotals([{usd:1e-9}]))[0].text).toContain('< $0.000001');
  });
  it('never presents an old live receipt as a resumable worker or injects private text',()=>{
    const v=snapshot();
    (v.states as any)['<script>']=7;
    const receipt=readReceipt({id:'id',value:v})!;
    expect(receipt.phase).toBe('interrupted');
    expect(receipt.states).toEqual({dispatched_outcome_unknown:1,succeeded_valid:1});
    expect(renderWork(receipt)).not.toMatch(/script|button|继续派发/);
    expect(v.states.pending).toBe(1);
  });
  it('rejects malformed state, enum, money and count fields',()=>{
    for(const patch of [{sent:0},{done:20},{kind:'__proto__'},{phase:'toString'},{actual:NaN},{limit:-1},{batches:'<p>'}]){
      expect(readReceipt({id:'id',value:{...snapshot(),...patch} as any})).toBeUndefined();
    }
  });
  it('separates chat, account, session, world, branch and excludes mutable revision',()=>{
    let chat='chat';const camp={sessionId:'s',branchId:'b',revision:2};
    const host:any={getCampaign:()=>camp,chatId:()=>chat};
    const id=()=>taskSpace(host),ids=new Set([id()]);
    camp.revision++;expect(ids.has(id())).toBe(true);
    for(const change of [()=>camp.branchId='c',()=>store.card='new',()=>store.owner='other',()=>chat='c2',()=>camp.sessionId='s2']){
      change();ids.add(id());
    }
    expect(ids.size).toBe(6);
  });
  it('displays retries, backup, known cache and price separately without prompts',()=>{
    const html=renderRun({op:'normal',started:4,ended:9,outcome:'committed',calls:[{usd:1,cached:20,model:'HIDE'},{estimated:true,usd:2},{}],
      steps:[{state:'retry',key:'empty_retry',detail:'HIDE'},{state:'fallback',key:'backup',detail:'HIDE'}]} as any);
    for(const label of ['重试标记 1','切换备用 1','缓存命中 20','已报告','估算','未知 1 次'])expect(html).toContain(label);
    expect(html).not.toContain('HIDE');
  });
  it('distinguishes active drain, saved, stopped, unsaved and uncertain results',()=>{
    const c=snapshot();
    expect(localPhase(c,true,true,false,false,false)).toBe('pausing');
    expect(localPhase(c,false,false,true,false,false)).toBe('review');
    c.states={returned:1};
    expect(localPhase(c,true,true,false,false,false)).toBe('paused');
    expect(localPhase(c,false,false,true,true,false)).toBe('saving');
    expect(localPhase(c,false,false,true,false,false)).toBe('stopped');
    expect(localPhase(c,false,false,false,false,true)).toBe('complete');
  });
});
describe('M30.4 · dispatch gates',()=>{
  it('a fast second pause wins over a pending wake; abort frees every waiter',async()=>{
    const ac=new AbortController(),gate=new DispatchHold();gate.pause();
    const parked=Promise.allSettled([gate.wait(ac.signal),gate.wait(ac.signal)]);
    gate.resume();gate.pause();await next();ac.abort();
    expect((await parked).map(x=>x.status)).toEqual(['rejected','rejected']);
  });
  it('stops while registering a step before the network, no fake charge',async()=>{
    const ac=new AbortController(),steps=new WorkSteps('me','doc',ac.signal,()=>true,5);
    const gate=steps.hold=new DispatchHold();
    store.atWrite=()=>gate.pause();
    const send=vi.fn(async()=>'output');
    const result=steps.request('passage',['first'],['hello'],send);
    await next();expect(steps.counts().states).toEqual({not_sent:1});
    ac.abort();await expect(result).rejects.toBeTruthy();
    expect(send).not.toHaveBeenCalled();
    expect(steps.counts()).toMatchObject({sent:0,unknown:0});
    expect([...store.db.values()][0].attempts[0].state).toBe('stopped');
  });
  it('re-checks the owner on wake instead of sending into a new chat',async()=>{
    let valid=true;
    const steps=new WorkSteps('me','doc',new AbortController().signal,()=>valid,5);
    const gate=steps.hold=new DispatchHold();gate.pause();
    const send=vi.fn(async()=>'output');
    const work=steps.request('extract',['a'],{},send);
    valid=false;gate.resume();
    await expect(work).rejects.toThrow();expect(send).not.toHaveBeenCalled();
  });
  it('waits for a held atlas before consuming any new request slot',async()=>{
    const q=atlas(),fn=vi.fn(async()=>42);q.toggleDispatch();
    const work=q.call('extract','a',fn);
    await next();expect(q.attempted).toBe(0);expect(fn).not.toHaveBeenCalled();
    q.toggleDispatch();expect(await work).toBe(42);expect(fn).toHaveBeenCalledTimes(1);
  });
  it('a safety limit can never be released by the manual hold button',async()=>{
    const q=atlas(),send=vi.fn(async()=>'ok');q.toggleDispatch();
    const pending=q.call('review','b',send);
    q.charge(null);q.toggleDispatch();
    await expect(pending).rejects.toThrow(/金额/);expect(send).not.toHaveBeenCalled();
  });
  it('persists every charged attempt but does not count a returned cache hit twice',async()=>{
    const steps=new WorkSteps('me','doc',new AbortController().signal,()=>true,5);
    await expect(steps.request('passage',['x'],{},async bill=>{bill(0.2,true);return 'bad';},()=>{throw Error('format');})).rejects.toThrow();
    const send=vi.fn(async (bill:(n:number,est:boolean)=>void)=>{bill(0.03,false);return 'ok';});
    await steps.request('passage',['x'],{},send);
    await steps.request('passage',['x'],{},send);
    await steps.settle(['x']);
    expect(send).toHaveBeenCalledTimes(1);
    expect(steps.counts()).toMatchObject({sent:2,retries:1,actual:0.03,estimate:0.2,reused:1,states:{succeeded_valid:1,returned_malformed_billed:1}});
  });
});
const job=(patch:object={},pending=['read:a'])=>({version:1,rev:'1',pending,
  job:{id:'id',epoch:7,phase:'paused',kind:'read',total:3,done:1,failed:0,calls:2,limit:8,spent:0,unknown:1,active:{},
    title:'DO_NOT_SHOW',message:'DO_NOT_SHOW',...patch}} as unknown as JobResult);
function service(data:JobResult,afterRead=()=>{}){
  const seen:any[]=[];
  vi.stubGlobal('fetch',async(url:string,init:any)=>{
    expect(url).toBe('/api/plugins/canon-memory/jobs');
    seen.push(JSON.parse(init.body));
    afterRead();
    return {ok:true,json:async()=>data};
  });
  return seen;
}
describe('M30.4 · server reconnection and guarded controls',()=>{
  it('queries status only, hides story details and avoids treating a missing bill as free',async()=>{
    const calls=service(job());
    const result=await checkJob('world',()=>true);
    expect(calls).toEqual([{space:'world',action:'status'}]);
    const html=renderJob(result);
    expect(html).toContain('可能重复计费');
    expect(html).not.toMatch(/DO_NOT_SHOW|\$0|read:a/);
  });
  it.each([{id:'new'},{epoch:9},{phase:'running'}])('rejects stale intent %o',async change=>{
    const calls=service(job(change));
    await expect(checkJob('world',()=>true,{action:'resume',seen:job()})).rejects.toThrow();
    expect(calls).toHaveLength(1);
  });
  it('requires a fresh confirmation for a different pending set of identical size',async()=>{
    const calls=service(job({},['read:b']));
    await expect(checkJob('world',()=>true,{action:'resume',seen:job()})).rejects.toThrow();
    expect(calls).toHaveLength(1);
  });
  it('sends only the verified server identity and pending list after confirmation',async()=>{
    const calls=service(job());
    await checkJob('world',()=>true,{action:'resume',seen:job()});
    expect(calls).toEqual([{space:'world',action:'status'},{space:'world',action:'resume',id:'id',epoch:7,confirm:['read:a']}]);
  });
  it('never sends a command after leaving during the preflight',async()=>{
    let valid=true;
    const calls=service(job(),()=>{valid=false;});
    await expect(checkJob('world',()=>valid,{action:'cancel',seen:job()})).rejects.toThrow();
    expect(calls).toHaveLength(1);
  });
  it('does not retry a mutation on a lost acknowledgement',async()=>{
    const fetcher=vi.fn().mockResolvedValueOnce({ok:true,json:async()=>job({phase:'running'},[])})
      .mockRejectedValueOnce(Error('offline'));
    vi.stubGlobal('fetch',fetcher);
    await expect(checkJob('world',()=>true,{action:'pause',seen:job({phase:'running'},[])})).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});

const demo=readFileSync(join(ROOT,'examples','demo','demo.canon.json'),'utf8');
async function readHistory(failSave=false){
  const x=makeEngine();
  x.host.chat=[{role:'gm',text:'Morning at the harbor',mid:'a',vid:'v0'}];
  await x.engine.bind(demo,{startTick:tick(1,9,30),mode:'existing'});
  x.host.chat.push({role:'user',text:'Check the ledger',mid:'b',vid:'v0'},
    {role:'gm',text:'The bell rings',mid:'c',vid:'v0'});
  x.model.calls.length=0;
  let once=false;
  const pause=async()=>{
    const task=x.engine.backfillTask;
    if(!once&&task){
      once=true;x.engine.controlBackfill(task.signal,'pause');
      if(failSave)x.host.failNextSaves=1;
    }
  };
  x.model.taskGate.evaluate=pause;
  x.model.taskGate.extract_user=pause;
  const promise=x.engine.reconcile('binding',{allowModel:true}).then(()=> 'ok',e=>e.kind??e.message);
  await vi.waitFor(()=>expect(once).toBe(true));
  if(!failSave)await vi.waitFor(()=>expect(x.engine.backfillTask?.waiting).toBe(true));
  return {...x,promise,read:()=>x.model.calls.filter(c=>c.task==='evaluate'||c.task==='extract_user').length};
}
describe('M30.4 · backfill checkpoints',()=>{
  it('writes the completed floor before waiting, resumes once, ignores a stale signal',async()=>{
    const {engine,host,read,promise}=await readHistory();
    const ctrl=engine.backfillTask!;
    expect(ctrl.saved).toBe(1);expect(read()).toBe(1);
    expect(Object.keys(host.persisted!.campaign!.interpretations).length).toBeGreaterThan(0);
    engine.controlBackfill(new AbortController().signal,'resume');
    await next();expect(engine.backfillTask?.waiting).toBe(true);
    engine.controlBackfill(ctrl.signal,'resume');engine.controlBackfill(ctrl.signal,'resume');
    expect(await promise).toBe('ok');expect(read()).toBe(3);expect(engine.backfillTask).toBeUndefined();
  });
  it('stops without starting another floor while paused',async()=>{
    const {engine,promise,read}=await readHistory();
    engine.controlBackfill(engine.backfillTask!.signal,'stop');
    expect(await promise).toBe('cancelled');expect(read()).toBe(1);
  });
  it('rejects a changed transcript before any further paid work',async()=>{
    const {engine,promise,read,host}=await readHistory();
    host.chat[1].text='a different action';
    engine.controlBackfill(engine.backfillTask!.signal,'resume');
    expect(await promise).toBe('stale_response');expect(read()).toBe(1);
  });
  it('a failed checkpoint prevents proceeding to another model call',async()=>{
    const {promise,read,engine}=await readHistory(true);
    expect(await promise).toBe('persistence_failure');expect(read()).toBe(1);
    expect(engine.backfillTask).toBeUndefined();
  });
});
