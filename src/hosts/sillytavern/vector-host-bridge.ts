// M28.11: Optional runtime bridge to Luker host account-level EmbeddingService,
// Connection Manager embed profiles, and account secrets.json.
// Uses runtime dynamic ESM import with variable paths so esbuild never bundles
// host modules and pure upstream SillyTavern safely degrades to `available: false`.

import { sha256 } from '../../core';
import { VectorClientError, type VectorErrorCode } from './vector-client';
import { clearEmbedApiKey } from './vector-config';
import { account } from './world-files';

export const SILICONFLOW_SECRET_KEY = 'api_key_siliconflow';

export interface HostEmbedProfile {
  id: string;
  mode: 'embed';
  name: string;
  source: string;
  model?: string;
  'secret-id'?: string;
  'api-url'?: string;
  'siliconflow-endpoint'?: string;
  [extra: string]: unknown;
}

export interface HostVectorInsertItem {
  hash: number;
  text: string;
  index: number;
  metadata?: Record<string, unknown>;
}

export interface HostVectorQueryHit {
  hash?: number;
  score?: number;
  text?: string;
  index?: number;
  metadata?: Record<string, unknown>;
  itemId?: string;
  kind?: string;
  textHash?: string;
  [extra: string]: unknown;
}

export interface HostVectorQueryResponse {
  metadata?: HostVectorQueryHit[];
  hashes?: number[];
}

export interface VectorHostBridge {
  available: boolean;
  listEmbeddingProfiles(): HostEmbedProfile[];
  getEmbeddingProfileById(id: string): HostEmbedProfile | null;
  upsertEmbeddingProfile(profile: Partial<HostEmbedProfile> & { name: string; source: string }): HostEmbedProfile | null;
  writeSecret(key: string, value: string, label?: string): Promise<string | null>;
  testEmbedding(args: { profile: string | HostEmbedProfile; signal?: AbortSignal }): Promise<{ dimensions: number; model: string }>;
  listHashes(args: { profile: string | HostEmbedProfile; collectionId: string; signal?: AbortSignal }): Promise<number[]>;
  insert(args: { profile: string | HostEmbedProfile; collectionId: string; items: HostVectorInsertItem[]; signal?: AbortSignal }): Promise<void>;
  query(args: {
    profile: string | HostEmbedProfile;
    collectionId: string;
    searchText: string;
    topK?: number;
    threshold?: number;
    signal?: AbortSignal;
  }): Promise<HostVectorQueryResponse>;
  deleteByHashes(args: { profile: string | HostEmbedProfile; collectionId: string; hashes: number[]; signal?: AbortSignal }): Promise<void>;
  purgeCollection(args: { collectionId: string; signal?: AbortSignal }): Promise<void>;
}

const UNAVAILABLE_BRIDGE: VectorHostBridge = {
  available: false,
  listEmbeddingProfiles: () => [],
  getEmbeddingProfileById: () => null,
  upsertEmbeddingProfile: () => null,
  writeSecret: async () => null,
  testEmbedding: async () => { throw new VectorClientError('config', '当前宿主不支持酒馆账号级向量服务。'); },
  listHashes: async () => { throw new VectorClientError('config', '当前宿主不支持酒馆账号级向量服务。'); },
  insert: async () => { throw new VectorClientError('config', '当前宿主不支持酒馆账号级向量服务。'); },
  query: async () => { throw new VectorClientError('config', '当前宿主不支持酒馆账号级向量服务。'); },
  deleteByHashes: async () => { throw new VectorClientError('config', '当前宿主不支持酒馆账号级向量服务。'); },
  purgeCollection: async () => { throw new VectorClientError('config', '当前宿主不支持酒馆账号级向量服务。'); },
};

let cachedRuntimeBridge: VectorHostBridge | null = null;
let runtimeProbePromise: Promise<VectorHostBridge> | null = null;
let testBridgeOverride: VectorHostBridge | null = null;

/** Test-only injection hook so unit tests can mock Luker host modules deterministically. */
export function setVectorHostBridgeOverride(bridge: VectorHostBridge | null): void {
  testBridgeOverride = bridge;
}

/** Reset cached dynamic probe state (useful in tests). */
export function resetVectorHostBridgeCache(): void {
  cachedRuntimeBridge = null;
  runtimeProbePromise = null;
}

