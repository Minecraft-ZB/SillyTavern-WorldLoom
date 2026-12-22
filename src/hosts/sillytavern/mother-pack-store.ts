// Global account-isolated Mother World Pack library:
//   - Server-First truth: SillyTavern / Luker account `user/files/` (`canon-mother-index-v1.json` +
//     per-pack `canon-mother-pack-<safeId>-<hash10>.json`), never writing pack bodies into `settings.json`.
//   - Local IndexedDB (`canon-mother-packs-v1`): read-through acceleration cache + offline fallback,
//     with automatic one-time idempotent legacy migration to server on first access.
import {
  CONVERGENCE_WORLD_PREFIX_RE,
  DEFAULT_WORLD_COLORS,
  getLang,
  newId,
  parseOriginLabel,
  validatePackText,
  type CanonPack,
  type LintIssue,
  type LoadedPack,
} from '../../core';
import { loadFromLibrary, type LibraryEntry } from './library';
import {
  deleteUserFile,
  isUserFileStoreAvailable,
  readUserJsonFile,
  readUserTextFile,
  withUserFileLock,
  writeUserJsonFile,
  writeUserTextFile,
} from './user-file-store';
import { account } from './world-files';

export const MOTHER_PACK_DB_NAME = 'canon-mother-packs-v1';
export const MOTHER_PACK_STORE_NAME = 'packs';
export const MOTHER_INDEX_FILE = 'canon-mother-index-v1.json';

const MOTHER_PACK_DB_VERSION = 1;
const INDEX_BY_OWNER = 'byOwner';
const INDEX_BY_OWNER_HASH = 'byOwnerHash';
const VALID_SOURCE_KINDS = new Set<MotherPackSourceKind>(['current', 'library', 'upload', 'studio', 'split']);
const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const WINDOWS_RESERVED_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const MAX_REPORTED_ERRORS = 20;

export type MotherPackSourceKind = 'current' | 'library' | 'upload' | 'studio' | 'split';

export interface MotherWorldPackMeta {
  id: string;
  owner: string;
  hash: string;
  packId: string;
  version: string;
  title: string;
  language: string;
  size: number;
  entityCount: number;
  eventCount: number;
  coverageStart: number;
  coverageEnd: number;
  coverageLabel: string;
  originLabel: string;
  colorHex: string;
  tags: string[];
  sourceKind: MotherPackSourceKind;
  splitKey?: string;
  splitSourceBook?: string;
  isMergedMultiWorld?: boolean;
  worldCount?: number;
  savedAt: number;
  updatedAt: number;
}

export interface MotherWorldPackRecord extends MotherWorldPackMeta {
  packText: string;
}

export interface MotherPackSaveOptions {
  title?: string;
  colorHex?: string;
  tags?: string[];
  sourceKind?: MotherPackSourceKind;
  splitKey?: string;
  splitSourceBook?: string;
  onSplitConflict?: 'overwrite' | 'save_as';
  owner?: string;
}

export type MotherPackSaveResult =
  | { ok: true; meta: MotherWorldPackMeta; deduplicated: boolean; overwritten?: boolean }
  | { ok: false; errors: string[] };

interface StoredMotherPackRecord extends MotherWorldPackRecord {
  storageKey: string;
}

interface ServerMotherPackIndex {
  version: 1;
  updatedAt: number;
  items: MotherWorldPackMeta[];
}

// In-memory fallback used in Node test environments or when IndexedDB is unavailable/blocked (e.g. private mode).
const memoryFallback = new Map<string, StoredMotherPackRecord>();
let failedIdbRef: IDBFactory | null = null;
// One-time per-session legacy IndexedDB -> server migration tracking (keyed by owner).
const migratedOwners = new Set<string>();
const migratingByOwner = new Map<string, Promise<void>>();

/** Deterministic, single-segment safe server filename for a mother pack body. */
export function motherPackBodyFileName(id: string, hash: string): string {
  const safeId = String(id || 'mp').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 48) || 'mp';
  const hash10 = String(hash || '').replace(/[^a-zA-Z0-9]+/g, '').slice(0, 10) || '0000000000';
  return `canon-mother-pack-${safeId}-${hash10}.json`;
}

function makeStorageKey(owner: string, id: string): string {
  return `${owner}:${id}`;
}

function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

function isValidColorHex(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR_RE.test(value.trim());
}

function sanitizeSourceKind(value: unknown): MotherPackSourceKind {
  return typeof value === 'string' && VALID_SOURCE_KINDS.has(value as MotherPackSourceKind)
    ? (value as MotherPackSourceKind)
    : 'upload';
}

function sanitizeTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of tags) {
    if (typeof item !== 'string') continue;
    const cleaned = item.trim();
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    out.push(cleaned);
  }
  return out;
}

const MINUTES_PER_DAY = 1440;

function tickToUtcDateParts(tick: number, origin: { y: number; m: number; d: number }): { y: number; m: number; d: number } {
  const day = Math.floor(tick / MINUTES_PER_DAY);
  const dt = new Date(0);
  dt.setUTCFullYear(origin.y, origin.m - 1, origin.d);
  dt.setUTCHours(0, 0, 0, 0);
  dt.setUTCDate(dt.getUTCDate() + day);
  return {
    y: dt.getUTCFullYear(),
    m: dt.getUTCMonth() + 1,
    d: dt.getUTCDate(),
  };
}

function pad4Year(y: number): string {
  return y < 0 ? `-${String(-y).padStart(4, '0')}` : String(y).padStart(4, '0');
}

function pad2Num(n: number): string {
  return String(Math.abs(Math.trunc(n))).padStart(2, '0');
}

function formatReadableEndpoint(
  tick: number,
  origin: { y: number; m: number; d: number },
  spanDays: number,
  en: boolean,
): string {
  const p = tickToUtcDateParts(tick, origin);
  // Ancient early-calendar points (year <= 99, e.g. AD 1) are clearest as "0001年" / "Year 0001"
  if (p.y >= 1 && p.y <= 99 && spanDays >= 365 * 5) {
    return en ? `Year ${pad4Year(p.y)}` : `${pad4Year(p.y)}年`;
  }
  if (p.y <= 0) {
    // Handle -1-minute coverage padding that wrapped AD 0001-01-01 00:00 back to Year 0 Dec 31
    const nextDay = tickToUtcDateParts(tick + MINUTES_PER_DAY, origin);
    if (nextDay.y === 1 && nextDay.m === 1 && nextDay.d === 1) {
      return en ? 'Year 0001' : '0001年';
    }
    const bceYear = 1 - p.y;
    return en ? `${bceYear} BCE` : `公元前${bceYear}年`;
  }
  if (spanDays >= 60) {
    return `${pad4Year(p.y)}-${pad2Num(p.m)}`;
  }
  return `${pad4Year(p.y)}-${pad2Num(p.m)}-${pad2Num(p.d)}`;
}

/**
 * Format a human-readable time-range label for mother-world library cards (never raw machine codes
 * like `0-12-31 00:00 (D-737625)` or `D-1 23:59 – D1 23:59`).
 */
