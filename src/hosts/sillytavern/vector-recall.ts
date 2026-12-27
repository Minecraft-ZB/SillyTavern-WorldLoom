import {
  collectVectorEligibleByIds,
  collectVectorEligibleItems,
  formatStandaloneSemanticNote,
  isEntityAllowedAtTick,
  isEventAllowedAtTick,
  isWorldPreMergeAt,
  normalizeLivingWorldMode,
  redactDiagnostic,
  sha256,
  worldKeyOfId,
  type CanonEngine,
  type ConvergenceConfig,
  type HostPort,
  type VectorEligibleItem,
  type VectorLivingWorldSource,
  type VectorWhitelistInput,
  type WorldIndex,
  type WorldPulse,
} from '../../core';
import type { LiveInput, SemanticRecallHint, SemanticRecallHints } from './live-recall';
import {
  deleteUserFile,
  isUserFileStoreAvailable,
  readUserJsonFile,
  withUserFileLock,
  writeUserJsonFile,
} from './user-file-store';
import {
  embedTexts,
  VectorClientError,
  type VectorErrorCode,
} from './vector-client';
import {
  defaultSimilarityThreshold,
  endpointKeyOf, sanitizeEndpointUrl,
  formatQueryForEmbedding,
  normalizeVectorSettings,
  readEmbedApiKey,
  resolveEffectiveTransport,
  resolveRequestDimensions,
  type VectorRecallSettings,
} from './vector-config';
import {
  buildHostCollectionId,
  createCombinedTimeoutSignal,
  loadVectorHostBridge,
  mapHostVectorError,
  numericHashOfTextHash,
  type HostEmbedProfile,
  type VectorHostBridge,
} from './vector-host-bridge';
import {
  contentSpaceKey, base64ToInt8,
  cosineDotInt8,
  getSharedVectorStore,
  MAX_SERVER_VECTOR_SNAPSHOT,
  normalizeQueryFloat32,
  vectorCacheKey,
  type SerializedVectorRecord,
  type VectorStore,
} from './vector-store';

export const STANDALONE_SEMANTIC_MAX_HITS = 4;
export const STANDALONE_SEMANTIC_MAX_CHARS = 1100;
export const COLLAB_OCCURRENCE_HINT_CAP = 16;
export const COLLAB_PULSE_HINT_CAP = 6;
export const POST_COMMIT_BATCH_CAP = 3;
export const QUERY_TIMEOUT_MS = 8000;
export const POST_COMMIT_TIMEOUT_MS = 8000;
export const BACKFILL_TIMEOUT_MS = 15000;

export interface VectorTelemetry {
  at: number;
  mode: 'standalone' | 'collab';
  state: 'ok' | 'skipped' | 'fallback';
  hits: number;
  zeroKeywordNew?: number;
  ms: number;
  dim?: number;
  code?: VectorErrorCode;
  summary: string;
  detail?: string;
}

export interface BackfillProgress {
  running: boolean;
  total: number;
  done: number;
  cachedSkipped: number;
  embedded: number;
  failed: number;
  cancelled: boolean;
  error?: string;
}

export interface SemanticHit {
  item: VectorEligibleItem;
  sim: number;
}

export interface SemanticCandidateQueryResult {
  state: 'ok' | 'skipped' | 'fallback';
  hits: SemanticHit[];
  ms: number;
  dim?: number;
  code?: VectorErrorCode;
  summary: string;
  detail?: string;
}

export interface CampaignVectorStats {
  totalEligible: number;
  cachedCount: number;
  pendingCount: number;
  storeCount: number;
}

export type VectorEngineLike = Pick<CanonEngine, 'campaign' | 'livingWorldRecallInput'> &
  Partial<Pick<CanonEngine, 'livingWorldMode' | 'vectorLivingWorldSource' | 'current'>>;

export type VectorHostLike = Pick<HostPort, 'chatId' | 'getCampaign'> & {
  localMemoryScope?: () => string;
  memoryEpoch?: () => number;
  isWriter?: () => boolean;
};
// Physically separate per-owner partitions. Legacy records have no provable
// owner and stay untouched. No raw credentials or file names in cache keys.
export function scopedEndpoint(baseUrl:string, owner?:string) {
  const key=endpointKeyOf(baseUrl);
  if(owner===undefined)return key;
  if(!owner)throw Error('本局归属尚未确认，已停止读取或写入向量。');
  return sha256(JSON.stringify(['vectors-v2',owner,key])).slice(0,32);
}
const invalidations = new Map<string,number>();
function vectorFence(host?:VectorHostLike) {
  const owner=host?.localMemoryScope?.();
  const campaign=host?.getCampaign?.();
  const pack=campaign?.packHash, branch=campaign?.branchId;
  const generation=owner&&invalidations.get(owner),epoch=host?.memoryEpoch?.();
  return ()=>owner!=='' && host?.memoryEpoch?.()===epoch && host?.localMemoryScope?.()===owner &&
    (!owner || (host?.getCampaign()===campaign && campaign?.packHash===pack && campaign?.branchId===branch &&
      generation===invalidations.get(owner)));
}

export interface QuerySemanticCandidatesOptions {
  engine: VectorEngineLike;
  host?: VectorHostLike;
  index: WorldIndex;
  query: string;
  player?: string;
  excludeOccurrenceIds?: ReadonlySet<string>;
  excludePulseIds?: ReadonlySet<string>;
  applyExclusions?: boolean;
  settings: VectorRecallSettings;
  apiKey?: string;
  store?: VectorStore;
  hostBridge?: VectorHostBridge;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  pageProtocol?: string;
  timeoutMs?: number;
}

export interface StandaloneRecallOptions {
  engine: VectorEngineLike;
  host?: VectorHostLike;
  input: LiveInput;
  settings: VectorRecallSettings;
  apiKey?: string;
  store?: VectorStore;
  hostBridge?: VectorHostBridge;
  fetchImpl?: typeof fetch;
  pageProtocol?: string;
  timeoutMs?: number;
  maxChars?: number;
}

export interface CollabSemanticLookupOptions {
  engine: VectorEngineLike;
  host?: VectorHostLike;
  index: WorldIndex;
  query: string;
  player?: string;
  excludeOccurrenceIds?: ReadonlySet<string>;
  excludePulseIds?: ReadonlySet<string>;
  settings: VectorRecallSettings;
  apiKey?: string;
  store?: VectorStore;
  hostBridge?: VectorHostBridge;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  pageProtocol?: string;
  timeoutMs?: number;
}

export interface PostCommitVectorIndexOptions {
  engine: VectorEngineLike;
  host?: VectorHostLike;
  chatId: string;
  branchId: string;
  index: WorldIndex;
  newOccurrenceIds: readonly string[];
  newPulseIds: readonly string[];
  player?: string;
  settings: VectorRecallSettings;
  apiKey?: string;
  store?: VectorStore;
  hostBridge?: VectorHostBridge;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  pageProtocol?: string;
  timeoutMs?: number;
}

export interface BackfillOptions {
  engine: VectorEngineLike;
  host: VectorHostLike;
  settings: VectorRecallSettings;
  apiKey?: string;
  store?: VectorStore;
  hostBridge?: VectorHostBridge;
  fetchImpl?: typeof fetch;
  pageProtocol?: string;
  onProgress?: (progress: BackfillProgress) => void;
  batchSize?: number;
  delayMs?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}

// Shared module-level in-flight hash deduplication between post-commit indexing and manual backfill.
// Keyed strictly by `${textHash}|${endpointKey}|${model}` (via contentSpaceKey).
const inflightHashes = new Set<string>();

interface ServerVectorSnapshot {
  version: 1;
  scope?: string;
  updatedAt: number;
  records: SerializedVectorRecord[];
}

// Per-VectorStore hydration state so a singleton store hydrates each server snapshot once per session,
// while multi-device tests using distinct VectorStore instances hydrate cleanly from server truth.
const hydratedByStore = new WeakMap<VectorStore, Set<string>>();
const hydratingByStore = new WeakMap<VectorStore, Map<string, Promise<void>>>();
function snapshotOwner(chatId:string,branchId:string,endpoint:string,model:string) {
  return sha256(JSON.stringify([chatId,branchId,endpoint,model]));
}
function acceptSnapshot(snapshot:ServerVectorSnapshot,owner:string,ep:string){
  return snapshot.scope===owner || (snapshot.scope===undefined && !/^[a-f0-9]{32}$/.test(ep));
}
const pendingBackgroundSyncs = new Set<Promise<void>>();

/**
 * Deterministic, credential-free server snapshot filename scoped to `(chatId, branchId)` and `(endpointKey, model)`.
 * Format: `canon-vec-v1-<scopeHash12>-<spaceHash12>.json`.
 */
export function vectorSnapshotFileName(
  chatId: string,
  branchId: string,
  endpointKey: string,
  model: string,
): string {
  const cleanChat = String(chatId ?? '').trim();
  const cleanBranch = String(branchId ?? 'main').trim() || 'main';
  const cleanEp = String(endpointKey ?? '').trim();
  const cleanModel = String(model ?? '').trim();
  const scopeHash12 = sha256(`${cleanChat}|${cleanBranch}`).slice(0, 12);
  const spaceHash12 = sha256(`${cleanEp}|${cleanModel}`).slice(0, 12);
  return `canon-vec-v1-${scopeHash12}-${spaceHash12}.json`;
}

