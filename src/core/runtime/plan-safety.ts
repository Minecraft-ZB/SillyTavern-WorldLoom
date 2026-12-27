// Planning is advisory. Only the replayed branch can say what has happened.
// Derive the checks from that branch so switching variants also withdraws its evidence.
import type { Fact, FactValue, Id } from '../domain/types';
import type { WorldIndex } from '../domain/world-query';
import { factAt, type OccurrenceEntry, type WorldState } from '../domain/reducer';
import { valuesEqual, normalizeName } from '../domain/pack';
import { toTick } from '../domain/time';
import { engagementView } from './integration';
import { memoryCategory, resolvedPromise } from './actor-memory';
import type { PlanOutput, PlanScope } from './planner';
import type { PlanRevision, PlanStep } from './types';

type Step = PlanOutput['steps'][number];
const rollback = /(?:强行|强制|恢复|回归|还原|拉回|照搬)[^，,。！？\n]{0,8}?(?:原著|原剧情|原作|原定死法)|(?:抹去|推翻|无视|忽略|当作没有|撤销)[^，,。！？\n]{0,12}?(?:约定|承诺|救援|获救|本局|已发生|玩家选择)|(?:从未|根本没)[^，,。！？\n]{0,8}?(?:约好|答应|获救|救下)|\b(?:as if .{0,48}never happened|restore (?:the )?(?:original|canon) (?:plot|timeline)|(?:erase|undo|ignore|retcon) .{0,24}(?:promise|agreement|rescue|player choice))\b/giu;
const forcedChoice=/(?:玩家|主角|你)(?:被迫|必须|自动|已经|当场|无条件)(?:接受|同意|答应|加入|签约|决定|放弃|背叛)|\b(?:force|make|compel) (?:the )?player (?:to )?(?:accept|agree|join|abandon|choose|consent)\b/giu;
const speculative=/(?:若是|如果|可能|也许|据说|传闻|未确认|尚未|听说|打算|提议|[?？]|\b(?:if|maybe|might|rumou?r|unconfirmed|allegedly)\b)/iu;
const closed=/(?:取消|撤销|已兑现|已完成|作废|爽约|改约|失约|谢绝|不再履行|cancelled|canceled|fulfilled|superseded)/iu;
const actorKey=(s:string)=>s.trim().toLowerCase();
const factKey=(x:Pick<Fact,'entity_id'|'predicate'>)=>JSON.stringify([x.entity_id,x.predicate]);
const open=(s:PlanStep)=>s.status==='proposed'||s.status==='ready';

// Check each assertion, including a later positive one after a negated warning.
// A prohibition in the rationale is not an instruction to perform the act.
const negated=/(?:禁止|不得|不能|不要|避免|并非|绝非|不是|并不算|不代表|不等于|不允许|不应|不再|(?<!不)(?<!不得)不|没有|未曾|\b(?:never|not|avoid))\s*(?:(?:一次|一场|在[^，。；！？,\s]{1,12})|an? )?\s*$/iu;
function asserts(text:string, pattern:RegExp) {
  for(const hit of text.matchAll(pattern)){
    if(!negated.test(text.slice(Math.max(0,hit.index-24),hit.index)))return true;
  }
  return false;
}
const coincidental=/(?:偶遇|(?:恰好|刚好)顺路|碰巧路过|偶然(?:碰见|相遇)|by chance|accidental encounter)/giu;
const deniesMeeting=/没有约定|从未约好/giu;
function claimsChance(text:string){
  if(asserts(text,deniesMeeting))return true;
  if(!asserts(text,coincidental))return false;
  // Keep an explicitly separate chance encounter when the same step still
  // schedules the promised meeting for a different time.
  const parts=text.split(/[，,。；;！!?\n]/u);
  const day=(s:string)=>s.match(/今天|今日|今早|今晚|明天|明日|明早|明晚|后天/u)?.[0].charAt(0);
  const kept=new Set(parts.filter(s=>/(?:按约|如约|依约|照约)/u.test(s)&&meeting.test(s)
    &&!asserts(s,coincidental)&&!/(?:未|没能|不再)(?:按约|如约|依约|照约)/u.test(s)).map(day).filter(Boolean));
  return parts.some(s=>asserts(s,coincidental)&&(!day(s)||!kept.size||kept.has(day(s))));
}
const meeting=/(?:会合|汇合|会面|见面|见个面|相见|再见|碰头|碰面|接应|接头|接送|同行|等候|赴约|集合|相聚|相会|一起去|一同|来接|接人|约见|相约|约在|\b(?:meet(?:ing)?|rendezvous|pick up|accompany|reunite)\b)/iu;
const stepText=(s:{action:string;prerequisites?:string[]})=>[s.action,...(s.prerequisites||[])].join(' ');
function agreementHistory(index:WorldIndex,tick:number) {
  const commitments=[];
  const pending=new Map<Id,OccurrenceEntry>();
  const settled=new Set<Id>();
  for(const o of index.state.occurrences.values()){
    if(o.unverified||o.undated||o.inProgressOf||o.time.hi>tick||o.origin==='bootstrap'||o.anonymous)continue;
    const rec=index.state.recordById.get(o.recordId);
    if(rec&&['attempt','hypothetical','dream'].includes(rec.evidenceKind))continue;
    const text=`${o.title} ${o.account}`;
    if(speculative.test(text))continue;
    const resolves=resolvedPromise(index,o,old=>memoryCategory(old.title+' '+old.account)==='promise');
    if(resolves)settled.add(resolves);
    const update=!!resolves||closed.test(text);
    if(!resolves&&memoryCategory(text)!=='promise'&&!(update&&/(?:约定|约好|承诺|promise|agreement)/iu.test(text)))continue;
    if(!update)pending.set(o.occurrenceId,o);
    commitments.push({id:o.occurrenceId,tick:o.time.lo,actors:o.actors,affected:o.affected,
      record:text.slice(0,360),visibility:o.visibility,update,...(resolves?{resolves}:{})});
  }
  for(const id of settled)pending.delete(id);
  // Bound the model context, never the local check. Keep references only
  // for this replay, so a swipe or a rollback also retracts any resolution.
  return {recent:commitments.slice(-20),pending};
}

