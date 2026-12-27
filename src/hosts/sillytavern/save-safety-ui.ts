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
import { offlineNow, recoveryNotice } from './recovery-view';
import { blindPack, maintenance, packAdvice, pinMaintenance } from './maintenance';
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
  opts?: { preferFilePicker?: boolean; requireReadback?: boolean; stillCurrent?: () => boolean },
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
      if (opts?.stillCurrent && !opts.stillCurrent())
        return { status: 'cancelled', checksum, messageZh: '预览已失效，未写入文件。请重新导出。' };
      const writable = await handle.createWritable();
      let writeFinished = false;
      try {
        await writable.write(text);
        await writable.close();
        writeFinished = true;
      } catch (streamErr) {
        if (!writeFinished && typeof writable?.abort === 'function') {
          await writable.abort().catch(() => undefined);
        }
        throw streamErr;
      }
      if (opts?.requireReadback && (typeof handle.getFile !== 'function' || await (await handle.getFile()).text() !== text))
        return { status: 'failed', checksum, messageZh: '未能读回相同的文件内容。请重新下载或复制文字。' };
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
        messageZh: /\bENOSPC\b/.test(String((err as Error)?.message))
          ? '设备空间不足（ENOSPC），备份未确认。请清理空间后重试。'
          : '文件写入或关闭失败，未确认备份。请检查权限和剩余空间再试。',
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
      messageZh: '浏览器没有开始下载，请检查下载权限。',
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
  // Only for legacy adapters whose lock belongs to a campaign. Luker owns a chat-file lock
  // across binding changes; index.ts alone acquires/releases it when the host changes files.
  releaseLock?: () => void;
  acquireLockForSession?: (sessionId: string) => void;
  modal: (html: string, opts?: { onDismiss?: (byUser?: boolean) => void | boolean }) => HTMLElement;
  confirmDialog: (message: string, title?: string) => Promise<boolean>;
  copyText: (text: string) => Promise<boolean>;
  toast: (level: 'info' | 'error' | 'warning', msg: string) => void;
  reportError: (action: string, error: unknown) => void;
  refreshUi: () => void;
  syncAutoHideNow: () => void;
  onReturn?: () => void;
}

function isProtected(engine: CanonEngine) {
  return engine.campaign()?.uiPreferences?.spoilers !== true;
}
function safeError(engine: CanonEngine, err: unknown) {
  return isProtected(engine) ? '尚未确认成功。请先核对当前进度和连接，再重新打开操作。盲玩已隐藏原始报错。'
    : esc((err as Error)?.message || String(err));
}
function guard(deps: SaveSafetyUiDeps, action: string) {
  return maintenance(deps.engine, deps.isWriter(), !!deps.host.writeConflict?.()).reason(action);
}
function onDismiss(deps: SaveSafetyUiDeps, same: () => boolean) {
  return (byUser?: boolean) => {
    if (byUser && deps.onReturn && same()) queueMicrotask(() => { if (same()) deps.onReturn?.(); });
  };
}
const staleMessage = '当前聊天、进度或写入权限已变化。请关闭后重新核对。';
function downloadBackup(bundle: { suggestedFilename: string; json: string }, engine: CanonEngine, valid: () => boolean) {
  const name = isProtected(engine) ? `canon-backup-${Date.now()}.json` : bundle.suggestedFilename;
  return exportLocalFileHonest(name, bundle.json, { requireReadback: true, stillCurrent: valid });
}

