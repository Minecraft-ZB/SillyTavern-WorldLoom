import type { WorldIndex } from '../domain/world-query';
import type { MemoryAbility, MemoryAction, MemoryEdit } from '../domain/types';
import { activeTimelineRecords, type OccurrenceEntry } from '../domain/reducer';
import { isRecordFogVeiled } from '../domain/time-travel';
import { sha256 } from '../domain/util';
import { recall, type Category, type Change, type Cue, type Profile } from '../domain/recall-strength';
import { canonicalEntityId } from './canonical-entities';
import { playerIdentityId } from './player-identity';

export const memoryChoices: ReadonlyArray<{ label: string; value: MemoryAbility }> = [
  { label: '普通', value: { ability: 'ordinary' } },
  { label: '过目不忘', value: { ability: 'perfect' } },
  { label: '健忘', value: { ability: 'forgetful' } },
  ...(['吃食','交谈','玩笑','约定','大事','救援'] as const).map((name, i) => ({
    label: '专长·' + name, value: { ability: 'specialist' as const,
      specialty: (['food','conversation','joke','promise','major','rescue'] as const)[i] },
  })),
];
export const memoryActions: Record<MemoryAction,string> = {
  block: '封存', release: '解除封存', protect: '保护记忆', unprotect: '停止保护', reinforce: '巩固回忆',
};
const choice = (v: MemoryAbility) => memoryChoices.find(o =>
  o.value.ability === v?.ability && o.value.specialty === v?.specialty);

// Accept only a standalone, affirmative character tag. A rumour, example or
// sentence about another person must never silently reconfigure this character.
function initialAbility(index: WorldIndex, id: string) {
  const t = index.pack?.entities?.get(id)?.static_description ?? index.state.runtimeEntities?.get(id)?.description ?? '';
  const tags = String(t).split(/[。；;\n]/u).map(s => s.trim().replace(/^(?:记忆能力|记性|记忆力)\s*[：:]\s*/, ''));
  const options = memoryChoices.filter(x => tags.includes(x.label) && (x.label !== '普通' || /记(?:忆能力|性|忆力)\s*[：:]\s*普通/.test(t)));
  return options.length === 1 ? options[0] : undefined;
}

export function memoryCategory(title: string): Category {
  if (/玩笑|说笑|打趣|开个玩笑/.test(title)) return 'joke';
  if (/救命之恩|救下|救起|获救|救了.{0,10}一命|死里逃生|从水中拉出|救出/.test(title)
      && !/(?:没有|未|没)(?:能|曾|成功)?(?:救|获救|从水中拉出|死里逃生)|差点|想要|打算|如果|假如|误以为/.test(title)) return 'rescue';
  if (/承诺|约定|答应|约好|说好|许诺|发誓|立誓|托付|promise[d]?|agreed/i.test(title)
      && !/[？?]|(?:没有|没|拒绝|并不|尚未|从未|取消|撤销|否认|误以为|未(?=曾|能|与|同|向|和|跟|明确|正式|亲口|当面|做出|作出|约|答|承|说|许|托|发|立))[^，。！？；]{0,6}(?:约定|答应|承诺|说好|约好|许诺|托付|发誓|立誓)/u.test(title)) return 'promise';
  if (/早餐|早饭|午餐|晚餐|菜名|点心|早茶|breakfast/i.test(title)) return 'food';
  if (/生死|重伤|牺牲|葬礼|婚礼|死别|久别重逢/.test(title)) return 'major';
  return 'conversation';
}

