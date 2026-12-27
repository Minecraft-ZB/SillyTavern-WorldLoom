import {newId,sha256} from '../../core';
import {cardKey} from './atlas-source';
import {account,hasIndexedDb,localRecord} from './world-files';
import type {StHost} from './st';
import {phaseText,workTitle,requestLabels,type WorkSnapshot,type Counts} from './task-progress';

export function taskSpace(host:StHost){
  const campaign=host.getCampaign?.(), owner=account();
  return owner?sha256(JSON.stringify([owner,host.chatId(),cardKey(),campaign?.sessionId,campaign?.branchId])):'';
}
type Controls={
  valid:()=>boolean;
  snapshot:()=>WorkSnapshot;
  toggle:()=>void;
  stop:()=>void;
  open:()=>void;
};
type Receipt={id:string;value:WorkSnapshot};
type PageTask=Controls & {id:string;space:string;active:boolean;save:()=>void};
const slots=new Map<'atlas'|'studio',PageTask>();
const key=(space:string,tool:string)=>'last-work-v1:'+space+':'+tool;
const executing=(p:WorkSnapshot)=>['running','pausing','paused','stopping'].includes(p.phase);
function warn(ev:BeforeUnloadEvent){
  if(![...slots.values()].some(task=>task.active))return;
  ev.preventDefault();ev.returnValue=true;
}
export function ticketList(space:string){
  return [...slots.values()].filter(t=>t.space===space && t.valid())
    .sort((a,b)=>Number(b.active)-Number(a.active)||b.snapshot().started-a.snapshot().started);
}
export function pageBusy(){
  return [...slots.values()].some(t=>t.active);
}
export function taskAttention(){
  return [...slots.values()].some(t=>t.valid()&&(t.active||t.snapshot().phase==='saving'));
}
export function registerPageTask(tool:'atlas'|'studio',host:StHost,controls:Controls){
  const space=taskSpace(host), owner=account(),id=newId('run');
  let previous='',staleTimer:ReturnType<typeof setInterval>|undefined,tail=Promise.resolve();
  // Receipts are for display only. Never resume through the receipt or infer
  // permission from it. WorkSteps and the original workflow own all writes.
  const save=()=>{
    if(!space||!hasIndexedDb()||!controls.valid())return;
    const value=controls.snapshot();
    const text=JSON.stringify(value);
    if(text===previous)return;
    previous=text;
    tail=tail.then(async()=>{
      if(owner!==account())return;
      await localRecord<Receipt>(owner,key(space,tool),'write',{id,value},
        old=>!old||old.id===id||old.value.started<value.started);
    }).catch(()=>{previous='';});
  };
  const entry={...controls,id,space,active:true,save};
  slots.set(tool,entry);
  window.addEventListener('beforeunload',warn);
  staleTimer=setInterval(()=>{
    if(!controls.valid()){controls.stop();clearInterval(staleTimer);return;}
    save();
  },1200);
  save();
  return {
    save,
    finish(){
      clearInterval(staleTimer);entry.active=false;save();
      if(!pageBusy())window.removeEventListener('beforeunload',warn);
    },
    dispose(){
      if(slots.get(tool)===entry)slots.delete(tool);
    },
  };
}
export type PageHandle=ReturnType<typeof registerPageTask>;
export function readReceipt(row?:Receipt){
  const t=row?.value;
  if(!t||typeof t.kind!=='string'||typeof t.phase!=='string'||!Object.hasOwn(workTitle,t.kind)||!Object.hasOwn(phaseText,t.phase)||!t.states)return;
  if(t.synthStage!==undefined&&!['characters','orgs','relations','combat'].includes(t.synthStage))return;
  if(t.totalBatches!==undefined&&(!Number.isSafeInteger(t.totalBatches)||t.totalBatches<(t.batches??0)))return;
  if(t.synthStage!==undefined&&(t.kind!=='synthesis'||!t.totalBatches))return;
  const counts=[t.started,t.totalBatches??0,t.batches??0,t.limit,t.total,t.done,t.failed,t.saved,t.reused,t.retries,t.sent,t.unknown,t.reported,t.estimated];
  if(!counts.every(n=>Number.isSafeInteger(n)&&n>=0)||![t.actual,t.estimate].every(n=>Number.isFinite(n)&&n>=0)
    || t.sent!==t.unknown+t.reported+t.estimated || t.done>t.total)return;
  const states:Counts={};
  for(const k of Object.keys(requestLabels) as (keyof Counts)[]){
    const n=t.states[k];
    if(n!==undefined && Number.isSafeInteger(n)&&n>0)states[k]=n;
  }
  if(executing(t)||states.pending){
    if(states.pending){
      states.dispatched_outcome_unknown=(states.dispatched_outcome_unknown??0)+states.pending;
      delete states.pending;
    }
    return {...t,states,phase:'interrupted' as const};
  }
  return {...t,states};
}
export async function pageHistory(space:string){
  const owner=account();
  if(!space||!owner||!hasIndexedDb())return [];
  const rows=await Promise.all(['studio','atlas'].map(async tool=>{
    try{return readReceipt(await localRecord<Receipt>(owner,key(space,tool),'read'));}catch{return;}
  }));
  return rows.filter((x):x is WorkSnapshot=>!!x);
}