function resolveCampaignScope(opts: {
  engine?: VectorEngineLike;
  host?: VectorHostLike;
  chatId?: string;
  branchId?: string;
}): { chatId: string; branchId: string } {
  const camp = opts.host?.getCampaign?.() ?? opts.engine?.campaign?.();
  const chatId = String(opts.host?.localMemoryScope?.() ?? opts.chatId ?? opts.host?.chatId?.() ?? camp?.chatId ?? '').trim();
  const branchId = String(opts.branchId ?? camp?.branchId ?? 'main').trim() || 'main';
  return { chatId, branchId };
}

function snapshotSpaces(items: readonly VectorEligibleItem[] | undefined, endpoint: string, model: string) {
  return new Set((items ?? []).filter(item => item.textHash?.trim()).map(item => contentSpaceKey(item.textHash, endpoint, model)));
}

function sanitizeSnapshotRecord(raw: unknown, spaces: ReadonlySet<string>): SerializedVectorRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.key !== 'string' || !r.key.trim()) return null;
  if (typeof r.space !== 'string' || !r.space.trim()) return null;
  if (typeof r.dim !== 'number' || !Number.isInteger(r.dim) || r.dim <= 0) return null;
  if (!spaces.has(r.space) || r.key !== r.space + '|' + r.dim) return null;
  if (typeof r.scale !== 'number' || !Number.isFinite(r.scale) || r.scale <= 0) return null;
  if (typeof r.qb64 !== 'string' || !r.qb64.trim()) return null;
  const createdAt = typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) ? r.createdAt : 0;
  const lastUsedAt = typeof r.lastUsedAt === 'number' && Number.isFinite(r.lastUsedAt) ? r.lastUsedAt : createdAt;
  return {
    key: r.key,
    space: r.space,
    dim: r.dim,
    scale: r.scale,
    qb64: r.qb64,
    createdAt,
    lastUsedAt,
  };
}

function trackBackgroundSync(promise: Promise<void>): void {
  pendingBackgroundSyncs.add(promise);
  void promise.finally(() => {
    pendingBackgroundSyncs.delete(promise);
  });
}

/** Await any background vector server migrations/syncs (useful for deterministic unit tests). */
export async function flushPendingVectorSync(): Promise<void> {
  while (pendingBackgroundSyncs.size > 0) {
    await Promise.allSettled([...pendingBackgroundSyncs]);
  }
}

/** Reset session snapshot tracking state (for unit tests). */
export function resetVectorServerSyncForTests(): void {
}

/**
 * Merge and upload this campaign + model space's quantized vectors to `user/files/canon-vec-v1-...json`.
 * Merges with any existing remote snapshot inside a per-file lock so concurrent devices never clobber
 * each other's vectors. Strictly non-fatal and NEVER writes API keys, headers, or credentials.
 */
export async function syncCampaignVectorSnapshot(opts: {
  chatId: string;
  branchId: string;
  endpointKey: string;
  model: string;
  store: VectorStore;
  eligible?: readonly VectorEligibleItem[];
}): Promise<number> {
  if (!isUserFileStoreAvailable()) return 0;
  const chatId = String(opts.chatId ?? '').trim();
  const branchId = String(opts.branchId ?? 'main').trim() || 'main';
  const epKey = String(opts.endpointKey ?? '').trim();
  const model = String(opts.model ?? '').trim();
  if (!chatId || !model) return 0;

  const fileName = vectorSnapshotFileName(chatId, branchId, epKey, model);
  const owner=snapshotOwner(chatId,branchId,epKey,model);

  const spaces = snapshotSpaces(opts.eligible, epKey, model);
  if (!spaces.size) return 0;

  try {
    return await withUserFileLock(fileName, async () => {
      const localRecords = await opts.store.exportSnapshotRecords({
        endpointKey: epKey,
        model,
        spaces,
        maxRecords: MAX_SERVER_VECTOR_SNAPSHOT,
      });

      const remote = await readUserJsonFile<ServerVectorSnapshot>(fileName);
      if(remote && !acceptSnapshot(remote,owner,epKey))return 0;
      const mergedByKey = new Map<string, SerializedVectorRecord>();

      if (remote && Array.isArray(remote.records)) {
        for (const item of remote.records) {
          const clean = sanitizeSnapshotRecord(item, spaces);
          if (clean) mergedByKey.set(clean.key, clean);
        }
      }
      for (const item of localRecords) {
        const clean = sanitizeSnapshotRecord(item, spaces);
        if (!clean) continue;
        const prev = mergedByKey.get(clean.key);
        if (!prev || clean.lastUsedAt >= prev.lastUsedAt) {
          mergedByKey.set(clean.key, clean);
        }
      }

      if (mergedByKey.size === 0) return 0;

      const records = [...mergedByKey.values()]
        .sort((a, b) => b.lastUsedAt - a.lastUsedAt || a.key.localeCompare(b.key))
        .slice(0, MAX_SERVER_VECTOR_SNAPSHOT);

      const payload: ServerVectorSnapshot = {
        version: 1, scope:owner,
        updatedAt: Date.now(),
        records,
      };
      await writeUserJsonFile(fileName, payload);
      return records.length;
    });
  } catch {
    // Non-fatal: local IndexedDB still holds the vectors.
    return 0;
  }
}

/**
 * Hydrate a `VectorStore` once per session from the account's server snapshot `user/files/canon-vec-v1-...json`.
 * If the server returns 404 while local IndexedDB already holds vectors for this campaign/model space,
 * silently triggers a one-time background upload to migrate legacy browser caches to the server.
 */
export async function ensureCampaignVectorHydrated(opts: {
  engine?: VectorEngineLike;
  host?: VectorHostLike;
  chatId?: string;
  branchId?: string;
  endpointKey: string;
  model: string;
  store: VectorStore;
  eligible?: readonly VectorEligibleItem[];
}): Promise<void> {
  if (!isUserFileStoreAvailable()) return;
  const { chatId, branchId } = resolveCampaignScope(opts);
  const epKey = String(opts.endpointKey ?? '').trim();
  const model = String(opts.model ?? '').trim();
  if (!chatId || !model) return;

  const fileName = vectorSnapshotFileName(chatId, branchId, epKey, model);
  const owner=snapshotOwner(chatId,branchId,epKey,model);

  const spaces = snapshotSpaces(opts.eligible, epKey, model);
  if (!spaces.size) return;
  const scopeKey = fileName + ':' + sha256(JSON.stringify([...spaces].sort()));
  let hydratedSet = hydratedByStore.get(opts.store);
  if (hydratedSet?.has(scopeKey)) return;

  let inflightMap = hydratingByStore.get(opts.store);
  if (!inflightMap) {
    inflightMap = new Map();
    hydratingByStore.set(opts.store, inflightMap);
  }
  const existing = inflightMap.get(scopeKey);
  if (existing) return existing;

  const task = (async () => {
    try {
      const remote = await readUserJsonFile<ServerVectorSnapshot>(fileName);
      if(remote && !acceptSnapshot(remote,owner,epKey))return;
      if (!hydratedSet) {
        hydratedSet = new Set();
        hydratedByStore.set(opts.store, hydratedSet);
      }
      if (remote && Array.isArray(remote.records)) {
        const safe = remote.records.map(item => sanitizeSnapshotRecord(item, spaces))
          .filter((item): item is SerializedVectorRecord => !!item);
        if (safe.length) await opts.store.importSnapshotRecords(safe);
        hydratedSet.add(scopeKey);
        return;
      }

      // Server returned 404 (or empty): mark hydrated and check if legacy local IndexedDB needs one-time migration.
      hydratedSet.add(scopeKey);
      const localRecs = await opts.store.exportSnapshotRecords({
        endpointKey: epKey,
        model,
        spaces,
        maxRecords: 1,
      });
      if (localRecs.length > 0) {
        const bg = syncCampaignVectorSnapshot({
          chatId,
          branchId,
          endpointKey: epKey,
          model,
          store: opts.store,
          eligible: opts.eligible,
        }).then(() => undefined, () => undefined);
        trackBackgroundSync(bg);
      }
    } catch {
      // Non-fatal: server offline or transient failure must never block or throw during chat/stats.
    } finally {
      inflightMap?.delete(scopeKey);
    }
  })();

  inflightMap.set(scopeKey, task);
  return task;
}

let lastTelemetry: VectorTelemetry | null = null;
const telemetryListeners = new Set<(t: VectorTelemetry | null) => void>();
const leaveListeners = new Set<() => void>();

let backfillAc: AbortController | null = null;
let backfillFence: { chatId: string; branchId: string } | null = null;
let backfillProgress: BackfillProgress = {
  running: false,
  total: 0,
  done: 0,
  cachedSkipped: 0,
  embedded: 0,
  failed: 0,
  cancelled: false,
};

function sanitizeDetail(raw: string, apiKey?: string): string {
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
  text = text.replace(/\bpk-[\w.-]+/gi, '[redacted]');
  text = redactDiagnostic(text);
  if (secret && text.includes(secret)) {
    text = text.split(secret).join('[redacted]');
  }
  return text.slice(0, 320);
}

