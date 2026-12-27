import { newId, sha256 } from '../../core';
import { isUserFileStoreAvailable, readUserJsonFile, withUserFileLock, writeUserJsonFile } from './user-file-store';

// Never keep a body, message, user name, endpoint, raw error or credential.
// These are transport receipts, not a claim that an answer was saved or billed.
const labels = {
  pending: '发出前已登记，结果待核实',
  returned: '收到响应',
  rejected: '请求被拒',
  unknown: '结果未知，可能计费',
  aborted: '已停止接收，可能计费',
  stopped: '发出前已停止',
};
type Result = keyof typeof labels;
interface Row {
  id: string;
  task: string;
  at: number;
  backup: boolean;
  state: Result;
}
export interface RequestScope {
  id: string;
  history: boolean;
  current: () => boolean;
}
export function requestScopeId(file: string, session: string, branch: string) {
  return sha256(JSON.stringify([file, session, branch])).slice(0, 32);
}

const nameOf = (scope: string) => 'canon-history-requests-' + scope + '.json';
const limit = 40;
async function previous(name: string): Promise<Row[]> {
  const raw = await readUserJsonFile<unknown>(name);
  if (!Array.isArray(raw)) return [];
  return raw.slice(-limit).flatMap(r =>
    r && typeof r.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(r.id) &&
    typeof r.task === 'string' && /^[a-z_]{1,52}$/.test(r.task) &&
    Number.isSafeInteger(r.at) && Object.hasOwn(labels, r.state)
      ? [{id:r.id, task:r.task, at:r.at, backup:r.backup === true, state:r.state}] : []);
}

async function record(name: string, row: Row) {
  await withUserFileLock(name, async () => {
    const rows = await previous(name);
    const i = rows.findIndex(r => r.id === row.id);
    if (i >= 0) rows[i] = row;
    else rows.push(row);
    await writeUserJsonFile(name, rows.slice(-limit));
  });
}

const recent = new Map<string, Row[]>();
export async function beginRequest(scope: RequestScope, task: string, backup: boolean) {
  const row: Row = { id: newId('rq'), at: Date.now(), task, backup, state:'pending' };
  const rows = recent.get(scope.id) ?? [];
  recent.set(scope.id, rows);
  if (recent.size > 8) recent.delete(recent.keys().next().value!);
  rows.push(row);
  if (rows.length > limit) rows.shift();
  const name = nameOf(scope.id);
  const finish = (state: Result) => {
    if (row.state !== 'pending') return;
    row.state = state;
    if (scope.history) void record(name, row).catch(() => {
      // The durable preflight remains uncertain. Never repeat a provider call to repair a receipt.
      console.warn('[CanonEngine] 补读请求的最终状态未能保存，请核对服务商用量。');
    });
  };
  if (scope.history) {
    try {
      if (!isUserFileStoreAvailable()) throw Error();
      await record(name, row);
    } catch {
      row.state = 'stopped';
      throw Error('补读请求记录写入失败，未向模型发送本次请求。');
    }
  }
  return finish;
}

export async function requestSummary(scope: string): Promise<string> {
  const records = new Map<string, Row>();
  if (isUserFileStoreAvailable()) {
    try {
      for (const r of await previous(nameOf(scope))) records.set(r.id, r);
    } catch { /* the in-page log is still useful */ }
  }
  for (const r of recent.get(scope) ?? []) records.set(r.id, r);
  return Array.from(records.values()).sort((a,b) => b.at-a.at).slice(0,limit)
    .map(r => new Date(r.at).toLocaleString() + ' · ' + r.task + (r.backup ? ' · 备用' : '') + ' · ' + labels[r.state]).join('\n')
    || '暂无请求记录';
}
