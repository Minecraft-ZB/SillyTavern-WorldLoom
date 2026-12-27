import {beforeEach,afterEach,describe,expect,it,vi} from 'vitest';
import {buildWorldbookBaseline,type WorldbookRawEntryInput as Entry} from '../../src/core';
import {changeRows,changeSummary,compareBooks,mountedBaseline,matchingEntries,planBookDelta,scanStamp,type MountedBooks} from '../../src/hosts/sillytavern/book-delta';
import type {Unit} from '../../src/hosts/sillytavern/atlas-source';
import type {Cache} from '../../src/hosts/sillytavern/atlas-pipeline';
import {confirmCatalog} from '../../src/hosts/sillytavern/material-review';
import {openingTip,collectCheckupItems,type CheckupItem} from '../../src/hosts/sillytavern/checkup-ui';
import {account} from '../../src/hosts/sillytavern/world-files';
import {linkIndex,linkScope,readLinks,readSnapshot,setLink} from '../../src/hosts/sillytavern/material-links';
import {setUserFileTransportForTests} from '../../src/hosts/sillytavern/user-file-store';

const entry=(uid:number,fields:Partial<Entry>={}):Entry=>({
  uid,book:'图志',enabled:true,title:'港口'+uid,content:'仓库有一箱货物。'+uid,keys:['海','船'],...fields,
});
const books=['图志'];
const base=(entries:Entry[])=>buildWorldbookBaseline({books,entries,includeDisabled:false,extractInitVar:false});
const compared=(before:Entry[],after:Entry[])=>compareBooks(base(before),after,books,[]);
const a='a'.repeat(64),b='b'.repeat(64),c='c'.repeat(64);
const unit=(hash:string,...ids:number[])=>({hash,refs:ids.map(uid=>({book:books[0],uid:String(uid)}))}) as Unit;
const pending={reviewed:true,approved:false},ok={reviewed:true,approved:true};
const disabled={enabled:false};
const modified=entry(1,{content:'全新正文。'});
function plan(before:Entry[],after:Entry[],all:Unit[],cache:Record<string,unknown>={},scope=all,stop=''){
  return planBookDelta(compared(before,after),all,scope,cache as Cache,h=>h===stop);
}

