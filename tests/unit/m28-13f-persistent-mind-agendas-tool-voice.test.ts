import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AGENDA_ACTIVE_MAX,
  AGENDA_RETAINED_MAX,
  CanonEngine,
  WorldIndex,
  buildStoryInnerVoiceInstruction,
  extractStoryInnerVoices,
  reduceLivingWorld,
  type LivingWorldState,
  type MonitorResult,
  type MonitorSink,
  type MonitorStart,
  type PersistedTurnMindPlans,
} from '../../src/core';
import { emptyState } from '../../src/core/domain/reducer';
import { loadPinnedPack } from '../../src/core/domain/pack';
import { isGenericOrAnonymousPerson } from '../../src/core/runtime/person-filter';
import {
  selectActiveAcquaintances,
  selectDormantCatchupTargets,
} from '../../src/core/runtime/living-world';
import { label as monitorLabel } from '../../src/hosts/sillytavern/monitor-model';
import { buildCharacterPeekData, type OverviewLocation } from '../../src/hosts/sillytavern/overview-cast';
import { renderCharacterPeekHtml } from '../../src/hosts/sillytavern/overview';
import { collectRawDraftVoiceCandidates } from '../../src/hosts/sillytavern/protocol-unpack';
import { StModel } from '../../src/hosts/sillytavern/st';
import { at, makeEngine, tick } from './fake';
import { demoRaw, ordinary } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */

const EMPTY_LOC: OverviewLocation = { located: false, label: '暂未定位', query: '', placeIds: [] };

function makeMonitorRecorder() {
  const steps: Array<{ key: string; state: MonitorResult | 'pending'; detail?: string }> = [];
  const monitor = (_s: MonitorStart): MonitorSink => ({
    begin: (key: string) => {
      const rec: { key: string; state: MonitorResult | 'pending'; detail?: string } = { key, state: 'pending' };
      steps.push(rec);
      return (result: MonitorResult, detail?: string) => {
        rec.state = result;
        rec.detail = detail;
      };
    },
    finish: () => {},
  });
  return { steps, monitor };
}

