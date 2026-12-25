// M30 Formal Four-Zone Unified Console (`#ce-unified-console`)
// Implements `worldloom_ui_redesign_tree_v3.1.md` Section 11 under Scheme A + Scheme 1:
// - Four zones: `本局` (`play`), `世界资料` (`world`), `运行与排错` (`ops`), `设置` (`settings`)
// - Desktop top navigation bar (>760px) & Mobile fixed bottom 4-tab bar (<=760px)
// - Progressive L1 3-line -> 6-question expandable rescue cards (calm green banner when healthy)
// - Scheme A inheritance clarity (`跟随全局默认` vs `本局独立自定义` + verified 1-click `恢复跟随全局`)
// - Every open write/maintenance action routes through the exact target-pinned & read-back-verified M30.1a pipelines
// - Features gated on unfinished M30.1b / M30.1c / M30.3 / M30.4 are explicitly marked read-only/deferred (zero fake buttons)
// - Zero browser storage (`localStorage` / `indexedDB`) and zero continuous background timers.

import {
  LIVING_WORLD_MODES,
  NARRATIVE_PACINGS,
  formatTick,
  formatUsd,
  labelForError,
  normalizeLivingWorldMode,
  normalizeMindSource,
  normalizePacing,
  type CanonEngine,
  type HardAnchorPolicy,
  type LivingWorldMode,
  type MindSourceMode,
  type NarrativePacing,
} from '../../core';
import type { LibraryEntry } from './library';
import { normalizeLivingMode, type LivingMode } from './living-impulse';
import type { StSettings } from './settings';
import type { StHost } from './st';
import { taskPresetSummary } from './task-preset-ui';
import { getVectorPreset, normalizeVectorSettings } from './vector-config';

const HARD_ANCHOR_POLICIES: readonly HardAnchorPolicy[] = ['causal', 'strict', 'sandbox'];
function normalizeHardAnchorPolicy(v: unknown): HardAnchorPolicy {
  return v === 'strict' || v === 'sandbox' ? v : 'causal';
}

export type UnifiedConsoleTab = 'play' | 'world' | 'ops' | 'settings';

export interface UnifiedConsoleDeps {
  engine: () => CanonEngine;
  host: () => StHost;
  getSettings: () => StSettings;
  saveHostSettings: () => void;
  applyLocalSettings: () => void;
  syncHostTheme: () => 'light' | 'dark';
  isWriter: () => boolean;
  isGroupChat: () => boolean;
  isNoCharacterChatOpen: () => boolean;
  characterDisplayName: () => string;
  activeWorldProfileSummary: () => { hasCard: boolean; name: string; isCustom: boolean; count: number };
  listPackLibrary: () => LibraryEntry[];
  profileSelectOptions: (selectedId: string) => { html: string; validIds: Set<string> };
  overviewEnabled: () => boolean;
  toggleOverview: () => void;
  livingWorldUnreadCount: () => number;
  topicBlockCount: () => number;
  monitorNeedsAttention: () => boolean;
  toast: (level: 'info' | 'warning' | 'error', msg: string) => void;
  reportError: (action: string, err: unknown) => void;
  refreshAllUi: () => void;
  // Real verified feature & modal openers (Unified Console closes cleanly before opening secondary modal when needed)
  openGraph: (panel?: 'overview' | 'pulses' | 'map') => void;
  openInspector: (decisionsTab?: boolean) => void;
  openAssets: () => void;
  openAiWorkshop: () => void;
  openLeap: (tab: 'future' | 'rewind' | 'loop') => void;
  openOriginalOrder: () => void;
  openPlayerIdentity: () => void;
  openAtlas: () => void;
  openStudio: () => void;
  openConvergence: () => void;
  openLoreManager: () => void;
  openCardBridge: () => void;
  openWorldProfiles: () => void;
  openChatOnlyBind: () => void;
  openGuide: () => void;
  openCheckup: () => void;
  openMonitor: () => void;
  openDiagnosticReport: () => void;
  openMemoryRecall: () => void;
  openVectorRecall: () => void;
  openTaskPreset: () => void;
  openPromptsCenter: () => void;
  openLegacyFullSettings: () => void;
  // Pinned & verified save-safety operations
  triggerFilePicker: (mode: 'enable' | 'import' | 'update') => void;
  runLibraryPackAction: (index: number, mode: 'lib-enable' | 'lib-update' | 'lib-view' | 'lib-del') => Promise<void>;
  runPauseResume: () => Promise<void>;
  openBackupExport: () => void;
  openUnsavedEmergency: () => void;
  openRescueWizard: () => void;
  openRollbackModal: () => void;
  runRecheckPack: () => Promise<void>;
  runManualRebuild: () => Promise<void>;
  runRetryTurn: () => Promise<void>;
  runAdoptTakeover: (scope: 'latest' | 'recent') => Promise<void>;
  runGotoConflict: () => void;
  runUnifiedUnbind: () => Promise<void>;
}

interface RescueDescriptor {
  severity: 'danger' | 'warn';
  badgeZh: string;
  titleZh: string;
  lineWhatZh: string;
  lineSafeZh: string;
  lineActionZh: string;
  sixQuestions: [string, string, string, string, string, string];
  actionsHtml: string;
}

const PACING_LABELS: Record<NarrativePacing, { zh: string; desc: string }> = {
  slow: { zh: '慢节奏日常', desc: '细腻展开当前一幕对话与细节，不催促跨天推进' },
  episodic: { zh: '自然单元剧', desc: '兼顾现场互动与事件推进，一幕结束后自然过渡' },
  chapter: { zh: '大章快推进', desc: '适度加快过场衔接，更快抵达关键剧情节点' },
};

const LW_LABELS: Record<LivingWorldMode, { zh: string; desc: string }> = {
  auto: { zh: '随剧情自动演化', desc: '时间推进达到阈值时自动生成场外风闻与熟人动态' },
  manual: { zh: '仅手动触发演化', desc: '平时 0 额外调用，只在你点击「立即演化一拍」时运行' },
  off: { zh: '完全关闭活世界', desc: '不生成场外风闻与熟人动态，保持最低调用开销' },
};

const ANCHOR_LABELS: Record<HardAnchorPolicy, { zh: string; desc: string }> = {
  causal: { zh: '因果顺应演化（默认）', desc: '尊重玩家蝴蝶效应，前提瓦解的原著节点自然改写' },
  strict: { zh: '严格守护原著主线', desc: '优先把偏离的因果重新引回必达主线节点（HARD）' },
  sandbox: { zh: '完全自由沙盒', desc: '不再主动向原著必达节点收束，完全顺从当前局走向' },
};

function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]!));
}

let activeTab: UnifiedConsoleTab = 'play';
let consoleDeps: UnifiedConsoleDeps | null = null;
let foldOpenState: Record<string, boolean> = {
  playTuning: false,
  saveMaint: true,
  rescueSixQ: false,
  advSettings: false,
};

export function initUnifiedConsole(deps: UnifiedConsoleDeps): void {
  consoleDeps = deps;
}

export function isUnifiedConsoleOpen(): boolean {
  const dlg = typeof document !== 'undefined'
    ? (document.getElementById('ce-unified-console') as HTMLDialogElement | null)
    : null;
  return Boolean(dlg && (dlg.open || dlg.getAttribute?.('open') !== null));
}

export function closeUnifiedConsole(): void {
  if (typeof document === 'undefined') return;
  const dlg = document.getElementById('ce-unified-console') as HTMLDialogElement | null;
  if (!dlg) return;
  try {
    if (dlg.open && typeof dlg.close === 'function') dlg.close();
  } catch { /* ignore in stub DOM */ }
  dlg.removeAttribute?.('open');
  dlg.remove();
}

export function refreshUnifiedConsoleIfOpen(): void {
  if (!isUnifiedConsoleOpen() || !consoleDeps) return;
  const dlg = document.getElementById('ce-unified-console') as HTMLDialogElement | null;
  if (dlg) renderUnifiedConsoleDom(dlg, consoleDeps);
}

export function openUnifiedConsole(tab?: UnifiedConsoleTab): HTMLDialogElement | null {
  if (typeof document === 'undefined' || !consoleDeps) return null;
  consoleDeps.syncHostTheme();

  if (tab) {
    activeTab = tab;
  } else {
    const E = consoleDeps.engine();
    const camp = E.campaign();
    if (consoleDeps.isNoCharacterChatOpen() || consoleDeps.isGroupChat()) {
      activeTab = 'play';
    } else if (!camp) {
      activeTab = consoleDeps.getSettings().taskProfileId ? 'play' : 'play';
    } else {
      activeTab = 'play';
    }
  }

  let dlg = document.getElementById('ce-unified-console') as HTMLDialogElement | null;
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'ce-unified-console';
    dlg.className = 'ce-ucon-dialog';
    dlg.setAttribute('aria-label', '世界织机主控台');
    dlg.addEventListener('cancel', (ev) => {
      ev.preventDefault?.();
      closeUnifiedConsole();
    });
    dlg.addEventListener('click', (ev) => {
      if (ev.target === dlg) {
        closeUnifiedConsole();
        return;
      }
      if (consoleDeps) return handleUnifiedConsoleClick(ev, consoleDeps);
    });
    dlg.addEventListener('change', (ev) => {
      if (consoleDeps) return handleUnifiedConsoleChange(ev, consoleDeps);
    });
    dlg.addEventListener('toggle', (ev) => {
      const det = ev.target as HTMLDetailsElement | null;
      if (det && det.tagName === 'DETAILS' && det.dataset.uconFold) {
        foldOpenState[det.dataset.uconFold] = det.open;
      }
    }, true);
    document.body.appendChild(dlg);
  }

  renderUnifiedConsoleDom(dlg, consoleDeps);

  if (!dlg.open) {
    if (typeof dlg.showModal === 'function') {
      try { dlg.showModal(); } catch { dlg.setAttribute('open', ''); }
    } else {
      dlg.setAttribute('open', '');
    }
  }
  return dlg;
}

