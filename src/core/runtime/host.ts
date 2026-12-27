// Host abstraction: everything the engine needs from the program it runs in — the conversation, storage, the Persona,
// models, and optional extras (a scene tracker, lore entries, a pack store). The SillyTavern host implements it in
// src/hosts/sillytavern; tests implement it with an in-memory fake (including delayed promises).
import type { CampaignData, Interpretation, OpType, SourceEntry } from './types';
import type { ModelPort } from './model';

/** A scene tracker the host may have beside the engine (SillyTavern: the Horae extension): its story time, place and
 *  people at the latest reply. Supporting evidence only. */
export interface SceneTrackerStatus {
  available: boolean;
  version: string | null;
  mode: string | null;
  /** Indexes of assistant messages whose tracker data does not match their current text. */
  staleIndexes: number[];
  busy: boolean;
  scene: { date?: string; time?: string; location?: string; characters?: string[] } | null;
}

export interface SceneTrackerPort {
  /** Its name, as the GM and the player see it (SillyTavern: "Horae"). */
  readonly name: string;
  status(): SceneTrackerStatus;
  waitForIdle(timeoutMs: number): Promise<boolean>;
  reanalyze(index: number): Promise<void>;
  /** For the current operation, keep the tracker's own memory out of the reply prompt (stale after edits). */
  excludeFromPrompt?(on: boolean): void;
}

export interface PublishRequest {
  op: OpType;
  text: string;
  commitId: string;
  messageId: string;
  variantId: string;
  contentHash: string;
}

/** The player's own description of their character. alt: another reading of the same Persona the host may give (so a
 *  game read one way is not taken for a changed Persona after a host setting changes it). source: the host's label for
 *  where the text came from (SillyTavern: the standard Persona, or Persona Library's core text). */
export interface Persona { name: string; description: string; alt?: string; source?: 'standard_persona' | 'persona_core' }

/** Lore entries the host keeps (SillyTavern: World Info lorebooks), read as background for the Persona and checked
 *  against this game's world. */
export interface LorePort {
  /** Every active entry. */
  entries(): Promise<import('./lore').LoreEntry[]>;
  /** Whether the host applies this game's rewritten entries (CanonEngine.loreScan) in its own lore scan; otherwise the
   *  GM is told them. */
  readonly appliesOverrides: boolean;
}

export interface PanelRelation { name:string; affinity:number; trust:number; bond:string; quote:string }

export type PackLoadStatus =
  | 'ok'
  | 'network_offline'
  | 'request_timeout'
  | 'auth_expired'
  | 'server_unavailable'
  | 'not_loaded_yet'
  | 'file_not_found'
  | 'file_corrupted'
  | 'hash_mismatch'
  | 'schema_outdated'
  | 'unknown_load_error';

export interface PackLoadOutcome {
  status: PackLoadStatus;
  text: string | null;
  file?: string;
  httpStatus?: number;
  detail?: string;
  checkedSources?: string[];
  /** True when the failure may recover on retry/re-login and must NEVER evict library entries or suggest pack replacement. */
  transient: boolean;
}

export type PersistenceOutcomeKind =
  | 'not_sent'
  | 'failed'
  | 'dispatched_unknown'
  | 'readback_mismatch'
  | 'verified_ok';

export interface PinnedSaveTarget {
  chatId: string | null;
  characterId?: number | string | null;
  chName?: string;
  avatar?: string;
  fileName?: string;
  integrity?: string | null;
  chatArrayRef?: unknown;
  chatMetadataRef?: unknown;
}

export interface ExpectedRawChatFloor {
  index: number;
  mes: string;
  isUser: boolean;
  isSystem: boolean;
  mid?: string;
  vid?: string;
}

