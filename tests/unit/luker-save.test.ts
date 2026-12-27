import { afterEach, describe, expect, it, vi } from 'vitest';
import { chatWritePath } from '../../src/hosts/sillytavern/chat-write';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

type Fault = 'wrong-token' | 'wrong-version' | 'no-version' | 'lost-lock' | 'switched'
  | 'wrong-data' | 'lost-read' | 'invalid-ack' | 'conflict' | 'reopened';

async function setup(route: string, fault?: Fault) {
  vi.resetModules();
  let count = 0, reads = 0, current = 'A', owner = true;
  const campaign = { chatId: 'A', sessionId: 's', branchId: 'b', revision: 10, enabled: true, saveToken: 'prior' };
  const md: { integrity: string; canonEngine?: typeof campaign } = { integrity: 'v0', canonEngine: campaign };
  let saved = structuredClone(md);
  const ctx = {
    chat: [{ mes: 'Hi' }], chatMetadata: md,
    characters: [{ name: 'Test', avatar: 'Test.png', chat: 'A' }], characterId: 0,
    getCurrentChatId: () => current,
    saveChat: async () => {
      const response = await window.fetch('/api/chats/' + route, {
        method: 'POST',
        body: JSON.stringify({ file_name: 'A.jsonl', avatar_url: 'Test.png', integrity: md.integrity }),
      });
      if (response.ok) md.integrity = (await response.json()).integrity ?? md.integrity;
    },
  };
  const request = vi.fn(async (input: RequestInfo | URL) => {
    if (input === '/api/chats/get') {
      reads++;
      if (fault === 'lost-read' && reads === 1) throw new Error('interrupted');
      if (fault === 'lost-lock') owner = false;
      if (fault === 'switched') current = 'B';
      if (fault === 'reopened') ctx.chat = [...ctx.chat];
      return Response.json([{ chat_metadata: saved }, ...ctx.chat]);
    }
    count++;
    if (fault === 'conflict') return new Response('conflict', { status: 409 });
    const next = 'v' + count;
    saved = structuredClone(md);
    saved.integrity = fault === 'wrong-version' ? 'foreign' : fault === 'no-version' ? '' : next;
    if (fault === 'wrong-token') saved.canonEngine!.saveToken = 'foreign';
    if (fault === 'wrong-data') saved.canonEngine!.enabled = false;
    return Response.json(fault === 'invalid-ack' ? { ok: true } : { ok: true, integrity: next });
  });
  vi.stubGlobal('window', { fetch: request });
  vi.stubGlobal('fetch', request);
  vi.stubGlobal('SillyTavern', { getContext: () => ctx });
  const { StHost, StModel } = await import('../../src/hosts/sillytavern/st');
  const host = new StHost(new StModel());
  host.writerCheck = () => owner;
  const pinned = host.captureTarget();
  const save = () => host.saveVerified({ mode: 'campaign', pinnedTarget: pinned, requireFullReadback: true });
  return { ctx, md, host, pinned, save, stats: () => ({ count, reads }), disk: () => saved };
}

