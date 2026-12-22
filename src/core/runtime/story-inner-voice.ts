// M28.13: Pure, host-independent protocol & fault-tolerant extractor for generating
// character first-person inner voices alongside the main story model reply (0 extra API calls).
// Zero DOM / host dependencies; complies strictly with scripts/check-boundary.mjs.

export type MindSourceMode = 'separate' | 'story';

export const DEFAULT_MIND_SOURCE: MindSourceMode = 'separate';
export const DEFAULT_MIND_REUSE_NATIVE = true;
export const MIND_NATIVE_HINTS_MAX_LEN = 200;

export function normalizeMindSource(v: unknown): MindSourceMode {
  return v === 'story' ? 'story' : 'separate';
}

export function normalizeMindNativeHints(v: unknown): string {
  return typeof v === 'string' ? v.trim().slice(0, MIND_NATIVE_HINTS_MAX_LEN) : '';
}

export interface StoryInnerVoiceEntry {
  name: string;
  innerVoice: string;
  wants: string;
  move: string;
}

export interface StoryInnerVoiceExtraction {
  cleanedText: string;
  entries: StoryInnerVoiceEntry[];
  foundTag: boolean;
  keptRawForSafety?: boolean;
}

export type NativeInnerVoiceSource = 'jsonpatch' | 'mvu_stat' | 'xml_tag' | 'status_field';

export interface NativeInnerVoiceDetection {
  detected: boolean;
  source?: NativeInnerVoiceSource;
  sampleCount: number;
}

const MAX_STORY_INNER_VOICES = 6;
const MAX_FIELD_LEN = 400;

// Matches optional markdown fence that exclusively wraps <ce_inner_voice>...</ce_inner_voice>
const FENCED_INNER_VOICE_RE =
  /```(?:xml|json|html|txt)?[ \t]*\r?\n?[ \t]*<ce_inner_voice(?:\s[^>]*)?>([\s\S]*?)<\/ce_inner_voice\s*>[ \t]*\r?\n?[ \t]*```/gi;

// Matches standard or attributed <ce_inner_voice>...</ce_inner_voice> blocks anywhere in text
const INNER_VOICE_TAG_RE = /<ce_inner_voice(?:\s[^>]*)?>([\s\S]*?)<\/ce_inner_voice\s*>/gi;

// Matches a truncated unclosed trailing <ce_inner_voice> tag (e.g. max_tokens cutoff at end of draft)
const UNCLOSED_TRAILING_TAG_RE = /<ce_inner_voice(?:\s[^>]*)?>[\s\S]*$/i;

function cleanField(v: unknown, maxLen = MAX_FIELD_LEN): string {
  if (typeof v !== 'string') return '';
  return v.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

/**
 * Build a compact, zero-style-intrusion system note instructing the main story model
 * to append a hidden `<ce_inner_voice>...</ce_inner_voice>` JSON block after the reply.
 */
export function buildStoryInnerVoiceInstruction(targets: ReadonlyArray<{ name: string }> = []): string {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const t of targets) {
    const clean = cleanField(t?.name, 80);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(clean);
    if (names.length >= MAX_STORY_INNER_VOICES) break;
  }

  const targetHint = names.length
    ? `\n- 近期在场/相关具名角色参考：${names.join('、')}（不限于此，若本轮有其他新登场或实际参与互动的具名角色也可一并写入）。`
    : '\n- 仅写本轮在场或实际参与互动的具名非玩家角色。';

  return [
    '[系统后台采集附注 · 绝不改变正文文风、字数与叙事视角]',
    '在整条正文完全写完后追加一个隐藏 XML 块（若当前预设通过任意工具/函数调用输出回复，请将 <ce_inner_voice>...</ce_inner_voice> 附在承载正文的主要字符串参数最末尾；若使用普通文本回复，则直接附在正文最末尾），严格采用以下 JSON 结构：',
    '<ce_inner_voice>',
    '{"voices":[{"name":"角色名","inner_voice":"用该角色本人的第一人称口吻，写1～2句此刻藏在心底没说出口的真实心里话","wants":"可选·一句简短当下想法/目标","move":"可选·一句简短打算"}]}',
    '</ce_inner_voice>',
    '规则：',
    `- 只写本轮在场或实际参与互动的具名非玩家角色，最多 ${MAX_STORY_INNER_VOICES} 位；若本轮无具名非玩家角色可省略此块。${targetHint}`,
    '- 严禁把玩家角色写入 voices，严禁把无名路人、泛指杂兵或匿名黑影写入 voices。',
    '- inner_voice 必须用该角色本人的第一人称真实口吻与当下情绪（1～2 句），不要写成第三人称公文总结或战报。',
    '- <ce_inner_voice>...</ce_inner_voice> 仅供系统后台采集后自动隐藏，绝不要在正文中提及或解释该标签。',
  ].join('\n');
}

function tryJsonParse(raw: string): unknown {
  const text = raw.trim();
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    // Retry after removing trailing commas before } or ]
    try {
      return JSON.parse(text.replace(/,\s*([}\]])/g, '$1'));
    } catch {
      return undefined;
    }
  }
}

