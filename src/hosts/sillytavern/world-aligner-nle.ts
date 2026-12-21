// Fullscreen Premiere-style Multi-World NLE Aligner Workbench (WorldLoom M28.5).
// Top Layer <dialog>, dark/light semantic theme adaptive, 0-cost pure local math,
// zero hardcoded work/character names, supports 1..7 secondary worlds.
import {
  DEFAULT_OMEGA_COMPRESSED_MINUTES,
  analyzeWorldEraStructure,
  computeEffectiveTimeRate,
  demoteTopLayer,
  getLang,
  isSyntheticConvergenceId,
  mainToStage,
  parseOriginLabel,
  promoteTopLayer,
  realToVirtTick,
  sanitizeTimeSegments,
  stageToMain,
  stageToSub,
  subToStage,
  summarizeWorldTimeSpan,
  type ConvergenceConfig,
  type ConvergenceTimeSegment,
  type ConvergenceTopology,
  type LoadedPack,
  type WorldEraAnalysis,
  type WorldEraCluster,
  type WorldSparseOutlier,
} from '../../core/index';

const MINUTES_PER_DAY = 1440;
const YEAR_MIN = 365 * MINUTES_PER_DAY;
const MIN_GAP_FOLD_MIN = 120 * MINUTES_PER_DAY;
const RULER_H = 30;
const MIN_VIEW_SPAN = 7 * MINUTES_PER_DAY;
const MAX_UNDO = 30;
const MON_HALF_WINDOW = 60;
const MON_SCROLL_CHUNK = 60;
const MON_SEARCH_CHUNK = 80;
const MON_SCROLL_THRESHOLD = 120;
const MON_MIN_HEIGHT = 88;
const MON_MAX_VH = 0.65;
const MON_LAYOUT_STORAGE_KEY = 'worldloom.nle.monitorLayout.v1';
const PRESET_RATES = [0.25, 0.5, 1, 2, 3, 5] as const;
const LOCAL_RATES = [0.25, 0.5, 2, 3, 5] as const;
const MODAL_ID = 'ce-nle-aligner';

interface OriginDate {
  y: number;
  m: number;
  d: number;
}

interface NleEventItem {
  id: string;
  title: string;
  tick: number;
  classification: 'HARD' | 'SOFT' | 'FREE';
  summary: string;
  dateStr: string;
  searchHay: string;
}

interface TimelineLaneLayout {
  rulerH: number;
  laneGap: number;
  bottomBand: number;
  mainTop: number;
  mainH: number;
  subTop: number;
  subH: number;
  mainOutlierBandY: number;
  subOutlierBandY: number;
}

interface MonitorListState {
  track: 'main' | 'sub';
  winStart: number;
  winEnd: number;
  initialized: boolean;
  query: string;
  searchMatches: number[];
  searchLoaded: number;
  lastSlotId: string;
  userScrolledAway: boolean;
  loadingMore: boolean;
  debounceTimer: ReturnType<typeof setTimeout> | null;
}

function computeLaneLayout(canvasH: number): TimelineLaneLayout {
  const H = Math.max(184, Math.floor(canvasH));
  const rulerH = RULER_H;
  const topPad = 2;
  const laneGap = 16;
  const bottomBand = 18;
  const avail = Math.max(118, H - rulerH - topPad - laneGap - bottomBand);
  const mainH = Math.floor(avail / 2);
  const subH = Math.max(59, avail - mainH);
  const mainTop = rulerH + topPad;
  const subTop = mainTop + mainH + laneGap;
  return {
    rulerH,
    laneGap,
    bottomBand,
    mainTop,
    mainH,
    subTop,
    subH,
    mainOutlierBandY: mainTop + mainH + 1,
    subOutlierBandY: subTop + subH + 1,
  };
}

function loadMonitorLayoutPref(): { heightPx: number | null; collapsed: boolean } {
  try {
    if (typeof localStorage === 'undefined') return { heightPx: null, collapsed: false };
    const raw = localStorage.getItem(MON_LAYOUT_STORAGE_KEY);
    if (!raw) return { heightPx: null, collapsed: false };
    const parsed = JSON.parse(raw) as { heightPx?: unknown; collapsed?: unknown };
    const heightPx = typeof parsed.heightPx === 'number' && Number.isFinite(parsed.heightPx) && parsed.heightPx >= MON_MIN_HEIGHT
      ? Math.round(parsed.heightPx)
      : null;
    return { heightPx, collapsed: parsed.collapsed === true };
  } catch {
    return { heightPx: null, collapsed: false };
  }
}

function saveMonitorLayoutPref(heightPx: number | null, collapsed: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(MON_LAYOUT_STORAGE_KEY, JSON.stringify({ heightPx, collapsed }));
  } catch {
    // ignore storage quota / private mode
  }
}

export interface NleSecondaryInput {
  slotId: string;
  label: string;
  colorHex: string;
  loaded: LoadedPack;
  linkKind: ConvergenceTopology;
  timeRate: number;
  anchorMainTick: number;
  anchorSubTick: number;
  segments: ConvergenceTimeSegment[];
}

export interface NleSecondaryOutput {
  slotId: string;
  linkKind: ConvergenceTopology;
  timeRate: number;
  anchorMainTick: number;
  anchorSubTick: number;
  segments: ConvergenceTimeSegment[];
}

export interface NleAlignerApplyResult {
  mainSegments: ConvergenceTimeSegment[];
  clockTick: number;
  secondaries: NleSecondaryOutput[];
}

export interface OpenWorldAlignerNleOptions {
  primaryLoaded: LoadedPack;
  primaryLabel: string;
  primaryWorldKey?: string;
  existingConvergence?: ConvergenceConfig | null;
  clockTick: number;
  mainSegments: ConvergenceTimeSegment[];
  secondaries: NleSecondaryInput[];
  initialSlotId?: string;
  onApply: (result: NleAlignerApplyResult) => void;
  onClose?: () => void;
}

interface NleSubState {
  slotId: string;
  label: string;
  colorHex: string;
  loaded: LoadedPack;
  origin: OriginDate | null;
  events: NleEventItem[];
  analysis: WorldEraAnalysis;
  denseStart: number;
  denseEnd: number;
  linkKind: ConvergenceTopology;
  timeRate: number;
  anchorStage: number;
  anchorSubVirt: number;
  segments: ConvergenceTimeSegment[];
  initLinkKind: ConvergenceTopology;
  initTimeRate: number;
  initAnchorStage: number;
  initAnchorSubVirt: number;
  initSegments: ConvergenceTimeSegment[];
}

interface CutDraft {
  track: 'main' | 'sub';
  startOrig: number | null;
  endOrig: number | null;
  stage: 'idle' | 'has_in' | 'ready';
}

interface UndoSnapshot {
  activeSlotId: string;
  mainSegments: ConvergenceTimeSegment[];
  subs: Array<{
    slotId: string;
    linkKind: ConvergenceTopology;
    timeRate: number;
    anchorStage: number;
    anchorSubVirt: number;
    segments: ConvergenceTimeSegment[];
  }>;
}

interface CanvasHitBox {
  kind: 'fold_gap' | 'remove_seg' | 'clip' | 'outlier_pill' | 'rate_handle' | 'cut_handle_in' | 'cut_handle_out';
  track: 'main' | 'sub';
  x: number;
  y: number;
  w: number;
  h: number;
  startOrig?: number;
  endOrig?: number;
  segId?: string;
  cluster?: WorldEraCluster;
  label?: string;
}

let activeNleClose: (() => void) | null = null;

export function closeWorldAlignerNle(): void {
  activeNleClose?.();
}

function isEn(): boolean {
  return getLang() === 'en';
}

