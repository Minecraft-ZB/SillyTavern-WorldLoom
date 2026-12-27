import {sha256,baselineForProfile,type WorldbookBaseline} from '../../core';
import {assertTarget,materialLock,readMaterial,token,writeVerified,type Target} from './material-store';

export interface LinkScope {key:string; card:string; stamp:string}
export interface MaterialLink extends LinkScope {
  hash:string;
  revision:string;
  at:number;
  books?:string;
  snapshot?:string;
}
export const linkIndex='canon-material-links-v1.json';
const digest=/^[a-f0-9]{64}$/;
// Names are only labels. Card identity is based on the host file key plus a
// separate snapshot of its definition, never the currently selected greeting.
export function linkScope(owner:string,card:string,profile:string,definition:unknown):LinkScope|undefined {
  if(!owner || !card || !profile)return;
  return {key:sha256(JSON.stringify([owner,card,profile])),card:sha256(JSON.stringify([owner,card])),
    stamp:sha256(JSON.stringify(definition??null))};
}
export async function readLinks(t:Target):Promise<MaterialLink[]> {
  const data=await readMaterial(t,linkIndex) as {owner:string;version:number;links:MaterialLink[]}|undefined;
  if(data===undefined)return [];
  if(data.version!==1 || data.owner!==t.owner || !Array.isArray(data.links) ||
     !data.links.every(l=>l && [l.key,l.card,l.stamp,l.hash].every(v=>typeof v==='string' && digest.test(v))
       && typeof l.revision==='string' && /^[a-f0-9]{24}$/.test(l.revision) && Number.isFinite(l.at)
       && (l.snapshot===undefined||typeof l.snapshot==='string' && digest.test(l.snapshot))
       && (l.books===undefined||typeof l.books==='string' && digest.test(l.books))) ||
     new Set(data.links.map(l=>l.key)).size!==data.links.length)
    throw Error('无法确认资料归属清单，请检查账号和文件。');
  return data.links;
}
export function membership(links:MaterialLink[],scope:LinkScope|undefined,hash:string){
  const matches=links.filter(l=>l.hash===hash);
  const here=matches.find(l=>l.key===scope?.key && l.card===scope.card);
  if(here)return here.stamp===scope?.stamp?'here':'changed';
  if(matches.some(l=>l.card===scope?.card))return 'otherProfile';
  return matches.length?'otherCard':'unknown';
}
const snapshotFile=(id:string)=>'canon-book-'+id+'.json';
export async function readSnapshot(t:Target,link:MaterialLink,profile:string){
  if(!link.snapshot || !link.books)return;
  const raw=await readMaterial(t,snapshotFile(link.snapshot)) as
    {owner:string;key:string;books:string;hash:string;baseline:WorldbookBaseline}|undefined;
  if(!raw||raw.owner!==t.owner||raw.key!==link.key||raw.books!==link.books||raw.hash!==link.hash||
     sha256(JSON.stringify(raw))!==link.snapshot)return;
  return baselineForProfile(raw.baseline,profile);
}
export async function setLink(t:Target,scope:LinkScope,expected:string|undefined,hash?:string,books?:string,baseline?:WorldbookBaseline) {
  if(![scope.key,scope.card,scope.stamp,hash,books].every(v=>v===undefined || digest.test(v)))throw Error('请核对资料包。');
  return materialLock(t,linkIndex,async()=>{
    const links=await readLinks(t);
    const old=links.find(l=>l.key===scope.key);
    if(old?.revision!==expected)throw Error('资料归属已经变化，请重新打开核对。');
    if(!old && !hash)return links;
    const next=links.filter(l=>l.key!==scope.key);
    if(hash){
      let snapshot:string|undefined;
      if(books && baseline){
        const clean=baselineForProfile(baseline,baseline.profileId);
        if(!clean || clean.entries.length!==baseline.entries.length)throw Error('逐条记录不完整，未更新关联。');
        const data={owner:t.owner,key:scope.key,books,hash,baseline:clean};
        snapshot=sha256(JSON.stringify(data));
        if(old?.snapshot!==snapshot || !await readSnapshot(t,old,baseline.profileId))await writeVerified(t,snapshotFile(snapshot),data);
        const latest=await readLinks(t);
        if(JSON.stringify(latest)!==JSON.stringify(links))throw Error('资料归属已经变化，请重新打开核对。');
      }
      next.push({...scope,hash,books,snapshot,at:Date.now(),revision:token()});
    }
    assertTarget(t);
    await writeVerified(t,linkIndex,{version:1,owner:t.owner,links:next});
    return next;
  });
}
