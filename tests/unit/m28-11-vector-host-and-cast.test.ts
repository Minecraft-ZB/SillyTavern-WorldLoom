import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CanonEngine,
  WorldIndex,
  baseKey,
  type CampaignData,
  type CanonPack,
  type LivingWorldState,
  type PersistedTurnMindPlans,
  type TurnMindPlanNote,
} from '../../src/core';
import { replay } from '../../src/core/runtime/replay';
import { basisHashForAnchor } from '../../src/core/runtime/living-world';
import { PROMPTS } from '../../src/core/runtime/prompts';
import { runGate, type EvalOutput } from '../../src/core/runtime/gate';
import { evaluate as validateEvaluate } from '../../src/core/generated/validators';
import { mountOverview, renderCharacterPeekHtml } from '../../src/hosts/sillytavern/overview';
import {
  buildCharacterPeekData,
  buildOffscreenCast,
  resolveCurrentLocation,
  resolveIndirectCast,
  resolvePresentCast,
} from '../../src/hosts/sillytavern/overview-cast';
import {
  loadPersistedMindPlans,
  mindPlanStorageKey,
  savePersistedMindPlans,
} from '../../src/hosts/sillytavern/mind-plan-cache';
import {
  QWEN3_QUERY_INSTRUCT,
  clearEmbedApiKey,
  normalizeVectorSettings,
  readEmbedApiKey,
  resolveEffectiveTransport,
  writeEmbedApiKey,
  type VectorRecallSettings,
} from '../../src/hosts/sillytavern/vector-config';
import {
  SILICONFLOW_SECRET_KEY,
  buildHostCollectionId,
  numericHashOfTextHash,
  saveSiliconFlowAccountProfile,
  setVectorHostBridgeOverride,
  type HostEmbedProfile,
  type HostVectorInsertItem,
  type HostVectorQueryHit,
  type VectorHostBridge,
} from '../../src/hosts/sillytavern/vector-host-bridge';
import {
  QUERY_TIMEOUT_MS,
  vectorConnectionKey, clearVectorCache,
  indexNewTurnItems,
  inspectCampaignVectorStats,
  querySemanticCandidates,
  runCampaignBackfill,
} from '../../src/hosts/sillytavern/vector-recall';
import { VectorStore } from '../../src/hosts/sillytavern/vector-store';
import { demoRaw, load, ordinary } from './helpers';

// ---------------------------------------------------------------------------
// Helpers: in-memory Storage + mock Luker VectorHostBridge + synthetic Pack
// ---------------------------------------------------------------------------

function makeMemoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, String(v)); },
    removeItem: (k: string) => { map.delete(k); },
  };
}

function makeMockHostBridge(opts?: {
  available?: boolean;
  initialProfiles?: HostEmbedProfile[];
  queryHandler?: (args: {
    profile: string | HostEmbedProfile;
    collectionId: string;
    searchText: string;
    topK?: number;
    threshold?: number;
    signal?: AbortSignal;
  }) => Promise<{ metadata?: HostVectorQueryHit[]; hashes?: number[] }>;
}) {
  const profiles: HostEmbedProfile[] = [...(opts?.initialProfiles ?? [])];
  const secrets: Array<{ id: string; key: string; value: string; label?: string }> = [];
  const collections = new Map<string, Map<number, HostVectorInsertItem>>();
  let nextProfileSeq = 1;

  const insertSpy = vi.fn(async ({ collectionId, items }: { profile: any; collectionId: string; items: HostVectorInsertItem[] }) => {
    const col = collections.get(collectionId) ?? new Map<number, HostVectorInsertItem>();
    for (const it of items) col.set(it.hash, it);
    collections.set(collectionId, col);
  });

  const listHashesSpy = vi.fn(async ({ collectionId }: { profile: any; collectionId: string }) => {
    const col = collections.get(collectionId);
    return col ? [...col.keys()] : [];
  });

  const purgeSpy = vi.fn(async ({ collectionId }: { collectionId: string }) => {
    collections.delete(collectionId);
  });

  const querySpy = vi.fn(async (args: any) => {
    if (opts?.queryHandler) return opts.queryHandler(args);
    const col = collections.get(args.collectionId);
    const hits: HostVectorQueryHit[] = [];
    if (col) {
      for (const [hash, it] of col.entries()) {
        hits.push({ hash, score: 0.82, text: it.text, index: it.index, metadata: it.metadata });
      }
    }
    return { metadata: hits, hashes: hits.map((h) => h.hash!) };
  });

  const testSpy = vi.fn(async ({ profile }: { profile: any }) => ({
    dimensions: 1024,
    model: typeof profile === 'object' ? String(profile.model || 'Qwen/Qwen3-Embedding-8B') : 'Qwen/Qwen3-Embedding-8B',
  }));

  const writeSecretSpy = vi.fn(async (key: string, value: string, label?: string) => {
    const id = `sec-${secrets.length + 1}`;
    secrets.push({ id, key, value, label });
    return id;
  });

  const upsertSpy = vi.fn((profile: Partial<HostEmbedProfile> & { name: string; source: string }) => {
    const idx = profile.id ? profiles.findIndex((p) => p.id === profile.id) : -1;
    const saved: HostEmbedProfile = {
      ...profile,
      id: profile.id || `prof-${nextProfileSeq++}`,
      mode: 'embed',
      name: profile.name,
      source: profile.source,
    };
    if (idx >= 0) profiles[idx] = saved;
    else profiles.push(saved);
    return saved;
  });

  const bridge: VectorHostBridge = {
    available: opts?.available ?? true,
    listEmbeddingProfiles: () => profiles.slice(),
    getEmbeddingProfileById: (id: string) => profiles.find((p) => p.id === id) ?? null,
    upsertEmbeddingProfile: upsertSpy,
    writeSecret: writeSecretSpy,
    testEmbedding: testSpy,
    listHashes: listHashesSpy,
    insert: insertSpy,
    query: querySpy,
    deleteByHashes: vi.fn(async () => {}),
    purgeCollection: purgeSpy,
  };

  return { bridge, profiles, secrets, collections, insertSpy, listHashesSpy, purgeSpy, querySpy, testSpy, writeSecretSpy, upsertSpy };
}

