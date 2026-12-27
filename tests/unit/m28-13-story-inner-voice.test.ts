import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_MIND_SOURCE,
  DEFAULT_SETTINGS,
  buildStoryInnerVoiceInstruction,
  extractStoryInnerVoices,
  normalizeMindSource,
  type PersistedTurnMindPlans,
} from '../../src/core';
import { ST_DEFAULTS, accountSettings } from '../../src/hosts/sillytavern/settings';
import {
  loadPersistedMindPlans,
  savePersistedMindPlans,
} from '../../src/hosts/sillytavern/mind-plan-cache';
import { EXT_INNER_VOICE_KEY, StModel } from '../../src/hosts/sillytavern/st';
import { makeEngine, tick } from './fake';
import { demoRaw, ordinary } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */

function makeMemStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
  };
}

describe('M28.13 pure story-inner-voice protocol & extractor', () => {
  it('defaults mindSource to separate and normalizes settings safely', () => {
    expect(DEFAULT_MIND_SOURCE).toBe('separate');
    expect(DEFAULT_SETTINGS.mindSource).toBe('separate');
    expect(ST_DEFAULTS.mindSource).toBe('separate');
    expect(normalizeMindSource('story')).toBe('story');
    expect(normalizeMindSource('separate')).toBe('separate');
    expect(normalizeMindSource('invalid')).toBe('separate');
    expect(normalizeMindSource(undefined)).toBe('separate');

    const bag: { canonEngine?: any } = { canonEngine: { mindSource: 'story' } };
    expect(accountSettings(bag).mindSource).toBe('story');
    const bad: { canonEngine?: any } = { canonEngine: { mindSource: 'bogus' } };
    expect(accountSettings(bad).mindSource).toBe('separate');
  });

  it('builds compact zero-style-intrusion instruction referencing targets and forbidding player/mobs', () => {
    const note = buildStoryInnerVoiceInstruction([
      { name: '米拉' },
      { name: '沈明' },
      { name: '米拉' }, // deduped
    ]);
    expect(note).toContain('<ce_inner_voice>');
    expect(note).toContain('</ce_inner_voice>');
    expect(note).toContain('米拉、沈明');
    expect(note).toContain('第一人称');
    expect(note).toContain('严禁把玩家角色写入');
    expect(note).not.toContain('mie_reply');
    expect(note).not.toContain('reply_output');
    expect(note).not.toContain('story_scene');
    expect(note).toContain('工具');
  });

  it('extracts and strips standard trailing block cleanly', () => {
    const raw = [
      '夜雾漫过码头的栈桥，米拉把药箱扣紧，抬头看了你一眼。',
      '',
      '<ce_inner_voice>',
      '{"voices":[{"name":"米拉","inner_voice":"他刚才明明晃了一下，还嘴硬说没受伤……我得再跟两步看看。","wants":"确认主角是否暗中负伤","move":"顺路同行，趁递水时观察他手腕"}]}',
      '</ce_inner_voice>',
    ].join('\n');

    const res = extractStoryInnerVoices(raw);
    expect(res.foundTag).toBe(true);
    expect(res.keptRawForSafety).toBeUndefined();
    expect(res.cleanedText).toBe('夜雾漫过码头的栈桥，米拉把药箱扣紧，抬头看了你一眼。');
    expect(res.cleanedText).not.toContain('ce_inner_voice');
    expect(res.entries).toEqual([
      {
        name: '米拉',
        innerVoice: '他刚才明明晃了一下，还嘴硬说没受伤……我得再跟两步看看。',
        wants: '确认主角是否暗中负伤',
        move: '顺路同行，趁递水时观察他手腕',
      },
    ]);
  });

  it('preserves surrounding preset tags (</story_scene> and <status>) 100% intact when stripping embedded block', () => {
    const raw = [
      '<story_scene>',
      '她把钥匙轻轻放在柜台上，没有再多说一句话。',
      '</story_scene>',
      '<ce_inner_voice>',
      '```json',
      '{"voices":[{"name":"林清","inner_voice":"这把钥匙我留着也没用了，希望他别真去碰地下室的门。"}]}',
      '```',
      '</ce_inner_voice>',
      '<status>',
      '地点：旧书店 | 时间：21:15',
      '</status>',
    ].join('\n');

    const res = extractStoryInnerVoices(raw);
    expect(res.foundTag).toBe(true);
    expect(res.cleanedText).toBe([
      '<story_scene>',
      '她把钥匙轻轻放在柜台上，没有再多说一句话。',
      '</story_scene>',
      '<status>',
      '地点：旧书店 | 时间：21:15',
      '</status>',
    ].join('\n'));
    expect(res.entries).toHaveLength(1);
    expect(res.entries[0]).toEqual({
      name: '林清',
      innerVoice: '这把钥匙我留着也没用了，希望他别真去碰地下室的门。',
      wants: '',
      move: '',
    });

    // Also works when placed inline right before </story_scene>
    const inlineRaw = '<story_scene>雨水顺着檐角滴落。<ce_inner_voice>{"name":"阿哲","inner_voice":"雨越下越大了，得赶紧收摊。"}</ce_inner_voice></story_scene>\n<status>晴转雨</status>';
    const inlineRes = extractStoryInnerVoices(inlineRaw);
    expect(inlineRes.cleanedText).toBe('<story_scene>雨水顺着檐角滴落。</story_scene>\n<status>晴转雨</status>');
    expect(inlineRes.entries[0].name).toBe('阿哲');
  });

  it('merges multiple attributed/fenced blocks, tolerates trailing commas, handles missing tag, and keeps rawText intact if stripping would empty the reply', () => {
    // 1. Multiple blocks merged + attributed tag + trailing comma
    const multi = [
      '两人交换了一个短暂的眼神。',
      '<CE_INNER_VOICE version="1">',
      '{"voices":[{"name":"米拉","inner_voice":"先看他怎么接话。",},]}',
      '</CE_INNER_VOICE>',
      '```xml',
      '<ce_inner_voice>',
      '[{"name":"米拉","wants":"摸清底细"},{"name":"老周","inner_voice":"这帮年轻人真不让人省心。","move":"去门外放风"}]',
      '</ce_inner_voice>',
      '```',
    ].join('\n');
    const multiRes = extractStoryInnerVoices(multi);
    expect(multiRes.cleanedText).toBe('两人交换了一个短暂的眼神。');
    expect(multiRes.entries).toEqual([
      { name: '米拉', innerVoice: '先看他怎么接话。', wants: '摸清底细', move: '' },
      { name: '老周', innerVoice: '这帮年轻人真不让人省心。', wants: '', move: '去门外放风' },
    ]);

    // 2. Missing tag -> fast pass-through
    const plain = '港口今夜风平浪静。';
    const plainRes = extractStoryInnerVoices(plain);
    expect(plainRes).toEqual({ cleanedText: plain, entries: [], foundTag: false });

    // 3. Safety guard: whole reply mistakenly wrapped inside <ce_inner_voice> -> NEVER empty the story!
    const wrappedWhole = '<ce_inner_voice>整篇正文都被模型误塞进了标签里面。</ce_inner_voice>';
    const safeRes = extractStoryInnerVoices(wrappedWhole);
    expect(safeRes.foundTag).toBe(true);
    expect(safeRes.keptRawForSafety).toBe(true);
    expect(safeRes.cleanedText).toBe(wrappedWhole);
    expect(safeRes.entries).toEqual([]);

    // 4. Truncated unclosed trailing tag -> trims trailing broken tag while keeping prose intact
    const truncated = '灯火忽明忽暗，她停下了脚步。\n\n<ce_inner_voice>\n{"voices":[{"name":"米拉","inner_voice":"等等……';
    const truncRes = extractStoryInnerVoices(truncated);
    expect(truncRes.foundTag).toBe(true);
    expect(truncRes.cleanedText).toBe('灯火忽明忽暗，她停下了脚步。');
  });
});

