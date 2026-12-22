import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  StModel,
  gen,
  isCanonDraftMessages,
  promptReadyFirst,
  promptReadyLast,
} from '../../src/hosts/sillytavern/st';
import { HoraeAdapter } from '../../src/hosts/sillytavern/horae';
import { hasPromptEvidence } from '../../src/hosts/sillytavern/prompt-evidence';

/* eslint-disable @typescript-eslint/no-explicit-any */

describe('M28.13d draft prompt concurrency isolation (third-party generateRaw vs gen.draft)', () => {
  const prevWin = (globalThis as any).window;
  const prevSt = (globalThis as any).SillyTavern;
  const prevExcluded = HoraeAdapter.excluded;
  const prevCheckRecall = gen.checkRecall;

  let quietHandler: () => Promise<string>;

  beforeEach(() => {
    gen.draft = null;
    gen.raw = null;
    gen.lastDraftPrompt = null;
    gen.lastDraftReasoning = '';
    gen.lastDraftInfo = null;
    gen.checkRecall = undefined;
    HoraeAdapter.excluded = false;
    quietHandler = async () => '正常故事草稿。';

    (globalThis as any).window = {
      fetch: async () => new Response('{}', { status: 200 }),
    };
    (globalThis as any).SillyTavern = {
      getContext: () => ({
        extension_prompt_types: { IN_PROMPT: 0, IN_CHAT: 1, BEFORE_PROMPT: 2, NONE: -1 },
        extension_prompt_roles: { SYSTEM: 0, USER: 1, ASSISTANT: 2 },
        getCurrentChatId: () => 'chat-m2813d',
        chat: [],
        setExtensionPrompt: () => {},
        generateQuietPrompt: async () => quietHandler(),
      }),
    };
  });

  afterEach(() => {
    gen.draft = null;
    gen.raw = null;
    gen.checkRecall = prevCheckRecall;
    HoraeAdapter.excluded = prevExcluded;
    (globalThis as any).window = prevWin;
    (globalThis as any).SillyTavern = prevSt;
  });

  it('isCanonDraftMessages supports string and array-part content and excludes [CANON_ENGINE_TASK: prompts', () => {
    expect(isCanonDraftMessages([
      { role: 'system', content: '[CANON ENGINE CONTEXT]\nACTUAL FACTS: harbor open' },
    ])).toBe(true);

    expect(isCanonDraftMessages([
      {
        role: 'system',
        content: [
          { type: 'text', text: 'Preset header' },
          { type: 'text', text: '[CANON ENGINE CONTEXT]\nACTUAL FACTS: harbor open' },
        ],
      },
    ])).toBe(true);

    // Internal tasks that quote [CANON ENGINE CONTEXT inside their payload are NEVER main story drafts
    expect(isCanonDraftMessages([
      { role: 'system', content: '[CANON_ENGINE_TASK:evaluate]\nReview the reply.' },
      { role: 'user', content: 'INPUT:\n{"retrieved_context":"[CANON ENGINE CONTEXT] ..."}' },
    ])).toBe(false);

    // Third-party plugin prompts (e.g. image/translation generateRaw)
    expect(isCanonDraftMessages([
      { role: 'system', content: 'You are an illustration prompt generator.' },
      { role: 'user', content: 'Generate tags for the last scene.' },
    ])).toBe(false);
  });

  it('Scenario 1: protects captured Canon draft from concurrent third-party generateRaw (e.g. image plugin) and never mutates third-party chat under HoraeAdapter.excluded', async () => {
    const model = new StModel();
    const recallText = '\n\n[本轮语义补充检索]\n- 旧港仓库昨夜曾发生失窃案';
    const engineContext = `[CANON ENGINE CONTEXT]\nACTUAL FACTS: harbor quiet${recallText}`;

    const recallChecks: any[] = [];
    gen.checkRecall = (msgs) => { recallChecks.push(msgs); };
    HoraeAdapter.excluded = true;

    const thirdPartyChat: any[] = [
      { role: 'system', content: 'Generate a concise image prompt for the scene.' },
      { role: 'user', content: 'Harbor at dusk.' },
    ];
    const thirdPartyInjected = { role: 'system', content: 'Extra style tag injected by third-party extension.' };

    quietHandler = async () => {
      // 1) Real Canon story draft triggers promptReadyFirst + promptReadyLast
      const canonEvent = {
        dryRun: false,
        chat: [
          { role: 'system', content: 'Main story system prompt' },
          { role: 'system', content: engineContext },
          { role: 'user', content: '我们去旧港仓库看看。' },
        ],
      };
      promptReadyFirst(canonEvent);
      promptReadyLast(canonEvent);

      // 2) While waiting for the story model response, a concurrent third-party plugin fires generateRaw
      const pluginEvent = { dryRun: false, chat: thirdPartyChat };
      promptReadyFirst(pluginEvent);
      thirdPartyChat.push(thirdPartyInjected);
      promptReadyLast(pluginEvent);

      return '雾气笼罩着旧港仓库的铁门。';
    };

    const reply = await model.generateDraft({
      engineContext,
      requiredEvidence: recallText,
      instruction: '',
      excludeLastAssistant: false,
    });

    // Draft succeeds without false `capacity` error!
    expect(reply).toBe('雾气笼罩着旧港仓库的铁门。');
    expect(gen.lastDraftPrompt).toBeTruthy();
    expect(hasPromptEvidence(gen.lastDraftPrompt!, recallText)).toBe(true);
    expect(isCanonDraftMessages(gen.lastDraftPrompt!)).toBe(true);

    // checkRecall was invoked ONLY once (for the Canon draft, never for the third-party request)
    expect(recallChecks).toHaveLength(1);
    expect(isCanonDraftMessages(recallChecks[0])).toBe(true);

    // Third-party chat was NOT spliced or mutated even though HoraeAdapter.excluded === true!
    expect(thirdPartyChat).toContain(thirdPartyInjected);
    expect(thirdPartyChat).toHaveLength(3);
  });

  it('Scenario 2: handles race where third-party generateRaw fires BEFORE the real Canon draft, then locks onto the real Canon draft', async () => {
    const model = new StModel();
    const recallText = '\n\n[本轮语义补充检索]\n- 码头灯塔昨夜熄灭';
    const engineContext = `[CANON ENGINE CONTEXT]\nACTUAL FACTS: fog rolling in${recallText}`;

    const recallChecks: any[] = [];
    gen.checkRecall = (msgs) => { recallChecks.push(msgs); };

    quietHandler = async () => {
      // 1) Third-party plugin races ahead right after gen.draft initializes
      const earlyPlugin = {
        dryRun: false,
        chat: [{ role: 'system', content: 'Translate last turn to English.' }],
      };
      promptReadyFirst(earlyPlugin);
      promptReadyLast(earlyPlugin);
      expect(gen.draft?.capturedHasCanon).toBe(false);

      // 2) Real Canon story draft arrives a few milliseconds later -> takes over & locks capturedHasCanon = true!
      const canonEvent = {
        dryRun: false,
        chat: [
          { role: 'system', content: engineContext },
          { role: 'user', content: '抬头看向灯塔。' },
        ],
      };
      promptReadyFirst(canonEvent);
      promptReadyLast(canonEvent);
      expect(gen.draft?.capturedHasCanon).toBe(true);

      // 3) Another late third-party plugin fires while streaming -> ignored!
      const latePlugin = {
        dryRun: false,
        chat: [{ role: 'system', content: 'Another image prompt request.' }],
      };
      promptReadyFirst(latePlugin);
      promptReadyLast(latePlugin);

      return '灯塔顶端一片漆黑，只有海风呼啸。';
    };

    const reply = await model.generateDraft({
      engineContext,
      requiredEvidence: recallText,
      instruction: '',
      excludeLastAssistant: false,
    });

    expect(reply).toBe('灯塔顶端一片漆黑，只有海风呼啸。');
    expect(gen.lastDraftPrompt).toBeTruthy();
    expect(hasPromptEvidence(gen.lastDraftPrompt!, recallText)).toBe(true);
    expect(isCanonDraftMessages(gen.lastDraftPrompt!)).toBe(true);
    // Only the real Canon draft triggered checkRecall
    expect(recallChecks).toHaveLength(1);
    expect(isCanonDraftMessages(recallChecks[0])).toBe(true);
  });

  it('Scenario 3: still catches genuine Context-Size truncation when SillyTavern drops [CANON ENGINE CONTEXT]', async () => {
    const model = new StModel();
    const recallText = '\n\n[本轮语义补充检索]\n- 关键线索';
    const engineContext = `[CANON ENGINE CONTEXT]\nACTUAL FACTS: test${recallText}`;

    // Case 3a: truncated prompt loses requiredEvidence -> throws capacity error
    quietHandler = async () => {
      const truncated = {
        dryRun: false,
        chat: [{ role: 'user', content: '你好。' }],
      };
      promptReadyFirst(truncated);
      promptReadyLast(truncated);
      return '一段脱离上下文的回复。';
    };

    await expect(model.generateDraft({
      engineContext,
      requiredEvidence: recallText,
      instruction: '',
      excludeLastAssistant: false,
    })).rejects.toMatchObject({ kind: 'capacity' });
    expect(gen.lastDraftPrompt).toEqual([{ role: 'user', content: '你好。' }]);

    // Case 3b: no requiredEvidence, truncated prompt dropped [CANON ENGINE CONTEXT -> STILL throws capacity error
    await expect(model.generateDraft({
      engineContext: '[CANON ENGINE CONTEXT]\nACTUAL FACTS: test',
      instruction: '',
      excludeLastAssistant: false,
    })).rejects.toMatchObject({ kind: 'capacity' });
  });
});
