// M28.15: Zero-cost, deterministic Worldbook Temporal Variant Router.
// - Pure core module: zero host globals, zero browser storage, zero LLM calls, zero disk writes.
// - Groups multi-era / alter / mutually-exclusive character entries safely within the same lorebook,
//   never merging unrelated characters sharing a surname or faction keyword, and never touching
//   rule/style/status-bar/MVU/wardrobe/script entries.
// - Selects the best variant for the current story year & ledger context (respecting manual locks
//   and leaving preference groups untouched), and gently trims future-year timeline lines in blind play.

import type { WorldVariantRoute } from './types';

export interface LoreVariantSourceEntry {
  book?: string;
  world?: string;
  uid: string | number;
  title?: string;
  comment?: string;
  keys?: readonly string[];
  key?: readonly string[];
  content?: string;
  disabled?: boolean;
  disable?: boolean;
  constant?: boolean;
  embedded?: boolean;
  role?: string;
}

export type LoreVariantGroupKind = 'temporal' | 'preference';
export type LoreVariantPreferenceKind = 'gender' | 'detail' | 'au';

export interface ParsedLoreVariantTitle {
  rawTitle: string;
  categoryPrefix: string;
  baseName: string;
  variantLabel: string;
  hasMutualExclusion: boolean;
  referencedPeers: string[];
  bracketRaw: string;
}

export interface LoreVariantMeta {
  uid: string | number;
  book: string;
  title: string;
  keys: string[];
  content: string;
  diskDisabled: boolean;
  constant: boolean;
  parsed: ParsedLoreVariantTitle;
  /** Explicit calendar year anchored in the title, variant label, or leading metadata header. */
  anchorYear: number | null;
  /** Plausible calendar years mentioned in the title and first 1,500 chars of content. */
  mentionedYears: number[];
  /** Highest plausible calendar year mentioned in the title and first 1,500 chars of content. */
  maxMentionedYear: number | null;
  /** Generic progression rank: 10=youth/childhood, 20=early/pre-turning-point, 30=standard/base, 40=late/alter/post. */
  stageRank: number;
  /** Non-temporal preference kind when this variant represents gender/detail/AU rather than era progression. */
  preferenceKind: LoreVariantPreferenceKind | null;
  /** Meaningful descriptive keywords extracted from variantLabel for ledger alignment & counter-evidence checks. */
  labelTokens: string[];
  /** Irreversible severe physical/fate state markers explicitly stated in this variant's body. */
  irreversibleMarkers: string[];
}

export interface LoreVariantGroup {
  groupKey: string;
  book: string;
  characterName: string;
  groupKind: LoreVariantGroupKind;
  localRouteSupported: boolean;
  /** Non-generic trigger keys for lazy WORLDINFO_ENTRIES_LOADED matching. */
  triggerKeys: string[];
  /** Exact normalized personal identity names (baseNames + primary keys) for strict Character Peek matching. */
  identityNames: string[];
  /** Disk-default enabled entry UID, or null when all variants in the group are disabled on disk. */
  diskDefaultUid: string | number | null;
  variants: LoreVariantMeta[];
}

export interface LoreVariantSelectContext {
  currentYear?: number | null;
  ledgerContextText?: string;
  existingRoute?: WorldVariantRoute | null;
  spoilers?: boolean;
  now?: number;
}

export interface LoreVariantSelectionResult {
  selected: LoreVariantMeta | null;
  mode: 'auto' | 'manual' | 'disk';
  changedFromDisk: boolean;
  reason: string;
  trimSpoilers: boolean;
  route: WorldVariantRoute | null;
}

export interface TrimFutureSpoilerResult {
  content: string;
  trimmed: boolean;
  removedLines: number;
}

const EMBEDDED_BOOK_NAME = '〔卡内世界书〕';

// ---- Normalization helpers -------------------------------------------------------------------

function normKey(s: unknown): string {
  return String(s ?? '')
    .normalize('NFKC')
    .trim()
    .toLowerCase();
}

function cleanText(s: unknown): string {
  return String(s ?? '')
    .normalize('NFKC')
    .trim();
}

function uniqStrings(xs: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of xs) {
    const t = cleanText(raw);
    const k = normKey(t);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(t);
  }
  return out;
}

function normalizeSourceKeys(entry: LoreVariantSourceEntry): string[] {
  const raw = Array.isArray(entry.keys)
    ? entry.keys
    : Array.isArray(entry.key)
      ? entry.key
      : [];
  const out: string[] = [];
  for (const item of raw) {
    const s = cleanText(item);
    if (!s) continue;
    // Split comma-joined keys occasionally produced by third-party exporters unless regex literal
    if (/^\/.+\/[a-z]*$/s.test(s)) {
      out.push(s);
    } else if (s.includes(',') || s.includes('，')) {
      for (const part of s.split(/[,，]+/)) {
        const p = part.trim();
        if (p) out.push(p);
      }
    } else {
      out.push(s);
    }
  }
  return uniqStrings(out);
}

function entryTitle(entry: LoreVariantSourceEntry): string {
  return cleanText(entry.title ?? entry.comment ?? '');
}

function entryBook(entry: LoreVariantSourceEntry): string {
  return cleanText(entry.book ?? entry.world ?? '');
}

function entryContent(entry: LoreVariantSourceEntry): string {
  return String(entry.content ?? '');
}

function entryDisabled(entry: LoreVariantSourceEntry): boolean {
  if (typeof entry.disabled === 'boolean') return entry.disabled;
  return Boolean(entry.disable);
}

function isEmbeddedEntry(entry: LoreVariantSourceEntry): boolean {
  const book = entryBook(entry);
  return Boolean(entry.embedded || entry.role === '内嵌' || book === EMBEDDED_BOOK_NAME);
}

// ---- Safety Excluder -------------------------------------------------------------------------

const MUTUAL_EXCLUSION_RE =
  /选一开|选一启|选一用|二选一|三选一|多选一|任选其一|互斥|只开一个|只能开一|choose\s+one|pick\s+one|select\s+one|mutually\s+exclusive/i;

