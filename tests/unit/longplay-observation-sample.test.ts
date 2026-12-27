// Experimental only. No production imports this file. The speaker, turn and
// action are stipulated observations; this does not claim to extract them from prose.
import {describe,it,expect} from 'vitest';
import {mergeAddress} from '../../src/core/domain/address';
import {actorMemory,WorldIndex} from '../../src/core';
import {reduce} from '../../src/core/domain/reducer';
import type {LedgerRecord,AddressForm} from '../../src/core/domain/types';
import {demoRaw,ordinary,load} from './helpers';

const pack=load(ordinary(demoRaw()));
type Sample = {n:number; by:string; scene:'public'|'private'; wearer:string;
  kind:'choose'|'decline'|'address'|'drop'; value:string};
function sample(n:number,kind:Sample['kind'],value:string,scene:Sample['scene']='public',by='mira',wearer='visitor'):Sample {
  return {n,scene,by,kind,value,wearer};
}
function observation(s:Sample): LedgerRecord {
  const time={lo:s.n*20,hi:s.n*20,precision:'minute' as const};
  const visibility={mode:s.scene==='public'?'public' as const:'restricted' as const,knower_ids:[s.by]};
  return {sequence:s.n,recordId:'r'+s.n,branchId:'sample',commitId:'c'+s.n,storyTime:time,
    kind:'world_event',sourceRefs:[{messageId:'m'+s.n,variantId:'s',contentHash:'v'+s.n,spans:[]}],
    evidenceKind:'direct',visibility,summary:s.kind,factsSetOrUnset:[],eventOccurrenceIds:['o'+s.n],
    occurrences:[{occurrenceId:'o'+s.n,title:s.value,account:s.value,actors:[s.by],affected:[],locations:[],
      visibility,time,origin:'gm',channel:'in_person',outcome:[],causes:[],refPhrases:[]}]};
}
function candidate(rows:Sample[],observer:string,scene:Sample['scene']='public',wearer='visitor',now=240) {
  const order=[...new Map(rows.map(r=>[r.n,r])).values()].sort((a,b)=>a.n-b.n);
  const index=new WorldIndex(pack,reduce(pack,order.map(observation)));
  const view=actorMemory(index,now);
  const trace=new Map<string,number[]>(), counter:number[]=[];
  let address:AddressForm[]=[],lastPick:string|undefined;
  for (const row of order) {
    const event=index.state.occurrences.get('o'+row.n)!;
    if (row.wearer!==wearer || row.scene!==scene || view.read(observer,event)?.level!=='detail') continue;
    if (row.kind==='choose') {
      trace.set(row.value,[...(trace.get(row.value)||[]),row.n]);lastPick=row.value;
    } else if (row.kind==='decline') {
      trace.delete(row.value);counter.push(row.n);
      if (lastPick===row.value) lastPick=undefined;
    } else if (row.by===observer) {
      address=mergeAddress(address,[{term:row.value,use:row.kind==='drop'?'dropped':'sometimes',when:row.scene}]);
    }
  }
  const evidence=lastPick ? trace.get(lastPick)! : [];
  return {suggestion:evidence.length>=2 ? '顺手备一份'+lastPick : undefined,
    address:address.map(a=>a.term),evidence,counter,observer,now};
}

describe('新05 / 续14 · 合成小样，不改变实际对话',()=>{
  const tea=[sample(1,'choose','无糖茶'),sample(2,'choose','无糖茶')];
  it('两次亲眼看见才能产生备选动作，旁人和另一个分支不跟着猜',()=>{
    expect(candidate(tea,'mira')).toMatchObject({suggestion:'顺手备一份无糖茶',evidence:[1,2]});
    expect(candidate(tea,'unseen').suggestion).toBeUndefined();
    expect(candidate([tea[0],tea[0]],'mira').suggestion).toBeUndefined();
    expect(candidate(tea.slice(1),'mira').suggestion).toBeUndefined();
    expect(candidate(tea,'mira','public','visitor',50000).suggestion).toBeUndefined();
  });
  it('改口后停止，不凭一句话反向建立习惯，删去反例按本分支证据还原',()=>{
    const revised=[...tea,sample(3,'decline','无糖茶'),sample(4,'choose','温水')];
    expect(candidate(revised,'mira')).toMatchObject({suggestion:undefined,counter:[3]});
    expect(candidate([...revised,sample(5,'choose','温水')],'mira').suggestion).toBe('顺手备一份温水');
    expect(candidate(tea,'mira').suggestion).toBe('顺手备一份无糖茶');
  });
  it('公开和私下称呼分开，换身份不继承，明确停用才撤回旧称',()=>{
    const seen=[sample(1,'address','顾问'),sample(2,'address','小林','private')];
    const stopped=[...seen,sample(3,'drop','小林','private')];
    expect(candidate(stopped,'mira').address).toEqual(['顾问']);
    expect(candidate(seen,'mira','private').address).toEqual(['小林']);
    expect(candidate(stopped,'mira','private').address).toEqual([]);
    expect(candidate(seen,'mira','private','another').address).toEqual([]);
    expect(candidate(seen,'unseen').address).toEqual([]);
  });
});
