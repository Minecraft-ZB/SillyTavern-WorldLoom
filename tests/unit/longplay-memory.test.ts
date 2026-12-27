import {describe,expect,it} from 'vitest';
import {demoRaw,load,ordinary} from './helpers';
import {makeEngine,tick} from './fake';
import {actorMemory,memoryCategory,memoryHint,memoryLabel,memoryProof} from '../../src/core';
import {memoryForScene,memoryIdentity,validMemoryEdit} from '../../src/core/runtime/actor-memory';
import {reduce} from '../../src/core/domain/reducer';
import {WorldIndex} from '../../src/core/domain/world-query';
import type {LedgerRecord,Occurrence,MemoryEdit,MemoryAction} from '../../src/core/domain/types';
import {planLanes,recallMessages} from '../../src/hosts/sillytavern/live-recall';
import {retrieve,buildPacket} from '../../src/core/runtime/context';

const day=1440, A='mira',B='scholar',D='departed';
const raw=demoRaw();
for (const [id,name,static_description] of [[B,'阿岚','记性：过目不忘'],[D,'老李','别人说他过目不忘。']]) {
  raw.entities.push({id,name,kind:'person',aliases:[],static_description,source_refs:['example-source']});
}
const pack=load(ordinary(raw));
const time=(n:number)=>({lo:n,hi:n,precision:'minute' as const});
function rec(n:number,t:number,extra:Partial<LedgerRecord>={}):LedgerRecord {
  return {recordId:'r'+n,commitId:'c'+n,branchId:'main',sequence:n,kind:'world_event',storyTime:time(t),
    sourceRefs:[{messageId:'m'+n,contentHash:'content'+n,variantId:'v1',spans:[]}],
    factsSetOrUnset:[],eventOccurrenceIds:[],summary:'',evidenceKind:'direct',visibility:{mode:'public',knower_ids:[]},...extra};
}
function event(n:number,title:string,who:string[],at=0,extra:Partial<Occurrence>={}){
  return rec(n,at,{occurrences:[{occurrenceId:'o'+n,title,account:title+'。细节不另行外送',actors:who,
    affected:[],locations:[],time:time(at),outcome:[],causes:[],refPhrases:[],origin:'gm',
    visibility:{mode:'public',knower_ids:who},...extra}]});
}
function world(t:number,...rs:LedgerRecord[]){
  const state=reduce(pack,rs);
  state.clock=time(t);
  return new WorldIndex(pack,state);
}
const meal=event(1,'码头早餐蓝莓酥',[A,B]);
const rescue=event(2,'码头落水救起船员',[A],1);
const p=event(3,'约定明早去银塔接应',[A,B],2);
function adjust(n:number,at:number,edit:MemoryEdit,person=A){
  return rec(n,at,{commitId:'manual',kind:'configuration_revision',correction:{id:'fix'+n,statement:'设定',wish:'手动',
    memory:{...edit,person,identity:memoryIdentity(world(at),person)}}});
}
function change(n:number,at:number,action:MemoryAction,target?:string,person=A) {
  return adjust(n,at,{kind:'event',event:'o1',proof:memoryProof(world(at,meal).state.occurrences.get('o1')!),action,target},person);
}
function read(idx:WorldIndex,person=A,id='o1',cue:0|.5|1=0) {
  return actorMemory(idx).read(person,idx.state.occurrences.get(id)!,cue);
}
describe('长局记忆按人、来源和剧情时间计算',()=>{
  it('三天后普通人忘早餐、记救命之恩，另一人过目不忘却没有目击救援',()=>{
    const idx=world(day*3,meal,rescue);
    expect(read(idx,A,'o1',1)?.level).toBe('none');
    expect(read(idx,A,'o2')?.level).toBe('detail');
    expect(read(idx,B)?.level).toBe('detail');
    expect(read(idx,B,'o2')).toBeNull();
    expect(memoryLabel(actorMemory(idx).profile(D))).toBe('普通');
    const lanes=planLanes(idx,'还记得码头早餐蓝莓酥和落水救起的船员吗？',[A,B,D]);
    const titles=(id:string)=>lanes.filter(l=>l.actor===idx.entityName(id)).flatMap(l=>l.rows.map(r=>r.id));
    expect(titles(A)).toEqual(['o2']);expect(titles(B)).toEqual(['o1']);expect(titles(D)).toEqual([]);
  });
  it('只剩大意时，标题、原话、匹配词和消息渠道说明均不进入人物请求',()=>{
    const idx=world(day,meal);
    const lane=planLanes(idx,'聊聊码头早餐蓝莓酥',[A]).find(x=>x.actor==='Mira')!;
    expect(lane.rows[0].precision).toBe('gist');
    const s=JSON.stringify(recallMessages(lane,'秘密'));
    expect(s).toContain('仅大意');expect(s).not.toMatch(/蓝莓酥|秘密|码头|细节不另行外送/);
  });
  it('专长只延长对应类别，健忘影响普通小事',()=>{
    const specialist=adjust(2,0,{kind:'ability',profile:{ability:'specialist',specialty:'food'}});
    const other=adjust(2,0,{kind:'ability',profile:{ability:'specialist',specialty:'promise'}});
    const forget=adjust(2,0,{kind:'ability',profile:{ability:'forgetful'}});
    expect(read(world(day,meal,specialist))?.level).toBe('detail');
    expect(read(world(day,meal,other))?.level).toBe('gist');
    expect(read(world(day,meal,forget))?.level).toBe('none');
  });
  it('改天赋不会恢复既往损失，提醒不写入下回合',()=>{
    const x=world(3*day,meal,adjust(2,day,{kind:'ability',profile:{ability:'perfect'}}));
    expect(read(x)?.level).toBe('gist');
    const t=world(840,meal);
    expect(read(t)?.level).toBe('gist');
    expect(read(t,A,'o1',memoryHint('还记得早餐吗？','food',1))?.level).toBe('detail');
    expect(read(t)?.level).toBe('gist');
    expect(t.state.records).toHaveLength(1);
  });
  it('封存、错误解封、本人解封、分支隔离和撤销',()=>{
    const block=change(2,10,'block'), open=change(3,12,'release','r2');
    const locked=world(11,meal,block,open);
    expect(read(locked)?.level).toBe('blocked');
    expect(read(locked,B)?.level).toBe('detail');
    expect(read(world(13,meal,block,change(3,12,'release','bad')))?.level).toBe('blocked');
    expect(read(world(13,meal,block,open))?.level).toBe('detail');
    expect(read(world(13,meal,block))?.level).toBe('blocked');
    expect(read(world(13,meal))?.level).toBe('detail');
    expect(read(world(13,meal,change(3,12,'block',undefined,B)))?.level).toBe('detail');
  });
  it('过目不忘也受封存限制，删除或替换原证据不把更正移给同编号新事件',()=>{
    const block=change(2,2,'block',undefined,B);
    expect(read(world(3,meal,block),B)?.level).toBe('blocked');
    expect(read(world(3,event(1,'早餐换成了粥',[A,B]),block),B)?.level).toBe('detail');
    expect(world(3,block).state.occurrences.size).toBe(0);
  });
  it('保护与停止保护按生效点分段，已忘或封存时不能巩固',()=>{
    const protect=change(2,0,'protect');
    expect(read(world(day*5,meal,protect))?.level).toBe('detail');
    const aged=world(day*5,meal,protect,change(3,day,'unprotect'));
    expect(read(aged)?.level).toBe('none');
    const cmd={person:A,edit:{kind:'event',event:'o1',proof:memoryProof(aged.state.occurrences.get('o1')!),action:'reinforce'}} as const;
    expect(validMemoryEdit(aged,cmd)).toBe(false);
    expect(validMemoryEdit(world(3,meal,change(2,1,'block')),cmd)).toBe(false);
    expect(validMemoryEdit(world(3,meal),cmd)).toBe(true);
    expect(validMemoryEdit(world(3,meal),{...cmd,person:D})).toBe(false);
  });
  it.each(['没有答应接应','玩笑约定去港口','没能救下船长','如果救下他','并未承诺'])('保守分类 %s',(s)=>{
    expect(['promise','rescue']).not.toContain(memoryCategory(s));
  });
  it('地名里的未和没不否定人物的行动',()=>{
    expect(memoryCategory('未央城约好明日碰面')).toBe('promise');
    expect(memoryCategory('未来港救下船员')).toBe('rescue');
    expect(memoryCategory('没有亲口答应')).not.toBe('promise');
    expect(memoryCategory('还没有和她约好出发日期')).not.toBe('promise');
    expect(memoryCategory('取消了上周的约定')).not.toBe('promise');
    expect(memoryCategory('从未向他许诺')).not.toBe('promise');
    expect(memoryCategory('未央城与她约好出发日期')).toBe('promise');
  });
  it('不接收未来、不确定时间或假设事件',()=>{
    expect(read(world(0,event(1,'早餐',[A],1)))).toBeNull();
    expect(read(world(2,event(1,'早餐',[A],0,{undated:true})))).toBeNull();
    expect(read(world(2,{...meal,evidenceKind:'dream'}))).toBeNull();
  });
});

