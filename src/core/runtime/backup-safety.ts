// M30.1a: Pure core safety primitives for 10-state pack fault classification,
// 4-format backup/rescue/emergency recognition & dry-run verification,
// 6-item read-only import & pause-resume diff previews, cross-pack entity/event collision mapping,
// independent fork sanitization, and content-fingerprint-bound unsaved rescue protection.
//
// Strict boundary invariants:
// - Zero host globals, zero DOM/browser storage imports, 100% deterministic.
import { validGameplayValue, writeGameplayValue } from './campaign-settings';
import { validatePack, validatePackText, type LoadedPack } from '../domain/pack';
import { buildBootstrap } from '../domain/schedule';
import { withReferenceOnly } from './pack-continuity';
import { formatTick } from '../domain/time';
import type { CanonPack, Id, PackEntity } from '../domain/types';
import { deepClone, EngineError, newId, sha256, uniq } from '../domain/util';
import { sanitizeConvergenceConfig } from '../domain/world-convergence';
import type { PackLoadOutcome, PackLoadStatus } from './host';
import { pruneLivingWorldForBranch } from './living-world';
import { earliestChange, interpretationsFor, replay } from './replay';
import {
  ENGINE_RELEASE,
  STORAGE_VERSION,
  type ArchivedRescueBundle,
  type CampaignData,
  type CampaignRollbackPoint,
  type Interpretation,
  type ManualRecord,
  type PackRef,
  type SourceEntry,
} from './types';

function canonicalizeForSaveDigest(val: unknown, isRoot = false): unknown {
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) return val.map((item) => canonicalizeForSaveDigest(item, false));
  const rec = val as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(rec).sort()) {
    if (isRoot && k === 'saveToken') continue;
    const v = rec[k];
    if (v === undefined) continue;
    out[k] = canonicalizeForSaveDigest(v, false);
  }
  return out;
}

/** Deterministic SHA-256 digest of all persisted `CampaignData` business fields (excluding volatile `saveToken`). */
export function canonicalCampaignSaveDigest(camp: unknown): string {
  if (!camp || typeof camp !== 'object') return 'null';
  const jsonClean = JSON.parse(JSON.stringify(camp));
  return sha256(JSON.stringify(canonicalizeForSaveDigest(jsonClean, true)));
}

// ---------------------------------------------------------------------------------------------
// 1. 10-State Structured Pack Load Classification

const TRANSIENT_PACK_STATUSES: ReadonlySet<PackLoadStatus> = new Set<PackLoadStatus>([
  'network_offline',
  'request_timeout',
  'auth_expired',
  'server_unavailable',
  'not_loaded_yet',
  'unknown_load_error',
]);

export function isTransientPackLoadStatus(status: PackLoadStatus): boolean {
  return TRANSIENT_PACK_STATUSES.has(status);
}

export function looksLikeHtmlLoginOrGateway(body: string, contentType?: string | null): boolean {
  const ct = String(contentType || '').toLowerCase();
  if (ct.includes('text/html') || ct.includes('application/xhtml+xml')) return true;
  const head = String(body || '').trimStart().slice(0, 512).toLowerCase();
  return head.startsWith('<!doctype html')
    || head.startsWith('<html')
    || (head.startsWith('<') && /<(?:html|head|body|form|title)\b/.test(head));
}

export function classifyPackFetchException(err: unknown, isOfflineHint = false): PackLoadOutcome {
  if (isOfflineHint) {
    return {
      status: 'network_offline',
      text: null,
      detail: err instanceof Error ? err.message : 'browser offline',
      transient: true,
    };
  }
  const name = String((err as { name?: unknown } | null)?.name || '');
  const msg = String((err as { message?: unknown } | null)?.message ?? err ?? '');
  if (name === 'AbortError' || name === 'TimeoutError' || /timeout|timed\s*out|aborted|etimedout/i.test(msg)) {
    return {
      status: 'request_timeout',
      text: null,
      detail: msg || 'request timed out',
      transient: true,
    };
  }
  if (/failed to fetch|networkerror|network\s*error|fetch failed|econnrefused|econnreset|enotfound|offline|dns/i.test(msg)) {
    return {
      status: 'network_offline',
      text: null,
      detail: msg || 'network unreachable',
      transient: true,
    };
  }
  return {
    status: 'unknown_load_error',
    text: null,
    detail: msg || 'unknown fetch failure',
    transient: true,
  };
}

export function classifyHttpPackPayload(input: {
  httpStatus: number;
  contentType?: string | null;
  redirectedToLogin?: boolean;
  bodyText: string;
  expectedHash?: string;
  file?: string;
}): PackLoadOutcome {
  const { httpStatus, contentType, redirectedToLogin, bodyText, expectedHash, file } = input;
  if (redirectedToLogin || httpStatus === 401 || httpStatus === 403) {
    return {
      status: 'auth_expired',
      text: null,
      file,
      httpStatus,
      detail: `HTTP ${httpStatus} authentication or permission required`,
      transient: true,
    };
  }
  if (httpStatus === 404) {
    return {
      status: 'file_not_found',
      text: null,
      file,
      httpStatus,
      detail: `HTTP 404 (${file || 'pack'})`,
      transient: false,
    };
  }
  if (httpStatus === 408) {
    return {
      status: 'request_timeout',
      text: null,
      file,
      httpStatus,
      detail: 'HTTP 408 request timeout',
      transient: true,
    };
  }
  if (httpStatus === 429 || (httpStatus >= 500 && httpStatus <= 599)) {
    return {
      status: 'server_unavailable',
      text: null,
      file,
      httpStatus,
      detail: `HTTP ${httpStatus} server temporarily unavailable`,
      transient: true,
    };
  }
  if (httpStatus < 200 || httpStatus >= 300) {
    return {
      status: 'unknown_load_error',
      text: null,
      file,
      httpStatus,
      detail: `HTTP ${httpStatus}`,
      transient: true,
    };
  }
  if (looksLikeHtmlLoginOrGateway(bodyText, contentType)) {
    return {
      status: 'auth_expired',
      text: null,
      file,
      httpStatus,
      detail: 'HTTP 200 returned HTML login/gateway page instead of JSON pack',
      transient: true,
    };
  }
  return classifyLoadedPackText(bodyText, expectedHash, file, httpStatus);
}

