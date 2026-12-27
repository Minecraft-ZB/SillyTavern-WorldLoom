import { describe, expect, it } from 'vitest';
import {
  WorldIndex,
  reduce,
  type PersistedTurnMindPlans,
  type TurnMindPlanNote,
} from '../../src/core';
import { mindsSection } from '../../src/core/runtime/context';
import { PROMPTS } from '../../src/core/runtime/prompts';
import { mind as validateMind } from '../../src/core/generated/validators';
import {
  loadPersistedMindPlans,
  savePersistedMindPlans,
} from '../../src/hosts/sillytavern/mind-plan-cache';
import { renderCharacterPeekHtml } from '../../src/hosts/sillytavern/overview';
import type { CharacterPeekData } from '../../src/hosts/sillytavern/overview-cast';
import { makeEngine, tick } from './fake';
import { demoRaw, load, ordinary } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */

function makeMemStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
  };
}

function basePeek(overrides: Partial<CharacterPeekData> = {}): CharacterPeekData {
  return {
    entityId: 'mira',
    name: '米拉',
    present: true,
    presenceStatus: 'present',
    locationLabel: '旧港',
    statusSummary: '警觉',
    wornAndEquipped: [],
    outfitNotes: [],
    equipmentNotes: [],
    carriedItems: [],
    carriedNotes: [],
    wallets: [],
    relationToPlayer: null,
    publicUpdate: null,
    innerThoughts: null,
    hasInnerThoughts: false,
    ...overrides,
  };
}

