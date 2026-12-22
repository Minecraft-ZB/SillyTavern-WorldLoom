import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { sha256, type CampaignData, type MonitorStart } from '../../src/core';
import {
  setUserFileTransportForTests,
  type UserFileTransport,
} from '../../src/hosts/sillytavern/user-file-store';
import {
  mergeMonitorEntries,
  MonitorCenter,
  monitorHistoryFileName,
  sanitizeMonitorEntries,
} from '../../src/hosts/sillytavern/monitor-ui';
import {
  addThread,
  currentThread,
  emptyBook,
  notebook,
  remember,
  workshopThreadsFileName,
  type Notebook,
} from '../../src/hosts/sillytavern/workshop-history';
import {
  archive,
  workshopUndoFileName,
} from '../../src/hosts/sillytavern/workshop-session';
import {
  draftFile,
  localRecord,
  worldStudioDraftFileName,
} from '../../src/hosts/sillytavern/world-files';
import type { Draft } from '../../src/hosts/sillytavern/world-draft';
import {
  BROWSER_STORAGE_ALLOWLIST,
  checkBrowserStorageUsage,
} from '../../scripts/check-boundary.mjs';
import { ROOT } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */

function createMockServer(opts: { failReads?: boolean; failWrites?: boolean } = {}) {
  const files = new Map<string, string>();
  let failReads = Boolean(opts.failReads);
  let failWrites = Boolean(opts.failWrites);

  const transport: UserFileTransport = {
    async readText(name: string): Promise<string | null> {
      if (failReads) throw new Error('Simulated server offline (read)');
      return files.has(name) ? files.get(name)! : null;
    },
    async writeText(name: string, text: string): Promise<void> {
      if (failWrites) throw new Error('Simulated server offline (write)');
      files.set(name, text);
    },
    async deleteFile(name: string): Promise<void> {
      if (failWrites) throw new Error('Simulated server offline (delete)');
      files.delete(name);
    },
  };

  return {
    files,
    transport,
    setOffline(offline: boolean) {
      failReads = offline;
      failWrites = offline;
    },
  };
}

function createFakeLocalStorage() {
  const map = new Map<string, string>();
  return {
    map,
    api: {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => { map.set(k, String(v)); },
      removeItem: (k: string) => { map.delete(k); },
      clear: () => { map.clear(); },
    },
  };
}

/** Minimal synchronous-callback-faithful in-memory IndexedDB stub for Node unit tests. */
function createFakeIndexedDb(opts: { failAll?: boolean } = {}) {
  const dbs = new Map<string, Map<string, Map<string, any>>>();
  let failAll = Boolean(opts.failAll);

  const factory: any = {
    open(dbName: string) {
      const req: any = {
        result: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        onblocked: null,
      };
      queueMicrotask(() => {
        if (failAll) {
          req.onerror?.();
          return;
        }
        let stores = dbs.get(dbName);
        const isNew = !stores;
        if (!stores) {
          stores = new Map();
          dbs.set(dbName, stores);
        }
        const db: any = {
          createObjectStore(storeName: string) {
            if (!stores!.has(storeName)) stores!.set(storeName, new Map());
            return {};
          },
          close() {},
          transaction(storeName: string, _mode: string) {
            if (!stores!.has(storeName)) stores!.set(storeName, new Map());
            const table = stores!.get(storeName)!;
            let aborted = false;
            const pendingOps: Array<() => void> = [];
            const tx: any = {
              oncomplete: null,
              onabort: null,
              onerror: null,
              abort() {
                aborted = true;
              },
              objectStore() {
                return {
                  get(key: string) {
                    const opReq: any = { result: undefined, onsuccess: null, onerror: null };
                    pendingOps.push(() => {
                      const val = table.get(key);
                      opReq.result = val === undefined ? undefined : structuredClone(val);
                      opReq.onsuccess?.();
                    });
                    return opReq;
                  },
                  put(val: any, key: string) {
                    const opReq: any = { result: key, onsuccess: null, onerror: null };
                    pendingOps.push(() => {
                      table.set(key, structuredClone(val));
                      opReq.onsuccess?.();
                    });
                    return opReq;
                  },
                  delete(key: string) {
                    const opReq: any = { result: undefined, onsuccess: null, onerror: null };
                    pendingOps.push(() => {
                      table.delete(key);
                      opReq.onsuccess?.();
                    });
                    return opReq;
                  },
                };
              },
            };
            queueMicrotask(() => {
              while (pendingOps.length > 0 && !aborted) {
                const fn = pendingOps.shift()!;
                fn();
              }
              if (aborted) tx.onabort?.();
              else tx.oncomplete?.();
            });
            return tx;
          },
        };
        req.result = db;
        if (isNew) req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    },
  };

  return {
    dbs,
    factory,
    setFail(fail: boolean) { failAll = fail; },
  };
}

function walkSrcTs(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory()
      ? walkSrcTs(p)
      : /\.ts$/.test(f) && !/\.d\.ts$/.test(f)
        ? [p]
        : [];
  });
}

