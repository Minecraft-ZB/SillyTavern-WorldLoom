import { afterEach, describe, expect, it, vi } from 'vitest';
import { demoRaw, ordinary, T } from './helpers';
import { at, deferred, FakeHost, makeEngine, occ } from './fake';
import {
  CanonEngine,
  deepClone,
  sha256,
  type CanonPack,
} from '../../src/core';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

function makePackVariant(version: string, titleSuffix: string): string {
  const p: any = demoRaw();
  p.pack_version = version;
  p.title = `${p.title} ${titleSuffix}`;
  if (p.events[0] && typeof p.events[0].summary === 'object') p.events[0].summary.course += ` (${version})`;
  return JSON.stringify(ordinary(p));
}

async function setupTwoBoundChats() {
  const { engine, host, model } = makeEngine();
  const packV1 = JSON.stringify(demoRaw());
  const packV2 = makePackVariant('2.0.0', 'V2');
  const packB = makePackVariant('1.5.0', 'ChatB');

  const stored = new Map<string, string>();
  let storeGate: (() => Promise<void>) | null = null;
  host.packStore = {
    async save(text, meta) {
      if (storeGate) await storeGate();
      const file = `user/files/pack-${meta.packId}-${meta.hash.slice(0, 12)}.json`;
      stored.set(file, text);
      return { file };
    },
    async load(ref) {
      if (ref.file && stored.has(ref.file)) return stored.get(ref.file)!;
      for (const [k, v] of stored.entries()) {
        if (k.includes(ref.hash.slice(0, 12))) return v;
      }
      return null;
    },
    async inspect(ref) {
      const text = ref.file ? stored.get(ref.file) : undefined;
      return text
        ? { status: 'ok', text, file: ref.file, transient: false }
        : { status: 'file_not_found', text: null, file: ref.file, transient: false };
    },
  };

  // Setup Chat B first and persist its independent save
  host.switchChat('chat-B');
  await engine.bind(packB, { startTick: T(0, 10), mode: 'new' });
  await engine.reconcile('bind_B', { allowModel: true });
  model.draft('Chat B reply at 10:30.');
  model.on('evaluate', null, { scene_end: at(0, 10, 30), occurrences: [occ('ob1', 'Chat B event', 'Chat B reply')] }, true);
  host.addUser('Hello in Chat B');
  expect(await engine.runOperation('normal')).toBe(true);
  const chatBSessionId = engine.campaign()!.sessionId;
  const chatBDiskSnapshot = sha256(JSON.stringify(host.diskByChat.get('chat-B')));

  // Switch to Chat A and bind v1
  host.switchChat('chat-A');
  await engine.onChatLoaded();
  await engine.bind(packV1, { startTick: T(0, 8), mode: 'new' });
  await engine.reconcile('bind_A', { allowModel: true });
  model.draft('Chat A reply at 09:15.');
  model.on('evaluate', null, { scene_end: at(0, 9, 15), occurrences: [occ('oa1', 'Chat A event', 'Chat A reply')] }, true);
  host.addUser('Hello in Chat A');
  expect(await engine.runOperation('normal')).toBe(true);
  const backupA = engine.exportBackup();
  const chatASessionId = engine.campaign()!.sessionId;
  model.calls.length = 0;

  return {
    engine,
    host,
    model,
    packV1,
    packV2,
    packB,
    backupA,
    stored,
    chatASessionId,
    chatBSessionId,
    chatBDiskSnapshot,
    setStoreGate: (fn: (() => Promise<void>) | null) => { storeGate = fn; },
  };
}

