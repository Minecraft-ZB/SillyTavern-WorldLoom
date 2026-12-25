// M30.1a: Host-side save-safety UI flows for SillyTavern (existing UI integration, no M30.2 4-tab console).
// Covers:
// - 60s Blob URL retention + optional File System Access (`showSaveFilePicker`) verified write + honest fallback notice
// - 6-item read-only backup import preview (`restore_original` vs `fork_independent` vs `migrate_settings_only`)
// - 3-path rescue recovery wizard (`same_pack`, `replacement_pack` with collision mapping/archive, `chat_only`)
// - Pre-upgrade / pre-rescue rollback verification & confirmation dialog
// - Read-only pause-resume check dialog (0 bytes changed on cancel; 0 automatic model calls on confirm)
// - Local-first unsaved emergency copy & copy-prose dialog (privacy extras default OFF & reset every open,
//   0 default server upload, optional opt-in `user/files/` temp copy capped at latest 2 with view/delete UI,
//   content-fingerprint-bound confirmation invalidating on equal-length middle edits, chat switch, or lock loss).
//
// Zero browser persistent storage (`localStorage` / `indexedDB`) is used here.

import {
  BACKUP_SCOPE_NOTICE_ZH,
  sha256,
  type CanonEngine,
  type CanonUnsavedEmergencyPayload,
  type EmergencyPrivacyOptions,
  type ImportModeChoice,
  type PauseResumePreview,
  type RawChatFloorForEmergency,
} from '../../core';
import { prepareAutoHideRestoreForUnbind } from './auto-hide';
import { ctx, isGenuineSystem, NS, type StHost } from './st';
import {
  deleteUserFile,
  isUserFileStoreAvailable,
  readUserJsonFile,
  writeUserJsonFile,
  withUserFileLock,
} from './user-file-store';

/* eslint-disable @typescript-eslint/no-explicit-any */

export const BLOB_REVOKE_DELAY_MS = 60_000;
const TEMP_EMERGENCY_INDEX_FILE = 'canon-emergency-temp-index-v1.json';
const MAX_ACCOUNT_TEMP_COPIES = 2;

export interface AccountTempEmergencyEntry {
  id: string;
  fileName: string;
  createdAt: number;
  chatId: string;
  checksum: string;
  charCount: number;
}

interface AccountTempEmergencyIndex {
  version: 1;
  entries: AccountTempEmergencyEntry[];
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

export type ExportAttemptStatus = 'verified_written' | 'triggered_unverified' | 'cancelled' | 'failed';

export interface ExportAttemptResult {
  status: ExportAttemptStatus;
  checksum: string;
  messageZh: string;
}

/** Trigger standard browser `<a download>` with 60-second Blob URL retention (honestly reported as `triggered_unverified`). */
export function triggerBrowserDownload60s(filename: string, text: string): { checksum: string } {
  const checksum = sha256(text).slice(0, 12);
  if (typeof document === 'undefined') return { checksum };
  const a = document.createElement('a');
  const mime = filename.endsWith('.txt') ? 'text/plain;charset=utf-8' : 'application/json;charset=utf-8';
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    try { URL.revokeObjectURL(url); } catch { /* ignore */ }
    a.remove();
  }, BLOB_REVOKE_DELAY_MS);
  return { checksum };
}

/**
 * Export text to local file:
 * - When `preferFilePicker` is true and `window.showSaveFilePicker` exists, verifies actual stream write + `close()`,
 *   catching user cancel (`AbortError` -> `'cancelled'`) and disk write failures (`'failed'`).
 * - Otherwise triggers `<a download>` with 60s Blob retention and returns `'triggered_unverified'` (never lying that disk write was confirmed!).
 */
export async function exportLocalFileHonest(
  filename: string,
  text: string,
  opts?: { preferFilePicker?: boolean },
): Promise<ExportAttemptResult> {
  const checksum = sha256(text).slice(0, 12);
  const picker = opts?.preferFilePicker !== false && typeof window !== 'undefined'
    ? (window as any).showSaveFilePicker
    : undefined;
  if (typeof picker === 'function') {
    try {
      const handle = await picker({
        suggestedName: filename,
        types: [
          filename.endsWith('.txt')
            ? { description: 'Text File', accept: { 'text/plain': ['.txt'] } }
            : { description: 'WorldLoom JSON Backup', accept: { 'application/json': ['.json'] } },
        ],
      });
      const writable = await handle.createWritable();
      let writeFinished = false;
      try {
        await writable.write(text);
        writeFinished = true;
        await writable.close();
      } catch (streamErr) {
        if (!writeFinished && typeof writable?.abort === 'function') {
          await writable.abort().catch(() => undefined);
        }
        throw streamErr;
      }
      return {
        status: 'verified_written',
        checksum,
        messageZh: `文件已写入本机并关闭确认（短校验码：${checksum}）。`,
      };
    } catch (err) {
      const name = String((err as { name?: unknown } | null)?.name || '');
      if (name === 'AbortError') {
        return {
          status: 'cancelled',
          checksum,
          messageZh: '你已取消保存文件，尚未生成有效备份。',
        };
      }
      return {
        status: 'failed',
        checksum,
        messageZh: `文件写入或关闭失败（${(err as Error)?.message || String(err)}），未生成有效备份，未解锁后续危险操作。`,
      };
    }
  }
  try {
    triggerBrowserDownload60s(filename, text);
    return {
      status: 'triggered_unverified',
      checksum,
      messageZh: `浏览器已触发下载（短校验码：${checksum}，下载链接保留 60 秒），但系统无法自动确认是否已落盘；请确认文件已妥善保存后再勾选继续。`,
    };
  } catch (err) {
    return {
      status: 'failed',
      checksum,
      messageZh: `触发浏览器下载失败（${(err as Error)?.message || String(err)}）。`,
    };
  }
}

// ---------------------------------------------------------------------------------------------
// Optional Opt-In Account Temporary Emergency Copies (`user/files/`, strictly capped at latest 2)

