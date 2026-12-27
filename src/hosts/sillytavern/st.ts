import {classifyFileList, type MoveKind} from './campaign-scope';
import { beginRequest, requestScopeId, requestSummary, type RequestScope } from './request-log';
import { observePrompt } from './prompt-samples';
import {decodePilot,pilotFailure,replyStop} from './task-pilot';
import {singlePreparation} from './request-once';
import {untilAbort} from './atlas-transport';
import { hasPromptEvidence } from './prompt-evidence';
// SillyTavern adapter (verified against ST 1.19.0 @ 06bde939, see COMPATIBILITY.md).
// - managed generation: native Generate is intercepted for bound chats and aborted; the engine
//   then generates a PRIVATE draft with Generate('quiet') (full native prompt assembly, never
//   streamed into the chat, no MESSAGE_RECEIVED/CHARACTER_MESSAGE_RENDERED) and publishes only accepted text
//   through ST's own saveReply.
// - isolation: internal structured tasks use generateRaw; prompt hooks of other extensions are
//   neutralized by restoring the exact task messages at CHAT_COMPLETION_PROMPT_READY.
import {
  TASK_TAG,
  canonicalCampaignSaveDigest,
  isTransient,
  newId,
  sha256,
  deepClone,
  EngineError,
  type ExpectedRawChatFloor,
  type HostPort,
  type Persona,
  type PublishRequest,
  type LoreEntry,
  type CampaignData,
  type Interpretation,
  type OpType,
  type SourceEntry,
  type ChatMsg,
  type DraftRequest,
  type ModelPort,
  type TaskName,
  type IndependentChatCopyRequest,
  type IndependentChatCopyResult,
  type PersistenceOutcomeKind,
  type PinnedSaveTarget,
  type SaveExpectation,
  type SaveVerifiedResult,
} from '../../core';
import { HoraeAdapter } from './horae';
import { acknowledgedIntegrity, chatWriteKey, chatWritePath } from './chat-write';
import { narrativeIdentity, storyForRetainedReview, storyForReview } from './story';
import { parseAffinity } from './affinity';
import {
  collectRawDraftVoiceCandidates,
  extractUsage,
  parseResponsePayload,
  sseToCompletion,
  stripInlineThinking,
  type ReplyCallReview,
  unpackDraftReply,
  unpackJsonTaskReply,
} from './protocol-unpack';
import { applyTaskPrePrompt, type TaskPrePromptSettings } from './task-preset';
import {
  applyTaskToolGuidance,
  buildTaskSubmitTool,
  buildTaskToolOverrides,
  extractProviderErrorMessage,
  isObjectObjectCorrupted,
  isToolParamUnsupportedError,
  isToolSubmitTask,
  isPilotTask,
  TOOL_SUBMIT_NAMES,
  PILOT_TASKS,
  type PilotTask,
  profileSupportsNativeTools,
  unpackTaskToolResponse,
} from './task-tool-channel';
import {
  EXT_LIVING_KEY,
  extractLatestTurnTexts,
  normalizeLivingMode,
  sampleLivingImpulse,
  type LivingMode,
} from './living-impulse';
export { sseToCompletion, toolCallReply } from './protocol-unpack';
export { EXT_LIVING_KEY } from './living-impulse';

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const SillyTavern: { getContext(): any };

export const NS = 'canonEngine';
const EXT_PROMPT_KEY = 'canon_engine_context';
const EXT_LENGTH_KEY = 'canon_engine_length';
// Sorts before EXT_LENGTH_KEY (ST orders injections by key), so the length note stays last at depth 0.
const EXT_INSTRUCTION_KEY = 'canon_engine_instruction';
// Unscanned depth-0 instruction for M28.13 story-mode hidden <ce_inner_voice> capture (always cleared in finally).
export const EXT_INNER_VOICE_KEY = 'canon_engine_inner_voice';
// The only Canon Engine injection that ST scans for World Info keys: a short list of this turn's relevant names.
const EXT_LORE_KEY = 'canon_engine_lore';

export interface StModule {
  saveChat: (o?: any) => Promise<void>;
  extension_prompt_types: { IN_PROMPT: number; IN_CHAT: number; BEFORE_PROMPT: number; NONE: number };
  extension_prompt_roles: { SYSTEM: number; USER: number; ASSISTANT: number };
  addOneMessage: (mes: any, opts?: any) => void;
  syncSwipeToMes?: (messageId?: number | null, swipeId?: number | null) => boolean;
  chat: any[];
}

let stModule: StModule | null = null;
export async function loadStModule(): Promise<StModule> {
  if (stModule) return stModule;
  // Same URL as ST's own module graph -> same module instance (versioned adapter dependency).
  const url = '/script.js';
  try {
    stModule = (await import(/* @vite-ignore */ url)) as StModule;
    return stModule;
  } catch (e) {
    const c = ctx();
    if (c?.extension_prompt_types && c?.extension_prompt_roles) return c as StModule;
    throw e;
  }
}

let reasoningModule: any = null;
/** ST's reasoning helpers (same module instance as ST's own). Optional: missing exports mean no reasoning. */
async function loadReasoningModule(): Promise<any> {
  if (reasoningModule) return reasoningModule;
  const url = '/scripts/reasoning.js';
  try { reasoningModule = await import(/* @vite-ignore */ url); } catch { reasoningModule = {}; }
  return reasoningModule;
}

/** Persona Library keeps a Persona as a core text plus toggleable Additional Sections and writes core + enabled
 *  sections ("[Title: content]") into the Persona description. The core, when this Persona has enabled sections and
 *  the description still starts with it (edited in ST's own panel since, or replaced by a variant: null). */
export function personaLibraryCore(entry: any, description: string): string | null {
  const core = typeof entry?.core === 'string' ? entry.core.trim() : '';
  const sections = Array.isArray(entry?.sections) ? entry.sections.filter((s: any) => s?.enabled && String(s.content ?? '').trim()) : [];
  if (!core || !sections.length) return null;
  return description.trim().startsWith(core) ? core : null;
}

/** The Persona as SillyTavern sends it: the names in for {{user}} and {{char}} (and the old <USER>, <BOT>). Only
 *  these: the other macros ({{random}}, {{time}}) would make the same Persona read as a changed one. A name not
 *  known leaves the macro as it is. */
export function withNames(text: string, user: string, char: string): string {
  return text.replace(/\{\{\s*user\s*\}\}|<USER>/gi, (m) => user || m).replace(/\{\{\s*char\s*\}\}|<BOT>/gi, (m) => char || m);
}

/** World Info's secondary-key logic (selective + selectiveLogic: 0 AND ANY, 1 NOT ALL, 2 NOT ANY, 3 AND ALL). */
export function stLogic(e: any): LoreEntry['secondaryLogic'] {
  if (!e?.selective) return null;
  return (['any', 'not_all', 'not_any', 'all'] as const)[Number(e.selectiveLogic) || 0] || 'any';
}

export function ctx(): any {
  return SillyTavern.getContext();
}

/** Write or clear the dedicated `EXT_LIVING_KEY` slot synchronously when ST prompt enums are available. */
export function writeLivingPromptSync(
  text: string,
  mod?: Pick<StModule, 'extension_prompt_types' | 'extension_prompt_roles'> | null,
): boolean {
  try {
    const c = ctx();
    if (typeof c?.setExtensionPrompt !== 'function') return false;
    const types = mod?.extension_prompt_types ?? stModule?.extension_prompt_types ?? c.extension_prompt_types;
    const roles = mod?.extension_prompt_roles ?? stModule?.extension_prompt_roles ?? c.extension_prompt_roles;
    if (!types || !roles) return false;
    c.setExtensionPrompt(EXT_LIVING_KEY, text, types.IN_CHAT, 1, false, roles.SYSTEM);
    return true;
  } catch {
    return false;
  }
}

/** Clear `EXT_LIVING_KEY` immediately (or after loading `/script.js` if prompt enums are not yet cached). */
export async function clearLivingPrompt(): Promise<void> {
  if (writeLivingPromptSync('')) return;
  try {
    const mod = await loadStModule();
    writeLivingPromptSync('', mod);
  } catch {
    /* ignore when ST host is not initialized */
  }
}

/** Operation-scoped flags read by the interceptor and the prompt hooks. */
export const gen = {
  requestScope: undefined as undefined | (() => RequestScope | undefined),
  observeRetry: undefined as undefined | ((task:string,backup:boolean,detail:string,kind?:'tool_fallback')=>void),
  observeCall: undefined as undefined | ((key:string,model?:string)=>((usage:import('./monitor-model').Usage)=>void)|undefined),
  checkRecall: undefined as undefined | ((messages: {content: unknown}[]) => void),
  draft: null as null | { scope?: RequestScope; signal?: AbortSignal; preview?: (messages:any[])=>void; token: string; excludeLastAssistant: boolean; captured: any[] | null; capturedHasCanon: boolean; before: Set<any> | null; beforeChatRef: any[] | null; injectedRemoved: number },
  raw: null as null | { task?: TaskName; scope?: RequestScope; token: string; messages: ChatMsg[]; signal?: AbortSignal; claimExtra?: () => void; backup?: boolean; pilot?:{task:PilotTask; available:boolean} },
  lastDraftPrompt: null as null | any[],
  /** Reasoning of the most recent private draft. ST's quiet generation drops it, so it is captured here
   * and attached when that draft is published (the accepted draft is always the latest one). */
  lastDraftReasoning: '',
  lastDraftInfo: null as null | import('../../core').DraftInfo,
  /** Read-only raw voice candidates collected from the latest draft response (visible content + tool arguments). */
  lastDraftVoiceCandidates: [] as string[],
};

function attachmentIdentity(m: any): string {
  // ST >= 1.19 stores attachments in extra.files; extra.file is a deprecated getter that logs a
  // console trace when read, so only read it when it is a plain (pre-1.19) data property.
  const legacy = m?.extra ? Object.getOwnPropertyDescriptor(m.extra, 'file') : undefined;
  const files = Array.isArray(m?.extra?.files) ? m.extra.files : legacy && 'value' in legacy && legacy.value ? [legacy.value] : [];
  const media = Array.isArray(m?.extra?.media) ? m.extra.media : [];
  return [...files.map((f: any) => f?.url || f?.name || ''), ...media.map((x: any) => x?.url || '')].join('|');
}

/** A real system message (help, comment, narrator /sys, tool calls), as opposed to a player or GM
 *  message the user hid. ST's hide (eye icon, /hide, extensions that hide summarized messages) only
 *  sets is_system on the message; hiding keeps it out of the prompt but does not erase it from the story. */
export function isGenuineSystem(m: any): boolean {
  if (!m?.is_system) return false;
  if (m.is_user) return false;
  const x = m.extra || {};
  if (x.type || x.tool_invocations || x.isSmallSys) return true;
  if (m.name === 'SillyTavern System') return true;
  // a message Canon Engine already registered or auto-hid as a story floor stays one when hidden
  if (x[NS]?.systemOrigin) return true;
  if (x[NS]?.mid || x[NS]?.autoHidden) return false;
  // Hidden greetings can lack both swipe metadata and a provider name.
  if (m.name && typeof SillyTavern !== 'undefined') {
    const c = ctx();
    if (m.name === c?.name2 || m.name === c?.characters?.[c?.characterId]?.name) return false;
  }
  return !x.api && !x.model && !Array.isArray(m.swipes);
}

export function greetingIndex(chat: any[]): number {
  const first = chat.findIndex(m => m && !isGenuineSystem(m));
  return first >= 0 && !chat[first].is_user ? first : -1;
}

export function storyMessages(c = ctx(), ignore = !!c.extensionSettings?.[NS]?.ignoreFirstMessage): any[] {
  const chat = c.chat || [];
  const greeting = ignore ? greetingIndex(chat) : -1;
  return chat.filter((m: any, i: number) => m && i !== greeting && !isGenuineSystem(m));
}

export function confirmGreetingChange(ignore: boolean): boolean {
  const c = ctx();
  const index = greetingIndex(c.chat || []);
  if (index === -1) return true;
  const before = storyMessages(c, !ignore).length;
  const after = storyMessages(c, ignore).length;
  return typeof globalThis.confirm === 'function' && globalThis.confirm(
    `第 ${index + 1} 楼的角色开场白将${ignore ? '不再参与' : '重新参与'}分析。有效剧情消息从 ${before} 条变为 ${after} 条。只在本地核对，不调用模型。已有进度可能需要重新确认。继续吗？`);
}

export function contentHashOf(role: string, name: string, text: string, attach: string): string {
  return sha256(`${role}\u0000${name}\u0000${text}\u0000${attach}`);
}

interface CachedMsgHash {
  role: string;
  name: string;
  text: string;
  attach: string;
  body: string;
  keyHash: string;
  rawHash?: string;
}

const msgHashMemo = new WeakMap<object, CachedMsgHash>();

// Old manifests were hashed with illustration text. Preserve their exact
// identity for the same swipe; only a byte-identical legacy record can seed it.
// When `opts.readOnly` is true (L1 preview / selectedReply), compute the exact same hash WITHOUT mutating `id.displayBase`.
export function transcriptHash(
  role: string,
  name: string,
  text: string,
  attach: string,
  id: any,
  expected?: string,
  opts?: { readOnly?: boolean; msgRef?: object },
) {
  const ref = opts?.msgRef;
  let cached = ref ? msgHashMemo.get(ref) : undefined;
  if (!cached || cached.role !== role || cached.name !== name || cached.text !== text || cached.attach !== attach) {
    const body = role === 'gm' ? narrativeIdentity(text) : text;
    const keyHash = contentHashOf(role, name, body, attach);
    cached = { role, name, text, attach, body, keyHash };
    if (ref) msgHashMemo.set(ref, cached);
  }
  if (role !== 'gm') return cached.keyHash;
  const { body, keyHash: key } = cached;
  if (expected && body !== text && expected !== key) {
    const rawHash = cached.rawHash ?? (cached.rawHash = contentHashOf(role, name, text, attach));
    if (expected === rawHash) {
      if (!opts?.readOnly && id && typeof id === 'object') {
        id.displayBase = { key, legacy: expected, vid: id.vid };
      }
      return expected;
    }
  }
  const old = id?.displayBase;
  return old?.key === key && old.vid === id?.vid && expected && old.legacy === expected ? old.legacy : key;
}

export class PersistenceVerificationError extends Error {
  readonly kind = 'persistence_failure' as const;
  readonly outcome: PersistenceOutcomeKind;
  readonly attempts: number;
  readonly targetChatId: string | null;
  readonly saveToken?: string;
  constructor(message: string, info: { outcome: PersistenceOutcomeKind; attempts: number; targetChatId: string | null; saveToken?: string }) {
    super(message);
    this.name = 'PersistenceVerificationError';
    this.outcome = info.outcome;
    this.attempts = info.attempts;
    this.targetChatId = info.targetChatId;
    this.saveToken = info.saveToken;
  }
}

// Immutable identity of the last loaded or positively verified server version.
// Never derive the expected version from the campaign we are about to write.
function chatVersion(c: CampaignData | null | undefined) {
  return c ? JSON.stringify([c.sessionId, c.branchId, c.saveToken, c.revision]) : null;
}

interface RecoveryCopyCheck {
  serverDigest: string;
  current: (beforeDispatch?: boolean) => boolean;
  onDispatch: (name: string) => void;
}

