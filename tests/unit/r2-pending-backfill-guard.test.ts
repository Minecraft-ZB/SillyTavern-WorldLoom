// R2 P0 Billing-Safety Guard: Pending Historical Backfill Pause + One-Click Takeover Adoption
// Verifies passive chatLoaded() pauses with 0 LLM calls when > AUTO_RECONCILE_MODEL_LIMIT messages are pending,
// blocks even one unapproved historical message, blocks operations while pending_backfill with 0 calls,
// supports adoptTakeoverScope('latest' | 'recent') and explicit retry(), and renders crisp UI controls.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { transform } from 'esbuild';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeEngine, tick, at, occ } from './fake';
import { ROOT } from './helpers';
import { DEFAULT_SETTINGS, setLang } from '../../src/core';
import { AUTO_RECONCILE_MODEL_LIMIT } from '../../src/core/runtime/engine';
import { mountUi, refreshUi } from '../../src/hosts/sillytavern/ui';

const demo = readFileSync(join(ROOT, 'examples', 'demo', 'demo.canon.json'), 'utf8');
const START = tick(1, 9, 30);

type X = ReturnType<typeof makeEngine>;

function seedMessages(x: X, count: number, startIdx = 0): void {
  for (let i = startIdx; i < startIdx + count; i++) {
    const tag = `[M${String(i).padStart(2, '0')}]`;
    const mid = `m_${String(i).padStart(2, '0')}`;
    if (i === 0) {
      x.host.chat = [{ role: 'gm', text: `Opening scene at the harbor ${tag}`, mid, vid: 'v0' }];
    } else if (i % 2 === 1) {
      x.host.chat.push({ role: 'user', text: `Player checks the ledger ${tag}`, mid, vid: 'v0' });
    } else {
      x.host.chat.push({
        role: 'gm',
        text: `The harbor bell tolls softly ${tag}`,
        mid,
        vid: 'v0',
        swipes: [{ text: `The harbor bell tolls softly ${tag}`, vid: 'v0' }],
        swipeId: 0,
      });
    }
  }
}

/** Create a bound campaign with `interpretedCount` leading messages interpreted and `uninterpretedCount` trailing messages missing interpretations. */
async function setupPartialLegacyChat(interpretedCount: number, uninterpretedCount: number, systemBetween = 0): Promise<X> {
  const x = makeEngine();
  seedMessages(x, Math.max(1, interpretedCount));
  await x.engine.bind(demo, { startTick: START, mode: 'existing' });
  if (interpretedCount > 0) {
    await x.engine.reconcile('binding', { allowModel: true });
  }
  const initialLen = x.host.chat.length;
  for (let s = 0; s < systemBetween; s++) {
    x.host.chat.push({ role: 'system', text: `System divider #${s}`, mid: `sys_${s}`, vid: 'v0' });
  }
  const startNext = interpretedCount === 0 ? 1 : initialLen;
  const toAdd = interpretedCount === 0 ? Math.max(0, uninterpretedCount - 1) : uninterpretedCount;
  seedMessages(x, toAdd, startNext);
  x.model.calls.length = 0;
  return x;
}

