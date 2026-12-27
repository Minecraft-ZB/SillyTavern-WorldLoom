import { describe, expect, it } from 'vitest';
import { makeEngine, tick } from './fake';
import { demoRaw } from './helpers';
import type { LoreEntry } from '../../src/core/runtime/lore';
import { nonLocal } from '../../src/core/runtime/worldset';
import { worldExcerpt } from '../../src/core/runtime/world-review';

const change='海灯台的值班员改为青禾。';
const original='海灯台的值班员是老周。每晚点灯。';
const proposal={ref:'l1',action:'replace',content:'海灯台的值班员是青禾。每晚点灯。',untrue:['老周']} as const;
const yes={ok:true,change_says:change};
function book(uid=1):LoreEntry{
  return {book:'coast',uid,title:'海灯台'+uid,keys:['海灯台'],secondary:[],secondaryLogic:null,
    constant:false,disabled:false,caseSensitive:null,wholeWords:null,content:original};
}
async function game(count=1,trial=true){
  const x=makeEngine();
  const entries=Array.from({length:count},(_,i)=>book(i+1));
  x.host.lore={entries:async()=>entries,appliesOverrides:true};
  if(trial)Object.assign(x.model,{captureWorldRead:()=>()=>{}});
  x.model.on('world_check',null,{items:[proposal],additions:[]});
  x.model.on('world_confirm',null,yes);
  await x.engine.bind(JSON.stringify(demoRaw()),{startTick:tick(1,6,0),mode:'new'});
  await x.engine.reconcile('test',{allowModel:false});
  await x.engine.setWorldManual([change]);
  const ws=()=>x.engine.campaign()!.worldSettings!;
  return {...x,entries,ws};
}
describe('M31 · only verified world changes may take effect',()=>{
  it.each([true,false])('does not treat a failed review as consent, trial=%s',async trial=>{
    const x=await game(1,trial);
    x.model.failTask.world_confirm=1;
    await x.engine.recheckWorld();
    expect(x.model.tasks('world_confirm')).toHaveLength(1);
    expect(x.ws().overrides).toEqual([]);
    expect(x.ws().unchecked).toHaveLength(1);
    expect(x.engine.loreScan()?.overrides.size).toBe(0);
  });
  it('keeps the last checked replacement when a new check fails',async()=>{
    const x=await game();
    await x.engine.recheckWorld();
    expect(x.ws().overrides[0]?.content).toBe(proposal.content);
    const good=structuredClone(x.ws().overrides);
    x.model.failTask.world_check=1;
    await x.engine.recheckWorld();
    expect(x.ws().overrides).toEqual(good);
    expect(x.ws().unchecked).toHaveLength(1);
  });
  it('retains manual edits that no longer match search words',async()=>{
    const x=await game();
    await x.engine.recheckWorld();
    await x.engine.editWorld(x.ws().overrides[0].id,'本局手改');
    await x.engine.setWorldManual(['灯船停靠外港。']);
    await x.engine.recheckWorld();
    expect(x.ws().overrides[0]).toMatchObject({edited:true,content:'本局手改'});
  });
  it('never trusts a reference from another batch',async()=>{
    const x=await game(41);
    x.model.on('world_check',null,(input:any)=>({items:input.items.length>1?[{...proposal,ref:'l41'}]:[{ref:'l41',action:'keep'}]}));
    await x.engine.recheckWorld();
    expect(x.ws().overrides).toEqual([]);
    expect(x.model.tasks('world_confirm')).toHaveLength(0);
    expect(x.ws().unchecked?.length).toBeGreaterThan(0);
  });
  it('does not re-label a settled event, and does not replace the fact ledger',async()=>{
    const x=await game();
    await x.engine.setWorldManual(['Mira is a medic.']);
    const state=x.engine.current!.replay.state;
    state.dispositions.set('medic-ambush',{disposition:'diverged',recordId:'rescue',seq:1,tick:tick(1,6,0)});
    const prior=x.engine.campaign()!.ledgerRecords;
    x.model.on('world_check',null,(input:any)=>({items:input.items.map((it:any)=>({ref:it.ref,action:'keep'}))}));
    await x.engine.recheckWorld();
    const seen=x.model.tasks('world_check').flatMap(q=>q.input.items.map((o:any)=>o.title));
    expect(seen).not.toContain('Ambush of Mira');
    expect(x.engine.campaign()!.ledgerRecords).toBe(prior);
    expect(x.engine.current!.replay.state.dispositions.get('medic-ambush')?.disposition).toBe('diverged');
  });
});

