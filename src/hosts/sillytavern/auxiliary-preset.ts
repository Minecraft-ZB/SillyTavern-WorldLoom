import {flashCredentialLabel} from './live-recall';
import {sha256} from '../../core';
import {applyPresetGroup,normalizeTaskPrePrompt} from './task-preset';
import type {StSettings} from './settings';

type Area='Studio'|'Workshop'|'Recall';
type Message={role:string;content:string};
type Settings=Partial<StSettings>|undefined;

// Existing "all" applies only to the old tasks. Crossing into a new area
// always requires its own opt-in and the "other" group in a scoped preset.
export function auxiliaryPreset(s:Settings,area:Area,blind=false){
  if(blind||s?.[`taskPrefix${area}`]!==true)return;
  const preset=normalizeTaskPrePrompt(s.taskPrePrompt);
  if(!preset.enabled||!preset.text.trim()||preset.scope==='selected'&&!preset.groups.includes('other'))return;
  return preset;
}
export function auxiliaryMessages(s:Settings,area:Area,messages:readonly Message[],blind=false){
  return applyPresetGroup('other',messages,auxiliaryPreset(s,area,blind));
}
export const presetIdentity=(s:Settings,area:Area,blind=false)=>
  sha256(JSON.stringify(auxiliaryPreset(s,area,blind)??null));
export const studioEnabled=(s:Settings)=>s?.taskToolStudio===true&&s.taskToolSubmit!==false;

// A new display label alone cannot identify an edited profile. Compare only a
// local digest. No preset contents, credentials or route data enter the report.
export function routeIdentity(model:string,label:string,c:any){
  if(model==='flash')return sha256(JSON.stringify([model,flashCredentialLabel(c.extensionSettings)]));
  const story=model==='story',cm=c.ConnectionManagerRequestService;
  const id=story?c.extensionSettings?.connectionManager?.selectedProfile:model.slice(8);
  let p;
  try{
    p=story?c.chatCompletionSettings:cm?.getProfile?.(id)??cm?.getSupportedProfiles?.().find((r:any)=>r.id===id);
  }catch{
    // A removed profile is an expected state. Preserve the caller's
    // "missing profile" diagnostic and never pick a different connection.
    return sha256(JSON.stringify(['missing',id]));
  }
  return sha256(JSON.stringify([label,id,story?c.mainApi:p?.api,p?.mode,p?.model,p?.chat_completion_source,
    p?.base_url,p?.['base-url'],p?.custom_url,p?.responses_url,p?.['api-url'],p?.reverse_proxy,p?.proxy,p?.['secret-id'],
    p?.preset,p?.preset_settings_openai,c.chatCompletionSettings?.preset_settings_openai]));
}
