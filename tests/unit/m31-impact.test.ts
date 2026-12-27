import { describe, expect, it } from 'vitest';
import { makeEngine, tick, at, occ } from './fake';
import { demoRaw } from './helpers';
import { checkImpact } from '../../src/core/runtime/impact-evidence';

const target = 'conflict-begins';
const meeting = 'The Council greets Union delegates.';
const origin = { origin:'player', actors:['council','union'] };
const evidence = (id:string, change:object={}) => ({
  event_id:target, status:'severed', cited_occurrence_ids:[id], reason:'The meeting ended the war.', ...change,
});
const proposal = (change:object={}) => ({
  changed:[], affected_anchors:[target], affected_steps:[], scope:'local', severity:'major', replan:true,
  explanation:'The conflict can no longer happen.', ...change,
});
type Input = {accepted_occurrences:{occurrence_id:string; title:string}[]};
async function game(trial=true, start=tick(1,10,30)) {
  const x=makeEngine();
  if (trial) Object.assign(x.model,{captureImpactRead:()=>()=>{}});
  await x.engine.bind(JSON.stringify(demoRaw()),{startTick:start,mode:'new'});
  await x.engine.reconcile('test',{allowModel:true});
  const c=()=>x.engine.campaign()!;
  const state=()=>({
    plan:x.engine.activePlan()?.status,
    force:(c() as any)._impactForced,affected:(c() as any)._affectedAnchors,
    banners:Object.values(c().interpretations).flat().filter(i=>i.banner).length,
    changes:c().ledgerRecords.filter(r=>r.kind==='causal_erosion').length,
    semantic:x.engine.erosionView(true).get(target)?.semantic,
  });
  const play=async (text=meeting, patch:object={}, minute=35)=>{
    x.host.addUser('I observe the harbor.');
    x.model.draft(text);
    x.model.on('evaluate',null,{scene_end:at(1,10,minute),occurrences:[occ('o1','Meeting',text,origin)],...patch},true);
    const before=x.model.tasks('impact').length;
    expect(await x.engine.runOperation('normal')).toBe(true);
    expect(x.host.chat.at(-1)?.text).toContain(text);
    expect(x.model.tasks('impact').length-before).toBe(1);
  };
  return {...x,c,state,play};
}
const unchanged={plan:'active',force:undefined,affected:undefined,banners:0,changes:0,semantic:undefined};

describe('M31 · separate a proposed impact from an established change',()=>{
  it.each([
    {scope:'unknown',replan:false,severity:'none'},
    {scope:'global',replan:false},
    {scope:'global',affected_anchors:[]},
    {scope:'local',severity:'none'},
    {affected_anchors:['made-up']},
    {affected_steps:['invented']},
    {affected_anchors:[target,target]},
    {changed:[{entity_id:'union',predicate:'exists'}]},
  ])('a guess or unrelated identifier cannot invalidate the plan %#',async patch=>{
    const x=await game();
    x.model.on('impact',null,proposal(patch));
    await x.play();
    expect(x.state()).toEqual(unchanged);
  });
  it.each([
    {status:'intact',cited_occurrence_ids:[]},
    {status:'weakened',reason:'Maybe they will surrender.'},
    {status:'severed',reason:''},
    {status:'severed'},
  ])('a genuine greeting is no evidence of a destroyed route %#',async patch=>{
    const x=await game();
    x.model.on('impact',null,(i:Input)=>proposal({replan:false,anchor_erosions:[evidence(i.accepted_occurrences[0].occurrence_id,patch)]}));
    await x.play();
    expect(x.state()).toEqual(unchanged);
  });
  it('conflicting decisions for the same event invalidate both rows',async()=>{
    const x=await game();
    x.model.on('impact',null,(i:Input)=>{
      const id=i.accepted_occurrences[0].occurrence_id;
      return proposal({replan:false,anchor_erosions:[evidence(id),evidence(id,{status:'intact',cited_occurrence_ids:[]})]});
    });
    await x.play();
    expect(x.state()).toEqual(unchanged);
  });
  it('cannot borrow a valid ID from another turn',async()=>{
    const x=await game();
    await x.play();
    const old=x.model.tasks('impact').at(-1)!.input.accepted_occurrences[0].occurrence_id;
    x.model.on('impact',null,proposal({replan:false,anchor_erosions:[evidence(old)]}));
    await x.play('The delegates sign the register.',{},40);
    expect(x.state()).toEqual(unchanged);
  });
  it('also protects the ordinary text route against unknown scope',async()=>{
    const x=await game(false);
    x.model.on('impact',null,proposal({scope:'unknown',replan:false}));
    await x.play();
    expect(x.state()).toEqual(unchanged);
  });
  it('an assessment arriving after a branch switch cannot affect the committed reply',async()=>{
    const x=await game();
    x.model.taskGate.impact=async()=>{x.c().branchId='next-branch';};
    x.model.on('impact',null,proposal({scope:'global'}));
    await x.play();
    expect(x.state()).toEqual(unchanged);
  });
  it('never stores a hidden decision behind a manual lock',async()=>{
    const x=await game();
    expect(await x.engine.setAnchorOverride(target,'lock_hard','not negotiable')).toBe(true);
    x.model.on('impact',null,(i:Input)=>proposal({anchor_erosions:[evidence(i.accepted_occurrences[0].occurrence_id)]}));
    await x.play();
    expect(x.engine.erosionView(true).get(target)?.override).toBe('lock_hard');
    expect(x.state()).toEqual({...unchanged,changes:1});
  });
  it('rechecking a greeting does not turn it into a confirmed cancellation',async()=>{
    const x=await game();
    await x.play();
    x.model.on('impact',null,(i:Input)=>proposal({anchor_erosions:[evidence(i.accepted_occurrences[0].occurrence_id)]}));
    const r=await x.engine.runCausalBackfill();
    expect(r.batchesRun).toBe(1);
    expect(r.semanticApplied).toBe(0);
    expect(r.semanticRejected).toBe(1);
    expect(x.state()).toEqual(unchanged);
  });
  it('shares one historic review for two concurrent clicks',async()=>{
    const x=await game();
    await x.play();
    const before=x.model.tasks('impact').length;
    const [a,b]=await Promise.all([x.engine.runCausalBackfill(),x.engine.runCausalBackfill()]);
    expect(a.batchesRun).toBe(1);
    expect(b).toEqual(a);
    expect(x.model.tasks('impact').length-before).toBe(1);
  });
});

