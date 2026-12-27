import {afterEach,expect,it,vi} from 'vitest';
import {openAI,tools,type ModelChoice} from '../../src/hosts/sillytavern/workshop-model';
import {consult} from '../../src/hosts/sillytavern/workshop-ai';
import {singlePreparation} from '../../src/hosts/sillytavern/request-once';

afterEach(()=>vi.unstubAllGlobals());
const prompt=[{role:'system',content:'lookup'}];
const final=JSON.stringify({answer:'保留约定',edits:[]});
const valid={choices:[{message:{content:final}}]};
const lookup={id:'here'};
const read={function:{name:'canon_read',arguments:JSON.stringify(lookup)}};
const tc={choices:[{message:{tool_calls:[read]},finish_reason:'tool_calls'}]};
const native:ModelChoice={model:'story',mode:'native'};
async function setup(reply:unknown,choice=native){
  const send=vi.fn().mockResolvedValue(reply);
  const p={id:'x',name:'本地',mode:'cc',model:'demo','api-url':'local-test-A'};
  const c={mainApi:'openai',chatCompletionSettings:{custom_url:'local-test-A',preset_settings_openai:'A'},
    extensionSettings:{connectionManager:{selectedProfile:'first'}},
    getChatCompletionModel:()=>p.model, generateTaskSenders:{sendOpenAIRequest:send},
    ConnectionManagerRequestService:{getProfile:()=>p,getSupportedProfiles:()=>[p],sendRequest:send}};
  vi.stubGlobal('SillyTavern',{getContext:()=>c});
  const controller=new AbortController();
  const call=await openAI(controller.signal,undefined,choice);
  return {send,c,p,controller,ask:(key='work_ai')=>call(key,prompt,512)};
}

it.each(['tools','json','read','native'] as const)('keeps %s to one dispatch per lookup, with a new permit on a new round',async mode=>{
  const {ask,send}=await setup(valid,{model:'story',mode});
  const payload={tools:mode==='native'?tools:[]};
  await ask();
  const prepare=send.mock.calls[0][3].onPreparedRequest;
  expect(prepare).toEqual(expect.any(Function));
  prepare({payload});
  expect(()=>prepare({payload})).toThrow('重复');
  await ask();
  expect(()=>send.mock.calls[1][3].onPreparedRequest({payload})).not.toThrow();
  expect(send.mock.calls[1][3].tools).toEqual(payload.tools);
});
it('blocks duplicate names, foreign tools and legacy functions before the request',async()=>{
  for(const payload of [{tools:[tools[1],tools[1]]},{tools:[...tools,{function:{name:'write'}}]},{functions:[{}]},{functions:{name:'legacy'}}]){
    const {ask,send}=await setup(valid);await ask();
    expect(()=>send.mock.calls[0][3].onPreparedRequest({payload})).toThrow('未授权');
  }
});
it('a failed preparation cannot be retried by dropping the unknown tools',()=>{
  const run=singlePreparation(undefined,'canon_read');
  expect(()=>run({payload:{tools:[tools[0]]}})).toThrow('未授权');
  expect(()=>run({payload:{tools:[tools[1]]}})).toThrow('重复');
});
it('preview re-reading cannot silently exceed the confirmed request count',async()=>{
  const {ask,send}=await setup(valid);await ask('evaluate');
  const opts=send.mock.calls[0][3];
  expect(opts.tools).toEqual([]);
  opts.onPreparedRequest({payload:{}});
  expect(()=>opts.onPreparedRequest({payload:{}})).toThrow('重复');
});
it.each([
 ['OpenAI',tc],['legacy',{choices:[{message:{function_call:read.function}}]}],
 ['Responses',{output:[{type:'function_call',...read.function}]}],
 ['Gemini',{candidates:[{content:{parts:[{functionCall:{name:'canon_read',args:lookup}}]}}]}],
 ['Claude',{content:[{type:'tool_use',name:'canon_read',input:lookup}]}],
] as const)('reads %s native data and refuses it in text-only mode',async(_,data)=>{
  expect(JSON.parse(await (await setup(data)).ask())).toEqual({read:[lookup],search:[]});
  await expect((await setup(data,{...native,mode:'read'})).ask()).rejects.toThrow(/工具/);
});
it.each([
  ['raw',final],['message',valid],['Responses',{output:[{type:'message',content:[{type:'output_text',text:final}]}],output_text:final}],
  ['Gemini',{candidates:[{content:{parts:[{thought:true,text:'hidden'},{text:final}]}}]}],
  ['Claude',{content:[{type:'thinking',thinking:'hidden'},{type:'text',text:final}]}],
  ['inline',{content:'<think>private</think>\n'+final}],['completion',{results:[{text:final}]}],
] as const)('allows one visible %s answer',async(_,data)=>{
  expect(await (await setup(data,{...native,mode:'json'})).ask()).toBe(final);
});
it.each([
  ['two answers',{choices:[...valid.choices,...tc.choices]}],
  ['two envelopes',{...valid,output_text:'{"answer":"另外一个"}'}],
  ['two tool families',{...tc,output:[{type:'function_call',name:'erase',arguments:'{}'}]}],
  ['text with a tool',{choices:[{message:{content:final,tool_calls:[read]}}]}],
  ['unknown tools',{...valid,tool_calls:[{function:{name:'erase',arguments:'{}'}}]}],
  ['hidden invalid tool',{...valid,tool_calls:[null]}],
  ['no tool arguments',{stop_reason:'tool_use',content:final}],
  ['partial',{status:'incomplete',output_text:final}],
  ['max',{...valid,stop_reason:'max_tokens'}],['safety',{...valid,promptFeedback:{blockReason:'SAFETY'}}],
  ['refusal',{choices:[{message:{content:final,refusal:'No'}}]}],
  ['secret tool args',{choices:[{message:{tool_calls:[{function:{name:'canon_read',arguments:'private(LAB)'}}]}}]}],
  ['tool disguised as text',{content:JSON.stringify({answer:'x',edits:[],tool_calls:[read]})}],
  ['invalid argument',{tool_calls:[{function:{name:'canon_search',arguments:{q:'x',edits:[{}]}}}]}],
  ['empty tool call',{choices:[{message:{content:final,tool_calls:[{}]}}]}],
] as const)('rejects %s without a second dispatch or raw provider detail',async(_,payload)=>{
  const {ask,send}=await setup(payload);
  const message=await ask().then(()=>'',e=>e.message);
  expect(message).toBeTruthy();expect(message).not.toContain('private(LAB)');expect(send).toHaveBeenCalledOnce();
});
it.each(['preset','url','profile','selected'] as const)('discards delayed replies after a %s change with the same display label',async key=>{
  const {ask,send,c,p}=await setup(valid,key==='profile'?{...native,model:'profile:x'}:native);
  send.mockImplementationOnce(async()=>{
    if(key==='preset')c.chatCompletionSettings.preset_settings_openai='B';
    if(key==='url')c.chatCompletionSettings.custom_url='B';
    if(key==='profile')p['api-url']='B';
    if(key==='selected')c.extensionSettings.connectionManager.selectedProfile='second';
    return valid;
  });
  await expect(ask()).rejects.toThrow(/切换|已变/);
  await expect(ask()).rejects.toThrow(/切换|已变/);
  expect(send).toHaveBeenCalledOnce();
});
it('safely reports a lost receipt without echoing provider data',async()=>{
  const {ask,send}=await setup(valid);
  send.mockRejectedValueOnce(new Error('read ECONNRESET private(LAB)'));
  const msg=await ask().catch(e=>e.message);
  expect(msg).not.toContain('private');expect(msg).toMatch(/用量/);expect(send).toHaveBeenCalledOnce();
});
it('isolates preset switches before preparation and stops even if the host ignores cancellation',async()=>{
  const {ask,send,c}=await setup(valid);
  send.mockImplementationOnce(async(...args)=>{
    c.chatCompletionSettings.custom_url='B';
    const check=args[3].onPreparedRequest;
    expect(()=>check({payload:{tools}})).toThrow(/切换|已变/);
    return valid;
  });
  await expect(ask()).rejects.toThrow(/已变|切换/);
});
it('supports two distinct native lookups in one round but only a standalone proposal',async()=>{
  const {ask,send}=await setup({tool_calls:[read,{function:{name:'canon_search',arguments:{q:''}}}]});
  expect(JSON.parse(await ask())).toEqual({search:[{q:''}],read:[lookup]});
  send.mockResolvedValueOnce({tool_calls:[read,{function:{name:'canon_propose',arguments:{answer:'ok',edits:[{}]}}}]});
  await expect(ask()).rejects.toThrow();
});
it.each([
 {search:[{q:8}]},{read:[{id:'here',start:-1}]},{read:[null]},{search:[{q:'x',group:[]}]},
 {search:[1,2,3,4].map(q=>({q:String(q)}))},{search:[{q:'test'}],write:[]},
 {search:{q:'x'},answer:'ok'}, {read:[{id:'  '}]},
])('does not spend another request on ill-formed text lookups %j',async data=>{
  const send=vi.fn().mockResolvedValueOnce(JSON.stringify(data)).mockResolvedValueOnce(final);
  await expect(consult(new Map(),'test',[],[],send,()=>{})).rejects.toThrow();
  expect(send).toHaveBeenCalledOnce();
});