describe('M28.13f Enhancement 1: Persistent Interpretation.mindPlans, multi-turn retention, rollback & earlier-record badge', () => {
  it('persists mindPlans into chat archive, retains earlier characters across silent/other turns without wiping localStorage, survives reload, and rolls back cleanly on floor deletion', async () => {
    const raw = demoRaw();
    const srcId = raw.sources[0].id;
    raw.entities.push({
      id: 'npc_lin',
      kind: 'person',
      name: '林岚',
      aliases: [],
      static_description: '冷静果断的港口调查员',
      source_refs: [srcId],
    });
    ordinary(raw);

    const x = makeEngine({ mindSource: 'story', mindReuseNative: true });
    const saveMindCalls: Array<PersistedTurnMindPlans | null> = [];
    (x.host as any).saveMindPlans = (snap: PersistedTurnMindPlans | null) => {
      saveMindCalls.push(snap);
    };
    (x.host as any).loadMindPlans = () => null;

    await x.engine.bind(JSON.stringify(raw), { startTick: tick(0, 10, 0), mode: 'new' });
    await x.engine.reconcile('init', { allowModel: true });

    // Turn 1 (10:15): Mira speaks with <ce_inner_voice>
    x.model.on('evaluate', null, {
      present: ['mira'],
      scene_entities: ['harbor', 'mira'],
      scene_end: at(0, 10, 15),
    }, true);
    const miraVoice1 = '他嘴上说只是顺路，其实手一直在摸衣兜里的钥匙……先稳住他。';
    x.host.addUser('Mira，货船名单你看过吗？');
    x.model.draft([
      'Mira垂下眼帘把账本合上，指节轻轻敲了敲桌面。[T1]',
      '<ce_inner_voice>',
      JSON.stringify({
        voices: [
          { name: 'Mira', inner_voice: miraVoice1, wants: '藏住名单缺页', move: '岔开话题先探口风' },
        ],
      }),
      '</ce_inner_voice>',
    ].join('\n'));
    expect(await x.engine.runOperation('normal'), x.engine.status.message).toBe(true);

    // Verify persisted directly on Turn 1 Interpretation (without transient runtime-only flags on disk)
    const c1 = x.host.getCampaign()!;
    const turn1Gm = x.host.chat[x.host.chat.length - 1];
    const turn1Interp = Object.values(c1.interpretations).flat().find((it) => it.messageId === turn1Gm.mid);
    expect(turn1Interp?.mindPlans).toBeDefined();
    expect(turn1Interp!.mindPlans!).toHaveLength(1);
    expect(turn1Interp!.mindPlans![0].entityId).toBe('mira');
    expect(turn1Interp!.mindPlans![0].innerVoice).toBe(miraVoice1);
    expect(turn1Interp!.mindPlans![0].recordedTick).toBe(615);
    expect(turn1Interp!.mindPlans![0].recordedMessageId).toBeUndefined();
    expect(turn1Interp!.mindPlans![0].isCurrentTurn).toBeUndefined();

    // Live lookup: Turn 1 Mira is marked isCurrentTurn: true
    const miraAtTurn1 = x.engine.mindPlanFor('mira');
    expect(miraAtTurn1?.innerVoice).toBe(miraVoice1);
    expect(miraAtTurn1?.isCurrentTurn).toBe(true);
    expect(miraAtTurn1?.recordedTick).toBe(615);
    expect(miraAtTurn1?.recordedMessageId).toBe(turn1Gm.mid);

    // Turn 2 (10:45): Solo / silent turn with NO <ce_inner_voice> (Mira absent, only Lin appears silently)
    x.model.on('evaluate', null, {
      present: ['npc_lin'],
      scene_entities: ['harbor', 'npc_lin'],
      scene_end: at(0, 10, 45),
    }, true);
    x.host.addUser('我独自走向灯塔，林岚远远挥了挥手。');
    x.model.draft('海风吹起灯塔下的旗帜，林岚站在石阶上方远远冲你点了点头，没有走近。[T2]');
    expect(await x.engine.runOperation('normal'), x.engine.status.message).toBe(true);

    // CRITICAL: saveMindPlans(null) MUST NEVER have been called to wipe earlier characters
    expect(saveMindCalls.some((c) => c === null)).toBe(false);

    // Mira's Turn 1 voice MUST STILL be retained, now tagged isCurrentTurn: false + recordedTick: 615
    const miraAtTurn2 = x.engine.mindPlanFor('mira');
    expect(miraAtTurn2?.innerVoice).toBe(miraVoice1);
    expect(miraAtTurn2?.isCurrentTurn).toBe(false);
    expect(miraAtTurn2?.recordedTick).toBe(615);

    // Turn 3 (11:20): Lin gets her own <ce_inner_voice>; Mira still retained from Turn 1
    x.model.on('evaluate', null, {
      present: ['npc_lin'],
      scene_entities: ['harbor', 'npc_lin'],
      scene_end: at(0, 11, 20),
    }, true);
    const linVoice3 = '今晚的潮位不对劲，得尽快把封港令送去码头。';
    x.host.addUser('林岚，灯塔那边有新情况吗？');
    x.model.draft([
      '林岚收起望远镜，顺手把风衣领口扣紧。[T3]',
      '<ce_inner_voice>',
      JSON.stringify({
        voices: [{ name: '林岚', inner_voice: linVoice3, wants: '核实潮位异常', move: '先压低声量试探' }],
      }),
      '</ce_inner_voice>',
    ].join('\n'));
    expect(await x.engine.runOperation('normal'), x.engine.status.message).toBe(true);

    expect(x.engine.mindPlanFor('npc_lin')?.innerVoice).toBe(linVoice3);
    expect(x.engine.mindPlanFor('npc_lin')?.isCurrentTurn).toBe(true);
    expect(x.engine.mindPlanFor('npc_lin')?.recordedTick).toBe(680);
    expect(x.engine.mindPlanFor('mira')?.innerVoice).toBe(miraVoice1);
    expect(x.engine.mindPlanFor('mira')?.isCurrentTurn).toBe(false);
    expect(x.engine.mindPlanFor('mira')?.recordedTick).toBe(615);

    // Full browser refresh simulation: brand-new CanonEngine with ZERO localStorage cache!
    x.host.reload();
    const freshEngine = new CanonEngine(x.host, { mindSource: 'story' });
    await freshEngine.reconcile('init', { allowModel: true });
    const reloadedMira = freshEngine.mindPlanFor('mira');
    const reloadedLin = freshEngine.mindPlanFor('npc_lin');
    expect(reloadedMira?.innerVoice).toBe(miraVoice1);
    expect(reloadedMira?.isCurrentTurn).toBe(false);
    expect(reloadedMira?.recordedTick).toBe(615);
    expect(reloadedLin?.innerVoice).toBe(linVoice3);
    expect(reloadedLin?.isCurrentTurn).toBe(true);
    expect(reloadedLin?.recordedTick).toBe(680);

    // Overview peek HTML shows "早前记录 · ..." ONLY for earlier turns, and "暂无记录的心里话" when empty
    const cur = freshEngine.current!;
    const miraPeek = buildCharacterPeekData({
      engine: freshEngine,
      campaign: x.host.getCampaign()!,
      replay: cur.replay,
      index: cur.index,
      entityId: 'mira',
      present: false,
      currentLocation: EMPTY_LOC,
      player: cur.index.playerId ?? null,
      nowTick: 680,
      spoilers: false,
    });
    const miraHtml = renderCharacterPeekHtml(miraPeek, {
      spoilers: false,
      thoughtsRevealed: true,
      originDate: x.host.getCampaign()!.binding.originDate ?? null,
    });
    expect(miraHtml).toContain('data-peek-thoughts-time');
    expect(miraHtml).toContain('早前记录 · ');
    expect(miraHtml).toContain(miraVoice1);

    const linPeek = buildCharacterPeekData({
      engine: freshEngine,
      campaign: x.host.getCampaign()!,
      replay: cur.replay,
      index: cur.index,
      entityId: 'npc_lin',
      present: true,
      currentLocation: EMPTY_LOC,
      player: cur.index.playerId ?? null,
      nowTick: 680,
      spoilers: false,
    });
    const linHtml = renderCharacterPeekHtml(linPeek, {
      spoilers: false,
      thoughtsRevealed: true,
      originDate: x.host.getCampaign()!.binding.originDate ?? null,
    });
    expect(linHtml).not.toContain('早前记录 · ');
    expect(linHtml).toContain(linVoice3);

    const emptyPeek = buildCharacterPeekData({
      engine: { entitySnapshotAt: () => null, mindPlanFor: () => null },
      campaign: x.host.getCampaign()!,
      replay: cur.replay,
      index: cur.index,
      entityId: 'mira',
      present: false,
      currentLocation: EMPTY_LOC,
      player: cur.index.playerId ?? null,
      nowTick: 680,
      spoilers: false,
    });
    const emptyHtml = renderCharacterPeekHtml(emptyPeek, { spoilers: false, thoughtsRevealed: false });
    expect(emptyHtml).toContain('暂无记录的心里话');
    expect(emptyHtml).not.toContain('本轮暂无记录的心里话');

    // Rollback test: delete Turn 3 (and its user prompt) + Turn 2 (and its user prompt) -> revert cleanly to Turn 1!
    x.host.remove(x.host.chat.length - 1); // GM T3
    x.host.remove(x.host.chat.length - 1); // User T3
    x.host.remove(x.host.chat.length - 1); // GM T2
    x.host.remove(x.host.chat.length - 1); // User T2
    await freshEngine.reconcile('init', { allowModel: true });

    expect(freshEngine.mindPlanFor('npc_lin')).toBeNull();
    const rolledBackMira = freshEngine.mindPlanFor('mira');
    expect(rolledBackMira?.innerVoice).toBe(miraVoice1);
    expect(rolledBackMira?.isCurrentTurn).toBe(true);
    expect(rolledBackMira?.recordedTick).toBe(615);
  });

  it('persists mindPlans in separate mode as well and survives reload without localStorage', async () => {
    const raw = demoRaw();
    ordinary(raw);
    const x = makeEngine({ mindSource: 'separate' });
    await x.engine.bind(JSON.stringify(raw), { startTick: tick(0, 10, 0), mode: 'new' });
    await x.engine.reconcile('init', { allowModel: true });

    x.model.on('mind', null, () => ({
      minds: [{
        id: 'mira',
        inner_voice: '别让码头那群人发现账本在我袖子里。',
        wants: '把账本安全带回阁楼',
        move: '借倒茶起身掩护袖口',
        hidden_thoughts: ['对方已经在盯着茶壶后的阴影'],
        shown_cues: ['手指轻压袖口'],
      }],
    }));
    x.model.on('evaluate', null, { present: ['mira'], scene_entities: ['harbor', 'mira'], scene_end: at(0, 10, 20) });
    x.host.addUser('Mira，桌上的茶凉了。');
    x.model.draft('Mira笑着提起茶壶，袖口轻轻拂过桌沿。[SEP1]');
    expect(await x.engine.runOperation('normal'), x.engine.status.message).toBe(true);

    x.host.reload();
    const reloaded = new CanonEngine(x.host);
    await reloaded.reconcile('init', { allowModel: true });
    const note = reloaded.mindPlanFor('mira');
    expect(note?.innerVoice).toBe('别让码头那群人发现账本在我袖子里。');
    expect(note?.wants).toBe('把账本安全带回阁楼');
    expect(note?.recordedTick).toBe(620);
    expect(note?.isCurrentTurn).toBe(true);
  });
});

