// 本局设定 & M28.15 世界书时空形态自动路由 in SillyTavern's own World Info scan:
// The event hands extensions per-scan copies, so the lorebook files on disk and other chats are untouched.
import {
  detectLoreVariantGroups,
  isLoreVariantGroupTriggered,
  selectLoreVariantForState,
  textHash,
  trimFutureSpoilerLines,
  type LoreVariantGroup,
  type LoreVariantSourceEntry,
  type WorldAddition,
  type WorldOverride,
  type WorldVariantRoute,
} from '../../core';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** One lorebook scan with this game's overrides applied in place (the lists SillyTavern hands to
 *  extensions hold per-scan copies): replaced, enabled or disabled by book and uid while the original
 *  is the text they were written from, added entries joining the chat lore. */
export function applyLoreScan(
  lists: Record<string, any[]> | null | undefined,
  scan: { overrides: Map<string, WorldOverride>; additions: WorldAddition[] },
  template: Record<string, unknown>,
): { applied: number; stale: string[] } {
  let applied = 0;
  const stale: string[] = [];
  for (const arr of [lists?.globalLore, lists?.characterLore, lists?.chatLore, lists?.personaLore]) {
    if (!Array.isArray(arr)) continue;
    for (const e of arr) {
      const o = scan.overrides.get(`${e?.world}|${e?.uid}`);
      if (!o) continue;
      const raw = String(e.content || '');
      const normalized = raw.replace(/\r\n?/g, '\n');
      if (textHash(raw) !== o.originalHash && (normalized === raw || textHash(normalized) !== o.originalHash)) {
        stale.push(o.title);
        continue;
      }
      if (o.action === 'disable') {
        e.disable = true;
      } else if (o.action === 'enable') {
        e.disable = false;
        if (o.content) e.content = o.content;
      } else {
        e.content = o.content;
      }
      applied++;
    }
  }
  if (scan.additions.length && Array.isArray(lists?.chatLore)) {
    scan.additions.forEach((a, i) => lists!.chatLore.push({ ...template, uid: 990000 + i, world: 'Canon Engine 本局设定', key: [...a.keys], keysecondary: [], comment: a.title, content: a.content, disable: false, constant: !a.keys.length && !!a.edited && a.reason === '工作台确认', selective: false }));
  }
  return { applied, stale: [...new Set(stale)] };
}

export interface LoreVariantScanOptions {
  /** Whether automatic temporal routing is enabled (existing manual locks still honor routing when enabled). */
  enabled: boolean;
  /** Existing persisted routes for the current chat (`CampaignData.worldVariantRoutes`). */
  routes?: Record<string, WorldVariantRoute>;
  /** Current story year in this chat (if determinable). */
  currentYear?: number | null;
  /** Recent chat/prompt text used for lazy triggering of unrouted temporal groups. */
  triggerText?: string;
  /** Compact in-memory ledger context (occurrences + facts + relations) for 0-cost variant scoring. */
  ledgerContextText?: string;
  /** When true, future-year lines inside the selected entry are NOT trimmed. */
  spoilers?: boolean;
  /** `${book}|${uid}` keys owned by `worldSettings.overrides`; NEVER overwritten by variant routing. */
  protectedOverrideKeys?: ReadonlySet<string>;
  /** Optional observer receiving the freshly detected in-memory variant groups (never stored in browser storage). */
  onGroupsDetected?: (groups: LoreVariantGroup[]) => void;
  /** Optional callback fired when a lazy or refreshed auto route is resolved so the host can persist it to CampaignData. */
  onRouteResolved?: (route: WorldVariantRoute) => void;
  now?: number;
}

export interface LoreVariantScanResult {
  appliedGroups: number;
  newlyResolved: WorldVariantRoute[];
  trimmedCount: number;
  groups: LoreVariantGroup[];
}

/**
 * M28.15: Apply chat-scoped temporal variant routing strictly in memory on SillyTavern's per-scan
 * World Info copies (`WORLDINFO_ENTRIES_LOADED`).
 * - Never writes to disk lorebook files.
 * - Never overwrites entries in `protectedOverrideKeys` (`worldSettings.overrides`).
 * - Lazily resolves unrouted `temporal` groups only when triggered by `triggerText`.
 * - Honors `manual` locks permanently and leaves `preference` groups untouched unless manually locked.
 */
