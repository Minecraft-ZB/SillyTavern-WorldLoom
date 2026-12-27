import {singleReply} from './workshop-reply';
import {profileSupportsNativeTools,SINGLE_CONTENT_TOOL_PARAMETERS} from './task-tool-channel';
import {auxiliaryMessages,studioEnabled,auxiliaryPreset,presetIdentity} from './auxiliary-preset';
import {pilotFailure} from './task-pilot';
import {RetryStudioText,WorkPaused} from './work-policy';

const tools={studio_ai:'submit_studio_batch',studio_time:'submit_studio_time'} as const;
type Stage=keyof typeof tools;
export function studioStage(key:string):key is Stage{
  return key==='studio_ai'||key==='studio_time';
}
export function studioInfo(c:any,model:string){
  const s=c?.extensionSettings?.canonEngine;
  const enhanced=studioEnabled(s);
  const native=enhanced&&(model==='flash'||(model==='story'?profileSupportsNativeTools(c,''):
    model.startsWith('profile:')&&profileSupportsNativeTools(c,model.slice(8))));
  const preset=auxiliaryPreset(s,'Studio');
  return {enhanced,native,prefix:preset?.text.length??0,
    tag:JSON.stringify([enhanced,native,presetIdentity(s,'Studio')])};
}

export function studioPayload(c:any,stage:Stage,source:{role:string;content:string}[],native:boolean){
  const messages=auxiliaryMessages(c?.extensionSettings?.canonEngine,'Studio',source);
  if(!native)return {messages};
  const name=tools[stage];
  const tool={type:'function' as const,function:{name,
    description:'Submit only the requested '+(stage==='studio_ai'?'book draft batch':'time review')+' as one JSON object string in content.',
    parameters:{...SINGLE_CONTENT_TOOL_PARAMETERS,additionalProperties:false}}};
  const system=messages.find(m=>m.role==='system');
  if(!system)throw Error('书稿整理缺少任务说明，未发送。');
  system.content+='\n如使用工具，请仅调用一次 '+name+'。把要求的完整 JSON 对象作为字符串写入 content，不要附加文字。';
  return {messages,tool};
}

export function studioReply(data:any,stage:Stage,native:boolean,enhanced:boolean):string{
  const {calls,text}=singleReply(data);
  const invalid=()=>Error('书稿回复格式不符，未采纳。请检查工具模式或预设。');
  let value=text;
  if(calls){
    if(!native||calls.length!==1||calls[0].function.name!==tools[stage])throw invalid();
    let args=calls[0].function.arguments;
    if(typeof args==='string'){
      try{args=JSON.parse(args);}catch{throw invalid();}
    }
    if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).length!==1||
       !('content' in args)||typeof args.content!=='string')throw invalid();
    value=args.content;
  }
  if(!value?.trim())throw Error('模型没有返回有效文字，回执不明。');
  // Keep existing bounded repair of legacy text replies. No automatic format
  // repair for an enhanced request that already returned an answer.
  if(!enhanced)return value;
  const clean=value.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i,'$1').trim();
  if(!clean.startsWith('{'))throw invalid();
  let parsed;
  try{parsed=JSON.parse(clean);}catch{throw invalid();}
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)||'tool_calls' in parsed||'function_call' in parsed)throw invalid();
  return clean;
}

// No second dispatch here. Only the caller's existing *counted* retry loop
// can use the rejection. Time review has exactly one authorized request.
export function studioFailure(e:unknown,stage:Stage,native:boolean,billed?:(usd:number|null,estimated:boolean)=>void){
  const {error,reject,hadResponse,incomplete,reportedUsd}=pilotFailure(e);
  if(hadResponse){
    if(reportedUsd!=null)billed?.(reportedUsd,false);
    return new WorkPaused('回执中有答复或用量，已停止，请核对结果和费用。');
  }
  if(incomplete)return new WorkPaused('回执不明，未重发。请核对服务商记录和费用。');
  if(native&&reject){
    if(stage==='studio_ai')return new RetryStudioText('当前模型明确不支持工具，后续使用文字，计入已确认上限。');
    return Error('时间检修不支持此工具。未重发，请取消书稿工具试用后再决定是否重新检修。');
  }
  if(/已阻止宿主重复发送/.test(String((e as Error)?.message)))return Error('回执不明，已阻止宿主重发，请先核对用量。');
  return error;
}
