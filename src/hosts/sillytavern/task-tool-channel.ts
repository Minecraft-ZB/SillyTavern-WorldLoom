// One result tool per task. Account opt-ins are independent, including for upgrades.
// Strictly isolated from `atlas-channel.ts` (which is part of `__CANON_SERVER_RULES__` and must NEVER be modified).
// Security boundary: registers ONLY one-shot structured submission tools;
// NEVER exposes SillyTavern chat, file, preset, or network tools.
import type { ChatMsg, TaskName } from '../../core';
import { parseResponsePayload, stripInlineThinking } from './protocol-unpack';

// Only explicitly listed core tasks may use the optional result channel.
// Adding a task to the engine must not give it tools or permission to resend.
export const PILOT_TASKS = {
  discover: { setting: 'taskToolPilot', result: 'the story references and claims' },
  digest: { setting: 'taskToolPilot', result: 'the proposed event groups' },
  extract_user: { setting: 'taskToolTurn', result: 'the player statements and references supported by the input' },
  evaluate: { setting: 'taskToolTurn', result: 'the review of the current reply against the supplied evidence' },
  foreknow: { setting: 'taskToolTurn', result: 'the requested prior-knowledge judgements by pair ID' },
  relate: { setting: 'taskToolTurn', result: 'the relationship decisions for the numbered pairs' },
  profile: { setting: 'taskToolPersona', result: 'the player profile, affiliations, relationships and knowers from the Persona' },
  affiliations: { setting: 'taskToolPersona', result: 'one membership decision for each supplied organization ref, including non-members' },
  persona_abilities: { setting: 'taskToolPersona', result: 'the abilities and setting links supported by the Persona, retaining secrets and limitations' },
  world_changes: { setting: 'taskToolWorld', result: 'the changes stated by the player for this game, quoting their Persona' },
  world_check: { setting: 'taskToolWorld', result: 'one decision for every item ref in this batch, preserving player changes' },
  world_confirm: { setting: 'taskToolWorld', result: 'the independent decision on this one proposed change, with verbatim evidence' },
  integrate: { setting: 'taskToolReactions', result: 'plausible contacts with the player supported by the current situation, not completed events' },
  ends: { setting: 'taskToolReactions', result: 'one unambiguous expiry for each numbered state in the final question, using those exact numbers' },
  impact: { setting: 'taskToolImpact', result: 'the effects of confirmed changes on future plans, with only the supplied event and evidence IDs' },
  plan: { setting: 'taskToolPlan', result: 'future world steps within the requested scope only, respecting settled facts, agreements and retained routes' },
  adjudicate: { setting: 'taskToolTimeline', result: 'one supported decision only for the requested event, with its actual time, actors and effects' },
  leap: { setting: 'taskToolTimeline', result: 'only this time interval and these events, keeping player participation grounded in the exact message' },
  living_world: { setting: 'taskToolLiving', result: 'world updates and offscreen intentions for these candidates only; reuse the exact IDs for existing topics' },
  copilot: { setting: 'taskToolCopilot', result: 'one correction proposal using the supplied record IDs, or an explicit accept-as-is suggestion without corrections' },
  combat: { setting: 'taskToolCombat', result: 'one supported ruling for this encounter only; quote player outcomes exactly, verify durations, witnesses and transfers' },
  combat_fill: { setting: 'taskToolCombat', result: 'missing information for listed combatants only using the supplied concepts' },
  combat_who: { setting: 'taskToolCombat', result: 'at most one identity per supplied person and numbered sighting, from the candidates only, or null if uncertain' },
} as const satisfies Partial<Record<TaskName, { setting: 'taskToolPilot' | 'taskToolTurn' | 'taskToolPersona' | 'taskToolWorld' | 'taskToolReactions' | 'taskToolImpact' | 'taskToolPlan' | 'taskToolTimeline' | 'taskToolLiving' | 'taskToolCopilot' | 'taskToolCombat'; result: string }>>;
export type PilotTask = keyof typeof PILOT_TASKS;
type PilotOptions = Partial<Record<typeof PILOT_TASKS[PilotTask]['setting'], boolean>>;
export const isPilotTask = (task?: TaskName | null): task is PilotTask =>
  typeof task === 'string' && Object.hasOwn(PILOT_TASKS, task);