/** Unified verified unbind flow used across all UI entry points. */
export async function runUnifiedUnbindFlow(
  deps: SaveSafetyUiDeps,
  opts?: { skipConfirm?: boolean },
): Promise<boolean> {
  const { engine, host } = deps;
  const block = guard(deps, 'unbind');
  if (block) { deps.toast('warning', block); return false; }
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
    deps.toast('error', `服务器解绑状态仍无法读取确认（${isProtected(engine) ? '请检查连接' : probe.detail}），已保持普通写入锁定，避免把旧绑定重新写回服务器。`);
    return false;
  }
  const camp = engine.campaign();
  if (!camp) return false;
  if (!deps.isWriter()) {
    deps.toast('error', '当前标签页处于只读状态（另一标签页正在管理本局），请切回主标签页执行解绑。');
    return false;
  }
  const same = pinMaintenance(engine, host);
  const unsaved = camp.recoveryState?.status === 'unsaved';
  if (!opts?.skipConfirm || unsaved) {
    const ok = await deps.confirmDialog(
      `${unsaved ? '⚠ 当前有未保存的回复，解绑不会恢复这些内容。请先取消并用「保护正文与恢复」导出应急副本。\n' : ''}确定解除本对话与世界织机的绑定吗？\n（仅由本插件自动隐藏的旧楼层会自动恢复显示，系统楼与你手动隐藏的楼层保持原样；聊天正文不会删除。）\n将移除本局的插件进度和手动纠正。如需保留，请先取消并导出插件备份。`,
      '解除绑定',
    );
    if (!ok) return false;
  }
  if (!same() || guard(deps, 'unbind')) {
    deps.toast('warning', '确认期间聊天、绑定代次或写入锁已变化，已取消解绑。');
    return false;
  }
  const res = await engine.unbindCampaign({
    prepareFloorRestore: (targetCamp) => prepareAutoHideRestoreForUnbind(targetCamp),
    onReleaseLock: deps.releaseLock,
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
  const block = guard(deps, 'toggle');
  if (block) { deps.toast('warning', block); return; }
  if (!deps.isWriter()) {
    deps.toast('error', '当前标签页处于只读状态（另一标签页正在占用本局），请切回主标签页操作。');
    return;
  }
  if (camp.enabled) {
    await engine.setEnabled(false);
    if (engine.campaign() !== camp || camp.enabled) return;
    deps.toast('info', '已暂停本局并核对保存。也可从输入栏的魔棒 → 世界织机 → 本局恢复。');
    deps.refreshUi();
    return;
  }

  const same = pinMaintenance(engine, host);
  const preview: PauseResumePreview = await engine.previewResumeReadOnly();
  if (!same() || guard(deps, 'toggle')) { deps.toast('warning', staleMessage); return; }
  const c = preview.counts;
  const diffHtml = preview.hasDifferences
    ? `<div class="canon-note warn">
        <b>暂停期间检测到聊天记录变化（只读预检 · 0 写盘 · 0 模型调用）：</b><br>
        ${esc(preview.summaryZh)}<br>
        <span>暂停前记录：${c.beforePauseFloors} 楼 · 当前：${c.currentFloors} 楼 · 可直接复用：${c.reusableStoryFloors} 楼 · 新增：${c.addedFloors} 楼 · 修改/切换候选：${c.editedOrSwipedFloors} 楼 · 删除：${c.deletedFloors} 楼</span>
        ${preview.firstDivergenceFloor !== null ? `<br><span>首个差异位置：第 #${preview.firstDivergenceFloor} 楼（类型：${esc(preview.divergenceKind)}）</span>` : ''}
      </div>`
    : `<div class="canon-note">${esc(preview.summaryZh)}</div>`;
  const packWarnHtml = !preview.packReady
    ? `<div class="canon-note err">${esc(packAdvice(preview.packStatus))}本局保持暂停。请到存档与维护检查资料包。</div>`
    : '';

  const el = deps.modal(`
    <div class="canon-modal-head"><h3>恢复本局预览（免费只读核对）</h3><button type="button" class="canon-modal-x" data-modal-x aria-label="关闭">✕</button></div>
    ${packWarnHtml}
    ${diffHtml}
    <div class="canon-note">费用说明：点击「确认恢复本局」本身 <b>0 模型调用</b>（不会静默自动补读扣费）。${c.pendingStoryFloors > 0 ? `恢复后若有需要重算的 ${c.pendingStoryFloors} 楼差异，将停在待处理提示，由你自行选择从最新起跑或手动补读（手动全补预计约 ${preview.estimatedManualCalls.min}–${preview.estimatedManualCalls.typical} 次调用）。` : ''}</div>
    <div class="canon-wizard-status" data-resume-status></div>
    <div class="canon-row">
      <button type="button" class="menu_button canon-resume-confirm"${preview.packReady ? '' : ' disabled'}>确认恢复本局（0 自动调用）</button>
      <button type="button" class="menu_button" data-close>取消（保持暂停）</button>
    </div>
  `, { onDismiss: onDismiss(deps, same) });
  el.id = 'ce-resume-preview';

  const confirmBtn = el.querySelector<HTMLButtonElement>('.canon-resume-confirm')!;
  const statusEl = el.querySelector<HTMLElement>('[data-resume-status]')!;
  confirmBtn.addEventListener('click', async () => {
    if (confirmBtn.disabled || !preview.packReady) return;
    if (!same(el) || guard(deps, 'toggle')) {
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
      if ((err as {kind?: string})?.kind === 'stale_response') {
        statusEl.textContent = '恢复预览已失效。请返回「存档与维护」重新检查资料包连接，核对后再恢复。';
        return;
      }
      confirmBtn.disabled = false;
      statusEl.innerHTML = `<div class="canon-note err">${safeError(engine, err)}</div>`;
    }
  });
}

/** Local-first Unsaved Emergency Copy & Copy-Prose Modal (strictly resets privacy options & binds confirmation to content fingerprint). */
export function openUnsavedEmergencyModal(
  deps: SaveSafetyUiDeps,
  opts?: { allowSafeRefresh?: boolean; onConfirmedProtected?: () => void; onReturn?: () => void },
): HTMLElement {
  const { engine, host } = deps;
  const chat = host.chatId(), pin = host.captureTarget?.();
  const nav = engine.getNavigationEpoch?.(), binding = engine.getBindingEpoch?.();
  const camp = engine.campaign(), session = camp?.sessionId, branch = camp?.branchId;
  const allow = opts?.allowSafeRefresh && !engine.hasPendingUnbindVerification?.();
  const sameChat = () => {
    if (host.chatId() !== chat || engine.getNavigationEpoch?.() !== nav || engine.getBindingEpoch?.() !== binding ||
        engine.campaign() !== camp || camp?.sessionId !== session || camp?.branchId !== branch) return false;
    if (!pin) return true;
    const now = host.captureTarget();
    return host.matchesTarget(pin) && now.integrity === pin.integrity &&
      now.chatArrayRef === pin.chatArrayRef && now.chatMetadataRef === pin.chatMetadataRef;
  };
  const inspectLabel = '核对服务器版本';
  const notice = recoveryNotice(camp?.recoveryState.status === 'unsaved', deps.isWriter(), !!host.writeConflict?.(), !camp?.enabled);
  let closed = false, busy = false, sequence = 0;
  let retained = '', confirmed = false, reviewed = '', local = '', confirmingCopy = false;
  let submitted = '', verified = false;
  const el = deps.modal(`
    <div class="canon-modal-head"><h3 id="ce-emg-title">保护正文与恢复</h3>
      <button type="button" class="canon-modal-x" data-modal-x aria-label="返回原页">✕</button></div>
    <div class="ce-emg-body">
      <div class="ce-emg-lead">${notice ? notice.what + notice.safety : '先在本机留一份文字。'} 全程不调用模型。</div>
      <section>
        <h4>1　保住本页文字</h4>
        <p>保留最近回复、待保存的正文和输入框里的草稿。应急文件只能找回文字。</p>
        <div class="ce-emg-actions">
          <button type="button" class="menu_button" data-emg-act="copy">复制正文和草稿</button>
          <button type="button" class="menu_button" data-emg-act="export">下载应急文件</button>
        </div>
        <details data-emg-advanced>
          <summary>下载选项与账号临时副本</summary>
          <p>请勿点击酒馆原生「保存检查点」，以免覆盖另一端的进度。</p>
          <label><input type="checkbox" data-emg-priv="reasoning">附带思考过程</label>
          <label><input type="checkbox" data-emg-priv="swipes">附带其他候选回复</label>
          <label><input type="checkbox" data-emg-priv="neighbors">附带相邻的前后 3 条消息</label>
          ${isUserFileStoreAvailable() ? `<label><input type="checkbox" data-emg-account-optin>下载时也上传到酒馆账号临时区（全账号只留最近 2 份）</label>
          <div data-emg-temp-list></div>` : ''}
        </details>
        <details data-emg-retrieve>
          <summary>找回之前下载的文字</summary>
          <p>只在本机查看，不改聊天。旧文件不能代替本页的保存确认。</p>
          <input type="file" data-emg-file accept=".json,application/json" aria-label="选择本机应急文件">
          <div role="status" data-emg-file-note></div>
          <textarea class="text_pole" rows="5" readonly hidden data-emg-previous aria-label="文件中的正文与草稿"></textarea>
          <button type="button" class="menu_button" data-emg-act="copy-previous" hidden>复制文件里的文字</button>
        </details>
        <div data-emg-feedback role="status" aria-live="polite"></div>
        <label data-emg-ack-wrap hidden><input type="checkbox" data-emg-ack>我已在别处粘贴或打开文件，核对过正文和草稿</label>
      </section>
      ${allow ? `<section>
        <h4>2　只读核对</h4>
        <p data-emg-help>先确认文字已保留。核对不会写入或刷新。</p>
        <div data-emg-version role="status"></div>
        <div data-emg-choice hidden>
          <h4>3　选择保留哪一份</h4>
          <p>刷新会丢弃本页未保存的改动和草稿。若回到「最近的聊天」，请选择原聊天「${esc(chat)}」。另存可保留两份进度，草稿只在第 1 步保留。</p>
        </div>
        <div class="ce-emg-actions">
          <button type="button" class="menu_button" data-emg-act="safe-refresh" disabled>${inspectLabel}</button>
          <button type="button" class="menu_button" data-emg-act="fork" hidden disabled>另存本页为独立副本</button>
        </div>
        <div data-emg-confirm hidden>
          <p>将本页整段聊天和插件记录上传到酒馆的新聊天，可能包括思考过程和其他候选回复。不改原档，不自动切换。</p>
          <div class="ce-emg-actions">
            <button type="button" class="menu_button" data-emg-act="confirm-fork">确认另存完整聊天</button>
            <button type="button" class="menu_button" data-emg-act="cancel-fork">取消另存</button>
          </div>
        </div>
        <div data-emg-result role="status"></div>
      </section>` : '<p>本次只保护文字。请返回原页继续处理。</p>'}
      <button type="button" class="menu_button" data-close>返回原页</button>
    </div>
  `, { onDismiss: byUser => {
    closed = true;
    sequence++;
    document.removeEventListener?.('input', onInput, true);
    window.removeEventListener?.('online', networkChanged);
    window.removeEventListener?.('offline', networkChanged);
    window.visualViewport?.removeEventListener?.('resize', resize);
    window.visualViewport?.removeEventListener?.('scroll', resize);
    if (byUser !== false && el.isConnected && opts?.onReturn && sameChat()) queueMicrotask(() => {
      if (sameChat() && !document.querySelector('dialog[open], #ce-unsaved-emergency')) opts.onReturn?.();
    });
  } });
  el.id = 'ce-unsaved-emergency';
  const get = <T extends HTMLElement = HTMLElement>(selector: string) => el.querySelector<T>(selector);
  const button = (act: string) => get<HTMLButtonElement>(`[data-emg-act="${act}"]`);
  const feedback = get('[data-emg-feedback]')!, ackWrap = get('[data-emg-ack-wrap]')!;
  const ack = get<HTMLInputElement>('[data-emg-ack]')!, refresh = button('safe-refresh'), fork = button('fork');
  const result = get('[data-emg-result]'), version = get('[data-emg-version]'), help = get('[data-emg-help]');
  const account = get<HTMLInputElement>('[data-emg-account-optin]'), tempList = get('[data-emg-temp-list]');
  const file = get<HTMLInputElement>('[data-emg-file]'), fileNote = get('[data-emg-file-note]');
  const previous = get<HTMLTextAreaElement>('[data-emg-previous]'), copyPrevious = button('copy-previous');
  const modal = get('.canon-modal');
  modal?.setAttribute?.('aria-labelledby', 'ce-emg-title');
  el.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach(cb => { cb.checked = false; });
  function resize() {
    const vp = window.visualViewport;
    if (vp && el.style) {
      el.style.height = vp.height + 'px';
      el.style.top = vp.offsetTop + 'px';
    }
  }
  resize();
  window.visualViewport?.addEventListener?.('resize', resize);
  window.visualViewport?.addEventListener?.('scroll', resize);
  const current = () => !closed && el.isConnected && sameChat();
  const privacy = (): EmergencyPrivacyOptions => ({
    includeReasoning: !!get<HTMLInputElement>('[data-emg-priv="reasoning"]')?.checked,
    includeOtherSwipes: !!get<HTMLInputElement>('[data-emg-priv="swipes"]')?.checked,
    includeNeighborContext: !!get<HTMLInputElement>('[data-emg-priv="neighbors"]')?.checked,
  });
  const stamp = (fp: string) => JSON.stringify([fp, camp?.revision, camp?.saveToken, camp?.enabled, deps.isWriter(),
    host.writerCheck?.(), host.writeConflict?.(), privacy(), !!account?.checked, engine.hasPendingUnbindVerification?.()]);
  const unchanged = (proof: string) => current() && proof === stamp(engine.getUnsavedProtectionFingerprint(collectLiveHostEmergencyState(host)));
  // Only capture whole-chat content on deliberate comparisons, never during typing or status refreshes.
  const pageSnapshot = () => JSON.stringify([ctx().chat, ctx().chatMetadata]);
  function clearReview() {
    reviewed = local = '';
    confirmingCopy = false;
    if (version) version.textContent = '';
    if (result && !submitted) result.textContent = '';
  }
  function sync() {
    const locked = !confirmed || busy || offlineNow();
    for (const b of [button('copy'), button('export')]) if (b) b.disabled = busy;
    ack.disabled = busy;
    if (file) file.disabled = busy;
    if (copyPrevious) copyPrevious.disabled = busy;
    if (!refresh || !fork) return;
    const canFork = pin && current() && host.canCreateRecoveryCopy?.(pin);
    refresh.disabled = locked || confirmingCopy;
    refresh.textContent = reviewed ? '读取服务器并刷新本页' : inspectLabel;
    fork.hidden = !reviewed || !!submitted;
    fork.disabled = locked || !canFork || confirmingCopy;
    const choice = get('[data-emg-choice]'), confirm = get('[data-emg-confirm]');
    if (choice) choice.hidden = !reviewed;
    if (confirm) confirm.hidden = !confirmingCopy;
    for (const b of [button('confirm-fork'), button('cancel-fork')]) if (b) b.disabled = busy;
    if (help) help.textContent = offlineNow() ? '网络已断开。本机复制和下载仍可用。'
      : !confirmed ? '先确认文字已保留。核对不会写入或刷新。'
      : !reviewed ? '文字已保留。核对不会写入或刷新。'
      : !canFork && !submitted ? '本页暂时不能另存。请先取得本机写入权。' : '';
  }
  function reset(message = '') {
    sequence++;
    clearReview();
    retained = '';
    confirmed = ack.checked = false;
    ackWrap.hidden = true;
    feedback.textContent = message;
    sync();
  }
  const changed = '正文、草稿、选项或存档状态已变。请重新复制或下载。';
  function onInput(ev?: Event) {
    const target = ev?.target as HTMLElement | undefined;
    if (target && !target.matches?.('#send_textarea, .edit_textarea, [data-emg-priv], [data-emg-account-optin]')) return;
    if (retained || busy) reset(changed);
  }
  function networkChanged() {
    if (busy) reset('网络状态已变，请重新确认。');
    else { clearReview(); sync(); }
  }
  document.addEventListener('input', onInput, true);
  window.addEventListener?.('online', networkChanged);
  window.addEventListener?.('offline', networkChanged);
  ack.addEventListener('change', () => {
    clearReview();
    if (!retained || busy || !unchanged(retained)) return reset(changed);
    confirmed = ack.checked;
    sync();
    if (confirmed) opts?.onConfirmedProtected?.();
  });
  file?.addEventListener('change', async () => {
    const selected = file.files?.[0];
    if (!selected || !current() || busy || !previous || !fileNote || !copyPrevious) return;
    busy = true;
    reset();
    const ticket = sequence;
    previous.hidden = copyPrevious.hidden = true;
    previous.value = '';
    fileNote.textContent = '正在本机读取…';
    try {
      const parsed = engine.recognizeImportFile(await selected.text());
      if (!current() || ticket !== sequence) return;
      const text = parsed.emergencyCopy;
      if (!parsed.ok || !parsed.canExtractEmergencyText || !text?.anchor || !text.contentChecksum) {
        fileNote.textContent = '无法核对这份应急文件。请选下载的原文件，完整存档请用「导入备份」。';
        return;
      }
      previous.value = text.primaryTextToRescue;
      previous.hidden = copyPrevious.hidden = false;
      fileNote.textContent = '文件来自「' + (text.anchor.chatId || '未知聊天') + '」。仅供复制。';
    } catch {
      if (current()) fileNote.textContent = '读取失败，请重新选择文件。';
    } finally {
      file.value = '';
      busy = false;
      if (current()) sync();
    }
  });
  const renderTemps = async () => {
    if (!tempList || !current()) return;
    try {
      const list = (await listAccountTempEmergencyCopies()).filter(e => e.chatId === chat);
      if (!current()) return;
      tempList.innerHTML = list.length ? list.map(e => `<div class="ce-emg-actions">
        <small>本聊天 · ${e.charCount} 字 · ${esc(e.checksum)}</small>
        <button type="button" class="menu_button" data-temp-view="${esc(e.fileName)}">取回复制</button>
        <button type="button" class="menu_button" data-temp-del="${esc(e.fileName)}">删除</button></div>`).join('')
        : '本聊天没有临时副本。';
    } catch { if (current()) tempList.textContent = '暂时读不到临时副本。'; }
  };
  get('[data-emg-advanced]')?.addEventListener('toggle', ev => {
    if ((ev.target as HTMLDetailsElement).open) void renderTemps();
  });
  async function protect(copy: boolean) {
    reset();
    const ticket = sequence;
    const live = collectLiveHostEmergencyState(host);
    const emg = engine.exportUnsavedEmergencyCopy({ ...live, privacy: privacy() });
    const proof = stamp(emg.unsavedFingerprint);
    const valid = () => ticket === sequence && unchanged(proof);
    const text = emg.payload.primaryTextToRescue;
    const upload = account?.checked === true;
    let note = '', automatic = false;
    if (copy) {
      if (!text.trim()) return reset('没有可复制的文字，请下载应急文件。');
      const ok = await deps.copyText(text);
      if (!valid()) return reset(changed);
      if (!ok) {
        feedback.innerHTML = `复制失败，请下载应急文件。也可以手动选取下方文字。<textarea readonly class="text_pole" rows="4">${esc(text)}</textarea>`;
        return;
      }
      note = `已复制 ${text.length} 字。请先粘贴到别处并核对。`;
    } else {
      const res = await exportLocalFileHonest(emg.suggestedFilename, emg.json, { requireReadback: true });
      if (!valid()) return reset(changed);
      if (res.status === 'cancelled' || res.status === 'failed') return reset(res.messageZh);
      automatic = res.status === 'verified_written';
      note = automatic ? '本机文件已写入并重新打开核对。' : '浏览器已触发下载，请打开文件核对后再勾选。';
      if (upload && account?.checked && !offlineNow()) {
        try {
          await saveOptInAccountTempEmergencyCopy(emg.payload, emg.json);
          if (!valid()) return reset(changed);
          note += ' 已按勾选另存账号临时副本。';
          void renderTemps();
        } catch { note += ' 未能确认账号副本，请保留本机文件。'; }
      } else if (upload) note += ' 离线，未上传账号副本。';
    }
    if (!valid()) return reset(changed);
    retained = proof;
    confirmed = automatic;
    feedback.textContent = note;
    ackWrap.hidden = automatic;
    if (automatic) opts?.onConfirmedProtected?.();
  }

  const ready = () => !offlineNow() && !engine.isBusy() && !engine.hasPendingUnbindVerification?.() &&
    !engine.status.canCancel && engine.status.phase !== 'reconciling';
  async function choose(act: string) {
    if (!refresh || !pin || !confirmed || !retained || !unchanged(retained)) return reset(changed);
    if (!ready()) { clearReview(); feedback.textContent = '请等本轮结束并恢复连接后再核对。'; return; }
    const ticket = sequence, proof = retained;
    const valid = () => ticket === sequence && confirmed && ready() && unchanged(proof);
    if (reviewed && pageSnapshot() !== local) return reset(changed);
    if (act === 'cancel-fork') { clearReview(); return; }
    if (act === 'fork') {
      if (reviewed && !submitted && host.canCreateRecoveryCopy(pin)) confirmingCopy = true;
      return;
    }
    if (act === 'confirm-fork' && result) {
      if (submitted || !reviewed || !confirmingCopy || !host.canCreateRecoveryCopy(pin)) return;
      const serverDigest = reviewed, snapshot = local;
      result.textContent = '正在核对原档，尚未另存…';
      try {
        const copy = engine.prepareRecoveryCopy();
        const saved = await host.createRecoveryCopy(pin, copy, {
          serverDigest,
          current: commit => current() && ready() && confirmingCopy && local === snapshot &&
            (!commit || (valid() && snapshot === pageSnapshot())),
          onDispatch: name => {
            submitted = name;
            result.textContent = '已提交，正在读回核对。请勿重复另存。';
          },
        });
        verified = saved.ok && saved.newChatId === submitted;
        if (!current()) return;
        clearReview();
        if (!submitted) result.textContent = saved.detail;
      } finally {
        confirmingCopy = false;
        if (submitted && current()) {
          result.textContent = verified
            ? '已读回核对。请在酒馆的聊天列表中找「' + submitted + '」。原档未改，本页没有切换。'
            : '无法确认副本是否完整。请保留本页，先在聊天列表核对「' + submitted + '」，不要重复另存。';
        }
      }
      return;
    }
    if (act !== 'safe-refresh' || confirmingCopy || !version) return;
    const before = reviewed, snapshot = local || pageSnapshot();
    clearReview();
    version.textContent = '正在只读核对…';
    try {
      const head = await host.readServerHead(pin, true);
      if (!valid() || snapshot !== pageSnapshot()) return reset(changed);
      if (!head.digest) throw Error('missing version');
      if (before === head.digest) {
        // Reading the server is a separate, explicit choice. No save or native bookmark.
        reset('已请求刷新。如取消，请重新保护文字。');
        window.location.reload();
        return;
      }
      reviewed = head.digest;
      local = snapshot;
      version.textContent = (before ? '服务器版本又变了，请重新核对。' : '') +
        '本页版本 ' + (camp?.revision ?? '未知') + '，共 ' + ctx().chat.length +
        ' 条消息。服务器版本 ' + (head.revision ?? '未绑定') + '，共 ' + head.messages +
        ' 条消息。版本号相同也可能内容不同。';
    } catch {
      clearReview();
      version.textContent = '暂时无法核对服务器。本页未刷新，请恢复连接后再核对。';
    }
  }
  el.addEventListener('click', async ev => {
    const target = ev.target as HTMLElement | null;
    const action = target?.closest<HTMLButtonElement>('[data-emg-act]');
    const view = target?.closest<HTMLElement>('[data-temp-view]')?.dataset.tempView;
    const del = target?.closest<HTMLElement>('[data-temp-del]')?.dataset.tempDel;
    if (busy || action?.disabled || (!action && !view && !del)) return;
    if (!current()) return reset('聊天已切换，请在当前聊天重新打开。');
    const act = action?.dataset.emgAct;
    busy = true;
    sync();
    try {
      if (act === 'copy-previous' && previous && !previous.hidden && fileNote) {
        reset();
        const ok = await deps.copyText(previous.value);
        if (current()) fileNote.textContent = ok ? '文件里的文字已复制，请粘贴到需要的地方。' : '复制失败，请在下方选中文字手动复制。';
      } else if (view || del) {
        reset();
        const saved = await readAccountTempEmergencyCopy((view || del)!);
        if (!current() || !saved?.anchor || saved.anchor.chatId !== chat || saved.anchor.sessionId !== session ||
            saved.anchor.branchId !== branch || !engine.recognizeImportFile(JSON.stringify(saved)).canExtractEmergencyText) return reset('这份临时副本不属于本局。');
        if (view) {
          const ok = await deps.copyText(saved.primaryTextToRescue);
          if (current()) feedback.textContent = ok ? '已复制之前的临时副本。当前正文仍需单独保存。' : '无法复制临时副本。';
        } else if (del) {
          await deleteAccountTempEmergencyCopy(del);
          if (current()) await renderTemps();
        }
      } else if (act === 'copy' || act === 'export') await protect(act === 'copy');
      else if (act) await choose(act);
    } catch (error) {
      if (current()) {
        clearReview();
        feedback.textContent = submitted ? '请先查看下方副本核对结果。' : '操作未完成。' + (error as Error).message;
      }
    } finally {
      busy = false;
      if (current()) {
        sync();
        const next = confirmingCopy ? get('[data-emg-confirm]') : act === 'confirm-fork' ? result
          : act === 'safe-refresh' ? version : feedback;
        next?.scrollIntoView?.({ block: 'nearest' });
      }
    }
  });
  sync();
  get('[data-modal-x]')?.focus?.({ preventScroll: true });
  return el;
}

/** Open verified Backup Export dialog (runs in-memory re-import dry-run, auto-switches legacy unreadable pack to rescue backup, and states scope honestly). */
export function openVerifiedBackupExportModal(
  deps: SaveSafetyUiDeps,
  opts?: { forceRescue?: boolean; onVerifiedOrAcknowledged?: (checksum: string) => void },
): HTMLElement | null {
  const { engine, host } = deps;
  if (!engine.campaign()) return null;
  const same = pinMaintenance(engine, host);
  let bundle;
  try {
    bundle = engine.exportBackupBundle({ forceRescue: opts?.forceRescue });
  } catch (err) {
    deps.reportError('export-backup', err);
    return null;
  }

  const isRescue = bundle.format === 'canon-engine-rescue-backup';
  const downgradeBanner = bundle.downgradedToRescue
    ? `<div class="canon-note warn"><b>自动切换为「残余存档抢救包」：</b>检测到本局原资料包当前缺失或为旧版不可直接重导格式，已自动切换为可安全恢复的抢救包格式，避免导出无法重新导入的假完整备份。</div>`
    : '';

  const el = deps.modal(`
    <div class="canon-modal-head"><h3>${isRescue ? '导出残余存档抢救包' : '导出世界织机插件备份'}</h3><button type="button" class="canon-modal-x" data-modal-x aria-label="关闭">✕</button></div>
    <div class="canon-note">${esc(BACKUP_SCOPE_NOTICE_ZH)}</div>
    <div class="canon-note warn">备份保留完整游戏数据，可能含未公开剧情和私人信息。仅供自己恢复，分享排错请改用盲玩诊断。</div>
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
  `, { onDismiss: onDismiss(deps, same) });
  el.id = 'ce-export-backup';

  const feedbackEl = el.querySelector<HTMLElement>('[data-exp-feedback]')!;
  const ackWrap = el.querySelector<HTMLElement>('[data-exp-ack-wrap]')!;
  const ackCb = el.querySelector<HTMLInputElement>('[data-exp-ack]')!;

  let canAcknowledge = false;
  ackCb.addEventListener('change', () => {
    if (canAcknowledge && ackCb.checked && same(el)) {
      canAcknowledge = false;
      opts?.onVerifiedOrAcknowledged?.(bundle.checksum);
    }
  });

  el.addEventListener('click', async (ev) => {
    const btn = (ev.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-exp-act]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.expAct;
    if (act === 'copy-sum') {
      const ok = await deps.copyText(bundle.checksum);
      feedbackEl.innerHTML = `<div class="canon-note">${ok ? `已复制校验码 ${esc(bundle.checksum)}` : '复制校验码失败'}</div>`;
      return;
    }
    if (act === 'download') {
      if (!same(el)) {
        feedbackEl.innerHTML = '<div class="canon-note err">当前聊天已切换，请回到原聊天重新导出。</div>';
        return;
      }
      canAcknowledge = false;
      ackCb.checked = false;
      ackWrap.hidden = true;
      btn.disabled = true;
      const res = await downloadBackup(bundle, engine, () => same(el));
      btn.disabled = false;
      if (!same(el)) { feedbackEl.textContent = staleMessage; return; }
      if (res.status === 'verified_written') {
        ackWrap.hidden = true;
        feedbackEl.innerHTML = `<div class="canon-note">${esc(res.messageZh)}</div>`;
        opts?.onVerifiedOrAcknowledged?.(bundle.checksum);
      } else if (res.status === 'triggered_unverified') {
        canAcknowledge = true;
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
  const same = pinMaintenance(engine, host);
  const initialCamp = engine.campaign();
  // A rescue file on disk protects its donor, never the destination.
  let backupUnlocked = !!opts?.rescueFileText && !initialCamp;
  let applying = false;
  let selection = 0;
  let attempt = 0;
  const valid = () => same(el) && !guard(deps, 'rescue-wizard');
  let selectedMode: 'same_pack' | 'replacement_pack' | 'chat_only' = 'same_pack';
  let chosenPackText = '';
  let chosenPackName = '';

  const el = deps.modal(`
    <div class="canon-modal-head"><h3>抢救与恢复存档（3 条安全路径）</h3><button type="button" class="canon-modal-x" data-modal-x aria-label="关闭">✕</button></div>
    <div class="canon-note">保留本局有效记录、手动标记、人物关系、背包物品与资产流水；跨包同编号会自动检查 <code>pack_id</code>、名称与类型，绝不静默张冠李戴。</div>
    <div class="canon-note warn">备份会保留私人信息和未公开剧情，请自己保管。${opts?.rescueFileText && initialCamp ? '导入抢救包会替换本局插件记录，请先备份当前进度。' : ''}</div>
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
  `, { onDismiss: onDismiss(deps, same) });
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
  const syncApply = () => {
    applyBtn.disabled = applying || !backupUnlocked || !currentPreviewOk || (currentHasCollisions && !collisionAck.checked);
  };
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
      const why = isProtected(engine) ? (selectedMode === 'same_pack'
        ? '请使用内容完全相同的有效原包。同名也可能不同，换包请选替代包。' : '资料包不符合要求，请检查文件类型和完整性。') : res.errorZh;
      previewBox.innerHTML = `<div class="canon-note err">${esc(why || '预览校验未通过')}</div>`;
      applyBtn.disabled = true;
      return;
    }
    currentPreviewOk = true;
    const m = res.mapping;
    currentHasCollisions = m.ambiguousCollisions.length > 0;
    collisionWrap.hidden = !currentHasCollisions;
    const collisionListHtml = currentHasCollisions
      ? isProtected(engine) ? `<div class="canon-note warn">有 ${m.ambiguousCollisions.length} 项同编号冲突。盲玩隐藏名称，将隔离保留，不会直接合并。</div>`
      : `<div class="canon-note warn"><b>检测到 ${m.ambiguousCollisions.length} 项跨资料包同编号冲突：</b><ul class="canon-list">${m.ambiguousCollisions.slice(0, 8).map((c) => `<li><code>${esc(c.oldId)}</code>：${esc(c.reasonZh)}</li>`).join('')}</ul></div>`
      : '';
    previewBox.innerHTML = `<div class="canon-note">
      <b>只读恢复预览（${isProtected(engine) ? blindPack(res.targetPackSummary?.hash) : esc(`${res.targetPackSummary?.title} v${res.targetPackSummary?.version}`)}）：</b><br>
      可直接沿用 ${m.safeAutoMappedEntities.length} 项，另行保留 ${m.unmappedEntityIds.length} 项，旧事件归档 ${m.unmappedEventIds.length} 项。
      ${opts?.rescueFileText ? '将使用抢救包里的记录。' : `本局现有 ${initialCamp?.manualRecords?.length ?? 0} 条手动记录。`}
      不确定的对应关系不会自动合并，确认前可以取消。
    </div>${collisionListHtml}`;
    syncApply();
  };

  el.querySelectorAll<HTMLInputElement>('input[name="ce-rescue-mode"]').forEach((r) => {
    r.addEventListener('change', () => {
      selection++;
      selectedMode = r.value as typeof selectedMode;
      collisionAck.checked = false;
      refreshPreview();
    });
  });

  collisionAck.addEventListener('change', syncApply);

  packInput.addEventListener('change', async () => {
    const f = packInput.files?.[0];
    packInput.value = '';
    if (!f) return;
    const seq = ++selection;
    collisionAck.checked = false;
    chosenPackText = '';
    packLabel.textContent = '正在核对文件…';
    refreshPreview();
    let text: string;
    try { text = await f.text(); }
    catch { if (seq === selection) packLabel.textContent = '未能读取，请重新选文件。'; return; }
    if (seq !== selection) return;
    if (!valid()) { packLabel.textContent = staleMessage; return; }
    chosenPackName = isProtected(engine) ? '已选资料包' : f.name;
    chosenPackText = text;
    packLabel.textContent = `${chosenPackName} (${Math.max(1, Math.round(chosenPackText.length / 1024))} KB)`;
    collisionAck.checked = false;
    refreshPreview();
  });

  el.addEventListener('click', async (ev) => {
    const btn = (ev.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-rescue-act]');
    if (!btn || btn.disabled || applying) return;
    const act = btn.dataset.rescueAct;
    if (act === 'pick-pack') {
      packInput.value = '';
      packInput.click();
      return;
    }
    if (act === 'export-first') {
      const id = ++attempt;
      backupUnlocked = false;
      syncApply();
      if (expStatusEl) expStatusEl.textContent = '';
      if (!valid() || !initialCamp) { statusEl.textContent = staleMessage; return; }
      btn.disabled = true;
      let res: ExportAttemptResult;
      try {
        const bundle = engine.exportBackupBundle({ forceRescue: true });
        res = await downloadBackup(bundle, engine, valid);
      } catch (err) {
        statusEl.innerHTML = safeError(engine, err);
        return;
      } finally { btn.disabled = false; }
      if (!valid()) { statusEl.textContent = staleMessage; return; }
      if (res.status === 'verified_written') {
        backupUnlocked = true;
        if (expStatusEl) expStatusEl.innerHTML = `<div class="canon-note">${esc(res.messageZh)} 已解锁恢复执行按钮。</div>`;
        refreshPreview();
      } else if (res.status === 'triggered_unverified') {
        if (expStatusEl) {
          expStatusEl.innerHTML = `<div class="canon-note warn">${esc(res.messageZh)}</div>
            <label class="checkbox_label" style="display:flex;gap:6px;margin-top:4px;"><input type="checkbox" data-rescue-dl-ack><span>我已确认抢救包下载完成（解锁下方恢复按钮）</span></label>`;
          expStatusEl.querySelector<HTMLInputElement>('[data-rescue-dl-ack]')?.addEventListener('change', (e2) => {
            if (id !== attempt || !valid()) return;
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
      if (!backupUnlocked || !currentPreviewOk || (currentHasCollisions && !collisionAck.checked)) return;
      if (!valid()) {
        statusEl.innerHTML = '<div class="canon-note err">等待期间聊天或存档已变化，已中止恢复。</div>';
        return;
      }
      applying = true;
      syncApply();
      try {
        const res = await engine.applyRescueRecovery({
          rescueText: opts?.rescueFileText,
          mode: selectedMode,
          packText: selectedMode === 'chat_only' ? undefined : chosenPackText,
          acknowledgeCollisions: collisionAck.checked,
        });
        const newSession = engine.campaign()?.sessionId;
        if (newSession) deps.acquireLockForSession?.(newSession);
        el.remove();
        deps.toast(
          'info',
          `存档恢复成功（归档旧记录 ${res.archivedBundles} 批 · 待处理差异 ${res.pendingFloors} 楼 · 0 自动模型调用）。${initialCamp ? '已保留回退快照。' : ''}`,
        );
        deps.refreshUi();
      } catch (err) {
        applying = false;
        syncApply();
        statusEl.innerHTML = `<div class="canon-note err">${safeError(engine, err)}</div>`;
      }
    }
  });

  refreshPreview();
  return el;
}

/** 6-Item Read-Only Import Preview & Format Dispatch Modal (handles full backup, rescue backup, emergency copy, and `.jsonl` safely). */
export function openSmartImportFileModal(deps: SaveSafetyUiDeps, rawText: string): HTMLElement {
  const { engine, host } = deps;
  const same = pinMaintenance(engine, host);
  const blind = isProtected(engine);
  const initialCamp = engine.campaign();
  const rec = engine.recognizeImportFile(rawText);

  if (rec.kind === 'canon-engine-unsaved-emergency' && rec.emergencyCopy) {
    const emg = rec.emergencyCopy;
    const el = deps.modal(`
      <div class="canon-modal-head"><h3>取回未保存内容应急副本（只读提取 · 不覆盖整档）</h3><button type="button" class="canon-modal-x" data-modal-x aria-label="关闭">✕</button></div>
      <div class="canon-note warn">这是「未保存内容应急副本」，仅含待抢救正文与定位锚点，<b>系统已阻止将其当作完整存档覆盖当前局</b>。你可以在此安全复制或查看其中的正文。</div>
      <div>来源聊天：<code>${blind ? '已隐藏' : esc(emg.anchor.chatId || '未知')}</code> · 楼层记录数：${emg.messages.length} · 校验指纹：<code>${esc(emg.unsavedFingerprint.slice(0, 12))}</code></div>
      <textarea class="text_pole" rows="8" readonly style="margin-top:8px;">${esc(emg.primaryTextToRescue)}</textarea>
      <div data-emg-read-status style="margin-top:6px;"></div>
      <div class="canon-row" style="margin-top:8px;">
        <button type="button" class="menu_button" data-copy-rescued>一键复制抢救正文</button>
        <button type="button" class="menu_button" data-close>关闭</button>
      </div>
    `, { onDismiss: onDismiss(deps, same) });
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
      <div class="canon-note err">${blind ? '无法识别文件。请核对备份类型、完整性和版本。' : esc(rec.errorZh || rec.errorEn || '文件格式不支持或已损坏，当前存档未受任何影响。')}</div>
      <div class="canon-row"><button type="button" class="menu_button" data-close>关闭</button></div>
    `, { onDismiss: onDismiss(deps, same) });
    el.id = 'ce-import-rejected';
    return el;
  }

  // Full backup: run 6-item L1 read-only preview (0 writes, 0 uploads, 0 model calls!)
  const preview = engine.previewImportBackupReadOnly(rawText);
  if (!preview.ok) {
    const el = deps.modal(`
      <div class="canon-modal-head"><h3>导入预览未通过</h3><button type="button" class="canon-modal-x" data-modal-x aria-label="关闭">✕</button></div>
      <div class="canon-note err">${blind ? '无法预览，请核对备份文件。' : esc(preview.errorZh || '无法预览该备份文件')}</div>
      <div class="canon-row"><button type="button" class="menu_button" data-close>关闭</button></div>
    `, { onDismiss: onDismiss(deps, same) });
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
    <div class="canon-modal-head"><h3>导入前核对六项</h3><button type="button" class="canon-modal-x" data-modal-x aria-label="关闭">✕</button></div>
    <div class="canon-note">预览不会改动存档或调用模型。恢复原档会使用备份里的插件记录。想保留两边的进度和手动纠正，请选「创建独立副本」。</div>
    ${unsavedGuardHtml}
    <div class="canon-card" style="margin:8px 0;padding:8px;">
      <div><b>① 资料包核对：</b>${blind ? blindPack(preview.packCheck.packHash) : esc(`${preview.packCheck.title} v${preview.packCheck.version}（${preview.packCheck.packId} · ${preview.packCheck.packHash.slice(0, 12)}）`)}</div>
      <div style="margin-top:4px;"><b>② 聊天与分支身份：</b>${blind ? (canRestoreOriginal ? '已确认是原聊天和分支。' : '未确认是同一聊天和分支，不能覆盖原档。') : esc(preview.identityCheck.explanationZh)}</div>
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
        <span><b>仅迁移可用设定</b>（只迁移节奏、活世界和主线策略。仅同一资料包、同一世界观会合并世界书静默屏蔽，保留当前剧情和原有设置记录）</span>
      </label>` : ''}
    </div>
    <div data-imp-status style="margin-top:8px;"></div>
    <div class="canon-row" style="margin-top:10px;">
      <button type="button" class="menu_button" data-imp-act="confirm">确认导入（0 自动模型调用）</button>
      <button type="button" class="menu_button" data-close>取消（0 改动）</button>
    </div>
  `, { onDismiss: onDismiss(deps, same) });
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
    if (!btn || btn.disabled) return;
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
      if (!same(el) || guard(deps, 'import') || !preview.allowedModes.includes(chosenMode)) {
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
        if (newSession && !res.newChatId) deps.acquireLockForSession?.(newSession);
        el.remove();
        if (res.newChatId) {
          deps.toast('info', '已创建独立聊天副本，保留了原档。');
        } else if (res.mode === 'migrate_settings_only') {
          deps.toast('info', '已仅迁移可用本局设定并读回确认（当前剧情进度未改动）。');
        } else {
          deps.toast('info', `导入成功并经读回确认（连续复用 ${res.matchedMessages}/${res.total} 楼 · 待处理差异 ${res.pendingFloors} 楼 · 0 自动模型调用）。`);
        }
        deps.refreshUi();
      } catch (err) {
        confirmBtn.disabled = false;
        statusEl.innerHTML = `<div class="canon-note err">${safeError(engine, err)}</div>`;
      }
    }
  });

  return el;
}

