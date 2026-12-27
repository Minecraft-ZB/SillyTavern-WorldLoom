import { afterEach, describe, expect, it, vi } from 'vitest';
import { performance } from 'node:perf_hooks';
import { demoRaw, ordinary, T } from './helpers';
import { at, FakeHost, makeEngine, occ, ScriptedModel } from './fake';
import {
  CanonEngine,
  deepClone,
  interpretationsFor,
  newId,
  sha256,
  type CanonPack,
  type Interpretation,
  type SourceEntry,
} from '../../src/core';
import { validatePack } from '../../src/core/domain/pack';
import { replay } from '../../src/core/runtime/replay';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

function serializePack(p: CanonPack): string {
  return JSON.stringify(p);
}

function makeUpdatedDemoPack(): CanonPack {
  const next: any = demoRaw();
  next.pack_version = '1.1.0';
  next.title = 'Harbor Convergence Updated';
  if (next.events.length > 0 && typeof next.events[0].summary === 'object') {
    next.events[0].summary = {
      ...next.events[0].summary,
      course: `${next.events[0].summary.course} (v1.1 editorial refinement)`,
    };
  }
  return ordinary(next);
}

async function seedPlayedCampaign(floors = 3) {
  const { engine, host, model } = makeEngine();
  const packJson = serializePack(demoRaw());
  let packSaves = 0;
  const stored = new Map<string, string>();
  host.packStore = {
    async save(text, meta) {
      packSaves++;
      const file = `user/files/canon-pack-${meta.packId}-${meta.hash.slice(0, 12)}.json`;
      stored.set(file, text);
      return { file };
    },
    async load(ref) {
      if (ref.file && stored.has(ref.file)) return stored.get(ref.file)!;
      for (const v of stored.values()) return v;
      return null;
    },
    async inspect(ref) {
      const text = ref.file ? stored.get(ref.file) : undefined;
      return text
        ? { status: 'ok', text, file: ref.file, transient: false }
        : { status: 'file_not_found', text: null, file: ref.file, transient: false };
    },
  };
  await engine.bind(packJson, { startTick: T(0, 8), mode: 'new' });
  await engine.reconcile('bind_init', { allowModel: true });

  for (let i = 1; i <= floors; i++) {
    const replyText = `Harbor turn #${i}: Mira checks the tide clock at ${8 + i}:15.`;
    model.draft(replyText);
    model.on(
      'evaluate',
      (inp) => String(inp?.candidate || '').includes(`Harbor turn #${i}`),
      {
        scene_end: at(0, 8 + i, 15),
        occurrences: [occ(`o_${i}`, `Tide check #${i}`, 'checks the tide clock')],
      },
      true,
    );
    host.addUser(`Player action #${i}`);
    const ok = await engine.runOperation('normal');
    expect(ok).toBe(true);
  }
  return { engine, host, model, packJson, stored, getPackSaves: () => packSaves };
}

function snapshotEverything(engine: CanonEngine, host: FakeHost, stored: Map<string, string>) {
  return sha256(
    JSON.stringify({
      chat: host.chat,
      campaign: host.campaignData,
      persisted: host.persisted,
      disk: [...host.diskByChat.entries()],
      saves: host.saves,
      setCampaignCalls: host.setCampaignCalls,
      transcriptStampMutations: host.transcriptStampMutations,
      modelCalls: host.model.calls.length,
      status: engine.status,
      currentClock: engine.current?.replay.state.clock ?? null,
      currentFingerprint: engine.current?.replay.fingerprint ?? null,
      storedEntries: [...stored.entries()],
    }),
  );
}

