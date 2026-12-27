import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MIND_REUSE_NATIVE,
  DEFAULT_SETTINGS,
  detectNativeInnerVoiceSupport,
  extractNativeInnerVoicesFromDraft,
  extractNativeInnerVoicesFromMvuState,
  extractStoryInnerVoices,
  normalizeMindNativeHints,
  parseNativeInnerVoiceHints,
  type PersistedTurnMindPlans,
} from '../../src/core';
import { ST_DEFAULTS, accountSettings } from '../../src/hosts/sillytavern/settings';
import {
  loadPersistedMindPlans,
  savePersistedMindPlans,
} from '../../src/hosts/sillytavern/mind-plan-cache';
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

describe('M28.13b settings & pure native inner-voice parsers (strictly read-only)', () => {
  it('defaults mindReuseNative=true, mindNativeHints="" and sanitizes custom hints safely', () => {
    expect(DEFAULT_MIND_REUSE_NATIVE).toBe(true);
    expect(DEFAULT_SETTINGS.mindReuseNative).toBe(true);
    expect(DEFAULT_SETTINGS.mindNativeHints).toBe('');
    expect(ST_DEFAULTS.mindReuseNative).toBe(true);
    expect(ST_DEFAULTS.mindNativeHints).toBe('');

    expect(normalizeMindNativeHints('  mind_box, 潜台词  ')).toBe('mind_box, 潜台词');
    expect(normalizeMindNativeHints('a'.repeat(250)).length).toBe(200);

    const bag: { canonEngine?: any } = {
      canonEngine: { mindReuseNative: false, mindNativeHints: '  <mind_box>，潜台词  ' },
    };
    const norm = accountSettings(bag);
    expect(norm.mindReuseNative).toBe(false);
    expect(norm.mindNativeHints).toBe('<mind_box>，潜台词');

    // parseNativeInnerVoiceHints splits by delimiters, strips angle brackets, drops reserved tags, and caps at 12
    const parsed = parseNativeInnerVoiceHints(
      'mind_box, 潜台词、内心OS; think；thinking analysis reasoning story_driver combat_driver story_scene selection script style iframe ce_inner_voice <voice_note> 暗语',
    );
    expect(parsed).toEqual(['mind_box', '潜台词', '内心OS', 'voice_note', '暗语']);

    const many = parseNativeInnerVoiceHints(
      Array.from({ length: 20 }, (_, i) => `hint_${i + 1}`).join(', '),
    );
    expect(many).toHaveLength(12);
  });

  it('extracts multi-character MVU <UpdateVariable><JSONPatch> (including [value, comment] tuples & legacy _.set) without mutating source text', () => {
    const mvuDraft = [
      '雨丝敲打着廊檐，苏晚合上折扇，陆沉站在台阶下未动声色。',
      '<UpdateVariable>',
      '<JSONPatch>',
      '```json',
      '[',
      '  {"op":"replace","path":"/角色/苏晚/内心想法","value":"这一步走得太险，但我不能在他面前露出半点动摇。"},',
      '  {"op":"add","path":"/角色/陆沉/内心想法","value":["她袖口沾了渡口泥点，肯定刚去过仓库。","当前心声"]},',
      '  {"op":"replace","path":"/角色/林青/状态/内心想法","value":"先看他们俩谁先开口吧。"},',
      '  {"op":"replace","path":"/玩家/内心想法","value":"玩家路径必须被过滤"},',
      ']',
      '```',
      '</JSONPatch>',
      '</UpdateVariable>',
    ].join('\n');

    const det = detectNativeInnerVoiceSupport({ recentGmTexts: [mvuDraft] });
    expect(det).toEqual({ detected: true, source: 'jsonpatch', sampleCount: 3 });

    const extracted = extractNativeInnerVoicesFromDraft(mvuDraft);
    expect(extracted).toEqual([
      { name: '苏晚', innerVoice: '这一步走得太险，但我不能在他面前露出半点动摇。', wants: '', move: '' },
      { name: '陆沉', innerVoice: '她袖口沾了渡口泥点，肯定刚去过仓库。', wants: '', move: '' },
      { name: '林青', innerVoice: '先看他们俩谁先开口吧。', wants: '', move: '' },
    ]);

    // extractStoryInnerVoices NEVER touches <UpdateVariable>/<JSONPatch>
    const ceStrip = extractStoryInnerVoices(mvuDraft);
    expect(ceStrip.foundTag).toBe(false);
    expect(ceStrip.cleanedText).toBe(mvuDraft);

    // Legacy MVU _.set() support (dot & bracket paths, tuple literal)
    const legacyMvu = [
      '庭院里静悄悄的。',
      '<UpdateVariable>',
      `_.set('角色.苏晚.内心想法', '得尽快把账本交出去。');`,
      `_.set("角色['陆沉']['内心想法']", ["这地方不太对劲。", "备注"]);`,
      '</UpdateVariable>',
    ].join('\n');
    expect(detectNativeInnerVoiceSupport({ recentGmTexts: [legacyMvu] })).toEqual({
      detected: true,
      source: 'jsonpatch',
      sampleCount: 2,
    });
    expect(extractNativeInnerVoicesFromDraft(legacyMvu).map((x) => [x.name, x.innerVoice])).toEqual([
      ['苏晚', '得尽快把账本交出去。'],
      ['陆沉', '这地方不太对劲。'],
    ]);
  });

  it('extracts from standalone XML thought tags and customHints tags/fields, plus MVU stat_data with cycle safety', () => {
    const xmlReply = [
      '长廊灯火摇曳。',
      '<inner_thought>',
      '- 沈明：他比我想的更沉得住气，看来不能用老办法试探了。',
      '【叶青】别光顾着看账本，门外脚步声越来越近了……',
      '</inner_thought>',
    ].join('\n');
    expect(detectNativeInnerVoiceSupport({ recentGmTexts: [xmlReply] })).toEqual({
      detected: true,
      source: 'xml_tag',
      sampleCount: 2,
    });
    expect(extractNativeInnerVoicesFromDraft(xmlReply).map((x) => x.name)).toEqual(['沈明', '叶青']);

    // Custom XML tag via customHints
    const customTagReply = '风声渐紧。\n<mind_box>{"白羽":"钥匙还在我袖袋里，可不能掉出去。"}</mind_box>';
    expect(detectNativeInnerVoiceSupport({ recentGmTexts: [customTagReply] }).detected).toBe(false);
    expect(detectNativeInnerVoiceSupport({ recentGmTexts: [customTagReply], customHints: 'mind_box, 潜台词' })).toEqual({
      detected: true,
      source: 'xml_tag',
      sampleCount: 1,
    });
    expect(extractNativeInnerVoicesFromDraft(customTagReply, { customHints: 'mind_box, 潜台词' })[0]).toEqual({
      name: '白羽',
      innerVoice: '钥匙还在我袖袋里，可不能掉出去。',
      wants: '',
      move: '',
    });

    // MVU stat_data extraction (including [value, comment] & cyclic object safety)
    const cyclic: any = {
      _meta: { version: 1 },
      世界: { 当前时间: '21:30' },
      角色: {
        苏晚: { 好感: [60, '信任'], 内心想法: ['他刚才替我挡了一下，这个人情我记住了。', '本轮心声'] },
        陆沉: { 状态: { 内心独白: '再晚一步就要误船了。' } },
      },
    };
    cyclic.self = cyclic;
    const mvuEntries = extractNativeInnerVoicesFromMvuState(cyclic);
    expect(mvuEntries.map((x) => [x.name, x.innerVoice])).toEqual([
      ['苏晚', '他刚才替我挡了一下，这个人情我记住了。'],
      ['陆沉', '再晚一步就要误船了。'],
    ]);
    expect(detectNativeInnerVoiceSupport({ mvuStatData: cyclic })).toEqual({
      detected: true,
      source: 'mvu_stat',
      sampleCount: 2,
    });
  });

  it('extracts explicit inner-voice fields inside <status> while STRICTLY refusing ordinary third-person action/status summaries (anti-false-positive)', () => {
    // 1. Plain action/status summary <status> WITHOUT explicit inner-voice label -> MUST return detected: false!
    const plainStatus = [
      '夜班交接完毕，大厅灯光调暗了一半。',
      '<status>',
      '【当前时间】23:10 | 【地点】值班大厅',
      '【人物状态】',
      '- 守夜队长：收起担忧，提醒众人夜班防位照常就绪。',
      '- 医疗官：核对完药箱清单后回到后勤室待命。',
      '</status>',
    ].join('\n');
    expect(extractNativeInnerVoicesFromDraft(plainStatus)).toEqual([]);
    expect(detectNativeInnerVoiceSupport({ recentGmTexts: [plainStatus] })).toEqual({
      detected: false,
      sampleCount: 0,
    });

    // 2. <status> WITH explicit inner-voice field labels (multi-line with attr lines + inline custom hint)
    const statusWithVoices = [
      '两人并肩走出码头。',
      '<status>',
      '【林青】',
      '状态：轻伤',
      '心情：表面平静',
      '衣着：深灰长外套',
      '内心想法：伤势得赶紧处理，别让他看出来。',
      '- 苏晚 | 潜台词：他走路姿势怪怪的，肯定在硬撑。',
      '</status>',
    ].join('\n');
    expect(detectNativeInnerVoiceSupport({ recentGmTexts: [statusWithVoices], customHints: '潜台词' })).toEqual({
      detected: true,
      source: 'status_field',
      sampleCount: 2,
    });
    expect(extractNativeInnerVoicesFromDraft(statusWithVoices, { customHints: '潜台词' })).toEqual([
      { name: '林青', innerVoice: '伤势得赶紧处理，别让他看出来。', wants: '', move: '' },
      { name: '苏晚', innerVoice: '他走路姿势怪怪的，肯定在硬撑。', wants: '', move: '' },
    ]);
  });
});

