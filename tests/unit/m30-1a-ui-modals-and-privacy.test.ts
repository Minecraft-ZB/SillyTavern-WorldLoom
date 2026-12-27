import { afterEach, describe, expect, it, vi } from 'vitest';
import { demoRaw, ordinary, T } from './helpers';
import { makeEngine } from './fake';
import {
  BLOB_REVOKE_DELAY_MS,
  deleteAccountTempEmergencyCopy,
  exportLocalFileHonest,
  listAccountTempEmergencyCopies,
  openRescueRecoveryWizard,
  openSmartImportFileModal,
  openUnsavedEmergencyModal,
  saveOptInAccountTempEmergencyCopy,
  type SaveSafetyUiDeps,
} from '../../src/hosts/sillytavern/save-safety-ui';
import type { CanonPack } from '../../src/core';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

// Lightweight DOM harness supporting querySelector, querySelectorAll, closest, events, checkboxes & inputs
class MiniDomEl {
  tagName: string;
  id = '';
  className = '';
  hidden = false;
  disabled = false;
  checked = false;
  value = '';
  type = '';
  name = '';
  dataset: Record<string, string> = {};
  attributes = new Map<string, string>();
  children: MiniDomEl[] = [];
  parentElement: MiniDomEl | null = null;
  isConnected = true;
  private _innerHTML = '';
  private _textContent = '';
  private listeners = new Map<string, Set<(ev: any) => any>>();

  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase();
  }

  get textContent(): string {
    if (this.children.length) return this.children.map((c) => c.textContent).join('');
    return this._textContent;
  }
  set textContent(v: string) {
    this._textContent = String(v ?? '');
    this.children = [];
  }

  get innerHTML(): string {
    return this._innerHTML;
  }
  set innerHTML(html: string) {
    this._innerHTML = String(html ?? '');
    this.children = parseMiniHtml(this._innerHTML, this);
  }

  setAttribute(k: string, v: string) {
    this.attributes.set(k, v);
    if (k === 'id') this.id = v;
    if (k === 'class') this.className = v;
    if (k === 'hidden') this.hidden = true;
    if (k === 'disabled') this.disabled = true;
    if (k === 'checked') this.checked = true;
    if (k === 'value') this.value = v;
    if (k === 'type') this.type = v;
    if (k === 'name') this.name = v;
    if (k.startsWith('data-')) {
      const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      this.dataset[camel] = v;
    }
  }
  getAttribute(k: string): string | null {
    return this.attributes.get(k) ?? null;
  }

  appendChild(child: MiniDomEl) {
    child.parentElement = this;
    child.isConnected = this.isConnected;
    this.children.push(child);
    return child;
  }

  remove() {
    this.isConnected = false;
    if (this.parentElement) {
      this.parentElement.children = this.parentElement.children.filter((c) => c !== this);
      this.parentElement = null;
    }
  }

  addEventListener(type: string, fn: (ev: any) => any) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(fn);
  }
  removeEventListener(type: string, fn: (ev: any) => any) {
    this.listeners.get(type)?.delete(fn);
  }

  async dispatchAsync(type: string, init?: Record<string, any>) {
    const ev = { type, target: this, bubbles: true, ...init };
    let cur: MiniDomEl | null = this;
    while (cur) {
      for (const fn of [...(cur.listeners.get(type) || [])]) {
        await fn(ev);
      }
      if (!ev.bubbles) break;
      cur = cur.parentElement;
    }
  }

  matches(sel: string): boolean {
    const s = sel.trim();
    if (!s) return false;
    if (s.includes(',')) return s.split(',').some((p) => this.matches(p));
    if (s.startsWith('#')) return this.id === s.slice(1);
    if (s.startsWith('.')) return this.className.split(/\s+/).includes(s.slice(1));
    const attrMatch = s.match(/^([a-zA-Z0-9_-]*)\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/);
    if (attrMatch) {
      const [, tag, attr, val] = attrMatch;
      if (tag && this.tagName !== tag.toUpperCase()) return false;
      const has = this.attributes.has(attr);
      if (!has) return false;
      return val === undefined ? true : this.attributes.get(attr) === val;
    }
    return this.tagName === s.toUpperCase();
  }

  closest<T = MiniDomEl>(sel: string): T | null {
    let cur: MiniDomEl | null = this;
    while (cur) {
      if (cur.matches(sel)) return cur as unknown as T;
      cur = cur.parentElement;
    }
    return null;
  }

  querySelectorAll<T = MiniDomEl>(sel: string): T[] {
    const out: MiniDomEl[] = [];
    const visit = (node: MiniDomEl) => {
      for (const child of node.children) {
        if (child.matches(sel)) out.push(child);
        visit(child);
      }
    };
    visit(this);
    return out as unknown as T[];
  }

  querySelector<T = MiniDomEl>(sel: string): T | null {
    return this.querySelectorAll<T>(sel)[0] ?? null;
  }
}

