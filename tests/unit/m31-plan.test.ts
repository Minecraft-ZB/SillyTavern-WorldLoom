import { describe, expect, it } from 'vitest';
import { at, D, makeEngine, occ, tick } from './fake';
import { demoRaw, load } from './helpers';
import { emptyState, factAt, type OccurrenceEntry } from '../../src/core/domain/reducer';
import { WorldIndex } from '../../src/core/domain/world-query';
import type { PlanOutput } from '../../src/core/runtime/planner';
import { planContinuity, validateFuture } from '../../src/core/runtime/plan-safety';

const a='conflict-begins', b='conflict-ends';
const step=(id:string,anchor:string,action:string,extra:object={})=>({
  step_id:id,actors:['council'],targets:['harbor'],earliest:D(1,9,30),latest:D(2,9),prerequisites:[],
  action,intended_effects:[],visibility:'secret',knowers:['council'],depends_on:[],means:'ordinary',
  serves_anchor:anchor,requires_player_consent:false,...extra,
});
const one=step('s1',a,'The Council posts a guard.');
const two=step('s2',b,'The Council prepares the second pier.',{earliest:D(2,10),latest:D(4,18)});
const start=[one,two];
const alive=(value:boolean)=>({entity_id:'mira',predicate:'alive',value});
async function game(trial=true, raw=demoRaw()) {
  const x=makeEngine();
  if(trial)Object.assign(x.model,{capturePlanRead:()=>()=>{}});
  await x.engine.bind(JSON.stringify(raw),{startTick:tick(1,9,30),mode:'new'});
  await x.engine.reconcile('test',{allowModel:true});
  const c=()=>x.engine.campaign()!, plan=()=>x.engine.activePlan();
  async function go(text='The sea is calm.',patch:object={}){
    x.host.addUser('I watch the harbor.');
    x.model.draft(text);x.model.on('evaluate',null,patch,true);
    return x.engine.runOperation('normal');
  }
  return {...x,go,c,plan};
}
const rescue='Mira survives. 她与议会约好明天在港口会合。';
const saved={
  scene_end:at(1,10,5),
  occurrences:[occ('o1','Rescue','Mira survives',{pack_event_id:'medic-ambush',disposition:'diverged',origin:'player',actors:['mira']}),
    occ('o2','约好在港口会合','她与议会约好明天在港口会合',{actors:['mira','council'],account:'她与议会约好明天在港口会合。',origin:'gm'})],
  transitions:[{op:'set',...alive(true),quote:'Mira survives',occurrence_ref:'o1',until:'lasting'}],
};
async function afterRescue(trial=true, raw=demoRaw()) {
  const x=await game(trial,raw);
  x.model.on('plan',null,{steps:start},true);
  x.model.on('impact',null,{changed:[{entity_id:'mira',predicate:'alive'}],affected_anchors:[a],affected_steps:[],
    scope:'local',severity:'major',replan:true,explanation:'The broadcast route changed.'},true);
  expect(await x.go(rescue,saved)).toBe(true);
  expect(x.plan()?.status).toBe('stale');
  expect((x.c() as any)._affectedAnchors).toEqual([a]);
  return x;
}
const fresh=step('s1',a,'The port authority closes the north gate.',{earliest:D(1,10,15)});
describe('M31 · generation and scoped replacement of future steps',()=>{
  it('uses a confirmed impact exactly once, preserves the other route and includes actual promises',async()=>{
    const x=await afterRescue();
    const untouched=x.plan()!.steps.find(s=>s.serves_anchor===b)!;
    x.model.on('plan',null,{steps:[fresh],protected_anchor_ids:[a]},true);
    expect(await x.go()).toBe(true);
    const calls=x.model.tasks('plan');
    expect(calls).toHaveLength(2);
    const data=calls[1].input;
    expect(data.protected_hard_detailed.map((h:any)=>h.id)).toEqual([a]);
    expect(data.continuity.retained_steps.map((s:any)=>s.step_id)).toEqual(['s2']);
    expect(JSON.stringify(data.continuity.commitments)).toContain('明天在港口会合');
    expect(data.continuity.settled.some((e:any)=>e.id==='medic-ambush'&&e.disposition==='diverged')).toBe(true);
    expect(x.plan()!.steps.find(s=>s.serves_anchor===b)).toEqual(untouched);
    expect(x.plan()!.steps.some(s=>s.action===fresh.action)).toBe(true);
    expect((x.c() as any)._affectedAnchors).toBeUndefined();
    expect(x.engine.current!.replay.state.dispositions.get('medic-ambush')?.disposition).toBe('diverged');
    expect(await x.go()).toBe(true);
    expect(x.model.tasks('plan')).toHaveLength(2);
  });
  it.each([
    ['rewrite meeting as chance',{steps:[{...fresh,actors:['council'],targets:['mira'],action:'让双方在码头偶遇。'}]}],
    ['restore death',{steps:[{...fresh,intended_effects:[alive(false)]}]}],
    ['untrue assumption',{steps:[fresh],assumptions:[{text:'Mira is dead.',fact:alive(false)}]}],
    ['erase agreement',{steps:[{...fresh,action:'抹去先前的约定，让双方从未约好在港口会合。'}]}],
    ['repeat settled event',{steps:[{...fresh,action:'Replay medic-ambush as if the rescue never happened.'}]}],
    ['take over unrelated route',{steps:[fresh,{...two,action:'Change the unrelated route.'}]}],
  ] as const)('refuses to %s without discarding the earlier plan',async(_,bad)=>{
    const x=await afterRescue();
    const original=structuredClone(x.plan());
    x.model.on('plan',null,bad);
    expect(await x.go()).toBe(false);
    expect(x.model.tasks('plan')).toHaveLength(2);
    expect(x.model.tasks('draft')).toHaveLength(1);
    expect(x.plan()).toEqual(original);
    expect((x.c() as any)._affectedAnchors).toEqual([a]);
    expect(factAt(x.engine.current!.replay.state,'mira','alive').value).toBe(true);
  });
  it.each([
    ['fictional actor',{actors:['fictional']}],['player as actor',{actors:['$player']}],
    ['direct choice',{action:'玩家被迫同意出发。'}],['cycle',{depends_on:['s2']}],
    ['reserved ID',{step_id:'side:foo'}],['blank action',{action:' '}],
    ['unknown knower',{knowers:['nope']}],['nonexistent target',{targets:['invented']}],
    ['impossible order',{depends_on:['s2'],latest:D(1,11)}],
    ['unauthorized forced mode',{means:'extraordinary'}],
    ['unknown dependency',{depends_on:['no-such-step']}],
    ['consent',{requires_player_consent:true}],
  ] as const)('rejects %s without paid replanning or an extraordinary retry',async(label,bad)=>{
    const x=await game();
    x.model.on('plan',null,{steps:[{...one,...bad},label==='cycle'?{...two,depends_on:['s1']}:two]});
    expect(await x.go()).toBe(false);
    expect(x.model.tasks('plan')).toHaveLength(1);
    expect(x.model.tasks('draft')).toHaveLength(0);
    expect(x.plan()).toBeNull();
  });
  it('a stale answer cannot install a plan before the normal end-of-task checks',async()=>{
    const x=await game();
    x.model.taskGate.plan=async()=>{x.c().branchId='different';};
    expect(await x.go()).toBe(false);
    expect(x.plan()).toBeNull();
    expect(x.c().planRevisions).toHaveLength(0);
  });
  it('new IDs cannot inherit completion from the old route',async()=>{
    const x=await game();
    x.model.on('plan',null,{steps:start},true);
    expect(await x.go(one.action,{occurrences:[occ('o1','Guard posted',one.action,{actors:['council'],origin:'gm'})],
      step_enactments:[{step_id:'s1',occurrence_ref:'o1',quote:one.action}]})).toBe(true);
    expect(x.engine.current!.replay.state.enactedSteps.has('s1')).toBe(true);
    x.plan()!.playerContextHash='old';
    x.model.on('plan',null,{steps:[fresh,{...two,depends_on:['s1']}]},true);
    expect(await x.go('Flags wave.')).toBe(true);
    const p=x.plan()!, t=p.steps.find(s=>s.action===fresh.action)!;
    expect(t.step_id).not.toBe('s1');
    expect(t.status).not.toBe('enacted');
    expect(p.steps.find(s=>s.serves_anchor===b)?.depends_on).toEqual([t.step_id]);
  });
  it.each([true,false])('a rumor cannot finish a planned step (explicit flag %s)',async flagged=>{
    const x=await game();
    x.model.on('plan',null,{steps:start});
    const rumor=flagged?'A guard stands by.':'A rumor about a guard.';
    expect(await x.go(rumor,{occurrences:[{...occ('o1','News',rumor,{actors:['council'],origin:'gm'}),unverified:flagged}],
      step_enactments:[{step_id:'s1',occurrence_ref:'o1',quote:rumor}]})).toBe(true);
    expect(x.engine.current!.replay.state.enactedSteps.has('s1')).toBe(false);
  });
});