describe('M30.3 book comparison',()=>{
  it('distinguishes all enabled changes without reporting edits to disabled content',()=>{
    const before=[entry(1),entry(2),entry(3,disabled),entry(4),entry(5),entry(6),entry(7,disabled)];
    const now=[modified,entry(2,{title:'新标题'}),entry(3),entry(4,disabled),entry(6),entry(7,{...disabled,content:'略'}),entry(8)];
    const diff=compared(before,now);
    expect(changeRows(diff).map(x=>x.what)).toEqual(['重新启用','新增','内容或关键词有变','标题有变','停用','移除']);
    expect(diff.unchanged).toHaveLength(1);expect(diff.stillDisabledCount).toBe(1);
    expect(changeSummary(diff)).not.toMatch(/仓库|新标题|全新正文/);
  });
  it('normalizes key order, duplicate keys and CRLF but detects keyword-only edits',()=>{
    expect(compared([entry(1,{content:'a\r\nb'})],[entry(1,{keys:['船','海','船'],content:'a\nb'})]).changeCount).toBe(0);
    expect(compared([entry(1)],[entry(1,{keys:['海']})]).modified).toHaveLength(1);
  });
  it('preserves old untitled fallback, never groups different books by uid alone',()=>{
    expect(compared([entry(1,{title:'#1'})],[entry(1,{title:''})]).changeCount).toBe(0);
    expect(compared([entry(1)],[entry(1,{book:'乙'})]).modified).toHaveLength(0);
  });
  it('does not label missing or unreadable books as deleted or bill the whole book with no baseline',()=>{
    const old=base([entry(1)]);
    expect(changeSummary(compareBooks(old,[],[],[]))).toBe('未选中或未挂载的书 1');
    expect(compareBooks(old,[],[],[]).disabledOrRemoved).toEqual([]);
    expect(changeSummary(compareBooks(old,[],[],books))).toBe('未读到的书 1');
    expect(compareBooks(undefined,[entry(1)],books,[]).changeCount).toBe(0);
  });
  it('retains large-change protection on a readable book even if another is absent',()=>{
    const active=Array.from({length:8},(_,i)=>entry(i));
    const baseline=buildWorldbookBaseline({books:[...books,'乙'],entries:[...active,entry(8,{book:'乙'})],includeDisabled:false,extractInitVar:false});
    const diff=compareBooks(baseline,active.map(r=>({...r,enabled:false})),books,[]);
    expect(diff.missingBooks).toEqual(['乙']);
    expect(diff.disabledOrRemoved).toHaveLength(8);expect(diff.suspectedWorldSwap).toBe(true);
  });
  it('refuses duplicate identifiers, partial reads, invalid profiles and unrepresentable books',()=>{
    const mounted=(items:Entry[],errors:string[]=[],name='图志')=>({items,errors,books:[{name}]}) as unknown as MountedBooks;
    expect(mountedBaseline(mounted([entry(1),entry(1)]),'default')).toBeUndefined();
    expect(mountedBaseline(mounted([entry(1)],['读不到']),'default')).toBeUndefined();
    expect(mountedBaseline(mounted([entry(1)]),'')).toBeUndefined();
    expect(mountedBaseline(mounted([entry(1)],[],'很'.repeat(500)),'default')).toBeUndefined();
    expect(mountedBaseline(mounted([entry(1)]),'default')?.entries).toHaveLength(1);
  });
  it('requires the same full source selection to associate a candidate, independent of order or cached segment ids',()=>{
    const ref=base([entry(1),entry(2)]);
    expect(matchingEntries(ref,base([entry(2),entry(1,{unitHashes:[a]})]))).toBe(true);
    for(const other of [base([modified,entry(2)]),base([entry(1)]),base([entry(1),entry(2,disabled)]),
      {...ref,profileId:'另一档'},{...ref,books:['其他']}])expect(matchingEntries(ref,other)).toBe(false);
  });
  it('invalidates a preview on any source, range, split or preprocessing change',()=>{
    const key=scanStamp([entry(1)],books,{});
    expect(new Set([key,scanStamp([modified],books,{}),scanStamp([entry(1)],[],{}),
      scanStamp([entry(1,{unitHashes:[a]})],books,{}),scanStamp([entry(1)],books,{includeDisabled:true})]).size).toBe(5);
  });
});
describe('M30.3 changed-only selection',()=>{
  it('limits work to new or changed enabled segments, never tops up an unchanged cache miss',()=>{
    const result=plan([entry(1),entry(2),entry(3),entry(4)],[modified,entry(2),entry(3,disabled),entry(5)],
      [unit(a,1),unit(b,2),unit('off',3),unit('old',4),unit(c,5)]);
    expect(result.deltaUnits.map(x=>x.hash)).toEqual([a,c]);
    expect(result.missing).toBe(1);
  });
  it('skips unchanged pieces of long entries and units shared with stable sources',()=>{
    const result=plan([entry(1,{unitHashes:[a]}),entry(2)],[modified,entry(2)],[unit(a,1),unit(b,1,2),unit(c,1)]);
    expect(result.deltaUnits).toEqual([unit(c,1)]);
    expect(result.missing).toBe(2);
  });
  it('reuses confirmed work, routes pending review and keeps review-only remainders separate',()=>{
    const result=plan([entry(1),entry(2)],[modified,entry(2),entry(3),entry(4)],
      [unit(a,1),unit(b,2),unit(c,3),unit('d',4)],{[a]:ok,[b]:ok,[c]:pending,d:{reviewed:false}});
    expect(result.deltaUnits).toEqual([unit('d',4)]);
    expect(result.ready).toEqual([unit(a,1),unit(b,2)]);
    expect(result.cached).toBe(1);expect(result.unapprovedDelta).toEqual([unit(c,3)]);
  });
  it('prevents incomplete replacement when excluded, conflicting, filtered or unprocessable',()=>{
    const all=[unit(a,1),unit(b,2),unit(c,3),unit('d',4)];
    const result=plan([entry(1)],[modified,entry(2),entry(3),entry(4),entry(5)],all,
      {[a]:{omitted:true},[b]:{deleted:true},[c]:ok},all.slice(0,3),c);
    expect(result).toMatchObject({noSource:1,ignored:2,outside:1,conflicts:1,deltaUnits:[],ready:[]});
  });
  it('handles re-enabling and disabling without charging for known results',()=>{
    const result=plan([entry(1),entry(2,disabled)],[entry(1,disabled),entry(2)],[unit(a,1),unit(b,2)],{[a]:ok,[b]:ok});
    expect(result.ready).toEqual([unit(b,2)]);expect(result.deltaUnits).toEqual([]);
  });
});
describe('M30.3 version receipts',()=>{
  const files=new Map<string,string>();
  let user='lab',damaged=false;
  const target=()=>({owner:account(),server:true,current:()=>true});
  const scope=()=>linkScope(account(),'卡','default','内容')!;
  const old=base([entry(1)]);
  beforeEach(()=>{
    user='lab';damaged=false;files.clear();
    vi.stubGlobal('SillyTavern',{getContext:()=>({currentUser:{handle:user}})});
    setUserFileTransportForTests({readText:async k=>files.get(k)??null,deleteFile:async k=>{files.delete(k);},
      writeText:async(k,v)=>{files.set(k,damaged&&k.startsWith('canon-book-')?'{}':v);}});
  });
  afterEach(()=>{setUserFileTransportForTests(undefined);vi.unstubAllGlobals();});
  it('records titles and checksums, excludes source text and keys, checks owner, pack and profile',async()=>{
    const t=target(),[row]=await setLink(t,scope(),undefined,a,b,old);
    expect(row.snapshot).toMatch(/^[a-f0-9]{64}$/);
    expect([...files.values()].join('')).not.toMatch(/仓库|货物|船/);
    expect(await readSnapshot(t,row,'default')).toEqual(old);
    expect(await readSnapshot(t,row,'wrong')).toBeUndefined();
    expect(await readSnapshot(t,{...row,hash:c},'default')).toBeUndefined();
    expect(await readSnapshot(t,{...row,key:c},'default')).toBeUndefined();
    expect(await readSnapshot(t,{...row,books:c},'default')).toBeUndefined();
    user='other';await expect(readSnapshot(t,row,'default')).rejects.toThrow();
  });
  it('accepts legacy associations with no receipt and preserves the old link on failed readback',async()=>{
    const t=target(),s=scope(),[row]=await setLink(t,s,undefined,a,b);
    expect(await readSnapshot(t,row,'default')).toBeUndefined();
    const previous=files.get(linkIndex);
    damaged=true;await expect(setLink(t,s,row.revision,c,b,old)).rejects.toThrow();
    expect(files.get(linkIndex)).toBe(previous);
    expect(await readLinks(t)).toEqual([row]);
  });
  it('waits for the directory save before recommendation and rechecks the current target',async()=>{
    const file='synthetic.json',t=target();
    const settings={library:[{hash:a,file}]};
    const saveSettings=vi.fn(async()=>({ok:true}));
    const host={extensionSettings:{canonEngine:settings},currentUser:{handle:user},saveSettings};
    vi.stubGlobal('SillyTavern',{getContext:()=>host});
    expect(await confirmCatalog(t,a,file)).toBe(true);
    saveSettings.mockResolvedValueOnce({ok:false});
    await expect(confirmCatalog(t,a,file)).rejects.toThrow(/目录/);
    vi.stubGlobal('SillyTavern',{getContext:()=>({...host,saveSettings:undefined})});
    expect(await confirmCatalog(t,a,file)).toBe(false);
    vi.stubGlobal('SillyTavern',{getContext:()=>host});
    saveSettings.mockImplementationOnce(async()=>{settings.library=[];return {ok:true};});
    await expect(confirmCatalog(t,a,file)).rejects.toThrow(/目录/);
    await expect(confirmCatalog(t,a,file)).rejects.toThrow(/目录/);
    expect(saveSettings).toHaveBeenCalledTimes(3);
  });
  it('recreates a missing receipt on explicit confirmation even if content has not changed',async()=>{
    const t=target(),s=scope(),[row]=await setLink(t,s,undefined,a,b,old);
    files.delete('canon-book-'+row.snapshot+'.json');
    const [updated]=await setLink(t,s,row.revision,a,b,old);
    expect(await readSnapshot(t,updated,'default')).toEqual(old);
  });
  it('does not trust a damaged or missing receipt or a stale writer',async()=>{
    const t=target(),s=scope(),[row]=await setLink(t,s,undefined,a,b,old);
    const name='canon-book-'+row.snapshot+'.json';
    files.set(name,files.get(name)!.replace('港口','别处'));
    expect(await readSnapshot(t,row,'default')).toBeUndefined();
    files.delete(name);
    expect(await readSnapshot(t,row,'default')).toBeUndefined();
    await expect(setLink(t,s,undefined,c,b,old)).rejects.toThrow();
    expect(await readLinks(t)).toEqual([row]);
  });
});
describe('M30.3 one-line post-bind guidance',()=>{
  const check=(id:CheckupItem['id'],severity:CheckupItem['severity'])=>({id,severity,title:'秘密地点',detail:'剧透'}) as CheckupItem;
  it('distinguishes failed reads from deletions and hides original book names in blind guidance',()=>{
    const old=base([entry(1)]);
    const drift=(missing:boolean)=>collectCheckupItems({promptMode:'guided',blind:true,hasStructuredTags:false,extraWrapperTags:[],
      playerBound:true,hasStatusFields:false,bridgeConfigured:true,loreRows:[],
      worldbookDiff:compareBooks(old,[],[],missing?[]:books)}).find(x=>x.id==='worldbook_drift')!;
    expect(drift(false).title).toContain('没读全');
    expect(drift(true).detail).toContain('未挂载');
    expect(drift(true).detail).not.toContain(books[0]);
    expect(drift(true).detail).not.toContain('停用/移除 1');
  });
  it('stays quiet when clear, avoids false success when sources were unreadable',()=>{
    expect(openingTip([check('worldbook_drift','ok')])).toBe('');
    expect(openingTip([],true)).toMatch(/未读全/);
  });
  it('uses generic labels, one priority and a count, never names or suggestions',()=>{
    expect(openingTip([check('player_identity','info'),check('worldbook_drift','warn'),check('prompt_mode','ok')])).toBe('核对世界书等 2 项');
    expect(openingTip([check('player_identity','warn')])).toBe('核对玩家身份');
  });
});
