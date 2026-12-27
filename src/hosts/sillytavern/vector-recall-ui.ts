import { redactDiagnostic, type CanonEngine } from '../../core';
import type { StSettings } from './settings';
import type { StHost } from './st';
import { symbol } from './symbol';
import { clearFieldErrors, ensureFeedbackStyle, setFieldError } from './ui-feedback';
import {
  probeEmbeddingConnection,
  type VectorErrorCode,
} from './vector-client';
import {
  DEFAULT_VECTOR_RECALL_SETTINGS,
  MAX_VECTOR_DIMENSIONS,
  VECTOR_PRESETS,
  clearEmbedApiKey,
  defaultSimilarityThreshold,
  getVectorPreset,
  isQwen3EmbeddingModel,
  normalizeVectorSettings,
  readEmbedApiKey,
  resolveEffectiveTransport,
  resolveRequestDimensions,
  sanitizeEndpointUrl,
  writeEmbedApiKey,
  type VectorPreset,
  type VectorRecallSettings,
  type VectorTransport,
} from './vector-config';
import {
  createCombinedTimeoutSignal,
  loadVectorHostBridge,
  mapHostVectorError,
  peekVectorHostBridge,
  saveSiliconFlowAccountProfile,
  type HostEmbedProfile,
  type VectorHostBridge,
} from './vector-host-bridge';
import {
  cancelCampaignBackfill,
  clearVectorCache,
  getBackfillProgress,
  getLastVectorTelemetry,
  inspectCampaignVectorStats,previewLegacyVectors,
  registerVectorRecallLeave,
  runCampaignBackfill,
  subscribeVectorTelemetry,
  type BackfillProgress,
  type CampaignVectorStats,
  type VectorTelemetry,
} from './vector-recall';
import { getSharedVectorStore, type VectorStore } from './vector-store';

export interface VectorRecallDialogDeps {
  host: StHost;
  engine: CanonEngine;
  settings: () => StSettings;
  saveSettings: () => void;
  onChanged?: () => void;
  fetchImpl?: typeof fetch;
  store?: VectorStore;
  hostBridge?: VectorHostBridge;
  pageProtocol?: string;
}

const DIALOG_ID = 'ce-vector-recall';
const UNSUPPORTED_DIMS_NOTE = '当前预设自动省略 dimensions 字段，避免接口报 400';

let activeLeave: (() => void) | null = null;

function esc(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function setHidden(el: HTMLElement, hide: boolean): void {
  el.hidden = hide;
  if (hide) el.setAttribute('hidden', '');
  else el.removeAttribute('hidden');
}

function setDisabled(
  el: HTMLInputElement | HTMLButtonElement | HTMLSelectElement,
  disabled: boolean,
): void {
  el.disabled = disabled;
  if (disabled) el.setAttribute('disabled', '');
  else el.removeAttribute('disabled');
}

function supportsPresetDimensions(preset: VectorPreset): boolean {
  return preset.supportsDimensions || preset.id === 'custom';
}

function parseDimensionsInput(
  raw: string,
  allowDimensions: boolean,
): { ok: true; value: number | null } | { ok: false; error: string } {
  if (!allowDimensions) {
    return { ok: true, value: null };
  }
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) {
    return { ok: true, value: null };
  }
  if (!/^\d+$/.test(trimmed)) {
    return {
      ok: false,
      error: `dimensions 需留空或填写 1～${MAX_VECTOR_DIMENSIONS} 的正整数。`,
    };
  }
  const n = Number(trimmed);
  if (!Number.isInteger(n) || n < 1 || n > MAX_VECTOR_DIMENSIONS) {
    return {
      ok: false,
      error: `dimensions 需为 1～${MAX_VECTOR_DIMENSIONS} 之间的正整数（留空表示不传）。`,
    };
  }
  return { ok: true, value: n };
}

function sanitizeUiErrorDetail(raw: string, apiKey?: string): string {
  let text = String(raw ?? '');
  const secret = String(apiKey ?? '').trim();
  if (secret) {
    if (text.includes(secret)) {
      text = text.split(secret).join('[redacted]');
    }
    try {
      const encoded = encodeURIComponent(secret);
      if (encoded && encoded !== secret && text.includes(encoded)) {
        text = text.split(encoded).join('[redacted]');
      }
    } catch {
      /* ignore */
    }
  }
  text = text.replace(/\b(?:pk|sk)-[\w.-]+/gi, '[redacted]');
  text = redactDiagnostic(text);
  if (secret && text.includes(secret)) {
    text = text.split(secret).join('[redacted]');
  }
  return text.trim();
}

function describeProbeError(code: VectorErrorCode): { title: string; fallbackHint: string } {
  switch (code) {
    case 'auth':
      return {
        title: '鉴权失败（HTTP 401/403 或缺少密钥）',
        fallbackHint:
          '请检查本机 API 密钥是否正确、账户余额充足且具备所选模型权限（本地 Ollama 可留空）。',
      };
    case 'rate_limit':
      return {
        title: '触发接口限流（HTTP 429）',
        fallbackHint:
          '请求频率或免费体验配额已达上限，请稍后重试，或切换至付费稳态档 / 本地 Ollama。',
      };
    case 'cors_or_network':
      return {
        title: '网络不可达或浏览器 CORS 被拦截（本地 Ollama 需设置 OLLAMA_ORIGINS=*）',
        fallbackHint:
          '本地 Ollama 请确认服务已启动并配置环境变量 OLLAMA_ORIGINS=* 后重启；远程接口请确认支持浏览器跨域（CORS）且网络畅通。',
      };
    case 'mixed_content':
      return {
        title: 'HTTPS → HTTP 混合内容被浏览器拦截',
        fallbackHint:
          '当前页面为 HTTPS，无法直连非本机 HTTP 端点；请改用 HTTPS 接口或本机回环地址（127.0.0.1 / localhost）。',
      };
    case 'bad_request':
      return {
        title: '请求参数被拒绝（常见为 dimensions 不兼容或模型名无效）',
        fallbackHint:
          '若接口不支持自定义 dimensions，请清空维度留空，并核对模型名称与 /v1/embeddings 路径。',
      };
    case 'timeout':
      return {
        title: '连接或响应超时',
        fallbackHint:
          '向量接口未在限时内返回结果，请检查网络或服务负载；聊天中超时会自动退回常规召回，不阻塞生成。',
      };
    case 'server':
      return {
        title: '向量服务端临时故障（HTTP 5xx）',
        fallbackHint: '远端向量服务暂时不可用，请稍后重试或切换其他服务商预设。',
      };
    case 'invalid_response':
      return {
        title: '返回格式不符合 OpenAI embeddings 规范',
        fallbackHint: '请确认接口指向兼容 OpenAI 的 /v1/embeddings 端点并返回有效非零向量。',
      };
    case 'config':
      return {
        title: '配置校验未通过',
        fallbackHint: '请核对接口地址、模型名称与维度设置后再点击测试。',
      };
    case 'aborted':
      return {
        title: '连通测试已取消',
        fallbackHint: '可随时重新点击「测试连通」。',
      };
  }
}

function formatClock(ts: number): string {
  if (!Number.isFinite(ts) || ts <= 0) return '';
  try {
    const d = new Date(ts);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  } catch {
    return '';
  }
}

