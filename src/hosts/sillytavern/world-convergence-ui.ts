// Global Mother World Pack Library & Multi-World Convergence Forge modal (WorldLoom M26 / M27).
// Dual-tab plain-language UI, dark/light semantic themed, Top Layer promoted, 0-cost local preview,
// mandatory rollback backup lock before mid-game merge, collapsible 4-8 world forge slots.
import {
  CONVERGENCE_SYNTH_PREFIX,
  DEFAULT_WORLD_COLORS,
  MAX_CONVERGENCE_WORLDS,
  computeCalendarOffsetMinutes,
  computeDualTrackAlignmentPreview,
  computeEffectiveTimeRate,
  demoteTopLayer,
  detectCrossEraMismatch,
  extractWorldEraClusters,
  formatTick,
  getLang,
  normalizeWorldKey,
  normalizeWorldTitle,
  parseDateLabel,
  parseOriginLabel,
  parseTickLabel,
  planMidGamePreMergeRecords,
  promoteTopLayer,
  summarizeWorldTimeSpan,
  t,
  validatePackText,
  weaveWorldPacks,
  type CalendarAlignMode,
  type CalendarAlignSpec,
  type CanonEngine,
  type CanonPack,
  type ConvergenceConfig,
  type ConvergenceLink,
  type ConvergenceLinkKind,
  type ConvergenceTiming,
  type ConvergenceTopology,
  type ConvergenceWorld,
  type DualTrackBinDetail,
  type DualTrackPreview,
  type DualTrackViewMode,
  type EraMismatchAssessment,
  type LintIssue,
  type LoadedPack,
  type WeaveResult,
  type WeaveWorldInput,
  type WorldEraCluster,
  type WorldTimeSpanSummary,
} from '../../core/index';
import {
  exportMotherPackFilename,
  getMotherPack,
  importFromStLibrary,
  listMotherPacks,
  removeMotherPack,
  saveMotherPack,
  updateMotherPackMeta,
  type MotherPackSourceKind,
  type MotherWorldPackMeta,
} from './mother-pack-store';
import { listLibrary, loadFromLibrary, type LibraryEntry } from './library';

export interface WorldConvergenceModalOptions {
  engine: CanonEngine;
  onMerged?: () => void;
  onBindNewPack?: (packText: string, convergence: ConvergenceConfig) => void;
  onOpenGraph3D?: () => void;
  onImportBackup?: () => void;
  onUnbindCampaign?: () => void | Promise<void>;
  toast?: (kind: 'info' | 'success' | 'warning' | 'error', msg: string) => void;
  initialTab?: 'library' | 'forge';
}

const MODAL_ID = 'ce-convergence';
const MINUTES_PER_DAY = 1440;
const MAX_TOTAL_WORLDS = MAX_CONVERGENCE_WORLDS;
const CLOSE_ICON =
  '<svg class="ce-symbol" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';

type ModalTab = 'library' | 'forge';
type ForgeMode = 'midgame' | 'new';

interface OriginDate {
  y: number;
  m: number;
  d: number;
}

interface SecondaryDraft {
  slotId: string;
  motherId: string;
  worldKey: string;
  label: string;
  colorHex: string;
  linkKind: ConvergenceTopology;
  timeRate: number;
  timing: ConvergenceTiming;
  atInput: string;
  alignMode: CalendarAlignMode;
  dayOffset: number;
  anchorMainInput: string;
  anchorSubInput: string;
  anchorMainTouched?: boolean;
  anchorSubTouched?: boolean;
  selectedEraClusterId?: string;
  linkTitle: string;
  linkDescription: string;
  omenEnabled: boolean;
  omenDays: number;
  splitEnabled: boolean;
  splitAtInput: string;
  advOpen: boolean;
  expanded: boolean;
  dtViewMode?: DualTrackViewMode;
  dtViewMinTick?: number | null;
  dtViewMaxTick?: number | null;
}

interface PreviewSnapshot {
  ok: boolean;
  packText?: string;
  pack?: CanonPack;
  loaded?: LoadedPack;
  config?: ConvergenceConfig;
  addedWorldKeys: string[];
  worldCount: number;
  entityCount: number;
  eventCount: number;
  synthCount: number;
  preMergeCount: number;
  mergeTick: number;
  timeSpanStart: string;
  timeSpanEnd: string;
  errors: string[];
  warnings: string[];
}

interface MidGameReceipt {
  worldsLabel: string;
  preMergeSettledCount: number;
  totalWorlds: number;
}

let activeCloseFn: (() => void) | null = null;

function isEn(): boolean {
  return getLang() === 'en';
}

function tr(zh: string, en: string): string {
  return isEn() ? en : zh;
}

function tf(key: string, vars: Record<string, string | number>): string {
  let out = t(key);
  for (const [k, v] of Object.entries(vars)) {
    out = out.replaceAll(`{${k}}`, String(v));
  }
  return out;
}

function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]!));
}

function triggerDownload(filename: string, content: string): void {
  if (typeof document === 'undefined') return;
  const a = document.createElement('a');
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore revoke errors in shims
    }
    a.remove();
  }, 1000);
}

function tickToCalendarDateParts(tick: number, origin: OriginDate): { y: number; m: number; d: number; hh: number; mm: number; day: number } {
  const day = Math.floor(tick / MINUTES_PER_DAY);
  const rem = tick - day * MINUTES_PER_DAY;
  const hh = Math.floor(rem / 60);
  const mm = rem % 60;
  const dt = new Date(0);
  dt.setUTCFullYear(origin.y, origin.m - 1, origin.d);
  dt.setUTCHours(0, 0, 0, 0);
  dt.setUTCDate(dt.getUTCDate() + day);
  return {
    y: dt.getUTCFullYear(),
    m: dt.getUTCMonth() + 1,
    d: dt.getUTCDate(),
    hh,
    mm,
    day,
  };
}

function padYear(y: number): string {
  return y < 0 ? `-${String(-y).padStart(4, '0')}` : String(y).padStart(4, '0');
}

function formatTickClean(tick: number, origin: OriginDate | null): string {
  if (origin) {
    const p = tickToCalendarDateParts(tick, origin);
    // Date.UTC treats years 0..99 as 1900..1999 in JS; use exact D<day> HH:MM for pre-100 AD anchors so parseFlexibleTickInput round-trips losslessly.
    if (p.y < 100) {
      return `D${p.day} ${String(p.hh).padStart(2, '0')}:${String(p.mm).padStart(2, '0')}`;
    }
    return `${padYear(p.y)}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')} ${String(p.hh).padStart(2, '0')}:${String(p.mm).padStart(2, '0')}`;
  }
  const full = formatTick(tick, null);
  return full;
}

function formatSpanEndpoint(tick: number, origin: OriginDate | null, monthOnly = false): string {
  if (origin) {
    const p = tickToCalendarDateParts(tick, origin);
    const yStr = padYear(p.y);
    const mStr = String(p.m).padStart(2, '0');
    if (monthOnly) return `${yStr}-${mStr}`;
    return `${yStr}-${mStr}-${String(p.d).padStart(2, '0')}`;
  }
  const day = Math.floor(tick / MINUTES_PER_DAY);
  return isEn() ? `Day ${day}` : `第 ${day} 天`;
}

function formatSpanRange(lo: number, hi: number, origin: OriginDate | null, preferMonth = false): string {
  if (!origin) {
    const a = formatSpanEndpoint(lo, null);
    const b = formatSpanEndpoint(hi, null);
    return a === b ? a : `${a} ～ ${b}`;
  }
  const pa = tickToCalendarDateParts(lo, origin);
  const pb = tickToCalendarDateParts(hi, origin);
  const spanDays = Math.abs(hi - lo) / MINUTES_PER_DAY;
  const useMonth = preferMonth && spanDays >= 60 && !(pa.y === pb.y && pa.m === pb.m);
  const a = formatSpanEndpoint(lo, origin, useMonth);
  const b = formatSpanEndpoint(hi, origin, useMonth);
  return a === b ? a : `${a} ～ ${b}`;
}

function formatEraGapPlain(assessment: EraMismatchAssessment): string {
  if (assessment.gapYears >= 1) {
    return isEn() ? `${assessment.gapYears} years` : `${assessment.gapYears} 年`;
  }
  return isEn() ? `${assessment.gapDays} days` : `${assessment.gapDays} 天`;
}

function formatEraClusterRange(startTick: number, endTick: number, origin: OriginDate | null): string {
  if (origin) {
    const a = formatSpanEndpoint(startTick, origin, true);
    const b = formatSpanEndpoint(endTick, origin, true);
    return a === b ? a : `${a} ～ ${b}`;
  }
  const a = formatSpanEndpoint(startTick, null);
  const b = formatSpanEndpoint(endTick, null);
  return a === b ? a : `${a} ～ ${b}`;
}

function truncateEraTitle(title: string, maxChars = 28): string {
  const clean = String(title ?? '').trim();
  const chars = Array.from(clean);
  if (chars.length <= maxChars) return clean;
  return `${chars.slice(0, Math.max(1, maxChars - 1)).join('')}…`;
}

function formatDualTrackTickLabel(tick: number, spanMinutes: number, origin: OriginDate | null): string {
  if (origin) {
    const spanDays = Math.abs(spanMinutes) / MINUTES_PER_DAY;
    return formatSpanEndpoint(tick, origin, spanDays >= 90);
  }
  return formatSpanEndpoint(tick, null);
}

function formatTimeRateBadge(rate: number): string {
  const clean = Number.isInteger(rate) ? String(rate) : String(Math.round(rate * 100) / 100);
  return `${clean}×`;
}

function formatTickReadable(tick: number, origin: OriginDate | null): string {
  if (origin) return formatTick(tick, origin);
  const day = Math.floor(tick / MINUTES_PER_DAY);
  const rem = tick - day * MINUTES_PER_DAY;
  const hh = String(Math.floor(rem / 60)).padStart(2, '0');
  const mm = String(rem % 60).padStart(2, '0');
  return isEn() ? `Day ${day} ${hh}:${mm}` : `第 ${day} 天 ${hh}:${mm}`;
}

/**
 * Parse intuitive user-entered story time:
 * - "2021-06-01", "2021-06-01 08:30", "2021/6/1", "2021年6月1日 08:00"
 * - "D30", "D30 08:00", "Day 30 08:00", "第 30 天", "第30天 08:30", "-5 12:00"
 */
export function parseFlexibleTickInput(raw: string, origin: OriginDate | null): number | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;

  const directTick = parseTickLabel(s);
  if (directTick !== null) return directTick;

  const zhDay = s.match(/^(?:第\s*|d(?:ay)?\s*)(-?\d+)\s*(?:天|日)?(?:\s+(\d{1,2}):(\d{2}))?$/i);
  if (zhDay) {
    const day = Number(zhDay[1]);
    const hh = zhDay[2] !== undefined ? Number(zhDay[2]) : 8;
    const mm = zhDay[3] !== undefined ? Number(zhDay[3]) : 0;
    if (Number.isFinite(day) && hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      return day * MINUTES_PER_DAY + hh * 60 + mm;
    }
    return null;
  }

  const normalizedDate = s
    .replace(/(\d{1,6})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?/, '$1-$2-$3')
    .replace(/(\d{1,6})\/(\d{1,2})\/(\d{1,2})/, '$1-$2-$3');
  const dateTick = parseDateLabel(normalizedDate, origin);
  if (dateTick !== null) return dateTick;

  const plainDay = s.match(/^(-?\d+)$/);
  if (plainDay) {
    const day = Number(plainDay[1]);
    if (Number.isFinite(day)) return day * MINUTES_PER_DAY + 480;
  }
  return null;
}

function sourceKindLabel(kind: MotherPackSourceKind): string {
  if (isEn()) {
    if (kind === 'current') return 'Current chat';
    if (kind === 'library') return 'Pack library';
    if (kind === 'studio') return 'Forged / Studio';
    return 'Local upload';
  }
  if (kind === 'current') return '当前局收录';
  if (kind === 'library') return '历史包库';
  if (kind === 'studio') return '工作台合成';
  return '本地上传';
}

function formatOffsetPlain(offsetMinutes: number): string {
  const roundedDays = Math.round((offsetMinutes / MINUTES_PER_DAY) * 10) / 10;
  if (Math.abs(offsetMinutes) < 1) {
    return tr('同步对齐（不平移天数）', 'Aligned directly (0 day shift)');
  }
  if (offsetMinutes > 0) {
    return tr(`副世界时间线整体延后 ${roundedDays} 天`, `Secondary timeline shifted +${roundedDays} days later`);
  }
  return tr(`副世界时间线整体提前 ${Math.abs(roundedDays)} 天`, `Secondary timeline shifted ${Math.abs(roundedDays)} days earlier`);
}

function localizeWeaveIssue(issue: LintIssue): string {
  const msg = String(issue.message || '').trim();
  if (!isEn()) {
    if (/Expected 1 to \d+ worlds/i.test(msg)) return `世界数量须在 1 到 ${MAX_CONVERGENCE_WORLDS} 个之间。`;
    if (/Expected exactly 1 primary world/i.test(msg)) return '需要且只能指定 1 个主世界。';
    if (/Duplicate worldKey/i.test(msg)) return '存在重复的世界标识，请调整副世界名称或移除重复项。';
    if (/不能重复并入|Duplicate world (?:pack|title)/i.test(msg)) return msg;
    if (/atTick must be a finite number/i.test(msg)) return '融合发生时刻格式有误，请输入有效的日期或天数。';
    if (/schema:\s*/i.test(msg)) {
      return `合包结构检查未通过：${msg.replace(/^schema:\s*/i, '')}`;
    }
    return msg || '合包校验发现异常，请检查世界包完整性。';
  }
  return msg || 'Validation reported an issue.';
}

function formatErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return String(err ?? tr('未知错误', 'Unknown error'));
}

function pickNextColor(currentHex: string): string {
  const idx = DEFAULT_WORLD_COLORS.findIndex((c) => c.toLowerCase() === String(currentHex || '').toLowerCase());
  return DEFAULT_WORLD_COLORS[(idx + 1 + DEFAULT_WORLD_COLORS.length) % DEFAULT_WORLD_COLORS.length];
}

function pickUnusedColor(usedColors: Iterable<string>, fallbackIndex: number): string {
  const used = new Set([...usedColors].map((c) => c.toLowerCase()));
  for (const hex of DEFAULT_WORLD_COLORS) {
    if (!used.has(hex.toLowerCase())) return hex;
  }
  return DEFAULT_WORLD_COLORS[fallbackIndex % DEFAULT_WORLD_COLORS.length];
}

function allocateWorldKey(rawBase: string, usedKeys: Set<string>, index: number): string {
  let candidate = normalizeWorldKey(rawBase, index);
  let seq = index;
  while (usedKeys.has(candidate)) {
    seq++;
    candidate = normalizeWorldKey(`w${seq}`, seq);
  }
  usedKeys.add(candidate);
  return candidate;
}

/** Close any open World Convergence modal cleanly. */
export function closeWorldConvergenceModal(): void {
  activeCloseFn?.();
}

/**
 * Open the dual-tab Mother World Pack Library & Multi-World Convergence Forge modal.
 * Promoted to native Top Layer via `promoteTopLayer` with automatic cleanup via `demoteTopLayer`.
 */
