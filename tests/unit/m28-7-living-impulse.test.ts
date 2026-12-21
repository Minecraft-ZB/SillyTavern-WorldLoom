import { beforeEach, describe, expect, it } from 'vitest';
import {
  EXT_LIVING_KEY,
  LIVING_IMPULSE_BUCKETS,
  LIVING_IMPULSE_TEMPLATES,
  LIVING_MODE_DEFAULT,
  createLivingImpulseSampler,
  detectLivingSceneKind,
  extractLatestTurnTexts,
  hasExplicitOocDirective,
  normalizeLivingMode,
  resetLivingImpulseState,
  type LivingImpulseBucket,
} from '../../src/hosts/sillytavern/living-impulse';
import { ST_DEFAULTS, accountSettings } from '../../src/hosts/sillytavern/settings';
import { StModel, clearLivingPrompt, writeLivingPromptSync } from '../../src/hosts/sillytavern/st';

interface PromptCall {
  key: string;
  value: string;
  pos: number;
  depth: number;
  scan: boolean;
  role: number;
}

const promptCalls: PromptCall[] = [];
const activePrompts: Record<string, string> = {};
let mockChatId = 'chat-m287-1';
let mockChat: { is_user?: boolean; is_system?: boolean; mes?: string }[] = [];
let mockQuietHandler: () => Promise<string> = async () => '角色平稳地回应了一句。';

(globalThis as any).window = {
  fetch: async () => new Response('{}', { status: 200 }),
};

(globalThis as any).SillyTavern = {
  getContext: () => ({
    extension_prompt_types: { IN_PROMPT: 0, IN_CHAT: 1, BEFORE_PROMPT: 2, NONE: -1 },
    extension_prompt_roles: { SYSTEM: 0, USER: 1, ASSISTANT: 2 },
    getCurrentChatId: () => mockChatId,
    get chat() {
      return mockChat;
    },
    setExtensionPrompt: (key: string, value: string, pos: number, depth: number, scan: boolean, role: number) => {
      promptCalls.push({ key, value, pos, depth, scan, role });
      activePrompts[key] = value;
    },
    generateQuietPrompt: async () => mockQuietHandler(),
  }),
};

