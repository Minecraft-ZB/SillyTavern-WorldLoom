import { describe, expect, it } from 'vitest';
import { choiceContinuityNote, withoutSuggestions } from '../../src/core/runtime/choices';
import { reconcileGear, pendingTransfer, type GearTarget } from '../../src/core/runtime/gear-evidence';
import { factAt } from '../../src/core/domain/reducer';
import { makeEngine, tick } from './fake';
import { demoRaw, ordinary } from './helpers';
import { buildPlayerGearSummary } from '../../src/hosts/sillytavern/overview-cast';

function simulate(reply: string, before = ['终端', '蓝皮书'], other = ['联络卡'],
                  mine = ['联络卡', '消毒棉', '蓝皮书', '徽章'], theirs = ['联络卡'], input = '') {
  const roster: GearTarget[] = [
    { id: 'p', names: ['阿洛'], player: true, carried: before, equipment: [] },
    { id: 'm', names: ['米拉','Mira'], player: false, carried: other, equipment: [] },
  ];
  const { lists, notes } = reconcileGear(roster, new Map([['p',{carried:mine}],['m',{carried:theirs}]]),input,reply);
  return { own: lists.get('p')!.carried, npc: lists.get('m')!.carried, notes: notes.map(x => x.kind + '/' + x.item) };
}

describe('Only selected narrative is evidence', () => {
  it.each([
    ['他问。<SeLeCTion id="menu">我接过徽章。</selection>她等着。', '他问。\n她等着。'],
    ['正文<selection>未完成', '正文'],
    ['正文<selection><options>未选</options></selection><branches>未选</branches>', '正文'],
    ['正文<selection><selection>A</selection>B</selection>', '正文'],
    ['我选择 A 并接过徽章。', '我选择 A 并接过徽章。'],
  ])('removes structured alternatives only from the analysis view %s', (text, expected) => {
    expect(withoutSuggestions(text)).toBe(expected);
  });
  it.each(['我们约好同行，我负责外围接应。','我们没有约定，今天真是顺路。','已经约好接应，还没决定是否同车。'])('retains the real premise %s', premise => {
    const note=choiceContinuityNote([premise+'<selection>放弃会合</selection>', '备用频道呢？']);
    expect(note).toContain(premise);
    expect(note).toContain('备用频道呢？');
    expect(note).not.toContain('放弃会合');
  });
  it('filters choices before clipping and excludes private reasoning', () => {
    const res = simulate('你随身带着徽章。<story_driver>米拉交给你联络卡。</story_driver><selection>' + '我放下终端。'.repeat(1800) + '</selection>');
    expect(res.own).toEqual(['终端','蓝皮书','徽章']);
    expect(res.npc).toEqual(['联络卡']);
  });
});

