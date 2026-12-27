import { afterEach, describe, expect, it, vi } from 'vitest';
import { PageRecovery, type PageObservation } from '../../src/hosts/sillytavern/page-recovery';
import { WriterLock } from '../../src/hosts/browser/lock';

function fixture(navigation = 'navigate', discarded = false) {
  const win = Object.assign(new EventTarget(), {performance:{getEntriesByType:()=>[{type:navigation}]}});
  const doc = Object.assign(new EventTarget(), {hidden:false,wasDiscarded:discarded});
  const state: PageObservation = { scope:'chat-secret', lock:'here', ready:true, online:true,
    conflict:false, phase:'idle', recovery:'ok' };
  const log = new PageRecovery();
  const detach = log.attach(()=>state,win as unknown as Window,doc as unknown as Document);
  return {log,win,doc,state,detach};
}

afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers();});

describe('passive recovery evidence',()=>{
  it('observes visibility, cache and connectivity without persisting anything',()=>{
    const {log,doc,win,detach}=fixture();
    const write = vi.fn();
    vi.stubGlobal('localStorage',{getItem:vi.fn(),setItem:write});
    doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));
    doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));
    win.dispatchEvent(new Event('offline'));
    win.dispatchEvent(new Event('online'));
    win.dispatchEvent(Object.assign(new Event('pageshow'),{persisted:true}));
    expect(log.report().text).toMatch(/转到后台[\s\S]*返回前台[\s\S]*报告离线[\s\S]*恢复联网[\s\S]*从页面缓存恢复/);
    expect(write).not.toHaveBeenCalled();
    detach();
    win.dispatchEvent(new Event('offline'));
    expect(log.report().text).not.toContain('浏览器报告离线');
  });
  it('only names browser discard when directly signalled',()=>{
    expect(fixture('reload').log.report().text).toContain('重新加载');
    expect(fixture('reload').log.report().text).not.toContain('被回收');
    expect(fixture('reload',true).log.report().text).toContain('被回收');
    expect(fixture('back_forward').log.report().text).toContain('历史导航');
  });
  it('records an allowlisted failure stage, never ids or error text, and clears on chat switch',()=>{
    const {log,state}=fixture();
    Object.assign(state,{phase:'error',failedPhase:'committing',recovery:'unsaved',pending:true,
      error:'private-text',message:'private-message'});
    for(let i=0;i<8;i++) log.record('stateError');
    const r=log.report();
    expect(r.mayOfferRetry).toBe(false);
    expect(r.text).toContain('先保留本页');
    expect(r.text).toContain('异常阶段为提交');
    expect(r.text.match(/引擎报告异常/g)).toHaveLength(1);
    expect(r.text).not.toMatch(/private|chat-secret/);
    Object.assign(state,{phase:'private-stage',recovery:'private-state',scope:'second-chat',failedPhase:'private-failure'});
    expect(log.report().text).not.toMatch(/private|second-chat|引擎报告异常|异常阶段为提交/);
  });
  it('distinguishes observed failure stages and bounds the rolling history',()=>{
    const {log,state}=fixture();
    for(let i=0;i<45;i++)log.record('checked');
    log.record('lockError');
    log.record('viewError');
    expect(log.report().text.match(/本地核对结束/g)).toHaveLength(14);
    expect(log.report().text).toContain('获取写入权异常');
    expect(log.report().text).toContain('恢复显示异常');
    state.ready=false;
    expect(log.report().mayOfferRetry).toBe(false);
    expect(log.report().text).toContain('接口未就绪');
  });
  it.each([{lock:'other'},{lock:'unknown'},{conflict:true},{phase:'conflict'},{recovery:'conflict'},{recovery:'unsaved'},{online:false},{pending:true},{ready:false}])(
    'does not suggest a model retry in unsafe state %o',change=>{
      const {log,state}=fixture();
      expect(log.report().mayOfferRetry).toBe(true);
      Object.assign(state,change);
      expect(log.report().mayOfferRetry).toBe(false);
    });
  it('keeps listening when the browser denies navigation timing',()=>{
    const target = new EventTarget();
    Object.defineProperty(target,'performance',{get:()=>{throw Error('timing restricted');}});
    const view=new PageRecovery();
    const detach=view.attach(()=>({scope:null,ready:false,lock:'none',conflict:false}),target as unknown as Window,target as unknown as Document);
    target.dispatchEvent(new Event('online'));
    expect(view.report().text).toContain('浏览器报告恢复联网');
    detach();
  });
  it('a temporarily missing host remains a diagnostic, never an exception',()=>{
    const view=new PageRecovery();
    const target=new EventTarget();
    view.attach(()=>{throw Error('private detail');},target as Window,target as Document);
    view.record('prepareError');
    expect(view.report().text).toContain('准备聊天异常');
    expect(view.report().text).not.toContain('private');
  });
  it('reading Web Locks never asks for a lock, including when the previous owner releases',async()=>{
    vi.useFakeTimers();
    const request=vi.fn((_name:string,_opts:any,cb:(v:any)=>unknown)=>Promise.resolve(cb(null)));
    vi.stubGlobal('navigator',{locks:{request}});
    const lock=new WriterLock('reader');
    try {
      expect(await lock.acquire('one')).toBe(false);
      request.mockClear();
      expect(lock.observe('one')).toBe('other');
      expect(lock.observe('two')).toBe('mismatch');
      expect(lock.observe(null)).toBe('none');
      expect(request).not.toHaveBeenCalled();
    } finally {lock.release();}
  });
  it('fallback evidence cannot renew, acquire or delete an expired lease',async()=>{
    vi.useFakeTimers();
    vi.stubGlobal('navigator',{});
    const store=new Map<string,string>();
    const setItem=vi.fn((k:string,v:string)=>store.set(k,v));
    const removeItem=vi.fn((k:string)=>store.delete(k));
    vi.stubGlobal('localStorage',{getItem:(k:string)=>store.get(k),setItem,removeItem});
    const lock=new WriterLock('one');
    try {
      expect(await lock.acquire('campaign')).toBe(true);
      setItem.mockClear();
      expect(lock.observe('campaign')).toBe('here');
      vi.setSystemTime(Date.now()+10000);
      expect(lock.observe('campaign')).toBe('unknown');
      expect(setItem).not.toHaveBeenCalled();
      expect(removeItem).not.toHaveBeenCalled();
    } finally {lock.release();}
  });
});