function buildRescueDescriptor(deps: UnifiedConsoleDeps): RescueDescriptor | null {
  const E = deps.engine();
  const camp = E.campaign();
  if (!camp) return null;

  const st = E.status;
  const busy = E.isBusy() || Boolean(st.canCancel) || st.phase === 'reconciling';
  if (busy) return null;

  const lockOk = deps.isWriter();
  const pendingUnbind = Boolean(E.hasPendingUnbindVerification?.());
  const isUnsaved = camp.recoveryState?.status === 'unsaved' && !pendingUnbind;
  const isConflict = camp.recoveryState?.status === 'conflict';
  const isPendingBackfill = st.errorKind === 'pending_backfill' || camp.recoveryState?.errorKind === 'pending_backfill';
  const packTransient = Boolean(E.packTransientError?.());
  const packMissing = Boolean(E.packMissing?.());
  const packOutdated = Boolean(E.packOutdated?.());
  const packAnomaly = Boolean(E.packContentAnomaly?.());
  const hasTurnError = st.phase === 'error' || camp.recoveryState?.status === 'error';

  // 1. Highest priority: Unknown-outcome unbind guard (Fixes 06)
  if (pendingUnbind) {
    return {
      severity: 'danger',
      badgeZh: '解绑结果待核实 · 普通写入已锁定',
      titleZh: '上一次「解除绑定」已发出，但尚未收到服务器读回确认',
      lineWhatZh: '发生了什么：解绑保存请求已发往酒馆服务器，但读回校验超时或中断，暂时无法断定服务器是否已完成解绑。',
      lineSafeZh: '会丢进度吗：聊天正文完好无损；为防止把旧绑定重新写回已经解绑的存档，系统已自动暂停本局普通设置写入。',
      lineActionZh: '现在点哪里：请先点下方「只读核实解绑状态」（0 写入 · 0 费用），核实清楚后会自动清理或恢复。',
      sixQuestions: [
        '解绑请求已发送给服务器，但网络读回验证未完成，处于「已发送但结果未知」保护态。',
        '不会丢聊天正文，也不会产生任何模型费用（0 调用）。',
        '如果此时贸然修改本局设置，可能会把内存里的旧绑定重新写回已经解绑的聊天文件，造成假解绑复活。',
        '点击「只读核实解绑状态（0 写入）」，只读读取一次服务器文件确认真实结果。',
        '如果当前网络仍未恢复，也可先点击「抢救未保存正文」留存本机副本，待网络恢复后再核实或刷新页面。',
        '当顶部状态恢复为「本局未启用」或正常「已启用」且本提示卡消失时，即代表已彻底对齐。',
      ],
      actionsHtml: `
        <button type="button" class="ce-ucon-btn primary" data-ucon-act="verify-unbind">🔍 只读核实解绑状态（🟢 0 写入 · 0 费用）</button>
        <button type="button" class="ce-ucon-btn" data-ucon-act="emergency-export">🛟 抢救未保存正文（本机副本）</button>
      `,
    };
  }

  // 2. Composite / Unsaved / Read-only Lost-Lock protection (Fixes 01-04, 08)
  if (isUnsaved || !lockOk) {
    const both = isUnsaved && !lockOk;
    const reasonText = camp.recoveryState?.reason || st.message || '当前标签页与服务器存档状态尚未同步';
    return {
      severity: 'danger',
      badgeZh: both ? '复合风险：未保存更改 + 失去写入锁' : isUnsaved ? '存档尚未确认落盘' : '当前标签页为只读模式',
      titleZh: both
        ? '本页有尚未确认保存的内容，且另一窗口或设备正在管理本局存档'
        : isUnsaved
          ? '刚才的存档写入未能通过服务器读回确认'
          : '检测到另一浏览器标签页正在占用本局存档（本页只读保护中）',
      lineWhatZh: `发生了什么：${reasonText.slice(0, 140)}`,
      lineSafeZh: '会丢进度吗：当前屏幕上的正文仍在，但请勿直接刷新，也切勿点击酒馆原生「保存检查点」（会连带把旧聊天写回覆盖新进度）！',
      lineActionZh: '现在点哪里：请先点「抢救未保存正文」复制或下载本机应急副本，确认妥善保存后再刷新或重试。',
      sixQuestions: [
        both
          ? '本页既有未确认落盘的内容，同时另一标签页接管了写入锁，属于双设备/双窗口复合冲突。'
          : isUnsaved
            ? '保存请求未发出、报错或服务器读回的内容与预期不一致，系统拒绝假报成功。'
            : '同一存档在多个标签页打开时，仅主标签页拥有写入权，本页已自动转为只读防串档。',
        '不会产生任何模型费用；只要在刷新前先导出应急副本或复制正文，你刚写的回复就不会丢失。',
        '为防止旧页面覆盖另一端的新进度，所有会改写当前聊天文件的按钮已暂时锁定。酒馆原生的「保存检查点」会顺带保存原聊天，因此冲突时绝对不能点它。',
        '点击「抢救未保存正文（本机优先 · 0 默认上传）」，把当前草稿与最新楼层保存到本机或剪贴板。',
        lockOk && isUnsaved
          ? '如果你确认只有这一台设备在玩、只是刚才网络抖动，保住正文后可点击「重新尝试保存或重试」。'
          : '保住正文后，切回拥有写入权的主标签页继续游玩，或勾选已保存确认后安全刷新本页。',
        '应急弹窗确认解锁并刷新/重试成功后，存档状态会显示「已读回确认」，本红色急救卡自动消失。',
      ],
      actionsHtml: `
        <button type="button" class="ce-ucon-btn primary" data-ucon-act="emergency-export">🛟 抢救未保存正文（🟢 本机优先 · 0 默认上传）</button>
        ${lockOk && isUnsaved ? '<button type="button" class="ce-ucon-btn" data-ucon-act="retry">🔄 重试确认保存</button>' : ''}
        <button type="button" class="ce-ucon-btn subtle" data-ucon-act="diagnostic">📋 查看诊断报告</button>
      `,
    };
  }

  // 3. Pack transient network / auth failure (10-state pack classification: never suggest replacing pack!)
  if (packTransient) {
    return {
      severity: 'warn',
      badgeZh: '资料包临时连接故障',
      titleZh: '世界资料包暂时无法读取（网络波动、超时或登录会话过期）',
      lineWhatZh: `发生了什么：${(st.message || '读取酒馆账号文件区中的资料包时遇到临时网络或登录异常').slice(0, 140)}`,
      lineSafeZh: '会丢进度吗：不会！这只是临时读取故障，你的资料库索引与本局存档均已原样保留，绝不会误判成资料包丢失。',
      lineActionZh: '现在点哪里：先确认酒馆服务连接或登录状态恢复正常，再点「重新检查资料包连接」（无需替换资料包）。',
      sixQuestions: [
        '浏览器读取 user/files 中的历史资料包时遇到了离线、超时、网关错误或登录过期页（HTML 登录拦截）。',
        '0 模型调用、0 数据删改，原有资料包缓存与本局人物关系完好无损。',
        '临时故障期间禁止替换资料包或解绑，避免在断网时误把正常存档改成别的资料包。',
        '恢复网络或重新登录酒馆后，点击「重新检查资料包连接（0 费用）」。',
        '若你想先停用插件纯聊天，也可以点击「暂停本局」（暂停操作支持离线安全保存）。',
        '连接恢复并校验通过后，资料包状态会立即恢复为「已就绪」。',
      ],
      actionsHtml: `
        <button type="button" class="ce-ucon-btn primary" data-ucon-act="recheck-pack">🔄 重新检查资料包连接（🟢 0 费用）</button>
        <button type="button" class="ce-ucon-btn" data-ucon-act="toggle">${camp.enabled ? '⏸ 暂停本局' : '▶ 恢复本局'}</button>
      `,
    };
  }

  // 4. Permanent pack missing / corrupted / outdated -> 3-path Rescue Wizard!
  if (packMissing || packOutdated || packAnomaly) {
    const kindLabel = packOutdated ? '资料包格式版本过旧' : packAnomaly ? '资料包文件损坏或哈希不匹配' : '找不到本局绑定的原资料包文件';
    return {
      severity: 'warn',
      badgeZh: kindLabel,
      titleZh: `${kindLabel}，需要先接回资料包或安全转换后才能继续推演`,
      lineWhatZh: `发生了什么：${(E.packOutdated() || st.message || '当前账号文件区中未找到本局绑定的 .canon.json 资料包').slice(0, 150)}`,
      lineSafeZh: '会丢进度吗：本局已记录的世界事件、人物关系、手动设定与随身资产都安全保存在聊天存档里，不会陷入备份死循环。',
      lineActionZh: '现在点哪里：点击「打开抢救与恢复向导」，支持找回原包、核对碰撞后换新版包、或转为纯聊天自由世界（导出的备份会自动切换为残余抢救包）。',
      sixQuestions: [
        `系统在只读核对时确认：${kindLabel}（非临时断网）。`,
        '抢救向导与导出抢救包全程 0 自动模型调用，不会静默扣费，也不会因为缺原包而卡死备份。',
        '缺少原资料包定义时，引擎无法核对原著事件编号，因此暂停了依赖原包的自动推演与重建。',
        '点击「打开抢救与恢复向导（3 条安全路径）」，先一键导出残余抢救包，再选找回同包 / 换替代包 / 转纯聊天档。',
        '如果你手头就有完全相同的原 .canon.json 文件，也可点「选择本地原资料包重新接回」。',
        '向导执行完成并通过服务器读回校验后，会自动保留一份可一键回退的抢救前快照。',
      ],
      actionsHtml: `
        <button type="button" class="ce-ucon-btn primary" data-ucon-act="rescue-wizard">🧭 打开抢救与恢复向导（🟢 3 条路径 · 0 自动调用）</button>
        <button type="button" class="ce-ucon-btn" data-ucon-act="update">📂 选择原资料包重新接回</button>
        <button type="button" class="ce-ucon-btn subtle" data-ucon-act="export">📦 导出残余抢救包</button>
      `,
    };
  }

  // 5. Pending historical backfill guard (`pending_backfill`)
  if (isPendingBackfill) {
    const cnt = st.pendingBackfillCount;
    return {
      severity: 'warn',
      badgeZh: `待处理差异${typeof cnt === 'number' && cnt > 0 ? ` · ${cnt} 楼` : ''}`,
      titleZh: '检测到尚未解析的历史差异楼层，已自动停在保护态（0 自动扣费）',
      lineWhatZh: `发生了什么：${(camp.recoveryState?.reason || st.message || '恢复、导入或编辑后存在尚未解析的聊天楼层').slice(0, 150)}`,
      lineSafeZh: '会丢进度吗：聊天原文一字未改，系统已拦截后台自动补读，绝不在未获你同意前悄悄调模型扣费。',
      lineActionZh: '现在点哪里：想 0 费用立刻从当前楼继续玩可点「从最新起跑」；想让引擎补读近期剧情可点「仅补最近 20 楼」或「继续补全」。',
      sixQuestions: [
        '当前聊天中有一段新增、修改或导入后的差异消息尚未经过世界织机后台提取。',
        '停在本提示卡期间为 0 模型调用；只有你主动点击橙色补读按钮才会调用分析模型。',
        '为了防止几百楼老存档或暂停期积累的消息在恢复瞬间自动连跑几十次 API，系统强制先交由你拍板。',
        '若只想接着最新消息往下聊，点「从最新起跑（0 调用）」；若需要近期上下文因果，点「仅补最近 20 楼」。',
        '注意：对于已运行过很久的存档，选择「从最新起跑」会把未解析楼层标为跳过基线（M30.1b 正在进一步细化老存档局部跳过与精确费用区间展示，建议操作前先导出一次插件备份）。',
        '选定任一方式并保存确认后，状态会回到「已就绪」，即可正常发送下一句回复。',
      ],
      actionsHtml: `
        <button type="button" class="ce-ucon-btn primary" data-ucon-act="adopt-latest">🟢 从最新起跑（0 模型调用）</button>
        <button type="button" class="ce-ucon-btn" data-ucon-act="adopt-recent">🟠 仅补最近 20 楼</button>
        <button type="button" class="ce-ucon-btn" data-ucon-act="retry">🟠 继续补全旧楼层</button>
        <button type="button" class="ce-ucon-btn subtle" data-ucon-act="export">📦 先导出备份</button>
      `,
    };
  }

  // 6. Editorial conflict
  if (isConflict) {
    return {
      severity: 'warn',
      badgeZh: '历史消息冲突',
      titleZh: '修改过的旧楼层与后续已记录的剧情因果发生冲突',
      lineWhatZh: `发生了什么：${(camp.recoveryState?.reason || '某条历史回复与之前确立的事实不一致').slice(0, 150)}`,
      lineSafeZh: '会丢进度吗：不会自动删改你的任何聊天消息，当前只是暂停自动推演等你确认以哪边为准。',
      lineActionZh: '现在点哪里：可点击「定位到冲突楼层」查看对应消息，或打开「AI 剧情工作台 / 诊断详情」核对处理。',
      sixQuestions: [
        '你编辑、切换候选（swipe）或回退了前面的消息，导致后面某层已确认的记录与新前缀矛盾。',
        '暂停期间 0 模型调用、0 正文删改。',
        '在因果矛盾解除前继续生成新回复会导致记忆账本前后打架，因此引擎先停下提醒你。',
        '点击「定位冲突楼层」跳转到该消息检查，或点「手动核对并重建记录」按最新正文重算。',
        '也可先「导出插件备份」，再通过「AI 剧情工作台」手动修正人物关系或状态设定。',
        '冲突解决后状态恢复为「已就绪」。',
      ],
      actionsHtml: `
        <button type="button" class="ce-ucon-btn primary" data-ucon-act="goto-conflict">📍 定位到冲突楼层</button>
        <button type="button" class="ce-ucon-btn" data-ucon-act="diagnostic">📋 查看冲突详情</button>
        <button type="button" class="ce-ucon-btn subtle" data-ucon-act="export">📦 导出当前备份</button>
      `,
    };
  }

  // 7. Generic turn / provider error
  if (hasTurnError) {
    const errTitle = labelForError(camp.recoveryState?.errorKind || st.errorKind || '');
    return {
      severity: 'warn',
      badgeZh: errTitle || '运行异常需留意',
      titleZh: `上一轮处理未完成：${errTitle || '请检查模型连接或诊断信息'}`,
      lineWhatZh: `发生了什么：${(camp.recoveryState?.reason || st.message || '模型请求超时、被拒或返回格式异常').slice(0, 150)}`,
      lineSafeZh: '会丢进度吗：已确认保存的历史回合与账本均完好保留，未通过校验的半截草稿没有污染存档。',
      lineActionZh: '现在点哪里：可点击「查看脱敏诊断报告」核对原因（如连接报错或上下文超限），排除后点「重试本轮」。',
      sixQuestions: [
        `上一轮在模型调用或校验阶段停止（错误类型：${camp.recoveryState?.errorKind || st.errorKind || '未知'}）。`,
        '之前已落盘的楼层不受影响；重新点击「重试本轮」会发起新的模型请求。',
        '常见原因包括 API 密钥/令牌过期、模型被拒（可在「设置 → 后台分析前置预设」开启输入防护）或预设过长。',
        '先点「查看脱敏诊断报告」看具体卡在哪一步，再决定是调整连接预设还是直接「重试本轮」。',
        '若暂时不想启用推演，也可点「暂停本局」先用原生酒馆正常聊天。',
        '下一轮正常生成或重试通过后，本提示卡自动清除。',
      ],
      actionsHtml: `
        <button type="button" class="ce-ucon-btn primary" data-ucon-act="diagnostic">📋 查看脱敏诊断报告（🟢 0 费用）</button>
        <button type="button" class="ce-ucon-btn" data-ucon-act="retry">🟠 重试上一轮</button>
        <button type="button" class="ce-ucon-btn subtle" data-ucon-act="task-preset">🛡 配置输入防护预设</button>
      `,
    };
  }

  return null;
}

