import { afterEach, describe, expect, it, vi } from 'vitest';
import { CanonEngine } from '../../src/core';
import { StHost, StModel } from '../../src/hosts/sillytavern/st';
import { exportLocalFileHonest } from '../../src/hosts/sillytavern/save-safety-ui';
import { recoveryNotice } from '../../src/hosts/sillytavern/recovery-view';
import { demoRaw } from './helpers';
import { deferred, makeEngine } from './fake';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
async function sample() {
  const env = makeEngine();
  await env.engine.bind(JSON.stringify(demoRaw()), {startTick: 480, mode: 'new'});
  env.model.calls.length = 0;
  const campaign = env.engine.campaign()!;
  campaign.recoveryState = {status:'unsaved', reason:'unknown'};
  return {...env, campaign};
}

describe('M30.2 emergency text and explicit retry', () => {
  it('keeps the last reply behind system rows, the dirty player turn, and both drafts, using one identical fingerprint', async () => {
    const {engine,host,campaign} = await sample();
    host.chat.push({role:'gm',mid:'a',vid:'va',text:'本页刚收到的回复'},
      {role:'system',mid:'s',vid:'vs',text:'系统提示'},
      {role:'user',mid:'u',vid:'vu',text:'后来发的文字'});
    campaign.manifest = host.readTranscript().slice(0,3);
    const live = {unsavedEditDraft:'编辑中',unsavedDraftInput:'输入中'};
    const saved = engine.exportUnsavedEmergencyCopy(live);
    expect(saved.payload.primaryTextToRescue).toEqual('本页刚收到的回复\n\n后来发的文字\n\n编辑中\n\n输入中');
    expect(saved.unsavedFingerprint).toBe(engine.getUnsavedProtectionFingerprint(live));
    expect(saved.unsavedFingerprint).not.toBe(engine.getUnsavedProtectionFingerprint({...live,unsavedEditDraft:'改写中'}));
    host.chat.pop();
    expect(engine.exportUnsavedEmergencyCopy().payload.primaryTextToRescue).toBe('本页刚收到的回复');
  });

  it('does not stamp missing identifiers or include private alternatives without opt-in',async()=>{
    const {engine,host}=await sample();
    host.chat.push({role:'gm',text:'可见正文',vid:'',mid:'',unstamped:true});
    const rawFloors = [{floorIndex:1, role:'gm' as const, text:'可见正文', name:'A', reasoning:'私密推理', otherSwipes:['未选回复'],messageId:null,variantId:null}];
    const before = structuredClone(host.chat);
    const copy=engine.exportUnsavedEmergencyCopy({rawFloors});
    expect(copy.json).not.toMatch(/私密推理|未选回复/);
    expect(copy.unsavedFingerprint).toEqual(engine.getUnsavedProtectionFingerprint({rawFloors}));
    expect(host.chat).toEqual(before);
  });

  it('deduplicates saving, never generates on stale controls, and respects the lock',async()=>{
    const {engine,host,campaign,model}=await sample();
    const gate=deferred();
    const save=vi.spyOn(host,'save').mockImplementation(async()=>{await gate.promise;});
    host.writer=false;
    await engine.retrySaveOnly();
    expect(save).not.toHaveBeenCalled();
    host.writer=true;
    const op=engine.retrySaveOnly();
    await engine.retrySaveOnly();
    gate.resolve();
    await op;
    expect(campaign.recoveryState.status).toBe('ok');
    campaign.recoveryState={status:'error',op:'normal'};
    await engine.retrySaveOnly();
    expect(save).toHaveBeenCalledTimes(1);
    expect(model.calls).toEqual([]);
  });

  it('does not change a paused source or silently prune an orphaned correction',async()=>{
    const {engine,campaign,model,host}=await sample();
    campaign.enabled=false;
    const before=structuredClone(campaign), saves=host.saves;
    const fork=engine.prepareRecoveryCopy();
    expect(fork.enabled).toBe(false);
    expect(fork.recoveryState.status).toBe('ok');
    expect(fork.sessionId).not.toBe(campaign.sessionId);
    expect(campaign).toEqual(before);
    campaign.manualRecords=[{afterMessageId:'missing'} as any];
    expect(()=>engine.prepareRecoveryCopy()).toThrow(/手动记录/);
    expect(host.saves).toBe(saves);
    expect(model.calls).toEqual([]);
  });

  it('only confirms an exact local readback in the emergency flow',async()=>{
    const write=vi.fn();
    let data='abc';
    vi.stubGlobal('window',{showSaveFilePicker:async()=>({
      createWritable:async()=>({write, close:async()=>{}}),
      getFile:async()=>({text:async()=>data}),
    })});
    const run=()=>exportLocalFileHonest('saved.json','abc',{requireReadback:true});
    expect((await run()).status).toBe('verified_written');
    data='axc';
    expect((await run()).status).toBe('failed');
  });
  it('keeps healthy and paused chats quiet, and only offers save-only for an eligible writer',()=>{
    for (const paused of [false,true]) {
      expect(recoveryNotice(false,true,false,paused,false)).toBeNull();
      expect(recoveryNotice(true,false,true,paused,false)?.what).toContain('服务器');
      expect(recoveryNotice(true,false,false,paused,false)?.what).toContain('写入权');
      expect(recoveryNotice(true,true,false,paused,true)?.canSave).toBe(false);
      expect(recoveryNotice(true,true,false,paused,false)?.canSave).toBe(true);
    }
  });
});

