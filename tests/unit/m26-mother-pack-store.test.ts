import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_WORLD_COLORS, sha256, type CanonPack } from '../../src/core';
import {
  MOTHER_PACK_DB_NAME,
  MOTHER_PACK_STORE_NAME,
  clearMotherPackMemoryFallbackForTests,
  exportMotherPackFilename,
  getMotherPack,
  getMotherPackByHash,
  listMotherPacks,
  removeMotherPack,
  resolveMotherPackOwner,
  saveMotherPack,
  updateMotherPackMeta,
} from '../../src/hosts/sillytavern/mother-pack-store';
import { demoRaw } from './helpers';

// -------------------------------------------------------------------------------------------------
// Pack Fixture Helper (distinct semantic hashes per variant)

function makeValidPackText(variant: string, opts?: { title?: string; pretty?: boolean }): string {
  const raw: CanonPack = demoRaw();
  raw.pack_id = `pack-${variant}`;
  raw.title = opts?.title ?? `World ${variant}`;
  raw.description = `Synthetic test pack variant ${variant}.`;
  return opts?.pretty ? JSON.stringify(raw, null, 2) : JSON.stringify(raw);
}

// -------------------------------------------------------------------------------------------------
// Strict Zero-localStorage Spy

function installZeroLocalStorageGuard() {
  const spy = {
    getItem: vi.fn(() => null),
    setItem: vi.fn(),
    removeItem: vi.fn(),
    clear: vi.fn(),
    key: vi.fn(() => null),
    get length() {
      return 0;
    },
  };
  vi.stubGlobal('localStorage', spy);
  return spy;
}

function assertZeroLocalStorageTouches(spy: ReturnType<typeof installZeroLocalStorageGuard>) {
  expect(spy.getItem).toHaveBeenCalledTimes(0);
  expect(spy.setItem).toHaveBeenCalledTimes(0);
  expect(spy.removeItem).toHaveBeenCalledTimes(0);
  expect(spy.clear).toHaveBeenCalledTimes(0);
  expect(spy.key).toHaveBeenCalledTimes(0);
}

// -------------------------------------------------------------------------------------------------
// Lightweight Compliant Fake IndexedDB (supports keyPath, single/composite indexes, cursors, async tx)

interface FakeKeyRange {
  __fakeOnly: true;
  value: unknown;
}

function unwrapKey(query: unknown): unknown {
  if (query && typeof query === 'object' && (query as FakeKeyRange).__fakeOnly) {
    return (query as FakeKeyRange).value;
  }
  return query;
}

function keysEqual(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => keysEqual(v, b[i]));
  }
  return a === b;
}

function extractKeyPath(record: Record<string, unknown>, keyPath: string | string[]): unknown {
  if (Array.isArray(keyPath)) {
    return keyPath.map((k) => record[k]);
  }
  return record[keyPath];
}

class FakeDOMStringList {
  private items: string[];
  constructor(initial: string[] = []) {
    this.items = [...initial];
  }
  contains(name: string): boolean {
    return this.items.includes(name);
  }
  add(name: string): void {
    if (!this.items.includes(name)) this.items.push(name);
  }
  get length(): number {
    return this.items.length;
  }
}

interface FakeStoreState {
  keyPath: string;
  records: Map<string, Record<string, unknown>>;
  indexes: Map<string, string | string[]>;
}

