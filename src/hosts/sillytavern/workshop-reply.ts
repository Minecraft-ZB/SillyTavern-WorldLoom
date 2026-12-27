import {extractProtocolCalls,stripInlineThinking} from './protocol-unpack';
import {pilotFailure,replyStop} from './task-pilot';

// Only fixed messages from this table are safe to display in blind play.
// Provider errors and JSON parser messages can contain excerpts of the prompt.
const notices={
  stale:'提问期间连接、预设或模式已变。旧答复已丢弃，请核对用量后重新提问。',
  retry:'酒馆尝试重发，已在发出前拦住。首次请求可能计费，请先核对用量。',
  network:'连接中断或回执不明。工作台已停止，请先核对用量。',
  limit:'请求太频繁或额度不足。请先核对用量，稍后再试。',
  auth:'连接验证失败，请检查所选连接的权限。',
  timeout:'等待回复超时，已停止。先核对用量，再决定是否重试。',
  stopped:'查询已中止。已发出的请求仍可能计费。',
  unsupported:'模型不支持本次工具或参数。请先核对用量，再选择兼容工具。',
  unsolicited:'收到了未授权的工具请求。请检查所选工具模式和预设。',
  mixed:'收到多份答复，或同时收到文字和工具操作。为避免误用，已停止。',
  truncated:'模型回复被截断。请检查输出长度，或缩小查询范围。',
  refusal:'模型拒绝回答，未生成提案。',
  text:'模型未按约定返回有效文字。请检查预设和工具模式。',
  empty:'没有收到有效答复。请先核对模型用量和输出长度。',
  invalid:'工具参数或答复格式不符。请检查预设，或改用兼容工具。',
  lookup:'查阅请求不合规。每轮最多搜索 3 次、读取 4 项，请缩小范围。',
  repeated:'模型重复查阅相同资料，已停止本次查询。请缩小范围或直接选中资料。',
  ceiling:'已达到单次查询上限。请指定具体的人物、楼层或资料后继续。',
  forbidden:'已拦截未授权的工具。工作台仅支持查找、读取和单独提交修改提案。',
  combined:'模型同时请求查阅和结束查询，已停止，未生成提案。',
  readonly:'当前为只读模式，已拦截修改提案。',
};
export class WorkshopIssue extends Error {
  constructor(kind:keyof typeof notices){super(notices[kind]);}
}
export function workFailure(e:unknown) {
  if(e instanceof WorkshopIssue)return e;
  const message=e instanceof Error?e.message:'';
  if(/已阻止宿主重复发送/.test(message))return new WorkshopIssue('retry');
  if(/未授权的工具/.test(message))return new WorkshopIssue('unsolicited');
  const {error,reject}=pilotFailure(e);
  const safe=error.message;
  return new WorkshopIssue(reject?'unsupported':/429|频繁/.test(safe)?'limit':
    /401|403|验证失败/.test(safe)?'auth':/超时/.test(safe)?'timeout':'network');
}

const record=(x:unknown):x is Record<string,any>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const only=(x:object,keys:string[])=>Object.keys(x).every(k=>keys.includes(k));
function lookups(rows:unknown,key:'id'|'q',field:'group'|'field',max:number){
  if(rows===undefined)return;
  if(!Array.isArray(rows)||rows.length>max||rows.some(r=>!record(r)||!only(r,[key,field,'start'])||
    typeof r[key]!=='string'||(key==='id'&&!r[key].trim())||
    (field in r&&typeof r[field]!=='string')||('start' in r&&(!Number.isSafeInteger(r.start)||r.start<0)))){
    throw new WorkshopIssue('lookup');
  }
}
// Empty q is the documented browse operation. A missing q is not.
export function checkWorkShape(obj:unknown){
  if(!record(obj)||!only(obj,['search','read','answer','edits']))throw new WorkshopIssue('invalid');
  lookups(obj.search,'q','group',3);
  lookups(obj.read,'id','field',4);
  if((obj.read?.length||obj.search?.length)&&(obj.answer!=null||obj.edits?.length)){
    throw new WorkshopIssue('combined');
  }
}

/** Decode one channel only. Resulting lookups and proposals still pass through
 * consult's read history, field permissions and local validation. */
export function singleReply(data:any){
  const first=data?.choices?.[0],msg=first?.message,parts=data?.candidates?.[0]?.content?.parts;
  const stop=replyStop(data);
  if(data?.status==='failed'||data?.status==='cancelled')throw new WorkshopIssue('network');
  if(stop||data?.status==='incomplete')throw new WorkshopIssue(stop==='模型拒绝回答'?'refusal':'truncated');
  const bad=()=>new WorkshopIssue('mixed');
  if(data?.choices?.length>1||data?.candidates?.length>1||data?.results?.length>1)throw bad();
  const texts=new Set<string>(),counts:number[]=[];
  const count=(n:number)=>{if(n)counts.push(n);};
  function visible(value:unknown){
    if(typeof value!=='string')return;
    const text=stripInlineThinking(value).text.trim();
    if(text)texts.add(text);
  }
  function content(value:unknown){
    if(!Array.isArray(value))return visible(value);
    if(value.some(b=>b?.type==='refusal'))throw new WorkshopIssue('refusal');
    count(value.filter(b=>b?.type==='tool_use'||b?.type==='tool_call'||b?.type==='function_call'||b?.functionCall!=null).length);
    visible(value.filter(b=>!b?.thought&&(!b?.type||b.type==='text'||b.type==='output_text')&&typeof b?.text==='string')
      .map(b=>b.text).join(''));
  }
  for(const envelope of [data,data?.message,msg]){
    if(envelope?.tool_calls!=null){
      if(!Array.isArray(envelope.tool_calls)||envelope.tool_calls.some((c:any)=>c?.type!=null&&c.type!=='function'))throw new WorkshopIssue('invalid');
      count(envelope.tool_calls.length);
    }
    if(envelope?.function_call!=null)count(1);
    content(envelope?.content);
  }
  visible(data);visible(first?.text);visible(data?.results?.[0]?.text);visible(data?.output_text);
  content(parts);
  if(Array.isArray(data?.output)){
    count(data.output.filter((v:any)=>v?.type==='function_call'||v?.type==='custom_tool_call').length);
    for(const v of data.output)if(v?.type==='message')content(v.content);
  }
  if(counts.length>1||texts.size>1||counts.length&&texts.size)throw bad();
  const calls=extractProtocolCalls(data);
  if(calls.length!==(counts[0]??0))throw new WorkshopIssue('invalid');
  if(calls.length)return {calls:calls.map(c=>({function:{name:c.name,arguments:c.rawArguments}}))};
  if([first?.finish_reason,data?.stop_reason,data?.candidates?.[0]?.finishReason].some(v=>/^(tool_calls|function_call|tool_use)$/i.test(v))){
    throw new WorkshopIssue('invalid');
  }
  const text=[...texts][0];
  return {text};
}

export function workReply(data:any,native:boolean,readOnly:boolean){
  const {calls,text}=singleReply(data);
  if(calls){
    if(!native)throw new WorkshopIssue('unsolicited');
    return {calls};
  }
  if(!text)throw new WorkshopIssue('empty');
  const plain=text.replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i,'$1').trim();
  if(!plain.startsWith('{'))throw new WorkshopIssue('text');
  let result;
  try{result=JSON.parse(plain);}catch{throw new WorkshopIssue('invalid');}
  checkWorkShape(result);
  if(readOnly&&Array.isArray(result?.edits)&&result.edits.length)throw new WorkshopIssue('readonly');
  return {text:plain};
}
