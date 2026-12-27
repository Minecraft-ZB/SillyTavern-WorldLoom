import {baselineForProfile} from '../../src/core';
import {applyPortableSettingsFromBackup,mintIndependentForkCampaign} from '../../src/core/runtime/backup-safety';
import {classifyFileList,localAccount,localCampaignScopeKey} from '../../src/hosts/sillytavern/campaign-scope';
import {stamp,workshopHistoryScope} from '../../src/hosts/sillytavern/workshop-session';
import {normalizeVectorSettings} from '../../src/hosts/sillytavern/vector-config';
import {clearVectorCache,querySemanticCandidates,scopedEndpoint} from '../../src/hosts/sillytavern/vector-recall';
import {VectorStore} from '../../src/hosts/sillytavern/vector-store';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT} from './helpers';
import {makeEngine,tick} from './fake';
import {buildWorldbookBaseline, DEFAULT_SETTINGS} from '../../src/core';
import {library,localOptions} from '../../src/hosts/sillytavern/workshop-data';
import {applyLocal} from '../../src/hosts/sillytavern/workshop-session';
import type {StHost} from '../../src/hosts/sillytavern/st';

async function ready() {
  const {engine,host}=makeEngine();
  await engine.bind(readFileSync(join(ROOT,'examples/demo/demo.canon.json'),'utf8'),{startTick:tick(1,9,30),mode:'new'});
  await engine.reconcile('test',{allowModel:false});
  const c=engine.campaign()!;
  return {engine,host,c,st:host as unknown as StHost};
}
const baseline=(profileId:string)=>buildWorldbookBaseline({profileId,includeDisabled:false,extractInitVar:false,books:['shared'],entries:[
  {book:'shared',uid:1,enabled:true,title:'one',keys:['x'],content:profileId},
]});
afterEach(()=>vi.unstubAllGlobals());

describe('per-game settings',()=>{
  it('clears both layers even when the primary field is absent, without clearing unrelated settings',async()=>{
    const {engine,c}=await ready();
    c.workshopSettings={narrativePacing:'slow', livingWorldMode:'off',hardAnchorPolicy:'sandbox',maxRepairs:7};
    await engine.clearPacingOverride();
    await engine.clearLivingWorldModeOverride();
    await engine.clearHardAnchorPolicyOverride();
    expect(c.workshopSettings).toEqual({maxRepairs:7});
  });
  it('shows the same actual values in the workshop, validates enums and invalidates all three policy dependants',async()=>{
    const {engine,c,host}=await ready();
    c.pacing='chapter';c.livingWorldMode='manual';c.hardAnchorPolicy='strict';
    c.workshopSettings={narrativePacing:'slow',hardAnchorPolicy:'sandbox',maxRepairs:3};
    c.activePlanId='p';
    c.planRevisions=[{planId:'p',status:'active',steps:[]} as any];
    c.integrationCache={} as any;c.livingWorldCache={};
    const d=library(engine,host.readTranscript());
    const sheet=d.sheets.get('settings')!;
    expect(sheet.values).toMatchObject({narrativePacing:'chapter',livingWorldMode:'manual',hardAnchorPolicy:'strict'});
    expect(()=>sheet.edit.get('hardAnchorPolicy')!('garbage')).toThrow();
    expect(()=>sheet.edit.get('mindSource')!('garbage')).toThrow();
    sheet.edit.get('hardAnchorPolicy')!('causal');
    expect(d.data.hardAnchorPolicy).toBe('causal');
    expect(d.data.workshopSettings?.hardAnchorPolicy).toBeUndefined();
    expect(d.data.integrationCache).toBeUndefined();
    expect(d.data.livingWorldCache).toBeUndefined();
    expect(d.data.planRevisions[0].status).not.toBe('active');
    expect(c.hardAnchorPolicy).toBe('strict');
  });
  it('does not wake dormant overrides without a database or leave options behind after a switch',async()=>{
    const {engine,c,st}=await ready();
    c.workshopSettings={hardAnchorPolicy:'bogus' as any,maxRepairs:5,mindSource:'bad' as any};
    expect(localOptions(c)).toEqual({maxRepairs:5});
    engine.settings.maxRepairs=7;
    applyLocal(engine,st,{narrativePacing:'episodic'});
    expect(engine.settings.maxRepairs).toBe(DEFAULT_SETTINGS.maxRepairs);
  });
});
describe('world profile and chat identity',()=>{
  it('rejects a baseline for a different profile before any write',async()=>{
    const {engine,c,host}=await ready();
    await engine.setWorldProfile('terra');
    await engine.setWorldBaseline(baseline('terra'));
    const before=host.saves;
    await expect(engine.setWorldBaseline(baseline('sea'))).rejects.toThrow(/世界|档案/);
    expect(host.saves).toBe(before);
    expect(c.worldBaseline?.profileId).toBe('terra');
  });
  it('does not reuse the original branch on a manual copy with identical integrity',async()=>{
    const {engine,c,host}=await ready();
    const parent=c.branchId;
    Object.assign(host,{classifyCampaignMove:async()=> 'copy'});
    host.chatIdValue='file-copy';
    await engine.onChatLoaded();
    expect(c.branchId).not.toBe(parent);
    expect(c.parentBranch).toBe(parent);
  });
  it('does not write or guess a rename when file ownership is uncertain',async()=>{
    const {engine,c,host}=await ready();
    const before=host.saves, prev=c.chatId;
    Object.assign(host,{classifyCampaignMove:async()=> 'unknown'});
    host.chatIdValue='other';
    await engine.onChatLoaded();
    expect(host.saves).toBe(before);
    expect(c.chatId).toBe(prev);
    expect(engine.status.phase).toBe('conflict');
  });
});