export function selectedPilot(task: TaskName | null | undefined, options: PilotOptions): PilotTask | undefined {
  if (!isPilotTask(task)) return;
  return options[PILOT_TASKS[task].setting] === true ? task : undefined;
}
export type ToolSubmitTask = 'gear' | 'mind' | PilotTask;

export const TOOL_SUBMIT_NAMES: Readonly<Record<ToolSubmitTask, string>> = {
  gear: 'submit_gear_updates',
  mind: 'submit_mind_plans',
  discover:'submit_story_clues',
  digest:'submit_event_groups',
  extract_user: 'submit_player_input',
  evaluate: 'submit_reply_review',
  foreknow: 'submit_prior_knowledge',
  relate: 'submit_relation_pairs',
  profile: 'submit_player_profile',
  affiliations: 'submit_player_affiliations',
  persona_abilities: 'submit_player_abilities',
  world_changes: 'submit_world_changes',
  world_check: 'submit_world_check',
  world_confirm: 'submit_world_confirmation',
  integrate: 'submit_world_reactions',
  ends: 'submit_state_expiries',
  impact: 'submit_story_impact',
  plan: 'submit_future_plan',
  adjudicate: 'submit_offscreen_event',
  leap: 'submit_time_skip',
  living_world: 'submit_living_world',
  copilot: 'submit_correction_proposal',
  combat: 'submit_combat_ruling',
  combat_fill: 'submit_combat_background',
  combat_who: 'submit_combat_identity',
};