describe('M31 · planner boundaries',()=>{
  it.each([
    ['closure',{steps:[]}],
    ['missing route',{steps:[one]}],
    ['missing label',{protected_anchor_ids:[a]}],
    ['duplicate anchor',{protected_anchor_ids:[a,b,a]}],
    ['bad type',{steps:[{...one,intended_effects:[alive(1 as any)]},two]}],
    ['invalid assumption',{assumptions:[{fact:alive(false),text:'The medic did not survive.'}]}],
    ['optional event',{steps:[one,two,step('option',null as any,'A detour')]}],
    ['contradictory values',{steps:[{...one,intended_effects:[alive(true),alive(false)]},two]}],
    ['impossible time',{steps:[{...one,latest:D(2,18)},two]}],
    ['wrong mode',{mode:'FORCED_CONVERGENCE'}],
  ])('stops before the draft on %s',async(_,reply)=>{
    const x=await game();
    x.model.on('plan',null,reply as object);
    expect(await x.go()).toBe(false);
    expect(x.model.tasks('plan')).toHaveLength(1);
    expect(x.model.tasks('draft')).toHaveLength(0);
    expect(x.c().planRevisions).toHaveLength(0);
  });
  it.each(['stop','profile','lock','edit'])('checks %s before changing the plan',async mode=>{
    const x=await game();
    let changed=false;
    Object.assign(x.model,{capturePlanRead:()=>()=>{if(changed)throw Error('profile changed');}});
    x.model.taskGate.plan=async()=>{
      if(mode==='stop')x.engine.cancel();
      if(mode==='edit')x.host.edit(x.host.chat.length-1,'Different input');
      if(mode==='lock')x.c().revision++;
      if(mode==='profile')changed=true;
    };
    expect(await x.go()).toBe(false);
    expect(x.model.tasks('draft')).toHaveLength(0);
    expect(x.c().planRevisions).toHaveLength(0);
  });
  it('keeps the prior decision and draft history on a failed replan, then accepts an explicit retry',async()=>{
    const x=await afterRescue();
    x.model.on('plan',null,{steps:[{...fresh,actors:['$player']}]},true);
    expect(await x.go('She stays with us.')).toBe(false);
    expect(x.host.chat.at(-1)?.role).toBe('user');
    expect(x.model.tasks('plan')).toHaveLength(2);
    await x.engine.retry();
    expect(x.model.tasks('plan')).toHaveLength(3);
    expect(x.host.chat.at(-1)?.text).toContain('She stays with us.');
    const plan=structuredClone(x.plan());
    expect(plan!.steps.map(s=>s.serves_anchor)).toEqual([a,b]);
    x.host.reload();await x.engine.reconcile('reload');
    expect(x.plan()).toEqual(plan);
    expect(x.model.tasks('plan')).toHaveLength(3);
  });
  it('also rejects undoing a verified rescue through the ordinary text route',async()=>{
    const x=await afterRescue(false);
    x.model.on('plan',null,{steps:[{...fresh,intended_effects:[alive(false)]}]});
    expect(await x.go()).toBe(false);
    expect(x.model.tasks('plan')).toHaveLength(2);
    expect(x.c().planRevisions).toHaveLength(1);
  });
  it('does not submit an unverified promise as a real agreement',async()=>{
    const x=await game();
    const title='据说双方明日约好会面';
    expect(await x.go(title,{occurrences:[{...occ('o1',title,title,{actors:['council','union']}),unverified:true}]})).toBe(true);
    x.plan()!.playerContextHash='old';
    expect(await x.go('The water is still.')).toBe(true);
    expect(x.model.tasks('plan').at(-1)!.input.continuity.commitments).toHaveLength(0);
  });
});