describe('R2 P0 pending_backfill guard: engine core behavior', () => {
  it('exports AUTO_RECONCILE_MODEL_LIMIT = 0', () => {
    expect(AUTO_RECONCILE_MODEL_LIMIT).toBe(0);
  });

  it('passive onChatLoaded() with > 5 un-interpreted messages fires 0 model calls, sets pending_backfill, stays read-only & non-crashing', async () => {
    // 2 already interpreted + 2 system dividers + 18 un-interpreted = 22 messages total (simulating partially-interpreted legacy long save)
    const x = await setupPartialLegacyChat(2, 18, 2);
    const savesBefore = x.host.saves;

    await expect(x.engine.onChatLoaded()).resolves.toBeUndefined();

    expect(x.model.calls).toHaveLength(0);
    expect(x.host.saves).toBe(savesBefore); // passive load does not needlessly overwrite disk save
    const c = x.engine.campaign()!;
    expect(c.recoveryState.status).toBe('error');
    expect(c.recoveryState.errorKind).toBe('pending_backfill');
    expect(c.recoveryState.reason).toContain('检测到 18 条历史消息尚未解析');
    expect(c.recoveryState.reason).toContain('从最新起跑（0 调用）');
    expect(x.engine.status.phase).toBe('error');
    expect(x.engine.status.errorKind).toBe('pending_backfill');
    expect(x.engine.status.canRetry).toBe(true);
    expect(x.engine.status.pendingBackfillCount).toBe(18);
    expect(x.engine.current).not.toBeNull();
    expect(x.engine.current!.replay.issue).not.toBeNull();
    // Prefix manifest only covers the already-interpreted prefix before the first un-interpreted message
    expect(c.manifest.length).toBe(x.engine.current!.replay.issue!.index);
  });

  it.each([0, 1, 2, 5, 6, 20, 21])('passive load of %i new messages never authorizes a call', async (n) => {
    const x = await setupPartialLegacyChat(2, n, 2);
    await x.engine.onChatLoaded();
    expect(x.model.calls).toHaveLength(0);
    expect(x.engine.current!.replay.applied).toHaveLength(2);
    if (!n) expect(x.engine.status.phase).toBe('idle');
    else expect(x.engine.status).toMatchObject({errorKind:'pending_backfill',pendingBackfillCount:n});
  });

  it.each(['latest', 'recent'] as const)('%s keeps two confirmed messages when reviewing eight more', async scope => {
    const x = await setupPartialLegacyChat(2, 8, 1);
    const ids = x.host.readTranscript().filter(m => m.role !== 'system').map(m => m.messageId);
    const c = x.engine.campaign()!;
    const saved = structuredClone(c.ledgerRecords);
    const clock = structuredClone(x.engine.current!.replay.state.clock);
    await x.engine.onChatLoaded();
    const r = await x.engine.adoptTakeoverScope(scope, 4);
    const end = scope === 'latest' ? 10 : 6;
    expect(c.binding.takeoverBaselineIds).toEqual(ids.slice(2, end));
    expect(r!.applied.map(a => a.interp.messageId)).toEqual([...ids.slice(0,2), ...ids.slice(end)]);
    expect(c.ledgerRecords.slice(0, saved.length)).toEqual(saved);
    if (scope === 'latest') expect(r!.state.clock).toEqual(clock);
    expect(x.model.tasks('extract_user').length + x.model.tasks('evaluate').length).toBe(10-end);
    const before = structuredClone(c.binding);
    x.model.calls.length = 0;
    await x.engine.adoptTakeoverScope(scope, 4);
    await x.engine.onChatLoaded();
    expect(x.model.calls).toHaveLength(0);
    expect(c.binding).toEqual(before);
  });

  it('keeps prior skips, a non-default clock, relationship, appointment and manual marks across repeated adoption', async () => {
    const x = makeEngine();
    seedMessages(x, 4);
    await x.engine.bind(demo, {mode:'existing', startTick:START, takeoverScope:'recent', takeoverRecentCount:2});
    x.model.on('evaluate', null, {scene_end: at(1, 9, 45)});
    await x.engine.reconcile('binding', {allowModel:true});
    const c = x.engine.campaign()!;
    c.manualRecords = [{
      afterMessageId: 'm_03', at: 101,
      record: {recordId:'manual-01', kind:'authored_intervention', storyTime: {...x.engine.current!.replay.state.clock},
        sourceRefs:[], factsSetOrUnset:[], eventOccurrenceIds:[], visibility:{mode:'public', knower_ids:[]},
        summary:'Meet at the pier', evidenceKind:'direct',
        relations:[{people:['mira','ash'], bond:'friends', views:[], quote:'friends', source:'ui'}],
        schedules:[{action:'set', actors:['mira'], task:'Meet Ash at the pier', starts:START+60, ends:START+75, quote:'at the pier'}]},
    }];
    c.alignmentMarks = [{playId:'manual-01', playStamp:'stamp', kind:'aside'}];
    await x.engine.reconcile('local');
    const before = structuredClone(x.engine.current!.replay.state);
    expect(before.clock.lo).toBeGreaterThan(START);
    expect(before.relations).toHaveLength(1);
    expect(before.schedules).toHaveLength(1);
    const marks = structuredClone(c.alignmentMarks);
    x.model.calls.length = 0;
    seedMessages(x, 8, 4);
    await x.engine.onChatLoaded();
    await x.engine.adoptTakeoverScope('latest');
    await x.engine.adoptTakeoverScope('recent', 2);
    x.host.reload();
    await x.engine.onChatLoaded();
    expect(x.engine.current!.replay.state).toEqual(before);
    expect(x.engine.campaign()!.alignmentMarks).toEqual(marks);
    expect(x.engine.campaign()!.binding.takeoverBaselineIds).toEqual(
      x.host.chat.filter((_,i) => i < 2 || i >= 4).map(m => m.mid));
    expect(x.model.calls).toHaveLength(0);
  });

  it.each(['edit', 'swipe', 'delete', 'gap'] as const)('blocks partial takeover after a middle %s, including on repeat load', async kind => {
    const x = await setupPartialLegacyChat(4, 3);
    const c = x.engine.campaign()!;
    const original = structuredClone({binding:c.binding, ledger:c.ledgerRecords, manifest:c.manifest});
    if (kind === 'edit') x.host.edit(1, 'Edited earlier message');
    if (kind === 'swipe') x.host.chat[2].vid = 'another-variant';
    if (kind === 'delete') x.host.chat.splice(1, 1);
    if (kind === 'gap') x.host.chat.splice(2, 0, {role:'gm', mid:'middle', vid:'v0', text:'Inserted in the middle.'});
    for (const scope of ['latest','recent'] as const) {
      await x.engine.onChatLoaded();
      expect(x.engine.status.message).toContain('历史与存档不一致');
      await expect(x.engine.adoptTakeoverScope(scope, 2)).rejects.toMatchObject({kind:'conflicting_transcript'});
      expect({binding:c.binding, ledger:c.ledgerRecords, manifest:c.manifest}).toEqual(original);
    }
    expect(x.model.calls).toHaveLength(0);
  });

  it('does not bypass pending history via settings, generic reconciliation or an immediate send', async () => {
    const x = await setupPartialLegacyChat(2, 1);
    x.host.persona = () => ({name:'Ash',description:'The captain.'});
    x.host.addUser('A new input');
    expect(await x.engine.runOperation('normal')).toBe(false);
    for (const reason of ['ignore_first_message','binding','message_edited','preview','manual_rebuild','retry','any_future_hook']) {
      await x.engine.reconcile(reason);
      expect(x.engine.status.errorKind).toBe('pending_backfill');
    }
    expect(x.model.calls).toHaveLength(0);
  });

  it('rejects stale choices, inactive or unsaved campaigns and read-only tabs', async () => {
    const x = await setupPartialLegacyChat(2, 4);
    await x.engine.onChatLoaded();
    const c = x.engine.campaign()!;
    const binding = structuredClone(c.binding);
    const pending = x.engine.adoptTakeoverScope('recent', 2);
    c.branchId = 'another-branch';
    await expect(pending).rejects.toMatchObject({kind:'stale_response'});
    c.enabled = false;
    await expect(x.engine.adoptTakeoverScope('latest')).rejects.toBeDefined();
    c.enabled = true;
    x.host.writer = false;
    await expect(x.engine.adoptTakeoverScope('recent', 1)).rejects.toBeDefined();
    x.host.writer = true;
    c.recoveryState = {status:'unsaved', reason:'disk full', at:3};
    await expect(x.engine.adoptTakeoverScope('latest')).rejects.toBeDefined();
    expect(c.recoveryState.status).toBe('unsaved');
    expect(c.binding).toEqual(binding);
    expect(x.model.calls).toHaveLength(0);
  });

  it('never expands a confirmed run when the transcript changes during analysis', async () => {
    const x = await setupPartialLegacyChat(2, 4);
    await x.engine.onChatLoaded();
    const before = structuredClone(x.engine.campaign()!.binding);
    const saves = x.host.saves;
    x.model.taskGate.extract_user = async () => { x.host.addUser('Unconfirmed append'); };
    await expect(x.engine.adoptTakeoverScope('recent', 3)).rejects.toMatchObject({kind:'stale_response'});
    expect(x.engine.campaign()!.binding).toEqual(before);
    expect(x.model.tasks('extract_user')).toHaveLength(1);
    expect(x.model.tasks('evaluate')).toHaveLength(0);
    expect(x.host.saves).toBe(saves);
  });

  it('reuses the verified target across Persona and history writes, without accepting external changes', async () => {
    const x = makeEngine();
    x.host.persona = () => ({name:'Ash',description:'A traveler'});
    await x.engine.bind(demo, {mode:'existing',startTick:START,takeoverScope:'full'});
    const original = x.host.save.bind(x.host);
    const matches = x.host.matchesTarget.bind(x.host);
    const savedTargets: unknown[] = [];
    x.host.matchesTarget = t => matches(t) && t.integrity === x.host.integrity();
    x.host.save = async (target?: ReturnType<typeof x.host.captureTarget>) => {
      await original();
      x.host.integrityValue += '-next';
      if (target) { savedTargets.push(target); target.integrity = x.host.integrity(); }
    };
    await x.engine.reconcile('binding', {allowModel:true});
    expect(savedTargets.length).toBeGreaterThanOrEqual(2);
    expect(new Set(savedTargets).size).toBe(1);
    expect(x.engine.current!.replay.issue).toBeNull();
    x.host.addUser('Unconfirmed turn');
    x.model.taskGate.extract_user = async () => { x.host.integrityValue = 'external-change'; };
    await expect(x.engine.reconcile('manual_rebuild', {allowModel:true})).rejects.toMatchObject({kind:'stale_response'});
  });

  it('changing greeting visibility does not erase a confirmed opening before a decision', async () => {
    const x = await setupPartialLegacyChat(1, 0);
    const c = x.engine.campaign()!;
    const original = structuredClone(c.manifest);
    const before = x.host.saves;
    x.host.chat[0].role = 'system';
    await x.engine.reconcile('ignore_first_message');
    await x.engine.onChatLoaded();
    expect(x.engine.status.historyDivergenceIndex).toBe(0);
    expect(c.manifest).toEqual(original);
    expect(x.host.saves).toBe(before);
    x.host.chat[0].role = 'gm';
    await x.engine.reconcile('ignore_first_message');
    expect(x.engine.current!.replay.applied).toHaveLength(1);
    expect(x.engine.status.phase).toBe('idle');
    expect(x.model.calls).toHaveLength(0);
  });

  it('checks the writer between discovery and evaluation, not just between messages', async () => {
    const x = await setupPartialLegacyChat(2, 1);
    await x.engine.onChatLoaded();
    const before = x.host.saves;
    x.model.taskGate.discover = async () => { x.host.writer = false; };
    await expect(x.engine.adoptTakeoverScope('recent', 1)).rejects.toBeDefined();
    expect(x.model.tasks('discover')).toHaveLength(1);
    expect(x.model.tasks('evaluate')).toHaveLength(0);
    expect(x.host.saves).toBe(before);
  });

  it('cancel stops the next request and a passive reopen cannot resume paid analysis', async () => {
    const x = await setupPartialLegacyChat(2, 8);
    await x.engine.onChatLoaded();
    x.model.taskGate.discover = async () => { x.engine.cancel(); };
    await expect(x.engine.adoptTakeoverScope('recent', 4)).rejects.toMatchObject({kind:'cancelled'});
    expect(x.model.tasks('evaluate')).toHaveLength(0);
    x.model.calls.length = 0;
    await x.engine.onChatLoaded();
    expect(x.model.calls).toHaveLength(0);
    expect(x.engine.current!.replay.applied).toHaveLength(2);
    expect(x.engine.status.errorKind).toBe('pending_backfill');
  });

  it('a verified skip that never left the browser cannot be reported as a successful takeover', async () => {
    const x = await setupPartialLegacyChat(2, 8);
    await x.engine.onChatLoaded();
    const before = structuredClone(x.engine.campaign()!.binding);
    x.host.saveVerifiedFault = 'not_sent';
    await expect(x.engine.adoptTakeoverScope('latest')).rejects.toMatchObject({kind:'persistence_failure'});
    expect(x.engine.campaign()!.binding).toEqual(before);
    expect(x.engine.status.errorKind).toBe('pending_backfill');
    expect(x.engine.current!.replay.applied).toHaveLength(2);
    expect(x.model.calls).toHaveLength(0);
  });

  it('sending an operation while pending_backfill is active is blocked with 0 model calls (including 0 profile calls)', async () => {
    const x = await setupPartialLegacyChat(0, 12);
    // Clear playerProfiles so we also prove ensureProfile() does NOT sneak in an LLM call
    x.engine.campaign()!.playerProfiles = undefined;

    await x.engine.onChatLoaded();
    expect(x.model.calls).toHaveLength(0);
    expect(x.engine.campaign()!.recoveryState.errorKind).toBe('pending_backfill');

    // User tries to send a message while paused
    x.host.addUser('I walk down to the dock anyway. [BLOCKED]');
    x.model.draft('Should never be drafted.');
    const committed = await x.engine.runOperation('normal');

    expect(committed).toBe(false);
    expect(x.model.calls).toHaveLength(0);
    const c = x.engine.campaign()!;
    expect(c.recoveryState.status).toBe('error');
    expect(c.recoveryState.errorKind).toBe('pending_backfill');
    expect(c.recoveryState.op).toBeUndefined();
    expect(x.engine.status.phase).toBe('error');
    expect(x.engine.status.errorKind).toBe('pending_backfill');
    expect(x.engine.status.pendingBackfillCount).toBe(13);

    // Direct reconcile('operation') also throws EngineError('pending_backfill') with 0 calls
    await expect(x.engine.reconcile('operation')).rejects.toMatchObject({ kind: 'pending_backfill' });
    expect(x.model.calls).toHaveLength(0);
  });

  it('adoptTakeoverScope("latest") preserves the confirmed prefix and skips only the pending suffix with 0 model calls, restores idle/ok, and supports subsequent turn + delete + replay cleanly', async () => {
    const x = await setupPartialLegacyChat(2, 18, 1);
    await x.engine.onChatLoaded();
    expect(x.model.calls).toHaveLength(0);
    expect(x.engine.status.errorKind).toBe('pending_backfill');

    const savesBefore = x.host.saves;
    const expectedNonSysIds = x.host.readTranscript().filter((e) => e.role !== 'system').slice(2).map((e) => e.messageId);
    const totalLen = x.host.chat.length;

    const r = await x.engine.adoptTakeoverScope('latest');

    expect(r).not.toBeNull();
    expect(r!.issue).toBeNull();
    expect(x.model.calls).toHaveLength(0);
    expect(x.host.saves).toBeGreaterThan(savesBefore);
    const c = x.engine.campaign()!;
    expect(c.binding.takeoverScope).toBe('latest');
    expect(c.binding.takeoverBaselineIds).toEqual(expectedNonSysIds);
    expect(c.binding.takeoverSkipCount).toBe(expectedNonSysIds.length);
    expect(c.recoveryState.status).toBe('ok');
    expect(x.engine.status.phase).toBe('idle');
    expect(x.engine.status.errorKind).toBeUndefined();
    expect(c.transcriptFingerprint).toBe(r!.fingerprint);
    expect(c.manifest).toHaveLength(totalLen);

    // Subsequent real story turn runs normally on top of adopted baseline
    x.host.addUser('I greet Mira by the lighthouse. [NEW_U]');
    x.model.draft('Mira waves back across the harbor mist. [NEW_G]');
    x.model.on('evaluate', (i) => String(i.candidate).includes('[NEW_G]'), {
      scene_end: at(1, 9, 45),
      scene_entities: ['mira'],
      occurrences: [occ('o_adopt', 'Mira waves across the mist', 'Mira waves back across the harbor mist', { actors: ['mira'] })],
    });
    const ok = await x.engine.runOperation('normal');
    expect(ok).toBe(true);
    expect(x.engine.current!.replay.issue).toBeNull();
    expect(x.engine.current!.replay.applied).toHaveLength(4);
    expect(x.engine.status.phase).toBe('idle');

    // Deleting the 2 newly added messages rolls back cleanly with 0 LLM calls and baseline intact
    const callsBeforeDelete = x.model.calls.length;
    x.host.chat.splice(totalLen, 2);
    x.engine.sourceChanged('message_deleted');
    const rDel = await x.engine.reconcile('message_deleted');
    expect(rDel!.issue).toBeNull();
    expect(rDel!.applied).toHaveLength(2);
    expect(x.model.calls).toHaveLength(callsBeforeDelete);
    expect(x.engine.campaign()!.binding.takeoverBaselineIds).toEqual(expectedNonSysIds);
    expect(x.engine.campaign()!.transcriptFingerprint).toBe(rDel!.fingerprint);
    expect(x.engine.status.phase).toBe('idle');
  });

  it('adoptTakeoverScope("recent", 2) skips earlier prefix and interprets ONLY the last 2 non-system messages', async () => {
    const x = await setupPartialLegacyChat(0, 10, 2);
    await x.engine.onChatLoaded();
    expect(x.model.calls).toHaveLength(0);
    expect(x.engine.status.errorKind).toBe('pending_backfill');

    const nonSys = x.host.readTranscript().filter((e) => e.role !== 'system');
    const expectedSkipped = nonSys.slice(0, nonSys.length - 2).map((e) => e.messageId);
    const expectedTail = nonSys.slice(-2).map((e) => e.messageId);

    const r = await x.engine.adoptTakeoverScope('recent', 2);

    expect(r).not.toBeNull();
    expect(r!.issue).toBeNull();
    const c = x.engine.campaign()!;
    expect(c.binding.takeoverScope).toBe('recent');
    expect(c.binding.takeoverBaselineIds).toEqual(expectedSkipped);
    expect(c.binding.takeoverSkipCount).toBe(expectedSkipped.length);
    expect(r!.applied.map((a) => a.interp.messageId)).toEqual(expectedTail);
    expect(c.recoveryState.status).toBe('ok');
    expect(x.engine.status.phase).toBe('idle');
    // Only the last 2 messages were sent to extract_user / evaluate
    expect(x.model.tasks('extract_user').length + x.model.tasks('evaluate').length).toBe(2);
  });

  it('explicit retry() clears pending_backfill and resumes full backfill across all remaining messages', async () => {
    const x = await setupPartialLegacyChat(1, 7); // 7 un-interpreted > 5
    await x.engine.onChatLoaded();
    expect(x.model.calls).toHaveLength(0);
    expect(x.engine.campaign()!.recoveryState.errorKind).toBe('pending_backfill');

    await x.engine.retry();

    const c = x.engine.campaign()!;
    expect(c.recoveryState.status).toBe('ok');
    expect(x.engine.status.phase).toBe('idle');
    expect(x.engine.current!.replay.issue).toBeNull();
    expect(x.engine.current!.replay.applied).toHaveLength(8);
    expect(x.model.tasks('extract_user').length + x.model.tasks('evaluate').length).toBe(7);
  });
});