export function applyLoreVariantScan(
  lists: Record<string, any[]> | null | undefined,
  opts: LoreVariantScanOptions,
): LoreVariantScanResult {
  const rawArrays = [lists?.globalLore, lists?.characterLore, lists?.chatLore, lists?.personaLore].filter(Array.isArray) as any[][];
  const sourceEntries: LoreVariantSourceEntry[] = [];
  const rawByKey = new Map<string, any[]>();

  for (const arr of rawArrays) {
    for (const e of arr) {
      if (!e || e.uid === undefined || e.uid === null) continue;
      const book = String(e.world ?? e.book ?? '').trim();
      if (!book) continue;
      sourceEntries.push({
        book,
        uid: e.uid,
        title: String(e.comment ?? e.title ?? ''),
        keys: Array.isArray(e.key) ? e.key.map(String) : Array.isArray(e.keys) ? e.keys.map(String) : [],
        content: String(e.content ?? ''),
        disabled: Boolean(e.disable ?? e.disabled),
        constant: Boolean(e.constant),
        embedded: Boolean(e.embedded),
      });
      const k = `${book}|${e.uid}`;
      let bucket = rawByKey.get(k);
      if (!bucket) { bucket = []; rawByKey.set(k, bucket); }
      bucket.push(e);
    }
  }

  const groups = detectLoreVariantGroups(sourceEntries);
  opts.onGroupsDetected?.(groups);

  if (!opts.enabled || !groups.length) {
    return { appliedGroups: 0, newlyResolved: [], trimmedCount: 0, groups };
  }

  const curYear = typeof opts.currentYear === 'number' && Number.isFinite(opts.currentYear) ? Math.floor(opts.currentYear) : null;
  const triggerText = String(opts.triggerText || '');
  const ledgerText = String(opts.ledgerContextText || '');
  const spoilers = Boolean(opts.spoilers);
  const protectedKeys = opts.protectedOverrideKeys;
  const routes = opts.routes || {};
  const now = opts.now ?? Date.now();

  let appliedGroups = 0;
  let trimmedCount = 0;
  const newlyResolved: WorldVariantRoute[] = [];

  for (const group of groups) {
    if (!group.localRouteSupported) continue;
    const existing = routes[group.groupKey] ?? null;
    let activeRoute: WorldVariantRoute | null = null;

    if (existing) {
      const stillExists = group.variants.some((v) => String(v.uid) === String(existing.selectedUid));
      if (existing.mode === 'manual' && stillExists) {
        activeRoute = existing;
      } else if (existing.mode === 'auto' && stillExists && (existing.currentYear ?? null) === curYear) {
        activeRoute = existing;
      } else if (group.groupKind === 'temporal') {
        const res = selectLoreVariantForState(group, {
          currentYear: curYear,
          ledgerContextText: ledgerText,
          existingRoute: null,
          spoilers,
          now,
        });
        if (res.route) {
          activeRoute = res.route;
          const changed =
            String(res.route.selectedUid) !== String(existing.selectedUid)
            || (res.route.currentYear ?? null) !== (existing.currentYear ?? null)
            || res.route.reason !== existing.reason;
          if (changed) {
            newlyResolved.push(res.route);
            opts.onRouteResolved?.(res.route);
          }
        }
      }
    } else if (group.groupKind === 'temporal') {
      // Lazy trigger: skip unrouted temporal groups not mentioned in recent scene / trigger text
      if (!isLoreVariantGroupTriggered(group, triggerText)) continue;
      const res = selectLoreVariantForState(group, {
        currentYear: curYear,
        ledgerContextText: ledgerText,
        existingRoute: null,
        spoilers,
        now,
      });
      if (res.route) {
        activeRoute = res.route;
        newlyResolved.push(res.route);
        opts.onRouteResolved?.(res.route);
      }
    }

    if (!activeRoute) continue;

    let touched = false;
    for (const v of group.variants) {
      const k = `${v.book}|${v.uid}`;
      if (protectedKeys?.has(k)) continue;
      const targets = rawByKey.get(k);
      if (!targets?.length) continue;
      const isSelected = String(v.uid) === String(activeRoute.selectedUid);
      for (const raw of targets) {
        if (isSelected) {
          raw.disable = false;
          if (!spoilers && curYear !== null && activeRoute.trimSpoilers !== false) {
            const trimmed = trimFutureSpoilerLines(String(raw.content || ''), curYear, { spoilers });
            if (trimmed.trimmed) {
              raw.content = trimmed.content;
              trimmedCount++;
            }
          }
        } else {
          raw.disable = true;
        }
        touched = true;
      }
    }
    if (touched) appliedGroups++;
  }

  return { appliedGroups, newlyResolved, trimmedCount, groups };
}