describe('M28.12c Upgrade 1: first-person inner_voice schema, cache, GM isolation, and layered peek card', () => {
  it('validates optional inner_voice in mind schema, instructs first-person voice in prompt, and keeps mindsSection free of inner_voice verbatim text', () => {
    expect(PROMPTS.mind).toContain('inner_voice');
    expect(PROMPTS.mind).toContain('first-person');
    expect(PROMPTS.mind).toContain('"inner_voice":""');

    // Schema accepts both with and without inner_voice
    const withVoice = {
      minds: [{
        id: 'mira',
        inner_voice: '这家伙嘴上说着路过，眼睛却一直瞟着码头货箱，我得先试探两句。',
        reads: [{ what: '对方在打量货箱', surface: 'keep' as const }],
        wants: '弄清对方来意',
        move: '故意把提灯抬高，假装闲聊套话',
        next: '若对方回避，就喊守卫过来',
      }],
    };
    expect(validateMind(withVoice)).toBe(true);

    const legacyWithoutVoice = {
      minds: [{
        id: 'mira',
        reads: [{ what: '对方似乎隐瞒了什么', surface: 'keep' as const }],
        wants: '试探真意',
        move: '先按兵不动',
      }],
    };
    expect(validateMind(legacyWithoutVoice)).toBe(true);

    // Rejects overlong inner_voice (> 400 chars)
    const tooLong = {
      minds: [{
        id: 'mira',
        inner_voice: '啊'.repeat(401),
        reads: [],
        wants: '观察',
        move: '沉默',
      }],
    };
    expect(validateMind(tooLong)).toBe(false);

    // mindsSection() MUST NOT leak inner_voice verbatim into GM narrator context
    const raw = demoRaw();
    ordinary(raw);
    const loaded = load(raw);
    const index = new WorldIndex(loaded, reduce(loaded, []));
    const sec = mindsSection(index, ['mira'], withVoice);
    expect(sec).toContain('CHARACTER PLANS');
    expect(sec).toContain('弄清对方来意');
    expect(sec).toContain('故意把提灯抬高');
    expect(sec).not.toContain('这家伙嘴上说着路过');
    expect(sec).not.toContain('inner_voice');
  });

  it('parses inner_voice in planMinds (including inner_voice-only notes), isolates GM draft from verbatim inner_voice, and survives browser refresh via mind-plan-cache', async () => {
    const raw = demoRaw();
    raw.entities.push(
      {
        id: 'npc_guard',
        name: '老卫兵',
        aliases: [],
        kind: 'person',
        static_description: '嘴硬心软的守夜人',
        source_refs: [],
        aspects: { mind: { deliberation: 'situational', sharpness: 'sharp', approach: '嘴上嫌麻烦，心里总记挂同伴' } },
      },
    );
    ordinary(raw);

    const storage = makeMemStorage();
    const x = makeEngine();
    (x.host as any).saveMindPlans = (snap: PersistedTurnMindPlans | null) => {
      savePersistedMindPlans(snap, 'test-user', storage);
    };
    (x.host as any).loadMindPlans = () => loadPersistedMindPlans('test-user', storage);

    await x.engine.bind(JSON.stringify(raw), { startTick: tick(2, 8, 0), mode: 'new' });
    await x.engine.reconcile('init', { allowModel: true });

    const miraVoice = '啧，都这副模样了还硬撑着说没事……算了，先别拆穿他，替他把门闩扣严实再说。';
    const guardVoice = '夜里风这么冷，这两个年轻人怎么还不肯进屋喝口热汤。';

    x.model.on('mind', null, () => ({
      minds: [
        {
          id: 'mira',
          inner_voice: `  ${miraVoice}\n  `,
          reads: [
            { what: '主角在勉强掩饰伤势', surface: 'keep' },
            { what: '顺手递上一条干毛巾', surface: 'show' },
          ],
          wants: '稳住局势并照看主角',
          move: '不动声色递上毛巾并把门栓扣上',
          next: '等风声过去再仔细追问伤势',
        },
        {
          id: 'npc_guard',
          inner_voice: guardVoice,
          reads: [],
          wants: '',
          move: '',
        },
      ],
    }));
    x.model.on('evaluate', null, { present: ['mira', 'npc_guard'], scene_entities: ['mira', 'npc_guard', 'harbor'] });

    x.host.addUser('我没事，Mira，老卫兵也在门口吧？');
    x.model.draft('Mira没多问，只顺手递过一条干毛巾，老卫兵站在门廊下搓了搓手。[M1]');
    expect(await x.engine.runOperation('normal'), x.engine.status.message).toBe(true);

    // 1. GM draft receives tactical plan, NEVER verbatim inner_voice or hollow innerVoice-only line
    const draftCall = x.model.calls.find((c) => c.task === 'draft');
    const capturedDraftText = JSON.stringify(draftCall?.input || '');
    expect(capturedDraftText).toContain('不动声色递上毛巾并把门栓扣上');
    expect(capturedDraftText).not.toContain(miraVoice);
    expect(capturedDraftText).not.toContain(guardVoice);
    expect(capturedDraftText).not.toContain('wants:  | move: ');

    // 2. Live engine mindPlanFor returns innerVoice for both full note and innerVoice-only note
    const liveMira = x.engine.mindPlanFor('mira');
    expect(liveMira?.innerVoice).toBe(miraVoice);
    expect(liveMira?.wants).toBe('稳住局势并照看主角');
    expect(liveMira?.hiddenThoughts).toEqual(['主角在勉强掩饰伤势']);

    const liveGuard = x.engine.mindPlanFor('npc_guard');
    expect(liveGuard?.innerVoice).toBe(guardVoice);

    // 3. Simulated browser refresh: clear in-memory cache and rehydrate via loadPersistedMindPlans
    (x.engine as any).lastTurnMindPlans = null;
    const restoredMira = x.engine.mindPlanFor('mira');
    expect(restoredMira).toEqual(liveMira);
    const restoredGuard = x.engine.mindPlanFor('npc_guard');
    expect(restoredGuard).toEqual(liveGuard);

    // 4. Cache caps innerVoice at 400 chars cleanly
    const longVoice = '心'.repeat(480);
    savePersistedMindPlans({
      chatId: 'c1',
      branchId: 'b1',
      fingerprint: 'fp1',
      plans: [{ entityId: 'mira', innerVoice: longVoice, wants: '', move: '', hiddenThoughts: [], shownCues: [] }],
    }, 'cap-user', storage);
    const capped = loadPersistedMindPlans('cap-user', storage);
    expect(capped?.plans[0].innerVoice?.length).toBe(400);
  });

  it('renders two clear layers (上层心里话 blockquote.co-peek-voice + 下层内心盘算), preserves blind-play veil, and gracefully falls back for old caches without innerVoice', () => {
    const richNote: TurnMindPlanNote = {
      entityId: 'mira',
      innerVoice: '别再往前走了，前面拐角那盏灯早就坏了，明显有人动过手脚……',
      wants: '拦住主角并观察拐角动静',
      move: '伸手拉住主角袖口，低声示意噤声',
      next: '若对方现身就先退回巷口',
      hiddenThoughts: ['拐角路灯线缆有新鲜切口'],
      shownCues: ['眼神掠过熄灭的路灯'],
    };
    const peekRich = basePeek({
      hasInnerThoughts: true,
      innerThoughts: {
        mindPlan: richNote,
        privatePlan: '暗中核查旧港仓库的夜间巡逻表',
      },
    });

    // 1. Blind play default: still guarded behind 1-click button
    const veiled = renderCharacterPeekHtml(peekRich, { spoilers: false, thoughtsRevealed: false });
    expect(veiled).toContain('点击偷看心里话（含内心盘算）');
    expect(veiled).not.toContain('co-peek-voice');
    expect(veiled).not.toContain('别再往前走了');
    expect(veiled).not.toContain('拦住主角');

    // 2. Expanded: renders upper voice bubble + lower tactical plan (including 暗中判断 since innerVoice exists)
    const revealed = renderCharacterPeekHtml(peekRich, { spoilers: false, thoughtsRevealed: true });
    expect(revealed).toContain('data-peek-voice-layer');
    expect(revealed).toContain('<div class="co-peek-layer-title">心里话</div>');
    expect(revealed).toContain('<blockquote class="co-peek-voice" data-peek-inner-voice>');
    expect(revealed).toContain('别再往前走了，前面拐角那盏灯早就坏了');
    expect(revealed).toContain('data-peek-plan-layer');
    expect(revealed).toContain('<div class="co-peek-layer-title">内心盘算</div>');
    expect(revealed).toContain('本轮想要');
    expect(revealed).toContain('暗中判断');
    expect(revealed).toContain('拐角路灯线缆有新鲜切口');
    expect(revealed).toContain('打算怎么应对');
    expect(revealed).toContain('后续念头');
    expect(revealed).toContain('外显细节');
    expect(revealed).toContain('暗中盘算');
    expect(revealed).toContain('暗中核查旧港仓库的夜间巡逻表');
    expect(revealed).toContain('收起');
    // Voice layer appears strictly before Plan layer
    expect(revealed.indexOf('data-peek-voice-layer')).toBeLessThan(revealed.indexOf('data-peek-plan-layer'));

    // 3. Old cache without innerVoice: falls back to showing hiddenThoughts in upper 内心念头 bubble, WITHOUT duplicating in lower plan
    const legacyPeek = basePeek({
      hasInnerThoughts: true,
      innerThoughts: {
        mindPlan: {
          entityId: 'mira',
          wants: '打听货船去向',
          move: '假装漫不经心闲聊',
          hiddenThoughts: ['绝对不能先暴露提单编号'],
          shownCues: [],
        },
        privatePlan: '',
      },
    });
    const legacyHtml = renderCharacterPeekHtml(legacyPeek, { spoilers: false, thoughtsRevealed: true });
    expect(legacyHtml).toContain('<div class="co-peek-layer-title">内心念头</div>');
    expect(legacyHtml).toContain('co-peek-voice is-fallback');
    expect(legacyHtml).toContain('绝对不能先暴露提单编号');
    expect(legacyHtml).toContain('<div class="co-peek-layer-title">内心盘算</div>');
    expect(legacyHtml).not.toContain('暗中判断');
    expect(legacyHtml.split('绝对不能先暴露提单编号').length - 1).toBe(1);

    // 4. Spoilers mode renders both layers directly without veil button
    const spoilerHtml = renderCharacterPeekHtml(peekRich, { spoilers: true, thoughtsRevealed: false });
    expect(spoilerHtml).not.toContain('点击偷看心里话');
    expect(spoilerHtml).toContain('剧透直显');
    expect(spoilerHtml).toContain('co-peek-voice');
    expect(spoilerHtml).toContain('别再往前走了');
  });
});

