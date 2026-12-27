import {routeIdentity} from './auxiliary-preset';
import {studioInfo,studioStage,studioPayload,studioReply,studioFailure} from './studio-channel';
import {RetryStudioText,WorkPaused} from './work-policy';
import {sha256} from '../../core';
import {checkWorkShape,workReply,workFailure,WorkshopIssue} from './workshop-reply';
import {singlePreparation} from './request-once';
import {panelStore} from './panel-preferences';
import {isolatedPost,untilAbort} from './atlas-transport';
import {ctx,costOf,deepseekCost} from './st';
import {applyChannel,defaultChannel,routeInfo,submission,submitResult,atlasCalls,atlasText,decodeAtlasText,usageInfo,type Channels} from './atlas-channel';
import type {Stage,Usage,Status} from './atlas-run';
import {post} from './checkpoint';
import {flashCredentialLabel,modelName} from './live-recall';
import {clean,type Recording} from './monitor-model';

export type ModelChoice={model:string;mode:'tools'|'native'|'json'|'read'};
export const defaults:ModelChoice={model:'story',mode:'tools'};
export function modelChoices(){
  const c=ctx();
  let name=c.mainApi||'当前连接';
  try{if(c.mainApi==='openai')name=c.getChatCompletionModel?.()||name;}catch{/* offline */}
  const options=[{id:'story',label:'跟随正文 · '+clean(name)},{id:'flash',label:'协作连接 · DeepSeek Flash'}];
  try{
    for(const p of c.ConnectionManagerRequestService?.getSupportedProfiles?.()||[]){
      if(typeof p.id==='string'&&p.id)options.push({id:'profile:'+p.id,label:clean(p.name+(p.model?' · '+p.model:''))});
    }
  }catch{/* Connection Manager disabled */}
  return options;
}
export const connectionStamp=(model:string,label:string,c=ctx())=>routeIdentity(model,label,c);
export function preferences(scope:string,value?:ModelChoice,fallbackModel?:string):ModelChoice{
  const settings=panelStore('workshop.'+scope);
  try{
    if(value){settings.write({...value},true);return value;}
    const saved=settings.read()??JSON.parse(localStorage.getItem('canon-workshop.model.'+scope)||'null');
    if(typeof saved?.model==='string'&&['tools','native','json','read'].includes(saved.mode))return saved;
  }catch{/* session-only choice when storage is disabled */}
  return value||{...defaults,...(fallbackModel?{model:fallbackModel}:{})};
}
const str={type:'string'},start={type:'integer',minimum:0};
const object=(properties:object,required:string[])=>({type:'object',properties,required,additionalProperties:false});
const tool=(name:string,description:string,parameters:object)=>({type:'function',function:{name,description,parameters}});
const lookup={
  search:{type:'array',maxItems:3,items:object({q:str,group:str,start},['q'])},
  read:{type:'array',maxItems:4,items:object({id:str,field:str,start},['id'])},
};
// Luker maps json_schema to DeepSeek's JSON-object mode. Keep the same
// envelope for every round, including the final proposal. Still validate locally.
function responseSchema(init:boolean){
  const assetOps={type:'array',minItems:1,maxItems:24,items:object({
    op:{enum:['register','open']},owner:str,name:str,kind:{enum:['item','property','container']},
    count:{type:'integer',minimum:1},location:str,slot:str,condition:str,amount:str,currency:str,note:str,
  },['op','owner','name','note'])};
  const edit=object({id:init?{const:'assets'}:str,field:init?{const:'操作'}:str,before:init?{const:''}:str,
    after:init?assetOps:str,why:str},['id','field','before','after']);
  return {name:'workshop',value:{type:'object',oneOf:[
    {...object(lookup,[]),minProperties:1},
    object({answer:str,edits:{type:'array',maxItems:init?1:40,items:edit}},['answer','edits']),
  ]}};
}
export const tools=[
  tool('canon_search','在本局搜索。q 是关键词，group 是分类，空字符串表示全部。',object({q:str,group:str,start},['q'])),
  tool('canon_read','按编号读取一项本局资料及可修改字段，长文可分段。',object({id:str,field:str,start},['id'])),
  tool('canon_propose','只生成待确认改动。每项必须先读取。answer 说明依据及影响。用户确认前不会实际写入。',
    object({answer:str,edits:{type:'array',minItems:1,maxItems:40,items:object({id:str,field:str,before:str,after:str,why:str},['id','field','before','after'])}},['answer','edits'])),
];
/** Translate provider calls to the same checked operations used by text-only models.
 * Never dispatch through the host tool registry. Subsequent turns see bounded results only. */
