// M28.9: Native SillyTavern auto-hide for archived earlier floors on enabled campaigns.
// Uses ST's own `is_system` hide flag (and optional `/scripts/chats.js` `hideChatMessageRange`
// when available) while strictly protecting unarchived baseline floors, genuine system messages,
// and the latest player message.
import type { CampaignData, CanonEngine } from '../../core';
import { ctx, isGenuineSystem, NS, type StHost } from './st';

/* eslint-disable @typescript-eslint/no-explicit-any */

export const DEFAULT_AUTO_HIDE_KEEP_FLOORS = 6;

/** Normalize `autoHideKeepFloors` to a non-negative integer (>= 0) with NO artificial upper cap. */
export function normalizeAutoHideKeepFloors(raw: unknown): number {
  if (raw === '' || raw === null || raw === undefined) return DEFAULT_AUTO_HIDE_KEEP_FLOORS;
  const n = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isFinite(n)) return DEFAULT_AUTO_HIDE_KEEP_FLOORS;
  return Math.max(0, Math.floor(n));
}

export interface AutoHidePlan {
  active: boolean;
  archivedBoundary: number;
  hiddenThrough: number;
  latestUserIndex: number;
  keepVisibleCount: number;
  toHide: number[];
  toUnhide: number[];
}

/** Collect the set of chat indices whose messages are truly archived in `campaign.manifest`
 *  (strictly excluding `role === 'system'` and `binding.takeoverBaselineIds`). */
export function collectArchivedIndices(
  chat: readonly any[],
  campaign: CampaignData | null | undefined,
): { archivedIndices: Set<number>; archivedBoundary: number } {
  const archivedIndices = new Set<number>();
  let archivedBoundary = -1;
  if (!campaign || !Array.isArray(chat) || chat.length === 0) {
    return { archivedIndices, archivedBoundary };
  }
  const manifest = Array.isArray(campaign.manifest) ? campaign.manifest : [];
  if (manifest.length === 0) return { archivedIndices, archivedBoundary };

  const baselineSkip = new Set<string>(campaign.binding?.takeoverBaselineIds ?? []);
  const archivedMids = new Set<string>();
  for (const entry of manifest) {
    if (!entry || typeof entry.messageId !== 'string' || !entry.messageId) continue;
    if (entry.role === 'system') continue;
    if (baselineSkip.has(entry.messageId)) continue;
    archivedMids.add(entry.messageId);
  }
  if (archivedMids.size === 0) return { archivedIndices, archivedBoundary };

  const claimedMids = new Set<string>();
  for (let i = 0; i < chat.length; i++) {
    const mid = chat[i]?.extra?.[NS]?.mid;
    if (typeof mid === 'string' && mid) claimedMids.add(mid);
  }

  for (let i = 0; i < chat.length; i++) {
    const m = chat[i];
    if (!m || isGenuineSystem(m)) continue;
    const mid = m?.extra?.[NS]?.mid;
    let matched = false;
    if (typeof mid === 'string' && mid) {
      matched = archivedMids.has(mid);
    } else if (i < manifest.length) {
      const posEntry = manifest[i];
      if (
        posEntry
        && posEntry.role !== 'system'
        && typeof posEntry.messageId === 'string'
        && archivedMids.has(posEntry.messageId)
        && !claimedMids.has(posEntry.messageId)
      ) {
        matched = true;
      }
    }
    if (matched) {
      archivedIndices.add(i);
      if (i > archivedBoundary) archivedBoundary = i;
    }
  }
  return { archivedIndices, archivedBoundary };
}