afterEach(() => {
  setUserFileTransportForTests(undefined);
  vi.unstubAllGlobals();
});

// ===========================================================================
// 1. MonitorCenter Server-First
// ===========================================================================
describe('M28.13h Part 1: MonitorCenter Server-First sync, merge, legacy migration & offline fallback', () => {
  const mkStart = (id: string, started: number): MonitorStart => ({
    id,
    op: 'normal',
    revision: 1,
    messages: 4,
    started,
    pack: '2.2.0',
  });

  it('syncs Device A monitor entries to server so empty Device B hydrates them, merges concurrent A/B records capped at 20, and never writes captions or secrets', async () => {
    const server = createMockServer();
    setUserFileTransportForTests(server.transport);

    const lsA = createFakeLocalStorage();
    vi.stubGlobal('localStorage', lsA.api);

    const scope = 'acct-monitor-demo';
    const file = monitorHistoryFileName(scope);
    expect(file).toMatch(/^canon-monitor-v2-[0-9a-f]{12}\.json$/);

    // Device A records an entry with a secret-like failure detail & a live memory-only caption
    const centerA = new MonitorCenter(scope, () => 'ready');
    await centerA.flushServerSync();

    const recA = centerA.begin(mkStart('op-a1', 10_000));
    const done = recA.begin('draft');
    recA.showLocally('draft', '内存事件标题（绝不落盘）', done);
    done('fallback', 'HTTP 401 Authorization: Bearer sk-live-secret-999999999999');
    recA.finish({ outcome: 'committed', revision: 2, notes: ['apiKey=demo-secret-abc'] });
    await centerA.flushServerSync();

    // Verify server JSON has NO memory caption and NO raw secret
    const rawServer = server.files.get(file);
    expect(rawServer).toBeDefined();
    expect(rawServer).not.toContain('内存事件标题');
    expect(rawServer).not.toContain('sk-live-secret-999999999999');
    expect(rawServer).not.toContain('demo-secret-abc');

    // Device B starts with completely empty localStorage -> hydrates op-a1 from server!
    const lsB = createFakeLocalStorage();
    vi.stubGlobal('localStorage', lsB.api);
    const centerB = new MonitorCenter(scope, () => 'ready');
    await centerB.flushServerSync();
    expect(centerB.latest?.id).toBe('op-a1');

    // Concurrent writes from A and B (total > 20 distinct IDs) merge cleanly by ID and cap at 20
    const recB = centerB.begin(mkStart('op-b1', 12_000));
    recB.finish({ outcome: 'committed', revision: 3, notes: [] });
    const recA2 = centerA.begin(mkStart('op-a2', 11_000));
    recA2.finish({ outcome: 'committed', revision: 2, notes: [] });
    await Promise.all([centerA.flushServerSync(), centerB.flushServerSync()]);

    const mergedOnServer = sanitizeMonitorEntries(JSON.parse(server.files.get(file)!), 20);
    expect(mergedOnServer.map((e) => e.id)).toEqual(['op-b1', 'op-a2', 'op-a1']);

    // Pure mergeMonitorEntries test: in-progress first, then started desc, cap 20
    const manyA = Array.from({ length: 15 }, (_, i) => ({
      id: `a-${i}`,
      op: 'normal',
      version: '2.2.0',
      started: 1000 + i * 10,
      ended: 1005 + i * 10,
      messages: 1,
      revision: 1,
      pack: '2.2.0',
      outcome: 'committed',
      steps: [],
      calls: [],
      notes: [],
    }));
    const manyB = Array.from({ length: 15 }, (_, i) => ({
      id: `b-${i}`,
      op: 'normal',
      version: '2.2.0',
      started: 1005 + i * 10,
      ended: 1010 + i * 10,
      messages: 1,
      revision: 1,
      pack: '2.2.0',
      outcome: 'committed',
      steps: [],
      calls: [],
      notes: [],
    }));
    const liveEntry = {
      id: 'live-1',
      op: 'normal',
      version: '2.2.0',
      started: 500,
      messages: 1,
      revision: 1,
      pack: '2.2.0',
      outcome: '',
      steps: [],
      calls: [],
      notes: [],
    };
    const merged20 = mergeMonitorEntries([liveEntry, ...manyA], manyB, 20);
    expect(merged20).toHaveLength(20);
    expect(merged20[0].id).toBe('live-1');
    expect(merged20[1].id).toBe('b-14');

    centerA.disconnect();
    centerB.disconnect();
  });

  it('auto-migrates legacy localStorage monitor entries when server returns 404, and degrades gracefully when server is offline', async () => {
    const scope = 'acct-monitor-mig';
    const file = monitorHistoryFileName(scope);

    // Step 1: Legacy browser before M28.13h (server unavailable) saves local monitor entry
    setUserFileTransportForTests(null);
    const ls = createFakeLocalStorage();
    vi.stubGlobal('localStorage', ls.api);
    const legacyCenter = new MonitorCenter(scope, () => 'ready');
    legacyCenter.begin(mkStart('legacy-1', 5000)).finish({ outcome: 'committed', revision: 1, notes: [] });
    legacyCenter.disconnect();

    // Step 2: Server comes online (404 initially) -> constructor hydrates and auto-migrates legacy entry!
    const server = createMockServer();
    setUserFileTransportForTests(server.transport);
    const onlineCenter = new MonitorCenter(scope, () => 'ready');
    await onlineCenter.flushServerSync();

    expect(server.files.has(file)).toBe(true);
    const uploaded = sanitizeMonitorEntries(JSON.parse(server.files.get(file)!), 20);
    expect(uploaded.map((e) => e.id)).toEqual(['legacy-1']);

    // Step 3: Server goes offline -> saving new entry must NOT throw and still persists to localStorage
    server.setOffline(true);
    onlineCenter.begin(mkStart('offline-2', 6000)).finish({ outcome: 'committed', revision: 2, notes: [] });
    await onlineCenter.flushServerSync();
    expect(onlineCenter.latest?.id).toBe('offline-2');
    const cachedLocal = sanitizeMonitorEntries(JSON.parse(ls.map.get('canon-monitor.v2.' + scope) || '[]'), 20);
    expect(cachedLocal[0].id).toBe('offline-2');
    onlineCenter.disconnect();
  });
});

