import { narrativeEvidence } from './choices';

type Slot = 'carried' | 'equipment';
type Lists = Record<Slot, string[]>;
export interface GearTarget extends Lists {
  id: string;
  names: string[];
  player: boolean;
}
export type GearNote = { kind: 'offered' | 'care' | 'unclear'; item: string; player: string; from?: string; to?: string };
export const gearSlots = ['carried', 'equipment'] as const;
export function textGearSlot(predicate: string): predicate is Slot {
  return predicate === 'carried' || predicate === 'equipment';
}

const offer = /递出|递向|递给|递到|递过|递来|伸手递|举到|交到.{0,9}面前|offers?\b|offered\b|holds? out|held out/i;
const receive = /接过|接住|收下|收进|接下(?!来)|拿到手|接到手|接了过来|\b(?:accepted|received|took|takes)\b/i;
const declined = /(?:没(?:有)?|还未|尚未|并未|未曾|未|不肯|拒绝|不愿|不曾|不想|没有要)(?:伸手)?(?:接|收|拿)|(?:didn't|did not|never|refused to) (?:accept|take)/i;
const uncertain = /(?:回忆|上周|以前|想起|曾经|昨天|上次|上回|那时|当初|假设|如果|假如|要是|打算|计划|准备|考虑|想要|试图|是否|也许|可能|似乎|别把|差点|差点儿|并没有|没有|并未|尚未|还没|未曾|拒绝|不曾|不要|未能|不会|将要|要不要|别忘|应该|建议|希望|不打算|未接|没接|不接|并非|不再|不是|并不|不想|没把|没放|没拿|没交|没收下|没递|没带|未拿|未放|别拿|别放)|\b(?:would|could|might|if|will|not|never|didn't|wants? to|going to|plans? to)\b/i;
const putDown = /放下|搁下|放回|放到|放在|留在|搁在|丢下|丢弃|扔掉|放置在|落在|摆在|留给|交还|归还|用完|消耗掉|遗失|丢了|掉在|遗落|扔在|\b(?:left|put down|dropped|set down|discarded|returned)\b/i;
const stow = /放(?:回|在|到|进).{0,8}(?:口袋|包里|背包|随身|衣兜|腰间|掌心|手中|手里)|收进|揣进|塞进.{0,5}(?:兜|包)/;
const transfer = /(?:移交|交付|交给|转交|还给|交还给|送给|交到了?|塞进.{1,7}手里|交还|归还|赠给|留给)|\b(?:gave|gives|handed|transferred|returned)\b/i;
const carry = /拿起|重新拿|取回|取走|捡起|收起|带上|拿着|带着|持有|握着|握住|手持|手握|手上拿|拿出|携带|随身|揣着|背着|提着|挂在|别在|戴着|戴上|佩戴|装备|掏出|手里(?:有|的)|手中(?:有|的)|装入|捧着|拎起|抓起|从.{0,5}(?:兜|包)里|口袋里(?:有|的)|\b(?:carrying|carries|holds|held|pick(?:s|ed)? up|wears|wore|equipped|pocketed|kept)\b/i;
const careMaterial = /消毒棉(?:球|片)?|纱布|绷带|敷料|创可贴|棉签|\b(?:gauze|bandage|dressing)\b/i;
const applied = /伤口|伤处|创口|止血|包扎|按在|敷在|贴在|覆盖|擦拭|包在|压着|缠在|wound|dressed/i;

// Shared with typed holder transitions: an offer, a refusal or a plan cannot change ownership.
export function pendingTransfer(quote: string): boolean {
  return declined.test(quote) || ((offer.test(quote) || transfer.test(quote) || receive.test(quote)) &&
    (uncertain.test(quote) || /[?？]/.test(quote) || (offer.test(quote) && !receive.test(quote))));
}

function head(label: string): string {
  return label.split(/[（(【：:]/, 1)[0].trim().toLowerCase();
}

type Action = { kind: 'give' | 'take' | 'leave' | 'offer' | 'care' | 'have'; from?: string; to?: string };

// Use literal names and local, completed actions. Never match on a common suffix
// alone, move an item between unrelated holders, or clear an omitted inventory.
export function reconcileGear(
  targets: GearTarget[], proposed: ReadonlyMap<string, Partial<Lists>>,
  playerMessage: string, reply: string, persona = '', priorNotes?: readonly GearNote[],
): { lists: Map<string, Lists>; notes: GearNote[] } {
  const player = targets.find(t => t.player)?.id;
  const lists = new Map(targets.map(t => [t.id, { carried: t.carried.slice(), equipment: t.equipment.slice() }]));
  const notes = new Map<string, GearNote>();
  const names = targets.flatMap(t => [...t.names, ...(t.player ? ['你', '我', '玩家', 'you', 'i'] : [])]
    .filter(Boolean).map(name => ({ name: name.toLowerCase(), id: t.id })));
  const actors = (text: string) => {
    const hits = names.flatMap(({name, id}) => {
      const i = text.indexOf(name);
      if (i < 0 || (/^[a-z]+$/.test(name) && (/[a-z]/.test(text[i - 1] || '') || /[a-z]/.test(text[i + name.length] || '')))) return [];
      return [{ i, id, name }];
    }).sort((a,b) => a.i - b.i || b.name.length - a.name.length);
    return hits.filter((h,i) => !hits.some((p,j) => j !== i && p.i <= h.i && p.i + p.name.length >= h.i + h.name.length &&
      (p.name.length > h.name.length || (p.name === h.name && p.id !== h.id))));
  };
  const labels = new Map<string, Set<string>>();
  for (const t of targets) for (const slot of gearSlots) {
    for (const label of [...t[slot], ...(proposed.get(t.id)?.[slot] || [])]) {
      const key = head(label);
      if (key) labels.set(key, (labels.get(key) || new Set()).add(label));
    }
  }
  const note = (kind: GearNote['kind'], item: string, from?: string, to?: string) => {
    if (player && notes.size < 10) notes.set(head(item), { kind, item: item.slice(0, 120), player, from, to });
  };
  const changes = new Map<string, Action[]>();
  const keys = [...labels.keys()];
  // Never use a quoted suggestion, conditional, private reasoning or markup as a handover.
  for (const [raw, speaker] of [[persona, player], [playerMessage, player], [reply, undefined]] as const) {
    const body = narrativeEvidence(raw).replace(/“[^”]*”|「[^」]*」|『[^』]*』|"[^"\n]*"|<[^>]+>/g, ' ').toLowerCase();
    for (const sentence of body.split(/(?:[。！!；;\n]+|\. +|(?<=[？?]))/)) {
      if (!sentence.trim() || /[?？]|如果|要是|假如|假设|万一|倘若|回忆|想起|曾经|上周|上次|当初|也许/.test(sentence)) continue;
      let pending: { key: string; from?: string; to?: string } | undefined;
      let subject: string | undefined = speaker;
      for (const clause of sentence.split(/[，,]/)) {
        const hits = actors(clause);
        const first = hits[0], other = hits.find(h => h.id !== first?.id);
        const actor = first?.id ?? subject;
        if (first) subject = first.id;
        const isCare = applied.test(clause) && careMaterial.test(clause);
        if (isCare && actor === player && !uncertain.test(clause)) note('care', clause.match(careMaterial)![0]);
        const offered = offer.test(clause);
        const receiving = receive.test(clause) && !declined.test(clause);
        if (uncertain.test(clause) && !offered) continue;
        if (/看着|看见|看向|望着|盯着|注视|要求|吩咐|请你|试着|正要|让他|让她/.test(clause) && (other || transfer.test(clause) || putDown.test(clause))) continue;
        const matched = keys.filter(k => clause.includes(k));
        const disposal = clause.search(/把|将/);
        // A pronoun may refer back to a single offer in the same sentence.
        if (!matched.length && pending && receiving && actor === pending.to &&
            /(?:接过|接住|收下|接了过来)(?:来|了|它|这张卡)?\s*$/.test(clause)) {
          changes.get(pending.key)!.push({ kind: 'take', to: actor, from: pending.from });
          pending = undefined;
        }
        if (!matched.length && offered && player && (actor === player || other?.id === player)) {
          const what = clause.match(/(?:递出|递过来|递来)(?:了)?(?:一[只张支本枚个件把盒])?([\u4e00-\u9fff]{2,12})$/u)?.[1];
          if (what) note('offered', what, actor, other?.id);
        }
        for (const key of matched) {
          if (matched.some(k => k !== key && k.includes(key))) continue;
          // A plain label cannot distinguish a second copy or a differently named one.
          if (/(?:另外|另一|别人的|一模一样的|同款的?)(?:[本只张把个件])?$/.test(clause.slice(0, clause.indexOf(key)))) continue;
          // An action following 把 only applies to its own object, never a tool
          // used in the first half of the clause (握着终端把书放下).
          if (disposal >= 0 && clause.indexOf(key) < disposal) continue;
          const add = (a: Action) => changes.set(key, [...(changes.get(key) || []), a]);
          if (isCare && careMaterial.test(key) && !stow.test(clause)) {
            if (actor) add({ kind: 'care', from: actor });
          } else if (offered && (!receiving || declined.test(sentence))) {
            const from = first && first.i > clause.search(offer) ? undefined : actor;
            const to = from ? other?.id : first?.id;
            if (matched.length === 1) pending = { key, from, to };
            add({ kind: 'offer', from, to });
          } else if (uncertain.test(clause)) {
            continue;
          } else if (receiving) {
            if (actor && (!first || first.i < clause.search(receive))) {
              const prior = priorNotes?.find(n => n.kind === 'offered' && n.player === player && n.to === actor && head(n.item) === key);
              const from = other?.id || (prior?.from && lists.has(prior.from) ? prior.from : undefined);
              add({ kind: 'take', to: actor, from });
            }
          } else if (transfer.test(clause) && !declined.test(sentence)) {
            if (actor && (!first || first.i < clause.search(transfer))) add({ kind: 'give', from: actor, to: other?.id });
          } else if (putDown.test(clause) && !stow.test(clause)) {
            if (actor && (!first || first.i < clause.search(putDown))) add({ kind: 'leave', from: actor });
          } else if (carry.test(clause) || stow.test(clause) || (speaker && raw === persona)) {
            if (actor) add({ kind: 'have', to: actor });
          }
        }
      }
    }
  }
  for (const [key, actions] of changes) {
    const variants = labels.get(key)!;
    const proposedFor = targets.filter(t => gearSlots.some(s => proposed.get(t.id)?.[s]?.some(x => head(x) === key)));
    const involved = proposedFor.some(t => t.player) || actions.some(a => player && (a.to === player || a.from === player));
    const item = [...variants][0];
    const matches = (label: string) => head(label) === key;
    const holders = () => Array.from(lists).filter(([, l]) => gearSlots.some(s => l[s].some(matches))).map(([id]) => id);
    const remove = (id: string) => {
      const l = lists.get(id)!;
      for (const s of gearSlots) l[s] = l[s].filter(x => !matches(x));
    };
    for (const a of actions) {
      if (a.kind === 'offer') {
        if (involved) note('offered', item, a.from, a.to);
        continue;
      }
      const before = holders();
      if (variants.size > 1 || before.length > 1 || (a.kind === 'give' && a.from === a.to)) {
        if (involved) note('unclear', item);
        continue;
      }
      const slot = a.to && gearSlots.find(s => proposed.get(a.to!)?.[s]?.some(matches));
      const dest = slot || ((a.kind === 'give' || a.kind === 'take') && before.length ? 'carried' : null);
      if (a.to && dest && !before.includes(a.to) && lists.get(a.to)![dest].length >= (dest === 'equipment' ? 16 : 20)) {
        if (involved) note('unclear', item);
        continue;
      }
      if (a.from && a.kind !== 'have') remove(a.from);
      if (a.kind === 'care' && a.from === player) note('care', item);
      if (!a.to) continue;
      if (a.kind === 'take' && !a.from && before.length === 1 && before[0] !== a.to) {
        const prior = actions[actions.indexOf(a) - 1];
        if (prior?.kind === 'offer' && prior.from === before[0]) remove(before[0]);
        else { if (involved) note('unclear', item); continue; }
      }
      if (holders().some(h => h !== a.to)) { if (involved) note('unclear', item); continue; }
      notes.delete(key);
      const l = lists.get(a.to)!;
      if (gearSlots.some(s => l[s].some(matches))) continue;
      if (dest) l[dest].push(item);
    }
  }
  return { lists, notes: [...notes.values()] };
}
