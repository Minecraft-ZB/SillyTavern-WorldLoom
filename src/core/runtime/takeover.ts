import type { Binding, CampaignData, SourceEntry, TakeoverScope } from './types';
import { earliestChange, type ReplayResult } from './replay';

export interface TakeoverReview {
  /** Only genuinely new messages, in selected order. Never include confirmed or skipped entries. */
  pending: SourceEntry[];
  divergence?: number;
}

/** The manifest is evidence of the last saved selection. Replay additionally knows about
 * completed checkpoints past that manifest, dependencies and the current branch. */
export function reviewTakeover(c: CampaignData, entries: SourceEntry[], result: ReplayResult): TakeoverReview {
  const skipped = new Set(c.binding.takeoverBaselineIds);
  const first = result.issue?.index ?? entries.length;
  const pending = entries.slice(first).filter(e => e.role !== 'system' && !skipped.has(e.messageId));
  const diff = earliestChange(c.manifest, entries);
  if (diff >= 0 && diff < c.manifest.length) return {pending, divergence: diff};
  if (!result.issue) return {pending};
  if (first < c.manifest.length || result.issue.status !== 'missing') return {pending, divergence: first};
  // A gap followed by already analysed history is an edit, not an appended suffix.
  // Look up by message ID too: another swipe / another content hash must not be skipped.
  const known = new Set<string>();
  for (const list of Object.values(c.interpretations)) {
    for (const item of Array.isArray(list) ? list : [list]) if (item?.messageId) known.add(item.messageId);
  }
  for (let i = first; i < entries.length; i++) {
    const e = entries[i];
    if (known.has(e.messageId) || skipped.has(e.messageId)) return {pending, divergence: first};
  }
  return {pending};
}

/** A skip decision can only extend the old baseline. Count story messages, not physical floors. */
export function takeoverSelection(previous: Binding | undefined, pending: SourceEntry[], scope: TakeoverScope, recent = 20) {
  const count = scope === 'latest' ? 0 : scope === 'full' ? pending.length
    : Math.min(pending.length, Math.max(1, Math.floor(Number.isFinite(recent) ? recent : 20)));
  const added = pending.slice(0, pending.length - count).map(e => e.messageId);
  const ids = [...new Set([...(previous?.takeoverBaselineIds ?? []), ...added])];
  return {
    count,
    added: added.length,
    fields: {
      takeoverScope: scope,
      ...(ids.length ? { takeoverBaselineIds: ids, takeoverSkipCount: ids.length } : {}),
    },
  };
}
