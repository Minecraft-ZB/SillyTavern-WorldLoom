import { normalizeName, type LoadedPack } from '../domain/pack';
import { buildBootstrap, isDue, type ScheduledPack } from '../domain/schedule';
import { parseOriginLabel } from '../domain/time';
import type { RuntimeEntity } from '../domain/types';
import type { CampaignData } from './types';
import type { ReplayResult } from './replay';
import { buildCanonicalEntityMap } from './canonical-entities';

// Reference material remains searchable. Automatic adjudication must not see it as
// an overdue objective on the very next turn, on reload, or after switching saves.
export function withReferenceOnly(pack: LoadedPack, ids?: readonly string[]): ScheduledPack {
  if (!Array.isArray(ids) || !ids.length) return pack;
  const referenceOnly = new Set(ids.filter(id=>pack.events.has(id)));
  return {...pack, referenceOnly, hardEvents:pack.hardEvents.filter(id=>!referenceOnly.has(id))};
}

export function earlierReferences(c: CampaignData, next: LoadedPack, now: number, old?: LoadedPack): string[] {
  const settled = new Set(c.ledgerRecords.map(r=>r.packEventId).filter(Boolean));
  const sameWork = (old?.pack.pack_id ?? c.packRef?.packId ?? c.packSnapshot?.pack_id)===next.pack.pack_id;
  const previous = new Set(sameWork && Array.isArray(c.referenceOnlyEventIds) ? c.referenceOnlyEventIds : []);
  const previousTimes = new Map(old?.timeIndex.map(t=>[t.id,t]));
  const cutoff = Math.max(c.binding.startTick, now);
  return next.timeIndex.filter(t=>{
    if (settled.has(t.id)) return false;
    if (!isDue(t,cutoff)) return false;
    if (previous.has(t.id)) return true;
    const prior = previousTimes.get(t.id);
    // Leave earlier unresolved deadlines for the *same* event in place.
    return !prior || !sameWork || !isDue(prior,cutoff);
  }).map(t=>t.id);
}

// Only events already in this branch's opening history can seed its backstory, even on the second or third update.
export function updateBootstrap(c: CampaignData, next: LoadedPack) {
  const previous = new Set(c.bootstrapRecords.map(r=>r.packEventId).filter(Boolean));
  const timeIndex = next.timeIndex.filter(t=>previous.has(t.id));
  return buildBootstrap({...next,timeIndex}, c.binding.startTick).records;
}