function renderRescueCardHtml(rescue: RescueDescriptor): string {
  const isOpen = Boolean(foldOpenState.rescueSixQ);
  return `<section class="ce-ucon-card ${rescue.severity === 'danger' ? 'is-danger' : 'is-warn'}" data-ucon-rescue>
    <div class="ce-ucon-card-head">
      <h3 class="ce-ucon-card-title">⚠️ ${esc(rescue.titleZh)}</h3>
      <span class="ce-ucon-tag ${rescue.severity === 'danger' ? 'is-danger' : 'is-warn'}">${esc(rescue.badgeZh)}</span>
    </div>
    <div class="ce-ucon-rescue-lines">
      <p class="ce-ucon-p"><strong>①</strong> ${esc(rescue.lineWhatZh)}</p>
      <p class="ce-ucon-p"><strong>②</strong> ${esc(rescue.lineSafeZh)}</p>
      <p class="ce-ucon-p"><strong>③</strong> ${esc(rescue.lineActionZh)}</p>
    </div>
    <div class="ce-ucon-actions">${rescue.actionsHtml}</div>
    <details class="ce-ucon-fold is-inner" data-ucon-fold="rescueSixQ"${isOpen ? ' open' : ''}>
      <summary>展开完整六问说明（原因、费用、风险与恢复标准）</summary>
      <div class="ce-ucon-fold-body">
        <ul class="ce-ucon-sixq">
          <li><strong>1. 具体发生了什么？</strong> ${esc(rescue.sixQuestions[0])}</li>
          <li><strong>2. 会丢存档或产生额外费用吗？</strong> ${esc(rescue.sixQuestions[1])}</li>
          <li><strong>3. 为什么有些操作被拦住了？</strong> ${esc(rescue.sixQuestions[2])}</li>
          <li><strong>4. 现在最推荐点哪里？</strong> ${esc(rescue.sixQuestions[3])}</li>
          <li><strong>5. 还有什么备选办法？</strong> ${esc(rescue.sixQuestions[4])}</li>
          <li><strong>6. 怎么确认已经彻底恢复？</strong> ${esc(rescue.sixQuestions[5])}</li>
        </ul>
      </div>
    </details>
  </section>`;
}

