// R2 Task 1 Core: Legacy Long-Chat Takeover Scope (latest / recent / full)
// Verifies deterministic skipMessageIds replay, 0-call 'latest' takeover, bounded 'recent' backfill,
// backwards-compatible 'full'/omitted behavior, delete/swipe/branch/continue edge cases, and v2 import-v1 alignment.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeEngine, tick, at, occ } from './fake';
import { ROOT } from './helpers';
import { validatePackText } from '../../src/core/domain/pack';
import { sha256 } from '../../src/core/domain/util';
import { baseKey, replay } from '../../src/core/runtime/replay';
import { getLang, setLang, type BackfillProgress } from '../../src/core';
import type { Interpretation, ManualRecord, SourceEntry } from '../../src/core/runtime/types';
import { convert } from '../../src/v2/import-v1';

const demo = readFileSync(join(ROOT, 'examples', 'demo', 'demo.canon.json'), 'utf8');
const START = tick(1, 9, 30);

type X = ReturnType<typeof makeEngine>;

/** Populate a FakeHost with `totalFloors` alternating messages (floor 0 is greeting GM, then user/gm pairs). */
function seedExistingChat(x: X, totalFloors: number): void {
  x.host.chat = [{ role: 'gm', text: 'Opening scene at the harbor. [H00]', mid: 'hist_00', vid: 'v0' }];
  for (let i = 1; i < totalFloors; i++) {
    const tag = `[H${String(i).padStart(2, '0')}]`;
    const mid = `hist_${String(i).padStart(2, '0')}`;
    if (i % 2 === 1) {
      x.host.chat.push({ role: 'user', text: `Player checks the harbor log ${tag}`, mid, vid: 'v0' });
    } else {
      x.host.chat.push({
        role: 'gm',
        text: `The harbor bell rings quietly ${tag}`,
        mid,
        vid: 'v0',
        swipes: [{ text: `The harbor bell rings quietly ${tag}`, vid: 'v0' }],
        swipeId: 0,
      });
    }
  }
}

async function runNormalTurn(x: X, userText: string, gmDraft: string, evalPatch: Record<string, unknown> = {}) {
  x.host.addUser(userText);
  x.model.draft(gmDraft);
  const marker = gmDraft.slice(-6);
  x.model.on('evaluate', (i) => String(i.candidate).includes(marker), evalPatch);
  return x.engine.runOperation('normal');
}

describe('R2 takeover scope: replay() skipMessageIds contract', () => {
  it('skips baseline messageIds (array & Set), preserves 1:1 stateHashes/prefixHashes, and applies anchored manual records', () => {
    const loaded = validatePackText(demo).loaded!;
    const entries: SourceEntry[] = [
      { index: 0, messageId: 'm0', variantId: 'v0', contentHash: sha256('gm\0g0'), role: 'gm', name: 'gm', text: 'g0' },
      { index: 1, messageId: 'm1', variantId: 'v0', contentHash: sha256('user\0u1'), role: 'user', name: 'user', text: 'u1' },
      { index: 2, messageId: 'm2', variantId: 'v0', contentHash: sha256('gm\0g2'), role: 'gm', name: 'gm', text: 'g2' },
      { index: 3, messageId: 'm3', variantId: 'v0', contentHash: sha256('user\0u3'), role: 'user', name: 'user', text: 'u3' },
    ];
    const u3Key = baseKey(entries[3]);
    const u3Interp: Interpretation = {
      key: u3Key,
      messageId: 'm3',
      variantId: 'v0',
      contentHash: entries[3].contentHash,
      role: 'user',
      commitId: 'cmt_u3',
      createdAt: 100,
      origin: 'extraction',
      records: [],
      intents: [],
      stateClaims: [],
      playerActions: [],
      dependsOn: [{ messageId: 'm2', contentHash: entries[2].contentHash }],
      sceneEnd: null,
      flashback: false,
      sceneEntities: [],
      offscreenBasis: [],
      warnings: [],
    };
    const manualAfterSkipped: ManualRecord = {
      afterMessageId: 'm2',
      at: 99,
      record: {
        recordId: 'man_1',
        kind: 'authored_intervention',
        storyTime: { lo: START, hi: START, precision: 'minute' },
        sourceRefs: [],
        factsSetOrUnset: [{ op: 'set', entity_id: 'mira', predicate: 'location', value: 'pier', until: 'lasting' }],
        eventOccurrenceIds: [],
        visibility: { mode: 'public', knower_ids: [] },
        summary: 'manual anchor on skipped baseline tail',
        evidenceKind: 'direct',
      },
    };

    const resArray = replay({
      pack: loaded,
      branchId: 'br1',
      bootstrap: [],
      entries,
      store: { [u3Key]: [u3Interp] },
      manual: [manualAfterSkipped],
      skipMessageIds: ['m0', 'm1', 'm2'],
    });
    expect(resArray.issue).toBeNull();
    expect(resArray.stateHashes).toHaveLength(entries.length);
    expect(resArray.prefixHashes).toHaveLength(entries.length);
    expect(resArray.applied).toHaveLength(1);
    expect(resArray.applied[0].index).toBe(3);
    // Manual record anchored after skipped message m2 took effect BEFORE m3 (reflected in stateHashes[3] vs stateHashes[2])
    expect(resArray.stateHashes[3]).not.toBe(resArray.stateHashes[2]);
    expect(resArray.ledger.some((r) => r.recordId === 'man_1')).toBe(true);

    const resSet = replay({
      pack: loaded,
      branchId: 'br1',
      bootstrap: [],
      entries,
      store: { [u3Key]: [u3Interp] },
      manual: [manualAfterSkipped],
      skipMessageIds: new Set(['m0', 'm1', 'm2']),
    });
    expect(resSet.issue).toBeNull();
    expect(resSet.fingerprint).toBe(resArray.fingerprint);
    expect(resSet.stateHashes).toEqual(resArray.stateHashes);
    expect(resSet.applied).toHaveLength(1);
  });
});