describe('session ownership and copies',()=>{
  it('requires a known account, role, session and branch. A filename and pack change do not identify a new owner',async()=>{
    const {c}=await ready();
    const a=localAccount({currentUser:{handle:'a'}}), b=localAccount({currentUser:{handle:'b'}});
    const owner=localCampaignScopeKey(a,'one.png',c);
    expect(owner).toMatch(/^[0-9a-f]{64}$/);
    const moved={...c,chatId:'moved',packHash:'new'};
    expect(localCampaignScopeKey(a,'one.png',moved)).toBe(owner);
    expect(localCampaignScopeKey(b,'one.png',c)).not.toBe(owner);
    expect(localCampaignScopeKey(a,'two.png',c)).not.toBe(owner);
    expect(localCampaignScopeKey(a,'one.png',{...c,branchId:'child'})).not.toBe(owner);
    expect(localCampaignScopeKey(a,'one.png',{...c,sessionId:'other'})).not.toBe(owner);
    expect(localCampaignScopeKey(localAccount({accountsEnabled:true}),'one.png',c)).toBe('');
    expect(localCampaignScopeKey(a,'',c)).toBe('');
    expect(localCampaignScopeKey(a,'one.png',{...c,sessionId:''})).toBe('');
  });
  it('treats an incomplete or failed listing as unknown; handles the two supported listing formats',()=>{
    const old={file_name:'old.jsonl'}, child={file_name:'child.jsonl'};
    expect(classifyFileList([old,child],'old','child')).toBe('copy');
    expect(classifyFileList({0:child},'old','child')).toBe('rename');
    for(const list of [undefined,[],[old],[child,{}],{error:'unavailable'}])
      expect(classifyFileList(list,'old','child')).toBe('unknown');
  });
  it('keeps a renamed file even if Luker rotated integrity and preserves corrections',async()=>{
    const {engine,c,host}=await ready();
    const branch=c.branchId;
    const corrections=structuredClone(c.manualRecords);
    Object.assign(host,{classifyCampaignMove:async()=> 'rename'});
    host.chatIdValue='renamed';
    host.integrityValue='rotated';
    await engine.onChatLoaded();
    expect(c.branchId).toBe(branch);
    expect(c.chatId).toBe('renamed');
    expect(c.manualRecords).toEqual(corrections);
  });
  it('does not apply a delayed file listing to a later chat',async()=>{
    const {engine,c,host}=await ready();
    const branch=c.branchId,original=c.chatId, before=host.saves;
    let release!:(kind:'copy')=>void;
    Object.assign(host,{classifyCampaignMove:vi.fn(()=>new Promise<'copy'>(resolve=>{release=resolve;}))});
    host.chatIdValue='cloned';
    const pending=engine.onChatLoaded();
    await vi.waitFor(()=>expect(release).toBeTypeOf('function'));
    host.chatIdValue='other';
    release('copy');
    await pending;
    expect(c.branchId).toBe(branch);
    expect(c.chatId).toBe(original);
    expect(host.saves).toBe(before);
  });
  it('keeps old assistant records separate from blind mode and fences a late answer even after an on/off cycle',async()=>{
    const {engine,c,host}=await ready();
    const owner=localCampaignScopeKey('acct','a.png',c);
    const key=workshopHistoryScope(owner,c), oldStamp=stamp(c,host.readTranscript()), epoch=engine.getBindingEpoch();
    await engine.setSpoilers(true);
    expect(host.persisted.campaign?.uiPreferences.spoilers).toBe(true);
    expect(workshopHistoryScope(owner,c)).not.toBe(key);
    expect(stamp(c,host.readTranscript())).not.toEqual(oldStamp);
    await engine.setSpoilers(false);
    expect(workshopHistoryScope(owner,c)).toBe(key);
    expect(engine.getBindingEpoch()).toBeGreaterThan(epoch);
    expect(workshopHistoryScope('',c)).toBe('');
    expect(stamp({...c,chatId:'rename',integrity:'changed'},host.readTranscript())).toBe(oldStamp);
    expect(stamp({...c,branchId:'sibling'},host.readTranscript())).not.toBe(oldStamp);
  });
  it('creates a fresh identity for a forked backup, preserving local story and dropping cached inferences',async()=>{
    const {c,host}=await ready();
    c.integrationCache={} as any; c.livingWorldCache={}; c.pacing='chapter';
    const fork=mintIndependentForkCampaign(c,'fork','int-fork',host.readTranscript(),42);
    expect(fork.sessionId).not.toBe(c.sessionId);
    expect(fork.branchId).not.toBe(c.branchId);
    expect(fork.pacing).toBe(c.pacing);
    expect(fork.integrationCache).toBeUndefined();
    expect(fork.livingWorldCache).toBeUndefined();
    expect(c.integrationCache).toEqual({});
  });
  it('settings-only import retains the target world, its overrides, manual records and privacy mode',async()=>{
    const {c}=await ready();
    c.worldProfileId='terra'; c.worldBaseline=baseline('terra');
    c.workshopSettings={narrativePacing:'slow',maxRepairs:4};
    c.integrationCache={} as any; c.livingWorldCache={};
    const donor=structuredClone(c);
    donor.worldProfileId='sea'; donor.worldBaseline=baseline('sea');
    donor.worldManual={foreign:true} as any;
    donor.pacing='chapter'; donor.hardAnchorPolicy='sandbox'; donor.livingWorldMode='invalid' as any;
    donor.nsfwMode=!c.nsfwMode;
    donor.worldSettings={overrides:[{kind:'lore',action:'disable',target:'foreign'}]} as any;
    const migrated=applyPortableSettingsFromBackup(c,donor,123);
    expect(migrated).toMatchObject({worldProfileId:'terra',pacing:'chapter',hardAnchorPolicy:'sandbox',workshopSettings:{maxRepairs:4}});
    for(const k of ['worldBaseline','worldManual','livingWorldMode','worldSettings','manualRecords','nsfwMode','sessionId','branchId'] as const)
      expect(migrated[k]).toEqual(c[k]);
    expect(migrated.workshopSettings?.narrativePacing).toBeUndefined();
    expect(migrated.integrationCache).toBeUndefined();
    expect(migrated.livingWorldCache).toBeUndefined();
    expect(c.workshopSettings.narrativePacing).toBe('slow');
  });
});