export function compareProgress(c: CampaignData, next: LoadedPack, run: ReplayResult, old?: LoadedPack,
                                referenceOnly = earlierReferences(c,next,run.state.clock.lo,old)) {
  const chatOnly = (old?.pack.pack_id ?? c.packRef?.packId ?? c.packSnapshot?.pack_id) === 'ce_chat_only_v1';
  const supplement = chatOnly && next.pack.pack_id !== 'ce_chat_only_v1';
  const oldPeople = new Map<string, RuntimeEntity>();
  const seenRecords = new Set<string>(), used = new Set<string>(), settled = new Set<string>();
  const manual = c.manualRecords ?? [];
  let relationships = 0;
  for (const row of [...c.ledgerRecords, ...manual.map(m=>m.record)]) {
    if (seenRecords.has(row.recordId)) continue;
    seenRecords.add(row.recordId);
    if (row.packEventId) settled.add(row.packEventId);
    if (row.evidenceKind === 'bootstrap' && row.kind!=='persona_seed') continue;
    relationships += row.relations?.length ?? 0;
    for (const r of row.relations || []) for (const p of r.people) used.add(p);
    for (const fact of row.factsSetOrUnset) used.add(fact.entity_id);
    for (const o of row.occurrences || []) for (const id of [...o.actors,...o.affected]) used.add(id);
    for (const e of row.runtimeEntities || []) oldPeople.set(e.id,e);
  }
  const projections=buildCanonicalEntityMap(next,run.state,{
    protectedIds:[c.playerIdentity?.playerId,c.playerIdentity?.sourceId].filter((v):v is string=>!!v),
  });
  const oldNames=new Map<string,number>();
  for (const p of oldPeople.values()) if (p.kind==='person') {
    const k=normalizeName(p.name);
    oldNames.set(k,(oldNames.get(k)??0)+1);
  }
  let linked = 0, pending = 0, ambiguous = 0, noMatch = 0, idConflicts = 0;
  const examples: string[] = [];
  for (const person of oldPeople.values()) {
    // A runtime id can never be taken over by a new static entity.
    if (next.entities.has(person.id)) { idConflicts++; continue; }
    if (person.kind !== 'person') continue;
    const candidates = new Set<string>();
    for (const name of [person.name,...(person.aliases || [])]) {
      const key = normalizeName(name);
      if (!key) continue;
      for (const id of next.aliasIndex.get(key) ?? []) if (next.entities.get(id)?.kind==='person') candidates.add(id);
    }
    if (projections.has(person.id)) linked++;
    if (!candidates.size) noMatch++;
    else {
      if (candidates.size>1 || (oldNames.get(normalizeName(person.name))??0)>1) ambiguous++;
      else if (!projections.has(person.id)) pending++;
      if (c.uiPreferences?.spoilers===true && examples.length<5)
        examples.push(person.name+' · '+candidates.size+' 个同名或别名候选');
    }
  }
  if (old && old.pack.pack_id !== next.pack.pack_id) {
    for (const id of used) {
      const a=old.entities.get(id), b=next.entities.get(projections.get(id) ?? id);
      if (!a) continue;
      const renamed = b && normalizeName(a.name)!==normalizeName(b.name)
        && !b.aliases.some(n=>normalizeName(n)===normalizeName(a.name));
      if (!b || a.kind!==b.kind || (a.kind!=='world' && !projections.has(id) && renamed)) idConflicts++;
    }
  }
  const carried = new Set(run.ledger.map(r=>r.recordId));
  const activeRecords=new Set(c.ledgerRecords.map(r=>r.recordId));
  const manualMissing = manual.filter(m=>activeRecords.has(m.record.recordId) && !carried.has(m.record.recordId)).length;
  const unconfirmedPast = referenceOnly.length;
  const startAfterSave = next.coverage.start > c.binding.startTick;
  const oldDate=c.binding.originDate, newDate=parseOriginLabel(next.pack.calendar.origin_label);
  const differentDate=!!(oldDate && newDate && (oldDate.y!==newDate.y || oldDate.m!==newDate.m || oldDate.d!==newDate.d));
  const conflicts = [...settled].filter(id=> {
    const a=old?.events.get(id), b=next.events.get(id);
    return !b || !!a && normalizeName(a.title)!==normalizeName(b.title);
  }).length;
  const earlierIssue=!!run.issue && run.issue.index<c.manifest.length;
  const blocked = idConflicts ? '人物编号与已有记录冲突。请换回匹配的资料，或用抢救向导核对编号，旧档保持不变。'
    : startAfterSave ? '新资料的起点晚于这局的开局时间，直接应用会改变进度。请先核对时间范围。'
    : manualMissing || (earlierIssue && supplement) ? '有已确认的楼层或手动纠正无法按原位置重放。请先核对聊天和资料，暂不应用。'
    : conflicts && old && old.pack.pack_id!==next.pack.pack_id ? '旧档已记录的剧情在另一份资料中缺失或编号含义不符。请核对原包，暂不应用。'
    : '';
  return {supplement, relationships, manual:manual.filter(m=>m.record.kind!=='persona_seed').length, manualMissing, linked, pending, ambiguous, noMatch, idConflicts,
    unconfirmedPast, differentDate, conflicts, examples, blocked,
    firstIssue: run.issue?.index ?? null, replayConflict:run.issue?.status==='conflict',
    afterCoverage:run.state.clock.lo>next.coverage.end};
}
