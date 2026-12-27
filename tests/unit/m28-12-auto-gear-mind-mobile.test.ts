import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  WorldIndex,
  baseKey,
  reduce,
  type CampaignData,
  type CanonPack,
  type LedgerRecord,
} from '../../src/core';
import {
  buildGearFactDeltas,
  isGenericOrAnonymousPerson,
  resolvePlannedMindId,
  selectMindPlanTargets,
  type CurrentGearSnapshot,
} from '../../src/core/runtime/engine';
import { MIND_PLAN_MAX } from '../../src/core/runtime/context';
import { replay } from '../../src/core/runtime/replay';
import { PROMPTS } from '../../src/core/runtime/prompts';
import {
  TOOL_SUBMIT_NAMES,
  applyTaskToolGuidance,
  buildTaskSubmitTool,
  buildTaskToolOverrides,
  extractProviderErrorMessage,
  isObjectObjectCorrupted,
  isToolParamUnsupportedError,
  isToolSubmitTask,
  profileSupportsNativeTools,
  unpackTaskToolResponse,
} from '../../src/hosts/sillytavern/task-tool-channel';
import {
  TASK_PRESET_GROUPS,
  TASK_PRESET_GROUP_LABELS,
  applyTaskPrePrompt,
  taskGroupFor,
} from '../../src/hosts/sillytavern/task-preset';
import { ST_DEFAULTS, accountSettings } from '../../src/hosts/sillytavern/settings';
import { chatOnlyWorld } from '../../src/hosts/sillytavern/world-draft';
import { StModel } from '../../src/hosts/sillytavern/st';
import {
  buildCharacterPeekData,
  buildPlayerGearSummary,
} from '../../src/hosts/sillytavern/overview-cast';
import { mountOverview, renderCharacterPeekHtml } from '../../src/hosts/sillytavern/overview';
import {
  MOUSE_DRAG_THRESHOLD_PX,
  TOUCH_DRAG_THRESHOLD_PX,
  dragThresholdForPointer,
  floatingPosition,
} from '../../src/hosts/sillytavern/overview-position';
import { makeEngine, tick } from './fake';
import { demoRaw, load, ordinary } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */

function makeTaskMsgs(task: string, body = '{"ok":1}') {
  return [
    { role: 'system' as const, content: `[CANON_ENGINE_TASK:${task}]\nYou output one JSON object.` },
    { role: 'user' as const, content: `INPUT:\n${body}` },
  ];
}

function emptyRetrieval(sceneIds: string[] = [], otherIds: string[] = []): any {
  const entities = new Map<string, Set<string>>();
  for (const id of sceneIds) entities.set(id, new Set(['scene']));
  for (const id of otherIds) {
    if (!entities.has(id)) entities.set(id, new Set());
  }
  return {
    entities,
    occurrences: [],
    facts: new Map(),
    entries: [],
    claims: [],
    events: new Map(),
  };
}

// ============================================================================
// 1. task-tool-channel.ts: multi-protocol unpacking, security & downgrade
// ============================================================================

describe('M28.12 task-tool-channel.ts multi-protocol unpacking & security boundary', () => {
  it('registers ONLY one-shot structured submission tools for gear and mind (never chat/file/network tools)', () => {
    expect(isToolSubmitTask('gear')).toBe(true);
    expect(isToolSubmitTask('mind')).toBe(true);
    expect(isToolSubmitTask('evaluate')).toBe(false);
    expect(isToolSubmitTask('discover')).toBe(false);

    const gearTool = buildTaskSubmitTool('gear');
    expect(gearTool.type).toBe('function');
    expect(gearTool.function.name).toBe(TOOL_SUBMIT_NAMES.gear);
    expect(gearTool.function.name).toBe('submit_gear_updates');
    // M28.12b: strictly single string `content` parameter for SPreset / proxy compatibility
    expect(Object.keys((gearTool.function.parameters as any).properties)).toEqual(['content']);
    expect((gearTool.function.parameters as any).properties.content.type).toBe('string');
    expect((gearTool.function.parameters as any).required).toEqual(['content']);

    const mindTool = buildTaskSubmitTool('mind');
    expect(mindTool.type).toBe('function');
    expect(mindTool.function.name).toBe(TOOL_SUBMIT_NAMES.mind);
    expect(mindTool.function.name).toBe('submit_mind_plans');
    expect(Object.keys((mindTool.function.parameters as any).properties)).toEqual(['content']);
    expect((mindTool.function.parameters as any).properties.content.type).toBe('string');
    expect((mindTool.function.parameters as any).required).toEqual(['content']);

    const overrides = buildTaskToolOverrides('gear', { temperature: 0.2, extraBody: 'reasoning_effort: off' });
    expect((overrides.tools as any[]).length).toBe(1);
    expect((overrides.tools as any[])[0].function.name).toBe('submit_gear_updates');
    expect(overrides.tool_choice).toBe('auto');
    expect(overrides.function_calling_plain_text).toBe(false);
    expect(overrides.custom_include_body).toBe('reasoning_effort: off');

    const guided = applyTaskToolGuidance('gear', makeTaskMsgs('gear'));
    expect(guided[0].content).toContain('submit_gear_updates');
    expect(guided[0].content).toContain('"content"');
    // Idempotent: second application does not duplicate marker
    const guidedTwice = applyTaskToolGuidance('gear', guided);
    expect(guidedTwice[0].content).toBe(guided[0].content);
  });

  it('supports single-field { content: string } protocol and SPreset toolCallFormatter passthrough cleanly', () => {
    const innerJson = JSON.stringify({
      updates: [{ entity_id: 'player', outfit: '深灰防雨风衣', equipment: ['战术短刀'], carried: ['通行证'] }],
    });

    // 1. Direct single-field `{ content: "<json string>" }` in OpenAI tool_calls
    const singleFieldTool = {
      choices: [{
        message: {
          content: '',
          tool_calls: [{
            id: 'call_sf_1',
            type: 'function',
            function: {
              name: 'submit_gear_updates',
              arguments: JSON.stringify({ content: innerJson }),
            },
          }],
        },
      }],
    };
    const rSingle = unpackTaskToolResponse(singleFieldTool, 'gear');
    expect(rSingle.source).toBe('openai_tool_calls');
    expect(JSON.parse(rSingle.text).updates[0].outfit).toBe('深灰防雨风衣');

    // 2. Simulate SPreset OutputPreprocessing.toolCallFormatter consuming tool_calls:
    //    `if (typeof args.content === 'string' && Object.keys(args).length === 1) return args.content;`
    const simulateSPresetFormatter = (toolCallArgsJson: string) => {
      const args = JSON.parse(toolCallArgsJson);
      if (typeof args.content === 'string' && Object.keys(args).length === 1) {
        return { choices: [{ message: { content: args.content } }] };
      }
      return {
        choices: [{
          message: {
            content: Object.values(args).map((v) => String(v)).join(','),
          },
        }],
      };
    };
    const afterSPreset = simulateSPresetFormatter(JSON.stringify({ content: innerJson }));
    const rSPreset = unpackTaskToolResponse(afterSPreset, 'gear');
    expect(rSPreset.source).toBe('plain_text');
    expect(isObjectObjectCorrupted(rSPreset.text)).toBe(false);
    expect(JSON.parse(rSPreset.text).updates[0].equipment).toEqual(['战术短刀']);

    // 3. Verify fenced JSON inside `content` is unwrapped cleanly too
    const fencedTool = {
      content: [{
        type: 'tool_use',
        id: 'tu_sf',
        name: 'submit_mind_plans',
        input: {
          content: '```json\n{"minds":[{"id":"npc_1","reads":[{"what":"观察细节","surface":"keep"}],"wants":"试探","move":"保持沉默"}]}\n```',
        },
      }],
    };
    const rFenced = unpackTaskToolResponse(fencedTool, 'mind');
    expect(rFenced.source).toBe('anthropic_tool_use');
    expect(JSON.parse(rFenced.text).minds[0].wants).toBe('试探');

    // 4. Verify [object Object] corruption detector
    expect(isObjectObjectCorrupted('[object Object],[object Object]')).toBe(true);
    expect(isObjectObjectCorrupted('{"updates":[]}')).toBe(false);
  });

  it('unpacks OpenAI tool_calls, Anthropic tool_use, Gemini functionCall, <tool_call> tag, and plain JSON fallback in priority order', () => {
    // 1. OpenAI tool_calls
    const openAiPayload = {
      choices: [{
        message: {
          content: '',
          tool_calls: [{
            id: 'call_1',
            type: 'function',
            function: {
              name: 'submit_gear_updates',
              arguments: JSON.stringify({
                updates: [{ entity_id: 'player', outfit: '黑色战术风衣', equipment: ['短剑'], carried: ['通行证'] }],
              }),
            },
          }],
        },
      }],
    };
    const rOpenAi = unpackTaskToolResponse(openAiPayload, 'gear');
    expect(rOpenAi.source).toBe('openai_tool_calls');
    expect(JSON.parse(rOpenAi.text).updates[0].outfit).toBe('黑色战术风衣');

    // 2. Anthropic content[].tool_use
    const anthropicPayload = {
      id: 'msg_1',
      type: 'message',
      content: [
        { type: 'text', text: 'Submitting gear updates now.' },
        {
          type: 'tool_use',
          id: 'toolu_1',
          name: 'submit_gear_updates',
          input: {
            updates: [{ entity_id: 'npc_a', outfit: '破损银白轻甲', equipment: ['长枪'] }],
          },
        },
      ],
    };
    const rClaude = unpackTaskToolResponse(anthropicPayload, 'gear');
    expect(rClaude.source).toBe('anthropic_tool_use');
    expect(JSON.parse(rClaude.text).updates[0].outfit).toBe('破损银白轻甲');

    // 3. Gemini candidates[0].content.parts[].functionCall
    const geminiPayload = {
      candidates: [{
        content: {
          parts: [
            { text: 'internal reasoning', thought: true },
            {
              functionCall: {
                name: 'submit_mind_plans',
                args: {
                  minds: [{ id: 'npc_a', reads: [{ what: '观察玩家动向', surface: 'keep' }], wants: '试探来意', move: '不动声色递茶' }],
                },
              },
            },
          ],
        },
      }],
    };
    const rGemini = unpackTaskToolResponse(geminiPayload, 'mind');
    expect(rGemini.source).toBe('gemini_function_call');
    expect(JSON.parse(rGemini.text).minds[0].wants).toBe('试探来意');

    // 4. Text <tool_call> envelope fallback
    const tagPayload = {
      choices: [{
        message: {
          content: '<think>整理中</think><tool_call>{"name":"submit_gear_updates","arguments":{"updates":[{"entity_id":"player","carried":["医疗包"]}]}}</tool_call>',
        },
      }],
    };
    const rTag = unpackTaskToolResponse(tagPayload, 'gear');
    expect(rTag.source).toBe('text_tool_call');
    expect(JSON.parse(rTag.text).updates[0].carried).toEqual(['医疗包']);

    // 5. Plain JSON text fallback (with inline <think> stripped)
    const plainPayload = {
      choices: [{
        message: {
          content: '<think>thinking...</think>\n{"updates":[{"entity_id":"player","outfit":"便服夹克"}]}',
        },
      }],
    };
    const rPlain = unpackTaskToolResponse(plainPayload, 'gear');
    expect(rPlain.source).toBe('plain_text');
    expect(JSON.parse(rPlain.text).updates[0].outfit).toBe('便服夹克');
  });

  it('detects provider errors rejecting tools parameters cleanly', () => {
    expect(isToolParamUnsupportedError(new Error('HTTP 400: tools parameter is not supported by this model'))).toBe(true);
    expect(isToolParamUnsupportedError(new Error('422 Unprocessable Entity: unknown field tool_choice'))).toBe(true);
    expect(isToolParamUnsupportedError('function_calling is disabled on this endpoint')).toBe(true);
    expect(isToolParamUnsupportedError(new Error('HTTP 503 Service Unavailable'))).toBe(false);
    expect(isToolParamUnsupportedError(new Error('No message generated'))).toBe(false);
    expect(extractProviderErrorMessage({ error: { code: 400, message: 'tools unsupported' } })).toContain('tools unsupported');
  });
});