describe('M30.1b preflight at the active chat boundary', () => {
  for (const mutate of ['revision','token','integrity','session','unbound'] as const) {
    it('blocks a changed server ' + mutate + ' before the first write and preserves the local token', async () => {
      const {host,stats,save,disk,md} = await setup('meta/patch');
      host.trackChatVersion(host.writerKey());
      const server = disk();
      if (mutate === 'revision') server.canonEngine!.revision++;
      if (mutate === 'token') server.canonEngine!.saveToken = 'different';
      if (mutate === 'integrity') server.integrity = 'different';
      if (mutate === 'session') server.canonEngine!.sessionId = 'rebound';
      if (mutate === 'unbound') delete server.canonEngine;
      await expect(save()).rejects.toThrow(/服务器存档已变化/);
      expect(md.canonEngine!.saveToken).toBe('prior');
      expect(host.isWriter()).toBe(false);
      await expect(save()).rejects.toThrow();
      expect(stats()).toEqual({count:0,reads:1});
    });
  }
  for (const fault of ['lost-read','lost-lock','switched','reopened'] as const) {
    it('does not save on failed preflight: ' + fault, async () => {
      const {host,stats,save} = await setup('patch',fault);
      host.trackChatVersion(host.writerKey());
      await expect(save()).rejects.toThrow();
      expect(stats()).toEqual({count:0,reads:1});
    });
  }
  it('does not let a host handle 409 by silently re-sending with a new integrity', async () => {
    const {host,ctx,stats,save} = await setup('meta/patch','conflict');
    host.trackChatVersion(host.writerKey());
    let rebased = false;
    ctx.saveChat = async () => {
      const req = () => window.fetch('/api/chats/meta/patch', {
        method:'POST',body:JSON.stringify({file_name:'A',avatar_url:'Test.png'}),
      });
      if ((await req()).status === 409) { rebased = true; await req(); }
    };
    await expect(save()).rejects.toThrow(/冲突/);
    expect(rebased).toBe(false);
    expect(stats().count).toBe(1);
    expect(host.writeConflict()).toBeTruthy();
    expect((await window.fetch('/api/chats/meta/patch',{method:'POST', body:'{"file_name":"A"}'})).status).toBe(409);
  });
  it('allows a verified rotation then checks the advanced server version again',async()=>{
    const {host,save,md,stats} = await setup('patch');
    host.trackChatVersion(host.writerKey());
    md.canonEngine!.revision++;
    await save();
    md.canonEngine!.revision++;
    await save();
    expect(stats()).toEqual({count:2,reads:4});
  });
});

describe('Luker write acknowledgements', () => {
  for (const route of ['patch', 'meta/patch', 'save']) {
    it(route + ' verifies an acknowledged rotation and updates only the active fence', async () => {
      const { host, pinned, stats, save } = await setup(route);
      const another = host.captureTarget();
      expect((await save()).outcome).toBe('verified_ok');
      expect(host.matchesTarget(pinned)).toBe(true);
      expect(host.matchesTarget(another)).toBe(false);
      expect(stats()).toEqual({ count: 1, reads: 1 });
    });
  }
  it('accepts a matching token from the companion verifier without a second post', async () => {
    const { host, stats, disk } = await setup('meta/patch');
    host.verifyToken = async (_, file, token) => ({ ok: file === 'A.jsonl' && disk().canonEngine?.saveToken === token, detail: 'ok' });
    await host.save();
    expect(stats()).toEqual({ count: 1, reads: 0 });
  });
  it('does not treat a positive HTTP response as proof of an unbind', async () => {
    const { md, host, pinned, disk } = await setup('meta/patch');
    delete md.canonEngine;
    await host.saveVerified({ mode: 'unbind', pinnedTarget: pinned, requireFullReadback: true, expectedTotalMessages: 1 });
    expect(host.matchesTarget(pinned)).toBe(true);
    expect(disk().canonEngine).toBeUndefined();
  });
  it('serializes overlapping saves of the same campaign but refuses a stale preview', async () => {
    const { host, stats, pinned, save } = await setup('meta/patch');
    await Promise.all([host.save(), host.save(), host.save()]);
    expect(pinned.integrity).toBe('v0');
    await expect(save()).rejects.toMatchObject({ outcome: 'not_sent' });
    expect(stats()).toEqual({ count: 3, reads: 3 });
  });
  it('probes a lost read without repeating the acknowledged write', async () => {
    const { stats, save } = await setup('patch', 'lost-read');
    expect((await save()).outcome).toBe('verified_ok');
    expect(stats()).toEqual({ count: 1, reads: 2 });
  });
  for (const fault of ['switched', 'reopened', 'lost-lock', 'wrong-data', 'wrong-version', 'wrong-token',
    'no-version', 'invalid-ack', 'conflict'] as const) {
    it('rejects ' + fault + ' without advancing the pinned version or reposting', async () => {
      const { stats, save, pinned } = await setup('patch', fault);
      await expect(save()).rejects.toMatchObject({ kind: 'persistence_failure' });
      expect(pinned.integrity).toBe('v0');
      expect(stats().count).toBe(1);
    });
  }
  it('does not repeat an unobserved save when the server already has the token', async () => {
    const { ctx, host } = await setup('patch');
    const ignored = vi.fn(async () => {});
    ctx.saveChat = ignored;
    host.verifyToken = async () => ({ ok: true, detail: 'ok' });
    await expect(host.save()).rejects.toMatchObject({ outcome: 'dispatched_unknown' });
    expect(ignored).toHaveBeenCalledTimes(1);
  });
  it('does not stamp or save a new chat when a native message listener changes the target', async () => {
    const { ctx, host, stats } = await setup('patch');
    const other = { mes: 'Different conversation' };
    Object.assign(ctx, { saveReply: async () => {
      ctx.getCurrentChatId = () => 'B';
      ctx.chat = [other];
      host.stampReceived(0);
    } });
    await expect(host.publish({
      op: 'normal', messageId: 'm', variantId: 'v', commitId: 'c', text: 'Original reply', contentHash: 'h',
    }, {} as never)).rejects.toMatchObject({ kind: 'stale_response' });
    expect(other).not.toHaveProperty('extra');
    expect(stats().count).toBe(0);
  });
  it('ignores unrelated fetches and ambiguous patch targets', () => {
    const target = { chatId: 'A', fileName: 'A', avatar: 'Test.png' };
    const init = { method: 'POST', body: JSON.stringify({ file_name: 'A' }) };
    expect(chatWritePath('/api/chats/patch?cache=1', init, target)).toBe('/api/chats/patch');
    for (const url of ['/api/chats/save-as', '/api/chats/meta/patch/other', 'https://other.invalid/api/chats/save']) {
      expect(chatWritePath(url, init, target)).toBeUndefined();
    }
    for (const body of [{}, { file_name: 'B' }, { file_name: 'A', avatar_url: 'Other.png' }]) {
      expect(chatWritePath('/api/chats/patch', { ...init, body: JSON.stringify(body) }, target)).toBeUndefined();
    }
  });
});