function createFakeIndexedDb() {
  const dbs = new Map<string, { version: number; stores: Map<string, FakeStoreState> }>();
  const stats = { opens: 0, gets: 0, puts: 0, deletes: 0, cursors: 0, counts: 0 };

  const fakeKeyRange = {
    only(value: unknown): FakeKeyRange {
      return { __fakeOnly: true, value };
    },
  };

  class FakeTx {
    oncomplete: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onabort: (() => void) | null = null;
    error: Error | null = null;
    aborted = false;
    private pending = 0;
    private completeScheduled = false;

    constructor(private dbState: { version: number; stores: Map<string, FakeStoreState> }) {}

    schedule(run: () => void) {
      this.pending++;
      queueMicrotask(() => {
        if (this.aborted) {
          this.pending--;
          return;
        }
        try {
          run();
        } catch (err) {
          this.error = err instanceof Error ? err : new Error(String(err));
          this.onerror?.();
        } finally {
          this.pending--;
          this.maybeComplete();
        }
      });
    }

    private maybeComplete() {
      if (this.aborted || this.pending > 0 || this.completeScheduled) return;
      this.completeScheduled = true;
      queueMicrotask(() => {
        this.completeScheduled = false;
        if (!this.aborted && this.pending === 0) {
          this.oncomplete?.();
        }
      });
    }

    abort() {
      if (this.aborted) return;
      this.aborted = true;
      queueMicrotask(() => this.onabort?.());
    }

    objectStore(name: string) {
      const st = this.dbState.stores.get(name);
      if (!st) throw new Error(`Missing object store ${name}`);
      return makeStoreFacade(this, st);
    }
  }

  function makeStoreFacade(tx: FakeTx, st: FakeStoreState) {
    const indexNames = new FakeDOMStringList([...st.indexes.keys()]);

    const makeCursorReq = (items: Record<string, unknown>[]) => {
      stats.cursors++;
      const req: { result: unknown; error: Error | null; onsuccess: (() => void) | null; onerror: (() => void) | null } = {
        result: null,
        error: null,
        onsuccess: null,
        onerror: null,
      };
      let idx = 0;
      const emitNext = () => {
        tx.schedule(() => {
          if (idx >= items.length) {
            req.result = null;
            req.onsuccess?.();
            return;
          }
          const value = structuredClone(items[idx++]);
          req.result = {
            value,
            continue: () => emitNext(),
          };
          req.onsuccess?.();
        });
      };
      emitNext();
      return req;
    };

    return {
      indexNames,
      createIndex(name: string, keyPath: string | string[]) {
        st.indexes.set(name, keyPath);
        indexNames.add(name);
        return {};
      },
      get(key: unknown) {
        stats.gets++;
        const target = unwrapKey(key);
        const req: { result: unknown; error: Error | null; onsuccess: (() => void) | null; onerror: (() => void) | null } = {
          result: undefined,
          error: null,
          onsuccess: null,
          onerror: null,
        };
        tx.schedule(() => {
          const found = st.records.get(String(target));
          req.result = found ? structuredClone(found) : undefined;
          req.onsuccess?.();
        });
        return req;
      },
      put(value: Record<string, unknown>) {
        stats.puts++;
        const req: { result: unknown; error: Error | null; onsuccess: (() => void) | null; onerror: (() => void) | null } = {
          result: undefined,
          error: null,
          onsuccess: null,
          onerror: null,
        };
        tx.schedule(() => {
          const k = String(value[st.keyPath]);
          st.records.set(k, structuredClone(value));
          req.result = k;
          req.onsuccess?.();
        });
        return req;
      },
      delete(key: unknown) {
        stats.deletes++;
        const target = unwrapKey(key);
        const req: { result: unknown; error: Error | null; onsuccess: (() => void) | null; onerror: (() => void) | null } = {
          result: undefined,
          error: null,
          onsuccess: null,
          onerror: null,
        };
        tx.schedule(() => {
          st.records.delete(String(target));
          req.onsuccess?.();
        });
        return req;
      },
      openCursor() {
        return makeCursorReq([...st.records.values()]);
      },
      index(indexName: string) {
        const kp = st.indexes.get(indexName);
        if (!kp) throw new Error(`Missing index ${indexName}`);
        const matches = (query?: unknown) => {
          const all = [...st.records.values()];
          if (query === undefined) return all;
          const target = unwrapKey(query);
          return all.filter((rec) => keysEqual(extractKeyPath(rec, kp), target));
        };
        return {
          get(query: unknown) {
            stats.gets++;
            const req: { result: unknown; error: Error | null; onsuccess: (() => void) | null; onerror: (() => void) | null } = {
              result: undefined,
              error: null,
              onsuccess: null,
              onerror: null,
            };
            tx.schedule(() => {
              const found = matches(query)[0];
              req.result = found ? structuredClone(found) : undefined;
              req.onsuccess?.();
            });
            return req;
          },
          count(query?: unknown) {
            stats.counts++;
            const req: { result: number; error: Error | null; onsuccess: (() => void) | null; onerror: (() => void) | null } = {
              result: 0,
              error: null,
              onsuccess: null,
              onerror: null,
            };
            tx.schedule(() => {
              req.result = matches(query).length;
              req.onsuccess?.();
            });
            return req;
          },
          openCursor(query?: unknown) {
            return makeCursorReq(matches(query));
          },
        };
      },
    };
  }

  const factory = {
    open(name: string, version = 1) {
      stats.opens++;
      const req: {
        result: unknown;
        error: Error | null;
        transaction: FakeTx | null;
        onupgradeneeded: (() => void) | null;
        onsuccess: (() => void) | null;
        onerror: (() => void) | null;
      } = {
        result: null,
        error: null,
        transaction: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
      };
      queueMicrotask(() => {
        let dbState = dbs.get(name);
        const isUpgrade = !dbState || version > dbState.version;
        if (!dbState) {
          dbState = { version, stores: new Map() };
          dbs.set(name, dbState);
        } else if (isUpgrade) {
          dbState.version = version;
        }
        const objectStoreNames = new FakeDOMStringList([...dbState.stores.keys()]);
        const upgradeTx = new FakeTx(dbState);
        const dbObj = {
          name,
          version: dbState.version,
          objectStoreNames,
          onversionchange: null as (() => void) | null,
          createObjectStore(storeName: string, opts?: { keyPath?: string }) {
            const st: FakeStoreState = {
              keyPath: opts?.keyPath || 'id',
              records: new Map(),
              indexes: new Map(),
            };
            dbState!.stores.set(storeName, st);
            objectStoreNames.add(storeName);
            return makeStoreFacade(upgradeTx, st);
          },
          transaction(_storeName: string, _mode: IDBTransactionMode) {
            return new FakeTx(dbState!);
          },
          close() {},
        };
        req.result = dbObj;
        req.transaction = upgradeTx;
        if (isUpgrade && req.onupgradeneeded) {
          req.onupgradeneeded();
        }
        req.onsuccess?.();
      });
      return req;
    },
  };

  return { factory, fakeKeyRange, stats, dbs };
}