export interface TaskSubmitToolDef {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export type ToolUnpackSource =
  | 'openai_tool_calls'
  | 'anthropic_tool_use'
  | 'gemini_function_call'
  | 'text_tool_call'
  | 'plain_text'
  | 'empty';

export interface UnpackedTaskToolResponse {
  text: string;
  source: ToolUnpackSource;
  toolName?: string;
}

const TOOL_GUIDANCE_MARKER = '[TOOL SUBMISSION]';

/** Detects third-party tool-call formatters (e.g. SPreset / image proxy) corrupting nested arrays into "[object Object]". */
export const OBJECT_OBJECT_CORRUPT_RE = /(?:\[object Object\]){1,}/;

export function isObjectObjectCorrupted(text: string): boolean {
  return typeof text === 'string' && OBJECT_OBJECT_CORRUPT_RE.test(text);
}

const TOOL_UNSUPPORTED_PARAM_RE =
  /\b(?:tools?|tool_choice|function_call(?:ing)?|functions|function_calling_plain_text)\b/i;
const TOOL_UNSUPPORTED_REASON_RE =
  /unsupported|disabled|not\s+(?:support|allow|enable|available|implement)|does\s+not\s+support|unrecognized|unknown\s+(?:field|param|parameter|property|argument)|invalid\s+(?:param|parameter|field|argument|tool)|cannot\s+use|disallowed|extra\s+inputs?\s+are\s+not\s+permitted|\b(?:400|422)\b/i;

function isPlainObject(v: unknown): v is Record<string, any> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function isToolSubmitTask(task: TaskName | undefined | null, options: boolean | PilotOptions = false): task is ToolSubmitTask {
  // A legacy boolean only opts into the original two tasks.
  return task === 'gear' || task === 'mind' ||
    !!selectedPilot(task, typeof options === 'boolean' ? { taskToolPilot: options } : options);
}

export const SINGLE_CONTENT_TOOL_PARAMETERS: Record<string, unknown> = {
  type: 'object',
  properties: {
    content: {
      type: 'string',
      description: '严格符合 SHAPE 要求的单个完整 JSON 对象字符串（纯 JSON 文本，不要套 markdown 代码块）',
    },
  },
  required: ['content'],
};

/** Build the single-use structured submission tool definition for one authorized task.
 *  Uses a single `{ content: string }` parameter so global ST toolCallFormatter scripts (SPreset / proxy)
 *  pass the JSON string through untouched instead of coercing nested arrays into "[object Object]". */
export function buildTaskSubmitTool(task: ToolSubmitTask): TaskSubmitToolDef {
  if(isPilotTask(task)){
    return {type:'function',function:{
      name:TOOL_SUBMIT_NAMES[task],
      description: 'Submit ' + PILOT_TASKS[task].result + ' as a single JSON object string matching SHAPE.',
      parameters: { ...SINGLE_CONTENT_TOOL_PARAMETERS, additionalProperties: false },
    }};
  }
  if (task === 'gear') {
    return {
      type: 'function',
      function: {
        name: TOOL_SUBMIT_NAMES.gear,
        description:
          'Submit the structured outfit, worn/held equipment, and carried-item JSON object string observed in this turn via the single `content` parameter.',
        parameters: SINGLE_CONTENT_TOOL_PARAMETERS,
      },
    };
  }

  return {
    type: 'function',
    function: {
      name: TOOL_SUBMIT_NAMES.mind,
      description:
        'Submit the structured character mind plans JSON object string for this turn via the single `content` parameter.',
      parameters: SINGLE_CONTENT_TOOL_PARAMETERS,
    },
  };
}

/** Build the Chat Completion overrides object sent with native tool-submission requests. */
export function buildTaskToolOverrides(
  task: ToolSubmitTask,
  opts: { temperature: number; extraBody?: string },
): Record<string, unknown> {
  const extra = String(opts.extraBody || '').trim();
  return {
    temperature: opts.temperature,
    ...(extra ? { custom_include_body: extra } : {}),
    tools: [buildTaskSubmitTool(task)],
    tool_choice: 'auto',
    function_calling_plain_text: false,
  };
}

/** Append an idempotent instruction guiding the model to prefer the single-use submit tool. */
export function applyTaskToolGuidance(
  task: ToolSubmitTask,
  messages: readonly ChatMsg[],
): ChatMsg[] {
  const cloned = messages.map((m) => ({ ...m }));
  if (!cloned.length) return cloned;
  const toolName = TOOL_SUBMIT_NAMES[task];
  const note = `\n${TOOL_GUIDANCE_MARKER} Prefer calling the "${toolName}" tool once and pass the complete single JSON object string (strictly matching SHAPE, raw JSON text with no markdown code fences) as its sole "content" parameter. Only if tool calling is unavailable, output that exact single JSON object directly.`;
  const idx = cloned[0].role === 'system' ? 0 : cloned.length - 1;
  if (!cloned[idx].content.includes(TOOL_GUIDANCE_MARKER)) {
    cloned[idx].content += note;
  }
  return cloned;
}

/** Returns true when the target connection supports native Chat Completion tools (i.e. NOT text-completion `tc`). */
export function profileSupportsNativeTools(context: any, profileId: string): boolean {
  if (profileId) {
    try {
      const profile = context?.ConnectionManagerRequestService?.getProfile?.(profileId);
      if (!profile) return false;
      return profile.mode !== 'tc';
    } catch {
      return false;
    }
  }
  return Boolean(
    context?.mainApi === 'openai' && context?.generateTaskSenders?.sendOpenAIRequest,
  );
}

function unwrapContentString(raw: string): string {
  let clean = stripInlineThinking(raw).text.trim();
  const fence = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(clean);
  if (fence) clean = fence[1].trim();
  return clean;
}

function serializeToolArgs(rawArgs: unknown): string | null {
  if (rawArgs == null) return null;
  let parsed: unknown = rawArgs;
  if (typeof rawArgs === 'string') {
    const trimmed = rawArgs.trim();
    if (!trimmed) return null;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      if (trimmed.startsWith('{') || trimmed.startsWith('[')) return trimmed;
      return null;
    }
  }
  if (isPlainObject(parsed)) {
    // Priority 1: Single-field `{ content: "<json string>" }` protocol (compatible with SPreset / proxy formatters)
    if (typeof parsed.content === 'string') {
      const inner = unwrapContentString(parsed.content);
      if (inner) return inner;
    }
    if (isPlainObject(parsed.content) && Object.keys(parsed).length === 1) {
      return JSON.stringify(parsed.content);
    }
    // Priority 2: Direct structured payload backwards compatibility (`{ updates: [...] }` / `{ minds: [...] }`)
    return JSON.stringify(parsed);
  }
  if (Array.isArray(parsed)) {
    return JSON.stringify(parsed);
  }
  if (typeof parsed === 'string') {
    const inner = unwrapContentString(parsed);
    return inner || null;
  }
  return null;
}