export function formatHumanCoverageLabel(input: {
  start: number;
  end: number;
  originLabel?: string | null;
  eventCount?: number;
  eventStart?: number | null;
  eventEnd?: number | null;
  en?: boolean;
}): string {
  const en = input.en ?? (getLang() === 'en');
  const sandboxText = en ? 'No preset timeline (sandbox)' : '无预设时间线（纯沙盒）';
  const eventCount = typeof input.eventCount === 'number' && Number.isFinite(input.eventCount) ? input.eventCount : -1;

  // Prefer actual dated event bounds when available (eliminates artificial `minEventLo - 1` Dec-31 wrap!)
  const hasEventBounds =
    typeof input.eventStart === 'number'
    && typeof input.eventEnd === 'number'
    && Number.isFinite(input.eventStart)
    && Number.isFinite(input.eventEnd);
  let lo = hasEventBounds ? Math.min(input.eventStart!, input.eventEnd!) : input.start;
  let hi = hasEventBounds ? Math.max(input.eventStart!, input.eventEnd!) : input.end;

  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return sandboxText;
  if (lo > hi) [lo, hi] = [hi, lo];
  const origin = parseOriginLabel(input.originLabel || undefined);
  const spanMinutes = hi - lo;
  const spanDays = spanMinutes / MINUTES_PER_DAY;

  if (eventCount === 0) {
    // 0 dated/authored events: pure sandbox unless a substantial real calendar coverage (> 7 days) was explicitly authored
    if (!origin || spanDays <= 7) return sandboxText;
  }

  if (!origin) {
    // Relative-day packs with <= 2 days span and very few events (e.g. D-1 23:59 – D1 23:59 sandbox shells)
    if (spanDays <= 2 && eventCount <= 1) return sandboxText;
    const d0 = Math.floor(lo / MINUTES_PER_DAY);
    const d1 = Math.floor(hi / MINUTES_PER_DAY);
    if (d0 === d1) return en ? `Day ${d0}` : `第 ${d0} 天`;
    return en ? `Day ${d0} – Day ${d1}` : `第 ${d0} 天 ～ 第 ${d1} 天`;
  }

  // Compensate for legacy `minEventLo - 1` padding on Year-0 Dec-31 when stored without eventStart
  const loParts = tickToUtcDateParts(lo, origin);
  if (loParts.y === 0 && loParts.m === 12 && loParts.d === 31 && hi - lo > MINUTES_PER_DAY) {
    lo += MINUTES_PER_DAY;
  }
  const a = formatReadableEndpoint(lo, origin, spanDays, en);
  const b = formatReadableEndpoint(hi, origin, spanDays, en);
  return a === b ? a : `${a} ～ ${b}`;
}

/** Detect whether a CanonPack JSON is already a merged multi-world convergence pack. */
export function detectMergedMultiWorldPack(pack: CanonPack | null | undefined, rawJson?: string): {
  isMergedMultiWorld: boolean;
  worldCount: number;
} {
  if (!pack || typeof pack !== 'object') {
    return { isMergedMultiWorld: false, worldCount: 1 };
  }
  const worldKeys = new Set<string>();
  const scanId = (id: unknown) => {
    if (typeof id !== 'string') return;
    const m = CONVERGENCE_WORLD_PREFIX_RE.exec(id);
    if (m && m[1] && m[1] !== 'conv' && m[1] !== 'cross') {
      worldKeys.add(m[1]);
    }
  };
  for (const e of pack.entities || []) scanId(e.id);
  for (const ev of pack.events || []) scanId(ev.id);

  // Also check optional embedded convergence metadata if present in raw JSON
  let embeddedWorlds = 0;
  const maybeConv = (pack as unknown as { convergence?: { worlds?: unknown[] } }).convergence;
  if (maybeConv && Array.isArray(maybeConv.worlds) && maybeConv.worlds.length >= 2) {
    embeddedWorlds = maybeConv.worlds.length;
  } else if (rawJson && rawJson.includes('"convergence"')) {
    try {
      const parsed = JSON.parse(rawJson) as { convergence?: { worlds?: unknown[] } };
      if (parsed?.convergence && Array.isArray(parsed.convergence.worlds) && parsed.convergence.worlds.length >= 2) {
        embeddedWorlds = parsed.convergence.worlds.length;
      }
    } catch {
      // ignore parse fallback
    }
  }

  const pid = String(pack.pack_id || '');
  const convMatch = /(?:__|_)conv_([a-z0-9_]+)/.exec(pid);
  const hasConvPackId = Boolean(convMatch);
  let idCount = 1;
  if (convMatch) {
    const tail = convMatch[1] || '';
    const keys = tail.split('_').filter((k) => k.length >= 2);
    idCount = Math.max(2, 1 + keys.length);
  }
  const prefixedCount = worldKeys.size > 0 ? 1 + worldKeys.size : 1;
  const worldCount = Math.max(embeddedWorlds, prefixedCount, hasConvPackId ? idCount : 1);
  const isMergedMultiWorld = worldCount >= 2 || hasConvPackId;
  return { isMergedMultiWorld, worldCount };
}

/** Check whether a MotherWorldPackMeta represents an already-merged multi-world pack (legacy IDB safe). */
export function isMotherMetaMergedMultiWorld(meta: Pick<MotherWorldPackMeta, 'packId' | 'isMergedMultiWorld' | 'worldCount'>): boolean {
  if (meta.isMergedMultiWorld === true) return true;
  if (typeof meta.worldCount === 'number' && meta.worldCount >= 2) return true;
  return /(?:__|_)conv_[a-z0-9_]+/.test(String(meta.packId || ''));
}

export interface DeduplicatedStLibraryEntry {
  entry: LibraryEntry;
  duplicateCount: number;
  isMergedMultiWorld: boolean;
}

/** Deduplicate ST pack library entries by content hash (keeping the newest `added` entry) and tag merged packs. */
export function deduplicateStLibraryEntries(entries: readonly LibraryEntry[]): DeduplicatedStLibraryEntry[] {
  if (!Array.isArray(entries) || entries.length === 0) return [];
  const byKey = new Map<string, { entry: LibraryEntry; count: number }>();
  for (const item of entries) {
    if (!item || typeof item !== 'object') continue;
    const hashKey = typeof item.hash === 'string' && item.hash.trim()
      ? `h:${item.hash.trim().toLowerCase()}`
      : `f:${String(item.packId || item.title || item.file || '').trim().toLowerCase()}:${item.size || 0}`;
    const existing = byKey.get(hashKey);
    if (!existing) {
      byKey.set(hashKey, { entry: item, count: 1 });
    } else {
      existing.count++;
      const curAdded = Number(item.added || 0);
      const prevAdded = Number(existing.entry.added || 0);
      if (curAdded > prevAdded) {
        existing.entry = item;
      }
    }
  }
  return [...byKey.values()]
    .sort((a, b) => (Number(b.entry.added || 0) - Number(a.entry.added || 0)) || String(a.entry.title || '').localeCompare(String(b.entry.title || '')))
    .map(({ entry, count }) => ({
      entry,
      duplicateCount: count,
      isMergedMultiWorld: /(?:__|_)conv_[a-z0-9_]+/.test(String(entry.packId || '')) || /\s×\s/.test(String(entry.title || '')),
    }));
}

function formatCoverageLabelFromLoaded(loaded: LoadedPack, originLabel: string): string {
  let evStart: number | null = null;
  let evEnd: number | null = null;
  for (const te of loaded.timeIndex) {
    if (!Number.isFinite(te.lo)) continue;
    if (evStart === null || te.lo < evStart) evStart = te.lo;
    const hi = Number.isFinite(te.hi) ? te.hi : te.lo;
    if (evEnd === null || hi > evEnd) evEnd = hi;
  }
  return formatHumanCoverageLabel({
    start: loaded.coverage.start,
    end: loaded.coverage.end,
    originLabel,
    eventCount: loaded.pack.events.length,
    eventStart: evStart,
    eventEnd: evEnd,
  });
}

