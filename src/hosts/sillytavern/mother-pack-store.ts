// Global account-isolated Mother World Pack library stored in a dedicated IndexedDB database.
// Never writes to localStorage (packs can be multi-MB) and never touches canon-world-studio-v1.
import {
  DEFAULT_WORLD_COLORS,
  formatTick,
  newId,
  parseOriginLabel,
  validatePackText,
  type LintIssue,
} from '../../core';
import { loadFromLibrary, type LibraryEntry } from './library';
import { account } from './world-files';

export const MOTHER_PACK_DB_NAME = 'canon-mother-packs-v1';
export const MOTHER_PACK_STORE_NAME = 'packs';

const MOTHER_PACK_DB_VERSION = 1;
const INDEX_BY_OWNER = 'byOwner';
const INDEX_BY_OWNER_HASH = 'byOwnerHash';
const VALID_SOURCE_KINDS = new Set<MotherPackSourceKind>(['current', 'library', 'upload', 'studio']);
const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const WINDOWS_RESERVED_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const MAX_REPORTED_ERRORS = 20;

export type MotherPackSourceKind = 'current' | 'library' | 'upload' | 'studio';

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
  owner?: string;
}

export type MotherPackSaveResult =
  | { ok: true; meta: MotherWorldPackMeta; deduplicated: boolean }
  | { ok: false; errors: string[] };

interface StoredMotherPackRecord extends MotherWorldPackRecord {
  storageKey: string;
}

// In-memory fallback used in Node test environments or when IndexedDB is unavailable/blocked (e.g. private mode).
const memoryFallback = new Map<string, StoredMotherPackRecord>();
let failedIdbRef: IDBFactory | null = null;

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

function formatCoverageLabel(start: number, end: number, originLabel: string): string {
  if (!Number.isFinite(start) || !Number.isFinite(end)) return '';
  const origin = parseOriginLabel(originLabel);
  const lo = formatTick(start, origin);
  const hi = formatTick(end, origin);
  return start === end ? lo : `${lo} – ${hi}`;
}

function toMeta(rec: StoredMotherPackRecord | MotherWorldPackRecord): MotherWorldPackMeta {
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
    coverageLabel: rec.coverageLabel,
    originLabel: rec.originLabel,
    colorHex: rec.colorHex,
    tags: [...rec.tags],
    sourceKind: rec.sourceKind,
    savedAt: rec.savedAt,
    updatedAt: rec.updatedAt,
  };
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
    return '这是 SillyTavern 世界书（Lorebook）导出文件，并非 .canon.json 历史包；请先在世界解析中心构建历史包。';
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

/** List all mother pack metadata for the resolved owner (never includes `packText`). */
export async function listMotherPacks(owner?: string): Promise<MotherWorldPackMeta[]> {
  const effectiveOwner = resolveMotherPackOwner(owner);
  const metas = await withStore<MotherWorldPackMeta[]>(
    'readonly',
    (store, done, fail) => {
      const out: MotherWorldPackMeta[] = [];
      const req = store.indexNames.contains(INDEX_BY_OWNER)
        ? store.index(INDEX_BY_OWNER).openCursor(idbOnlyKey(effectiveOwner))
        : store.openCursor();
      req.onerror = () => fail(req.error ?? new Error('Failed to list mother packs'));
      req.onsuccess = () => {
        try {
          const cursor = req.result;
          if (!cursor) {
            done(out);
            return;
          }
          const rec = cursor.value as StoredMotherPackRecord | undefined;
          if (rec && rec.owner === effectiveOwner) {
            out.push(toMeta(rec));
          }
          cursor.continue();
        } catch (err) {
          fail(err);
        }
      };
    },
    () => {
      const out: MotherWorldPackMeta[] = [];
      for (const rec of memoryFallback.values()) {
        if (rec.owner === effectiveOwner) out.push(toMeta(rec));
      }
      return out;
    },
  );
  return sortMetas(metas);
}