const rescue='Mira survives.';
const saveMira={
  occurrences:[occ('o1','Ambush of Mira','Mira survives',{pack_event_id:'medic-ambush',disposition:'diverged',origin:'player',actors:['mira']})],
  transitions:[{op:'set',entity_id:'mira',predicate:'alive',value:true,quote:'Mira survives',occurrence_ref:'o1',until:'lasting'}],
};
const rescued=proposal({changed:[{entity_id:'mira',predicate:'alive'}],explanation:'The original broadcast route changed.'});
const typed=(text:string,predicate:string,value:boolean,until:any='lasting')=>({
  occurrences:[occ('o1',text,text,{actors:['council'],origin:'player'})],
  transitions:[{op:'set',entity_id:'council',predicate,value,quote:text,occurrence_ref:'o1',until}],
});
const decision=(predicate:string,extra:object={})=>(i:Input)=>proposal({
  changed:[{entity_id:'council',predicate}],
  anchor_erosions:[evidence(i.accepted_occurrences[0].occurrence_id,{reason:'The Council cannot participate.'})],
  ...extra,
});
describe('M31 · real changes and failure isolation',()=>{
  it('preserves a verified route change on reload without forcing a model rewrite',async()=>{
    const x=await game(true,tick(1,9,30));
    x.model.on('impact',null,rescued);
    await x.play(rescue,saveMira,5);
    const expected={...unchanged,plan:'stale',banners:1,affected:[target]};
    expect(x.state()).toEqual(expected);
    x.host.reload();
    await x.engine.reconcile('reload');
    expect(x.state()).toEqual(expected);
    expect(x.model.tasks('impact')).toHaveLength(1);
  });
  it('distinguishes a confirmed prerequisite from its loss',async()=>{
    const x=await game();
    const text='The Council broadcast is confirmed.';
    x.model.on('impact',null,decision('broadcast'));
    await x.play(text,typed(text,'broadcast',true));
    expect(x.state()).toEqual(unchanged);
  });
  it('can substantiate the loss of a required participant',async()=>{
    const x=await game();
    const text='The Council is dissolved.';
    x.model.on('impact',null,decision('exists',{replan:false}));
    await x.play(text,typed(text,'exists',false));
    expect(x.state().semantic?.status).toBe('severed');
    expect(x.state().changes).toBe(1);
    expect(x.state().force).toBeUndefined();
    const r=await x.engine.runCausalBackfill();
    expect(r.semanticApplied).toBe(0);
    expect(x.state().changes).toBe(1);
  });
  it.each([{scope:'unknown'},{explanation:'也许从此再不会有战争。'},{explanation:'That might ruin the original plan.'}])('holds a tentative conclusion even after a real branch change %#',async extra=>{
    const x=await game(true,tick(1,9,30));
    x.model.on('impact',null,{...rescued,...extra});
    await x.play(rescue,saveMira,5);
    expect(x.state()).toEqual(unchanged);
  });
  it.each(['save','cancel','profile','branch'])('keeps the committed reply on %s failure',async failure=>{
    const x=await game(true,tick(1,9,30));
    let changed=false;
    Object.assign(x.model,{captureImpactRead:()=>()=>{if(changed)throw Error('changed profile');}});
    x.model.taskGate.impact=async()=>{
      if(failure==='save') x.host.saveVerifiedFault='failed';
      if(failure==='cancel') x.engine.cancel();
      if(failure==='profile') changed=true;
      if(failure==='branch') x.c().branchId='other';
    };
    x.model.on('impact',null,rescued);
    await x.play(rescue,saveMira,5);
    expect(x.state()).toEqual(unchanged);
    expect(x.host.persisted.chat.at(-1)?.text).toContain(rescue);
    expect((x.host.persisted.campaign as any)?._affectedAnchors).toBeUndefined();
  });
  it('discards a history check after the context changed',async()=>{
    const x=await game();
    await x.play();
    x.model.taskGate.impact=async()=>{x.c().revision++;};
    await expect(x.engine.runCausalBackfill()).rejects.toThrow();
    expect(x.state()).toEqual(unchanged);
  });
});

