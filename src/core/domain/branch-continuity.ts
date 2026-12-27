// Derived from this branch only. Do not persist a second set of locations or
// decisions. The author may list observers and whole factions, not just cast.
import { normalizeName, type LoadedPack } from './pack';
import { factAt, type WorldState } from './reducer';
import { formatTick } from './time';
import type { Id, LedgerRecord, PackEvent } from './types';

interface Obstacle {
  actor: Id;
  place: Id;
  record: LedgerRecord;
  reason: 'duty' | 'returned';
}
const RECENT_RETURN_MINUTES = 24 * 60;
const returned = /(?:已(?:经)?(?:安全)?(?:归队|回到|返回|撤回|返抵|撤离|回撤|回营)|撤回|归队|返抵|返回(?:了|至)|撤离完毕|回到(?:了)?[^。；]{0,20}(?:营地|基地|驻地|总部)|归营|归航|返航|撤至|返舰|回舰|驻守|留守|\b(?:returned to|withdrew to|evacuated to|back at|stationed at|on guard at)\b)/iu;
const speculative = /(?:传闻|据说|可能|或许|怀疑|没(?:有)?|尚未|并未|如果|假如|打算|准备|计划|通知|要求|命令|请求|邀请|答应|将要|明天|[?？]|\b(?:not|never|if|might|could|would|plans?|will|asked|ordered|rumou?rs?)\b)/iu;
const arrived = /(?:赶到|抵达|来到|到达|进入|重返|走进|到场|返回|进驻|到岗|赶回|\b(?:arrived (?:at|in)|returned to|entered|reached|back at|deployed to)\b)/iu;

function trusted(r: LedgerRecord | undefined, at: number): r is LedgerRecord {
  return !!r && r.storyTime.hi <= at && (r.evidenceKind === 'direct' || r.override === true)
    && !r.occurrences?.some(o => o.unverified || o.undated || o.anonymous || (o.channel && o.channel !== 'in_person') || o.origin === 'offscreen' || o.origin === 'bootstrap');
}
function evidence(r: LedgerRecord) {
  return r.sourceRefs.flatMap(s => s.spans.map(p => p.quote)).filter(Boolean).join('。')
    || r.occurrences?.map(o => o.account).join('。') || r.summary;
}
function knownPlace(pack: LoadedPack, state: WorldState, value: unknown): Id | undefined {
  if (typeof value !== 'string' || !value) return;
  const direct = pack.entities.get(value) ?? state.runtimeEntities.get(value);
  if (direct) return direct.kind === 'place' ? value : undefined;
  const ids = pack.aliasIndex.get(normalizeName(value));
  if (ids?.length === 1 && pack.entities.get(ids[0])?.kind === 'place') return ids[0];
}
// An explicit arrival can be recorded as a beat without a location delta.
// Index only physical, attributed moves, once per replay state (never by pack
// or chat name). Appending a staged record invalidates the projection.
type Move = { place: Id; record: LedgerRecord; returned: boolean };
const moves = new WeakMap<WorldState, { seq: number; byActor: Map<Id, Move[]> }>();
function lastMove(pack: LoadedPack, state: WorldState, actor: Id, at: number): Move | undefined {
  let cache = moves.get(state);
  if (!cache || cache.seq !== state.lastSeq) {
    const byActor = new Map<Id, Move[]>();
    for (const o of state.occurrences.values()) {
      if (o.locations.length !== 1 || (o.channel && o.channel !== 'in_person') || !['gm', 'player'].includes(o.origin)) continue;
      const record = state.recordById.get(o.recordId);
      if (!trusted(record, Infinity)) continue;
      const quote = evidence(record);
      if (!arrived.test(quote) && !returned.test(quote)) continue;
      for (const id of o.actors) {
        if (!pack.entities.has(id) || !showsArrival(pack, id, o.locations, quote)) continue;
        const list = byActor.get(id) || [];
        list.push({ place: o.locations[0], record, returned: returned.test(quote) });
        byActor.set(id, list);
      }
    }
    cache = { seq: state.lastSeq, byActor };
    moves.set(state, cache);
  }
  let best: Move | undefined;
  for (const m of cache.byActor.get(actor) || []) {
    if (m.record.storyTime.hi > at) continue;
    if (!best || best.record.storyTime.hi <= m.record.storyTime.hi) best = m;
  }
  return best;
}

function differentPlace(pack: LoadedPack, state: WorldState, ev: PackEvent, place: Id) {
  const local = normalizeName((pack.entities.get(place) ?? state.runtimeEntities.get(place))?.name || '');
  return !!local && ev.location_ids.every(id => {
    const there = normalizeName(pack.entities.get(id)?.name || '');
    // Do not assert a conflict for a named sub-area of the same place.
    return id !== place && !!there && !local.includes(there) && !there.includes(local);
  });
}

