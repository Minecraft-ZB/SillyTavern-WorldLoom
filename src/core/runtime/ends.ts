// How long a fact the models record holds. A history pack says it for every effect (checked by a person); the facts
// the analysis records during play — what a reply shows, how an offscreen event turned out, what the player asserts —
// say it too, so a state of a moment (knocked out, in hospital, at the fair) ends by itself instead of staying for
// the rest of the game. The analysis gives each one with the fact; code reads it, and a missing or unreadable one is
// asked again of the same model in its own conversation (it knows the scene and what it recorded), only those, within
// the normal follow-up limit. Opt-in submissions require one complete, unambiguous answer.
import type { FactDelta, Id, Until } from '../domain/types';
import type { LoadedPack } from '../domain/pack';
import { EngineError } from '../domain/util';
import { isReferenceOnly } from '../domain/schedule';
import { callFollowUp, TASK_TAG, type ChatMsg, type ModelPort, type StructuredOpts } from './model';
import { UNTIL_RULE } from './prompts';

/** The ends the follow-up gives: {"ends": [{"n": 1, "until": ...}]}. */
interface EndsOut { ends: { n: number; until: unknown; why?: string }[] }

const UNIT: Record<string, number> = { m: 1, min: 1, mins: 1, minute: 1, minutes: 1, 分钟: 1, 分: 1, h: 60, hr: 60, hrs: 60, hour: 60, hours: 60, 小时: 60, 个小时: 60, d: 1440, day: 1440, days: 1440, 天: 1440, 日: 1440 };

function durationMinutes(n: number): Until | null {
  const minutes = Math.max(1, Math.round(n));
  return n > 0 && Number.isSafeInteger(minutes) ? { minutes } : null;
}

/** Only a complete quoted statement about this entity and this exact state can
 * override an estimate. Never infer an expiry from a nearby clock, another
 * actor's sentence, an instruction in a conditional, or a number alone. */
export function statedDuration(source: string, quote: string | undefined, actor: string, value: unknown): Until | null {
  if (!quote || !actor.trim() || typeof value !== 'string' || !value.trim()) return null;
  const canonical = (s: string) => s.normalize('NFKC').trim().replace(/[。.]$/u, '').replace(/\s+/gu, ' ');
  const piece = canonical(quote);
  if (!piece) return null;
  const matches = source.split(/\r?\n|。|\.(?=\s|$)/u).map(canonical).filter(line => line.includes(piece));
  if (matches.length !== 1) return null;
  const phrase = matches[0];
  const m = phrase.match(/(?:,?\s*(?:持续|维持|有效期为)|\s+for)\s*(\d+(?:\.\d+)?)\s*(分钟|个小时|小时|天|mins?|minutes?|hours?|hrs?|days?)$/iu);
  if (!m || !m.index) return null;
  const head = phrase.slice(0, m.index).replace(/\s+/gu, '');
  const who = canonical(actor).replace(/\s+/gu, ''), state = canonical(value).replace(/\s+/gu, '');
  const subject = [who + state, who + '进入' + state, who + 'is' + state].find(s => head === s);
  if (!subject || !piece.replace(/\s+/gu, '').startsWith(subject)) return null;
  return durationMinutes(Number(m[1]) * UNIT[m[2].toLowerCase()]);
}

/** A model's "until" as the engine keeps it, or null when it is missing or cannot be read: "lasting", minutes (also
 *  hours or days, as a number, "30m", "2小时", {"hours": 2}), or a canon event of the pack that is not over yet. */
export function readUntil(raw: unknown, pack: LoadedPack, isOpen: (eventId: Id) => boolean): Until | null {
  const mins = durationMinutes;
  const ev = (id: string): Until | null => (pack.events.has(id) && !isReferenceOnly(pack, id) && isOpen(id) ? { event: id } : null);
  if (raw == null) return null;
  if (typeof raw === 'number') return mins(raw);
  if (typeof raw === 'string') {
    const s = raw.trim();
    if (/^(lasting|permanent|forever|持续|永久|一直)$/i.test(s)) return 'lasting';
    const m = s.match(/^(\d+(?:\.\d+)?)\s*([a-z]+|分钟|分|个小时|小时|天|日)?$/i);
    if (m) { const f = m[2] ? UNIT[m[2].toLowerCase()] : 1; return f ? mins(Number(m[1]) * f) : null; }
    return ev(s);
  }
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    const o = raw as Record<string, unknown>;
    // No coercion of booleans, arrays or conflicting units into a number.
    if (Object.keys(o).length !== 1) return null;
    if (typeof o.event === 'string') return ev(o.event.trim());
    for (const [k, f] of [['minutes', 1], ['hours', 60], ['days', 1440]] as const) {
      const value = o[k];
      if (typeof value === 'number' || (typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim())))
        return mins(Number(value) * f);
    }
    if (o.until !== undefined && !(o.until && typeof o.until === 'object' && 'until' in o.until)) return readUntil(o.until, pack, isOpen);
  }
  return null;
}

