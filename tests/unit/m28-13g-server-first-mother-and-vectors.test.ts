import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  collectVectorEligibleItems,
  WorldIndex,
  type CampaignData,
  type LedgerRecord,
} from '../../src/core';
import { validatePack, type LoadedPack } from '../../src/core/domain/pack';
import { applyRecord, emptyState } from '../../src/core/domain/reducer';
import type { CanonPack, Occurrence } from '../../src/core/domain/types';
import {
  assertSafeUserFileName,
  deleteUserFile,
  isUserFileStoreAvailable,
  readUserJsonFile,
  readUserTextFile,
  setUserFileTransportForTests,
  toBase64Utf8,
  writeUserJsonFile,
  writeUserTextFile,
  type UserFileTransport,
} from '../../src/hosts/sillytavern/user-file-store';
import {
  clearMotherPackMemoryFallbackForTests,
  getMotherPack,
  getMotherPackByHash,
  listMotherPacks,
  MOTHER_INDEX_FILE,
  motherPackBodyFileName,
  removeMotherPack,
  saveMotherPack,
  updateMotherPackMeta,
} from '../../src/hosts/sillytavern/mother-pack-store';
import {
  DEFAULT_VECTOR_RECALL_SETTINGS,
  endpointKeyOf,
  type VectorRecallSettings,
} from '../../src/hosts/sillytavern/vector-config';
import {
  base64ToInt8,
  int8ToBase64,
  VectorStore,
  type SerializedVectorRecord,
} from '../../src/hosts/sillytavern/vector-store';
import {
  scopedEndpoint, clearVectorCache,
  flushPendingVectorSync,
  indexNewTurnItems,
  inspectCampaignVectorStats,
  querySemanticCandidates,
  resetVectorServerSyncForTests,
  runCampaignBackfill,
  vectorSnapshotFileName,
  type VectorEngineLike,
  type VectorHostLike,
} from '../../src/hosts/sillytavern/vector-recall';
import { demoRaw, ordinary, T } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */

function createInMemoryServerTransport(opts: {
  writeDelayMs?: number;
  failReads?: boolean;
  failWrites?: boolean;
} = {}) {
  const files = new Map<string, string>();
  const ops: Array<{ op: 'read' | 'write' | 'delete'; name: string }> = [];
  let failReads = Boolean(opts.failReads);
  let failWrites = Boolean(opts.failWrites);

  const transport: UserFileTransport = {
    async readText(name: string): Promise<string | null> {
      ops.push({ op: 'read', name });
      if (failReads) throw new Error('Simulated server offline (read)');
      return files.has(name) ? files.get(name)! : null;
    },
    async writeText(name: string, text: string): Promise<void> {
      ops.push({ op: 'write', name });
      if (failWrites) throw new Error('Simulated server offline (write)');
      if (opts.writeDelayMs && opts.writeDelayMs > 0) {
        await new Promise((r) => setTimeout(r, opts.writeDelayMs));
      }
      files.set(name, text);
    },
    async deleteFile(name: string): Promise<void> {
      ops.push({ op: 'delete', name });
      if (failWrites) throw new Error('Simulated server offline (delete)');
      files.delete(name);
    },
  };

  return {
    files,
    ops,
    transport,
    setOffline(offline: boolean) {
      failReads = offline;
      failWrites = offline;
    },
  };
}

function makeValidPackText(suffix: string, title: string): string {
  const raw = demoRaw() as CanonPack;
  raw.pack_id = `pack_${suffix}`;
  raw.title = title;
  ordinary(raw);
  return JSON.stringify(raw);
}

const SYNTHETIC_SECRET = ['sk', 'unit', 'secret', '9911882277'].join('-');

const DIRECT_VECTOR_SETTINGS: VectorRecallSettings = {
  ...DEFAULT_VECTOR_RECALL_SETTINGS,
  enabled: true,
  transport: 'direct',
  presetId: 'siliconflow_qwen3_8b',
  baseUrl: 'https://api.siliconflow.cn/v1/embeddings',
  model: 'Qwen/Qwen3-Embedding-8B',
  dimensions: 8,
};