/** Synchronous peek of an injected or already-probed bridge so dialogs can mount synchronously without frame delay. */
export function peekVectorHostBridge(override?: VectorHostBridge): VectorHostBridge {
  if (override) return override;
  if (testBridgeOverride) return testBridgeOverride;
  if (cachedRuntimeBridge) return cachedRuntimeBridge;
  return UNAVAILABLE_BRIDGE;
}

/** Convert hex sha256 `textHash` into a deterministic 52-bit positive integer for Luker's numeric hash vector API. */
export function numericHashOfTextHash(textHash: string): number {
  const clean = String(textHash || '').replace(/[^a-f0-9]/gi, '');
  const hex = (clean.length >= 13 ? clean : sha256(String(textHash || ''))).slice(0, 13);
  const parsed = Number.parseInt(hex, 16);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}

/** Build a deterministic per-account / per-chat / per-branch / per-profile / per-model collectionId for Luker EmbeddingService. */
export function buildHostCollectionId(opts: {
  owner?: string;
  chatId: string;
  branchId: string;
  profileId: string;
  model: string;
}): string {
  const owner = String(opts.owner ?? resolveCurrentOwner()).trim() || 'default';
  const chatId = String(opts.chatId || '').trim();
  const branchId = String(opts.branchId || 'main').trim() || 'main';
  const profileId = String(opts.profileId || '').trim();
  const model = String(opts.model || '').trim();
  const digest = sha256(`${owner}:${chatId}:${branchId}:${profileId}:${model}`).slice(0, 24);
  return `worldloom_${digest}`;
}

export function resolveCurrentOwner(): string {
  try {
    return String(account() || '').trim();
  } catch {
    return '';
  }
}

