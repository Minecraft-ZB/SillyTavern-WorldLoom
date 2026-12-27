import {buildWorldbookBaseline,diffWorldbookBaseline,entryCompositeKey,sha256,
  type WorldbookBaseline,type WorldbookRawEntryInput,type WorldbookDiff} from '../../core';
import type {Unit} from './atlas-source';
import type {Cache} from './atlas-pipeline';
import type {loadMountedLoreEntries} from './lore-manager';

export type MountedBooks=Awaited<ReturnType<typeof loadMountedLoreEntries>>;

export function mountedEntries(books:MountedBooks):WorldbookRawEntryInput[]{
  return books.items.map(r=>({book:r.book,uid:r.uid,title:r.sourceTitle??r.title,
    content:r.content,keys:r.keys,enabled:!r.sourceDisabled}));
}

export function ambiguous(rows:readonly WorldbookRawEntryInput[]){
  return new Set(rows.map(r=>entryCompositeKey(r.book,r.uid))).size!==rows.length;
}

// Never turn a partial read, a duplicate source id or a truncated snapshot into a new reference.
export function mountedBaseline(b:MountedBooks|undefined,profileId:string){
  if(!b || b.errors.length)return;
  const entries=mountedEntries(b),books=b.books.map(x=>x.name);
  if(ambiguous(entries))return;
  const base=buildWorldbookBaseline({profileId,books,entries,includeDisabled:false,extractInitVar:false});
  if(base.profileId!==profileId||base.entries.length!==entries.length||base.books.length!==books.length)return;
  return base;
}

export function matchingEntries(a:WorldbookBaseline,b:WorldbookBaseline){
  if(a.profileId!==b.profileId || a.books.length!==b.books.length || a.entries.length!==b.entries.length)return false;
  const books=new Set(a.books);
  const byKey=new Map(a.entries.map(e=>[entryCompositeKey(e.book,e.uid),e]));
  return b.books.every(book=>books.has(book)) && b.entries.every(e=>{
    const old=byKey.get(entryCompositeKey(e.book,e.uid));
    return old?.contentHash===e.contentHash && old.enabled===e.enabled;
  });
}

export function compareBooks(base:WorldbookBaseline|undefined,rows:WorldbookRawEntryInput[],
    books:string[],errors:string[],currentActiveUnitHashes?:string[]){
  // Older mounted snapshots used a shortened display title (or #uid) for an untitled entry.
  const old=new Map(base?.entries.map(e=>[entryCompositeKey(e.book,e.uid),e]));
  const entries=rows.map(r=>{
    const prev=old.get(entryCompositeKey(r.book,r.uid));
    return prev && !r.title && prev.title==='#'+r.uid ? {...r,title:prev.title}:r;
  });
  // Keep the book list for missing-book warnings. Compare switches only for
  // books actually selected, preserving swap detection for the readable ones.
  const selected=new Set([...books,...rows.map(r=>r.book)]);
  return diffWorldbookBaseline(base && {...base,includeDisabled:false,entries:base.entries.filter(e=>selected.has(e.book))},entries,{
    currentBooks:books,unreadableBooks:errors,currentActiveUnitHashes,
  });
}

export function changeRows(diff:WorldbookDiff){
  const absent=new Set(diff.missingBooks);
  const result=[
    ...diff.addedOrEnabled.map(x=>({what:x.base?'重新启用':'新增',item:x})),
    ...diff.modified.map(x=>({what:x.base?.title!==x.current?.title?'标题有变':'内容或关键词有变',item:x})),
    ...diff.disabledOrRemoved.filter(x=>!absent.has(x.book))
      .map(x=>({what:x.current?'停用':'移除',item:x})),
  ];
  return result;
}

export function changeSummary(diff:WorldbookDiff){
  const counts=new Map<string,number>();
  for(const {what} of changeRows(diff))counts.set(what,1+(counts.get(what)??0));
  if(diff.missingBooks.length)counts.set('未选中或未挂载的书',diff.missingBooks.length);
  if(diff.unreadableBooks.length)counts.set('未读到的书',diff.unreadableBooks.length);
  return [...counts].map(([k,n])=>k+' '+n).join(' · ')||'启用条目没有内容变化';
}

export function scanStamp(rows:WorldbookRawEntryInput[],books:string[],options:unknown){
  return sha256(JSON.stringify([books,options,rows.map(r=>[r.book,String(r.uid),r.title,r.keys,r.enabled,r.content,r.unitHashes])]));
}

export function planBookDelta(diff:WorldbookDiff,all:Unit[],scope:Unit[],cache:Cache,blocked:(h:string)=>boolean){
  const changed=[...diff.addedOrEnabled,...diff.modified];
  const ids=new Set(changed.map(x=>x.key));
  const previous=new Set(diff.modified.flatMap(x=>x.base?.unitHashes??[]));
  const kept=new Set(diff.unchanged.map(x=>x.key));
  const picked=new Set(scope.map(u=>u.hash));
  const touched=new Set<string>();
  const deltaUnits:Unit[]=[],unapprovedDelta:Unit[]=[],ready:Unit[]=[];
  let cached=0,conflicts=0,missing=0,outside=0,ignored=0;
  for(const u of all){
    const keys=u.refs.map(r=>entryCompositeKey(r.book,r.uid));
    const targets=keys.filter(k=>ids.has(k));
    for(const k of targets)touched.add(k);
    const stable=keys.some(k=>kept.has(k));
    // A disabled entry may be present when the user scanned extra sources.
    // Never re-send one of those via the incremental action.
    if(!targets.length&&!stable)continue;
    if(!picked.has(u.hash)){outside++;continue;}
    if(blocked(u.hash)){conflicts++;continue;}
    const b=cache[u.hash];
    if(b?.omitted||b?.deleted){ignored++;continue;}
    if(b?.reviewed){
      if(!b.approved)unapprovedDelta.push(u);
      else {ready.push(u);if(targets.length)cached++;}
    }else if(!targets.length || stable || previous.has(u.hash)){
      // Unchanged chunks with missing local data cannot be rebuilt silently.
      missing++;
    }else deltaUnits.push(u);
  }
  const noSource=changed.filter(x=>!touched.has(x.key)).length;
  return {deltaUnits,unapprovedDelta,ready,cached,conflicts,missing,outside,ignored,noSource};
}