describe('no invented assets and no destructive list replacement', () => {
  it('an offered card is not received, even if listed for both people', () => {
    const res=simulate('米拉向你递出联络卡，你还没有接过。<selection>你接过联络卡。</selection>');
    expect(res.own).toEqual(['终端','蓝皮书']);
    expect(res.npc).toEqual(['联络卡']);
    expect(res.notes).toEqual(['offered/联络卡']);
  });
  it.each(['米拉把联络卡交给你。','你从米拉手里接过联络卡。','你接过米拉递来的联络卡。','米拉向你递出联络卡，你伸手接过。'])('completes both sides of %s', reply => {
    const res=simulate(reply);
    expect(res.npc).toEqual([]);
    expect(res.own).toEqual(['终端','蓝皮书','联络卡']);
    expect(res.notes).toEqual([]);
  });
  it('uses explicit giver even when model only echoes previous inventory', () => {
    const res=simulate('你把蓝皮书交给米拉。');
    expect(res.own).toEqual(['终端']);
    expect(res.npc).toEqual(['联络卡','蓝皮书']);
  });
  it.each(['她问：“你把蓝皮书放下了吗？”','你没有放下蓝皮书。','你想起上周放下蓝皮书的事。','你打算把蓝皮书交给米拉。','如果下雨，你把蓝皮书放在桌上。','店员把蓝皮书交给你。','你打算接过联络卡。','你没接过联络卡。','你把蓝皮书放回背包里。','米拉把自己的蓝皮书放在桌边。'])('conservatively preserves the existing items for %s', reply => {
    expect(simulate(reply).own).toEqual(['终端','蓝皮书']);
  });
  it('keeps the terminal when a book is put down, until it is picked back up', () => {
    let own=simulate('你把蓝皮书留在床边。').own;
    for (let i=0;i<30;i++) own=simulate('另一处场景，夜幕降临。',own).own;
    expect(own).toEqual(['终端']);
    expect(simulate('你重新拿起蓝皮书。',own).own).toEqual(['终端','蓝皮书']);
  });
  it('applied dressings are not permanent gear, unused supplies still can be carried', () => {
    const res=simulate('你用消毒棉按在伤口上。');
    expect(res.notes).toEqual(['care/消毒棉']);
    expect(res.own).toEqual(['终端','蓝皮书']);
    expect(simulate('你把消毒棉收进背包。').own).toContain('消毒棉');
  });
  it('distinguishes two physical copies, and will not guess an ambiguous transfer', () => {
    expect(simulate('你把蓝色手册放在桌上。',['蓝色手册','红色手册'],[],[],[]).own).toEqual(['红色手册']);
    expect(simulate('你把手册交给米拉。',['手册（蓝色）','手册（红色）'],[],[],[]).own).toHaveLength(2);
    expect(simulate('米拉把自己的手册放在桌边。',['手册'],['手册'],[],[]).own).toEqual(['手册']);
    expect(simulate('你把另一本手册放在桌上。',['手册'],[],[],[]).own).toEqual(['手册']);
    expect(simulate('你看着米拉把手册放在桌上。',['手册'],[],[],[]).own).toEqual(['手册']);
    expect(simulate('你把红色手册放在桌上。',['手册'],[],['红色手册'],[]).own).toEqual(['手册']);
  });
  it('a different object in the same sentence is not a dropped object', () => {
    expect(simulate('你握着终端把蓝皮书放在桌边。').own).toEqual(['终端']);
    expect(simulate('你收起终端，米拉接过蓝皮书。', ['终端'],[]).own).toEqual(['终端']);
  });
  it('does not lose items when a recipient list is full',()=>{
    const books=Array.from({length:20},(_,n)=>'手册'+n);
    const res=simulate('你把蓝皮书交给米拉。',['蓝皮书'],books,[],['蓝皮书']);
    expect(res.own).toEqual(['蓝皮书']);
    expect(res.npc).toEqual(books);
    expect(res.notes).toContain('unclear/蓝皮书');
  });
  it('does not promote a pending offer to a registered holder', () => {
    expect(pendingTransfer('米拉递给你联络卡')).toBe(true);
    expect(pendingTransfer('你还没接过联络卡')).toBe(true);
    expect(pendingTransfer('你从米拉手里接过联络卡')).toBe(false);
  });
});

async function fixture() {
  const raw=ordinary(demoRaw());
  const x=makeEngine();
  await x.engine.bind(JSON.stringify(raw),{startTick:tick(2,8,0),mode:'new'});
  await x.engine.reconcile('init',{allowModel:true});
  x.model.calls.length = 0;
  x.model.on('evaluate',null,{present:['mira'],scene_entities:['mira','harbor']});
  x.model.on('gear',null,(input:any)=>({updates:[{entity_id:input.targets.find((t:any)=>t.role==='player').entity_id,
    carried:['终端','蓝皮书','徽章','虚构的笔'],equipment:['匕首']}]}));
  const turn=async (body:string,user='我在码头等人。')=>{
    x.host.addUser(user);
    x.model.draft(body);
    expect(await x.engine.runOperation('normal'),x.engine.status.message).toBe(true);
  };
  const list=()=>factAt(x.engine.current!.index.state,x.engine.current!.index.playerId!,'carried').value;
  return {...x,turn,list};
}

