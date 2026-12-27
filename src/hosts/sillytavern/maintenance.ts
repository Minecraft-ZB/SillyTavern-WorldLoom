import type { CanonEngine } from '../../core';
import { offlineNow } from './recovery-view';
import type { StHost } from './st';

/** Only show the content fingerprint. Titles, filenames, pack IDs and version labels are free text. */
export function blindPack(hash?: string): string {
  return '资料包' + (hash && /^[a-f0-9]{12,}$/i.test(hash) ? ' · ' + hash.slice(0, 12) : '') + '（盲玩已隐藏名称）';
}

export function packAdvice(status?: string): string {
  switch (status) {
    case 'auth_expired': return '登录已失效。先重新登录，再检查连接。请保留原包。';
    case 'network_offline': return '网络中断。联网后重新检查连接，先别换包。';
    case 'request_timeout':
    case 'server_unavailable': return '服务器暂时没响应。稍后再检查连接，先别换包。';
    case 'hash_mismatch': return '文件内容和原包不同。同名也不能直接接回，请找回原文件或在抢救向导里核对差异。';
    case 'file_corrupted': return '资料包损坏。请找回完整的原文件，找不到再考虑换包。';
    case 'schema_outdated': return '资料包格式过旧。先导出抢救包，再核对新版资料包。';
    case 'file_not_found': return '找不到原资料包。请找回原文件，或先备份再选择换包或转纯聊天。';
    default: return '暂时不能确认资料包是否可读。先检查连接和登录状态，保留原包。';
  }
}

const writes = new Set(['toggle', 'update', 'lib-update', 'rebuild', 'unbind', 'verify-unbind',
  'import', 'rescue-wizard', 'rollback-upgrade', 'toggle-spoilers', 'lib-del']);

/** Same decision for both menus and the final click. Local export and protection remain available. */
export function maintenance(engine: CanonEngine, writer: boolean, conflict = false) {
  const c = engine.campaign();
  const pending = !!engine.hasPendingUnbindVerification?.();
  const busy = engine.isBusy?.() || engine.status?.canCancel || engine.status?.phase === 'reconciling';
  const offline = offlineNow();
  const transient = engine.packTransientError?.();
  const damaged = engine.packContentAnomaly?.();
  const issue = transient?.status || damaged?.status || (engine.packOutdated?.() ? 'schema_outdated'
    : engine.packMissing?.() ? 'file_not_found' : undefined);
  const lock = pending ? '上次解绑还没核实，请先核实解绑状态。'
    : conflict ? '请先保护正文并核对存档，再做其他更改。'
    : !writer ? '本页只读，请回到正在管理本局的标签页。'
    : offline ? '请联网后再做更改。' : busy ? '请等本轮处理完再操作。' : '';
  function reason(action?: string) {
    if (!action || !writes.has(action)) return '';
    if (pending && (action === 'unbind' || action === 'verify-unbind'))
      return offline || busy ? '请等联网且本轮结束后再核实解绑。' : '';
    if (action === 'verify-unbind') return '已无需核实解绑。';
    if (lock) return lock;
    if (c?.recoveryState?.status === 'unsaved' && !['unbind', 'toggle'].includes(action))
      return '请先保护正文并核对存档，再做其他更改。';
    if (action === 'lib-del' && c && c.uiPreferences?.spoilers !== true) return '请先开启剧透看清资料包名称，再决定是否删除。';
    if (transient && !['toggle', 'toggle-spoilers'].includes(action)) return packAdvice(issue);
    if (action === 'rebuild') {
      if (!c?.enabled) return '恢复本局后才能重建。';
      if (issue || damaged) return packAdvice(issue);
    }
    return '';
  }
  return { reason, lock, issue, pending };
}

/** The approval belongs to this view, revision and transcript, even after switching away and back. */
export function pinMaintenance(engine: CanonEngine, host: StHost) {
  const initial = engine.campaign();
  const target = host.captureTarget?.();
  const stamp = () => {
    const c = engine.campaign();
    return JSON.stringify([host.chatId(), engine.getNavigationEpoch?.(), engine.getBindingEpoch?.(),
      c?.sessionId, c?.branchId, c?.worldProfileId, c?.revision, c?.saveToken, c?.packHash,
      c?.enabled, c?.uiPreferences?.spoilers, c?.recoveryState?.status,
      engine.peekTranscript?.().map(m => [m.messageId, m.variantId, m.contentHash, m.role])]);
  };
  const before = stamp();
  return (el?: HTMLElement) => !!host.chatId() && el?.isConnected !== false && initial === engine.campaign()
    && (!target || !host.matchesTarget || host.matchesTarget(target)) && stamp() === before;
}