describe('证据的时效和边界',()=>{
  const packet=(index:WorldIndex,ids:string[],present:string[],forNpcMindPlan=false)=>{
    const retrieval=retrieve(index,{refs:[],claims:[],freeText:[],sceneEntityIds:[],causalSeedEntityIds:[],checkpointTick:index.state.clock.lo});
    ids.forEach(id=>retrieval.occurrences.set(id,new Set(['mentioned'])));
    return buildPacket({pack,index,retrieval,checkpointTick:index.state.clock.lo,origin:null,sceneLabel:'码头',
      playerScope:['还记得早餐和银塔接应的约定吗？'],present,forNpcMindPlan,
      plan:null,forced:false,stagedNotes:[],opportunities:[],budgetChars:200000,horizon:0}).text;
  };
  it('个人心声不读取另一人的秘密，知情范围收紧时不补出整条原文',()=>{
    const secret=event(4,'暗门口令紫罗兰',[B],4,{visibility:{mode:'secret',knower_ids:[B]}});
    const idx=world(day,meal,p,secret);
    expect(packet(idx,['o1','o4'],[A,B],true)).not.toMatch(/蓝莓酥|紫罗兰|细节不另行外送/);
    expect(packet(idx,['o1'],[B],true)).toContain('蓝莓酥');
    const sealed=world(30,meal,change(2,1,'block'));
    expect(packet(sealed,['o1'],[A],true)).not.toContain('蓝莓酥');
    expect(packet(sealed,['o1'],[A])).toContain('这段已封存');
  });
  it('后来人和被提起的人不自动成为见证人，撤回证据后不再有提示',()=>{
    const idx=world(10,p);
    const s=memoryForScene(idx,10,[A,D],'银塔接应约定').guide([],false,false);
    expect(s).toContain('Mira·记得');
    expect(s).not.toContain('老李');
    expect(memoryForScene(world(10),10,[A],'银塔接应约定').guide([],false,false)).toBe('');
    expect(read(world(10,event(1,'银塔会面',[A,B],0,{visibility:{mode:'public',knower_ids:[B]}})))).toBeNull();
  });
  it('多人心里话不能从上一楼原文绕过封存或知情人限制',()=>{
    const raw='有人在码头点了蓝莓早餐';
    expect(memoryForScene(world(20,meal),20,[A,B],'').previousText('m1',raw)).toBe(raw);
    expect(memoryForScene(world(20,meal),20,[A,B,D],'').previousText('m1',raw)).toBe('');
    expect(memoryForScene(world(20,meal,change(2,10,'block')),20,[A],'').previousText('m1',raw)).toBe('');
    const dm=event(4,'私信',[A],1,{channel:'direct_message',visibility:{mode:'restricted',knower_ids:[A]}});
    expect(memoryForScene(world(20,dm),20,[A,D],'').previousText('m4','私信原话')).toBe('');
  });
  it('缺少知情依据时不按演员表给人补记忆',()=>{
    const eventWithoutWitness=event(1,'两人接应',[A,B],1,{visibility:{mode:'restricted',knower_ids:[]}});
    expect(read(world(12,eventWithoutWitness),A)).toBeNull();
    const idx=world(30,meal);
    expect(memoryForScene(idx,30,[A,B,D],'').safeForGroup(idx.state.occurrences.get('o1')!)).toBe(false);
  });
  it('甲乙的私下约定，丙在场不能进入共同回忆',()=>{
    const pair=event(1,'约好银塔见面',[A,B],0,{visibility:{mode:'restricted',knower_ids:[A,B]}});
    const idx=world(4,pair);
    const shared=retrieve(idx,{refs:[],claims:[],freeText:[],sceneEntityIds:[],presentIds:[A,B,D],causalSeedEntityIds:[],checkpointTick:4});
    expect(shared.sharedOnly?.size||0).toBe(0);
    expect(packet(idx,['o1'],[A,B,D],true)).not.toContain('约好银塔见面');
  });
  it.each([
    ['已完成银塔接应',A,'o3',true],
    ['已完成银塔接应',D,'o3',false],
    ['已完成银塔接应',A,'o2',false],
    ['已完成仓库送药',A,'o3',false],
    ['尚未完成银塔接应',A,'o3',false],
    ['是否已经完成银塔接应？',A,'o3',false],
    ['可能已经完成银塔接应',A,'o3',false],
  ] as const)('核对后续 %s %s %s',(title,who,link,done)=>{
    const idx=world(day,p,event(4,title,[who],6,{causes:[link]}));
    const t=memoryForScene(idx,day,[A,B],'银塔接应的约定').guide(['o3'],false,false);
    expect(t.includes('勿重派')).toBe(done);
    expect(t).not.toContain('阿岚·记得，知道后续结果');
    if (done) expect(t).toContain('Mira·记得，知道后续结果');
  });
});

