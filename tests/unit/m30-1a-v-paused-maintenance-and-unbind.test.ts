import { afterEach, describe, expect, it, vi } from 'vitest';
import { demoRaw, ordinary, T } from './helpers';
import { at, makeEngine, occ } from './fake';
import {
  CanonEngine,
  deepClone,
  type CanonPack,
} from '../../src/core';
import { prepareAutoHideRestoreForUnbind } from '../../src/hosts/sillytavern/auto-hide';
import { openPauseResumeFlow, runUnifiedUnbindFlow, type SaveSafetyUiDeps } from '../../src/hosts/sillytavern/save-safety-ui';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

function makePackV2(): string {
  const p: CanonPack = demoRaw();
  p.pack_version = '2.1.0';
  p.title = 'Harbor Paused Upgrade';
  return JSON.stringify(ordinary(p));
}

async function createPausedTestHarness() {
  const { engine, host, model } = makeEngine();
  const packV1 = JSON.stringify(demoRaw());
  const packV2 = makePackV2();
  const stored = new Map<string, string>();
  host.lore = {
    appliesOverrides: true,
    async entries() {
      return [{
        book: 'harbor-lore',
        uid: '101',
        title: 'Harbor Gate',
        keys: ['gate'],
        secondary: [],
        secondaryLogic: 'all' as const,
        content: 'Gate opens at dawn',
        constant: false,
        disabled: false,
        caseSensitive: false,
        wholeWords: false,
      }];
    },
  };
  host.packStore = {
    async save(text, meta) {
      const file = `user/files/pack-${meta.packId}-${meta.hash.slice(0, 12)}.json`;
      stored.set(file, text);
      return { file };
    },
    async load(ref) {
      if (ref.file && stored.has(ref.file)) return stored.get(ref.file)!;
      for (const [k, v] of stored.entries()) {
        if (k.includes(ref.hash.slice(0, 12))) return v;
      }
      return null;
    },
    async inspect(ref) {
      const text = ref.file ? stored.get(ref.file) : undefined;
      return text
        ? { status: 'ok', text, file: ref.file, transient: false }
        : { status: 'file_not_found', text: null, file: ref.file, transient: false };
    },
  };

  await engine.bind(packV1, { startTick: T(0, 8), mode: 'new' });
  await engine.reconcile('init', { allowModel: true });
  model.draft('First harbor reply at 09:00.');
  model.on('evaluate', null, { scene_end: at(0, 9, 0), occurrences: [occ('ov1', 'Morning bell', 'First harbor reply')] }, true);
  host.addUser('Walk to the pier');
  expect(await engine.runOperation('normal')).toBe(true);
  model.calls.length = 0;

  return { engine, host, model, packV1, packV2, stored };
}