// randomUUID is not exposed on some mobile LAN origins. Never use a timestamp or Math.random for file identity.
function recoveryUuid(): string {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const b = globalThis.crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64;
  b[8] = (b[8] & 63) | 128;
  return Array.from(b, (v, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + v.toString(16).padStart(2, '0')).join('');
}

export class StHost implements HostPort {
  promptPolicy?: HostPort['promptPolicy'];
  cardBridge?: HostPort['cardBridge'];
  cardDate?: HostPort['cardDate'];
  nativeMvuState?: HostPort['nativeMvuState'];
  guardCardText?:(before:string,after:string)=>void;
  inheritPrompts?: HostPort['inheritPrompts'];
  recallForTurn?: HostPort['recallForTurn'];
  historyPlan?: HostPort['historyPlan'];
  monitor?: HostPort['monitor'];
  observeSave?: (attempt:number)=>ReturnType<import('../../core').MonitorSink['begin']>|undefined;
  verifyToken?: (character: string, file: string, token: string) => Promise<{ ok: boolean; detail: string } | undefined>;
  reviewText(text: string, mode?: 'draft' | 'retained'): string {
    const aliases = this.settings?.()?.affinityTags, policy = this.promptPolicy?.();
    return mode === 'retained' ? storyForRetainedReview(text, aliases, policy) : storyForReview(text, aliases, policy);
  }
  panelRelations(text:string, forRecord=false) {
    const settings=this.settings?.();
    return forRecord && settings?.recordPanelTies===false ? [] : parseAffinity(text,settings?.affinityTags);
  }
  originalHash(index:number,applied:Pick<SourceEntry,'messageId'|'variantId'|'contentHash'>){
    const m=ctx().chat?.[index];
    if(!m?.mes?.includes?.('<bbi_image')||m.is_user)return;
    const text=this.selectedReply(index,applied);
    if(text==null)return;
    const clean=narrativeIdentity(text);
    return clean===text?undefined:contentHashOf('gm',String(m.name||''),clean,attachmentIdentity(m));
  }
  selectedReply(index:number, applied:Pick<SourceEntry,'messageId'|'variantId'|'contentHash'>) {
    const m=ctx().chat?.[index], id=m?.extra?.[NS];
    if (!id || id.mid!==applied.messageId || (id.vid || 'v0')!==applied.variantId || m.is_user || isGenuineSystem(m)) return null;
    const text=String(m.mes ?? '');
    return transcriptHash('gm',String(m.name || ''),text,attachmentIdentity(m),id,applied.contentHash,{readOnly:true,msgRef:m})===applied.contentHash ? text : null;
  }
  sceneTracker: HoraeAdapter | null;
  /** Set when SillyTavern hands its World Info scan to extensions (本局设定 then rewrites the scan itself). */
  loreAppliesOverrides = false;
  lore: NonNullable<HostPort['lore']>;
  /** Reads the host's own settings (Persona Library sections). */
  settings: () => { ignorePersonaSections?: boolean; affinityTags?: string; recordPanelTies?: boolean } = () => ({});
  packStore?: HostPort['packStore'];
  memo?: HostPort['memo'];
  model: ModelPort;
  private saving: Promise<void> = Promise.resolve();
  private readonly pendingSaves = new Set<{ target: PinnedSaveTarget; campaign: CampaignData | null }>();
  pendingStamp: null | { messageId: string; variantId: string; commitId: string; current: () => boolean } = null;
  writerCheck: (() => boolean) | null = null;

  private writeScope?: { key: string | null; version: string | null; conflict?: string };

  writerKey() {
    return this.isGroup() ? null : chatWriteKey(this.captureTarget());
  }

  async classifyCampaignMove(from:string,to:string):Promise<MoveKind> {
    const pin=this.captureTarget(), scope=this.writeScope;
    if (!pin.avatar || !scope || pin.chatId!==to) return 'unknown';
    let kind: MoveKind='unknown';
    try {
      const res=await fetch('/api/characters/chats',{
        method:'POST',headers:{...ctx().getRequestHeaders(),'Content-Type':'application/json'},
        body:JSON.stringify({avatar_url:pin.avatar,simple:true}),signal:AbortSignal.timeout(8000),
      });
      if(res.ok)kind=classifyFileList(await res.json(),from,to);
    } catch { /* A failed listing is not evidence of a rename. */ }
    if (scope!==this.writeScope || !this.matchesTarget(pin)) return 'unknown';
    if (kind==='unknown') scope.conflict='不能确认原聊天是否还在。本页暂时只读，请恢复连接后重新打开该存档。';
    return kind;
  }

  trackChatVersion(key: string | null): void {
    this.writeScope = { key, version: chatVersion(this.getCampaign()) };
  }

  requestScope(history: boolean): RequestScope | undefined {
    const c = this.getCampaign(), file = this.writerKey(), scope = this.writeScope;
    if (!file || !c || !scope) return;
    const id = requestScopeId(file, c.sessionId, c.branchId);
    return { id, history, current: () => this.writeScope === scope && this.getCampaign() === c &&
      this.writerKey() === file && requestScopeId(file, c.sessionId, c.branchId) === id && this.isWriter() };
  }

  async recentRequests() {
    const scope = this.requestScope(false);
    return scope ? requestSummary(scope.id) : '当前聊天尚未绑定';
  }

  writeConflict(): string | undefined { return this.writeScope?.conflict; }

  isWriter(): boolean {
    return !this.writeConflict() && (!this.writerCheck || this.writerCheck());
  }

  async readServerHead(target: PinnedSaveTarget, forRecovery = false) {
    const file = target.fileName?.replace(/\.jsonl$/i, '');
    if (!file || !target.avatar || !this.matchesTarget(target)) throw Error('聊天已切换，不能核对旧存档。');
    const response = await fetch('/api/chats/get', {
      method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(15000),
      headers: ctx().getRequestHeaders?.() || { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ch_name: target.chName, avatar_url: target.avatar, file_name: file }),
    });
    if (!response.ok) throw Error('读取存档失败 HTTP ' + response.status);
    const data = await response.json();
    const header = Array.isArray(data) ? data[0] : null;
    const md = header?.chat_metadata;
    if (!md || typeof md !== 'object' || Array.isArray(md) || !this.matchesTarget(target))
      throw Error('无法确认服务器存档或当前聊天已变化。');
    const saved = md[NS];
    if (saved != null && (typeof saved !== 'object' || Array.isArray(saved) || !saved.sessionId))
      throw Error('服务器存档标识不完整。');
    if (forRecovery && (data.length < 2 || data.slice(1).some((m: any) => typeof m?.mes !== 'string') ||
        (saved && (typeof saved.sessionId !== 'string' || !saved.branchId || !Number.isSafeInteger(saved.revision)))))
      throw Error('无法核实服务器消息，已停止恢复。');
    return { integrity: md.integrity || null, version: chatVersion(saved), revision: saved?.revision, messages: data.length - 1,
      ...(forRecovery ? { digest: sha256(JSON.stringify(data)) } : {}) };

  }

  constructor(model: ModelPort) {
    this.model = model;
    this.sceneTracker = HoraeAdapter.detect();
    const self = this;
    this.lore = { entries: () => this.loreEntries(), get appliesOverrides() { return self.loreAppliesOverrides; } };
  }

  chatId(): string | null {
    try { return ctx().getCurrentChatId?.() || null; } catch { return null; }
  }
  isGroup(): boolean { return !!ctx().groupId; }
  integrity(): string | null { return ctx().chatMetadata?.integrity || null; }

  /** Pure read-only transcript snapshot (M30.1a L1): NEVER creates or mutates `m.extra`, `m.swipe_info`, or `id.displayBase`. */
  peekTranscript(): SourceEntry[] {
    const c = ctx();
    const chat: any[] = c?.chat || [];
    const out: SourceEntry[] = [];
    const saved = this.getCampaign();
    const previous = new Map(saved?.manifest?.map((m) => [m.messageId, m]));
    const seen = new Set<string>();
    const greeting = c?.extensionSettings?.[NS]?.ignoreFirstMessage ? greetingIndex(chat) : -1;
    chat.forEach((m, index) => {
      if (!m) return;
      const kind: SourceEntry['role'] = isGenuineSystem(m) ? 'system' : m.is_user ? 'user' : 'gm';
      const role: SourceEntry['role'] = index === greeting ? 'system' : kind;
      const rawExtra = m.extra && typeof m.extra === 'object' ? m.extra : undefined;
      const rawId = rawExtra && rawExtra[NS] && typeof rawExtra[NS] === 'object' ? rawExtra[NS] : undefined;
      const hasMid = typeof rawId?.mid === 'string' && rawId.mid.length > 0;
      const isDup = hasMid && seen.has(rawId.mid);
      if (hasMid && !isDup) seen.add(rawId.mid);
      const ephemeral = !hasMid || isDup;
      const mid = ephemeral ? `__peek_${isDup ? 'dup' : 'missing'}_${index}` : String(rawId.mid);
      const vid = ephemeral ? (kind === 'gm' ? `__peek_var_${index}` : 'v0') : String(rawId.vid || 'v0');
      const text = String(m.mes ?? '');
      const old = !ephemeral ? previous.get(mid) : undefined;
      let expected = !ephemeral && old?.variantId === vid ? old?.contentHash : undefined;
      if (!ephemeral && !expected && role === 'gm' && saved?.interpretations && (rawId?.displayBase || /<bbi_image\b/i.test(text))) {
        const raw = contentHashOf(role, String(m.name || ''), text, attachmentIdentity(m));
        const prefix = mid + ':' + vid + ':';
        if (saved.interpretations[prefix + raw]?.length) expected = raw;
        else if (rawId?.displayBase && saved.interpretations[prefix + rawId.displayBase.legacy]?.length) expected = rawId.displayBase.legacy;
      }
      out.push({
        index,
        messageId: mid,
        variantId: vid,
        contentHash: transcriptHash(role, String(m.name || ''), text, attachmentIdentity(m), rawId, expected, { readOnly: true, msgRef: m }),
        role,
        name: String(m.name || ''),
        text,
        ...(ephemeral ? { ephemeralId: true } : {}),
        ...(isDup ? { duplicateId: true } : {}),
      });
    });
    return out;
  }

  /** Stable ids live in message.extra.canonEngine (per swipe via swipe_info[i].extra). */
  readTranscript(): SourceEntry[] {
    const c = ctx();
    const chat: any[] = c.chat || [];
    const out: SourceEntry[] = [];
    const saved=this.getCampaign();
    const previous=new Map(saved?.manifest?.map(m=>[m.messageId,m]));
    const seen = new Set<string>();
    // setting: the first message, when it is the character's (a greeting), is not story for Canon
    const greeting = c.extensionSettings?.[NS]?.ignoreFirstMessage ? greetingIndex(chat) : -1;
    chat.forEach((m, index) => {
      if (!m) return;
      const kind: SourceEntry['role'] = isGenuineSystem(m) ? 'system' : m.is_user ? 'user' : 'gm';
      const role: SourceEntry['role'] = index === greeting ? 'system' : kind;
      if (!m.extra || typeof m.extra !== 'object') m.extra = {};
      let id = m.extra[NS];
      if (!id || typeof id !== 'object' || !id.mid) {
        id = { mid: newId('msg'), vid: kind === 'gm' ? newId('var') : 'v0', ...(kind === 'system' ? {systemOrigin:true} : {}) };
        m.extra[NS] = id;
        this.syncSwipeExtra(m);
      }
      if (seen.has(id.mid)) {
        // a native copy duplicated our identity: the later message gets a fresh identity
        id = { mid: newId('msg'), vid: kind === 'gm' ? newId('var') : 'v0', ...(kind === 'system' ? {systemOrigin:true} : {}) };
        m.extra[NS] = id;
        this.syncSwipeExtra(m);
      }
      seen.add(id.mid);
      const text = String(m.mes ?? '');
      const old=previous.get(id.mid);
      let expected=old?.variantId===(id.vid||'v0')?old?.contentHash:undefined;
      if(!expected&&role==='gm'&&saved?.interpretations&&(id.displayBase||/<bbi_image\b/i.test(text))){
        const raw=contentHashOf(role,String(m.name||''),text,attachmentIdentity(m));
        const prefix=id.mid+':'+(id.vid||'v0')+':';
        if(saved.interpretations[prefix+raw]?.length)expected=raw;
        else if(id.displayBase&&saved.interpretations[prefix+id.displayBase.legacy]?.length)expected=id.displayBase.legacy;
      }
      out.push({ index, messageId: id.mid, variantId: id.vid || 'v0', contentHash: transcriptHash(role,String(m.name || ''),text,attachmentIdentity(m),id,expected), role, name: String(m.name || ''), text });
    });
    return out;
  }

  private syncSwipeExtra(m: any) {
    if (typeof m.swipe_id === 'number' && Array.isArray(m.swipe_info) && m.swipe_info[m.swipe_id]) {
      const si = m.swipe_info[m.swipe_id];
      si.extra = si.extra && typeof si.extra === 'object' ? si.extra : {};
      si.extra[NS] = deepClone(m.extra[NS]);
    }
  }

  hashAssistant(text: string): string {
    return contentHashOf('gm', String(ctx().name2 || ''), narrativeIdentity(text), '');
  }

  getCampaign(): CampaignData | null {
    if (!this.chatId()) return null; // ST keeps placeholder metadata while no chat is open
    const md = ctx().chatMetadata;
    return (md && md[NS]) || null;
  }
  localMemoryScope?: () => string;
  memoryEpoch?: () => number;
  onCampaignSettings?: () => void;
  setCampaign(data: CampaignData | null): void {
    const md = ctx().chatMetadata;
    if (!md || (data && !this.chatId())) return;
    if (data) md[NS] = data; else delete md[NS];
    this.onCampaignSettings?.();
  }

  /** Synchronously capture the active character + chat file identity BEFORE any async boundary or queue entry. */
  captureTarget(): PinnedSaveTarget {
    const c = ctx();
    const ch = c?.characters?.[c?.characterId];
    const rawChatFile = String(ch?.chat || this.chatId() || '').replace(/\.jsonl$/i, '');
    return {
      chatId: this.chatId(),
      characterId: c?.characterId ?? null,
      chName: String(ch?.name || c?.name2 || ''),
      avatar: String(ch?.avatar || ''),
      fileName: rawChatFile,
      integrity: this.integrity(),
      chatArrayRef: c?.chat,
      chatMetadataRef: c?.chatMetadata,
    };
  }

  /** Verify the host is still positioned on the exact pinned character & chat file. */
  matchesTarget(target: PinnedSaveTarget): boolean {
    if (this.isGroup()) return false;
    if (!target.chatId || this.chatId() !== target.chatId) return false;
    const c = ctx();
    if (target.characterId !== undefined && (c?.characterId ?? null) !== target.characterId) return false;
    const ch = c?.characters?.[c?.characterId];
    if (target.avatar && ch && String(ch.avatar || '') !== target.avatar) return false;
    if (target.fileName && ch?.chat && String(ch.chat).replace(/\.jsonl$/i, '') !== target.fileName) return false;
    if (target.integrity && this.integrity() && this.integrity() !== target.integrity) return false;
    return true;
  }

  /**
   * Durable save. Uses ST's own serialized save path (saveChatConditional, which coordinates with
   * ST's and other extensions' saves - concurrent direct saves fail on Windows with EPERM during
   * the atomic rename) and then VERIFIES the result by reading the pinned chat file back, because
   * that path swallows errors. Throws when the save cannot be verified.
   */
  async save(pinned: PinnedSaveTarget = this.captureTarget()): Promise<void> {
    const campAtQueue = this.getCampaign();
    await this.saveVerified({
      mode: campAtQueue ? 'campaign' : 'unbind',
      pinnedTarget: pinned,
      ...(campAtQueue
        ? {
            expectedCampaign: {
              sessionId: campAtQueue.sessionId,
              branchId: campAtQueue.branchId,
              enabled: campAtQueue.enabled,
              packHash: campAtQueue.packHash,
              packVersion: campAtQueue.packVersion,
            },
          }
        : {}),
    });
  }

  async saveVerified(expectation: SaveExpectation): Promise<SaveVerifiedResult> {
    // Capture pinned target synchronously BEFORE entering `this.saving` queue!
    const pinned = expectation.pinnedTarget ?? this.captureTarget();
    const isUnbind = expectation.mode === 'unbind';
    const campAtCall = isUnbind ? null : this.getCampaign();
    const scope = this.writeScope;
    const queued = { target: pinned, campaign: campAtCall };
    this.pendingSaves.add(queued);
    const run = async (): Promise<SaveVerifiedResult> => {
      if (this.isGroup()) {
        throw new PersistenceVerificationError('group chats are not supported', {
          outcome: 'not_sent',
          attempts: 0,
          targetChatId: pinned.chatId,
        });
      }
      if (!pinned.chatId) {
        throw new PersistenceVerificationError('no active chat target to save', {
          outcome: 'not_sent',
          attempts: 0,
          targetChatId: null,
        });
      }
      if (!this.isWriter()) {
        throw new PersistenceVerificationError('当前标签页没有写入权限（另一标签页正在占用本局存档），已停止写入以防覆盖。', {
          outcome: 'not_sent',
          attempts: 0,
          targetChatId: pinned.chatId,
        });
      }
      if (!this.matchesTarget(pinned)) {
        throw new PersistenceVerificationError('保存排队期间已切换对话或角色卡，已取消写入以防串档。', {
          outcome: 'not_sent',
          attempts: 0,
          targetChatId: pinned.chatId,
        });
      }
      const c = ctx();
      if (typeof c?.saveChat !== 'function') {
        throw new PersistenceVerificationError('host saveChat API is unavailable', {
          outcome: 'not_sent',
          attempts: 0,
          targetChatId: pinned.chatId,
        });
      }
      if (!isUnbind && (!campAtCall || this.getCampaign() !== campAtCall)) {
        throw new PersistenceVerificationError('保存前存档对象已变化，已停止写入以防覆盖新状态。', {
          outcome: 'not_sent',
          attempts: 0,
          targetChatId: pinned.chatId,
        });
      }
      if (isUnbind && this.getCampaign() !== null) {
        throw new PersistenceVerificationError('解绑保存前检测到存档被重新写入，已中止旧解绑请求。', {
          outcome: 'not_sent',
          attempts: 0,
          targetChatId: pinned.chatId,
        });
      }
      const priorSaveToken = campAtCall?.saveToken ?? null;
      const priorTokens = new Set<string>();
      if (priorSaveToken) priorTokens.add(priorSaveToken);
      const token = isUnbind ? undefined : newId('sv');
      if (campAtCall && token) {
        priorTokens.add(token);
      }
      const fullExpectation: SaveExpectation = {
        ...expectation,
        ...(campAtCall && !isUnbind
          ? {
              expectedCampaignDigest:
                expectation.expectedCampaignDigest ?? canonicalCampaignSaveDigest({ ...campAtCall, saveToken: token }),
            }
          : {}),
      };
      // Keep the caller's original fence intact until both host and read-back confirm this write.
      let readTarget = pinned;
      const confirm = () => {
        if (scope) scope.version = chatVersion(campAtCall);
        if (readTarget === pinned) return;
        const previous = pinned.integrity;
        pinned.integrity = readTarget.integrity;
        // Only advance saves already waiting on this exact live binding and this revision.
        // A later request with a stale preview or a reopened file must still fail.
        if (!campAtCall || !pinned.chatArrayRef || !pinned.chatMetadataRef) return;
        for (const { target, campaign } of this.pendingSaves) {
          if (campaign === campAtCall && target.chatId === pinned.chatId && target.fileName === pinned.fileName
            && target.characterId === pinned.characterId && target.avatar === pinned.avatar
            && target.chatArrayRef === pinned.chatArrayRef && target.chatMetadataRef === pinned.chatMetadataRef
            && target.integrity === previous) target.integrity = readTarget.integrity;
        }
      };
      const assertStillOnTarget = () => {
        if (!this.isWriter()) {
          throw new PersistenceVerificationError('保存重试期间失去写入锁，已停止继续写入。', {
            outcome: lastOutcome,
            attempts: dispatchedSaves,
            targetChatId: pinned.chatId,
            saveToken: token,
          });
        }
        if (
          scope !== this.writeScope
          || (scope && (!scope.key || scope.key !== chatWriteKey(readTarget)
            || (pinned.chatArrayRef !== undefined && ctx().chat !== pinned.chatArrayRef)
            || (pinned.chatMetadataRef !== undefined && ctx().chatMetadata !== pinned.chatMetadataRef)))
          || !this.matchesTarget(readTarget)
          || (readTarget !== pinned && (
            (pinned.chatArrayRef !== undefined && ctx().chat !== pinned.chatArrayRef)
            || (pinned.chatMetadataRef !== undefined && ctx().chatMetadata !== pinned.chatMetadataRef)
            || this.integrity() !== readTarget.integrity
          ))
          || (!isUnbind && this.getCampaign() !== campAtCall)
          || (isUnbind && this.getCampaign() !== null)
        ) {
          throw new PersistenceVerificationError('保存时已切换对话或存档状态变化，停止重试。', {
            outcome: lastOutcome,
            attempts: dispatchedSaves,
            targetChatId: pinned.chatId,
            saveToken: token,
          });
        }
      };

      const seen: string[] = [];
      let lastOutcome: PersistenceOutcomeKind = 'not_sent';
      let writeDispatched = false;
      let dispatchedSaves = 0;
      let initialRejectedServerToken: string | null | undefined = undefined;
      const delays = [500, 1000, 2000, 3000, 4000];

      for (let attempt = 1; attempt <= delays.length + 1; attempt++) {
        assertStillOnTarget();

        // Once ANY write has been dispatched (`sent_ok` or `network_error`), NEVER blindly re-POST `saveChat()`
        // while server state is unknown or foreign! Probe read-back first:
        if (writeDispatched) {
          const preProbe = await this.verifySavedOnTarget(readTarget, token, fullExpectation, readTarget !== pinned);
          // Re-verify target, campaign ref & writer lock IMMEDIATELY after awaiting `preProbe` (Fixes 04)!
          assertStillOnTarget();
          if (preProbe.ok) {
            confirm();
            return {
              ok: true,
              outcome: 'verified_ok',
              saveToken: token,
              attempts: dispatchedSaves,
              detail: '读回结果与当前存档一致',
              targetChatId: pinned.chatId,
            };
          }
          if (!isUnbind && preProbe.foreignSaveToken && !priorTokens.has(preProbe.foreignSaveToken)) {
            throw new PersistenceVerificationError(
              `检测到另一端在保存期间写入了更新或不同的存档版本（server token ${preProbe.foreignSaveToken.slice(0, 10)}），已停止自动覆盖。`,
              {
                outcome: 'readback_mismatch',
                attempts: dispatchedSaves,
                targetChatId: pinned.chatId,
                saveToken: token,
              },
            );
          }
          if (preProbe.readbackTransportFailed) {
            // Server state is STILL unknown: keep probing read-back ONLY, NEVER blind-write a duplicate `saveChat()`!
            lastOutcome = 'dispatched_unknown';
            const observedProbe = this.observeSave?.(attempt);
            observedProbe?.(
              attempt > delays.length ? 'failed' : 'retry',
              `read-back probe only (0 duplicate writes): ${preProbe.detail}` + (attempt <= delays.length ? ` · ${delays[attempt - 1]} ms 后再查证` : ''),
            );
            seen.push(`attempt ${attempt} [dispatched_unknown]: read-back probe failed (${preProbe.detail})`);
            if (attempt > delays.length) break;
            await new Promise((r) => setTimeout(r, delays[attempt - 1]));
            continue;
          }
          // Read-back succeeded at transport level, yet did NOT match our expected write:
          // Only re-dispatch `saveChat()` if we positively see our OWN pre-write `priorSaveToken` still on disk
          // after an earlier `network_error` (proving our first write never landed and no foreign write occurred)!
          const safeToRedispatchUnlandedWrite =
            !isUnbind
            && priorSaveToken !== null
            && preProbe.foreignSaveToken === priorSaveToken;
          if (!safeToRedispatchUnlandedWrite) {
            lastOutcome = 'readback_mismatch';
            seen.push(`attempt ${attempt} [readback_mismatch]: read-back probe mismatch (${preProbe.detail})`);
            break;
          }
        }

        // Re-verify target, epoch & writer lock immediately before `c.saveChat()`!
        assertStillOnTarget();
        // The browser lock cannot see other devices. Check again before EACH
        // actual write (including retries), then keep the host CAS + read-back.
        if (scope) {
          let head;
          try {
            head = await this.readServerHead(readTarget);
          } catch {
            assertStillOnTarget();
            throw new PersistenceVerificationError('未能核对服务器版本，已停止写入。请先保住本地正文，连接恢复后再补存。', {
              outcome: dispatchedSaves ? lastOutcome : 'not_sent', attempts: dispatchedSaves, targetChatId: pinned.chatId,
            });
          }
          assertStillOnTarget();
          if (head.integrity !== (readTarget.integrity || null) || head.version !== scope.version) {
            scope.conflict = '服务器存档已变化，本页已停止写入。请先保住本地正文，再核对服务器进度。';
            throw new PersistenceVerificationError(scope.conflict, {
              outcome: dispatchedSaves ? 'readback_mismatch' : 'not_sent', attempts: dispatchedSaves, targetChatId: pinned.chatId,
            });
          }
        }
        if (campAtCall && token) campAtCall.saveToken = token;
        const observed = this.observeSave?.(attempt);
        const req = await this.watchSaveRequestDetailed(pinned, () => c.saveChat());
        if (req.kind !== 'not_sent') {
          dispatchedSaves++;
        }
        if (req.kind === 'sent_ok' || req.kind === 'network_error') {
          writeDispatched = true;
        }
        lastOutcome = writeDispatched ? 'dispatched_unknown' : req.kind === 'http_error' ? 'failed' : 'not_sent';
        // Luker rotates chat_metadata.integrity even for a metadata-only patch. An unrelated
        // change, a switch or loss of the writer lock must never be mistaken for that rotation.
        if (req.kind === 'sent_ok' && req.integrity && req.integrity !== pinned.integrity) {
          readTarget = { ...pinned, integrity: req.integrity };
        }
        assertStillOnTarget();
        if (req.invalidAck || req.httpStatus === 409 || req.httpStatus === 412) {
          if (scope) scope.conflict = '服务器版本冲突或回执不一致，已停止写入。请先保住本地正文。';
          lastOutcome = 'readback_mismatch';
          observed?.('failed', req.summary);
          seen.push(req.summary);
          break;
        }
        const v = await this.verifySavedOnTarget(readTarget, token, fullExpectation, readTarget !== pinned);
        assertStillOnTarget();
        if (v.ok && req.kind === 'not_sent' && token) {
          // A wrapper may have hidden the request. Do not re-post a token already found on disk.
          lastOutcome = 'dispatched_unknown';
          const detail = '已读回本次存档，但未观察到对应的保存请求，已停止重复提交。';
          observed?.('failed', detail);
          seen.push(detail);
          break;
        }
        if (v.ok && req.kind !== 'not_sent' && req.kind !== 'http_error') {
          confirm();
          observed?.('ok', '读回结果与当前存档一致');
          return {
            ok: true,
            outcome: 'verified_ok',
            saveToken: token,
            attempts: dispatchedSaves,
            detail: '读回结果与当前存档一致',
            targetChatId: pinned.chatId,
          };
        }
        // Determine exact 5-state classification for this attempt
        if (req.kind === 'not_sent') {
          lastOutcome = 'not_sent';
        } else if (req.kind === 'http_error') {
          lastOutcome = 'failed';
        } else if (req.kind === 'network_error' || v.readbackTransportFailed) {
          lastOutcome = 'dispatched_unknown';
        } else {
          lastOutcome = 'readback_mismatch';
        }

        observed?.(
          attempt > delays.length ? 'failed' : 'retry',
          req.summary + ' · ' + v.detail + (attempt <= delays.length ? ' · ' + delays[attempt - 1] + ' ms 后再试' : ''),
        );
        seen.push(`attempt ${attempt} [${lastOutcome}]: ${req.summary}; read-back: ${v.detail}`);
        console.warn('[CanonEngine] save not verified', seen[seen.length - 1]);

        // Abort IMMEDIATELY on Attempt 1 if:
        // - `req.kind === 'sent_ok'` and read-back succeeded at HTTP level yet mismatched (includes 03a foreign token & 07 missing field), OR
        // - server already holds a strictly newer campaign revision than ours (`foreignRevision > campAtCall.revision`), OR
        // - server's `foreignSaveToken` rotated during retries while our save was rejected!
        if (req.kind === 'sent_ok' && !v.ok && !v.readbackTransportFailed) {
          lastOutcome = 'readback_mismatch';
          break;
        }
        if (
          !isUnbind
          && typeof v.foreignRevision === 'number'
          && typeof campAtCall?.revision === 'number'
          && v.foreignRevision > campAtCall.revision
        ) {
          lastOutcome = 'readback_mismatch';
          break;
        }
        if (initialRejectedServerToken === undefined) {
          initialRejectedServerToken = v.foreignSaveToken ?? null;
        } else if (
          !isUnbind
          && v.foreignSaveToken
          && !priorTokens.has(v.foreignSaveToken)
          && v.foreignSaveToken !== initialRejectedServerToken
        ) {
          lastOutcome = 'readback_mismatch';
          break;
        }
        if (attempt > delays.length) break;
        await new Promise((r) => setTimeout(r, delays[attempt - 1]));
      }

      throw new PersistenceVerificationError(
        `the chat file could not be saved (server did not persist the engine state; outcome=${lastOutcome}). ${saveHint(seen)} Details (${seen.length} attempts): ${[...new Set(seen.map((x) => x.replace(/^attempt \d+ \[[^\]]+\]: /, '')))].join(' | ')}`,
        {
          outcome: lastOutcome,
          attempts: dispatchedSaves || seen.length,
          targetChatId: pinned.chatId,
          saveToken: token,
        },
      );
    };
    const p = this.saving.then(run, run).finally(() => this.pendingSaves.delete(queued));
    this.saving = p.then(() => undefined, () => undefined);
    return p;
  }

  /** Runs ST's save while recording structured dispatch telemetry for `/api/chats/save` (ST swallows errors). */
  private async watchSaveRequestDetailed(target: PinnedSaveTarget, run: () => Promise<unknown>): Promise<{
    kind: 'not_sent' | 'sent_ok' | 'http_error' | 'network_error';
    summary: string;
    httpStatus?: number;
    integrity?: string;
    invalidAck?: boolean;
  }> {
    let integrity: string | undefined;
    let invalidAck = false;
    let kind: 'not_sent' | 'sent_ok' | 'http_error' | 'network_error' = 'not_sent';
    let summary = 'SillyTavern sent no save request (save skipped: another save still running, or no chat file)';
    let httpStatus: number | undefined;
    let pending: Promise<void> | undefined;
    let seq = 0;
    const stop = observeFetch((url, init, r, err) => {
      const path = chatWritePath(url, init, target);
      if (!path) return;
      const id = ++seq;
      integrity = undefined;
      invalidAck = false;
      httpStatus = undefined;
      if (err !== undefined) {
        kind = 'network_error';
        summary = `save request failed: ${(err as Error)?.message ?? String(err)}`;
        return;
      }
      if (!r) return;
      httpStatus = r.status;
      const size = typeof init?.body === 'string' ? init.body.length : (init?.body as Blob | undefined)?.size ?? 0;
      const head = `save request HTTP ${r.status}${r.statusText ? ' ' + r.statusText : ''} (${Math.round(size / 1024)} KB${(init?.headers as any)?.['Content-Encoding'] ? ', compressed' : ''})`;
      summary = head;
      kind = r.ok ? 'sent_ok' : 'http_error';
      if (r.ok) {
        pending = acknowledgedIntegrity(r).then((ack) => {
          if (id !== seq) return;
          integrity = ack;
          invalidAck = path !== '/api/chats/save' && !ack;
          if (invalidAck) summary = '增量保存回执缺少有效版本，已停止写入。';
        });
      } else {
        const clone = r.clone();
        pending = clone.text().then((txt) => {
          if (id !== seq) return;
          const body = txt.slice(0, 160);
          if (body) summary = `${head}: ${body}`;
        }, () => { /* ignore */ });
      }
    });
    const guard = { target, refused: false, current: () => this.matchesTarget(target) && this.isWriter() };
    guardedWrites.add(guard);
    try {
      await run();
    } catch (err) {
      if (kind === 'not_sent') {
        kind = 'network_error';
        summary = `save request failed: ${(err as Error)?.message ?? String(err)}`;
      }
    } finally {
      guardedWrites.delete(guard);
      stop();
    }
    await pending;
    return { kind, summary, httpStatus, integrity, invalidAck };
  }

  async verifySaved(token: string, expected?: SourceEntry[]): Promise<{ ok: boolean; detail: string }> {
    const pinned = this.captureTarget();
    const res = await this.verifySavedOnTarget(pinned, token, {
      mode: 'campaign',
      pinnedTarget: pinned,
      expectedFloors: expected,
      requireFullReadback: Boolean(expected),
    });
    return { ok: res.ok, detail: res.detail };
  }

  private async verifySavedOnTarget(
    pinned: PinnedSaveTarget,
    token: string | undefined,
    expectation: SaveExpectation,
    requireIntegrity = false,
    rawDigest?: string,
  ): Promise<{
    ok: boolean;
    detail: string;
    readbackTransportFailed?: boolean;
    foreignSaveToken?: string;
    foreignRevision?: number;
  }> {
    const c = ctx();
    const ch = (pinned.characterId !== undefined && c?.characters?.[pinned.characterId as number]) || c?.characters?.[c?.characterId];
    const chName = pinned.chName || String(ch?.name || '');
    const avatar = pinned.avatar || String(ch?.avatar || '');
    const fileName = (pinned.fileName || String(ch?.chat || '')).replace(/\.jsonl$/i, '');
    if (!chName && !avatar) return { ok: false, detail: 'no pinned target character' };
    if (!fileName) return { ok: false, detail: 'no pinned target chat file' };

    const isUnbind = expectation.mode === 'unbind';
    const canUseFastVerify =
      !isUnbind
      && !expectation.requireFullReadback
      && !expectation.expectedFloors
      && !expectation.expectedUnhiddenIndices?.length
      && !expectation.expectedPreservedHiddenIndices?.length
      && expectation.expectedTotalMessages === undefined
      && Boolean(token)
      && Boolean(this.verifyToken);

    if (canUseFastVerify && token) {
      const character = avatar.replace(/\.[^.]+$/, '') || chName;
      if (character) {
        try {
          const fast = await this.verifyToken!(character, `${fileName}.jsonl`, token);
          if (fast) return fast;
        } catch { /* fall back to full `/api/chats/get` read-back */ }
      }
    }

    try {
      const resp = await fetch('/api/chats/get', {
        method: 'POST',
        headers: c?.getRequestHeaders?.() || { 'Content-Type': 'application/json' },
        cache: 'no-cache',
        ...(rawDigest ? { signal: AbortSignal.timeout(20000) } : {}),
        body: JSON.stringify({ ch_name: chName, file_name: fileName, avatar_url: avatar }),
      });
      if (!resp.ok) {
        return {
          ok: false,
          detail: `HTTP ${resp.status} reading chat "${fileName}"`,
          readbackTransportFailed: true,
        };
      }
      const data = await resp.json();
      if (!Array.isArray(data) || data.length === 0 || !data[0] || typeof data[0] !== 'object') {
        return { ok: false, detail: `chat "${fileName}" returned empty or invalid payload` };
      }
      // Guard against server returning a completely different chat header if integrity was pinned
      const readHeader = data[0] as Record<string, any>;
      if (!('chat_metadata' in readHeader) && !('user_name' in readHeader) && !('character_name' in readHeader)) {
        return { ok: false, detail: `chat "${fileName}" missing valid SillyTavern chat header` };
      }
      if (pinned.integrity && (requireIntegrity || readHeader.chat_metadata?.integrity) && readHeader.chat_metadata?.integrity !== pinned.integrity) {
        return { ok: false, detail: `read-back chat integrity mismatch for "${fileName}"` };
      }
      if (expectation.expectedTotalMessages !== undefined && data.length !== expectation.expectedTotalMessages + 1) {
        return {
          ok: false,
          detail: `read-back message count mismatch (expected ${expectation.expectedTotalMessages}, got ${data.length - 1})`,
        };
      }
      if (expectation.expectedUnhiddenIndices?.length) {
        for (const idx of expectation.expectedUnhiddenIndices) {
          const row = data[idx + 1];
          if (!row || row.is_system === true || row.extra?.[NS]?.autoHidden) {
            return { ok: false, detail: `floor #${idx} auto-hide state was not restored on disk` };
          }
        }
      }
      if (expectation.expectedPreservedHiddenIndices?.length) {
        for (const idx of expectation.expectedPreservedHiddenIndices) {
          const row = data[idx + 1];
          if (!row || row.is_system !== true) {
            return { ok: false, detail: `floor #${idx} system/user-hidden state was unexpectedly altered` };
          }
        }
      }

      const saved = readHeader.chat_metadata?.[NS];
      if (isUnbind) {
        if (saved !== undefined && saved !== null) {
          return { ok: false, detail: `chat "${fileName}" still contains canonEngine metadata on disk` };
        }
        return { ok: true, detail: 'ok' };
      }

      if (!saved) return { ok: false, detail: `chat "${fileName}" has no engine data` };
      if (saved.chatId && String(saved.chatId).replace(/\.jsonl$/i, '') !== fileName) {
        return {
          ok: false,
          detail: `read-back returned engine metadata for a different chat ("${saved.chatId}" vs "${fileName}")`,
          foreignSaveToken: typeof saved.saveToken === 'string' ? saved.saveToken : undefined,
        };
      }
      if (rawDigest && sha256(JSON.stringify(data.slice(1))) !== rawDigest)
        return { ok: false, detail: '副本的完整聊天内容与本页不一致' };
      if (expectation.expectedRawFloors) {
        const rawExpected = expectation.expectedRawFloors;
        if (
          data.length !== rawExpected.length + 1
          || rawExpected.some((f) => {
            const row = data[f.index + 1];
            const id = row?.extra?.[NS];
            return (
              !row
              || String(row.mes ?? '') !== f.mes
              || Boolean(row.is_user) !== f.isUser
              || Boolean(row.is_system) !== f.isSystem
              || (id?.mid ?? undefined) !== f.mid
              || (id?.vid ?? undefined) !== f.vid
            );
          })
        ) {
          return {
            ok: false,
            detail: '独立副本逐楼编号、候选、正文或顺序与来源快照不一致',
            foreignSaveToken: typeof saved.saveToken === 'string' ? saved.saveToken : undefined,
          };
        }
      }
      if (expectation.expectedFloors) {
        const expected = expectation.expectedFloors;
        if (
          data.length !== expected.length + 1
          || expected.some((m) => {
            const row = data[m.index + 1];
            const id = row?.extra?.[NS];
            return row?.mes !== m.text || id?.mid !== m.messageId || (id?.vid || 'v0') !== m.variantId;
          })
        ) {
          return { ok: false, detail: '聊天楼层、正文或版本与预期不一致' };
        }
      }
      if (expectation.expectedCampaign) {
        const ec = expectation.expectedCampaign;
        if (
          saved.sessionId !== ec.sessionId
          || saved.branchId !== ec.branchId
          || Boolean(saved.enabled) !== Boolean(ec.enabled)
          || saved.packHash !== ec.packHash
          || saved.packVersion !== ec.packVersion
          || (ec.revision !== undefined && saved.revision !== ec.revision)
        ) {
          return {
            ok: false,
            detail: 'read-back campaign identity/state does not match expected mutation',
            foreignSaveToken: typeof saved.saveToken === 'string' ? saved.saveToken : undefined,
            foreignRevision: typeof saved.revision === 'number' ? saved.revision : undefined,
          };
        }
      }
      if (token && saved.saveToken !== token) {
        return {
          ok: false,
          detail: 'older or foreign engine data on the server',
          foreignSaveToken: typeof saved.saveToken === 'string' ? saved.saveToken : undefined,
          foreignRevision: typeof saved.revision === 'number' ? saved.revision : undefined,
        };
      }
      if (expectation.expectedCampaignDigest) {
        const actualDigest = canonicalCampaignSaveDigest(saved);
        if (actualDigest !== expectation.expectedCampaignDigest) {
          return {
            ok: false,
            detail: 'read-back campaign persisted fields do not match expected mutation payload',
            foreignSaveToken: typeof saved.saveToken === 'string' ? saved.saveToken : undefined,
          };
        }
      }
      return { ok: true, detail: 'ok' };
    } catch (e) {
      return {
        ok: false,
        detail: `read-back failed: ${(e as Error).message}`,
        readbackTransportFailed: true,
      };
    }
  }

  /** Read-only server check (`0` writes) used to verify whether an unknown-outcome unbind actually persisted on disk. */
  async probeServerBindingState(target?: PinnedSaveTarget): Promise<{
    status: 'unbound' | 'bound' | 'unknown';
    sessionId?: string;
    detail: string;
  }> {
    const pinned = target ?? this.captureTarget();
    const c = ctx();
    const ch = (pinned.characterId !== undefined && c?.characters?.[pinned.characterId as number]) || c?.characters?.[c?.characterId];
    const chName = pinned.chName || String(ch?.name || '');
    const avatar = pinned.avatar || String(ch?.avatar || '');
    const fileName = (pinned.fileName || String(ch?.chat || '')).replace(/\.jsonl$/i, '');
    if ((!chName && !avatar) || !fileName) {
      return { status: 'unknown', detail: 'no pinned target character or chat file' };
    }
    try {
      const resp = await fetch('/api/chats/get', {
        method: 'POST',
        headers: c?.getRequestHeaders?.() || { 'Content-Type': 'application/json' },
        cache: 'no-cache',
        body: JSON.stringify({ ch_name: chName, file_name: fileName, avatar_url: avatar }),
      });
      if (!resp.ok) {
        return { status: 'unknown', detail: `HTTP ${resp.status} reading chat "${fileName}"` };
      }
      const data = await resp.json();
      if (!Array.isArray(data) || data.length === 0 || !data[0] || typeof data[0] !== 'object') {
        return { status: 'unknown', detail: `chat "${fileName}" returned empty or invalid payload` };
      }
      const saved = (data[0] as Record<string, any>).chat_metadata?.[NS];
      if (saved === undefined || saved === null) {
        return { status: 'unbound', detail: `chat "${fileName}" has no canonEngine metadata on server` };
      }
      return {
        status: 'bound',
        sessionId: typeof saved.sessionId === 'string' ? saved.sessionId : undefined,
        detail: `chat "${fileName}" still has canonEngine session ${String(saved.sessionId || '')}`,
      };
    } catch (e) {
      return { status: 'unknown', detail: `read-only probe failed: ${(e as Error).message}` };
    }
  }

  /**
   * Persist an independent copy of a campaign + current chat snapshot into a brand-new SillyTavern `.jsonl`
   * file WITHOUT sending any `/api/chats/save` request for the currently open chat, then verify by independent
   * `/api/chats/get` read-back before returning (and optionally switching to it).
   */
  async createIndependentChatCopy(req: IndependentChatCopyRequest): Promise<IndependentChatCopyResult> {
    return this.writeDetachedChat(req);
  }

  private recoveryCopyPending = false;

  // A stale server version blocks all source writes, but the local lock still controls new-file creation.
  canCreateRecoveryCopy(pin: PinnedSaveTarget): boolean {
    const now = this.captureTarget();
    return !!this.writerCheck?.() && !!this.getCampaign() && this.pendingSaves.size === 0 &&
      !!chatWriteKey(pin) && this.matchesTarget(pin) && pin.chatArrayRef === now.chatArrayRef &&
      pin.chatMetadataRef === now.chatMetadataRef && now.integrity === pin.integrity;
  }

  async createRecoveryCopy(pin: PinnedSaveTarget, campaign: CampaignData, check: RecoveryCopyCheck): Promise<IndependentChatCopyResult> {
    const source = this.getCampaign();
    if (this.recoveryCopyPending || !source || !check.serverDigest || !check.current() ||
        !this.canCreateRecoveryCopy(pin) || source.sessionId === campaign.sessionId || source.branchId === campaign.branchId)
      return { ok: false, detail: '当前无法另存，请保留本机文件，待本页获得写入权后重新核对。' };
    this.recoveryCopyPending = true;
    try {
      const scope = this.writeScope;
      return await this.writeDetachedChat({ pinnedSourceTarget: pin, campaign, switchToCopy: false }, {
        ...check, current: commit => scope === this.writeScope && this.getCampaign() === source && check.current(commit),
      });
    } finally { this.recoveryCopyPending = false; }
  }

  private async writeDetachedChat(req: IndependentChatCopyRequest, recovery?: RecoveryCopyCheck): Promise<IndependentChatCopyResult> {
    const pinned = req.pinnedSourceTarget ?? this.captureTarget();
    const allowed = (beforeDispatch = false) => recovery ? this.canCreateRecoveryCopy(pinned) && recovery.current(beforeDispatch)
      : this.isWriter() && this.matchesTarget(pinned);
    if (this.isGroup() || !pinned.chatId || !allowed()) {
      return { ok: false, detail: '当前聊天状态或写入权限已变化，或不支持群聊，已取消创建独立副本。' };
    }
    const c = ctx();
    const ch = (pinned.characterId !== undefined && c?.characters?.[pinned.characterId as number]) || c?.characters?.[c?.characterId];
    const chName = pinned.chName || String(ch?.name || '');
    const avatar = pinned.avatar || String(ch?.avatar || '');
    if (!avatar || !chName) {
      return { ok: false, detail: '未找到有效的单人角色卡，无法创建独立聊天副本。' };
    }
    // Pin source chat floors & metadata SYNCHRONOUSLY BEFORE the first `await` so a mid-flight chat switch
    // (`C -> B`) can NEVER mix Chat B's messages into a `C - WL Copy` file!
    const clonedMessages: any[] = deepClone(Array.isArray(c?.chat) ? c.chat : []);
    const expectedRawFloors: ExpectedRawChatFloor[] = clonedMessages.map((m, idx) => ({
      index: idx,
      mes: String(m?.mes ?? ''),
      isUser: Boolean(m?.is_user),
      isSystem: Boolean(m?.is_system),
      mid: m?.extra?.[NS]?.mid,
      vid: m?.extra?.[NS]?.vid,
    }));
    const sourceMetadataSnap: Record<string, unknown> = deepClone(c?.chatMetadata || {});
    const reqHeaders = { ...(c?.getRequestHeaders?.() || {}), 'Content-Type': 'application/json' };
    const baseName = (pinned.fileName || String(ch?.chat || 'chat')).replace(/\.jsonl$/i, '').replace(/\s*-\s*WL Copy #\d+$/i, '');

    const existingNames = new Set<string>();
    const listFailure = { ok: false, detail: '读不到聊天列表，未另存。请保留本页，稍后重新核对。' };
    try {
      const listResp = await fetch('/api/characters/chats', {
        method: 'POST',
        headers: reqHeaders,
        ...(recovery ? { signal: AbortSignal.timeout(15000), cache: 'no-store' as const } : {}),
        body: JSON.stringify({ avatar_url: avatar, simple: true }),
      });
      if (!listResp.ok && recovery) return listFailure;
      if (listResp.ok) {
        const listData = await listResp.json();
        if (recovery && (!listData || typeof listData !== 'object' || listData.error)) return listFailure;
        for (const item of Object.values<any>(listData || {})) {
          const fn = String(item?.file_name || '').replace(/\.jsonl$/i, '');
          if (!fn && recovery) return listFailure;
          if (fn) existingNames.add(fn);
        }
      }
    } catch {
      if (recovery) return listFailure;
      /* fallback timestamp suffix avoids collisions even if listing fails */
    }
    // Re-check target & writer lock AFTER awaiting chat list and BEFORE sending `/api/chats/save`!
    if (!allowed()) {
      return { ok: false, detail: '读取聊天列表期间已切换对话或失去写入锁，已自动取消创建独立副本（未写入任何文件）。' };
    }

    if (!recovery) existingNames.add(pinned.fileName || '');
    let copyIndex = 1;
    let newChatName = `${baseName} - ${req.suggestedSuffix || 'WL Copy'} #${copyIndex}`;
    while (existingNames.has(newChatName) && copyIndex < 999) {
      copyIndex++;
      newChatName = `${baseName} - ${req.suggestedSuffix || 'WL Copy'} #${copyIndex}`;
    }
    if (existingNames.has(newChatName)) {
      newChatName = `${baseName} - WL Copy ${Date.now()}`;
    }

    if (recovery) {
      newChatName = '世界织机副本 - ' + recoveryUuid();
      if (!clonedMessages.length || !existingNames.has(pinned.fileName || '') ||
          [...existingNames].some(n => n.toLowerCase() === newChatName.toLowerCase()))
        return { ok: false, detail: '原聊天不存在或副本重名，已停止另存。' };
    }
    const freshIntegrity = recovery ? recoveryUuid() : typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : newId('int');
    const saveToken = newId('sv');
    const forkedCamp = deepClone(req.campaign);
    forkedCamp.chatId = newChatName;
    forkedCamp.integrity = freshIntegrity;
    forkedCamp.saveToken = saveToken;
    const expectedForkDigest = canonicalCampaignSaveDigest(forkedCamp);

    const cleanMetadata: Record<string, unknown> = { ...sourceMetadataSnap };
    delete cleanMetadata.main_chat;
    cleanMetadata.integrity = freshIntegrity;
    cleanMetadata[NS] = forkedCamp;

    const header = {
      chat_metadata: cleanMetadata,
      user_name: 'unused',
      character_name: 'unused',
    };

    if (recovery) {
      const latest = await this.readServerHead(pinned, true);
      if (latest.digest !== recovery.serverDigest || !allowed(true) || freshIntegrity === latest.integrity ||
          freshIntegrity === pinned.integrity)
        return { ok: false, detail: '服务器或本页内容有变化，未另存。请重新核对。' };
    }
    try {
      recovery?.onDispatch(newChatName);
      const saveResp = await fetch('/api/chats/save', {
        ...(recovery ? { signal: AbortSignal.timeout(30000) } : {}),
        method: 'POST',
        cache: 'no-cache',
        headers: reqHeaders,
        body: JSON.stringify({
          ch_name: chName,
          file_name: newChatName,
          chat: [header, ...clonedMessages],
          avatar_url: avatar,
          force: false,
        }),
      });
      if (!saveResp.ok) {
        return { ok: false, detail: `创建独立副本保存失败（HTTP ${saveResp.status}）。现有两份存档均未受影响。` };
      }
      const copyIntegrity = await acknowledgedIntegrity(saveResp);
      const verifyTarget: PinnedSaveTarget = {
        chatId: newChatName,
        characterId: pinned.characterId,
        chName,
        avatar,
        fileName: newChatName,
        integrity: copyIntegrity ?? freshIntegrity,
      };
      const check = await this.verifySavedOnTarget(verifyTarget, saveToken, {
        mode: 'campaign',
        pinnedTarget: verifyTarget,
        requireFullReadback: true,
        expectedTotalMessages: clonedMessages.length,
        expectedRawFloors,
        expectedCampaignDigest: expectedForkDigest,
        expectedCampaign: {
          sessionId: forkedCamp.sessionId,
          branchId: forkedCamp.branchId,
          enabled: forkedCamp.enabled,
          packHash: forkedCamp.packHash,
          packVersion: forkedCamp.packVersion,
          revision: forkedCamp.revision,
        },
      }, Boolean(copyIntegrity) || !!recovery, recovery ? sha256(JSON.stringify(clonedMessages)) : undefined);
      if (!check.ok) {
        return { ok: false, detail: `独立副本创建后读回校验未通过（${check.detail}），原当前存档未受影响。` };
      }
      // Only auto-open the new copy if the user is STILL on the pinned source chat!
      if (!recovery && req.switchToCopy && this.isWriter() && this.matchesTarget(pinned)) {
        await this.openChat(newChatName);
      }
      return { ok: true, newChatId: newChatName, detail: 'ok' };
    } catch (e) {
      return { ok: false, detail: `创建独立副本异常：${(e as Error).message}` };
    }
  }

  async openChat(chatName: string): Promise<void> {
    try {
      const c = ctx();
      const mod: any = await loadStModule();
      if (typeof mod?.openCharacterChat === 'function') {
        await mod.openCharacterChat(chatName);
      } else if (typeof c?.openCharacterChat === 'function') {
        await c.openCharacterChat(chatName);
      }
    } catch {
      /* copy is already verified on disk even if UI auto-open is deferred */
    }
  }

  workshopHash(e:SourceEntry,text:string){
    const m=ctx().chat[e.index];
    return transcriptHash(e.role,e.name,text,attachmentIdentity(m),m.extra?.[NS]||{},e.contentHash,{readOnly:true});
  }

  async publish(req: PublishRequest, _interp: Interpretation): Promise<void> {
    const c = ctx();
    const chat: any[] = c.chat;
    const campaign = this.getCampaign();
    const chatId = this.chatId();
    const current = () => this.isWriter() && !this.isGroup() && chatId === this.chatId()
      && ctx().chat === chat && this.getCampaign() === campaign;
    const check = () => {
      if (!current()) throw new EngineError('stale_response', '发布期间聊天或写入权限已变化，已停止写入。');
    };
    check();
    this.pendingStamp = { messageId: req.messageId, variantId: req.variantId, commitId: req.commitId, current };
    const reasoning = gen.lastDraftReasoning;
    gen.lastDraftReasoning = '';
    try {
      if (req.op === 'swipe') {
        // ST reverts its own slot after the aborted native overswipe (endSwipe clamp), so the
        // managed swipe opens the new native slot itself, exactly as swipe() does before Generate.
        const last = chat[chat.length - 1];
        if (!last || last.is_user || last.is_system) throw new Error('the swiped reply is no longer the last message');
        if (!Array.isArray(last.swipes)) { last.swipes = [last.mes]; last.swipe_info = [{ send_date: last.send_date, gen_started: last.gen_started, gen_finished: last.gen_finished, extra: structuredClone(last.extra || {}) }]; last.swipe_id = 0; }
        await this.settleSwipe();
        const mod = await loadStModule().catch(() => null);
        check();
        try { (mod as any)?.syncMesToSwipe?.(chat.length - 1); } catch { /* optional */ }
        last.swipe_id = last.swipes.length;
        await c.saveReply({ type: 'swipe', getMessage: req.text, reasoning });
      } else if (req.op === 'continue') {
        await c.saveReply({ type: 'appendFinal', getMessage: req.text });
      } else {
        await c.saveReply({ type: 'normal', getMessage: req.text, reasoning });
      }
      check();
      // Ensure the stamp landed (MESSAGE_RECEIVED hook) even if another listener replaced extra.
      const m = chat[chat.length - 1];
      if (m && !m.is_user) {
        m.extra = m.extra || {};
        m.extra[NS] = { mid: req.messageId, vid: req.variantId, commitId: req.commitId };
        this.syncSwipeExtra(m);
      }
    } finally {
      this.pendingStamp = null;
    }
    await this.save();
  }

  /** Wait (bounded) until ST's native swipe animation/revert has finished. */
  async settleSwipe(): Promise<void> {
    const c = ctx();
    for (let i = 0; i < 40; i++) {
      let st: unknown = 'none';
      try { st = c.swipe?.state?.(); } catch { /* ignore */ }
      if (!st || st === 'none' || st === 0) return;
      await new Promise((r) => setTimeout(r, 100));
    }
  }

  /** MESSAGE_RECEIVED (first listener): stamp identity before render/other extensions run. */
  stampReceived(messageId: number) {
    if (!this.pendingStamp?.current()) return;
    const m = ctx().chat?.[messageId];
    if (!m || m.is_user) return;
    m.extra = m.extra || {};
    m.extra[NS] = { mid: this.pendingStamp.messageId, vid: this.pendingStamp.variantId, commitId: this.pendingStamp.commitId };
  }

  /** The last reply out of the chat, as SillyTavern's own Regenerate does before it generates. */
  async removeLastReply(): Promise<unknown | null> {
    const c = ctx();
    const chat: any[] = c.chat;
    const last = chat[chat.length - 1];
    if (!last || last.is_user || last.is_system || typeof c.deleteLastMessage !== 'function') return null;
    const prior = { message: structuredClone(last) };
    await c.deleteLastMessage();
    return prior;
  }

  async restorePrior(op: OpType, prior: any): Promise<void> {
    const c = ctx();
    const mod = await loadStModule();
    const chat: any[] = c.chat;
    if (op === 'regenerate' && prior?.message) {
      const last = chat[chat.length - 1];
      const lastId = last?.extra?.[NS]?.mid;
      if (lastId && lastId === prior.message?.extra?.[NS]?.mid) return; // already present
      chat.push(prior.message);
      mod.addOneMessage(prior.message);
      await this.save();
    } else if (op === 'swipe' && prior && typeof prior.mesId === 'number') {
      const m = chat[prior.mesId];
      if (!m) return;
      if (typeof m.swipe_id === 'number' && m.swipe_id >= (m.swipes?.length ?? 0)) {
        m.swipe_id = prior.swipeId;
        if (mod.syncSwipeToMes) mod.syncSwipeToMes(prior.mesId, prior.swipeId);
        else { m.mes = m.swipes[prior.swipeId]; m.extra = structuredClone(m.swipe_info?.[prior.swipeId]?.extra || m.extra); }
        mod.addOneMessage(m, { type: 'swipe', forceId: prior.mesId, scroll: true });
        try { c.swipe?.refresh?.(); } catch { /* cosmetic */ }
        await this.save();
      }
    }
  }

  async settle(): Promise<void> { await this.settleSwipe(); }

  async loreEntries(): Promise<LoreEntry[]> {
    const c = ctx();
    let wi: any = {};
    const url = '/scripts/world-info.js';
    try { wi = await import(/* @vite-ignore */ url); } catch { /* older ST: global books unknown */ }
    const ch = c.characters?.[c.characterId];
    const avatar = String(ch?.avatar || '').trim();
    const stem = avatar.replace(/\.[^.]+$/, '');
    const chName = String(ch?.name || '').trim();
    const extra: string[] = [];
    const pushName = (list: string[], v: unknown) => { if (typeof v === 'string' && v.trim() && !list.includes(v.trim())) list.push(v.trim()); };
    for (const k of [avatar, stem]) {
      if (!k) continue;
      try { for (const n of wi.getCharaAuxWorlds?.(k) || []) pushName(extra, n); } catch { /* older ST */ }
    }
    for (const x of wi.world_info?.charLore || []) {
      const en = String(x?.name || '').trim();
      if (en && (en === avatar || (stem && en === stem) || (chName && en === chName))) {
        for (const n of x?.extraBooks || []) pushName(extra, n);
      }
    }
    const chatBooks: string[] = [];
    try { for (const n of wi.getChatWorldInfoNames?.(c.chatMetadata) || []) pushName(chatBooks, n); } catch { /* older ST */ }
    const rawChat = c.chatMetadata?.world_info;
    if (Array.isArray(rawChat)) for (const n of rawChat) pushName(chatBooks, n);
    else pushName(chatBooks, rawChat);
    const names = [...new Set<string>([...(wi.selected_world_info || []), ch?.data?.extensions?.world, ...extra, ...chatBooks, c.powerUserSettings?.persona_description_lorebook].filter(Boolean))];
    const load = c.loadWorldInfo || wi.loadWorldInfo;
    if (!load) return [];
    const out: LoreEntry[] = [];
    for (const book of names) {
      let d: any = null;
      try { d = await load(book); } catch { continue; }
      for (const e of Object.values<any>(d?.entries || {})) {
        out.push({
          book, uid: e.uid, title: String(e.comment || ''), keys: (e.key || []).map(String), secondary: (e.keysecondary || []).map(String),
          secondaryLogic: stLogic(e), constant: !!e.constant, disabled: !!e.disable,
          caseSensitive: e.caseSensitive ?? null, wholeWords: e.matchWholeWords ?? null, content: String(e.content || ''),
        });
      }
    }
    return out;
  }

  persona(): Persona {
    const opts = { ignoreSections: !!this.settings().ignorePersonaSections };
    const c = ctx();
    const name = String(c.name1 || '');
    const raw = String(c.powerUserSettings?.persona_description || '');
    const rawCore = personaLibraryCore(c.extensionSettings?.personaLibrarySections?.[(stModule as any)?.user_avatar], raw);
    const description = withNames(raw, name, String(c.name2 || '')), core = rawCore === null ? null : withNames(rawCore, name, String(c.name2 || ''));
    if (core === null) return { name, description };
    return opts?.ignoreSections ? { name, description: core, alt: description, source: 'persona_core' } : { name, description, alt: core };
  }

  now(): number { return Date.now(); }

  log(level: 'info' | 'warn' | 'error' | 'debug', msg: string, data?: unknown) {
    const f = level === 'error' ? console.error : level === 'warn' ? console.warn : level === 'debug' ? console.debug : console.log;
    f(`[CanonEngine] ${msg}`, data === undefined ? '' : data);
  }
}

// -------------------------------------------------------------------------------------------------
// Model port over ST's configured connection

/** Provider-reported token use of Canon Engine's own requests (story drafts carry the engine context,
 *  analysis calls carry a task tag); other extensions' requests are not counted. */
const usage: import('../../core').TokenUsage = { input: 0, output: 0, calls: 0, unreported: 0, storyInput: 0, storyOutput: 0, costUsd: 0, storyCostUsd: 0, costUnreported: 0, diem: 0, byTask: {} };
let usageTapped = false;
type FetchObserver = (url: string, init: RequestInit | undefined, res?: Response, err?: unknown) => void;
const fetchObservers = new Set<FetchObserver>();
// Luker normally handles a 409 by consuming a fresh integrity and reissuing the
// write. During a plugin-owned save that would authorize stale campaign data.
// This guard lives only for the awaited save of this exact file.
const guardedWrites = new Set<{ target: PinnedSaveTarget; refused: boolean; current: () => boolean }>();
function notifyFetch(url: string, init: RequestInit | undefined, res?: Response, err?: unknown) {
  for (const obs of [...fetchObservers]) {
    try { obs(url, init, res, err); } catch { /* observer errors must never break fetch */ }
  }
}
function observeFetch(obs: FetchObserver): () => void {
  tapUsage();
  fetchObservers.add(obs);
  return () => { fetchObservers.delete(obs); };
}
function isStreamUnsupported(text: string): boolean {
  return /stream|sse|text\/event-stream/i.test(text) &&
    /unsupported|not\s+(?:supported|allowed)|does\s+not\s+support|invalid|unknown|unrecognized|disallowed/i.test(text);
}

const EMPTY_CONTENT_ERR_RE = /no message generated|empty response|empty content/i;
const HTTP_OR_NETWORK_ERR_RE = /\b(?:http\s*[45]\d\d|[45]\d\d)\b|status\s*[45]\d\d|failed to fetch|networkerror|network error|fetch failed|econnreset|etimedout|socket hang up|enotfound|econnrefused/i;

function isEmptyContentError(err: unknown): boolean {
  const e = err as { message?: unknown; cause?: { message?: unknown } } | null | undefined;
  const parts: string[] = [];
  if (typeof e?.message === 'string' && e.message) parts.push(e.message);
  if (typeof e?.cause?.message === 'string' && e.cause.message) parts.push(e.cause.message);
  const msg = parts.length ? parts.join(' ') : String(err ?? '');
  return EMPTY_CONTENT_ERR_RE.test(msg) && !HTTP_OR_NETWORK_ERR_RE.test(msg) && !isTransient(msg);
}

function extractRequestMessagesText(reqBody: any): string | null {
  if (!reqBody || typeof reqBody !== 'object' || !Array.isArray(reqBody.messages)) return null;
  const msgTexts: string[] = [];
  for (const m of reqBody.messages) {
    if (!m || typeof m !== 'object') continue;
    if (typeof m.content === 'string') {
      msgTexts.push(m.content);
    } else if (Array.isArray(m.content)) {
      let acc = '';
      for (const p of m.content) {
        if (typeof p === 'string') acc += p;
        else if (p && typeof p === 'object') {
          if (typeof p.text === 'string') acc += p.text;
          else if (p.text && typeof p.text === 'object' && typeof p.text.value === 'string') acc += p.text.value;
          else if (typeof p.content === 'string') acc += p.content;
        }
      }
      if (acc) msgTexts.push(acc);
    } else if (Array.isArray(m.parts)) {
      let acc = '';
      for (const p of m.parts) {
        if (typeof p === 'string') acc += p;
        else if (p && typeof p === 'object' && typeof p.text === 'string') acc += p.text;
      }
      if (acc) msgTexts.push(acc);
    }
  }
  return msgTexts.join('\n');
}

/** The request's cost as the provider reports it in the response, in USD (null when it reports none). */
import {costOf,deepseekCost,isDeepSeekOfficial} from './inference-cost';
export {costOf,deepseekCost,isDeepSeekOfficial,deepseekPeak} from './inference-cost';
/** Request body for streaming a non-streamed Canon request to a custom (OpenAI-compatible) endpoint, or null. */
export function streamedBody(body: string): string | null {
  let b: any;
  try { b = JSON.parse(body); } catch { return null; }
  if (b?.stream !== false || b.chat_completion_source !== 'custom') return null;
  // The usage chunk is opt-in for streams; ST forwards "Include Body Parameters" (YAML) to the provider.
  const yaml = String(b.custom_include_body || '');
  const t = yaml.trim();
  if (!/stream_options/.test(yaml) && !t.startsWith('{') && !t.startsWith('-')) b.custom_include_body = (t ? yaml.replace(/\s*$/, '\n') : '') + 'stream_options:\n  include_usage: true';
  b.stream = true;
  return JSON.stringify(b);
}

/** No data at all from the provider for this long ends a streamed request (see tapUsage). */
export const STREAM_STALL_MS = 300000;

class StreamStall extends Error {}
/** Set when the story draft's stream stalled (SillyTavern's quiet generation may swallow the fetch error). */
let lastDraftStall: string | null = null;

function stallError(ms: number, what: string) {
  return new StreamStall(`the provider sent nothing for ${Math.round(ms / 1000)}s (${what}); the connection stalled, so 世界织机 stopped waiting. Check the provider's status or request log; try again.`);
}

/** Resolve p, or abort and reject when it takes longer than ms. */
async function withStall<T>(p: Promise<T>, ctrl: AbortController, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  // reject first: aborting also rejects the pending read
  const t = new Promise<never>((_, rej) => { timer = setTimeout(() => { rej(stallError(ms, what)); ctrl.abort(); }, ms); });
  try { return await Promise.race([p, t]); } finally { clearTimeout(timer); }
}

/** Read a streamed body to the end; any bytes (tokens or keep-alive comments) reset the stall timer. */
export async function readStream(r: Response, ctrl: AbortController, ms: number): Promise<string> {
  if (!r.body) return r.text();
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let text = '';
  for (;;) {
    const { done, value } = await withStall(reader.read(), ctrl, ms, 'in the middle of the reply');
    if (done) break;
    text += dec.decode(value, { stream: true });
  }
  return text + dec.decode();
}

function tapUsage() {
  if (usageTapped || typeof window === 'undefined' || typeof window.fetch !== 'function') return;
  usageTapped = true;
  const orig = window.fetch.bind(window);
  window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    let res: Response | null = null;
    const url0 = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const guarded = guardedWrites.size
      ? [...guardedWrites].find(g => chatWritePath(url0, init, g.target)) : undefined;
    if (guarded && (guarded.refused || !guarded.current())) throw Error('保存目标或写入权限已变化，禁止再次提交。');
    const body0 = typeof init?.body === 'string' ? init.body : '';
    const tracked = /\/api\/backends\/(chat|text)-completions\/generate/.test(url0) && (body0.includes('[CANON ENGINE CONTEXT') || body0.includes('[CANON_ENGINE_TASK:'));
    // A duration follow-up contains two task tags. The active dispatch owns the
    // request budget, retry guard, usage and diagnostics, not its parent analysis.
    const active = gen.raw?.task;
    const task = active && body0.includes('[CANON_ENGINE_TASK:' + active + ']') ? active
      : /\[CANON_ENGINE_TASK:([A-Za-z_]+)\]/.exec(body0)?.[1] || 'draft';
    const owner = tracked ? task === 'draft' ? gen.draft : gen.raw : null;
    const scope = owner?.scope;
    const signal = owner?.signal;
    const backup = task !== 'draft' && !!gen.raw?.backup;
    const pilot = tracked && task === gen.raw?.pilot?.task ? gen.raw.pilot : undefined;
    if (pilot) {
      // Some host profiles have their own retry loop. Spend the permit before
      // any asynchronous work, and rearm only after a proven tool rejection.
      if (!pilot.available) throw Object.assign(Error('已阻止重复发送，请先核对服务商用量。'),{skipRetry:true});
      pilot.available = false;
    }
    if (signal) {
      const other = init?.signal;
      const merged = other && other !== signal && typeof AbortSignal.any === 'function'
        ? AbortSignal.any([signal, other]) : signal;
      init = { ...init, signal: merged };
    }
    let receipt: Awaited<ReturnType<typeof beginRequest>> | undefined;
    const before = async () => {
      if (init?.signal?.aborted || (scope && !scope.current())) throw Error('请求已取消或聊天变化，未发送。');
      if (scope) receipt = await beginRequest(scope, task, backup);
      if (init?.signal?.aborted || (scope && !scope.current())) {
        receipt?.('stopped');
        throw Error('请求已取消或聊天变化，未发送。');
      }
    };
    const observe = () => {
      if (!tracked || !gen.observeCall) return;
      try {
        const model = JSON.parse(body0)?.model;
        return gen.observeCall(task,typeof model==='string'?model:undefined);
      } catch { return; }
    };
    if (tracked) await before();
    let complete = observe();
    // Canon's requests are not streamed to ST (drafts are private), but a long non-streamed request
    // sits silent until the whole reply exists, and provider gateways close it (live finding: a
    // reasoning model behind a custom endpoint answered "504 Gateway Timeout" after ~90s). Stream it
    // to the provider so tokens keep the connection alive, then hand ST one ordinary completion.
    const sb = !pilot && url0.includes('/api/backends/chat-completions/generate') && (body0.includes('[CANON ENGINE CONTEXT') || body0.includes('[CANON_ENGINE_TASK:')) ? streamedBody(body0) : null;
    if (sb) {
      // A stream that goes silent without closing would otherwise be waited on until the reply timeout
      // (live: 33 minutes with no reply and no error). Thinking models keep sending tokens, so total
      // silence for this long means the connection is dead.
      const ctrl = new AbortController();
      const outer = init?.signal;
      if (outer?.aborted) ctrl.abort(); else outer?.addEventListener('abort', () => ctrl.abort(), { once: true });
      const stallMs = Number((globalThis as any).__canonStreamStallMs) || STREAM_STALL_MS;
      try {
        const r = await withStall(orig(input, { ...init, body: sb, signal: ctrl.signal }), ctrl, stallMs, 'waiting for the provider to start the reply');
        if (r.ok) {
          const text = await readStream(r, ctrl, stallMs);
          const done = sseToCompletion(text);
          // A clean EOF can still be a broken stream. Never turn partial chat
          // deltas into a second, billable format-repair request.
          if (/^data:\s*.*"delta"\s*:/m.test(text) && !/^data:\s*\[DONE\]/m.test(text)
            && !done?.choices?.[0]?.finish_reason && !/"type"\s*:\s*"(?:message_stop|response\.completed)"/.test(text)) {
            throw new StreamStall('流式响应提前中断，结果未知，可能已计费。已停止自动重发。');
          }
          res = done ? new Response(JSON.stringify(done), { status: 200, headers: { 'Content-Type': 'application/json' } }) : new Response(text, { status: r.status, statusText: r.statusText, headers: r.headers });
        } else if (r.status === 400) {
          // Only fall back to non-streamed when the provider explicitly rejects streaming parameters before readStream.
          const errText = await r.clone().text().catch(() => '');
          if (isStreamUnsupported(errText)) {
            receipt?.('rejected');
            complete?.({error:'HTTP 400 · 转普通请求'});
          }
          else res = r;
        } else {
          res = r;
        }
      } catch (e) {
        receipt?.(signal?.aborted ? 'aborted' : 'unknown');
        complete?.({error:e instanceof StreamStall?'流式响应超时':ctrl.signal.aborted?'请求中止':'流式请求失败'});
        if (e instanceof StreamStall && body0.includes('[CANON ENGINE CONTEXT') && !body0.includes('[CANON_ENGINE_TASK:')) lastDraftStall = e.message;
        notifyFetch(url0, init, undefined, e);
        throw e;
      }
      if (!res) {
        if (task !== 'draft') gen.raw?.claimExtra?.();
        await before();
        complete = observe();
      }
    }
    const startedAt = new Date();
    if (!res) {
      try { res = await orig(input, init); }
      catch (err) { receipt?.(signal?.aborted ? 'aborted' : 'unknown'); complete?.({error:init?.signal?.aborted?'请求中止':'网络请求失败'}); notifyFetch(url0, init, undefined, err); throw err; }
    }
    try {
      const body = body0;
      if (tracked) {
        usage.calls++;
        const resp = res;
        if (!resp.ok) receipt?.(([400,401,403,429].includes(resp.status) || (pilot && resp.status===422)) ? 'rejected' : 'unknown');
        const ct = resp.headers?.get?.('content-type') || '';
        resp.clone().text().then((raw) => {
          const d = parseResponsePayload(raw, ct);
          if (!d || typeof d !== 'object') throw new Error('unparseable');
          receipt?.(signal?.aborted ? 'aborted' : d.error ? 'unknown' : 'returned');
          const u = d.usage;
          const nu = extractUsage(d);
          const inp = nu.input, out = nu.output;
          const story = !body.includes('[CANON_ENGINE_TASK:');
          const i = inp ?? 0, o = out ?? 0;
          if (inp !== undefined || out !== undefined) { usage.input += i; usage.output += o; if (story) { usage.storyInput! += i; usage.storyOutput! += o; } } else usage.unreported++;
          const c = costOf(d);
          const estimated=c.usd===null;
          if (c.usd === null) {
            let b: any = null;
            try { b = JSON.parse(body); } catch { /* not JSON */ }
            if (isDeepSeekOfficial(b)) c.usd = deepseekCost(String(nu.model || b?.model || ''), u, startedAt);
          }
          if (c.usd !== null) { usage.costUsd! += c.usd; if (story) usage.storyCostUsd! += c.usd; } else usage.costUnreported!++;
          usage.diem! += c.diem;
          // per task, with the part of the input the provider's prompt cache served (OpenAI, DeepSeek, Claude, Gemini, Responses)
          const tu = (usage.byTask![task] ||= { calls: 0, input: 0, cached: 0, output: 0, usd: 0 });
          tu.calls++; tu.input += i; tu.output += o; tu.usd += c.usd ?? 0;
          const cached = nu.cached;
          tu.cached += cached ?? 0;
          complete?.({model:nu.model,input:inp,output:out,cached,usd:c.usd??undefined,estimated,
            error:!resp?.ok?'HTTP '+resp?.status:d?.error?'服务商返回错误':undefined});
        }).catch(() => { receipt?.('unknown'); usage.unreported++; usage.costUnreported!++; complete?.({error:resp?.ok?'响应无法解析':'HTTP '+resp?.status}); });
      }
    } catch { receipt?.('unknown'); complete?.({error:'无法读取响应统计'}); }
    notifyFetch(url0, init, res);
    if (guarded && (res.status === 409 || res.status === 412)) {
      guarded.refused = true;
      throw Error('本次保存发生版本冲突，已停止宿主自动重试。');
    }
    return res;
  }) as typeof fetch;
}