// ===========================================================================
// 2. Workshop Threads (`notebook`) Server-First
// ===========================================================================
describe('M28.13h Part 2: workshop-history notebook Server-First, serial CAS conflict & legacy IDB migration', () => {
  it('reads/writes cross-device via user/files/, increments serial, and strictly rejects CAS serial conflicts without swallowing into fallback', async () => {
    const server = createMockServer();
    setUserFileTransportForTests(server.transport);
    const idb = createFakeIndexedDb();
    vi.stubGlobal('indexedDB', idb.factory);

    const scope = 'chat-ws-1::branch-main';
    const file = workshopThreadsFileName(scope);
    expect(file).toMatch(/^canon-workshop-threads-[0-9a-f]{12}\.json$/);

    // Device A loads empty book (serial 0), appends a line, and writes (serial -> 1)
    const bookA = await notebook(scope);
    expect(bookA.serial).toBe(0);
    remember(currentThread(bookA), { who: '你', body: '核对一下昨天港口的事件顺序。' });
    const saved1 = await notebook(scope, bookA);
    expect(saved1.serial).toBe(1);
    expect(server.files.has(file)).toBe(true);

    // Device B (brand-new empty IDB!) reads directly from server and gets Device A's thread
    const idbB = createFakeIndexedDb();
    vi.stubGlobal('indexedDB', idbB.factory);
    const bookB = await notebook(scope);
    expect(bookB.serial).toBe(1);
    expect(currentThread(bookB).lines[0].body).toContain('核对一下昨天港口的事件顺序');

    // Device B writes next update (serial 1 -> 2)
    addThread(bookB);
    remember(currentThread(bookB), { who: '你', body: '第二个话题。' });
    const saved2 = await notebook(scope, bookB);
    expect(saved2.serial).toBe(2);

    // Stale Device A tries to write with outdated serial 1 -> MUST reject with exact conflict error!
    await expect(notebook(scope, saved1)).rejects.toThrow('此聊天的工作台历史已在其他页面更新');

    // Confirm server still holds serial 2 untouched
    const latest = await notebook(scope);
    expect(latest.serial).toBe(2);
  });

  it('auto-migrates legacy IndexedDB notebook on server 404 and gracefully falls back to IDB when server is offline', async () => {
    const idb = createFakeIndexedDb();
    vi.stubGlobal('indexedDB', idb.factory);
    const scope = 'chat-ws-mig';
    const file = workshopThreadsFileName(scope);

    // Step 1: Legacy offline browser writes directly to IndexedDB
    setUserFileTransportForTests(null);
    const b0 = await notebook(scope);
    remember(currentThread(b0), { who: '你', body: '旧浏览器里存下的工作台提问' });
    const legacySaved = await notebook(scope, b0);
    expect(legacySaved.serial).toBe(1);

    // Step 2: Server comes online (404 initially) -> read migrates legacy notebook to server!
    const server = createMockServer();
    setUserFileTransportForTests(server.transport);
    const loaded = await notebook(scope);
    expect(loaded.serial).toBe(1);
    expect(currentThread(loaded).lines[0].body).toBe('旧浏览器里存下的工作台提问');
    expect(server.files.has(file)).toBe(true);

    // Step 3: Server goes offline -> write falls back gracefully to IndexedDB
    server.setOffline(true);
    remember(currentThread(loaded), { who: '工作台', body: '离线兜底写入的一条回复' });
    const offlineSaved = await notebook(scope, loaded);
    expect(offlineSaved.serial).toBe(2);
    const checkOffline = await notebook(scope);
    expect(checkOffline.serial).toBe(2);
    expect(currentThread(checkOffline).lines).toHaveLength(2);
  });
});