function parseVoiceBlockPayload(rawInner: string): StoryInnerVoiceEntry[] {
  let body = String(rawInner || '')
    .replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, '')
    .trim();
  if (!body) return [];

  // Strip optional markdown code fence inside the tag
  const fence = /^```(?:json|jsonc|txt)?\s*([\s\S]*?)\s*```$/i.exec(body);
  if (fence) body = fence[1].trim();

  let parsed = tryJsonParse(body);
  if (parsed === undefined) {
    // Salvage outermost {...} or [...] slice when stray text wraps the JSON
    const objStart = body.indexOf('{');
    const objEnd = body.lastIndexOf('}');
    const arrStart = body.indexOf('[');
    const arrEnd = body.lastIndexOf(']');
    if (objStart >= 0 && objEnd > objStart && (arrStart < 0 || objStart < arrStart)) {
      parsed = tryJsonParse(body.slice(objStart, objEnd + 1));
    } else if (arrStart >= 0 && arrEnd > arrStart) {
      parsed = tryJsonParse(body.slice(arrStart, arrEnd + 1));
    }
  }
  if (!parsed || typeof parsed !== 'object') return [];

  let items: unknown[] = [];
  if (Array.isArray(parsed)) {
    items = parsed;
  } else {
    const rec = parsed as Record<string, unknown>;
    if (Array.isArray(rec.voices)) items = rec.voices;
    else if (Array.isArray(rec.minds)) items = rec.minds;
    else if (typeof rec.name === 'string' || typeof rec.character === 'string' || typeof rec.who === 'string') {
      items = [rec];
    }
  }

  const out: StoryInnerVoiceEntry[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const name = cleanField(rec.name ?? rec.character ?? rec.who ?? rec.id, 120);
    if (!name) continue;
    const innerVoice = cleanField(rec.inner_voice ?? rec.innerVoice ?? rec.voice ?? rec.thought, MAX_FIELD_LEN);
    const wants = cleanField(rec.wants ?? rec.want, MAX_FIELD_LEN);
    const move = cleanField(rec.move ?? rec.plan, MAX_FIELD_LEN);
    if (!innerVoice && !wants && !move) continue;
    out.push({ name, innerVoice, wants, move });
  }
  return out;
}

function spliceRanges(source: string, ranges: ReadonlyArray<{ start: number; end: number }>): string {
  if (!ranges.length) return source;
  // Sort ascending and merge any overlapping spans
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  const merged: { start: number; end: number }[] = [];
  for (const r of sorted) {
    const prev = merged[merged.length - 1];
    if (prev && r.start <= prev.end) {
      prev.end = Math.max(prev.end, r.end);
    } else {
      merged.push({ ...r });
    }
  }

  let result = '';
  let cursor = 0;
  for (const r of merged) {
    let start = r.start;
    let end = r.end;

    // Inspect surrounding line boundaries to remove the tag line cleanly without damaging adjacent tags
    let lineStart = start;
    while (lineStart > cursor && (source[lineStart - 1] === ' ' || source[lineStart - 1] === '\t')) {
      lineStart--;
    }
    const atLineStart = lineStart === 0 || source[lineStart - 1] === '\n' || source[lineStart - 1] === '\r';

    let lineEnd = end;
    while (lineEnd < source.length && (source[lineEnd] === ' ' || source[lineEnd] === '\t')) {
      lineEnd++;
    }
    const hasTrailingCrlf = source[lineEnd] === '\r' && source[lineEnd + 1] === '\n';
    const hasTrailingLf = source[lineEnd] === '\n';
    const atLineEnd = lineEnd === source.length || hasTrailingCrlf || hasTrailingLf;

    if (atLineStart && atLineEnd) {
      start = lineStart;
      if (hasTrailingCrlf) end = lineEnd + 2;
      else if (hasTrailingLf) end = lineEnd + 1;
      else end = lineEnd;
    }

    result += source.slice(cursor, start);
    cursor = end;
  }
  result += source.slice(cursor);

  // Normalize excessive blank lines left at removal boundaries while keeping surrounding markup intact
  const startedAtTop = merged[0].start === 0 || /^[\s\r\n]*$/.test(source.slice(0, merged[0].start));
  const touchedEnd = merged[merged.length - 1].end === source.length || /^[\s\r\n]*$/.test(source.slice(merged[merged.length - 1].end));
  result = result.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n');
  if (startedAtTop) result = result.replace(/^\n+/, '');
  if (touchedEnd) result = result.replace(/\s+$/, '');
  return result;
}

/**
 * Extract all `<ce_inner_voice>...</ce_inner_voice>` payloads from a story draft and return
 * `cleanedText` with the hidden tags seamlessly stripped (leaving surrounding tags like
 * `</story_scene>` / `<status>` 100% intact).
 *
 * Safety invariant: if stripping would leave `cleanedText.trim()` empty (e.g. model accidentally
 * wrapped the whole reply inside `<ce_inner_voice>`), returns `rawText` unchanged with `entries: []`.
 */
export function extractStoryInnerVoices(
  rawText: string,
  opts?: { allowStandalone?: boolean },
): StoryInnerVoiceExtraction {
  if (!rawText || !/<ce_inner_voice\b/i.test(rawText)) {
    return { cleanedText: rawText, entries: [], foundTag: false };
  }

  const ranges: { start: number; end: number }[] = [];
  const rawPayloads: string[] = [];

  // 1) Match fenced blocks exclusively wrapping <ce_inner_voice>...</ce_inner_voice>
  FENCED_INNER_VOICE_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = FENCED_INNER_VOICE_RE.exec(rawText)) !== null) {
    ranges.push({ start: m.index, end: m.index + m[0].length });
    rawPayloads.push(m[1]);
  }

  // 2) Match bare <ce_inner_voice>...</ce_inner_voice> blocks outside already-matched fenced ranges
  INNER_VOICE_TAG_RE.lastIndex = 0;
  while ((m = INNER_VOICE_TAG_RE.exec(rawText)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    const alreadyCovered = ranges.some((r) => start >= r.start && end <= r.end);
    if (!alreadyCovered) {
      ranges.push({ start, end });
      rawPayloads.push(m[1]);
    }
  }

  // 3) Check for a truncated unclosed trailing <ce_inner_voice> tag (after closed tags)
  let cleaned = spliceRanges(rawText, ranges);
  const unclosed = UNCLOSED_TRAILING_TAG_RE.exec(cleaned);
  let foundTag = ranges.length > 0;
  if (unclosed) {
    foundTag = true;
    const tail = unclosed[0];
    // Only trim an unclosed trailing block when it does not swallow closing wrapper tags like </story_scene>
    if (!/<\/[a-z_][\w-]*\s*>/i.test(tail.slice(tail.indexOf('>') + 1))) {
      cleaned = cleaned.slice(0, unclosed.index).replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '');
    }
  }

  // Safety guard: NEVER discard the story reply if stripping leaves nothing (bypassed for read-only side channels)!
  if (!cleaned.trim() && !opts?.allowStandalone) {
    return { cleanedText: rawText, entries: [], foundTag: true, keptRawForSafety: true };
  }

  // Merge entries across multiple blocks by normalized character name (cap at MAX_STORY_INNER_VOICES)
  const mergedMap = new Map<string, StoryInnerVoiceEntry>();
  for (const payload of rawPayloads) {
    for (const item of parseVoiceBlockPayload(payload)) {
      const key = item.name.toLowerCase();
      const prev = mergedMap.get(key);
      if (prev) {
        mergedMap.set(key, {
          name: prev.name,
          innerVoice: item.innerVoice || prev.innerVoice,
          wants: item.wants || prev.wants,
          move: item.move || prev.move,
        });
      } else if (mergedMap.size < MAX_STORY_INNER_VOICES) {
        mergedMap.set(key, item);
      }
    }
  }

  return {
    cleanedText: cleaned,
    entries: [...mergedMap.values()],
    foundTag,
  };
}