export interface SaveExpectation {
  mode: 'campaign' | 'unbind';
  pinnedTarget?: PinnedSaveTarget;
  /** Require full chat file read-back (never shortcut through 1-line token check). */
  requireFullReadback?: boolean;
  expectedCampaign?: {
    sessionId: string;
    branchId: string;
    enabled: boolean;
    packHash: string;
    packVersion: string;
    revision?: number;
  };
  /** Deterministic canonical digest of all persisted `CampaignData` business fields (excluding volatile `saveToken`). */
  expectedCampaignDigest?: string;
  expectedFloors?: SourceEntry[];
  /** Raw floor-by-floor verification (`index`, `mes`, `isUser`, `isSystem`, `mid`, `vid`) for cloned/forked chat files. */
  expectedRawFloors?: ExpectedRawChatFloor[];
  /** Indices (0-based in chat messages) that must be unhidden (`is_system === false` and no `autoHidden`) on disk. */
  expectedUnhiddenIndices?: number[];
  /** Indices (0-based in chat messages) that must remain hidden (`is_system === true`) on disk (system / user-hidden). */
  expectedPreservedHiddenIndices?: number[];
  expectedTotalMessages?: number;
}

export interface SaveVerifiedResult {
  ok: boolean;
  outcome: PersistenceOutcomeKind;
  saveToken?: string;
  attempts: number;
  detail: string;
  targetChatId: string | null;
}

export interface IndependentChatCopyRequest {
  pinnedSourceTarget?: PinnedSaveTarget;
  suggestedSuffix?: string;
  campaign: CampaignData;
  /** When true, open the newly created independent chat after verifying its disk read-back. */
  switchToCopy?: boolean;
}

export interface IndependentChatCopyResult {
  ok: boolean;
  newChatId?: string;
  detail: string;
}

