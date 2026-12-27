import type { WorldIndex } from '../domain/world-query';
import { EngineError } from '../domain/util';
import { toTick } from '../domain/time';
import { overridesStory } from './plan-safety';
import type { RawLivingWorldOutput, ReducedLivingWorld } from './living-world';

// The ordinary visibility filter can safely strip private or irrelevant details.
// Never partially accept a contradictory lifecycle, or consume a failed catch-up.
export function checkLivingBatch(raw: RawLivingWorldOutput, index: WorldIndex, previous: ReducedLivingWorld,
  tick:number, catchup=false) {
  const fail = (reason:string):never => {throw new EngineError('invalid_model_json',`场外动态未更新，${reason}。保留上次结果。`);};
  const existing = new Map(previous.pulses.map(p=>[p.id,p]));
  const retired = new Set([...previous.archivedPulses,...(previous.fogChronicle||[])].map(p=>p.id));
  const pending = new Set<string>();
  const readId = (id:string) => id.trim().normalize('NFKC');
  const all = new Set([...existing.keys(), ...retired].map(readId));
  if(catchup && (raw.pulses.length || raw.cross_relations?.length)) fail('人物补算包含无关的世界变化');
  for (const pulse of raw.pulses) {
    const id = pulse.id;
    const key = readId(id);
    if (!key || id!==id.trim() || id.length>64 || pending.has(key)) fail('动态编号缺失或重复');
    pending.add(key);
    const old = existing.get(id);
    const expire = pulse.op==='expire';
    if(pulse.op==='spawn'?all.has(key):!old)fail('新旧动态的编号对不上');
    if(old?.stage==='resolved'&&!expire) fail('已结束的动态不能再次推进');
    if((pulse.stage==='archived'&&!expire)||(pulse.stage==='resolved'&&pulse.op!=='resolve'&&!expire)) fail('动态阶段与操作相冲突');
    if(!expire && pulse.expires_time && toTick(pulse.expires_time)<=tick)fail('新动态已经过期');
    if([...pulse.entity_ids,...pulse.place_ids,...(pulse.org_ids||[])].some(who=>!index.entityExists(who)))fail('人物或地点不在本局');
    if([pulse.secret_truth,pulse.topic_label,pulse.public_open?.summary,pulse.circle_scoped?.summary,
      pulse.public_open?.headline,pulse.circle_scoped?.headline].some(s=>s&&overridesStory(s)))fail('动态与既定剧情相冲突');
  }
  const minds = new Set<string>();
  for(const a of raw.agendas) {
    if(!index.entityExists(a.entity_id) || (a.location_id&&!index.entityExists(a.location_id))) fail('人物安排引用了未知的角色或地点');
    const key=[...index.mindClusterOf(a.entity_id),a.entity_id].sort()[0];
    if(minds.has(key)) fail('同一人物收到重复安排');
    minds.add(key);
    if ([a.goal,a.progress,a.next_move,a.expected_beat,a.public_summary,a.private_plan].some(s=>s&&overridesStory(s)))
      fail('人物安排撤销了承诺或代替了玩家决定');
  }
}
export function checkLivingResult(raw:RawLivingWorldOutput, result:{ops:unknown[];crossRelations?:unknown[];dropped:string[]}) {
  if((raw.pulses.length+raw.agendas.length+(raw.cross_relations?.length||0)>0) &&
    !result.ops.length&&!result.crossRelations?.length&&result.dropped.length)
    throw new EngineError('invalid_model_json','场外动态没有可核实的更新，已保留上次结果。');
}