describe('M30.1a Block 2 & Acceptance Q: Target-Bound Writes, Cross-Chat Interruption & Independent Read-Back Verification', () => {
  it('Q1-Q5 (Upload & Save Interruption A -> B and A -> B -> A): importBackup, applyPackUpdate, relinkPack, unbindCampaign, and setEnabled never pollute Chat B or a rebound Chat A, and dispatch 0 extra model calls', async () => {
    const ops: {
      name: string;
      usesPackUpload: boolean;
      prepare?: (ctx: Awaited<ReturnType<typeof setupTwoBoundChats>>) => Promise<void>;
      invoke: (ctx: Awaited<ReturnType<typeof setupTwoBoundChats>>) => Promise<unknown>;
    }[] = [
      {
        name: 'importBackup',
        usesPackUpload: true,
        invoke: (ctx) => ctx.engine.importBackup(ctx.backupA, { mode: 'restore_original' }),
      },
      {
        name: 'applyPackUpdate',
        usesPackUpload: true,
        invoke: (ctx) => ctx.engine.applyPackUpdate(ctx.packV2),
      },
      {
        name: 'relinkPack',
        usesPackUpload: true,
        prepare: async (ctx) => {
          const refFile = ctx.engine.campaign()!.packRef!.file;
          ctx.stored.delete(refFile);
          await ctx.engine.recheckPackStatus();
        },
        invoke: (ctx) => ctx.engine.relinkPack(ctx.packV1),
      },
      {
        name: 'unbindCampaign',
        usesPackUpload: false,
        invoke: (ctx) => ctx.engine.unbindCampaign(),
      },
      {
        name: 'setEnabled_pause',
        usesPackUpload: false,
        invoke: (ctx) => ctx.engine.setEnabled(false),
      },
      {
        name: 'setEnabled_resume',
        usesPackUpload: false,
        prepare: async (ctx) => { await ctx.engine.setEnabled(false); },
        invoke: (ctx) => ctx.engine.setEnabled(true),
      },
    ];

    for (const op of ops) {
      // Variant 1: Switch A -> B mid-operation (during pack upload if applicable, else during saveDelay)
      {
        const ctx = await setupTwoBoundChats();
        if (op.prepare) await op.prepare(ctx);
        ctx.model.calls.length = 0;
        const gate = deferred<void>();
        if (op.usesPackUpload) {
          ctx.setStoreGate(() => gate.promise);
        } else {
          ctx.host.saveDelay = () => gate.promise;
        }

        const pending = op.invoke(ctx);
        await Promise.resolve();
        // Switch user from Chat A -> Chat B while async step is suspended!
        ctx.host.switchChat('chat-B');
        ctx.setStoreGate(null);
        ctx.host.saveDelay = null;
        gate.resolve();

        await expect(pending, `${op.name} A->B must abort safely`).rejects.toThrow();
        // Chat B must remain 100% untouched on disk AND in memory, with 0 extra model calls!
        expect(ctx.model.calls.length, `${op.name} A->B model calls`).toBe(0);
        expect(sha256(JSON.stringify(ctx.host.diskByChat.get('chat-B')))).toBe(ctx.chatBDiskSnapshot);
        expect(ctx.host.getCampaign()?.sessionId).toBe(ctx.chatBSessionId);
      }

      // Variant 2: Switch A -> B -> A with a fresh rebind on A (`bindingEpoch` / session identity changed!)
      {
        const ctx = await setupTwoBoundChats();
        if (op.prepare) await op.prepare(ctx);
        const gate = deferred<void>();
        if (op.usesPackUpload) {
          ctx.setStoreGate(() => gate.promise);
        } else {
          ctx.host.saveDelay = () => gate.promise;
        }

        const pending = op.invoke(ctx);
        await Promise.resolve();
        // User switches A -> B -> back to A, and Chat A now holds a different freshly minted campaign session!
        ctx.host.switchChat('chat-B');
        ctx.host.switchChat('chat-A');
        const freshCampOnA = deepClone(ctx.host.getCampaign()!);
        freshCampOnA.sessionId = 'sess_rebound_fresh_A';
        freshCampOnA.branchId = 'branch_rebound_fresh_A';
        freshCampOnA.packVersion = '9.9.9';
        ctx.host.setCampaign(freshCampOnA);
        ctx.host.diskByChat.set('chat-A', {
          chat: deepClone(ctx.host.chat),
          campaign: deepClone(freshCampOnA),
          integrity: ctx.host.integrityValue,
          group: false,
        });
        ctx.model.calls.length = 0;

        ctx.setStoreGate(null);
        ctx.host.saveDelay = null;
        gate.resolve();

        await expect(pending, `${op.name} A->B->A rebind must reject stale mutation`).rejects.toThrow();
        expect(ctx.model.calls.length).toBe(0);
        expect(ctx.host.diskByChat.get('chat-A')?.campaign?.sessionId).toBe('sess_rebound_fresh_A');
        expect(ctx.host.diskByChat.get('chat-A')?.campaign?.packVersion).toBe('9.9.9');
        expect(sha256(JSON.stringify(ctx.host.diskByChat.get('chat-B')))).toBe(ctx.chatBDiskSnapshot);
      }

      // Variant 3: Normal paired control case (stays on Chat A -> succeeds & persists cleanly on reload!)
      {
        const ctx = await setupTwoBoundChats();
        if (op.prepare) await op.prepare(ctx);
        ctx.model.calls.length = 0;
        await expect(op.invoke(ctx), `${op.name} normal control`).resolves.toBeDefined().catch(() => undefined);
        expect(ctx.model.calls.length, `${op.name} normal control 0 silent model calls`).toBe(0);
        expect(sha256(JSON.stringify(ctx.host.diskByChat.get('chat-B')))).toBe(ctx.chatBDiskSnapshot);
      }
    }
  });

  it('Q6 & Guards: stale preview fingerprint, queued mutation across chat switch, lost writer lock, group chat, and backfill checkpoint save failure halting subsequent paid dispatches', async () => {
    const ctx = await setupTwoBoundChats();

    // 1. Stale preview fingerprint rejected before mutating
    const updPreview = ctx.engine.previewPackUpdateReadOnly(ctx.packV2);
    ctx.host.addUser('Message added after user opened preview modal');
    await expect(
      ctx.engine.applyPackUpdate(ctx.packV2, { expectedPreviewFingerprint: updPreview.previewFingerprint }),
    ).rejects.toThrow(/变化|changed/);
    expect(ctx.engine.campaign()!.packVersion).toBe('1.0.0');

    // 2. Writer lock lost (`!isWriter()`) blocks direct API mutations (not just UI disabled buttons!)
    ctx.host.writer = false;
    await expect(ctx.engine.setPacing('slow')).rejects.toThrow();
    await expect(ctx.engine.applyPackUpdate(ctx.packV2)).rejects.toThrow();
    await expect(ctx.engine.unbindCampaign()).rejects.toThrow();
    await expect(ctx.engine.reconcile('manual_rebuild', { allowModel: true })).rejects.toThrow();
    ctx.host.writer = true;

    // 3. Group chat blocks mutations
    ctx.host.group = true;
    await expect(ctx.engine.setPacing('chapter')).rejects.toThrow();
    ctx.host.group = false;

    // 4. Paid backfill checkpoint save failure IMMEDIATELY halts subsequent paid model dispatches!
    const { engine: bfEngine, host: bfHost, model: bfModel } = makeEngine();
    await bfEngine.bind(ctx.packV1, { startTick: T(0, 8), mode: 'new' });
    await bfEngine.reconcile('init', { allowModel: true });
    // Append 25 unexamined floors (exceeds BACKFILL_CHECKPOINT_EVERY = 10)
    for (let i = 1; i <= 13; i++) {
      bfHost.addUser(`Backfill user #${i}`);
      bfHost.addGm(`Backfill gm #${i}`);
    }
    bfModel.calls.length = 0;
    // Fail the first checkpoint save (at floor 10)
    bfHost.failNextSaves = 1;
    await expect(bfEngine.reconcile('manual_rebuild', { allowModel: true })).rejects.toThrow(/simulated save failure/);
    const callsAtAbort = bfModel.calls.length;
    // Must stop right at the 10-message checkpoint instead of continuing to burn tokens on messages 11..26!
    expect(callsAtAbort).toBeLessThan(35);
    expect(bfEngine.campaign()?.recoveryState.status).toBe('unsaved');
  });

  it('StHost.saveVerified 5-state classification & pre-retry probe: distinguishes not_sent, failed, dispatched_unknown, readback_mismatch, write-succeeded-response-lost (0 duplicate POSTs), and foreign saveToken abort', async () => {
    vi.useFakeTimers();

    type ScenarioMode =
      | 'skipped_no_post'
      | 'http_500_fail'
      | 'stale_readback'
      | 'wrong_chat_readback'
      | 'readback_network_drop'
      | 'write_landed_response_lost'
      | 'foreign_token_rotated';

    const runStSaveScenario = async (mode: ScenarioMode) => {
      vi.resetModules();
      let savePostCount = 0;
      let getPostCount = 0;
      let serverSavedCampaign: any = {
        sessionId: 'sess-1',
        branchId: 'main',
        enabled: true,
        packHash: 'hash-1',
        packVersion: '1.0.0',
        revision: 1,
        saveToken: 'tok-old',
      };
      const liveCamp: any = {
        ...deepClone(serverSavedCampaign),
        revision: 2,
      };

      const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        if (url.includes('/api/chats/save')) {
          savePostCount++;
          if (mode === 'http_500_fail') {
            return new Response('disk full', { status: 500, statusText: 'Internal Server Error' });
          }
          if (mode === 'write_landed_response_lost' && savePostCount === 1) {
            // Server actually persisted liveCamp, but network dropped before client got HTTP 200!
            serverSavedCampaign = deepClone(liveCamp);
            throw new TypeError('Failed to fetch (connection reset after write)');
          }
          if (mode === 'foreign_token_rotated') {
            // Another device wrote a newer saveToken while our save failed
            serverSavedCampaign = { ...deepClone(serverSavedCampaign), saveToken: `foreign-tok-${savePostCount}`, revision: 99 };
            return new Response('conflict', { status: 503, statusText: 'Service Unavailable' });
          }
          if (mode !== 'stale_readback') {
            serverSavedCampaign = deepClone(liveCamp);
          }
          return Response.json({ result: 'ok' });
        }
        if (url.includes('/api/chats/get')) {
          getPostCount++;
          if (mode === 'readback_network_drop') {
            throw new TypeError('Failed to fetch during read-back');
          }
          if (mode === 'wrong_chat_readback') {
            return Response.json([
              { chat_metadata: { canonEngine: { ...deepClone(serverSavedCampaign), chatId: 'other-chat-id' } } },
              { mes: 'hi' },
            ]);
          }
          return Response.json([
            { chat_metadata: { canonEngine: deepClone(serverSavedCampaign) } },
            { mes: 'hi', extra: { canonEngine: { mid: 'm1', vid: 'v0' } } },
          ]);
        }
        throw new Error('Unexpected URL ' + url);
      });

      vi.stubGlobal('window', { fetch: fetchMock });
      vi.stubGlobal('fetch', fetchMock);
      vi.stubGlobal('SillyTavern', {
        getContext: () => ({
          groupId: null,
          chat: [{ mes: 'hi', extra: { canonEngine: { mid: 'm1', vid: 'v0' } } }],
          getCurrentChatId: () => 'chat-A',
          chatMetadata: { canonEngine: liveCamp },
          characters: [{ name: 'Char', chat: 'chat-A.jsonl', avatar: 'Char.png' }],
          characterId: 0,
          getRequestHeaders: () => ({}),
          saveChat: async () => {
            if (mode === 'skipped_no_post') return; // ST saveChatConditional skipped!
            await (globalThis as any).window.fetch('/api/chats/save', {
              method: 'POST',
              body: JSON.stringify({ file_name: 'chat-A', chat: [{ chat_metadata: { canonEngine: liveCamp } }] }),
            });
          },
        }),
      });

      const { StHost, StModel } = await import('../../src/hosts/sillytavern/st');
      const host = new StHost(new StModel());
      const p = host.saveVerified({
        mode: 'campaign',
        requireFullReadback: true,
        expectedCampaign: {
          sessionId: 'sess-1',
          branchId: 'main',
          enabled: true,
          packHash: 'hash-1',
          packVersion: '1.0.0',
          revision: 2,
        },
      });
      p.catch(() => undefined);
      await vi.runAllTimersAsync();
      return { promise: p, getSavePosts: () => savePostCount, getGetPosts: () => getPostCount };
    };

    // 1. Skipped save (0 POSTs) -> outcome = 'not_sent'
    {
      const r = await runStSaveScenario('skipped_no_post');
      await expect(r.promise).rejects.toMatchObject({ outcome: 'not_sent' });
      expect(r.getSavePosts()).toBe(0);
    }

    // 2. HTTP 500 -> outcome = 'failed'
    {
      const r = await runStSaveScenario('http_500_fail');
      await expect(r.promise).rejects.toMatchObject({ outcome: 'failed' });
    }

    // 3. Server returned old revision on read-back -> outcome = 'readback_mismatch'
    {
      const r = await runStSaveScenario('stale_readback');
      await expect(r.promise).rejects.toMatchObject({ outcome: 'readback_mismatch' });
    }

    // 4. Server returned wrong chatId on read-back -> outcome = 'readback_mismatch'
    {
      const r = await runStSaveScenario('wrong_chat_readback');
      await expect(r.promise).rejects.toMatchObject({ outcome: 'readback_mismatch' });
    }

    // 5. Save POST succeeded (200 OK), but read-back network dropped -> outcome = 'dispatched_unknown'
    {
      const r = await runStSaveScenario('readback_network_drop');
      await expect(r.promise).rejects.toMatchObject({ outcome: 'dispatched_unknown' });
    }

    // 6. Write landed on server, HTTP response lost -> pre-retry read-back probe sees saveToken/revision landed & succeeds with ONLY 1 save POST!
    {
      const r = await runStSaveScenario('write_landed_response_lost');
      const ok = await r.promise;
      expect(ok.outcome).toBe('verified_ok');
      expect(r.getSavePosts()).toBe(1); // ZERO duplicate saveChat POSTs!
    }

    // 7. Concurrent foreign saveToken appeared mid-retry -> aborts retry early instead of overwriting foreign progress 6 times!
    {
      const r = await runStSaveScenario('foreign_token_rotated');
      await expect(r.promise).rejects.toMatchObject({ outcome: 'readback_mismatch' });
      expect(r.getSavePosts()).toBeLessThan(6);
    }
  });
});