describe('R2 takeover scope: latest / recent / full binding & reconciliation', () => {
  it('latest on 45-floor existing chat: 0 LLM calls during bind+reconcile, ends idle, next turn runs ensureProfile + full commit', async () => {
    const x = makeEngine();
    seedExistingChat(x, 45);

    await x.engine.bind(demo, { startTick: START, mode: 'existing', takeoverScope: 'latest' });
    const c = x.engine.campaign()!;
    expect(c.binding.takeoverScope).toBe('latest');
    expect(c.binding.takeoverSkipCount).toBe(45);
    expect(c.binding.takeoverBaselineIds).toHaveLength(45);
    expect(c.binding.takeoverBaselineIds).toEqual(x.host.chat.map((m) => m.mid));
    expect(c.binding.examinedMessages).toBe(45);

    const r = await x.engine.reconcile('binding', { allowModel: true });
    expect(r).not.toBeNull();
    expect(r!.issue).toBeNull();
    expect(r!.applied).toHaveLength(0);
    expect(r!.stateHashes).toHaveLength(45);
    expect(r!.prefixHashes).toHaveLength(45);
    expect(x.model.calls).toHaveLength(0);
    expect(x.engine.status.phase).toBe('idle');
    expect(c.recoveryState.status).toBe('ok');
    expect(c.playerProfiles).toBeUndefined();

    // Next real user+GM turn runs ensureProfile + full extraction/review/commit normally
    const ok = await runNormalTurn(
      x,
      'I meet Mira by the drydock. [P45]',
      'Mira nods and hands you the lantern. [G46]',
      {
        scene_end: at(1, 9, 40),
        scene_entities: ['mira'],
        occurrences: [occ('o1', 'Mira hands over the lantern', 'Mira nods and hands you the lantern', { actors: ['mira'] })],
      },
    );
    expect(ok).toBe(true);
    expect(x.model.tasks('profile').length).toBeGreaterThanOrEqual(1);
    expect(x.engine.campaign()!.playerProfiles?.length).toBe(1);
    expect(x.model.tasks('extract_user')).toHaveLength(1);
    expect(String(x.model.tasks('extract_user')[0].input.message)).toContain('[P45]');
    expect(x.engine.current!.replay.issue).toBeNull();
    expect(x.engine.current!.replay.applied).toHaveLength(2);
    expect(x.engine.current!.replay.applied.map((a) => a.index)).toEqual([45, 46]);
    expect(x.engine.status.phase).toBe('idle');
  });

  it('recent (10 floors) on 45-floor existing chat: skips first 35 floors (0 calls), backfills ONLY last 10 floors with importAccept & progress', async () => {
    const x = makeEngine();
    seedExistingChat(x, 45);
    const statuses: string[] = [];
    const backfills: BackfillProgress[] = [];
    x.engine.onChange(() => {
      const s = x.engine.status;
      if (s.phase === 'reconciling' && s.backfill) {
        statuses.push(s.message);
        backfills.push(s.backfill);
      }
    });
    // Force a historical reviewer conflict on floor 40 (inside the recent 10-floor window) to verify importAccept = true
    x.model.on('evaluate', (i) => String(i.candidate).includes('[H40]'), {
      decision: 'conflict',
      violations: [{ code: 'state', quote: 'harbor bell', detail: 'historical preset quirk' }],
    });

    await x.engine.bind(demo, { startTick: START, mode: 'existing', takeoverScope: 'recent', takeoverRecentCount: 10 });
    const c = x.engine.campaign()!;
    expect(c.binding.takeoverScope).toBe('recent');
    expect(c.binding.takeoverSkipCount).toBe(35);
    expect(c.binding.takeoverBaselineIds).toHaveLength(35);
    expect(c.binding.takeoverBaselineIds).toEqual(x.host.chat.slice(0, 35).map((m) => m.mid));

    const r = await x.engine.reconcile('binding', { allowModel: true });
    expect(r!.issue).toBeNull();
    expect(r!.applied).toHaveLength(10);
    expect(r!.applied.map((a) => a.index)).toEqual([35, 36, 37, 38, 39, 40, 41, 42, 43, 44]);
    expect(c.recoveryState.status).toBe('ok');
    expect(x.engine.status.phase).toBe('idle');

    // Verify 0 calls touched floors 0..34 and every call was for floors 35..44
    const userCalls = x.model.tasks('extract_user');
    const evalCalls = x.model.tasks('evaluate');
    expect(userCalls).toHaveLength(5);
    expect(evalCalls).toHaveLength(5);
    for (const call of userCalls) {
      const m = String(call.input.message).match(/\[H(\d+)\]/);
      expect(m).not.toBeNull();
      expect(Number(m![1])).toBeGreaterThanOrEqual(35);
    }
    for (const call of evalCalls) {
      const m = String(call.input.candidate).match(/\[H(\d+)\]/);
      expect(m).not.toBeNull();
      expect(Number(m![1])).toBeGreaterThanOrEqual(35);
    }
    // Verify importAccept preserved waiver on floor 40
    const h40Applied = r!.applied.find((a) => a.index === 40)!;
    expect(h40Applied.interp.accepted?.waived.length).toBeGreaterThan(0);
    // Verify progress formatting reports unskipped position 1/10 .. 10/10 (default zh + structured backfill)
    expect(statuses.some((m) => m.startsWith('正在补读旧存档：第 1 / 10 条') && m.includes('#36 / 45'))).toBe(true);
    expect(statuses.some((m) => m.startsWith('正在补读旧存档：第 10 / 10 条') && m.includes('#45 / 45'))).toBe(true);
    expect(backfills.some((b) => b.current === 1 && b.total === 10 && b.floor === 36 && b.totalFloors === 45 && b.percent === 10 && b.checkpointEvery === 10)).toBe(true);
    expect(backfills.some((b) => b.current === 10 && b.total === 10 && b.floor === 45 && b.totalFloors === 45 && b.percent === 100 && b.checkpointEvery === 10)).toBe(true);
    expect(x.engine.status.backfill).toBeUndefined();

    // Verify English ('en') parity preserves 'Examining message 1/10 (#36/45, ...)' format
    const prevLang = getLang();
    try {
      setLang('en');
      const enX = makeEngine();
      seedExistingChat(enX, 45);
      const enStatuses: string[] = [];
      enX.engine.onChange(() => {
        const s = enX.engine.status;
        if (s.phase === 'reconciling' && s.message.startsWith('Examining message')) enStatuses.push(s.message);
      });
      await enX.engine.bind(demo, { startTick: START, mode: 'existing', takeoverScope: 'recent', takeoverRecentCount: 10 });
      await enX.engine.reconcile('binding', { allowModel: true });
      expect(enStatuses.some((m) => m.includes('1/10') && m.includes('#36/45'))).toBe(true);
      expect(enStatuses.some((m) => m.includes('10/10') && m.includes('#45/45'))).toBe(true);
    } finally {
      setLang(prevLang);
    }
  });

  it('recent (20 floors) on 45-floor existing chat: skips first 25 floors (0 calls), backfills ONLY last 20 floors', async () => {
    const x = makeEngine();
    seedExistingChat(x, 45);

    await x.engine.bind(demo, { startTick: START, mode: 'existing', takeoverScope: 'recent', takeoverRecentCount: 20 });
    const c = x.engine.campaign()!;
    expect(c.binding.takeoverScope).toBe('recent');
    expect(c.binding.takeoverSkipCount).toBe(25);
    expect(c.binding.takeoverBaselineIds).toHaveLength(25);
    expect(c.binding.takeoverBaselineIds).toEqual(x.host.chat.slice(0, 25).map((m) => m.mid));

    const r = await x.engine.reconcile('binding', { allowModel: true });
    expect(r!.issue).toBeNull();
    expect(r!.applied).toHaveLength(20);
    expect(r!.applied[0].index).toBe(25);
    expect(r!.applied[19].index).toBe(44);
    expect(x.model.tasks('extract_user')).toHaveLength(10);
    expect(x.model.tasks('evaluate')).toHaveLength(10);
    for (const call of [...x.model.tasks('extract_user'), ...x.model.tasks('evaluate')]) {
      const text = String(call.input.message ?? call.input.candidate ?? '');
      const m = text.match(/\[H(\d+)\]/);
      expect(m).not.toBeNull();
      expect(Number(m![1])).toBeGreaterThanOrEqual(25);
    }
  });

  it('recent counts non-system messages accurately and omits skip fields when recentCount >= non-system count', async () => {
    const x = makeEngine();
    x.host.chat = [
      { role: 'system', text: 'System prelude', mid: 'sys_0', vid: 'v0' },
      { role: 'gm', text: 'GM 1 [H01]', mid: 'm1', vid: 'v0' },
      { role: 'user', text: 'User 2 [H02]', mid: 'm2', vid: 'v0' },
      { role: 'system', text: 'System divider', mid: 'sys_3', vid: 'v0' },
      { role: 'gm', text: 'GM 4 [H04]', mid: 'm4', vid: 'v0' },
      { role: 'user', text: 'User 5 [H05]', mid: 'm5', vid: 'v0' },
    ];
    await x.engine.bind(demo, { startTick: START, mode: 'existing', takeoverScope: 'recent', takeoverRecentCount: 2 });
    const c = x.engine.campaign()!;
    // Last 2 non-system entries are m4 (index 4) and m5 (index 5), so cutIndex = 4
    expect(c.binding.takeoverSkipCount).toBe(2);
    expect(c.binding.takeoverBaselineIds).toEqual(['m1', 'm2']);
    const r = await x.engine.reconcile('binding', { allowModel: true });
    expect(r!.issue).toBeNull();
    expect(r!.applied.map((a) => a.interp.messageId)).toEqual(['m4', 'm5']);

    // When recentCount covers all non-system messages, omit skip fields (equivalent to full)
    const y = makeEngine();
    seedExistingChat(y, 8);
    await y.engine.bind(demo, { startTick: START, mode: 'existing', takeoverScope: 'recent', takeoverRecentCount: 20 });
    expect(y.engine.campaign()!.binding.takeoverBaselineIds).toBeUndefined();
    expect(y.engine.campaign()!.binding.takeoverSkipCount).toBeUndefined();
    const ry = await y.engine.reconcile('binding', { allowModel: true });
    expect(ry!.issue).toBeNull();
    expect(ry!.applied).toHaveLength(8);
  });

  it('full on 45-floor chat & short chats without takeoverScope preserve legacy full-backfill behavior', async () => {
    const x = makeEngine();
    seedExistingChat(x, 45);
    await x.engine.bind(demo, { startTick: START, mode: 'existing', takeoverScope: 'full' });
    const c = x.engine.campaign()!;
    expect(c.binding.takeoverBaselineIds).toBeUndefined();
    expect(c.binding.takeoverSkipCount).toBeUndefined();
    const r = await x.engine.reconcile('binding', { allowModel: true });
    expect(r!.issue).toBeNull();
    expect(r!.applied).toHaveLength(45);
    expect(x.model.tasks('extract_user')).toHaveLength(22);
    expect(x.model.tasks('evaluate')).toHaveLength(23);

    // Short chat without takeoverScope (100% backwards-compatible)
    const y = makeEngine();
    seedExistingChat(y, 5);
    await y.engine.bind(demo, { startTick: START, mode: 'existing' });
    const cy = y.engine.campaign()!;
    expect(cy.binding.takeoverScope).toBeUndefined();
    expect(cy.binding.takeoverSkipCount).toBeUndefined();
    expect(cy.binding.takeoverBaselineIds).toBeUndefined();
    const ry = await y.engine.reconcile('binding', { allowModel: true });
    expect(ry!.issue).toBeNull();
    expect(ry!.applied).toHaveLength(5);

    // mode: 'new' never populates skip fields even if takeoverScope is passed
    const z = makeEngine();
    await z.engine.bind(demo, { startTick: START, mode: 'new', takeoverScope: 'latest' });
    expect(z.engine.campaign()!.binding.takeoverBaselineIds).toBeUndefined();
    expect(z.engine.campaign()!.binding.takeoverSkipCount).toBeUndefined();
  });
});