export interface HostPort {
  onCampaignSettings?():void;
  monitor?(event:import('./diagnostics').MonitorStart):import('./diagnostics').MonitorSink|undefined;
  historyPlan?(operationId:string):import('./context').HistoryPlan | undefined;
  /** Optional branch-scoped rankers. They may select evidence, never publish or commit it. */
  recallForTurn?(input: {
    index: import('../domain/world-query').WorldIndex; query: string; scene: string[];
    player?: string; signal: AbortSignal; operationId: string;
    excludeOccurrenceIds?: ReadonlySet<string>;
    excludePulseIds?: ReadonlySet<string>;
  }): Promise<string>;
  /** Fire-and-forget post-commit hook for async non-blocking sidecars (e.g. incremental semantic vector indexing). Must never throw or mutate state. */
  onTurnCommitted?(input: {
    chatId: string;
    branchId: string;
    index: import('../domain/world-query').WorldIndex;
    newOccurrenceIds: string[];
    newPulseIds: string[];
    player?: string;
  }): void;
  /** Lightweight local-only 1-turn cache for latest turn's planMinds notes (never written into chat files or exports). */
  saveMindPlans?(snapshot: import('./types').PersistedTurnMindPlans | null): void;
  /** Read lightweight local-only 1-turn cache for latest turn's planMinds notes (validated strictly against chatId/branchId/fingerprint). */
  loadMindPlans?(): import('./types').PersistedTurnMindPlans | null;
  /** M28.13b: Optional read-only snapshot of the active card's MVU `stat_data` object (never mutated). */
  nativeMvuState?(entries?: SourceEntry[]): unknown;
  /** The conversation's id; null when none is open. */
  chatId(): string | null;
  /** A conversation with several characters at once (not supported: the engine stays off there). */
  isGroup(): boolean;
  /** A token that changes when the conversation is replaced or branched under the same id (SillyTavern: the chat's
   *  integrity slug); a changed token starts a new branch identity. */
  integrity(): string | null;
  /** Current selected transcript with stable identities (assigns missing ids in memory). */
  readTranscript(): SourceEntry[];
  /** Pure read-only transcript snapshot: NEVER mutates message extras, swipe_info, or displayBase. */
  peekTranscript?(): SourceEntry[];
  /** Narrative for analysis of a GM reply. Publication, continuation and message identity use the full text. */
  cardDate?(floor?:number):string|undefined;
  reviewText?(text: string, mode?: 'draft' | 'retained'): string;
  /** Read a complete relationship panel independently of narrative review. */
  panelRelations?(text: string, forRecord?:boolean): PanelRelation[];
  /** Read only the selected GM variant if it still matches the replay. Never assigns new identities. */
  originalHash?(index:number,applied:Pick<SourceEntry,'messageId'|'variantId'|'contentHash'>):string|undefined;
  selectedReply?(index:number, applied:Pick<SourceEntry,'messageId'|'variantId'|'contentHash'>): string | null;
  /** Compute the content hash the host would assign to an assistant message with this text. */
  hashAssistant(text: string): string;
  getCampaign(): CampaignData | null;
  setCampaign(data: CampaignData | null): void;
  /** Persist chat + metadata; must throw on failure. */
  /** When provided, carry the same verified target through consecutive writes (Luker rotates integrity). */
  save(target?: PinnedSaveTarget): Promise<void>;
  /** Capture a synchronous target handle before the first await of a scoped write operation. */
  captureTarget?(): PinnedSaveTarget;
  /** Check whether the host is still positioned on the exact pinned target chat/character. */
  matchesTarget?(target: PinnedSaveTarget): boolean;
  /** Target-pinned save with structured 5-state outcome and independent post-save read-back verification. */
  saveVerified?(expectation: SaveExpectation): Promise<SaveVerifiedResult>;
  /** Optional host capability to persist a brand-new independent chat file without writing to the current chat. */
  createIndependentChatCopy?(req: IndependentChatCopyRequest): Promise<IndependentChatCopyResult>;
  /** Read-only server check (`0` writes) used after an unknown-outcome unbind/save to inspect actual persisted state. */
  probeServerBindingState?(target?: PinnedSaveTarget): Promise<{
    status: 'unbound' | 'bound' | 'unknown';
    sessionId?: string;
    detail: string;
  }>;
  /** Publish an accepted reply through the host's own reply lifecycle (a new reply, an alternative to the last one
   *  — SillyTavern: a swipe — or a continuation); returns after the host's own events ran. */
  publish(req: PublishRequest, interp: Interpretation): Promise<void>;
  /** Restore the host's prior reply captured before a failed/cancelled regenerate/alternative. */
  restorePrior(op: OpType, prior: unknown): Promise<void>;
  /** Take the last reply out of the conversation so that it can be written anew (Retry after a failed regeneration);
   *  returns what restorePrior('regenerate', …) puts back, or null when the last message is not a reply. Without it
   *  the engine writes the new reply as an alternative to the last one. */
  removeLastReply?(): Promise<unknown | null>;
  /** False when another instance (SillyTavern: another tab of this browser profile) owns the campaign (read-only here). */
  isWriter?(): boolean;
  /** Wait until the host's own UI transitions (e.g. an alternative-reply animation or revert) have settled. */
  settle?(): Promise<void>;
  /** The active Persona, as the host reads it. */
  persona(): Persona;
  /** Lore entries active in this conversation, when the host has any. */
  lore?: LorePort;
  sceneTracker: SceneTrackerPort | null;
  /** Where packs are kept outside the chat (ST: the pack library in the user's files). Without it the pack is kept
   *  in the chat. load: the pack text by file, else any stored copy with that hash; null when there is none. */
  packStore?: {
    save(text: string, meta: { title: string; packId: string; version: string; hash: string }): Promise<{ file: string }>;
    load(ref: { hash: string; file?: string }): Promise<string | null>;
    /** Structured 10-state read-only pack probe/load that never evicts entries on transient errors. */
    inspect?(ref: { hash: string; file?: string }): Promise<PackLoadOutcome>;
  };
  /** Where each pack's memo is kept (runtime/memo.ts: model answers a later game may take again). Without it every
   *  game asks again. */
  memo?: import('./memo').MemoStore;
  promptPolicy?: () => import('./prompt-policy').PromptPolicy;
  cardBridge?: (entries?:SourceEntry[]) => import('./card-bridge').CardBridge|undefined;
  /** Retain the account's prompt choices on a new branch, before its first replay. */
  /** Only classify when the current file and former name can be checked together. */
  classifyCampaignMove?(from: string, to: string): Promise<'copy'|'rename'|'unknown'>;
  inheritPrompts?: (source: CampaignData, chatId: string, branchId: string) => void;
  /** Optional host navigation helper to switch to a newly created independent chat file AFTER engine mutexes are released. */
  openChat?: (chatId: string) => Promise<void>;
  model: ModelPort;
  /** Wall clock for diagnostics only. Never story time. */
  now(): number;
  log(level: 'info' | 'warn' | 'error' | 'debug', msg: string, data?: unknown): void;
}
