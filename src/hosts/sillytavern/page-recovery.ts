import type { WriterObservation } from '../browser/lock';
import type { ReplyCallReview } from './protocol-unpack';

// A bounded, page-local explanation of what was observed. No chat metadata,
// message content, raw error, model ID, call ID, URL or storage key in the log.
const labels = {
  start: '页面打开', reload: '重新加载', history: '历史导航', discarded: '浏览器报告页面曾被回收',
  hide: '转到后台', resume: '返回前台', cached: '从页面缓存恢复', suspend: '页面进入缓存',
  offline: '浏览器报告离线', online: '浏览器报告恢复联网',
  prepare: '准备聊天', lock: '核对写入权', checked: '本地核对结束', view: '恢复显示',
  initError: '初始化异常', prepareError: '准备聊天异常', lockError: '获取写入权异常',
  checkError: '本地核对异常', viewError: '恢复显示异常', turnError: '回合异常',
  stateError: '引擎报告异常', tools: '正文工具返回', current: '查看时',
};
type EventKey = keyof typeof labels;
const locks: Record<WriterObservation, string> = {
  none: '无聊天目标', mismatch: '写入目标未对齐', waiting: '正在确认写入权',
  here: '本页持锁', other: '其他页面持锁', unknown: '写入权未知',
};
const phases = {
  idle:'空闲', reconciling:'核对历史', planning:'准备回复', generating:'生成正文',
  validating:'校验', committing:'提交', awaiting:'等候确认', error:'异常', conflict:'冲突', disabled:'未启用或只读',
};
const saves = { ok:'无未存标记', conflict:'历史冲突', error:'存档有异常', unsaved:'存在未存更改', stale_memory:'记忆待核对' };

export interface PageObservation {
  scope: string | null;
  lock: WriterObservation;
  conflict: boolean;
  phase?: string;
  failedPhase?: string;
  recovery?: string;
  pending?: boolean;
  ready: boolean;
  online?: boolean;
}
function label(table: Record<string,string>, key?: string) {
  return key && Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined;
}
function explain(o: PageObservation) {
  if (o.recovery === 'unsaved' || o.pending || o.conflict)
    return '先保留本页，复制正文或导出应急副本。核对双方记录后再决定是否刷新，不要重复发送。';
  if (!o.ready) return '酒馆接口未就绪。请等页面加载完成后核对本局状态。';
  if (o.lock === 'other') return '当前页只读。请在持有写入权的页面操作。';
  if (o.lock !== 'here') return '尚未确认当前页写入权，请先核对打开的聊天。';
  if (o.online === false) return '浏览器报告离线。请先保留现有内容，恢复连接后核对保存结果。';
  if (o.recovery === 'conflict' || o.phase === 'conflict' || o.recovery === 'error' || o.phase === 'error')
    return '请查看下方异常详情，核对本局状态后再操作。';
  return '记录仅反映本页观察到的状态，不代表服务器已保存或已找到报错原因。';
}

export function describeTools(s: ReplyCallReview): string {
  return [
    s.duplicates ? '相同调用已合并，少显示 ' + s.duplicates + ' 份重复结果' : '',
    s.conflicts ? '同一编号返回了不同内容，已保留各版，请核对正文' : '',
    s.unidentified ? '调用缺少编号或名称，已保留原样' : '',
    s.incomplete ? '参数不完整，已保留能读出的部分' : '',
  ].filter(Boolean).join('。');
}

export class PageRecovery {
  private rows: string[] = [];
  private scope: string | null = null;
  private read?: () => PageObservation;
  private lastFailure = '';
  private navigation: EventKey = 'start';

  attach(read: () => PageObservation, win: Window, doc: Document) {
    this.read = read;
    this.navigation = 'start';
    try {
      const nav = win.performance?.getEntriesByType?.('navigation')?.[0] as PerformanceNavigationTiming | undefined;
      this.navigation = (doc as Document & {wasDiscarded?: boolean}).wasDiscarded ? 'discarded'
        : nav?.type === 'reload' ? 'reload' : nav?.type === 'back_forward' ? 'history' : 'start';
    } catch { /* A restricted timing API must not prevent plugin initialization. */ }
    const onVisibility = () => this.record(doc.hidden ? 'hide' : 'resume');
    const onShow = (e: PageTransitionEvent) => { if (e.persisted) this.record('cached'); };
    const onHide = (e: PageTransitionEvent) => { if (e.persisted) this.record('suspend'); };
    const onOffline = () => this.record('offline');
    const onOnline = () => this.record('online');
    doc.addEventListener('visibilitychange', onVisibility);
    win.addEventListener('pageshow', onShow);
    win.addEventListener('pagehide', onHide);
    win.addEventListener('offline', onOffline);
    win.addEventListener('online', onOnline);
    return () => {
      doc.removeEventListener('visibilitychange', onVisibility);
      win.removeEventListener('pageshow', onShow);
      win.removeEventListener('pagehide', onHide);
      win.removeEventListener('offline', onOffline);
      win.removeEventListener('online', onOnline);
      this.read = undefined;
      this.clear();
    };
  }

  private clear() { this.rows = []; this.lastFailure = ''; this.scope = null; }

  private snapshot(): PageObservation {
    let s: PageObservation | undefined;
    try { s = this.read?.(); } catch { /* The host may be between chats. */ }
    if (!s) s = { scope: null, lock: 'unknown', conflict: false, ready: false };
    if (s.scope !== this.scope) { this.clear(); this.scope = s.scope; }
    return s;
  }

  private line(event: EventKey, s: PageObservation) {
    const failed = (s.phase === 'error' || s.recovery === 'error' || s.recovery === 'unsaved') && label(phases, s.failedPhase);
    return [new Date().toTimeString().slice(0,8), labels[event], !s.ready && '酒馆接口未就绪',
      s.online === false && '离线', label(locks,s.lock) || '写入权未知', s.conflict && '写入冲突',
      label(saves,s.recovery) || '未取得存档状态', s.pending && '有待确认提交',
      label(phases,s.phase), failed && '异常阶段为' + failed].filter(Boolean).join(' · ');
  }

  record(event: EventKey, summary?: ReplyCallReview) {
    const state = this.snapshot();
    const line = this.line(event,state);
    if (event === 'stateError') {
      if (this.lastFailure === line.slice(8)) return;
      this.lastFailure = line.slice(8);
    } else this.lastFailure = '';
    this.rows.push(line + (summary ? ' · ' + describeTools(summary) : ''));
    if (this.rows.length > 16) this.rows.shift();
  }

  report() {
    const current = this.snapshot();
    return {
      mayOfferRetry: current.ready && current.lock === 'here' && !current.conflict && !current.pending &&
        current.online !== false && current.recovery !== 'unsaved' && current.recovery !== 'conflict' && current.phase !== 'conflict',
      text: [explain(current), '本页启动方式为' + labels[this.navigation] + '。仅列当前聊天最近 16 条，重载后重新记录。',
        ...this.rows, this.line('current',current)].join('\n'),
    };
  }
}

export const pageRecovery = new PageRecovery();