export function toolResult(calls:unknown){
  if(!Array.isArray(calls)||!calls.length||calls.length>7)throw new WorkshopIssue('lookup');
  const search:unknown[]=[],read:unknown[]=[];
  for(const call of calls){
    const fn=call?.function;
    let arg=fn?.arguments;
    if(typeof arg==='string'){
      try{arg=JSON.parse(arg);}catch{throw new WorkshopIssue('invalid');}
    }
    if(!arg||typeof arg!=='object'||Array.isArray(arg))throw new WorkshopIssue('invalid');
    if(fn.name==='canon_search'&&search.length<3)search.push(arg);
    else if(fn.name==='canon_read'&&read.length<4)read.push(arg);
    else if(fn.name==='canon_propose'&&calls.length===1&&typeof arg.answer==='string'&&Array.isArray(arg.edits)&&arg.edits.length
      &&Object.keys(arg).every(k=>k==='answer'||k==='edits'))return JSON.stringify({answer:arg.answer,edits:arg.edits});
    else throw new WorkshopIssue('forbidden');
  }
  checkWorkShape({search,read});
  return JSON.stringify({search,read});
}

type Msg={role:string;content:string};
export function studioRoute(model:string){
  const options=modelChoices().filter(o=>o.id===model);
  if(options.length!==1)throw Error('没有唯一的整理模型，请重新选择。');
  const info=studioInfo(ctx(),model);
  const fingerprint=sha256(JSON.stringify([connectionStamp(model,options[0].label),info.tag]));
  return {fingerprint,prefix:info.prefix,note:(info.native?'书稿工具试用 · 整理时明确拒绝工具可改用文字，占用原次数，时间检修不重发。':
    info.enhanced?'当前连接只用文字提交书稿。':'书稿工具试用已关闭，使用文字。')+
    (info.prefix?' 每次附带后台前置预设，可能增加费用。':' 不附带后台前置预设。')};
}
export async function openAI(signal:AbortSignal,rec?:Recording,choice:ModelChoice=defaults,init=false,
  atlas?:{timeout:number;charge:(usd:number|null)=>void;channels?:Channels;record?:(u:Usage)=>void}){
  signal.throwIfAborted();
  const {model,mode}=choice;
  const candidates=()=>modelChoices().filter(o=>o.id===model);
  const options=candidates(),label=options[0]?.label;
  if(!label||options.length!==1)throw Error('所选连接已不存在或重名，请重新选择工作台模型');
  const initial=atlas?'':connectionStamp(model,label);
  const current=()=>{
    const matches=candidates();
    if(matches.length!==1||matches[0].label!==label||(!atlas&&connectionStamp(model,label)!==initial)){
      throw Object.assign(new WorkshopIssue('stale'),{skipRetry:true});
    }
  };
  let secret:string|undefined;
  if(model==='flash'){
    const store=await post('secrets/read',signal);
    const targetLabel=flashCredentialLabel(ctx().extensionSettings);
    const keys=store.api_key_deepseek?.filter((row:{label?:string})=>row.label===targetLabel);
    if(keys?.length!==1||!keys[0].id)throw Error('未找到唯一的工作台协作连接');
    secret=keys[0].id;
  }
  // Scoped to this one processBook run. Never carry tool support across
  // a new connection, a time review or the next job.
  let useText=false;
  const initialStudio=atlas?undefined:studioInfo(ctx(),model);
  return async(key:string,messages:Msg[],max:number,stop?:AbortSignal,status?:Status,billed?:(usd:number|null,estimated:boolean)=>void)=>{
    signal.throwIfAborted();stop?.throwIfAborted();
    const studio=studioStage(key)?key:undefined;
    const verify=()=>{
      current();
      if(studio&&initialStudio?.tag!==studioInfo(ctx(),model).tag)throw Object.assign(new WorkPaused('书稿工具或预设已变，请重新确认。'),{skipRetry:true});
    };
    verify();
    const alignment=key.startsWith('alignment_');
    const aliasReview=key==='atlas_alias';
    const plainJson=alignment||aliasReview;
    if((plainJson||studio||key==='work_ai')&&atlas)throw Error('剧情核对和重名整理不可使用解析工具通道。');
    const timer=new AbortController(),cancel=()=>timer.abort(),clock=setTimeout(cancel,(atlas?.timeout??180)*1000);
    const output=(atlas||plainJson)&&max===0?undefined:max;
    signal.addEventListener('abort',cancel);stop?.addEventListener('abort',cancel);
    const request=rec?.request(key,label),done=rec?.begin(key,undefined,output);
    const started=new Date(), c=ctx(), profile=model.slice(8);
    // The same response hooks can affect both the story and dedicated transports.
    const studioTools=!!studio&&!!initialStudio?.native&&!useText;
    const native=mode==='native'&&key==='work_ai'&&(model==='flash'||
      (model==='story'?c.mainApi==='openai'&&!!c.generateTaskSenders?.sendOpenAIRequest:
        c.ConnectionManagerRequestService?.getProfile(profile)?.mode!=='tc'));
    let prompt=messages.map(m=>({...m,content:clean(m.content.replace(/\[CANON_ENGINE_TASK:[a-z_]+\]/gi,''))}));
    if(key==='work_ai'){
      rec?.add('work_route','ok',native?'原生工具':mode==='read'?'只读查询':model==='flash'?'兼容工具 · Flash JSON 模式':'兼容工具 · 结构化传递，不使用预设工具');
      prompt[0].content+=native?'\n查阅请用提供的工具，结果在下一条输入的 chain 中。修改提案请单独调用 canon_propose。仅在不需要改动时返回 {"answer":"中文答复","edits":[]}。':
        '\n本次仅用文字传递工具请求。严格返回单个 JSON 对象，不使用原生工具或正文格式。每次只选一种：查阅（search 或 read，结果在下一次 chain 中）或答复（answer 和 edits，有修改时 edits 必须列出实际改动）。';
    }
    if(mode==='read'&&key==='work_ai')prompt[0].content+='\n本次只读。可以查询和读取，不得提出改动，edits 必须为空。';
    const stage=key.slice(6) as Stage;
    const requested=atlas?.channels?.[stage]??defaultChannel;
    let costKnown=false;
    try{
      const book=studio?studioPayload(c,studio,prompt,studioTools):undefined;
      if(book)prompt=book.messages;
      let data;
      const route=atlas?routeInfo(c,model,requested):undefined;
      const channel=route?{...requested,tools:route.tools}:requested;
      const payload=atlas?applyChannel(prompt,stage,channel):prompt;
      const allowed=atlas&&channel.tools?[submission(stage)]:book?.tool?[book.tool]:native?tools:[];
      const overrides=route?{
        ...(route.effort==='auto'?{}:{reasoning_effort:route.effort}),
        ...(channel.tools?{tools:allowed,tool_choice:'auto',function_calling_plain_text:false}:{})
      }:native||studioTools?{tools:allowed,function_calling_plain_text:false,function_calling_plain_text_error_retry:false}:{};
      const startedAt=Date.now();
      const wait=<T>(p:Promise<T>)=>untilAbort(timer.signal,p);
      if(route?.direct){
        const endpoint=route.endpoint??{chat_completion_source:'deepseek',model:modelName,secret_id:secret};
        data=await wait(isolatedPost({...endpoint,type:'quiet',stream:false,messages:payload,
          ...(output?{max_tokens:output}:{}),...overrides},c.getRequestHeaders(),timer.signal,status));
      }else if(model==='flash'){
        data=await wait(post('backends/chat-completions/generate',timer.signal,{
          chat_completion_source:'deepseek',model:modelName,secret_id:secret,stream:false,temperature:0,max_tokens:output,...(atlas?overrides:{reasoning_effort:'off'}),
          messages:payload,...(native||studioTools?{tools:allowed,function_calling_plain_text:false}:key==='work_ai'?{json_schema:responseSchema(init)}:{}),
        },native||studioTools||!!atlas||plainJson));
      }else if(model==='story'){
        if(c.mainApi==='openai'&&c.generateTaskSenders?.sendOpenAIRequest){
          const prepare=singlePreparation(timer.signal,native?tools.map(t=>t.function.name):book?.tool?.function.name);
          // Only workbench requests use this broader allowlist. A distinct lookup
          // gets a new permit. Alias and alignment remain text-only and single use.
          const onPreparedRequest=(info:Parameters<typeof prepare>[0])=>{verify();prepare(info);};
          data=await wait<any>(c.generateTaskSenders.sendOpenAIRequest('quiet',payload,timer.signal,{
            responseLength:output,requestScope:'extension_internal',replaceTools:true,tools:allowed,allowStreamingForQuiet:false,
            ...(!atlas?{functionCallMode:'native',onPreparedRequest}:
              channel.tools?{functionCallMode:'native'}:{}),
          }));
        }else{
          const opts={prompt:payload,responseLength:output,trimNames:false,signal:timer.signal};
          data=await wait<any>(c.generateRawData?c.generateRawData(opts):c.generateRaw(opts));
        }
      }else{
        data=await wait<any>(c.ConnectionManagerRequestService.sendRequest(profile,payload,output,
          {stream:false,signal:timer.signal,extractData:false,includePreset:false},overrides));
      }
      timer.signal.throwIfAborted();
      if(studio&&data?.error)throw data;
      if(key==='work_ai'&&data?.error)throw workFailure(data);
      if(data?.error && (Number(data.error?.code)===429||Number(data.error?.status)===429||/^429\b/i.test(String(data.error?.message||data.error))))throw Error('HTTP 429 · 接口限流');
      if(!data||data.error)throw Error('所选模型没有完成请求');
      status?.('解析结果');
      const quote=costOf(data).usd,u=data.usage;
      const estimate=(model==='flash'||route?.direct&&route.ds)&&quote==null?deepseekCost(data.model||route?.profile?.model||modelName,u,started):null;
      const usage=usageInfo(data);
      const finish=String(data.choices?.[0]?.finish_reason||data.stop_reason||data.candidates?.[0]?.finishReason||'');
      const first=data.choices?.[0],calls=atlas||plainJson?atlasCalls(data):first?.message?.tool_calls;
      const reply=first?.message?.content??first?.text??data.content??data.results?.[0]?.text;
      const readable=atlas||plainJson?atlasText(data):'';
      const structured=/^(?:[\[{\x60]|<function[=:]|<tool_call>|<call>)/.test(readable);
      costKnown=true;billed?.(quote??estimate??null,estimate!=null);atlas?.charge(quote??estimate??null);
      if(atlas&&route)atlas.record?.({request:status?.request,group:status?.group,stage,model:label,route:route.info,ms:Date.now()-startedAt,
        format:calls?.length?'工具参数':structured?'结构化文字':readable?'普通文字':'未识别到内容',
        chars:JSON.stringify(payload).length,limit:output,finish:/^[a-z_]{1,32}$/i.test(finish)?finish:'未报告',
        estimated:estimate!=null,usd:quote??estimate??undefined,off:route.effort==='off',...usage});
      request?.({model:plainJson||studio||key==='work_ai'?label:data.model||label,input:plainJson?usage.input:u?.prompt_tokens,
        output:plainJson?usage.out:u?.completion_tokens,cached:plainJson?usage.cached:u?.prompt_cache_hit_tokens,
        usd:quote??estimate??undefined,estimated:estimate!=null});
      verify();
      if(studio){
        const value=studioReply(data,studio,studioTools,!!initialStudio?.enhanced);
        done?.('ok');return value;
      }
      if(key==='work_ai'){
        const result=workReply(data,native,mode==='read');
        const value=result.calls?toolResult(result.calls):result.text;
        if(result.calls)rec?.add('work_tools','ok','收到 '+result.calls.length+' 个工具请求');
        done?.('ok');return value;
      }
      if(plainJson){
        const tag=aliasReview?'重名整理':'剧情核对';
        if(/max_tokens|^length$/i.test(finish))throw Error(tag+'答复被截断');
        if(calls?.length||/^(?:tool_calls|function_call|tool_use)$/i.test(finish))throw Error(tag+'不接受工具调用');
        if(!readable)throw Error(tag+'没有收到文字');
        done?.('ok');return readable;
      }
      if(first?.finish_reason==='length'||atlas&&/max_tokens|^length$/i.test(first?.finish_reason||data.stop_reason||data.candidates?.[0]?.finishReason||''))throw Error('模型答复被截断'+(atlas?' · '+(usage.reasoning?'推理 '+usage.reasoning+'，答复 '+(usage.visible??'未知')+' · ':'')+(output?'指定上限 '+output:'连接或模型默认上限'):'，请缩小本批范围'));
      if(atlas){
        let result:string;
        if(calls?.length){
          if(!channel.tools)throw Error('当前模式未启用原生工具');
          result=submitResult(stage,calls);
        }else if(structured)result=decodeAtlasText(readable,stage,channel.tools);
        else if(readable)throw Error('只收到普通文字，缺少逐段编号和结构化结果，未自动判为通过。请检查该步骤的预设或工具设置。');
        else if(finish==='tool_calls')throw Error('模型标记了工具调用，但没有返回参数或可读的 JSON。请检查连接的工具设置。');
        else throw Error('模型没有返回可读取的文字或工具参数');
        status?.('验证结果');
        done?.('ok');return result;
      }
      if(calls?.length)throw Error('当前模式未启用原生工具');
      if(first?.finish_reason==='tool_calls')throw Error('模型请求了工具，但返回中缺少调用参数。');
      const text=typeof data==='string'?data:reply??c.extractMessageFromData?.(data,c.mainApi);
      if(typeof text!=='string'||!text.trim())throw Error('模型没有返回有效文字');
      done?.('ok');return text;
    }catch(e){
      if(!costKnown)atlas?.charge(null);
      if(studio){
        const failure=timer.signal.aborted?new WorkPaused('请求已取消或超时，结果未知。'):
          e instanceof WorkPaused?e:e instanceof WorkshopIssue&&/已变/.test(e.message)?new WorkPaused('连接配置已变，结果未知。'):
          costKnown&&e instanceof Error?e:studioFailure(e,studio,studioTools,billed);
        if(failure instanceof RetryStudioText)useText=true;
        request?.({error:failure.message});done?.('failed',failure.message);throw failure;
      }
      if(key==='work_ai'){
        const issue=timer.signal.aborted?new WorkshopIssue(signal.aborted||stop?.aborted?'stopped':'timeout'):workFailure(e);
        request?.({error:issue.message});done?.('failed',issue.message);throw issue;
      }
      const reason=clean(String((e as Error)?.message||'模型请求失败'));
      // Providers may quote arbitrary chat excerpts in an error. Keep those
      // out of the alignment history and the diagnostic report.
      const error=timer.signal.aborted?'请求取消或超时':alignment?
        (/^(?:剧情核对答复被截断|剧情核对不接受工具调用|剧情核对没有收到文字|HTTP \d{3})$/.test(reason)?reason:'剧情核对请求失败，请检查模型连接。'):
        native?reason.replace(/[。！]+$/,'')+'。可切换到「兼容工具」后重试。':reason;
      request?.({error});done?.('failed',error);throw Error(error);
    }finally{clearTimeout(clock);signal.removeEventListener('abort',cancel);stop?.removeEventListener('abort',cancel);}
  };
}