function shortFallbackReason(code: VectorErrorCode): string {
  switch (code) {
    case 'timeout':
      return '超时';
    case 'aborted':
      return '已取消';
    case 'rate_limit':
      return '触发限流（429）';
    case 'auth':
      return '密钥未配置或鉴权失败';
    case 'cors_or_network':
      return '跨域或网络不可达';
    case 'mixed_content':
      return '混合内容被拦截';
    case 'bad_request':
      return '接口参数不兼容';
    case 'config':
      return '配置不完整';
    case 'server':
      return '服务端异常';
    case 'invalid_response':
      return '响应格式无效';
  }
}

function formatFallbackSummary(code: VectorErrorCode): string {
  return `向量降级：${shortFallbackReason(code)}（已自动退回常规召回）`;
}

function setLastTelemetry(next: VectorTelemetry | null): void {
  lastTelemetry = next;
  for (const fn of [...telemetryListeners]) {
    try {
      fn(next);
    } catch {
      /* telemetry listeners must never throw */
    }
  }
}

export function getLastVectorTelemetry(): VectorTelemetry | null {
  return lastTelemetry;
}

export function subscribeVectorTelemetry(
  fn: (telemetry: VectorTelemetry | null) => void,
): () => void {
  telemetryListeners.add(fn);
  return () => {
    telemetryListeners.delete(fn);
  };
}

export function registerVectorRecallLeave(fn: () => void): () => void {
  leaveListeners.add(fn);
  return () => {
    leaveListeners.delete(fn);
  };
}

export function getBackfillProgress(): BackfillProgress {
  return { ...backfillProgress };
}

export function cancelCampaignBackfill(): void {
  const ac = backfillAc;
  backfillAc = null;
  backfillFence = null;
  if (ac && !ac.signal.aborted) {
    ac.abort();
  }
}

export function abortBackfillIfFenceChanged(
  chatId: string | null | undefined,
  branchId: string | null | undefined,
): boolean {
  if (!backfillFence || !backfillAc) return false;
  const curChat = String(chatId ?? '');
  const curBranch = String(branchId ?? '');
  if (backfillFence.chatId !== curChat || backfillFence.branchId !== curBranch) {
    cancelCampaignBackfill();
    return true;
  }
  return false;
}

export function cancelVectorRecallActivity(): void {
  cancelCampaignBackfill();
  if (lastTelemetry !== null) {
    setLastTelemetry(null);
  }
  for (const fn of [...leaveListeners]) {
    try {
      fn();
    } catch {
      /* leave listeners must never throw */
    }
  }
}

export function buildVectorWhitelistInput(
  engine: VectorEngineLike,
  index: WorldIndex,
  player?: string,
): VectorWhitelistInput {
  let livingWorld: VectorLivingWorldSource | null = null;
  let lwPlayerId: string | null | undefined;
  if (typeof engine.vectorLivingWorldSource === 'function') {
    livingWorld = engine.vectorLivingWorldSource();
  } else {
    const c = engine.campaign?.();
    const lwIn = engine.livingWorldRecallInput?.();
    lwPlayerId = lwIn?.playerId;
    if (lwIn?.reduced) {
      const mode = engine.livingWorldMode?.() ?? normalizeLivingWorldMode(c?.livingWorldMode);
      const nsfwMode = Boolean(c?.nsfwMode);
      const dismissedIds = new Set<string>(
        lwIn.prefs?.dismissedIds ?? c?.livingWorld?.prefs?.dismissedIds ?? [],
      );
      livingWorld = {
        pulses: lwIn.reduced.pulses || [],
        archivedPulses: lwIn.reduced.archivedPulses || [],
        dismissedIds,
        mode,
        nsfwMode,
      };
    }
  }
  return {
    index,
    playerId: player || lwPlayerId || index.playerId || undefined,
    livingWorld,
  };
}

function isOccurrencePreMerge(
  index: WorldIndex,
  occId: string,
  conv: ConvergenceConfig,
  nowTick: number,
): boolean {
  const o = index.state.occurrences.get(occId);
  if (!o) return false;
  if (o.packEventId && !isEventAllowedAtTick(o.packEventId, conv, nowTick)) return true;
  const occWk = worldKeyOfId(o.occurrenceId, conv);
  if (occWk !== 'cross' && isWorldPreMergeAt(conv, occWk, nowTick)) return true;
  for (const eid of [...(o.locations || []), ...(o.actors || []), ...(o.affected || [])]) {
    if (!eid) continue;
    if (!isEntityAllowedAtTick(eid, conv, nowTick)) return true;
    const wk = worldKeyOfId(eid, conv);
    if (wk !== 'cross' && isWorldPreMergeAt(conv, wk, nowTick)) return true;
  }
  return false;
}

function isPulsePreMerge(
  pulse: WorldPulse | undefined,
  conv: ConvergenceConfig,
  nowTick: number,
): boolean {
  if (!pulse) return false;
  if (pulse.sourceWorldKey && isWorldPreMergeAt(conv, pulse.sourceWorldKey, nowTick)) return true;
  if (pulse.targetWorldKeys?.some((wk) => isWorldPreMergeAt(conv, wk, nowTick))) return true;
  const pidWk = worldKeyOfId(pulse.id, conv);
  if (pidWk !== 'cross' && isWorldPreMergeAt(conv, pidWk, nowTick)) return true;
  const refs = [
    ...(pulse.entityIds || []),
    ...(pulse.placeIds || []),
    ...(pulse.orgIds || []),
    ...(pulse.circleScoped?.access?.orgIds || []),
    ...(pulse.circleScoped?.access?.contactIds || []),
    ...(pulse.circleScoped?.access?.placeIds || []),
  ];
  for (const eid of refs) {
    if (!eid) continue;
    if (!isEntityAllowedAtTick(eid, conv, nowTick)) return true;
    const wk = worldKeyOfId(eid, conv);
    if (wk !== 'cross' && isWorldPreMergeAt(conv, wk, nowTick)) return true;
  }
  return false;
}

/**
 * M27 multi-world pre-merge guard for vector recall & indexing:
 * strictly drops items belonging to any unmerged (`pre_merge`) world at `index.state.clock.lo`,
 * while keeping connected cold-world public/circle records available for on-demand async recall.
 * Single-world campaigns return `items` untouched with 0 overhead.
 */
function filterPreMergeVectorItems(
  items: VectorEligibleItem[],
  engine: VectorEngineLike,
  index: WorldIndex,
  whitelistInput: VectorWhitelistInput,
): VectorEligibleItem[] {
  const conv = engine.campaign?.()?.convergence;
  if (!conv || !Array.isArray(conv.worlds) || conv.worlds.length <= 1) {
    return items;
  }
  const nowTick = index.state.clock.lo;
  let pulseById: Map<string, WorldPulse> | null = null;
  const ensurePulseMap = (): Map<string, WorldPulse> => {
    if (pulseById) return pulseById;
    pulseById = new Map<string, WorldPulse>();
    const lw = whitelistInput.livingWorld;
    if (lw) {
      for (const p of [...(lw.pulses || []), ...(lw.archivedPulses || [])]) {
        if (p?.id && !pulseById.has(p.id)) pulseById.set(p.id, p);
      }
    }
    return pulseById;
  };
  return items.filter((item) => {
    if (item.kind === 'occurrence') {
      return !isOccurrencePreMerge(index, item.id, conv, nowTick);
    }
    if (item.kind === 'pulse') {
      return !isPulsePreMerge(ensurePulseMap().get(item.id), conv, nowTick);
    }
    return true;
  });
}

interface ResolvedHostVectorContext {
  bridge: VectorHostBridge;
  profile: HostEmbedProfile | null;
  profileId: string;
  model: string;
  collectionId: string;
}

export function vectorConnectionKey(profile:HostEmbedProfile):string {
  return sha256(JSON.stringify([profile.id,profile.source,endpointKeyOf(String(profile['api-url']??'')),profile['siliconflow-endpoint']??'']));
}
async function resolveHostVectorContext(opts: {
  settings: VectorRecallSettings;
  engine?: VectorEngineLike;
  host?: VectorHostLike;
  chatId?: string;
  branchId?: string;
  hostBridge?: VectorHostBridge;
}): Promise<ResolvedHostVectorContext | null> {
  const bridge = await loadVectorHostBridge(opts.hostBridge);
  const transport = resolveEffectiveTransport(opts.settings, bridge.available);
  if (transport !== 'host_profile') return null;

  const profileId = String(opts.settings.hostEmbedProfileId || '').trim();
  const profile = profileId ? bridge.getEmbeddingProfileById(profileId) : null;
  const camp = opts.host?.getCampaign?.() ?? opts.engine?.campaign?.();
  const chatId = String(opts.host?.localMemoryScope?.() ?? opts.chatId ?? opts.host?.chatId?.() ?? camp?.chatId ?? '').trim();
  const branchId = String(opts.branchId ?? camp?.branchId ?? 'main').trim() || 'main';
  const model = String(profile?.model || opts.settings.model || '').trim();
  const collectionId =
    profile && chatId
      ? buildHostCollectionId({
          chatId,
          branchId,
          profileId: opts.host?.localMemoryScope
            ? vectorConnectionKey(profile)
            : profile.id,
          model,
        })
      : '';
  return { bridge, profile, profileId, model, collectionId };
}

