import { describe, expect, it } from 'vitest';
import { makeEngine, tick, at, occ } from './fake';
import { demoRaw } from './helpers';
import { validatePackText } from '../../src/core/domain/pack';
import { factAt } from '../../src/core/domain/reducer';
import { readUntil, askEnds, statedDuration } from '../../src/core/runtime/ends';
import { dueRequired, selectOpportunity } from '../../src/core/runtime/integration';

const raw = demoRaw();
raw.predicates.push({ id:'status',description:'A temporary condition.',value_type:'string' });
const pack = JSON.stringify(raw);
const loaded = validatePackText(pack).loaded!;
const proposal = {ref:'r1',scope_kind:'event',scope_ref:'medic-ambush',target_event_id:'medic-ambush',
  kind:'invitation',actors:['mira'],motivation:'Needs a boat.',knowledge:'Knows the harbor.',contact:'Mira asks to borrow a boat.'};
const reaction = (changes:object={})=>({assessments:[],opportunities:[{...proposal,...changes}]});
const now=tick(1,9,30);
async function game(trial=true){
  const x=makeEngine();
  x.host.persona=()=>({name:'Ash',description:'I am a local fisher.'});
  if(trial) Object.assign(x.model,{captureReactionRead:()=>()=>{}});
  await x.engine.bind(pack,{startTick:now,mode:'new'});
  await x.engine.reconcile('test',{allowModel:true});
  await x.engine.updateIdentity();
  x.model.on('integrate',null,reaction());
  const cache=()=>x.engine.campaign()!.integrationCache!;
  return {...x,cache};
}

describe('M31 · world reactions must be possible in this game',()=>{
  it.each([
    {target_event_id:'unknown'},
    {target_event_id:'harbor-festival'},
    {earliest:{day:1,minute:630},latest:{day:1,minute:601}},
    {actors:['mira','unknown']},
    {basis_refs:['invented-record']},
    {actors:['harbor']},
    {scope_kind:'faction',scope_ref:'mira',target_event_id:null},
  ])('never silently changes the target, speaker or grounds %#',async invalid=>{
    const x=await game();
    x.model.on('integrate',null,reaction(invalid));
    await expect(x.engine.refreshIntegration()).rejects.toThrow();
    expect(x.cache()).toBeUndefined();
  });
  it('does not enforce an ordinary invitation just because the model labels it required',async()=>{
    const x=await game();
    x.model.on('integrate',null,reaction({required:true,required_basis:'Ash certainly agreed',direct_impact:true}));
    await x.engine.refreshIntegration();
    const o=x.cache().opportunities[0];
    expect(o).toBeDefined();
    expect(o.required).not.toBe(true);
    expect(o.directImpact).toBe(false);
    expect(dueRequired(x.cache(),x.engine.current!.index,now)).toEqual([]);
  });
  it('does not offer an invitation from the future or after the event has closed',async()=>{
    const x=await game();
    x.model.on('integrate',null,reaction({earliest:{day:1,minute:595}}));
    await x.engine.refreshIntegration();
    const idx=x.engine.current!.index;
    expect(selectOpportunity(x.cache(),idx,now,false)).toBeNull();
    expect(selectOpportunity(x.cache(),idx,tick(1,9,55),false)).toBeTruthy();
    idx.state.dispositions.set('medic-ambush',{disposition:'diverged',tick:now,recordId:'saved',seq:1});
    expect(selectOpportunity(x.cache(),idx,tick(1,9,55),false)).toBeNull();
  });
  it('keeps only the valid proposal when a batch is mixed',async()=>{
    const x=await game();
    x.model.on('integrate',null,{assessments:[],opportunities:[proposal,{...proposal,ref:'r2',target_event_id:'unrelated'}]});
    expect(await x.engine.refreshIntegration()).toBe(1);
    expect(x.cache().opportunities[0].scopeRef).toBe('medic-ambush');
    expect(x.cache().dropped.map(d=>d.id)).toEqual(['r2']);
  });
  it('does not promote conflicting or duplicate assessments on refresh',async()=>{
    const x=await game();
    await x.engine.refreshIntegration();
    const prior=structuredClone(x.cache());
    for(const invalid of [
      {assessments:[],opportunities:[proposal,proposal]},
      {...reaction(),assessments:[{target:'medic-ambush',classification:'no_connection',reason:'No connection.'}]},
    ]){
      x.model.on('integrate',null,invalid);
      await expect(x.engine.refreshIntegration()).rejects.toThrow();
      expect(x.cache()).toEqual(prior);
    }
  });
  it('shares a double-click and restores the previous suggestions on a failed save',async()=>{
    const x=await game();
    const count=x.model.tasks('integrate').length;
    expect(await Promise.all([x.engine.refreshIntegration(),x.engine.refreshIntegration()])).toEqual([1,1]);
    expect(x.model.tasks('integrate')).toHaveLength(count+1);
    const prior=structuredClone(x.cache());
    x.model.on('integrate',null,reaction({contact:'Replaced.'}));
    x.host.saveVerifiedFault='failed';
    await expect(x.engine.refreshIntegration()).rejects.toThrow();
    expect(x.cache()).toEqual(prior);
    expect(x.host.persisted.campaign!.integrationCache).toEqual(prior);
  });
  it('keeps the old suggestion if cancelled while the provider was answering',async()=>{
    const x=await game();
    await x.engine.refreshIntegration();
    const prior=structuredClone(x.cache());
    x.model.on('integrate',null,reaction({contact:'Too late'}));
    x.model.taskGate.integrate=async()=>x.engine.cancel();
    await expect(x.engine.refreshIntegration()).rejects.toThrow();
    expect(x.cache()).toEqual(prior);
  });
  it('does not let manufactured urgency re-open an invitation the player declined',async()=>{
    const x=await game();
    const quote='I stay out of the Council business.';
    x.host.addUser(quote);
    x.model.on('extract_user',null,{statements:[{kind:'engagement',quote,summary:'declined',entities:[],facts:[],event_id:null,time:null,
      ambiguous:false,stance:'declined',scope_kind:'event',scope_ref:'medic-ambush',scope_label:null,until:null}],references:[],scene_entities:[]});
    x.model.draft('The note stays sealed.');
    x.model.on('integrate',null,reaction({kind:'hostile',required:true,required_basis:'they know Ash',direct_impact:true,basis_refs:['medic-ambush']}));
    expect(await x.engine.runOperation('normal')).toBe(true);
    expect(x.engine.current!.index.state.engagements.some(e=>e.stance==='declined')).toBe(true);
    await expect(x.engine.refreshIntegration()).rejects.toThrow();
    expect(x.cache()?.opportunities??[]).toEqual([]);
  });
  it('a late answer cannot replace a prior local suggestion after switching branch',async()=>{
    const x=await game();
    await x.engine.refreshIntegration();
    const previous=structuredClone(x.cache());
    x.model.on('integrate',null,reaction({contact:'Different invitation'}));
    x.model.taskGate.integrate=async()=>{x.engine.campaign()!.branchId='changed';};
    await expect(x.engine.refreshIntegration()).rejects.toThrow();
    expect(x.cache()).toEqual(previous);
  });
});