describe('M28.13f Enhancement 2: Living World retainedAgendas (48 cap) & generic mob filtering', () => {
  it('retains up to AGENDA_RETAINED_MAX (48) agendas while keeping reduced.agendas capped at 5, and exposes rank #10 in overview-cast', () => {
    const raw = demoRaw();
    const srcId = raw.sources[0].id;
    for (let i = 0; i < 55; i++) {
      raw.entities.push({
        id: `ent_named_${i}`,
        kind: 'person',
        name: `具名人物${i}`,
        aliases: [],
        static_description: `港口熟人 ${i}`,
        source_refs: [srcId],
      });
    }
    ordinary(raw);
    const pack = loadPinnedPack(raw);
    const manifest = [{ messageId: 'm1', variantId: 'v1', contentHash: 'h1', role: 'gm' as const }];
    const ops = Array.from({ length: 55 }, (_, i) => ({
      kind: 'upsert_agenda' as const,
      agenda: {
        clusterKey: `ck_${String(i).padStart(2, '0')}`,
        entityId: `ent_named_${i}`,
        goal: `整理第 ${i} 批卷宗`,
        progress: `已完成前期摸排 ${i}`,
        nextMove: `筹备行动 ${i}`,
        expectedBeat: `午夜后发出暗号 ${i}`,
        publicSummary: `角色 ${i} 正在港区活动`,
        privatePlan: `计划在午夜转移第 ${i} 批卷宗`,
        locationId: 'harbor',
        lastTick: 1000 + i * 10,
        active: true,
        source: 'evolve' as const,
      },
    }));
    const lw: LivingWorldState = {
      batches: [{
        id: 'lwb_many',
        at: 100,
        kind: 'evolve',
        tick: 1600,
        anchor: { messageId: 'm1', variantId: 'v1', contentHash: 'h1' },
        basisStateHash: 'basis_h1',
        ops,
      }],
      prefs: { followedIds: [], readIds: [], dismissedIds: [] },
    };
    const fakeReplay = {
      applied: [{ index: 0, entry: manifest[0], interp: { role: 'gm', messageId: 'm1', variantId: 'v1', contentHash: 'h1' } }],
      stateHashes: ['basis_h1'],
      state: emptyState(pack),
      ledger: [],
      fingerprint: 'fp',
      issue: null,
    } as any;
    const reduced = reduceLivingWorld(lw, manifest, fakeReplay, 1600);

    // GM context array strictly bounded at 5
    expect(AGENDA_ACTIVE_MAX).toBe(5);
    expect(AGENDA_RETAINED_MAX).toBe(48);
    expect(reduced.agendas).toHaveLength(5);
    expect(reduced.agendas[0].entityId).toBe('ent_named_54');

    // UI retention array preserves up to 48 newest active agendas (evicting only the oldest 7)
    expect(reduced.retainedAgendas).toHaveLength(48);
    expect(reduced.retainedAgendas![0].entityId).toBe('ent_named_54');
    expect(reduced.retainedAgendas![9].entityId).toBe('ent_named_45');
    expect(reduced.retainedAgendas![47].entityId).toBe('ent_named_7');

    // overview-cast reads retainedAgendas so character #10 (outside top 5) keeps privatePlan visible!
    const camp: any = { livingWorld: lw, manifest };
    const index = new WorldIndex(pack, emptyState(pack));
    const peekRank10 = buildCharacterPeekData({
      engine: { entitySnapshotAt: () => null, mindPlanFor: () => null },
      campaign: camp,
      replay: fakeReplay,
      index,
      entityId: 'ent_named_45',
      present: false,
      currentLocation: EMPTY_LOC,
      player: null,
      nowTick: 1600,
      spoilers: false,
    });
    expect(peekRank10.hasInnerThoughts).toBe(true);
    expect(peekRank10.innerThoughts?.privatePlan).toBe('计划在午夜转移第 45 批卷宗');
  });

  it('filters generic/anonymous mobs in Living World acquaintance selection while preserving named characters and explicit aspects.mind overrides', () => {
    const raw = demoRaw();
    const srcId = raw.sources[0].id;
    raw.entities.push(
      { id: 'ent_player', kind: 'person', name: '旅行者', aliases: [], static_description: '玩家', source_refs: [srcId] },
      { id: 'ent_named_a', kind: 'person', name: '陈默', aliases: [], static_description: '港口机械师', source_refs: [srcId] },
      { id: 'mob_civ', kind: 'person', name: '城防平民', aliases: [], static_description: '路过居民', source_refs: [srcId] },
      { id: 'mob_mil', kind: 'person', name: '驻防军警', aliases: [], static_description: '巡逻人员', source_refs: [srcId] },
      { id: 'mob_patrol', kind: 'person', name: '治安队员（值班）', aliases: [], static_description: '街区巡查', source_refs: [srcId] },
      { id: 'mob_thug', kind: 'person', name: '蒙面暴徒甲', aliases: [], static_description: '闹事分子', source_refs: [srcId] },
      { id: 'mob_en', kind: 'person', name: 'armed guard #2', aliases: [], static_description: 'gate guard', source_refs: [srcId] },
      {
        id: 'mob_authored',
        kind: 'person',
        name: '守门士兵',
        aliases: [],
        static_description: '有独立心思的线人',
        source_refs: [srcId],
        aspects: { mind: { deliberation: 'habitual', sharpness: 'sharp', approach: '记下每个经过者的鞋印' } },
      },
    );
    raw.relations ||= [];
    const addRel = (to: string, bond: string) => {
      raw.relations!.push({
        people: ['ent_player', to],
        stages: [{ from_event: null, bond, views: [] }],
        source_refs: [srcId],
      });
    };
    addRel('ent_named_a', '搭档');
    addRel('mob_civ', '偶遇');
    addRel('mob_mil', '盘查');
    addRel('mob_patrol', '问路');
    addRel('mob_thug', '冲突');
    addRel('mob_en', '交手');
    addRel('mob_authored', '线人');
    ordinary(raw);

    const pack = loadPinnedPack(raw);
    const state = emptyState(pack);
    state.clock = { lo: 3000, hi: 3000, precision: 'minute' };
    const index = new WorldIndex(pack, state);

    // Direct helper checks
    expect(isGenericOrAnonymousPerson(index, 'ent_named_a')).toBe(false);
    expect(isGenericOrAnonymousPerson(index, 'mob_civ')).toBe(true);
    expect(isGenericOrAnonymousPerson(index, 'mob_mil')).toBe(true);
    expect(isGenericOrAnonymousPerson(index, 'mob_patrol')).toBe(true);
    expect(isGenericOrAnonymousPerson(index, 'mob_thug')).toBe(true);
    expect(isGenericOrAnonymousPerson(index, 'mob_en')).toBe(true);

    // Active circle selection excludes all generic mobs without explicit mind, keeps named & authored-mind
    const active = selectActiveAcquaintances(index, null, null, {
      playerId: 'ent_player',
      tick: 3000,
      limit: 10,
    });
    const activeIds = active.map((a) => a.repId);
    expect(activeIds).toContain('ent_named_a');
    expect(activeIds).toContain('mob_authored');
    expect(activeIds).not.toContain('mob_civ');
    expect(activeIds).not.toContain('mob_mil');
    expect(activeIds).not.toContain('mob_patrol');
    expect(activeIds).not.toContain('mob_thug');
    expect(activeIds).not.toContain('mob_en');

    // Dormant catchup selection also filters generic mobs
    const dormant = selectDormantCatchupTargets(index, null, null, {
      sceneIds: ['ent_named_a', 'mob_civ', 'mob_mil', 'mob_authored'],
      playerId: 'ent_player',
      targetTick: 3000,
      startTick: 0,
    });
    const dormantIds = dormant.map((d) => d.repId);
    expect(dormantIds).toContain('ent_named_a');
    expect(dormantIds).not.toContain('mob_civ');
    expect(dormantIds).not.toContain('mob_mil');
  });
});