/** A fact change that says how long it holds: a change of who belongs (add/remove) lasts by its nature; a value set
 *  needs its "until"; unset needs none. */
export const needsUntil = (op: string) => op === 'set';

/** One fact whose end the model is asked for: n, and how it reads in the question. */
export interface EndAsk { n: number; text: string }

/**
 * Asks the model, in the conversation where it recorded the facts, how long each of `items` holds; returns n -> end.
 * Answers it gives are kept round by round and only what is still missing is asked again (ROUNDS rounds, each with the
 * usual retries of an unreadable reply). What it cannot answer after all of them fails the turn: the analysis model
 * that recorded the facts is not working, and play does not go on with states that would never end.
 */
export async function askEnds(port: ModelPort, conversation: ChatMsg[], items: EndAsk[], read: (raw: unknown, n: number) => Until | null, opts: StructuredOpts & { what: string }): Promise<Map<number, Until>> {
  const guard = port.captureReactionRead?.();
  const got = new Map<number, Until>();
  let left = items;
  let lastErr = '';
  for (let round = 1; round <= ROUNDS && left.length; round++) {
    guard?.();
    const question = `${TASK_TAG('ends')}
${round > 1 ? 'Some of the items below still have no readable "until". ' : ''}These facts you recorded do not say how long they hold. For each item give "until" as in the rules: ${UNTIL_RULE}
Judge from the scene. Items:
${left.map((x) => `${x.n}. ${x.text.replace(/[\r\n]+/g, ' ')}`).join('\n')}
Reply with ONLY a JSON object {"ends":[{"n":1,"until":"lasting","why":"a few words"}]} with one entry for each of these items.`;
    try {
      const out = await callFollowUp<EndsOut>(port, 'ends', conversation, question, { ...opts, maxAttempts: 2, maxTokens: Math.min(4096, 200 + 60 * left.length) });
      guard?.();
      const remaining = new Set(left.map(x => x.n));
      if (!out.ends.every(e => remaining.delete(e.n)))
        throw new EngineError('invalid_model_json', '状态期限编号重复或不在本次问题中，未采用本次回答。');
      for (const e of out.ends) {
        const u = read(e.until, e.n);
        if (u) got.set(e.n, u);
        else lastErr = `item ${e.n}: unreadable "until" ${JSON.stringify(e.until)}`;
      }
      if (guard && (remaining.size || got.size !== items.length))
        throw new EngineError('invalid_model_json', '状态期限缺失、冲突或无法确认，已停止处理。请核对用量后再决定是否重试。');
    } catch (e) {
      if (guard) throw e; // a failed one-shot follow-up is not a new question
      // a provider that cannot be reached (after its own waits and retries) or a cancelled turn: nothing to ask again
      if (e instanceof EngineError && e.kind !== 'invalid_model_json') throw e;
      lastErr = (e as Error).message;
    }
    left = left.filter((x) => !got.has(x.n));
  }
  if (left.length) {
    throw new EngineError('invalid_model_json', `${opts.what}: the analysis model did not say how long ${left.length} recorded fact${left.length === 1 ? '' : 's'} hold${left.length === 1 ? 's' : ''} after ${ROUNDS} questions (${left.slice(0, 3).map((x) => x.text).join('; ')})${lastErr ? ` — last: ${lastErr}` : ''}. Retry the turn; if it keeps failing, the analysis connection is not answering properly.`);
  }
  return got;
}
const ROUNDS = 3;

/** The end of a delta as the engine applies it (a lasting one carries none). */
export function withUntil<T extends FactDelta>(d: T, u: Until | null | undefined): T {
  if (d.op !== 'set' || !u || u === 'lasting') return d;
  return { ...d, until: u };
}