describe('profile protection and policy caches',()=>{
  it('requires a declared, exact profile, even for default; invalid records remain untouched',()=>{
    const original=baseline('default');
    expect(baselineForProfile(original,undefined)).toEqual(original);
    expect(baselineForProfile(original,'terra')).toBeUndefined();
    const orphan={...original,profileId:undefined};
    expect(baselineForProfile(orphan,undefined)).toBeUndefined();
    expect(baselineForProfile({...original,profileId:' default '},undefined)).toBeUndefined();
    expect(orphan.profileId).toBeUndefined();
  });
  it('switching a profile never borrows a baseline and restores it on the way back',async()=>{
    const {engine,host,c}=await ready();
    const a=baseline('terra'), b=baseline('sea');
    await engine.setWorldProfile('terra'); await engine.setWorldBaseline(a);
    c.integrationCache={} as any; c.livingWorldCache={};
    await engine.setWorldProfile('sea');
    expect(c.worldBaseline).toBeUndefined();
    expect(c.integrationCache).toBeUndefined();
    expect(c.livingWorldCache).toBeUndefined();
    await engine.setWorldBaseline(b); await engine.setWorldProfile('terra');
    expect(host.persisted.campaign?.worldBaseline).toEqual(a);
    expect(c.inactiveWorldBaselines?.sea).toEqual(b);
    await engine.setWorldBaseline(undefined);
    await engine.setWorldProfile('sea'); await engine.setWorldProfile('terra');
    expect(c.worldBaseline).toBeUndefined();
  });
  it('keeps the original profile and its snapshot if the new write fails',async()=>{
    const {engine,host,c}=await ready();
    await engine.setWorldProfile('terra'); await engine.setWorldBaseline(baseline('terra'));
    vi.spyOn(host,'save').mockRejectedValueOnce(Error('not sent'));
    await expect(engine.setWorldProfile('sea')).rejects.toThrow();
    expect(c.worldProfileId).toBe('terra');
    expect(c.worldBaseline?.profileId).toBe('terra');
    expect(c.inactiveWorldBaselines?.terra).toBeUndefined();
  });
  it('direct, legacy and inherited values resolve in order and follow-global sticks after reopening',async()=>{
    const {engine,c}=await ready();
    engine.settings.narrativePacing='episodic'; c.workshopSettings={narrativePacing:'slow'};
    expect(engine.pacing()).toBe('episodic');
    engine.legacyWorkshopActive=true;
    expect(engine.pacing()).toBe('slow');
    c.pacing='chapter';
    expect(engine.pacing()).toBe('chapter');
    await engine.clearPacingOverride();
    expect(engine.pacing()).toBe('episodic');
    engine.settings.narrativePacing='slow';
    await engine.onChatLoaded();
    expect(engine.pacing()).toBe('slow');
    expect(engine.hasPacingOverride()).toBe(false);
  });
});