const NON_VARIANT_TITLE_RE =
  /\[(?:规则|系统|文风|状态栏|前端|指令|提示词|工具|设定集|衣柜|变量|mvu|模板|框架|导演|预设|格式|写作|功能|说明|教程|作者|日志|备忘|总结|摘要|rule|rules|system|style|status|ui|frontend|prompt|tool|wardrobe|var|vars|variable|variables|ooc|cot|thinking|director|guide|note|notes|template)\]|【(?:规则|系统|文风|状态栏|前端|指令|提示词|工具|设定集|衣柜|变量|mvu|模板|框架|导演|预设|格式|写作|功能|说明|教程|作者|日志|备忘|总结|摘要)】|(?:的)?衣柜|换装(?:系统|表|列表)?|状态栏|提示词|规则说明|文风(?:要求|约束|规范|指令)?|系统(?:规则|指令|设定|提示)|导演(?:指令|规则)?|变量(?:更新|模板|规则|表|说明)|思维链|system\s*prompt|status\s*bar|wardrobe|output\s*format|writing\s*style|(?<![a-z])(?:mvu|ooc|cot)(?![a-z])/i;

const NON_VARIANT_CONTENT_RE =
  /<script\b|<style\b|<iframe\b|\{\{\s*(?:setvar|getvar|setglobalvar|getglobalvar|addvar|incvar|decvar)\b|<UpdateVariable\b|<JSONPatch\b|MVU\s*(?:变量|更新|schema|patch)/i;

/**
 * Safety excluder: entries matching rule/system/style/status-bar/frontend/MVU/wardrobe/script/macro
 * patterns, constant entries without explicit mutual-exclusion markers, or empty entries are NEVER
 * grouped, toggled, or rewritten by the variant router.
 */
export function isNonVariantLoreEntry(entry: LoreVariantSourceEntry): boolean {
  const title = entryTitle(entry);
  const keys = normalizeSourceKeys(entry);
  const content = entryContent(entry);
  if (!title && !keys.length) return true;
  if (NON_VARIANT_TITLE_RE.test(title)) return true;
  if (NON_VARIANT_CONTENT_RE.test(content)) return true;
  if (entry.constant === true && !MUTUAL_EXCLUSION_RE.test(title)) return true;
  return false;
}

// ---- Title Parser ----------------------------------------------------------------------------

const LEADING_CATEGORY_RE =
  /^(?:(?:\[[^\]]{1,24}\]|【[^】]{1,24}】|<(?:角色|人物|character)>)\s*[:：\-—]?\s*|(?:角色|人物|联动角色|干员|npc|character|char)\s*[:：]\s*)/i;

const STAGE_YOUTH_RE =
  /幼年|童年|幼龙|幼狼|幼态|少年|少女|早年|早期|前传|儿时|孩提|child(?:hood)?|young|kid|prequel|youth/i;
const STAGE_EARLY_RE =
  /初期|前期|斗士|雪原|巴别塔|昔日|旧日|初遇|入队前|战前|早中期|early|pre[-_\s]|before|former/i;
const STAGE_BASE_RE =
  /本格|常态|原版|默认|常规|主线|普通|standard|base|normal|main|default|original/i;
const STAGE_LATE_RE =
  /异格|二异|三异|后期|终章|终曲|战后|成年|新整合运动|领袖|远路|又一年|成熟|黑蛇|魔王|觉醒|alter|(?<![a-z])sp(?![a-z])|future|timeskip|post[-_\s]|late|final|adult/i;

const PREF_GENDER_RE =
  /^(?:男|女|男性|女性|男博|女博|男主|女主|双性|无性|male|female|boy|girl|m|f)(?:版|性|向)?$/i;
const PREF_DETAIL_RE =
  /^(?:简略|精简|简洁|简版|详细|完整|详版|扩写|极简|轻量化?|lite|light|brief|short|compact|full|detailed|extended|verbose)(?:本格|版|模式)?$/i;
const PREF_AU_RE =
  /联动|平行|架空|皮肤|换装|种族|(?<![a-z])au(?![a-z])|collab|skin|costume|if线|外传au|番外au/i;

const VARIANT_SUFFIX_CUE_RE =
  /(?:\d{3,4}\s*年|幼年|童年|少年|少女|早年|早期|初期|前期|斗士|雪原|巴别塔|本格|常态|原版|异格|后期|终章|战后|成年|简略|详细|联动|男|女|young|early|base|standard|alter|late|future|adult|male|female|lite|full|au|sp)/i;

function splitPeerTokens(raw: string): string[] {
  return uniqStrings(
    raw
      .replace(/^(?:与|和|同|跟|with|vs\.?|versus|or)\s*/i, '')
      .replace(/\s*(?:等|之间|当中|之中)?$/i, '')
      .split(/[、，,\/／|｜+&]+|\s+(?:and|or|vs\.?)\s+/i)
      .map((s) => s.trim())
      .filter((s) => s.length >= 1 && !MUTUAL_EXCLUSION_RE.test(s)),
  );
}

function parseBracketMetadata(bracketRaw: string, baseName: string): {
  variantLabel: string;
  hasMutualExclusion: boolean;
  referencedPeers: string[];
} {
  const raw = cleanText(bracketRaw);
  if (!raw) return { variantLabel: '', hasMutualExclusion: false, referencedPeers: [] };
  const hasMutualExclusion = MUTUAL_EXCLUSION_RE.test(raw);
  if (!hasMutualExclusion) {
    const firstSeg = raw.split(/[,，;；/／|｜]/)[0]?.trim() || raw;
    return { variantLabel: firstSeg, hasMutualExclusion: false, referencedPeers: [] };
  }

  // Extract Chinese mutual-exclusion clause: e.g. "斗士,与幼年、本格、黑蛇、新整合运动选一开" or "与特蕾西娅选一开"
  const zhClause = /(?:^|[,，;；/／|｜\s]+)((?:与|和|同|跟)[^,，;；]*?(?:选一开|选一启|选一用|二选一|三选一|多选一|任选其一|互斥|只开一个|只能开一)[^,，;；]*)/i.exec(raw);
  if (zhClause) {
    const before = raw.slice(0, zhClause.index).replace(/[,，;；/／|｜\s]+$/, '').trim();
    const clauseText = zhClause[1];
    const peersInner = clauseText
      .replace(/^(?:与|和|同|跟)\s*/, '')
      .replace(/(?:选一开|选一启|选一用|二选一|三选一|多选一|任选其一|互斥|只开一个|只能开一).*$/i, '')
      .trim();
    const referencedPeers = splitPeerTokens(peersInner);
    const labelHead = before ? before.split(/[,，;；/／|｜]/)[0].trim() : '';
    return {
      variantLabel: labelHead || baseName,
      hasMutualExclusion: true,
      referencedPeers,
    };
  }

  // Extract English mutual-exclusion clause: e.g. "Young, choose one with Adult / Alter" or "mutually exclusive with Base"
  const enClause = /(?:^|[,;\/\s]+)((?:choose\s+one|pick\s+one|select\s+one|mutually\s+exclusive)\s*(?:with|vs\.?|from|between)?\s*[^,;]*)/i.exec(raw);
  if (enClause) {
    const before = raw.slice(0, enClause.index).replace(/[,;\/\s]+$/, '').trim();
    const peersInner = enClause[1]
      .replace(/^(?:choose\s+one|pick\s+one|select\s+one|mutually\s+exclusive)\s*(?:with|vs\.?|from|between)?\s*/i, '')
      .trim();
    const referencedPeers = splitPeerTokens(peersInner);
    const labelHead = before ? before.split(/[,;]/)[0].trim() : '';
    return {
      variantLabel: labelHead || baseName,
      hasMutualExclusion: true,
      referencedPeers,
    };
  }

  // Generic fallback when mutual-exclusion keyword appears without leading "与/with"
  const cleaned = raw.replace(MUTUAL_EXCLUSION_RE, '').replace(/^[,，;；\s]+|[,，;；\s]+$/g, '');
  const segs = cleaned.split(/[,，;；]/).map((s) => s.trim()).filter(Boolean);
  const labelHead = segs[0] || baseName;
  const peers = segs.length > 1 ? splitPeerTokens(segs.slice(1).join('、')) : [];
  return { variantLabel: labelHead, hasMutualExclusion: true, referencedPeers: peers };
}

/**
 * Parse a lorebook entry title/comment into base character name, variant label, mutual-exclusion flag,
 * and cross-referenced peer labels/names.
 */
export function parseLoreVariantTitle(rawTitle: string): ParsedLoreVariantTitle {
  const original = cleanText(rawTitle);
  let rest = original;
  const prefixes: string[] = [];
  for (let i = 0; i < 3; i++) {
    const m = LEADING_CATEGORY_RE.exec(rest);
    if (!m) break;
    prefixes.push(m[0].trim());
    rest = rest.slice(m[0].length).trim();
  }
  const categoryPrefix = prefixes.join(' ');

  // 1) Primary parenthetical suffix: Name(variant, ...) or Name（variant，...）
  const parenMatch = /^(.+?)\s*[（(]([^()（）]+)[)）]\s*$/.exec(rest);
  if (parenMatch) {
    const baseName = parenMatch[1].trim();
    const bracketRaw = parenMatch[2].trim();
    const parsedBracket = parseBracketMetadata(bracketRaw, baseName);
    return {
      rawTitle: original,
      categoryPrefix,
      baseName,
      variantLabel: parsedBracket.variantLabel,
      hasMutualExclusion: parsedBracket.hasMutualExclusion,
      referencedPeers: parsedBracket.referencedPeers,
      bracketRaw,
    };
  }

  // 2) Trailing square/corner bracket suffix: Name[Early] / Name【后期】
  const sqMatch = /^(.+?)\s*[\[【]([^\[\]【】]+)[\]】]\s*$/.exec(rest);
  if (sqMatch) {
    const baseName = sqMatch[1].trim();
    const bracketRaw = sqMatch[2].trim();
    const parsedBracket = parseBracketMetadata(bracketRaw, baseName);
    return {
      rawTitle: original,
      categoryPrefix,
      baseName,
      variantLabel: parsedBracket.variantLabel,
      hasMutualExclusion: parsedBracket.hasMutualExclusion,
      referencedPeers: parsedBracket.referencedPeers,
      bracketRaw,
    };
  }

  // 3) Hyphen / dash suffix ONLY when the suffix carries a variant/stage/year/exclusion cue
  const dashMatch = /^(.+?)\s+[-—–]\s+(.+)$/.exec(rest);
  if (dashMatch && (MUTUAL_EXCLUSION_RE.test(dashMatch[2]) || VARIANT_SUFFIX_CUE_RE.test(dashMatch[2]))) {
    const baseName = dashMatch[1].trim();
    const bracketRaw = dashMatch[2].trim();
    const parsedBracket = parseBracketMetadata(bracketRaw, baseName);
    return {
      rawTitle: original,
      categoryPrefix,
      baseName,
      variantLabel: parsedBracket.variantLabel,
      hasMutualExclusion: parsedBracket.hasMutualExclusion,
      referencedPeers: parsedBracket.referencedPeers,
      bracketRaw,
    };
  }

  return {
    rawTitle: original,
    categoryPrefix,
    baseName: rest,
    variantLabel: '',
    hasMutualExclusion: MUTUAL_EXCLUSION_RE.test(rest),
    referencedPeers: [],
    bracketRaw: '',
  };
}

// ---- Temporal & Preference Metadata Extraction -----------------------------------------------

const DURATION_PREFIX_RE = /(?:长达|距今|已有|约|近|超过|整整|过了|历时|经过|相隔|相距)\s*$/;
const DURATION_SUFFIX_RE = /^\s*(?:历史|之久|寿命|老店|岁月|时光|以来|以后都|之前都|龄|岁)/;

function extractYearsFromText(text: string, allowLooseThreeDigit: boolean): number[] {
  const s = cleanText(text);
  if (!s) return [];
  const years = new Set<number>();

  // Pattern 1: Chinese/CJK year "898年", "1096年", "2020年"
  const zhRe = /(?<!\d)(\d{3,4})\s*年/g;
  let m: RegExpExecArray | null;
  while ((m = zhRe.exec(s)) !== null) {
    const y = Number(m[1]);
    if (y < 100 || y > 3999) continue;
    const before = s.slice(Math.max(0, m.index - 8), m.index);
    const after = s.slice(m.index + m[0].length, m.index + m[0].length + 8);
    if (DURATION_PREFIX_RE.test(before) || DURATION_SUFFIX_RE.test(after)) continue;
    if (y < 1000 && !allowLooseThreeDigit && !/(?:公元|历|年表|纪元|时间|时期|于|在|\n|^|[【\[（(])\s*$/.test(before)) {
      continue;
    }
    years.add(y);
  }

  // Pattern 2: ISO date "1096-12", "2020-07-21"
  const isoRe = /(?<!\d)(1\d{3}|2\d{3})-(?:0[1-9]|1[0-2])(?:-|\b)/g;
  while ((m = isoRe.exec(s)) !== null) {
    years.add(Number(m[1]));
  }

  // Pattern 3: English "Year 1096", "AD 2020", "CE 898"
  const enRe = /\b(?:year|yr\.?|ad|ce)\s*(\d{2,4})\b/gi;
  while ((m = enRe.exec(s)) !== null) {
    const y = Number(m[1]);
    if (y >= 100 && y <= 3999) years.add(y);
  }

  // Pattern 4: Standalone 4-digit year in short title/label
  if (allowLooseThreeDigit) {
    const bare4 = /(?<!\d)(1\d{3}|2\d{3})(?!\d)/g;
    while ((m = bare4.exec(s)) !== null) {
      years.add(Number(m[1]));
    }
  }

  return [...years].sort((a, b) => a - b);
}

function extractHeaderAnchorYear(content: string): number | null {
  const head = content.slice(0, 420);
  const lines = head.split(/\r?\n/).slice(0, 8);
  for (const line of lines) {
    if (!/(?:时间|时期|年份|纪年|当前时间|当前年份|时代|时间线|背景|era|year|timeline|period|date)\s*[:：=]/i.test(line)) {
      continue;
    }
    const ys = extractYearsFromText(line, true);
    if (ys.length) return ys[ys.length - 1];
  }
  return null;
}

function computeStageRank(label: string, title: string): number {
  const probe = label || title;
  if (STAGE_YOUTH_RE.test(probe)) return 10;
  if (STAGE_EARLY_RE.test(probe)) return 20;
  if (STAGE_LATE_RE.test(probe)) return 40;
  if (STAGE_BASE_RE.test(probe)) return 30;
  // Secondary fallback on full title when variantLabel was generic
  if (title && title !== probe) {
    if (STAGE_YOUTH_RE.test(title)) return 10;
    if (STAGE_EARLY_RE.test(title)) return 20;
    if (STAGE_LATE_RE.test(title)) return 40;
  }
  return 30;
}

function classifyPreferenceKind(label: string): LoreVariantPreferenceKind | null {
  const clean = cleanText(label);
  if (!clean) return null;
  if (PREF_GENDER_RE.test(clean)) return 'gender';
  if (PREF_DETAIL_RE.test(clean)) return 'detail';
  if (PREF_AU_RE.test(clean)) return 'au';
  return null;
}

const GENERIC_LABEL_TOKENS = new Set([
  '本格', '常态', '原版', '默认', '常规', '主线', '普通', '异格', '二异', '早期', '后期', '初期', '前期',
  '幼年', '童年', '成年', '简略', '详细', '标准', 'standard', 'base', 'normal', 'main', 'default', 'alter',
  'early', 'late', 'young', 'adult', 'lite', 'full',
]);

function extractLabelTokens(label: string, baseName: string): string[] {
  const rawParts = [label, baseName]
    .filter(Boolean)
    .flatMap((s) => s.split(/[\s·・,，/／|｜\-—_]+/))
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && !GENERIC_LABEL_TOKENS.has(normKey(s)) && !/^\d{3,4}年?$/.test(s));
  return uniqStrings(rawParts);
}

interface IrreversibleMarkerDef {
  id: string;
  positiveRe: RegExp;
  negatedRe: RegExp;
}

const IRREVERSIBLE_MARKERS: readonly IrreversibleMarkerDef[] = [
  {
    id: 'arm_lost',
    positiveRe: /断臂|断手|失去(?:了)?(?:左|右)?臂|右臂(?:完全)?(?:消失|断|残缺|缺失)|左臂(?:完全)?(?:消失|断|残缺|缺失)|独臂|lost\s+(?:his|her|their)\s+(?:left\s+|right\s+)?arm|amputat/i,
    negatedRe: /未断臂|没有断臂|没断臂|双臂完好|手臂完好|右臂完好|左臂完好|痊愈|完全康复|完好无损|both\s+arms\s+intact/i,
  },
  {
    id: 'blinded',
    positiveRe: /双目失明|已失明|彻底失明|瞎了一只眼|permanently\s+blind/i,
    negatedRe: /视力完好|未失明|双目完好|双眼完好/i,
  },
  {
    id: 'deceased',
    positiveRe: /已故|已经阵亡|已经战死|早已死去|身亡后|deceased|already\s+dead/i,
    negatedRe: /仍健在|活着|存活|幸存|救活|未死|生还|still\s+alive|survived/i,
  },
];

function detectIrreversibleMarkers(content: string): string[] {
  const sample = content.slice(0, 2000);
  const out: string[] = [];
  for (const def of IRREVERSIBLE_MARKERS) {
    if (def.positiveRe.test(sample) && !def.negatedRe.test(sample)) {
      out.push(def.id);
    }
  }
  return out;
}

function buildVariantMeta(entry: LoreVariantSourceEntry): LoreVariantMeta {
  const title = entryTitle(entry);
  const book = entryBook(entry);
  const keys = normalizeSourceKeys(entry);
  const content = entryContent(entry);
  const parsed = parseLoreVariantTitle(title);

  // Extract years from variantLabel & base title first (excluding peer-list text like "与898年、巴别塔选一开"!)
  const selfTitleForYear = `${parsed.baseName} ${parsed.variantLabel}`.trim();
  const titleYears = extractYearsFromText(selfTitleForYear, true);
  const headerYear = titleYears.length ? null : extractHeaderAnchorYear(content);
  const bodyYears = extractYearsFromText(content.slice(0, 1500), false);
  const anchorYear = titleYears.length ? titleYears[titleYears.length - 1] : headerYear;
  const mentionedYears = [...new Set([...titleYears, ...(headerYear !== null ? [headerYear] : []), ...bodyYears])].sort((a, b) => a - b);
  const maxMentionedYear = mentionedYears.length ? mentionedYears[mentionedYears.length - 1] : null;
  const stageRank = computeStageRank(parsed.variantLabel, selfTitleForYear);
  const preferenceKind = classifyPreferenceKind(parsed.variantLabel);
  const labelTokens = extractLabelTokens(parsed.variantLabel, parsed.baseName);
  const irreversibleMarkers = detectIrreversibleMarkers(content);

  return {
    uid: entry.uid,
    book,
    title,
    keys,
    content,
    diskDisabled: entryDisabled(entry),
    constant: Boolean(entry.constant),
    parsed,
    anchorYear,
    mentionedYears,
    maxMentionedYear,
    stageRank,
    preferenceKind,
    labelTokens,
    irreversibleMarkers,
  };
}

// ---- Dual-Track Deterministic Grouping (Union-Find) ------------------------------------------

function hasExplicitVariantCue(m: LoreVariantMeta): boolean {
  if (m.parsed.hasMutualExclusion) return true;
  if (m.anchorYear !== null) return true;
  if (m.stageRank !== 30) return true;
  if (m.preferenceKind !== null) return true;
  if (m.parsed.variantLabel && (STAGE_BASE_RE.test(m.parsed.variantLabel) || VARIANT_SUFFIX_CUE_RE.test(m.parsed.variantLabel))) {
    return true;
  }
  return false;
}

function primaryTokensOf(m: LoreVariantMeta): string[] {
  const out: string[] = [];
  const firstKey = m.keys.find((k) => !/^\/.+\/[a-z]*$/s.test(k));
  if (firstKey) out.push(normKey(firstKey));
  if (m.parsed.baseName) out.push(normKey(m.parsed.baseName));
  return [...new Set(out.filter((x) => x.length >= 1))];
}

function exactKeySetOf(m: LoreVariantMeta): Set<string> {
  const set = new Set<string>();
  for (const k of m.keys) {
    if (/^\/.+\/[a-z]*$/s.test(k)) continue;
    const nk = normKey(k);
    if (nk) set.add(nk);
  }
  const nb = normKey(m.parsed.baseName);
  if (nb) set.add(nb);
  return set;
}

function peerReferencesMatch(peers: readonly string[], target: LoreVariantMeta): boolean {
  if (!peers.length) return false;
  const labelNorm = normKey(target.parsed.variantLabel);
  const baseNorm = normKey(target.parsed.baseName);
  const anchorStr = target.anchorYear !== null ? `${target.anchorYear}年` : '';
  for (const peer of peers) {
    const np = normKey(peer);
    if (!np) continue;
    if (labelNorm && np === labelNorm) return true;
    if (baseNorm && np === baseNorm) return true;
    if (anchorStr && (np === anchorStr || np === String(target.anchorYear))) return true;
  }
  return false;
}

function classifyGroupKind(variants: readonly LoreVariantMeta[]): LoreVariantGroupKind {
  const anchorYears = new Set(variants.map((v) => v.anchorYear).filter((y): y is number => y !== null));
  if (anchorYears.size >= 2) return 'temporal';

  const maxYears = variants.map((v) => v.maxMentionedYear).filter((y): y is number => y !== null);
  if (maxYears.length >= 2) {
    const span = Math.max(...maxYears) - Math.min(...maxYears);
    if (span >= 2) return 'temporal';
  }

  const prefCount = variants.filter((v) => v.preferenceKind !== null).length;
  const nonPrefTemporalStages = new Set(
    variants
      .filter((v) => v.preferenceKind === null)
      .map((v) => v.stageRank),
  );
  const allStages = new Set(variants.map((v) => v.stageRank));

  // Pure gender / detail / AU preference group (no explicit year spread & no distinct temporal stages)
  if (
    prefCount >= 1
    && allStages.size <= 1
    && (prefCount >= 2 || variants.every((v) => v.preferenceKind !== null || STAGE_BASE_RE.test(v.parsed.variantLabel || '')))
  ) {
    return 'preference';
  }

  // Fallback: all labels purely gender/detail/AU
  if (prefCount === variants.length && nonPrefTemporalStages.size === 0) {
    return 'preference';
  }

  return 'temporal';
}

function pickCanonicalCharacterName(variants: readonly LoreVariantMeta[]): string {
  const baseNames = [...new Set(variants.map((v) => normKey(v.parsed.baseName)).filter(Boolean))];
  if (baseNames.length === 1) {
    return variants[0].parsed.baseName || variants[0].title;
  }
  // Prefer explicit standard/base form (e.g. 临光 over 耀骑士临光, 特蕾西娅 over 魔王)
  const baseMarked = variants.filter((v) => v.parsed.baseName && STAGE_BASE_RE.test(v.parsed.variantLabel));
  if (baseMarked.length) {
    baseMarked.sort((a, b) => a.parsed.baseName.length - b.parsed.baseName.length || a.parsed.baseName.localeCompare(b.parsed.baseName, 'zh-Hans-CN'));
    return baseMarked[0].parsed.baseName;
  }
  // Otherwise prefer the baseName most referenced by siblings' keys/peers, tie-breaking by shortest name
  const refScore = (v: LoreVariantMeta): number => {
    const nb = normKey(v.parsed.baseName);
    if (!nb) return -1;
    let sc = 0;
    for (const other of variants) {
      if (other === v) continue;
      if (exactKeySetOf(other).has(nb)) sc += 2;
      if (other.parsed.referencedPeers.some((p) => normKey(p) === nb)) sc += 3;
    }
    return sc;
  };
  const sorted = [...variants].filter((v) => v.parsed.baseName).sort(
    (a, b) =>
      refScore(b) - refScore(a)
      || a.parsed.baseName.length - b.parsed.baseName.length
      || a.parsed.baseName.localeCompare(b.parsed.baseName, 'zh-Hans-CN'),
  );
  return sorted[0]?.parsed.baseName || variants[0].title;
}

/**
 * Zero-cost deterministic grouper that clusters multi-era / alter / mutually-exclusive lorebook entries
 * within the same lorebook using strict dual-track matching:
 *  - Track 1: identical normalized `baseName` with at least one mutual-exclusion or variant/stage/year cue.
 *  - Track 2: both entries declare mutual exclusion + exact core primary-key alignment + peer cross-reference.
 * Never merges distinct characters sharing only a surname or faction key (e.g. Reed vs Eblana, SilverAsh vs Pramanix,
 * Nearl vs Mlynar), and excludes rule/style/MVU/wardrobe/script entries and embedded character_book entries.
 */
export function detectLoreVariantGroups(entries: readonly LoreVariantSourceEntry[]): LoreVariantGroup[] {
  const byBook = new Map<string, LoreVariantSourceEntry[]>();
  for (const e of entries) {
    if (!e || e.uid === undefined || e.uid === null) continue;
    if (isEmbeddedEntry(e)) continue;
    const book = entryBook(e);
    if (!book) continue;
    let arr = byBook.get(book);
    if (!arr) { arr = []; byBook.set(book, arr); }
    arr.push(e);
  }

  const groups: LoreVariantGroup[] = [];

  for (const [book, rawBookEntries] of byBook.entries()) {
    // Compute per-book key document frequency to filter out shared faction/family keywords from triggerKeys
    const keyDf = new Map<string, number>();
    for (const raw of rawBookEntries) {
      const ks = new Set(normalizeSourceKeys(raw).map(normKey).filter(Boolean));
      for (const k of ks) keyDf.set(k, (keyDf.get(k) || 0) + 1);
    }

    const candidates: LoreVariantMeta[] = [];
    for (const raw of rawBookEntries) {
      if (isNonVariantLoreEntry(raw)) continue;
      candidates.push(buildVariantMeta(raw));
    }
    if (candidates.length < 2) continue;

    // Union-Find over candidate indices
    const parent = candidates.map((_, i) => i);
    const find = (i: number): number => {
      let r = i;
      while (parent[r] !== r) r = parent[r];
      let cur = i;
      while (cur !== r) {
        const next = parent[cur];
        parent[cur] = r;
        cur = next;
      }
      return r;
    };
    const union = (a: number, b: number) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb);
    };

    // Track 1: same normalized baseName (length >= 1) + at least one exclusion/variant/stage/year cue
    const byBase = new Map<string, number[]>();
    for (let i = 0; i < candidates.length; i++) {
      const nb = normKey(candidates[i].parsed.baseName);
      if (!nb) continue;
      let arr = byBase.get(nb);
      if (!arr) { arr = []; byBase.set(nb, arr); }
      arr.push(i);
    }
    for (const idxs of byBase.values()) {
      if (idxs.length < 2) continue;
      const distinctLabels = new Set(idxs.map((i) => normKey(candidates[i].parsed.variantLabel)).filter(Boolean));
      const hasCue = idxs.some((i) => hasExplicitVariantCue(candidates[i])) || distinctLabels.size >= 2;
      if (!hasCue) continue;
      for (let k = 1; k < idxs.length; k++) union(idxs[0], idxs[k]);
    }

    // Track 2: cross-name alter/alias explicit mutual-exclusion + exact core primary-key alignment + peer cross-check
    const primaryList = candidates.map(primaryTokensOf);
    const keySets = candidates.map(exactKeySetOf);
    const exclIdxs: number[] = [];
    for (let i = 0; i < candidates.length; i++) {
      if (candidates[i].parsed.hasMutualExclusion) exclIdxs.push(i);
    }
    for (let ai = 0; ai < exclIdxs.length; ai++) {
      const i = exclIdxs[ai];
      for (let bi = ai + 1; bi < exclIdxs.length; bi++) {
        const j = exclIdxs[bi];
        if (find(i) === find(j)) continue;
        // Core personal primary-key alignment (EXACT key match only — never substring!)
        const keyAligned =
          primaryList[i].some((tok) => keySets[j].has(tok))
          || primaryList[j].some((tok) => keySets[i].has(tok));
        if (!keyAligned) continue;
        // Mutual-exclusion peer cross-confirmation
        const peerAligned =
          peerReferencesMatch(candidates[i].parsed.referencedPeers, candidates[j])
          || peerReferencesMatch(candidates[j].parsed.referencedPeers, candidates[i]);
        if (!peerAligned) continue;
        union(i, j);
      }
    }

    // Collect connected components with >= 2 members
    const components = new Map<number, LoreVariantMeta[]>();
    for (let i = 0; i < candidates.length; i++) {
      const root = find(i);
      let arr = components.get(root);
      if (!arr) { arr = []; components.set(root, arr); }
      arr.push(candidates[i]);
    }

    const usedGroupKeys = new Set<string>();
    for (const members of components.values()) {
      if (members.length < 2) continue;
      // Stable chronological / rank ordering for predictable display
      members.sort(
        (a, b) =>
          (a.anchorYear ?? 99999) - (b.anchorYear ?? 99999)
          || a.stageRank - b.stageRank
          || String(a.uid).localeCompare(String(b.uid), undefined, { numeric: true }),
      );

      const characterName = pickCanonicalCharacterName(members);
      const baseGroupKey = `${book}::${normKey(characterName)}`;
      let groupKey = baseGroupKey;
      if (usedGroupKeys.has(groupKey)) {
        groupKey = `${baseGroupKey}::${String(members[0].uid)}`;
      }
      usedGroupKeys.add(groupKey);

      const groupKind = classifyGroupKind(members);
      const diskDefault = members.find((m) => !m.diskDisabled) ?? null;

      // Personal identity names (strictly baseNames + first primary key of each member)
      const identityNames = uniqStrings(
        members.flatMap((m) => [m.parsed.baseName, m.keys.find((k) => !/^\/.+\/[a-z]*$/s.test(k)) || '']).filter(Boolean),
      ).map(normKey);

      // Trigger keys: identity names + non-generic keys (excluding shared book-wide faction/family keywords)
      const maxDf = Math.max(members.length + 2, 6);
      const triggerRaw: string[] = [];
      for (const m of members) {
        if (m.parsed.baseName) triggerRaw.push(m.parsed.baseName);
        const firstKey = m.keys.find((k) => !/^\/.+\/[a-z]*$/s.test(k));
        if (firstKey) triggerRaw.push(firstKey);
        for (const k of m.keys) {
          if (/^\/.+\/[a-z]*$/s.test(k)) continue;
          const nk = normKey(k);
          if (nk.length >= 2 && (keyDf.get(nk) || 0) <= maxDf) {
            triggerRaw.push(k);
          }
        }
      }
      const triggerKeys = uniqStrings(triggerRaw);

      groups.push({
        groupKey,
        book,
        characterName,
        groupKind,
        localRouteSupported: true,
        triggerKeys,
        identityNames: [...new Set(identityNames)],
        diskDefaultUid: diskDefault ? diskDefault.uid : null,
        variants: members,
      });
    }
  }

  groups.sort((a, b) => a.book.localeCompare(b.book, 'zh-Hans-CN') || a.characterName.localeCompare(b.characterName, 'zh-Hans-CN'));
  return groups;
}

