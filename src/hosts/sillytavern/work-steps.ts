import { newId, sha256 } from '../../core';
import { localRecord } from './world-files';
import {RetryStudioText,  WorkPaused, rateLimited, responseError, uncertain } from './work-policy';

import {priceTotals, type Counts, type RequestState, type RunCounts, type DispatchHold} from './task-progress';

type State = 'pending'|'cancelled'|'unknown'|'rejected'|'invalid'|'returned'|'saved'|'stopped';
const receipts:Record<State,RequestState>={
  stopped:'not_sent',pending:'pending',rejected:'confirmed_unprocessed',invalid:'returned_malformed_billed',
  cancelled:'cancelled_in_flight',unknown:'dispatched_outcome_unknown',returned:'returned',saved:'succeeded_valid',
};
type Attempt = { dispatched?:boolean;id:string; stage:string; at:number; n:number; state:State; usd?:number; estimated?:boolean };
type Cell = { attempts:Attempt[]; result?:string };
type Step = { key:string; units:string[]; cell:Cell; row:Attempt };
type Charge = (usd:number|null, estimated:boolean)=>void;
type Send = (charge:Charge)=>Promise<string>;
const stages:Record<string,string> = {passage:'段落提取',characters:'人物合成',orgs:'组织合成',relations:'关系合成',combat:'战斗体系',scout:'粗读',extract:'精读',check:'补查',review:'终审'};
const labels:Record<State,string> = {
  pending:'已登记，回执待核实', cancelled:'已取消接收，可能计费', unknown:'结果未知，可能计费',
  rejected:'已被拒绝', invalid:'返回无效，可能计费', returned:'已返回，待补存', saved:'成果已保存', stopped:'未发送',
};

