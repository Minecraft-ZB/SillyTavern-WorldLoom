import { labelForError } from '../../core';
// Safe, actionable summaries only. Do not put raw model text, provider bodies or prompt fragments here.
type Kind='refused'|'empty'|'truncated'|'format'|'parameter'|'rate'|'connection';
export type ModelIssue={kind:Kind;title:string;action:string};
const issue=(kind:Kind,title:string,action:string):ModelIssue=>({kind,title,action});
const lost='先核对服务商用量和已保存的结果，确认是否需要再发。';

export function modelIssue(detail?:string):ModelIssue|undefined{
  if(!detail)return;
  // A quoted tail of malformed JSON can contain arbitrary text, including HTTP status codes.
  const s=detail.split(/ends with:|; allowed:| \(got /i,1)[0].slice(0,1600);
  if(/cut off mid-JSON|truncated output|输出截断|答复被截断|回复被截断|(?:finish_reason|stop_reason).{0,10}(?:length|max_tokens)|^MAX_(?:OUTPUT_)?TOKENS$/i.test(s))
    return issue('truncated','回复被截断','检查最大输出长度和思考用量，或缩短本次输入。先查看是否已有可用结果。');
  if(/回复格式不符|schema violation|invalid structured output|invalid_model_json|no parseable JSON|工具结果格式|\[object Object\]|结构化回复损坏|JSON 格式|模型未返回完整 JSON|预设污染/i.test(s))
    return issue('format','回复格式不符','核对后台预设有没有改写回复。若刚开启兼容试用，可先关闭试用，再核对用量。');
  if(/超时|timeout|timed? ?out|ETIMEDOUT|\b(?:408|504)\b/i.test(s))
    return issue('connection','等待模型回复超时',lost+' 需要时再调长等待时间。');
  if(/operation cancel|cancelled|canceled|已取消|主动停止|已停止接收|中止请求/i.test(s))
    return issue('connection','请求已取消','确认是否点过停止或切换了聊天。已发出的请求仍可能计费。');
  if(/network|failed to fetch|fetch failed|socket|disconnected|ECONN|StreamStall|aborted|请求中止|网络|断开|连接中断|回执不明|结果未知|\b5\d\d\b/i.test(s))
    return issue('connection','连接中断或回执不明',lost);
  if(/\b429\b|rate[ _-]?limit|too many requests|请求太频繁或额度不足|限流|频率过高/i.test(s))
    return issue('rate','请求太频繁或额度不足','先等限流解除，检查额度和请求频率。不要连续点击重试。');
  if(/\b(?:401|403)\b|unauthenticated|invalid api key|鉴权失败/i.test(s))
    return issue('parameter','连接验证失败','检查所选连接的权限和密钥。不要把密钥发给别人。');
  if(/拒答|拒绝回答|content[_ ]?(?:filter|exists risk)|blocked by safety|model refusal/i.test(s))
    return issue('refused','模型拒绝回答','先查看拒答原因和所选模型的使用限制，再决定是否调整任务内容。');
  if(/No message generated|empty (?:response|content|reply)|没有可用的回答|空回复|返回空白|只有思考|分析结果为空|没有返回有效文字/i.test(s))
    return issue('empty','没有可用的回答','检查是否只返回了思考内容，或预设过滤了结果。先核对用量，再检查输出长度。');
  if(/参数不兼容|连接验证失败|不支持工具|预设已切换|连接配置已变|no longer exists|\b(?:400|422)\b|unsupported (?:param|tool)|tool_choice|tools? (?:is |are )?unsupported/i.test(s))
    return issue('parameter','连接或参数不兼容','核对当前模型、连接和后台预设。若服务商不支持工具，关闭对应的工具提交选项。');
}

// A stored error kind can come from an imported or older campaign. Blind
// notices never interpolate that value, a backend message or the step name.
const publicLabels:Record<string,string>={
  invalid_pack:'资料包校验失败',pack_missing:'找不到资料包',pack_outdated:'资料包需要升级',
  unresolved_start_time:'需要确认开局时间',conflicting_transcript:'聊天记录有冲突',
  provider_failure:'模型请求失败，请先核对用量',invalid_model_json:'模型答复格式有误，重试可能收费',
  stale_response:'资料或设置已变，旧答复未采用',incompatible_adapter:'当前连接不兼容',
  stale_memory:'记忆需要更新',persistence_failure:'保存未确认，请先保留正文',
  capacity:'内容超过容量',cancelled:'已停止',configuration_conflict:'设置冲突',
  busy:'仍有任务正在处理',invalid_input:'请核对输入',pending_backfill:'历史回填已暂停',
};
export function blindErrorLabel(kind:string,step?:string,en=false){
  if(kind==='narrative_validation_failure'){
    if(en)return step==='plan'?'New plan failed validation. Retrying may incur charges.':'Story check failed. Retrying may incur charges.';
    return (step==='plan'?'新计划未通过核对':'剧情核对未通过')+'，重试可能收费';
  }
  if(typeof kind!=='string'||!Object.hasOwn(publicLabels,kind))
    return en?'Check the current turn in diagnostics':'本轮已暂停，请到「运行与排错」核对';
  if(!en)return publicLabels[kind];
  return kind==='pending_backfill'?'History review paused':labelForError(kind);
}