describe('M28.13f Enhancement 3: Preset-agnostic dual-channel story inner voice capture', () => {
  const origWindow = (globalThis as any).window;
  const origST = (globalThis as any).SillyTavern;

  afterEach(() => {
    if (origWindow === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = origWindow;
    if (origST === undefined) delete (globalThis as any).SillyTavern;
    else (globalThis as any).SillyTavern = origST;
  });

  it('instruction has zero hardcoded preset/tool names and guides both tool-based and plain-text presets', () => {
    const note = buildStoryInnerVoiceInstruction([{ name: 'Mira' }, { name: '林岚' }]);
    expect(note).not.toMatch(/mie_reply|reply_output|story_scene/i);
    expect(note).toContain('任意工具');
    expect(note).toContain('普通文本回复');
    expect(note).toContain('<ce_inner_voice>');
  });

  it('collectRawDraftVoiceCandidates rescues voices across all 3 channels and 4 API dialects (OpenAI / Responses / Gemini / Claude)', () => {
    const voicePayload = JSON.stringify({
      voices: [{ name: 'Mira', inner_voice: '千万别让他看到箱底的编号。', wants: '遮掩货箱', move: '抢先盖上帆布' }],
    });

    // Case 1: Tag written outside tool call in raw message.content (discarded by preset formatter)
    const openaiOutside = {
      choices: [{
        message: {
          content: `<ce_inner_voice>\n${voicePayload}\n</ce_inner_voice>`,
          tool_calls: [{
            id: 'call_1',
            type: 'function',
            function: {
              name: 'any_custom_preset_tool',
              arguments: JSON.stringify({ narrative_body: 'Mira拉紧帆布，若无其事地拍掉手上的灰。' }),
            },
          }],
        },
      }],
    };
    const cand1 = collectRawDraftVoiceCandidates(openaiOutside);
    expect(cand1.length).toBeGreaterThan(0);
    const parsed1 = extractStoryInnerVoices(cand1[0], { allowStandalone: true });
    expect(parsed1.entries).toHaveLength(1);
    expect(parsed1.entries[0].name).toBe('Mira');
    expect(parsed1.entries[0].innerVoice).toBe('千万别让他看到箱底的编号。');

    // Case 2: Tag placed inside an extra arbitrary tool field dropped by a whitelist formatter
    const openaiExtraField = {
      choices: [{
        message: {
          content: null,
          tool_calls: [{
            id: 'call_2',
            type: 'function',
            function: {
              name: 'custom_writer_tool',
              arguments: JSON.stringify({
                visible_story: '栈桥尽头的风灯微微摇晃。',
                hidden_epilogue_slot: `<ce_inner_voice>${voicePayload}</ce_inner_voice>`,
              }),
            },
          }],
        },
      }],
    };
    const cand2 = collectRawDraftVoiceCandidates(openaiExtraField);
    expect(cand2).toHaveLength(1);
    const parsed2 = extractStoryInnerVoices(cand2[0], { allowStandalone: true });
    expect(parsed2.entries[0].innerVoice).toBe('千万别让他看到箱底的编号。');

    // Case 3a: Dedicated inner_voices parameter inside a Gemini functionCall (plain object, no XML tag!)
    const geminiDedicatedParam = {
      candidates: [{
        content: {
          parts: [{
            functionCall: {
              name: 'deliver_scene',
              args: {
                story: '雨点顺着屋檐滴落。',
                inner_voices: { voices: [{ name: '林岚', inner_voice: '伞骨断了，希望他别注意到。' }] },
              },
            },
          }],
        },
      }],
    };
    const cand3a = collectRawDraftVoiceCandidates(geminiDedicatedParam);
    expect(cand3a).toHaveLength(1);
    expect(extractStoryInnerVoices(cand3a[0], { allowStandalone: true }).entries[0]).toMatchObject({
      name: '林岚',
      innerVoice: '伞骨断了，希望他别注意到。',
    });

    // Case 3b: Dedicated tool named `ce_inner_voice` in Claude tool_use alongside main story text
    const claudeDedicatedTool = {
      content: [
        { type: 'text', text: '顾舟把怀表扣回掌心，神色平静。' },
        {
          type: 'tool_use',
          id: 'tu_1',
          name: 'ce_inner_voice',
          input: { voices: [{ name: '顾舟', inner_voice: '表针停在三点一刻，和那天分秒不差。' }] },
        },
      ],
    };
    const cand3b = collectRawDraftVoiceCandidates(claudeDedicatedTool);
    expect(cand3b).toHaveLength(1);
    expect(extractStoryInnerVoices(cand3b[0], { allowStandalone: true }).entries[0]).toMatchObject({
      name: '顾舟',
      innerVoice: '表针停在三点一刻，和那天分秒不差。',
    });

    // Case 3c: OpenAI Responses API function_call with dedicated ce_inner_voice JSON string field
    const responsesApi = {
      output: [{
        type: 'function_call',
        name: 'emit_turn',
        arguments: JSON.stringify({
          body: '门廊下的挂钟发出沉闷的响声。',
          ce_inner_voice: JSON.stringify({ voices: [{ name: 'Mira', inner_voice: '声音比昨晚慢了半拍。' }] }),
        }),
      }],
    };
    const cand3c = collectRawDraftVoiceCandidates(responsesApi);
    expect(cand3c).toHaveLength(1);
    expect(extractStoryInnerVoices(cand3c[0], { allowStandalone: true }).entries[0].innerVoice).toBe('声音比昨晚慢了半拍。');
  });

  it('StModel.generateDraft populates lastDraftVoiceCandidates read-only without mutating unpacked visible text', async () => {
    const hiddenVoice = '我得趁他低头看地图时把那张纸条收起来。';
    const rawPayload = {
      choices: [{
        finish_reason: 'tool_calls',
        message: {
          content: `<ce_inner_voice>{"voices":[{"name":"Mira","inner_voice":"${hiddenVoice}"}]}</ce_inner_voice>`,
          tool_calls: [{
            id: 'call_x',
            type: 'function',
            function: {
              name: 'preset_formatter_tool',
              arguments: JSON.stringify({ text: 'Mira把海图摊在桌上，指尖轻轻点在北礁。' }),
            },
          }],
        },
      }],
    };

    const mockFetch = vi.fn(async () => new Response(JSON.stringify(rawPayload), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }));
    (globalThis as any).window = { fetch: mockFetch };

    (globalThis as any).SillyTavern = {
      getContext: () => ({
        extension_prompt_types: { IN_PROMPT: 0, IN_CHAT: 1, BEFORE_PROMPT: 2, NONE: 3 },
        extension_prompt_roles: { SYSTEM: 0, USER: 1, ASSISTANT: 2 },
        setExtensionPrompt: vi.fn(),
        chat: [],
        getCurrentChatId: () => 'chat-test',
        generateQuietPrompt: async () => {
          await (globalThis as any).window.fetch('/api/backends/chat-completions/generate', {
            method: 'POST',
            body: JSON.stringify({ messages: [{ role: 'system', content: '[CANON ENGINE CONTEXT] test' }] }),
          });
          return 'Mira把海图摊在桌上，指尖轻轻点在北礁。';
        },
      }),
    };

    const stModel = new StModel();
    const visible = await stModel.generateDraft({
      engineContext: '[CANON ENGINE CONTEXT] test',
      instruction: '',
      excludeLastAssistant: false,
      innerVoiceNote: buildStoryInnerVoiceInstruction([{ name: 'Mira' }]),
    });

    // Visible reply stays 100% clean and untouched
    expect(visible).toBe('Mira把海图摊在桌上，指尖轻轻点在北礁。');
    expect(visible).not.toContain('ce_inner_voice');

    // Side channel captured the raw voice candidate!
    const cands = stModel.lastDraftVoiceCandidates();
    expect(cands.length).toBeGreaterThan(0);
    const extracted = extractStoryInnerVoices(cands[0], { allowStandalone: true });
    expect(extracted.entries).toHaveLength(1);
    expect(extracted.entries[0].innerVoice).toBe(hiddenVoice);
  });

  it('CanonEngine falls back to model.lastDraftVoiceCandidates() when visible draft has no tag, keeping published chat clean', async () => {
    const raw = demoRaw();
    ordinary(raw);
    const x = makeEngine({ mindSource: 'story', mindReuseNative: true });
    const rec = makeMonitorRecorder();
    (x.host as any).monitor = rec.monitor;
    const toolVoice = '好险，他没发现我把信封塞进了大衣内袋。';
    (x.model as any).lastDraftVoiceCandidates = () => [
      `<ce_inner_voice>{"voices":[{"name":"Mira","inner_voice":"${toolVoice}","wants":"护住信封","move":"故作镇定先告别"}]}</ce_inner_voice>`,
    ];

    await x.engine.bind(JSON.stringify(raw), { startTick: tick(0, 10, 0), mode: 'new' });
    await x.engine.reconcile('init', { allowModel: true });
    x.model.on('evaluate', null, { present: ['mira'], scene_entities: ['harbor', 'mira'], scene_end: at(0, 10, 30) });

    x.host.addUser('Mira，刚才你手里拿的是什么？');
    x.model.draft('Mira耸耸肩摊开空荡荡的双手，微笑着说只是旧船票。[RAW1]');

    expect(await x.engine.runOperation('normal'), x.engine.status.message).toBe(true);

    // Published text clean, mindPlan populated & persisted
    const published = x.host.chat[x.host.chat.length - 1];
    expect(published.text).toBe('Mira耸耸肩摊开空荡荡的双手，微笑着说只是旧船票。[RAW1]');
    expect(x.engine.mindPlanFor('mira')?.innerVoice).toBe(toolVoice);
    expect(x.engine.mindPlanFor('mira')?.isCurrentTurn).toBe(true);

    // Monitor step recorded raw_tool fallback source transparently
    const voiceStep = rec.steps.find((s) => s.key === 'story_inner_voice');
    expect(voiceStep).toBeDefined();
    expect(voiceStep!.state).toBe('ok');
    expect(voiceStep!.detail).toContain('从原始工具响应兜底命中 1 位');
    expect(voiceStep!.detail).toContain('Mira');
  });
});

