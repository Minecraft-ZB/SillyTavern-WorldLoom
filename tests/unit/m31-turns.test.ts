import { afterEach, describe, expect, it, vi } from 'vitest';
import { callStructured, type TaskName } from '../../src/core/runtime/model';
import { gen, StModel } from '../../src/hosts/sillytavern/st';
import { accountSettings, ST_DEFAULTS } from '../../src/hosts/sillytavern/settings';
import { defaultTaskPrePrompt } from '../../src/hosts/sillytavern/task-preset';
import { buildTaskSubmitTool, isToolSubmitTask, PILOT_TASKS, selectedPilot } from '../../src/hosts/sillytavern/task-tool-channel';
import { singlePreparation } from '../../src/hosts/sillytavern/request-once';
import { openAI } from '../../src/hosts/sillytavern/workshop-model';

const turns = {
  extract_user: { statements:[], references:[], scene_entities:[] },
  evaluate: { decision:'retain', scene_end:null, claim_checks:[], transitions:[], occurrences:[], state_claims:[], player_actions:[], violations:[], hard_checks:[] },
  foreknow: { judgements:[{ id:'k1', knows:false }] },
  relate: { pairs:[{ n:1, changed:false }] },
};
const people = {
  profile: { player:{name:'Ash',summary:'A medic.'}, affiliations:[], relationships:[], knowers:[] },
  affiliations: { organizations:[{ref:'guild',status:'former',leads:false}] },
  persona_abilities: { abilities:[{name:'Sensing',gist:'Senses changes',parts:[{part:'limits',text:'Near only',secret:true}]}] },
};
const world = {
  world_changes:{world_changes:[{text:'The beacon is lit.',terms:['beacon']}]},
  world_check:{items:[{ref:'l1',action:'keep'}],additions:[]},
  world_confirm:{ok:false,why:'No evidence.'},
};
const reactions = {
  integrate:{assessments:[],opportunities:[]},
  ends:{ends:[{n:1,until:{minutes:20}}]},
};
const effects = {impact:{changed:[],affected_anchors:[],affected_steps:[],scope:'local',severity:'none',replan:false,explanation:'Unchanged.'}};
const planSample={rationale:'Check the new route.',protected_anchor_ids:[],assumptions:[],risks:[],mode:'NORMAL',steps:[]};
const timelineSample={adjudicate:{adjudications:[{event_id:'a',decision:'diverged',account:'Safe.',effects:[],reason:'Rescued.'}]},
  leap:{events:[],mention:[],impossible:[],life:[],landing:''}};