export { WorkPaused };
// Account-scoped browser journal. A receipt contains digests, time, attempt number and outcome.
// Only unfinished steps keep a separate result field for local replay. Never retain the prompt,
// endpoint, credential, source document, chat text, raw error or a transport response envelope.
export class WorkSteps {
  private readonly staged = new Map<string,Step>();
  private readonly rows: Attempt[] = [];
  private readonly seen = new Set<string>();
  private readonly prefix:string;
  private halted = '';
  reused = 0;
  constructor(private owner:string, scope:string, private signal:AbortSignal,
    private current:()=>boolean, private max:number,
    private confirmRetry:(message:string)=>boolean = message => globalThis.confirm(message)) {
    this.prefix = sha256(JSON.stringify(['work-v1',owner,scope]));
  }
  hold?:DispatchHold;
  beforeDispatch?:()=>void;
  onDispatch?:()=>void;
  get sent() { return this.rows.filter(x=>x.dispatched).length; }
  counts():RunCounts{
    const sent=this.rows.filter(x=>x.dispatched);
    const states:Counts={};
    for(const r of this.rows){
      const key=r.dispatched?receipts[r.state]:'not_sent';
      states[key]=(states[key]??0)+1;
    }
    return {...priceTotals(sent),states,reused:this.reused,retries:sent.filter(x=>x.n>1).length};
  }
  get reason() { return this.halted; }
  private guard() {
    this.signal.throwIfAborted();
    if (!this.current()) throw new WorkPaused('聊天、资料或账号已变化，本次已停止。');
    if (this.halted) throw new WorkPaused(this.halted);
  }
  private save(step: Step, prior = step.row.id) {
    return localRecord<Cell>(this.owner,step.key,'write',step.cell,
      existing => (existing?.attempts?.at(-1)?.id ?? '') === prior);
  }
  async request(stage:string, units:string[], input:unknown, send:Send, validate?:(raw:string)=>void) {
    this.guard();
    if(this.hold?.paused)await this.hold.wait(this.signal);
    const key = 'work:' + this.prefix + ':' + sha256(JSON.stringify([stage,units,input]));
    // A paused tab cannot take over the lease of another tab whose HTTP request is still active.
    const fn = async () => {
      this.guard();
      const cell = await localRecord<Cell>(this.owner,key,'read').catch(() => {
        throw new WorkPaused('无法读取本机任务进度，未发送。');
      }) ?? {attempts:[]};
      this.guard();
      const last = cell.attempts.at(-1);
      if (last?.state === 'returned' && cell.result) {
        // IndexedDB returns a clone. Keep this run's counter and the staged
        // receipt on the same object so settling a cache hit updates both.
        const row=this.rows.find(x=>x.id===last.id)??last;
        cell.attempts[cell.attempts.length-1]=row;
        this.staged.set(key,{key,units,cell,row});
        validate?.(cell.result);
        this.reused++;
        return cell.result;
      }
      if (last && (['pending','unknown','cancelled'].includes(last.state) || (last.state==='saved' && stage==='passage'))) {
        const why=last.state==='saved'?'本机记录显示这一步已保存过，但当前草稿缺少成果。请先核对是否打开了旧草稿。':'这一步上次的结果尚未核实，可能已经计费。请先核对服务商用量。';
        if (this.seen.has(key) || !this.confirmRetry(why+'确认重新发送这一步并承担可能的重复费用吗？')) {
          this.halted = '回执不明，已停止。没有重新发送。';
          throw new WorkPaused(this.halted);
        }
      }
      if (this.rows.length >= this.max) throw new WorkPaused('已到本轮确认的请求上限。');
      const row:Attempt = {id:newId('step'), stage, n:(last?.n??0)+1, at:Date.now(), state:'pending'};
      cell.attempts = [...cell.attempts.slice(-7),row];
      delete cell.result;
      this.guard();
      const step:Step = {key,units,cell,row};
      try { await this.save(step,last?.id??''); }
      catch { throw new WorkPaused('无法登记本次请求或其他窗口已先开始。未发送，请检查本机存储。'); }
      this.rows.push(row);
      this.seen.add(key);
      let sent=false, received=false;
      try {
        if(this.hold?.paused)await this.hold.wait(this.signal);
        this.guard();
        this.beforeDispatch?.();
        row.dispatched=sent=true;
        this.onDispatch?.();
        const raw=await send((usd,estimated)=>{
          if (usd!=null && Number.isFinite(usd) && usd>=0) { row.usd=usd; row.estimated=estimated; }
        });
        this.signal.throwIfAborted();
        if (!this.current()) throw new WorkPaused('聊天或账号已切换，结果未知。');
        if (!raw?.trim()) throw new Error('模型没有返回有效文字，结果未知。');
        received=true;
        validate?.(raw);
        cell.result=raw;
        row.state='returned';
        this.staged.set(key,step);
        try { await this.save(step); }
        catch {
          this.halted='结果已返回，但本机暂存失败。请保持页面打开，先补存或导出。';
        }
        return raw;
      } catch (e) {
        row.state=!sent?'stopped':this.signal.aborted?'cancelled':received?'invalid':
          e instanceof RetryStudioText||rateLimited(e)||/\b40[013]\b/.test(responseError(e))?'rejected':uncertain(e)||e instanceof WorkPaused?'unknown':'invalid';
        await this.save(step).catch(()=>{ this.halted='回执记录未能保存，请先核对用量。'; });
        if (row.state==='unknown'||row.state==='cancelled') this.halted='结果未知，可能已经计费。已停止派发，未自动重发。';
        if (this.halted && !this.signal.aborted) throw new WorkPaused(this.halted);
        throw e;
      }
    };
    if (globalThis.navigator?.locks) {
      return navigator.locks.request(key,{ifAvailable:true},lock=>{
        if(!lock)throw new WorkPaused('另一个窗口正在处理这一步。未重复发送。');
        return fn();
      });
    }
    return fn();
  }
  // Called AFTER the corresponding materialized draft/cache has been committed.
  async settle(units?: readonly string[], valid=true) {
    const filter=units && new Set(units);
    for(const step of [...this.staged.values()]) {
      if (filter && !step.units.every(u=>filter.has(u))) continue;
      step.row.state=valid?'saved':'invalid';
      delete step.cell.result;
      try { await this.save(step); }
      catch { this.halted='成果已落盘，但回执未更新。请先核对进度。'; }
      this.staged.delete(step.key);
    }
  }
  summary() {
    const sent=this.rows.filter(x=>x.dispatched);
    const unknown=sent.filter(r=>r.usd==null).length;
    const subtotal=sent.reduce((n,r)=>n+(r.usd??0),0);
    const costs=sent.length>unknown?' · '+(sent.some(r=>r.estimated)?'含估算':'已报告')+' $'+subtotal.toFixed(6):'';
    return '已发起 '+sent.length+' 次 · 复用 '+this.reused+' 次'+costs+(unknown?' · '+unknown+' 次费用未知':'');
  }
  detail() {
    return this.rows.slice(-40).map(x=>new Date(x.at).toLocaleTimeString()+' · '+(stages[x.stage]||'处理')+' · 第 '+x.n+' 次 · '+labels[x.state]).join('\n');
  }
}