// ============================================================================
// 2. StModel + task-preset + settings: gearProfileId, gear group, tool switch,
//    unsupported-tools seamless downgrade, and backup failover
// ============================================================================

describe('M28.12 StModel gear/mind routing, gear preset group isolation, downgrade & backup failover', () => {
  const origST = (globalThis as any).SillyTavern;

  afterEach(() => {
    if (origST === undefined) delete (globalThis as any).SillyTavern;
    else (globalThis as any).SillyTavern = origST;
  });

  it('registers gear as an isolated preset group and exposes new settings defaults', () => {
    expect(TASK_PRESET_GROUPS).toContain('gear');
    expect(TASK_PRESET_GROUP_LABELS.gear.label).toBe('装束与随身物追踪');
    expect(taskGroupFor('gear')).toBe('gear');

    const cfg = {
      enabled: true,
      text: '仅用于装束追踪的破限前置提示。',
      scope: 'selected' as const,
      groups: ['gear' as const],
    };
    const gearMsgs = applyTaskPrePrompt('gear', makeTaskMsgs('gear'), cfg);
    const mindMsgs = applyTaskPrePrompt('mind', makeTaskMsgs('mind'), cfg);
    const evalMsgs = applyTaskPrePrompt('evaluate', makeTaskMsgs('evaluate'), cfg);
    expect(gearMsgs[0].content).toContain('仅用于装束追踪的破限前置提示。');
    expect(mindMsgs[0].content).not.toContain('仅用于装束追踪的破限前置提示。');
    expect(evalMsgs[0].content).not.toContain('仅用于装束追踪的破限前置提示。');

    expect(ST_DEFAULTS.gearSyncEnabled).toBe(true);
    expect(ST_DEFAULTS.gearProfileId).toBe('');
    expect(ST_DEFAULTS.gearExtraBody).toBe('');
    expect(ST_DEFAULTS.taskToolSubmit).toBe(true);
    const acc = accountSettings({});
    expect(acc.gearSyncEnabled).toBe(true);
    expect(acc.taskToolSubmit).toBe(true);
  });

  it('routes gear to gearProfileId with includePreset:true + tools, and skips tools when taskToolSubmit=false or mode=tc', async () => {
    const calls: Array<{ id: string; msgs: any[]; opts: any; overrides: any }> = [];
    const profiles: Record<string, any> = {
      'main-prof': { id: 'main-prof', name: 'MainDS', model: 'deepseek-chat', mode: 'cc' },
      'gear-prof': { id: 'gear-prof', name: 'GearJB', model: 'claude-sonnet', mode: 'cc' },
      'tc-prof': { id: 'tc-prof', name: 'TextComp', model: 'llama-tc', mode: 'tc' },
    };
    (globalThis as any).SillyTavern = {
      getContext: () => ({
        ConnectionManagerRequestService: {
          getProfile: (id: string) => {
            if (!profiles[id]) throw new Error('missing');
            return profiles[id];
          },
          sendRequest: async (id: string, msgs: any[], _budget: number, opts: any, overrides: any) => {
            calls.push({ id, msgs, opts, overrides });
            if (opts.extractData === false) {
              return {
                content: [{
                  type: 'tool_use',
                  id: 'tu_1',
                  name: 'submit_gear_updates',
                  input: { updates: [{ entity_id: 'player', outfit: '深灰风衣' }] },
                }],
              };
            }
            return { content: '{"updates":[{"entity_id":"player","outfit":"纯文本回退"}]}' };
          },
        },
      }),
    };

    expect(profileSupportsNativeTools((globalThis as any).SillyTavern.getContext(), 'gear-prof')).toBe(true);
    expect(profileSupportsNativeTools((globalThis as any).SillyTavern.getContext(), 'tc-prof')).toBe(false);

    const model = new StModel();
    model.taskProfileId = () => 'main-prof';
    model.gearProfileId = () => 'gear-prof';
    model.gearExtraBody = () => 'top_p: 0.9';
    model.taskToolSubmit = () => true;

    const out1 = await model.runTask('gear', makeTaskMsgs('gear'), { maxTokens: 1200 });
    expect(JSON.parse(out1).updates[0].outfit).toBe('深灰风衣');
    expect(calls[0].id).toBe('gear-prof');
    expect(calls[0].opts.includePreset).toBe(true);
    expect(calls[0].opts.extractData).toBe(false);
    expect(calls[0].overrides.tools[0].function.name).toBe('submit_gear_updates');
    expect(calls[0].overrides.tool_choice).toBe('auto');
    expect(calls[0].overrides.function_calling_plain_text).toBe(false);
    expect(calls[0].overrides.custom_include_body).toBe('top_p: 0.9');
    expect(calls[0].msgs[0].content).toContain('[TOOL SUBMISSION]');

    // When taskToolSubmit=false, sends plain JSON (no tools)
    model.taskToolSubmit = () => false;
    const out2 = await model.runTask('gear', makeTaskMsgs('gear'), { maxTokens: 1200 });
    expect(JSON.parse(out2).updates[0].outfit).toBe('纯文本回退');
    expect(calls[1].opts.extractData).toBe(true);
    expect(calls[1].overrides.tools).toBeUndefined();

    // When profile mode === 'tc', skips native tools even when taskToolSubmit=true
    model.taskToolSubmit = () => true;
    model.gearProfileId = () => 'tc-prof';
    const out3 = await model.runTask('gear', makeTaskMsgs('gear'), { maxTokens: 1200 });
    expect(JSON.parse(out3).updates[0].outfit).toBe('纯文本回退');
    expect(calls[2].id).toBe('tc-prof');
    expect(calls[2].opts.extractData).toBe(true);
    expect(calls[2].overrides.tools).toBeUndefined();
  });

  it('seamlessly falls back to plain JSON once when provider rejects tools, and switches to taskBackupProfileId on refusal', async () => {
    const sent: Array<{ id: string; hasTools: boolean; extra?: string }> = [];
    (globalThis as any).SillyTavern = {
      getContext: () => ({
        ConnectionManagerRequestService: {
          getProfile: (id: string) => ({ id, name: id, mode: 'cc' }),
          sendRequest: async (id: string, _msgs: any[], _budget: number, opts: any, overrides: any) => {
            const hasTools = Array.isArray(overrides?.tools) && overrides.tools.length > 0;
            sent.push({ id, hasTools, extra: overrides?.custom_include_body });
            if (id === 'no-tools-prof') {
              if (hasTools) throw new Error('HTTP 400: tools parameter is not supported by this provider');
              return { content: '{"updates":[{"entity_id":"player","outfit":"降级纯JSON成功"}]}' };
            }
            if (id === 'refuse-prof') {
              if (opts.extractData === false) {
                return { choices: [{ message: { content: 'Sorry, I cannot assist with this request.' } }] };
              }
              return { content: 'Sorry, I cannot assist with this request.' };
            }
            if (id === 'backup-prof') {
              return {
                choices: [{
                  message: {
                    tool_calls: [{
                      type: 'function',
                      function: {
                        name: 'submit_gear_updates',
                        arguments: JSON.stringify({ updates: [{ entity_id: 'player', outfit: '备用连接接管成功' }] }),
                      },
                    }],
                  },
                }],
              };
            }
            return { content: '{"updates":[]}' };
          },
        },
      }),
    };

    const model = new StModel();
    model.taskProfileId = () => 'no-tools-prof';
    model.taskToolSubmit = () => true;

    // 1. Provider rejects tools -> seamless plain JSON retry on same profile
    const downgraded = await model.runTask('gear', makeTaskMsgs('gear'), { maxTokens: 1000 });
    expect(JSON.parse(downgraded).updates[0].outfit).toBe('降级纯JSON成功');
    expect(sent.slice(0, 2)).toEqual([
      { id: 'no-tools-prof', hasTools: true, extra: undefined },
      { id: 'no-tools-prof', hasTools: false, extra: undefined },
    ]);

    // 2. Main gear profile refuses (non-JSON text) -> fails over to taskBackupProfileId!
    sent.length = 0;
    model.gearProfileId = () => 'refuse-prof';
    model.taskBackupProfileId = () => 'backup-prof';
    model.taskBackupExtraBody = () => 'disable_thinking: true';
    const backed = await model.runTask('gear', makeTaskMsgs('gear'), { maxTokens: 1000 });
    expect(JSON.parse(backed).updates[0].outfit).toBe('备用连接接管成功');
    expect(sent.map((x) => x.id)).toEqual(['refuse-prof', 'backup-prof']);
    expect(sent[1].extra).toBe('disable_thinking: true');
  });

  it('auto-falls back to sendPlainProfile when third-party toolCallFormatter pollutes response with [object Object]', async () => {
    const sent: Array<{ id: string; hasTools: boolean; extractData: boolean }> = [];
    (globalThis as any).SillyTavern = {
      getContext: () => ({
        ConnectionManagerRequestService: {
          getProfile: (id: string) => ({ id, name: id, mode: 'cc' }),
          sendRequest: async (id: string, _msgs: any[], _budget: number, opts: any, overrides: any) => {
            const hasTools = Array.isArray(overrides?.tools) && overrides.tools.length > 0;
            sent.push({ id, hasTools, extractData: Boolean(opts?.extractData) });
            if (hasTools) {
              // Simulated broken third-party proxy / SPreset mangling tool output into "[object Object]"
              return { choices: [{ message: { content: '[object Object],[object Object],[object Object]' } }] };
            }
            return { content: '{"updates":[{"entity_id":"player","outfit":"纯JSON兜底恢复成功"}]}' };
          },
        },
      }),
    };

    const model = new StModel();
    model.taskProfileId = () => 'corrupt-proxy-prof';
    model.taskToolSubmit = () => true;

    const out = await model.runTask('gear', makeTaskMsgs('gear'), { maxTokens: 1000 });
    expect(JSON.parse(out).updates[0].outfit).toBe('纯JSON兜底恢复成功');
    expect(sent).toEqual([
      { id: 'corrupt-proxy-prof', hasTools: true, extractData: false },
      { id: 'corrupt-proxy-prof', hasTools: false, extractData: true },
    ]);
  });
});