export async function querySemanticCandidates(opts:QuerySemanticCandidatesOptions):Promise<SemanticCandidateQueryResult> {
  const valid=vectorFence(opts.host);
  if(valid()) {
    const result=await queryCurrentScope(opts,valid);
    if(valid())return result;
  }
  return {state:'skipped',hits:[],ms:0,summary:'聊天、连接或分支已变化，忽略旧检索结果'};
}
async function queryCurrentScope(opts:QuerySemanticCandidatesOptions,valid:()=>boolean):Promise<SemanticCandidateQueryResult> {
  const start = Date.now();
  const cfg = normalizeVectorSettings(opts.settings);
  const query = String(opts.query ?? '').trim();

  // Step 1: disabled or empty query -> skipped with 0 network calls.
  if (!cfg.enabled) {
    return {
      state: 'skipped',
      hits: [],
      ms: 0,
      summary: '语义向量召回未开启',
    };
  }
  if (!query) {
    return {
      state: 'skipped',
      hits: [],
      ms: 0,
      summary: '本轮无剧情输入，跳过向量召回',
    };
  }

  // Step 2: build live pre-filtered whitelist (with M27 multi-world pre-merge isolation).
  const whitelistInput = buildVectorWhitelistInput(opts.engine, opts.index, opts.player);
  const allEligible = filterPreMergeVectorItems(
    collectVectorEligibleItems(whitelistInput),
    opts.engine,
    opts.index,
    whitelistInput,
  );
  const eligible = opts.applyExclusions
    ? allEligible.filter((item) => {
        if (item.kind === 'occurrence' && opts.excludeOccurrenceIds?.has(item.id)) return false;
        if (item.kind === 'pulse' && opts.excludePulseIds?.has(item.id)) return false;
        return true;
      })
    : allEligible;

  // Step 3: empty whitelist -> skipped with 0 network calls.
  if (eligible.length === 0) {
    return {
      state: 'skipped',
      hits: [],
      ms: Math.max(0, Date.now() - start),
      summary: '当前无可补充的向量候选，跳过向量召回',
    };
  }

  const timeoutMs =
    typeof opts.timeoutMs === 'number' && Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0
      ? opts.timeoutMs
      : QUERY_TIMEOUT_MS;

  // Step 3b: Luker host account-level EmbeddingService path (when active).
  const hostCtx = await resolveHostVectorContext({
    settings: cfg,
    engine: opts.engine,
    host: opts.host,
    hostBridge: opts.hostBridge,
  });
  if(!valid())return {state:'skipped',hits:[],ms:0,summary:'当前聊天已变化'};
  if (hostCtx) {
    if (!hostCtx.profile) {
      const ms = Math.max(0, Date.now() - start);
      return {
        state: 'fallback',
        hits: [],
        ms,
        code: 'config',
        summary: formatFallbackSummary('config'),
        detail: '未找到绑定的酒馆账号向量预设，请在「语义向量」面板重新选择或一键创建。',
      };
    }
    if (!hostCtx.collectionId) {
      return {
        state: 'skipped',
        hits: [],
        ms: Math.max(0, Date.now() - start),
        summary: '当前会话标识未就绪，跳过酒馆账号向量召回',
      };
    }

    const threshold = defaultSimilarityThreshold(hostCtx.model);
    const searchText = formatQueryForEmbedding(query, hostCtx.model);
    const guard = createCombinedTimeoutSignal(opts.signal, timeoutMs);
    try {
      const res = await hostCtx.bridge.query({
        profile: hostCtx.profile,
        collectionId: hostCtx.collectionId,
        searchText,
        topK: 64,
        threshold,
        signal: guard.signal,
      });

      // Strictly filter host candidates through WorldLoom's live blind-play + M27 multi-world whitelist!
      const eligibleByKindId = new Map<string, VectorEligibleItem>();
      const eligibleById = new Map<string, VectorEligibleItem>();
      const eligibleByNumHash = new Map<number, VectorEligibleItem[]>();
      for (const item of eligible) {
        eligibleByKindId.set(`${item.kind}:${item.id}`, item);
        if (!eligibleById.has(item.id)) eligibleById.set(item.id, item);
        const nh = numericHashOfTextHash(item.textHash);
        const bucket = eligibleByNumHash.get(nh) ?? [];
        bucket.push(item);
        eligibleByNumHash.set(nh, bucket);
      }

      const bestByKey = new Map<string, SemanticHit>();
      for (const rawHit of res?.metadata ?? []) {
        if (!rawHit || typeof rawHit !== 'object') continue;
        const sim = Number(rawHit.score);
        if (!Number.isFinite(sim) || sim < threshold) continue;
        const meta = (
          rawHit.metadata && typeof rawHit.metadata === 'object' ? rawHit.metadata : rawHit
        ) as Record<string, unknown>;
        const hitItemId = typeof meta.itemId === 'string' ? meta.itemId.trim() : '';
        const hitKind = typeof meta.kind === 'string' ? meta.kind.trim() : '';
        const hitTextHash = typeof meta.textHash === 'string' ? meta.textHash.trim() : '';
        const hitNumHash = Number(rawHit.hash);

        let matched: VectorEligibleItem | undefined;
        if (hitItemId) {
          const cand =
            (hitKind ? eligibleByKindId.get(`${hitKind}:${hitItemId}`) : undefined) ??
            eligibleById.get(hitItemId);
          if (cand && (!hitTextHash || cand.textHash === hitTextHash)) {
            matched = cand;
          }
        }
        if (!matched && Number.isFinite(hitNumHash)) {
          const bucket = eligibleByNumHash.get(hitNumHash);
          if (bucket?.length) {
            matched = hitTextHash
              ? bucket.find((c) => c.textHash === hitTextHash)
              : bucket[0];
          }
        }
        if (!matched) continue;

        const key = `${matched.kind}:${matched.id}`;
        const prev = bestByKey.get(key);
        if (!prev || sim > prev.sim) {
          bestByKey.set(key, { item: matched, sim });
        }
      }

      const hits = [...bestByKey.values()].sort(
        (a, b) =>
          b.sim - a.sim ||
          b.item.tick - a.item.tick ||
          a.item.id.localeCompare(b.item.id),
      );
      const ms = Math.max(0, Date.now() - start);
      return {
        state: 'ok',
        hits,
        ms,
        summary: `向量命中 ${hits.length} 条 · ${ms} ms`,
      };
    } catch (err) {
      const mapped = mapHostVectorError(err, {
        timedOut: guard.didTimeout(),
        externalAborted: Boolean(opts.signal?.aborted),
      });
      const ms = Math.max(0, Date.now() - start);
      return {
        state: 'fallback',
        hits: [],
        ms,
        code: mapped.code,
        summary: formatFallbackSummary(mapped.code),
        detail: sanitizeDetail(mapped.message) || undefined,
      };
    } finally {
      guard.dispose();
    }
  }

  const apiKey = opts.apiKey !== undefined ? opts.apiKey : readEmbedApiKey();
  const store = opts.store ?? getSharedVectorStore();
  const epKey = scopedEndpoint(cfg.baseUrl,opts.host?.localMemoryScope?.());
  const model = cfg.model.trim();

  // M28.13g: one-time per-session server snapshot hydration (cross-device reuse + legacy IDB migration, non-fatal).
  await ensureCampaignVectorHydrated({
    engine: opts.engine,
    host: opts.host,
    endpointKey: epKey,
    model,
    store,
    eligible: allEligible,
  });
  if(!valid())return {state:'skipped',hits:[],ms:0,summary:'当前聊天已变化'};

  try {
    // Step 4: embed query with hard timeout (default 8s); silent fail-open on ANY error.
    const embedRes = await embedTexts({
      settings: cfg,
      apiKey,
      texts: [query],
      isQuery: true,
      timeoutMs,
      signal: opts.signal,
      fetchImpl: opts.fetchImpl,
      pageProtocol: opts.pageProtocol,
    });

    // Step 5: normalize query vector and read actual returned dimension.
    const rawQueryVec = embedRes.vectors[0];
    const queryUnit = rawQueryVec ? normalizeQueryFloat32(rawQueryVec) : null;
    if (!queryUnit) {
      const ms = Math.max(0, Date.now() - start);
      return {
        state: 'fallback',
        hits: [],
        ms,
        code: 'invalid_response',
        summary: formatFallbackSummary('invalid_response'),
        detail: '查询向量无效或为空',
      };
    }
    const actualDim = queryUnit.length;

    // Step 6: exact-key lookup for allowed whitelist items ONLY (never scans IDB globally).
    const keys = eligible.map((item) => vectorCacheKey(item.textHash, epKey, model, actualDim));
    const records = await store.getManyByExactKeys(keys);

    // Step 7: cosine scoring + model-aware threshold + deterministic sorting.
    const threshold = defaultSimilarityThreshold(model);
    const hits: SemanticHit[] = [];
    for (let i = 0; i < eligible.length; i++) {
      const item = eligible[i];
      const rec = records.get(keys[i]);
      if (!rec) continue;
      const sim = cosineDotInt8(queryUnit, rec.q, rec.scale);
      if (sim >= threshold) {
        hits.push({ item, sim });
      }
    }

    hits.sort(
      (a, b) =>
        b.sim - a.sim ||
        b.item.tick - a.item.tick ||
        a.item.id.localeCompare(b.item.id),
    );

    const ms = Math.max(0, Date.now() - start);
    return {
      state: 'ok',
      hits,
      ms,
      dim: actualDim,
      summary: `向量命中 ${hits.length} 条 · ${ms} ms`,
    };
  } catch (err) {
    const ms = Math.max(0, Date.now() - start);
    const code: VectorErrorCode =
      err instanceof VectorClientError ? err.code : 'cors_or_network';
    const rawDetail =
      err instanceof VectorClientError
        ? err.message
        : err instanceof Error
          ? err.message
          : String(err);
    const detail = sanitizeDetail(rawDetail, apiKey);
    return {
      state: 'fallback',
      hits: [],
      ms,
      code,
      summary: formatFallbackSummary(code),
      detail: detail || undefined,
    };
  }
}