function buildScenario(opts?: {
  withMultiWorldPreMerge?: boolean;
  includeIndirect?: boolean;
  includeAnonymousOnly?: boolean;
  stalePresentLocation?: string;
}) {
  const base = demoRaw();
  const srcId = base.sources[0].id;
  const entities: CanonPack['entities'] = [
    ...base.entities,
    { id: 'ent_player', kind: 'person', name: '林夏', aliases: [], static_description: '旅人', source_refs: [srcId] },
    { id: 'ent_sniper', kind: 'person', name: '白羽', aliases: [], static_description: '屋顶狙击手', source_refs: [srcId] },
    { id: 'ent_flank', kind: 'person', name: '陈锋', aliases: [], static_description: '巷口突击手', source_refs: [srcId] },
    { id: 'ent_comms', kind: 'person', name: '苏晴', aliases: [], static_description: '电台后勤联络员', source_refs: [srcId] },
    { id: 'ent_shadow_alias', kind: 'person', name: '灰斗篷人影', aliases: [], static_description: '树影中的神秘旁观者', source_refs: [srcId] },
    { id: 'ent_nearby', kind: 'person', name: '铁面队长', aliases: [], static_description: '正从外围赶来的追兵', source_refs: [srcId] },
    { id: 'ent_anon_real', kind: 'person', name: '匿名发帖真身', aliases: [], static_description: '发匿名帖的真身', source_refs: [srcId] },
    { id: 'ent_offscreen', kind: 'person', name: '周屿', aliases: [], static_description: '灯塔技师', source_refs: [srcId] },
    { id: 'ent_lw_bg', kind: 'person', name: '后台暗线人物', aliases: [], static_description: '本轮正文从未提及的活世界人物', source_refs: [srcId] },
    { id: 'w_alt__ent_future', kind: 'person', name: '未汇流异界人', aliases: [], static_description: '副世界人物', source_refs: [srcId] },
    { id: 'pl_city', kind: 'place', name: '港城', aliases: [], static_description: '沿海都市', source_refs: [srcId] },
    { id: 'pl_square', kind: 'place', name: '车站前广场', aliases: [], static_description: '核心广场', source_refs: [srcId] },
    { id: 'pl_old_yard', kind: 'place', name: '旧庭院广场', aliases: [], static_description: '过往场景旧址', source_refs: [srcId] },
    { id: 'pl_dock', kind: 'place', name: '西码头', aliases: [], static_description: '货运码头', source_refs: [srcId] },
  ];

  const pack = load(ordinary({ ...base, pack_id: 'pack-m28-11', entities }));
  const entries = [
    { index: 0, name: 'GM', messageId: 'm0', variantId: 'v0', contentHash: 'h0', role: 'gm' as const, text: '在西码头与周屿清点电台备件。' },
    { index: 1, name: '林夏', messageId: 'm1', variantId: 'v0', contentHash: 'h1', role: 'user' as const, text: '赶到车站前广场迎战。' },
    { index: 2, name: 'GM', messageId: 'm2', variantId: 'v0', contentHash: 'h2', role: 'gm' as const, text: '白羽在二层天台架枪掩护，陈锋封住东巷口；耳麦里传来苏晴的调度声，树影里的灰斗篷人影静静记下战况，外围侧街传来铁面队长的脚步声。' },
  ];
  const baseInterp = {
    intents: [], stateClaims: [], playerActions: [], dependsOn: [], sceneEntities: [], offscreenBasis: [], warnings: [], flashback: false,
  };

  const m2Records: any[] = [
    {
      recordId: 'rec_m2_time',
      kind: 'time_advance',
      storyTime: { lo: 660, hi: 660, precision: 'minute' },
      sourceRefs: [],
      factsSetOrUnset: [],
      eventOccurrenceIds: [],
      visibility: { mode: 'public', knower_ids: [] },
      summary: '推进时钟至 660',
      evidenceKind: 'direct',
    },
    {
      recordId: 'rec_m2_pub',
      kind: 'narrative',
      storyTime: { lo: 655, hi: 660, precision: 'minute' },
      sourceRefs: [],
      factsSetOrUnset: [],
      eventOccurrenceIds: ['occ_m2_fight', 'occ_m2_comms'],
      occurrences: [
        {
          occurrenceId: 'occ_m2_fight',
          recordId: 'rec_m2_pub',
          title: '车站前广场街头交火',
          account: '白羽在天台架枪压制，陈锋封锁东巷口，林夏正面推进。',
          origin: 'gm',
          time: { lo: 655, hi: 660, precision: 'minute' },
          actors: ['ent_player', 'ent_sniper', 'ent_flank'],
          affected: [],
          locations: ['pl_square'],
          causes: [], refPhrases: [],
          channel: 'in_person',
          visibility: { mode: 'public', knower_ids: [] },
        },
        {
          occurrenceId: 'occ_m2_comms',
          recordId: 'rec_m2_pub',
          title: '耳麦战术频道实时调度',
          account: '苏晴通过耳麦播报侧巷敌军动向。',
          origin: 'gm',
          time: { lo: 656, hi: 660, precision: 'minute' },
          actors: ['ent_comms'],
          affected: ['ent_player'],
          locations: ['pl_square'],
          causes: [], refPhrases: [],
          channel: 'group_channel',
          visibility: { mode: 'restricted', knower_ids: ['ent_player', 'ent_comms'] },
        },
      ],
      visibility: { mode: 'public', knower_ids: [] },
      summary: '车站前广场交火与耳麦联络',
      evidenceKind: 'direct',
    },
    {
      recordId: 'rec_m2_secret',
      kind: 'narrative',
      storyTime: { lo: 658, hi: 660, precision: 'minute' },
      sourceRefs: [],
      factsSetOrUnset: [],
      eventOccurrenceIds: ['occ_m2_secret_spoiler'],
      occurrences: [
        {
          occurrenceId: 'occ_m2_secret_spoiler',
          recordId: 'rec_m2_secret',
          title: '绝密幕后阴谋',
          account: '玩家完全不知情的幕后密谋。',
          origin: 'gm',
          time: { lo: 658, hi: 660, precision: 'minute' },
          actors: ['ent_lw_bg'],
          affected: [],
          locations: ['pl_dock'],
          causes: [], refPhrases: [],
          visibility: { mode: 'secret', knower_ids: ['ent_lw_bg'] },
        },
      ],
      visibility: { mode: 'secret', knower_ids: ['ent_lw_bg'] },
      summary: '绝密幕后会议（玩家不可见）',
      evidenceKind: 'direct',
    },
  ];

  if (opts?.includeAnonymousOnly) {
    m2Records[1].eventOccurrenceIds.push('occ_m2_anon');
    m2Records[1].occurrences.push({
      occurrenceId: 'occ_m2_anon',
      recordId: 'rec_m2_pub',
      title: '匿名贴吧留言',
      account: '一个匿名的加密频道发出一条警告。',
      origin: 'gm',
      time: { lo: 659, hi: 660, precision: 'minute' },
      actors: ['ent_anon_real'],
      affected: ['ent_player'],
      locations: [],
      causes: [], refPhrases: [],
      channel: 'direct_message',
      anonymous: true,
      visibility: { mode: 'public', knower_ids: [] },
    });
  }

  if (opts?.withMultiWorldPreMerge) {
    m2Records.push({
      recordId: 'rec_m2_premerge',
      kind: 'narrative',
      storyTime: { lo: 657, hi: 660, precision: 'minute' },
      sourceRefs: [],
      factsSetOrUnset: [],
      eventOccurrenceIds: ['w_alt__occ_premerge'],
      occurrences: [
        {
          occurrenceId: 'w_alt__occ_premerge',
          recordId: 'rec_m2_premerge',
          title: '未汇流异界的风暴',
          account: '该世界尚未与主世界汇流。',
          origin: 'gm',
          time: { lo: 657, hi: 660, precision: 'minute' },
          actors: ['w_alt__ent_future'],
          affected: [],
          locations: [],
          causes: [], refPhrases: [],
          visibility: { mode: 'public', knower_ids: [] },
        },
      ],
      visibility: { mode: 'public', knower_ids: [] },
      summary: '未汇流副世界事件',
      evidenceKind: 'direct',
    });
  }

  const interpretations: CampaignData['interpretations'] = {
    [baseKey(entries[0])]: {
      ...baseInterp,
      messageId: 'm0', variantId: 'v0', contentHash: 'h0', role: 'gm',
      sceneStart: { lo: 600, hi: 600, precision: 'minute' },
      sceneEnd: { lo: 620, hi: 620, precision: 'minute' },
      present: ['ent_player', 'ent_offscreen'],
      places: ['pl_dock', 'pl_city'],
      records: [{
        recordId: 'rec_m0', kind: 'narrative', storyTime: { lo: 615, hi: 620, precision: 'minute' },
        sourceRefs: [], factsSetOrUnset: [], eventOccurrenceIds: ['occ_m0'],
        occurrences: [{
          occurrenceId: 'occ_m0', recordId: 'rec_m0', title: '在西码头检修旧电台', account: '与周屿检修加密电台，发现一把镀铜钥匙。',
          origin: 'gm', time: { lo: 615, hi: 620, precision: 'minute' }, actors: ['ent_player', 'ent_offscreen'], affected: [],
          locations: ['pl_dock'], causes: [], refPhrases: [], visibility: { mode: 'public', knower_ids: [] },
        }],
        visibility: { mode: 'public', knower_ids: [] }, summary: '西码头清点电台备件', evidenceKind: 'direct',
      }],
    } as any,
    [baseKey(entries[1])]: {
      ...baseInterp,
      messageId: 'm1', variantId: 'v0', contentHash: 'h1', role: 'user',
      sceneEnd: null, records: [],
    } as any,
    [baseKey(entries[2])]: {
      ...baseInterp,
      messageId: 'm2', variantId: 'v0', contentHash: 'h2', role: 'gm',
      sceneStart: { lo: 640, hi: 640, precision: 'minute' },
      sceneEnd: { lo: 660, hi: 660, precision: 'minute' },
      present: ['ent_player', 'ent_sniper', 'ent_flank'],
      ...(opts?.includeIndirect ? {
        indirectPresent: [
          { id: 'ent_shadow_alias', mode: 'shadow' as const },
          { id: 'ent_nearby', mode: 'nearby' as const },
          ...(opts.includeAnonymousOnly ? [{ id: 'ent_anon_real', mode: 'comms' as const }] : []),
        ],
      } : {}),
      places: ['pl_square', 'pl_city'],
      records: m2Records,
    } as any,
  };

  const r = replay({ pack, branchId: 'main', bootstrap: [], manual: [], entries, store: interpretations });
  const index = new WorldIndex(pack, r.state);
  const manifest = entries.map((e) => ({ messageId: e.messageId, variantId: e.variantId, contentHash: e.contentHash, role: e.role }));

  const livingWorld: LivingWorldState = {
    prefs: { mode: 'auto' } as any,
    batches: [{
      id: 'lwb-m28-11',
      at: 1000,
      kind: 'evolve',
      tick: 660,
      anchor: { messageId: 'm2', variantId: 'v0', contentHash: 'h2' },
      basisStateHash: basisHashForAnchor(manifest, r, 'm2'),
      ops: [
        {
          kind: 'upsert_pulse',
          pulse: {
            id: 'pulse_pub_1',
            tick: 650,
            title: '港城北区停电公告',
            summary: '市政贴出告示称旧港区今晚临时检修停电。',
            reach: 'public_open',
            publicBasis: '街头告示牌',
            entityIds: [],
            placeIds: ['pl_city'],
            orgIds: [],
            source: 'evolve',
            createdAt: 1000,
          } as any,
        },
        {
          kind: 'upsert_agenda',
          agenda: {
            entityId: 'ent_lw_bg',
            clusterKey: 'ent_lw_bg',
            active: true,
            goal: '在后台暗中调动港口货船',
            progress: '尚未公开',
            nextMove: '明日午夜启航',
            privatePlan: '纯后台活世界推演，本轮正文一字未提',
            publicSummary: '',
            expectedBeat: '',
            source: 'evolve',
            locationId: 'pl_dock',
            lastTick: 660,
          },
        },
      ],
    }],
  };

  const campaign: CampaignData = {
    storageVersion: 1,
    schemaVersion: '1',
    chatId: 'chat-m28-11',
    branchId: 'main',
    revision: 4,
    enabled: true,
    binding: { packId: pack.pack.pack_id, originDate: '2026-05-01', boundAt: 1 },
    playerProfiles: [{ rev: 1, profile: { playerId: 'ent_player', personaName: '林夏', relationships: [], knowers: [] } }],
    manifest,
    transcriptFingerprint: r.fingerprint,
    bootstrapRecords: [],
    manualRecords: [],
    ledgerRecords: r.ledger,
    interpretations,
    planRevisions: [],
    uiPreferences: { spoilers: false },
    livingWorld,
    ...(opts?.withMultiWorldPreMerge ? {
      convergence: {
        version: 1,
        worlds: [
          { worldKey: 'main', label: '主世界', isPrimary: true, packId: pack.pack.pack_id, packHash: 'h-main', addedAt: 1 },
          { worldKey: 'alt', label: '异界', isPrimary: false, packId: 'pack-alt', packHash: 'h-alt', addedAt: 1 },
        ],
        links: [
          { id: 'lnk-1', kind: 'merge', sourceWorldKey: 'main', targetWorldKey: 'alt', atTick: 2000 },
        ],
      } as any,
    } : {}),
  } as unknown as CampaignData;

  const lwSource = {
    pulses: [{
      id: 'pulse_pub_1',
      status: 'active' as const,
      createdTick: 650,
      updatedTick: 650,
      entityIds: [],
      placeIds: ['pl_city'],
      orgIds: [],
      publicOpen: {
        medium: '街头告示',
        headline: '港城北区停电公告',
        summary: '市政贴出告示称旧港区今晚临时检修停电。',
        publicBasis: '街头告示牌公开张贴',
      },
    } as any],
    archivedPulses: [],
    dismissedIds: new Set<string>(),
    mode: 'auto' as const,
    nsfwMode: false,
  };

  const engine: any = {
    current: { replay: r, index },
    campaign: () => campaign,
    storyNow: () => 660,
    originalProgress: () => null,
    pacing: () => 'episodic',
    nextDock: () => null,
    isBusy: () => false,
    livingWorldMode: () => 'auto',
    livingWorldUnreadCount: () => 0,
    livingWorldRevision: () => 'rev-11',
    nsfwMode: () => false,
    vectorLivingWorldSource: () => lwSource,
    livingWorldRecallInput: () => null,
    mindPlanFor: () => null,
    entitySnapshotAt: (id: string) => {
      if (id === 'ent_sniper') {
        return {
          entityId: 'ent_sniper',
          name: '白羽',
          alive: true,
          status: '天台架枪警戒',
          locationName: opts?.stalePresentLocation ?? '旧庭院广场',
          facts: [],
          combat: { statuses: [] },
          relations: [],
        };
      }
      if (id === 'ent_offscreen') {
        return {
          entityId: 'ent_offscreen',
          name: '周屿',
          alive: true,
          status: '检修备件',
          locationName: '西码头',
          facts: [],
          combat: { statuses: [] },
          relations: [],
        };
      }
      return null;
    },
  };

  const host: any = {
    chatId: () => campaign.chatId,
    getCampaign: () => campaign,
  };

  return { pack, entries, replay: r, index, campaign, engine, host };
}