describe('R2 takeover scope: edit, delete, swipe, continue, branch & v2 import edge cases', () => {
  async function setupLatestWithOneTurn() {
    const x = makeEngine();
    seedExistingChat(x, 45);
    await x.engine.bind(demo, { startTick: START, mode: 'existing', takeoverScope: 'latest' });
    await x.engine.reconcile('binding', { allowModel: true });
    expect(x.model.calls).toHaveLength(0);

    const ok = await runNormalTurn(
      x,
      'I inspect the pier. [P45]',
      'Mira waves from the quay. [G46]',
      {
        scene_end: at(1, 9, 40),
        scene_entities: ['mira'],
        occurrences: [occ('o1', 'Mira waves from the quay', 'Mira waves from the quay', { actors: ['mira'] })],
      },
    );
    expect(ok).toBe(true);
    expect(x.host.chat).toHaveLength(47); // 0..44 baseline + 45 user + 46 gm
    return x;
  }

  it('deleting post-takeover messages AND deleting across the takeover boundary (floors 42–46) replays cleanly and accepts fresh turns', async () => {
    const x = await setupLatestWithOneTurn();
    const callsBeforeDelete = x.model.calls.length;

    // Delete floors 42, 43, 44 (inside baseline) + 45, 46 (post-takeover)
    x.host.chat.splice(42, 5);
    expect(x.host.chat).toHaveLength(42);
    x.engine.sourceChanged('message_deleted');
    const r = await x.engine.reconcile('message_deleted');

    expect(r!.issue).toBeNull();
    expect(r!.applied).toHaveLength(0);
    expect(r!.stateHashes).toHaveLength(42);
    expect(x.model.calls).toHaveLength(callsBeforeDelete); // 0 surprise backfill calls
    expect(x.engine.campaign()!.recoveryState.status).toBe('ok');
    expect(x.engine.status.phase).toBe('idle');

    // Fresh turn after boundary deletion succeeds cleanly
    const ok = await runNormalTurn(
      x,
      'I walk toward the clocktower. [P42_NEW]',
      'The square is empty at dusk. [G43_NEW]',
      { scene_end: at(1, 9, 50) },
    );
    expect(ok).toBe(true);
    expect(x.engine.current!.replay.issue).toBeNull();
    expect(x.engine.current!.replay.applied.map((a) => a.index)).toEqual([42, 43]);
  });

  it('deleting an earlier floor inside the skipped baseline (floor 5) keeps remaining skipped floors skipped and post-takeover interpretations intact', async () => {
    const x = await setupLatestWithOneTurn();
    const callsBefore = x.model.calls.length;
    const postIdsBefore = x.engine.current!.replay.applied.map((a) => a.interp.messageId);

    // Delete floor 5 inside the 0..44 baseline
    x.host.remove(5);
    expect(x.host.chat).toHaveLength(46);
    x.engine.sourceChanged('message_deleted');
    const r = await x.engine.reconcile('message_deleted');

    expect(r!.issue).toBeNull();
    expect(x.model.calls).toHaveLength(callsBefore); // 0 LLM calls: skipped stayed skipped & post-takeover stayed cached
    expect(r!.applied).toHaveLength(2);
    expect(r!.applied.map((a) => a.interp.messageId)).toEqual(postIdsBefore);
    expect(r!.applied.map((a) => a.index)).toEqual([44, 45]);
    expect(r!.stateHashes).toHaveLength(46);
    expect(x.engine.campaign()!.recoveryState.status).toBe('ok');
  });

  it('swiping a pre-takeover message stays skipped (0 calls); swiping a post-takeover GM message triggers normal re-eval', async () => {
    const x = await setupLatestWithOneTurn();

    // 1. Swipe pre-takeover GM floor 44 (messageId 'hist_44' stays in takeoverBaselineIds)
    const callsBeforePreSwipe = x.model.calls.length;
    x.host.chat[44].swipes!.push({ text: 'Alternate pre-takeover harbor bell text [H44-SWIPE]', vid: 'v1' });
    x.host.selectSwipe(44, 1);
    x.engine.sourceChanged('message_swiped');
    const rPre = await x.engine.reconcile('message_swiped');
    expect(rPre!.issue).toBeNull();
    expect(x.model.calls).toHaveLength(callsBeforePreSwipe); // 0 LLM calls!
    expect(rPre!.applied).toHaveLength(2);

    // 2. Swipe post-takeover GM floor 46 to a fresh unseen variant -> triggers normal re-eval
    const evalsBeforePostSwipe = x.model.tasks('evaluate').length;
    const gm46 = x.host.chat[46];
    gm46.swipes = [{ text: gm46.text, vid: gm46.vid }, { text: 'Mira hurries past the quay. [G46-V2]', vid: 'var_post_v2' }];
    x.host.selectSwipe(46, 1);
    x.model.on('evaluate', (i) => String(i.candidate).includes('[G46-V2]'), {
      scene_end: at(1, 9, 45),
      scene_entities: ['mira'],
      occurrences: [occ('o2', 'Mira hurries past', 'Mira hurries past the quay', { actors: ['mira'] })],
    });
    x.engine.sourceChanged('message_swiped');
    await x.engine.reconcile('message_swiped');
    expect(x.engine.status.errorKind).toBe('pending_backfill');
    expect(x.model.tasks('evaluate').length).toBe(evalsBeforePostSwipe);
    const rPost = await x.engine.reconcile('manual_rebuild', { allowModel: true });
    expect(rPost!.issue).toBeNull();
    expect(x.model.tasks('evaluate').length).toBe(evalsBeforePostSwipe + 1);
    expect(rPost!.applied).toHaveLength(2);
    expect(rPost!.applied[1].interp.variantId).toBe('var_post_v2');
  });

  it('branching/copying preserves takeoverBaselineIds and replays cleanly with 0 backfill (including truncated branch)', async () => {
    const x = await setupLatestWithOneTurn();
    const parent = JSON.parse(JSON.stringify(x.engine.campaign()));
    const callsBeforeBranch = x.model.calls.length;

    // Simulate branch creation (new chatId + fresh integrity token)
    x.host.chatIdValue = 'chat-1 - Branch #1';
    x.host.integrityValue = 'int-branch-1';
    await x.engine.onChatLoaded();

    const c = x.engine.campaign()!;
    expect(c.branchId).not.toBe(parent.branchId);
    expect(c.parentBranch).toBe(parent.branchId);
    expect(c.binding.takeoverScope).toBe('latest');
    expect(c.binding.takeoverSkipCount).toBe(45);
    expect(c.binding.takeoverBaselineIds).toEqual(parent.binding.takeoverBaselineIds);
    expect(x.model.calls).toHaveLength(callsBeforeBranch); // 0 backfill!
    expect(x.engine.current!.replay.issue).toBeNull();
    expect(x.engine.current!.replay.applied).toHaveLength(2);

    // Also test a branch copied/truncated at an earlier floor inside baseline (checkpointRoot copy)
    c.checkpointRoot = parent.branchId;
    x.host.chat.splice(30); // truncated to 30 floors inside baseline
    x.host.chatIdValue = 'chat-1 - Branch #2 (truncated)';
    x.host.integrityValue = 'int-branch-2';
    await x.engine.onChatLoaded();

    const c2 = x.engine.campaign()!;
    expect(c2.binding.takeoverBaselineIds).toEqual(parent.binding.takeoverBaselineIds);
    expect(x.model.calls).toHaveLength(callsBeforeBranch); // still 0 backfill!
    expect(x.engine.current!.replay.issue).toBeNull();
    expect(x.engine.current!.replay.applied).toHaveLength(0);
    expect(x.engine.status.phase).toBe('idle');
  });

  it('continue operation works cleanly after latest takeover (prefix replay passes skipMessageIds)', async () => {
    const x = await setupLatestWithOneTurn();
    x.model.draft('She pauses to check the tide chart. [G46-CONT]');
    x.model.on('evaluate', (i) => String(i.candidate).includes('[G46-CONT]'), {
      scene_end: at(1, 9, 45),
      scene_entities: ['mira'],
    });
    const ok = await x.engine.runOperation('continue');
    expect(ok).toBe(true);
    expect(x.engine.current!.replay.issue).toBeNull();
    expect(x.engine.current!.replay.applied).toHaveLength(2);
    expect(x.host.chat[46].text).toContain('[G46-CONT]');
  });

  it('v2 import-v1 convert() respects takeoverBaselineIds without throwing REPLAY_CONFLICT', async () => {
    const x = makeEngine();
    x.host.chat = [
      { role: 'gm', text: 'Old baseline greeting [B0]', mid: 'b0', vid: 'v0' },
      { role: 'user', text: 'Old baseline user [B1]', mid: 'b1', vid: 'v0' },
    ];
    await x.engine.bind(demo, { startTick: START, mode: 'existing', takeoverScope: 'latest' });
    await x.engine.reconcile('binding', { allowModel: true });
    await runNormalTurn(x, 'New user turn [N2]', 'New GM turn [N3]', { scene_end: at(1, 9, 40) });

    const c = x.engine.campaign()!;
    const loaded = validatePackText(demo).loaded!;
    const oldRows = x.host.chat.map((m) => ({
      name: m.role === 'user' ? 'User' : 'GM',
      mes: m.text,
      is_user: m.role === 'user',
      extra: { canonEngine: { mid: m.mid, vid: m.vid } },
    }));
    const entries: SourceEntry[] = oldRows.map((row, index) => {
      const role = row.is_user ? 'user' : 'gm';
      return {
        index,
        role,
        name: row.name,
        text: row.mes,
        messageId: row.extra.canonEngine.mid,
        variantId: row.extra.canonEngine.vid,
        contentHash: sha256([role, row.name, row.mes, ''].join('\u0000')),
      };
    });

    // Align stored post-takeover interpretations' hashes to import-v1 selected() hashes
    const alignedStore: Record<string, Interpretation[]> = {};
    for (const e of entries.slice(2)) {
      const orig = Object.values(c.interpretations).flat().find((i) => i.messageId === e.messageId)!;
      const copy = structuredClone(orig);
      copy.contentHash = e.contentHash;
      copy.key = baseKey(e);
      for (const rec of copy.records) {
        for (const ref of rec.sourceRefs) {
          if (ref.messageId === e.messageId) ref.contentHash = e.contentHash;
        }
      }
      for (const dep of copy.dependsOn) {
        const target = entries.find((x) => x.messageId === dep.messageId);
        if (target) dep.contentHash = target.contentHash;
      }
      alignedStore[copy.key] = [copy];
    }

    const runAligned = replay({
      pack: loaded,
      branchId: c.branchId,
      bootstrap: c.bootstrapRecords,
      manual: c.manualRecords,
      entries,
      store: alignedStore,
      skipMessageIds: c.binding.takeoverBaselineIds,
    });
    expect(runAligned.issue).toBeNull();
    expect(runAligned.applied).toHaveLength(2);

    const alignedCampaign = {
      ...c,
      manifest: entries.map(({ role, messageId, variantId, contentHash }) => ({ role, messageId, variantId, contentHash })),
      interpretations: alignedStore,
      ledgerRecords: runAligned.ledger,
      transcriptFingerprint: runAligned.fingerprint,
    };
    const world = convert(alignedCampaign, oldRows, demo);
    expect(world.messages).toHaveLength(4);
    expect(world.imported?.fingerprint).toBe(runAligned.fingerprint);
  });
});
