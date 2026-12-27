import { afterEach, describe, expect, it, vi } from 'vitest';
import { collectCheckupItems } from '../../src/hosts/sillytavern/checkup-ui';
import type { CanonEngine } from '../../src/core';
import type { StHost } from '../../src/hosts/sillytavern/st';
import { blindPack, maintenance, packAdvice, pinMaintenance } from '../../src/hosts/sillytavern/maintenance';
import { exportLocalFileHonest } from '../../src/hosts/sillytavern/save-safety-ui';
import { demoRaw, T } from './helpers';
import { makeEngine } from './fake';

const marker = '未来秘密Loom3721';
const pack = JSON.stringify({ ...demoRaw(), title: marker });
const changed = JSON.stringify({ ...demoRaw(), title: marker, pack_version: '1.0.2' });

async function bound(external = false) {
  const f = makeEngine();
  if (external) f.host.packStore = {
    save: async () => ({ file: 'test.json' }), load: async () => pack,
    inspect: async () => ({status:'ok',text:pack,transient:false}),
  };
  await f.engine.bind(pack, {startTick:T(0,8),mode:'new'});
  await f.engine.reconcile('bootstrap', {allowModel:true});
  return f;
}
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('M30.2 maintenance and blind boundaries', () => {
  it('shows the checkup result without suggesting an anonymous identity change', () => {
    const input = {
      promptMode: 'guided' as const, hasStructuredTags: true, extraWrapperTags:[marker],
      playerBound:false, playerCandidate:{id:'candidate',name:marker}, hasStatusFields:false,
      bridgeConfigured:false, loreRows:[],
    };
    const blind = collectCheckupItems({...input, blind:true});
    expect(JSON.stringify(blind)).not.toContain(marker);
    expect(blind.find(i=>i.id==='player_identity')).toMatchObject({autoFixable:false,defaultSelected:false});
    expect(JSON.stringify(collectCheckupItems(input))).toContain(marker);
  });
  it('hides free text in the inspector response, not just the DOM, without editing the backup', async () => {
    const {engine} = await bound();
    expect(JSON.stringify(engine.inspector(false))).not.toContain(marker);
    expect(engine.inspector(true)?.title).toContain(marker);
    expect(engine.exportBackupBundle().json).toContain(marker);
    expect(blindPack(marker)).not.toContain(marker);
    expect(blindPack('f'.repeat(64))).toContain('ffffffffffff');
  });
  it('restore, rescue, rollback and fork never grant a spoiler permission', async () => {
    const {engine, host} = await bound();
    await engine.setSpoilers(true);
    const full = engine.exportBackupBundle().json;
    const rescue = engine.exportBackupBundle({forceRescue:true}).json;
    expect(JSON.parse(full).campaign.uiPreferences.spoilers).toBe(true);
    await engine.setSpoilers(false);
    await engine.importBackup(full,{mode:'restore_original'});
    expect(host.persisted.campaign?.uiPreferences.spoilers).toBe(false);
    await engine.applyRescueRecovery({rescueText:rescue,mode:'same_pack',packText:pack});
    expect(host.persisted.campaign?.uiPreferences.spoilers).toBe(false);
    await engine.setSpoilers(true);
    await engine.applyPackUpdate(changed);
    await engine.setSpoilers(false);
    await engine.rollbackCampaignUpgrade({allowDiscardNewProgress:true});
    expect(host.persisted.campaign?.uiPreferences.spoilers).toBe(false);
    const fresh = makeEngine();
    await fresh.engine.importBackup(full,{mode:'fork_independent'});
    expect(fresh.host.persisted.campaign?.uiPreferences.spoilers).toBe(false);
  });
  it('also preserves explicit full visibility when both source and destination consent', async () => {
    const {engine} = await bound();
    await engine.setSpoilers(true);
    await engine.importBackup(engine.exportBackupBundle().json,{mode:'restore_original'});
    expect(engine.campaign()?.uiPreferences.spoilers).toBe(true);
  });
  it('invalidates a review on same-length edits, changing revisions and switching away and back', async () => {
    const {engine, host} = await bound();
    const valid = pinMaintenance(engine,host as unknown as StHost);
    expect(valid()).toBe(true);
    const old = host.chat[0].text;
    host.chat[0].text = 'X' + old.slice(1);
    expect(valid()).toBe(false);
    host.chat[0].text = old;
    expect(valid()).toBe(true);
    engine.campaign()!.revision++;
    expect(valid()).toBe(false);
    const next = pinMaintenance(engine,host as unknown as StHost);
    vi.spyOn(engine,'getNavigationEpoch').mockReturnValue(engine.getNavigationEpoch()+2);
    expect(next()).toBe(false);
  });
  it('checks the real file even with a warm cache, including after the resume preview', async () => {
    const {engine,host} = await bound(true);
    await engine.setEnabled(false);
    const before = host.saves;
    const preview = await engine.previewResumeReadOnly();
    expect(preview.packReady).toBe(true);
    host.packStore!.inspect = async () => ({status:'ok',text:changed,transient:false});
    await expect(engine.setEnabled(true, {expectedPreviewFingerprint:preview.previewFingerprint}))
      .rejects.toMatchObject({kind:'stale_response'});
    expect(await engine.previewResumeReadOnly()).toMatchObject({packReady:false,packStatus:'hash_mismatch'});
    expect(host.saves).toBe(before);
    expect(engine.campaign()!.enabled).toBe(false);
  });
  it('a successful transport is insufficient for a different or damaged file', async () => {
    const {engine,host} = await bound(true);
    const before = host.saves;
    for (const [text,status] of [[changed,'hash_mismatch'],['','file_corrupted'],['<html>login</html>','auth_expired'],[pack,'ok']] as const) {
      host.packStore!.inspect = async () => ({status:'ok',text,transient:false});
      expect((await engine.recheckPackStatus()).status).toBe(status);
      expect(engine.packLoadStatus()).toBe(status);
      if (status !== 'ok') {
        expect(host.saves).toBe(before);
        expect(maintenance(engine,true).reason('rebuild')).toBeTruthy();
      }
    }
    expect(engine.inspector(false)).toBeTruthy();
  });
  it('drops a late negative lookup after a successful recheck and after a same-chat mutation', async () => {
    const {engine,host} = await bound(true);
    let done!: () => void;
    const gate = new Promise<void>(r=>{done=r;});
    host.packStore!.inspect = async () => { await gate; return {status:'file_not_found',text:null,transient:false}; };
    const slow = engine.recheckPackStatus();
    host.packStore!.inspect = async () => ({status:'ok',text:pack,transient:false});
    expect((await engine.recheckPackStatus()).status).toBe('ok');
    done();
    await expect(slow).rejects.toMatchObject({kind:'stale_response'});
    expect(engine.packLoadStatus()).toBe('ok');
    const p = engine.recheckPackStatus();
    engine.campaign()!.revision++;
    await expect(p).rejects.toMatchObject({kind:'stale_response'});
    expect(engine.inspector(false)).toBeTruthy();
  });
  it('does not use a late file picker to authorize writes', async () => {
    const createWritable = vi.fn();
    vi.stubGlobal('window',{showSaveFilePicker:async()=>({createWritable})});
    const r = await exportLocalFileHonest('old.json','x',{requireReadback:true,stillCurrent:()=>false});
    expect(r.status).toBe('cancelled');
    expect(createWritable).not.toHaveBeenCalled();
  });
  it('keeps raw failures out of the blind screen and rejects a truncated readback', async () => {
    const writable = {write:async()=>{},close:async()=>{}};
    vi.stubGlobal('window',{showSaveFilePicker:async()=>({createWritable:async()=>writable,getFile:async()=>({text:async()=>'cut'})})});
    expect((await exportLocalFileHonest('b.json','whole',{requireReadback:true})).status).toBe('failed');
    vi.stubGlobal('window',{showSaveFilePicker:async()=>{throw Error(marker);}});
    expect((await exportLocalFileHonest('b.json','x',{requireReadback:true})).messageZh).not.toContain(marker);
  });
  it.each(['auth_expired','network_offline','request_timeout','server_unavailable','unknown_load_error'])('protects during %s without suggesting a replacement', status => {
    const engine = {campaign:()=>({enabled:true}),packTransientError:()=>({status})} as unknown as CanonEngine;
    const m = maintenance(engine,true);
    for (const op of ['update','lib-update','rollback-upgrade','rescue-wizard','rebuild','unbind','import'])
      expect(m.reason(op)).toBe(packAdvice(status));
    expect(m.reason('toggle')).toBe('');
    expect(m.reason('export')).toBe('');
  });
  it('does not let a stale click bypass read-only, pending verification, busy, paused or conflict state',async()=>{
    const {engine}=await bound();
    const c=engine.campaign()!;
    c.enabled=false;
    expect(maintenance(engine,true).reason('rebuild')).toContain('恢复');
    expect(maintenance(engine,true).reason('toggle')).toBe('');
    for(const m of [maintenance(engine,false),maintenance(engine,true,true)]) {
      for(const op of ['rebuild','unbind','import','update','toggle','lib-update','rescue-wizard','rollback-upgrade'])
        expect(m.reason(op)).toBeTruthy();
      expect(m.reason('export')).toBe('');
      expect(m.reason('emergency-export')).toBe('');
    }
    vi.spyOn(engine,'hasPendingUnbindVerification').mockReturnValue(true);
    expect(maintenance(engine,false).reason('verify-unbind')).toBe('');
    expect(maintenance(engine,true).reason('toggle')).toBeTruthy();
    vi.spyOn(engine,'isBusy').mockReturnValue(true);
    expect(maintenance(engine,true).reason('verify-unbind')).toBeTruthy();
  });
});