describe('M31 · unambiguous expiry',()=>{
  it.each([{minutes:true},{minutes:[20]},{hours:2,minutes:3},{event:'medic-ambush',hours:5},
    {days:'0x20'},{hours:1e30}])('does not coerce a malformed duration %#',v=>{
    expect(readUntil(v,loaded,()=>true)).toBeNull();
  });
  it.each([
    [{n:1,until:'1m'},{n:1,until:'lasting'}],
    [{n:1,until:'1m'},{n:7,until:'lasting'}],
    [{n:1,until:'soon'}],[],
  ])('does not accept a duplicate, unexpected or missing answer or ask again %#',async (...ends)=>{
    const x=await game();
    x.model.on('ends',null,{ends});
    await expect(askEnds(x.model,[],[{n:1,text:'mira.status'}],v=>readUntil(v,loaded,()=>true),{what:'test'})).rejects.toThrow();
    expect(x.model.tasks('ends')).toHaveLength(1);
  });
  it('respects a precise player assertion and the end boundary, without a second opinion',async()=>{
    const x=await game();
    const quote='Mira is asleep for 2 hours.';
    x.host.addUser(quote);
    x.model.on('extract_user',null,{statements:[{kind:'asserted_fact',quote,summary:'Mira asleep',entities:['mira'],
      facts:[{entity_id:'mira',predicate:'status',value:'asleep',until:'lasting'}],event_id:null,time:null,ambiguous:false}]});
    x.model.draft('All quiet.');
    expect(await x.engine.runOperation('normal')).toBe(true);
    const atMinute=(n:number)=>factAt(x.engine.current!.replay.state,'mira','status',{tick:now+n});
    expect(atMinute(119).value).toBe('asleep');
    expect(atMinute(120).known).toBe(false);
    expect(x.model.tasks('ends')).toHaveLength(0);
  });
  it.each([0,5])('does not accept an event already over at the effective time of a new fact (+%i)',async offset=>{
    const x=await game();
    x.host.addUser('I wait by the water.');
    x.model.draft('The harbor falls quiet.');
    x.model.on('evaluate',null,{scene_end:at(1,10,offset),
      transitions:[{op:'set',entity_id:'harbor',predicate:'status',value:'quiet',quote:'The harbor falls quiet',occurrence_ref:null,until:{event:'medic-ambush'}}]});
    x.model.on('ends',null,{ends:[{n:1,until:'15m'}]});
    expect(await x.engine.runOperation('normal')).toBe(true);
    const reviews=x.model.tasks('evaluate').filter(q=>q.input.candidate==='The harbor falls quiet.');
    expect(reviews).toHaveLength(2); // the second considers newly staged offscreen history
    expect(x.model.tasks('ends')).toHaveLength(1);
    const state=x.engine.current!.replay.state;
    expect(factAt(state,'harbor','status',{tick:tick(1,10,offset)+14}).value).toBe('quiet');
    expect(factAt(state,'harbor','status',{tick:tick(1,10,offset)+15}).known).toBe(false);
  });
  it('does not reuse a different fact when staged history changes the reviewed state',async()=>{
    const x=await game();
    x.host.addUser('I wait by the water.');
    x.model.draft('The harbor falls quiet and dark.');
    let reviewed=0;
    x.model.on('evaluate',null,()=>({scene_end:at(1,10,5),
      transitions:[{op:'set',entity_id:'harbor',predicate:'status',value: ++reviewed===1?'quiet':'dark',
        quote:'The harbor falls quiet and dark',occurrence_ref:null}]}));
    x.model.on('ends',null,(q:any)=>({ends:[{n:1,until:q.items[0].text.includes('dark')?'2h':'15m'}]}));
    expect(await x.engine.runOperation('normal')).toBe(true);
    expect(x.model.tasks('ends')).toHaveLength(2);
    const state=x.engine.current!.replay.state;
    expect(factAt(state,'harbor','status',{tick:tick(1,12,4)}).value).toBe('dark');
    expect(factAt(state,'harbor','status',{tick:tick(1,12,5)}).known).toBe(false);
  });
  it('only extends a short quote to its single matching sentence',()=>{
    const quote='Mira 昏迷';
    expect(statedDuration('Mira 昏迷，持续 30 分钟。潮水退了。',quote,'Mira','昏迷')).toEqual({minutes:30});
    expect(statedDuration('Mira 昏迷，持续 30 分钟。Mira 昏迷，持续 2 小时。',quote,'Mira','昏迷')).toBeNull();
    expect(statedDuration('如果 Mira 昏迷，持续 30 分钟。',quote,'Mira','昏迷')).toBeNull();
  });
  it('does not bind a new status to an event settled by this very reply',async()=>{
    const x=await game();
    x.host.addUser('I watch the road.');
    x.model.draft('A bolt strikes Mira. She escapes. Ash is tired.');
    x.model.on('evaluate',null,{scene_end:at(1,10,0),occurrences:[occ('o1','Ambush','She escapes',{pack_event_id:'medic-ambush',disposition:'diverged'})],
      transitions:[{op:'set',entity_id:'mira',predicate:'status',value:'wounded',quote:'A bolt strikes Mira',occurrence_ref:'o1',until:{event:'medic-ambush'}}]});
    x.model.on('ends',null,{ends:[{n:1,until:'2h'}]});
    expect(await x.engine.runOperation('normal')).toBe(true);
    expect(x.model.tasks('ends')).toHaveLength(1);
    const state=x.engine.current!.replay.state;
    expect(factAt(state,'mira','status',{tick:tick(1,11,0)}).value).toBe('wounded');
    expect(factAt(state,'mira','status',{tick:tick(1,12,0)}).known).toBe(false);
  });
  it.each(['如果 Mira 昏迷，持续 30 分钟。','Mira 昏迷，持续 30 分钟？','Bob 昏迷，持续 30 分钟。',
    'Mira 昏迷，警报持续 30 分钟。','Mira 昏迷，持续 30 分钟至 1 小时。','Mira 昏迷，持续到 10:30。'])
  ('does not infer duration from a different, hypothetical or ambiguous sentence %#',s=>{
    expect(statedDuration(s,'Mira 昏迷，持续 30 分钟','Mira','昏迷')).toBeNull();
    expect(statedDuration(s,s,'Mira','昏迷')).toBeNull();
  });
  it.each(['lasting',1,9999])('an explicit duration in the actual sentence beats an unsupported guess %s',async until=>{
    const x=await game();
    const quote='Mira 昏迷，持续 30 分钟。';
    x.host.addUser('I watch Mira.');
    x.model.draft(quote);
    x.model.on('evaluate',null,{scene_end:at(1,9,35),transitions:[
      {op:'set',entity_id:'mira',predicate:'status',value:'昏迷',quote,occurrence_ref:null,until}]});
    const ok=await x.engine.runOperation('normal');
    expect(ok,JSON.stringify(x.engine.campaign()!.recoveryState)).toBe(true);
    const fact=(n:number)=>factAt(x.engine.current!.replay.state,'mira','status',{tick:tick(1,9,35)+n});
    expect(fact(29).value).toBe('昏迷');
    expect(fact(30).known).toBe(false);
    expect(x.model.tasks('ends')).toHaveLength(0);
  });
});