/** Fetch a full mother pack record by ID, strictly isolated to the resolved owner. */
export async function getMotherPack(id: string, owner?: string): Promise<MotherWorldPackRecord | null> {
  if (typeof id !== 'string' || !id.trim()) return null;
  const effectiveOwner = resolveMotherPackOwner(owner);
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

/** Fetch a full mother pack record by semantic pack hash, strictly isolated to the resolved owner. */
export async function getMotherPackByHash(hash: string, owner?: string): Promise<MotherWorldPackRecord | null> {
  if (typeof hash !== 'string' || !hash.trim()) return null;
  const effectiveOwner = resolveMotherPackOwner(owner);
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
  const coverageLabel = formatCoverageLabel(coverageStart, coverageEnd, originLabel);
  const size = utf8ByteLength(packText);
  const defaultTitle = String(pack.title || '').trim() || String(pack.pack_id || '').trim() || '未命名世界';
  const explicitTitle = typeof opts?.title === 'string' && opts.title.trim() ? opts.title.trim() : undefined;
  const explicitColor = isValidColorHex(opts?.colorHex) ? opts.colorHex.trim() : undefined;
  const explicitTags = opts?.tags !== undefined ? sanitizeTags(opts.tags) : undefined;
  const sourceKind = sanitizeSourceKind(opts?.sourceKind);

  const buildUpdated = (existing: StoredMotherPackRecord): StoredMotherPackRecord => ({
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
    sourceKind: existing.sourceKind || sourceKind,
    savedAt: existing.savedAt,
    updatedAt: Math.max(now, existing.updatedAt),
    packText,
  });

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
    savedAt: now,
    updatedAt: now,
    packText,
  });

  const saved = await withStore<{ meta: MotherWorldPackMeta; deduplicated: boolean }>(
    'readwrite',
    (store, done, fail) => {
      findByOwnerHashInStore(
        store,
        effectiveOwner,
        loaded.hash,
        (existing) => {
          if (existing) {
            const updated = buildUpdated(existing);
            const putReq = store.put(updated);
            putReq.onerror = () => fail(putReq.error ?? new Error('Failed to update mother pack'));
            putReq.onsuccess = () => done({ meta: toMeta(updated), deduplicated: true });
            return;
          }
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
                  putReq.onsuccess = () => done({ meta: toMeta(created), deduplicated: false });
                },
                fail,
              );
            },
            fail,
          );
        },
        fail,
      );
    },
    () => {
      const existing = findByOwnerHashInMemory(effectiveOwner, loaded.hash);
      if (existing) {
        const updated = buildUpdated(existing);
        memoryFallback.set(updated.storageKey, updated);
        return { meta: toMeta(updated), deduplicated: true };
      }
      const existingCount = countByOwnerInMemory(effectiveOwner);
      const id = generateUniquePackIdInMemory(effectiveOwner);
      const created = buildCreated(id, existingCount);
      memoryFallback.set(created.storageKey, created);
      return { meta: toMeta(created), deduplicated: false };
    },
  );

  return { ok: true, meta: saved.meta, deduplicated: saved.deduplicated };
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

  const applyPatch = (existing: StoredMotherPackRecord): StoredMotherPackRecord => {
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
          const updated = applyPatch(existing);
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
      const updated = applyPatch(existing);
      memoryFallback.set(storageKey, updated);
      return toMeta(updated);
    },
  );
}

/** Remove a mother pack by ID, strictly isolated to the resolved owner. */
export async function removeMotherPack(id: string, owner?: string): Promise<boolean> {
  if (typeof id !== 'string' || !id.trim()) return false;
  const effectiveOwner = resolveMotherPackOwner(owner);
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

/** Clear the in-memory fallback map and reset IndexedDB fallback state (for Node tests). */
export function clearMotherPackMemoryFallbackForTests(): void {
  memoryFallback.clear();
  failedIdbRef = null;
}