// ---- 0-Cost Deterministic Variant Selection --------------------------------------------------

const NEGATION_CUES_RE =
  /清除|抹除|抹去|摆脱|驱逐|驱散|消散|消失|解除|脱离|离开|解散|终结|结束|击败|消灭|不再|并非|没有|未曾|已无|尚未|还未|cured|purged|freed|removed|ended|dissolved|no\s+longer|without|never/i;

const CHILDHOOD_LEDGER_RE = /幼年|童年|儿时|年幼|小时候|孩提|childhood|young\s+child|as\s+a\s+kid/i;

function matchLedgerToken(ledger: string, token: string): 'positive' | 'negated' | 'none' {
  if (!ledger || !token) return 'none';
  const lowLedger = ledger.normalize('NFKC').toLowerCase();
  const lowTok = normKey(token);
  if (lowTok.length < 2) return 'none';
  let idx = lowLedger.indexOf(lowTok);
  if (idx < 0) return 'none';
  let sawPositive = false;
  while (idx >= 0) {
    const winStart = Math.max(0, idx - 18);
    const winEnd = Math.min(lowLedger.length, idx + lowTok.length + 18);
    const windowText = lowLedger.slice(winStart, winEnd);
    if (NEGATION_CUES_RE.test(windowText)) return 'negated';
    sawPositive = true;
    idx = lowLedger.indexOf(lowTok, idx + lowTok.length);
  }
  return sawPositive ? 'positive' : 'none';
}