function renderPlayZoneHtml(deps: UnifiedConsoleDeps, rescue: RescueDescriptor | null): string {
  const E = deps.engine();
  const s = deps.getSettings();
  const camp = E.campaign();

  if (deps.isGroupChat()) {
    return `<section class="ce-ucon-card is-warn">
      <div class="ce-ucon-card-head">
        <h3 class="ce-ucon-card-title">当前处于多角色群聊（Group Chat）</h3>
        <span class="ce-ucon-tag is-warn">暂不支持群聊绑定</span>
      </div>
      <p class="ce-ucon-p">世界织机支持任意单张角色卡（包括内置几十位 NPC 的大型世界卡、模拟器卡与多时期卡），暂不支持酒馆多卡群聊模式。请切换到任意单人角色卡对话即可使用完整功能；全局连接与预设仍可在「设置」分区提前配好。</p>
    </section>`;
  }

  if (deps.isNoCharacterChatOpen()) {
    return `<section class="ce-ucon-card is-emphasis">
      <div class="ce-ucon-card-head">
        <h3 class="ce-ucon-card-title">尚未打开角色卡对话</h3>
        <span class="ce-ucon-tag">${s.taskProfileId ? '🟢 分析连接已配好' : '🟡 建议先配分析连接'}</span>
      </div>
      <p class="ce-ucon-p">请先在酒馆打开一张单人角色卡的聊天窗口，再回来启用本局世界织机。你现在可以先去「设置」选好后台分析模型连接，或去「世界资料」用小说工坊准备资料包。</p>
      <div class="ce-ucon-actions">
        <button type="button" class="ce-ucon-btn primary" data-ucon-switch-tab="settings">⚙ 前往配置分析连接</button>
        <button type="button" class="ce-ucon-btn" data-ucon-act="studio">✍️ 打开小说与世界线工坊</button>
        <button type="button" class="ce-ucon-btn subtle" data-ucon-act="guide">📘 查看新手引导</button>
      </div>
    </section>`;
  }

  if (!camp) {
    const storyInfo = E.storyMessageSummary();
    const lib = deps.listPackLibrary();
    const wp = deps.activeWorldProfileSummary();
    const hasConn = Boolean(s.taskProfileId);
    return `
      ${rescue ? renderRescueCardHtml(rescue) : ''}
      <section class="ce-ucon-card is-emphasis">
        <div class="ce-ucon-card-head">
          <div>
            <h3 class="ce-ucon-card-title">为当前对话开启世界织机 · ${esc(deps.characterDisplayName())}</h3>
            <div class="ce-ucon-muted">当前聊天共 ${storyInfo.count} 楼剧情消息${wp.hasCard ? ` · 世界观档案：${esc(wp.name)}` : ''}</div>
          </div>
          <span class="ce-ucon-tag ${hasConn ? 'is-free' : 'is-warn'}">${hasConn ? '🟢 分析连接已就绪' : '🟡 待选择分析连接'}</span>
        </div>
        <p class="ce-ucon-p">${hasConn
          ? (storyInfo.count >= 20
            ? `检测到这是一段已有 ${storyInfo.count} 楼的老存档：开启绑定预览时默认选中「仅从最新楼层起跑（0 历史补读调用）」，绝不会一上来自动重跑旧楼扣费。`
            : '分析连接已就绪！如果这张卡带有世界书，推荐先点「解析本卡世界书」生成专属资料包；如果是无世界书自由卡，可直接点「只用聊天快速建档（0 解析费）」立刻开玩。')
          : '第一次使用请先选定一个后台分析模型连接（负责幕后记账与世界演化，不顶替你的正文主模型），选好后即可一键建档开玩。'}</p>
        <div class="ce-ucon-actions">
          ${!hasConn ? '<button type="button" class="ce-ucon-btn primary" data-ucon-switch-tab="settings">⚙ 第 1 步：去选后台分析连接（0 费用）</button>' : ''}
          <button type="button" class="ce-ucon-btn ${hasConn ? 'primary' : ''}" data-ucon-act="atlas">📖 解析本卡世界书开局</button>
          <button type="button" class="ce-ucon-btn" data-ucon-act="chat-only-bind">⚡ 只用聊天快速建档（🟢 0 解析费）</button>
          <button type="button" class="ce-ucon-btn" data-ucon-act="enable">📂 选择本地资料包（.json）</button>
          <button type="button" class="ce-ucon-btn" data-ucon-act="import">📥 导入已有插件备份 / 抢救包</button>
        </div>
        ${lib.length > 0 ? `<div class="ce-ucon-note">💡 你的本地资料包库中已有 <b>${lib.length}</b> 份现成历史资料包，也可切到「世界资料」分区一键选用复用（0 解析费）。</div>` : ''}
        <div class="ce-ucon-preview-note">预览说明：M30.3 智能开局向导（15 种角色卡与存档场景自动推荐流）将在下一阶段接入；当前上方全部开局与导入按钮均已接通正式引擎与安全读回校验。</div>
      </section>
    `;
  }

  // Bound campaign (`camp` exists!)
  const lockOk = deps.isWriter();
  const pendingUnbind = Boolean(E.hasPendingUnbindVerification?.());
  const isUnsaved = camp.recoveryState?.status === 'unsaved';
  const packTransient = Boolean(E.packTransientError?.());
  const packInfo = E.packInfo();
  const wp = deps.activeWorldProfileSummary();
  const spoilersOn = Boolean(camp.uiPreferences?.spoilers);
  const nsfwOn = Boolean(E.nsfwMode?.() ?? camp.nsfwMode);
  const busy = E.isBusy() || Boolean(E.status.canCancel) || E.status.phase === 'reconciling';

  const curNow = camp.enabled && E.current
    ? (E.storyNow() ?? E.current.replay.state.clock.lo)
    : camp.binding.startTick;
  const clockLabel = formatTick(curNow, camp.binding.originDate);
  const storySummary = E.storyMessageSummary();
  const examinedFloors = camp.manifest.length;

  // Strictly blind-safe scene location & present characters (only read from `inspector(false)`!)
  const blindInsp = camp.enabled && E.current ? E.inspector(false) : null;
  const presentNames: string[] = [];
  let placeLabel = '未记录具体地点（随剧情自动提取）';
  if (blindInsp && E.current) {
    const lastGm = [...E.current.replay.applied].reverse().find((a) => a.interp.role === 'gm' && !a.interp.flashback)?.interp;
    if (lastGm?.places?.length) {
      const resolvedPlaces = lastGm.places
        .map((pid) => E.current?.index.entityName(pid) || '')
        .filter(Boolean);
      if (resolvedPlaces.length) placeLabel = resolvedPlaces.join(' · ');
    }
    if (lastGm?.present?.length) {
      for (const eid of lastGm.present) {
        const ename = E.current.index.entityName(eid);
        if (ename) presentNames.push(ename);
      }
    }
  }

  const lwMode = normalizeLivingWorldMode(E.livingWorldMode?.() ?? camp.livingWorldMode ?? s.livingWorldMode);
  const lwUnread = camp.enabled && !nsfwOn && lwMode !== 'off' ? deps.livingWorldUnreadCount() : 0;
  const blockedTopics = camp.enabled ? deps.topicBlockCount() : 0;
  const rollbackInfo = E.checkUpgradeRollback();

  const curPacing = normalizePacing(E.pacing?.() ?? camp.pacing ?? s.narrativePacing);
  const curAnchor = normalizeHardAnchorPolicy(E.hardAnchorPolicy?.() ?? camp.hardAnchorPolicy ?? s.hardAnchorPolicy);
  const hasPacingOv = Boolean(E.hasPacingOverride?.() ?? (camp.pacing !== undefined));
  const hasLwOv = Boolean(E.hasLivingWorldModeOverride?.() ?? (camp.livingWorldMode !== undefined));
  const hasAnchorOv = Boolean(E.hasHardAnchorPolicyOverride?.() ?? (camp.hardAnchorPolicy !== undefined));
  const writeControlsDisabled = !lockOk || pendingUnbind || busy;

  const statusBadgeHtml = !lockOk
    ? '<span class="ce-ucon-tag is-danger">🔒 只读标签页</span>'
    : !camp.enabled
      ? '<span class="ce-ucon-tag is-warn">⏸ 本局已暂停</span>'
      : rescue
        ? `<span class="ce-ucon-tag ${rescue.severity === 'danger' ? 'is-danger' : 'is-warn'}">⚠️ 需留意处理</span>`
        : busy
          ? `<span class="ce-ucon-tag">⏳ ${esc(E.status.message || '正在推演中…')}</span>`
          : nsfwOn
            ? '<span class="ce-ucon-tag">🌙 NSFW 免打扰中</span>'
            : '<span class="ce-ucon-tag is-free">🟢 已启用 · 存档已读回确认</span>';

  const rebuildBlocked = writeControlsDisabled || !camp.enabled || isUnsaved || packTransient || Boolean(E.packMissing?.()) || Boolean(E.packOutdated?.()) || Boolean(E.packContentAnomaly?.());

  return `
    ${rescue ? renderRescueCardHtml(rescue) : ''}

    <!-- 1. 本局实时状态总览卡 -->
    <section class="ce-ucon-card">
      <div class="ce-ucon-card-head">
        <div>
          <h3 class="ce-ucon-card-title">${esc(packInfo?.title || '当前绑定世界')} <small class="ce-ucon-muted">v${esc(camp.packVersion)}</small></h3>
          <div class="ce-ucon-muted">角色卡：${esc(deps.characterDisplayName())}${wp.hasCard ? ` · 世界观档案：<b>${esc(wp.name)}</b>` : ''}</div>
        </div>
        <div class="ce-ucon-tags-row">
          ${statusBadgeHtml}
          <button type="button" class="ce-ucon-tag is-clickable" data-ucon-act="toggle-spoilers" title="盲玩模式默认隐藏未发生主线、暗中盘算与未登场人物剧透">
            ${spoilersOn ? '👁 剧透显示已开（点此回盲玩）' : '🛡 盲玩防剧透保护中'}
          </button>
        </div>
      </div>

      <div class="ce-ucon-kv-grid">
        <div class="ce-ucon-kv">
          <span class="ce-ucon-kv-k">故事时间</span>
          <span class="ce-ucon-kv-v">${esc(clockLabel)}</span>
        </div>
        <div class="ce-ucon-kv">
          <span class="ce-ucon-kv-k">楼层进度</span>
          <span class="ce-ucon-kv-v">已核对 ${examinedFloors} / 共 ${storySummary.count} 楼</span>
        </div>
        <div class="ce-ucon-kv">
          <span class="ce-ucon-kv-k">当前场景地点</span>
          <span class="ce-ucon-kv-v">${esc(placeLabel)}</span>
        </div>
        <div class="ce-ucon-kv">
          <span class="ce-ucon-kv-k">当前在场人物</span>
          <span class="ce-ucon-kv-v">${presentNames.length ? esc(presentNames.slice(0, 6).join('、')) + (presentNames.length > 6 ? ` 等 ${presentNames.length} 人` : '') : '随本轮对话自动识别'}</span>
        </div>
      </div>

      <div class="ce-ucon-actions">
        ${lwUnread > 0
          ? `<button type="button" class="ce-ucon-btn primary sm" data-ucon-act="pulses">📰 有 ${lwUnread} 条新世界风闻动态 · 查看 ›</button>`
          : `<button type="button" class="ce-ucon-btn subtle sm" data-ucon-act="pulses">📰 世界风闻动态（${esc(LW_LABELS[lwMode].zh)}）</button>`}
        ${blockedTopics > 0
          ? `<button type="button" class="ce-ucon-btn sm" data-ucon-act="inspect-decisions">🚫 已屏蔽 ${blockedTopics} 个话题 · 管理</button>`
          : ''}
        ${wp.hasCard
          ? `<button type="button" class="ce-ucon-btn subtle sm" data-ucon-act="world-profiles">🗂 切换世界观档案（${esc(wp.name)}）</button>`
          : ''}
        ${busy && E.status.canCancel !== false
          ? `<button type="button" class="ce-ucon-btn danger sm" data-ucon-act="cancel-op">⏹ 取消当前运行</button>`
          : ''}
      </div>
    </section>

    <!-- 2. 四大常用局内功能直达卡片 -->
    <div class="ce-ucon-grid-4" role="group" aria-label="本局核心查看与助手入口">
      <button type="button" class="ce-ucon-tile" data-ucon-act="graph">
        <span class="ce-ucon-tile-ic">🗺</span>
        <span class="ce-ucon-tile-name">世界线与人物关系</span>
        <span class="ce-ucon-tile-desc">时间轴、因果图、风闻与关系网</span>
      </button>
      <button type="button" class="ce-ucon-tile" data-ucon-act="inspect">
        <span class="ce-ucon-tile-ic">🪪</span>
        <span class="ce-ucon-tile-name">人物状态与事实核查</span>
        <span class="ce-ucon-tile-desc">玩家人设、已知事实、敌对与屏蔽</span>
      </button>
      <button type="button" class="ce-ucon-tile" data-ucon-act="assets">
        <span class="ce-ucon-tile-ic">🎒</span>
        <span class="ce-ucon-tile-name">资产与随身背包</span>
        <span class="ce-ucon-tile-desc">余额、装备物品与收支流水账</span>
      </button>
      <button type="button" class="ce-ucon-tile" data-ucon-act="workshop">
        <span class="ce-ucon-tile-ic">🤖</span>
        <span class="ce-ucon-tile-name">AI 剧情工作台</span>
        <span class="ce-ucon-tile-desc">查剧情、改关系设定（先预览后应用）</span>
      </button>
    </div>

    <!-- 3. 时空与故事进程控制（明确与普通偏好设置分离） -->
    <section class="ce-ucon-card">
      <div class="ce-ucon-card-head">
        <div>
          <h3 class="ce-ucon-card-title">⏳ 时空跳跃与回溯控制</h3>
          <div class="ce-ucon-muted">以下操作会推进或回退故事时间轴（盲玩模式下自动过滤未发生主线剧透，确认前不会自动发消息）</div>
        </div>
        <span class="ce-ucon-tag is-maybe">会改变故事进程</span>
      </div>
      <div class="ce-ucon-actions">
        <button type="button" class="ce-ucon-btn" data-ucon-act="leap-future"${writeControlsDisabled || !camp.enabled ? ' disabled' : ''}>⏩ 未来时间跳跃</button>
        <button type="button" class="ce-ucon-btn" data-ucon-act="leap-rewind"${writeControlsDisabled || !camp.enabled ? ' disabled' : ''}>⏪ 回到过去 / 历史游历</button>
        <button type="button" class="ce-ucon-btn" data-ucon-act="leap-loop"${writeControlsDisabled || !camp.enabled ? ' disabled' : ''}>↻ 安全存档点与死亡回归</button>
        <button type="button" class="ce-ucon-btn subtle" data-ucon-act="original-order"${!camp.enabled ? ' disabled' : ''}>📋 原作顺位参考（含剧透）</button>
      </div>
    </section>

    <!-- 4. 本局玩法微调（方案 A：全局继承 + 本局单独覆盖 + 一键恢复跟随全局） -->
    <details class="ce-ucon-fold" data-ucon-fold="playTuning"${foldOpenState.playTuning ? ' open' : ''}>
      <summary>
        <span>🎛 本局玩法微调（叙事节奏 / 活世界 / 主线收束 / 免打扰）</span>
        <span class="ce-ucon-tag ${hasPacingOv || hasLwOv || hasAnchorOv ? 'is-local' : ''}">${hasPacingOv || hasLwOv || hasAnchorOv ? '含本局自定义' : '全部跟随全局'}</span>
      </summary>
      <div class="ce-ucon-fold-body">
        <div class="ce-ucon-note">方案 A 规则：未单独改过的项会自动跟随「设置 → 全局默认玩法」；一旦在下方修改即变为「本局自定义」，也可随时一键恢复跟随全局（🟢 0 模型调用 · 经读回保存确认）。</div>

        <div class="ce-ucon-setting-row">
          <div class="ce-ucon-setting-info">
            <div class="ce-ucon-setting-title">
              <strong>叙事推进节奏</strong>
              <span class="ce-ucon-tag ${hasPacingOv ? 'is-local' : ''}">${hasPacingOv ? '本局自定义' : `跟随全局（${PACING_LABELS[normalizePacing(s.narrativePacing)].zh}）`}</span>
            </div>
            <span class="ce-ucon-muted">${esc(PACING_LABELS[curPacing].desc)}</span>
          </div>
          <div class="ce-ucon-setting-ctrl">
            <select class="ce-ucon-select" data-ucon-camp-pacing aria-label="本局叙事推进节奏"${writeControlsDisabled ? ' disabled' : ''}>
              ${NARRATIVE_PACINGS.map((p) => `<option value="${p}"${curPacing === p ? ' selected' : ''}>${esc(PACING_LABELS[p].zh)}</option>`).join('')}
            </select>
            <button type="button" class="ce-ucon-btn sm subtle" data-ucon-act="clear-pacing"${!hasPacingOv || writeControlsDisabled ? ' disabled' : ''}>恢复跟随全局</button>
          </div>
        </div>

        <div class="ce-ucon-setting-row">
          <div class="ce-ucon-setting-info">
            <div class="ce-ucon-setting-title">
              <strong>活世界场外演化</strong>
              <span class="ce-ucon-tag ${hasLwOv ? 'is-local' : ''}">${hasLwOv ? '本局自定义' : `跟随全局（${LW_LABELS[normalizeLivingWorldMode(s.livingWorldMode)].zh}）`}</span>
            </div>
            <span class="ce-ucon-muted">${esc(LW_LABELS[lwMode].desc)}</span>
          </div>
          <div class="ce-ucon-setting-ctrl">
            <select class="ce-ucon-select" data-ucon-camp-lw aria-label="本局活世界场外演化"${writeControlsDisabled ? ' disabled' : ''}>
              ${LIVING_WORLD_MODES.map((m) => `<option value="${m}"${lwMode === m ? ' selected' : ''}>${esc(LW_LABELS[m].zh)}</option>`).join('')}
            </select>
            <button type="button" class="ce-ucon-btn sm subtle" data-ucon-act="clear-lw"${!hasLwOv || writeControlsDisabled ? ' disabled' : ''}>恢复跟随全局</button>
          </div>
        </div>

        <div class="ce-ucon-setting-row">
          <div class="ce-ucon-setting-info">
            <div class="ce-ucon-setting-title">
              <strong>原著主线收束策略</strong>
              <span class="ce-ucon-tag ${hasAnchorOv ? 'is-local' : ''}">${hasAnchorOv ? '本局自定义' : `跟随全局（${ANCHOR_LABELS[normalizeHardAnchorPolicy(s.hardAnchorPolicy)].zh}）`}</span>
            </div>
            <span class="ce-ucon-muted">${esc(ANCHOR_LABELS[curAnchor].desc)}</span>
          </div>
          <div class="ce-ucon-setting-ctrl">
            <select class="ce-ucon-select" data-ucon-camp-anchor aria-label="本局原著主线收束策略"${writeControlsDisabled ? ' disabled' : ''}>
              ${HARD_ANCHOR_POLICIES.map((pol) => `<option value="${pol}"${curAnchor === pol ? ' selected' : ''}>${esc(ANCHOR_LABELS[pol].zh)}</option>`).join('')}
            </select>
            <button type="button" class="ce-ucon-btn sm subtle" data-ucon-act="clear-anchor"${!hasAnchorOv || writeControlsDisabled ? ' disabled' : ''}>恢复跟随全局</button>
          </div>
        </div>

        <div class="ce-ucon-setting-row">
          <div class="ce-ucon-setting-info">
            <div class="ce-ucon-setting-title">
              <strong>NSFW 亲密场景免打扰</strong>
              <span class="ce-ucon-tag">${nsfwOn ? '已开启' : '默认关闭'}</span>
            </div>
            <span class="ce-ucon-muted">开启后暂停活世界场外打扰与多余审稿拦截，随时可一键关回（🟢 0 模型调用）</span>
          </div>
          <div class="ce-ucon-setting-ctrl">
            <button type="button" class="ce-ucon-btn sm ${nsfwOn ? 'primary' : ''}" data-ucon-act="toggle-nsfw" aria-pressed="${nsfwOn}"${writeControlsDisabled ? ' disabled' : ''}>
              ${nsfwOn ? '🌙 已开启（点此关闭）' : '开启 NSFW 免打扰'}
            </button>
            <button type="button" class="ce-ucon-btn sm subtle" data-ucon-act="player-identity"${!camp.enabled ? ' disabled' : ''}>🪪 核对玩家同名身份</button>
          </div>
        </div>
        ${camp.workshopSettings ? '<div class="ce-ucon-preview-note">提示：检测到本局含有旧版工作台细项配置（workshopSettings）；深层双层覆盖的合并清理将在 M30.1c 阶段统一开放。</div>' : ''}
      </div>
    </details>

    <!-- 5. 存档与维护（统一目标锁定 + 读回确认 + 备份抢救闭环） -->
    <details class="ce-ucon-fold" data-ucon-fold="saveMaint"${foldOpenState.saveMaint ? ' open' : ''}>
      <summary>
        <span>🛡 存档与维护（暂停 / 备份恢复 / 抢救转换 / 解除绑定）</span>
        <span class="ce-ucon-tag is-free">全部写入经读回校验</span>
      </summary>
      <div class="ce-ucon-fold-body">
        <div class="ce-ucon-note">所有存档维护操作均已接入目标聊天锁定与保存后读回核实：切聊天自动中止防串档，暂停状态下修改同样真实落盘，确认预览绝不静默扣费。</div>
        <div class="ce-ucon-grid-2">
          <div class="ce-ucon-maint-box">
            <strong>日常状态与安全备份</strong>
            <span class="ce-ucon-muted">🟢 全程本地操作 · 0 自动模型调用</span>
            <div class="ce-ucon-actions">
              <button type="button" class="ce-ucon-btn" data-ucon-act="toggle"${writeControlsDisabled ? ' disabled' : ''}>
                ${camp.enabled ? '⏸ 暂停本局世界织机' : '▶ 恢复本局（先做免费只读预检）'}
              </button>
              <button type="button" class="ce-ucon-btn" data-ucon-act="export">📦 导出插件备份（含干跑自检）</button>
              <button type="button" class="ce-ucon-btn" data-ucon-act="import"${writeControlsDisabled ? ' disabled' : ''}>📥 导入备份 / 抢救包（六项只读核对）</button>
              <button type="button" class="ce-ucon-btn" data-ucon-act="emergency-export">🛟 抢救未保存正文（本机优先）</button>
            </div>
          </div>

          <div class="ce-ucon-maint-box">
            <strong>资料包升级、抢救与解绑</strong>
            <span class="ce-ucon-muted">升级或转换前自动保留回退快照；重建可能按需补读</span>
            <div class="ce-ucon-actions">
              <button type="button" class="ce-ucon-btn" data-ucon-act="update"${writeControlsDisabled || packTransient ? ' disabled' : ''}>🔄 更新 / 重新关联资料包</button>
              <button type="button" class="ce-ucon-btn" data-ucon-act="rescue-wizard"${writeControlsDisabled || packTransient ? ' disabled' : ''}>🧭 资料包丢失抢救与转换向导</button>
              ${rollbackInfo.available
                ? `<button type="button" class="ce-ucon-btn" data-ucon-act="rollback-upgrade"${writeControlsDisabled ? ' disabled' : ''}>⏪ 回退上次资料包升级 / 抢救</button>`
                : ''}
              <button type="button" class="ce-ucon-btn" data-ucon-act="rebuild"${rebuildBlocked ? ' disabled' : ''} title="核对聊天并重建记录；若有未解析楼层可能触发模型补读">🔧 核对并重建记录（🟡 可能补读）</button>
              <button type="button" class="ce-ucon-btn danger" data-ucon-act="unbind"${(!lockOk && !pendingUnbind) || packTransient || busy ? ' disabled' : ''}>
                ${pendingUnbind ? '🔍 只读核实解绑状态' : '⛓️‍💥 解除本对话绑定'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </details>
  `;
}

