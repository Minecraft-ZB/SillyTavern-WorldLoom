import { describe, expect, it } from 'vitest';
import { makeEngine, tick } from './fake';
import { demoRaw } from './helpers';
import { aspectReader } from '../../src/core/domain/aspects';

const initial = {
  player: { name:'Ash', summary:'Signal operator' },
  affiliations:[{ name:'The Union', existing_id:'union', status:'member', role:'operator' }],
  relationships:[], knowers:[],
};
const membership = {ref:'union',status:'member',role:'operator',secrecy:'secret'};
const skill = {name:'Whistle',gist:'Passes signals',parts:[{part:'limits',text:'Short range',secret:true}]};
async function game() {
  const x = makeEngine();
  let description = 'Ash sends whistle signals for The Union.';
  x.host.persona = () => ({ name:'Ash',description });
  Object.assign(x.model,{ capturePersonaRead:()=>()=>{} });
  x.model.on('profile',null,initial);
  x.model.on('affiliations',null,{organizations:[membership]});
  x.model.on('persona_abilities',null,{abilities:[skill]});
  await x.engine.bind(JSON.stringify(demoRaw()),{startTick:tick(1,6,0),mode:'new'});
  await x.engine.reconcile('test',{allowModel:true});
  expect(x.model.tasks('profile')).toHaveLength(0);
  await x.engine.updateIdentity();
  const read=()=>{
    const c=x.engine.campaign()!;
    const id=x.engine.playerProfile()!.profile.playerId;
    return structuredClone({profiles:c.playerProfiles,manual:c.manualRecords,
      skills:aspectReader(['abilities'] as const)(x.engine.current!.index,id).abilities,
      revision:c.revision, saved:x.host.persisted});
  };
  const before=read();
  expect(before.skills?.[0]).toMatchObject({name:'Whistle',parts:[{part:'effect'},{part:'limits',visibility:{mode:'secret'}}]});
  expect(before.profiles?.[0].profile.affiliations[0]).toMatchObject({entityId:'union',secrecy:'secret'});
  description+=' His role is changing.';
  x.model.calls.length=0;
  return {...x,before,read,swap:()=>{description='Another identity';}};
}

describe('Persona trial · keep the last complete revision',()=>{
  it.each(['profile','affiliations','persona_abilities'] as const)('never publishes partial data if %s fails',async task=>{
    const x=await game();
    x.model.failTask[task]=1;
    await expect(x.engine.updateIdentity()).rejects.toThrow();
    expect(x.model.tasks(task)).toHaveLength(1);
    expect(x.model.calls.at(-1)?.task).toBe(task);
    expect(x.read()).toEqual(x.before);
  });
  it.each([{organizations:[]},{organizations:[membership,membership]},{organizations:[{...membership,ref:'council'}]}])('requires one answer per candidate %#',async({organizations})=>{
    const x=await game();
    x.model.on('affiliations',null,{organizations},true);
    await expect(x.engine.updateIdentity()).rejects.toThrow(/组织归属/);
    expect(x.model.tasks('persona_abilities')).toHaveLength(0);
    expect(x.read()).toEqual(x.before);
    // A later explicit update may reuse the good profile but never the bad verdict.
    await x.engine.updateIdentity();
    expect(x.model.tasks('affiliations')).toHaveLength(2);
    expect(x.model.tasks('profile')).toHaveLength(1);
    expect(x.engine.playerProfile()?.rev).toBe(2);
  });
  it('allows explicit absence, and preserves earlier records',async()=>{
    const x=await game();
    x.model.on('affiliations',null,{organizations:[{ref:'union',status:'none'}]});
    x.model.on('persona_abilities',null,{abilities:[]});
    await x.engine.updateIdentity();
    const now=x.read();
    expect(now.profiles).toHaveLength(2);
    expect(now.profiles![0]).toEqual(x.before.profiles![0]);
    expect(now.manual!.slice(0,x.before.manual!.length)).toEqual(x.before.manual);
    expect(now.profiles![1].profile.affiliations).toEqual([]);
    expect(now.skills).toEqual([]);
  });
  it.each(['profile','world_changes','affiliations','persona_abilities'] as const)('stops when the active Persona changes during %s',async task=>{
    const x=await game();
    x.model.taskGate[task]=async()=>x.swap();
    await expect(x.engine.updateIdentity()).rejects.toThrow(/人设已切换/);
    expect(x.model.calls.at(-1)?.task).toBe(task);
    expect(x.read()).toEqual(x.before);
  });
  it.each([
    {name:'',gist:'Sound',parts:[]}, {name:'Unknown',gist:'',parts:[{part:'cost',text:'x'}]},
  ])('does not silently drop a blank ability %#',async entry=>{
    const x=await game();
    x.model.on('persona_abilities',null,{abilities:[entry]});
    await expect(x.engine.updateIdentity()).rejects.toThrow(/能力缺少/);
    expect(x.read()).toEqual(x.before);
  });
  it('does not accept blank player names',async()=>{
    const x=await game();
    x.model.on('profile',null,{player:{name:'  '}});
    await expect(x.engine.updateIdentity()).rejects.toThrow(/缺少名称/);
    expect(x.read()).toEqual(x.before);
  });
  it('does not confuse a pack ID named own1 with a Persona-only group',async()=>{
    const x=makeEngine(), pack=demoRaw();
    const guild=pack.entities.find(e=>e.id==='union')!;
    pack.entities.push({...guild,id:'own1',name:'Signal club'});
    x.host.persona=()=>({name:'Ash',description:'Signal club member and former runner of Harbor Aid.'});
    Object.assign(x.model,{capturePersonaRead:()=>()=>{}});
    x.model.on('profile',null,{...initial,affiliations:[
      {name:'Signal club',existing_id:'own1',status:'member',role:'reader',secrecy:'secret'},
      {name:'Harbor Aid',existing_id:null,status:'former',role:'runner'},
    ]});
    x.model.on('affiliations',null,({organizations}:{organizations:{ref:string,name:string}[]})=>({
      organizations:organizations.map(o=>({ref:o.ref,status:o.name==='Signal club'?'member':'former'})),
    }));
    await x.engine.bind(JSON.stringify(pack),{startTick:tick(1,6,0),mode:'new'});
    await x.engine.updateIdentity();
    const affiliations=x.engine.playerProfile()!.profile.affiliations;
    expect(affiliations).toMatchObject([
      {entityId:'own1',name:'Signal club',role:'reader',status:'member',secrecy:'secret'},
      {name:'Harbor Aid',role:'runner',status:'former'},
    ]);
  });
  it('does not activate integration on a legacy save after an incomplete trial',async()=>{
    const x=makeEngine();
    await x.engine.bind(JSON.stringify(demoRaw()),{startTick:tick(1,6,0),mode:'new'});
    delete x.engine.campaign()!.integration;
    Object.assign(x.model,{capturePersonaRead:()=>()=>{}});
    x.model.failTask.persona_abilities=1;
    await expect(x.engine.updateIdentity()).rejects.toThrow();
    expect(x.engine.campaign()!.integration).toBeUndefined();
    expect(x.engine.playerProfile()).toBeNull();
  });
});