export function planContinuity(index:WorldIndex, tick:number, includeHistory=true) {
  const {state,pack}=index;
  const changed=new Map<string,Fact>();
  const settled=[...state.dispositions].map(([id,d])=>{
    if (d.disposition!=='occurred') for (const expected of pack.events.get(id)?.outcomes || []) {
      const f=factAt(state,expected.entity_id,expected.predicate,{tick});
      if(f.known && !valuesEqual(f.value!,expected.value))
        changed.set(factKey(expected),{entity_id:expected.entity_id,predicate:expected.predicate,value:f.value!});
    }
    return {id,disposition:d.disposition,tick:d.tick};
  });
  const agreements=includeHistory?agreementHistory(index,tick):undefined;
  const latest=new Map<string,typeof state.engagements[number]>();
  for(const e of state.engagements)if(e.tick<=tick)latest.set(JSON.stringify([e.scopeKind,e.scopeRef]),e);
  const decisions=[...latest.values()].filter(e=>e.until==null||e.until>tick)
    .map(e=>({kind:e.scopeKind,id:e.scopeRef,choice:e.stance,quote:e.quote.slice(0,220),until:e.until}));
  return {
    changed,pending:agreements?.pending,
    input:{settled:settled.slice(-80),changed_facts:[...changed.values()].slice(-50),commitments:agreements?.recent??[],
      decisions:decisions.slice(-30),completed_steps:[...state.enactedSteps.keys()].slice(-60)},
  };
}

export function brokenAssumption(plan:Pick<PlanRevision,'assumptions'>,index:WorldIndex,clock:number) {
  return plan.assumptions.some(({fact:f})=>{
    if(!f)return false;
    if(!index.entityExists(f.entity_id)||!index.pack.predicates.has(f.predicate))return true;
    const a=factAt(index.state,f.entity_id,f.predicate,{tick:clock});
    return a.known && !valuesEqual(a.value!,f.value);
  });
}

// Do not turn an alternative outcome into a plan to reverse the player's action.
// Ordinary future changes of location, inventory, alliances etc. remain possible.
const mutableState = new Set(['location','holds','holder','inventory','equipment','affiliation','member_of','members']);
export function mutablePredicate(id:string){ return mutableState.has(id); }
export function reverses(f:Fact,index:WorldIndex,tick:number,changed:Map<string,Fact>) {
  if(mutablePredicate(f.predicate))return false;
  const previous=changed.get(factKey(f));
  if(previous&&!valuesEqual(previous.value,f.value))return true;
  const current=factAt(index.state,f.entity_id,f.predicate,{tick});
  if(!current.known||valuesEqual(current.value!,f.value))return false;
  const record=current.supportRecordId && index.state.recordById.get(current.supportRecordId);
  if(!record)return false;
  return (f.predicate==='alive'||f.predicate==='exists') &&
    (record.evidenceKind==='direct'||record.occurrences?.some(o=>o.origin==='player')||record.override);
}

function playerIds(index:WorldIndex,player:unknown) {
  const id=(player as {entity_id?:string}|null)?.entity_id;
  return new Set(['$player','player','{{user}}',...(id?[id,...index.mindClusterOf(id)]:[])].map(actorKey));
}