const livingSample={living_world:{pulses:[],agendas:[],cross_relations:[]}};
const copilotSample={copilot:{diagnosis:'Check the record.',statement:'',corrections:[],accept_as_is:true}};
const combatSample={combat:{reasoning:'A block.',player_outcomes:[],exchanges:[],statuses:[],witnessed:[],over:false},combat_fill:{people:[]},combat_who:{people:[],things:[]}};
const examples={...turns,...people,...world,...reactions,...effects,plan:planSample,...timelineSample,...livingSample,...copilotSample,...combatSample};
const names = {
  combat: 'submit_combat_ruling',
  combat_fill: 'submit_combat_background',
  combat_who: 'submit_combat_identity',
  copilot: 'submit_correction_proposal',
  living_world: 'submit_living_world',
  adjudicate: 'submit_offscreen_event',
  leap: 'submit_time_skip',
  extract_user:'submit_player_input',
  evaluate:'submit_reply_review',
  foreknow:'submit_prior_knowledge',
  relate:'submit_relation_pairs',
  world_changes:'submit_world_changes',
  world_check:'submit_world_check',
  world_confirm:'submit_world_confirmation',
  profile:'submit_player_profile',
  affiliations:'submit_player_affiliations',
  persona_abilities:'submit_player_abilities',
  integrate:'submit_world_reactions',
  ends:'submit_state_expiries',
  impact:'submit_story_impact',
  plan:'submit_future_plan',
};
const tasks=Object.keys(turns) as (keyof typeof turns)[];
const personTasks=Object.keys(people) as (keyof typeof people)[];
const allExamples=Object.keys(examples) as (keyof typeof examples)[];
const user={taskToolPilot:false,taskToolTurn:true};
const both={taskToolPilot:true,taskToolTurn:true};
const signal=()=>new AbortController().signal;
const rejected={error:{code:400,message:'This model does not support tools'}};
function completed(name:string, data:unknown) {
  const fn={name,arguments:JSON.stringify({content:JSON.stringify(data)})};
  return {choices:[{finish_reason:'tool_calls',message:{tool_calls:[{id:'lab',type:'function',function:fn}]}}]};
}
function fixture(handler:(index:number,opts:any)=>unknown, group:'taskToolTurn'|'taskToolPersona'|'taskToolWorld'|'taskToolReactions'|'taskToolImpact'|'taskToolPlan'|'taskToolTimeline'|'taskToolLiving'|'taskToolCopilot'|'taskToolCombat'='taskToolTurn'){
  const profile={mode:'cc',model:'lab',name:'test',preset:'demo'};
  const preset={...defaultTaskPrePrompt(),enabled:true,text:'BATCH_TWO'};
  const request=vi.fn(async (_id:string,_msgs:any,_budget:number,opts:any,_overrides:any)=>handler(request.mock.calls.length,opts));
  const context={mainApi:'openai',chatCompletionSettings:{custom_model:'test'},
    extensionSettings:{connectionManager:{selectedProfile:'active'}},
    ConnectionManagerRequestService:{getProfile:()=>profile,sendRequest:request}};
  vi.stubGlobal('SillyTavern',{getContext:()=>context});
  const m=new StModel();
  m.taskProfileId=()=> 'primary';
  m.taskBackupProfileId=()=> 'unused';
  m[group]=()=>true;
  m.taskPrePrompt=()=>preset;
  const ask=(task:TaskName,options:Parameters<typeof callStructured>[4]={})=>callStructured(m,task,'SHAPE',{},{...options});
  return {m,request,ask,preset,profile,context};
}
afterEach(()=>{gen.raw=null;gen.requestScope=undefined;gen.observeRetry=undefined;vi.unstubAllGlobals();});