function normalizeStoredCoverageLabel(rec: Pick<MotherWorldPackMeta, 'coverageStart' | 'coverageEnd' | 'coverageLabel' | 'originLabel' | 'eventCount'>): string {
  const raw = String(rec.coverageLabel || '').trim();
  const looksMachine =
    !raw
    || /\(D-?\d+\)/.test(raw)
    || /\bD-?\d+\s+\d{2}:\d{2}/.test(raw)
    || /^0-12-31\b/.test(raw)
    || /^\d{1,4}-\d{2}-\d{2}\s+\d{2}:\d{2}\s*[–-]\s*\d{1,4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(raw);
  if (!looksMachine) return raw;
  return formatHumanCoverageLabel({
    start: rec.coverageStart,
    end: rec.coverageEnd,
    originLabel: rec.originLabel,
    eventCount: rec.eventCount,
  });
}

function toMeta(rec: StoredMotherPackRecord | MotherWorldPackRecord | MotherWorldPackMeta): MotherWorldPackMeta {
  const isMerged = isMotherMetaMergedMultiWorld(rec);
  return {
    id: rec.id,
    owner: rec.owner,
    hash: rec.hash,
    packId: rec.packId,
    version: rec.version,
    title: rec.title,
    language: rec.language,
    size: rec.size,
    entityCount: rec.entityCount,
    eventCount: rec.eventCount,
    coverageStart: rec.coverageStart,
    coverageEnd: rec.coverageEnd,
    coverageLabel: normalizeStoredCoverageLabel(rec),
    originLabel: rec.originLabel,
    colorHex: rec.colorHex,
    tags: [...rec.tags],
    sourceKind: rec.sourceKind,
    ...(typeof rec.splitKey === 'string' && rec.splitKey.trim() ? { splitKey: rec.splitKey.trim() } : {}),
    ...(typeof rec.splitSourceBook === 'string' && rec.splitSourceBook.trim() ? { splitSourceBook: rec.splitSourceBook.trim() } : {}),
    ...(isMerged ? { isMergedMultiWorld: true } : {}),
    ...(typeof rec.worldCount === 'number' && rec.worldCount >= 2 ? { worldCount: rec.worldCount } : {}),
    savedAt: rec.savedAt,
    updatedAt: rec.updatedAt,
  };
}

function sanitizeServerMeta(raw: unknown, effectiveOwner: string): MotherWorldPackMeta | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' ? r.id.trim() : '';
  const hash = typeof r.hash === 'string' ? r.hash.trim() : '';
  if (!id || !hash) return null;
  const packId = typeof r.packId === 'string' ? r.packId : '';
  const title = (typeof r.title === 'string' && r.title.trim()) ? r.title.trim() : (packId || '未命名世界');
  const savedAt = typeof r.savedAt === 'number' && Number.isFinite(r.savedAt) ? r.savedAt : 0;
  const updatedAt = typeof r.updatedAt === 'number' && Number.isFinite(r.updatedAt) ? r.updatedAt : savedAt;
  const candidate: MotherWorldPackMeta = {
    id,
    owner: effectiveOwner,
    hash,
    packId,
    version: typeof r.version === 'string' ? r.version : '',
    title,
    language: typeof r.language === 'string' ? r.language : '',
    size: typeof r.size === 'number' && Number.isFinite(r.size) ? r.size : 0,
    entityCount: typeof r.entityCount === 'number' && Number.isFinite(r.entityCount) ? r.entityCount : 0,
    eventCount: typeof r.eventCount === 'number' && Number.isFinite(r.eventCount) ? r.eventCount : 0,
    coverageStart: typeof r.coverageStart === 'number' && Number.isFinite(r.coverageStart) ? r.coverageStart : 0,
    coverageEnd: typeof r.coverageEnd === 'number' && Number.isFinite(r.coverageEnd) ? r.coverageEnd : 0,
    coverageLabel: typeof r.coverageLabel === 'string' ? r.coverageLabel : '',
    originLabel: typeof r.originLabel === 'string' ? r.originLabel : '',
    colorHex: isValidColorHex(r.colorHex) ? r.colorHex.trim() : DEFAULT_WORLD_COLORS[0],
    tags: sanitizeTags(r.tags),
    sourceKind: sanitizeSourceKind(r.sourceKind),
    ...(typeof r.splitKey === 'string' && r.splitKey.trim() ? { splitKey: r.splitKey.trim() } : {}),
    ...(typeof r.splitSourceBook === 'string' && r.splitSourceBook.trim() ? { splitSourceBook: r.splitSourceBook.trim() } : {}),
    ...(r.isMergedMultiWorld === true ? { isMergedMultiWorld: true } : {}),
    ...(typeof r.worldCount === 'number' && r.worldCount >= 2 ? { worldCount: r.worldCount } : {}),
    savedAt,
    updatedAt,
  };
  return toMeta(candidate);
}

function toRecord(rec: StoredMotherPackRecord | MotherWorldPackRecord): MotherWorldPackRecord {
  return {
    ...toMeta(rec),
    packText: rec.packText,
  };
}

function sortMetas(list: MotherWorldPackMeta[]): MotherWorldPackMeta[] {
  return list.sort((a, b) => (b.updatedAt - a.updatedAt) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
}

function localizeValidationIssue(issue: LintIssue): string {
  const msg = String(issue.message || '').trim();
  const path = String(issue.path || '').trim();
  if (/^Not valid UTF-8 JSON:/i.test(msg)) {
    const detail = msg.replace(/^Not valid UTF-8 JSON:\s*/i, '').trim();
    return detail ? `JSON 格式无效，无法解析：${detail}` : 'JSON 格式无效，无法解析。';
  }
  if (/World Info\s*\(lorebook\)/i.test(msg)) {
    return '这是 SillyTavern 世界书（Lorebook）导出文件，并非 .canon.json 历史包；请先在世界书解析构建历史包。';
  }
  if (/schema_version\s*1\.0\.0/i.test(msg)) {
    return '该历史包为旧版格式（schema_version 1.0.0），请重新构建为 2.0.0 版本后再收录。';
  }
  if (/^schema:\s*/i.test(msg)) {
    const detail = msg.replace(/^schema:\s*/i, '').trim();
    return path && path !== '/' ? `历史包结构校验失败（${path}）：${detail}` : `历史包结构校验失败：${detail}`;
  }
  return path && path !== '/' ? `历史包语义校验失败（${path}）：${msg}` : `历史包语义校验失败：${msg}`;
}

function formatValidationErrors(issues: LintIssue[]): string[] {
  if (!Array.isArray(issues) || !issues.length) {
    return ['历史包校验未通过，请检查文件是否为有效的 .canon.json 历史包。'];
  }
  const seen = new Set<string>();
  const out: string[] = [];
  let hidden = 0;
  for (const issue of issues) {
    const text = localizeValidationIssue(issue);
    if (seen.has(text)) continue;
    seen.add(text);
    if (out.length < MAX_REPORTED_ERRORS) out.push(text);
    else hidden++;
  }
  if (hidden > 0) out.push(`其余 ${hidden} 项校验错误已省略。`);
  return out.length ? out : ['历史包校验未通过，请检查文件是否为有效的 .canon.json 历史包。'];
}

function availableIndexedDb(): IDBFactory | null {
  try {
    const idb = (globalThis as { indexedDB?: IDBFactory | null }).indexedDB;
    if (!idb || typeof idb.open !== 'function') return null;
    if (failedIdbRef === idb) return null;
    return idb;
  } catch {
    return null;
  }
}

function idbOnlyKey(key: IDBValidKey): IDBValidKey | IDBKeyRange {
  if (typeof IDBKeyRange !== 'undefined' && typeof IDBKeyRange.only === 'function') {
    return IDBKeyRange.only(key);
  }
  return key;
}

function openMotherPackDb(idb: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let req: IDBOpenDBRequest;
    try {
      req = idb.open(MOTHER_PACK_DB_NAME, MOTHER_PACK_DB_VERSION);
    } catch (err) {
      reject(err);
      return;
    }
    req.onupgradeneeded = () => {
      try {
        const db = req.result;
        const store = db.objectStoreNames.contains(MOTHER_PACK_STORE_NAME)
          ? req.transaction!.objectStore(MOTHER_PACK_STORE_NAME)
          : db.createObjectStore(MOTHER_PACK_STORE_NAME, { keyPath: 'storageKey' });
        if (!store.indexNames.contains(INDEX_BY_OWNER)) {
          store.createIndex(INDEX_BY_OWNER, 'owner', { unique: false });
        }
        if (!store.indexNames.contains(INDEX_BY_OWNER_HASH)) {
          store.createIndex(INDEX_BY_OWNER_HASH, ['owner', 'hash'], { unique: false });
        }
      } catch (err) {
        reject(err);
      }
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to open Mother Pack IndexedDB'));
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        try {
          db.close();
        } catch {
          // ignore close errors during version change
        }
      };
      resolve(db);
    };
  });
}

