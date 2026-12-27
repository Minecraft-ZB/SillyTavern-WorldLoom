import {afterEach,describe,expect,it,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT} from './helpers';
import {makeEngine,tick} from './fake';
import {DEFAULT_SETTINGS,localKeys,setLocalValue,localValue,sha256,collectVectorEligibleItems} from '../../src/core';
import {applyLocal} from '../../src/hosts/sillytavern/workshop-session';
import type {StHost} from '../../src/hosts/sillytavern/st';
import {library,blindLibrary,applyDraft} from '../../src/hosts/sillytavern/workshop-data';
import {blindMonitorEntry,report} from '../../src/hosts/sillytavern/monitor-model';
import {settingRows,localSettingsHtml} from '../../src/hosts/sillytavern/local-settings-ui';
import {guardPromptSamples,observePrompt,lastPrompt} from '../../src/hosts/sillytavern/prompt-samples';
import {emptyBook,remember,recentHistory,splitNotebook,addThread,historicalText} from '../../src/hosts/sillytavern/workshop-history';
import {normalizeVectorSettings,endpointKeyOf} from '../../src/hosts/sillytavern/vector-config';
import {previewLegacyVectors,scopedEndpoint,buildVectorWhitelistInput} from '../../src/hosts/sillytavern/vector-recall';
import {VectorStore} from '../../src/hosts/sillytavern/vector-store';
import {storyForRetainedReview} from '../../src/hosts/sillytavern/story';

