import { ensure } from './contracts.ts';
import type { Category, Fragment, Profile, World } from './contracts.ts';

import { recall as score, recallRange as range, type Cue } from '../core/domain/recall-strength';
export { precision, type Cue } from '../core/domain/recall-strength';

// Keep the lab's public PhaseError contract while using the same curve as live play.
export function recall(m: Fragment, profiles: Profile[], now: number, cue: Cue) {
  return score(m, profiles, now, cue, ensure);
}
export function recallRange(m: Fragment, profiles: Profile[], lo: number, hi: number, cue: Cue) {
  return range(m, profiles, lo, hi, cue, ensure);
}

export interface Recollection {
  ref: string; text: string; origin: Fragment['origin']; precision: 'detail'|'gist';
}
export function actorView(w: World, owner: string, cues: Partial<Record<Category,Cue>>, at=w.now): Recollection[] {
  ensure(Object.hasOwn(w.profiles,owner) && at<=w.now,'SCOPE_DENIED');
  const ranked: {weight:number; item:Recollection}[]=[];
  for (const m of w.memories) {
    if (m.owner!==owner || m.learned>at || m.private) continue;
    const cue=cues[m.category];
    if (cue===undefined) continue; // Unrelated memories, even permanent ones, are not a prompt.
    const a=recall(m,w.profiles[owner],at,cue);
    if (!a?.text || a.level==='none') continue;
    ranked.push({ weight:cue+a.effective*.3,
      item:{ref:m.id,text:a.text,origin:m.origin,precision:a.level} });
  }
  return ranked.sort((a,b)=>b.weight-a.weight || a.item.ref.localeCompare(b.item.ref)).map(x=>x.item);
}

export function cuesFor(text: string): Partial<Record<Category,Cue>> {
  const cues: Partial<Record<Category,Cue>>={};
  if (/早餐|早饭|点心|吃|菜|糕/.test(text)) cues.food=1;
  if (/码头|岸边/.test(text)) { cues.food ??= .5; cues.rescue=.5; }
  if (/救|落水|恩人|拉上岸/.test(text)) cues.rescue=1;
  if (/玩笑|约定|答应/.test(text)) cues.joke=cues.promise=1;
  if (/听说|传言|交谈|说了/.test(text)) cues.conversation=1;
  if (/重大|重逢/.test(text)) cues.major=1;
  return cues;
}