/**
 * Execute an IndexedDB transaction using synchronous request callbacks inside `onsuccess`
 * so multi-step transactions never risk auto-committing across Promise microtask hops.
 */
function runIdbTransaction<T>(
  idb: IDBFactory,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore, done: (value: T) => void, fail: (err: unknown) => void) => void,
): Promise<T> {
  return openMotherPackDb(idb).then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        let settled = false;
        let hasResult = false;
        let resultValue!: T;
        let txCompleted = false;
        let closed = false;

        const closeDb = () => {
          if (closed) return;
          closed = true;
          try {
            db.close();
          } catch {
            // ignore close errors
          }
        };

        const finishOk = () => {
          if (settled || !hasResult || !txCompleted) return;
          settled = true;
          closeDb();
          resolve(resultValue);
        };

        const finishErr = (err: unknown) => {
          if (settled) return;
          settled = true;
          closeDb();
          reject(err);
        };

        let tx: IDBTransaction;
        let store: IDBObjectStore;
        try {
          tx = db.transaction(MOTHER_PACK_STORE_NAME, mode);
          store = tx.objectStore(MOTHER_PACK_STORE_NAME);
        } catch (err) {
          finishErr(err);
          return;
        }

        tx.oncomplete = () => {
          txCompleted = true;
          finishOk();
        };
        tx.onerror = () => finishErr(tx.error ?? new Error('IndexedDB transaction failed'));
        tx.onabort = () => finishErr(tx.error ?? new Error('IndexedDB transaction aborted'));

        const done = (val: T) => {
          resultValue = val;
          hasResult = true;
          finishOk();
        };

        const fail = (err: unknown) => {
          try {
            tx.abort();
          } catch {
            // ignore if transaction already finished
          }
          finishErr(err);
        };

        try {
          fn(store, done, fail);
        } catch (err) {
          fail(err);
        }
      }),
  );
}

async function withStore<T>(
  mode: IDBTransactionMode,
  idbOp: (store: IDBObjectStore, done: (value: T) => void, fail: (err: unknown) => void) => void,
  memoryOp: () => T,
): Promise<T> {
  const idb = availableIndexedDb();
  if (!idb) return memoryOp();
  try {
    return await runIdbTransaction(idb, mode, idbOp);
  } catch {
    failedIdbRef = idb;
    return memoryOp();
  }
}

function findByOwnerHashInMemory(owner: string, hash: string): StoredMotherPackRecord | null {
  for (const rec of memoryFallback.values()) {
    if (rec.owner === owner && rec.hash === hash) return rec;
  }
  return null;
}

function findByOwnerSplitKeyInMemory(owner: string, splitKey: string): StoredMotherPackRecord | null {
  if (!splitKey) return null;
  let best: StoredMotherPackRecord | null = null;
  for (const rec of memoryFallback.values()) {
    if (rec.owner === owner && rec.splitKey === splitKey) {
      if (!best || rec.updatedAt > best.updatedAt) best = rec;
    }
  }
  return best;
}

function findByOwnerSplitKeyInStore(
  store: IDBObjectStore,
  owner: string,
  splitKey: string,
  onFound: (rec: StoredMotherPackRecord | null) => void,
  onFail: (err: unknown) => void,
): void {
  if (!splitKey) {
    onFound(null);
    return;
  }
  const req = store.indexNames.contains(INDEX_BY_OWNER)
    ? store.index(INDEX_BY_OWNER).openCursor(idbOnlyKey(owner))
    : store.openCursor();
  let best: StoredMotherPackRecord | null = null;
  req.onerror = () => onFail(req.error ?? new Error('Cursor lookup by splitKey failed'));
  req.onsuccess = () => {
    try {
      const cursor = req.result;
      if (!cursor) {
        onFound(best);
        return;
      }
      const val = cursor.value as StoredMotherPackRecord | undefined;
      if (val && val.owner === owner && val.splitKey === splitKey) {
        if (!best || val.updatedAt > best.updatedAt) best = val;
      }
      cursor.continue();
    } catch (err) {
      onFail(err);
    }
  };
}

function countByOwnerInMemory(owner: string): number {
  let count = 0;
  for (const rec of memoryFallback.values()) {
    if (rec.owner === owner) count++;
  }
  return count;
}

function findByOwnerHashInStore(
  store: IDBObjectStore,
  owner: string,
  hash: string,
  onFound: (rec: StoredMotherPackRecord | null) => void,
  onFail: (err: unknown) => void,
): void {
  if (store.indexNames.contains(INDEX_BY_OWNER_HASH)) {
    const req = store.index(INDEX_BY_OWNER_HASH).get(idbOnlyKey([owner, hash]));
    req.onerror = () => onFail(req.error ?? new Error('Lookup by owner+hash failed'));
    req.onsuccess = () => {
      try {
        const found = req.result as StoredMotherPackRecord | undefined;
        onFound(found && found.owner === owner && found.hash === hash ? found : null);
      } catch (err) {
        onFail(err);
      }
    };
    return;
  }
  const req = store.indexNames.contains(INDEX_BY_OWNER)
    ? store.index(INDEX_BY_OWNER).openCursor(idbOnlyKey(owner))
    : store.openCursor();
  req.onerror = () => onFail(req.error ?? new Error('Cursor lookup failed'));
  req.onsuccess = () => {
    try {
      const cursor = req.result;
      if (!cursor) {
        onFound(null);
        return;
      }
      const val = cursor.value as StoredMotherPackRecord | undefined;
      if (val && val.owner === owner && val.hash === hash) {
        onFound(val);
        return;
      }
      cursor.continue();
    } catch (err) {
      onFail(err);
    }
  };
}

function countByOwnerInStore(
  store: IDBObjectStore,
  owner: string,
  onCount: (count: number) => void,
  onFail: (err: unknown) => void,
): void {
  if (store.indexNames.contains(INDEX_BY_OWNER)) {
    const req = store.index(INDEX_BY_OWNER).count(idbOnlyKey(owner));
    req.onerror = () => onFail(req.error ?? new Error('Count by owner failed'));
    req.onsuccess = () => {
      try {
        onCount(typeof req.result === 'number' ? req.result : 0);
      } catch (err) {
        onFail(err);
      }
    };
    return;
  }
  let count = 0;
  const req = store.openCursor();
  req.onerror = () => onFail(req.error ?? new Error('Cursor count failed'));
  req.onsuccess = () => {
    try {
      const cursor = req.result;
      if (!cursor) {
        onCount(count);
        return;
      }
      const val = cursor.value as StoredMotherPackRecord | undefined;
      if (val && val.owner === owner) count++;
      cursor.continue();
    } catch (err) {
      onFail(err);
    }
  };
}

function generateUniquePackIdInMemory(owner: string): string {
  let candidate = newId('mp');
  while (memoryFallback.has(makeStorageKey(owner, candidate))) {
    candidate = newId('mp');
  }
  return candidate;
}

function allocateUniqueIdInStore(
  store: IDBObjectStore,
  owner: string,
  onReady: (id: string) => void,
  onFail: (err: unknown) => void,
): void {
  const attempt = () => {
    const candidate = newId('mp');
    const req = store.get(makeStorageKey(owner, candidate));
    req.onerror = () => onFail(req.error ?? new Error('ID collision check failed'));
    req.onsuccess = () => {
      try {
        if (req.result) attempt();
        else onReady(candidate);
      } catch (err) {
        onFail(err);
      }
    };
  };
  attempt();
}