describe('M31 turn analysis · separate opt-in',()=>{
  it('does not auto-enroll first-batch or corrupt settings',()=>{
    expect(ST_DEFAULTS.taskToolTurn).toBe(false);
    for(const bad of [undefined,'true','false',1,null,[],{}]){
      const saved=accountSettings({canonEngine:{taskToolPilot:true,taskToolTurn:bad as any}});
      expect(saved.taskToolTurn).toBe(false);
      expect(saved.taskToolPilot).toBe(true);
    }
    expect(accountSettings({canonEngine:user}).taskToolTurn).toBe(true);
    expect(ST_DEFAULTS.taskToolPersona).toBe(false);
    expect(ST_DEFAULTS.taskToolWorld).toBe(false);
    expect(ST_DEFAULTS.taskToolReactions).toBe(false);
    expect(ST_DEFAULTS.taskToolImpact).toBe(false);
    expect(ST_DEFAULTS.taskToolPlan).toBe(false);
    expect(ST_DEFAULTS.taskToolTimeline).toBe(false);
    expect(ST_DEFAULTS.taskToolLiving).toBe(false);
    expect(ST_DEFAULTS.taskToolCopilot).toBe(false);
    expect(ST_DEFAULTS.taskToolCombat).toBe(false);
    for (const bad of [undefined, false, 1, 'true', 'false', null, {}]) {
      const saved=accountSettings({canonEngine:{...both, taskToolPersona:bad as any}});
      expect(saved).toMatchObject({...both,taskToolPersona:false});
      expect(accountSettings({canonEngine:{...both,taskToolWorld:bad as any}}).taskToolWorld).toBe(false);
      expect(accountSettings({canonEngine:{...both,taskToolReactions:bad as any}}).taskToolReactions).toBe(false);
      expect(accountSettings({canonEngine:{...both,taskToolImpact:bad as any}}).taskToolImpact).toBe(false);
      expect(accountSettings({canonEngine:{...both,taskToolPlan:bad as any}}).taskToolPlan).toBe(false);
      expect(accountSettings({canonEngine:{...both,taskToolTimeline:bad as any}}).taskToolTimeline).toBe(false);
      expect(accountSettings({canonEngine:{...both,taskToolLiving:bad as any}}).taskToolLiving).toBe(false);
      expect(accountSettings({canonEngine:{...both,taskToolCopilot:bad as any}}).taskToolCopilot).toBe(false);
      expect(accountSettings({canonEngine:{...both,taskToolCombat:bad as any}}).taskToolCombat).toBe(false);
    }
    expect(accountSettings({canonEngine:{taskToolPersona:true}}).taskToolPersona).toBe(true);
  });
  it('defaults unlisted keys to plain, even when both trial switches are set',()=>{
    const all:TaskName[]=['extract_user','discover','evaluate','adjudicate','impact','plan','digest','profile','integrate',
      'foreknow','leap','world_check','mind','affiliations','ends','relate','combat','combat_fill','combat_who','persona_abilities',
      'world_changes','world_confirm','copilot','living_world','gear'];
    expect(all.filter(k=>selectedPilot(k,user))).toEqual(tasks);
    expect(all.filter(k=>selectedPilot(k,both))).toEqual(['extract_user','discover','evaluate','digest','foreknow','relate']);
    expect(all.filter(k=>isToolSubmitTask(k,true))).toEqual(['discover','digest','mind','gear']);
    const three={...both,taskToolPersona:true};
    expect(all.filter(k=>selectedPilot(k,{taskToolPersona:true}))).toEqual(personTasks);
    expect(new Set(all.filter(k=>selectedPilot(k,three)))).toEqual(new Set([...tasks,...personTasks,'discover','digest']));
    const four={...three,taskToolWorld:true};
    expect(new Set(all.filter(k=>selectedPilot(k,{taskToolWorld:true})))).toEqual(new Set(Object.keys(world)));
    expect(new Set(all.filter(k=>selectedPilot(k,four)))).toEqual(new Set([...tasks,...personTasks,...Object.keys(world),'discover','digest']));
    const five={...four,taskToolReactions:true};
    expect(new Set(all.filter(k=>selectedPilot(k,{taskToolReactions:true})))).toEqual(new Set(Object.keys(reactions)));
    expect(new Set(all.filter(k=>selectedPilot(k,five)))).toEqual(new Set([...allExamples.filter(k=>!Object.hasOwn(combatSample,k) && !Object.hasOwn(copilotSample,k) && !Object.hasOwn(livingSample,k) && !Object.hasOwn(timelineSample,k) && k!=='impact' && k!=='plan'),'discover','digest']));
    const six={...five,taskToolImpact:true};
    expect(all.filter(k=>selectedPilot(k,{taskToolImpact:true}))).toEqual(['impact']);
    expect(new Set(all.filter(k=>selectedPilot(k,six)))).toEqual(new Set([...allExamples.filter(k=>!Object.hasOwn(combatSample,k) && !Object.hasOwn(copilotSample,k) && !Object.hasOwn(livingSample,k) && !Object.hasOwn(timelineSample,k) && k!=='plan'),'discover','digest']));
    const seven={...six,taskToolPlan:true};
    expect(all.filter(k=>selectedPilot(k,{taskToolPlan:true}))).toEqual(['plan']);
    expect(new Set(all.filter(k=>selectedPilot(k,seven)))).toEqual(new Set([...allExamples.filter(k=>!Object.hasOwn(combatSample,k) && !Object.hasOwn(copilotSample,k) && !Object.hasOwn(livingSample,k) && !Object.hasOwn(timelineSample,k)),'discover','digest']));
    const eight={...seven,taskToolTimeline:true};
    expect(new Set(all.filter(k=>selectedPilot(k,{taskToolTimeline:true})))).toEqual(new Set(['adjudicate','leap']));
    expect(new Set(all.filter(k=>selectedPilot(k,eight)))).toEqual(new Set([...allExamples.filter(k=>!Object.hasOwn(combatSample,k) && !Object.hasOwn(copilotSample,k) && !Object.hasOwn(livingSample,k)),'discover','digest']));
    const nine={...eight,taskToolLiving:true};
    expect(new Set(all.filter(k=>selectedPilot(k,{taskToolLiving:true})))).toEqual(new Set(['living_world']));
    expect(new Set(all.filter(k=>selectedPilot(k,nine)))).toEqual(new Set([...allExamples.filter(k=>!Object.hasOwn(combatSample,k) && !Object.hasOwn(copilotSample,k)),'discover','digest']));
    const ten={...nine,taskToolCopilot:true};
    expect(new Set(all.filter(k=>selectedPilot(k,{taskToolCopilot:true})))).toEqual(new Set(['copilot']));
    expect(new Set(all.filter(k=>selectedPilot(k,ten)))).toEqual(new Set([...allExamples.filter(k=>!Object.hasOwn(combatSample,k)),'discover','digest']));
    const eleven={...ten,taskToolCombat:true};
    expect(new Set(all.filter(k=>selectedPilot(k,{taskToolCombat:true})))).toEqual(new Set(['combat','combat_fill','combat_who']));
    expect(new Set(all.filter(k=>selectedPilot(k,eleven)))).toEqual(new Set([...allExamples,'discover','digest']));
    expect(new Set(Object.keys(PILOT_TASKS))).toEqual(new Set([...allExamples,'discover','digest']));
    for(const key of ['alignment_first','alignment_check','alignment_other','atlas_alias','work_ai','studio_time','draft',
      'repair','vector','lane_world','toString','constructor','__proto__']){
      expect(isToolSubmitTask(key as TaskName,eleven)).toBe(false);
    }
  });
  it('keeps pre-prompt groups scoped to selected tasks',async()=>{
    const f=fixture(i=>completed(names[tasks[i-1]],examples[tasks[i-1]]));
    f.preset.scope='selected';f.preset.groups=['review'];
    for(const t of tasks)await f.ask(t);
    expect(f.request.mock.calls.map(r=>JSON.stringify(r[1]).includes('BATCH_TWO'))).toEqual([false,true,false,false]);
  });
  it('does not accept an old answer if the active connection changed',async()=>{
    const f=fixture(()=>{f.context.extensionSettings.connectionManager.selectedProfile='another';return rejected;});
    await expect(f.ask('extract_user')).rejects.toThrow(/连接配置已变/);
    expect(f.request).toHaveBeenCalledOnce();
  });
  it('rejects a pending answer on switch-off but keeps the two groups independent',async()=>{
    const f=fixture(()=>{f.m.taskToolTurn=()=>false;return rejected;});
    await expect(f.ask('evaluate')).rejects.toThrow(/预设已切换/);
    expect(f.request).toHaveBeenCalledOnce();
    const other=fixture(()=>{other.m.taskToolPilot=()=>true;return completed(names.evaluate,examples.evaluate);});
    await expect(other.ask('evaluate')).resolves.toMatchObject(examples.evaluate);
  });
});
describe.each(allExamples)('M31 optional %s',task=>{
  const group=Object.hasOwn(combatSample,task)?'taskToolCombat':Object.hasOwn(copilotSample,task)?'taskToolCopilot':Object.hasOwn(livingSample,task)?'taskToolLiving':Object.hasOwn(timelineSample,task)?'taskToolTimeline':task==='plan'?'taskToolPlan':task==='impact'?'taskToolImpact':Object.hasOwn(reactions,task)?'taskToolReactions':Object.hasOwn(world,task)?'taskToolWorld':Object.hasOwn(people,task)?'taskToolPersona':'taskToolTurn';
  const trial=(handler:Parameters<typeof fixture>[0])=>fixture(handler,group);
  const answer=examples[task], expected=names[task];
  it('uses exactly one task-specific result tool and the existing validator',async()=>{
    const f=trial(()=>completed(expected,answer));
    await expect(f.ask(task)).resolves.toMatchObject(answer);
    expect(f.request).toHaveBeenCalledOnce();
    const [id,msgs,,opts,body]=f.request.mock.calls[0];
    expect(id).toBe('primary');expect(opts.includePreset).toBe(true);
    expect(JSON.stringify(msgs)).toContain('BATCH_TWO');
    expect(body.tools).toEqual([buildTaskSubmitTool(task)]);
    expect(body.tools[0].function).toMatchObject({name:expected,parameters:{required:['content'],additionalProperties:false}});
    expect(body.tools[0].function.description).toContain(PILOT_TASKS[task].result);
  });
  it.each(['first group only','disabled','text-only'])('remains plain when %s',async mode=>{
    const f=trial(()=>({content:JSON.stringify(answer)}));
    if(mode==='first group only'){f.m.taskToolPilot=()=>true;f.m[group]=()=>false;}
    if(mode==='disabled'){f.m.taskToolSubmit=()=>false;}
    if(mode==='text-only'){f.profile.mode='tc';}
    await expect(f.ask(task)).resolves.toMatchObject(answer);
    expect(f.request.mock.calls[0][4].tools).toBeUndefined();
    expect(JSON.stringify(f.request.mock.calls[0][1])).not.toMatch(/TOOL SUBMISSION/);
  });
  it('spends a single remaining attempt on a confirmed rejection only',async()=>{
    const f=trial(n=>n===1?rejected:{content:JSON.stringify(answer)});
    const retry=gen.observeRetry=vi.fn();
    await expect(f.ask(task,{maxAttempts:2})).resolves.toMatchObject(answer);
    expect(f.request).toHaveBeenCalledTimes(2);
    expect(f.request.mock.calls[1][4].tools).toBeUndefined();
    expect(JSON.stringify(f.request.mock.calls[1][1])).not.toContain('TOOL SUBMISSION');
    expect(JSON.stringify(f.request.mock.calls[1][1])).toContain('BATCH_TWO');
    expect(retry).toHaveBeenCalledWith(task,false,expect.any(String),'tool_fallback');
    const limited=trial(()=>rejected);
    await expect(limited.ask(task,{maxAttempts:1})).rejects.toThrow(/上限/);
    expect(limited.request).toHaveBeenCalledOnce();
  });
  it.each([
    {error:{code:503,message:'tools unsupported'}},
    {error:{code:429,message:'slow down'}}, {error:{code:400,message:'invalid max_tokens'}},
    {...rejected,usage:{total_tokens:4}}, {choices:[{message:{content:null,refusal:'no'}}]},
    {choices:[{message:{content:'<think>only</think>'}}]},
    {choices:[{message:{content:'{"partial":true}'},finish_reason:'length'}]},
    completed('submit_event_groups',{groups:[]}),completed(expected,{wrong:true}),
  ])('does not resend or use a backup for ambiguous answer %#',async value=>{
    const f=trial(()=>value);
    await expect(f.ask(task)).rejects.toThrow();
    expect(f.request).toHaveBeenCalledOnce();
    expect(gen.raw).toBeNull();
  });
  it('rejects the late answer even if the host ignores cancel',async()=>{
    const f=trial(()=>new Promise(()=>{}));
    await expect(f.ask(task,{callTimeoutMs:25})).rejects.toThrow(/timed out/);
    expect(f.request).toHaveBeenCalledOnce();
    expect(gen.raw).toBeNull();
  });
});