describe('M31 · evidence, batch scope and game ownership',()=>{
  it.each([
    {items:[]}, {items:[proposal,proposal]}, {items:[{...proposal,ref:'l2'}]},
    {items:[proposal],additions:[{title:'光塔',keys:['光塔'],content:'老周从未存在。'}]},
  ])('rejects incomplete, repeated or invented decisions %#',async input=>{
    const x=await game();
    x.model.on('world_check',null,input);
    await x.engine.recheckWorld();
    expect(x.ws().overrides).toEqual([]);
    expect(x.ws().additions).toEqual([]);
    expect(x.ws().unchecked).toHaveLength(1);
    expect(x.model.tasks('world_confirm')).toHaveLength(0);
  });
  it('keeps a valid batch but refuses additions on later batches',async()=>{
    const x=await game(41);
    x.model.on('world_check',null,(i:any)=>({
      items:i.items.map((o:any)=>o.ref==='l1'?proposal:{ref:o.ref,action:'keep'}),
      additions:i.additions_wanted?[]:[{title:'海灯台',keys:['海灯台'],content:change}],
    }));
    await x.engine.recheckWorld();
    expect(x.ws().overrides.map(o=>o.uid)).toEqual([1]);
    expect(x.ws().unchecked?.map(o=>o.title)).toEqual(['海灯台41']);
    expect(x.ws().additions).toEqual([]);
    expect(x.model.tasks('world_confirm')).toHaveLength(1);
  });
  it.each(['青禾','海灯台已被拆除。',change+' / 错误证词',''])('does not promote a partial or invented quote %#',async quote=>{
    const x=await game();
    x.model.on('world_confirm',null,{ok:true,change_says:quote});
    await x.engine.recheckWorld();
    expect(x.ws().overrides).toEqual([]);
    expect(x.ws().rejected).toHaveLength(1);
    expect(x.model.tasks('world_confirm')[0].input.replacement.content).toBe(proposal.content);
  });
  it('refuses non-local rewrites and duplicated sentences before spending another call',async()=>{
    expect(nonLocal(original,original+'每晚点灯。',['老周'])).toMatch(/adds/);
    const x=await game();
    x.model.on('world_check',null,{items:[{...proposal,content:'青禾值班。永不点灯。'}]});
    await x.engine.recheckWorld();
    expect(x.ws().rejected).toHaveLength(1);
    expect(x.model.tasks('world_confirm')).toHaveLength(0);
  });
  it('allows direct additions, then preserves manual wording and local mutes without a model',async()=>{
    const x=await game();
    x.model.on('world_check',null,{items:[proposal],additions:[{title:'灯塔',keys:['海灯台'],content:change}]});
    await x.engine.recheckWorld();
    expect(x.ws().additions[0]?.content).toBe(change);
    await x.engine.editWorld(x.ws().additions[0].id,'仅本局');
    await x.engine.setLocalLoreDisables([{book:'coast',uid:'1',title:'灯塔',content:original,disable:true}]);
    await x.engine.recheckWorld();
    await x.engine.setWorldManual([]);
    await x.engine.recheckWorld();
    expect(x.ws().additions[0]).toMatchObject({content:'仅本局',edited:true});
    expect(x.ws().overrides[0]).toMatchObject({action:'disable',edited:true});
    expect(x.model.tasks('world_check')).toHaveLength(1);
    expect(x.entries).toEqual([book()]);
  });
  it('coalesces concurrent clicks and only repeats on an explicit later check',async()=>{
    const x=await game();
    await Promise.all([x.engine.recheckWorld(),x.engine.recheckWorld()]);
    expect(x.model.tasks('world_check')).toHaveLength(1);
    expect(x.model.tasks('world_confirm')).toHaveLength(1);
    await x.engine.recheckWorld();
    expect(x.model.tasks('world_check')).toHaveLength(2);
  });
  it.each(['check','confirm','lore','branch','config'] as const)('drops stale work after a change in %s',async mode=>{
    const x=await game();
    await x.engine.recheckWorld();
    const campaign=x.engine.campaign()!, before=structuredClone(x.ws()), saved=structuredClone(x.host.persisted);
    if(mode==='lore') x.host.lore!.entries=async()=>{throw Error('offline');};
    let stale=false;
    Object.assign(x.model,{captureWorldRead:()=>()=>{if(stale)throw Error('config changed');}});
    x.model.taskGate[mode==='confirm'?'world_confirm':'world_check']=async()=>{
      if(mode==='branch')x.engine.campaign()!.branchId='different';
      else if(mode==='config')stale=true;
      else x.host.chatIdValue='another';
    };
    await expect(x.engine.recheckWorld()).rejects.toThrow();
    expect(x.host.persisted).toEqual(saved);
    expect(campaign.worldSettings).toEqual(before);
    expect(x.model.tasks('world_confirm')).toHaveLength(mode==='confirm'?2:1);
  });
  it.each(['recheck','profile'])('definite save failure restores profile and world together on %s',async mode=>{
    const x=await game();
    const before=structuredClone(x.engine.campaign()), saved=structuredClone(x.host.persisted);
    x.host.persona=()=>({name:'Ash',description:'(本局设定) '+change});
    x.host.saveVerifiedFault='failed';
    await expect(mode==='profile'?x.engine.updateIdentity():x.engine.recheckWorld()).rejects.toThrow(/save failure/);
    expect(x.engine.campaign()).toEqual(before);
    expect(x.host.persisted).toEqual(saved);
  });
  it('accepts marked source even when extraction misses it, and rejects a later invention before replacing the profile',async()=>{
    const x=await game();
    await x.engine.setWorldManual([]);
    x.host.persona=()=>({name:'Ash',description:'(本局设定) '+change});
    await x.engine.updateIdentity();
    expect(x.ws().changes[0]).toMatchObject({text:change,source:'marked'});
    const previous=structuredClone(x.engine.campaign());
    x.host.persona=()=>({name:'Ash',description:'(本局设定) '+change+'\n天气晴。'});
    x.model.on('world_changes',null,{world_changes:[{text:'海灯台从未存在。'}]});
    await expect(x.engine.updateIdentity()).rejects.toThrow(/原文/);
    expect(x.engine.campaign()).toEqual(previous);
    expect(x.model.tasks('world_check')).toHaveLength(1);
  });
  it('requires complete evidence even if a smaller fragment appears in a negation',()=>{
    expect(worldExcerpt('（本局设定）'+change,change)).toBe(true);
    expect(worldExcerpt(change+' (world change)',change)).toBe(true);
    expect(worldExcerpt('不要把'+change,change)).toBe(false);
    expect(worldExcerpt('说明。'+change,change)).toBe(true);
  });
  it.each(['reference','inProgress','after'] as const)('excludes %s events from proposals and keeps manual history',async mode=>{
    const x=await game();
    const c=x.engine.campaign()!;
    const event='medic-ambush';
    if(mode==='reference')c.referenceOnlyEventIds=[event];
    else x.engine.current!.replay.state.occurrences.set('test',{
      [mode==='inProgress'?'inProgressOf':'afterOf']:event, actors:['mira'], affected:[], locations:[], seq:1,
      occurrenceId:'test', recordId:'rescue', commitId:'saved', kind:'canon_occurrence', sourceMessageIds:[],
      origin:'player', title:'Rescue', account:'Rescue', outcome:[], causes:[], refPhrases:[],
      time:{lo:10,hi:10,precision:'minute'},visibility:{mode:'public',knower_ids:[]},
    });
    await x.engine.setWorldManual(['Mira is a medic.']);
    const copy=structuredClone([c.ledgerRecords,c.manualRecords,c.interpretations]);
    await x.engine.recheckWorld();
    const seen=x.model.tasks('world_check').flatMap(q=>q.input.items.map((o:any)=>o.title));
    expect(seen.length).toBeGreaterThan(0);
    expect(seen).not.toContain('Ambush of Mira');
    expect([c.ledgerRecords,c.manualRecords,c.interpretations]).toEqual(copy);
  });
});