async function fixture(){
  const x=makeEngine();
  await x.engine.bind(JSON.stringify(ordinary(demoRaw())),{startTick:tick(2,8,0),mode:'new'});
  await x.engine.reconcile('init',{allowModel:true});
  x.model.on('evaluate',null,{present:[A],scene_entities:[A,'harbor']});
  x.host.addUser('我在码头等人。');
  x.model.on('gear',null,(input:any)=>({updates:[{entity_id:input.targets.find((t:any)=>t.role==='player').entity_id,
    carried:['终端','蓝皮书']}]}));
  x.model.draft('Mira 抵达码头。你随身带着终端、蓝皮书。');
  expect(await x.engine.runOperation('normal')).toBe(true);
  await x.engine.setSpoilers(true);
  x.model.calls.length=0;
  return x;
}
const cmd={person:A,edit:{kind:'ability',profile:{ability:'perfect'}}} as const;
describe('存档、旧更正和隔离',()=>{
  it('保留先前手改，不加公开事件，不调用模型，撤销只撤本条',async()=>{
    const {engine:e,model}=await fixture();
    await e.correctByHand([{entityId:e.current!.index.playerId!,predicate:'carried',text:'终端、护照'}]);
    const before=structuredClone(e.campaign()!.manualRecords);
    const size=e.current!.index.state.occurrences.size;
    const orig=e.current!.replay;
    const id=await e.adjustMemory(orig,cmd);
    expect(e.current!.index.state.occurrences.size).toBe(size);
    expect(actorMemory(e.current!.index).profile(A).ability).toBe('perfect');
    const saved=e.campaign()!.manualRecords!.at(-1)!;
    expect(saved.afterContentHash).toBe(orig.applied.at(-1)!.interp.contentHash);
    expect(saved.afterVariantId).toBe(orig.applied.at(-1)!.interp.variantId);
    await expect(e.adjustMemory(orig,cmd)).rejects.toThrow();
    await e.undoCorrection(id);
    expect(e.campaign()!.manualRecords).toEqual(before);
    expect(actorMemory(e.current!.index).profile(A).ability).toBe('ordinary');
    expect(model.calls).toHaveLength(0);
  });
  it.each(['not_sent','failed','dispatched_unknown','readback_mismatch'] as const)('保存未成功 %s',async fault=>{
    const {engine:e,host,model}=await fixture();
    const c=e.campaign()!;
    const before=structuredClone(c.manualRecords);
    host.saveVerifiedFault=fault;
    await expect(e.adjustMemory(e.current!.replay,cmd)).rejects.toThrow();
    if(fault==='not_sent'||fault==='failed'){
      expect(c.manualRecords).toEqual(before);
      expect(actorMemory(e.current!.index).profile(A).ability).toBe('ordinary');
    } else expect(c.recoveryState.status).toBe('unsaved');
    expect(model.calls).toHaveLength(0);
  });
  it('切换候选回复使绑定的更正休眠，切回原文才恢复，消息内容不变',async()=>{
    const {engine:e,host,model}=await fixture();
    const at=host.chat.length-1;
    const saved=host.chat[at].text;
    await e.adjustMemory(e.current!.replay,cmd);
    model.draft('Mira 去了船舱。');
    expect(await e.runOperation('swipe')).toBe(true);
    expect(actorMemory(e.current!.index).profile(A).ability).toBe('ordinary');
    const calls=model.calls.length;
    host.selectSwipe(at,0);
    await e.reconcile('test_select',{allowModel:false});
    expect(host.chat[at].text).toBe(saved);
    expect(actorMemory(e.current!.index).profile(A).ability).toBe('perfect');
    expect(model.calls).toHaveLength(calls);
  });
  it('读者页、换楼和盲玩不能直接写入记忆',async()=>{
    const {engine:e,host,model}=await fixture();
    host.writer=false;
    await expect(e.adjustMemory(e.current!.replay,cmd)).rejects.toThrow();
    host.writer=true;
    await e.setSpoilers(false);
    await expect(e.adjustMemory(e.current!.replay,cmd)).rejects.toThrow();
    await e.setSpoilers(true);
    host.addUser('新的一楼');
    await expect(e.adjustMemory(e.current!.replay,cmd)).rejects.toThrow();
    expect(model.calls).toHaveLength(0);
  });
});