export async function runStandaloneSemanticRecall(
  opts: StandaloneRecallOptions,
): Promise<string> {
  const cfg = normalizeVectorSettings(opts.settings);
  if (!cfg.enabled) return '';

  const start = Date.now();
  const apiKey = opts.apiKey !== undefined ? opts.apiKey : readEmbedApiKey();
  try {
    const res = await querySemanticCandidates({
      engine: opts.engine,
      host: opts.host,
      index: opts.input.index,
      query: opts.input.query,
      player: opts.input.player,
      excludeOccurrenceIds: opts.input.excludeOccurrenceIds,
      excludePulseIds: opts.input.excludePulseIds,
      applyExclusions: true,
      settings: cfg,
      apiKey,
      store: opts.store,
      hostBridge: opts.hostBridge,
      fetchImpl: opts.fetchImpl,
      signal: opts.input.signal,
      pageProtocol: opts.pageProtocol,
      timeoutMs: opts.timeoutMs,
    });

    if (res.state === 'ok') {
      const topHits = res.hits.slice(0, STANDALONE_SEMANTIC_MAX_HITS);
      const note = topHits.length
        ? formatStandaloneSemanticNote(topHits, opts.maxChars ?? STANDALONE_SEMANTIC_MAX_CHARS)
        : '';
      const count = note ? topHits.length : 0;
      setLastTelemetry({
        at: Date.now(),
        mode: 'standalone',
        state: 'ok',
        hits: count,
        zeroKeywordNew: count,
        ms: res.ms,
        dim: res.dim,
        summary: `向量命中 ${count} 条 · ${res.ms} ms`,
      });
      return note;
    }

    setLastTelemetry({
      at: Date.now(),
      mode: 'standalone',
      state: res.state,
      hits: 0,
      zeroKeywordNew: 0,
      ms: res.ms,
      code: res.code,
      summary: res.summary,
      detail: res.detail,
    });
    return '';
  } catch (err) {
    const ms = Math.max(0, Date.now() - start);
    const code: VectorErrorCode =
      err instanceof VectorClientError ? err.code : 'cors_or_network';
    const detail = sanitizeDetail(
      err instanceof Error ? err.message : String(err),
      apiKey,
    );
    setLastTelemetry({
      at: Date.now(),
      mode: 'standalone',
      state: 'fallback',
      hits: 0,
      zeroKeywordNew: 0,
      ms,
      code,
      summary: formatFallbackSummary(code),
      detail: detail || undefined,
    });
    return '';
  }
}

export async function runCollabSemanticLookup(
  opts: CollabSemanticLookupOptions,
): Promise<{ hints: SemanticRecallHints; telemetry: VectorTelemetry }> {
  const occurrences = new Map<string, SemanticRecallHint>();
  const pulses = new Map<string, SemanticRecallHint>();
  const emptyHints: SemanticRecallHints = { occurrences, pulses };

  const cfg = normalizeVectorSettings(opts.settings);
  if (!cfg.enabled) {
    return {
      hints: emptyHints,
      telemetry: {
        at: Date.now(),
        mode: 'collab',
        state: 'skipped',
        hits: 0,
        ms: 0,
        summary: '语义向量召回未开启',
      },
    };
  }

  const start = Date.now();
  const apiKey = opts.apiKey !== undefined ? opts.apiKey : readEmbedApiKey();

  try {
    const res = await querySemanticCandidates({
      engine: opts.engine,
      host: opts.host,
      index: opts.index,
      query: opts.query,
      player: opts.player,
      applyExclusions: false,
      settings: cfg,
      apiKey,
      store: opts.store,
      hostBridge: opts.hostBridge,
      fetchImpl: opts.fetchImpl,
      signal: opts.signal,
      pageProtocol: opts.pageProtocol,
      timeoutMs: opts.timeoutMs,
    });

    if (res.state === 'ok') {
      let zeroKeywordNew = 0;
      for (const hit of res.hits) {
        if (
          hit.item.kind === 'occurrence' &&
          hit.item.isPublic &&
          occurrences.size < COLLAB_OCCURRENCE_HINT_CAP &&
          !occurrences.has(hit.item.id)
        ) {
          occurrences.set(hit.item.id, { sim: hit.sim, rank: occurrences.size + 1 });
          if (opts.excludeOccurrenceIds && !opts.excludeOccurrenceIds.has(hit.item.id)) {
            zeroKeywordNew++;
          }
        } else if (
          hit.item.kind === 'pulse' &&
          pulses.size < COLLAB_PULSE_HINT_CAP &&
          !pulses.has(hit.item.id)
        ) {
          pulses.set(hit.item.id, { sim: hit.sim, rank: pulses.size + 1 });
          if (opts.excludePulseIds && !opts.excludePulseIds.has(hit.item.id)) {
            zeroKeywordNew++;
          }
        }
        if (
          occurrences.size >= COLLAB_OCCURRENCE_HINT_CAP &&
          pulses.size >= COLLAB_PULSE_HINT_CAP
        ) {
          break;
        }
      }

      const totalHits = occurrences.size + pulses.size;
      const telemetry: VectorTelemetry = {
        at: Date.now(),
        mode: 'collab',
        state: 'ok',
        hits: totalHits,
        ...(opts.excludeOccurrenceIds || opts.excludePulseIds ? { zeroKeywordNew } : {}),
        ms: res.ms,
        dim: res.dim,
        summary: `向量命中 ${totalHits} 条 · ${res.ms} ms`,
      };
      setLastTelemetry(telemetry);
      return { hints: emptyHints, telemetry };
    }

    const telemetry: VectorTelemetry = {
      at: Date.now(),
      mode: 'collab',
      state: res.state,
      hits: 0,
      ms: res.ms,
      code: res.code,
      summary: res.summary,
      detail: res.detail,
    };
    setLastTelemetry(telemetry);
    return { hints: emptyHints, telemetry };
  } catch (err) {
    const ms = Math.max(0, Date.now() - start);
    const code: VectorErrorCode =
      err instanceof VectorClientError ? err.code : 'cors_or_network';
    const detail = sanitizeDetail(
      err instanceof Error ? err.message : String(err),
      apiKey,
    );
    const telemetry: VectorTelemetry = {
      at: Date.now(),
      mode: 'collab',
      state: 'fallback',
      hits: 0,
      ms,
      code,
      summary: formatFallbackSummary(code),
      detail: detail || undefined,
    };
    setLastTelemetry(telemetry);
    return { hints: emptyHints, telemetry };
  }
}

function isCommitFenceIntact(opts: PostCommitVectorIndexOptions): boolean {
  if (opts.signal?.aborted) return false;
  if (!opts.host) return true;
  const liveChat = opts.host.chatId();
  const liveBranch = opts.engine.campaign()?.branchId;
  if (opts.chatId && liveChat !== opts.chatId) return false;
  if (opts.branchId && liveBranch !== opts.branchId) return false;
  return true;
}