describe('M31 · confirmation and reuse',()=>{
  it('does not erase a verified addition when the replacement review fails',async()=>{
    const x=await game();
    x.model.on('world_check',null,{items:[proposal],additions:[{title:'海灯台',keys:['海灯台'],content:change}]},true);
    await x.engine.recheckWorld();
    const before=structuredClone(x.ws().additions);
    expect(before).toHaveLength(1);
    x.model.failTask.world_confirm=1;
    await x.engine.recheckWorld();
    expect(x.ws().unchecked).toHaveLength(1);
    expect(x.ws().additions).toEqual(before);
    await x.engine.recheckWorld();
    expect(x.ws().additions).toEqual([]);
  });
  it('never caches a failed confirmation as agreement or as a decision to keep the original',async()=>{
    const x=await game();
    x.host.persona=()=>({name:'Ash',description:'(本局设定) '+change});
    x.model.failTask.world_confirm=1;
    await x.engine.updateIdentity();
    expect(x.ws().unchecked).toHaveLength(1);
    expect(x.ws().overrides).toEqual([]);
    await x.engine.updateIdentity();
    expect(x.ws().overrides[0]?.content).toBe(proposal.content);
    expect(x.model.tasks('world_confirm')).toHaveLength(2);
    await x.engine.updateIdentity();
    expect(x.model.tasks('world_check')).toHaveLength(2);
    expect(x.model.tasks('world_confirm')).toHaveLength(2);
  });
  it('separates identical texts and names across lorebooks',async()=>{
    const x=await game();
    x.host.persona=()=>({name:'Ash',description:'(本局设定) '+change});
    await x.engine.updateIdentity();
    await x.engine.editWorld(x.ws().overrides[0].id,'海边的手动改写');
    x.entries[0]={...book(),book:'hills'};
    x.model.on('world_check',null,{items:[{ref:'l1',action:'keep'}]});
    await x.engine.updateIdentity();
    expect(x.model.tasks('world_check')).toHaveLength(2);
    expect(x.ws().overrides).toHaveLength(1);
    expect(x.ws().overrides[0]).toMatchObject({book:'coast',content:'海边的手动改写',edited:true});
  });
});
