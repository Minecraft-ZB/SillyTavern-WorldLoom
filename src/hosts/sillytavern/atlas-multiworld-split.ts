// M28.6: One-Book Multi-World Group Splitter & Top-Layer Plain-Chinese Wizard.
// Universal ZH/JA/EN dual-axis (trailing world-tag vs leading prefix) auto-detection,
// generic system-rule exclusion, short/full-name merge-into support, zero LLM calls,
// zero third-party IP hardcoding, zero mutation of source worldbooks.
import {
  DEFAULT_WORLD_COLORS,
  MAX_CONVERGENCE_WORLDS,
  deepClone,
  entryCompositeKey,
  sha256,
  validatePackText,
  type CanonPack,
  type LoadedPack,
  type PackEdge,
  type PackEntity,
  type PackEvent,
  type PackIdentityLink,
  type PackRelation,
  type PackWhen,
} from '../../core';
import type {
  GroupableEntry,
  GroupSource,
  WorldbookGroupSummary,
  WorldbookTitleGroup,
} from './atlas-groups';
import { readOutline } from './atlas-outline';
import { atlasDraft } from './atlas-pack';
import type { AliasMergeConfig } from './atlas-aliases';
import type { Cache, Item } from './atlas-pipeline';
import type { Scan, Unit } from './atlas-source';
import { encodeWorld, type Draft } from './world-draft';
import {
  detectMergedMultiWorldPack,
  findMotherPacksBySplitKeys,
  formatHumanCoverageLabel,
  saveMotherPack,
  type MotherWorldPackMeta,
} from './mother-pack-store';
import { symbol } from './symbol';

export type SplitGroupRole = 'primary' | 'secondary' | 'shared' | 'ignore';
export type SplitMergeMap = Record<string, string>;

export const MAX_SPLIT_SECONDARY_WORLDS = MAX_CONVERGENCE_WORLDS - 1;

export const ANCHOR_GROUP_KEY = '__anchors__';
export const SYSTEM_SHARED_GROUP_KEY = '__sys_shared__';
export const SYSTEM_IGNORE_GROUP_KEY = '__sys_ignore__';
const OTHER_GROUP_KEY = '__other__';

export interface MultiWorldSplitGroup extends WorldbookTitleGroup {
  /** True unique original worldbook entry count (deduplicated by `rawEntryKey`). */
  entryCount: number;
  enabledEntryCount: number;
  disabledEntryCount: number;
  /** Total sliced unit chunks belonging to this group (`>= entryCount`). */
  unitCount: number;
  /** True when every logical entry in this group is a static map/data dump with zero narrative lore. */
  isDataOnly?: boolean;
}

export interface MultiWorldSplitGroupSummary extends WorldbookGroupSummary {
  groups: MultiWorldSplitGroup[];
  detectedAxis: 'trailing' | 'leading';
  axisScores: { trailing: number; leading: number };
  anchorCount: number;
  systemGroupCount: number;
  uniqueEntryCount: number;
  totalUnitCount: number;
}

export interface SkippedSplitSummary {
  totalSkippedEntries: number;
  heldEntryCount: number;
  mechanismSkippedCount: number;
  droppedAnchorCount: number;
  byWorld: { label: string; count: number }[];
  noticeText: string;
}

export interface ShortFullNamePair {
  shortGroup: WorldbookTitleGroup;
  fullGroup: WorldbookTitleGroup;
  recommendedHostKey: string;
  recommendedChildKey: string;
  reason: string;
}

export interface DisabledMultiWorldHint {
  shouldSuggest: boolean;
  disabledCount: number;
  totalRawEntries: number;
  disabledGroupCount: number;
  totalMeaningfulGroups: number;
  message: string;
}

export interface SplitPlanValidation {
  valid: boolean;
  primaryGroups: WorldbookTitleGroup[];
  secondaryGroups: WorldbookTitleGroup[];
  /** Secondary host group key -> merged child groups attached to that secondary track. */
  mergedByHost: Map<string, WorldbookTitleGroup[]>;
  /** Total number of groups merged into primary or a secondary host. */
  mergedGroupCount: number;
  sharedGroups: WorldbookTitleGroup[];
  ignoredGroups: WorldbookTitleGroup[];
  totalTracks: number;
  maxTracks: number;
  errors: string[];
  warnings: string[];
  summaryText: string;
}

export interface SplitWorldPackArtifact {
  role: 'primary' | 'secondary';
  bucketKey: string;
  groupKeys: string[];
  groupLabels: string[];
  title: string;
  packText: string;
  pack: CanonPack;
  loaded: LoadedPack;
  entityCount: number;
  eventCount: number;
  hintCount: number;
  sourceCount: number;
  isPureSandbox: boolean;
  coverageLabel: string;
  splitKey: string;
  splitSourceBook: string;
}

export interface SplitSkippedWorld {
  role: 'primary' | 'secondary';
  label: string;
  groupKeys: string[];
  reason: string;
}

export interface SplitExecutionBundle {
  ok: boolean;
  sourceBookTitle: string;
  sourceBookHash: string;
  worlds: SplitWorldPackArtifact[];
  skipped: SplitSkippedWorld[];
  warnings: string[];
  errors: string[];
}

export interface SplitSavedWorldItem {
  artifact: SplitWorldPackArtifact;
  meta: MotherWorldPackMeta;
  deduplicated: boolean;
  overwritten: boolean;
}

export interface SplitSaveReceipt {
  ok: boolean;
  sourceBookTitle: string;
  items: SplitSavedWorldItem[];
  skipped: SplitSkippedWorld[];
  warnings: string[];
  errors: string[];
  primaryMotherId: string | null;
  secondaryMotherIds: string[];
}

export interface AtlasSplitConvergenceHandoff {
  primaryMotherId: string;
  secondaryMotherIds: string[];
  autoOpenNle?: boolean;
}

export interface SplitAtlasCacheOptions {
  bookTitle: string;
  sourceBookHash?: string;
  units: readonly Unit[];
  cache: Cache;
  groupSummary: WorldbookGroupSummary;
  roles: Readonly<Record<string, SplitGroupRole>>;
  mergeInto?: Readonly<SplitMergeMap>;
  aliases?: AliasMergeConfig;
  fallbackOrigin?: number;
}

export interface SplitCanonPackOptions {
  pack: CanonPack | string;
  bookTitle?: string;
  sourceBookHash?: string;
  groupSummary: WorldbookGroupSummary;
  roles: Readonly<Record<string, SplitGroupRole>>;
  mergeInto?: Readonly<SplitMergeMap>;
  units?: readonly Unit[];
  sourceToGroup?: ReadonlyMap<string, string>;
}

export interface AtlasSplitWizardOptions {
  bookTitle: string;
  sourceBookHash: string;
  units: readonly Unit[];
  /** Optional scan telemetry so the wizard can transparently explain EJS-held or safely-skipped entries. */
  scan?: Pick<Scan, 'held' | 'dropped' | 'skipped' | 'mechanisms' | 'unsafe' | 'format' | 'heldAll'>;
  cache: Cache;
  groupSummary: WorldbookGroupSummary;
  aliases?: AliasMergeConfig;
  owner?: string;
  fallbackOrigin?: number;
  existingPack?: CanonPack | null;
  initialRoles?: Readonly<Record<string, SplitGroupRole>>;
  initialMergeInto?: Readonly<SplitMergeMap>;
  onApplyReadingScope?: (selectedGroupKeys: Set<string>, scopeLabel: string, selectedUnitHashes: Set<string>) => void;
  onOpenConvergence?: (handoff: AtlasSplitConvergenceHandoff) => void;
  onSplitSaved?: (receipt: SplitSaveReceipt) => void;
}

// ============================================================================
// Universal, Franchise-Agnostic Title Normalization, Axis Detection & Rules
// ============================================================================

const SYSTEM_ICON_LEAD_RE = /^[\s]*[\u2699\u{1F527}\u{1F6E0}]\uFE0F?/u;
const LEADING_DECOR_RE = /^[\s*#•·\-_=~★☆◆◇■□●○▶▷📌📍⭐]+/u;
const LEADING_LIST_NUM_RE = /^(?:\(?\d{1,3}\)?[\s.)、_-]+|0?\d{1,2}\s*[-_.]\s*)/;
const PURE_NUMBER_OR_VERSION_RE = /^v?\d+(?:\.\d+)*(?:\s*(?:\/\s*\d+|条|项|段|版))?$/i;
const HAS_LETTER_RE = /\p{L}/u;
const BARE_CHAPTER_DAY_RE =
  /^(?:第[零一二三四五六七八九十百千万两\d]+[章节回天日卷篇幕]|Chapter\s*\d+|Day\s*\d+|Part\s*\d+|Act\s*\d+)$/i;

// Hierarchy separators for multi-world splitting: deliberately excludes middle-dot `·` so foreign names stay intact,
// and never breaks unspaced ASCII hyphens (`Sci-Fi`) or numeric dates (`2020-04-01`).
const SPLIT_SEP_RE = /::|[\/\\|｜—–：]|\s+-\s+|\s+-(?=[\p{L}])|(?<=[\p{L}])-\s+|\s*:\s+/u;

const TRAILING_BRACKET_RE =
  /(?:【([^【】]+)】|（([^（）]+)）|\(([^()]+)\)|\[([^\[\]]+)\]|《([^《》]+)》|「([^「」]+)」|『([^『』]+)』)\s*$/;
const LEADING_BRACKET_RE =
  /^(?:【([^【】]+)】|\[([^\[\]]+)\]|《([^《》]+)》|〔([^〔〕]+)〕|「([^「」]+)」|『([^『』]+)』|（([^（）]+)）|\(([^()]+)\))/;

// Pure structural dividers / begin-end anchors (never vote on axis, always ignored).
const STRUCTURAL_ANCHOR_RE =
  /^(?:[\s\u2699\u{1F527}\u{1F6E0}\uFE0F★☆◆◇•·]*(?:[-=—–─_~*]{2,}\s*(?:\/|\\|\|)|[-=—–─_~*]{3,}|(?:分割线|分隔线|开始线|结束线|以下为|以上为))|.*(?:--\/|——\/|==\/).*|[\s\u2699\u{1F527}\u{1F6E0}\uFE0F]*[-=—–─_]{2,}[^a-zA-Z0-9\p{L}]*(?:开始|结束|起点|终点|start|end)\s*)$/iu;

const ANCHOR_SUFFIX_RE = /(?:^|[\s\-\/—–_])(?:开始|结束|分割线|分隔线|起止标记|结构分隔|start|end|begin|finish)$/iu;

// Meta-note short tags inside trailing/leading brackets that must be peeled away, never treated as world names.
const META_NOTE_BRACKET_RE =
  /(?:推荐预设|预设|可选|必开|必关|默认开|默认关|建议开|建议关|建议关闭|建议开启|哈基米|插画|绘图|画风|省\s*token|省字数|\btoken\b|关掉|关闭|勿开|别开|慎开|仅限|专用|适配|旧版|新版|重制|备用|备份|废案|测试|调试|待删|补充说明|说明|备注|注释|注意|警告|剧透|折叠|开关|触发|常驻|蓝灯|绿灯|不要开|不用开|可关|可开|按需|\boptional\b|\bpreset\b|\bdeprecated\b|\blegacy\b|\bold\b|\bnew\b|\bwip\b|\btest\b|\bdebug\b|\btoggle\b|\bnsfw\b|\bsfw\b)/i;

// Generic content-category labels that must NOT be mistaken for world names on either axis.
const GENERIC_CATEGORY_LABEL_RE =
  /^(?:人物|角色|人物档案|角色档案|地点|地标|势力|组织|阵营|道具|装备|物品|事件|剧情|主线|支线|历史|年表|编年|设定|背景|世界观|地图|简介|概述|总览|目录|索引|合集|一览|列表|大全|附录|补充|序章|终章|尾声|番外|外传|开始|结束|上|下|中|前篇|后篇|characters?|locations?|places?|factions?|orgs?|items?|events?|history|lore|overview|summary|profiles?|index|misc|start|end)$/i;

// Static map/coordinate/table data dumps that carry no narrative characters/events on their own.
const DATA_ONLY_ENTRY_RE =
  /(?:地图静态资料|地图静态|地图加载|静态地图|静态数据|静态资料|坐标表|坐标数据|索引表|静态索引|\bstatic\s*map\b|\bmap\s*static\b|\bmap\s*data\b|\bstatic\s*data\b|\bmap\s*loader\b)/i;

// Ignore-leaning system/technical rules (default: `ignore`, never primary/secondary).
const IGNORE_LABEL_RE =
  /(?:结构分隔|起止标记|系统格式|正则|状态栏|输出格式|排版格式|标签规则|格式要求|额外思考|地图加载|地图静态|静态数据|静态资料|ui\s*样式|样式表|\bcss\b|脚本|废弃|弃用|待删|占位|调试|测试条目|变量初始化|initvar|\bregex\b|\bstatus\s*bar\b|\bformat\s*only\b|\bdeprecated\b|\bscript\b|\bdebug\b|\bmap\s*load(?:er|ing)?\b)/i;

// Shared-leaning universal system/meta rules (default: `shared`, never primary/secondary).
const SHARED_RULE_LABEL_RE =
  /(?:物价标尺|战力层级|舞台背景|怪物设定|委托生成|npc\s*生成|角色生成|基本设置|附加角色|世界观融合|创作文体|合理性审查|严酷世界|经验值|装备生成|自学技能|骰子|变量|模板|\bmvu\b|规则|通用|全局|共享|共用|系统|设置|设定总览|基础设定|世界观总览|判定|指令|文风|写作|叙事|指南|说明|目录|总览|机制|常识|手册|未标记|公共待核对|\bsystem\b|\brules?\b|\bsettings?\b|\bglobal\b|\bshared\b|\bcommon\b|\bdice\b|\btemplate\b|\bformat\b|\bprompt\b|\bstyle\b|\bguide\b|\bmeta\b|\bmechanics?\b|\bpricing\b|\bpower\s*tier\b)/i;

interface SessionSplitState {
  roles: Record<string, SplitGroupRole>;
  mergeInto: SplitMergeMap;
}

// Session memory so users who switch to Mode B (reading scope) and reopen the wizard keep their role + merge assignments.
const sessionSplitMemory = new Map<string, SessionSplitState>();