describe('M28.12c Upgrade 2: evaluate prior_scene object permanence', () => {
  it('includes prior_scene.present & places (filtering player & deceased), injects prior_scene.present into registry, skips flashbacks, and omits prior_scene on leapTo', async () => {
    expect(PROMPTS.evaluate).toContain('prior_scene');
    expect(PROMPTS.evaluate).toContain('prior_scene.present');

    const raw = demoRaw();
    raw.entities.push(
      { id: 'npc_silent', name: '沉默同伴', aliases: [], kind: 'person', static_description: '始终守在车旁的沉稳同伴', source_refs: [] },
      { id: 'npc_fallen', name: '阵亡守卫', aliases: [], kind: 'person', static_description: '旧港巡逻守卫', source_refs: [] },
      { id: 'place_past', name: '旧日礼堂', aliases: [], kind: 'place', static_description: '回忆中的礼堂', source_refs: [] },
    );
    ordinary(raw);

    const x = makeEngine();
    await x.engine.bind(JSON.stringify(raw), { startTick: tick(0, 10, 0), mode: 'new' });
    await x.engine.reconcile('init', { allowModel: true });

    const capturedEvalInputs: any[] = [];
    x.model.on('evaluate', null, (inp: any) => {
      capturedEvalInputs.push(inp);
      const cand = String(inp.candidate || '');
      if (cand.includes('[T1]')) {
        // Turn 1: harbor with mira, npc_silent, and npc_fallen (who dies in Turn 1)
        const playerId = inp.player_entity?.id;
        return {
          present: [
            'mira',
            'npc_silent',
            'npc_fallen',
            ...(playerId ? [playerId] : []),
          ],
          player_places: ['harbor'],
          scene_entities: ['harbor', 'mira', 'npc_silent', 'npc_fallen'],
          transitions: [
            {
              op: 'set',
              entity_id: 'npc_fallen',
              predicate: 'alive',
              value: false,
              until: 'lasting',
              quote: '阵亡守卫倒下没了呼吸',
              occurrence_ref: null,
            },
          ],
        };
      }
      if (cand.includes('[T2]') || cand.includes('[T2_direct]')) {
        // Turn 2: normal continuation where only mira speaks; npc_silent stays quiet
        return {
          present: ['mira', 'npc_silent'],
          player_places: ['harbor'],
          scene_entities: ['harbor', 'mira', 'npc_silent'],
        };
      }
      if (cand.includes('[T3]')) {
        // Turn 3: flashback turn at another place — must NOT overwrite ongoing prior_scene
        return {
          flashback: true,
          present: ['mira'],
          player_places: ['place_past'],
          scene_entities: ['place_past', 'mira'],
        };
      }
      // Turn 4 & Turn 5: normal check + time leap check
      return {
        present: ['mira'],
        player_places: ['harbor'],
        scene_entities: ['harbor', 'mira'],
      };
    });

    // Turn 1: initial scene (no prior GM yet -> no prior_scene)
    x.host.addUser('我们守在码头货车旁。');
    x.model.draft('码头风声呼啸，米拉与沉默同伴并肩守在车旁，阵亡守卫倒下没了呼吸。[T1]');
    expect(await x.engine.runOperation('normal'), x.engine.status.message).toBe(true);
    expect(capturedEvalInputs[0].prior_scene).toBeUndefined();

    // Turn 2: silent companion is NOT mentioned in user text or candidate text,
    // yet evalInput MUST pass prior_scene with mira + npc_silent (excluding player & dead npc_fallen)
    // AND inject npc_silent into evalInput.registry!
    x.host.addUser('米拉，你看看这份货运清单。');
    x.model.draft('米拉接过清单低头翻看，眉头微蹙。[T2]');
    expect(await x.engine.runOperation('normal'), x.engine.status.message).toBe(true);
    const eval2 = capturedEvalInputs[1];
    expect(eval2.prior_scene).toBeDefined();
    expect(eval2.prior_scene.places).toContain('Harbor');
    const presentIds2 = eval2.prior_scene.present.map((p: any) => p.id);
    expect(presentIds2).toContain('mira');
    expect(presentIds2).toContain('npc_silent');
    expect(presentIds2).not.toContain('npc_fallen');
    if (eval2.player_entity?.id) {
      expect(presentIds2).not.toContain(eval2.player_entity.id);
    }
    expect(eval2.prior_scene.present.find((p: any) => p.id === 'npc_silent')?.name).toBe('沉默同伴');
    // Registry MUST know npc_silent's exact ID even though T2 never mentioned them!
    expect(JSON.stringify(eval2.registry)).toContain('npc_silent | 沉默同伴');

    // Direct reviewCandidate with empty sceneSeeds STILL injects prior_scene.present into registry!
    const curAfterT2 = x.engine.current!;
    const beforeDirectCount = capturedEvalInputs.length;
    await x.engine.reviewCandidate({
      text: '风吹过栈桥，四周一时寂静。[T2_direct]',
      index: curAfterT2.index,
      userEntry: null,
      operationId: 'op_direct_prior_scene',
      mode: 'draft',
      plan: null,
      forced: false,
      sceneSeeds: [],
      reevalReasons: null,
      stagedNotes: [],
    });
    expect(capturedEvalInputs.length).toBe(beforeDirectCount + 1);
    const evalDirect = capturedEvalInputs[capturedEvalInputs.length - 1];
    expect(evalDirect.prior_scene?.present.map((p: any) => p.id)).toContain('npc_silent');
    expect(JSON.stringify(evalDirect.registry)).toContain('npc_silent | 沉默同伴');

    // Turn 3: commit a flashback turn
    x.host.addUser('我回想起几年前在礼堂里的那一幕。');
    x.model.draft('（回忆）旧日礼堂里灯火微暗，Mira独自站在长椅边。[T3]');
    expect(await x.engine.runOperation('normal'), x.engine.status.message).toBe(true);

    // Turn 4: normal turn AFTER flashback -> prior_scene skips the flashback and restores Turn 2's non-flashback harbor scene!
    x.host.addUser('思绪收回，我继续听Mira说完。');
    x.model.draft('Mira合上清单，抬眼看向你。[T4]');
    expect(await x.engine.runOperation('normal'), x.engine.status.message).toBe(true);
    const eval4 = capturedEvalInputs[capturedEvalInputs.length - 1];
    expect(eval4.prior_scene).toBeDefined();
    expect(eval4.prior_scene.places).toContain('Harbor');
    expect(eval4.prior_scene.places).not.toContain('旧日礼堂');
    expect(eval4.prior_scene.present.map((p: any) => p.id)).toContain('npc_silent');

    // Turn 5: direct reviewCandidate with leapTo -> MUST NOT pass prior_scene across time leaps
    const cur = x.engine.current!;
    const beforeCount = capturedEvalInputs.length;
    await x.engine.reviewCandidate({
      text: '三天后的午后，你在新街区的茶馆里独自坐着。[T5]',
      index: cur.index,
      userEntry: null,
      operationId: 'op_leap_test',
      mode: 'draft',
      plan: null,
      forced: false,
      sceneSeeds: [],
      reevalReasons: null,
      stagedNotes: [],
      leapTo: tick(3, 14, 0),
    });
    expect(capturedEvalInputs.length).toBe(beforeCount + 1);
    const evalLeap = capturedEvalInputs[capturedEvalInputs.length - 1];
    expect(evalLeap.prior_scene).toBeUndefined();
  });
});
