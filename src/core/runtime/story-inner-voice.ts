// M28.13: Pure, host-independent protocol & fault-tolerant extractor for generating
// character first-person inner voices alongside the main story model reply (0 extra API calls).
// Zero DOM / host dependencies; complies strictly with scripts/check-boundary.mjs.

export type MindSourceMode = 'separate' | 'story';

export const DEFAULT_MIND_SOURCE: MindSourceMode = 'separate';

export function normalizeMindSource(v: unknown): MindSourceMode {
  return v === 'story' ? 'story' : 'separate';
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
    '在整条正文完全写完后的最末尾（若你使用结构化工具如 mie_reply / reply_output 输出正文，则附在最后一个输出字段或 story_scene 末尾），追加一个隐藏 XML 块，严格采用以下 JSON 结构：',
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
export function extractStoryInnerVoices(rawText: string): StoryInnerVoiceExtraction {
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

  // Safety guard: NEVER discard the story reply if stripping leaves nothing!
  if (!cleaned.trim()) {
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