function esc(v: unknown): string {
  return String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function charLength(s: string): number {
  let count = 0;
  for (const _ of s) count++;
  return count;
}

function normalizeKeyPart(label: string): string {
  return label.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function isStructuralAnchorTitle(rawTitle: string): boolean {
  const t = String(rawTitle || '').trim();
  if (!t) return false;
  if (STRUCTURAL_ANCHOR_RE.test(t)) return true;
  if (/^[\s\u2699\u{1F527}\u{1F6E0}\uFE0F]*[-=—–─_]{2,}.*(?:开始|结束|起点|终点|start|end)\s*$/iu.test(t)) return true;
  if (/^[-=—–─_~*]{3,}\s*.+?\s*[-=—–─_~*]{3,}$/u.test(t)) return true;
  return false;
}

export function isSystemIconPrefixedTitle(rawTitle: string): boolean {
  return SYSTEM_ICON_LEAD_RE.test(String(rawTitle || ''));
}

export function isMetaNoteBracketLabel(raw: string): boolean {
  const s = String(raw || '').trim();
  if (!s) return true;
  const len = charLength(s);
  if (len <= 1) return true;
  if (PURE_NUMBER_OR_VERSION_RE.test(s)) return true;
  if (META_NOTE_BRACKET_RE.test(s)) return true;
  if (len > 22 && /[，。！？；;,]/.test(s)) return true;
  return false;
}

export function peelTrailingMetaBrackets(rawTitle: string): string {
  let cur = String(rawTitle || '').trim();
  for (let guard = 0; guard < 6; guard++) {
    const m = TRAILING_BRACKET_RE.exec(cur);
    if (!m || m.index <= 0) break;
    const inner = (m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5] ?? m[6] ?? m[7] ?? '').trim();
    if (!isMetaNoteBracketLabel(inner)) break;
    cur = cur.slice(0, m.index).trim();
  }
  return cur;
}

function cleanTitleForAxis(rawTitle: string): string {
  let s = peelTrailingMetaBrackets(rawTitle);
  s = s.replace(SYSTEM_ICON_LEAD_RE, '').trim();
  s = s.replace(LEADING_DECOR_RE, '').trim();
  s = s.replace(LEADING_LIST_NUM_RE, '').trim();
  s = s.replace(LEADING_DECOR_RE, '').trim();
  return s;
}

function isValidSplitLabel(raw: string, rejectCategory = true): boolean {
  const label = raw.trim();
  if (!label) return false;
  const len = charLength(label);
  if (len < 2 || len > 32) return false;
  if (PURE_NUMBER_OR_VERSION_RE.test(label)) return false;
  if (!HAS_LETTER_RE.test(label)) return false;
  if (BARE_CHAPTER_DAY_RE.test(label)) return false;
  if (ANCHOR_SUFFIX_RE.test(label)) return false;
  if (isMetaNoteBracketLabel(label)) return false;
  if (rejectCategory && GENERIC_CATEGORY_LABEL_RE.test(label)) return false;
  return true;
}

export function isDataOnlyEntryTitle(rawTitle: string): boolean {
  const s = String(rawTitle || '').trim();
  return Boolean(s) && DATA_ONLY_ENTRY_RE.test(s);
}

export function isIgnoreGroupLabel(label: string): boolean {
  const s = String(label || '').trim();
  if (!s) return false;
  if (isStructuralAnchorTitle(s)) return true;
  return IGNORE_LABEL_RE.test(s);
}

export function isSystemRuleGroupLabel(label: string): boolean {
  const s = String(label || '').trim();
  if (!s) return false;
  if (isSystemIconPrefixedTitle(s)) return true;
  if (isStructuralAnchorTitle(s)) return true;
  return IGNORE_LABEL_RE.test(s) || SHARED_RULE_LABEL_RE.test(s);
}

interface AxisExtraction {
  label: string;
  normKey: string;
  source: 'bracket_trail' | 'separator_suffix' | 'bracket_lead' | 'separator';
  isBracket: boolean;
}

function extractTrailingWorldTag(peeledTitle: string): AxisExtraction | null {
  if (!peeledTitle) return null;
  // Priority 1: Trailing bracket tag (after meta-note brackets were already peeled!)
  const bm = TRAILING_BRACKET_RE.exec(peeledTitle);
  if (bm && bm.index > 0) {
    const prefix = peeledTitle.slice(0, bm.index).trim();
    const raw = (bm[1] ?? bm[2] ?? bm[3] ?? bm[4] ?? bm[5] ?? bm[6] ?? bm[7] ?? '').trim();
    if (prefix && isValidSplitLabel(raw, true)) {
      return {
        label: raw,
        normKey: normalizeKeyPart(raw),
        source: 'bracket_trail',
        isBracket: true,
      };
    }
  }
  // Priority 2: Trailing separator suffix (after the LAST separator)
  const re = new RegExp(SPLIT_SEP_RE.source, 'gu');
  let last: RegExpExecArray | null = null;
  let m: RegExpExecArray | null;
  while ((m = re.exec(peeledTitle)) !== null) {
    last = m;
  }
  if (!last || last.index <= 0) return null;
  const prefix = peeledTitle.slice(0, last.index).trim();
  const suffix = peeledTitle.slice(last.index + last[0].length).trim();
  if (!prefix || !suffix) return null;
  if (!isValidSplitLabel(suffix, true)) return null;
  return {
    label: suffix,
    normKey: normalizeKeyPart(suffix),
    source: 'separator_suffix',
    isBracket: false,
  };
}

function extractLeadingWorldTag(peeledTitle: string): AxisExtraction | null {
  if (!peeledTitle) return null;
  // Priority 1: Leading bracket tag
  const bm = LEADING_BRACKET_RE.exec(peeledTitle);
  if (bm) {
    const raw = (bm[1] ?? bm[2] ?? bm[3] ?? bm[4] ?? bm[5] ?? bm[6] ?? bm[7] ?? bm[8] ?? '').trim();
    const rest = peeledTitle.slice(bm[0].length).trim();
    if (rest && isValidSplitLabel(raw, true)) {
      return {
        label: raw,
        normKey: normalizeKeyPart(raw),
        source: 'bracket_lead',
        isBracket: true,
      };
    }
  }
  // Priority 2: Leading separator prefix (before the FIRST separator)
  const sm = SPLIT_SEP_RE.exec(peeledTitle);
  if (!sm || sm.index <= 0) return null;
  const seg = peeledTitle.slice(0, sm.index).trim();
  const rest = peeledTitle.slice(sm.index + sm[0].length).trim();
  if (!seg || !rest) return null;
  if (!isValidSplitLabel(seg, true)) return null;
  return {
    label: seg,
    normKey: normalizeKeyPart(seg),
    source: 'separator',
    isBracket: false,
  };
}

interface LogicalSplitEntry {
  logicalKey: string;
  title: string;
  enabled: boolean;
  ejsReferenced: boolean;
  selected: boolean;
  isDataOnly: boolean;
  entryKeys: string[];
  unitIds: string[];
}

function deduplicateLogicalEntries(entries: readonly GroupableEntry[]): LogicalSplitEntry[] {
  const out: LogicalSplitEntry[] = [];
  const byKey = new Map<string, LogicalSplitEntry>();
  for (const e of entries) {
    const lk = (typeof e.rawEntryKey === 'string' && e.rawEntryKey.trim()) ? e.rawEntryKey.trim() : e.key;
    const existing = byKey.get(lk);
    if (existing) {
      if (e.enabled) existing.enabled = true;
      if (e.ejsReferenced) existing.ejsReferenced = true;
      if (e.selected) existing.selected = true;
      if (!existing.entryKeys.includes(e.key)) existing.entryKeys.push(e.key);
      if (e.unitId && !existing.unitIds.includes(e.unitId)) existing.unitIds.push(e.unitId);
    } else {
      const rec: LogicalSplitEntry = {
        logicalKey: lk,
        title: e.title || '',
        enabled: Boolean(e.enabled),
        ejsReferenced: Boolean(e.ejsReferenced),
        selected: Boolean(e.selected),
        isDataOnly: isDataOnlyEntryTitle(e.title || ''),
        entryKeys: [e.key],
        unitIds: e.unitId ? [e.unitId] : [],
      };
      byKey.set(lk, rec);
      out.push(rec);
    }
  }
  return out;
}

function buildGroupFromLogicalIndices(
  logicalEntries: readonly LogicalSplitEntry[],
  key: string,
  label: string,
  source: GroupSource,
  indices: readonly number[],
): MultiWorldSplitGroup {
  let enabledEntryCount = 0;
  let disabledEntryCount = 0;
  let ejsReferenced = 0;
  let selected = 0;
  let allDataOnly = indices.length > 0;
  const entryKeys: string[] = [];
  const seenKeys = new Set<string>();
  const unitIds: string[] = [];
  const seenUnits = new Set<string>();

  for (const idx of indices) {
    const le = logicalEntries[idx];
    if (le.enabled) enabledEntryCount++;
    else disabledEntryCount++;
    if (le.ejsReferenced) ejsReferenced++;
    if (le.selected) selected++;
    if (!le.isDataOnly) allDataOnly = false;
    for (const k of le.entryKeys) {
      if (!seenKeys.has(k)) {
        seenKeys.add(k);
        entryKeys.push(k);
      }
    }
    for (const uid of le.unitIds) {
      if (!seenUnits.has(uid)) {
        seenUnits.add(uid);
        unitIds.push(uid);
      }
    }
  }

  const entryCount = indices.length;
  const unitCount = Math.max(entryCount, unitIds.length || entryKeys.length);

  return {
    key,
    label,
    source,
    total: entryCount,
    enabled: enabledEntryCount,
    disabled: disabledEntryCount,
    entryCount,
    enabledEntryCount,
    disabledEntryCount,
    unitCount,
    ...(allDataOnly ? { isDataOnly: true } : {}),
    ejsReferenced,
    selected,
    entryKeys,
    unitIds,
  };
}

interface CandidateBucket {
  normKey: string;
  label: string;
  source: GroupSource;
  indices: number[];
  bracketHits: number;
  firstIndex: number;
}

function scoreAxisBuckets(
  buckets: ReadonlyMap<string, CandidateBucket>,
  logicalEntries: readonly LogicalSplitEntry[],
): number {
  let coveredEntries = 0;
  let worldGroupCount = 0;
  let largeGroupEntries = 0;
  let bracketBonus = 0;

  for (const b of buckets.values()) {
    if (b.indices.length < 2) continue;
    if (isSystemRuleGroupLabel(b.label)) continue;
    if (b.indices.every((idx) => logicalEntries[idx].isDataOnly)) continue;
    worldGroupCount++;
    coveredEntries += b.indices.length;
    if (b.indices.length >= 4) largeGroupEntries += b.indices.length;
    bracketBonus += b.bracketHits;
  }

  if (worldGroupCount === 0 || coveredEntries === 0) return 0;
  const avgGroupSize = coveredEntries / worldGroupCount;
  const cohesionFactor = Math.min(2.2, 0.75 + Math.log2(Math.max(1, avgGroupSize)) * 0.28);
  const fragmentationPenalty = worldGroupCount > 24 ? Math.max(0.55, 1 - (worldGroupCount - 24) * 0.015) : 1;
  return (coveredEntries + largeGroupEntries * 0.35 + bracketBonus * 0.25) * cohesionFactor * fragmentationPenalty;
}

/**
 * Multi-world split dedicated title grouper (100% universal, zero third-party IP hardcoding):
 * 0. Deduplicates sliced chunks by `rawEntryKey` (`book + '\0' + uid`) BEFORE any voting/counting so
 *    1 ultra-long entry cut into 17 chunks ALWAYS counts as `entryCount = 1` (never inflates into a fake world!).
 * 1. Isolates pure structural dividers (`--/xxx开始`, `⚙️--/...`) into `__anchors__` (ignored, excluded from voting).
 * 2. Isolates system-icon prefixed (`⚙️`/`🔧`) and standalone universal rule entries (`物价标尺`/`舞台背景`/`怪物设定`...)
 *    into system rule groups (excluded from world-axis voting, never becoming primary/secondary worlds).
 * 3. Peels trailing meta-note brackets (`(旧)` / `(推荐预设)` / `(可选)` / `(省token)`...) before tag extraction.
 * 4. Evaluates BOTH Trailing World-Tag Axis (`【世界】` / `- 世界`) AND Leading Prefix Axis (`世界 -` / `【世界】`),
 *    unifying bracket & separator hits under the same normalized label, and automatically picks the winning axis.
 * 5. Never applies noisy Step-4 CJK common-prefix chopping; untagged leftovers go cleanly to `未标记 / 公共待核对`.
 */
export function groupEntriesForMultiWorldSplit(
  entries: readonly GroupableEntry[],
  opts?: { isEn?: boolean },
): MultiWorldSplitGroupSummary {
  const totalUnitCount = entries.length;
  const entryToGroup = new Map<string, string>();
  if (totalUnitCount === 0) {
    return {
      groups: [],
      meaningfulGroupCount: 0,
      totalEntries: 0,
      uniqueEntryCount: 0,
      totalUnitCount: 0,
      shouldShowBar: false,
      entryToGroup,
      detectedAxis: 'leading',
      axisScores: { trailing: 0, leading: 0 },
      anchorCount: 0,
      systemGroupCount: 0,
    };
  }

  // Deduplicate sliced chunks into unique logical worldbook entries BEFORE any axis voting or threshold check!
  const logicalEntries = deduplicateLogicalEntries(entries);
  const uniqueEntryCount = logicalEntries.length;

  const assigned = new Uint8Array(uniqueEntryCount);
  const anchorIndices: number[] = [];
  const sysIconIndices: number[] = [];
  const standaloneSysSharedIndices: number[] = [];
  const standaloneSysIgnoreIndices: number[] = [];
  const eligibleIndices: number[] = [];
  const cleanedTitles: string[] = new Array(uniqueEntryCount).fill('');

  // Step 0: Strip structural anchors, system-icon entries, and standalone rule entries before axis voting.
  for (let i = 0; i < uniqueEntryCount; i++) {
    const raw = String(logicalEntries[i].title || '').trim();
    if (isStructuralAnchorTitle(raw)) {
      anchorIndices.push(i);
      assigned[i] = 1;
      continue;
    }
    if (isSystemIconPrefixedTitle(raw)) {
      sysIconIndices.push(i);
      assigned[i] = 1;
      continue;
    }
    const clean = cleanTitleForAxis(raw);
    cleanedTitles[i] = clean;

    const hasSep = SPLIT_SEP_RE.test(clean);
    const hasTrailBr = TRAILING_BRACKET_RE.test(clean);
    const hasLeadBr = LEADING_BRACKET_RE.test(clean);
    if (!hasSep && !hasTrailBr && !hasLeadBr && isSystemRuleGroupLabel(clean)) {
      if (isIgnoreGroupLabel(clean)) standaloneSysIgnoreIndices.push(i);
      else standaloneSysSharedIndices.push(i);
      assigned[i] = 1;
      continue;
    }
    eligibleIndices.push(i);
  }

  // Step 1: Evaluate both candidate axes on deduplicated logical entries.
  const collectAxis = (extractor: (t: string) => AxisExtraction | null): Map<string, CandidateBucket> => {
    const map = new Map<string, CandidateBucket>();
    for (const idx of eligibleIndices) {
      const hit = extractor(cleanedTitles[idx]);
      if (!hit) continue;
      const existing = map.get(hit.normKey);
      if (existing) {
        existing.indices.push(idx);
        if (hit.isBracket) {
          existing.bracketHits++;
          existing.source = hit.source;
        }
      } else {
        map.set(hit.normKey, {
          normKey: hit.normKey,
          label: hit.label,
          source: hit.source,
          indices: [idx],
          bracketHits: hit.isBracket ? 1 : 0,
          firstIndex: idx,
        });
      }
    }
    return map;
  };

  const trailingMap = collectAxis(extractTrailingWorldTag);
  const leadingMap = collectAxis(extractLeadingWorldTag);
  const trailingScore = scoreAxisBuckets(trailingMap, logicalEntries);
  const leadingScore = scoreAxisBuckets(leadingMap, logicalEntries);
  const detectedAxis: 'trailing' | 'leading' = trailingScore > leadingScore ? 'trailing' : 'leading';

  const builtGroups: MultiWorldSplitGroup[] = [];
  const usedLabels = new Set<string>();

  const promoteMap = (
    axisPrefix: 'trailing' | 'leading',
    map: ReadonlyMap<string, CandidateBucket>,
    minCount: number,
    bracketsOnly = false,
  ) => {
    const list = [...map.values()].sort((a, b) => b.indices.length - a.indices.length || a.firstIndex - b.firstIndex);
    for (const b of list) {
      if (bracketsOnly && b.bracketHits === 0) continue;
      const remaining = b.indices.filter((idx) => !assigned[idx]);
      if (remaining.length < minCount) continue;
      if (usedLabels.has(b.normKey)) continue;
      for (const idx of remaining) assigned[idx] = 1;
      usedLabels.add(b.normKey);
      builtGroups.push(
        buildGroupFromLogicalIndices(logicalEntries, `${axisPrefix}:${b.normKey}`, b.label, b.source, remaining),
      );
    }
  };

  // Step 2: Apply winning primary axis (`entryCount >= 2`), then conservative secondary pass on unassigned entries only.
  if (detectedAxis === 'trailing') {
    promoteMap('trailing', trailingMap, 2, false);
    const leadingList = [...leadingMap.values()].sort((a, b) => b.indices.length - a.indices.length || a.firstIndex - b.firstIndex);
    for (const b of leadingList) {
      const remaining = b.indices.filter((idx) => !assigned[idx]);
      if (remaining.length < 2) continue;
      if (usedLabels.has(b.normKey)) continue;
      if (b.bracketHits > 0 || isSystemRuleGroupLabel(b.label)) {
        for (const idx of remaining) assigned[idx] = 1;
        usedLabels.add(b.normKey);
        builtGroups.push(buildGroupFromLogicalIndices(logicalEntries, `leading:${b.normKey}`, b.label, b.source, remaining));
      }
    }
  } else {
    promoteMap('leading', leadingMap, 2, false);
    const trailingList = [...trailingMap.values()].sort((a, b) => b.indices.length - a.indices.length || a.firstIndex - b.firstIndex);
    for (const b of trailingList) {
      const remaining = b.indices.filter((idx) => !assigned[idx]);
      const needed = b.bracketHits > 0 ? 2 : 3;
      if (remaining.length < needed) continue;
      if (usedLabels.has(b.normKey)) continue;
      for (const idx of remaining) assigned[idx] = 1;
      usedLabels.add(b.normKey);
      builtGroups.push(buildGroupFromLogicalIndices(logicalEntries, `trailing:${b.normKey}`, b.label, b.source, remaining));
    }
  }

  // Step 3: Route still-unassigned eligible entries matching system/ignore/data-only rules cleanly.
  const leftoverIndices: number[] = [];
  for (const idx of eligibleIndices) {
    if (assigned[idx]) continue;
    const raw = String(logicalEntries[idx].title || '').trim();
    const clean = cleanedTitles[idx];
    if (logicalEntries[idx].isDataOnly || isIgnoreGroupLabel(raw) || isIgnoreGroupLabel(clean)) {
      standaloneSysIgnoreIndices.push(idx);
      assigned[idx] = 1;
    } else if (isSystemRuleGroupLabel(raw) || isSystemRuleGroupLabel(clean)) {
      standaloneSysSharedIndices.push(idx);
      assigned[idx] = 1;
    } else {
      leftoverIndices.push(idx);
    }
  }

  // Step 4: Group `⚙️`/`🔧` system-icon entries cleanly.
  let systemGroupCount = builtGroups.filter((g) => isSystemRuleGroupLabel(g.label) || g.isDataOnly).length;
  if (sysIconIndices.length > 0) {
    const sysPrefixBuckets = new Map<string, { label: string; indices: number[] }>();
    const sysSingleShared: number[] = [];
    const sysSingleIgnore: number[] = [];
    for (const idx of sysIconIndices) {
      const raw = String(logicalEntries[idx].title || '').trim();
      const stripped = cleanTitleForAxis(raw);
      const lead = extractLeadingWorldTag(stripped);
      if (lead) {
        const k = lead.normKey;
        const cur = sysPrefixBuckets.get(k);
        if (cur) cur.indices.push(idx);
        else sysPrefixBuckets.set(k, { label: `⚙️ ${lead.label}`, indices: [idx] });
      } else {
        if (logicalEntries[idx].isDataOnly || isIgnoreGroupLabel(raw) || isIgnoreGroupLabel(stripped)) sysSingleIgnore.push(idx);
        else sysSingleShared.push(idx);
      }
    }
    for (const [k, b] of sysPrefixBuckets) {
      if (b.indices.length >= 2) {
        builtGroups.push(buildGroupFromLogicalIndices(logicalEntries, `sys_icon:${k}`, b.label, 'separator', b.indices));
        systemGroupCount++;
      } else {
        for (const idx of b.indices) {
          const raw = String(logicalEntries[idx].title || '').trim();
          if (logicalEntries[idx].isDataOnly || isIgnoreGroupLabel(raw)) sysSingleIgnore.push(idx);
          else sysSingleShared.push(idx);
        }
      }
    }
    for (const idx of sysSingleShared) standaloneSysSharedIndices.push(idx);
    for (const idx of sysSingleIgnore) standaloneSysIgnoreIndices.push(idx);
  }

  if (standaloneSysSharedIndices.length > 0) {
    builtGroups.push(
      buildGroupFromLogicalIndices(
        logicalEntries,
        SYSTEM_SHARED_GROUP_KEY,
        opts?.isEn ? '⚙️ System & global rules' : '⚙️ 系统与通用规则',
        'other',
        standaloneSysSharedIndices,
      ),
    );
    systemGroupCount++;
  }
  if (standaloneSysIgnoreIndices.length > 0) {
    builtGroups.push(
      buildGroupFromLogicalIndices(
        logicalEntries,
        SYSTEM_IGNORE_GROUP_KEY,
        opts?.isEn ? '⚙️ System format / static data / UI' : '⚙️ 系统格式/静态数据/辅助配置',
        'other',
        standaloneSysIgnoreIndices,
      ),
    );
    systemGroupCount++;
  }

  // Sort non-special groups strictly by true `entryCount` DESC (real narrative worlds first, system/data-only after).
  builtGroups.sort((a, b) => {
    const aSys = (isSystemRuleGroupLabel(a.label) || a.isDataOnly) ? 1 : 0;
    const bSys = (isSystemRuleGroupLabel(b.label) || b.isDataOnly) ? 1 : 0;
    if (aSys !== bSys) return aSys - bSys;
    if (b.entryCount !== a.entryCount) return b.entryCount - a.entryCount;
    if (b.enabledEntryCount !== a.enabledEntryCount) return b.enabledEntryCount - a.enabledEntryCount;
    return a.label.localeCompare(b.label, 'zh-Hans-CN');
  });

  const meaningfulGroupCount = builtGroups.filter(
    (g) =>
      g.key !== SYSTEM_SHARED_GROUP_KEY &&
      g.key !== SYSTEM_IGNORE_GROUP_KEY &&
      !isSystemRuleGroupLabel(g.label) &&
      !g.isDataOnly,
  ).length;

  // Step 5: Fold remaining untagged entries into `未标记 / 公共待核对`.
  if (leftoverIndices.length > 0) {
    builtGroups.push(
      buildGroupFromLogicalIndices(
        logicalEntries,
        OTHER_GROUP_KEY,
        opts?.isEn ? 'Untagged / review' : '未标记 / 公共待核对',
        'other',
        leftoverIndices,
      ),
    );
  }

  // Step 6: Append pure structural anchor group (rendered as read-only footer note in UI, always `ignore`).
  if (anchorIndices.length > 0) {
    builtGroups.push(
      buildGroupFromLogicalIndices(
        logicalEntries,
        ANCHOR_GROUP_KEY,
        opts?.isEn ? 'Structural dividers / anchors' : '结构分隔/起止标记',
        'other',
        anchorIndices,
      ),
    );
  }

  for (const g of builtGroups) {
    for (const k of g.entryKeys) entryToGroup.set(k, g.key);
  }

  const totalNonOther = builtGroups.filter((g) => g.key !== OTHER_GROUP_KEY && g.key !== ANCHOR_GROUP_KEY).length;

  return {
    groups: builtGroups,
    meaningfulGroupCount: Math.max(meaningfulGroupCount, totalNonOther >= 2 ? meaningfulGroupCount : 0),
    totalEntries: uniqueEntryCount,
    uniqueEntryCount,
    totalUnitCount,
    shouldShowBar: builtGroups.length >= 2 && (meaningfulGroupCount >= 2 || totalNonOther >= 2),
    entryToGroup,
    detectedAxis,
    axisScores: {
      trailing: Math.round(trailingScore * 100) / 100,
      leading: Math.round(leadingScore * 100) / 100,
    },
    anchorCount: anchorIndices.length,
    systemGroupCount,
  };
}

/**
 * Summarize entries from `scan.dropped` / `scan.held` that were safely held (unrecognized dynamic EJS)
 * or skipped (mechanism/unsafe/format) and therefore did not enter split groups, grouped by world tag
 * using the detected axis so users never mistake script-isolation for a scan bug.
 */
export function summarizeSkippedSplitEntries(
  scan: Pick<Scan, 'held' | 'dropped' | 'skipped' | 'mechanisms' | 'unsafe' | 'format' | 'heldAll'> | undefined,
  detectedAxis: 'trailing' | 'leading' = 'trailing',
): SkippedSplitSummary {
  const empty: SkippedSplitSummary = {
    totalSkippedEntries: 0,
    heldEntryCount: 0,
    mechanismSkippedCount: 0,
    droppedAnchorCount: 0,
    byWorld: [],
    noticeText: '',
  };
  if (!scan) return empty;

  const seenKeys = new Map<string, { title: string; kind: 'held' | 'mechanism' | 'other' }>();
  const seenDroppedAnchors = new Set<string>();
  const dropped = scan.dropped || [];

  for (const d of dropped) {
    if (!d) continue;
    if (d.code === 'disabled' || d.code === 'duplicate') continue;
    const title = String(d.title || '').trim();
    const ek = `${d.book || ''}\0${d.uid || title}`;
    if (isStructuralAnchorTitle(title)) {
      seenDroppedAnchors.add(ek);
      continue;
    }
    // Only report held_all / mechanism / unsafe / format (not empty)
    if (d.code !== 'held_all' && d.code !== 'mechanism' && d.code !== 'unsafe' && d.code !== 'format') continue;
    const kind = d.code === 'held_all' ? 'held' : d.code === 'mechanism' ? 'mechanism' : 'other';
    if (!seenKeys.has(ek)) {
      seenKeys.set(ek, { title, kind });
    }
  }

  // Fallback when caller supplied `scan.held` without `scan.dropped`
  if (seenKeys.size === 0 && scan.held?.length) {
    for (const h of scan.held) {
      const rawLabel = String(h.label || '').trim();
      if (!rawLabel) continue;
      const parts = rawLabel.split(' · ');
      const title = parts.length > 1 ? parts.slice(1).join(' · ').trim() : rawLabel;
      if (isStructuralAnchorTitle(title)) {
        seenDroppedAnchors.add(rawLabel);
        continue;
      }
      if (!seenKeys.has(rawLabel)) {
        seenKeys.set(rawLabel, { title, kind: 'held' });
      }
    }
  }

  const droppedAnchorCount = seenDroppedAnchors.size;
  const totalSkippedEntries = seenKeys.size;
  if (totalSkippedEntries === 0) {
    return {
      ...empty,
      droppedAnchorCount,
    };
  }

  let heldEntryCount = 0;
  let mechanismSkippedCount = 0;
  const worldCounts = new Map<string, { label: string; count: number }>();

  for (const rec of seenKeys.values()) {
    if (rec.kind === 'held') heldEntryCount++;
    else if (rec.kind === 'mechanism') mechanismSkippedCount++;

    if (!rec.title || isSystemIconPrefixedTitle(rec.title)) continue;
    const clean = cleanTitleForAxis(rec.title);
    const hit = detectedAxis === 'trailing'
      ? (extractTrailingWorldTag(clean) ?? extractLeadingWorldTag(clean))
      : (extractLeadingWorldTag(clean) ?? extractTrailingWorldTag(clean));
    if (!hit || isSystemRuleGroupLabel(hit.label)) continue;
    const prev = worldCounts.get(hit.normKey);
    if (prev) prev.count++;
    else worldCounts.set(hit.normKey, { label: hit.label, count: 1 });
  }

  const byWorld = [...worldCounts.values()].sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label, 'zh-Hans-CN'),
  );
  const topParts = byWorld.slice(0, 4).map((w) => `${w.label} ${w.count} 条`).join('、');
  const worldDetail = topParts ? `（如：${topParts}）` : '';
  const noticeText = `注：原书另有 ${totalSkippedEntries} 条含动态脚本或被安全跳过的条目未进入拆轨${worldDetail}，避免误以为漏扫；可在「世界书解析」原书详情与本机核对中查看。`;

  return {
    totalSkippedEntries,
    heldEntryCount,
    mechanismSkippedCount,
    droppedAnchorCount,
    byWorld,
    noticeText,
  };
}