// ============================================================================
// 3. Engine auto-gear extraction, non-fatal guarantee, floor delete rollback,
//    and merged Player Bag + Character Peek Card display
// ============================================================================

describe('M28.12 per-turn auto-gear extraction, rollback & HUD merge', () => {
  it('relaxes PROMPTS.discover clothing skip so player/named attire is not ignored, and buildGearFactDeltas filters unlisted IDs', () => {
    expect(PROMPTS.discover).toContain("unnamed bystanders' clothing");
    expect(PROMPTS.discover).toContain('while NOT ignoring explicit outfit, armor, or equipment changes');
    expect(PROMPTS.gear).toContain('STRICT EVIDENCE & BLIND-PLAY');

    const allowed = new Set(['player', 'mira']);
    const prev = new Map<string, CurrentGearSnapshot>([
      ['player', { outfit: '旧外套', equipment: ['短剑'], carried: [] }],
      ['mira', { outfit: null, equipment: [], carried: [] }],
    ]);
    const deltas = buildGearFactDeltas(
      [
        { entity_id: 'player', outfit: '破损黑色风衣', equipment: ['短剑', '防风镜'], carried: ['门禁卡', '门禁卡'] },
        { entity_id: 'mira', outfit: '深青工作服', equipment: '扳手、信号灯' },
        { entity_id: 'offscreen_stranger', outfit: '不应写入的服装' },
      ],
      allowed,
      prev,
    );
    expect(deltas.some((d) => d.entity_id === 'offscreen_stranger')).toBe(false);
    expect(deltas).toEqual([
      { op: 'set', entity_id: 'player', predicate: 'outfit', value: '破损黑色风衣', until: 'lasting' },
      { op: 'set', entity_id: 'player', predicate: 'equipment', value: ['短剑', '防风镜'], until: 'lasting' },
      { op: 'set', entity_id: 'player', predicate: 'carried', value: ['门禁卡'], until: 'lasting' },
      { op: 'set', entity_id: 'mira', predicate: 'outfit', value: '深青工作服', until: 'lasting' },
      { op: 'set', entity_id: 'mira', predicate: 'equipment', value: ['扳手', '信号灯'], until: 'lasting' },
    ]);
  });

  it('commits outfit/equipment/carried as standard turn facts, rolls back cleanly on floor deletion, and never blocks turns on gear failure', async () => {
    const raw = demoRaw();
    ordinary(raw);
    const x = makeEngine();
    await x.engine.bind(JSON.stringify(raw), { startTick: tick(2, 8, 0), mode: 'new' });
    await x.engine.reconcile('init', { allowModel: true });

    // Turn 1: gear succeeds and writes player + Mira facts (0 assetJournal items!)
    x.model.on('evaluate', null, {
      present: ['mira'],
      scene_entities: ['mira', 'harbor'],
    });
    x.model.on('gear', null, (inp: any) => {
      const pTarget = (inp.targets || []).find((t: any) => t.role === 'player')?.entity_id;
      return {
        updates: [
          ...(pTarget ? [{
            entity_id: pTarget,
            outfit: '防水黑色风衣、暗灰长裤',
            equipment: ['制式战术刀', '夜视目镜'],
            carried: ['港区通行证', '折叠手电'],
          }] : []),
          {
            entity_id: 'mira',
            outfit: '沾油渍的帆布背带裤',
            equipment: ['铜制扳手'],
            carried: ['怀表', '港区地图'],
          },
        ],
      };
    });
    x.host.addUser('我扣紧风衣走进码头，装备制式战术刀、夜视目镜，随身携带港区通行证、折叠手电，看见米拉正擦着扳手。');
    x.model.draft('Mira 穿着沾满油渍的帆布背带裤，随手把铜制扳手别在腰间，随身带着怀表、港区地图。[T1]');
    expect(await x.engine.runOperation('normal'), x.engine.status.message).toBe(true);
    const playerId = x.engine.current!.index.playerId!;
    expect(playerId).toBeTruthy();

    // Zero assetJournal writes — assets.ts untouched!
    expect(x.engine.campaign()!.assetJournal || []).toHaveLength(0);

    // Verify Player Bag summary & Character Peek Card merge & deduplicate cleanly
    const cur1 = x.engine.current!;
    const playerGear1 = buildPlayerGearSummary({
      engine: x.engine,
      replay: cur1.replay,
      index: cur1.index,
      playerId,
      nowTick: x.engine.storyNow() ?? cur1.replay.state.clock.lo,
      spoilers: false,
      bagItems: [{ name: '制式战术刀', slot: '腰间', condition: '' }],
    });
    expect(playerGear1.hasAny).toBe(true);
    expect(playerGear1.outfit).toEqual(['防水黑色风衣、暗灰长裤']);
    // 制式战术刀 from bagItems deduplicates with auto-tracked 制式战术刀!
    expect(playerGear1.equipment).toEqual(['制式战术刀（腰间）', '夜视目镜']);
    expect([...playerGear1.carried].sort()).toEqual(['折叠手电', '港区通行证']);

    const miraPeek = buildCharacterPeekData({
      engine: x.engine,
      campaign: x.engine.campaign()!,
      replay: cur1.replay,
      index: cur1.index,
      entityId: 'mira',
      present: true,
      presenceStatus: 'present',
      currentLocation: { located: true, label: 'Harbor', query: 'Harbor', placeIds: ['harbor'] },
      player: playerId,
      nowTick: x.engine.storyNow() ?? cur1.replay.state.clock.lo,
      spoilers: false,
    });
    expect(miraPeek.outfitNotes).toEqual(['沾油渍的帆布背带裤']);
    expect(miraPeek.equipmentNotes).toEqual(['铜制扳手']);
    expect([...miraPeek.carriedNotes].sort()).toEqual(['怀表', '港区地图']);
    const peekHtml = renderCharacterPeekHtml(miraPeek, { spoilers: false, thoughtsRevealed: false });
    expect(peekHtml).toContain('沾油渍的帆布背带裤');
    expect(peekHtml).toContain('铜制扳手');
    expect(peekHtml).toContain('怀表');
    expect(peekHtml).not.toContain('data-peek-minimize');

    // Turn 2: gear task fails completely -> turn STILL commits cleanly (non-fatal)!
    x.model.failTask.gear = 9;
    x.host.addUser('我继续沿着码头往前走。');
    x.model.draft('海风吹过，米拉跟在旁边没有说话。[T2]');
    expect(await x.engine.runOperation('normal')).toBe(true);
    expect(x.engine.lastTimings!.rejects!.join(' ')).toContain('gear: skipped outfit/gear sync this turn');

    // Delete Turn 2 & Turn 1 GM messages -> replay rolls back ALL auto-written outfit/equipment/carried facts!
    x.model.failTask.gear = 0;
    const t1Idx = x.host.chat.findIndex((m) => m.role === 'gm' && m.text.includes('[T1]'));
    expect(t1Idx).toBeGreaterThan(-1);
    x.host.chat.splice(t1Idx);
    x.engine.sourceChanged('delete');
    await x.engine.reconcile('rollback');

    const curAfter = x.engine.current!;
    const playerGearAfter = buildPlayerGearSummary({
      engine: x.engine,
      replay: curAfter.replay,
      index: curAfter.index,
      playerId,
      nowTick: x.engine.storyNow() ?? curAfter.replay.state.clock.lo,
      spoilers: false,
    });
    expect(playerGearAfter.hasAny).toBe(false);
    expect(playerGearAfter.outfit).toEqual([]);
    expect(playerGearAfter.equipment).toEqual([]);
    expect(playerGearAfter.carried).toEqual([]);

    const miraAfter = buildCharacterPeekData({
      engine: x.engine,
      campaign: x.engine.campaign()!,
      replay: curAfter.replay,
      index: curAfter.index,
      entityId: 'mira',
      present: false,
      presenceStatus: 'offscreen',
      currentLocation: { located: false, label: '暂未定位', query: '', placeIds: [] },
      player: playerId,
      nowTick: x.engine.storyNow() ?? curAfter.replay.state.clock.lo,
      spoilers: false,
    });
    expect(miraAfter.outfitNotes).toEqual([]);
    expect(miraAfter.equipmentNotes).toEqual([]);
    expect(miraAfter.carriedNotes).toEqual([]);
  });

  it('skips gear task when gearSyncEnabled is false or nsfwMode is on', async () => {
    const raw = demoRaw();
    ordinary(raw);
    const x = makeEngine();
    x.engine.settings.gearSyncEnabled = false;
    await x.engine.bind(JSON.stringify(raw), { startTick: tick(2, 8, 0), mode: 'new' });
    await x.engine.reconcile('init', { allowModel: true });
    x.host.addUser('我打了个招呼。');
    x.model.draft('米拉点点头。[OFF]');
    expect(await x.engine.runOperation('normal')).toBe(true);
    expect(x.model.tasks('gear')).toHaveLength(0);

    x.engine.settings.gearSyncEnabled = true;
    await x.engine.setNsfwMode(true);
    x.host.addUser('我们回到私密房间。');
    x.model.draft('房门轻轻合上。[NSFW]');
    expect(await x.engine.runOperation('normal')).toBe(true);
    expect(x.model.tasks('gear')).toHaveLength(0);
  });
});