const general: Record<Category,string> = {
  food: '依稀记得一次用餐', conversation: '依稀记得有过这件事', joke: '依稀记得有人说笑',
  promise: '依稀记得有过约定', major: '依稀记得发生过一件大事', rescue: '依稀记得有人获救',
};
const cueByCategory: Record<Category, RegExp> = {
  food: /早餐|早饭|午餐|晚餐|点心|吃了什么|breakfast/i, conversation: /聊过|谈过|说了什么/,
  promise: /约定|约好|承诺|答应|接应|赴约|兑现|promise/i, joke: /打趣|玩笑/,
  rescue: /获救|救命|落水|谁救|救了|救起|救出|救下/, major: /生死|重伤|葬礼|婚礼|死别|久别重逢/,
};
export function memoryHint(text: string, category: Category, matched: number): Cue {
  if (!matched && !cueByCategory[category].test(text)) return 0;
  return /记不记得|还记得|记得吗|想起来|那次|那天|当时|提醒|remember|[？?]/i.test(text) ? 1 : .5;
}
export function memoryIdentity(index: WorldIndex, id: string) {
  return sha256(JSON.stringify([index.pack?.pack?.pack_id, id, index.entityName(id)]));
}
export function memoryProof(e: OccurrenceEntry) {
  return sha256(JSON.stringify([e.recordId, e.occurrenceId, e.sourceMessageIds, e.time.lo, e.time.hi,
    e.title, e.account, e.channel, e.actors, e.visibility.mode, e.visibility.knower_ids]));
}

function mapId(index: WorldIndex, id: string) {
  return playerIdentityId(index, canonicalEntityId(index,id));
}

// A direct list takes precedence over guesses based on names or physical proximity.
export function memoryWitnesses(index: WorldIndex, e: OccurrenceEntry): string[] {
  const ids = new Set((e.visibility.knower_ids || []).filter(Boolean).map(id => mapId(index,id)));
  // An anonymous sender knows what they sent. Empty or invalid audiences
  // are not a licence to grant every participant access to a private event.
  if (e.visibility.mode !== 'public' && e.anonymous) {
    for (const id of e.actors || []) {
      const p = mapId(index,id);
      if (p && index.entityKind(p) === 'person') ids.add(p);
    }
  }
  const parent = index.state.recordById?.get(e.recordId)?.visibility;
  if (parent && parent.mode !== 'public') {
    const allowed = new Set((parent.knower_ids || []).map(id => mapId(index,id)));
    if (allowed.size) return [...ids].filter(id => allowed.has(id) ||
      (e.anonymous && e.visibility.mode !== 'public' && e.actors.some(a => mapId(index,a) === id)));
    if (e.visibility.mode === 'public') return [];
  }
  return [...ids];
}

function available(index: WorldIndex, e: OccurrenceEntry, now: number) {
  if (!e || !Number.isSafeInteger(e.time.lo) || !Number.isSafeInteger(e.time.hi) ||
      e.time.hi < e.time.lo || e.time.hi > now || e.undated || !e.title) return false;
  if (e.origin !== 'player' && e.origin !== 'gm' && !(e.origin === 'intervention' && e.kind === 'authored_intervention')) return false;
  const rec = index.state.recordById?.get(e.recordId);
  // Older unanchored records may have a container date unrelated to the occurrence.
  if (rec && ((rec.sourceRefs?.length && rec.storyTime.lo > now) || ['attempt','hypothetical','dream'].includes(rec.evidenceKind))) return false;
  const temporal = index.state.temporal;
  return !temporal?.fogSegments?.length || [e.recordId,e.occurrenceId,e.packEventId].some(id =>
    !!id && !isRecordFogVeiled(temporal, id, e.time.lo));
}

type AbilityPoint = Profile & { source: string; fromLabel: string };
export type MemoryState = {
  category: Category; level: 'detail' | 'gist' | 'none' | 'blocked';
  text?: string; effective: number; block?: string; protected: boolean;
};
type Anchor = {id: string; at: number; summary: string; messageId?: string};
export type MemoryCommand = {person: string; edit: MemoryEdit};
export const memoryLabel = (profile: MemoryAbility) => choice(profile)?.label ?? '普通';