function extractBalancedJson(str: string): string | null {
  for (let i = 0; i < str.length; i++) {
    if (str[i] !== '{') continue;
    let depth = 0;
    let inStr = false;
    let esc = false;
    for (let j = i; j < str.length; j++) {
      const ch = str[j];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === '\\') esc = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') inStr = true;
      else if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          const slice = str.slice(i, j + 1);
          try {
            const parsed = JSON.parse(slice);
            if (isPlainObject(parsed)) return slice;
          } catch {
            // continue scanning
          }
          break;
        }
      }
    }
  }
  return null;
}

function extractTextFromPayload(data: unknown): string {
  if (typeof data === 'string') return data;
  if (!isPlainObject(data)) return '';

  // OpenAI Chat / legacy choices
  const choice = Array.isArray(data.choices) ? data.choices[0] : undefined;
  if (isPlainObject(choice)) {
    const msg = choice.message;
    if (typeof msg?.content === 'string' && msg.content.trim()) return msg.content;
    if (Array.isArray(msg?.content)) {
      const joined = msg.content
        .map((p: unknown) => {
          if (typeof p === 'string') return p;
          if (!isPlainObject(p)) return '';
          if (p.type === 'thinking' || p.type === 'reasoning' || p.type === 'tool_use') return '';
          if (typeof p.text === 'string') return p.text;
          if (isPlainObject(p.text) && typeof p.text.value === 'string') return p.text.value;
          return '';
        })
        .join('');
      if (joined.trim()) return joined;
    }
    if (typeof choice.text === 'string' && choice.text.trim()) return choice.text;
  }

  // Anthropic content[] text blocks
  if (Array.isArray(data.content)) {
    const joined = data.content
      .filter((b: unknown) => isPlainObject(b) && b.type === 'text' && typeof b.text === 'string')
      .map((b: Record<string, any>) => b.text)
      .join('');
    if (joined.trim()) return joined;
  } else if (typeof data.content === 'string' && data.content.trim()) {
    return data.content;
  }

  // Gemini candidates[0].content.parts[] non-thought text
  const parts = Array.isArray(data.candidates?.[0]?.content?.parts)
    ? data.candidates[0].content.parts
    : [];
  if (parts.length) {
    const joined = parts
      .filter((p: unknown) => isPlainObject(p) && typeof p.text === 'string' && p.thought !== true)
      .map((p: Record<string, any>) => p.text)
      .join('');
    if (joined.trim()) return joined;
  }

  // OpenAI Responses API output_text / output message
  if (typeof data.output_text === 'string' && data.output_text.trim()) return data.output_text;
  if (Array.isArray(data.output)) {
    const chunks: string[] = [];
    for (const item of data.output) {
      if (!isPlainObject(item) || item.type !== 'message' || !Array.isArray(item.content)) continue;
      for (const p of item.content) {
        if (isPlainObject(p) && typeof p.text === 'string') chunks.push(p.text);
      }
    }
    const joined = chunks.join('\n').trim();
    if (joined) return joined;
  }

  // Legacy text completion results
  if (typeof data.results?.[0]?.text === 'string' && data.results[0].text.trim()) {
    return data.results[0].text;
  }
  return '';
}

