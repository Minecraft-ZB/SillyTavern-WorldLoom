import {beforeEach, describe, expect, it, vi} from 'vitest';
import {WorkSteps} from '../../src/hosts/sillytavern/work-steps';
import {rateLimited, extractionPlan} from '../../src/hosts/sillytavern/work-policy';
import {runAutoExtraction} from '../../src/hosts/sillytavern/world-extract';
import {emptyWorld, splitBook} from '../../src/hosts/sillytavern/world-draft';
import {AtlasRun} from '../../src/hosts/sillytavern/atlas-run';
import {synthesizeNovelDeepPack, synthesisSteps} from '../../src/hosts/sillytavern/world-novel-deep';

const storage = vi.hoisted(()=>({db:new Map<string,any>(),failWrite:0,writes:0}));
vi.mock('../../src/hosts/sillytavern/world-files',()=>({
  localRecord:async(owner:string,key:string,action:string,value?:any,accept?:(prior:any)=>boolean)=>{
    const k=owner+':'+key,old=storage.db.get(k);
    if(action==='read')return structuredClone(old);
    if(++storage.writes===storage.failWrite||accept&&!accept(old))throw Error('storage denied');
    storage.db.set(k,structuredClone(value));
  },
}));
beforeEach(()=>{storage.db.clear();storage.failWrite=storage.writes=0;});
const make=(approved=false,signal=new AbortController().signal,scope='doc-v1',current=()=>true)=>
  new WorkSteps('account-a',scope,signal,current,3,()=>approved);