describe('M31 Persona · required decisions before normalization',()=>{
  it.each([
    ['profile',{ player:{name:'Ash',summary:'A medic.'},relationships:[],knowers:[] }],
    ['profile',{...people.profile,knowers:null}],
    ['affiliations',{organizations:[{status:'member'}]}],
    ['affiliations',{wrong:[]}],
    ['persona_abilities',{abilities:null}],
    ['persona_abilities',{abilities:[{name:'Hearing',gist:'Sound'}]}],
  ] as const)('blocks incomplete %s without retry %#',async (task,value)=>{
    const f=fixture(()=>completed(names[task],value),'taskToolPersona');
    await expect(f.ask(task)).rejects.toThrow(/缺项|格式错误/);
    expect(f.request).toHaveBeenCalledOnce();
  });
  it('accepts an explicit empty list and honors the existing other preset group',async()=>{
    const f=fixture(()=>({content:'{"abilities":[]}'}),'taskToolPersona');
    f.preset.scope='selected';f.preset.groups=['review'];
    await expect(f.ask('persona_abilities')).resolves.toEqual({abilities:[]});
    expect(JSON.stringify(f.request.mock.calls[0][1])).not.toContain('BATCH_TWO');
    f.preset.groups=['other'];
    await f.ask('persona_abilities');
    expect(JSON.stringify(f.request.mock.calls[1][1])).toContain('BATCH_TWO');
  });
  it.each(['preset','model','persona','scope','profile','master'] as const)('discards stale rejections on %s changes', async change=>{
    const f=fixture(()=>{
      if(change==='preset') f.preset.text='changed';
      if(change==='model') f.profile.model='other';
      if(change==='persona') Object.assign(f.context,{powerUserSettings:{persona_description:'another'}});
      if(change==='profile') f.m.taskToolPersona=()=>false;
      if(change==='master') f.m.taskToolSubmit=()=>false;
      active=false;
      return rejected;
    },'taskToolPersona');
    let active=true;
    if(change==='scope') gen.requestScope=()=>({id:'fixture',history:false,current:()=>active});
    await expect(f.ask('profile')).rejects.toThrow();
    expect(f.request).toHaveBeenCalledOnce();
  });
  it('older switches never start a Persona trial, and changing them does not cancel one',()=>{
    const f=fixture(()=>{});
    f.m.taskToolPilot=()=>true;
    expect(f.m.capturePersonaRead()).toBeUndefined();
    f.m.taskToolPersona=()=>true;
    const check=f.m.capturePersonaRead()!;
    f.m.taskToolTurn=()=>false;
    expect(check).not.toThrow();
    f.profile.preset='changed';
    expect(check).toThrow(/分析设置/);
  });
});