function extractTextEncodedToolCall(
  rawText: string,
  expectedName: string,
): { text: string; toolName?: string } | null {
  if (!rawText) return null;
  const tagRe = /<(tool_call|function_call|call)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi;
  const matches: Array<{ payload: string; name?: string }> = [];
  for (const m of rawText.matchAll(tagRe)) {
    const inner = String(m[2] ?? '').trim();
    if (!inner) continue;
    const jsonSlice = extractBalancedJson(inner);
    if (!jsonSlice) continue;
    try {
      const parsed = JSON.parse(jsonSlice);
      if (!isPlainObject(parsed)) continue;
      const callName = typeof parsed.name === 'string' ? parsed.name : undefined;
      const unwrapped =
        parsed.arguments ?? parsed.args ?? parsed.input ?? parsed.parameters ?? parsed;
      const serialized = serializeToolArgs(unwrapped);
      if (serialized) matches.push({ payload: serialized, name: callName });
    } catch {
      /* ignore malformed block */
    }
  }
  if (!matches.length) return null;
  const preferred = matches.find((m) => m.name === expectedName) ?? matches[0];
  return { text: preferred.payload, toolName: preferred.name };
}

function pickBestCall(
  calls: ReadonlyArray<{ name: string; rawArgs: unknown }>,
  expectedName: string,
): { text: string; name: string } | null {
  const ordered = [
    ...calls.filter((c) => c.name === expectedName),
    ...calls.filter((c) => c.name !== expectedName),
  ];
  for (const c of ordered) {
    const serialized = serializeToolArgs(c.rawArgs);
    if (serialized) return { text: serialized, name: c.name };
  }
  return null;
}

/**
 * Unpack a raw provider response from `extractData: false` (or raw text) in strict priority order:
 *   1. OpenAI `choices[0].message.tool_calls` (plus legacy `function_call` & Responses `output[]` `function_call`)
 *   2. Anthropic `content[].tool_use`
 *   3. Gemini `candidates[0].content.parts[].functionCall`
 *   4. `<tool_call>` / `<function_call>` text tag fallback
 *   5. Plain text / JSON text fallback
 */
