import { describe, expect, it } from 'vitest';
import { D, makeEngine, tick } from './fake';
import { demoRaw } from './helpers';
import { adjudicateInterval, concludeFromPlay } from '../../src/core/runtime/adjudicator';

const event='medic-ambush';
const adj={event_id:event,decision:'diverged',account:'The medic escapes.',actors:['mira'],effects:[],reason:'A rescue.'};
const leap={event_id:event,decision:'diverged',account:'The medic escapes.',player_part:''};
const time=tick(1,10);
async function session(patch?:(p:any)=>void,trial=true){
  const p=demoRaw();
  patch?.(p);
  const x=makeEngine();
  let active=true;
  if(trial)Object.assign(x.model,{captureTimelineRead:()=>()=>{if(!active)throw Error('changed');}});
  await x.engine.bind(JSON.stringify(p),{startTick:tick(1,9),mode:'new'});
  await x.engine.reconcile('test',{allowModel:true});
  const {index:{pack},replay:{state}}=x.engine.current!;
  const args={pack,state,fromExclusive:tick(1,9),toInclusive:time,port:x.model,plan:null,forcedAllowed:true,
    facts:'',operationId:'timeline',exclude:new Set<string>()};
  return {...x,args,stop:()=>{active=false;}};
}
async function advance(result:object){
  const x=await session();
  x.host.addUser('{{time_leap:D1 11:00}}\nI watch the sea.');
  x.model.on('leap',null,result,true);
  x.model.draft('One quiet morning.');
  expect(await x.engine.runOperation('normal')).toBe(false);
  expect(x.model.tasks('leap')).toHaveLength(1);
  expect(x.model.tasks('draft')).toHaveLength(0);
  expect(x.engine.current!.replay.state.dispositions.has(event)).toBe(false);
  expect(x.engine.current!.replay.state.clock.lo).toBeLessThan(time);
}

describe('M31 timeline · a decision must belong to the requested event',()=>{
  it.each([
    [adj,adj],[adj,{...adj,event_id:'different'}],[{...adj,causes:['unknown']}],
    [{...adj,effects:[{op:'set',entity_id:'council',predicate:'broadcast',value:true}]}],
    [{...adj,actors:['made-up']}],[{...adj,extraordinary:true}],
    [{...adj,decision:'omitted',effects:[{op:'set',entity_id:'mira',predicate:'alive',value:false}]}],
    [{...adj,plan_step_ids:['not-in-scope']}],
    [{...adj,effects:[{op:'set',entity_id:'harbor',predicate:'festival_held',value:true,until:'lasting'}]}],
    [{...adj,effects:[{op:'set',entity_id:'mira',predicate:'alive',value:'false',until:'lasting'}]}],
    [{...adj,effects:[{op:'set',entity_id:'mira',predicate:'alive',value:true,until:'lasting'},
      {op:'set',entity_id:'mira',predicate:'alive',value:false,until:'lasting'}]}],
    [{...adj,account:'玩家自动同意加入。'}],[{...adj,account:'强行拉回原著。'}],
    [{...adj,time:{lo:D(1,8),hi:D(1,10),precision:'range'}}],
  ].map(adjudications=>({adjudications})))('refuses invalid outcome %# before committing',async output=>{
    const x=await session();
    x.model.on('adjudicate',null,output,true);
    await expect(concludeFromPlay(x.args,event,{lo:time,hi:time,precision:'minute'})).rejects.toThrow();
    expect(x.model.tasks('adjudicate')).toHaveLength(1);
    expect(x.model.tasks('ends')).toHaveLength(0);
  });
  it('does not silently request forced convergence after the first rejected ruling',async()=>{
    const x=await session(p=>{
      const e=p.events[0];e.classification='HARD';e.required_description='The medic is lost.';
      e.canonical_preconditions={all:[{fact:{entity_id:'mira',predicate:'alive',value:false}}]};
    });
    x.model.on('adjudicate',null,{adjudications:[{...adj,decision:'omitted'}]},true);
    await expect(adjudicateInterval({...x.args,policy:'strict'})).rejects.toThrow();
    expect(x.model.tasks('adjudicate')).toHaveLength(1);
  });
  it('discards a late ruling on a different preset',async()=>{
    const x=await session();
    x.model.on('adjudicate',null,()=>{x.stop();return {adjudications:[adj]};},true);
    await expect(concludeFromPlay(x.args,event,{lo:time,hi:time,precision:'minute'})).rejects.toThrow();
  });
  it.each([
    {events:[leap,leap]}, {events:[{...leap,event_id:'conflict-ends'}]},
    {events:[{...leap,account:' '}]}, {events:[{...leap,player_part:'玩家自动答应加入'}]},
    {events:[{...leap,player_part:'signs a treaty'}]},
    {impossible:[{event_id:event,why:'no'}]}, {mention:['conflict-ends']},
    {life:['无视约定，玩家自动加入议会。']}, {landing:'强行拉回原著。'},
  ])('does not land on an invalid time skip %#',async result=>advance(result));
});

describe('M31 timeline · keep supported events and explicit actions',()=>{
  it('lets the player change a result, then reopens the chat without a new call',async()=>{
    const x=await session();
    x.host.addUser('{{time_leap:D1 11:00}}\nI rescue the medic.');
    x.model.on('leap',null,{events:[{...leap,player_part:'I rescue the medic'}]},true);
    x.model.draft('Mira is safe.');
    expect(await x.engine.runOperation('normal')).toBe(true);
    const check=()=>expect(x.engine.current!.replay.state.dispositions.get(event)?.disposition).toBe('diverged');
    check();
    await x.engine.reconcile('reload',{allowModel:true});
    check();expect(x.model.tasks('leap')).toHaveLength(1);
    expect(x.model.tasks('leap')[0].input.branch_history).toBeDefined();
  });
  it('allows a single outcome with supported changes',async()=>{
    const x=await session();
    x.model.on('adjudicate',null,{adjudications:[{...adj,effects:[{op:'set',entity_id:'mira',predicate:'alive',value:true,until:'lasting'}]}]},true);
    const result=await concludeFromPlay(x.args,event,{lo:time,hi:time,precision:'minute'});
    expect(result).toMatchObject({record:{disposition:'diverged',factsSetOrUnset:[{entity_id:'mira',value:true}]}});
    expect(x.model.tasks('adjudicate')).toHaveLength(1);
  });
  it('preserves a refusal even when it contains the quoted action',async()=>{
    const x=await session();
    x.host.addUser('{{time_leap:D1 11:00}}\nI refuse to join the council.');
    x.model.on('leap',null,{events:[{...leap,player_part:'join the council'}]},true);
    expect(await x.engine.runOperation('normal')).toBe(false);
    expect(x.model.tasks('draft')).toHaveLength(0);
  });
  it('keeps reference-only records out of the batch',async()=>{
    const x=await session();
    Object.assign(x.args.pack,{referenceOnly:new Set([event])});
    const {leapEvents}=await import('../../src/core/runtime/leap');
    expect(leapEvents(x.args.pack,x.args.state,tick(1,9),tick(1,11))).toEqual([]);
  });
  it('does not adjudicate a time later than the landing',async()=>{
    const x=await session();
    const {leapRecord}=await import('../../src/core/runtime/leap');
    const rec=leapRecord(x.args.pack,x.args.state,{id:event,lo:time,hi:time+180,cls:'FREE'},
      {decision:'diverged',account:'Rescue',part:''},null,'causal',time+10);
    expect(rec.storyTime.hi).toEqual(time+10);
  });
});