it.each([
  ['read',valid,'ok'],['read',{content:JSON.stringify({answer:'edit',edits:[{}]})},'只读模式'],
  ['native',{...tc,status:'failed'},'核对用量'],['native',{tool_calls:[{...read,type:'remote'}]},'格式'],
  ['native',{tool_calls:[{function:{name:'save',arguments:{}}}]},'未授权的工具'],
] as const)('reports a safe actionable reason for %s (%s)',async(mode,data,hint)=>{
  const {ask,send}=await setup(data,{model:'story',mode});
  const result=await ask().then(()=>'ok',e=>e.message);
  expect(result).toContain(hint);expect(send).toHaveBeenCalledOnce();
});
it('keeps profile-native tools explicit, ignores the preset and disables text-tool retries',async()=>{
  const {ask,send}=await setup(tc,{model:'profile:x',mode:'native'});
  expect(JSON.parse(await ask()).read).toEqual([lookup]);
  expect(send).toHaveBeenCalledWith('x',expect.anything(),512,expect.objectContaining({includePreset:false}),
    expect.objectContaining({tools,function_calling_plain_text:false,function_calling_plain_text_error_retry:false}));
});
it('does not forward the global task preset or workshop tools to a preview, alias or alignment',async()=>{
  for(const key of ['atlas_alias','alignment_first','alignment_check','evaluate']){
    const {ask,send}=await setup(valid);
    await ask(key);
    const opts=send.mock.calls[0][3];
    expect(opts.tools).toEqual([]);
    expect(()=>opts.onPreparedRequest({payload:{tools:[tools[0]]}})).toThrow('未授权');
    expect(send).toHaveBeenCalledOnce();
  }
});
it('stops the wait for a provider that does not honor cancellation',async()=>{
  const {ask,send,controller}=await setup(valid);
  let finish!:(value:unknown)=>void;
  send.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
  const result=ask();
  controller.abort();
  await expect(result).rejects.toThrow(/中止/);
  finish(valid);
  expect(send).toHaveBeenCalledOnce();
});