// ---------------------------------------------------------------------------
// Minimal DOM harness for UI status bar & hub verification
// ---------------------------------------------------------------------------

class MiniClassList {
  private set = new Set<string>();
  add(...tokens: string[]) { for (const tok of tokens) if (tok) this.set.add(tok); }
  remove(...tokens: string[]) { for (const tok of tokens) this.set.delete(tok); }
  toggle(token: string, force?: boolean): boolean {
    if (force === undefined) {
      if (this.set.has(token)) { this.set.delete(token); return false; }
      this.set.add(token); return true;
    }
    if (force) this.set.add(token);
    else this.set.delete(token);
    return force;
  }
  contains(token: string) { return this.set.has(token); }
  toString() { return [...this.set].join(' '); }
  setFromString(raw: string) {
    this.set.clear();
    for (const tok of raw.split(/\s+/).filter(Boolean)) this.set.add(tok);
  }
}

const VOID_TAGS = new Set(['input', 'br', 'hr', 'img', 'meta', 'link', 'source', 'path']);

function unescHtml(s: string): string {
  return s
    .replaceAll('&#39;', "'")
    .replaceAll('&quot;', '"')
    .replaceAll('&gt;', '>')
    .replaceAll('&lt;', '<')
    .replaceAll('&amp;', '&');
}

