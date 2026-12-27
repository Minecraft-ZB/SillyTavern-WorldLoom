import {openTasks} from './task-center';
import {taskAttention} from './page-tasks';
import { offlineNow, recoveryNotice } from './recovery-view';
import { blindPack, maintenance, packAdvice, pinMaintenance } from './maintenance';
import { pageRecovery } from './page-recovery';
import {localPanelStore,modelId,panelStore} from './panel-preferences';
import {reviewChannel,reviewModels} from './alignment-channel';
import {reviewBooks} from './alignment-books';
import { openPrompts, activePrompts } from './prompt-ui';
import { savePage, scopeKeys } from './prompt-book';
import { openLoreManager, loadMountedLoreEntries } from './lore-manager';
import { getLoreVariantGroupsForChat, peekCachedLoreVariantGroups, setLoreVariantSelection } from './lore-variant-host';
import { checkAfterBind, openCheckup, leaveCheckup } from './checkup-ui';
import {mountOverview} from './overview';
import {readAssetReference} from './asset-reference';
import { openPlayerIdentity } from './player-identity-ui';
import { openOriginalOrder } from './original-order-ui';
import {openCardBridge} from './card-ui';
import {createGuide,guideKey} from './guide';
import {frame,mappedClock,mappingKey,readCard,guardCardText} from './card-map';
// Small persistent UI: status pill near the composer, settings drawer, binding wizard,
// on-demand inspector (spoilers behind a toggle), per-variant banners and conflict markers.
import { VOICE_KINDS, playerVoice, labelForError, formatUsd, interpretationsFor, baseKey, parseTickLabel, parseDateLabel, parseOriginLabel, formatTick, parseLeapTime, formatLeapTag, temporalStateSignature, DEFAULT_NARRATIVE_PACING, NARRATIVE_PACINGS, normalizePacing, DEFAULT_LIVING_WORLD_MODE, LIVING_WORLD_MODES, normalizeLivingWorldMode, normalizeMindNativeHints, normalizeMindSource, promoteTopLayer, demoteTopLayer, t, setLang, getLang, COPILOT_GUIDE_EN, COPILOT_GUIDE_ZH, GraphPanel, packGraph, createInspector, validatePackText,  detectMultiWorldCardHint, baselineForProfile, currentBackfillProgress, subscribeBackfillProgress, type AnchorOverrideMode, type BackfillProgress, type CanonEngine, type CausalBackfillPreview, type ConvergenceConfig, type HardAnchorPolicy, type LeapMode, type LivingWorldMode, type LoadedPack, type NarrativePacing, type NextDockResult, type Spacetime3DMountApi, type TemporalSummaryView, type WorldbookBaseline, timelineData } from '../../core';
import type { StHost } from './st';
import { diagnosticReport } from '../../core';
import { blindErrorLabel } from './model-issues';
import { ctx, NS, gen, storyMessages, confirmGreetingChange, clearLivingPrompt } from './st';
import { normalizeLivingMode, type LivingMode } from './living-impulse';
import { normalizeAutoHideKeepFloors, scheduleAutoHideSync } from './auto-hide';
import {
  exportLocalFileHonest,
  openPauseResumeFlow,
  openRescueRecoveryWizard,
  openRollbackUpgradeModal,
  openSmartImportFileModal,
  openUnsavedEmergencyModal,
  openVerifiedBackupExportModal,
  runUnifiedUnbindFlow,
  triggerBrowserDownload60s,
  type SaveSafetyUiDeps,
} from './save-safety-ui';
import { chatOnlyWorld } from './world-draft';
import { openingChecks, surveyOpening } from './opening';
import {
  closeUnifiedConsole,
  initUnifiedConsole,
  openUnifiedConsole,
  refreshUnifiedConsoleIfOpen,
  type UnifiedConsoleTab,
} from './console-ui';
export { openUnifiedConsole, closeUnifiedConsole, type UnifiedConsoleTab };
import { detectBindClock, resolveBindClockDefaults, type DetectedBindClock } from './bind-clock';
import { HoraeAdapter } from './horae';
import type { StSettings } from './settings';
import type { WriterLock } from '../browser/lock';
import { primeNotifications, systemNotificationsAvailable } from './notify';
import { listLibrary, loadFromLibrary, removeFromLibrary, type LibraryEntry } from './library';

import { matches, localMemoryScope, memoryBinding, recallLabel, showRecall, monitorCenter, setVectorRecallOpener } from './checkpoint';
import { mountWorkspaceNav, refreshWorkspaceNavs, registerWorkspaceNav, type WorkspaceCurrent, type WorkspaceTarget } from './workspace-nav';
import { closeWorldConvergenceModal, openWorldConvergenceModal } from './world-convergence-ui';
import { openVectorRecallDialog } from './vector-recall-ui';
import { getVectorPreset, normalizeVectorSettings } from './vector-config';
import { getLastVectorTelemetry, subscribeVectorTelemetry } from './vector-recall';
import { openTaskPresetDialog, taskPresetSummary } from './task-preset-ui';
import { normalizeTaskPrePrompt, type TaskPrePromptSettings } from './task-preset';
import {symbol} from './symbol';
import {openWorkshop,leaveWorkshop} from './workshop';
import {openAtlas} from './atlas-ui';
import type {Draft} from './world-draft';
import {openWorldStudio} from './world-studio';
import {applyLocal} from './workshop-session';
import {clearFieldErrors,ensureFeedbackStyle,renderErrorCard,setFieldError} from './ui-feedback';
import {activeWorldProfileId,baseCardKey,cardKey,booksForCard,collectChatWorldNames,collectExtraWorldNames} from './atlas-source';
import {readCardPeriodState,syncWorldProfilesWithFocus,updateCardPeriodState} from './atlas-aliases';
import {openSync} from './atlas-sync';
import {account} from './world-files';
import {readLinks,setLink,membership} from './material-links';
import {mountedBaseline} from './book-delta';
import {linkedBooks,booksDigest,inspectLinks,linkLabel,materialTarget,rememberBinding,scopeNow,sameScope,type MaterialReview} from './material-review';
import {
  DEFAULT_WORLD_PROFILE_ID,
  createProfileInRegistry,
  deriveProfileCardKey,
  formatProfileLabel,
  getCardProfileRegistry,
  listCardProfiles,
  registerMissingProfileInRegistry,
  removeProfileFromRegistry,
  renameProfileInRegistry,
  resolveActiveProfileId,
  saveCardProfileRegistry,
  setLastSelectedProfile,
  type CardWorldProfileRegistry,
} from './world-profiles';
export { t };

/* eslint-disable @typescript-eslint/no-explicit-any */
let E: CanonEngine;
let H: StHost;
/** taskProfileId value for "analysis uses the chat's own connection", chosen explicitly ('' = not chosen yet). */
export const CHAT_PROFILE = '__chat__';
let getSettings: () => StSettings;
let getLock: () => WriterLock | null;
let overview:ReturnType<typeof mountOverview>|undefined;
let guide:ReturnType<typeof createGuide>|undefined;
export function leaveGuide(){
  guide?.cancel();
  document.getElementById('ce-binding')?.remove();
  const wp = document.getElementById('ce-world-profiles') as HTMLDialogElement | null;
  wp?.close?.();
  wp?.remove();
}
export function suggestGuide(){guide?.schedule();}
export function stopSuggestion(){guide?.stop();}
let inspector: ReturnType<typeof createInspector> | null = null;
let graphPanel: GraphPanel | null = null;
let wandObserver: MutationObserver | null = null;
let wandObserverTarget: HTMLElement | null = null;
let unsubVectorTelemetry: (() => void) | undefined;
let resumeStudio: (()=>void) | undefined;
/** A library pack opened for viewing (历史包库 → 查看): shown in the graph without binding it to a chat. */
let packPreview: { label: string; pack: LoadedPack; origin: { y: number; m: number; d: number } | null; text?: string } | null = null;

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

interface ParsedRgb {
  r: number;
  g: number;
  b: number;
  a: number;
}

function parseCssChannel(token: string): number | null {
  const raw = token.trim();
  if (!raw) return null;
  if (raw.endsWith('%')) {
    const pct = Number(raw.slice(0, -1));
    if (!Number.isFinite(pct)) return null;
    return Math.max(0, Math.min(255, (pct / 100) * 255));
  }
  const val = Number(raw);
  if (!Number.isFinite(val)) return null;
  return Math.max(0, Math.min(255, val));
}

function parseCssAlpha(token: string): number | null {
  const raw = token.trim();
  if (!raw) return null;
  if (raw.endsWith('%')) {
    const pct = Number(raw.slice(0, -1));
    if (!Number.isFinite(pct)) return null;
    return Math.max(0, Math.min(1, pct / 100));
  }
  const val = Number(raw);
  if (!Number.isFinite(val)) return null;
  return Math.max(0, Math.min(1, val));
}

function parseCssColor(raw?: string): ParsedRgb | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  if (s.startsWith('#')) {
    const hex = s.slice(1);
    if (/^[0-9a-f]{3}$/.test(hex) || /^[0-9a-f]{4}$/.test(hex)) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      const a = hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : 1;
      return { r, g, b, a };
    }
    if (/^[0-9a-f]{6}$/.test(hex) || /^[0-9a-f]{8}$/.test(hex)) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
      return { r, g, b, a };
    }
    return null;
  }
  const fn = s.match(/^rgba?\(\s*([^)]+)\s*\)$/);
  if (!fn) return null;
  const inner = fn[1].trim();
  let rgbPart = inner;
  let alphaStr: string | undefined;
  if (inner.includes('/')) {
    const slash = inner.split('/');
    if (slash.length !== 2) return null;
    rgbPart = slash[0].trim();
    alphaStr = slash[1].trim();
  }
  const parts = rgbPart.includes(',')
    ? rgbPart.split(',').map((p) => p.trim()).filter(Boolean)
    : rgbPart.split(/\s+/).filter(Boolean);
  if (alphaStr === undefined && parts.length === 4) {
    alphaStr = parts.pop();
  }
  if (parts.length !== 3) return null;
  const r = parseCssChannel(parts[0]);
  const g = parseCssChannel(parts[1]);
  const b = parseCssChannel(parts[2]);
  const a = alphaStr === undefined ? 1 : parseCssAlpha(alphaStr);
  if (r === null || g === null || b === null || a === null) return null;
  return { r, g, b, a };
}

function colorLuminance(c: ParsedRgb): number {
  return 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
}

export function detectHostTheme(opts: { bgColor?: string; textColor?: string; prefersLight?: boolean }): 'light' | 'dark' {
  const bg = parseCssColor(opts.bgColor);
  if (bg && bg.a >= 0.45) {
    const lum = colorLuminance(bg);
    if (lum > 155) return 'light';
    if (lum < 115) return 'dark';
  }
  const txt = parseCssColor(opts.textColor);
  if (txt && txt.a > 0) {
    const lum = colorLuminance(txt);
    if (lum < 105) return 'light';
    if (lum > 155) return 'dark';
  }
  return opts.prefersLight ? 'light' : 'dark';
}

function readCssVar(
  rootStyle: CSSStyleDeclaration | null,
  bodyStyle: CSSStyleDeclaration | null,
  name: string,
): string {
  const fromRoot = rootStyle?.getPropertyValue?.(name)?.trim() || '';
  if (fromRoot) return fromRoot;
  return bodyStyle?.getPropertyValue?.(name)?.trim() || '';
}

let unsubHostTheme: (() => void) | undefined;

export function syncHostTheme(): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'dark';
  const root = document.documentElement;
  if (!root) return 'dark';
  const explicit = (root.getAttribute?.('data-theme') ?? root.dataset?.theme ?? '').trim().toLowerCase();
  let resolved: 'light' | 'dark';
  if (explicit === 'light' || explicit === 'dark') {
    resolved = explicit;
  } else {
    let rootStyle: CSSStyleDeclaration | null = null;
    let bodyStyle: CSSStyleDeclaration | null = null;
    try {
      if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
        rootStyle = window.getComputedStyle(root);
        if (document.body) bodyStyle = window.getComputedStyle(document.body);
      }
    } catch {
      rootStyle = null;
      bodyStyle = null;
    }
    const bgCandidates = [
      readCssVar(rootStyle, bodyStyle, '--SmartThemeBlurTintColor'),
      readCssVar(rootStyle, bodyStyle, '--SmartThemeChatTintColor'),
      bodyStyle?.backgroundColor || bodyStyle?.getPropertyValue?.('background-color') || '',
    ];
    let bgColor: string | undefined;
    for (const cand of bgCandidates) {
      const parsed = parseCssColor(cand);
      if (parsed && parsed.a >= 0.45) {
        bgColor = cand;
        break;
      }
    }
    if (!bgColor) bgColor = bgCandidates.find((c) => Boolean(c && c.trim()));
    const textCandidates = [
      readCssVar(rootStyle, bodyStyle, '--SmartThemeBodyColor'),
      bodyStyle?.color || bodyStyle?.getPropertyValue?.('color') || '',
    ];
    let textColor: string | undefined;
    for (const cand of textCandidates) {
      const parsed = parseCssColor(cand);
      if (parsed && parsed.a > 0) {
        textColor = cand;
        break;
      }
    }
    let prefersLight = false;
    try {
      if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        prefersLight = Boolean(window.matchMedia('(prefers-color-scheme: light)')?.matches);
      }
    } catch {
      prefersLight = false;
    }
    resolved = detectHostTheme({ bgColor, textColor, prefersLight });
  }
  if (root.dataset) root.dataset.ceTheme = resolved;
  else root.setAttribute?.('data-ce-theme', resolved);
  const gp = document.getElementById?.('canon-graph-panel');
  if (gp) {
    if (gp.dataset) gp.dataset.ceTheme = resolved;
    else gp.setAttribute?.('data-ce-theme', resolved);
  }
  return resolved;
}

function installHostThemeSync(): void {
  unsubHostTheme?.();
  unsubHostTheme = undefined;
  syncHostTheme();
  try {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia('(prefers-color-scheme: light)');
    if (!mql) return;
    const onChange = () => { syncHostTheme(); };
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onChange);
      unsubHostTheme = () => { mql.removeEventListener('change', onChange); };
    } else if (typeof mql.addListener === 'function') {
      mql.addListener(onChange);
      unsubHostTheme = () => { mql.removeListener?.(onChange); };
    }
  } catch {
    /* ignore matchMedia subscription failures in stub environments */
  }
}

const PACING_META: Record<NarrativePacing, { zh: string; en: string; descZh: string; descEn: string }> = {
  slow: {
    zh: '细腻慢镜',
    en: 'Slow beat',
    descZh: '逐拍细写动作与对白，保留日常细节与节奏停顿',
    descEn: 'Detailed beat-by-beat pacing with minimal skipping',
  },
  episodic: {
    zh: '剧集节奏',
    en: 'Episodic',
    descZh: '自然走完无后果日常，聚焦关键互动与剧情转折（推荐）',
    descEn: 'Smooth routine inertia to the next hook or decision (recommended)',
  },
  chapter: {
    zh: '章节推进',
    en: 'Chapter',
    descZh: '紧凑衔接多幕与短蒙太奇，更快推进阶段目标',
    descEn: 'Compact montage across uneventful spans toward key beats',
  },
};

function formatDockDelta(deltaMin: number): string {
  const m = Math.max(1, Math.round(deltaMin));
  const days = Math.floor(m / 1440);
  const rem = m % 1440;
  const hours = Math.floor(rem / 60);
  const mins = rem % 60;
  if (days >= 1) return hours > 0 ? `+${days}d ${hours}h` : `+${days}d`;
  if (hours >= 1) return mins > 0 ? `+${hours}h ${mins}m` : `+${hours}h`;
  return `+${mins}m`;
}

function currentPacing(): NarrativePacing {
  return normalizePacing(E?.pacing?.() ?? getSettings?.()?.narrativePacing ?? DEFAULT_NARRATIVE_PACING);
}

function topicBlockCount(): number {
  try {
    return E?.topicBlockCount?.() ?? 0;
  } catch {
    return 0;
  }
}

function openInspectorTab(tabId: string) {
  if (inspector) {
    inspector.toggle(true, tabId);
  } else {
    toggleInspector(true);
  }
  const tabBtn = document.querySelector<HTMLButtonElement>(`#canon-inspector [data-tab="${tabId}"]`);
  if (tabBtn) {
    if (!tabBtn.classList.contains('ci-on')) tabBtn.click();
    return;
  }
  const chooser = document.querySelector<HTMLSelectElement>('#canon-inspector .ci-chooser');
  if (chooser && chooser.value !== tabId) {
    chooser.value = tabId;
    chooser.dispatchEvent(new Event('change', { bubbles: true }));
  }
}

const LIVING_WORLD_META: Record<LivingWorldMode, { zh: string; en: string; descZh: string; descEn: string }> = {
  auto: {
    zh: '自动',
    en: 'Auto',
    descZh: '剧情推进 ≥12 小时、跨日或时间跳跃时自动演化 1 拍风闻与熟人近况（推荐）',
    descEn: 'Auto-evolve 1 offscreen beat on ≥12h spans, day rollover, or time leaps (recommended)',
  },
  manual: {
    zh: '手动',
    en: 'Manual',
    descZh: '平时不消耗后台调用，仅在世界线「风闻」点击「立即演化一拍」时演化',
    descEn: 'Zero background calls; evolves only when clicking "Evolve 1 beat" in Pulse',
  },
  off: {
    zh: '关闭',
    en: 'Off',
    descZh: '完全关闭活世界后台演化、风闻动态与熟人幕后追平（0 额外开销）',
    descEn: 'Disables Living World evolution, rumors, and offscreen catch-up',
  },
};

function currentLivingWorldMode(): LivingWorldMode {
  return normalizeLivingWorldMode(E?.livingWorldMode?.() ?? getSettings?.()?.livingWorldMode ?? DEFAULT_LIVING_WORLD_MODE);
}

function livingWorldOptionsHtml(selected: LivingWorldMode, isEn: boolean): string {
  return LIVING_WORLD_MODES.map((mode) => {
    const meta = LIVING_WORLD_META[mode];
    const label = isEn
      ? `${meta.en}${mode === 'auto' ? ' (recommended)' : ''}`
      : `${meta.zh}${mode === 'auto' ? '（推荐）' : ''}`;
    return `<option value="${mode}" ${selected === mode ? 'selected' : ''}>${esc(label)}</option>`;
  }).join('');
}

function livingWorldUnreadCount(): number {
  try {
    return E?.livingWorldUnreadCount?.() ?? 0;
  } catch {
    return 0;
  }
}

function livingWorldModelHint(): string {
  const isEn = getLang() === 'en';
  const pid = getSettings?.()?.taskProfileId || '';
  if (!pid) return isEn ? 'Analysis model · 1 call' : '分析模型 · 1 次调用';
  if (pid === CHAT_PROFILE) return isEn ? 'Chat connection · 1 call' : '当前聊天连接 · 1 次调用';
  try {
    const profiles: { id: string; name: string; model?: string }[] = (ctx() as any).ConnectionManagerRequestService?.getSupportedProfiles?.() || [];
    const hit = profiles.find((p) => p.id === pid);
    if (hit?.name) {
      const shortName = [...hit.name].length > 16 ? [...hit.name].slice(0, 15).join('') + '…' : hit.name;
      return isEn ? `${shortName} · 1 call` : `${shortName} · 1 次调用`;
    }
  } catch { /* fallback to default hint */ }
  return isEn ? 'Analysis model · 1 call' : '分析模型 · 1 次调用';
}

function pacingOptionsHtml(selected: NarrativePacing, isEn: boolean): string {
  return NARRATIVE_PACINGS.map((tier) => {
    const meta = PACING_META[tier];
    const label = isEn
      ? `${meta.en}${tier === 'episodic' ? ' (recommended)' : ''}`
      : `${meta.zh}${tier === 'episodic' ? '（推荐）' : ''}`;
    return `<option value="${tier}" ${selected === tier ? 'selected' : ''}>${esc(label)}</option>`;
  }).join('');
}

const HARD_ANCHOR_POLICIES: readonly HardAnchorPolicy[] = ['causal', 'strict', 'sandbox'];
function normalizeHardAnchorPolicy(v: unknown): HardAnchorPolicy {
  return v === 'strict' || v === 'sandbox' ? v : 'causal';
}
function tOr(key: string, zhFallback: string, enFallback: string): string {
  const v = t(key);
  if (v && v !== key) return v;
  return getLang() === 'en' ? enFallback : zhFallback;
}
function currentHardAnchorPolicy(): HardAnchorPolicy {
  return normalizeHardAnchorPolicy(E?.hardAnchorPolicy?.() ?? getSettings?.()?.hardAnchorPolicy ?? 'causal');
}
function anchorPolicyLabel(policy: HardAnchorPolicy): string {
  if (policy === 'strict') return tOr('anchorPolicy_strict', '严格必达', 'Strict');
  if (policy === 'sandbox') return tOr('anchorPolicy_sandbox', '自由沙盒', 'Sandbox');
  return tOr('anchorPolicy_causal', '因果松动', 'Causal');
}
function anchorPolicyDesc(policy: HardAnchorPolicy): string {
  if (policy === 'strict') {
    return tOr(
      'anchorPolicy_strictDesc',
      '保持严格收束：所有未结算必达节点始终强制收束。',
      'Strict convergence: all unsettled HARD anchors remain mandatory.',
    );
  }
  if (policy === 'sandbox') {
    return tOr(
      'anchorPolicy_sandboxDesc',
      '所有未单条锁定的未结算必达节点统一降为自由演进（FREE），完全放开分支。',
      'All unlocked unsettled HARD anchors downgrade to FREE for full sandbox divergence.',
    );
  }
  return tOr(
    'anchorPolicy_causalDesc',
    '按本局事实与因果自动松动被破坏的必达主线，并支持逐条覆写（默认推荐）。',
    'Automatically relaxes HARD anchors whose causes are broken by play (recommended).',
  );
}
function anchorPolicyOptionsHtml(selected: HardAnchorPolicy): string {
  const isEn = getLang() === 'en';
  return HARD_ANCHOR_POLICIES.map((policy) => {
    const base = anchorPolicyLabel(policy);
    const label = policy === 'causal'
      ? `${base}${isEn ? ' (recommended)' : '（推荐）'}`
      : base;
    return `<option value="${policy}" ${selected === policy ? 'selected' : ''}>${esc(label)}</option>`;
  }).join('');
}

let backfillDialogSeq = 0;
export function openCausalBackfillDialog(preview: CausalBackfillPreview): Promise<'rules' | 'model' | 'cancel'> {
  syncHostTheme();
  if (typeof document === 'undefined' || typeof document.createElement !== 'function' || !document.body) {
    return Promise.resolve('cancel');
  }
  const dialog = document.createElement('dialog') as HTMLDialogElement;
  if (typeof dialog.showModal !== 'function') return Promise.resolve('cancel');
  const isEn = getLang() === 'en';
  const headingId = `ce-erosion-title-${++backfillDialogSeq}`;
  dialog.className = 'ce-confirm-dialog ce-erosion-dialog';
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', headingId);

  const title = tOr('erosion_backfillTitle', '重算必达主线松动状态', 'Recalculate HARD anchor erosion');
  const rulesOnlyLabel = tOr('erosion_backfillRulesOnly', '仅规则重算（0 费用）', 'Rules only (0 calls)');
  const runModelLabel = tOr(
    'erosion_backfillRunModel',
    '规则 + 模型补算（预计 {n} 次调用）',
    'Rules + AI backfill (~{n} calls)',
  ).replace('{n}', String(preview.batchCount));
  const noneLabel = tOr(
    'erosion_backfillNone',
    '当前没有需要补算的未结算必达节点。',
    'No unsettled HARD anchors need recalculation.',
  );

  const hitsHtml = !isBlind() && preview.deterministicHits.length > 0
    ? `<ul class="ce-erosion-hits">${preview.deterministicHits.map((hit) => {
      const reason = hit.reasons[0] ? `<small class="ce-erosion-hit-reason">${esc(hit.reasons[0])}</small>` : '';
      return `<li><div class="ce-erosion-hit-row"><b>${esc(hit.title)}</b><span class="ce-erosion-shift" data-tier="${esc(hit.tier)}">HARD → ${esc(hit.effective)}</span></div>${reason}</li>`;
    }).join('')}</ul>`
    : '';

  const emptyHint = preview.deterministicHits.length === 0 && preview.batchCount === 0
    ? `<p class="ce-erosion-empty">${esc(noneLabel)}</p>`
    : '';

  dialog.innerHTML = `<header><h3 id="${headingId}">${esc(title)}</h3></header>
    <div class="ce-confirm-body">
      <div class="ce-erosion-summary">
        <div class="ce-erosion-meta">
          <div><span>${isEn ? 'Current policy' : '当前主线策略'}</span><b>${esc(anchorPolicyLabel(preview.policy))}</b></div>
          <div><span>${isEn ? 'Layer-1 rule hits' : '第一层规则已命中'}</span><b>${preview.deterministicHits.length}</b></div>
          <div><span>${isEn ? 'Pending HARD for AI check' : '待语义补算未结算 HARD'}</span><b>${preview.candidateHardCount}</b></div>
          <div><span>${isEn ? 'Matched story occurrences' : '匹配本局历史事件'}</span><b>${preview.matchedOccurrenceCount}</b></div>
          <div><span>${isEn ? 'Estimated batches / input tokens' : '预计分批调用 / 估算输入 Token'}</span><b>${preview.batchCount} ${isEn ? 'batches' : '批'} · ~${preview.estimatedInputTokens.toLocaleString()} tok</b></div>
        </div>
        ${hitsHtml}
        ${emptyHint}
      </div>
    </div>
    <footer class="ce-erosion-btns">
      <button type="button" class="ce-confirm-cancel" data-backfill="cancel">${esc(t('cancel'))}</button>
      <button type="button" data-backfill="rules">${esc(rulesOnlyLabel)}</button>
      <button type="button" class="ce-confirm-ok" data-backfill="model"${preview.batchCount > 0 ? '' : ' disabled'}>${esc(runModelLabel)}</button>
    </footer>`;

  const active = document.activeElement as { focus?: () => void } | null;
  const prior = active && typeof active.focus === 'function' ? active : null;
  return new Promise<'rules' | 'model' | 'cancel'>((resolve) => {
    let settled = false;
    const finish = (choice: 'rules' | 'model' | 'cancel') => {
      if (settled) return;
      settled = true;
      if (dialog.open && typeof dialog.close === 'function') dialog.close();
      dialog.remove?.();
      prior?.focus?.();
      resolve(choice);
    };
    dialog.addEventListener('click', (ev) => {
      if (ev.target === dialog) { finish('cancel'); return; }
      const btn = (ev.target as HTMLElement | null)?.closest?.('[data-backfill]') as HTMLButtonElement | null;
      if (!btn || btn.disabled) return;
      const act = btn.dataset.backfill;
      if (act === 'rules') finish('rules');
      else if (act === 'model' && preview.batchCount > 0) finish('model');
      else finish('cancel');
    });
    dialog.addEventListener('cancel', (ev) => { ev.preventDefault(); finish('cancel'); });
    dialog.addEventListener('close', () => finish('cancel'));
    document.body.append(dialog);
    try {
      dialog.showModal();
    } catch {
      settled = true;
      dialog.remove?.();
      resolve('cancel');
      return;
    }
    dialog.querySelector<HTMLButtonElement>('[data-backfill="cancel"]')?.focus?.();
  });
}

let confirmSeq = 0;
// Capture both the campaign and selected text. An open dialog grants no permission
// to apply its answer to a different chat, revision, swipe, or newly appended message.
function confirmationTarget() {
  const c = E.campaign();
  const stamp = () => JSON.stringify([H.chatId(), c?.branchId, c?.revision, c?.saveToken,
    E.peekTranscript?.().map(m => [m.messageId, m.variantId, m.contentHash, m.role])]);
  const before = stamp();
  return () => {
    if (c !== E.campaign() || before !== stamp()) throw new Error('聊天或进度已变化，请重新核对范围。');
  };
}

async function confirmAnalysis(action: 'rebuild' | 'retry' | 'reanalyze') {
  const check = confirmationTarget();
  const pending = E.status.pendingBackfillCount;
  const n = pending ?? E.peekTranscript?.().filter(m => m.role !== 'system').length;
  const title = action === 'reanalyze' ? '确认重新分析' : action === 'rebuild' ? '确认重建' : '确认补读';
  const divergent = E.status.historyDivergenceIndex;
  const scope = divergent !== undefined ? `从第 ${divergent + 1} 楼重新核对历史，原有时间、关系或任务可能随之改变`
    : action === 'reanalyze' ? '重新分析选中事件对应的消息，并核对后续记录'
    : pending ? `补读全部 ${pending} 条待处理消息` : `核对当前聊天${n !== undefined ? `的 ${n} 条剧情消息` : ''}，只分析缺失或受影响的部分`;
  const estimate = estimateLegacyBackfillCalls(n ?? 0);
  const cost = action === 'rebuild' && n ? `若 ${n} 条都需补读，粗估 ${estimate.min}–${estimate.typical} 次调用，不是上限。全部复用则无需调用。` : '';
  if (!await confirmDialog(`${scope}。每条可能调用模型多次并产生费用，已确认且仍有效的记录会复用。${cost}取消不会发起请求。`, title)) return false;
  check();
  return true;
}

async function rebuildWithConfirmation() {
  const same = pinMaintenance(E, H);
  if (!await confirmAnalysis('rebuild')) return;
  const blocked = maintenance(E, hostIsWriter(), !!H.writeConflict?.()).reason('rebuild');
  if (!same() || blocked) { toast('warning', blocked || '进度已变，请重新核对范围。'); return; }
  const result = await E.reconcile('manual_rebuild', { allowModel: true });
  if (!result || E.status.phase !== 'idle' || E.campaign()?.recoveryState?.status !== 'ok') {
    toast('warning', '还没确认重建完成，请先查看本局的待处理提示。');
    return;
  }
  scheduleAutoHideSync(H, E, () => getSettings().autoHideKeepFloors);
  toast('info', '已完成聊天核对与记录重建。');
}
async function confirmedRetry() {
  const state = E.campaign()?.recoveryState;
  const needsReview = (!state?.op && state?.status !== 'unsaved') || state?.errorKind === 'pending_backfill' || E.status.errorKind === 'pending_backfill'
    || state?.status === 'conflict' || (state?.status === 'error' && state.op === 'rebuild');
  if (!hostIsWriter() || E.isBusy()) return;
  if (state?.status === 'unsaved') { if (!offlineNow()) await E.retrySaveOnly(); return; }
  {
    const check = confirmationTarget();
    if (needsReview) {
      if (!await confirmAnalysis('retry')) return;
    } else if (!await confirmDialog('上次请求可能已经计费。请核对服务商用量，确认后将重新调用模型。', '确认重新请求')) return;
    check();
  }
  await E.retry();
}

async function chooseTakeover(scope: 'latest' | 'recent') {
  if (scope === 'latest') return E.adoptTakeoverScope('latest');
  const check = confirmationTarget();
  const count = E.status.pendingBackfillCount ?? E.peekTranscript?.().filter(m => m.role !== 'system').length;
  if (!count) throw new Error('待补消息数量已变化，请重新核对。');
  const choice = {count: Math.min(count, 20), max: count};
  if (!await confirmDialog(`共 ${count} 条待处理。每条可能调用模型多次并产生费用。取消不会发起请求。`, '选择补读范围', choice)) return;
  check();
  return E.adoptTakeoverScope('recent', choice.count);
}

type RecentChoice = { count: number; max: number };
export function confirmDialog(message: string, title = '请确认', recent?: RecentChoice): Promise<boolean> {
  syncHostTheme();
  const fallback = async () => {
    if (recent) {
      const raw = globalThis.prompt?.(`补读最近几条？请输入 1 至 ${recent.max} 的整数。`, String(recent.count));
      const n = Number(raw);
      if (!Number.isInteger(n) || n < 1 || n > recent.max) return false;
      recent.count = n;
      message += ` 将跳过前 ${recent.max - n} 条，补读最后 ${n} 条。`;
    }
    return typeof globalThis.confirm === 'function' && globalThis.confirm(message);
  };
  if (typeof document === 'undefined' || typeof document.createElement !== 'function' || !document.body) return fallback();
  const dialog = document.createElement('dialog') as HTMLDialogElement;
  if (typeof dialog.showModal !== 'function') return fallback();
  const headingId = `ce-confirm-title-${++confirmSeq}`;
  dialog.className = 'ce-confirm-dialog';
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', headingId);
  const heading = document.createElement('h3');
  heading.id = headingId;
  heading.textContent = title;
  const header = document.createElement('header');
  header.append(heading);
  const body = document.createElement('div');
  body.className = 'ce-confirm-body';
  body.textContent = message;
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'ce-confirm-cancel';
  cancel.textContent = '取消';
  const ok = document.createElement('button');
  ok.type = 'button';
  ok.className = 'ce-confirm-ok';
  ok.textContent = '确认';
  if (recent) {
    const label = document.createElement('label');
    label.textContent = '补读最近几条';
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '1';
    input.max = String(recent.max);
    input.value = String(recent.count);
    input.className = 'text_pole';
    input.dataset.backfillCount = '';
    const note = document.createElement('p');
    const update = () => {
      const n = Number(input.value);
      ok.disabled = !Number.isInteger(n) || n < 1 || n > recent.max;
      if (!ok.disabled) recent.count = n;
      note.textContent = ok.disabled ? `请输入 1 到 ${recent.max} 的整数。`
        : `只跳过新增的前 ${recent.max - n} 条，调用模型补读最后 ${n} 条。原进度保留。`;
    };
    input.addEventListener('input', update);
    label.append(input);
    body.append(label, note);
    update();
  }
  const footer = document.createElement('footer');
  footer.append(cancel, ok);
  dialog.append(header, body, footer);
  const active = document.activeElement as { focus?: () => void } | null;
  const prior = active && typeof active.focus === 'function' ? active : null;
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (value: boolean) => {
      if (settled) return;
      settled = true;
      if (dialog.open && typeof dialog.close === 'function') dialog.close();
      dialog.remove?.();
      prior?.focus?.();
      resolve(value);
    };
    cancel.addEventListener('click', () => finish(false));
    ok.addEventListener('click', () => finish(true));
    dialog.addEventListener('cancel', (ev) => { ev.preventDefault(); finish(false); });
    dialog.addEventListener('close', () => finish(false));
    document.body.append(dialog);
    try {
      dialog.showModal();
    } catch {
      settled = true;
      dialog.remove?.();
      resolve(fallback());
      return;
    }
    cancel.focus?.();
  });
}

let hostModuleUrl = '';
let settingsDrawerDirty = false;
let lastDrawerCacheKey = '';
let lastDrawerScopeKey = '';
let lastPanelBodyHtml = '';
let lastStatusKey = '';
let lastStatusEl: HTMLElement | null = null;

function isSettingsDrawerCollapsed(drawerBody: HTMLElement): boolean {
  // Stub DOMs (e.g. Node/Vitest MiniEl) have no `offsetParent` property and no real layout engine.
  if ('offsetParent' in drawerBody && (drawerBody as { offsetParent?: unknown }).offsetParent !== undefined) {
    if (drawerBody.offsetParent === null) return true;
  }
  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    try {
      const content = drawerBody.closest?.('.inline-drawer-content') as HTMLElement | null;
      const target = content || drawerBody;
      if (target && typeof target.tagName === 'string') {
        const disp = window.getComputedStyle(target)?.display;
        if (disp === 'none') return true;
      }
    } catch { /* ignore in stub DOM */ }
  }
  return false;
}

function syncGraphPanelIfChanged(includeHeavyState: boolean) {
  if (!graphPanel || !E) return;
  const c = E.campaign();
  const lwRev = (() => { try { return E.livingWorldRevision?.() ?? ''; } catch { return ''; } })();
  const anchorPol = (() => { try { return E.hardAnchorPolicy?.() ?? ''; } catch { return ''; } })();
  if (!includeHeavyState) {
    // Panel is closed: skip expensive graphSource/crossWorldRipples/temporalStateSignature recomputation,
    // while still recording lightweight scalar signature (refreshIfChanged returns immediately when closed).
    graphPanel.refreshIfChanged(`${c?.chatId || ''}|${c?.branchId || ''}|${c?.transcriptFingerprint || ''}|${H.settings?.()?.affinityTags ?? getSettings().affinityTags ?? ''}|${c?.packHash || ''}||${E.storyNow() ?? ''}|${c?.playerIdentity?.sourceId||''}|${c?.originalVersion??c?.originalLine?.length??0}|${c?.alignmentVersion??0}|${c?.uiPreferences.spoilers ? 1 : 0}|${lwRev}|${anchorPol}`);
    return;
  }
  const st = (() => { try { return E.graphSource()?.state; } catch { return null; } })();
  const convRev = c?.convergence ? `${c.convergence.worlds.length}:${c.convergence.links.length}:${c.convergence.wovenAtTick ?? ''}:${(() => { try { return E.crossWorldRipples?.({ includePendingInFlight: Boolean(c.uiPreferences?.spoilers) })?.length ?? 0; } catch { return 0; } })()}` : '';
  const tempRev = (() => { try { return temporalStateSignature(E.temporalState?.()); } catch { return ''; } })();
  graphPanel.refreshIfChanged(`${c?.chatId || ''}|${c?.branchId || ''}|${c?.transcriptFingerprint || ''}|${H.settings?.()?.affinityTags ?? getSettings().affinityTags ?? ''}|${c?.packHash || ''}|${st?.lastSeq ?? ''}|${E.storyNow() ?? ''}|${c?.playerIdentity?.sourceId||''}|${c?.originalVersion??c?.originalLine?.length??0}|${c?.alignmentVersion??0}|${c?.uiPreferences.spoilers ? 1 : 0}|${lwRev}|${anchorPol}${convRev ? `|${convRev}` : ''}${tempRev ? `|${tempRev}` : ''}`);
}

function warnReadingHistory(event:BeforeUnloadEvent){
  if(!E?.backfillTask)return;
  event.preventDefault();event.returnValue=true;
}
export function mountUi(engine: CanonEngine, host: StHost, settings: typeof getSettings, lock: typeof getLock, moduleUrl?: string) {
  E = engine; H = host; getSettings = settings; getLock = lock;
  if (typeof window !== 'undefined') {
    window.addEventListener?.('online', refreshUi);
    window.addEventListener?.('beforeunload',warnReadingHistory);
    window.addEventListener?.('offline', refreshUi);
  }
  settingsDrawerDirty = false;
  lastDrawerCacheKey = '';
  lastDrawerScopeKey = '';
  lastPanelBodyHtml = '';
  lastStatusKey = '';
  lastStatusEl = null;
  if (moduleUrl) hostModuleUrl = moduleUrl;
  ensureFeedbackStyle();
  installHostThemeSync();
  host.promptPolicy=()=>activePrompts(host,settings());
  host.cardDate=floor=>{const c=ctx();return mappedClock(c,settings().cardBridges?.[mappingKey(c)],floor);};
  host.cardBridge=entries=>{
    const c=ctx(),profiles=settings().cardBridges;
    return profiles&&readCard(c,profiles[mappingKey(c)],entries);
  };
  host.nativeMvuState=entries=>{
    try{return frame(ctx(),entries).mvu;}catch{return undefined;}
  };
  host.guardCardText=(before,after)=>guardCardText(settings().cardBridges?.[mappingKey(ctx())],before,after);
  const s = getSettings();
  setLang(s.uiLang === 'en' ? 'en' : 'zh');
  if (engine.settings) engine.settings.hardAnchorPolicy = normalizeHardAnchorPolicy(s.hardAnchorPolicy);
  guide?.cancel();
  guide=createGuide(host,engine,{
    settings,refresh:refreshUi,studio,bind:openBindWizard,
    bridge:()=>openCardBridge(host,engine,settings,refreshUi),
    profiles:()=>profileOptions(settings().taskProfileId||'').opts,
    applyProfile(id){
      if(!id)throw Error('请先选择分析用连接。');
      const s=settings();
      if(engine.isBusy()||engine.status.phase==='reconciling')throw Error('请等本轮结束后再修改连接。');
      if(id!==CHAT_PROFILE&&!profileOptions(id).profiles.some(p=>p.id===id))throw Error('找不到这个连接，请在酒馆重新选择可用的连接。');
      const previous=s.taskProfileId;
      s.taskProfileId=id;
      try{ctx().saveSettingsDebounced();}catch(e){s.taskProfileId=previous;throw e;}
      applyLocal(engine,host,s);refreshUi();
    },
  });
  wandObserver?.disconnect();
  wandObserver = null;
  wandObserverTarget = null;
  mountSettings();
  mountStatus();
  mountWandMenuItem();
  registerWorkspaceNav({
    isEnabled: () => !!E?.campaign?.()?.enabled,
    switchTo: (target, from) => switchWorkspace(target, from),
  });
  mountTopButton();
  setVectorRecallOpener(openVectorPanel);
  unsubVectorTelemetry?.();
  unsubVectorTelemetry = subscribeVectorTelemetry(() => refreshUi());
  overview?.destroy();
  overview=memoryBinding()?mountOverview(E,(target?:{account?:boolean;item?:string;tab?:number;holds?:boolean})=>openWorkshop(H,E,getSettings,true,target,()=>openGraph(),workshopOpts()),()=>host.cardBridge?.(),()=>openCardBridge(H,E,getSettings,refreshUi),
    ()=>{const saved=E.campaign();return saved?readAssetReference(ctx(),saved):undefined;},
    {
      graph:opts=>graphPanel?.openAt(opts),
      order:()=>mayReadOriginal()&&openOriginalOrder(E,q=>graphPanel?.openAt({mode:'pack',panel:'overview',query:q})),
      leap:()=>openLeapDialog(),
      onPacingChange:()=>{refreshUi();const hub=document.querySelector<HTMLDialogElement>('#ce-hub');if(hub?.open)renderHubContent(hub);},
      getLoreVariantGroups:()=>peekCachedLoreVariantGroups(H.chatId()),
      warmLoreVariantGroups:()=>getLoreVariantGroupsForChat(H),
      onSelectLoreVariant:async (groupKey,selection)=>{
        const context=E.campaign(), allowNames=!!context?.uiPreferences?.spoilers;
        try{
          const res=await setLoreVariantSelection(E,H,groupKey,selection,()=>refreshUi());
          if(!context || context!==E.campaign())return;
          if(res.ok){
            if(!allowNames || isBlind()){toast('info',res.mode==='manual'?'已在本局锁定所选形态。':'已恢复本局形态自动匹配。');return;}
            toast('info',res.mode==='manual'&&res.label?`已在本局锁定世界书形态：${res.label}（不改动原世界书）`:res.reason||'已恢复世界书形态自动路由');
          }
        }catch(err){
          reportError('lore-variant',err);
        }
      },
    }):undefined;
  inspector = createInspector({
    engine: () => E, settings: () => getSettings(), saveSettings: () => ctx().saveSettingsDebounced?.(), refreshUi, toast, tip,
    lastDraftPrompt: () => gen.lastDraftPrompt,
    openPlayerIdentity: () => { try { mayReadOriginal()&&openPlayerIdentity(E); } catch (err) { reportError('player-identity', err); } },
    headerAddon: (slot) => mountWorkspaceNav(slot, 'inspector'),
  });
  initUnifiedConsole({
    engine: () => E,
    host: () => H,
    getSettings: () => getSettings(),
    saveHostSettings: () => ctx().saveSettingsDebounced?.(),
    openingSurvey, checkMountedBooks,
    materialLabels:()=>{
      const scope=scopeNow(),view=currentMaterials();
      return hash=>linkLabel(view,hash,scope);
    },
    reviewMaterial:openMaterialReview,
    applyLocalSettings: () => applyLocal(E, H, getSettings()),
    syncHostTheme,
    isWriter: () => hostIsWriter(),
    isGroupChat: () => isMultiCardGroupChat(),
    isNoCharacterChatOpen: () => isNoCharacterChatOpen(),
    characterDisplayName: () => {
      const c = ctx();
      const ch = c?.characters?.[c?.characterId];
      return String(ch?.name || c?.name2 || H.chatId() || '当前角色卡');
    },
    activeWorldProfileSummary: () => {
      const base = baseCardKey();
      if (!base) return { hasCard: false, name: '默认档案', isCustom: false, count: 0 };
      const reg = getCardProfileRegistry(base, getSettings().worldProfiles);
      const pid = activeWorldProfileId();
      const lbl = formatProfileLabel(base, pid, getSettings().worldProfiles);
      return {
        hasCard: true,
        name: lbl?.name || '默认档案',
        isCustom: pid !== DEFAULT_WORLD_PROFILE_ID,
        count: reg.profiles.length,
      };
    },
    listPackLibrary: () => listLibrary(),
    profileSelectOptions: (selectedId: string) => {
      const p = profileOptions(selectedId);
      const validIds = new Set<string>([CHAT_PROFILE, ...p.profiles.map((x) => x.id)]);
      return { html: p.opts, validIds };
    },
    overviewEnabled: () => Boolean(overview?.enabled),
    toggleOverview: () => { overview?.toggle(); },
    livingWorldUnreadCount: () => livingWorldUnreadCount(),
    topicBlockCount: () => topicBlockCount(),
    monitorNeedsAttention: () => Boolean(monitorCenter(H)?.needsAttention),
    toast: (lvl, msg) => toast(lvl, msg),
    reportError: (act, err) => reportError(act, err),
    refreshAllUi: () => refreshUi(),
    openGraph: (panel) => {
      if (panel) openGraph({ mode: 'current', panel });
      else openGraph();
    },
    openInspector: (decisionsTab) => {
      if (decisionsTab) openInspectorTab('decisions');
      else toggleInspector(true);
    },
    openAssets: () => openWorkshop(H, E, getSettings, true, undefined, () => openGraph(), workshopOpts()),
    openAiWorkshop: () => openWorkshop(H, E, getSettings, false, undefined, () => openGraph(), workshopOpts()),
    openLeap: (tab) => openLeapDialog({ initialTab: tab }),
    openOriginalOrder: () => {
      try {
        mayReadOriginal()&&openOriginalOrder(E, (q) => graphPanel?.openAt({ mode: 'pack', panel: 'overview', query: q }));
      } catch (err) {
        reportError('original-order', err);
      }
    },
    openPlayerIdentity: () => {
      try { mayReadOriginal()&&openPlayerIdentity(E); } catch (err) { reportError('player-identity', err); }
    },
    openAtlas: compare=>openAtlasPanel(compare?{autoIncremental:true}:undefined),
    openStudio: () => studio(),
    openConvergence: () => openConvergencePanel(),
    openLoreManager: () => openLorePanel(),
    openCardBridge: () => openCardBridge(H, E, getSettings, refreshUi),
    openWorldProfiles: (onReturn) => { void openWorldProfilesDialog({onReturn}).catch((err) => reportError('world-profiles', err)); },
    openChatOnlyBind: (onReturn) => {
      if (!H.chatId()) { toast('error', t('noChat')); return; }
      if (H.isGroup()) { toast('error', t('groupUnsupported')); return; }
      openBindWizard(chatOnlyWorld(),{onReturn});
    },
    openGuide: () => { guide?.open(); },
    openCheckup: () => openCheckupPanel(),
    openingTip:()=>bindTip?.current()?bindTip.text:'',
    dismissOpeningTip:()=>{bindTip=undefined;},
    openMonitor: () => openMonitorPanel(),
    taskAttention:()=>taskAttention()||!!E.backfillTask||E.isBusy(),
    openTasks:()=>openTasks(H,E,{
      leave:()=>closeUnifiedConsole(),monitor:openMonitorPanel,
      studio:()=>studio(),atlas:()=>openAtlasPanel(),
    }),
    openDiagnosticReport: () => {
      const rs = E.campaign()?.recoveryState;
      const st = E.status;
      const current = rs && rs.status !== 'ok' && (!st.errorKind || !rs.errorKind || st.errorKind === rs.errorKind);
      showFailureReport(diagnosticReport(current ? rs : { status: 'error', reason: st.message, errorKind: st.errorKind }), true);
    },
    openMemoryRecall: () => showRecall(H, E),
    openVectorRecall: () => openVectorPanel(),
    openTaskPreset: () => openTaskPresetPanel(),
    openPromptsCenter: () => openPrompts(H, E, getSettings),
    openLegacyFullSettings: () => { openSettingsPanel(); },
    triggerFilePicker: (mode, onReturn) => { triggerPinnedCanonFilePicker(mode, onReturn); },
    runLibraryPackAction: async (index, mode, expectedHash, onReturn, usePrevious) => {
      const match=usePrevious?'previous':'selected';
      const e = listLibrary()[index];
      if (!e) return;
      if(expectedHash && (e.hash !== expectedHash || currentMaterials()?.[match]!==expectedHash)) {
        toast('warning','资料库或档案已变，请重新核对。'); onReturn?.(); return;
      }
      if (mode === 'lib-del') {
        await deleteLibraryPack(e);
        refreshUi();
        return;
      }
      if (mode === 'lib-view') {
        if(!mayReadOriginal())return;
        const rawText = await loadFromLibrary(e);
        const r = validatePackText(rawText);
        if (!r.ok || !r.loaded) {
          toast('error', `${t('validation')}: ${t('failed')}`);
          return;
        }
        if(isBlind())return;
      packPreview = { label: `${e.title} v${e.version}`, pack: r.loaded, origin: parseOriginLabel(r.loaded.pack.calendar.origin_label), text: rawText };
        openGraph();
        return;
      }
      if (!H.chatId()) { toast('error', t('noChat')); return; }
      if (H.isGroup()) { toast('error', t('groupUnsupported')); return; }
      if (mode === 'lib-update' && !hostIsWriter()) {
        toast('error', '当前标签页处于只读状态，请切回主标签页更新资料包。');
        return;
      }
      const libIntent = captureUiActionIntent(mode);
      const text = await loadFromLibrary(e);
      const check = validateUiActionIntent(libIntent, { requireWriter: mode === 'lib-update' });
      if (!check.ok) {
        toast('warning', check.reasonZh || '读取资料库期间目标聊天已变化，已取消操作。');
        return;
      }
      if(E.previewPack(text).summary?.hash !== e.hash) {
        toast('warning','文件和所选资料包不一致，请重新核对。'); onReturn?.(); return;
      }
      if(expectedHash){
        // Recheck at preview too. A worldbook toggle can change without changing its name or length.
        const current=()=>validateUiActionIntent(libIntent).ok && currentMaterials()?.[match]===expectedHash;
        const checked=await inspectLinks(materialTarget(current),true,expectedHash);
        if(!current() || checked[match]!==expectedHash){
          materials=undefined;
          toast('warning',checked.issue || '资料归属已经变化，请重新核对。'); onReturn?.(); return;
        }
      }
      if (mode === 'lib-enable') openBindWizard(text,{onReturn,...(expectedHash?{reuseScope:openingSpace(),usePrevious}: {})});
      else await updateOrRelink(text, undefined, {...libIntent,onReturn});
    },
    runPauseResume: async (onReturn) => { await openPauseResumeFlow(safetyDeps(onReturn)); },
    openBackupExport: (onReturn) => { openVerifiedBackupExportModal(safetyDeps(onReturn)); },
    openUnsavedEmergency: (onReturn) => {
      openUnsavedEmergencyModal(safetyDeps(), {
        onReturn,
        allowSafeRefresh: !E.hasPendingUnbindVerification(),
      });
    },
    openRescueWizard: (onReturn) => { openRescueRecoveryWizard(safetyDeps(onReturn)); },
    openRollbackModal: (onReturn) => { openRollbackUpgradeModal(safetyDeps(onReturn)); },
    runRecheckPack: async () => {
      const out = await E.recheckPackStatus();
      toast(out.status === 'ok' ? 'info' : 'warning', out.status === 'ok' ? '资料包已重新连接并校验通过。' : packAdvice(out.status));
    },
    runManualRebuild: rebuildWithConfirmation,
    runRetryTurn: async () => {
      await confirmedRetry();
      scheduleAutoHideSync(H, E, () => getSettings().autoHideKeepFloors);
    },
    runAdoptTakeover: async (scope) => {
      await chooseTakeover(scope);
    },
    runGotoConflict: () => { gotoConflict(); },
    runUnifiedUnbind: async () => { await runUnifiedUnbindFlow(safetyDeps()); },
  });
  refreshUi();
}

// ---------------------------------------------------------------------------------------------
// Top-bar button + history graph panel
function mountTopButton() {
  if (graphPanel && document.getElementById('canon-graph-panel')) return;
  graphPanel = new GraphPanel((sp) => {
    void sp;
    if (packPreview && !isBlind()) { const pg = packGraph(packPreview.pack, packPreview.origin); return { pack: pg, current: null, spoilers: true, preview: packPreview.label }; }
    const data=timelineData(E);
    if(!data.spoilers){
      data.pack=null;
      if(data.current)data.current.arcs=[];
    }
    return data;
  }, (v) => {
    if (E.campaign()) void E.setSpoilers(v).then(()=>refreshUi()).catch(err=>{
      reportError('spoilers', err);
      refreshUi();
    });
  }, async (act, id, ids) => {
    try {
      if (act === 'force') await E.forceComplete(id);
      else if (act === 'focus') await E.toggleFocus(id);
      else if (act === 'digest') { const r = await E.digestEvents(); toast('info', t('digestDone').replace('{n}', String(r.events)).replace('{g}', String(r.groups))); }
      else if (act === 'undigest') await E.clearDigest();
      else if (act === 'set-frame') { await E.setSceneFrame(id); toast('info', t('frameSet')); }
      else if (act === 'link-occurred' || act === 'link-diverged') { await E.linkEvent(id, ids || [], act === 'link-occurred' ? 'occurred' : 'diverged'); toast('info', t('linkDone')); }
      else if (act === 'conclude') { const r = await E.concludeEvent(id); toast('info', r === 'ongoing' ? t('concludeOngoing') : t('concludeDone').replace('{s}', t(r === 'omitted' ? 'concludeOmitted' : 'reanalyzeStatus_' + r))); }
      else if (act === 'reanalyze' && !await confirmAnalysis('reanalyze')) return;
      else if (act === 'reanalyze' && ids?.length) { const k = await E.reanalyzeOccurrences(ids); toast('info', t('reanalyzeOccDone').replace('{n}', String(k))); }
      else if (act === 'reanalyze') { const st = await E.reanalyzeEvent(id); toast('info', t('reanalyzeDone').replace('{s}', t('reanalyzeStatus_' + st))); }
      else await E.undoForce(id);
    } catch (e) { reportError('graph', e); }
  }, (id) => { try { return E.linkCandidates(id); } catch { return []; } }, (sp) => { try { return E.membershipView(sp); } catch { return null; } }, (sp) => { try { return E.natureView(sp); } catch { return null; } }, (spoilers,scope,includeCanonBase) => E.relationshipMap(scope,spoilers,includeCanonBase));
  const graphPrefs=panelStore('graph');
  const graphLocalPrefs=localPanelStore('graph');
  const SYNCED_GRAPH_KEYS=new Set(['light','labels','temporal','table']);
  const initialGraphPrefs=(()=>{
    const synced=graphPrefs.read()??{};
    const local=graphLocalPrefs.read()??{};
    const leaked:Record<string,unknown>={};
    const cleaned:Record<string,unknown>={};
    let hadLeaked=false;
    for(const [k,v] of Object.entries(synced)){
      if(k==='model'||SYNCED_GRAPH_KEYS.has(k))cleaned[k]=v;
      else {leaked[k]=v;hadLeaked=true;}
    }
    if(hadLeaked){
      graphLocalPrefs.write({...leaked,...local});
      graphPrefs.write(cleaned,true);
    }
    return {...cleaned,...leaked,...local};
  })();
  graphPanel.alignmentEditor={
    review:async data=>{
      // "graph.model" is part of the existing account sync contract.
      const id=graphPrefs.read()?.model;
      const campaign=E.campaign(),chat=H.chatId();
      const sources=await reviewBooks(data);
      if(E.campaign()!==campaign||H.chatId()!==chat)throw Error('读取原文时切换了聊天，请重新打开对照。');
      return E.reviewAlignment(data,{
        ...sources,
        models:reviewModels, preferred:modelId(id)?id:'flash',
        async open(model,signal){
          const channel=await reviewChannel(model,signal,H);
          if(modelId(model)&&model!==id)graphPrefs.write({model});
          return channel;
        }
      });
    },
    read:data=>E.alignmentMarks(data),
    save:(mark,data)=>E.saveAlignmentMark(mark,data,true),
  };
  graphPanel.overviewEditor={
    preview:(edits,base)=>E.previewOverviewEdit(edits,base),
    save:preview=>E.saveOverviewEdit(preview,true),
  };
  graphPanel.configureView(initialGraphPrefs,view=>{
    const syncedPatch:Record<string,unknown>={};
    const localPatch:Record<string,unknown>={};
    for(const [k,v] of Object.entries(view)){
      if(SYNCED_GRAPH_KEYS.has(k))syncedPatch[k]=v;
      else localPatch[k]=v;
    }
    if(Object.keys(syncedPatch).length)graphPrefs.write(syncedPatch);
    if(Object.keys(localPatch).length)graphLocalPrefs.write(localPatch);
  });
  graphPanel.onPreviewEnd = () => {
    packPreview = null;
    const back = resumeStudio;
    resumeStudio = undefined;
    if (back) queueMicrotask(() => { if (graphPanel?.isOpen()) graphPanel.toggle(false); back(); });
  };
  graphPanel.onToggle = (open) => {
    if (open) {
      syncHostTheme();
    } else {
      renderInspector();
    }
  };
  graphPanel.onJumpFloor = (floor) => {
    graphPanel?.toggle(false);
    const target = document.querySelector<HTMLElement>(`#chat .mes[mesid="${floor}"]`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      target.classList.remove('ce-floor-flash');
      void target.offsetWidth;
      target.classList.add('ce-floor-flash');
      setTimeout(() => target.classList.remove('ce-floor-flash'), 2400);
    } else {
      toast('info', `第 #${floor} 层尚未加载到当前聊天视图中，可先向上滚动聊天记录后再定位。`);
    }
  };
  graphPanel.onOpenAtlas = (opts) => {
    if (graphPanel?.isOpen()) graphPanel.toggle(false);
    openAtlasPanel(opts?.view ? { initialView: opts.view } : undefined);
  };
  graphPanel.onOpenCheckup = () => {
    if (graphPanel?.isOpen()) graphPanel.toggle(false);
    openCheckupPanel();
  };
  graphPanel.livingWorld = {
    read: (spoilers) => { try { return E.livingWorldView?.(spoilers) ?? null; } catch { return null; } },
    setMode: async (mode) => {
      try {
        await E.setLivingWorldMode(mode);
      } finally {
        const hub = document.querySelector<HTMLDialogElement>('#ce-hub');
        if (hub?.open) renderHubContent(hub);
        refreshUi();
      }
    },
    evolveNow: async () => {
      try {
        return await E.evolveLivingWorld();
      } finally {
        const hub = document.querySelector<HTMLDialogElement>('#ce-hub');
        if (hub?.open) renderHubContent(hub);
        refreshUi();
      }
    },
    toggleWatch: async (id) => {
      try {
        await E.toggleWatchPulse(id);
      } finally {
        refreshUi();
      }
    },
    markRead: async (id) => {
      try {
        await E.markPulseRead(id);
      } finally {
        const hub = document.querySelector<HTMLDialogElement>('#ce-hub');
        if (hub?.open) renderHubContent(hub);
        refreshUi();
      }
    },
    dismiss: async (id) => {
      try {
        await E.dismissPulse(id);
      } finally {
        const hub = document.querySelector<HTMLDialogElement>('#ce-hub');
        if (hub?.open) renderHubContent(hub);
        refreshUi();
      }
    },
    onJumpToTick: (tick, description, title) => {
      graphPanel?.toggle(false);
      openLeapDialog({
        final: tick,
        description,
        title: title ?? (getLang() === 'en' ? 'Time leap · Watch forecast beat' : '时间跳跃 · 跳到预告时刻'),
      });
    },
    modelHint: () => livingWorldModelHint(),
  };
  graphPanel.getCommunities = (spoilers, scope, includeCanonBase) => {
    try {
      if (packPreview) {
        const packText = packPreview.text ?? (packPreview.text = JSON.stringify(packPreview.pack.pack));
        return packText ? (E.packFactions?.(packText, spoilers) ?? null) : null;
      }
      return E.factionOverview?.(scope, spoilers, includeCanonBase) ?? null;
    } catch {
      return null;
    }
  };
  graphPanel.onSetAnchorOverride = async (eventId: string, mode: AnchorOverrideMode) => {
    try {
      const ok = await E.setAnchorOverride(eventId, mode);
      if (ok) {
        graphPanel?.refresh?.();
        refreshUi();
        if (E.campaign()?.uiPreferences?.spoilers) {
          toast('info', tOr('erosion_ovSaved', '已保存必达级别覆写', 'Anchor override saved'));
        }
      }
    } catch (e) {
      reportError('anchor-override', e);
    }
  };
  graphPanel.onCausalBackfill = async () => {
    try {
      const preview = E.previewCausalBackfill();
      const choice = await openCausalBackfillDialog(preview);
      if (choice === 'cancel') return;
      const res = await E.runCausalBackfill({ rulesOnly: choice === 'rules' });
      graphPanel?.refresh?.();
      refreshUi();
      const msg = tOr(
        'erosion_backfillDone',
        '重算完成：规则命中 {d} 条，语义更新 {s} 条',
        'Recalculation complete: {d} rule hits, {s} semantic updates',
      )
        .replace('{d}', String(res.deterministicCount))
        .replace('{s}', String(res.semanticApplied));
      toast('info', msg);
    } catch (e) {
      reportError('causal-backfill', e);
    }
  };
  graphPanel.getEntityTimeline = (req) => {
    try {
      return E.entityTimeline?.(req) ?? null;
    } catch {
      return null;
    }
  };
  graphPanel.onRecordOrgGrowth = async (orgId, payload) => {
    try {
      const ok = await E.recordOrgGrowth(orgId, { ...payload, source: 'ui' });
      if (ok) {
        graphPanel?.refresh?.();
        refreshUi();
        toast('info', t('cg_orgGrowthSaved'));
      }
    } catch (e) {
      reportError('org-growth', e);
    }
  };
  graphPanel.onRevertOrgGrowth = async (orgId, recordId) => {
    try {
      const ok = await E.revertOrgGrowth(orgId, recordId);
      if (ok) {
        graphPanel?.refresh?.();
        refreshUi();
        toast('info', t('cg_orgGrowthReverted'));
      }
    } catch (e) {
      reportError('org-growth-revert', e);
    }
  };
  let spacetime3dPromise: Promise<Spacetime3DMountApi> | null = null;
  graphPanel.loadSpacetime3D = () => {
    if (!spacetime3dPromise) {
      spacetime3dPromise = (async () => {
        const base = hostModuleUrl || (typeof location !== 'undefined' ? location.href : '');
        const target = new URL('./spacetime-3d.mjs', base);
        if (
          typeof location !== 'undefined'
          && (location.protocol === 'http:' || location.protocol === 'https:')
          && target.origin !== location.origin
        ) {
          throw new Error('Blocked cross-origin spacetime-3d module');
        }
        const modUrl = target.href;
        const mod = await import(/* @vite-ignore */ modUrl);
        if (!mod || typeof mod.mountSpacetime3D !== 'function') {
          throw new Error('Invalid spacetime-3d module exports');
        }
        return mod as Spacetime3DMountApi;
      })().catch((err) => {
        spacetime3dPromise = null;
        throw err;
      });
    }
    return spacetime3dPromise;
  };
  graphPanel.getSpacetimeOrgScales = (orgIds, ticks, opts) => {
    try {
      return E.spacetimeOrgScales?.(orgIds, ticks, opts) ?? new Map();
    } catch {
      return new Map();
    }
  };
  graphPanel.getConvergence = () => {
    if (packPreview) return null;
    try {
      return E.getConvergence?.() ?? null;
    } catch {
      return null;
    }
  };
  graphPanel.getCrossWorldRipples = (spoilers, playedOnly) => {
    if (packPreview) return [];
    try {
      return E.crossWorldRipples?.({
        includePendingInFlight: spoilers,
        includeCanonPreview: Boolean(spoilers && !playedOnly),
      }) ?? [];
    } catch {
      return [];
    }
  };
  graphPanel.onOpenConvergence = () => openConvergencePanel({ initialTab: 'forge' });
  graphPanel.getTemporalState = () => {
    if (packPreview) return null;
    try {
      return E.temporalState?.() ?? null;
    } catch {
      return null;
    }
  };
  graphPanel.onRevealFogEntry = async (opts: { fogSegmentId?: string; targetId: string; pulseId?: string }) => {
    try {
      if (typeof E.revealFogEntry === 'function') {
        await E.revealFogEntry(opts);
        graphPanel?.refresh?.();
        refreshUi();
      }
    } catch (err) {
      reportError('reveal-fog', err);
    }
  };
  graphPanel.onOpenTimeTravel = (opts?: { initialTab?: 'future' | 'rewind' | 'loop' }) => openLeapDialog({ initialTab: opts?.initialTab });
  graphPanel.setHeaderAddon((slot) => mountWorkspaceNav(slot, 'graph'));
  syncHostTheme();
}

function openConvergencePanel(opts?: { initialTab?: 'library' | 'forge'; presetHandoff?: Parameters<typeof openWorldConvergenceModal>[0]['presetHandoff'] }) {
  if (!mayReadOriginal()) return;
  syncHostTheme();
  openWorldConvergenceModal({
    engine: E,
    initialTab: opts?.initialTab,
    presetHandoff: opts?.presetHandoff,
    onMerged: () => {
      graphPanel?.refresh?.();
      refreshUi();
    },
    onBindNewPack: (packText, convergence) => {
      if (!H.chatId()) { toast('error', t('noChat')); return; }
      if (H.isGroup()) { toast('error', t('groupUnsupported')); return; }
      if (E.campaign()) {
        toast('warning', getLang() === 'en'
          ? 'This chat already has an active campaign. Use mid-game merge to add a world.'
          : '当前对话已启用世界织机，如需添加世界请使用「中途并入当前局」。');
        return;
      }
      // L1 True Read-Only Preview: never upload/mutate library before the user confirms binding in the wizard.
      openBindWizard(packText, { convergence });
    },
    onOpenGraph3D: () => {
      if (!E?.campaign?.()?.enabled) return;
      closeActiveWorkspaces('graph');
      openGraph({ mode: 'current', panel: 'map', spacetime3d: true });
    },
    onImportBackup: () => {
      triggerPinnedCanonFilePicker('import');
    },
    onUnbindCampaign: async () => {
      await runUnifiedUnbindFlow(safetyDeps());
    },
    toast: (kind, msg) => toast(kind === 'success' ? 'info' : kind, msg),
  });
}

function openMonitorPanel() {
  syncHostTheme();
  const m = monitorCenter(H);
  if (!m) { toast('info','请等本局身份确认后再查看运行记录。'); return; }
  m.onOpenPrompts = () => openPrompts(H, E, getSettings);
  m.show();
}

function closeActiveWorkspaces(except?: WorkspaceTarget) {
  const hub = document.querySelector<HTMLDialogElement>('#ce-hub');
  if (hub?.open) hub.close();
  if (except !== 'graph' && graphPanel?.isOpen()) graphPanel.toggle(false);
  if (except !== 'inspector' && document.getElementById('canon-inspector')) toggleInspector(false);
  if (except !== 'assets' && document.getElementById('ce-workshop')) leaveWorkshop();
  if (except !== 'monitor') {
    const mon = document.querySelector<HTMLDialogElement>('#ce-monitor');
    if (mon) {
      try { mon.close?.(); } catch { /* ignore */ }
      if (mon.isConnected) mon.remove();
    }
  }
  if (except !== 'atlas') {
    const atlas = document.querySelector<HTMLDialogElement>('#ce-atlas');
    if (atlas?.open) {
      const running = !!atlas.classList?.contains('at-live');
      const closeBtn = atlas.querySelector<HTMLButtonElement>('[data-do="close"]');
      if (closeBtn && !closeBtn.disabled) {
        try { closeBtn.click(); } catch { /* ignore */ }
      }
      if (atlas.open) {
        try { atlas.close?.(); } catch { /* ignore */ }
      }
      if (!running && atlas.isConnected) atlas.remove();
    }
  }
  if (except !== 'checkup' && document.getElementById('ce-checkup')) leaveCheckup();
  if (except !== 'bridge') {
    const br = document.querySelector<HTMLDialogElement>('#ce-bridge');
    if (br) {
      try { br.close?.(); } catch { /* ignore */ }
      if (br.isConnected) br.remove();
    }
  }
  if (except !== 'vector') {
    const vr = document.querySelector<HTMLDialogElement>('#ce-vector-recall');
    if (vr) {
      vr.dispatchEvent(new Event('ce-leave'));
      try { vr.close?.(); } catch { /* ignore */ }
      if (vr.isConnected) vr.remove();
    }
  }
  if (except !== 'preset') {
    const tp = document.querySelector<HTMLDialogElement>('#ce-task-preset');
    if (tp) {
      try { tp.close?.(); } catch { /* ignore */ }
      if (tp.isConnected) tp.remove();
    }
  }
  if (except !== 'prompts') document.getElementById('ce-prompts')?.remove();
  if (except !== 'convergence') closeWorldConvergenceModal();
  if (except !== 'settings') closeSettingsPanel();
}

export function switchWorkspace(target: WorkspaceTarget, from?: WorkspaceCurrent) {
  if (from && target === from) return;
  const enabled = !!E?.campaign?.()?.enabled;
  if ((target === 'graph' || target === 'inspector' || target === 'assets' || target === 'leap') && !enabled) return;
  if (from === 'workshop' && target === 'assets') {
    const ws = document.getElementById('ce-workshop') as HTMLDialogElement | null;
    if (ws && ws.dataset.assets !== 'yes') {
      ws.querySelector<HTMLButtonElement>('[data-act="assets"]')?.click();
      return;
    }
  }
  closeActiveWorkspaces(target);
  if (target === 'graph') openGraph();
  else if (target === 'inspector') toggleInspector(true);
  else if (target === 'assets') {
    if (localMemoryScope(H)) openWorkshop(H, E, getSettings, true, undefined, () => openGraph(), workshopOpts());
    else toast('info', '请先打开已绑定的聊天，等待本局身份核对完成。');
  } else if (target === 'monitor') openMonitorPanel();
  else if (target === 'atlas') openAtlasPanel();
  else if (target === 'checkup') openCheckupPanel();
  else if (target === 'bridge') openCardBridge(H, E, getSettings, refreshUi);
  else if (target === 'leap') openLeapDialog();
  else if (target === 'vector') openVectorPanel();
  else if (target === 'preset') openTaskPresetPanel();
  else if (target === 'prompts') openPrompts(H, E, getSettings);
  else if (target === 'convergence') openConvergencePanel();
  else if (target === 'settings') openSettingsPanel();
}

export function isMultiCardGroupChat(): boolean {
  if (H?.isGroup?.()) return true;
  try {
    const c = ctx() as any;
    if (!c) return false;
    if (c.groupId) return true;
    if (c.selected_group) return true;
  } catch { /* ignore */ }
  return false;
}

export function isNoCharacterChatOpen(): boolean {
  if (isMultiCardGroupChat()) return false;
  try {
    const c = ctx() as any;
    if (!c) return false;
    if (!H?.chatId?.() && c.this_chid == null && c.characterId == null) return true;
  } catch { /* ignore */ }
  return false;
}

export function isNonSingleCardChat(): boolean {
  return isMultiCardGroupChat() || isNoCharacterChatOpen();
}

function wandMenuBadge(): { state: string; text: string } {
  const isEn = getLang() === 'en';
  if (isMultiCardGroupChat()) {
    return { state: 'group', text: isEn ? 'Group N/A' : '群聊不支持' };
  }
  if (isNoCharacterChatOpen()) {
    return { state: 'unbound', text: isEn ? 'No chat' : '未选角色' };
  }
  const camp = E?.campaign?.();
  const st = E?.status;
  const busy = !!(E?.isBusy?.() || st?.canCancel || st?.phase === 'reconciling');
  const pendingBackfill = !busy && (st?.errorKind === 'pending_backfill' || camp?.recoveryState?.errorKind === 'pending_backfill');
  if (!camp || !camp.enabled) {
    if (pendingBackfill) return { state: 'paused', text: isEn ? 'Paused (guard)' : '已暂停保护' };
    return { state: 'unbound', text: isEn ? 'Not enabled' : '未启用' };
  }
  const conflict = !busy && camp.recoveryState?.status === 'conflict';
  const err = st?.phase === 'error' || (!busy && (camp.recoveryState?.status === 'error' || camp.recoveryState?.status === 'unsaved'));
  if (pendingBackfill) return { state: 'paused', text: isEn ? 'Paused (guard)' : '已暂停保护' };
  if (conflict || err) return { state: 'error', text: isEn ? 'Attention' : '需处理' };
  if (E?.nsfwMode?.() ?? camp.nsfwMode) return { state: 'nsfw', text: isEn ? 'NSFW Quiet' : 'NSFW免打扰' };
  if (busy) return { state: 'busy', text: isEn ? 'Working' : '运行中' };
  return { state: 'ready', text: isEn ? 'Ready' : '已就绪' };
}

function collapseExtensionsMenu(): void {
  const menu = document.getElementById('extensionsMenu');
  if (!menu) return;
  menu.style.display = 'none';
  menu.classList.remove('open');
}

function activateWandMenuItem(): void {
  collapseExtensionsMenu();
  if (isMultiCardGroupChat()) {
    toast('info', '世界织机支持任意单张角色卡（含多 NPC 大世界卡），暂不支持多卡群聊（Group Chat）');
    return;
  }
  if (isNoCharacterChatOpen()) {
    toast('info', getLang() === 'en'
      ? 'Please open a single character card chat first.'
      : '请先打开一张单人角色卡的对话');
    if (getSettings()?.preferUnifiedConsole) openUnifiedConsole('play');
    else openSettingsPanel();
    return;
  }
  if (getSettings()?.preferUnifiedConsole) {
    openUnifiedConsole();
    return;
  }
  if (!document.getElementById('ce-hub')) mountStatus();
  showHub();
}

/** Idempotently mount or update the 世界织机 entry inside SillyTavern's bottom-left wand menu (#extensionsMenu). */
export function mountWandMenuItem(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const menu = document.getElementById('extensionsMenu');
  if (!menu) return null;
  const existingAll = menu.querySelectorAll<HTMLElement>('#ce-wand-menu-item');
  let item = existingAll[0] ?? null;
  for (let i = 1; i < existingAll.length; i++) existingAll[i].remove();
  if (!item) {
    item = document.createElement('div');
    item.id = 'ce-wand-menu-item';
    item.className = 'list-group-item flex-container flexGap5 interactable ce-wand-item';
    item.setAttribute('role', 'button');
    item.setAttribute('tabindex', '0');
    item.setAttribute('aria-label', '世界织机');
    item.addEventListener('click', (ev) => {
      ev.stopPropagation?.();
      activateWandMenuItem();
    });
    item.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault?.();
        ev.stopPropagation?.();
        activateWandMenuItem();
      }
    });
    menu.appendChild(item);
  }
  const badge = wandMenuBadge();
  item.dataset.state = badge.state;
  const nextHtml = `<span class="ce-wand-icon" aria-hidden="true">${symbol('graph')}</span>`
    + `<span class="ce-wand-label">世界织机</span>`
    + `<span class="ce-wand-badge" data-state="${esc(badge.state)}">${esc(badge.text)}</span>`;
  if (item.innerHTML !== nextHtml) item.innerHTML = nextHtml;
  if (typeof MutationObserver === 'function' && wandObserverTarget !== menu) {
    wandObserver?.disconnect();
    wandObserver = null;
    wandObserverTarget = null;
    try {
      const obs = new MutationObserver(() => {
        const curMenu = document.getElementById('extensionsMenu');
        if (curMenu && !curMenu.querySelector('#ce-wand-menu-item')) {
          mountWandMenuItem();
        }
      });
      obs.observe(menu, { childList: true });
      wandObserver = obs;
      wandObserverTarget = menu;
    } catch {
      /* ignore observer failure in stub DOM */
    }
  }
  return item;
}

function applyNsfwMode(next: boolean, btn?: HTMLButtonElement | null) {
  if (!E?.campaign?.() || typeof E.setNsfwMode !== 'function') return;
  if (btn) btn.disabled = true;
  void Promise.resolve(E.setNsfwMode(next))
    .then(() => {
      refreshUi();
    })
    .catch((err) => reportError('nsfw', err))
    .finally(() => {
      if (btn) btn.disabled = false;
    });
}

export function openGraph(opts?: Parameters<GraphPanel['openAt']>[0]) {
  syncHostTheme();
  if (opts) graphPanel?.openAt(opts);
  else graphPanel?.toggle(true);
}

function studio(draft?:Draft){
  if (!mayReadOriginal()) return;
  syncHostTheme();
  openWorldStudio(H,E,{refresh:refreshUi,configured:()=>!!getSettings().taskProfileId,start:openBindWizard,preview(pack,back){
    if (!mayReadOriginal()) return;
    packPreview={label:pack.pack.title,pack,origin:parseOriginLabel(pack.pack.calendar.origin_label)};
    resumeStudio=back;
    openGraph();
  }},draft);
}

function openAtlasPanel(openOpts?: Parameters<typeof openAtlas>[6]){
  if(isMultiCardGroupChat()){toast('info',t('groupUnsupported'));return;}
  if(isNoCharacterChatOpen()){
    toast('info',getLang()==='en'
      ?'Open a single character card chat first before opening Worldbook Analysis.'
      :'请先打开一张单人角色卡的对话，再进行世界书解析');
    return;
  }
  if (!mayReadOriginal()) return;
  const atlasIntent = captureUiActionIntent('update');
  syncHostTheme();
  void openAtlas(
    H,
    E,
    studio,
    undefined,
    undefined,
    (text,meta)=>void runPinnedUpdateOrRelink(atlasIntent,text,meta),
    {
      ...openOpts,
      onProfilesChanged:()=>{
        const hub=document.querySelector<HTMLDialogElement>('#ce-hub');
        if(hub?.open)renderHubContent(hub);
        refreshUi();
      },
      onOpenConvergence:(handoff)=>{
        openConvergencePanel({
          initialTab:handoff.secondaryMotherIds.length>=1?'forge':'library',
          presetHandoff:handoff,
        });
      },
    },
  ).catch(e=>reportError('atlas',e));
}

let bindTip:{text:string;current:()=>boolean}|undefined;
function openCheckupPanel(){
  bindTip=undefined;
  const checkupIntent = captureUiActionIntent('update');
  syncHostTheme();
  void openCheckup(H,E,{
    settings:getSettings,
    saveSettings:()=>ctx().saveSettingsDebounced?.(),
    openBridge:()=>openCardBridge(H,E,getSettings,refreshUi),
    openLoreManager:()=>openLorePanel(),
    onSyncPack:(text,meta)=>void runPinnedUpdateOrRelink(checkupIntent,text,meta),
    onChanged:refreshUi,
    openAtlasIncremental:opts=>openAtlasPanel({initialView:opts?.initialView,autoIncremental:opts?.autoIncremental}),
    openProfiles:()=>void openWorldProfilesDialog().catch(e=>reportError('world-profiles',e)),
  }).catch(e=>reportError('checkup',e));
}
function openLorePanel(){
  if(!mayReadOriginal())return;
  syncHostTheme();
  void openLoreManager(H,E,{onChanged:refreshUi}).catch(e=>reportError('lore-manager',e));
}
function openVectorPanel(){
  syncHostTheme();
  void openVectorRecallDialog({
    host:H,
    engine:E,
    settings:getSettings,
    saveSettings:()=>ctx().saveSettingsDebounced?.(),
    onChanged:()=>{
      const hub=document.querySelector<HTMLDialogElement>('#ce-hub');
      if(hub?.open)renderHubContent(hub);
      refreshUi();
    },
  }).catch(e=>reportError('vector-recall',e));
}
function refreshTaskPresetRow(){
  const rows=document.querySelectorAll<HTMLElement>('#canon-engine-settings .canon-preset-row, #ce-settings-panel .canon-preset-row');
  if(!rows.length)return;
  const tp=taskPresetSummary(getSettings().taskPrePrompt);
  for(const row of rows){
    row.classList.toggle('is-on',tp.enabled);
    const summaryEl=row.querySelector<HTMLElement>('[data-tp-summary]');
    if(summaryEl)summaryEl.textContent=tp.text;
  }
}
function openTaskPresetPanel(){
  syncHostTheme();
  openTaskPresetDialog({
    read:()=>normalizeTaskPrePrompt(getSettings().taskPrePrompt),
    write:(next:TaskPrePromptSettings)=>{
      const cur=getSettings();
      const norm=normalizeTaskPrePrompt(next);
      if(!norm.enabled&&!norm.text.trim()){
        delete cur.taskPrePrompt;
      }else{
        cur.taskPrePrompt=norm;
      }
      ctx().saveSettingsDebounced?.();
      refreshTaskPresetRow();
    },
  });
}
function workshopOpts(){
  const wsIntent = captureUiActionIntent('update');
  return {
    openCheckup:openCheckupPanel,
    openLore:openLorePanel,
    onSyncPack:(text:string,meta?:PackUpdateMeta)=>void runPinnedUpdateOrRelink(wsIntent,text,meta),
    applyPromptPatch:(patch:{mode?:'legacy'|'guided'|'character';scene?:string;status?:string;exclude?:string})=>{
      const c=ctx(),card=c.characters?.[c.characterId],camp=H.getCampaign();
      const keys=scopeKeys(H.isGroup()?'':card?.avatar||'',H.isGroup()?null:camp);
      const chatKey=keys.find(k=>k.startsWith('chat-'));
      if(!chatKey)return;
      const s=getSettings();
      const cur=structuredClone(s.promptBook?.[chatKey]?.current??{});
      if(patch.mode!==undefined)cur.mode=patch.mode;
      if(patch.scene!==undefined)cur.scene=patch.scene;
      if(patch.status!==undefined)cur.status=patch.status;
      if(patch.exclude!==undefined)cur.exclude=patch.exclude;
      s.promptBook=savePage(s.promptBook,chatKey,cur);
      c.saveSettingsDebounced?.();
      refreshUi();
    },
  };
}
function renderHubContent(dialog: HTMLDialogElement){
  const camp=E.campaign(),monitor=camp&&monitorCenter(H);
  if(monitor)monitor.onOpenPrompts=()=>openPrompts(H,E,getSettings);
  const pi=camp?.enabled?E.playerIdentityView?.():null;
  const piMatches=pi&&!pi.sourceId?pi.candidates.filter(c=>c.matched&&c.id!==pi.playerId).length:0;
  const nextProg=camp?.enabled&&camp.originalOrder?E.originalProgress():null;
  const nextRank=camp?.originalOrder&&nextProg&&nextProg.at<camp.originalOrder.ids.length?nextProg.at+1:0;
  const orderDesc=camp?.originalOrder?(nextRank?'下一幕 第 '+nextRank+' 幕 · 含剧透':'顺位已走完 · 含剧透'):'按日历参考 · 含剧透';
  const monWarn=!!monitor?.needsAttention;
  const monRun=!!(monitor?.latest&&!monitor.latest.ended);
  const act=(key:Parameters<typeof symbol>[0],label:string,action:string=key,desc='',extra='')=>
    `<button type="button" data-act="${action}" ${extra}>${symbol(key)}<span>${esc(label)}${desc?'<small>'+esc(desc)+'</small>':''}</span></button>`;
  const mutedCount=(camp?.worldSettings?.overrides||[]).filter(o=>o.kind==='lore'&&o.action==='disable').length;
  const isEn=getLang()==='en';
  const activePacing=currentPacing();
  const blockedTopics=camp?.enabled?topicBlockCount():0;
  const lwMode=currentLivingWorldMode();
  const lwNsfw=!!(E.nsfwMode?.()??camp?.nsfwMode);
  const lwUnread=camp?.enabled&&!lwNsfw&&lwMode!=='off'?livingWorldUnreadCount():0;
  const lwModeLabel=isEn?LIVING_WORLD_META[lwMode].en:LIVING_WORLD_META[lwMode].zh;
  const baseCard = baseCardKey();
  const wpReg = baseCard ? getCardProfileRegistry(baseCard, getSettings().worldProfiles) : { version: 1 as const, profiles: [] };
  const wpActiveId = baseCard ? activeWorldProfileId() : DEFAULT_WORLD_PROFILE_ID;
  const wpLabel = baseCard ? formatProfileLabel(baseCard, wpActiveId, getSettings().worldProfiles) : null;
  const profileHint = baseCard && (wpReg.profiles.length > 0 || wpActiveId !== DEFAULT_WORLD_PROFILE_ID) && wpLabel
    ? `<button type="button" class="ch-profile-hint" data-jump="profiles"><span>世界观档案：<b>${isBlind() ? '当前档案' : esc(wpLabel.name)}</b></span> <span>· 切换 / 管理</span></button>`
    : '';
  const nsfwBar=camp?.enabled
    ? `<section class="ch-nsfw-row${lwNsfw?' is-on':''}" aria-label="${isEn?'NSFW Quiet Mode':'NSFW 免打扰'}">
        <div class="ch-nsfw-copy">
          <span class="ch-nsfw-title">${isEn?'NSFW Quiet Mode':'NSFW 免打扰'}</span>
          <small class="ch-nsfw-desc">${isEn?'Pause Living World nudges & extra review during intimate scenes; click again anytime to turn off':'亲密场景暂止活世界打扰与多余审稿，随时再点即关'}</small>
        </div>
        <button type="button" class="ch-nsfw-toggle${lwNsfw?' is-on':''}" data-act="toggle-nsfw" role="switch" aria-checked="${lwNsfw}" aria-pressed="${lwNsfw}">
          <span class="ch-nsfw-state">${lwNsfw?(isEn?'On':'已开启'):(isEn?'Off':'已关闭')}</span>
        </button>
      </section>`
    : '';
  const pacingBar=camp?.enabled
    ? `<section class="ch-pacing" aria-label="${isEn?'Narrative pacing':'叙事节奏'}">
        <span class="ch-pacing-lbl">${isEn?'Pacing':'叙事节奏'}</span>
        <div class="ch-pacing-seg" role="group" aria-label="${isEn?'Narrative pacing':'叙事节奏'}">
          ${NARRATIVE_PACINGS.map(tier=>{
            const meta=PACING_META[tier];
            const on=activePacing===tier;
            return `<button type="button" class="ch-pacing-btn${on?' is-on':''}" data-pacing="${tier}" aria-pressed="${on}" title="${esc(isEn?meta.descEn:meta.descZh)}">${esc(isEn?meta.en:meta.zh)}</button>`;
          }).join('')}
        </div>
      </section>`
    : '';
  const activeAnchorPolicy = currentHardAnchorPolicy();
  const anchorPolicyLabelText = tOr('anchorPolicy_label', '主线收束策略', 'Anchor policy');
  const anchorPolicyBar = camp?.enabled
    ? `<section class="ch-anchor-policy" aria-label="${esc(anchorPolicyLabelText)}">
        <span class="ch-anchor-lbl">${esc(anchorPolicyLabelText)}</span>
        <div class="ch-anchor-seg" role="group" aria-label="${esc(anchorPolicyLabelText)}">
          ${HARD_ANCHOR_POLICIES.map((policy) => {
            const on = activeAnchorPolicy === policy;
            return `<button type="button" class="ch-anchor-btn${on ? ' is-active' : ''}" data-policy="${policy}" aria-pressed="${on}" title="${esc(anchorPolicyDesc(policy))}">${esc(anchorPolicyLabel(policy))}</button>`;
          }).join('')}
        </div>
      </section>`
    : '';
  const pulseHint=camp?.enabled
    ? (!lwNsfw&&lwUnread>0&&lwMode!=='off'
      ? `<button type="button" class="ch-pulse-hint" data-act="pulses"><span>${isEn?`Pulse · <b>${lwUnread}</b> new`:`风闻 · <b>${lwUnread}</b> 条新动态`}</span><span>${esc(lwModeLabel)} · ${isEn?'View ›':'查看 ›'}</span></button>`
      : `<button type="button" class="ch-pulse-hint is-quiet" data-act="pulses"><span>${lwNsfw?(isEn?'World Pulse · NSFW silenced':'风闻动态 · NSFW 静默中'):(isEn?`World Pulse · Living World: ${esc(lwModeLabel)}`:`风闻动态 · 活世界：${esc(lwModeLabel)}`)}</span><span>${isEn?'View ›':'查看 ›'}</span></button>`)
    : '';
  const topicHint=blockedTopics>0
    ? `<button type="button" class="ch-topic-hint" data-act="inspect-decisions"><span>${isEn?`<b>${blockedTopics}</b> blocked topic${blockedTopics>1?'s':''}`:`已屏蔽 <b>${blockedTopics}</b> 个话题`}</span><span>${isEn?'Manage ›':'管理 ›'}</span></button>`
    : '';
  const setupButtons=`${act('graph','世界书解析','atlas','配置 → 解析 → 审核 → 应用入库')}
      ${!camp?.enabled?act('recall','管理世界书条目','lore-manager','分类查看与静默屏蔽（不改原书）'):''}
      ${act('graph','编辑世界线草稿','studio','导入、核对或导出世界线资料包')}
      ${act('workshop',camp?'查看使用教程':'启动本局向导','guide','新手配置流程与分析模型连接')}`;
  const playButtons=camp?`${act('graph',isEn?t('wlTitle'):'查看世界线与因果图','graph','时间轴、因果图、人物档案与关系网')}
    ${camp.enabled?act('inspect','执行本局体检','checkup','查标签、SQL 同步与书源冲突')
      +act('recall','管理世界书屏蔽','lore-manager',mutedCount?`已本局静默屏蔽 ${mutedCount} 条（不改原书）`:'本局静默屏蔽冗余剧情与冲突')
      +act('clock','调整原作顺位','original-order',orderDesc)
      +act('inspect','核对玩家身份','player-identity',piMatches?'有 '+piMatches+' 位同名人物待核对':camp.playerIdentity?'已关联 · 查看或解除绑定':'核对本局与历史同名人物',piMatches?'data-attention="yes"':''):''}
    ${monitor?act('monitor',monWarn?'排查运行异常':monRun?'查看运行监控 · 运行中':'查看运行监控','monitor',monWarn?'查看拦截原因与修复建议':'请求耗时、阶段日志与诊断',monWarn?'data-attention="yes"':'')
      +act('assets','管理角色资产','assets','余额、随身物品与收支流水')
      +act('workshop','打开 AI 工作台','workshop','让 AI 查剧情并提案修改状态')
      +(matches(H)?act('recall',isEn?recallLabel():'配置记忆召回','recall',`${recallLabel()} · 测试查库与专项召回`):''):''}
    ${act('inspect',isEn?t('inspect'):'检查本局状态','inspect',blockedTopics>0?`玩家档案、事实、敌对 · 已屏蔽 ${blockedTopics} 个话题`:'玩家档案、事实、敌对与调试')}
    ${!E.isBusy()&&camp.enabled&&(hostIsWriter())?(E.pendingLeap()?act('leap',isEn?t('leapNext'):'继续时间跳跃','leap-next','继续下一段故事跳跃'):'')+act('leap',isEn?t('leap'):'发起时间跳跃','leap',t('m28_leapHubSub')):''}`:'';
  const vecCfg=normalizeVectorSettings(getSettings().vectorRecall);
  const prefsButtons=`${act('prompts','管理提示词与标签','prompts','叙事方案与预设正文/状态标签')}
    ${act('graph','配置变量桥接','bridge','读取原卡状态栏与 MVU 变量')}
    ${baseCard?act('graph',isEn?'World Profiles':'世界观档案','world-profiles',!isBlind() && wpLabel?(isEn?`Current: ${wpLabel.name} · create or switch`:`当前：${wpLabel.name} · 新建或切换`):(isEn?'Create or switch parallel worlds':'新建或切换平行世界档案'),'class="ch-world-profiles-btn"'):''}
    ${act('recall',isEn?'Semantic Vector Recall':'语义向量召回','vector-recall',vecCfg.enabled?(isEn?'Enabled · presets, backfill & cache':`已开启 · ${vecCfg.model||'向量召回与缓存'}`):(isEn?'Optional · SiliconFlow / Ollama semantic recall':'可选 · 硅基流动 / Ollama 语义召回'))}
    ${overview&&monitor?act('overview','展开本局速览','overview','查看时间、在场人物与随身背包')
      +act('power',overview?.enabled?'关闭悬浮速览窗':'开启悬浮速览窗','overview-switch',overview?.enabled?'当前已常驻显示在屏幕侧边':'打开常驻侧边悬浮速览'):''}`;
  const isPendingBackfill = !!camp && !E.isBusy() && (E.status.errorKind === 'pending_backfill' || camp.recoveryState.errorKind === 'pending_backfill');
  const pendingCount = E.status.pendingBackfillCount;
  const pendingBackfillBanner = isPendingBackfill
    ? `<section class="ch-backfill-guard" role="region" aria-label="${isEn ? 'Pending historical backfill' : '历史回填已暂停'}">
        <div class="ch-backfill-head">
          <strong>${isEn ? 'Auto-backfill paused' : '历史回填已暂停（防误消耗）'}</strong>
          ${typeof pendingCount === 'number' && pendingCount > 0 ? `<span class="ch-backfill-count">${isEn ? `${pendingCount} pending` : `${pendingCount} 条待解析`}</span>` : ''}
        </div>
        <p class="ch-backfill-msg">${esc(isBlind()?'有旧楼层等待处理，请选择接管范围。':camp?.recoveryState?.reason || E.status.message || '')}</p>
        <div class="ch-backfill-actions">
          <button type="button" class="ch-backfill-btn is-primary" data-act="adopt-latest"${E.status.historyDivergenceIndex !== undefined ? ' disabled' : ''}>${isEn ? 'Start from latest (0 calls)' : '从最新起跑（0 调用）'}</button>
          <button type="button" class="ch-backfill-btn is-recent" data-act="adopt-recent"${E.status.historyDivergenceIndex !== undefined ? ' disabled' : ''}>${isEn ? 'Read last N (model)' : '补读最近几条（可选条数）'}</button>
          <button type="button" class="ch-backfill-btn is-caution" data-act="retry">${E.status.historyDivergenceIndex !== undefined ? (isEn ? 'Review changes' : '核对改动并重建') : isEn ? 'Read all pending (model)' : '补读全部待处理消息'}</button>
        </div>
      </section>`
    : '';
  const uconSwitchBar = `<div class="ch-ucon-banner"><button type="button" class="ch-ucon-open-btn" data-act="open-unified-console">🧭 打开新版四分区主控台（本局 / 世界资料 / 运行与排错 / 设置）</button></div>`;
  dialog.innerHTML=`<header><b>世界织机</b><span>${camp?.enabled?'已启用 · 本局':'未启用'}</span><button type="button" data-act="close" aria-label="关闭">${symbol('close')}</button></header>
    ${uconSwitchBar}${pendingBackfillBanner}${profileHint}${nsfwBar}${anchorPolicyBar}${pacingBar}${pulseHint}${topicHint}
    ${camp?.enabled
      ? `<div class="ch-main">${playButtons}</div><h4>世界书与资料准备</h4><div>${setupButtons}</div><h4>偏好与悬浮工具</h4><div>${prefsButtons}</div>`
      : `<div class="ch-main">${setupButtons}</div>${camp?`<h4>当前本局</h4><div>${playButtons}</div>`:''}<h4>偏好与悬浮工具</h4><div>${prefsButtons}</div>`}`;
  const toggle=dialog.querySelector<HTMLButtonElement>('[data-act=overview-switch]');
  if(toggle){toggle.setAttribute('role','switch');toggle.setAttribute('aria-checked',String(!!overview?.enabled));}
}
function showHub(){
  syncHostTheme();
  if(getSettings()?.preferUnifiedConsole){
    openUnifiedConsole();
    return;
  }
  const dialog=document.querySelector<HTMLDialogElement>('#ce-hub')!;
  if(dialog.open)return;
  renderHubContent(dialog);
  dialog.showModal();
}
function mountStatus() {
  syncHostTheme();
  if (document.getElementById('canon-engine-status')) return;
  const el = document.createElement('div');
  el.id = 'canon-engine-status';
  el.className = 'canon-status';
  const anchor = document.getElementById('send_form');
  if (anchor?.parentElement) anchor.parentElement.insertBefore(el, anchor);
  else document.body.appendChild(el);
  const hub=document.createElement('dialog');
  hub.id='ce-hub';hub.className='canon-status';hub.setAttribute('aria-label','世界织机');
  document.body.append(hub);
  el.addEventListener('click', handle);
  hub.addEventListener('click', (ev) => {
    if (ev.target === hub) {
      if (hub.open) hub.close();
      return;
    }
    handle(ev);
  });
  function handle(ev:MouseEvent){
    const pacingBtn = (ev.target as HTMLElement).closest('[data-pacing]') as HTMLButtonElement | null;
    if (pacingBtn && hub.contains(pacingBtn)) {
      const tier = normalizePacing(pacingBtn.dataset.pacing);
      if (E.campaign() && typeof E.setPacing === 'function') {
        pacingBtn.disabled = true;
        void E.setPacing(tier)
          .then(() => {
            if (hub.open) renderHubContent(hub);
            refreshUi();
          })
          .catch((err) => reportError('pacing', err))
          .finally(() => { pacingBtn.disabled = false; });
      }
      return;
    }
    const policyBtn = (ev.target as HTMLElement).closest('[data-policy]') as HTMLButtonElement | null;
    if (policyBtn && hub.contains(policyBtn)) {
      const policy = normalizeHardAnchorPolicy(policyBtn.dataset.policy);
      if (E.campaign() && typeof E.setHardAnchorPolicy === 'function') {
        policyBtn.disabled = true;
        void E.setHardAnchorPolicy(policy)
          .then(() => {
            if (hub.open) renderHubContent(hub);
            refreshUi();
          })
          .catch((err) => reportError('anchor-policy', err))
          .finally(() => { policyBtn.disabled = false; });
      }
      return;
    }
    const jumpBtn = (ev.target as HTMLElement).closest('[data-jump]') as HTMLElement | null;
    if (jumpBtn) {
      const jump = jumpBtn.dataset.jump;
      if (jump === 'profiles') {
        if (hub.open) hub.close();
        void openWorldProfilesDialog().catch((err) => reportError('world-profiles', err));
        return;
      }
    }
    const b = (ev.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
    if (!b) return;
    const act = b.dataset.act;
    if(act==='hub'){showHub();return;}
    if(act==='open-unified-console'){if(hub.open)hub.close();openUnifiedConsole();return;}
    if(act==='toggle-nsfw'){applyNsfwMode(!E.nsfwMode?.(),b as HTMLButtonElement);return;}
    if(act==='nsfw-off'){applyNsfwMode(false,b as HTMLButtonElement);return;}
    if(hub.open)hub.close();
    if(act==='inspect-decisions'){openInspectorTab('decisions');return;}
    if(act==='atlas')openAtlasPanel();
    if (act === 'prompts') openPrompts(H,E,getSettings);
    if (act === 'studio') studio();
    if (act === 'guide') guide?.open();
    if (act === 'player-identity') {
      try { mayReadOriginal()&&openPlayerIdentity(E); } catch (err) { reportError('player-identity',err); }
    }
    if (act === 'original-order') {
      try { mayReadOriginal()&&openOriginalOrder(E, q => graphPanel?.openAt({ mode: 'pack', panel: 'overview', query: q })); } catch (err) { reportError('original-order',err); }
    }
    if (act === 'checkup') openCheckupPanel();
    if (act === 'lore-manager') openLorePanel();
    if (act === 'bridge') openCardBridge(H,E,getSettings,refreshUi);
    if (act === 'world-profiles') { void openWorldProfilesDialog().catch((err) => reportError('world-profiles', err)); return; }
    if (act === 'vector-recall') openVectorPanel();
    if (act === 'pulses') { openGraph({ mode: 'current', panel: 'pulses' }); return; }
    if (act === 'graph') openGraph();
    if (act === 'recall') showRecall(H, E);
    if (act === 'workshop') openWorkshop(H,E,getSettings,false,undefined,()=>openGraph(),workshopOpts());
    if (act === 'overview') overview?.open();
    if (act === 'overview-switch') overview?.toggle();
    if (act === 'assets') openWorkshop(H,E,getSettings,true,undefined,()=>openGraph(),workshopOpts());
    if (act === 'monitor') openMonitorPanel();
    if (act === 'monitor-copy') void monitorCenter(H)?.quickCopy();
    if (act === 'inspect') toggleInspector(true);
    if (act === 'cancel') E.cancel();
    if (act === 'retry') void confirmedRetry().catch(e => reportError('retry', e)).finally(refreshUi);
    if (act === 'adopt-latest') void chooseTakeover('latest').catch(e => reportError('adopt-latest', e)).finally(refreshUi);
    if (act === 'adopt-recent') void chooseTakeover('recent').catch(e => reportError('adopt-recent', e)).finally(refreshUi);
    if (act === 'diagnostic') {
      const rs = E.campaign()?.recoveryState;
      const st = E.status;
      const current = rs && rs.status !== 'ok' && (!st.errorKind || !rs.errorKind || st.errorKind === rs.errorKind);
      showFailureReport(diagnosticReport(current ? rs : { status: 'error', reason: st.message, errorKind: st.errorKind }), true);
    }
    if (act === 'details') {
      const rs = E.campaign()?.recoveryState;
      showFailureReport(rs?.status === 'conflict' ? conflictReport(rs) : E.settings.debug && E.lastReport ? E.lastReport : rs?.details);
    }
    if (act === 'copilot') showCopilot();
    if (act === 'save-only' && E.campaign()?.recoveryState.status === 'unsaved' && hostIsWriter() && !offlineNow()) {
      void E.retrySaveOnly().catch(e => reportError('save-only', e)).finally(refreshUi);
    }
    if (act === 'emergency-export') {
      openUnsavedEmergencyModal(safetyDeps(), {
        allowSafeRefresh: !E.hasPendingUnbindVerification(),
      });
    }
    if (act === 'recheck-pack') {
      void E.recheckPackStatus().then((out) => {
        toast(out.status === 'ok' ? 'info' : 'warning', out.status === 'ok' ? '资料包已重新连接并校验通过。' : `资料包状态：${out.status}`);
      }).catch((e) => reportError('recheck-pack', e)).finally(refreshUi);
    }
    if (act === 'goto') gotoConflict();
    if (act === 'branch') void branchFromConflict();
    if (act === 'leap') openLeapDialog();
    if (act === 'leap-next') { const p = E.pendingLeap(); openLeapDialog(p ? { final: p.final, description: p.description } : undefined); }
    if (act === 'temporal-pill') {
      const tab = b.dataset.temporalTab === 'rewind' ? 'rewind' : 'loop';
      openLeapDialog({ initialTab: tab });
    }
  }
}

function safeTemporalState() {
  try {
    return E?.temporalState?.() ?? null;
  } catch {
    return null;
  }
}

function safeTemporalSummary(): TemporalSummaryView {
  try {
    const s = E?.temporalSummary?.();
    if (s) return s;
  } catch {
    /* ignore in mock harnesses */
  }
  return {
    epoch: 0,
    saveAnchor: null,
    activeExcursion: null,
    ghostConduits: [],
    trialStubs: [],
    fogSegments: [],
    transitCorridors: [],
    travelerMemories: [],
    recentMilestones: [],
    candidateTravelers: [],
  };
}

/** 时间跳跃与时空操作: 3-tab dialog covering future leap/jump ({{time_leap:…}}), past rewind/excursion, and save anchor / death loop. */
export function openLeapDialog(prefill?: { final?: number; description?: string; title?: string; initialTab?: 'future' | 'rewind' | 'loop' }) {
  const camp = E.campaign();
  const st = E.current?.replay.state;
  if (!camp || !st) return;
  type LeapDialogTab = 'future' | 'rewind' | 'loop';
  const initialTab: LeapDialogTab = prefill?.initialTab === 'rewind' || prefill?.initialTab === 'loop'
    ? prefill.initialTab
    : 'future';
  const isEn = getLang() === 'en';
  const origin = camp.binding.originDate || null;
  const now = E.storyNow() ?? st.clock.lo;
  const spoilers = !!camp.uiPreferences?.spoilers;
  const summary = safeTemporalSummary();
  const label = (tick: number) => formatTick(tick, origin).replace(/ \(D-?\d+\)$/, '');
  const shortTick = (tick: number) => {
    const full = label(tick);
    return Math.floor(tick / 1440) === Math.floor(now / 1440) ? (full.split(' ').pop() || full) : full;
  };
  const shortDockLabel = (s: string) => s.replace(/^下一个自然时段（(.+)）$/, '$1');
  let dock: NextDockResult | null = null;
  try { dock = E.nextDock?.(spoilers) ?? null; } catch { dock = null; }
  const futureHidden = initialTab === 'future' ? '' : ' hidden';
  const rewindHidden = initialTab === 'rewind' ? '' : ' hidden';
  const loopHidden = initialTab === 'loop' ? '' : ' hidden';
  const dockHtml = dock ? `<div class="canon-dock-card" data-m28-pane="future"${futureHidden}>
      <div class="canon-dock-head">
        <strong class="canon-dock-title">⏩ 推进到下一件有事发生</strong>
        <span class="canon-dock-badge">${esc(dock.primary.label)}</span>
        <span class="canon-dock-time">${esc(formatTick(dock.primary.tick, origin))}</span>
        <span class="canon-dock-delta">${esc(formatDockDelta(dock.primary.deltaMin))}</span>
      </div>
      <div class="canon-dock-meta">${esc(dock.primary.reason)}</div>
      ${dock.currentActiveHint ? `<div class="canon-dock-hint">${esc(dock.currentActiveHint)}</div>` : ''}
      <div class="canon-dock-actions">
        <button type="button" class="menu_button" data-dock-pick="${dock.primary.tick}">选用此时刻</button>
        <button type="button" class="menu_button canon-dock-fill" data-dock-fill="${dock.primary.tick}">⏩ 一键填入回复框</button>
      </div>
      ${dock.alternatives.length ? `<div class="canon-dock-chips">${dock.alternatives.map((alt) =>
        `<button type="button" class="canon-dock-chip" data-dock-tick="${alt.tick}" aria-pressed="false" title="${esc(alt.reason)}">${esc(shortDockLabel(alt.label))} · ${esc(shortTick(alt.tick))} (${esc(formatDockDelta(alt.deltaMin))})</button>`
      ).join('')}</div>` : ''}
    </div>` : '';

  const renderTravelersBox = (group: 'future' | 'rewind' | 'loop', opts?: { hidden?: boolean; presetIds?: string[] }) => {
    const candidates = summary.candidateTravelers || [];
    const presetSet = opts?.presetIds?.length ? new Set(opts.presetIds) : null;
    const isChecked = (c: (typeof candidates)[number]) => Boolean(c.defaultChecked || (presetSet && presetSet.has(c.entityId)));
    const checkedCount = candidates.filter(isChecked).length;
    const isTeam = checkedCount >= 2;
    const badgeText = isTeam
      ? t('m28_travelersTeamBadge').replace('{n}', String(checkedCount))
      : t('m28_travelersSoloBadge');
    const chipsHtml = candidates.length
      ? `<div class="m28-traveler-list">${candidates.map((c) => {
          const on = isChecked(c);
          const roleTag = c.isPlayer ? (isEn ? 'You' : '你') : (c.inScene ? (isEn ? 'Here' : '在场') : '');
          return `<label class="m28-traveler-chip${on ? ' is-checked' : ''}" data-traveler-chip="${group}" data-entity-id="${esc(c.entityId)}">
            <input type="checkbox" class="m28-traveler-cb" data-traveler-cb="${group}" value="${esc(c.entityId)}"${on ? ' checked' : ''}>
            <span class="m28-traveler-name">${esc(c.name)}</span>
            ${roleTag ? `<small class="m28-traveler-tag">${esc(roleTag)}</small>` : ''}
          </label>`;
        }).join('')}</div>`
      : '';
    return `<div class="m28-travelers-box" data-traveler-group="${group}"${opts?.hidden ? ' hidden' : ''}>
      <div class="m28-travelers-head">
        <span class="m28-travelers-title">${esc(t('m28_travelersTitle'))}</span>
        <span class="m28-travelers-badge${isTeam ? ' is-team' : ''}" data-traveler-badge="${group}">${esc(badgeText)}</span>
      </div>
      ${chipsHtml}
      <div class="canon-hint m28-travelers-hint">${esc(t('m28_travelersHint'))}</div>
    </div>`;
  };

  const activeExcursion = summary.activeExcursion;
  const excursionBannerHtml = activeExcursion
    ? `<div class="m28-excursion-banner">
        <div class="m28-excursion-copy">${esc(t('m28_excursionActiveBanner')
          .replace('{t}', label(activeExcursion.departTick))
          .replace('{label}', activeExcursion.label || label(activeExcursion.targetTick)))}</div>
        <div class="canon-row"><button type="button" class="menu_button m28-excursion-exit-btn" data-m28-act="exit-excursion">🌀 ${esc(t('m28_excursionExitBtn'))}</button></div>
      </div>`
    : '';

  const pastMilestones = summary.recentMilestones || [];
  const defaultRewindMilestone = pastMilestones.find((m) => m.tick < now) ?? pastMilestones[0] ?? null;
  const milestonesHtml = pastMilestones.length
    ? `<div class="m28-field-group">
        <div class="m28-section-label">${esc(t('m28_rewindQuickMilestones'))}</div>
        <div class="m28-milestone-chips">${pastMilestones.map((m, idx) => {
          const shortTitle = [...m.title].length > 18 ? [...m.title].slice(0, 17).join('') + '…' : m.title;
          const isDef = defaultRewindMilestone === m;
          return `<button type="button" class="m28-milestone-chip${isDef ? ' is-selected' : ''}" data-milestone-idx="${idx}" data-milestone-tick="${m.tick}" data-milestone-msg="${esc(m.messageId ?? '')}" data-milestone-kind="${esc(m.kind)}" aria-pressed="${isDef}" title="${esc(`${m.label} · ${m.title}`)}">${esc(shortTick(m.tick))} · ${esc(shortTitle)}</button>`;
        }).join('')}</div>
      </div>`
    : '';

  const defaultLoopMilestone = pastMilestones.find((m) => m.tick < now) ?? null;

  const renderAnchorCardHtml = (anchor: TemporalSummaryView['saveAnchor'], stubs: TemporalSummaryView['trialStubs']) => {
    const loops = anchor ? stubs.filter((s) => s.anchorId === anchor.id).length : 0;
    const disableSet = Boolean(activeExcursion);
    const initialTickVal = anchor
      ? label(anchor.tick)
      : (defaultLoopMilestone ? label(defaultLoopMilestone.tick) : label(now));
    const initialLabelVal = anchor
      ? anchor.label
      : (defaultLoopMilestone ? defaultLoopMilestone.title : '');
    const loopMilestonesHtml = pastMilestones.length
      ? `<div class="m28-field-group m28-loop-milestones">
          <div class="m28-section-label">${esc(t('m28_loopQuickMilestones'))}</div>
          <div class="m28-milestone-chips">${pastMilestones.map((m, idx) => {
            const shortTitle = [...m.title].length > 18 ? [...m.title].slice(0, 17).join('') + '…' : m.title;
            const isSel = anchor
              ? m.tick === anchor.tick
              : defaultLoopMilestone === m;
            return `<button type="button" class="m28-milestone-chip m28-loop-milestone-chip${isSel ? ' is-selected' : ''}" data-loop-milestone-idx="${idx}" data-loop-milestone-tick="${m.tick}" data-loop-milestone-msg="${esc(m.messageId ?? '')}" data-loop-milestone-kind="${esc(m.kind)}" data-loop-milestone-title="${esc(m.title)}" aria-pressed="${isSel}" title="${esc(`${m.label} · ${m.title}`)}"${disableSet ? ' disabled' : ''}>${esc(shortTick(m.tick))} · ${esc(shortTitle)}</button>`;
          }).join('')}</div>
        </div>`
      : '';
    const statusText = anchor
      ? t('m28_loopAnchorActive')
          .replace('{label}', anchor.label)
          .replace('{t}', label(anchor.tick))
          .replace('{n}', String(loops))
      : t('m28_loopAnchorNone');
    const saveBtnLabel = anchor ? t('m28_loopUpdateAnchorBtn') : t('m28_loopSetAnchorBtn');

    return `<div class="m28-anchor-title">${anchor ? '★' : '📌'} ${esc(t('m28_loopAnchorTitle'))}</div>
      <div class="m28-anchor-status">${esc(statusText)}</div>
      ${loopMilestonesHtml}
      <div class="m28-anchor-time-row">
        <label class="m28-anchor-time-field">
          <span>${esc(t('m28_loopAnchorTimeLabel'))}</span>
          <input type="text" class="text_pole m28-anchor-time" value="${esc(initialTickVal)}" placeholder="${esc(t('leapToPh'))}"${disableSet ? ' disabled' : ''}>
        </label>
        <button type="button" class="menu_button m28-pin-now-btn" data-m28-act="set-anchor-now"${disableSet ? ' disabled' : ''}>📌 ${esc(t('m28_loopPinNowBtn'))}</button>
      </div>
      <div class="m28-anchor-time-check canon-hint"></div>
      <div class="m28-anchor-controls">
        <input type="text" class="text_pole m28-anchor-label" value="${esc(initialLabelVal)}" placeholder="${esc(t('m28_loopAnchorLabelPh'))}"${disableSet ? ' disabled' : ''}>
        <button type="button" class="menu_button m28-set-anchor-btn" data-m28-act="set-anchor"${disableSet ? ' disabled' : ''}>📌 ${esc(saveBtnLabel)}</button>
      </div>`;
  };

  let currentAnchor = summary.saveAnchor;
  let currentTrialStubs = summary.trialStubs;
  const hasAnchorInitial = Boolean(currentAnchor);
  const canTriggerLoopInitial = Boolean(currentAnchor && currentAnchor.tick < now);
  const deadlockInitial = Boolean(currentAnchor && currentAnchor.tick >= now);

  const hasLeapPrefill = typeof prefill?.final === 'number' || typeof prefill?.description === 'string';
  const heading = prefill?.title ?? t(hasLeapPrefill ? 'leapNextTitle' : 'leapTitle');
  const el = modal(`<h3>${esc(heading)}</h3>
    <div class="m28-leap-tabs" role="tablist" aria-label="${esc(heading)}">
      <button type="button" class="m28-leap-tab${initialTab === 'future' ? ' is-active' : ''}" role="tab" data-m28-tab="future" aria-selected="${initialTab === 'future'}">⏩ ${esc(t('m28_tabFuture'))}</button>
      <button type="button" class="m28-leap-tab${initialTab === 'rewind' ? ' is-active' : ''}" role="tab" data-m28-tab="rewind" aria-selected="${initialTab === 'rewind'}">⏪ ${esc(t('m28_tabRewind'))}</button>
      <button type="button" class="m28-leap-tab${initialTab === 'loop' ? ' is-active' : ''}" role="tab" data-m28-tab="loop" aria-selected="${initialTab === 'loop'}">↻ ${esc(t('m28_tabLoop'))}</button>
    </div>
    <div class="m28-leap-now">${t('leapNow')}: <b>${esc(label(now))}</b></div>
    ${dockHtml}
    <label data-m28-pane="future"${futureHidden}>${t('leapTo')} <input class="text_pole canon-leap-to" value="${esc(label(prefill?.final ?? now))}" placeholder="${esc(t('leapToPh'))}"></label>
    <div class="m28-leap-pane" data-m28-pane="future"${futureHidden}>
      <div class="canon-leap-check canon-hint"></div>
      <div class="canon-leap-chapters"></div>
      <div class="m28-mode-grid" role="group" aria-label="${esc(t('m28_tabFuture'))}">
        <button type="button" class="m28-mode-card is-selected" data-future-mode="normal" aria-pressed="true">
          <strong>${esc(t('m28_futureModeNormal'))}</strong>
          <small>${esc(t('m28_futureModeNormalDesc'))}</small>
        </button>
        <button type="button" class="m28-mode-card" data-future-mode="absence_jump" aria-pressed="false">
          <strong>⚡ ${esc(t('m28_futureModeJump'))}</strong>
          <small>${esc(t('m28_futureModeJumpDesc'))}</small>
        </button>
      </div>
      ${renderTravelersBox('future', { hidden: true })}
      <label>${t('leapDesc')} <textarea class="text_pole canon-leap-desc" rows="4" placeholder="${esc(t('leapDescPh'))}">${esc(prefill?.description || '')}</textarea></label>
      <div class="canon-hint">${esc(t('leapHint'))}</div>
    </div>
    <div class="m28-leap-pane" data-m28-pane="rewind"${rewindHidden}>
      ${excursionBannerHtml}
      ${milestonesHtml}
      <label>${esc(t('m28_rewindTargetLabel'))} <input type="text" class="text_pole m28-rewind-to" value="${esc(defaultRewindMilestone ? label(defaultRewindMilestone.tick) : '')}" placeholder="${esc(t('leapToPh'))}"></label>
      <div class="m28-rewind-check canon-hint"></div>
      <div class="m28-mode-grid" role="group" aria-label="${esc(t('m28_tabRewind'))}">
        <button type="button" class="m28-mode-card is-selected" data-rewind-mode="fork_ghost" aria-pressed="true">
          <strong>${esc(t('m28_rewindModeFork'))}</strong>
          <small>${esc(t('m28_rewindModeForkDesc'))}</small>
        </button>
        <button type="button" class="m28-mode-card" data-rewind-mode="past_excursion" aria-pressed="false">
          <strong>${esc(t('m28_rewindModeExcursion'))}</strong>
          <small>${esc(t('m28_rewindModeExcursionDesc'))}</small>
        </button>
      </div>
      ${renderTravelersBox('rewind')}
      <label>${esc(t('m28_rewindSummaryLabel'))} <input type="text" class="text_pole m28-rewind-summary" placeholder="${esc(t('m28_rewindSummaryPh'))}"></label>
    </div>
    <div class="m28-leap-pane" data-m28-pane="loop"${loopHidden}>
      <div class="m28-anchor-card${hasAnchorInitial ? '' : ' m28-anchor-empty'}" data-m28-anchor-card>${renderAnchorCardHtml(currentAnchor, currentTrialStubs)}</div>
      <div class="m28-loop-deadlock-warn" data-m28-loop-deadlock role="alert"${deadlockInitial ? '' : ' hidden'}>⚠️ ${esc(t('m28_loopSameTimeDeadlock'))}</div>
      <label>${esc(t('m28_loopCauseLabel'))} <input type="text" class="text_pole m28-loop-cause" placeholder="${esc(t('m28_loopCausePh'))}"${canTriggerLoopInitial ? '' : ' disabled'}></label>
      <label>${esc(t('m28_loopIntelLabel'))} <input type="text" class="text_pole m28-loop-intel" placeholder="${esc(t('m28_loopIntelPh'))}"${canTriggerLoopInitial ? '' : ' disabled'}></label>
      ${renderTravelersBox('loop', { presetIds: currentAnchor?.travelerEntityIds })}
      <div class="canon-hint m28-loop-safe-hint">${esc(t('m28_loopSafeHint'))}</div>
    </div>
    <div class="canon-row">
      <button type="button" class="menu_button canon-leap-ok" data-m28-pane="future"${futureHidden} disabled>${t('leapInsert')}</button>
      <button type="button" class="menu_button m28-rewind-ok" data-m28-pane="rewind"${rewindHidden} disabled>⏪ ${esc(t('m28_rewindSubmit'))}</button>
      <button type="button" class="menu_button m28-loop-ok" data-m28-pane="loop" data-m28-act="trigger-loop"${loopHidden}${canTriggerLoopInitial ? '' : ' disabled'}>↻ ${esc(t('m28_loopTriggerBtn'))}</button>
      <button type="button" class="menu_button" data-close>${t('close')}</button>
    </div>`);

  const span = (m: number) => { const d = Math.round(m / 1440); return d >= 730 ? `≈${Math.round(d / 365)} ${t('years')}` : d >= 60 ? `≈${Math.round(d / 30)} ${t('months')}` : d >= 1 ? `${d} ${t('days')}` : `${Math.round(m / 60)} ${t('hours')}`; };

  // Tab switching
  const tabBtns = Array.from(el.querySelectorAll<HTMLButtonElement>('[data-m28-tab]'));
  const paneNodes = Array.from(el.querySelectorAll<HTMLElement>('[data-m28-pane]'));
  const switchTab = (next: LeapDialogTab) => {
    for (const btn of tabBtns) {
      const on = btn.dataset.m28Tab === next;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', String(on));
    }
    for (const node of paneNodes) {
      node.hidden = node.dataset.m28Pane !== next;
    }
  };
  for (const btn of tabBtns) {
    btn.addEventListener('click', () => {
      const next = btn.dataset.m28Tab;
      if (next === 'future' || next === 'rewind' || next === 'loop') switchTab(next);
    });
  }

  // Traveler pickers (shared across all 3 tabs)
  const selectedTravelerIds = (group: 'future' | 'rewind' | 'loop'): string[] =>
    Array.from(el.querySelectorAll<HTMLInputElement>(`.m28-traveler-cb[data-traveler-cb="${group}"]`))
      .filter((cb) => cb.checked)
      .map((cb) => cb.value)
      .filter(Boolean);
  const syncTravelerGroup = (group: 'future' | 'rewind' | 'loop') => {
    const cbs = Array.from(el.querySelectorAll<HTMLInputElement>(`.m28-traveler-cb[data-traveler-cb="${group}"]`));
    let count = 0;
    for (const cb of cbs) {
      if (cb.checked) count++;
      cb.closest('.m28-traveler-chip')?.classList.toggle('is-checked', cb.checked);
    }
    const badge = el.querySelector<HTMLElement>(`[data-traveler-badge="${group}"]`);
    if (badge) {
      const isTeam = count >= 2;
      badge.classList.toggle('is-team', isTeam);
      badge.textContent = isTeam
        ? t('m28_travelersTeamBadge').replace('{n}', String(count))
        : t('m28_travelersSoloBadge');
    }
  };
  for (const cb of Array.from(el.querySelectorAll<HTMLInputElement>('.m28-traveler-cb'))) {
    cb.addEventListener('change', () => {
      const group = cb.dataset.travelerCb;
      if (group === 'future' || group === 'rewind' || group === 'loop') syncTravelerGroup(group);
    });
  }

  // --- Tab 1: Future leap & direct absence jump ---
  const to = el.querySelector('.canon-leap-to') as HTMLInputElement;
  const check = el.querySelector('.canon-leap-check') as HTMLElement;
  const ok = el.querySelector('.canon-leap-ok') as HTMLButtonElement;
  const chEl = el.querySelector('.canon-leap-chapters') as HTMLElement;
  const futureTravelersBox = el.querySelector<HTMLElement>('[data-traveler-group="future"]');
  const futureModeCards = Array.from(el.querySelectorAll<HTMLButtonElement>('[data-future-mode]'));
  let futureMode: LeapMode = 'normal';
  let chapters: { to: number; after: string | null }[] = [];
  const split = () => !!(el.querySelector('.canon-leap-split') as HTMLInputElement | null)?.checked;
  const setFutureMode = (next: LeapMode) => {
    futureMode = next;
    for (const card of futureModeCards) {
      const on = card.dataset.futureMode === next;
      card.classList.toggle('is-selected', on);
      card.setAttribute('aria-pressed', String(on));
    }
    if (futureTravelersBox) futureTravelersBox.hidden = next !== 'absence_jump';
  };
  for (const card of futureModeCards) {
    card.addEventListener('click', () => {
      setFutureMode(card.dataset.futureMode === 'absence_jump' ? 'absence_jump' : 'normal');
    });
  }
  const syncDockChips = (tick: number | null) => {
    for (const chip of Array.from(el.querySelectorAll<HTMLButtonElement>('.canon-dock-chip'))) {
      const on = tick !== null && Number(chip.dataset.dockTick) === tick;
      chip.classList.toggle('is-selected', on);
      chip.setAttribute('aria-pressed', String(on));
    }
  };
  const update = () => {
    const tick = parseLeapTime(to.value, origin);
    const bad = tick === null ? t('leapBad') : tick <= now ? t('leapBack').replace('{now}', label(now)) : '';
    check.textContent = bad || `→ ${formatTick(tick!, origin)} · ${t('leapSpan').replace('{span}', span(tick! - now))}`;
    check.classList.toggle('err', !!bad);
    ok.disabled = !!bad;
    syncDockChips(bad ? null : tick);
    // a leap across a lot of story goes in chapters (one reply each; the next one with 下一章)
    const was = chapters.length > 1 ? split() : true;
    chapters = bad ? [] : E.leapPlan(tick!)?.chapters || [];
    chEl.innerHTML = chapters.length > 1
      ? `<label class="checkbox_label"><input type="checkbox" class="canon-leap-split" ${was ? 'checked' : ''}> ${esc(t('leapSplit').replace('{n}', String(chapters.length)))}</label>
        <ol class="canon-list">${chapters.map((c) => `<li>→ ${esc(label(c.to))}${c.after ? ` <small>（${esc(t('leapAfter').replace('{x}', c.after))}）</small>` : ''}</li>`).join('')}</ol>`
      : '';
  };
  const applyDockTick = (tick: number) => {
    to.value = label(tick);
    update();
    try { to.dispatchEvent(new Event('change', { bubbles: true })); } catch { /* ignore in stub DOM */ }
  };
  const insertDirectiveAndClose = () => {
    const desc = (el.querySelector('.canon-leap-desc') as HTMLTextAreaElement).value.trim();
    const box = document.getElementById('send_textarea') as HTMLTextAreaElement | null;
    const final = parseLeapTime(to.value, origin);
    if (final === null || final <= now) return;
    const useSplit = chapters.length > 1 && split();
    const targetStr = useSplit ? label(chapters[0].to) : to.value.trim();
    const finalStr = useSplit ? label(final) : undefined;
    const travelerEntityIds = futureMode === 'absence_jump' ? selectedTravelerIds('future') : undefined;
    const head = formatLeapTag({
      target: targetStr,
      ...(finalStr ? { final: finalStr } : {}),
      mode: futureMode,
      ...(travelerEntityIds?.length ? { travelerEntityIds } : {}),
    });
    const text = `${head}${desc ? '\n' + desc : ''}`;
    if (box) {
      // a directive already in the box is replaced; the rest of what is there is kept after the description
      const old = box.value.replace(/\{\{\s*time_leap\s*[:：][^}]*\}\}\s*/i, '').trim();
      box.value = old ? `${text}\n${old}` : text;
      box.dispatchEvent(new Event('input', { bubbles: true }));
      box.focus();
    }
    el.remove();
  };
  to.addEventListener('input', update);
  update();
  el.querySelector<HTMLButtonElement>('[data-dock-pick]')?.addEventListener('click', (ev) => {
    const tick = Number((ev.currentTarget as HTMLElement).dataset.dockPick);
    if (Number.isFinite(tick)) applyDockTick(tick);
  });
  el.querySelector<HTMLButtonElement>('[data-dock-fill]')?.addEventListener('click', (ev) => {
    const tick = Number((ev.currentTarget as HTMLElement).dataset.dockFill);
    if (!Number.isFinite(tick)) return;
    applyDockTick(tick);
    insertDirectiveAndClose();
  });
  for (const chip of Array.from(el.querySelectorAll<HTMLButtonElement>('.canon-dock-chip'))) {
    chip.addEventListener('click', () => {
      const tick = Number(chip.dataset.dockTick);
      if (Number.isFinite(tick)) applyDockTick(tick);
    });
  }
  ok.addEventListener('click', insertDirectiveAndClose);

  // --- Tab 2: Past rewind & excursion ---
  const rewindTo = el.querySelector('.m28-rewind-to') as HTMLInputElement;
  const rewindCheck = el.querySelector('.m28-rewind-check') as HTMLElement;
  const rewindOk = el.querySelector('.m28-rewind-ok') as HTMLButtonElement;
  const rewindSummaryInput = el.querySelector('.m28-rewind-summary') as HTMLInputElement;
  const rewindModeCards = Array.from(el.querySelectorAll<HTMLButtonElement>('[data-rewind-mode]'));
  const milestoneChips = Array.from(el.querySelectorAll<HTMLButtonElement>('.m28-milestone-chip'));
  let rewindMode: 'fork_ghost' | 'past_excursion' = 'fork_ghost';
  let selectedAnchorMessageId: string | null | undefined = defaultRewindMilestone
    ? (defaultRewindMilestone.messageId ?? (defaultRewindMilestone.kind === 'start' ? null : undefined))
    : undefined;
  const syncMilestoneChips = (tick: number | null) => {
    for (const chip of milestoneChips) {
      const on = tick !== null && Number(chip.dataset.milestoneTick) === tick;
      chip.classList.toggle('is-selected', on);
      chip.setAttribute('aria-pressed', String(on));
    }
  };
  const updateRewind = () => {
    const raw = rewindTo.value.trim();
    const tick = raw ? parseLeapTime(raw, origin) : null;
    let bad = '';
    if (rewindMode === 'past_excursion' && activeExcursion) {
      bad = isEn ? 'End the current past visit before starting another.' : '请先结束当前过去游历，再开启新的游历。';
    } else if (!raw) {
      bad = isEn ? 'Pick a past milestone or enter a past time.' : '请点选历史节点或输入要回到的过往时刻。';
    } else if (tick === null) {
      bad = t('leapBad');
    } else if (tick > now) {
      bad = isEn ? 'Target time cannot be after the current story time.' : '回溯目标时刻不能晚于当前故事时间。';
    }
    const delta = tick !== null ? Math.max(0, now - tick) : 0;
    rewindCheck.textContent = bad || (delta > 0
      ? `← ${formatTick(tick!, origin)} · -${span(delta)}`
      : `← ${formatTick(tick!, origin)}`);
    rewindCheck.classList.toggle('err', !!bad);
    rewindOk.disabled = !!bad || typeof E.rewindTimeline !== 'function';
    syncMilestoneChips(bad ? null : tick);
  };
  for (const card of rewindModeCards) {
    card.addEventListener('click', () => {
      rewindMode = card.dataset.rewindMode === 'past_excursion' ? 'past_excursion' : 'fork_ghost';
      for (const c of rewindModeCards) {
        const on = c.dataset.rewindMode === rewindMode;
        c.classList.toggle('is-selected', on);
        c.setAttribute('aria-pressed', String(on));
      }
      updateRewind();
    });
  }
  for (const chip of milestoneChips) {
    chip.addEventListener('click', () => {
      const tick = Number(chip.dataset.milestoneTick);
      if (!Number.isFinite(tick)) return;
      rewindTo.value = label(tick);
      const msg = chip.dataset.milestoneMsg || '';
      selectedAnchorMessageId = msg ? msg : (chip.dataset.milestoneKind === 'start' ? null : undefined);
      updateRewind();
    });
  }
  rewindTo.addEventListener('input', () => {
    selectedAnchorMessageId = undefined;
    updateRewind();
  });
  updateRewind();

  const exitExcBtn = el.querySelector<HTMLButtonElement>('[data-m28-act="exit-excursion"]');
  exitExcBtn?.addEventListener('click', () => {
    if (typeof E.exitPastExcursion !== 'function') return;
    exitExcBtn.disabled = true;
    void E.exitPastExcursion()
      .then(() => {
        toast('info', isEn ? 'Ended past visit and returned to the main timeline.' : '已结束过去游历，顺利归返主时间线。');
        graphPanel?.refresh?.();
        refreshUi();
        el.remove();
      })
      .catch((err) => {
        exitExcBtn.disabled = false;
        reportError('exit-excursion', err);
      });
  });

  rewindOk.addEventListener('click', () => {
    if (typeof E.rewindTimeline !== 'function') return;
    const tick = parseLeapTime(rewindTo.value, origin);
    if (tick === null || tick > now) return;
    if (rewindMode === 'past_excursion' && activeExcursion) return;
    const sumText = rewindSummaryInput.value.trim();
    const travelers = selectedTravelerIds('rewind');
    rewindOk.disabled = true;
    void E.rewindTimeline({
      targetTick: tick,
      mode: rewindMode,
      ...(sumText ? { summary: sumText } : {}),
      travelerEntityIds: travelers,
      ...(selectedAnchorMessageId !== undefined ? { anchorMessageId: selectedAnchorMessageId } : {}),
    })
      .then(() => {
        const msg = rewindMode === 'fork_ghost'
          ? (isEn
            ? `Rewound to ${label(tick)}. The abandoned stretch is archived as a read-only past branch.`
            : `已回溯至 ${label(tick)}，旧线经过已收进只读残影档案，穿越者已携记忆抵达。`)
          : (isEn
            ? `Started past visit at ${label(tick)}. Your main timeline is safely preserved.`
            : `已前往 ${label(tick)} 开启过去游历，主时间线进度已安全保留。`);
        toast('info', msg);
        graphPanel?.refresh?.();
        refreshUi();
        el.remove();
      })
      .catch((err) => {
        rewindOk.disabled = false;
        reportError('rewind-timeline', err);
      });
  });

  // --- Tab 3: Safe save anchor & death loop ---
  const anchorCardEl = el.querySelector('[data-m28-anchor-card]') as HTMLElement;
  const deadlockWarnEl = el.querySelector('[data-m28-loop-deadlock]') as HTMLElement | null;
  const loopCauseInput = el.querySelector('.m28-loop-cause') as HTMLInputElement;
  const loopIntelInput = el.querySelector('.m28-loop-intel') as HTMLInputElement;
  const loopOkBtn = el.querySelector('.m28-loop-ok') as HTMLButtonElement;
  let selectedLoopAnchorMsgId: string | null | undefined = currentAnchor
    ? currentAnchor.anchorMessageId
    : defaultLoopMilestone
      ? (defaultLoopMilestone.messageId ?? (defaultLoopMilestone.kind === 'start' ? null : undefined))
      : undefined;

  const syncLoopTriggerGate = () => {
    const hasAnchor = Boolean(currentAnchor);
    const isSameTimeDeadlock = Boolean(currentAnchor && currentAnchor.tick >= now);
    const canTrigger = hasAnchor && !isSameTimeDeadlock && typeof E.triggerDeathLoop === 'function';
    if (deadlockWarnEl) deadlockWarnEl.hidden = !isSameTimeDeadlock;
    loopCauseInput.disabled = !canTrigger;
    loopIntelInput.disabled = !canTrigger;
    loopOkBtn.disabled = !canTrigger;
  };

  const saveAnchorWithOptions = (
    optsToSave: { tick: number; label: string; anchorMessageId?: string | null },
    busyBtn?: HTMLButtonElement | null,
  ) => {
    if (typeof E.setSaveAnchor !== 'function') return;
    const travelers = selectedTravelerIds('loop');
    if (busyBtn) busyBtn.disabled = true;
    void E.setSaveAnchor({
      ...(optsToSave.label ? { label: optsToSave.label } : {}),
      tick: optsToSave.tick,
      ...(optsToSave.anchorMessageId !== undefined ? { anchorMessageId: optsToSave.anchorMessageId } : {}),
      travelerEntityIds: travelers,
    })
      .then((saved) => {
        currentAnchor = saved;
        selectedLoopAnchorMsgId = saved.anchorMessageId;
        const fresh = safeTemporalSummary();
        currentTrialStubs = fresh.trialStubs;
        anchorCardEl.classList.remove('m28-anchor-empty');
        anchorCardEl.innerHTML = renderAnchorCardHtml(currentAnchor, currentTrialStubs);
        bindAnchorCardControls();
        syncLoopTriggerGate();
        toast('info', isEn
          ? `Safe checkpoint saved: ${saved.label} (${label(saved.tick)}).`
          : `已设安全存档点：${saved.label}（${label(saved.tick)}）。`);
        graphPanel?.refresh?.();
        refreshUi();
      })
      .catch((err) => {
        if (busyBtn) busyBtn.disabled = false;
        reportError('set-save-anchor', err);
      });
  };

  const bindAnchorCardControls = () => {
    const timeInput = anchorCardEl.querySelector<HTMLInputElement>('.m28-anchor-time');
    const timeCheck = anchorCardEl.querySelector<HTMLElement>('.m28-anchor-time-check');
    const lblInput = anchorCardEl.querySelector<HTMLInputElement>('.m28-anchor-label');
    const setBtn = anchorCardEl.querySelector<HTMLButtonElement>('[data-m28-act="set-anchor"]');
    const pinNowBtn = anchorCardEl.querySelector<HTMLButtonElement>('[data-m28-act="set-anchor-now"]');
    const loopChips = Array.from(anchorCardEl.querySelectorAll<HTMLButtonElement>('.m28-loop-milestone-chip'));

    const syncLoopChips = (tick: number | null) => {
      for (const chip of loopChips) {
        const on = tick !== null && Number(chip.dataset.loopMilestoneTick) === tick;
        chip.classList.toggle('is-selected', on);
        chip.setAttribute('aria-pressed', String(on));
      }
    };

    const validateAnchorTime = () => {
      if (!timeInput || !timeCheck || !setBtn) return;
      const raw = timeInput.value.trim();
      const tick = raw ? parseLeapTime(raw, origin) : null;
      let bad = '';
      if (activeExcursion) {
        bad = isEn ? 'Exit the active past visit before updating the main anchor.' : '当前处于过去游历中，请先返回主时间线再修改存档点。';
      } else if (!raw) {
        bad = isEn ? 'Pick a historical milestone or enter a checkpoint time.' : '请点选历史节点或输入存档点时刻。';
      } else if (tick === null) {
        bad = t('leapBad');
      } else if (tick > now) {
        bad = isEn ? 'Checkpoint time cannot be later than current story time.' : '安全存档点时刻不能晚于当前故事时间。';
      }
      const delta = tick !== null ? Math.max(0, now - tick) : 0;
      timeCheck.textContent = bad || (delta > 0
        ? (isEn ? `✓ ${formatTick(tick!, origin)} · ${span(delta)} earlier (ready for immediate death loop)` : `✓ ${formatTick(tick!, origin)} · 距今 ${span(delta)}（保存后可立即回归）`)
        : (isEn ? `✓ ${formatTick(tick!, origin)} · current moment (play forward before looping)` : `✓ ${formatTick(tick!, origin)} · 此刻（适合开战前插旗，推进后再回归）`));
      timeCheck.classList.toggle('err', !!bad);
      setBtn.disabled = !!bad || typeof E.setSaveAnchor !== 'function';
      syncLoopChips(bad ? null : tick);
    };

    for (const chip of loopChips) {
      chip.addEventListener('click', () => {
        const tick = Number(chip.dataset.loopMilestoneTick);
        if (!Number.isFinite(tick) || !timeInput) return;
        timeInput.value = label(tick);
        const msg = chip.dataset.loopMilestoneMsg || '';
        selectedLoopAnchorMsgId = msg ? msg : (chip.dataset.loopMilestoneKind === 'start' ? null : undefined);
        const mTitle = chip.dataset.loopMilestoneTitle || '';
        if (lblInput && mTitle) lblInput.value = mTitle;
        validateAnchorTime();
      });
    }

    timeInput?.addEventListener('input', () => {
      selectedLoopAnchorMsgId = undefined;
      validateAnchorTime();
    });

    setBtn?.addEventListener('click', () => {
      if (!timeInput) return;
      const tick = parseLeapTime(timeInput.value.trim(), origin);
      if (tick === null || tick > now) return;
      const lbl = lblInput?.value.trim() || '';
      saveAnchorWithOptions({
        tick,
        label: lbl,
        ...(selectedLoopAnchorMsgId !== undefined ? { anchorMessageId: selectedLoopAnchorMsgId } : {}),
      }, setBtn);
    });

    pinNowBtn?.addEventListener('click', () => {
      const lbl = lblInput?.value.trim() || '';
      selectedLoopAnchorMsgId = undefined;
      saveAnchorWithOptions({ tick: now, label: lbl }, pinNowBtn);
    });

    validateAnchorTime();
  };
  bindAnchorCardControls();
  syncLoopTriggerGate();

  loopOkBtn.addEventListener('click', () => {
    if (!currentAnchor || currentAnchor.tick >= now || typeof E.triggerDeathLoop !== 'function') return;
    const cause = loopCauseInput.value.trim();
    const intelGained = loopIntelInput.value.trim();
    const travelers = selectedTravelerIds('loop');
    const anchorLabel = currentAnchor.label;
    loopOkBtn.disabled = true;
    void E.triggerDeathLoop({
      ...(cause ? { cause } : {}),
      ...(intelGained ? { intelGained } : {}),
      travelerEntityIds: travelers,
    })
      .then((stub) => {
        toast('info', isEn
          ? `Death loop #${stub.attemptNo} complete: rewound to "${anchorLabel}" with memories preserved.`
          : `已触发第 ${stub.attemptNo} 次死亡回归，世界已退回「${anchorLabel}」，记忆与破局情报已带回。`);
        graphPanel?.refresh?.();
        refreshUi();
        el.remove();
      })
      .catch((err) => {
        loopOkBtn.disabled = false;
        reportError('trigger-death-loop', err);
      });
  });
}

/** " · $0.0352" when the provider reported what the turn cost ("+" when some calls reported nothing). */
function costPart(tk: import('../../core').TokenUsage): string {
  if (!tk.costUsd && !tk.diem) return '';
  return ` · ${formatUsd(tk.costUsd || 0)}${tk.costUnreported ? '+' : ''}${tk.diem ? ` · ${tk.diem} DIEM` : ''}`;
}
function costLines(tk: import('../../core').TokenUsage): string[] {
  if (!tk.costUsd && !tk.diem) return tk.calls ? [t('costNone')] : [];
  return [
    `${t('costLabel')} ${formatUsd(tk.costUsd || 0)}${tk.storyCostUsd !== undefined ? ` — ${t('tokStory')} ${formatUsd(tk.storyCostUsd || 0)} · ${t('tokAnalysis')} ${formatUsd((tk.costUsd || 0) - (tk.storyCostUsd || 0))}` : ''}${tk.diem ? ` · ${tk.diem} DIEM` : ''}`,
    ...(tk.costUnreported ? [t('costUnreported').replace('{n}', String(tk.costUnreported))] : []),
  ];
}

function renderStatus() {
  if (!document.getElementById('canon-engine-status')) mountStatus();
  const el = document.getElementById('canon-engine-status');
  if (!el) return;
  const camp = E.campaign();
  const launch=`<button type="button" id="canon-engine-top-button" class="canon-btn canon-top-toggle" data-act="hub" aria-haspopup="dialog" aria-controls="ce-hub">${symbol('graph')}世界织机</button>`;
  if (!camp) {
    overview?.update(undefined);
    const st = E.status;
    const needsAttention = E.isBusy() || !!st.canCancel || st.phase === 'reconciling' || st.phase === 'error' || st.errorKind === 'pending_backfill' || !!document.getElementById('ce-binding');
    const showBar = !!guideKey(H) && (!!getSettings?.()?.showBarWhenUnbound || needsAttention);
    const nextHtml = launch + '<small class="ce-welcome">世界书解析 · 本局未启用</small>';
    const statusKey = `nocamp|${showBar ? 1 : 0}|${nextHtml}`;
    el.hidden = !showBar;
    el.classList.toggle('ce-bar-hidden', !showBar);
    el.style.display = showBar ? '' : 'none';
    el.dataset.phase = 'disabled';
    delete el.dataset.errorKind;
    if (el !== lastStatusEl || statusKey !== lastStatusKey) {
      el.innerHTML = nextHtml;
      lastStatusEl = el;
      lastStatusKey = statusKey;
    }
    return;
  }
  const st = E.status;
  const isEn = getLang() === 'en';
  const phase = camp.enabled ? (H.isGroup() ? 'disabled' : st.phase) : 'disabled';
  const busy = E.isBusy() || !!st.canCancel || st.phase === 'reconciling';
  const lockOk = hostIsWriter();
  const conflict = !busy && camp.recoveryState.status === 'conflict';
  // The previous turn's failure stays in recoveryState until a turn succeeds; while a new operation runs,
  // show its progress, not the old error (live finding: "生成中" next to the last turn's Gateway Timeout).
  const err = phase === 'error' || (!busy && (camp.recoveryState.status === 'error' || camp.recoveryState.status === 'unsaved'));
  const pendingBackfill = !busy && (st.errorKind === 'pending_backfill' || camp.recoveryState.errorKind === 'pending_backfill');
  const notice = recoveryNotice(camp.recoveryState.status === 'unsaved', lockOk, !!H.writeConflict?.(), !camp.enabled);
  const needsAttention = busy || conflict || err || pendingBackfill || !!notice || !!document.getElementById('ce-binding');
  const showBar = Boolean(camp.enabled) || !!getSettings?.()?.showBarWhenUnbound || needsAttention;
  el.hidden = !showBar;
  el.classList.toggle('ce-bar-hidden', !showBar);
  el.style.display = showBar ? '' : 'none';
  let msg = '';
  if (notice && !busy) msg = notice.what + notice.safety + notice.next;
  else if(isBlind()&&(conflict||err))msg=(conflict?t('conflictMarker'):blindErrorLabel(camp.recoveryState.errorKind||st.errorKind||'',camp.recoveryState.diagnostic?.step,isEn))+(isEn?' · Details hidden':' · 盲玩已隐藏原始详情');
  else if (conflict) msg = t('conflictMarker') + (camp.recoveryState.reason ? ` (${camp.recoveryState.reason.slice(0, 160)})` : '');
  else if (err) msg = `${labelForError(camp.recoveryState.errorKind || st.errorKind || '')}: ${(camp.recoveryState.reason || st.message || '').slice(0, 220)}`;
  else if (busy) msg = isBlind()?'正在处理本轮…':st.message;
  const tm = E.lastTimings;
  const dur = (ms:number) => {
    if(ms<1000)return Math.max(0,ms)+' ms';
    const seconds=Math.round(ms/1000);
    return seconds>=60?Math.floor(seconds/60)+'m'+seconds%60+'s':seconds+'s';
  };
  const rp = tm?.reply;
  const replyBits = rp ? [
    rp.outputTokens ? `${t('outTokens')} ${rp.outputTokens}${rp.reasoningTokens ? ` (${t('thinking')} ${rp.reasoningTokens})` : ''}${rp.maxTokens ? ` / ${t('limit')} ${rp.maxTokens}` : ''}` : '',
    !isBlind() && rp.finish ? `finish_reason: ${rp.finish}` : '',
  ].filter(Boolean).join('\n') : '';
  const replyPart = rp ? ` · <span class="canon-reply${rp.finish === 'length' ? ' cut' : ''}" title="${esc(replyBits)}">${t('replyLen')} ${rp.chars}${t('charsUnit')}${rp.finish === 'length' ? ` ${t('cutOff')}` : ''}</span>` : '';
  const tk = tm?.tokens;
  const tokenPart = tk && tk.calls && tk.input + tk.output > 0 ? ` · <span class="canon-tokens" title="${esc([`${t('tokIn')} ${tk.input.toLocaleString()} · ${t('tokOut')} ${tk.output.toLocaleString()} · ${tk.calls} ${t('tokCalls')}`, ...(tk.storyInput !== undefined ? [`${t('tokStory')} ${((tk.storyInput || 0) + (tk.storyOutput || 0)).toLocaleString()} · ${t('tokAnalysis')} ${(tk.input + tk.output - (tk.storyInput || 0) - (tk.storyOutput || 0)).toLocaleString()}`] : []), ...(tk.unreported ? [t('tokUnreported').replace('{n}', String(tk.unreported))] : []), ...costLines(tk), ...(tk.backup?.length ? [t('backupUsed').replace('{n}', String(tk.backup.length)), ...tk.backup] : []), t('tokNote')].join('\n'))}">${t('tokUsed')} ${(tk.input + tk.output).toLocaleString()} Token${tk.unreported ? '+' : ''}${costPart(tk)}${tk.backup?.length ? ` · ${t('backupShort').replace('{n}', String(tk.backup.length))}` : ''}</span>` : '';
  // answers a game before got for the same question (the pack's memo): not asked again, not paid for
  const memoPart = (tm?.memo ? ` · <span class="canon-memo" title="${esc(t('memoNote'))}">${t('memoUsed').replace('{n}', String(tm.memo))}</span>` : '')
    + (tm?.memoStale?.length ? ` · <span class="canon-memo" title="${esc(t('memoStaleNote'))}">${t('memoStale').replace('{steps}', tm.memoStale.map((s) => t('step_' + s)).join('、'))}</span>` : '');
  const vecEnabled = normalizeVectorSettings(getSettings?.()?.vectorRecall).enabled;
  const vt = vecEnabled ? getLastVectorTelemetry() : null;
  const vecPart = vt
    ? ` · <span class="canon-vector${vt.state === 'fallback' ? ' is-warn' : ''}" title="${isBlind() ? '记忆召回' : esc(vt.detail || vt.summary)}">${isBlind() ? '记忆召回' : esc(vt.summary)}</span>`
    : '';
  const monitor=monitorCenter(H);
  if(monitor)monitor.onOpenPrompts=()=>openPrompts(H,E,getSettings);
  const timing = !busy && !conflict && tm && tm.steps.length
    ? `<span class="canon-timing" title="${esc([...tm.steps.map((s) => `${t('step_' + s.step)}: ${dur(s.ms)}${s.count > 1 ? ` ×${s.count}` : ''}${s.retries ? ` (${t('resent')} ${s.retries})` : ''}`), ...(!isBlind() && E.settings.debug && tm.repairs?.length ? tm.repairs.flatMap((v, i) => ['', `${t('repairWhy').replace('{n}', String(i + 1))}:`, ...v.map((x) => `- ${x}`)]) : []), ...(!isBlind() && tm.rejects?.length ? ['', `${t('resentWhy')}:`, ...tm.rejects] : []), ...(!isBlind() && tm.fixes?.length ? ['', `${t('fixedWhy')}:`, ...tm.fixes] : [])].join('\n'))}"><span class="canon-timing-title">${getLang()==='en'?'By first start · repeated steps combined':'按首次开始排序 · 同一步骤合并显示'}</span>${tm.steps.map((s,i)=>`<span class="canon-time-row"><small>${String(i+1).padStart(2,'0')}</small><span>${esc(t('step_'+s.step))}${s.count>1?' ×'+s.count:''}${s.retries?' · '+esc(t('resent'))+' '+s.retries:''}</span><b>${dur(s.ms)}</b></span>`).join('')}${replyPart}${tokenPart}${memoPart}${vecPart}${monitor?`<div class="canon-timing-foot"><button type="button" class="canon-btn" data-act="monitor">${symbol('monitor')}<span>${monitor.needsAttention?'查看运行监控（有异常）':'查看运行监控详情'}</span></button></div>`:''}</span>`
    : '';
  el.dataset.phase = conflict ? 'conflict' : pendingBackfill ? 'paused-guard' : phase;
  if (pendingBackfill) el.dataset.errorKind = 'pending_backfill';
  else delete el.dataset.errorKind;
  overview?.update(monitor);
  const act=(key:Parameters<typeof symbol>[0],label:string,extra='',action:string=key)=>
    `<button type="button" class="canon-btn" data-act="${action}" ${extra}>${symbol(key)}<span>${esc(label)}</span></button>`;

  let quickPills='';
  if(camp.enabled&&!busy&&!conflict&&!err&&E.current){
    const now=E.storyNow()??E.current.replay.state.clock.lo;
    const clockText=formatTick(now,camp.binding.originDate).split(' ').slice(0,2).join(' ');
    quickPills+=`<button type="button" class="canon-btn canon-quick-pill" data-act="graph" title="打开世界线">${symbol('clock')}<span>${esc(clockText)}</span></button>`;
    const tempState = safeTemporalState();
    const activeExcursion = tempState?.activeExcursion ?? null;
    const trialCount = tempState?.trialStubs?.length ?? 0;
    const saveAnchor = tempState?.saveAnchor ?? null;
    if (activeExcursion || trialCount > 0 || saveAnchor) {
      let pillClass = 'ce-temporal-pill';
      let pillText = '';
      let pillTitle = '';
      let pillTab: 'rewind' | 'loop' = 'loop';
      if (activeExcursion) {
        const excTime = formatTick(activeExcursion.currentLocalTick ?? activeExcursion.targetTick, camp.binding.originDate).replace(/ \(D-?\d+\)$/, '');
        pillClass += ' is-excursion';
        pillText = `🌀 ${t('m28_statusExcursionPill').replace('{t}', excTime)}`;
        pillTitle = activeExcursion.label || pillText;
        pillTab = 'rewind';
      } else if (trialCount > 0) {
        pillClass += ' is-loop';
        pillText = `↻ ${t('m28_statusLoopPill').replace('{n}', String(trialCount))}`;
        pillTitle = saveAnchor ? `${saveAnchor.label} · ${pillText}` : pillText;
        pillTab = 'loop';
      } else if (saveAnchor) {
        const rawLabel = saveAnchor.label || formatTick(saveAnchor.tick, camp.binding.originDate).replace(/ \(D-?\d+\)$/, '');
        const shortAnchor = [...rawLabel].length > 10 ? [...rawLabel].slice(0, 9).join('') + '…' : rawLabel;
        pillText = `⚓ ${t('m28_statusAnchorPill').replace('{label}', shortAnchor)}`;
        pillTitle = `${rawLabel} · ${formatTick(saveAnchor.tick, camp.binding.originDate)}`;
        pillTab = 'loop';
      }
      quickPills += `<button type="button" class="${pillClass}" data-act="temporal-pill" data-temporal-tab="${pillTab}" title="${esc(pillTitle)}"><span>${esc(pillText)}</span></button>`;
    }
    if(camp.originalOrder){
      const prog=E.originalProgress();
      const nextIdx=prog&&prog.at<camp.originalOrder.ids.length?prog.at:-1;
      const nextRow=nextIdx>=0?camp.originalLine?.find(r=>r.id===camp.originalOrder!.ids[nextIdx]):undefined;
      if(nextRow){
        const beatTitle=camp.uiPreferences?.spoilers?nextRow.title:'盲玩隐藏';
        const shortTitle=[...beatTitle].length>11?[...beatTitle].slice(0,10).join('')+'…':beatTitle;
        quickPills+=`<button type="button" class="canon-btn canon-quick-pill canon-next-pill" data-act="original-order" title="${esc('下一幕：第 '+(nextIdx+1)+' 幕 '+beatTitle)}"><span>${esc('第 '+(nextIdx+1)+' 幕 · '+shortTitle)}</span></button>`;
      }
    }
  }
  const isUnsaved = camp.recoveryState?.status === 'unsaved';
  const emergencyAction = (!busy && notice)
    ? `<button type="button" class="canon-btn" data-act="emergency-export" title="默认仅在本机复制或导出待抢救正文，切勿使用酒馆原生保存检查点覆盖">${isEn ? 'Protect & recover' : '保护正文与恢复'}</button>`
    : '';
  const actions=`${busy && st.canCancel!==false?act('close',t('cancel'),'','cancel'):''}
    ${emergencyAction}
    ${!busy && notice?.canSave && !E.hasPendingUnbindVerification() ? '<button type="button" class="canon-btn" data-act="save-only">只补存（不调用模型）</button>' : ''}
    ${!busy && !isUnsaved && pendingBackfill
      ? `<button type="button" class="canon-btn ce-backfill-latest" data-act="adopt-latest"${lockOk && st.historyDivergenceIndex === undefined ? '' : ' disabled'}>${isEn ? 'Start from latest (0 calls)' : '从最新起跑（0 调用）'}</button>
        <button type="button" class="canon-btn ce-backfill-recent" data-act="adopt-recent"${lockOk && st.historyDivergenceIndex === undefined ? '' : ' disabled'}>${isEn ? 'Read last N (model)' : '补读最近几条（可选条数）'}</button>
        <button type="button" class="canon-btn ce-backfill-retry" data-act="retry"${lockOk ? '' : ' disabled'}>${st.historyDivergenceIndex !== undefined ? (isEn ? 'Review changes' : '核对改动并重建') : isEn ? 'Read all pending (model)' : '补读全部待处理消息'}</button>
        <button type="button" class="canon-btn" data-act="diagnostic" title="${esc(t('diagnostic'))}">${t('reportOpen')}</button>`
      : !busy && (err || conflict)
        ? `${lockOk && !isUnsaved ? `<button type="button" class="canon-btn" data-act="retry">${t('retry')}</button>` : ''}
          <button type="button" class="canon-btn" data-act="diagnostic" title="${esc(t('diagnostic'))}">${t('reportOpen')}</button>`
        : ''}
    ${monitor?`<button class="canon-btn" data-act="monitor-copy" style="display:${monitor.needsAttention?'inline-flex':'none'}">复制诊断</button>`:''}`;
  const focus=el.contains(document.activeElement)?(document.activeElement as HTMLElement).dataset.act:undefined;
  const rawPausedGuard = t('phase_paused_guard');
  const pausedGuardLabel = rawPausedGuard !== 'phase_paused_guard'
    ? rawPausedGuard
    : (isEn ? 'Paused (guard)' : '已暂停保护');
  const phaseLabel = conflict
    ? t('phase_conflict')
    : pendingBackfill
      ? pausedGuardLabel
      : t('phase_' + phase);
  const nsfwOn = !!(camp.enabled && (E.nsfwMode?.() ?? camp.nsfwMode));
  const nsfwPill = nsfwOn
    ? `<button type="button" class="ce-nsfw-pill" data-act="nsfw-off" title="${isEn ? 'Click to turn off NSFW Quiet Mode' : '点击关闭 NSFW 免打扰'}">${isEn ? 'NSFW Quiet ×' : 'NSFW 免打扰 ×'}</button>`
    : '';
  const nextHtml = `${launch}<div class="canon-line">
    <span class="canon-flag"><span class="canon-dot"></span><span class="canon-phase">${esc(phaseLabel)}</span></span>
    ${quickPills}${nsfwPill}
    <span class="canon-msg${notice && !busy ? ' ce-save-alert' : ''}" role="status" title="${esc(msg)}"><span data-stage>${esc(monitor?.liveLabel()||'')}</span><span>${esc(msg)}</span></span>
    ${!camp.enabled?'<small class="ce-welcome"></small>':''}
    ${timing && tm ? `<details class="canon-stats" ${el.querySelector('.canon-stats[open]') ? 'open' : ''}><summary title="${t('wlDuration')}">${t('lastTurn')} ${dur(tm.totalMs)}${rp?.finish === 'length' ? ' · ' + t('cutOff') : ''}</summary>${timing}</details>` : ''}
    ${actions}
      ${!busy && ((err && camp.recoveryState.details) || (conflict && camp.recoveryState.reason) || (E.settings.debug && E.lastReport)) ? `<button class="menu_button canon-btn" data-act="details">${t('details')}</button>` : ''}
      ${conflict ? `<button class="menu_button canon-btn" data-act="goto">${t('editIt')}</button>${lockOk && !isUnsaved ? `<button class="menu_button canon-btn" data-act="branch">${t('branchRegen')}</button>` : ''}` : ''}
      ${E.copilot.phase !== 'idle' || (!busy && E.stuck()) ? `<button class="menu_button canon-btn${E.copilot.phase === 'pending' ? ' canon-cp-wait' : ''}" data-act="copilot" title="${esc(t('cpTip'))}">${t(E.copilot.phase === 'pending' ? 'cpPendingBtn' : 'cpBtn')}</button>` : ''}
    </div>
    ${monitor?'<div class="canon-track" aria-label="本轮生成阶段">'+monitor.stages()+'</div>':''}
    `;
  const phaseAttr = el.dataset.phase || '';
  const errAttr = el.dataset.errorKind || '';
  const statusKey = `${showBar ? 1 : 0}|${phaseAttr}|${errAttr}|${nextHtml}`;
  if (el !== lastStatusEl || statusKey !== lastStatusKey) {
    el.innerHTML = nextHtml;
    lastStatusEl = el;
    lastStatusKey = statusKey;
    if(focus)el.querySelector<HTMLElement>('[data-act="'+focus+'"]')?.focus({preventScroll:true});
  }
}

// ---------------------------------------------------------------------------------------------
function mountSettings() {
  const root = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
  if (!root || document.getElementById('canon-engine-settings')) return;
  const wrap = document.createElement('div');
  wrap.id = 'canon-engine-settings';
  wrap.innerHTML = `<div class="inline-drawer">
    <div class="inline-drawer-toggle inline-drawer-header"><b>${t('title')}</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div>
    <div class="inline-drawer-content"><div class="canon-settings-body"></div></div></div>`;
  root.appendChild(wrap);
  installTips();
  const drawerToggle = wrap.querySelector('.inline-drawer-toggle');
  const flushDirtyDrawer = () => {
    if (!settingsDrawerDirty) return;
    queueMicrotask(() => {
      if (settingsDrawerDirty) renderSettings(false, true);
    });
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        if (settingsDrawerDirty) renderSettings(false, true);
      });
    }
  };
  drawerToggle?.addEventListener('click', flushDirtyDrawer);
  document.querySelector('#extensions-settings-button .drawer-toggle')?.addEventListener('click', flushDirtyDrawer);
  wrap.addEventListener('click', onSettingsClick);
  wrap.addEventListener('change', onSettingsChange);
  // The file input lives outside the re-rendered drawer body: the drawer is redrawn while the
  // OS file dialog is open, which would otherwise detach the input and lose the selection.
  if (!document.getElementById('canon-engine-file')) {
    const fi = document.createElement('input');
    fi.type = 'file'; fi.accept = '.json,application/json'; fi.id = 'canon-engine-file'; fi.style.display = 'none';
    fi.addEventListener('change', () => { void onFileChosen(fi); });
    fi.addEventListener('cancel', () => {
      const intent = activeFilePickerIntent;
      activeFilePickerIntent = null;
      if (intent?.onReturn && validateUiActionIntent(intent).ok) intent.onReturn();
    });
    document.body.appendChild(fi);
  }
}

function livingModeFieldHtml(livingMode: LivingMode, isEn: boolean, quick = false): string {
  const label = isEn ? 'Roleplay impulse' : '扮演倾向';
  const hint = isEn
    ? 'Off by default; subtly nudges character stance behind the scenes without affecting your prose preset, toggle off anytime'
    : '默认关闭；开启后在幕后随机微调角色倾向，不影响文风预设，随时可关';
  return field(
    label,
    '',
    `<select class="text_pole" data-set="livingMode"${quick ? ' data-living-quick="1"' : ''} aria-label="${esc(label)}">` +
      `<option value="compliant" ${livingMode === 'compliant' ? 'selected' : ''}>${isEn ? 'Compliant' : '顺从配合'}</option>` +
      `<option value="natural" ${livingMode === 'natural' ? 'selected' : ''}>${isEn ? 'Natural (experimental)' : '自然活人（实验）'}</option>` +
    `</select>`,
    esc(hint),
  );
}

/** Single-source-of-truth HTML renderer shared by the extension drawer foldout and `#ce-settings-panel`. */
export function renderSettingsBodyHtml(): string {
  const camp = E.campaign();
  const s = getSettings();
  const hd = HoraeAdapter.diagnose();
  const profileOk = !!s.taskProfileId;
  const out: string[] = [];
  if (H.isGroup()) out.push(`<div class="canon-note warn">${t('groupUnsupported')}</div>`);
  const comp = detectCompetingLore();
  if (comp.books.length) out.push(`<div class="canon-note warn">${t('competing')} ${isBlind() ? comp.books.length + ' 本' : comp.books.map(esc).join(', ')} ${tip('competingHint')}</div>`);
  if (comp.gmRule) out.push(`<div class="canon-note warn">${t('gmConflictShort')} ${tip('gmConflict')}</div>`);
  if (hd.version && !hd.ok) out.push(`<div class="canon-note warn">${t('unsupportedHorae')}: ${esc(hd.missing.join(', '))}</div>`);

  // ---- this chat
  const lib = listLibrary();
  const blind = isBlind();
  const care = maintenance(E, hostIsWriter(), !!H.writeConflict?.());
  const disable = (action: string) => care.reason(action) ? ' disabled' : '';
  const libRows = (mode: 'enable' | 'update' | 'none') => lib.map((e, i) => `<div class="canon-lib-row"><span class="canon-lib-name" title="${blind ? '' : esc(e.file)}"><b>${blind ? blindPack(e.hash) : esc(e.title + ' v' + e.version)}</b> · ${Math.round(e.size / 1024)} KB</span>
      <button class="menu_button canon-btn" data-act="lib-view"${blind ? " disabled" : ""} data-i="${i}" title="${t('libViewTip')}">${t('libView')}</button>
      ${mode === 'update' ? `<button class="menu_button canon-btn" data-act="lib-update"${disable("lib-update")} data-i="${i}">${t('libUpdate')}</button>` : ''}
      ${mode === 'enable' ? `<button class="menu_button canon-btn" data-act="lib-enable" data-i="${i}" ${profileOk ? '' : 'disabled'}>${t('libEnable')}</button>` : ''}
      <button class="menu_button canon-btn" data-act="lib-del"${disable("lib-del")} data-i="${i}" title="${t('libDelete')}">✕</button></div>`).join('');
  const chat: string[] = [];
  chat.push(`<div class="canon-btns canon-guide-row"><button type="button" class="menu_button canon-btn" data-act="guide" ${guideKey(H)?'':'disabled'}>新手教程</button>
    <label class="canon-guide-check"><input type="checkbox" data-set="guideOff" ${s.guideOff?'checked':''}><span>关闭所有聊天的教程自动提示</span></label></div>`);
  chat.push(check('showBarWhenUnbound', !!s.showBarWhenUnbound, t('showBarWhenUnbound'), 'showBarWhenUnboundTip'));
  chat.push(`<div class="canon-btns"><button type="button" class="menu_button canon-btn" data-act="studio">世界线工作台</button><button type="button" class="menu_button canon-btn" data-act="bridge">角色卡兼容与变量桥接中心</button><button type="button" class="menu_button canon-btn" data-act="convergence" title="${esc(t('m26_entryTip'))}">${esc(getLang() === 'en' ? 'Multi-World / Library' : '多世界合成 / 母世界库')}</button></div>`);
  const wpBase = baseCardKey();
  if (wpBase) {
    const wpReg = getCardProfileRegistry(wpBase, s.worldProfiles);
    const wpActiveId = activeWorldProfileId();
    const wpLabel = formatProfileLabel(wpBase, wpActiveId, s.worldProfiles);
    const wpMulti = wpReg.profiles.length > 0 || wpActiveId !== DEFAULT_WORLD_PROFILE_ID;
    chat.push(`<div class="canon-frow canon-wp-row${wpMulti ? ' is-multi' : ''}"><span class="canon-lbl">世界观档案：<b class="canon-wp-name">${blind ? '当前档案' : esc(wpLabel.name)}</b></span><button type="button" class="menu_button canon-btn canon-wp-btn" data-jump="profiles">管理 / 切换档案</button></div>`);
  }
  if (!H.chatId()) {
    chat.push(`<div class="canon-hint">${t('noChat')}</div>`);
    if (lib.length) chat.push(`<details class="canon-lib"><summary>${t('library')} (${lib.length}) ${tip('libraryTip')}</summary>${libRows('none')}</details>`);
  } else if (!camp) {
    chat.push(`<div class="canon-hint">${t('notBound')}</div>`);
    if (!profileOk) chat.push(`<div class="canon-note warn">${t('needProfileFirst')}</div>`);
    chat.push(`<div class="canon-lib"><div class="canon-lib-head">${t('library')} ${tip('libraryTip')}</div>${lib.length ? libRows('enable') : `<div class="canon-hint">${t('libEmpty')}</div>`}</div>`);
    chat.push(`<div class="canon-btns"><button class="menu_button" data-act="enable" ${profileOk ? '' : 'disabled'}>${t('enable')}</button></div>`);
  } else {
    const isEn = getLang() === 'en';
    const lockOk = hostIsWriter();
    const isUnsaved = camp.recoveryState?.status === 'unsaved';
    const packStatus = E.packLoadStatus?.() ?? null;
    const packPres = E.packLoadPresentation?.() ?? null;
    const packTransient = Boolean(E.packTransientError?.());
    const packAnomaly = Boolean(E.packContentAnomaly?.());
    const rollbackInfo = E.checkUpgradeRollback?.() ?? { available: false };
    chat.push(`<div class="canon-pack"><b>${blind ? blindPack(camp.packHash) : esc((E.packInfo?.()?.title || '') + ' v' + camp.packVersion)}</b>${camp.enabled ? '' : ` <span class="canon-tag">${t('phase_disabled')}</span>`}</div>`);
    const saveNotice = recoveryNotice(isUnsaved, lockOk, !!H.writeConflict?.(), !camp.enabled);
    if (saveNotice) {
      chat.push(`<div class="canon-note warn" ${!lockOk ? 'data-readonly-guard="1"' : ''} ${isUnsaved ? 'data-unsaved-guard="1"' : ''}>
        <b>${saveNotice.what}</b><br>${saveNotice.safety}<br>${saveNotice.next}
        <div class="canon-btns"><button type="button" class="menu_button" data-act="emergency-export">保护正文与恢复</button></div></div>`);
    }
    if (!profileOk) chat.push(`<div class="canon-note warn">${t('needProfileTurns')}</div>`);
    if (E.packMissing?.()) {
      chat.push(`<div class="canon-note err" data-pack-status="file_not_found">${t('packMissing')}</div><div class="canon-btns"><button class="menu_button" data-act="update"${disable('update')}>${t('packRelink')}</button><button type="button" class="menu_button" data-act="rescue-wizard"${disable('update')}>抢救与恢复向导</button></div>`);
    } else if (E.packOutdated?.() || packAnomaly) {
      const anomalyMsg = blind ? packAdvice(care.issue) : E.packOutdated?.() ? t('packOutdated') : esc(isEn ? (packPres?.messageEn || 'Pack file corrupted or hash mismatch') : (packPres?.messageZh || '资料包文件已损坏或内容指纹不匹配'));
      chat.push(`<div class="canon-note err" data-pack-status="${esc(packStatus || 'schema_outdated')}">${anomalyMsg}</div><div class="canon-btns"><button class="menu_button" data-act="update"${disable('update')}>${t('updatePack')}</button><button type="button" class="menu_button" data-act="rescue-wizard"${disable('update')}>抢救与恢复向导</button></div>`);
    } else if (packTransient) {
      const transMsg = blind ? packAdvice(care.issue) : isEn ? (packPres?.messageEn || 'Pack temporarily unavailable') : (packPres?.messageZh || '资料包暂时无法读取（原索引已保留，请勿换包或解绑）');
      chat.push(`<div class="canon-note warn" data-pack-status="${esc(packStatus || 'transient')}">${esc(transMsg)}</div><div class="canon-btns"><button type="button" class="menu_button" data-act="recheck-pack">重新检查资料包</button><button type="button" class="menu_button" data-act="emergency-export">导出本机应急副本</button><button type="button" class="menu_button" data-act="diagnostic">${t('reportOpen')}</button></div>`);
    }
    const curPacing = currentPacing();
    const curLwMode = currentLivingWorldMode();
    chat.push(field(
      isEn ? 'Current chat narrative pacing' : '当前局叙事节奏',
      '',
      `<select class="text_pole" data-campaign-pacing aria-label="${isEn ? 'Current chat narrative pacing' : '当前局叙事节奏'}"${lockOk ? '' : ' disabled'}>${pacingOptionsHtml(curPacing, isEn)}</select>`,
      esc(isEn ? PACING_META[curPacing].descEn : PACING_META[curPacing].descZh),
    ));
    chat.push(field(
      isEn ? 'Current chat Living World' : '当前局活世界演化',
      '',
      `<select class="text_pole" data-campaign-living-world aria-label="${isEn ? 'Current chat Living World' : '当前局活世界演化'}"${lockOk ? '' : ' disabled'}>${livingWorldOptionsHtml(curLwMode, isEn)}</select>`,
      esc(isEn ? LIVING_WORLD_META[curLwMode].descEn : LIVING_WORLD_META[curLwMode].descZh),
    ));
    const curAnchorPolicy = currentHardAnchorPolicy();
    const campAnchorLabel = tOr('anchorPolicy_campaignLabel', '本局主线收束策略', 'Current chat anchor policy');
    chat.push(field(
      campAnchorLabel,
      '',
      `<select class="text_pole" data-campaign-anchor-policy aria-label="${esc(campAnchorLabel)}"${lockOk ? '' : ' disabled'}>${anchorPolicyOptionsHtml(curAnchorPolicy)}</select>`,
      esc(anchorPolicyDesc(curAnchorPolicy)),
    ));
    const btn = (act: string, label: string, tipKey: string, cls = '', disabled = false) =>
      `<button class="menu_button ${cls}" data-act="${act}" title="${esc(t(tipKey))}"${disabled ? ' disabled' : ''}>${label}</button>`;
    const rebuildBlocked = !!care.reason('rebuild');
    if (care.lock && !saveNotice) chat.push(`<div class="canon-note warn">${esc(care.lock)}</div>`);
    chat.push(`<div class="canon-btns">
      ${btn('graph', t('wlTitle'), 'graphCurrentNote')}${btn('inspect', t('inspect'), 'inspectTip')}</div>
      <div class="canon-btns">${btn('retry', t('retry'), 'retryTip', '', !lockOk || !camp.enabled || isUnsaved)}${btn('rebuild', t('rebuild'), 'rebuildTip', '', rebuildBlocked)}</div>
      <div class="canon-btns">${btn('export', t('exportBackup'), 'exportTip')}${btn('import', t('importBackup'), 'importTip', '', !!care.reason('import'))}${btn('update', t('updatePack'), 'updateTip', '', !!care.reason('update'))}</div>
      <div class="canon-btns"><button type="button" class="menu_button" data-act="emergency-export" title="复制待抢救正文或导出默认仅留本机的未保存内容应急副本">未保存应急副本</button><button type="button" class="menu_button" data-act="rescue-wizard"${disable('rescue-wizard')} title="找回同包、改用替代包或转为纯聊天档">抢救/转换向导</button>${rollbackInfo.available ? `<button type="button" class="menu_button" data-act="rollback-upgrade"${disable('rollback-upgrade')} title="回退到上次资料包升级或抢救前的快照">回退上次升级/抢救</button>` : ''}</div>
      <div class="canon-btns">${btn('toggle', camp.enabled ? t('disable') : t('reenable'), 'toggleTip', '', !!care.reason('toggle'))}${btn('unbind', care.pending ? '只读核实解绑状态' : t('unbindShort'), 'unbindTip', 'canon-danger', !!care.reason('unbind'))}</div>`);
    if (lib.length) chat.push(`<details class="canon-lib"><summary>${t('library')} (${lib.length}) ${tip('libraryTip')}</summary>${libRows('update')}</details>`);
  }
  out.push(card(t('secChat'), 'secChatTip', chat.join('')));

  const category=(zh:string,en:string)=>out.push('<div class="canon-category">'+(getLang()==='en'?en:zh)+'</div>');
  category('连接与生成','Connection & generation');
  // ---- model and replies
  const defPacing = normalizePacing(s.narrativePacing);
  const defLwMode = normalizeLivingWorldMode(s.livingWorldMode);
  const defAnchorPolicy = normalizeHardAnchorPolicy(s.hardAnchorPolicy);
  const defLivingMode: LivingMode = normalizeLivingMode(s.livingMode);
  const defAnchorLabel = tOr('anchorPolicy_defaultLabel', '新局默认主线收束策略', 'Default anchor policy (new chats)');
  const settingsEn = getLang() === 'en';
  const vecCfg = normalizeVectorSettings(s.vectorRecall);
  const vecModelLabel = vecCfg.transport === 'host_profile'
    ? `酒馆账号预设${vecCfg.model ? ` · ${vecCfg.model}` : ''}`
    : (vecCfg.model || getVectorPreset(vecCfg.presetId).label);
  const vecRow = `<div class="canon-frow canon-vec-row${vecCfg.enabled ? ' is-on' : ''}"><span class="canon-lbl">${vecCfg.enabled
    ? `语义向量辅助召回：<b class="canon-vec-model">${esc(vecModelLabel)}</b>`
    : '语义向量辅助召回（可选）：<b>已关闭</b>'}</span><button type="button" class="menu_button canon-btn canon-vec-btn" data-act="vector-recall">配置</button></div>`;
  const tp = taskPresetSummary(s.taskPrePrompt);
  const presetRow = `<div class="canon-frow canon-preset-row${tp.enabled ? ' is-on' : ''}"><span class="canon-lbl canon-preset-label">后台分析前置预设（可选）：<b data-tp-summary>${esc(tp.text)}</b></span><button type="button" class="menu_button canon-btn canon-preset-btn" data-act="task-preset">配置</button></div>`;
  out.push(sectionCard('secModel', '', profileField(s.taskProfileId || '') + '<div class="canon-btns"><button class="menu_button canon-btn" type="button" data-act="prompts">提示词管理中心</button></div>' + vecRow + presetRow +
    field(
      settingsEn ? 'Default narrative pacing (new chats)' : '新局默认叙事节奏',
      '',
      `<select class="text_pole" data-set="narrativePacing" aria-label="${settingsEn ? 'Default narrative pacing' : '新局默认叙事节奏'}">${pacingOptionsHtml(defPacing, settingsEn)}</select>`,
      esc(settingsEn ? PACING_META[defPacing].descEn : PACING_META[defPacing].descZh),
    ) +
    field(
      settingsEn ? 'Default Living World mode (new chats)' : '新局默认活世界演化',
      '',
      `<select class="text_pole" data-set="livingWorldMode" aria-label="${settingsEn ? 'Default Living World mode' : '新局默认活世界演化'}">${livingWorldOptionsHtml(defLwMode, settingsEn)}</select>`,
      esc(settingsEn ? LIVING_WORLD_META[defLwMode].descEn : LIVING_WORLD_META[defLwMode].descZh),
    ) +
    field(
      defAnchorLabel,
      '',
      `<select class="text_pole" data-set="hardAnchorPolicy" aria-label="${esc(defAnchorLabel)}">${anchorPolicyOptionsHtml(defAnchorPolicy)}</select>`,
      esc(anchorPolicyDesc(defAnchorPolicy)),
    ) +
    livingModeFieldHtml(defLivingMode, settingsEn, false) +
    check('factionBriefContext', s.factionBriefContext !== false, esc(t('settings.factionBriefContext')), 'settings.factionBriefContextHint') +
    check(
      'loreVariantRouting',
      s.loreVariantRouting !== false,
      settingsEn ? 'Worldbook temporal variant auto-routing (chat-only)' : '世界书时空形态自动路由（仅本局生效）',
      '',
    ) +
    `<div class="canon-hint">${esc(settingsEn
      ? 'Automatically groups multi-era / mutually-exclusive character entries and selects the right era in memory without modifying disk lorebook files; you can also switch manually in Character Peek.'
      : '自动识别多时期/选一开角色条目并按本局时间匹配，不改动原世界书文件；也可在角色浮窗手动切换。')}</div>` +
    check('mindPlans', (s as any).mindPlans !== false, t('mindPlans'), 'mindPlansTip') + ((s as any).mindPlans !== false ? mindSourceField(s) + mindField() : '') +
    check('gearSyncEnabled', s.gearSyncEnabled !== false, t('gearSyncEnabled'), 'gearSyncEnabledTip') + (s.gearSyncEnabled !== false ? gearField() : '') +
    check('taskToolSubmit', s.taskToolSubmit !== false, t('taskToolSubmit'), 'taskToolSubmitTip') +
    (s.taskToolSubmit!==false ? check('taskToolPilot',s.taskToolPilot===true,t('taskToolPilot'),'taskToolPilotTip') +
      check('taskToolTurn',s.taskToolTurn===true,t('taskToolTurn'),'taskToolTurnTip') +
      check('taskToolPersona',s.taskToolPersona===true,t('taskToolPersona'),'taskToolPersonaTip') +
      check('taskToolWorld',s.taskToolWorld===true,t('taskToolWorld'),'taskToolWorldTip') +
      check('taskToolReactions',s.taskToolReactions===true,t('taskToolReactions'),'taskToolReactionsTip') +
      check('taskToolImpact',s.taskToolImpact===true,t('taskToolImpact'),'taskToolImpactTip') +
      check('taskToolPlan',s.taskToolPlan===true,t('taskToolPlan'),'taskToolPlanTip') +
      check('taskToolTimeline',s.taskToolTimeline===true,t('taskToolTimeline'),'taskToolTimelineTip') +
      check('taskToolLiving',s.taskToolLiving===true,t('taskToolLiving'),'taskToolLivingTip') +
      check('taskToolCopilot',s.taskToolCopilot===true,t('taskToolCopilot'),'taskToolCopilotTip') +
      check('taskToolCombat',s.taskToolCombat===true,t('taskToolCombat'),'taskToolCombatTip') +
      '<div class="canon-hint">'+esc(t('taskToolPilotNote'))+'</div>' : '') +
    field(t('replyLength'), 'replyLengthTip', `<input type="text" class="text_pole" data-set="replyLength" value="${esc(String(s.replyLength || ''))}" placeholder="${esc(t('replyLengthPlaceholder'))}">`, t('replyLengthShort')) +
    field(
      settingsEn ? 'Recent original floors kept visible after auto-hide' : '自动隐藏旧楼后保留的最近原文楼层数',
      '',
      `<input type="number" class="text_pole canon-small" data-set="autoHideKeepFloors" min="0" step="1" value="${normalizeAutoHideKeepFloors(s.autoHideKeepFloors)}" aria-label="${settingsEn ? 'Recent original floors kept visible after auto-hide' : '自动隐藏旧楼后保留的最近原文楼层数'}">`,
      settingsEn
        ? 'Enabled chats automatically hide earlier archived floors with SillyTavern’s native eye toggle (earlier memory is handled by WorldLoom’s ledger & vector recall). Raise this number to keep more or all floors visible (default 6, no upper limit).'
        : '已启用本局时自动用酒馆原生小眼睛隐藏更早的已归档楼层（更早记忆由世界织机账本与向量召回接管）；想保留更多或全部显示时调大数字即可（默认 6，不设上限）。',
    ) +
    field(t('oocKeyword'), 'oocKeywordTip', `<input type="text" class="text_pole" data-set="oocKeyword" value="${esc(String(s.oocKeyword ?? 'OOC'))}" placeholder="OOC">`, t('oocKeywordShort')) +
    check('recordPanelTies',s.recordPanelTies!==false,t('recordPanelTies'),'recordPanelTiesTip') +
    field(t('affinityTags'), 'affinityTagsTip', `<input type="text" class="text_pole" data-set="affinityTags" maxlength="320" value="${esc(String(s.affinityTags ?? ''))}" placeholder="affinity">`, t('affinityTagsShort')) +
    check('notifyDone', s.notifyDone !== false, t('notifyDone'), 'notifyDoneTip') +
    (s.notifyDone !== false ? check('notifySound', s.notifySound !== false, t('notifySound'), 'notifySoundTip') + notifyNote() : '')));

  out.push(sectionCard('cpTitle', 'cpCardTip', copilotFields()));
  category('人物与剧情','Characters & story');
  // ---- the Persona as Canon reads it
  out.push(sectionCard('secPersona', '', check('ignorePersonaSections', !!s.ignorePersonaSections, t('ignorePersonaSections'), 'ignorePersonaSectionsTip') + check('quietDayJobs', s.quietDayJobs !== false, t('quietDayJobs'), 'quietDayJobsTip') + check('dangers', (s as any).dangers !== false, t('hoDangers'), 'hoDangersTip')));

  // ---- what the GM may write for the player character
  const pv = playerVoice((s as any).playerVoice);
  out.push(`<details class="canon-card canon-voice"${(s as any).voiceOpen ? ' open' : ''}><summary class="canon-card-title">${t('secVoice')} ${tip('secVoiceTip')} <span class="canon-sub">${esc(VOICE_KINDS.filter((k) => pv[k]).map((k) => t('voice_' + k)).join('、') || t('voiceNone'))}</span></summary>`
    + VOICE_KINDS.map((k) => check('voice:' + k, pv[k], t('voice_' + k), 'voice_' + k + 'Tip')).join('') + `<div class="canon-hint">${t('voiceHint')}</div>`
    + check('secretsReadable', (s as any).secretsReadable !== false, t('secretsReadable'), 'secretsReadableTip') + `</details>`);

  // ---- event log
  out.push(sectionCard('secEvents', '', check('ignoreFirstMessage', !!s.ignoreFirstMessage, t('ignoreFirstMessage'), 'ignoreFirstMessageTip') + check('sceneGrouping', !!s.sceneGrouping, t('sceneGrouping'), 'sceneGroupingTip') + check('followTrackerTime', s.followTrackerTime !== false, t('followHoraeTime'), 'followHoraeTimeTip')));

  // ---- advanced
  const adv = [num('maxRepairs', s.maxRepairs), num('maxOrdinaryPlanner', s.maxOrdinaryPlanner), check('forcedPlannerAttempt', !!s.forcedPlannerAttempt, t('adv_forcedPlannerAttempt'), 'adv_forcedPlannerAttemptTip'),
    num('budgetChars', s.budgetChars), num('horizonMinutes', s.horizonMinutes), num('taskTimeoutMs', s.taskTimeoutMs), num('draftTimeoutMs', s.draftTimeoutMs), num('taskTemperature', s.taskTemperature),
    `<div class="canon-frow canon-subhead"><b>${t('adv_combat')}</b> ${tip('adv_combatTip')}</div>`,
    num('combatMaxDepth', (s as any).combatMaxDepth ?? 3), num('combatFullDepth', (s as any).combatFullDepth ?? 2), num('combatBudgetChars', (s as any).combatBudgetChars ?? 9000),
    `<div class="canon-frow"><span class="canon-lbl">${t('hoLevel')} ${tip('hoLevelTip')}</span><select class="text_pole canon-small" data-set="dangerLevel">${['low', 'medium', 'high'].map((l) => `<option value="${l}" ${((s as any).dangerLevel || 'medium') === l ? 'selected' : ''}>${t('hoLevel_' + l)}</option>`).join('')}</select></div>`,
    check('debug', !!s.debug, t('debug'), 'debugTip'),
    `<div class="canon-frow"><span class="canon-lbl">${t('uiLang')}</span><select class="text_pole canon-small" data-set="uiLang"><option value="zh" ${s.uiLang !== 'en' ? 'selected' : ''}>中文</option><option value="en" ${s.uiLang === 'en' ? 'selected' : ''}>English</option></select></div>`];
  category('高级设置','Advanced');
  out.push(`<details class="canon-card canon-adv"><summary class="canon-card-title">${t('advanced')} <span class="canon-sub">${t('advancedShort')}</span></summary>${adv.join('')}</details>`);
  // The development lab never receives the current chat, settings or credentials.
  if (!memoryBinding() && typeof location !== 'undefined' && ['localhost', '127.0.0.1'].includes(location.hostname)) {
    out.push('<details class="canon-note"><summary>世界织机 2.0 · 隔离试验</summary>' +
      '<p>仅供本机开发测试。先运行 npm run v2:lab，再打开码头样例。使用模拟请求，不读取当前聊天。</p>' +
      '<a href="http://127.0.0.1:18762/" target="_blank" rel="noopener noreferrer">打开记忆试验</a></details>');
  }
  return out.join('');
}

function captureDetailsState(root: HTMLElement | null) {
  if (!root) return { expanded: [] as (string | undefined)[], advanced: false, libOpen: false };
  return {
    expanded: [...root.querySelectorAll<HTMLDetailsElement>('details[data-section][open]')].map((x) => x.dataset.section),
    advanced: !!root.querySelector('.canon-adv[open]'),
    libOpen: !!root.querySelector('details.canon-lib[open]'),
  };
}

function applyDetailsState(
  root: HTMLElement,
  state: { expanded: (string | undefined)[]; advanced: boolean; libOpen: boolean },
  profileOk: boolean,
  defaultOpenModel = false,
) {
  const firstOpen = defaultOpenModel && root.dataset.spInit !== '1';
  for (const section of root.querySelectorAll<HTMLDetailsElement>('details[data-section]')) {
    if (
      state.expanded.includes(section.dataset.section)
      || (section.dataset.section === 'secModel' && (!profileOk || firstOpen))
    ) {
      section.open = true;
      section.setAttribute('open', '');
    }
  }
  if (state.advanced) {
    const advEl = root.querySelector<HTMLDetailsElement>('.canon-adv');
    if (advEl) { advEl.open = true; advEl.setAttribute('open', ''); }
  }
  if (state.libOpen) {
    const libEl = root.querySelector<HTMLDetailsElement>('details.canon-lib');
    if (libEl) { libEl.open = true; libEl.setAttribute('open', ''); }
  }
  if (defaultOpenModel) root.dataset.spInit = '1';
}

export function closeSettingsPanel(): void {
  if (typeof document === 'undefined') return;
  const dlg = document.getElementById('ce-settings-panel') as HTMLDialogElement | null;
  if (!dlg) return;
  try {
    if (dlg.open && typeof dlg.close === 'function') dlg.close();
  } catch { /* ignore */ }
  dlg.remove?.();
}

export function openSettingsPanel(): HTMLDialogElement | null {
  syncHostTheme();
  if (typeof document === 'undefined' || !document.body) return null;
  let dlg = document.getElementById('ce-settings-panel') as HTMLDialogElement | null;
  if (!dlg) {
    const isEn = getLang() === 'en';
    const titleText = isEn ? 'WorldLoom · Settings' : '世界织机 · 设置';
    dlg = document.createElement('dialog') as HTMLDialogElement;
    dlg.id = 'ce-settings-panel';
    dlg.className = 'ce-settings-panel';
    dlg.setAttribute('aria-label', titleText);
    dlg.innerHTML = `<header class="sp-head">
        <div class="sp-head-left">
          <b class="sp-title">${symbol('prompts')}<span>${esc(titleText)}</span></b>
        </div>
        <div class="ce-ws-slot sp-ws-slot"></div>
        <button type="button" class="sp-close" data-sp-act="close" aria-label="${esc(isEn ? 'Close' : '关闭')}">${symbol('close')}</button>
      </header>
      <div class="sp-scroll" tabindex="-1">
        <div class="canon-settings-body sp-body"></div>
      </div>`;
    dlg.addEventListener('click', (ev) => {
      if (ev.target === dlg) {
        closeSettingsPanel();
        return;
      }
      const closeBtn = (ev.target as HTMLElement | null)?.closest?.('[data-sp-act="close"]');
      if (closeBtn) {
        closeSettingsPanel();
        return;
      }
      void onSettingsClick(ev);
    });
    dlg.addEventListener('change', onSettingsChange);
    dlg.addEventListener('cancel', (ev) => {
      ev.preventDefault?.();
      closeSettingsPanel();
    });
    document.body.appendChild(dlg);
    installTips();
  }
  const wsSlot = dlg.querySelector<HTMLElement>('.sp-ws-slot');
  if (wsSlot) mountWorkspaceNav(wsSlot, 'settings');
  renderSettings(true);
  if (!dlg.open) {
    if (typeof dlg.showModal === 'function') {
      try { dlg.showModal(); } catch { dlg.setAttribute('open', ''); }
    } else {
      dlg.setAttribute('open', '');
    }
  }
  const scrollHost = dlg.querySelector<HTMLElement>('.sp-scroll');
  try { scrollHost?.focus?.({ preventScroll: true }); } catch { /* ignore in stub DOM */ }
  return dlg;
}

function renderDrawerQuickHtml(): string {
  const camp = E.campaign();
  const s = getSettings();
  const isEn = getLang() === 'en';
  const profileOk = !!s.taskProfileId;
  const livingMode: LivingMode = normalizeLivingMode(s.livingMode);
  const chatStatus = !H.chatId()
    ? (isEn ? 'No chat open' : '未打开聊天')
    : camp?.enabled
      ? `${isEn ? 'Enabled' : '已启用'} · ${isBlind() ? blindPack(camp.packHash) : E.packInfo()?.title || (isEn ? 'Active pack' : '当前历史包')}`
      : camp
        ? (isEn ? 'Paused (bound)' : '已暂停（已绑定）')
        : (isEn ? 'Unbound chat' : '本局未启用');
  const profileBadge = profileOk
    ? `<span class="canon-drawer-pill is-ok">${isEn ? 'Analysis ready' : '分析连接已就绪'}</span>`
    : `<span class="canon-drawer-pill is-warn">${isEn ? 'Pick analysis connection' : '待选分析连接'}</span>`;
  const barTip = !camp?.enabled
    ? (s.showBarWhenUnbound
      ? (isEn
        ? 'Input-bar strip is pinned on unbound single-card chats (toggle off in Settings Center → This chat).'
        : '输入栏快捷条已设为常驻（打开单人角色卡即显示），可在「设置中心 → 本对话」随时关闭。')
      : (isEn
        ? 'Input-bar strip stays hidden until enabled; open a single-card chat via Wand → WorldLoom, or pin it in Settings Center.'
        : '输入栏快捷条默认隐藏：打开单人角色卡启用本局后自动显示，也可在「设置中心 → 本对话」勾选常驻。'))
    : '';
  return `<div class="canon-card canon-drawer-quick">
    <div class="canon-drawer-status">
      <span class="canon-drawer-status-text" title="${esc(chatStatus)}">${esc(chatStatus)}</span>
      ${profileBadge}
    </div>
    <div class="canon-btns canon-drawer-actions">
      <button type="button" class="menu_button canon-btn canon-btn-primary" data-act="open-unified-console">${esc(isEn ? 'Open Unified Console (4-Zone)' : '🧭 打开新版主控台（四分区）')}</button>
      <button type="button" class="menu_button canon-btn" data-act="open-settings-panel">${esc(isEn ? 'Open Settings Center (Wide)' : '打开设置中心（宽屏版）')}</button>
      <button type="button" class="menu_button canon-btn" data-act="open-workspace">${esc(isEn ? 'Worldline Workspace' : '世界线工作台')}</button>
    </div>
    ${livingModeFieldHtml(livingMode, isEn, true)}
    ${barTip ? `<small class="canon-hint canon-drawer-bar-tip">${esc(barTip)}</small>` : ''}
  </div>`;
}

function renderSettings(forcePanel = false, forceDrawer = false) {
  const drawerBody = document.querySelector('#canon-engine-settings .canon-settings-body') as HTMLElement | null;
  const panelDlg = document.getElementById('ce-settings-panel') as HTMLDialogElement | null;
  const panelBody = panelDlg?.querySelector<HTMLElement>('.sp-body') ?? null;
  if (!drawerBody && !panelBody) return;

  const curCamp = E.campaign?.() ?? null;
  const drawerScopeKey = `${H.chatId?.() || ''}|${curCamp?.sessionId || ''}|${curCamp?.branchId || ''}|${curCamp?.packHash}|${isBlind()}|${curCamp?.worldProfileId}|${curCamp ? (curCamp.enabled ? '1' : '0') : 'none'}`;
  const drawerScopeChanged = drawerScopeKey !== lastDrawerScopeKey;
  const drawerNeedsAnomalySync = Boolean(
    E.packMissing?.()
    || E.packOutdated?.()
    || E.packTransientError?.()
    || E.packContentAnomaly?.()
    || curCamp?.recoveryState?.status === 'unsaved'
  );
  const drawerUninitialized = Boolean(drawerBody && !drawerBody.querySelector('.canon-drawer-full-inner'));
  const needDrawer = Boolean(drawerBody) && (forceDrawer || !isSettingsDrawerCollapsed(drawerBody!) || drawerUninitialized || drawerScopeChanged || drawerNeedsAnomalySync);
  const panelOpen = Boolean(panelDlg && (panelDlg.open || panelDlg.getAttribute?.('open') !== null));
  const needPanel = Boolean(panelDlg && panelBody) && (forcePanel || panelOpen || drawerScopeChanged);

  if (!needDrawer && drawerBody) {
    settingsDrawerDirty = true;
  }
  if (!needDrawer && !needPanel) return;

  const s = getSettings();
  const profileOk = !!s.taskProfileId;
  const isEn = getLang() === 'en';
  const bodyHtml = renderSettingsBodyHtml();

  if (needDrawer && drawerBody) {
    const foldOpen = !!drawerBody.querySelector('details.canon-drawer-full[open]');
    const quickHtml = renderDrawerQuickHtml();
    const drawerCacheKey = `${isEn ? 'en' : 'zh'}|${foldOpen ? 1 : 0}|${quickHtml}\n${bodyHtml}`;
    const hasInner = Boolean(drawerBody.querySelector('.canon-drawer-full-inner'));
    if (settingsDrawerDirty || !hasInner || drawerCacheKey !== lastDrawerCacheKey) {
      const innerPrev = drawerBody.querySelector<HTMLElement>('.canon-drawer-full-inner');
      const innerState = captureDetailsState(innerPrev);
      const foldSummary = isEn
        ? 'Expand all settings here (synced with Workspace Settings)'
        : '在此展开全部设置（与工作台「设置」同步）';
      drawerBody.innerHTML = `${quickHtml}<details class="canon-card canon-drawer-full"${foldOpen ? ' open' : ''}><summary class="canon-card-title canon-drawer-full-sum">${esc(foldSummary)}</summary><div class="canon-drawer-full-inner"></div></details>`;
      const innerNext = drawerBody.querySelector<HTMLElement>('.canon-drawer-full-inner');
      if (innerNext) {
        innerNext.innerHTML = bodyHtml;
        applyDetailsState(innerNext, innerState, profileOk, false);
      }
      lastDrawerCacheKey = drawerCacheKey;
    }
    lastDrawerScopeKey = drawerScopeKey;
    settingsDrawerDirty = false;
  }

  if (needPanel && panelDlg && panelBody) {
    const titleText = isEn ? 'WorldLoom · Settings' : '世界织机 · 设置';
    panelDlg.setAttribute('aria-label', titleText);
    const titleSpan = panelDlg.querySelector<HTMLElement>('.sp-title span');
    if (titleSpan && titleSpan.textContent !== titleText) titleSpan.textContent = titleText;
    const hasPanelContent = panelBody.children.length > 0;
    if (forcePanel || !hasPanelContent || bodyHtml !== lastPanelBodyHtml) {
      const panelState = captureDetailsState(panelBody);
      panelBody.innerHTML = bodyHtml;
      applyDetailsState(panelBody, panelState, profileOk, true);
      lastPanelBodyHtml = bodyHtml;
    }
    const wsSlot = panelDlg.querySelector<HTMLElement>('.sp-ws-slot');
    if (wsSlot) mountWorkspaceNav(wsSlot, 'settings');
  }
}

/** An (i) icon; its text shows on hover, focus or tap (see installTips). */
function tip(key: string): string {
  return key ? `<span class="canon-info" tabindex="0" role="button" aria-label="${esc(t(key))}" data-tip="${esc(t(key))}"><i class="fa-solid fa-circle-info"></i></span>` : '';
}

function sectionCard(key: string, tipKey: string, inner: string): string {
  return `<details class="canon-card" data-section="${key}"><summary class="canon-card-title">${t(key)} ${tip(tipKey)}</summary>${inner}</details>`;
}

function card(title: string, tipKey: string, inner: string): string {
  return `<div class="canon-card"><div class="canon-card-title">${title} ${tip(tipKey)}</div>${inner}</div>`;
}

function field(label: string, tipKey: string, control: string, hint = ''): string {
  return `<div class="canon-field"><div class="canon-lbl">${label} ${tip(tipKey)}</div>${control}${hint ? `<div class="canon-hint">${hint}</div>` : ''}</div>`;
}

const CHROME_FLAG = 'chrome://flags/#unsafely-treat-insecure-origin-as-secure';

/** Why system notifications will not appear on this page, if they will not. */
function notifyNote(): string {
  if (!systemNotificationsAvailable()) {
    // chrome:// pages cannot be opened from a web page, so both values are one click to copy.
    const row = (label: string, value: string) => `<div class="canon-copyrow"><span>${esc(label)}</span><code>${esc(value)}</code><button class="menu_button canon-btn" data-act="copyValue" data-value="${esc(value)}">${t('copy')}</button></div>`;
    return `<div class="canon-note">${esc(t('notifyInsecure'))}${row(t('notifyFlagPage'), CHROME_FLAG)}${row(t('notifyFlagValue'), location.origin)}</div>`;
  }
  if (Notification.permission === 'denied') return `<div class="canon-note warn">${esc(t('notifyBlocked'))}</div>`;
  return '';
}

function check(key: string, on: boolean, label: string, tipKey: string): string {
  return `<div class="canon-frow"><label class="checkbox_label canon-check"><input type="checkbox" data-set="${key}" ${on ? 'checked' : ''}><span>${label}</span></label>${tip(tipKey)}</div>`;
}

function num(key: string, v: number) {
  return `<div class="canon-frow"><span class="canon-lbl">${t('adv_' + key)} ${tip('adv_' + key + 'Tip')}</span><input type="number" class="text_pole canon-small" data-set="${key}" value="${v}"></div>`;
}

function profileOptions(current:string){
  let profiles: { id: string; name: string; model?: string }[] = [];
  try { profiles = (ctx() as any).ConnectionManagerRequestService?.getSupportedProfiles?.() || []; } catch { profiles = []; }
  const missing = current && current !== CHAT_PROFILE && !profiles.some((p) => p.id === current);
  const opts = [`<option value="" ${current ? '' : 'selected'} disabled>${t('taskProfilePick')}</option>`]
    .concat(profiles.map((p) => `<option value="${esc(p.id)}" ${p.id === current ? 'selected' : ''}>${esc(p.name)}${p.model ? ` · ${esc(p.model)}` : ''}</option>`))
    .concat(missing ? [`<option value="${esc(current)}" selected>⚠ ${esc(current)}</option>`] : [])
    .concat([`<option value="${CHAT_PROFILE}" ${current === CHAT_PROFILE ? 'selected' : ''}>${t('taskProfileSame')}</option>`]);
  return {profiles,opts:opts.join('')};
}
function profileField(current: string): string {
  const {profiles,opts}=profileOptions(current);
  const hint = !current ? `<div class="canon-hint warn">${profiles.length ? t('taskProfileMissing') : t('taskProfileNone')}</div>`
    : current === CHAT_PROFILE ? `<div class="canon-hint warn">${t('taskProfileSameWarn')}</div>` : `<div class="canon-hint">${t('taskProfileShort')}</div>`;
  const extra = String((getSettings() as any).taskExtraBody || '');
  const profileUsed = current && current !== CHAT_PROFILE;
  const reqBadge = !current ? ` <span class="canon-req-badge">${getLang() === 'en' ? 'Required' : '首次必选'}</span>` : '';
  return `<div class="canon-field canon-profile${current ? '' : ' canon-required'}"><div class="canon-lbl">${t('taskProfile')}${reqBadge} ${tip('taskProfileTip')}</div>
    <select class="text_pole" data-set="taskProfileId">${opts}</select>${hint}</div>
    ${profileUsed ? field(t('taskExtraBody'), 'taskExtraBodyTip', `<textarea class="text_pole canon-extra" rows="1" data-set="taskExtraBody" placeholder="venice_parameters: {disable_thinking: true}">${esc(extra)}</textarea>`, t('taskExtraBodyShort')) : ''}
    ${current ? backupField(profiles, current) : ''}`;
}

/** Generation mode for inner voices & character plans ('separate' helper API vs 'story' hidden tag). */
function mindSourceField(s: StSettings): string {
  const mode = normalizeMindSource((s as any).mindSource);
  const opts = [
    `<option value="separate" ${mode === 'separate' ? 'selected' : ''}>${esc(t('mindSourceSeparate'))}</option>`,
    `<option value="story" ${mode === 'story' ? 'selected' : ''}>${esc(t('mindSourceStory'))}</option>`,
  ];
  const shortHint = mode === 'story' ? t('mindSourceStoryShort') : t('mindSourceSeparateShort');
  const reuseOn = (s as any).mindReuseNative !== false;
  const nativeHints = normalizeMindNativeHints((s as any).mindNativeHints);
  const nativeBlock = mode === 'story'
    ? check('mindReuseNative', reuseOn, t('mindReuseNative'), 'mindReuseNativeTip')
      + `<div class="canon-hint">${esc(t('mindReuseNativeShort'))}</div>`
      + (reuseOn
        ? field(
            t('mindNativeHints'),
            'mindNativeHintsTip',
            `<input type="text" class="text_pole" data-set="mindNativeHints" maxlength="200" value="${esc(nativeHints)}" placeholder="${esc(t('mindNativeHintsPlaceholder'))}">`,
          )
        : '')
    : '';
  return field(
    t('mindSource'),
    'mindSourceTip',
    `<select class="text_pole" data-set="mindSource" aria-label="${esc(t('mindSource'))}">${opts.join('')}</select>`,
    shortHint,
  ) + nativeBlock;
}

/** Connection for 角色盘算 ('' = the analysis connection). */
function mindField(): string {
  const cur = String((getSettings() as any).mindProfileId || '');
  let profiles: { id: string; name: string; model?: string }[] = [];
  try { profiles = (ctx() as any).ConnectionManagerRequestService?.getSupportedProfiles?.() || []; } catch { profiles = []; }
  const missing = cur && !profiles.some((p) => p.id === cur);
  const opts = [`<option value="" ${cur ? '' : 'selected'}>${t('mindProfileSame')}</option>`]
    .concat(profiles.map((p) => `<option value="${esc(p.id)}" ${p.id === cur ? 'selected' : ''}>${esc(p.name)}${p.model ? ` · ${esc(p.model)}` : ''}</option>`))
    .concat(missing ? [`<option value="${esc(cur)}" selected>⚠ ${esc(cur)}</option>`] : []);
  return field(t('mindProfile'), 'mindProfileTip', `<select class="text_pole" data-set="mindProfileId">${opts.join('')}</select>`, t('mindProfileShort'));
}

/** Connection for 装束与随身物追踪 ('' = the analysis connection), plus optional extra body parameters. */
function gearField(): string {
  const s = getSettings() as any;
  const cur = String(s.gearProfileId || '');
  let profiles: { id: string; name: string; model?: string }[] = [];
  try { profiles = (ctx() as any).ConnectionManagerRequestService?.getSupportedProfiles?.() || []; } catch { profiles = []; }
  const missing = cur && !profiles.some((p) => p.id === cur);
  const opts = [`<option value="" ${cur ? '' : 'selected'}>${t('gearProfileSame')}</option>`]
    .concat(profiles.map((p) => `<option value="${esc(p.id)}" ${p.id === cur ? 'selected' : ''}>${esc(p.name)}${p.model ? ` · ${esc(p.model)}` : ''}</option>`))
    .concat(missing ? [`<option value="${esc(cur)}" selected>⚠ ${esc(cur)}</option>`] : []);
  return field(t('gearProfile'), 'gearProfileTip', `<select class="text_pole" data-set="gearProfileId">${opts.join('')}</select>`, t('gearProfileShort')) +
    (cur ? field(t('gearExtraBody'), 'gearExtraBodyTip', `<textarea class="text_pole canon-extra" rows="1" data-set="gearExtraBody" placeholder="venice_parameters: {disable_thinking: true}">${esc(String(s.gearExtraBody || ''))}</textarea>`, t('taskExtraBodyShort')) : '');
}

/** Backup analysis connection: answers a task the main connection blocks, refuses or leaves empty. */
function backupField(profiles: { id: string; name: string; model?: string }[], main: string): string {
  const s = getSettings() as any;
  const cur = String(s.taskBackupProfileId || '');
  const missing = cur && !profiles.some((p) => p.id === cur);
  const opts = [`<option value="" ${cur ? '' : 'selected'}>${t('taskBackupNone')}</option>`]
    .concat(profiles.filter((p) => p.id !== main).map((p) => `<option value="${esc(p.id)}" ${p.id === cur ? 'selected' : ''}>${esc(p.name)}${p.model ? ` · ${esc(p.model)}` : ''}</option>`))
    .concat(missing ? [`<option value="${esc(cur)}" selected>⚠ ${esc(cur)}</option>`] : []);
  return field(t('taskBackup'), 'taskBackupTip', `<select class="text_pole" data-set="taskBackupProfileId">${opts.join('')}</select>`, t('taskBackupShort')) +
    (cur ? field(t('taskBackupExtraBody'), 'taskExtraBodyTip', `<textarea class="text_pole canon-extra" rows="1" data-set="taskBackupExtraBody" placeholder="venice_parameters: {disable_thinking: true}">${esc(String(s.taskBackupExtraBody || ''))}</textarea>`, t('taskExtraBodyShort')) : '');
}

let tipEl: HTMLElement | null = null;
let tipFor: HTMLElement | null = null;
/** One floating tooltip for every (i) icon: hover or keyboard focus shows it, a tap toggles it. */
function installTips() {
  if (tipEl) return;
  tipEl = document.createElement('div');
  tipEl.className = 'canon-tip';
  tipEl.style.display = 'none';
  document.body.appendChild(tipEl);
  const show = (el: HTMLElement) => {
    tipFor = el;
    tipEl!.textContent = el.dataset.tip || '';
    tipEl!.style.display = 'block';
    const r = el.getBoundingClientRect(), w = tipEl!.offsetWidth, h = tipEl!.offsetHeight;
    const left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 8));
    const top = r.bottom + 6 + h > window.innerHeight - 8 ? r.top - h - 6 : r.bottom + 6;
    tipEl!.style.left = `${left}px`;
    tipEl!.style.top = `${Math.max(8, top)}px`;
    promoteTopLayer(tipEl, { reappendFallback: true });
  };
  const hide = () => { if (!tipFor) return; tipFor = null; demoteTopLayer(tipEl); tipEl!.style.display = 'none'; };
  const icon = (ev: Event) => (ev.target as HTMLElement | null)?.closest?.('.canon-info') as HTMLElement | null;
  document.addEventListener('mouseover', (ev) => { const el = icon(ev); if (el) show(el); });
  document.addEventListener('mouseout', (ev) => { if (icon(ev) && tipFor && !tipFor.contains(document.activeElement)) hide(); });
  document.addEventListener('focusin', (ev) => { const el = icon(ev); if (el) show(el); });
  document.addEventListener('focusout', (ev) => { if (icon(ev)) hide(); });
  document.addEventListener('click', (ev) => {
    const el = icon(ev);
    if (el) { ev.preventDefault(); ev.stopPropagation(); if (tipFor === el && tipEl!.style.display === 'block') hide(); else show(el); }
    else if (tipFor) hide();
  }, true);
  window.addEventListener('scroll', hide, { capture: true, passive: true });
}

type CanonFilePickerMode = 'enable' | 'import' | 'update';

interface PinnedUiActionIntent {
  seq: number;
  mode: CanonFilePickerMode | 'lib-enable' | 'lib-update';
  chatId: string | null;
  pinnedTarget: ReturnType<StHost['captureTarget']>;
  navEpoch: number;
  bindingEpoch: number;
  campaignRef: ReturnType<CanonEngine['campaign']>;
  sessionId: string | null;
  branchId: string | null;
  profileId: string;
  valid?: () => boolean;
  onReturn?: () => void;
}

let uiActionIntentSeq = 0;
let activeFilePickerIntent: PinnedUiActionIntent | null = null;
let filePickerReadInFlight = false;

function captureUiActionIntent(mode: PinnedUiActionIntent['mode']): PinnedUiActionIntent {
  const camp = E?.campaign?.() ?? null;
  return {
    seq: ++uiActionIntentSeq,
    mode,
    valid: pinMaintenance(E, H),
    chatId: H.chatId(),
    pinnedTarget: H.captureTarget(),
    navEpoch: E?.getNavigationEpoch?.() ?? 0,
    bindingEpoch: E?.getBindingEpoch?.() ?? 0,
    campaignRef: camp,
    sessionId: camp?.sessionId ?? null,
    branchId: camp?.branchId ?? null,
    profileId: camp ? camp.worldProfileId ?? 'default' : activeWorldProfileId(),
  };
}

function validateUiActionIntent(
  intent: PinnedUiActionIntent | null,
  opts?: { requireWriter?: boolean },
): { ok: boolean; reasonZh?: string } {
  if (!intent || !intent.chatId) {
    return { ok: false, reasonZh: '未找到有效的目标聊天上下文，请重新点击操作按钮。' };
  }
  if (H.isGroup() || H.chatId() !== intent.chatId || !H.matchesTarget(intent.pinnedTarget)) {
    return { ok: false, reasonZh: '文件读取或等待期间已切换聊天或角色卡，已自动取消旧操作以防串档。' };
  }
  if ((E.getNavigationEpoch?.() ?? 0) !== intent.navEpoch) {
    return { ok: false, reasonZh: '等待期间发生过切换对话（含切走再切回），旧操作已作废，请重新选择文件。' };
  }
  if ((E.getBindingEpoch?.() ?? 0) !== intent.bindingEpoch) {
    return { ok: false, reasonZh: '等待期间当前聊天的绑定状态已变更（如解绑或重新绑定），旧操作已自动取消。' };
  }
  const curCamp = E.campaign();
  if (
    (intent.valid && !intent.valid()) ||
    curCamp !== intent.campaignRef
    || (curCamp?.sessionId ?? null) !== intent.sessionId
    || (curCamp?.branchId ?? null) !== intent.branchId
    || (curCamp ? curCamp.worldProfileId ?? 'default' : activeWorldProfileId()) !== intent.profileId
  ) {
    return { ok: false, reasonZh: '等待期间当前存档对象或分支已变化，旧操作已自动中止。' };
  }
  if (E.hasPendingUnbindVerification?.()) {
    return { ok: false, reasonZh: '当前聊天存在尚未核实的解绑结果，请先点击「核实解绑状态」确认后再操作。' };
  }
  if (opts?.requireWriter && !hostIsWriter()) {
    return { ok: false, reasonZh: '当前标签页已失去写入权限（只读状态），已阻止自动修改本局存档。' };
  }
  return { ok: true };
}

export function triggerPinnedCanonFilePicker(mode: CanonFilePickerMode, onReturn?: () => void): boolean {
  if (!H.chatId()) { toast('error', t('noChat')); return false; }
  if (H.isGroup()) { toast('error', t('groupUnsupported')); return false; }
  if (E.hasPendingUnbindVerification?.()) {
    toast('warning', '上一次解绑结果尚未确认，请先点击「核实解绑状态」或刷新页面后再执行其他写入操作。');
    return false;
  }
  if (mode === 'update' && !hostIsWriter()) {
    toast('error', '当前标签页处于只读状态（另一标签页正在占用本局），请切回主标签页更新资料包。');
    return false;
  }
  if (filePickerReadInFlight) {
    toast('warning', '上一份文件仍在读取中，请稍候完成后再操作。');
    return false;
  }
  const fi = document.getElementById('canon-engine-file') as HTMLInputElement | null;
  if (!fi) return false;
  activeFilePickerIntent = { ...captureUiActionIntent(mode), onReturn };
  fi.value = '';
  fi.click();
  return true;
}

async function runPinnedUpdateOrRelink(intent: PinnedUiActionIntent, text: string, meta?: PackUpdateMeta) {
  const check = validateUiActionIntent(intent, { requireWriter: true });
  if (!check.ok) {
    toast('warning', check.reasonZh || '目标聊天已变化，已取消旧资料包更新操作。');
    return;
  }
  await updateOrRelink(text, meta, intent);
}

async function deleteLibraryPack(e: LibraryEntry) {
  if (!mayReadOriginal()) return;
  const same = H.chatId() ? pinMaintenance(E, H) : () => !H.chatId() && !E.campaign();
  if (!await confirmDialog(`${t('libDelete')}: ${e.title} v${e.version}?${E.campaign()?.packHash === e.hash ? '\n\n' + t('libDeleteInUse') : '\n\n' + t('libDeleteOther')}`, t('libDelete'))) return;
  if (!same() || maintenance(E, hostIsWriter(), !!H.writeConflict?.()).reason('lib-del')
    || !listLibrary().some(item => item.hash === e.hash && item.file === e.file)) {
    toast('warning', '聊天或资料包状态已变，请重新核对。');
    return;
  }
  await removeFromLibrary(e);
}

async function onSettingsClick(ev: Event) {
  const jumpBtn = (ev.target as HTMLElement).closest('[data-jump]') as HTMLElement | null;
  if (jumpBtn) {
    const jump = jumpBtn.dataset.jump;
    if (jump === 'profiles') {
      void openWorldProfilesDialog().catch((err) => reportError('world-profiles', err));
      return;
    }
  }
  const b = (ev.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
  if (!b) return;
  const act = b.dataset.act;
  const file = document.getElementById('canon-engine-file') as HTMLInputElement;
  const libEntry = (): LibraryEntry | undefined => listLibrary()[Number(b.dataset.i)];
  try {
    if ((b as HTMLButtonElement).disabled) return;
    const block = maintenance(E, hostIsWriter(), !!H.writeConflict?.()).reason(act);
    if (block) { toast('warning', block); refreshUi(); return; }
    let onReturn: (() => void) | undefined;
    if (act && ['toggle','import','export','rollback-upgrade','rescue-wizard','update','rebuild','unbind','lib-update'].includes(act)) {
      const panel = b.closest<HTMLDialogElement>('#ce-settings-panel[open]');
      if (panel) {
        const offset = panel.querySelector<HTMLElement>('.sp-scroll')?.scrollTop ?? 0;
        panel.close();
        onReturn = () => {
          if (!panel.isConnected || panel.open) return;
          openSettingsPanel();
          panel.querySelector<HTMLElement>(`[data-act="${act}"]`)?.focus?.({ preventScroll: true });
          const body = panel.querySelector<HTMLElement>('.sp-scroll');
          if (body) body.scrollTop = offset;
        };
      }
    }
    if (act === 'open-unified-console') { closeSettingsPanel(); openUnifiedConsole(); return; }
    if (act === 'open-settings-panel') { openSettingsPanel(); return; }
    if (act === 'open-workspace') {
      if (isMultiCardGroupChat()) { toast('info', t('groupUnsupported')); return; }
      if (isNoCharacterChatOpen()) {
        toast('info', getLang() === 'en' ? 'Open a single character card chat first.' : '请先打开一张单人角色卡的对话');
        openSettingsPanel();
        return;
      }
      closeSettingsPanel();
      if (E.campaign()?.enabled) openGraph();
      else openAtlasPanel();
      return;
    }
    if (act === 'prompts') { openPrompts(H,E,getSettings); return; }
    if (act === 'studio') { closeSettingsPanel(); studio(); return; }
    if (act === 'guide') { closeSettingsPanel(); guide?.open(); return; }
    if (act === 'bridge') { openCardBridge(H,E,getSettings,refreshUi); return; }
    if (act === 'convergence') { closeSettingsPanel(); openConvergencePanel(); return; }
    if (act === 'vector-recall') { openVectorPanel(); return; }
    if (act === 'task-preset') { openTaskPresetPanel(); return; }
    if (act === 'copyValue') { if (await copyText(b.dataset.value || '')) b.textContent = t('copied'); return; }
    if (act === 'copilot-open') { showCopilot(); return; }
    if (act === 'enable' || act === 'import' || act === 'update') {
      void file;
      triggerPinnedCanonFilePicker(act as CanonFilePickerMode, onReturn);
      return;
    } else if (act === 'lib-enable' || act === 'lib-update') {
      const e = libEntry(); if (!e) return;
      if (!H.chatId()) { toast('error', t('noChat')); return; }
      if (H.isGroup()) { toast('error', t('groupUnsupported')); return; }
      if (act === 'lib-update' && !hostIsWriter()) {
        toast('error', '当前标签页处于只读状态，请切回主标签页更新资料包。');
        return;
      }
      const libIntent = { ...captureUiActionIntent(act), onReturn };
      const text = await loadFromLibrary(e);
      const check = validateUiActionIntent(libIntent, { requireWriter: act === 'lib-update' });
      if (!check.ok) {
        toast('warning', check.reasonZh || '读取资料库期间目标聊天已变化，已取消操作。');
        return;
      }
      if (act === 'lib-enable') openBindWizard(text); else await updateOrRelink(text, undefined, libIntent);
    } else if (act === 'verify-pending-unbind') {
      await runUnifiedUnbindFlow(safetyDeps(), { skipConfirm: true });
      return;
    } else if (act === 'lib-view') {
      if(!mayReadOriginal())return;
      const e = libEntry(); if (!e) return;
      const rawText = await loadFromLibrary(e);
      const r = validatePackText(rawText);
      if (!r.ok || !r.loaded) {
        const errors = r.errors.map(x => x.path + ' ' + x.message);
        const at = Date.now();
        toast('error', `${t('validation')}: ${t('failed')} — ${errors.slice(0, 3).join('; ')}`, () =>
          diagnosticReport({ status: 'error', errorKind: 'invalid_pack', reason: errors.join('\n'), at }, 'pack'));
        return;
      }
      if(isBlind())return;
      packPreview = { label: `${e.title} v${e.version}`, pack: r.loaded, origin: parseOriginLabel(r.loaded.pack.calendar.origin_label), text: rawText };
      closeSettingsPanel();
      openGraph();
    } else if (act === 'lib-del') {
      const e = libEntry(); if (!e) return;
      await deleteLibraryPack(e);
      refreshUi();
    } else if (act === 'graph') { closeSettingsPanel(); openGraph(); }
    else if (act === 'inspect') { closeSettingsPanel(); toggleInspector(true); }
    else if (act === 'rebuild') { await rebuildWithConfirmation(); }
    else if (act === 'retry') { await confirmedRetry(); scheduleAutoHideSync(H, E, () => getSettings().autoHideKeepFloors); }
    else if (act === 'export') {
      openVerifiedBackupExportModal(safetyDeps(onReturn));
      return;
    } else if (act === 'save-only') {
      if (E.campaign()?.recoveryState.status === 'unsaved' && hostIsWriter() && !offlineNow()) await E.retrySaveOnly();
    } else if (act === 'emergency-export') {
      // A native modal makes a body-level overlay inert. Keep the exact settings DOM for return.
      const panel = b.closest<HTMLDialogElement>('#ce-settings-panel[open]');
      const view = panel?.querySelector<HTMLElement>('.sp-scroll');
      const offset = view?.scrollTop || 0;
      panel?.close();
      openUnsavedEmergencyModal(safetyDeps(), {
        allowSafeRefresh: !E.hasPendingUnbindVerification(),
        onReturn: () => {
          if (!panel?.isConnected || panel.open) return;
          panel.showModal();
          b.focus({ preventScroll: true });
          if (view) view.scrollTop = offset;
        },
      });
      return;
    } else if (act === 'rescue-wizard') {
      openRescueRecoveryWizard(safetyDeps(onReturn));
      return;
    } else if (act === 'rollback-upgrade') {
      openRollbackUpgradeModal(safetyDeps(onReturn));
      return;
    } else if (act === 'recheck-pack') {
      const out = await E.recheckPackStatus();
      toast(out.status === 'ok' ? 'info' : 'warning', out.status === 'ok' ? '资料包已重新连接并校验通过。' : packAdvice(out.status));
    } else if (act === 'diagnostic') {
      const rs = E.campaign()?.recoveryState;
      const st = E.status;
      const current = rs && rs.status !== 'ok' && (!st.errorKind || !rs.errorKind || st.errorKind === rs.errorKind);
      showFailureReport(diagnosticReport(current ? rs : { status: 'error', reason: st.message, errorKind: st.errorKind }), true);
      return;
    } else if (act === 'toggle') {
      await openPauseResumeFlow(safetyDeps(onReturn));
      return;
    } else if (act === 'unbind') {
      await runUnifiedUnbindFlow(safetyDeps());
      return;
    }
  } catch (e) {
    reportError('settings', e);
  }
  refreshUi();
}

async function onSettingsChange(ev: Event) {
  const tgt = ev.target as HTMLInputElement;
  if (tgt.dataset.campaignPacing !== undefined) {
    if (!E.campaign() || typeof E.setPacing !== 'function') return;
    const next = normalizePacing(tgt.value);
    tgt.disabled = true;
    try {
      await E.setPacing(next);
    } catch (err) {
      reportError('pacing', err);
    } finally {
      tgt.disabled = false;
    }
    const hub = document.querySelector<HTMLDialogElement>('#ce-hub');
    if (hub?.open) renderHubContent(hub);
    refreshUi();
    return;
  }
  if (tgt.dataset.campaignLivingWorld !== undefined) {
    if (!E.campaign() || typeof E.setLivingWorldMode !== 'function') return;
    const next = normalizeLivingWorldMode(tgt.value);
    tgt.disabled = true;
    try {
      await E.setLivingWorldMode(next);
    } catch (err) {
      reportError('living-world', err);
    } finally {
      tgt.disabled = false;
    }
    const hub = document.querySelector<HTMLDialogElement>('#ce-hub');
    if (hub?.open) renderHubContent(hub);
    refreshUi();
    return;
  }
  if (tgt.dataset.campaignAnchorPolicy !== undefined) {
    if (!E.campaign() || typeof E.setHardAnchorPolicy !== 'function') return;
    const next = normalizeHardAnchorPolicy(tgt.value);
    tgt.disabled = true;
    try {
      await E.setHardAnchorPolicy(next);
    } catch (err) {
      reportError('anchor-policy', err);
    } finally {
      tgt.disabled = false;
    }
    const hub = document.querySelector<HTMLDialogElement>('#ce-hub');
    if (hub?.open) renderHubContent(hub);
    refreshUi();
    return;
  }
  const key = tgt.dataset.set;
  if (!key) return;
  const s = getSettings() as any;
  if (key.startsWith('voice:')) {
    s.playerVoice = { ...playerVoice(s.playerVoice), [key.slice(6)]: tgt.checked };
    s.voiceOpen = true;
    applyLocal(E,H,s);
    ctx().saveSettingsDebounced?.();
    refreshUi();
    return;
  }
  if (key === 'ignoreFirstMessage' && !confirmGreetingChange(tgt.checked)) {
    tgt.checked = !!s[key];
    return;
  }
  s[key] = key === 'narrativePacing'
    ? normalizePacing(tgt.value)
    : key === 'livingWorldMode'
      ? normalizeLivingWorldMode(tgt.value)
      : key === 'hardAnchorPolicy'
        ? normalizeHardAnchorPolicy(tgt.value)
        : key === 'mindSource'
          ? normalizeMindSource(tgt.value)
          : key === 'mindNativeHints'
            ? normalizeMindNativeHints(tgt.value)
            : key === 'livingMode'
              ? normalizeLivingMode(tgt.value)
              : key === 'autoHideKeepFloors'
                ? normalizeAutoHideKeepFloors(tgt.value)
                : tgt.type === 'checkbox' ? tgt.checked : tgt.tagName === 'SELECT' || tgt.tagName === 'TEXTAREA' || tgt.type === 'text' ? tgt.value : Number(tgt.value);
  if (key === 'autoHideKeepFloors') tgt.value = String(s.autoHideKeepFloors);
  if (key === 'mindNativeHints') tgt.value = String(s.mindNativeHints);
  if (key === 'livingMode' && s.livingMode !== 'natural') void clearLivingPrompt();
  if (key === 'uiLang') setLang(tgt.value === 'en' ? 'en' : 'zh');
  if (key === 'notifyDone' && tgt.checked) primeNotifications(); // the click is the user gesture permission prompts want
  applyLocal(E,H,s);
  ctx().saveSettingsDebounced?.();
  if (key === 'autoHideKeepFloors' && E.campaign()?.enabled) {
    scheduleAutoHideSync(H, E, () => getSettings().autoHideKeepFloors, { immediate: true });
  }
  // the first message counts as story again, or no longer: the bound chat is read again
  if (key === 'ignoreFirstMessage' && E.campaign()) { E.sourceChanged('settings'); void E.reconcile('ignore_first_message', { allowModel: false }).catch(() => {}).finally(() => refreshUi()); }
  refreshUi();
}

async function onFileChosen(fi: HTMLInputElement) {
  const f = fi.files?.[0];
  fi.value = '';
  if (!f) return;
  // Consume the pinned intent atomically BEFORE `await f.text()` so double-clicks / queued `change` events cannot race!
  const intent = activeFilePickerIntent;
  activeFilePickerIntent = null;
  if (!intent || filePickerReadInFlight) {
    toast('warning', '未匹配到有效的文件选择上下文或上一份文件正在处理中，请重新点击对应按钮选择文件。');
    return;
  }
  const preCheck = validateUiActionIntent(intent, { requireWriter: intent.mode === 'update' });
  if (!preCheck.ok) {
    toast('warning', preCheck.reasonZh || '目标聊天已变化，已取消文件读取。');
    return;
  }
  filePickerReadInFlight = true;
  try {
    const text = await f.text();
    const postCheck = validateUiActionIntent(intent, { requireWriter: intent.mode === 'update' });
    if (!postCheck.ok) {
      toast('warning', postCheck.reasonZh || '读取文件期间聊天或存档状态已变化，已自动取消操作。');
      return;
    }
    if (intent.mode === 'import') {
      // L1 True Read-Only 6-Item Preview & Format Recognition (0 writes, 0 uploads, 0 model calls on preview!)
      openSmartImportFileModal(safetyDeps(intent.onReturn), text);
    } else if (intent.mode === 'enable') {
      openBindWizard(text,{onReturn:intent.onReturn});
    } else {
      await updateOrRelink(text, undefined, intent);
    }
  } catch (e) {
    reportError('pack', e);
  } finally {
    filePickerReadInFlight = false;
    refreshUi();
  }
}

// ---------------------------------------------------------------------------------------------
function modal(html: string, opts?: { onDismiss?: (byUser?: boolean) => void | boolean }): HTMLElement {
  syncHostTheme();
  const el = document.createElement('div');
  el.className = 'canon-modal-backdrop';
  el.innerHTML = `<div class="canon-modal" role="dialog" aria-modal="true">${html}</div>`;
  const prior = (typeof document !== 'undefined' ? document.activeElement : null) as { focus?: () => void } | null;
  let cleaned = false;
  let dismissed = false;
  const origRemove = el.remove.bind(el);
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    document.removeEventListener('keydown', onKey);
  };
  const close = () => {
    cleanup();
    demoteTopLayer(el);
    origRemove();
    prior?.focus?.();
  };
  const requestDismiss = () => {
    if (dismissed) return;
    if (opts?.onDismiss?.(true) === false) return;
    dismissed = true;
    close();
  };
  const onKey = (ev: KeyboardEvent) => {
    if (!el.isConnected) { cleanup(); return; }
    if (ev.key !== 'Escape') return;
    if (document.querySelector('dialog[open]')) return;
    ev.preventDefault?.();
    ev.stopPropagation?.();
    requestDismiss();
  };
  el.remove = () => {
    if (!dismissed) {
      dismissed = true;
      opts?.onDismiss?.(false);
    }
    cleanup();
    demoteTopLayer(el);
    origRemove();
  };
  el.addEventListener('keydown', onKey);
  el.addEventListener('click', (ev) => {
    if (ev.target === el || (ev.target as HTMLElement).closest?.('[data-close], [data-modal-x]')) {
      requestDismiss();
    }
  });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(el);
  promoteTopLayer(el, { reappendFallback: true });
  return el;
}

export type TakeoverScope = 'latest' | 'recent' | 'full';
export const LEGACY_TAKEOVER_THRESHOLD = 0;

export function estimateLegacyBackfillCalls(floors: number): { min: number; typical: number } {
  const n = Number.isFinite(floors) ? Math.floor(floors) : 0;
  if (n <= 0) return { min: 0, typical: 0 };
  return {
    min: Math.max(1, Math.round(n * 1.5)),
    typical: Math.max(2, Math.round(n * 1.8) + 4),
  };
}

export function shouldShowTakeoverScope(existingMessages: number): boolean {
  return Number.isFinite(existingMessages) && existingMessages > LEGACY_TAKEOVER_THRESHOLD;
}

function closeTopLayerSetupDialogs() {
  if (typeof document === 'undefined') return;
  const closeDialog = (el: HTMLDialogElement) => {
    try {
      if (typeof el.close === 'function') el.close();
      else {
        el.open = false;
        el.removeAttribute?.('open');
      }
    } catch { /* ignore */ }
  };
  const studioEl = document.getElementById('ce-studio') as HTMLDialogElement | null;
  if (studioEl?.open) {
    const fold=studioEl.querySelector?.<HTMLButtonElement>('[data-do=fold]');
    if(fold&&!fold.hidden)fold.click();
    else {closeDialog(studioEl);studioEl.remove?.();}
  }
  const atlasEl = document.getElementById('ce-atlas') as HTMLDialogElement | null;
  if (atlasEl?.open) {
    const running = !!atlasEl.classList?.contains('at-live');
    const closeBtn = atlasEl.querySelector?.<HTMLButtonElement>('[data-do="close"]');
    if (closeBtn && !closeBtn.disabled) {
      try { closeBtn.click(); } catch { /* ignore */ }
    }
    if (atlasEl.open) closeDialog(atlasEl);
    if (!running && atlasEl.isConnected) atlasEl.remove?.();
  }
  const hubEl = document.getElementById('ce-hub') as HTMLDialogElement | null;
  if (hubEl?.open) {
    closeDialog(hubEl);
  }
  closeWorldConvergenceModal();
}

export function formatBindDuration(ms: number, lang: 'zh' | 'en' = 'zh'): string {
  const sec = Math.max(0, Math.round(ms / 1000));
  if (lang === 'en') {
    if (sec < 60) return `${sec}s`;
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
  }
  if (sec < 60) return `${sec} 秒`;
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return rem > 0 ? `${mins} 分 ${rem} 秒` : `${mins} 分钟`;
}

export function renderBindBackfillProgressHtml(
  progress: BackfillProgress | undefined,
  opts: { lang: 'zh' | 'en'; elapsedMs: number; completedSamples: number },
): string {
  const isEn = opts.lang === 'en';
  const elapsedText = formatBindDuration(opts.elapsedMs, opts.lang);
  if (!progress) {
    const headline = isEn
      ? 'Preparing legacy backfill… (click ×, Cancel & Stop, or press Esc anytime to abort)'
      : '正在准备补读旧存档（可随时点右上角 ×、取消并停止或按 Esc 中止）…';
    const meta = isEn ? `Elapsed ${elapsedText}` : `已耗时 ${elapsedText}`;
    return `<div class="ce-bind-progress is-indeterminate" data-bind-progress>
      <div class="ce-bind-prog-head"><span class="ce-bind-prog-title">${esc(headline)}</span><span class="ce-bind-prog-pct">0%</span></div>
      <div class="ce-bind-prog-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="ce-bind-prog-fill" style="width:0%"></div></div>
      <div class="ce-bind-prog-meta">${esc(meta)}</div>
    </div>`;
  }
  const pct = Math.min(100, Math.max(0, Math.round(progress.percent)));
  const cpEvery = Math.max(1, Math.round(progress.checkpointEvery || 10));
  const headline = isEn
    ? `Backfilling legacy save: ${progress.current} / ${progress.total} (${pct}%) · Auto-saves every ${cpEvery}, safe to cancel`
    : `正在补读旧存档：第 ${progress.current} / ${progress.total} 条（${pct}%）· 每 ${cpEvery} 楼自动存盘，中途取消不丢进度`;
  const roleLabel = isEn
    ? (progress.role === 'user' ? 'Player' : 'GM')
    : (progress.role === 'user' ? '玩家消息' : 'AI 回复');
  const parts: string[] = [];
  if (progress.floor != null && progress.totalFloors != null) {
    parts.push(isEn ? `Floor #${progress.floor} / ${progress.totalFloors}` : `原第 #${progress.floor} / ${progress.totalFloors} 楼`);
  }
  parts.push(roleLabel);
  if (progress.task) parts.push(progress.task);
  parts.push(isEn ? `Elapsed ${elapsedText}` : `已耗时 ${elapsedText}`);
  const sampleCount = Math.max(0, Math.floor(opts.completedSamples));
  const remaining = Math.max(0, progress.total - progress.current);
  if (sampleCount >= 3 && remaining > 0 && opts.elapsedMs >= 500) {
    const etaMs = Math.round((opts.elapsedMs / sampleCount) * remaining);
    parts.push(isEn ? `ETA ~${formatBindDuration(etaMs, 'en')}` : `预计剩余约 ${formatBindDuration(etaMs, 'zh')}`);
  }
  return `<div class="ce-bind-progress" data-bind-progress data-bind-current="${progress.current}" data-bind-total="${progress.total}" data-bind-percent="${pct}">
    <div class="ce-bind-prog-head"><span class="ce-bind-prog-title">${esc(headline)}</span><span class="ce-bind-prog-pct">${pct}%</span></div>
    <div class="ce-bind-prog-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="${esc(headline)}"><div class="ce-bind-prog-fill" style="width:${pct}%"></div></div>
    <div class="ce-bind-prog-meta">${esc(parts.join(' · '))}</div>
  </div>`;
}

// A library title or even a matching card name is not ownership. Only remember
// successful bindings observed here, for this account and exact profile.
let materials:{scope:string; view:MaterialReview}|undefined;
function openingSpace() {
  return scopeNow()?.key??'';
}
function currentMaterials(){
  if(!materials || materials.scope!==openingScope())return;
  const scope=scopeNow();
  if(scope && materials.view.stamp===scope.stamp && materials.view.scope===scope.key)return materials.view;
}
async function openMaterialReview(hash:string,back:()=>void) {
  const scope=scopeNow(),intent=captureUiActionIntent('lib-enable');
  const entry=listLibrary().find(x=>x.hash===hash);
  if(!scope || !entry){toast('warning','当前聊天或所选资料已经变化，请重新打开。');back();return;}
  const box=modal(`<div class="canon-modal-head"><h3>核对资料归属</h3><button type="button" class="canon-modal-x" data-close aria-label="关闭">×</button></div>
    <div class="ce-start-checks" data-material-preview>正在检查文件和归属。尚未写入。</div>
    <div role="status" data-material-tip></div><div class="canon-row"><button class="menu_button" data-close>返回</button></div>`,
    {onDismiss:byUser=>{if(byUser)back();}});
  box.id='ce-material-review';
  const current=()=>box.isConnected && validateUiActionIntent(intent).ok &&
    listLibrary().some(x=>x.hash===hash && x.file===entry.file);
  const target=materialTarget(current);
  const preview=box.querySelector<HTMLElement>('[data-material-preview]')!;
  const tip=box.querySelector<HTMLElement>('[data-material-tip]')!;
  try{
    const links=await readLinks(target),previous=links.find(x=>x.key===scope.key);
    const relation=membership(links,scope,hash);
    let summary:ReturnType<typeof E.previewPack>['summary'];
    if(entry.packId!=='ce_chat_only_v1')try{
      const text=await loadFromLibrary(entry);
      const pack=E.previewPack(text);
      if(pack.ok && pack.summary?.hash===hash && pack.summary.packId!=='ce_chat_only_v1')summary=pack.summary;
    }catch{/* allow unlinking a missing file without claiming it */}
    if(!current() || !sameScope(scope))throw Error();
    const currentLink=previous?.hash===hash;
    const notes=[
      '已选文件 · '+(isBlind()?blindPack(hash):entry!.title+' · #'+hash.slice(0,10)),
      linkLabel({links,scope:scope.key,stamp:scope.stamp},hash),
      summary?'文件已核对 · '+summary.events+' 个事件。':'文件无法核实，不能关联。请检查登录和原文件。',
      currentLink?'取消关联只移除本世界的推荐。':previous?'确认后会替换本世界原先的开局推荐。':'确认后，下次用这张卡的同一世界开局会检查这份资料。',
      '只记住资料归属。不会改动任何存档、删除文件、调用模型或自动启用。'
    ];
    if(!isBlind())notes.splice(1,0,'当前目标 · '+String(ctx().name2 || '当前角色卡')+' / '+
      formatProfileLabel(baseCardKey(),activeWorldProfileId(),getSettings().worldProfiles).name);
    if(relation==='otherCard'||relation==='otherProfile')notes.push('这份资料还有其他归属，请确认适用于这里。原来的关联会保留。');
    preview.innerHTML=notes.map(x=>'<div>'+esc(x)+'</div>').join('');
    const row=box.querySelector<HTMLElement>('.canon-row')!;
    let writing=false;
    function add(unlink:boolean,label:string){
      const b=document.createElement('button');
      b.type='button';b.className='menu_button';b.dataset.materialAction=unlink?'unlink':'link';b.textContent=label;
      row.append(b);
      b.onclick=async()=>{
        if(writing || !current() || !validateUiActionIntent(intent,{requireWriter:true}).ok) {
          tip.textContent='当前页面无法写入，请检查其他标签页或重新打开。';return;
        }
        writing=true;
        try{
          const mounted=unlink?undefined:await loadMountedLoreEntries();
          const books=booksDigest(mounted);
          if(!unlink){
            const p=E.previewPack(await loadFromLibrary(entry!));
            if(!p.ok || p.summary?.hash!==hash || !books)throw Error();
          }
          if(!current() || !validateUiActionIntent(intent,{requireWriter:true}).ok)throw Error();
          await setLink(target,scope!,previous?.revision,unlink?undefined:hash,books,mountedBaseline(mounted,activeWorldProfileId()));
          if(!current())return;
          materials=undefined;box.remove();back();
          toast('info',unlink?'已取消本世界的资料推荐，原文件仍在。':'已记住本卡本世界的开局资料。');
        }catch{tip.textContent='归属未确认。请检查文件和世界书，重新打开后再核对。';}
        finally{writing=false;}
      };
    }
    if(currentLink)add(true,'取消本世界关联');
    if(summary)add(false,currentLink?'重新确认这个版本':'确认关联本卡本世界');
  }catch{preview.textContent='无法核对本次资料。请检查账号、聊天和资料库后重新打开。';}
}
let observedBooks: {scope:string; count:number; activeJob:boolean} | undefined;
let openingCheckId = 0;
function openingBooksKey() {
  const c = ctx(), ch = c.characters?.[c.characterId];
  return [ch?.data?.extensions?.world, collectChatWorldNames(c,c), collectExtraWorldNames(ch,c),
    ch?.data?.character_book?.entries?.length];
}
function openingScope(){
  return JSON.stringify([openingSpace(),H.chatId(),E.getNavigationEpoch?.(),baseCardKey(),activeWorldProfileId(),openingBooksKey()]);
}
async function checkMountedBooks() {
  const scope=openingScope(),id=++openingCheckId,camp=E.campaign();
  const current=()=>scope===openingScope() && id===openingCheckId && E.campaign()===camp;
  const before=camp?undefined:openingSurvey().facts;
  const [view,set,activeJob]=await Promise.all([
    inspectLinks(materialTarget(current),!camp).catch(()=>undefined),
    camp?undefined:booksForCard(),camp?false:hasActiveProfileJob(cardKey()),
  ]);
  if(!current())return false;
  const old=materials;
  materials=view?{scope,view}:undefined;
  const changed=JSON.stringify(old)!==JSON.stringify(materials);
  if(!set || !before)return changed;
  // Do not read book text, evaluate scripts, start extraction, or treat a
  // globally enabled book as a reason to recommend this card's world.
  const count = set.books.filter(b=>['角色主书','角色附加','本聊天','内嵌'].includes(b.role)).length;
  observedBooks = {scope,count,activeJob};
  return changed || before.books!==count || !!before.activeJob!==activeJob;
}
function openingSurvey() {
  const c=ctx(), ch=c.characters?.[c.characterId], data=ch?.data || {};
  const all=storyMessages(c,false), story=storyMessages(c);
  const embedded = Array.isArray(data.character_book?.entries) ? data.character_book.entries : [];
  const profiles=getCardProfileRegistry(baseCardKey(),getSettings().worldProfiles).profiles.length;
  const books=new Set([data.extensions?.world, ...collectChatWorldNames(c,c), ...collectExtraWorldNames(ch,c)].filter(Boolean));
  const observed = observedBooks?.scope===openingScope() ? observedBooks.count : undefined;
  const alternatives=data.alternate_greetings ?? ch?.alternate_greetings;
  const intro = all.length ? (all[0].is_user ? '' : all[0].mes) : (data.first_mes ?? ch?.first_mes);
  const facts = surveyOpening(story,{
    omittedGreeting:all.length>story.length, greeting:intro, profiles,
    books: observed ?? (books.size + (embedded.length ? 1 : 0)),
    alternatives:Array.isArray(alternatives)?alternatives.length:0,
    bridge:!!H.cardBridge?.()?.rows?.length,
    mixedBooks: embedded.length > 0 && detectMultiWorldCardHint({profileCount:profiles+1,
      entries:embedded.map((e:any)=>({title:String(e?.comment ?? ''),enabled:!e?.disable && e?.enabled !== false}))}).likelyMultiWorld,
  });
  facts.activeJob = observedBooks?.scope===openingScope() && observedBooks.activeJob;
  const view=currentMaterials();
  facts.materialIssue=view?.issue;
  facts.booksChanged=view?.changed;
  return {facts,reuseHash:view?.selected,previousHash:view?.previous};
}
function connectionSelected() {
  const id=getSettings().taskProfileId;
  return !!id && (id===CHAT_PROFILE || profileOptions(id).profiles.some(p=>p.id===id));
}

export function openBindWizard(text: string, bindOpts?: { convergence?: ConvergenceConfig; onReturn?: () => void; reuseScope?: string; usePrevious?:boolean }) {
  if (H.getCampaign() || !H.chatId() || H.isGroup() || document.getElementById('ce-binding')) {
    toast('warning','请核对当前聊天。已建档的对话请用「世界资料」补充资料，无需重新绑定。'); return;
  }
  const openedEpoch=E.getNavigationEpoch?.(), openedBinding=E.getBindingEpoch?.(), ownerAtOpen=account();
  const startTarget=H.captureTarget?.();
  const sameChat=()=>H.chatId()===intendedChat && guideKey(H)===intendedCard && !H.getCampaign()
    && ownerAtOpen===account() && openedEpoch===E.getNavigationEpoch?.() && openedBinding===E.getBindingEpoch?.()
    && (!startTarget || H.matchesTarget(startTarget));
  const onReturn=()=>{if(bindOpts?.onReturn && sameChat())queueMicrotask(()=>{if(sameChat())bindOpts.onReturn?.();});};
  guide?.cancel();
  closeTopLayerSetupDialogs();
  const intendedChat=H.chatId(),intendedCard=guideKey(H);
  const p = E.previewPack(text);
  const visible = storyMessages();
  const chatLen = visible.length;
  const existing = chatLen > 0;
  const single = chatLen === 1;
  const singlePlayer = single && !!visible[0].is_user;
  const bindSnapshot = () => JSON.stringify((ctx().chat || []).map((m: any) =>
    [m?.is_user, m?.is_system, m?.name, m?.mes, m?.swipe_id, m?.extra?.[NS]?.mid, m?.extra?.[NS]?.vid]));
  const firstCheck=openingSurvey().facts;
  const seenLink=currentMaterials()?.links.find(l=>l.key===openingSpace());
  const seenScope=scopeNow();
  const checkLabels=openingChecks(firstCheck);
  const checkedConnection=getSettings().taskProfileId;
  let checkedProfile=activeWorldProfileId();
  const openingOptions=()=>{
    const entries=ctx().characters?.[ctx().characterId]?.data?.character_book?.entries;
    return JSON.stringify([!!getSettings().ignoreFirstMessage,openingBooksKey(),
      Array.isArray(entries) ? entries.map((e:any)=>[e?.id, e?.enabled, e?.disable, e?.comment, e?.content]) : null]);
  };
  const initialOptions=openingOptions();
  const openedWith = bindSnapshot();
  const showTakeover = shouldShowTakeoverScope(chatLen);
  const isEn = getLang() === 'en';
  const modalHeader = (titleText: string) => `<div class="canon-modal-head"><h3>${titleText}</h3><button type="button" class="canon-modal-x" data-modal-x aria-label="${isEn ? 'Close' : '关闭'}" title="${isEn ? 'Close (Esc)' : '关闭（Esc）'}">${symbol('close')}</button></div>`;
  const singleLabel = singlePlayer ? (isEn ? 'player message' : '玩家消息') : (isEn ? 'opening greeting' : '角色开场白');
  const maxRecent = Math.max(1, chatLen - 1);
  const defaultRecent = Math.min(20, maxRecent);
  const fullEst = estimateLegacyBackfillCalls(chatLen);
  const formatCallRange = (floors: number): string => {
    if (floors === 1) {
      const n = visible.at(-1)?.is_user ? 1 : 2;
      return isEn ? `~${n} analysis call(s)` : `约 ${n} 次分析调用`;
    }
    const est = estimateLegacyBackfillCalls(floors);
    return isEn ? `~${est.min}–${est.typical} model calls` : `约 ${est.min}–${est.typical} 次模型调用`;
  };
  const clampRecent = (raw: unknown): number => {
    const str = String(raw ?? '').trim();
    if (!str) return defaultRecent;
    const num = Number(str);
    if (!Number.isFinite(num)) return defaultRecent;
    return Math.max(1, Math.min(maxRecent, Math.floor(num)));
  };
  const renderTakeoverNotice = (scope: TakeoverScope, recentN: number): string => {
    if (single) return scope === 'latest'
      ? (isEn ? `Skip this ${singleLabel}. No calls. Start tracking on the next turn.` : `跳过这条${singleLabel}，从下一轮开始记录。建档 0 次模型调用。`)
      : (isEn ? `Read one ${singleLabel} now. ${formatCallRange(1)}. Persona or retries may add calls.`
        : `立即读取这条${singleLabel}，${formatCallRange(1)}。读取人设或重试可能增加费用。`);
    if (scope === 'latest') {
      return isEn
        ? `${intendedChat} · ${chatLen} messages. Selected "Start from latest floor only": 0 historical backfill model calls on bind, ready in seconds (Persona, items, and Horae state remain untouched).`
        : `${intendedChat} · 共 ${chatLen} 条消息。当前选择「仅从最新楼层起跑」：确认绑定时 0 历史回填模型调用，秒级就绪（不会重置玩家人设（Persona）、物品或时间追踪（Horae）状态）。`;
    }
    if (scope === 'recent') {
      const skipped = Math.max(0, chatLen - recentN);
      return isEn
        ? `${intendedChat} · ${chatLen} messages. Selected "Backfill recent ${recentN} floors": skipping ${skipped} earlier messages, analyzing last ${recentN} messages (${formatCallRange(recentN)}).`
        : `${intendedChat} · 共 ${chatLen} 条消息。当前选择「仅回填最近 ${recentN} 楼」：跳过更早 ${skipped} 楼，只分析最近 ${recentN} 条消息（${formatCallRange(recentN)}；如有玩家人设也会一并读取）。`;
    }
    return isEn
      ? `${intendedChat} · ${chatLen} messages. High-call warning: "Full backfill from floor 1" will analyze all ${chatLen} messages (${formatCallRange(chatLen)}, slower). Click "Cancel & Stop" or press Esc anytime to abort.`
      : `${intendedChat} · 共 ${chatLen} 条消息。高调用警示：当前选择「完整从第 1 楼回填」，将逐条分析全部 ${chatLen} 条旧消息（${formatCallRange(chatLen)}，耗时较长；如有玩家人设也会先读取）。绑定进行中可随时点「取消并停止」或按 Esc 立刻中止。`;
  };
  const horae = H.sceneTracker?.status().scene;
  if (!p.ok || !p.summary) {
    const errEl = modal(`${modalHeader(t('wizardTitle'))}<div class="canon-note err">这个文件未通过资料包检查。若是插件备份，请返回选择「导入备份」。</div><button class="menu_button" data-close>返回</button>`, {onDismiss:byUser=>{if(byUser)onReturn();}});
    errEl.id = 'ce-binding';
    return;
  }
  const S = p.summary;
  const keepPrevious=!!bindOpts?.usePrevious || currentMaterials()?.previous===S.hash;
  // Default: the pack's day-0 date (from its calendar label) and day 0 08:00 when covered.
  const origin0 = parseOriginLabel(S.originLabel);
  const covStart = parseCoverageStart(S.coverage);
  const packCoverage = parseCoverageRange(S.coverage);
  const defTick = covStart <= 480 ? 480 : covStart;
  const baseStartDefault = formatTick(defTick, origin0).replace(/ \(D-?\d+\)$/, '');
  const baseOriginDefault = origin0 ? `${origin0.y}-${String(origin0.m).padStart(2, '0')}-${String(origin0.d).padStart(2, '0')}` : '';
  const packEventsCount = typeof S.events === 'number' ? S.events : (typeof S.hardCount === 'number' ? S.hardCount : 0);
  const hasMessages = chatLen >= 1;
  const clockMessages = visible.map(m => ({ text: String(m.mes ?? ''), role: m.is_user ? 'user' : 'gm' }));
  let clockCardDate: string | undefined;
  if (hasMessages) {
    try { clockCardDate = H.cardDate?.(); } catch { clockCardDate = undefined; }
  }
  let selectedScope: TakeoverScope = 'latest';
  const computeBindClock = (scope: TakeoverScope, recentN: number) => {
    const detected = hasMessages
      ? detectBindClock({
        messages: clockMessages,
        cardDate: clockCardDate,
        horaeDate: horae?.date,
        horaeTime: horae?.time,
        scope,
        recentCount: recentN,
      })
      : null;
    const resolved = resolveBindClockDefaults({
      packOrigin: origin0,
      packEventsCount,
      packHardCount: S.hardCount,
      packCoverage,
      defaultStartLabel: baseStartDefault,
      defaultOriginLabel: baseOriginDefault,
      detected,
    });
    return { detected, resolved };
  };
  const renderBindClockHint = (
    resolved: ReturnType<typeof resolveBindClockDefaults>,
    detected: DetectedBindClock | null,
  ): string => {
    if (!resolved.autoDetected || !detected) return '';
    if (isEn) {
      return resolved.realignedOrigin
        ? `Auto-detected from current chat/status bar: ${resolved.startLabel} (Day 0 aligned to ${resolved.originLabel}; editable)`
        : `Auto-detected from current chat/status bar: ${resolved.startLabel} (editable)`;
    }
    return resolved.realignedOrigin
      ? `已从当前聊天/状态栏识别到时间：${resolved.startLabel}（已同步对齐第 0 天基准日，可按需手动修改）`
      : `已从当前聊天/状态栏识别到时间：${resolved.startLabel}（可按需手动修改）`;
  };
  const initialClock = computeBindClock(showTakeover ? selectedScope : 'full', defaultRecent);
  let lastClock = initialClock;
  const startDefault = initialClock.resolved.startLabel;
  const originDefault = initialClock.resolved.originLabel;
  const initialClockHint = renderBindClockHint(initialClock.resolved, initialClock.detected);
  const evOptions = E.previewEvents(text).map((e,i) => `<option value="${e.lo - 1}">${E.campaign()?.uiPreferences?.spoilers?esc(e.title):'事件 '+(i+1)} (${esc(formatTick(e.lo, origin0))})</option>`).join('');
  const wpBase = baseCardKey();
  const initialReg = wpBase ? getCardProfileRegistry(wpBase, getSettings().worldProfiles) : { version: 1 as const, profiles: [] };
  const initialActiveWpId = wpBase ? activeWorldProfileId() : DEFAULT_WORLD_PROFILE_ID;
  const initialWpLabel = wpBase ? formatProfileLabel(wpBase, initialActiveWpId, getSettings().worldProfiles) : null;
  const showInitialWp = !!wpBase && (initialReg.profiles.length > 0 || initialActiveWpId !== DEFAULT_WORLD_PROFILE_ID);
  let bindingInFlight = false;
  let userCancelled = false;
  let unsubBackfill: (() => void) | null = null;
  let elapsedTimer: ReturnType<typeof setInterval> | null = null;
  let lastObservedProgress: BackfillProgress | undefined;
  const stopBackfillTracking = () => {
    el?.querySelector('[data-binding-tasks]')?.remove();
    if (unsubBackfill) {
      try { unsubBackfill(); } catch { /* ignore */ }
      unsubBackfill = null;
    }
    if (elapsedTimer) {
      clearInterval(elapsedTimer);
      elapsedTimer = null;
    }
    lastObservedProgress = undefined;
  };
  let el: HTMLElement | null = null;
  const cancelInFlightBinding = () => {
    stopBackfillTracking();
    if (!bindingInFlight || userCancelled) return;
    userCancelled = true;
    bindingInFlight = false;
    const statusBox = el?.querySelector<HTMLElement>('.canon-wizard-status');
    const cancelMsg = isEn ? 'Binding cancelled. Any checkpointed progress has been kept.' : '已中止绑定，已完成自动存盘的进度已保留。';
    if (statusBox) statusBox.innerHTML = `<div class="canon-note warn">${esc(cancelMsg)}</div>`;
    try { E.cancel(); } catch { /* ignore */ }
    toast('info', cancelMsg);
    refreshUi();
  };
  const takeoverBoxHtml = showTakeover ? `<fieldset class="ce-takeover-box">
      <legend class="ce-takeover-legend">${isEn ? `Takeover · ${chatLen} story messages` : `接管范围 · ${chatLen} 条有效剧情消息（已排除系统消息）`}</legend>
      <div class="ce-takeover-opt is-selected" data-takeover-card="latest">
        <label class="ce-takeover-head">
          <input type="radio" name="ce-takeover-scope" value="latest" checked>
          <span class="ce-takeover-title">${single ? (isEn ? `Skip this ${singleLabel}` : `跳过这条${singleLabel}`) : isEn ? 'Start from latest floor only' : '仅从当前最新楼层起跑'}</span>
          <span class="ce-takeover-badge ce-takeover-rec">${isEn ? 'Recommended · 0 backfill calls' : '推荐 · 0 历史回填调用'}</span>
        </label>
        <div class="ce-takeover-desc">${isEn
          ? `Mark existing ${chatLen} floors as pre-takeover baseline (0 model calls) and start tracking, auditing, and evolving from the next turn; deleting, swiping, and branching continue working normally.`
          : `把现有 ${chatLen} 楼记为接管前历史基线（不消耗模型），从下一轮发言起正常记录、审核与演化；后续删楼、翻页与建分支均正常可用。`}</div>
      </div>
      ${single ? '' : `<div class="ce-takeover-opt" data-takeover-card="recent">
        <label class="ce-takeover-head">
          <input type="radio" name="ce-takeover-scope" value="recent">
          <span class="ce-takeover-title">${isEn ? 'Backfill recent messages only' : '仅回填最近一段对话'}</span>
        </label>
        <div class="ce-takeover-recent-ctrl" data-takeover-recent-ctrl>
          ${maxRecent >= 10 ? `<button type="button" class="menu_button ce-takeover-preset" data-takeover-preset="10" aria-pressed="false">${isEn ? 'Last 10' : '最近 10 楼'}</button>` : ''}
          ${maxRecent >= 20 ? `<button type="button" class="menu_button ce-takeover-preset" data-takeover-preset="20" aria-pressed="false">${isEn ? 'Last 20' : '最近 20 楼'}</button>` : ''}
          <span class="ce-takeover-num-wrap">
            <span>${isEn ? 'Custom' : '自定义'}</span>
            <input type="number" class="text_pole ce-takeover-recent-input" data-takeover-recent min="1" max="${maxRecent}" step="1" value="${defaultRecent}" disabled aria-label="${isEn ? 'Recent floors to backfill' : '回填最近楼层数'}">
            <span>${isEn ? 'floors' : '楼'}</span>
          </span>
          <span class="ce-takeover-badge ce-takeover-est" data-takeover-recent-est>${esc(formatCallRange(defaultRecent))}</span>
        </div>
        <div class="ce-takeover-desc" data-takeover-recent-desc>${isEn
          ? `Skip earlier floors and extract only the last <b data-takeover-recent-n>${defaultRecent}</b> floors for recent memory context.`
          : `跳过更早楼层，只提取最近 <b data-takeover-recent-n>${defaultRecent}</b> 楼建立近期记忆上下文。`}</div>
      </div>`}
      <div class="ce-takeover-opt" data-takeover-card="full">
        <label class="ce-takeover-head">
          <input type="radio" name="ce-takeover-scope" value="full">
          <span class="ce-takeover-title">${single ? (isEn ? `Read ${singleLabel} now` : `立即读取这条${singleLabel}`) : isEn ? 'Full backfill from floor 1' : '完整从第 1 楼回填'}</span>
          <span class="ce-takeover-badge ce-takeover-warn">${single ? formatCallRange(1) : isEn
            ? `High-call warning · ~${fullEst.min}–${fullEst.typical} model calls, slower`
            : `高调用警示 · 约 ${fullEst.min}–${fullEst.typical} 次模型调用，耗时较长`}</span>
        </label>
        <div class="ce-takeover-desc">${single ? esc(renderTakeoverNotice('full', 1)) : isEn
          ? 'Read the full history from floor 1; click "Cancel & Stop" or press Esc anytime while binding to abort immediately.'
          : '从第 1 楼逐条读取完整旧史；绑定进行中可随时点「取消并停止」或按 Esc 立刻中止。'}</div>
      </div>
    </fieldset>` : '';
  const initialNoticeClass = showTakeover ? 'canon-note canon-bind-notice is-safe' : 'canon-note warn canon-bind-notice';
  const initialNoticeText = showTakeover
    ? renderTakeoverNotice('latest', defaultRecent)
    : (isEn ? 'No story messages. Free setup, 0 model calls.' : '当前没有需要分析的剧情消息。免费建档，0 次模型调用。');
  const convBanner = bindOpts?.convergence && bindOpts.convergence.worlds.length > 1
    ? `<div class="canon-note">${esc(isEn
        ? `Multi-world pack (${bindOpts.convergence.worlds.length} worlds): ${bindOpts.convergence.worlds.map((w) => w.label).join(' × ')}. Worlds stay isolated before convergence.`
        : `多世界合包（共 ${bindOpts.convergence.worlds.length} 个世界）：${bindOpts.convergence.worlds.map((w) => w.label).join(' × ')}；汇流前各自独立，不串台。`)}</div>`
    : '';
  el = modal(`${modalHeader(t('wizardTitle'))}
    <div class="ce-start-checks" data-bind-review>
      <strong>${S.packId === 'ce_chat_only_v1'?'只用聊天建档':'使用资料包建档'} · 还未写入</strong>
      <div>${chatLen} 条有效消息 · ${firstCheck.players} 条来自玩家。预览不调用模型，不改原卡或聊天。</div>
      ${checkLabels.map(n=>`<div>${esc(n)}</div>`).join('')}
      ${firstCheck.greetingMenu ? '<div>还在捏人或选开场时，可以先返回聊天，完成后再来。</div>' : ''}
      ${!connectionSelected()?'<div>请先返回「本局」选择可用的分析连接，再确认绑定。</div>':''}
    </div>
    <div><b>${E.campaign()?.uiPreferences?.spoilers ? esc(S.title + ' v' + S.version) : blindPack(S.hash)}</b></div>
    ${keepPrevious?'<div class="canon-note" data-opening-kept>这次用旧资料开局。不会解析变动，也不会把变动标为已处理。</div>':S.packId!=='ce_chat_only_v1' && seenScope ? `<label class="checkbox_label ce-review-ack"><input type="checkbox" data-remember-material ${!seenLink || seenLink.hash===S.hash?'checked':''}>${seenLink && seenLink.hash!==S.hash?'替换本世界原先的推荐。':''}绑定成功后，记住这份资料供本卡同一世界下次开局核对。</label>`:''}
    <div>${t('validation')}: <b>${t('ok')}</b> · ${t('coverage')}: ${esc(S.coverage)} · ${t('hardCount')}: ${S.hardCount}</div>
    ${convBanner}
    <div class="canon-note canon-bind-profile"${showInitialWp && initialWpLabel ? '' : ' hidden'}>${showInitialWp && initialWpLabel ? `当前世界观档案：<b>${esc(initialWpLabel.name)}</b>` : ''}</div>
    ${E.campaign()?.uiPreferences?.spoilers && p.warnings.length ? `<details><summary>${t('warnings')} (${p.warnings.length})</summary><ul class="canon-list">${p.warnings.map((w) => `<li>${esc(w.path)} ${esc(w.message)}</li>`).join('')}</ul></details>` : ''}
    ${horae && (horae.date || horae.time) ? `<div class="canon-note">${t('horaeDetected')}: ${esc(horae.date || '')} ${esc(horae.time || '')} ${esc(horae.location || '')}</div>` : ''}
    ${existing && !showTakeover ? `<div class="canon-note">${t('existingChat')}</div>` : ''}
    ${takeoverBoxHtml}
    <div class="${initialNoticeClass}" data-bind-notice>${esc(initialNoticeText)}</div>
    <div class="canon-note warn canon-multiworld-hint"${firstCheck.worlds?'':' hidden'}>
      <span>看起来有多条路线。先在角色卡中选好世界，再核对档案。</span>
      <button type="button" class="menu_button" data-jump="profiles">选择或新建世界观档案</button>
      <label class="checkbox_label"><input type="checkbox" data-confirm-world>我已核对本局的世界和档案（可使用默认档案）</label>
    </div>
    <label>${t('startTime')} <input class="text_pole canon-start" value="${esc(startDefault)}" placeholder="${esc(t('startPlaceholder'))}"></label>
    <div class="canon-note canon-bind-clock-hint"${initialClockHint ? '' : ' hidden'}>${esc(initialClockHint)}</div>
    <label>${t('startBefore')} <select class="canon-start-ev"><option value="">—</option>${evOptions}</select></label>
    <label>${t('originDate')} <input class="text_pole canon-origin" placeholder="YYYY-MM-DD" value="${esc(originDefault)}"></label>
    ${S.originLabel ? `<div class="canon-note">${t('packOrigin')}: ${esc(S.originLabel)}</div>` : ''}
    <div class="canon-row"><button type="button" class="menu_button canon-confirm">${t('confirmBind')}</button><button type="button" class="menu_button canon-bind-close" data-close>${t('close')}</button></div>
    <div class="canon-wizard-status"></div>`, {
    onDismiss: byUser=>{ const running=bindingInFlight; cancelInFlightBinding(); if(byUser&&!running)onReturn(); },
  });
  el.id='ce-binding';
  const takeoverBox = el.querySelector<HTMLElement>('.ce-takeover-box');
  const noticeEl = el.querySelector<HTMLElement>('[data-bind-notice]');
  const recentCtrl = el.querySelector<HTMLElement>('[data-takeover-recent-ctrl]');
  const recentInput = el.querySelector<HTMLInputElement>('[data-takeover-recent]');
  const recentEstEl = el.querySelector<HTMLElement>('[data-takeover-recent-est]');
  const recentNumEl = el.querySelector<HTMLElement>('[data-takeover-recent-n]');
  const startInput = el.querySelector<HTMLInputElement>('.canon-start');
  const originInput = el.querySelector<HTMLInputElement>('.canon-origin');
  const clockHintEl = el.querySelector<HTMLElement>('.canon-bind-clock-hint');
  let userEditedStart = false;
  let userEditedOrigin = false;
  startInput?.addEventListener('input', () => { userEditedStart = true; });
  originInput?.addEventListener('input', () => { userEditedOrigin = true; });
  const syncBindClock = () => {
    if (!hasMessages || bindingInFlight) return;
    const scopeNow: TakeoverScope = showTakeover ? selectedScope : 'full';
    const recentN = clampRecent(recentInput?.value);
    const { detected, resolved } = computeBindClock(scopeNow, recentN);
    lastClock = { detected, resolved };
    if (!userEditedStart && startInput) startInput.value = resolved.startLabel;
    if (!userEditedOrigin && originInput) originInput.value = resolved.originLabel;
    if (clockHintEl) {
      if (resolved.autoDetected) {
        clockHintEl.textContent = renderBindClockHint(resolved, detected);
        clockHintEl.hidden = false;
      } else {
        clockHintEl.textContent = '';
        clockHintEl.hidden = true;
      }
    }
  };
  const setDisabledAttr = (ctrl: { disabled: boolean; setAttribute(k: string, v: string): void; removeAttribute(k: string): void }, flag: boolean) => {
    ctrl.disabled = flag;
    if (flag) ctrl.setAttribute('disabled', '');
    else ctrl.removeAttribute('disabled');
  };
  const syncTakeoverUi = () => {
    if (!showTakeover || !takeoverBox) return;
    const recentN = clampRecent(recentInput?.value);
    const isRecent = selectedScope === 'recent';
    for (const card of takeoverBox.querySelectorAll<HTMLElement>('[data-takeover-card]')) {
      card.classList.toggle('is-selected', card.dataset.takeoverCard === selectedScope);
    }
    for (const radio of takeoverBox.querySelectorAll<HTMLInputElement>('input[name="ce-takeover-scope"]')) {
      radio.checked = radio.value === selectedScope;
      setDisabledAttr(radio, bindingInFlight);
    }
    recentCtrl?.classList.toggle('is-active', isRecent);
    if (recentInput) setDisabledAttr(recentInput, !isRecent || bindingInFlight);
    for (const btn of takeoverBox.querySelectorAll<HTMLButtonElement>('[data-takeover-preset]')) {
      const pVal = clampRecent(btn.dataset.takeoverPreset);
      const isPresetActive = isRecent && pVal === recentN;
      btn.classList.toggle('is-active', isPresetActive);
      btn.setAttribute('aria-pressed', isPresetActive ? 'true' : 'false');
      setDisabledAttr(btn, bindingInFlight);
    }
    if (recentEstEl) recentEstEl.textContent = formatCallRange(recentN);
    if (recentNumEl) recentNumEl.textContent = String(recentN);
    if (noticeEl) {
      noticeEl.className = selectedScope === 'latest'
        ? 'canon-note canon-bind-notice is-safe'
        : selectedScope === 'recent'
          ? 'canon-note warn canon-bind-notice'
          : 'canon-note err canon-bind-notice';
      noticeEl.textContent = renderTakeoverNotice(selectedScope, recentN);
    }
  };
  if (showTakeover && takeoverBox) {
    for (const radio of takeoverBox.querySelectorAll<HTMLInputElement>('input[name="ce-takeover-scope"]')) {
      radio.addEventListener('change', (ev) => {
        if (bindingInFlight) return;
        const val = (ev.target as HTMLInputElement).value as TakeoverScope;
        if (val === 'latest' || val === 'recent' || val === 'full') {
          selectedScope = val;
          syncTakeoverUi();
          syncBindClock();
        }
      });
    }
    takeoverBox.addEventListener('click', (ev) => {
      if (bindingInFlight) return;
      const target = ev.target as HTMLElement | null;
      const presetBtn = target?.closest?.('[data-takeover-preset]') as HTMLButtonElement | null;
      if (presetBtn) {
        ev.preventDefault?.();
        const clamped = clampRecent(presetBtn.dataset.takeoverPreset);
        selectedScope = 'recent';
        if (recentInput) recentInput.value = String(clamped);
        syncTakeoverUi();
        syncBindClock();
        return;
      }
      const card = target?.closest?.('[data-takeover-card]') as HTMLElement | null;
      const cardScope = card?.dataset?.takeoverCard as TakeoverScope | undefined;
      if (cardScope === 'latest' || cardScope === 'recent' || cardScope === 'full') {
        if (selectedScope !== cardScope) {
          selectedScope = cardScope;
          syncTakeoverUi();
          syncBindClock();
        }
      }
    });
    recentInput?.addEventListener('input', () => {
      if (bindingInFlight) return;
      selectedScope = 'recent';
      syncTakeoverUi();
      syncBindClock();
    });
    recentInput?.addEventListener('change', () => {
      if (bindingInFlight) return;
      const clamped = clampRecent(recentInput.value);
      recentInput.value = String(clamped);
      selectedScope = 'recent';
      syncTakeoverUi();
      syncBindClock();
    });
    syncTakeoverUi();
  }
  const bindProfileEl = el.querySelector<HTMLElement>('.canon-bind-profile');
  const syncBindProfile = () => {
    if (!bindProfileEl || !el.isConnected) return;
    const baseNow = baseCardKey();
    if (!baseNow) { bindProfileEl.hidden = true; return; }
    const regNow = getCardProfileRegistry(baseNow, getSettings().worldProfiles);
    const activeNow = activeWorldProfileId();
    checkedProfile = activeNow;
    cachedMounted = null;
    const ack=el.querySelector<HTMLInputElement>('[data-confirm-world]');
    if (ack) ack.checked=false;
    const labelNow = formatProfileLabel(baseNow, activeNow, getSettings().worldProfiles);
    if (regNow.profiles.length > 0 || activeNow !== DEFAULT_WORLD_PROFILE_ID) {
      bindProfileEl.innerHTML = `当前世界观档案：<b>${esc(labelNow.name)}</b>`;
      bindProfileEl.hidden = false;
    } else {
      bindProfileEl.innerHTML = '';
      bindProfileEl.hidden = true;
    }
  };
  const mwHintEl = el.querySelector<HTMLElement>('.canon-multiworld-hint');
  let cachedMounted: Awaited<ReturnType<typeof loadMountedLoreEntries>> | null = null;
  let needsProfileCheck=firstCheck.worlds;
  const mountedProbe = (async () => {
    try {
      const loaded = await loadMountedLoreEntries();
      if (!el.isConnected || !sameChat() || activeWorldProfileId()!==initialActiveWpId) return;
      cachedMounted = loaded;
      const baseNow = baseCardKey();
      const regNow = baseNow ? getCardProfileRegistry(baseNow, getSettings().worldProfiles) : { version: 1 as const, profiles: [] };
      const hint = detectMultiWorldCardHint({
        profileCount: regNow.profiles.length + 1,
        entries: loaded.items.map((item) => ({ title: item.title, enabled: !item.sourceDisabled })),
      });
      if (hint.likelyMultiWorld && mwHintEl) {
        needsProfileCheck=true;
        mwHintEl.hidden = false;
      }
    } catch {
      /* 0-cost hint check must never block binding */
    }
  })();
  el.addEventListener('click', (ev) => {
    const jb = (ev.target as HTMLElement).closest('[data-jump]') as HTMLElement | null;
    if (!bindingInFlight && jb && jb.dataset.jump === 'profiles') {
      void openWorldProfilesDialog({ onChanged: syncBindProfile }).catch((err) => reportError('world-profiles', err));
    }
  });
  el.querySelector('.canon-start-ev')!.addEventListener('change', (ev) => {
    const v = (ev.target as HTMLSelectElement).value;
    if (!v) return;
    userEditedStart = true;
    const om = (el.querySelector('.canon-origin') as HTMLInputElement).value.trim().match(/^(\d{1,6})-(\d{1,2})-(\d{1,2})$/);
    const og = om ? { y: Number(om[1]), m: Number(om[2]), d: Number(om[3]) } : null;
    (el.querySelector('.canon-start') as HTMLInputElement).value = formatTick(Number(v), og).replace(/ \(D-?\d+\)$/, '');
  });
  el.querySelector('.canon-confirm')!.addEventListener('click', async () => {
    if (bindingInFlight) return;
    if(!el.isConnected||!sameChat()){
      el.remove();toast('warning','当前聊天或绑定已变化，请重新打开启用向导。');return;
    }
    const errorBox=el.querySelector<HTMLElement>('.canon-wizard-status')!;
    const guardOpening = () => {
      if (bindOpts?.reuseScope && (bindOpts.reuseScope!==openingSpace() || currentMaterials()?.[keepPrevious?'previous':'selected']!==S.hash))
        return '已切换世界或资料，请重新选择对应的资料包。';
      if (!hostIsWriter() || H.writeConflict?.() || E.hasPendingUnbindVerification?.() || E.isBusy() || offlineNow())
        return '当前无法写入。请先检查联网、写入权限和正在处理的任务。';
      if (activeWorldProfileId()!==checkedProfile || initialOptions!==openingOptions()
          || openedWith!==bindSnapshot() || storyMessages().length!==chatLen)
        return '消息、开场设置或世界观档案已变，请重新打开预览。';
      if (checkedConnection!==getSettings().taskProfileId || !connectionSelected())
        return '请返回「本局」核对分析连接，再重新预览。';
      return '';
    };
    const reason=guardOpening();
    if (reason) {errorBox.textContent=reason;return;}
    const o = (el.querySelector('.canon-origin') as HTMLInputElement).value.trim().match(/^(\d{1,6})-(\d{1,2})-(\d{1,2})$/);
    const startRaw = (el.querySelector('.canon-start') as HTMLInputElement).value;
    const autoAlignedSandbox = S.hardCount === 0 && lastClock.resolved.realignedOrigin && !userEditedOrigin;
    if (!autoAlignedSandbox && S.events > 0 && origin0 && o && (Number(o[1]) !== origin0.y || Number(o[2]) !== origin0.m || Number(o[3]) !== origin0.d) && !await confirmDialog(t('originMismatch'), '确认基准日期')) return;
    const startTick = parseTickLabel(startRaw) ?? parseDateLabel(startRaw, o ? { y: Number(o[1]), m: Number(o[2]), d: Number(o[3]) } : null);
    const status = el.querySelector('.canon-wizard-status') as HTMLElement;
    if (startTick === null) { status.innerHTML = `<div class="canon-note err">${t('startTime')}?</div>`; return; }
    const confirmBtn = el.querySelector<HTMLButtonElement>('.canon-confirm');
    const closeBtn = el.querySelector<HTMLButtonElement>('[data-close]');
    const stopLabel = getLang() === 'en' ? 'Cancel & Stop' : '取消并停止';
    const clampedRecent = showTakeover && selectedScope === 'recent' ? clampRecent(recentInput?.value) : undefined;
    const remember=!!el.querySelector<HTMLInputElement>('[data-remember-material]')?.checked;
    const lockFields = (lock:boolean) => {
      for(const input of el.querySelectorAll<HTMLInputElement>('.canon-start,.canon-start-ev,.canon-origin,[data-confirm-world],[data-remember-material],[data-jump="profiles"]'))
        input.disabled=lock;
    };
    try {
      bindingInFlight = true;
      userCancelled = false;
      syncTakeoverUi();
      lockFields(true);
      if (confirmBtn) confirmBtn.disabled = true;
      if (closeBtn) closeBtn.textContent = stopLabel;
      const isZeroBackfill = !showTakeover || selectedScope === 'latest';
      const backfillStartedAt = Date.now();
      let firstObservedCurrent: number | null = null;
      let completedSamples = 0;
      const paintProgress = (bp: BackfillProgress | undefined) => {
        if (!bindingInFlight || userCancelled || !el?.isConnected) return;
        if (isZeroBackfill && !bp) {
          status.innerHTML = `<div class="canon-note">${esc(isEn ? 'Recording baseline (0 backfill calls)…' : '正在核对档案和消息，确认后建档（不补读历史）…')}</div>`;
          return;
        }
        if (bp) {
          if(E.backfillTask&&!el.querySelector('[data-binding-tasks]')){
            const tasks=document.createElement('button');
            tasks.type='button';tasks.dataset.bindingTasks='';
            tasks.textContent=isEn?'Tasks · pause or resume':'任务 · 暂停或继续补读';
            tasks.onclick=()=>openTasks(H,E);
            status.before(tasks);
          }
          if (firstObservedCurrent === null) firstObservedCurrent = Math.max(0, bp.current - 1);
          completedSamples = Math.max(completedSamples, Math.max(bp.current, bp.current - firstObservedCurrent));
          lastObservedProgress = bp;
        }
        status.innerHTML = renderBindBackfillProgressHtml(bp, {
          lang: isEn ? 'en' : 'zh',
          elapsedMs: Math.max(0, Date.now() - backfillStartedAt),
          completedSamples,
        });
      };
      stopBackfillTracking();
      unsubBackfill = subscribeBackfillProgress((bp) => {
        if (bp) paintProgress(bp);
      });
      paintProgress(currentBackfillProgress());
      if (!isZeroBackfill) {
        elapsedTimer = setInterval(() => {
          if (!bindingInFlight || userCancelled || !el?.isConnected) {
            stopBackfillTracking();
            return;
          }
          paintProgress(lastObservedProgress);
        }, 1000);
      }
      await mountedProbe;
      if (userCancelled || !el.isConnected) return;
      if (!sameChat()) {el.remove();toast('warning','当前聊天已变化，请重新打开预览。');return;}
      const guardReason=guardOpening();
      if (guardReason) throw Error(guardReason);
      if (needsProfileCheck && !el.querySelector<HTMLInputElement>('[data-confirm-world]')?.checked) {
        el.querySelector<HTMLInputElement>('[data-confirm-world]')?.focus();
        throw Error('请先确认当前世界和档案，再启用本局。');
      }
      const resolvedProfileId = activeWorldProfileId();
      let worldBaseline: WorldbookBaseline | undefined;
      // A linked pack is compared against its own reference. The active world may also
      // have a newer, unrelated workbench snapshot which must not replace that reference.
      if(keepPrevious || bindOpts?.reuseScope){
        const ref=await linkedBooks(materialTarget(sameChat),resolvedProfileId,S.hash);
        if(!ref || ref.revision!==seenLink?.revision)throw Error('资料归属已变，请返回核对。');
        worldBaseline=ref.baseline;
      } else if(!seenLink || seenLink.hash===S.hash){
        try {
          const owner=account(),effKey=cardKey(resolvedProfileId);
          if(owner && effKey){
            const state=await readCardPeriodState(owner,effKey);
            worldBaseline=baselineForProfile(state?.worldBaseline,resolvedProfileId);
          }
        } catch { /* no verified workbench reference */ }
      }
      if(!keepPrevious && !userCancelled && el.isConnected){
        const now=await loadMountedLoreEntries().catch(()=>null);
        if(cachedMounted && booksDigest(cachedMounted)!==booksDigest(now??undefined))
          throw Error('预览后世界书有变化，请返回重新核对。');
        cachedMounted=now;
        if(!worldBaseline && now && (now.books.length || now.items.length)){
          worldBaseline=mountedBaseline(now,resolvedProfileId);
        }
      }
      if (userCancelled) {
        bindingInFlight = false;
        return;
      }
      if(!el.isConnected||!sameChat()){
        bindingInFlight = false;
        if (el.isConnected) el.remove();
        toast('warning','当前聊天或绑定已变化，请重新打开启用向导。');return;
      }
      if(bindOpts?.reuseScope){
        const view=await inspectLinks(materialTarget(sameChat),true);
        if(view[keepPrevious?'previous':'selected']!==S.hash || view.links.find(x=>x.key===openingSpace())?.revision!==seenLink?.revision)throw Error('资料归属或世界书已变，请返回后重新核对。');
      }
      if(userCancelled || !el.isConnected || !sameChat())return;
      const finalReason=guardOpening();
      if(finalReason || resolvedProfileId!==activeWorldProfileId())throw Error(finalReason || '世界观档案已变化，请重新预览。');
      if (needsProfileCheck && !el.querySelector<HTMLInputElement>('[data-confirm-world]')?.checked)
        throw Error('请重新核对当前世界和档案。');
      const takeoverOpts: { takeoverScope?: TakeoverScope; takeoverRecentCount?: number } = showTakeover
        ? (selectedScope === 'recent'
          ? { takeoverScope: 'recent', takeoverRecentCount: clampedRecent }
          : { takeoverScope: selectedScope })
        : {};
      const res = await E.bind(text, {
        startTick,
        originDate: o ? { y: Number(o[1]), m: Number(o[2]), d: Number(o[3]) } : null,
        mode: existing ? 'existing' : 'new',
        ...(resolvedProfileId !== DEFAULT_WORLD_PROFILE_ID ? { worldProfileId: resolvedProfileId } : {}),
        ...(worldBaseline ? { worldBaseline } : {}),
        ...(bindOpts?.convergence ? { convergence: bindOpts.convergence } : {}),
        ...takeoverOpts,
      });
      if (userCancelled || !el.isConnected || H.chatId()!==intendedChat || guideKey(H)!==intendedCard) {
        bindingInFlight = false;
        return;
      }
      // The file already owns its lock before binding. Keep it across rebinds.
      await E.reconcile('binding', { allowModel: !isZeroBackfill });
      stopBackfillTracking();
      bindingInFlight = false;
      if (userCancelled || !el.isConnected || H.chatId()!==intendedChat || guideKey(H)!==intendedCard) return;
      scheduleAutoHideSync(H, E, () => getSettings().autoHideKeepFloors, { immediate: true });
      const insp = E.inspector(false);
      const camp = E.campaign()!;
      let materialMessage='';
      if(remember && S.packId!=='ce_chat_only_v1' && camp.packHash===S.hash){
        const same=()=>el.isConnected && E.campaign()===camp && H.chatId()===intendedChat
          && account()===ownerAtOpen && activeWorldProfileId()===resolvedProfileId && sameScope(seenScope);
        try{
          const saved=await rememberBinding(materialTarget(same),S.hash,cachedMounted,seenLink?.revision);
          if(saved)materialMessage='已记住本卡本世界的资料，下次开局会重新核对。';
        }catch{/* The campaign itself was saved, do not ask for another bind. */}
        if(!materialMessage)materialMessage='本局已启用。推荐资料未确认，可在「世界资料」重新核对归属。';
        materials=undefined;
        if(!el.isConnected || E.campaign()!==camp)return;
      }
      // This hint belongs to this binding and this page only. It cannot follow a branch switch.
      const session=camp.sessionId,branch=camp.branchId,pack=camp.packHash,epoch=E.getNavigationEpoch?.();
      const current=()=>E.campaign()===camp && camp.enabled && H.chatId()===intendedChat &&
        ownerAtOpen===account() && session===camp.sessionId && branch===camp.branchId && pack===camp.packHash &&
        resolvedProfileId===activeWorldProfileId() && epoch===E.getNavigationEpoch?.();
      let tip='';
      try{tip=checkAfterBind(H,E,getSettings(),cachedMounted);}catch{/* the binding itself succeeded */}
      bindTip=tip&&current()?{text:tip,current}:undefined;
      const takeoverSummaryLine = showTakeover
        ? (selectedScope === 'latest'
          ? `<div>${isEn ? `Takeover scope: Latest floor only (${chatLen} baseline floors skipped, 0 backfill calls)` : `接管范围：仅从当前最新楼层起跑（已跳过前 ${chatLen} 楼历史基线，0 回填调用）`}</div>`
          : selectedScope === 'recent'
            ? `<div>${isEn ? `Takeover scope: Last ${clampedRecent} floors` : `接管范围：仅回填最近 ${clampedRecent} 楼`}</div>`
            : `<div>${isEn ? 'Takeover scope: Full backfill from floor 1' : '接管范围：完整从第 1 楼回填'}</div>`)
        : '';
      el.querySelector('.canon-modal')!.innerHTML = `${modalHeader(t('bindingSummary'))}
        <div>${t('startTime')}: ${esc(camp.binding.startLabel)} · ${isBlind() ? blindPack(camp.packHash) : esc(E.packInfo()?.packId + '@' + camp.packVersion)}</div>
        ${takeoverSummaryLine}
        ${materialMessage?`<div class="canon-note" data-material-saved>${esc(materialMessage)}</div>`:''}
        <div>${t('examined')}: ${camp.manifest.length} / ${res.examined}</div>
        <div>${t('deviations')}: ${isBlind() ? '已隐藏详情' : insp?.deviations.length ? insp.deviations.map((d) => esc(`${d.title}: ${d.disposition}`)).join('; ') : '—'}</div>
        <div>${t('unresolved')}: ${isBlind() ? res.unresolved.length + ' 项' : [...res.unresolved, camp.recoveryState.status !== 'ok' ? camp.recoveryState.reason : ''].filter(Boolean).map(esc).join('; ') || '—'}</div>
        ${bindTip?`<div class="ce-first-tip" data-first-tip><span>${esc(tip)}</span><button type="button" data-opening-checkup>查看</button><button type="button" data-ignore-checkup>忽略</button></div>`:''}
        <div class="canon-row">${E.playerIdentityView()?.candidates.some(p=>p.matched)?'<button class="menu_button canon-identify">核对与玩家同名的人物</button>':''}<button class="menu_button" data-close>${t('keep')}</button><button class="menu_button canon-follow">保留并继续教程</button><button class="menu_button canon-undo">${t('undoBind')}</button></div>`;
      el.querySelector('[data-opening-checkup]')?.addEventListener('click',()=>{if(current()){el.remove();openCheckupPanel();}});
      el.querySelector('[data-ignore-checkup]')?.addEventListener('click',()=>{
        if(current())bindTip=undefined;
        el.querySelector('[data-first-tip]')?.remove();
      });
      el.querySelector('.canon-identify')?.addEventListener('click',()=>{if(E.campaign()===camp)mayReadOriginal()&&openPlayerIdentity(E);});
      el.querySelector('.canon-follow')!.addEventListener('click',()=>{el.remove();guide?.open(4);});
      el.querySelector('.canon-undo')!.addEventListener('click', async () => {
        try {
          const ok = await runUnifiedUnbindFlow(safetyDeps(), { skipConfirm: true });
          if (ok) el.remove();
        } catch (err) {
          reportError('unbind', err);
        }
      });
    } catch (e) {
      stopBackfillTracking();
      bindingInFlight = false;
      if (userCancelled || !el.isConnected) return;
      syncTakeoverUi();
      lockFields(false);
      if (confirmBtn && !H.getCampaign()) confirmBtn.disabled = false;
      if (closeBtn) closeBtn.textContent = t('close');
      status.innerHTML = `<div class="canon-note err">${isBlind() ? '请核对本局进度和连接。盲玩已隐藏原始报错。' : esc((e as Error).message)}</div>`;
    } finally {
      stopBackfillTracking();
      bindingInFlight = false;
      refreshUi();
    }
  });
}

function parseCoverageStart(cov: string): number {
  const m = cov.split('–')[0].trim();
  return parseTickLabel(m) ?? 0;
}

function parseCoverageRange(cov: string): { start: number; end: number } | null {
  const parts = String(cov || '').split('–');
  if (parts.length !== 2) return null;
  const start = parseTickLabel(parts[0].trim());
  const end = parseTickLabel(parts[1].trim());
  if (start === null || end === null || !Number.isFinite(start) || !Number.isFinite(end) || start > end) return null;
  return { start, end };
}

type PackUpdateMeta = { profileId?: string; baseline?: WorldbookBaseline; verifyBooks?:()=>Promise<void> };

function toEnginePackUpdateOpts(meta?: PackUpdateMeta): { worldProfileId?: string; worldBaseline?: WorldbookBaseline } | undefined {
  if (!meta) return undefined;
  const out: { worldProfileId?: string; worldBaseline?: WorldbookBaseline } = {};
  if (meta.profileId !== undefined) out.worldProfileId = meta.profileId === DEFAULT_WORLD_PROFILE_ID ? undefined : meta.profileId;
  if (meta.baseline !== undefined) out.worldBaseline = meta.baseline;
  return Object.keys(out).length ? out : undefined;
}

/** 更新历史包 with the chat's own pack (same hash) while it is missing or damaged reconnects it with 0 model calls;
 *  anything else opens the read-only update preview (or blocks safely during transient network/auth errors). */
async function updateOrRelink(text: string, meta?: PackUpdateMeta, callerIntent?: PinnedUiActionIntent) {
  const pinnedIntent = callerIntent ?? captureUiActionIntent('update');
  const intentCheck = validateUiActionIntent(pinnedIntent, { requireWriter: true });
  if (!intentCheck.ok) {
    toast('warning', intentCheck.reasonZh || '目标聊天或写入锁已变化，已阻止资料包更新。');
    return;
  }
  const block = maintenance(E, hostIsWriter(), !!H.writeConflict?.()).reason('update');
  if (block) { toast('warning', block); return; }
  const c = E.campaign();
  if (c && ((meta?.profileId!==undefined && meta.profileId!==(c.worldProfileId??'default'))
    || (meta?.baseline && !baselineForProfile(meta.baseline,c.worldProfileId)))) {
    toast('warning','该资料属于其他世界观档案，请切换到对应档案后重新同步。');
    return;
  }
  const p = E.previewPack(text);
  if (c && p.ok && p.summary?.hash === c.packHash) {
    const syncMeta = async () => {
      if (!meta?.baseline) return false;
      if (E.campaign()!==c || (c.worldProfileId??'default')!==pinnedIntent.profileId || H.chatId()!==pinnedIntent.chatId)
        throw Error('聊天或世界观已切换，请重新体检。');
      await E.setWorldBaseline(meta.baseline);
      return true;
    };
    if (E.packMissing() || E.packContentAnomaly?.() || E.packTransientError?.()) {
      await E.relinkPack(text);
      const updated = await syncMeta();
      toast('info', t('packRelinked'));
      if (updated) refreshUi();
    } else {
      const updated = await syncMeta();
      toast('info', updated ? '资料包内容无变动，已更新本局世界书基线与档案关联。' : t('packSame'));
      if (updated) refreshUi();
    }
    return;
  }
  if (E.packTransientError?.()) {
    toast('warning', '当前资料包处于网络或登录临时故障状态，原索引已保留，请先恢复连接并点「重新检查资料包」，无需替换其他资料包。');
    return;
  }
  if (E.packMissing()) { toast('error', t('packMissingOther')); return; }
  openUpdateWizard(text, meta, pinnedIntent);
}

function openUpdateWizard(text: string, meta?: PackUpdateMeta, callerIntent?: PinnedUiActionIntent) {
  const modalIntent = callerIntent ?? captureUiActionIntent('update');
  const intendedChat = modalIntent.chatId;
  const initialCamp = modalIntent.campaignRef;
  const preview = E.previewPackUpdateReadOnly(text);
  const d = preview.diff;
  if (!d.ok) {
    const errModal = modal(`<div class="canon-note err">${isBlind() ? '更新文件未通过校验，请核对资料包和版本。' : d.errors.map((e) => esc(e.message)).join('<br>')}</div><button class="menu_button" data-close>${t('close')}</button>`);
    errModal.id = 'ce-update-pack';
    return;
  }
  const listChanges=(rows:readonly string[])=>isBlind()?rows.length+' 项（已隐藏名称）':rows.join(', ')||'—';
  const entityLine = d.entityDelta
    ? `<div>实体：${d.entityDelta.before} → ${d.entityDelta.after}（+${d.entityDelta.added} / -${d.entityDelta.removed}）</div>`
    : '';
  const relationLine = d.relationDelta
    ? `<div>关系：${d.relationDelta.before} → ${d.relationDelta.after}</div>`
    : '';
  const report = preview.continuity;
  const calls = estimateLegacyBackfillCalls(preview.pendingStoryFloors);
  const needReview = !!report && (report.supplement || !!report.ambiguous || report.differentDate || !!report.conflicts || report.replayConflict);
  const continuity = report ? `<div class="ce-start-checks" data-update-continuity>
    <strong>${report.supplement?'在本局补充原作资料':'本局进度核对'} · 尚未写入</strong>
    <div>保留原聊天、当前分支和开局时间。不会自动合并两份资料包，请核对所选文件。</div>
    <div>已有关系记录 ${report.relationships} 条 · 手动记录 ${report.manual} 条（不含初始人设）</div>
    <div>本局人物 · 可对应显示 ${report.linked} 人 · 待核对 ${report.pending} 人 · 同名待区分 ${report.ambiguous} 人 · 暂无对应 ${report.noMatch} 人</div>
    <div>原记录保留。只有满足唯一匹配条件的人物会关联显示，无法对应的继续按本局记录。${isBlind()?'盲玩只显示数量。':esc(report.examples.join('，'))}</div>
    <div>旧剧情缺失或名称变化 ${report.conflicts} 项 · ${report.replayConflict?'重放时遇到冲突，请核对。':'新加入的事件不会被补记为已发生。'}</div>
    ${report.unconfirmedPast?`<div>按原作时间已有 ${report.unconfirmedPast} 项已过时间，只作参考，未写进开局经历。继续玩时也不会自动补算。</div>`:''}
    ${report.differentDate?'<div>两边的起始日期不一致。沿用本局日历，请核实第 0 天是否对应。</div>':''}
    ${report.afterCoverage?'<div>本局时间已超出资料的时间范围，请核对是否选对版本。</div>':''}
    ${preview.pendingStoryFloors?`<div>第 ${report.firstIssue} 楼起需复核。若另行补读，粗估 ${calls.min} 至 ${calls.typical} 次请求，实际可能更多。现在不补读。</div>`:'<div>本次无需补读，模型费用为 0。</div>'}
    ${report.blocked?`<div class="canon-note err" role="alert">${esc(report.blocked)}</div>`:''}
  </div>`:'';
  const impactLine = `<div>楼层影响（只读预检 · 0 自动模型调用）：可直接复用 <b>${preview.reusableStoryFloors}</b> 楼 · 需后续核对差异 <b>${preview.pendingStoryFloors}</b> 楼</div>`;
  const el = modal(`<div class="canon-modal-head"><h3>${report?.supplement?'补充原作资料':t('updatePack')}</h3><button type="button" class="canon-modal-x" data-modal-x aria-label="关闭">✕</button></div>
      ${continuity}
      <div class="canon-note">先备份，再确认应用。更新不调用模型，保留上一次回退快照。备份可能含未公开剧情，请自己保管。</div>
      ${impactLine}
      <details class="ce-update-diff"><summary>资料包差异 · 新增 ${d.added.length} / 变更 ${d.changed.length} / 移除 ${d.deleted.length} 条事件</summary>
        ${entityLine}${relationLine}
        <div>变更 ${esc(listChanges(d.changed))}</div><div>移除 ${esc(listChanges(d.deleted))}</div><div>新增 ${esc(listChanges(d.added))}</div>
        <div>${getLang() === 'en' ? 'HARD contract changes:' : '必达主线节点（HARD）变更：'} ${esc(listChanges(d.hardChanged))}</div>
      </details>
      ${needReview&&!report?.blocked?'<label class="checkbox_label ce-review-ack"><input type="checkbox" data-upd-review>我已核对作品、人物和时间，确认沿用这局的进度。</label>':''}
    <div data-upd-exp-status style="margin-top:8px;"></div>
    <label class="checkbox_label" data-upd-dl-ack-wrap hidden style="display:flex;gap:6px;margin-top:6px;">
      <input type="checkbox" data-upd-dl-ack>
      <span>我已确认升级前备份文件下载完成并妥善保存（解锁下方应用按钮）</span>
    </label>
    <div data-upd-apply-status style="margin-top:8px;"></div>
    <div class="canon-row" style="margin-top:10px;">
      <button type="button" class="menu_button canon-exp"${report?.blocked?' disabled':''}>${t('exportBackup')}</button>
      <button type="button" class="menu_button canon-apply" disabled>${t('applyUpdate')}</button>
      <button type="button" class="menu_button" data-close>${t('close')}</button>
    </div>`, { onDismiss: byUser => { if (byUser && modalIntent.onReturn && validateUiActionIntent(modalIntent).ok) queueMicrotask(modalIntent.onReturn); } });
  el.id = 'ce-update-pack';

  const applyBtn = el.querySelector<HTMLButtonElement>('.canon-apply')!;
  const expStatusEl = el.querySelector<HTMLElement>('[data-upd-exp-status]')!;
  const ackWrap = el.querySelector<HTMLElement>('[data-upd-dl-ack-wrap]')!;
  const ackCb = el.querySelector<HTMLInputElement>('[data-upd-dl-ack]')!;
  const applyStatusEl = el.querySelector<HTMLElement>('[data-upd-apply-status]')!;

  const valid = () => el.isConnected && validateUiActionIntent(modalIntent, { requireWriter: true }).ok
    && !maintenance(E, hostIsWriter(), !!H.writeConflict?.()).reason('update');
  const reviewAck = el.querySelector<HTMLInputElement>('[data-upd-review]');
  const exportBtn = el.querySelector<HTMLButtonElement>('.canon-exp')!;
  let waitingForAck = false;
  const reviewed=()=> !report?.blocked && (!needReview || !!reviewAck?.checked);
  const updateGate=()=>{applyBtn.disabled = !verified || !reviewed();};
  reviewAck?.addEventListener('change',updateGate);
  let verified = false;
  ackCb.addEventListener('change', () => {
    const chk = validateUiActionIntent(modalIntent, { requireWriter: true });
    if (!waitingForAck || !valid() || !chk.ok || H.chatId() !== intendedChat || E.campaign() !== initialCamp) {
      ackCb.checked = false;
      applyBtn.disabled = true;
      expStatusEl.innerHTML = `<div class="canon-note err">${esc(chk.reasonZh || '当前聊天或存档已切换，请重新打开更新预览。')}</div>`;
      return;
    }
    verified = ackCb.checked;
    updateGate();
  });

  exportBtn.addEventListener('click', async () => {
    if (exportBtn.disabled) return;
    waitingForAck = verified = ackCb.checked = false;
    ackWrap.hidden = applyBtn.disabled = true;
    const chk = validateUiActionIntent(modalIntent, { requireWriter: true });
    if (!valid() || !chk.ok || H.chatId() !== intendedChat || E.campaign() !== initialCamp) {
      expStatusEl.innerHTML = `<div class="canon-note err">${esc(chk.reasonZh || '当前聊天或存档已变化，已中止备份导出。')}</div>`;
      return;
    }
    exportBtn.disabled = true;
    try {
      const bundle = E.exportBackupBundle();
      const res = await exportLocalFileHonest(`canon-backup-before-update-${Date.now()}.json`, bundle.json, { requireReadback: true, stillCurrent: valid });
      if (!valid()) { expStatusEl.textContent = '进度或权限已变，请重新核对。'; return; }
      if (res.status === 'verified_written') {
        verified = true;
        ackWrap.hidden = true;
        updateGate();
        expStatusEl.innerHTML = `<div class="canon-note">${esc(res.messageZh)} ${reviewed()?'可以应用更新。':'请再核对上方的作品、人物和时间。'}</div>`;
      } else if (res.status === 'triggered_unverified') {
        waitingForAck = true;
        ackCb.checked = false;
        ackWrap.hidden = false;
        applyBtn.disabled = true;
        expStatusEl.innerHTML = `<div class="canon-note warn">${esc(res.messageZh)}</div>`;
      } else {
        ackCb.checked = false;
        ackWrap.hidden = true;
        applyBtn.disabled = true;
        expStatusEl.innerHTML = `<div class="canon-note err">${esc(res.messageZh)}</div>`;
      }
    } catch (err) {
      applyBtn.disabled = true;
      expStatusEl.innerHTML = `<div class="canon-note err">${isBlind() ? '备份未确认，请检查文件和权限。' : esc((err as Error)?.message || String(err))}</div>`;
    } finally { exportBtn.disabled = false; }
  });

  applyBtn.addEventListener('click', async () => {
    if (applyBtn.disabled || !reviewed() || !verified || exportBtn.disabled) return;
    const chk = validateUiActionIntent(modalIntent, { requireWriter: true });
    if (!valid() || !chk.ok || H.chatId() !== intendedChat || E.campaign() !== initialCamp) {
      applyStatusEl.innerHTML = `<div class="canon-note err">${esc(chk.reasonZh || '等待期间聊天或存档已变化，已安全中止更新。')}</div>`;
      return;
    }
    applyBtn.disabled = exportBtn.disabled = ackCb.disabled = true;
    if (reviewAck) reviewAck.disabled = true;
    try {
      if(meta?.verifyBooks){
        await meta.verifyBooks();
        if(!valid() || !validateUiActionIntent(modalIntent,{requireWriter:true}).ok || !reviewed() || !verified)
          throw Error('等待期间聊天或权限已变，请重新核对。');
      }
      await E.applyPackUpdate(text, {
        ...(toEnginePackUpdateOpts(meta) || {}),
        expectedPreviewFingerprint: preview.previewFingerprint,
      });
      el.remove();
      toast('info', '资料包已更新并完成服务器读回确认（已保留可一键回退的升级前快照）。');
    } catch (e) {
      verified=false; applyBtn.disabled=true; exportBtn.disabled=ackCb.disabled=false; ackCb.checked=false; waitingForAck=false;
      if (reviewAck) reviewAck.disabled = false;
      applyStatusEl.innerHTML = `<div class="canon-note err">${isBlind() ? '更新未确认，请重新核对进度。' : esc((e as Error)?.message || String(e))}</div>`;
      reportError('pack', e);
    }
    refreshUi();
  });
}

async function hasActiveProfileJob(derivedSpace: string): Promise<boolean> {
  if (!memoryBinding() || !derivedSpace) return false;
  try {
    const resp = await fetch('/api/plugins/canon-memory/jobs', {
      method: 'POST',
      headers: ctx().getRequestHeaders?.() ?? { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ space: derivedSpace, action: 'status' }),
    });
    if (!resp.ok) return false;
    const data = await resp.json();
    const phase = String(data?.job?.phase || '');
    return ['running', 'pausing', 'cancelling', 'paused'].includes(phase);
  } catch {
    return false;
  }
}

async function pushProfilesToBaseFocus(baseCard: string, registry: CardWorldProfileRegistry): Promise<void> {
  const binding = memoryBinding();
  const owner = account();
  if (!binding || !owner || !baseCard) return;
  let sync: Awaited<ReturnType<typeof openSync>> | undefined;
  try {
    sync = await openSync(owner, baseCard, binding);
  } catch {
    sync = undefined;
  }
  try {
    const canSync = !!(sync && !sync.warning && !sync.card.blocked && sync.card.manifest);
    await updateCardPeriodState(
      owner,
      baseCard,
      { worldProfiles: registry.profiles.length > 0 ? registry : null },
      {
        beforeEdit: () => (canSync ? sync!.beforeEdit([]) : Promise.resolve()),
        syncSave: (state) => (canSync ? sync!.save({ focus: state }) : Promise.resolve()),
      },
    );
  } catch {
    /* best-effort focus sync: local settings already persisted */
  } finally {
    sync?.destroy();
  }
}

async function mergeProfilesWithBaseFocus(baseCard: string, localReg: CardWorldProfileRegistry): Promise<{ merged: CardWorldProfileRegistry; changedLocal: boolean }> {
  const binding = memoryBinding();
  const owner = account();
  if (!binding || !owner || !baseCard) return { merged: localReg, changedLocal: false };
  let sync: Awaited<ReturnType<typeof openSync>> | undefined;
  try {
    sync = await openSync(owner, baseCard, binding);
  } catch {
    sync = undefined;
  }
  try {
    const canSync = !!(sync && !sync.warning && !sync.card.blocked && sync.card.manifest);
    const res = await syncWorldProfilesWithFocus({
      owner,
      baseCard,
      localRegistry: localReg,
      beforeEdit: () => (canSync ? sync!.beforeEdit([]) : Promise.resolve()),
      syncSave: (state) => (canSync ? sync!.save({ focus: state }) : Promise.resolve()),
    });
    return { merged: res.merged, changedLocal: res.changedLocal };
  } catch {
    return { merged: localReg, changedLocal: false };
  } finally {
    sync?.destroy();
  }
}

/** Standalone zero-native-dialog World Profile manager for multi-world / MOD character cards. */
export async function openWorldProfilesDialog(opts?: { onChanged?: () => void; onReturn?: () => void }): Promise<void> {
  syncHostTheme();
  if (document.getElementById('ce-world-profiles')) return;
  ensureFeedbackStyle();
  const baseCard = baseCardKey();
  const intendedChat = H?.chatId?.() || '';
  const intendedCampaign=H?.getCampaign?.();
  const intendedBranch=intendedCampaign?.branchId;
  const ch = ctx()?.characters?.[ctx()?.characterId];
  const cardTitle = String(ch?.name || ctx()?.name2 || '').trim();

  const dialog = document.createElement('dialog');
  dialog.id = 'ce-world-profiles';
  dialog.setAttribute('aria-label', '世界观档案管理');
  dialog.setAttribute('aria-labelledby', 'wp-title');
  dialog.innerHTML = `<header>
    ${symbol('graph')}
    <div class="wp-head-title">
      <b id="wp-title">世界观档案管理</b>
      ${cardTitle ? `<small class="wp-card-sub">${esc(cardTitle)}</small>` : ''}
    </div>
    <button type="button" class="wp-close" data-wp="close" aria-label="关闭世界观档案管理">${symbol('close')}</button>
  </header>
  <main class="wp-main"></main>
  <div class="wp-status" role="status"></div>
  <footer>
    <button type="button" class="wp-btn" data-wp="close">关闭</button>
  </footer>`;

  const main = dialog.querySelector<HTMLElement>('.wp-main')!;
  const statusEl = dialog.querySelector<HTMLElement>('.wp-status')!;

  let busy = false;
  let disposed = false;
  let mutatedLocally = false;
  let editingId: string | null = null;
  let renameDraftName = '';
  let renameDraftNote = '';
  let pendingSwitchId: string | null = null;
  let pendingDeleteId: string | null = null;
  let createDraftName = '';
  let createDraftNote = '';
  let recoverDraftName = '';
  let inlineErr: { scope: 'create' | 'rename' | 'switch' | 'delete' | 'recover'; message: string } | null = null;

  const setStatus = (msg: string, isError = false) => {
    statusEl.textContent = msg;
    statusEl.classList.toggle('is-error', isError);
  };

  const notifyChanged = () => {
    const hub = document.querySelector<HTMLDialogElement>('#ce-hub');
    if (hub?.open) renderHubContent(hub);
    refreshUi();
    opts?.onChanged?.();
  };

  const closeDialog = () => {
    if (busy) return;
    if (typeof dialog.close === 'function' && dialog.open) dialog.close();
    else {
      disposed = true;
      dialog.remove();
    }
  };

  dialog.oncancel = (ev) => {
    if (busy) ev.preventDefault();
  };
  dialog.onclose = () => {
    disposed = true;
    dialog.remove();
    opts?.onReturn?.();
  };
  dialog.addEventListener('click', (ev) => {
    if (ev.target === dialog && !busy) closeDialog();
  });

  const render = () => {
    if (disposed) return;
    if (!baseCard) {
      main.innerHTML = '<p class="wp-empty">请在单人角色卡中管理世界观档案（群聊或未打开角色卡暂不支持）。</p>';
      return;
    }
    const camp = E?.campaign?.() ?? null;
    const allRegs = getSettings?.()?.worldProfiles;
    const profiles = listCardProfiles(baseCard, allRegs);
    const activeId = resolveActiveProfileId({
      baseCardKey: baseCard,
      boundCampaign: camp,
      registries: allRegs,
    });
    const boundId = camp ? (camp.worldProfileId || DEFAULT_WORLD_PROFILE_ID) : null;
    const rawBoundId = camp?.worldProfileId;
    const boundLabel = rawBoundId ? formatProfileLabel(baseCard, rawBoundId, allRegs) : null;
    if (rawBoundId && boundLabel?.missingFromRegistry && !recoverDraftName) {
      recoverDraftName = boundLabel.name;
    }

    const missingHtml = rawBoundId && boundLabel?.missingFromRegistry
      ? `<section class="wp-missing-banner" role="alert">
          <div class="wp-missing-text">
            <strong>本局绑定了尚未收录的世界观档案</strong>
            <p>档案标识 <code>${esc(rawBoundId)}</code> 未出现在本机档案表（可能来自跨设备同步）。补录后可正常命名、切换与管理。</p>
          </div>
          <div class="wp-missing-form">
            <input type="text" id="wp-recover-name" class="wp-input" maxlength="48" value="${esc(recoverDraftName)}" placeholder="输入补录后的档案名称" aria-label="补录档案名称">
            <button type="button" class="wp-btn wp-primary" data-wp="recover" data-id="${esc(rawBoundId)}" ${busy ? 'disabled' : ''}>补录到本机档案表</button>
          </div>
        </section>`
      : '';

    const listHtml = profiles.map((p) => {
      const isActive = p.id === activeId;
      const isBound = !!boundId && p.id === boundId;
      const isRenaming = !p.isDefault && editingId === p.id;
      const isConfirmSwitch = !!camp && pendingSwitchId === p.id;
      const isConfirmDelete = !p.isDefault && pendingDeleteId === p.id;
      const deleteBlockedBound = isBound;
      const deleteDisabled = p.isDefault || deleteBlockedBound || busy;
      const deleteTitle = p.isDefault
        ? '默认世界观档案不可删除'
        : deleteBlockedBound
          ? '当前本局已绑定此档案，无法删除'
          : '仅从档案列表移除，不会删除 PostgreSQL 资料库数据';

      const renameBox = isRenaming
        ? `<div class="wp-inline-box wp-rename-box">
            <label class="wp-field"><span>新名称</span><input type="text" id="wp-rename-name" class="wp-input wp-rename-name" maxlength="48" value="${esc(renameDraftName)}" autocomplete="off"></label>
            <label class="wp-field"><span>备注（可选）</span><input type="text" id="wp-rename-note" class="wp-input wp-rename-note" maxlength="160" value="${esc(renameDraftNote)}" autocomplete="off"></label>
            <div class="wp-inline-actions">
              <button type="button" class="wp-btn wp-primary" data-wp="rename-save" data-id="${esc(p.id)}" ${busy ? 'disabled' : ''}>保存</button>
              <button type="button" class="wp-btn" data-wp="rename-cancel" ${busy ? 'disabled' : ''}>取消</button>
            </div>
          </div>`
        : '';

      const switchConfirmBox = isConfirmSwitch
        ? `<div class="wp-inline-box wp-confirm-box" role="alertdialog" aria-label="确认切换世界观档案">
            <p>切换本局关联的世界观档案，不会清空本局剧情记录，确定切换？</p>
            <span class="wp-err" data-wp-err="switch" role="alert"${inlineErr?.scope === 'switch' ? '' : ' hidden'}>${inlineErr?.scope === 'switch' ? esc(inlineErr.message) : ''}</span>
            <div class="wp-inline-actions">
              <button type="button" class="wp-btn wp-primary" data-wp="switch-confirm" data-id="${esc(p.id)}" ${busy ? 'disabled' : ''}>确认切换</button>
              <button type="button" class="wp-btn" data-wp="switch-cancel" ${busy ? 'disabled' : ''}>取消</button>
            </div>
          </div>`
        : '';

      const deleteConfirmBox = isConfirmDelete
        ? `<div class="wp-inline-box wp-confirm-box is-danger" role="alertdialog" aria-label="确认移除世界观档案">
            <p>仅从本机及同步档案表中移除「${esc(p.name)}」，不会删除 PostgreSQL 资料库中的已解析数据。确定移除？</p>
            <span class="wp-err" data-wp-err="delete" role="alert"${inlineErr?.scope === 'delete' ? '' : ' hidden'}>${inlineErr?.scope === 'delete' ? esc(inlineErr.message) : ''}</span>
            <div class="wp-inline-actions">
              <button type="button" class="wp-btn wp-danger" data-wp="delete-confirm" data-id="${esc(p.id)}" ${busy ? 'disabled' : ''}>确认移除</button>
              <button type="button" class="wp-btn" data-wp="delete-cancel" ${busy ? 'disabled' : ''}>取消</button>
            </div>
          </div>`
        : '';

      return `<article class="wp-card${isActive ? ' is-active' : ''}${isBound ? ' is-bound' : ''}" data-profile-id="${esc(p.id)}">
        <div class="wp-card-head">
          <div class="wp-card-name">
            <strong>${esc(p.name)}</strong>
            ${isActive ? '<span class="wp-badge is-active">当前使用</span>' : ''}
            ${isBound ? '<span class="wp-badge is-bound">本局已绑定</span>' : ''}
            ${p.isDefault ? '<span class="wp-badge is-default">默认</span>' : ''}
          </div>
          <div class="wp-card-actions">
            ${isActive
              ? '<button type="button" class="wp-btn" disabled>当前使用</button>'
              : `<button type="button" class="wp-btn wp-primary" data-wp="switch" data-id="${esc(p.id)}" ${busy ? 'disabled' : ''}>切换</button>`}
            ${!p.isDefault ? `<button type="button" class="wp-btn" data-wp="rename-start" data-id="${esc(p.id)}" ${busy ? 'disabled' : ''}>重命名</button>` : ''}
            <button type="button" class="wp-btn wp-danger" data-wp="delete-start" data-id="${esc(p.id)}" ${deleteDisabled ? 'disabled' : ''} title="${esc(deleteTitle)}">删除</button>
          </div>
        </div>
        ${p.note ? `<p class="wp-note">${esc(p.note)}</p>` : p.isDefault ? '<p class="wp-note">内置默认档案，与单世界观角色卡及历史存档 100% 兼容。</p>' : ''}
        ${!p.isDefault && deleteBlockedBound ? '<small class="wp-hint">当前本局已绑定此档案，暂不可删除；如需移除请先切换本局关联档案。</small>' : ''}
        ${renameBox}${switchConfirmBox}${deleteConfirmBox}
      </article>`;
    }).join('');

    main.innerHTML = `${missingHtml}
      <p class="wp-intro">为多世界观 / MOD 角色卡划分独立的解析资料空间与变量桥接配置。移除档案仅清理列表条目，绝不删除 PostgreSQL 中的已解析数据。</p>
      <form class="wp-create" id="wp-create-form" novalidate>
        <div class="wp-create-head">新建世界观档案</div>
        <div class="wp-create-fields">
          <label class="wp-field">
            <span>档案名称</span>
            <input type="text" id="wp-create-name" class="wp-input" maxlength="48" value="${esc(createDraftName)}" placeholder="例如：主线篇 / 架空分支 MOD" autocomplete="off">
          </label>
          <label class="wp-field">
            <span>备注（可选）</span>
            <input type="text" id="wp-create-note" class="wp-input" maxlength="160" value="${esc(createDraftNote)}" placeholder="选填：对应的世界书组合或分支说明" autocomplete="off">
          </label>
        </div>
        <div class="wp-create-foot">
          <button type="submit" class="wp-btn wp-primary" ${busy ? 'disabled' : ''}>新建档案</button>
        </div>
      </form>
      <section class="wp-list" aria-label="世界观档案列表">${listHtml}</section>`;

    const attachFieldErr = (input: HTMLInputElement | null, msg: string) => {
      if (!input) return;
      setFieldError(input, msg);
      const errNode = input.nextElementSibling as HTMLElement | null;
      if (errNode?.classList?.contains('ce-field-err')) errNode.classList.add('wp-err');
    };
    if (inlineErr?.scope === 'create') {
      const targetSel = inlineErr.message.includes('备注') ? '#wp-create-note' : '#wp-create-name';
      attachFieldErr(main.querySelector<HTMLInputElement>(targetSel), inlineErr.message);
    } else if (inlineErr?.scope === 'rename') {
      const targetSel = inlineErr.message.includes('备注') ? '#wp-rename-note' : '#wp-rename-name';
      attachFieldErr(main.querySelector<HTMLInputElement>(targetSel), inlineErr.message);
    } else if (inlineErr?.scope === 'recover') {
      attachFieldErr(main.querySelector<HTMLInputElement>('#wp-recover-name'), inlineErr.message);
    }
  };

  main.addEventListener('input', (ev) => {
    const tgt = ev.target as HTMLInputElement | null;
    if (!tgt) return;
    if (tgt.id === 'wp-create-name' || tgt.id === 'wp-create-note') {
      if (tgt.id === 'wp-create-name') createDraftName = tgt.value;
      else createDraftNote = tgt.value;
      if (inlineErr?.scope === 'create') {
        inlineErr = null;
        clearFieldErrors(tgt.closest('form') || main);
      }
    } else if (tgt.id === 'wp-rename-name' || tgt.id === 'wp-rename-note') {
      if (tgt.id === 'wp-rename-name') renameDraftName = tgt.value;
      else renameDraftNote = tgt.value;
      if (inlineErr?.scope === 'rename') {
        inlineErr = null;
        clearFieldErrors(tgt.closest('.wp-rename-box') || main);
      }
    } else if (tgt.id === 'wp-recover-name') {
      recoverDraftName = tgt.value;
      if (inlineErr?.scope === 'recover') {
        inlineErr = null;
        clearFieldErrors(tgt.closest('.wp-missing-banner') || main);
      }
    }
  });

  main.addEventListener('submit', async (ev) => {
    const form = (ev.target as HTMLElement | null)?.closest('#wp-create-form');
    if (!form) return;
    ev.preventDefault();
    if (busy || !baseCard) return;
    const nameInput = form.querySelector<HTMLInputElement>('#wp-create-name');
    const noteInput = form.querySelector<HTMLInputElement>('#wp-create-note');
    createDraftName = nameInput?.value ?? createDraftName;
    createDraftNote = noteInput?.value ?? createDraftNote;
    clearFieldErrors(form);
    const curReg = getCardProfileRegistry(baseCard, getSettings().worldProfiles);
    const res = createProfileInRegistry(curReg, baseCard, {
      name: createDraftName,
      note: createDraftNote.trim() ? createDraftNote : undefined,
    });
    if (!res.ok) {
      inlineErr = { scope: 'create', message: res.error };
      render();
      main.querySelector<HTMLInputElement>('#wp-create-name')?.focus();
      return;
    }
    inlineErr = null;
    mutatedLocally = true;
    saveCardProfileRegistry(baseCard, res.registry);
    createDraftName = '';
    createDraftNote = '';
    setStatus(`已新建世界观档案「${res.profile.name}」。`);
    render();
    notifyChanged();
    void pushProfilesToBaseFocus(baseCard, res.registry);
  });

  dialog.addEventListener('click', async (ev) => {
    const btn = (ev.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-wp]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.wp;
    const id = btn.dataset.id || '';
    if (act === 'close') {
      closeDialog();
      return;
    }
    if (busy || !baseCard) return;

    if (act === 'recover') {
      const recInput = main.querySelector<HTMLInputElement>('#wp-recover-name');
      recoverDraftName = recInput?.value ?? recoverDraftName;
      const curReg = getCardProfileRegistry(baseCard, getSettings().worldProfiles);
      const res = registerMissingProfileInRegistry(curReg, id, recoverDraftName);
      if (!res.ok) {
        inlineErr = { scope: 'recover', message: res.error };
        render();
        main.querySelector<HTMLInputElement>('#wp-recover-name')?.focus();
        return;
      }
      inlineErr = null;
      mutatedLocally = true;
      saveCardProfileRegistry(baseCard, res.registry);
      recoverDraftName = '';
      setStatus(`已将档案「${res.profile.name}」补录到本机档案表。`);
      render();
      notifyChanged();
      void pushProfilesToBaseFocus(baseCard, res.registry);
      return;
    }

    if (act === 'rename-start') {
      const profiles = listCardProfiles(baseCard, getSettings().worldProfiles);
      const target = profiles.find((p) => p.id === id);
      if (!target || target.isDefault) return;
      editingId = id;
      renameDraftName = target.name;
      renameDraftNote = target.note || '';
      pendingSwitchId = null;
      pendingDeleteId = null;
      inlineErr = null;
      render();
      main.querySelector<HTMLInputElement>('#wp-rename-name')?.focus();
      return;
    }

    if (act === 'rename-cancel') {
      editingId = null;
      inlineErr = null;
      render();
      return;
    }

    if (act === 'rename-save') {
      const nameInput = main.querySelector<HTMLInputElement>('#wp-rename-name');
      const noteInput = main.querySelector<HTMLInputElement>('#wp-rename-note');
      renameDraftName = nameInput?.value ?? renameDraftName;
      renameDraftNote = noteInput?.value ?? renameDraftNote;
      const curReg = getCardProfileRegistry(baseCard, getSettings().worldProfiles);
      const res = renameProfileInRegistry(curReg, id, {
        name: renameDraftName,
        note: renameDraftNote,
      });
      if (!res.ok) {
        inlineErr = { scope: 'rename', message: res.error };
        render();
        main.querySelector<HTMLInputElement>('#wp-rename-name')?.focus();
        return;
      }
      editingId = null;
      inlineErr = null;
      mutatedLocally = true;
      saveCardProfileRegistry(baseCard, res.registry);
      setStatus(`已更新世界观档案「${res.profile.name}」。`);
      render();
      notifyChanged();
      void pushProfilesToBaseFocus(baseCard, res.registry);
      return;
    }

    if (act === 'switch') {
      const camp = E?.campaign?.() ?? null;
      const label = formatProfileLabel(baseCard, id, getSettings().worldProfiles);
      if (!camp) {
        mutatedLocally = true;
        setLastSelectedProfile(baseCard, id);
        pendingSwitchId = null;
        pendingDeleteId = null;
        editingId = null;
        inlineErr = null;
        setStatus(`已切换当前工作档案为「${label.name}」。`);
        render();
        notifyChanged();
        return;
      }
      pendingSwitchId = id;
      pendingDeleteId = null;
      editingId = null;
      inlineErr = null;
      render();
      main.querySelector<HTMLElement>('.wp-confirm-box')?.scrollIntoView({ block: 'nearest' });
      return;
    }

    if (act === 'switch-cancel') {
      pendingSwitchId = null;
      inlineErr = null;
      render();
      return;
    }

    if (act === 'switch-confirm') {
      if (E.isBusy() || E.status.phase === 'reconciling') {
        inlineErr = { scope: 'switch', message: '本局正在生成或整理记录，请等本轮结束后再切换世界观档案。' };
        setStatus(inlineErr.message, true);
        render();
        return;
      }
      if (H.chatId() !== intendedChat || baseCardKey() !== baseCard ||
          H.getCampaign?.()!==intendedCampaign || intendedCampaign?.branchId!==intendedBranch) {
        inlineErr = { scope: 'switch', message: '当前聊天或角色卡已变化，请关闭后重新打开。' };
        setStatus(inlineErr.message, true);
        render();
        return;
      }
      busy = true;
      inlineErr = null;
      setStatus('正在切换本局关联的世界观档案…');
      render();
      try {
        await E.setWorldProfile(id === DEFAULT_WORLD_PROFILE_ID ? undefined : id);
        const label = formatProfileLabel(baseCard, id, getSettings().worldProfiles);
        pendingSwitchId = null;
        setStatus(`已将本局关联的世界观档案切换为「${label.name}」（本局剧情记录未受影响）。`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        inlineErr = { scope: 'switch', message: msg };
        setStatus(msg, true);
      } finally {
        busy = false;
        render();
        notifyChanged();
      }
      return;
    }

    if (act === 'delete-start') {
      if (!id || id === DEFAULT_WORLD_PROFILE_ID) return;
      pendingDeleteId = id;
      pendingSwitchId = null;
      editingId = null;
      inlineErr = null;
      render();
      main.querySelector<HTMLElement>('.wp-confirm-box')?.scrollIntoView({ block: 'nearest' });
      return;
    }

    if (act === 'delete-cancel') {
      pendingDeleteId = null;
      inlineErr = null;
      render();
      return;
    }

    if (act === 'delete-confirm') {
      const boundProfileId = E?.campaign?.()?.worldProfileId;
      const curReg = getCardProfileRegistry(baseCard, getSettings().worldProfiles);
      const targetName = formatProfileLabel(baseCard, id, getSettings().worldProfiles).name;
      busy = true;
      inlineErr = null;
      setStatus('正在检查该档案的后台解析任务状态…');
      render();
      try {
        const hasActiveJob = await hasActiveProfileJob(deriveProfileCardKey(baseCard, id));
        const res = removeProfileFromRegistry(curReg, id, { boundProfileId, hasActiveJob });
        if (!res.ok) {
          inlineErr = { scope: 'delete', message: res.error };
          setStatus(res.error, true);
          return;
        }
        mutatedLocally = true;
        saveCardProfileRegistry(baseCard, res.registry);
        pendingDeleteId = null;
        setStatus(`已移除世界观档案「${targetName}」（PostgreSQL 资料库中的已解析数据已保留）。`);
        void pushProfilesToBaseFocus(baseCard, res.registry);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        inlineErr = { scope: 'delete', message: msg };
        setStatus(msg, true);
      } finally {
        busy = false;
        render();
        notifyChanged();
      }
    }
  });

  render();
  document.body.append(dialog);
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.open = true;

  if (baseCard && memoryBinding()) {
    const localReg = getCardProfileRegistry(baseCard, getSettings().worldProfiles);
    void mergeProfilesWithBaseFocus(baseCard, localReg).then(({ merged, changedLocal }) => {
      if (disposed || mutatedLocally || !changedLocal) return;
      saveCardProfileRegistry(baseCard, merged);
      setStatus('已同步其他设备的世界观档案列表。');
      render();
      notifyChanged();
    });
  }
}

// ---------------------------------------------------------------------------------------------
export function toggleInspector(open: boolean) {
  if (open) syncHostTheme();
  inspector?.toggle(open);
}
function renderInspector() { inspector?.render(); }

// ---------------------------------------------------------------------------------------------
/** Banners/conflict markers keyed to the message variant's accepted commit (plugin UI, not prose). */
export function renderMessageDecorations() {
  const clearOld = () => {
    if (document.querySelector('.canon-banner, .canon-conflict')) {
      document.querySelectorAll('.canon-banner, .canon-conflict').forEach((n) => n.remove());
    }
  };
  const camp = E?.campaign();
  if (!camp || !camp.enabled) {
    clearOld();
    return;
  }
  const hasConflict = camp.recoveryState.status === 'conflict';
  let hasBanner = false;
  const interps = camp.interpretations;
  if (interps && typeof interps === 'object') {
    for (const item of Object.values(interps)) {
      if (item && (item as { banner?: unknown }).banner) {
        hasBanner = true;
        break;
      }
    }
  }
  if (!hasConflict && !hasBanner) {
    clearOld();
    return;
  }

  clearOld();
  let mesNodes = document.querySelectorAll<HTMLElement>('#chat > .mes[mesid]');
  if (!mesNodes.length) {
    mesNodes = document.querySelectorAll<HTMLElement>('#chat .mes[mesid]');
  }
  if (!mesNodes.length) return;
  const mountedBlocks = new Map<number, HTMLElement>();
  for (const node of Array.from(mesNodes)) {
    const raw = node.getAttribute?.('mesid');
    if (raw == null || raw === '') continue;
    const idx = Number(raw);
    if (!Number.isInteger(idx) || idx < 0) continue;
    const block = node.querySelector<HTMLElement>('.mes_block');
    if (block) mountedBlocks.set(idx, block);
  }
  if (!mountedBlocks.size) return;

  const entries = H.peekTranscript ? H.peekTranscript() : H.readTranscript();
  for (const e of entries) {
    const el = mountedBlocks.get(e.index);
    if (!el) continue;
    if (hasBanner && e.role === 'gm') {
      const interp = interpretationsFor(camp.interpretations as any, baseKey(e)).find((x) => x.banner);
      if (interp?.banner) {
        const b = document.createElement('div');
        b.className = 'canon-banner';
        b.textContent = interp.banner.text;
        el.appendChild(b);
      }
    }
    if (hasConflict && camp.recoveryState.messageId === e.messageId) {
      const b = document.createElement('div');
      b.className = 'canon-conflict';
      b.textContent = t('conflictMarker');
      el.appendChild(b);
    }
  }
}

function gotoConflict() {
  const camp = E.campaign();
  const idx = camp?.recoveryState.messageIndex;
  if (idx === undefined) return;
  document.querySelector(`#chat .mes[mesid="${idx}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

/** Native branch at the message before the conflict, then regenerate in the new branch. */
async function branchFromConflict() {
  const camp = E.campaign();
  const idx = camp?.recoveryState.messageIndex;
  if (idx === undefined || idx < 1) return;
  try {
    const bmUrl = '/scripts/bookmarks.js';
    const bookmarks = await import(/* @vite-ignore */ bmUrl);
    const name = await bookmarks.branchChat(idx - 1);
    if (!name) return;
    await new Promise((r) => setTimeout(r, 1500));
    const chat = ctx().chat || [];
    const last = chat[chat.length - 1];
    if (last && last.is_user) await ctx().generate('normal');
    else await ctx().generate('regenerate');
  } catch (e) {
    reportError('branch', e);
  }
}

// ---------------------------------------------------------------------------------------------
function detectCompetingLore(): { books: string[]; gmRule: boolean } {
  const books = new Set<string>();
  try {
    const c = ctx();
    const re = /(历史|時間線|时间线|年表|主线|剧情|章节|history|timeline|chronolog|story|plot|chapter)/i;
    const rawChat = c.chatMetadata?.world_info;
    const sel: string[] = Array.isArray(rawChat) ? rawChat.map(String).filter(Boolean) : rawChat ? [String(rawChat)] : [];
    const global = (c as any).worldInfo?.globalSelect || [];
    const charBook = c.characters?.[c.characterId]?.data?.extensions?.world;
    for (const b of [...sel, ...global, charBook].filter(Boolean)) if (re.test(String(b))) books.add(String(b));
    const ch = c.characters?.[c.characterId];
    const card = `${ch?.description || ''}\n${ch?.data?.system_prompt || ''}\n${ch?.personality || ''}\n${ch?.scenario || ''}`;
    const gmRule = /(世界书|World ?Info|lorebook)[^\n]{0,40}(历史|时间线|history|timeline)|(历史|时间线|history|timeline)[^\n]{0,40}(世界书|World ?Info|lorebook)/i.test(card);
    return { books: [...books], gmRule };
  } catch {
    return { books: [...books], gmRule: false };
  }
}

/** Errors outside a turn (including before a chat has been bound) have no status bar. */
export function reportError(action: string, error: unknown) {
  const reason = error instanceof Error ? error.message : String(error);
  const kind = (error as { kind?: string } | null)?.kind;
  const at = Date.now();
  try {
    const monitor=H&&monitorCenter(H), c=monitor&&H.getCampaign();
    if(monitor&&c) {
      const running=monitor.current&&!monitor.current.entry.ended;
      const rec=running?monitor.current!:monitor.begin({id:'ui-'+at,op:'ui',started:at,revision:c.revision,messages:c.manifest.length,pack:c.packVersion});
      rec.add(action,'failed',reason);
      if(!running)rec.finish({outcome:'failed',reason,where:action,revision:c.revision,notes:[kind||'界面操作异常']});
    }
  }catch{ /* keep original error handling available even during initialization */ }
  toast('error', reason, () => diagnosticReport({ status: 'error', errorKind: kind, reason, at }, action));
}

function toast(level: 'info' | 'error' | 'warning', msg: string, report?: () => string) {
  if(isBlind()&&report)msg='本轮遇到问题，请到「运行与排错」核对。盲玩已隐藏原始详情。';
  const tr = (globalThis as any).toastr;
  const at = Date.now();
  const open = () => showFailureReport(report?.() ?? diagnosticReport({ status: 'error', reason: msg, at }, 'ui'), true);
  // Errors stay until closed (a long turn often fails while nobody is watching); warnings linger longer than info.
  const opts = level === 'error' ? { timeOut: 0, extendedTimeOut: 0, closeButton: true, tapToDismiss: false, onclick: open, escapeHtml: true } : level === 'warning' ? { timeOut: 15000, closeButton: true } : {};
  if (tr) tr[level === 'error' ? 'error' : level === 'warning' ? 'warning' : 'info'](level === 'error' ? msg + '\n' + t('reportHint') : msg, '世界织机', opts);
  else if (level === 'error') open();
  else console.log('[CanonEngine]', msg);
}

function hostIsWriter(): boolean {
  return (getLock?.()?.isOwner?.() ?? true) && (H?.isWriter?.() ?? true);
}

function safetyDeps(onReturn?: () => void): SaveSafetyUiDeps {
  return {
    onReturn,
    engine: E,
    host: H,
    isWriter: () => hostIsWriter(),
    // Chat ownership is tied to H.writerKey(), not the imported session. Keep the existing
    // lock while this file remains open, including after a verified unbind.
    modal,
    confirmDialog,
    copyText,
    toast,
    reportError,
    refreshUi: () => {
      graphPanel?.refresh?.();
      refreshUi();
    },
    syncAutoHideNow: () => scheduleAutoHideSync(H, E, () => getSettings().autoHideKeepFloors, { immediate: true }),
  };
}

function download(name: string, text: string) {
  triggerBrowserDownload60s(name, text);
}

/** Copy text. navigator.clipboard only exists on https/localhost; a Tavern on plain http over the LAN
 *  needs the selection + execCommand route. */
async function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* try the LAN fallback */ }
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.left = '0'; ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.focus(); ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  return ok;
}

// ---------------------------------------------------------------------------------------------
// Copilot (许愿): the dialog. What it shows is the engine's copilot state; a proposal shown here has already been
// tried by the engine, and is approved or refused whole.
let copilotSig = '';
let copilotShown = '';
let closeCopilotFn: (() => void) | null = null;
function copilotOpen(): boolean { return !!document.getElementById('canon-copilot'); }
export function showCopilot() {
  syncHostTheme();
  if (!copilotOpen()) {
    const box = document.createElement('div');
    box.id = 'canon-copilot';
    box.className = 'canon-report';
    const prior = (typeof document !== 'undefined' ? document.activeElement : null) as { focus?: () => void } | null;
    let cleaned = false;
    const origRemove = box.remove.bind(box);
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      document.removeEventListener('keydown', onKey);
      if (closeCopilotFn === closeBox) closeCopilotFn = null;
    };
    const closeBox = () => {
      if (cleaned) return;
      cleanup();
      demoteTopLayer(box);
      origRemove();
      prior?.focus?.();
    };
    const onKey = (ev: KeyboardEvent) => {
      if (!box.isConnected) { cleanup(); return; }
      if (ev.key !== 'Escape') return;
      if (document.querySelector('dialog[open]')) return;
      ev.preventDefault?.();
      ev.stopPropagation?.();
      closeBox();
    };
    box.remove = () => {
      cleanup();
      demoteTopLayer(box);
      origRemove();
    };
    closeCopilotFn = closeBox;
    box.addEventListener('keydown', onKey);
    document.addEventListener('keydown', onKey);
    box.addEventListener('click', (ev) => { void onCopilotClick(ev, box); });
    document.body.appendChild(box);
    promoteTopLayer(box, { reappendFallback: true });
    copilotSig = '';
  } else {
    promoteTopLayer(document.getElementById('canon-copilot'), { reappendFallback: true });
  }
  renderCopilot();
}
function renderCopilot() {
  const box = document.getElementById('canon-copilot');
  if (!box) return;
  const blind = isBlind();
  const v = E.copilot;
  const st = E.stuck();
  const fixes = E.corrections();
  const sig = JSON.stringify([blind, v, st?.kind, st?.reasons, fixes.map((f) => f.id), E.isBusy()]);
  if (sig === copilotSig) return;
  const wish = (box.querySelector('.canon-wish') as HTMLTextAreaElement | null)?.value ?? '';
  copilotSig = sig;
  const li = (xs: string[]) => `<ul class="canon-cp-list">${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
  const parts: string[] = [];
  if (blind) {
    parts.push('<div class="canon-cp-sec">盲玩已隐藏原始冲突、助手提案和手动修正内容。需要查看或采纳时，请先在「本局」打开剧透。仅打开窗口不会运行模型。</div>');
    if (v.phase === 'working') parts.push('<button class="menu_button canon-btn" data-c="stop">停止处理</button>');
  } else {
    if (st) parts.push(`<div class="canon-cp-sec"><b>${t('cpProblem')}</b>${st.kind === 'conflict' ? ` <span class="canon-hint">${t('conflictAt')} #${st.index}</span>` : ''}${li(st.reasons.slice(0, 4).map((x) => x.slice(0, 500)))}</div>`);
    if (v.phase === 'working') {
      parts.push(`<div class="canon-cp-sec"><i class="fa-solid fa-spinner fa-spin"></i> ${esc(v.message || '')}</div><div class="canon-cp-actions"><button class="menu_button canon-btn" data-c="stop">${t('cancel')}</button></div>`);
    } else if (v.phase === 'pending' && v.proposal) {
      const p = v.proposal;
      parts.push(`<div class="canon-cp-sec canon-cp-ok"><b>${t('cpVerified')}</b> <span class="canon-hint">${t(p.kind === 'turn' ? 'cpVerifiedTurn' : 'cpVerifiedCopy')}</span></div>`);
      if (p.diagnosis) parts.push(`<div class="canon-cp-sec"><b>${t('cpDiagnosis')}</b><div>${esc(p.diagnosis)}</div></div>`);
      if (p.lines.length) parts.push(`<div class="canon-cp-sec"><b>${t('cpChanges')}</b>${li(p.lines.map((l) => `${l.name} · ${l.predicate}： ${l.from} → ${l.to}${l.why ? `（${l.why}）` : ''}`))}${p.statement ? `<div class="canon-hint">${t('cpStatement')} ${esc(p.statement)}</div>` : ''}</div>`);
      if (p.accept) parts.push(`<div class="canon-cp-sec"><b>${t(p.kind === 'turn' ? 'cpAcceptTurn' : 'cpAcceptMsg').replace('{n}', String(p.messageIndex ?? ''))}</b>${p.waived.length ? `<div class="canon-hint">${t('cpWaived')}</div>${li(p.waived.map((x) => x.slice(0, 400)))}` : ''}</div>`);
      if (p.reply) parts.push(`<div class="canon-cp-sec"><b>${t('cpReply')}</b><pre class="canon-report-text canon-cp-reply"></pre></div>`);
      parts.push(`<div class="canon-hint">${t('cpWhole')}</div><div class="canon-cp-actions"><button class="menu_button canon-btn" data-c="approve">${t('cpApprove')}</button><button class="menu_button canon-btn" data-c="refuse">${t('cpRefuse')}</button></div>`);
    } else {
      if (v.message) parts.push(`<div class="canon-cp-sec${v.phase === 'failed' ? ' canon-cp-bad' : ''}">${esc(v.message)}${v.refusals?.length ? `<div class="canon-hint">${t('cpRefusals')}</div>${li(v.refusals)}` : ''}</div>`);
      if (st && !E.isBusy()) {
        parts.push(`<div class="canon-cp-sec"><b>${t('cpWish')}</b><textarea class="text_pole canon-wish" rows="3" placeholder="${esc(t('cpWishPlaceholder'))}"></textarea>
          <div class="canon-hint">${usingCopilotTrial()?t('cpTrialHow'):t('cpHow')}</div></div>
          <div class="canon-cp-actions"><button class="menu_button canon-btn" data-c="wish">${t('cpAsk')}</button><button class="menu_button canon-btn" data-c="accept" title="${esc(t('cpAcceptTip'))}">${t('cpAcceptOnly')}</button></div>`);
      } else if (!st) parts.push(`<div class="canon-cp-sec canon-hint">${t('cpNotStuck')}</div>`);
    }
    if (fixes.length) parts.push(`<div class="canon-cp-sec"><b>${t('cpDone')}</b>${fixes.map((f) => `<div class="canon-cp-fix"><span>${esc(f.statement || f.changes.join('; '))}<span class="canon-hint"> ${esc(f.changes.join('; '))}</span></span><button class="menu_button canon-btn" data-c="undo" data-id="${esc(f.id)}" ${v.phase === 'working' || v.phase === 'pending' || E.isBusy() ? 'disabled' : ''}>${t('cpUndo')}</button></div>`).join('')}</div>`);
  }
  box.innerHTML = `<div class="canon-report-card canon-cp" role="dialog" aria-modal="true" aria-labelledby="canon-cp-title"><div class="canon-report-head"><b id="canon-cp-title">${t('cpTitle')}</b><span><button type="button" class="menu_button canon-btn" data-c="close" data-act="close" aria-label="${esc(t('ciClose'))}" title="${esc(t('ciClose'))}">${symbol('close')}</button></span></div><div class="canon-cp-body">${parts.join('')}</div></div>`;
  const ta = box.querySelector('.canon-wish') as HTMLTextAreaElement | null;
  if (ta) ta.value = wish;
  const rp = box.querySelector('.canon-cp-reply') as HTMLElement | null;
  if (rp && v.proposal?.reply) rp.textContent = v.proposal.reply;
}
function usingCopilotTrial() {
  const s=getSettings();
  return s.taskToolSubmit!==false && s.taskToolCopilot===true;
}
async function onCopilotClick(ev: Event, box: HTMLElement) {
  const target = ev.target as HTMLElement;
  const closeAct = target.closest?.('[data-act="close"]') as HTMLElement | null;
  const b = target.closest?.('[data-c]') as HTMLElement | null;
  if (ev.target === box || b?.dataset.c === 'close' || closeAct) {
    if (closeCopilotFn) closeCopilotFn();
    else box.remove();
    return;
  }
  if (!b) return;
  const act = b.dataset.c;
  if (isBlind() && act !== 'stop') return;
  try {
    if (act === 'wish' || act === 'accept') {
      const wish = ((box.querySelector('.canon-wish') as HTMLTextAreaElement | null)?.value || '').trim() || t('cpWishDefault');
      void E.copilotWish(wish, { acceptOnly: act === 'accept' }).catch((e) => reportError('copilot', e)).finally(refreshUi);
    } else if (act === 'stop') E.copilotCancel();
    else if (act === 'approve') await E.copilotDecide(true);
    else if (act === 'refuse') await E.copilotDecide(false);
    else if (act === 'undo') await E.undoCorrection(b.dataset.id || '');
  } catch (e) { reportError('copilot', e); }
  refreshUi();
}

/** Connection for the copilot ('' = the analysis connection) and the player's own instructions for it. */
function copilotFields(): string {
  const s = getSettings() as any;
  const cur = String(s.copilotProfileId || '');
  let profiles: { id: string; name: string; model?: string }[] = [];
  try { profiles = (ctx() as any).ConnectionManagerRequestService?.getSupportedProfiles?.() || []; } catch { profiles = []; }
  const missing = cur && !profiles.some((p) => p.id === cur);
  const opts = [`<option value="" ${cur ? '' : 'selected'}>${t('mindProfileSame')}</option>`]
    .concat(profiles.map((p) => `<option value="${esc(p.id)}" ${p.id === cur ? 'selected' : ''}>${esc(p.name)}${p.model ? ` · ${esc(p.model)}` : ''}</option>`))
    .concat(missing ? [`<option value="${esc(cur)}" selected>⚠ ${esc(cur)}</option>`] : []);
  return field(t('cpProfile'), 'cpProfileTip', `<select class="text_pole" data-set="copilotProfileId">${opts.join('')}</select>`, t('mindProfileShort')) +
    field(t('cpPrompt'), 'cpPromptTip', `<textarea class="text_pole canon-cp-prompt" rows="5" data-set="copilotPrompt" placeholder="${esc(getLang() === 'en' ? COPILOT_GUIDE_EN : COPILOT_GUIDE_ZH)}">${esc(String(s.copilotPrompt || ''))}</textarea>`, t('cpPromptShort')) +
    `<div class="canon-frow"><button class="menu_button canon-btn" data-act="copilot-open">${t('cpOpen')}</button></div>`;
}

/** What exactly conflicts: the status bar has room for one cut line only (user report: no way to read the rest). */
function conflictReport(rs: { messageIndex?: number; reason?: string; quote?: string }): string {
  const nl = String.fromCharCode(10);
  return [t('conflictMarker'), '', ...(rs.messageIndex !== undefined ? [`${t('conflictAt')} #${rs.messageIndex}`] : []),
    ...(rs.quote ? [`${t('conflictQuote')} ${rs.quote}`] : []), '', `${t('conflictWhy')}`, ...(rs.reason || '').split('; ').map((x) => `- ${x}`)].join(nl);
}

/** Full report of the last failed turn, readable and copyable at any time (it is saved with the chat); in debug
 *  mode the last turn's report with its drafts (in memory only). */
export function showFailureReport(text: string | undefined, diagnostic = false) {
  if (!text) return;
  if(isBlind()){
    const rs=E.campaign()?.recoveryState;
    text=['世界织机 · 盲玩诊断',blindErrorLabel(rs?.errorKind||E.status.errorKind||'',rs?.diagnostic?.step,getLang()==='en'),
      '本局版本 '+E.campaign()?.revision,'已隐藏原始报错和剧情内容。请先核对保存状态，需要原文时开启剧透并重新打开报告。'].join('\n');
  }
  syncHostTheme();
  ensureFeedbackStyle();
  document.getElementById('canon-report')?.remove();
  const box = document.createElement('div');
  box.id = 'canon-report';
  box.className = 'canon-report';
  const page = pageRecovery.report();
  const canRetry = !!(E && !E.isBusy() && E.campaign()?.enabled && page.mayOfferRetry);
  box.innerHTML = `<div class="canon-report-card" role="dialog" aria-modal="true" aria-labelledby="canon-report-title"><div class="canon-report-head"><b id="canon-report-title">${t(diagnostic ? 'diagnostic' : 'details')}</b>
    <span><button type="button" class="menu_button canon-btn" data-r="copy">${t(diagnostic ? 'reportCopy' : 'copy')}</button>
      ${diagnostic ? `<button type="button" class="menu_button canon-btn" data-r="download">${t('reportDownload')}</button>` : ''}
      <button type="button" class="menu_button canon-btn" data-r="close" data-act="close" aria-label="${esc(t('ciClose'))}" title="${esc(t('ciClose'))}">${symbol('close')}</button></span></div>
    ${diagnostic ? `<div class="canon-report-note">${t('reportPrivacy')}</div>` : ''}
    <div class="canon-report-feedback" role="status"></div>
    <details data-page-recovery><summary>查看页面恢复和正文记录</summary><pre class="canon-request-list" data-page-history></pre></details>
    <details data-receipts><summary>查看最近的模型请求</summary><pre class="canon-request-list" data-attempts></pre></details>
    <div class="canon-report-summary"></div>
    <details class="canon-report-raw"><summary>展开完整诊断文本（复制或下载时包含全文）</summary><pre class="canon-report-text" tabindex="0"></pre></details></div>`;
  box.querySelector('[data-page-history]')!.textContent = page.text;
  const receipts = box.querySelector<HTMLDetailsElement>('[data-receipts]');
  if (receipts) receipts.ontoggle = async () => {
    if (!receipts.open) return;
    const c = E.campaign(), list = await H.recentRequests();
    if (box.isConnected && c === E.campaign()) box.querySelector('[data-attempts]')!.textContent =
      '本页请求和本局补读记录，最多 40 条。收到响应不代表已保存或已扣费。结果待核实的请求请先查用量。\n' + list;
  };
  (box.querySelector('.canon-report-summary') as HTMLElement).innerHTML = renderErrorCard(text, {
    titlePrefix: diagnostic ? '运行诊断' : '异常详情',
    actions: canRetry ? [{ label: '重试上一轮操作', attr: 'data-r="retry"', primary: true }] : [],
  });
  text += '\n\n页面恢复和正文记录\n' + page.text;
  (box.querySelector('.canon-report-text') as HTMLElement).textContent = text;
  const feedback = box.querySelector('.canon-report-feedback')!;
  const prior = document.activeElement as HTMLElement | null;
  let cleaned = false;
  const origRemove = box.remove.bind(box);
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    document.removeEventListener('keydown', onKey);
  };
  const close = () => {
    if (cleaned) return;
    cleanup();
    demoteTopLayer(box);
    origRemove();
    prior?.focus?.();
  };
  const onKey = (ev: KeyboardEvent) => {
    if (!box.isConnected) { cleanup(); return; }
    if (ev.key !== 'Escape') return;
    if (document.querySelector('dialog[open]')) return;
    ev.preventDefault?.();
    ev.stopPropagation?.();
    close();
  };
  box.remove = () => {
    cleanup();
    demoteTopLayer(box);
    origRemove();
  };
  box.addEventListener('keydown', onKey);
  document.addEventListener('keydown', onKey);
  box.addEventListener('click', async (ev) => {
    const target = ev.target as HTMLElement;
    const r = target.closest?.('[data-r]') as HTMLElement | null;
    const closeAct = target.closest?.('[data-act="close"]') as HTMLElement | null;
    if (ev.target === box || r?.dataset.r === 'close' || closeAct) close();
    else if (r?.dataset.r === 'retry') {
      close();
      void confirmedRetry().catch(e => reportError('retry', e)).finally(refreshUi);
    } else if (r?.dataset.r === 'copy') {
      const ok = await copyText(text);
      feedback.textContent = ok ? t('copied') : t('reportCopyFailed');
      r.focus();
    } else if (r?.dataset.r === 'download') {
      try { download('canon-diagnostic-' + new Date().toISOString().replace(/[:.]/g, '-') + '.txt', text); }
      catch { feedback.textContent = t('reportSaveFailed'); }
    }
  });
  document.body.appendChild(box);
  promoteTopLayer(box, { reappendFallback: true });
  box.querySelector<HTMLElement>('[data-r="copy"]')?.focus();
}

// A long turn usually finishes while the user is elsewhere: mark the browser tab until they come back.
let wasBusy = false;
let baseTitle = '';
function markTab() {
  const tm = E.lastTimings;
  if (!tm || tm.totalMs < 30000 || !document.hidden) return;
  baseTitle = baseTitle || document.title;
  document.title = `${tm.ok ? '✔' : '✖'} 世界织机 ${tm.ok ? t('tabDone') : t('tabFailed')} · ${baseTitle}`;
  const restore = () => { if (!document.hidden) { document.title = baseTitle; baseTitle = ''; document.removeEventListener('visibilitychange', restore); } };
  document.addEventListener('visibilitychange', restore);
}

let lastNoticeCount = 0;
function isBlind(){
  const c=E?.campaign?.();
  return !!c&&c.uiPreferences?.spoilers!==true;
}
function mayReadOriginal(){
  if(!isBlind())return true;
  toast('info','此处含原作或未公开的内容。请先在「本局」开启剧透，查看后可随时关回。');
  return false;
}
export function refreshUi() {
  if (!E) return;
  if(isBlind())packPreview=null;
  const busyNow = E.isBusy();
  if (wasBusy && !busyNow) markTab();
  wasBusy = busyNow;
  renderStatus();
  mountWandMenuItem();
  const hub = document.querySelector<HTMLDialogElement>('#ce-hub');
  if (hub?.open) renderHubContent(hub);
  refreshUnifiedConsoleIfOpen();
  renderSettings();
  renderInspector();
  refreshWorkspaceNavs();
  renderMessageDecorations();
  // a proposal that waits for the player is put in front of them
  if (!isBlind() && E.copilot.phase === 'pending' && !copilotOpen() && copilotShown !== E.copilot.proposal?.id) { copilotShown = E.copilot.proposal?.id || ''; showCopilot(); }
  renderCopilot();
  if (graphPanel) syncGraphPanelIfChanged(graphPanel.isOpen());
  if (E.noticeSeq > lastNoticeCount) {
    const fresh = Math.min(E.noticeSeq - lastNoticeCount, E.notices.length);
    for (const n of E.notices.slice(-fresh)) {
      // The log is finalized immediately after the error notice. Keep its recovery object,
      // not a lookup into whatever chat happens to be selected when the notice is clicked.
      const rs = E.campaign()?.recoveryState;
      const isTurn = n.level === 'error' && E.isBusy() && rs && rs.status !== 'ok' && E.status.phase === 'error';
      const shown=isBlind()?(n.level==='error'?'操作未完成，请查看运行与排错。':n.level==='warn'?'本局有提醒，请查看运行状态。':'本局进度已更新。'):n.text;
      toast(n.level === 'warn' ? 'warning' : n.level, shown, isTurn ? () => diagnosticReport(rs) : undefined);
    }
  }
  lastNoticeCount = E.noticeSeq;
  void NS;
}