describe('vector ownership',()=>{
  const settings=normalizeVectorSettings({enabled:true,transport:'direct',baseUrl:'https://example.invalid/v1/embeddings',model:'sample'});
  it('deleting A retains identical content for B, a second connection and unclaimed legacy data',async()=>{
    const {host}=await ready();
    const store=new VectorStore({idbFactory:null});
    const h=Object.assign(host,{localMemoryScope:()=> 'owner-a',isWriter:()=>true});
    const keys=[];
    for(const [url,owner] of [[settings.baseUrl,'owner-a'],[settings.baseUrl,'owner-b'],['https://second.invalid','owner-a'],[settings.baseUrl,undefined]] as const){
      const r=await store.putRawVector({endpointKey:scopedEndpoint(url,owner),model:settings.model,textHash:'d'.repeat(64),raw:[1,2]});
      keys.push(r!.key);
    }
    expect(new Set(keys).size).toBe(4);
    await clearVectorCache(store,{settings,host:h,hostBridge:{available:false} as any});
    expect(await store.getByExactKey(keys[0])).toBeUndefined();
    for(const key of keys.slice(1))expect(await store.getByExactKey(key)).toBeDefined();
    expect(await store.count()).toBe(3);
  });
  it('partitions host collections by owner and embedding connection, surviving a rename',async()=>{
    const {host}=await ready();
    const cfg=normalizeVectorSettings({...settings,transport:'host_profile',hostEmbedProfileId:'p'});
    let owner='A', url='https://one.invalid';
    const h=Object.assign(host,{localMemoryScope:()=> owner,isWriter:()=>true});
    const purge=vi.fn(async(_p:{collectionId:string})=>{});
    const bridge={available:true,getEmbeddingProfileById:()=>({id:'p',source:'custom',model:'test','api-url':url}),purgeCollection:purge};
    const run=async()=>{await clearVectorCache(new VectorStore({idbFactory:null}),{host:h,settings:cfg,hostBridge:bridge as any});return purge.mock.calls.at(-1)![0].collectionId;};
    const a=await run();
    host.chatIdValue='renamed';
    expect(await run()).toBe(a);
    owner='B'; expect(await run()).not.toBe(a);
    owner='A';url='https://two.invalid';expect(await run()).not.toBe(a);
  });
  it('does not purge or query when ownership is missing or changes while resolving the connection',async()=>{
    const {engine,host}=await ready();
    let owner='';
    const h=Object.assign(host,{localMemoryScope:()=>owner,isWriter:()=>true});
    const purge=vi.fn();
    const bridge={available:true,getEmbeddingProfileById:()=>({id:'p',source:'custom',model:'test'}),purgeCollection:purge};
    const cfg=normalizeVectorSettings({...settings,transport:'host_profile',hostEmbedProfileId:'p'});
    const run=()=>clearVectorCache(new VectorStore({idbFactory:null}),{host:h,settings:cfg,hostBridge:bridge as any});
    await expect(run()).rejects.toThrow();
    const query=await querySemanticCandidates({engine,host:h,index:engine.current!.index,settings:cfg,query:'sample',hostBridge:bridge as any});
    expect(query.state).toBe('skipped');
    owner='A';
    const pending=run();owner='B';
    await expect(pending).rejects.toThrow();
    expect(purge).not.toHaveBeenCalled();
  });
});

