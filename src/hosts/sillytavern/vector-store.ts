export const VECTOR_DB_NAME = 'canon-semantic-vectors-v1';
export const VECTOR_STORE_NAME = 'vectors';
export const DEFAULT_IDB_MAX_VECTORS = 8000;
export const DEFAULT_MEM_LRU_MAX = 3500;
export const MAX_SERVER_VECTOR_SNAPSHOT = 2500;

const NORM_EPSILON = 1e-12;

export interface QuantizedVector {
  q: Int8Array;
  scale: number;
  dim: number;
}

export interface StoredVectorRecord {
  key: string;
  space: string;
  dim: number;
  scale: number;
  q: Int8Array;
  createdAt: number;
  lastUsedAt: number;
}

/** Compact JSON-safe serialized form for server `user/files/` vector snapshots (zero credentials). */
export interface SerializedVectorRecord {
  key: string;
  space: string;
  dim: number;
  scale: number;
  qb64: string;
  createdAt: number;
  lastUsedAt: number;
}

export function int8ToBase64(arr: Int8Array): string {
  const u8 = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  let bin = '';
  for (let i = 0; i < u8.length; i += 0x8000) {
    bin += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

export function base64ToInt8(b64: string): Int8Array | null {
  if (typeof b64 !== 'string' || !b64.trim()) return null;
  try {
    const bin = atob(b64.trim());
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new Int8Array(u8.buffer);
  } catch {
    return null;
  }
}

export interface VectorStoreOptions {
  dbName?: string;
  maxIdbEntries?: number;
  maxMemEntries?: number;
  idbFactory?: IDBFactory | null;
}

export function vectorCacheKey(
  textHash: string,
  endpointKey: string,
  model: string,
  actualDim: number,
): string {
  return `${textHash}|${endpointKey}|${model}|${actualDim}`;
}

export function contentSpaceKey(
  textHash: string,
  endpointKey: string,
  model: string,
): string {
  return `${textHash}|${endpointKey}|${model}`;
}

/**
 * L2-normalizes a raw embedding vector and symmetrically quantizes it into Int8 [-127, 127].
 * Rejects empty, non-finite (NaN / Infinity), or near-zero vectors by returning null.
 */
export function quantizeUnitInt8(
  raw: readonly number[] | Float32Array,
): QuantizedVector | null {
  if (!raw || raw.length === 0) return null;
  const len = raw.length;
  let sumSq = 0;
  for (let i = 0; i < len; i++) {
    const v = raw[i];
    if (typeof v !== 'number' || !Number.isFinite(v)) return null;
    sumSq += v * v;
  }
  const norm = Math.sqrt(sumSq);
  if (!Number.isFinite(norm) || norm <= NORM_EPSILON) return null;

  const invNorm = 1 / norm;
  let maxAbs = 0;
  for (let i = 0; i < len; i++) {
    const absUnit = Math.abs(raw[i] * invNorm);
    if (absUnit > maxAbs) maxAbs = absUnit;
  }
  const scale = maxAbs / 127;
  if (!Number.isFinite(scale) || scale <= 0) return null;

  const invScale = 1 / scale;
  const q = new Int8Array(len);
  for (let i = 0; i < len; i++) {
    let qi = Math.round(raw[i] * invNorm * invScale);
    if (qi > 127) qi = 127;
    else if (qi < -127) qi = -127;
    q[i] = qi;
  }
  return { q, scale, dim: len };
}

/**
 * L2-normalizes a query vector into a unit Float32Array with strict finite & non-zero guardrails.
 */
export function normalizeQueryFloat32(
  raw: readonly number[] | Float32Array,
): Float32Array | null {
  if (!raw || raw.length === 0) return null;
  const len = raw.length;
  let sumSq = 0;
  for (let i = 0; i < len; i++) {
    const v = raw[i];
    if (typeof v !== 'number' || !Number.isFinite(v)) return null;
    sumSq += v * v;
  }
  const norm = Math.sqrt(sumSq);
  if (!Number.isFinite(norm) || norm <= NORM_EPSILON) return null;

  const invNorm = 1 / norm;
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const u = raw[i] * invNorm;
    if (!Number.isFinite(u)) return null;
    out[i] = u;
  }
  return out;
}

/**
 * 4x unrolled cosine similarity between a unit Float32 query vector and an Int8-quantized unit vector.
 * Output is strictly clamped to [-1, 1]; returns 0 on dimension mismatch or invalid scale.
 */
export function cosineDotInt8(
  queryUnit: Float32Array,
  q: Int8Array,
  scale: number,
): number {
  const n = q.length;
  if (queryUnit.length !== n || n === 0 || !Number.isFinite(scale)) return 0;

  let dot = 0;
  let i = 0;
  const limit = n - 3;
  for (; i < limit; i += 4) {
    dot +=
      queryUnit[i] * q[i] +
      queryUnit[i + 1] * q[i + 1] +
      queryUnit[i + 2] * q[i + 2] +
      queryUnit[i + 3] * q[i + 3];
  }
  for (; i < n; i++) {
    dot += queryUnit[i] * q[i];
  }
  const sim = dot * scale;
  if (!Number.isFinite(sim)) return 0;
  return sim > 1 ? 1 : sim < -1 ? -1 : sim;
}

function modelSpaceKey(endpointKey: string, model: string): string {
  return `${endpointKey}|${model}`;
}

function modelSpaceFromRecordSpace(space: string): string | null {
  const idx = space.indexOf('|');
  return idx >= 0 && idx + 1 < space.length ? space.slice(idx + 1) : null;
}

function reviveRecord(raw: unknown): StoredVectorRecord | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (typeof r.key !== 'string' || typeof r.space !== 'string') return undefined;
  if (typeof r.dim !== 'number' || !Number.isInteger(r.dim) || r.dim <= 0) return undefined;
  if (typeof r.scale !== 'number' || !Number.isFinite(r.scale) || r.scale <= 0) return undefined;

  let q: Int8Array;
  if (r.q instanceof Int8Array) {
    q = r.q;
  } else if (ArrayBuffer.isView(r.q)) {
    q = new Int8Array(r.q.buffer, r.q.byteOffset, r.q.byteLength);
  } else if (Array.isArray(r.q)) {
    q = Int8Array.from(r.q);
  } else {
    return undefined;
  }
  if (q.length !== r.dim) return undefined;

  const createdAt =
    typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) ? r.createdAt : 0;
  const lastUsedAt =
    typeof r.lastUsedAt === 'number' && Number.isFinite(r.lastUsedAt) ? r.lastUsedAt : createdAt;

  return {
    key: r.key,
    space: r.space,
    dim: r.dim,
    scale: r.scale,
    q,
    createdAt,
    lastUsedAt,
  };
}