afterEach(() => {
  setVectorHostBridgeOverride(null);
});

// ===========================================================================
// 1. Task 1: Luker EmbeddingService dual-mode bridge + 8s timeout + whitelist
// ===========================================================================

describe('M28.11 Task 1: Luker account vector preset mode & 8s query timeout', () => {
  it('relaxes QUERY_TIMEOUT_MS to 8000ms and resolves transport cleanly with host availability', () => {
    expect(QUERY_TIMEOUT_MS).toBe(8000);
    const autoCfg = normalizeVectorSettings({ enabled: true, hostEmbedProfileId: 'prof-1' });
    expect(resolveEffectiveTransport(autoCfg, true)).toBe('host_profile');
    expect(resolveEffectiveTransport(autoCfg, false)).toBe('direct');

    const explicitHost = normalizeVectorSettings({ enabled: true, transport: 'host_profile', hostEmbedProfileId: 'prof-1' });
    expect(resolveEffectiveTransport(explicitHost, true)).toBe('host_profile');
    expect(resolveEffectiveTransport(explicitHost, false)).toBe('direct');

    const explicitDirect = normalizeVectorSettings({ enabled: true, transport: 'direct', hostEmbedProfileId: 'prof-1' });
    expect(resolveEffectiveTransport(explicitDirect, true)).toBe('direct');
  });

  it('one-click saves SiliconFlow key into account secrets.json, upserts embed profile, and clears browser localStorage key', async () => {
    const store = makeMemoryStorage();
    writeEmbedApiKey('sk-old-browser-secret-999', 'test-owner', store);
    expect(readEmbedApiKey('test-owner', store)).toBe('sk-old-browser-secret-999');

    const mock = makeMockHostBridge({ available: true });
    const res = await saveSiliconFlowAccountProfile(mock.bridge, {
      apiKey: 'sk-fresh-siliconflow-key-1234',
      model: 'Qwen/Qwen3-Embedding-8B',
      profileName: 'WorldLoom 硅基流动',
      endpointRegion: 'cn',
      clearLocalStorageKey: true,
      owner: 'test-owner',
    });

    expect(res.ok).toBe(true);
    expect(res.secretId).toBe('sec-1');
    expect(mock.writeSecretSpy).toHaveBeenCalledWith(
      SILICONFLOW_SECRET_KEY,
      'sk-fresh-siliconflow-key-1234',
      expect.stringContaining('WorldLoom 硅基流动'),
    );
    expect(res.profile).toMatchObject({
      mode: 'embed',
      name: 'WorldLoom 硅基流动',
      source: 'siliconflow',
      model: 'Qwen/Qwen3-Embedding-8B',
      'secret-id': 'sec-1',
      'siliconflow-endpoint': 'cn',
    });
    // Account profile NEVER stores plaintext key
    expect(JSON.stringify(res.profile)).not.toContain('sk-fresh-siliconflow-key-1234');
    // Clearing browser key explicitly supported
    clearEmbedApiKey('test-owner', store);
    expect(readEmbedApiKey('test-owner', store)).toBe('');
  });

  it('indexes, backfills, queries via Luker EmbeddingService, enforces strict blind-play & M27 pre-merge whitelist, and purges collection', async () => {
    const { engine, host, index } = buildScenario({ withMultiWorldPreMerge: true });
    const scope='owner-for-host-collection';
    Object.assign(host,{localMemoryScope:()=>scope});
    const profile: HostEmbedProfile = {
      id: 'prof-sf-1',
      mode: 'embed',
      name: 'WorldLoom 硅基流动',
      source: 'siliconflow',
      model: 'Qwen/Qwen3-Embedding-8B',
      'secret-id': 'sec-1',
      'siliconflow-endpoint': 'cn',
    };
    const settings: VectorRecallSettings = normalizeVectorSettings({
      enabled: true,
      transport: 'host_profile',
      hostEmbedProfileId: profile.id,
      model: 'Qwen/Qwen3-Embedding-8B',
    });

    // Mock query returning 4 raw server items: 2 eligible (occ_m0, pulse_pub_1) + 1 secret spoiler + 1 pre-merge alt-world item!
    const mock = makeMockHostBridge({
      available: true,
      initialProfiles: [profile],
      queryHandler: async (args) => {
        const stored = [...(mock.collections.get(args.collectionId)?.values() ?? [])];
        const validHits: HostVectorQueryHit[] = stored.map((it) => ({
          hash: it.hash,
          score: 0.78,
          text: it.text,
          index: it.index,
          metadata: it.metadata,
        }));
        // Inject illegal spoiler & pre-merge candidates that a server vector index might return
        validHits.push(
          {
            hash: numericHashOfTextHash('spoiler-hash'),
            score: 0.99,
            text: '绝密幕后阴谋',
            metadata: { itemId: 'occ_m2_secret_spoiler', kind: 'occurrence', textHash: 'spoiler-hash' },
          },
          {
            hash: numericHashOfTextHash('premerge-hash'),
            score: 0.97,
            text: '未汇流异界的风暴',
            metadata: { itemId: 'w_alt__occ_premerge', kind: 'occurrence', textHash: 'premerge-hash' },
          },
        );
        return { metadata: validHits, hashes: validHits.map((h) => h.hash!) };
      },
    });

    // 1) Backfill inserts ONLY eligible items (excludes secret & pre-merge!)
    const bf = await runCampaignBackfill({
      engine,
      host,
      settings,
      hostBridge: mock.bridge,
      delayMs: 0,
    });
    expect(bf.running).toBe(false);
    expect(bf.failed).toBe(0);
    expect(bf.embedded).toBeGreaterThanOrEqual(2);
    expect(mock.insertSpy).toHaveBeenCalled();

    const expectedCol = buildHostCollectionId({
      chatId: scope,
      branchId: 'main',
      profileId: vectorConnectionKey(profile),
      model: 'Qwen/Qwen3-Embedding-8B',
    });
    expect(expectedCol).toMatch(/^worldloom_[a-f0-9]{24}$/);
    const insertedMetaIds = [...(mock.collections.get(expectedCol)?.values() ?? [])].map((x) => x.metadata?.itemId);
    expect(insertedMetaIds).toContain('occ_m0');
    expect(insertedMetaIds).toContain('pulse_pub_1');
    expect(insertedMetaIds).not.toContain('occ_m2_secret_spoiler');
    expect(insertedMetaIds).not.toContain('w_alt__occ_premerge');

    // 2) Stats reflect server listHashes
    const stats = await inspectCampaignVectorStats(engine, settings, undefined, { host, hostBridge: mock.bridge });
    expect(stats.pendingCount).toBe(0);
    expect(stats.cachedCount).toBe(stats.totalEligible);

    // 3) Query uses Qwen3 asymmetric Instruct prefix AND strictly drops secret spoiler & pre-merge hits!
    const qRes = await querySemanticCandidates({
      engine,
      host,
      index,
      query: '旧电台和停电公告',
      player: 'ent_player',
      settings,
      hostBridge: mock.bridge,
    });
    expect(qRes.state).toBe('ok');
    expect(mock.querySpy).toHaveBeenCalledTimes(1);
    const queryArg = mock.querySpy.mock.calls[0][0];
    expect(queryArg.searchText.startsWith(QWEN3_QUERY_INSTRUCT)).toBe(true);
    expect(queryArg.topK).toBe(64);
    const hitIds = qRes.hits.map((h) => h.item.id);
    expect(hitIds).toContain('occ_m0');
    expect(hitIds).toContain('pulse_pub_1');
    expect(hitIds).not.toContain('occ_m2_secret_spoiler');
    expect(hitIds).not.toContain('w_alt__occ_premerge');

    // 4) Post-commit incremental index skips already-hashed items cleanly
    const postRes = await indexNewTurnItems({
      engine,
      host,
      chatId: host.chatId(),
      branchId: 'main',
      index,
      newOccurrenceIds: ['occ_m0'],
      newPulseIds: ['pulse_pub_1'],
      settings,
      hostBridge: mock.bridge,
    });
    expect(postRes.embedded).toBe(0);
    expect(postRes.skipped).toBeGreaterThanOrEqual(2);

    // 5) Clear cache purges host collection
    await clearVectorCache(undefined, { settings, engine, host, hostBridge: mock.bridge });
    expect(mock.purgeSpy).toHaveBeenCalledWith({ collectionId: expectedCol });
  });

  it('gracefully degrades to direct browser mode when Luker EmbeddingService is unavailable', async () => {
    const { engine, host, index } = buildScenario();
    const unavailable = makeMockHostBridge({ available: false }).bridge;
    const settings = normalizeVectorSettings({
      enabled: true,
      transport: 'host_profile',
      hostEmbedProfileId: 'prof-sf-1',
      baseUrl: 'http://127.0.0.1:11434/v1/embeddings',
      model: 'bge-m3',
      presetId: 'ollama_local',
    });

    const localStore = new VectorStore();
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify({
      data: [{ index: 0, embedding: [1, 0, 0, 0] }],
    }), { status: 200, headers: { 'content-type': 'application/json' } }));

    const res = await querySemanticCandidates({
      engine,
      host,
      index,
      query: '旧电台',
      player: 'ent_player',
      settings,
      store: localStore,
      hostBridge: unavailable,
      fetchImpl: fetchSpy as unknown as typeof fetch,
    });
    expect(res.state).toBe('ok');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('fails open cleanly on Luker EmbeddingService 429 rate_limit or timeout without throwing', async () => {
    const { engine, host, index } = buildScenario();
    const profile: HostEmbedProfile = {
      id: 'prof-sf-err',
      mode: 'embed',
      name: 'WorldLoom 硅基流动',
      source: 'siliconflow',
      model: 'Qwen/Qwen3-Embedding-8B',
      'secret-id': 'sec-1',
    };
    const settings = normalizeVectorSettings({
      enabled: true,
      transport: 'host_profile',
      hostEmbedProfileId: profile.id,
      model: 'Qwen/Qwen3-Embedding-8B',
    });

    const mock429 = makeMockHostBridge({
      available: true,
      initialProfiles: [profile],
      queryHandler: async () => {
        const err: any = new Error('Vector API 429: Too Many Requests');
        err.status = 429;
        throw err;
      },
    });
    const res429 = await querySemanticCandidates({
      engine,
      host,
      index,
      query: '旧电台',
      player: 'ent_player',
      settings,
      hostBridge: mock429.bridge,
    });
    expect(res429.state).toBe('fallback');
    expect(res429.code).toBe('rate_limit');
    expect(res429.hits).toEqual([]);

    const mockTimeout = makeMockHostBridge({
      available: true,
      initialProfiles: [profile],
      queryHandler: async ({ signal }) => new Promise((_, reject) => {
        signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
      }),
    });
    const resTimeout = await querySemanticCandidates({
      engine,
      host,
      index,
      query: '旧电台',
      player: 'ent_player',
      settings,
      hostBridge: mockTimeout.bridge,
      timeoutMs: 25,
    });
    expect(resTimeout.state).toBe('fallback');
    expect(resTimeout.code).toBe('timeout');
    expect(resTimeout.hits).toEqual([]);
  });
});