// One short-lived projection per request. Nothing here mutates or memoizes a save.
export function actorMemory(index: WorldIndex, now = index.state.clock.lo) {
  const byPerson = new Map<string,AbilityPoint[]>(), byEvent = new Map<string,Change[]>();
  const latest = new Map<string,Anchor>();
  const key = (id: string, event: string) => JSON.stringify([id,event]);
  const profiles = (id: string) => {
    let found = byPerson.get(id);
    if (!found) {
      const initial = initialAbility(index,id);
      found = [{ from: Number.MIN_SAFE_INTEGER, ...(initial?.value ?? memoryChoices[0].value),
        source: '', fromLabel: initial ? '角色资料' : '默认' }];
      byPerson.set(id, found);
    }
    return found;
  };
  const identity = new Map<string,string>();
  for (const rec of activeTimelineRecords(index.state.records ?? [])) {
    const edit = rec.correction?.memory;
    if (!edit || rec.commitId !== 'manual' || !rec.correction?.id || !rec.recordId || !edit.person) continue;
    const at = rec.storyTime.lo;
    if (!Number.isSafeInteger(at) || at > now || !index.entityExists(edit.person)) continue;
    const id = edit.person;
    if (!identity.has(id)) identity.set(id, memoryIdentity(index,id));
    if (edit.identity !== identity.get(id)) continue;
    if (edit.kind === 'ability') {
      const option = choice(edit.profile);
      if (!option) continue;
      profiles(id).push({ ...option.value, source: rec.recordId, from: at, fromLabel: '本局调整' });
    } else if (edit.kind === 'event' && Object.hasOwn(memoryActions,edit.action)) {
      const e = index.state.occurrences.get(edit.event);
      if (!e || e.seq >= rec.sequence || e.time.hi > at || memoryProof(e) !== edit.proof) continue;
      const k = key(id,e.occurrenceId);
      const changes = byEvent.get(k) ?? [];
      changes.push({source:rec.recordId, at, action:edit.action, target:edit.target});
      byEvent.set(k, changes);
    } else continue;
    latest.set(id, {id:rec.correction.id, at, summary:rec.correction.statement, messageId:rec.sourceRefs[0]?.messageId});
  }
  for (const points of byPerson.values()) points.sort((a,b) => a.from - b.from);
  for (const points of byEvent.values()) points.sort((a,b) => a.at - b.at);

  const knows = (id: string, e: OccurrenceEntry) => memoryWitnesses(index,e)
    .some(k => k === id || index.mindClusterOf?.(k)?.includes(id));
  function read(id: string, e: OccurrenceEntry, hint: Cue = 0): MemoryState | null {
    if (!available(index,e,now) || !knows(id,e)) return null;
    const category = memoryCategory(e.title);
    const changes = byEvent.get(key(id,e.occurrenceId)) ?? [];
    const blocks = new Set<string>();
    let permanent = false;
    for (const c of changes) {
      if (c.action === 'block') blocks.add(c.source);
      if (c.action === 'release' && c.target) blocks.delete(c.target);
      if (c.action === 'protect' || c.action === 'unprotect') permanent = c.action === 'protect';
    }
    const block = [...blocks].at(-1);
    // The earliest possible acquisition is the conservative end of an uncertain range.
    // Release must not retroactively refresh a lost detail. A hint is transient.
    const m = recall({owner:id, id:e.occurrenceId, source:e.recordId, learned:e.time.lo,
      category, origin:'recorded', changes, detail:e.title, gist:general[category]}, profiles(id), now, hint);
    if (!m) return {category, level:'blocked', block, effective:0, protected:permanent};
    return {category, level:m.level, text:m.text, effective:m.effective, protected:permanent};
  }
  return { read, profile: (id: string) => profiles(id).at(-1)!, latest: (id: string) => latest.get(id) };
}

export function validMemoryEdit(index: WorldIndex, command: MemoryCommand) {
  const {person:id,edit} = command;
  if (!id || !index.entityExists(id) || index.entityKind(id) !== 'person' ||
      id === index.playerId || id !== mapId(index,id) || !edit) return false;
  const view = actorMemory(index);
  if (edit.kind === 'ability') return !!choice(edit.profile) && choice(edit.profile) !== choice(view.profile(id));
  if (edit.kind !== 'event') return false;
  const e = index.state.occurrences.get(edit.event);
  if (!e || memoryProof(e) !== edit.proof) return false;
  const m = view.read(id,e);
  if (!m) return false;
  if (m.block) return edit.action === 'release' && !!edit.target && edit.target === m.block;
  return edit.action === 'block' || (edit.action === 'protect' && !m.protected) ||
    (edit.action === 'unprotect' && m.protected) || (edit.action === 'reinforce' && m.level === 'detail' && !m.protected);
}

