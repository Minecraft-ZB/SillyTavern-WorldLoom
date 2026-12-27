// Project a GM reply for inference only. Never hash, save or publish this projection.
// A dangling opening tag is safer to treat as suggestions through EOF.
export function withoutSuggestions(text: string): string {
  const stack: string[] = [];
  const parts: string[] = [];
  let start = 0;
  for (const m of text.matchAll(/<\s*(\/?)\s*(selection|options|branches)(?=[\s/>]|$)[^>]*(?:>|$)/gi)) {
    const name = m[2].toLowerCase();
    if (!stack.length) parts.push(text.slice(start, m.index));
    if (m[1]) {
      const open = stack.lastIndexOf(name);
      if (open >= 0) stack.length = open;
    } else if (!/\/\s*>$/.test(m[0])) stack.push(name);
    start = m.index! + m[0].length;
  }
  if (!parts.length) return text;
  if (!stack.length) parts.push(text.slice(start));
  return parts.join('\n').trim();
}

// Status metadata and private reasoning cannot prove a handover.
export function narrativeEvidence(raw: string): string {
  return withoutSuggestions(raw).replace(/<(think|thinking|analysis|reasoning|script|style|story_driver|combat_driver|memory_log|wlog|status|bbi_image|updatevariable|jsonpatch|pic|extra)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, '\n');
}

// Existing draft/repair request only. Quote the selected conversation, never a hidden
// assignment, a discarded swipe, another timeline or a model-invented summary.
export function choiceContinuityNote(recent: readonly string[]): string {
  const lines = recent.flatMap(text => narrativeEvidence(text).replace(/<[^>]{1,150}>/g, ' ')
    .split(/[\r\n]+|(?<=[。！？!?])/u).map(line => line.trim()).filter(Boolean));
  const cues = lines.filter(s => /约定|说好|答应|接应|负责|同行|汇合|会合|顺路|agreed|arranged|rendezvous|escort|pick you up/i.test(s)).slice(-3);
  const travel = cues.some(s => /接应|同行|汇合|会合|顺路|rendezvous|escort|pick you up/i.test(s));
  const question = lines.filter(s => /[?？]/.test(s)).at(-1);
  if (question && !cues.includes(question)) cues.push(question);
  const last = lines.filter(s => /[\p{L}\p{N}]/u.test(s)).at(-1);
  if (last && !cues.includes(last)) cues.push(last);
  return [
    '若原格式要求给出选项，先承接本轮正文末句或问题。保留已明确的任务、约定、同行缘由与分工，只让未决定的做法分叉。' +
      (travel ? '接应不代表已同车，约好同行不能改成偶遇，确实顺路也不虚构约定。' : '') +
      '可幽默，不替玩家作决定。历史备选不算事实，以实际选择及最新变更为准。无需额外生成选项。',
    ...(cues.length ? ['近期原话供核对（仅作对话引用，提议和问句不等于已确认）' + JSON.stringify(cues.map(s => s.slice(-112)))] : []),
  ].join('\n');
}
