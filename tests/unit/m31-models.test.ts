import {afterEach,describe,it,expect,vi} from 'vitest';
import {callStructured, type TaskName} from '../../src/core/runtime/model';
import {gen,StModel} from '../../src/hosts/sillytavern/st';
import {decodePilot,pilotFailure} from '../../src/hosts/sillytavern/task-pilot';
import {modelIssue,blindErrorLabel} from '../../src/hosts/sillytavern/model-issues';
import {reasonHelp} from '../../src/hosts/sillytavern/monitor-model';
import {isToolSubmitTask,buildTaskSubmitTool,TOOL_SUBMIT_NAMES} from '../../src/hosts/sillytavern/task-tool-channel';
import {ST_DEFAULTS,accountSettings} from '../../src/hosts/sillytavern/settings';
import {defaultTaskPrePrompt} from '../../src/hosts/sillytavern/task-preset';

const note='CALM_LAB';
const sample={references:[],claims:[]};
const answer=JSON.stringify(sample);
const tool=TOOL_SUBMIT_NAMES.discover;
const args={content:answer};
const submit=(name=tool,body:any=args)=>({id:'a',type:'function',function:{name,arguments:JSON.stringify(body)}});
const message=(data:object,finish='stop')=>({choices:[{message:data,finish_reason:finish}]});
const success=message({tool_calls:[submit()]},'tool_calls');
const unsupported={error:{code:400,message:'tools parameter is not supported'}};

function lab(handler:(n:number,data:any)=>any,mode='cc'){
  const calls:any[]=[];
  const preset={...defaultTaskPrePrompt(),enabled:true,text:note};
  const profile={mode,name:'Synthetic',model:'test',preset:'one'};
  const context={mainApi:'openai',chatCompletionSettings:{custom_model:'test'},ConnectionManagerRequestService:{
    getProfile:()=>profile,
    sendRequest:async (id:string,msgs:any[],budget:number,opts:any,overrides:any)=>{
      const row={id,msgs,budget,opts,overrides};calls.push(row);return handler(calls.length,row);
    },
  }};
  vi.stubGlobal('SillyTavern',{getContext:()=>context});
  const model=new StModel();
  model.taskProfileId=()=>'profile';
  model.taskPrePrompt=()=>preset;
  model.taskBackupProfileId=()=>'backup';
  model.taskToolPilot=()=>true;
  const invoke=(options:Parameters<typeof callStructured>[4]={},task:TaskName='discover')=>
    callStructured(model,task,'SHAPE',{},options);
  return {profile,preset,calls,model,invoke};
}
afterEach(()=>{gen.raw=null;gen.observeRetry=undefined;gen.requestScope=undefined;vi.unstubAllGlobals();vi.useRealTimers();});

describe('M31 · identify failures using safe messages',()=>{
  it.each([
    ['模型拒绝回答','refused'],['No message generated','empty'],['只有思考内容','empty'],
    ['cut off mid-JSON','truncated'],['schema violation /groups','format'],['[object Object]','format'],
    ['HTTP 400 · tools unsupported','parameter'],['HTTP 422','parameter'],['HTTP 400 invalid max_tokens','parameter'],['HTTP 429','rate'],
    ['network error','connection'],['HTTP 504','connection'],['operation cancelled','connection'],
  ])('classifies %s without exposing data',(raw,kind)=>{
    const detail=raw+' LAB_PRIVATE_DETAIL';
    const issue=modelIssue(detail)!;
    expect(issue.kind).toBe(kind);
    const hint=reasonHelp({key:'discover',state:'failed',at:0,detail});
    expect(hint).toContain(issue.title);expect(hint).not.toMatch(/PRIVATE/);
  });
  it('distinguishes transport problems and does not mistake quoted text for a status',()=>{
    const labels=['timed out','operation cancelled','socket closed'].map(s=>modelIssue(s)?.title);
    expect(new Set(labels).size).toBe(3);
    expect(modelIssue('no parseable JSON (ends with: HTTP 429)')?.kind).toBe('format');
    expect(modelIssue('volume saved')).toBeUndefined();
  });
});