describe('M31 · one preparation per restricted operation',()=>{
  it('blocks only the second preparation, with an explicit host stop signal',()=>{
    const prep = singlePreparation(signal(),names.relate);
    prep({payload:{tools:[buildTaskSubmitTool('relate')]}});
    expect(()=>prep()).toThrowError(expect.objectContaining({skipRetry:true}));
    expect(()=>singlePreparation(signal())()).not.toThrow();
  });
  it.each(['alignment_first','alignment_check','alignment_future','atlas_alias'])('keeps %s plain even on a native connection',async key=>{
    const send=vi.fn(async (_type:string,_msgs:unknown,_signal:AbortSignal,opts:any)=>{
      expect(opts.tools).toEqual([]);expect(opts.replaceTools).toBe(true);
      opts.onPreparedRequest({payload:{tools:[]}});
      opts.onPreparedRequest({payload:{tools:[]}});
    });
    vi.stubGlobal('SillyTavern',{getContext:()=>({mainApi:'openai',generateTaskSenders:{sendOpenAIRequest:send}})});
    const ask=await openAI(signal(),undefined,{model:'story',mode:'native'});
    await expect(ask(key,[{role:'user',content:'demo'}],0)).rejects.toThrow();
    expect(send).toHaveBeenCalledOnce();
    expect(send.mock.calls[0][3].onPreparedRequest).toBeTypeOf('function');
    const crossed=await openAI(signal(),undefined,{model:'story',mode:'native'},false,{timeout:1,charge:vi.fn()});
    await expect(crossed(key,[{role:'user',content:'demo'}],0)).rejects.toThrow(/不可使用/);
    expect(send).toHaveBeenCalledOnce();
  });
  it.each([{tools:[{function:{name:'other'}}]},{tools:[{},{}]},{functions:[{}]}])('rejects unexpected tools before dispatch %#',payload=>{
    expect(()=>singlePreparation(signal())({payload})).toThrow(/未授权/);
  });
});