// Verify the adapter at its network boundary, including failures after dispatch.
async function sandbox() {
  const {campaign} = await sample();
  const ctx = {
    characterId:0, characters:[{name:'A',avatar:'actor.png',chat:'chat-1'}], groupId:null,
    getCurrentChatId:()=> 'chat-1', getRequestHeaders:()=>({}), saveChat:vi.fn(), saveChatConditional:vi.fn(),
    chatMetadata:{integrity:'old',canonEngine:campaign},
    chat:[{name:'A',mes:'两句话',swipes:['两句话','未选择'],is_user:false,extra:{canonEngine:{mid:'m',vid:'v'}}}],
  };
  vi.stubGlobal('SillyTavern',{getContext:()=>ctx});
  const host=new StHost(new StModel()), engine=new CanonEngine(host);
  host.writerCheck=()=>true;
  host.trackChatVersion(host.writerKey());
  const pin=host.captureTarget();
  const writes:any[]=[];
  const original=structuredClone([{chat_metadata:ctx.chatMetadata},...ctx.chat]);
  const control = {allowed:true, ok:true, corrupt:false, unexpected:false, afterList:()=>{}, duringSave:()=>{}};
  const calls:string[]=[];
  vi.stubGlobal('fetch',vi.fn(async(url:string,init:RequestInit)=>{
    const data=JSON.parse(String(init.body));
    calls.push(url);
    if(url==='/api/characters/chats'){
      control.afterList();
      return control.ok ? Response.json([{file_name:'chat-1.jsonl'}]) : new Response(null,{status:500});
    }
    if(url==='/api/chats/save'){
      writes.push(data);
      control.duringSave();
      return Response.json({ok:true});
    }
    if(url==='/api/chats/get'){
      if(data.file_name==='chat-1') return Response.json(original);
      const rows=structuredClone(writes[0].chat);
      if(control.corrupt) rows[1].swipes[1]='误改动';
      if(control.unexpected) rows[0].chat_metadata.canonEngine.revision++;
      return Response.json(rows);
    }
    throw Error(url);
  }));
  const reviewed = (await host.readServerHead(pin,true)).digest!;
  const copy=engine.prepareRecoveryCopy();
  const dispatched=vi.fn();
  const run=()=>host.createRecoveryCopy(pin,copy,{serverDigest:reviewed,current:()=>control.allowed,onDispatch:dispatched});
  return {control,ctx,host,run,copy,writes,original,calls,dispatched};
}

describe('M30.2 isolated chat-file writes',()=>{
  it('uses one fresh name and identity, never requests a write to the source, and verifies the copy before success', async()=>{
    const {run,ctx,writes,dispatched,calls}=await sandbox();
    const before=JSON.stringify([ctx.chatMetadata,ctx.chat]);
    const [ok,blocked]=await Promise.all([run(),run()]);
    expect(blocked.ok).toBe(false);
    expect(ok).toMatchObject({ok:true,newChatId:writes[0].file_name});
    expect(dispatched).toHaveBeenCalledTimes(1);
    expect(calls).toEqual(['/api/chats/get','/api/characters/chats','/api/chats/get','/api/chats/save','/api/chats/get']);
    expect(writes).toHaveLength(1);
    expect(writes[0].force).toBe(false);
    expect(writes[0].file_name).toMatch(/^世界织机副本 - [0-9a-f-]{36}$/);
    const md=writes[0].chat[0].chat_metadata;
    expect(md.integrity).toMatch(/^[0-9a-f-]{14}4[0-9a-f-]{21}$/);
    expect(md.canonEngine.integrity).toBe(md.integrity);
    expect(md.canonEngine.sessionId).not.toBe(ctx.chatMetadata.canonEngine.sessionId);
    expect(ctx.saveChat).not.toHaveBeenCalled();
    expect(ctx.saveChatConditional).not.toHaveBeenCalled();
    expect(JSON.stringify([ctx.chatMetadata,ctx.chat])).toBe(before);
  });
  it.each(['close','lock','replace','navigate','same-length','list-failed','stale-scope'])('halts before dispatch on %s', async mode=>{
    const {run,control,host,ctx,original,writes,dispatched}=await sandbox();
    control.afterList=()=>{
      if(mode==='close')control.allowed=false;
      if(mode==='lock')host.writerCheck=()=>false;
      if(mode==='replace')ctx.chatMetadata=structuredClone(ctx.chatMetadata);
      if(mode==='navigate')ctx.getCurrentChatId=()=> 'chat-2';
      if(mode==='same-length')(original[1] as any).mes='三句话';
      if(mode==='list-failed')control.ok=false;
      if(mode==='stale-scope')host.trackChatVersion(host.writerKey());
    };
    expect((await run()).ok).toBe(false);
    expect(writes).toHaveLength(0);
    expect(dispatched).not.toHaveBeenCalled();
  });
  it.each(['corrupt','unexpected'] as const)('no success and no automatic retry on %s readback',async field=>{
    const {run,control,writes}=await sandbox();
    control[field]=true;
    expect((await run()).ok).toBe(false);
    expect(writes).toHaveLength(1);
  });
  it('fails closed on an empty server transcript', async()=>{
    const {run,writes,original}=await sandbox();
    original.pop();
    await expect(run()).rejects.toThrow(/核实/);
    expect(writes).toHaveLength(0);
  });
});