describe('M28.7 Living Impulse (zero-style-intrusion opt-in toggle)', () => {
  beforeEach(() => {
    resetLivingImpulseState();
    promptCalls.length = 0;
    for (const k of Object.keys(activePrompts)) delete activePrompts[k];
    mockChatId = 'chat-m287-1';
    mockChat = [];
    mockQuietHandler = async () => '角色平稳地回应了一句。';
  });

  it('defaults to compliant (off) with zero injection and normalizes legacy/invalid settings', () => {
    expect(LIVING_MODE_DEFAULT).toBe('compliant');
    expect(ST_DEFAULTS.livingMode).toBe('compliant');
    expect(accountSettings({}).livingMode).toBe('compliant');
    expect(accountSettings({ canonEngine: { livingMode: 'invalid' as any } }).livingMode).toBe('compliant');
    expect(accountSettings({ canonEngine: { livingMode: 'natural' } }).livingMode).toBe('natural');
    expect(normalizeLivingMode(undefined)).toBe('compliant');
    expect(normalizeLivingMode('natural')).toBe('natural');

    const sampler = createLivingImpulseSampler();
    const res = sampler.sample({
      mode: 'compliant',
      chatId: 'chat-default',
      floor: 5,
      latestUserText: '别去了，外面太危险，我拒绝你同行！',
    });
    expect(res.active).toBe(false);
    expect(res.skippedReason).toBe('compliant');
    expect(res.text).toBe('');
    expect(res.bucket).toBeUndefined();
  });

  it('silently skips injection on explicit OOC directives without consuming cooldown state', () => {
    const oocSamples = [
      '(OOC: 请把下一段快进到晚上)',
      '（OOC：这段不用写太长）',
      '[OOC: skip travel]',
      '【OOC：换个场景】',
      'OOC: 稍微放慢节奏',
      '//OOC: 保持轻松氛围',
    ];
    for (const sample of oocSamples) {
      expect(hasExplicitOocDirective(sample), `expected OOC match for "${sample}"`).toBe(true);
    }
    expect(hasExplicitOocDirective('我们正常聊起今天的计划，没有任何括号指令。')).toBe(false);
    expect(hasExplicitOocDirective('（导演：今天直接进餐厅）', '导演')).toBe(true);

    const samplerA = createLivingImpulseSampler();
    const samplerB = createLivingImpulseSampler();

    const oocRes = samplerA.sample({
      mode: 'natural',
      chatId: 'chat-ooc',
      floor: 3,
      latestUserText: '(OOC: 接下来去港口，别去了太危险)',
    });
    expect(oocRes.active).toBe(false);
    expect(oocRes.skippedReason).toBe('ooc');
    expect(oocRes.text).toBe('');
    expect(oocRes.bucket).toBeUndefined();

    // Next real conflict turn on floor 4 must match a fresh sampler that never saw the OOC turn
    const afterOoc = samplerA.sample({
      mode: 'natural',
      chatId: 'chat-ooc',
      floor: 4,
      latestUserText: '别去，这件事我一个人处理。',
    });
    const fresh = samplerB.sample({
      mode: 'natural',
      chatId: 'chat-ooc',
      floor: 4,
      latestUserText: '别去，这件事我一个人处理。',
    });
    expect(afterOoc.active).toBe(true);
    expect(afterOoc.bucket).toBe(fresh.bucket);
  });

  it('never repeats the same bucket >= 3 times consecutively across 20+ conflict rounds (cooldown guard)', () => {
    const sampler = createLivingImpulseSampler();
    const conflictPrompts = [
      '别去，外面太危险了，让我自己处理。',
      '我拒绝这个方案，你不用再劝我。',
      '今晚要不要跟我一起去旧码头看看？',
      '现在必须做出选择：留下还是立刻撤退？',
      '停手吧，这样硬拼下去只会两败俱伤。',
    ];

    for (let chatIdx = 0; chatIdx < 12; chatIdx++) {
      const chatId = `cooldown-chat-${chatIdx}`;
      const rolled: LivingImpulseBucket[] = [];
      for (let round = 1; round <= 20; round++) {
        const res = sampler.sample({
          mode: 'natural',
          chatId,
          floor: round * 2,
          latestUserText: conflictPrompts[round % conflictPrompts.length],
        });
        expect(res.active).toBe(true);
        expect(res.scene).toBe('conflict');
        expect(res.bucket).toBeDefined();
        rolled.push(res.bucket!);
      }
      expect(rolled).toHaveLength(20);
      let streak = 1;
      for (let i = 1; i < rolled.length; i++) {
        if (rolled[i] === rolled[i - 1]) {
          streak++;
        } else {
          streak = 1;
        }
        expect(streak, `chat ${chatId} hit ${streak}-streak on ${rolled[i]} at round ${i + 1}: [${rolled.join(',')}]`).toBeLessThan(3);
      }
    }

    // Over 100 conflict rounds, all 4 buckets should naturally appear without starvation
    const seen = new Set<LivingImpulseBucket>();
    for (let r = 1; r <= 100; r++) {
      const res = sampler.sample({
        mode: 'natural',
        chatId: 'distribution-check',
        floor: r,
        latestUserText: '这件事不行，我不同意你单独冒险。',
      });
      if (res.bucket) seen.add(res.bucket);
    }
    for (const b of LIVING_IMPULSE_BUCKETS) {
      expect(seen.has(b), `bucket "${b}" should appear over 100 rounds`).toBe(true);
    }
  });

  it('keeps ordinary daily turns free of conflict dice and injects only the light daily hint', () => {
    const dailyMessages = [
      '今天天气真好，我泡了两杯热茶放在桌上。',
      '我把外套挂在门边，顺手翻开昨晚看到一半的旧书。',
      '午饭吃面条吧，吃完去巷口散散步。',
      '窗外开始下小雨了，屋里安静地听着雨声写笔记。',
      '早上好，昨晚睡得还习惯吗？',
    ];
    const sampler = createLivingImpulseSampler();
    for (let i = 0; i < dailyMessages.length; i++) {
      expect(detectLivingSceneKind(dailyMessages[i], '她微笑着把茶杯推了过来。')).toBe('daily');
      const res = sampler.sample({
        mode: 'natural',
        chatId: 'chat-daily',
        floor: i + 1,
        latestUserText: dailyMessages[i],
        previousGmText: '她微笑着把茶杯推了过来。',
      });
      expect(res.active).toBe(true);
      expect(res.scene).toBe('daily');
      expect(res.bucket).toBeUndefined();
      expect(res.text).toBe(LIVING_IMPULSE_TEMPLATES.daily);
    }
  });

  it('reproduces identical picks deterministically on same floor and after deleting later floors', () => {
    const sampler = createLivingImpulseSampler();
    const chatId = 'chat-rollback';
    const userLine = '太危险了，你留在这里，别跟着我过去。';

    const firstRun: Record<number, LivingImpulseBucket> = {};
    for (const floor of [2, 4, 6, 8, 10, 12]) {
      const r = sampler.sample({ mode: 'natural', chatId, floor, rerollSalt: 0, latestUserText: userLine });
      expect(r.bucket).toBeDefined();
      firstRun[floor] = r.bucket!;
    }

    // Same-floor repair (`commit: false`) preserves exact pick
    const repairPick = sampler.sample({
      mode: 'natural',
      chatId,
      floor: 12,
      rerollSalt: 0,
      latestUserText: userLine,
      commit: false,
    });
    expect(repairPick.bucket).toBe(firstRun[12]);

    // dryRun must return empty and leave history completely untouched
    const dry = sampler.sample({
      mode: 'natural',
      chatId,
      floor: 14,
      rerollSalt: 0,
      latestUserText: userLine,
      dryRun: true,
    });
    expect(dry.active).toBe(false);
    expect(dry.skippedReason).toBe('dry_run');
    expect(dry.text).toBe('');

    // Simulate deleting floors 7..12 and replaying from floor 6 onward: must reproduce 6, 8, 10, 12 identically!
    for (const floor of [6, 8, 10, 12]) {
      const replayed = sampler.sample({ mode: 'natural', chatId, floor, rerollSalt: 0, latestUserText: userLine });
      expect(replayed.bucket, `floor ${floor} mismatch after delete-floor rollback`).toBe(firstRun[floor]);
    }

    // Explicit rerollSalt varies the seed cleanly while still obeying < floor cooldown
    const altPicks = new Set<LivingImpulseBucket>();
    for (let salt = 0; salt < 12; salt++) {
      const r = sampler.sample({ mode: 'natural', chatId, floor: 12, rerollSalt: salt, latestUserText: userLine });
      if (r.bucket) altPicks.add(r.bucket);
    }
    expect(altPicks.size).toBeGreaterThanOrEqual(2);
  });

  it('enforces zero prose-style intrusion across every injected template (<= 80 chars, <= 2 lines, 0 forbidden words)', () => {
    const forbiddenWords = ['顿', '半秒', '布料', '电弧', '文风', '活人感', '反差'];
    const entries = Object.entries(LIVING_IMPULSE_TEMPLATES);
    expect(entries).toHaveLength(5);

    for (const [key, tpl] of entries) {
      expect(tpl.length, `template "${key}" length ${tpl.length} exceeds 80`).toBeLessThanOrEqual(80);
      expect([...tpl].length, `template "${key}" codepoint length exceeds 80`).toBeLessThanOrEqual(80);
      const lines = tpl.split(/\r?\n/).filter((l) => l.trim().length > 0);
      expect(lines.length, `template "${key}" must stay <= 2 lines`).toBeLessThanOrEqual(2);
      for (const word of forbiddenWords) {
        expect(tpl, `template "${key}" must not contain style word "${word}"`).not.toContain(word);
      }
    }
  });

  it('wires EXT_LIVING_KEY independently from EXT_PROMPT_KEY in StModel.generateDraft and always cleans up', async () => {
    const model = new StModel();

    // 1. Default compliant mode -> zero injection
    mockChat = [{ is_user: true, mes: '别去，太危险了，不准跟着我！' }];
    let seenDuringDraft = '';
    mockQuietHandler = async () => {
      seenDuringDraft = activePrompts[EXT_LIVING_KEY] ?? '';
      return '好的，我留在原地。';
    };
    await model.generateDraft({
      engineContext: '[CANON ENGINE CONTEXT]\nTest context',
      instruction: '',
      excludeLastAssistant: false,
    });
    expect(seenDuringDraft).toBe('');
    expect(activePrompts[EXT_LIVING_KEY]).toBe('');

    // 2. Natural mode on conflict turn -> injects into EXT_LIVING_KEY (IN_CHAT depth 1 SYSTEM, scan=false) & cleans up
    model.livingMode = () => 'natural';
    promptCalls.length = 0;
    let seenPromptSlotDuringDraft = '';
    mockQuietHandler = async () => {
      seenDuringDraft = activePrompts[EXT_LIVING_KEY] ?? '';
      seenPromptSlotDuringDraft = activePrompts['canon_engine_context'] ?? '';
      return '她没有退让，径直挡在门口。';
    };
    await model.generateDraft({
      engineContext: '[CANON ENGINE CONTEXT]\nClean context',
      instruction: '',
      excludeLastAssistant: false,
    });
    expect(Object.values(LIVING_IMPULSE_TEMPLATES).slice(0, 4)).toContain(seenDuringDraft);
    expect(seenPromptSlotDuringDraft).not.toContain(seenDuringDraft);
    expect(activePrompts[EXT_LIVING_KEY]).toBe('');

    const livingSetCall = promptCalls.find((c) => c.key === EXT_LIVING_KEY && c.value.length > 0);
    expect(livingSetCall).toBeDefined();
    expect(livingSetCall!.pos).toBe(1); // IN_CHAT
    expect(livingSetCall!.depth).toBe(1);
    expect(livingSetCall!.scan).toBe(false);
    expect(livingSetCall!.role).toBe(0); // SYSTEM

    // 3. Error during generation MUST still clear EXT_LIVING_KEY in finally
    mockChat = [{ is_user: true, mes: '泡杯热茶坐下来休息吧。' }];
    mockQuietHandler = async () => {
      seenDuringDraft = activePrompts[EXT_LIVING_KEY] ?? '';
      throw new Error('simulated network error');
    };
    await expect(
      model.generateDraft({
        engineContext: '[CANON ENGINE CONTEXT]\nClean context',
        instruction: '',
        excludeLastAssistant: false,
      }),
    ).rejects.toThrow('simulated network error');
    expect(seenDuringDraft).toBe(LIVING_IMPULSE_TEMPLATES.daily);
    expect(activePrompts[EXT_LIVING_KEY]).toBe('');

    // 4. OOC message in natural mode -> zero injection
    mockChat = [{ is_user: true, mes: '(OOC: 请直接跳到明天早晨，别去纠结细节)' }];
    mockQuietHandler = async () => {
      seenDuringDraft = activePrompts[EXT_LIVING_KEY] ?? '';
      return '次日清晨。';
    };
    await model.generateDraft({
      engineContext: '[CANON ENGINE CONTEXT]\nClean context',
      instruction: '',
      excludeLastAssistant: false,
    });
    expect(seenDuringDraft).toBe('');
    expect(activePrompts[EXT_LIVING_KEY]).toBe('');

    // 5. Direct sync write & clear helper (used on chat change / switch off)
    expect(writeLivingPromptSync(LIVING_IMPULSE_TEMPLATES.daily)).toBe(true);
    expect(activePrompts[EXT_LIVING_KEY]).toBe(LIVING_IMPULSE_TEMPLATES.daily);
    await clearLivingPrompt();
    expect(activePrompts[EXT_LIVING_KEY]).toBe('');

    // 6. extractLatestTurnTexts respects excludeLastAssistant for swipe/regenerate floor stability
    const turn = extractLatestTurnTexts(
      [
        { is_user: false, mes: '开场白' },
        { is_user: true, mes: '别去，我自己解决。' },
        { is_user: false, mes: '上一版草稿' },
      ],
      true,
    );
    expect(turn.floor).toBe(2);
    expect(turn.latestUserText).toBe('别去，我自己解决。');
    expect(turn.previousGmText).toBe('开场白');
  });
});