describe('M31 · strict result submissions',()=>{
  it('leaves old preferences alone and requires explicit opt-in even if the value is corrupt',()=>{
    expect(ST_DEFAULTS.taskToolPilot).toBe(false);
    expect(accountSettings({canonEngine:{taskToolSubmit:true}}).taskToolPilot).toBe(false);
    expect(accountSettings({canonEngine:{taskToolPilot:'false' as any}}).taskToolPilot).toBe(false);
    expect(accountSettings({canonEngine:{taskToolPilot:true}}).taskToolPilot).toBe(true);
  });
  it('limits the trial to two extra result tools',()=>{
    const names:TaskName[]=['extract_user','discover','evaluate','adjudicate','impact','plan','digest','profile','integrate',
      'foreknow','leap','world_check','mind','affiliations','ends','relate','combat','combat_fill','combat_who','persona_abilities',
      'world_changes','world_confirm','copilot','living_world','gear'];
    expect(names.filter(t=>isToolSubmitTask(t))).toEqual(['mind','gear']);
    expect(names.filter(t=>isToolSubmitTask(t,true))).toEqual(['discover','digest','mind','gear']);
    for(const t of ['discover','digest'] as const){
      const f=buildTaskSubmitTool(t).function;
      expect(f.parameters.required).toEqual(['content']);
      expect(Object.keys(f.parameters.properties as object)).toEqual(['content']);
    }
  });
  it.each([
    ['OpenAI',success],
    ['OpenAI Responses',{output:[{type:'function_call',name:tool,arguments:JSON.stringify(args)}]}],
    ['Claude',{content:[{type:'tool_use',name:tool,input:args}]}],
    ['Gemini',{candidates:[{content:{parts:[{functionCall:{name:tool,args}}]}}]}],
    ['plain JSON',answer],['fenced JSON',message({content:'```json\n'+answer+'\n```'})],
    ['SSE',[
      {choices:[{index:0,delta:{tool_calls:[{index:0,id:'c',type:'function',function:{name:tool,arguments:JSON.stringify(args).slice(0,12)}}]}}]},
      {choices:[{index:0,delta:{tool_calls:[{index:0,function:{arguments:JSON.stringify(args).slice(12)}}]},finish_reason:'tool_calls'}]},
    ].map(x=>'data: '+JSON.stringify(x)+'\n\n').join('')+'data: [DONE]\n\n'],
  ])('accepts a single valid %s response',(_,raw)=>expect(JSON.parse(decodePilot(raw,'discover'))).toEqual(sample));
  it.each([
    message({tool_calls:[submit('write_file')]}),message({tool_calls:[submit(),submit()]}),
    message({tool_calls:[submit(tool,{...args,extra:'bad'})]}),message({tool_calls:[submit(tool,{content:sample})]}),
    message({tool_calls:[submit(tool,{content:'[object Object]'})]}),message({content:answer,refusal:'denied'}),
    message({content:answer},'length'),{promptFeedback:{blockReason:'SAFETY'}},'<think>secret</think>',
    '<tool_call>'+JSON.stringify(args)+'</tool_call>',message({content:'not JSON'}),
  ])('rejects a damaged, unrelated, ambiguous or incomplete response %#',raw=>{
    expect(()=>decodePilot(raw,'discover')).toThrow();
  });
});