function variantDisplayLabel(v: LoreVariantMeta): string {
  return v.parsed.variantLabel || v.parsed.baseName || v.title;
}

/**
 * Deterministically select the best lorebook variant for a group given the current story year,
 * ledger summary text, and existing route (respecting manual locks and preference-group conservatism).
 */
export function selectLoreVariantForState(
  group: LoreVariantGroup,
  ctx: LoreVariantSelectContext = {},
): LoreVariantSelectionResult {
  const now = ctx.now ?? Date.now();
  const spoilers = Boolean(ctx.spoilers);
  const curYear = typeof ctx.currentYear === 'number' && Number.isFinite(ctx.currentYear) ? Math.floor(ctx.currentYear) : null;
  const ledger = cleanText(ctx.ledgerContextText || '');
  const diskDefault = group.variants.find((v) => !v.diskDisabled) ?? null;

  // 1) Manual lock ALWAYS wins (never overwritten by automatic routing)
  if (ctx.existingRoute?.mode === 'manual') {
    const locked = group.variants.find((v) => String(v.uid) === String(ctx.existingRoute!.selectedUid));
    if (locked) {
      return {
        selected: locked,
        mode: 'manual',
        changedFromDisk: !diskDefault || String(locked.uid) !== String(diskDefault.uid),
        reason: ctx.existingRoute.reason || '已在本局手动锁定此形态',
        trimSpoilers: !spoilers,
        route: ctx.existingRoute,
      };
    }
  }

  // 2) Preference group: never auto-switch gender / detail / AU variants
  if (group.groupKind === 'preference') {
    return {
      selected: diskDefault,
      mode: 'disk',
      changedFromDisk: false,
      reason: diskDefault
        ? '偏好互选组，保留原书默认选择（可在角色浮窗手动切换）'
        : '偏好互选组，原书默认全关闭，不自动开启',
      trimSpoilers: false,
      route: null,
    };
  }

  // 3) Temporal group deterministic scoring
  const groupHasAnyFutureSibling = curYear !== null && group.variants.some((v) => (v.maxMentionedYear ?? -Infinity) > curYear);
  const groupHasCleanSibling = curYear !== null && group.variants.some((v) => v.maxMentionedYear === null || v.maxMentionedYear <= curYear);
  const markerPresence = new Map<string, number>();
  for (const v of group.variants) {
    for (const mk of v.irreversibleMarkers) markerPresence.set(mk, (markerPresence.get(mk) || 0) + 1);
  }

  interface ScoredVariant {
    v: LoreVariantMeta;
    score: number;
    futureSpoiler: boolean;
    counterEvidenced: boolean;
    positiveNotes: string[];
  }

  const scored: ScoredVariant[] = group.variants.map((v) => {
    let score = 0;
    let futureSpoiler = false;
    let counterEvidenced = false;
    const positiveNotes: string[] = [];

    // 3a) Explicit year alignment & future-spoiler penalty
    if (curYear !== null) {
      if (v.anchorYear !== null) {
        if (v.anchorYear > curYear) {
          score -= 45 + Math.min(20, (v.anchorYear - curYear) * 2);
          futureSpoiler = true;
        } else {
          score += 28 - Math.min(18, (curYear - v.anchorYear) * 2);
          positiveNotes.push(`锚定 ${v.anchorYear} 年匹配本局 ${curYear} 年`);
        }
      }

      if (v.maxMentionedYear !== null && v.maxMentionedYear > curYear) {
        const allFuture = v.mentionedYears.length > 0 && v.mentionedYears.every((y) => y > curYear);
        const severeLate = v.irreversibleMarkers.length > 0;
        score -= (allFuture || severeLate ? 32 : 22);
        futureSpoiler = true;
      } else if (v.mentionedYears.some((y) => y <= curYear)) {
        score += 14;
        if (!positiveNotes.length) positiveNotes.push(`时间线未超前于 ${curYear} 年`);
      }

      // When other siblings clearly belong to future years, prefer early/pre-turning-point stage (20) over base/late
      if (groupHasAnyFutureSibling && groupHasCleanSibling && !futureSpoiler && v.stageRank === 20) {
        score += 8;
        if (!positiveNotes.length) positiveNotes.push(`符合本局 ${curYear} 年早期阶段`);
      }
    }

    // 3b) Ledger fact & counter-evidence alignment
    if (ledger) {
      for (const tok of v.labelTokens) {
        if (normKey(tok) === normKey(group.characterName)) continue;
        const hit = matchLedgerToken(ledger, tok);
        if (hit === 'negated') {
          score -= 35;
          counterEvidenced = true;
        } else if (hit === 'positive') {
          score += 18;
          positiveNotes.push(`账本命中「${tok}」`);
        }
      }

      // Irreversible bodily/fate marker check against ledger
      for (const mk of v.irreversibleMarkers) {
        if ((markerPresence.get(mk) || 0) >= group.variants.length) continue;
        const def = IRREVERSIBLE_MARKERS.find((d) => d.id === mk);
        if (!def) continue;
        if (def.negatedRe.test(ledger)) {
          score -= 24;
          counterEvidenced = true;
        } else if (def.positiveRe.test(ledger)) {
          score += 20;
          positiveNotes.push('与账本状态一致');
        } else if (futureSpoiler) {
          score -= 14;
        }
      }
    } else if (futureSpoiler && v.irreversibleMarkers.length > 0) {
      // Even without ledger text, a future-year entry carrying an irreversible injury should yield to an earlier clean sibling
      score -= 10;
    }

    // 3c) Guard childhood stage (rank 10) unless anchored to current year or explicitly supported by ledger
    if (v.stageRank === 10 && v.anchorYear !== curYear && !CHILDHOOD_LEDGER_RE.test(ledger)) {
      score -= 12;
    }

    return { v, score, futureSpoiler, counterEvidenced, positiveNotes };
  });

  scored.sort(
    (a, b) =>
      b.score - a.score
      || Number(a.futureSpoiler) - Number(b.futureSpoiler)
      || Number(!b.v.diskDisabled) - Number(!a.v.diskDisabled)
      || a.v.stageRank - b.v.stageRank,
  );

  const best = scored[0];
  const diskScored = diskDefault ? scored.find((s) => String(s.v.uid) === String(diskDefault.uid)) ?? null : null;

  let chosen: ScoredVariant | null = best;
  let changedFromDisk = false;
  let reason = '';

  if (diskScored) {
    const diskConflicted = diskScored.futureSpoiler || diskScored.counterEvidenced || diskScored.score <= -15;
    const clearWinner = String(best.v.uid) !== String(diskScored.v.uid) && (diskConflicted || best.score - diskScored.score >= 14);
    if (clearWinner) {
      chosen = best;
      changedFromDisk = true;
      const diskLbl = variantDisplayLabel(diskScored.v);
      const bestLbl = variantDisplayLabel(best.v);
      if (curYear !== null && diskScored.futureSpoiler) {
        reason = `按本局 ${curYear} 年自动选用「${bestLbl}」，避开含后期剧透的「${diskLbl}」`;
      } else if (diskScored.counterEvidenced) {
        reason = `按本局账本事实自动选用「${bestLbl}」，避开与现况冲突的「${diskLbl}」`;
      } else {
        reason = `按本局进度自动选用更贴合的「${bestLbl}」（${best.positiveNotes[0] || '时序匹配'}）`;
      }
    } else {
      chosen = diskScored;
      changedFromDisk = false;
      reason = curYear !== null
        ? `原书默认「${variantDisplayLabel(diskScored.v)}」与本局 ${curYear} 年相容，保持原书默认`
        : `原书默认「${variantDisplayLabel(diskScored.v)}」无明显串期冲突，保持原书默认`;
    }
  } else {
    // All variants disabled on disk: only activate when we have positive temporal/ledger evidence
    if (best.score >= 10 && !best.futureSpoiler && !best.counterEvidenced) {
      chosen = best;
      changedFromDisk = true;
      reason = curYear !== null
        ? `按本局 ${curYear} 年自动启用「${variantDisplayLabel(best.v)}」`
        : `按本局账本自动启用「${variantDisplayLabel(best.v)}」`;
    } else {
      return {
        selected: null,
        mode: 'disk',
        changedFromDisk: false,
        reason: '原书默认全关闭且缺少明确时期依据，暂不自动启用',
        trimSpoilers: false,
        route: null,
      };
    }
  }

  const route: WorldVariantRoute = {
    groupKey: group.groupKey,
    characterName: group.characterName,
    book: group.book,
    selectedUid: chosen.v.uid,
    selectedLabel: variantDisplayLabel(chosen.v),
    mode: 'auto',
    reason,
    updatedAt: now,
    currentYear: curYear,
    trimSpoilers: !spoilers,
  };

  return {
    selected: chosen.v,
    mode: 'auto',
    changedFromDisk,
    reason,
    trimSpoilers: !spoilers,
    route,
  };
}