// ============================================================================
// 4. Task 2: selectMindPlanTargets() free-exploration & runtime named fallback
// ============================================================================

describe('M28.12 selectMindPlanTargets() free-exploration & runtime fallback with mob/anon filtering', () => {
  it('auto-selects named characters (临光/陈晖洁/能天使) without aspects.mind while filtering generic mobs, anonymous entities & player cluster', () => {
    const freePack: CanonPack = JSON.parse(chatOnlyWorld());
    expect(freePack.pack_id).toBe('ce_chat_only_v1');
    const loaded = load(freePack);
    const seedRec: LedgerRecord = {
      recordId: 'rec_seed',
      sequence: 1,
      branchId: 'b1',
      commitId: 'c1',
      kind: 'persona_seed',
      storyTime: { lo: 480, hi: 480, precision: 'minute' },
      sourceRefs: [],
      factsSetOrUnset: [],
      eventOccurrenceIds: [],
      visibility: { mode: 'public', knower_ids: [] },
      summary: 'Free-play runtime cast',
      evidenceKind: 'direct',
      runtimeEntities: [
        { id: 'rt.player.doc.001', name: '博士', aliases: [], kind: 'person', description: '玩家' },
        { id: 'rt_nearl', name: '临光', aliases: [], kind: 'person', description: '耀骑士，沉稳可靠' },
        { id: 'rt_chen', name: '陈晖洁', aliases: [], kind: 'person', description: '近卫局高级警司，雷厉风行' },
        { id: 'rt_exusiai', name: '能天使', aliases: [], kind: 'person', description: '企鹅物流信使，爽朗敏锐' },
        { id: 'rt_mob_1', name: '整合运动暴徒', aliases: [], kind: 'person', description: '街边滋事暴徒' },
        { id: 'rt_mob_2', name: '近卫局队员', aliases: [], kind: 'person', description: '巡逻警员' },
        { id: 'rt_mob_3', name: '路人甲', aliases: [], kind: 'person', description: '围观路人' },
        { id: 'rt_mob_4', name: '红发少女', aliases: [], kind: 'person', description: '未揭名路人少女' },
        { id: 'rt_mob_5', name: '黑衣人影', aliases: [], kind: 'person', description: '远处轮廓' },
        { id: 'rt_mob_6', name: 'Anonymous Guard', aliases: [], kind: 'person', description: 'unnamed guard' },
        { id: 'anon_poster_1', name: '暗影来信', aliases: [], kind: 'person', description: '匿名ID实体' },
        { id: 'rt_anon_occ', name: '青雀', aliases: [], kind: 'person', description: '仅匿名帖出现' },
      ],
      occurrences: [
        {
          occurrenceId: 'occ_anon',
          title: '匿名悬赏帖',
          account: '某匿名发帖者发布了匿名消息',
          outcome: [],
          refPhrases: [],
          time: { lo: 480, hi: 480, precision: 'minute' },
          origin: 'gm',
          actors: ['rt_anon_occ'],
          affected: [],
          locations: [],
          causes: [],
          channel: 'public_media',
          anonymous: true,
          visibility: { mode: 'public', knower_ids: [] },
        },
      ],
    };
    const state = reduce(loaded, [seedRec]);
    const index = new WorldIndex(loaded, state);
    expect(index.playerId).toBe('rt.player.doc.001');

    // Verify mob / anonymous classifier directly
    expect(isGenericOrAnonymousPerson(index, 'rt_nearl')).toBe(false);
    expect(isGenericOrAnonymousPerson(index, 'rt_chen')).toBe(false);
    expect(isGenericOrAnonymousPerson(index, 'rt_exusiai')).toBe(false);
    expect(isGenericOrAnonymousPerson(index, 'rt_mob_1')).toBe(true);
    expect(isGenericOrAnonymousPerson(index, 'rt_mob_2')).toBe(true);
    expect(isGenericOrAnonymousPerson(index, 'rt_mob_3')).toBe(true);
    expect(isGenericOrAnonymousPerson(index, 'rt_mob_4')).toBe(true);
    expect(isGenericOrAnonymousPerson(index, 'rt_mob_5')).toBe(true);
    expect(isGenericOrAnonymousPerson(index, 'rt_mob_6')).toBe(true);
    expect(isGenericOrAnonymousPerson(index, 'anon_poster_1')).toBe(true);
    expect(isGenericOrAnonymousPerson(index, 'rt_anon_occ')).toBe(true);

    const allInScene = [
      'rt.player.doc.001', 'rt_nearl', 'rt_chen', 'rt_exusiai',
      'rt_mob_1', 'rt_mob_2', 'rt_mob_3', 'rt_mob_4', 'rt_mob_5', 'rt_mob_6',
      'anon_poster_1', 'rt_anon_occ',
    ];
    const targets = selectMindPlanTargets(index, emptyRetrieval(allInScene), new Set(['rt_chen', 'rt_mob_1']));
    // Named character first, then remaining tie-broken by readable zh-Hans-CN entityName (never random hex IDs)
    expect(targets.map((t) => t.id)).toEqual(['rt_chen', 'rt_nearl', 'rt_exusiai']);
    for (const t of targets) {
      expect(t.mind.deliberation).toBe('situational');
      expect(t.mind.sharpness).toBe('sharp');
    }
  });

  it('orders authored+named > authored+inScene > fallback+named > fallback+inScene and respects explicit aspects.mind (including rarely)', () => {
    const raw = demoRaw();
    raw.entities.push(
      { id: 'auth_named', name: '沈明', aliases: [], kind: 'person', static_description: '策士', source_refs: [], aspects: { mind: { deliberation: 'situational', sharpness: 'sharp', approach: '谋定后动' } } },
      { id: 'auth_scene', name: '叶青', aliases: [], kind: 'person', static_description: '掌柜', source_refs: [], aspects: { mind: { deliberation: 'habitual', sharpness: 'exceptional', approach: '精打细算' } } },
      { id: 'auth_rarely', name: '铁牛', aliases: [], kind: 'person', static_description: '莽汉', source_refs: [], aspects: { mind: { deliberation: 'rarely', sharpness: 'plain', approach: '直接硬冲' } } },
      { id: 'auth_mob_override', name: '守卫甲', aliases: [], kind: 'person', static_description: '有配置的守卫', source_refs: [], aspects: { mind: { deliberation: 'situational', sharpness: 'sharp', approach: '暗中记账' } } },
      { id: 'fb_named', name: '苏晚', aliases: [], kind: 'person', static_description: '新登场侦探', source_refs: [] },
      { id: 'fb_scene', name: '白羽', aliases: [], kind: 'person', static_description: '旁听学徒', source_refs: [] },
    );
    ordinary(raw);
    const loaded = load(raw);
    const state = reduce(loaded, []);
    const index = new WorldIndex(loaded, state);

    // 1. Authored+named > authored+inScene > fallback+named > fallback+inScene (MIND_PLAN_MAX is now 6)
    expect(MIND_PLAN_MAX).toBe(6);
    const t1 = selectMindPlanTargets(
      index,
      emptyRetrieval(['auth_named', 'auth_scene', 'auth_rarely', 'fb_named', 'fb_scene']),
      new Set(['auth_named', 'fb_named', 'auth_rarely']),
    );
    expect(t1.map((t) => t.id)).toEqual(['auth_named', 'auth_scene', 'fb_named', 'fb_scene']);

    // 2. Explicit aspects.mind overrides generic-mob name filter (守卫甲 is kept because aspects.mind is authored)
    const t2 = selectMindPlanTargets(
      index,
      emptyRetrieval(['auth_mob_override', 'auth_rarely']),
      new Set(['auth_mob_override']),
    );
    expect(t2.map((t) => t.id)).toEqual(['auth_mob_override']);
  });

  it('M28.12b: strips trailing bracket modifiers for mob filtering, selects all 6 present core characters over offscreen background NPCs & random hex IDs, and tolerantly resolves name/alias IDs', async () => {
    const freePack: CanonPack = JSON.parse(chatOnlyWorld());
    const loaded = load(freePack);
    const seedRec: LedgerRecord = {
      recordId: 'rec_m2812b_seed',
      sequence: 1,
      branchId: 'b1',
      commitId: 'c1',
      kind: 'persona_seed',
      storyTime: { lo: 480, hi: 480, precision: 'minute' },
      sourceRefs: [],
      factsSetOrUnset: [],
      eventOccurrenceIds: [],
      visibility: { mode: 'public', knower_ids: [] },
      summary: 'M28.12b ensemble scene',
      evidenceKind: 'direct',
      runtimeEntities: [
        { id: 'rt.player.doc.999', name: '博士', aliases: [], kind: 'person', description: '指挥官' },
        // Deliberately assign lexicographically LATE random hex IDs to core cast and EARLY IDs to mobs/offscreen
        { id: 'rt_ffff_amiya', name: '阿米娅', aliases: ['小兔子'], kind: 'person', description: '罗德岛公开领袖' },
        { id: 'rt_eeee_frostnova', name: '霜星', aliases: ['叶莲娜'], kind: 'person', description: '雪怪小队领袖' },
        { id: 'rt_dddd_exusiai', name: '能天使', aliases: ['苹果派'], kind: 'person', description: '企鹅物流信使' },
        { id: 'rt_cccc_texas', name: '德克萨斯', aliases: [], kind: 'person', description: '企鹅物流驾驶员' },
        { id: 'rt_bbbb_nearl', name: '临光（耀骑士）', aliases: ['耀骑士'], kind: 'person', description: '前卡西米尔骑士' },
        { id: 'rt_aaaa_ace', name: 'Ace', aliases: [], kind: 'person', description: '精英干员' },
        // Offscreen background figure pulled into retrieval.entities as 'scene' (NOT in presentIds, NOT named)
        { id: 'rt_0001_wei', name: '魏彦吾', aliases: [], kind: 'person', description: '龙门总督，未在现场' },
        // Bracketed generic mobs with early hex IDs
        { id: 'rt_0002_cop', name: '近卫局警员（持夹板）', aliases: [], kind: 'person', description: '现场记录的警员' },
        { id: 'rt_0003_mob', name: '整合运动暴徒(重装)', aliases: [], kind: 'person', description: '重装暴徒' },
        { id: 'rt_0004_guard', name: '武装守卫【值班】[重伤]', aliases: [], kind: 'person', description: '值班守卫' },
        { id: 'rt_0005_en_mob', name: 'Patrol Guard (armed)', aliases: [], kind: 'person', description: 'armed guard' },
      ],
      relations: [
        {
          people: ['rt.player.doc.999', 'rt_ffff_amiya'],
          bond: '并肩作战的信赖伙伴',
          views: [{ who: 'rt_ffff_amiya', sees: '十分关心博士的安危' }],
          quote: '博士，请多保重。',
          source: 'play',
        },
        {
          people: ['rt.player.doc.999', 'rt_eeee_frostnova'],
          bond: '惺惺相惜的宿敌与盟友',
          views: [{ who: 'rt_eeee_frostnova', sees: '暗中审视博士的抉择' }],
          quote: '你的选择决定明天。',
          source: 'play',
        },
      ],
      occurrences: [
        {
          occurrenceId: 'occ_1',
          title: '切尔诺伯格撤离',
          account: '阿米娅、临光与能天使协同撤离',
          outcome: [],
          refPhrases: [],
          time: { lo: 470, hi: 470, precision: 'minute' },
          origin: 'gm',
          actors: ['rt_ffff_amiya', 'rt_bbbb_nearl', 'rt_dddd_exusiai'],
          affected: [],
          locations: [],
          causes: [],
          visibility: { mode: 'public', knower_ids: [] },
        },
        {
          occurrenceId: 'occ_2',
          title: '龙门街头护送',
          account: '阿米娅与能天使再次同行',
          outcome: [],
          refPhrases: [],
          time: { lo: 475, hi: 475, precision: 'minute' },
          origin: 'gm',
          actors: ['rt_ffff_amiya', 'rt_dddd_exusiai'],
          affected: [],
          locations: [],
          causes: [],
          visibility: { mode: 'public', knower_ids: [] },
        },
      ],
    };
    const state = reduce(loaded, [seedRec]);
    const index = new WorldIndex(loaded, state);

    // 1. Bracketed mobs MUST be filtered; bracketed named characters MUST be kept
    expect(isGenericOrAnonymousPerson(index, 'rt_0002_cop')).toBe(true);
    expect(isGenericOrAnonymousPerson(index, 'rt_0003_mob')).toBe(true);
    expect(isGenericOrAnonymousPerson(index, 'rt_0004_guard')).toBe(true);
    expect(isGenericOrAnonymousPerson(index, 'rt_0005_en_mob')).toBe(true);
    expect(isGenericOrAnonymousPerson(index, 'rt_bbbb_nearl')).toBe(false);
    expect(isGenericOrAnonymousPerson(index, 'rt_ffff_amiya')).toBe(false);

    // 2. All 6 physically present core characters are selected; offscreen 魏彦吾 and bracketed mobs are excluded!
    const presentIds = new Set([
      'rt_ffff_amiya',
      'rt_eeee_frostnova',
      'rt_dddd_exusiai',
      'rt_cccc_texas',
      'rt_bbbb_nearl',
      'rt_aaaa_ace',
      'rt_0002_cop', // even if physically present, generic mob is filtered out
    ]);
    const retrieval = emptyRetrieval([
      'rt.player.doc.999',
      'rt_0001_wei', // offscreen background entity pulled into retrieval as 'scene'
      'rt_0002_cop',
      'rt_0003_mob',
      'rt_ffff_amiya',
      'rt_eeee_frostnova',
      'rt_dddd_exusiai',
      'rt_cccc_texas',
      'rt_bbbb_nearl',
      'rt_aaaa_ace',
    ]);
    const targets = selectMindPlanTargets(index, retrieval, new Set(), presentIds);
    expect(targets).toHaveLength(6);
    const targetIds = targets.map((t) => t.id);
    // All 6 core present characters included, zero mobs, zero offscreen 魏彦吾
    expect(new Set(targetIds)).toEqual(new Set([
      'rt_ffff_amiya',
      'rt_eeee_frostnova',
      'rt_dddd_exusiai',
      'rt_cccc_texas',
      'rt_bbbb_nearl',
      'rt_aaaa_ace',
    ]));
    expect(targetIds).not.toContain('rt_0001_wei');
    expect(targetIds).not.toContain('rt_0002_cop');
    // Player-related characters (阿米娅 with 2 appearances, 霜星 with 0) rank ahead of unrelated characters,
    // and among unrelated characters higher appearances (能天使 2 > 临光 1 > Ace/德克萨斯 0) win over random hex IDs!
    expect(targetIds[0]).toBe('rt_ffff_amiya');
    expect(targetIds[1]).toBe('rt_eeee_frostnova');
    expect(targetIds[2]).toBe('rt_dddd_exusiai');
    expect(targetIds[3]).toBe('rt_bbbb_nearl');

    // 3. Tolerant ID resolution inside planMinds: matches exact ID, entity name, alias, and "Name [id]" format
    expect(resolvePlannedMindId('rt_ffff_amiya', targetIds, index)).toBe('rt_ffff_amiya');
    expect(resolvePlannedMindId('阿米娅', targetIds, index)).toBe('rt_ffff_amiya');
    expect(resolvePlannedMindId('叶莲娜', targetIds, index)).toBe('rt_eeee_frostnova');
    expect(resolvePlannedMindId('耀骑士', targetIds, index)).toBe('rt_bbbb_nearl');
    expect(resolvePlannedMindId('临光', targetIds, index)).toBe('rt_bbbb_nearl');
    expect(resolvePlannedMindId('能天使 [rt_dddd_exusiai]', targetIds, index)).toBe('rt_dddd_exusiai');
    expect(resolvePlannedMindId('魏彦吾', targetIds, index)).toBeNull();

    // 4. End-to-end engine turn verifies planMinds accepts character name in `out.minds[].id` without silently dropping it
    const x = makeEngine();
    await x.engine.bind(chatOnlyWorld(), { startTick: tick(0, 8, 0), mode: 'new' });
    await x.engine.reconcile('init', { allowModel: true });
    // Inject a runtime named character via turn 1 evaluate, then verify turn 2 planMinds matches by name
    x.model.on('evaluate', null, {
      new_entities: [{ ref: 'n1', name: '能天使', kind: 'person', description: '企鹅物流信使', quote: '能天使' }],
      present: ['n1'],
      scene_entities: ['n1'],
    }, true);
    x.host.addUser('我看见能天使从屋顶翻下来。');
    x.model.draft('能天使朝你挥了挥手，笑着打招呼。[P1]');
    expect(await x.engine.runOperation('normal'), x.engine.status.message).toBe(true);

    const exusiaiId = [...x.engine.current!.replay.state.runtimeEntities.values()].find((e) => e.name === '能天使')!.id;
    expect(exusiaiId).toBeTruthy();

    // Turn 2: model returns Chinese name "能天使" instead of hex ID `exusiaiId` in mind output!
    x.model.on('mind', null, {
      minds: [{
        id: '能天使',
        reads: [{ what: '注意到屋顶动静不对劲', surface: 'keep' }],
        wants: '护送玩家离开危险街区',
        move: '先开玩笑稳住气氛再指路',
      }],
    });
    x.host.addUser('能天使，这边有情况吗？');
    x.model.draft('能天使吹了声口哨，顺手把枪背好。[P2]');
    expect(await x.engine.runOperation('normal'), x.engine.status.message).toBe(true);

    const savedNote = x.engine.mindPlanFor(exusiaiId);
    expect(savedNote).toBeTruthy();
    expect(savedNote!.wants).toBe('护送玩家离开危险街区');
    expect(savedNote!.hiddenThoughts).toEqual(['注意到屋顶动静不对劲']);
    const draftCtx = String(x.model.tasks('draft').at(-1)!.input.engineContext);
    expect(draftCtx).toContain('CHARACTER PLANS');
    expect(draftCtx).toContain('护送玩家离开危险街区');
  });
});

