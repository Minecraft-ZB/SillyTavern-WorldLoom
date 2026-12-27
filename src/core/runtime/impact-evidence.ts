// Local evidence belongs to a single review. A candidate match decides what to
// ask about. It is never, on its own, permission to change the plan.
import type { Condition, Fact, FactDelta, HardAnchorPolicy, Id, Occurrence } from '../domain/types';
import type { LoadedPack } from '../domain/pack';
import { valuesEqual } from '../domain/pack';
import { factAt, type WorldState, type OccurrenceEntry } from '../domain/reducer';
import { effectiveClassification, validateSemanticErosions, TERMINAL_UNAVAILABLE_RE, CONTROLLED_UNAVAILABLE_RE } from '../domain/causal-erosion';
import { isReferenceOnly } from '../domain/schedule';
import { eventBlindSpotText, safeMatchNames, type ImpactOutput } from './planner';
import type { PlanRevision } from './types';

export function verifiedImpactSource(o: Occurrence, tick: number) {
  return !o.unverified && !o.undated && o.origin !== 'bootstrap' && o.time.hi <= tick;
}

type ImpactContext = {
  pack: LoadedPack;
  state: WorldState;
  policy: HardAnchorPolicy;
  trial: boolean;
  source: 'impact' | 'backfill';
  candidates: Id[];
  offered: string[];
  byEvent?: { eventId: Id; occurrenceIds: string[] }[];
  arrived?: { sourceId: Id; exposedHardEventIds: Id[] }[];
  changes?: FactDelta[];
  deviations?: Id[];
  plan?: PlanRevision | null;
  enacted?: Set<string>;
};

const key = (d: {entity_id: Id; predicate: Id}) => JSON.stringify([d.entity_id, d.predicate]);
const distinct = (ids: string[]) => ids.every(x => x.length > 0 && x.trim() === x) && new Set(ids).size === ids.length;
const uncertain = (s:string) => /(?:可能|不确定|未确认|推测|猜测|尚不明确|猜想|未必|疑似|据传|暂不清楚|也许|或许|据说|(?<!排除)(?<!澄清)传闻|假如|假设|如果|似乎|尚未证实|[?？]|\b(?:maybe|might|possibly|possible|if|perhaps|could|uncertain|rumou?rs?(?!\s+(?:ignored|dismissed|ruled out|discarded|rejected)\b)|presumably|suspect(?:ed)?|speculat\w*|unconfirmed|hypothetical)\b)/iu.test(s);

// Follow actual causal relationships, never date order or a shared place.
// A traversal cap keeps cyclic and very large source packs bounded.
function dependencies(pack: LoadedPack, id: Id) {
  const entities = new Set<Id>(), required = new Map<string,Fact>(), upstream = new Set<Id>();
  const pending = [id];
  const visit = (condition: Condition, mandatory: boolean) => {
    if ('all' in condition) condition.all.forEach(c=>visit(c,mandatory));
    else if ('any' in condition) condition.any.forEach(c=>visit(c,false));
    else if ('not' in condition) visit(condition.not,false);
    else if ('fact' in condition && mandatory) required.set(key(condition.fact),condition.fact);
    else if ('occurred' in condition) pending.push(condition.occurred);
  };
  for (let i=0; i<pending.length && upstream.size<64; i++) {
    const current = pending[i], event = pack.events.get(current);
    if (!event || upstream.has(current) || isReferenceOnly(pack,current)) continue;
    upstream.add(current);
    if (current === id) {
      for (const actor of event.entity_ids) entities.add(actor);
      for (const actor of event.cast || []) entities.add(actor.entity_id);
    }
    visit(event.canonical_preconditions,current===id);
    for (const edge of pack.edgesTo.get(current) || [])
      if (edge.relation !== 'precedes' && edge.relation !== 'related') pending.push(edge.from);
  }
  upstream.delete(id);
  return { entities, required, upstream };
}

// Confirming a prerequisite is not evidence of its loss. An alternative
// condition or a downstream outcome is not a mandatory prerequisite either.
function changesRoute(d:FactDelta, route:ReturnType<typeof dependencies>, restoring:boolean) {
  if (d.op!=='set') return false;
  const required=route.required.get(key(d));
  if (required) return valuesEqual(required.value,d.value)===restoring;
  return route.entities.has(d.entity_id) && (d.predicate==='alive' || d.predicate==='exists') && d.value===restoring;
}