function renderWorldZoneHtml(deps: UnifiedConsoleDeps): string {
  const E = deps.engine();
  const camp = E.campaign();
  const packInfo = E.packInfo();
  const wp = deps.activeWorldProfileSummary();
  const lib = deps.listPackLibrary();
  const lockOk = deps.isWriter();
  const pendingUnbind = Boolean(E.hasPendingUnbindVerification?.());
  const busy = E.isBusy() || Boolean(E.status.canCancel) || E.status.phase === 'reconciling';
  const writeBlocked = !lockOk || pendingUnbind || busy;

  const packCardBody = camp
    ? `<div class="ce-ucon-kv-grid">
        <div class="ce-ucon-kv"><span class="ce-ucon-kv-k">当前绑定资料包</span><span class="ce-ucon-kv-v">${esc(packInfo?.title || '未知')}（<code>${esc(packInfo?.packId || '?')}</code> · v${esc(camp.packVersion)}）</span></div>
        <div class="ce-ucon-kv"><span class="ce-ucon-kv-k">世界观档案</span><span class="ce-ucon-kv-v">${wp.hasCard ? esc(wp.name) : '默认档案'}</span></div>
      </div>
      <div class="ce-ucon-actions">
        ${wp.hasCard ? `<button type="button" class="ce-ucon-btn" data-ucon-act="world-profiles">🗂 管理平行世界观档案</button>` : ''}
        <button type="button" class="ce-ucon-btn" data-ucon-act="recheck-pack">🔄 重新检查资料包连接（🟢 0 费用）</button>
        <button type="button" class="ce-ucon-btn" data-ucon-act="update"${writeBlocked ? ' disabled' : ''}>📂 从本地文件更新 / 重连资料包</button>
      </div>`
    : `<p class="ce-ucon-p">当前对话尚未绑定世界资料包。你可以直接解析当前角色卡的世界书、导入小说正文提取深度世界包、或从下方本地资料包库一键启用。</p>
      <div class="ce-ucon-actions">
        ${wp.hasCard ? `<button type="button" class="ce-ucon-btn" data-ucon-act="world-profiles">🗂 先选世界观档案（当前：${esc(wp.name)}）</button>` : ''}
        <button type="button" class="ce-ucon-btn primary" data-ucon-act="atlas"${deps.isNoCharacterChatOpen() || deps.isGroupChat() ? ' disabled' : ''}>📖 解析当前角色卡世界书</button>
        <button type="button" class="ce-ucon-btn" data-ucon-act="chat-only-bind"${deps.isNoCharacterChatOpen() || deps.isGroupChat() ? ' disabled' : ''}>⚡ 只用聊天快速建档（🟢 0 解析费）</button>
      </div>`;

  const libHtml = lib.length
    ? `<div class="ce-ucon-lib-list">
        ${lib.map((entry, idx) => {
          const isCurrent = camp?.packHash === entry.hash;
          return `<div class="ce-ucon-setting-row">
            <div class="ce-ucon-setting-info">
              <div class="ce-ucon-setting-title">
                <strong>${esc(entry.title)}</strong>
                <span class="ce-ucon-tag ${isCurrent ? 'is-free' : ''}">v${esc(entry.version)}${isCurrent ? ' · 当前本局使用中' : ''}</span>
              </div>
              <span class="ce-ucon-muted">ID: <code>${esc(entry.packId)}</code> · Hash: <code>${esc(entry.hash.slice(0, 10))}</code></span>
            </div>
            <div class="ce-ucon-setting-ctrl">
              <button type="button" class="ce-ucon-btn sm subtle" data-ucon-lib="lib-view" data-ucon-lib-idx="${idx}">预览图谱</button>
              ${camp
                ? `<button type="button" class="ce-ucon-btn sm" data-ucon-lib="lib-update" data-ucon-lib-idx="${idx}"${writeBlocked ? ' disabled' : ''}>${isCurrent ? '重连核对' : '更新到本局'}</button>`
                : `<button type="button" class="ce-ucon-btn sm primary" data-ucon-lib="lib-enable" data-ucon-lib-idx="${idx}"${deps.isNoCharacterChatOpen() || deps.isGroupChat() ? ' disabled' : ''}>用于本局</button>`}
              <button type="button" class="ce-ucon-btn sm danger" data-ucon-lib="lib-del" data-ucon-lib-idx="${idx}">删除</button>
            </div>
          </div>`;
        }).join('')}
      </div>`
    : '<div class="ce-ucon-note">本地资料包库暂无已存作品。通过「世界书解析」或「小说与世界线工坊」生成的 .canon.json 资料包会自动保存在你的酒馆账号中供跨存档复用。</div>';

  return `
    <section class="ce-ucon-card">
      <div class="ce-ucon-card-head">
        <h3 class="ce-ucon-card-title">📚 当前角色卡与世界资料状态</h3>
        <span class="ce-ucon-tag">${camp ? '已绑定资料包' : '尚未绑定'}</span>
      </div>
      ${packCardBody}
    </section>

    <div class="ce-ucon-grid-2" role="group" aria-label="世界资料制作与角色卡适配工具">
      <button type="button" class="ce-ucon-tile" data-ucon-act="atlas"${deps.isNoCharacterChatOpen() || deps.isGroupChat() ? ' disabled' : ''}>
        <span class="ce-ucon-tile-ic">📖</span>
        <span class="ce-ucon-tile-name">世界书解析工作台</span>
        <span class="ce-ucon-tile-desc">把角色卡自带世界书解析为结构化时间线与人物库（支持增量更新）</span>
      </button>
      <button type="button" class="ce-ucon-tile" data-ucon-act="studio">
        <span class="ce-ucon-tile-ic">✍️</span>
        <span class="ce-ucon-tile-name">小说导入与世界线工坊</span>
        <span class="ce-ucon-tile-desc">导入 TXT/MD/DOCX/EPUB/PDF 原著小说分批提取深度母包，或手工编辑资料包</span>
      </button>
      <button type="button" class="ce-ucon-tile" data-ucon-act="convergence">
        <span class="ce-ucon-tile-ic">🌌</span>
        <span class="ce-ucon-tile-name">多世界合成与母世界库</span>
        <span class="ce-ucon-tile-desc">跨作品综漫/无限流母包管理、开局融合与中途并入新世界</span>
      </button>
      <button type="button" class="ce-ucon-tile" data-ucon-act="lore-manager"${deps.isNoCharacterChatOpen() || deps.isGroupChat() ? ' disabled' : ''}>
        <span class="ce-ucon-tile-ic">🔇</span>
        <span class="ce-ucon-tile-name">本局世界书静默屏蔽</span>
        <span class="ce-ucon-tile-desc">只在本局屏蔽已过期或冲突的原书条目，绝不删改你的原世界书文件</span>
      </button>
      <button type="button" class="ce-ucon-tile" data-ucon-act="bridge"${deps.isNoCharacterChatOpen() || deps.isGroupChat() ? ' disabled' : ''}>
        <span class="ce-ucon-tile-ic">🔗</span>
        <span class="ce-ucon-tile-name">角色卡变量桥接中心</span>
        <span class="ce-ucon-tile-desc">对接原卡自带 MVU 状态栏余额、物品与时间，防止两边重复记账</span>
      </button>
      <button type="button" class="ce-ucon-tile" data-ucon-act="world-profiles"${!wp.hasCard ? ' disabled' : ''}>
        <span class="ce-ucon-tile-ic">🗂</span>
        <span class="ce-ucon-tile-name">平行世界观档案管理</span>
        <span class="ce-ucon-tile-desc">同一张多路线/多时期角色卡分设独立世界档案，缓存与资料互不串味</span>
      </button>
    </div>

    <section class="ce-ucon-card">
      <div class="ce-ucon-card-head">
        <h3 class="ce-ucon-card-title">🗄 已保存的世界资料包库（${lib.length}）</h3>
        <span class="ce-ucon-tag is-free">🟢 复用已有包 0 解析费</span>
      </div>
      ${libHtml}
    </section>
  `;
}