export async function indexNewTurnItems(
  opts: PostCommitVectorIndexOptions,
): Promise<{ embedded: number; skipped: number; failed: number }> {
  const same=vectorFence(opts.host);
  const valid=()=>same() && isCommitFenceIntact(opts);
  const cfg = normalizeVectorSettings(opts.settings);
  if (!cfg.enabled) return { embedded: 0, skipped: 0, failed: 0 };

  const occIds = new Set((opts.newOccurrenceIds || []).filter(Boolean));
  const pulseIds = new Set((opts.newPulseIds || []).filter(Boolean));
  if (occIds.size === 0 && pulseIds.size === 0) {
    return { embedded: 0, skipped: 0, failed: 0 };
  }
  if (!valid()) {
    return { embedded: 0, skipped: 0, failed: 0 };
  }

  const claimedSpaces: string[] = [];
  let embedded = 0;
  let skipped = 0;
  let failed = 0;

  try {
    const whitelistInput = buildVectorWhitelistInput(opts.engine, opts.index, opts.player);
    const eligible = filterPreMergeVectorItems(
      collectVectorEligibleByIds(whitelistInput, occIds, pulseIds),
      opts.engine,
      opts.index,
      whitelistInput,
    );
    if (!eligible.length) {
      return { embedded: 0, skipped: 0, failed: 0 };
    }

    const hostCtx = await resolveHostVectorContext({
      settings: cfg,
      engine: opts.engine,
      host: opts.host,
      chatId: opts.chatId,
      branchId: opts.branchId,
      hostBridge: opts.hostBridge,
    });
    if(!valid())return {embedded,skipped,failed};
    if (hostCtx) {
      if (!hostCtx.profile || !hostCtx.collectionId) {
        return { embedded: 0, skipped: eligible.length, failed: 0 };
      }
      const timeoutMs =
        typeof opts.timeoutMs === 'number' && Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0
          ? opts.timeoutMs
          : POST_COMMIT_TIMEOUT_MS;
      const guard = createCombinedTimeoutSignal(opts.signal, timeoutMs);
      try {
        const existingHashes = new Set(
          await hostCtx.bridge.listHashes({
            profile: hostCtx.profile,
            collectionId: hostCtx.collectionId,
            signal: guard.signal,
          }),
        );
        if (!valid()) return { embedded, skipped, failed };

        const toInsert: Array<{ item: VectorEligibleItem; hash: number }> = [];
        for (const item of eligible) {
          if (toInsert.length >= POST_COMMIT_BATCH_CAP) {
            skipped++;
            continue;
          }
          const numHash = numericHashOfTextHash(item.textHash);
          const spaceKey = `host:${hostCtx.collectionId}:${item.textHash}`;
          if (existingHashes.has(numHash) || inflightHashes.has(spaceKey)) {
            skipped++;
            continue;
          }
          inflightHashes.add(spaceKey);
          claimedSpaces.push(spaceKey);
          toInsert.push({ item, hash: numHash });
        }
        if (!toInsert.length || !valid()) {
          return { embedded, skipped, failed };
        }
        await hostCtx.bridge.insert({
          profile: hostCtx.profile,
          collectionId: hostCtx.collectionId,
          items: toInsert.map(({ item, hash }, idx) => ({
            hash,
            text: item.text,
            index: idx,
            metadata: { itemId: item.id, kind: item.kind, textHash: item.textHash },
          })),
          signal: guard.signal,
        });
        embedded += toInsert.length;
      } finally {
        guard.dispose();
      }
      return { embedded, skipped, failed };
    }

    if(!valid())return {embedded,skipped,failed};
    const store = opts.store ?? getSharedVectorStore();
    const epKey = scopedEndpoint(cfg.baseUrl,opts.host?.localMemoryScope?.());
    const model = cfg.model.trim();
    const allCampaignEligible = filterPreMergeVectorItems(
      collectVectorEligibleItems(whitelistInput),
      opts.engine,
      opts.index,
      whitelistInput,
    );
    await ensureCampaignVectorHydrated({
      engine: opts.engine,
      host: opts.host,
      chatId: opts.chatId,
      branchId: opts.branchId,
      endpointKey: epKey,
      model,
      store,
      eligible: allCampaignEligible,
    });
    const preferredDim =
      resolveRequestDimensions(cfg) ?? store.getLastKnownDim(epKey, model);

    const toEmbed: VectorEligibleItem[] = [];
    for (const item of eligible) {
      if (toEmbed.length >= POST_COMMIT_BATCH_CAP) {
        skipped++;
        continue;
      }
      const spaceKey = contentSpaceKey(item.textHash, epKey, model);
      if (inflightHashes.has(spaceKey)) {
        skipped++;
        continue;
      }
      const cached = await store.hasAnyDimForSpace(
        item.textHash,
        epKey,
        model,
        preferredDim,
      );
      if (cached || inflightHashes.has(spaceKey)) {
        skipped++;
        continue;
      }
      inflightHashes.add(spaceKey);
      claimedSpaces.push(spaceKey);
      toEmbed.push(item);
    }

    if (!toEmbed.length || !valid()) {
      return { embedded, skipped, failed };
    }

    const apiKey = opts.apiKey !== undefined ? opts.apiKey : readEmbedApiKey();
    const timeoutMs =
      typeof opts.timeoutMs === 'number' && Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0
        ? opts.timeoutMs
        : POST_COMMIT_TIMEOUT_MS;

    const res = await embedTexts({
      settings: cfg,
      apiKey,
      texts: toEmbed.map((x) => x.text),
      isQuery: false,
      timeoutMs,
      signal: opts.signal,
      fetchImpl: opts.fetchImpl,
      pageProtocol: opts.pageProtocol,
    });

    if (!valid()) {
      return { embedded, skipped, failed };
    }

    for (let i = 0; i < toEmbed.length; i++) {
      const vec = res.vectors[i];
      if (!vec) {
        failed++;
        continue;
      }
      const stored = await store.putRawVector({
        textHash: toEmbed[i].textHash,
        endpointKey: epKey,
        model,
        raw: vec,
      });
      if (stored) embedded++;
      else failed++;
    }
    if (embedded > 0 && valid()) {
      const scope = resolveCampaignScope({
        engine: opts.engine,
        host: opts.host,
        chatId: opts.chatId,
        branchId: opts.branchId,
      });
      await syncCampaignVectorSnapshot({
        chatId: scope.chatId,
        branchId: scope.branchId,
        endpointKey: epKey,
        model,
        store,
        eligible: allCampaignEligible,
      });
    }
  } catch {
    // Silent fail-open: post-commit indexing must NEVER throw or spam console.
    failed += Math.max(0, claimedSpaces.length - embedded - failed);
  } finally {
    for (const key of claimedSpaces) {
      inflightHashes.delete(key);
    }
  }

  return { embedded, skipped, failed };
}

export function schedulePostCommitVectorIndex(
  opts: PostCommitVectorIndexOptions,
): Promise<{ embedded: number; skipped: number; failed: number }> {
  return indexNewTurnItems(opts).catch(() => ({ embedded: 0, skipped: 0, failed: 0 }));
}

export async function inspectCampaignVectorStats(
  engine: VectorEngineLike,
  settings: VectorRecallSettings,
  store?: VectorStore,
  hostOpts?: { host?: VectorHostLike; hostBridge?: VectorHostBridge },
): Promise<CampaignVectorStats> {
  const cfg = normalizeVectorSettings(settings);
  const valid=vectorFence(hostOpts?.host);
  const empty={totalEligible:0,cachedCount:0,pendingCount:0,storeCount:0};
  if(!valid())return empty;
  const index = engine.current?.index;
  const hostCtx = await resolveHostVectorContext({
    settings: cfg,
    engine,
    host: hostOpts?.host,
    hostBridge: hostOpts?.hostBridge,
  });

  if(!valid())return empty;
  if (hostCtx) {
    if (!index) {
      return { totalEligible: 0, cachedCount: 0, pendingCount: 0, storeCount: 0 };
    }
    const whitelistInput = buildVectorWhitelistInput(engine, index);
    const eligible = filterPreMergeVectorItems(
      collectVectorEligibleItems(whitelistInput),
      engine,
      index,
      whitelistInput,
    );
    if (!eligible.length || !hostCtx.profile || !hostCtx.collectionId) {
      return {
        totalEligible: eligible.length,
        cachedCount: 0,
        pendingCount: eligible.length,
        storeCount: 0,
      };
    }
    try {
      const existingHashes = new Set(
        await hostCtx.bridge.listHashes({
          profile: hostCtx.profile,
          collectionId: hostCtx.collectionId,
        }),
      );
      if(!valid())return empty;
      let cachedCount = 0;
      for (const item of eligible) {
        if (existingHashes.has(numericHashOfTextHash(item.textHash))) cachedCount++;
      }
      return {
        totalEligible: eligible.length,
        cachedCount,
        pendingCount: Math.max(0, eligible.length - cachedCount),
        storeCount: existingHashes.size,
      };
    } catch {
      return {
        totalEligible: eligible.length,
        cachedCount: 0,
        pendingCount: eligible.length,
        storeCount: 0,
      };
    }
  }

  const activeStore = store ?? getSharedVectorStore();
  if (!index) {
    return { totalEligible: 0, cachedCount: 0, pendingCount: 0, storeCount: 0 };
  }

  const whitelistInput = buildVectorWhitelistInput(engine, index);
  const eligible = filterPreMergeVectorItems(
    collectVectorEligibleItems(whitelistInput),
    engine,
    index,
    whitelistInput,
  );
  const epKey = scopedEndpoint(cfg.baseUrl,hostOpts?.host?.localMemoryScope?.());
  const model = cfg.model.trim();
  await ensureCampaignVectorHydrated({
    engine,
    host: hostOpts?.host,
    endpointKey: epKey,
    model,
    store: activeStore,
    eligible,
  });
  if(!valid())return empty;
  const preferredDim =
    resolveRequestDimensions(cfg) ?? activeStore.getLastKnownDim(epKey, model);

  let cachedCount = 0;
  for (const item of eligible) {
    if (await activeStore.hasAnyDimForSpace(item.textHash, epKey, model, preferredDim)) {
      cachedCount++;
    }
  }

  if(!valid())return empty;
  return {
    totalEligible: eligible.length,
    cachedCount,
    pendingCount: Math.max(0, eligible.length - cachedCount),
    storeCount:cachedCount,
  };
}