/** Resolve the active storage owner (defaults to ST `account()`, falls back to `'local'`). */
export function resolveMotherPackOwner(explicitOwner?: string): string {
  if (typeof explicitOwner === 'string' && explicitOwner.trim()) {
    return explicitOwner.trim();
  }
  try {
    const current = account();
    if (typeof current === 'string' && current.trim()) {
      return current.trim();
    }
  } catch {
    // Host context unavailable (e.g. Node unit tests or before SillyTavern init)
  }
  return 'local';
}

async function listLocalMotherRecords(effectiveOwner: string): Promise<StoredMotherPackRecord[]> {
  return withStore<StoredMotherPackRecord[]>(
    'readonly',
    (store, done, fail) => {
      const out: StoredMotherPackRecord[] = [];
      const req = store.indexNames.contains(INDEX_BY_OWNER)
        ? store.index(INDEX_BY_OWNER).openCursor(idbOnlyKey(effectiveOwner))
        : store.openCursor();
      req.onerror = () => fail(req.error ?? new Error('Failed to list local mother pack records'));
      req.onsuccess = () => {
        try {
          const cursor = req.result;
          if (!cursor) {
            done(out);
            return;
          }
          const rec = cursor.value as StoredMotherPackRecord | undefined;
          if (rec && rec.owner === effectiveOwner) {
            out.push(rec);
          }
          cursor.continue();
        } catch (err) {
          fail(err);
        }
      };
    },
    () => {
      const out: StoredMotherPackRecord[] = [];
      for (const rec of memoryFallback.values()) {
        if (rec.owner === effectiveOwner) out.push(rec);
      }
      return out;
    },
  );
}

async function listLocalMotherMetas(effectiveOwner: string): Promise<MotherWorldPackMeta[]> {
  const recs = await listLocalMotherRecords(effectiveOwner);
  return sortMetas(recs.map((r) => toMeta(r)));
}

async function getLocalMotherRecord(effectiveOwner: string, id: string): Promise<MotherWorldPackRecord | null> {
  const storageKey = makeStorageKey(effectiveOwner, id);
  return withStore<MotherWorldPackRecord | null>(
    'readonly',
    (store, done, fail) => {
      const req = store.get(storageKey);
      req.onerror = () => fail(req.error ?? new Error('Failed to read mother pack'));
      req.onsuccess = () => {
        try {
          const rec = req.result as StoredMotherPackRecord | undefined;
          if (!rec || rec.owner !== effectiveOwner || rec.id !== id) {
            done(null);
            return;
          }
          done(toRecord(rec));
        } catch (err) {
          fail(err);
        }
      };
    },
    () => {
      const rec = memoryFallback.get(storageKey);
      if (!rec || rec.owner !== effectiveOwner || rec.id !== id) return null;
      return toRecord(rec);
    },
  );
}

async function getLocalMotherRecordByHash(effectiveOwner: string, hash: string): Promise<MotherWorldPackRecord | null> {
  return withStore<MotherWorldPackRecord | null>(
    'readonly',
    (store, done, fail) => {
      findByOwnerHashInStore(
        store,
        effectiveOwner,
        hash,
        (rec) => {
          if (!rec || rec.owner !== effectiveOwner || rec.hash !== hash) {
            done(null);
            return;
          }
          done(toRecord(rec));
        },
        fail,
      );
    },
    () => {
      const rec = findByOwnerHashInMemory(effectiveOwner, hash);
      if (!rec || rec.owner !== effectiveOwner || rec.hash !== hash) return null;
      return toRecord(rec);
    },
  );
}

async function putLocalMotherRecord(rec: StoredMotherPackRecord): Promise<void> {
  await withStore<void>(
    'readwrite',
    (store, done, fail) => {
      const req = store.put(rec);
      req.onerror = () => fail(req.error ?? new Error('Failed to cache mother pack locally'));
      req.onsuccess = () => done(undefined);
    },
    () => {
      memoryFallback.set(rec.storageKey, rec);
    },
  );
}

async function deleteLocalMotherRecord(effectiveOwner: string, id: string): Promise<boolean> {
  const storageKey = makeStorageKey(effectiveOwner, id);
  return withStore<boolean>(
    'readwrite',
    (store, done, fail) => {
      const getReq = store.get(storageKey);
      getReq.onerror = () => fail(getReq.error ?? new Error('Failed to check mother pack before removal'));
      getReq.onsuccess = () => {
        try {
          const existing = getReq.result as StoredMotherPackRecord | undefined;
          if (!existing || existing.owner !== effectiveOwner || existing.id !== id) {
            done(false);
            return;
          }
          const delReq = store.delete(storageKey);
          delReq.onerror = () => fail(delReq.error ?? new Error('Failed to delete mother pack'));
          delReq.onsuccess = () => done(true);
        } catch (err) {
          fail(err);
        }
      };
    },
    () => {
      const existing = memoryFallback.get(storageKey);
      if (!existing || existing.owner !== effectiveOwner || existing.id !== id) return false;
      return memoryFallback.delete(storageKey);
    },
  );
}

async function readServerMotherIndex(effectiveOwner: string): Promise<{ exists: boolean; items: MotherWorldPackMeta[] }> {
  const raw = await readUserJsonFile<ServerMotherPackIndex>(MOTHER_INDEX_FILE);
  if (!raw || !Array.isArray(raw.items)) {
    return { exists: false, items: [] };
  }
  const byId = new Map<string, MotherWorldPackMeta>();
  for (const item of raw.items) {
    const clean = sanitizeServerMeta(item, effectiveOwner);
    if (!clean) continue;
    const prev = byId.get(clean.id);
    if (!prev || clean.updatedAt >= prev.updatedAt) {
      byId.set(clean.id, clean);
    }
  }
  return { exists: true, items: sortMetas([...byId.values()]) };
}

async function writeServerMotherIndex(items: readonly MotherWorldPackMeta[]): Promise<void> {
  const sanitized = sortMetas(items.map((item) => toMeta(item)));
  const payload: ServerMotherPackIndex = {
    version: 1,
    updatedAt: Date.now(),
    items: sanitized,
  };
  await writeUserJsonFile(MOTHER_INDEX_FILE, payload);
}

/**
 * One-time per-session idempotent migration of legacy browser IndexedDB mother packs to server `user/files/`.
 * Deduplicates strictly by `hash` and NEVER overwrites an existing server entry with the same hash.
 */
async function migrateLegacyLocalMotherPacksIfNeeded(effectiveOwner: string): Promise<void> {
  if (!isUserFileStoreAvailable() || migratedOwners.has(effectiveOwner)) return;
  const inflight = migratingByOwner.get(effectiveOwner);
  if (inflight) return inflight;

  const task = withUserFileLock(MOTHER_INDEX_FILE, async () => {
    if (migratedOwners.has(effectiveOwner)) return;
    const localRecs = await listLocalMotherRecords(effectiveOwner).catch(() => [] as StoredMotherPackRecord[]);
    if (!localRecs.length) {
      migratedOwners.add(effectiveOwner);
      return;
    }
    const serverIdx = await readServerMotherIndex(effectiveOwner);
    const serverHashes = new Set<string>(serverIdx.items.map((m) => m.hash));
    const serverIds = new Set<string>(serverIdx.items.map((m) => m.id));
    const merged: MotherWorldPackMeta[] = [...serverIdx.items];
    let added = 0;
    let failedAny = false;

    for (const rec of localRecs) {
      if (!rec.hash || typeof rec.packText !== 'string' || !rec.packText.trim()) continue;
      if (serverHashes.has(rec.hash)) continue;
      let targetId = rec.id;
      if (!targetId || serverIds.has(targetId)) {
        targetId = newId('mp');
        while (serverIds.has(targetId)) targetId = newId('mp');
      }
      try {
        await writeUserTextFile(motherPackBodyFileName(targetId, rec.hash), rec.packText);
        merged.push(toMeta({ ...rec, id: targetId, owner: effectiveOwner }));
        serverHashes.add(rec.hash);
        serverIds.add(targetId);
        added++;
      } catch {
        failedAny = true;
      }
    }

    if (added > 0) {
      await writeServerMotherIndex(merged);
    }
    if (!failedAny) {
      migratedOwners.add(effectiveOwner);
    }
  }).finally(() => {
    migratingByOwner.delete(effectiveOwner);
  });

  migratingByOwner.set(effectiveOwner, task);
  return task;
}