/** Pure boundary & delta computation for native auto-hide on an enabled campaign. */
export function computeAutoHidePlan(
  chat: readonly any[],
  campaign: CampaignData | null | undefined,
  keepVisibleCount: unknown = DEFAULT_AUTO_HIDE_KEEP_FLOORS,
): AutoHidePlan {
  const keep = normalizeAutoHideKeepFloors(keepVisibleCount);
  if (!campaign || campaign.enabled !== true || !Array.isArray(chat) || chat.length === 0) {
    return {
      active: false,
      archivedBoundary: -1,
      hiddenThrough: -1,
      latestUserIndex: -1,
      keepVisibleCount: keep,
      toHide: [],
      toUnhide: [],
    };
  }

  const { archivedIndices, archivedBoundary } = collectArchivedIndices(chat, campaign);
  let latestUserIndex = -1;
  for (let i = chat.length - 1; i >= 0; i--) {
    const m = chat[i];
    if (m && m.is_user === true && !isGenuineSystem(m)) {
      latestUserIndex = i;
      break;
    }
  }

  const hiddenThrough = archivedBoundary < 0
    ? -1
    : Math.max(-1, Math.min(archivedBoundary, chat.length - 1) - keep);

  const toHide: number[] = [];
  const toUnhide: number[] = [];
  for (let i = 0; i < chat.length; i++) {
    const m = chat[i];
    if (!m || isGenuineSystem(m)) continue;
    const isArchived = archivedIndices.has(i);
    const wasAutoHidden = Boolean(m?.extra?.[NS]?.autoHidden);
    if (isArchived && i <= hiddenThrough && i !== latestUserIndex) {
      if (!m.is_system) toHide.push(i);
    } else if (wasAutoHidden) {
      if (m.is_system === true) toUnhide.push(i);
    }
  }

  return {
    active: true,
    archivedBoundary,
    hiddenThrough,
    latestUserIndex,
    keepVisibleCount: keep,
    toHide,
    toUnhide,
  };
}

/** Compute indices of non-system story messages provably hidden by WorldLoom (`autoHidden === true`)
 *  that should be restored on unbind. Never guesses or touches genuine system messages or messages
 *  hidden manually by the player or another extension. */
export function computeUnbindRestoreIndices(
  chat: readonly any[],
  _campaign?: CampaignData | null,
): number[] {
  if (!Array.isArray(chat) || chat.length === 0) return [];
  const out: number[] = [];
  for (let i = 0; i < chat.length; i++) {
    const m = chat[i];
    if (!m || m.is_system !== true || isGenuineSystem(m)) continue;
    const wasAutoHidden = m?.extra?.[NS]?.autoHidden === true;
    if (wasAutoHidden) {
      out.push(i);
    }
  }
  return out;
}

/** Group sorted indices into contiguous `[start, end]` ranges. */
export function groupContiguousRanges(indices: readonly number[]): Array<[number, number]> {
  if (!indices.length) return [];
  const sorted = [...indices].sort((a, b) => a - b);
  const ranges: Array<[number, number]> = [];
  let start = sorted[0];
  let end = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i];
    if (cur === end) continue;
    if (cur === end + 1) {
      end = cur;
    } else {
      ranges.push([start, end]);
      start = cur;
      end = cur;
    }
  }
  ranges.push([start, end]);
  return ranges;
}

function syncMesDomFlag(index: number, hidden: boolean): void {
  if (typeof document === 'undefined') return;
  try {
    const el = document.querySelector<HTMLElement>(`#chat .mes[mesid="${index}"], .mes[mesid="${index}"]`);
    if (el) el.setAttribute('is_system', hidden ? 'true' : 'false');
  } catch { /* ignore in non-browser DOM */ }
}

type HideRangeFn = (start: number, end: number, unhide: boolean) => Promise<void> | void;

let chatsModuleLoaded = false;
let nativeHideRange: HideRangeFn | null = null;

async function resolveNativeHideRange(): Promise<HideRangeFn | null> {
  try {
    const c = ctx();
    if (typeof c?.hideChatMessageRange === 'function') {
      return c.hideChatMessageRange as HideRangeFn;
    }
  } catch { /* ignore */ }
  if (chatsModuleLoaded) return nativeHideRange;
  chatsModuleLoaded = true;
  if (typeof window === 'undefined' || typeof location === 'undefined' || !/^https?:$/i.test(location.protocol || '')) {
    return null;
  }
  try {
    const url = '/scripts/chats.js';
    const mod: any = await import(/* @vite-ignore */ url);
    if (typeof mod?.hideChatMessageRange === 'function') {
      nativeHideRange = mod.hideChatMessageRange as HideRangeFn;
    }
  } catch {
    nativeHideRange = null;
  }
  return nativeHideRange;
}

export interface AutoHideSyncResult {
  changed: boolean;
  hiddenCount: number;
  unhiddenCount: number;
  plan: AutoHidePlan;
}