describe('M28.13 engine end-to-end: story mode (0 mind calls) vs separate mode regression', () => {
  it('in mindSource="story", skips independent mind API calls, injects innerVoiceNote, strips tag before evaluate & publish, resolves existing + newly introduced characters (excluding player/mobs), and persists across reload', async () => {
    const raw = demoRaw();
    raw.entities.push(
      { id: 'mob_guard', name: '守卫甲', aliases: [], kind: 'person', static_description: '港口普通守卫', source_refs: [] },
    );
    ordinary(raw);

    const storage = makeMemStorage();
    const x = makeEngine({ mindSource: 'story' });
    (x.host as any).saveMindPlans = (snap: PersistedTurnMindPlans | null) => {
      savePersistedMindPlans(snap, 'story-user', storage);
    };
    (x.host as any).loadMindPlans = () => loadPersistedMindPlans('story-user', storage);

    await x.engine.bind(JSON.stringify(raw), { startTick: tick(0, 10, 0), mode: 'new' });
    await x.engine.reconcile('init', { allowModel: true });

    let evalSeenCandidate = '';
    x.model.on('evaluate', null, (inp: any) => {
      evalSeenCandidate = String(inp.candidate || '');
      return {
        new_entities: [
          {
            ref: 'n_det',
            name: '苏晚',
            kind: 'person',
            description: '新登场的码头私家侦探',
            quote: '苏晚压低帽檐走了过来',
            same_as: null,
          },
        ],
        present: ['mira', 'n_det', 'mob_guard'],
        player_places: ['harbor'],
        scene_entities: ['harbor', 'mira', 'n_det', 'mob_guard'],
      };
    });

    const miraVoice = '这家伙怎么每次出现都带着一身硝烟味……算了，先替他挡下风声吧。';
    const suwanVoice = '终于找到这条线的目击者了，千万别让他们察觉我在记船号。';

    x.host.addUser('Mira，前面那位穿风衣的是谁？');
    x.model.draft([
      'Mira抬眼朝栈桥尽头望去，苏晚压低帽檐走了过来，守卫甲站在远处打着哈欠。[S1]',
      '',
      '<ce_inner_voice>',
      JSON.stringify({
        voices: [
          { name: 'Mira', inner_voice: miraVoice, wants: '掩护主角脱身', move: '抢先开口打断试探' },
          { name: '苏晚', inner_voice: suwanVoice, wants: '套出昨晚船号' },
          { name: 'Traveler', inner_voice: '玩家角色绝不能被收录' },
          { name: '守卫甲', inner_voice: '泛指龙套杂兵也必须过滤' },
        ],
      }),
      '</ce_inner_voice>',
    ].join('\n'));

    expect(await x.engine.runOperation('normal'), x.engine.status.message).toBe(true);

    // 1. ZERO independent 'mind' API calls!
    const mindCalls = x.model.calls.filter((c) => c.task === 'mind');
    expect(mindCalls).toHaveLength(0);

    // 2. DraftRequest received non-empty innerVoiceNote hinting at Mira
    const draftCalls = x.model.calls.filter((c) => c.task === 'draft');
    expect(draftCalls).toHaveLength(1);
    expect(draftCalls[0].input.innerVoiceNote).toContain('<ce_inner_voice>');
    expect(draftCalls[0].input.innerVoiceNote).toContain('Mira');

    // 3. Evaluate and published chat text are 100% clean (NO <ce_inner_voice> tag)
    expect(evalSeenCandidate).not.toContain('ce_inner_voice');
    expect(evalSeenCandidate).toContain('苏晚压低帽檐走了过来');
    const publishedGm = x.host.chat[x.host.chat.length - 1];
    expect(publishedGm.role).toBe('gm');
    expect(publishedGm.text).not.toContain('ce_inner_voice');
    expect(publishedGm.text).toBe('Mira抬眼朝栈桥尽头望去，苏晚压低帽檐走了过来，守卫甲站在远处打着哈欠。[S1]');

    // 4. Both existing character (Mira) AND newly introduced turn character (苏晚) are accessible via mindPlanFor()
    const miraNote = x.engine.mindPlanFor('mira');
    expect(miraNote?.innerVoice).toBe(miraVoice);
    expect(miraNote?.wants).toBe('掩护主角脱身');
    expect(miraNote?.move).toBe('抢先开口打断试探');

    const cur = x.engine.current!;
    const suwanEntity = [...cur.index.state.runtimeEntities.values()].find((e) => e.name === '苏晚');
    expect(suwanEntity).toBeDefined();
    const suwanNote = x.engine.mindPlanFor(suwanEntity!.id);
    expect(suwanNote?.innerVoice).toBe(suwanVoice);
    expect(suwanNote?.wants).toBe('套出昨晚船号');

    // 5. Player and generic mob MUST be excluded
    expect(x.engine.mindPlanFor('mob_guard')).toBeNull();
    if (cur.index.playerId) {
      expect(x.engine.mindPlanFor(cur.index.playerId)).toBeNull();
    }

    // 6. Persisted through mind-plan-cache and survives browser refresh
    (x.engine as any).lastTurnMindPlans = null;
    expect(x.engine.mindPlanFor('mira')).toEqual(miraNote);
    expect(x.engine.mindPlanFor(suwanEntity!.id)).toEqual(suwanNote);
  });

  it('retains first-draft extracted voices when a repair draft omits <ce_inner_voice> while still sending innerVoiceNote on repair', async () => {
    const raw = demoRaw();
    ordinary(raw);
    const x = makeEngine({ mindSource: 'story', maxRepairs: 1 });
    await x.engine.bind(JSON.stringify(raw), { startTick: tick(0, 10, 0), mode: 'new' });
    await x.engine.reconcile('init', { allowModel: true });

    let evalCount = 0;
    x.model.on('evaluate', null, () => {
      evalCount++;
      if (evalCount === 1) {
        return {
          decision: 'repair',
          present: ['mira'],
          scene_entities: ['harbor', 'mira'],
          violations: [{ code: 'contradiction', quote: '坏草稿', detail: '需要改写一次', blocking: true }],
        };
      }
      return {
        decision: 'retain',
        present: ['mira'],
        scene_entities: ['harbor', 'mira'],
      };
    });

    const firstVoice = '刚才那句话差点说漏嘴，还好赶紧收住了。';
    x.host.addUser('Mira，你没事吧？');
    x.model.draft(
      `坏草稿：Mira摆摆手。\n<ce_inner_voice>{"voices":[{"name":"Mira","inner_voice":"${firstVoice}"}]}</ce_inner_voice>`,
      '修好后的草稿：Mira神色如常地点了点头。', // repair omits tag
    );

    expect(await x.engine.runOperation('normal'), x.engine.status.message).toBe(true);
    const draftCalls = x.model.calls.filter((c) => c.task === 'draft');
    expect(draftCalls).toHaveLength(2);
    expect(draftCalls[0].input.innerVoiceNote).toContain('<ce_inner_voice>');
    expect(draftCalls[1].input.innerVoiceNote).toContain('<ce_inner_voice>');
    // First-draft voices preserved as fallback
    expect(x.engine.mindPlanFor('mira')?.innerVoice).toBe(firstVoice);
    // Final published message is the repaired clean draft
    expect(x.host.chat[x.host.chat.length - 1].text).toBe('修好后的草稿：Mira神色如常地点了点头。');
  });

  it('in default mindSource="separate", omits innerVoiceNote from DraftRequest and runs independent planMinds()', async () => {
    const raw = demoRaw();
    ordinary(raw);
    const x = makeEngine(); // default mindSource === 'separate'
    await x.engine.bind(JSON.stringify(raw), { startTick: tick(0, 10, 0), mode: 'new' });
    await x.engine.reconcile('init', { allowModel: true });

    x.model.on('mind', null, () => ({
      minds: [{
        id: 'mira',
        inner_voice: '独立辅助模型生成的内心独白。',
        reads: [{ what: '对方神色紧张', surface: 'keep' }],
        wants: '保持冷静',
        move: '轻声安抚',
      }],
    }));
    x.model.on('evaluate', null, { present: ['mira'], scene_entities: ['harbor', 'mira'] });

    x.host.addUser('Mira，听我解释。');
    x.model.draft('Mira静静听完，点了点头。[SEP1]');
    expect(await x.engine.runOperation('normal'), x.engine.status.message).toBe(true);

    // Runs separate 'mind' call
    expect(x.model.calls.filter((c) => c.task === 'mind')).toHaveLength(1);
    // Does NOT pass innerVoiceNote into DraftRequest
    const draftCall = x.model.calls.find((c) => c.task === 'draft')!;
    expect(draftCall.input.innerVoiceNote).toBeUndefined();
    expect(x.engine.mindPlanFor('mira')?.innerVoice).toBe('独立辅助模型生成的内心独白。');
  });
});