async function syncLocalCacheMetasFromServer(
  effectiveOwner: string,
  serverItems: readonly MotherWorldPackMeta[],
): Promise<void> {
  try {
    const localRecs = await listLocalMotherRecords(effectiveOwner);
    if (!localRecs.length) return;
    const byId = new Map(serverItems.map((m) => [m.id, m]));
    for (const local of localRecs) {
      const serverMeta = byId.get(local.id);
      if (serverMeta && serverMeta.hash === local.hash) {
        if (
          local.title !== serverMeta.title
          || local.colorHex !== serverMeta.colorHex
          || local.updatedAt !== serverMeta.updatedAt
          || local.tags.join('\u0000') !== serverMeta.tags.join('\u0000')
        ) {
          await putLocalMotherRecord({
            ...serverMeta,
            packText: local.packText,
            storageKey: makeStorageKey(effectiveOwner, serverMeta.id),
          });
        }
      }
    }
  } catch {
    /* local cache sync is strictly best-effort */
  }
}

async function hydrateMotherRecordFromServerMeta(
  effectiveOwner: string,
  meta: MotherWorldPackMeta,
): Promise<MotherWorldPackRecord | null> {
  // Fast path: 0ms local IndexedDB cache hit when hash matches server truth.
  const localById = await getLocalMotherRecord(effectiveOwner, meta.id).catch(() => null);
  const localHit = (localById && localById.hash === meta.hash && localById.packText.trim())
    ? localById
    : await getLocalMotherRecordByHash(effectiveOwner, meta.hash).catch(() => null);
  if (localHit && localHit.hash === meta.hash && localHit.packText.trim()) {
    const merged: MotherWorldPackRecord = { ...meta, packText: localHit.packText };
    if (
      localHit.id !== meta.id
      || localHit.title !== meta.title
      || localHit.colorHex !== meta.colorHex
      || localHit.updatedAt !== meta.updatedAt
      || localHit.tags.join('\u0000') !== meta.tags.join('\u0000')
    ) {
      void putLocalMotherRecord({
        ...merged,
        storageKey: makeStorageKey(effectiveOwner, meta.id),
      }).catch(() => undefined);
    }
    return merged;
  }

  // Cross-device / cleared-cache miss: fetch body from account server `user/files/` and backfill IDB cache.
  const packText = await readUserTextFile(motherPackBodyFileName(meta.id, meta.hash));
  if (!packText || !packText.trim()) return null;
  const full: MotherWorldPackRecord = { ...meta, packText };
  await putLocalMotherRecord({
    ...full,
    storageKey: makeStorageKey(effectiveOwner, meta.id),
  }).catch(() => undefined);
  return full;
}

/** List all mother pack metadata for the resolved owner (Server-First when available; never includes `packText`). */
export async function listMotherPacks(owner?: string): Promise<MotherWorldPackMeta[]> {
  const effectiveOwner = resolveMotherPackOwner(owner);
  if (isUserFileStoreAvailable()) {
    try {
      await migrateLegacyLocalMotherPacksIfNeeded(effectiveOwner);
      const { items } = await readServerMotherIndex(effectiveOwner);
      void syncLocalCacheMetasFromServer(effectiveOwner, items);
      return sortMetas(items);
    } catch {
      // Server offline/unreachable -> gracefully degrade to local IndexedDB cache.
    }
  }
  return listLocalMotherMetas(effectiveOwner);
}

/** Fetch a full mother pack record by ID, Server-First with local IndexedDB read-through cache. */
export async function getMotherPack(id: string, owner?: string): Promise<MotherWorldPackRecord | null> {
  if (typeof id !== 'string' || !id.trim()) return null;
  const effectiveOwner = resolveMotherPackOwner(owner);
  if (isUserFileStoreAvailable()) {
    try {
      await migrateLegacyLocalMotherPacksIfNeeded(effectiveOwner);
      const { items } = await readServerMotherIndex(effectiveOwner);
      const meta = items.find((m) => m.id === id);
      if (!meta) return null;
      return await hydrateMotherRecordFromServerMeta(effectiveOwner, meta);
    } catch {
      // Fall back to local cache when server is temporarily unavailable.
    }
  }
  return getLocalMotherRecord(effectiveOwner, id);
}

/** Fetch a full mother pack record by semantic pack hash, Server-First with local IndexedDB read-through cache. */
export async function getMotherPackByHash(hash: string, owner?: string): Promise<MotherWorldPackRecord | null> {
  if (typeof hash !== 'string' || !hash.trim()) return null;
  const effectiveOwner = resolveMotherPackOwner(owner);
  if (isUserFileStoreAvailable()) {
    try {
      await migrateLegacyLocalMotherPacksIfNeeded(effectiveOwner);
      const { items } = await readServerMotherIndex(effectiveOwner);
      const meta = items.find((m) => m.hash === hash);
      if (!meta) return null;
      return await hydrateMotherRecordFromServerMeta(effectiveOwner, meta);
    } catch {
      // Fall back to local cache when server is temporarily unavailable.
    }
  }
  return getLocalMotherRecordByHash(effectiveOwner, hash);
}

