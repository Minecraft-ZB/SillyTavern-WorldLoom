import {beforeEach,afterEach,describe,expect,it,vi} from 'vitest';
import {emptyWorld} from '../../src/hosts/sillytavern/world-draft';
import {account,legacyDrafts,worldStudioDraftFileName} from '../../src/hosts/sillytavern/world-files';
import {draftIndex,draftRows,draftScope,editTicket,fits,newTicket,readDraft,saveDraft,type Shelf} from '../../src/hosts/sillytavern/draft-shelf';
import {linkIndex,linkScope,membership,readLinks,setLink} from '../../src/hosts/sillytavern/material-links';
import {cardKey} from '../../src/hosts/sillytavern/atlas-source';
import {booksDigest,scopeNow} from '../../src/hosts/sillytavern/material-review';
import {setUserFileTransportForTests,type UserFileTransport} from '../../src/hosts/sillytavern/user-file-store';

let handle:string, live:boolean, s:Shelf;
const files=new Map<string,string>();
const ctx={characterId:0,characters:[{avatar:'first.png',name:'同名',data:{description:'晨光'}}],chat:[{mes:'你好'}]};
const store:UserFileTransport={
  readText:async k=>files.get(k)??null,
  writeText:async(k,t)=>{files.set(k,t);},
  deleteFile:async k=>{files.delete(k);},
};
const doc=(name:string)=>{ const d=emptyWorld();d.world.title=name;return d; };
const shelf=(card='c1',chat='A'):Shelf=>({owner:account(),...draftScope(account(),card,chat),server:true,current:()=>live});
const first=()=>saveDraft(s,newTicket(s,'chat','项目甲'),doc('同名'));
const json=(name:string)=>JSON.parse(files.get(name)!);
const hash='a'.repeat(64), hash2='b'.repeat(64);
const scope=(card='A',world='1',stamp='旧')=>linkScope(account(),card,world,stamp)!;
beforeEach(()=>{
  handle='lab';live=true;files.clear();ctx.characters[0].avatar='first.png';ctx.characters[0].data.description='晨光';
  vi.stubGlobal('SillyTavern',{ getContext:()=>({...ctx,currentUser:{handle}}) });
  setUserFileTransportForTests(store);
  s=shelf();
});
afterEach(()=>{setUserFileTransportForTests(undefined);vi.unstubAllGlobals();});
describe('M30.3 independent editable drafts',()=>{
  it('keeps two projects and two same-named works even on concurrent creation',async()=>{
    const [a,b,c]=await Promise.all([first(),first(),saveDraft(s,newTicket(s,'account','项目乙'),doc('同名'))]);
    const rows=await draftRows(shelf());
    expect(new Set(rows.map(x=>x.id)).size).toBe(3);
    expect(rows).toEqual(expect.arrayContaining([a,b,c]));
    expect(rows.filter(x=>x.project==='项目甲')).toHaveLength(2);
    expect((await readDraft(s,a)).world.pack_id).not.toBe((await readDraft(s,b)).world.pack_id);
    expect(files.has(worldStudioDraftFileName())).toBe(false);
  });
  it('allows explicit copies across chats, never an in-place save',async()=>{
    const a=await first(), other=shelf('c1','B');
    expect(()=>editTicket(other,a)).toThrow(/副本/);
    const copy=await saveDraft(other,newTicket(other,'chat','乙'),await readDraft(other,a));
    expect(copy.id).not.toBe(a.id);expect(copy.scope).not.toBe(a.scope);
    await expect(saveDraft(other,editTicket(s,a),doc('改变'))).rejects.toThrow(/归属/);
    expect((await readDraft(s,a)).world.title).toBe('同名');
    expect(fits(shelf('c2','A'),a)).toBe(false);
    expect(fits(other,newTicket(s,'profile',''))).toBe(true);
    expect(fits(shelf('c2','A'),newTicket(s,'profile',''))).toBe(false);
    expect(fits(shelf('',''),newTicket(s,'account',''))).toBe(true);
    expect(()=>newTicket(shelf('c1',''),'chat','')).toThrow();
  });
  it('serializes competing editors, rejects the stale revision and retains the winner',async()=>{
    const a=await first();
    const both=await Promise.allSettled(['新甲','新乙'].map(title=>saveDraft(s,editTicket(s,a),doc(title))));
    expect(both.filter(x=>x.status==='fulfilled')).toHaveLength(1);
    expect(both.filter(x=>x.status==='rejected')).toHaveLength(1);
    await expect(readDraft(s,a)).rejects.toThrow(/其他页面/);
    const [latest]=await draftRows(s);
    expect((await readDraft(s,latest)).world.title).toBe(latest.title);
    expect(latest.file).not.toBe(a.file);
  });
  it('retains the previous checkpoint if the next draft file is truncated',async()=>{
    const old=await first();
    setUserFileTransportForTests({...store,writeText:async k=>{files.set(k,'{}');}});
    await expect(saveDraft(s,editTicket(s,old),doc('新书'))).rejects.toThrow(/读回不一致/);
    expect((await readDraft(s,old)).world.title).toBe('同名');
  });
  it('recovers a lost index acknowledgement for the exact writer and content only',async()=>{
    const t=newTicket(s,'chat','甲'),d=doc('雪');
    setUserFileTransportForTests({...store,writeText:async(k,t)=>{
      files.set(k,t);if(k===draftIndex)throw Error('lost response');
    }});
    await expect(saveDraft(s,t,d)).rejects.toThrow(/未确认/);
    setUserFileTransportForTests(store);
    const [row]=await draftRows(s);
    expect(await saveDraft(s,t,d)).toEqual(row);
    await expect(saveDraft(s,t,doc('改'))).rejects.toThrow(/其他页面/);
    await expect(saveDraft(s,{...t,writer:'f'.repeat(24)},d)).rejects.toThrow(/其他页面/);
    expect(await draftRows(s)).toEqual([row]);
  });
  it('bounds the number of large checkpoint files per writer',async()=>{
    const t=newTicket(s,'chat','项目');
    for(let i=0;i<8;i++)t.base=await saveDraft(s,t,doc(String(i)));
    expect(files.size).toBe(3);
    expect((await readDraft(s,t.base!)).world.title).toBe('7');
  });
  it('refuses files replaced under a valid name',async()=>{
    const row=await first(),body=json(row.file);body.draft.world.title='冒名';
    files.set(row.file,JSON.stringify(body));
    await expect(readDraft(s,row)).rejects.toThrow(/不符/);
  });
  it.each(['<html>login</html>','null','[]','{}','{','{"version":3,"rows":[]}'])('never replaces an unverified index %s',async text=>{
    files.set(draftIndex,text);
    await expect(first()).rejects.toThrow();
    expect(Array.from(files.values())).toEqual([text]);
  });
  it('refuses duplicate IDs and filenames that do not belong to the draft',async()=>{
    const a=await first(),index=json(draftIndex);
    for(const rows of [[a,a],[{...a,file:'canon-pack-other.json'}],[{...a,events:-1}]]){
      files.set(draftIndex,JSON.stringify({...index,rows}));
      await expect(draftRows(s)).rejects.toThrow();
    }
  });
  it('does not publish an index after switching chats or accounts during the data write',async()=>{
    setUserFileTransportForTests({...store,writeText:async(k,t)=>{files.set(k,t);live=false;}});
    await expect(first()).rejects.toThrow();
    expect(files.has(draftIndex)).toBe(false);
    live=true;
    setUserFileTransportForTests({...store,readText:async()=>{handle='other';return null;}});
    await expect(first()).rejects.toThrow();
    expect(files.has(draftIndex)).toBe(false);
    await expect(draftRows(s)).rejects.toThrow();
  });
  it('keeps legacy drafts read-only and skips foreign ones',async()=>{
    const legacy=worldStudioDraftFileName();
    const original=JSON.stringify({version:1,owner:account(),draft:doc('旧')});files.set(legacy,original);
    const {items}=await legacyDrafts(account());
    await saveDraft(s,newTicket(s,'profile','旧'),items[0].draft);
    expect(files.get(legacy)).toBe(original);
    handle='other';
    expect((await legacyDrafts(account())).items).toHaveLength(0);
    await expect(draftRows(shelf())).rejects.toThrow(/账号/);
  });
});