// ===========================================================================
// 3. Workshop Undo Archive (`archive`) Server-First
// ===========================================================================
describe('M28.13h Part 3: workshop-session undo archive Server-First, 2-row cap, migration & dual-failure block', () => {
  const mkUndoRow = (scope: string, tag: string, at: number) => ({
    scope,
    before: { revision: 1, chatId: 'c1', branchId: 'b1' } as unknown as CampaignData,
    after: `stamp-${tag}`,
    texts: [],
    edits: [],
    at,
  });

  it('round-trips cross-device via user/files/, caps at 2 snapshots, and auto-migrates legacy IDB snapshots on 404', async () => {
    const scope = 'chat-undo-1';
    const file = workshopUndoFileName(scope);
    expect(file).toMatch(/^canon-workshop-undo-[0-9a-f]{12}\.json$/);

    // Legacy IDB write first (server off)
    const idb = createFakeIndexedDb();
    vi.stubGlobal('indexedDB', idb.factory);
    setUserFileTransportForTests(null);
    await archive(scope).put([mkUndoRow(scope, 'legacy', 1000)]);

    // Turn server on (404 initially) -> load migrates legacy row to server!
    const server = createMockServer();
    setUserFileTransportForTests(server.transport);
    const migrated = await archive(scope).load();
    expect(migrated).toHaveLength(1);
    expect(migrated[0].after).toBe('stamp-legacy');
    expect(server.files.has(file)).toBe(true);

    // Put 3 rows -> capped at 2 on server & visible from empty Device B!
    await archive(scope).put([
      mkUndoRow(scope, 'r3', 3000),
      mkUndoRow(scope, 'r2', 2000),
      mkUndoRow(scope, 'r1', 1000),
    ]);
    vi.stubGlobal('indexedDB', createFakeIndexedDb().factory);
    const onDeviceB = await archive(scope).load();
    expect(onDeviceB).toHaveLength(2);
    expect(onDeviceB.map((r) => r.after)).toEqual(['stamp-r3', 'stamp-r2']);
  });

  it('falls back to IDB if server write fails, and throws clear blocking error if BOTH server and IDB fail', async () => {
    const scope = 'chat-undo-fail';
    const server = createMockServer({ failReads: true, failWrites: true });
    setUserFileTransportForTests(server.transport);

    // Server fails, IDB succeeds -> allowed to proceed
    const idb = createFakeIndexedDb();
    vi.stubGlobal('indexedDB', idb.factory);
    await expect(archive(scope).put([mkUndoRow(scope, 'idb-ok', 4000)])).resolves.toBeUndefined();
    const fallbackLoaded = await archive(scope).load();
    expect(fallbackLoaded).toHaveLength(1);
    expect(fallbackLoaded[0].after).toBe('stamp-idb-ok');

    // BOTH server AND IDB fail -> must throw clear blocking error!
    idb.setFail(true);
    await expect(archive(scope).put([mkUndoRow(scope, 'both-fail', 5000)])).rejects.toThrow(
      '无法保存撤销快照，已暂停写入。请检查服务器连接或站点存储空间。',
    );
  });
});