/** Validate and save a mother world pack into the owner's library (deduplicates by `loaded.hash`). */
export async function saveMotherPack(
  packText: string,
  opts?: MotherPackSaveOptions,
): Promise<MotherPackSaveResult> {
  if (typeof packText !== 'string' || !packText.trim()) {
    return { ok: false, errors: ['历史包内容为空，请先选择或粘贴有效的 .canon.json 历史包。'] };
  }

  const validation = validatePackText(packText);
  if (!validation.ok || !validation.loaded) {
    return { ok: false, errors: formatValidationErrors(validation.errors) };
  }

  const loaded = validation.loaded;
  const pack = loaded.pack;
  const effectiveOwner = resolveMotherPackOwner(opts?.owner);
  const now = Date.now();
  const originLabel = String(pack.calendar?.origin_label ?? '').trim();
  const coverageStart = loaded.coverage.start;
  const coverageEnd = loaded.coverage.end;
  const coverageLabel = formatCoverageLabelFromLoaded(loaded, originLabel);
  const multiInfo = detectMergedMultiWorldPack(pack, packText);
  const size = utf8ByteLength(packText);
  const defaultTitle = String(pack.title || '').trim() || String(pack.pack_id || '').trim() || '未命名世界';
  const explicitTitle = typeof opts?.title === 'string' && opts.title.trim() ? opts.title.trim() : undefined;
  const explicitColor = isValidColorHex(opts?.colorHex) ? opts.colorHex.trim() : undefined;
  const explicitTags = opts?.tags !== undefined ? sanitizeTags(opts.tags) : undefined;
  const sourceKind = sanitizeSourceKind(opts?.sourceKind);
  const explicitSplitKey = typeof opts?.splitKey === 'string' && opts.splitKey.trim() ? opts.splitKey.trim() : undefined;
  const explicitSplitSourceBook = typeof opts?.splitSourceBook === 'string' && opts.splitSourceBook.trim()
    ? opts.splitSourceBook.trim().slice(0, 120)
    : undefined;
  const overwriteBySplitKey = Boolean(explicitSplitKey) && opts?.onSplitConflict !== 'save_as';

  const buildUpdated = (existing: MotherWorldPackMeta): StoredMotherPackRecord => {
    const nextSplitKey = explicitSplitKey ?? existing.splitKey;
    const nextSplitSourceBook = explicitSplitSourceBook ?? existing.splitSourceBook;
    return {
      ...existing,
      storageKey: makeStorageKey(effectiveOwner, existing.id),
      owner: effectiveOwner,
      hash: loaded.hash,
      packId: String(pack.pack_id || ''),
      version: String(pack.pack_version || ''),
      title: explicitTitle ?? (existing.title || defaultTitle),
      language: String(pack.language || ''),
      size,
      entityCount: pack.entities.length,
      eventCount: pack.events.length,
      coverageStart,
      coverageEnd,
      coverageLabel,
      originLabel,
      colorHex: explicitColor ?? existing.colorHex,
      tags: explicitTags ?? [...existing.tags],
      sourceKind: opts?.sourceKind ? sourceKind : (existing.sourceKind || sourceKind),
      ...(nextSplitKey ? { splitKey: nextSplitKey } : {}),
      ...(nextSplitSourceBook ? { splitSourceBook: nextSplitSourceBook } : {}),
      ...(multiInfo.isMergedMultiWorld ? { isMergedMultiWorld: true, worldCount: multiInfo.worldCount } : { isMergedMultiWorld: false, worldCount: 1 }),
      savedAt: existing.savedAt,
      updatedAt: Math.max(now, existing.updatedAt),
      packText,
    };
  };

  const buildCreated = (id: string, existingCount: number): StoredMotherPackRecord => ({
    storageKey: makeStorageKey(effectiveOwner, id),
    id,
    owner: effectiveOwner,
    hash: loaded.hash,
    packId: String(pack.pack_id || ''),
    version: String(pack.pack_version || ''),
    title: explicitTitle ?? defaultTitle,
    language: String(pack.language || ''),
    size,
    entityCount: pack.entities.length,
    eventCount: pack.events.length,
    coverageStart,
    coverageEnd,
    coverageLabel,
    originLabel,
    colorHex: explicitColor ?? DEFAULT_WORLD_COLORS[existingCount % DEFAULT_WORLD_COLORS.length],
    tags: explicitTags ?? [],
    sourceKind,
    ...(explicitSplitKey ? { splitKey: explicitSplitKey } : {}),
    ...(explicitSplitSourceBook ? { splitSourceBook: explicitSplitSourceBook } : {}),
    ...(multiInfo.isMergedMultiWorld ? { isMergedMultiWorld: true, worldCount: multiInfo.worldCount } : { isMergedMultiWorld: false, worldCount: 1 }),
    savedAt: now,
    updatedAt: now,
    packText,
  });

  if (isUserFileStoreAvailable()) {
    try {
      await migrateLegacyLocalMotherPacksIfNeeded(effectiveOwner);
      const serverSaved = await withUserFileLock(MOTHER_INDEX_FILE, async () => {
        const { items } = await readServerMotherIndex(effectiveOwner);
        const existingByHash = items.find((m) => m.hash === loaded.hash) ?? null;
        let nextRecord: StoredMotherPackRecord;
        let deduplicated = false;
        let overwritten = false;
        let replacedOldMeta: MotherWorldPackMeta | null = null;

        if (existingByHash) {
          nextRecord = buildUpdated(existingByHash);
          deduplicated = true;
        } else if (overwriteBySplitKey && explicitSplitKey) {
          let existingBySplit: MotherWorldPackMeta | null = null;
          for (const item of items) {
            if (item.splitKey === explicitSplitKey) {
              if (!existingBySplit || item.updatedAt > existingBySplit.updatedAt) {
                existingBySplit = item;
              }
            }
          }
          if (existingBySplit) {
            nextRecord = buildUpdated(existingBySplit);
            deduplicated = true;
            overwritten = true;
            replacedOldMeta = existingBySplit;
          } else {
            const usedIds = new Set(items.map((m) => m.id));
            let id = newId('mp');
            while (usedIds.has(id)) id = newId('mp');
            nextRecord = buildCreated(id, items.length);
          }
        } else {
          const usedIds = new Set(items.map((m) => m.id));
          let id = newId('mp');
          while (usedIds.has(id)) id = newId('mp');
          nextRecord = buildCreated(id, items.length);
        }

        const nextMeta = toMeta(nextRecord);
        // Upload pack body first so server index never references a missing body file.
        await writeUserTextFile(motherPackBodyFileName(nextMeta.id, nextMeta.hash), packText);

        const nextItems = items.some((m) => m.id === nextMeta.id)
          ? items.map((m) => (m.id === nextMeta.id ? nextMeta : m))
          : [...items, nextMeta];
        await writeServerMotherIndex(nextItems);

        // Best-effort cleanup of orphaned body file when split overwrite replaced an older hash.
        if (overwritten && replacedOldMeta && replacedOldMeta.hash !== nextMeta.hash) {
          void deleteUserFile(motherPackBodyFileName(replacedOldMeta.id, replacedOldMeta.hash)).catch(() => undefined);
        }

        // Write through to local IndexedDB acceleration cache.
        await putLocalMotherRecord(nextRecord).catch(() => undefined);

        return { meta: nextMeta, deduplicated, overwritten };
      });
      return { ok: true, meta: serverSaved.meta, deduplicated: serverSaved.deduplicated, overwritten: serverSaved.overwritten };
    } catch {
      // Server temporarily unreachable -> save locally and re-arm migration for next online access.
      migratedOwners.delete(effectiveOwner);
    }
  }

  const saved = await withStore<{ meta: MotherWorldPackMeta; deduplicated: boolean; overwritten: boolean }>(
    'readwrite',
    (store, done, fail) => {
      const createFresh = () => {
        countByOwnerInStore(
          store,
          effectiveOwner,
          (existingCount) => {
            allocateUniqueIdInStore(
              store,
              effectiveOwner,
              (id) => {
                const created = buildCreated(id, existingCount);
                const putReq = store.put(created);
                putReq.onerror = () => fail(putReq.error ?? new Error('Failed to save mother pack'));
                putReq.onsuccess = () => done({ meta: toMeta(created), deduplicated: false, overwritten: false });
              },
              fail,
            );
          },
          fail,
        );
      };

      findByOwnerHashInStore(
        store,
        effectiveOwner,
        loaded.hash,
        (existingByHash) => {
          if (existingByHash) {
            const updated = buildUpdated(existingByHash);
            const putReq = store.put(updated);
            putReq.onerror = () => fail(putReq.error ?? new Error('Failed to update mother pack'));
            putReq.onsuccess = () => done({ meta: toMeta(updated), deduplicated: true, overwritten: false });
            return;
          }
          if (overwriteBySplitKey && explicitSplitKey) {
            findByOwnerSplitKeyInStore(
              store,
              effectiveOwner,
              explicitSplitKey,
              (existingBySplit) => {
                if (existingBySplit) {
                  const updated = buildUpdated(existingBySplit);
                  const putReq = store.put(updated);
                  putReq.onerror = () => fail(putReq.error ?? new Error('Failed to overwrite split mother pack'));
                  putReq.onsuccess = () => done({ meta: toMeta(updated), deduplicated: true, overwritten: true });
                  return;
                }
                createFresh();
              },
              fail,
            );
            return;
          }
          createFresh();
        },
        fail,
      );
    },
    () => {
      const existingByHash = findByOwnerHashInMemory(effectiveOwner, loaded.hash);
      if (existingByHash) {
        const updated = buildUpdated(existingByHash);
        memoryFallback.set(updated.storageKey, updated);
        return { meta: toMeta(updated), deduplicated: true, overwritten: false };
      }
      if (overwriteBySplitKey && explicitSplitKey) {
        const existingBySplit = findByOwnerSplitKeyInMemory(effectiveOwner, explicitSplitKey);
        if (existingBySplit) {
          const updated = buildUpdated(existingBySplit);
          memoryFallback.set(updated.storageKey, updated);
          return { meta: toMeta(updated), deduplicated: true, overwritten: true };
        }
      }
      const existingCount = countByOwnerInMemory(effectiveOwner);
      const id = generateUniquePackIdInMemory(effectiveOwner);
      const created = buildCreated(id, existingCount);
      memoryFallback.set(created.storageKey, created);
      return { meta: toMeta(created), deduplicated: false, overwritten: false };
    },
  );

  return { ok: true, meta: saved.meta, deduplicated: saved.deduplicated, overwritten: saved.overwritten };
}