/**
 * Compute a stable hash identifying the source book set and unit fingerprint so repeated splits
 * of the same worldbook cleanly update existing split mother packs instead of creating duplicates.
 */
export function computeSplitBookHash(bookTitle: string, unitOrEntryKeys: readonly string[]): string {
  const sorted = [...new Set(unitOrEntryKeys.map((k) => String(k || '').trim()).filter(Boolean))].sort();
  return sha256(JSON.stringify({ book: String(bookTitle || '').trim(), keys: sorted })).slice(0, 24);
}

/** Deterministic key per (sourceBookHash, target group keys) for idempotent mother-pack upsert. */
export function computeWorldSplitKey(sourceBookHash: string, groupKeys: readonly string[]): string {
  const sorted = [...new Set(groupKeys.map((k) => String(k || '').trim()).filter(Boolean))].sort();
  return 'split_' + sha256(JSON.stringify([String(sourceBookHash || '').trim(), sorted])).slice(0, 24);
}

/** Sanitize a split world title so it is clean, bounded, and never misclassified as a merged multi-world pack. */
export function sanitizeSplitWorldTitle(raw: string, fallback: string): string {
  let s = String(raw || '')
    .replace(/\s*×\s*/g, ' · ')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (!s) s = String(fallback || '拆分世界').replace(/\s*×\s*/g, ' · ').trim() || '拆分世界';
  if (s.length > 80) s = s.slice(0, 79).trim() + '…';
  return s;
}

function makeCleanSplitPackId(sourceBookHash: string, groupKeys: readonly string[], title: string): string {
  const digest = sha256(JSON.stringify([sourceBookHash, [...groupKeys].sort(), title])).slice(0, 20);
  // Matches ^[a-z][a-z0-9_.-]*$ and intentionally never contains `_conv_` / `__conv_`.
  return `world_split_${digest}`;
}

function buildBucketWorldTitle(
  groups: readonly WorldbookTitleGroup[],
  bookTitle: string,
  role: 'primary' | 'secondary',
  hostGroup?: WorldbookTitleGroup,
): string {
  if (hostGroup) {
    return sanitizeSplitWorldTitle(hostGroup.label, bookTitle);
  }
  if (groups.length === 1) {
    return sanitizeSplitWorldTitle(groups[0].label, bookTitle);
  }
  if (groups.length === 2) {
    return sanitizeSplitWorldTitle(`${groups[0].label} · ${groups[1].label}`, bookTitle);
  }
  if (groups.length > 2) {
    return sanitizeSplitWorldTitle(`${groups[0].label} 等 ${groups.length} 组`, bookTitle);
  }
  return sanitizeSplitWorldTitle(bookTitle, role === 'primary' ? '主世界' : '副世界');
}

function ensureUniqueWorldTitles(items: { title: string }[]): void {
  const seen = new Map<string, number>();
  for (const item of items) {
    const base = item.title;
    const key = base.toLowerCase();
    const count = seen.get(key) ?? 0;
    if (count > 0) {
      item.title = sanitizeSplitWorldTitle(`${base}（${count + 1}）`, base);
    }
    seen.set(key, count + 1);
  }
}

/**
 * Detect whether a scanned worldbook likely contains multiple sub-world branches hidden behind
 * disabled entries (e.g. a multi-world card where only 1 world is enabled and others are toggled off).
 * Runs at 0 cost directly on `scan.rawEntries` using the dual-axis multi-world grouper without mutating anything.
 */
export function detectDisabledMultiWorldHint(
  scan: Pick<Scan, 'disabled' | 'rawEntries' | 'total'> | undefined,
  includeDisabled: boolean,
): DisabledMultiWorldHint {
  const empty: DisabledMultiWorldHint = {
    shouldSuggest: false,
    disabledCount: 0,
    totalRawEntries: 0,
    disabledGroupCount: 0,
    totalMeaningfulGroups: 0,
    message: '',
  };
  if (!scan || includeDisabled || !scan.disabled || !scan.rawEntries?.length) {
    return empty;
  }

  const rawGroupable: GroupableEntry[] = scan.rawEntries.map((r) => ({
    key: entryCompositeKey(r.book, r.uid),
    title: r.title || r.book || '',
    enabled: Boolean(r.enabled),
  }));
  const rawSummary = groupEntriesForMultiWorldSplit(rawGroupable);
  const meaningful = rawSummary.groups.filter(
    (g) =>
      g.key !== OTHER_GROUP_KEY &&
      g.key !== ANCHOR_GROUP_KEY &&
      g.key !== SYSTEM_SHARED_GROUP_KEY &&
      g.key !== SYSTEM_IGNORE_GROUP_KEY &&
      !isSystemRuleGroupLabel(g.label),
  );
  const groupsWithDisabled = meaningful.filter((g) => g.disabled > 0);
  const pureDisabledWorldGroups = meaningful.filter((g) => g.disabled >= 2 && g.enabled === 0);
  const disabledRatio = rawGroupable.length > 0 ? scan.disabled / rawGroupable.length : 0;

  const shouldSuggest =
    meaningful.length >= 2 &&
    (pureDisabledWorldGroups.length >= 1 ||
      (scan.disabled >= 4 && disabledRatio >= 0.2 && groupsWithDisabled.length >= 2));

  if (!shouldSuggest) {
    return {
      shouldSuggest: false,
      disabledCount: scan.disabled,
      totalRawEntries: rawGroupable.length,
      disabledGroupCount: groupsWithDisabled.length,
      totalMeaningfulGroups: meaningful.length,
      message: '',
    };
  }

  return {
    shouldSuggest: true,
    disabledCount: scan.disabled,
    totalRawEntries: rawGroupable.length,
    disabledGroupCount: groupsWithDisabled.length,
    totalMeaningfulGroups: meaningful.length,
    message: `检测到这本书可能包含多个子世界观（含 ${scan.disabled} 条已停用分支，涉及 ${Math.max(groupsWithDisabled.length, meaningful.length)} 个世界分组），可点此勾选「临时包含已停用条目」并按分组拆轨`,
  };
}

function groupEntryCount(g: WorldbookTitleGroup): number {
  const mg = g as Partial<MultiWorldSplitGroup>;
  return typeof mg.entryCount === 'number' ? mg.entryCount : g.total;
}

function groupEnabledEntryCount(g: WorldbookTitleGroup): number {
  const mg = g as Partial<MultiWorldSplitGroup>;
  return typeof mg.enabledEntryCount === 'number' ? mg.enabledEntryCount : g.enabled;
}

function groupDisabledEntryCount(g: WorldbookTitleGroup): number {
  const mg = g as Partial<MultiWorldSplitGroup>;
  return typeof mg.disabledEntryCount === 'number' ? mg.disabledEntryCount : g.disabled;
}

function groupUnitCount(g: WorldbookTitleGroup): number {
  const mg = g as Partial<MultiWorldSplitGroup>;
  if (typeof mg.unitCount === 'number') return mg.unitCount;
  return Math.max(g.total, g.unitIds.length || g.entryKeys.length);
}

function isDataOnlyGroup(g: WorldbookTitleGroup): boolean {
  return Boolean((g as Partial<MultiWorldSplitGroup>).isDataOnly);
}

/**
 * Pure 0-cost local smart role assignment (strictly uses true unique `entryCount`, NEVER chunk count!):
 * - Structural anchors (`__anchors__`), ignore-leaning rules, and data-only dumps -> `ignore`
 * - `⚙️`/`🔧` & universal system rules (`物价标尺`/`舞台背景`/`怪物设定`...) -> `shared` (NEVER primary/secondary!)
 * - Untagged leftovers (`__other__`) -> `shared` if enabled > 0 else `ignore`
 * - Isolated 1-entry groups (`entryCount < 2`) NEVER auto-promote into standalone `secondary` worlds!
 * - Primary world: largest active world (`enabledEntryCount > 0 && entryCount >= 4`); fallback `entryCount + (enabled>0?10:0)`
 * - Secondary worlds: remaining `entryCount >= 2` world candidates ranked by `entryCount >= 4` first, then `entryCount DESC`,
 *   capped at `MAX_CONVERGENCE_WORLDS - 1` (7 secondary + 1 primary = 8 max tracks).
 */
