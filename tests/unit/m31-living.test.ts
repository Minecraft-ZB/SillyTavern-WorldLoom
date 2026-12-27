import { describe,it,expect,vi } from 'vitest';
import { makeEngine, tick,D } from './fake';
import { demoRaw } from './helpers';

const pulse={op:'spawn',id:'harbor-sale',stage:'escalating',topic_label:'码头拍卖',entity_ids:['council'],place_ids:['harbor'],
  secret_truth:'议会正在准备拍卖会。',circle_scoped:null,public_open:null,expires_time:D(5,12)};
async function session() {
  const x=makeEngine({livingWorldMode:'manual'});
  await x.engine.bind(JSON.stringify(demoRaw()),{startTick:tick(1,8),mode:'new'});
  await x.engine.reconcile('start',{allowModel:true});
  let active=true;
  Object.assign(x.model,{captureLivingRead:()=>()=>{if(!active)throw Error('changed');}});
  const go=()=>x.engine.evolveLivingWorld();
  const c=()=>x.engine.campaign()!;
  const history=()=>JSON.stringify(c().livingWorld?.batches||[]);
  return {...x,c,go,history,stop:()=>{active=false;}};
}
describe('M31 living world · never manufacture progress on an invalid tick',()=>{
  it.each([
    [pulse,pulse],[{...pulse,op:'advance'}],[{...pulse,op:'resolve',stage:'resolved'}],[{...pulse,op:'expire'}],
    [{...pulse,secret_truth:'强行拉回原著。'}],[{...pulse,expires_time:D(0,3)}],[{...pulse,expires_time:D(1,3)}],
    [{...pulse,entity_ids:['not-here']}],[{...pulse,place_ids:['unknown-location']}],
  ].map(pulses=>({agendas:[],pulses})))('preserves the whole previous batch on a contradictory reply %#',async out=>{
    const x=await session(), before=x.history();
    x.model.on('living_world',null,out,true);
    expect((await x.go()).ok).toBe(false);
    expect(x.history()).toBe(before);
    expect(x.model.tasks('living_world')).toHaveLength(1);
  });
  it('does not overwrite an existing topic by spawning the same key',async()=>{
    const x=await session();
    x.model.on('living_world',null,{agendas:[],pulses:[pulse]},true);
    expect(await x.go()).toMatchObject({ok:true,addedOps:1});
    const before=x.history();
    x.model.on('living_world',null,{agendas:[],pulses:[{...pulse,topic_label:'偷换成另一件事'}]},true);
    expect((await x.go()).ok).toBe(false);
    expect(x.history()).toBe(before);
  });
  it('checks the original preset and actual messages once more before saving',async()=>{
    const x=await session(),before=x.history();
    x.model.on('living_world',null,()=>{x.stop();return {agendas:[],pulses:[pulse]};},true);
    expect((await x.go()).ok).toBe(false);
    expect(x.history()).toBe(before);
  });
  it('checks changes to the conversation even at the same revision',async()=>{
    const x=await session(),before=x.history();
    x.model.on('living_world',null,()=>{x.host.addUser('Something new');return {agendas:[],pulses:[pulse]};},true);
    expect((await x.go()).ok).toBe(false);
    expect(x.history()).toBe(before);
  });
  it.each(['not_sent','readback_mismatch'] as const)('requires verified persistence for manual updates (%s)',async fault=>{
    const x=await session(),before=x.history(), save=vi.spyOn(x.host,'saveVerified');
    x.model.on('living_world',null,{agendas:[],pulses:[pulse]},true);
    x.host.saveVerifiedFault=fault;
    expect((await x.go()).ok).toBe(false);
    expect(save).toHaveBeenCalledWith(expect.objectContaining({requireFullReadback:true}));
    if(fault==='not_sent')expect(x.history()).toBe(before);
    else {
      expect(x.c().recoveryState.status).toBe('unsaved');
      expect((await x.go()).ok).toBe(false);
      expect(x.model.tasks('living_world')).toHaveLength(1);
    }
  });
});

it('keeps a valid topic on update, and does not discard it on a failed automatic tick',async()=>{
  const x=await session();
  x.model.on('living_world',null,{agendas:[],pulses:[pulse]},true);
  expect((await x.go()).ok).toBe(true);
  x.model.on('living_world',null,{agendas:[],pulses:[{...pulse,op:'advance',secret_truth:'议会继续准备。'}]},true);
  expect((await x.go()).ok).toBe(true);
  await x.engine.setLivingWorldMode('auto');
  x.host.addUser('{{time_leap:D1 09:00}}\nI rest.');
  x.model.on('living_world',null,{agendas:[],pulses:[pulse,pulse]},true);
  x.model.draft('Morning.');
  expect(await x.engine.runOperation('normal')).toBe(true);
  expect(x.c().livingWorld?.batches).toHaveLength(2);
  expect(x.model.tasks('living_world')).toHaveLength(3);
});