describe('M31 · one answer across the model adapter, validator and host',()=>{
  it('submits one result tool and retains pre-prompt and SHAPE on the only permitted downgrade',async()=>{
    const {calls,invoke}=lab(n=>n===1?unsupported:{content:answer});
    const retry=gen.observeRetry=vi.fn();
    await expect(invoke()).resolves.toEqual(sample);
    expect(calls).toHaveLength(2);
    expect(calls[0].overrides.tools.map((t:any)=>t.function.name)).toEqual([tool]);
    expect(calls[1].overrides.tools).toBeUndefined();expect(retry).toHaveBeenCalledOnce();
    for(const {msgs,opts} of calls){
      expect(JSON.stringify(msgs)).toContain(note);
      expect(JSON.stringify(msgs)).toContain('[CANON_ENGINE_TASK:discover]');
      expect(opts.includePreset).toBe(true);
    }
    expect(JSON.stringify(calls[1].msgs)).not.toMatch(/TOOL SUBMISSION/);
    expect(gen.raw).toBeNull();
  });
  it('supports an explicit 422 thrown by a profile and bounds fallback by the original attempt limit',async()=>{
    const fail=()=>{throw Object.assign(Error('Unknown field tool_choice'),{status:422});};
    const {invoke,calls}=lab(n=>n===1?fail():{content:answer});
    await invoke();
    expect(calls).toHaveLength(2);
    const tight=lab(fail);
    await expect(tight.invoke({maxAttempts:1})).rejects.toThrow(/上限/);
    expect(tight.calls).toHaveLength(1);
  });
  it('does not follow a malformed answer with an automatic repair request even on the plain path',async()=>{
    const {calls,invoke}=lab(n=>n===1?unsupported:{content:'{"unknown":true}'});
    await expect(invoke()).rejects.toThrow(/invalid structured/);
    expect(calls).toHaveLength(2);
  });
  it.each([
    {error:{code:429,message:'tools unsupported'}},
    {error:{code:503,message:'tools unsupported'}},
    {error:{code:401,message:'tools unsupported'}},
    {error:{code:400,message:'tools disabled'},usage:{completion_tokens:1}},
    {error:{code:400,message:'invalid temperature'}},
    {error:{code:400,message:'unsupported temperature; tools enabled'}},
    {error:{code:400,param:'temperature',message:'tools unsupported'}},
    {error:{code:429,message:'HTTP 400 unsupported tools'}},
    {error:{code:400,message:'tools unsupported',usage:{total_tokens:1}}},
    {choices:[...success.choices,...success.choices]},
    {error:{code:422,message:'tools parameter failed'}},
    {error:{code:400,message:'tools disabled - network timeout'}},
    message({content:'I cannot help with this request.'}),
    message({content:'<think>empty</think>'}),message({content:'[object Object]'}),
    message({content:'{"unknown":1}'}),message({content:'{"claims":[]'},'length'),
    message({content:null,refusal:'no'}),
  ])('does not retry, switch to backup or downgrade on ambiguous outcome %#',async raw=>{
    const {calls,invoke}=lab(()=>raw);
    await expect(invoke()).rejects.toThrow();
    expect(calls).toHaveLength(1);expect(calls[0].id).toBe('profile');
    expect(gen.raw).toBeNull();
  });
  it('remains plain when disabled, text-only or outside the pilot',async()=>{
    const {model,calls,invoke}=lab(()=>({content:answer}));
    model.taskToolSubmit=()=>false;
    await invoke();
    model.taskToolSubmit=()=>true;
    model.taskToolPilot=()=>false;await invoke();
    model.taskToolPilot=()=>true;
    await model.runTask('evaluate',[{role:'user',content:'{}'}],{});
    const tc=lab(()=>({content:answer}),'tc');await tc.invoke();
    for(const {overrides,msgs} of calls.concat(tc.calls)){
      expect(overrides.tools).toBeUndefined();expect(JSON.stringify(msgs)).not.toContain('TOOL SUBMISSION');
    }
  });
  it('checks preset and profile stability before fallback and before accepting results',async()=>{
    const a=lab(()=>{a.profile.model='other';return unsupported;});
    await expect(a.invoke()).rejects.toThrow(/配置已变/);expect(a.calls).toHaveLength(1);
    const b=lab(()=>{b.preset.text='changed';return success;});
    await expect(b.invoke()).rejects.toThrow(/预设已切换/);expect(b.calls).toHaveLength(1);
  });
  it('will not use a late response after the user leaves the original conversation',async()=>{
    let current=true;
    gen.requestScope=()=>({current:()=>current} as any);
    const {invoke,calls}=lab(()=>{current=false;return unsupported;});
    await expect(invoke()).rejects.toThrow(/聊天变化/);
    expect(calls).toHaveLength(1);
  });
  it('treats an explicit deadline as timed out and a user abort as cancelled',async()=>{
    const {invoke,calls}=lab((_,c)=>new Promise((_resolve,reject)=>c.opts.signal.addEventListener('abort',()=>reject(Error('aborted')))));
    await expect(invoke({callTimeoutMs:25})).rejects.toThrow(/timed out/);
    const ctrl=new AbortController();
    const next=invoke({signal:ctrl.signal});
    await new Promise(r=>setTimeout(r,10));ctrl.abort();
    await expect(next).rejects.toMatchObject({kind:'cancelled'});
    expect(calls).toHaveLength(2);expect(calls.every(c=>c.opts.signal.aborted)).toBe(true);
  });
  it('accepts an explicit structured tool error and vetoes an inconsistent transport status',()=>{
    const error={code:'unsupported_parameter',param:'tools',message:'unsupported parameter'};
    expect(pilotFailure({error},400).reject).toBe(true);
    expect(pilotFailure({error:{...error,code:429}},400).reject).toBe(false);
    expect(pilotFailure({error},200).reject).toBe(false);
    expect(pilotFailure(unsupported,200).reject).toBe(false);
    expect(pilotFailure(Error('tools disabled at 400 tokens')).reject).toBe(false);
  });
  it('does not accept a truncated plain fallback or downgrade twice',async()=>{
    const {invoke,calls}=lab(n=>n===1?unsupported:{content:answer,stop_reason:'max_tokens'});
    await expect(invoke()).rejects.toThrow(/截断/);
    expect(calls).toHaveLength(2);
    const twice=lab(()=>unsupported);
    await expect(twice.invoke()).rejects.toThrow(/不兼容/);
    expect(twice.calls).toHaveLength(2);
  });
  it('releases the queue even if the host ignores cancellation',async()=>{
    const {invoke,calls}=lab(n=>n===1?new Promise(()=>{}):success);
    await expect(invoke({callTimeoutMs:25})).rejects.toThrow(/timed out/);
    await expect(invoke({callTimeoutMs:250})).resolves.toEqual(sample);
    expect(calls).toHaveLength(2);expect(gen.raw).toBeNull();
  },1800);
  it('guards the actual outgoing request if the host retries inside its own adapter',async()=>{
    const orig=vi.fn(async()=>new Response(JSON.stringify(success),{status:200}));
    vi.stubGlobal('window',{fetch:orig});
    const {invoke}=lab(async(n,c)=>{
      const attempt=()=>window.fetch('/api/backends/chat-completions/generate',{body:JSON.stringify({messages:c.msgs})});
      await attempt();
      await expect(attempt()).rejects.toMatchObject({skipRetry:true});
      return success;
    });
    await expect(invoke()).resolves.toEqual(sample);
    expect(orig).toHaveBeenCalledOnce();
  });
  it('reads the cost even below an empty outer receipt and does not return the original payload',()=>{
    const result=pilotFailure({message:'tools not supported',status:400,usage:{},cause:{
      response:{data:{content:'LAB_SECRET',usage:{total_cost:'0.001'}}},
    }});
    expect(result.reject).toBe(false);
    expect(JSON.stringify(result)).not.toContain('LAB_SECRET');
    expect(result).toMatchObject({hadResponse:true,reportedUsd:0.001});
  });
  it.each([{status:200},{unlid:{cost_usd:0}},{data:'{"usage":{"cost":0.5}}'},{output_tokens:0}])(
    'never treats contradictory or billed inner data as a clean refusal %j',cause=>{
      expect(pilotFailure({message:'tools not supported',status:400,cause}).reject).toBe(false);
    });
  it('fails closed when following an error would loop or exceed the depth limit',()=>{
    const err:any={message:'tools not supported',status:400};
    err.cause=err;
    expect(pilotFailure(err).reject).toBe(false);
    let data:unknown={usage:{cost:3}};
    for(let i=0;i<25;i++)data={data};
    expect(pilotFailure({...err,cause:data}).reject).toBe(false);
  });
  it('keeps service details out of the summary',()=>{
    const result=pilotFailure({error:{code:401,message:'LAB_SECRET'}});
    expect(result.error.message).not.toContain('LAB_SECRET');
    expect(result.reject).toBe(false);
  });
});