export function suggestDefaultGroupRoles(
  summary: WorldbookGroupSummary,
  opts?: { maxSecondary?: number },
): Record<string, SplitGroupRole> {
  const maxSecondary = Math.max(0, Math.min(MAX_SPLIT_SECONDARY_WORLDS, opts?.maxSecondary ?? MAX_SPLIT_SECONDARY_WORLDS));
  const roles: Record<string, SplitGroupRole> = {};
  const candidates: WorldbookTitleGroup[] = [];

  for (const g of summary.groups) {
    if (g.key === ANCHOR_GROUP_KEY || g.key === SYSTEM_IGNORE_GROUP_KEY) {
      roles[g.key] = 'ignore';
      continue;
    }
    if (g.key === SYSTEM_SHARED_GROUP_KEY) {
      roles[g.key] = 'shared';
      continue;
    }
    if (g.key === OTHER_GROUP_KEY) {
      roles[g.key] = groupEnabledEntryCount(g) > 0 ? 'shared' : 'ignore';
      continue;
    }
    if (isDataOnlyGroup(g) || isIgnoreGroupLabel(g.label)) {
      roles[g.key] = 'ignore';
      continue;
    }
    if (isSystemRuleGroupLabel(g.label)) {
      roles[g.key] = 'shared';
      continue;
    }
    if (groupEntryCount(g) < 2) {
      roles[g.key] = 'ignore';
      continue;
    }
    candidates.push(g);
  }

  if (candidates.length > 0) {
    const activeSubstantial = candidates.filter((g) => groupEnabledEntryCount(g) > 0 && groupEntryCount(g) >= 4);
    let primary: WorldbookTitleGroup;
    if (activeSubstantial.length > 0) {
      activeSubstantial.sort(
        (a, b) =>
          groupEntryCount(b) - groupEntryCount(a) ||
          groupEnabledEntryCount(b) - groupEnabledEntryCount(a) ||
          a.label.localeCompare(b.label, 'zh-Hans-CN'),
      );
      primary = activeSubstantial[0];
    } else {
      const scored = [...candidates].sort((a, b) => {
        const aScore = groupEntryCount(a) + (groupEnabledEntryCount(a) > 0 ? 10 : 0);
        const bScore = groupEntryCount(b) + (groupEnabledEntryCount(b) > 0 ? 10 : 0);
        if (bScore !== aScore) return bScore - aScore;
        if (groupEntryCount(b) !== groupEntryCount(a)) return groupEntryCount(b) - groupEntryCount(a);
        if (groupEnabledEntryCount(b) !== groupEnabledEntryCount(a)) return groupEnabledEntryCount(b) - groupEnabledEntryCount(a);
        return a.label.localeCompare(b.label, 'zh-Hans-CN');
      });
      primary = scored[0];
    }

    roles[primary.key] = 'primary';

    const rest = candidates
      .filter((g) => g.key !== primary.key)
      .sort((a, b) => {
        const aMajor = groupEntryCount(a) >= 4 ? 1 : 0;
        const bMajor = groupEntryCount(b) >= 4 ? 1 : 0;
        if (bMajor !== aMajor) return bMajor - aMajor;
        if (groupEntryCount(b) !== groupEntryCount(a)) return groupEntryCount(b) - groupEntryCount(a);
        const aEn = groupEnabledEntryCount(a) > 0 ? 1 : 0;
        const bEn = groupEnabledEntryCount(b) > 0 ? 1 : 0;
        if (bEn !== aEn) return bEn - aEn;
        if (groupEnabledEntryCount(b) !== groupEnabledEntryCount(a)) return groupEnabledEntryCount(b) - groupEnabledEntryCount(a);
        return a.label.localeCompare(b.label, 'zh-Hans-CN');
      });

    let secCount = 0;
    for (const g of rest) {
      if (secCount < maxSecondary) {
        roles[g.key] = 'secondary';
        secCount++;
      } else {
        roles[g.key] = 'ignore';
      }
    }
  } else if (summary.groups.length > 0) {
    const nonAnchor = summary.groups.filter((g) => g.key !== ANCHOR_GROUP_KEY);
    const pool = nonAnchor.length ? nonAnchor : summary.groups;
    const largest = [...pool].sort((a, b) => groupEntryCount(b) - groupEntryCount(a) || a.label.localeCompare(b.label, 'zh-Hans-CN'))[0];
    roles[largest.key] = 'primary';
  }

  return roles;
}

/**
 * Detect non-system group pairs where a short label (len >= 2) is a pure prefix of a longer label
 * (e.g. `界域甲` ↔ `界域甲之传`), returning recommended merge pairs without mutating anything silently.
 */
export function detectShortFullNamePairs(
  summary: WorldbookGroupSummary,
  roles?: Readonly<Record<string, SplitGroupRole>>,
  mergeInto?: Readonly<SplitMergeMap>,
): ShortFullNamePair[] {
  const eligible = summary.groups.filter(
    (g) =>
      g.key !== OTHER_GROUP_KEY &&
      g.key !== ANCHOR_GROUP_KEY &&
      g.key !== SYSTEM_SHARED_GROUP_KEY &&
      g.key !== SYSTEM_IGNORE_GROUP_KEY &&
      !isDataOnlyGroup(g) &&
      !isSystemRuleGroupLabel(g.label) &&
      charLength(g.label.trim()) >= 2,
  );
  if (eligible.length < 2) return [];

  const normOf = (g: WorldbookTitleGroup) => normalizeKeyPart(g.label);
  const pairs: ShortFullNamePair[] = [];

  for (const full of eligible) {
    const fullNorm = normOf(full);
    const fullLen = charLength(fullNorm);
    let bestShort: WorldbookTitleGroup | null = null;
    let bestShortLen = 0;

    for (const short of eligible) {
      if (short.key === full.key) continue;
      const shortNorm = normOf(short);
      const shortLen = charLength(shortNorm);
      if (shortLen < 2 || shortLen >= fullLen) continue;
      if (!fullNorm.startsWith(shortNorm)) continue;

      // For Latin words, avoid false prefix match inside a single English word (e.g., `Arc` vs `Archipelago`).
      const lastChar = shortNorm.slice(-1);
      const nextChar = fullNorm.slice(shortNorm.length, shortNorm.length + 1);
      if (/^[a-z0-9]$/i.test(lastChar) && /^[a-z0-9]$/i.test(nextChar)) continue;

      if (shortLen > bestShortLen) {
        bestShort = short;
        bestShortLen = shortLen;
      }
    }

    if (!bestShort) continue;
    // Skip if already merged together in either direction
    if (mergeInto && (mergeInto[full.key] === bestShort.key || mergeInto[bestShort.key] === full.key)) {
      continue;
    }

    const shortRole = roles?.[bestShort.key];
    const fullRole = roles?.[full.key];
    let host = bestShort;
    let child = full;
    if (fullRole === 'primary' && shortRole !== 'primary') {
      host = full;
      child = bestShort;
    } else if (shortRole !== 'primary' && groupEntryCount(full) > groupEntryCount(bestShort)) {
      host = full;
      child = bestShort;
    }

    pairs.push({
      shortGroup: bestShort,
      fullGroup: full,
      recommendedHostKey: host.key,
      recommendedChildKey: child.key,
      reason: `「${bestShort.label}」是「${full.label}」的前缀简称`,
    });
  }

  return pairs;
}

/** Resolve active valid `mergeInto` links (only into an existing `primary` or `secondary` host; prevents cycles). */
export function resolveValidMergeMap(
  summary: WorldbookGroupSummary,
  roles: Readonly<Record<string, SplitGroupRole>>,
  mergeInto?: Readonly<SplitMergeMap>,
): Map<string, string> {
  const out = new Map<string, string>();
  if (!mergeInto) return out;
  const knownKeys = new Set(summary.groups.map((g) => g.key));
  for (const [childKey, rawTarget] of Object.entries(mergeInto)) {
    const targetKey = String(rawTarget || '').trim();
    if (!childKey || !targetKey || childKey === targetKey) continue;
    if (!knownKeys.has(childKey) || !knownKeys.has(targetKey)) continue;
    const targetRole = roles[targetKey];
    if (targetRole !== 'primary' && targetRole !== 'secondary') continue;
    // Do not allow merging into a group that is itself merged into another host (keep flat 1-hop)
    const targetRedirect = String(mergeInto[targetKey] || '').trim();
    if (targetRedirect && targetRedirect !== targetKey && knownKeys.has(targetRedirect)) {
      const grandRole = roles[targetRedirect];
      if (grandRole === 'primary' || grandRole === 'secondary') continue;
    }
    out.set(childKey, targetKey);
  }
  return out;
}

/** Sort groups for the wizard list: primary -> secondary (total DESC) -> merged children -> shared (total DESC) -> ignore (total DESC). */
export function sortGroupsForWizardDisplay(
  groups: readonly WorldbookTitleGroup[],
  roles: Readonly<Record<string, SplitGroupRole>>,
  mergeInto?: Readonly<SplitMergeMap>,
): WorldbookTitleGroup[] {
  const rankOf = (g: WorldbookTitleGroup): number => {
    if (mergeInto?.[g.key]) {
      const hostRole = roles[mergeInto[g.key]];
      if (hostRole === 'primary') return 0;
      if (hostRole === 'secondary') return 1;
    }
    const r = roles[g.key] ?? 'ignore';
    if (r === 'primary') return 0;
    if (r === 'secondary') return 1;
    if (r === 'shared') return 2;
    return 3;
  };
  return [...groups].sort((a, b) => {
    const ra = rankOf(a);
    const rb = rankOf(b);
    if (ra !== rb) return ra - rb;
    // Keep anchor group at the very bottom of ignore
    const aAnc = a.key === ANCHOR_GROUP_KEY ? 1 : 0;
    const bAnc = b.key === ANCHOR_GROUP_KEY ? 1 : 0;
    if (aAnc !== bAnc) return aAnc - bAnc;
    // Within primary/secondary, keep host above its merged children
    const aMerged = mergeInto?.[a.key] ? 1 : 0;
    const bMerged = mergeInto?.[b.key] ? 1 : 0;
    if (aMerged !== bMerged) return aMerged - bMerged;
    if (groupEntryCount(b) !== groupEntryCount(a)) return groupEntryCount(b) - groupEntryCount(a);
    if (groupEnabledEntryCount(b) !== groupEnabledEntryCount(a)) return groupEnabledEntryCount(b) - groupEnabledEntryCount(a);
    return a.label.localeCompare(b.label, 'zh-Hans-CN');
  });
}

/** Validate current group role + merge assignment against hard constraints (primary >= 1, total tracks <= MAX_CONVERGENCE_WORLDS). */
export function validateSplitPlan(
  summary: WorldbookGroupSummary,
  roles: Readonly<Record<string, SplitGroupRole>>,
  mergeInto?: Readonly<SplitMergeMap>,
): SplitPlanValidation {
  const validMerges = resolveValidMergeMap(summary, roles, mergeInto);
  const primaryGroups: WorldbookTitleGroup[] = [];
  const secondaryGroups: WorldbookTitleGroup[] = [];
  const mergedByHost = new Map<string, WorldbookTitleGroup[]>();
  const sharedGroups: WorldbookTitleGroup[] = [];
  const ignoredGroups: WorldbookTitleGroup[] = [];

  for (const g of summary.groups) {
    const targetHostKey = validMerges.get(g.key);
    if (targetHostKey) {
      const hostRole = roles[targetHostKey];
      if (hostRole === 'primary') {
        primaryGroups.push(g);
      } else {
        const list = mergedByHost.get(targetHostKey);
        if (list) list.push(g);
        else mergedByHost.set(targetHostKey, [g]);
      }
      continue;
    }
    const role: SplitGroupRole = roles[g.key] ?? 'ignore';
    if (role === 'primary') primaryGroups.push(g);
    else if (role === 'secondary') secondaryGroups.push(g);
    else if (role === 'shared') sharedGroups.push(g);
    else ignoredGroups.push(g);
  }

  const mergedGroupCount = validMerges.size;
  const primaryTrackCount = primaryGroups.length > 0 ? 1 : 0;
  const totalTracks = primaryTrackCount + secondaryGroups.length;
  const errors: string[] = [];
  const warnings: string[] = [];

  if (primaryGroups.length === 0) {
    errors.push('请至少将 1 个分组指定为「主世界」（可将多个分组共同归入主世界）。');
  }
  if (secondaryGroups.length > MAX_SPLIT_SECONDARY_WORLDS) {
    errors.push(
      `独立副世界数量超出上限：当前已选 ${secondaryGroups.length} 个（加上主世界共 ${totalTracks} 根轨道），超过了系统上限 ${MAX_CONVERGENCE_WORLDS} 界（最多 1 个主世界 + ${MAX_SPLIT_SECONDARY_WORLDS} 个独立副世界）。请将多余分组改为「主世界」「并入已有世界」「共享规则」或「忽略」。`,
    );
  }
  if (primaryGroups.length > 0 && secondaryGroups.length === 0) {
    warnings.push('当前未指定独立副世界，拆出后仅生成 1 份主世界母包；如需多世界对轨，请至少再将 1 个分组设为「独立副世界」。');
  }

  const nonAnchorIgnoredCount = ignoredGroups.filter((g) => g.key !== ANCHOR_GROUP_KEY).length;
  const mergeText = mergedGroupCount > 0 ? ` · 已并入 ${mergedGroupCount} 组` : '';
  const summaryText = `已分配：主世界 ${primaryTrackCount} 个${primaryGroups.length > 1 ? `（含 ${primaryGroups.length} 组）` : ''} · 副世界 ${secondaryGroups.length} 个${mergeText} · 共享 ${sharedGroups.length} 组 · 忽略 ${nonAnchorIgnoredCount} 组（共 ${totalTracks} / ${MAX_CONVERGENCE_WORLDS} 根轨道）`;

  return {
    valid: errors.length === 0,
    primaryGroups,
    secondaryGroups,
    mergedByHost,
    mergedGroupCount,
    sharedGroups,
    ignoredGroups,
    totalTracks,
    maxTracks: MAX_CONVERGENCE_WORLDS,
    errors,
    warnings,
    summaryText,
  };
}

/**
 * Mode B helper: compute the exact group-key Set and unit-hash Set to apply in `#ce-atlas`
 * for parsing/reviewing one specific sub-world (`'primary'` or a secondary host group's `key`),
 * automatically including any groups merged into it AND all `shared` groups, while excluding `ignore` + other worlds.
 */
export function buildReadingScopeForBucket(
  summary: WorldbookGroupSummary,
  roles: Readonly<Record<string, SplitGroupRole>>,
  targetBucket: 'primary' | string,
  mergeInto?: Readonly<SplitMergeMap>,
): { keys: Set<string>; unitHashes: Set<string>; label: string } {
  const validMerges = resolveValidMergeMap(summary, roles, mergeInto);
  const keys = new Set<string>();
  const unitHashes = new Set<string>();
  const targetLabels: string[] = [];

  const addGroup = (g: WorldbookTitleGroup, recordLabel: boolean) => {
    keys.add(g.key);
    const ids = g.unitIds.length ? g.unitIds : g.entryKeys;
    for (const h of ids) unitHashes.add(h);
    if (recordLabel) targetLabels.push(g.label);
  };

  for (const g of summary.groups) {
    const mergedHost = validMerges.get(g.key);
    if (mergedHost) {
      const hostRole = roles[mergedHost];
      if (targetBucket === 'primary' && hostRole === 'primary') {
        addGroup(g, false);
      } else if (targetBucket !== 'primary' && mergedHost === targetBucket) {
        addGroup(g, false);
      }
      continue;
    }

    const role = roles[g.key] ?? 'ignore';
    if (role === 'shared') {
      addGroup(g, false);
      continue;
    }
    if (targetBucket === 'primary' && role === 'primary') {
      addGroup(g, true);
    } else if (targetBucket !== 'primary' && g.key === targetBucket) {
      addGroup(g, true);
    }
  }

  const label = targetLabels.length
    ? targetLabels.join(' · ')
    : targetBucket === 'primary'
      ? '主世界'
      : targetBucket;
  return { keys, unitHashes, label };
}

function isApprovedCacheBlock(cache: Cache, hash: string): boolean {
  const b = cache[hash];
  return Boolean(b && b.reviewed && b.approved && !b.omitted && b.items.some((it) => !it.exclude));
}

function stripSharedHistoryItems(cache: Cache, sharedUnits: readonly Unit[]): { keptUnits: Unit[]; patchedCache: Cache } {
  const patchedCache: Cache = { ...cache };
  const keptUnits: Unit[] = [];
  for (const u of sharedUnits) {
    const b = cache[u.hash];
    if (!b || !b.reviewed || !b.approved || b.omitted) continue;
    // Strip timed plot/history events from shared groups so shared lore/rules never spam duplicate events across worlds.
    const nonHistoryItems: Item[] = b.items.filter((it) => !it.exclude && it.kind !== 'history');
    if (!nonHistoryItems.length) continue;
    patchedCache[u.hash] = {
      ...b,
      items: nonHistoryItems,
    };
    keptUnits.push(u);
  }
  return { keptUnits, patchedCache };
}

function deriveOwnOrigin(ownUnits: readonly Unit[], cache: Cache, fallbackOrigin?: number): number | undefined {
  const outline = readOutline([...ownUnits]);
  const days = [...outline.values()].flat().filter((m) => m.axis === 'date' && m.lo === m.hi);
  const ownDate = days.reduce<number | undefined>((acc, m) => (acc === undefined || m.lo < acc ? m.lo : acc), undefined);
  if (ownDate !== undefined) return ownDate;
  // For pure-sandbox worlds (0 history items), keep relative_day so coverage renders cleanly as pure sandbox.
  const hasHistory = ownUnits.some((u) => {
    const b = cache[u.hash];
    return Boolean(b?.approved && !b.omitted && b.items.some((it) => !it.exclude && it.kind === 'history' && !it.condition));
  });
  return hasHistory ? fallbackOrigin : undefined;
}

function buildArtifactFromDraft(params: {
  draft: Draft;
  role: 'primary' | 'secondary';
  bucketKey: string;
  groupKeys: string[];
  groupLabels: string[];
  worldTitle: string;
  sourceBookTitle: string;
  sourceBookHash: string;
}): SplitWorldPackArtifact {
  const { draft, role, bucketKey, groupKeys, groupLabels, worldTitle, sourceBookTitle, sourceBookHash } = params;
  draft.world.title = worldTitle;
  draft.world.pack_id = makeCleanSplitPackId(sourceBookHash, groupKeys, worldTitle);

  const packText = encodeWorld(draft);
  const validated = validatePackText(packText);
  if (!validated.ok || !validated.loaded) {
    const detail = validated.errors.slice(0, 3).map((e) => `${e.path} ${e.message}`).join(' / ');
    throw new Error(`世界「${worldTitle}」拆轨校验失败：${detail}`);
  }
  const loaded = validated.loaded;
  const pack = loaded.pack;
  const multi = detectMergedMultiWorldPack(pack, packText);
  if (multi.isMergedMultiWorld) {
    throw new Error(`世界「${worldTitle}」被误识别为已合成多世界包，已阻断保存。`);
  }

  let evStart: number | null = null;
  let evEnd: number | null = null;
  for (const te of loaded.timeIndex) {
    if (!Number.isFinite(te.lo)) continue;
    if (evStart === null || te.lo < evStart) evStart = te.lo;
    const hi = Number.isFinite(te.hi) ? te.hi : te.lo;
    if (evEnd === null || hi > evEnd) evEnd = hi;
  }
  const isPureSandbox = pack.events.length === 0;
  const coverageLabel = isPureSandbox
    ? '无预设时间线（纯沙盒）'
    : formatHumanCoverageLabel({
        start: loaded.coverage.start,
        end: loaded.coverage.end,
        originLabel: pack.calendar?.origin_label,
        eventCount: pack.events.length,
        eventStart: evStart,
        eventEnd: evEnd,
      });

  return {
    role,
    bucketKey,
    groupKeys: [...groupKeys],
    groupLabels: [...groupLabels],
    title: worldTitle,
    packText,
    pack,
    loaded,
    entityCount: pack.entities.length,
    eventCount: pack.events.length,
    hintCount: pack.sandbox?.hints.length ?? 0,
    sourceCount: pack.sources.length,
    isPureSandbox,
    coverageLabel,
    splitKey: computeWorldSplitKey(sourceBookHash, groupKeys),
    splitSourceBook: sanitizeSplitWorldTitle(sourceBookTitle, '世界书'),
  };
}