/** Combine an optional external AbortSignal with a hard timeout into a single AbortSignal. */
export function createCombinedTimeoutSignal(
  externalSignal: AbortSignal | undefined,
  timeoutMs: number,
): { signal: AbortSignal; didTimeout: () => boolean; dispose: () => void } {
  const ac = new AbortController();
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const onExternalAbort = () => {
    if (timer !== undefined) clearTimeout(timer);
    ac.abort(externalSignal?.reason);
  };

  if (externalSignal?.aborted) {
    ac.abort(externalSignal.reason);
  } else {
    if (externalSignal) {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
    if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
      timer = setTimeout(() => {
        timedOut = true;
        ac.abort(new Error(`Vector request timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    }
  }

  return {
    signal: ac.signal,
    didTimeout: () => timedOut,
    dispose: () => {
      if (timer !== undefined) clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    },
  };
}

/** Classify any error thrown by Luker EmbeddingService into a sanitized VectorClientError. */
export function mapHostVectorError(
  err: unknown,
  opts?: { timedOut?: boolean; externalAborted?: boolean; apiKey?: string },
): VectorClientError {
  if (err instanceof VectorClientError) return err;
  if (opts?.timedOut) {
    return new VectorClientError('timeout', '酒馆向量代理响应超时', {
      hint: '向量服务未在限时内返回结果，请检查网络或服务负载；对话中超时会自动退回常规召回，不阻塞生成。',
      apiKey: opts.apiKey,
    });
  }
  if (opts?.externalAborted) {
    return new VectorClientError('aborted', '向量请求已取消', { apiKey: opts.apiKey });
  }
  const obj = err as { name?: string; message?: string; status?: number; upstreamStatus?: number; code?: string; detail?: string } | null;
  const rawMsg = String(obj?.detail || obj?.message || err || '酒馆向量服务请求失败');
  if (obj?.name === 'AbortError' || /\btimeout\b|timed out/i.test(rawMsg)) {
    const isTimeout = /timeout|timed out/i.test(rawMsg);
    return new VectorClientError(isTimeout ? 'timeout' : 'aborted', rawMsg, { apiKey: opts?.apiKey });
  }
  const status = typeof obj?.upstreamStatus === 'number'
    ? obj.upstreamStatus
    : typeof obj?.status === 'number'
      ? obj.status
      : undefined;
  let code: VectorErrorCode = 'cors_or_network';
  if (/profile not found|未找到.*预设/i.test(rawMsg)) {
    code = 'config';
  } else if (status === 401 || status === 403 || /secret|api.?key|unauthorized|forbidden|鉴权|密钥/i.test(rawMsg)) {
    code = 'auth';
  } else if (status === 429 || /rate.?limit|too many requests/i.test(rawMsg)) {
    code = 'rate_limit';
  } else if (status === 400 || status === 404 || status === 422) {
    code = 'bad_request';
  } else if (status !== undefined && status >= 500) {
    code = 'server';
  }
  return new VectorClientError(code, rawMsg, { status, apiKey: opts?.apiKey });
}

async function dynamicHostImport(modulePath: string): Promise<any> {
  // Variable path prevents esbuild/bundlers from statically resolving host-only Luker modules.
  const runtimePath = `${modulePath}`;
  return import(/* @vite-ignore */ runtimePath);
}

/** Detect and load Luker's native EmbeddingService + embed-rerank + secrets modules at runtime. */
export async function loadVectorHostBridge(override?: VectorHostBridge): Promise<VectorHostBridge> {
  if (override) return override;
  if (testBridgeOverride) return testBridgeOverride;
  if (cachedRuntimeBridge) return cachedRuntimeBridge;
  if (runtimeProbePromise) return runtimeProbePromise;

  runtimeProbePromise = (async (): Promise<VectorHostBridge> => {
    // Only probe in browser-like runtime where absolute `/scripts/...` ESM paths can resolve.
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      cachedRuntimeBridge = UNAVAILABLE_BRIDGE;
      return cachedRuntimeBridge;
    }
    try {
      const [embMod, profMod, secMod] = await Promise.all([
        dynamicHostImport('/scripts/embedding-service.js'),
        dynamicHostImport('/scripts/extensions/connection-manager/embed-rerank.js'),
        dynamicHostImport('/scripts/secrets.js').catch(() => null),
      ]);
      const svc = embMod?.EmbeddingService ?? embMod?.default;
      if (
        !svc ||
        typeof svc.insert !== 'function' ||
        typeof svc.query !== 'function' ||
        typeof svc.listHashes !== 'function' ||
        typeof svc.purgeCollection !== 'function' ||
        typeof svc.testEmbedding !== 'function' ||
        typeof profMod?.listEmbeddingProfiles !== 'function' ||
        typeof profMod?.getEmbeddingProfileById !== 'function'
      ) {
        cachedRuntimeBridge = UNAVAILABLE_BRIDGE;
        return cachedRuntimeBridge;
      }

      const bridge: VectorHostBridge = {
        available: true,
        listEmbeddingProfiles: () => {
          try {
            const list = profMod.listEmbeddingProfiles();
            return Array.isArray(list) ? list.filter((p: any) => p && typeof p.id === 'string') : [];
          } catch {
            return [];
          }
        },
        getEmbeddingProfileById: (id: string) => {
          try {
            const hit = profMod.getEmbeddingProfileById(id);
            return hit && typeof hit.id === 'string' ? hit : null;
          } catch {
            return null;
          }
        },
        upsertEmbeddingProfile: (profile) => {
          if (typeof profMod.upsertEmbeddingProfile !== 'function') return null;
          try {
            return profMod.upsertEmbeddingProfile({ ...profile, mode: 'embed' }) || null;
          } catch {
            return null;
          }
        },
        writeSecret: async (key: string, value: string, label?: string) => {
          if (typeof secMod?.writeSecret !== 'function') return null;
          const secretKey = key || secMod?.SECRET_KEYS?.SILICONFLOW || SILICONFLOW_SECRET_KEY;
          const id = await secMod.writeSecret(secretKey, value, label, { activate: true });
          return typeof id === 'string' && id.trim() ? id.trim() : null;
        },
        testEmbedding: async (args) => {
          const res = await svc.testEmbedding(args);
          return {
            dimensions: Number(res?.dimensions) || 0,
            model: String(res?.model || ''),
          };
        },
        listHashes: async (args) => {
          const res = await svc.listHashes(args);
          return Array.isArray(res) ? res.map(Number).filter(Number.isFinite) : [];
        },
        insert: async (args) => {
          await svc.insert(args);
        },
        query: async (args) => {
          const res = await svc.query(args);
          return res && typeof res === 'object' ? res : { metadata: [], hashes: [] };
        },
        deleteByHashes: async (args) => {
          if (typeof svc.deleteByHashes === 'function') {
            await svc.deleteByHashes(args);
          }
        },
        purgeCollection: async (args) => {
          await svc.purgeCollection(args);
        },
      };
      cachedRuntimeBridge = bridge;
      return bridge;
    } catch {
      cachedRuntimeBridge = UNAVAILABLE_BRIDGE;
      return cachedRuntimeBridge;
    }
  })();

  try {
    return await runtimeProbePromise;
  } finally {
    runtimeProbePromise = null;
  }
}

export interface SaveSiliconFlowAccountProfileOptions {
  apiKey: string;
  model: string;
  profileName?: string;
  endpointRegion?: 'cn' | '';
  existingProfileId?: string;
  clearLocalStorageKey?: boolean;
  owner?: string;
}

export interface SaveSiliconFlowAccountProfileResult {
  ok: true;
  profile: HostEmbedProfile;
  secretId: string;
  clearedLocalKey: boolean;
}

/**
 * One-click migration / creation of an account-bound SiliconFlow embedding profile in Luker:
 * 1. Writes the API key into the current Luker account's secrets.json via writeSecret('api_key_siliconflow', ...).
 * 2. Creates or updates a Connection Manager embed profile (mode:'embed', source:'siliconflow', secret-id, model, siliconflow-endpoint).
 * 3. Optionally clears any old browser localStorage key so plaintext never stays in localStorage.
 */
export async function saveSiliconFlowAccountProfile(
  bridge: VectorHostBridge,
  opts: SaveSiliconFlowAccountProfileOptions,
): Promise<SaveSiliconFlowAccountProfileResult> {
  if (!bridge.available) {
    throw new VectorClientError('config', '当前宿主不支持酒馆账号级向量预设。');
  }
  const cleanKey = String(opts.apiKey ?? '').trim();
  if (!cleanKey) {
    throw new VectorClientError('auth', '请填写硅基流动 API 密钥后再写入酒馆账号。');
  }
  const cleanModel = String(opts.model ?? '').trim() || 'Qwen/Qwen3-Embedding-8B';
  const baseName = String(opts.profileName ?? '').trim() || 'WorldLoom 硅基流动';
  const endpointRegion: 'cn' | '' = opts.endpointRegion === '' ? '' : 'cn';

  const secretLabel = `${baseName} (${cleanModel.split('/').pop() || 'embed'})`;
  const secretId = await bridge.writeSecret(SILICONFLOW_SECRET_KEY, cleanKey, secretLabel);
  if (!secretId) {
    throw new VectorClientError('auth', '写入酒馆账号密钥失败，请确认当前账号已登录且服务端允许保存密钥。', {
      apiKey: cleanKey,
    });
  }

  const existingList = bridge.listEmbeddingProfiles();
  const matchedExisting = opts.existingProfileId
    ? existingList.find((p) => p.id === opts.existingProfileId && p.source === 'siliconflow')
    : existingList.find((p) => p.name === baseName && p.source === 'siliconflow');

  let finalName = matchedExisting?.name || baseName;
  if (!matchedExisting) {
    const taken = new Set(existingList.map((p) => p.name));
    if (taken.has(finalName)) {
      let n = 2;
      while (taken.has(`${baseName} (${n})`)) n++;
      finalName = `${baseName} (${n})`;
    }
  }

  const payload: Partial<HostEmbedProfile> & { name: string; source: string } = {
    ...(matchedExisting ? { id: matchedExisting.id } : {}),
    mode: 'embed',
    name: finalName,
    source: 'siliconflow',
    model: cleanModel,
    'secret-id': secretId,
    ...(endpointRegion ? { 'siliconflow-endpoint': endpointRegion } : {}),
  };

  const saved = bridge.upsertEmbeddingProfile(payload);
  if (!saved || !saved.id) {
    throw new VectorClientError('config', '保存酒馆账号向量预设失败（可能存在同名预设冲突）。');
  }

  let clearedLocalKey = false;
  if (opts.clearLocalStorageKey) {
    clearEmbedApiKey(opts.owner);
    clearedLocalKey = true;
  }

  return { ok: true, profile: saved, secretId, clearedLocalKey };
}