function renderTelemetryHtml(t: VectorTelemetry | null, apiKey: string): string {
  if (!t) {
    return '<div class="vr-telemetry-empty">本会话尚未执行语义向量召回</div>';
  }
  const modeLabel = t.mode === 'collab' ? '记忆协作混合检索' : '独立语义召回';
  const stateLabel =
    t.state === 'ok' ? '正常' : t.state === 'fallback' ? '已降级' : '已跳过';
  const stateClass =
    t.state === 'ok' ? 'is-ok' : t.state === 'fallback' ? 'is-warn' : 'is-muted';
  const clock = formatClock(t.at);
  const metaParts: string[] = [modeLabel, `耗时 ${t.ms} ms`];
  if (typeof t.dim === 'number' && t.dim > 0) metaParts.push(`实测维度 ${t.dim}`);
  if (typeof t.zeroKeywordNew === 'number') {
    metaParts.push(`零重合词新增 ${t.zeroKeywordNew} 条`);
  }
  if (clock) metaParts.push(clock);
  const cleanDetail = t.detail ? sanitizeUiErrorDetail(t.detail, apiKey) : '';
  return `<div class="vr-telemetry-head">
    <span class="vr-telemetry-badge ${stateClass}">${esc(stateLabel)}</span>
    <strong>${esc(t.summary)}</strong>
  </div>
  <div class="vr-telemetry-meta">${esc(metaParts.join(' · '))}</div>${
    cleanDetail ? `<small class="vr-telemetry-detail">${esc(cleanDetail)}</small>` : ''
  }`;
}

export function leaveVectorRecall(): void {
  cancelCampaignBackfill();
  const leave = activeLeave;
  activeLeave = null;
  if (leave) {
    leave();
    return;
  }
  if (typeof document !== 'undefined') {
    const existing = document.getElementById(DIALOG_ID) as HTMLDialogElement | null;
    if (existing) {
      try {
        if (existing.open && typeof existing.close === 'function') existing.close();
      } catch {
        /* ignore */
      }
      existing.remove();
    }
  }
}

registerVectorRecallLeave(leaveVectorRecall);