// A roll call, an affiliation, a stale sighting or a suggestion to return are
// insufficient. Only a still assigned post or an evidenced, recent return can
// rule out an *automatic* original route. A newer established location wins.
export function routeObstacles(pack: LoadedPack, state: WorldState, ev: PackEvent, lo: number, hi: number, knownAt = hi): Obstacle[] {
  if (!ev.location_ids.length || ev.classification === 'HARD') return [];
  const at = Math.min(hi, knownAt);
  const result: Obstacle[] = [];
  const cast = ev.cast?.length ? ev.cast.map(c => c.entity_id) : ev.entity_ids;
  for (const actor of new Set(cast)) {
    const kind = pack.entities.get(actor)?.kind;
    if (kind !== 'person' && kind !== 'organization') continue;
    const loc = factAt(state, actor, 'location', { tick: at });
    const fact = loc.supportRecordId ? state.recordById.get(loc.supportRecordId) : undefined;
    const move = lastMove(pack, state, actor, at);
    // An explicit unset/expiry must never revive an older location.
    const newer = move && (!fact || move.record.storyTime.hi > fact.storyTime.hi
      || (move.record.storyTime.hi === fact.storyTime.hi && move.record.sequence > fact.sequence));
    const current = newer ? move.place : loc.known && !loc.uncertain.length ? knownPlace(pack, state, loc.value) : undefined;
    const site = newer ? move.record : fact;
    const reliable = current && trusted(site, at);
    const shift = state.schedules.find(d => d.status === 'active' && d.actors.includes(actor) && d.createdTick <= at
      && d.starts <= lo && (d.ends === null || d.ends > hi) && !!d.place);
    const post = knownPlace(pack, state, shift?.place);
    const assigned = shift && state.recordById.get(shift.recordId);
    if (post && trusted(assigned, at) && differentPlace(pack, state, ev, post)
      && !(reliable && current !== post && site.sequence > assigned.sequence)) {
      result.push({ actor, record: assigned, place: post, reason: 'duty' });
      continue;
    }
    if (!reliable || !differentPlace(pack, state, ev, current) || hi - site.storyTime.hi > RECENT_RETURN_MINUTES
      || (!newer && loc.endsAt !== undefined && loc.endsAt <= hi)) continue;
    const text = evidence(site);
    if ((newer ? move.returned : returned.test(text)) && !speculative.test(text)) result.push({ actor, record: site, place: current, reason: 'returned' });
  }
  return result;
}

export function routeNote(pack: LoadedPack, state: WorldState, blocks: Obstacle[], at: number) {
  if (!blocks.length) return '';
  const label = (id: Id) => (pack.entities.get(id)?.name || state.runtimeEntities.get(id)?.name || id).slice(0, 48);
  const lines = blocks.slice(0, 3).map(({ actor, record, place, reason }) => {
    if (record.visibility.mode !== 'public' || record.occurrences?.some(o => o.visibility.mode !== 'public') || record.fogInterval) return 'private evidence (do not disclose)';
    const f = factAt(state, actor, 'affiliation', { tick: at });
    const src = f.supportRecordId && state.recordById.get(f.supportRecordId);
    const side = src && src.visibility.mode === 'public' && !src.fogInterval && !src.occurrences?.some(o => o.visibility.mode !== 'public') && trusted(src, at)
      && f.known && typeof f.value === 'string' ? ', affiliation ' + label(f.value) : '';
    return `${label(actor)} ${reason === 'duty' ? 'on duty at' : 'returned to'} ${label(place)}${side} (#${record.sequence}, ${formatTick(record.storyTime.hi)})`;
  });
  return 'BRANCH CONFLICT — ' + lines.join(' / ') + '. Original route suspended. Require new evidence before relocation. Similar clues do not identify anyone. Respect who knows what.';
}

// A reviewer-provided ID is not itself evidence of an arrival. Only the
// actual passage can override a previous post, not its model-written summary.
export function showsArrival(pack: LoadedPack, actor: Id, places: Id[], quote: string): boolean {
  const names = (id: Id) => {
    const e = pack.entities.get(id);
    return e ? [e.name, ...e.aliases].map(normalizeName).filter(n => n.length >= 2 && pack.aliasIndex.get(n)?.length === 1) : [];
  };
  return quote.split(/[。！？.!?\n]/).some(sentence => {
    if ((!arrived.test(sentence) && !returned.test(sentence)) || speculative.test(sentence) || /[?？]/.test(quote)) return false;
    const words = normalizeName(sentence);
    return names(actor).some(n => words.includes(n)) && places.some(id => names(id).some(n => words.includes(n)));
  });
}