export function classifyLoadedPackText(
  bodyText: string,
  expectedHash?: string,
  file?: string,
  httpStatus?: number,
): PackLoadOutcome {
  const trimmed = String(bodyText ?? '').trim();
  if (!trimmed) {
    return {
      status: 'file_corrupted',
      text: null,
      file,
      httpStatus,
      detail: 'empty pack file (0 bytes)',
      transient: false,
    };
  }
  if (looksLikeHtmlLoginOrGateway(trimmed)) {
    return {
      status: 'auth_expired',
      text: null,
      file,
      httpStatus,
      detail: 'received HTML login/gateway response instead of JSON',
      transient: true,
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (e) {
    return {
      status: 'file_corrupted',
      text: null,
      file,
      httpStatus,
      detail: `JSON parse failed: ${(e as Error).message}`,
      transient: false,
    };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      status: 'file_corrupted',
      text: null,
      file,
      httpStatus,
      detail: 'pack root is not a JSON object',
      transient: false,
    };
  }
  const obj = parsed as Record<string, unknown>;
  const hasPackShape =
    typeof obj.pack_id === 'string'
    || typeof obj.schema_version === 'string'
    || Array.isArray(obj.entities)
    || Array.isArray(obj.events);
  if (!hasPackShape) {
    return {
      status: 'file_corrupted',
      text: null,
      file,
      httpStatus,
      detail: 'JSON file is missing core history-pack structure',
      transient: false,
    };
  }
  const validated = validatePack(parsed);
  if (!validated.ok || !validated.loaded) {
    const issueSummary = validated.errors.slice(0, 3).map((e) => `${e.path} ${e.message}`).join('; ');
    return {
      status: 'schema_outdated',
      text: bodyText,
      file,
      httpStatus,
      detail: issueSummary || 'pack schema outdated or incompatible with this engine release',
      transient: false,
    };
  }
  if (expectedHash && validated.loaded.hash !== expectedHash) {
    return {
      status: 'hash_mismatch',
      text: bodyText,
      file,
      httpStatus,
      detail: `pack hash ${validated.loaded.hash.slice(0, 12)} does not match expected ${expectedHash.slice(0, 12)}`,
      transient: false,
    };
  }
  return {
    status: 'ok',
    text: bodyText,
    file,
    httpStatus,
    transient: false,
  };
}

/**
 * Aggregate probe outcomes across multiple candidate sources (e.g. primary packRef.file + library entries).
 * Rule (M30.1a Section 2.4): NEVER conclude `file_not_found` if ANY candidate returned a transient error
 * or a concrete content mismatch/outdated/corrupted file! Only conclude `file_not_found` when all checked
 * candidates explicitly returned `file_not_found` (or zero candidates exist).
 */
export function aggregatePackProbeOutcomes(
  outcomes: readonly PackLoadOutcome[],
  checkedSources: readonly string[],
): PackLoadOutcome {
  for (const o of outcomes) {
    if (o.status === 'ok') return { ...o, checkedSources: [...checkedSources] };
  }
  if (outcomes.length === 0) {
    return {
      status: 'file_not_found',
      text: null,
      detail: 'no stored pack reference or matching library entry',
      checkedSources: [...checkedSources],
      transient: false,
    };
  }
  // Priority: concrete content diagnostics > transient failures > file_not_found
  const priorityOrder: PackLoadStatus[] = [
    'auth_expired',
    'network_offline',
    'request_timeout',
    'server_unavailable',
    'unknown_load_error',
    'schema_outdated',
    'hash_mismatch',
    'file_corrupted',
    'not_loaded_yet',
    'file_not_found',
  ];
  for (const st of priorityOrder) {
    const hit = outcomes.find((o) => o.status === st);
    if (hit) {
      return {
        ...hit,
        checkedSources: [...checkedSources],
        transient: isTransientPackLoadStatus(hit.status),
      };
    }
  }
  return {
    ...outcomes[0],
    checkedSources: [...checkedSources],
  };
}

export interface PackStatusPresentation {
  status: PackLoadStatus;
  transient: boolean;
  isPermanentMissing: boolean;
  allowReplaceOrRescue: boolean;
  recommendedActions: ('retry_check' | 'relogin' | 'export_emergency' | 'open_diagnostic' | 'relink_same_pack' | 'export_rescue_and_replace')[];
  messageZh: string;
  messageEn: string;
}

export function describePackLoadOutcome(
  outcome: PackLoadOutcome,
  c: Pick<CampaignData, 'packRef' | 'packSnapshot' | 'packVersion' | 'packHash'>,
): PackStatusPresentation {
  const title = c?.packRef?.title || c?.packRef?.packId || c?.packSnapshot?.title || '?';
  const what = `${title} v${c?.packVersion || '?'}, hash ${String(c?.packHash || '?').slice(0, 12)}`;
  const fileNote = c?.packRef?.file ? ` (${c.packRef.file})` : '';
  switch (outcome.status) {
    case 'network_offline':
      return {
        status: 'network_offline',
        transient: true,
        isPermanentMissing: false,
        allowReplaceOrRescue: false,
        recommendedActions: ['retry_check', 'export_emergency', 'open_diagnostic'],
        messageZh: `暂时无法连接酒馆读取资料包（${what}）：当前网络断开或无法访问（${outcome.detail || '网络异常'}）。资料包索引未删除，请恢复网络后点「重新检查」，不要急着换包或解绑。`,
        messageEn: `Temporarily unable to reach SillyTavern to load the pack (${what}): network offline (${outcome.detail || 'offline'}). Your library index is kept intact; restore network and click Re-check instead of replacing or unbinding.`,
      };
    case 'request_timeout':
      return {
        status: 'request_timeout',
        transient: true,
        isPermanentMissing: false,
        allowReplaceOrRescue: false,
        recommendedActions: ['retry_check', 'export_emergency', 'open_diagnostic'],
        messageZh: `读取本局资料包（${what}）超时。资料包并未判定丢失，索引已完整保留；请稍后点「重新检查」或先导出本地应急副本。`,
        messageEn: `Timed out while loading the pack (${what}). It is not marked lost and your library index is preserved; click Re-check shortly or export a local emergency copy first.`,
      };
    case 'auth_expired':
      return {
        status: 'auth_expired',
        transient: true,
        isPermanentMissing: false,
        allowReplaceOrRescue: false,
        recommendedActions: ['relogin', 'retry_check', 'export_emergency'],
        messageZh: `酒馆登录状态已失效或权限不足，读取资料包（${what}）被拦截（${outcome.detail || '需要重新登录'}）。请先重新登录酒馆后再点「重新检查」，切勿删除或替换资料包。`,
        messageEn: `SillyTavern login expired or permission was denied while reading the pack (${what}). Log in again and click Re-check; do not delete or replace the pack.`,
      };
    case 'server_unavailable':
      return {
        status: 'server_unavailable',
        transient: true,
        isPermanentMissing: false,
        allowReplaceOrRescue: false,
        recommendedActions: ['retry_check', 'export_emergency', 'open_diagnostic'],
        messageZh: `酒馆或反向代理服务暂时不可用（${outcome.detail || '服务繁忙'}），未能读取资料包（${what}）。原索引与存档均已保留，请待服务恢复后点「重新检查」。`,
        messageEn: `SillyTavern or its proxy is temporarily unavailable (${outcome.detail || 'server busy'}) while loading the pack (${what}). Your index and save are preserved; click Re-check once the server recovers.`,
      };
    case 'not_loaded_yet':
      return {
        status: 'not_loaded_yet',
        transient: true,
        isPermanentMissing: false,
        allowReplaceOrRescue: false,
        recommendedActions: ['retry_check'],
        messageZh: `本局当前已暂停或尚未加载资料包（${what}），并非资料包丢失。可随时点「重新检查」核实资料包状态。`,
        messageEn: `This campaign is paused or its pack (${what}) has not been loaded yet; the pack is not missing.`,
      };
    case 'file_not_found':
      return {
        status: 'file_not_found',
        transient: false,
        isPermanentMissing: true,
        allowReplaceOrRescue: true,
        recommendedActions: ['relink_same_pack', 'export_rescue_and_replace'],
        // Keeps exact substring expected by PR4 & packref.mjs ("已不在历史包库里" / "not in the pack library any more")
        messageZh: `本对话的历史包（${what}）已不在历史包库里${fileNote}。请重新选择这个历史包文件（更新历史包 / 选择历史包文件）；同一个历史包会让对话原样接上，也可先导出抢救包再改用替代包或转纯聊天档。`,
        messageEn: `The history pack of this chat (${what}) is not in the pack library any more${fileNote}. Choose that pack file again (Choose the pack file, or Update next to it in the library); the same pack reconnects the chat as it was.`,
      };
    case 'file_corrupted':
      return {
        status: 'file_corrupted',
        transient: false,
        isPermanentMissing: false,
        allowReplaceOrRescue: true,
        recommendedActions: ['relink_same_pack', 'export_rescue_and_replace', 'open_diagnostic'],
        messageZh: `本对话关联的资料包文件已损坏（并非旧格式：${outcome.detail || 'JSON 无法解析'}）。请重新选择完好的原资料包文件零损耗重连，或先导出残余抢救包再更换资料包。`,
        messageEn: `The pack file linked to this chat is corrupted (not an older schema: ${outcome.detail || 'invalid JSON'}). Re-select an intact copy of the same pack to reconnect, or export a rescue backup before replacing it.`,
      };
    case 'hash_mismatch':
      return {
        status: 'hash_mismatch',
        transient: false,
        isPermanentMissing: false,
        allowReplaceOrRescue: true,
        recommendedActions: ['relink_same_pack', 'export_rescue_and_replace'],
        messageZh: `同名资料包文件内容已发生变化，与本局绑定指纹不一致（${outcome.detail || 'hash 不符'}）。请找回原版资料包文件零费用重连，或先导出抢救包后按更新资料包流程核对切换。`,
        messageEn: `The stored pack file content changed and no longer matches this chat's bound hash (${outcome.detail || 'hash mismatch'}). Re-select the original pack file to reconnect, or export a rescue backup and review a pack update.`,
      };
    case 'schema_outdated':
      return {
        status: 'schema_outdated',
        transient: false,
        isPermanentMissing: false,
        allowReplaceOrRescue: true,
        recommendedActions: ['export_rescue_and_replace'],
        messageZh: `本对话的历史包（${title} v${c.packVersion}）是旧格式，这一版世界织机读不了（${outcome.detail || 'schema outdated'}）。请先导出残余抢救包，再用「更换历史包」换成新版历史包；对话里的消息都不变，换包后按新包重新检查。`,
        messageEn: `The history pack of this chat (${title} v${c.packVersion}) is in an older format this version of 世界织机 does not read (${outcome.detail || 'schema outdated'}). Export a rescue backup first, then use Update pack to switch to a current pack.`,
      };
    case 'unknown_load_error':
    default:
      return {
        status: 'unknown_load_error',
        transient: true,
        isPermanentMissing: false,
        allowReplaceOrRescue: false,
        recommendedActions: ['retry_check', 'open_diagnostic', 'export_emergency'],
        messageZh: `读取本局资料包（${what}）时遇到未分类异常（${outcome.detail || '未知错误'}）。为保护存档，未删除原索引；请先点「重新检查」、查看诊断或导出本地应急副本，暂不建议直接换包或解绑。`,
        messageEn: `An unclassified error occurred while loading the pack (${what}: ${outcome.detail || 'unknown error'}). Your library index is kept safe; retry, inspect diagnostics, or export an emergency copy rather than replacing or unbinding.`,
      };
  }
}

// ---------------------------------------------------------------------------------------------
// 2. Four-Format Backup / Rescue / Emergency Recognition & Dry-Run Re-import Validation

export const BACKUP_SCOPE_NOTICE_ZH = '提示：世界织机插件备份包含本局世界状态、历史包与消息指纹清单，不包含完整酒馆聊天原文；如需备份聊天全文，请同时使用酒馆自带的导出聊天（.jsonl）。';
export const BACKUP_SCOPE_NOTICE_EN = 'Note: A WorldLoom plugin backup stores world state, history pack, and message manifest hashes — it does NOT contain full raw chat prose. Use SillyTavern native chat export (.jsonl) for full prose backups.';

export type CanonFileFormatKind =
  | 'canon-engine-backup'
  | 'canon-engine-rescue-backup'
  | 'canon-engine-unsaved-emergency'
  | 'st-native-jsonl'
  | 'version_too_new'
  | 'corrupted_json'
  | 'unknown_format';

export interface TranscriptManifestItem {
  messageId: string;
  variantId: string;
  contentHash: string;
  role: 'user' | 'gm' | 'system' | string;
}

export interface MissingPackMeta {
  packId: string;
  title: string;
  version: string;
  packHash: string;
  file?: string;
  failureStatus: PackLoadStatus;
  failureReason: string;
}

export interface CanonFullBackupPayload {
  format: 'canon-engine-backup';
  version: number;
  engineVersion: string;
  exportedAt: number;
  exportedChatId: string | null;
  exportedBranchId: string;
  exportedSessionId: string;
  exportedIntegrity: string | null;
  scopeNotice: string;
  contentChecksum: string;
  campaign: CampaignData;
  transcriptManifest: TranscriptManifestItem[];
}

export interface CanonRescueBackupPayload {
  format: 'canon-engine-rescue-backup';
  version: number;
  engineVersion: string;
  exportedAt: number;
  exportedChatId: string | null;
  exportedBranchId: string;
  exportedSessionId: string;
  exportedIntegrity: string | null;
  scopeNotice: string;
  rescueReason: string;
  missingPackMeta: MissingPackMeta;
  rawLegacyPackSnapshot?: unknown;
  contentChecksum: string;
  campaign: CampaignData;
  transcriptManifest: TranscriptManifestItem[];
}

export interface EmergencyPrivacyOptions {
  includeReasoning?: boolean;
  includeOtherSwipes?: boolean;
  includeNeighborContext?: boolean;
}

export interface EmergencySavedMessage {
  floorIndex: number;
  messageId: string | null;
  variantId: string | null;
  role: 'user' | 'gm' | 'system';
  name: string;
  text: string;
  isUnsavedTarget: boolean;
  reasoning?: string;
  otherSwipes?: string[];
}

export interface CanonUnsavedEmergencyPayload {
  format: 'canon-engine-unsaved-emergency';
  version: 1;
  engineVersion: string;
  exportedAt: number;
  scopeNotice: string;
  localOnlyDefault: true;
  anchor: {
    chatId: string | null;
    sessionId: string | null;
    branchId: string | null;
    integrity: string | null;
    revision: number | null;
    recoveryStatus: string;
    reason: string;
  };
  privacyIncluded: {
    includeReasoning: boolean;
    includeOtherSwipes: boolean;
    includeNeighborContext: boolean;
  };
  unsavedDraftInput: string;
  unsavedEditDraft: string;
  primaryTextToRescue: string;
  messages: EmergencySavedMessage[];
  unsavedFingerprint: string;
  contentChecksum: string;
}

export interface RecognizedCanonFile {
  ok: boolean;
  kind: CanonFileFormatKind;
  canImportAsFullCampaign: boolean;
  canImportAsRescue: boolean;
  canExtractEmergencyText: boolean;
  errorZh?: string;
  errorEn?: string;
  loadedPack?: LoadedPack;
  fullBackup?: CanonFullBackupPayload;
  rescueBackup?: CanonRescueBackupPayload;
  emergencyCopy?: CanonUnsavedEmergencyPayload;
}

function looksLikeStNativeJsonl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{')) return false;
  const nl = trimmed.indexOf('\n');
  if (nl < 0) return false;
  const firstLine = trimmed.slice(0, nl).trim();
  const secondLine = trimmed.slice(nl + 1).trim().split('\n')[0]?.trim() || '';
  if (!secondLine.startsWith('{')) return false;
  try {
    const head = JSON.parse(firstLine) as Record<string, unknown>;
    const row2 = JSON.parse(secondLine) as Record<string, unknown>;
    return (
      ('chat_metadata' in head || 'user_name' in head || 'character_name' in head)
      && ('mes' in row2 || 'is_user' in row2)
    );
  } catch {
    return false;
  }
}

// This field is part of existing exports. Preserve field order and coverage.
function backupChecksum(c: CampaignData) {
  return sha256(JSON.stringify({
    sessionId: c.sessionId,
    branchId: c.branchId,
    packHash: c.packHash,
    revision: c.revision,
    manifestLen: c.manifest.length,
  }));
}

export function recognizeCanonFile(rawText: string): RecognizedCanonFile {
  const raw = String(rawText ?? '');
  if (!raw.trim()) {
    return {
      ok: false,
      kind: 'corrupted_json',
      canImportAsFullCampaign: false,
      canImportAsRescue: false,
      canExtractEmergencyText: false,
      errorZh: '文件内容为空，无法导入。',
      errorEn: 'File is empty and cannot be imported.',
    };
  }
  if (looksLikeStNativeJsonl(raw)) {
    return {
      ok: false,
      kind: 'st-native-jsonl',
      canImportAsFullCampaign: false,
      canImportAsRescue: false,
      canExtractEmergencyText: false,
      errorZh: '这是酒馆原生聊天记录文件（.jsonl），不是世界织机插件备份。请使用酒馆聊天管理器的「导入聊天」功能导入该文件，切勿当成插件备份覆盖当前档。',
      errorEn: 'This is a SillyTavern native chat transcript (.jsonl), not a WorldLoom backup. Import it via SillyTavern chat manager instead.',
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    return {
      ok: false,
      kind: 'corrupted_json',
      canImportAsFullCampaign: false,
      canImportAsRescue: false,
      canExtractEmergencyText: false,
      errorZh: `备份文件已损坏，不是有效的 JSON（${(e as Error).message}）。已拦截导入，当前存档未受影响。`,
      errorEn: `Backup file is not valid JSON (${(e as Error).message}). Import blocked without modifying current save.`,
    };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      kind: 'unknown_format',
      canImportAsFullCampaign: false,
      canImportAsRescue: false,
      canExtractEmergencyText: false,
      errorZh: '无法识别的文件结构，不是世界织机备份文件。',
      errorEn: 'Unrecognized JSON structure; not a WorldLoom backup file.',
    };
  }
  const obj = parsed as Record<string, unknown>;
  const fmt = String(obj.format || '');
  const ver = typeof obj.version === 'number' ? obj.version : 0;

  if (fmt === 'canon-engine-unsaved-emergency') {
    if (ver > 1) {
      return {
        ok: false,
        kind: 'version_too_new',
        canImportAsFullCampaign: false,
        canImportAsRescue: false,
        canExtractEmergencyText: false,
        errorZh: `这份应急副本由更高版本写入（version=${ver}），请先升级世界织机后再读取。`,
        errorEn: `Emergency copy version (${ver}) is newer than supported; upgrade WorldLoom first.`,
      };
    }
    const messages = Array.isArray(obj.messages) ? (obj.messages as EmergencySavedMessage[]) : null;
    if (!messages || typeof obj.primaryTextToRescue !== 'string') {
      return {
        ok: false,
        kind: 'corrupted_json',
        canImportAsFullCampaign: false,
        canImportAsRescue: false,
        canExtractEmergencyText: false,
        errorZh: '未保存应急副本缺少必要正文字段，文件可能已损坏。',
        errorEn: 'Unsaved emergency copy is missing required text fields.',
      };
    }
    if (typeof obj.contentChecksum === 'string' && obj.contentChecksum) {
      const expectedSum = sha256(JSON.stringify({
        anchor: obj.anchor,
        unsavedDraftInput: obj.unsavedDraftInput ?? '',
        unsavedEditDraft: obj.unsavedEditDraft ?? '',
        primaryTextToRescue: obj.primaryTextToRescue,
        messages,
      }));
      if (expectedSum !== obj.contentChecksum) {
        return {
          ok: false,
          kind: 'corrupted_json',
          canImportAsFullCampaign: false,
          canImportAsRescue: false,
          canExtractEmergencyText: false,
          errorZh: '应急副本内容校验码不匹配（文件被截断或损坏），已拒绝直接应用。',
          errorEn: 'Emergency copy checksum mismatch (file truncated or altered).',
        };
      }
    }
    return {
      ok: true,
      kind: 'canon-engine-unsaved-emergency',
      canImportAsFullCampaign: false,
      canImportAsRescue: false,
      canExtractEmergencyText: true,
      errorZh: '这是「未保存内容应急副本」，仅包含待抢救正文与定位信息，不能当作完整存档覆盖当前局；请使用应急内容取回/复制功能。',
      errorEn: 'This is an unsaved content emergency copy, not a full campaign backup; extract/copy its text instead of overwriting the save.',
      emergencyCopy: obj as unknown as CanonUnsavedEmergencyPayload,
    };
  }

  if (fmt === 'canon-engine-rescue-backup') {
    if (ver > STORAGE_VERSION) {
      return {
        ok: false,
        kind: 'version_too_new',
        canImportAsFullCampaign: false,
        canImportAsRescue: false,
        canExtractEmergencyText: false,
        errorZh: `抢救包版本过新（storageVersion=${ver} > ${STORAGE_VERSION}），当前版本无法安全导入，请升级插件。`,
        errorEn: `Rescue backup was written by a newer storage version (${ver} > ${STORAGE_VERSION}).`,
      };
    }
    const camp = obj.campaign as CampaignData | undefined;
    const meta = obj.missingPackMeta as MissingPackMeta | undefined;
    if (!camp || typeof camp !== 'object' || ! camp.sessionId || !camp.branchId || !Array.isArray(camp.manifest) || !meta?.packHash) {
      return {
        ok: false,
        kind: 'corrupted_json',
        canImportAsFullCampaign: false,
        canImportAsRescue: false,
        canExtractEmergencyText: false,
        errorZh: '残余抢救包缺少必要的存档结构或原资料包信息，无法导入。',
        errorEn: 'Rescue backup is missing required campaign fields or pack metadata.',
      };
    }
    if (typeof obj.contentChecksum === 'string' && obj.contentChecksum) {
      const check = backupChecksum(camp);
      if (check !== obj.contentChecksum) {
        return {
          ok: false,
          kind: 'corrupted_json',
          canImportAsFullCampaign: false,
          canImportAsRescue: false,
          canExtractEmergencyText: false,
          errorZh: '残余抢救包内容指纹校验失败，文件可能被截断或修改。',
          errorEn: 'Rescue backup checksum verification failed.',
        };
      }
    }
    return {
      ok: true,
      kind: 'canon-engine-rescue-backup',
      canImportAsFullCampaign: false,
      canImportAsRescue: true,
      canExtractEmergencyText: false,
      rescueBackup: obj as unknown as CanonRescueBackupPayload,
    };
  }

  if (fmt === 'canon-engine-backup') {
    if (ver > STORAGE_VERSION) {
      return {
        ok: false,
        kind: 'version_too_new',
        canImportAsFullCampaign: false,
        canImportAsRescue: false,
        canExtractEmergencyText: false,
        errorZh: `备份文件由更高版本的世界织机生成（version=${ver} > ${STORAGE_VERSION}），已拒绝覆盖当前存档。`,
        errorEn: 'backup was written by a newer storage version',
      };
    }
    const camp = obj.campaign as CampaignData | undefined;
    if (!camp || typeof camp !== 'object' || !camp.sessionId || !camp.branchId || !Array.isArray(camp.manifest)) {
      return {
        ok: false,
        kind: 'corrupted_json',
        canImportAsFullCampaign: false,
        canImportAsRescue: false,
        canExtractEmergencyText: false,
        errorZh: '备份文件缺少有效存档字段，已拒绝导入。',
        errorEn: 'not a 世界织机 backup file',
      };
    }
    if (!camp.packSnapshot) {
      return {
        ok: false,
        kind: 'corrupted_json',
        canImportAsFullCampaign: false,
        canImportAsRescue: false,
        canExtractEmergencyText: false,
        errorZh: '这份完整备份内缺少历史资料包快照（packSnapshot），无法作为完整备份导入。',
        errorEn: 'the backup does not contain its history pack',
      };
    }
    const packVal = validatePack(camp.packSnapshot);
    if (!packVal.ok || !packVal.loaded) {
      const detail = packVal.errors.slice(0, 3).map((e) => `${e.path} ${e.message}`).join('; ');
      return {
        ok: false,
        kind: 'canon-engine-backup',
        canImportAsFullCampaign: false,
        canImportAsRescue: true,
        canExtractEmergencyText: false,
        errorZh: `这份旧备份内嵌的历史资料包格式已过旧或损坏（${detail}），不能直接作为完整备份无损重导；请改走抢救恢复（找回新版资料包或转纯聊天档）。`,
        errorEn: `Embedded pack in backup is outdated or invalid (${detail}); use rescue recovery instead of direct full import.`,
        rescueBackup: {
          format: 'canon-engine-rescue-backup',
          version: ver || STORAGE_VERSION,
          engineVersion: String(obj.engineVersion || camp.engineVersion || ENGINE_RELEASE),
          exportedAt: typeof obj.exportedAt === 'number' ? obj.exportedAt : 0,
          exportedChatId: (obj.exportedChatId as string | null | undefined) ?? camp.chatId ?? null,
          exportedBranchId: camp.branchId,
          exportedSessionId: camp.sessionId,
          exportedIntegrity: camp.integrity ?? null,
          scopeNotice: BACKUP_SCOPE_NOTICE_ZH,
          rescueReason: `legacy_backup_pack_unreadable: ${detail}`,
          missingPackMeta: {
            packId: String((camp.packSnapshot as { pack_id?: unknown })?.pack_id || camp.packRef?.packId || 'unknown'),
            title: String((camp.packSnapshot as { title?: unknown })?.title || camp.packRef?.title || '?'),
            version: camp.packVersion,
            packHash: camp.packHash,
            file: camp.packRef?.file,
            failureStatus: 'schema_outdated',
            failureReason: detail,
          },
          rawLegacyPackSnapshot: camp.packSnapshot,
          contentChecksum: '',
          campaign: { ...camp, packSnapshot: undefined },
          transcriptManifest: Array.isArray(obj.transcriptManifest)
            ? (obj.transcriptManifest as TranscriptManifestItem[])
            : camp.manifest,
        },
      };
    }
    if (packVal.loaded.hash !== camp.packHash) {
      return {
        ok: false,
        kind: 'corrupted_json',
        canImportAsFullCampaign: false,
        canImportAsRescue: false,
        canExtractEmergencyText: false,
        errorZh: '备份内历史包快照与记录的 packHash 不一致，已拒绝导入。',
        errorEn: 'backup pack snapshot does not match its recorded hash',
      };
    }
    if (typeof obj.contentChecksum === 'string' && obj.contentChecksum) {
      const check = backupChecksum(camp);
      if (check !== obj.contentChecksum) {
        return {
          ok: false,
          kind: 'corrupted_json',
          canImportAsFullCampaign: false,
          canImportAsRescue: false,
          canExtractEmergencyText: false,
          errorZh: '备份内容校验码不匹配，文件可能已损坏。',
          errorEn: 'backup content checksum mismatch',
        };
      }
    }
    const normalizedFull: CanonFullBackupPayload = {
      format: 'canon-engine-backup',
      version: ver || STORAGE_VERSION,
      engineVersion: String(obj.engineVersion || camp.engineVersion || ENGINE_RELEASE),
      exportedAt: typeof obj.exportedAt === 'number' ? obj.exportedAt : 0,
      exportedChatId: (obj.exportedChatId as string | null | undefined) ?? camp.chatId ?? null,
      exportedBranchId: String(obj.exportedBranchId || camp.branchId),
      exportedSessionId: String(obj.exportedSessionId || camp.sessionId),
      exportedIntegrity: (obj.exportedIntegrity as string | null | undefined) ?? camp.integrity ?? null,
      scopeNotice: String(obj.scopeNotice || BACKUP_SCOPE_NOTICE_ZH),
      contentChecksum: String(obj.contentChecksum || ''),
      campaign: camp,
      transcriptManifest: Array.isArray(obj.transcriptManifest)
        ? (obj.transcriptManifest as TranscriptManifestItem[])
        : camp.manifest,
    };
    return {
      ok: true,
      kind: 'canon-engine-backup',
      canImportAsFullCampaign: true,
      canImportAsRescue: false,
      canExtractEmergencyText: false,
      loadedPack: packVal.loaded,
      fullBackup: normalizedFull,
    };
  }

  return {
    ok: false,
    kind: 'unknown_format',
    canImportAsFullCampaign: false,
    canImportAsRescue: false,
    canExtractEmergencyText: false,
    errorZh: '这不是世界织机备份文件（缺少有效的 format 标识）。',
    errorEn: 'not a 世界织机 backup file',
  };
}

export function validateBackupForReimport(serializedJson: string): {
  valid: boolean;
  format: CanonFileFormatKind;
  checksum: string;
  reason?: string;
} {
  const rec = recognizeCanonFile(serializedJson);
  const checksum = sha256(serializedJson).slice(0, 16);
  if (rec.ok && (rec.kind === 'canon-engine-backup' || rec.kind === 'canon-engine-rescue-backup' || rec.kind === 'canon-engine-unsaved-emergency')) {
    return { valid: true, format: rec.kind, checksum };
  }
  return {
    valid: false,
    format: rec.kind,
    checksum,
    reason: rec.errorZh || rec.errorEn || 're-import dry-run failed',
  };
}

export interface BuildExportBackupOutcome {
  format: 'canon-engine-backup' | 'canon-engine-rescue-backup';
  downgradedToRescue: boolean;
  rescueReason?: string;
  scopeNotice: string;
  checksum: string;
  suggestedFilename: string;
  json: string;
}

export function buildExportBackupBundle(input: {
  campaign: CampaignData;
  chatId: string | null;
  integrity: string | null;
  now: number;
  entries: readonly SourceEntry[];
  loadedPack: LoadedPack | null;
  packOutcome?: PackLoadOutcome | null;
  forceRescue?: boolean;
  lang?: 'zh' | 'en';
}): BuildExportBackupOutcome {
  const { campaign: c, chatId, integrity, now, entries, loadedPack, packOutcome, forceRescue } = input;
  const scopeNotice = input.lang === 'en' ? BACKUP_SCOPE_NOTICE_EN : BACKUP_SCOPE_NOTICE_ZH;
  // Never trust ephemeral peek IDs in exported transcript manifests — mark missing IDs transparently as '' so re-import never fakes ID parity.
  const transcriptManifest: TranscriptManifestItem[] = entries.map((e) => ({
    messageId: e.ephemeralId ? '' : e.messageId,
    variantId: e.ephemeralId ? '' : e.variantId,
    contentHash: e.contentHash,
    role: e.role,
  }));
  const contentChecksum = backupChecksum(c);
  const safeSlug = String(chatId || c.sessionId || 'chat').replace(/[^\w.-]+/g, '_').slice(0, 60);

  let candidatePack: CanonPack | null = null;
  let rescueStatus: PackLoadStatus = packOutcome?.status && packOutcome.status !== 'ok' ? packOutcome.status : 'file_not_found';
  let rescueReason = packOutcome?.detail || '';

  if (!forceRescue) {
    if (loadedPack && loadedPack.hash === c.packHash) {
      candidatePack = loadedPack.pack;
    } else if (c.packSnapshot) {
      const check = validatePack(c.packSnapshot);
      if (check.ok && check.loaded && check.loaded.hash === c.packHash) {
        candidatePack = check.loaded.pack;
      } else if (!check.ok) {
        rescueStatus = 'schema_outdated';
        rescueReason = check.errors.slice(0, 3).map((e) => `${e.path} ${e.message}`).join('; ');
      } else {
        rescueStatus = 'hash_mismatch';
        rescueReason = 'embedded packSnapshot hash mismatch';
      }
    }
  }

  if (candidatePack && !forceRescue) {
    const fullPayload: CanonFullBackupPayload = {
      format: 'canon-engine-backup',
      version: STORAGE_VERSION,
      engineVersion: ENGINE_RELEASE,
      exportedAt: now,
      exportedChatId: chatId,
      exportedBranchId: c.branchId,
      exportedSessionId: c.sessionId,
      exportedIntegrity: integrity,
      scopeNotice,
      contentChecksum,
      campaign: { ...c, packSnapshot: candidatePack },
      transcriptManifest,
    };
    const json = JSON.stringify(fullPayload, null, 1);
    const dryRun = validateBackupForReimport(json);
    if (dryRun.valid && dryRun.format === 'canon-engine-backup') {
      return {
        format: 'canon-engine-backup',
        downgradedToRescue: false,
        scopeNotice,
        checksum: dryRun.checksum,
        suggestedFilename: `canon-backup-${safeSlug}.json`,
        json,
      };
    }
    rescueStatus = 'schema_outdated';
    rescueReason = dryRun.reason || 'full backup dry-run failed';
  }

  const cleanCamp: CampaignData = { ...c };
  delete cleanCamp.packSnapshot;
  const reasonText = rescueReason || (forceRescue ? 'explicit rescue backup export' : 'bound history pack unavailable or unreadable');
  const rescuePayload: CanonRescueBackupPayload = {
    format: 'canon-engine-rescue-backup',
    version: STORAGE_VERSION,
    engineVersion: ENGINE_RELEASE,
    exportedAt: now,
    exportedChatId: chatId,
    exportedBranchId: c.branchId,
    exportedSessionId: c.sessionId,
    exportedIntegrity: integrity,
    scopeNotice,
    rescueReason: reasonText,
    missingPackMeta: {
      packId: c.packRef?.packId || String((c.packSnapshot as { pack_id?: unknown } | undefined)?.pack_id || 'unknown'),
      title: c.packRef?.title || String((c.packSnapshot as { title?: unknown } | undefined)?.title || '?'),
      version: c.packVersion,
      packHash: c.packHash,
      file: c.packRef?.file,
      failureStatus: rescueStatus,
      failureReason: reasonText,
    },
    ...(c.packSnapshot ? { rawLegacyPackSnapshot: c.packSnapshot } : {}),
    contentChecksum,
    campaign: cleanCamp,
    transcriptManifest,
  };
  const json = JSON.stringify(rescuePayload, null, 1);
  const dryRun = validateBackupForReimport(json);
  if (!dryRun.valid) {
    throw new EngineError('invalid_pack', `Rescue backup dry-run verification failed: ${dryRun.reason || 'corrupted state'}`);
  }
  return {
    format: 'canon-engine-rescue-backup',
    downgradedToRescue: !forceRescue,
    rescueReason: reasonText,
    scopeNotice,
    checksum: dryRun.checksum,
    suggestedFilename: `canon-rescue-backup-${safeSlug}.json`,
    json,
  };
}

// ---------------------------------------------------------------------------------------------
// 3. Content-Fingerprint-Bound Unsaved Emergency Copy (Local-First, Privacy Minimal Default)

export interface RawChatFloorForEmergency {
  floorIndex: number;
  messageId: string | null;
  variantId: string | null;
  role: 'user' | 'gm' | 'system';
  name: string;
  text: string;
  reasoning?: string;
  otherSwipes?: string[];
}

export function computeUnsavedContentFingerprint(input: {
  chatId: string | null;
  sessionId: string | null;
  branchId: string | null;
  isWriter: boolean;
  recoveryStatus: string;
  unsavedDraftInput?: string;
  unsavedEditDraft?: string;
  unsavedFloors: readonly Pick<RawChatFloorForEmergency, 'floorIndex' | 'messageId' | 'variantId' | 'role' | 'text'>[];
}): string {
  // Full SHA-256 over exact string contents — an equal-length middle-character edit MUST produce a different fingerprint!
  return sha256(JSON.stringify({
    chatId: input.chatId || '',
    sessionId: input.sessionId || '',
    branchId: input.branchId || '',
    isWriter: Boolean(input.isWriter),
    recoveryStatus: input.recoveryStatus || 'ok',
    draft: String(input.unsavedDraftInput ?? ''),
    edit: String(input.unsavedEditDraft ?? ''),
    floors: input.unsavedFloors.map((f) => [
      f.floorIndex,
      f.messageId || '',
      f.variantId || '',
      f.role,
      f.text,
    ]),
  }));
}

export function buildUnsavedEmergencyCopy(input: {
  chatId: string | null;
  integrity: string | null;
  campaign: CampaignData | null;
  isWriter: boolean;
  now: number;
  reason: string;
  allFloors: readonly RawChatFloorForEmergency[];
  unsavedFloorIndices: readonly number[];
  unsavedDraftInput?: string;
  unsavedEditDraft?: string;
  /** Strictly defaults every privacy extra to FALSE when omitted! */
  privacy?: EmergencyPrivacyOptions;
}): {
  payload: CanonUnsavedEmergencyPayload;
  json: string;
  checksum: string;
  unsavedFingerprint: string;
  suggestedFilename: string;
} {
  const includeReasoning = input.privacy?.includeReasoning === true;
  const includeOtherSwipes = input.privacy?.includeOtherSwipes === true;
  const includeNeighborContext = input.privacy?.includeNeighborContext === true;

  const targetSet = new Set<number>(input.unsavedFloorIndices);
  if (targetSet.size === 0 && input.allFloors.length > 0) {
    targetSet.add(input.allFloors[input.allFloors.length - 1].floorIndex);
  }

  const includedIndices = new Set<number>(targetSet);
  if (includeNeighborContext) {
    for (const idx of targetSet) {
      for (let d = -3; d <= 3; d++) {
        const k = idx + d;
        if (k >= 0 && k < input.allFloors.length) includedIndices.add(k);
      }
    }
  }

  const targetFloors = input.allFloors.filter((f) => targetSet.has(f.floorIndex));
  const unsavedFingerprint = computeUnsavedContentFingerprint({
    chatId: input.chatId,
    sessionId: input.campaign?.sessionId ?? null,
    branchId: input.campaign?.branchId ?? null,
    isWriter: input.isWriter,
    recoveryStatus: input.campaign?.recoveryState.status ?? 'unbound',
    unsavedDraftInput: input.unsavedDraftInput,
    unsavedEditDraft: input.unsavedEditDraft,
    unsavedFloors: targetFloors,
  });

  const messages: EmergencySavedMessage[] = input.allFloors
    .filter((f) => includedIndices.has(f.floorIndex))
    .map((f) => {
      const isTarget = targetSet.has(f.floorIndex);
      const item: EmergencySavedMessage = {
        floorIndex: f.floorIndex,
        messageId: f.messageId,
        variantId: f.variantId,
        role: f.role,
        name: f.name,
        text: f.text,
        isUnsavedTarget: isTarget,
      };
      if (includeReasoning && f.reasoning) item.reasoning = f.reasoning;
      if (includeOtherSwipes && f.otherSwipes?.length) item.otherSwipes = [...f.otherSwipes];
      return item;
    });

  const primaryParts: string[] = [];
  for (const f of targetFloors) {
    if (f.text.trim()) primaryParts.push(f.text);
  }
  if (input.unsavedEditDraft?.trim()) primaryParts.push(input.unsavedEditDraft);
  if (input.unsavedDraftInput?.trim()) primaryParts.push(input.unsavedDraftInput);
  const primaryTextToRescue = primaryParts.join('\n\n');

  const anchor = {
    chatId: input.chatId,
    sessionId: input.campaign?.sessionId ?? null,
    branchId: input.campaign?.branchId ?? null,
    integrity: input.integrity,
    revision: input.campaign?.revision ?? null,
    recoveryStatus: input.campaign?.recoveryState.status ?? 'unbound',
    reason: input.reason,
  };
  const contentChecksum = sha256(JSON.stringify({
    anchor,
    unsavedDraftInput: String(input.unsavedDraftInput ?? ''),
    unsavedEditDraft: String(input.unsavedEditDraft ?? ''),
    primaryTextToRescue,
    messages,
  }));

  const payload: CanonUnsavedEmergencyPayload = {
    format: 'canon-engine-unsaved-emergency',
    version: 1,
    engineVersion: ENGINE_RELEASE,
    exportedAt: input.now,
    scopeNotice: '未保存内容应急副本（默认仅保存在本机，仅包含待抢救正文与定位锚点，不可作为完整存档覆盖导入）。',
    localOnlyDefault: true,
    anchor,
    privacyIncluded: {
      includeReasoning,
      includeOtherSwipes,
      includeNeighborContext,
    },
    unsavedDraftInput: String(input.unsavedDraftInput ?? ''),
    unsavedEditDraft: String(input.unsavedEditDraft ?? ''),
    primaryTextToRescue,
    messages,
    unsavedFingerprint,
    contentChecksum,
  };
  const json = JSON.stringify(payload, null, 1);
  const dry = validateBackupForReimport(json);
  if (!dry.valid) {
    throw new EngineError('persistence_failure', `Emergency copy verification failed: ${dry.reason || 'invalid JSON'}`);
  }
  const safeSlug = String(input.chatId || input.campaign?.sessionId || 'chat').replace(/[^\w.-]+/g, '_').slice(0, 48);
  return {
    payload,
    json,
    checksum: dry.checksum,
    unsavedFingerprint,
    suggestedFilename: `canon-unsaved-emergency-${safeSlug}-${input.now}.json`,
  };
}

// ---------------------------------------------------------------------------------------------
// 4. 6-Item Read-Only Import Preview & Pause-Resume Diff Preview

export type FloorDivergenceKind =
  | 'identical'
  | 'only_added'
  | 'variant_swiped'
  | 'edited'
  | 'deleted'
  | 'reordered'
  | 'id_changed'
  | 'unrelated_chat';

export type ImportModeChoice = 'restore_original' | 'fork_independent' | 'migrate_settings_only';

export interface ImportBackupPreview {
  ok: boolean;
  fileKind: CanonFileFormatKind;
  errorZh?: string;
  errorEn?: string;
  previewFingerprint: string;
  /** Item 1: Pack status */
  packCheck: {
    consistent: boolean;
    packId: string;
    title: string;
    version: string;
    packHash: string;
    matchesActiveCampaignPack: boolean;
  };
  /** Item 2: Chat & branch identity */
  identityCheck: {
    backupChatId: string | null;
    currentChatId: string | null;
    backupSessionId: string;
    currentSessionId: string | null;
    backupBranchId: string;
    currentBranchId: string | null;
    sameOriginalChatAndBranch: boolean;
    currentChatHasOtherCampaign: boolean;
    identityUncertain: boolean;
    explanationZh: string;
  };
  /** Item 3: Floor-by-floor messageId + variantId + contentHash + order check */
  floorCheck: {
    backupFloorCount: number;
    currentFloorCount: number;
    exactPrefixCount: number;
    scatteredHashMatches: number;
    hasEphemeralOrMissingIds: boolean;
    hasSameTextDifferentVariant: boolean;
    allIdentical: boolean;
  };
  /** Item 4: True contiguous reusable story progress from readOnly replay */
  reusableProgress: {
    reusableStoryFloors: number;
    backupInterpretedFloors: number;
    currentStoryFloors: number;
    backupClockTick: number;
    reusableClockTick: number;
    backupClockLabel: string;
    reusableClockLabel: string;
    clockWouldRegress: boolean;
  };
  /** Item 5: First divergence position & kind */
  firstDivergence: {
    index: number | null;
    floorNumber: number | null;
    kind: FloorDivergenceKind;
    summaryZh: string;
  };
  /** Item 6: Recompute scope & honest cost notice */
  recomputeScope: {
    pendingStoryFloors: number;
    autoModelCallsOnImport: 0;
    estimatedManualCalls: { min: number; typical: number };
    costTier: 'green' | 'yellow';
    summaryZh: string;
  };
  allowedModes: ImportModeChoice[];
  recommendedMode: ImportModeChoice;
  currentSaveHasUnsavedRisk: boolean;
}

function estimateCallsForFloors(floors: number): { min: number; typical: number } {
  if (floors <= 0) return { min: 0, typical: 0 };
  return {
    min: Math.max(1, Math.round(floors * 1.5)),
    typical: Math.max(2, Math.round(floors * 1.8) + 2),
  };
}

function computeBackupOriginalClock(pack: LoadedPack, camp: CampaignData): number {
  let maxTick = camp.binding?.startTick ?? 0;
  for (const r of camp.ledgerRecords || []) {
    if (typeof r.storyTime?.lo === 'number' && Number.isFinite(r.storyTime.lo) && r.storyTime.lo > maxTick) {
      maxTick = r.storyTime.lo;
    }
  }
  if ((camp.ledgerRecords?.length ?? 0) === 0 && camp.manifest.length > 0) {
    const fakeEntries: SourceEntry[] = camp.manifest.map((m, index) => ({
      index,
      messageId: m.messageId,
      variantId: m.variantId,
      contentHash: m.contentHash,
      role: (m.role === 'user' || m.role === 'gm' || m.role === 'system' ? m.role : 'gm'),
      name: '',
      text: '',
    }));
    const rep = replay({
      pack,
      branchId: camp.branchId,
      bootstrap: camp.bootstrapRecords,
      entries: fakeEntries,
      store: camp.interpretations,
      manual: camp.manualRecords,
      skipMessageIds: camp.binding?.takeoverBaselineIds,
      readOnly: true,
    });
    return rep.state.clock.lo;
  }
  return maxTick;
}

export function classifyTranscriptDivergence(
  oldManifest: readonly TranscriptManifestItem[],
  currentEntries: readonly SourceEntry[],
): {
  exactPrefixCount: number;
  scatteredHashMatches: number;
  hasEphemeralOrMissingIds: boolean;
  hasSameTextDifferentVariant: boolean;
  firstIndex: number | null;
  kind: FloorDivergenceKind;
  summaryZh: string;
} {
  const hasEphemeralOrMissingIds = currentEntries.some((e) => Boolean(e.ephemeralId) || !e.messageId);
  const minLen = Math.min(oldManifest.length, currentEntries.length);
  let exactPrefixCount = 0;
  for (let i = 0; i < minLen; i++) {
    const a = oldManifest[i];
    const b = currentEntries[i];
    if (!b.ephemeralId && a.messageId && a.messageId === b.messageId && a.variantId === b.variantId && a.contentHash === b.contentHash) {
      exactPrefixCount++;
    } else {
      break;
    }
  }

  const oldHashes = new Set(oldManifest.map((m) => m.contentHash).filter(Boolean));
  const scatteredHashMatches = currentEntries.filter((e) => oldHashes.has(e.contentHash)).length;

  let hasSameTextDifferentVariant = false;
  for (let i = 0; i < minLen; i++) {
    const a = oldManifest[i];
    const b = currentEntries[i];
    if (!b.ephemeralId && a.messageId === b.messageId && a.contentHash === b.contentHash && a.variantId !== b.variantId) {
      hasSameTextDifferentVariant = true;
    }
  }

  if (exactPrefixCount === oldManifest.length && exactPrefixCount === currentEntries.length) {
    return {
      exactPrefixCount,
      scatteredHashMatches,
      hasEphemeralOrMissingIds,
      hasSameTextDifferentVariant,
      firstIndex: null,
      kind: 'identical',
      summaryZh: '全部楼层的消息编号、候选回复、正文指纹与顺序完全一致。',
    };
  }

  if (exactPrefixCount === oldManifest.length && currentEntries.length > oldManifest.length) {
    const added = currentEntries.length - oldManifest.length;
    return {
      exactPrefixCount,
      scatteredHashMatches,
      hasEphemeralOrMissingIds,
      hasSameTextDifferentVariant,
      firstIndex: oldManifest.length,
      kind: 'only_added',
      summaryZh: `前 ${exactPrefixCount} 楼完全一致，末尾新增了 ${added} 楼尚未解析的消息。`,
    };
  }

  const idx = exactPrefixCount;
  if (idx >= currentEntries.length && currentEntries.length < oldManifest.length) {
    const delCount = oldManifest.length - currentEntries.length;
    return {
      exactPrefixCount,
      scatteredHashMatches,
      hasEphemeralOrMissingIds,
      hasSameTextDifferentVariant,
      firstIndex: idx,
      kind: 'deleted',
      summaryZh: `从第 #${idx + 1} 楼起，当前聊天比备份少了 ${delCount} 楼消息。`,
    };
  }

  const oldAt = oldManifest[idx];
  const curAt = currentEntries[idx];
  if (oldAt && curAt) {
    if (!curAt.ephemeralId && oldAt.messageId === curAt.messageId) {
      if (oldAt.variantId !== curAt.variantId) {
        const sameText = oldAt.contentHash === curAt.contentHash;
        return {
          exactPrefixCount,
          scatteredHashMatches,
          hasEphemeralOrMissingIds,
          hasSameTextDifferentVariant: hasSameTextDifferentVariant || sameText,
          firstIndex: idx,
          kind: 'variant_swiped',
          summaryZh: sameText
            ? `第 #${idx + 1} 楼切换过候选回复（即使正文文字相同，候选编号 ${oldAt.variantId} → ${curAt.variantId} 已变化，该楼起无法直接沿用旧缓存）。`
            : `第 #${idx + 1} 楼切换了不同候选回复（${oldAt.variantId} → ${curAt.variantId}），该楼及后续楼层需重新核对。`,
        };
      }
      return {
        exactPrefixCount,
        scatteredHashMatches,
        hasEphemeralOrMissingIds,
        hasSameTextDifferentVariant,
        firstIndex: idx,
        kind: 'edited',
        summaryZh: `第 #${idx + 1} 楼消息正文已被修改，该楼及依赖它的后续进度需重新核对。`,
      };
    }

    // Check reordering vs deletion vs ID change vs completely unrelated chat
    const curIds = new Set(currentEntries.filter((e) => !e.ephemeralId && e.messageId).map((e) => e.messageId));
    const oldIds = new Set(oldManifest.map((m) => m.messageId).filter(Boolean));
    const laterInCur = currentEntries.slice(idx + 1).some((e) => !e.ephemeralId && e.messageId === oldAt.messageId);
    const laterInOld = !curAt.ephemeralId && oldManifest.slice(idx + 1).some((m) => m.messageId === curAt.messageId);
    if (laterInCur && laterInOld) {
      return {
        exactPrefixCount,
        scatteredHashMatches,
        hasEphemeralOrMissingIds,
        hasSameTextDifferentVariant,
        firstIndex: idx,
        kind: 'reordered',
        summaryZh: `第 #${idx + 1} 楼起消息顺序发生变化（楼层重排），自该位置起需重新核对。`,
      };
    }
    if (!curIds.has(oldAt.messageId) && laterInOld) {
      return {
        exactPrefixCount,
        scatteredHashMatches,
        hasEphemeralOrMissingIds,
        hasSameTextDifferentVariant,
        firstIndex: idx,
        kind: 'deleted',
        summaryZh: `第 #${idx + 1} 楼原消息已被删除，自该位置起后续楼层需重新核对。`,
      };
    }
    if (oldAt.contentHash === curAt.contentHash) {
      return {
        exactPrefixCount,
        scatteredHashMatches,
        hasEphemeralOrMissingIds,
        hasSameTextDifferentVariant,
        firstIndex: idx,
        kind: 'id_changed',
        summaryZh: curAt.ephemeralId
          ? `第 #${idx + 1} 楼缺少或存在重复的消息标识（即使正文相同，也不能虚报完全匹配）。`
          : `第 #${idx + 1} 楼正文相同但消息编号已变（${oldAt.messageId} → ${curAt.messageId}），无法直接复用原缓存。`,
      };
    }
    const anySharedId = [...oldIds].some((id) => curIds.has(id));
    if (exactPrefixCount === 0 && !anySharedId && scatteredHashMatches === 0) {
      return {
        exactPrefixCount,
        scatteredHashMatches,
        hasEphemeralOrMissingIds,
        hasSameTextDifferentVariant,
        firstIndex: 0,
        kind: 'unrelated_chat',
        summaryZh: '当前打开的聊天与这份备份没有任何共同楼层或消息记录，属于完全不同的聊天。',
      };
    }
  }

  return {
    exactPrefixCount,
    scatteredHashMatches,
    hasEphemeralOrMissingIds,
    hasSameTextDifferentVariant,
    firstIndex: idx,
    kind: exactPrefixCount === 0 ? 'unrelated_chat' : 'edited',
    summaryZh: `从第 #${idx + 1} 楼起当前聊天与备份记录不一致。`,
  };
}

export function computeImportPreviewFingerprint(input: {
  rawBackupHash: string;
  currentChatId: string | null;
  currentIntegrity: string | null;
  currentCampaign: CampaignData | null;
  entries: readonly SourceEntry[];
}): string {
  return sha256(JSON.stringify({
    backup: input.rawBackupHash,
    chatId: input.currentChatId || '',
    integrity: input.currentIntegrity || '',
    curSession: input.currentCampaign?.sessionId || '',
    curBranch: input.currentCampaign?.branchId || '',
    curRev: input.currentCampaign?.revision ?? -1,
    curToken: input.currentCampaign?.saveToken || '',
    entries: input.entries.map((e) => [e.index, e.ephemeralId ? '' : e.messageId, e.ephemeralId ? '' : e.variantId, e.contentHash, e.role]),
  }));
}

export function buildImportBackupPreview(input: {
  rawText: string;
  currentChatId: string | null;
  currentIntegrity: string | null;
  currentCampaign: CampaignData | null;
  entries: readonly SourceEntry[];
}): ImportBackupPreview {
  const rawBackupHash = sha256(String(input.rawText ?? ''));
  const previewFingerprint = computeImportPreviewFingerprint({
    rawBackupHash,
    currentChatId: input.currentChatId,
    currentIntegrity: input.currentIntegrity,
    currentCampaign: input.currentCampaign,
    entries: input.entries,
  });
  const rec = recognizeCanonFile(input.rawText);
  const emptyFail = (errorZh: string, errorEn: string): ImportBackupPreview => ({
    ok: false,
    fileKind: rec.kind,
    errorZh,
    errorEn,
    previewFingerprint,
    packCheck: { consistent: false, packId: '', title: '', version: '', packHash: '', matchesActiveCampaignPack: false },
    identityCheck: {
      backupChatId: null,
      currentChatId: input.currentChatId,
      backupSessionId: '',
      currentSessionId: input.currentCampaign?.sessionId ?? null,
      backupBranchId: '',
      currentBranchId: input.currentCampaign?.branchId ?? null,
      sameOriginalChatAndBranch: false,
      currentChatHasOtherCampaign: false,
      identityUncertain: true,
      explanationZh: errorZh,
    },
    floorCheck: {
      backupFloorCount: 0,
      currentFloorCount: input.entries.length,
      exactPrefixCount: 0,
      scatteredHashMatches: 0,
      hasEphemeralOrMissingIds: false,
      hasSameTextDifferentVariant: false,
      allIdentical: false,
    },
    reusableProgress: {
      reusableStoryFloors: 0,
      backupInterpretedFloors: 0,
      currentStoryFloors: 0,
      backupClockTick: 0,
      reusableClockTick: 0,
      backupClockLabel: '—',
      reusableClockLabel: '—',
      clockWouldRegress: false,
    },
    firstDivergence: { index: null, floorNumber: null, kind: 'unrelated_chat', summaryZh: errorZh },
    recomputeScope: {
      pendingStoryFloors: 0,
      autoModelCallsOnImport: 0,
      estimatedManualCalls: { min: 0, typical: 0 },
      costTier: 'green',
      summaryZh: errorZh,
    },
    allowedModes: [],
    recommendedMode: 'fork_independent',
    currentSaveHasUnsavedRisk: input.currentCampaign?.recoveryState.status === 'unsaved',
  });

  if (!rec.ok || rec.kind !== 'canon-engine-backup' || !rec.fullBackup || !rec.loadedPack) {
    return emptyFail(
      rec.errorZh || '该文件不能作为完整备份导入。',
      rec.errorEn || 'File cannot be imported as a full backup.',
    );
  }

  const fb = rec.fullBackup;
  const camp = fb.campaign;
  const pack = rec.loadedPack;
  const curCamp = input.currentCampaign;
  const backupChatId = fb.exportedChatId || camp.chatId || null;
  const curChatId = input.currentChatId;

  // Strict identity proof: ONLY allow `restore_original` when original chat AND branch identity are positively confirmed!
  // Never guess rename from same title, same integrity alone across a different chatId, or a missing file!
  const sameChatFile = Boolean(backupChatId && curChatId && backupChatId === curChatId);
  const sameActiveBranch = Boolean(
    curCamp
    && curCamp.sessionId === camp.sessionId
    && curCamp.branchId === camp.branchId,
  );
  const unboundSameIntegrity = Boolean(
    !curCamp
    && sameChatFile
    && (!camp.integrity || !input.currentIntegrity || camp.integrity === input.currentIntegrity),
  );
  const sameOriginalChatAndBranch = sameChatFile && (sameActiveBranch || unboundSameIntegrity);
  const currentChatHasOtherCampaign = Boolean(
    curCamp && (curCamp.sessionId !== camp.sessionId || curCamp.branchId !== camp.branchId),
  );
  const identityUncertain = !sameOriginalChatAndBranch && Boolean(
    sameChatFile && !curCamp && camp.integrity && input.currentIntegrity && camp.integrity !== input.currentIntegrity,
  );

  const oldManifest: TranscriptManifestItem[] = fb.transcriptManifest?.length
    ? fb.transcriptManifest
    : camp.manifest;
  const div = classifyTranscriptDivergence(oldManifest, input.entries);

  // Run true readOnly replay on non-ephemeral entries (entries with ephemeralId get non-matching IDs so replay stops honestly at them!)
  const replayEntries: SourceEntry[] = input.entries.map((e) =>
    e.ephemeralId
      ? { ...e, messageId: `__unmatched_ephemeral_${e.index}`, variantId: `__unmatched_var_${e.index}` }
      : e,
  );
  const rep = replay({
    pack,
    branchId: camp.branchId,
    bootstrap: camp.bootstrapRecords,
    entries: replayEntries,
    store: camp.interpretations,
    manual: camp.manualRecords,
    skipMessageIds: camp.binding?.takeoverBaselineIds,
    readOnly: true,
  });

  const skipSet = new Set(camp.binding?.takeoverBaselineIds || []);
  const currentStoryFloors = input.entries.filter((e) => e.role !== 'system' && !skipSet.has(e.messageId)).length;
  const backupInterpretedFloors = camp.manifest.filter((m) => m.role !== 'system' && !skipSet.has(m.messageId)).length;
  const reusableStoryFloors = rep.applied.length;
  const origin = camp.binding?.originDate || null;
  const backupClockTick = computeBackupOriginalClock(pack, camp);
  const reusableClockTick = rep.state.clock.lo;
  const clockWouldRegress = reusableClockTick < backupClockTick;

  let pendingStoryFloors = 0;
  if (rep.issue) {
    for (let i = rep.issue.index; i < input.entries.length; i++) {
      const e = input.entries[i];
      if (e.role !== 'system' && !(skipSet.has(e.messageId) && !e.ephemeralId)) pendingStoryFloors++;
    }
  }
  const est = estimateCallsForFloors(pendingStoryFloors);

  const allowedModes: ImportModeChoice[] = [];
  if (sameOriginalChatAndBranch && div.kind !== 'unrelated_chat') {
    allowedModes.push('restore_original');
  }
  allowedModes.push('fork_independent', 'migrate_settings_only');
  const recommendedMode: ImportModeChoice = allowedModes.includes('restore_original')
    ? 'restore_original'
    : 'fork_independent';

  let identityExplanationZh: string;
  if (sameOriginalChatAndBranch) {
    identityExplanationZh = '已确认与原聊天及原剧情分支一致，可安全恢复原存档身份。';
  } else if (currentChatHasOtherCampaign) {
    identityExplanationZh = '当前聊天已绑定另一份独立存档，严禁沿用备份原身份覆盖；可创建互不串写的独立副本、仅迁移可用设定或取消。';
  } else if (!sameChatFile) {
    identityExplanationZh = `当前聊天（${curChatId || '未命名'}）与备份来源聊天（${backupChatId || '未知'}）不同，跨聊禁止沿用原身份，默认创建独立副本以防串写历史与缓存。`;
  } else {
    identityExplanationZh = '当前聊天的分支标识与备份不一致，建议创建独立副本隔离后续记录，避免跨分支串改。';
  }

  return {
    ok: true,
    fileKind: 'canon-engine-backup',
    previewFingerprint,
    packCheck: {
      consistent: true,
      packId: pack.pack.pack_id,
      title: pack.pack.title,
      version: pack.pack.pack_version,
      packHash: pack.hash,
      matchesActiveCampaignPack: curCamp ? curCamp.packHash === pack.hash : true,
    },
    identityCheck: {
      backupChatId,
      currentChatId: curChatId,
      backupSessionId: camp.sessionId,
      currentSessionId: curCamp?.sessionId ?? null,
      backupBranchId: camp.branchId,
      currentBranchId: curCamp?.branchId ?? null,
      sameOriginalChatAndBranch,
      currentChatHasOtherCampaign,
      identityUncertain,
      explanationZh: identityExplanationZh,
    },
    floorCheck: {
      backupFloorCount: oldManifest.length,
      currentFloorCount: input.entries.length,
      exactPrefixCount: div.exactPrefixCount,
      scatteredHashMatches: div.scatteredHashMatches,
      hasEphemeralOrMissingIds: div.hasEphemeralOrMissingIds,
      hasSameTextDifferentVariant: div.hasSameTextDifferentVariant,
      allIdentical: div.kind === 'identical' && !rep.issue,
    },
    reusableProgress: {
      reusableStoryFloors,
      backupInterpretedFloors,
      currentStoryFloors,
      backupClockTick,
      reusableClockTick,
      backupClockLabel: formatTick(backupClockTick, origin),
      reusableClockLabel: formatTick(reusableClockTick, origin),
      clockWouldRegress,
    },
    firstDivergence: {
      index: div.firstIndex,
      floorNumber: div.firstIndex !== null ? div.firstIndex + 1 : null,
      kind: div.kind,
      summaryZh: div.summaryZh,
    },
    recomputeScope: {
      pendingStoryFloors,
      autoModelCallsOnImport: 0,
      estimatedManualCalls: est,
      costTier: pendingStoryFloors === 0 ? 'green' : 'yellow',
      summaryZh: pendingStoryFloors === 0
        ? '本次导入及自动校验全程 0 模型调用，可直接恢复到备份进度。'
        : `本次导入本身 0 模型调用（不会静默扣费）；导入后有 ${pendingStoryFloors} 楼差异消息处于待处理状态（若后续由你主动选择重读，预计约 ${est.min}–${est.typical} 次模型调用）。`,
    },
    allowedModes,
    recommendedMode,
    currentSaveHasUnsavedRisk: curCamp?.recoveryState.status === 'unsaved',
  };
}

/** Mint an isolated, reopenable independent copy of `source` at the import boundary so it never shares `(sessionId, branchId)` or private pointers with the source save. */
export function mintIndependentForkCampaign(
  source: CampaignData,
  targetChatId: string,
  targetIntegrity: string | null,
  matchedEntries: readonly SourceEntry[],
  now: number,
): CampaignData {
  const fork = deepClone(source);
  const prevSession = fork.sessionId;
  const prevBranch = fork.branchId;
  fork.sessionId = newId('ses');
  fork.branchId = newId('br');
  fork.parentBranch = null;
  fork.chatId = targetChatId;
  fork.integrity = targetIntegrity;
  fork.pendingTransaction = null;
  delete fork.checkpointRoot;
  delete fork.saveToken;
  delete fork.alignmentMarks;
  delete fork.alignmentVersion;
  delete fork.alignmentReview;
  delete fork.upgradeRollback;
  delete fork.integrationCache;
  delete fork.livingWorldCache;

  const validIds = new Set(
    matchedEntries
      .filter((e) => !e.ephemeralId && Boolean(e.messageId))
      .map((e) => e.messageId),
  );
  if (fork.livingWorld) {
    fork.livingWorld = pruneLivingWorldForBranch(fork.livingWorld, validIds);
  }
  delete fork.livingWorldCache;
  delete fork.integrationCache;
  if (fork.assetJournal) {
    fork.assetJournal = fork.assetJournal.filter((b) => validIds.has(b.anchor.messageId));
  }
  if (fork.manualRecords) {
    fork.manualRecords = fork.manualRecords.filter((m) => !m.afterMessageId || validIds.has(m.afterMessageId));
  }
  if (fork.playerProfiles) {
    fork.playerProfiles = fork.playerProfiles.filter((p) => !p.afterMessageId || validIds.has(p.afterMessageId));
  }
  fork.planRevisions = (fork.planRevisions || []).map((p) => ({ ...p, status: 'stale' as const }));
  fork.configRevisions = [
    ...(fork.configRevisions || []),
    { at: now, summary: `forked independent copy from ${prevSession.slice(0, 10)}/${prevBranch.slice(0, 10)}` },
  ];
  return fork;
}

/** Extract only portable per-world settings from a backup without copying private story history, ledger, or identity. */
export function applyPortableSettingsFromBackup(target: CampaignData, donor: CampaignData, now: number): CampaignData {
  const next = deepClone(target);
  // Settings-only import never transfers a campaign's world identity, private notes or plot.
  for (const [key,value] of [['narrativePacing',donor.pacing], ['livingWorldMode',donor.livingWorldMode],
    ['hardAnchorPolicy',donor.hardAnchorPolicy]] as const) {
    if (value !== undefined && validGameplayValue(key,value)) writeGameplayValue(next,key,value);
  }
  const sameWorld=(target.worldProfileId || 'default')===(donor.worldProfileId || 'default') && target.packHash===donor.packHash;
  if (sameWorld && donor.worldSettings?.overrides?.length) {
    const mutes = donor.worldSettings.overrides.filter(o=>o.kind==='lore' && o.action==='disable');
    if(mutes.length) {
      next.worldSettings ??= {basis:'',at:now,changes:[],overrides:[],additions:[],
        checked:{lore:0,entities:0,events:0,generic:[]}};
      const seen=new Set(next.worldSettings.overrides.map(o=>JSON.stringify(o)));
      next.worldSettings.overrides.push(...deepClone(mutes.filter(o=>!seen.has(JSON.stringify(o)))));
      next.worldSettings.at=now;
    }
  }
  next.configRevisions = [
    ...(next.configRevisions || []),
    { at: now, summary: 'migrated portable world settings from backup (0 story overwrite)' },
  ];
  return next;
}

// ---------------------------------------------------------------------------------------------
// 5. Pause-Resume Read-Only Check (Addendum Section 2 Row 1)

export interface PauseResumePreview {
  isPaused: boolean;
  previewFingerprint: string;
  packStatus: PackLoadStatus;
  packReady: boolean;
  packMessageZh?: string;
  hasDifferences: boolean;
  divergenceKind: FloorDivergenceKind;
  firstDivergenceFloor: number | null;
  summaryZh: string;
  counts: {
    beforePauseFloors: number;
    currentFloors: number;
    reusableStoryFloors: number;
    addedFloors: number;
    editedOrSwipedFloors: number;
    deletedFloors: number;
    pendingStoryFloors: number;
  };
  storyClockBeforeTick: number;
  storyClockReusableTick: number;
  autoModelCallsOnResume: 0;
  estimatedManualCalls: { min: number; typical: number };
}

export function buildPauseResumePreview(input: {
  campaign: CampaignData;
  currentChatId: string | null;
  currentIntegrity: string | null;
  entries: readonly SourceEntry[];
  loadedPack: LoadedPack | null;
  packOutcome: PackLoadOutcome;
}): PauseResumePreview {
  const { campaign: c, entries, loadedPack, packOutcome } = input;
  const previewFingerprint = computeImportPreviewFingerprint({
    rawBackupHash: `resume:${c.sessionId}:${c.branchId}:${c.revision}:${c.saveToken || ''}:${packOutcome.status}:${loadedPack?.hash ?? '-'}`,
    currentChatId: input.currentChatId,
    currentIntegrity: input.currentIntegrity,
    currentCampaign: c,
    entries,
  });

  const div = classifyTranscriptDivergence(c.manifest, entries);
  const oldById = new Map(c.manifest.map((m) => [m.messageId, m]));
  const curIds = new Set(entries.filter((e) => !e.ephemeralId).map((e) => e.messageId));
  let addedFloors = 0;
  let editedOrSwipedFloors = 0;
  for (const e of entries) {
    if (e.ephemeralId || !oldById.has(e.messageId)) {
      addedFloors++;
    } else {
      const m = oldById.get(e.messageId)!;
      if (m.variantId !== e.variantId || m.contentHash !== e.contentHash) editedOrSwipedFloors++;
    }
  }
  let deletedFloors = 0;
  for (const m of c.manifest) {
    if (m.messageId && !curIds.has(m.messageId)) deletedFloors++;
  }

  let reusableStoryFloors = 0;
  let pendingStoryFloors = 0;
  let storyClockBeforeTick = c.binding?.startTick ?? 0;
  let storyClockReusableTick = storyClockBeforeTick;
  for (const r of c.ledgerRecords || []) {
    if (typeof r.storyTime?.lo === 'number' && r.storyTime.lo > storyClockBeforeTick) {
      storyClockBeforeTick = r.storyTime.lo;
    }
  }

  if (loadedPack) {
    const replayEntries: SourceEntry[] = entries.map((e) =>
      e.ephemeralId
        ? { ...e, messageId: `__unmatched_ephemeral_${e.index}`, variantId: `__unmatched_var_${e.index}` }
        : e,
    );
    const rep = replay({
      pack: loadedPack,
      branchId: c.branchId,
      bootstrap: c.bootstrapRecords,
      entries: replayEntries,
      store: c.interpretations,
      manual: c.manualRecords,
      skipMessageIds: c.binding?.takeoverBaselineIds,
      readOnly: true,
    });
    reusableStoryFloors = rep.applied.length;
    storyClockReusableTick = rep.state.clock.lo;
    const skipSet = new Set(c.binding?.takeoverBaselineIds || []);
    if (rep.issue) {
      for (let i = rep.issue.index; i < entries.length; i++) {
        const e = entries[i];
        if (e.role !== 'system' && !(skipSet.has(e.messageId) && !e.ephemeralId)) pendingStoryFloors++;
      }
    }
  }

  const hasDifferences = div.kind !== 'identical' || pendingStoryFloors > 0;
  const packPresentation = packOutcome.status !== 'ok' ? describePackLoadOutcome(packOutcome, c) : undefined;
  const est = estimateCallsForFloors(pendingStoryFloors);

  return {
    isPaused: !c.enabled,
    previewFingerprint,
    packStatus: packOutcome.status,
    packReady: Boolean(loadedPack) && packOutcome.status === 'ok',
    packMessageZh: packPresentation?.messageZh,
    hasDifferences,
    divergenceKind: div.kind,
    firstDivergenceFloor: div.firstIndex !== null ? div.firstIndex + 1 : null,
    summaryZh: !hasDifferences
      ? '暂停期间聊天记录无任何变化，恢复后可直接继续游玩（0 模型调用）。'
      : `${div.summaryZh} 确认恢复将保存启用状态（0 自动付费调用），差异楼层将保留为待处理范围由你决定如何接管。`,
    counts: {
      beforePauseFloors: c.manifest.length,
      currentFloors: entries.length,
      reusableStoryFloors,
      addedFloors,
      editedOrSwipedFloors,
      deletedFloors,
      pendingStoryFloors,
    },
    storyClockBeforeTick,
    storyClockReusableTick,
    autoModelCallsOnResume: 0,
    estimatedManualCalls: est,
  };
}

// ---------------------------------------------------------------------------------------------
// 6. Cross-Pack Rescue Collision Detection, Mapping & Chat-Only World Conversion

export interface RescueIdCollisionItem {
  kind: 'entity' | 'event';
  oldId: Id;
  oldName: string;
  oldEntityKind?: string;
  newId: Id;
  newName: string;
  newEntityKind?: string;
  samePackId: boolean;
  reasonZh: string;
}

export interface RescuePackMappingPreview {
  mode: 'same_pack' | 'replacement_pack' | 'chat_only';
  samePackHash: boolean;
  samePackId: boolean;
  oldPackId: string;
  newPackId: string;
  safeAutoMappedEntities: Id[];
  nameSuggestedEntityPairs: { oldId: Id; oldName: string; newId: Id; newName: string; kind: string }[];
  ambiguousCollisions: RescueIdCollisionItem[];
  unmappedEntityIds: Id[];
  unmappedEventIds: Id[];
  requiresPlayerConfirmation: boolean;
}

function collectReferencedCampaignSymbols(c: CampaignData, legacyPack?: CanonPack | null) {
  const entityMeta = new Map<Id, { name?: string; kind?: string }>();
  const eventMeta = new Map<Id, { title?: string; disposition?: string }>();

  if (legacyPack && Array.isArray(legacyPack.entities)) {
    for (const e of legacyPack.entities) {
      if (e?.id) entityMeta.set(e.id, { name: e.name, kind: e.kind });
    }
  }
  if (legacyPack && Array.isArray(legacyPack.events)) {
    for (const ev of legacyPack.events) {
      if (ev?.id) eventMeta.set(ev.id, { title: ev.title });
    }
  }

  const touchEntity = (id: Id | undefined | null, nameHint?: string, kindHint?: string) => {
    if (!id || id.startsWith('rt_') || id.startsWith('player_')) return;
    const prev = entityMeta.get(id) || {};
    entityMeta.set(id, { name: prev.name || nameHint, kind: prev.kind || kindHint });
  };
  const touchEvent = (id: Id | undefined | null, titleHint?: string, dispHint?: string) => {
    if (!id) return;
    const prev = eventMeta.get(id) || {};
    eventMeta.set(id, { title: prev.title || titleHint, disposition: prev.disposition || dispHint });
  };

  if (c.playerIdentity?.sourceId) touchEntity(c.playerIdentity.sourceId, undefined, 'person');
  for (const r of c.ledgerRecords || []) {
    if (r.packEventId) touchEvent(r.packEventId, r.summary, r.disposition);
    for (const f of r.factsSetOrUnset || []) touchEntity(f.entity_id);
    for (const rel of r.relations || []) for (const p of rel.people || []) touchEntity(p, undefined, 'person');
    for (const occ of r.occurrences || []) {
      if (occ.packEventId) touchEvent(occ.packEventId, occ.title);
      for (const a of occ.actors || []) touchEntity(a);
      for (const a of occ.affected || []) touchEntity(a);
      for (const loc of occ.locations || []) touchEntity(loc, undefined, 'place');
    }
  }
  for (const m of c.manualRecords || []) {
    if (m.record.packEventId) touchEvent(m.record.packEventId, m.record.summary, m.record.disposition);
    for (const f of m.record.factsSetOrUnset || []) touchEntity(f.entity_id);
  }
  for (const batch of c.assetJournal || []) {
    for (const op of batch.ops || []) {
      const holder = (op as { holder?: string; from?: string; to?: string });
      touchEntity(holder.holder);
      touchEntity(holder.from);
      touchEntity(holder.to);
    }
  }
  return { entityMeta, eventMeta };
}

export function previewRescuePackMapping(input: {
  campaign: CampaignData;
  missingPackMeta?: MissingPackMeta;
  legacyPack?: CanonPack | null;
  targetPack: LoadedPack | null;
  mode: 'same_pack' | 'replacement_pack' | 'chat_only';
}): RescuePackMappingPreview {
  const { campaign: c, missingPackMeta, legacyPack, targetPack, mode } = input;
  const oldPackId = missingPackMeta?.packId || c.packRef?.packId || legacyPack?.pack_id || 'unknown';
  const oldHash = missingPackMeta?.packHash || c.packHash;

  if (mode === 'chat_only' || !targetPack) {
    const { entityMeta, eventMeta } = collectReferencedCampaignSymbols(c, legacyPack);
    return {
      mode: 'chat_only',
      samePackHash: false,
      samePackId: false,
      oldPackId,
      newPackId: 'chat-only-world',
      safeAutoMappedEntities: [],
      nameSuggestedEntityPairs: [],
      ambiguousCollisions: [],
      unmappedEntityIds: [...entityMeta.keys()],
      unmappedEventIds: [...eventMeta.keys()],
      requiresPlayerConfirmation: eventMeta.size > 0 || entityMeta.size > 0,
    };
  }

  const samePackHash = targetPack.hash === oldHash;
  const newPackId = targetPack.pack.pack_id;
  const samePackId = Boolean(oldPackId && oldPackId !== 'unknown' && oldPackId === newPackId);

  if (samePackHash) {
    return {
      mode: 'same_pack',
      samePackHash: true,
      samePackId: true,
      oldPackId,
      newPackId,
      safeAutoMappedEntities: [...targetPack.entities.keys()],
      nameSuggestedEntityPairs: [],
      ambiguousCollisions: [],
      unmappedEntityIds: [],
      unmappedEventIds: [],
      requiresPlayerConfirmation: false,
    };
  }

  const { entityMeta, eventMeta } = collectReferencedCampaignSymbols(c, legacyPack);
  const safeAutoMappedEntities: Id[] = [];
  const ambiguousCollisions: RescueIdCollisionItem[] = [];
  const unmappedEntityIds: Id[] = [];
  const nameSuggestedEntityPairs: { oldId: Id; oldName: string; newId: Id; newName: string; kind: string }[] = [];

  for (const [id, oldInfo] of entityMeta) {
    const inNew = targetPack.entities.get(id);
    if (inNew) {
      const sameKind = !oldInfo.kind || oldInfo.kind === inNew.kind;
      const sameName = !oldInfo.name || oldInfo.name === inNew.name || (inNew.aliases || []).includes(oldInfo.name);
      if (samePackId && sameKind && sameName) {
        safeAutoMappedEntities.push(id);
      } else {
        ambiguousCollisions.push({
          kind: 'entity',
          oldId: id,
          oldName: oldInfo.name || id,
          oldEntityKind: oldInfo.kind,
          newId: inNew.id,
          newName: inNew.name,
          newEntityKind: inNew.kind,
          samePackId,
          reasonZh: !samePackId
            ? `跨作品/不同 pack_id（${oldPackId} → ${newPackId}）出现相同内部编号 ${id}（新包中为「${inNew.name}」/${inNew.kind}），严禁静默套用。`
            : `相同编号 ${id} 在新包中的名称或类型已变（旧：${oldInfo.name || id}/${oldInfo.kind || '?'} → 新：${inNew.name}/${inNew.kind}），需玩家确认或只读归档。`,
        });
      }
    } else {
      unmappedEntityIds.push(id);
      if (oldInfo.name) {
        const byName = [...targetPack.entities.values()].find(
          (e) => e.name === oldInfo.name && (!oldInfo.kind || e.kind === oldInfo.kind),
        );
        if (byName) {
          nameSuggestedEntityPairs.push({
            oldId: id,
            oldName: oldInfo.name,
            newId: byName.id,
            newName: byName.name,
            kind: byName.kind,
          });
        }
      }
    }
  }

  const unmappedEventIds: Id[] = [];
  for (const [evId, oldEv] of eventMeta) {
    const inNew = targetPack.events.get(evId);
    if (inNew) {
      const sameTitle = !oldEv.title || oldEv.title === inNew.title;
      if (!samePackId || !sameTitle) {
        ambiguousCollisions.push({
          kind: 'event',
          oldId: evId,
          oldName: oldEv.title || evId,
          newId: inNew.id,
          newName: inNew.title,
          samePackId,
          reasonZh: !samePackId
            ? `不同资料包（${oldPackId} → ${newPackId}）含相同事件编号 ${evId}（新包：「${inNew.title}」），需确认或只读归档。`
            : `事件编号 ${evId} 在新包中标题不同，需确认是否同一事件。`,
        });
      }
    } else {
      unmappedEventIds.push(evId);
    }
  }

  return {
    mode: 'replacement_pack',
    samePackHash: false,
    samePackId,
    oldPackId,
    newPackId,
    safeAutoMappedEntities,
    nameSuggestedEntityPairs,
    ambiguousCollisions,
    unmappedEntityIds,
    unmappedEventIds,
    requiresPlayerConfirmation: ambiguousCollisions.length > 0,
  };
}

export function buildChatOnlyWorldPack(originLabel?: string | null, titleHint?: string): { text: string; loaded: LoadedPack } {
  const start = { day: -36500, minute: 0 };
  const end = { day: 36500, minute: 1439 };
  const raw: CanonPack = {
    schema_version: '2.0.0',
    pack_id: 'ce_chat_only_v1',
    pack_version: '1.0.0',
    title: titleHint ? `${titleHint}（纯聊天自由探索）` : '本局自由探索',
    language: 'zh',
    description: '只记录本局实际经历，保留既有手记、关系与资产流水。',
    calendar: {
      system: 'relative_day',
      origin_label: originLabel && originLabel.trim() ? originLabel.trim() : '故事起点',
      day_length_minutes: 1440,
      time_zone_label: '故事当地时间',
      notes: '第 0 天为基准日',
    },
    coverage: { start, end, notes: '' },
    sources: [{ id: 'author', title: '当前对话记录', locator: '本局对话', kind: 'editorial', notes: '' }],
    predicates: [
      { id: 'exists', description: '是否存在', value_type: 'boolean' },
      { id: 'status', description: '当前状态', value_type: 'string' },
      { id: 'location', description: '当前所在地点', value_type: 'entity_ref' },
      { id: 'alive', description: '是否存活', value_type: 'boolean' },
      { id: 'affiliation', description: '所属组织', value_type: 'entity_ref' },
    ],
    entities: [
      {
        id: 'world',
        kind: 'world',
        name: titleHint || '故事世界',
        aliases: [],
        static_description: '本故事的世界',
        source_refs: ['author'],
      } as PackEntity,
    ],
    initial_state: {
      at: start,
      facts: [{ fact: { entity_id: 'world', predicate: 'exists', value: true }, source_refs: ['author'], note: '' }],
    },
    arcs: [],
    events: [],
    edges: [],
    combat: { none: '此世界线只记录叙事事件，未设置专用对抗规则。' },
    sandbox: { hints: [] },
  };
  const text = JSON.stringify(raw, null, 2);
  const v = validatePackText(text);
  if (!v.ok || !v.loaded) {
    throw new EngineError('invalid_pack', `Failed to build chatOnlyWorld pack: ${v.errors.map((e) => e.message).join('; ')}`);
  }
  return { text, loaded: v.loaded };
}

/**
 * Apply rescue / replacement-pack transformation without silently mismatching colliding IDs or dropping player assets/relations/notes.
 * Ambiguous or unmapped pack references are archived into `archivedRescueRecords` while valid manual notes, relations, items, and flows stay intact.
 */
export function applyRescueCampaignTransform(input: {
  campaign: CampaignData;
  targetPack: LoadedPack;
  targetPackRef?: PackRef;
  mappingPreview: RescuePackMappingPreview;
  /** Explicit player-approved entity ID mappings (`oldId -> newId`); omitted collisions are archived read-only! */
  approvedEntityMappings?: Record<string, string>;
  /** Explicit player-approved event ID mappings (`oldId -> newId`); omitted collisions are archived read-only! */
  approvedEventMappings?: Record<string, string>;
  missingPackMeta?: MissingPackMeta;
  now: number;
}): CampaignData {
  const { campaign: src, targetPack, targetPackRef, mappingPreview, now } = input;
  const next = deepClone(src);
  if ('convergence' in next && mappingPreview.mode === 'chat_only') {
    delete next.convergence;
  } else if ('convergence' in next) {
    const cleanConv = sanitizeConvergenceConfig(next.convergence);
    if (cleanConv) next.convergence = cleanConv;
    else delete next.convergence;
  }

  if (mappingPreview.samePackHash) {
    next.packHash = targetPack.hash;
    next.packVersion = targetPack.pack.pack_version;
    if (targetPackRef) {
      next.packRef = targetPackRef;
      delete next.packSnapshot;
    } else {
      next.packSnapshot = deepClone(targetPack.pack);
      delete next.packRef;
    }
    next.pendingTransaction = null;
    next.configRevisions = [
      ...(next.configRevisions || []),
      { at: now, summary: `relinked identical pack ${targetPack.pack.pack_id}@${targetPack.pack.pack_version} (0 model calls)` },
    ];
    return next;
  }

  const approvedEnt = new Map<string, string>(Object.entries(input.approvedEntityMappings || {}));
  const approvedEv = new Map<string, string>(Object.entries(input.approvedEventMappings || {}));
  for (const id of mappingPreview.safeAutoMappedEntities) {
    if (!approvedEnt.has(id)) approvedEnt.set(id, id);
  }
  if (mappingPreview.samePackId) {
    const ambEv = new Set(mappingPreview.ambiguousCollisions.filter((c) => c.kind === 'event').map((c) => c.oldId));
    for (const id of targetPack.events.keys()) {
      if (!ambEv.has(id) && !approvedEv.has(id)) approvedEv.set(id, id);
    }
  }

  const mapEntId = (id: Id): Id => {
    if (id.startsWith('rt_') || id.startsWith('player_')) return id;
    const mapped = approvedEnt.get(id);
    if (mapped && targetPack.entities.has(mapped)) return mapped;
    // Preserve unmapped or colliding entity references under an isolated runtime reference ID so assets/relations NEVER collide with a different entity sharing `id` in the new pack!
    return `rt_legacy_${mappingPreview.oldPackId.replace(/[^\w-]+/g, '_')}_${id}`;
  };

  const mapEventId = (evId: Id | undefined): Id | undefined => {
    if (!evId) return undefined;
    const mapped = approvedEv.get(evId);
    if (mapped && targetPack.events.has(mapped)) return mapped;
    return undefined;
  };

  const archivedSummary: string[] = [];
  let archivedRecordsCount = 0;
  let archivedInterpretationsCount = 0;

  // Remap manualRecords: keep pure player/story manual records (relations, scene_frame, org_growth, notes); archive unmapped pack-event forces
  const keptManual: ManualRecord[] = [];
  for (const m of next.manualRecords || []) {
    const r = m.record;
    if (r.packEventId) {
      const mappedEv = mapEventId(r.packEventId);
      if (!mappedEv) {
        archivedRecordsCount++;
        archivedSummary.push(`[手动事件记录归档] ${r.packEventId}: ${r.summary}`);
        continue;
      }
      r.packEventId = mappedEv;
    }
    r.factsSetOrUnset = (r.factsSetOrUnset || []).map((f) => ({ ...f, entity_id: mapEntId(f.entity_id) }));
    if (r.relations) {
      r.relations = r.relations.map((rel) => ({
        ...rel,
        people: rel.people.map(mapEntId) as [Id, Id],
      }));
    }
    keptManual.push(m);
  }
  next.manualRecords = keptManual;

  // Remap assetJournal holders/counterparties so NO coins, items, or cash flows are lost or mis-assigned to a colliding ID in the new pack!
  if (next.assetJournal?.length) {
    for (const batch of next.assetJournal) {
      for (const op of batch.ops || []) {
        const rec = op as { holder?: string; from?: string; to?: string };
        if (rec.holder) rec.holder = mapEntId(rec.holder);
        if (rec.from) rec.from = mapEntId(rec.from);
        if (rec.to) rec.to = mapEntId(rec.to);
      }
    }
  }

  // Remap stored interpretations so non-pack story occurrences, clocks, inner voices, and relations remain replayable while unmapped packEvent dispositions/offscreenBasis are cleanly archived
  const nextInterps: Record<string, Interpretation[]> = {};
  for (const k of Object.keys(next.interpretations || {})) {
    const list = interpretationsFor(next.interpretations, k);
    const transformed: Interpretation[] = list.map((interp) => {
      const cp = deepClone(interp);
      delete cp.basisStateHash;
      delete cp.basisScope;
      cp.sceneEntities = uniq((cp.sceneEntities || []).map(mapEntId));
      if (cp.present) cp.present = uniq(cp.present.map(mapEntId));
      if (cp.places) cp.places = uniq(cp.places.map(mapEntId));
      if (cp.named) cp.named = uniq(cp.named.map(mapEntId));
      cp.stateClaims = (cp.stateClaims || []).filter((sc) => {
        const mapped = mapEntId(sc.entity_id);
        if (!targetPack.entities.has(mapped)) return false;
        sc.entity_id = mapped;
        return targetPack.predicates.has(sc.predicate);
      });
      cp.offscreenBasis = (cp.offscreenBasis || []).filter((b) => {
        const mappedEv = mapEventId(b.eventId);
        if (!mappedEv) return false;
        b.eventId = mappedEv;
        return true;
      });
      const keptRecs = [];
      for (const r of cp.records || []) {
        if (r.packEventId) {
          const mappedEv = mapEventId(r.packEventId);
          if (!mappedEv) {
            archivedInterpretationsCount++;
            archivedSummary.push(`[旧包事件判定归档] ${r.packEventId} (${r.disposition || 'recorded'}): ${r.summary}`);
            if (!r.occurrences?.length && !r.relations?.length && !r.factsSetOrUnset?.length) {
              continue;
            }
            delete r.packEventId;
            delete r.disposition;
          } else {
            r.packEventId = mappedEv;
          }
        }
        r.factsSetOrUnset = (r.factsSetOrUnset || [])
          .filter((f) => targetPack.predicates.has(f.predicate))
          .map((f) => ({ ...f, entity_id: mapEntId(f.entity_id) }));
        if (r.occurrences) {
          r.occurrences = r.occurrences.map((o) => {
            const mappedEv = mapEventId(o.packEventId);
            const nextOcc = {
              ...o,
              actors: (o.actors || []).map(mapEntId),
              affected: (o.affected || []).map(mapEntId),
              locations: (o.locations || []).map(mapEntId),
            };
            if (mappedEv) nextOcc.packEventId = mappedEv;
            else delete nextOcc.packEventId;
            return nextOcc;
          });
        }
        if (r.relations) {
          r.relations = r.relations.map((rel) => ({
            ...rel,
            people: rel.people.map(mapEntId) as [Id, Id],
          }));
        }
        keptRecs.push(r);
      }
      cp.records = keptRecs;
      return cp;
    });
    nextInterps[k] = transformed;
  }
  next.interpretations = nextInterps;

  if (next.playerIdentity) {
    const mappedSource = approvedEnt.get(next.playerIdentity.sourceId);
    if (mappedSource && targetPack.entities.has(mappedSource)) {
      next.playerIdentity = {
        ...next.playerIdentity,
        sourceId: mappedSource,
        packHash: targetPack.hash,
      };
    } else {
      archivedSummary.push(`[玩家同名绑定归档] 旧包人物 ${next.playerIdentity.sourceId} 未在新包确认匹配，已解除自动绑定。`);
      delete next.playerIdentity;
    }
  }

  const clampedStart = Math.max(
    targetPack.coverage.start,
    Math.min(targetPack.coverage.end, next.binding.startTick),
  );
  next.binding = {
    ...next.binding,
    startTick: clampedStart,
  };
  // A same-work repair can restore the timetable, but cannot turn imported
  // reference material into lived history. IDs do not transfer across works.
  if (mappingPreview.oldPackId !== targetPack.pack.pack_id) delete next.referenceOnlyEventIds;
  next.bootstrapRecords = buildBootstrap(withReferenceOnly(targetPack,next.referenceOnlyEventIds), clampedStart).records;
  next.packHash = targetPack.hash;
  next.packVersion = targetPack.pack.pack_version;
  if (targetPackRef) {
    next.packRef = targetPackRef;
    delete next.packSnapshot;
  } else {
    next.packSnapshot = deepClone(targetPack.pack);
    delete next.packRef;
  }
  next.pendingTransaction = null;
  next.planRevisions = (next.planRevisions || []).map((p) => ({ ...p, status: 'stale' as const }));

  if (
    mappingPreview.ambiguousCollisions.length > 0
    || mappingPreview.unmappedEntityIds.length > 0
    || mappingPreview.unmappedEventIds.length > 0
    || archivedSummary.length > 0
  ) {
    const bundle: ArchivedRescueBundle = {
      archivedAt: now,
      fromPackId: mappingPreview.oldPackId,
      fromPackTitle: input.missingPackMeta?.title || src.packRef?.title || '?',
      fromPackVersion: input.missingPackMeta?.version || src.packVersion,
      fromPackHash: input.missingPackMeta?.packHash || src.packHash,
      reason: mappingPreview.mode === 'chat_only'
        ? 'chat_only_conversion'
        : mappingPreview.ambiguousCollisions.length > 0
          ? 'replacement_pack_collision'
          : 'replacement_pack_unmapped',
      unmappedEntities: [
        ...mappingPreview.ambiguousCollisions
          .filter((c) => c.kind === 'entity' && !approvedEnt.has(c.oldId))
          .map((c) => ({ id: c.oldId, name: c.oldName, kind: c.oldEntityKind, note: c.reasonZh })),
        ...mappingPreview.unmappedEntityIds
          .filter((id) => !approvedEnt.has(id))
          .map((id) => ({ id, note: '新资料包无此实体，已转为隔离运行时实体保留关联关系与资产' })),
      ],
      unmappedEvents: [
        ...mappingPreview.ambiguousCollisions
          .filter((c) => c.kind === 'event' && !approvedEv.has(c.oldId))
          .map((c) => ({ id: c.oldId, title: c.oldName, note: c.reasonZh })),
        ...mappingPreview.unmappedEventIds
          .filter((id) => !approvedEv.has(id))
          .map((id) => ({ id, note: '新资料包无此事件，旧判定已只读归档' })),
      ],
      archivedRecordsCount,
      archivedInterpretationsCount,
      rawSummary: archivedSummary.slice(0, 120),
    };
    next.archivedRescueRecords = [...(next.archivedRescueRecords || []), bundle];
  }

  next.configRevisions = [
    ...(next.configRevisions || []),
    {
      at: now,
      summary: mappingPreview.mode === 'chat_only'
        ? 'converted rescue save to chat-only world (preserved manual records, relations & assets)'
        : `rescued save onto pack ${targetPack.pack.pack_id}@${targetPack.pack.pack_version}`,
    },
  ];
  return next;
}

// ---------------------------------------------------------------------------------------------
// 7. Verifiable Pre-Upgrade / Pre-Rescue Rollback Point & Progress Re-Check

export function captureCampaignRollbackPoint(
  c: CampaignData,
  entries: readonly SourceEntry[],
  reason: 'pack_update' | 'rescue_recovery',
  now: number,
): CampaignRollbackPoint {
  const cleanCopy = deepClone(c);
  // Avoid recursive nesting of old rollback snapshots inside the new rollback snapshot
  delete cleanCopy.upgradeRollback;
  const campaignJson = JSON.stringify(cleanCopy);
  const storyCount = entries.filter((e) => e.role !== 'system').length;
  return {
    id: newId('rb'),
    createdAt: now,
    reason,
    fromPackHash: c.packHash,
    fromPackVersion: c.packVersion,
    atRevision: c.revision,
    atAcceptedHead: c.acceptedHead,
    atTranscriptFingerprint: c.transcriptFingerprint,
    atStoryMessageCount: storyCount,
    snapshotChecksum: sha256(campaignJson),
    campaignJson,
  };
}

export interface RollbackCheckResult {
  available: boolean;
  checksumValid: boolean;
  hasNewStoryProgress: boolean;
  newFloorsDelta: number;
  revisionDelta: number;
  summaryZh: string;
  restoredCampaign?: CampaignData;
}

export function verifyCampaignRollbackPoint(
  current: CampaignData,
  currentEntries: readonly SourceEntry[],
): RollbackCheckResult {
  const rb = current.upgradeRollback;
  if (!rb) {
    return {
      available: false,
      checksumValid: false,
      hasNewStoryProgress: false,
      newFloorsDelta: 0,
      revisionDelta: 0,
      summaryZh: '当前存档没有可回退的升级前/抢救前快照。',
    };
  }
  const actualSum = sha256(rb.campaignJson);
  if (actualSum !== rb.snapshotChecksum) {
    return {
      available: true,
      checksumValid: false,
      hasNewStoryProgress: false,
      newFloorsDelta: 0,
      revisionDelta: 0,
      summaryZh: '回退点校验码不匹配（快照已损坏），已阻止回退以保护当前存档。',
    };
  }
  let restoredCampaign: CampaignData;
  try {
    restoredCampaign = JSON.parse(rb.campaignJson) as CampaignData;
  } catch {
    return {
      available: true,
      checksumValid: false,
      hasNewStoryProgress: false,
      newFloorsDelta: 0,
      revisionDelta: 0,
      summaryZh: '回退点 JSON 解析失败，已阻止回退。',
    };
  }
  const curStoryCount = currentEntries.filter((e) => e.role !== 'system').length;
  const newFloorsDelta = Math.max(0, curStoryCount - rb.atStoryMessageCount);
  const headChanged = Boolean(current.acceptedHead && current.acceptedHead !== rb.atAcceptedHead);
  const manifestChanged = earliestChange(restoredCampaign.manifest, currentEntries.filter((e) => !e.ephemeralId)) !== -1;
  const revisionDelta = Math.max(0, current.revision - rb.atRevision);
  const hasNewStoryProgress = headChanged || newFloorsDelta > 0 || manifestChanged;

  return {
    available: true,
    checksumValid: true,
    hasNewStoryProgress,
    newFloorsDelta,
    revisionDelta,
    summaryZh: hasNewStoryProgress
      ? `检测到升级/抢救后已有新的聊天或剧情进度（新增约 ${newFloorsDelta} 楼，版本 +${revisionDelta}）。为防误丢新进度，需显式确认覆盖新进度后才允许回退。`
      : `回退点校验通过（原资料包 v${rb.fromPackVersion} · 存档版本 ${rb.atRevision}），其后无新增剧情，可安全回退。`,
    restoredCampaign,
  };
}