// ---- Gentle Future-Spoiler Line Trimmer ------------------------------------------------------

const FUTURE_LINE_ZH_RE =
  /^(\s*)(?:[-*•·]\s*|\d+[.、)]\s*)?(?:【|\[|\(|（)?(\d{4})\s*年(?:\s*[\d一二三四五六七八九十]+[月日])?(?:】|\]|\)|）)?(?:\s*[:：\-—·，,]|$|\s)/;
const FUTURE_LINE_EN_RE =
  /^(\s*)(?:[-*•·]\s*)?(?:\[|\()?(?:Year\s+)?(\d{4})(?:\]|\))?\s*[:\-—]/i;

/**
 * Gently filter timeline bullet/entry lines clearly prefixed with a year later than `currentYear`
 * (within +1..+50 years) during blind play. Includes a strict safety circuit breaker: if trimming
 * would remove >50% of characters or empty the entry, returns the original text unchanged.
 */
export function trimFutureSpoilerLines(
  content: string,
  currentYear: number | null | undefined,
  opts?: { spoilers?: boolean },
): TrimFutureSpoilerResult {
  const raw = String(content ?? '');
  if (!raw.trim() || opts?.spoilers === true) {
    return { content: raw, trimmed: false, removedLines: 0 };
  }
  if (typeof currentYear !== 'number' || !Number.isFinite(currentYear)) {
    return { content: raw, trimmed: false, removedLines: 0 };
  }
  const yearNow = Math.floor(currentYear);
  if (yearNow < 1000 || yearNow > 2999) {
    return { content: raw, trimmed: false, removedLines: 0 };
  }

  const lines = raw.split(/\r?\n/);
  const kept: string[] = [];
  let removedLines = 0;
  let skippingIndent: number | null = null;

  for (const line of lines) {
    const trimmedLine = line.trim();
    if (skippingIndent !== null) {
      if (!trimmedLine) {
        skippingIndent = null;
        kept.push(line);
        continue;
      }
      const curIndent = (/^\s*/.exec(line)?.[0] || '').length;
      if (curIndent > skippingIndent) {
        removedLines++;
        continue;
      }
      skippingIndent = null;
    }

    const match = FUTURE_LINE_ZH_RE.exec(line) || FUTURE_LINE_EN_RE.exec(line);
    if (match) {
      const lineYear = Number(match[2]);
      if (lineYear > yearNow && lineYear - yearNow <= 50) {
        removedLines++;
        skippingIndent = (match[1] || '').length;
        continue;
      }
    }
    kept.push(line);
  }

  if (removedLines === 0) {
    return { content: raw, trimmed: false, removedLines: 0 };
  }

  const next = kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const origLen = raw.trim().length;
  const removedChars = origLen - next.length;
  if (!next || removedChars > origLen * 0.5) {
    return { content: raw, trimmed: false, removedLines: 0 };
  }
  return { content: next, trimmed: true, removedLines };
}

/** Check whether a scan's recent trigger text mentions any personal trigger key of a variant group. */
export function isLoreVariantGroupTriggered(group: LoreVariantGroup, triggerText: string): boolean {
  const text = cleanText(triggerText);
  if (!text) return false;
  const lowText = text.toLowerCase();
  for (const rawKey of group.triggerKeys) {
    const k = normKey(rawKey);
    if (!k) continue;
    if (/^[a-z0-9\s'’-]+$/i.test(k)) {
      if (k.length < 2) continue;
      const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i').test(lowText)) return true;
    } else if (lowText.includes(k)) {
      return true;
    }
  }
  return false;
}
