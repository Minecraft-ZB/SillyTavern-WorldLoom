import type { EngineSettings } from './engine';
import { promptStages, validNote } from './prompt-policy';
import type { CampaignData } from './types';

// The three direct campaign fields are authoritative. Legacy values are consulted
// only where that workshop actually ran before this upgrade.
const choices = {
  narrativePacing: ['slow','episodic','chapter'],
  livingWorldMode: ['auto','manual','off'],
  hardAnchorPolicy: ['causal','strict','sandbox'],
} as const;
export type GameplayKey = keyof typeof choices;
export function isGameplayKey(key: string): key is GameplayKey { return Object.hasOwn(choices,key); }
export function gameplayChoices(key: GameplayKey): readonly string[] { return choices[key]; }
export function validGameplayValue(key: GameplayKey, value: unknown): boolean {
  return typeof value === 'string' && (choices[key] as readonly string[]).includes(value);
}
export function gameplaySource(c: CampaignData | null, key: GameplayKey, legacy: boolean) {
  const value = key === 'narrativePacing' ? c?.pacing : c?.[key];
  const old = c?.workshopSettings?.[key];
  if (validGameplayValue(key,value)) return {source:'direct',value} as const;
  if (legacy && validGameplayValue(key,old)) return {source:'legacy',value:old} as const;
  return {source:'global',value:undefined} as const;
}
export function invalidateAnchorPolicy(c: CampaignData) {
  const plan = c.activePlanId && c.planRevisions.find(p=>p.planId === c.activePlanId);
  if (plan && plan.status === 'active') plan.status = 'superseded';
  delete c.integrationCache;
  delete c.livingWorldCache;
}
export function writeGameplayValue(c: CampaignData, key: GameplayKey, value?: string): boolean {
  if (value !== undefined && !validGameplayValue(key,value)) throw Error('无效的本局玩法选项，请重新选择。');
  const field = key === 'narrativePacing' ? 'pacing' : key;
  if (c[field] === value && !Object.hasOwn(c.workshopSettings ?? {},key)) return false;
  if (value === undefined) delete c[field];
  else Object.assign(c,{[field]:value});
  if (c.workshopSettings) {
    delete c.workshopSettings[key];
    if (!Object.keys(c.workshopSettings).length) delete c.workshopSettings;
  }
  if (key === 'hardAnchorPolicy') invalidateAnchorPolicy(c);
  return true;
}

export const localRanges:Record<string,[number,number]>={
  maxOrdinaryPlanner:[1,6],maxRepairs:[0,8],taskTimeoutMs:[5000,3600000],draftTimeoutMs:[5000,3600000],
  budgetChars:[4000,600000],horizonMinutes:[1,525600],readyWindowMinutes:[1,525600],opportunityWindowMinutes:[1,525600],
  trackerWaitMs:[0,300000],combatMaxDepth:[1,10],combatFullDepth:[0,10],combatBudgetChars:[1000,120000],
  orderLookahead:[0,10],alignmentLookahead:[0,10],
};
const invalid=(msg:string):never=>{throw Error(msg);};
const show=(value:unknown)=>typeof value==='string'?value:JSON.stringify(value)??'';
const choice=(s:string,options:string[])=>options.includes(s)?s:invalid('可选值为 '+options.join('、'));
function option(DEFAULT_SETTINGS:Required<EngineSettings>,k:string,text:string):unknown{
  if(!Object.hasOwn(DEFAULT_SETTINGS,k)||k==='debug')return invalid('该设置不允许在本局更改');
  const d=DEFAULT_SETTINGS[k as keyof EngineSettings];
  if(typeof d==='boolean')return choice(text,['true','false'])==='true';
  if(typeof d==='number'){
    const [lo,hi]=localRanges[k]||[0,0],n=Number(text);
    if(!text.trim()||!Number.isSafeInteger(n)||n<lo||n>hi)return invalid(k+' 应为 '+lo+' 到 '+hi+' 的整数');
    return n;
  }
  if(k==='dangerLevel')return choice(text,['low','medium','high']);
  if(isGameplayKey(k))return choice(text,[...gameplayChoices(k)]);
  if(k==='mindSource')return choice(text,['story','separate']);
  if(k==='playerVoice'){
    const v=JSON.parse(text);
    if(!v||Object.keys(v).length!==Object.keys(d).length||!Object.keys(d).every(key=>typeof v[key]==='boolean'))return invalid('请保留全部代写开关');
    return v;
  }
  if(text.length>4000)return invalid('本局设置过长');
  return text;
}
function confirmed(c:CampaignData,k:string) {
  c.confirmedLocalKeys=[...new Set([...(Array.isArray(c.confirmedLocalKeys)?c.confirmedLocalKeys:[]),k])];
}
export function engineOverrides(DEFAULT_SETTINGS:Required<EngineSettings>,c:CampaignData|null,legacy=true){
  const result:Partial<EngineSettings>={};
  for(const [key,value] of Object.entries(c?.workshopSettings||{})){
    if(isGameplayKey(key)||(!legacy&&!(Array.isArray(c?.confirmedLocalKeys)&&c.confirmedLocalKeys.includes(key))))continue;
    try{Object.assign(result,{[key]:option(DEFAULT_SETTINGS,key,show(value))});}catch{/* invalid saved override */}
  }
  return result;
}