// ============================================================================
// 5. Task 3: Mobile touch 12px threshold & peek one-tap minimize ([data-peek-minimize])
// ============================================================================

class MiniClassList {
  private set = new Set<string>();
  add(...tokens: string[]) { for (const t of tokens) if (t) this.set.add(t); }
  remove(...tokens: string[]) { for (const t of tokens) this.set.delete(t); }
  contains(token: string) { return this.set.has(token); }
  toString() { return [...this.set].join(' '); }
  setFromString(raw: string) {
    this.set.clear();
    for (const t of raw.split(/\s+/).filter(Boolean)) this.set.add(t);
  }
}

const VOID_TAGS = new Set(['input', 'br', 'hr', 'img', 'meta', 'link', 'source', 'path']);

function unescHtml(s: string): string {
  return s.replaceAll('&#39;', "'").replaceAll('&quot;', '"').replaceAll('&gt;', '>').replaceAll('&lt;', '<').replaceAll('&amp;', '&');
}

function camelDataKey(raw: string): string {
  return raw.replace(/-([a-z0-9])/gi, (_, ch: string) => ch.toUpperCase());
}

class MiniEl {
  tagName: string;
  id = '';
  type = '';
  value = '';
  title = '';
  disabled = false;
  hidden = false;
  open = false;
  isConnected = true;
  scrollTop = 0;
  clientWidth = 390;
  style: Record<string, string> = {};
  dataset: Record<string, string> = {};
  attrs = new Map<string, string>();
  classList = new MiniClassList();
  parentElement: MiniEl | null = null;
  children: MiniEl[] = [];
  listeners = new Map<string, Array<{ fn: (ev: any) => void; capture: boolean }>>();
  onclick: ((ev: any) => void) | null = null;
  onchange: ((ev: any) => void) | null = null;
  onkeydown: ((ev: any) => void) | null = null;
  private capturedPointers = new Set<number>();
  private _text = '';
  private _rawHtml = '';
  private _parts: Array<string | MiniEl> = [];

