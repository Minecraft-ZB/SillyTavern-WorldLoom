/** Only display facts known on this page. A failed acknowledgement is not proof of data loss. */
export function offlineNow(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

export function recoveryNotice(unsaved: boolean, writer: boolean, conflict: boolean, paused: boolean, offline = offlineNow()) {
  if (!unsaved && writer && !conflict && !offline) return null;
  const what = conflict ? '服务器版本不一致，已停止写回原档。'
    : !writer ? '本页没有写入权，原档只读。'
    : offline ? '网络已断开，暂时不能核对存档。' : '刚才的保存还没得到确认。';
  const safety = unsaved ? '新正文可能只在本页，先别刷新。' : '本页内容可能和服务器不同。';
  const next = offline ? '先保住正文，联网后再核对。'
    : !writer && !conflict ? '先保住正文，再回到有写入权的页面。' : '先保住正文，再核对服务器。';
  return { what, safety, next, label: paused ? '本局已暂停' : offline ? '离线' : !writer ? '只读' : '待核对',
    canSave: unsaved && writer && !conflict && !offline };
}