describe('M31 world reviews · never infer a missing decision',()=>{
  it.each([
    ['world_changes',{}],['world_changes',{world_changes:null}],
    ['world_check',{items:[{ref:'l1'}]}],['world_check',{items:'none'}],
    ['world_confirm',{}],['world_confirm',{ok:'false'}],['world_confirm',{ok:1}],
  ] as const)('blocks untrusted %s fields before normalization %#',async (task,value)=>{
    const f=fixture(()=>completed(names[task],value),'taskToolWorld');
    await expect(f.ask(task)).rejects.toThrow(/缺项|格式错误/);
    expect(f.request).toHaveBeenCalledOnce();
  });
  it.each(['profile','persona','trial','master'] as const)('will not retry if %s changes during review',async mode=>{
    const f=fixture(()=>{
      if(mode==='profile')f.profile.model='changed';
      if(mode==='persona')Object.assign(f.context,{powerUserSettings:{persona_description:'changed'}});
      if(mode==='trial')f.m.taskToolWorld=()=>false;
      if(mode==='master')f.m.taskToolSubmit=()=>false;
      return rejected;
    },'taskToolWorld');
    const check=f.m.captureWorldRead()!;
    await expect(f.ask('world_confirm')).rejects.toThrow();
    expect(f.request).toHaveBeenCalledOnce();
    expect(check).toThrow();
  });
});

