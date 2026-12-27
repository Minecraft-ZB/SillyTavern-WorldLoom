import {extractProtocolCalls,extractVisibleText,parseResponsePayload,stripInlineThinking} from './protocol-unpack';
import {isObjectObjectCorrupted,TOOL_SUBMIT_NAMES,type PilotTask} from './task-tool-channel';
import {costOf} from './inference-cost';
import {modelIssue} from './model-issues';

const malformed=()=>Error('工具结果格式不符，请检查模型和后台预设。已停止重发。');
const record=(v:unknown):v is Record<string,any>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const text=(v:unknown)=>typeof v==='string'?v:'';
// Require the unsupported parameter itself to be tools. "Unsupported temperature;
// tools enabled" must never authorize another request.
function rejectsTools(err:Record<string,any>,message:string){
  const param=text(err.param).trim().toLowerCase();
  const name=/^(?:tools?|tool_choice|function_call(?:ing)?|functions)$/;
  const s=message.replace(/['"`:]/g,' ').replace(/\s+/g,' ').toLowerCase();
  if(param)return name.test(param)&&/unsupported|not (?:supported|allowed|available|implemented|enabled|permitted)|unrecognized|unknown (?:parameter|field)|不支持|未启用/.test(s+' '+text(err.code));
  return /\b(?:does not support|unsupported|unrecognized|unknown|not support) (?:the )?(?:(?:parameter|field|argument) )?(?:tools?|tool_choice|function_call(?:ing)?|functions)\b/.test(s)
    || /\b(?:tools?|tool_choice|function_call(?:ing)?|functions)(?: (?:parameter|field|argument))? (?:is |are )?(?:unsupported|disabled|not (?:supported|allowed|available|implemented|enabled|permitted))\b/.test(s)
    || /(?:不支持|未启用)\s*(?:tools?|tool_choice|function_call(?:ing)?|functions)\b|\b(?:tools?|tool_choice|function_call(?:ing)?|functions)\s*(?:参数)?\s*(?:不支持|未启用)/.test(s);
}

// Luker can throw a short Error and retain the provider's original reply
// in cause. Look at the complete envelope before authorizing another call.
// Cycles or excessive nesting must not bypass the no-retry policy.
function failureParts(value:unknown){
  const list:Record<string,any>[]=[];
  const path=new Set<unknown>(), seen=new Set<unknown>();
  let incomplete=false;
  function visit(part:unknown){
    if(!record(part)){
      if(Array.isArray(part)||(part!==value&&typeof part==='string'&&/^\s*[\[{]/.test(part)))incomplete=true;
      return;
    }
    // A host may point both error and cause to the same provider error.
    // Only recursion back into the current path indicates a cycle.
    if(path.has(part)){incomplete=true;return;}
    if(seen.has(part))return;
    if(seen.size>=16){incomplete=true;return;}
    seen.add(part);path.add(part);list.push(part);
    for(const child of [part.error,part.cause,part.response,part.data])visit(child);
    path.delete(part);
  }
  visit(value);
  return {list,incomplete};
}
const responseFields=['usage','usageMetadata','usage_metadata','cost','cost_usd','total_cost','prompt_tokens',
  'completion_tokens','input_tokens','output_tokens','choices','output','output_text','candidates','content',
  'tool_calls','function_call','refusal','finish_reason','stop_reason'];

// Accept only an explicit transport rejection. Never infer permission from a bad answer.
export function pilotFailure(raw:unknown,httpStatus?:number){
  const {list,incomplete}=failureParts(raw);
  const msg=[text(raw),...list.flatMap(x=>[text(x.error),text(x.message)])].join(' ');
  const explicit=[httpStatus,...list.flatMap(x=>[x.status,x.code])];
  const statuses=[...explicit,...(msg.match(/\b[45]\d\d\b/g)??[])]
    .map(Number).filter(n=>Number.isInteger(n)&&n>=400&&n<600);
  const status=statuses[0];
  const trusted=explicit.some(n=>Number(n)===status)
    || /(?:\bHTTP(?:\s+status)?\s*[:=]?\s*|^\s*)(?:400|422)\b/i.test(msg);
  const reportedUsd=list.map(x=>costOf(x).usd).find(v=>v!=null&&v>=0)??null;
  const receipt=list.some(x=>responseFields.some(k=>x[k]!=null)||x.unlid?.cost_usd!=null);
  const hadResponse=receipt||/["']?(?:usage(?:Metadata)?|cost|choices|output|candidates|content|tool_calls)["']?\s*:|已计费/i.test(msg);
  const params=list.filter(x=>text(x.param).trim());
  const reject=trusted&&(httpStatus===undefined||httpStatus===status)&&(status===400||status===422)&&statuses.every(n=>n===status)
    &&list.every(x=>x.status==null||Number(x.status)===status)
    &&!incomplete&&!hadResponse&&(params.length?params.every(p=>rejectsTools(p,msg)):rejectsTools({},msg))&&
    !/abort|timed? ?out|timeout|disconnect|socket|network|ECONN|limit|quota|content.filter|refus|超时|中断|取消|限流/i.test(msg+' '+list.map(x=>text(x.code)).join(' '));
  const prefix=Number.isInteger(status)&&status>=400&&status<600?'HTTP '+status+' · ':'';
  const issue=modelIssue(prefix+msg);
  return {reject,hadResponse,incomplete,reportedUsd,error:Error(prefix+(issue?.title||'模型请求失败，回执不明')+'。已停止重发。')};
}

export function replyStop(payload:any){
  const finish=String(payload?.choices?.[0]?.finish_reason||payload?.stop_reason||payload?.candidates?.[0]?.finishReason||payload?.incomplete_details?.reason||'');
  if(/^(?:length|max_tokens|max_output_tokens|model_context_window_exceeded)$/i.test(finish))return '模型回复被截断';
  if(payload?.choices?.[0]?.message?.refusal||payload?.promptFeedback?.blockReason||
    /^(?:safety|blocked|content_filter|refusal|recitation|blocklist|prohibited_content)$/i.test(finish))return '模型拒绝回答';
}

export function decodePilot(raw:unknown,task:PilotTask):string{
  let data:any=raw;
  if(typeof raw==='string'&&/^\s*(?:data:|event:|\{)/.test(raw)){
    const parsed=parseResponsePayload(raw,'');
    if(parsed&&(parsed.choices||parsed.candidates||parsed.output||parsed.error||Array.isArray(parsed.content)))data=parsed;
  }
  if(data?.choices?.length>1||data?.candidates?.length>1)throw malformed();
  const stop=replyStop(data);
  if(stop)throw Error(stop+'，可能已计费。已停止重发。');
  if(data?.error)throw pilotFailure(data).error;
  const calls=extractProtocolCalls(data);
  let value:string;
  if(calls.length){
    if(calls.length!==1||calls[0].name!==TOOL_SUBMIT_NAMES[task])throw malformed();
    let args=calls[0].rawArguments;
    if(typeof args==='string'){
      try{args=JSON.parse(args);}catch{throw malformed();}
    }
    if(!record(args)||Object.keys(args).length!==1||typeof args.content!=='string')throw malformed();
    value=args.content;
  }else{
    value=typeof data==='string'?data:extractVisibleText(data);
  }
  const clean=stripInlineThinking(value).text.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i,'$1').trim();
  if(!clean)throw Error('模型返回空白或只有思考内容，可能已计费。已停止重发。');
  if(isObjectObjectCorrupted(clean)||/<(?:tool_call|function_call)\b/i.test(clean))throw malformed();
  if(!clean.startsWith('{')&&/^(?:I (?:can(?:not|'t)|am unable)|抱歉|无法(?:帮助|处理)|不能提供)/i.test(clean))
    throw Error('模型拒绝回答，已停止重发。');
  // Never feed an unrelated function envelope to a permissive JSON extractor.
  if(!clean.startsWith('{'))throw malformed();
  try{JSON.parse(clean);}catch{
    if(!clean.endsWith('}'))throw Error('结构化回复损坏，可能被截断。已停止重发。');
    throw malformed();
  }
  return clean; // Normal task schema and business checks still run in the core.
}