export function overridesStory(text:string) {
  return asserts(text,rollback) || asserts(text,forcedChoice);
}

function stepProblem(s:Pick<Step,'serves_anchor'|'action'|'actors'|'targets'|'knowers'|'prerequisites'> & {intended_effects:Fact[]},
  index:WorldIndex,tick:number,players:Set<string>,continuity:ReturnType<typeof planContinuity>) {
  const text=stepText(s);
  if(!s.action.trim()||overridesStory(text))return 'rewrites an existing fact, commitment or player choice';
  if(s.actors.some(a=>players.has(actorKey(a))))return 'chooses for the player';
  if(/(?:邀请|劝.{0,6}加入|拉拢|重提委托|招募|\b(?:invite|recruit|persuade)\b)/iu.test(text)
    && engagementView(index.state,index.pack).blockedBy({eventId:s.serves_anchor,actors:s.actors,job:s.action},tick))
    return 'already refused or deferred';
  if(claimsChance(text)&&continuity.pending){
    const people=new Set([...s.actors,...(s.targets||[])]);
    for(const o of continuity.pending.values()){
      if(!meeting.test(o.title+' '+o.account)&&!/没有约定|从未约好/.test(text))continue;
      if(new Set([...o.actors,...o.affected].filter(id=>people.has(id))).size>=2)
        return 'relabels a confirmed meeting as coincidental';
    }
  }
  for(const id of [...s.actors,...(s.targets||[]),...(s.knowers||[])])
    if(!index.entityExists(id)&&!players.has(actorKey(id))&&!/^new:\S/.test(id))return 'unknown participant';
  for(const id of s.actors)for(const predicate of ['alive','exists']){
    const f=factAt(index.state,id,predicate,{tick});
    if(f.known&&f.value===false&&f.endsAt==null)return 'actor unavailable in the current branch';
  }
  const values=new Map<string,FactValue>();
  for(const e of s.intended_effects){
    if(reverses(e,index,tick,continuity.changed))return 'undoes an established outcome';
    const prev=values.get(factKey(e));
    if(prev!==undefined&&!valuesEqual(prev,e.value))return 'contradictory effects';
    values.set(factKey(e),e.value);
    const p=index.pack.predicates.get(e.predicate);
    const v=e.value;
    const validRef=(x:string)=>index.entityExists(x)||/^new:\S/.test(x);
    if(!p || (p.value_type==='boolean' && typeof v!=='boolean') ||
       (p.value_type==='number' && (typeof v!=='number'||!Number.isFinite(v))) ||
       (p.value_type==='string' && typeof v!=='string') ||
       (p.value_type==='entity_ref' && (typeof v!=='string'||!validRef(v))) ||
       (p.value_type==='entity_set' && (!Array.isArray(v)||v.some(id=>!validRef(id)))) ||
       (p.allowed_values&&!p.allowed_values.some(a=>valuesEqual(a,v))))return 'invalid intended effect';
  }
  return null;
}

// A broken global premise invalidates the whole plan. A conflicting step
// with a known anchor invalidates that route and its dependents only.
export function conflictingRoutes(plan:PlanRevision,index:WorldIndex,tick:number,player:unknown):Id[]|null {
  if(brokenAssumption(plan,index,tick))return null;
  const ids=playerIds(index,player);
  const active=plan.steps.filter(open);
  const continuity=planContinuity(index,tick,active.some(s=>claimsChance(stepText(s))));
  const conflicts=new Set<Id>();
  for(const s of active){
    if(!stepProblem(s,index,tick,ids,continuity)&&!(s.serves_anchor&&index.state.dispositions.has(s.serves_anchor)))continue;
    if(!s.serves_anchor)return null;
    conflicts.add(s.serves_anchor);
  }
  return [...conflicts];
}

