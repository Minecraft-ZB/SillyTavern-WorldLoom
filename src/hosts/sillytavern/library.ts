// Pack library: imported history packs are kept in the ST user's files folder
// (data/<user>/user/files/, inside ST's data directory, so Docker volumes and backups include it).
// The index lives in the extension settings (also under data/<user>/settings.json).
//
// M30.1a guarantees:
// - Structured 10-state pack probing (`inspectPackInLibrary`) distinguishing transient network/timeout/auth/5xx
//   from genuine HTTP 404 (`file_not_found`), `file_corrupted`, `hash_mismatch`, and `schema_outdated`.
// - NEVER evicts an existing library index entry on transient errors (401/403, 200 HTML login page, 429/5xx, timeout, offline).
import {
  aggregatePackProbeOutcomes,
  classifyHttpPackPayload,
  classifyPackFetchException,
  type PackLoadOutcome,
} from '../../core';
import { ctx } from './st';

export interface LibraryEntry { file: string; title: string; packId: string; version: string; hash: string; size: number; added: number }

/* eslint-disable @typescript-eslint/no-explicit-any */
function settingsObj(): { library?: LibraryEntry[] } {
  const es = ctx().extensionSettings as any;
  return es.canonEngine || (es.canonEngine = {});
}

export function listLibrary(): LibraryEntry[] {
  return [...(settingsObj().library || [])].sort((a, b) => b.added - a.added);
}

function headers(): Record<string, string> {
  const h = ctx().getRequestHeaders?.() || {};
  return { ...h, 'Content-Type': 'application/json' };
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

const safe = (s: string) => s.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 60) || 'pack';

function isBrowserOffline(): boolean {
  try {
    return typeof navigator !== 'undefined' && navigator.onLine === false;
  } catch {
    return false;
  }
}

function isLoginRedirect(r: Response): boolean {
  try {
    if (!r.redirected || !r.url) return false;
    return /\/(?:login|auth|signin|oauth)\b/i.test(new URL(r.url, 'http://localhost').pathname);
  } catch {
    return false;
  }
}

/** Probe a single stored pack path and return a structured 10-state `PackLoadOutcome` (0 mutations). */
export async function probeLibraryFile(file: string, expectedHash?: string): Promise<PackLoadOutcome> {
  const cleanUrl = '/' + String(file || '').replace(/^\/+/, '');
  let r: Response;
  try {
    r = await fetch(cleanUrl, {
      method: 'GET',
      cache: 'no-store',
      headers: ctx().getRequestHeaders?.() || {},
    });
  } catch (err) {
    const out = classifyPackFetchException(err, isBrowserOffline());
    return { ...out, file };
  }
  const ct = r.headers?.get?.('content-type') || null;
  const redirectedToLogin = isLoginRedirect(r);
  let bodyText = '';
  if (r.ok && !redirectedToLogin) {
    try {
      bodyText = await r.text();
    } catch (err) {
      const out = classifyPackFetchException(err, isBrowserOffline());
      return { ...out, file, httpStatus: r.status };
    }
  }
  return classifyHttpPackPayload({
    httpStatus: r.status,
    contentType: ct,
    redirectedToLogin,
    bodyText,
    expectedHash,
    file,
  });
}

async function checkExistingFileStatus(file: string, expectedHash: string): Promise<'valid' | 'confirmed_404' | 'transient_or_other'> {
  const probe = await probeLibraryFile(file, expectedHash);
  if (probe.status === 'ok') return 'valid';
  if (probe.status === 'file_not_found') return 'confirmed_404';
  return 'transient_or_other';
}

/** Save a validated pack. Same content (hash) is stored once; ONLY a confirmed 404 entry is replaced (transient errors never evict the index!). */
export async function saveToLibrary(text: string, meta: { title: string; packId: string; version: string; hash: string }): Promise<LibraryEntry> {
  const lib = settingsObj().library || [];
  const existing = lib.find((e) => e.hash === meta.hash);
  let existingConfirmedMissing = false;
  if (existing) {
    const st = await checkExistingFileStatus(existing.file, meta.hash);
    if (st === 'valid') return existing;
    existingConfirmedMissing = st === 'confirmed_404';
  }
  const name = `canon-pack-${safe(meta.packId)}-${safe(meta.version)}-${meta.hash.slice(0, 10)}.json`;
  const r = await fetch('/api/files/upload', { method: 'POST', headers: headers(), body: JSON.stringify({ name, data: toBase64(text) }) });
  if (!r.ok) {
    // Upload failed: NEVER delete `existing` beforehand! Keep the library index untouched.
    throw new Error(`Saving the pack to the SillyTavern files folder failed (HTTP ${r.status}): ${(await r.text()).slice(0, 200)}`);
  }
  const { path } = await r.json();
  const entry: LibraryEntry = { file: String(path), title: meta.title, packId: meta.packId, version: meta.version, hash: meta.hash, size: text.length, added: Date.now() };
  const baseList = existing && (existingConfirmedMissing || existing.file === entry.file)
    ? lib.filter((e) => e !== existing)
    : lib.filter((e) => e.file !== entry.file);
  settingsObj().library = [...baseList, entry];
  ctx().saveSettingsDebounced?.();
  return entry;
}