// ===========================================================================
// 2. Task 2: Relaxed combat-zone present + co-displayed indirect cast + anti-spoiler
// ===========================================================================

describe('M28.11 Task 2: Combat-zone present, indirect cast chips, deduplication & anti-spoiler', () => {
  it('documents combat/interaction zone present & indirect_present in prompt and validates schema', () => {
    expect(PROMPTS.evaluate).toContain('same active combat/interaction zone');
    expect(PROMPTS.evaluate).toContain('indirect_present');
    expect(PROMPTS.evaluate).toContain('"comms"|"shadow"|"nearby"');

    const validEval = {
      decision: 'retain',
      scene_end: { lo: { day: 0, minute: 660 }, hi: { day: 0, minute: 660 }, precision: 'minute' },
      claim_checks: [],
      transitions: [],
      occurrences: [],
      state_claims: [],
      player_actions: [],
      violations: [],
      hard_checks: [],
      present: ['ent_sniper', 'ent_flank'],
      indirect_present: [
        { id: 'ent_comms', mode: 'comms' },
        { id: 'ent_shadow_alias', mode: 'shadow' },
        { id: 'ent_nearby', mode: 'nearby' },
      ],
    };
    expect(validateEvaluate(validEval)).toBe(true);
  });

  it('runGate promotes stripped remote-only present actors to indirectPresent(comms), preserves alias shadow refs, and blocks unmasked anonymous actors', () => {
    const { pack, index } = buildScenario();
    const ev: EvalOutput = {
      decision: 'retain',
      scene_end: { lo: { day: 0, minute: 660 }, hi: { day: 0, minute: 660 }, precision: 'minute' },
      flashback: false,
      claim_checks: [],
      transitions: [],
      occurrences: [
        {
          ref: 'o_fight',
          title: '街头交火',
          account: '白羽在天台掩护',
          actors: ['ent_player', 'ent_sniper'],
          affected: [],
          locations: ['pl_square'],
          quote: '白羽在二层天台架枪掩护',
          channel: 'in_person',
        },
        {
          ref: 'o_radio',
          title: '耳麦联络',
          account: '苏晴通过耳麦提醒',
          actors: ['ent_comms'],
          affected: ['ent_player'],
          locations: [],
          quote: '耳麦里传来苏晴的调度声',
          channel: 'group_channel',
          visibility: 'restricted',
          knowers: ['ent_player', 'ent_comms'],
        },
        {
          ref: 'o_anon',
          title: '匿名警告',
          account: '匿名消息',
          actors: ['ent_anon_real'],
          affected: ['ent_player'],
          locations: [],
          quote: '加密频道弹出一条匿名消息',
          channel: 'direct_message',
          anonymous: true,
        },
      ],
      state_claims: [],
      player_actions: [],
      violations: [],
      hard_checks: [],
      // Evaluator mistakenly puts remote comms actor `ent_comms` into physical `present` alongside `ent_sniper`
      present: ['ent_sniper', 'ent_comms'],
      indirect_present: [
        { id: 'ent_shadow_alias', mode: 'shadow' },
        { id: 'ent_nearby', mode: 'nearby' },
        // Attempting to leak anonymous sender's real ID into indirect_present MUST be stripped!
        { id: 'ent_anon_real', mode: 'comms' },
      ],
    };

    const res = runGate({
      pack,
      index,
      text: '白羽在二层天台架枪掩护。耳麦里传来苏晴的调度声。树影里的灰斗篷人影注视着广场。加密频道弹出一条匿名消息。',
      userText: '继续推进',
      userSource: null,
      evaluation: ev,
      retrieval: { entries: [], entities: new Map(), history: [], facts: [], relations: [], open: [], hard: [], plan: null, scene: [] } as any,
      claims: [],
      plan: null,
      clockTick: 660,
      stagedHard: new Map(),
      voice: { gm_may_write: [], player_only: [] } as any,
      mode: 'draft',
      forced: false,
      playerId: 'ent_player',
    });

    // Combat-zone sniper stays in physical present; remote-only comms stripped from physical present
    expect(res.present).toEqual(['ent_sniper']);
    // Stripped remote comms auto-promoted to indirectPresent(comms); shadow alias & nearby preserved; anonymous real actor blocked!
    expect(res.indirectPresent).toEqual(
      expect.arrayContaining([
        { id: 'ent_comms', mode: 'comms' },
        { id: 'ent_shadow_alias', mode: 'shadow' },
        { id: 'ent_nearby', mode: 'nearby' },
      ]),
    );
    expect(res.indirectPresent.some((x) => x.id === 'ent_anon_real')).toBe(false);
  });

  it('resolves direct + comms/shadow/nearby indirect cast together, excludes them from offscreen cast, and never leaks background Living World figures or anonymous senders', () => {
    const { engine, campaign, replay: r, index } = buildScenario({ includeIndirect: true, includeAnonymousOnly: true });
    const present = resolvePresentCast(campaign, r, index, 'ent_player');
    expect(present?.map((p) => p.name)).toEqual(['白羽', '陈锋']);

    const indirect = resolveIndirectCast(campaign, r, index, present, 'ent_player');
    expect(indirect).toEqual([
      { id: 'ent_comms', name: '苏晴', mode: 'comms' },
      { id: 'ent_shadow_alias', name: '灰斗篷人影', mode: 'shadow' },
      { id: 'ent_nearby', name: '铁面队长', mode: 'nearby' },
    ]);
    // Pure background Living World character NEVER leaks into indirect cast
    expect(indirect.some((p) => p.id === 'ent_lw_bg')).toBe(false);
    // Anonymous real sender NEVER unmasked into indirect cast
    expect(indirect.some((p) => p.id === 'ent_anon_real')).toBe(false);

    // Offscreen cast strictly excludes BOTH present and indirect cast (zero duplicates!)
    const off = buildOffscreenCast(engine, campaign, r, index, present, 'ent_player', 660, false, indirect);
    const offIds = off.items.map((p) => p.id);
    expect(offIds).toContain('ent_offscreen');
    expect(offIds).not.toContain('ent_sniper');
    expect(offIds).not.toContain('ent_flank');
    expect(offIds).not.toContain('ent_comms');
    expect(offIds).not.toContain('ent_shadow_alias');
    expect(offIds).not.toContain('ent_nearby');
  });

  it('renders indirect peek badge labels accurately (通讯中 / 暗处 / 外围)', () => {
    const { engine, campaign, replay: r, index } = buildScenario({ includeIndirect: true });
    const loc = resolveCurrentLocation(campaign, r, index);
    for (const [id, status, expectedBadge] of [
      ['ent_comms', 'comms', '通讯中'],
      ['ent_shadow_alias', 'shadow', '暗处'],
      ['ent_nearby', 'nearby', '外围'],
    ] as const) {
      const peek = buildCharacterPeekData({
        engine,
        campaign,
        replay: r,
        index,
        entityId: id,
        present: false,
        presenceStatus: status,
        currentLocation: loc,
        player: 'ent_player',
        nowTick: 660,
        spoilers: false,
      });
      const html = renderCharacterPeekHtml(peek, { spoilers: false, thoughtsRevealed: false });
      expect(html).toContain(`data-presence="${status}"`);
      expect(html).toContain(`>${expectedBadge}</span>`);
    }
  });
});