it('keeps the historical plan visible but cannot finish unrelated steps offscreen',async()=>{
  const x=await game();
  const ambush=(i:any)=>i.candidate?.id==='medic-ambush';
  expect(await x.go('Mira waves.',{scene_end:at(1,9,40),scene_entities:['mira'],occurrences:[
    occ('o1','Mira waves','Mira waves',{actors:['mira']})]})).toBe(true);
  x.model.on('adjudicate',ambush,{adjudications:[{event_id:'medic-ambush',decision:'occurred',account:'The ambush is over.',
    actors:['council'],causes:[],reason:'The medic was ambushed.',effects:[{op:'set',...alive(false),until:'lasting'}],
    plan_step_ids:['s1','s2','made-up'],extraordinary:false,time:at(1,10)}]});
  expect(await x.go('The tide turns.',{scene_end:at(1,11)})).toBe(true);
  const rows=x.model.tasks('adjudicate').find(t=>ambush(t.input))?.input.plan_steps;
  expect(rows?.map((r:any)=>r.can_enact)).toEqual([false,false]);
  expect(x.engine.current!.replay.state.enactedSteps.size).toBe(0);
});

describe('Long-running agreements and isolated route changes',()=>{
  const meet='双方约好在港口会合';
  const chance:PlanOutput['steps'][number]={...fresh,means:'ordinary',visibility:'secret',targets:['mira'],action:'双方在港口偶遇。'};
  function setup(){
    const pack=load(demoRaw()), state=emptyState(pack), now=tick(1,10);
    const add=(id:string,title:string,extra:Partial<OccurrenceEntry>={})=>{
      const seq=state.occurrences.size+1;
      const e={occurrenceId:id,recordId:id,seq,origin:'gm',title,account:title,visibility:{mode:'public'},
        time:{lo:seq,hi:seq},actors:['mira','council'],locations:[],affected:[],knowers:[],causes:[],refPhrases:[],sourceMessageIds:[],...extra};
      state.occurrences.set(id,e as OccurrenceEntry);
    };
    const review=(act:typeof chance=chance)=>{
      const index=new WorldIndex(pack,state), history=planContinuity(index,now);
      const out:PlanOutput={mode:'NORMAL',rationale:'港口安排',protected_anchor_ids:[a],assumptions:[],risks:[],steps:[act],inadequacy_note:''};
      const errors=validateFuture(out,index,{detailed:[a],register:[]},now,null,history,true,0);
      return {history:history.input,errors};
    };
    return {add,review,state,now};
  }
  it('a meeting outside the prompt window is still protected, and rolling back its record releases it',()=>{
    const {add,review,state}=setup();
    add('meet',meet);
    for(let i=0;i<27;i++)add('other-'+i,'承诺归还货物'+i,{actors:['council','union']});
    const {history,errors}=review();
    expect(history.commitments.length).toBeLessThanOrEqual(20);
    expect(JSON.stringify(history)).not.toContain('双方约好在港口会合');
    expect(errors).toContain('relabels a confirmed meeting as coincidental');
    state.occurrences.delete('meet');
    expect(review().errors).toEqual([]);
  });
  it.each([
    ['unrelated cancellation','双方取消约定，作废早间采购任务',{}],
    ['just considering','可能取消约定',{continues:'meet'}],
    ['wrong participant','另一队已如约会合',{continues:'meet',actors:['union']}],
    ['unknown report','已取消约定',{continues:'meet',unverified:true}],
    ['no evidence yet','双方尚未取消约定',{continues:'meet'}],
    ['different commitment','已完成渡船修理约定',{causes:['meet']}],
    ['same people, separate work','双方已完成渡船修理约定',{causes:['meet']}],
    ['different meeting','双方已如约在灯塔会合',{causes:['meet']}],
    ['earlier in story time','已取消约定',{continues:'meet',time:{lo:0,hi:0}}],
    ['undated','已取消约定',{continues:'meet',undated:true}],
    ['in progress','已完成约定',{continues:'meet',inProgressOf:'dock'}],
    ['speculative cancellation','据说已取消约定',{continues:'meet'}],
    ['ambiguous links','双方已如约在港口会合',{causes:['meet','other']}],
  ] as const)('does not close the meeting for %s',(_,title,extra)=>{
    const {add,review}=setup();add('meet',meet);
    add('other','与第三方约好修理渡船',{actors:['council','union']});
    add('result',title,structuredClone(extra) as Partial<OccurrenceEntry>);
    expect(review().errors).toContain('relabels a confirmed meeting as coincidental');
  });
  it.each(['双方已如约在港口会合','相约者已赴约','双方已取消约定'])(
    'accepts a directly linked resolution and protects the meeting again if removed: %s',title=>{
      const {add,review,state}=setup();add('meet',meet);add('done',title,{continues:'meet'});
      expect(review().errors).toEqual([]);
      state.occurrences.delete('done');
      expect(review().errors).toContain('relabels a confirmed meeting as coincidental');
    });
  it.each(['未来港','未央城','没水村'])('allows negative characters inside a place name %s',place=>{
    const {add,review}=setup();
    add('meet','双方约好在'+place+'会合');
    add('done','双方已如约在'+place+'会合',{continues:'meet'});
    expect(review().errors).toEqual([]);
  });
  it.each(['双方未能如约会合','双方没能如约见面','双方如约出发，但并未会合','双方并没有完成约定'])('rejects a negated completion %s',title=>{
    const {add,review}=setup();add('meet',meet);add('done',title,{continues:'meet'});
    expect(review().errors).toContain('relabels a confirmed meeting as coincidental');
  });
  it('a directly linked resolution closes only its own meeting',()=>{
    const {add,review}=setup();add('meet',meet);add('dock','两人约好明天在钟楼见面');
    add('cancel','双方已取消约定',{continues:'dock'});
    expect(review().errors).toContain('relabels a confirmed meeting as coincidental');
  });
  it('permits a confirmed appointment even when it explicitly denies a chance meeting',()=>{
    const {add,review}=setup();add('meet',meet);
    expect(review({...chance,action:'双方按约在港口会合，这不是偶遇。'}).errors).toEqual([]);
  });
  it('a promised payment does not rule out an incidental meeting',()=>{
    const {add,review}=setup();add('pay','承诺按月支付船费');
    expect(review().errors).toEqual([]);
  });
  it('does not preserve a dependent route after losing its prerequisite',async()=>{
    const x=await afterRescue(), prior=x.plan()!;
    Object.assign(prior.steps.find(s=>s.serves_anchor===a)!,{targets:['mira'],action:chance.action});
    prior.steps.find(s=>s.serves_anchor===b)!.depends_on=['s1'];
    x.model.on('plan',null,{steps:[fresh,two],protected_anchor_ids:[a,b]},true);
    expect(await x.go()).toBe(true);
    const c=x.model.tasks('plan').at(-1)!.input.continuity;
    expect(c.requested).toEqual([a,b]);
    expect(c.retained_steps).toEqual([]);
  });
  it('keeps a separate route when an existing chance encounter now contradicts a promise',async()=>{
    const x=await afterRescue(), prior=x.plan()!;
    Object.assign(prior.steps.find(s=>s.serves_anchor===a)!,{targets:['mira'],action:chance.action});
    const other=structuredClone(prior.steps.find(s=>s.serves_anchor===b));
    x.model.on('plan',null,{steps:[fresh],protected_anchor_ids:[a]},true);
    const success=await x.go();
    const calls=x.model.tasks('plan');
    expect(calls[1].input.continuity.requested).toEqual([a]);
    expect(success).toBe(true);
    expect(x.plan()!.steps.find(s=>s.serves_anchor===b)).toEqual(other);
    expect(x.plan()!.steps.find(s=>s.serves_anchor===a)?.action).toEqual(fresh.action);
    expect(calls).toHaveLength(2);
  });
});