function sameCommitment(old: OccurrenceEntry, next: OccurrenceEntry, player?: string | null) {
  if (!old.actors.some(id=>id!==player && next.actors.includes(id))) return false;
  // A broad cause link can cover several tasks. Require the same concrete object
  // or place as well as a participant. Generic completion verbs are not enough.
  const anchors = (s:string) => {
    const clean=s.replace(/约定|约好|承诺|答应|说好|已经|完成|兑现|今天|明天|明早|接应|交接|交付|取消|如约|归还|补签|签字|任务|委托|双方|两人|他们|她们|我们|大家|会合|见面|会面|碰头|赴约|汇合/g,' ');
    const words=clean.toLowerCase().match(/[a-z]{3,}/g)??[];
    const concrete=words.filter(w=>!/^(?:the|and|meet|met|both|they|agree|agreed|promise|promised|meeting|fulfilled|cancelled|canceled)$/.test(w));
    return concrete.concat((clean.match(/[\p{Script=Han}\d]{2,}/gu) || [])
      .flatMap(t=>Array.from({length:t.length-1},(_,i)=>t.slice(i,i+2))));
  };
  const match = new Set(anchors(old.title));
  return anchors(next.title).some(w=>match.has(w)) || next.continues===old.occurrenceId;
}

// The outcome must point to a single earlier promise. Merely seeing the
// same pair of people in two entries is not a link between their obligations.
export function resolvedPromise(index:WorldIndex,e:OccurrenceEntry,
  isPromise:(entry:OccurrenceEntry)=>boolean=old=>memoryCategory(old.title)==='promise') {
  if(e.unverified||e.anonymous||e.undated||e.inProgressOf||(!e.continues&&!e.causes?.length))return;
  if(!/(?:已(?:经)?(?:经手|签|交付|归还|履行|兑现|取消|完成|赴约|撤销|改约)|如约|签字完毕|交接完毕|撤销约定|取消约定|履约完毕|\b(?:fulfilled|cancelled|canceled|met as agreed)\b)/iu.test(e.title)
    || /(?:未|没(?:有)?)(?:能|曾|真正|成功|按时|如期|正式|全部|实际|完全)*(?:已|如约|赴约|交付|履行|归还|会合|见面|兑现|完成|取消|签|交接|撤销|改约|履约)/u.test(e.title)
    || /是否|不曾|拒绝|否认|打算|可能|准备|假设|如果|疑似|据说|传闻|[？?]|\b(?:may|might|not|if|allegedly)\b/iu.test(e.title))return;
  const links=new Set<OccurrenceEntry>();
  for(const id of [...(e.causes||[]),e.continues]){
    const entry=id&&index.state.occurrences.get(id);
    if(entry&&isPromise(entry))links.add(entry);
  }
  if(links.size!==1)return;
  const [old]=links;
  if(old.seq<e.seq&&old.time.hi<=e.time.lo&&sameCommitment(old,e,index.playerId))return old.occurrenceId;
}