function camelDataKey(raw: string): string {
  return raw.replace(/-([a-z0-9])/gi, (_, ch: string) => ch.toUpperCase());
}

class MiniEl {
  tagName: string;
  id = '';
  name = '';
  type = '';
  value = '';
  title = '';
  disabled = false;
  open = false;
  isConnected = true;
  style: Record<string, string> = {};
  dataset: Record<string, string> = {};
  attrs = new Map<string, string>();
  classList = new MiniClassList();
  parentElement: MiniEl | null = null;
  children: MiniEl[] = [];
  listeners = new Map<string, Array<(ev: any) => void>>();
  private _text = '';
  private _rawHtml = '';
  private _parts: Array<string | MiniEl> = [];

  constructor(tag: string) { this.tagName = tag.toUpperCase(); }
  get className() { return this.classList.toString(); }
  set className(v: string) { this.classList.setFromString(String(v ?? '')); }
  get textContent(): string {
    if (this._parts.length > 0) return this._parts.map((p) => (typeof p === 'string' ? p : p.textContent)).join('');
    if (this.children.length === 0) return this._text;
    return this._text + this.children.map((c) => c.textContent).join('');
  }
  set textContent(v: string) { this.children = []; this._parts = []; this._text = String(v ?? ''); this._rawHtml = this._text; }
  get innerHTML(): string { return this._rawHtml; }
  set innerHTML(html: string) {
    this._rawHtml = String(html ?? '');
    this._text = '';
    this.children = [];
    this._parts = [];
    parseHtmlInto(this, this._rawHtml);
  }
  appendText(txt: string) { if (!txt) return; this._parts.push(txt); if (this.children.length === 0) this._text += txt; }
  setAttribute(name: string, val: string) {
    const k = name.toLowerCase();
    const s = String(val ?? '');
    this.attrs.set(k, s);
    if (k === 'id') this.id = s;
    else if (k === 'class') this.className = s;
    else if (k === 'type') this.type = s;
    else if (k === 'disabled') this.disabled = true;
    else if (k.startsWith('data-')) this.dataset[camelDataKey(k.slice(5))] = s;
  }
  getAttribute(name: string): string | null {
    const k = name.toLowerCase();
    if (k === 'id') return this.id || null;
    if (k === 'class') return this.className || null;
    if (k === 'disabled') return this.disabled ? '' : null;
    if (k.startsWith('data-')) {
      const dk = camelDataKey(k.slice(5));
      return dk in this.dataset ? this.dataset[dk] : null;
    }
    return this.attrs.has(k) ? this.attrs.get(k)! : null;
  }
  append(...nodes: MiniEl[]) { for (const n of nodes) this.appendChild(n); }
  appendChild(child: MiniEl): MiniEl {
    child.parentElement = this;
    child.isConnected = this.isConnected;
    this.children.push(child);
    this._parts.push(child);
    return child;
  }
  insertBefore(child: MiniEl, ref: MiniEl | null): MiniEl {
    if (!ref) return this.appendChild(child);
    const idx = this.children.indexOf(ref);
    if (idx < 0) return this.appendChild(child);
    child.parentElement = this;
    child.isConnected = this.isConnected;
    this.children.splice(idx, 0, child);
    this._parts.splice(idx, 0, child);
    return child;
  }
  contains(other: MiniEl | null): boolean {
    let cur = other;
    while (cur) { if (cur === this) return true; cur = cur.parentElement; }
    return false;
  }
  remove() {
    if (this.parentElement) {
      const i = this.parentElement.children.indexOf(this);
      if (i >= 0) this.parentElement.children.splice(i, 1);
      this.parentElement = null;
    }
  }
  focus() {}
  showModal() { this.open = true; }
  close() { this.open = false; }
  addEventListener(ev: string, fn: (e: any) => void) {
    const arr = this.listeners.get(ev) ?? [];
    arr.push(fn);
    this.listeners.set(ev, arr);
  }
  click() {
    if (this.disabled) return;
    const ev: any = { type: 'click', target: this, currentTarget: this, preventDefault() {}, stopPropagation() {} };
    let cur: MiniEl | null = this;
    while (cur) {
      ev.currentTarget = cur;
      for (const fn of [...(cur.listeners.get('click') ?? [])]) fn(ev);
      cur = cur.parentElement;
    }
  }
  matches(selector: string): boolean {
    return selector.split(',').map((s) => s.trim()).filter(Boolean).some((part) => matchSimple(this, part));
  }
  closest<T = MiniEl>(selector: string): T | null {
    let cur: MiniEl | null = this;
    while (cur) { if (cur.matches(selector)) return cur as unknown as T; cur = cur.parentElement; }
    return null;
  }
  querySelectorAll<T = MiniEl>(selector: string): T[] {
    const out: MiniEl[] = [];
    const parts = selector.split(',').map((s) => s.trim()).filter(Boolean);
    const walk = (node: MiniEl) => {
      for (const ch of node.children) {
        if (parts.some((p) => matchSimple(ch, p))) out.push(ch);
        walk(ch);
      }
    };
    walk(this);
    return out as unknown as T[];
  }
  querySelector<T = MiniEl>(selector: string): T | null { return this.querySelectorAll<T>(selector)[0] ?? null; }
}