/**
 * Mode A1: Deterministically split reviewed/approved Atlas `cache` + `scan.units` by group roles
 * (and optional `mergeInto` consolidations) into independent validated single-world `CanonPack` artifacts (0 LLM calls).
 */
export function splitAtlasCacheByGroups(opts: SplitAtlasCacheOptions): SplitExecutionBundle {
  const sourceBookTitle = String(opts.bookTitle || '未命名世界书').trim() || '未命名世界书';
  const sourceBookHash = opts.sourceBookHash?.trim() || computeSplitBookHash(sourceBookTitle, opts.units.map((u) => u.hash));
  const plan = validateSplitPlan(opts.groupSummary, opts.roles, opts.mergeInto);

  if (!plan.valid) {
    return {
      ok: false,
      sourceBookTitle,
      sourceBookHash,
      worlds: [],
      skipped: [],
      warnings: [...plan.warnings],
      errors: [...plan.errors],
    };
  }

  const unitByHash = new Map<string, Unit>();
  for (const u of opts.units) unitByHash.set(u.hash, u);

  const unitsInGroups = (groups: readonly WorldbookTitleGroup[]): Unit[] => {
    const seen = new Set<string>();
    const out: Unit[] = [];
    for (const g of groups) {
      const ids = g.unitIds.length ? g.unitIds : g.entryKeys;
      for (const h of ids) {
        if (seen.has(h)) continue;
        const u = unitByHash.get(h);
        if (u && isApprovedCacheBlock(opts.cache, u.hash)) {
          seen.add(h);
          out.push(u);
        }
      }
    }
    return out;
  };

  const sharedApprovedUnits = unitsInGroups(plan.sharedGroups);
  const { keptUnits: sharedSafeUnits, patchedCache: sharedPatchedCache } = stripSharedHistoryItems(
    opts.cache,
    sharedApprovedUnits,
  );

  interface BucketSpec {
    role: 'primary' | 'secondary';
    bucketKey: string;
    groups: WorldbookTitleGroup[];
    title: string;
  }
  const primaryDirectGroups = plan.primaryGroups.filter((g) => !opts.mergeInto?.[g.key]);
  const primaryHost = primaryDirectGroups.length === 1 ? primaryDirectGroups[0] : undefined;
  const buckets: BucketSpec[] = [
    {
      role: 'primary',
      bucketKey: 'primary',
      groups: plan.primaryGroups,
      title: buildBucketWorldTitle(plan.primaryGroups, sourceBookTitle, 'primary', primaryHost),
    },
    ...plan.secondaryGroups.map((g) => {
      const mergedChildren = plan.mergedByHost.get(g.key) || [];
      return {
        role: 'secondary' as const,
        bucketKey: g.key,
        groups: [g, ...mergedChildren],
        title: buildBucketWorldTitle([g, ...mergedChildren], sourceBookTitle, 'secondary', g),
      };
    }),
  ];
  ensureUniqueWorldTitles(buckets);

  const worlds: SplitWorldPackArtifact[] = [];
  const skipped: SplitSkippedWorld[] = [];
  const warnings = [...plan.warnings];
  const errors: string[] = [];

  for (const bucket of buckets) {
    const ownUnits = unitsInGroups(bucket.groups);
    const groupKeys = bucket.groups.map((g) => g.key);
    const groupLabels = bucket.groups.map((g) => g.label);
    if (!ownUnits.length) {
      skipped.push({
        role: bucket.role,
        label: bucket.title,
        groupKeys,
        reason: '该分组尚无已审核确认的解析片段；可先点击「仅精读此界」解析确认后再拆轨。',
      });
      continue;
    }

    const ownHashes = new Set(ownUnits.map((u) => u.hash));
    const bucketUnits: Unit[] = [...ownUnits];
    for (const su of sharedSafeUnits) {
      if (!ownHashes.has(su.hash)) bucketUnits.push(su);
    }

    const bucketCache: Cache = {};
    for (const u of ownUnits) bucketCache[u.hash] = opts.cache[u.hash];
    for (const su of sharedSafeUnits) {
      if (!ownHashes.has(su.hash)) bucketCache[su.hash] = sharedPatchedCache[su.hash];
    }

    const bucketOrigin = deriveOwnOrigin(ownUnits, opts.cache, opts.fallbackOrigin);
    try {
      const draft = atlasDraft(
        bucket.title,
        bucketUnits,
        bucketCache,
        [],
        bucketOrigin,
        undefined,
        opts.aliases,
      );
      const artifact = buildArtifactFromDraft({
        draft,
        role: bucket.role,
        bucketKey: bucket.bucketKey,
        groupKeys,
        groupLabels,
        worldTitle: bucket.title,
        sourceBookTitle,
        sourceBookHash,
      });
      worlds.push(artifact);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err ?? '未知错误');
      errors.push(`拆出「${bucket.title}」失败：${msg}`);
    }
  }

  if (!worlds.length && !errors.length) {
    errors.push('所选主/副世界分组均尚无已审核确认的解析片段，无法拆出单世界母包；请先按分组精读并确认，或使用「仅精读此界」逐界解析。');
  }

  return {
    ok: errors.length === 0 && worlds.length > 0,
    sourceBookTitle,
    sourceBookHash,
    worlds,
    skipped,
    warnings,
    errors,
  };
}