// Story history and a person's recollection have different audiences. Keep raw
// source text in the GM ledger, and emit only a bounded, justified reminder.
export function memoryForScene(index: WorldIndex, now: number, present: readonly string[], text: string) {
  const audience = [...new Set(present)].filter(id => id && id !== index.playerId && index.entityKind(id)==='person');
  const minds = audience.slice(0,8);
  const view = actorMemory(index,now);
  const words = new Set(text.match(/[\p{L}\p{N}]{2,}/gu)?.flatMap(token =>
    token.match(/[a-zA-Z\d]{3,}/g) ?? Array.from({length:token.length-1},(_,i)=>token.slice(i,i+2))));
  function overlap(title:string) {
    let n=0;
    for (const w of words) if (title.includes(w) && ++n===2) break;
    return n;
  }
  function recallOf(id:string,e:OccurrenceEntry) {
    return view.read(id,e,memoryHint(text,memoryCategory(e.title),overlap(e.title)));
  }
  // Private mind planning is a combined call. Never give the whole group an
  // unearned source, its causal title or a quote from another event on the floor.
  const safeForGroup = (e:OccurrenceEntry) => {
    if (e.visibility.mode !== 'public' || e.unverified || e.anonymous ||
        (e.channel && e.channel !== 'in_person')) return false;
    const rec = index.state.recordById?.get(e.recordId);
    if (rec && rec.visibility.mode !== 'public') return false;
    if (e.origin !== 'gm' && e.origin !== 'player') return true;
    return audience.length > 0 && audience.every(id=>recallOf(id,e)?.level==='detail');
  };
  function guide(inHistory: readonly string[], mindOnly:boolean, compact:boolean) {
    if (!minds.length || !text.trim() || (mindOnly && !inHistory.length)) return '';
    const here = new Set(inHistory);
    const items: {line:string; score:number; seq:number}[]=[];
    const candidates:OccurrenceEntry[]=[];
    const outcomes = new Map<string,OccurrenceEntry>();
    for (const e of index.state.occurrences.values()) {
      if (e.anonymous || e.unverified || e.visibility.mode==='secret') continue;
      const history = here.has(e.occurrenceId);
      const hasLink = !!(e.causes?.length || e.continues);
      if (!history && !hasLink && (compact || !memoryHint(text,memoryCategory(e.title),0))) continue;
      if (!available(index,e,now)) continue;
      const parent = index.state.recordById?.get(e.recordId);
      if (parent?.visibility.mode==='secret') continue;
      if (hasLink) {
        const key=resolvedPromise(index,e);
        if(key)outcomes.set(key,e);
      }
      if (history || (!compact && !mindOnly && memoryHint(text,memoryCategory(e.title),0))) candidates.push(e);
    }
    for (const e of candidates) {
      const category = memoryCategory(e.title);
      const linked = outcomes.get(e.occurrenceId);
      const statuses:string[]=[];
      let detail=false,known=false;
      for (const id of minds) {
        const m = recallOf(id,e);
        if (!m) continue;
        known=true;
        const name = index.entityName(id);
        let label = m.level==='detail' ? '记得' : m.level==='gist' ? m.text+'，不要补细节' :
          m.level==='blocked' ? '这段已封存，不能回想' : '暂时想不起来';
        if (m.level==='detail') detail=true;
        if (linked && recallOf(id,linked)?.level==='detail') label+='，知道后续结果';
        statuses.push(name+'·'+label);
      }
      if (!known) continue;
      if (mindOnly && (!safeForGroup(e) || !here.has(e.occurrenceId))) continue;
      const ref = here.has(e.occurrenceId) ? '['+e.occurrenceId+']' :
        (detail ? e.title.replace(/\s+/g,' ').slice(0,76) : '对应往事');
      const settled = !mindOnly && linked && linked.visibility.mode==='public' &&
        index.state.recordById?.get(linked.recordId)?.visibility.mode==='public' ? '；后续有据「'+linked.title.slice(0,62)+'」，勿重派，结果只限另有知情依据者' : '';
      const reminder = category==='promise' && !linked ? '；按原约核对条件与期限，未核实不判定完成或违约' : '';
      const score=Number(!!linked)*6+Number(category==='promise')*3+overlap(e.title)*3+Number(here.has(e.occurrenceId))*2+
        Number(statuses.some(s=>/封存|大意|想不起来/.test(s)))*4;
      items.push({line:ref+' → '+statuses.join('、')+settled+reminder,score,seq:e.seq});
    }
    const lines:string[]=[];
    let room=compact?360:900;
    for (const item of items.sort((a,b)=>b.score-a.score||b.seq-a.seq)) {
      if (lines.length>=6) break;
      if (item.line.length>room) continue;
      room-=item.line.length;
      lines.push(item.line);
    }
    return lines.length ? '人物回想（只限标明的人，未列出不代表知情。世界记录不能替人物补细节。旧状态以之后的实际变化为准）\n'+lines.join('\n') : '';
  }
  function previousText(messageId: string, raw: string) {
    // The previous reply is another route into the shared mind request. Never
    // include an unsegmented floor when one of its known events is restricted.
    for (const e of index.state.occurrences.values()) {
      if (!e.sourceMessageIds?.includes(messageId)) continue;
      if (e.visibility.mode !== 'public' || e.anonymous || e.unverified ||
          (e.visibility.knower_ids.length && !safeForGroup(e))) return '';
    }
    return raw;
  }
  return {safeForGroup,guide,previousText};
}