function renderOpsZoneHtml(deps: UnifiedConsoleDeps, rescue: RescueDescriptor | null): string {
  const E = deps.engine();
  const camp = E.campaign();
  const tm = E.lastTimings;
  const monWarn = deps.monitorNeedsAttention();

  const healthBanner = rescue
    ? renderRescueCardHtml(rescue)
    : `<section class="ce-ucon-card is-good">
        <div class="ce-ucon-card-head">
          <h3 class="ce-ucon-card-title">✅ 当前运行平稳，无需额外排错</h3>
          <span class="ce-ucon-tag is-free">${camp ? (camp.enabled ? '本局已启用' : '本局已暂停') : '待启用本局'}</span>
        </div>
        <p class="ce-ucon-p">所有存档保存与读回校验正常，没有未保存冲突或待恢复异常。你只有在遇到报错、觉得记忆召回不对劲、或刚接手新卡想做兼容性体检时才需要用到下方工具。</p>
      </section>`;

  const durText = (ms: number) => (ms < 1000 ? `${Math.max(0, Math.round(ms))} ms` : `${(ms / 1000).toFixed(1)} 秒`);
  const timingHtml = tm && tm.steps.length
    ? `<div class="ce-ucon-kv-grid">
        <div class="ce-ucon-kv"><span class="ce-ucon-kv-k">上轮总耗时</span><span class="ce-ucon-kv-v">${esc(durText(tm.totalMs))}（共 ${tm.steps.length} 个阶段）</span></div>
        <div class="ce-ucon-kv"><span class="ce-ucon-kv-k">上轮模型调用与用量</span><span class="ce-ucon-kv-v">${tm.tokens?.calls ?? 0} 次 · ${((tm.tokens?.input || 0) + (tm.tokens?.output || 0)).toLocaleString()} Token${tm.tokens?.costUsd ? ` · ${formatUsd(tm.tokens.costUsd)}` : ''}</span></div>
        <div class="ce-ucon-kv"><span class="ce-ucon-kv-k">缓存复用省费</span><span class="ce-ucon-kv-v">${tm.memo ? `命中 ${tm.memo} 项历史缓存（未重复计费）` : '本轮无复用项'}</span></div>
        <div class="ce-ucon-kv"><span class="ce-ucon-kv-k">正文输出长度</span><span class="ce-ucon-kv-v">${tm.reply ? `${tm.reply.chars} 字${tm.reply.finish === 'length' ? '（⚠️ 达到长度上限被截断）' : ''}` : '—'}</span></div>
      </div>`
    : '<div class="ce-ucon-muted">当前页面尚未运行过完整剧情回合；发送一轮对话后，这里会自动汇总耗时、Token 用量与缓存命中情况。</div>';

  return `
    ${healthBanner}

    <section class="ce-ucon-card">
      <div class="ce-ucon-card-head">
        <h3 class="ce-ucon-card-title">📊 最近一轮运行摘要</h3>
        <button type="button" class="ce-ucon-btn sm" data-ucon-act="monitor">${monWarn ? '⚠️ 查看运行监控（有异常）' : '打开完整运行监控'}</button>
      </div>
      ${timingHtml}
    </section>

    <div class="ce-ucon-grid-2" role="group" aria-label="体检、监控与排错工具">
      <button type="button" class="ce-ucon-tile" data-ucon-act="checkup"${!camp?.enabled ? ' disabled' : ''}>
        <span class="ce-ucon-tile-ic">🩺</span>
        <span class="ce-ucon-tile-name">执行本局一键体检</span>
        <span class="ce-ucon-tile-desc">${camp?.enabled ? '检查正文标签、世界书冲突、玩家身份与数据库同步健康度' : '启用本局后可执行本局体检'}</span>
      </button>
      <button type="button" class="ce-ucon-tile" data-ucon-act="monitor">
        <span class="ce-ucon-tile-ic">📈</span>
        <span class="ce-ucon-tile-name">回合运行监控面板</span>
        <span class="ce-ucon-tile-desc">查看每一步子请求耗时、输入输出 Token 与拦截明细</span>
      </button>
      <button type="button" class="ce-ucon-tile" data-ucon-act="diagnostic">
        <span class="ce-ucon-tile-ic">📋</span>
        <span class="ce-ucon-tile-name">生成 / 复制脱敏诊断报告</span>
        <span class="ce-ucon-tile-desc">自动过滤 API Key 与链接，方便发给开发者排查故障</span>
      </button>
      <button type="button" class="ce-ucon-tile" data-ucon-act="recall">
        <span class="ce-ucon-tile-ic">🧠</span>
        <span class="ce-ucon-tile-name">记忆协作与数据库查验</span>
        <span class="ce-ucon-tile-desc">测试后端记忆库连接、试查事件召回或核对同步状态</span>
      </button>
    </div>

    <section class="ce-ucon-card">
      <div class="ce-ucon-card-head">
        <h3 class="ce-ucon-card-title">🚧 后续阶段待开放能力（预览只读说明）</h3>
        <span class="ce-ucon-tag">未开放 · 不提供假按钮</span>
      </div>
      <div class="ce-ucon-preview-note">
        <strong>1. M30.4 统一后台任务中心：</strong>跨工坊长任务（小说分批提取、世界书大批量解析、历史差异重读）的统一队列、暂停续跑与晚到回执隔离，将在 M30.1b（费用预估契约收口）与 M30.4 阶段正式接入。<br>
        <strong>2. M30.1c 分级清缓存：</strong>按「仅清当前存档分支向量缓存」与「清理整卡共享缓存」严格分级的清理入口，将在 M30.1c 作用域隔离收口后开放（当前可在「设置 → 语义向量召回」查看现有配置）。
      </div>
    </section>
  `;
}