describe('M28.13 StModel.generateDraft EXT_INNER_VOICE_KEY injection & cleanup', () => {
  const prevWin = (globalThis as any).window;
  const prevSt = (globalThis as any).SillyTavern;

  afterEach(() => {
    (globalThis as any).window = prevWin;
    (globalThis as any).SillyTavern = prevSt;
  });

  it('injects EXT_INNER_VOICE_KEY at depth 0 with scan=false and ALWAYS clears it in finally (including on error)', async () => {
    const calls: Array<{ key: string; value: string; pos: number; depth: number; scan: boolean; role: number }> = [];
    const active: Record<string, string> = {};
    let handler: () => Promise<string> = async () => '正文回应。';

    (globalThis as any).window = { fetch: async () => new Response('{}', { status: 200 }) };
    (globalThis as any).SillyTavern = {
      getContext: () => ({
        extension_prompt_types: { IN_PROMPT: 0, IN_CHAT: 1, BEFORE_PROMPT: 2, NONE: -1 },
        extension_prompt_roles: { SYSTEM: 0, USER: 1, ASSISTANT: 2 },
        getCurrentChatId: () => 'chat-m2813',
        chat: [],
        setExtensionPrompt: (key: string, value: string, pos: number, depth: number, scan: boolean, role: number) => {
          calls.push({ key, value, pos, depth, scan, role });
          active[key] = value;
        },
        generateQuietPrompt: async () => handler(),
      }),
    };

    const model = new StModel();
    const note = buildStoryInnerVoiceInstruction([{ name: '米拉' }]);
    let seenDuringDraft = '';
    handler = async () => {
      seenDuringDraft = active[EXT_INNER_VOICE_KEY] || '';
      return '正常正文。';
    };

    await model.generateDraft({
      engineContext: '[CANON ENGINE CONTEXT]\nTest',
      innerVoiceNote: note,
      instruction: '',
      excludeLastAssistant: false,
    });

    expect(seenDuringDraft).toBe(note);
    expect(active[EXT_INNER_VOICE_KEY]).toBe('');
    const ivCalls = calls.filter((c) => c.key === EXT_INNER_VOICE_KEY);
    expect(ivCalls).toHaveLength(2);
    expect(ivCalls[0]).toEqual({ key: EXT_INNER_VOICE_KEY, value: note, pos: 1, depth: 0, scan: false, role: 0 });
    expect(ivCalls[1]).toEqual({ key: EXT_INNER_VOICE_KEY, value: '', pos: 1, depth: 0, scan: false, role: 0 });

    // Even if generateQuietPrompt throws, EXT_INNER_VOICE_KEY MUST be cleared in finally
    calls.length = 0;
    handler = async () => { throw new Error('network boom'); };
    await expect(model.generateDraft({
      engineContext: '[CANON ENGINE CONTEXT]\nTest',
      innerVoiceNote: note,
      instruction: '',
      excludeLastAssistant: false,
    })).rejects.toThrow('network boom');
    expect(active[EXT_INNER_VOICE_KEY]).toBe('');
    const errClear = calls.filter((c) => c.key === EXT_INNER_VOICE_KEY);
    expect(errClear[errClear.length - 1]).toEqual({ key: EXT_INNER_VOICE_KEY, value: '', pos: 1, depth: 0, scan: false, role: 0 });
  });
});