/** Apply native `is_system` changes + DOM `.mes[mesid]` sync + non-blocking debounced chat save. */
export async function syncAutoHide(opts: {
  host: Pick<StHost, 'chatId' | 'isGroup' | 'getCampaign'> & { isWriter?: () => boolean };
  engine?: Pick<CanonEngine, 'campaign' | 'isBusy'> | null;
  keepVisibleCount: unknown;
  /** Skip calling ST's chat save (e.g., caller will immediately perform an atomic save). */
  skipSave?: boolean;
  /** Allow running even while engine.isBusy() is true (e.g., checkpoint inside backfill). */
  allowWhileBusy?: boolean;
}): Promise<AutoHideSyncResult> {
  const emptyPlan = computeAutoHidePlan([], null, opts.keepVisibleCount);
  let c: any;
  try { c = ctx(); } catch { return { changed: false, hiddenCount: 0, unhiddenCount: 0, plan: emptyPlan }; }
  const pinnedChatId = opts.host.chatId();
  if (!pinnedChatId || opts.host.isGroup()) {
    return { changed: false, hiddenCount: 0, unhiddenCount: 0, plan: emptyPlan };
  }
  if (opts.host.isWriter && !opts.host.isWriter()) {
    return { changed: false, hiddenCount: 0, unhiddenCount: 0, plan: emptyPlan };
  }
  if (!opts.allowWhileBusy && opts.engine?.isBusy?.()) {
    return { changed: false, hiddenCount: 0, unhiddenCount: 0, plan: emptyPlan };
  }
  const chat: any[] = Array.isArray(c?.chat) ? c.chat : [];
  const camp = opts.engine?.campaign?.() ?? opts.host.getCampaign();
  if (camp?.recoveryState?.status === 'unsaved') {
    return { changed: false, hiddenCount: 0, unhiddenCount: 0, plan: emptyPlan };
  }
  const plan = computeAutoHidePlan(chat, camp, opts.keepVisibleCount);
  if (!plan.active) {
    return { changed: false, hiddenCount: 0, unhiddenCount: 0, plan };
  }

  // Always keep existing rendered DOM attributes in sync for messages already matching state.
  if (plan.toHide.length === 0 && plan.toUnhide.length === 0) {
    return { changed: false, hiddenCount: 0, unhiddenCount: 0, plan };
  }

  // Resolve native helper BEFORE mutating `chat` so an async chat switch during dynamic import cannot pollute chat B.
  const hideRange = await resolveNativeHideRange();
  try { c = ctx(); } catch { return { changed: false, hiddenCount: 0, unhiddenCount: 0, plan: emptyPlan }; }
  const liveCamp = opts.engine?.campaign?.() ?? opts.host.getCampaign();
  if (
    opts.host.chatId() !== pinnedChatId
    || opts.host.isGroup()
    || (opts.host.isWriter && !opts.host.isWriter())
    || c?.chat !== chat
    || liveCamp !== camp
  ) {
    return { changed: false, hiddenCount: 0, unhiddenCount: 0, plan: emptyPlan };
  }

  // Stamp ownership marker on floors being hidden before native range helper or direct mutation.
  for (const idx of plan.toHide) {
    const m = chat[idx];
    if (!m) continue;
    if (!m.extra || typeof m.extra !== 'object') m.extra = {};
    if (!m.extra[NS] || typeof m.extra[NS] !== 'object') m.extra[NS] = {};
    m.extra[NS].autoHidden = true;
  }

  let usedNative = false;
  if (hideRange && !opts.skipSave) {
    try {
      for (const [start, end] of groupContiguousRanges(plan.toHide)) {
        if (opts.host.chatId() !== pinnedChatId || ctx()?.chat !== chat) break;
        await hideRange(start, end, false);
      }
      for (const [start, end] of groupContiguousRanges(plan.toUnhide)) {
        if (opts.host.chatId() !== pinnedChatId || ctx()?.chat !== chat) break;
        await hideRange(start, end, true);
      }
      usedNative = true;
    } catch {
      usedNative = false;
    }
  }

  if (opts.host.chatId() !== pinnedChatId || ctx()?.chat !== chat) {
    return { changed: false, hiddenCount: 0, unhiddenCount: 0, plan: emptyPlan };
  }

  // Direct fallback (and defensive post-check BEFORE deleting `autoHidden` so `isGenuineSystem` still sees `autoHidden === true` on user/non-swipe floors!).
  for (const idx of plan.toHide) {
    const m = chat[idx];
    if (m && !isGenuineSystem(m)) m.is_system = true;
    syncMesDomFlag(idx, true);
  }
  for (const idx of plan.toUnhide) {
    const m = chat[idx];
    if (m && !isGenuineSystem(m)) m.is_system = false;
    if (m?.extra?.[NS] && typeof m.extra[NS] === 'object') {
      delete m.extra[NS].autoHidden;
    }
    syncMesDomFlag(idx, false);
  }

  if (!opts.skipSave && !usedNative && opts.host.chatId() === pinnedChatId && (!opts.host.isWriter || opts.host.isWriter())) {
    try {
      if (typeof c?.saveChatDebounced === 'function') {
        c.saveChatDebounced();
      } else if (typeof c?.saveChat === 'function') {
        void Promise.resolve(c.saveChat()).catch(() => undefined);
      }
    } catch { /* non-blocking save must never break chat UX */ }
  }

  return {
    changed: true,
    hiddenCount: plan.toHide.length,
    unhiddenCount: plan.toUnhide.length,
    plan,
  };
}

