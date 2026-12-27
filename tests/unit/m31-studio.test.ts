import {afterEach,expect,it,vi} from 'vitest';
import {openAI} from '../../src/hosts/sillytavern/workshop-model';
import {accountSettings} from '../../src/hosts/sillytavern/settings';
import {checkReply} from '../../src/hosts/sillytavern/world-extract';
import {readTimeReview} from '../../src/hosts/sillytavern/world-time';
import {timing,type Scene} from '../../src/hosts/sillytavern/world-draft';
import {bookUnit, BrokenReply, WorkPaused, uncertain} from '../../src/hosts/sillytavern/work-policy';
afterEach(()=>vi.unstubAllGlobals());
const prompt=[{role:'system',content:'整理演示书稿。'},{role:'user',content:'正文'}];
const book='{"events":[]}';
const review='{"time":"09:00","day":33,"reason":"有短引文"}';
const names={studio_ai:'submit_studio_batch',studio_time:'submit_studio_time'};
const answer=(name:string,content:any=book)=>({choices:[{message:{
  tool_calls:[{type:'function',function:{name,arguments:JSON.stringify({content})}}]},finish_reason:'tool_calls'}]});
const preset={enabled:true,text:'BOOK_FIXTURE_RULE',scope:'all',groups:[]};
const flags={taskToolStudio:true,taskPrefixStudio:true,taskPrePrompt:preset,taskToolSubmit:true};
async function make(data:any,overrides:Record<string,unknown>={},model='story',mode='cc'){
  const settings:any={...flags,...overrides},ctl=new AbortController();
  const send=vi.fn().mockResolvedValue(data);
  const p={id:'c',name:'fixture',model:'demo',mode};
  const ctx={extensionSettings:{canonEngine:settings},mainApi:'openai',getChatCompletionModel:()=>p.model,
    chatCompletionSettings:{custom_url:'lab'},
    generateTaskSenders:{sendOpenAIRequest:send},ConnectionManagerRequestService:{
      getProfile:()=>p,getSupportedProfiles:()=>[p],sendRequest:send}};
  vi.stubGlobal('SillyTavern',{getContext:()=>ctx});
  const run=await openAI(ctl.signal,undefined,{model,mode:'json'});
  return {send,ctl,settings,ctx,ask:(task='studio_ai')=>run(task,prompt,512)};
}
it('does not import truthy strings as consent to extra submissions or presets',()=>{
  for(const f of ['taskToolStudio','taskPrefixStudio','taskPrefixWorkshop','taskPrefixRecall']){
    expect((accountSettings({}) as any)[f]).toBe(false);
    expect((accountSettings({canonEngine:{[f]:'true'}}) as any)[f]).toBe(false);
    expect((accountSettings({canonEngine:{[f]:true}}) as any)[f]).toBe(true);
  }
});
it.each(['studio_ai','studio_time'] as const)('routes %s to exactly one dedicated tool and retains its validator',async task=>{
  const value=task==='studio_ai'?book:review;
  const {send,ask}=await make(answer(names[task],value));
  const out=await ask(task);expect(out).toBe(value);
  if(task==='studio_ai')expect(checkReply(out).events).toHaveLength(0);
  else{
    const e={when:timing(4,'08:30','',null,'')} as Scene;
    expect(readTimeReview(out,e,{day:'user',clock:'ai'}).when.earliest).toMatchObject({day:4,minute:540});
  }
  const call=send.mock.calls[0],opts=call[3];
  expect(opts.tools.map((t:any)=>t.function.name)).toEqual([names[task]]);
  expect(call[1][0].content.split('BOOK_FIXTURE_RULE')).toHaveLength(2);
  expect(call[1][1].content).toBe('正文');
  expect(prompt[0].content).toBe('整理演示书稿。');
  opts.onPreparedRequest({payload:{tools:opts.tools}});
  expect(()=>opts.onPreparedRequest({payload:{tools:opts.tools}})).toThrow('重复');
  expect(send).toHaveBeenCalledOnce();
});
it.each([
 ['OpenAI',answer(names.studio_ai)],['legacy',{function_call:{name:names.studio_ai,arguments:{content:book}}}],
 ['Claude',{content:[{type:'tool_use',name:names.studio_ai,input:{content:book}}]}],
 ['Gemini',{candidates:[{content:{parts:[{functionCall:{name:names.studio_ai,args:{content:book}}}]}}]}],
 ['Responses',{output:[{type:'function_call',name:names.studio_ai,arguments:JSON.stringify({content:book})}]}],
 ['Gemini text',{candidates:[{content:{parts:[{thought:true,text:'do not send'},{text:book}]}}]}],
 ['Claude text',{content:[{type:'thinking',thinking:'internal'},{type:'text',text:book}]}],
 ['Responses text',{output:[{type:'message',content:[{type:'output_text',text:book}]}]}],
] as const)('accepts a single %s chapter result',async(_,data)=>{
  expect(await (await make(data)).ask()).toBe(book);
});
it.each([
  ['wrong stage',answer(names.studio_time)],['object content',answer(names.studio_ai,{events:[]})],
  ['other tool',answer('submit_future_plan')],['missing arguments',{stop_reason:'tool_use',content:book}],
  ['broken','{"events":['],['refusal',{choices:[{message:{content:book,refusal:'no'}}]}],
  ['truncation',{stop_reason:'max_tokens',content:book}],['two families',{...answer(names.studio_ai),content:book}],
  ['two candidates',{choices:[{message:{content:book}},{message:{content:book}}]}],
  ['hidden request',JSON.stringify({events:[],function_call:{name:'change'}})],
  ['empty',' '],['invalid schema',{tool_calls:[{function:{name:names.studio_ai,arguments:{content:book,more:''}}}]}],
] as const)('stops on %s without a second dispatch',async(_,data)=>{
  const {ask,send}=await make(data);
  await expect(ask()).rejects.toThrow();expect(send).toHaveBeenCalledOnce();
});
it.each([{taskToolStudio:false},{taskToolStudio:'true'},{taskToolSubmit:false}])('restores the text channel for %j',async settings=>{
  const {send,ask}=await make(book,settings);
  expect(await ask()).toEqual(book);expect(send.mock.calls[0][3].tools).toEqual([]);
});
it.each([{taskPrefixStudio:false},{taskPrefixStudio:'on'},{taskPrePrompt:{...preset,enabled:false}},
  {taskPrePrompt:{...preset,scope:'selected',groups:['mind']}}])('does not expand the old preset scope for %j',async settings=>{
  const {send,ask}=await make(book,settings);await ask();
  expect(JSON.stringify(send.mock.calls[0][1])).not.toContain(preset.text);
});
it.each(['alignment_first','alignment_check','atlas_alias','evaluate','work_ai'])('keeps a book opt-in away from %s',async stage=>{
  const {send,ask}=await make(stage==='work_ai'?'{"answer":"ok","edits":[]}':book);
  await ask(stage);
  expect(JSON.stringify(send.mock.calls[0][1])).not.toContain(preset.text);
  expect(send.mock.calls[0][3].tools).toEqual([]);
});
it('rejects only a whole unbilled tool request and lets the counted caller switch to JSON',async()=>{
  const {send,ask}=await make(book);
  send.mockResolvedValueOnce({error:{code:400,param:'tools',message:'tools not supported'}});
  await expect(ask()).rejects.toThrow('计入');expect(send).toHaveBeenCalledOnce();
  expect(await ask()).toEqual(book);
  expect(send.mock.calls.map(v=>v[3].tools.length)).toEqual([1,0]);
  expect(send.mock.calls[1][1][0].content).toContain(preset.text);
});
it.each([
 {error:{code:400,param:'tools',message:'unsupported'},usage:{prompt_tokens:1}},
 {error:{code:400,param:'temperature',message:'unsupported tools'}},
 {error:{code:422,message:'tools unsupported'},choices:[]},
 {error:{code:429,message:'busy'}},{error:{code:503,message:'private(LAB)'}},
])('does not de-escalate ambiguous %j',async error=>{
  const {ask,send}=await make(book);
  send.mockResolvedValueOnce(error);
  const msg=await ask().catch(e=>e.message);
  expect(msg).not.toContain('private');expect(msg).not.toContain('计入');
  expect(send).toHaveBeenCalledOnce();
  expect(await ask()).toBe(book);expect(send.mock.calls[1][3].tools).toHaveLength(1);
});
it('never sends a fallback on a one-shot time review',async()=>{
  const {send,ask}=await make({error:{code:400,message:'tools not supported'}});
  await expect(ask('studio_time')).rejects.toThrow('未重发');expect(send).toHaveBeenCalledOnce();
});
it('handles duplicate prevention as uncertain rather than an invalid draft to repair',async()=>{
  const {send,ask}=await make(book);
  send.mockRejectedValueOnce(Error('已阻止宿主重复发送，请先核对服务商用量。'));
  expect(await ask().catch(uncertain)).toBe(true);expect(send).toHaveBeenCalledOnce();
});
it.each(['preset','tool','connection'])('discards %s changes before delivery even with the same model label',async what=>{
  const {ask,send,ctx,settings}=await make(book);
  send.mockImplementation(async()=>{
    if(what==='preset')settings.taskPrePrompt={...preset,text:'new'};
    if(what==='tool')settings.taskToolStudio=false;
    if(what==='connection')ctx.chatCompletionSettings.custom_url='other';
    return book;
  });
  await expect(ask()).rejects.toThrow(/已变|切换/);
  await expect(ask()).rejects.toThrow(/已变|切换/);
  expect(send).toHaveBeenCalledOnce();
});
it.each(['cc','tc'])('uses the profile capability for %s',async mode=>{
  const {ask,send}=await make(book,{},'profile:c',mode);
  await ask();expect(send.mock.calls[0][3].includePreset).toBe(false);
  expect(send.mock.calls[0][4].tools?.length||0).toBe(mode==='cc'?1:0);
});
it.each([
 {usage:{prompt_tokens:4}},{error:{code:400,usageMetadata:{totalTokenCount:3}}},
 {response:{data:{cost:0.0005}}},{data:{output:[]}},{cause:{usage:{}}},{error:{code:429}},
 {error:{param:'temperature',message:'unsupported tools'}},
])('does not let a short tool error override a conflicting nested receipt %j',async cause=>{
  const {ask,send}=await make(book);
  send.mockRejectedValueOnce(Object.assign(new Error('tools not supported'),{status:400,cause}));
  const msg=await ask().catch(e=>e.message);
  expect(msg).not.toContain('计入');
  await ask();
  expect(send.mock.calls[1][3].tools).toHaveLength(1);
});
it('keeps the reported cost from a nested host error without authorizing another dispatch',async()=>{
  const {send,ctl}=await make(book);
  const bill=vi.fn();
  send.mockRejectedValueOnce(Object.assign(new Error('tools not supported'),{
    status:400,cause:{error:{code:400,message:'tools not supported'},usage:{prompt_tokens:12,cost:0.001}},
  }));
  const ask=await openAI(ctl.signal);
  await expect(ask('studio_ai',prompt,512,undefined,undefined,bill)).rejects.toThrow(/用量|回执/);
  expect(bill).toHaveBeenCalledExactlyOnceWith(0.001,false);
  expect(send).toHaveBeenCalledOnce();
});

it('stops on ambiguous provider data without asserting there is a bill',async()=>{
  const {ask,send}=await make(book);
  send.mockRejectedValueOnce({status:400,message:'unsupported tools',data:[]});
  await expect(ask()).rejects.toThrow(/回执不明/);
  expect(send).toHaveBeenCalledOnce();
});

it.each([[0,1],[1,2],[99,3],[NaN,1]] as const)('limits retries to the approved book budget %s',async(maxRetries,total)=>{
  const send=vi.fn(async()=>book);
  await expect(bookUnit(new AbortController().signal,{maxRetries,retryDelayMs:()=>0},send,
    ()=>{throw new BrokenReply('bad');})).rejects.toThrow('bad');
  expect(send).toHaveBeenCalledTimes(total);
});
it('does not retry a suspended or cancelled book request even with a rate limit',async()=>{
  for (const err of [new WorkPaused('HTTP 429'),new DOMException('HTTP 429','AbortError')]){
    const send=vi.fn().mockRejectedValue(err);
    await expect(bookUnit(new AbortController().signal,{retryDelayMs:()=>0},send,JSON.parse)).rejects.toBe(err);
    expect(send).toHaveBeenCalledOnce();
  }
});