describe('M31 reactions · reject malformed or late decisions',()=>{
  it.each([
    ['integrate',{}], ['integrate',{assessments:[],opportunities:null}],
    ['integrate',{assessments:[],opportunities:[{actors:['mira'],required:'false'}]}],
    ['ends',{}], ['ends',{ends:[{n:'1',until:'30m'}]}], ['ends',{ends:[{n:1}]}],
  ] as const)('rejects invalid %s before coercion %#',async (task,value)=>{
    const f=fixture(()=>completed(names[task],value),'taskToolReactions');
    await expect(f.ask(task)).rejects.toThrow(/缺项|格式错误/);
    expect(f.request).toHaveBeenCalledOnce();
  });
  it.each(['profile','persona','trial','master'] as const)('stops on %s change even after an explicit refusal',async mode=>{
    const f=fixture(()=>{
      if(mode==='profile')f.profile.model='changed';
      if(mode==='persona')Object.assign(f.context,{powerUserSettings:{persona_description:'changed'}});
      if(mode==='trial')f.m.taskToolReactions=()=>false;
      if(mode==='master')f.m.taskToolSubmit=()=>false;
      return rejected;
    },'taskToolReactions');
    const check=f.m.captureReactionRead()!;
    await expect(f.ask('ends')).rejects.toThrow();
    expect(f.request).toHaveBeenCalledOnce();
    expect(check).toThrow();
  });
});

describe('M31 impact · raw answers and dispatch guards',()=>{
  it.each([{}, {...effects.impact,replan:'false'}, {...effects.impact,affected_steps:null},
    {...effects.impact,affected_anchors:[24]}, {...effects.impact,anchor_erosions:[{event_id:'valid',status:'severed'}]},
  ])('blocks invalid raw fields before any normalization %#',async value=>{
    const f=fixture(()=>completed(names.impact,value),'taskToolImpact');
    await expect(f.ask('impact')).rejects.toThrow(/缺项|格式错误/);
    expect(f.request).toHaveBeenCalledOnce();
  });
  it.each(['profile','persona','trial','master'] as const)('stops on %s change even during refusal',async mode=>{
    const f=fixture(()=>{
      if(mode==='profile')f.profile.model='changed';
      if(mode==='persona')Object.assign(f.context,{powerUserSettings:{persona_description:'changed'}});
      if(mode==='trial')f.m.taskToolImpact=()=>false;
      if(mode==='master')f.m.taskToolSubmit=()=>false;
      return rejected;
    },'taskToolImpact');
    const check=f.m.captureImpactRead()!;
    await expect(f.ask('impact')).rejects.toThrow();
    expect(f.request).toHaveBeenCalledOnce();
    expect(check).toThrow();
  });
});