describe('M31 · the cited record has to substantiate the claim',()=>{
  it.each([
    ['The broadcast remains off.','broadcast',false,'lasting'],
    ['The Council is unavailable for fifteen minutes.','exists',false,{minutes:15}],
    ['Maybe the Council was dissolved.','exists',false,'lasting'],
  ] as const)('rejects unsupported paths from %s',async (text,predicate,value,until)=>{
    const x=await game();
    x.model.on('impact',null,decision(predicate));
    await x.play(text,typed(text,predicate,value,until));
    expect(x.state()).toEqual(unchanged);
  });
  it('does not expand an unscoped global request, even on a real departure',async()=>{
    const x=await game(true,tick(1,9,30));
    x.model.on('impact',null,{...rescued,scope:'global',affected_anchors:[]});
    await x.play(rescue,saveMira,5);
    expect(x.state()).toEqual(unchanged);
  });
  it('cannot replan through a manual lock using a real upstream departure',async()=>{
    const x=await game(true,tick(1,9,30));
    expect(await x.engine.setAnchorOverride(target,'lock_hard')).toBe(true);
    x.model.on('impact',null,rescued);
    await x.play(rescue,saveMira,5);
    expect(x.state()).toEqual({...unchanged,changes:1});
  });
});

describe('M31 · evidence boundaries and recovery',()=>{
  it('a good reference offered only for a different event is still invalid',async()=>{
    const x=await game();
    const text='The Council is dissolved.';
    await x.play(text,typed(text,'exists',false));
    const id=x.model.tasks('impact').at(-1)!.input.accepted_occurrences[0].occurrence_id;
    const input={scope:'local',severity:'none',replan:false,explanation:'The Council no longer exists.'} as const;
    const evaluate=(ids:string[])=>checkImpact({...input,affected_steps:[],affected_anchors:[],changed:[],anchor_erosions:[evidence(id)]},
      {state:x.engine.current!.replay.state,pack:x.engine.pack(),policy:'causal',trial:true,source:'backfill',
       offered:[id],candidates:[target],byEvent:[{eventId:target,occurrenceIds:ids},{eventId:'conflict-ends',occurrenceIds:[id]}]});
    expect(evaluate([id]).accepted).toHaveLength(1);
    expect(evaluate([]).accepted).toHaveLength(0);
    expect(evaluate([]).rejected).toHaveLength(1);
  });
  it.each(['dispatched_unknown','readback_mismatch','wrong_chat_readback'] as const)('does not hide a save warning after %s',async fault=>{
    const x=await game(true,tick(1,9,30));
    x.model.taskGate.impact=async()=>{x.host.saveVerifiedFault=fault;};
    x.model.on('impact',null,rescued);
    await x.play(rescue,saveMira,5);
    expect(x.c().recoveryState.status).toBe('unsaved');
    expect(x.engine.status.phase).toBe('error');
    expect(x.host.persisted.chat.at(-1)?.text).toContain(rescue);
    const count=x.model.tasks('impact').length;
    await expect(x.engine.runCausalBackfill()).rejects.toThrow();
    expect(x.model.tasks('impact')).toHaveLength(count);
  });
  it('reloads a proven loss without adding a second record or repeating the assessment',async()=>{
    const x=await game();
    const text='The Council is dissolved.';
    x.model.on('impact',null,decision('exists',{replan:false}));
    await x.play(text,typed(text,'exists',false));
    const expected=x.state();
    expect(expected.semantic?.status).toBe('severed');
    x.host.reload();
    await x.engine.reconcile('reload');
    expect(x.state()).toEqual(expected);
    expect(x.model.tasks('impact')).toHaveLength(1);
  });
});
