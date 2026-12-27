import {sha256, type CampaignData} from '../../core';

type Identity = Pick<CampaignData,'sessionId'|'branchId'>;
type Account = { currentUser?: { handle?: string } | null; accountsEnabled?: boolean };
export function localAccount(context: Account | undefined): string {
  const handle=context?.currentUser?.handle;
  return typeof handle==='string'&&handle.trim() ? sha256(handle) : context?.accountsEnabled===false ? 'single' : '';
}

/** A filename locates the chat for writing. It must not name local memory. */
export function localCampaignScopeKey(account:string,avatar:string,c?:Identity|null):string {
  if (![account,avatar,c?.sessionId,c?.branchId].every(v=>typeof v==='string'&&v.trim())) return '';
  return sha256(JSON.stringify(['wl-owner-v1',account,avatar,c!.sessionId,c!.branchId]));
}

export type MoveKind = 'copy'|'rename'|'unknown';
const stem=(s:string)=>s.replace(/\.jsonl$/i,'');
export function classifyFileList(list:unknown,previous:string,current:string): MoveKind {
  if(!previous||!current||!list||typeof list!=='object') return 'unknown';
  const rows=Object.values(list);
  if(!rows.length||rows.some(row=>typeof row?.file_name!=='string'||!row.file_name.trim()))return 'unknown';
  const names=new Set(rows.map(row=>stem(row.file_name)));
  if(!names.has(stem(current)))return 'unknown';
  if(stem(previous)===stem(current))return 'rename';
  return names.has(stem(previous))?'copy':'rename';
}