function buildSourceIdToGroupMap(
  pack: CanonPack,
  groupSummary: WorldbookGroupSummary,
  units?: readonly Unit[],
  explicitMap?: ReadonlyMap<string, string>,
): Map<string, string> {
  const out = new Map<string, string>();
  if (explicitMap) {
    for (const [sid, gKey] of explicitMap) out.set(sid, gKey);
  }

  const hashPrefixToGroup = new Map<string, string>();
  const titleToGroup = new Map<string, string>();
  const bookUidToGroup = new Map<string, string>();

  if (units?.length) {
    for (const u of units) {
      const gKey = groupSummary.entryToGroup.get(u.hash);
      if (!gKey) continue;
      hashPrefixToGroup.set(u.hash.slice(0, 24), gKey);
      hashPrefixToGroup.set(u.hash, gKey);
      for (const ref of u.refs) {
        if (ref.title) titleToGroup.set(ref.title.trim(), gKey);
        if (ref.book && ref.uid !== undefined) {
          bookUidToGroup.set(`${ref.book}::${String(ref.uid)}`, gKey);
        }
      }
    }
  }

  // Fallback grouping directly on source titles if a source was not matched via unit hashes.
  const unmatchedSources = pack.sources.filter((s) => !out.has(s.id));
  let fallbackSummary: WorldbookGroupSummary | null = null;
  if (unmatchedSources.length) {
    fallbackSummary = groupEntriesForMultiWorldSplit(
      unmatchedSources.map((s) => ({
        key: s.id,
        title: s.title || '',
        enabled: true,
      })),
    );
  }
  const labelToKnownGroup = new Map<string, string>();
  for (const g of groupSummary.groups) {
    labelToKnownGroup.set(g.label.trim().toLowerCase(), g.key);
  }

  for (const src of pack.sources) {
    if (out.has(src.id)) continue;
    let matched: string | undefined;
    for (const [prefix, gKey] of hashPrefixToGroup) {
      if (prefix.length >= 8 && src.id.includes(prefix)) {
        matched = gKey;
        break;
      }
    }
    if (!matched && src.locator) {
      const m = src.locator.match(/^(.+?)\s*·\s*#([^\s·]+)/);
      if (m) {
        matched = bookUidToGroup.get(`${m[1].trim()}::${m[2].trim()}`);
      }
    }
    if (!matched && src.title) {
      matched = titleToGroup.get(src.title.trim());
    }
    if (!matched && fallbackSummary) {
      const fgKey = fallbackSummary.entryToGroup.get(src.id);
      if (fgKey) {
        const fg = fallbackSummary.groups.find((g) => g.key === fgKey);
        if (fg) {
          matched = groupSummary.groups.some((g) => g.key === fg.key)
            ? fg.key
            : labelToKnownGroup.get(fg.label.trim().toLowerCase());
        }
      }
    }
    if (matched) out.set(src.id, matched);
  }

  return out;
}

function packWhenToMinutes(w: PackWhen | undefined): { lo: number; hi: number } | null {
  if (!w) return null;
  const e = w.earliest;
  const l = w.latest ?? e;
  if (!e) return null;
  const lo = e.day * 1440 + e.minute;
  const hi = (l ? l.day * 1440 + l.minute : lo);
  return { lo: Math.min(lo, hi), hi: Math.max(lo, hi) };
}

/**
 * Mode A2: Deterministically split an already-built `CanonPack` (or JSON string) by tracing
 * `source_refs` -> group assignments (and optional `mergeInto`) into validated single-world `CanonPack` artifacts (0 LLM calls).
 */
export function splitCanonPackByGroups(opts: SplitCanonPackOptions): SplitExecutionBundle {
  let basePack: CanonPack;
  if (typeof opts.pack === 'string') {
    const v = validatePackText(opts.pack);
    if (!v.ok || !v.loaded) {
      return {
        ok: false,
        sourceBookTitle: opts.bookTitle || '未命名世界',
        sourceBookHash: opts.sourceBookHash || '',
        worlds: [],
        skipped: [],
        warnings: [],
        errors: ['输入的历史包未通过格式校验，无法拆轨：' + v.errors.slice(0, 3).map((e) => e.message).join(' / ')],
      };
    }
    basePack = v.loaded.pack;
  } else {
    basePack = opts.pack;
  }

  const sourceBookTitle = String(opts.bookTitle || basePack.title || '未命名世界书').trim() || '未命名世界书';
  const sourceBookHash = opts.sourceBookHash?.trim() || computeSplitBookHash(
    sourceBookTitle,
    opts.units?.length ? opts.units.map((u) => u.hash) : basePack.sources.map((s) => s.id),
  );
  const plan = validateSplitPlan(opts.groupSummary, opts.roles, opts.mergeInto);
  if (!plan.valid) {
    return {
      ok: false,
      sourceBookTitle,
      sourceBookHash,
      worlds: [],
      skipped: [],
      warnings: [...plan.warnings],
      errors: [...plan.errors],
    };
  }

  const sourceToGroup = buildSourceIdToGroupMap(basePack, opts.groupSummary, opts.units, opts.sourceToGroup);
  const sharedGroupSet = new Set(plan.sharedGroups.map((g) => g.key));
  const ignoredGroupSet = new Set(plan.ignoredGroups.map((g) => g.key));

  const sharedSourceIds = new Set<string>();
  const ignoredSourceIds = new Set<string>();
  const unmappedSourceIds = new Set<string>();
  for (const s of basePack.sources) {
    const gKey = sourceToGroup.get(s.id);
    if (!gKey) {
      unmappedSourceIds.add(s.id);
    } else if (sharedGroupSet.has(gKey)) {
      sharedSourceIds.add(s.id);
    } else if (ignoredGroupSet.has(gKey)) {
      ignoredSourceIds.add(s.id);
    }
  }

  interface BucketSpec {
    role: 'primary' | 'secondary';
    bucketKey: string;
    groups: WorldbookTitleGroup[];
    title: string;
  }
  const primaryDirectGroups = plan.primaryGroups.filter((g) => !opts.mergeInto?.[g.key]);
  const primaryHost = primaryDirectGroups.length === 1 ? primaryDirectGroups[0] : undefined;
  const buckets: BucketSpec[] = [
    {
      role: 'primary',
      bucketKey: 'primary',
      groups: plan.primaryGroups,
      title: buildBucketWorldTitle(plan.primaryGroups, sourceBookTitle, 'primary', primaryHost),
    },
    ...plan.secondaryGroups.map((g) => {
      const mergedChildren = plan.mergedByHost.get(g.key) || [];
      return {
        role: 'secondary' as const,
        bucketKey: g.key,
        groups: [g, ...mergedChildren],
        title: buildBucketWorldTitle([g, ...mergedChildren], sourceBookTitle, 'secondary', g),
      };
    }),
  ];
  ensureUniqueWorldTitles(buckets);

  const worlds: SplitWorldPackArtifact[] = [];
  const skipped: SplitSkippedWorld[] = [];
  const warnings = [...plan.warnings];
  const errors: string[] = [];

  for (const bucket of buckets) {
    const groupKeys = bucket.groups.map((g) => g.key);
    const groupLabels = bucket.groups.map((g) => g.label);
    const ownGroupSet = new Set(groupKeys);
    const ownSourceIds = new Set<string>();
    for (const s of basePack.sources) {
      const gKey = sourceToGroup.get(s.id);
      if (gKey && ownGroupSet.has(gKey)) ownSourceIds.add(s.id);
    }

    const allowedSourceIds = new Set<string>([...ownSourceIds, ...sharedSourceIds]);
    for (const uid of unmappedSourceIds) {
      const src = basePack.sources.find((s) => s.id === uid);
      if (src?.kind === 'editorial' && /^(?:author|world|base|seed)$/i.test(src.id)) {
        allowedSourceIds.add(uid);
      }
    }

    const filterRefs = (refs: readonly string[] | undefined, fallbackId: string): string[] => {
      const kept = (refs || []).filter((r) => allowedSourceIds.has(r) && !ignoredSourceIds.has(r));
      return kept.length ? [...new Set(kept)] : [fallbackId];
    };

    const rawKeptEvents: PackEvent[] = basePack.events
      .filter((ev) => {
        const refs = ev.source_refs || [];
        return refs.some((r) => ownSourceIds.has(r)) && !refs.every((r) => ignoredSourceIds.has(r));
      })
      .map((ev) => deepClone(ev));

    const ownOrSharedEntityIds = new Set<string>(['world']);
    for (const ent of basePack.entities) {
      if (ent.id === 'world') continue;
      const refs = ent.source_refs || [];
      if (refs.some((r) => ownSourceIds.has(r) || sharedSourceIds.has(r))) {
        ownOrSharedEntityIds.add(ent.id);
      }
    }
    const entityById = new Map(basePack.entities.map((e) => [e.id, e]));
    const isEntityIgnored = (eid: string): boolean => {
      const ent = entityById.get(eid);
      if (!ent || ent.id === 'world') return false;
      const refs = ent.source_refs || [];
      return refs.length > 0 && refs.every((r) => ignoredSourceIds.has(r));
    };

    for (const ev of rawKeptEvents) {
      for (const eid of ev.entity_ids || []) {
        if (entityById.has(eid) && !isEntityIgnored(eid)) ownOrSharedEntityIds.add(eid);
      }
      for (const lid of ev.location_ids || []) {
        if (entityById.has(lid) && !isEntityIgnored(lid)) ownOrSharedEntityIds.add(lid);
      }
      for (const kid of ev.visibility?.knower_ids || []) {
        if (entityById.has(kid) && !isEntityIgnored(kid)) ownOrSharedEntityIds.add(kid);
      }
    }

    const hasOwnEntity = basePack.entities.some(
      (e) => e.id !== 'world' && (e.source_refs || []).some((r) => ownSourceIds.has(r)),
    );
    const ownHints = (basePack.sandbox?.hints || []).filter((h) =>
      (h.source_refs || []).some((r) => ownSourceIds.has(r)),
    );
    if (!rawKeptEvents.length && !hasOwnEntity && !ownHints.length) {
      skipped.push({
        role: bucket.role,
        label: bucket.title,
        groupKeys,
        reason: '该分组在当前历史包中没有归属事件、实体或设定条目，已跳过。',
      });
      continue;
    }

    let fallbackSourceId = [...ownSourceIds][0] || [...allowedSourceIds][0] || 'split_base';
    const keptSources = basePack.sources
      .filter((s) => allowedSourceIds.has(s.id) && !ignoredSourceIds.has(s.id))
      .map((s) => deepClone(s));
    if (!keptSources.length) {
      fallbackSourceId = 'split_base';
      keptSources.push({
        id: fallbackSourceId,
        title: bucket.title,
        locator: sourceBookTitle,
        kind: 'editorial',
        notes: '按分组拆轨生成',
      });
    }
    const keptSourceIdSet = new Set(keptSources.map((s) => s.id));
    if (!keptSourceIdSet.has(fallbackSourceId)) fallbackSourceId = keptSources[0].id;

    const keptEntities: PackEntity[] = basePack.entities
      .filter((e) => ownOrSharedEntityIds.has(e.id))
      .map((e) => {
        const clone = deepClone(e);
        clone.source_refs = filterRefs(clone.source_refs, fallbackSourceId);
        return clone;
      });
    if (!keptEntities.some((e) => e.id === 'world')) {
      keptEntities.unshift({
        id: 'world',
        kind: 'world',
        name: bucket.title,
        aliases: [],
        static_description: `${bucket.title}（按分组拆轨）`,
        source_refs: [fallbackSourceId],
      });
    }
    const keptEntityIds = new Set(keptEntities.map((e) => e.id));
    const keptPersonIds = new Set(keptEntities.filter((e) => e.kind === 'person').map((e) => e.id));

    const keptEventIds = new Set(rawKeptEvents.map((e) => e.id));
    const keptArcs = (basePack.arcs || [])
      .map((arc) => {
        const c = deepClone(arc);
        c.event_ids = (c.event_ids || []).filter((eid) => keptEventIds.has(eid));
        return c;
      })
      .filter((arc) => arc.event_ids.length > 0);
    const keptArcIds = new Set(keptArcs.map((a) => a.id));

    const effectEntityId = (eff: PackEvent['canonical_effects'][number]): string =>
      eff.op === 'set' ? eff.fact.entity_id : eff.entity_id;

    const sanitizeCondition = (cond: PackEvent['canonical_preconditions']): PackEvent['canonical_preconditions'] => {
      if ('all' in cond) {
        return { all: cond.all.map(sanitizeCondition).filter((c) => !('all' in c && c.all.length === 0)) };
      }
      if ('any' in cond) {
        const items = cond.any.map(sanitizeCondition).filter((c) => !('all' in c && c.all.length === 0));
        return items.length ? { any: items } : { all: [] };
      }
      if ('not' in cond) {
        const inner = sanitizeCondition(cond.not);
        return 'all' in inner && inner.all.length === 0 ? { all: [] } : { not: inner };
      }
      if ('occurred' in cond) {
        return keptEventIds.has(cond.occurred) ? cond : { all: [] };
      }
      if ('fact' in cond) {
        return keptEntityIds.has(cond.fact.entity_id) ? cond : { all: [] };
      }
      return { all: [] };
    };

    const keptEvents: PackEvent[] = rawKeptEvents.map((ev) => {
      ev.entity_ids = (ev.entity_ids || []).filter((id) => keptEntityIds.has(id));
      ev.location_ids = (ev.location_ids || []).filter((id) => keptEntityIds.has(id));
      if (ev.arc_id && !keptArcIds.has(ev.arc_id)) ev.arc_id = null;
      if (ev.visibility) {
        ev.visibility.knower_ids = (ev.visibility.knower_ids || []).filter((id) => keptEntityIds.has(id));
      }
      if (Array.isArray(ev.cast)) {
        ev.cast = ev.cast.filter((cm) => keptEntityIds.has(cm.entity_id));
      }
      if (Array.isArray(ev.canonical_effects)) {
        ev.canonical_effects = ev.canonical_effects.filter((eff) => keptEntityIds.has(effectEntityId(eff)));
      }
      if (Array.isArray(ev.outcomes)) {
        ev.outcomes = ev.outcomes.filter((oc) => keptEntityIds.has(oc.entity_id));
      }
      if (ev.canonical_preconditions) {
        ev.canonical_preconditions = sanitizeCondition(ev.canonical_preconditions);
      }
      ev.source_refs = filterRefs(ev.source_refs, fallbackSourceId);
      return ev;
    });

    const keptEdges: PackEdge[] = (basePack.edges || [])
      .filter((ed) => keptEventIds.has(ed.from) && keptEventIds.has(ed.to))
      .map((ed) => {
        const c = deepClone(ed);
        if (c.source_refs?.length) c.source_refs = filterRefs(c.source_refs, fallbackSourceId);
        return c;
      });

    const keptRelations: PackRelation[] = (basePack.relations || [])
      .filter((rel) => {
        if (!keptEntityIds.has(rel.people[0]) || !keptEntityIds.has(rel.people[1])) return false;
        const refs = rel.source_refs || [];
        if (refs.length > 0 && refs.every((r) => !allowedSourceIds.has(r) || ignoredSourceIds.has(r))) return false;
        return true;
      })
      .map((rel) => {
        const c = deepClone(rel);
        c.source_refs = filterRefs(c.source_refs, fallbackSourceId);
        return c;
      });

    const keptIdentityLinks: PackIdentityLink[] = (basePack.identity_links || [])
      .filter((il) => {
        if (!keptPersonIds.has(il.people[0]) || !keptPersonIds.has(il.people[1])) return false;
        const refs = il.source_refs || [];
        if (refs.length > 0 && refs.every((r) => !allowedSourceIds.has(r) || ignoredSourceIds.has(r))) return false;
        return true;
      })
      .map((il) => {
        const c = deepClone(il);
        c.knower_ids = c.secrecy === 'public'
          ? []
          : (c.knower_ids || []).filter((id) => keptPersonIds.has(id) && id !== c.people[0] && id !== c.people[1]);
        if (c.secrecy === 'restricted' && !c.knower_ids.length) c.secrecy = 'secret';
        if (c.source_refs?.length) c.source_refs = filterRefs(c.source_refs, fallbackSourceId);
        return c;
      });

    const keptHints = (basePack.sandbox?.hints || [])
      .filter((h) => {
        const refs = h.source_refs || [];
        return refs.some((r) => allowedSourceIds.has(r)) && !refs.every((r) => ignoredSourceIds.has(r));
      })
      .map((h) => {
        const c = deepClone(h);
        c.source_refs = filterRefs(c.source_refs, fallbackSourceId);
        return c;
      });

    const keptFacts = (basePack.initial_state?.facts || [])
      .filter((f) => {
        if (!keptEntityIds.has(f.fact.entity_id)) return false;
        if (f.fact.entity_id === 'world' && f.fact.predicate === 'exists') return true;
        const refs = f.source_refs || [];
        if (refs.length > 0 && refs.every((r) => !allowedSourceIds.has(r) || ignoredSourceIds.has(r))) return false;
        return true;
      })
      .map((f) => {
        const c = deepClone(f);
        c.source_refs = filterRefs(c.source_refs, fallbackSourceId);
        return c;
      });
    if (!keptFacts.some((f) => f.fact.entity_id === 'world' && f.fact.predicate === 'exists')) {
      keptFacts.unshift({
        fact: { entity_id: 'world', predicate: 'exists', value: true },
        source_refs: [fallbackSourceId],
        note: '',
      });
    }

    let minDay = 0;
    let maxDay = 1;
    if (keptEvents.length > 0) {
      let loMin = Infinity;
      let hiMin = -Infinity;
      for (const ev of keptEvents) {
        const span = packWhenToMinutes(ev.when);
        if (!span) continue;
        if (span.lo < loMin) loMin = span.lo;
        if (span.hi > hiMin) hiMin = span.hi;
      }
      if (Number.isFinite(loMin) && Number.isFinite(hiMin)) {
        minDay = Math.floor(loMin / 1440);
        maxDay = Math.max(minDay, Math.floor(hiMin / 1440));
      }
    }
    const startClock = { day: minDay - 1, minute: 1439 };
    const endClock = { day: maxDay, minute: 1439 };

    const referencedSources = new Set<string>();
    for (const e of keptEntities) for (const r of e.source_refs || []) referencedSources.add(r);
    for (const ev of keptEvents) for (const r of ev.source_refs || []) referencedSources.add(r);
    for (const ed of keptEdges) for (const r of ed.source_refs || []) referencedSources.add(r);
    for (const rel of keptRelations) for (const r of rel.source_refs || []) referencedSources.add(r);
    for (const il of keptIdentityLinks) for (const r of il.source_refs || []) referencedSources.add(r);
    for (const h of keptHints) for (const r of h.source_refs || []) referencedSources.add(r);
    for (const f of keptFacts) for (const r of f.source_refs || []) referencedSources.add(r);
    const finalSources = keptSources.filter((s) => referencedSources.has(s.id));
    if (!finalSources.length) finalSources.push(keptSources[0]);

    const nextPack: CanonPack = {
      schema_version: '2.0.0',
      pack_id: makeCleanSplitPackId(sourceBookHash, groupKeys, bucket.title),
      pack_version: basePack.pack_version || '1.0.0',
      title: bucket.title,
      language: basePack.language || 'zh',
      description: `${bucket.title}（按分组拆轨 · 源自「${sourceBookTitle}」）`,
      calendar: keptEvents.length > 0
        ? deepClone(basePack.calendar)
        : {
            system: 'relative_day',
            origin_label: '故事起点',
            day_length_minutes: basePack.calendar?.day_length_minutes || 1440,
            time_zone_label: basePack.calendar?.time_zone_label || '故事当地时间',
            notes: '纯沙盒世界（无预设时间线）',
          },
      coverage: {
        start: startClock,
        end: endClock,
        notes: basePack.coverage?.notes || '',
      },
      sources: finalSources,
      predicates: deepClone(basePack.predicates?.length ? basePack.predicates : [{ id: 'exists', description: '是否存在', value_type: 'boolean' }]),
      entities: keptEntities,
      initial_state: {
        at: startClock,
        facts: keptFacts,
      },
      events: keptEvents,
      arcs: keptArcs,
      edges: keptEdges,
      ...(keptRelations.length ? { relations: keptRelations } : {}),
      ...(keptIdentityLinks.length ? { identity_links: keptIdentityLinks } : {}),
      ...(keptHints.length || keptEvents.length === 0 ? { sandbox: { hints: keptHints } } : {}),
      combat: deepClone(basePack.combat ?? { none: '此世界线只记录叙事事件，未设置专用对抗规则。' }),
    };

    try {
      const packText = JSON.stringify(nextPack, null, 2);
      const validated = validatePackText(packText);
      if (!validated.ok || !validated.loaded) {
        const detail = validated.errors.slice(0, 3).map((e) => `${e.path} ${e.message}`).join(' / ');
        throw new Error(`历史包校验失败：${detail}`);
      }
      const loaded = validated.loaded;
      const multi = detectMergedMultiWorldPack(loaded.pack, packText);
      if (multi.isMergedMultiWorld) {
        throw new Error('拆分产物被误识别为已合成多世界包。');
      }
      let evStart: number | null = null;
      let evEnd: number | null = null;
      for (const te of loaded.timeIndex) {
        if (!Number.isFinite(te.lo)) continue;
        if (evStart === null || te.lo < evStart) evStart = te.lo;
        const hi = Number.isFinite(te.hi) ? te.hi : te.lo;
        if (evEnd === null || hi > evEnd) evEnd = hi;
      }
      const isPureSandbox = loaded.pack.events.length === 0;
      const coverageLabel = isPureSandbox
        ? '无预设时间线（纯沙盒）'
        : formatHumanCoverageLabel({
            start: loaded.coverage.start,
            end: loaded.coverage.end,
            originLabel: loaded.pack.calendar?.origin_label,
            eventCount: loaded.pack.events.length,
            eventStart: evStart,
            eventEnd: evEnd,
          });
      worlds.push({
        role: bucket.role,
        bucketKey: bucket.bucketKey,
        groupKeys,
        groupLabels,
        title: bucket.title,
        packText,
        pack: loaded.pack,
        loaded,
        entityCount: loaded.pack.entities.length,
        eventCount: loaded.pack.events.length,
        hintCount: loaded.pack.sandbox?.hints.length ?? 0,
        sourceCount: loaded.pack.sources.length,
        isPureSandbox,
        coverageLabel,
        splitKey: computeWorldSplitKey(sourceBookHash, groupKeys),
        splitSourceBook: sanitizeSplitWorldTitle(sourceBookTitle, '世界书'),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err ?? '未知错误');
      errors.push(`拆出「${bucket.title}」失败：${msg}`);
    }
  }

  if (!worlds.length && !errors.length) {
    errors.push('未能从当前历史包中拆出任何有效世界，请检查分组归属。');
  }

  return {
    ok: errors.length === 0 && worlds.length > 0,
    sourceBookTitle,
    sourceBookHash,
    worlds,
    skipped,
    warnings,
    errors,
  };
}

/** Persist split single-world artifacts into the account-isolated Mother World Pack library. */
export async function executeSplitToMotherPacks(
  bundle: SplitExecutionBundle,
  opts?: { owner?: string; onSplitConflict?: 'overwrite' | 'save_as' },
): Promise<SplitSaveReceipt> {
  if (!bundle.ok || !bundle.worlds.length) {
    return {
      ok: false,
      sourceBookTitle: bundle.sourceBookTitle,
      items: [],
      skipped: [...bundle.skipped],
      warnings: [...bundle.warnings],
      errors: bundle.errors.length ? [...bundle.errors] : ['没有可保存的拆轨世界。'],
      primaryMotherId: null,
      secondaryMotherIds: [],
    };
  }

  const items: SplitSavedWorldItem[] = [];
  const errors: string[] = [...bundle.errors];
  let primaryMotherId: string | null = null;
  const secondaryMotherIds: string[] = [];

  for (let i = 0; i < bundle.worlds.length; i++) {
    const artifact = bundle.worlds[i];
    const colorHex = DEFAULT_WORLD_COLORS[i % DEFAULT_WORLD_COLORS.length];
    const tags = [
      '按分组拆轨',
      `源自:${artifact.splitSourceBook}`,
      ...(artifact.isPureSandbox ? ['纯沙盒'] : []),
    ];
    const res = await saveMotherPack(artifact.packText, {
      title: artifact.title,
      colorHex,
      tags,
      sourceKind: 'split',
      splitKey: artifact.splitKey,
      splitSourceBook: artifact.splitSourceBook,
      onSplitConflict: opts?.onSplitConflict ?? 'overwrite',
      owner: opts?.owner,
    });
    if (!res.ok) {
      errors.push(`保存「${artifact.title}」失败：${res.errors.join('；')}`);
      continue;
    }
    items.push({
      artifact,
      meta: res.meta,
      deduplicated: res.deduplicated,
      overwritten: Boolean(res.overwritten),
    });
    if (artifact.role === 'primary' && !primaryMotherId) {
      primaryMotherId = res.meta.id;
    } else {
      secondaryMotherIds.push(res.meta.id);
    }
  }

  return {
    ok: errors.length === 0 && items.length > 0,
    sourceBookTitle: bundle.sourceBookTitle,
    items,
    skipped: [...bundle.skipped],
    warnings: [...bundle.warnings],
    errors,
    primaryMotherId,
    secondaryMotherIds,
  };
}

function sourceKindChipText(src: GroupSource, groupKey: string): string {
  if (groupKey === ANCHOR_GROUP_KEY) return '分隔标记';
  if (groupKey === SYSTEM_SHARED_GROUP_KEY || groupKey === SYSTEM_IGNORE_GROUP_KEY || groupKey.startsWith('sys_icon:')) {
    return '系统规则';
  }
  switch (src) {
    case 'bracket_lead': return '前括号';
    case 'separator': return '前缀';
    case 'bracket_trail': return '末尾标签';
    case 'separator_suffix': return '末尾后缀';
    case 'prefix': return '公共词头';
    default: return '未标记';
  }
}

export interface AtlasSplitDebugSnapshot {
  groupCount: number;
  visibleGroupCount: number;
  detectedAxis: 'trailing' | 'leading' | null;
  searchQuery: string;
  roles: Record<string, SplitGroupRole>;
  mergeInto: SplitMergeMap;
  shortFullPairCount: number;
  orderedLabels: string[];
  topRows: { label: string; role: string; entryCount: number; unitCount: number }[];
  skippedTotal: number;
  skippedNotice: string;
  anchorSkippedCount: number;
  plan: SplitPlanValidation;
  conflictMode: 'overwrite' | 'save_as';
  conflictCount: number;
  hasReceipt: boolean;
  receipt: SplitSaveReceipt | null;
}

/**
 * Open the Top-Layer plain-Chinese One-Book Multi-World Split Wizard (`<dialog id="ce-atlas-split">`).
 */
export function openAtlasMultiWorldSplitWizard(opts: AtlasSplitWizardOptions): HTMLDialogElement {
  const existingDialog = document.getElementById('ce-atlas-split') as HTMLDialogElement | null;
  if (existingDialog) {
    try {
      existingDialog.close();
    } catch {
      // ignore
    }
    existingDialog.remove();
  }

  const summary = opts.groupSummary;
  const detectedAxis: 'trailing' | 'leading' | null =
    'detectedAxis' in summary && (summary.detectedAxis === 'trailing' || summary.detectedAxis === 'leading')
      ? (summary.detectedAxis as 'trailing' | 'leading')
      : null;
  const anchorGroup = summary.groups.find((g) => g.key === ANCHOR_GROUP_KEY) ?? null;
  const interactiveGroups = summary.groups.filter((g) => g.key !== ANCHOR_GROUP_KEY);
  const skippedSummary = summarizeSkippedSplitEntries(opts.scan, detectedAxis ?? 'trailing');
  const anchorSkippedCount = (anchorGroup ? groupEntryCount(anchorGroup) : 0) + skippedSummary.droppedAnchorCount;

  const memoryKey = `${opts.owner || 'default'}::${opts.sourceBookHash}`;
  const remembered = sessionSplitMemory.get(memoryKey);

  // Build initial role + mergeInto maps (respecting initialRoles -> session memory -> smart default)
  const roles: Record<string, SplitGroupRole> = suggestDefaultGroupRoles(summary);
  const seedRoles = opts.initialRoles ?? remembered?.roles;
  if (seedRoles) {
    for (const g of interactiveGroups) {
      const r = seedRoles[g.key];
      if (r === 'primary' || r === 'secondary' || r === 'shared' || r === 'ignore') {
        roles[g.key] = r;
      }
    }
  }
  if (anchorGroup) roles[ANCHOR_GROUP_KEY] = 'ignore';
  const mergeInto: SplitMergeMap = {};
  const seedMerge = opts.initialMergeInto ?? remembered?.mergeInto;
  if (seedMerge) {
    for (const [k, v] of Object.entries(seedMerge)) {
      if (k && v && k !== v && k !== ANCHOR_GROUP_KEY && v !== ANCHOR_GROUP_KEY) mergeInto[k] = v;
    }
  }

  // Keep a stable display order snapshot that refreshes on open, smart-defaults, alias-merge, or explicit re-sort.
  let orderedGroups: WorldbookTitleGroup[] = sortGroupsForWizardDisplay(interactiveGroups, roles, mergeInto);

  const approvedByGroup = new Map<string, number>();
  let totalApprovedUnits = 0;
  let totalUniqueEntries = 0;
  let totalUnits = 0;
  for (const g of interactiveGroups) {
    totalUniqueEntries += groupEntryCount(g);
    totalUnits += groupUnitCount(g);
    let approved = 0;
    const ids = g.unitIds.length ? g.unitIds : g.entryKeys;
    for (const h of ids) {
      if (isApprovedCacheBlock(opts.cache, h)) approved++;
    }
    approvedByGroup.set(g.key, approved);
    totalApprovedUnits += approved;
  }
  const hasPackFallback = Boolean(opts.existingPack);

  let searchQuery = '';
  let conflictMode: 'overwrite' | 'save_as' = 'overwrite';
  let existingSplitMatches = new Map<string, MotherWorldPackMeta>();
  let receipt: SplitSaveReceipt | null = null;
  let busy = false;
  let statusText = '为每个标题分组指定轨道角色：主世界、独立副世界、共享规则或忽略；也可用「并入 →」把简称/子分组合并到同一世界（全程本机 0 费用，不改原书）。';
  let statusError = false;

  const axisBadgeText = detectedAxis === 'trailing'
    ? '主轴：末尾世界标签'
    : detectedAxis === 'leading'
      ? '主轴：开头前缀'
      : '';

  const dialog = document.createElement('dialog') as HTMLDialogElement & {
    __splitDebug?: () => AtlasSplitDebugSnapshot;
  };
  dialog.id = 'ce-atlas-split';
  dialog.className = 'ce-atlas-split-dialog';
  dialog.setAttribute('aria-label', '一本多界按分组拆轨');

  dialog.innerHTML = `<header class="as-header">
    <div class="as-head-title">
      <b>${symbol('graph')} 一本多界按分组拆轨</b>
      <span class="as-book-pill" title="${esc(opts.bookTitle)}">${esc(opts.bookTitle)}</span>
      ${axisBadgeText ? `<span class="as-axis-pill">${esc(axisBadgeText)}</span>` : ''}
      <span class="as-free-pill">本机 0 费用 · 原书零改动</span>
    </div>
    <button type="button" class="as-close-btn" data-as-act="close" aria-label="关闭">${symbol('close')}</button>
  </header>
  <div class="as-body">
    <div id="as-summary-bar" class="as-summary-bar"></div>
    <div id="as-skipped-note" class="as-skipped-note" role="note" hidden></div>
    <div id="as-alert-box" class="as-alert" role="alert" hidden></div>
    <div id="as-warn-box" class="as-warn" role="status" hidden></div>
    <div id="as-workspace-view" class="as-workspace-view">
      <div class="as-toolbar">
        <div class="as-search-box">
          <input type="search" id="as-search" class="as-search-input" placeholder="搜索分组名称（共 ${interactiveGroups.length} 组，支持全部检索）…" aria-label="搜索分组名称">
          <button type="button" id="as-search-clear" class="as-btn as-btn-sm" data-as-act="clear-search" hidden>清空</button>
        </div>
        <div class="as-quick-actions">
          <button type="button" class="as-btn as-btn-sm" data-as-act="smart-defaults">智能默认</button>
          <button type="button" class="as-btn as-btn-sm" data-as-act="all-primary">非共享归主世界</button>
          <button type="button" class="as-btn as-btn-sm" data-as-act="reset-ignore">其余全部忽略</button>
        </div>
      </div>
      <div id="as-alias-merge-bar" class="as-alias-merge-bar" hidden></div>
      <div id="as-conflict-bar" class="as-conflict-bar" hidden></div>
      <div class="as-list-wrap" id="as-list-wrap" role="region" aria-label="分组角色分配列表"></div>
    </div>
    <div id="as-receipt-view" class="as-receipt-view" hidden></div>
  </div>
  <footer class="as-footer">
    <span id="as-status" class="as-status" role="status"></span>
    <div class="as-footer-actions">
      <button type="button" id="as-btn-scope" class="as-btn" data-as-act="apply-primary-scope">应用主世界精读范围</button>
      <button type="button" id="as-btn-split" class="as-btn as-btn-primary" data-as-act="execute-split">一键拆出单世界母包（0 费用）</button>
      <button type="button" class="as-btn" data-as-act="close">关闭</button>
    </div>
  </footer>`;

  const summaryBarEl = dialog.querySelector<HTMLElement>('#as-summary-bar')!;
  const skippedNoteEl = dialog.querySelector<HTMLElement>('#as-skipped-note')!;
  const alertBoxEl = dialog.querySelector<HTMLElement>('#as-alert-box')!;
  const warnBoxEl = dialog.querySelector<HTMLElement>('#as-warn-box')!;
  const workspaceViewEl = dialog.querySelector<HTMLElement>('#as-workspace-view')!;
  const receiptViewEl = dialog.querySelector<HTMLElement>('#as-receipt-view')!;
  const searchInputEl = dialog.querySelector<HTMLInputElement>('#as-search')!;
  const searchClearBtn = dialog.querySelector<HTMLButtonElement>('#as-search-clear')!;
  const aliasMergeBarEl = dialog.querySelector<HTMLElement>('#as-alias-merge-bar')!;
  const conflictBarEl = dialog.querySelector<HTMLElement>('#as-conflict-bar')!;
  const listWrapEl = dialog.querySelector<HTMLElement>('#as-list-wrap')!;
  const statusEl = dialog.querySelector<HTMLElement>('#as-status')!;
  const applyScopeBtn = dialog.querySelector<HTMLButtonElement>('#as-btn-scope')!;
  const executeSplitBtn = dialog.querySelector<HTMLButtonElement>('#as-btn-split')!;

  function pruneInvalidMerges(): void {
    const valid = resolveValidMergeMap(summary, roles, mergeInto);
    for (const k of Object.keys(mergeInto)) {
      if (!valid.has(k)) delete mergeInto[k];
    }
  }

  function persistStateToSession(): void {
    pruneInvalidMerges();
    sessionSplitMemory.set(memoryKey, {
      roles: { ...roles },
      mergeInto: { ...mergeInto },
    });
  }

  function plannedSplitKeys(plan: SplitPlanValidation): string[] {
    const keys: string[] = [];
    if (plan.primaryGroups.length) {
      keys.push(computeWorldSplitKey(opts.sourceBookHash, plan.primaryGroups.map((g) => g.key)));
    }
    for (const g of plan.secondaryGroups) {
      const children = plan.mergedByHost.get(g.key) || [];
      keys.push(computeWorldSplitKey(opts.sourceBookHash, [g.key, ...children.map((c) => c.key)]));
    }
    return keys;
  }

  let conflictCheckSeq = 0;
  async function refreshConflictMatches(): Promise<void> {
    const seq = ++conflictCheckSeq;
    const plan = validateSplitPlan(summary, roles, mergeInto);
    const keys = plannedSplitKeys(plan);
    try {
      const found = await findMotherPacksBySplitKeys(keys, opts.owner);
      if (seq !== conflictCheckSeq || !dialog.isConnected) return;
      existingSplitMatches = found;
      renderConflictBar();
    } catch {
      // non-blocking
    }
  }

  function filteredGroups(): WorldbookTitleGroup[] {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return orderedGroups;
    return orderedGroups.filter((g) => g.label.toLowerCase().includes(q) || g.key.toLowerCase().includes(q));
  }

  function renderAliasMergeBar(): void {
    if (receipt) {
      aliasMergeBarEl.hidden = true;
      aliasMergeBarEl.replaceChildren();
      return;
    }
    const pairs = detectShortFullNamePairs(summary, roles, mergeInto);
    if (!pairs.length) {
      aliasMergeBarEl.hidden = true;
      aliasMergeBarEl.replaceChildren();
      return;
    }
    const preview = pairs
      .slice(0, 3)
      .map((p) => `「${p.shortGroup.label}」↔「${p.fullGroup.label}」`)
      .join('、');
    const suffix = pairs.length > 3 ? ` 等 ${pairs.length} 对` : '';
    aliasMergeBarEl.hidden = false;
    aliasMergeBarEl.innerHTML = `<span class="as-alias-merge-text">检测到 <b>${pairs.length}</b> 对简称/全称同名分组可合并（${esc(preview)}${esc(suffix)}）：</span>
      <button type="button" class="as-btn as-btn-sm as-btn-accent" data-as-act="merge-short-full">一键合并简称/全称同名组</button>`;
  }

  function renderConflictBar(): void {
    if (receipt || existingSplitMatches.size === 0) {
      conflictBarEl.hidden = true;
      conflictBarEl.replaceChildren();
      return;
    }
    conflictBarEl.hidden = false;
    conflictBarEl.innerHTML = `<span class="as-conflict-text">母世界包库已有 <b>${existingSplitMatches.size}</b> 份同源拆轨母包：</span>
      <div class="as-conflict-toggle" role="group" aria-label="重复拆轨策略">
        <button type="button" class="as-seg-btn${conflictMode === 'overwrite' ? ' is-on' : ''}" data-as-conflict="overwrite" aria-pressed="${conflictMode === 'overwrite'}">覆盖更新已有母包（推荐）</button>
        <button type="button" class="as-seg-btn${conflictMode === 'save_as' ? ' is-on' : ''}" data-as-conflict="save_as" aria-pressed="${conflictMode === 'save_as'}">另存为新母包</button>
      </div>`;
  }

  function buildMergeOptionsHtml(g: WorldbookTitleGroup, validMerges: Map<string, string>): string {
    const curTarget = validMerges.get(g.key) || '';
    const hosts = orderedGroups.filter(
      (h) => h.key !== g.key && !validMerges.has(h.key) && (roles[h.key] === 'primary' || roles[h.key] === 'secondary'),
    );
    if (!hosts.length && !curTarget) return '';
    const optionsHtml = [
      `<option value="">并入 → 选择目标世界…</option>`,
      ...hosts.map((h) => {
        const tag = roles[h.key] === 'primary' ? '主世界' : '副世界';
        return `<option value="${esc(h.key)}"${curTarget === h.key ? ' selected' : ''}>并入 → ${esc(h.label)}（${tag}）</option>`;
      }),
    ].join('');
    return `<select class="as-merge-select" data-as-merge-group="${esc(g.key)}" aria-label="将「${esc(g.label)}」并入已有世界" title="将此分组合并到主世界或某个独立副世界，共享同一轨道">${optionsHtml}</select>`;
  }

  function renderGroupList(): void {
    pruneInvalidMerges();
    const validMerges = resolveValidMergeMap(summary, roles, mergeInto);
    const groupByKey = new Map(summary.groups.map((g) => [g.key, g]));
    const visible = filteredGroups();
    searchClearBtn.hidden = !searchQuery.trim();
    if (!visible.length) {
      listWrapEl.innerHTML = `<div class="as-empty">没有找到包含「${esc(searchQuery.trim())}」的分组。</div>`;
      return;
    }

    const roleOptions: { val: SplitGroupRole; label: string; tip: string }[] = [
      { val: 'primary', label: '主世界', tip: '归入主世界轨道（可多组共用）' },
      { val: 'secondary', label: '独立副世界', tip: '单独拆出为 1 份独立副世界母包' },
      { val: 'shared', label: '共享规则', tip: '附加到每个拆出世界（不重复生成剧情事件）' },
      { val: 'ignore', label: '忽略', tip: '完全跳过，不写入任何世界' },
    ];

    const rowsHtml = visible.map((g) => {
      const mergedHostKey = validMerges.get(g.key) || '';
      const mergedHost = mergedHostKey ? groupByKey.get(mergedHostKey) : undefined;
      const role: SplitGroupRole = roles[g.key] ?? 'ignore';
      const approved = approvedByGroup.get(g.key) ?? 0;
      const canScope = Boolean(opts.onApplyReadingScope) && !mergedHost && (role === 'primary' || role === 'secondary');
      const scopeTarget = role === 'primary' ? 'primary' : g.key;
      const ec = groupEntryCount(g);
      const en = groupEnabledEntryCount(g);
      const dis = groupDisabledEntryCount(g);
      const uc = groupUnitCount(g);
      const approvedBadge = approved > 0
        ? `<span class="as-pill is-good">已确认 ${approved} 段</span>`
        : `<span class="as-pill is-muted">${hasPackFallback ? '历史包可拆' : '未解析'}</span>`;
      const unitPill = uc > ec
        ? `<span class="as-pill is-muted" data-as-unit-pill="1" title="长文自动切段后的扫描切片数，不参与分组体量排序">切 ${uc} 段</span>`
        : '';
      const disabledPill = dis > 0
        ? `<span class="as-pill is-caution">停用 ${dis}</span>`
        : '';
      const dataOnlyPill = isDataOnlyGroup(g)
        ? `<span class="as-pill is-caution" data-as-dataonly-pill="1">纯数据块（可并入对应世界）</span>`
        : '';
      const mergedBadge = mergedHost
        ? `<span class="as-pill is-accent" data-as-merged-badge="1">已并入 → ${esc(mergedHost.label)}</span>`
        : '';
      const mergeSelectHtml = buildMergeOptionsHtml(g, validMerges);
      const rowRoleClass = mergedHost ? 'is-role-merged' : `is-role-${role}`;

      return `<div class="as-group-row ${rowRoleClass}" data-group-key="${esc(g.key)}" data-role="${mergedHost ? 'merged' : role}" data-merged-into="${esc(mergedHostKey)}" data-entry-count="${ec}" data-unit-count="${uc}">
        <div class="as-group-info">
          <div class="as-group-title-line">
            <b class="as-group-name" title="${esc(g.label)}">${esc(g.label)}</b>
            <span class="as-pill">${esc(sourceKindChipText(g.source, g.key))}</span>
            ${mergedBadge}
          </div>
          <div class="as-group-meta">
            <span class="as-pill" data-as-entry-pill="1">共 ${ec} 条（启用 ${en}）</span>
            ${unitPill}
            ${disabledPill}
            ${dataOnlyPill}
            ${approvedBadge}
            ${canScope ? `<button type="button" class="as-link-btn" data-as-scope="${esc(scopeTarget)}" title="切回解析界面，仅精读此世界分组与共享规则">仅精读此界</button>` : ''}
            ${mergeSelectHtml}
          </div>
        </div>
        <div class="as-role-seg" role="group" aria-label="${esc(g.label)} 轨道归属">
          ${roleOptions.map((o) =>
            `<button type="button" class="as-seg-btn is-opt-${o.val}${!mergedHost && role === o.val ? ' is-on' : ''}" data-as-role-group="${esc(g.key)}" data-as-role-val="${o.val}" aria-pressed="${!mergedHost && role === o.val}" title="${esc(o.tip)}">${esc(o.label)}</button>`,
          ).join('')}
        </div>
      </div>`;
    }).join('');
    const anchorFootnoteHtml = anchorSkippedCount > 0 && !searchQuery.trim()
      ? `<div class="as-anchor-footnote" data-as-anchor-note="1">已自动跳过 ${anchorSkippedCount} 条纯排版分隔标记（如 --/开始、--/结束），不参与拆轨。</div>`
      : '';
    listWrapEl.innerHTML = rowsHtml + anchorFootnoteHtml;
  }

  function renderReceiptView(): void {
    if (!receipt) {
      receiptViewEl.hidden = true;
      receiptViewEl.replaceChildren();
      return;
    }
    receiptViewEl.hidden = false;
    const canJumpNle = Boolean(opts.onOpenConvergence && receipt.primaryMotherId && receipt.secondaryMotherIds.length >= 1);
    const canJumpLib = Boolean(opts.onOpenConvergence && receipt.items.length > 0 && !canJumpNle);

    let secOrdinal = 0;
    const cardsHtml = receipt.items.map((item) => {
      const a = item.artifact;
      const roleTag = a.role === 'primary' ? '主世界母包' : `副世界 ${++secOrdinal}`;
      const saveStatus = item.overwritten
        ? '已覆盖更新'
        : item.deduplicated
          ? '内容无变化（复用已有）'
          : '已新增入库';
      return `<article class="as-receipt-card" data-mother-id="${esc(item.meta.id)}" data-world-role="${a.role}">
        <div class="as-receipt-card-head">
          <span class="as-color-dot" style="background-color:${esc(item.meta.colorHex)}"></span>
          <b class="as-receipt-name">${esc(item.meta.title)}</b>
          <span class="as-pill is-accent">${esc(roleTag)}</span>
          <span class="as-pill is-good">单世界母包</span>
          <span class="as-pill">${esc(saveStatus)}</span>
        </div>
        <div class="as-receipt-card-meta">
          <span>实体 ${a.entityCount} · 事件 ${a.eventCount} · 设定/条件 ${a.hintCount}</span>
          ${a.isPureSandbox
            ? '<span class="as-pill is-caution">无预设时间线（纯沙盒）</span>'
            : `<span class="as-pill">${esc(a.coverageLabel)}</span>`}
        </div>
        <div class="as-receipt-card-src">来源：按分组拆轨 · ${esc(a.splitSourceBook)}（含分组：${esc(a.groupLabels.join('、'))}）</div>
      </article>`;
    }).join('');

    const skippedHtml = receipt.skipped.length
      ? `<div class="as-receipt-skipped">
          <b>已跳过 ${receipt.skipped.length} 个暂无确认内容的分组：</b>
          <ul>${receipt.skipped.map((s) => `<li><b>${esc(s.label)}</b>：${esc(s.reason)}</li>`).join('')}</ul>
        </div>`
      : '';

    receiptViewEl.innerHTML = `<div class="as-receipt-head">
        <div>
          <h4>拆轨完成 · 已保存 ${receipt.items.length} 份独立单世界母包</h4>
          <p>全部母包已存入全局母世界包库（仅限本账号），原世界书文件与开关保持 100% 原样不动。</p>
        </div>
        <button type="button" class="as-btn as-btn-sm" data-as-act="back-to-assign">返回调整分配</button>
      </div>
      <div class="as-receipt-list">${cardsHtml}</div>
      ${skippedHtml}
      <div class="as-receipt-cta">
        ${canJumpNle
          ? `<button type="button" class="as-btn as-btn-primary as-cta-big" data-as-act="goto-convergence-nle">前往多世界合成并打开 PR 对轨</button>
             <button type="button" class="as-btn" data-as-act="goto-convergence-only">仅打开多世界合成台</button>`
          : canJumpLib
            ? `<button type="button" class="as-btn as-btn-primary" data-as-act="goto-convergence-only">前往多世界包库查看</button>`
            : ''}
      </div>`;
  }

  function updateRowRoleInPlace(row: HTMLElement | null, gKey: string, role: SplitGroupRole): void {
    if (!row) return;
    row.dataset.role = role;
    row.dataset.mergedInto = '';
    row.classList.remove('is-role-primary', 'is-role-secondary', 'is-role-shared', 'is-role-ignore', 'is-role-merged');
    row.classList.add(`is-role-${role}`);
    row.querySelector('[data-as-merged-badge]')?.remove();
    const sel = row.querySelector<HTMLSelectElement>('[data-as-merge-group]');
    if (sel) sel.value = '';
    for (const seg of row.querySelectorAll<HTMLButtonElement>('[data-as-role-val]')) {
      const on = seg.dataset.asRoleVal === role;
      seg.classList.toggle('is-on', on);
      seg.setAttribute('aria-pressed', String(on));
    }
    const metaEl = row.querySelector<HTMLElement>('.as-group-meta');
    if (metaEl) {
      const existingBtn = metaEl.querySelector<HTMLButtonElement>('[data-as-scope]');
      const canScope = Boolean(opts.onApplyReadingScope) && (role === 'primary' || role === 'secondary');
      const scopeTarget = role === 'primary' ? 'primary' : gKey;
      if (canScope) {
        if (existingBtn) {
          existingBtn.dataset.asScope = scopeTarget;
        } else {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'as-link-btn';
          btn.dataset.asScope = scopeTarget;
          btn.title = '切回解析界面，仅精读此世界分组与共享规则';
          btn.textContent = '仅精读此界';
          if (sel) metaEl.insertBefore(btn, sel);
          else metaEl.appendChild(btn);
        }
      } else if (existingBtn) {
        existingBtn.remove();
      }
    }
  }

  function renderAll(preserveList = false): void {
    pruneInvalidMerges();
    const plan = validateSplitPlan(summary, roles, mergeInto);
    const unitHint = totalUnits > totalUniqueEntries ? `（切 ${totalUnits} 段）` : '';
    summaryBarEl.innerHTML = `<span class="as-summary-main">${esc(plan.summaryText)}</span>
      <span class="as-summary-sub">共 ${interactiveGroups.length} 个分组 · ${totalUniqueEntries} 条原书条目${unitHint} · 已确认 ${totalApprovedUnits} 段${hasPackFallback && totalApprovedUnits === 0 ? ' · 可直接拆现有历史包' : ''}</span>`;

    if (!receipt && skippedSummary.totalSkippedEntries > 0 && skippedSummary.noticeText) {
      skippedNoteEl.hidden = false;
      skippedNoteEl.textContent = skippedSummary.noticeText;
    } else {
      skippedNoteEl.hidden = true;
      skippedNoteEl.textContent = '';
    }

    const allErrors = [...plan.errors, ...(receipt && !receipt.ok ? receipt.errors : [])];
    if (allErrors.length) {
      alertBoxEl.hidden = false;
      alertBoxEl.textContent = allErrors.join(' ');
    } else {
      alertBoxEl.hidden = true;
      alertBoxEl.textContent = '';
    }

    const allWarnings = [...plan.warnings];
    if (!totalApprovedUnits && !hasPackFallback) {
      allWarnings.push('当前还没有已审核确认的解析片段：可先点任意世界行旁的「仅精读此界」逐界解析，解析确认后再一键 0 费用拆出单世界母包。');
    }
    if (allWarnings.length && !receipt) {
      warnBoxEl.hidden = false;
      warnBoxEl.textContent = allWarnings.join(' ');
    } else {
      warnBoxEl.hidden = true;
      warnBoxEl.textContent = '';
    }

    workspaceViewEl.hidden = Boolean(receipt);
    renderReceiptView();
    if (!receipt) {
      renderAliasMergeBar();
      renderConflictBar();
      if (!preserveList) renderGroupList();
    }

    applyScopeBtn.hidden = Boolean(receipt) || !opts.onApplyReadingScope;
    applyScopeBtn.disabled = busy || plan.primaryGroups.length === 0;
    executeSplitBtn.hidden = Boolean(receipt);
    executeSplitBtn.disabled = busy || !plan.valid || (!totalApprovedUnits && !hasPackFallback);
    executeSplitBtn.textContent = busy ? '正在本机拆轨并入库…' : '一键拆出单世界母包（0 费用）';

    statusEl.textContent = statusText;
    statusEl.classList.toggle('is-error', statusError);
  }

  async function runModeASplit(): Promise<void> {
    if (busy) return;
    pruneInvalidMerges();
    const plan = validateSplitPlan(summary, roles, mergeInto);
    if (!plan.valid) {
      statusText = plan.errors[0] || '分组分配未通过校验。';
      statusError = true;
      renderAll();
      return;
    }

    busy = true;
    statusText = '正在按分组拆分单世界母包（本机 0 费用）…';
    statusError = false;
    renderAll();

    try {
      const bundle = totalApprovedUnits > 0
        ? splitAtlasCacheByGroups({
            bookTitle: opts.bookTitle,
            sourceBookHash: opts.sourceBookHash,
            units: opts.units,
            cache: opts.cache,
            groupSummary: summary,
            roles,
            mergeInto,
            aliases: opts.aliases,
            fallbackOrigin: opts.fallbackOrigin,
          })
        : opts.existingPack
          ? splitCanonPackByGroups({
              pack: opts.existingPack,
              bookTitle: opts.bookTitle,
              sourceBookHash: opts.sourceBookHash,
              groupSummary: summary,
              roles,
              mergeInto,
              units: opts.units,
            })
          : {
              ok: false,
              sourceBookTitle: opts.bookTitle,
              sourceBookHash: opts.sourceBookHash,
              worlds: [],
              skipped: [],
              warnings: [],
              errors: ['尚无已审核确认的解析片段，请先解析并确认后再拆轨。'],
            };

      if (!bundle.ok) {
        statusText = bundle.errors[0] || '拆轨未能完成。';
        statusError = true;
        busy = false;
        alertBoxEl.hidden = false;
        alertBoxEl.textContent = bundle.errors.join(' ');
        renderAll();
        return;
      }

      const saved = await executeSplitToMotherPacks(bundle, {
        owner: opts.owner,
        onSplitConflict: conflictMode,
      });
      busy = false;
      if (!saved.ok) {
        receipt = saved;
        statusText = saved.errors[0] || '保存单世界母包失败。';
        statusError = true;
        renderAll();
        return;
      }

      receipt = saved;
      persistStateToSession();
      statusText = `已成功拆出并入库 ${saved.items.length} 份单世界母包（0 费用）。`;
      statusError = false;
      opts.onSplitSaved?.(saved);
      renderAll();
    } catch (err) {
      busy = false;
      const msg = err instanceof Error ? err.message : String(err ?? '未知错误');
      statusText = `拆轨失败：${msg}`;
      statusError = true;
      renderAll();
    }
  }

  function closeWizard(): void {
    persistStateToSession();
    try {
      if (dialog.open) dialog.close();
    } catch {
      // ignore
    }
    dialog.remove();
  }

  searchInputEl.addEventListener('input', () => {
    searchQuery = searchInputEl.value;
    renderGroupList();
  });

  dialog.addEventListener('change', (ev) => {
    const target = ev.target as HTMLSelectElement | null;
    if (!target || !target.matches('[data-as-merge-group]')) return;
    const gKey = target.dataset.asMergeGroup || '';
    const hostKey = target.value.trim();
    if (!gKey) return;
    if (hostKey && hostKey !== gKey) {
      mergeInto[gKey] = hostKey;
      const host = summary.groups.find((x) => x.key === hostKey);
      const child = summary.groups.find((x) => x.key === gKey);
      statusText = `已将「${child?.label || gKey}」并入「${host?.label || hostKey}」（共享同一根轨道）。`;
    } else {
      delete mergeInto[gKey];
      const child = summary.groups.find((x) => x.key === gKey);
      statusText = `已取消「${child?.label || gKey}」的并入设置。`;
    }
    statusError = false;
    persistStateToSession();
    const prevScroll = listWrapEl.scrollTop;
    renderAll(false);
    listWrapEl.scrollTop = prevScroll;
    void refreshConflictMatches();
  });

  dialog.addEventListener('click', (ev) => {
    const target = ev.target as HTMLElement | null;
    if (!target) return;

    const roleBtn = target.closest<HTMLButtonElement>('[data-as-role-group]');
    if (roleBtn) {
      const gKey = roleBtn.dataset.asRoleGroup || '';
      const val = roleBtn.dataset.asRoleVal as SplitGroupRole | undefined;
      if (gKey && (val === 'primary' || val === 'secondary' || val === 'shared' || val === 'ignore')) {
        if (roles[gKey] === val && !mergeInto[gKey]) return;
        const detachesDependents = Object.values(mergeInto).includes(gKey) && val !== 'primary' && val !== 'secondary';
        const hadOwnMerge = Boolean(mergeInto[gKey]);
        delete mergeInto[gKey];
        roles[gKey] = val;
        persistStateToSession();
        statusError = false;
        if (detachesDependents || hadOwnMerge) {
          const prevScroll = listWrapEl.scrollTop;
          renderAll(false);
          listWrapEl.scrollTop = prevScroll;
        } else {
          updateRowRoleInPlace(roleBtn.closest<HTMLElement>('.as-group-row'), gKey, val);
          // Refresh merge-target dropdowns in place without detaching rows
          const validMerges = resolveValidMergeMap(summary, roles, mergeInto);
          for (const rowEl of listWrapEl.querySelectorAll<HTMLElement>('.as-group-row')) {
            const rk = rowEl.dataset.groupKey || '';
            const grp = summary.groups.find((x) => x.key === rk);
            const selEl = rowEl.querySelector<HTMLSelectElement>('[data-as-merge-group]');
            if (!grp || !selEl) continue;
            const curVal = validMerges.get(rk) || '';
            const hosts = orderedGroups.filter(
              (h) => h.key !== rk && !validMerges.has(h.key) && (roles[h.key] === 'primary' || roles[h.key] === 'secondary'),
            );
            selEl.innerHTML = [
              '<option value="">并入 → 选择目标世界…</option>',
              ...hosts.map((h) => {
                const tag = roles[h.key] === 'primary' ? '主世界' : '副世界';
                return `<option value="${esc(h.key)}"${curVal === h.key ? ' selected' : ''}>并入 → ${esc(h.label)}（${tag}）</option>`;
              }),
            ].join('');
          }
          renderAll(true);
        }
        void refreshConflictMatches();
      }
      return;
    }

    const scopeBtn = target.closest<HTMLButtonElement>('[data-as-scope]');
    if (scopeBtn && opts.onApplyReadingScope) {
      const bucket = scopeBtn.dataset.asScope || 'primary';
      const { keys, unitHashes, label } = buildReadingScopeForBucket(summary, roles, bucket, mergeInto);
      persistStateToSession();
      closeWizard();
      opts.onApplyReadingScope(keys, label, unitHashes);
      return;
    }

    const conflictBtn = target.closest<HTMLButtonElement>('[data-as-conflict]');
    if (conflictBtn) {
      const mode = conflictBtn.dataset.asConflict;
      if (mode === 'overwrite' || mode === 'save_as') {
        conflictMode = mode;
        renderConflictBar();
      }
      return;
    }

    const actBtn = target.closest<HTMLButtonElement>('[data-as-act]');
    if (!actBtn) return;
    const act = actBtn.dataset.asAct;

    if (act === 'close') {
      closeWizard();
      return;
    }
    if (act === 'clear-search') {
      searchQuery = '';
      searchInputEl.value = '';
      renderGroupList();
      searchInputEl.focus();
      return;
    }
    if (act === 'merge-short-full') {
      const pairs = detectShortFullNamePairs(summary, roles, mergeInto);
      let mergedNow = 0;
      for (const p of pairs) {
        if (roles[p.recommendedHostKey] !== 'primary' && roles[p.recommendedHostKey] !== 'secondary') {
          roles[p.recommendedHostKey] = 'secondary';
        }
        mergeInto[p.recommendedChildKey] = p.recommendedHostKey;
        mergedNow++;
      }
      pruneInvalidMerges();
      orderedGroups = sortGroupsForWizardDisplay(interactiveGroups, roles, mergeInto);
      persistStateToSession();
      statusText = mergedNow > 0
        ? `已将 ${mergedNow} 组简称/全称同名分组合并到对应世界轨道（可随时通过「并入 →」下拉取消）。`
        : '当前没有待合并的简称/全称同名分组。';
      statusError = false;
      renderAll(false);
      listWrapEl.scrollTop = 0;
      void refreshConflictMatches();
      return;
    }
    if (act === 'smart-defaults') {
      const suggested = suggestDefaultGroupRoles(summary);
      for (const k of Object.keys(mergeInto)) delete mergeInto[k];
      for (const g of summary.groups) roles[g.key] = suggested[g.key] ?? 'ignore';
      if (anchorGroup) roles[ANCHOR_GROUP_KEY] = 'ignore';
      orderedGroups = sortGroupsForWizardDisplay(interactiveGroups, roles, mergeInto);
      persistStateToSession();
      statusText = '已按智能规则恢复默认分组角色（大世界按体量置顶，系统/规则组自动归入共享或忽略）。';
      statusError = false;
      renderAll(false);
      listWrapEl.scrollTop = 0;
      void refreshConflictMatches();
      return;
    }
    if (act === 'all-primary') {
      for (const k of Object.keys(mergeInto)) delete mergeInto[k];
      for (const g of interactiveGroups) {
        if (roles[g.key] !== 'shared' && roles[g.key] !== 'ignore') {
          roles[g.key] = 'primary';
        }
      }
      orderedGroups = sortGroupsForWizardDisplay(interactiveGroups, roles, mergeInto);
      persistStateToSession();
      statusText = '已将所有非共享、非忽略分组统一归入主世界。';
      statusError = false;
      renderAll(false);
      listWrapEl.scrollTop = 0;
      void refreshConflictMatches();
      return;
    }
    if (act === 'reset-ignore') {
      for (const k of Object.keys(mergeInto)) delete mergeInto[k];
      let keptPrimary = false;
      for (const g of orderedGroups) {
        if (!keptPrimary && roles[g.key] === 'primary') {
          keptPrimary = true;
          continue;
        }
        if (roles[g.key] !== 'shared') {
          roles[g.key] = 'ignore';
        }
      }
      orderedGroups = sortGroupsForWizardDisplay(interactiveGroups, roles, mergeInto);
      persistStateToSession();
      statusText = '已保留 1 个主世界与共享规则组，其余分组重置为忽略。';
      statusError = false;
      renderAll(false);
      listWrapEl.scrollTop = 0;
      void refreshConflictMatches();
      return;
    }
    if (act === 'apply-primary-scope' && opts.onApplyReadingScope) {
      const { keys, unitHashes, label } = buildReadingScopeForBucket(summary, roles, 'primary', mergeInto);
      persistStateToSession();
      closeWizard();
      opts.onApplyReadingScope(keys, label, unitHashes);
      return;
    }
    if (act === 'execute-split') {
      void runModeASplit();
      return;
    }
    if (act === 'back-to-assign') {
      receipt = null;
      renderAll(false);
      void refreshConflictMatches();
      return;
    }
    if (act === 'goto-convergence-nle' || act === 'goto-convergence-only') {
      if (!receipt?.primaryMotherId || !opts.onOpenConvergence) return;
      const handoff: AtlasSplitConvergenceHandoff = {
        primaryMotherId: receipt.primaryMotherId,
        secondaryMotherIds: [...receipt.secondaryMotherIds],
        autoOpenNle: act === 'goto-convergence-nle' && receipt.secondaryMotherIds.length >= 1,
      };
      closeWizard();
      opts.onOpenConvergence(handoff);
      return;
    }
  });

  dialog.addEventListener('cancel', (ev) => {
    ev.preventDefault();
    if (!busy) closeWizard();
  });

  dialog.__splitDebug = (): AtlasSplitDebugSnapshot => {
    const plan = validateSplitPlan(summary, roles, mergeInto);
    const validMerges = resolveValidMergeMap(summary, roles, mergeInto);
    return {
      groupCount: interactiveGroups.length,
      visibleGroupCount: filteredGroups().length,
      detectedAxis,
      searchQuery,
      roles: { ...roles },
      mergeInto: { ...mergeInto },
      shortFullPairCount: detectShortFullNamePairs(summary, roles, mergeInto).length,
      orderedLabels: orderedGroups.map((g) => g.label),
      topRows: orderedGroups.slice(0, 12).map((g) => ({
        label: g.label,
        role: validMerges.has(g.key) ? 'merged' : (roles[g.key] ?? 'ignore'),
        entryCount: groupEntryCount(g),
        unitCount: groupUnitCount(g),
      })),
      skippedTotal: skippedSummary.totalSkippedEntries,
      skippedNotice: skippedSummary.noticeText,
      anchorSkippedCount,
      plan,
      conflictMode,
      conflictCount: existingSplitMatches.size,
      hasReceipt: Boolean(receipt),
      receipt,
    };
  };

  document.body.appendChild(dialog);
  if (typeof dialog.showModal === 'function') {
    dialog.showModal();
  } else {
    dialog.setAttribute('open', '');
  }
  renderAll(false);
  listWrapEl.scrollTop = 0;
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => {
      if (dialog.isConnected) listWrapEl.scrollTop = 0;
    });
  }
  void refreshConflictMatches();
  return dialog;
}

/** Clear in-memory role & merge assignments cache (used by tests). */
export function clearAtlasSplitSessionMemoryForTests(): void {
  sessionSplitMemory.clear();
}