export async function loadFromLibrary(e: LibraryEntry): Promise<string> {
  const outcome = await probeLibraryFile(e.file);
  if (outcome.status === 'ok' && outcome.text !== null) return outcome.text;
  if (outcome.status === 'schema_outdated' && outcome.text !== null) return outcome.text;
  if (outcome.status === 'hash_mismatch' && outcome.text !== null) return outcome.text;
  if (outcome.status === 'file_not_found') {
    throw new Error(`本地资料包文件不存在（${e.file}, HTTP 404）。可重新导入原资料包文件找回。`);
  }
  if (outcome.status === 'auth_expired') {
    throw new Error(`读取资料包被拦截（登录已过期或权限不足：${e.file}）。请先重新登录酒馆后再重试，不要删除该条目。`);
  }
  if (outcome.transient) {
    throw new Error(`暂时无法读取资料包（${e.file}：${outcome.detail || outcome.status}）。原索引已保留，请检查网络或服务后重试，不要删除该条目。`);
  }
  throw new Error(`资料包文件损坏或无法解析（${e.file}：${outcome.detail || outcome.status}）。`);
}

/** Structured 10-state inspection across `ref.file` and any matching-hash library entries (0 mutations, 0 evictions). */
export async function inspectPackInLibrary(ref: { hash: string; file?: string }): Promise<PackLoadOutcome> {
  const candidates = [
    ref.file,
    ...(settingsObj().library || []).filter((e) => e.hash === ref.hash).map((e) => e.file),
  ].filter((f, i, a): f is string => !!f && a.indexOf(f) === i);
  if (candidates.length === 0) {
    return {
      status: 'file_not_found',
      text: null,
      detail: 'no packRef file and no matching hash in pack library',
      checkedSources: [],
      transient: false,
    };
  }
  const outcomes: PackLoadOutcome[] = [];
  for (const f of candidates) {
    const res = await probeLibraryFile(f, ref.hash);
    outcomes.push(res);
    if (res.status === 'ok') {
      return { ...res, checkedSources: candidates.slice(0, outcomes.length) };
    }
  }
  return aggregatePackProbeOutcomes(outcomes, candidates);
}

/** The engine's pack store: chats keep only a reference to their pack, the pack itself lives in the library. */
export const libraryPackStore = {
  save: async (text: string, meta: { title: string; packId: string; version: string; hash: string }) => ({ file: (await saveToLibrary(text, meta)).file }),
  inspect: async (ref: { hash: string; file?: string }): Promise<PackLoadOutcome> => inspectPackInLibrary(ref),
  load: async (ref: { hash: string; file?: string }): Promise<string | null> => {
    const out = await inspectPackInLibrary(ref);
    if (out.text !== null) return out.text;
    return null;
  },
};

/** Each pack's memo (core/runtime/memo.ts): one file beside the pack in the user's files folder, by the pack's hash. */
const memoName = (hash: string) => `canon-memo-${hash.slice(0, 16)}.json`;
const memoPath = (hash: string) => `user/files/${memoName(hash)}`;
export const libraryMemoStore = {
  load: async (hash: string): Promise<string | null> => {
    const r = await fetch('/' + memoPath(hash), { cache: 'no-store', headers: ctx().getRequestHeaders?.() || {} }).catch(() => null);
    return r?.ok ? await r.text() : null;
  },
  save: async (hash: string, text: string): Promise<void> => {
    const r = await fetch('/api/files/upload', { method: 'POST', headers: headers(), body: JSON.stringify({ name: memoName(hash), data: toBase64(text) }) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
  },
};

export async function removeFromLibrary(e: LibraryEntry): Promise<void> {
  await fetch('/api/files/delete', { method: 'POST', headers: headers(), body: JSON.stringify({ path: e.file }) }).catch(() => undefined);
  await fetch('/api/files/delete', { method: 'POST', headers: headers(), body: JSON.stringify({ path: memoPath(e.hash) }) }).catch(() => undefined);
  settingsObj().library = (settingsObj().library || []).filter((x) => x.hash !== e.hash);
  ctx().saveSettingsDebounced?.();
}