  constructor(tag: string) { this.tagName = tag.toUpperCase(); }
  get className() { return this.classList.toString(); }
  set className(v: string) { this.classList.setFromString(String(v ?? '')); }
  get textContent(): string {
    if (this._parts.length > 0) return this._parts.map((p) => (typeof p === 'string' ? p : p.textContent)).join('');
    if (this.children.length === 0) return this._text;
    return this._text + this.children.map((c) => c.textContent).join('');
  }
  set textContent(v: string) { this.children = []; this._parts = []; this._text = String(v ?? ''); this._rawHtml = this._text; }
  get innerHTML(): string { return this._rawHtml; }
  set innerHTML(html: string) {
    this._rawHtml = String(html ?? '');
    this._text = '';
    this.children = [];
    this._parts = [];
    parseHtmlInto(this, this._rawHtml);
  }
  appendText(txt: string) {
    if (!txt) return;
    this._parts.push(txt);
    if (this.children.length === 0) this._text += txt;
  }
  setAttribute(name: string, val: string) {
    const k = name.toLowerCase();
    const s = String(val ?? '');
    this.attrs.set(k, s);
    if (k === 'id') this.id = s;
    else if (k === 'class') this.className = s;
    else if (k === 'type') this.type = s;
    else if (k === 'value') this.value = s;
    else if (k === 'title') this.title = s;
    else if (k === 'disabled') this.disabled = true;
    else if (k === 'hidden') this.hidden = true;
    else if (k === 'open') this.open = true;
    else if (k.startsWith('data-')) this.dataset[camelDataKey(k.slice(5))] = s;
  }
  getAttribute(name: string): string | null {
    const k = name.toLowerCase();
    if (k === 'id') return this.id || null;
    if (k === 'class') return this.className || null;
    if (k === 'hidden') return this.hidden ? '' : null;
    if (k === 'open') return this.open ? '' : null;
    if (k.startsWith('data-')) {
      const dk = camelDataKey(k.slice(5));
      if (dk in this.dataset) return this.dataset[dk];
    }
    return this.attrs.has(k) ? this.attrs.get(k)! : null;
  }
  removeAttribute(name: string) {
    const k = name.toLowerCase();
    this.attrs.delete(k);
    if (k === 'hidden') this.hidden = false;
    else if (k === 'disabled') this.disabled = false;
    else if (k === 'open') this.open = false;
    else if (k.startsWith('data-')) delete this.dataset[camelDataKey(k.slice(5))];
  }
  append(...nodes: Array<MiniEl | string>) {
    for (const n of nodes) {
      if (typeof n === 'string') { this.appendText(n); continue; }
      n.parentElement = this;
      this.children.push(n);
      this._parts.push(n);
    }
  }
  replaceChildren(...nodes: Array<MiniEl | string>) {
    this.children = []; this._parts = []; this._text = ''; this._rawHtml = '';
    this.append(...nodes);
  }
  remove() {
    if (this.parentElement) {
      const idx = this.parentElement.children.indexOf(this);
      if (idx >= 0) this.parentElement.children.splice(idx, 1);
      this.parentElement = null;
    }
    this.isConnected = false;
  }
  addEventListener(type: string, fn: (ev: any) => void, capture = false) {
    const list = this.listeners.get(type) ?? [];
    list.push({ fn, capture: Boolean(capture) });
    this.listeners.set(type, list);
  }
  removeEventListener(type: string, fn: (ev: any) => void) {
    const list = this.listeners.get(type);
    if (!list) return;
    const idx = list.findIndex((x) => x.fn === fn);
    if (idx >= 0) list.splice(idx, 1);
  }
  setPointerCapture(id: number) { this.capturedPointers.add(id); }
  hasPointerCapture(id: number) { return this.capturedPointers.has(id); }
  releasePointerCapture(id: number) { this.capturedPointers.delete(id); }
  focus() { /* noop */ }
  scrollIntoView() { /* noop */ }
  getBoundingClientRect() {
    const left = parseFloat(this.style.left || '0') || 0;
    const top = parseFloat(this.style.top || '0') || 0;
    const width = this.dataset.mode === 'tab' ? 48 : 320;
    const height = this.dataset.mode === 'tab' ? 56 : 420;
    return { left, top, right: left + width, bottom: top + height, width, height };
  }
  matches(selector: string): boolean {
    const sel = selector.trim();
    if (!sel) return false;
    if (sel.includes(',')) return sel.split(',').some((s) => this.matches(s));
    const parts = sel.split(/\s+/).filter(Boolean);
    if (parts.length > 1) {
      if (!this.matchesSingle(parts[parts.length - 1])) return false;
      let p = this.parentElement;
      for (let i = parts.length - 2; i >= 0; i--) {
        while (p && !p.matchesSingle(parts[i])) p = p.parentElement;
        if (!p) return false;
        p = p.parentElement;
      }
      return true;
    }
    return this.matchesSingle(sel);
  }
  private matchesSingle(simple: string): boolean {
    let rest = simple.trim();
    const tagMatch = /^([a-zA-Z][a-zA-Z0-9_-]*)/.exec(rest);
    if (tagMatch) {
      if (this.tagName !== tagMatch[1].toUpperCase()) return false;
      rest = rest.slice(tagMatch[0].length);
    }
    const tokenRe = /#([a-zA-Z0-9_-]+)|\.([a-zA-Z0-9_-]+)|\[([^\]=]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/g;
    let m: RegExpExecArray | null;
    while ((m = tokenRe.exec(rest))) {
      if (m[1]) { if (this.id !== m[1]) return false; }
      else if (m[2]) { if (!this.classList.contains(m[2])) return false; }
      else if (m[3]) {
        const attrName = m[3].trim();
        const expected = m[4] ?? m[5] ?? m[6];
        const actual = this.getAttribute(attrName);
        if (actual === null) return false;
        if (expected !== undefined && actual !== expected) return false;
      }
    }
    return true;
  }
  closest(selector: string): MiniEl | null {
    let cur: MiniEl | null = this;
    while (cur) {
      if (cur.matches(selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }
  querySelectorAll(selector: string): MiniEl[] {
    const out: MiniEl[] = [];
    const walk = (node: MiniEl) => {
      for (const c of node.children) {
        if (c.matches(selector)) out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
  querySelector(selector: string): MiniEl | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  dispatch(type: string, ev: any = {}): any {
    let stoppedImmediate = false;
    let prevented = false;
    const event = {
      type,
      target: ev.target ?? this,
      detail: ev.detail ?? 1,
      defaultPrevented: false,
      preventDefault() { prevented = true; event.defaultPrevented = true; },
      stopPropagation() { /* noop */ },
      stopImmediatePropagation() { stoppedImmediate = true; },
      ...ev,
    };
    // Run capture listeners from root down to this
    const chain: MiniEl[] = [];
    for (let cur: MiniEl | null = this; cur; cur = cur.parentElement) chain.unshift(cur);
    for (const node of chain) {
      for (const l of node.listeners.get(type) ?? []) {
        if (l.capture) {
          l.fn(event);
          if (stoppedImmediate) return event;
        }
      }
    }
    // Bubble up
    for (let cur: MiniEl | null = this; cur; cur = cur.parentElement) {
      if (type === 'click' && cur.onclick) cur.onclick(event);
      for (const l of cur.listeners.get(type) ?? []) {
        if (!l.capture) {
          l.fn(event);
          if (stoppedImmediate) return event;
        }
      }
    }
    if (prevented) event.defaultPrevented = true;
    return event;
  }
}

function parseHtmlInto(parent: MiniEl, html: string) {
  const stack: MiniEl[] = [parent];
  const tagRe = /<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)([^>]*)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(html))) {
    const cur = stack[stack.length - 1];
    if (m[4] !== undefined) { cur.appendText(unescHtml(m[4])); continue; }
    const closing = m[1] === '/';
    const tag = m[2].toLowerCase();
    const attrStr = m[3] || '';
    if (closing) {
      for (let i = stack.length - 1; i >= 1; i--) {
        if (stack[i].tagName === tag.toUpperCase()) { stack.length = i; break; }
      }
      continue;
    }
    const el = new MiniEl(tag);
    const selfClosing = /\/\s*$/.test(attrStr) || VOID_TAGS.has(tag);
    const attrRe = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    let am: RegExpExecArray | null;
    while ((am = attrRe.exec(attrStr))) {
      const k = am[1];
      if (!k || k === '/') continue;
      const v = am[2] ?? am[3] ?? am[4] ?? '';
      el.setAttribute(k, unescHtml(v));
    }
    cur.append(el);
    if (!selfClosing) stack.push(el);
  }
}

function installMobileDom(width = 390, height = 844) {
  const body = new MiniEl('body');
  const docEl = new MiniEl('html');
  docEl.clientWidth = width;
  const winListeners = new Map<string, Array<(ev: any) => void>>();
  const storage = new Map<string, string>();
  const rafQueue: Array<() => void> = [];

  const prevWindow = (globalThis as any).window;
  const prevDoc = (globalThis as any).document;
  const prevStorage = (globalThis as any).localStorage;
  const prevGetComputed = (globalThis as any).getComputedStyle;
  const prevInnerW = (globalThis as any).innerWidth;
  const prevInnerH = (globalThis as any).innerHeight;
  const prevRO = (globalThis as any).ResizeObserver;
  const prevMO = (globalThis as any).MutationObserver;
  const prevRaf = (globalThis as any).requestAnimationFrame;
  const prevCancelRaf = (globalThis as any).cancelAnimationFrame;

  const win: any = {
    innerWidth: width,
    innerHeight: height,
    visualViewport: null,
    addEventListener(type: string, fn: (ev: any) => void) {
      const list = winListeners.get(type) ?? [];
      list.push(fn);
      winListeners.set(type, list);
    },
    removeEventListener(type: string, fn: (ev: any) => void) {
      const list = winListeners.get(type);
      if (!list) return;
      const idx = list.indexOf(fn);
      if (idx >= 0) list.splice(idx, 1);
    },
    dispatchWindow(type: string, ev: any) {
      for (const fn of [...(winListeners.get(type) ?? [])]) fn(ev);
    },
    setInterval: () => 1,
    clearInterval: () => {},
  };

  (globalThis as any).window = win;
  (globalThis as any).innerWidth = width;
  (globalThis as any).innerHeight = height;
  (globalThis as any).document = {
    body,
    documentElement: docEl,
    hidden: false,
    createElement: (tag: string) => new MiniEl(tag),
    getElementById: (id: string) => body.querySelector(`#${id}`),
    querySelector: (sel: string) => body.querySelector(sel),
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  (globalThis as any).localStorage = {
    getItem: (k: string) => (storage.has(k) ? storage.get(k)! : null),
    setItem: (k: string, v: string) => { storage.set(k, String(v)); },
    removeItem: (k: string) => { storage.delete(k); },
  };
  (globalThis as any).getComputedStyle = () => ({
    getPropertyValue: (prop: string) => (prop === '--topBarBlockSize' ? '44' : '8'),
  });
  (globalThis as any).ResizeObserver = class { observe() {} disconnect() {} };
  (globalThis as any).MutationObserver = class { observe() {} disconnect() {} };
  (globalThis as any).requestAnimationFrame = (cb: () => void) => { rafQueue.push(cb); return rafQueue.length; };
  (globalThis as any).cancelAnimationFrame = () => {};

  return {
    body,
    win,
    flushRaf() { while (rafQueue.length) rafQueue.shift()!(); },
    restore() {
      (globalThis as any).window = prevWindow;
      (globalThis as any).document = prevDoc;
      (globalThis as any).localStorage = prevStorage;
      (globalThis as any).getComputedStyle = prevGetComputed;
      (globalThis as any).innerWidth = prevInnerW;
      (globalThis as any).innerHeight = prevInnerH;
      (globalThis as any).ResizeObserver = prevRO;
      (globalThis as any).MutationObserver = prevMO;
      (globalThis as any).requestAnimationFrame = prevRaf;
      (globalThis as any).cancelAnimationFrame = prevCancelRaf;
    },
  };
}

describe('M28.12 mobile 12px touch drag threshold & peek one-tap minimize', () => {
  it('uses 12px threshold for touch/pen and 5px for mouse, never swallowing touch taps below 12px', () => {
    expect(TOUCH_DRAG_THRESHOLD_PX).toBe(12);
    expect(MOUSE_DRAG_THRESHOLD_PX).toBe(5);
    expect(dragThresholdForPointer('touch')).toBe(12);
    expect(dragThresholdForPointer('pen')).toBe(12);
    expect(dragThresholdForPointer('mouse')).toBe(5);
    expect(dragThresholdForPointer(undefined)).toBe(5);

    const dom = installMobileDom(390, 844);
    try {
      const root = new MiniEl('aside');
      root.dataset.mode = 'tab';
      root.hidden = false;
      const tabBtn = new MiniEl('button');
      tabBtn.className = 'co-tab';
      root.append(tabBtn);
      dom.body.append(root);

      let clicked = 0;
      tabBtn.onclick = () => { clicked++; };
      const pos = floatingPosition(root as any);
      pos.fit();

      // 1. Touch tap with 8px finger jitter (< 12px): MUST NOT drag and MUST NOT swallow click!
      tabBtn.dispatch('pointerdown', { isPrimary: true, button: 0, pointerId: 1, pointerType: 'touch', clientX: 300, clientY: 300 });
      dom.win.dispatchWindow('pointermove', { pointerId: 1, pointerType: 'touch', clientX: 306, clientY: 305 }); // hypot ≈ 7.8px < 12px
      expect(root.dataset.dragging).toBeUndefined();
      dom.win.dispatchWindow('pointerup', { pointerId: 1, pointerType: 'touch' });
      const tapEv = tabBtn.dispatch('click', { detail: 1 });
      expect(tapEv.defaultPrevented).toBe(false);
      expect(clicked).toBe(1);

      // 2. Touch drag of 16px (>= 12px): MUST drag and swallow trailing click
      tabBtn.dispatch('pointerdown', { isPrimary: true, button: 0, pointerId: 2, pointerType: 'touch', clientX: 300, clientY: 300 });
      dom.win.dispatchWindow('pointermove', { pointerId: 2, pointerType: 'touch', clientX: 284, clientY: 300 }); // 16px >= 12px
      expect(root.dataset.dragging).toBe('yes');
      dom.win.dispatchWindow('pointerup', { pointerId: 2, pointerType: 'touch' });
      const dragClickEv = tabBtn.dispatch('click', { detail: 1 });
      expect(dragClickEv.defaultPrevented).toBe(true);
      expect(clicked).toBe(1);

      // 3. Mouse drag of 7px (>= 5px): MUST start drag immediately
      tabBtn.dispatch('pointerdown', { isPrimary: true, button: 0, pointerId: 3, pointerType: 'mouse', clientX: 284, clientY: 300 });
      dom.win.dispatchWindow('pointermove', { pointerId: 3, pointerType: 'mouse', clientX: 277, clientY: 300 }); // 7px >= 5px
      expect(root.dataset.dragging).toBe('yes');
      dom.win.dispatchWindow('pointerup', { pointerId: 3, pointerType: 'mouse' });

      pos.destroy();
    } finally {
      dom.restore();
    }
  });

  it('shows clear 收起 label in float mode, minimizes directly from character peek via [data-peek-minimize] to tab mode, and renders Player Bag 当前装束与装备 even with 0 assetJournal items', async () => {
    const dom = installMobileDom(390, 844);
    try {
      const raw = demoRaw();
      ordinary(raw);
      const x = makeEngine();
      await x.engine.bind(JSON.stringify(raw), { startTick: tick(2, 8, 0), mode: 'new' });
      await x.engine.reconcile('init', { allowModel: true });
      x.model.on('evaluate', null, { present: ['mira'], scene_entities: ['mira', 'harbor'] });
      x.model.on('gear', null, (inp: any) => {
        const pTarget = (inp.targets || []).find((t: any) => t.role === 'player')?.entity_id;
        return {
          updates: [
            ...(pTarget ? [{ entity_id: pTarget, outfit: '深蓝雨衣', equipment: ['信号枪'], carried: ['钥匙串'] }] : []),
            { entity_id: 'mira', outfit: '灰褐色工装外套', equipment: ['扳手'], carried: ['零钱包'] },
          ],
        };
      });
      x.host.addUser('我们在码头碰面。');
      x.model.draft('你穿着深蓝雨衣，手持信号枪，随身带着钥匙串。Mira 披着灰褐色工装外套走过来，手持扳手，随身带着零钱包。[M1]');
      expect(await x.engine.runOperation('normal'), x.engine.status.message).toBe(true);

      const hud = mountOverview(x.engine, () => {});
      const fakeCenter: any = {
        latest: undefined,
        needsAttention: false,
        liveLabel: () => '',
        stages: () => '',
        show: () => {},
        observe: () => () => {},
      };
      hud.update(fakeCenter);
      hud.open();
      dom.flushRaf();

      const root = dom.body.querySelector('#ce-overview')!;
      expect(root.dataset.mode).toBe('float');
      // M28.13c: [data-off] is removed to prevent accidental full dismissal; [data-hide] carries × icon + 收起 and shrinks to tab
      expect(root.querySelector('[data-off]')).toBeNull();
      const hideBtn = root.querySelector('[data-hide]')!;
      expect(hideBtn).toBeTruthy();
      expect(hideBtn.getAttribute('aria-label')).toBe('收起为悬浮小窗');
      expect(hideBtn.querySelector('path')?.getAttribute('d')).toBe('M6 6l12 12M6 18 18 6');
      expect(root.querySelector('[data-hide] .co-hide-lbl')?.textContent).toBe('收起');

      // Clicking merged [data-hide] shrinks to draggable tab while keeping root visible (hidden === false)
      hideBtn.dispatch('click');
      expect(root.dataset.mode).toBe('tab');
      expect(root.hidden).toBe(false);
      root.querySelector('.co-tab')!.dispatch('click');
      dom.flushRaf();
      expect(root.dataset.mode).toBe('float');

      // Player Bag shows 当前装束与装备 even though assetJournal has 0 items!
      const playerGearBox = root.querySelector('[data-player-gear]')!;
      expect(playerGearBox.hidden).toBe(false);
      expect(playerGearBox.textContent).toContain('当前装束与装备');
      expect(playerGearBox.textContent).toContain('深蓝雨衣');
      expect(playerGearBox.textContent).toContain('信号枪');
      expect(playerGearBox.textContent).toContain('钥匙串');

      // Click present character chip to open Character Peek Card
      const miraChip = root.querySelector('.co-cast [data-cast-id="mira"]')!;
      expect(miraChip).toBeTruthy();
      miraChip.dispatch('click');
      expect(root.dataset.peekOpen).toBe('1');
      const peekEl = root.querySelector('[data-peek]')!;
      expect(peekEl.textContent).toContain('灰褐色工装外套');
      expect(peekEl.textContent).toContain('扳手');
      expect(peekEl.textContent).toContain('零钱包');

      // M28.13e: Opening character peek keeps ONLY the single top-bar [data-hide] (× 收起) in the whole HUD;
      // .co-peek-head keeps left back button ([data-peek-close]) and has NO duplicate [data-peek-minimize] or .co-peek-x.
      expect(peekEl.querySelector('.co-peek-x')).toBeNull();
      expect(peekEl.querySelector('[data-peek-minimize]')).toBeNull();
      expect(peekEl.querySelector('.co-peek-back[data-peek-close]')).toBeTruthy();
      expect(root.querySelectorAll('[data-hide], [data-peek-minimize]')).toHaveLength(1);

      // Clicking the sole top-bar [data-hide] while peek card is open shrinks directly to tab mode (root stays visible)!
      hideBtn.dispatch('click');
      expect(root.dataset.mode).toBe('tab');
      expect(root.hidden).toBe(false);

      // Tapping .co-tab resumes cleanly back to float mode with the peek card preserved!
      root.querySelector('.co-tab')!.dispatch('click');
      dom.flushRaf();
      expect(root.dataset.mode).toBe('float');
      expect(root.dataset.peekOpen).toBe('1');

      // Left [data-peek-close] still returns cleanly to the overview list
      peekEl.querySelector('.co-peek-back[data-peek-close]')!.dispatch('click');
      expect(root.dataset.peekOpen).toBeUndefined();

      // hud.toggle() still fully disables and re-enables the floating HUD from WorldLoom's menu switch
      expect(hud.enabled).toBe(true);
      hud.toggle();
      expect(hud.enabled).toBe(false);
      expect(root.hidden).toBe(true);
      hud.toggle();
      expect(hud.enabled).toBe(true);
      expect(root.hidden).toBe(false);

      hud.destroy();
    } finally {
      dom.restore();
    }
  });
});