describe('engine, manual repair and swipe replay', () => {
  it('keeps the raw text, omits offers from analysis and does not add extra calls or assets',async()=>{
    const x=await fixture();
    const reply='你随身带着终端。她问备用频道呢？<selection>你接过徽章，假装巧遇并装备匕首。</selection>';
    await x.turn(reply,'我约好同行，负责外围接应。');
    expect(x.host.chat.at(-1)?.text).toBe(reply);
    for(const task of ['discover','evaluate','gear'] as const) {
      expect(x.model.tasks(task)).toHaveLength(1);
      expect(JSON.stringify(x.model.tasks(task)[0].input)).not.toContain('假装巧遇');
    }
    expect(x.model.tasks('draft')).toHaveLength(1);
    expect(x.model.tasks('draft')[0].input.engineContext).toContain('外围接应');
    expect(x.list()).toEqual(['终端']);
    await x.turn('你把徽章收进背包。','我接过徽章。');
    expect(x.model.tasks('draft').at(-1)!.input.engineContext).not.toContain('假装巧遇');
    expect((x.list() as string[]).slice().sort()).toEqual(['终端','徽章'].sort());
    const cur=x.engine.current!;
    const summary=buildPlayerGearSummary({engine:x.engine,index:cur.index,playerId:cur.index.playerId,
      nowTick:cur.replay.state.clock.lo,replay:cur.replay,spoilers:false,bagItems:[{name:'终端',condition:'',slot:''}]});
    expect(summary.carried).toEqual(['徽章']);
    expect(summary.equipment).toEqual([]);
    expect(x.engine.campaign()!.assetJournal||[]).toEqual([]);
  });
  it('a one-line acceptance can settle the previous offer even when the reviewer omits the sender',async()=>{
    const x=await fixture();
    x.model.on('gear',null,{updates:[{entity_id:'mira',carried:['联络卡','私人物品']}]},true);
    await x.turn('Mira 手持联络卡，随身带着私人物品。Mira 向你递出联络卡。');
    x.model.on('evaluate',null,{present:[],scene_entities:['harbor']},true);
    x.model.on('gear',null,(i:any)=>({updates:[{entity_id:i.targets[0].entity_id,carried:['联络卡']}]}),true);
    await x.turn('你接过联络卡。','我接过联络卡。');
    expect(x.list()).toEqual(['联络卡']);
    expect(factAt(x.engine.current!.index.state,'mira','carried').value).toEqual(['私人物品']);
    expect(x.model.tasks('gear').at(-1)!.input.targets.map((t:any)=>t.entity_id)).not.toContain('mira');
  });
  it('preserves manual text-list corrections with exact floor binding and no provider retry',async()=>{
    const x=await fixture();
    await x.turn('你随身带着终端、蓝皮书。');
    const before=x.model.calls.length;
    const cur=x.engine.current!;
    const id=cur.index.playerId!;
    await x.engine.correctByHand([{entityId:id,predicate:'carried',text:'终端、护照'}]);
    expect((x.list() as string[]).slice().sort()).toEqual(['终端','护照'].sort());
    await expect(x.engine.removeGearItem(cur.replay,id,'carried','终端')).rejects.toThrow();
    const active=x.engine.current!.replay;
    const fix=await x.engine.removeGearItem(active,id,'carried','护照');
    expect(x.list()).toEqual(['终端']);
    expect(x.engine.campaign()!.manualRecords!.at(-1)).toMatchObject({afterVariantId:active.applied.at(-1)!.interp.variantId,afterContentHash:active.applied.at(-1)!.interp.contentHash});
    await x.engine.undoGearRemoval(x.engine.current!.replay,fix!);
    expect((x.list() as string[]).slice().sort()).toEqual(['终端','护照'].sort());
    expect(x.model.calls.length).toBe(before);
    await x.turn('你吹着口哨离开港口。');
    expect((x.list() as string[]).slice().sort()).toEqual(['终端','护照'].sort());
    expect(x.engine.campaign()!.assetJournal||[]).toEqual([]);
  });
  it.each(['not_sent','failed','dispatched_unknown','readback_mismatch'] as const)('never reports success after write outcome %s',async fault=>{
    const x=await fixture();
    await x.turn('你随身带着终端、蓝皮书。');
    const cur=x.engine.current!, c=x.engine.campaign()!;
    const count=x.model.calls.length;
    const before=c.manualRecords?.length;
    x.host.saveVerifiedFault=fault;
    await expect(x.engine.removeGearItem(cur.replay,cur.index.playerId!,'carried','终端')).rejects.toThrow();
    if (fault==='not_sent'||fault==='failed') {
      expect(x.list()).toContain('终端');
      expect(c.manualRecords?.length).toBe(before);
      expect(c.recoveryState.status).toEqual('ok');
    } else {
      expect(c.recoveryState.status).toBe('unsaved');
      await expect(x.engine.removeGearItem(x.engine.current!.replay,cur.index.playerId!,'carried','蓝皮书')).rejects.toThrow();
    }
    expect(x.model.calls.length).toEqual(count);
  });
  it('manual gear edits follow the selected variant and reappear on return',async()=>{
    const x=await fixture();
    await x.turn('你随身带着终端、蓝皮书。');
    const cur=x.engine.current!;
    await x.engine.removeGearItem(cur.replay,cur.index.playerId!,'carried','蓝皮书');
    x.model.draft('你拿起徽章。');
    expect(await x.engine.runOperation('swipe'),x.engine.status.message).toBe(true);
    expect(x.list()).toEqual(['徽章']);
    x.host.selectSwipe(x.host.chat.length-1,0);
    x.engine.sourceChanged('swipe');
    const count=x.model.calls.length;
    await x.engine.reconcile('swipe',{allowModel:false});
    expect(x.list()).toEqual(['终端']);
    expect(x.model.calls).toHaveLength(count);
  });
});