function parseMiniHtml(html: string, rootParent: MiniDomEl): MiniDomEl[] {
  const VOID_TAGS = new Set(['input', 'br', 'hr', 'img', 'meta', 'link']);
  const stack: MiniDomEl[] = [rootParent];
  const topChildren: MiniDomEl[] = [];
  const tokenRe = /<\/?([a-zA-Z0-9_-]+)\b([^>]*)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(html)) !== null) {
    const full = m[0]!;
    if (m[3] !== undefined) {
      const cur = stack[stack.length - 1]!;
      if (cur !== rootParent && !cur.children.length) {
        cur.textContent = (cur.textContent || '') + m[3];
      }
      continue;
    }
    const tag = m[1]!.toLowerCase();
    const attrs = m[2] || '';
    if (full.startsWith('</')) {
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i]!.tagName.toLowerCase() === tag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    const el = new MiniDomEl(tag);
    const parent = stack[stack.length - 1]!;
    el.parentElement = parent;
    const attrRe = /([a-zA-Z0-9_:-]+)(?:="([^"]*)")?/g;
    let am: RegExpExecArray | null;
    while ((am = attrRe.exec(attrs)) !== null) {
      const k = am[1]!;
      if (k === '/') continue;
      el.setAttribute(k, am[2] ?? '');
    }
    if (parent === rootParent) topChildren.push(el);
    else parent.children.push(el);
    if (!VOID_TAGS.has(tag) && !full.endsWith('/>')) {
      stack.push(el);
    }
  }
  return topChildren;
}