function abortableDelay(ms: number, signal: AbortSignal): Promise<void> {
  if (ms <= 0 || signal.aborted) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export async function runCampaignBackfill(
  opts: BackfillOptions,
): Promise<BackfillProgress> {
  // Replace any prior running backfill cleanly.
  cancelCampaignBackfill();

  const ac = new AbortController();
  const onCallerAbort = () => ac.abort();
  if (opts.signal?.aborted || opts.host.localMemoryScope?.()==='') {
    const cancelled: BackfillProgress = {
      running: false,
      total: 0,
      done: 0,
      cachedSkipped: 0,
      embedded: 0,
      failed: 0,
      cancelled: true,
    };
    backfillProgress = cancelled;
    opts.onProgress?.({ ...cancelled });
    return cancelled;
  }
  opts.signal?.addEventListener('abort', onCallerAbort, { once: true });

  const valid=vectorFence(opts.host);
  const startChat = String(opts.host.chatId() ?? '');
  const startBranch = String(opts.engine.campaign()?.branchId ?? '');
  backfillAc = ac;
  backfillFence = { chatId: startChat, branchId: startBranch };

  const isFenceIntact = (): boolean =>
    !ac.signal.aborted &&
    valid() && backfillAc === ac &&
    String(opts.host.chatId() ?? '') === startChat &&
    String(opts.engine.campaign()?.branchId ?? '') === startBranch;

  const cfg = normalizeVectorSettings(opts.settings);
  const store = opts.store ?? getSharedVectorStore();
  const epKey = scopedEndpoint(cfg.baseUrl,opts.host?.localMemoryScope?.());
  const model = cfg.model.trim();
  const apiKey = opts.apiKey !== undefined ? opts.apiKey : readEmbedApiKey();
  const batchSize = Math.max(1, Math.min(50, Math.floor(opts.batchSize ?? 10)));
  const delayMs = Math.max(0, Math.floor(opts.delayMs ?? 350));
  const timeoutMs =
    typeof opts.timeoutMs === 'number' && Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0
      ? opts.timeoutMs
      : BACKFILL_TIMEOUT_MS;

  const index = opts.engine.current?.index;
  const whitelistInput = index ? buildVectorWhitelistInput(opts.engine, index) : null;
  const eligible = index && whitelistInput
    ? filterPreMergeVectorItems(
        collectVectorEligibleItems(whitelistInput),
        opts.engine,
        index,
        whitelistInput,
      )
    : [];

  const progress: BackfillProgress = {
    running: true,
    total: eligible.length,
    done: 0,
    cachedSkipped: 0,
    embedded: 0,
    failed: 0,
    cancelled: false,
  };

  const emitProgress = () => {
    backfillProgress = { ...progress };
    try {
      opts.onProgress?.({ ...progress });
    } catch {
      /* progress observer must never break backfill */
    }
  };

  emitProgress();

  try {
    const hostCtx = await resolveHostVectorContext({
      settings: cfg,
      engine: opts.engine,
      host: opts.host,
      chatId: startChat,
      branchId: startBranch,
      hostBridge: opts.hostBridge,
    });
    if(!isFenceIntact()) { progress.cancelled=true; return {...progress,running:false}; }
    if (hostCtx) {
      if (!hostCtx.profile || !hostCtx.collectionId) {
        progress.error = '未找到有效的酒馆账号向量预设或当前聊天未绑定。';
        emitProgress();
        return { ...progress, running: false };
      }
      const listGuard = createCombinedTimeoutSignal(ac.signal, timeoutMs);
      let existingHashes = new Set<number>();
      try {
        existingHashes = new Set(
          await hostCtx.bridge.listHashes({
            profile: hostCtx.profile,
            collectionId: hostCtx.collectionId,
            signal: listGuard.signal,
          }),
        );
      } catch (err) {
        if (!isFenceIntact()) {
          progress.cancelled = true;
        } else {
          const mapped = mapHostVectorError(err, {
            timedOut: listGuard.didTimeout(),
            externalAborted: ac.signal.aborted,
          });
          progress.error = sanitizeDetail(mapped.message) || '读取酒馆向量索引列表失败。';
        }
        emitProgress();
        return { ...progress, running: false };
      } finally {
        listGuard.dispose();
      }

      const seenSpaces = new Set<string>();
      const pendingHost: Array<{ item: VectorEligibleItem; hash: number; spaceKey: string }> = [];
      for (const item of eligible) {
        if (!isFenceIntact()) {
          progress.cancelled = true;
          break;
        }
        const numHash = numericHashOfTextHash(item.textHash);
        const spaceKey = `host:${hostCtx.collectionId}:${item.textHash}`;
        if (seenSpaces.has(spaceKey) || inflightHashes.has(spaceKey) || existingHashes.has(numHash)) {
          progress.cachedSkipped++;
          progress.done++;
          continue;
        }
        seenSpaces.add(spaceKey);
        pendingHost.push({ item, hash: numHash, spaceKey });
      }
      if (progress.cachedSkipped > 0 || progress.cancelled) emitProgress();

      for (let offset = 0; offset < pendingHost.length; offset += batchSize) {
        if (!isFenceIntact()) {
          progress.cancelled = true;
          break;
        }
        if (offset > 0 && delayMs > 0) {
          await abortableDelay(delayMs, ac.signal);
          if (!isFenceIntact()) {
            progress.cancelled = true;
            break;
          }
        }
        const chunk = pendingHost.slice(offset, offset + batchSize);
        const batch: Array<{ item: VectorEligibleItem; hash: number; spaceKey: string }> = [];
        const claimedSpaces: string[] = [];
        const batchGuard = createCombinedTimeoutSignal(ac.signal, timeoutMs);
        try {
          for (const entry of chunk) {
            if (!isFenceIntact()) {
              progress.cancelled = true;
              break;
            }
            if (inflightHashes.has(entry.spaceKey)) {
              progress.cachedSkipped++;
              progress.done++;
              continue;
            }
            inflightHashes.add(entry.spaceKey);
            claimedSpaces.push(entry.spaceKey);
            batch.push(entry);
          }
          if (progress.cancelled) break;
          if (!batch.length) {
            emitProgress();
            continue;
          }
          await hostCtx.bridge.insert({
            profile: hostCtx.profile,
            collectionId: hostCtx.collectionId,
            items: batch.map((b, idx) => ({
              hash: b.hash,
              text: b.item.text,
              index: offset + idx,
              metadata: { itemId: b.item.id, kind: b.item.kind, textHash: b.item.textHash },
            })),
            signal: batchGuard.signal,
          });
          if (!isFenceIntact()) {
            progress.cancelled = true;
            break;
          }
          progress.embedded += batch.length;
          progress.done += batch.length;
          emitProgress();
        } catch (err) {
          if (!isFenceIntact()) {
            progress.cancelled = true;
            break;
          }
          const mapped = mapHostVectorError(err, {
            timedOut: batchGuard.didTimeout(),
            externalAborted: ac.signal.aborted,
          });
          if (mapped.code === 'aborted') {
            progress.cancelled = true;
            break;
          }
          progress.failed += batch.length;
          progress.done += batch.length;
          progress.error = sanitizeDetail(mapped.message) || '写入酒馆账号向量索引失败。';
          emitProgress();
          break;
        } finally {
          batchGuard.dispose();
          for (const key of claimedSpaces) inflightHashes.delete(key);
        }
      }
      return { ...progress, running: false };
    }

    await ensureCampaignVectorHydrated({
      engine: opts.engine,
      host: opts.host,
      chatId: startChat,
      branchId: startBranch,
      endpointKey: epKey,
      model,
      store,
      eligible,
    });

    const preferredDim =
      resolveRequestDimensions(cfg) ?? store.getLastKnownDim(epKey, model);

    // Pre-filter already cached, currently in-flight, or duplicate-text items.
    const seenSpaces = new Set<string>();
    const pending: Array<{ item: VectorEligibleItem; spaceKey: string }> = [];

    for (const item of eligible) {
      if (!isFenceIntact()) {
        progress.cancelled = true;
        break;
      }
      const spaceKey = contentSpaceKey(item.textHash, epKey, model);
      if (seenSpaces.has(spaceKey) || inflightHashes.has(spaceKey)) {
        progress.cachedSkipped++;
        progress.done++;
        continue;
      }
      const cached = await store.hasAnyDimForSpace(
        item.textHash,
        epKey,
        model,
        preferredDim,
      );
      if (!isFenceIntact()) {
        progress.cancelled = true;
        break;
      }
      if (cached || inflightHashes.has(spaceKey)) {
        progress.cachedSkipped++;
        progress.done++;
        continue;
      }
      seenSpaces.add(spaceKey);
      pending.push({ item, spaceKey });
    }

    if (progress.cachedSkipped > 0 || progress.cancelled) {
      emitProgress();
    }

    for (let offset = 0; offset < pending.length; offset += batchSize) {
      if (!isFenceIntact()) {
        progress.cancelled = true;
        break;
      }
      if (offset > 0 && delayMs > 0) {
        await abortableDelay(delayMs, ac.signal);
        if (!isFenceIntact()) {
          progress.cancelled = true;
          break;
        }
      }

      const chunk = pending.slice(offset, offset + batchSize);
      const batch: Array<{ item: VectorEligibleItem; spaceKey: string }> = [];
      const claimedSpaces: string[] = [];

      try {
        for (const entry of chunk) {
          if (!isFenceIntact()) {
            progress.cancelled = true;
            break;
          }
          if (inflightHashes.has(entry.spaceKey)) {
            progress.cachedSkipped++;
            progress.done++;
            continue;
          }
          const latestDim =
            resolveRequestDimensions(cfg) ?? store.getLastKnownDim(epKey, model);
          const cachedNow = await store.hasAnyDimForSpace(
            entry.item.textHash,
            epKey,
            model,
            latestDim,
          );
          if (!isFenceIntact()) {
            progress.cancelled = true;
            break;
          }
          if (cachedNow || inflightHashes.has(entry.spaceKey)) {
            progress.cachedSkipped++;
            progress.done++;
            continue;
          }
          inflightHashes.add(entry.spaceKey);
          claimedSpaces.push(entry.spaceKey);
          batch.push(entry);
        }

        if (progress.cancelled) break;
        if (!batch.length) {
          emitProgress();
          continue;
        }

        const embedRes = await embedTexts({
          settings: cfg,
          apiKey,
          texts: batch.map((b) => b.item.text),
          isQuery: false,
          timeoutMs,
          signal: ac.signal,
          fetchImpl: opts.fetchImpl,
          pageProtocol: opts.pageProtocol,
        });

        if (!isFenceIntact()) {
          progress.cancelled = true;
          break;
        }

        for (let i = 0; i < batch.length; i++) {
          if (!isFenceIntact()) {
            progress.cancelled = true;
            break;
          }
          const vec = embedRes.vectors[i];
          if (!vec) {
            progress.failed++;
            progress.done++;
            continue;
          }
          const stored = await store.putRawVector({
            textHash: batch[i].item.textHash,
            endpointKey: epKey,
            model,
            raw: vec,
          });
          if (stored) progress.embedded++;
          else progress.failed++;
          progress.done++;
        }

        emitProgress();
        if (progress.cancelled) break;
      } catch (err) {
        if (
          !isFenceIntact() ||
          (err instanceof VectorClientError && err.code === 'aborted')
        ) {
          progress.cancelled = true;
          break;
        }
        const msg = sanitizeDetail(
          err instanceof Error ? err.message : String(err),
          apiKey,
        );
        progress.failed += batch.length;
        progress.done += batch.length;
        progress.error = msg || '批量建立向量索引失败。';
        emitProgress();
        break;
      } finally {
        for (const key of claimedSpaces) {
          inflightHashes.delete(key);
        }
      }
    }

    if (progress.embedded > 0 && isFenceIntact()) {
      await syncCampaignVectorSnapshot({
        chatId: opts.host.localMemoryScope?.()??startChat,
        branchId: startBranch,
        endpointKey: epKey,
        model,
        store,
        eligible,
      });
    }
  } finally {
    opts.signal?.removeEventListener('abort', onCallerAbort);
    progress.running = false;
    if (backfillAc === ac) {
      backfillAc = null;
      backfillFence = null;
    }
    emitProgress();
  }

  return { ...progress };
}

export async function clearVectorCache(
  store?: VectorStore,
  hostCleanup?: {
    settings?: VectorRecallSettings;
    engine?: VectorEngineLike;
    host?: VectorHostLike;
    hostBridge?: VectorHostBridge;
    chatId?: string;
    branchId?: string;
  },
): Promise<void> {
  const activeStore = store ?? getSharedVectorStore();
  if (hostCleanup?.settings) {
    const cfg=normalizeVectorSettings(hostCleanup.settings);
    const host=hostCleanup.host, owner=host?.localMemoryScope?.();
    if(!host || !owner || !host.getCampaign()?.branchId)throw Error('缺少本局或分支归属，未清理。');
    const scope=resolveCampaignScope(hostCleanup);
    const valid=vectorFence(host);
    const check=()=>{
      if (!scope.chatId || !valid() || host.isWriter?.()===false ||
        (hostCleanup.chatId && host.chatId()!==hostCleanup.chatId) ||
        (hostCleanup?.branchId && host?.getCampaign()?.branchId!==hostCleanup.branchId))
        throw Error('本局身份、分支或写入权限已变化，已停止清理。');
    };
    check();
    const hostCtx=await resolveHostVectorContext({...hostCleanup,settings:cfg});
    check();
    if(hostCtx){
      if(!hostCtx.collectionId)throw Error('没有确认当前连接的集合，已取消清理。');
      if(owner)invalidations.set(owner,(invalidations.get(owner)??0)+1);
      await hostCtx.bridge.purgeCollection({collectionId:hostCtx.collectionId});
    }else{
      if(cfg.transport==='host_profile')throw Error('酒馆向量服务不可用，未清理本地缓存。');
      const model=cfg.model.trim();
      if(!model)throw Error('请先选择需要清理的向量连接。');
      const epKey=scopedEndpoint(cfg.baseUrl,owner);
      const name=vectorSnapshotFileName(scope.chatId,scope.branchId,epKey,model);
      await Promise.allSettled([...(hydratingByStore.get(activeStore)?.values()??[])]);
      await flushPendingVectorSync();
      check();
      await withUserFileLock(name,async()=>{
        check();
        const remote=isUserFileStoreAvailable()?await readUserJsonFile<ServerVectorSnapshot>(name):null;
        check();
        if(remote!==null && !acceptSnapshot(remote,snapshotOwner(scope.chatId,scope.branchId,epKey,model),epKey))
          throw Error('账号副本归属不明，已保留原件。');
        if(owner)invalidations.set(owner,(invalidations.get(owner)??0)+1);
        if(remote!==null)await deleteUserFile(name);
        await activeStore.clearPartition(epKey,model);
        const keys=hydratedByStore.get(activeStore);
        keys?.forEach(key=>{if(key.startsWith(name+':'))keys.delete(key);});
      });
    }
  } else {
    throw Error('缺少本局清理目标，未清理。');
  }
  setLastTelemetry(null);
}

// Unowned vectors carry no account proof. Reuse only the mathematical result for
// identical, already eligible input. No text, old scope, or server record is imported.
export async function previewLegacyVectors(engine:VectorEngineLike,host:VectorHostLike,
  settings:VectorRecallSettings,store=getSharedVectorStore(),stillHere:()=>boolean=()=>true){
  const cfg=normalizeVectorSettings(settings),model=cfg.model.trim();
  if(cfg.transport==='host_profile'||(!cfg.transport&&cfg.hostEmbedProfileId))throw Error('酒馆托管的旧集合不能核实逐条归属，已保留原状。');
  if(!settings.model?.trim()||!model||model.includes('|')||!sanitizeEndpointUrl(settings.baseUrl).ok)throw Error('请先选择有效的直连地址和模型。');
  const owner=host.localMemoryScope?.(),c=engine.campaign(),index=engine.current?.index;
  if(!owner||!c?.enabled||!c.branchId||!index||!host.isWriter?.()||!host.memoryEpoch)
    throw Error('当前没有可核实且可写的本局分支。');
  const valid=vectorFence(host),rev=c.revision,profile=c.worldProfileId,chat=host.chatId();
  const same=()=>valid()&&stillHere()&&host.isWriter?.()===true&&!!c.enabled&&host.chatId()===chat&&
    c.revision===rev&&c.worldProfileId===profile&&engine.campaign()===c&&engine.current?.index===index;
  const assertHere=()=>{if(!same())throw Error('本局、设置或写入权限有变化，请重新预览。');};
  const source=endpointKeyOf(cfg.baseUrl),target=scopedEndpoint(cfg.baseUrl,owner);
  function eligibleHashes(){
    const args=buildVectorWhitelistInput(engine,index!);
    const items=filterPreMergeVectorItems(collectVectorEligibleItems(args),engine,index!,args);
    return new Map(items.filter(i=>!!i.textHash).map(i=>[contentSpaceKey(i.textHash,source,model),i.textHash]));
  }
  const hashes=eligibleHashes(),spaces=new Set(hashes.keys());
  const dest=new Set([...hashes.values()].map(hash=>contentSpaceKey(hash,target,model)));
  assertHere();
  const [old,current]=await Promise.all([store.exportSnapshotRecords({spaces,endpointKey:source,model}),
    store.exportSnapshotRecords({spaces:dest,endpointKey:target,model,maxRecords:10000})]);
  assertHere();
  const present=new Set(current.map(row=>row.space));
  const dims=new Set(current.map(row=>row.dim));
  const known=resolveRequestDimensions(cfg)??store.getLastKnownDim(target,model);
  if(known)dims.add(known);
  const groups=new Map<string,SerializedVectorRecord[]>();
  for(const row of old){
    const rec=sanitizeSnapshotRecord(row,spaces);
    if(!rec||base64ToInt8(rec.qb64)?.length!==rec.dim)continue;
    const list=groups.get(rec.space)??[];list.push(rec);groups.set(rec.space,list);
  }
  // Don't guess a model dimension if records with this name disagree.
  if(!dims.size)for(const records of groups.values())for(const row of records)dims.add(row.dim);
  const copies:{source:SerializedVectorRecord;space:string}[]=[];
  for(const [key,list] of groups){
    const space=contentSpaceKey(hashes.get(key)!,target,model);
    if(!present.has(space)&&dims.size===1&&list.length===1&&dims.has(list[0].dim))copies.push({source:list[0],space});
  }
  let used=false;
  return {count:copies.length,skipped:old.length-copies.length,model,confirm:async()=>{
    if(used)throw Error('这次确认已处理，请重新预览。');
    used=true;
    assertHere();
    if(!copies.length)return 0;
    const name=vectorSnapshotFileName(owner,c.branchId,target,model);
    return withUserFileLock(name,async()=>{
      assertHere();
      const now=eligibleHashes();
      if(!copies.every(row=>now.has(row.source.space)))throw Error('可用记忆已变化，请重新核对。');
      return store.copyVerifiedLegacy(copies,same);
    });
  }};
}
