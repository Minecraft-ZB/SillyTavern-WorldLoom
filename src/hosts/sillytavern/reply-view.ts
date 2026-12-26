import { ctx, NS, type StHost } from './st';

const repaired = new WeakMap<Element, string>();

function isBlank(body: HTMLElement) {
  return !body.hidden && getComputedStyle(body).display !== 'none'
    && !body.textContent?.trim() && !body.querySelector(':not(br, p)');
}

/** Repaint only the selected, committed last reply. Never send, save, emit a
 * generation event, or override display text supplied by another extension. */
export function restoreReplyView(host: StHost) {
  try {
    const c = ctx();
    const chat = c.chat;
    const camp = host.getCampaign();
    const index = chat?.length - 1;
    if (!camp?.enabled || host.isGroup() || camp.chatId !== host.chatId()
      || !Number.isInteger(index) || index < 0 || camp.manifest?.length !== chat.length) return;
    const row = chat[index];
    const entry = camp.manifest[index];
    const stamp = row?.extra?.[NS];
    if (!stamp?.commitId || stamp.commitId !== camp.acceptedHead || entry?.role !== 'gm'
      || row.is_user || row.is_system || stamp.autoHidden || row.extra.display_text != null
      || !row.mes?.trim() || (row.swipes?.length && row.swipes[row.swipe_id ?? 0] !== row.mes)) return;
    const root = document.getElementById('chat');
    if (!root || root.querySelector('.edit_textarea, #curEditTextarea')) return;
    const selector = '.mes[mesid="' + index + '"]';
    let node = root.querySelector<HTMLElement>(selector);
    const body = node?.querySelector<HTMLElement>('.mes_text');
    if (node && (node.hidden || node.getAttribute('is_system') === 'true' || !body || !isBlank(body))) return;
    if (host.selectedReply(index, entry) !== row.mes) return;
    if (!node) {
      // A virtualized or scrolled-back history must not get a duplicate tail.
      const latest = root.querySelector('.mes.last_mes');
      if (index < 1 || latest?.getAttribute('mesid') !== String(index - 1)
        || typeof c.addOneMessage !== 'function') return;
      c.addOneMessage(row, { forceId: index, scroll: false });
      node = root.querySelector<HTMLElement>(selector);
    } else if (body && typeof c.updateMessageBlock === 'function') {
      const key = JSON.stringify([stamp.mid, stamp.vid, stamp.commitId, entry.contentHash]);
      if (repaired.get(body) === key) return;
      repaired.set(body, key);
      c.updateMessageBlock(index, row);
    }
    // If native formatting still produces an empty block, offer a local, opt-in plain-text view.
    const empty = node?.querySelector<HTMLElement>('.mes_text');
    if (!empty || !isBlank(empty) || !node || node.hidden || node.getAttribute('is_system') === 'true'
      || host.getCampaign() !== camp || ctx().chat?.[index] !== row || row.is_system) return;
    const fallback = document.createElement('details');
    const caption = document.createElement('summary');
    caption.textContent = '正文显示为空，点此查看已生成的文字';
    const text = document.createElement('div');
    text.style.whiteSpace = 'pre-wrap';
    fallback.addEventListener('toggle', () => {
      text.textContent = fallback.open && host.getCampaign() === camp && ctx().chat?.[index] === row
        && !row.is_system && !row.is_user && !row.extra?.[NS]?.autoHidden && row.extra?.display_text == null
        && host.selectedReply(index, entry) === row.mes ? host.reviewText(row.mes, 'retained') : '';
    });
    fallback.append(caption, text);
    empty.appendChild(fallback);
  } catch (e) {
    // Display recovery is independent of the commit. A renderer error must not rerun a paid turn.
    console.warn('[CanonEngine] unable to restore the last reply view', (e as Error)?.name);
  }
}