// =============================================================================================
// M28.13b: Strictly read-only native card / preset inner-voice detection & extraction
// (MVU <UpdateVariable>/<JSONPatch> & _.set, standalone thought XML tags, explicit <status>
// fields, and MVU stat_data snapshots). NEVER mutates or strips native card markup.
// =============================================================================================

const MAX_NATIVE_HINTS = 12;
const SAFE_XML_TAG_RE = /^[\p{L}_][\p{L}\d_-]{0,39}$/u;

const RESERVED_NATIVE_HINT_NAMES = new Set<string>([
  'think', 'thinking', 'analysis', 'reasoning', 'thought_process',
  'story_driver', 'combat_driver', 'story_scene', 'selection',
  'script', 'style', 'iframe', 'object', 'embed',
  'ce_inner_voice', 'updatevariable', 'jsonpatch', 'statusplaceholder',
  'html', 'head', 'body', 'div', 'span', 'p', 'a', 'img', 'svg',
]);

const BUILTIN_VOICE_FIELD_NAMES: readonly string[] = [
  '内心想法', '心里话', '内心独白', '内心OS', '心理活动', '心声',
  '真实想法', '内心活动', '潜台词', '暗想', '内心吐槽', '心底话',
  'inner_voice', 'innerVoice', 'inner_thought', 'inner_thoughts',
  'inner_monologue', 'internal_thoughts', 'thoughts', 'thought',
  'monologue', 'mind_voice',
];

const BUILTIN_CHAR_CONTAINERS = new Set<string>([
  '角色', '人物', '角色列表', '人物列表', '同行角色', '在场角色',
  '攻略角色', '伙伴', '角色状态', '人物状态',
  'npc', 'npcs', 'character', 'characters', 'cast', 'companions', 'people',
]);

const BUILTIN_SUB_CONTAINERS = new Set<string>([
  '状态', '当前状态', '心理', '内心', '想法', '信息', '详情',
  'state', 'status', 'mind', 'mental', 'psychology', 'info', 'detail', 'details',
]);

const BUILTIN_STANDALONE_TAGS: readonly string[] = [
  'inner_thought', 'inner_thoughts', 'inner_voice', 'mind', 'thoughts',
  '心里话', '内心独白', '内心想法', '心理活动',
];

const BUILTIN_STATUS_TAGS: readonly string[] = [
  'status', '角色状态', '人物状态',
];

const RESERVED_NON_CHAR_KEYS = new Set<string>([
  '世界', '世界信息', '世界状态', '当前时间', '时间', '日期', '地点', '当前地点', '位置', '场景',
  '系统', '任务', '剧情', '全局', '摘要', '总结', '玩家', '主角', '我', '你', '状态', '状态栏',
  '信息', '设置', '备注', '说明', '历史', '记录', '事件', '关系', '物品', '背包', '装备', '服装',
  'world', 'time', 'date', 'location', 'place', 'scene', 'system', 'quest', 'quests',
  'story', 'global', 'summary', 'player', 'protagonist', 'user', 'mc', 'you', 'me',
  'status', 'state', 'info', 'meta', 'notes', 'note', 'history', 'events', 'items', 'inventory',
  'voices', 'minds', 'name', 'id', 'inner_voice', 'innervoice', 'wants', 'move',
]);

const STATUS_ATTR_KEYS = new Set<string>([
  '心情', '情绪', '心境', '好感', '好感度', '信任', '信任度', '亲密', '亲密度',
  '体力', '生命', '生命值', '血量', '魔力', '精力', '理智', '伤势', '健康',
  '衣着', '着装', '服饰', '穿搭', '装扮', '外貌', '外观', '武器', '佩饰', '手持', '携带', '随身', '随身物',
  '身份', '职业', '称号', '头衔', '阵营', '势力', '组织', '年龄', '性别', '种族',
  '目标', '当前目标', '目的', '计划', '行动', '当前行动', '动作', '姿态', '表情', '神态',
  '所在', '所在位置', '当前位置', '在场', '状态概述', '概况', '评价', '印象', '态度', '称呼', '对你的看法',
  'mood', 'emotion', 'feelings', 'affinity', 'favor', 'trust', 'intimacy', 'hp', 'mp', 'sp', 'stamina', 'health',
  'outfit', 'clothing', 'attire', 'appearance', 'weapon', 'weapons', 'equipment', 'gear', 'carried',
  'role', 'title', 'faction', 'age', 'gender', 'goal', 'objective', 'action', 'pose', 'expression',
  'position', 'attitude', 'impression', 'bond', 'relation', 'relationship',
]);

const EMPTY_VOICE_PLACEHOLDER_RE = /^(?:无|暂无|无变化|没有|空|未知|略|none|null|n\/?a|empty|[-—–_~?？.。…]+)$/i;

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeFieldKey(s: string): string {
  return s.trim().toLowerCase();
}

function isReservedNonCharKey(raw: string): boolean {
  const clean = raw.trim();
  if (!clean) return true;
  if (clean.startsWith('_') || clean.startsWith('$')) return true;
  const low = clean.toLowerCase();
  if (RESERVED_NON_CHAR_KEYS.has(low) || BUILTIN_CHAR_CONTAINERS.has(low)) return true;
  return false;
}