const unit=['u1'], content=[{content:'private input of user'}];
const cell=()=>Array.from(storage.db.values())[0];
const latest=()=>cell().attempts.at(-1);
describe('M30.1b long jobs and write receipts',()=>{
  it('registers before sending and releases staged data only after confirmed materialization',async()=>{
    const request=vi.fn(async()=>{expect(latest().state).toBe('pending');return '{"events":[]}';});
    await make().request('extract',unit,content,request);
    expect(latest().state).toBe('returned');
    const reopened=make();
    expect(await reopened.request('extract',unit,content,request)).toBe('{"events":[]}');
    expect(reopened.sent).toBe(0);
    expect(reopened.reused).toBe(1);
    await reopened.settle(['another']);
    expect(cell().result).toBeTruthy();
    await reopened.settle(unit);
    expect(latest().state).toBe('saved');
    expect(JSON.stringify([...storage.db])).not.toMatch(/private input|events/);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('fails closed if the intent cannot be stored',async()=>{
    const request=vi.fn();storage.failWrite=1;
    await expect(make().request('read',unit,content,request)).rejects.toThrow('未发送');
    expect(request).not.toHaveBeenCalled();
  });

  it('restarting while an answer is in flight requires fresh approval',async()=>{
    let release!:(s:string)=>void, notify!:()=>void;
    const gate=new Promise<string>(resolve=>{release=resolve;}), started=new Promise<void>(resolve=>{notify=resolve;});
    const request=vi.fn(async()=>{notify();return gate;});
    const one=make().request('read',unit,content,request);
    await started;
    try {
      await expect(make().request('read',unit,content,request)).rejects.toThrow(/未重复发送|没有重新发送/);
    }finally {release('answer');await one;}
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('stops on unknown and records that retrying after confirmation is a new attempt', async()=>{
    const task=make(true), fail=vi.fn(async()=>{throw Error('network error with private details');});
    await expect(task.request('read',unit,content,fail)).rejects.toThrow(/可能已经计费/);
    expect(latest().state).toBe('unknown');
    expect(JSON.stringify([...storage.db])).not.toContain('private');
    await expect(task.request('read',unit,content,fail)).rejects.toThrow();
    expect(fail).toHaveBeenCalledTimes(1);
    const resume=make(true);
    await resume.request('read',unit,content,async bill=>{bill(.03,true);return 'ok';});
    expect(latest().n).toBe(2);
    expect(resume.summary()).toContain('0.030000');
    expect(resume.summary()).toContain('估算');
  });

  it('separates document, step and input, including a changed passage',async()=>{
    const send=vi.fn(async()=>'ok');
    await make().request('read',unit,content,send);
    await make().request('read',unit,'v2',send);
    await make().request('review',unit,content,send);
    await make(false,undefined,'doc-v2').request('read',unit,content,send);
    expect(storage.db.size).toBe(4);
    expect(send).toHaveBeenCalledTimes(4);
  });

  it('a late answer cannot be written into another active document',async()=>{
    let current=true;
    const task=make(false,undefined,'doc',()=>current);
    await expect(task.request('read',unit,content,async()=>{current=false;return 'late';})).rejects.toThrow();
    expect(cell().result).toBeUndefined();
    expect(latest().state).toBe('unknown');
  });

  it('when the local staging write fails keeps the result, stops dispatch and allows save-only',async()=>{
    storage.failWrite=2;
    const job=make(),send=vi.fn(async()=>'valuable result');
    expect(await job.request('read',unit,content,send)).toBe('valuable result');
    await expect(job.request('review',unit,content,send)).rejects.toThrow('补存');
    await job.settle(unit);
    expect(latest().state).toBe('saved');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('refusal or a blank answer is not an invitation to repeat the request',async()=>{
    const job=make(),send=vi.fn(async()=>'   ');
    await expect(job.request('read',unit,content,send)).rejects.toThrow('结果未知');
    expect(latest().state).toBe('unknown');
    expect(job.summary()).toContain('费用未知');
  });

  it('an earlier confirmed step cannot be silently repeated from an older manuscript',async()=>{
    const first=make(), send=vi.fn(async()=>'stored result');
    await first.request('passage',unit,content,send);
    await first.settle(unit);
    await expect(make().request('passage',unit,content,send)).rejects.toThrow('没有重新发送');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it.each(['抱歉，无法提供内容。','', 'No response'])('does not repair a plain refusal or empty reply: %s',async raw=>{
    const d=emptyWorld(), send=vi.fn(async()=>raw);
    d.passages=splitBook('故事开头。','book.txt');
    const stats=await runAutoExtraction(d,d.passages,new AbortController().signal,send,()=>{},{retryDelayMs:()=>0});
    expect(send).toHaveBeenCalledTimes(1);
    expect(stats.failed).toBe(1);
  });

  it('a transport syntax error must not be mistaken for a malformed synthesis answer',async()=>{
    const d=emptyWorld();
    d.dossier={characters:{x:{name:'林岚',mentions:1,abilities:[],combatCues:[]}},orgs:{},relations:{},systems:{},rules:{}} as any;
    const send=vi.fn(async()=>{throw new SyntaxError('invalid JSON from proxy');});
    await expect(synthesizeNovelDeepPack(d,new AbortController().signal,send,undefined,{retryDelayMs:()=>0})).rejects.toThrow();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('limits the combined number of calls, including auto-synthesis',()=>{
    expect(extractionPlan(4,false)).toEqual({base:4,extra:0,max:12});
    expect(extractionPlan(4,true)).toEqual({base:4,extra:15,max:57});
    expect(rateLimited(new Error('HTTP 429 after timeout'))).toBe(false);
    expect(rateLimited(new Error('HTTP 429'))).toBe(true);
  });
});
describe('M30.1b network uncertainty stops before issuing another request',()=>{
  it.each(['HTTP 503','network error','timeout','HTTP 429 after timeout','failed to fetch','连接中断'])('%s', async error=>{
    const run=new AtlasRun({calls:7,retries:5,timeout:3,split:true,rpm:0,usd:0},new AbortController().signal,
      {scout:1,extract:1,review:1});
    const call=vi.fn(async()=>{throw Error(error);});
    await expect(run.call('extract','A',call)).rejects.toThrow();
    await expect(run.call('review','B',call)).rejects.toThrow(/已暂停/);
    const d=emptyWorld();
    d.passages=splitBook('第1章 来信\n林岚收到一封信。','book.txt');
    await expect(runAutoExtraction(d,d.passages,new AbortController().signal,call,()=>{},
      {retryDelayMs:()=>0})).rejects.toThrow();
    expect(call).toHaveBeenCalledTimes(2);
    expect(run.retries).toBe(0);
    expect(d.passages[0].status).toBe('failed');
  });
  it('never sends again on synthesis checkpoint failure, including errors mentioning JSON',async()=>{
    const d=emptyWorld();
    d.dossier={characters:{x:{name:'林岚',mentions:1,abilities:[],combatCues:[]}},orgs:{},relations:{},systems:{},rules:{}} as any;
    expect(synthesisSteps(d)).toBe(1);
    const ask=vi.fn(async()=>'{"characters":[{"name":"林岚","static_description":"旅人"}]}');
    await expect(synthesizeNovelDeepPack(d,new AbortController().signal,ask,undefined,{
      onCheckpoint:async()=>{throw new Error('unable to write JSON');},retryDelayMs:()=>0,
    })).rejects.toThrow('write JSON');
    expect(ask).toHaveBeenCalledTimes(1);
    expect(Object.keys(d.synthesis!)).toHaveLength(1);
    expect(d.dossier?.synthesizedAt).toBeUndefined();
  });
});
