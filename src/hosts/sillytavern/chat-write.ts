import type { PinnedSaveTarget } from '../../core';

/** Only count writes to this host and the pinned file. Compressed full saves have
 * no inspectable envelope, so the response and independent read-back still have to agree. */
export function chatWritePath(url: string, init: RequestInit | undefined, target: PinnedSaveTarget) {
  if (init?.method && init.method.toUpperCase() !== 'POST') return;
  const origin = globalThis.location?.origin || 'http://localhost';
  let parsed: URL;
  try { parsed = new URL(url, origin); } catch { return; }
  if (parsed.origin !== origin) return;
  const path = parsed.pathname.replace(/\/$/, '');
  if (!['/api/chats/save', '/api/chats/patch', '/api/chats/meta/patch'].includes(path)) return;
  if (typeof init?.body === 'string' && init.body.trimStart().startsWith('{')) {
    let body;
    try { body = JSON.parse(init.body); } catch { return; }
    if (body.file_name && target.fileName && String(body.file_name).replace(/\.jsonl$/i, '') !== target.fileName) return;
    if (body.avatar_url && target.avatar && body.avatar_url !== target.avatar) return;
    if (!body.avatar_url && body.ch_name && target.chName && body.ch_name !== target.chName) return;
    // An observed incremental save must name its file. A different tab's receipt cannot advance our fence.
    if (path !== '/api/chats/save' && !body.file_name) return;
  } else if (path !== '/api/chats/save') return;
  return path;
}

/** SillyTavern can return a plain success. Luker issues a new revision on every successful write. */
export async function acknowledgedIntegrity(response: Response): Promise<string | undefined> {
  if (!response.ok) return;
  try {
    const body = await response.clone().json();
    if (body?.ok === true && typeof body.integrity === 'string') return body.integrity.trim() || undefined;
  } catch { /* No change to the pinned revision without a valid acknowledgement. */ }
}