function unwrapMvuString(v: unknown): string {
  if (typeof v === 'string') {
    const clean = cleanField(v, MAX_FIELD_LEN);
    return clean && !EMPTY_VOICE_PLACEHOLDER_RE.test(clean) ? clean : '';
  }
  if (Array.isArray(v) && v.length >= 1 && v.length <= 3 && typeof v[0] === 'string') {
    const clean = cleanField(v[0], MAX_FIELD_LEN);
    return clean && !EMPTY_VOICE_PLACEHOLDER_RE.test(clean) ? clean : '';
  }
  return '';
}

function unwrapMvuObject(v: unknown): Record<string, unknown> | null {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    return v as Record<string, unknown>;
  }
  if (Array.isArray(v) && v.length >= 1 && v.length <= 3 && v[0] && typeof v[0] === 'object' && !Array.isArray(v[0])) {
    return v[0] as Record<string, unknown>;
  }
  return null;
}

/**
 * Parse user-supplied custom inner-voice tag or field name hints.
 * Splits by comma / Chinese comma / ideographic comma / semicolon / whitespace,
 * strips stray angle brackets, filters reserved/dangerous names, deduplicates, and caps at 12.
 */
export function parseNativeInnerVoiceHints(raw?: string): string[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  const parts = raw
    .slice(0, MIND_NATIVE_HINTS_MAX_LEN)
    .split(/[,，、;；\s]+/)
    .map((p) => p.replace(/^[</]+|[>/]+$/g, '').trim())
    .filter(Boolean);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    if (part.length > 40) continue;
    const low = part.toLowerCase();
    if (RESERVED_NATIVE_HINT_NAMES.has(low) || seen.has(low)) continue;
    seen.add(low);
    out.push(part);
    if (out.length >= MAX_NATIVE_HINTS) break;
  }
  return out;
}

function buildFieldNameSet(customHints?: string): { set: Set<string>; list: string[] } {
  const custom = parseNativeInnerVoiceHints(customHints);
  const list: string[] = [];
  const set = new Set<string>();
  for (const name of [...BUILTIN_VOICE_FIELD_NAMES, ...custom]) {
    const low = normalizeFieldKey(name);
    if (!low || set.has(low)) continue;
    set.add(low);
    list.push(name);
  }
  return { set, list };
}

function mergeVoiceEntry(map: Map<string, StoryInnerVoiceEntry>, entry: StoryInnerVoiceEntry): void {
  const name = cleanField(entry.name, 80);
  const innerVoice = cleanField(entry.innerVoice, MAX_FIELD_LEN);
  const wants = cleanField(entry.wants, MAX_FIELD_LEN);
  const move = cleanField(entry.move, MAX_FIELD_LEN);
  if (!name || isReservedNonCharKey(name)) return;
  if (!innerVoice && !wants && !move) return;
  if (innerVoice && EMPTY_VOICE_PLACEHOLDER_RE.test(innerVoice) && !wants && !move) return;
  const key = name.toLowerCase();
  const prev = map.get(key);
  if (prev) {
    map.set(key, {
      name: prev.name,
      innerVoice: innerVoice || prev.innerVoice,
      wants: wants || prev.wants,
      move: move || prev.move,
    });
  } else if (map.size < MAX_STORY_INNER_VOICES) {
    map.set(key, { name, innerVoice, wants, move });
  }
}

function resolveCharFromPathSegments(
  rawSegments: string[],
  fieldSet: ReadonlySet<string>,
): { charName: string; isWholeCharObject?: boolean } | null {
  const segs = rawSegments.map((s) => s.trim()).filter(Boolean);
  if (!segs.length) return null;

  // Handle MVU tuple index update: /角色/<name>/<field>/0
  let effective = segs;
  if (effective.length >= 3 && effective[effective.length - 1] === '0' && fieldSet.has(normalizeFieldKey(effective[effective.length - 2]))) {
    effective = effective.slice(0, -1);
  }

  const lastLow = normalizeFieldKey(effective[effective.length - 1]);
  if (fieldSet.has(lastLow) && effective.length >= 2) {
    // 1. Check for explicit character container segment (e.g. /角色/<name>/<field> or /世界/角色/<name>/状态/<field>)
    for (let i = 0; i < effective.length - 2; i++) {
      if (BUILTIN_CHAR_CONTAINERS.has(normalizeFieldKey(effective[i]))) {
        const cand = effective[i + 1];
        if (cand && !isReservedNonCharKey(cand) && !fieldSet.has(normalizeFieldKey(cand))) {
          return { charName: cand };
        }
      }
    }
    // 2. Direct /<name>/<field>
    if (effective.length === 2) {
      const cand = effective[0];
      if (!isReservedNonCharKey(cand) && !BUILTIN_SUB_CONTAINERS.has(normalizeFieldKey(cand))) {
        return { charName: cand };
      }
    }
    // 3. /<name>/<sub-container>/<field>
    if (effective.length === 3 && BUILTIN_SUB_CONTAINERS.has(normalizeFieldKey(effective[1]))) {
      const cand = effective[0];
      if (!isReservedNonCharKey(cand)) return { charName: cand };
    }
    return null;
  }

  // 4. Whole character object patch: /角色/<name> -> { 内心想法: "..." }
  if (effective.length >= 2 && BUILTIN_CHAR_CONTAINERS.has(normalizeFieldKey(effective[effective.length - 2]))) {
    const cand = effective[effective.length - 1];
    if (cand && !isReservedNonCharKey(cand)) {
      return { charName: cand, isWholeCharObject: true };
    }
  }
  return null;
}