function defaultIdbFactory(): IDBFactory | null {
  try {
    return typeof globalThis !== 'undefined' && 'indexedDB' in globalThis && globalThis.indexedDB
      ? globalThis.indexedDB
      : null;
  } catch {
    return null;
  }
}

export class VectorStore {
  private readonly dbName: string;
  private readonly maxIdbEntries: number;
  private readonly maxMemEntries: number;
  private readonly idbFactory: IDBFactory | null;

  private readonly mem = new Map<string, StoredVectorRecord>();
  private readonly memSpaces = new Map<string, Set<string>>();
  private readonly lastKnownDims = new Map<string, number>();

  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private idbDisabled = false;
  private writesSincePruneCheck = 0;
  private pruneInFlight = false;

  constructor(opts: VectorStoreOptions = {}) {
    this.dbName = opts.dbName || VECTOR_DB_NAME;
    this.maxIdbEntries = Math.max(1, Math.floor(opts.maxIdbEntries ?? DEFAULT_IDB_MAX_VECTORS));
    this.maxMemEntries = Math.max(1, Math.floor(opts.maxMemEntries ?? DEFAULT_MEM_LRU_MAX));
    this.idbFactory = opts.idbFactory === undefined ? defaultIdbFactory() : opts.idbFactory;
  }

