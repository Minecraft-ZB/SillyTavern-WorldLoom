import {costs,type Totals} from './task-progress';

const labels={scout:'粗读',extract:'提取',check:'补查',review:'终审',line:'原作编排'};
type Kind=keyof typeof labels;
type Row=Omit<Totals,'sent'>&{cached:number;cacheReports:number;input:number;output:number;usageReports:number};
type Aggregate={calls:number;spent:number;unknown:number};
export type ServerFees={version:1;prior:Aggregate|null;stages:Partial<Record<Kind,Row>>};
const count=(v:number)=>Number.isSafeInteger(v)&&v>=0;
const money=(v:number)=>Number.isFinite(v)&&v>=0;
const valid=(x:Aggregate)=>count(x.calls)&&count(x.unknown)&&x.unknown<=x.calls&&money(x.spent);
function mixed(x:Aggregate){
  const amount=money(x.spent)&&x.spent>0?'合计 '+(x.spent<1e-6?'低于 $0.000001':'$'+x.spent.toFixed(6))+'（未分开报价与估算）':'没有可核对的金额';
  return '旧记录 · '+amount+(count(x.unknown)&&x.unknown?' · 费用未知 '+x.unknown+' 次':'');
}
export function feeReport(job:Aggregate&{fees?:ServerFees}){
  const legacy={totals:undefined,lines:[mixed(job)]};
  const book=job.fees;
  if(!valid(job)||!book||book.version!==1||!book.stages||typeof book.stages!=='object'||Array.isArray(book.stages)
    ||Object.entries(book.stages).some(([k,v])=>!Object.hasOwn(labels,k)||!v||typeof v!=='object')
    ||book.prior!==null&&(!book.prior||!valid(book.prior)))return legacy;
  const totals:Totals={sent:0,reported:0,actual:0,estimated:0,estimate:0,unknown:0};
  const lines:string[]=[];
  for(const key of Object.keys(labels) as Kind[]){
    const row=book.stages[key];
    if(!row)continue;
    const sent=row.reported+row.estimated+row.unknown;
    if(![row.reported,row.estimated,row.unknown,row.cached,row.cacheReports,row.input,row.output,row.usageReports,sent].every(count)
      ||!money(row.actual)||!money(row.estimate)||row.usageReports>sent||row.cacheReports>sent
      ||(!row.reported&&row.actual)||(!row.estimated&&row.estimate)||(!row.cacheReports&&row.cached)
      ||(!row.usageReports&&(row.input||row.output)))return legacy;
    totals.sent+=sent;totals.actual+=row.actual;totals.estimate+=row.estimate;
    totals.reported+=row.reported;totals.estimated+=row.estimated;totals.unknown+=row.unknown;
    const parts=costs({...row,sent}).map(r=>r.text);
    const tokens=row.usageReports?'输入 '+row.input+' · 输出 '+row.output+'（'+row.usageReports+' 次报告用量）':'用量未报告';
    lines.push(labels[key]+' · '+parts.join(' · '),tokens+' · 缓存命中 '+(row.cacheReports?row.cached+' 个词元（'+row.cacheReports+' 次有报告）':'未报告'));
  }
  const prior=book.prior;
  const missing=job.calls-(prior?.calls??0)-totals.sent;
  if(!count(missing)||totals.unknown+(prior?.unknown??0)!==job.unknown||
    Math.abs(totals.actual+totals.estimate+(prior?.spent??0)-job.spent)>1e-8*Math.max(1,job.spent))return legacy;
  if(missing)lines.unshift('另有 '+missing+' 次尚无费用回执，可能在途或未正常返回。');
  if(prior?.calls)lines.push('接续前 '+prior.calls+' 次 · '+mixed(prior));
  return {totals,lines};
}