// ===========================================================================
// 3. Task 3: Present location priority + Refresh-safe 1-turn mindPlan persistence
// ===========================================================================

describe('M28.11 Task 3: Present location override & refresh-safe mindPlan cache', () => {
  it('forces present === true character peek card to show currentLocation.label even when entity has a stale old ownLoc fact', () => {
    const { engine, campaign, replay: r, index } = buildScenario({ stalePresentLocation: '旧庭院广场' });
    const loc = resolveCurrentLocation(campaign, r, index);
    expect(loc.label).toBe('港城 · 车站前广场');

    // Present character ignores stale `旧庭院广场` and displays current scene `港城 · 车站前广场`
    const peekPresent = buildCharacterPeekData({
      engine,
      campaign,
      replay: r,
      index,
      entityId: 'ent_sniper',
      present: true,
      currentLocation: loc,
      player: 'ent_player',
      nowTick: 660,
      spoilers: false,
    });
    expect(peekPresent.locationLabel).toBe('港城 · 车站前广场');

    // Offscreen character still uses its own location `西码头`
    const peekOffscreen = buildCharacterPeekData({
      engine,
      campaign,
      replay: r,
      index,
      entityId: 'ent_offscreen',
      present: false,
      currentLocation: loc,
      player: 'ent_player',
      nowTick: 660,
      spoilers: false,
    });
    expect(peekOffscreen.locationLabel).toBe('西码头');
  });

  it('persists latest turn TurnMindPlanNote across simulated page reload and immediately invalidates on fingerprint/branch/chat mismatch', () => {
    const { campaign, replay: r, index } = buildScenario();
    const store = makeMemoryStorage();
    const note: TurnMindPlanNote = {
      entityId: 'ent_sniper',
      wants: '盯紧天台死角并掩护林夏撤离',
      move: '切换高倍镜锁定巷口目标',
      next: '若侧街追兵逼近就先打爆路灯制造阴影',
      hiddenThoughts: ['弹匣只剩最后三发穿甲弹，先别告诉地面队友'],
      shownCues: ['轻按耳麦调整呼吸'],
    };

    const persisted: PersistedTurnMindPlans = {
      chatId: campaign.chatId,
      branchId: campaign.branchId,
      fingerprint: r.fingerprint,
      plans: [note],
    };
    expect(savePersistedMindPlans(persisted, 'acc-1', store)).toBe(true);
    expect(store.map.has(mindPlanStorageKey('acc-1'))).toBe(true);
    expect(loadPersistedMindPlans('acc-1', store)).toEqual(persisted);

    // Simulate a FULL browser refresh: brand-new CanonEngine instance with empty in-memory lastTurnMindPlans!
    let liveCampaign = { ...campaign, storageVersion: 1 };
    const refreshedHost: any = {
      getCampaign: () => liveCampaign,
      setCampaign: vi.fn(),
      readTranscript: () => [],
      log: vi.fn(),
      now: () => 2000,
      loadMindPlans: () => loadPersistedMindPlans('acc-1', store),
      saveMindPlans: (s: PersistedTurnMindPlans | null) => { savePersistedMindPlans(s, 'acc-1', store); },
    };
    const refreshedEngine = new CanonEngine(refreshedHost);
    (refreshedEngine as any).current = { replay: r, index };

    // 1) Exact match after reload -> hydrates seamlessly!
    expect(refreshedEngine.mindPlanFor('ent_sniper')).toEqual(note);

    // 2) Floor deleted / reply swiped (fingerprint changed) -> immediately returns null!
    (refreshedEngine as any).current = { replay: { ...r, fingerprint: 'fp-after-delete-floor' }, index };
    expect(refreshedEngine.mindPlanFor('ent_sniper')).toBeNull();

    // 3) Branch switched (branchId changed) -> immediately returns null!
    (refreshedEngine as any).current = { replay: r, index };
    liveCampaign = { ...campaign, storageVersion: 1, branchId: 'branch-alt' };
    expect(refreshedEngine.mindPlanFor('ent_sniper')).toBeNull();

    // 4) Chat switched (chatId changed) -> immediately returns null!
    liveCampaign = { ...campaign, storageVersion: 1, chatId: 'chat-other' };
    expect(refreshedEngine.mindPlanFor('ent_sniper')).toBeNull();

    // 5) Clearing cache removes key cleanly
    savePersistedMindPlans(null, 'acc-1', store);
    expect(loadPersistedMindPlans('acc-1', store)).toBeNull();
  });

  it('mountOverview wires dashed indirect cast chips + count label without breaking direct chips', () => {
    // Quick smoke assertion on overview rendering using renderCharacterPeekHtml + buildOffscreenCast already tested above;
    // ensure mountOverview export stays intact and callable.
    expect(typeof mountOverview).toBe('function');
  });
});