function currentChange(state: WorldState, d: FactDelta, recordId?: string) {
  if (d.op !== 'set' || (d.until && d.until !== 'lasting')) return false;
  const f = factAt(state,d.entity_id,d.predicate,{tick:state.clock.lo});
  return f.known && !f.uncertain.length && valuesEqual(f.value!,d.value)
    && (!recordId || f.supportRecordId===recordId);
}

function changedHere(state:WorldState, o:OccurrenceEntry, d:FactDelta) {
  if (d.op!=='set' || !currentChange(state,d,o.recordId)) return false;
  const prior=factAt(state,d.entity_id,d.predicate,{tick:o.time.lo,seq:o.seq-1});
  return !prior.known || !valuesEqual(prior.value!,d.value);
}

export function checkImpact(out: ImpactOutput, ctx: ImpactContext) {
  const {pack,state,source,policy,plan,trial} = ctx;
  const tick=state.clock.lo;
  const ongoing=new Set<Id>();
  for (const o of state.occurrences.values()) if (o.inProgressOf) ongoing.add(o.inProgressOf);
  const candidates=new Set(ctx.candidates.filter(id =>
    pack.events.get(id)?.classification === 'HARD' && !state.dispositions.has(id)
    && !isReferenceOnly(pack,id) && !ongoing.has(id)));
  const deps=new Map<Id,ReturnType<typeof dependencies>>();
  const route=(id:Id)=>{
    if (!deps.has(id)) deps.set(id,dependencies(pack,id));
    return deps.get(id)!;
  };
  const offered=new Set(ctx.offered);
  const rows=out.anchor_erosions ?? [];
  const unsure=out.scope==='unknown' || !out.explanation.trim() || uncertain(out.explanation) || (trial && /\bunknown\b/i.test(out.explanation));
  const rejected:{eventId:Id;reason:string}[]=[];
  const verified=validateSemanticErosions(pack,state,rows,source);
  rejected.push(...verified.rejected);
  const accepted=verified.accepted.filter(item=>{
    const id=item.eventId, refs=item.citedOccurrenceIds ?? [];
    const deny=(reason:string)=>{rejected.push({eventId:id,reason});return false;};
    const prior=state.causalErosions?.get(id);
    if (unsure || policy!=='causal' || !candidates.has(id) || (prior?.override ?? 'auto')!=='auto')
      return deny('unconfirmed assessment or protected event');
    if (!item.reason.trim() || uncertain(item.reason) || item.status==='intact' || item.status===prior?.semantic?.status)
      return deny('missing, speculative or unchanged decision');
    if (rows.filter(row=>row.event_id?.trim()===id).length!==1 ||
        !rows.some(row=>row.event_id===id && Array.isArray(row.cited_occurrence_ids) && row.cited_occurrence_ids.length===refs.length))
      return deny('duplicate or ambiguous reference');
    const scope=route(id);
    const restoring=item.status==='restored';
    const allowed=ctx.byEvent?.find(e=>e.eventId===id)?.occurrenceIds;
    for (const ref of refs) {
      const o=state.occurrences.get(ref);
      const ripple=ctx.arrived?.some(r=>r.sourceId===ref && r.exposedHardEventIds.includes(id));
      if (!o || !verifiedImpactSource(o,tick) || (!offered.has(ref) && !ripple)
          || (ctx.byEvent && !allowed?.includes(ref)) || uncertain(o.account) || uncertain(o.title))
        return deny('evidence outside this event and batch');
      if (prior?.semantic && o.seq<=prior.semantic.seq) return deny('evidence predates the current decision');
      const change=o.outcome.some(d=>changedHere(state,o,d) && changesRoute(d,scope,restoring)
        && (!restoring || prior?.semantic?.citedOccurrenceIds.some(old=>
          state.occurrences.get(old)?.outcome.some(p=>key(p)===key(d) && changesRoute(p,scope,false)))));
      const broken=!!o.packEventId && scope.upstream.has(o.packEventId)
        && state.dispositions.get(o.packEventId)?.disposition==='diverged';
      // Numerical severity, a shared actor or a model-authored explanation
      // cannot on their own remove or restore a future event.
      if (change || (!restoring && item.status==='weakened' && (broken || ripple))) continue;
      if (trial || o.outcome.some(d=>scope.required.has(key(d)) ||
        (scope.entities.has(d.entity_id) && ['alive','exists'].includes(d.predicate)))) return deny('no durable change to this route');
      // Older prose-only packs can document a decisive action without a
      // predicate. Retain their narrower, non-trial evidence path.
      const names=eventBlindSpotText(pack.events.get(id)!);
      const actors=[...o.actors,...o.affected];
      const related=actors.some(a=>scope.entities.has(a) || safeMatchNames(pack,a).some(n=>names.includes(n)));
      const decisive=restoring ? /(?:获释|越狱|恢复掌权|\b(?:jailbreak|released|escaped|reinstated)\b)/iu.test(o.account)
        : TERMINAL_UNAVAILABLE_RE.test(o.account) || CONTROLLED_UNAVAILABLE_RE.test(o.account)
          || /(?:解除武装|缴械|投降|\b(?:disarmament|disarmed|surrendered)\b)/iu.test(o.account);
      if (!related || !decisive || /(?:未曾|并未|没有|并非|不会|尚未|避免|幸免|否认|计划|险些|差点|阻止|\b(?:not|never|prevented|planned|avoided|denied|almost|attempted)\b)/iu.test(o.account)) return deny('unsupported narrative change');
    }
    return refs.length>0;
  });

  const eligible=(id:Id)=>candidates.has(id) && (state.causalErosions?.get(id)?.override ?? 'auto')==='auto'
    && effectiveClassification(pack,state,id,policy,tick)==='HARD';
  const anchors:Id[]=[];
  const result={accepted,rejected,anchors,major:false};
  if (source==='backfill' || unsure || !out.replan || out.severity==='none' || rejected.length) return result;
  if (!distinct(out.affected_anchors) || !distinct(out.affected_steps) || !distinct(out.changed.map(key))) return result;
  const changes=(ctx.changes || []).filter(d=>currentChange(state,d));
  const confirmed=new Set(changes.map(key));
  if (!out.changed.every(d=>confirmed.has(key(d)))) return result;
  const targets=new Set(out.affected_anchors);
  for (const stepId of out.affected_steps) {
    const step=plan?.steps.find(s=>s.step_id===stepId);
    if (!step || !step.serves_anchor || step.status==='enacted' || step.status==='invalidated' || ctx.enacted?.has(stepId)) return result;
    targets.add(step.serves_anchor);
  }
  const confirmedChanges=new Set<string>();
  const confirmedEvents=new Set<Id>();
  for (const ref of offered) {
    const o=state.occurrences.get(ref);
    if (!o || !verifiedImpactSource(o,tick) || uncertain(o.account) || uncertain(o.title)) continue;
    if (o.packEventId && state.dispositions.get(o.packEventId)?.disposition==='diverged') confirmedEvents.add(o.packEventId);
    for (const d of o.outcome) if (changedHere(state,o,d)) confirmedChanges.add(key(d));
  }
  const material=(id:Id)=>{
    const dep=route(id);
    return ctx.deviations?.some(d=>dep.upstream.has(d) && confirmedEvents.has(d)) ||
      changes.some(d=>out.changed.some(x=>key(x)===key(d)) &&
        (confirmedChanges.has(key(d)) && changesRoute(d,dep,false) || (!trial && d.op==='set' && d.predicate==='exists'
          && d.value===true && dep.entities.has(d.entity_id) && !dep.required.has(key(d)))));
  };
  if (![...targets].every(id=>eligible(id) && material(id))) return result;
  // A global label cannot expand a local change to every pending event.
  const pool=targets.size ? [...targets] : !trial && out.scope==='global' ? [...candidates] : [];
  anchors.push(...pool.filter(id=>eligible(id) && material(id)));
  result.major=anchors.length>0 && out.severity==='major' && targets.size>0;
  return result;
}