  private openDb(): Promise<IDBDatabase | null> {
    if (this.idbDisabled || !this.idbFactory) return Promise.resolve(null);
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise<IDBDatabase | null>((resolve) => {
      try {
        const req = this.idbFactory!.open(this.dbName, 1);
        req.onupgradeneeded = () => {
          try {
            const db = req.result;
            const store = db.objectStoreNames.contains(VECTOR_STORE_NAME)
              ? req.transaction!.objectStore(VECTOR_STORE_NAME)
              : db.createObjectStore(VECTOR_STORE_NAME, { keyPath: 'key' });
            if (!store.indexNames.contains('byLastUsed')) {
              store.createIndex('byLastUsed', 'lastUsedAt', { unique: false });
            }
            if (!store.indexNames.contains('bySpace')) {
              store.createIndex('bySpace', 'space', { unique: false });
            }
          } catch {
            /* fall back via onerror / onabort */
          }
        };
        req.onblocked = () => {
          this.idbDisabled = true;
          this.dbPromise = null;
          resolve(null);
        };
        req.onerror = () => {
          this.idbDisabled = true;
          this.dbPromise = null;
          resolve(null);
        };
        req.onsuccess = () => {
          const db = req.result;
          db.onversionchange = () => {
            try {
              db.close();
            } catch {
              /* ignore */
            }
            this.dbPromise = null;
          };
          resolve(db);
        };
      } catch {
        this.idbDisabled = true;
        this.dbPromise = null;
        resolve(null);
      }
    });
    return this.dbPromise;
  }

  private removeFromMemSpaces(rec: StoredVectorRecord): void {
    const set = this.memSpaces.get(rec.space);
    if (!set) return;
    set.delete(rec.key);
    if (set.size === 0) this.memSpaces.delete(rec.space);
  }

  private recordKnownDim(rec: StoredVectorRecord): void {
    const ms = modelSpaceFromRecordSpace(rec.space);
    if (ms && rec.dim > 0) {
      this.lastKnownDims.set(ms, rec.dim);
    }
  }

  private putMem(rec: StoredVectorRecord): void {
    if (this.mem.has(rec.key)) {
      this.mem.delete(rec.key);
    } else {
      let set = this.memSpaces.get(rec.space);
      if (!set) {
        set = new Set();
        this.memSpaces.set(rec.space, set);
      }
      set.add(rec.key);
    }
    this.mem.set(rec.key, rec);
    while (this.mem.size > this.maxMemEntries) {
      const oldest = this.mem.entries().next().value as [string, StoredVectorRecord] | undefined;
      if (!oldest) break;
      this.mem.delete(oldest[0]);
      this.removeFromMemSpaces(oldest[1]);
    }
  }

  private touchMem(rec: StoredVectorRecord, now: number): void {
    rec.lastUsedAt = now;
    this.mem.delete(rec.key);
    this.mem.set(rec.key, rec);
  }

  private touchInIdbAsync(records: readonly StoredVectorRecord[]): void {
    if (!records.length || this.idbDisabled || !this.idbFactory) return;
    void Promise.resolve().then(async () => {
      const db = await this.openDb();
      if (!db) return;
      try {
        await new Promise<void>((resolve) => {
          const tx = db.transaction(VECTOR_STORE_NAME, 'readwrite');
          const store = tx.objectStore(VECTOR_STORE_NAME);
          for (const rec of records) {
            try {
              store.put(rec);
            } catch {
              /* ignore per-record failure */
            }
          }
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
          tx.onabort = () => resolve();
        });
      } catch {
        /* non-blocking lazy touch */
      }
    });
  }