describe('M30.1a Block 1 & Acceptance U: True Read-Only Previews (L1-L4 separation) & 25-30 MB Large-Save Perf', () => {
  it('U-RG (Red-then-Green proof): readTranscript and non-readOnly replay can mutate state, pending local reconciliation preserves the save, whereas L1 preview path performs 0 writes', async () => {
    // 1. RED proof against legacy behavior:
    //    (a) readTranscript() stamps missing/duplicate message IDs into host.chat;
    //    (b) reconcile(..., { allowModel: false }) triggers host.save() and replaces engine.current / revision;
    //    (c) replay({ readOnly: false }) mutates chosen.basisScope in-place when basisScope was absent.
    const { engine: legacyEngine, host: legacyHost } = await seedPlayedCampaign(2);
    const camp = legacyEngine.campaign()!;
    const firstKey = Object.keys(camp.interpretations)[0]!;
    const rawInterpList = interpretationsFor(camp.interpretations, firstKey);
    expect(rawInterpList.length).toBeGreaterThan(0);
    const targetInterp = rawInterpList[0] as Interpretation & { basisScope?: unknown };
    delete targetInterp.basisScope;

    // Add an unstamped floor (missing mid, like a freshly appended message in SillyTavern)
    legacyHost.chat.push({ role: 'user', text: 'Unstamped draft floor', mid: '', vid: '', unstamped: true });
    const savesBeforeLegacy = legacyHost.saves;
    const stampsBeforeLegacy = legacyHost.transcriptStampMutations;

    // Legacy readTranscript + replay(readOnly: false) + reconcile(allowModel: false):
    const entriesFromLegacyRead = legacyHost.readTranscript();
    expect(legacyHost.transcriptStampMutations).toBeGreaterThan(stampsBeforeLegacy); // proves readTranscript mutated chat!
    replay({
      pack: legacyEngine.pack(),
      branchId: camp.branchId,
      bootstrap: camp.bootstrapRecords,
      manual: camp.manualRecords,
      entries: entriesFromLegacyRead.slice(0, -1),
      store: camp.interpretations,
      readOnly: false,
    });
    expect(targetInterp.basisScope).toBeDefined(); // proves non-readOnly replay mutated stored interpretation in-place!

    legacyHost.edit(1, 'Edited old player message triggering local reconcile save');
    await legacyEngine.reconcile('legacy_allow_model_false_probe', { allowModel: false });
    expect(legacyHost.saves).toBe(savesBeforeLegacy);
    expect(legacyEngine.status.errorKind).toBe('pending_backfill');

    // 2. GREEN proof on M30.1a L1 read-only preview primitives:
    const { engine, host, packJson, stored, getPackSaves } = await seedPlayedCampaign(2);
    const backupJson = engine.exportBackup();
    const updatedPackJson = serializePack(makeUpdatedDemoPack());
    await engine.setEnabled(false);

    const gCamp = engine.campaign()!;
    const gKey = Object.keys(gCamp.interpretations)[0]!;
    const gInterp = interpretationsFor(gCamp.interpretations, gKey)[0] as Interpretation & { basisScope?: unknown };
    delete gInterp.basisScope;
    host.chat.push({ role: 'user', text: 'Unstamped preview floor', mid: '', vid: '', unstamped: true });

    const beforeHash = snapshotEverything(engine, host, stored);
    const packSavesBefore = getPackSaves();

    const peeked = engine.peekTranscript();
    expect(peeked.at(-1)?.ephemeralId).toBe(true);
    expect(host.chat.at(-1)?.mid).toBe('');

    const pBind = engine.previewPack(updatedPackJson);
    const pImp = engine.previewImportBackupReadOnly(backupJson);
    const pUpd = engine.previewPackUpdateReadOnly(updatedPackJson);
    const pRes = await engine.previewResumeReadOnly();

    expect(pBind.ok).toBe(true);
    expect(pImp.ok).toBe(true);
    expect(pUpd.diff.ok).toBe(true);
    expect(pRes.hasDifferences).toBe(true);
    expect(gInterp.basisScope).toBeUndefined();
    expect(getPackSaves()).toBe(packSavesBefore);
    expect(snapshotEverything(engine, host, stored)).toBe(beforeHash);
  });

  it('U1-U4: all 4 preview classes (bind, import, pack-update, pause-resume) across all 8 chat mutations + repeated cancel/corrupt input incur 0 writes, 0 uploads, 0 model calls, and 0 write-then-restore', async () => {
    const base = await seedPlayedCampaign(3);
    const fullBackupJson = base.engine.exportBackup();
    const updatedPackJson = serializePack(makeUpdatedDemoPack());

    const mutations: {
      name: string;
      mutate: (h: FakeHost) => void;
      expectDiffOnResume: boolean;
    }[] = [
      { name: 'unchanged', mutate: () => {}, expectDiffOnResume: false },
      {
        name: 'added_2_messages',
        mutate: (h) => {
          h.addUser('New post-pause question');
          h.addGm('New post-pause reply');
        },
        expectDiffOnResume: true,
      },
      {
        name: 'edited_old_floor',
        mutate: (h) => {
          h.edit(1, 'Edited historical player action #1');
        },
        expectDiffOnResume: true,
      },
      {
        name: 'edited_old_and_added_2',
        mutate: (h) => {
          h.edit(2, 'Edited historical GM reply #1');
          h.addUser('Follow-up after edit');
          h.addGm('Reply after edit');
        },
        expectDiffOnResume: true,
      },
      {
        name: 'deleted_floor',
        mutate: (h) => {
          h.remove(h.chat.length - 1);
        },
        expectDiffOnResume: true,
      },
      {
        name: 'swiped_variant_same_text',
        mutate: (h) => {
          const last = h.chat[h.chat.length - 1]!;
          last.swipes = [
            { text: last.text, vid: last.vid },
            { text: last.text, vid: newId('var_same_prose') },
          ];
          h.selectSwipe(h.chat.length - 1, 1);
        },
        expectDiffOnResume: true,
      },
      {
        name: 'reordered_floors',
        mutate: (h) => {
          const tmp = h.chat[1]!;
          h.chat[1] = h.chat[3]!;
          h.chat[3] = tmp;
        },
        expectDiffOnResume: true,
      },
      {
        name: 'missing_and_duplicate_mids',
        mutate: (h) => {
          const dupMid = h.chat[1]!.mid;
          h.chat.push({ role: 'user', text: 'Duplicate ID floor', mid: dupMid, vid: 'v_dup' });
          h.chat.push({ role: 'gm', text: 'Missing ID floor', mid: '', vid: '', unstamped: true });
        },
        expectDiffOnResume: true,
      },
    ];

    for (const scenario of mutations) {
      const { engine, host, stored, getPackSaves } = await seedPlayedCampaign(3);
      const fullBackupJson = engine.exportBackup();
      // Pause first so pause-resume preview is also exercised on the exact same campaign state
      await engine.setEnabled(false);
      scenario.mutate(host);

      let spySaveCalls = 0;
      let spySetCampCalls = 0;
      const origSave = host.save.bind(host);
      const origSaveVerified = host.saveVerified.bind(host);
      const origSetCamp = host.setCampaign.bind(host);
      host.save = async () => { spySaveCalls++; return origSave(); };
      host.saveVerified = async (exp) => { spySaveCalls++; return origSaveVerified(exp); };
      host.setCampaign = (d) => { spySetCampCalls++; return origSetCamp(d); };

      const beforeSnap = snapshotEverything(engine, host, stored);
      const packSavesBefore = getPackSaves();

      // Run all 4 preview classes repeatedly (3 rounds back-and-forth + malformed inputs)
      for (let round = 0; round < 3; round++) {
        const b1 = engine.previewPack(updatedPackJson);
        expect(b1.ok).toBe(true);
        const bBad = engine.previewPack('{ broken json');
        expect(bBad.ok).toBe(false);

        const impOk = engine.previewImportBackupReadOnly(fullBackupJson);
        expect(impOk.ok).toBe(true);
        if (scenario.name === 'swiped_variant_same_text') {
          expect(impOk.floorCheck.hasSameTextDifferentVariant).toBe(true);
          expect(impOk.firstDivergence.kind).toBe('variant_swiped');
        }
        if (scenario.name === 'missing_and_duplicate_mids') {
          expect(impOk.floorCheck.hasEphemeralOrMissingIds).toBe(true);
          expect(impOk.floorCheck.exactPrefixCount).toBeLessThan(impOk.floorCheck.currentFloorCount);
        }
        const impBad = engine.previewImportBackupReadOnly('{"not":"a backup"}');
        expect(impBad.ok).toBe(false);

        const updOk = engine.previewPackUpdateReadOnly(updatedPackJson);
        expect(updOk.diff.ok).toBe(true);
        expect(updOk.autoModelCallsOnUpdate).toBe(0);
        const updBad = engine.previewPackUpdateReadOnly('invalid');
        expect(updBad.diff.ok).toBe(false);

        const resPreview = await engine.previewResumeReadOnly();
        expect(resPreview.hasDifferences).toBe(scenario.expectDiffOnResume);
        expect(resPreview.autoModelCallsOnResume).toBe(0);
      }

      // Assert ZERO writes, ZERO write-then-restore, ZERO library uploads, ZERO model calls, and byte-identical snapshot!
      expect(spySaveCalls, `save spy in ${scenario.name}`).toBe(0);
      expect(spySetCampCalls, `setCampaign spy in ${scenario.name}`).toBe(0);
      expect(getPackSaves(), `packStore.save in ${scenario.name}`).toBe(packSavesBefore);
      expect(snapshotEverything(engine, host, stored), `byte identity in ${scenario.name}`).toBe(beforeSnap);
    }
  });

  it('U-STHost: StHost.peekTranscript, selectedReply, and workshopHash never create m.extra, swipe_info, or displayBase on raw SillyTavern chat objects', async () => {
    const rawChat: any[] = [
      { is_user: false, is_system: false, name: 'Char', mes: 'Greeting without extra' },
      { is_user: true, is_system: false, name: 'Player', mes: 'Hello there', extra: { canonEngine: { mid: 'm1', vid: 'v0' } } },
      {
        is_user: false,
        is_system: false,
        name: 'Char',
        mes: 'Duplicate mid & swipe message <div class="status">HUD</div>',
        swipe_id: 1,
        swipes: ['First swipe', 'Duplicate mid & swipe message <div class="status">HUD</div>'],
        extra: { canonEngine: { mid: 'm1', vid: 'v_dup' } }, // duplicate mid 'm1'!
      },
    ];
    const beforeClone = deepClone(rawChat);
    vi.stubGlobal('SillyTavern', {
      getContext: () => ({
        groupId: null,
        chat: rawChat,
        getCurrentChatId: () => 'st-readonly-chat',
        chatMetadata: {},
        extensionSettings: {},
        characters: [{ name: 'Char', avatar: 'Char.png', chat: 'st-readonly-chat.jsonl' }],
        characterId: 0,
      }),
    });

    const { StHost, StModel } = await import('../../src/hosts/sillytavern/st');
    const stHost = new StHost(new StModel());

    const peeked: SourceEntry[] = stHost.peekTranscript();
    expect(peeked).toHaveLength(3);
    expect(peeked[0]!.ephemeralId).toBe(true);
    expect(peeked[1]!.ephemeralId).toBeUndefined();
    expect(peeked[2]!.ephemeralId).toBe(true);
    expect(peeked[2]!.duplicateId).toBe(true);

    // Exercise selectedReply and workshopHash (read-only paths)
    const fakeInterp = {
      messageId: 'm1',
      variantId: 'v0',
      contentHash: peeked[1]!.contentHash,
    } as any;
    void stHost.selectedReply(1, fakeInterp);
    void stHost.workshopHash(peeked[2]!, rawChat[2].mes);

    // Verify zero mutation on raw SillyTavern chat objects (`extra`, `swipe_info`, `displayBase` untouched!)
    expect(rawChat).toEqual(beforeClone);
    expect(rawChat[0].extra).toBeUndefined();
    expect(rawChat[2].swipe_info).toBeUndefined();
  });

  it('U-PERF: 25-30 MB, 520-floor campaign with save_anchor + timeline_reset + loop_reset + 1,050-entry pack completes single desktop L1 preview under 300 ms with 0 writes', async () => {
    // Build a 1,050-entity/event pack adhering strictly to CanonPack v2.0.0 schema
    const bigPack = demoRaw();
    bigPack.coverage.end = { day: 30, minute: 1439 };
    const personTemplate = deepClone(bigPack.entities.find((e) => e.kind === 'person')!);
    if (personTemplate.aspects) delete personTemplate.aspects.abilities;
    const eventTemplate = deepClone(bigPack.events[0]!);
    const arcId = bigPack.arcs[0]?.id;
    for (let i = 0; i < 850; i++) {
      bigPack.entities.push({
        ...deepClone(personTemplate),
        id: `npc_perf_${i}`,
        name: `Harbor Citizen ${i}`,
        aliases: [`Citizen_${i}`],
        static_description: `A resident of district ${i % 12} involved in dockside logistics and tide watch duties.`.repeat(2),
      });
    }
    for (let i = 0; i < 200; i++) {
      const start = 600 + i * 40;
      const evId = `ev_perf_${i}`;
      bigPack.events.push({
        ...deepClone(eventTemplate),
        id: evId,
        title: `Harbor Chronicle Event ${i}`,
        classification: 'FREE',
        required_description: null,
        when: {
          ...deepClone(eventTemplate.when),
          earliest: { day: Math.floor(start / 1440), minute: start % 1440 },
          latest: { day: Math.floor(start / 1440), minute: start % 1440 },
        },
        entity_ids: [`npc_perf_${i}`],
        location_ids: ['harbor'],
        ...(arcId ? { arc_id: arcId } : {}),
        canonical_preconditions: { all: [] },
        outcomes: [],
      } as any);
      if (bigPack.arcs[0]) bigPack.arcs[0].event_ids.push(evId);
    }
    const validated = validatePack(ordinary(bigPack));
    expect(validated.ok, JSON.stringify(validated.errors.slice(0, 3))).toBe(true);
    const bigPackJson = JSON.stringify(bigPack);

    const model = new ScriptedModel();
    const host = new FakeHost(model);
    const stored = new Map<string, string>();
    host.packStore = {
      async save(text, meta) {
        const file = `user/files/perf-${meta.hash.slice(0, 12)}.json`;
        stored.set(file, text);
        return { file };
      },
      async load(ref) {
        return (ref.file && stored.get(ref.file)) || [...stored.values()][0] || null;
      },
    };
    const engine = new CanonEngine(host);
    await engine.bind(bigPackJson, { startTick: 480, mode: 'new' });

    const camp = engine.campaign()!;
    host.chat = [];
    camp.manifest = [];
    camp.interpretations = {};

    // Synthesize 520 floors + swipes + interpretations (~26.5-28.5 MB serialized campaign+chat+pack payload)
    const prosePad = '海风吹过罗德岛与旧港交界的栈桥，巡逻队的提灯在雾气里排成一线，远处的潮汐钟敲响了整点。'.repeat(220);
    const altSwipePad = '雾气从防波堤方向漫上石阶，值夜干员把记录板夹在腋下，核对着最后一班渡船的信号灯。'.repeat(160);
    const anchorMids: string[] = [];
    for (let i = 0; i < 520; i++) {
      const isUser = i % 2 === 0;
      const role = isUser ? 'user' : 'gm';
      const mid = `m_perf_${i}`;
      const vid = `v_perf_${i}`;
      const text = `[Floor #${i}] ${prosePad}`;
      const cHash = sha256(`${role}\u0000${text}`);
      host.chat.push({
        role,
        text,
        mid,
        vid,
        ...(!isUser ? { swipes: [{ text: `[Alt #${i}] ${altSwipePad}`, vid: `v_alt_${i}` }, { text, vid }], swipeId: 1 } : {}),
      });
      camp.manifest.push({ messageId: mid, variantId: vid, contentHash: cHash, role });
      if (i === 120 || i === 260 || i === 380) anchorMids.push(mid);

      const tickVal = 480 + i * 5;
      const key = `${mid}:${vid}:${cHash}`;
      const interp: Interpretation = {
        key,
        messageId: mid,
        variantId: vid,
        contentHash: cHash,
        role,
        commitId: `c_perf_${i}`,
        createdAt: 1000 + i,
        origin: 'engine_commit',
        basisScope: {},
        records: [
          {
            recordId: `rec_perf_${i}`,
            kind: 'time_advance',
            storyTime: { lo: tickVal, hi: tickVal, precision: 'minute' },
            sourceRefs: [{ messageId: mid, variantId: vid, contentHash: cHash, spans: [] }],
            factsSetOrUnset: [],
            eventOccurrenceIds: [`occ_perf_${i}`],
            occurrences: [
              {
                occurrenceId: `occ_perf_${i}`,
                title: `Patrol Log #${i}`,
                account: `Detailed chronicle entry for floor ${i}: ${prosePad.slice(0, 650)}`,
                actors: [`npc_perf_${i % 200}`],
                affected: [],
                locations: [],
                time: { lo: tickVal, hi: tickVal, precision: 'minute' },
                outcome: [],
                causes: [],
                refPhrases: [`patrol ${i}`],
                origin: isUser ? 'player' : 'gm',
                visibility: { mode: 'public', knower_ids: [] },
              },
            ],
            visibility: { mode: 'public', knower_ids: [] },
            summary: `Floor ${i} summary`,
            evidenceKind: 'direct',
          },
        ],
        stateClaims: [],
        playerActions: [],
        dependsOn: [],
        offscreenBasis: [],
        flashback: false,
        warnings: [],
        intents: [],
        configRequests: [],
        sceneEnd: { lo: tickVal, hi: tickVal, precision: 'minute' },
        sceneEntities: [`npc_perf_${i % 200}`],
      };
      camp.interpretations[key] = [interp];
    }

    // Add temporal reset / loop records anchored at specific floors (`anchorMessageId`) to exercise anchor-only cloning!
    camp.manualRecords = [
      {
        afterMessageId: anchorMids[0]!,
        record: {
          recordId: 'rec_save_anc',
          kind: 'save_anchor',
          storyTime: { lo: 480 + 120 * 5, hi: 480 + 120 * 5, precision: 'minute' },
          sourceRefs: [],
          factsSetOrUnset: [],
          eventOccurrenceIds: [],
          visibility: { mode: 'secret', knower_ids: [] },
          summary: 'Perf save anchor',
          evidenceKind: 'direct',
          temporal: {
            kind: 'save_anchor',
            id: 'anc_perf_1',
            worldKey: 'primary',
            tick: 480 + 120 * 5,
            label: 'Pier checkpoint',
            anchorMessageId: anchorMids[0]!,
            travelerEntityIds: ['npc_perf_1'],
          },
        },
        at: 1000,
      },
      {
        afterMessageId: anchorMids[1]!,
        record: {
          recordId: 'rec_loop_1',
          kind: 'loop_reset',
          storyTime: { lo: 480 + 120 * 5, hi: 480 + 120 * 5, precision: 'minute' },
          sourceRefs: [],
          factsSetOrUnset: [],
          eventOccurrenceIds: [],
          visibility: { mode: 'secret', knower_ids: [] },
          summary: 'Perf loop reset',
          evidenceKind: 'direct',
          temporal: {
            kind: 'loop_reset',
            anchorId: 'anc_perf_1',
            anchorMessageId: anchorMids[0]!,
            targetTick: 480 + 120 * 5,
            worldKey: 'primary',
            stubId: 'stub_perf_1',
            attemptNo: 1,
            cause: 'Storm surge',
            intelGained: 'East gate locks early',
            label: 'Loop #1',
            travelerEntityIds: ['npc_perf_1'],
            carryBundle: { travelerEntityIds: ['npc_perf_1'], carriedFromTick: 1200, entities: [], memories: [] },
            archivedEvents: [],
          } as any,
        },
        at: 2000,
      },
      {
        afterMessageId: anchorMids[2]!,
        record: {
          recordId: 'rec_rewind_1',
          kind: 'timeline_reset',
          storyTime: { lo: 480 + 260 * 5, hi: 480 + 260 * 5, precision: 'minute' },
          sourceRefs: [],
          factsSetOrUnset: [],
          eventOccurrenceIds: [],
          visibility: { mode: 'secret', knower_ids: [] },
          summary: 'Perf timeline rewind',
          evidenceKind: 'direct',
          temporal: {
            kind: 'timeline_reset',
            targetTick: 480 + 260 * 5,
            worldKey: 'primary',
            conduitId: 'ghost_perf_1',
            anchorMessageId: anchorMids[1]!,
            label: 'Rewind to floor 260',
            summary: 'Rewound mid-storm',
            travelerEntityIds: ['npc_perf_1'],
            carryBundle: { travelerEntityIds: ['npc_perf_1'], carriedFromTick: 1200, entities: [], memories: [] },
            archivedEvents: [],
          } as any,
        },
        at: 3000,
      },
    ];

    await engine.setEnabled(false);
    const totalPayloadBytes = Buffer.byteLength(JSON.stringify({ chat: host.chat, campaign: host.campaignData, pack: bigPack }), 'utf8');
    const totalPayloadMb = totalPayloadBytes / (1024 * 1024);
    expect(totalPayloadMb).toBeGreaterThanOrEqual(25);
    expect(totalPayloadMb).toBeLessThanOrEqual(32);

    // Warm JIT once, then measure 5 consecutive read-only pause-resume previews
    await engine.previewResumeReadOnly();
    const savesBefore = host.saves;
    if (typeof global.gc === 'function') global.gc();
    const heapBefore = process.memoryUsage().heapUsed;
    let peakHeap = heapBefore;

    const samplesMs: number[] = [];
    for (let k = 0; k < 5; k++) {
      const t0 = performance.now();
      const res = await engine.previewResumeReadOnly();
      const dt = performance.now() - t0;
      samplesMs.push(dt);
      expect(res.counts.currentFloors).toBe(520);
      const hNow = process.memoryUsage().heapUsed;
      if (hNow > peakHeap) peakHeap = hNow;
    }
    const avgMs = samplesMs.reduce((a, b) => a + b, 0) / samplesMs.length;
    const minMs = Math.min(...samplesMs);
    const maxMs = Math.max(...samplesMs);
    const peakDeltaMb = (peakHeap - heapBefore) / (1024 * 1024);

    console.log(
      `[M30.1a U-PERF] payload=${totalPayloadMb.toFixed(2)} MB, floors=520, packEntries=${bigPack.entities.length + bigPack.events.length}, ` +
      `samplesMs=[${samplesMs.map((x) => x.toFixed(1)).join(', ')}], min=${minMs.toFixed(1)} ms, avg=${avgMs.toFixed(1)} ms, max=${maxMs.toFixed(1)} ms, ` +
      `heapPeakDelta=${peakDeltaMb.toFixed(2)} MB`,
    );

    expect(host.saves).toBe(savesBefore);
    expect(avgMs).toBeLessThan(300);
  }, 60_000);
});