describe('legacy protection',()=>{
  it('keeps an unidentified old snapshot when the player explicitly captures a fresh one',async()=>{
    const {engine,c,host}=await ready();
    const orphan={...baseline('default'),profileId:undefined};
    c.worldBaseline=orphan as any;
    const fresh=baseline('default');
    await engine.setWorldBaseline(fresh);
    expect(c.worldBaseline).toEqual(fresh);
    expect(host.persisted.campaign?.unclaimedWorldBaselines).toEqual([orphan]);
    await engine.setWorldBaseline(undefined);
    expect(c.unclaimedWorldBaselines).toEqual([orphan]);
    expect(c.worldBaseline).toBeUndefined();
  });
  it('keeps the other profile snapshot on explicit capture and only returns it to its own world',async()=>{
    const {engine,c}=await ready();
    await engine.setWorldProfile('sea');
    const other=baseline('terra');
    c.worldBaseline=other;
    await engine.setWorldBaseline(baseline('sea'));
    expect(c.worldBaseline?.profileId).toBe('sea');
    await engine.setWorldProfile('terra');
    expect(c.worldBaseline).toEqual(other);
  });
  it('rejects stale workshop undo and clears both visibility and account fences on a delayed switch',async()=>{
    const {c,st,engine}=await ready();
    const context={accountsEnabled:true,currentUser:{handle:'one'},characters:[{avatar:'same.png'}],characterId:0};
    vi.stubGlobal('SillyTavern',{getContext:()=>context});
    const {Session}=await import('../../src/hosts/sillytavern/workshop-session');
    const store={load:async()=>[],put:async()=>{}};
    const session=new Session(engine,st,[],store);
    expect(session.same()).toBe(true);
    const row={scope:session.scope,after:session.id,before:{...c,branchId:'foreign'},texts:[],edits:[],at:12};
    await expect(session.preview([],new AbortController().signal,false,()=>{},row)).rejects.toThrow(/撤销副本与本局不匹配/);
    context.currentUser.handle='two';
    expect(session.same()).toBe(false);
    context.currentUser.handle='one';
    await engine.setSpoilers(true);await engine.setSpoilers(false);
    expect(session.same()).toBe(false);
    expect(()=>session.verify()).toThrow();
  });
});

describe('worldbook edit isolation',()=>{
  it('switches local mutes by profile even for an identical book and uid and restores the original choice',async()=>{
    const {engine,c}=await ready();
    await engine.setWorldProfile('terra');
    const mute={book:'shared',uid:'1',title:'same',content:'one',disable:true};
    await engine.setLocalLoreDisables([mute]);
    const first=engine.loreScan()?.overrides.get('shared|1');
    expect(first?.action).toBe('disable');
    await engine.setWorldProfile('sea');
    expect(engine.loreScan()?.overrides.size??0).toBe(0);
    await engine.setLocalLoreDisables([{...mute,content:'other'}]);
    const other=engine.loreScan()?.overrides.get('shared|1');
    expect(other?.originalHash).not.toBe(first?.originalHash);
    await engine.setWorldProfile('terra');
    expect(engine.loreScan()?.overrides.get('shared|1')).toEqual(first);
    expect(c.inactiveLoreOverrides?.sea).toEqual([other]);
  });
  it('stops before touching a book if the campaign changes during the backup',async()=>{
    const {applySourceBookToggles}=await import('../../src/hosts/sillytavern/lore-manager');
    const book={entries:{0:{uid:1,disable:false}}};
    let current=true;
    const save=vi.fn();
    await expect(applySourceBookToggles('shared',new Map([['1',true]]),{
      load:async()=>book,save,beforeSave:async()=>{current=false;},
      assertCurrent:()=>{if(!current)throw Error('changed');},
    })).rejects.toThrow('changed');
    expect(save).not.toHaveBeenCalled();
    expect(book.entries[0].disable).toBe(false);
  });
  it('keeps an unclassified clone read-only on subsequent setting changes',async()=>{
    const {engine,c,host}=await ready();
    Object.assign(host,{classifyCampaignMove:async()=> 'unknown'});
    host.chatIdValue='unknown';
    const before=host.saves;
    await engine.onChatLoaded();
    await expect(engine.setPacing('chapter')).rejects.toThrow(/归属/);
    expect(host.saves).toBe(before);
    expect(c.pacing).toBeUndefined();
  });
});