describe('M30.3 explicit associations',()=>{
  it('does not infer an owner by name, hash, account or another profile',async()=>{
    const origin=scope();
    expect(membership([],origin,hash)).toBe('unknown');
    await setLink(s,origin,undefined,hash,hash2);
    const found=await readLinks(shelf());
    expect(membership(found,scope(),hash)).toBe('here');
    expect(membership(found,scope('A','1','更新'),hash)).toBe('changed');
    expect(membership(found,scope('A','2'),hash)).toBe('otherProfile');
    expect(membership(found,scope('B'),hash)).toBe('otherCard');
    expect(membership(found,scope(),hash2)).toBe('unknown');
    expect(linkScope(account(),'','1',{})).toBeUndefined();
    handle='other';
    expect(scope().key).not.toBe(origin.key);
    await expect(readLinks(shelf())).rejects.toThrow();
  });
  it('retains multiple confirmed uses of the same pack and only unlinks the chosen one',async()=>{
    await setLink(s,scope(),undefined,hash,hash2);
    const both=await setLink(s,scope('A','2'),undefined,hash,hash2);
    const left=await setLink(s,scope(),both[0].revision);
    expect(left).toEqual([both[1]]);
    expect(membership(left,scope(),hash)).toBe('otherProfile');
    expect(membership(left,scope('A','2'),hash)).toBe('here');
  });
  it('requires the displayed revision when replacing, removing, or racing a first association',async()=>{
    const [a]=await setLink(s,scope(),undefined,hash);
    await expect(setLink(s,scope(),undefined,hash2)).rejects.toThrow(/变化/);
    const [b]=await setLink(s,scope(),a.revision,hash2);
    await expect(setLink(s,scope(),a.revision)).rejects.toThrow(/变化/);
    expect(await readLinks(s)).toEqual([b]);
  });
  it('stops on invalid receipts, storage errors, and unavailable accounts',async()=>{
    files.set(linkIndex,'{"links":[]}');
    await expect(setLink(s,scope(),undefined,hash)).rejects.toThrow();
    files.clear();
    setUserFileTransportForTests({...store,readText:async()=>{throw Error('no login');}});
    await expect(setLink(s,scope(),undefined,hash)).rejects.toThrow();
    setUserFileTransportForTests(null);
    await expect(readLinks(s)).rejects.toThrow();
    expect(files.size).toBe(0);
  });
  it('does not key by selected greeting or chat, rejects a different avatar with the same title',()=>{
    const base=scopeNow()!;
    ctx.chat[0].mes='另一条开场';
    expect(scopeNow()).toEqual(base);
    ctx.characters[0].data.description='内容更新';
    expect(scopeNow()?.stamp).not.toBe(base.stamp);
    expect(scopeNow()?.key).toBe(base.key);
    ctx.characters[0].avatar='other.png';
    expect(scopeNow()?.key).not.toBe(base.key);
  });
  it('detects edited content and switches even with identical book name and row count',()=>{
    type Books=NonNullable<Parameters<typeof booksDigest>[0]>;
    const entry={book:'甲',uid:1,title:'港口',keys:['灯'],content:'亮',sourceDisabled:false,constant:false};
    const b={card:cardKey(),books:[{name:'甲',role:'内嵌'}],items:[entry],errors:[]} as unknown as Books;
    const before=booksDigest(b);
    expect(before).toHaveLength(64);
    for(const patch of [{content:'灭'},{sourceDisabled:true},{constant:true},{keys:['其他']},{title:'岛屿'}]){
      expect(booksDigest({...b,items:[{...b.items[0],...patch}]})).not.toBe(before);
    }
    expect(booksDigest({...b,errors:['甲']})).toBeUndefined();
    expect(booksDigest({...b,card:'c2'})).toBeUndefined();
  });
});