export interface UnbindFloorRestorePlan {
  restoredIndices: number[];
  preservedHiddenIndices: number[];
  totalMessages: number;
  rollbackFloors: () => void;
}

/**
 * Prepare atomic floor unhide for `engine.unbindCampaign`:
 * - Restores ONLY floors provably hidden by WorldLoom (`m.extra?.[NS]?.autoHidden === true`).
 * - Records all other hidden floors (`preservedHiddenIndices`: genuine system messages + player/extension-hidden floors)
 *   so `StHost.saveVerified` can verify on disk that they remained hidden and undamaged.
 * - Provides `rollbackFloors()` in case disk save or read-back verification fails.
 */
export function prepareAutoHideRestoreForUnbind(campaign?: CampaignData | null): UnbindFloorRestorePlan {
  let c: any;
  try { c = ctx(); } catch {
    return { restoredIndices: [], preservedHiddenIndices: [], totalMessages: 0, rollbackFloors: () => {} };
  }
  const chat: any[] = Array.isArray(c?.chat) ? c.chat : [];
  const restoredIndices = computeUnbindRestoreIndices(chat, campaign);
  const restoredSet = new Set<number>(restoredIndices);
  const preservedHiddenIndices: number[] = [];
  for (let i = 0; i < chat.length; i++) {
    const m = chat[i];
    if (!m) continue;
    if (m.is_system === true && !restoredSet.has(i)) {
      preservedHiddenIndices.push(i);
    }
  }
  for (const idx of restoredIndices) {
    const m = chat[idx];
    if (!m || isGenuineSystem(m)) continue;
    m.is_system = false;
    if (m.extra?.[NS] && typeof m.extra[NS] === 'object') {
      delete m.extra[NS].autoHidden;
    }
    syncMesDomFlag(idx, false);
  }
  const rollbackFloors = () => {
    for (const idx of restoredIndices) {
      const m = chat[idx];
      if (!m || isGenuineSystem(m)) continue;
      m.is_system = true;
      if (!m.extra || typeof m.extra !== 'object') m.extra = {};
      if (!m.extra[NS] || typeof m.extra[NS] !== 'object') m.extra[NS] = {};
      m.extra[NS].autoHidden = true;
      syncMesDomFlag(idx, true);
    }
  };
  return {
    restoredIndices,
    preservedHiddenIndices,
    totalMessages: chat.length,
    rollbackFloors,
  };
}

/** Restore all WorldLoom-hidden story floors to `is_system = false` when unbinding a campaign.
 *  Pass `save: false` when the caller immediately persists via `await host.save()`. */
export function restoreAutoHideOnUnbind(opts: {
  campaign?: CampaignData | null;
  save?: boolean;
}): number[] {
  let c: any;
  try { c = ctx(); } catch { return []; }
  const chat: any[] = Array.isArray(c?.chat) ? c.chat : [];
  const indices = computeUnbindRestoreIndices(chat, opts.campaign);
  if (!indices.length) return [];
  for (const idx of indices) {
    const m = chat[idx];
    if (!m || isGenuineSystem(m)) continue;
    m.is_system = false;
    if (m.extra?.[NS] && typeof m.extra[NS] === 'object') {
      delete m.extra[NS].autoHidden;
    }
    syncMesDomFlag(idx, false);
  }
  if (opts.save !== false) {
    try {
      if (typeof c?.saveChatDebounced === 'function') c.saveChatDebounced();
      else if (typeof c?.saveChat === 'function') void Promise.resolve(c.saveChat()).catch(() => undefined);
    } catch { /* ignore */ }
  }
  return indices;
}

