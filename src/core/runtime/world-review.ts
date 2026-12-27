import { markedLines } from './worldset';
import type { WorldChange, WorldCheckOut, WorldItem, WorldOverride } from './worldset';

/** Titles and model references can repeat or change across batches. Only source identity owns an edit. */
export function worldTarget(x: WorldItem | WorldOverride): string {
  return JSON.stringify(x.kind === 'lore' ? [x.kind, x.book, String(x.uid)] : [x.kind, x.target]);
}

const compact = (s: string) => s.normalize('NFKC').replace(/\s+/gu, '');

export const WORLD_EXCERPTS = '\nFor this read, text MUST copy a complete assertion verbatim from persona.description, including negations and conditions. Do not paraphrase, invent a claim, or use background_lore as evidence. Return an empty list when none.';
export const WORLD_REVIEW = '\nReturn each supplied ref exactly once. Do not change events or invent new facts. Only when additions_wanted is true, additions may copy a whole supplied change verbatim as content. Otherwise omit additions or use []. For a rename quote the old name in untrue.';
export const WORLD_PROOF = '\nCheck the actual replacement (including any new name). Reject any change that adds information not supported by the player changes. When agreeing copy the whole relevant change verbatim into change_says, separated by " / " if several.';

/** A substring alone can invert "X did not ..." by cutting out the qualifier. */
export function worldExcerpt(source: string, excerpt: string): boolean {
  const text = compact(excerpt);
  if (!text) return false;
  return [...source.split(/\r?\n/u), ...markedLines(source)].some(line => {
    const full = compact(line);
    if (full === text) return true;
    const sentences = full.split(/(?<=[。！？!?；;])/u);
    return sentences.includes(text);
  });
}

export function reviewRefs(items: WorldItem[], result: WorldCheckOut, complete: boolean): boolean {
  const remaining = new Set(items.map(it => it.ref));
  for (const r of result.items) if (!remaining.delete(r.ref)) return false;
  return !complete || !remaining.size;
}

export function supportedAddition(a: NonNullable<WorldCheckOut['additions']>[number], changes: WorldChange[]): boolean {
  return !!a.title.trim() && !!a.keys.length && a.keys.every(k => !!k.trim()) && !!a.content.trim()
    && changes.some(c => compact(c.text) === compact(a.content));
}

export function quotesChanges(answer: string, changes: string[], complete: boolean): boolean {
  const quotes = answer.split(' / ').map(compact);
  return quotes.every(q => /[\p{L}\p{N}]/u.test(q) && changes.some(c => complete ? compact(c) === q : compact(c).includes(q)));
}
