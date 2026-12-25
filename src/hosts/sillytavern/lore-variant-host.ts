// M28.15: Host-side pure in-memory cache and per-chat routing helpers for Worldbook Temporal Variant Router.
// Strict Shift-Left guarantees:
// - Pure in-memory cache; never uses browser persistent storage.
// - ZERO disk lorebook mutations (never writes back to source World Info files).
// - Persists per-chat routing choices strictly inside CampaignData.worldVariantRoutes via host.save().

import {
  detectLoreVariantGroups,
  formatTick,
  selectLoreVariantForState,
  type CampaignData,
  type CanonEngine,
  type LoreVariantGroup,
  type WorldVariantRoute,
} from '../../core';
import { ctx, type StHost } from './st';

/* eslint-disable @typescript-eslint/no-explicit-any */

const groupsByChat = new Map<string, LoreVariantGroup[]>();
const warmingByChat = new Map<string, Promise<LoreVariantGroup[]>>();
let quietSaveTimer: ReturnType<typeof setTimeout> | null = null;

function chatScopeKey(host: Pick<StHost, 'chatId'> | null | undefined, chatId?: string | null): string {
  const id = (chatId ?? host?.chatId?.() ?? '').trim();
  return id || '__active__';
}

/** Update the pure in-memory variant group index for the current chat (populated by WORLDINFO_ENTRIES_LOADED). */
export function cacheLoreVariantGroups(chatId: string | null | undefined, groups: LoreVariantGroup[]): void {
  const key = (chatId || '').trim() || '__active__';
  groupsByChat.set(key, groups);
}

/** Read synchronously cached variant groups for a chat (returns [] if not yet warmed). */
export function peekCachedLoreVariantGroups(chatId: string | null | undefined): LoreVariantGroup[] {
  const key = (chatId || '').trim() || '__active__';
  return groupsByChat.get(key) ?? [];
}

/** Clear in-memory variant group cache when switching chats (optionally scoped to one chatId). */
export function clearLoreVariantCache(chatId?: string | null): void {
  if (quietSaveTimer) {
    clearTimeout(quietSaveTimer);
    quietSaveTimer = null;
  }
  if (chatId) {
    const key = chatId.trim();
    if (key) {
      groupsByChat.delete(key);
      warmingByChat.delete(key);
    }
    return;
  }
  groupsByChat.clear();
  warmingByChat.clear();
}

/**
 * Read-only helper returning variant groups for the current chat:
 * prefers the in-memory index captured from WORLDINFO_ENTRIES_LOADED, falling back to
 * `host.lore.entries()` when no scan has fired yet (so Character Peek works immediately on chat load).
 */
export async function getLoreVariantGroupsForChat(
  host: Pick<StHost, 'chatId' | 'lore'> | null | undefined,
  chatId?: string | null,
): Promise<LoreVariantGroup[]> {
  if (!host) return [];
  const key = chatScopeKey(host, chatId);
  const cached = groupsByChat.get(key);
  if (cached) return cached;
  const inflight = warmingByChat.get(key);
  if (inflight) return inflight;

  const task = (async (): Promise<LoreVariantGroup[]> => {
    try {
      const entries = await host.lore.entries();
      const detected = detectLoreVariantGroups(entries);
      groupsByChat.set(key, detected);
      return detected;
    } catch {
      return [];
    } finally {
      warmingByChat.delete(key);
    }
  })();
  warmingByChat.set(key, task);
  return task;
}

/** Compute the current story year (4-digit or calendar year) from CampaignData binding & engine clock (0 cost). */
export function computeCurrentStoryYear(
  campaign: CampaignData | null | undefined,
  engine?: Pick<CanonEngine, 'current' | 'storyNow'> | null,
): number | null {
  if (!campaign) return null;
  const rawNow =
    typeof engine?.storyNow === 'function'
      ? engine.storyNow()
      : (engine?.current?.replay?.state?.clock?.lo ?? null);
  const nowTick = typeof rawNow === 'number' && Number.isFinite(rawNow) ? rawNow : (campaign.binding?.startTick ?? 0);

  const origin = campaign.binding?.originDate;
  if (origin && Number.isFinite(origin.y) && Number.isFinite(origin.m) && Number.isFinite(origin.d)) {
    const days = Math.floor(nowTick / 1440);
    const dt = new Date(0);
    dt.setUTCFullYear(origin.y, origin.m - 1, origin.d + days);
    const y = dt.getUTCFullYear();
    if (Number.isFinite(y) && y > 0) return y;
  }

  // Fallback: inspect formatted tick label or binding startLabel for an explicit 4-digit calendar year
  const label = `${formatTick(nowTick, origin || null)} ${campaign.binding?.startLabel || ''}`;
  const m = /(?<!\d)(1\d{3}|2\d{3})(?:\s*年|-(?:0[1-9]|1[0-2]))/.exec(label);
  if (m) return Number(m[1]);
  return null;
}