/** Re-apply current `chat[i].is_system` flags to `.mes[mesid]` nodes after ST renders more messages. */
export function syncAutoHideDomOnly(): void {
  if (typeof document === 'undefined') return;
  let c: any;
  try { c = ctx(); } catch { return; }
  const chat: any[] = Array.isArray(c?.chat) ? c.chat : [];
  if (!chat.length) return;
  if (typeof document.querySelectorAll === 'function') {
    const nodes = document.querySelectorAll<HTMLElement>('#chat > .mes[mesid], #chat .mes[mesid]');
    const seen = new Set<HTMLElement>();
    for (const el of Array.from(nodes)) {
      if (seen.has(el)) continue;
      seen.add(el);
      const raw = el.getAttribute?.('mesid');
      if (raw == null || raw === '') continue;
      const idx = Number(raw);
      if (!Number.isInteger(idx) || idx < 0 || idx >= chat.length) continue;
      const m = chat[idx];
      if (!m || isGenuineSystem(m) || !m.extra?.[NS]?.autoHidden) continue;
      const expected = Boolean(m.is_system) ? 'true' : 'false';
      if (el.getAttribute?.('is_system') !== expected) {
        el.setAttribute('is_system', expected);
      }
    }
    return;
  }
  // Minimal stub-DOM fallback when `querySelectorAll` is absent.
  for (let i = 0; i < chat.length; i++) {
    const m = chat[i];
    if (!m || isGenuineSystem(m)) continue;
    if (m.extra?.[NS]?.autoHidden) {
      syncMesDomFlag(i, Boolean(m.is_system));
    }
  }
}

// Coalesced non-blocking scheduler so burst events (reconcile + onChange + render) never race.
let syncInFlight = false;
let syncPendingArgs: {
  host: Pick<StHost, 'chatId' | 'isGroup' | 'getCampaign'> & { isWriter?: () => boolean };
  engine?: Pick<CanonEngine, 'campaign' | 'isBusy'> | null;
  getKeepCount: () => unknown;
  allowWhileBusy?: boolean;
  pinnedChatId: string | null;
  pinnedSessionId: string | null;
} | null = null;
let syncTimer: ReturnType<typeof setTimeout> | null = null;

async function drainAutoHideQueue(): Promise<void> {
  if (syncInFlight || !syncPendingArgs) return;
  const args = syncPendingArgs;
  syncPendingArgs = null;
  if (!args.pinnedChatId || args.host.chatId() !== args.pinnedChatId) {
    if (syncPendingArgs) void drainAutoHideQueue();
    return;
  }
  const curSession = (args.engine?.campaign?.() ?? args.host.getCampaign())?.sessionId ?? null;
  if (curSession !== args.pinnedSessionId) {
    if (syncPendingArgs) void drainAutoHideQueue();
    return;
  }
  syncInFlight = true;
  try {
    await syncAutoHide({
      host: args.host,
      engine: args.engine,
      keepVisibleCount: args.getKeepCount(),
      allowWhileBusy: args.allowWhileBusy,
    });
  } catch {
    /* auto-hide must never interrupt generation or UI */
  } finally {
    syncInFlight = false;
    if (syncPendingArgs) void drainAutoHideQueue();
  }
}

/** Schedule a coalesced, non-blocking auto-hide reconciliation pass. */
export function scheduleAutoHideSync(
  host: Pick<StHost, 'chatId' | 'isGroup' | 'getCampaign'> & { isWriter?: () => boolean },
  engine: Pick<CanonEngine, 'campaign' | 'isBusy'> | null | undefined,
  getKeepCount: () => unknown,
  opts?: { immediate?: boolean; allowWhileBusy?: boolean },
): void {
  const pinnedChatId = host.chatId();
  const pinnedSessionId = (engine?.campaign?.() ?? host.getCampaign())?.sessionId ?? null;
  syncPendingArgs = { host, engine, getKeepCount, allowWhileBusy: opts?.allowWhileBusy, pinnedChatId, pinnedSessionId };
  if (opts?.immediate) {
    if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; }
    void drainAutoHideQueue();
    return;
  }
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = null;
    void drainAutoHideQueue();
  }, 80);
}