describe('M31 plan · original fields and delayed refusals',()=>{
  it.each([{}, {...planSample,steps:'later'}, {...planSample,assumptions:null},
    {...planSample,protected_anchor_ids:[23]},{...planSample,steps:[{step_id:'a'}]},
  ])('rejects malformed replies before coercion %#',async value=>{
    const f=fixture(()=>completed(names.plan,value),'taskToolPlan');
    await expect(f.ask('plan')).rejects.toThrow(/缺项|格式错误/);
    expect(f.request).toHaveBeenCalledOnce();
  });
  it.each(['profile','persona','trial','master'] as const)('stops on %s change even during refusal',async mode=>{
    const f=fixture(()=>{
      if(mode==='profile')f.profile.model='changed';
      if(mode==='persona')Object.assign(f.context,{powerUserSettings:{persona_description:'changed'}});
      if(mode==='trial')f.m.taskToolPlan=()=>false;
      if(mode==='master')f.m.taskToolSubmit=()=>false;
      return rejected;
    },'taskToolPlan');
    const check=f.m.capturePlanRead()!;
    await expect(f.ask('plan')).rejects.toThrow();
    expect(f.request).toHaveBeenCalledOnce();
    expect(check).toThrow();
  });
});

describe('M31 timeline · refuse invalid answers before normalization',()=>{
  it.each([
    {task:'adjudicate',value:{adjudications:'[]'}},{task:'adjudicate',value:{adjudications:[{...timelineSample.adjudicate.adjudications[0],extraordinary:'true'}]}},
    {task:'leap',value:{...timelineSample.leap,life:'yes'}},{task:'leap',value:{...timelineSample.leap,events:[{decision:'diverged'}]}},
  ] as const)('skips invalid $task %#',async ({task,value})=>{
    const f=fixture(()=>completed(names[task],value),'taskToolTimeline');
    await expect(f.ask(task)).rejects.toThrow(/格式错误/);
    expect(f.request).toHaveBeenCalledOnce();
  });
});

describe('M31 · dedicated correction connection',()=>{
  it('preserves the dedicated connection even on a clean refusal',async()=>{
    const f=fixture(i=>i===1?rejected:{content:JSON.stringify(copilotSample.copilot)},'taskToolCopilot');
    f.m.copilotProfileId=()=> 'own';
    await expect(f.ask('copilot')).resolves.toEqual(copilotSample.copilot);
    expect(f.request.mock.calls.map(c=>c[0])).toEqual(['own','own']);
  });
  it('stops if the dedicated connection is removed while awaiting a response',async()=>{
    const f=fixture(()=>{f.m.copilotProfileId=()=>'';return rejected;},'taskToolCopilot');
    f.m.copilotProfileId=()=> 'own';
    await expect(f.ask('copilot')).rejects.toThrow(/连接配置已变/);
    expect(f.request).toHaveBeenCalledOnce();
  });
});

describe('M31 · trial routing for all remaining structured tasks',()=>{
  it.each([
    {task:'combat',value:{...combatSample.combat,over:'false'},group:'taskToolCombat'},
    {task:'combat_fill',value:{people:[{who:'x'}]},group:'taskToolCombat'},
    {task:'combat_who',value:{people:[{name:'a',id:23}]},group:'taskToolCombat'},
    {task:'living_world',value:{pulses:'[]',agendas:[]},group:'taskToolLiving'},
    {task:'copilot',value:{...copilotSample.copilot,accept_as_is:'false'},group:'taskToolCopilot'},
  ] as const)('rejects malformed $task without repairing and retrying',async ({task,value,group})=>{
    const f=fixture(()=>completed(names[task],value),group);
    await expect(f.ask(task)).rejects.toThrow(/格式错误/);
    expect(f.request).toHaveBeenCalledOnce();
  });
});
