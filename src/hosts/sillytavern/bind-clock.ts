// Pure, zero-DOM deterministic clock auto-detection for the existing-chat Bind Wizard.
// Strictly validates calendar dates via UTC round-trip and never uses eval or card-specific rules.

export interface BindClockDate {
  y: number;
  m: number;
  d: number;
}

export interface DetectedBindClock {
  date: BindClockDate;
  hour: number;
  minute: number;
  hasClock: boolean;
  source: 'card' | 'horae' | 'chat';
  startLabel: string;
  originLabel: string;
}

export interface DetectBindClockInput {
  messages: { text: string; role?: string }[];
  cardDate?: string;
  horaeDate?: string;
  horaeTime?: string;
  scope: 'latest' | 'recent' | 'full';
  recentCount?: number;
}

export interface ResolveBindClockDefaultsInput {
  packOrigin: { y: number; m: number; d: number } | null;
  packEventsCount: number;
  packHardCount?: number;
  packCoverage?: { start: number; end: number } | null;
  defaultStartLabel: string;
  defaultOriginLabel: string;
  detected: DetectedBindClock | null;
}

export interface ResolvedBindClockDefaults {
  startLabel: string;
  originLabel: string;
  autoDetected: boolean;
  realignedOrigin: boolean;
}

interface RawCandidate {
  dt: Date;
  hour: number;
  minute: number;
  hasClock: boolean;
}

interface ParsedClock {
  hour: number;
  minute: number;
  rolloverDay: boolean;
}

const DEFAULT_HOUR = 8;
const DEFAULT_MINUTE = 0;
const LATEST_SCAN_LIMIT = 12;
const FORWARD_SCAN_LIMIT = 8;
const DEFAULT_RECENT_COUNT = 20;
const DAY_MS = 86_400_000;

const pad2 = (n: number): string => String(n).padStart(2, '0');