/** Gather compact in-memory ledger context (recent occurrences, entity facts & relations) for 0-cost variant scoring. */
export function buildLedgerVariantContext(engine: Pick<CanonEngine, 'current'> | null | undefined): string {
  const state = engine?.current?.replay?.state;
  const idx = engine?.current?.index;
  if (!state) return '';
  const parts: string[] = [];
  let chars = 0;
  const push = (s: string) => {
    const clean = s.replace(/\s+/g, ' ').trim();
    if (!clean || chars >= 3600) return;
    const take = clean.slice(0, Math.max(0, 3600 - chars));
    parts.push(take);
    chars += take.length + 1;
  };

  // Recent occurrences (newest first, bounded to 24)
  const occs = [...state.occurrences.values()]
    .sort((a, b) => (b.time?.lo ?? 0) - (a.time?.lo ?? 0) || (b.seq ?? 0) - (a.seq ?? 0))
    .slice(0, 24);
  for (const o of occs) {
    push(`${o.title} ${o.account}`);
  }

  // Latest active facts (status / condition / injury / location / alive)
  for (const [k, list] of state.facts.entries()) {
    if (!list.length || chars >= 3600) break;
    const sep = k.indexOf('|');
    const entId = k.slice(0, sep);
    const pred = k.slice(sep + 1);
    if (!/^(?:status|condition|injury|health|location|alive|title|role|affiliation)$/i.test(pred)) continue;
    const last = list[list.length - 1];
    if (!last || last.op === 'unset') continue;
    const name = idx ? idx.entityName(entId) : entId;
    push(`${name} ${pred}: ${Array.isArray(last.value) ? last.value.join(',') : String(last.value ?? '')}`);
  }

  // Recent relations
  for (const r of state.relations.slice(-12)) {
    if (chars >= 3600) break;
    const pNames = r.people.map((id) => (idx ? idx.entityName(id) : id)).join('与');
    push(`${pNames} ${r.bond || ''} ${r.quote || ''}`);
  }

  return parts.join('\n');
}

/** Collect recent non-system chat text (plus pending draft input if present) for lazy variant triggering. */
export function buildRecentTriggerText(host: Pick<StHost, 'readTranscript' | 'peekTranscript'> | null | undefined): string {
  const chunks: string[] = [];
  try {
    const entries = (host?.peekTranscript ? host.peekTranscript() : host?.readTranscript?.()) || [];
    const recent = entries.filter((e) => e.role !== 'system').slice(-6);
    for (const e of recent) {
      if (e.text) chunks.push(e.text.slice(-1600));
    }
  } catch { /* ignore */ }
  try {
    const c = ctx();
    const ta = typeof document !== 'undefined' ? document.querySelector<HTMLTextAreaElement>('#send_textarea') : null;
    if (ta?.value?.trim()) chunks.push(ta.value.trim().slice(-800));
    if (typeof c?.chat?.at === 'function') {
      const lastMes = c.chat.at(-1)?.mes;
      if (typeof lastMes === 'string' && lastMes && !chunks.some((x) => x.includes(lastMes.slice(0, 80)))) {
        chunks.push(lastMes.slice(-1200));
      }
    }
  } catch { /* ignore */ }
  return chunks.join('\n');
}

export function hasSemanticRouteChange(prev: WorldVariantRoute | undefined, next: WorldVariantRoute): boolean {
  if (!prev) return true;
  return String(prev.selectedUid) !== String(next.selectedUid)
    || prev.selectedLabel !== next.selectedLabel
    || prev.mode !== next.mode
    || (prev.currentYear ?? null) !== (next.currentYear ?? null)
    || Boolean(prev.trimSpoilers) !== Boolean(next.trimSpoilers);
}

/** Debounced non-blocking persistence for lazily discovered auto routes (never blocks generation, strictly target-pinned & writer-checked). */
export function scheduleQuietRouteSave(
  host: Pick<StHost, 'save' | 'isWriter' | 'captureTarget' | 'matchesTarget' | 'getCampaign' | 'chatId'> | null | undefined,
  engine?: Pick<CanonEngine, 'isBusy' | 'campaign'> | null,
): void {
  if (!host) return;
  if (typeof host.isWriter === 'function' && !host.isWriter()) return;
  const pinned = typeof host.captureTarget === 'function' ? host.captureTarget() : { chatId: host.chatId?.() ?? null };
  const expectedCamp = engine?.campaign?.() ?? host.getCampaign?.() ?? null;
  if (!expectedCamp) return;
  if (quietSaveTimer) clearTimeout(quietSaveTimer);
  quietSaveTimer = setTimeout(() => {
    quietSaveTimer = null;
    if (typeof host.isWriter === 'function' && !host.isWriter()) return;
    if (engine?.isBusy?.()) return;
    if (typeof host.matchesTarget === 'function' && !host.matchesTarget(pinned)) return;
    if (pinned.chatId && host.chatId?.() !== pinned.chatId) return;
    const curCamp = engine?.campaign?.() ?? host.getCampaign?.() ?? null;
    if (curCamp !== expectedCamp) return;
    void host.save().catch((e) => console.warn('[CanonEngine] lore variant route save failed', e));
  }, 450);
}