describe('M30.1a UI Modals, Honest Export Gate, Privacy Defaults, Latest-2 Temp Copies & Equal-Length Edit Invalidation', () => {
  it('verifies 60s Blob URL retention, showSaveFilePicker cancel/fail/verified_written states, and honest browser download fallback', async () => {
    expect(BLOB_REVOKE_DELAY_MS).toBe(60_000);

    // 1. User cancels showSaveFilePicker (`AbortError`) -> status === 'cancelled'
    vi.stubGlobal('window', {
      showSaveFilePicker: vi.fn(async () => {
        const err = new Error('User cancelled');
        err.name = 'AbortError';
        throw err;
      }),
    });
    const rCancel = await exportLocalFileHonest('backup.json', '{"hello":1}');
    expect(rCancel.status).toBe('cancelled');

    // 2. Disk stream write throws -> status === 'failed'
    vi.stubGlobal('window', {
      showSaveFilePicker: vi.fn(async () => ({
        createWritable: async () => ({
          write: async () => { throw new Error('ENOSPC: no space left on device'); },
          close: async () => {},
        }),
      })),
    });
    const rFail = await exportLocalFileHonest('backup.json', '{"hello":1}');
    expect(rFail.status).toBe('failed');

    // 3. Stream write + close() succeeds -> status === 'verified_written'
    let closed = false;
    vi.stubGlobal('window', {
      showSaveFilePicker: vi.fn(async () => ({
        createWritable: async () => ({
          write: async () => {},
          close: async () => { closed = true; },
        }),
      })),
    });
    const rOk = await exportLocalFileHonest('backup.json', '{"hello":1}');
    expect(closed).toBe(true);
    expect(rOk.status).toBe('verified_written');

    // 4. Standard browser `<a download>` without showSaveFilePicker -> status === 'triggered_unverified' and URL is NOT revoked before 60s!
    vi.useFakeTimers();
    let revokedCount = 0;
    vi.stubGlobal('window', {});
    vi.stubGlobal('URL', {
      createObjectURL: () => 'blob:mock-60s',
      revokeObjectURL: () => { revokedCount++; },
    });
    const body = new MiniDomEl('body');
    vi.stubGlobal('document', {
      body,
      createElement: (t: string) => Object.assign(new MiniDomEl(t), { click() {}, href: '', download: '' }),
    });
    const rFallback = await exportLocalFileHonest('backup.json', '{"hello":1}');
    expect(rFallback.status).toBe('triggered_unverified');
    vi.advanceTimersByTime(59_000);
    expect(revokedCount).toBe(0); // Still alive at 59s!
    vi.advanceTimersByTime(1_500);
    expect(revokedCount).toBe(1); // Revoked after 60s!
  });

  it('enforces Unsaved Emergency Modal privacy defaults OFF + reopen reset + 0 default uploads + opt-in latest-2 account temp copies + equal-length middle edit invalidation + zero native checkpoint guidance', async () => {
    const { engine, host } = makeEngine();
    await engine.bind(JSON.stringify(demoRaw()), { startTick: T(0, 8), mode: 'new' });
    await engine.reconcile('init');

    // Stub in-memory SillyTavern `/api/files/*` for `user/files/` account temp copies
    const serverFiles = new Map<string, string>();
    let uploadCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/api/files/upload')) {
        uploadCalls++;
        const body = JSON.parse(String(init?.body || '{}'));
        const decoded = Buffer.from(body.data, 'base64').toString('utf8');
        serverFiles.set(`user/files/${body.name}`, decoded);
        return Response.json({ ok: true });
      }
      if (url.includes('/api/files/delete')) {
        const body = JSON.parse(String(init?.body || '{}'));
        serverFiles.delete(String(body.path).replace(/^\/+/, ''));
        return Response.json({ ok: true });
      }
      if (url.startsWith('/user/files/')) {
        const key = url.replace(/^\/+/, '');
        if (!serverFiles.has(key)) return new Response('Not Found', { status: 404 });
        return new Response(serverFiles.get(key)!, { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return new Response('Not Found', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const sendTextarea = new MiniDomEl('textarea');
    sendTextarea.id = 'send_textarea';
    sendTextarea.value = '夜巡记录草稿AB段待发送'; // 12 chars

    const docListeners = new Map<string, Set<() => void>>();
    const body = new MiniDomEl('body');
    body.appendChild(sendTextarea);
    vi.stubGlobal('document', {
      body,
      createElement: (t: string) => new MiniDomEl(t),
      querySelector: (sel: string) => (sel === '#send_textarea' ? sendTextarea : body.querySelector(sel)),
      addEventListener: (type: string, fn: () => void) => {
        if (!docListeners.has(type)) docListeners.set(type, new Set());
        docListeners.get(type)!.add(fn);
      },
      removeEventListener: (type: string, fn: () => void) => {
        docListeners.get(type)?.delete(fn);
      },
    });
    let written = '';
    vi.stubGlobal('window', {
      showSaveFilePicker: vi.fn(async () => ({
        createWritable: async () => ({ write: async (text: string) => { written = text; }, close: async () => {} }),
        getFile: async () => ({ text: async () => written }),
      })),
    });
    vi.stubGlobal('SillyTavern', {
      getContext: () => ({
        chat: [{ is_user: false, is_system: false, name: 'Char', mes: 'Greeting', extra: { reasoning: 'PRIVATE_REASONING_XYZ' }, swipes: ['Greeting', 'ALT_SWIPE_XYZ'], swipe_id: 0 }],
        chatMetadata: { canonEngine: host.getCampaign() },
        extensionSettings: {},
        getRequestHeaders: () => ({}),
      }),
    });

    const deps: SaveSafetyUiDeps = {
      engine,
      host: host as any,
      isWriter: () => host.isWriter(),
      releaseLock: () => {},
      acquireLockForSession: () => {},
      modal: (html) => {
        const m = new MiniDomEl('div');
        m.innerHTML = html;
        body.appendChild(m);
        return m as unknown as HTMLElement;
      },
      confirmDialog: async () => true,
      copyText: async () => true,
      toast: () => {},
      reportError: () => {},
      refreshUi: () => {},
      syncAutoHideNow: () => {},
    };

    // 1. Open modal #1: check privacy checkboxes are ALL false & explicitly forbids native "保存检查点"
    const modal1 = openUnsavedEmergencyModal(deps, { allowSafeRefresh: true }) as unknown as MiniDomEl;
    expect(modal1.innerHTML).toContain('请勿点击酒馆原生「保存检查点」');
    const cbReasoning1 = modal1.querySelector<MiniDomEl>('[data-emg-priv="reasoning"]')!;
    const cbSwipes1 = modal1.querySelector<MiniDomEl>('[data-emg-priv="swipes"]')!;
    const cbNeighbors1 = modal1.querySelector<MiniDomEl>('[data-emg-priv="neighbors"]')!;
    const cbOptIn1 = modal1.querySelector<MiniDomEl>('[data-emg-account-optin]')!;
    expect(cbReasoning1.checked).toBe(false);
    expect(cbSwipes1.checked).toBe(false);
    expect(cbNeighbors1.checked).toBe(false);
    expect(cbOptIn1.checked).toBe(false);

    // Check them all on modal #1, close, and reopen modal #2 -> MUST reset every checkbox back to FALSE!
    cbReasoning1.checked = true;
    cbSwipes1.checked = true;
    cbNeighbors1.checked = true;
    cbOptIn1.checked = true;
    modal1.remove();

    const modal2 = openUnsavedEmergencyModal(deps, { allowSafeRefresh: true }) as unknown as MiniDomEl;
    expect(modal2.querySelector<MiniDomEl>('[data-emg-priv="reasoning"]')!.checked).toBe(false);
    expect(modal2.querySelector<MiniDomEl>('[data-emg-priv="swipes"]')!.checked).toBe(false);
    expect(modal2.querySelector<MiniDomEl>('[data-emg-priv="neighbors"]')!.checked).toBe(false);
    expect(modal2.querySelector<MiniDomEl>('[data-emg-account-optin]')!.checked).toBe(false);

    // 2. Click export with default settings -> 0 server uploads! And `safe-refresh` unlocks because `showSaveFilePicker` verified write + close!
    const refreshBtn = modal2.querySelector<MiniDomEl>('[data-emg-act="safe-refresh"]')!;
    expect(refreshBtn.disabled).toBe(true);
    uploadCalls = 0;
    const exportBtn = modal2.querySelector<MiniDomEl>('[data-emg-act="export"]')!;
    await exportBtn.dispatchAsync('click');
    expect(uploadCalls).toBe(0); // Strictly 0 server upload by default!
    expect(refreshBtn.disabled).toBe(false);

    // 3. Modify middle characters of `#send_textarea` keeping EXACT same character length (12 chars: 'AB' -> 'CD')!
    expect('夜巡记录草稿AB段待发送'.length).toBe('夜巡记录草稿CD段待发送'.length);
    sendTextarea.value = '夜巡记录草稿CD段待发送';
    for (const fn of docListeners.get('input') || []) fn();
    // Old confirmation MUST immediately invalidate and re-disable `safe-refresh`!
    expect(refreshBtn.disabled).toBe(true);

    // 4. Opt-in account temporary copies (`user/files/`): strictly retains at most latest 2 copies and supports delete!
    for (let k = 1; k <= 3; k++) {
      const emg = engine.exportUnsavedEmergencyCopy({ unsavedDraftInput: `Opt-in copy #${k}` });
      await saveOptInAccountTempEmergencyCopy(emg.payload, emg.json);
    }
    const keptList = await listAccountTempEmergencyCopies();
    expect(keptList).toHaveLength(2); // 3rd oldest copy automatically evicted!
    await deleteAccountTempEmergencyCopy(keptList[0]!.fileName);
    const afterDelete = await listAccountTempEmergencyCopies();
    expect(afterDelete).toHaveLength(1);
  });

  it('prevents normal live saves from bypassing rescue backup export in openRescueRecoveryWizard and blocks emergency copy from overwriting a save in openSmartImportFileModal', async () => {
    const { engine, host } = makeEngine();
    await engine.bind(JSON.stringify(demoRaw()), { startTick: T(0, 8), mode: 'new' });
    await engine.reconcile('init');

    const body = new MiniDomEl('body');
    const deps: SaveSafetyUiDeps = {
      engine,
      host: host as any,
      isWriter: () => true,
      releaseLock: () => {},
      acquireLockForSession: () => {},
      modal: (html) => {
        const m = new MiniDomEl('div');
        m.innerHTML = html;
        body.appendChild(m);
        return m as unknown as HTMLElement;
      },
      confirmDialog: async () => true,
      copyText: async () => true,
      toast: () => {},
      reportError: () => {},
      refreshUi: () => {},
      syncAutoHideNow: () => {},
    };

    // 1. Live save opens `openRescueRecoveryWizard`: apply button starts disabled even for `chat_only` until rescue backup is exported!
    const wizard = openRescueRecoveryWizard(deps) as unknown as MiniDomEl;
    const chatOnlyRadio = wizard.querySelector<MiniDomEl>('input[value="chat_only"]')!;
    const applyBtn = wizard.querySelector<MiniDomEl>('[data-rescue-act="apply"]')!;
    chatOnlyRadio.checked = true;
    await chatOnlyRadio.dispatchAsync('change');
    expect(applyBtn.disabled).toBe(true); // Cannot bypass rescue export!

    // Cancel export (`AbortError`) -> apply button MUST remain disabled!
    vi.stubGlobal('window', {
      showSaveFilePicker: vi.fn(async () => {
        const err = new Error('cancel');
        err.name = 'AbortError';
        throw err;
      }),
    });
    const exportFirstBtn = wizard.querySelector<MiniDomEl>('[data-rescue-act="export-first"]')!;
    await exportFirstBtn.dispatchAsync('click');
    expect(applyBtn.disabled).toBe(true);

    // Verified write export -> unlocks apply button!
    vi.stubGlobal('window', {
      showSaveFilePicker: vi.fn(async () => ({
        createWritable: async () => ({ write: async () => {}, close: async () => {} }),
      })),
    });
    await exportFirstBtn.dispatchAsync('click');
    expect(applyBtn.disabled).toBe(true); // close() without a successful readback is insufficient
    let saved = '';
    vi.stubGlobal('window', {
      showSaveFilePicker: vi.fn(async () => ({
        createWritable: async () => ({ write: async (s: string) => { saved = s; }, close: async () => {} }),
        getFile: async () => ({ text: async () => saved }),
      })),
    });
    await exportFirstBtn.dispatchAsync('click');
    expect(applyBtn.disabled).toBe(false);
    vi.stubGlobal('window', { showSaveFilePicker: async () => { throw Object.assign(new Error(), {name:'AbortError'}); } });
    await exportFirstBtn.dispatchAsync('click');
    expect(applyBtn.disabled).toBe(true); // a cancelled retry invalidates the earlier confirmation

    // 2. Selecting a `canon-engine-unsaved-emergency` file in `openSmartImportFileModal` opens read-only text extractor (#ce-import-emergency-view) and NEVER overwrites current campaign!
    const savesBefore = host.saves;
    const emg = engine.exportUnsavedEmergencyCopy({ unsavedDraftInput: 'Rescued paragraph 99' });
    const impModal = openSmartImportFileModal(deps, emg.json) as unknown as MiniDomEl;
    expect(impModal.id).toBe('ce-import-emergency-view');
    expect(impModal.innerHTML).toContain('系统已阻止将其当作完整存档覆盖当前局');
    expect(host.saves).toBe(savesBefore);
    void (ordinary as unknown as CanonPack);
  });
});