function tr(zh: string, en: string): string {
  return isEn() ? en : zh;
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

function isLightTheme(): boolean {
  if (typeof document === 'undefined') return false;
  const r = document.documentElement;
  return r.dataset.ceTheme === 'light' || r.dataset.theme === 'light';
}

function pad2(n: number): string {
  return String(Math.abs(Math.trunc(n))).padStart(2, '0');
}

function pad4(n: number): string {
  return n < 0 ? `-${String(-n).padStart(4, '0')}` : String(n).padStart(4, '0');
}

function tickToParts(tick: number, origin: OriginDate): { y: number; m: number; d: number; hh: number; mm: number; day: number } {
  const day = Math.floor(tick / MINUTES_PER_DAY);
  const rem = tick - day * MINUTES_PER_DAY;
  const hh = Math.floor(rem / 60);
  const mm = Math.floor(rem % 60);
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

function fmtDate(tick: number, origin: OriginDate | null, compact = false): string {
  if (!Number.isFinite(tick)) return '—';
  if (!origin) {
    const d = Math.floor(tick / MINUTES_PER_DAY);
    return isEn() ? `Day ${d}` : `第 ${d} 天`;
  }
  const p = tickToParts(tick, origin);
  if (p.y >= 1 && p.y <= 99 && compact) {
    return isEn() ? `Y${pad4(p.y)}` : `${pad4(p.y)}年`;
  }
  if (compact) return `${pad4(p.y)}-${pad2(p.m)}`;
  return `${pad4(p.y)}-${pad2(p.m)}-${pad2(p.d)}`;
}

function fmtDateTime(tick: number, origin: OriginDate | null): string {
  if (!Number.isFinite(tick)) return '—';
  if (!origin) {
    const d = Math.floor(tick / MINUTES_PER_DAY);
    const rem = Math.max(0, Math.round(tick - d * MINUTES_PER_DAY));
    const hh = Math.floor(rem / 60);
    const mm = rem % 60;
    return isEn() ? `Day ${d} ${pad2(hh)}:${pad2(mm)}` : `第 ${d} 天 ${pad2(hh)}:${pad2(mm)}`;
  }
  const p = tickToParts(tick, origin);
  return `${pad4(p.y)}-${pad2(p.m)}-${pad2(p.d)} ${pad2(p.hh)}:${pad2(p.mm)}`;
}

function fmtDur(minutes: number): string {
  const days = Math.max(1, Math.round(Math.abs(minutes) / MINUTES_PER_DAY));
  if (days >= 730) {
    const yrs = Math.round((days / 365.25) * 10) / 10;
    return isEn() ? `${yrs} yr` : `${yrs} 年`;
  }
  if (days >= 60) {
    const mos = Math.round((days / 30.4) * 10) / 10;
    return isEn() ? `${mos} mo` : `${mos} 个月`;
  }
  return isEn() ? `${days} d` : `${days} 天`;
}

function fmtRate(rate: number): string {
  const clean = Math.round(rate * 100) / 100;
  return `${clean}×`;
}

function trunc(text: string, maxChars: number): string {
  const chars = Array.from(String(text || '').trim());
  if (chars.length <= maxChars) return chars.join('');
  return `${chars.slice(0, Math.max(1, maxChars - 1)).join('')}…`;
}

function collectEvents(
  loaded: LoadedPack,
  origin: OriginDate | null,
  opts?: { worldKey?: string; convergence?: ConvergenceConfig | null },
): NleEventItem[] {
  const filterKey = opts?.worldKey && opts?.convergence ? opts.worldKey : null;
  const out: NleEventItem[] = [];
  for (const te of loaded.timeIndex) {
    if (!Number.isFinite(te.lo)) continue;
    if (isSyntheticConvergenceId(te.id)) continue;
    const ev = loaded.events.get(te.id);
    if (!ev) continue;
    if (filterKey && opts?.convergence) {
      const hasPrefix = ev.id.startsWith('w_');
      if (filterKey === 'main' && hasPrefix) continue;
      if (filterKey !== 'main' && !ev.id.startsWith(`w_${filterKey}__`)) continue;
    }
    const rawSum = typeof ev.summary === 'string' ? ev.summary : '';
    const title = (ev.title || ev.id).trim();
    const summary = rawSum.slice(0, 160);
    const dateStr = fmtDate(te.lo, origin);
    out.push({
      id: ev.id,
      title,
      tick: te.lo,
      classification: ev.classification,
      summary,
      dateStr,
      searchHay: `${title}\u0000${summary}\u0000${dateStr}\u0000${ev.classification}`.toLowerCase(),
    });
  }
  out.sort((a, b) => a.tick - b.tick || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return out;
}

function findNearestIndex(events: readonly NleEventItem[], targetTick: number): number {
  if (!events.length) return -1;
  let lo = 0;
  let hi = events.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (events[mid].tick < targetTick) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(events[lo - 1].tick - targetTick) < Math.abs(events[lo].tick - targetTick)) {
    return lo - 1;
  }
  return lo;
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/**
 * Open the fullscreen Premiere-style Multi-World NLE Aligner Workbench inside a Top Layer `<dialog>`.
 */
export function openWorldAlignerNle(opts: OpenWorldAlignerNleOptions): HTMLDialogElement {
  closeWorldAlignerNle();

  if (!opts.secondaries.length) {
    throw new Error('openWorldAlignerNle requires at least one secondary world');
  }

  const priorFocus = (typeof document !== 'undefined' ? document.activeElement : null) as { focus?: () => void } | null;
  const clockTick = Math.round(opts.clockTick);
  const primaryOrigin = parseOriginLabel(opts.primaryLoaded.pack.calendar?.origin_label);
  const primaryEvents = collectEvents(opts.primaryLoaded, primaryOrigin, {
    worldKey: opts.primaryWorldKey,
    convergence: opts.existingConvergence,
  });
  const primaryAnalysis = analyzeWorldEraStructure(opts.primaryLoaded, {
    maxClusters: 10,
    ...(opts.primaryWorldKey && opts.existingConvergence
      ? { worldKey: opts.primaryWorldKey, convergence: opts.existingConvergence }
      : {}),
  });
  const primarySpan = summarizeWorldTimeSpan(opts.primaryLoaded, {
    ...(opts.primaryWorldKey && opts.existingConvergence
      ? { worldKey: opts.primaryWorldKey, convergence: opts.existingConvergence }
      : {}),
  });
  const mainDenseStart = primaryAnalysis.clusters.length
    ? primaryAnalysis.clusters[0].startTick
    : (primarySpan.denseStart ?? primarySpan.coverageStart);
  const mainDenseEnd = primaryAnalysis.clusters.length
    ? primaryAnalysis.clusters[primaryAnalysis.clusters.length - 1].endTick
    : (primarySpan.denseEnd ?? primarySpan.coverageEnd);

  let mainSegments: ConvergenceTimeSegment[] = sanitizeTimeSegments(opts.mainSegments);
  const initMainSegments: ConvergenceTimeSegment[] = mainSegments.map((s) => ({ ...s }));

  const subStates: NleSubState[] = opts.secondaries.map((sec) => {
    const subOrigin = parseOriginLabel(sec.loaded.pack.calendar?.origin_label);
    const events = collectEvents(sec.loaded, subOrigin);
    const analysis = analyzeWorldEraStructure(sec.loaded, { maxClusters: 10 });
    const span = summarizeWorldTimeSpan(sec.loaded);
    const effRate = computeEffectiveTimeRate(sec.linkKind, sec.timeRate);
    const cleanSegs = sec.linkKind === 'full_merge' ? [] : sanitizeTimeSegments(sec.segments);
    const anchorStage = mainToStage(sec.anchorMainTick, mainSegments, clockTick);
    const anchorSubVirt = realToVirtTick(sec.anchorSubTick, cleanSegs, effRate);
    const subDenseStart = analysis.clusters.length
      ? analysis.clusters[0].startTick
      : (span.denseStart ?? span.coverageStart);
    const subDenseEnd = analysis.clusters.length
      ? analysis.clusters[analysis.clusters.length - 1].endTick
      : (span.denseEnd ?? span.coverageEnd);
    return {
      slotId: sec.slotId,
      label: sec.label,
      colorHex: sec.colorHex,
      loaded: sec.loaded,
      origin: subOrigin,
      events,
      analysis,
      denseStart: subDenseStart,
      denseEnd: subDenseEnd,
      linkKind: sec.linkKind,
      timeRate: effRate,
      anchorStage,
      anchorSubVirt,
      segments: cleanSegs,
      initLinkKind: sec.linkKind,
      initTimeRate: effRate,
      initAnchorStage: anchorStage,
      initAnchorSubVirt: anchorSubVirt,
      initSegments: cleanSegs.map((s) => ({ ...s })),
    };
  });

  let activeSlotId =
    (opts.initialSlotId && subStates.some((s) => s.slotId === opts.initialSlotId) ? opts.initialSlotId : subStates[0].slotId);
  const activeSub = (): NleSubState => subStates.find((s) => s.slotId === activeSlotId) ?? subStates[0];

  // Viewport bounds in shared stage ticks (STRICTLY LOCKED during drag/rate/omega/cut operations!)
  let viewMin = clockTick - 180 * MINUTES_PER_DAY;
  let viewMax = clockTick + 180 * MINUTES_PER_DAY;
  let playheadStage = clockTick;
  let magnetOn = true;
  let altDown = false;
  let cutMode = false;
  let cutDraft: CutDraft = { track: 'sub', startOrig: null, endOrig: null, stage: 'idle' };
  let segSeq = 1;
  let statusText = '';
  const undoStack: UndoSnapshot[] = [];

  // Canvas hit boxes & dynamic lane layout rebuilt on every timeline draw
  let laneLayout: TimelineLaneLayout = computeLaneLayout(198);
  let lastOutlierPillOverlap = false;
  let hitBoxes: CanvasHitBox[] = [];
  let hoverHit: CanvasHitBox | null = null;
  let activeDrag:
    | { kind: 'playhead'; pointerId: number }
    | { kind: 'sub_shift'; pointerId: number; startX: number; startAnchorStage: number; moved: boolean; snapped: boolean }
    | { kind: 'global_rate'; pointerId: number; startX: number; startRate: number; pivotSubReal: number; rightOrig: number; moved: boolean }
    | { kind: 'cut_box'; pointerId: number; track: 'main' | 'sub'; startOrig: number; moved: boolean }
    | { kind: 'cut_handle'; pointerId: number; track: 'main' | 'sub'; edge: 'in' | 'out' }
    | { kind: 'hscroll'; pointerId: number; startX: number; startMin: number; span: number; trackW: number }
    | { kind: 'splitter'; pointerId: number; startY: number; startHeight: number; wasCollapsed: boolean; moved: boolean }
    | null = null;

  // Persisted vertical splitter height & collapse state
  const initLayoutPref = loadMonitorLayoutPref();
  let customMonitorHeightPx: number | null = initLayoutPref.heightPx;
  let monitorsCollapsed = initLayoutPref.collapsed;

  // Independent bidirectional scroll & instant search states for Main / Secondary monitors
  const mainMonState: MonitorListState = {
    track: 'main',
    winStart: 0,
    winEnd: -1,
    initialized: false,
    query: '',
    searchMatches: [],
    searchLoaded: 0,
    lastSlotId: 'main',
    userScrolledAway: false,
    loadingMore: false,
    debounceTimer: null,
  };
  const subMonState: MonitorListState = {
    track: 'sub',
    winStart: 0,
    winEnd: -1,
    initialized: false,
    query: '',
    searchMatches: [],
    searchLoaded: 0,
    lastSlotId: activeSlotId,
    userScrolledAway: false,
    loadingMore: false,
    debounceTimer: null,
  };

  function getLiveLaneLayout(): TimelineLaneLayout {
    const rect = tlCanvas.getBoundingClientRect();
    if (rect.height >= 160) {
      laneLayout = computeLaneLayout(rect.height);
    }
    return laneLayout;
  }

  // --- Coordinate helpers ---
  function mToS(mainOrig: number): number {
    return mainToStage(mainOrig, mainSegments, clockTick);
  }
  function sToM(stageTick: number) {
    return stageToMain(stageTick, mainSegments, clockTick);
  }
  function subToS(subOrig: number, sub = activeSub()): number {
    const effRate = sub.linkKind === 'full_merge' ? 1 : sub.timeRate;
    const effSegs = sub.linkKind === 'full_merge' ? [] : sub.segments;
    return subToStage(subOrig, effSegs, effRate, sub.anchorStage, sub.anchorSubVirt);
  }
  function sToSub(stageTick: number, sub = activeSub()) {
    const effRate = sub.linkKind === 'full_merge' ? 1 : sub.timeRate;
    const effSegs = sub.linkKind === 'full_merge' ? [] : sub.segments;
    return stageToSub(stageTick, effSegs, effRate, sub.anchorStage, sub.anchorSubVirt);
  }

  /** Lock whatever secondary original tick currently aligns with `clockTick` across any rate or segment mutation! */
  function withClockPivotLocked(sub: NleSubState, mutate: () => void): void {
    const subRealAtClock = sToSub(clockTick, sub).realTick;
    mutate();
    const effRate = sub.linkKind === 'full_merge' ? 1 : sub.timeRate;
    const effSegs = sub.linkKind === 'full_merge' ? [] : sub.segments;
    sub.anchorStage = clockTick;
    sub.anchorSubVirt = realToVirtTick(subRealAtClock, effSegs, effRate);
  }

  function pushUndo(): void {
    undoStack.push({
      activeSlotId,
      mainSegments: mainSegments.map((s) => ({ ...s })),
      subs: subStates.map((s) => ({
        slotId: s.slotId,
        linkKind: s.linkKind,
        timeRate: s.timeRate,
        anchorStage: s.anchorStage,
        anchorSubVirt: s.anchorSubVirt,
        segments: s.segments.map((seg) => ({ ...seg })),
      })),
    });
    if (undoStack.length > MAX_UNDO) undoStack.shift();
  }

  function popUndo(): boolean {
    const snap = undoStack.pop();
    if (!snap) return false;
    activeSlotId = snap.activeSlotId;
    mainSegments = sanitizeTimeSegments(snap.mainSegments);
    for (const st of snap.subs) {
      const target = subStates.find((s) => s.slotId === st.slotId);
      if (!target) continue;
      target.linkKind = st.linkKind;
      target.timeRate = st.timeRate;
      target.anchorStage = st.anchorStage;
      target.anchorSubVirt = st.anchorSubVirt;
      target.segments = sanitizeTimeSegments(st.segments);
    }
    setStatus(tr('已撤销上一步操作。', 'Undid last action.'));
    refreshAll();
    return true;
  }

  function computeFullStageBounds(): { lo: number; hi: number } {
    const sub = activeSub();
    const pts: number[] = [clockTick];
    if (primaryEvents.length) {
      pts.push(mToS(primaryEvents[0].tick), mToS(primaryEvents[primaryEvents.length - 1].tick));
    } else {
      pts.push(mToS(mainDenseStart), mToS(mainDenseEnd));
    }
    if (sub.events.length) {
      pts.push(subToS(sub.events[0].tick, sub), subToS(sub.events[sub.events.length - 1].tick, sub));
    } else {
      pts.push(subToS(sub.denseStart, sub), subToS(sub.denseEnd, sub));
    }
    const lo = Math.min(...pts);
    const hi = Math.max(...pts);
    const span = Math.max(60 * MINUTES_PER_DAY, hi - lo);
    const pad = Math.round(span * 0.08);
    return { lo: lo - pad, hi: hi + pad };
  }

  function applyZoomPreset(preset: 'focus' | 'half' | 'month' | 'full'): void {
    const sub = activeSub();
    if (preset === 'half') {
      viewMin = playheadStage - 92 * MINUTES_PER_DAY;
      viewMax = playheadStage + 92 * MINUTES_PER_DAY;
      return;
    }
    if (preset === 'month') {
      viewMin = playheadStage - 16 * MINUTES_PER_DAY;
      viewMax = playheadStage + 16 * MINUTES_PER_DAY;
      return;
    }
    if (preset === 'full') {
      const full = computeFullStageBounds();
      viewMin = full.lo;
      viewMax = full.hi;
      return;
    }
    // 'focus': union of primary dense mainline (with clock) & aligned secondary dense mainline + ~15% breathing pad
    const pts: number[] = [clockTick, mToS(mainDenseStart), mToS(mainDenseEnd)];
    const subLoS = subToS(sub.denseStart, sub);
    const subHiS = subToS(sub.denseEnd, sub);
    const mainSpan = Math.max(90 * MINUTES_PER_DAY, Math.abs(mToS(mainDenseEnd) - mToS(mainDenseStart)));
    if (Math.abs(subLoS - clockTick) <= Math.max(15 * YEAR_MIN, mainSpan * 12)) {
      pts.push(subLoS, subHiS);
    }
    const lo = Math.min(...pts);
    const hi = Math.max(...pts);
    const span = Math.max(30 * MINUTES_PER_DAY, hi - lo);
    const pad = Math.max(10 * MINUTES_PER_DAY, Math.round(span * 0.16));
    viewMin = lo - pad;
    viewMax = hi + pad;
  }

  function zoomAroundStage(factor: number, anchorStage: number): void {
    const curSpan = Math.max(MIN_VIEW_SPAN, viewMax - viewMin);
    const full = computeFullStageBounds();
    const maxSpan = Math.max(full.hi - full.lo, 2500 * YEAR_MIN);
    const nextSpan = Math.max(MIN_VIEW_SPAN, Math.min(maxSpan, curSpan * factor));
    const frac = (anchorStage - viewMin) / curSpan;
    viewMin = anchorStage - frac * nextSpan;
    viewMax = viewMin + nextSpan;
  }

  function setStatus(msg: string): void {
    statusText = msg;
    const el = dialog.querySelector<HTMLElement>('[data-nle-status]');
    if (el) el.textContent = msg;
  }

  // Initialize starting viewport to 'focus'
  applyZoomPreset('focus');

  // --- DOM Shell ---
  const dialog = document.createElement('dialog');
  dialog.id = MODAL_ID;
  dialog.className = 'ce-nle-dialog';
  dialog.setAttribute('aria-label', tr('多世界时空对轨工作台', 'Multi-World Timeline Aligner'));

  dialog.innerHTML = `
    <div class="nle-shell">
      <header class="nle-topbar">
        <div class="nle-brand">
          <strong class="nle-title">✂ ${esc(tr('多世界时空对轨工作台', 'Multi-World PR Timeline Aligner'))}</strong>
          <div class="nle-sub-switcher" data-nle-sub-switcher${subStates.length <= 1 ? ' hidden' : ''}></div>
        </div>
        <div class="nle-mode-group" role="group" aria-label="${esc(tr('交汇方式', 'Link mode'))}">
          <button type="button" class="nle-pill" data-nle-mode="bridge_portal">${esc(tr('跨界通道', 'Bridge portal'))}</button>
          <button type="button" class="nle-pill" data-nle-mode="high_tier_leak">${esc(tr('高阶渗透', 'High-tier leak'))}</button>
          <button type="button" class="nle-pill" data-nle-mode="full_merge">${esc(tr('全面合流 (锁定 1×)', 'Full merge (1× lock)'))}</button>
        </div>
        <div class="nle-top-actions">
          <button type="button" class="nle-btn" data-nle-act="undo" disabled>↶ ${esc(tr('撤销', 'Undo'))}</button>
          <button type="button" class="nle-btn" data-nle-act="reset">${esc(tr('重置对齐', 'Reset'))}</button>
          <button type="button" class="nle-btn nle-btn-primary" data-nle-act="apply">${esc(tr('✓ 应用对齐并返回', '✓ Apply alignment & return'))}</button>
          <button type="button" class="nle-btn nle-btn-icon" data-nle-act="close" aria-label="${esc(tr('关闭', 'Close'))}" title="${esc(tr('关闭', 'Close'))}">✕</button>
        </div>
      </header>

      <section class="nle-monitors" data-nle-monitors>
        <div class="nle-monitor is-main" data-nle-monitor="main">
          <div class="nle-mon-head">
            <span class="nle-mon-badge is-main">${esc(tr('主世界', 'Main'))}</span>
            <b class="nle-mon-name" data-nle-main-name>${esc(opts.primaryLabel)}</b>
            <code class="nle-mon-time" data-nle-main-time>—</code>
          </div>
          <div class="nle-mon-tools" data-nle-mon-tools="main">
            <div class="nle-search-wrap">
              <input type="search" class="nle-search-input" data-nle-search="main" placeholder="${esc(tr('搜主世界事件 / 日期 / 分类…', 'Search main events / date / tier…'))}" aria-label="${esc(tr('搜索主世界事件', 'Search main world events'))}" autocomplete="off" spellcheck="false" />
              <button type="button" class="nle-search-clear" data-nle-search-clear="main" hidden aria-label="${esc(tr('清空搜索', 'Clear search'))}" title="${esc(tr('清空', 'Clear'))}">×</button>
            </div>
            <span class="nle-mon-count" data-nle-mon-count="main"></span>
            <button type="button" class="nle-mon-home" data-nle-mon-home="main" hidden>${esc(tr('回到红线', 'Back to playhead'))}</button>
          </div>
          <div class="nle-mon-banner" data-nle-main-banner hidden></div>
          <div class="nle-mon-list" data-nle-main-list></div>
        </div>
        <div class="nle-monitor is-sub" data-nle-monitor="sub">
          <div class="nle-mon-head">
            <span class="nle-mon-badge is-sub">${esc(tr('副世界', 'Secondary'))}</span>
            <b class="nle-mon-name" data-nle-sub-name>—</b>
            <span class="nle-mon-rate" data-nle-sub-rate>1×</span>
            <code class="nle-mon-time" data-nle-sub-time>—</code>
          </div>
          <div class="nle-mon-tools" data-nle-mon-tools="sub">
            <div class="nle-search-wrap">
              <input type="search" class="nle-search-input" data-nle-search="sub" placeholder="${esc(tr('搜副世界事件 / 日期 / 分类…', 'Search secondary events / date / tier…'))}" aria-label="${esc(tr('搜索副世界事件', 'Search secondary world events'))}" autocomplete="off" spellcheck="false" />
              <button type="button" class="nle-search-clear" data-nle-search-clear="sub" hidden aria-label="${esc(tr('清空搜索', 'Clear search'))}" title="${esc(tr('清空', 'Clear'))}">×</button>
            </div>
            <span class="nle-mon-count" data-nle-mon-count="sub"></span>
            <button type="button" class="nle-mon-home" data-nle-mon-home="sub" hidden>${esc(tr('回到红线', 'Back to playhead'))}</button>
          </div>
          <div class="nle-mon-banner" data-nle-sub-banner hidden></div>
          <div class="nle-mon-list" data-nle-sub-list></div>
        </div>
      </section>

      <div class="nle-splitter" data-nle-splitter role="separator" aria-orientation="horizontal" aria-label="${esc(tr('拖动调整事件框与时间轴高度（双击重置）', 'Drag to resize monitors and timeline (double-click to reset)'))}" tabindex="0">
        <span class="nle-splitter-grip" aria-hidden="true"></span>
        <button type="button" class="nle-splitter-toggle" data-nle-act="toggle-monitors" aria-pressed="false">▲ ${esc(tr('收起事件框 · 突出时间轴', 'Collapse monitors · Focus timeline'))}</button>
        <span class="nle-splitter-grip" aria-hidden="true"></span>
      </div>

      <section class="nle-toolbar">
        <div class="nle-tb-group">
          <span class="nle-tb-label">${esc(tr('缩放', 'Zoom'))}</span>
          <button type="button" class="nle-chip" data-nle-zoom="focus">${esc(tr('主线', 'Mainline'))}</button>
          <button type="button" class="nle-chip" data-nle-zoom="half">${esc(tr('半年', '6 mo'))}</button>
          <button type="button" class="nle-chip" data-nle-zoom="month">${esc(tr('单月', '1 mo'))}</button>
          <button type="button" class="nle-chip" data-nle-zoom="full">${esc(tr('全跨度', 'Full'))}</button>
          <button type="button" class="nle-chip" data-nle-zoom="out" aria-label="${esc(tr('缩小', 'Zoom out'))}">−</button>
          <button type="button" class="nle-chip" data-nle-zoom="in" aria-label="${esc(tr('放大', 'Zoom in'))}">+</button>
        </div>

        <div class="nle-tb-group nle-rate-group" data-nle-rate-group>
          <span class="nle-tb-label">${esc(tr('全局流速', 'Base rate'))}</span>
          ${PRESET_RATES.map((r) => `<button type="button" class="nle-chip" data-nle-rate="${r}">${fmtRate(r)}</button>`).join('')}
        </div>

        <div class="nle-tb-group">
          <button type="button" class="nle-btn nle-btn-cut" data-nle-act="toggle-cut" aria-pressed="false">✂ ${esc(tr('选区 Ω / 分段调速', 'Select I/O (Ω / Speed)'))}</button>
          <button type="button" class="nle-btn" data-nle-act="auto-fold">⚡ ${esc(tr('一键折空白', 'Auto-fold gaps'))}</button>
          <button type="button" class="nle-chip is-active" data-nle-act="toggle-magnet" aria-pressed="true" title="${esc(tr('按住 Alt 可临时关闭磁吸', 'Hold Alt to bypass snap'))}">🧲 ${esc(tr('磁吸', 'Snap'))}</button>
        </div>
      </section>

      <div class="nle-era-strip" data-nle-era-strip></div>

      <div class="nle-cut-bar" data-nle-cut-bar hidden>
        <span class="nle-cut-info" data-nle-cut-info></span>
        <div class="nle-cut-actions" data-nle-cut-actions>
          <button type="button" class="nle-btn nle-btn-omega" data-nle-cut-apply="omega" disabled>Ω ${esc(tr('折叠空白', 'Fold blank'))}</button>
          <span class="nle-cut-sep">${esc(tr('仅此段调速：', 'Segment rate:'))}</span>
          ${LOCAL_RATES.map((r) => `<button type="button" class="nle-chip" data-nle-cut-rate="${r}" disabled>${fmtRate(r)}</button>`).join('')}
          <button type="button" class="nle-btn" data-nle-act="cut-clear">${esc(tr('重选', 'Clear'))}</button>
          <button type="button" class="nle-btn" data-nle-act="cut-exit">✕ ${esc(tr('退出', 'Exit'))}</button>
        </div>
      </div>

      <section class="nle-timeline-wrap">
        <canvas class="nle-timeline-canvas" data-nle-timeline-canvas></canvas>
        <div class="nle-hscroll" data-nle-hscroll role="scrollbar" aria-orientation="horizontal" aria-label="${esc(tr('横向平移时间轴', 'Pan timeline horizontally'))}">
          <div class="nle-hscroll-thumb" data-nle-hscroll-thumb></div>
        </div>
      </section>

      <section class="nle-pipe-wrap">
        <div class="nle-pipe-head">
          <span>${esc(tr('实时 3D 时空管道形态预览（1:1 对齐上方标尺）', 'Live 3D Conduit Preview (1:1 aligned to ruler)'))}</span>
          <span class="nle-status" data-nle-status></span>
        </div>
        <canvas class="nle-pipe-canvas" data-nle-pipe-canvas></canvas>
      </section>
    </div>
  `;

  const shellEl = dialog.querySelector<HTMLElement>('.nle-shell')!;
  const monitorsEl = dialog.querySelector<HTMLElement>('[data-nle-monitors]')!;
  const splitterEl = dialog.querySelector<HTMLElement>('[data-nle-splitter]')!;
  const toggleMonitorsBtn = dialog.querySelector<HTMLButtonElement>('[data-nle-act="toggle-monitors"]')!;
  const tlWrapEl = dialog.querySelector<HTMLElement>('.nle-timeline-wrap')!;
  const tlCanvas = dialog.querySelector<HTMLCanvasElement>('[data-nle-timeline-canvas]')!;
  const pipeCanvas = dialog.querySelector<HTMLCanvasElement>('[data-nle-pipe-canvas]')!;
  const hscrollEl = dialog.querySelector<HTMLElement>('[data-nle-hscroll]')!;
  const hthumbEl = dialog.querySelector<HTMLElement>('[data-nle-hscroll-thumb]')!;
  const cutBarEl = dialog.querySelector<HTMLElement>('[data-nle-cut-bar]')!;
  const cutInfoEl = dialog.querySelector<HTMLElement>('[data-nle-cut-info]')!;
  const eraStripEl = dialog.querySelector<HTMLElement>('[data-nle-era-strip]')!;
  const subSwitcherEl = dialog.querySelector<HTMLElement>('[data-nle-sub-switcher]')!;
  const undoBtn = dialog.querySelector<HTMLButtonElement>('[data-nle-act="undo"]')!;
  const toggleCutBtn = dialog.querySelector<HTMLButtonElement>('[data-nle-act="toggle-cut"]')!;
  const magnetBtn = dialog.querySelector<HTMLButtonElement>('[data-nle-act="toggle-magnet"]')!;
  const mainListEl = dialog.querySelector<HTMLElement>('[data-nle-main-list]')!;
  const subListEl = dialog.querySelector<HTMLElement>('[data-nle-sub-list]')!;
  const mainSearchInput = dialog.querySelector<HTMLInputElement>('[data-nle-search="main"]')!;
  const subSearchInput = dialog.querySelector<HTMLInputElement>('[data-nle-search="sub"]')!;
  const mainSearchClear = dialog.querySelector<HTMLButtonElement>('[data-nle-search-clear="main"]')!;
  const subSearchClear = dialog.querySelector<HTMLButtonElement>('[data-nle-search-clear="sub"]')!;
  const mainCountEl = dialog.querySelector<HTMLElement>('[data-nle-mon-count="main"]')!;
  const subCountEl = dialog.querySelector<HTMLElement>('[data-nle-mon-count="sub"]')!;
  const mainHomeBtn = dialog.querySelector<HTMLButtonElement>('[data-nle-mon-home="main"]')!;
  const subHomeBtn = dialog.querySelector<HTMLButtonElement>('[data-nle-mon-home="sub"]')!;

  function maxMonitorHeightPx(): number {
    const vh = typeof window !== 'undefined' && window.innerHeight > 0 ? window.innerHeight : 900;
    return Math.max(MON_MIN_HEIGHT + 40, Math.round(vh * MON_MAX_VH));
  }

  function applyMonitorLayout(redraw = true): void {
    const maxH = maxMonitorHeightPx();
    shellEl.classList.toggle('is-monitors-collapsed', monitorsCollapsed);
    if (!monitorsCollapsed && customMonitorHeightPx !== null) {
      const clamped = Math.max(MON_MIN_HEIGHT, Math.min(maxH, Math.round(customMonitorHeightPx)));
      customMonitorHeightPx = clamped;
      monitorsEl.style.setProperty('--nle-mon-h', `${clamped}px`);
    } else {
      monitorsEl.style.removeProperty('--nle-mon-h');
    }
    toggleMonitorsBtn.setAttribute('aria-pressed', String(monitorsCollapsed));
    toggleMonitorsBtn.textContent = monitorsCollapsed
      ? `▼ ${tr('展开事件框', 'Expand monitors')}`
      : `▲ ${tr('收起事件框 · 突出时间轴', 'Collapse monitors · Focus timeline')}`;
    splitterEl.setAttribute('aria-valuemin', String(MON_MIN_HEIGHT));
    splitterEl.setAttribute('aria-valuemax', String(maxH));
    splitterEl.setAttribute('aria-valuenow', String(monitorsCollapsed ? 0 : Math.round(monitorsEl.getBoundingClientRect().height || customMonitorHeightPx || 240)));
    if (redraw) {
      drawTimeline();
      drawPipePreview();
      requestAnimationFrame(() => {
        if (dialog.isConnected) {
          drawTimeline();
          drawPipePreview();
        }
      });
    }
  }

  // --- Segment mutation helpers ---
  function addSegmentToTrack(track: 'main' | 'sub', seg: Omit<ConvergenceTimeSegment, 'id'>): boolean {
    const sub = activeSub();
    if (track === 'sub' && sub.linkKind === 'full_merge') {
      setStatus(tr('全面合流模式锁定单管 1× 同步，请先切换到「跨界通道」或「高阶渗透」再对副轨折 Ω 或局部调速。', 'Full merge locks 1x single tube; switch to Bridge Portal or High-Tier Leak to add secondary segments.'));
      return false;
    }
    const startTick = Math.round(Math.min(seg.startTick, seg.endTick));
    const endTick = Math.round(Math.max(seg.startTick, seg.endTick));
    if (endTick - startTick < 60) {
      setStatus(tr('选区过短，请拉宽后再应用。', 'Selection span is too short.'));
      return false;
    }
    pushUndo();
    const id = `nle_${track}_${seg.kind}_${segSeq++}`;
    const nextItem: ConvergenceTimeSegment = {
      id,
      kind: seg.kind,
      startTick,
      endTick,
      ...(seg.kind === 'omega'
        ? { compressedMinutes: seg.compressedMinutes ?? DEFAULT_OMEGA_COMPRESSED_MINUTES }
        : { rate: seg.rate ?? 1 }),
      ...(seg.label ? { label: seg.label } : {}),
    };
    if (track === 'main') {
      const kept = mainSegments.filter((s) => s.endTick <= startTick || s.startTick >= endTick);
      mainSegments = sanitizeTimeSegments([...kept, nextItem]);
      // Viewport viewMin / viewMax STRICTLY UNCHANGED!
      setStatus(
        seg.kind === 'omega'
          ? tr(`主轨已折叠 ${fmtDur(endTick - startTick)} 为向上 Ω 绕行环（历史完整保留）。`, `Folded ${fmtDur(endTick - startTick)} on main track into upward Ω arch.`)
          : tr(`主轨选段已设为局部流速 ${fmtRate(seg.rate ?? 1)}。`, `Set local rate ${fmtRate(seg.rate ?? 1)} on main track.`),
      );
    } else {
      withClockPivotLocked(sub, () => {
        const kept = sub.segments.filter((s) => s.endTick <= startTick || s.startTick >= endTick);
        sub.segments = sanitizeTimeSegments([...kept, nextItem]);
      });
      // Viewport viewMin / viewMax STRICTLY UNCHANGED!
      setStatus(
        seg.kind === 'omega'
          ? tr(`副轨已折叠 ${fmtDur(endTick - startTick)} 为向下 Ω 绕行环（历史完整保留）。`, `Folded ${fmtDur(endTick - startTick)} on secondary track into downward Ω arch.`)
          : tr(`副轨选段已设为局部流速 ${fmtRate(seg.rate ?? 1)}。`, `Set local rate ${fmtRate(seg.rate ?? 1)} on secondary track.`),
      );
    }
    return true;
  }

  function removeSegmentFromTrack(track: 'main' | 'sub', segId: string): void {
    const sub = activeSub();
    pushUndo();
    if (track === 'main') {
      mainSegments = mainSegments.filter((s) => s.id !== segId);
      setStatus(tr('已移除主轨分段规则，恢复原始时间流。', 'Removed segment from main track.'));
    } else {
      withClockPivotLocked(sub, () => {
        sub.segments = sub.segments.filter((s) => s.id !== segId);
      });
      setStatus(tr('已移除副轨分段规则，恢复基准流速。', 'Removed segment from secondary track.'));
    }
    refreshAll();
  }

  function autoFoldLongGaps(): void {
    const sub = activeSub();
    let added = 0;
    const mainCandidates = primaryAnalysis.naturalGaps.filter((g) => {
      if (g.gapMinutes <= MIN_GAP_FOLD_MIN) return false;
      const s = g.startTick + 3 * MINUTES_PER_DAY;
      const e = g.endTick - 3 * MINUTES_PER_DAY;
      if (e - s < 60 * MINUTES_PER_DAY) return false;
      return !mainSegments.some((ex) => !(ex.endTick <= s || ex.startTick >= e));
    });
    const subCandidates = sub.linkKind === 'full_merge'
      ? []
      : sub.analysis.naturalGaps.filter((g) => {
          if (g.gapMinutes <= MIN_GAP_FOLD_MIN) return false;
          const s = g.startTick + 3 * MINUTES_PER_DAY;
          const e = g.endTick - 3 * MINUTES_PER_DAY;
          if (e - s < 60 * MINUTES_PER_DAY) return false;
          return !sub.segments.some((ex) => !(ex.endTick <= s || ex.startTick >= e));
        });
    if (!mainCandidates.length && !subCandidates.length) {
      setStatus(tr('当前两轨之间没有可自动折叠的长空白段（>120 天）。', 'No unfoldable gaps (>120d) found.'));
      return;
    }
    pushUndo();
    if (mainCandidates.length) {
      const next = [...mainSegments];
      for (const g of mainCandidates) {
        next.push({
          id: `nle_main_omega_${segSeq++}`,
          kind: 'omega',
          startTick: g.startTick + 3 * MINUTES_PER_DAY,
          endTick: g.endTick - 3 * MINUTES_PER_DAY,
          compressedMinutes: DEFAULT_OMEGA_COMPRESSED_MINUTES,
        });
        added++;
      }
      mainSegments = sanitizeTimeSegments(next);
    }
    if (subCandidates.length) {
      withClockPivotLocked(sub, () => {
        const next = [...sub.segments];
        for (const g of subCandidates) {
          next.push({
            id: `nle_sub_omega_${segSeq++}`,
            kind: 'omega',
            startTick: g.startTick + 3 * MINUTES_PER_DAY,
            endTick: g.endTick - 3 * MINUTES_PER_DAY,
            compressedMinutes: DEFAULT_OMEGA_COMPRESSED_MINUTES,
          });
          added++;
        }
        sub.segments = sanitizeTimeSegments(next);
      });
    }
    setStatus(tr(`已自动折叠 ${added} 处长空白段为 Ω 绕行环（不删事件、标尺锁死）。`, `Auto-folded ${added} long gap(s) into Ω arches.`));
    refreshAll();
  }

  // --- UI Renderers ---
  function renderTopControls(): void {
    const sub = activeSub();
    undoBtn.disabled = undoStack.length === 0;
    toggleCutBtn.classList.toggle('is-active', cutMode);
    toggleCutBtn.setAttribute('aria-pressed', String(cutMode));
    magnetBtn.classList.toggle('is-active', magnetOn && !altDown);
    magnetBtn.setAttribute('aria-pressed', String(magnetOn));

    // Secondary switcher when 2+ secondary worlds
    if (subStates.length > 1) {
      subSwitcherEl.hidden = false;
      subSwitcherEl.innerHTML = subStates.map((s) =>
        `<button type="button" class="nle-sub-tab${s.slotId === sub.slotId ? ' is-active' : ''}" data-nle-pick-sub="${esc(s.slotId)}"><i class="nle-dot" style="background-color:${esc(s.colorHex)}"></i>${esc(s.label)}</button>`,
      ).join('');
    } else {
      subSwitcherEl.hidden = true;
    }

    // Link mode buttons
    for (const btn of dialog.querySelectorAll<HTMLButtonElement>('[data-nle-mode]')) {
      const on = btn.dataset.nleMode === sub.linkKind;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    }

    // Rate buttons (locked under full_merge!)
    const locked = sub.linkKind === 'full_merge';
    const effRate = locked ? 1 : sub.timeRate;
    for (const btn of dialog.querySelectorAll<HTMLButtonElement>('[data-nle-rate]')) {
      const r = Number(btn.dataset.nleRate);
      btn.disabled = locked;
      btn.classList.toggle('is-active', Math.abs(effRate - r) < 0.04);
    }

    // Era quick-snap strip (snap sub cluster start to current playhead without shifting viewport!)
    const clusters = sub.analysis.clusters;
    if (clusters.length) {
      eraStripEl.hidden = false;
      eraStripEl.innerHTML = `<span class="nle-tb-label">${esc(tr('副世界年代吸到红线：', 'Snap secondary era to playhead:'))}</span>`
        + clusters.map((c) => {
          const spanTxt = fmtDate(c.startTick, sub.origin, true);
          return `<button type="button" class="nle-era-chip" data-nle-snap-era="${esc(c.id)}" data-era-tick="${c.startTick}" title="${esc(c.repEventTitle)}">${esc(spanTxt)} · ${esc(trunc(c.repEventTitle, 14))} (${c.eventCount})</button>`;
        }).join('');
    } else {
      eraStripEl.hidden = true;
      eraStripEl.innerHTML = '';
    }

    renderCutBar();
  }

  function renderCutBar(): void {
    const sub = activeSub();
    cutBarEl.hidden = !cutMode;
    if (!cutMode) return;
    const isSubBlocked = cutDraft.track === 'sub' && sub.linkKind === 'full_merge';
    const trackLabel = cutDraft.track === 'main' ? tr('主轨', 'Main track') : tr('副轨', 'Secondary track');
    const origin = cutDraft.track === 'main' ? primaryOrigin : sub.origin;
    const ready = cutDraft.stage === 'ready' && cutDraft.startOrig !== null && cutDraft.endOrig !== null;
    if (cutDraft.stage === 'idle') {
      cutInfoEl.textContent = tr(
        '✂ 选区模式已开启：在主轨或副轨点第 1 下设起点 [I]，点第 2 下设终点 [O]（也可直接按住拉框，或双击任意年代块整块选中）。',
        '✂ Selection mode: Click 1 sets [I], Click 2 sets [O] on main or secondary track (or drag a box, or double-click any era clip).',
      );
    } else if (cutDraft.stage === 'has_in' && cutDraft.startOrig !== null) {
      cutInfoEl.textContent = tr(
        `已在${trackLabel}设起点 [I] ${fmtDate(cutDraft.startOrig, origin)} —— 请在同轨点第 2 下设终点 [O]。`,
        `Set [I] on ${trackLabel} at ${fmtDate(cutDraft.startOrig, origin)} — click again on the same track to set [O].`,
      );
    } else if (ready) {
      const lo = Math.min(cutDraft.startOrig!, cutDraft.endOrig!);
      const hi = Math.max(cutDraft.startOrig!, cutDraft.endOrig!);
      cutInfoEl.textContent = isSubBlocked
        ? tr(
            `已框选${trackLabel} ${fmtDate(lo, origin)} ～ ${fmtDate(hi, origin)}（${fmtDur(hi - lo)}）— 全面合流锁定 1×，切到「跨界通道」可对此段折 Ω 或调速`,
            `Selected ${trackLabel} ${fmtDate(lo, origin)} – ${fmtDate(hi, origin)} (${fmtDur(hi - lo)}) — switch to Bridge Portal to fold/speed`,
          )
        : tr(
            `已框选${trackLabel}：${fmtDate(lo, origin)} ～ ${fmtDate(hi, origin)}（跨度 ${fmtDur(hi - lo)}）— 可拖动左右 I/O 手柄微调，或直接点右侧应用：`,
            `Selected ${trackLabel}: ${fmtDate(lo, origin)} – ${fmtDate(hi, origin)} (${fmtDur(hi - lo)}) — drag I/O handles or apply:`,
          );
    }
    const canApply = ready && !isSubBlocked;
    const omegaBtn = cutBarEl.querySelector<HTMLButtonElement>('[data-nle-cut-apply="omega"]');
    if (omegaBtn) omegaBtn.disabled = !canApply;
    for (const rBtn of cutBarEl.querySelectorAll<HTMLButtonElement>('[data-nle-cut-rate]')) {
      rBtn.disabled = !canApply;
    }
  }

  function getMonitorDom(track: 'main' | 'sub') {
    return track === 'main'
      ? {
          state: mainMonState,
          listEl: mainListEl,
          searchInput: mainSearchInput,
          searchClear: mainSearchClear,
          countEl: mainCountEl,
          homeBtn: mainHomeBtn,
          events: primaryEvents,
          curTick: () => sToM(playheadStage).realTick,
        }
      : {
          state: subMonState,
          listEl: subListEl,
          searchInput: subSearchInput,
          searchClear: subSearchClear,
          countEl: subCountEl,
          homeBtn: subHomeBtn,
          events: activeSub().events,
          curTick: () => sToSub(playheadStage, activeSub()).realTick,
        };
  }

  function buildEventRowHtml(
    track: 'main' | 'sub',
    ev: NleEventItem,
    idx: number,
    nearIdx: number,
    curTick: number,
  ): string {
    const diff = Math.abs(ev.tick - curTick);
    const isCurrent = idx === nearIdx && diff <= 30 * MINUTES_PER_DAY;
    const isNearest = !isCurrent && idx === nearIdx;
    const badgeCls = ev.classification === 'HARD' ? 'is-hard' : ev.classification === 'SOFT' ? 'is-soft' : 'is-free';
    const cls = `nle-ev-row${isCurrent ? ' is-current' : isNearest ? ' is-nearest' : ''}`;
    return `<button type="button" class="${cls}" data-nle-ev-idx="${idx}" data-nle-jump-track="${track}" data-nle-jump-tick="${ev.tick}">
      <span class="nle-ev-date">${esc(ev.dateStr)}</span>
      <span class="nle-ev-cls ${badgeCls}">${esc(ev.classification)}</span>
      <span class="nle-ev-title" title="${esc(ev.title)}">${esc(ev.title)}</span>
    </button>`;
  }

  function computeInitialWindow(total: number, nearIdx: number): { start: number; end: number } {
    if (total <= 0) return { start: 0, end: -1 };
    const safeNear = Math.max(0, Math.min(total - 1, nearIdx));
    let start = Math.max(0, safeNear - MON_HALF_WINDOW);
    let end = Math.min(total - 1, safeNear + MON_HALF_WINDOW - 1);
    const want = MON_HALF_WINDOW * 2;
    if (end - start + 1 < want) {
      if (start === 0) end = Math.min(total - 1, want - 1);
      else if (end === total - 1) start = Math.max(0, total - want);
    }
    return { start, end };
  }

  function topSentinelText(state: MonitorListState, total: number): string {
    if (state.query) {
      return tr(
        `搜索「${state.query}」：共命中 ${state.searchMatches.length} / ${total} 条事件`,
        `Search "${state.query}": ${state.searchMatches.length} / ${total} matches`,
      );
    }
    if (state.winStart <= 0) {
      return tr('— 已到达本世界最早记录 —', '— Earliest record reached —');
    }
    return tr(
      `↑ 向上滚动自动加载更早事件（上方还有 ${state.winStart} 条）`,
      `↑ Scroll up to load earlier (${state.winStart} more)`,
    );
  }

  function bottomSentinelText(state: MonitorListState, total: number): string {
    if (state.query) {
      const rem = Math.max(0, state.searchMatches.length - state.searchLoaded);
      if (rem <= 0) {
        return tr(`— 已显示全部 ${state.searchMatches.length} 条命中结果 —`, `— All ${state.searchMatches.length} matches shown —`);
      }
      return tr(`↓ 向下滚动加载更多命中（下方还有 ${rem} 条）`, `↓ Scroll down for more (${rem} remaining)`);
    }
    const rem = Math.max(0, total - 1 - state.winEnd);
    if (rem <= 0) {
      return tr('— 已到达本世界最晚记录 —', '— Latest record reached —');
    }
    return tr(
      `↓ 向下滚动自动加载更晚事件（下方还有 ${rem} 条）`,
      `↓ Scroll down to load later (${rem} more)`,
    );
  }

  function updateMonitorMetaUi(track: 'main' | 'sub', curTick: number): void {
    const dom = getMonitorDom(track);
    const { state, events, countEl, homeBtn, listEl } = dom;
    const total = events.length;
    if (!total) {
      countEl.textContent = tr('0 条事件', '0 events');
      homeBtn.hidden = true;
      return;
    }
    if (state.query) {
      const hits = state.searchMatches.length;
      countEl.textContent = state.searchLoaded < hits
        ? tr(`已载入 ${state.searchLoaded} / 命中 ${hits} 条`, `${state.searchLoaded} / ${hits} hits`)
        : tr(`命中 ${hits} 条`, `${hits} hits`);
      homeBtn.hidden = false;
      return;
    }
    const loaded = state.winEnd >= state.winStart ? state.winEnd - state.winStart + 1 : 0;
    countEl.textContent = loaded >= total
      ? tr(`共 ${total} 条`, `${total} events`)
      : tr(`已载入 ${loaded} / ${total} 条`, `Loaded ${loaded} / ${total}`);

    const nearIdx = findNearestIndex(events, curTick);
    const row = listEl.querySelector<HTMLElement>(`[data-nle-ev-idx="${nearIdx}"]`);
    if (!row) {
      state.userScrolledAway = true;
      homeBtn.hidden = false;
    } else {
      const top = row.offsetTop;
      const bot = top + row.offsetHeight;
      const viewTop = listEl.scrollTop;
      const viewBot = viewTop + Math.max(1, listEl.clientHeight);
      const farAway = bot < viewTop - 96 || top > viewBot + 96;
      state.userScrolledAway = farAway;
      homeBtn.hidden = !farAway;
    }
  }

  function centerRowInMonitor(listEl: HTMLElement, idx: number): void {
    const row = listEl.querySelector<HTMLElement>(`[data-nle-ev-idx="${idx}"]`);
    if (!row) return;
    const targetTop = row.offsetTop - Math.max(0, (listEl.clientHeight - row.offsetHeight) * 0.5);
    listEl.scrollTop = Math.max(0, Math.round(targetTop));
  }

  function renderMonitorFull(track: 'main' | 'sub', curTick: number, scrollToCenter: boolean): void {
    const dom = getMonitorDom(track);
    const { state, events, listEl } = dom;
    const total = events.length;
    if (!total) {
      state.winStart = 0;
      state.winEnd = -1;
      state.initialized = true;
      listEl.innerHTML = `<div class="nle-mon-empty">${esc(tr('无预设年表事件（自由沙盒世界）', 'No preset events (open sandbox)'))}</div>`;
      updateMonitorMetaUi(track, curTick);
      return;
    }
    const nearIdx = findNearestIndex(events, curTick);
    if (state.query) {
      if (!state.searchMatches.length) {
        listEl.innerHTML = `<div class="nle-mon-empty">${esc(tr(`未找到与「${state.query}」匹配的事件`, `No events matching "${state.query}"`))}</div>`;
        updateMonitorMetaUi(track, curTick);
        return;
      }
      const limit = Math.min(state.searchMatches.length, Math.max(MON_SEARCH_CHUNK, state.searchLoaded));
      state.searchLoaded = limit;
      const rows: string[] = [];
      for (let i = 0; i < limit; i++) {
        const evIdx = state.searchMatches[i];
        rows.push(buildEventRowHtml(track, events[evIdx], evIdx, nearIdx, curTick));
      }
      listEl.innerHTML = `<div class="nle-mon-sentinel is-top" data-nle-sentinel="top">${esc(topSentinelText(state, total))}</div>`
        + rows.join('')
        + `<div class="nle-mon-sentinel is-bottom" data-nle-sentinel="bottom">${esc(bottomSentinelText(state, total))}</div>`;
      if (scrollToCenter) listEl.scrollTop = 0;
      updateMonitorMetaUi(track, curTick);
      return;
    }

    const win = computeInitialWindow(total, nearIdx);
    state.winStart = win.start;
    state.winEnd = win.end;
    state.initialized = true;
    const rows: string[] = [];
    for (let i = win.start; i <= win.end; i++) {
      rows.push(buildEventRowHtml(track, events[i], i, nearIdx, curTick));
    }
    listEl.innerHTML = `<div class="nle-mon-sentinel is-top" data-nle-sentinel="top">${esc(topSentinelText(state, total))}</div>`
      + rows.join('')
      + `<div class="nle-mon-sentinel is-bottom" data-nle-sentinel="bottom">${esc(bottomSentinelText(state, total))}</div>`;
    if (scrollToCenter) {
      centerRowInMonitor(listEl, nearIdx);
      state.userScrolledAway = false;
    }
    updateMonitorMetaUi(track, curTick);
  }

  function updateMonitorHighlightInPlace(track: 'main' | 'sub', curTick: number): void {
    const dom = getMonitorDom(track);
    const { events, listEl } = dom;
    if (!events.length) return;
    const nearIdx = findNearestIndex(events, curTick);
    const nearEv = events[nearIdx];
    const isCurrent = nearEv ? Math.abs(nearEv.tick - curTick) <= 30 * MINUTES_PER_DAY : false;
    for (const prev of listEl.querySelectorAll<HTMLElement>('.nle-ev-row.is-current, .nle-ev-row.is-nearest')) {
      prev.classList.remove('is-current', 'is-nearest');
    }
    const nextRow = listEl.querySelector<HTMLElement>(`[data-nle-ev-idx="${nearIdx}"]`);
    if (nextRow) {
      nextRow.classList.add(isCurrent ? 'is-current' : 'is-nearest');
    }
    updateMonitorMetaUi(track, curTick);
  }

  function applyMonitorSearch(track: 'main' | 'sub', rawQuery: string): void {
    const dom = getMonitorDom(track);
    const { state, events, searchClear } = dom;
    const trimmed = rawQuery.trim();
    searchClear.hidden = rawQuery.length === 0;
    state.query = trimmed;
    const curTick = dom.curTick();
    if (!trimmed) {
      state.searchMatches = [];
      state.searchLoaded = 0;
      renderMonitorFull(track, curTick, true);
      return;
    }
    const tokens = trimmed.toLowerCase().split(/\s+/).filter(Boolean);
    const matches: number[] = [];
    for (let i = 0; i < events.length; i++) {
      const hay = events[i].searchHay;
      let ok = true;
      for (let t = 0; t < tokens.length; t++) {
        if (!hay.includes(tokens[t])) {
          ok = false;
          break;
        }
      }
      if (ok) matches.push(i);
    }
    state.searchMatches = matches;
    state.searchLoaded = Math.min(MON_SEARCH_CHUNK, matches.length);
    renderMonitorFull(track, curTick, true);
  }

  function handleMonitorScroll(track: 'main' | 'sub'): void {
    const dom = getMonitorDom(track);
    const { state, events, listEl } = dom;
    if (state.loadingMore || !events.length) return;
    const total = events.length;
    const curTick = dom.curTick();
    const nearIdx = findNearestIndex(events, curTick);

    if (state.query) {
      const distBottom = listEl.scrollHeight - listEl.scrollTop - listEl.clientHeight;
      if (distBottom < MON_SCROLL_THRESHOLD && state.searchLoaded < state.searchMatches.length) {
        state.loadingMore = true;
        const from = state.searchLoaded;
        const to = Math.min(state.searchMatches.length, from + MON_SEARCH_CHUNK);
        const rows: string[] = [];
        for (let i = from; i < to; i++) {
          const evIdx = state.searchMatches[i];
          rows.push(buildEventRowHtml(track, events[evIdx], evIdx, nearIdx, curTick));
        }
        const botSent = listEl.querySelector<HTMLElement>('[data-nle-sentinel="bottom"]');
        if (botSent) {
          botSent.insertAdjacentHTML('beforebegin', rows.join(''));
          state.searchLoaded = to;
          botSent.textContent = bottomSentinelText(state, total);
        }
        state.loadingMore = false;
      }
      updateMonitorMetaUi(track, curTick);
      return;
    }

    // Upward auto-load earlier events with exact scrollTop compensation (0px jump!)
    if (listEl.scrollTop < MON_SCROLL_THRESHOLD && state.winStart > 0) {
      state.loadingMore = true;
      const prevScrollHeight = listEl.scrollHeight;
      const prevScrollTop = listEl.scrollTop;
      const prevStart = state.winStart;
      const nextStart = Math.max(0, prevStart - MON_SCROLL_CHUNK);
      const rows: string[] = [];
      for (let i = nextStart; i < prevStart; i++) {
        rows.push(buildEventRowHtml(track, events[i], i, nearIdx, curTick));
      }
      const topSent = listEl.querySelector<HTMLElement>('[data-nle-sentinel="top"]');
      if (topSent) {
        topSent.insertAdjacentHTML('afterend', rows.join(''));
        state.winStart = nextStart;
        topSent.textContent = topSentinelText(state, total);
      }
      const deltaH = listEl.scrollHeight - prevScrollHeight;
      listEl.scrollTop = prevScrollTop + deltaH;
      state.loadingMore = false;
    }

    // Downward auto-load later events
    const distBottom = listEl.scrollHeight - listEl.scrollTop - listEl.clientHeight;
    if (distBottom < MON_SCROLL_THRESHOLD && state.winEnd < total - 1) {
      state.loadingMore = true;
      const prevEnd = state.winEnd;
      const nextEnd = Math.min(total - 1, prevEnd + MON_SCROLL_CHUNK);
      const rows: string[] = [];
      for (let i = prevEnd + 1; i <= nextEnd; i++) {
        rows.push(buildEventRowHtml(track, events[i], i, nearIdx, curTick));
      }
      const botSent = listEl.querySelector<HTMLElement>('[data-nle-sentinel="bottom"]');
      if (botSent) {
        botSent.insertAdjacentHTML('beforebegin', rows.join(''));
        state.winEnd = nextEnd;
        botSent.textContent = bottomSentinelText(state, total);
      }
      state.loadingMore = false;
    }

    updateMonitorMetaUi(track, curTick);
  }

  function renderMonitors(opts?: { recenterMain?: boolean; recenterSub?: boolean }): void {
    const sub = activeSub();
    const mInfo = sToM(playheadStage);
    const sInfo = sToSub(playheadStage, sub);

    const mainTimeEl = dialog.querySelector<HTMLElement>('[data-nle-main-time]')!;
    const subNameEl = dialog.querySelector<HTMLElement>('[data-nle-sub-name]')!;
    const subRateEl = dialog.querySelector<HTMLElement>('[data-nle-sub-rate]')!;
    const subTimeEl = dialog.querySelector<HTMLElement>('[data-nle-sub-time]')!;
    const mainBannerEl = dialog.querySelector<HTMLElement>('[data-nle-main-banner]')!;
    const subBannerEl = dialog.querySelector<HTMLElement>('[data-nle-sub-banner]')!;

    mainTimeEl.textContent = fmtDateTime(mInfo.realTick, primaryOrigin);
    subNameEl.textContent = sub.label;
    subRateEl.textContent = sub.linkKind === 'full_merge'
      ? tr('🔒 1× 合流', '🔒 1× Merge')
      : fmtRate(sInfo.inSegment?.kind === 'rate' && sInfo.inSegment.rate ? sInfo.inSegment.rate : sub.timeRate);
    subTimeEl.textContent = fmtDateTime(sInfo.realTick, sub.origin);

    const renderSegBanner = (el: HTMLElement, info: ReturnType<typeof sToM>, origin: OriginDate | null) => {
      const seg = info.inSegment;
      if (!seg) {
        el.hidden = true;
        el.textContent = '';
        el.className = 'nle-mon-banner';
        return;
      }
      el.hidden = false;
      if (seg.kind === 'omega') {
        el.className = 'nle-mon-banner is-omega';
        el.textContent = tr(
          `Ω 绕行折叠段：${fmtDate(seg.startTick, origin)} ～ ${fmtDate(seg.endTick, origin)}（原始跨度 ${fmtDur(seg.endTick - seg.startTick)}，历史完整保留）`,
          `Ω Detour Fold: ${fmtDate(seg.startTick, origin)} – ${fmtDate(seg.endTick, origin)} (${fmtDur(seg.endTick - seg.startTick)}, history preserved)`,
        );
      } else {
        const r = seg.rate ?? 1;
        el.className = `nle-mon-banner ${r > 1 ? 'is-fast' : 'is-slow'}`;
        el.textContent = tr(
          `${r > 1 ? '⚡ 局部加速段' : '🐢 局部慢放段'} (${fmtRate(r)})：${fmtDate(seg.startTick, origin)} ～ ${fmtDate(seg.endTick, origin)}`,
          `${r > 1 ? '⚡ Local fast' : '🐢 Local slow'} (${fmtRate(r)}): ${fmtDate(seg.startTick, origin)} – ${fmtDate(seg.endTick, origin)}`,
        );
      }
    };
    renderSegBanner(mainBannerEl, mInfo, primaryOrigin);
    renderSegBanner(subBannerEl, sInfo, sub.origin);

    // If active secondary world switched, reset secondary search/window cleanly
    const subSwitched = subMonState.lastSlotId !== sub.slotId;
    if (subSwitched) {
      subMonState.lastSlotId = sub.slotId;
      subMonState.initialized = false;
      subMonState.query = '';
      subMonState.searchMatches = [];
      subMonState.searchLoaded = 0;
      subSearchInput.value = '';
      subSearchClear.hidden = true;
    }

    const syncSide = (track: 'main' | 'sub', curTick: number, recenter: boolean) => {
      const dom = getMonitorDom(track);
      const { state, events } = dom;
      if (!state.initialized) {
        renderMonitorFull(track, curTick, true);
        return;
      }
      if (state.query) {
        // Never wipe active search results on redraw or playhead move; update highlights in-place!
        updateMonitorHighlightInPlace(track, curTick);
        return;
      }
      if (recenter) {
        const nearIdx = findNearestIndex(events, curTick);
        if (nearIdx >= state.winStart && nearIdx <= state.winEnd) {
          updateMonitorHighlightInPlace(track, curTick);
          centerRowInMonitor(dom.listEl, nearIdx);
          state.userScrolledAway = false;
          updateMonitorMetaUi(track, curTick);
        } else {
          renderMonitorFull(track, curTick, true);
        }
        return;
      }
      // Non-playhead redraw: strictly preserve user's scroll position!
      updateMonitorHighlightInPlace(track, curTick);
    };

    syncSide('main', mInfo.realTick, Boolean(opts?.recenterMain));
    syncSide('sub', sInfo.realTick, Boolean(opts?.recenterSub || subSwitched));
  }

  function updateHScrollThumb(): void {
    const full = computeFullStageBounds();
    const total = Math.max(MIN_VIEW_SPAN, full.hi - full.lo);
    const span = Math.max(MIN_VIEW_SPAN, viewMax - viewMin);
    const widthPct = Math.max(6, Math.min(100, (span / total) * 100));
    const leftPct = Math.max(0, Math.min(100 - widthPct, ((viewMin - full.lo) / total) * 100));
    hthumbEl.style.width = `${widthPct.toFixed(2)}%`;
    hthumbEl.style.left = `${leftPct.toFixed(2)}%`;
  }

  // --- Canvas 2D Timeline Renderer ---
  function stageToX(stageTick: number, W: number): number {
    return ((stageTick - viewMin) / Math.max(1, viewMax - viewMin)) * W;
  }
  function xToStage(x: number, W: number): number {
    return viewMin + (x / Math.max(1, W)) * (viewMax - viewMin);
  }

  function drawTimeline(): void {
    const rect = tlCanvas.getBoundingClientRect();
    const W = Math.max(320, Math.floor(rect.width || 1100));
    const H = Math.max(184, Math.floor(rect.height || 198));
    const layout = computeLaneLayout(H);
    laneLayout = layout;
    lastOutlierPillOverlap = false;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (tlCanvas.width !== Math.round(W * dpr) || tlCanvas.height !== Math.round(H * dpr)) {
      tlCanvas.width = Math.round(W * dpr);
      tlCanvas.height = Math.round(H * dpr);
    }
    const ctx = tlCanvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const light = isLightTheme();
    const pal = light
      ? {
          bg: '#f8fafc',
          rulerBg: '#eef2f7',
          laneBg: '#ffffff',
          laneBorder: '#cbd5e1',
          grid: 'rgba(100,116,139,0.18)',
          text: '#0f172a',
          muted: '#475569',
          mainClip: 'rgba(37,99,235,0.20)',
          mainBorder: '#2563eb',
          mainText: '#1e3a8a',
          subClip: 'rgba(219,39,119,0.18)',
          subBorder: '#db2777',
          subText: '#831843',
          omegaMain: '#0891b2',
          omegaSub: '#d97706',
          fast: '#ea580c',
          slow: '#7c3aed',
          playhead: '#dc2626',
          clock: '#16a34a',
          cutBg: 'rgba(245,158,11,0.20)',
          cutBorder: '#d97706',
        }
      : {
          bg: '#0b1220',
          rulerBg: '#111a2e',
          laneBg: '#0f172a',
          laneBorder: '#1e293b',
          grid: 'rgba(148,163,184,0.14)',
          text: '#f1f5f9',
          muted: '#94a3b8',
          mainClip: 'rgba(56,189,248,0.22)',
          mainBorder: '#38bdf8',
          mainText: '#e0f2fe',
          subClip: 'rgba(244,114,182,0.22)',
          subBorder: '#f472b6',
          subText: '#fce7f3',
          omegaMain: '#22d3ee',
          omegaSub: '#fbbf24',
          fast: '#fb923c',
          slow: '#a78bfa',
          playhead: '#ef4444',
          clock: '#22c55e',
          cutBg: 'rgba(251,191,36,0.20)',
          cutBorder: '#fbbf24',
        };

    const sub = activeSub();
    hitBoxes = [];

    // Background & dynamically scaled lanes
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = pal.rulerBg;
    ctx.fillRect(0, 0, W, layout.rulerH);
    ctx.fillStyle = pal.laneBg;
    ctx.fillRect(0, layout.mainTop, W, layout.mainH);
    ctx.fillRect(0, layout.subTop, W, layout.subH);

    // Ruler ticks
    const span = Math.max(1, viewMax - viewMin);
    const tickCount = Math.max(5, Math.min(12, Math.floor(W / 115)));
    ctx.font = '11px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= tickCount; i++) {
      const f = i / tickCount;
      const st = viewMin + f * span;
      const x = f * W;
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, layout.rulerH);
      ctx.lineTo(x, H);
      ctx.stroke();

      const mOrig = sToM(st).realTick;
      const lbl = fmtDate(mOrig, primaryOrigin, span >= 120 * MINUTES_PER_DAY);
      ctx.fillStyle = pal.muted;
      ctx.textAlign = i === 0 ? 'left' : i === tickCount ? 'right' : 'center';
      ctx.fillText(lbl, i === 0 ? x + 4 : i === tickCount ? x - 4 : x, layout.rulerH * 0.5);
    }

    // Track divider lines
    ctx.strokeStyle = pal.laneBorder;
    ctx.beginPath();
    ctx.moveTo(0, layout.rulerH); ctx.lineTo(W, layout.rulerH);
    ctx.moveTo(0, layout.mainTop + layout.mainH); ctx.lineTo(W, layout.mainTop + layout.mainH);
    ctx.moveTo(0, layout.subTop); ctx.lineTo(W, layout.subTop);
    ctx.moveTo(0, layout.subTop + layout.subH); ctx.lineTo(W, layout.subTop + layout.subH);
    ctx.stroke();

    const boxesOverlap = (
      ax: number, ay: number, aw: number, ah: number,
      list: readonly { x: number; y: number; w: number; h: number }[],
      pad = 3,
    ): boolean => {
      for (const b of list) {
        if (ax < b.x + b.w + pad && ax + aw + pad > b.x && ay < b.y + b.h + pad && ay + ah + pad > b.y) {
          return true;
        }
      }
      return false;
    };

    // Helper to draw a track's clips, segments, inline gap fold buttons, and collision-free outlier pill
    const drawTrack = (
      track: 'main' | 'sub',
      topY: number,
      laneH: number,
      outsideBandY: number,
      clusters: readonly WorldEraCluster[],
      outliers: readonly WorldSparseOutlier[],
      segs: readonly ConvergenceTimeSegment[],
      origin: OriginDate | null,
      toStageFn: (t: number) => number,
      fillCol: string,
      borderCol: string,
      textCol: string,
      omegaCol: string,
      allowSegUi: boolean,
    ) => {
      const drawnClipBoxes: Array<{ x: number; y: number; w: number; h: number }> = [];
      const drawnBadgeBoxes: Array<{ x: number; y: number; w: number; h: number }> = [];
      const clipPadY = Math.min(14, Math.max(7, Math.round(laneH * 0.1)));

      // 1. Era clips (strictly dense clusters — ZERO fake 2,000-year solid bars!)
      for (const c of clusters) {
        const sx0 = stageToX(toStageFn(c.startTick), W);
        const sx1 = stageToX(toStageFn(c.endTick), W);
        if (sx1 < -20 || sx0 > W + 20) continue;
        const x = Math.max(2, sx0);
        const w = Math.max(10, Math.min(W - 4, sx1) - x);
        const y = topY + clipPadY;
        const h = Math.max(28, laneH - clipPadY * 2);
        roundRectPath(ctx, x, y, w, h, 7);
        ctx.fillStyle = fillCol;
        ctx.fill();
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1.35;
        ctx.stroke();

        if (w >= 44) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(x + 4, y, w - 8, h);
          ctx.clip();
          const spacious = h >= 82;
          ctx.fillStyle = textCol;
          ctx.font = spacious
            ? '600 12.5px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif'
            : '600 11.5px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          const titleChars = Math.max(4, Math.floor((w - 14) / (spacious ? 11.5 : 10.8)));
          ctx.fillText(trunc(c.repEventTitle, titleChars), x + 7, y + h * (spacious ? 0.30 : 0.36));
          ctx.fillStyle = pal.muted;
          ctx.font = spacious
            ? '11px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif'
            : '10px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
          const subLine = spacious && w >= 120
            ? `${fmtDate(c.startTick, origin, true)} ～ ${fmtDate(c.endTick, origin, true)}`
            : w >= 86
              ? `${fmtDate(c.startTick, origin, true)} · ${c.eventCount}`
              : fmtDate(c.startTick, origin, true);
          ctx.fillText(subLine, x + 7, y + h * (spacious ? 0.56 : 0.72));
          if (spacious && w >= 120) {
            ctx.fillText(tr(`${c.eventCount} 条事件`, `${c.eventCount} events`), x + 7, y + h * 0.78);
          } else if (spacious && w < 86) {
            ctx.fillText(tr(`${c.eventCount}条`, `${c.eventCount}`), x + 7, y + h * 0.78);
          }
          ctx.restore();
        }
        drawnClipBoxes.push({ x, y, w, h });
        hitBoxes.push({ kind: 'clip', track, x, y, w, h, startOrig: c.startTick, endOrig: c.endTick, cluster: c });
      }

      // 2. Active TimeSegments (Ω folds & local rate segments) with roomy clickable removal badges
      if (allowSegUi) {
        for (const seg of segs) {
          const sx0 = stageToX(toStageFn(seg.startTick), W);
          const sx1 = stageToX(toStageFn(seg.endTick), W);
          if (sx1 < -20 || sx0 > W + 20) continue;
          const x = Math.max(2, sx0);
          const w = Math.max(16, Math.min(W - 4, sx1) - x);
          const segCol = seg.kind === 'omega' ? omegaCol : ((seg.rate ?? 1) > 1 ? pal.fast : pal.slow);

          ctx.save();
          roundRectPath(ctx, x, topY + 5, w, laneH - 10, 6);
          ctx.fillStyle = seg.kind === 'omega'
            ? (light ? 'rgba(8,145,178,0.14)' : 'rgba(34,211,238,0.14)')
            : ((seg.rate ?? 1) > 1
                ? (light ? 'rgba(234,88,12,0.15)' : 'rgba(251,146,60,0.16)')
                : (light ? 'rgba(124,58,237,0.15)' : 'rgba(167,139,250,0.16)'));
          ctx.fill();
          ctx.setLineDash(seg.kind === 'omega' ? [4, 3] : [2, 2]);
          ctx.strokeStyle = segCol;
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.restore();

          // Clickable remove badge (+18px horizontal breathing room!)
          const badgeTxt = seg.kind === 'omega'
            ? `Ω ${fmtDur(seg.endTick - seg.startTick)} ×`
            : `${(seg.rate ?? 1) > 1 ? '⚡' : '🐢'} ${fmtRate(seg.rate ?? 1)} ×`;
          ctx.font = '700 10.5px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
          const bw = ctx.measureText(badgeTxt).width + 18;
          const bh = 20;
          const bx = Math.max(4, Math.min(W - bw - 4, x + w * 0.5 - bw * 0.5));
          const by = topY + 7;
          roundRectPath(ctx, bx, by, bw, bh, 10);
          ctx.fillStyle = segCol;
          ctx.fill();
          ctx.fillStyle = light ? '#ffffff' : '#0b1220';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(badgeTxt, bx + bw * 0.5, by + bh * 0.5 + 0.5);
          drawnBadgeBoxes.push({ x: bx, y: by, w: bw, h: bh });
          hitBoxes.push({ kind: 'remove_seg', track, x: bx, y: by, w: bw, h: bh, segId: seg.id, label: badgeTxt });
        }

        // 3. Inline gap-fold buttons on long gaps (> 120d) — HIDDEN while cutMode === true!
        if (!cutMode && clusters.length >= 2) {
          for (let i = 0; i < clusters.length - 1; i++) {
            const gStart = clusters[i].endTick;
            const gEnd = clusters[i + 1].startTick;
            if (gEnd - gStart <= MIN_GAP_FOLD_MIN) continue;
            const foldS = gStart + 3 * MINUTES_PER_DAY;
            const foldE = gEnd - 3 * MINUTES_PER_DAY;
            if (foldE - foldS < 60 * MINUTES_PER_DAY) continue;
            if (segs.some((s) => !(s.endTick <= foldS || s.startTick >= foldE))) continue;
            const gx0 = stageToX(toStageFn(gStart), W);
            const gx1 = stageToX(toStageFn(gEnd), W);
            if (gx1 - gx0 < 84 || gx1 < 20 || gx0 > W - 20) continue;
            const btnTxt = tr(`✂ 折空白 → Ω (${fmtDur(gEnd - gStart)})`, `✂ Fold → Ω (${fmtDur(gEnd - gStart)})`);
            ctx.font = '600 10.5px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
            const bw = Math.min(gx1 - gx0 - 8, ctx.measureText(btnTxt).width + 18);
            if (bw < 64) continue;
            const bh = 22;
            const bx = (gx0 + gx1 - bw) * 0.5;
            const by = topY + (laneH - bh) * 0.5;
            roundRectPath(ctx, bx, by, bw, bh, 11);
            ctx.fillStyle = light ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.92)';
            ctx.fill();
            ctx.strokeStyle = omegaCol;
            ctx.lineWidth = 1.25;
            ctx.stroke();
            ctx.fillStyle = omegaCol;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(trunc(btnTxt, Math.floor(bw / 8.5)), bx + bw * 0.5, by + bh * 0.5 + 0.5);
            drawnBadgeBoxes.push({ x: bx, y: by, w: bw, h: bh });
            hitBoxes.push({ kind: 'fold_gap', track, x: bx, y: by, w: bw, h: bh, startOrig: foldS, endOrig: foldE });
          }
        }
      }

      // 4. Sparse ancient outliers: discrete dots + collision-free pill (NEVER covers clip titles/subtitles!)
      let leftOffscreenCount = 0;
      for (const out of outliers) {
        const sx = stageToX(toStageFn(out.tick), W);
        if (sx < 8) {
          leftOffscreenCount++;
          continue;
        }
        if (sx > W - 6) continue;
        ctx.beginPath();
        ctx.arc(sx, topY + laneH * 0.5, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = borderCol;
        ctx.fill();
        ctx.strokeStyle = pal.bg;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      if (leftOffscreenCount > 0) {
        const pillText = tr(`← 远古零星记载 (${leftOffscreenCount}条)`, `← Ancient notes (${leftOffscreenCount})`);
        ctx.font = '600 10px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
        const pw = ctx.measureText(pillText).width + 16;
        const phInLane = 18;
        const inLaneCandidates = [
          { x: 6, y: topY + 6, w: pw, h: phInLane },
          { x: 6, y: topY + laneH - phInLane - 6, w: pw, h: phInLane },
          { x: Math.max(6, W - pw - 26), y: topY + 6, w: pw, h: phInLane },
        ];
        let chosen: { x: number; y: number; w: number; h: number } | null = null;
        for (const cand of inLaneCandidates) {
          if (cand.x + cand.w <= W - 4 && !boxesOverlap(cand.x, cand.y, cand.w, cand.h, drawnClipBoxes) && !boxesOverlap(cand.x, cand.y, cand.w, cand.h, drawnBadgeBoxes)) {
            chosen = cand;
            break;
          }
        }
        // Fallback: compact pill inside the dedicated outside-bottom gutter (guaranteed 0 overlap with clips!)
        if (!chosen) {
          chosen = { x: 6, y: outsideBandY, w: pw, h: 14 };
        }
        if (boxesOverlap(chosen.x, chosen.y, chosen.w, chosen.h, drawnClipBoxes, 0)) {
          lastOutlierPillOverlap = true;
        }
        roundRectPath(ctx, chosen.x, chosen.y, chosen.w, chosen.h, chosen.h * 0.5);
        ctx.fillStyle = light ? 'rgba(241,245,249,0.96)' : 'rgba(15,23,42,0.94)';
        ctx.fill();
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = textCol;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(pillText, chosen.x + 8, chosen.y + chosen.h * 0.5 + 0.5);
        hitBoxes.push({ kind: 'outlier_pill', track, x: chosen.x, y: chosen.y, w: chosen.w, h: chosen.h });
      }
    };

    drawTrack(
      'main', layout.mainTop, layout.mainH, layout.mainOutlierBandY,
      primaryAnalysis.clusters, primaryAnalysis.sparseOutliers, mainSegments,
      primaryOrigin, mToS,
      pal.mainClip, pal.mainBorder, pal.mainText, pal.omegaMain,
      true,
    );
    drawTrack(
      'sub', layout.subTop, layout.subH, layout.subOutlierBandY,
      sub.analysis.clusters, sub.analysis.sparseOutliers,
      sub.linkKind === 'full_merge' ? [] : sub.segments,
      sub.origin, (t) => subToS(t, sub),
      pal.subClip, pal.subBorder, pal.subText, pal.omegaSub,
      sub.linkKind !== 'full_merge',
    );

    // Right-edge global speed handle on secondary track (ONLY when linkKind !== 'full_merge' and not in cutMode!)
    if (!cutMode && sub.linkKind !== 'full_merge' && sub.events.length > 0) {
      const rightOrig = sub.denseEnd;
      const rx = stageToX(subToS(rightOrig, sub), W);
      if (rx >= 16 && rx <= W - 6) {
        const hx = Math.max(8, Math.min(W - 14, rx - 5));
        const hy = layout.subTop + 12;
        const hh = Math.max(24, layout.subH - 24);
        roundRectPath(ctx, hx, hy, 10, hh, 4);
        ctx.fillStyle = pal.fast;
        ctx.fill();
        ctx.strokeStyle = pal.bg;
        ctx.lineWidth = 1;
        ctx.stroke();
        hitBoxes.push({ kind: 'rate_handle', track: 'sub', x: hx - 6, y: hy - 4, w: 22, h: hh + 8, endOrig: rightOrig });
      }
    }

    // PR-style Persistent I -> O Selection Box + Draggable I / O Handles
    if (cutMode && cutDraft.startOrig !== null) {
      const toS = cutDraft.track === 'main' ? mToS : (t: number) => subToS(t, sub);
      const topY = cutDraft.track === 'main' ? layout.mainTop : layout.subTop;
      const laneH = cutDraft.track === 'main' ? layout.mainH : layout.subH;
      const xIn = stageToX(toS(cutDraft.startOrig), W);

      if (cutDraft.endOrig !== null) {
        const xOut = stageToX(toS(cutDraft.endOrig), W);
        const x0 = Math.min(xIn, xOut);
        const x1 = Math.max(xIn, xOut);
        ctx.fillStyle = pal.cutBg;
        ctx.fillRect(x0, topY + 2, Math.max(2, x1 - x0), laneH - 4);
        ctx.strokeStyle = pal.cutBorder;
        ctx.lineWidth = 2;
        ctx.strokeRect(x0, topY + 2, Math.max(2, x1 - x0), laneH - 4);

        const drawHandle = (hx: number, tag: 'I' | 'O', kind: 'cut_handle_in' | 'cut_handle_out') => {
          roundRectPath(ctx, hx - 9, topY + 2, 18, 18, 4);
          ctx.fillStyle = pal.cutBorder;
          ctx.fill();
          ctx.fillStyle = '#0b1220';
          ctx.font = '700 11px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(tag, hx, topY + 11.5);
          hitBoxes.push({ kind, track: cutDraft.track, x: hx - 12, y: topY, w: 24, h: laneH });
        };
        drawHandle(xIn, 'I', 'cut_handle_in');
        drawHandle(xOut, 'O', 'cut_handle_out');
      } else {
        ctx.strokeStyle = pal.cutBorder;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(xIn, topY + 2);
        ctx.lineTo(xIn, topY + laneH - 2);
        ctx.stroke();
        roundRectPath(ctx, xIn - 9, topY + 2, 18, 18, 4);
        ctx.fillStyle = pal.cutBorder;
        ctx.fill();
        ctx.fillStyle = '#0b1220';
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('I', xIn, topY + 11.5);
      }
    }

    // Current story clock green vertical marker (always fixed at clockTick!)
    const clockX = stageToX(clockTick, W);
    if (clockX >= 0 && clockX <= W) {
      ctx.save();
      ctx.strokeStyle = pal.clock;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(clockX, layout.rulerH);
      ctx.lineTo(clockX, H);
      ctx.stroke();
      ctx.restore();
    }

    // Pinned Red Playhead
    const phX = stageToX(playheadStage, W);
    if (phX >= -2 && phX <= W + 2) {
      ctx.strokeStyle = pal.playhead;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(phX, 0);
      ctx.lineTo(phX, H);
      ctx.stroke();

      ctx.fillStyle = pal.playhead;
      ctx.beginPath();
      ctx.moveTo(phX - 7, 0);
      ctx.lineTo(phX + 7, 0);
      ctx.lineTo(phX + 7, 10);
      ctx.lineTo(phX, 18);
      ctx.lineTo(phX - 7, 10);
      ctx.closePath();
      ctx.fill();
    }
  }

  // --- Synchronized Live 3D Conduit Preview Strip ---
  function drawPipePreview(): void {
    const rect = pipeCanvas.getBoundingClientRect();
    const W = Math.max(320, Math.floor(rect.width || 1100));
    const H = Math.max(96, Math.floor(rect.height || 104));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (pipeCanvas.width !== Math.round(W * dpr) || pipeCanvas.height !== Math.round(H * dpr)) {
      pipeCanvas.width = Math.round(W * dpr);
      pipeCanvas.height = Math.round(H * dpr);
    }
    const ctx = pipeCanvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const light = isLightTheme();
    const sub = activeSub();
    const isMerged = sub.linkKind === 'full_merge';

    ctx.fillStyle = light ? '#f1f5f9' : '#080e1a';
    ctx.fillRect(0, 0, W, H);

    const yMainBase = isMerged ? H * 0.5 : H * 0.34;
    const ySubBase = isMerged ? H * 0.5 : H * 0.68;

    const evalTrackY = (
      x: number,
      baseY: number,
      dir: -1 | 1,
      sToFn: (stageTick: number) => ReturnType<typeof sToM>,
    ): { y: number; seg: ConvergenceTimeSegment | null } => {
      const st = xToStage(x, W);
      const info = sToFn(st);
      if (info.inSegment?.kind === 'omega') {
        const s = Math.sin(info.segmentT * Math.PI);
        const arch = Math.pow(Math.max(0, s), 0.72) * 24;
        return { y: baseY + dir * arch, seg: info.inSegment };
      }
      return { y: baseY, seg: info.inSegment };
    };

    const drawConduitLine = (
      baseY: number,
      dir: -1 | 1,
      sToFn: (stageTick: number) => ReturnType<typeof sToM>,
      toStageFn: (origTick: number) => number,
      segs: readonly ConvergenceTimeSegment[],
      baseCol: string,
      omegaCol: string,
      hoopCol: string,
    ) => {
      const omegaRects = segs
        .filter((s) => s.kind === 'omega')
        .map((s) => {
          const sx0 = stageToX(toStageFn(s.startTick), W);
          const sx1 = stageToX(toStageFn(s.endTick), W);
          const midX = (sx0 + sx1) * 0.5;
          const halfW = Math.max(20, Math.min(64, Math.abs(sx1 - sx0) * 0.5));
          return { x0: midX - halfW, x1: midX + halfW, midX, halfW, seg: s };
        })
        .filter((r) => r.x1 >= -10 && r.x0 <= W + 10);

      const archYAt = (x: number): { y: number; inOmega: boolean; seg: ConvergenceTimeSegment | null } => {
        for (const r of omegaRects) {
          if (x >= r.x0 && x <= r.x1) {
            const t = (x - r.x0) / Math.max(1, r.x1 - r.x0);
            const arch = Math.pow(Math.max(0, Math.sin(t * Math.PI)), 0.7) * 24;
            return { y: baseY + dir * arch, inOmega: true, seg: r.seg };
          }
        }
        const info = evalTrackY(x, baseY, dir, sToFn);
        return { y: info.y, inOmega: info.seg?.kind === 'omega', seg: info.seg };
      };

      const step = 3;
      // Outer glass body
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.strokeStyle = baseCol;
      ctx.globalAlpha = light ? 0.24 : 0.28;
      ctx.beginPath();
      for (let x = 0; x <= W; x += step) {
        const { y } = archYAt(x);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Luminous core & colored segment overlays
      ctx.globalAlpha = 0.94;
      for (let x = 0; x < W; x += step) {
        const nx = Math.min(W, x + step);
        const a = archYAt(x);
        const b = archYAt(nx);
        const seg = a.seg || b.seg;
        ctx.strokeStyle = a.inOmega || b.inOmega
          ? omegaCol
          : seg?.kind === 'rate'
            ? ((seg.rate ?? 1) > 1 ? (light ? '#ea580c' : '#fb923c') : (light ? '#7c3aed' : '#a78bfa'))
            : hoopCol;
        ctx.lineWidth = a.inOmega || b.inOmega ? 3.6 : seg ? 3.2 : 2.1;
        ctx.beginPath();
        ctx.moveTo(x, a.y);
        ctx.lineTo(nx, b.y);
        ctx.stroke();

        // Speed hoops (dense orange for fast, wide violet for slow)
        if (!a.inOmega && seg?.kind === 'rate') {
          const isFast = (seg.rate ?? 1) > 1;
          const spacing = isFast ? 8 : 20;
          if (x % spacing < step) {
            ctx.strokeStyle = isFast ? (light ? '#ea580c' : '#fb923c') : (light ? '#7c3aed' : '#a78bfa');
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.ellipse(x, a.y, 2.2, 6.2, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }

      // Explicit Ω collar rings; defer Ω badge pills until AFTER playhead so red ring never covers Ω text!
      for (const r of omegaRects) {
        ctx.strokeStyle = omegaCol;
        ctx.lineWidth = 1.8;
        ctx.globalAlpha = 0.95;
        for (const cx of [r.x0, r.x1]) {
          ctx.beginPath();
          ctx.ellipse(cx, baseY, 2.5, 6.5, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        deferredOmegaBadges.push({ x0: r.x0, x1: r.x1, midX: r.midX, baseY, dir, omegaCol });
      }
      ctx.globalAlpha = 1;
      return archYAt;
    };

    const deferredOmegaBadges: Array<{ x0: number; x1: number; midX: number; baseY: number; dir: -1 | 1; omegaCol: string }> = [];
    let mainYAt: (x: number) => { y: number };
    let subYAt: ((x: number) => { y: number }) | null = null;
    if (isMerged) {
      mainYAt = drawConduitLine(yMainBase, -1, sToM, mToS, mainSegments, '#818cf8', light ? '#0891b2' : '#22d3ee', '#a5b4fc');
    } else {
      mainYAt = drawConduitLine(yMainBase, -1, sToM, mToS, mainSegments, '#38bdf8', light ? '#0891b2' : '#22d3ee', '#38bdf8');
      subYAt = drawConduitLine(
        ySubBase,
        1,
        (st) => sToSub(st, sub),
        (t) => subToS(t, sub),
        sub.segments,
        sub.colorHex || '#f472b6',
        light ? '#d97706' : '#fbbf24',
        sub.colorHex || '#f472b6',
      );
    }

    // Playhead ring gliding smoothly along both conduits (including over Ω arches!)
    const phX = stageToX(playheadStage, W);
    if (phX >= 0 && phX <= W) {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(phX, 4);
      ctx.lineTo(phX, H - 4);
      ctx.stroke();

      const drawPhRing = (py: number) => {
        ctx.beginPath();
        ctx.arc(phX, py, 6.5, 0, Math.PI * 2);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      };
      drawPhRing(mainYAt(phX).y);
      if (subYAt) {
        drawPhRing(subYAt(phX).y);
      }
    }

    // Draw Ω pills ON TOP of playhead, side-offsetting automatically whenever playhead approaches the arch!
    for (const b of deferredOmegaBadges) {
      const nearPlayhead = Math.abs(phX - b.midX) < 22;
      const lx = nearPlayhead
        ? (phX <= b.midX ? Math.min(W - 14, b.x1 + 12) : Math.max(14, b.x0 - 12))
        : b.midX;
      const ly = Math.max(10, Math.min(H - 10, b.baseY + b.dir * (nearPlayhead ? 16 : 12)));
      const pw = 16;
      const ph = 14;
      roundRectPath(ctx, lx - pw * 0.5, ly - ph * 0.5, pw, ph, 7);
      ctx.fillStyle = light ? '#ffffff' : '#0b1220';
      ctx.fill();
      ctx.strokeStyle = b.omegaCol;
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.fillStyle = b.omegaCol;
      ctx.font = '700 9.5px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Ω', lx, ly + 0.5);
    }
  }

  function refreshAll(monOpts?: { recenterMain?: boolean; recenterSub?: boolean }): void {
    renderTopControls();
    renderMonitors(monOpts);
    updateHScrollThumb();
    drawTimeline();
    drawPipePreview();
  }

  // --- Pointer / Wheel / Keyboard Interactions ---
  function findHitBox(mx: number, my: number): CanvasHitBox | null {
    // Priority: handles & badges & fold buttons over underlying clips
    for (let i = hitBoxes.length - 1; i >= 0; i--) {
      const b = hitBoxes[i];
      if (b.kind === 'clip') continue;
      if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) return b;
    }
    for (let i = hitBoxes.length - 1; i >= 0; i--) {
      const b = hitBoxes[i];
      if (b.kind !== 'clip') continue;
      if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) return b;
    }
    return null;
  }

  function snapSubAnchor(rawAnchorStage: number, sub: NleSubState, W: number): { value: number; snapped: boolean } {
    if (!magnetOn || altDown) return { value: rawAnchorStage, snapped: false };
    const snapPx = 10;
    const snapTicks = (snapPx / Math.max(1, W)) * (viewMax - viewMin);
    const targets: number[] = [clockTick, playheadStage];
    for (const c of primaryAnalysis.clusters) {
      targets.push(mToS(c.startTick), mToS(c.endTick));
    }
    const delta = rawAnchorStage - sub.anchorStage;
    const testPoints: number[] = [];
    for (const sc of sub.analysis.clusters) {
      testPoints.push(subToS(sc.startTick, sub) + delta, subToS(sc.endTick, sub) + delta);
    }
    let bestDiff = Infinity;
    let bestAdjust = 0;
    for (const tp of testPoints) {
      for (const tgt of targets) {
        const d = tgt - tp;
        if (Math.abs(d) <= snapTicks && Math.abs(d) < Math.abs(bestDiff)) {
          bestDiff = d;
          bestAdjust = d;
        }
      }
    }
    if (Number.isFinite(bestDiff)) {
      return { value: rawAnchorStage + bestAdjust, snapped: true };
    }
    return { value: rawAnchorStage, snapped: false };
  }

  // Bidirectional auto-loading scroll listeners on both monitors
  mainListEl.addEventListener('scroll', () => handleMonitorScroll('main'), { passive: true });
  subListEl.addEventListener('scroll', () => handleMonitorScroll('sub'), { passive: true });

  // Instant search inputs (debounced 120ms, immediate on Enter / clear)
  const bindSearchInput = (track: 'main' | 'sub', inputEl: HTMLInputElement, clearEl: HTMLButtonElement) => {
    const state = track === 'main' ? mainMonState : subMonState;
    inputEl.addEventListener('input', () => {
      clearEl.hidden = inputEl.value.length === 0;
      if (state.debounceTimer) clearTimeout(state.debounceTimer);
      state.debounceTimer = setTimeout(() => {
        state.debounceTimer = null;
        if (dialog.isConnected) applyMonitorSearch(track, inputEl.value);
      }, 120);
    });
    inputEl.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        if (state.debounceTimer) {
          clearTimeout(state.debounceTimer);
          state.debounceTimer = null;
        }
        applyMonitorSearch(track, inputEl.value);
      } else if (ev.key === 'Escape' && inputEl.value.length > 0) {
        ev.preventDefault();
        ev.stopPropagation();
        if (state.debounceTimer) {
          clearTimeout(state.debounceTimer);
          state.debounceTimer = null;
        }
        inputEl.value = '';
        applyMonitorSearch(track, '');
      }
    });
    clearEl.addEventListener('click', () => {
      if (state.debounceTimer) {
        clearTimeout(state.debounceTimer);
        state.debounceTimer = null;
      }
      inputEl.value = '';
      applyMonitorSearch(track, '');
      inputEl.focus();
    });
  };
  bindSearchInput('main', mainSearchInput, mainSearchClear);
  bindSearchInput('sub', subSearchInput, subSearchClear);

  // Draggable vertical splitter between monitors and timeline (double-click resets default)
  splitterEl.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    const tgt = ev.target as HTMLElement | null;
    if (tgt?.closest('[data-nle-act="toggle-monitors"]')) return;
    ev.preventDefault();
    const curH = monitorsCollapsed
      ? MON_MIN_HEIGHT
      : Math.max(MON_MIN_HEIGHT, Math.round(monitorsEl.getBoundingClientRect().height || 240));
    activeDrag = {
      kind: 'splitter',
      pointerId: ev.pointerId,
      startY: ev.clientY,
      startHeight: curH,
      wasCollapsed: monitorsCollapsed,
      moved: false,
    };
    try { splitterEl.setPointerCapture?.(ev.pointerId); } catch { /* ignore */ }
  });

  splitterEl.addEventListener('dblclick', (ev) => {
    const tgt = ev.target as HTMLElement | null;
    if (tgt?.closest('[data-nle-act="toggle-monitors"]')) return;
    customMonitorHeightPx = null;
    monitorsCollapsed = false;
    saveMonitorLayoutPref(null, false);
    applyMonitorLayout(true);
    setStatus(tr('已重置事件框与时间轴的默认高度比例。', 'Reset monitor/timeline split height to default.'));
  });

  splitterEl.addEventListener('keydown', (ev) => {
    if (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown') return;
    ev.preventDefault();
    const curH = monitorsCollapsed
      ? MON_MIN_HEIGHT
      : Math.round(monitorsEl.getBoundingClientRect().height || customMonitorHeightPx || 240);
    monitorsCollapsed = false;
    customMonitorHeightPx = Math.max(MON_MIN_HEIGHT, Math.min(maxMonitorHeightPx(), curH + (ev.key === 'ArrowDown' ? 24 : -24)));
    saveMonitorLayoutPref(customMonitorHeightPx, false);
    applyMonitorLayout(true);
  });

  tlCanvas.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    const rect = tlCanvas.getBoundingClientRect();
    const mx = ev.clientX - rect.left;
    const my = ev.clientY - rect.top;
    const W = Math.max(1, rect.width);
    const layout = getLiveLaneLayout();
    const sub = activeSub();

    // 1. Ruler click/drag -> move playhead
    if (my <= layout.rulerH) {
      playheadStage = xToStage(mx, W);
      activeDrag = { kind: 'playhead', pointerId: ev.pointerId };
      try { tlCanvas.setPointerCapture?.(ev.pointerId); } catch { /* ignore */ }
      renderMonitors({ recenterMain: true, recenterSub: true });
      drawTimeline();
      drawPipePreview();
      return;
    }

    const hit = findHitBox(mx, my);

    // 2. Clickable segment removal badge
    if (hit?.kind === 'remove_seg' && hit.segId) {
      removeSegmentFromTrack(hit.track, hit.segId);
      return;
    }

    // 3. Inline gap fold button (normal mode only)
    if (!cutMode && hit?.kind === 'fold_gap' && hit.startOrig !== undefined && hit.endOrig !== undefined) {
      if (addSegmentToTrack(hit.track, { kind: 'omega', startTick: hit.startOrig, endTick: hit.endOrig })) {
        refreshAll();
      }
      return;
    }

    // 4. Left-edge ancient outlier pill -> jump to Full span
    if (hit?.kind === 'outlier_pill') {
      applyZoomPreset('full');
      refreshAll();
      return;
    }

    // 5. Cut mode interactions (PR I -> O persistent selection box)
    if (cutMode) {
      if (hit?.kind === 'cut_handle_in' || hit?.kind === 'cut_handle_out') {
        activeDrag = {
          kind: 'cut_handle',
          pointerId: ev.pointerId,
          track: hit.track,
          edge: hit.kind === 'cut_handle_in' ? 'in' : 'out',
        };
        try { tlCanvas.setPointerCapture?.(ev.pointerId); } catch { /* ignore */ }
        return;
      }
      const splitY = layout.mainTop + layout.mainH + layout.laneGap * 0.5;
      const track: 'main' | 'sub' = my < splitY ? 'main' : 'sub';
      const stageTick = xToStage(mx, W);
      const origTick = track === 'main' ? sToM(stageTick).realTick : sToSub(stageTick, sub).realTick;

      if (cutDraft.stage === 'has_in' && cutDraft.track === track && cutDraft.startOrig !== null) {
        cutDraft = { track, startOrig: cutDraft.startOrig, endOrig: origTick, stage: 'ready' };
        renderCutBar();
        drawTimeline();
        return;
      }
      cutDraft = { track, startOrig: origTick, endOrig: null, stage: 'has_in' };
      activeDrag = { kind: 'cut_box', pointerId: ev.pointerId, track, startOrig: origTick, moved: false };
      try { tlCanvas.setPointerCapture?.(ev.pointerId); } catch { /* ignore */ }
      renderCutBar();
      drawTimeline();
      return;
    }

    // 6. Right-edge global rate handle
    if (hit?.kind === 'rate_handle' && sub.linkKind !== 'full_merge') {
      const pivotSubReal = sToSub(clockTick, sub).realTick;
      activeDrag = {
        kind: 'global_rate',
        pointerId: ev.pointerId,
        startX: mx,
        startRate: sub.timeRate,
        pivotSubReal,
        rightOrig: hit.endOrig ?? sub.denseEnd,
        moved: false,
      };
      try { tlCanvas.setPointerCapture?.(ev.pointerId); } catch { /* ignore */ }
      return;
    }

    // 7. Secondary track drag to shift alignment (or light click < 5px moves playhead)
    if (my >= layout.subTop - 4 && my <= layout.subTop + layout.subH + 6 && my > layout.mainTop + layout.mainH + 2) {
      activeDrag = {
        kind: 'sub_shift',
        pointerId: ev.pointerId,
        startX: mx,
        startAnchorStage: sub.anchorStage,
        moved: false,
        snapped: false,
      };
      try { tlCanvas.setPointerCapture?.(ev.pointerId); } catch { /* ignore */ }
      return;
    }

    // 8. Main track light click -> move playhead (NEVER moves on hover!)
    if (my >= layout.mainTop && my <= layout.mainTop + layout.mainH) {
      playheadStage = xToStage(mx, W);
      renderMonitors({ recenterMain: true, recenterSub: true });
      drawTimeline();
      drawPipePreview();
    }
  });

  // Double-click any era clip in cut mode -> instantly selects entire clip!
  tlCanvas.addEventListener('dblclick', (ev) => {
    const rect = tlCanvas.getBoundingClientRect();
    const mx = ev.clientX - rect.left;
    const my = ev.clientY - rect.top;
    const hit = findHitBox(mx, my);
    if (hit?.kind === 'clip' && hit.startOrig !== undefined && hit.endOrig !== undefined) {
      if (!cutMode) {
        cutMode = true;
      }
      cutDraft = {
        track: hit.track,
        startOrig: hit.startOrig,
        endOrig: Math.max(hit.startOrig + MINUTES_PER_DAY, hit.endOrig),
        stage: 'ready',
      };
      renderTopControls();
      drawTimeline();
    }
  });

  tlCanvas.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const rect = tlCanvas.getBoundingClientRect();
    const mx = ev.clientX - rect.left;
    const W = Math.max(1, rect.width);
    const anchorStage = xToStage(mx, W);
    zoomAroundStage(ev.deltaY < 0 ? 0.8 : 1.25, anchorStage);
    updateHScrollThumb();
    drawTimeline();
    drawPipePreview();
  }, { passive: false });

  hscrollEl.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    const rect = hscrollEl.getBoundingClientRect();
    activeDrag = {
      kind: 'hscroll',
      pointerId: ev.pointerId,
      startX: ev.clientX,
      startMin: viewMin,
      span: viewMax - viewMin,
      trackW: Math.max(1, rect.width),
    };
    try { hscrollEl.setPointerCapture?.(ev.pointerId); } catch { /* ignore */ }
  });

  const onWindowPointerMove = (ev: PointerEvent) => {
    const rect = tlCanvas.getBoundingClientRect();
    const mx = ev.clientX - rect.left;
    const my = ev.clientY - rect.top;
    const W = Math.max(1, rect.width);
    const sub = activeSub();

    if (!activeDrag) {
      // Strictly ZERO playhead/monitor drift on hover! Only update cursor hint.
      const layout = getLiveLaneLayout();
      hoverHit = (mx >= 0 && mx <= W && my >= 0 && my <= rect.height) ? findHitBox(mx, my) : null;
      if (hoverHit?.kind === 'rate_handle' || hoverHit?.kind === 'cut_handle_in' || hoverHit?.kind === 'cut_handle_out') {
        tlCanvas.style.cursor = 'ew-resize';
      } else if (hoverHit?.kind === 'fold_gap' || hoverHit?.kind === 'remove_seg' || hoverHit?.kind === 'outlier_pill') {
        tlCanvas.style.cursor = 'pointer';
      } else if (cutMode && my > layout.rulerH) {
        tlCanvas.style.cursor = 'crosshair';
      } else if (my >= layout.subTop - 4 && my <= layout.subTop + layout.subH + 6 && my > layout.mainTop + layout.mainH + 2) {
        tlCanvas.style.cursor = 'grab';
      } else {
        tlCanvas.style.cursor = 'default';
      }
      return;
    }

    if (activeDrag.kind === 'splitter') {
      const dy = ev.clientY - activeDrag.startY;
      if (!activeDrag.moved && Math.abs(dy) < 4) return;
      if (!activeDrag.moved) {
        activeDrag.moved = true;
        splitterEl.classList.add('is-dragging');
        if (activeDrag.wasCollapsed) monitorsCollapsed = false;
      }
      customMonitorHeightPx = Math.max(MON_MIN_HEIGHT, Math.min(maxMonitorHeightPx(), activeDrag.startHeight + dy));
      applyMonitorLayout(true);
      return;
    }

    if (activeDrag.kind === 'playhead') {
      playheadStage = xToStage(Math.max(0, Math.min(W, mx)), W);
      renderMonitors({ recenterMain: true, recenterSub: true });
      drawTimeline();
      drawPipePreview();
      return;
    }

    if (activeDrag.kind === 'sub_shift') {
      const dx = mx - activeDrag.startX;
      if (!activeDrag.moved && Math.abs(dx) < 5) return;
      if (!activeDrag.moved) {
        pushUndo();
        activeDrag.moved = true;
      }
      const deltaStage = (dx / W) * (viewMax - viewMin);
      const rawAnchor = activeDrag.startAnchorStage + deltaStage;
      const snapped = snapSubAnchor(rawAnchor, sub, W);
      sub.anchorStage = snapped.value;
      activeDrag.snapped = snapped.snapped;
      // Viewport viewMin / viewMax STRICTLY LOCKED!
      renderMonitors();
      drawTimeline();
      drawPipePreview();
      return;
    }

    if (activeDrag.kind === 'global_rate') {
      const dx = mx - activeDrag.startX;
      if (!activeDrag.moved && Math.abs(dx) < 4) return;
      if (!activeDrag.moved) {
        pushUndo();
        activeDrag.moved = true;
      }
      const targetStage = xToStage(mx, W);
      const desiredSpan = Math.max(MINUTES_PER_DAY, targetStage - clockTick);
      const rawSpan = Math.max(MINUTES_PER_DAY, activeDrag.rightOrig - activeDrag.pivotSubReal);
      const nextRate = Math.round(computeEffectiveTimeRate(sub.linkKind, rawSpan / desiredSpan) * 20) / 20;
      withClockPivotLocked(sub, () => {
        sub.timeRate = nextRate;
      });
      // Viewport viewMin / viewMax STRICTLY LOCKED!
      renderTopControls();
      renderMonitors();
      drawTimeline();
      drawPipePreview();
      return;
    }

    if (activeDrag.kind === 'cut_box') {
      const st = xToStage(Math.max(0, Math.min(W, mx)), W);
      const orig = activeDrag.track === 'main' ? sToM(st).realTick : sToSub(st, sub).realTick;
      const minDragDelta = Math.max(120, Math.min(MINUTES_PER_DAY, Math.round((viewMax - viewMin) * 0.015)));
      if (Math.abs(orig - activeDrag.startOrig) >= minDragDelta) {
        activeDrag.moved = true;
        cutDraft = { track: activeDrag.track, startOrig: activeDrag.startOrig, endOrig: orig, stage: 'ready' };
        renderCutBar();
        drawTimeline();
      }
      return;
    }

    if (activeDrag.kind === 'cut_handle') {
      const st = xToStage(Math.max(0, Math.min(W, mx)), W);
      const orig = activeDrag.track === 'main' ? sToM(st).realTick : sToSub(st, sub).realTick;
      if (activeDrag.edge === 'in') {
        cutDraft.startOrig = orig;
      } else {
        cutDraft.endOrig = orig;
      }
      cutDraft.stage = 'ready';
      renderCutBar();
      drawTimeline();
      return;
    }

    if (activeDrag.kind === 'hscroll') {
      const full = computeFullStageBounds();
      const total = Math.max(MIN_VIEW_SPAN, full.hi - full.lo);
      const dx = ev.clientX - activeDrag.startX;
      const shift = (dx / activeDrag.trackW) * total;
      viewMin = Math.max(full.lo, Math.min(full.hi - activeDrag.span, activeDrag.startMin + shift));
      viewMax = viewMin + activeDrag.span;
      updateHScrollThumb();
      drawTimeline();
      drawPipePreview();
    }
  };

  const onWindowPointerUp = (ev: PointerEvent) => {
    if (!activeDrag) return;
    const finished = activeDrag;
    activeDrag = null;
    splitterEl.classList.remove('is-dragging');
    try { tlCanvas.releasePointerCapture?.(ev.pointerId); } catch { /* ignore */ }
    try { hscrollEl.releasePointerCapture?.(ev.pointerId); } catch { /* ignore */ }
    try { splitterEl.releasePointerCapture?.(ev.pointerId); } catch { /* ignore */ }

    if (finished.kind === 'splitter') {
      if (finished.moved) {
        saveMonitorLayoutPref(customMonitorHeightPx, monitorsCollapsed);
        applyMonitorLayout(true);
      }
      return;
    }

    if (finished.kind === 'sub_shift' && !finished.moved) {
      // Light click (< 5px) on secondary track -> move playhead cleanly!
      const rect = tlCanvas.getBoundingClientRect();
      const mx = ev.clientX - rect.left;
      playheadStage = xToStage(mx, Math.max(1, rect.width));
      renderMonitors({ recenterMain: true, recenterSub: true });
      drawTimeline();
      drawPipePreview();
      return;
    }
    if (finished.kind === 'sub_shift' && finished.moved) {
      renderTopControls();
      setStatus(finished.snapped
        ? tr('已磁吸对齐副世界轨道（标尺锁死未跳动）。', 'Snapped secondary track (viewport locked).')
        : tr('已更新副世界对齐位置（标尺锁死未跳动）。', 'Updated secondary alignment (viewport locked).'));
    }
  };

  const onWindowKeyDown = (ev: KeyboardEvent) => {
    if (!dialog.isConnected) return;
    const activeTag = (document.activeElement?.tagName || '').toLowerCase();
    const inTextInput = activeTag === 'input' || activeTag === 'textarea';
    if (ev.key === 'Alt') {
      altDown = true;
      magnetBtn.classList.toggle('is-active', false);
      return;
    }
    if (ev.key === 'Escape') {
      if (inTextInput && (document.activeElement as HTMLInputElement)?.value) {
        return;
      }
      ev.preventDefault();
      ev.stopPropagation();
      if (cutMode) {
        cutMode = false;
        cutDraft = { track: 'sub', startOrig: null, endOrig: null, stage: 'idle' };
        renderTopControls();
        drawTimeline();
        return;
      }
      closeDialog();
      return;
    }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
      if (inTextInput) return;
      ev.preventDefault();
      popUndo();
      return;
    }
    if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
      if (inTextInput) return;
      ev.preventDefault();
      const stepDays = ev.shiftKey ? 30 : 1;
      playheadStage += (ev.key === 'ArrowRight' ? 1 : -1) * stepDays * MINUTES_PER_DAY;
      renderMonitors({ recenterMain: true, recenterSub: true });
      drawTimeline();
      drawPipePreview();
    }
  };

  const onWindowKeyUp = (ev: KeyboardEvent) => {
    if (ev.key === 'Alt') {
      altDown = false;
      magnetBtn.classList.toggle('is-active', magnetOn);
    }
  };

  const onWindowResize = () => {
    if (!dialog.isConnected) return;
    applyMonitorLayout(true);
  };

  // --- Delegated Click Handler ---
  dialog.addEventListener('click', (ev) => {
    const target = ev.target as HTMLElement | null;
    if (!target) return;

    const pickSubBtn = target.closest<HTMLButtonElement>('[data-nle-pick-sub]');
    if (pickSubBtn) {
      const nextId = pickSubBtn.dataset.nlePickSub || '';
      if (nextId && nextId !== activeSlotId && subStates.some((s) => s.slotId === nextId)) {
        activeSlotId = nextId;
        cutDraft = { track: 'sub', startOrig: null, endOrig: null, stage: 'idle' };
        refreshAll();
      }
      return;
    }

    const modeBtn = target.closest<HTMLButtonElement>('[data-nle-mode]');
    if (modeBtn) {
      const nextMode = modeBtn.dataset.nleMode as ConvergenceTopology;
      const sub = activeSub();
      if (nextMode !== sub.linkKind) {
        pushUndo();
        withClockPivotLocked(sub, () => {
          sub.linkKind = nextMode;
          if (nextMode === 'full_merge') {
            sub.timeRate = 1;
          } else {
            sub.timeRate = computeEffectiveTimeRate(nextMode, sub.timeRate);
          }
        });
        setStatus(
          nextMode === 'full_merge'
            ? tr('已切换为全面合流：单管严格锁定 1×，副轨 Ω 与局部调速自动禁用。', 'Switched to Full Merge: single tube strictly locked to 1x.')
            : tr('已切换为平行世界通道：支持自由流速与主/副双轨 Ω 折叠。', 'Switched to parallel link: local speeds & Ω arches unlocked.'),
        );
        refreshAll();
      }
      return;
    }

    const rateBtn = target.closest<HTMLButtonElement>('[data-nle-rate]');
    if (rateBtn && !rateBtn.disabled) {
      const sub = activeSub();
      if (sub.linkKind === 'full_merge') return;
      const r = computeEffectiveTimeRate(sub.linkKind, Number(rateBtn.dataset.nleRate));
      pushUndo();
      withClockPivotLocked(sub, () => {
        sub.timeRate = r;
      });
      setStatus(tr(`全局流速已设为 ${fmtRate(r)}（以当前时钟为轴心伸缩，标尺锁死）。`, `Set global rate to ${fmtRate(r)} (viewport locked).`));
      refreshAll();
      return;
    }

    const zoomBtn = target.closest<HTMLButtonElement>('[data-nle-zoom]');
    if (zoomBtn) {
      const z = zoomBtn.dataset.nleZoom;
      if (z === 'focus' || z === 'half' || z === 'month' || z === 'full') {
        applyZoomPreset(z);
      } else if (z === 'in') {
        zoomAroundStage(0.6, playheadStage);
      } else if (z === 'out') {
        zoomAroundStage(1.65, playheadStage);
      }
      updateHScrollThumb();
      drawTimeline();
      drawPipePreview();
      return;
    }

    const eraBtn = target.closest<HTMLButtonElement>('[data-nle-snap-era]');
    if (eraBtn) {
      const sub = activeSub();
      const targetSubTick = Number(eraBtn.dataset.eraTick);
      if (Number.isFinite(targetSubTick)) {
        pushUndo();
        const curStage = subToS(targetSubTick, sub);
        sub.anchorStage += (playheadStage - curStage);
        setStatus(tr('已将该副世界年代吸附对齐至红线位置（标尺锁死未跳动）。', 'Snapped era start to playhead (viewport locked).'));
        refreshAll();
      }
      return;
    }

    const homeBtn = target.closest<HTMLButtonElement>('[data-nle-mon-home]');
    if (homeBtn) {
      const trk = homeBtn.dataset.nleMonHome === 'sub' ? 'sub' : 'main';
      const dom = getMonitorDom(trk);
      if (dom.state.debounceTimer) {
        clearTimeout(dom.state.debounceTimer);
        dom.state.debounceTimer = null;
      }
      if (dom.state.query) {
        dom.state.query = '';
        dom.state.searchMatches = [];
        dom.state.searchLoaded = 0;
        dom.searchInput.value = '';
        dom.searchClear.hidden = true;
        renderMonitorFull(trk, dom.curTick(), true);
      } else {
        renderMonitors(trk === 'main' ? { recenterMain: true } : { recenterSub: true });
      }
      return;
    }

    const jumpBtn = target.closest<HTMLButtonElement>('[data-nle-jump-tick]');
    if (jumpBtn) {
      const tk = Number(jumpBtn.dataset.nleJumpTick);
      const track = jumpBtn.dataset.nleJumpTrack === 'sub' ? 'sub' : 'main';
      if (Number.isFinite(tk)) {
        playheadStage = track === 'main' ? mToS(tk) : subToS(tk, activeSub());
        const curSpan = viewMax - viewMin;
        if (playheadStage < viewMin + curSpan * 0.04 || playheadStage > viewMax - curSpan * 0.04) {
          viewMin = playheadStage - curSpan * 0.5;
          viewMax = playheadStage + curSpan * 0.5;
        }
        // Recenter the opposite monitor cleanly; keep the clicked monitor's scroll / search results intact!
        renderMonitors({
          recenterMain: track === 'sub',
          recenterSub: track === 'main',
        });
        updateHScrollThumb();
        drawTimeline();
        drawPipePreview();
      }
      return;
    }

    const cutOmegaBtn = target.closest<HTMLButtonElement>('[data-nle-cut-apply="omega"]');
    if (cutOmegaBtn && !cutOmegaBtn.disabled && cutDraft.startOrig !== null && cutDraft.endOrig !== null) {
      if (addSegmentToTrack(cutDraft.track, { kind: 'omega', startTick: cutDraft.startOrig, endTick: cutDraft.endOrig })) {
        cutDraft = { track: cutDraft.track, startOrig: null, endOrig: null, stage: 'idle' };
        refreshAll();
      }
      return;
    }

    const cutRateBtn = target.closest<HTMLButtonElement>('[data-nle-cut-rate]');
    if (cutRateBtn && !cutRateBtn.disabled && cutDraft.startOrig !== null && cutDraft.endOrig !== null) {
      const r = Number(cutRateBtn.dataset.nleCutRate);
      if (addSegmentToTrack(cutDraft.track, { kind: 'rate', startTick: cutDraft.startOrig, endTick: cutDraft.endOrig, rate: r })) {
        cutDraft = { track: cutDraft.track, startOrig: null, endOrig: null, stage: 'idle' };
        refreshAll();
      }
      return;
    }

    const actBtn = target.closest<HTMLButtonElement>('[data-nle-act]');
    if (!actBtn) return;
    const act = actBtn.dataset.nleAct;
    if (act === 'close') {
      closeDialog();
    } else if (act === 'toggle-monitors') {
      monitorsCollapsed = !monitorsCollapsed;
      saveMonitorLayoutPref(customMonitorHeightPx, monitorsCollapsed);
      applyMonitorLayout(true);
      setStatus(monitorsCollapsed
        ? tr('已收起事件列表，突出大号 PR 时间轴。', 'Collapsed event monitors to expand timeline.')
        : tr('已展开双侧事件监视器。', 'Expanded dual event monitors.'));
    } else if (act === 'undo') {
      popUndo();
    } else if (act === 'toggle-magnet') {
      magnetOn = !magnetOn;
      renderTopControls();
    } else if (act === 'toggle-cut') {
      cutMode = !cutMode;
      cutDraft = { track: 'sub', startOrig: null, endOrig: null, stage: 'idle' };
      renderTopControls();
      drawTimeline();
    } else if (act === 'cut-clear') {
      cutDraft = { track: cutDraft.track, startOrig: null, endOrig: null, stage: 'idle' };
      renderCutBar();
      drawTimeline();
    } else if (act === 'cut-exit') {
      cutMode = false;
      cutDraft = { track: 'sub', startOrig: null, endOrig: null, stage: 'idle' };
      renderTopControls();
      drawTimeline();
    } else if (act === 'auto-fold') {
      autoFoldLongGaps();
    } else if (act === 'reset') {
      pushUndo();
      mainSegments = initMainSegments.map((s) => ({ ...s }));
      for (const s of subStates) {
        s.linkKind = s.initLinkKind;
        s.timeRate = s.initTimeRate;
        s.anchorStage = s.initAnchorStage;
        s.anchorSubVirt = s.initAnchorSubVirt;
        s.segments = s.initSegments.map((seg) => ({ ...seg }));
      }
      cutDraft = { track: 'sub', startOrig: null, endOrig: null, stage: 'idle' };
      setStatus(tr('已恢复到打开工作台时的初始对齐状态。', 'Reset to initial alignment.'));
      refreshAll();
    } else if (act === 'apply') {
      const finalMainSegs = sanitizeTimeSegments(mainSegments);
      const outSubs: NleSecondaryOutput[] = subStates.map((s) => {
        const effRate = computeEffectiveTimeRate(s.linkKind, s.timeRate);
        const effSegs = s.linkKind === 'full_merge' ? [] : sanitizeTimeSegments(s.segments);
        // Pin exact anchor pair at clockTick (where mainToStage(clockTick) === clockTick!)
        const subOrigAtClock = Math.round(
          stageToSub(clockTick, effSegs, effRate, s.anchorStage, s.anchorSubVirt).realTick,
        );
        return {
          slotId: s.slotId,
          linkKind: s.linkKind,
          timeRate: effRate,
          anchorMainTick: clockTick,
          anchorSubTick: subOrigAtClock,
          segments: effSegs,
        };
      });
      closeDialog();
      opts.onApply({
        mainSegments: finalMainSegs,
        clockTick,
        secondaries: outSubs,
      });
    }
  });

  // Read-only debug & E2E inspection handle
  (dialog as unknown as { __nleDebug?: () => Record<string, unknown> }).__nleDebug = () => {
    const sub = activeSub();
    const monMain = dialog.querySelector<HTMLElement>('[data-nle-monitor="main"]');
    const monSub = dialog.querySelector<HTMLElement>('[data-nle-monitor="sub"]');
    const rMain = monMain?.getBoundingClientRect();
    const rSub = monSub?.getBoundingClientRect();
    const rMonitors = monitorsEl.getBoundingClientRect();
    const tlRect = tlCanvas.getBoundingClientRect();
    const makeMonMetrics = (track: 'main' | 'sub') => {
      const dom = getMonitorDom(track);
      const { state, listEl, events, homeBtn } = dom;
      return {
        total: events.length,
        winStart: state.winStart,
        winEnd: state.winEnd,
        renderedCount: listEl.querySelectorAll('.nle-ev-row').length,
        query: state.query,
        matchCount: state.searchMatches.length,
        searchLoaded: state.searchLoaded,
        scrollTop: Math.round(listEl.scrollTop),
        scrollHeight: Math.round(listEl.scrollHeight),
        clientHeight: Math.round(listEl.clientHeight),
        homeVisible: !homeBtn.hidden,
      };
    };
    return {
      viewMin,
      viewMax,
      playheadStage,
      clockTick,
      activeSlotId,
      linkKind: sub.linkKind,
      timeRate: sub.linkKind === 'full_merge' ? 1 : sub.timeRate,
      mainSegments: mainSegments.map((s) => ({ ...s })),
      subSegments: sub.linkKind === 'full_merge' ? [] : sub.segments.map((s) => ({ ...s })),
      cutMode,
      cutDraft: { ...cutDraft },
      inlineFoldCount: hitBoxes.filter((h) => h.kind === 'fold_gap').length,
      mainClusterCount: primaryAnalysis.clusters.length,
      subClusterCount: sub.analysis.clusters.length,
      mainOutlierCount: primaryAnalysis.sparseOutliers.length,
      subOutlierCount: sub.analysis.sparseOutliers.length,
      outlierPillOverlapsClip: lastOutlierPillOverlap,
      monitorsHeight: Math.round(rMonitors.height),
      monitorsCollapsed,
      laneLayout: { ...laneLayout },
      mainMonitor: makeMonMetrics('main'),
      subMonitor: makeMonMetrics('sub'),
      leftMonitorRightX: rMain ? rMain.right : 0,
      rightMonitorLeftX: rSub ? rSub.left : 0,
      leftMonitorWidth: rMain ? rMain.width : 0,
      rightMonitorWidth: rSub ? rSub.width : 0,
      timelineRect: { left: tlRect.left, top: tlRect.top, width: tlRect.width, height: tlRect.height },
      statusText,
      stageToX: (st: number) => stageToX(st, Math.max(1, tlRect.width)),
      mainToStage: (t: number) => mToS(t),
      subToStage: (t: number) => subToS(t, sub),
    };
  };

  let tlResizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    tlResizeObserver = new ResizeObserver(() => {
      if (dialog.isConnected) {
        drawTimeline();
        drawPipePreview();
      }
    });
    tlResizeObserver.observe(tlWrapEl);
  }

  let closed = false;
  const cleanup = () => {
    if (closed) return;
    closed = true;
    if (mainMonState.debounceTimer) { clearTimeout(mainMonState.debounceTimer); mainMonState.debounceTimer = null; }
    if (subMonState.debounceTimer) { clearTimeout(subMonState.debounceTimer); subMonState.debounceTimer = null; }
    if (tlResizeObserver) {
      try { tlResizeObserver.disconnect(); } catch { /* ignore */ }
      tlResizeObserver = null;
    }
    window.removeEventListener('pointermove', onWindowPointerMove);
    window.removeEventListener('pointerup', onWindowPointerUp);
    window.removeEventListener('pointercancel', onWindowPointerUp);
    window.removeEventListener('keydown', onWindowKeyDown, true);
    window.removeEventListener('keyup', onWindowKeyUp, true);
    window.removeEventListener('resize', onWindowResize);
    if (activeNleClose === closeDialog) activeNleClose = null;
  };

  const closeDialog = () => {
    if (closed) return;
    cleanup();
    demoteTopLayer(dialog);
    try { dialog.close?.(); } catch { /* ignore */ }
    dialog.remove();
    priorFocus?.focus?.();
    opts.onClose?.();
  };

  activeNleClose = closeDialog;
  dialog.addEventListener('cancel', (ev) => {
    ev.preventDefault();
    closeDialog();
  });

  window.addEventListener('pointermove', onWindowPointerMove);
  window.addEventListener('pointerup', onWindowPointerUp);
  window.addEventListener('pointercancel', onWindowPointerUp);
  window.addEventListener('keydown', onWindowKeyDown, true);
  window.addEventListener('keyup', onWindowKeyUp, true);
  window.addEventListener('resize', onWindowResize);

  document.body.appendChild(dialog);
  try {
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  } catch {
    dialog.setAttribute('open', '');
  }
  promoteTopLayer(dialog, { reappendFallback: true });

  applyMonitorLayout(false);
  setStatus(tr('红线默认钉定：点击顶部标尺或轨道移动红线，拖副轨或点「✂ 选区 Ω / 分段调速」精调。', 'Playhead pinned: click ruler/tracks to move, drag secondary track or use I/O selection tool.'));
  refreshAll({ recenterMain: true, recenterSub: true });
  // Re-measure once after layout paint so HiDPI canvas fits full viewport cleanly & monitors center accurately
  requestAnimationFrame(() => {
    if (dialog.isConnected) {
      centerRowInMonitor(mainListEl, findNearestIndex(primaryEvents, sToM(playheadStage).realTick));
      centerRowInMonitor(subListEl, findNearestIndex(activeSub().events, sToSub(playheadStage, activeSub()).realTick));
      updateMonitorMetaUi('main', sToM(playheadStage).realTick);
      updateMonitorMetaUi('sub', sToSub(playheadStage, activeSub()).realTick);
      drawTimeline();
      drawPipePreview();
    }
  });

  return dialog;
}