/** Find existing mother packs owned by the resolved owner that match any of the given deterministic `splitKey`s. */
export async function findMotherPacksBySplitKeys(
  splitKeys: readonly string[],
  owner?: string,
): Promise<Map<string, MotherWorldPackMeta>> {
  const wanted = new Set(splitKeys.map((k) => String(k || '').trim()).filter(Boolean));
  const out = new Map<string, MotherWorldPackMeta>();
  if (!wanted.size) return out;
  const all = await listMotherPacks(owner);
  for (const meta of all) {
    if (meta.splitKey && wanted.has(meta.splitKey) && !out.has(meta.splitKey)) {
      out.set(meta.splitKey, meta);
    }
  }
  return out;
}

/** Update mutable display metadata (`title`, `colorHex`, `tags`) for a mother pack owned by the resolved owner. */
export async function updateMotherPackMeta(
  id: string,
  patch: { title?: string; colorHex?: string; tags?: string[] },
  owner?: string,
): Promise<MotherWorldPackMeta | null> {
  if (typeof id !== 'string' || !id.trim()) return null;
  const effectiveOwner = resolveMotherPackOwner(owner);
  const storageKey = makeStorageKey(effectiveOwner, id);

  const applyPatchMeta = <T extends MotherWorldPackMeta>(existing: T): T => {
    const nextTitle = typeof patch?.title === 'string' && patch.title.trim() ? patch.title.trim() : existing.title;
    const nextColor = isValidColorHex(patch?.colorHex) ? patch.colorHex.trim() : existing.colorHex;
    const nextTags = patch?.tags !== undefined ? sanitizeTags(patch.tags) : [...existing.tags];
    return {
      ...existing,
      title: nextTitle,
      colorHex: nextColor,
      tags: nextTags,
      updatedAt: Math.max(Date.now(), existing.updatedAt),
    };
  };

  if (isUserFileStoreAvailable()) {
    try {
      await migrateLegacyLocalMotherPacksIfNeeded(effectiveOwner);
      return await withUserFileLock(MOTHER_INDEX_FILE, async () => {
        const { items } = await readServerMotherIndex(effectiveOwner);
        const existing = items.find((m) => m.id === id);
        if (!existing) return null;
        const updatedMeta = toMeta(applyPatchMeta(existing));
        const nextItems = items.map((m) => (m.id === id ? updatedMeta : m));
        await writeServerMotherIndex(nextItems);
        const local = await getLocalMotherRecord(effectiveOwner, id).catch(() => null);
        if (local && local.hash === updatedMeta.hash) {
          await putLocalMotherRecord({
            ...updatedMeta,
            packText: local.packText,
            storageKey,
          }).catch(() => undefined);
        }
        return updatedMeta;
      });
    } catch {
      // Fall back to local cache update if server is unavailable.
    }
  }

  return withStore<MotherWorldPackMeta | null>(
    'readwrite',
    (store, done, fail) => {
      const getReq = store.get(storageKey);
      getReq.onerror = () => fail(getReq.error ?? new Error('Failed to load mother pack for update'));
      getReq.onsuccess = () => {
        try {
          const existing = getReq.result as StoredMotherPackRecord | undefined;
          if (!existing || existing.owner !== effectiveOwner || existing.id !== id) {
            done(null);
            return;
          }
          const updated = applyPatchMeta(existing);
          const putReq = store.put(updated);
          putReq.onerror = () => fail(putReq.error ?? new Error('Failed to persist mother pack metadata'));
          putReq.onsuccess = () => done(toMeta(updated));
        } catch (err) {
          fail(err);
        }
      };
    },
    () => {
      const existing = memoryFallback.get(storageKey);
      if (!existing || existing.owner !== effectiveOwner || existing.id !== id) return null;
      const updated = applyPatchMeta(existing);
      memoryFallback.set(storageKey, updated);
      return toMeta(updated);
    },
  );
}

/** Remove a mother pack by ID, strictly isolated to the resolved owner (Server-First when available). */
export async function removeMotherPack(id: string, owner?: string): Promise<boolean> {
  if (typeof id !== 'string' || !id.trim()) return false;
  const effectiveOwner = resolveMotherPackOwner(owner);

  if (isUserFileStoreAvailable()) {
    try {
      await migrateLegacyLocalMotherPacksIfNeeded(effectiveOwner);
      return await withUserFileLock(MOTHER_INDEX_FILE, async () => {
        const { items } = await readServerMotherIndex(effectiveOwner);
        const existing = items.find((m) => m.id === id);
        if (!existing) {
          await deleteLocalMotherRecord(effectiveOwner, id).catch(() => undefined);
          return false;
        }
        const nextItems = items.filter((m) => m.id !== id);
        await writeServerMotherIndex(nextItems);
        await deleteUserFile(motherPackBodyFileName(existing.id, existing.hash)).catch(() => undefined);
        await deleteLocalMotherRecord(effectiveOwner, id).catch(() => undefined);
        return true;
      });
    } catch {
      // Fall back to local deletion when server is unavailable.
    }
  }

  return deleteLocalMotherRecord(effectiveOwner, id);
}

/** Import an existing SillyTavern pack-library entry into the global mother pack store. */
export async function importFromStLibrary(
  entry: LibraryEntry,
  opts?: Omit<MotherPackSaveOptions, 'sourceKind'>,
): Promise<MotherPackSaveResult> {
  if (!entry || typeof entry.file !== 'string' || !entry.file.trim()) {
    return { ok: false, errors: ['无效的酒馆资料库条目，缺少历史包文件路径。'] };
  }
  let packText: string;
  try {
    packText = await loadFromLibrary(entry);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err ?? '未知错误');
    return { ok: false, errors: [`读取酒馆资料库历史包失败：${detail}`] };
  }
  return saveMotherPack(packText, { ...opts, sourceKind: 'library' });
}

function sanitizeFilenameSegment(raw: string | undefined, maxLen: number, allowDot: boolean): string {
  const text = String(raw ?? '').trim();
  if (!text) return '';
  const cleaned = (allowDot
    ? text.replace(/[^\p{L}\p{N}._-]+/gu, '_').replace(/\.{2,}/g, '.')
    : text.replace(/[^\p{L}\p{N}_-]+/gu, '_'))
    .replace(/_+/g, '_')
    .replace(/-+/g, '-')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, maxLen)
    .replace(/^[._-]+|[._-]+$/g, '');
  return cleaned;
}

/** Generate a cross-platform safe `.json` filename with no special characters. */
export function exportMotherPackFilename(
  meta: Pick<MotherWorldPackMeta, 'packId' | 'title' | 'version'>,
): string {
  const titlePart = sanitizeFilenameSegment(meta?.title, 48, false);
  const idPart = sanitizeFilenameSegment(meta?.packId, 32, false);
  const verPart = sanitizeFilenameSegment(meta?.version, 24, true);

  const parts: string[] = [];
  if (titlePart) parts.push(titlePart);
  if (idPart && idPart.toLowerCase() !== titlePart.toLowerCase()) parts.push(idPart);
  if (!parts.length) parts.push('mother-pack');
  if (verPart) parts.push(verPart);

  let stem = parts.join('-');
  if (WINDOWS_RESERVED_RE.test(stem.split('.')[0] || '')) {
    stem = `pack-${stem}`;
  }
  return `${stem}.canon.json`;
}

/** Clear the in-memory fallback map and reset IndexedDB / migration state (for Node tests). */
export function clearMotherPackMemoryFallbackForTests(): void {
  memoryFallback.clear();
  failedIdbRef = null;
  migratedOwners.clear();
  migratingByOwner.clear();
}