function matchSimple(el: MiniEl, token: string): boolean {
  let rest = token.trim();
  const tagMatch = rest.match(/^[a-zA-Z][a-zA-Z0-9-]*/);
  if (tagMatch) {
    if (el.tagName !== tagMatch[0].toUpperCase()) return false;
    rest = rest.slice(tagMatch[0].length);
  }
  while (rest.length > 0) {
    if (rest.startsWith('#')) {
      const m = rest.match(/^#([a-zA-Z0-9_-]+)/);
      if (!m || el.id !== m[1]) return false;
      rest = rest.slice(m[0].length);
    } else if (rest.startsWith('.')) {
      const m = rest.match(/^\.([a-zA-Z0-9_-]+)/);
      if (!m || !el.classList.contains(m[1])) return false;
      rest = rest.slice(m[0].length);
    } else if (rest.startsWith('[')) {
      const m = rest.match(/^\[([a-zA-Z0-9_-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/);
      if (!m) return false;
      const actual = el.getAttribute(m[1]);
      const expected = m[2] ?? m[3] ?? m[4];
      if (expected === undefined) { if (actual === null) return false; }
      else if (actual !== expected) return false;
      rest = rest.slice(m[0].length);
    } else {
      return false;
    }
  }
  return true;
}

function parseHtmlInto(root: MiniEl, html: string) {
  const stack: MiniEl[] = [root];
  const tokenRe = /<!--[\s\S]*?-->|<\/([a-zA-Z][a-zA-Z0-9-]*)\s*>|<([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^<>]*?)?)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(html)) !== null) {
    const parent = stack[stack.length - 1];
    if (m[5] !== undefined) { parent.appendText(unescHtml(m[5])); continue; }
    if (m[1]) {
      const closing = m[1].toUpperCase();
      for (let i = stack.length - 1; i >= 1; i--) {
        if (stack[i].tagName === closing) { stack.length = i; break; }
      }
      continue;
    }
    if (m[2]) {
      const tag = m[2].toLowerCase();
      const el = new MiniEl(tag);
      const attrRe = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
      let am: RegExpExecArray | null;
      while ((am = attrRe.exec(m[3] || '')) !== null) el.setAttribute(am[1], unescHtml(am[2] ?? am[3] ?? am[4] ?? ''));
      parent.appendChild(el);
      if (!m[4] && !VOID_TAGS.has(tag)) stack.push(el);
    }
  }
}

function installUiEnv() {
  const head = new MiniEl('head');
  const body = new MiniEl('body');
  const docEl = new MiniEl('html');
  docEl.append(head, body);
  const sendForm = new MiniEl('form');
  sendForm.id = 'send_form';
  const extSettings = new MiniEl('div');
  extSettings.id = 'extensions_settings';
  body.append(sendForm, extSettings);

  const doc: any = {
    head,
    body,
    documentElement: docEl,
    activeElement: null,
    createElement: (tag: string) => new MiniEl(tag),
    getElementById: (id: string) => body.querySelector('#' + id) ?? head.querySelector('#' + id),
    querySelector: (sel: string) => body.querySelector(sel) ?? head.querySelector(sel),
    querySelectorAll: (sel: string) => [...body.querySelectorAll(sel), ...head.querySelectorAll(sel)],
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  const store = new Map<string, string>();
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', {
    innerWidth: 1440,
    innerHeight: 900,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    getComputedStyle: vi.fn(() => ({ backgroundColor: 'rgb(20,22,28)', color: 'rgb(230,234,242)', getPropertyValue: () => '' })),
    matchMedia: vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  });
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
  });
  vi.stubGlobal('HTMLElement', MiniEl);
  vi.stubGlobal('SillyTavern', {
    getContext: () => ({
      chatId: 'chat-science-823',
      chat: Array.from({ length: 823 }, (_, i) => ({ is_user: i % 2 === 1, mes: `floor ${i}` })),
      characters: [{ name: 'Long Legacy World', avatar: 'legacy-world.png' }],
      characterId: 0,
      chatMetadata: {},
      extensionSettings: {},
      saveSettingsDebounced: vi.fn(),
      ConnectionManagerRequestService: { getSupportedProfiles: () => [] },
    }),
  });
  return { body };
}