export async function listAccountTempEmergencyCopies(): Promise<AccountTempEmergencyEntry[]> {
  if (!isUserFileStoreAvailable()) return [];
  const idx = await readUserJsonFile<AccountTempEmergencyIndex>(TEMP_EMERGENCY_INDEX_FILE);
  if (!idx || !Array.isArray(idx.entries)) return [];
  return [...idx.entries].sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveOptInAccountTempEmergencyCopy(
  payload: CanonUnsavedEmergencyPayload,
  jsonText: string,
): Promise<AccountTempEmergencyEntry> {
  if (!isUserFileStoreAvailable()) {
    throw new Error('当前环境不支持酒馆账号文件存储（user/files/），请改用导出本机文件或复制正文。');
  }
  const now = Date.now();
  const id = `emg_${now}_${payload.contentChecksum.slice(0, 8)}`;
  const fileName = `canon-temp-emergency-${now}-${payload.contentChecksum.slice(0, 8)}.json`;
  const entry: AccountTempEmergencyEntry = {
    id,
    fileName,
    createdAt: now,
    chatId: String(payload.anchor.chatId || 'chat'),
    checksum: payload.contentChecksum.slice(0, 12),
    charCount: payload.primaryTextToRescue.length,
  };
  await writeUserJsonFile(fileName, JSON.parse(jsonText));
  await withUserFileLock(TEMP_EMERGENCY_INDEX_FILE, async () => {
    const cur = await readUserJsonFile<AccountTempEmergencyIndex>(TEMP_EMERGENCY_INDEX_FILE);
    const prev = Array.isArray(cur?.entries) ? cur!.entries : [];
    const combined = [entry, ...prev.filter((e) => e.fileName !== fileName)].sort((a, b) => b.createdAt - a.createdAt);
    const kept = combined.slice(0, MAX_ACCOUNT_TEMP_COPIES);
    const evicted = combined.slice(MAX_ACCOUNT_TEMP_COPIES);
    await writeUserJsonFile(TEMP_EMERGENCY_INDEX_FILE, { version: 1, entries: kept } satisfies AccountTempEmergencyIndex);
    for (const old of evicted) {
      await deleteUserFile(old.fileName).catch(() => undefined);
    }
  });
  return entry;
}

export async function readAccountTempEmergencyCopy(fileName: string): Promise<CanonUnsavedEmergencyPayload | null> {
  if (!isUserFileStoreAvailable()) return null;
  return readUserJsonFile<CanonUnsavedEmergencyPayload>(fileName);
}

export async function deleteAccountTempEmergencyCopy(fileName: string): Promise<void> {
  if (!isUserFileStoreAvailable()) return;
  await deleteUserFile(fileName).catch(() => undefined);
  await withUserFileLock(TEMP_EMERGENCY_INDEX_FILE, async () => {
    const cur = await readUserJsonFile<AccountTempEmergencyIndex>(TEMP_EMERGENCY_INDEX_FILE);
    const prev = Array.isArray(cur?.entries) ? cur!.entries : [];
    const next = prev.filter((e) => e.fileName !== fileName);
    await writeUserJsonFile(TEMP_EMERGENCY_INDEX_FILE, { version: 1, entries: next } satisfies AccountTempEmergencyIndex);
  });
}

// ---------------------------------------------------------------------------------------------
// Live Unsaved Draft / Chat Collector for Content-Fingerprint Binding

export function collectLiveHostEmergencyState(host: StHost): {
  unsavedDraftInput: string;
  unsavedEditDraft: string;
  rawFloors: RawChatFloorForEmergency[];
} {
  let unsavedDraftInput = '';
  let unsavedEditDraft = '';
  if (typeof document !== 'undefined') {
    const sendTa = document.querySelector<HTMLTextAreaElement>('#send_textarea');
    if (sendTa && typeof sendTa.value === 'string') unsavedDraftInput = sendTa.value;
    const editTa = document.querySelector<HTMLTextAreaElement>('#chat .mes .edit_textarea, .edit_textarea');
    if (editTa && typeof editTa.value === 'string') unsavedEditDraft = editTa.value;
  }
  const rawFloors: RawChatFloorForEmergency[] = [];
  try {
    const c = ctx();
    const chat: any[] = Array.isArray(c?.chat) ? c.chat : [];
    const skipGreeting = !!c?.extensionSettings?.[NS]?.ignoreFirstMessage;
    for (let i = 0; i < chat.length; i++) {
      const m = chat[i];
      if (!m) continue;
      const kind: 'user' | 'gm' | 'system' = isGenuineSystem(m) ? 'system' : m.is_user ? 'user' : 'gm';
      const role = skipGreeting && i === 0 && kind === 'gm' ? 'system' : kind;
      const id = m.extra && typeof m.extra === 'object' ? m.extra[NS] : undefined;
      const reasoning = typeof m.extra?.reasoning === 'string' ? m.extra.reasoning : undefined;
      const swipes: string[] | undefined = Array.isArray(m.swipes) && m.swipes.length > 1
        ? m.swipes.filter((_: unknown, idx: number) => idx !== (m.swipe_id ?? 0)).map((s: unknown) => String(s ?? ''))
        : undefined;
      rawFloors.push({
        floorIndex: i,
        messageId: typeof id?.mid === 'string' ? id.mid : null,
        variantId: typeof id?.vid === 'string' ? id.vid : null,
        role,
        name: String(m.name || ''),
        text: String(m.mes ?? ''),
        ...(reasoning ? { reasoning } : {}),
        ...(swipes?.length ? { otherSwipes: swipes } : {}),
      });
    }
  } catch {
    const peeked = host.peekTranscript ? host.peekTranscript() : host.readTranscript();
    for (const e of peeked) {
      rawFloors.push({
        floorIndex: e.index,
        messageId: e.ephemeralId ? null : e.messageId,
        variantId: e.ephemeralId ? null : e.variantId,
        role: e.role,
        name: e.name,
        text: e.text,
      });
    }
  }
  return { unsavedDraftInput, unsavedEditDraft, rawFloors };
}

export interface SaveSafetyUiDeps {
  engine: CanonEngine;
  host: StHost;
  isWriter: () => boolean;
  releaseLock: () => void;
  acquireLockForSession: (sessionId: string) => void;
  modal: (html: string, opts?: { onDismiss?: () => void | boolean }) => HTMLElement;
  confirmDialog: (message: string, title?: string) => Promise<boolean>;
  copyText: (text: string) => Promise<boolean>;
  toast: (level: 'info' | 'error' | 'warning', msg: string) => void;
  reportError: (action: string, error: unknown) => void;
  refreshUi: () => void;
  syncAutoHideNow: () => void;
}

/** Unified verified unbind flow used across all UI entry points. */
export async function runUnifiedUnbindFlow(
  deps: SaveSafetyUiDeps,
  opts?: { skipConfirm?: boolean },
): Promise<boolean> {
  const { engine, host } = deps;
  if (engine.hasPendingUnbindVerification?.()) {
    const probe = await engine.verifyPendingUnbindReadOnly();
    if (probe.resolved === 'unbound') {
      deps.toast('info', '已通过只读核实确认服务器已完成解绑，页面残留状态已安全清理（0 额外写入）。');
      deps.refreshUi();
      return true;
    }
    if (probe.resolved === 'still_bound') {
      deps.toast('warning', '只读核实发现服务器仍保留原绑定（上次解绑未落盘），已恢复本地绑定状态，你可以重新确认解绑。');
      deps.refreshUi();
      return false;
    }
    deps.toast('error', `服务器解绑状态仍无法读取确认（${probe.detail}），已保持普通写入锁定，避免把旧绑定重新写回服务器。`);
    return false;
  }
  const camp = engine.campaign();
  if (!camp) return false;
  if (!deps.isWriter()) {
    deps.toast('error', '当前标签页处于只读状态（另一标签页正在管理本局），请切回主标签页执行解绑。');
    return false;
  }
  const pinnedAtConfirm = host.captureTarget ? host.captureTarget() : null;
  const navEpochAtConfirm = engine.getNavigationEpoch?.() ?? 0;
  const bindEpochAtConfirm = engine.getBindingEpoch?.() ?? 0;
  if (!opts?.skipConfirm) {
    const unsavedWarn = camp.recoveryState?.status === 'unsaved'
      ? '\n\n⚠️ 注意：当前存在尚未保存成功的回复或更改，解除绑定不会恢复未保存内容！强烈建议先点取消并导出「未保存应急副本」。'
      : '';
    const ok = await deps.confirmDialog(
      `确定解除本对话与世界织机的绑定吗？\n（仅由本插件自动隐藏的旧楼层会自动恢复显示，系统楼与你手动隐藏的楼层保持原样；聊天正文不会删除。）${unsavedWarn}`,
      '解除绑定',
    );
    if (!ok) return false;
  }
  if (
    !deps.isWriter()
    || engine.campaign() !== camp
    || !host.chatId()
    || (pinnedAtConfirm && host.matchesTarget && !host.matchesTarget(pinnedAtConfirm))
    || (engine.getNavigationEpoch && engine.getNavigationEpoch() !== navEpochAtConfirm)
    || (engine.getBindingEpoch && engine.getBindingEpoch() !== bindEpochAtConfirm)
  ) {
    deps.toast('warning', '确认期间聊天、绑定代次或写入锁已变化，已取消解绑。');
    return false;
  }
  const res = await engine.unbindCampaign({
    prepareFloorRestore: (targetCamp) => prepareAutoHideRestoreForUnbind(targetCamp),
    onReleaseLock: () => deps.releaseLock(),
  });
  deps.toast('info', res.restoredFloors > 0
    ? `已解除绑定并经读回确认（已恢复 ${res.restoredFloors} 层由世界织机自动隐藏的旧楼层）。`
    : '已解除绑定并经服务器读回确认。');
  deps.refreshUi();
  return true;
}

/** Pause-resume flow following Addendum Section 2 Row 1: L1 read-only check -> preview modal -> cancel = 0 changes -> confirm = verified save + 0 auto model calls. */
export async function openPauseResumeFlow(deps: SaveSafetyUiDeps): Promise<void> {
  const { engine, host } = deps;
  const camp = engine.campaign();
  if (!camp) return;
  if (!deps.isWriter()) {
    deps.toast('error', '当前标签页处于只读状态（另一标签页正在占用本局），请切回主标签页操作。');
    return;
  }
  if (camp.enabled) {
    await engine.setEnabled(false);
    deps.toast('info', '已暂停本局世界织机并完成读回保存确认。');
    deps.refreshUi();
    return;
  }

  const intendedChat = host.chatId();
  const preview: PauseResumePreview = await engine.previewResumeReadOnly();
  const c = preview.counts;
  const diffHtml = preview.hasDifferences
    ? `<div class="canon-note warn">
        <b>暂停期间检测到聊天记录变化（只读预检 · 0 写盘 · 0 模型调用）：</b><br>
        ${esc(preview.summaryZh)}<br>
        <span>暂停前记录：${c.beforePauseFloors} 楼 · 当前：${c.currentFloors} 楼 · 可直接复用：${c.reusableStoryFloors} 楼 · 新增：${c.addedFloors} 楼 · 修改/切换候选：${c.editedOrSwipedFloors} 楼 · 删除：${c.deletedFloors} 楼</span>
        ${preview.firstDivergenceFloor !== null ? `<br><span>首个差异位置：第 #${preview.firstDivergenceFloor} 楼（类型：${esc(preview.divergenceKind)}）</span>` : ''}
      </div>`
    : `<div class="canon-note">${esc(preview.summaryZh)}</div>`;
  const packWarnHtml = !preview.packReady && preview.packMessageZh
    ? `<div class="canon-note err">${esc(preview.packMessageZh)}</div>`
    : '';

  const el = deps.modal(`
    <div class="canon-modal-head"><h3>恢复本局预览（免费只读核对）</h3><button type="button" class="canon-modal-x" data-modal-x aria-label="关闭">✕</button></div>
    ${packWarnHtml}
    ${diffHtml}
    <div class="canon-note">费用说明：点击「确认恢复本局」本身 <b>0 模型调用</b>（不会静默自动补读扣费）。${c.pendingStoryFloors > 0 ? `恢复后若有需要重算的 ${c.pendingStoryFloors} 楼差异，将停在待处理提示，由你自行选择从最新起跑或手动补读（手动全补预计约 ${preview.estimatedManualCalls.min}–${preview.estimatedManualCalls.typical} 次调用）。` : ''}</div>
    <div class="canon-wizard-status" data-resume-status></div>
    <div class="canon-row">
      <button type="button" class="menu_button canon-resume-confirm">确认恢复本局（0 自动调用）</button>
      <button type="button" class="menu_button" data-close>取消（保持暂停）</button>
    </div>
  `);
  el.id = 'ce-resume-preview';

  const confirmBtn = el.querySelector<HTMLButtonElement>('.canon-resume-confirm')!;
  const statusEl = el.querySelector<HTMLElement>('[data-resume-status]')!;
  confirmBtn.addEventListener('click', async () => {
    if (host.chatId() !== intendedChat || engine.campaign() !== camp) {
      el.remove();
      deps.toast('warning', '聊天或存档已变化，请重新打开恢复预览。');
      return;
    }
    confirmBtn.disabled = true;
    try {
      await engine.setEnabled(true, { expectedPreviewFingerprint: preview.previewFingerprint });
      if (engine.campaign()?.enabled) deps.syncAutoHideNow();
      el.remove();
      deps.toast('info', preview.hasDifferences
        ? '已恢复本局启用状态并保存确认；暂停期差异已保留为待处理项（未自动扣费）。'
        : '已恢复本局并完成读回确认。');
      deps.refreshUi();
    } catch (err) {
      confirmBtn.disabled = false;
      statusEl.innerHTML = `<div class="canon-note err">${esc((err as Error)?.message || String(err))}</div>`;
    }
  });
}

/** Local-first Unsaved Emergency Copy & Copy-Prose Modal (strictly resets privacy options & binds confirmation to content fingerprint). */
export function openUnsavedEmergencyModal(
  deps: SaveSafetyUiDeps,
  opts?: { allowSafeRefresh?: boolean; onConfirmedProtected?: () => void },
): HTMLElement {
  const { engine, host } = deps;
  const intendedChat = host.chatId();
  const pinnedTarget = host.captureTarget ? host.captureTarget() : null;
  const initialNavEpoch = engine.getNavigationEpoch?.() ?? 0;
  const initialBindEpoch = engine.getBindingEpoch?.() ?? 0;
  const initialCamp = engine.campaign();
  const initialSession = initialCamp?.sessionId ?? null;
  const initialBranch = initialCamp?.branchId ?? null;
  const modalToken = `emg_modal_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const isStillSameTarget = () =>
    host.chatId() === intendedChat
    && (!pinnedTarget || !host.matchesTarget || host.matchesTarget(pinnedTarget))
    && (!engine.getNavigationEpoch || engine.getNavigationEpoch() === initialNavEpoch)
    && (!engine.getBindingEpoch || engine.getBindingEpoch() === initialBindEpoch);

  const computeCurrentFp = () => {
    const live = collectLiveHostEmergencyState(host);
    return engine.getUnsavedProtectionFingerprint(live);
  };

  let confirmedBundle: {
    modalToken: string;
    chatId: string | null;
    sessionId: string | null;
    branchId: string | null;
    fingerprint: string;
    method: 'verified_file' | 'downloaded_ack' | 'copied_ack' | 'account_temp';
  } | null = null;
  let pendingDownloadFp: string | null = null;

  // Privacy checkboxes MUST default to FALSE on every open!
  const el = deps.modal(`
    <div class="canon-modal-head"><h3>抢救未保存内容（默认仅留在本机）</h3><button type="button" class="canon-modal-x" data-modal-x aria-label="关闭">✕</button></div>
    <div class="canon-note warn">
      <b>安全提示：</b>为防覆盖另一端新进度，<b>请勿点击酒馆原生「保存检查点」</b>，也不要在保住正文前直接刷新页面。本工具默认<b>不上传服务器</b>，仅在本机保存待抢救正文与定位锚点。
    </div>
    <div class="canon-card" style="margin:8px 0;padding:8px;">
      <div><b>可选附带内容（默认全部关闭，含额外聊天隐私）：</b></div>
      <label class="checkbox_label" style="display:flex;gap:6px;margin-top:4px;"><input type="checkbox" data-emg-priv="reasoning"><span>附带模型思考过程（reasoning）</span></label>
      <label class="checkbox_label" style="display:flex;gap:6px;margin-top:4px;"><input type="checkbox" data-emg-priv="swipes"><span>附带同一楼层的其他候选回复（swipes）</span></label>
      <label class="checkbox_label" style="display:flex;gap:6px;margin-top:4px;"><input type="checkbox" data-emg-priv="neighbors"><span>附带相邻前后 3 楼上下文</span></label>
    </div>
    ${isUserFileStoreAvailable() ? `
    <div class="canon-card" style="margin:8px 0;padding:8px;">
      <label class="checkbox_label" style="display:flex;gap:6px;"><input type="checkbox" data-emg-account-optin><span>额外在我的酒馆账号（<code>user/files/</code>）保存一份临时安全副本（仅经你主动勾选才上传，最多保留最近 2 份，可随时在下方查看或删除）</span></label>
      <div data-emg-temp-list style="margin-top:6px;"></div>
    </div>` : ''}
    <div class="canon-row" style="flex-wrap:wrap;gap:6px;">
      <button type="button" class="menu_button" data-emg-act="copy">一键复制待抢救正文</button>
      <button type="button" class="menu_button" data-emg-act="export">导出本机应急副本（.json）</button>
    </div>
    <div data-emg-feedback style="margin-top:8px;"></div>
    <label class="checkbox_label" data-emg-ack-wrap hidden style="display:flex;gap:6px;margin-top:6px;">
      <input type="checkbox" data-emg-ack>
      <span>我已确认上述下载文件或复制的正文已妥善保存（若随后又改动了草稿或正文，需重新保存确认）</span>
    </label>
    <div class="canon-row" style="margin-top:10px;">
      ${opts?.allowSafeRefresh ? '<button type="button" class="menu_button" data-emg-act="safe-refresh" disabled>已保住正文，安全刷新同步最新存档</button>' : ''}
      <button type="button" class="menu_button" data-close>返回</button>
    </div>
  `);
  el.id = 'ce-unsaved-emergency';

  // Enforce every checkbox is strictly OFF on open
  el.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach((cb) => { cb.checked = false; });

  const feedbackEl = el.querySelector<HTMLElement>('[data-emg-feedback]')!;
  const ackWrap = el.querySelector<HTMLElement>('[data-emg-ack-wrap]')!;
  const ackCb = el.querySelector<HTMLInputElement>('[data-emg-ack]')!;
  const refreshBtn = el.querySelector<HTMLButtonElement>('[data-emg-act="safe-refresh"]');
  const tempListEl = el.querySelector<HTMLElement>('[data-emg-temp-list]');

  const isConfirmationStillValid = (): boolean => {
    if (!confirmedBundle) return false;
    if (confirmedBundle.modalToken !== modalToken) return false;
    if (!isStillSameTarget() || host.chatId() !== confirmedBundle.chatId) return false;
    const curCamp = engine.campaign();
    if ((curCamp?.sessionId ?? null) !== initialSession || (curCamp?.branchId ?? null) !== initialBranch) return false;
    const nowFp = computeCurrentFp();
    return nowFp === confirmedBundle.fingerprint;
  };

  const syncUnlockState = () => {
    const valid = isConfirmationStillValid();
    if (!valid && confirmedBundle) {
      confirmedBundle = null;
      ackCb.checked = false;
      feedbackEl.innerHTML = '<div class="canon-note warn">检测到正文、草稿、存档或写入锁状态在保存后发生了变化（含等长文字修改），旧确认已自动失效，请重新复制或导出确认。</div>';
    }
    if (refreshBtn) refreshBtn.disabled = !valid;
    if (valid) opts?.onConfirmedProtected?.();
  };

  // Watch live edits on `#send_textarea` or `.edit_textarea` while modal is open so equal-length edits invalidate immediately!
  const onDocInput = () => {
    if (!el.isConnected) {
      document.removeEventListener('input', onDocInput, true);
      return;
    }
    syncUnlockState();
  };
  document.addEventListener('input', onDocInput, true);

  const renderTempCopies = async () => {
    if (!tempListEl) return;
    try {
      const list = await listAccountTempEmergencyCopies();
      if (!el.isConnected) return;
      if (!list.length) {
        tempListEl.innerHTML = '<small class="canon-hint">当前账号暂无已保存的临时应急副本（默认 0 上传）。</small>';
        return;
      }
      tempListEl.innerHTML = `<div class="canon-hint">账号临时应急副本（共 ${list.length}/${MAX_ACCOUNT_TEMP_COPIES} 份）：</div>` +
        list.map((item) => `<div class="canon-row" style="align-items:center;gap:6px;margin-top:4px;">
          <small><code>${esc(item.chatId)}</code> · ${item.charCount} 字 · 校验 ${esc(item.checksum)}</small>
          <button type="button" class="menu_button canon-btn" data-temp-view="${esc(item.fileName)}">取回复制</button>
          <button type="button" class="menu_button canon-btn" data-temp-del="${esc(item.fileName)}">删除</button>
        </div>`).join('');
    } catch {
      tempListEl.innerHTML = '';
    }
  };
  void renderTempCopies();

  const readPrivacySelection = (): EmergencyPrivacyOptions => ({
    includeReasoning: Boolean(el.querySelector<HTMLInputElement>('[data-emg-priv="reasoning"]')?.checked),
    includeOtherSwipes: Boolean(el.querySelector<HTMLInputElement>('[data-emg-priv="swipes"]')?.checked),
    includeNeighborContext: Boolean(el.querySelector<HTMLInputElement>('[data-emg-priv="neighbors"]')?.checked),
  });

  ackCb.addEventListener('change', () => {
    if (!ackCb.checked || !pendingDownloadFp) {
      confirmedBundle = null;
      syncUnlockState();
      return;
    }
    const nowFp = computeCurrentFp();
    if (nowFp !== pendingDownloadFp || !isStillSameTarget()) {
      ackCb.checked = false;
      confirmedBundle = null;
      feedbackEl.innerHTML = '<div class="canon-note err">待抢救内容或聊天目标在触发下载后已发生变化，请重新导出最新内容后再确认。</div>';
      syncUnlockState();
      return;
    }
    confirmedBundle = {
      modalToken,
      chatId: intendedChat,
      sessionId: initialSession,
      branchId: initialBranch,
      fingerprint: nowFp,
      method: 'downloaded_ack',
    };
    syncUnlockState();
  });

  el.addEventListener('click', async (ev) => {
    const target = ev.target as HTMLElement | null;
    if (!target) return;

    const viewFile = target.closest<HTMLElement>('[data-temp-view]')?.dataset.tempView;
    if (viewFile) {
      try {
        const saved = await readAccountTempEmergencyCopy(viewFile);
        if (!saved) {
          feedbackEl.innerHTML = '<div class="canon-note err">未找到该临时副本。</div>';
          return;
        }
        const ok = await deps.copyText(saved.primaryTextToRescue);
        feedbackEl.innerHTML = ok
          ? `<div class="canon-note">已从临时副本复制 ${saved.primaryTextToRescue.length} 字正文到剪贴板。</div>`
          : `<div class="canon-note warn">剪贴板自动复制受限，请手动复制下方正文：</div><textarea class="text_pole" rows="4" readonly>${esc(saved.primaryTextToRescue)}</textarea>`;
      } catch (err) {
        feedbackEl.innerHTML = `<div class="canon-note err">${esc((err as Error).message)}</div>`;
      }
      return;
    }

    const delFile = target.closest<HTMLElement>('[data-temp-del]')?.dataset.tempDel;
    if (delFile) {
      await deleteAccountTempEmergencyCopy(delFile);
      feedbackEl.innerHTML = '<div class="canon-note">已从酒馆账号删除该份临时应急副本。</div>';
      await renderTempCopies();
      return;
    }

    const actBtn = target.closest<HTMLButtonElement>('[data-emg-act]');
    if (!actBtn) return;
    const act = actBtn.dataset.emgAct;

    if (act === 'copy') {
      if (host.chatId() !== intendedChat) {
        feedbackEl.innerHTML = '<div class="canon-note err">当前聊天已切换，请关闭窗口并在目标聊天重新打开。</div>';
        return;
      }
      const live = collectLiveHostEmergencyState(host);
      const emg = engine.exportUnsavedEmergencyCopy({
        ...live,
        privacy: readPrivacySelection(),
      });
      if (!emg.payload.primaryTextToRescue.trim()) {
        feedbackEl.innerHTML = '<div class="canon-note warn">当前没有检测到非空的待复制正文。</div>';
        return;
      }
      const ok = await deps.copyText(emg.payload.primaryTextToRescue);
      if (!ok) {
        confirmedBundle = null;
        ackWrap.hidden = true;
        feedbackEl.innerHTML = '<div class="canon-note err">复制到剪贴板失败，未解锁后续刷新操作。请改试「导出本机应急副本」。</div>';
        syncUnlockState();
        return;
      }
      pendingDownloadFp = emg.unsavedFingerprint;
      ackCb.checked = false;
      ackWrap.hidden = false;
      feedbackEl.innerHTML = `<div class="canon-note">已复制 ${emg.payload.primaryTextToRescue.length} 字待抢救正文到剪贴板（指纹：<code>${esc(emg.unsavedFingerprint.slice(0, 10))}</code>）。请先粘贴核对无误后，勾选下方确认框。</div>`;
      syncUnlockState();
      return;
    }

    if (act === 'export') {
      if (!isStillSameTarget()) {
        confirmedBundle = null;
        pendingDownloadFp = null;
        ackCb.checked = false;
        ackWrap.hidden = true;
        feedbackEl.innerHTML = '<div class="canon-note err">当前聊天或存档状态已切换，已中止导出。</div>';
        syncUnlockState();
        return;
      }
      try {
        const live = collectLiveHostEmergencyState(host);
        const emg = engine.exportUnsavedEmergencyCopy({
          ...live,
          privacy: readPrivacySelection(),
        });
        const res = await exportLocalFileHonest(emg.suggestedFilename, emg.json);
        if (!isStillSameTarget()) {
          confirmedBundle = null;
          pendingDownloadFp = null;
          ackCb.checked = false;
          ackWrap.hidden = true;
          feedbackEl.innerHTML = '<div class="canon-note err">导出等待期间聊天已切换，旧确认已作废，请在新窗口重新导出。</div>';
          syncUnlockState();
          return;
        }
        const optInAccount = Boolean(el.querySelector<HTMLInputElement>('[data-emg-account-optin]')?.checked);
        let accountNote = '';
        if (optInAccount && res.status !== 'cancelled' && res.status !== 'failed') {
          try {
            await saveOptInAccountTempEmergencyCopy(emg.payload, emg.json);
            accountNote = ' 同时已按你的勾选在账号临时区保存 1 份副本（最多保留最近 2 份）。';
            await renderTempCopies();
          } catch (err) {
            accountNote = ` 账号临时副本保存失败：${(err as Error).message}`;
          }
        }
        if (res.status === 'cancelled' || res.status === 'failed') {
          confirmedBundle = null;
          pendingDownloadFp = null;
          ackCb.checked = false;
          ackWrap.hidden = true;
          feedbackEl.innerHTML = `<div class="canon-note err">${esc(res.messageZh + accountNote)}</div>`;
          syncUnlockState();
          return;
        }
        if (res.status === 'verified_written') {
          confirmedBundle = {
            modalToken,
            chatId: intendedChat,
            sessionId: initialSession,
            branchId: initialBranch,
            fingerprint: emg.unsavedFingerprint,
            method: 'verified_file',
          };
          pendingDownloadFp = emg.unsavedFingerprint;
          ackWrap.hidden = true;
          feedbackEl.innerHTML = `<div class="canon-note">${esc(res.messageZh + accountNote)}</div>`;
          syncUnlockState();
          return;
        }
        // Standard browser download (`triggered_unverified`): require explicit checkbox confirmation before unlocking!
        confirmedBundle = null;
        pendingDownloadFp = emg.unsavedFingerprint;
        ackCb.checked = false;
        ackWrap.hidden = false;
        feedbackEl.innerHTML = `<div class="canon-note warn">${esc(res.messageZh + accountNote)}</div>`;
        syncUnlockState();
      } catch (err) {
        confirmedBundle = null;
        pendingDownloadFp = null;
        ackCb.checked = false;
        ackWrap.hidden = true;
        feedbackEl.innerHTML = `<div class="canon-note err">应急导出异常（${esc((err as Error)?.message || String(err))}），未解锁危险操作。</div>`;
        syncUnlockState();
      }
      return;
    }

    if (act === 'safe-refresh') {
      syncUnlockState();
      if (!isConfirmationStillValid()) return;
      el.remove();
      if (typeof window !== 'undefined' && window.location?.reload) {
        window.location.reload();
      }
    }
  });

  return el;
}

/** Open verified Backup Export dialog (runs in-memory re-import dry-run, auto-switches legacy unreadable pack to rescue backup, and states scope honestly). */
export function openVerifiedBackupExportModal(
  deps: SaveSafetyUiDeps,
  opts?: { forceRescue?: boolean; onVerifiedOrAcknowledged?: (checksum: string) => void },
): HTMLElement | null {
  const { engine, host } = deps;
  if (!engine.campaign()) return null;
  const intendedChat = host.chatId();
  let bundle;
  try {
    bundle = engine.exportBackupBundle({ forceRescue: opts?.forceRescue });
  } catch (err) {
    deps.reportError('export-backup', err);
    return null;
  }

  const isRescue = bundle.format === 'canon-engine-rescue-backup';
  const downgradeBanner = bundle.downgradedToRescue
    ? `<div class="canon-note warn"><b>自动切换为「残余存档抢救包」：</b>检测到本局原资料包当前缺失或为旧版不可直接重导格式（${esc(bundle.rescueReason || '')}），已自动切换为可安全恢复的抢救包格式，避免导出无法重新导入的假完整备份。</div>`
    : '';

  const el = deps.modal(`
    <div class="canon-modal-head"><h3>${isRescue ? '导出残余存档抢救包' : '导出世界织机插件备份'}</h3><button type="button" class="canon-modal-x" data-modal-x aria-label="关闭">✕</button></div>
    <div class="canon-note">${esc(BACKUP_SCOPE_NOTICE_ZH)}</div>
    ${downgradeBanner}
    <div>备份类型：<code>${esc(bundle.format)}</code> · 自检短校验码：<code>${esc(bundle.checksum)}</code></div>
    <div data-exp-feedback style="margin-top:8px;"></div>
    <label class="checkbox_label" data-exp-ack-wrap hidden style="display:flex;gap:6px;margin-top:6px;">
      <input type="checkbox" data-exp-ack>
      <span>我已确认备份文件下载完成并妥善保存（校验码：<code>${esc(bundle.checksum)}</code>）</span>
    </label>
    <div class="canon-row" style="margin-top:10px;gap:6px;flex-wrap:wrap;">
      <button type="button" class="menu_button" data-exp-act="download">${isRescue ? '下载抢救包（.json）' : '下载插件备份（.json）'}</button>
      <button type="button" class="menu_button" data-exp-act="copy-sum">复制短校验码</button>
      <button type="button" class="menu_button" data-close>关闭</button>
    </div>
  `);
  el.id = 'ce-export-backup';

  const feedbackEl = el.querySelector<HTMLElement>('[data-exp-feedback]')!;
  const ackWrap = el.querySelector<HTMLElement>('[data-exp-ack-wrap]')!;
  const ackCb = el.querySelector<HTMLInputElement>('[data-exp-ack]')!;

  ackCb.addEventListener('change', () => {
    if (ackCb.checked && host.chatId() === intendedChat) {
      opts?.onVerifiedOrAcknowledged?.(bundle.checksum);
    }
  });

  el.addEventListener('click', async (ev) => {
    const btn = (ev.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-exp-act]');
    if (!btn) return;
    const act = btn.dataset.expAct;
    if (act === 'copy-sum') {
      const ok = await deps.copyText(bundle.checksum);
      feedbackEl.innerHTML = `<div class="canon-note">${ok ? `已复制校验码 ${esc(bundle.checksum)}` : '复制校验码失败'}</div>`;
      return;
    }
    if (act === 'download') {
      if (host.chatId() !== intendedChat) {
        feedbackEl.innerHTML = '<div class="canon-note err">当前聊天已切换，请回到原聊天重新导出。</div>';
        return;
      }
      const res = await exportLocalFileHonest(bundle.suggestedFilename, bundle.json);
      if (res.status === 'verified_written') {
        ackWrap.hidden = true;
        feedbackEl.innerHTML = `<div class="canon-note">${esc(res.messageZh)}</div>`;
        opts?.onVerifiedOrAcknowledged?.(bundle.checksum);
      } else if (res.status === 'triggered_unverified') {
        ackCb.checked = false;
        ackWrap.hidden = false;
        feedbackEl.innerHTML = `<div class="canon-note warn">${esc(res.messageZh)}</div>`;
      } else {
        ackCb.checked = false;
        ackWrap.hidden = true;
        feedbackEl.innerHTML = `<div class="canon-note err">${esc(res.messageZh)}</div>`;
      }
    }
  });

  return el;
}

/** 3-Path Rescue Recovery Wizard (`same_pack`, `replacement_pack` with collision mapping/read-only archive, `chat_only`). */
export function openRescueRecoveryWizard(
  deps: SaveSafetyUiDeps,
  opts?: { rescueFileText?: string },
): HTMLElement {
  const { engine, host } = deps;
  const intendedChat = host.chatId();
  const initialCamp = engine.campaign();
  let backupUnlocked = Boolean(opts?.rescueFileText); // importing an already-exported rescue file already has the file; live save requires rescue export first!
  let selectedMode: 'same_pack' | 'replacement_pack' | 'chat_only' = 'same_pack';
  let chosenPackText = '';
  let chosenPackName = '';

  const el = deps.modal(`
    <div class="canon-modal-head"><h3>抢救与恢复存档（3 条安全路径）</h3><button type="button" class="canon-modal-x" data-modal-x aria-label="关闭">✕</button></div>
    <div class="canon-note">保留本局有效记录、手动标记、人物关系、背包物品与资产流水；跨包同编号会自动检查 <code>pack_id</code>、名称与类型，绝不静默张冠李戴。</div>
    ${!backupUnlocked ? `
    <div class="canon-card" style="margin:8px 0;padding:8px;" data-rescue-step1>
      <b>第 1 步（必做保护）：先导出当前存档的残余抢救包</b>
      <div class="canon-row" style="margin-top:6px;">
        <button type="button" class="menu_button" data-rescue-act="export-first">导出残余抢救包（解锁下方转换）</button>
      </div>
      <div data-rescue-exp-status style="margin-top:6px;"></div>
    </div>` : ''}
    <div class="canon-card" style="margin:8px 0;padding:8px;">
      <b>选择恢复路径：</b>
      <label style="display:flex;gap:6px;margin-top:6px;"><input type="radio" name="ce-rescue-mode" value="same_pack" checked><span>路径 1：找回完全相同的原资料包文件（0 模型调用 · 无损接回全部关系与事件）</span></label>
      <label style="display:flex;gap:6px;margin-top:6px;"><input type="radio" name="ce-rescue-mode" value="replacement_pack"><span>路径 2：改用新版或替代资料包（自动核对同 ID 碰撞，存疑项只读归档不丢数据）</span></label>
      <label style="display:flex;gap:6px;margin-top:6px;"><input type="radio" name="ce-rescue-mode" value="chat_only"><span>路径 3：转为纯聊天自由世界（保留既有手记、关系、物品与流水，旧包事件只读归档）</span></label>
      <div data-rescue-file-row class="canon-row" style="margin-top:8px;align-items:center;gap:8px;">
        <button type="button" class="menu_button" data-rescue-act="pick-pack">选择资料包文件（.json）</button>
        <span data-rescue-pack-label class="canon-hint">尚未选择文件</span>
        <input type="file" accept=".json,application/json" data-rescue-pack-input style="display:none;">
      </div>
    </div>
    <div data-rescue-preview style="margin-top:8px;"></div>
    <label class="checkbox_label" data-rescue-collision-wrap hidden style="display:flex;gap:6px;margin-top:6px;">
      <input type="checkbox" data-rescue-collision-ack>
      <span>我已核对上述跨包编号差异，同意将无法确认同一实体的旧记录安全归入「只读历史归档」（不静默错配）</span>
    </label>
    <div data-rescue-status style="margin-top:8px;"></div>
    <div class="canon-row" style="margin-top:10px;">
      <button type="button" class="menu_button" data-rescue-act="apply" disabled>确认执行恢复（0 自动模型调用）</button>
      <button type="button" class="menu_button" data-close>取消</button>
    </div>
  `);
  el.id = 'ce-rescue-wizard';

  const fileRow = el.querySelector<HTMLElement>('[data-rescue-file-row]')!;
  const packInput = el.querySelector<HTMLInputElement>('[data-rescue-pack-input]')!;
  const packLabel = el.querySelector<HTMLElement>('[data-rescue-pack-label]')!;
  const previewBox = el.querySelector<HTMLElement>('[data-rescue-preview]')!;
  const collisionWrap = el.querySelector<HTMLElement>('[data-rescue-collision-wrap]')!;
  const collisionAck = el.querySelector<HTMLInputElement>('[data-rescue-collision-ack]')!;
  const applyBtn = el.querySelector<HTMLButtonElement>('[data-rescue-act="apply"]')!;
  const statusEl = el.querySelector<HTMLElement>('[data-rescue-status]')!;
  const expStatusEl = el.querySelector<HTMLElement>('[data-rescue-exp-status]');

  let currentHasCollisions = false;
  let currentPreviewOk = false;

  const refreshPreview = () => {
    fileRow.hidden = selectedMode === 'chat_only';
    if (selectedMode !== 'chat_only' && !chosenPackText) {
      currentPreviewOk = false;
      currentHasCollisions = false;
      collisionWrap.hidden = true;
      previewBox.innerHTML = '<div class="canon-hint">请先选择用于恢复的资料包 JSON 文件。</div>';
      applyBtn.disabled = true;
      return;
    }
    const res = engine.previewRescueRecoveryReadOnly({
      rescueText: opts?.rescueFileText,
      mode: selectedMode,
      packText: selectedMode === 'chat_only' ? undefined : chosenPackText,
    });
    if (!res.ok || !res.mapping) {
      currentPreviewOk = false;
      currentHasCollisions = false;
      collisionWrap.hidden = true;
      previewBox.innerHTML = `<div class="canon-note err">${esc(res.errorZh || '预览校验未通过')}</div>`;
      applyBtn.disabled = true;
      return;
    }
    currentPreviewOk = true;
    const m = res.mapping;
    currentHasCollisions = m.ambiguousCollisions.length > 0;
    collisionWrap.hidden = !currentHasCollisions;
    const collisionListHtml = currentHasCollisions
      ? `<div class="canon-note warn"><b>检测到 ${m.ambiguousCollisions.length} 项跨资料包同编号冲突：</b><ul class="canon-list">${m.ambiguousCollisions.slice(0, 8).map((c) => `<li><code>${esc(c.oldId)}</code>：${esc(c.reasonZh)}</li>`).join('')}</ul></div>`
      : '';
    previewBox.innerHTML = `<div class="canon-note">
      <b>只读恢复预览（${esc(res.targetPackSummary?.title || '')} v${esc(res.targetPackSummary?.version || '')}）：</b><br>
      可直接安全继承实体：${m.safeAutoMappedEntities.length} 项 · 转为隔离运行时实体保留资产/关系：${m.unmappedEntityIds.length} 项 · 只读归档旧事件：${m.unmappedEventIds.length} 项
    </div>${collisionListHtml}`;
    applyBtn.disabled = !backupUnlocked || !currentPreviewOk || (currentHasCollisions && !collisionAck.checked);
  };

  el.querySelectorAll<HTMLInputElement>('input[name="ce-rescue-mode"]').forEach((r) => {
    r.addEventListener('change', () => {
      selectedMode = r.value as typeof selectedMode;
      collisionAck.checked = false;
      refreshPreview();
    });
  });

  collisionAck.addEventListener('change', () => {
    applyBtn.disabled = !backupUnlocked || !currentPreviewOk || (currentHasCollisions && !collisionAck.checked);
  });

  packInput.addEventListener('change', async () => {
    const f = packInput.files?.[0];
    packInput.value = '';
    if (!f) return;
    const navBefore = engine.getNavigationEpoch?.() ?? 0;
    const bindBefore = engine.getBindingEpoch?.() ?? 0;
    const text = await f.text();
    if (
      host.chatId() !== intendedChat
      || (!opts?.rescueFileText && engine.campaign() !== initialCamp)
      || (engine.getNavigationEpoch && engine.getNavigationEpoch() !== navBefore)
      || (engine.getBindingEpoch && engine.getBindingEpoch() !== bindBefore)
      || !deps.isWriter()
    ) {
      statusEl.innerHTML = '<div class="canon-note err">读取资料包期间聊天、绑定状态或写入锁已变化，已自动丢弃本次文件选择。</div>';
      return;
    }
    chosenPackName = f.name;
    chosenPackText = text;
    packLabel.textContent = `${chosenPackName} (${Math.max(1, Math.round(chosenPackText.length / 1024))} KB)`;
    collisionAck.checked = false;
    refreshPreview();
  });

  el.addEventListener('click', async (ev) => {
    const btn = (ev.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-rescue-act]');
    if (!btn) return;
    const act = btn.dataset.rescueAct;
    if (act === 'pick-pack') {
      packInput.value = '';
      packInput.click();
      return;
    }
    if (act === 'export-first') {
      if (host.chatId() !== intendedChat || engine.campaign() !== initialCamp || !initialCamp) {
        if (expStatusEl) expStatusEl.innerHTML = '<div class="canon-note err">当前聊天已变化，请关闭后重试。</div>';
        return;
      }
      const bundle = engine.exportBackupBundle({ forceRescue: true });
      const res = await exportLocalFileHonest(bundle.suggestedFilename, bundle.json);
      if (res.status === 'verified_written') {
        backupUnlocked = true;
        if (expStatusEl) expStatusEl.innerHTML = `<div class="canon-note">${esc(res.messageZh)} 已解锁恢复执行按钮。</div>`;
        refreshPreview();
      } else if (res.status === 'triggered_unverified') {
        if (expStatusEl) {
          expStatusEl.innerHTML = `<div class="canon-note warn">${esc(res.messageZh)}</div>
            <label class="checkbox_label" style="display:flex;gap:6px;margin-top:4px;"><input type="checkbox" data-rescue-dl-ack><span>我已确认抢救包下载完成（解锁下方恢复按钮）</span></label>`;
          expStatusEl.querySelector<HTMLInputElement>('[data-rescue-dl-ack]')?.addEventListener('change', (e2) => {
            backupUnlocked = (e2.target as HTMLInputElement).checked;
            refreshPreview();
          });
        }
      } else {
        backupUnlocked = false;
        if (expStatusEl) expStatusEl.innerHTML = `<div class="canon-note err">${esc(res.messageZh)}</div>`;
        refreshPreview();
      }
      return;
    }
    if (act === 'apply') {
      if (!backupUnlocked || !currentPreviewOk) return;
      if (host.chatId() !== intendedChat || (!opts?.rescueFileText && engine.campaign() !== initialCamp)) {
        statusEl.innerHTML = '<div class="canon-note err">等待期间聊天或存档已变化，已中止恢复。</div>';
        return;
      }
      applyBtn.disabled = true;
      try {
        const res = await engine.applyRescueRecovery({
          rescueText: opts?.rescueFileText,
          mode: selectedMode,
          packText: selectedMode === 'chat_only' ? undefined : chosenPackText,
          acknowledgeCollisions: collisionAck.checked,
        });
        const newSession = engine.campaign()?.sessionId;
        if (newSession) deps.acquireLockForSession(newSession);
        el.remove();
        deps.toast(
          'info',
          `存档恢复成功（${res.packId}@${res.packVersion} · 归档旧记录 ${res.archivedBundles} 批 · 待处理差异 ${res.pendingFloors} 楼 · 0 自动模型调用）。已保留回退快照。`,
        );
        deps.refreshUi();
      } catch (err) {
        applyBtn.disabled = false;
        statusEl.innerHTML = `<div class="canon-note err">${esc((err as Error)?.message || String(err))}</div>`;
      }
    }
  });

  refreshPreview();
  return el;
}

/** 6-Item Read-Only Import Preview & Format Dispatch Modal (handles full backup, rescue backup, emergency copy, and `.jsonl` safely). */
export function openSmartImportFileModal(deps: SaveSafetyUiDeps, rawText: string): HTMLElement {
  const { engine, host } = deps;
  const intendedChat = host.chatId();
  const pinnedTarget = host.captureTarget ? host.captureTarget() : null;
  const initialNavEpoch = engine.getNavigationEpoch?.() ?? 0;
  const initialBindEpoch = engine.getBindingEpoch?.() ?? 0;
  const initialCamp = engine.campaign();
  const rec = engine.recognizeImportFile(rawText);

  if (rec.kind === 'canon-engine-unsaved-emergency' && rec.emergencyCopy) {
    const emg = rec.emergencyCopy;
    const el = deps.modal(`
      <div class="canon-modal-head"><h3>取回未保存内容应急副本（只读提取 · 不覆盖整档）</h3><button type="button" class="canon-modal-x" data-modal-x aria-label="关闭">✕</button></div>
      <div class="canon-note warn">这是「未保存内容应急副本」，仅含待抢救正文与定位锚点，<b>系统已阻止将其当作完整存档覆盖当前局</b>。你可以在此安全复制或查看其中的正文。</div>
      <div>来源聊天：<code>${esc(emg.anchor.chatId || '未知')}</code> · 楼层记录数：${emg.messages.length} · 校验指纹：<code>${esc(emg.unsavedFingerprint.slice(0, 12))}</code></div>
      <textarea class="text_pole" rows="8" readonly style="margin-top:8px;">${esc(emg.primaryTextToRescue)}</textarea>
      <div data-emg-read-status style="margin-top:6px;"></div>
      <div class="canon-row" style="margin-top:8px;">
        <button type="button" class="menu_button" data-copy-rescued>一键复制抢救正文</button>
        <button type="button" class="menu_button" data-close>关闭</button>
      </div>
    `);
    el.id = 'ce-import-emergency-view';
    el.querySelector('[data-copy-rescued]')?.addEventListener('click', async () => {
      const ok = await deps.copyText(emg.primaryTextToRescue);
      const st = el.querySelector<HTMLElement>('[data-emg-read-status]');
      if (st) st.innerHTML = `<div class="canon-note">${ok ? '已复制抢救正文到剪贴板。' : '复制失败，请直接在上方文本框全选复制。'}</div>`;
    });
    return el;
  }

  if (rec.canImportAsRescue && rec.rescueBackup) {
    return openRescueRecoveryWizard(deps, { rescueFileText: rawText });
  }

  if (!rec.ok || rec.kind !== 'canon-engine-backup') {
    const el = deps.modal(`
      <div class="canon-modal-head"><h3>无法作为完整备份导入</h3><button type="button" class="canon-modal-x" data-modal-x aria-label="关闭">✕</button></div>
      <div class="canon-note err">${esc(rec.errorZh || rec.errorEn || '文件格式不支持或已损坏，当前存档未受任何影响。')}</div>
      <div class="canon-row"><button type="button" class="menu_button" data-close>关闭</button></div>
    `);
    el.id = 'ce-import-rejected';
    return el;
  }

  // Full backup: run 6-item L1 read-only preview (0 writes, 0 uploads, 0 model calls!)
  const preview = engine.previewImportBackupReadOnly(rawText);
  if (!preview.ok) {
    const el = deps.modal(`
      <div class="canon-modal-head"><h3>导入预览未通过</h3><button type="button" class="canon-modal-x" data-modal-x aria-label="关闭">✕</button></div>
      <div class="canon-note err">${esc(preview.errorZh || '无法预览该备份文件')}</div>
      <div class="canon-row"><button type="button" class="menu_button" data-close>关闭</button></div>
    `);
    el.id = 'ce-import-rejected';
    return el;
  }

  const canRestoreOriginal = preview.allowedModes.includes('restore_original');
  const canMigrateSettings = Boolean(initialCamp);
  let chosenMode: ImportModeChoice = preview.recommendedMode;

  const unsavedGuardHtml = preview.currentSaveHasUnsavedRisk
    ? `<div class="canon-note err"><b>注意：</b>当前聊天存在尚未保存成功的更改！建议先点击「先导出当前未保存应急副本」保住内容后再导入。
        <div class="canon-row" style="margin-top:6px;"><button type="button" class="menu_button" data-imp-act="rescue-current">先导出当前未保存应急副本</button></div>
      </div>`
    : '';

  const el = deps.modal(`
    <div class="canon-modal-head"><h3>导入备份六项只读核对（0 写盘 · 0 自动调用）</h3><button type="button" class="canon-modal-x" data-modal-x aria-label="关闭">✕</button></div>
    ${unsavedGuardHtml}
    <div class="canon-card" style="margin:8px 0;padding:8px;">
      <div><b>① 资料包核对：</b>${esc(preview.packCheck.title)} v${esc(preview.packCheck.version)}（<code>${esc(preview.packCheck.packId)}</code> · hash <code>${esc(preview.packCheck.packHash.slice(0, 12))}</code>）</div>
      <div style="margin-top:4px;"><b>② 聊天与分支身份：</b>${esc(preview.identityCheck.explanationZh)}</div>
      <div style="margin-top:4px;"><b>③ 逐楼消息核对（编号+候选+正文+顺序）：</b>连续精确匹配 <b>${preview.floorCheck.exactPrefixCount} / ${preview.floorCheck.currentFloorCount}</b> 楼（备份记录 ${preview.floorCheck.backupFloorCount} 楼）${preview.floorCheck.hasSameTextDifferentVariant ? ' · <b>检测到同正文但候选回复已切换</b>' : ''}${preview.floorCheck.hasEphemeralOrMissingIds ? ' · <b>存在未打标或重复标识楼层（不虚报匹配）</b>' : ''}</div>
      <div style="margin-top:4px;"><b>④ 可直接复用进度：</b>可复用剧情 ${preview.reusableProgress.reusableStoryFloors} 楼 · 备份原剧情时间 ${esc(preview.reusableProgress.backupClockLabel)} → 导入后即时时间 <b>${esc(preview.reusableProgress.reusableClockLabel)}</b>${preview.reusableProgress.clockWouldRegress ? ' <span style="color:#d97706;">（存在未复用差异楼层，时间停在最后一致前缀处）</span>' : ''}</div>
      <div style="margin-top:4px;"><b>⑤ 首个差异位置与类型：</b>${preview.firstDivergence.floorNumber !== null ? `第 #${preview.firstDivergence.floorNumber} 楼（<code>${esc(preview.firstDivergence.kind)}</code>）· ` : ''}${esc(preview.firstDivergence.summaryZh)}</div>
      <div style="margin-top:4px;"><b>⑥ 需重算范围与费用：</b>${esc(preview.recomputeScope.summaryZh)}</div>
    </div>
    <div class="canon-card" style="margin:8px 0;padding:8px;">
      <b>选择导入方式：</b>
      <label style="display:flex;gap:6px;margin-top:6px;${canRestoreOriginal ? '' : 'opacity:0.55;'}">
        <input type="radio" name="ce-import-mode" value="restore_original" ${chosenMode === 'restore_original' ? 'checked' : ''} ${canRestoreOriginal ? '' : 'disabled'}>
        <span><b>恢复原存档</b>（仅限已确证同一聊天与原分支时可用；沿用原存档身份）</span>
      </label>
      <label style="display:flex;gap:6px;margin-top:6px;">
        <input type="radio" name="ce-import-mode" value="fork_independent" ${chosenMode === 'fork_independent' ? 'checked' : ''}>
        <span><b>创建独立副本</b>（跨聊天默认推荐：导入边界即签发全新独立身份，可重开且与原存档互不串写历史与缓存）</span>
      </label>
      ${canMigrateSettings ? `
      <label style="display:flex;gap:6px;margin-top:6px;">
        <input type="radio" name="ce-import-mode" value="migrate_settings_only" ${chosenMode === 'migrate_settings_only' ? 'checked' : ''}>
        <span><b>仅迁移可用设定</b>（只把备份中的节奏、收束策略与本局静默屏蔽迁入当前局，不覆盖当前剧情进度）</span>
      </label>` : ''}
    </div>
    <div data-imp-status style="margin-top:8px;"></div>
    <div class="canon-row" style="margin-top:10px;">
      <button type="button" class="menu_button" data-imp-act="confirm">确认导入（0 自动模型调用）</button>
      <button type="button" class="menu_button" data-close>取消（0 改动）</button>
    </div>
  `);
  el.id = 'ce-import-preview';

  el.querySelectorAll<HTMLInputElement>('input[name="ce-import-mode"]').forEach((r) => {
    r.addEventListener('change', () => {
      chosenMode = r.value as ImportModeChoice;
    });
  });

  const confirmBtn = el.querySelector<HTMLButtonElement>('[data-imp-act="confirm"]')!;
  const statusEl = el.querySelector<HTMLElement>('[data-imp-status]')!;

  el.addEventListener('click', async (ev) => {
    const btn = (ev.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-imp-act]');
    if (!btn) return;
    const act = btn.dataset.impAct;
    if (act === 'rescue-current') {
      openUnsavedEmergencyModal(deps);
      return;
    }
    if (act === 'confirm') {
      if (!deps.isWriter()) {
        statusEl.innerHTML = '<div class="canon-note err">当前标签页为只读状态，请切回占用本局的主标签页导入。</div>';
        return;
      }
      if (
        host.chatId() !== intendedChat
        || engine.campaign() !== initialCamp
        || (pinnedTarget && host.matchesTarget && !host.matchesTarget(pinnedTarget))
        || (engine.getNavigationEpoch && engine.getNavigationEpoch() !== initialNavEpoch)
        || (engine.getBindingEpoch && engine.getBindingEpoch() !== initialBindEpoch)
      ) {
        statusEl.innerHTML = '<div class="canon-note err">预览后聊天、导航代次或存档已切换（含 A→B→A 或同聊重绑），已阻止导入，请重新选择文件预览。</div>';
        return;
      }
      confirmBtn.disabled = true;
      try {
        const res = await engine.importBackup(rawText, {
          mode: chosenMode,
          expectedPreviewFingerprint: preview.previewFingerprint,
          switchToCopy: true,
        });
        const newSession = engine.campaign()?.sessionId;
        if (newSession && !res.newChatId) deps.acquireLockForSession(newSession);
        el.remove();
        if (res.newChatId) {
          deps.toast('info', `已安全创建独立聊天副本「${res.newChatId}」（原两份存档均完好未覆盖）。`);
        } else if (res.mode === 'migrate_settings_only') {
          deps.toast('info', '已仅迁移可用本局设定并读回确认（当前剧情进度未改动）。');
        } else {
          deps.toast('info', `导入成功并经读回确认（连续复用 ${res.matchedMessages}/${res.total} 楼 · 待处理差异 ${res.pendingFloors} 楼 · 0 自动模型调用）。`);
        }
        deps.refreshUi();
      } catch (err) {
        confirmBtn.disabled = false;
        statusEl.innerHTML = `<div class="canon-note err">${esc((err as Error)?.message || String(err))}</div>`;
      }
    }
  });

  return el;
}

/** Pre-upgrade / Pre-rescue Rollback Confirmation Modal (re-checks checksum + new story progress before rolling back). */
export function openRollbackUpgradeModal(deps: SaveSafetyUiDeps): HTMLElement | null {
  const { engine, host } = deps;
  const intendedChat = host.chatId();
  const initialCamp = engine.campaign();
  const check = engine.checkUpgradeRollback();
  if (!check.available) {
    deps.toast('info', check.summaryZh);
    return null;
  }

  const el = deps.modal(`
    <div class="canon-modal-head"><h3>回退到升级 / 抢救前快照</h3><button type="button" class="canon-modal-x" data-modal-x aria-label="关闭">✕</button></div>
    <div class="canon-note ${check.checksumValid ? (check.hasNewStoryProgress ? 'warn' : '') : 'err'}">${esc(check.summaryZh)}</div>
    ${check.checksumValid && check.hasNewStoryProgress ? `
    <label class="checkbox_label" style="display:flex;gap:6px;margin-top:8px;">
      <input type="checkbox" data-rb-discard-ack>
      <span>我已知晓升级后有新进度（+${check.newFloorsDelta} 楼），确认回退到升级前的插件存档状态（聊天正文不会被删除）</span>
    </label>` : ''}
    <div data-rb-status style="margin-top:8px;"></div>
    <div class="canon-row" style="margin-top:10px;">
      <button type="button" class="menu_button" data-rb-confirm ${!check.checksumValid || check.hasNewStoryProgress ? 'disabled' : ''}>确认回退并读回保存</button>
      <button type="button" class="menu_button" data-close>取消</button>
    </div>
  `);
  el.id = 'ce-rollback-upgrade';

  const ackCb = el.querySelector<HTMLInputElement>('[data-rb-discard-ack]');
  const confirmBtn = el.querySelector<HTMLButtonElement>('[data-rb-confirm]')!;
  const statusEl = el.querySelector<HTMLElement>('[data-rb-status]')!;

  ackCb?.addEventListener('change', () => {
    confirmBtn.disabled = !check.checksumValid || !ackCb.checked;
  });

  confirmBtn.addEventListener('click', async () => {
    if (host.chatId() !== intendedChat || engine.campaign() !== initialCamp) {
      statusEl.innerHTML = '<div class="canon-note err">聊天或存档已变化，请关闭后重新核对。</div>';
      return;
    }
    confirmBtn.disabled = true;
    try {
      await engine.rollbackCampaignUpgrade({ allowDiscardNewProgress: Boolean(ackCb?.checked) });
      el.remove();
      deps.toast('info', '已回退到升级/抢救前快照并完成服务器读回确认。');
      deps.refreshUi();
    } catch (err) {
      confirmBtn.disabled = false;
      statusEl.innerHTML = `<div class="canon-note err">${esc((err as Error)?.message || String(err))}</div>`;
    }
  });

  return el;
}