// -------------------------------------------------------------------------------------------------
// Shared Dual-Backend Contract Suite (runs on BOTH Memory Fallback AND Fake IndexedDB)

function runMotherPackStoreContract(
  label: string,
  setupBackend: () => { assertBackendUsed?: () => void },
) {
  describe(`M26 mother-pack-store (${label})`, () => {
    let lsSpy: ReturnType<typeof installZeroLocalStorageGuard>;
    let backend: { assertBackendUsed?: () => void };

    beforeEach(() => {
      clearMotherPackMemoryFallbackForTests();
      lsSpy = installZeroLocalStorageGuard();
      backend = setupBackend();
    });

    afterEach(() => {
      assertZeroLocalStorageTouches(lsSpy);
      clearMotherPackMemoryFallbackForTests();
      vi.unstubAllGlobals();
    });

    it('enforces strict multi-account isolation (ownerA vs ownerB) across save, list, get, getByHash, update, and remove', async () => {
      const pack1 = makeValidPackText('harbor-a', { title: 'Harbor A' });
      const pack2 = makeValidPackText('spire-b', { title: 'Spire B' });

      const savedA1 = await saveMotherPack(pack1, { owner: 'ownerA', sourceKind: 'upload', tags: ['alpha'] });
      const savedB1 = await saveMotherPack(pack1, { owner: 'ownerB', sourceKind: 'library', tags: ['beta'] });
      const savedB2 = await saveMotherPack(pack2, { owner: 'ownerB', sourceKind: 'studio' });

      expect(savedA1.ok).toBe(true);
      expect(savedB1.ok).toBe(true);
      expect(savedB2.ok).toBe(true);
      if (!savedA1.ok || !savedB1.ok || !savedB2.ok) return;

      // Same pack saved under two accounts is stored independently (not deduplicated across accounts)
      expect(savedA1.deduplicated).toBe(false);
      expect(savedB1.deduplicated).toBe(false);
      expect(savedA1.meta.owner).toBe('ownerA');
      expect(savedB1.meta.owner).toBe('ownerB');
      expect(savedA1.meta.hash).toBe(savedB1.meta.hash);

      // List returns strictly owner-scoped metadata and NEVER includes bulky packText
      const listA = await listMotherPacks('ownerA');
      const listB = await listMotherPacks('ownerB');
      expect(listA.map((m) => m.id)).toEqual([savedA1.meta.id]);
      expect(listB.map((m) => m.id).sort()).toEqual([savedB1.meta.id, savedB2.meta.id].sort());
      for (const meta of [...listA, ...listB]) {
        expect('packText' in meta).toBe(false);
        expect((meta as { packText?: string }).packText).toBeUndefined();
      }

      // Cross-account reads return null
      expect(await getMotherPack(savedA1.meta.id, 'ownerB')).toBeNull();
      expect(await getMotherPack(savedB2.meta.id, 'ownerA')).toBeNull();
      expect(await getMotherPackByHash(savedB2.meta.hash, 'ownerA')).toBeNull();

      // Own-account reads return full record with packText
      const fullA1 = await getMotherPack(savedA1.meta.id, 'ownerA');
      const fullA1ByHash = await getMotherPackByHash(savedA1.meta.hash, 'ownerA');
      expect(fullA1?.packText).toBe(pack1);
      expect(fullA1ByHash?.id).toBe(savedA1.meta.id);
      expect(fullA1ByHash?.packText).toBe(pack1);

      // Cross-account update and remove are rejected cleanly without touching ownerA's data
      expect(await updateMotherPackMeta(savedA1.meta.id, { title: 'Tampered' }, 'ownerB')).toBeNull();
      expect(await removeMotherPack(savedA1.meta.id, 'ownerB')).toBe(false);
      expect((await getMotherPack(savedA1.meta.id, 'ownerA'))?.title).toBe('Harbor A');

      // Own-account update & remove succeed
      const updated = await updateMotherPackMeta(
        savedA1.meta.id,
        { title: 'Harbor A Revised', colorHex: '#22c55e', tags: [' tag1 ', 'tag1', 'tag2', ''] },
        'ownerA',
      );
      expect(updated).not.toBeNull();
      expect(updated!.title).toBe('Harbor A Revised');
      expect(updated!.colorHex).toBe('#22c55e');
      expect(updated!.tags).toEqual(['tag1', 'tag2']);

      expect(await removeMotherPack(savedA1.meta.id, 'ownerA')).toBe(true);
      expect(await removeMotherPack(savedA1.meta.id, 'ownerA')).toBe(false);
      expect(await getMotherPack(savedA1.meta.id, 'ownerA')).toBeNull();
      // ownerB's identical-hash copy remains untouched
      expect(await getMotherPack(savedB1.meta.id, 'ownerB')).not.toBeNull();

      backend.assertBackendUsed?.();
    });

    it('deduplicates same-account same-hash saves while preserving original id & savedAt', async () => {
      const compactText = makeValidPackText('dedup-world', { title: 'Original Title', pretty: false });
      const prettyText = makeValidPackText('dedup-world', { title: 'Original Title', pretty: true });

      const first = await saveMotherPack(compactText, {
        owner: 'ownerDedup',
        sourceKind: 'upload',
        colorHex: '#ff6600',
        tags: ['first'],
      });
      expect(first.ok).toBe(true);
      if (!first.ok) return;
      expect(first.deduplicated).toBe(false);

      // Re-save semantically identical pack with different whitespace formatting
      const second = await saveMotherPack(prettyText, {
        owner: 'ownerDedup',
        title: 'Updated Display Title',
        tags: ['updated', 'updated'],
      });
      expect(second.ok).toBe(true);
      if (!second.ok) return;

      expect(second.deduplicated).toBe(true);
      expect(second.meta.id).toBe(first.meta.id);
      expect(second.meta.savedAt).toBe(first.meta.savedAt);
      expect(second.meta.updatedAt).toBeGreaterThanOrEqual(first.meta.updatedAt);
      expect(second.meta.hash).toBe(first.meta.hash);
      expect(second.meta.title).toBe('Updated Display Title');
      expect(second.meta.colorHex).toBe('#ff6600'); // preserved when not overridden
      expect(second.meta.tags).toEqual(['updated']);

      const all = await listMotherPacks('ownerDedup');
      expect(all).toHaveLength(1);
      expect((await getMotherPack(first.meta.id, 'ownerDedup'))?.packText).toBe(prettyText);

      backend.assertBackendUsed?.();
    });

    it('cycles default world color palette deterministically for successive distinct packs', async () => {
      const assignedColors: string[] = [];
      for (let i = 0; i < 5; i++) {
        const res = await saveMotherPack(makeValidPackText(`color-${i}`), { owner: 'ownerColors' });
        expect(res.ok).toBe(true);
        if (res.ok) assignedColors.push(res.meta.colorHex);
      }

      expect(assignedColors).toEqual([
        DEFAULT_WORLD_COLORS[0],
        DEFAULT_WORLD_COLORS[1],
        DEFAULT_WORLD_COLORS[2],
        DEFAULT_WORLD_COLORS[3],
        DEFAULT_WORLD_COLORS[0],
      ]);
      backend.assertBackendUsed?.();
    });

    it('returns localized Chinese validation errors for empty, malformed, lorebook, v1.0.0, schema-invalid, and semantic-invalid packs', async () => {
      const emptyRes = await saveMotherPack('   ', { owner: 'ownerErr' });
      expect(emptyRes.ok).toBe(false);
      if (!emptyRes.ok) expect(emptyRes.errors[0]).toContain('历史包内容为空');

      const badJsonRes = await saveMotherPack('{ not valid json', { owner: 'ownerErr' });
      expect(badJsonRes.ok).toBe(false);
      if (!badJsonRes.ok) expect(badJsonRes.errors[0]).toContain('JSON 格式无效');

      const lorebookRes = await saveMotherPack(
        JSON.stringify({ entries: { '0': { uid: 0, key: ['harbor'], content: 'World Info entry' } } }),
        { owner: 'ownerErr' },
      );
      expect(lorebookRes.ok).toBe(false);
      if (!lorebookRes.ok) expect(lorebookRes.errors[0]).toContain('世界书');

      const v1Pack = { ...demoRaw(), schema_version: '1.0.0' };
      const oldVerRes = await saveMotherPack(JSON.stringify(v1Pack), { owner: 'ownerErr' });
      expect(oldVerRes.ok).toBe(false);
      if (!oldVerRes.ok) expect(oldVerRes.errors[0]).toContain('旧版格式');

      const schemaBrokenRes = await saveMotherPack(JSON.stringify({ schema_version: '2.0.0', pack_id: 'broken' }), {
        owner: 'ownerErr',
      });
      expect(schemaBrokenRes.ok).toBe(false);
      if (!schemaBrokenRes.ok) expect(schemaBrokenRes.errors[0]).toContain('结构校验失败');

      const semanticBroken = demoRaw();
      semanticBroken.events[0].entity_ids.push('nonexistent_entity_id');
      const semRes = await saveMotherPack(JSON.stringify(semanticBroken), { owner: 'ownerErr' });
      expect(semRes.ok).toBe(false);
      if (!semRes.ok) expect(semRes.errors[0]).toContain('语义校验失败');

      // Nothing invalid was persisted
      expect(await listMotherPacks('ownerErr')).toEqual([]);
    });
  });
}