describe('M28.13b engine end-to-end native reuse routing, anti-false-positive, and opt-out', () => {
  it('reuses native MVU <JSONPatch> inner voices automatically: 0 mind calls, NO innerVoiceNote injected, original <UpdateVariable> preserved verbatim, and mindPlanFor + cache populated', async () => {
    const raw = demoRaw();
    raw.entities.push(
      { id: 'npc_partner', name: '苏晚', aliases: [], kind: 'person', static_description: '沉稳搭档', source_refs: [] },
      { id: 'mob_guard', name: '守卫甲', aliases: [], kind: 'person', static_description: '港口守卫', source_refs: [] },
    );
    ordinary(raw);

    const storage = makeMemStorage();
    const x = makeEngine({ mindSource: 'story', mindReuseNative: true });
    (x.host as any).saveMindPlans = (snap: PersistedTurnMindPlans | null) => {
      savePersistedMindPlans(snap, 'mvu-user', storage);
    };
    (x.host as any).loadMindPlans = () => loadPersistedMindPlans('mvu-user', storage);

    // Seed prior GM greeting that already contains native MVU <UpdateVariable><JSONPatch> with 内心想法
    x.host.chat[0].text = [
      '雾气笼罩着旧港栈桥，Mira与苏晚正在检查货箱。',
      '<UpdateVariable>',
      '<JSONPatch>',
      '[{"op":"replace","path":"/角色/Mira/内心想法","value":"这一批药品来得太匆忙，我得亲自核对封条。"}]',
      '</JSONPatch>',
      '</UpdateVariable>',
    ].join('\n');

    await x.engine.bind(JSON.stringify(raw), { startTick: tick(0, 10, 0), mode: 'new' });
    await x.engine.reconcile('init', { allowModel: true });

    x.model.on('evaluate', null, {
      present: ['mira', 'npc_partner', 'mob_guard'],
      player_places: ['harbor'],
      scene_entities: ['harbor', 'mira', 'npc_partner', 'mob_guard'],
    });

    const miraTurnVoice = '他脸色比刚才白了不少，等会儿一定得拦住他别再硬撑。';
    const suwanTurnVoice = '栈桥东头有人影一闪而过，我先不动声色把退路看好。';
    const fullMvuReply = [
      'Mira合上药箱卡扣，苏晚不动声色地退后半步挡住风口，守卫甲在灯柱旁打了个哈欠。[MVU1]',
      '<UpdateVariable>',
      '<JSONPatch>',
      JSON.stringify([
        { op: 'replace', path: '/角色/Mira/内心想法', value: [miraTurnVoice, '本轮心声'] },
        { op: 'replace', path: '/角色/苏晚/内心想法', value: suwanTurnVoice },
        { op: 'replace', path: '/角色/Traveler/内心想法', value: '玩家绝不入库' },
        { op: 'replace', path: '/角色/守卫甲/内心想法', value: '杂兵绝不入库' },
      ]),
      '</JSONPatch>',
      '</UpdateVariable>',
    ].join('\n');

    x.host.addUser('Mira，苏晚，货箱检查完了吗？');
    x.model.draft(fullMvuReply);
    expect(await x.engine.runOperation('normal'), x.engine.status.message).toBe(true);

    // 1. ZERO independent 'mind' calls!
    expect(x.model.calls.filter((c) => c.task === 'mind')).toHaveLength(0);

    // 2. Native support detected -> DraftRequest.innerVoiceNote is completely UNDEFINED (zero duplicate prompt!)
    const draftCall = x.model.calls.find((c) => c.task === 'draft')!;
    expect(draftCall.input.innerVoiceNote).toBeUndefined();

    // 3. Published GM text preserves <UpdateVariable><JSONPatch> 100% verbatim!
    const published = x.host.chat[x.host.chat.length - 1];
    expect(published.text).toBe(fullMvuReply);

    // 4. Extracted inner voices populate mindPlanFor() for Mira & 苏晚 (excluding player & generic mob) and survive reload
    expect(x.engine.mindPlanFor('mira')?.innerVoice).toBe(miraTurnVoice);
    expect(x.engine.mindPlanFor('npc_partner')?.innerVoice).toBe(suwanTurnVoice);
    expect(x.engine.mindPlanFor('mob_guard')).toBeNull();
    if (x.engine.current?.index.playerId) {
      expect(x.engine.mindPlanFor(x.engine.current.index.playerId)).toBeNull();
    }

    (x.engine as any).lastTurnMindPlans = null;
    expect(x.engine.mindPlanFor('mira')?.innerVoice).toBe(miraTurnVoice);
    expect(x.engine.mindPlanFor('npc_partner')?.innerVoice).toBe(suwanTurnVoice);
  });

  it('detects native support via host.nativeMvuState() even when prior text lacks <JSONPatch>', async () => {
    const raw = demoRaw();
    ordinary(raw);
    const x = makeEngine({ mindSource: 'story', mindReuseNative: true });
    (x.host as any).nativeMvuState = () => ({
      角色: { Mira: { 内心想法: ['先观察一下港口动静。', '初始'] } },
    });

    await x.engine.bind(JSON.stringify(raw), { startTick: tick(0, 10, 0), mode: 'new' });
    await x.engine.reconcile('init', { allowModel: true });
    x.model.on('evaluate', null, { present: ['mira'], scene_entities: ['harbor', 'mira'] });

    x.host.addUser('Mira，出发吧。');
    x.model.draft('Mira点了点头。\n<UpdateVariable><JSONPatch>[{"op":"replace","path":"/角色/Mira/内心想法","value":"这一趟务必要小心。"}]</JSONPatch></UpdateVariable>');
    expect(await x.engine.runOperation('normal'), x.engine.status.message).toBe(true);

    const draftCall = x.model.calls.find((c) => c.task === 'draft')!;
    expect(draftCall.input.innerVoiceNote).toBeUndefined();
    expect(x.engine.mindPlanFor('mira')?.innerVoice).toBe('这一趟务必要小心。');
  });

  it('does NOT misclassify a plain <status> summary as native inner voices: still injects <ce_inner_voice> and strips only <ce_inner_voice>', async () => {
    const raw = demoRaw();
    ordinary(raw);
    const x = makeEngine({ mindSource: 'story', mindReuseNative: true });
    x.host.chat[0].text = [
      '港口夜班交接完毕。',
      '<status>',
      '【人物状态】',
      '- Mira：收起担忧，提醒众人夜班防位照常就绪。',
      '</status>',
    ].join('\n');

    await x.engine.bind(JSON.stringify(raw), { startTick: tick(0, 10, 0), mode: 'new' });
    await x.engine.reconcile('init', { allowModel: true });
    x.model.on('evaluate', null, { present: ['mira'], scene_entities: ['harbor', 'mira'] });

    x.host.addUser('Mira，今晚辛苦了。');
    x.model.draft([
      'Mira摆了摆手，示意不必客气。',
      '<status>',
      '【人物状态】',
      '- Mira：整理好值班记录后准备休息。',
      '</status>',
      '<ce_inner_voice>{"voices":[{"name":"Mira","inner_voice":"嘴上说没事，其实后背伤口还在隐隐作痛。"}]}</ce_inner_voice>',
    ].join('\n'));
    expect(await x.engine.runOperation('normal'), x.engine.status.message).toBe(true);

    // Plain <status> did NOT trigger false native reuse -> innerVoiceNote WAS injected!
    const draftCall = x.model.calls.find((c) => c.task === 'draft')!;
    expect(draftCall.input.innerVoiceNote).toContain('<ce_inner_voice>');

    // Published text preserves <status> 100% intact while stripping <ce_inner_voice>
    const published = x.host.chat[x.host.chat.length - 1].text;
    expect(published).toContain('<status>');
    expect(published).toContain('整理好值班记录后准备休息');
    expect(published).not.toContain('ce_inner_voice');
    expect(x.engine.mindPlanFor('mira')?.innerVoice).toBe('嘴上说没事，其实后背伤口还在隐隐作痛。');
  });

  it('still injects <ce_inner_voice> when mindReuseNative=false even if card has MVU <JSONPatch>', async () => {
    const raw = demoRaw();
    ordinary(raw);
    const x = makeEngine({ mindSource: 'story', mindReuseNative: false });
    x.host.chat[0].text = '开场。\n<UpdateVariable><JSONPatch>[{"op":"replace","path":"/角色/Mira/内心想法","value":"原生心声"}]</JSONPatch></UpdateVariable>';

    await x.engine.bind(JSON.stringify(raw), { startTick: tick(0, 10, 0), mode: 'new' });
    await x.engine.reconcile('init', { allowModel: true });
    x.model.on('evaluate', null, { present: ['mira'], scene_entities: ['harbor', 'mira'] });

    x.host.addUser('Mira，看这边。');
    x.model.draft('Mira转过身来。\n<ce_inner_voice>{"voices":[{"name":"Mira","inner_voice":"走专属标签的心里话。"}]}</ce_inner_voice>');
    expect(await x.engine.runOperation('normal'), x.engine.status.message).toBe(true);

    const draftCall = x.model.calls.find((c) => c.task === 'draft')!;
    expect(draftCall.input.innerVoiceNote).toContain('<ce_inner_voice>');
    expect(x.engine.mindPlanFor('mira')?.innerVoice).toBe('走专属标签的心里话。');
  });
});
