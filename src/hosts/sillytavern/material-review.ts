import {sha256,type WorldbookBaseline} from '../../core';
import {ctx} from './st';
import {changeSummary,compareBooks,mountedBaseline,mountedEntries} from './book-delta';
import {baseCardKey,cardKey,activeWorldProfileId} from './atlas-source';
import {account} from './world-files';
import {loadMountedLoreEntries} from './lore-manager';
import {listLibrary,probeLibraryFile} from './library';
import {assertTarget,type Target} from './material-store';
import {linkScope,readLinks,readSnapshot,setLink,membership,type MaterialLink} from './material-links';
import {isUserFileStoreAvailable} from './user-file-store';

type Books=Awaited<ReturnType<typeof loadMountedLoreEntries>>;
export function scopeNow(){
  const c=ctx(),ch=c.characters?.[c.characterId],data=ch?.data??{};
  return linkScope(account(),baseCardKey(),cardKey(),[
    ch?.create_date, ch?.name, data.character_version, data.description??ch?.description,
    data.personality??ch?.personality, data.scenario??ch?.scenario, data.first_mes??ch?.first_mes,
    data.alternate_greetings??ch?.alternate_greetings, data.system_prompt, data.post_history_instructions,
  ]);
}
export const sameScope=(s:ReturnType<typeof scopeNow>)=>{
  const now=scopeNow();
  return !!s && s.key===now?.key && s.stamp===now.stamp;
};
export function materialTarget(current:()=>boolean):Target{
  const scope=scopeNow();
  return {owner:account(),server:isUserFileStoreAvailable(),current:()=>sameScope(scope)&&current()};
}
export function booksDigest(b?:Books){
  if(!b || b.errors.length || b.card!==cardKey())return undefined;
  return sha256(JSON.stringify([b.books.map(x=>[x.role,x.name]),
    b.items.map(x=>[x.book,x.uid,x.title,x.sourceDisabled,x.constant,x.keys,x.content])]));
}

const how={
  here:'已关联本卡本世界',changed:'角色卡有变化，请核对',otherCard:'已关联其他角色卡',
  otherProfile:'同卡的其他世界',unknown:'归属待确认',
};
export type MaterialReview={
  scope:string; stamp:string; links:MaterialLink[]; selected?:string;
  issue?:string; changed?:boolean; previous?:string;
};
export function linkLabel(view:MaterialReview|undefined,hash:string,scope=scopeNow()){
  if(!scope || scope.key!==view?.scope || scope.stamp!==view.stamp)return '尚未核对归属';
  const relation=membership(view.links,scope,hash);
  if(relation==='here' && view.issue)return '已关联 · 需要复核';
  return how[relation];
}
export async function inspectLinks(t:Target,checkFile:boolean,verifiedHash?:string):Promise<MaterialReview>{
  const scope=scopeNow();
  if(!scope)throw Error('无法确定当前角色卡。');
  const result:MaterialReview={scope:scope.key,stamp:scope.stamp,links:[]};
  try{
    result.links=await readLinks(t);
    const chosen=result.links.find(x=>x.key===scope.key);
    if(!chosen)return result;
    if(membership(result.links,scope,chosen.hash)!=='here'){
      result.issue='角色卡资料有变动，请先重新核对归属。';return result;
    }
    const entry=listLibrary().find(e=>e.hash===chosen.hash);
    if(!entry){
      result.issue='资料库找不到上次关联的版本。可以重新导入原文件，或改选一份。';
      return result;
    }
    if(!checkFile)return result;
    const matched=verifiedHash===entry.hash || (await probeLibraryFile(entry.file,entry.hash)).status==='ok';
    assertTarget(t);
    if(!matched){
      result.issue='上次资料包暂时无法核实，请在「世界资料」核对登录和原文件。关联仍保留。';
      return result;
    }
    const loaded=await loadMountedLoreEntries();
    const current=booksDigest(loaded);
    assertTarget(t);
    if(!current || !chosen.books){
      result.issue='世界书暂时无法比较，请在「世界资料」手动核对。';return result;
    }
    if(current!==chosen.books){
      const base=await readSnapshot(t,chosen,activeWorldProfileId()).catch(()=>undefined);
      assertTarget(t);
      result.previous=chosen.hash;
      result.issue=base
        ? changeSummary(compareBooks(base,mountedEntries(loaded),loaded.books.map(b=>b.name),loaded.errors))+'。预览免费，确认解析才可能计费。'
        :'旧关联没有可用的逐条记录，无法确定改了哪条。请先核对资料，不能把整本当新增。';
      result.changed=true;return result;
    }
    result.selected=chosen.hash;
  }catch{
    result.issue='归属暂时无法核对，请检查登录和网络。不会自动认领资料。';
  }
  return result;
}

export async function linkedBooks(t:Target,profile:string,expectedPack?:string):Promise<{
  baseline?:WorldbookBaseline; revision:string; hash:string; books?:string;
}|undefined>{
  const scope=scopeNow();
  if(!scope || activeWorldProfileId()!==profile)return;
  const links=await readLinks(t);
  const link=links.find(l=>l.key===scope.key);
  if(!link || (expectedPack && link.hash!==expectedPack))return;
  if(link.card!==scope.card || link.stamp!==scope.stamp)throw Error('角色卡已变化，请先重新核对资料归属。');
  if(!expectedPack){
    const entry=listLibrary().find(e=>e.hash===link.hash);
    if(!entry || (await probeLibraryFile(entry.file,link.hash)).status!=='ok')
      throw Error('关联的资料包暂时无法核实，请先到世界资料核对。');
  }
  const baseline=await readSnapshot(t,link,profile);
  assertTarget(t);
  return {baseline,revision:link.revision,hash:link.hash,books:link.books};
}
// Upload and settings persistence are separate in Luker. Never publish the new
// recommendation while the library index still only exists in a debounced save.
export async function confirmCatalog(t:Target,hash:string,file:string){
  const check=()=>{
    assertTarget(t);
    if(!listLibrary().some(e=>e.hash===hash && e.file===file))
      throw Error('资料库目录已经变化，请到「世界资料」核对。原推荐保留。');
  };
  check();
  const host=ctx();
  if(typeof host.saveSettings!=='function')return false;
  const result=await host.saveSettings();
  check();
  if(result?.ok===false)throw Error('新版文件已上传，但酒馆没有保存目录。原推荐保留，请检查连接后重试另存。');
  return result?.ok===true;
}

export async function rememberBinding(t:Target,hash:string,books:Books|null,previous?:string){
  const scope=scopeNow();
  if(!scope || !listLibrary().some(e=>e.hash===hash))return false;
  const digest=booksDigest(books??undefined);
  if(!digest)return false;
  await setLink(t,scope,previous,hash,digest,mountedBaseline(books??undefined,activeWorldProfileId()));
  return true;
}