export const panelDefaults = {affinityTags:'',recordPanelTies:true,autoRecall:true,promptNotes:{}};
type Defaults = Required<EngineSettings>;
export function localKeys(defaults:Defaults) {
  return [...Object.keys(defaults).filter(key=>key!=='debug'),...Object.keys(panelDefaults)];
}
export function localValue(defaults:Defaults,key:string,text:string):unknown {
  switch(key){
    case 'affinityTags':
      if(text.length>400||/[<>]/.test(text))return invalid('只填写标签名称，不要带尖括号');
      return text;
    case 'autoRecall':
    case 'recordPanelTies':return choice(text,['true','false'])==='true';
    case 'promptNotes':{
      const obj=JSON.parse(text);
      if(!obj||Array.isArray(obj)||typeof obj!=='object')return invalid('请按用途填写补充');
      for(const [k,v] of Object.entries(obj)){
        if(!Object.hasOwn(promptStages,k)||typeof v!=='string'||!validNote(v))return invalid('补充限 2000 字，不能包含宏或引擎标记');
      }
      return Object.fromEntries(Object.entries(obj).filter(([,v])=>String(v).trim()));
    }
    default:return option(defaults,key,text);
  }
}
export function effectivePanel(c:CampaignData|null|undefined, legacy:boolean, defaults:{affinityTags?:string;recordPanelTies?:boolean}){
  const p=c?.workshopPanel;
  const active=(key:string)=>legacy||(Array.isArray(c?.confirmedLocalKeys)&&c.confirmedLocalKeys.includes(key));
  return {
    affinityTags:active('affinityTags')&&typeof p?.affinityTags==='string'?p.affinityTags:defaults.affinityTags??'',
    recordPanelTies:active('recordPanelTies')&&typeof p?.recordPanelTies==='boolean'?p.recordPanelTies:defaults.recordPanelTies!==false,
    autoRecall:p?.autoRecall!==false,promptNotes:p?.promptNotes??{},
  };
}
export function storedLocal(c:CampaignData,key:string){
  const old=Object.hasOwn(panelDefaults,key)?c.workshopPanel:c.workshopSettings;
  return old&&Object.hasOwn(old,key)?(old as Record<string,unknown>)[key]:undefined;
}
// A single write path for both the draft editor and verified campaign saves.
// undefined explicitly removes an override. An empty text override is valid.
export function setLocalValue(defaults:Defaults,c:CampaignData,key:string,text?:string){
  if(!localKeys(defaults).includes(key))return invalid('不能在本局修改该项');
  if(isGameplayKey(key))return writeGameplayValue(c,key,text===undefined?undefined:String(option(defaults,key,text)));
  let next=text===undefined?undefined:localValue(defaults,key,text);
  if(key==='promptNotes'&&next&&!Object.keys(next).length)next=undefined;
  const field=Object.hasOwn(panelDefaults,key)?'workshopPanel':'workshopSettings';
  const target=c[field];
  if(next===undefined){
    if(target){
      delete (target as Record<string,unknown>)[key];
      if(!Object.keys(target).length)delete c[field];
    }
    if(Array.isArray(c.confirmedLocalKeys)) {
      c.confirmedLocalKeys=c.confirmedLocalKeys.filter(k=>k!==key);
      if(!c.confirmedLocalKeys.length)delete c.confirmedLocalKeys;
    }
  }else{
    Object.assign(c[field]??={},{[key]:next});
    confirmed(c,key);
  }
}