function validateDate(y: number, m: number, d: number): Date | null {
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
  if (y < 1 || y > 999999 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(0);
  dt.setUTCFullYear(y, m - 1, d);
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt;
}

function advanceUtcDay(dt: Date): Date | null {
  const next = new Date(dt.getTime() + DAY_MS);
  const y = next.getUTCFullYear();
  if (!Number.isInteger(y) || y < 1 || y > 999999) return null;
  return next;
}

function formatDetected(
  dt: Date,
  hour: number,
  minute: number,
  hasClock: boolean,
  source: 'card' | 'horae' | 'chat',
): DetectedBindClock {
  const y = dt.getUTCFullYear();
  const m = dt.getUTCMonth() + 1;
  const d = dt.getUTCDate();
  const originLabel = `${y}-${pad2(m)}-${pad2(d)}`;
  const startLabel = `${originLabel} ${pad2(hour)}:${pad2(minute)}`;
  return {
    date: { y, m, d },
    hour,
    minute,
    hasClock,
    source,
    startLabel,
    originLabel,
  };
}

// Match explicit calendar dates after NFKC normalization:
// - CJK: YYYY年M月D日 (year 1..6 digits)
// - Numeric: YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD (consistent separator; 3..6 digit year in free text, 1..6 in structured fields)
const DATE_FREE_RE =
  /(?:(?<!\d)(\d{1,6})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*(?:日|号(?![楼室线号路]))|(?<![\dA-Za-z_.])(\d{3,6})([-/.])(\d{1,2})\5(\d{1,2})(?!(?:\d|\.\d)))/g;

const DATE_STRUCT_RE =
  /(?:(?<!\d)(\d{1,6})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*(?:日|号(?![楼室线号路]))|(?<![\dA-Za-z_.])(\d{1,6})([-/.])(\d{1,2})\5(\d{1,2})(?!(?:\d|\.\d)))/g;

const WEEKDAY_INNER =
  '(?:(?:[周週]|星期|礼拜|禮拜)?[一二三四五六日天]|[月火水木金土日](?:曜日?)?|(?:Mon(?:day)?|Tue(?:sday)?|Wed(?:nesday)?|Thu(?:rsday)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?)\\.?)';

const WEEKDAY_BARE =
  '(?:(?:[周週]|星期|礼拜|禮拜)[一二三四五六日天]|[月火水木金土日]曜日?|(?:Mon(?:day)?|Tue(?:sday)?|Wed(?:nesday)?|Thu(?:rsday)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?)\\.?(?![A-Za-z]))';

const WEEKDAY_PREFIX_RE = new RegExp(
  `^\\s*[,，·•|｜]?\\s*(?:(\\(${WEEKDAY_INNER}\\)|\\[${WEEKDAY_INNER}\\]|【${WEEKDAY_INNER}】)|(${WEEKDAY_BARE}))`,
  'i',
);

const PERIOD_SRC = '(凌晨|黎明|拂晓|清晨|早晨|早上|上午|中午|正午|下午|午后|傍晚|黄昏|晚上|夜里|夜间|夜晚|深夜)';
const CLOCK_BODY_SRC =
  '(\\d{1,2}):(\\d{2})(?::\\d{2})?(?:\\s*(AM|PM))?(?!\\d)(?:\\s*(?:[-–—―~〜至到]|から)\\s*(\\d{1,2}):(\\d{2})(?::\\d{2})?(?:\\s*(AM|PM))?(?!\\d))?';

const CLOCK_AFTER_DELIM_RE = new RegExp(`^\\s*(?:[,，·•|｜T]\\s*)?(?:${PERIOD_SRC}\\s*)?${CLOCK_BODY_SRC}`, 'i');
const CLOCK_AFTER_NUM_RE = new RegExp(`^[\\s,，·•|｜T]+(?:${PERIOD_SRC}\\s*)?${CLOCK_BODY_SRC}`, 'i');
const STANDALONE_CLOCK_RE = new RegExp(`(?:^|[^\\d:])(?:${PERIOD_SRC}\\s*)?${CLOCK_BODY_SRC}`, 'gi');

const BACKSTORY_BEFORE_RE =
  /(?:(?:出生于|生于|诞生于|诞于|出生日期|生日|卒于|逝世于|去世于|毕业于|成立于|创立于|创建于|始建于|建于|建造于|设立于|建立于|落成于|竣工于|出版于|发行于|发售于)[^\d。！？!?\r\n；;，,|｜]{0,12}|\b(?:born\s+(?:on|in)|birth\s*date|date\s+of\s+birth|dob|died\s+(?:on|in)|graduated\s+(?:on|in)|founded\s+(?:on|in)|established\s+(?:on|in)|built\s+(?:on|in)|created\s+(?:on|in)|published\s+(?:on|in)|released\s+(?:on|in))[^\d.!?\r\n;,|｜]{0,12})$/i;

const BACKSTORY_AFTER_RE = /^\s*(?:出生|诞生|毕业|成立|创立|创建|建成|始建|落成|去世|逝世)/;

const NON_STORY_BLOCK_RE = /<(script|style|think|thinking|reasoning)(?:\s[^<>]*)?>[\s\S]*?<\/\1\s*>/gi;

const EXPLICIT_TIME_TAG_RE =
  /<(scene_time|locator|time_format|current_time|datetime|clock|time|date)(?:\s[^<>]*)?>([\s\S]{1,512}?)<\/\1\s*>/gi;

const LABEL_HEAD_RE =
  /(?<![\p{L}\p{N}_])(?:(?:(?:当前|故事|场景|游戏|现在)?(?:时间|日期|时刻)|(?:(?:current|scene|story|in-game)\s+)?(?:date\s*(?:\/|&|and)\s*time|datetime|time|date))(?:\s*[\]】*_`"'’”]{1,2})?\s*[:：=]|(?:【|\[)(?:(?:当前|故事|场景|游戏|现在)?(?:时间|日期|时刻)|(?:(?:current|scene|story|in-game)\s+)?(?:datetime|time|date))(?:】|\])\s*[:：=]?)/giu;

const NON_CURRENT_LABEL_QUALIFIER_RE =
  /(?:出生|诞生|毕业|成立|创立|创建|建校|建立|去世|逝世|出版|发行|发售|截止|到期|\b(?:birth|born|death|died|graduat\w*|found\w*|establish\w*|creat\w*|publish\w*|releas\w*|due|deadline|expir\w*|regist\w*))\s*$/i;

function adjustHour(rawHour: number, ampm: string | undefined, period: string | undefined): number | null {
  if (!Number.isInteger(rawHour)) return null;
  if (ampm) {
    if (rawHour < 1 || rawHour > 12) return null;
    const upper = ampm.toUpperCase();
    if (upper === 'AM') return rawHour === 12 ? 0 : rawHour;
    return rawHour === 12 ? 12 : rawHour + 12;
  }
  if (rawHour < 0 || rawHour > 23) return null;
  if (period) {
    if (rawHour >= 1 && rawHour <= 11 && /^(?:下午|午后|傍晚|黄昏|晚上|夜里|夜间|夜晚|深夜)$/.test(period)) {
      return rawHour + 12;
    }
    if (rawHour === 12 && /^(?:凌晨|深夜)$/.test(period)) {
      return 0;
    }
  }
  return rawHour;
}

function parseClockGroups(
  period: string | undefined,
  h1Str: string,
  mi1Str: string,
  ap1: string | undefined,
  h2Str: string | undefined,
  mi2Str: string | undefined,
  ap2: string | undefined,
): ParsedClock | null {
  const mi1 = Number(mi1Str);
  const h1 = adjustHour(Number(h1Str), ap1, period);
  if (h1 === null || !Number.isInteger(mi1) || mi1 < 0 || mi1 > 59) return null;
  if (h2Str !== undefined && mi2Str !== undefined) {
    const mi2 = Number(mi2Str);
    const effectivePeriod = ap2 ? undefined : period;
    const h2 = adjustHour(Number(h2Str), ap2, effectivePeriod);
    if (h2 === null || !Number.isInteger(mi2) || mi2 < 0 || mi2 > 59) return null;
    const rolloverDay = h2 * 60 + mi2 < h1 * 60 + mi1;
    return { hour: h2, minute: mi2, rolloverDay };
  }
  return { hour: h1, minute: mi1, rolloverDay: false };
}

function isBackstoryContext(text: string, startIdx: number, endIdx: number): boolean {
  const rawBefore = text.slice(Math.max(0, startIdx - 40), startIdx);
  const lastBreak = Math.max(
    rawBefore.lastIndexOf('\n'),
    rawBefore.lastIndexOf('\r'),
    rawBefore.lastIndexOf('。'),
    rawBefore.lastIndexOf('！'),
    rawBefore.lastIndexOf('？'),
    rawBefore.lastIndexOf('!'),
    rawBefore.lastIndexOf('?'),
    rawBefore.lastIndexOf('；'),
    rawBefore.lastIndexOf(';'),
    rawBefore.lastIndexOf('，'),
    rawBefore.lastIndexOf(','),
    rawBefore.lastIndexOf('|'),
    rawBefore.lastIndexOf('｜'),
  );
  const clauseBefore = lastBreak >= 0 ? rawBefore.slice(lastBreak + 1) : rawBefore;
  if (BACKSTORY_BEFORE_RE.test(clauseBefore)) return true;
  const after = text.slice(endIdx, endIdx + 16);
  if (BACKSTORY_AFTER_RE.test(after)) return true;
  return false;
}

function extractDatesFromText(
  normText: string,
  opts: { skipBackstory: boolean; structured: boolean },
): RawCandidate[] {
  const out: RawCandidate[] = [];
  const re = new RegExp((opts.structured ? DATE_STRUCT_RE : DATE_FREE_RE).source, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(normText)) !== null) {
    const isCjk = m[1] !== undefined;
    const y = Number(isCjk ? m[1] : m[4]);
    const mo = Number(isCjk ? m[2] : m[6]);
    const d = Number(isCjk ? m[3] : m[7]);
    const baseDt = validateDate(y, mo, d);
    if (!baseDt) continue;

    const matchStart = m.index;
    const matchEnd = matchStart + m[0].length;
    if (opts.skipBackstory && isBackstoryContext(normText, matchStart, matchEnd)) continue;

    let pos = matchEnd;
    let hadDelimiter = isCjk;
    const suffix = normText.slice(pos, pos + 72);
    const wd = WEEKDAY_PREFIX_RE.exec(suffix);
    let afterWd = suffix;
    if (wd) {
      pos += wd[0].length;
      afterWd = suffix.slice(wd[0].length);
      if (wd[1] || (wd[2] && !/[A-Za-z.]$/.test(wd[2]))) hadDelimiter = true;
    }

    const clockRe = hadDelimiter ? CLOCK_AFTER_DELIM_RE : CLOCK_AFTER_NUM_RE;
    const cm = clockRe.exec(afterWd);
    if (cm) {
      const parsed = parseClockGroups(cm[1], cm[2], cm[3], cm[4], cm[5], cm[6], cm[7]);
      if (!parsed) continue; // strict validation: reject invalid attached HH:MM
      const finalDt = parsed.rolloverDay ? advanceUtcDay(baseDt) : baseDt;
      if (!finalDt) continue;
      out.push({ dt: finalDt, hour: parsed.hour, minute: parsed.minute, hasClock: true });
    } else {
      out.push({ dt: baseDt, hour: DEFAULT_HOUR, minute: DEFAULT_MINUTE, hasClock: false });
    }
  }
  return out;
}

function extractStandaloneClock(normText: string, prefer: 'first' | 'last'): ParsedClock | null {
  const re = new RegExp(STANDALONE_CLOCK_RE.source, 'gi');
  const found: ParsedClock[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(normText)) !== null) {
    const parsed = parseClockGroups(m[1], m[2], m[3], m[4], m[5], m[6], m[7]);
    if (parsed) found.push(parsed);
  }
  if (!found.length) return null;
  return prefer === 'last' ? found[found.length - 1] : found[0];
}

function pickCandidate(candidates: RawCandidate[], prefer: 'first' | 'last'): RawCandidate | null {
  if (!candidates.length) return null;
  const clocked = candidates.filter((c) => c.hasClock);
  const pool = clocked.length ? clocked : candidates;
  return prefer === 'last' ? pool[pool.length - 1] : pool[0];
}

function applyClockToCandidate(cand: RawCandidate, clock: ParsedClock): RawCandidate | null {
  const dt = clock.rolloverDay ? advanceUtcDay(cand.dt) : cand.dt;
  if (!dt) return null;
  return { dt, hour: clock.hour, minute: clock.minute, hasClock: true };
}

function parseCardDate(raw: string | undefined): DetectedBindClock | null {
  if (typeof raw !== 'string') return null;
  const norm = raw.trim().normalize('NFKC');
  if (!norm || norm.length > 120) return null;
  const candidates = extractDatesFromText(norm, { skipBackstory: false, structured: true });
  const picked = pickCandidate(candidates, 'last');
  if (!picked) return null;
  return formatDetected(picked.dt, picked.hour, picked.minute, picked.hasClock, 'card');
}

function parseHoraeDateTime(
  horaeDate: string | undefined,
  horaeTime: string | undefined,
): DetectedBindClock | null {
  if (typeof horaeDate !== 'string') return null;
  const dateNorm = horaeDate.trim().normalize('NFKC');
  if (!dateNorm || dateNorm.length > 160) return null;
  const timeNorm = typeof horaeTime === 'string' ? horaeTime.trim().normalize('NFKC') : '';

  // Try combined first so "2017-04-12" + "18:05 - 19:00" parses as one date+clock unit.
  if (timeNorm && timeNorm.length <= 80) {
    const combined = extractDatesFromText(`${dateNorm} ${timeNorm}`, { skipBackstory: false, structured: true });
    const pickedCombined = pickCandidate(combined, 'last');
    if (pickedCombined && pickedCombined.hasClock) {
      return formatDetected(pickedCombined.dt, pickedCombined.hour, pickedCombined.minute, true, 'horae');
    }
  }

  const dateOnly = extractDatesFromText(dateNorm, { skipBackstory: false, structured: true });
  const picked = pickCandidate(dateOnly, 'last');
  if (!picked) return null;
  if (!picked.hasClock && timeNorm && timeNorm.length <= 80) {
    const clk = extractStandaloneClock(timeNorm, 'last');
    if (clk) {
      const merged = applyClockToCandidate(picked, clk);
      if (merged) {
        return formatDetected(merged.dt, merged.hour, merged.minute, true, 'horae');
      }
    }
  }
  return formatDetected(picked.dt, picked.hour, picked.minute, picked.hasClock, 'horae');
}

function extractFromMessage(rawText: string, prefer: 'first' | 'last'): DetectedBindClock | null {
  if (typeof rawText !== 'string' || !rawText.trim()) return null;
  const cleaned = rawText.replace(NON_STORY_BLOCK_RE, ' ').normalize('NFKC');

  // Tier 1: explicit time/clock XML-like tags (<scene_time>, <locator>, <time_format>, etc.)
  const tagDates: RawCandidate[] = [];
  const tagClocks: ParsedClock[] = [];
  const tagRe = new RegExp(EXPLICIT_TIME_TAG_RE.source, 'gi');
  let tm: RegExpExecArray | null;
  while ((tm = tagRe.exec(cleaned)) !== null) {
    const inner = tm[2].trim();
    if (!inner) continue;
    const found = extractDatesFromText(inner, { skipBackstory: true, structured: false });
    if (found.length) {
      tagDates.push(...found);
    } else {
      const clk = extractStandaloneClock(inner, prefer);
      if (clk) tagClocks.push(clk);
    }
  }
  if (tagDates.length) {
    let picked = pickCandidate(tagDates, prefer)!;
    if (!picked.hasClock && tagClocks.length) {
      const clk = prefer === 'last' ? tagClocks[tagClocks.length - 1] : tagClocks[0];
      picked = applyClockToCandidate(picked, clk) ?? picked;
    }
    return formatDetected(picked.dt, picked.hour, picked.minute, picked.hasClock, 'chat');
  }

  // Tier 2: lines or segments labelled with 时间/日期/当前时间/Time/Date
  const labelDates: Array<{ lineIdx: number; cand: RawCandidate }> = [];
  const labelClocks: Array<{ lineIdx: number; clock: ParsedClock }> = [];
  const lines = cleaned.split(/\r?\n/);
  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const line = lines[lineIdx];
    if (!line || line.length > 4000) continue;
    const heads: Array<{ start: number; end: number }> = [];
    const headRe = new RegExp(LABEL_HEAD_RE.source, 'giu');
    let hm: RegExpExecArray | null;
    while ((hm = headRe.exec(line)) !== null) {
      const before = line.slice(Math.max(0, hm.index - 24), hm.index);
      const segStart = Math.max(
        before.lastIndexOf('|'),
        before.lastIndexOf('｜'),
        before.lastIndexOf(';'),
        before.lastIndexOf('；'),
        before.lastIndexOf(','),
        before.lastIndexOf('，'),
      );
      const localBefore = segStart >= 0 ? before.slice(segStart + 1) : before;
      if (NON_CURRENT_LABEL_QUALIFIER_RE.test(localBefore)) continue;
      heads.push({ start: hm.index, end: hm.index + hm[0].length });
    }
    for (let i = 0; i < heads.length; i++) {
      const nextStart = i + 1 < heads.length ? heads[i + 1].start : line.length;
      const rawSeg = line.slice(heads[i].end, Math.min(nextStart, heads[i].end + 140));
      const cut = rawSeg.search(/[|｜;；]/);
      const seg = (cut >= 0 ? rawSeg.slice(0, cut) : rawSeg).trim();
      if (!seg) continue;
      const found = extractDatesFromText(seg, { skipBackstory: true, structured: false });
      if (found.length) {
        for (const cand of found) labelDates.push({ lineIdx, cand });
      } else {
        const clk = extractStandaloneClock(seg, prefer);
        if (clk) labelClocks.push({ lineIdx, clock: clk });
      }
    }
  }
  if (labelDates.length) {
    const clocked = labelDates.filter((x) => x.cand.hasClock);
    const chosenEntry = clocked.length
      ? (prefer === 'last' ? clocked[clocked.length - 1] : clocked[0])
      : (prefer === 'last' ? labelDates[labelDates.length - 1] : labelDates[0]);
    let picked = chosenEntry.cand;
    if (!picked.hasClock && labelClocks.length) {
      const nearby = labelClocks.filter((c) => Math.abs(c.lineIdx - chosenEntry.lineIdx) <= 3);
      if (nearby.length) {
        nearby.sort((a, b) => Math.abs(a.lineIdx - chosenEntry.lineIdx) - Math.abs(b.lineIdx - chosenEntry.lineIdx));
        picked = applyClockToCandidate(picked, nearby[0].clock) ?? picked;
      }
    }
    return formatDetected(picked.dt, picked.hour, picked.minute, picked.hasClock, 'chat');
  }

  // Tier 3: general explicit full dates in the message, skipping biographical/backstory markers
  const general = extractDatesFromText(cleaned, { skipBackstory: true, structured: false });
  const picked = pickCandidate(general, prefer);
  if (!picked) return null;
  return formatDetected(picked.dt, picked.hour, picked.minute, picked.hasClock, 'chat');
}

function detectLatestSources(input: DetectBindClockInput): DetectedBindClock | null {
  const fromCard = parseCardDate(input.cardDate);
  if (fromCard) return fromCard;

  const fromHorae = parseHoraeDateTime(input.horaeDate, input.horaeTime);
  if (fromHorae) return fromHorae;

  const messages = Array.isArray(input.messages) ? input.messages : [];
  const start = Math.max(0, messages.length - LATEST_SCAN_LIMIT);
  for (let i = messages.length - 1; i >= start; i--) {
    const m = messages[i];
    if (!m || m.role === 'system' || typeof m.text !== 'string') continue;
    const hit = extractFromMessage(m.text, 'last');
    if (hit) return hit;
  }
  return null;
}

export function detectBindClock(input: DetectBindClockInput): DetectedBindClock | null {
  const messages = Array.isArray(input.messages) ? input.messages : [];

  if (input.scope === 'latest') {
    return detectLatestSources(input);
  }

  if (input.scope === 'recent') {
    const rawRecent =
      typeof input.recentCount === 'number' && Number.isFinite(input.recentCount) && input.recentCount > 0
        ? Math.floor(input.recentCount)
        : DEFAULT_RECENT_COUNT;
    const windowStart = Math.max(0, messages.length - rawRecent);
    const windowEnd = Math.min(messages.length, windowStart + FORWARD_SCAN_LIMIT);
    for (let i = windowStart; i < windowEnd; i++) {
      const m = messages[i];
      if (!m || m.role === 'system' || typeof m.text !== 'string') continue;
      const hit = extractFromMessage(m.text, 'first');
      if (hit) return hit;
    }
    return detectLatestSources(input);
  }

  // scope === 'full': scan opening messages (first 8) for opening clock, then fall back to latest sources
  const openingEnd = Math.min(messages.length, FORWARD_SCAN_LIMIT);
  for (let i = 0; i < openingEnd; i++) {
    const m = messages[i];
    if (!m || m.role === 'system' || typeof m.text !== 'string') continue;
    const hit = extractFromMessage(m.text, 'first');
    if (hit) return hit;
  }
  return detectLatestSources(input);
}

function utcMs(d: BindClockDate): number {
  const dt = new Date(0);
  dt.setUTCFullYear(d.y, d.m - 1, d.d);
  return dt.getTime();
}

export function resolveBindClockDefaults(
  input: ResolveBindClockDefaultsInput,
): ResolvedBindClockDefaults {
  const {
    packOrigin,
    packEventsCount,
    packHardCount,
    packCoverage,
    defaultStartLabel,
    defaultOriginLabel,
    detected,
  } = input;
  if (!detected) {
    return {
      startLabel: defaultStartLabel,
      originLabel: defaultOriginLabel,
      autoDetected: false,
      realignedOrigin: false,
    };
  }
  if (packEventsCount === 0 || !packOrigin) {
    // Sandbox packs (packEventsCount === 0) and relative-day packs (!packOrigin):
    // anchor Day 0 (D0) to detected.originLabel so detected.startLabel maps to D0 HH:MM
    // (tick 0..1439) without shifting any relative-day pack events (D0 stays D0, D1 stays D1).
    return {
      startLabel: detected.startLabel,
      originLabel: detected.originLabel,
      autoDetected: true,
      realignedOrigin: true,
    };
  }
  if (packEventsCount > 0 && packOrigin) {
    if (packCoverage && Number.isFinite(packCoverage.start) && Number.isFinite(packCoverage.end)) {
      const dayDiff = Math.round((utcMs(detected.date) - utcMs(packOrigin)) / DAY_MS);
      const tickAgainstOrigin = dayDiff * 1440 + detected.hour * 60 + detected.minute;
      if (tickAgainstOrigin >= packCoverage.start && tickAgainstOrigin <= packCoverage.end) {
        return {
          startLabel: detected.startLabel,
          originLabel: defaultOriginLabel,
          autoDetected: true,
          realignedOrigin: false,
        };
      }
      const effectiveHard = typeof packHardCount === 'number' ? packHardCount : packEventsCount;
      const realignedTick = detected.hour * 60 + detected.minute;
      if (effectiveHard === 0 && realignedTick >= packCoverage.start && realignedTick <= packCoverage.end) {
        return {
          startLabel: detected.startLabel,
          originLabel: detected.originLabel,
          autoDetected: true,
          realignedOrigin: true,
        };
      }
      return {
        startLabel: defaultStartLabel,
        originLabel: defaultOriginLabel,
        autoDetected: false,
        realignedOrigin: false,
      };
    }
    return {
      startLabel: detected.startLabel,
      originLabel: defaultOriginLabel,
      autoDetected: true,
      realignedOrigin: false,
    };
  }
  return {
    startLabel: defaultStartLabel,
    originLabel: defaultOriginLabel,
    autoDetected: false,
    realignedOrigin: false,
  };
}
