// Display data only. No text, model names, account names or prompts in task receipts.
export interface Price {usd?:number;estimated?:boolean}
export interface Totals {sent:number;reported:number;actual:number;estimated:number;estimate:number;unknown:number}
export function priceTotals(calls:readonly Price[]):Totals{
  const t={sent:calls.length,reported:0,actual:0,estimated:0,estimate:0,unknown:0};
  for(const c of calls){
    if(c.usd==null||!Number.isFinite(c.usd)||c.usd<0)t.unknown++;
    else if(c.estimated){t.estimated++;t.estimate+=c.usd;}
    else{t.reported++;t.actual+=c.usd;}
  }
  return t;
}
const money=(usd:number)=>usd>0&&usd<0.000001?'< $0.000001':'$'+usd.toFixed(6);
export function costs(t:Totals){
  const rows:{kind:'known'|'estimate'|'unknown';text:string}[]=[];
  if(t.reported)rows.push({kind:'known',text:'已报告 '+money(t.actual)+' · '+t.reported+' 次'});
  if(t.estimated)rows.push({kind:'estimate',text:'估算 '+money(t.estimate)+' · '+t.estimated+' 次'});
  if(t.unknown)rows.push({kind:'unknown',text:'费用未知 '+t.unknown+' 次'});
  return rows;
}
export const requestLabels={
  not_sent:'未发出',confirmed_unprocessed:'明确拒绝',succeeded_valid:'已保存',
  returned_malformed_billed:'返回无效，可能计费',dispatched_outcome_unknown:'结果待核实，可能计费',
  cancelled_in_flight:'中止接收，可能计费',backup_fallback_pending:'切换备用连接',
  pending:'等待回执',returned:'已返回，待保存',
} as const;
export type RequestState=keyof typeof requestLabels;
export type Counts=Partial<Record<RequestState,number>>;
export interface RunCounts extends Totals {states:Counts;reused:number;retries:number}
export type WorkPhase='running'|'pausing'|'paused'|'stopping'|'stopped'|'review'|'saving'|'failed'|'complete'|'interrupted';
export const phaseText:Record<WorkPhase,string>={
  running:'运行中',pausing:'等在途请求收尾',paused:'已暂停派发',stopping:'停止中',stopped:'已停止',
  review:'需核对回执',saving:'需要补存',failed:'未完成',complete:'本轮完成',interrupted:'上次进度待核对',
};
export type WorkKind='extract'|'synthesis'|'atlas'|'scout';
export const workTitle:Record<WorkKind,string>={extract:'小说分段整理',synthesis:'小说深度合成',atlas:'世界书提取与终审',scout:'世界书粗读'};
export type WorkSnapshot=RunCounts & {kind:WorkKind;started:number;phase:WorkPhase;limit:number;total:number;done:number;failed:number;saved:number;batches?:number;totalBatches?:number;synthStage?:import('./world-novel-deep').SynthesisStage};
export function localPhase(counts:RunCounts,active:boolean,paused:boolean,aborted:boolean,savePending:boolean,ok:boolean):WorkPhase{
  if(active&&aborted)return 'stopping';
  if(savePending)return 'saving';
  if(active&&paused)return counts.states.pending?'pausing':'paused';
  if(active)return 'running';
  if(counts.states.dispatched_outcome_unknown||counts.states.cancelled_in_flight||counts.states.pending)return 'review';
  if(aborted)return 'stopped';
  return ok?'complete':'failed';
}

// Manual hold never clears a billing limit or an uncertain receipt. Only the owner
// of this live run can release the wait. An abort must wake every parked worker.
export {DispatchHold} from '../../core';