/** An analysis answer that is a refusal rather than the JSON every task asks for: no JSON object or list at all. */
export const looksRefused = (out: string) => !/[{[]/.test(out);

export class StModel implements ModelPort {
  onReplyReview?: (summary: ReplyCallReview) => void;
  constructor() { tapUsage(); }
  lastDraftInfo() { return gen.lastDraftInfo; }
  lastDraftVoiceCandidates() { return [...gen.lastDraftVoiceCandidates]; }
  takeUsage() { const u: import('../../core').TokenUsage = { ...usage, ...(this.backupUses.length ? { backup: this.backupUses.splice(0) } : {}) }; usage.input = usage.output = usage.calls = usage.unreported = usage.storyInput = usage.storyOutput = usage.costUsd = usage.storyCostUsd = usage.costUnreported = usage.diem = 0; usage.byTask = {}; return u; }
  private queue: Promise<unknown> = Promise.resolve();
  horaePresent = false;
  /** Read at call time so the drawer setting applies immediately. */
  taskTemperature: () => number = () => 0.2;
  /** Connection profile for internal analysis tasks ('' = the chat's own connection). Story drafts never use it. */
  taskProfileId: () => string = () => '';
  /** Extra body parameters (YAML) for profile requests; overrides what the active chat settings would add. */
  taskExtraBody: () => string = () => '';
  /** Backup connection profile ('' = none): takes over one analysis task when the main connection blocks it,
   *  refuses it (an answer with no JSON at all) or returns nothing. Its own extra body parameters. */
  taskBackupProfileId: () => string = () => '';
  taskBackupExtraBody: () => string = () => '';
  /** Connection profile for 角色盘算 (the mind task; '' = the analysis connection). Its own preset's body parameters. */
  mindProfileId: () => string = () => '';
  /** Connection profile for 装束与随身物追踪 (the gear task; '' = the analysis connection), plus optional extra body. */
  gearProfileId: () => string = () => '';
  gearExtraBody: () => string = () => '';
  /** Master switch for gear, mind and all opt-in result tools. */
  taskToolSubmit: () => boolean = () => true;
  taskToolPilot: () => boolean = () => false;
  taskToolTurn: () => boolean = () => false;
  taskToolPersona: () => boolean = () => false;
  taskToolWorld: () => boolean = () => false;
  taskToolReactions: () => boolean = () => false;
  taskToolImpact: () => boolean = () => false;
  taskToolPlan: () => boolean = () => false;
  taskToolTimeline: () => boolean = () => false;
  taskToolLiving: () => boolean = () => false;
  taskToolCopilot: () => boolean = () => false;
  taskToolCombat: () => boolean = () => false;
  copilotProfileId: () => string = () => '';
  /** Optional custom pre-prompt injected into background tasks (never applied to story drafts). */
  taskPrePrompt?: () => TaskPrePromptSettings | null | undefined;
  /** Optional zero-style-intrusion living impulse mode ('compliant' default off; 'natural' experimental). */
  livingMode: () => LivingMode = () => 'compliant';
  livingOocKeyword: () => string = () => 'OOC';
  livingRerollSalt: () => number = () => 0;
  /** Tasks the backup answered since the last takeUsage(), with why. */
  private backupUses: string[] = [];

  /** Human-readable name of the connection internal tasks use (for error messages). */
  describeTaskConnection(): string {
    const id = this.taskProfileId();
    const backup = this.taskBackupProfileId() ? ` (backup: ${this.profileLabel(this.taskBackupProfileId(), 'backup profile')})` : '';
    if (!id) {
      const cs = (ctx().chatCompletionSettings || {}) as Record<string, unknown>;
      return `the chat's own connection (${cs.custom_model || cs.openai_model || 'current model'})${backup}`;
    }
    return this.profileLabel(id, 'analysis profile') + backup;
  }

  private profileLabel(id: string, what: string): string {
    try { const p = (ctx() as any).ConnectionManagerRequestService.getProfile(id); return `${what} "${p.name}" (${p.model || 'model not set'})`; } catch { return `a missing ${what}`; }
  }

  private pilotEnabled(task:PilotTask) {
    return this.taskToolSubmit()!==false && this[PILOT_TASKS[task].setting]()===true;
  }

  // Pin the relevant settings across a multi-call operation. Keep each public
  // callback so offline adapters and the core do not depend on host settings.
  private capturePilot(task:PilotTask,message:string) {
    if(!this.pilotEnabled(task))return;
    const config=this.pilotConfig(task);
    return ()=>{ if(config!==this.pilotConfig(task))throw Error(message); };
  }
  capturePersonaRead(){ return this.capturePilot('profile','分析设置已改变，已停止读取人设。请核对设置后再试。'); }
  captureWorldRead(){ return this.capturePilot('world_check','人设或分析设置已改变，本次世界资料核对已停止。'); }
  captureReactionRead(){ return this.capturePilot('integrate','人设或分析设置已改变，已停止本次反应和期限分析。'); }
  captureImpactRead(){ return this.capturePilot('impact','人设或分析连接设置已改变，本次影响评估未生效。'); }
  capturePlanRead(){ return this.capturePilot('plan','人设或分析连接设置已改变，本次计划生成未生效。'); }
  captureTimelineRead(){ return this.capturePilot('adjudicate','人设或分析设置已改变，本次幕后事件与时间跳跃未生效。'); }
  captureLivingRead(){ return this.capturePilot('living_world','人设或分析设置已改变，本次场外人物与世界动态未生效。'); }
  captureCopilotRead(){ return this.capturePilot('copilot','人设或分析设置已改变，本次协助更正未生效。'); }
  captureCombatRead(){ return this.capturePilot('combat','人设或分析设置已改变，本次战斗识别与裁定未生效。'); }

  // Compare locally only. Neither preset text nor connection details are recorded.
  private pilotProfile(task:PilotTask) {
    return (task==='copilot' && this.copilotProfileId()) || this.taskProfileId();
  }

  private pilotUsesPersona(task:PilotTask) {
    const setting=PILOT_TASKS[task].setting;
    return setting!=='taskToolPilot' && setting!=='taskToolTurn';
  }

  private pilotConfig(task:PilotTask){
    const c=ctx(),id=this.pilotProfile(task),cs=c.chatCompletionSettings;
    let profile;
    if(id){
      try { profile=c.ConnectionManagerRequestService?.getProfile?.(id); } catch { /* handled below */ }
      if(!profile)throw Error('连接配置已变，请重新选择分析连接。');
    }
    return JSON.stringify([id,profile?.mode,profile?.model,profile?.api,profile?.preset,
      c.mainApi,cs?.chat_completion_source,cs?.custom_model,cs?.openai_model,cs?.preset_settings_openai,
      c.extensionSettings?.connectionManager?.selectedProfile, cs?.custom_url, profile?.['api-url'],
      this.pilotUsesPersona(task) ? [c.name1, c.powerUserSettings?.persona_description] : null,
      this.taskPrePrompt?.(),this.taskExtraBody(),this.taskTemperature(),this.taskToolSubmit(),this[PILOT_TASKS[task].setting]()]);
  }

  private async pilot(task:PilotTask,msgs:ChatMsg[],budget:number,signal:AbortSignal|undefined,
    current:()=>void,claimExtra:()=>void){
    const c=ctx(),id=this.pilotProfile(task),extra=this.taskExtraBody(),original=gen.raw?.messages;
    const plain=async()=>{
      current();
      if(gen.raw&&original)gen.raw.messages=original;
      const out=await this.complete(msgs,budget,signal,id,extra,task,()=>{throw Error('已停止重复请求。');});
      current();
      return decodePilot(out,task);
    };
    if(!profileSupportsNativeTools(c,id))return plain();
    const guided=applyTaskToolGuidance(task,msgs);
    if(gen.raw)gen.raw.messages=guided.map(m=>({...m}));
    // Some hosts throw away the HTTP status when they rethrow a model error.
    // Observe only this submission's response, never a concurrent or unrelated call.
    let rejected:Promise<ReturnType<typeof pilotFailure>>|undefined;
    const stop=observeFetch((url,init,res)=>{
      if(!res||res.ok||!url.includes('/api/backends/chat-completions/generate')||
        typeof init?.body!=='string'||!init.body.includes('[CANON_ENGINE_TASK:'+task+']')||
        !init.body.includes('[TOOL SUBMISSION]'))return;
      rejected=res.clone().text().then(body=>{
        let value:unknown;
        try{value=JSON.parse(body);}catch{value=body;}
        return pilotFailure(value,res.status);
      }).catch(()=>pilotFailure('',res.status));
    });
    let raw:unknown,problem:ReturnType<typeof pilotFailure>|undefined;
    try{
      current();
      try{
        const request=id?c.ConnectionManagerRequestService.sendRequest(id,guided,budget,
          {stream:false,signal:signal??null,extractData:false,includePreset:true},
          buildTaskToolOverrides(task,{temperature:this.taskTemperature(),extraBody:extra})):
          c.generateTaskSenders.sendOpenAIRequest('quiet',guided,signal,{
            responseLength:budget,requestScope:'extension_internal',replaceTools:true,
            tools:[buildTaskSubmitTool(task)],allowStreamingForQuiet:false,functionCallMode:'native',
            onPreparedRequest:singlePreparation(signal,TOOL_SUBMIT_NAMES[task]),
          });
        raw=signal?await untilAbort(signal,request):await request;
        if(extractProviderErrorMessage(raw))problem=pilotFailure(raw);
      }catch(e){problem=pilotFailure(e);}
      if(rejected&&!signal?.aborted)problem=signal?await untilAbort(signal,rejected):await rejected;
    }finally{stop();}
    current();
    if(!problem)return decodePilot(raw,task);
    if(!problem.reject)throw problem.error;
    claimExtra();
    if(gen.raw?.pilot)gen.raw.pilot.available=true;
    gen.observeRetry?.(task,false,'服务商明确拒绝工具参数，改用普通文字一次。','tool_fallback');
    return plain();
  }

  private async complete(
    msgs: ChatMsg[],
    budget: number,
    signal?: AbortSignal,
    profileId = this.taskProfileId(),
    extraBody = this.taskExtraBody(),
    task?: TaskName,
    claimExtra?: () => void,
  ): Promise<string> {
    const c = ctx();
    const taskTag = task === 'ends' ? '[CANON_ENGINE_TASK:ends]' : /\[CANON_ENGINE_TASK:[A-Za-z_]+\]/.exec(String(msgs[0]?.content ?? ''))?.[0] || '';
    const lastContent = String(msgs[msgs.length - 1]?.content ?? '').trim();
    const anchorHead = lastContent.slice(0, 80).trim();
    const anchorTail = lastContent.slice(-80).trim();
    const keepKeys = task === 'combat' ? new Set(['reasoning']) : undefined;
    let capturedPayload: Promise<unknown> | null = null;
    const stopObserve = observeFetch((url, init, res) => {
      // Gate 1: OK response from chat-completions endpoint
      if (!res || !res.ok || !url.includes('/api/backends/chat-completions/generate')) return;
      // Gate 2: string body excluding story draft context
      if (typeof init?.body !== 'string' || init.body.includes('[CANON ENGINE CONTEXT')) return;
      // Gate 3: exact task tag gate (excludes live-recall, drafts, workshop-model, Horae)
      if (taskTag && !init.body.includes(taskTag)) return;
      if (!taskTag && !anchorHead && !anchorTail) return;
      // Gate 4: payload anchor gate against parsed reqBody.messages text
      let reqBody: any;
      try { reqBody = JSON.parse(init.body); } catch { return; }
      const combinedText = extractRequestMessagesText(reqBody);
      if (combinedText === null) return;
      if (anchorHead && !combinedText.includes(anchorHead)) return;
      if (anchorTail && !combinedText.includes(anchorTail)) return;
      const ct = res.headers?.get?.('content-type') || '';
      try {
        capturedPayload = res
          .clone()
          .text()
          .then((raw) => parseResponsePayload(raw, ct))
          .catch(() => null);
      } catch { /* ignore clone failures */ }
    });
    // A host may return valid-looking text even when the original response was
    // flagged as incomplete. Keep that check on the plain fallback as well.
    const checkPlain = async (value?:unknown) => {
      if(!gen.raw?.pilot)return;
      if(extractProviderErrorMessage(value))throw pilotFailure(value).error;
      const payload=capturedPayload?(signal?await untilAbort(signal,capturedPayload):await capturedPayload):value;
      const stop=replyStop(payload);
      if(stop)throw Error(stop+'，可能已计费。已停止重发。');
      if(extractProviderErrorMessage(payload))throw pilotFailure(payload).error;
    };
    let attemptedRecovery = false;
    const recoverFromCaptured = async (): Promise<string | null> => {
      if (attemptedRecovery || !capturedPayload || signal?.aborted) return null;
      attemptedRecovery = true;
      const payload = await capturedPayload;
      if (!payload) return null;
      await checkPlain(payload);
      return unpackJsonTaskReply(payload, keepKeys ? { keepKeys } : undefined);
    };
    let sent = false;
    const beforeSend = () => {
      if (signal?.aborted) throw new Error('aborted');
      if (sent) claimExtra?.();
      sent = true;
      capturedPayload = null;
      attemptedRecovery = false;
    };
    const unsupportedTool = (e: unknown) => {
      const msg = typeof e === 'string' ? e : (e as Error)?.message ?? '';
      return !isTransient(msg) && !/\b(?:401|403|408)\b|timed? ?out|aborted|disconnected/i.test(msg)
        && isToolParamUnsupportedError(e);
    };
    const canToolSubmit = this.taskToolSubmit() !== false && isToolSubmitTask(task);
    const prevRawMsgs = gen.raw ? gen.raw.messages : null;
    try {
      if (profileId) {
        const svc = (c as any).ConnectionManagerRequestService;
        if (!svc) throw new Error('the analysis connection profile needs the SillyTavern Connection Manager (Connection Profiles), which is not available');
        let profile: any;
        try { profile = svc.getProfile(profileId); } catch { throw new Error('the connection profile chosen for 世界织机 analysis no longer exists; pick another one in the 世界织机 settings'); }
        const extra = extraBody.trim();
        const sendPlainProfile = async (): Promise<string> => {
          if (gen.raw && prevRawMsgs) gen.raw.messages = prevRawMsgs;
          beforeSend();
          const request = svc.sendRequest(profileId, msgs, budget, { stream: false, signal: signal || null, extractData: true, includePreset: true }, { temperature: this.taskTemperature(), ...(extra ? { custom_include_body: extra } : {}) });
          const res = signal&&gen.raw?.pilot?await untilAbort(signal,request):await request;
          if(gen.raw?.pilot)await checkPlain(res);
          const out = String((res as { content?: string })?.content ?? '').trim();
          if (stripInlineThinking(out).text.trim()) return out;
          const recovered = await recoverFromCaptured();
          if (recovered !== null) return recovered;
          if (out) return out;
          throw new Error('No message generated');
        };
        try {
          // SillyTavern builds profile requests from the ACTIVE chat settings overlaid with the profile's
          // preset, so "Include Body Parameters" (e.g. Venice's disable_thinking) would otherwise come
          // from the story connection. taskExtraBody pins them for analysis requests.
          if (canToolSubmit && profileSupportsNativeTools(c, profileId)) {
            const toolMsgs = applyTaskToolGuidance(task, msgs);
            if (gen.raw) gen.raw.messages = toolMsgs.map((m) => ({ ...m }));
            const overrides = buildTaskToolOverrides(task, { temperature: this.taskTemperature(), extraBody: extra });
            try {
              beforeSend();
              const rawRes = await svc.sendRequest(profileId, toolMsgs, budget, { stream: false, signal: signal || null, extractData: false, includePreset: true }, overrides);
              const payloadErr = extractProviderErrorMessage(rawRes);
              if (payloadErr) {
                if (!signal?.aborted && unsupportedTool(payloadErr)) {
                  return sendPlainProfile();
                }
                throw new Error(payloadErr);
              }
              const unpacked = unpackTaskToolResponse(rawRes, task);
              if (unpacked.text) {
                if (!signal?.aborted && isObjectObjectCorrupted(unpacked.text)) {
                  return sendPlainProfile();
                }
                return unpacked.text;
              }
              const recovered = await recoverFromCaptured();
              if (recovered !== null) {
                if (!signal?.aborted && isObjectObjectCorrupted(recovered)) {
                  return sendPlainProfile();
                }
                return recovered;
              }
              throw new Error('No message generated');
            } catch (toolErr) {
              if (!signal?.aborted && unsupportedTool(toolErr)) {
                return sendPlainProfile();
              }
              throw toolErr;
            }
          }
          return await sendPlainProfile();
        } catch (e) {
          if (!signal?.aborted && isEmptyContentError(e) && capturedPayload) {
            const recovered = await recoverFromCaptured();
            if (recovered !== null) return recovered;
          }
          const err = e as Error & { cause?: Error };
          if (/No message generated/.test(err.message)) throw err;
          throw new Error(`analysis profile "${profile?.name || profileId}": ${err.cause?.message || err.message}`);
        }
      }
      // Same connection as the chat: prefer native tool-submit sender for sensitive tasks when available, else generateRaw.
      if (canToolSubmit && profileSupportsNativeTools(c, '')) {
        const toolMsgs = applyTaskToolGuidance(task, msgs);
        if (gen.raw) gen.raw.messages = toolMsgs.map((m) => ({ ...m }));
        try {
          beforeSend();
          const rawRes = await c.generateTaskSenders.sendOpenAIRequest('quiet', toolMsgs, signal, {
            responseLength: budget,
            requestScope: 'extension_internal',
            replaceTools: true,
            tools: [buildTaskSubmitTool(task)],
            allowStreamingForQuiet: false,
            functionCallMode: 'native',
          });
          const payloadErr = extractProviderErrorMessage(rawRes);
          if (payloadErr) {
            if (!signal?.aborted && unsupportedTool(payloadErr)) {
              // Seamless plain-JSON fallback below
            } else {
              throw new Error(payloadErr);
            }
          } else {
            const unpacked = unpackTaskToolResponse(rawRes, task);
            if (unpacked.text) {
              if (!signal?.aborted && isObjectObjectCorrupted(unpacked.text)) {
                // Third-party toolCallFormatter corrupted nested args: seamlessly retry plain JSON via generateRaw below
              } else {
                return unpacked.text;
              }
            } else {
              const recovered = await recoverFromCaptured();
              if (recovered !== null && !isObjectObjectCorrupted(recovered)) return recovered;
              if (recovered === null) throw new Error('No message generated');
            }
          }
        } catch (toolErr) {
          if (signal?.aborted || !unsupportedTool(toolErr)) {
            if (!signal?.aborted && isEmptyContentError(toolErr) && capturedPayload) {
              const recovered = await recoverFromCaptured();
              if (recovered !== null) return recovered;
            }
            throw toolErr;
          }
        }
      }
      if (gen.raw && prevRawMsgs) gen.raw.messages = prevRawMsgs;
      const cs = c.chatCompletionSettings as Record<string, unknown> | undefined;
      const savedTemp = cs?.temp_openai;
      if (cs && savedTemp !== undefined) cs.temp_openai = Math.min(Number(savedTemp), this.taskTemperature());
      try {
        beforeSend();
        const request = c.generateRaw({ prompt: msgs, responseLength: budget, trimNames: false, ...(gen.raw?.pilot?{signal}:{}) });
        const out = String((signal&&gen.raw?.pilot?await untilAbort(signal,request):await request) ?? '');
        if(gen.raw?.pilot)await checkPlain();
        if (stripInlineThinking(out).text.trim()) return out;
        const recovered = await recoverFromCaptured();
        if (recovered !== null) return recovered;
        return out;
      } catch (e) {
        if (!signal?.aborted && isEmptyContentError(e) && capturedPayload) {
          const recovered = await recoverFromCaptured();
          if (recovered !== null) return recovered;
        }
        throw e;
      } finally {
        if (cs && savedTemp !== undefined) cs.temp_openai = savedTemp;
      }
    } finally {
      if (gen.raw && prevRawMsgs) gen.raw.messages = prevRawMsgs;
      stopObserve();
    }
  }

  private serialize<T>(fn: () => Promise<T>): Promise<T> {
    const p = this.queue.then(fn, fn);
    this.queue = p.catch(() => undefined);
    return p;
  }

  /** Calls go out one at a time (serialize): a call's time limit counts from when it is sent (onStart). */
  readonly reportsStart = true;
  runTask(task: TaskName, messages: ChatMsg[], opts: { signal?: AbortSignal; maxTokens?: number; onStart?: () => void; claimExtra?: () => void; onSingleReply?:()=>void }): Promise<string> {
    const scope = gen.requestScope?.();
    const pilot = isPilotTask(task) && this.pilotEnabled(task) ? task : undefined;
    if (pilot) opts.onSingleReply?.();
    const config = pilot ? this.pilotConfig(pilot) : '';
    return this.serialize(async () => {
      if (scope && !scope.current()) throw Error('聊天或写入权已变化，未发送分析请求。');
      if (opts.signal?.aborted) throw new Error('aborted');
      opts.onStart?.();
      const c = ctx();
      const baseMsgs = applyTaskPrePrompt(task, messages, this.taskPrePrompt?.()) as ChatMsg[];
      observePrompt(task, baseMsgs);
      const msgs = baseMsgs.map((m) => ({ ...m }));
      // Horae fork convention: skip its context injection / vector recall for this internal request.
      if (this.horaePresent && msgs.length) msgs[0].content += `\n[HORAE_INTERNAL:NO_CONTEXT_INJECTION:canon]\n[HORAE_INTERNAL:NO_VECTOR_RECALL:canon]`;
      const token = newId('raw');
      let remaining = 2;
      const claimExtra = () => {
        if (opts.signal?.aborted) throw Error('aborted');
        if (opts.claimExtra) opts.claimExtra();
        else if (remaining-- <= 0) throw Error('已达到单任务请求上限，已停止重发。');
      };
      gen.raw = { token, task, scope, signal: opts.signal, claimExtra, pilot:pilot?{task:pilot,available:true}:undefined, messages: baseMsgs.map((m) => ({ ...m })) };
      // generateRaw has no signal parameter; ST aborts raw generations on GENERATION_STOPPED.
      const stopRaw = () => { if (!(pilot?this.pilotProfile(pilot):this.taskProfileId())) try { (c as any).eventSource?.emit((c as any).eventTypes?.GENERATION_STOPPED ?? 'generation_stopped'); } catch { /* ignore */ } };
      opts.signal?.addEventListener('abort', stopRaw, { once: true });
      try {
        const budget = opts.maxTokens || 4096;
        if (pilot) {
          const current=()=>{
            if(opts.signal?.aborted||gen.raw?.token!==token||scope&&!scope.current())throw Error('请求已取消或聊天变化。');
            if(this.pilotConfig(pilot)!==config)throw Error('连接配置已变或预设已切换，已停止处理。');
          };
          return await this.pilot(pilot,msgs,budget,opts.signal,current,claimExtra);
        }
        const own = task === 'mind' ? this.mindProfileId() : task === 'gear' ? this.gearProfileId() : task === 'copilot' ? this.copilotProfileId() : '';
        const ownExtra = task === 'gear' ? this.gearExtraBody() : '';
        const effectiveMainId = own || this.taskProfileId();
        const backupId = this.taskBackupProfileId();
        const hasBackup = !!backupId && backupId !== effectiveMainId;
        // Internal analysis runs near-deterministically (taskTemperature): at a story temperature
        // such as 1.0, models drift and emit broken or truncated JSON.
        let why: string;
        try {
          const out = await this.complete(msgs, budget, opts.signal, own || undefined, own ? ownExtra : undefined, task, claimExtra);
          if (opts.signal?.aborted) throw Error('aborted');
          if (!stripInlineThinking(out).text.trim()) throw Error('No message generated');
          if (!hasBackup || !looksRefused(out) || !/(?:I (?:can(?:not|'t)|am unable)|抱歉|无法(?:帮助|处理)|不能提供)/i.test(out)) return out;
          why = '模型明确拒答';
        } catch (e) {
          const msg = (e as Error).message;
          if (isEmptyContentError(e)) throw Error('No message generated · 分析结果为空，可能已计费，未自动重发。');
          // Do not replay arbitrary errors on another provider. Only use an
          // explicitly configured fallback for a definite refusal, never HTTP failures.
          if (!hasBackup || opts.signal?.aborted || !/Content Exists Risk/i.test(msg)
            || isTransient(msg) || /\b[45]\d\d\b|timed? ?out|abort|disconnect/i.test(msg)) throw e;
          why = '模型明确拒答';
        }
        claimExtra();
        if (gen.raw) gen.raw.backup = true;
        gen.observeRetry?.(task,true,why);
        this.backupUses.push(task + ': ' + why);
        try {
          const out = await this.complete(msgs, budget, opts.signal, backupId, this.taskBackupExtraBody(), task, claimExtra);
          if (opts.signal?.aborted) throw Error('aborted');
          return out;
        } catch (e) {
          throw new Error('主连接拒答，备用连接失败：' + (e as Error).message);
        }
      } finally {
        opts.signal?.removeEventListener('abort', stopRaw);
        if (gen.raw?.token === token) gen.raw = null;
      }
    });
  }

  generateDraft(req: DraftRequest): Promise<string> {
    const scope = gen.requestScope?.();
    return this.serialize(async () => {
      if (scope && !scope.current()) throw Error('聊天或写入权已变化，未发送正文请求。');
      if (req.signal?.aborted) throw new Error('aborted');
      const c = ctx();
      const mod = await loadStModule();
      const token = newId('draft');
      gen.draft = { token, scope, signal: req.signal, preview:messages=>{if(!req.signal?.aborted)observePrompt(req.instruction?'repair':'story',messages);}, excludeLastAssistant: req.excludeLastAssistant, captured: null, capturedHasCanon: false, before: null, beforeChatRef: null, injectedRemoved: 0 };
      const rmod = await loadReasoningModule();
      if (req.signal?.aborted) { gen.draft = null; throw Error("aborted"); }
      gen.lastDraftReasoning = '';
      gen.lastDraftInfo = null;
      gen.lastDraftVoiceCandidates = [];
      // Quiet generations return only the text. Read the API's reasoning & tool-call payload from our own draft
      // request's response (identified by the engine context in its body, excluding internal tasks), as ST does for normal replies.
      const capturedDraft: { payload?: Promise<unknown>; hostReasoning?: Promise<string> } = {};
      c.setExtensionPrompt(EXT_PROMPT_KEY, req.engineContext, mod.extension_prompt_types.IN_CHAT, 1, false, mod.extension_prompt_roles.SYSTEM);
      // Depth 0: after the latest message, so nothing sits between the length instruction and the reply.
      c.setExtensionPrompt(EXT_LENGTH_KEY, req.lengthNote || '', mod.extension_prompt_types.IN_CHAT, 0, false, mod.extension_prompt_roles.SYSTEM);
      // Continue/repair instructions go in as an unscanned injection, not as the quiet prompt: ST scans the
      // quiet prompt for World Info keys, and a repair's facts list names every pack entity (live finding:
      // a 1373-entry lorebook added ~50k tokens to one repair).
      c.setExtensionPrompt(EXT_INSTRUCTION_KEY, req.instruction || '', mod.extension_prompt_types.IN_CHAT, 0, false, mod.extension_prompt_roles.SYSTEM);
      // M28.13: Unscanned depth-0 instruction for story-mode <ce_inner_voice> capture (never triggers World Info scan).
      c.setExtensionPrompt(EXT_INNER_VOICE_KEY, req.innerVoiceNote || '', mod.extension_prompt_types.IN_CHAT, 0, false, mod.extension_prompt_roles.SYSTEM);
      // Lore for the characters the engine brings into play (e.g. a planned pursuer nobody named in the
      // last messages) comes from the user's lorebooks through this scanned line.
      const lore = (req.loreNames || []).length ? `[Canon Engine: relevant to this turn: ${req.loreNames!.join(', ')}]` : '';
      c.setExtensionPrompt(EXT_LORE_KEY, lore, mod.extension_prompt_types.IN_CHAT, 1, true, mod.extension_prompt_roles.SYSTEM);
      const livingMode = normalizeLivingMode(this.livingMode());
      let livingText = '';
      if (livingMode === 'natural') {
        const turn = extractLatestTurnTexts(c.chat, req.excludeLastAssistant);
        const sampled = sampleLivingImpulse({
          mode: livingMode,
          chatId: c.getCurrentChatId?.() || '',
          floor: turn.floor,
          rerollSalt: this.livingRerollSalt(),
          latestUserText: turn.latestUserText,
          previousGmText: turn.previousGmText,
          oocKeyword: this.livingOocKeyword(),
          dryRun: false,
          commit: !req.instruction,
        });
        livingText = sampled.text;
      }
      c.setExtensionPrompt(EXT_LIVING_KEY, livingText, mod.extension_prompt_types.IN_CHAT, 1, false, mod.extension_prompt_roles.SYSTEM);
      const onAbort = () => { try { c.stopGeneration?.(); } catch { /* ignore */ } };
      req.signal?.addEventListener('abort', onAbort, { once: true });
      const stopTap = observeFetch((url, init, res) => {
        if (
          !res
          || !res.ok
          || !url.includes('/api/backends/chat-completions/generate')
          || typeof init?.body !== 'string'
          || !init.body.includes('[CANON ENGINE CONTEXT')
          || init.body.includes('[CANON_ENGINE_TASK:')
        ) return;
        let maxTokens: number | undefined;
        try { const b = JSON.parse(init.body); maxTokens = Number(b.max_tokens ?? b.max_completion_tokens ?? b.maxOutputTokens) || undefined; } catch { /* stats are optional */ }
        const ct = res.headers?.get?.('content-type') || '';
        const body = res
          .clone()
          .text()
          .then((raw) => parseResponsePayload(raw, ct))
          .catch(() => null);
        capturedDraft.payload = body;
        capturedDraft.hostReasoning = body.then((d) => {
          if (d && typeof d === 'object') {
            const u = extractUsage(d);
            gen.lastDraftInfo = {
              finish: u.finish,
              outputTokens: u.output,
              reasoningTokens: u.reasoning,
              maxTokens,
            };
            return String(rmod.extractReasoningFromData?.(d) || '');
          }
          return '';
        }).catch(() => '');
      });
      try {
        lastDraftStall = null;
        let out: unknown;
        try { out = await c.generateQuietPrompt({ quietPrompt: '', removeReasoning: false, skipWIAN: false }); } catch (e) { if (lastDraftStall) throw new Error(lastDraftStall); throw e; }
        if (req.signal?.aborted) throw new Error('aborted');
        if (lastDraftStall) throw new Error(lastDraftStall);
        // ST trims in-chat injections that do not fit the model's context size. Never accept a
        // draft whose final prompt lost the engine context.
        const captured = gen.draft?.token === token ? gen.draft.captured : null;
        if(captured&&req.requiredEvidence&&!hasPromptEvidence(captured,req.requiredEvidence)){
          throw new EngineError('capacity','正文请求中的补充记忆、资产或原作参考缺失或发生改动，已停止采纳这份草稿。请检查上下文长度和预设。');
        }
        if (captured && !captured.some((m: any) => typeof m.content === 'string' && m.content.includes('[CANON ENGINE CONTEXT'))) {
          throw new EngineError('capacity', 'SillyTavern dropped the 世界织机 context from the prompt because it did not fit the configured context size. Increase “Context Size (tokens)” in the API settings, or lower budgetChars in 世界织机 advanced settings.');
        }
        // Unpack draft across OpenAI / Responses / Gemini / Claude while preventing double-unpacking and
        // recovering tool-call stories even when content holds only <think>...</think>.
        const draftPayload = capturedDraft.payload ? await capturedDraft.payload : null;
        gen.lastDraftVoiceCandidates = draftPayload ? collectRawDraftVoiceCandidates(draftPayload) : [];
        const hostReasoning = capturedDraft.hostReasoning ? (await capturedDraft.hostReasoning).trim() : '';
        const stripFn = (s: string): { text: string; reasoning: string } => {
          let cur = s;
          let stReason = '';
          if (typeof rmod.removeReasoningFromString === 'function') {
            const stripped = String(rmod.removeReasoningFromString(cur) ?? '');
            if (stripped !== cur) {
              stReason = String(rmod.parseReasoningFromString?.(cur)?.reasoning || '').trim();
              cur = stripped;
            }
          }
          const inline = stripInlineThinking(cur);
          const reasoning = stReason && inline.reasoning && stReason !== inline.reasoning
            ? `${stReason}\n\n${inline.reasoning}`
            : (stReason || inline.reasoning);
          return { text: inline.text, reasoning };
        };
        const unpacked = unpackDraftReply(draftPayload, String(out ?? ''), stripFn, summary => {
          if (req.signal?.aborted || gen.draft?.token !== token || (scope && gen.requestScope?.()?.id !== scope.id)) return;
          this.onReplyReview?.(summary);
        });
        const unpackedReasoning = unpacked.reasoning.trim();
        if (!hostReasoning) {
          gen.lastDraftReasoning = unpackedReasoning;
        } else if (!unpackedReasoning || hostReasoning.includes(unpackedReasoning)) {
          gen.lastDraftReasoning = hostReasoning;
        } else if (unpackedReasoning.includes(hostReasoning)) {
          gen.lastDraftReasoning = unpackedReasoning;
        } else {
          gen.lastDraftReasoning = `${hostReasoning}\n\n${unpackedReasoning}`;
        }
        return unpacked.text;
      } finally {
        stopTap();
        req.signal?.removeEventListener('abort', onAbort);
        c.setExtensionPrompt(EXT_PROMPT_KEY, '', mod.extension_prompt_types.IN_CHAT, 1, false, mod.extension_prompt_roles.SYSTEM);
        c.setExtensionPrompt(EXT_LENGTH_KEY, '', mod.extension_prompt_types.IN_CHAT, 0, false, mod.extension_prompt_roles.SYSTEM);
        c.setExtensionPrompt(EXT_INSTRUCTION_KEY, '', mod.extension_prompt_types.IN_CHAT, 0, false, mod.extension_prompt_roles.SYSTEM);
        c.setExtensionPrompt(EXT_INNER_VOICE_KEY, '', mod.extension_prompt_types.IN_CHAT, 0, false, mod.extension_prompt_roles.SYSTEM);
        c.setExtensionPrompt(EXT_LORE_KEY, '', mod.extension_prompt_types.IN_CHAT, 1, false, mod.extension_prompt_roles.SYSTEM);
        c.setExtensionPrompt(EXT_LIVING_KEY, '', mod.extension_prompt_types.IN_CHAT, 1, false, mod.extension_prompt_roles.SYSTEM);
        if (gen.draft?.token === token) {
          gen.lastDraftPrompt = gen.draft.captured;
          gen.draft = null;
        }
      }
    });
  }
}

// -------------------------------------------------------------------------------------------------
// Prompt hooks (registered once): first + last CHAT_COMPLETION_PROMPT_READY listeners.

function messageContentText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object') {
          const p = part as Record<string, unknown>;
          if (typeof p.text === 'string') return p.text;
          if (typeof p.content === 'string') return p.content;
        }
        return '';
      })
      .join('\n');
  }
  return '';
}

/** M28.13d: True iff `chat` belongs to our main story draft (contains `[CANON ENGINE CONTEXT`
 *  and excludes internal `[CANON_ENGINE_TASK:` prompts). Supports string and array-part content. */
export function isCanonDraftMessages(chat: readonly any[]): boolean {
  let hasCanonContext = false;
  for (const m of chat) {
    const text = messageContentText(m?.content);
    if (!text) continue;
    if (text.includes('[CANON_ENGINE_TASK:')) return false;
    if (text.includes('[CANON ENGINE CONTEXT')) hasCanonContext = true;
  }
  return hasCanonContext;
}

export function promptReadyFirst(eventData: any) {
  if (eventData?.dryRun || !gen.draft || !Array.isArray(eventData?.chat)) return;
  // Once the real story draft has been captured, never let concurrent third-party requests
  // (e.g. image/translation plugins calling generateRaw) overwrite our `before` snapshot.
  if (gen.draft.capturedHasCanon && !isCanonDraftMessages(eventData.chat)) return;
  gen.draft.before = new Set(eventData.chat);
  gen.draft.beforeChatRef = eventData.chat;
}

export function promptReadyLast(eventData: any) {
  if (eventData?.dryRun || !Array.isArray(eventData?.chat)) return;
  if (gen.raw && eventData.chat.some((m: any) => typeof m?.content === 'string' && m.content.includes('[CANON_ENGINE_TASK:'))) {
    // Exact task messages only: no lore/persona/memory injected by other extensions.
    eventData.chat.splice(0, eventData.chat.length, ...gen.raw.messages.map((m) => ({ role: m.role, content: m.content })));
    return;
  }
  if (gen.draft) {
    const hasCanon = isCanonDraftMessages(eventData.chat);
    // Rule 1: Protect an already-captured Canon draft from concurrent third-party generateRaw requests.
    if (gen.draft.capturedHasCanon && !hasCanon) return;

    // Rule 2: Only run Horae stale-injection pruning when this event belongs to our draft (`hasCanon`)
    // or matches the exact chat array snapshotted by promptReadyFirst before any real draft arrived.
    const beforeMatchesThisChat = !!gen.draft.before && gen.draft.beforeChatRef === eventData.chat;
    if (HoraeAdapter.excluded && gen.draft.before && (hasCanon || (!gen.draft.capturedHasCanon && beforeMatchesThisChat))) {
      // Stale Horae memory after edits: drop messages other extensions injected at prompt-ready time.
      // Retained as a diff because Horae has no guaranteed marker across vector recall / custom templates (locked by I04).
      const before = gen.draft.before;
      for (let i = eventData.chat.length - 1; i >= 0; i--) {
        const m = eventData.chat[i];
        if (!before.has(m) && m?.role === 'system' && typeof m.content === 'string' && !m.content.includes('[CANON ENGINE')) {
          eventData.chat.splice(i, 1);
          gen.draft.injectedRemoved++;
        }
      }
    }

    const serialized = eventData.chat.map((m: any) => ({ role: m.role, content: typeof m.content === 'string' ? m.content : JSON.stringify(m.content) }));
    // Rule 3: Lock onto the real Canon draft when hasCanon is true; otherwise record tentatively so
    // genuine Context-Size truncation (where ST drops [CANON ENGINE CONTEXT]) is still caught.
    if (hasCanon) {
      gen.draft.captured = serialized;
      gen.draft.capturedHasCanon = true;
      gen.draft.preview?.(serialized);
      gen.checkRecall?.(serialized);
    } else if (!gen.draft.capturedHasCanon) {
      gen.draft.captured = serialized;
    }
  }
}

/** True when a message list is one of our internal task prompts. */
export function isTaskPrompt(messages: ChatMsg[]): boolean {
  return messages.some((m) => m.content.includes(TASK_TAG('evaluate').slice(0, 19)));
}

function saveHint(seen: string[]): string {
  const all = seen.join(' ');
  if (/HTTP 413/.test(all)) return 'The request was too large for something between the browser and SillyTavern (usually a reverse proxy such as nginx: raise client_max_body_size, e.g. to 50m).';
  if (/HTTP (409|412)/.test(all) || (/HTTP 400/.test(all) && /integrity/i.test(all))) return '存档版本冲突，已停止写入。请先抢救本地正文，再核对服务器进度。';
  if (/HTTP 403|HTTP 401/.test(all)) return '登录已失效。请先抢救本地正文，再重新登录。';
  return '请先保住正文，确认连接恢复后可选择只补存。';
}
