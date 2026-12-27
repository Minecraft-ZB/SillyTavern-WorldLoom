// Kept host independent. AtlasRun is shared with the server-side job runner.
export class WorkPaused extends Error {}
// Evidence of an explicit rejection, never a timeout or charged reply.
// The next attempt still goes through WorkSteps and the existing unit cap.
export class RetryStudioText extends Error {}
// Only the reply parser can authorize a format repair. A provider's SyntaxError
// or a string containing "JSON" does not establish that a reply arrived.
export class BrokenReply extends Error {}
export function readObject(text:string, message:string):Record<string,unknown>{
  if(!text.startsWith('{'))throw new Error(message);
  try{return JSON.parse(text);}
  catch{throw new BrokenReply(message);}
}
export const attemptsPerUnit = 3;
export const responseError = (e: unknown) => String((e as Error)?.message ?? e ?? '');

export function rateLimited(e: unknown) {
  const status = (e as {status?: number})?.status;
  if (status !== undefined) return status === 429;
  const msg = responseError(e);
  return !/超时|断开|中断|timeout|timed? ?out|abort|network|ECONN|ETIMEDOUT|\b5\d\d\b/i.test(msg)
    && /(?:^|HTTP\s*|status[:\s]+)429\b|\b429 too many requests\b/i.test(msg);
}

export function uncertain(e: unknown) {
  return (e as Error)?.name === 'AbortError' || /超时|断开|连接中断|取消|timeout|timed? ?out|network|aborted|fetch failed|failed to fetch|socket|ECONN|ETIMEDOUT|\b(?:5\d\d|408|499)\b|未收到服务响应|未收到有效 JSON|仅收到 Luker 任务回执|回执不明|结果未知|模型没有完成请求|模型没有返回(有效文字|可读取的文字)/i.test(responseError(e));
}

export function extractionPlan(count: number, autoDeep: boolean, stages = autoDeep ? 15 : 0) {
  // 60 characters / 10, 40 organizations / 10, 60 relationships / 15, 1 combat.
  const extra = autoDeep ? stages : 0;
  return {base: count, extra, max: (count + extra) * attemptsPerUnit};
}

export function isAbortLike(err: unknown, signal: AbortSignal): boolean {
  if (signal.aborted) return true;
  return Boolean(err && typeof err === 'object' && (err as { name?: string }).name === 'AbortError');
}

function sleepAbortable(ms: number, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  if (ms <= 0) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

// Only the two book-processing loops opt in. A checkpoint, a time review or
// a draft save must never re-enter this loop and trigger another model call.
export async function bookUnit<T>(signal:AbortSignal,
    options:{maxRetries?:number;retryDelayMs?:(attempt:number)=>number}|undefined,
    send:()=>Promise<string>,parse:(raw:string)=>T):Promise<T> {
  const limit=options?.maxRetries ?? attemptsPerUnit-1;
  const retries=Number.isFinite(limit)?Math.min(attemptsPerUnit-1,Math.max(0,Math.floor(limit))):0;
  for(let attempt=0;;attempt++){
    signal.throwIfAborted();
    try{
      const raw=await send();
      signal.throwIfAborted();
      return parse(raw);
    }catch(error){
      if(attempt>=retries || isAbortLike(error,signal) || error instanceof WorkPaused ||
        !(error instanceof RetryStudioText || error instanceof BrokenReply || rateLimited(error)))throw error;
      await sleepAbortable(options?.retryDelayMs?.(attempt+1) ?? (attempt===0?1500:4000),signal);
    }
  }
}