describe('M31.5 · separate a future action from the event that was changed',()=>{
  for (const trial of [false,true]) describe(trial?'tool policy':'ordinary policy',()=>{
    it.each([
      ['今天两人在书店偶遇，明天仍按约在港口会合。','照常赴约。',true],
      ['这不是在港口偶遇，而是按约会合。','按约赴约。',true],
      ['两人明天按约在港口会合。','禁止强行回归原著，按本局事实继续。',true],
      ['不能忽略玩家选择，先去送信。','继续。',true],
      ['这不代表玩家已经同意加入。','等候答复。',true],
      ['两人明天只因刚好顺路，在港口偶然碰见。','继续。',false],
      ['不能忽略玩家选择，但随后玩家被迫加入。','继续。',false],
      ['并非偶遇，之后抹去双方的约定。','继续。',false],
      ['双方明天没有约定，碰巧路过。','继续。',false],
      ['按约会面。','不强制回归原著。随后强行回归原著。',false],
    ] as const)('%s / %s',async(action,rationale,ok)=>{
      const x=await afterRescue(trial);
      const old=structuredClone(x.plan());
      x.model.on('plan',null,{steps:[{...fresh,actors:['council'],targets:['mira'],action}],protected_anchor_ids:[a],rationale});
      expect(await x.go()).toBe(ok);
      expect(x.model.tasks('plan')).toHaveLength(2);
      expect(x.model.tasks('draft')).toHaveLength(ok?2:1);
      if(!ok)expect(x.plan()).toEqual(old);
      expect(factAt(x.engine.current!.replay.state,'mira','alive').value).toBe(true);
    });
    it('allows a new destination after a rescue without writing the planned destination into the past',async()=>{
      const raw=demoRaw(),place=raw.entities.find(e=>e.id==='harbor')!;
      raw.predicates.push({id:'location',description:'Present location.',value_type:'entity_ref'});
      for(const k of ['station','library'])raw.entities.push({...place,id:k,name:k,aliases:[]});
      const loc=(value:string)=>({entity_id:'mira',predicate:'location',value});
      raw.initial_state.facts.push({fact:loc('harbor'),source_refs:['example-source'],note:'Baseline.'});
      raw.events[0].outcomes.push(loc('station'));
      raw.events[0].canonical_effects.push({op:'set',fact:loc('station'),until:'lasting'});
      const x=await afterRescue(trial,raw);
      x.model.on('plan',null,{steps:[{...fresh,targets:['mira'],action:'陪米拉去图书馆。',intended_effects:[loc('library')]}],protected_anchor_ids:[a]});
      expect(await x.go()).toBe(true);
      const state=x.engine.current!.replay.state;
      expect(factAt(state,'mira','location').value).toBe('harbor');
      expect(state.dispositions.get('medic-ambush')?.disposition).toBe('diverged');
      expect(factAt(state,'mira','alive').value).toBe(true);
    });
  });
});
