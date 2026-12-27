// Luker prepares a fresh payload for every connection-profile attempt.
// Keep the latch local to this invocation. A later task, even with the same
// prompt, must not inherit it. Hosts without this hook ignore the option.
export function singlePreparation(signal?: AbortSignal, resultTool?: string | readonly string[]) {
  let prepared = false;
  return ({payload}: {payload?: {tools?: unknown; functions?: unknown}} = {}) => {
    signal?.throwIfAborted();
    const wasPrepared = prepared;
    prepared = true;
    const { tools, functions } = payload ?? {};
    const allowed = typeof resultTool === 'string' ? [resultTool] : resultTool ?? [];
    const names = Array.isArray(tools) ? tools.map(t=>t?.function?.name) : [];
    const unexpected = (functions != null && (!Array.isArray(functions) || functions.length > 0)) ||
      (tools != null && !Array.isArray(tools)) ||
      new Set(names).size !== names.length || names.some(name=>typeof name !== 'string' || !allowed.includes(name));
    if (wasPrepared || unexpected) {
      throw Object.assign(new Error(wasPrepared
        ? '已阻止宿主重复发送，请先核对服务商用量。'
        : '请求含有本任务未授权的工具，已停止发送。'), {skipRetry:true});
    }
  };
}
