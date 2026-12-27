import { describe, expect, it } from 'vitest';
import { openingChecks, recommendOpening, surveyOpening } from '../../src/hosts/sillytavern/opening';
import { chatOnlyWorld } from '../../src/hosts/sillytavern/world-draft';
import { makeEngine, defaultTask } from './fake';
import { demoRaw, T } from './helpers';
import type { RecordDraft } from '../../src/core/runtime/types';
import { compareProgress } from '../../src/core/runtime/pack-continuity';
import { validatePackText } from '../../src/core/domain/pack';
import { crossedCandidates, hardDeadlinesReached, isReferenceOnly } from '../../src/core/domain/schedule';

const gm = {mes:'欢迎来到海港。'};
const player = {is_user:true,mes:'我们去看看。'};
describe('M30.2 suggested next step',()=>{
  const regular = {configured:true,profileChosen:false,reusable:false};
  const base={omittedGreeting:false};
  const opening=surveyOpening([gm],base);
  it.each([
    [0,0,'chat-only-bind'], [0,1,'atlas'], [1,0,'chat-only-bind'], [1,1,'atlas'],
    [2,1,'chat-only-bind'], [15,1,'chat-only-bind'], [20,0,'chat-only-bind'], [501,1,'chat-only-bind'],
  ] as const)('gives one opening for %i messages and %i books',(n,books,action)=>{
    const facts=surveyOpening(Array.from({length:n},(_,i)=>i%2?player:gm),{...base,books});
    expect(recommendOpening(facts,regular).action).toBe(action);
    expect(facts.players).toBe(Math.floor(n/2));
  });
  it('checks an existing parse before prompting for a new task or reusing results',()=>{
    const s={...opening,activeJob:true};
    expect(recommendOpening(s,{...regular,reusable:true})).toMatchObject({action:'atlas',heading:'先查看上次的解析进度'});
    expect(recommendOpening({...s,worlds:true},regular).action).toBe('later');
    expect(recommendOpening({...s,worlds:true,players:1},regular).action).toBe('world-profiles');
  });
  it('only recommends an available profile-scoped pack after selecting a connection',()=>{
    expect(recommendOpening(opening,{...regular,configured:false,reusable:true}).action).toBe('connection');
    expect(recommendOpening({...opening,books:1},{...regular,reusable:true}).action).toBe('reuse');
  });
  it.each(['请先捏人','选择世界观','角色创建','选择开局','<init_data>','MOD 路线'])('allows setup before even choosing a connection (%s)',greeting=>{
    const s=surveyOpening([gm],{...base,greeting,books:1});
    expect(recommendOpening(s,{...regular,configured:false}).action).toBe('later');
  });
  it('the active world takes precedence over material from another route',()=>{
    const facts=surveyOpening([gm,player],{...base,profiles:2});
    expect(recommendOpening(facts,{...regular,reusable:true}).action).toBe('world-profiles');
    expect(recommendOpening(facts,{...regular,profileChosen:true}).action).toBe('chat-only-bind');
  });
  it('gives a read-only check without reproducing private text or discarding a lone player line',()=>{
    const s=surveyOpening([player],{omittedGreeting:true,greeting:'<status>秘密</status><selection>',alternatives:4});
    expect(s).toMatchObject({players:1,count:1,structured:true,status:true});
    expect(openingChecks(s)).toHaveLength(4);
    expect(JSON.stringify(s)+JSON.stringify(openingChecks(s))).not.toContain('秘密');
  });
});