// ===========================================================================
// 4. World Studio Draft (`draftFile`) Server-First
// ===========================================================================
describe('M28.13h Part 4: world-files draftFile Server-First, account guard, delete cleanup & legacy migration', () => {
  const HANDLE = 'studio-tester';
  const OWNER = sha256(HANDLE);
  const sampleDraft = (title: string): Draft => ({
    title,
    text: '第一幕：港口起雾。',
    checks: {},
  } as unknown as Draft);

  function stubSTAccount(handle: string) {
    vi.stubGlobal('SillyTavern', {
      getContext: () => ({ currentUser: { handle }, accountsEnabled: true }),
    });
  }

  it('enforces account guard strictly, supports cross-device write/read/delete without IDB resurrection, and ignores mismatched owner envelopes', async () => {
    stubSTAccount(HANDLE);
    const server = createMockServer();
    setUserFileTransportForTests(server.transport);
    const idb = createFakeIndexedDb();
    vi.stubGlobal('indexedDB', idb.factory);

    expect(worldStudioDraftFileName()).toBe('canon-world-studio-draft-v1.json');

    // Empty or wrong owner MUST reject immediately!
    await expect(draftFile('', 'read')).rejects.toThrow('无法确认当前酒馆账户');
    await expect(draftFile('wrong-owner-hash', 'write', sampleDraft('x'))).rejects.toThrow('无法确认当前酒馆账户');

    // Device A writes draft -> Device B (empty IDB) reads it cleanly from server
    await draftFile(OWNER, 'write', sampleDraft('北境编年史草稿'));
    expect(server.files.has(worldStudioDraftFileName())).toBe(true);

    const idbB = createFakeIndexedDb();
    vi.stubGlobal('indexedDB', idbB.factory);
    const onB = await draftFile(OWNER, 'read');
    expect((onB as any)?.title).toBe('北境编年史草稿');

    // Delete removes BOTH server file AND local IDB mirror so stale local cache cannot resurrect it
    await draftFile(OWNER, 'delete');
    expect(server.files.has(worldStudioDraftFileName())).toBe(false);
    expect(await draftFile(OWNER, 'read')).toBeUndefined();

    // Cross-account envelope owner mismatch on server is safely ignored
    server.files.set(
      worldStudioDraftFileName(),
      JSON.stringify({ version: 1, owner: 'someone-else', updatedAt: Date.now(), draft: sampleDraft('别家草稿') }),
    );
    expect(await draftFile(OWNER, 'read')).toBeUndefined();
  });

  it('auto-migrates legacy IndexedDB draft to server when server returns 404', async () => {
    stubSTAccount(HANDLE);
    const idb = createFakeIndexedDb();
    vi.stubGlobal('indexedDB', idb.factory);

    // Seed legacy local IndexedDB draft directly (pre-M28.13h)
    await localRecord<Draft>(OWNER, OWNER, 'write', sampleDraft('旧版工坊草稿'));

    const server = createMockServer();
    setUserFileTransportForTests(server.transport);
    const readBack = await draftFile(OWNER, 'read');
    expect((readBack as any)?.title).toBe('旧版工坊草稿');
    expect(server.files.has(worldStudioDraftFileName())).toBe(true);
  });
});