const secret='FUTURE_SEAL_715_密信';
async function ready(){
  const {engine,host}=makeEngine();
  await engine.bind(readFileSync(join(ROOT,'examples/demo/demo.canon.json'),'utf8'),{startTick:tick(1,9,30),mode:'new'});
  await engine.reconcile('test',{allowModel:false});
  const c=engine.campaign()!,st=host as unknown as StHost;
  const global={...DEFAULT_SETTINGS,affinityTags:'friends',recordPanelTies:true} as any;
  st.onCampaignSettings=()=>applyLocal(engine,st,global);
  st.onCampaignSettings();
  return {engine,host,c,st,global};
}
afterEach(()=>{vi.unstubAllGlobals();guardPromptSamples(()=>true);});
describe('settings share one validated source',()=>{
  it('round-trips every local key, including explicit false and zero',async()=>{
    const {c,engine,global}=await ready();
    const keys=localKeys(DEFAULT_SETTINGS);
    expect(keys).toHaveLength(39);
    const before=structuredClone(c);
    const all={...DEFAULT_SETTINGS,affinityTags:'abc',recordPanelTies:false,autoRecall:false,promptNotes:{story:'小雨'},trackerWaitMs:0};
    for(const key of keys){
      const v=all[key as keyof typeof all];
      const text=typeof v==='string'?v:JSON.stringify(v);
      expect(localValue(DEFAULT_SETTINGS,key,text),key).toEqual(v);
      setLocalValue(DEFAULT_SETTINGS,c,key,text);
    }
    expect(settingRows(engine,global).every(r=>r.stored&&r.source==='本局自定义')).toBe(true);
    await engine.updateLocalSetting('*');
    expect(settingRows(engine,global).every(r=>!r.stored&&r.source==='跟随全局')).toBe(true);
    expect(c.workshopPanel).toBeUndefined();
    expect(c.confirmedLocalKeys).toBeUndefined();
    expect(c.ledgerRecords).toEqual(before.ledgerRecords);
    expect(c.worldSettings).toEqual(before.worldSettings);
  });
  it('never revives unused overrides on open, makes both editors agree, clears the flag when following',async()=>{
    const {c,st,engine,global,host}=await ready();
    c.workshopPanel={affinityTags:'old',recordPanelTies:false,promptNotes:{story:secret}};
    c.workshopSettings={maxRepairs:5,copilotPrompt:secret,mindSource:'bogus' as any};
    applyLocal(engine,st,global);
    const raw=JSON.stringify(c);
    const panel=library(engine,host.readTranscript()).sheets.get('panel')!;
    expect(panel.values['状态栏关系标签']).toBe('friends');
    expect(panel.values['记录状态栏关系']).toBe('true');
    const rows=()=>settingRows(engine,global);
    expect(rows().find(x=>x.key==='maxRepairs')).toMatchObject({value:2,dormant:'5'});
    expect(rows().find(x=>x.key==='mindSource')?.dormant).toBeUndefined();
    expect(localSettingsHtml(engine,global,String,true)).not.toContain(secret);
    expect(JSON.stringify(c)).toBe(raw);
    await engine.updateLocalSetting('maxRepairs','5');
    expect(engine.settings.maxRepairs).toBe(5);
    await engine.updateLocalSetting('affinityTags','old');
    expect(library(engine,host.readTranscript()).sheets.get('panel')!.values['状态栏关系标签']).toBe('old');
    global.maxRepairs=6;
    await engine.updateLocalSetting('maxRepairs');
    expect(engine.settings.maxRepairs).toBe(6);
    expect(c.confirmedLocalKeys).toEqual(['affinityTags']);
    expect(c.workshopSettings?.copilotPrompt).toBe(secret);
  });
  it.each([['debug','true'],['__proto__','true'],['mindSource','other'],['maxRepairs','8.5'],['taskProfileId','other'],
      ['promptNotes','{"hack":"ok"}'],['affinityTags','<abc>'],['playerVoice','{}'],['recordPanelTies','0']])('rejects %s before saving',async(k,v)=>{
    const {engine,c}=await ready(),raw=JSON.stringify(c);
    await expect(engine.updateLocalSetting(k,v)).rejects.toThrow();
    expect(JSON.stringify(c)).toBe(raw);
  });
  it('does not activate a failed write',async()=>{
    const {engine,st,c}=await ready();
    st.saveVerified=vi.fn().mockRejectedValue(Error('readback'));
    await expect(engine.updateLocalSetting('maxRepairs','4')).rejects.toThrow();
    expect(engine.settings.maxRepairs).toBe(2);
    expect(engine.campaign()?.workshopSettings?.maxRepairs).toBeUndefined();
    expect(st.saveVerified).toHaveBeenCalledWith(expect.objectContaining({requireFullReadback:true}));
  });
});
describe('a secret cannot cross into a blind surface',()=>{
  it('preserves untagged, mixed and pending history without reusing it',()=>{
    const b=emptyBook();
    remember(b.threads[0],{who:'你',body:secret});
    const full=addThread(b,'spoiler');remember(full,{who:'你',body:secret,sources:[secret]});
    const mixed=addThread(b,'blind');mixed.lines.push({body:secret,who:'本局助手'});
    const stale=addThread(b,'blind');stale.pending={visibility:'spoiler',edits:[],base:secret};
    const good=addThread(b,'blind');
    remember(good,{who:'你',body:'已公开'});remember(good,{who:'工作台',body:'系统状态'});
    const old=JSON.stringify(b),{hidden,visible}=splitNotebook(b,'blind');
    expect(JSON.stringify(visible)).not.toContain(secret);
    expect(hidden).toHaveLength(4);
    expect(historicalText(hidden)).toContain(secret);
    for(const t of hidden)expect(recentHistory(t,'blind')).toEqual([]);
    expect(recentHistory(good,'blind')).toEqual(['你 已公开']);
    expect(JSON.stringify(b)).toBe(old);
    expect(splitNotebook(b,'spoiler').visible.threads).toEqual([full]);
  });
  it('builds only visible sheets and denies forged direct tool edits',async()=>{
    const {c,engine,host}=await ready();
    c.workshopPanel={promptNotes:{workshop:secret}};
    engine.settings.copilotPrompt=secret;
    host.addUser('已公开<selection>'+secret+'</selection><story_driver>'+secret+'</story_driver>');
    const entries=host.readTranscript();
    const d=blindLibrary(engine,entries);
    const visible=JSON.stringify([...d.sheets]);
    expect(visible).toContain('已公开');expect(visible).not.toContain(secret);
    expect(()=>applyDraft(d,[{id:'focus',field:'关注事件',before:'',after:'future'}],()=>secret)).toThrow();
    expect(JSON.stringify([...library(engine,entries).sheets])).toContain(secret);
    for(const txt of ['<thinking>'+secret+'</thinking>','<selection>'+secret,'<!--'+secret, '<status>'+secret+'</status>'])
      expect(storyForRetainedReview(txt,'',{},true)).toBe('');
  });
  it('projects inspector, copy and monitor reports before rendering or exporting',async()=>{
    const {c,engine}=await ready();
    c.recoveryState={status:'error',reason:secret} as any;
    engine.settings.debug=true;
    (engine as any).lastTrace={raw:secret};
    const pack=engine.current!.index.pack;
    for(const id of pack.hardEvents)pack.events.get(id)!.title=secret;
    expect(JSON.stringify(engine.inspector(false))).not.toContain(secret);
    expect(JSON.stringify(engine.inspector(true))).toContain(secret);
    const e={id:'abc',started:1000,version:'2',revision:4,op:'local',pack:secret,outcome:'failed',notes:[secret],reason:secret,
      diagnosis:secret,metrics:secret,steps:[{key:'select',at:1,state:'failed',detail:secret}],calls:[{key:'select',at:2,error:secret,input:123,usd:0.75}]} as any;
    expect(report(e)).toContain(secret);
    const shown=blindMonitorEntry(e);
    expect(shown.calls[0].input).toBe(123);expect(shown.calls[0].usd).toBe(0.75);
    expect(report(shown)).not.toContain(secret);
  });
  it('drops late prompt samples as well as clearing old ones',()=>{
    let full=true;
    guardPromptSamples(()=>full);
    const send=()=>observePrompt('story',[{role:'user',content:secret}]);
    send();expect(lastPrompt('story')?.text).toContain(secret);
    full=false;guardPromptSamples(()=>full);send();
    full=true;expect(lastPrompt('story')).toBeUndefined();
  });
});
const settings=normalizeVectorSettings({transport:'direct',dimensions:null,model:'mock001',baseUrl:'https://example.invalid/v1/embeddings'});
async function fixture(){
  const {engine,c}=await ready();
  let epoch=1,owner='a';
  const index=engine.current!.index;
  const o={occurrenceId:'past',title:'到港',account:'检查票据',time:{lo:index.state.clock.lo,hi:index.state.clock.lo},
    origin:'gm',visibility:{mode:'public',knower_ids:[]},locations:[],actors:[],affected:[],outcome:[],causes:[],refPhrases:[]};
  index.state.occurrences.set('past',o as any);
  const item=collectVectorEligibleItems(buildVectorWhitelistInput(engine,index)).find(i=>i.id==='past')!;
  const store=new VectorStore({idbFactory:null});
  const host={getCampaign:()=>c,chatId:()=>c.chatId,isWriter:()=>true,localMemoryScope:()=>owner,memoryEpoch:()=>epoch};
  const seed=(textHash=item.textHash,model=settings.model,endpointKey=endpointKeyOf(settings.baseUrl),raw=[1,2])=>
     store.putRawVector({textHash,model,endpointKey,raw});
  await seed();await seed(sha256(secret));await seed(item.textHash,'different');await seed(item.textHash,settings.model,scopedEndpoint(settings.baseUrl,'sibling'));
  const preview=()=>previewLegacyVectors(engine,host,settings,store);
  return {engine,host,c,store,preview,index,seed,item,change:()=>{epoch++;owner='b';}};
}
describe('opt-in local legacy reuse',()=>{
  it('copies only a current eligible exact match and never overwrites, deletes or calls out',async()=>{
    const {store,preview,item}=await fixture();
    const fetch=vi.fn();vi.stubGlobal('fetch',fetch);
    const old=await store.exportSnapshotRecords();
    const p=await preview();
    expect(p.count).toBe(1);expect(await store.exportSnapshotRecords()).toEqual(old);
    expect(await p.confirm()).toBe(1);
    const rows=await store.exportSnapshotRecords();
    expect(rows).toHaveLength(old.length+1);
    expect(rows).toEqual(expect.arrayContaining(old));
    expect(rows.some(r=>r.space===[item.textHash,scopedEndpoint(settings.baseUrl,'a'),settings.model].join('|'))).toBe(true);
    expect((await preview()).count).toBe(0);
    await expect(p.confirm()).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each(['scope','eligibility','permission','branch','revision','source','destination'])('rechecks %s after preview',async what=>{
    const {preview,host,c,store,change,index,seed,item}=await fixture();
    const p=await preview();
    if(what==='scope')change();
    if(what==='eligibility')index.state.occurrences.delete('past');
    if(what==='permission')host.isWriter=()=>false;
    if(what==='branch')c.branchId+='2';
    if(what==='revision')c.revision++;
    if(what==='source')await seed(item.textHash,settings.model,endpointKeyOf(settings.baseUrl),[2,1]);
    if(what==='destination')await seed(item.textHash,settings.model,scopedEndpoint(settings.baseUrl,'a'));
    const before=await store.exportSnapshotRecords();
    await expect(p.confirm()).rejects.toThrow();
    expect(await store.exportSnapshotRecords()).toEqual(before);
  });
  it('does not guess a destination, adopt another model dimension or touch a host collection',async()=>{
    const {host,engine,store,preview,seed,item}=await fixture();
    expect((await previewLegacyVectors(engine,host,{...settings,dimensions:1024},store)).count).toBe(0);
    await expect(previewLegacyVectors(engine,host,{...settings,baseUrl:'bad'},store)).rejects.toThrow();
    await seed(item.textHash,settings.model,endpointKeyOf(settings.baseUrl),[1,2,3]);
    expect((await preview()).count).toBe(0);
    await expect(previewLegacyVectors(engine,host,{...settings,transport:'host_profile'},store)).rejects.toThrow();
    host.localMemoryScope=()=>'';
    await expect(preview()).rejects.toThrow();
  });
});