export function validateFuture(out:PlanOutput,index:WorldIndex,scope:PlanScope,tick:number,player:unknown,
    continuity:ReturnType<typeof planContinuity>,trial:boolean,interests:number,prior?:PlanRevision|null) {
  const errors:string[]=[];
  const allowed=new Set(scope.detailed);
  const ids=playerIds(index,player);
  if(out.protected_anchor_ids.some(id=>!allowed.has(id)) || new Set(out.protected_anchor_ids).size!==out.protected_anchor_ids.length)
    errors.push('protected events outside the requested scope or repeated');
  if (trial && (out.steps.length>8 || scope.detailed.some(id=>!out.steps.some(s=>s.serves_anchor===id))))
    errors.push('missing route or too many steps');
  if (trial && out.steps.filter(s=>!s.serves_anchor).length>Math.min(2,interests))errors.push('unrequested optional step');
  if(!out.steps.length&&scope.detailed.length)errors.push('no valid future route');
  if(brokenAssumption(out,index,tick))errors.push('false premise');
  if([out.rationale,...out.assumptions.map(a=>a.text),out.inadequacy_note].some(s=>s&&asserts(s,rollback)))errors.push('attempted rollback');
  const byId=new Map(out.steps.map(s=>[s.step_id,s]));
  const earliest=new Map<string,number>();
  const visiting=new Set<string>();
  function start(s:Step):number{
    if(earliest.has(s.step_id))return earliest.get(s.step_id)!;
    if(visiting.has(s.step_id))return Infinity;
    visiting.add(s.step_id);
    let at=Math.max(tick,toTick(s.earliest));
    for(const id of s.depends_on||[]){
      const p=byId.get(id);
      at=Math.max(at,p?start(p):Infinity);
    }
    visiting.delete(s.step_id);
    earliest.set(s.step_id,at);
    return at;
  }
  const done=(prior?.steps||[]).filter(s=>index.state.enactedSteps.has(s.step_id));
  for(const s of out.steps){
    if((s.serves_anchor && index.state.dispositions.has(s.serves_anchor))
        || (s.prerequisites||[]).some(p=>index.state.dispositions.has(p)&&index.state.dispositions.get(p)?.disposition!=='occurred'))
      errors.push('invalid historical prerequisite');
    if(!s.step_id.trim()||s.step_id.trim()!==s.step_id||/^(order|side):/.test(s.step_id))errors.push('invalid or reserved step id');
    if (trial && s.serves_anchor) {
      const latest=index.pack.events.get(s.serves_anchor)?.when.latest;
      if (latest && toTick(s.latest)>toTick(latest))errors.push('step after the protected deadline');
    }
    if(s.serves_anchor!==null&&!allowed.has(s.serves_anchor))errors.push('settled, unrequested or superseded event');
    if(start(s)>toTick(s.latest))errors.push('impossible dependency order');
    if(done.some(o=>normalizeName(o.action)===normalizeName(s.action)&&o.serves_anchor===s.serves_anchor))errors.push('step already completed');
    const problem=stepProblem(s,index,tick,ids,continuity);
    if(problem)errors.push(problem);
  }
  return [...new Set(errors)];
}

export function revisionScope(scope:PlanScope,prior:PlanRevision|null|undefined,affected:Id[],state:WorldState,clock:number){
  const requested=new Set(affected.filter(id=>scope.detailed.includes(id)));
  if(!prior||!requested.size)return {scope,retained:[] as PlanStep[]};
  const live=prior.steps.filter(s=>open(s)&&!state.enactedSteps.has(s.step_id)&&s.latest>=clock);
  const byId=new Map(live.map(s=>[s.step_id,s]));
  // Keep a chain only when none of its unfinished predecessors needs to be replaced.
  const keep=new Set(live.filter(s=>s.serves_anchor&&scope.detailed.includes(s.serves_anchor)&&!requested.has(s.serves_anchor)));
  for(let changed=true;changed;){
    changed=false;
    for(const s of keep)if(s.depends_on.some(id=>!state.enactedSteps.has(id)&&!keep.has(byId.get(id)!))){
      for(const old of keep)if(old.serves_anchor===s.serves_anchor)keep.delete(old);
      changed=true;
    }
  }
  const retained=[...keep].map(s=>({...s,depends_on:s.depends_on.filter(id=>!state.enactedSteps.has(id))}));
  const locked=new Set(retained.map(s=>s.serves_anchor));
  return {scope:{detailed:scope.detailed.filter(id=>!locked.has(id)),register:[...scope.register,...scope.detailed.filter(id=>locked.has(id))]},retained};
}

export function mergeRoutes(plan:PlanRevision, retained:PlanStep[],state:WorldState,prior?:PlanRevision|null){
  const ids=new Set([...state.enactedSteps.keys(),...retained.map(s=>s.step_id)]);
  const reserved=new Set([...ids,...plan.steps.map(s=>s.step_id)]);
  const renamed=new Map<string,string>();
  for(const s of plan.steps){
    if(!ids.has(s.step_id)&&!prior?.steps.some(old=>old.step_id===s.step_id && old.action!==s.action))continue;
    let n=1, id:string;
    do {id=`rev-${plan.planId}-${n++}`;} while(reserved.has(id));
    reserved.add(id);
    renamed.set(s.step_id,id);
  }
  const name=(id:string)=>renamed.get(id)||id;
  for(const s of plan.steps){
    s.step_id=name(s.step_id);
    s.depends_on=s.depends_on.map(name);
  }
  plan.steps.push(...retained);
  plan.protectedAnchorIds=[...new Set([...plan.protectedAnchorIds,...retained.flatMap(s=>s.serves_anchor?[s.serves_anchor]:[])])];
  return plan;
}