describe('Blind status and diagnostic labels',()=>{
  it.each(['plan','gate','adjudicate','SECRET_STEP'])('uses only the public category for %s',step=>{
    const label=blindErrorLabel('narrative_validation_failure',step);
    expect(label).toContain('核对');
    expect(label).toContain('重试可能收费');
    expect(label.includes('新计划')).toBe(step==='plan');
    expect(label).not.toContain('SECRET_STEP');
  });
  it.each(['FUTURE_SECRET','__proto__','constructor','toString',''])('never reflects unknown kinds %s',kind=>{
    expect(blindErrorLabel(kind,'plan')).toBe('本轮已暂停，请到「运行与排错」核对');
    expect(blindErrorLabel(kind,'plan',true)).toBe('Check the current turn in diagnostics');
  });
});

describe('M31.5 · shared error objects are not additional receipts',()=>{
  const rejected={status:400,param:'tools',message:'unsupported tools'};
  it('treats two references to one unbilled error like two copies',()=>{
    const one=pilotFailure({error:rejected,cause:rejected});
    const two=pilotFailure({error:rejected,cause:{...rejected}});
    expect(one).toMatchObject({reject:true,hadResponse:false});
    expect(two.reject).toBe(one.reject);
  });
  it('still sees charges through a shared reference',()=>{
    const cause={...rejected,usage:{cost:0.004}};
    expect(pilotFailure({error:cause,response:{data:cause}})).toMatchObject({
      reject:false,hadResponse:true,reportedUsd:0.004});
  });
  it('distinguishes an opaque or circular response from an actual bill',()=>{
    const cycle:any={...rejected};cycle.cause=cycle;
    for(const raw of [cycle,{...rejected,data:[]},{...rejected,response:'{"cost": 1}'}]){
      expect(pilotFailure(raw)).toMatchObject({reject:false,hadResponse:false,incomplete:true});
    }
  });
});