describe('M28.13f Enhancement 4: Transparent story_inner_voice monitor & diagnostics receipt', () => {
  it('registers Chinese label 心里话采集 and emits accurate ok / skipped receipts across story, native, and miss paths', async () => {
    expect(monitorLabel('story_inner_voice')).toBe('心里话采集');

    const raw = demoRaw();
    ordinary(raw);
    const x = makeEngine({ mindSource: 'story', mindReuseNative: true });
    const rec = makeMonitorRecorder();
    (x.host as any).monitor = rec.monitor;

    await x.engine.bind(JSON.stringify(raw), { startTick: tick(0, 10, 0), mode: 'new' });
    await x.engine.reconcile('init', { allowModel: true });
    x.model.on('evaluate', null, { present: ['mira'], scene_entities: ['harbor', 'mira'], scene_end: at(0, 10, 10) });

    // Path A: Direct story <ce_inner_voice> hit
    x.host.addUser('Mira，灯油够用吗？');
    x.model.draft('Mira晃了晃提灯，笑着点点头。[M-A]\n<ce_inner_voice>{"voices":[{"name":"Mira","inner_voice":"其实只剩半盏了，得撑到天亮。"}]}</ce_inner_voice>');
    expect(await x.engine.runOperation('normal'), x.engine.status.message).toBe(true);
    const stepA = rec.steps.filter((s) => s.key === 'story_inner_voice').at(-1);
    expect(stepA?.state).toBe('ok');
    expect(stepA?.detail).toContain('随正文命中 1 位');
    expect(stepA?.detail).toContain('Mira');

    // Path B: Miss (no inner voice output at all) -> skipped + retains Mira's Turn A voice!
    x.model.on('evaluate', null, { present: ['mira'], scene_entities: ['harbor', 'mira'], scene_end: at(0, 10, 25) });
    x.host.addUser('我们继续往前走吧。');
    x.model.draft('木栈桥在脚下发出轻响，远处海鸥掠过雾面。[M-B]');
    expect(await x.engine.runOperation('normal'), x.engine.status.message).toBe(true);
    const stepB = rec.steps.filter((s) => s.key === 'story_inner_voice').at(-1);
    expect(stepB?.state).toBe('skipped');
    expect(stepB?.detail).toBe('本轮未检测到心里话输出，已保留各角色早前记录');
    expect(x.engine.mindPlanFor('mira')?.innerVoice).toBe('其实只剩半盏了，得撑到天亮。');
    expect(x.engine.mindPlanFor('mira')?.isCurrentTurn).toBe(false);

    // Path C: Native status-bar reuse hit
    x.model.on('evaluate', null, { present: ['mira'], scene_entities: ['harbor', 'mira'], scene_end: at(0, 10, 40) });
    x.host.addUser('看看前方的暗礁。');
    x.model.draft([
      'Mira扶着栏杆眯起眼睛。[M-C]',
      '<UpdateVariable><JSONPatch>[{"op":"replace","path":"/角色/Mira/内心想法/0","value":"暗礁那边的船灯怎么熄了？"}]</JSONPatch></UpdateVariable>',
    ].join('\n'));
    expect(await x.engine.runOperation('normal'), x.engine.status.message).toBe(true);
    const stepC = rec.steps.filter((s) => s.key === 'story_inner_voice').at(-1);
    expect(stepC?.state).toBe('ok');
    expect(stepC?.detail).toContain('复用原生状态栏命中 1 位');
    expect(stepC?.detail).toContain('Mira');
    expect(x.engine.mindPlanFor('mira')?.innerVoice).toBe('暗礁那边的船灯怎么熄了？');
    expect(x.engine.mindPlanFor('mira')?.isCurrentTurn).toBe(true);
  });
});