export function openWorldConvergenceModal(opts: WorldConvergenceModalOptions): HTMLElement {
  closeWorldConvergenceModal();

  const { engine } = opts;
  const priorFocus = (typeof document !== 'undefined' ? document.activeElement : null) as { focus?: () => void } | null;

  let fallbackCurrentPackJson: string | null = null;

  // Read current campaign snapshot (read-only)
  const readCurrentCampaignInfo = () => {
    const camp = engine.campaign?.() ?? null;
    const directPackJson = typeof engine.currentPackJson === 'function' ? engine.currentPackJson() : null;
    const packJson = directPackJson || fallbackCurrentPackJson;
    const conv = typeof engine.getConvergence === 'function' ? engine.getConvergence() : null;
    let loaded: LoadedPack | null = null;
    if (packJson) {
      const v = validatePackText(packJson);
      if (v.ok && v.loaded) loaded = v.loaded;
    }
    const origin = loaded ? parseOriginLabel(loaded.pack.calendar?.origin_label) : (camp?.binding?.originDate ?? null);
    const nowTick = (() => {
      try {
        const n = engine.storyNow?.();
        if (typeof n === 'number' && Number.isFinite(n)) return n;
      } catch {
        // ignore
      }
      if (camp?.binding?.startTick !== undefined) return camp.binding.startTick;
      if (loaded) return loaded.coverage.start;
      return 480;
    })();
    const startTick = camp?.binding?.startTick ?? loaded?.coverage.start ?? 0;
    return {
      camp,
      enabled: Boolean(camp?.enabled && loaded),
      canCapture: Boolean(packJson && loaded),
      packJson,
      loaded,
      origin,
      nowTick,
      startTick,
      existingConv: conv,
    };
  };

  let curInfo = readCurrentCampaignInfo();
  let activeTab: ModalTab = opts.initialTab ?? 'library';
  let forgeMode: ForgeMode = curInfo.enabled ? 'midgame' : 'new';
  let userPickedNewPrimary = false;

  // Library state
  let motherPacks: MotherWorldPackMeta[] = [];
  let libraryLoading = true;
  let libSearch = '';
  let importDrawerOpen = false;
  let pendingDeleteId: string | null = null;
  let feedback: { kind: 'info' | 'success' | 'warning' | 'error'; text: string } | null = null;

  // Loaded pack cache keyed by motherId
  const loadedPackCache = new Map<string, LoadedPack>();

  // Forge state
  let newPrimaryMotherId = '';
  let newPrimaryLabel = '';
  let newPrimaryColor: string = DEFAULT_WORLD_COLORS[0];
  let customMergedTitle = '';
  let secondaryDrafts: SecondaryDraft[] = [];
  let subFilter = '';
  let slotSeq = 0;

  let preview: PreviewSnapshot | null = null;
  let previewRunning = false;
  let previewRunId = 0;
  let previewTimer: ReturnType<typeof setTimeout> | null = null;

  let backupDownloaded = false;
  let busy = false;
  let midGameReceipt: MidGameReceipt | null = null;
  let newPackReceipt: { title: string; worldCount: number } | null = null;
  let removalBlockedReason: { worldLabel: string; kind: 'played' | 'missing_pack' } | null = null;

  const notify = (kind: 'info' | 'success' | 'warning' | 'error', text: string) => {
    feedback = { kind, text };
    renderFeedback();
    opts.toast?.(kind, text);
  };

  // DOM shell
  const backdrop = document.createElement('div');
  backdrop.id = MODAL_ID;
  backdrop.className = 'canon-modal-backdrop m26-backdrop';

  const hiddenFileInput = document.createElement('input');
  hiddenFileInput.type = 'file';
  hiddenFileInput.accept = '.json,application/json';
  hiddenFileInput.hidden = true;
  hiddenFileInput.className = 'm26-file-input';

  backdrop.innerHTML = `
    <div class="m26-modal" role="dialog" aria-modal="true" aria-labelledby="m26-modal-title">
      <header class="m26-header">
        <div class="m26-head-text">
          <h3 id="m26-modal-title" class="m26-title">${esc(t('m26_modalTitle'))}</h3>
          <p class="m26-subtitle">${esc(t('m26_modalSubtitle'))}</p>
        </div>
        <button type="button" class="m26-close" data-m26-act="close" aria-label="${esc(t('close'))}" title="${esc(t('close'))}">${CLOSE_ICON}</button>
      </header>
      <div class="m26-guide-bar" data-m26-guide role="note">
        <span class="m26-guide-step" data-m26-step="1">${esc(t('m26_guideStep1'))}</span>
        <span class="m26-guide-arrow" aria-hidden="true">→</span>
        <span class="m26-guide-step" data-m26-step="2">${esc(t('m26_guideStep2'))}</span>
      </div>
      <div class="m26-tabs" role="tablist" aria-label="${esc(t('m26_modalTitle'))}">
        <button type="button" class="m26-tab" role="tab" data-m26-tab="library" aria-selected="true">
          <span>${esc(t('m26_tabLibrary'))}</span>
          <span class="m26-tab-badge" data-m26-lib-count>0</span>
        </button>
        <button type="button" class="m26-tab" role="tab" data-m26-tab="forge" aria-selected="false">
          <span>${esc(t('m26_tabForge'))}</span>
          <span class="m26-tab-badge" data-m26-sub-count>0</span>
        </button>
      </div>
      <div class="m26-feedback" data-m26-feedback role="status" hidden></div>
      <div class="m26-body">
        <section class="m26-pane" data-m26-pane="library" role="tabpanel">
          <p class="m26-intro">${esc(t('m26_libIntro'))}</p>
          <div class="m26-lib-toolbar">
            <button type="button" class="m26-btn m26-btn-primary" data-m26-act="capture-current" title="${esc(t('m26_libCaptureCurrentTip'))}">${esc(t('m26_libCaptureCurrent'))}</button>
            <button type="button" class="m26-btn" data-m26-act="toggle-import-drawer" aria-expanded="false" title="${esc(t('m26_libImportFromPacksTip'))}">${esc(t('m26_libImportFromPacks'))}</button>
            <button type="button" class="m26-btn" data-m26-act="upload-local" title="${esc(t('m26_libUploadLocalTip'))}">${esc(t('m26_libUploadLocal'))}</button>
          </div>
          <div class="m26-lib-note" data-m26-capture-hint hidden></div>
          <div class="m26-import-drawer" data-m26-import-drawer hidden></div>
          <div class="m26-search-row">
            <input type="search" class="m26-input m26-lib-search" data-m26-lib-search placeholder="${esc(t('m26_libSearchPlaceholder'))}" aria-label="${esc(t('m26_libSearchPlaceholder'))}">
          </div>
          <div class="m26-pack-grid" data-m26-pack-grid></div>
        </section>
        <section class="m26-pane" data-m26-pane="forge" role="tabpanel" hidden>
          <div class="m26-forge-root" data-m26-forge-root></div>
          <div class="m26-preview-slot" data-m26-preview-slot></div>
          <div class="m26-exec-slot" data-m26-exec-slot></div>
        </section>
      </div>
    </div>
  `;
  backdrop.appendChild(hiddenFileInput);

  const feedbackEl = backdrop.querySelector<HTMLElement>('[data-m26-feedback]')!;
  const libCountBadge = backdrop.querySelector<HTMLElement>('[data-m26-lib-count]')!;
  const subCountBadge = backdrop.querySelector<HTMLElement>('[data-m26-sub-count]')!;
  const captureBtn = backdrop.querySelector<HTMLButtonElement>('[data-m26-act="capture-current"]')!;
  const captureHintEl = backdrop.querySelector<HTMLElement>('[data-m26-capture-hint]')!;
  const importToggleBtn = backdrop.querySelector<HTMLButtonElement>('[data-m26-act="toggle-import-drawer"]')!;
  const importDrawerEl = backdrop.querySelector<HTMLElement>('[data-m26-import-drawer]')!;
  const searchInput = backdrop.querySelector<HTMLInputElement>('[data-m26-lib-search]')!;
  const packGridEl = backdrop.querySelector<HTMLElement>('[data-m26-pack-grid]')!;
  const forgeRootEl = backdrop.querySelector<HTMLElement>('[data-m26-forge-root]')!;
  const previewSlotEl = backdrop.querySelector<HTMLElement>('[data-m26-preview-slot]')!;
  const execSlotEl = backdrop.querySelector<HTMLElement>('[data-m26-exec-slot]')!;

  let cleaned = false;
  const origRemove = backdrop.remove.bind(backdrop);

  let onWindowDtMove: ((ev: PointerEvent) => void) | null = null;
  let onWindowDtEnd: ((ev: PointerEvent) => void) | null = null;
  let cancelActiveDtDrag: (() => void) | null = null;

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (previewTimer) {
      clearTimeout(previewTimer);
      previewTimer = null;
    }
    cancelActiveDtDrag?.();
    if (onWindowDtMove) window.removeEventListener('pointermove', onWindowDtMove);
    if (onWindowDtEnd) {
      window.removeEventListener('pointerup', onWindowDtEnd);
      window.removeEventListener('pointercancel', onWindowDtEnd);
    }
    document.removeEventListener('keydown', onKeyDown);
    if (activeCloseFn === closeModal) activeCloseFn = null;
  };

  const closeModal = () => {
    if (busy) return;
    cleanup();
    demoteTopLayer(backdrop);
    origRemove();
    priorFocus?.focus?.();
  };

  activeCloseFn = closeModal;

  backdrop.remove = () => {
    cleanup();
    demoteTopLayer(backdrop);
    origRemove();
  };

  const onKeyDown = (ev: KeyboardEvent) => {
    if (!backdrop.isConnected) {
      cleanup();
      return;
    }
    if (ev.key === 'Escape' && !busy) {
      ev.preventDefault?.();
      ev.stopPropagation?.();
      closeModal();
    }
  };

  document.addEventListener('keydown', onKeyDown);

  function maxSecondaryAllowed(): number {
    if (forgeMode === 'midgame' && curInfo.existingConv?.worlds?.length) {
      return Math.max(0, MAX_TOTAL_WORLDS - curInfo.existingConv.worlds.length);
    }
    return MAX_TOTAL_WORLDS - 1;
  }

  function usedWorldKeysSet(excludeSlotId?: string): Set<string> {
    const used = new Set<string>(['main', 'conv', 'cross']);
    if (forgeMode === 'midgame' && curInfo.existingConv?.worlds) {
      for (const w of curInfo.existingConv.worlds) used.add(w.worldKey);
    }
    for (const s of secondaryDrafts) {
      if (s.slotId !== excludeSlotId) used.add(s.worldKey);
    }
    return used;
  }

  function currentCampaignMatchers(): { hashes: Set<string>; packIds: Set<string>; normLabels: Set<string> } {
    const hashes = new Set<string>();
    const packIds = new Set<string>();
    const normLabels = new Set<string>();
    if (curInfo.loaded) {
      if (curInfo.loaded.hash) hashes.add(curInfo.loaded.hash);
      if (!curInfo.existingConv) {
        const pid = String(curInfo.loaded.pack.pack_id || '').trim().toLowerCase();
        if (pid && !pid.includes('__conv_')) packIds.add(pid);
        const nl = normalizeWorldTitle(curInfo.loaded.pack.title || '');
        if (nl) normLabels.add(nl);
      }
    }
    if (curInfo.existingConv?.worlds) {
      for (const w of curInfo.existingConv.worlds) {
        if (w.packHash) hashes.add(w.packHash.trim());
        const pid = String(w.packId || '').trim().toLowerCase();
        if (pid && !pid.includes('__conv_')) packIds.add(pid);
        const nl = normalizeWorldTitle(w.label || '');
        if (nl) normLabels.add(nl);
      }
    }
    return { hashes, packIds, normLabels };
  }

  function isMetaInCurrentCampaign(meta: MotherWorldPackMeta): boolean {
    if (!curInfo.enabled) return false;
    const m = currentCampaignMatchers();
    if (meta.hash && m.hashes.has(meta.hash)) return true;
    const pid = String(meta.packId || '').trim().toLowerCase();
    if (pid && !pid.includes('__conv_') && m.packIds.has(pid)) return true;
    const nl = normalizeWorldTitle(meta.title || '');
    if (nl && m.normLabels.has(nl)) return true;
    return false;
  }

  function isMetaDuplicateOfDrafts(meta: MotherWorldPackMeta): boolean {
    const metaPid = String(meta.packId || '').trim().toLowerCase();
    const metaNorm = normalizeWorldTitle(meta.title || '');
    for (const s of secondaryDrafts) {
      if (s.motherId === meta.id) return true;
      const sm = motherPacks.find((x) => x.id === s.motherId);
      if (sm) {
        if (sm.hash && meta.hash && sm.hash === meta.hash) return true;
        const sPid = String(sm.packId || '').trim().toLowerCase();
        if (sPid && metaPid && !sPid.includes('__conv_') && sPid === metaPid) return true;
      }
      if (metaNorm && normalizeWorldTitle(s.label || sm?.title || '') === metaNorm) return true;
    }
    return false;
  }

  function isMetaDuplicateOfNewPrimary(meta: MotherWorldPackMeta): boolean {
    if (forgeMode !== 'new' || !newPrimaryMotherId) return false;
    if (meta.id === newPrimaryMotherId) return true;
    const pm = motherPacks.find((x) => x.id === newPrimaryMotherId);
    if (!pm) return false;
    if (pm.hash && meta.hash && pm.hash === meta.hash) return true;
    const pPid = String(pm.packId || '').trim().toLowerCase();
    const mPid = String(meta.packId || '').trim().toLowerCase();
    if (pPid && mPid && !pPid.includes('__conv_') && pPid === mPid) return true;
    const pNorm = normalizeWorldTitle(newPrimaryLabel || pm.title || '');
    const mNorm = normalizeWorldTitle(meta.title || '');
    return Boolean(pNorm && mNorm && pNorm === mNorm);
  }

  function canSafelyRemoveActiveWorld(w: ConvergenceWorld): boolean {
    if (w.isPrimary) return false;
    const summary = typeof engine.storyMessageSummary === 'function'
      ? engine.storyMessageSummary()
      : { count: 0, userCount: 0, lastMessageId: null };
    // Safe on 0-floor chats, greeting-only chats (0 user turns), or when zero new floors were added after this world merged.
    if (summary.count === 0 || summary.userCount === 0) return true;
    if (w.enteredAtMessageId && summary.lastMessageId && w.enteredAtMessageId === summary.lastMessageId) {
      return true;
    }
    const worldManual = (curInfo.camp?.manualRecords || []).filter((m) => m.convergenceWorldKey === w.worldKey);
    if (worldManual.length > 0 && summary.lastMessageId) {
      if (worldManual.every((m) => m.afterMessageId === summary.lastMessageId)) return true;
    }
    return false;
  }

  async function loadSourcePackForActiveWorld(world: ConvergenceWorld): Promise<{ packText: string; loaded: LoadedPack } | null> {
    const targetHash = (world.packHash || '').trim();
    const targetPid = String(world.packId || '').trim().toLowerCase();
    const targetNorm = normalizeWorldTitle(world.label || '');

    const findMotherMeta = (): MotherWorldPackMeta | undefined =>
      (targetHash ? motherPacks.find((m) => m.hash === targetHash) : undefined)
      ?? (targetPid && !targetPid.includes('__conv_')
        ? motherPacks.find((m) => String(m.packId || '').trim().toLowerCase() === targetPid)
        : undefined)
      ?? (targetNorm ? motherPacks.find((m) => normalizeWorldTitle(m.title) === targetNorm && !m.packId.includes('__conv_')) : undefined);

    const meta = findMotherMeta();
    if (meta) {
      const rec = await getMotherPack(meta.id);
      if (rec) {
        const v = validatePackText(rec.packText);
        if (v.ok && v.loaded) return { packText: rec.packText, loaded: v.loaded };
      }
    }

    // Fallback to ST pack library (also matches single-world primary packs saved at bind time)
    const stLib = listLibrary();
    const libEntry =
      (targetHash ? stLib.find((e) => e.hash === targetHash) : undefined)
      ?? (targetNorm ? stLib.find((e) => normalizeWorldTitle(e.title) === targetNorm) : undefined);
    if (libEntry) {
      try {
        const text = await loadFromLibrary(libEntry);
        const v = validatePackText(text);
        if (v.ok && v.loaded) return { packText: text, loaded: v.loaded };
      } catch {
        // ignore library load failure
      }
    }
    return null;
  }

  async function handleRemoveActiveWorld(targetWorldKey: string): Promise<void> {
    if (busy || !curInfo.existingConv || curInfo.existingConv.worlds.length <= 1) return;
    const targetWorld = curInfo.existingConv.worlds.find((w) => w.worldKey === targetWorldKey && !w.isPrimary);
    if (!targetWorld) return;

    if (!canSafelyRemoveActiveWorld(targetWorld)) {
      removalBlockedReason = { worldLabel: targetWorld.label, kind: 'played' };
      renderForgeMain();
      notify('warning', tf('m26_removeBlockedPlayed', { name: targetWorld.label }));
      return;
    }

    busy = true;
    removalBlockedReason = null;
    renderForgeMain();
    renderExecCard();
    try {
      const remaining = curInfo.existingConv.worlds.filter((w) => w.worldKey !== targetWorldKey);
      if (remaining.length === 1) {
        const primary = remaining[0];
        const primarySrc = await loadSourcePackForActiveWorld(primary);
        if (!primarySrc) {
          busy = false;
          removalBlockedReason = { worldLabel: targetWorld.label, kind: 'missing_pack' };
          renderForgeMain();
          renderExecCard();
          notify('warning', t('m26_removeBlockedMissingPack'));
          return;
        }
        await engine.removeConvergenceWorld(targetWorldKey, primarySrc.packText, null);
        fallbackCurrentPackJson = null;
        curInfo = readCurrentCampaignInfo();
        midGameReceipt = null;
        secondaryDrafts = [];
        preview = null;
        busy = false;
        renderTabs();
        renderLibraryCards();
        renderForgeMain();
        renderPreviewCard();
        renderExecCard();
        notify('success', tf('m26_revertSingleSuccess', { name: primary.label }));
        opts.onMerged?.();
        return;
      }

      // 3+ worlds -> remove 1 secondary world and re-weave remaining worlds deterministically at 0 cost
      const inputs: WeaveWorldInput[] = [];
      for (const w of remaining) {
        const src = await loadSourcePackForActiveWorld(w);
        if (!src) {
          busy = false;
          removalBlockedReason = { worldLabel: targetWorld.label, kind: 'missing_pack' };
          renderForgeMain();
          renderExecCard();
          notify('warning', t('m26_removeBlockedMissingPack'));
          return;
        }
        inputs.push({
          worldKey: w.worldKey,
          isPrimary: w.isPrimary,
          pack: src.loaded.pack,
          label: w.label,
          colorHex: w.colorHex,
          packHash: src.loaded.hash,
          packFile: w.packFile,
          calendarAlign: w.calendarAlign,
          timeRate: w.timeRate,
          enteredAtTick: w.enteredAtTick,
          enteredAtMessageId: w.enteredAtMessageId,
          splitAtTick: w.splitAtTick,
        });
      }
      const keptLinks = curInfo.existingConv.links.filter(
        (l) => l.fromWorldKey !== targetWorldKey && l.toWorldKey !== targetWorldKey,
      );
      const woven = weaveWorldPacks(inputs, keptLinks);
      if (!woven.ok || !woven.packText || !woven.config) {
        busy = false;
        renderForgeMain();
        renderExecCard();
        notify('error', tf('m26_applyError', { reason: woven.errors.map(localizeWeaveIssue).join('；') }));
        return;
      }
      const nextConv: ConvergenceConfig = {
        ...woven.config,
        wovenAtTick: curInfo.existingConv.wovenAtTick ?? curInfo.nowTick,
        midGameMerged: curInfo.existingConv.midGameMerged,
      };
      await engine.removeConvergenceWorld(targetWorldKey, woven.packText, nextConv);
      fallbackCurrentPackJson = null;
      curInfo = readCurrentCampaignInfo();
      midGameReceipt = null;
      preview = null;
      busy = false;
      renderTabs();
      renderLibraryCards();
      renderForgeMain();
      renderPreviewCard();
      renderExecCard();
      notify('success', tf('m26_removeWorldSuccess', { name: targetWorld.label }));
      opts.onMerged?.();
    } catch (err) {
      busy = false;
      renderForgeMain();
      renderExecCard();
      notify('error', tf('m26_applyError', { reason: formatErrorMessage(err) }));
    }
  }

  function primaryLoadedNow(): LoadedPack | null {
    return forgeMode === 'midgame'
      ? curInfo.loaded
      : (newPrimaryMotherId ? loadedPackCache.get(newPrimaryMotherId) ?? null : null);
  }

  function primarySpanNow(): WorldTimeSpanSummary | null {
    const loaded = primaryLoadedNow();
    if (!loaded) return null;
    if (forgeMode === 'midgame' && curInfo.existingConv && curInfo.existingConv.worlds.length > 1) {
      const pKey = curInfo.existingConv.worlds.find((w) => w.isPrimary)?.worldKey || 'main';
      return summarizeWorldTimeSpan(loaded, { worldKey: pKey, convergence: curInfo.existingConv });
    }
    return summarizeWorldTimeSpan(loaded);
  }

  function subSpanForDraft(s: SecondaryDraft): WorldTimeSpanSummary | null {
    const subLoaded = loadedPackCache.get(s.motherId);
    if (!subLoaded) return null;
    return summarizeWorldTimeSpan(subLoaded);
  }

  function primaryOriginNow(): OriginDate | null {
    if (forgeMode === 'midgame') return curInfo.origin;
    const loaded = newPrimaryMotherId ? loadedPackCache.get(newPrimaryMotherId) : null;
    if (loaded) return parseOriginLabel(loaded.pack.calendar?.origin_label);
    const meta = motherPacks.find((m) => m.id === newPrimaryMotherId);
    return meta ? parseOriginLabel(meta.originLabel) : null;
  }

  function primaryBaseTickNow(): number {
    if (forgeMode === 'midgame') return curInfo.nowTick;
    const loaded = newPrimaryMotherId ? loadedPackCache.get(newPrimaryMotherId) : null;
    if (loaded) return loaded.coverage.start <= 480 ? 480 : loaded.coverage.start;
    const meta = motherPacks.find((m) => m.id === newPrimaryMotherId);
    if (meta && Number.isFinite(meta.coverageStart)) {
      return meta.coverageStart <= 480 ? 480 : meta.coverageStart;
    }
    return 480;
  }

  function defaultAtInputForTiming(timing: ConvergenceTiming): string {
    const origin = primaryOriginNow();
    const base = primaryBaseTickNow();
    let tick = base;
    if (timing === 'past') {
      const start = forgeMode === 'midgame'
        ? curInfo.startTick
        : (loadedPackCache.get(newPrimaryMotherId)?.coverage.start ?? base);
      tick = Math.min(base - MINUTES_PER_DAY, start);
    } else if (timing === 'future') {
      tick = base + 7 * MINUTES_PER_DAY;
    }
    return formatTickClean(tick, origin);
  }

  async function ensureLoadedMotherPack(motherId: string): Promise<LoadedPack | null> {
    if (!motherId) return null;
    const cached = loadedPackCache.get(motherId);
    if (cached) return cached;
    const rec = await getMotherPack(motherId);
    if (!rec) return null;
    const v = validatePackText(rec.packText);
    if (!v.ok || !v.loaded) return null;
    loadedPackCache.set(motherId, v.loaded);
    return v.loaded;
  }

  function renderFeedback(): void {
    if (!feedback) {
      feedbackEl.hidden = true;
      feedbackEl.textContent = '';
      feedbackEl.className = 'm26-feedback';
      return;
    }
    feedbackEl.hidden = false;
    feedbackEl.className = `m26-feedback is-${feedback.kind}`;
    feedbackEl.setAttribute('role', feedback.kind === 'error' ? 'alert' : 'status');
    feedbackEl.textContent = feedback.text;
  }

  function renderTabs(): void {
    libCountBadge.textContent = String(motherPacks.length);
    subCountBadge.textContent = String(secondaryDrafts.length);
    for (const btn of backdrop.querySelectorAll<HTMLButtonElement>('[data-m26-tab]')) {
      const tab = btn.dataset.m26Tab as ModalTab;
      const on = tab === activeTab;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', String(on));
    }
    for (const pane of backdrop.querySelectorAll<HTMLElement>('[data-m26-pane]')) {
      pane.hidden = pane.dataset.m26Pane !== activeTab;
    }
    const step1 = backdrop.querySelector<HTMLElement>('[data-m26-step="1"]');
    const step2 = backdrop.querySelector<HTMLElement>('[data-m26-step="2"]');
    const hasTwo = motherPacks.length >= 2;
    if (step1) {
      step1.classList.toggle('is-done', hasTwo);
      step1.classList.toggle('is-active', !hasTwo && activeTab === 'library');
    }
    if (step2) {
      step2.classList.toggle('is-active', activeTab === 'forge' || hasTwo);
    }
  }

  function renderLibraryToolbarState(): void {
    captureBtn.disabled = busy || !curInfo.canCapture;
    if (!curInfo.canCapture) {
      captureHintEl.hidden = false;
      captureHintEl.textContent = t('m26_libNoCurrentCampaign');
    } else {
      captureHintEl.hidden = true;
      captureHintEl.textContent = '';
    }
    importToggleBtn.setAttribute('aria-expanded', String(importDrawerOpen));
    importDrawerEl.hidden = !importDrawerOpen;
    if (importDrawerOpen) {
      renderImportDrawer();
    }
  }

  function renderImportDrawer(): void {
    const stLib = listLibrary();
    const existingHashes = new Set(motherPacks.map((m) => m.hash));
    if (!stLib.length) {
      importDrawerEl.innerHTML = `<div class="m26-import-head"><b>${esc(t('m26_libImportPickTitle'))}</b><button type="button" class="m26-btn m26-btn-sm" data-m26-act="toggle-import-drawer">${esc(t('close'))}</button></div>
        <p class="m26-muted">${esc(t('m26_libImportPickEmpty'))}</p>`;
      return;
    }
    const rows = stLib.map((entry: LibraryEntry, idx: number) => {
      const saved = existingHashes.has(entry.hash);
      const kb = Math.max(1, Math.round(entry.size / 1024));
      return `<div class="m26-import-row">
        <div class="m26-import-meta">
          <b>${esc(entry.title)}</b>
          <span>v${esc(entry.version)} · ${kb} KB</span>
        </div>
        <button type="button" class="m26-btn m26-btn-sm${saved ? '' : ' m26-btn-primary'}" data-m26-act="import-st-lib" data-st-idx="${idx}" ${busy ? 'disabled' : ''}>${esc(saved ? tr('重新同步', 'Re-sync') : tr('一键导入', 'Import'))}</button>
      </div>`;
    }).join('');
    importDrawerEl.innerHTML = `<div class="m26-import-head">
        <b>${esc(t('m26_libImportPickTitle'))}</b>
        <button type="button" class="m26-btn m26-btn-sm" data-m26-act="toggle-import-drawer">${esc(t('close'))}</button>
      </div>
      <div class="m26-import-list">${rows}</div>`;
  }

  function renderLibraryCards(): void {
    if (libraryLoading) {
      packGridEl.innerHTML = `<div class="m26-empty">${esc(tr('正在读取母世界包库…', 'Loading mother-world library…'))}</div>`;
      return;
    }
    const q = libSearch.trim().toLowerCase();
    const filtered = q
      ? motherPacks.filter((m) => {
          const hay = `${m.title} ${m.packId} ${m.coverageLabel} ${m.tags.join(' ')}`.toLowerCase();
          return hay.includes(q);
        })
      : motherPacks;

    if (!motherPacks.length) {
      packGridEl.innerHTML = `<div class="m26-empty">${esc(t('m26_libEmpty'))}</div>`;
      return;
    }
    if (!filtered.length) {
      packGridEl.innerHTML = `<div class="m26-empty">${esc(tr('没有找到匹配的母世界包。', 'No mother-world packs match your search.'))}</div>`;
      return;
    }

    const subIds = new Set(secondaryDrafts.map((s) => s.motherId));
    packGridEl.innerHTML = filtered.map((m) => {
      const kb = Math.max(1, Math.round(m.size / 1024));
      const isMerged = m.packId.includes('__conv_');
      const isInCurrent = curInfo.enabled && isMetaInCurrentCampaign(m);
      const isSub = subIds.has(m.id);
      const isPrimaryNew = forgeMode === 'new' && newPrimaryMotherId === m.id;
      const disableAddSub = busy || (forgeMode === 'midgame' && isInCurrent);
      const confirmingDel = pendingDeleteId === m.id;
      const metaLine = tf('m26_libCardMeta', {
        events: m.eventCount,
        entities: m.entityCount,
        range: m.coverageLabel || tr('按顺位', 'Sequence'),
      });
      return `<article class="m26-pack-card" data-mother-id="${esc(m.id)}">
        <div class="m26-pack-head">
          <button type="button" class="m26-color-dot" data-m26-act="cycle-color" data-id="${esc(m.id)}" style="background-color:${esc(m.colorHex)}" title="${esc(tr('点击切换管道标识色', 'Click to cycle conduit color'))}" aria-label="${esc(tr('切换管道标识色', 'Cycle conduit color'))}"></button>
          <div class="m26-pack-titles">
            <b class="m26-pack-name">${esc(m.title)}</b>
            <div class="m26-pack-badges">
              <span class="m26-badge">v${esc(m.version || '1.0.0')}</span>
              <span class="m26-badge">${kb} KB</span>
              <span class="m26-badge">${esc(sourceKindLabel(m.sourceKind))}</span>
              ${isInCurrent ? `<span class="m26-badge is-good">${esc(t('m26_libInCurrentBadge'))}</span>` : ''}
              ${isMerged ? `<span class="m26-badge is-accent">${esc(t('m26_libAlreadyMergedBadge'))}</span>` : ''}
              ${isPrimaryNew ? `<span class="m26-badge is-good">${esc(t('st3d_worldMainBadge'))}</span>` : ''}
              ${isSub ? `<span class="m26-badge is-accent">${esc(t('st3d_worldSubBadge'))}</span>` : ''}
            </div>
          </div>
        </div>
        <div class="m26-pack-meta">${esc(metaLine)}</div>
        <div class="m26-pack-actions">
          <button type="button" class="m26-btn m26-btn-sm m26-btn-primary" data-m26-act="set-secondary" data-id="${esc(m.id)}" ${disableAddSub ? 'disabled' : ''}>${esc(isInCurrent && forgeMode === 'midgame' ? t('m26_libInCurrentBadge') : t('m26_libSetSecondary'))}</button>
          <button type="button" class="m26-btn m26-btn-sm" data-m26-act="set-primary" data-id="${esc(m.id)}" ${busy ? 'disabled' : ''}>${esc(tr('设为新局主世界', 'Set as new main world'))}</button>
          <button type="button" class="m26-btn m26-btn-sm" data-m26-act="export-mother" data-id="${esc(m.id)}" ${busy ? 'disabled' : ''}>${esc(tr('导出 JSON', 'Export JSON'))}</button>
          ${confirmingDel
            ? `<button type="button" class="m26-btn m26-btn-sm m26-btn-danger" data-m26-act="confirm-delete" data-id="${esc(m.id)}" ${busy ? 'disabled' : ''}>${esc(t('m26_libDeleteConfirm'))}</button>
               <button type="button" class="m26-btn m26-btn-sm" data-m26-act="cancel-delete" data-id="${esc(m.id)}">${esc(t('cancel'))}</button>`
            : `<button type="button" class="m26-btn m26-btn-sm m26-btn-ghost-danger" data-m26-act="ask-delete" data-id="${esc(m.id)}" ${busy ? 'disabled' : ''}>${esc(t('m26_libDelete'))}</button>`}
        </div>
      </article>`;
    }).join('');
  }

  function renderForgeMain(): void {
    const maxSub = maxSecondaryAllowed();
    const canAddMore = secondaryDrafts.length < maxSub;

    const midDisabledAttr = !curInfo.enabled ? ' disabled' : '';
    const midDisabledTitle = !curInfo.enabled
      ? tr('当前聊天尚未启用世界织机，请使用「合成全新多世界包」模式。', 'Enable this chat first to merge mid-game.')
      : tr('锁定当前局为主世界，已有楼层无损保留且 0 费用复验', 'Keep the active campaign as main world with 0-cost lossless verification');

    const modeSwitchHtml = `<div class="m26-mode-bar" role="group" aria-label="${esc(t('m26_modeLabel'))}">
      <button type="button" class="m26-mode-btn${forgeMode === 'midgame' ? ' is-active' : ''}" data-m26-mode="midgame" aria-pressed="${forgeMode === 'midgame'}" title="${esc(midDisabledTitle)}"${midDisabledAttr}>
        <strong>${esc(tr('中途并入当前局（无损保留已有楼层）', 'Merge into current campaign (lossless)'))}</strong>
        <small>${esc(curInfo.enabled
          ? tr('主世界保留原编号，已有楼层 0 费用复验、不会重跑模型', 'Main world keeps original IDs; existing floors verify locally at 0 cost')
          : tr('当前聊天未启用，启用后可中途并入', 'Available when current chat is enabled'))}</small>
      </button>
      <button type="button" class="m26-mode-btn${forgeMode === 'new' ? ' is-active' : ''}" data-m26-mode="new" aria-pressed="${forgeMode === 'new'}">
        <strong>${esc(tr('合成全新多世界包（用于开新局/导出）', 'Forge new multi-world pack (new chat / export)'))}</strong>
        <small>${esc(tr(`从母世界包库任选主世界与 1–${MAX_CONVERGENCE_WORLDS - 1} 个副世界，合成一份标准历史包`, `Pick any main world + 1–${MAX_CONVERGENCE_WORLDS - 1} secondary worlds from the library`))}</small>
      </button>
    </div>`;

    const isolationBanner = `<div class="m26-callout">${esc(t('m26_isolationPolicyNote'))}</div>`;

    // Primary world slot
    let primaryCardHtml = '';
    if (forgeMode === 'midgame' && curInfo.loaded) {
      const pPack = curInfo.loaded.pack;
      const activeSubWorlds = curInfo.existingConv ? curInfo.existingConv.worlds.filter((w) => !w.isPrimary) : [];
      const singleSubSafeRevert = activeSubWorlds.length === 1 && canSafelyRemoveActiveWorld(activeSubWorlds[0]);
      const removalFallbackHtml = removalBlockedReason
        ? `<div class="m26-remove-fallback" data-m26-remove-fallback role="status">
            <p>${esc(removalBlockedReason.kind === 'played'
              ? tf('m26_removeBlockedPlayed', { name: removalBlockedReason.worldLabel })
              : t('m26_removeBlockedMissingPack'))}</p>
            <div class="m26-exec-actions">
              ${opts.onImportBackup ? `<button type="button" class="m26-btn m26-btn-sm m26-btn-caution" data-m26-act="jump-import-backup">${esc(t('m26_jumpImportBackupBtn'))}</button>` : ''}
              ${opts.onUnbindCampaign ? `<button type="button" class="m26-btn m26-btn-sm m26-btn-ghost-danger" data-m26-act="jump-unbind">${esc(t('m26_jumpUnbindBtn'))}</button>` : ''}
            </div>
          </div>`
        : '';
      const existingWorldsHtml = curInfo.existingConv && curInfo.existingConv.worlds.length > 1
        ? `<div class="m26-existing-worlds" data-m26-existing-worlds>
            <span>${esc(tr(`本局已包含 ${curInfo.existingConv.worlds.length} 个世界：`, `Active worlds (${curInfo.existingConv.worlds.length}):`))}</span>
            ${curInfo.existingConv.worlds.map((w) => {
              if (w.isPrimary) {
                return `<span class="m26-world-chip" data-world-key="${esc(w.worldKey)}"><i class="m26-chip-dot" style="background-color:${esc(w.colorHex)}"></i>${esc(w.label)}</span>`;
              }
              const canSafe = canSafelyRemoveActiveWorld(w);
              return `<span class="m26-world-chip is-removable" data-world-key="${esc(w.worldKey)}"><i class="m26-chip-dot" style="background-color:${esc(w.colorHex)}"></i><span>${esc(w.label)}</span><button type="button" class="m26-chip-remove" data-m26-act="remove-active-world" data-world-key="${esc(w.worldKey)}" title="${esc(canSafe ? tr('无损移除该副世界（0 费用）', 'Remove this secondary world losslessly (0 cost)') : tr('该副世界并入后已有新楼层，点击查看安全回滚方式', 'New floors exist since merge; click for safe rollback options'))}" aria-label="${esc(tr(`移除 ${w.label}`, `Remove ${w.label}`))}" ${busy ? 'disabled' : ''}>× ${esc(t('m26_removeActiveWorldBtn'))}</button></span>`;
            }).join('')}
            ${singleSubSafeRevert
              ? `<button type="button" class="m26-btn m26-btn-sm" data-m26-act="revert-single-world" data-world-key="${esc(activeSubWorlds[0].worldKey)}" ${busy ? 'disabled' : ''}>${esc(t('m26_revertSingleWorldBtn'))}</button>`
              : ''}
          </div>
          ${removalFallbackHtml}`
        : '';
      primaryCardHtml = `<section class="m26-card m26-primary-card">
        <div class="m26-card-head">
          <div>
            <h4 class="m26-card-title">${esc(t('m26_primarySlotTitle'))}</h4>
            <p class="m26-card-sub">${esc(t('m26_primarySlotDesc'))}</p>
          </div>
          <span class="m26-badge is-good">${esc(t('m26_primarySlotCurrent'))}</span>
        </div>
        <div class="m26-primary-summary">
          <b>${esc(pPack.title)}</b>
          <span>v${esc(pPack.pack_version)} · ${pPack.events.length} ${esc(tr('事件', 'events'))} · ${pPack.entities.length} ${esc(tr('条目', 'entries'))}</span>
          <span>${esc(tr('当前剧情时钟：', 'Story clock: '))}<b>${esc(formatTickReadable(curInfo.nowTick, curInfo.origin))}</b></span>
        </div>
        <div class="m26-note-good">${esc(tr('主世界保留原编号，已有楼层 0 费用复验、不会重跑模型；新增副世界在交汇时刻到达前严格隔离不串台。', 'Main world retains its original IDs with 0-cost verification of existing floors; added worlds stay isolated until convergence.'))}</div>
        ${existingWorldsHtml}
      </section>`;
    } else {
      const primaryOpts = motherPacks.map((m) =>
        `<option value="${esc(m.id)}"${m.id === newPrimaryMotherId ? ' selected' : ''}>${esc(m.title)} (v${esc(m.version)} · ${m.eventCount}${tr('事件', ' ev')})</option>`,
      ).join('');
      const selectedPrimaryMeta = motherPacks.find((m) => m.id === newPrimaryMotherId) ?? null;
      const colorSwatches = DEFAULT_WORLD_COLORS.map((hex) =>
        `<button type="button" class="m26-swatch${hex.toLowerCase() === newPrimaryColor.toLowerCase() ? ' is-on' : ''}" data-m26-primary-color="${esc(hex)}" style="background-color:${esc(hex)}" aria-pressed="${hex.toLowerCase() === newPrimaryColor.toLowerCase()}" title="${esc(t('m26_worldColorLabel'))}"></button>`,
      ).join('');

      primaryCardHtml = `<section class="m26-card m26-primary-card">
        <div class="m26-card-head">
          <div>
            <h4 class="m26-card-title">${esc(t('m26_primarySlotTitle'))}</h4>
            <p class="m26-card-sub">${esc(t('m26_primarySlotDesc'))}</p>
          </div>
          <span class="m26-badge is-good">${esc(t('st3d_worldMainBadge'))}</span>
        </div>
        <div class="m26-grid-2">
          <label class="m26-field">
            <span>${esc(t('m26_primarySlotEmpty'))}</span>
            <select class="m26-select" data-m26-primary-select>
              <option value="">${esc(tr('— 请选择主世界 —', '— Choose main world —'))}</option>
              ${primaryOpts}
            </select>
          </label>
          <label class="m26-field">
            <span>${esc(t('m26_worldDisplayName'))}</span>
            <input type="text" class="m26-input" data-m26-primary-label value="${esc(newPrimaryLabel || selectedPrimaryMeta?.title || '')}" placeholder="${esc(selectedPrimaryMeta?.title || tr('主世界展示名称', 'Main world display name'))}">
          </label>
        </div>
        <div class="m26-grid-2">
          <label class="m26-field">
            <span>${esc(t('m26_mergedTitleLabel'))}</span>
            <input type="text" class="m26-input" data-m26-merged-title value="${esc(customMergedTitle)}" placeholder="${esc(t('m26_mergedTitlePlaceholder'))}">
          </label>
          <div class="m26-field">
            <span>${esc(t('m26_worldColorLabel'))}</span>
            <div class="m26-swatches m27-color-grid">${colorSwatches}</div>
          </div>
        </div>
      </section>`;
    }

    // Secondary world picker & slots (strictly excludes primary, ALL active campaign worlds, and already-added drafts)
    const availableToAdd = motherPacks.filter((m) => {
      if (forgeMode === 'new' && isMetaDuplicateOfNewPrimary(m)) return false;
      if (forgeMode === 'midgame' && isMetaInCurrentCampaign(m)) return false;
      return !isMetaDuplicateOfDrafts(m);
    });

    const addSelectHtml = maxSub <= 0
      ? `<div class="m26-callout is-warn">${esc(t('m26_maxWorldsHint'))}</div>`
      : `<div class="m26-add-sub-row">
          <select class="m26-select" data-m26-add-sub-select ${!canAddMore || !availableToAdd.length ? 'disabled' : ''}>
            <option value="">${esc(availableToAdd.length
              ? tr('从母世界包库选择一个副世界…', 'Pick a secondary world from library…')
              : tr('母世界包库暂无可添加的其它世界（可切回「母世界包库」导入）', 'No more packs available (import more in Library tab)'))}</option>
            ${availableToAdd.map((m) => `<option value="${esc(m.id)}">${esc(m.title)} (v${esc(m.version)} · ${m.eventCount}${tr('事件', ' ev')})</option>`).join('')}
          </select>
          <button type="button" class="m26-btn m26-btn-primary" data-m26-act="add-sub-from-select" ${!canAddMore || !availableToAdd.length || busy ? 'disabled' : ''}>${esc(t('m26_addSecondaryBtn'))}</button>
        </div>`;

    const primaryOrigin = primaryOriginNow();
    if (secondaryDrafts.length < 4 && subFilter) {
      subFilter = '';
    }
    const allCollapsed = secondaryDrafts.length > 0 && secondaryDrafts.every((s) => !s.expanded);
    const allExpanded = secondaryDrafts.length > 0 && secondaryDrafts.every((s) => s.expanded);
    const filteredList = filterSecondaryDrafts();
    const secondaryCardsHtml = renderSecondaryListHtml(primaryOrigin, filteredList);
    const subFilterHtml = secondaryDrafts.length >= 4
      ? `<div class="m27-sub-filter">
          <input type="search" class="m26-input m27-sub-filter-input" data-m27-sub-filter value="${esc(subFilter)}" placeholder="${esc(t('m27_secondaryFilterPlaceholder'))}" aria-label="${esc(t('m27_secondaryFilterPlaceholder'))}">
          <span class="m27-sub-filter-count" data-m27-sub-filter-count>${esc(formatSubFilterCount(filteredList.length, secondaryDrafts.length))}</span>
        </div>`
      : '';

    forgeRootEl.innerHTML = `
      ${modeSwitchHtml}
      ${isolationBanner}
      ${primaryCardHtml}
      <section class="m26-sub-section">
        <div class="m26-sec-head">
          <div>
            <h4 class="m26-card-title">${esc(t('m26_secondarySlotsTitle'))}</h4>
            <p class="m26-card-sub">${esc(t('m26_maxWorldsHint'))}</p>
          </div>
          <div class="m27-sub-controls">
            ${secondaryDrafts.length > 1
              ? `<button type="button" class="m26-btn m26-btn-sm" data-m26-act="collapse-all-sub"${allCollapsed ? ' disabled' : ''}>${esc(tr('全部折叠', 'Collapse all'))}</button>
                 <button type="button" class="m26-btn m26-btn-sm" data-m26-act="expand-all-sub"${allExpanded ? ' disabled' : ''}>${esc(tr('全部展开', 'Expand all'))}</button>`
              : ''}
            <span class="m26-badge">${secondaryDrafts.length} / ${maxSub}</span>
          </div>
        </div>
        ${addSelectHtml}
        ${subFilterHtml}
        <div class="m26-sub-list" data-m27-sub-list>${secondaryCardsHtml}</div>
      </section>
    `;
  }

  function linkKindSummary(kind: ConvergenceLinkKind): string {
    if (kind === 'bridge_portal') return t('m26_linkKind_bridge_portal');
    if (kind === 'high_tier_leak') return t('m26_linkKind_high_tier_leak');
    return t('m26_linkKind_full_merge');
  }

  function timingSummary(timing: ConvergenceTiming): string {
    if (timing === 'past') return tr('开局前已融合', 'Pre-start');
    if (timing === 'future') return tr('未来再融合', 'Future date');
    return tr('就在当前', 'Right now');
  }

  function alignSummary(s: SecondaryDraft): string {
    if (s.alignMode === 'day_offset') {
      if (Number.isFinite(s.dayOffset) && s.dayOffset !== 0) {
        const sign = s.dayOffset > 0 ? '+' : '';
        return tr(`平移 ${sign}${s.dayOffset} 天`, `Shift ${sign}${s.dayOffset}d`);
      }
      return t('m26_align_day_offset');
    }
    if (s.alignMode === 'anchor_tick') return t('m26_align_anchor_tick');
    return t('m26_align_same_origin');
  }

  function formatSubFilterCount(shown: number, total: number): string {
    if (!subFilter.trim()) return tr(`共 ${total} 个副世界`, `${total} secondary`);
    return tr(`显示 ${shown} / ${total}`, `Showing ${shown} / ${total}`);
  }

  function filterSecondaryDrafts(): Array<{ draft: SecondaryDraft; idx: number }> {
    const q = subFilter.trim().toLowerCase();
    const out: Array<{ draft: SecondaryDraft; idx: number }> = [];
    for (let i = 0; i < secondaryDrafts.length; i++) {
      const s = secondaryDrafts[i];
      if (!q) {
        out.push({ draft: s, idx: i });
        continue;
      }
      const meta = motherPacks.find((m) => m.id === s.motherId);
      const hay = `${s.label} ${meta?.title || ''}`.toLowerCase();
      if (hay.includes(q)) out.push({ draft: s, idx: i });
    }
    return out;
  }

  function renderSecondaryListHtml(
    primaryOrigin: OriginDate | null,
    filtered: Array<{ draft: SecondaryDraft; idx: number }>,
  ): string {
    if (!secondaryDrafts.length) {
      return `<div class="m26-empty-sub">
          <p>${esc(t('m26_secondarySlotEmpty'))}</p>
          <button type="button" class="m26-btn m26-btn-sm" data-m26-act="goto-library">${esc(tr('前往母世界包库挑选', 'Browse mother-world library'))}</button>
        </div>`;
    }
    if (!filtered.length) {
      return `<div class="m26-empty-sub">
          <p>${esc(tr('没有匹配的副世界名称。', 'No secondary worlds match this filter.'))}</p>
          <button type="button" class="m26-btn m26-btn-sm" data-m26-act="clear-sub-filter">${esc(tr('清除筛选', 'Clear filter'))}</button>
        </div>`;
    }
    return filtered.map(({ draft, idx }) => renderSecondaryCard(draft, idx, primaryOrigin)).join('');
  }

  function renderSecondaryListInPlace(): void {
    const listEl = forgeRootEl.querySelector<HTMLElement>('[data-m27-sub-list]');
    if (!listEl) return;
    const filtered = filterSecondaryDrafts();
    listEl.innerHTML = renderSecondaryListHtml(primaryOriginNow(), filtered);
    const countEl = forgeRootEl.querySelector<HTMLElement>('[data-m27-sub-filter-count]');
    if (countEl) countEl.textContent = formatSubFilterCount(filtered.length, secondaryDrafts.length);
  }

  function renderSecondaryCard(s: SecondaryDraft, idx: number, primaryOrigin: OriginDate | null): string {
    const meta = motherPacks.find((m) => m.id === s.motherId);
    const displayTitle = s.label.trim() || meta?.title || tr(`副世界 ${idx + 1}`, `Secondary world ${idx + 1}`);
    const slotPrefix = tr(`副世界 ${idx + 1}`, `Secondary ${idx + 1}`);
    const isRateLocked = s.linkKind === 'full_merge';
    if (isRateLocked && s.timeRate !== 1) {
      s.timeRate = 1;
    }
    const effectiveRate = computeEffectiveTimeRate(s.linkKind, s.timeRate);
    const headerHtml = `<div class="m27-sub-header">
        <button type="button" class="m27-sub-summary" data-m26-act="toggle-sub" data-slot="${esc(s.slotId)}" aria-expanded="${s.expanded}" title="${esc(s.expanded ? tr('点击折叠配置', 'Collapse settings') : t('m27_secondaryCollapseHint'))}">
          <span class="m27-sub-chevron" aria-hidden="true">${s.expanded ? '▾' : '▸'}</span>
          <i class="m26-chip-dot is-lg" style="background-color:${esc(s.colorHex)}" aria-hidden="true"></i>
          <span class="m27-sub-name" data-slot-title="${esc(s.slotId)}">${esc(slotPrefix)} · ${esc(displayTitle)}</span>
          <span class="m27-sub-chips">
            <span class="m27-sub-chip is-kind">${esc(linkKindSummary(s.linkKind))}</span>
            <span class="m27-sub-chip">${esc(timingSummary(s.timing))}</span>
            <span class="m27-sub-chip" data-slot-align-chip="${esc(s.slotId)}">${esc(alignSummary(s))}</span>
            <span class="m27-sub-chip" data-slot-rate-chip="${esc(s.slotId)}"${effectiveRate === 1 ? ' hidden' : ''}>${esc(formatTimeRateBadge(effectiveRate))}</span>
          </span>
          <span class="m27-sub-hint">${esc(s.expanded ? tr('收起', 'Collapse') : t('m27_secondaryCollapseHint'))}</span>
        </button>
        <button type="button" class="m26-btn m26-btn-sm m26-btn-ghost-danger" data-m26-act="remove-sub" data-slot="${esc(s.slotId)}" ${busy ? 'disabled' : ''}>${esc(t('m26_removeSecondaryBtn'))}</button>
      </div>`;

    if (!s.expanded) {
      return `<article class="m26-card m26-sub-card is-collapsed" data-slot-card="${esc(s.slotId)}">${headerHtml}</article>`;
    }

    const subLoaded = loadedPackCache.get(s.motherId) ?? null;
    const subOrigin = subLoaded ? parseOriginLabel(subLoaded.pack.calendar?.origin_label) : (meta ? parseOriginLabel(meta.originLabel) : null);

    const parsedAt = parseFlexibleTickInput(s.atInput, primaryOrigin);
    const atReadout = parsedAt !== null
      ? `<span class="m26-parse-ok">✓ ${esc(formatTickReadable(parsedAt, primaryOrigin))}</span>`
      : `<span class="m26-parse-err">${esc(tr('请输入有效日期（如 2021-06-01）或天数（如 第 30 天 / D30）', 'Enter a valid date (YYYY-MM-DD) or day (e.g. D30 08:00)'))}</span>`;

    // Live alignment summary & primary/secondary time-range intelligence (0-cost local math)
    let alignReadout = '';
    const primaryLoaded = primaryLoadedNow();
    const primaryPack = primaryLoaded?.pack ?? null;
    const primarySpan = primarySpanNow();
    const subSpan = subLoaded ? summarizeWorldTimeSpan(subLoaded) : null;
    const primaryClockOpt = forgeMode === 'midgame' ? { primaryClockTick: curInfo.nowTick } : undefined;
    const eraCheck = primaryPack && subLoaded && primarySpan && subSpan
      ? detectCrossEraMismatch(primaryPack, subLoaded.pack, primarySpan, subSpan, primaryClockOpt)
      : null;

    if (primaryPack && subLoaded) {
      alignReadout = formatAlignReadout(primaryPack, subLoaded.pack, s, primaryOrigin, subOrigin);
    }

    const renderSpanBox = (
      sideTitle: string,
      worldName: string,
      span: WorldTimeSpanSummary | null,
      fallbackOrigin: OriginDate | null,
      fallbackStart: number | null,
      fallbackEnd: number | null,
      clockTick?: number,
    ): string => {
      const effOrigin = span?.origin ?? fallbackOrigin;
      const covStr = span
        ? formatSpanRange(span.coverageStart, span.coverageEnd, effOrigin, false)
        : (fallbackStart !== null && fallbackEnd !== null
            ? formatSpanRange(fallbackStart, fallbackEnd, effOrigin, false)
            : '—');
      const denseStr = span
        ? (span.denseStart !== null && span.denseEnd !== null
            ? formatSpanRange(span.denseStart, span.denseEnd, effOrigin, true)
            : t('m27_eraSandboxEmpty'))
        : '—';
      const clockRow = clockTick !== undefined && Number.isFinite(clockTick)
        ? `<div class="m27-era-row"><span>${esc(t('m27_eraCurrentClock'))}</span><b>${esc(formatTickReadable(clockTick, effOrigin))}</b></div>`
        : '';
      return `<div class="m27-era-box">
        <div class="m27-era-head"><b>${esc(sideTitle)}</b><span>${esc(worldName)}</span></div>
        <div class="m27-era-row"><span>${esc(t('m27_eraTotalSpan'))}</span><code>${esc(covStr)}</code></div>
        <div class="m27-era-row"><span>${esc(t('m27_eraDenseSpan'))}</span><b class="is-dense">${esc(denseStr)}</b></div>
        ${clockRow}
      </div>`;
    };

    const primaryDisplayName = forgeMode === 'midgame'
      ? (curInfo.existingConv?.worlds.find((w) => w.isPrimary)?.label || primaryPack?.title || tr('主世界', 'Main world'))
      : (newPrimaryLabel.trim() || motherPacks.find((m) => m.id === newPrimaryMotherId)?.title || tr('主世界', 'Main world'));
    const primaryMetaFallback = forgeMode === 'new' ? motherPacks.find((m) => m.id === newPrimaryMotherId) : null;
    const eraGridHtml = `<div class="m27-era-grid" data-m27-era-grid="${esc(s.slotId)}">
      ${renderSpanBox(
        t('m27_eraPrimaryTitle'),
        primaryDisplayName,
        primarySpan,
        primaryOrigin,
        primaryMetaFallback && Number.isFinite(primaryMetaFallback.coverageStart) ? primaryMetaFallback.coverageStart : null,
        primaryMetaFallback && Number.isFinite(primaryMetaFallback.coverageEnd) ? primaryMetaFallback.coverageEnd : null,
        forgeMode === 'midgame' ? curInfo.nowTick : undefined,
      )}
      ${renderSpanBox(
        t('m27_eraSecondaryTitle'),
        displayTitle,
        subSpan,
        subOrigin,
        meta && Number.isFinite(meta.coverageStart) ? meta.coverageStart : null,
        meta && Number.isFinite(meta.coverageEnd) ? meta.coverageEnd : null,
      )}
    </div>`;

    let eraWarnHtml = '';
    if (s.alignMode === 'same_origin' && eraCheck?.mismatch && primarySpan && subSpan) {
      const mainRangeStr = forgeMode === 'midgame'
        ? (primarySpan.denseStart !== null && primarySpan.denseEnd !== null
            ? formatSpanRange(primarySpan.denseStart, primarySpan.denseEnd, primarySpan.origin, true)
            : formatTickReadable(curInfo.nowTick, primaryOrigin))
        : (primarySpan.denseStart !== null && primarySpan.denseEnd !== null
            ? formatSpanRange(primarySpan.denseStart, primarySpan.denseEnd, primarySpan.origin, true)
            : formatSpanRange(primarySpan.coverageStart, primarySpan.coverageEnd, primarySpan.origin, true));
      const subRangeStr = subSpan.denseStart !== null && subSpan.denseEnd !== null
        ? formatSpanRange(subSpan.denseStart, subSpan.denseEnd, subSpan.origin, true)
        : formatSpanRange(subSpan.coverageStart, subSpan.coverageEnd, subSpan.origin, true);
      const warnText = tf('m27_eraMismatchWarn', {
        gap: formatEraGapPlain(eraCheck),
        mainRange: mainRangeStr,
        subRange: subRangeStr,
      });
      eraWarnHtml = `<div class="m27-era-warn" data-m27-era-warn="${esc(s.slotId)}" role="alert">
        <p>⚠️ ${esc(warnText)}</p>
        <button type="button" class="m26-btn m26-btn-sm m26-btn-caution" data-m26-act="quick-align-mainplot" data-slot="${esc(s.slotId)}">${esc(t('m27_eraQuickAlignBtn'))}</button>
      </div>`;
    }

    const mainQuickBtns = [
      forgeMode === 'midgame'
        ? `<button type="button" class="m27-quick-pill" data-m26-act="fill-anchor" data-slot="${esc(s.slotId)}" data-anchor-side="main" data-anchor-preset="clock">${esc(t('m27_anchorPresetClock'))}</button>`
        : '',
      primarySpan?.denseStart !== null && primarySpan?.denseStart !== undefined
        ? `<button type="button" class="m27-quick-pill" data-m26-act="fill-anchor" data-slot="${esc(s.slotId)}" data-anchor-side="main" data-anchor-preset="dense_start">${esc(t('m27_anchorPresetDenseStart'))}</button>`
        : '',
      primarySpan
        ? `<button type="button" class="m27-quick-pill" data-m26-act="fill-anchor" data-slot="${esc(s.slotId)}" data-anchor-side="main" data-anchor-preset="cov_start">${esc(t('m27_anchorPresetCovStart'))}</button>`
        : '',
    ].filter(Boolean).join('');

    const subQuickBtns = [
      subSpan?.denseStart !== null && subSpan?.denseStart !== undefined
        ? `<button type="button" class="m27-quick-pill" data-m26-act="fill-anchor" data-slot="${esc(s.slotId)}" data-anchor-side="sub" data-anchor-preset="dense_start">${esc(t('m27_anchorPresetDenseStart'))}</button>`
        : '',
      subSpan
        ? `<button type="button" class="m27-quick-pill" data-m26-act="fill-anchor" data-slot="${esc(s.slotId)}" data-anchor-side="sub" data-anchor-preset="cov_start">${esc(t('m27_anchorPresetCovStart'))}</button>`
        : '',
      subSpan
        ? `<button type="button" class="m27-quick-pill" data-m26-act="fill-anchor" data-slot="${esc(s.slotId)}" data-anchor-side="sub" data-anchor-preset="cov_end">${esc(t('m27_anchorPresetCovEnd'))}</button>`
        : '',
    ].filter(Boolean).join('');

    const swatches = DEFAULT_WORLD_COLORS.map((hex) =>
      `<button type="button" class="m26-swatch${hex.toLowerCase() === s.colorHex.toLowerCase() ? ' is-on' : ''}" data-sub-color="${esc(hex)}" data-slot="${esc(s.slotId)}" style="background-color:${esc(hex)}" aria-pressed="${hex.toLowerCase() === s.colorHex.toLowerCase()}" title="${esc(t('m26_worldColorLabel'))}"></button>`,
    ).join('');

    const linkKindCards: { kind: ConvergenceLinkKind; title: string; desc: string }[] = [
      { kind: 'full_merge', title: t('m26_linkKind_full_merge'), desc: t('m26_linkKind_full_mergeDesc') },
      { kind: 'bridge_portal', title: t('m26_linkKind_bridge_portal'), desc: t('m26_linkKind_bridge_portalDesc') },
      { kind: 'high_tier_leak', title: t('m26_linkKind_high_tier_leak'), desc: t('m26_linkKind_high_tier_leakDesc') },
    ];

    const timingCards: { timing: ConvergenceTiming; title: string; desc: string }[] = [
      { timing: 'past', title: t('m26_timing_past'), desc: t('m26_timing_pastDesc') },
      { timing: 'present', title: t('m26_timing_present'), desc: t('m26_timing_presentDesc') },
      { timing: 'future', title: t('m26_timing_future'), desc: t('m26_timing_futureDesc') },
    ];

    const alignCards: { mode: CalendarAlignMode; title: string; desc: string }[] = [
      { mode: 'same_origin', title: t('m26_align_same_origin'), desc: t('m26_align_same_originDesc') },
      { mode: 'day_offset', title: t('m26_align_day_offset'), desc: t('m26_align_day_offsetDesc') },
      { mode: 'anchor_tick', title: t('m26_align_anchor_tick'), desc: t('m26_align_anchor_tickDesc') },
    ];

    const eraClusters: WorldEraCluster[] = s.alignMode === 'anchor_tick' && subLoaded
      ? extractWorldEraClusters(subLoaded, { maxClusters: 8 })
      : [];
    const eraClusterHtml = eraClusters.length > 0
      ? `<div class="m27-era-cluster-row">
          <label for="m27-era-cluster-${esc(s.slotId)}">${esc(t('m27_eraClusterSelect'))}</label>
          <select id="m27-era-cluster-${esc(s.slotId)}" class="m26-select m27-era-cluster-select" data-m26-act="pick-era-cluster" data-m26-idx="${idx}" data-slot="${esc(s.slotId)}">
            <option value="">${esc(t('m27_eraClusterPlaceholder'))}</option>
            ${eraClusters.map((c) => {
              const rangeText = formatEraClusterRange(c.startTick, c.endTick, subOrigin);
              const countText = tf('m27_eraClusterEventsCount', { n: c.eventCount });
              const fullTitle = c.repEventTitle || tr('代表事件', 'Landmark event');
              const shortTitle = truncateEraTitle(fullTitle, 28);
              const labelText = `${rangeText} · ${countText} · ${shortTitle}`;
              const fullLabel = `${rangeText} · ${countText} · ${fullTitle}`;
              const isSel = s.selectedEraClusterId === c.id;
              return `<option value="${esc(c.id)}" data-rep-tick="${esc(String(c.repEventTick))}" title="${esc(fullLabel)}"${isSel ? ' selected' : ''}>${esc(labelText)}</option>`;
            }).join('')}
          </select>
        </div>`
      : '';

    const alignExtraHtml = s.alignMode === 'day_offset'
      ? `<label class="m26-field m26-align-extra">
          <span>${esc(t('m26_alignDayOffsetInput'))}</span>
          <input type="number" class="m26-input" step="1" data-slot="${esc(s.slotId)}" data-sub-field="dayOffset" value="${esc(String(s.dayOffset))}">
        </label>`
      : s.alignMode === 'anchor_tick'
        ? `<div class="m26-align-extra">
            <div class="m26-grid-2">
              <div class="m26-field">
                <label for="m26-anc-main-${esc(s.slotId)}">${esc(t('m26_alignMainAnchor'))}</label>
                <input id="m26-anc-main-${esc(s.slotId)}" type="text" class="m26-input" data-slot="${esc(s.slotId)}" data-sub-field="anchorMainInput" value="${esc(s.anchorMainInput)}" placeholder="${esc(t('m26_convergeAtPlaceholder'))}">
                ${mainQuickBtns ? `<div class="m27-anchor-quick" data-anchor-quick="main">${mainQuickBtns}</div>` : ''}
              </div>
              <div class="m26-field">
                <label for="m26-anc-sub-${esc(s.slotId)}">${esc(t('m26_alignSubAnchor'))}</label>
                <input id="m26-anc-sub-${esc(s.slotId)}" type="text" class="m26-input" data-slot="${esc(s.slotId)}" data-sub-field="anchorSubInput" value="${esc(s.anchorSubInput)}" placeholder="${esc(t('m26_convergeAtPlaceholder'))}">
                ${subQuickBtns ? `<div class="m27-anchor-quick" data-anchor-quick="sub">${subQuickBtns}</div>` : ''}
              </div>
            </div>
            ${eraClusterHtml}
          </div>`
        : '';

    const rateRowHtml = `<div class="m27-rate-row${isRateLocked ? ' is-locked' : ''}" data-m27-rate-row="${esc(s.slotId)}">
      <div class="m26-field m27-rate-field">
        <label for="m27-rate-${esc(s.slotId)}">${esc(t('m26_timeRateLabel'))}</label>
        <div class="m27-rate-control">
          <input id="m27-rate-${esc(s.slotId)}" type="number" class="m26-input m27-rate-input" min="0.1" max="10" step="0.1" data-slot="${esc(s.slotId)}" data-sub-field="timeRate" value="${esc(String(effectiveRate))}"${isRateLocked ? ' disabled' : ''}>
          <span class="m27-rate-unit" aria-hidden="true">×</span>
        </div>
      </div>
      ${isRateLocked ? `<div class="m27-rate-locked-note">${esc(t('m27_fullMergeRateLocked'))}</div>` : ''}
    </div>`;

    const dualTrackHtml = renderDualTrackHtml(s, primaryLoaded, subLoaded, primaryOrigin, subOrigin);

    const metaLineHtml = meta
      ? `<p class="m27-sub-meta">v${esc(meta.version)} · ${meta.eventCount} ${esc(tr('事件', 'events'))} · ${meta.entityCount} ${esc(tr('条目', 'entries'))}${meta.coverageLabel ? ` · ${esc(meta.coverageLabel)}` : ''}</p>`
      : '';

    return `<article class="m26-card m26-sub-card is-expanded" data-slot-card="${esc(s.slotId)}">
      ${headerHtml}
      <div class="m27-sub-body">
        ${metaLineHtml}
        <div class="m26-grid-2">
          <label class="m26-field">
            <span>${esc(t('m26_worldDisplayName'))}</span>
            <input type="text" class="m26-input" data-slot="${esc(s.slotId)}" data-sub-field="label" value="${esc(s.label)}">
          </label>
          <div class="m26-field">
            <span>${esc(t('m26_worldColorLabel'))}</span>
            <div class="m26-swatches m27-color-grid">${swatches}</div>
          </div>
        </div>

        <div class="m26-group">
          <div class="m26-group-label">${esc(t('m26_linkKindLabel'))}</div>
          <div class="m26-choice-grid">
            ${linkKindCards.map((c) => `
              <button type="button" class="m26-choice-card${s.linkKind === c.kind ? ' is-selected' : ''}" data-slot="${esc(s.slotId)}" data-sub-choice="linkKind" data-val="${esc(c.kind)}" aria-pressed="${s.linkKind === c.kind}">
                <strong>${esc(c.title)}</strong>
                <small>${esc(c.desc)}</small>
              </button>`).join('')}
          </div>
        </div>

        <div class="m26-group">
          <div class="m26-group-label">${esc(t('m26_timingLabel'))}</div>
          <div class="m26-choice-grid">
            ${timingCards.map((c) => `
              <button type="button" class="m26-choice-card${s.timing === c.timing ? ' is-selected' : ''}" data-slot="${esc(s.slotId)}" data-sub-choice="timing" data-val="${esc(c.timing)}" aria-pressed="${s.timing === c.timing}">
                <strong>${esc(c.title)}</strong>
                <small>${esc(c.desc)}</small>
              </button>`).join('')}
          </div>
        </div>

        <div class="m26-field">
          <label for="m26-at-${esc(s.slotId)}">${esc(t('m26_convergeAtLabel'))}</label>
          <input id="m26-at-${esc(s.slotId)}" type="text" class="m26-input" data-slot="${esc(s.slotId)}" data-sub-field="atInput" value="${esc(s.atInput)}" placeholder="${esc(t('m26_convergeAtPlaceholder'))}">
          <div class="m26-field-readout" data-at-readout="${esc(s.slotId)}">${atReadout}</div>
        </div>

        <div class="m26-group">
          <div class="m26-group-label">${esc(t('m26_calendarAlignLabel'))}</div>
          ${eraGridHtml}
          <div class="m26-choice-grid">
            ${alignCards.map((c) => `
              <button type="button" class="m26-choice-card${s.alignMode === c.mode ? ' is-selected' : ''}" data-slot="${esc(s.slotId)}" data-sub-choice="alignMode" data-val="${esc(c.mode)}" aria-pressed="${s.alignMode === c.mode}">
                <strong>${esc(c.title)}</strong>
                <small>${esc(c.desc)}</small>
              </button>`).join('')}
          </div>
          ${eraWarnHtml}
          ${alignExtraHtml}
          ${rateRowHtml}
          <div class="m26-field-readout" data-align-readout="${esc(s.slotId)}"${alignReadout ? '' : ' hidden'}>${esc(alignReadout)}</div>
          <div class="m27-dual-track-slot" data-m27-dt-slot="${esc(s.slotId)}">${dualTrackHtml}</div>
        </div>

        <details class="m26-adv" data-slot-adv="${esc(s.slotId)}"${s.advOpen ? ' open' : ''}>
          <summary>${esc(tr('高级选项（自定义汇流描述、提前征兆期、后期分离点）', 'Advanced options (custom beat, omen window, planned split)'))}</summary>
          <div class="m26-adv-body">
            <div class="m26-grid-2">
              <label class="m26-field">
                <span>${esc(t('m26_linkTitleLabel'))}</span>
                <input type="text" class="m26-input" data-slot="${esc(s.slotId)}" data-sub-field="linkTitle" value="${esc(s.linkTitle)}" placeholder="${esc(t('m26_linkTitlePlaceholder'))}">
              </label>
              <label class="m26-field">
                <span>${esc(t('m26_linkSummaryLabel'))}</span>
                <input type="text" class="m26-input" data-slot="${esc(s.slotId)}" data-sub-field="linkDescription" value="${esc(s.linkDescription)}" placeholder="${esc(t('m26_linkSummaryPlaceholder'))}">
              </label>
            </div>
            <div class="m26-adv-toggle-row">
              <label class="m26-check">
                <input type="checkbox" data-slot="${esc(s.slotId)}" data-sub-check="omenEnabled"${s.omenEnabled ? ' checked' : ''}>
                <span><b>${esc(t('m26_omenEnable'))}</b> — ${esc(t('m26_omenDesc'))}</span>
              </label>
              ${s.omenEnabled ? `<label class="m26-field m26-inline-num">
                <span>${esc(t('m26_omenDaysLabel'))}</span>
                <input type="number" class="m26-input" min="1" max="365" step="1" data-slot="${esc(s.slotId)}" data-sub-field="omenDays" value="${esc(String(s.omenDays))}">
              </label>` : ''}
            </div>
            <div class="m26-adv-toggle-row">
              <label class="m26-check">
                <input type="checkbox" data-slot="${esc(s.slotId)}" data-sub-check="splitEnabled"${s.splitEnabled ? ' checked' : ''}>
                <span><b>${esc(t('m26_splitEnable'))}</b> — ${esc(t('m26_splitDesc'))}</span>
              </label>
              ${s.splitEnabled ? `<label class="m26-field">
                <span>${esc(t('m26_splitAtLabel'))}</span>
                <input type="text" class="m26-input" data-slot="${esc(s.slotId)}" data-sub-field="splitAtInput" value="${esc(s.splitAtInput)}" placeholder="${esc(t('m26_splitAtPlaceholder'))}">
              </label>` : ''}
            </div>
          </div>
        </details>
      </div>
    </article>`;
  }

  function buildAlignSpec(s: SecondaryDraft, primaryOrigin: OriginDate | null, subOrigin: OriginDate | null): CalendarAlignSpec {
    if (s.alignMode === 'day_offset') {
      const days = Number.isFinite(s.dayOffset) ? s.dayOffset : 0;
      return { mode: 'day_offset', dayOffset: days };
    }
    if (s.alignMode === 'anchor_tick') {
      const pTick = parseFlexibleTickInput(s.anchorMainInput, primaryOrigin);
      const sTick = parseFlexibleTickInput(s.anchorSubInput, subOrigin);
      return {
        mode: 'anchor_tick',
        ...(pTick !== null ? { anchorPrimaryTick: pTick } : {}),
        ...(sTick !== null ? { anchorSecondaryTick: sTick } : {}),
      };
    }
    return { mode: 'same_origin' };
  }

  function formatAlignReadout(
    primaryPack: CanonPack,
    subPack: CanonPack,
    draft: SecondaryDraft,
    primaryOrigin: OriginDate | null,
    subOrigin: OriginDate | null,
  ): string {
    const spec = buildAlignSpec(draft, primaryOrigin, subOrigin);
    const offsetMin = computeCalendarOffsetMinutes(primaryPack, subPack, spec);
    const base = formatOffsetPlain(offsetMin);
    const effRate = computeEffectiveTimeRate(draft.linkKind, draft.timeRate);
    if (effRate !== 1) {
      return `${base} · ${tr(`平行流速 ${formatTimeRateBadge(effRate)}`, `Time rate ${formatTimeRateBadge(effRate)}`)}`;
    }
    return base;
  }

  const DUAL_TRACK_BINS = 64;
  interface DualTrackSnapshot {
    dt: DualTrackPreview;
    primaryOrigin: OriginDate | null;
    subOrigin: OriginDate | null;
  }
  const dualTrackSnapshots = new Map<string, DualTrackSnapshot>();

  interface DualTrackDragSession {
    kind: 'shift' | 'rate';
    slotId: string;
    pointerId: number;
    svg: SVGSVGElement;
    rectLeft: number;
    rectWidth: number;
    startClientX: number;
    lastClientX: number;
    moved: boolean;
    frozenMinTick: number;
    frozenMaxTick: number;
    startOffsetMin: number;
    startRate: number;
    startPivot: number;
    startAlignMode: CalendarAlignMode;
    promotedFromSameOrigin: boolean;
    startAnchorMainTick: number;
    startAnchorSubTick: number;
    origSubRightSpan: number;
    rafId: number | null;
  }
  let activeDtDrag: DualTrackDragSession | null = null;

  function formatDualTrackHoverDate(tick: number, origin: OriginDate | null): string {
    if (origin) {
      const s = formatTick(tick, origin).replace(/ \(D-?\d+\)$/, '');
      return s.split(' ')[0] || s;
    }
    const day = Math.floor(tick / MINUTES_PER_DAY);
    return isEn() ? `D${day}` : `第 ${day} 天`;
  }

  function formatDualTrackBinSideText(
    sideLabel: string,
    dateStr: string,
    count: number,
    samples: DualTrackBinDetail['primarySamples'],
  ): string {
    if (count <= 0 || samples.length === 0) {
      return `${sideLabel} ${dateStr}：${tr('无预设事件', 'No preset events')}`;
    }
    const maxTitles = count > 2 ? 2 : samples.length;
    const titles = samples
      .slice(0, maxTitles)
      .map((item) => truncateEraTitle(item.title, 14))
      .join(isEn() ? ', ' : '、');
    if (count > maxTitles) {
      return isEn()
        ? `${sideLabel} ${dateStr}: ${titles} (+${count - maxTitles} more, ${count} total)`
        : `${sideLabel} ${dateStr}：${titles} 等 ${count} 条`;
    }
    return isEn()
      ? `${sideLabel} ${dateStr}: ${titles}`
      : `${sideLabel} ${dateStr}：${titles}`;
  }

  function computeDualTrackForDraft(
    draft: SecondaryDraft,
    primaryLoaded: LoadedPack,
    subLoaded: LoadedPack,
    primaryOrigin: OriginDate | null,
    subOrigin: OriginDate | null,
    overrideView?: { minTick: number; maxTick: number },
  ): DualTrackPreview {
    const spec = buildAlignSpec(draft, primaryOrigin, subOrigin);
    const mergeAtTick = parseFlexibleTickInput(draft.atInput, primaryOrigin);
    const primaryClockTick = forgeMode === 'midgame' ? curInfo.nowTick : undefined;
    const primaryWorldKey =
      forgeMode === 'midgame' && curInfo.existingConv && curInfo.existingConv.worlds.length > 1
        ? (curInfo.existingConv.worlds.find((w) => w.isPrimary)?.worldKey || 'main')
        : undefined;
    const topology: ConvergenceTopology = draft.linkKind;
    const effectiveRate = computeEffectiveTimeRate(topology, draft.timeRate);
    const viewMode: DualTrackViewMode = draft.dtViewMode === 'full_span' ? 'full_span' : 'focus_mainline';
    const hasCustomView =
      !overrideView
      && typeof draft.dtViewMinTick === 'number'
      && typeof draft.dtViewMaxTick === 'number'
      && Number.isFinite(draft.dtViewMinTick)
      && Number.isFinite(draft.dtViewMaxTick)
      && draft.dtViewMaxTick > draft.dtViewMinTick;

    return computeDualTrackAlignmentPreview(primaryLoaded, subLoaded, {
      mode: spec.mode,
      ...(spec.anchorPrimaryTick !== undefined ? { anchorPrimaryTick: spec.anchorPrimaryTick } : {}),
      ...(spec.anchorSecondaryTick !== undefined ? { anchorSecondaryTick: spec.anchorSecondaryTick } : {}),
      ...(spec.dayOffset !== undefined ? { dayOffset: spec.dayOffset } : {}),
      topology,
      timeRate: effectiveRate,
      ...(mergeAtTick !== null ? { mergeAtTick } : {}),
      ...(primaryClockTick !== undefined ? { primaryClockTick } : {}),
      ...(primaryWorldKey ? { primaryWorldKey, convergence: curInfo.existingConv } : {}),
      binCount: DUAL_TRACK_BINS,
      viewMode,
      ...(overrideView
        ? { viewMinTick: overrideView.minTick, viewMaxTick: overrideView.maxTick }
        : hasCustomView
          ? { viewMinTick: draft.dtViewMinTick!, viewMaxTick: draft.dtViewMaxTick! }
          : {}),
    });
  }

  function renderDualTrackSvgInner(draft: SecondaryDraft, dt: DualTrackPreview): string {
    const W = 480;
    const step = W / dt.binCount;
    const barW = Math.max(2, step - 1.5);
    const padX = (step - barW) / 2;
    const maxBarH = 29;
    const upperBaseY = 38;
    const lowerBaseY = 46;

    let overlapRect = '';
    if (dt.overlapU) {
      const ox = Math.max(0, Math.min(W - 2, dt.overlapU[0] * W));
      const ow = Math.max(2, Math.min(W - ox, (dt.overlapU[1] - dt.overlapU[0]) * W));
      overlapRect = `<rect class="m27-dt-overlap" x="${ox.toFixed(2)}" y="2" width="${ow.toFixed(2)}" height="80" rx="2" />`;
    }

    const primaryBars = dt.primaryBins.map((v, i) => {
      const h = v > 0 ? Math.max(2, v * maxBarH) : 0;
      const x = i * step + padX;
      const y = upperBaseY - h;
      return `<rect class="m27-dt-bar-primary" x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${barW.toFixed(2)}" height="${h.toFixed(2)}" rx="1" data-bin="${i}" />`;
    }).join('');

    const secondaryBars = dt.secondaryBins.map((v, i) => {
      const h = v > 0 ? Math.max(2, v * maxBarH) : 0;
      const x = i * step + padX;
      return `<rect class="m27-dt-bar-secondary" x="${x.toFixed(2)}" y="${lowerBaseY}" width="${barW.toFixed(2)}" height="${h.toFixed(2)}" rx="1" data-bin="${i}" />`;
    }).join('');

    const clampMarkerX = (u: number): string => Math.max(1.5, Math.min(W - 1.5, u * W)).toFixed(2);
    const clockLine = dt.clockU !== null
      ? `<line class="m27-dt-clock" x1="${clampMarkerX(dt.clockU)}" y1="2" x2="${clampMarkerX(dt.clockU)}" y2="82" vector-effect="non-scaling-stroke" />`
      : '';
    const mergeLine = dt.mergeU !== null
      ? `<line class="m27-dt-merge" x1="${clampMarkerX(dt.mergeU)}" y1="2" x2="${clampMarkerX(dt.mergeU)}" y2="82" vector-effect="non-scaling-stroke" />`
      : '';

    // P1: Parallel-world right-edge rate stretch handle ONLY for bridge_portal / high_tier_leak (NEVER full_merge!)
    let rateHandleSvg = '';
    if (draft.linkKind !== 'full_merge' && dt.secondaryCount > 0) {
      const span = Math.max(1, dt.maxTick - dt.minTick);
      const subRightTick = dt.secondaryDenseAlignedSpan?.[1] ?? dt.secondaryAlignedSpan?.[1] ?? null;
      if (subRightTick !== null) {
        const rawU = (subRightTick - dt.minTick) / span;
        const clampedU = Math.max(0.05, Math.min(0.975, rawU));
        const hx = clampedU * W;
        const gripX = Math.max(4, Math.min(W - 10, hx - 3.5));
        const hitX = Math.max(0, Math.min(W - 18, hx - 9));
        rateHandleSvg = `<g class="m27-dt-rate-handle" data-dt-drag="rate" data-slot="${esc(draft.slotId)}" role="slider" aria-label="${esc(t('m27_dtRateHandleTip'))}" aria-valuemin="0.1" aria-valuemax="10" aria-valuenow="${esc(String(dt.effectiveTimeRate))}">
          <title>${esc(t('m27_dtRateHandleTip'))}</title>
          <rect class="m27-dt-rate-hit" x="${hitX.toFixed(2)}" y="44" width="18" height="38" rx="3" />
          <rect class="m27-dt-rate-grip" x="${gripX.toFixed(2)}" y="48" width="7" height="30" rx="3" />
          <line class="m27-dt-rate-bar" x1="${(gripX + 2.4).toFixed(2)}" y1="56" x2="${(gripX + 2.4).toFixed(2)}" y2="70" vector-effect="non-scaling-stroke" />
          <line class="m27-dt-rate-bar" x1="${(gripX + 4.6).toFixed(2)}" y1="56" x2="${(gripX + 4.6).toFixed(2)}" y2="70" vector-effect="non-scaling-stroke" />
        </g>`;
      }
    }

    return `<rect class="m27-dt-lane-bg is-primary" x="0" y="4" width="480" height="34" rx="3" />
      <rect class="m27-dt-lane-bg is-secondary" x="0" y="46" width="480" height="34" rx="3" />
      <line class="m27-dt-midline" x1="0" y1="42" x2="480" y2="42" vector-effect="non-scaling-stroke" />
      ${overlapRect}
      ${primaryBars}
      ${secondaryBars}
      ${clockLine}
      ${mergeLine}
      <rect class="m27-dt-hover-col" data-dt-hover-col x="0" y="2" width="${step.toFixed(2)}" height="80" hidden />
      <line class="m27-dt-crosshair" data-dt-crosshair x1="0" y1="2" x2="0" y2="82" vector-effect="non-scaling-stroke" hidden />
      <rect class="m27-dt-sub-drag" data-dt-drag="shift" data-slot="${esc(draft.slotId)}" x="0" y="42" width="480" height="42" />
      ${rateHandleSvg}`;
  }

  function renderDualTrackSummaryHtml(dt: DualTrackPreview): string {
    if (dt.overlapPrimaryEvents > 0 || dt.overlapSecondaryEvents > 0) {
      return `<div class="m27-dt-summary is-good">${esc(tf('m27_dualTrackOverlap', {
        p: dt.overlapPrimaryEvents,
        s: dt.overlapSecondaryEvents,
      }))}</div>`;
    }
    if (dt.primaryCount > 0 && dt.secondaryCount > 0) {
      return `<div class="m27-dt-summary is-warn" role="status">${esc(t('m27_dualTrackNoOverlap'))}</div>`;
    }
    return `<div class="m27-dt-summary is-muted">${esc(tr(
      '其中至少一方为无预设年表的沙盒世界，交汇后将按自由剧情自然演进。',
      'At least one world is an open sandbox without a preset chronology; events will unfold naturally after convergence.',
    ))}</div>`;
  }

  function dualTrackIdleHint(draft: SecondaryDraft): string {
    return draft.linkKind !== 'full_merge' ? t('m27_dtIdleHintRate') : t('m27_dtIdleHint');
  }

  function renderDualTrackHtml(
    draft: SecondaryDraft,
    primaryLoaded: LoadedPack | null,
    subLoaded: LoadedPack | null,
    primaryOrigin: OriginDate | null,
    subOrigin: OriginDate | null,
  ): string {
    if (!primaryLoaded || !subLoaded) {
      dualTrackSnapshots.delete(draft.slotId);
      return '';
    }
    const dt = computeDualTrackForDraft(draft, primaryLoaded, subLoaded, primaryOrigin, subOrigin);
    dualTrackSnapshots.set(draft.slotId, { dt, primaryOrigin, subOrigin });

    const viewMode: DualTrackViewMode = dt.viewMode;
    const baseSpan = Math.max(1, viewMode === 'focus_mainline' ? (dt.focusMaxTick - dt.focusMinTick) : (dt.fullMaxTick - dt.fullMinTick));
    const curSpan = Math.max(1, dt.maxTick - dt.minTick);
    const hasCustomZoom =
      typeof draft.dtViewMinTick === 'number'
      && typeof draft.dtViewMaxTick === 'number'
      && Number.isFinite(draft.dtViewMinTick)
      && Number.isFinite(draft.dtViewMaxTick)
      && draft.dtViewMaxTick > draft.dtViewMinTick;
    const zoomRatio = baseSpan / curSpan;
    const zoomLabel = hasCustomZoom && Math.abs(zoomRatio - 1) >= 0.08
      ? `${zoomRatio >= 10 ? Math.round(zoomRatio) : Math.round(zoomRatio * 10) / 10}× ${t('m27_dtZoomReset')}`
      : t('m27_dtZoomReset');

    const spanMinutes = dt.maxTick - dt.minTick;
    const midTick = Math.round((dt.minTick + dt.maxTick) / 2);
    const leftLabel = formatDualTrackTickLabel(dt.minTick, spanMinutes, primaryOrigin);
    const midLabel = formatDualTrackTickLabel(midTick, spanMinutes, primaryOrigin);
    const rightLabel = formatDualTrackTickLabel(dt.maxTick, spanMinutes, primaryOrigin);

    const legendItems = [
      `<span class="m27-dt-legend-item"><i class="m27-dt-swatch is-primary" aria-hidden="true"></i>${esc(t('m27_dualTrackPrimary'))}</span>`,
      `<span class="m27-dt-legend-item"><i class="m27-dt-swatch is-secondary" aria-hidden="true"></i>${esc(t('m27_dualTrackSecondary'))}</span>`,
      dt.clockU !== null
        ? `<span class="m27-dt-legend-item"><i class="m27-dt-swatch is-clock" aria-hidden="true"></i>${esc(t('m27_dualTrackClock'))}</span>`
        : '',
      dt.mergeU !== null
        ? `<span class="m27-dt-legend-item"><i class="m27-dt-swatch is-merge" aria-hidden="true"></i>${esc(t('m27_dualTrackMerge'))}</span>`
        : '',
      dt.effectiveTimeRate !== 1
        ? `<span class="m27-dt-rate-tag" data-m27-dt-rate-tag="${esc(draft.slotId)}">${esc(formatTimeRateBadge(dt.effectiveTimeRate))}</span>`
        : `<span class="m27-dt-rate-tag" data-m27-dt-rate-tag="${esc(draft.slotId)}" hidden>1×</span>`,
    ].filter(Boolean).join('');

    const outOfViewHtml =
      viewMode === 'focus_mainline' && (dt.outOfViewPrimaryCount > 0 || dt.outOfViewSecondaryCount > 0)
        ? `<div class="m27-dt-outlier-note">${esc(tf('m27_dtOutOfViewNote', { p: dt.outOfViewPrimaryCount, s: dt.outOfViewSecondaryCount }))}</div>`
        : '';

    const primarySpanPct = dt.primaryDenseU ? Math.round((dt.primaryDenseU[1] - dt.primaryDenseU[0]) * 100) : 0;
    const secondarySpanPct = dt.secondaryDenseAlignedU ? Math.round((dt.secondaryDenseAlignedU[1] - dt.secondaryDenseAlignedU[0]) * 100) : 0;

    return `<div class="m27-dual-track" data-m27-dual-track="${esc(draft.slotId)}" data-dt-view-mode="${esc(viewMode)}" data-dt-primary-dense-pct="${primarySpanPct}" data-dt-secondary-dense-pct="${secondarySpanPct}">
      <div class="m27-dt-head">
        <span class="m27-dt-title">${esc(t('m27_dualTrackTitle'))}</span>
        <div class="m27-dt-controls">
          <div class="m27-dt-seg-group" role="group" aria-label="${esc(t('m27_dualTrackTitle'))}">
            <button type="button" class="m27-dt-seg${viewMode === 'focus_mainline' ? ' is-active' : ''}" data-m27-dt-view="focus_mainline" data-slot="${esc(draft.slotId)}" aria-pressed="${viewMode === 'focus_mainline'}">${esc(t('m27_dtViewFocus'))}</button>
            <button type="button" class="m27-dt-seg${viewMode === 'full_span' ? ' is-active' : ''}" data-m27-dt-view="full_span" data-slot="${esc(draft.slotId)}" aria-pressed="${viewMode === 'full_span'}">${esc(t('m27_dtViewFull'))}</button>
          </div>
          <div class="m27-dt-zoom-group" role="group">
            <button type="button" class="m27-dt-zbtn" data-m27-dt-zoom="out" data-slot="${esc(draft.slotId)}" title="${esc(t('m27_dtZoomOut'))}" aria-label="${esc(t('m27_dtZoomOut'))}">−</button>
            <button type="button" class="m27-dt-zbtn" data-m27-dt-zoom="in" data-slot="${esc(draft.slotId)}" title="${esc(t('m27_dtZoomIn'))}" aria-label="${esc(t('m27_dtZoomIn'))}">+</button>
            <button type="button" class="m27-dt-zbtn is-reset" data-m27-dt-zoom="reset" data-slot="${esc(draft.slotId)}">${esc(zoomLabel)}</button>
          </div>
        </div>
      </div>
      <div class="m27-dt-legend">${legendItems}</div>
      <div class="m27-dt-readout" data-m27-dt-readout="${esc(draft.slotId)}" data-idle-hint="${esc(dualTrackIdleHint(draft))}">${esc(dualTrackIdleHint(draft))}</div>
      <svg class="m27-dt-svg${draft.linkKind !== 'full_merge' ? ' has-rate-handle' : ''}" data-m27-dt-svg="${esc(draft.slotId)}" viewBox="0 0 480 84" preserveAspectRatio="none" role="img" aria-label="${esc(t('m27_dualTrackTitle'))}">
        ${renderDualTrackSvgInner(draft, dt)}
      </svg>
      <div class="m27-dt-foot">
        <span class="m27-dt-tick is-start" data-dt-tick="start">${esc(leftLabel)}</span>
        <span class="m27-dt-tick is-mid" data-dt-tick="mid">${esc(midLabel)}</span>
        <span class="m27-dt-tick is-end" data-dt-tick="end">${esc(rightLabel)}</span>
      </div>
      ${outOfViewHtml}
      <div data-m27-dt-summary-wrap="${esc(draft.slotId)}">${renderDualTrackSummaryHtml(dt)}</div>
    </div>`;
  }

  function renderPreviewCard(): void {
    const hasPrimary = forgeMode === 'midgame' ? Boolean(curInfo.loaded) : Boolean(newPrimaryMotherId);
    const hasSub = secondaryDrafts.length > 0;

    if (!hasPrimary || !hasSub) {
      previewSlotEl.innerHTML = `<section class="m26-card m26-preview-card">
        <div class="m26-card-head">
          <div>
            <h4 class="m26-card-title">${esc(t('m26_previewTitle'))}</h4>
            <p class="m26-card-sub">${esc(t('m26_previewDesc'))}</p>
          </div>
        </div>
        <p class="m26-muted">${esc(t('m26_previewNeedTwo'))}</p>
      </section>`;
      return;
    }

    if (previewRunning) {
      previewSlotEl.innerHTML = `<section class="m26-card m26-preview-card">
        <div class="m26-card-head">
          <div>
            <h4 class="m26-card-title">${esc(t('m26_previewTitle'))}</h4>
            <p class="m26-card-sub">${esc(t('m26_previewRunning'))}</p>
          </div>
        </div>
      </section>`;
      return;
    }

    if (!preview) {
      previewSlotEl.innerHTML = `<section class="m26-card m26-preview-card">
        <div class="m26-card-head">
          <div>
            <h4 class="m26-card-title">${esc(t('m26_previewTitle'))}</h4>
            <p class="m26-card-sub">${esc(t('m26_previewDesc'))}</p>
          </div>
          <button type="button" class="m26-btn m26-btn-sm" data-m26-act="run-preview">${esc(tr('预览合成结果', 'Preview weave'))}</button>
        </div>
      </section>`;
      return;
    }

    if (!preview.ok) {
      previewSlotEl.innerHTML = `<section class="m26-card m26-preview-card is-error">
        <div class="m26-card-head">
          <div>
            <h4 class="m26-card-title">${esc(t('m26_previewTitle'))}</h4>
            <p class="m26-card-sub">${esc(t('m26_previewFailed'))}</p>
          </div>
          <button type="button" class="m26-btn m26-btn-sm" data-m26-act="run-preview">${esc(tr('重新检查', 'Re-check'))}</button>
        </div>
        <ul class="m26-err-list">${preview.errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>
      </section>`;
      return;
    }

    const metricsHtml = `<div class="m26-metrics">
      <span class="m26-metric is-good">${esc(tf('m26_previewWorldsCount', { n: preview.worldCount }))}</span>
      <span class="m26-metric">${esc(tf('m26_previewEntitiesCount', { n: preview.entityCount }))}</span>
      <span class="m26-metric">${esc(tf('m26_previewEventsCount', { n: preview.eventCount }))}</span>
      <span class="m26-metric">${esc(tf('m26_previewSynthCount', { n: preview.synthCount }))}</span>
    </div>`;

    const preMergeLine = forgeMode === 'midgame'
      ? `<div class="m26-preview-line is-accent">${esc(tf('m26_previewPreMergeCount', { n: preview.preMergeCount }))}</div>`
      : '';

    const spanLine = `<div class="m26-preview-line">${esc(tf('m26_previewTimeSpan', { start: preview.timeSpanStart, end: preview.timeSpanEnd }))}</div>`;
    const conflictNote = `<div class="m26-preview-line is-muted">${esc(t('m26_previewConflictNote'))}</div>`;

    const warningsHtml = preview.warnings.length
      ? `<details class="m26-warn-details">
          <summary>${esc(tf('m26_previewWarnings', { n: preview.warnings.length }))}</summary>
          <ul>${preview.warnings.slice(0, 12).map((w) => `<li>${esc(w)}</li>`).join('')}</ul>
        </details>`
      : '';

    previewSlotEl.innerHTML = `<section class="m26-card m26-preview-card is-ready">
      <div class="m26-card-head">
        <div>
          <h4 class="m26-card-title">${esc(t('m26_previewTitle'))}</h4>
          <p class="m26-card-sub is-good">✓ ${esc(t('m26_previewReady'))}</p>
        </div>
        <button type="button" class="m26-btn m26-btn-sm" data-m26-act="run-preview">${esc(tr('刷新预览', 'Refresh preview'))}</button>
      </div>
      ${metricsHtml}
      ${preMergeLine}
      ${spanLine}
      ${conflictNote}
      ${warningsHtml}
    </section>`;
  }

  function renderExecCard(): void {
    if (forgeMode === 'midgame') {
      if (midGameReceipt) {
        execSlotEl.innerHTML = `<section class="m26-card m26-receipt">
          <h4 class="m26-card-title">✓ ${esc(tr('中途并入已完成', 'Mid-game convergence complete'))}</h4>
          <p class="m26-receipt-main">${esc(tf('m26_applyMidGameSuccess', { worlds: midGameReceipt.worldsLabel }))}</p>
          <p class="m26-receipt-sub">${esc(tr(
            `已静默归档副世界过往历史 ${midGameReceipt.preMergeSettledCount} 条（当前共 ${midGameReceipt.totalWorlds} 个世界）。`,
            `Quietly settled ${midGameReceipt.preMergeSettledCount} prior secondary-world records (${midGameReceipt.totalWorlds} worlds active).`,
          ))}</p>
          <p class="m26-receipt-sub">${esc(t('m26_applyMidGameRollbackNote'))}</p>
          <div class="m26-exec-actions">
            ${opts.onOpenGraph3D ? `<button type="button" class="m26-btn m26-btn-primary" data-m26-act="open-graph-3d">${esc(tr('打开 3D 时空查看多世界管道', 'Open 3D Spacetime conduits'))}</button>` : ''}
            <button type="button" class="m26-btn" data-m26-act="close">${esc(t('close'))}</button>
          </div>
        </section>`;
        return;
      }

      const ready = Boolean(preview?.ok && !previewRunning && !busy);
      const canApply = ready && backupDownloaded;

      execSlotEl.innerHTML = `<section class="m26-card m26-exec-card">
        <div class="m26-backup-guard${backupDownloaded ? ' is-unlocked' : ''}">
          <div class="m26-backup-text">
            <strong>${esc(t('m26_backupGuardTitle'))}</strong>
            <p>${esc(backupDownloaded ? t('m26_backupDownloadedOk') : t('m26_backupGuardDesc'))}</p>
          </div>
          <div class="m26-exec-actions">
            <button type="button" class="m26-btn${backupDownloaded ? '' : ' m26-btn-caution'}" data-m26-act="download-backup" ${busy ? 'disabled' : ''}>
              ${esc(backupDownloaded ? tr('已下载备份（可再次下载）', 'Backup downloaded (download again)') : t('m26_backupDownloadBtn'))}
            </button>
            <button type="button" class="m26-btn m26-btn-primary" data-m26-act="apply-midgame" ${canApply ? '' : 'disabled'}>
              ${esc(busy ? t('m26_applyMidGameBusy') : t('m26_applyMidGameBtn'))}
            </button>
          </div>
        </div>
      </section>`;
      return;
    }

    // New multi-world pack mode
    const ready = Boolean(preview?.ok && preview.packText && preview.config && !previewRunning && !busy);
    const canBindCurrentChat = Boolean(!curInfo.camp && opts.onBindNewPack);
    const receiptHtml = newPackReceipt
      ? `<div class="m26-receipt-inline">
          <strong>✓ ${esc(tf('m26_newCampaignCreated', { title: newPackReceipt.title }))}</strong>
          <p>${esc(t('m26_newCampaignHint'))}</p>
        </div>`
      : '';

    execSlotEl.innerHTML = `<section class="m26-card m26-exec-card">
      ${receiptHtml}
      <div class="m26-exec-actions">
        <button type="button" class="m26-btn" data-m26-act="download-forged" ${ready ? '' : 'disabled'}>${esc(t('m26_downloadMergedPackBtn'))}</button>
        <button type="button" class="m26-btn m26-btn-primary" data-m26-act="save-forged-mother" ${ready ? '' : 'disabled'}>${esc(tr('存入母世界包库', 'Save to mother-world library'))}</button>
        ${canBindCurrentChat ? `<button type="button" class="m26-btn m26-btn-primary" data-m26-act="bind-forged" ${ready ? '' : 'disabled'}>${esc(t('m26_bindNewCampaignBtn'))}</button>` : ''}
      </div>
    </section>`;
  }

  function schedulePreview(delayMs = 0): void {
    if (previewTimer) {
      clearTimeout(previewTimer);
      previewTimer = null;
    }
    if (delayMs <= 0) {
      void runPreviewNow();
      return;
    }
    previewTimer = setTimeout(() => {
      previewTimer = null;
      void runPreviewNow();
    }, delayMs);
  }

  async function runPreviewNow(): Promise<void> {
    const runId = ++previewRunId;
    newPackReceipt = null;

    const hasPrimary = forgeMode === 'midgame' ? Boolean(curInfo.loaded) : Boolean(newPrimaryMotherId);
    if (!hasPrimary || !secondaryDrafts.length) {
      preview = null;
      previewRunning = false;
      renderPreviewCard();
      renderExecCard();
      return;
    }

    previewRunning = true;
    renderPreviewCard();
    renderExecCard();

    try {
      const primaryLoaded = forgeMode === 'midgame'
        ? curInfo.loaded
        : await ensureLoadedMotherPack(newPrimaryMotherId);
      if (runId !== previewRunId) return;

      if (!primaryLoaded) {
        preview = {
          ok: false,
          addedWorldKeys: [],
          worldCount: 0,
          entityCount: 0,
          eventCount: 0,
          synthCount: 0,
          preMergeCount: 0,
          mergeTick: 0,
          timeSpanStart: '',
          timeSpanEnd: '',
          errors: [tr('无法读取主世界历史包，请重新选择或刷新母世界包库。', 'Could not load the main world pack.')],
          warnings: [],
        };
        previewRunning = false;
        renderPreviewCard();
        renderExecCard();
        return;
      }

      const primaryMeta = forgeMode === 'new'
        ? motherPacks.find((m) => m.id === newPrimaryMotherId)
        : null;
      const primaryOrigin = parseOriginLabel(primaryLoaded.pack.calendar?.origin_label) ?? curInfo.origin;
      const primaryKey = forgeMode === 'midgame'
        ? (curInfo.existingConv?.worlds.find((w) => w.isPrimary)?.worldKey || 'main')
        : 'main';
      const primaryLabel = forgeMode === 'midgame'
        ? (curInfo.existingConv?.worlds.find((w) => w.isPrimary)?.label || primaryLoaded.pack.title)
        : (newPrimaryLabel.trim() || primaryMeta?.title || primaryLoaded.pack.title);
      const primaryColor = forgeMode === 'midgame'
        ? (curInfo.existingConv?.worlds.find((w) => w.isPrimary)?.colorHex || DEFAULT_WORLD_COLORS[0])
        : newPrimaryColor;

      const worldInputs: WeaveWorldInput[] = [
        {
          worldKey: primaryKey,
          isPrimary: true,
          pack: primaryLoaded.pack,
          label: primaryLabel,
          colorHex: primaryColor,
          packHash: primaryLoaded.hash,
        },
      ];
      const links: ConvergenceLink[] = [];
      const validationErrors: string[] = [];

      const existingLinkIds = new Set<string>(
        forgeMode === 'midgame' && curInfo.existingConv ? curInfo.existingConv.links.map((l) => l.id) : [],
      );
      const addedWorldKeys: string[] = [];
      const mergeTicks: number[] = [];

      for (let i = 0; i < secondaryDrafts.length; i++) {
        const s = secondaryDrafts[i];
        const subLoaded = await ensureLoadedMotherPack(s.motherId);
        if (runId !== previewRunId) return;
        if (!subLoaded) {
          validationErrors.push(tr(`无法读取副世界「${s.label}」的历史包内容。`, `Could not load pack for "${s.label}".`));
          continue;
        }
        const dtSlot = forgeRootEl.querySelector<HTMLElement>(`[data-m27-dt-slot="${s.slotId}"]`);
        if (dtSlot && !dtSlot.querySelector('.m27-dual-track')) {
          updateAlignReadoutInPlace(s);
          updateDualTrackInPlace(s);
        }
        const subOrigin = parseOriginLabel(subLoaded.pack.calendar?.origin_label);
        const atTick = parseFlexibleTickInput(s.atInput, primaryOrigin);
        if (atTick === null) {
          validationErrors.push(tr(`副世界「${s.label}」的融合发生时刻格式无效，请检查日期或天数。`, `Invalid convergence time for "${s.label}".`));
          continue;
        }

        let splitAtTick: number | undefined;
        if (s.splitEnabled) {
          const parsedSplit = parseFlexibleTickInput(s.splitAtInput, primaryOrigin);
          if (parsedSplit === null) {
            validationErrors.push(tr(`副世界「${s.label}」的后期分离时刻格式无效。`, `Invalid split time for "${s.label}".`));
            continue;
          }
          if (parsedSplit <= atTick) {
            validationErrors.push(tr(`副世界「${s.label}」的后期分离时刻必须晚于融合发生时刻。`, `Split time for "${s.label}" must be later than convergence time.`));
            continue;
          }
          splitAtTick = parsedSplit;
        }

        const alignSpec = buildAlignSpec(s, primaryOrigin, subOrigin);
        if (s.alignMode === 'anchor_tick') {
          if (alignSpec.anchorPrimaryTick === undefined || alignSpec.anchorSecondaryTick === undefined) {
            validationErrors.push(tr(`副世界「${s.label}」请同时填写有效的主世界基准时刻与副世界对应时刻。`, `Enter valid main and secondary reference times for "${s.label}".`));
            continue;
          }
        }

        const omenSpanMinutes = s.omenEnabled && Number.isFinite(s.omenDays) && s.omenDays > 0
          ? Math.round(s.omenDays * MINUTES_PER_DAY)
          : undefined;

        const effectiveTimeRate = computeEffectiveTimeRate(s.linkKind, s.timeRate);
        worldInputs.push({
          worldKey: s.worldKey,
          isPrimary: false,
          pack: subLoaded.pack,
          label: s.label.trim() || subLoaded.pack.title,
          colorHex: s.colorHex,
          packHash: subLoaded.hash,
          calendarAlign: alignSpec,
          timeRate: effectiveTimeRate,
          ...(forgeMode === 'midgame' ? { enteredAtTick: curInfo.nowTick } : {}),
          ...(splitAtTick !== undefined ? { splitAtTick } : {}),
        });
        addedWorldKeys.push(s.worldKey);
        mergeTicks.push(atTick);

        let linkId = `link_${s.worldKey}`;
        let suffix = 2;
        while (existingLinkIds.has(linkId)) {
          linkId = `link_${s.worldKey}_${suffix++}`;
        }
        existingLinkIds.add(linkId);

        links.push({
          id: linkId,
          kind: s.linkKind,
          fromWorldKey: primaryKey,
          toWorldKey: s.worldKey,
          timing: s.timing,
          atTick,
          ...(omenSpanMinutes ? { omenSpanMinutes } : {}),
          ...(s.linkTitle.trim() ? { title: s.linkTitle.trim() } : {}),
          ...(s.linkDescription.trim() ? { description: s.linkDescription.trim() } : {}),
        });
      }

      if (validationErrors.length) {
        preview = {
          ok: false,
          addedWorldKeys: [],
          worldCount: 0,
          entityCount: 0,
          eventCount: 0,
          synthCount: 0,
          preMergeCount: 0,
          mergeTick: curInfo.nowTick,
          timeSpanStart: '',
          timeSpanEnd: '',
          errors: validationErrors,
          warnings: [],
        };
        previewRunning = false;
        renderPreviewCard();
        renderExecCard();
        return;
      }

      const woven: WeaveResult = weaveWorldPacks(
        worldInputs,
        links,
        forgeMode === 'midgame' && curInfo.existingConv?.worlds?.length
          ? { existingWorlds: curInfo.existingConv.worlds }
          : undefined,
      );
      if (runId !== previewRunId) return;

      if (!woven.ok || !woven.pack || !woven.packText || !woven.loaded || !woven.config) {
        preview = {
          ok: false,
          addedWorldKeys: [],
          worldCount: 0,
          entityCount: 0,
          eventCount: 0,
          synthCount: 0,
          preMergeCount: 0,
          mergeTick: curInfo.nowTick,
          timeSpanStart: '',
          timeSpanEnd: '',
          errors: woven.errors.length ? woven.errors.map(localizeWeaveIssue) : [tr('多世界合包未通过校验。', 'Multi-world weave validation failed.')],
          warnings: woven.warnings.map(localizeWeaveIssue),
        };
        previewRunning = false;
        renderPreviewCard();
        renderExecCard();
        return;
      }

      let finalPackText = woven.packText;
      let finalLoaded = woven.loaded;
      let finalPack = woven.pack;

      // Apply optional user-specified title in new-pack mode and re-validate cleanly
      if (forgeMode === 'new' && customMergedTitle.trim() && customMergedTitle.trim() !== finalPack.title) {
        const rawObj = JSON.parse(finalPackText) as Record<string, unknown>;
        rawObj.title = customMergedTitle.trim();
        const patchedText = JSON.stringify(rawObj);
        const recheck = validatePackText(patchedText);
        if (recheck.ok && recheck.loaded) {
          finalPackText = patchedText;
          finalLoaded = recheck.loaded;
          finalPack = recheck.loaded.pack;
        }
      }

      // Preserve existing convergence worlds/links when incrementally merging into an already multi-world campaign
      let finalConfig: ConvergenceConfig = woven.config;
      if (forgeMode === 'midgame' && curInfo.existingConv && curInfo.existingConv.worlds.length > 1) {
        const prevWorlds = curInfo.existingConv.worlds;
        const newSubWorlds = woven.config.worlds.slice(1);
        finalConfig = {
          version: 1,
          worlds: [...prevWorlds, ...newSubWorlds],
          links: [...curInfo.existingConv.links, ...woven.config.links],
          ...(curInfo.existingConv.splitEvents || woven.config.splitEvents
            ? {
                splitEvents: {
                  ...(curInfo.existingConv.splitEvents || {}),
                  ...(woven.config.splitEvents || {}),
                },
              }
            : {}),
          wovenAtTick: curInfo.nowTick,
          midGameMerged: true,
        };
      }

      const effectiveMergeTick = forgeMode === 'midgame'
        ? curInfo.nowTick
        : (mergeTicks[0] ?? finalLoaded.coverage.start);

      let preMergeCount = 0;
      if (forgeMode === 'midgame') {
        for (const wk of addedWorldKeys) {
          preMergeCount += planMidGamePreMergeRecords(finalLoaded, wk, curInfo.startTick, effectiveMergeTick).length;
        }
      }

      const synthCount = finalPack.events.filter((e) => e.id.startsWith(CONVERGENCE_SYNTH_PREFIX)).length;
      const mergedOrigin = parseOriginLabel(finalPack.calendar?.origin_label) ?? primaryOrigin;

      preview = {
        ok: true,
        packText: finalPackText,
        pack: finalPack,
        loaded: finalLoaded,
        config: finalConfig,
        addedWorldKeys,
        worldCount: finalConfig.worlds.length,
        entityCount: finalPack.entities.length,
        eventCount: finalPack.events.length,
        synthCount,
        preMergeCount,
        mergeTick: effectiveMergeTick,
        timeSpanStart: formatTickReadable(finalLoaded.coverage.start, mergedOrigin),
        timeSpanEnd: formatTickReadable(finalLoaded.coverage.end, mergedOrigin),
        errors: [],
        warnings: woven.warnings.map(localizeWeaveIssue),
      };
    } catch (err) {
      if (runId !== previewRunId) return;
      preview = {
        ok: false,
        addedWorldKeys: [],
        worldCount: 0,
        entityCount: 0,
        eventCount: 0,
        synthCount: 0,
        preMergeCount: 0,
        mergeTick: curInfo.nowTick,
        timeSpanStart: '',
        timeSpanEnd: '',
        errors: [formatErrorMessage(err)],
        warnings: [],
      };
    }

    previewRunning = false;
    renderPreviewCard();
    renderExecCard();
  }

  async function addSecondaryByMotherId(motherId: string, switchToForge: boolean): Promise<void> {
    const meta = motherPacks.find((m) => m.id === motherId);
    if (!meta) return;

    if (isMetaDuplicateOfDrafts(meta)) {
      if (switchToForge) {
        activeTab = 'forge';
        renderTabs();
      }
      notify('info', tr(`「${meta.title}」已在副世界槽位中，不能重复添加。`, `"${meta.title}" is already in a secondary slot.`));
      return;
    }

    if (forgeMode === 'midgame' && isMetaInCurrentCampaign(meta)) {
      notify('warning', tr(`「${meta.title}」已在本局中，不能重复并入同一个世界。`, `"${meta.title}" is already active in this campaign and cannot be merged again.`));
      return;
    }

    const maxSub = maxSecondaryAllowed();
    if (secondaryDrafts.length >= maxSub) {
      notify('warning', t('m26_maxWorldsHint'));
      return;
    }

    if (forgeMode === 'new' && isMetaDuplicateOfNewPrimary(meta)) {
      if (!userPickedNewPrimary) {
        const alt = motherPacks.find((m) => m.id !== motherId && !isMetaDuplicateOfDrafts(m));
        newPrimaryMotherId = alt?.id || '';
        newPrimaryLabel = alt?.title || '';
        if (alt?.colorHex) newPrimaryColor = alt.colorHex;
      } else {
        notify('warning', tr('该世界已被选为主世界，不能同时作为副世界。', 'This pack is already selected as the main world.'));
        return;
      }
    }

    if (forgeMode === 'new' && newPrimaryMotherId && !loadedPackCache.has(newPrimaryMotherId)) {
      await ensureLoadedMotherPack(newPrimaryMotherId);
    }
    const subLoaded = await ensureLoadedMotherPack(motherId);
    const usedKeys = usedWorldKeysSet();
    const worldKey = allocateWorldKey(meta.packId || meta.title, usedKeys, secondaryDrafts.length + 1);
    const usedColors = [
      forgeMode === 'midgame'
        ? (curInfo.existingConv?.worlds.map((w) => w.colorHex) ?? [DEFAULT_WORLD_COLORS[0]])
        : [newPrimaryColor],
      secondaryDrafts.map((s) => s.colorHex),
    ].flat();
    const colorHex = meta.colorHex && !usedColors.some((c) => c.toLowerCase() === meta.colorHex.toLowerCase())
      ? meta.colorHex
      : pickUnusedColor(usedColors, secondaryDrafts.length + 1);

    const defaultTiming: ConvergenceTiming = forgeMode === 'midgame' ? 'present' : 'past';
    const subOrigin = subLoaded ? parseOriginLabel(subLoaded.pack.calendar?.origin_label) : parseOriginLabel(meta.originLabel);
    const subSpan = subLoaded ? summarizeWorldTimeSpan(subLoaded) : null;
    const subDefaultAnchorTick = subSpan?.denseStart ?? (subLoaded ? subLoaded.coverage.start : (Number.isFinite(meta.coverageStart) ? meta.coverageStart : 480));
    const pSpan = primarySpanNow();
    const primaryDefaultAnchorTick = forgeMode === 'midgame'
      ? curInfo.nowTick
      : (pSpan?.denseStart ?? primaryBaseTickNow());

    const draft: SecondaryDraft = {
      slotId: `sub_${++slotSeq}`,
      motherId,
      worldKey,
      label: meta.title,
      colorHex,
      linkKind: 'full_merge',
      timeRate: 1,
      timing: defaultTiming,
      atInput: defaultAtInputForTiming(defaultTiming),
      alignMode: 'same_origin',
      dayOffset: 0,
      anchorMainInput: formatTickClean(primaryDefaultAnchorTick, primaryOriginNow()),
      anchorSubInput: formatTickClean(subDefaultAnchorTick, subOrigin),
      anchorMainTouched: false,
      anchorSubTouched: false,
      selectedEraClusterId: '',
      linkTitle: '',
      linkDescription: '',
      omenEnabled: false,
      omenDays: 3,
      splitEnabled: false,
      splitAtInput: formatTickClean(primaryBaseTickNow() + 60 * MINUTES_PER_DAY, primaryOriginNow()),
      advOpen: false,
      expanded: true,
    };

    secondaryDrafts.push(draft);
    midGameReceipt = null;
    if (switchToForge) activeTab = 'forge';
    renderTabs();
    renderLibraryCards();
    renderForgeMain();
    notify('success', `${t('m26_libAddedSecondary')}：${meta.title}`);
    schedulePreview(0);
  }

  async function refreshMotherLibrary(): Promise<void> {
    libraryLoading = true;
    renderLibraryCards();
    try {
      motherPacks = await listMotherPacks();
      if (!newPrimaryMotherId && motherPacks.length) {
        newPrimaryMotherId = motherPacks[0].id;
        newPrimaryLabel = motherPacks[0].title;
        newPrimaryColor = motherPacks[0].colorHex || DEFAULT_WORLD_COLORS[0];
      } else if (newPrimaryMotherId && !motherPacks.some((m) => m.id === newPrimaryMotherId)) {
        newPrimaryMotherId = motherPacks[0]?.id || '';
        newPrimaryLabel = motherPacks[0]?.title || '';
      }
      if (newPrimaryMotherId) {
        await ensureLoadedMotherPack(newPrimaryMotherId);
      }
      // Drop any secondary slot whose pack was deleted and warm remaining secondary packs
      const validIds = new Set(motherPacks.map((m) => m.id));
      secondaryDrafts = secondaryDrafts.filter((s) => validIds.has(s.motherId));
      for (const s of secondaryDrafts) {
        await ensureLoadedMotherPack(s.motherId);
      }
    } catch (err) {
      notify('error', formatErrorMessage(err));
    } finally {
      libraryLoading = false;
      renderTabs();
      renderLibraryToolbarState();
      renderLibraryCards();
      renderForgeMain();
      schedulePreview(0);
    }
  }

  // Event handlers
  searchInput.addEventListener('input', () => {
    libSearch = searchInput.value;
    renderLibraryCards();
  });

  hiddenFileInput.addEventListener('change', async () => {
    const file = hiddenFileInput.files?.[0];
    hiddenFileInput.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const res = await saveMotherPack(text, { sourceKind: 'upload' });
      if (!res.ok) {
        notify('error', tf('m26_libInvalidPack', { reason: res.errors.join('；') }));
        return;
      }
      loadedPackCache.delete(res.meta.id);
      await refreshMotherLibrary();
      notify(
        'success',
        res.deduplicated
          ? t('m26_libDuplicateNote')
          : tf('m26_libSavedOk', { name: res.meta.title }),
      );
    } catch (err) {
      notify('error', tf('m26_libInvalidPack', { reason: formatErrorMessage(err) }));
    }
  });

  backdrop.addEventListener('click', async (ev) => {
    const target = ev.target as HTMLElement | null;
    if (!target) return;
    if (target === backdrop) {
      closeModal();
      return;
    }

    // Tab switch
    const tabBtn = target.closest<HTMLElement>('[data-m26-tab]');
    if (tabBtn) {
      const next = tabBtn.dataset.m26Tab as ModalTab;
      if (next === 'library' || next === 'forge') {
        activeTab = next;
        renderTabs();
        if (activeTab === 'forge') {
          renderForgeMain();
          renderPreviewCard();
          renderExecCard();
        }
      }
      return;
    }

    // Mode switch
    const modeBtn = target.closest<HTMLButtonElement>('[data-m26-mode]');
    if (modeBtn && !modeBtn.disabled) {
      const nextMode = modeBtn.dataset.m26Mode as ForgeMode;
      if ((nextMode === 'midgame' || nextMode === 'new') && nextMode !== forgeMode) {
        forgeMode = nextMode;
        midGameReceipt = null;
        newPackReceipt = null;
        // Trim secondary slots if switching into midgame with fewer remaining slots
        const maxSub = maxSecondaryAllowed();
        if (secondaryDrafts.length > maxSub) {
          secondaryDrafts = secondaryDrafts.slice(0, maxSub);
        }
        // Avoid primary/secondary collision in new mode
        if (forgeMode === 'new' && newPrimaryMotherId) {
          secondaryDrafts = secondaryDrafts.filter((s) => s.motherId !== newPrimaryMotherId);
        }
        renderTabs();
        renderLibraryCards();
        renderForgeMain();
        schedulePreview(0);
      }
      return;
    }

    // Primary color swatch
    const pColorBtn = target.closest<HTMLElement>('[data-m26-primary-color]');
    if (pColorBtn) {
      const hex = pColorBtn.dataset.m26PrimaryColor;
      if (hex) {
        newPrimaryColor = hex;
        renderForgeMain();
        schedulePreview(0);
      }
      return;
    }

    // Secondary color swatch
    const sColorBtn = target.closest<HTMLElement>('[data-sub-color]');
    if (sColorBtn) {
      const slotId = sColorBtn.dataset.slot;
      const hex = sColorBtn.dataset.subColor;
      const draft = secondaryDrafts.find((s) => s.slotId === slotId);
      if (draft && hex) {
        draft.colorHex = hex;
        renderForgeMain();
        schedulePreview(0);
      }
      return;
    }

    // Secondary discrete choices (linkKind / timing / alignMode)
    const choiceBtn = target.closest<HTMLElement>('[data-sub-choice]');
    if (choiceBtn) {
      const slotId = choiceBtn.dataset.slot;
      const field = choiceBtn.dataset.subChoice;
      const val = choiceBtn.dataset.val;
      const draft = secondaryDrafts.find((s) => s.slotId === slotId);
      if (draft && field && val) {
        if (field === 'linkKind') {
          const nextKind = val as ConvergenceTopology;
          draft.linkKind = nextKind;
          if (nextKind === 'full_merge') {
            draft.timeRate = 1;
          } else {
            draft.timeRate = computeEffectiveTimeRate(nextKind, draft.timeRate);
          }
        } else if (field === 'timing') {
          const nextTiming = val as ConvergenceTiming;
          draft.timing = nextTiming;
          draft.atInput = defaultAtInputForTiming(nextTiming);
        } else if (field === 'alignMode') {
          const prevMode = draft.alignMode;
          const nextMode = val as CalendarAlignMode;
          draft.alignMode = nextMode;
          // Prefer dense main-plot start (not ancient coverage.start) when switching from same_origin to anchor_tick.
          if (nextMode === 'anchor_tick' && prevMode !== 'anchor_tick') {
            if (!draft.anchorMainTouched) {
              const pSpan = primarySpanNow();
              const pTick = forgeMode === 'midgame' ? curInfo.nowTick : (pSpan?.denseStart ?? primaryBaseTickNow());
              draft.anchorMainInput = formatTickClean(pTick, primaryOriginNow());
            }
            if (!draft.anchorSubTouched) {
              const sSpan = subSpanForDraft(draft);
              if (sSpan) {
                const sTick = sSpan.denseStart ?? sSpan.coverageStart;
                draft.anchorSubInput = formatTickClean(sTick, sSpan.origin);
              }
            }
          }
        }
        renderForgeMain();
        schedulePreview(0);
      }
      return;
    }

    // Named actions
    const actBtn = target.closest<HTMLElement>('[data-m26-act]');
    if (!actBtn) return;
    const act = actBtn.dataset.m26Act;

    if (act === 'pick-era-cluster') {
      return;
    }

    if (act === 'close') {
      closeModal();
      return;
    }

    if (act === 'goto-library') {
      activeTab = 'library';
      renderTabs();
      return;
    }

    if (act === 'capture-current') {
      if (busy) return;
      curInfo = readCurrentCampaignInfo();
      if (!curInfo.packJson) {
        notify('warning', t('m26_libNoCurrentCampaign'));
        renderLibraryToolbarState();
        return;
      }
      const res = await saveMotherPack(curInfo.packJson, { sourceKind: 'current' });
      if (!res.ok) {
        notify('error', tf('m26_libInvalidPack', { reason: res.errors.join('；') }));
        return;
      }
      loadedPackCache.delete(res.meta.id);
      await refreshMotherLibrary();
      notify(
        'success',
        res.deduplicated
          ? t('m26_libDuplicateNote')
          : tf('m26_libSavedOk', { name: res.meta.title }),
      );
      return;
    }

    if (act === 'toggle-import-drawer') {
      importDrawerOpen = !importDrawerOpen;
      renderLibraryToolbarState();
      return;
    }

    if (act === 'import-st-lib') {
      if (busy) return;
      const idx = Number(actBtn.dataset.stIdx);
      const entry = listLibrary()[idx];
      if (!entry) return;
      const res = await importFromStLibrary(entry);
      if (!res.ok) {
        notify('error', tf('m26_libInvalidPack', { reason: res.errors.join('；') }));
        return;
      }
      loadedPackCache.delete(res.meta.id);
      await refreshMotherLibrary();
      notify(
        'success',
        res.deduplicated
          ? t('m26_libDuplicateNote')
          : tf('m26_libSavedOk', { name: res.meta.title }),
      );
      return;
    }

    if (act === 'upload-local') {
      if (busy) return;
      hiddenFileInput.value = '';
      hiddenFileInput.click();
      return;
    }

    if (act === 'cycle-color') {
      const id = actBtn.dataset.id || '';
      const meta = motherPacks.find((m) => m.id === id);
      if (!meta) return;
      const nextColor = pickNextColor(meta.colorHex);
      const updated = await updateMotherPackMeta(id, { colorHex: nextColor });
      if (updated) {
        meta.colorHex = updated.colorHex;
        renderLibraryCards();
      }
      return;
    }

    if (act === 'set-secondary') {
      const id = actBtn.dataset.id || '';
      await addSecondaryByMotherId(id, true);
      return;
    }

    if (act === 'set-primary') {
      const id = actBtn.dataset.id || '';
      const meta = motherPacks.find((m) => m.id === id);
      if (!meta) return;
      forgeMode = 'new';
      userPickedNewPrimary = true;
      newPrimaryMotherId = meta.id;
      newPrimaryLabel = meta.title;
      newPrimaryColor = meta.colorHex || DEFAULT_WORLD_COLORS[0];
      secondaryDrafts = secondaryDrafts.filter((s) => s.motherId !== meta.id);
      await ensureLoadedMotherPack(meta.id);
      activeTab = 'forge';
      renderTabs();
      renderLibraryCards();
      renderForgeMain();
      schedulePreview(0);
      return;
    }

    if (act === 'export-mother') {
      const id = actBtn.dataset.id || '';
      const rec = await getMotherPack(id);
      if (!rec) {
        notify('error', tr('未找到该母世界包记录。', 'Mother world pack not found.'));
        return;
      }
      triggerDownload(exportMotherPackFilename(rec), rec.packText);
      notify('success', tf('m26_libExportedOk', { name: rec.title }));
      return;
    }

    if (act === 'ask-delete') {
      pendingDeleteId = actBtn.dataset.id || null;
      renderLibraryCards();
      return;
    }

    if (act === 'cancel-delete') {
      pendingDeleteId = null;
      renderLibraryCards();
      return;
    }

    if (act === 'confirm-delete') {
      const id = actBtn.dataset.id || '';
      const meta = motherPacks.find((m) => m.id === id);
      pendingDeleteId = null;
      const ok = await removeMotherPack(id);
      if (ok) {
        loadedPackCache.delete(id);
        await refreshMotherLibrary();
        notify('info', tf('m26_libDeletedOk', { name: meta?.title || '' }));
      }
      return;
    }

    if (act === 'add-sub-from-select') {
      const sel = forgeRootEl.querySelector<HTMLSelectElement>('[data-m26-add-sub-select]');
      const motherId = sel?.value || '';
      if (!motherId) return;
      await addSecondaryByMotherId(motherId, false);
      return;
    }

    if (act === 'toggle-sub') {
      const slotId = actBtn.dataset.slot;
      const draft = secondaryDrafts.find((s) => s.slotId === slotId);
      if (draft) {
        draft.expanded = !draft.expanded;
        renderForgeMain();
      }
      return;
    }

    if (act === 'collapse-all-sub') {
      for (const s of secondaryDrafts) s.expanded = false;
      renderForgeMain();
      return;
    }

    if (act === 'expand-all-sub') {
      for (const s of secondaryDrafts) s.expanded = true;
      renderForgeMain();
      return;
    }

    if (act === 'clear-sub-filter') {
      subFilter = '';
      renderForgeMain();
      return;
    }

    if (act === 'remove-sub') {
      const slotId = actBtn.dataset.slot;
      secondaryDrafts = secondaryDrafts.filter((s) => s.slotId !== slotId);
      if (secondaryDrafts.length < 4) subFilter = '';
      renderTabs();
      renderLibraryCards();
      renderForgeMain();
      schedulePreview(0);
      return;
    }

    if (act === 'run-preview') {
      void runPreviewNow();
      return;
    }

    if (act === 'download-backup') {
      if (busy) return;
      try {
        const backupJson = engine.exportBackup();
        const chatTag = (engine.campaign()?.chatId || 'chat').replace(/[^\w.-]+/g, '_');
        triggerDownload(`canon-backup-before-convergence-${chatTag}-${Date.now()}.json`, backupJson);
        backupDownloaded = true;
        renderExecCard();
        notify('success', t('m26_backupDownloadedOk'));
      } catch (err) {
        notify('error', tf('m26_applyError', { reason: formatErrorMessage(err) }));
      }
      return;
    }

    if (act === 'quick-align-mainplot') {
      const slotId = actBtn.dataset.slot;
      const draft = secondaryDrafts.find((s) => s.slotId === slotId);
      if (draft) {
        const pSpan = primarySpanNow();
        const sSpan = subSpanForDraft(draft);
        const pTick = forgeMode === 'midgame'
          ? curInfo.nowTick
          : (pSpan?.denseStart ?? pSpan?.coverageStart ?? primaryBaseTickNow());
        const sTick = sSpan?.denseStart ?? sSpan?.coverageStart ?? 480;
        draft.alignMode = 'anchor_tick';
        draft.anchorMainInput = formatTickClean(pTick, primaryOriginNow());
        draft.anchorSubInput = formatTickClean(sTick, sSpan?.origin ?? null);
        draft.anchorMainTouched = true;
        draft.anchorSubTouched = true;
        draft.selectedEraClusterId = '';
        draft.dtViewMinTick = null;
        draft.dtViewMaxTick = null;
        renderForgeMain();
        schedulePreview(0);
      }
      return;
    }

    if (act === 'fill-anchor') {
      const slotId = actBtn.dataset.slot;
      const side = actBtn.dataset.anchorSide;
      const preset = actBtn.dataset.anchorPreset;
      const draft = secondaryDrafts.find((s) => s.slotId === slotId);
      if (draft && side && preset) {
        if (side === 'main') {
          const pSpan = primarySpanNow();
          const pOrigin = pSpan?.origin ?? primaryOriginNow();
          let targetTick: number | null = null;
          if (preset === 'clock') targetTick = curInfo.nowTick;
          else if (preset === 'dense_start') targetTick = pSpan?.denseStart ?? pSpan?.coverageStart ?? null;
          else if (preset === 'cov_start') targetTick = pSpan?.coverageStart ?? null;
          if (targetTick !== null) {
            draft.anchorMainInput = formatTickClean(targetTick, pOrigin);
            draft.anchorMainTouched = true;
            renderForgeMain();
            schedulePreview(0);
          }
        } else if (side === 'sub') {
          const sSpan = subSpanForDraft(draft);
          const sOrigin = sSpan?.origin ?? null;
          let targetTick: number | null = null;
          if (preset === 'dense_start') targetTick = sSpan?.denseStart ?? sSpan?.coverageStart ?? null;
          else if (preset === 'cov_start') targetTick = sSpan?.coverageStart ?? null;
          else if (preset === 'cov_end') targetTick = sSpan?.coverageEnd ?? null;
          if (targetTick !== null) {
            draft.anchorSubInput = formatTickClean(targetTick, sOrigin);
            draft.anchorSubTouched = true;
            draft.selectedEraClusterId = '';
            renderForgeMain();
            schedulePreview(0);
          }
        }
      }
      return;
    }

    if (act === 'remove-active-world' || act === 'revert-single-world') {
      const wk = actBtn.dataset.worldKey || '';
      if (wk) await handleRemoveActiveWorld(wk);
      return;
    }

    if (act === 'jump-import-backup') {
      if (!opts.onImportBackup) return;
      closeModal();
      opts.onImportBackup();
      return;
    }

    if (act === 'jump-unbind') {
      if (!opts.onUnbindCampaign) return;
      closeModal();
      await opts.onUnbindCampaign();
      return;
    }

    if (act === 'apply-midgame') {
      if (busy) return;
      if (!backupDownloaded) {
        notify('warning', t('m26_backupRequiredError'));
        return;
      }
      if (!preview?.ok || !preview.packText || !preview.config) {
        notify('warning', t('m26_previewFailed'));
        return;
      }
      busy = true;
      renderExecCard();
      try {
        // Automatically safeguard the pre-merge standalone primary pack in the Mother-World Library
        // so 1-click "Revert to pre-merge single world" always succeeds at 0 cost.
        if (!curInfo.existingConv && curInfo.packJson && curInfo.loaded) {
          try {
            await saveMotherPack(curInfo.packJson, {
              title: curInfo.loaded.pack.title,
              sourceKind: 'current',
            });
            motherPacks = await listMotherPacks();
          } catch {
            // best-effort safeguard
          }
        }
        const mergedLabels = secondaryDrafts
          .map((s) => s.label.trim() || motherPacks.find((m) => m.id === s.motherId)?.title || tr('副世界', 'Secondary world'))
          .join(isEn() ? ', ' : '、');
        const res = await engine.applyConvergence(preview.packText, preview.config, {
          addedWorldKeys: preview.addedWorldKeys,
          mergeTick: preview.mergeTick,
        });
        fallbackCurrentPackJson = null;
        curInfo = readCurrentCampaignInfo();
        removalBlockedReason = null;
        midGameReceipt = {
          worldsLabel: mergedLabels,
          preMergeSettledCount: res.preMergeSettledCount,
          totalWorlds: curInfo.existingConv?.worlds.length ?? preview.worldCount,
        };
        secondaryDrafts = [];
        subFilter = '';
        preview = null;
        busy = false;
        renderTabs();
        renderLibraryCards();
        renderForgeMain();
        renderPreviewCard();
        renderExecCard();
        notify('success', tf('m26_applyMidGameSuccess', { worlds: mergedLabels }));
        opts.onMerged?.();
      } catch (err) {
        busy = false;
        renderExecCard();
        notify('error', tf('m26_applyError', { reason: formatErrorMessage(err) }));
      }
      return;
    }

    if (act === 'open-graph-3d') {
      closeModal();
      opts.onOpenGraph3D?.();
      return;
    }

    if (act === 'download-forged') {
      if (!preview?.ok || !preview.packText || !preview.pack) return;
      const fname = exportMotherPackFilename({
        packId: preview.pack.pack_id,
        title: preview.pack.title,
        version: preview.pack.pack_version,
      });
      triggerDownload(fname, preview.packText);
      notify('success', tf('m26_libExportedOk', { name: preview.pack.title }));
      return;
    }

    if (act === 'save-forged-mother') {
      if (!preview?.ok || !preview.packText || !preview.pack) return;
      const saved = await saveMotherPack(preview.packText, {
        title: preview.pack.title,
        sourceKind: 'studio',
      });
      if (!saved.ok) {
        notify('error', tf('m26_applyError', { reason: saved.errors.join('；') }));
        return;
      }
      newPackReceipt = { title: saved.meta.title, worldCount: preview.worldCount };
      motherPacks = await listMotherPacks();
      renderTabs();
      renderLibraryCards();
      renderExecCard();
      notify('success', tf('m26_newCampaignCreated', { title: saved.meta.title }));
      return;
    }

    if (act === 'bind-forged') {
      if (!preview?.ok || !preview.packText || !preview.config || !opts.onBindNewPack) return;
      const packText = preview.packText;
      const convConfig = preview.config;
      closeModal();
      opts.onBindNewPack(packText, convConfig);
    }
  });

  // Delegated input/change handlers inside forge pane (without tearing down focused inputs!)
  forgeRootEl.addEventListener('change', async (ev) => {
    const target = ev.target as HTMLElement | null;
    if (!target) return;

    if (target.matches('[data-m26-primary-select]')) {
      const sel = target as HTMLSelectElement;
      userPickedNewPrimary = Boolean(sel.value);
      newPrimaryMotherId = sel.value;
      const meta = motherPacks.find((m) => m.id === newPrimaryMotherId);
      newPrimaryLabel = meta?.title || '';
      if (meta?.colorHex) newPrimaryColor = meta.colorHex;
      if (newPrimaryMotherId) {
        secondaryDrafts = secondaryDrafts.filter((s) => s.motherId !== newPrimaryMotherId);
        await ensureLoadedMotherPack(newPrimaryMotherId);
      }
      renderTabs();
      renderLibraryCards();
      renderForgeMain();
      schedulePreview(0);
      return;
    }

    if (target.matches('[data-m26-act="pick-era-cluster"]')) {
      const sel = target as HTMLSelectElement;
      const slotId = sel.dataset.slot;
      const idx = Number(sel.dataset.m26Idx);
      const draft = (slotId ? secondaryDrafts.find((s) => s.slotId === slotId) : undefined)
        ?? (Number.isInteger(idx) ? secondaryDrafts[idx] : undefined);
      if (!draft) return;
      const clusterId = sel.value;
      const opt = sel.selectedOptions?.[0]
        ?? sel.options?.[sel.selectedIndex]
        ?? Array.from(sel.options || []).find((o) => o.value === clusterId);
      if (!clusterId || !opt) {
        draft.selectedEraClusterId = '';
        return;
      }
      const repTick = Number(opt.dataset.repTick ?? clusterId);
      if (!Number.isFinite(repTick)) return;
      const subLoaded = loadedPackCache.get(draft.motherId) ?? null;
      const meta = motherPacks.find((m) => m.id === draft.motherId);
      const subOrigin = subLoaded
        ? parseOriginLabel(subLoaded.pack.calendar?.origin_label)
        : (meta ? parseOriginLabel(meta.originLabel) : null);
      draft.anchorSubInput = formatTickClean(repTick, subOrigin);
      draft.anchorSubTouched = true;
      draft.selectedEraClusterId = clusterId;
      draft.dtViewMinTick = null;
      draft.dtViewMaxTick = null;
      const ancInput = forgeRootEl.querySelector<HTMLInputElement>(
        `input[data-slot="${draft.slotId}"][data-sub-field="anchorSubInput"]`,
      );
      if (ancInput) ancInput.value = draft.anchorSubInput;
      updateAlignReadoutInPlace(draft);
      updateDualTrackInPlace(draft);
      schedulePreview(0);
      return;
    }

    if (target.matches('[data-sub-field="timeRate"]')) {
      const inp = target as HTMLInputElement;
      const slotId = inp.dataset.slot;
      const draft = secondaryDrafts.find((s) => s.slotId === slotId);
      if (draft) {
        draft.timeRate = computeEffectiveTimeRate(draft.linkKind, Number(inp.value));
        inp.value = String(draft.timeRate);
        updateRateChipInPlace(draft);
        updateAlignReadoutInPlace(draft);
        updateDualTrackInPlace(draft);
        schedulePreview(0);
      }
      return;
    }

    if (target.matches('[data-sub-check]')) {
      const chk = target as HTMLInputElement;
      const slotId = chk.dataset.slot;
      const field = chk.dataset.subCheck;
      const draft = secondaryDrafts.find((s) => s.slotId === slotId);
      if (draft) {
        if (field === 'omenEnabled') draft.omenEnabled = chk.checked;
        if (field === 'splitEnabled') draft.splitEnabled = chk.checked;
        renderForgeMain();
        schedulePreview(0);
      }
      return;
    }
  });

  forgeRootEl.addEventListener('toggle', (ev) => {
    const det = ev.target as HTMLDetailsElement | null;
    if (!det || !det.dataset?.slotAdv) return;
    const draft = secondaryDrafts.find((s) => s.slotId === det.dataset.slotAdv);
    if (draft) draft.advOpen = det.open;
  }, true);

  forgeRootEl.addEventListener('input', (ev) => {
    const target = ev.target as HTMLInputElement | null;
    if (!target) return;

    if (target.matches('[data-m27-sub-filter]')) {
      subFilter = target.value;
      renderSecondaryListInPlace();
      return;
    }
    if (target.matches('[data-m26-primary-label]')) {
      newPrimaryLabel = target.value;
      schedulePreview(180);
      return;
    }
    if (target.matches('[data-m26-merged-title]')) {
      customMergedTitle = target.value;
      schedulePreview(180);
      return;
    }

    const slotId = target.dataset.slot;
    const field = target.dataset.subField;
    if (!slotId || !field) return;
    const draft = secondaryDrafts.find((s) => s.slotId === slotId);
    if (!draft) return;

    if (field === 'label') {
      draft.label = target.value;
      const titleEl = forgeRootEl.querySelector<HTMLElement>(`[data-slot-title="${slotId}"]`);
      if (titleEl) {
        const idx = secondaryDrafts.indexOf(draft);
        const meta = motherPacks.find((m) => m.id === draft.motherId);
        const displayTitle = draft.label.trim() || meta?.title || tr(`副世界 ${idx + 1}`, `Secondary world ${idx + 1}`);
        titleEl.textContent = `${tr(`副世界 ${idx + 1}`, `Secondary ${idx + 1}`)} · ${displayTitle}`;
      }
    } else if (field === 'atInput') {
      draft.atInput = target.value;
      const readoutEl = forgeRootEl.querySelector<HTMLElement>(`[data-at-readout="${slotId}"]`);
      if (readoutEl) {
        const origin = primaryOriginNow();
        const parsed = parseFlexibleTickInput(draft.atInput, origin);
        readoutEl.innerHTML = parsed !== null
          ? `<span class="m26-parse-ok">✓ ${esc(formatTickReadable(parsed, origin))}</span>`
          : `<span class="m26-parse-err">${esc(tr('请输入有效日期（如 2021-06-01）或天数（如 第 30 天 / D30）', 'Enter a valid date (YYYY-MM-DD) or day (e.g. D30 08:00)'))}</span>`;
      }
      updateDualTrackInPlace(draft);
    } else if (field === 'dayOffset') {
      const n = Number(target.value);
      draft.dayOffset = Number.isFinite(n) ? n : 0;
      const alignChipEl = forgeRootEl.querySelector<HTMLElement>(`[data-slot-align-chip="${slotId}"]`);
      if (alignChipEl) alignChipEl.textContent = alignSummary(draft);
      updateAlignReadoutInPlace(draft);
      updateDualTrackInPlace(draft);
    } else if (field === 'anchorMainInput') {
      draft.anchorMainInput = target.value;
      draft.anchorMainTouched = true;
      updateAlignReadoutInPlace(draft);
      updateDualTrackInPlace(draft);
    } else if (field === 'anchorSubInput') {
      draft.anchorSubInput = target.value;
      draft.anchorSubTouched = true;
      draft.selectedEraClusterId = '';
      const clusterSel = forgeRootEl.querySelector<HTMLSelectElement>(
        `select[data-m26-act="pick-era-cluster"][data-slot="${slotId}"]`,
      );
      if (clusterSel) clusterSel.value = '';
      updateAlignReadoutInPlace(draft);
      updateDualTrackInPlace(draft);
    } else if (field === 'timeRate') {
      if (draft.linkKind === 'full_merge') {
        draft.timeRate = 1;
        target.value = '1';
      } else {
        const n = Number(target.value);
        draft.timeRate = computeEffectiveTimeRate(draft.linkKind, n);
      }
      updateRateChipInPlace(draft);
      updateAlignReadoutInPlace(draft);
      updateDualTrackInPlace(draft);
    } else if (field === 'linkTitle') {
      draft.linkTitle = target.value;
    } else if (field === 'linkDescription') {
      draft.linkDescription = target.value;
    } else if (field === 'omenDays') {
      const n = Number(target.value);
      draft.omenDays = Number.isFinite(n) && n > 0 ? Math.min(365, Math.round(n)) : 1;
    } else if (field === 'splitAtInput') {
      draft.splitAtInput = target.value;
    }

    schedulePreview(180);
  });

  function updateRateChipInPlace(draft: SecondaryDraft): void {
    const chip = forgeRootEl.querySelector<HTMLElement>(`[data-slot-rate-chip="${draft.slotId}"]`);
    if (!chip) return;
    const effRate = computeEffectiveTimeRate(draft.linkKind, draft.timeRate);
    chip.hidden = effRate === 1;
    chip.textContent = formatTimeRateBadge(effRate);
  }

  function updateAlignReadoutInPlace(draft: SecondaryDraft): void {
    const el = forgeRootEl.querySelector<HTMLElement>(`[data-align-readout="${draft.slotId}"]`);
    if (!el) return;
    const primaryPack = primaryLoadedNow()?.pack ?? null;
    const subLoaded = loadedPackCache.get(draft.motherId);
    if (!primaryPack || !subLoaded) {
      el.textContent = '';
      el.hidden = true;
      return;
    }
    const primaryOrigin = primaryOriginNow();
    const subOrigin = parseOriginLabel(subLoaded.pack.calendar?.origin_label);
    const text = formatAlignReadout(primaryPack, subLoaded.pack, draft, primaryOrigin, subOrigin);
    el.textContent = text;
    el.hidden = !text;
  }

  function updateDualTrackInPlace(draft: SecondaryDraft): void {
    const slot = forgeRootEl.querySelector<HTMLElement>(`[data-m27-dt-slot="${draft.slotId}"]`);
    if (!slot) return;
    const primaryLoaded = primaryLoadedNow();
    const subLoaded = loadedPackCache.get(draft.motherId) ?? null;
    const primaryOrigin = primaryOriginNow();
    const subOrigin = subLoaded ? parseOriginLabel(subLoaded.pack.calendar?.origin_label) : null;
    slot.innerHTML = renderDualTrackHtml(draft, primaryLoaded, subLoaded, primaryOrigin, subOrigin);
  }

  function applyDualTrackZoom(draft: SecondaryDraft, factor: number, anchorU = 0.5): void {
    const snap = dualTrackSnapshots.get(draft.slotId);
    if (!snap) return;
    const dt = snap.dt;
    const curMin = dt.minTick;
    const curMax = dt.maxTick;
    const curSpan = Math.max(MINUTES_PER_DAY, curMax - curMin);
    const fullSpan = Math.max(MINUTES_PER_DAY * 14, dt.fullMaxTick - dt.fullMinTick);
    const maxAllowedSpan = Math.max(fullSpan * 1.35, curSpan * 1.5);
    const minAllowedSpan = MINUTES_PER_DAY;
    const nextSpan = Math.max(minAllowedSpan, Math.min(maxAllowedSpan, Math.round(curSpan * factor)));
    const uClamped = Math.max(0, Math.min(1, anchorU));
    const anchorTick = curMin + uClamped * curSpan;
    draft.dtViewMinTick = Math.round(anchorTick - uClamped * nextSpan);
    draft.dtViewMaxTick = draft.dtViewMinTick + nextSpan;
    updateDualTrackInPlace(draft);
  }

  function updateDualTrackHoverAt(slotId: string, svg: SVGSVGElement, clientX: number): void {
    const snap = dualTrackSnapshots.get(slotId);
    if (!snap) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const u = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const dt = snap.dt;
    const binIdx = Math.max(0, Math.min(dt.binCount - 1, Math.floor(u * dt.binCount)));
    const bin = dt.bins[binIdx];
    if (!bin) return;

    const W = 480;
    const step = W / dt.binCount;
    const cx = (binIdx + 0.5) * step;
    const cross = svg.querySelector<SVGLineElement>('[data-dt-crosshair]');
    if (cross) {
      cross.setAttribute('x1', cx.toFixed(2));
      cross.setAttribute('x2', cx.toFixed(2));
      cross.removeAttribute('hidden');
    }
    const hoverCol = svg.querySelector<SVGRectElement>('[data-dt-hover-col]');
    if (hoverCol) {
      hoverCol.setAttribute('x', (binIdx * step).toFixed(2));
      hoverCol.setAttribute('width', step.toFixed(2));
      hoverCol.removeAttribute('hidden');
    }

    const readoutEl = forgeRootEl.querySelector<HTMLElement>(`[data-m27-dt-readout="${slotId}"]`);
    if (readoutEl) {
      const pDate = formatDualTrackHoverDate(bin.primarySamples[0]?.origTick ?? bin.midTick, snap.primaryOrigin);
      const sDate = formatDualTrackHoverDate(bin.secondarySamples[0]?.origTick ?? bin.secondaryOrigMidTick, snap.subOrigin);
      const pText = formatDualTrackBinSideText(t('m27_dualTrackPrimary'), pDate, bin.primaryCount, bin.primarySamples);
      const sText = formatDualTrackBinSideText(tr('副世界', 'Secondary'), sDate, bin.secondaryCount, bin.secondarySamples);
      readoutEl.textContent = `${pText} ｜ ${sText}`;
      readoutEl.classList.add('is-hover');
    }
  }

  function clearDualTrackHover(slotId: string, svg?: SVGSVGElement | null): void {
    const targetSvg = svg ?? forgeRootEl.querySelector<SVGSVGElement>(`[data-m27-dt-svg="${slotId}"]`);
    targetSvg?.querySelector('[data-dt-crosshair]')?.setAttribute('hidden', '');
    targetSvg?.querySelector('[data-dt-hover-col]')?.setAttribute('hidden', '');
    const readoutEl = forgeRootEl.querySelector<HTMLElement>(`[data-m27-dt-readout="${slotId}"]`);
    if (readoutEl) {
      readoutEl.textContent = readoutEl.dataset.idleHint || t('m27_dtIdleHint');
      readoutEl.classList.remove('is-hover', 'is-dragging');
    }
  }

  function refreshDualTrackDuringDrag(session: DualTrackDragSession): void {
    const draft = secondaryDrafts.find((s) => s.slotId === session.slotId);
    const primaryLoaded = primaryLoadedNow();
    const subLoaded = draft ? (loadedPackCache.get(draft.motherId) ?? null) : null;
    if (!draft || !primaryLoaded || !subLoaded) return;
    const primaryOrigin = primaryOriginNow();
    const subOrigin = parseOriginLabel(subLoaded.pack.calendar?.origin_label);
    const dt = computeDualTrackForDraft(draft, primaryLoaded, subLoaded, primaryOrigin, subOrigin, {
      minTick: session.frozenMinTick,
      maxTick: session.frozenMaxTick,
    });
    dualTrackSnapshots.set(draft.slotId, { dt, primaryOrigin, subOrigin });

    // Update SVG inner bars & overlap live WITHOUT destroying the SVG element holding pointer capture!
    session.svg.innerHTML = renderDualTrackSvgInner(draft, dt);

    const summaryWrap = forgeRootEl.querySelector<HTMLElement>(`[data-m27-dt-summary-wrap="${draft.slotId}"]`);
    if (summaryWrap) summaryWrap.innerHTML = renderDualTrackSummaryHtml(dt);

    const rateTag = forgeRootEl.querySelector<HTMLElement>(`[data-m27-dt-rate-tag="${draft.slotId}"]`);
    if (rateTag) {
      rateTag.hidden = dt.effectiveTimeRate === 1;
      rateTag.textContent = formatTimeRateBadge(dt.effectiveTimeRate);
    }

    const alignChipEl = forgeRootEl.querySelector<HTMLElement>(`[data-slot-align-chip="${draft.slotId}"]`);
    if (alignChipEl) alignChipEl.textContent = alignSummary(draft);

    updateRateChipInPlace(draft);
    updateAlignReadoutInPlace(draft);

    const readoutEl = forgeRootEl.querySelector<HTMLElement>(`[data-m27-dt-readout="${draft.slotId}"]`);
    if (readoutEl) {
      const offsetStr = formatOffsetPlain(dt.offsetMinutes);
      readoutEl.textContent = session.kind === 'rate'
        ? tr(
            `正在拖动调节流速：${formatTimeRateBadge(dt.effectiveTimeRate)}（松手确认）`,
            `Adjusting time rate: ${formatTimeRateBadge(dt.effectiveTimeRate)} (release to apply)`,
          )
        : tr(
            `正在拖动对齐：${offsetStr} · 主 ${dt.overlapPrimaryEvents} 条 / 副 ${dt.overlapSecondaryEvents} 条交汇`,
            `Dragging alignment: ${offsetStr} · ${dt.overlapPrimaryEvents} main / ${dt.overlapSecondaryEvents} secondary overlap`,
          );
      readoutEl.classList.add('is-dragging');
    }
  }

  function applyDragFrame(session: DualTrackDragSession): void {
    const draft = secondaryDrafts.find((s) => s.slotId === session.slotId);
    const primaryLoaded = primaryLoadedNow();
    const subLoaded = draft ? (loadedPackCache.get(draft.motherId) ?? null) : null;
    if (!draft || !primaryLoaded || !subLoaded) return;
    const primaryOrigin = primaryOriginNow();
    const subOrigin = parseOriginLabel(subLoaded.pack.calendar?.origin_label);
    const dx = session.lastClientX - session.startClientX;
    if (!session.moved && Math.abs(dx) < 2) return;
    session.moved = true;

    const frozenSpan = Math.max(MINUTES_PER_DAY, session.frozenMaxTick - session.frozenMinTick);

    if (session.kind === 'shift') {
      const deltaTicksRaw = (dx / Math.max(1, session.rectWidth)) * frozenSpan;
      const snapStep =
        frozenSpan >= 14 * MINUTES_PER_DAY
          ? MINUTES_PER_DAY
          : frozenSpan >= 2 * MINUTES_PER_DAY
            ? 60
            : 15;
      const deltaTicks = Math.round(deltaTicksRaw / snapStep) * snapStep;

      if (session.startAlignMode === 'day_offset') {
        const nextOffset = session.startOffsetMin + Math.round(deltaTicks * session.startRate);
        draft.dayOffset = Math.round(nextOffset / MINUTES_PER_DAY);
        const dayInput = forgeRootEl.querySelector<HTMLInputElement>(
          `input[data-slot="${draft.slotId}"][data-sub-field="dayOffset"]`,
        );
        if (dayInput) dayInput.value = String(draft.dayOffset);
      } else {
        if (draft.alignMode !== 'anchor_tick') {
          draft.alignMode = 'anchor_tick';
          session.promotedFromSameOrigin = true;
          const choiceBtns = forgeRootEl.querySelectorAll<HTMLButtonElement>(
            `[data-slot="${draft.slotId}"][data-sub-choice="alignMode"]`,
          );
          for (const b of choiceBtns) {
            const on = b.dataset.val === 'anchor_tick';
            b.classList.toggle('is-selected', on);
            b.setAttribute('aria-pressed', String(on));
          }
          const warnEl = forgeRootEl.querySelector<HTMLElement>(`[data-m27-era-warn="${draft.slotId}"]`);
          if (warnEl) warnEl.hidden = true;
        }
        const nextSubTick = session.startAnchorSubTick - Math.round(deltaTicks * session.startRate);
        draft.anchorMainInput = formatTickClean(session.startAnchorMainTick, primaryOrigin);
        draft.anchorSubInput = formatTickClean(nextSubTick, subOrigin);
        draft.anchorMainTouched = true;
        draft.anchorSubTouched = true;
        draft.selectedEraClusterId = '';
        const ancMainEl = forgeRootEl.querySelector<HTMLInputElement>(
          `input[data-slot="${draft.slotId}"][data-sub-field="anchorMainInput"]`,
        );
        if (ancMainEl) ancMainEl.value = draft.anchorMainInput;
        const ancSubEl = forgeRootEl.querySelector<HTMLInputElement>(
          `input[data-slot="${draft.slotId}"][data-sub-field="anchorSubInput"]`,
        );
        if (ancSubEl) ancSubEl.value = draft.anchorSubInput;
        const clusterSel = forgeRootEl.querySelector<HTMLSelectElement>(
          `select[data-m26-act="pick-era-cluster"][data-slot="${draft.slotId}"]`,
        );
        if (clusterSel) clusterSel.value = '';
      }
      refreshDualTrackDuringDrag(session);
      return;
    }

    // kind === 'rate' (strictly bridge_portal / high_tier_leak only!)
    if (draft.linkKind === 'full_merge') return;
    const uNow = (session.lastClientX - session.rectLeft) / Math.max(1, session.rectWidth);
    const targetRightTick = session.frozenMinTick + uNow * frozenSpan;
    const desiredSpan = targetRightTick - session.startPivot;
    const safeOrigSpan = Math.max(MINUTES_PER_DAY, session.origSubRightSpan);
    const minDesired = Math.max(60, safeOrigSpan / 10);
    const clampedDesired = Math.max(minDesired, desiredSpan);
    const rawRate = safeOrigSpan / clampedDesired;
    const steppedRate = Math.round(Math.max(0.1, Math.min(10, rawRate)) * 10) / 10;
    const effRate = computeEffectiveTimeRate(draft.linkKind, steppedRate);
    draft.timeRate = effRate;
    const rateInput = forgeRootEl.querySelector<HTMLInputElement>(
      `input[data-slot="${draft.slotId}"][data-sub-field="timeRate"]`,
    );
    if (rateInput) rateInput.value = String(effRate);
    refreshDualTrackDuringDrag(session);
  }

  function finishDualTrackDrag(session: DualTrackDragSession): void {
    if (session.rafId !== null) {
      cancelAnimationFrame(session.rafId);
      session.rafId = null;
    }
    // Flush final pointer coordinate synchronously so fast flicks & E2E drags never lose the final delta.
    applyDragFrame(session);
    session.svg.classList.remove('is-dragging-shift', 'is-dragging-rate');
    try {
      session.svg.releasePointerCapture?.(session.pointerId);
    } catch {
      // ignore synthetic events without active pointer capture
    }
    activeDtDrag = null;

    const draft = secondaryDrafts.find((s) => s.slotId === session.slotId);
    if (!draft) return;
    if (!session.moved) {
      clearDualTrackHover(draft.slotId, session.svg);
      return;
    }
    if (session.promotedFromSameOrigin) {
      renderForgeMain();
    } else {
      updateDualTrackInPlace(draft);
    }
    schedulePreview(220);
  }

  // Delegated Dual-Track Editor Interactions: View Toggle, Zoom Buttons, Wheel Zoom, Hover & Drag
  forgeRootEl.addEventListener('click', (ev) => {
    const target = ev.target as HTMLElement | null;
    if (!target) return;

    const viewBtn = target.closest<HTMLButtonElement>('[data-m27-dt-view]');
    if (viewBtn) {
      const slotId = viewBtn.dataset.slot;
      const mode = viewBtn.dataset.m27DtView as DualTrackViewMode;
      const draft = secondaryDrafts.find((s) => s.slotId === slotId);
      if (draft && (mode === 'focus_mainline' || mode === 'full_span')) {
        draft.dtViewMode = mode;
        draft.dtViewMinTick = null;
        draft.dtViewMaxTick = null;
        updateDualTrackInPlace(draft);
      }
      return;
    }

    const zoomBtn = target.closest<HTMLButtonElement>('[data-m27-dt-zoom]');
    if (zoomBtn) {
      const slotId = zoomBtn.dataset.slot;
      const act = zoomBtn.dataset.m27DtZoom;
      const draft = secondaryDrafts.find((s) => s.slotId === slotId);
      if (!draft) return;
      if (act === 'reset') {
        draft.dtViewMinTick = null;
        draft.dtViewMaxTick = null;
        updateDualTrackInPlace(draft);
      } else if (act === 'in') {
        applyDualTrackZoom(draft, 0.65, 0.5);
      } else if (act === 'out') {
        applyDualTrackZoom(draft, 1.5, 0.5);
      }
    }
  });

  forgeRootEl.addEventListener('wheel', (ev) => {
    const target = ev.target as Element | null;
    const svg = target?.closest?.('[data-m27-dt-svg]') as SVGSVGElement | null;
    if (!svg) return;
    const slotId = svg.dataset.m27DtSvg;
    const draft = slotId ? secondaryDrafts.find((s) => s.slotId === slotId) : undefined;
    if (!draft) return;
    ev.preventDefault();
    const rect = svg.getBoundingClientRect();
    const anchorU = rect.width > 0 ? Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width)) : 0.5;
    applyDualTrackZoom(draft, ev.deltaY < 0 ? 0.78 : 1.28, anchorU);
  }, { passive: false });

  forgeRootEl.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    const target = ev.target as Element | null;
    const dragEl = target?.closest?.('[data-dt-drag]') as SVGElement | null;
    if (!dragEl) return;
    const kind = dragEl.getAttribute('data-dt-drag');
    const slotId = dragEl.getAttribute('data-slot') || '';
    if ((kind !== 'shift' && kind !== 'rate') || !slotId) return;
    const draft = secondaryDrafts.find((s) => s.slotId === slotId);
    const svg = dragEl.closest('[data-m27-dt-svg]') as SVGSVGElement | null;
    const snap = dualTrackSnapshots.get(slotId);
    if (!draft || !svg || !snap) return;
    if (kind === 'rate' && draft.linkKind === 'full_merge') return;

    ev.preventDefault();
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;

    const dt = snap.dt;
    let startAnchorMainTick: number;
    let startAnchorSubTick: number;
    if (draft.alignMode === 'anchor_tick') {
      const parsedMain = parseFlexibleTickInput(draft.anchorMainInput, snap.primaryOrigin);
      const parsedSub = parseFlexibleTickInput(draft.anchorSubInput, snap.subOrigin);
      startAnchorMainTick = parsedMain ?? dt.anchorPivot;
      startAnchorSubTick = parsedSub ?? (startAnchorMainTick - dt.offsetMinutes);
    } else {
      const pSpan = primarySpanNow();
      startAnchorMainTick = forgeMode === 'midgame'
        ? curInfo.nowTick
        : (pSpan?.denseStart ?? pSpan?.coverageStart ?? primaryBaseTickNow());
      startAnchorSubTick = startAnchorMainTick - dt.offsetMinutes;
    }

    let origSubRightSpan = 0;
    if (kind === 'rate') {
      const origEnd = dt.secondaryOrigDenseSpan?.[1] ?? null;
      if (origEnd !== null) {
        origSubRightSpan = origEnd + dt.offsetMinutes - dt.anchorPivot;
      }
      if (origSubRightSpan <= MINUTES_PER_DAY) {
        // Fallback: use aligned span right of pivot scaled by current rate, or total dense duration
        const alignedRight = dt.secondaryDenseAlignedSpan?.[1] ?? dt.secondaryAlignedSpan?.[1] ?? (dt.anchorPivot + 365 * MINUTES_PER_DAY);
        origSubRightSpan = Math.max(
          MINUTES_PER_DAY * 30,
          Math.round((alignedRight - dt.anchorPivot) * dt.effectiveTimeRate),
        );
      }
    }

    const session: DualTrackDragSession = {
      kind,
      slotId,
      pointerId: ev.pointerId,
      svg,
      rectLeft: rect.left,
      rectWidth: rect.width,
      startClientX: ev.clientX,
      lastClientX: ev.clientX,
      moved: false,
      frozenMinTick: dt.minTick,
      frozenMaxTick: dt.maxTick,
      startOffsetMin: dt.offsetMinutes,
      startRate: dt.effectiveTimeRate,
      startPivot: dt.anchorPivot,
      startAlignMode: draft.alignMode,
      promotedFromSameOrigin: false,
      startAnchorMainTick,
      startAnchorSubTick,
      origSubRightSpan,
      rafId: null,
    };
    activeDtDrag = session;
    svg.classList.add(kind === 'rate' ? 'is-dragging-rate' : 'is-dragging-shift');
    try {
      svg.setPointerCapture?.(ev.pointerId);
    } catch {
      // ignore synthetic events
    }
  });

  forgeRootEl.addEventListener('pointermove', (ev) => {
    if (activeDtDrag) {
      activeDtDrag.lastClientX = ev.clientX;
      if (activeDtDrag.rafId === null) {
        const s = activeDtDrag;
        s.rafId = requestAnimationFrame(() => {
          s.rafId = null;
          if (activeDtDrag === s) applyDragFrame(s);
        });
      }
      return;
    }
    const target = ev.target as Element | null;
    const svg = target?.closest?.('[data-m27-dt-svg]') as SVGSVGElement | null;
    if (!svg) return;
    const slotId = svg.dataset.m27DtSvg;
    if (slotId) updateDualTrackHoverAt(slotId, svg, ev.clientX);
  });

  forgeRootEl.addEventListener('pointerleave', (ev) => {
    if (activeDtDrag) return;
    const target = ev.target as Element | null;
    const svg = target?.closest?.('[data-m27-dt-svg]') as SVGSVGElement | null;
    if (!svg) return;
    const slotId = svg.dataset.m27DtSvg;
    if (slotId) clearDualTrackHover(slotId, svg);
  }, true);

  onWindowDtMove = (ev: PointerEvent) => {
    if (!activeDtDrag) return;
    activeDtDrag.lastClientX = ev.clientX;
    if (activeDtDrag.rafId === null) {
      const s = activeDtDrag;
      s.rafId = requestAnimationFrame(() => {
        s.rafId = null;
        if (activeDtDrag === s) applyDragFrame(s);
      });
    }
  };
  onWindowDtEnd = (ev: PointerEvent) => {
    if (!activeDtDrag) return;
    activeDtDrag.lastClientX = ev.clientX;
    finishDualTrackDrag(activeDtDrag);
  };
  cancelActiveDtDrag = () => {
    if (activeDtDrag?.rafId !== null && activeDtDrag?.rafId !== undefined) {
      cancelAnimationFrame(activeDtDrag.rafId);
    }
    activeDtDrag = null;
  };
  window.addEventListener('pointermove', onWindowDtMove);
  window.addEventListener('pointerup', onWindowDtEnd);
  window.addEventListener('pointercancel', onWindowDtEnd);

  // Mount & promote to Top Layer
  document.body.appendChild(backdrop);
  promoteTopLayer(backdrop, { reappendFallback: true });

  renderTabs();
  renderLibraryToolbarState();
  renderLibraryCards();
  renderForgeMain();
  renderPreviewCard();
  renderExecCard();
  void (async () => {
    // Hydrate current campaign pack from ST library if packCache isn't warm yet
    if (!curInfo.packJson && curInfo.camp?.packHash) {
      try {
        const entry = listLibrary().find(
          (e) => e.hash === curInfo.camp!.packHash || (curInfo.camp!.packRef?.file && e.file === curInfo.camp!.packRef.file),
        );
        if (entry) {
          const text = await loadFromLibrary(entry);
          if (backdrop.isConnected) {
            fallbackCurrentPackJson = text;
            const prevEnabled = curInfo.enabled;
            curInfo = readCurrentCampaignInfo();
            if (!prevEnabled && curInfo.enabled) {
              forgeMode = 'midgame';
            }
          }
        }
      } catch {
        // ignore fallback load failure
      }
    }
    if (backdrop.isConnected) {
      await refreshMotherLibrary();
    }
  })();

  return backdrop;
}