/** Pre-upgrade / Pre-rescue Rollback Confirmation Modal (re-checks checksum + new story progress before rolling back). */
export function openRollbackUpgradeModal(deps: SaveSafetyUiDeps): HTMLElement | null {
  const { engine, host } = deps;
  const same = pinMaintenance(engine, host);
  const check = engine.checkUpgradeRollback();
  if (!check.available) {
    deps.toast('info', check.summaryZh);
    return null;
  }

  const el = deps.modal(`
    <div class="canon-modal-head"><h3>回退到升级 / 抢救前快照</h3><button type="button" class="canon-modal-x" data-modal-x aria-label="关闭">✕</button></div>
    <div class="canon-note ${check.checksumValid ? (check.hasNewStoryProgress ? 'warn' : '') : 'err'}">${isProtected(engine) && check.checksumValid && !check.hasNewStoryProgress ? '回退点已通过校验，其后未检测到新增剧情。' : esc(check.summaryZh)}</div>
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
  `, { onDismiss: onDismiss(deps, same) });
  el.id = 'ce-rollback-upgrade';

  const ackCb = el.querySelector<HTMLInputElement>('[data-rb-discard-ack]');
  const confirmBtn = el.querySelector<HTMLButtonElement>('[data-rb-confirm]')!;
  const statusEl = el.querySelector<HTMLElement>('[data-rb-status]')!;

  ackCb?.addEventListener('change', () => {
    confirmBtn.disabled = !check.checksumValid || !ackCb.checked;
  });

  confirmBtn.addEventListener('click', async () => {
    if (confirmBtn.disabled || !check.checksumValid || (check.hasNewStoryProgress && !ackCb?.checked)) return;
    if (!same(el) || guard(deps, 'rollback-upgrade')) {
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
      statusEl.innerHTML = `<div class="canon-note err">${safeError(engine, err)}</div>`;
    }
  });

  return el;
}