  private async putIdb(rec: StoredVectorRecord): Promise<void> {
    const db = await this.openDb();
    if (!db) return;
    let quotaHit = false;
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(VECTOR_STORE_NAME, 'readwrite');
        const store = tx.objectStore(VECTOR_STORE_NAME);
        const req = store.put(rec);
        req.onerror = () => {
          if (req.error?.name === 'QuotaExceededError') quotaHit = true;
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => {
          if (tx.error?.name === 'QuotaExceededError') quotaHit = true;
          resolve();
        };
        tx.onabort = () => {
          if (tx.error?.name === 'QuotaExceededError') quotaHit = true;
          resolve();
        };
      });
    } catch (err) {
      if ((err as { name?: string })?.name === 'QuotaExceededError') {
        quotaHit = true;
      }
    }
    if (quotaHit) {
      this.scheduleLazyPrune(true);
    }
  }

  private scheduleLazyPrune(force = false): void {
    if (this.idbDisabled || !this.idbFactory) return;
    const stride = Math.max(1, Math.min(64, Math.floor(this.maxIdbEntries * 0.1)));
    if (!force && this.writesSincePruneCheck < stride) return;
    if (this.pruneInFlight) return;

    this.writesSincePruneCheck = 0;
    this.pruneInFlight = true;

    void Promise.resolve()
      .then(async () => {
        try {
          await this.pruneIdbIfNeeded(force);
        } finally {
          this.pruneInFlight = false;
        }
      })
      .catch(() => {
        this.pruneInFlight = false;
      });
  }

  private async pruneIdbIfNeeded(aggressive = false): Promise<void> {
    const db = await this.openDb();
    if (!db) return;

    const total = await this.countIdb(db);
    const target = aggressive ? Math.max(1, Math.floor(this.maxIdbEntries * 0.75)) : this.maxIdbEntries;
    if (total <= target) return;

    const excess = total - target;
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(VECTOR_STORE_NAME, 'readwrite');
        const store = tx.objectStore(VECTOR_STORE_NAME);
        const index = store.index('byLastUsed');
        const cursorReq = index.openCursor();
        let removed = 0;
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (!cursor || removed >= excess) return;
          try {
            cursor.delete();
            removed++;
          } catch {
            /* ignore */
          }
          if (removed < excess) cursor.continue();
        };
        cursorReq.onerror = () => resolve();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      });
    } catch {
      /* never fail chat due to eviction */
    }
  }

  private async countIdb(db: IDBDatabase): Promise<number> {
    try {
      return await new Promise<number>((resolve) => {
        const tx = db.transaction(VECTOR_STORE_NAME, 'readonly');
        const req = tx.objectStore(VECTOR_STORE_NAME).count();
        req.onsuccess = () => resolve(typeof req.result === 'number' ? req.result : 0);
        req.onerror = () => resolve(0);
      });
    } catch {
      return 0;
    }
  }

  getLastKnownDim(endpointKey: string, model: string): number | undefined {
    return this.lastKnownDims.get(modelSpaceKey(endpointKey, model));
  }

  async getByExactKey(key: string): Promise<StoredVectorRecord | undefined> {
    const now = Date.now();
    const cached = this.mem.get(key);
    if (cached) {
      this.touchMem(cached, now);
      this.touchInIdbAsync([cached]);
      return cached;
    }

    const db = await this.openDb();
    if (!db) return undefined;

    try {
      const raw = await new Promise<unknown>((resolve) => {
        const tx = db.transaction(VECTOR_STORE_NAME, 'readonly');
        const req = tx.objectStore(VECTOR_STORE_NAME).get(key);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(undefined);
      });
      const rec = reviveRecord(raw);
      if (!rec) return undefined;
      rec.lastUsedAt = now;
      this.putMem(rec);
      this.recordKnownDim(rec);
      this.touchInIdbAsync([rec]);
      return rec;
    } catch {
      return undefined;
    }
  }

  async getManyByExactKeys(
    keys: readonly string[],
  ): Promise<Map<string, StoredVectorRecord>> {
    const result = new Map<string, StoredVectorRecord>();
    if (!keys.length) return result;

    const now = Date.now();
    const missing: string[] = [];
    const toTouch: StoredVectorRecord[] = [];
    const seen = new Set<string>();

    for (const key of keys) {
      if (seen.has(key)) continue;
      seen.add(key);
      const cached = this.mem.get(key);
      if (cached) {
        this.touchMem(cached, now);
        result.set(key, cached);
        toTouch.push(cached);
      } else {
        missing.push(key);
      }
    }

    if (missing.length) {
      const db = await this.openDb();
      if (db) {
        try {
          const loaded = await new Promise<StoredVectorRecord[]>((resolve) => {
            const out: StoredVectorRecord[] = [];
            const tx = db.transaction(VECTOR_STORE_NAME, 'readonly');
            const store = tx.objectStore(VECTOR_STORE_NAME);
            for (const key of missing) {
              const req = store.get(key);
              req.onsuccess = () => {
                const rec = reviveRecord(req.result);
                if (rec) out.push(rec);
              };
            }
            tx.oncomplete = () => resolve(out);
            tx.onerror = () => resolve(out);
            tx.onabort = () => resolve(out);
          });

          for (const rec of loaded) {
            rec.lastUsedAt = now;
            this.putMem(rec);
            this.recordKnownDim(rec);
            result.set(rec.key, rec);
            toTouch.push(rec);
          }
        } catch {
          /* return whatever is already in memory */
        }
      }
    }

    if (toTouch.length) {
      this.touchInIdbAsync(toTouch);
    }
    return result;
  }

  async hasAnyDimForSpace(
    textHash: string,
    endpointKey: string,
    model: string,
    preferredDim?: number,
  ): Promise<boolean> {
    if (preferredDim && preferredDim > 0) {
      if (this.mem.has(vectorCacheKey(textHash, endpointKey, model, preferredDim))) {
        return true;
      }
    }
    const space = contentSpaceKey(textHash, endpointKey, model);
    const spaceKeys = this.memSpaces.get(space);
    if (spaceKeys && spaceKeys.size > 0) return true;

    const db = await this.openDb();
    if (!db) return false;

    try {
      const foundKey = await new Promise<IDBValidKey | undefined>((resolve) => {
        const tx = db.transaction(VECTOR_STORE_NAME, 'readonly');
        const index = tx.objectStore(VECTOR_STORE_NAME).index('bySpace');
        const req = index.getKey(space);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(undefined);
      });
      if (typeof foundKey === 'string') {
        const lastPipe = foundKey.lastIndexOf('|');
        if (lastPipe >= 0) {
          const parsedDim = Number(foundKey.slice(lastPipe + 1));
          if (Number.isInteger(parsedDim) && parsedDim > 0) {
            this.lastKnownDims.set(modelSpaceKey(endpointKey, model), parsedDim);
          }
        }
        return true;
      }
      return foundKey !== undefined;
    } catch {
      return false;
    }
  }

  async putRawVector(params: {
    textHash: string;
    endpointKey: string;
    model: string;
    raw: readonly number[];
    now?: number;
  }): Promise<StoredVectorRecord | null> {
    const quantized = quantizeUnitInt8(params.raw);
    if (!quantized) return null;

    const now =
      typeof params.now === 'number' && Number.isFinite(params.now) ? params.now : Date.now();
    const key = vectorCacheKey(
      params.textHash,
      params.endpointKey,
      params.model,
      quantized.dim,
    );
    const space = contentSpaceKey(params.textHash, params.endpointKey, params.model);
    const record: StoredVectorRecord = {
      key,
      space,
      dim: quantized.dim,
      scale: quantized.scale,
      q: quantized.q,
      createdAt: now,
      lastUsedAt: now,
    };

    this.lastKnownDims.set(modelSpaceKey(params.endpointKey, params.model), quantized.dim);
    this.putMem(record);
    await this.putIdb(record);
    this.writesSincePruneCheck++;
    this.scheduleLazyPrune();
    return record;
  }

  /** Remove this connection's private partition, never the store or legacy rows. */
  async clearPartition(endpointKey: string, model: string): Promise<void> {
    if (!endpointKey || !model) throw Error('无法确认连接，已取消清理。');
    const key=modelSpaceKey(endpointKey,model);
    const db=await this.openDb();
    if(db) await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction(VECTOR_STORE_NAME,'readwrite');
      const rows=tx.objectStore(VECTOR_STORE_NAME).openCursor();
      rows.onsuccess=()=>{
        const cursor=rows.result;
        if(!cursor)return;
        const item=cursor.value;
        if(typeof item?.space==='string' && modelSpaceFromRecordSpace(item.space)===key)cursor.delete();
        cursor.continue();
      };
      tx.oncomplete=()=>resolve();
      tx.onabort=tx.onerror=()=>reject(Error('本地缓存清理未确认，请重新核对。'));
    });
    for(const rec of this.mem.values()) if(modelSpaceFromRecordSpace(rec.space)===key){
      this.mem.delete(rec.key);
      this.removeFromMemSpaces(rec);
    }
    this.lastKnownDims.delete(key);
  }

  async clear(): Promise<void> {
    this.mem.clear();
    this.memSpaces.clear();
    this.lastKnownDims.clear();
    this.writesSincePruneCheck = 0;

    const db = await this.openDb();
    if (!db) return;
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(VECTOR_STORE_NAME, 'readwrite');
        tx.objectStore(VECTOR_STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      });
    } catch {
      /* ignore */
    }
  }

  async count(): Promise<number> {
    const db = await this.openDb();
    if (!db) return this.mem.size;
    return this.countIdb(db);
  }

  /**
   * Export matching quantized vectors from memory + IndexedDB into compact JSON-safe snapshot records
   * ordered by `lastUsedAt` descending (capped at `maxRecords`, default `MAX_SERVER_VECTOR_SNAPSHOT`).
   */
  async exportSnapshotRecords(opts: {
    keys?: ReadonlySet<string>;
    spaces?: ReadonlySet<string>;
    endpointKey?: string;
    model?: string;
    maxRecords?: number;
  } = {}): Promise<SerializedVectorRecord[]> {
    if (opts.keys?.size === 0 || opts.spaces?.size === 0) return [];
    const maxRecords = Math.max(
      1,
      Math.floor(opts.maxRecords ?? MAX_SERVER_VECTOR_SNAPSHOT),
    );
    const hasModelFilter =
      typeof opts.endpointKey === 'string' && typeof opts.model === 'string';
    const wantedModelSpace = hasModelFilter
      ? modelSpaceKey(opts.endpointKey!, opts.model!)
      : null;

    const matches = (rec: StoredVectorRecord): boolean => {
      if (opts.keys && !opts.keys.has(rec.key)) return false;
      if (opts.spaces && !opts.spaces.has(rec.space)) return false;
      if (wantedModelSpace !== null && modelSpaceFromRecordSpace(rec.space) !== wantedModelSpace) {
        return false;
      }
      return true;
    };

    const byKey = new Map<string, StoredVectorRecord>();
    const absorb = (rec: StoredVectorRecord) => {
      if (!matches(rec)) return;
      const prev = byKey.get(rec.key);
      if (!prev || rec.lastUsedAt > prev.lastUsedAt) {
        byKey.set(rec.key, rec);
      }
    };

    for (const rec of this.mem.values()) {
      absorb(rec);
    }

    const db = await this.openDb();
    if (db) {
      try {
        const idbRecords = await new Promise<StoredVectorRecord[]>((resolve) => {
          const out: StoredVectorRecord[] = [];
          const tx = db.transaction(VECTOR_STORE_NAME, 'readonly');
          const store = tx.objectStore(VECTOR_STORE_NAME);
          const req = store.openCursor();
          req.onsuccess = () => {
            const cursor = req.result;
            if (!cursor) return;
            const rec = reviveRecord(cursor.value);
            if (rec && matches(rec)) out.push(rec);
            cursor.continue();
          };
          tx.oncomplete = () => resolve(out);
          tx.onerror = () => resolve(out);
          tx.onabort = () => resolve(out);
        });
        for (const rec of idbRecords) {
          absorb(rec);
        }
      } catch {
        /* export whatever is available in memory */
      }
    }

    return [...byKey.values()]
      .sort((a, b) => b.lastUsedAt - a.lastUsedAt || a.key.localeCompare(b.key))
      .slice(0, maxRecords)
      .map((rec) => ({
        key: rec.key,
        space: rec.space,
        dim: rec.dim,
        scale: rec.scale,
        qb64: int8ToBase64(rec.q),
        createdAt: rec.createdAt,
        lastUsedAt: rec.lastUsedAt,
      }));
  }

  /**
   * Validate and batch-import compact snapshot records into memory + IndexedDB.
   * Strictly skips any record whose `key` already exists locally; returns number of newly imported records.
   */
  // The claim must be all-or-nothing. Never use the normal best-effort put/prune path:
  // it could overwrite an existing vector or evict an old record to make room.
  async copyVerifiedLegacy(rows:readonly {source:SerializedVectorRecord;space:string}[], valid:()=>boolean):Promise<number>{
    if(!rows.length)return 0;
    const db=await this.openDb();
    const changed=()=>Error('旧缓存、本局或目标已变化，请重新核对。');
    if(!valid()||(!db&&this.idbFactory))throw changed();
    const copies:StoredVectorRecord[]=[];
    const prepare=(src:StoredVectorRecord|undefined,row:typeof rows[number])=>{
      const {source,space}=row;
      if(!src||src.key!==source.key||src.space!==source.space||src.dim!==source.dim||src.scale!==source.scale||
         src.q.length!==src.dim||int8ToBase64(src.q)!==source.qb64||!valid())throw changed();
      const key=space+'|'+src.dim;
      if(this.mem.has(key))throw changed();
      const now=Date.now();
      const rec={key,space,dim:src.dim,scale:src.scale,q:new Int8Array(src.q),createdAt:now,lastUsedAt:now};
      copies.push(rec);
      return rec;
    };
    if(db)await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction(VECTOR_STORE_NAME,'readwrite');
      const store=tx.objectStore(VECTOR_STORE_NAME);
      let reason=changed();
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(reason);
      const total=store.count();
      total.onsuccess=()=>{
        if(total.result+rows.length>this.maxIdbEntries){
          reason=Error('空间不足，认领会挤掉旧缓存，已保留原状。');tx.abort();return;
        }
        for(const row of rows){
          const read=store.get(row.source.key);
          read.onsuccess=()=>{
            try{
              const add=store.add(prepare(reviveRecord(read.result),row));
              add.onsuccess=()=>{if(!valid())tx.abort();};
            }catch{tx.abort();}
          };
        }
      };
    });
    else{
      if(this.mem.size+rows.length>this.maxMemEntries)throw changed();
      for(const row of rows)prepare(this.mem.get(row.source.key),row);
    }
    for(const rec of copies){this.putMem(rec);this.recordKnownDim(rec);}
    return copies.length;
  }

  async importSnapshotRecords(
    records: readonly SerializedVectorRecord[],
  ): Promise<number> {
    if (!Array.isArray(records) || records.length === 0) return 0;

    const candidates: StoredVectorRecord[] = [];
    const seenIncoming = new Set<string>();
    for (const raw of records) {
      if (!raw || typeof raw !== 'object') continue;
      if (typeof raw.key !== 'string' || !raw.key.trim()) continue;
      if (typeof raw.space !== 'string' || !raw.space.trim()) continue;
      if (typeof raw.dim !== 'number' || !Number.isInteger(raw.dim) || raw.dim <= 0) continue;
      if (typeof raw.scale !== 'number' || !Number.isFinite(raw.scale) || raw.scale <= 0) continue;
      if (typeof raw.qb64 !== 'string' || !raw.qb64.trim()) continue;
      if (seenIncoming.has(raw.key) || this.mem.has(raw.key)) continue;

      const q = base64ToInt8(raw.qb64);
      if (!q || q.length !== raw.dim) continue;

      const createdAt =
        typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)
          ? raw.createdAt
          : Date.now();
      const lastUsedAt =
        typeof raw.lastUsedAt === 'number' && Number.isFinite(raw.lastUsedAt)
          ? raw.lastUsedAt
          : createdAt;

      seenIncoming.add(raw.key);
      candidates.push({
        key: raw.key,
        space: raw.space,
        dim: raw.dim,
        scale: raw.scale,
        q,
        createdAt,
        lastUsedAt,
      });
    }

    if (candidates.length === 0) return 0;

    const db = await this.openDb();
    let toInsert = candidates;

    if (db) {
      try {
        const existingInIdb = await new Promise<Set<string>>((resolve) => {
          const found = new Set<string>();
          const tx = db.transaction(VECTOR_STORE_NAME, 'readonly');
          const store = tx.objectStore(VECTOR_STORE_NAME);
          for (const rec of candidates) {
            const req = store.getKey(rec.key);
            req.onsuccess = () => {
              if (req.result !== undefined) found.add(rec.key);
            };
          }
          tx.oncomplete = () => resolve(found);
          tx.onerror = () => resolve(found);
          tx.onabort = () => resolve(found);
        });
        if (existingInIdb.size > 0) {
          toInsert = candidates.filter((rec) => !existingInIdb.has(rec.key));
        }
      } catch {
        /* proceed with candidates */
      }
    }

    if (toInsert.length === 0) return 0;

    for (const rec of toInsert) {
      this.recordKnownDim(rec);
      this.putMem(rec);
    }

    if (db) {
      let quotaHit = false;
      try {
        await new Promise<void>((resolve) => {
          const tx = db.transaction(VECTOR_STORE_NAME, 'readwrite');
          const store = tx.objectStore(VECTOR_STORE_NAME);
          for (const rec of toInsert) {
            try {
              const req = store.put(rec);
              req.onerror = () => {
                if (req.error?.name === 'QuotaExceededError') quotaHit = true;
              };
            } catch (err) {
              if ((err as { name?: string })?.name === 'QuotaExceededError') {
                quotaHit = true;
              }
            }
          }
          tx.oncomplete = () => resolve();
          tx.onerror = () => {
            if (tx.error?.name === 'QuotaExceededError') quotaHit = true;
            resolve();
          };
          tx.onabort = () => {
            if (tx.error?.name === 'QuotaExceededError') quotaHit = true;
            resolve();
          };
        });
      } catch (err) {
        if ((err as { name?: string })?.name === 'QuotaExceededError') {
          quotaHit = true;
        }
      }
      this.writesSincePruneCheck += toInsert.length;
      this.scheduleLazyPrune(quotaHit);
    }

    return toInsert.length;
  }
}

let sharedStore: VectorStore | null = null;

export function getSharedVectorStore(): VectorStore {
  if (!sharedStore) {
    sharedStore = new VectorStore();
  }
  return sharedStore;
}