function findVoiceInCharObject(obj: Record<string, unknown>, fieldSet: ReadonlySet<string>): string {
  for (const [k, v] of Object.entries(obj)) {
    if (k.startsWith('_') || k.startsWith('$')) continue;
    if (fieldSet.has(normalizeFieldKey(k))) {
      const text = unwrapMvuString(v);
      if (text) return text;
    }
  }
  for (const [k, v] of Object.entries(obj)) {
    if (k.startsWith('_') || k.startsWith('$')) continue;
    if (BUILTIN_SUB_CONTAINERS.has(normalizeFieldKey(k))) {
      const sub = unwrapMvuObject(v);
      if (!sub) continue;
      for (const [sk, sv] of Object.entries(sub)) {
        if (sk.startsWith('_') || sk.startsWith('$')) continue;
        if (fieldSet.has(normalizeFieldKey(sk))) {
          const text = unwrapMvuString(sv);
          if (text) return text;
        }
      }
    }
  }
  return '';
}

function splitLegacyMvuPath(rawPath: string): string[] {
  const segs: string[] = [];
  // Supports both dot notation (`角色.苏晚.内心想法`) and bracket notation (`角色['苏晚']["内心想法"]`)
  const tokenRe = /\[\s*['"]([^'"]+)['"]\s*\]|([^.[\]]+)/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(rawPath)) !== null) {
    const seg = (m[1] ?? m[2] ?? '').trim();
    if (seg) segs.push(seg);
  }
  return segs;
}