function buildVectorCampaignScenario(chatId = 'chat-sync-1', branchId = 'branch-main') {
  const raw = demoRaw() as CanonPack;
  ordinary(raw);
  const v = validatePack(raw);
  if (!v.ok || !v.loaded) throw new Error('demo pack invalid');
  const loaded: LoadedPack = v.loaded;

  let state = emptyState(loaded);
  const occ1: Occurrence = {
    occurrenceId: 'occ_harbor_key',
    title: '码头暗格失窃',
    account: '深夜在旧码头仓库发现铜钥匙从暗格失踪，地上留下湿漉漉的脚印。',
    actors: ['mira'],
    affected: [],
    locations: ['harbor'],
    time: { lo: T(1, 9, 0), hi: T(1, 9, 0), precision: 'minute' },
    outcome: [],
    causes: [],
    refPhrases: [],
    origin: 'gm',
    visibility: { mode: 'public', knower_ids: [] },
  };
  const occ2: Occurrence = {
    occurrenceId: 'occ_belltower_signal',
    title: '钟楼夜间信号灯',
    account: '午夜钟楼顶层连续闪烁三下蓝色信号灯，指引外海货船靠岸。',
    actors: ['mira'],
    affected: [],
    locations: ['harbor'],
    time: { lo: T(1, 10, 0), hi: T(1, 10, 0), precision: 'minute' },
    outcome: [],
    causes: [],
    refPhrases: [],
    origin: 'gm',
    visibility: { mode: 'public', knower_ids: [] },
  };

  const rec1: LedgerRecord = {
    kind: 'world_event',
    recordId: 'rec_1',
    commitId: 'cmt_1',
    branchId,
    sequence: 1,
    storyTime: { lo: T(1, 9, 0), hi: T(1, 9, 0), precision: 'minute' },
    sourceRefs: [],
    factsSetOrUnset: [],
    eventOccurrenceIds: [occ1.occurrenceId],
    occurrences: [occ1],
    visibility: { mode: 'public', knower_ids: [] },
    summary: occ1.account,
    evidenceKind: 'direct',
  };
  const rec2: LedgerRecord = {
    kind: 'world_event',
    recordId: 'rec_2',
    commitId: 'cmt_2',
    branchId,
    sequence: 2,
    storyTime: { lo: T(1, 10, 0), hi: T(1, 10, 0), precision: 'minute' },
    sourceRefs: [],
    factsSetOrUnset: [],
    eventOccurrenceIds: [occ2.occurrenceId],
    occurrences: [occ2],
    visibility: { mode: 'public', knower_ids: [] },
    summary: occ2.account,
    evidenceKind: 'direct',
  };

  applyRecord(state, rec1);
  applyRecord(state, rec2);
  applyRecord(state, {
    kind: 'time_advance',
    recordId: 'rec_clock',
    commitId: 'cmt_clock',
    branchId,
    sequence: 3,
    storyTime: { lo: T(1, 12, 0), hi: T(1, 12, 0), precision: 'minute' },
    sourceRefs: [],
    factsSetOrUnset: [],
    eventOccurrenceIds: [],
    visibility: { mode: 'public', knower_ids: [] },
    summary: 'clock advance',
    evidenceKind: 'direct',
  });
  const index = new WorldIndex(loaded, state);

  const campaign = {
    chatId,
    branchId,
    livingWorldMode: 'off',
    nsfwMode: false,
  } as unknown as CampaignData;

  const engine: VectorEngineLike = {
    campaign: () => campaign,
    livingWorldRecallInput: () => undefined,
    current: { index } as any,
  };
  const host: VectorHostLike = {
    chatId: () => chatId,
    getCampaign: () => campaign,
  };

  return { index, engine, host, campaign, occ1, occ2 };
}

afterEach(() => {
  setUserFileTransportForTests(undefined);
  clearMotherPackMemoryFallbackForTests();
  resetVectorServerSyncForTests();
});