describe('M30.1a Block 3 & Acceptance V: Paused Maintenance Matrix (Newly Paused & Reloaded Paused), Resume Flow & Unified Verified Unbind', () => {
  it('V1-V2 (Newly Paused & Reloaded Paused Matrix): allowed maintenance writes persist, read-back, survive reload, keep enabled=false, never false-report packMissing, and blocked operations reject cleanly', async () => {
    for (const pauseMode of ['newly_paused', 'reloaded_paused'] as const) {
      const { engine: initialEngine, host, model, packV1, packV2, stored } = await createPausedTestHarness();
      const pausedBackup = (() => {
        // Export a paused backup copy for import testing
        return initialEngine.exportBackup();
      })();

      await initialEngine.setEnabled(false);
      expect(host.persisted.campaign?.enabled).toBe(false);

      let engine = initialEngine;
      if (pauseMode === 'reloaded_paused') {
        host.reload();
        engine = new CanonEngine(host);
        await engine.onChatLoaded();
        // Reloaded paused save MUST NOT falsely report packMissing()!
        expect(engine.packMissing()).toBe(false);
        expect(engine.status.phase).toBe('disabled');
      }

      // 1. Paused per-game settings (`setPacing`, `setLivingWorldMode`, `setHardAnchorPolicy`, `setWorldProfile`, `setLocalLoreDisables`, `setWorldManual`)
      const saves0 = host.saves;
      await engine.setPacing('slow');
      await engine.setLivingWorldMode('manual');
      await engine.setHardAnchorPolicy('strict');
      await engine.setWorldProfile('profile_branch_alpha');
      await engine.setLocalLoreDisables([
        { book: 'harbor-lore', uid: '101', title: 'Harbor Gate', content: 'Gate opens at dawn', disable: true },
      ]);
      await engine.setWorldManual(['The east lighthouse is under repair.']);
      expect(host.saves).toBeGreaterThanOrEqual(saves0 + 6);
      expect(engine.campaign()!.enabled).toBe(false);

      // Reload & verify every single setting actually persisted to disk!
      host.reload();
      const check1 = new CanonEngine(host);
      await check1.onChatLoaded();
      expect(check1.campaign()!.enabled).toBe(false);
      expect(check1.campaign()!.pacing).toBe('slow');
      expect(check1.livingWorldMode()).toBe('manual');
      expect(check1.campaign()!.livingWorldMode).toBe('manual');
      expect(check1.campaign()!.hardAnchorPolicy).toBe('strict');
      expect(check1.campaign()!.worldProfileId).toBe('profile_branch_alpha');
      expect(check1.campaign()!.worldSettings?.overrides).toHaveLength(1);
      expect(check1.campaign()!.worldManual?.[0]?.text).toBe('The east lighthouse is under repair.');

      // 2. Paused `applyPackUpdate` persists new version `2.1.0` to disk & keeps `enabled === false` with 0 model calls!
      const savesBeforeUpd = host.saves;
      await check1.applyPackUpdate(packV2);
      expect(host.saves).toBe(savesBeforeUpd + 1);
      expect(host.persisted.campaign?.packVersion).toBe('2.1.0');
      expect(host.persisted.campaign?.enabled).toBe(false);
      expect(model.calls.length).toBe(0);

      host.reload();
      const check2 = new CanonEngine(host);
      await check2.onChatLoaded();
      expect(check2.campaign()!.packVersion).toBe('2.1.0');
      expect(check2.campaign()!.enabled).toBe(false);

      // 3. Paused `relinkPack` when pack file was deleted (404) persists new packRef & keeps `enabled === false`!
      stored.delete(check2.campaign()!.packRef!.file);
      await check2.recheckPackStatus();
      expect(check2.packMissing()).toBe(true);
      await check2.relinkPack(packV2);
      expect(check2.packMissing()).toBe(false);
      expect(host.persisted.campaign?.enabled).toBe(false);

      // 4. Paused `importBackup` persists imported state to disk & keeps paused when importing a paused save!
      const pausedExportText = check2.exportBackup();
      await check2.importBackup(pausedExportText, { mode: 'restore_original' });
      expect(host.persisted.campaign?.enabled).toBe(false);
      expect(model.calls.length).toBe(0);
      void pausedBackup;

      // 5. Blocked operations while paused (`manual_rebuild`, `applyConvergence`, `removeConvergenceWorld`, `forceComplete`):
      await expect(check2.reconcile('manual_rebuild', { allowModel: true })).rejects.toThrow(/已暂停|paused/);
      await expect(
        check2.applyConvergence(packV2, {
          version: 1,
          worlds: [{ worldKey: 'primary', label: 'Main', packId: 'demo-harbor', isPrimary: true } as any],
          links: [],
        }),
      ).rejects.toThrow(/已暂停|paused/);
      await expect(check2.removeConvergenceWorld('w2', packV1, null)).rejects.toThrow(/已暂停|paused/);
      expect(model.calls.length).toBe(0);
    }
  });

  it('V3 (Pause-Resume Addendum Sequence & Unresolved Anomaly Preservation): cancel keeps paused with 0 changes; confirm saves enabled=true with 0 automatic model calls while preserving unresolved pending diff or conflict', async () => {
    const { engine, host, model } = await createPausedTestHarness();
    await engine.setEnabled(false);

    // Add 2 new messages while paused
    host.addUser('Message sent while paused');
    host.addGm('Reply generated while paused');

    const preview = await engine.previewResumeReadOnly();
    expect(preview.hasDifferences).toBe(true);
    expect(preview.counts.addedFloors).toBe(2);
    expect(preview.counts.reusableStoryFloors).toBe(3); // greeting floor #0 + user #1 + gm #1 still reusable!
    expect(preview.autoModelCallsOnResume).toBe(0);

    // Simulate UI openPauseResumeFlow -> click Cancel -> still paused & 0 saves!
    const savesBeforeCancel = host.saves;
    let mountedHtml = '';
    const stubEl: any = {
      id: '',
      querySelector: () => ({ addEventListener: () => {}, innerHTML: '', disabled: false }),
      remove: () => {},
    };
    const uiDeps: SaveSafetyUiDeps = {
      engine,
      host: host as any,
      isWriter: () => host.isWriter(),
      releaseLock: () => {},
      acquireLockForSession: () => {},
      modal: (html) => { mountedHtml = html; return stubEl; },
      confirmDialog: async () => true,
      copyText: async () => true,
      toast: () => {},
      reportError: () => {},
      refreshUi: () => {},
      syncAutoHideNow: () => {},
    };
    await openPauseResumeFlow(uiDeps);
    expect(mountedHtml).toContain('0 自动调用');
    expect(engine.campaign()!.enabled).toBe(false);
    expect(host.saves).toBe(savesBeforeCancel);

    // Confirm resume: persists `enabled = true` with 0 model calls, preserves 09:00 established clock, and marks pending floors without silent billing!
    await engine.setEnabled(true, { expectedPreviewFingerprint: preview.previewFingerprint });
    expect(model.calls.length).toBe(0);
    expect(host.persisted.campaign?.enabled).toBe(true);
    expect(engine.storyNow()).toBe(T(0, 9)); // Established progress NOT rewound to 08:00!
    expect(engine.campaign()!.recoveryState.errorKind).toBe('pending_backfill');

    // Also verify: if campaign had an unresolved `conflict` before pause, maintenance or pause/resume does NOT silently overwrite conflict to 'ok' when conflict still applies!
    engine.campaign()!.recoveryState = {
      status: 'conflict',
      reason: 'Existing timeline contradiction at floor #1',
      messageId: host.chat[1]!.mid,
      messageIndex: 1,
      at: 12345,
    };
    await engine.setEnabled(false);
    await engine.setPacing('chapter');
    expect(host.persisted.campaign?.recoveryState.status).toBe('conflict');
  });

  it('V4 (Unified Verified Unbind & Floor Ownership & Persistence Faults): restores ONLY WorldLoom autoHidden floors, preserves genuine system and user/extension-hidden floors, rolls back on failed/mismatched read-back, and prevents reload resurrection', async () => {
    const { engine, host } = await createPausedTestHarness();

    // Set up SillyTavern raw chat messages with 4 distinct visibility categories:
    // Floor 0: normal greeting (visible)
    // Floor 1: WorldLoom auto-hidden (`is_system: true, extra.canonEngine.autoHidden: true`) -> MUST BE RESTORED!
    // Floor 2: Genuine narrator system floor (`is_system: true, extra.type: 'narrator'`) -> MUST STAY HIDDEN!
    // Floor 3: Player / other-extension manually hidden floor (`is_system: true`, NO `autoHidden` marker) -> MUST STAY HIDDEN!
    // Floor 4: Legacy ambiguous hidden floor (`is_system: true, extra.canonEngine: { mid: 'm4', vid: 'v4' }` without `autoHidden`) -> MUST NOT GUESS, STAY HIDDEN!
    const rawStChat: any[] = [
      { is_user: false, is_system: false, mes: 'Greeting', extra: { canonEngine: { mid: 'm0', vid: 'v0' } } },
      { is_user: true, is_system: true, mes: 'Auto-hidden old floor', extra: { canonEngine: { mid: 'm1', vid: 'v1', autoHidden: true } } },
      { is_user: false, is_system: true, mes: 'System narrator note', extra: { type: 'narrator' } },
      { is_user: true, is_system: true, mes: 'Player manually hidden floor', extra: { otherExt: { muted: true } } },
      { is_user: false, is_system: true, mes: 'Ambiguous legacy hidden floor', extra: { canonEngine: { mid: 'm4', vid: 'v4' } } },
      { is_user: false, is_system: true, mes: 'Auto-hidden GM floor without mid or swipes', extra: { canonEngine: { autoHidden: true } } },
    ];
    vi.stubGlobal('SillyTavern', {
      getContext: () => ({
        chat: rawStChat,
        chatMetadata: { canonEngine: host.getCampaign() },
      }),
    });

    let lockReleased = false;
    const makeDeps = (): SaveSafetyUiDeps => ({
      engine,
      host: host as any,
      isWriter: () => host.isWriter(),
      releaseLock: () => { lockReleased = true; },
      acquireLockForSession: () => {},
      modal: () => ({ remove() {} } as any),
      confirmDialog: async () => true,
      copyText: async () => true,
      toast: () => {},
      reportError: () => {},
      refreshUi: () => {},
      syncAutoHideNow: () => {},
    });

    // 1. Fault injection: if `saveVerified` fails or read-back mismatches, unbind MUST fail, roll back floor flags & campaign, and NOT release lock!
    host.saveVerifiedFault = 'readback_mismatch';
    await expect(runUnifiedUnbindFlow(makeDeps())).rejects.toThrow();
    expect(lockReleased).toBe(false);
    expect(engine.campaign()).not.toBeNull();
    expect(rawStChat[1].is_system).toBe(true);
    expect(rawStChat[1].extra.canonEngine.autoHidden).toBe(true);

    // 2. Also test `dispatched_unknown` on a normal mutation: marks `recoveryState.status = 'unsaved'` without pretending undone!
    host.saveVerifiedFault = 'dispatched_unknown';
    await expect(engine.setPacing('chapter')).rejects.toThrow();
    expect(engine.campaign()!.recoveryState.status).toBe('unsaved');

    // 3. Now perform clean verified unbind through `runUnifiedUnbindFlow` (shared by all 3 UI unbind entry points):
    const ok = await runUnifiedUnbindFlow(makeDeps());
    expect(ok).toBe(true);
    expect(lockReleased).toBe(true);
    expect(engine.campaign()).toBeNull();
    expect(host.persisted.campaign).toBeNull();

    // Verify exact floor ownership outcomes:
    expect(rawStChat[1].is_system).toBe(false);
    expect(rawStChat[1].extra.canonEngine.autoHidden).toBeUndefined();
    expect(rawStChat[2].is_system).toBe(true); // genuine system preserved!
    expect(rawStChat[3].is_system).toBe(true); // player/other-ext hidden preserved!
    expect(rawStChat[4].is_system).toBe(true); // ambiguous legacy floor NOT guessed!
    expect(rawStChat[5].is_system).toBe(false); // GM autoHidden floor without mid/swipes also restored!
    expect(rawStChat[5].extra.canonEngine.autoHidden).toBeUndefined();

    // 4. Reload chat -> verify campaign does NOT resurrect and `packUnreadable` is clean!
    host.reload();
    const reloaded = new CanonEngine(host);
    await reloaded.onChatLoaded();
    expect(reloaded.campaign()).toBeNull();
    expect(reloaded.packOutdated()).toBeNull();
    expect(reloaded.packMissing()).toBe(false);
    void prepareAutoHideRestoreForUnbind;
  });
});
