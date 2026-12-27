import { afterEach, describe, expect, it, vi } from 'vitest';
import { demoRaw, ordinary, T, unrelatedRaw } from './helpers';
import { at, makeEngine, occ } from './fake';
import {
  aggregatePackProbeOutcomes,
  CanonEngine,
  classifyHttpPackPayload,
  classifyPackFetchException,
  computeUnsavedContentFingerprint,
  deepClone,
  newId,
  sha256,
  type CanonPack,
  type PackLoadOutcome,
  type PackLoadStatus,
} from '../../src/core';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('M30.1a Blocks 4 & 5 + Acceptance T & W: 10-State Pack Faults, Anti-Eviction, 3-Path Rescue, Rollback, 6-Item Import, Fork Isolation & Unsaved Emergency Copy', () => {
  it('W1 (All 10 PackLoadStatus states + HTTP 200 HTML login + mixed 404/503 + 404 local fallback + zero library eviction on transient errors)', async () => {
    const rawPack = demoRaw();
    const validText = JSON.stringify(rawPack);
    const makePackVariant = (version: string, titleSuffix: string): string => {
      const p: any = demoRaw();
      p.pack_version = version;
      p.title = `${p.title} ${titleSuffix}`;
      if (p.events[0] && typeof p.events[0].summary === 'object') p.events[0].summary.course += ` (${version})`;
      return JSON.stringify(ordinary(p));
    };
    void makePackVariant;
    const { engine: helperEngine } = makeEngine();
    const canonicalHash = helperEngine.previewPack(validText).summary!.hash;

    // 1. Verify all 10 states individually:
    const outOffline = classifyPackFetchException(new TypeError('Failed to fetch'), true);
    const outTimeout = classifyPackFetchException(Object.assign(new Error('The operation was aborted'), { name: 'AbortError' }), false);
    const outAuth401 = classifyHttpPackPayload({ httpStatus: 401, bodyText: 'Unauthorized', expectedHash: canonicalHash });
    const outAuth200Html = classifyHttpPackPayload({
      httpStatus: 200,
      contentType: 'text/html; charset=utf-8',
      bodyText: '<!DOCTYPE html><html><head><title>Login - SillyTavern</title></head><body><form></form></body></html>',
      expectedHash: canonicalHash,
    });
    const outServer503 = classifyHttpPackPayload({ httpStatus: 503, bodyText: 'Bad Gateway', expectedHash: canonicalHash });
    const outNotFound = classifyHttpPackPayload({ httpStatus: 404, bodyText: 'Not Found', expectedHash: canonicalHash });
    const outCorrupted = classifyHttpPackPayload({ httpStatus: 200, contentType: 'application/json', bodyText: '{"truncated": ', expectedHash: canonicalHash });
    const outHashMismatch = classifyHttpPackPayload({
      httpStatus: 200,
      contentType: 'application/json',
      bodyText: JSON.stringify(unrelatedRaw()),
      expectedHash: canonicalHash,
    });
    const outdatedObj = { ...demoRaw(), schema_version: '0.0.1-ancient-invalid' };
    const outSchemaOutdated = classifyHttpPackPayload({
      httpStatus: 200,
      contentType: 'application/json',
      bodyText: JSON.stringify(outdatedObj),
      expectedHash: canonicalHash,
    });
    const outUnknown = classifyHttpPackPayload({ httpStatus: 418, bodyText: 'teapot', expectedHash: canonicalHash });

    const observedTen = new Set<PackLoadStatus>([
      outOffline.status,
      outTimeout.status,
      outAuth401.status,
      outAuth200Html.status,
      outServer503.status,
      'not_loaded_yet',
      outNotFound.status,
      outCorrupted.status,
      outHashMismatch.status,
      outSchemaOutdated.status,
      outUnknown.status,
    ]);
    expect(outAuth200Html.status).toBe('auth_expired');
    expect(observedTen.size).toBe(10);

    // 2. Mixed 404 + 503 across candidate sources MUST NOT conclude permanent `file_not_found`!
    const mixed = aggregatePackProbeOutcomes([outNotFound, outServer503], ['primary.json', 'fallback.json']);
    expect(mixed.status).toBe('server_unavailable');
    expect(mixed.transient).toBe(true);

    // 3. Primary `packRef.file` returns 404, while secondary library entry with same hash returns 200 valid JSON -> recovers `ok`!
    const okOutcome = classifyHttpPackPayload({
      httpStatus: 200,
      contentType: 'application/json',
      bodyText: validText,
      expectedHash: canonicalHash,
      file: 'user/files/fallback-same-hash.json',
    });
    const recovered = aggregatePackProbeOutcomes([outNotFound, okOutcome], ['missing.json', 'user/files/fallback-same-hash.json']);
    expect(recovered.status).toBe('ok');
    expect(recovered.text).toBe(validText);

    // 4. Verify `library.ts` NEVER evicts existing library entries on transient HTTP 503 / 401 / 200-HTML-login / offline errors!
    const extSettings: any = {
      canonEngine: {
        library: [
          {
            file: 'user/files/canon-pack-demo.json',
            title: rawPack.title,
            packId: rawPack.pack_id,
            version: rawPack.pack_version,
            hash: canonicalHash,
            size: validText.length,
            added: 1000,
          },
        ],
      },
    };
    let simulatedStatus = 503;
    let simulatedBody = 'Service Unavailable';
    let simulatedCt = 'text/plain';
    const fetchStub = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/files/upload')) {
        return new Response('upload gateway down', { status: 503 });
      }
      return new Response(simulatedBody, { status: simulatedStatus, headers: { 'content-type': simulatedCt } });
    });
    vi.stubGlobal('fetch', fetchStub);
    vi.stubGlobal('SillyTavern', {
      getContext: () => ({
        extensionSettings: extSettings,
        getRequestHeaders: () => ({}),
        saveSettingsDebounced: () => {},
      }),
    });
    const libMod = await import('../../src/hosts/sillytavern/library');

    // Probe under 503, then 200 HTML login page -> index entry MUST survive untouched!
    const p503 = await libMod.inspectPackInLibrary({ hash: canonicalHash, file: 'user/files/canon-pack-demo.json' });
    expect(p503.status).toBe('server_unavailable');
    expect(extSettings.canonEngine.library).toHaveLength(1);

    simulatedStatus = 200;
    simulatedCt = 'text/html';
    simulatedBody = '<html><body>Please sign in</body></html>';
    const pLogin = await libMod.inspectPackInLibrary({ hash: canonicalHash, file: 'user/files/canon-pack-demo.json' });
    expect(pLogin.status).toBe('auth_expired');
    expect(extSettings.canonEngine.library).toHaveLength(1);

    // Even attempting `saveToLibrary` while server returns 503 MUST NOT delete the pre-existing index entry!
    const summary = helperEngine.previewPack(validText).summary!;
    await expect(libMod.saveToLibrary(validText, summary)).rejects.toThrow();
    expect(extSettings.canonEngine.library).toHaveLength(1);

    // Engine under transient error (`auth_expired` / `server_unavailable`) reports `packMissing() === false` and `packTransientError() !== null`!
    const { engine, host } = makeEngine();
    let currentOutcome: PackLoadOutcome = { status: 'ok', text: validText, file: 'user/files/canon-pack-demo.json', transient: false };
    host.packStore = {
      async save() { return { file: 'user/files/canon-pack-demo.json' }; },
      async load() { return currentOutcome.status === 'ok' ? currentOutcome.text : null; },
      async inspect() { return currentOutcome; },
    };
    await engine.bind(validText, { startTick: T(0, 8), mode: 'new' });
    // Now simulate session cookie expired (`auth_expired`) on page reload!
    currentOutcome = pLogin;
    host.reload();
    const reloadedEngine = new CanonEngine(host);
    await reloadedEngine.onChatLoaded();
    expect(reloadedEngine.packMissing()).toBe(false);
    expect(reloadedEngine.packTransientError()?.status).toBe('auth_expired');

    // Once connection recovers, `recheckPackStatus()` reconnects cleanly with 0 model calls!
    currentOutcome = { status: 'ok', text: validText, file: 'user/files/canon-pack-demo.json', transient: false };
    const rechecked = await reloadedEngine.recheckPackStatus();
    expect(rechecked.status).toBe('ok');
    expect(reloadedEngine.packTransientError()).toBeNull();
  });

  it('T1-T7 (Relink, Rescue 3-Path, Cross-Pack Same-ID Collision Archive, Chat-Only Manual Preservation, Rollback & Export->Reimport Round-Trip)', async () => {
    const { engine, host, model } = makeEngine();
    const demoPack = demoRaw();
    const demoText = JSON.stringify(demoPack);
    const stored = new Map<string, string>();
    let failNextChatSaveOnRelink = false;

    host.packStore = {
      async save(text, meta) {
        const file = `user/files/pack-${meta.packId}-${meta.hash.slice(0, 12)}.json`;
        stored.set(file, text);
        if (failNextChatSaveOnRelink) {
          failNextChatSaveOnRelink = false;
          host.failNextSaves = 1; // Pack stored ok, chat save fails!
        }
        return { file };
      },
      async load(ref) {
        return (ref.file && stored.get(ref.file)) || null;
      },
      async inspect(ref) {
        const text = ref.file ? stored.get(ref.file) : undefined;
        return text
          ? { status: 'ok', text, file: ref.file, transient: false }
          : { status: 'file_not_found', text: null, file: ref.file, transient: false };
      },
    };

    await engine.bind(demoText, { startTick: T(0, 8), mode: 'new' });
    await engine.reconcile('init', { allowModel: true });
    model.draft('Mira hands you the brass key at 09:20.');
    model.on(
      'evaluate',
      null,
      {
        scene_end: at(0, 9, 20),
        occurrences: [occ('ot1', 'Received brass key', 'brass key', { actors: ['mira'] })],
      },
      true,
    );
    host.addUser('Ask Mira for the key');
    expect(await engine.runOperation('normal')).toBe(true);

    // Add manual player note, relation, and asset/item flow to verify 100% preservation across rescue & round-trip!
    await engine.setWorldManual(['Mira promised to meet at the old lighthouse.']);
    await engine.editTie('knows', 'mira', 'Mira', { level: 'secrets', about: 'Knows the hidden reef route' });
    const campBefore: any = engine.campaign()!;
    campBefore.workshop = {
      accounts: [{ id: 'acc_player', owner: 'player', currency: 'LMD', balance: 2500, updatedAt: T(0, 9, 20) }],
      items: [{ id: 'item_brass_key', name: 'Brass Lighthouse Key', holder: 'player', quantity: 1 }],
      flows: [{ id: 'flow_1', tick: T(0, 9, 20), summary: 'Received 2500 LMD stipend' }],
    } as any;
    await host.save();
    model.calls.length = 0;

    // 1. Export -> Re-import full round-trip check
    const exportedBundle = engine.exportBackupBundle();
    expect(exportedBundle.format).toBe('canon-engine-backup');
    expect(exportedBundle.downgradedToRescue).toBe(false);

    // Simulate pack deleted (404), plus "pack stored ok, chat save failed" on first relink attempt -> second attempt recovers cleanly!
    const origRefFile = engine.campaign()!.packRef!.file;
    stored.delete(origRefFile);
    host.reload();
    const engMissing = new CanonEngine(host);
    await engMissing.onChatLoaded();
    expect(engMissing.packMissing()).toBe(true);

    failNextChatSaveOnRelink = true;
    await expect(engMissing.relinkPack(demoText)).rejects.toThrow(/simulated save failure/);
    // Retry relink -> succeeds with 0 model calls!
    await engMissing.relinkPack(demoText);
    expect(engMissing.packMissing()).toBe(false);
    expect(model.calls.length).toBe(0);

    // 2. Replacement Pack with Cross-Pack Same-ID Collision (`mira` exists in replacement pack under a DIFFERENT `pack_id` and completely different identity!):
    const collidingPack: CanonPack = unrelatedRaw();
    collidingPack.pack_id = 'completely-other-world';
    const existingMiraIdx = collidingPack.entities.findIndex((e) => e.id === 'mira');
    expect(existingMiraIdx).toBeGreaterThanOrEqual(0);
    collidingPack.entities[existingMiraIdx] = {
      ...collidingPack.entities[existingMiraIdx]!,
      name: 'General Kaelen Voss',
      aliases: ['Commander Voss'],
      static_description: 'An unrelated imperial commander reusing the entity id mira in another world pack.',
    };
    const collidingPackText = JSON.stringify(ordinary(collidingPack));

    const rescuePreview = engMissing.previewRescueRecoveryReadOnly({
      mode: 'replacement_pack',
      packText: collidingPackText,
    });
    expect(rescuePreview.ok).toBe(true);
    expect(rescuePreview.mapping!.ambiguousCollisions.length).toBeGreaterThan(0);

    // Attempting `applyRescueRecovery` WITHOUT acknowledging collisions MUST reject!
    await expect(
      engMissing.applyRescueRecovery({
        mode: 'replacement_pack',
        packText: collidingPackText,
        acknowledgeCollisions: false,
      }),
    ).rejects.toThrow(/冲突|碰撞|collision/i);

    // With explicit collision acknowledgment -> isolates conflicting old records into read-only `archivedRescueRecords`, preserves manual notes & workshop assets, and records `upgradeRollback`!
    const rescueApplied = await engMissing.applyRescueRecovery({
      mode: 'replacement_pack',
      packText: collidingPackText,
      acknowledgeCollisions: true,
    });
    expect(rescueApplied.packId).toBe('completely-other-world');
    expect(rescueApplied.archivedBundles).toBeGreaterThan(0);
    expect(engMissing.campaign()!.archivedRescueRecords?.length).toBeGreaterThan(0);
    expect((engMissing.campaign() as any).workshop.items[0].name).toBe('Brass Lighthouse Key');
    expect(engMissing.campaign()!.worldManual?.[0]?.text).toBe('Mira promised to meet at the old lighthouse.');
    expect(model.calls.length).toBe(0);

    // 3. Rollback check (`checkUpgradeRollback` & `rollbackCampaignUpgrade`):
    const rbCheck = engMissing.checkUpgradeRollback();
    expect(rbCheck.available).toBe(true);
    expect(rbCheck.checksumValid).toBe(true);
    expect(rbCheck.hasNewStoryProgress).toBe(false);

    // If new story progress is recorded on the upgraded save, rollback blocks unless `allowDiscardNewProgress: true`!
    const postMsg = host.addUser('post-upgrade progress');
    engMissing.campaign()!.manifest.push({
      messageId: postMsg.mid,
      variantId: postMsg.vid,
      contentHash: sha256(`user\u0000${postMsg.text}`),
      role: 'user',
    });
    engMissing.campaign()!.revision += 1;
    expect(engMissing.checkUpgradeRollback().hasNewStoryProgress).toBe(true);
    await expect(engMissing.rollbackCampaignUpgrade({ allowDiscardNewProgress: false })).rejects.toThrow();

    // Explicit `allowDiscardNewProgress: true` restores the exact pre-rescue harbor campaign (`demo-harbor@1.0.0`, clock 09:20)!
    await engMissing.rollbackCampaignUpgrade({ allowDiscardNewProgress: true });
    expect(engMissing.packInfo()?.packId).toBe(demoPack.pack_id);
    expect(engMissing.storyNow()).toBe(T(0, 9, 20));

    // 4. Path 3 (`chat_only`): converts to pure chat-only world while preserving manual notes, player ties, and workshop items/flows!
    const chatOnlyRes = await engMissing.applyRescueRecovery({ mode: 'chat_only' });
    expect(chatOnlyRes.packId).toBe('ce_chat_only_v1');
    expect(engMissing.campaign()!.worldManual?.[0]?.text).toBe('Mira promised to meet at the old lighthouse.');
    expect((engMissing.campaign() as any).workshop.accounts[0].balance).toBe(2500);
    expect(
      engMissing.campaign()!.manualRecords?.some((m) => m.record.kind === 'player_tie' && m.record.tie?.name === 'Mira'),
    ).toBe(true);

    // 5. Re-import the original full backup exported at step 1 -> restores exact `demo-harbor`, clock `09:20`, manual notes, and workshop assets!
    await engMissing.importBackup(exportedBundle.json, { mode: 'restore_original' });
    expect(engMissing.packInfo()?.packId).toBe(demoPack.pack_id);
    expect(engMissing.storyNow()).toBe(T(0, 9, 20));
    expect((engMissing.campaign() as any).workshop.items[0].name).toBe('Brass Lighthouse Key');
  });

  it('W2-W4 (4-Format Boundaries, Legacy Unreadable Pack Auto-Rescue Export, Completely Unrelated Chat & fork_independent Reopen Isolation, Equal-Length Edit Invalidation & Privacy Defaults)', async () => {
    const { engine, host, model } = makeEngine();
    const demoText = JSON.stringify(demoRaw());
    const stored = new Map<string, string>();
    host.packStore = {
      async save(text, meta) {
        const file = `user/files/pack-${meta.packId}-${meta.hash.slice(0, 12)}.json`;
        stored.set(file, text);
        return { file };
      },
      async load(ref) { return (ref.file && stored.get(ref.file)) || null; },
    };

    await engine.bind(demoText, { startTick: T(0, 8), mode: 'new' });
    await engine.reconcile('init', { allowModel: true });
    model.draft('Dockside lantern glows at 09:45.');
    model.on('evaluate', null, { scene_end: at(0, 9, 45), occurrences: [occ('ow1', 'Lantern lit', 'Dockside lantern')] }, true);
    host.addUser('Light the lantern');
    expect(await engine.runOperation('normal')).toBe(true);
    const backupFromA = engine.exportBackup();
    const sessionA = engine.campaign()!.sessionId;
    const branchA = engine.campaign()!.branchId;

    // 1. 4-Format recognition & strict overwrite rejection for emergency copy, native `.jsonl`, future version, and corrupted JSON
    const emgBundle = engine.exportUnsavedEmergencyCopy({
      unsavedDraftInput: 'My unsaved draft reply AB',
      rawFloors: [{ floorIndex: 0, messageId: 'm0', variantId: 'v0', role: 'gm', name: 'Char', text: 'Greeting', reasoning: 'secret chain', otherSwipes: ['alt swipe'] }],
      // Default privacy (omitted) MUST exclude reasoning, otherSwipes, and neighbor context!
    });
    expect(emgBundle.payload.format).toBe('canon-engine-unsaved-emergency');
    expect(JSON.stringify(emgBundle.payload)).not.toContain('secret chain');
    expect(JSON.stringify(emgBundle.payload)).not.toContain('alt swipe');

    expect(engine.recognizeImportFile(emgBundle.json).kind).toBe('canon-engine-unsaved-emergency');
    expect(engine.recognizeImportFile('{"user_name":"Player","character_name":"Char"}\n{"mes":"hi"}').kind).toBe('st-native-jsonl');
    expect(engine.recognizeImportFile('{"format":"canon-engine-backup","version":999,"campaign":{}}').kind).toBe('version_too_new');
    expect(engine.recognizeImportFile('{corrupted').kind).toBe('corrupted_json');

    // None of those non-backup formats may ever be accepted by `importBackup`!
    await expect(engine.importBackup(emgBundle.json)).rejects.toThrow();
    await expect(engine.importBackup('{"user_name":"P","character_name":"C"}\n{"mes":"hi"}')).rejects.toThrow();
    await expect(engine.importBackup('{"format":"canon-engine-backup","version":999}')).rejects.toThrow();

    // 2. Legacy unreadable embedded `packSnapshot` automatically switches `exportBackupBundle()` to `canon-engine-rescue-backup`!
    const brokenSnapCamp = deepClone(engine.campaign()!);
    delete brokenSnapCamp.packRef;
    brokenSnapCamp.packSnapshot = { pack_id: 'broken-legacy', schema_version: '0.0.0' } as any;
    host.setCampaign(brokenSnapCamp);
    const downgraded = engine.exportBackupBundle();
    expect(downgraded.format).toBe('canon-engine-rescue-backup');
    expect(downgraded.downgradedToRescue).toBe(true);
    // Restore valid campaign on A
    await engine.importBackup(backupFromA, { mode: 'restore_original' });

    // 3. Equal-length middle character edit invalidates unsaved emergency confirmation fingerprint!
    const fp1 = computeUnsavedContentFingerprint({
      chatId: host.chatId(),
      sessionId: sessionA,
      branchId: branchA,
      isWriter: true,
      recoveryStatus: 'unsaved',
      unsavedDraftInput: '黎明前的罗德岛甲板AB巡查记录', // 15 chars
      unsavedEditDraft: '',
      unsavedFloors: [{ floorIndex: 0, messageId: 'm0', variantId: 'v0', role: 'gm', text: '相同的楼层长度甲乙' }],
    });
    const fp2EqualLenDraft = computeUnsavedContentFingerprint({
      chatId: host.chatId(),
      sessionId: sessionA,
      branchId: branchA,
      isWriter: true,
      recoveryStatus: 'unsaved',
      unsavedDraftInput: '黎明前的罗德岛甲板CD巡查记录', // exact same 15 chars, middle 'AB' -> 'CD'!
      unsavedEditDraft: '',
      unsavedFloors: [{ floorIndex: 0, messageId: 'm0', variantId: 'v0', role: 'gm', text: '相同的楼层长度甲乙' }],
    });
    const fp3EqualLenFloor = computeUnsavedContentFingerprint({
      chatId: host.chatId(),
      sessionId: sessionA,
      branchId: branchA,
      isWriter: true,
      recoveryStatus: 'unsaved',
      unsavedDraftInput: '黎明前的罗德岛甲板AB巡查记录',
      unsavedEditDraft: '',
      unsavedFloors: [{ floorIndex: 0, messageId: 'm0', variantId: 'v0', role: 'gm', text: '相同的楼层长度丙丁' }],
    });
    expect('黎明前的罗德岛甲板AB巡查记录'.length).toBe('黎明前的罗德岛甲板CD巡查记录'.length);
    expect(fp1).not.toBe(fp2EqualLenDraft);
    expect(fp1).not.toBe(fp3EqualLenFloor);

    // 4. Completely unrelated chat (`0/1` floor match) + existing bound campaign on Chat B:
    //    - `restore_original` MUST be disallowed!
    //    - `fork_independent` creates an independent chat copy (`fork-*`), keeping BOTH Chat A and Chat B intact, with distinct `sessionId` & `branchId`, and reopening either never cross-writes!
    host.switchChat('unrelated-chat-B', {
      chat: [{ role: 'gm', text: 'A spaceship bridge in deep orbit.', mid: 'space_m0', vid: 'space_v0' }],
    });
    await engine.onChatLoaded();
    await engine.bind(JSON.stringify(unrelatedRaw()), { startTick: T(0, 12), mode: 'new' });
    await engine.reconcile('bind_space', { allowModel: true });
    const spaceSessionB = engine.campaign()!.sessionId;

    const previewCross = engine.previewImportBackupReadOnly(backupFromA);
    expect(previewCross.ok).toBe(true);
    expect(previewCross.floorCheck.exactPrefixCount).toBe(0);
    expect(previewCross.allowedModes).not.toContain('restore_original');
    expect(previewCross.recommendedMode).toBe('fork_independent');
    await expect(engine.importBackup(backupFromA, { mode: 'restore_original' })).rejects.toThrow();

    // If host does NOT support creating an independent chat copy while Chat B already has a bound save, MUST block safely and protect both saves!
    host.allowIndependentCopy = false;
    await expect(engine.importBackup(backupFromA, { mode: 'fork_independent' })).rejects.toThrow();
    expect(host.diskByChat.get('unrelated-chat-B')?.campaign?.sessionId).toBe(spaceSessionB);

    // When host supports `createIndependentChatCopy` (as SillyTavern does), `fork_independent` creates a separate chat file with fresh `sessionId` & `branchId`,
    // AND switches to the new chat AFTER releasing `engine.change` mutex (so synchronous `CHAT_CHANGED -> await engine.onChatLoaded()` never deadlocks)!
    host.allowIndependentCopy = true;
    const origOpenChat = host.openChat.bind(host);
    host.openChat = async (nextId: string) => {
      await origOpenChat(nextId);
      await engine.onChatLoaded();
    };
    const callsBeforeFork = model.calls.length;
    const forkRes = await engine.importBackup(backupFromA, { mode: 'fork_independent', switchToCopy: true });
    // Even if SillyTavern immediately fires a normal event reconcile (`allowModel: true` by default) on open,
    // `forkCamp.recoveryState.errorKind === 'pending_backfill'` MUST prevent silent paid backfill (even for 1 floor <= 5)!
    await engine.reconcile('event').catch(() => {});
    expect(model.calls.length).toBe(callsBeforeFork);
    expect(forkRes.newChatId).toBeTruthy();
    const forkChatId = forkRes.newChatId!;
    const forkCamp = host.diskByChat.get(forkChatId)?.campaign!;
    expect(forkCamp).toBeTruthy();
    expect(forkCamp.sessionId).not.toBe(sessionA);
    expect(forkCamp.sessionId).not.toBe(spaceSessionB);
    expect(forkCamp.branchId).not.toBe(branchA);

    // Verify Chat B AND original Chat A on disk are 100% untouched, and reopening fork vs A never cross-writes!
    expect(host.diskByChat.get('unrelated-chat-B')?.campaign?.sessionId).toBe(spaceSessionB);
    expect(host.diskByChat.get('chat-1')?.campaign?.sessionId).toBe(sessionA);

    await engine.setPacing('chapter');
    expect(host.diskByChat.get(forkChatId)?.campaign?.pacing).toBe('chapter');
    expect(host.diskByChat.get('chat-1')?.campaign?.pacing).not.toBe('chapter');

    // Immediate unbind on the newly forked chat completes cleanly with zero mutex hang
    await engine.unbindCampaign();
    expect(engine.campaign()).toBeNull();
    expect(host.diskByChat.get(forkChatId)?.campaign).toBeNull();
  });
});