/**
 * Host action for Character Peek: manually lock a specific variant UID for the current chat
 * (`mode: 'manual'`), or restore automatic routing (`selection === 'auto'`), persisting strictly
 * into `CampaignData.worldVariantRoutes` via target-pinned `host.save()` (zero disk lorebook writes).
 */
export async function setLoreVariantSelection(
  engine: CanonEngine | null | undefined,
  host: StHost | null | undefined,
  groupKey: string,
  selection: string | number | 'auto',
  onUpdated?: () => void,
): Promise<{ ok: boolean; label?: string; mode?: 'auto' | 'manual' | 'disk'; reason?: string }> {
  const campaign = engine?.campaign();
  if (!engine || !host || !campaign) return { ok: false };
  if (typeof host.isWriter === 'function' && !host.isWriter()) {
    return { ok: false, reason: '当前标签页处于只读状态（另一标签页正在占用本局），请切回主标签页修改。' };
  }
  if (engine.isBusy?.()) {
    return { ok: false, reason: '本局正在生成或处理中，请稍后再试。' };
  }
  const pinned = typeof host.captureTarget === 'function' ? host.captureTarget() : { chatId: host.chatId() };

  const groups = await getLoreVariantGroupsForChat(host);
  if (
    (typeof host.isWriter === 'function' && !host.isWriter())
    || engine.isBusy?.()
    || engine.campaign() !== campaign
    || (typeof host.matchesTarget === 'function' ? !host.matchesTarget(pinned) : host.chatId() !== pinned.chatId)
  ) {
    return { ok: false, reason: '等待期间聊天、存档或写入权限已变化，已取消本次变更。' };
  }
  const group = groups.find((g) => g.groupKey === groupKey);
  if (!group) return { ok: false };

  const currentYear = computeCurrentStoryYear(campaign, engine);
  const ledgerContextText = buildLedgerVariantContext(engine);
  const spoilers = Boolean(campaign.uiPreferences?.spoilers);
  const prevRoutesHadObj = campaign.worldVariantRoutes !== undefined;
  const routes = (campaign.worldVariantRoutes ??= {});
  const prevEntry = routes[groupKey];

  const rollback = () => {
    if (!prevRoutesHadObj && Object.keys(routes).length <= 1 && prevEntry === undefined) {
      delete campaign.worldVariantRoutes;
    } else if (prevEntry !== undefined) {
      routes[groupKey] = prevEntry;
    } else {
      delete routes[groupKey];
    }
  };

  if (selection === 'auto') {
    if (group.groupKind === 'preference') {
      if (prevEntry === undefined) {
        return { ok: true, mode: 'disk', reason: '已恢复原书默认选择' };
      }
      delete routes[groupKey];
      try {
        await host.save();
      } catch (e) {
        rollback();
        throw e;
      }
      onUpdated?.();
      return { ok: true, mode: 'disk', reason: '已恢复原书默认选择' };
    }
    const res = selectLoreVariantForState(group, {
      currentYear,
      ledgerContextText,
      existingRoute: null,
      spoilers,
    });
    if (res.route) {
      if (!hasSemanticRouteChange(prevEntry, res.route)) {
        return { ok: true, label: res.route.selectedLabel, mode: 'auto', reason: res.reason };
      }
      routes[groupKey] = res.route;
    } else {
      if (prevEntry === undefined) {
        return { ok: true, mode: 'disk', reason: res.reason };
      }
      delete routes[groupKey];
    }
    try {
      await host.save();
    } catch (e) {
      rollback();
      throw e;
    }
    onUpdated?.();
    return {
      ok: true,
      label: res.route?.selectedLabel,
      mode: res.route ? 'auto' : 'disk',
      reason: res.reason,
    };
  }

  const chosen = group.variants.find((v) => String(v.uid) === String(selection));
  if (!chosen) return { ok: false };

  const label = chosen.parsed.variantLabel || chosen.parsed.baseName || chosen.title;
  const route: WorldVariantRoute = {
    groupKey: group.groupKey,
    characterName: group.characterName,
    book: group.book,
    selectedUid: chosen.uid,
    selectedLabel: label,
    mode: 'manual',
    reason: `已在本局手动锁定「${label}」（仅本局内存生效，不改动原世界书）`,
    updatedAt: Date.now(),
    currentYear,
    trimSpoilers: !spoilers,
  };
  if (!hasSemanticRouteChange(prevEntry, route)) {
    return { ok: true, label, mode: 'manual', reason: route.reason };
  }
  routes[groupKey] = route;
  try {
    await host.save();
  } catch (e) {
    rollback();
    throw e;
  }
  onUpdated?.();
  return { ok: true, label, mode: 'manual', reason: route.reason };
}