// ===========================================================================
// 5. Shift Left Browser Storage Allowlist Gate (`scripts/check-boundary.mjs`)
// ===========================================================================
describe('M28.13h Part 5: Shift Left browser storage allowlist gate in scripts/check-boundary.mjs', () => {
  it('passes cleanly on the real src/ tree and confirms all 19 allowlisted paths exist', () => {
    expect(Object.keys(BROWSER_STORAGE_ALLOWLIST)).toHaveLength(19);
    const files = walkSrcTs(join(ROOT, 'src'));
    const entries = files.map((abs) => ({
      relPath: relative(ROOT, abs).split(sep).join('/'),
      source: readFileSync(abs, 'utf8'),
    }));
    const existingPaths = new Set(entries.map((e) => e.relPath));
    const issues = checkBrowserStorageUsage(entries, { existingPaths });
    expect(issues).toEqual([]);
  });

  it('intercepts every real browser storage access form in an unapproved file', () => {
    const cases: Array<{ label: string; source: string }> = [
      { label: 'direct localStorage.setItem', source: `export function save() { localStorage.setItem('k', 'v'); }` },
      { label: 'direct indexedDB.open', source: `export function open() { return indexedDB.open('db', 1); }` },
      { label: 'window.sessionStorage alias', source: `export function f() { const s = window.sessionStorage; return s; }` },
      { label: 'globalThis bracket access', source: `export function g() { return globalThis['localStorage']; }` },
      { label: 'in-operator probe', source: `export const ok = 'indexedDB' in globalThis;` },
      { label: 'typeof probe', source: `export const has = typeof localStorage !== 'undefined';` },
      { label: 'template interpolation', source: 'export const s = `${localStorage.getItem("k")}`;' },
      { label: 'typed globalThis cast', source: `export const db = (globalThis as { indexedDB?: IDBFactory }).indexedDB;` },
    ];

    for (const c of cases) {
      const issues = checkBrowserStorageUsage([
        { relPath: 'src/hosts/sillytavern/unapproved-cache.ts', source: c.source },
      ]);
      expect(issues, `Expected violation for ${c.label}`).toHaveLength(1);
      expect(issues[0]).toContain('src/hosts/sillytavern/unapproved-cache.ts');
      expect(issues[0]).toContain('user-file-store.ts');
    }
  });

  it('produces zero false positives for comments and Chinese UI prose strings mentioning localStorage or indexedDB', () => {
    const benignSource = [
      '// 说明：历史旧版曾经调用 localStorage.setItem 和 indexedDB.open，现已迁移。',
      '/* block comment: const s = window.sessionStorage; globalThis["localStorage"] */',
      'export const HINT_1 = "请勿使用 localStorage 或 indexedDB 保存跨设备业务数据";',
      "export const HINT_2 = '旧浏览器里的 localStorage.getItem(\"x\") 与 window.sessionStorage 数据会自动迁移';",
      'export const HINT_3 = `量化向量从本机 indexedDB.open 迁移到服务端 user/files/（不再依赖 localStorage）。`;',
    ].join('\n');

    const issues = checkBrowserStorageUsage([
      { relPath: 'src/hosts/sillytavern/unapproved-ui-hints.ts', source: benignSource },
    ]);
    expect(issues).toEqual([]);
  });

  it('reports stale allowlist entries when a registered file no longer exists', () => {
    const issues = checkBrowserStorageUsage([], {
      existingPaths: new Set(Object.keys(BROWSER_STORAGE_ALLOWLIST).filter((p) => p !== 'src/hosts/web/store.ts')),
    });
    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain('src/hosts/web/store.ts');
  });
});