// ===========================================================================
// 1. user-file-store.ts
// ===========================================================================
describe('M28.13g Part 1: user-file-store atomic I/O, safety validation & per-file serialization', () => {
  it('defaults to unavailable in plain Node test env without SillyTavern host', () => {
    setUserFileTransportForTests(undefined);
    expect(isUserFileStoreAvailable()).toBe(false);
  });

  it('reads/writes/deletes UTF-8 text & JSON cleanly and returns null on 404', async () => {
    const mock = createInMemoryServerTransport();
    setUserFileTransportForTests(mock.transport);
    expect(isUserFileStoreAvailable()).toBe(true);

    // 404 returns null without throwing
    expect(await readUserTextFile('missing-file.json')).toBeNull();
    expect(await readUserJsonFile('missing-file.json')).toBeNull();

    // UTF-8 CJK + JSON round-trip
    await writeUserTextFile('canon-utf8-test.txt', '世界织机：跨设备服务端真源测试 ✓');
    expect(await readUserTextFile('canon-utf8-test.txt')).toBe('世界织机：跨设备服务端真源测试 ✓');

    await writeUserJsonFile('canon-json-test.json', { version: 1, items: ['甲', '乙'] });
    expect(await readUserJsonFile<{ version: number; items: string[] }>('canon-json-test.json')).toEqual({
      version: 1,
      items: ['甲', '乙'],
    });

    // Delete supports both bare name and user/files/<name>, and 404 is treated as already deleted
    await deleteUserFile('user/files/canon-json-test.json');
    expect(await readUserJsonFile('canon-json-test.json')).toBeNull();
    await expect(deleteUserFile('canon-never-existed.json')).resolves.toBeUndefined();

    // Verify UTF-8 base64 helper handles multi-byte CJK safely
    const b64 = toBase64Utf8('测试中文编码');
    expect(Buffer.from(b64, 'base64').toString('utf8')).toBe('测试中文编码');
  });

  it('blocks path traversal, subdirectories, backslashes, dotfiles, and control chars', async () => {
    const mock = createInMemoryServerTransport();
    setUserFileTransportForTests(mock.transport);

    const badNames = [
      '',
      '.',
      '..',
      '../secrets.json',
      '..\\secrets.json',
      'sub/file.json',
      'sub\\file.json',
      '.hidden.json',
      'bad..name.json',
      'name\x00.json',
      'a'.repeat(121) + '.json',
    ];
    for (const bad of badNames) {
      expect(() => assertSafeUserFileName(bad)).toThrow();
      await expect(readUserTextFile(bad)).rejects.toThrow();
      await expect(writeUserTextFile(bad, 'x')).rejects.toThrow();
      await expect(deleteUserFile(bad)).rejects.toThrow();
    }
    await expect(deleteUserFile('user/files/../secrets.json')).rejects.toThrow();
    await expect(deleteUserFile('user/files/nested/evil.json')).rejects.toThrow();
  });

  it('serializes concurrent writes to the same filename in strict FIFO order without interleaving', async () => {
    const events: string[] = [];
    let inFlight = 0;
    let maxConcurrent = 0;

    setUserFileTransportForTests({
      async readText() { return null; },
      async writeText(_name, text) {
        inFlight++;
        maxConcurrent = Math.max(maxConcurrent, inFlight);
        events.push(`start:${text}`);
        // Intentionally make the first write slower than later writes to prove FIFO serialization
        const delay = text === 'w1' ? 35 : text === 'w2' ? 15 : 5;
        await new Promise((r) => setTimeout(r, delay));
        events.push(`end:${text}`);
        inFlight--;
      },
      async deleteFile() {},
    });

    await Promise.all([
      writeUserTextFile('shared-index.json', 'w1'),
      writeUserTextFile('shared-index.json', 'w2'),
      writeUserTextFile('shared-index.json', 'w3'),
    ]);

    expect(maxConcurrent).toBe(1);
    expect(events).toEqual(['start:w1', 'end:w1', 'start:w2', 'end:w2', 'start:w3', 'end:w3']);
  });
});