export function unpackTaskToolResponse(
  raw: unknown,
  task: ToolSubmitTask,
): UnpackedTaskToolResponse {
  const expectedName = TOOL_SUBMIT_NAMES[task];
  let data: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return { text: '', source: 'empty' };
    if (trimmed.startsWith('data:') || trimmed.startsWith('event:')) {
      const parsed = parseResponsePayload(trimmed, 'text/event-stream');
      if (parsed && isPlainObject(parsed)) data = parsed;
    } else if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (
          isPlainObject(parsed) &&
          (Array.isArray(parsed.choices) ||
            Array.isArray(parsed.candidates) ||
            Array.isArray(parsed.content) ||
            Array.isArray(parsed.output))
        ) {
          data = parsed;
        }
      } catch {
        /* treat as plain text below */
      }
    }
  }

  if (isPlainObject(data)) {
    // 1. OpenAI choices[0].message.tool_calls / legacy function_call / Responses output[]
    const openAiCalls: Array<{ name: string; rawArgs: unknown }> = [];
    const msg = data.choices?.[0]?.message;
    if (Array.isArray(msg?.tool_calls)) {
      for (const tc of msg.tool_calls) {
        if (!isPlainObject(tc)) continue;
        const name = typeof tc.function?.name === 'string'
          ? tc.function.name
          : typeof tc.name === 'string'
            ? tc.name
            : '';
        const rawArgs = tc.function?.arguments ?? tc.arguments ?? tc.input;
        openAiCalls.push({ name, rawArgs });
      }
    }
    if (isPlainObject(msg?.function_call)) {
      openAiCalls.push({
        name: typeof msg.function_call.name === 'string' ? msg.function_call.name : '',
        rawArgs: msg.function_call.arguments,
      });
    }
    if (Array.isArray(data.output)) {
      for (const item of data.output) {
        if (!isPlainObject(item) || item.type !== 'function_call') continue;
        openAiCalls.push({
          name: typeof item.name === 'string' ? item.name : '',
          rawArgs: item.arguments,
        });
      }
    }
    if (openAiCalls.length) {
      const picked = pickBestCall(openAiCalls, expectedName);
      if (picked) {
        return { text: picked.text, source: 'openai_tool_calls', toolName: picked.name };
      }
    }

    // 2. Anthropic content[].tool_use
    if (Array.isArray(data.content)) {
      const claudeCalls: Array<{ name: string; rawArgs: unknown }> = [];
      for (const block of data.content) {
        if (!isPlainObject(block) || block.type !== 'tool_use') continue;
        claudeCalls.push({
          name: typeof block.name === 'string' ? block.name : '',
          rawArgs: block.input,
        });
      }
      if (claudeCalls.length) {
        const picked = pickBestCall(claudeCalls, expectedName);
        if (picked) {
          return { text: picked.text, source: 'anthropic_tool_use', toolName: picked.name };
        }
      }
    }

    // 3. Gemini candidates[0].content.parts[].functionCall
    const geminiParts = Array.isArray(data.candidates?.[0]?.content?.parts)
      ? data.candidates[0].content.parts
      : [];
    if (geminiParts.length) {
      const geminiCalls: Array<{ name: string; rawArgs: unknown }> = [];
      for (const part of geminiParts) {
        if (!isPlainObject(part) || !isPlainObject(part.functionCall)) continue;
        geminiCalls.push({
          name: typeof part.functionCall.name === 'string' ? part.functionCall.name : '',
          rawArgs: part.functionCall.args,
        });
      }
      if (geminiCalls.length) {
        const picked = pickBestCall(geminiCalls, expectedName);
        if (picked) {
          return { text: picked.text, source: 'gemini_function_call', toolName: picked.name };
        }
      }
    }
  }

  // 4. <tool_call> / <function_call> text tag fallback
  const visible = extractTextFromPayload(data);
  if (visible) {
    const textTool = extractTextEncodedToolCall(visible, expectedName);
    if (textTool) {
      return { text: textTool.text, source: 'text_tool_call', toolName: textTool.toolName };
    }
    // 5. Plain text / JSON text fallback
    const clean = stripInlineThinking(visible).text.trim();
    if (clean) {
      return { text: clean, source: 'plain_text' };
    }
  }

  return { text: '', source: 'empty' };
}

/** Extract provider error message when an `extractData: false` response carries an error payload. */
export function extractProviderErrorMessage(data: unknown): string | null {
  if (!isPlainObject(data)) return null;
  if (!data.error) return null;
  if (typeof data.error === 'string') return data.error.trim() || 'provider error';
  if (isPlainObject(data.error)) {
    const parts = [data.error.code, data.error.type, data.error.message]
      .filter((x) => x !== undefined && x !== null && String(x).trim() !== '')
      .map((x) => String(x).trim());
    return parts.join(' ') || 'provider error';
  }
  return String(data.error);
}

/** Detect errors caused specifically by the provider rejecting `tools` / `tool_choice` parameters. */
export function isToolParamUnsupportedError(err: unknown): boolean {
  const parts: string[] = [];
  if (typeof err === 'string') {
    parts.push(err);
  } else if (err && typeof err === 'object') {
    const e = err as Record<string, any>;
    if (typeof e.message === 'string') parts.push(e.message);
    if (typeof e.cause?.message === 'string') parts.push(e.cause.message);
    if (typeof e.error === 'string') parts.push(e.error);
    if (typeof e.error?.message === 'string') parts.push(e.error.message);
    if (typeof e.status === 'number') parts.push(String(e.status));
    if (typeof e.code === 'string' || typeof e.code === 'number') parts.push(String(e.code));
  }
  const combined = parts.join(' ');
  if (!combined) return false;
  return TOOL_UNSUPPORTED_PARAM_RE.test(combined) && TOOL_UNSUPPORTED_REASON_RE.test(combined);
}
