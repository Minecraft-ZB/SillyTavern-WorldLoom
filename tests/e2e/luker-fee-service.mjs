// Bundle for execution INSIDE a disposable, network-disabled Luker container with a tmpfs PostgreSQL sidecar.
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import pg from 'pg';
import {registerJobs} from '../../server/canon-memory/jobs.mjs';
import {ensureSchema} from '../../server/canon-memory/db-config.mjs';
import {ensureSync} from '../../server/canon-memory/sync.mjs';
import {feeReport} from '../../src/hosts/sillytavern/server-fees.ts';
import {networkInterfaces} from 'node:os';
assert.equal(process.env.WL_DISPOSABLE_LUKER,'1');
assert.ok(Object.values(networkInterfaces()).flat().every(x=>x.internal));
const db=new pg.Pool({host:'127.0.0.1',port:5432,user:'postgres',database:'m304b',ssl:false});
const owner='fixtures-'+randomBytes(6).toString('hex'),space='a'.repeat(64),id='job_'+randomBytes(12).toString('hex');
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const batches=Array.from({length:4},(_,i)=>{
  const title='隔离样本 '+i,body='钟楼的第 '+i+' 条记录。',keys=[],hash=digest([title,keys,body]);
  return [{unit:{title,body,keys,hash,refs:[{book:'测试',uid:i+1,title,part:1}],lane:'综合'},
    anchors:[],stamp:digest([hash])}];
});
const plan={title:'钟楼 · 后台分账测试',kind:'scout',batches,routes:{scout:{
  id:'story',model:'deepseek-flash',source:'deepseek',fingerprint:'b'.repeat(64)}},
  settings:{counts:{scout:1,review:1,extract:1},channels:{scout:{isolated:true,effort:'default',prefix:''}},
  policy:{calls:10,rpm:0,usd:0,retries:0,timeout:60},output:0,audit:0}};
const content=JSON.stringify({rows:[{id:1,kind:'other',scope:'unknown',confidence:'low',core:false,quote:'钟楼',why:'无时间线索',links:[]}]});
const usage={prompt_tokens:1000,completion_tokens:100,prompt_cache_hit_tokens:200};
const bills=[{cost:{usd:0.01},usage},{usage},{},{cost:0,usage}];
let calls=0,post,stop;
const legacySpace='c'.repeat(64);
let legacyCalls=0,legacyPause;
async function legacySend(){
  const n=legacyCalls++;
  // Real pause after dispatch. The first completed request belongs to the old ledger.
  if(n===0)legacyPause=await run({action:'pause',space:legacySpace,id,epoch:1});
  return {status:200,data:{choices:[{message:{content}}],...bills[n]}};
}
const start=(legacy=false)=>{
  stop=registerJobs({post(path,fn){assert.equal(path,'/jobs');post=fn;}},db,{owner},async()=>({
    pins:{},senders:{scout:legacy?legacySend:async()=>({status:200,data:{choices:[{message:{content}}],...bills[calls++]}})}
  }));
};
async function run(body){
  let response,code=200;
  const res={set(){},sendStatus(n){code=n;},status(n){code=n;return res;},json(v){response=v;}};
  await post({user:{profile:{handle:owner},directories:{chats:'isolated'}},body:{space,...body}},res);
  assert.equal(code,200,JSON.stringify(response));
  return response;
}
try {
  await ensureSchema(db);await ensureSync(db);
  await db.query("INSERT INTO ce.sync_head(owner,space) VALUES ($1,'user'),($1,$2)",[owner,space]);
  start();
  const request={action:'start',id,rev:'0',prefsRev:'0',plan};
  const submitted=await run(request);
  let state=submitted.job;
  for(let i=0;i<150&&state.phase==='running';i++){
    await new Promise(r=>setTimeout(r,100));state=(await run({action:'status'})).job;
  }
  assert.equal(state.phase,'done',JSON.stringify(state));
  assert.equal(state.failed,0,JSON.stringify(state));
  assert.equal(state.done,4);assert.equal(calls,4);
  await stop();start();
  const {jobs}=await run({action:'list'});
  assert.equal(jobs.length,1);
  assert.deepEqual(jobs[0].fees,state.fees);
  const {totals,lines}=feeReport(jobs[0]);
  assert.ok(totals,JSON.stringify(jobs));
  assert.equal(totals.reported,2);assert.equal(totals.actual,.01);
  assert.equal(totals.estimated,1);assert.ok(totals.estimate>0);
  assert.equal(totals.unknown,1);assert.equal(totals.sent,4);
  assert.equal(jobs[0].fees.stages.scout.cached,600);
  assert.equal((await run(request)).job.id,id);assert.equal(calls,4);
  await stop();start(true);
  await db.query("INSERT INTO ce.sync_head(owner,space) VALUES ($1,$2)",[owner,legacySpace]);
  await run({...request,space:legacySpace});
  async function waitFor(phase){
    let s;
    for(let i=0;i<100;i++){
      await new Promise(r=>setTimeout(r,90));
      s=(await run({action:'status',space:legacySpace})).job;
      if(s.phase===phase)return s;
    }
    assert.fail(JSON.stringify(s));
  }
  const paused=await waitFor('paused');
  assert.equal(paused.done,1,JSON.stringify(paused));assert.equal(legacyCalls,1);
  assert.equal(legacyPause.job.phase,'pausing');
  await stop();
  // Mimic a pre-upgrade record by removing ONLY the optional breakdown in this fixture.
  const edit=await db.query("UPDATE ce.atlas_job SET state=state-'fees' WHERE owner=$1 AND space=$2 AND state->>'phase'='paused'",[owner,legacySpace]);
  assert.equal(edit.rowCount,1);
  start(true);
  const prior=(await run({action:'status',space:legacySpace})).job;
  assert.equal(prior.fees,undefined);assert.equal(legacyCalls,1);
  assert.equal(feeReport(prior).totals,undefined);
  await run({action:'resume',space:legacySpace,id,epoch:prior.epoch});
  const resumed=await waitFor('done');
  assert.equal(legacyCalls,4);assert.equal(resumed.done,4);
  assert.deepEqual(resumed.fees.prior,{spent:.01,calls:1,unknown:0});
  const breakdown=feeReport(resumed);
  assert.equal(breakdown.totals.sent,3);assert.equal(breakdown.totals.actual,0);
  assert.equal(breakdown.totals.estimated,1);assert.equal(breakdown.totals.unknown,1);
  assert.match(breakdown.lines.join(' '),/接续前 1 次.*未分开/);
  console.log(JSON.stringify({version:1,jobs,lines,calls,legacy:{legacyCalls,fees:resumed.fees,lines:breakdown.lines}}));
} finally {await stop?.();await db.end();}