// ===========================================================================
// 2. mother-pack-store.ts Server-First + Migration + Concurrency
// ===========================================================================
describe('M28.13g Part 2: mother-pack-store Server-First user/files/ truth & legacy migration', () => {
  it('syncs save -> clear local cache (Device B) -> list/get/getByHash losslessly from server, plus update & remove', async () => {
    const server = createInMemoryServerTransport();
    setUserFileTransportForTests(server.transport);

    const packTextA = makeValidPackText('alpha', '北方港城母世界');
    const saved = await saveMotherPack(packTextA, {
      title: '北方港城',
      colorHex: '#3b82f6',
      tags: ['悬疑', '海港'],
      sourceKind: 'upload',
      owner: 'acct-demo',
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;

    // Verify server index stores metadata ONLY (never packText) and body file exists separately
    const rawIndex = server.files.get(MOTHER_INDEX_FILE);
    expect(rawIndex).toBeDefined();
    expect(rawIndex).not.toContain('"packText"');
    const bodyFile = motherPackBodyFileName(saved.meta.id, saved.meta.hash);
    expect(server.files.get(bodyFile)).toBe(packTextA);

    // Simulate Device B: completely empty browser local cache!
    clearMotherPackMemoryFallbackForTests();

    const listOnB = await listMotherPacks('acct-demo');
    expect(listOnB).toHaveLength(1);
    expect(listOnB[0].id).toBe(saved.meta.id);
    expect(listOnB[0].title).toBe('北方港城');

    const fullOnB = await getMotherPack(saved.meta.id, 'acct-demo');
    expect(fullOnB).not.toBeNull();
    expect(fullOnB!.packText).toBe(packTextA);
    expect(fullOnB!.hash).toBe(saved.meta.hash);

    // Second read on Device B hits local cache (0 extra server body reads!)
    const bodyReadsBefore = server.ops.filter((o) => o.op === 'read' && o.name === bodyFile).length;
    const cachedAgain = await getMotherPackByHash(saved.meta.hash, 'acct-demo');
    expect(cachedAgain?.packText).toBe(packTextA);
    const bodyReadsAfter = server.ops.filter((o) => o.op === 'read' && o.name === bodyFile).length;
    expect(bodyReadsAfter).toBe(bodyReadsBefore);

    // Update metadata on Device B -> propagates to server index and reflects on Device A
    const updated = await updateMotherPackMeta(saved.meta.id, { title: '北方港城 · 精修版', tags: ['主线'] }, 'acct-demo');
    expect(updated?.title).toBe('北方港城 · 精修版');
    expect(updated?.tags).toEqual(['主线']);

    clearMotherPackMemoryFallbackForTests();
    const listAfterUpdate = await listMotherPacks('acct-demo');
    expect(listAfterUpdate[0].title).toBe('北方港城 · 精修版');
    expect(listAfterUpdate[0].tags).toEqual(['主线']);

    // Remove pack -> removes both index entry and body file on server
    expect(await removeMotherPack(saved.meta.id, 'acct-demo')).toBe(true);
    expect(server.files.has(bodyFile)).toBe(false);
    clearMotherPackMemoryFallbackForTests();
    expect(await listMotherPacks('acct-demo')).toEqual([]);
    expect(await getMotherPack(saved.meta.id, 'acct-demo')).toBeNull();
  });

  it('handles 3 concurrent saveMotherPack calls without losing any index entries', async () => {
    const server = createInMemoryServerTransport({ writeDelayMs: 12 });
    setUserFileTransportForTests(server.transport);

    const p1 = makeValidPackText('c1', '并发世界一');
    const p2 = makeValidPackText('c2', '并发世界二');
    const p3 = makeValidPackText('c3', '并发世界三');

    const [r1, r2, r3] = await Promise.all([
      saveMotherPack(p1, { owner: 'acct-conc' }),
      saveMotherPack(p2, { owner: 'acct-conc' }),
      saveMotherPack(p3, { owner: 'acct-conc' }),
    ]);
    expect(r1.ok && r2.ok && r3.ok).toBe(true);

    clearMotherPackMemoryFallbackForTests();
    const listed = await listMotherPacks('acct-conc');
    expect(listed).toHaveLength(3);
    expect(new Set(listed.map((m) => m.title))).toEqual(new Set(['并发世界一', '并发世界二', '并发世界三']));
  });

  it('auto-migrates legacy local IndexedDB packs to server by hash without overwriting existing server packs', async () => {
    // Step 1: Legacy browser before M28.13g (server unavailable) saves PackShared + PackLegacyOnly locally
    setUserFileTransportForTests(null);
    const sharedText = makeValidPackText('shared', '共有母世界');
    const legacyOnlyText = makeValidPackText('legacy', '旧浏览器独有世界');

    const localShared = await saveMotherPack(sharedText, { title: '旧浏览器里的旧标题', owner: 'acct-mig' });
    const localOnly = await saveMotherPack(legacyOnlyText, { title: '旧浏览器独有世界', owner: 'acct-mig' });
    expect(localShared.ok && localOnly.ok).toBe(true);
    if (!localShared.ok || !localOnly.ok) return;

    // Step 2: Meanwhile server ALREADY has PackShared under a newer server title!
    const server = createInMemoryServerTransport();
    const serverSharedMeta = {
      ...localShared.meta,
      id: 'mp_server_canonical',
      title: '服务端已编辑的正版标题',
      updatedAt: localShared.meta.updatedAt + 5000,
    };
    server.files.set(
      MOTHER_INDEX_FILE,
      JSON.stringify({ version: 1, updatedAt: Date.now(), items: [serverSharedMeta] }),
    );
    server.files.set(motherPackBodyFileName(serverSharedMeta.id, serverSharedMeta.hash), sharedText);

    // Step 3: Turn on M28.13g server transport and call listMotherPacks() -> triggers one-time idempotent migration!
    setUserFileTransportForTests(server.transport);
    const list = await listMotherPacks('acct-mig');
    expect(list).toHaveLength(2);

    // Existing same-hash server entry MUST NOT be overwritten!
    const sharedEntry = list.find((m) => m.hash === localShared.meta.hash)!;
    expect(sharedEntry.id).toBe('mp_server_canonical');
    expect(sharedEntry.title).toBe('服务端已编辑的正版标题');

    // Legacy-only local pack WAS silently migrated to server!
    const migratedEntry = list.find((m) => m.hash === localOnly.meta.hash)!;
    expect(migratedEntry).toBeDefined();
    expect(migratedEntry.title).toBe('旧浏览器独有世界');
    expect(server.files.get(motherPackBodyFileName(migratedEntry.id, migratedEntry.hash))).toBe(legacyOnlyText);

    // Device B (empty local cache) sees both packs directly from server
    clearMotherPackMemoryFallbackForTests();
    const onDeviceB = await listMotherPacks('acct-mig');
    expect(onDeviceB).toHaveLength(2);
    const fetchedLegacy = await getMotherPack(migratedEntry.id, 'acct-mig');
    expect(fetchedLegacy?.packText).toBe(legacyOnlyText);
  });

  it('gracefully falls back to local cache when server is temporarily offline', async () => {
    const server = createInMemoryServerTransport();
    setUserFileTransportForTests(server.transport);

    const text = makeValidPackText('offline', '离线容灾世界');
    const saved = await saveMotherPack(text, { title: '离线容灾世界', owner: 'acct-off' });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;

    // Server goes offline -> list & get still succeed via local cache without throwing!
    server.setOffline(true);
    const list = await listMotherPacks('acct-off');
    expect(list).toHaveLength(1);
    expect(list[0].title).toBe('离线容灾世界');
    const full = await getMotherPack(saved.meta.id, 'acct-off');
    expect(full?.packText).toBe(text);
  });
});

// ===========================================================================
// 3. vector-store.ts + vector-recall.ts Server Snapshot Sync
// ===========================================================================
describe('M28.13g Part 3: Semantic Vector Int8 snapshot sync, cross-device 0-re-embed & credential safety', () => {
  it('round-trips Int8Array <-> qb64 byte-for-byte across all signed values and validates/deduplicates on import', async () => {
    // Full range -128..127 bit-exact check
    const fullRange = new Int8Array(256);
    for (let i = 0; i < 256; i++) fullRange[i] = i - 128;
    const decoded = base64ToInt8(int8ToBase64(fullRange));
    expect(decoded).not.toBeNull();
    expect([...decoded!]).toEqual([...fullRange]);

    const storeA = new VectorStore({ idbFactory: null });
    const rawVec = [0.9, -0.4, 0.25, -0.8, 0.1, 0.6, -0.15, 0.3];
    const saved = await storeA.putRawVector({
      textHash: 'h_alpha',
      endpointKey: 'ep_sf',
      model: 'Qwen/Qwen3-Embedding-8B',
      raw: rawVec,
      now: 5000,
    });
    expect(saved).not.toBeNull();

    const exported = await storeA.exportSnapshotRecords({
      endpointKey: 'ep_sf',
      model: 'Qwen/Qwen3-Embedding-8B',
    });
    expect(exported).toHaveLength(1);

    const storeB = new VectorStore({ idbFactory: null });
    const badRecords: SerializedVectorRecord[] = [
      { ...exported[0], dim: 999 }, // dim mismatch
      { ...exported[0], scale: 0 }, // non-positive scale
      { ...exported[0], qb64: '!!!invalid-base64!!!' },
    ];
    const importedCount = await storeB.importSnapshotRecords([...exported, ...badRecords]);
    expect(importedCount).toBe(1);

    // Importing again skips already-present keys cleanly
    expect(await storeB.importSnapshotRecords(exported)).toBe(0);

    const restored = await storeB.getByExactKey(saved!.key);
    expect(restored).toBeDefined();
    expect(restored!.scale).toBe(saved!.scale);
    expect(restored!.dim).toBe(saved!.dim);
    expect([...restored!.q]).toEqual([...saved!.q]);
  });

  it('syncs Device A backfill/turn vectors to server so empty Device B hits server snapshot with 0 document re-embedding & 0 leaked secrets', async () => {
    const server = createInMemoryServerTransport();
    setUserFileTransportForTests(server.transport);

    const { index, engine, host, occ1 } = buildVectorCampaignScenario('chat-sync-xdev', 'branch-1');
    const owner='account-role-session-branch1';
    Object.assign(host,{localMemoryScope:()=>owner});
    const epKey = scopedEndpoint(DIRECT_VECTOR_SETTINGS.baseUrl,owner);
    const snapFile = vectorSnapshotFileName(owner, 'branch-1', epKey, DIRECT_VECTOR_SETTINGS.model);

    // Deterministic fake embedding endpoint: records every call and returns matching 8-dim vectors
    let embedCalls = 0;
    const makeVecForText = (text: string): number[] => {
      if (text.includes('钥匙') || text.includes('暗格')) return [1, 0, 0, 0, 0, 0, 0, 0];
      if (text.includes('信号灯') || text.includes('钟楼')) return [0, 1, 0, 0, 0, 0, 0, 0];
      return [0.5, 0.5, 0, 0, 0, 0, 0, 0];
    };
    const fakeEmbedFetch: typeof fetch = vi.fn(async (_url, init) => {
      embedCalls++;
      const body = JSON.parse(String(init?.body || '{}'));
      const inputs: string[] = Array.isArray(body.input) ? body.input : [String(body.input || '')];
      return new Response(
        JSON.stringify({
          data: inputs.map((txt, idx) => ({ index: idx, embedding: makeVecForText(txt) })),
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }) as any;

    // Device A runs backfill -> embeds 2 items and uploads server snapshot
    const storeA = new VectorStore({ idbFactory: null });
    const bfA = await runCampaignBackfill({
      engine,
      host,
      settings: DIRECT_VECTOR_SETTINGS,
      apiKey: SYNTHETIC_SECRET,
      store: storeA,
      fetchImpl: fakeEmbedFetch,
      delayMs: 0,
    });
    expect(bfA.embedded).toBe(2);
    expect(embedCalls).toBe(1);

    // Verify server snapshot exists and contains ZERO credentials / API keys / URLs
    const rawSnap = server.files.get(snapFile);
    expect(rawSnap).toBeDefined();
    expect(rawSnap).not.toContain(SYNTHETIC_SECRET);
    expect(rawSnap).not.toMatch(/authorization|apiKey|api_key|bearer/i);
    expect(snapFile).toMatch(/^canon-vec-v1-[0-9a-f]{12}-[0-9a-f]{12}\.json$/);

    // Device B starts with a COMPLETELY EMPTY local VectorStore!
    embedCalls = 0;
    const storeB = new VectorStore({ idbFactory: null });

    // 1) inspectCampaignVectorStats on Device B hydrates from server with 0 Embedding API calls!
    const statsB = await inspectCampaignVectorStats(engine, DIRECT_VECTOR_SETTINGS, storeB, { host });
    expect(statsB.totalEligible).toBe(2);
    expect(statsB.cachedCount).toBe(2);
    expect(statsB.pendingCount).toBe(0);
    expect(embedCalls).toBe(0);

    // 2) runCampaignBackfill on Device B skips 100% of items with 0 Embedding API calls!
    const bfB = await runCampaignBackfill({
      engine,
      host,
      settings: DIRECT_VECTOR_SETTINGS,
      apiKey: SYNTHETIC_SECRET,
      store: storeB,
      fetchImpl: fakeEmbedFetch,
      delayMs: 0,
    });
    expect(bfB.cachedSkipped).toBe(2);
    expect(bfB.embedded).toBe(0);
    expect(embedCalls).toBe(0);

    // 3) indexNewTurnItems on Device B also skips already-synced occurrence with 0 Embedding API calls!
    const postB = await indexNewTurnItems({
      engine,
      host,
      chatId: 'chat-sync-xdev',
      branchId: 'branch-1',
      index,
      newOccurrenceIds: [occ1.occurrenceId],
      newPulseIds: [],
      settings: DIRECT_VECTOR_SETTINGS,
      apiKey: SYNTHETIC_SECRET,
      store: storeB,
      fetchImpl: fakeEmbedFetch,
    });
    expect(postB.embedded).toBe(0);
    expect(postB.skipped).toBe(1);
    expect(embedCalls).toBe(0);

    // 4) querySemanticCandidates on a brand-new empty Device C hydrates straight from server and hits occ1!
    const storeC = new VectorStore({ idbFactory: null });
    const qRes = await querySemanticCandidates({
      engine,
      host,
      index,
      query: '暗格里失踪的那把铜钥匙去哪了',
      settings: DIRECT_VECTOR_SETTINGS,
      apiKey: SYNTHETIC_SECRET,
      store: storeC,
      fetchImpl: fakeEmbedFetch,
    });
    expect(qRes.state).toBe('ok');
    expect(qRes.hits.length).toBeGreaterThan(0);
    expect(qRes.hits[0].item.id).toBe(occ1.occurrenceId);
    // Only the single query vector was embedded; 0 document re-embeddings occurred!
    expect(embedCalls).toBe(1);

    // 5) clearVectorCache deletes both local cache AND server snapshot file!
    await clearVectorCache(storeC, {
      settings: DIRECT_VECTOR_SETTINGS,
      engine,
      host,
    });
    expect(await storeC.count()).toBe(0);
    expect(server.files.has(snapFile)).toBe(false);
    // A misplaced or unowned remote file must not be imported or deleted.
    server.files.set(snapFile,JSON.stringify({...JSON.parse(rawSnap!),scope:'foreign'}));
    const statsD=await inspectCampaignVectorStats(engine,DIRECT_VECTOR_SETTINGS,new VectorStore({idbFactory:null}),{host});
    expect(statsD.cachedCount).toBe(0);
    await expect(clearVectorCache(storeC,{settings:DIRECT_VECTOR_SETTINGS,engine,host})).rejects.toThrow(/归属/);
    expect(server.files.has(snapFile)).toBe(true);
  });

  it('auto-migrates legacy local IndexedDB vectors to server when server returns 404, and degrades cleanly when server is offline', async () => {
    const server = createInMemoryServerTransport();
    setUserFileTransportForTests(server.transport);

    const { index, engine, host } = buildVectorCampaignScenario('chat-legacy-vec', 'branch-main');
    const epKey = endpointKeyOf(DIRECT_VECTOR_SETTINGS.baseUrl);
    const snapFile = vectorSnapshotFileName('chat-legacy-vec', 'branch-main', epKey, DIRECT_VECTOR_SETTINGS.model);

    // Pre-populate legacy local store WITHOUT any file on server (404 on server!)
    const legacyStore = new VectorStore({ idbFactory: null });
    const eligible = collectVectorEligibleItems({ index, livingWorld: null });
    expect(eligible).toHaveLength(2);
    for (const item of eligible) {
      await legacyStore.putRawVector({
        textHash: item.textHash,
        endpointKey: epKey,
        model: DIRECT_VECTOR_SETTINGS.model,
        raw: [1, 0, 0, 0, 0, 0, 0, 0],
      });
    }
    expect(server.files.has(snapFile)).toBe(false);

    // Calling inspectCampaignVectorStats triggers 404 -> silent background migration to server!
    const stats = await inspectCampaignVectorStats(engine, DIRECT_VECTOR_SETTINGS, legacyStore, { host });
    expect(stats.cachedCount).toBe(2);
    await flushPendingVectorSync();

    // Server snapshot now holds both migrated vectors!
    expect(server.files.has(snapFile)).toBe(true);
    const parsedSnap = JSON.parse(server.files.get(snapFile)!);
    expect(parsedSnap.version).toBe(1);
    expect(parsedSnap.records).toHaveLength(2);

    // Simulate server going offline -> fresh Device D degrades cleanly without throwing!
    server.setOffline(true);
    const offlineStore = new VectorStore({ idbFactory: null });
    const offlineStats = await inspectCampaignVectorStats(engine, DIRECT_VECTOR_SETTINGS, offlineStore, { host });
    expect(offlineStats.totalEligible).toBe(2);
    expect(offlineStats.cachedCount).toBe(0);
  });
});