describe('last reply view recovery', () => {
  it.each(['hidden', 'user', 'foreign', 'stale', 'alternate', 'translated', 'editor', 'media', 'visible'])(
    'leaves a %s block untouched', async mode => {
      const { host, ctx, md } = await setup('patch');
      const { restoreReplyView } = await import('../../src/hosts/sillytavern/reply-view');
      const update = vi.fn(), add = vi.fn();
      Object.assign(ctx, { updateMessageBlock: update, addOneMessage: add });
      const row = ctx.chat[0];
      Object.assign(row, {
        is_user: mode === 'user', is_system: mode === 'hidden',
        extra: { canonEngine: { mid: 'm', vid: 'v', commitId: 'c' }, display_text: mode === 'translated' ? '' : undefined },
        swipes: [mode === 'alternate' ? 'Other' : row.mes], swipe_id: 0,
      });
      Object.assign(md.canonEngine!, {
        acceptedHead: 'c', chatId: mode === 'foreign' ? 'B' : 'A',
        manifest: [{ messageId: 'm', variantId: 'v', role: 'gm' }],
      });
      vi.spyOn(host, 'selectedReply').mockReturnValue(mode === 'stale' ? null : row.mes);
      const body = { textContent: mode === 'visible' ? 'Hi' : '', querySelector: () => mode === 'media' ? {} : null };
      const node = { querySelector: () => body, getAttribute: () => null };
      const root = { querySelector: (s: string) => s.includes('edit_textarea') ? (mode === 'editor' ? {} : null) : node };
      vi.stubGlobal('document', { getElementById: () => root });
      vi.stubGlobal('getComputedStyle', () => ({ display: 'block' }));
      const warn = vi.spyOn(console, 'warn');
      restoreReplyView(host);
      expect(update).not.toHaveBeenCalled();
      expect(add).not.toHaveBeenCalled();
      expect(warn).not.toHaveBeenCalled();
    },
  );
});