function unescapeJsString(raw: string): string {
  return raw.replace(/\\(["'\\nrt])/g, (_all, ch: string) => {
    if (ch === 'n') return '\n';
    if (ch === 'r') return '\r';
    if (ch === 't') return '\t';
    return ch;
  });
}

function extractFromJsonPatchBlocks(rawText: string, fieldSet: ReadonlySet<string>): StoryInnerVoiceEntry[] {
  const map = new Map<string, StoryInnerVoiceEntry>();

  const parsePatchArray = (payload: string) => {
    let body = payload.replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, '').trim();
    const fence = /^```(?:json|jsonc|txt)?\s*([\s\S]*?)\s*```$/i.exec(body);
    if (fence) body = fence[1].trim();
    let parsed = tryJsonParse(body);
    if (parsed === undefined) {
      const arrStart = body.indexOf('[');
      const arrEnd = body.lastIndexOf(']');
      if (arrStart >= 0 && arrEnd > arrStart) {
        parsed = tryJsonParse(body.slice(arrStart, arrEnd + 1));
      }
    }
    if (!Array.isArray(parsed)) return;
    for (const op of parsed) {
      if (!op || typeof op !== 'object' || Array.isArray(op)) continue;
      const rec = op as Record<string, unknown>;
      const kind = typeof rec.op === 'string' ? rec.op.trim().toLowerCase() : '';
      if (kind !== 'replace' && kind !== 'add') continue;
      if (typeof rec.path !== 'string' || !rec.path.trim()) continue;
      const segs = rec.path
        .replace(/^\/+/, '')
        .split('/')
        .map((s) => s.replace(/~1/g, '/').replace(/~0/g, '~'));
      const resolved = resolveCharFromPathSegments(segs, fieldSet);
      if (!resolved) continue;
      if (resolved.isWholeCharObject) {
        const obj = unwrapMvuObject(rec.value);
        if (!obj) continue;
        const voice = findVoiceInCharObject(obj, fieldSet);
        if (voice) mergeVoiceEntry(map, { name: resolved.charName, innerVoice: voice, wants: '', move: '' });
      } else {
        const voice = unwrapMvuString(rec.value);
        if (voice) mergeVoiceEntry(map, { name: resolved.charName, innerVoice: voice, wants: '', move: '' });
      }
    }
  };

  // 1) Explicit <JSONPatch>...</JSONPatch> blocks
  const jsonPatchRe = /<JSONPatch(?:\s[^>]*)?>([\s\S]*?)<\/JSONPatch\s*>/gi;
  let m: RegExpExecArray | null;
  let sawJsonPatchTag = false;
  while ((m = jsonPatchRe.exec(rawText)) !== null) {
    sawJsonPatchTag = true;
    parsePatchArray(m[1]);
  }

  // 2) <UpdateVariable>...</UpdateVariable> blocks: legacy _.set(...) calls (or embedded patch array if no <JSONPatch> tag)
  const updateVarRe = /<UpdateVariable(?:\s[^>]*)?>([\s\S]*?)<\/UpdateVariable\s*>/gi;
  const legacyScanTargets: string[] = [];
  while ((m = updateVarRe.exec(rawText)) !== null) {
    const inner = m[1];
    if (!sawJsonPatchTag && /^\s*(?:```(?:json)?\s*)?\[/i.test(inner)) {
      parsePatchArray(inner);
    }
    legacyScanTargets.push(inner);
  }
  if (!legacyScanTargets.length && rawText.includes('_.set(')) {
    legacyScanTargets.push(rawText);
  }

  // Legacy MVU macro: _.set('角色.苏晚.内心想法', '...') or _.set("角色['苏晚']['内心想法']", ["...", "comment"])
  const legacySetRe = /_\.set\(\s*(['"])((?:\\.|(?!\1)[^\\])*)\1\s*,\s*(?:(\[\s*)?(['"])((?:\\.|(?!\4)[^\\])*)\4)/g;
  for (const chunk of legacyScanTargets) {
    legacySetRe.lastIndex = 0;
    let sm: RegExpExecArray | null;
    while ((sm = legacySetRe.exec(chunk)) !== null) {
      const pathStr = unescapeJsString(sm[2]);
      const valStr = unescapeJsString(sm[5]);
      const segs = splitLegacyMvuPath(pathStr);
      const resolved = resolveCharFromPathSegments(segs, fieldSet);
      if (!resolved || resolved.isWholeCharObject) continue;
      const voice = unwrapMvuString(valStr);
      if (voice) mergeVoiceEntry(map, { name: resolved.charName, innerVoice: voice, wants: '', move: '' });
    }
  }

  return [...map.values()];
}

function cleanSpeakerHeading(raw: string): string {
  return raw
    .replace(/^\s*(?:[-*•·>+#]+\s*)*/, '')
    .replace(/^\*\*|\*\*$/g, '')
    .replace(/^[【\[（(《「『]\s*|\s*[】\]）)》」』]$/g, '')
    .replace(/\s*[（(][^)）]{1,16}[)）]\s*$/, '')
    .replace(/[:：]\s*$/, '')
    .trim();
}

function isPlausibleCharName(name: string): boolean {
  if (!name || name.length > 24) return false;
  if (isReservedNonCharKey(name)) return false;
  if (/[。！？!?\n\r]/.test(name)) return false;
  return true;
}

function extractFromStandaloneThoughtTags(
  rawText: string,
  fieldSet: ReadonlySet<string>,
  customHints?: string,
): StoryInnerVoiceEntry[] {
  const custom = parseNativeInnerVoiceHints(customHints);
  const tagNames: string[] = [];
  const seenTag = new Set<string>();
  for (const t of [...BUILTIN_STANDALONE_TAGS, ...custom]) {
    const low = t.toLowerCase();
    if (seenTag.has(low) || RESERVED_NATIVE_HINT_NAMES.has(low)) continue;
    if (!SAFE_XML_TAG_RE.test(t)) continue;
    seenTag.add(low);
    tagNames.push(t);
  }
  if (!tagNames.length) return [];

  // Mask out <UpdateVariable> / <JSONPatch> / <ce_inner_voice> blocks so we only inspect standalone thought tags
  const masked = rawText
    .replace(/<ce_inner_voice(?:\s[^>]*)?>[\s\S]*?<\/ce_inner_voice\s*>/gi, '')
    .replace(/<UpdateVariable(?:\s[^>]*)?>[\s\S]*?<\/UpdateVariable\s*>/gi, '')
    .replace(/<JSONPatch(?:\s[^>]*)?>[\s\S]*?<\/JSONPatch\s*>/gi, '');

  const map = new Map<string, StoryInnerVoiceEntry>();
  const tagAlt = tagNames.map(escapeRegExp).join('|');
  const tagRe = new RegExp(`<(${tagAlt})(?:\\s[^<>]*)?>([\\s\\S]*?)<\\/\\1\\s*>`, 'gi');
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(masked)) !== null) {
    const body = String(m[2] || '')
      .replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, '')
      .trim();
    if (!body) continue;

    // 1) Try standard JSON shapes first ({"voices":[...]}, [{...}], {"角色名":"心里话"})
    const jsonEntries = parseVoiceBlockPayload(body);
    if (jsonEntries.length) {
      for (const e of jsonEntries) mergeVoiceEntry(map, e);
      continue;
    }
    const fence = /^```(?:json|jsonc|txt)?\s*([\s\S]*?)\s*```$/i.exec(body);
    const parsedObj = tryJsonParse(fence ? fence[1] : body);
    if (parsedObj && typeof parsedObj === 'object' && !Array.isArray(parsedObj)) {
      let addedFromMap = false;
      for (const [k, v] of Object.entries(parsedObj as Record<string, unknown>)) {
        const charName = cleanSpeakerHeading(k);
        if (!isPlausibleCharName(charName)) continue;
        const direct = unwrapMvuString(v);
        if (direct) {
          mergeVoiceEntry(map, { name: charName, innerVoice: direct, wants: '', move: '' });
          addedFromMap = true;
          continue;
        }
        const subObj = unwrapMvuObject(v);
        if (subObj) {
          const innerVoice = findVoiceInCharObject(subObj, fieldSet);
          const wants = unwrapMvuString(subObj.wants ?? subObj.want);
          const move = unwrapMvuString(subObj.move ?? subObj.plan);
          if (innerVoice || wants || move) {
            mergeVoiceEntry(map, { name: charName, innerVoice, wants, move });
            addedFromMap = true;
          }
        }
      }
      if (addedFromMap) continue;
    }

    // 2) Line-based parsing inside standalone thought tag (e.g. `- 林青：……`, `【林青】……`, `林青：……`)
    const lines = body.split(/\r?\n/);
    let currentChar = '';
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      // 【角色名】心里话正文  OR  【角色名】 (header)
      const bracketMatch = /^(?:[-*•·]\s*)?[【\[]([^】\]]{1,24})[】\]]\s*(.*)$/.exec(line);
      if (bracketMatch) {
        const speaker = cleanSpeakerHeading(bracketMatch[1]);
        const rest = bracketMatch[2].replace(/^[:：]\s*/, '').trim();
        if (isPlausibleCharName(speaker)) {
          currentChar = speaker;
          if (rest) {
            const strippedField = rest.replace(/^[^:：]{1,12}[:：]\s*/, (prefix) => {
              const lbl = prefix.replace(/[:：]\s*$/, '').trim();
              return fieldSet.has(normalizeFieldKey(lbl)) ? '' : prefix;
            });
            const voice = unwrapMvuString(strippedField);
            if (voice) mergeVoiceEntry(map, { name: speaker, innerVoice: voice, wants: '', move: '' });
          }
        } else {
          currentChar = '';
        }
        continue;
      }

      // - 角色名：心里话正文  OR  角色名: 心里话正文
      const colonMatch = /^(?:[-*•·]\s*)?(?:\*\*)?([^:：\n]{1,24})(?:\*\*)?\s*[:：]\s*(.*)$/.exec(line);
      if (colonMatch) {
        const rawKey = cleanSpeakerHeading(colonMatch[1]);
        const rest = colonMatch[2].trim();
        if (fieldSet.has(normalizeFieldKey(rawKey))) {
          if (currentChar && rest) {
            const voice = unwrapMvuString(rest);
            if (voice) mergeVoiceEntry(map, { name: currentChar, innerVoice: voice, wants: '', move: '' });
          }
          continue;
        }
        if (isPlausibleCharName(rawKey)) {
          currentChar = rawKey;
          if (rest) {
            const voice = unwrapMvuString(rest);
            if (voice) mergeVoiceEntry(map, { name: rawKey, innerVoice: voice, wants: '', move: '' });
          }
          continue;
        }
      }

      // Continuation monologue line under an active speaker heading
      if (currentChar) {
        const voice = unwrapMvuString(line.replace(/^[-*•·]\s*/, ''));
        if (voice) mergeVoiceEntry(map, { name: currentChar, innerVoice: voice, wants: '', move: '' });
      }
    }
  }

  return [...map.values()];
}

function extractFromStatusBlocks(
  rawText: string,
  fieldInfo: { set: ReadonlySet<string>; list: readonly string[] },
  customHints?: string,
): StoryInnerVoiceEntry[] {
  const custom = parseNativeInnerVoiceHints(customHints);
  const statusTags: string[] = [...BUILTIN_STATUS_TAGS];
  const seenTag = new Set<string>(statusTags.map((s) => s.toLowerCase()));
  for (const h of custom) {
    const low = h.toLowerCase();
    if (!seenTag.has(low) && !RESERVED_NATIVE_HINT_NAMES.has(low) && SAFE_XML_TAG_RE.test(h)) {
      seenTag.add(low);
      statusTags.push(h);
    }
  }

  const tagAlt = statusTags.map(escapeRegExp).join('|');
  const statusRe = new RegExp(`<(${tagAlt})(?:\\s[^<>]*)?>([\\s\\S]*?)<\\/\\1\\s*>`, 'gi');
  const fieldAlt = fieldInfo.list
    .slice()
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join('|');
  if (!fieldAlt) return [];

  // Strict explicit-field matchers ONLY: ordinary action/status summaries NEVER match!
  const explicitFieldLineRe = new RegExp(`^(?:[-*•·]\\s*)?(?:\\*\\*)?(?:${fieldAlt})(?:\\*\\*)?\\s*[:：]\\s*(.+)$`, 'i');
  const inlineBracketFieldRe = new RegExp(
    `^(?:[-*•·]\\s*)?[【\\[]([^】\\]]{1,24})[】\\]]\\s*(?:[|｜·—\\-/;；,，]\\s*)?(?:\\*\\*)?(?:${fieldAlt})(?:\\*\\*)?\\s*[:：]\\s*(.+)$`,
    'i',
  );
  const inlineSepFieldRe = new RegExp(
    `^(?:[-*•·]\\s*)?(?:\\*\\*)?([^|｜:：\\n]{1,24})(?:\\*\\*)?\\s*(?:[|｜·—\\-/;；,，]|[:：][^|｜\\n]*[|｜·—\\-/;；,，])\\s*(?:\\*\\*)?(?:${fieldAlt})(?:\\*\\*)?\\s*[:：]\\s*(.+)$`,
    'i',
  );
  const inlineDirectFieldRe = new RegExp(
    `^(?:[-*•·]\\s*)?(?:\\*\\*)?([^:：\\n]{1,24})(?:\\*\\*)?\\s*[:：]\\s*(?:\\*\\*)?(?:${fieldAlt})(?:\\*\\*)?\\s*[:：]\\s*(.+)$`,
    'i',
  );

  const map = new Map<string, StoryInnerVoiceEntry>();
  let m: RegExpExecArray | null;
  while ((m = statusRe.exec(rawText)) !== null) {
    const body = String(m[2] || '').replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, '');
    const lines = body.split(/\r?\n/);
    let currentChar = '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      // 1) Inline `【苏晚】内心想法：……`
      const bm = inlineBracketFieldRe.exec(line);
      if (bm) {
        const speaker = cleanSpeakerHeading(bm[1]);
        const voice = unwrapMvuString(bm[2]);
        if (isPlausibleCharName(speaker) && voice) {
          currentChar = speaker;
          mergeVoiceEntry(map, { name: speaker, innerVoice: voice, wants: '', move: '' });
        }
        continue;
      }

      // 2) Inline `- 苏晚 | 内心想法：……` or `- 苏晚：表面平静 | 心里话：……`
      const sm = inlineSepFieldRe.exec(line);
      if (sm) {
        const speaker = cleanSpeakerHeading(sm[1]);
        const voice = unwrapMvuString(sm[2]);
        if (isPlausibleCharName(speaker) && voice) {
          currentChar = speaker;
          mergeVoiceEntry(map, { name: speaker, innerVoice: voice, wants: '', move: '' });
        }
        continue;
      }

      // 3) Inline `- 苏晚：心里话：……`
      const dm = inlineDirectFieldRe.exec(line);
      if (dm) {
        const speaker = cleanSpeakerHeading(dm[1]);
        const voice = unwrapMvuString(dm[2]);
        if (isPlausibleCharName(speaker) && voice) {
          currentChar = speaker;
          mergeVoiceEntry(map, { name: speaker, innerVoice: voice, wants: '', move: '' });
        }
        continue;
      }

      // 4) Explicit indented/bullet field line under a character heading: `  内心想法：……`
      const fm = explicitFieldLineRe.exec(line);
      if (fm) {
        if (currentChar) {
          const voice = unwrapMvuString(fm[1]);
          if (voice) mergeVoiceEntry(map, { name: currentChar, innerVoice: voice, wants: '', move: '' });
        }
        continue;
      }

      // 5) Character heading lines (strictly updates `currentChar`, NEVER emits a voice by itself!)
      const bracketHead = /^(?:[-*•·#]+\s*)?[【\[]([^】\]]{1,24})[】\]]\s*$/.exec(line);
      if (bracketHead) {
        const speaker = cleanSpeakerHeading(bracketHead[1]);
        currentChar = isPlausibleCharName(speaker) ? speaker : '';
        continue;
      }
      const mdHead = /^(?:#{1,4}\s+|\*\*|\-\s+\*\*)([^*\n:：]{1,24})(?:\*\*)?\s*[:：]?\s*$/.exec(line);
      if (mdHead) {
        const speaker = cleanSpeakerHeading(mdHead[1]);
        currentChar = isPlausibleCharName(speaker) ? speaker : '';
        continue;
      }
      const bareCharColon = /^([-*•·]\s*)?([^:：\n]{1,24})\s*[:：]\s*(.*)$/.exec(line);
      if (bareCharColon) {
        const hasBullet = Boolean(bareCharColon[1]);
        const speaker = cleanSpeakerHeading(bareCharColon[2]);
        const rest = bareCharColon[3].trim();
        // Only treat as character heading when it is not a character-attribute key (e.g. 心情/衣着/好感)
        // and either has an empty value (`林清：`) or is an explicit bullet entry (`- 林清：...`).
        // Strictly NEVER emits a voice from `rest`!
        if (isPlausibleCharName(speaker) && !STATUS_ATTR_KEYS.has(speaker.toLowerCase()) && (!rest || hasBullet)) {
          currentChar = speaker;
        }
      }
    }
  }

  return [...map.values()];
}

function extractNativeInnerVoicesDetailed(
  rawText: string,
  opts?: { customHints?: string },
): { entries: StoryInnerVoiceEntry[]; source?: NativeInnerVoiceSource } {
  if (!rawText || typeof rawText !== 'string') return { entries: [] };
  const fieldInfo = buildFieldNameSet(opts?.customHints);

  // Format A: MVU <UpdateVariable> / <JSONPatch> & legacy _.set(...)
  const patchEntries = extractFromJsonPatchBlocks(rawText, fieldInfo.set);
  if (patchEntries.length) return { entries: patchEntries, source: 'jsonpatch' };

  // Format B: Standalone thought XML tags (<inner_thought>, <心里话>, custom hint tags...)
  const xmlEntries = extractFromStandaloneThoughtTags(rawText, fieldInfo.set, opts?.customHints);
  if (xmlEntries.length) return { entries: xmlEntries, source: 'xml_tag' };

  // Format C: Explicit inner-voice fields inside <status> / <角色状态> / <人物状态>
  const statusEntries = extractFromStatusBlocks(rawText, fieldInfo, opts?.customHints);
  if (statusEntries.length) return { entries: statusEntries, source: 'status_field' };

  return { entries: [] };
}

/**
 * Strictly READ-ONLY extraction of native card / preset character inner voices from a reply draft.
 * NEVER modifies or strips native markup; returns at most 6 entries.
 */
export function extractNativeInnerVoicesFromDraft(
  rawText: string,
  opts?: { customHints?: string },
): StoryInnerVoiceEntry[] {
  return extractNativeInnerVoicesDetailed(rawText, opts).entries;
}

/**
 * Strictly READ-ONLY extraction of native character inner voices from an MVU `stat_data` object.
 * Safely guards cycles, depth <= 6, skips `_` / `$` private keys, and unwraps `[value, comment]` tuples.
 */
export function extractNativeInnerVoicesFromMvuState(
  mvuStatData: unknown,
  opts?: { customHints?: string },
): StoryInnerVoiceEntry[] {
  const root = unwrapMvuObject(mvuStatData);
  if (!root) return [];

  const fieldInfo = buildFieldNameSet(opts?.customHints);
  const map = new Map<string, StoryInnerVoiceEntry>();
  const visited = new WeakSet<object>();

  const scanCharacterContainer = (container: Record<string, unknown>) => {
    for (const [charKey, rawVal] of Object.entries(container)) {
      if (map.size >= MAX_STORY_INNER_VOICES) break;
      if (isReservedNonCharKey(charKey)) continue;
      const charObj = unwrapMvuObject(rawVal);
      if (!charObj) continue;
      const voice = findVoiceInCharObject(charObj, fieldInfo.set);
      if (voice) {
        mergeVoiceEntry(map, { name: charKey, innerVoice: voice, wants: '', move: '' });
      }
    }
  };

  const walk = (node: Record<string, unknown>, depth: number) => {
    if (depth > 6 || map.size >= MAX_STORY_INNER_VOICES || visited.has(node)) return;
    visited.add(node);
    for (const [k, rawVal] of Object.entries(node)) {
      if (map.size >= MAX_STORY_INNER_VOICES) break;
      if (k.startsWith('_') || k.startsWith('$')) continue;
      const child = unwrapMvuObject(rawVal);
      if (!child) continue;
      if (BUILTIN_CHAR_CONTAINERS.has(normalizeFieldKey(k))) {
        scanCharacterContainer(child);
      } else if (depth < 6) {
        walk(child, depth + 1);
      }
    }
  };

  walk(root, 0);

  // Fallback: top-level character entries directly holding an explicit inner-voice field
  if (!map.size) {
    for (const [k, rawVal] of Object.entries(root)) {
      if (map.size >= MAX_STORY_INNER_VOICES) break;
      if (isReservedNonCharKey(k)) continue;
      const obj = unwrapMvuObject(rawVal);
      if (!obj) continue;
      const voice = findVoiceInCharObject(obj, fieldInfo.set);
      if (voice) mergeVoiceEntry(map, { name: k, innerVoice: voice, wants: '', move: '' });
    }
  }

  return [...map.values()];
}

/**
 * Pre-turn auto-detection of whether the active card or preset already natively outputs
 * character inner voices (MVU JSONPatch, standalone thought XML tag, explicit <status> field,
 * or persisted MVU stat_data). Returns `detected: true` ONLY when >= 1 real voice is extracted.
 */
export function detectNativeInnerVoiceSupport(input: {
  recentGmTexts?: readonly string[];
  mvuStatData?: unknown;
  customHints?: string;
}): NativeInnerVoiceDetection {
  const texts = (input.recentGmTexts || []).filter((t): t is string => typeof t === 'string' && t.trim().length > 0);
  for (const text of texts.slice(0, 2)) {
    const hit = extractNativeInnerVoicesDetailed(text, { customHints: input.customHints });
    if (hit.entries.length > 0 && hit.source) {
      return { detected: true, source: hit.source, sampleCount: hit.entries.length };
    }
  }

  if (input.mvuStatData !== undefined && input.mvuStatData !== null) {
    const statEntries = extractNativeInnerVoicesFromMvuState(input.mvuStatData, { customHints: input.customHints });
    if (statEntries.length > 0) {
      return { detected: true, source: 'mvu_stat', sampleCount: statEntries.length };
    }
  }

  return { detected: false, sampleCount: 0 };
}
