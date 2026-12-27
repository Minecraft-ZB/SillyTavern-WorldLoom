// Shared by the standalone memory lab and gameplay. All times are story minutes.
export type StoryMinute = number;
export type Category = 'food' | 'conversation' | 'joke' | 'promise' | 'major' | 'rescue';
export type Ability = 'ordinary' | 'specialist' | 'perfect' | 'forgetful';
export interface Profile {
  from: StoryMinute;
  ability: Ability;
  specialty?: Category;
}
export interface Change {
  source: string;
  at: StoryMinute;
  action: 'block' | 'release' | 'reinforce' | 'erase' | 'protect' | 'unprotect';
  target?: string;
}
export interface Fragment {
  id: string;
  owner: string;
  source: string; // acquisition event, not necessarily the underlying event
  learned: StoryMinute;
  category: Category;
  origin: 'observed' | 'heard' | 'inferred' | 'recorded';
  detail: string;
  gist?: string;
  protected?: boolean;
  private?: boolean;
  changes: Change[];
}

function check(condition: unknown, reason: string): asserts condition {
  if (!condition) throw new RangeError(reason);
}

const parameters: Record<Category,[number,number]> = {
  food: [0.1,0.5], conversation: [0.3,3], joke: [0.35,7],
  promise: [0.75,90], major: [0.9,180], rescue: [1,180],
};
export type Cue = 0 | 0.5 | 1;
export function precision(score: number): 'detail' | 'gist' | 'none' {
  return score >= .6 ? 'detail' : score >= .15 ? 'gist' : 'none';
}

// Never mutate the ledger on a read. Changes have their own story time and evidence.
export function recall(m: Fragment, profiles: Profile[], now: number, cue: Cue, ensure: typeof check = check) {
  ensure(Number.isSafeInteger(now) && now >= m.learned && [0,.5,1].includes(cue), 'BAD_TIME');
  const [importance, days] = parameters[m.category];
  let r=1, last=m.learned, permanent=Boolean(m.protected);
  const blocks = new Set<string>(), applied = new Set<string>();
  const changes = m.changes.filter(c=>c.at<=now);
  const points = [...new Set([m.learned, now, ...profiles.map(p=>p.from), ...changes.map(c=>c.at)])]
    .filter(t=>t>=m.learned && t<=now).sort((a,b)=>a-b);
  for (const t of points) {
    const p = profiles.filter(item=>item.from<=last).at(-1);
    ensure(p, 'BAD_PROFILE');
    const k = p.ability === 'specialist' && p.specialty === m.category ? 4 :
      p.ability === 'forgetful' && ['food','conversation','joke'].includes(m.category) ? .5 : 1;
    if (!permanent && p.ability !== 'perfect') r *= 2 ** (-(t-last)/(1440*days*k));
    last=t;
    for (const c of changes.filter(item=>item.at===t)) {
      const key = JSON.stringify([c.source,c.action,c.target]);
      if (applied.has(key)) continue;
      applied.add(key);
      switch (c.action) {
        case 'erase': return null;
        case 'block': blocks.add(c.source); break;
        case 'release': if (c.target) blocks.delete(c.target); break;
        case 'protect': permanent=true; break;
        case 'unprotect': permanent=false; break;
        // A gist cannot rebuild lost detail. Explicit rehearsal only for known details.
        case 'reinforce': if (!blocks.size && precision(r)==='detail') r+=.25*(1-r); break;
      }
    }
  }
  if (blocks.size) return null;
  const a=Math.min(1,r*(1+cue));
  const level=precision(a);
  return {r, effective:importance*r, a, level, text: level==='detail' ? m.detail : level==='gist' ? m.gist : undefined};
}

// Intervals that span a block or an ability change are evaluated at each boundary.
export function recallRange(m: Fragment, profiles: Profile[], lo: number, hi: number, cue: Cue, ensure: typeof check = check) {
  ensure(lo <= hi && lo >= m.learned, 'BAD_TIME');
  const times = [lo, hi, ...m.changes.map(c=>c.at), ...profiles.map(p=>p.from)]
    .flatMap(t=>[t-1,t]).filter(t=>t>=lo && t<=hi);
  const results=times.map(t=>recall(m,profiles,t,cue,ensure));
  if(results.some(r=>!r)) return null;
  return results.sort((a,b)=>a!.a-b!.a)[0];
}
