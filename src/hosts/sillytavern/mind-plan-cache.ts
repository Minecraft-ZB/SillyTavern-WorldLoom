// M28.11: Lightweight local-only 1-turn cache for latest turn's planMinds notes.
// Strictly keyed by per-account localStorage namespace (`canon-mind-plans.v1.<owner>`),
// never written to settings.json, chat .jsonl, exports, or PG, and validated strictly
// against (chatId, branchId, replay.fingerprint) on read so deletes/swipes/branches
// invalidate it immediately.

import type { PersistedTurnMindPlans } from '../../core';
import { account } from './world-files';

export const MIND_PLAN_STORAGE_PREFIX = 'canon-mind-plans.v1.';
const MAX_STORED_PLANS = 16;

function resolveOwner(owner?: string): string {
  if (owner !== undefined) return String(owner).trim();
  try {
    return String(account() || '').trim();
  } catch {
    return '';
  }
}

function safeStorage(storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>) {
  if (storage) return storage;
  try {
    return typeof globalThis !== 'undefined' && 'localStorage' in globalThis
      ? globalThis.localStorage
      : undefined;
  } catch {
    return undefined;
  }
}

export function mindPlanStorageKey(owner?: string): string {
  const clean = resolveOwner(owner) || 'default';
  return `${MIND_PLAN_STORAGE_PREFIX}${clean}`;
}

export function savePersistedMindPlans(
  snapshot: PersistedTurnMindPlans | null,
  owner?: string,
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
): boolean {
  const store = safeStorage(storage);
  if (!store) return false;
  const key = mindPlanStorageKey(owner);
  try {
    if (!snapshot || !snapshot.chatId || !snapshot.branchId || !snapshot.fingerprint || !snapshot.plans?.length) {
      store.removeItem(key);
      return true;
    }
    const payload: PersistedTurnMindPlans = {
      chatId: String(snapshot.chatId),
      branchId: String(snapshot.branchId),
      fingerprint: String(snapshot.fingerprint),
      plans: snapshot.plans.slice(0, MAX_STORED_PLANS).map((p) => {
        const innerVoice = typeof p.innerVoice === 'string'
          ? p.innerVoice.replace(/\s+/g, ' ').trim().slice(0, 400)
          : '';
        return {
          entityId: String(p.entityId),
          ...(innerVoice ? { innerVoice } : {}),
          wants: String(p.wants || '').slice(0, 400),
          move: String(p.move || '').slice(0, 400),
          ...(p.next ? { next: String(p.next).slice(0, 400) } : {}),
          hiddenThoughts: Array.isArray(p.hiddenThoughts)
            ? p.hiddenThoughts.slice(0, 8).map((x) => String(x || '').slice(0, 300)).filter(Boolean)
            : [],
          shownCues: Array.isArray(p.shownCues)
            ? p.shownCues.slice(0, 8).map((x) => String(x || '').slice(0, 300)).filter(Boolean)
            : [],
        };
      }),
    };
    store.setItem(key, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadPersistedMindPlans(
  owner?: string,
  storage?: Pick<Storage, 'getItem'>,
): PersistedTurnMindPlans | null {
  const store = storage ?? safeStorage();
  if (!store) return null;
  const key = mindPlanStorageKey(owner);
  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedTurnMindPlans> | null;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.chatId !== 'string' || !parsed.chatId ||
      typeof parsed.branchId !== 'string' || !parsed.branchId ||
      typeof parsed.fingerprint !== 'string' || !parsed.fingerprint ||
      !Array.isArray(parsed.plans) || parsed.plans.length === 0
    ) {
      return null;
    }
    return {
      chatId: parsed.chatId,
      branchId: parsed.branchId,
      fingerprint: parsed.fingerprint,
      plans: parsed.plans
        .filter((p) => p && typeof p.entityId === 'string' && p.entityId)
        .map((p) => {
          const innerVoice = typeof p.innerVoice === 'string'
            ? p.innerVoice.replace(/\s+/g, ' ').trim().slice(0, 400)
            : '';
          return {
            entityId: p.entityId,
            ...(innerVoice ? { innerVoice } : {}),
            wants: String(p.wants || ''),
            move: String(p.move || ''),
            ...(p.next ? { next: String(p.next) } : {}),
            hiddenThoughts: Array.isArray(p.hiddenThoughts) ? p.hiddenThoughts.map(String) : [],
            shownCues: Array.isArray(p.shownCues) ? p.shownCues.map(String) : [],
          };
        }),
    };
  } catch {
    return null;
  }
}