// Run full contract on Path 1: In-Memory Fallback
runMotherPackStoreContract('memory fallback path', () => {
  vi.stubGlobal('indexedDB', undefined);
  return {};
});

// Run full contract on Path 2: Lightweight Fake IndexedDB
runMotherPackStoreContract('fake IndexedDB path', () => {
  const fake = createFakeIndexedDb();
  vi.stubGlobal('indexedDB', fake.factory);
  vi.stubGlobal('IDBKeyRange', fake.fakeKeyRange);
  return {
    assertBackendUsed: () => {
      expect(fake.stats.opens).toBeGreaterThan(0);
      expect(fake.stats.puts).toBeGreaterThan(0);
      expect(fake.dbs.has(MOTHER_PACK_DB_NAME)).toBe(true);
      expect(fake.dbs.get(MOTHER_PACK_DB_NAME)!.stores.has(MOTHER_PACK_STORE_NAME)).toBe(true);
    },
  };
});

// -------------------------------------------------------------------------------------------------
// Utility Helpers & IndexedDB Error Degradation

describe('M26 mother-pack-store helpers & error degradation', () => {
  let lsSpy: ReturnType<typeof installZeroLocalStorageGuard>;

  beforeEach(() => {
    clearMotherPackMemoryFallbackForTests();
    lsSpy = installZeroLocalStorageGuard();
  });

  afterEach(() => {
    assertZeroLocalStorageTouches(lsSpy);
    clearMotherPackMemoryFallbackForTests();
    vi.unstubAllGlobals();
  });

  it('resolves owner across explicit param, ST handle hash, single-account mode, and local fallback', () => {
    expect(resolveMotherPackOwner('  explicit-user  ')).toBe('explicit-user');

    vi.stubGlobal('SillyTavern', {
      getContext: () => ({ currentUser: { handle: 'navigator_01' }, accountsEnabled: true }),
    });
    expect(resolveMotherPackOwner()).toBe(sha256('navigator_01'));

    vi.stubGlobal('SillyTavern', {
      getContext: () => ({ currentUser: null, accountsEnabled: false }),
    });
    expect(resolveMotherPackOwner()).toBe('single');

    vi.stubGlobal('SillyTavern', {
      getContext: () => {
        throw new Error('no host context');
      },
    });
    expect(resolveMotherPackOwner()).toBe('local');
  });

  it('generates safe cross-platform .canon.json filenames via exportMotherPackFilename', () => {
    expect(
      exportMotherPackFilename({ title: '星港纪事: 第一章 / 试行?', packId: 'harbor_pack', version: '2.1.0' }),
    ).toBe('星港纪事_第一章_试行-harbor_pack-2.1.0.canon.json');

    // Deduplicates identical title and packId (case-insensitive)
    expect(
      exportMotherPackFilename({ title: 'Harbor', packId: 'harbor', version: '1.0.0' }),
    ).toBe('Harbor-1.0.0.canon.json');

    // Empty metadata falls back safely
    expect(exportMotherPackFilename({ title: '///', packId: '***', version: '' })).toBe('mother-pack.canon.json');

    // Windows reserved device names are prefixed safely
    expect(exportMotherPackFilename({ title: 'CON', packId: '', version: '' })).toBe('pack-CON.canon.json');
    expect(exportMotherPackFilename({ title: 'nul', packId: '', version: '' })).toBe('pack-nul.canon.json');
    expect(exportMotherPackFilename({ title: 'COM1', packId: '', version: '' })).toBe('pack-COM1.canon.json');
  });

  it('degrades smoothly to in-memory fallback when IndexedDB throws on open', async () => {
    vi.stubGlobal('indexedDB', {
      open: () => {
        throw new Error('SecurityError: IndexedDB disabled in private mode');
      },
    });
    const res = await saveMotherPack(makeValidPackText('fallback-test'), { owner: 'ownerFallback' });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect((await listMotherPacks('ownerFallback')).map((m) => m.id)).toEqual([res.meta.id]);
    expect((await getMotherPack(res.meta.id, 'ownerFallback'))?.id).toBe(res.meta.id);
  });
});