export async function openVectorRecallDialog(deps: VectorRecallDialogDeps): Promise<void> {
  if (typeof document === 'undefined' || !document.body) return;
  if (document.getElementById(DIALOG_ID)) return;

  ensureFeedbackStyle();

  const activeStore = deps.store ?? getSharedVectorStore();
  let hostBridge = peekVectorHostBridge(deps.hostBridge);
  let draft: VectorRecallSettings = normalizeVectorSettings(
    deps.settings()?.vectorRecall ?? DEFAULT_VECTOR_RECALL_SETTINGS,
  );
  let activeTransport: VectorTransport = resolveEffectiveTransport(draft, hostBridge.available);
  let activePreset = getVectorPreset(draft.presetId);
  let hostProfiles: HostEmbedProfile[] = hostBridge.available ? hostBridge.listEmbeddingProfiles() : [];

  const presetOptionsHtml = VECTOR_PRESETS.map(
    (p) =>
      `<option value="${esc(p.id)}"${p.id === draft.presetId ? ' selected' : ''}>${esc(p.label)}</option>`,
  ).join('');

  const allowDimsInit = supportsPresetDimensions(activePreset);
  const dimsInitVal =
    allowDimsInit && draft.dimensions != null ? String(draft.dimensions) : '';
  const initialLocalKey = readEmbedApiKey();
  const isHostMode = hostBridge.available && activeTransport === 'host_profile';

  const dialog = document.createElement('dialog');
  dialog.id = DIALOG_ID;
  dialog.setAttribute('aria-label', '语义向量辅助召回');
  dialog.innerHTML = `<header>
    <strong>${symbol('recall')} <span>语义向量辅助召回</span></strong>
    <button type="button" class="vr-close" data-vr="close" aria-label="关闭" title="关闭">${symbol('close')}</button>
  </header>
  <main class="vr-main">
    <label class="vr-master">
      <input type="checkbox" id="vr-enabled"${draft.enabled ? ' checked' : ''}>
      <span>
        <b>启用语义向量辅助召回（可选）</b>
        <small>默认关闭。开启后在回合后异步增量缓存新记忆，帮主笔与记忆协作捞起零重合词的远古伏笔；超时或出错自动退回常规召回，绝不阻塞聊天。</small>
      </span>
    </label>
    <div id="vr-off-hint" class="vr-off-hint"${draft.enabled ? ' hidden' : ''}>勾选上方开关即可展开服务商与密钥配置（仅勾选不会联网，也不会产生任何费用）</div>
    <div id="vr-config-body" class="vr-body"${draft.enabled ? '' : ' hidden'}>
      <section class="vr-card vr-transport-card" id="vr-transport-card"${hostBridge.available ? '' : ' hidden'}>
        <h3>向量接入方式</h3>
        <div class="vr-mode-grid" role="radiogroup" aria-label="向量接入方式">
          <label class="vr-mode-opt${isHostMode ? ' is-active' : ''}" data-vr-mode-opt="host_profile">
            <input type="radio" name="vr-transport" value="host_profile"${isHostMode ? ' checked' : ''}>
            <span>
              <b>酒馆账号向量预设（推荐 · 跟账号走，清缓存/换设备不丢）</b>
              <small>复用当前酒馆账号 secrets.json 与服务端向量代理，密钥永久绑在账号上、浏览器不留明文。</small>
            </span>
          </label>
          <label class="vr-mode-opt${!isHostMode ? ' is-active' : ''}" data-vr-mode-opt="direct">
            <input type="radio" name="vr-transport" value="direct"${!isHostMode ? ' checked' : ''}>
            <span>
              <b>浏览器直连模式（兼容旧版酒馆 / 本地 Ollama）</b>
              <small>由浏览器直连 /v1/embeddings；量化向量自动同步至酒馆账号服务端目录（user/files/），本机浏览器 IndexedDB 仅作加速缓存，换设备不重复计费。</small>
            </span>
          </label>
        </div>
      </section>

      <section class="vr-card" id="vr-host-card"${isHostMode ? '' : ' hidden'}>
        <h3>酒馆账号向量预设</h3>
        <div class="vr-field">
          <label for="vr-host-profile">选择当前账号的 Embedding 预设</label>
          <select id="vr-host-profile" aria-label="酒馆账号向量预设"></select>
          <small id="vr-host-profile-note"></small>
        </div>
        <div class="vr-actions">
          <button type="button" class="vr-primary" data-vr="host-test">测试连通</button>
          <button type="button" data-vr="host-create-toggle">一键创建/保存硅基流动账号预设</button>
        </div>
        <div id="vr-host-create-box" class="vr-subcard" hidden>
          <div class="vr-field">
            <label for="vr-host-sf-key">硅基流动 API 密钥（将直接写入当前酒馆账号 secrets.json）</label>
            <input type="password" id="vr-host-sf-key" autocomplete="off" spellcheck="false" placeholder="粘贴 sk- / pk- 硅基流动密钥">
            <small id="vr-host-sf-key-hint">${initialLocalKey ? '检测到当前浏览器已有旧密钥，已自动预填，点击下方按钮即可一键迁移到酒馆账号。' : '密钥写入酒馆账号加密存储区，不会写入扩展设置、聊天存档或浏览器缓存。'}</small>
          </div>
          <div class="vr-grid">
            <div class="vr-field">
              <label for="vr-host-sf-model">向量模型</label>
              <input type="text" id="vr-host-sf-model" list="vr-host-sf-models" value="Qwen/Qwen3-Embedding-8B" autocomplete="off" spellcheck="false">
              <datalist id="vr-host-sf-models">
                <option value="Qwen/Qwen3-Embedding-8B"></option>
                <option value="Qwen/Qwen3-Embedding-4B"></option>
                <option value="Pro/BAAI/bge-m3"></option>
                <option value="BAAI/bge-m3"></option>
              </datalist>
            </div>
            <div class="vr-field">
              <label for="vr-host-sf-region">接入节点</label>
              <select id="vr-host-sf-region" aria-label="硅基流动接入节点">
                <option value="cn" selected>中国大陆（api.siliconflow.cn · 推荐）</option>
                <option value="">国际节点（api.siliconflow.com）</option>
              </select>
            </div>
          </div>
          <div class="vr-field">
            <label for="vr-host-sf-name">账号预设名称</label>
            <input type="text" id="vr-host-sf-name" value="WorldLoom 硅基流动" autocomplete="off" spellcheck="false">
          </div>
          <label class="vr-inline-check">
            <input type="checkbox" id="vr-host-sf-clear-local" checked>
            <span>写入账号并绑定后，自动清除浏览器 localStorage 旧密钥残留</span>
          </label>
          <div class="vr-actions">
            <button type="button" class="vr-primary" data-vr="host-create-save">写入账号并绑定预设</button>
            <button type="button" data-vr="host-create-cancel">取消</button>
          </div>
          <div id="vr-host-create-status" role="status" aria-live="polite"></div>
        </div>
        <div id="vr-host-test-result" role="status" aria-live="polite"></div>
      </section>

      <div id="vr-direct-wrap"${isHostMode ? ' hidden' : ''}>
      <section class="vr-card">
        <h3>服务商与模型配置</h3>
        <div class="vr-field">
          <label for="vr-preset">向量服务商预设</label>
          <select id="vr-preset" aria-label="向量服务商预设">${presetOptionsHtml}</select>
          <small id="vr-preset-note">${esc(activePreset.note)}</small>
        </div>
        <div class="vr-field">
          <label for="vr-url">接口地址（Embeddings URL）</label>
          <input type="url" id="vr-url" placeholder="https://api.siliconflow.cn/v1/embeddings" autocomplete="off" spellcheck="false">
        </div>
        <div class="vr-grid">
          <div class="vr-field">
            <label for="vr-model">模型名称</label>
            <input type="text" id="vr-model" placeholder="Qwen/Qwen3-Embedding-8B" autocomplete="off" spellcheck="false">
          </div>
          <div class="vr-field">
            <label for="vr-dims">向量维度（dimensions）</label>
            <input type="text" id="vr-dims" inputmode="numeric" placeholder="留空表示不传 dimensions"${allowDimsInit ? '' : ' disabled'}>
            <small id="vr-dims-note"></small>
          </div>
        </div>
        <div id="vr-model-switch-note" class="vr-note"></div>
      </section>

      <section class="vr-card">
        <h3>本机 API 密钥与连通测试</h3>
        <div class="vr-key-row">
          <input type="password" id="vr-apikey" autocomplete="off" spellcheck="false" placeholder="支持 pk- / sk- 或任意非空令牌（本地 Ollama 可留空）">
          <button type="button" data-vr="toggle-key" aria-pressed="false">显示</button>
          <button type="button" data-vr="clear-key">清除密钥</button>
        </div>
        <small class="vr-secret-note">密钥仅存于当前浏览器本地 localStorage（独立命名空间），绝不写入聊天存档、导出备份、扩展设置或 PostgreSQL 数据库。</small>
        <div class="vr-actions">
          <button type="button" class="vr-primary" data-vr="test">测试连通</button>
        </div>
        <div id="vr-test-result" role="status" aria-live="polite"></div>
      </section>
      </div>

      <section class="vr-card">
        <h3 id="vr-cache-title">${isHostMode ? '本局语义索引与酒馆服务端缓存' : '本局语义索引与本地缓存'}</h3>
        <div id="vr-stats" class="vr-stats" role="status">当前局可索引 0 条 · 已缓存 0 条 · 待补建 0 条</div>
        <div id="vr-progress" class="vr-progress" hidden>
          <progress id="vr-progress-bar" max="1" value="0"></progress>
          <span id="vr-progress-text"></span>
          <button type="button" data-vr="cancel-backfill">暂停 / 取消</button>
        </div>
        <div class="vr-actions">
          <button type="button" data-vr="backfill" disabled>补建本局语义索引</button>
          <button type="button" class="vr-danger" data-vr="clear-cache-start">${isHostMode ? '清空本局服务端向量缓存' : '清空本局当前连接的向量缓存'}</button>
        </div>
        <details><summary>认领旧记忆缓存 · 仅直连模式</summary>
          <p>只复用本机同一连接、同一模型且内容与本分支已知记忆完全匹配的计算结果。不能证明旧记录原来属于谁，不转入旧文字。只复制缺少的条目，保留原件，不调用模型。换连接或归属不清的旧库不处理。</p>
          <div class="vr-actions">
            <button type="button" data-vr="claim-preview">核对本分支可复用的条目</button>
            <button type="button" data-vr="claim-confirm" hidden>确认复制到本分支</button>
          </div><p id="vr-claim-result" role="status"></p>
        </details>
        <div id="vr-clear-confirm" class="vr-confirm" role="alertdialog" aria-label="确认清空向量缓存" hidden>
          <p id="vr-clear-confirm-text">仅清理当前分支在此连接的向量缓存及其账号副本。其他分支、其他连接和无归属的旧缓存保留。重新补建可能产生模型费用。<strong>聊天记录、账本状态、历史包与世界观数据均不受影响</strong>；清空后可随时重新补建本局语义索引。</p>
          <div class="vr-actions">
            <button type="button" class="vr-danger" data-vr="clear-cache-confirm">确认清空缓存</button>
            <button type="button" data-vr="clear-cache-cancel">取消</button>
          </div>
        </div>
      </section>

      <section class="vr-card">
        <h3>最近一次语义向量召回</h3>
        <div id="vr-telemetry" class="vr-telemetry" role="status" aria-live="polite"></div>
      </section>
    </div>
  </main>
  <footer class="vr-footer">
    <span class="vr-footer-note" id="vr-footer-note">${isHostMode ? '修改即时自动保存 · 密钥随酒馆账号安全保存' : '修改即时自动保存 · 密钥仅存当前浏览器'}</span>
    <button type="button" class="vr-primary vr-done" data-act="vr-done">完成</button>
  </footer>`;

  const enabledInput = dialog.querySelector<HTMLInputElement>('#vr-enabled')!;
  const offHint = dialog.querySelector<HTMLElement>('#vr-off-hint')!;
  const configBody = dialog.querySelector<HTMLElement>('#vr-config-body')!;
  const transportCard = dialog.querySelector<HTMLElement>('#vr-transport-card')!;
  const hostCard = dialog.querySelector<HTMLElement>('#vr-host-card')!;
  const directWrap = dialog.querySelector<HTMLElement>('#vr-direct-wrap')!;
  const hostProfileSelect = dialog.querySelector<HTMLSelectElement>('#vr-host-profile')!;
  const hostProfileNote = dialog.querySelector<HTMLElement>('#vr-host-profile-note')!;
  const hostTestBtn = dialog.querySelector<HTMLButtonElement>('[data-vr="host-test"]')!;
  const hostTestResultEl = dialog.querySelector<HTMLElement>('#vr-host-test-result')!;
  const hostCreateBox = dialog.querySelector<HTMLElement>('#vr-host-create-box')!;
  const hostSfKeyInput = dialog.querySelector<HTMLInputElement>('#vr-host-sf-key')!;
  const hostSfModelInput = dialog.querySelector<HTMLInputElement>('#vr-host-sf-model')!;
  const hostSfRegionSelect = dialog.querySelector<HTMLSelectElement>('#vr-host-sf-region')!;
  const hostSfNameInput = dialog.querySelector<HTMLInputElement>('#vr-host-sf-name')!;
  const hostSfClearLocalInput = dialog.querySelector<HTMLInputElement>('#vr-host-sf-clear-local')!;
  const hostCreateSaveBtn = dialog.querySelector<HTMLButtonElement>('[data-vr="host-create-save"]')!;
  const hostCreateStatusEl = dialog.querySelector<HTMLElement>('#vr-host-create-status')!;
  const cacheTitleEl = dialog.querySelector<HTMLElement>('#vr-cache-title')!;
  const footerNoteEl = dialog.querySelector<HTMLElement>('#vr-footer-note')!;
  const presetSelect = dialog.querySelector<HTMLSelectElement>('#vr-preset')!;
  const presetNote = dialog.querySelector<HTMLElement>('#vr-preset-note')!;
  const urlInput = dialog.querySelector<HTMLInputElement>('#vr-url')!;
  const modelInput = dialog.querySelector<HTMLInputElement>('#vr-model')!;
  const dimsInput = dialog.querySelector<HTMLInputElement>('#vr-dims')!;
  const dimsNote = dialog.querySelector<HTMLElement>('#vr-dims-note')!;
  const modelSwitchNote = dialog.querySelector<HTMLElement>('#vr-model-switch-note')!;
  const apiKeyInput = dialog.querySelector<HTMLInputElement>('#vr-apikey')!;
  const toggleKeyBtn = dialog.querySelector<HTMLButtonElement>('[data-vr="toggle-key"]')!;
  const testBtn = dialog.querySelector<HTMLButtonElement>('[data-vr="test"]')!;
  const testResultEl = dialog.querySelector<HTMLElement>('#vr-test-result')!;
  const statsEl = dialog.querySelector<HTMLElement>('#vr-stats')!;
  const progressBox = dialog.querySelector<HTMLElement>('#vr-progress')!;
  const progressBar = dialog.querySelector<HTMLProgressElement>('#vr-progress-bar')!;
  const progressText = dialog.querySelector<HTMLElement>('#vr-progress-text')!;
  const cancelBackfillBtn = dialog.querySelector<HTMLButtonElement>('[data-vr="cancel-backfill"]')!;
  const backfillBtn = dialog.querySelector<HTMLButtonElement>('[data-vr="backfill"]')!;
  const clearStartBtn = dialog.querySelector<HTMLButtonElement>('[data-vr="clear-cache-start"]')!;
  const clearConfirmBox = dialog.querySelector<HTMLElement>('#vr-clear-confirm')!;
  const clearConfirmBtn = dialog.querySelector<HTMLButtonElement>('[data-vr="clear-cache-confirm"]')!;
  const clearCancelBtn = dialog.querySelector<HTMLButtonElement>('[data-vr="clear-cache-cancel"]')!;
  const telemetryEl = dialog.querySelector<HTMLElement>('#vr-telemetry')!;

  // Explicitly sync control properties (ensures MiniDOM & real DOM match identically).
  enabledInput.checked = draft.enabled;
  setHidden(configBody, !draft.enabled);
  setHidden(transportCard, !hostBridge.available);
  setHidden(hostCard, !isHostMode);
  setHidden(directWrap, isHostMode);
  presetSelect.value = draft.presetId;
  urlInput.value = draft.baseUrl;
  modelInput.value = draft.model;
  dimsInput.value = dimsInitVal;
  setDisabled(dimsInput, !allowDimsInit);
  apiKeyInput.value = initialLocalKey;
  apiKeyInput.type = 'password';
  apiKeyInput.setAttribute('type', 'password');
  hostSfKeyInput.value = initialLocalKey;
  hostSfKeyInput.type = 'password';
  hostSfKeyInput.setAttribute('type', 'password');
  hostSfModelInput.value = draft.model || 'Qwen/Qwen3-Embedding-8B';
  hostSfClearLocalInput.checked = true;

  let disposed = false;
  let probing = false;
  let savingHostProfile = false;
  let clearing = false;
  let backfillRunning = getBackfillProgress().running;
  let probeAc: AbortController | null = null;
  let unsubTelemetry: (() => void) | null = null;
  let statsSeq = 0;
  let lastStats: CampaignVectorStats = {
    totalEligible: 0,
    cachedCount: 0,
    pendingCount: 0,
    storeCount: 0,
  };

  const hasActiveBoundCampaign = (): boolean => {
    const camp = deps.host.getCampaign?.() ?? deps.engine.campaign?.();
    if (!camp || camp.enabled === false) return false;
    return Boolean(deps.engine.current?.index);
  };

  const normalizedDraft = (): VectorRecallSettings => normalizeVectorSettings(draft);
  const clearTarget=()=>JSON.stringify([deps.host.localMemoryScope?.(),deps.host.chatId?.(),deps.engine.campaign()?.branchId,normalizedDraft()]);
  let confirmedTarget='';
  const claimResult=dialog.querySelector<HTMLElement>('#vr-claim-result')!;
  const claimButton=dialog.querySelector<HTMLButtonElement>('[data-vr="claim-confirm"]')!;
  let claim:Awaited<ReturnType<typeof previewLegacyVectors>>|undefined;
  const resetClaim=()=>{claim=undefined;claimButton.hidden=true;claimResult.textContent='';};
  dialog.addEventListener('input',resetClaim);
  dialog.addEventListener('change',resetClaim);
  const clearText=dialog.querySelector<HTMLElement>('#vr-clear-confirm-text')!;
  const clearHelp=clearText.textContent??'';

  const persistNonSecretConfig = () => {
    const next = normalizedDraft();
    draft = next;
    deps.settings().vectorRecall = {
      enabled: next.enabled,
      presetId: next.presetId,
      baseUrl: next.baseUrl,
      model: next.model,
      dimensions: next.dimensions,
      ...(next.transport ? { transport: next.transport } : {}),
      ...(next.hostEmbedProfileId ? { hostEmbedProfileId: next.hostEmbedProfileId } : {}),
    };
    deps.saveSettings();
    deps.onChanged?.();
  };

  const renderHostProfileSelect = () => {
    if (!hostBridge.available) return;
    hostProfiles = hostBridge.listEmbeddingProfiles();
    const curId = draft.hostEmbedProfileId || '';
    const options = [
      `<option value="">${hostProfiles.length ? '请选择一个酒馆账号向量预设…' : '当前账号尚无向量预设（点击下方一键创建）'}</option>`,
      ...hostProfiles.map((p) => {
        const label = `${p.name} · ${p.source}${p.model ? ` / ${p.model}` : ''}`;
        return `<option value="${esc(p.id)}"${p.id === curId ? ' selected' : ''}>${esc(label)}</option>`;
      }),
    ];
    hostProfileSelect.innerHTML = options.join('');
    hostProfileSelect.value = hostProfiles.some((p) => p.id === curId) ? curId : '';
    const selected = hostProfiles.find((p) => p.id === hostProfileSelect.value) || null;
    if (selected) {
      const m = String(selected.model || draft.model || '').trim();
      const th = defaultSimilarityThreshold(m);
      const q3 = isQwen3EmbeddingModel(m) ? 'Qwen3 非对称查询前缀已启用' : '标准对称向量';
      hostProfileNote.textContent = `已绑定账号预设「${selected.name}」（来源 ${selected.source}${m ? ` · 模型 ${m}` : ''} · 校准阈值 ${th.toFixed(2)} · ${q3}）。密钥保存在酒馆服务端账号中，清浏览器缓存或换设备均自动随账号同步。`;
    } else {
      hostProfileNote.textContent = '尚未选择酒馆账号向量预设。可从下拉菜单选择已有预设，或点击下方「一键创建/保存硅基流动账号预设」。';
    }
  };

  const applyTransportView = () => {
    const hostOn = hostBridge.available && activeTransport === 'host_profile';
    setHidden(hostCard, !hostOn);
    setHidden(directWrap, hostOn);
    cacheTitleEl.textContent = hostOn ? '本局语义索引与酒馆服务端缓存' : '本局语义索引与本地缓存';
    clearStartBtn.textContent = hostOn ? '清空本局服务端向量缓存' : '清空本局当前连接的向量缓存';
    footerNoteEl.textContent = hostOn
      ? '修改即时自动保存 · 密钥随酒馆账号安全保存'
      : '修改即时自动保存 · 密钥仅存当前浏览器';
    for (const opt of dialog.querySelectorAll<HTMLElement>('[data-vr-mode-opt]')) {
      const m = opt.dataset.vrModeOpt;
      const on = m === (hostOn ? 'host_profile' : 'direct');
      opt.classList.toggle('is-active', on);
      const radio = opt.querySelector<HTMLInputElement>('input[type="radio"]');
      if (radio) radio.checked = on;
    }
  };

  const syncDimsControl = (preset: VectorPreset) => {
    const allow = supportsPresetDimensions(preset);
    setDisabled(dimsInput, !allow);
    if (!allow) {
      dimsInput.value = '';
      setFieldError(dimsInput, '');
      dimsNote.textContent = UNSUPPORTED_DIMS_NOTE;
    } else {
      dimsNote.textContent =
        preset.id === 'custom'
          ? `留空表示不传 dimensions；填写时需为 1～${MAX_VECTOR_DIMENSIONS} 的正整数。`
          : `支持自定义输出维度（1～${MAX_VECTOR_DIMENSIONS}），留空表示使用接口默认维度。`;
    }
  };

  const renderModelSwitchNote = () => {
    const cfg = normalizedDraft();
    const activeModel = cfg.model.trim() || activePreset.model;
    const threshold = defaultSimilarityThreshold(activeModel);
    const qwen3 = isQwen3EmbeddingModel(activeModel);
    const reqDim = resolveRequestDimensions(cfg);
    const prefixNote = qwen3
      ? 'Qwen3 非对称查询前缀：已启用（仅查询附加 Instruct，文档与连通测试不加前缀）'
      : '非对称查询前缀：不适用（标准对称向量）';
    const dimNote =
      reqDim !== undefined
        ? `当前请求维度：dimensions=${reqDim}`
        : '当前请求维度：省略 dimensions（按服务商默认维度）';
    modelSwitchNote.textContent = `本地缓存按「文本哈希 + 接口 + 模型 + 实测维度」内容寻址，切换模型或维度自动隔离、不会污染旧向量。校准阈值：${threshold.toFixed(2)} · ${prefixNote} · ${dimNote}。`;
  };

  const syncActionButtons = () => {
    const hostOn = hostBridge.available && activeTransport === 'host_profile';
    const hostReady = !hostOn || Boolean(draft.hostEmbedProfileId && hostBridge.getEmbeddingProfileById(draft.hostEmbedProfileId));
    const canBackfill =
      hasActiveBoundCampaign() && hostReady && lastStats.pendingCount > 0 && !backfillRunning && !clearing;
    setDisabled(backfillBtn, !canBackfill);
    setDisabled(clearStartBtn, backfillRunning || clearing);
    setDisabled(clearConfirmBtn, clearing);
    setDisabled(testBtn, probing);
    setDisabled(hostTestBtn, probing || !hostReady);
    setDisabled(hostCreateSaveBtn, savingHostProfile);
  };

  const renderStats = (stats: CampaignVectorStats) => {
    lastStats = stats;
    const hostOn = hostBridge.available && activeTransport === 'host_profile';
    if (hasActiveBoundCampaign()) {
      statsEl.textContent = `当前局可索引 ${stats.totalEligible} 条 · 已缓存 ${stats.cachedCount} 条 · 待补建 ${stats.pendingCount} 条`;
    } else {
      statsEl.textContent = hostOn
        ? '当前未绑定活动剧情局 · 当前局可索引 0 条 · 已缓存 0 条 · 待补建 0 条'
        : `当前未绑定活动剧情局 · 当前局可索引 0 条 · 已缓存 0 条 · 待补建 0 条`;
    }
    syncActionButtons();
  };

  const refreshStats = async (): Promise<void> => {
    const seq = ++statsSeq;
    try {
      const stats = await inspectCampaignVectorStats(deps.engine, normalizedDraft(), activeStore, {
        host: deps.host,
        hostBridge,
      });
      if (disposed || !dialog.isConnected || seq !== statsSeq) return;
      renderStats(stats);
    } catch {
      if (disposed || !dialog.isConnected || seq !== statsSeq) return;
      renderStats({ totalEligible: 0, cachedCount: 0, pendingCount: 0, storeCount: 0 });
    }
  };

  const renderBackfillProgress = (p: BackfillProgress) => {
    backfillRunning = p.running;
    const maxVal = Math.max(1, p.total);
    const curVal = Math.min(p.done, maxVal);
    progressBar.max = maxVal;
    progressBar.value = curVal;
    progressBar.setAttribute('max', String(maxVal));
    progressBar.setAttribute('value', String(curVal));

    if (p.running) {
      setHidden(progressBox, false);
      setHidden(cancelBackfillBtn, false);
      setDisabled(cancelBackfillBtn, false);
      const failPart = p.failed > 0 ? ` · 失败 ${p.failed}` : '';
      progressText.textContent = `正在补建语义索引：${p.done} / ${p.total}（新增 ${p.embedded} · 跳过已缓存 ${p.cachedSkipped}${failPart}）`;
    } else if (p.error) {
      setHidden(progressBox, false);
      setHidden(cancelBackfillBtn, true);
      const cleanErr = sanitizeUiErrorDetail(p.error, apiKeyInput.value);
      progressText.textContent = `补建中断（已写入 ${p.embedded} · 跳过 ${p.cachedSkipped} · 失败 ${p.failed}）：${cleanErr}`;
    } else if (p.cancelled) {
      setHidden(progressBox, false);
      setHidden(cancelBackfillBtn, true);
      progressText.textContent = `已取消补建：已完成 ${p.done} / ${p.total}（新增 ${p.embedded}，已保留可随时续建）`;
    } else if (p.total > 0) {
      setHidden(progressBox, false);
      setHidden(cancelBackfillBtn, true);
      const failPart = p.failed > 0 ? ` · 失败 ${p.failed}` : '';
      progressText.textContent = `补建完成：${p.done} / ${p.total}（新增 ${p.embedded} · 跳过已缓存 ${p.cachedSkipped}${failPart}）`;
    } else {
      setHidden(progressBox, true);
    }
    syncActionButtons();
  };

  const renderTelemetry = (t: VectorTelemetry | null) => {
    telemetryEl.classList.toggle('is-ok', t?.state === 'ok');
    telemetryEl.classList.toggle('is-warn', t?.state === 'fallback');
    const c=deps.engine.campaign?.();
    const safe=t&&c&&!c.uiPreferences?.spoilers
      ? {...t,summary:t.state==='ok'?'向量命中及用量概况':'本轮未完成向量检索',detail:''}:t;
    telemetryEl.innerHTML=renderTelemetryHtml(safe,apiKeyInput.value);
  };

  const validateUrlField = (): boolean => {
    const res = sanitizeEndpointUrl(urlInput.value);
    if (!res.ok) {
      setFieldError(urlInput, res.error);
      return false;
    }
    setFieldError(urlInput, '');
    draft.baseUrl = res.url;
    return true;
  };

  const validateModelField = (): boolean => {
    const trimmed = modelInput.value.trim();
    if (!trimmed) {
      setFieldError(modelInput, '向量模型名称不能为空。');
      return false;
    }
    setFieldError(modelInput, '');
    draft.model = trimmed;
    return true;
  };

  const validateDimsField = (): boolean => {
    const allow = supportsPresetDimensions(activePreset);
    const res = parseDimensionsInput(dimsInput.value, allow);
    if (!res.ok) {
      setFieldError(dimsInput, res.error);
      return false;
    }
    setFieldError(dimsInput, '');
    draft.dimensions = res.value;
    return true;
  };

  const validateAllFields = (): boolean => {
    const urlOk = validateUrlField();
    const modelOk = validateModelField();
    const dimsOk = validateDimsField();
    if (!urlOk) {
      urlInput.focus?.();
      return false;
    }
    if (!modelOk) {
      modelInput.focus?.();
      return false;
    }
    if (!dimsOk) {
      dimsInput.focus?.();
      return false;
    }
    return true;
  };

  const abortProbe = () => {
    if (probeAc) {
      probeAc.abort();
      probeAc = null;
    }
    probing = false;
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    abortProbe();
    unsubTelemetry?.();
    unsubTelemetry = null;
    if (activeLeave === leaveSelf) {
      activeLeave = null;
    }
    dialog.remove();
  };

  const closeDialog = (cancelBackfill: boolean) => {
    if (cancelBackfill) {
      cancelCampaignBackfill();
    }
    abortProbe();
    if (dialog.open && typeof dialog.close === 'function') {
      dialog.close();
    } else {
      dispose();
    }
  };

  const leaveSelf = () => {
    closeDialog(true);
  };
  activeLeave = leaveSelf;

  // Initial sync of non-network UI notes, progress & telemetry.
  renderHostProfileSelect();
  applyTransportView();
  syncDimsControl(activePreset);
  renderModelSwitchNote();
  renderTelemetry(getLastVectorTelemetry());
  const initialProgress = getBackfillProgress();
  if (initialProgress.running) {
    renderBackfillProgress(initialProgress);
  }
  syncActionButtons();

  // Transport mode switch (Luker host_profile <-> direct browser mode)
  for (const radio of dialog.querySelectorAll<HTMLInputElement>('input[name="vr-transport"]')) {
    radio.addEventListener('change', () => {
      if (!radio.checked || !hostBridge.available) return;
      abortProbe();
      testBtn.textContent = '测试连通';
      hostTestBtn.textContent = '测试连通';
      testResultEl.innerHTML = '';
      hostTestResultEl.innerHTML = '';
      activeTransport = radio.value === 'host_profile' ? 'host_profile' : 'direct';
      draft.transport = activeTransport;
      if (activeTransport === 'host_profile' && !draft.hostEmbedProfileId && hostProfiles.length) {
        const sf = hostProfiles.find((p) => p.source === 'siliconflow') || hostProfiles[0];
        if (sf) {
          draft.hostEmbedProfileId = sf.id;
          if (sf.model) draft.model = sf.model;
        }
      }
      renderHostProfileSelect();
      applyTransportView();
      persistNonSecretConfig();
      syncActionButtons();
      void refreshStats();
    });
  }

  hostProfileSelect.addEventListener('change', () => {
    abortProbe();
    hostTestBtn.textContent = '测试连通';
    hostTestResultEl.innerHTML = '';
    const id = hostProfileSelect.value.trim();
    draft.hostEmbedProfileId = id || undefined;
    const hit = id ? hostBridge.getEmbeddingProfileById(id) : null;
    if (hit?.model) draft.model = hit.model;
    renderHostProfileSelect();
    persistNonSecretConfig();
    syncActionButtons();
    void refreshStats();
  });

  unsubTelemetry = subscribeVectorTelemetry((next) => {
    if (disposed || !dialog.isConnected) return;
    renderTelemetry(next);
  });

  // Master toggle (0 network calls, zero auto-backfill).
  enabledInput.addEventListener('change', () => {
    const nextEnabled = Boolean(enabledInput.checked);
    draft.enabled = nextEnabled;
    setHidden(offHint, nextEnabled);
    setHidden(configBody, !nextEnabled);
    if (!nextEnabled) {
      abortProbe();
      testBtn.textContent = '测试连通';
      syncActionButtons();
    }
    persistNonSecretConfig();
    renderModelSwitchNote();
    void refreshStats();
  });

  // Preset switch (fills defaults, disables dimensions when unsupported, 0 network calls).
  presetSelect.addEventListener('change', () => {
    abortProbe();
    testBtn.textContent = '测试连通';
    testResultEl.innerHTML = '';

    activePreset = getVectorPreset(presetSelect.value);
    presetNote.textContent = activePreset.note;
    draft.presetId = activePreset.id;
    draft.baseUrl = activePreset.baseUrl;
    draft.model = activePreset.model;
    draft.dimensions = supportsPresetDimensions(activePreset) ? activePreset.dimensions : null;

    urlInput.value = draft.baseUrl;
    modelInput.value = draft.model;
    dimsInput.value = draft.dimensions != null ? String(draft.dimensions) : '';
    clearFieldErrors(configBody);
    syncDimsControl(activePreset);
    persistNonSecretConfig();
    renderModelSwitchNote();
    syncActionButtons();
    void refreshStats();
  });

  const handleUrlEdit = (normalizeInputText: boolean) => {
    if (!validateUrlField()) return;
    if (normalizeInputText) {
      urlInput.value = draft.baseUrl;
    }
    persistNonSecretConfig();
    renderModelSwitchNote();
    void refreshStats();
  };
  urlInput.addEventListener('input', () => handleUrlEdit(false));
  urlInput.addEventListener('change', () => handleUrlEdit(true));

  const handleModelEdit = () => {
    if (!validateModelField()) return;
    persistNonSecretConfig();
    renderModelSwitchNote();
    void refreshStats();
  };
  modelInput.addEventListener('input', handleModelEdit);
  modelInput.addEventListener('change', handleModelEdit);

  const handleDimsEdit = () => {
    if (!validateDimsField()) return;
    persistNonSecretConfig();
    renderModelSwitchNote();
    void refreshStats();
  };
  dimsInput.addEventListener('input', handleDimsEdit);
  dimsInput.addEventListener('change', handleDimsEdit);

  // API key writes ONLY to local-only localStorage namespace — NEVER to deps.settings().
  const persistLocalApiKey = () => {
    writeEmbedApiKey(apiKeyInput.value);
  };
  apiKeyInput.addEventListener('input', persistLocalApiKey);
  apiKeyInput.addEventListener('change', persistLocalApiKey);
  apiKeyInput.addEventListener('blur', persistLocalApiKey);

  // Dialog-level click dispatcher covering backdrop close & every data-vr action.
  dialog.addEventListener('click', (ev) => {
    if (ev.target === dialog) {
      closeDialog(false);
      return;
    }
    const target = ev.target as HTMLElement | null;
    const doneBtn = target?.closest<HTMLButtonElement>('[data-act="vr-done"]');
    if (doneBtn && !doneBtn.disabled) {
      closeDialog(false);
      return;
    }
    const btn = target?.closest<HTMLButtonElement>('[data-vr]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.vr;

    if (act === 'close') {
      closeDialog(false);
      return;
    }

    if (act === 'toggle-key') {
      const nextShow = apiKeyInput.type !== 'text';
      apiKeyInput.type = nextShow ? 'text' : 'password';
      apiKeyInput.setAttribute('type', nextShow ? 'text' : 'password');
      toggleKeyBtn.setAttribute('aria-pressed', nextShow ? 'true' : 'false');
      toggleKeyBtn.textContent = nextShow ? '隐藏' : '显示';
      return;
    }

    if (act === 'clear-key') {
      clearEmbedApiKey();
      apiKeyInput.value = '';
      apiKeyInput.type = 'password';
      apiKeyInput.setAttribute('type', 'password');
      toggleKeyBtn.setAttribute('aria-pressed', 'false');
      toggleKeyBtn.textContent = '显示';
      testResultEl.innerHTML = '';
      return;
    }

    if (act === 'test') {
      if (probing) return;
      if (!validateAllFields()) {
        testResultEl.innerHTML = '';
        return;
      }
      persistNonSecretConfig();
      const apiKey = apiKeyInput.value.trim();
      writeEmbedApiKey(apiKey);

      abortProbe();
      probing = true;
      const ac = new AbortController();
      probeAc = ac;
      testBtn.textContent = '正在测试…';
      syncActionButtons();
      testResultEl.innerHTML = '';

      void (async () => {
        try {
          const res = await probeEmbeddingConnection({
            settings: normalizedDraft(),
            apiKey,
            signal: ac.signal,
            fetchImpl: deps.fetchImpl,
            pageProtocol: deps.pageProtocol,
          });
          if (disposed || !dialog.isConnected || probeAc !== ac) return;
          if (res.ok) {
            testResultEl.innerHTML = `<div class="vr-ok-box">连通正常 · 实测维度 ${res.dim} · 耗时 ${res.ms} ms</div>`;
          } else {
            const info = describeProbeError(res.code);
            const safeHint = sanitizeUiErrorDetail(res.hint || info.fallbackHint, apiKey);
            const safeDetail = sanitizeUiErrorDetail(res.message, apiKey);
            testResultEl.innerHTML = `<div class="vr-err-card" data-err-code="${esc(res.code)}" role="alert">
              <strong>${esc(info.title)}</strong>
              <p>${esc(safeHint || info.fallbackHint)}</p>
              <details><summary>查看脱敏诊断详情</summary><pre>${esc(safeDetail || '无附加诊断信息。')}</pre></details>
            </div>`;
          }
        } catch (err) {
          if (disposed || !dialog.isConnected || probeAc !== ac) return;
          const info = describeProbeError('cors_or_network');
          const safeDetail = sanitizeUiErrorDetail(
            err instanceof Error ? err.message : String(err),
            apiKey,
          );
          testResultEl.innerHTML = `<div class="vr-err-card" data-err-code="cors_or_network" role="alert">
            <strong>${esc(info.title)}</strong>
            <p>${esc(info.fallbackHint)}</p>
            <details><summary>查看脱敏诊断详情</summary><pre>${esc(safeDetail || '无附加诊断信息。')}</pre></details>
          </div>`;
        } finally {
          if (probeAc === ac) {
            probeAc = null;
          }
          probing = false;
          if (!disposed && dialog.isConnected) {
            testBtn.textContent = '测试连通';
            syncActionButtons();
          }
        }
      })();
      return;
    }

    if (act === 'host-create-toggle') {
      const nextHide = !hostCreateBox.hidden;
      setHidden(hostCreateBox, nextHide);
      if (!nextHide) {
        if (!hostSfKeyInput.value.trim()) hostSfKeyInput.value = readEmbedApiKey();
        hostCreateStatusEl.innerHTML = '';
        hostSfKeyInput.focus?.();
      }
      return;
    }

    if (act === 'host-create-cancel') {
      setHidden(hostCreateBox, true);
      hostCreateStatusEl.innerHTML = '';
      return;
    }

    if (act === 'host-create-save') {
      if (savingHostProfile) return;
      const rawKey = hostSfKeyInput.value.trim();
      const rawModel = hostSfModelInput.value.trim() || 'Qwen/Qwen3-Embedding-8B';
      const rawName = hostSfNameInput.value.trim() || 'WorldLoom 硅基流动';
      const region: 'cn' | '' = hostSfRegionSelect.value === '' ? '' : 'cn';
      const clearLocal = Boolean(hostSfClearLocalInput.checked);
      if (!rawKey) {
        hostCreateStatusEl.innerHTML = '<div class="vr-err-card" role="alert"><strong>请先填写硅基流动 API 密钥</strong><p>输入您的硅基流动密钥后，系统会自动存入当前酒馆账号并绑定向量预设。</p></div>';
        hostSfKeyInput.focus?.();
        return;
      }
      savingHostProfile = true;
      hostCreateSaveBtn.textContent = '正在写入账号…';
      syncActionButtons();
      hostCreateStatusEl.innerHTML = '';
      void (async () => {
        try {
          const saved = await saveSiliconFlowAccountProfile(hostBridge, {
            apiKey: rawKey,
            model: rawModel,
            profileName: rawName,
            endpointRegion: region,
            existingProfileId: draft.hostEmbedProfileId,
            clearLocalStorageKey: clearLocal,
          });
          if (disposed || !dialog.isConnected) return;
          draft.transport = 'host_profile';
          draft.hostEmbedProfileId = saved.profile.id;
          draft.model = saved.profile.model || rawModel;
          activeTransport = 'host_profile';
          hostSfKeyInput.value = '';
          if (saved.clearedLocalKey) {
            apiKeyInput.value = '';
          }
          renderHostProfileSelect();
          applyTransportView();
          persistNonSecretConfig();
          setHidden(hostCreateBox, true);
          hostTestResultEl.innerHTML = `<div class="vr-ok-box">已将密钥存入酒馆账号并绑定预设「${esc(saved.profile.name)}」（${esc(draft.model)}）${saved.clearedLocalKey ? ' · 已清理浏览器旧密钥残留' : ''}。</div>`;
          await refreshStats();
        } catch (err) {
          if (disposed || !dialog.isConnected) return;
          const safeDetail = sanitizeUiErrorDetail(
            err instanceof Error ? err.message : String(err),
            rawKey,
          );
          hostCreateStatusEl.innerHTML = `<div class="vr-err-card" role="alert"><strong>保存账号向量预设失败</strong><p>${esc(safeDetail || '请确认当前酒馆账号已登录并支持保存密钥。')}</p></div>`;
        } finally {
          savingHostProfile = false;
          if (!disposed && dialog.isConnected) {
            hostCreateSaveBtn.textContent = '写入账号并绑定预设';
            syncActionButtons();
          }
        }
      })();
      return;
    }

    if (act === 'host-test') {
      if (probing) return;
      const profileId = String(draft.hostEmbedProfileId || '').trim();
      const profile = profileId ? hostBridge.getEmbeddingProfileById(profileId) : null;
      if (!profile) {
        hostTestResultEl.innerHTML = '<div class="vr-err-card" role="alert"><strong>请先选择或创建酒馆账号向量预设</strong></div>';
        return;
      }
      persistNonSecretConfig();
      abortProbe();
      probing = true;
      const ac = new AbortController();
      probeAc = ac;
      hostTestBtn.textContent = '正在测试…';
      syncActionButtons();
      hostTestResultEl.innerHTML = '';

      void (async () => {
        const started = Date.now();
        const guard = createCombinedTimeoutSignal(ac.signal, 15000);
        try {
          const res = await hostBridge.testEmbedding({ profile, signal: guard.signal });
          if (disposed || !dialog.isConnected || probeAc !== ac) return;
          const ms = Math.max(0, Date.now() - started);
          hostTestResultEl.innerHTML = `<div class="vr-ok-box">连通正常（酒馆账号代理） · 实测维度 ${res.dimensions || '未知'} · 耗时 ${ms} ms${res.model ? ` · ${esc(res.model)}` : ''}</div>`;
        } catch (err) {
          if (disposed || !dialog.isConnected || probeAc !== ac) return;
          const mapped = mapHostVectorError(err, {
            timedOut: guard.didTimeout(),
            externalAborted: ac.signal.aborted,
          });
          const info = describeProbeError(mapped.code);
          const safeDetail = sanitizeUiErrorDetail(mapped.message);
          hostTestResultEl.innerHTML = `<div class="vr-err-card" data-err-code="${esc(mapped.code)}" role="alert">
            <strong>${esc(info.title)}</strong>
            <p>${esc(mapped.hint || info.fallbackHint)}</p>
            <details><summary>查看脱敏诊断详情</summary><pre>${esc(safeDetail || '无附加诊断信息。')}</pre></details>
          </div>`;
        } finally {
          guard.dispose();
          if (probeAc === ac) probeAc = null;
          probing = false;
          if (!disposed && dialog.isConnected) {
            hostTestBtn.textContent = '测试连通';
            syncActionButtons();
          }
        }
      })();
      return;
    }

    if (act === 'backfill') {
      if (backfillRunning || clearing) return;
      if (!hasActiveBoundCampaign() || lastStats.pendingCount <= 0) return;
      const hostOn = hostBridge.available && activeTransport === 'host_profile';
      if (!hostOn && !validateAllFields()) return;

      persistNonSecretConfig();
      const apiKey = hostOn ? '' : apiKeyInput.value.trim();
      if (!hostOn) writeEmbedApiKey(apiKey);
      setHidden(clearConfirmBox, true);

      backfillRunning = true;
      syncActionButtons();

      void (async () => {
        try {
          const finalProgress = await runCampaignBackfill({
            engine: deps.engine,
            host: deps.host,
            settings: normalizedDraft(),
            apiKey,
            store: activeStore,
            hostBridge,
            fetchImpl: deps.fetchImpl,
            pageProtocol: deps.pageProtocol,
            onProgress: (p) => {
              if (disposed || !dialog.isConnected) return;
              renderBackfillProgress(p);
            },
          });
          if (!disposed && dialog.isConnected) {
            renderBackfillProgress(finalProgress);
          }
        } finally {
          backfillRunning = false;
          if (!disposed && dialog.isConnected) {
            syncActionButtons();
            await refreshStats();
          }
        }
      })();
      return;
    }

    if (act === 'cancel-backfill') {
      cancelCampaignBackfill();
      setDisabled(cancelBackfillBtn, true);
      progressText.textContent = '正在取消补建…';
      return;
    }

    if(act==='claim-preview'||act==='claim-confirm'){
      if(backfillRunning||clearing)return;
      if(activeTransport==='host_profile'||draft.transport==='host_profile'){
        resetClaim();claimResult.textContent='酒馆托管的旧集合无法核实逐条归属。仅支持直连缓存。';return;
      }
      if(!validateAllFields()){resetClaim();return;}
      clearing=true;syncActionButtons();
      const prior=claim,target=clearTarget();
      const valid=()=>!disposed&&dialog.isConnected&&clearTarget()===target;
      resetClaim();
      void (async()=>{
        try{
          if(act==='claim-preview'){
            const next=await previewLegacyVectors(deps.engine,deps.host,{...normalizedDraft(),transport:'direct'},activeStore,valid);
            if(!valid())return;
            claim=next;
            claimResult.textContent=`${next.model} · 可复制 ${next.count} 条，已有或规格不明跳过 ${next.skipped} 条。仅本分支，0 模型调用。`;
            claimButton.hidden=!next.count;
          }else if(prior){
            const count=await prior.confirm();
            if(valid()){claimResult.textContent=`已复制 ${count} 条到本分支，原件保留。`;await refreshStats();}
          }
        }catch(err){if(valid())claimResult.textContent=sanitizeUiErrorDetail(String(err),apiKeyInput.value);}
        finally{clearing=false;if(!disposed)syncActionButtons();}
      })();
      return;
    }
    if (act === 'clear-cache-start') {
      resetClaim();
      if (backfillRunning || clearing) return;
      confirmedTarget=clearTarget();
      clearText.textContent=clearHelp+' '+statsEl.textContent;
      setHidden(clearConfirmBox, false);
      clearCancelBtn.focus?.();
      return;
    }

    if (act === 'clear-cache-cancel') {
      setHidden(clearConfirmBox, true);
      return;
    }

    if (act === 'clear-cache-confirm') {
      if (backfillRunning || clearing) return;
      clearing = true;
      syncActionButtons();
      void (async () => {
        try {
          if(!confirmedTarget||clearTarget()!==confirmedTarget || deps.host.localMemoryScope?.()==='')
            throw Error('清理目标发生变化或无法确认，请取消后重新核对。');
          await clearVectorCache(activeStore, {
            settings: normalizedDraft(),
            engine: deps.engine,
            host: deps.host,
            hostBridge,
          });
          if (disposed || !dialog.isConnected) return;
          setHidden(clearConfirmBox, true);
          if (!backfillRunning) {
            setHidden(progressBox, true);
          }
          renderTelemetry(getLastVectorTelemetry());
          await refreshStats();
        } catch(err) {
          if(!disposed&&dialog.isConnected)clearText.textContent=sanitizeUiErrorDetail(String(err),apiKeyInput.value);
        } finally {
          confirmedTarget='';
          clearing = false;
          if (!disposed && dialog.isConnected) {
            syncActionButtons();
          }
        }
      })();
      return;
    }
  });

  dialog.oncancel = (ev) => {
    ev.preventDefault();
    if (!clearConfirmBox.hidden) {
      setHidden(clearConfirmBox, true);
      return;
    }
    closeDialog(false);
  };

  dialog.onclose = () => {
    dispose();
  };

  document.body.append(dialog);
  if (typeof dialog.showModal === 'function') {
    dialog.showModal();
  } else {
    dialog.open = true;
  }

  if (!hostBridge.available) {
    const probed = await loadVectorHostBridge(deps.hostBridge);
    if (!disposed && dialog.isConnected && probed.available) {
      hostBridge = probed;
      activeTransport = resolveEffectiveTransport(draft, hostBridge.available);
      setHidden(transportCard, false);
      renderHostProfileSelect();
      applyTransportView();
      syncActionButtons();
    }
  }

  await refreshStats();
}