function renderSettingsZoneHtml(deps: UnifiedConsoleDeps): string {
  const E = deps.engine();
  const s = deps.getSettings();
  const busy = E.isBusy() || E.status.phase === 'reconciling';
  const profOpts = deps.profileSelectOptions(s.taskProfileId || '');
  const tp = taskPresetSummary(s.taskPrePrompt);
  const vecCfg = normalizeVectorSettings(s.vectorRecall);
  const vecSummary = vecCfg.enabled
    ? `已开启（${vecCfg.transport === 'host_profile' ? `酒馆预设${vecCfg.model ? ` · ${vecCfg.model}` : ''}` : (vecCfg.model || getVectorPreset(vecCfg.presetId).label)}）`
    : '已关闭（可选增强）';

  const defPacing = normalizePacing(s.narrativePacing);
  const defLw = normalizeLivingWorldMode(s.livingWorldMode);
  const defAnchor = normalizeHardAnchorPolicy(s.hardAnchorPolicy);
  const defLiving: LivingMode = normalizeLivingMode(s.livingMode);
  const mindSrc: MindSourceMode = normalizeMindSource(s.mindSource);
  const ovOn = deps.overviewEnabled();
  const curCamp = E.campaign();
  const curHasPacingOv = Boolean(curCamp && (E.hasPacingOverride?.() ?? (curCamp.pacing !== undefined)));
  const curHasLwOv = Boolean(curCamp && (E.hasLivingWorldModeOverride?.() ?? (curCamp.livingWorldMode !== undefined)));
  const curHasAnchorOv = Boolean(curCamp && (E.hasHardAnchorPolicyOverride?.() ?? (curCamp.hardAnchorPolicy !== undefined)));

  return `
    <!-- 组 1：AI 分析连接与防护预设 -->
    <section class="ce-ucon-card">
      <div class="ce-ucon-card-head">
        <div>
          <h3 class="ce-ucon-card-title">① AI 分析连接与前置防护预设</h3>
          <div class="ce-ucon-muted">用于后台提取事实、人物关系与世界演化，不会替换你酒馆主聊天框的正文模型</div>
        </div>
        <span class="ce-ucon-tag ${s.taskProfileId ? 'is-free' : 'is-warn'}">${s.taskProfileId ? '🟢 已配置连接' : '🟡 使用主聊天连接 / 待选'}</span>
      </div>

      <div class="ce-ucon-setting-row">
        <div class="ce-ucon-setting-info">
          <strong>后台分析专用连接（Connection Profile）</strong>
          <span class="ce-ucon-muted">推荐选择响应快、性价比高的酒馆连接配置；切换连接本身 0 模型调用</span>
        </div>
        <div class="ce-ucon-setting-ctrl">
          <select class="ce-ucon-select" data-ucon-global-set="taskProfileId" aria-label="后台分析专用连接"${busy ? ' disabled' : ''}>
            ${profOpts.html}
          </select>
        </div>
      </div>

      <div class="ce-ucon-setting-row">
        <div class="ce-ucon-setting-info">
          <strong>后台分析前置预设（输入防护 / 防误拒）</strong>
          <span class="ce-ucon-muted">当前状态：<b>${esc(tp.text)}</b> · 支持为后台分析任务附加安全前置提示词，减少模型误拒</span>
        </div>
        <div class="ce-ucon-setting-ctrl">
          <button type="button" class="ce-ucon-btn sm" data-ucon-act="task-preset">🛡 配置前置防护预设</button>
        </div>
      </div>

      <div class="ce-ucon-setting-row">
        <div class="ce-ucon-setting-info">
          <strong>语义向量辅助召回（长存档记忆检索增强）</strong>
          <span class="ce-ucon-muted">当前状态：<b>${esc(vecSummary)}</b></span>
        </div>
        <div class="ce-ucon-setting-ctrl">
          <button type="button" class="ce-ucon-btn sm" data-ucon-act="vector-recall">🔎 配置向量召回</button>
        </div>
      </div>
    </section>

    <!-- 组 2：全局默认玩法（方案 A 继承基准） -->
    <section class="ce-ucon-card">
      <div class="ce-ucon-card-head">
        <div>
          <h3 class="ce-ucon-card-title">② 全局默认玩法（方案 A 继承基准）</h3>
          <div class="ce-ucon-muted">所有新开存档与标记为「跟随全局」的旧存档都会自动继承这里的设置；已设为「本局自定义」的存档保持自身配置不变</div>
        </div>
        <span class="ce-ucon-tag">全局账号生效</span>
      </div>

      <div class="ce-ucon-note">修改前影响说明：调整下方三项全局默认后，所有<b>尚未单独设置过该项的旧存档</b>与<b>今后新开的存档</b>都会立即跟随生效；已在「本局 → 本局玩法微调」单独改成自定义的存档不会被覆盖。</div>

      <div class="ce-ucon-setting-row">
        <div class="ce-ucon-setting-info">
          <div class="ce-ucon-setting-title">
            <strong>全局默认叙事节奏</strong>
            ${curCamp ? `<span class="ce-ucon-tag ${curHasPacingOv ? 'is-local' : 'is-free'}">${curHasPacingOv ? '当前存档：本局自定义（不受影响）' : '当前存档：跟随此项变化'}</span>` : ''}
          </div>
          <span class="ce-ucon-muted">${esc(PACING_LABELS[defPacing].desc)}</span>
        </div>
        <div class="ce-ucon-setting-ctrl">
          <select class="ce-ucon-select" data-ucon-global-set="narrativePacing" aria-label="全局默认叙事节奏">
            ${NARRATIVE_PACINGS.map((p) => `<option value="${p}"${defPacing === p ? ' selected' : ''}>${esc(PACING_LABELS[p].zh)}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="ce-ucon-setting-row">
        <div class="ce-ucon-setting-info">
          <div class="ce-ucon-setting-title">
            <strong>全局默认活世界演化</strong>
            ${curCamp ? `<span class="ce-ucon-tag ${curHasLwOv ? 'is-local' : 'is-free'}">${curHasLwOv ? '当前存档：本局自定义（不受影响）' : '当前存档：跟随此项变化'}</span>` : ''}
          </div>
          <span class="ce-ucon-muted">${esc(LW_LABELS[defLw].desc)}</span>
        </div>
        <div class="ce-ucon-setting-ctrl">
          <select class="ce-ucon-select" data-ucon-global-set="livingWorldMode" aria-label="全局默认活世界演化">
            ${LIVING_WORLD_MODES.map((m) => `<option value="${m}"${defLw === m ? ' selected' : ''}>${esc(LW_LABELS[m].zh)}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="ce-ucon-setting-row">
        <div class="ce-ucon-setting-info">
          <div class="ce-ucon-setting-title">
            <strong>全局默认原著主线收束策略</strong>
            ${curCamp ? `<span class="ce-ucon-tag ${curHasAnchorOv ? 'is-local' : 'is-free'}">${curHasAnchorOv ? '当前存档：本局自定义（不受影响）' : '当前存档：跟随此项变化'}</span>` : ''}
          </div>
          <span class="ce-ucon-muted">${esc(ANCHOR_LABELS[defAnchor].desc)}</span>
        </div>
        <div class="ce-ucon-setting-ctrl">
          <select class="ce-ucon-select" data-ucon-global-set="hardAnchorPolicy" aria-label="全局默认原著主线收束策略">
            ${HARD_ANCHOR_POLICIES.map((pol) => `<option value="${pol}"${defAnchor === pol ? ' selected' : ''}>${esc(ANCHOR_LABELS[pol].zh)}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="ce-ucon-setting-row">
        <div class="ce-ucon-setting-info">
          <strong>角色扮演微调倾向</strong>
          <span class="ce-ucon-muted">默认「顺从配合」不额外干预；「自然活人（实验）」在幕后增加轻微性格主动性，不影响文风预设</span>
        </div>
        <div class="ce-ucon-setting-ctrl">
          <select class="ce-ucon-select" data-ucon-global-set="livingMode" aria-label="角色扮演微调倾向">
            <option value="compliant"${defLiving === 'compliant' ? ' selected' : ''}>顺从配合（默认）</option>
            <option value="natural"${defLiving === 'natural' ? ' selected' : ''}>自然活人（实验）</option>
          </select>
        </div>
      </div>
    </section>

    <!-- 组 3：提示词、正文标签与角色心里话 -->
    <section class="ce-ucon-card">
      <div class="ce-ucon-card-head">
        <div>
          <h3 class="ce-ucon-card-title">③ 提示词、正文标签与角色心里话</h3>
          <div class="ce-ucon-muted">管理各阶段提示词补充规则、预设正文提取标签（如 &lt;content&gt;）及角色心里话生成通道</div>
        </div>
        <button type="button" class="ce-ucon-btn sm" data-ucon-act="prompts">📝 打开提示词与标签中心</button>
      </div>

      <div class="ce-ucon-setting-row">
        <div class="ce-ucon-setting-info">
          <strong>在场角色心里话生成方式</strong>
          <span class="ce-ucon-muted">「随主模型正文一起生成」质量更高且少发一次独立请求；「独立后台模型生成」不改动正文提示词</span>
        </div>
        <div class="ce-ucon-setting-ctrl">
          <select class="ce-ucon-select" data-ucon-global-set="mindSource" aria-label="在场角色心里话生成方式">
            <option value="separate"${mindSrc === 'separate' ? ' selected' : ''}>独立后台分析模型生成</option>
            <option value="story"${mindSrc === 'story' ? ' selected' : ''}>随主模型正文一起生成</option>
          </select>
        </div>
      </div>

      <label class="ce-ucon-check-row">
        <input type="checkbox" data-ucon-global-set="ignoreFirstMessage"${s.ignoreFirstMessage ? ' checked' : ''}>
        <span><strong>不把角色卡第 1 楼开场白算入历史账本</strong>（适合第 1 楼是选单、作者说明或多开场指引的复杂角色卡；注意：切换此项可能触发已启用存档重新核对）</span>
      </label>
    </section>

    <!-- 组 4：界面显示、快捷入口与全部高级参数 -->
    <section class="ce-ucon-card">
      <div class="ce-ucon-card-head">
        <h3 class="ce-ucon-card-title">④ 界面入口、悬浮速览窗与高级细项</h3>
        <span class="ce-ucon-tag">Scheme 1 酒馆原生配色自适应</span>
      </div>

      <div class="ce-ucon-setting-row">
        <div class="ce-ucon-setting-info">
          <strong>局内轻量悬浮速览窗</strong>
          <span class="ce-ucon-muted">在聊天侧边或手机角标轻量查看当前时间、在场人物心里话与风闻提醒（收起后不挡视线）</span>
        </div>
        <div class="ce-ucon-setting-ctrl">
          <button type="button" class="ce-ucon-btn sm ${ovOn ? 'primary' : ''}" data-ucon-act="toggle-overview" aria-pressed="${ovOn}">
            ${ovOn ? '📌 悬浮窗已开启（点此隐藏）' : '开启轻量悬浮窗'}
          </button>
        </div>
      </div>

      <label class="ce-ucon-check-row">
        <input type="checkbox" data-ucon-global-set="showBarWhenUnbound"${s.showBarWhenUnbound ? ' checked' : ''}>
        <span><strong>未启用本局时也在聊天输入框上方显示快捷条</strong>（关闭时保持聊天界面零打扰，可从左下角魔法棒或扩展抽屉随时打开）</span>
      </label>

      <label class="ce-ucon-check-row">
        <input type="checkbox" data-ucon-global-set="preferUnifiedConsole"${s.preferUnifiedConsole ? ' checked' : ''}>
        <span><strong>点击聊天框「世界织机」按钮与魔法棒菜单时，直接打开本四分区主控台</strong>（预览开关：随时可取消勾选切回旧版快捷菜单）</span>
      </label>

      <details class="ce-ucon-fold is-inner" data-ucon-fold="advSettings"${foldOpenState.advSettings ? ' open' : ''}>
        <summary>展开更多高级运行参数（折叠旧楼层数、后台温度、完成提醒、完整传统设置页）</summary>
        <div class="ce-ucon-fold-body">
          <div class="ce-ucon-setting-row">
            <div class="ce-ucon-setting-info">
              <strong>自动折叠旧楼层时保留最近可见楼层数</strong>
              <span class="ce-ucon-muted">减轻手机长存档 DOM 发烫卡顿（解绑时仅恢复由世界织机自动隐藏的楼层，绝不改动系统楼或你手隐的楼层）</span>
            </div>
            <div class="ce-ucon-setting-ctrl">
              <input type="number" min="0" step="1" class="ce-ucon-input-sm" data-ucon-global-set="autoHideKeepFloors" value="${Number(s.autoHideKeepFloors ?? 6)}" aria-label="保留最近可见楼层数">
            </div>
          </div>

          <label class="ce-ucon-check-row">
            <input type="checkbox" data-ucon-global-set="notifyDone"${s.notifyDone ? ' checked' : ''}>
            <span><strong>后台标签页生成完成时发送完成提醒</strong>（配合下方提示音，方便切出去等长回复）</span>
          </label>

          <div class="ce-ucon-actions">
            <button type="button" class="ce-ucon-btn" data-ucon-act="open-legacy-settings">🗂 打开传统完整设置面板（备用连接 / YAML 参数 / 代写细项 / 语言等全部原项）</button>
          </div>
        </div>
      </details>
    </section>
  `;
}

function renderUnifiedConsoleDom(dlg: HTMLDialogElement, deps: UnifiedConsoleDeps): void {
  const E = deps.engine();
  const camp = E.campaign();
  const rescue = buildRescueDescriptor(deps);
  const opsBadge = Boolean(rescue) || deps.monitorNeedsAttention();

  const subtitle = deps.isGroupChat()
    ? '多卡群聊（暂不支持绑定）'
    : deps.isNoCharacterChatOpen()
      ? '尚未打开单人角色卡'
      : camp
        ? `${deps.characterDisplayName()} · ${camp.enabled ? '已启用' : '已暂停'} · ${E.packInfo()?.title || '本局存档'}`
        : `${deps.characterDisplayName()} · 本局尚未启用`;

  const bodyElPrev = dlg.querySelector<HTMLElement>('.ce-ucon-body');
  const prevScrollTop = bodyElPrev ? bodyElPrev.scrollTop : 0;

  let zoneHtml = '';
  if (activeTab === 'play') zoneHtml = renderPlayZoneHtml(deps, rescue);
  else if (activeTab === 'world') zoneHtml = renderWorldZoneHtml(deps);
  else if (activeTab === 'ops') zoneHtml = renderOpsZoneHtml(deps, rescue);
  else zoneHtml = renderSettingsZoneHtml(deps);

  dlg.innerHTML = `
    <div class="ce-ucon-shell">
      <header class="ce-ucon-head">
        <div class="ce-ucon-brand">
          <strong class="ce-ucon-title">世界织机 World Loom</strong>
          <span class="ce-ucon-sub" title="${esc(subtitle)}">${esc(subtitle)}</span>
        </div>

        <nav class="ce-ucon-desktop-tabs" aria-label="世界织机四大分区">
          <button type="button" class="ce-ucon-tab${activeTab === 'play' ? ' is-active' : ''}" data-ucon-tab="play" aria-selected="${activeTab === 'play'}">本局</button>
          <button type="button" class="ce-ucon-tab${activeTab === 'world' ? ' is-active' : ''}" data-ucon-tab="world" aria-selected="${activeTab === 'world'}">世界资料</button>
          <button type="button" class="ce-ucon-tab${activeTab === 'ops' ? ' is-active' : ''}" data-ucon-tab="ops" aria-selected="${activeTab === 'ops'}">
            <span>运行与排错</span>
            ${opsBadge ? '<span class="ce-ucon-badge" aria-label="有待关注提示">!</span>' : ''}
          </button>
          <button type="button" class="ce-ucon-tab${activeTab === 'settings' ? ' is-active' : ''}" data-ucon-tab="settings" aria-selected="${activeTab === 'settings'}">设置</button>
        </nav>

        <div class="ce-ucon-head-actions">
          <button type="button" class="ce-ucon-x" data-ucon-act="close" aria-label="关闭世界织机主控台" title="关闭（Esc）">✕</button>
        </div>
      </header>

      <main class="ce-ucon-body" tabindex="-1">
        ${zoneHtml}
      </main>

      <nav class="ce-ucon-mobile-tabs" aria-label="手机底部四区导航">
        <button type="button" class="ce-ucon-mtab${activeTab === 'play' ? ' is-active' : ''}" data-ucon-tab="play" aria-selected="${activeTab === 'play'}">
          <span class="ce-ucon-mic">🧭</span><span>本局</span>
        </button>
        <button type="button" class="ce-ucon-mtab${activeTab === 'world' ? ' is-active' : ''}" data-ucon-tab="world" aria-selected="${activeTab === 'world'}">
          <span class="ce-ucon-mic">📚</span><span>世界资料</span>
        </button>
        <button type="button" class="ce-ucon-mtab${activeTab === 'ops' ? ' is-active' : ''}" data-ucon-tab="ops" aria-selected="${activeTab === 'ops'}">
          <span class="ce-ucon-mic">🛠</span><span>运行与排错</span>
          ${opsBadge ? '<span class="ce-ucon-badge" aria-label="有待关注提示">!</span>' : ''}
        </button>
        <button type="button" class="ce-ucon-mtab${activeTab === 'settings' ? ' is-active' : ''}" data-ucon-tab="settings" aria-selected="${activeTab === 'settings'}">
          <span class="ce-ucon-mic">⚙</span><span>设置</span>
        </button>
      </nav>
    </div>
  `;

  const bodyElNext = dlg.querySelector<HTMLElement>('.ce-ucon-body');
  if (bodyElNext && prevScrollTop > 0) {
    bodyElNext.scrollTop = prevScrollTop;
  }
}

async function handleUnifiedConsoleClick(ev: MouseEvent, deps: UnifiedConsoleDeps): Promise<void> {
  const target = ev.target as HTMLElement | null;
  if (!target) return;

  const tabBtn = target.closest<HTMLButtonElement>('[data-ucon-tab]');
  if (tabBtn) {
    const nextTab = tabBtn.dataset.uconTab as UnifiedConsoleTab;
    if (nextTab === 'play' || nextTab === 'world' || nextTab === 'ops' || nextTab === 'settings') {
      activeTab = nextTab;
      const dlg = document.getElementById('ce-unified-console') as HTMLDialogElement | null;
      if (dlg) {
        const body = dlg.querySelector<HTMLElement>('.ce-ucon-body');
        if (body) body.scrollTop = 0;
        renderUnifiedConsoleDom(dlg, deps);
      }
    }
    return;
  }

  const jumpTabBtn = target.closest<HTMLButtonElement>('[data-ucon-switch-tab]');
  if (jumpTabBtn) {
    const nextTab = jumpTabBtn.dataset.uconSwitchTab as UnifiedConsoleTab;
    if (nextTab === 'play' || nextTab === 'world' || nextTab === 'ops' || nextTab === 'settings') {
      activeTab = nextTab;
      refreshUnifiedConsoleIfOpen();
    }
    return;
  }

  const libBtn = target.closest<HTMLButtonElement>('[data-ucon-lib]');
  if (libBtn && !libBtn.disabled) {
    const libMode = libBtn.dataset.uconLib as 'lib-enable' | 'lib-update' | 'lib-view' | 'lib-del';
    const idx = Number(libBtn.dataset.uconLibIdx);
    if (libMode === 'lib-enable' || libMode === 'lib-view' || libMode === 'lib-update') {
      closeUnifiedConsole();
    }
    await deps.runLibraryPackAction(idx, libMode);
    refreshUnifiedConsoleIfOpen();
    return;
  }

  const actBtn = target.closest<HTMLButtonElement>('[data-ucon-act]');
  if (!actBtn || actBtn.disabled) return;
  const act = actBtn.dataset.uconAct;
  const E = deps.engine();

  try {
    if (act === 'close') {
      closeUnifiedConsole();
      return;
    }
    if (act === 'toggle-spoilers') {
      const camp = E.campaign();
      if (camp) {
        camp.uiPreferences.spoilers = !camp.uiPreferences.spoilers;
        deps.toast('info', camp.uiPreferences.spoilers ? '已开启剧透显示（世界线与顺位将显示完整未发生事件）' : '已切回盲玩防剧透保护模式');
        deps.refreshAllUi();
      }
      return;
    }
    if (act === 'toggle-nsfw') {
      if (!E.campaign()) return;
      actBtn.disabled = true;
      await E.setNsfwMode(!E.nsfwMode());
      deps.refreshAllUi();
      return;
    }
    if (act === 'clear-pacing') {
      actBtn.disabled = true;
      await E.clearPacingOverride();
      deps.toast('info', '本局叙事节奏已恢复跟随全局默认（已读回保存确认）。');
      deps.refreshAllUi();
      return;
    }
    if (act === 'clear-lw') {
      actBtn.disabled = true;
      await E.clearLivingWorldModeOverride();
      deps.toast('info', '本局活世界演化已恢复跟随全局默认（已读回保存确认）。');
      deps.refreshAllUi();
      return;
    }
    if (act === 'clear-anchor') {
      actBtn.disabled = true;
      await E.clearHardAnchorPolicyOverride();
      deps.toast('info', '本局主线收束策略已恢复跟随全局默认（已读回保存确认）。');
      deps.refreshAllUi();
      return;
    }
    if (act === 'toggle-overview') {
      deps.toggleOverview();
      deps.refreshAllUi();
      return;
    }
    if (act === 'recheck-pack') {
      actBtn.disabled = true;
      await deps.runRecheckPack();
      deps.refreshAllUi();
      return;
    }
    if (act === 'cancel-op') {
      E.cancel();
      deps.refreshAllUi();
      return;
    }
    if (act === 'verify-unbind') {
      actBtn.disabled = true;
      await deps.runUnifiedUnbind();
      deps.refreshAllUi();
      return;
    }

    // Secondary modals / full workspaces: close `#ce-unified-console` first so zero top-layer `<dialog>` stacking or occlusion occurs!
    if (act === 'graph') { closeUnifiedConsole(); deps.openGraph(); return; }
    if (act === 'pulses') { closeUnifiedConsole(); deps.openGraph('pulses'); return; }
    if (act === 'inspect') { closeUnifiedConsole(); deps.openInspector(false); return; }
    if (act === 'inspect-decisions') { closeUnifiedConsole(); deps.openInspector(true); return; }
    if (act === 'assets') { closeUnifiedConsole(); deps.openAssets(); return; }
    if (act === 'workshop') { closeUnifiedConsole(); deps.openAiWorkshop(); return; }
    if (act === 'leap-future') { closeUnifiedConsole(); deps.openLeap('future'); return; }
    if (act === 'leap-rewind') { closeUnifiedConsole(); deps.openLeap('rewind'); return; }
    if (act === 'leap-loop') { closeUnifiedConsole(); deps.openLeap('loop'); return; }
    if (act === 'original-order') { closeUnifiedConsole(); deps.openOriginalOrder(); return; }
    if (act === 'player-identity') { closeUnifiedConsole(); deps.openPlayerIdentity(); return; }
    if (act === 'atlas') { closeUnifiedConsole(); deps.openAtlas(); return; }
    if (act === 'studio') { closeUnifiedConsole(); deps.openStudio(); return; }
    if (act === 'convergence') { closeUnifiedConsole(); deps.openConvergence(); return; }
    if (act === 'lore-manager') { closeUnifiedConsole(); deps.openLoreManager(); return; }
    if (act === 'bridge') { closeUnifiedConsole(); deps.openCardBridge(); return; }
    if (act === 'world-profiles') { closeUnifiedConsole(); deps.openWorldProfiles(); return; }
    if (act === 'chat-only-bind') { closeUnifiedConsole(); deps.openChatOnlyBind(); return; }
    if (act === 'guide') { closeUnifiedConsole(); deps.openGuide(); return; }
    if (act === 'checkup') { closeUnifiedConsole(); deps.openCheckup(); return; }
    if (act === 'monitor') { closeUnifiedConsole(); deps.openMonitor(); return; }
    if (act === 'diagnostic') { closeUnifiedConsole(); deps.openDiagnosticReport(); return; }
    if (act === 'recall') { closeUnifiedConsole(); deps.openMemoryRecall(); return; }
    if (act === 'vector-recall') { closeUnifiedConsole(); deps.openVectorRecall(); return; }
    if (act === 'task-preset') { closeUnifiedConsole(); deps.openTaskPreset(); return; }
    if (act === 'prompts') { closeUnifiedConsole(); deps.openPromptsCenter(); return; }
    if (act === 'open-legacy-settings') { closeUnifiedConsole(); deps.openLegacyFullSettings(); return; }

    // Pinned file pickers & save-safety modals: close `#ce-unified-console` before opening confirmation modal
    if (act === 'enable' || act === 'import' || act === 'update') {
      closeUnifiedConsole();
      deps.triggerFilePicker(act);
      return;
    }
    if (act === 'toggle') {
      closeUnifiedConsole();
      await deps.runPauseResume();
      return;
    }
    if (act === 'export') {
      closeUnifiedConsole();
      deps.openBackupExport();
      return;
    }
    if (act === 'emergency-export') {
      closeUnifiedConsole();
      deps.openUnsavedEmergency();
      return;
    }
    if (act === 'rescue-wizard') {
      closeUnifiedConsole();
      deps.openRescueWizard();
      return;
    }
    if (act === 'rollback-upgrade') {
      closeUnifiedConsole();
      deps.openRollbackModal();
      return;
    }
    if (act === 'unbind') {
      closeUnifiedConsole();
      await deps.runUnifiedUnbind();
      return;
    }
    if (act === 'rebuild') {
      closeUnifiedConsole();
      await deps.runManualRebuild();
      return;
    }
    if (act === 'retry') {
      closeUnifiedConsole();
      await deps.runRetryTurn();
      return;
    }
    if (act === 'adopt-latest') {
      closeUnifiedConsole();
      await deps.runAdoptTakeover('latest');
      return;
    }
    if (act === 'adopt-recent') {
      closeUnifiedConsole();
      await deps.runAdoptTakeover('recent');
      return;
    }
    if (act === 'goto-conflict') {
      closeUnifiedConsole();
      deps.runGotoConflict();
      return;
    }
  } catch (err) {
    deps.reportError('unified-console', err);
    deps.refreshAllUi();
  }
}

async function handleUnifiedConsoleChange(ev: Event, deps: UnifiedConsoleDeps): Promise<void> {
  const tgt = ev.target as HTMLInputElement | HTMLSelectElement | null;
  if (!tgt) return;
  const E = deps.engine();

  try {
    if (tgt.dataset.uconCampPacing !== undefined) {
      if (!E.campaign()) return;
      tgt.disabled = true;
      try {
        await E.setPacing(normalizePacing(tgt.value));
        deps.toast('info', `已将本局叙事节奏设为「${PACING_LABELS[normalizePacing(tgt.value)].zh}」（本局自定义 · 已读回确认）。`);
      } finally {
        tgt.disabled = false;
      }
      deps.refreshAllUi();
      return;
    }

    if (tgt.dataset.uconCampLw !== undefined) {
      if (!E.campaign()) return;
      tgt.disabled = true;
      try {
        await E.setLivingWorldMode(normalizeLivingWorldMode(tgt.value));
        deps.toast('info', `已将本局活世界设为「${LW_LABELS[normalizeLivingWorldMode(tgt.value)].zh}」（本局自定义 · 已读回确认）。`);
      } finally {
        tgt.disabled = false;
      }
      deps.refreshAllUi();
      return;
    }

    if (tgt.dataset.uconCampAnchor !== undefined) {
      if (!E.campaign()) return;
      tgt.disabled = true;
      try {
        await E.setHardAnchorPolicy(normalizeHardAnchorPolicy(tgt.value));
        deps.toast('info', `已将本局主线收束策略设为「${ANCHOR_LABELS[normalizeHardAnchorPolicy(tgt.value)].zh}」（本局自定义 · 已读回确认）。`);
      } finally {
        tgt.disabled = false;
      }
      deps.refreshAllUi();
      return;
    }

    const key = tgt.dataset.uconGlobalSet;
    if (!key) return;
    const s = deps.getSettings() as any;

    if (key === 'taskProfileId') {
      if (E.isBusy() || E.status.phase === 'reconciling') {
        deps.toast('warning', '请等待当前轮次结束后再切换分析连接。');
        refreshUnifiedConsoleIfOpen();
        return;
      }
      const nextId = String(tgt.value || '');
      const profOpts = deps.profileSelectOptions(s.taskProfileId || '');
      if (nextId && !profOpts.validIds.has(nextId)) {
        deps.toast('error', '未找到该连接配置，请在酒馆连接管理中检查。');
        refreshUnifiedConsoleIfOpen();
        return;
      }
      s.taskProfileId = nextId;
    } else if (key === 'narrativePacing') {
      s.narrativePacing = normalizePacing(tgt.value);
    } else if (key === 'livingWorldMode') {
      s.livingWorldMode = normalizeLivingWorldMode(tgt.value);
    } else if (key === 'hardAnchorPolicy') {
      s.hardAnchorPolicy = normalizeHardAnchorPolicy(tgt.value);
      if (E.settings) E.settings.hardAnchorPolicy = s.hardAnchorPolicy;
    } else if (key === 'livingMode') {
      s.livingMode = normalizeLivingMode(tgt.value);
    } else if (key === 'mindSource') {
      s.mindSource = normalizeMindSource(tgt.value);
    } else if (key === 'autoHideKeepFloors') {
      const n = Math.max(0, Math.floor(Number(tgt.value) || 0));
      s.autoHideKeepFloors = n;
      tgt.value = String(n);
    } else if (tgt instanceof HTMLInputElement && tgt.type === 'checkbox') {
      s[key] = tgt.checked;
    }

    deps.applyLocalSettings();
    deps.saveHostSettings();
    if (key === 'ignoreFirstMessage' && E.campaign()) {
      E.sourceChanged('settings');
      void E.reconcile('ignore_first_message').catch(() => undefined).finally(() => deps.refreshAllUi());
    }
    deps.refreshAllUi();
  } catch (err) {
    deps.reportError('unified-console-setting', err);
    deps.refreshAllUi();
  }
}