const origLocalStorage = (globalThis as any).localStorage;
afterEach(() => {
  setLang('zh');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  (globalThis as any).localStorage = origLocalStorage;
});

describe('R2 P0 pending_backfill guard: #canon-engine-status, #ce-hub & CSS hygiene', () => {
  it('renders adopt-latest, adopt-recent, and retry buttons on #canon-engine-status AND #ce-hub and wires clicks to engine methods', async () => {
    const { body } = installUiEnv();
    const adoptTakeoverScope = vi.fn(async () => null);
    const retry = vi.fn(async () => {});
    const camp: any = {
      enabled: true,
      sessionId: 'ses-823',
      chatId: 'chat-science-823',
      branchId: 'br-823',
      packVersion: '1.0.0',
      packHash: 'hash-823',
      transcriptFingerprint: 'fp-2',
      manifest: [],
      binding: { startTick: START, startLabel: 'D1', originDate: null },
      recoveryState: {
        status: 'error',
        errorKind: 'pending_backfill',
        reason: '检测到 821 条历史消息尚未解析，已暂停自动回填以防意外消耗。请点「从最新起跑（0 调用）」、仅补最近 20 楼，或手动继续补全。',
      },
      uiPreferences: { spoilers: false },
      worldSettings: { overrides: [] },
    };
    const engine: any = {
      settings: { ...DEFAULT_SETTINGS, debug: false },
      status: {
        phase: 'error',
        message: camp.recoveryState.reason,
        errorKind: 'pending_backfill',
        canRetry: true,
        canCancel: false,
        pendingBackfillCount: 821,
      },
      copilot: { phase: 'idle' },
      notices: [],
      noticeSeq: 0,
      lastTimings: null,
      lastReport: null,
      current: null,
      campaign: () => camp,
      isBusy: () => false,
      pendingLeap: () => null,
      storyNow: () => START,
      pacing: () => 'episodic',
      livingWorldMode: () => 'auto',
      livingWorldUnreadCount: () => 0,
      integrationView: () => ({ topicBlocks: [] }),
      playerIdentityView: () => ({ sourceId: null, playerId: 'p1', candidates: [] }),
      originalProgress: () => ({ at: 0, total: 0 }),
      packInfo: () => ({ packId: 'legacy-world', title: 'Long Legacy World' }),
      packMissing: () => false,
      packOutdated: () => false,
      worldView: () => ({ unchecked: [], overrides: [], additions: [], manual: [] }),
      stuck: () => null,
      adoptTakeoverScope,
      retry,
      cancel: vi.fn(),
    };
    const host: any = {
      chatId: () => 'chat-science-823',
      isGroup: () => false,
      getCampaign: () => camp,
      readTranscript: () => [],
      sceneTracker: null,
    };
    const settings: any = { ...DEFAULT_SETTINGS, uiLang: 'zh', taskProfileId: '' };

    mountUi(engine, host, () => settings, () => null);
    refreshUi();

    // 1. Check #canon-engine-status buttons & labels
    const statusBar = body.querySelector('#canon-engine-status')!;
    expect(statusBar.dataset.errorKind).toBe('pending_backfill');
    const latestBtn = statusBar.querySelector('[data-act="adopt-latest"]')!;
    const recentBtn = statusBar.querySelector('[data-act="adopt-recent"]')!;
    const retryBtn = statusBar.querySelector('[data-act="retry"]')!;
    expect(latestBtn).toBeTruthy();
    expect(latestBtn.textContent).toBe('从最新起跑（0 调用）');
    expect(recentBtn).toBeTruthy();
    expect(recentBtn.textContent).toBe('补读最近几条（可选条数）');
    expect(retryBtn).toBeTruthy();
    expect(retryBtn.textContent).toBe('补读全部待处理消息');

    // Click buttons on status bar
    latestBtn.click();
    await vi.waitFor(() => { expect(adoptTakeoverScope).toHaveBeenCalledWith('latest'); });

    recentBtn.click();
    expect(adoptTakeoverScope).toHaveBeenCalledTimes(1);
    body.querySelector('.ce-confirm-cancel')!.click();
    await Promise.resolve();
    expect(adoptTakeoverScope).toHaveBeenCalledTimes(1);
    recentBtn.click();
    body.querySelector('.ce-confirm-ok')!.click();
    await vi.waitFor(() => { expect(adoptTakeoverScope).toHaveBeenCalledWith('recent', 20); });

    retryBtn.click();
    expect(retry).not.toHaveBeenCalled();
    body.querySelector('.ce-confirm-ok')!.click();
    await vi.waitFor(() => { expect(retry).toHaveBeenCalledTimes(1); });

    // 2. Open #ce-hub and check .ch-backfill-guard buttons & click wiring
    statusBar.querySelector('[data-act="hub"]')!.click();
    const hub = body.querySelector('#ce-hub')!;
    expect(hub.open).toBe(true);
    const guardBox = hub.querySelector('.ch-backfill-guard')!;
    expect(guardBox).toBeTruthy();
    expect(guardBox.textContent).toContain('821 条待解析');

    const hubLatest = guardBox.querySelector('[data-act="adopt-latest"]')!;
    const hubRecent = guardBox.querySelector('[data-act="adopt-recent"]')!;
    const hubRetry = guardBox.querySelector('[data-act="retry"]')!;
    expect(hubLatest.textContent).toBe('从最新起跑（0 调用）');
    expect(hubRecent.textContent).toBe('补读最近几条（可选条数）');
    expect(hubRetry.textContent).toBe('补读全部待处理消息');

    hubLatest.click();
    await vi.waitFor(() => { expect(adoptTakeoverScope).toHaveBeenCalledTimes(3); });
    expect(adoptTakeoverScope.mock.calls[2]).toEqual(['latest']);
  });

  it('style.css pending backfill guard block uses ONLY --ce-* tokens & color-mix() with 0 hex/rgb/warnings', async () => {
    const css = readFileSync(join(ROOT, 'style.css'), 'utf8');
    const marker = '/* === R2 Pending Backfill Guard';
    const startIdx = css.indexOf(marker);
    expect(startIdx).toBeGreaterThan(0);
    const block = css.slice(startIdx).replace(/\/\*[\s\S]*?\*\//g, '');

    expect(block.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).toEqual([]);
    expect(block.match(/\brgba?\s*\(/gi) ?? []).toEqual([]);
    expect(block).not.toMatch(/color-scheme\s*:\s*dark\b/i);
    expect(block).toContain('var(--ce-');
    expect(block).toContain('color-mix(in srgb,');

    const parsed = await transform(css, { loader: 'css' });
    expect(parsed.warnings).toEqual([]);
  });
});