const source=JSON.stringify(demoRaw());
async function oldSave(tick=T(1,11)) {
  const f=makeEngine();
  f.host.addGm('没有预设原作人物的开局。');
  f.host.addUser('我想先聊几轮。');
  await f.engine.bind(chatOnlyWorld(),{startTick:tick,mode:'existing',takeoverScope:'latest'});
  await f.engine.reconcile('opening',{allowModel:false});
  return f;
}
describe('supplement the current branch, not its past',()=>{
  it('preview is read-only and does not settle past or future events on apply, reload or the next update',async()=>{
    const {engine,host,model}=await oldSave();
    const before=JSON.stringify(engine.campaign()),saves=host.saves;
    const {previewFingerprint,continuity}=engine.previewPackUpdateReadOnly(source);
    expect(continuity).toMatchObject({supplement:true,blocked:'',unconfirmedPast:1});
    expect(JSON.stringify(engine.campaign())).toBe(before);
    expect(host.saves).toBe(saves);
    await engine.applyPackUpdate(source,{expectedPreviewFingerprint:previewFingerprint});
    const c=engine.campaign()!;
    const first=JSON.parse(before);
    expect(c.binding).toEqual(first.binding);
    expect(c.branchId).toBe(first.branchId);
    expect(c.manifest).toEqual(first.manifest);
    expect(c.ledgerRecords.filter(r=>r.packEventId)).toEqual([]);
    expect(engine.storyNow()).toBe(T(1,11));
    await engine.reconcile('reload',{allowModel:false});
    expect(engine.basePack().events.has('medic-ambush')).toBe(true);
    expect(isReferenceOnly(engine.pack(),'medic-ambush')).toBe(true);
    const nextTurn=()=>crossedCandidates(engine.pack(),engine.current!.replay.state,T(1,11),T(1,12)).map(t=>t.event.id);
    expect(nextTurn()).not.toContain('medic-ambush');
    expect(crossedCandidates(engine.basePack(),engine.current!.replay.state,T(1,11),T(1,12)).map(t=>t.event.id)).toContain('medic-ambush');
    await engine.setEnabled(false);
    const preview=await engine.previewResumeReadOnly();
    await engine.setEnabled(true,{expectedPreviewFingerprint:preview.previewFingerprint});
    expect(nextTurn()).not.toContain('medic-ambush');
    await engine.applyPackUpdate(JSON.stringify({...demoRaw(),pack_version:'1.2.1'}));
    expect(nextTurn()).not.toContain('medic-ambush');
    expect(crossedCandidates(engine.pack(),engine.current!.replay.state,T(1,11),T(5,20)).length).toBeGreaterThan(0);
    expect(engine.campaign()!.bootstrapRecords.filter(b=>b.packEventId)).toEqual([]);
    expect(model.calls).toHaveLength(0);
  });
  it('does not requeue even a required event from a supplemented work on the next turn',async()=>{
    const {engine}=await oldSave(T(4,12));
    await engine.applyPackUpdate(source);
    const state=engine.current!.replay.state;
    expect(hardDeadlinesReached(engine.basePack(),state,T(4,13),'strict').length).toBeGreaterThan(0);
    expect(hardDeadlinesReached(engine.pack(),state,T(4,13),'strict')).toHaveLength(0);
    expect(engine.campaign()!.ledgerRecords.some(r=>!!r.packEventId)).toBe(false);
  });
  it('keeps recorded play before supplement and advances past the next deadline without inventing prior history',async()=>{
    const {host,model,engine}=await oldSave();
    host.addUser('我登上渡轮。');
    host.addGm('渡轮驶离海岸。');
    await engine.reconcile('recorded play',{allowModel:true});
    const story=engine.campaign()!.manifest.map(m=>m.messageId);
    expect(story.length).toBeGreaterThanOrEqual(2);
    const before=model.calls.length;
    expect(engine.previewPackUpdateReadOnly(source).continuity?.blocked).toBe('');
    await engine.applyPackUpdate(source);
    expect(model.calls.length).toBe(before);
    expect(engine.campaign()!.manifest.map(m=>m.messageId)).toEqual(story);
    const when={day:1,minute:730};
    model.on('evaluate',null,(input:any)=>({...defaultTask('evaluate',input),scene_end:{lo:when,hi:when,precision:'minute'}}));
    host.addGm('中午十二点十分，渡轮靠岸。');
    await engine.reconcile('play after supplement',{allowModel:true});
    expect(engine.storyNow()).toBe(T(1,12)+10);
    expect(engine.campaign()!.ledgerRecords.some(r=>r.packEventId==='medic-ambush')).toBe(false);
    expect(model.tasks('adjudicate').some(c=>c.input.candidate?.id==='medic-ambush')).toBe(false);
  });
  it('rejects a file whose range would advance current time before the first write',async()=>{
    const {engine,host,model}=await oldSave(0);
    const saves=host.saves, before=JSON.stringify(engine.campaign());
    expect(engine.previewPackUpdateReadOnly(source).continuity?.blocked).toMatch(/起点/);
    await expect(engine.applyPackUpdate(source)).rejects.toMatchObject({kind:'configuration_conflict'});
    expect(host.saves).toBe(saves);
    expect(JSON.stringify(engine.campaign())).toBe(before);
    expect(model.calls).toHaveLength(0);
  });
  it('rejects edits arriving during the asynchronous pack readback before any campaign save',async()=>{
    const {host,engine,model}=await oldSave();
    const before=JSON.stringify(engine.campaign()), saves=host.saves;
    host.packStore={
      save:async()=>({file:'example.json'}),
      load:async()=>{host.chat[1].text='改'+host.chat[1].text.slice(1);return source;},
    };
    const {previewFingerprint}=engine.previewPackUpdateReadOnly(source);
    await expect(engine.applyPackUpdate(source,{expectedPreviewFingerprint:previewFingerprint})).rejects.toMatchObject({kind:'stale_response'});
    expect(host.saves).toBe(saves);
    expect(JSON.stringify(engine.campaign())).toBe(before);
    expect(model.calls).toHaveLength(0);
  });
  it('invalidates a review on same-length edit before confirming',async()=>{
    const {engine,host}=await oldSave();
    const {previewFingerprint}=engine.previewPackUpdateReadOnly(source);
    const saves=host.saves;
    host.chat[0].text='新'+host.chat[0].text.slice(1);
    await expect(engine.applyPackUpdate(source,{expectedPreviewFingerprint:previewFingerprint})).rejects.toMatchObject({kind:'stale_response'});
    expect(host.saves).toBe(saves);
  });
  it('separates same-name candidates, preserves unknowns, counts relationships and keeps blind review nameless',async()=>{
    const {engine}=await oldSave();
    const c=engine.campaign()!, pack=validatePackText(source).loaded!, result=engine.current!.replay;
    const people=['Mira','Mira','unseen'].map((name,i)=>({id:'rt.entity.'+i,name,kind:'person' as const,aliases:[],description:''}));
    const row:RecordDraft={...c.bootstrapRecords[0],recordId:'known',kind:'persona_seed',runtimeEntities:people,
      relations:[{people:[people[0].id,people[2].id],bond:'friends',views:[],quote:'friends',source:'play'}]};
    c.manualRecords=[{record:row,at:1,afterMessageId:null}];
    const ledger={...row,sequence:20,commitId:'manual',branchId:c.branchId};
    c.ledgerRecords=[...c.ledgerRecords,ledger];
    const simulated={...result,ledger:[...result.ledger,ledger]};
    const blind = compareProgress(c,pack,simulated);
    expect(blind).toMatchObject({ambiguous:2,noMatch:1,relationships:1,manualMissing:0,examples:[],blocked:''});
    expect(JSON.stringify(blind)).not.toContain('Mira');
    c.uiPreferences.spoilers=true;
    expect(compareProgress(c,pack,simulated).examples.join()).toContain('Mira');
    expect(compareProgress(c,pack,result).blocked).toMatch(/纠正/);
    people[0].id='mira';
    expect(compareProgress(c,pack,simulated).blocked).toMatch(/编号/);
  });
});
