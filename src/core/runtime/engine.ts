import { DispatchHold } from './dispatch-hold';
import { localKeys, setLocalValue, gameplaySource, invalidateAnchorPolicy, writeGameplayValue, type GameplayKey } from './campaign-settings';
import { gearSlots, pendingTransfer, reconcileGear, textGearSlot } from './gear-evidence';
import { choiceContinuityNote, narrativeEvidence, withoutSuggestions } from './choices';
import { orderCue, orderProgress, stepKey, validateOrder, fixedDate, type OrderStep } from './original-order';
import { checkEventGuards, effectiveEdges, unavailableStatusReason } from './story-edges';
import { sideLineCues, sideLineStates } from './side-lines';
import { unlocked, type Gate } from './unlock';
import { drivesStory } from './story-class';
import { previewOverviewEdit, verifyOverviewEdit, type OverviewEdit, type OverviewEditPreview } from './overview-edit';
import { readAlignmentMarks, writeAlignmentMark, type AlignmentChange } from './alignment-marks';
import { prepareReview, type ReviewConnection } from './alignment-run';
import { alignmentReminder } from './alignment-impacts';
import type { OverviewData } from '../ui/overview-model';
import { getLang, type Lang } from '../ui/i18n';
import { applyPrompt, analysisPrompt, narrativePrompt } from './prompt-policy';
// Canon Engine controller: binding, reconciliation, one foreground operation (stage -> validate ->
// commit), journal recovery, backup. Host-independent (see host.ts).
import { isGenericOrAnonymousPerson, stripTrailingBracketModifiers } from './person-filter';
export { isGenericOrAnonymousPerson } from './person-filter';
import { identityCandidates, playerIdentityId, playerIdentitySource, projectPlayerIdentity } from './player-identity';
import { canonicalEntityId, canonicalEntityMap, projectCanonicalEntities, resolveUpdatedPlayerIdentity, unprojectedState } from './canonical-entities';
import { ledgerContext } from './card-bridge';
import { assetState } from './assets';
import { loreFor, type LoreBackground, type LoreEntry } from './lore';
import type { Persona } from './host';
import { latestPanel, recordPanelRelations, relationshipMap, type RelationshipScope } from './relationship-map';
import type { AddressForm, AnchorOverrideMode, CanonPack, CausalErosionChange, Condition, ErosionTier, FactDelta, FactValue, HardAnchorPolicy, Id, IdentityLinkChange, IdentityLinkMode, IdentityLinkSecrecy, LedgerRecord, MindProfile, NameBinding, Occurrence, OrgGrowthChange, OrgGrowthSource, OrgScaleTier, PackPredicate, RelationChange, StoryTime, Until } from '../domain/types';
import { ORG_SCALE_TIERS } from '../domain/org-growth';
import type { SliceCheckpoint } from '../domain/entity-slice';
import { effectiveClassification, evaluateAllHardErosions, evaluateCausalErosion, type CausalErosionReport } from '../domain/causal-erosion';
import { checkImpact, verifiedImpactSource } from './impact-evidence';
import { NAMED_KINDS, bindingFrom, describes } from '../domain/names';
import { claimComparable, claimMatches, coerceClaimValue, validatePack, validatePackText, type LoadedPack, type LintIssue } from '../domain/pack';
import { compareProgress, earlierReferences, updateBootstrap, withReferenceOnly } from './pack-continuity';
import { normalizeName, valuesEqual } from '../domain/pack';
import { renderSummary, type EventSummary } from '../domain/summary';
import { cleanViews } from '../domain/address';
import { buildBootstrap, causeOf, eventsOfNow, isDue, isReferenceOnly, pendingHard, forcedCompletion, linkedCompletion, focusedLive } from '../domain/schedule';
import { loreOverrideMap, overlayPack, searchTerms, termsFor, textHash, worldBatches, worldItems, worldResults, type WorldAddition, type WorldChange, type WorldCheckOut, type WorldOverride, type WorldSettings } from './worldset';
import { WORLD_EXCERPTS, WORLD_PROOF, WORLD_REVIEW, quotesChanges, reviewRefs, supportedAddition, worldExcerpt, worldTarget } from './world-review';
import { routeNote, routeObstacles } from '../domain/branch-continuity';
import { memoryActions, memoryLabel, memoryIdentity, memoryForScene, validMemoryEdit, type MemoryCommand } from './actor-memory';
import { WorldIndex } from '../domain/world-query';
import { aspectReader } from '../domain/aspects';
import { eventTimeText, formatTick, formatStoryTime, fromTick, occurrenceTime, parseDateLabel, parseOriginLabel, toTick } from '../domain/time';
import { EngineError, hashObject, newId, quickHash, quoteInText, sceneRoot, sha256, uniq, deepClone } from '../domain/util';
import type { WorldState } from '../domain/reducer';
import { clothingOnly } from '../domain/scene-state';
import { applyRecord, emptyState, evalCondition, factAt, reduce as reduceRecords, resolveSchedulesAt, triLabel } from '../domain/reducer';
import type { HostPort, PackLoadOutcome, PackLoadStatus, PersistenceOutcomeKind, PinnedSaveTarget, SaveExpectation } from './host';
import {
  applyPortableSettingsFromBackup,
  applyRescueCampaignTransform,
  buildChatOnlyWorldPack,
  buildExportBackupBundle,
  buildImportBackupPreview,
  buildPauseResumePreview,
  buildUnsavedEmergencyCopy,
  canonicalCampaignSaveDigest,
  captureCampaignRollbackPoint,
  classifyLoadedPackText,
  classifyPackFetchException,
  computeImportPreviewFingerprint,
  computeUnsavedContentFingerprint,
  describePackLoadOutcome,
  isTransientPackLoadStatus,
  mintIndependentForkCampaign,
  previewRescuePackMapping,
  recognizeCanonFile,
  verifyCampaignRollbackPoint,
  type BuildExportBackupOutcome,
  type CanonUnsavedEmergencyPayload,
  type EmergencyPrivacyOptions,
  type ImportBackupPreview,
  type ImportModeChoice,
  type MissingPackMeta,
  type PackStatusPresentation,
  type PauseResumePreview,
  type RawChatFloorForEmergency,
  type RecognizedCanonFile,
  type RescuePackMappingPreview,
  type RollbackCheckResult,
} from './backup-safety';
import { checkProposal, copilotSystem, correctionRecord, COPILOT_GUIDE_EN, COPILOT_GUIDE_ZH, type CopilotOut, type CorrectionLine } from '../copilot';
import { callStructured, taskDefaults, taskMessages, withDispatchGuard, inheritDispatchGuard, type ChatMsg, type TaskName } from './model';
import { TurnLog, turnLog, redactDiagnostic } from './diagnostics';
import { askEnds, needsUntil, readUntil, statedDuration, withUntil, type EndAsk } from './ends';
import { checkLeapPlan, verifyLeapBatch, leapBatches, leapChapters, mergeLeapPlans, leapEventInput, leapEvents, leapNotes, leapProblem, leapRecord, leapSection, leapText, parseLeap, suggestNextDock, LEAP_VOICE, type CheckedLeapPlan, type LeapMode, type LeapPlanOut, type NextDockResult } from './leap';
import { CONTINUE_INSTRUCTION, EVAL_ORDER_NOTE, EVAL_SIDE_NOTE, EVAL_FRAMES_NOTE, EVAL_GROUPS_NOTE, EVAL_CHANCE_NOTE, EVAL_LEAP_NOTE, EXTRACT_GROUPS_NOTE, HARD_LAST_RESORT_INSTRUCTION, PROMPTS, REPAIR_INSTRUCTION, replyLengthNote } from './prompts';
import { reviewTakeover, takeoverSelection } from './takeover';
import { baseKey, draftToRecord, earliestChange, fingerprintPrefix, interpretationEntities, interpretationsFor, replay, sameBasis, scopeHolds, scopeOf, stateHash, validateAgainstPrefix, validateDependencies, type ReplayResult } from './replay';
import { buildPacket, DELIBERATION_TEXT, MACRO_FACTION_BRIEF_MULTIWORLD_MAX, MIND_FIELDS, MIND_PLAN_MAX, mindsSection, relationSectionPairKeys, relationSectionPeople, retrieve, sceneFrameOf, type AcquaintanceAgendaNote, type ClaimInput, type LivingWorldReviewBg, type MindOut, type RefInput, type Retrieval, type WorldRumorNote } from './context';
import { buildFactionOverview, buildMacroFactionBrief, type FactionOverview } from './community-graph';
import { MAIN_FRAME, conversionText, frameName, localTime } from '../domain/frames';
import { castReferences, expandCastReferences, matchScope, namingRecord, runGate, toStoryTime, type EvalOutput, type GateInput, type GateResult } from './gate';
import { checkTimeEvidence, evidenceLine, settleSceneEnd } from './scenetime';
import { adjudicateInterval, concludeFromPlay, rejudgeWithAfterStory } from './adjudicator';
import { settleRelations } from './relate';
import { NSFW_SECTION } from '../nsfw';
import { dangerSources, grudgesForReview, grudgesNow, hostileDue, hostileSection, hostilityPanelRecord, hostilityView, type DangerLevel, type HostileDue, type HostilityChange, type HostilityViewData } from '../hostility';
import { DEFAULT_COMBAT, combatBeforeReply, combatReview, combatView, fightFromMessage, fightNow, fightNowInput, identifyInFight, judgeFight, panelRecord, rulingForReview, rulingRecord, statesSection, type CombatChange, type CombatViewData, type FightOut, type Ruling } from '../combat';
import { assessImpact, diagnoseForced, eventBlindSpotText, impactCandidates, planScope, preconditionSignature, refreshPlan, runPlanning, safeMatchNames } from './planner';
import { checkLivingBatch, checkLivingResult } from './living-trial';
import { conflictingRoutes, planContinuity } from './plan-safety';
import type { ManualRecord, PackRef } from './types';
import type { Binding, CampaignData, OriginalOrder, CoverageManifest, Fences, IntegrationCache, Interpretation, Opportunity, OpType, PersistedTurnMindPlans, PlanRevision, PlayerProfile, ProfileRevision, RecordDraft, RecoveryErrorKind, SourceEntry, TakeoverScope, TurnMindPlanNote } from './types';
import { answeredBy, contactStatus, contactDecision, playLinks, playedProfile, playerOrgs, nameIn, isIn, companionEvents, companionDue, companionSection, dueRequired, liveSuggestions, requiredSection, withRequired, foreknowKey, groupNames, recognitionGroups, presentGroups, recognitionSection, aboutUnderWay, underWayEvents, quietDay, jobLapsed, opportunityBy, buildProfile, applyPersonaAbilities, personaSettingMenu, type PersonaAbilitiesOut, candidateInput, checkOpportunities, decisionsSection, engagementRecord, engagementView, integrationCandidates, isBinding, resolveTopicKey, scopeKey, integrationKey, personaHash, memberships, playerContext, samePersona, playerContextHash, presenceSection, profileAt, seedRecord, selectOpportunity, unanswered, worldReactionSection, type BindingReason, type IntegrateOut, type ProfileOut, type TopicBlockView, type TopicStatus } from './integration';
import { suspendedOffer, sharedDecisionRules, schedulesForIntegrate } from './integration';
import { DEFAULT_PLAYER_VOICE, playerVoice, voiceInput, voiceTurnNote, type PlayerVoice } from './voice';
import { DEFAULT_NARRATIVE_PACING, normalizePacing, pacingTurnNote, untimedAdvanceMax, voiceAllowsForPacing, type NarrativePacing } from './pacing';
import {
  DEFAULT_MIND_REUSE_NATIVE,
  DEFAULT_MIND_SOURCE,
  buildStoryInnerVoiceInstruction,
  detectNativeInnerVoiceSupport,
  extractNativeInnerVoicesFromDraft,
  extractStoryInnerVoices,
  normalizeMindNativeHints,
  normalizeMindSource,
  type MindSourceMode,
  type StoryInnerVoiceEntry,
} from './story-inner-voice';
import {
  AGENDA_ACTIVE_MAX,
  DEFAULT_LIVING_WORLD_MODE,
  DORMANT_CATCHUP_MAX,
  PULSE_ACTIVE_MAX,
  PULSE_ACTIVE_MIN,
  basisHashForAnchor,
  computePlayerAccess,
  detectFogDiscoveriesInText,
  dormantCatchupCacheKey,
  emptyLivingWorldPrefs,
  emptyLivingWorldState,
  evaluateCircleAccess,
  filterLivingWorldOutput,
  isValidPublicOpen,
  leaksSecretIdentity,
  mindClusterKey,
  normalizeLivingWorldMode,
  projectLivingWorldView,
  pruneLivingWorldForBranch,
  reduceLivingWorld,
  selectActiveAcquaintances,
  selectDormantCatchupTargets,
  selectLivingWorldDockBeats,
  selectSceneAgendasForContext,
  unsupportedDuty,
  selectVisibleRumorsForContext,
  shouldTriggerLivingWorldTick,
  type ContextSceneAgenda,
  type LivingWorldAcquaintance,
  type LivingWorldAnchor,
  type LivingWorldBatch,
  type LivingWorldCacheEntry,
  type LivingWorldDockBeat,
  type LivingWorldMode,
  type LivingWorldOp,
  type LivingWorldPrefs,
  type LivingWorldState,
  type LivingWorldView,
  type PersonalAgenda,
  type PlayerAccess,
  type RawLivingWorldOutput,
  type ReducedLivingWorld,
  type ValidatedCrossWorldRelation,
  type WorldPulse,
} from './living-world';
import { ENGINE_RELEASE, STORAGE_VERSION } from './types';
import type { VectorLivingWorldSource } from './vector-whitelist';
import { hasSensitiveCredentialInBaseline, baselineForProfile, type WorldbookBaseline } from './world-baseline';
import { oocNote, splitOoc } from './ooc';
import { memoKey, PackMemo } from './memo';
import { membershipView, namesView, natureView, playerVisible, relationsView, type MembershipView, type NamesViewData, type NatureViewData, type RelationsViewData } from './views';
import {
  batchEvaluateOrgScalesAt,
  buildEntityTimelineData,
  entitySnapshotAt as projectRuntimeEntitySnapshot,
  sampleEntityTrack as sampleRuntimeEntityTrack,
  type EntitySliceRuntimeInput,
  type EntitySnapshot,
  type EntityTrackSample,
} from './entity-slice';
import type { EntityTimelineData } from '../ui/entity-timeline-card';
import type { SpacetimeOrgScalePoint } from '../ui/spacetime-contract';
import { planMidGamePreMergeRecords, sanitizeConvergenceConfig, type ConvergenceConfig } from '../domain/world-convergence';
import { parseWorldPrefix } from '../domain/world-convergence-keys';
import {
  captureTravelerCarryBundle,
  collectArchivedEvents,
  type ActiveExcursionState,
  type ExcursionEnterPayload,
  type ExcursionExitPayload,
  type FogRevealPayload,
  type FutureFogSegment,
  type FutureJumpPayload,
  type GhostConduitArchive,
  type LoopResetPayload,
  type SafeSaveAnchor,
  type SaveAnchorPayload,
  type TemporalState,
  type TimelineResetPayload,
  type TransitCorridorRecord,
  type TravelerAssetItem,
  type TravelerMemoryEntry,
  type TrialStubArchive,
} from '../domain/time-travel';
import {
  collectRippleExposedHardAnchors,
  propagateCrossWorldRipples,
  type CrossWorldRipple,
} from '../domain/world-ripples';
import {
  allocateLivingWorldRegistryIds,
  buildColdWorldsMacroLine,
  isEntityAllowedAtTick,
  isEventAllowedAtTick,
  scheduleWorldTiers,
  type WorldSchedulePlan,
} from './world-scheduler';

const WORLD_PROFILE_ID_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/;
function requireProfileBaseline(raw:WorldbookBaseline|undefined,profile?:string) {
  if(raw===undefined)return;
  const clean=baselineForProfile(raw,profile);
  if(!clean)throw new EngineError('configuration_conflict','世界书快照不属于当前世界观档案，或缺少有效编号。请重新体检。');
  return clean;
}
function switchLocalLore(c:CampaignData, previous:string, next:string) {
  const current=c.worldSettings?.overrides.filter(o=>o.kind==='lore')??[];
  const stored=c.inactiveLoreOverrides?.[next];
  const incoming=Array.isArray(stored)?stored.filter(o=>o.kind==='lore'):[];
  if(!current.length&&!incoming.length)return;
  if(current.length)(c.inactiveLoreOverrides??={})[previous]=current;
  if(incoming.length && c.inactiveLoreOverrides)delete c.inactiveLoreOverrides[next];
  const settings=c.worldSettings??={basis:'',at:0,changes:[],overrides:[],additions:[],
    checked:{lore:0,entities:0,events:0,generic:[]}};
  settings.overrides=[...settings.overrides.filter(o=>o.kind!=='lore'),...incoming];
}
function retainUnmatchedBaseline(c:CampaignData) {
  const old=c.worldBaseline;
  if(!old || baselineForProfile(old,c.worldProfileId))return;
  const identified=baselineForProfile(old,old.profileId);
  if(identified && !Object.hasOwn(c.inactiveWorldBaselines??{},identified.profileId)){
    (c.inactiveWorldBaselines??={})[identified.profileId]=identified;
  } else {
    (c.unclaimedWorldBaselines??=[]).push(old);
  }
  delete c.worldBaseline;
}
function applyWorldProfile(c:CampaignData,opts?:{worldProfileId?:string;worldBaseline?:WorldbookBaseline}) {
  if (opts && 'worldProfileId' in opts) {
    const nextProfileId = normalizeCampaignWorldProfileId(opts.worldProfileId);
    if (nextProfileId) c.worldProfileId = nextProfileId;
    else delete c.worldProfileId;
  }
  if (opts && 'worldBaseline' in opts) {
    const cleanBaseline = requireProfileBaseline(opts.worldBaseline,c.worldProfileId);
    retainUnmatchedBaseline(c);
    if (cleanBaseline) c.worldBaseline = cleanBaseline;
    else delete c.worldBaseline;
  }
}

function checkProfileUpdate(c:CampaignData,opts?:{worldProfileId?:string;worldBaseline?:WorldbookBaseline}) {
  if(!opts)return;
  if('worldProfileId' in opts && (opts.worldProfileId??'default')!==(c.worldProfileId??'default'))
    throw new EngineError('configuration_conflict','世界观档案已切换，请从当前档案重新预览并确认同步。');
  if('worldBaseline' in opts)requireProfileBaseline(opts.worldBaseline,c.worldProfileId);
}
function normalizeCampaignWorldProfileId(id: string | undefined | null): string | undefined {
  if (typeof id !== 'string') return undefined;
  const trimmed = id.trim().toLowerCase();
  if (!trimmed || trimmed === 'default') return undefined;
  if (!WORLD_PROFILE_ID_RE.test(trimmed) || hasSensitiveCredentialInBaseline(trimmed)) return undefined;
  return trimmed;
}

/** A Persona read before this release lacks what the profile has since (1.47.0: the player character's abilities,
 *  in the same aspects as anyone's; 1.48.0: a power with its uses): the 身份 page offers to read it again. */
const PROFILE_READ_SINCE = '1.48.0';
const olderRelease = (a: string, b: string) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); return false; };

// what the planner of people's moves reads of them: 常态 and 思考方式 (for cluster inheritance in planMinds)
const READ_PEOPLE = aspectReader(['nature', 'mind'] as const);
// what the 身份 page shows of the player character as a person of the world: 常态, abilities, links into the setting
const READ_PLAYER = aspectReader(['nature', 'abilities', 'setting'] as const);

const NEUTRAL_MIND_BOND_RE = /^(?:路人|陌生人?|未相识|不认识|无|未知|暂无|普通|无关系|无交集|未认识|none|unknown|strangers?|n\/?a|[-—?？]+)$/i;

const MIND_PLAN_STORAGE_MAX = 16;
const MIND_PLAN_TEXT_MAX = 400;
const MIND_PLAN_LIST_MAX = 8;
const MIND_PLAN_LIST_ITEM_MAX = 300;

function sanitizeMindPlanText(v: unknown, maxLen: number): string {
  if (typeof v !== 'string') return '';
  return v.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function sanitizeTurnMindPlansForStorage(
  plans: ReadonlyMap<Id, TurnMindPlanNote> | null | undefined,
  recordedTick: number | undefined,
): TurnMindPlanNote[] | undefined {
  if (!plans || plans.size === 0) return undefined;
  const out: TurnMindPlanNote[] = [];
  for (const note of plans.values()) {
    if (out.length >= MIND_PLAN_STORAGE_MAX) break;
    if (!note || typeof note.entityId !== 'string' || !note.entityId.trim()) continue;
    const innerVoice = sanitizeMindPlanText(note.innerVoice, MIND_PLAN_TEXT_MAX);
    const wants = sanitizeMindPlanText(note.wants, MIND_PLAN_TEXT_MAX);
    const move = sanitizeMindPlanText(note.move, MIND_PLAN_TEXT_MAX);
    const next = sanitizeMindPlanText(note.next, MIND_PLAN_TEXT_MAX);
    const hiddenThoughts = Array.isArray(note.hiddenThoughts)
      ? note.hiddenThoughts
          .map((s) => sanitizeMindPlanText(s, MIND_PLAN_LIST_ITEM_MAX))
          .filter(Boolean)
          .slice(0, MIND_PLAN_LIST_MAX)
      : [];
    const shownCues = Array.isArray(note.shownCues)
      ? note.shownCues
          .map((s) => sanitizeMindPlanText(s, MIND_PLAN_LIST_ITEM_MAX))
          .filter(Boolean)
          .slice(0, MIND_PLAN_LIST_MAX)
      : [];
    if (!innerVoice && !wants && !move && !next && hiddenThoughts.length === 0 && shownCues.length === 0) {
      continue;
    }
    const tickVal = typeof recordedTick === 'number' && Number.isFinite(recordedTick)
      ? recordedTick
      : (typeof note.recordedTick === 'number' && Number.isFinite(note.recordedTick) ? note.recordedTick : undefined);
    out.push({
      entityId: note.entityId.trim(),
      ...(innerVoice ? { innerVoice } : {}),
      wants,
      move,
      ...(next ? { next } : {}),
      hiddenThoughts,
      shownCues,
      ...(tickVal !== undefined ? { recordedTick: tickVal } : {}),
    });
  }
  return out.length ? out : undefined;
}

const FALLBACK_NAMED_MIND: MindProfile = { deliberation: 'situational', sharpness: 'sharp', approach: '' };

/** Group mind-planning candidates by mind-cluster BEFORE slicing to MIND_PLAN_MAX (1 slot per cluster, skip player cluster,
 *  pick best active representative, inherit MindProfile across the cluster when the representative lacks one, and
 *  automatically construct a fallback MindProfile for named in-scene/addressed characters in free-exploration or runtime play).
 *  Ranking order: present/named active > authored aspects.mind > player-named this turn > non-neutral player relation >
 *  historical appearance count > habitual deliberation > readable entityName (never random hex IDs). */
export function selectMindPlanTargets(
  index: WorldIndex,
  retrieval: Retrieval,
  named: ReadonlySet<Id>,
  presentIds?: ReadonlySet<Id>,
): { id: Id; mind: MindProfile; cluster: Id[] }[] {
  const normId = (raw: Id): Id => {
    try { return playerIdentityId(index, canonicalEntityId(index, raw)); } catch { return raw; }
  };
  const presentSet = new Set<Id>();
  if (presentIds && presentIds.size > 0) {
    for (const pid of presentIds) {
      if (!pid) continue;
      presentSet.add(pid);
      presentSet.add(normId(pid));
    }
  }
  const hasExplicitPresent = presentSet.size > 0;
  const namedSet = new Set<Id>();
  for (const nid of named) {
    if (!nid) continue;
    namedSet.add(nid);
    namedSet.add(normId(nid));
  }
  const isPresent = (id: Id) => presentSet.has(id) || presentSet.has(normId(id));
  const isNamed = (id: Id) => namedSet.has(id) || namedSet.has(normId(id));
  const inScene = (id: Id) => !!retrieval.entities.get(id)?.has('scene');
  const activeCandidates = uniq([
    ...[...presentSet].filter((id) => index.entityExists(id) && index.entityKind(id) === 'person'),
    ...[...retrieval.entities.entries()]
      .filter(([id, tags]) => (tags.has('scene') || isNamed(id)) && index.entityKind(id) === 'person')
      .map(([id]) => id),
    ...[...named].filter((id) => index.entityExists(id) && index.entityKind(id) === 'person'),
  ]);
  const delibRank = (m: MindProfile | null | undefined) => (m?.deliberation === 'habitual' ? 2 : m?.deliberation === 'situational' ? 1 : 0);
  const playerCluster = new Set<Id>(index.playerId ? index.mindClusterOf(index.playerId) : []);

  // Precompute non-neutral player relations for ranking priority
  const relatedToPlayer = new Set<Id>();
  if (index.playerId && typeof index.relationsOf === 'function') {
    try {
      for (const { other, rel } of index.relationsOf(index.playerId) || []) {
        if (!other || rel?.ended) continue;
        const bond = String(rel?.bond || '').trim();
        const hasBond = Boolean(bond && !NEUTRAL_MIND_BOND_RE.test(bond));
        const hasView = (rel?.views || []).some((v) => Boolean(v?.sees?.trim()));
        if (!hasBond && !hasView) continue;
        relatedToPlayer.add(other);
        relatedToPlayer.add(normId(other));
        for (const cm of index.mindClusterOf(other)) relatedToPlayer.add(cm);
      }
    } catch { /* ignore */ }
  }

  // Precompute visible historical appearance counts (O(occurrences))
  const appearanceCount = new Map<Id, number>();
  for (const occ of index.state.occurrences.values()) {
    if (!occ) continue;
    const seenInOcc = new Set<Id>();
    for (const raw of [...(occ.actors || []), ...(occ.affected || [])]) {
      if (!raw) continue;
      const cid = normId(raw);
      if (seenInOcc.has(cid)) continue;
      seenInOcc.add(cid);
      appearanceCount.set(cid, (appearanceCount.get(cid) || 0) + 1);
    }
  }

  const clusters = new Map<string, { members: Id[]; active: Id[] }>();
  for (const id of activeCandidates) {
    const cluster = index.mindClusterOf(id);
    if (index.playerId && (cluster.includes(index.playerId) || cluster.some((m) => playerCluster.has(m)))) continue;
    const key = cluster.join('|');
    const entry = clusters.get(key) || { members: cluster, active: [] };
    if (!entry.active.includes(id)) entry.active.push(id);
    clusters.set(key, entry);
  }

  const selected: {
    id: Id;
    name: string;
    mind: MindProfile;
    cluster: Id[];
    activeHere: boolean;
    authored: boolean;
    namedHit: boolean;
    hasPlayerRel: boolean;
    appearances: number;
  }[] = [];

  for (const { members, active } of clusters.values()) {
    const repScore = (id: Id) => {
      const pr = hasExplicitPresent ? (isPresent(id) ? 1 : 0) : (inScene(id) ? 1 : 0);
      const nm = isNamed(id) ? 1 : 0;
      const mr = delibRank(READ_PEOPLE(index, id).mind);
      const nonGeneric = isGenericOrAnonymousPerson(index, id) ? 0 : 4;
      return (pr && nm ? 40 : pr ? 28 : nm ? 16 : inScene(id) ? 8 : 0) + mr + nonGeneric;
    };
    const repId = [...active].sort(
      (a, b) => repScore(b) - repScore(a) || index.entityName(a).localeCompare(index.entityName(b), 'zh-Hans-CN'),
    )[0];
    if (!repId) continue;
    let mind = READ_PEOPLE(index, repId).mind;
    if (!mind) {
      const donors = members
        .map((m) => ({ m, mind: READ_PEOPLE(index, m).mind }))
        .filter((x): x is { m: Id; mind: MindProfile } => !!x.mind)
        .sort((a, b) => delibRank(b.mind) - delibRank(a.mind) || index.entityName(a.m).localeCompare(index.entityName(b.m), 'zh-Hans-CN'));
      mind = donors[0]?.mind;
    }
    const presentHit = hasExplicitPresent && (active.some(isPresent) || members.some(isPresent));
    const namedHit = active.some(isNamed) || members.some(isNamed);
    const sceneHit = active.some(inScene);
    const activeHere = hasExplicitPresent ? (presentHit || namedHit) : (sceneHit || namedHit);

    let authored = true;
    if (mind) {
      if (mind.deliberation === 'rarely') continue;
    } else {
      // M28.12 / M28.12b: free-exploration & runtime named cast fallback
      // Strictly exclude generic/bracketed mobs, anonymous entities, and offscreen background figures not in presentIds/named.
      if (isGenericOrAnonymousPerson(index, repId)) continue;
      if (!activeHere) continue;
      mind = { ...FALLBACK_NAMED_MIND };
      authored = false;
    }
    const hasPlayerRel = members.some((m) => relatedToPlayer.has(m) || relatedToPlayer.has(normId(m)));
    let appearances = 0;
    const counted = new Set<Id>();
    for (const m of members) {
      const cm = normId(m);
      if (counted.has(cm)) continue;
      counted.add(cm);
      appearances += appearanceCount.get(cm) || 0;
    }
    selected.push({
      id: repId,
      name: index.entityName(repId),
      mind,
      cluster: members,
      activeHere,
      authored,
      namedHit,
      hasPlayerRel,
      appearances,
    });
  }

  return selected
    .sort((a, b) =>
      Number(b.activeHere) - Number(a.activeHere)
      || Number(b.authored) - Number(a.authored)
      || Number(b.namedHit) - Number(a.namedHit)
      || Number(b.hasPlayerRel) - Number(a.hasPlayerRel)
      || (b.appearances - a.appearances)
      || Number(b.mind.deliberation === 'habitual') - Number(a.mind.deliberation === 'habitual')
      || a.name.localeCompare(b.name, 'zh-Hans-CN'),
    )
    .slice(0, MIND_PLAN_MAX)
    .map(({ id, mind, cluster }) => ({ id, mind, cluster }));
}

/** Tolerantly resolve a model-returned mind plan `id` against `plannedIds` (exact id -> canonical/cluster id ->
 *  bracketed id -> unique entityName/alias match), preventing valid thoughts from being silently dropped when
 *  a model writes a character's name or alias instead of the raw hex ID. */
export function resolvePlannedMindId(
  rawId: string,
  plannedIds: readonly Id[],
  index: WorldIndex,
): Id | null {
  const trimmed = String(rawId || '').trim();
  if (!trimmed || !plannedIds.length) return null;
  if (plannedIds.includes(trimmed)) return trimmed;

  // Handle "Name [id]" format models occasionally echo from prompt context
  const bracketId = /\[([^\]]+)\]\s*$/.exec(trimmed)?.[1]?.trim();
  if (bracketId && plannedIds.includes(bracketId)) return bracketId;

  const normOf = (x: Id) => {
    try { return playerIdentityId(index, canonicalEntityId(index, x)); } catch { return x; }
  };
  const canon = normOf(bracketId || trimmed);
  for (const pid of plannedIds) {
    if (normOf(pid) === canon) return pid;
    const cluster = index.mindClusterOf(pid);
    if (cluster.includes(trimmed) || cluster.includes(canon) || (bracketId && cluster.includes(bracketId))) {
      return pid;
    }
  }

  // Match by entityName or pack/runtime alias (case-insensitive, stripped of trailing bracket hints)
  const needle = stripTrailingBracketModifiers(trimmed.replace(/\s*\[[^\]]+\]\s*$/, '')).toLowerCase();
  if (!needle) return null;
  const nameMatches: Id[] = [];
  for (const pid of plannedIds) {
    const names = new Set<string>();
    const addLabel = (s: unknown) => {
      if (typeof s !== 'string') return;
      const t = s.trim().toLowerCase();
      if (t) names.add(t);
      const stripped = stripTrailingBracketModifiers(s).toLowerCase();
      if (stripped) names.add(stripped);
    };
    addLabel(index.entityName(pid));
    for (const cm of index.mindClusterOf(pid)) {
      addLabel(index.entityName(cm));
      const pe = index.pack.entities.get(cm);
      if (pe) { addLabel(pe.name); for (const a of pe.aliases || []) addLabel(a); }
      const re = index.state.runtimeEntities.get(cm);
      if (re) { addLabel(re.name); for (const a of re.aliases || []) addLabel(a); }
    }
    if (names.has(needle)) nameMatches.push(pid);
  }
  return nameMatches.length === 1 ? nameMatches[0] : null;
}

/** M28.13: Map story-mode `<ce_inner_voice>` entries onto canonical non-player person entity IDs
 *  using the post-turn overlay index (so newly introduced runtime characters are resolved too).
 *  Strictly excludes the player (and same_body alter-egos) as well as generic/anonymous mobs
 *  unless they have explicit authored `aspects.mind`. */
export function resolveStoryInnerVoicesToMindPlans(
  entries: readonly StoryInnerVoiceEntry[],
  index: WorldIndex,
  opts: {
    playerId?: Id | null;
    presentIds?: readonly Id[];
    indirectIds?: readonly Id[];
    sceneIds?: readonly Id[];
  } = {},
): Map<Id, TurnMindPlanNote> {
  const out = new Map<Id, TurnMindPlanNote>();
  if (!entries.length) return out;

  const normId = (raw: Id): Id => {
    try { return playerIdentityId(index, canonicalEntityId(index, raw)); } catch { return raw; }
  };

  const playerIds = new Set<Id>();
  const addPlayer = (raw?: Id | null) => {
    if (!raw) return;
    playerIds.add(raw);
    const canon = canonicalEntityId(index, raw);
    if (canon) playerIds.add(canon);
    const mapped = normId(raw);
    if (mapped) playerIds.add(mapped);
    for (const b of index.bodyClusterOf(mapped || canon || raw)) playerIds.add(b);
  };
  addPlayer(opts.playerId);
  addPlayer(index.playerId);
  addPlayer(playerIdentitySource(index));

  const activeSet = new Set<Id>();
  for (const raw of [...(opts.presentIds || []), ...(opts.indirectIds || [])]) {
    if (!raw) continue;
    const cid = normId(raw);
    if (cid) activeSet.add(cid);
  }
  const sceneSet = new Set<Id>();
  for (const raw of opts.sceneIds || []) {
    if (!raw) continue;
    const cid = normId(raw);
    if (cid) sceneSet.add(cid);
  }

  const allPersonIds = new Set<Id>();
  for (const e of index.pack.entities.values()) {
    if (e.kind === 'person') allPersonIds.add(normId(e.id));
  }
  for (const e of index.state.runtimeEntities.values()) {
    if (e.kind === 'person') allPersonIds.add(normId(e.id));
  }
  for (const id of activeSet) if (index.entityExists(id) && index.entityKind(id) === 'person') allPersonIds.add(id);
  for (const id of sceneSet) if (index.entityExists(id) && index.entityKind(id) === 'person') allPersonIds.add(id);

  const labelsByPerson = new Map<Id, Set<string>>();
  for (const pid of allPersonIds) {
    const names = new Set<string>();
    const addLabel = (s: unknown) => {
      if (typeof s !== 'string') return;
      const t = s.trim().toLowerCase();
      if (t) names.add(t);
      const stripped = stripTrailingBracketModifiers(s).toLowerCase();
      if (stripped) names.add(stripped);
    };
    addLabel(pid);
    addLabel(index.entityName(pid));
    for (const cm of index.mindClusterOf(pid)) {
      addLabel(cm);
      addLabel(index.entityName(cm));
      const pe = index.pack.entities.get(cm);
      if (pe) { addLabel(pe.name); for (const a of pe.aliases || []) addLabel(a); }
      const re = index.state.runtimeEntities.get(cm);
      if (re) { addLabel(re.name); for (const a of re.aliases || []) addLabel(a); }
    }
    labelsByPerson.set(pid, names);
  }

  const pickBest = (candidates: Id[]): Id | null => {
    const uniqCands = uniq(candidates.map(normId)).filter((id) => index.entityExists(id) && index.entityKind(id) === 'person');
    if (!uniqCands.length) return null;
    if (uniqCands.length === 1) return uniqCands[0];
    const inActive = uniqCands.filter((id) => activeSet.has(id));
    if (inActive.length === 1) return inActive[0];
    const inScene = uniqCands.filter((id) => sceneSet.has(id));
    if (inScene.length === 1) return inScene[0];
    return null;
  };

  const resolveOne = (rawName: string): Id | null => {
    const trimmed = String(rawName || '').trim();
    if (!trimmed) return null;
    const bracketId = /\[([^\]]+)\]\s*$/.exec(trimmed)?.[1]?.trim();
    for (const cand of [bracketId, trimmed]) {
      if (cand && index.entityExists(cand) && index.entityKind(cand) === 'person') {
        return normId(cand);
      }
    }
    const cleanText = trimmed.replace(/\s*\[[^\]]+\]\s*$/, '').trim();
    const needles = uniq([
      cleanText.toLowerCase(),
      stripTrailingBracketModifiers(cleanText).toLowerCase(),
    ].filter(Boolean));
    const exactMatches: Id[] = [];
    for (const [pid, labelSet] of labelsByPerson.entries()) {
      if (needles.some((n) => labelSet.has(n))) exactMatches.push(pid);
    }
    const pickedExact = pickBest(exactMatches);
    if (pickedExact) return pickedExact;
    for (const q of uniq([cleanText, stripTrailingBracketModifiers(cleanText)].filter(Boolean))) {
      const whoHits = index.whoIs(q).filter((id) => index.entityExists(id) && index.entityKind(id) === 'person');
      const pickedWho = pickBest(whoHits);
      if (pickedWho) return pickedWho;
    }
    return null;
  };

  const seenClusters = new Set<string>();
  for (const entry of entries) {
    if (out.size >= MIND_PLAN_MAX) break;
    const cid = resolveOne(entry.name);
    if (!cid || playerIds.has(cid)) continue;
    const hasAuthoredMind = !!READ_PEOPLE(index, cid).mind;
    if (!hasAuthoredMind && isGenericOrAnonymousPerson(index, cid)) continue;
    const cKey = mindClusterKey(index, cid);
    if (seenClusters.has(cKey)) continue;
    seenClusters.add(cKey);
    const note: TurnMindPlanNote = {
      entityId: cid,
      ...(entry.innerVoice ? { innerVoice: entry.innerVoice } : {}),
      wants: entry.wants || '',
      move: entry.move || '',
      hiddenThoughts: [],
      shownCues: [],
    };
    if (note.innerVoice || note.wants || note.move) {
      out.set(cid, note);
    }
  }
  return out;
}

export interface GearUpdateItem {
  entity_id: Id;
  outfit?: string | null;
  equipment?: string | string[] | null;
  carried?: string | string[] | null;
}

export interface GearOut {
  updates: GearUpdateItem[];
}

export interface CurrentGearSnapshot {
  outfit: string | null;
  equipment: string[];
  carried: string[];
}

function cleanGearString(raw: unknown, maxLen = 360): string {
  return String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function normalizeGearItemList(raw: unknown, maxItems = 16): string[] {
  const parts: string[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const s = cleanGearString(item, 120);
      if (s) parts.push(s);
    }
  } else if (typeof raw === 'string') {
    const cleaned = raw.trim();
    if (cleaned) {
      for (const seg of cleaned.split(/[、，,;；\n]+/)) {
        const s = cleanGearString(seg, 120);
        if (s) parts.push(s);
      }
    }
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of parts) {
    const key = s.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
    if (out.length >= maxItems) break;
  }
  return out;
}

function sameStringList(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const sa = [...a].sort();
  const sb = [...b].sort();
  for (let i = 0; i < sa.length; i++) {
    if (sa[i] !== sb[i]) return false;
  }
  return true;
}

/** Convert validated `gear` task output into standard `FactDelta` entries (`outfit` / `equipment` / `carried`,
 *  `until: 'lasting'`), strictly restricted to allowed `targetIds` and skipping redundant no-op writes. */
export function buildGearFactDeltas(
  updates: readonly GearUpdateItem[],
  allowedTargetIds: ReadonlySet<Id>,
  currentByEntity: ReadonlyMap<Id, CurrentGearSnapshot>,
  resolveId: (rawId: Id) => Id = (x) => x,
): FactDelta[] {
  const deltas: FactDelta[] = [];
  const seenEntityPred = new Set<string>();
  for (const item of updates || []) {
    if (!item || typeof item.entity_id !== 'string') continue;
    const rawId = item.entity_id.trim();
    if (!rawId) continue;
    const entityId = allowedTargetIds.has(rawId) ? rawId : resolveId(rawId);
    if (!allowedTargetIds.has(entityId)) continue;
    const prev = currentByEntity.get(entityId) ?? { outfit: null, equipment: [], carried: [] };

    if (item.outfit !== undefined && item.outfit !== null) {
      const key = `${entityId}|outfit`;
      if (!seenEntityPred.has(key)) {
        const nextOutfit = clothingOnly(cleanGearString(item.outfit, 360));
        if (nextOutfit !== null) seenEntityPred.add(key);
        if (nextOutfit === '') {
          if (prev.outfit) deltas.push({ op: 'unset', entity_id: entityId, predicate: 'outfit' });
        } else if (nextOutfit !== null && nextOutfit !== prev.outfit) {
          deltas.push({ op: 'set', entity_id: entityId, predicate: 'outfit', value: nextOutfit, until: 'lasting' });
        }
      }
    }

    if (item.equipment !== undefined && item.equipment !== null) {
      const key = `${entityId}|equipment`;
      if (!seenEntityPred.has(key)) {
        seenEntityPred.add(key);
        const nextEquip = normalizeGearItemList(item.equipment, 16);
        if (nextEquip.length === 0) {
          if (prev.equipment.length > 0) deltas.push({ op: 'unset', entity_id: entityId, predicate: 'equipment' });
        } else if (!sameStringList(nextEquip, prev.equipment)) {
          deltas.push({ op: 'set', entity_id: entityId, predicate: 'equipment', value: nextEquip, until: 'lasting' });
        }
      }
    }

    if (item.carried !== undefined && item.carried !== null) {
      const key = `${entityId}|carried`;
      if (!seenEntityPred.has(key)) {
        seenEntityPred.add(key);
        const nextCarried = normalizeGearItemList(item.carried, 20);
        if (nextCarried.length === 0) {
          if (prev.carried.length > 0) deltas.push({ op: 'unset', entity_id: entityId, predicate: 'carried' });
        } else if (!sameStringList(nextCarried, prev.carried)) {
          deltas.push({ op: 'set', entity_id: entityId, predicate: 'carried', value: nextCarried, until: 'lasting' });
        }
      }
    }
  }
  return deltas;
}

export interface EngineSettings {
  /** Copilot: the player's own instructions for it ('' = the default text). */
  copilotPrompt: string;
  maxOrdinaryPlanner: number;
  forcedPlannerAttempt: boolean;
  maxRepairs: number;
  taskTimeoutMs: number;
  draftTimeoutMs: number;
  budgetChars: number;
  horizonMinutes: number;
  readyWindowMinutes: number;
  opportunityWindowMinutes: number;
  /** How long to wait for a busy scene tracker. */
  trackerWaitMs: number;
  /** Take the scene tracker's story time as the start of each new reply when the host has one and it is fresh. */
  followTrackerTime: boolean;
  debug: boolean;
  /** Optional reply-length target for story drafts and repairs, e.g. "正文约800~1200字"; '' = none. */
  replyLength: string;
  /** Scene grouping: beats of the same ongoing scene continue one 本局事件 box instead of each making a new one. */
  sceneGrouping: boolean;
  /** On a day with no canon event left, the world offers a small job that fits the player's background. */
  quietDayJobs: boolean;
  /** 主动敌对: the setting's own dangers reach the player where and when the pack has them (grudges come regardless). */
  dangers: boolean;
  /** How often a danger comes (low halves the pack's chance, high doubles it). */
  dangerLevel: DangerLevel;
  /** What the GM may write for the player character (dialogue, reactions, small actions...; see voice.ts). */
  playerVoice: PlayerVoice;
  /** 允许 NPC 用能力读到我的秘密: a power that perceives (a mind reader) reaches the player character's secrets. */
  secretsReadable: boolean;
  /** 角色盘算: before each reply, the people in the scene who think before they act get their moves planned in a
   *  call of their own (their 思考方式 from the pack). */
  mindPlans: boolean;
  /** M28.13: How inner voices & character plans are generated ('separate' dedicated mind call vs 'story' hidden tag in main GM reply). */
  mindSource: MindSourceMode;
  /** M28.13b: When mindSource === 'story', auto-detect and reuse native card/preset inner voices without injecting <ce_inner_voice>. */
  mindReuseNative: boolean;
  /** M28.13b: Optional comma/space-separated custom XML tag or variable field names for native inner-voice detection (max 200 chars). */
  mindNativeHints: string;
  /** Marks out-of-character parts of the player's message ("(OOC: if A, then B)"); '' = no OOC parsing. */
  oocKeyword: string;
  /** 战斗分析: how far from the fighters the combat graph is walked (links), up to which distance a node is given
   *  whole (further ones as their gist), and how many characters of it at most. */
  combatMaxDepth: number;
  combatFullDepth: number;
  combatBudgetChars: number;
  /** Lookahead window for ordered original-line progression (0 = strict single pointer). */
  orderLookahead?: number;
  /** Lookahead window for AI alignment candidates beyond the current frontier (0 = none). */
  alignmentLookahead?: number;
  /** Default director narrative pacing tier for new chats ('slow' | 'episodic' | 'chapter'). */
  narrativePacing: NarrativePacing;
  /** Default Living World offscreen evolution mode for new chats ('auto' | 'manual' | 'off'). */
  livingWorldMode: LivingWorldMode;
  /** M21: inject compact <=320-char blind-safe macro faction brief into GM context on cross-faction/conflict scenes (default true). */
  factionBriefContext?: boolean;
  /** Default policy for original HARD anchors ('causal' default | 'strict' | 'sandbox'). */
  hardAnchorPolicy?: HardAnchorPolicy;
  /** M28.12: auto-track player & active cast outfit/equipment/carried facts at turn commit (default true; non-fatal). */
  gearSyncEnabled?: boolean;
  /** M28.15: auto-route multi-era / mutually-exclusive lorebook character variants in memory per chat (default true; zero disk writes). */
  loreVariantRouting?: boolean;
}

export interface CausalBackfillBatch {
  eventIds: Id[];
  occurrenceIds: string[];
  byEvent?: { eventId: Id; occurrenceIds: string[] }[];
  estimatedInputTokens: number;
}

export interface CausalBackfillPreview {
  policy: HardAnchorPolicy;
  deterministicHits: Array<{
    eventId: Id;
    title: string;
    effective: 'HARD' | 'SOFT' | 'FREE';
    tier: ErosionTier;
    reasons: string[];
  }>;
  candidateHardCount: number;
  matchedOccurrenceCount: number;
  batchCount: number;
  estimatedInputTokens: number;
  batches: CausalBackfillBatch[];
}

export interface CausalBackfillResult {
  deterministicCount: number;
  semanticApplied: number;
  semanticRejected: number;
  batchesRun: number;
  changedEventIds: Id[];
}

const HARD_ANCHOR_POLICIES: ReadonlySet<string> = new Set<HardAnchorPolicy>(['causal', 'strict', 'sandbox']);
function normalizeHardAnchorPolicy(v: unknown): HardAnchorPolicy {
  return typeof v === 'string' && HARD_ANCHOR_POLICIES.has(v) ? (v as HardAnchorPolicy) : 'causal';
}

/** Enriched Living World view returned by `CanonEngine.livingWorldView()`. */
export interface EngineLivingWorldView extends LivingWorldView {
  nsfwMode: boolean;
  busy: boolean;
  nowTick: number;
  originDate: { y: number; m: number; d: number } | null;
}

/** Rewindable recent floor/event milestone returned in `CanonEngine.temporalSummary()`. */
export interface TemporalMilestoneOption {
  tick: number;
  label: string;
  title: string;
  messageId: string | null;
  floorIndex?: number;
  kind: 'floor' | 'occurrence' | 'start';
}

/** Selectable companion/traveler entry returned in `CanonEngine.temporalSummary()`. */
export interface TemporalCandidateTraveler {
  entityId: Id;
  name: string;
  isPlayer: boolean;
  defaultChecked: boolean;
  inScene: boolean;
}

/** Read-only M28 temporal summary view returned by `CanonEngine.temporalSummary()`. */
export interface TemporalSummaryView {
  epoch: number;
  saveAnchor: SafeSaveAnchor | null;
  activeExcursion: ActiveExcursionState | null;
  ghostConduits: GhostConduitArchive[];
  trialStubs: TrialStubArchive[];
  fogSegments: FutureFogSegment[];
  transitCorridors: TransitCorridorRecord[];
  travelerMemories: TravelerMemoryEntry[];
  recentMilestones: TemporalMilestoneOption[];
  candidateTravelers: TemporalCandidateTraveler[];
}

/** Output budget for analysis of a text: structured output grows with the analyzed text (~3 tokens per CJK character). */
const outputBudget = (text: string) => Math.min(16384, Math.max(4096, 2048 + String(text || '').length * 4));

/** The people of the story's events under way now or starting within three hours (not yet over), nearest first: who
 *  may be about here (live: the silver-haired nun on the rooftops an hour before 「茵蒂克丝坠落阳台」 was nobody, as
 *  茵蒂克丝 was in nothing the message or the story so far had named). */
export function peopleOfNow(index: WorldIndex, tick = index.state.clock.lo): Id[] {
  const L = index.pack;
  return uniq(eventsOfNow(L, index.state, tick).flatMap((id) => L.events.get(id)!.entity_ids.filter((x) => L.entities.get(x)?.kind === 'person')));
}

/** Whether a reading's reference with one candidate says whom its words mean (称呼): words that describe them or are
 *  another name of theirs (mode indirect or alias) — not a pronoun, and not words the reading called "direct" that are
 *  no name of theirs (live: 「公园的自动贩卖机」, the machine in the park, was the park "directly", and the next message's
 *  「机器」 the park too) — of the kind the reading says they are (a person, a place, an object, an organization). */
export function bindable(index: WorldIndex, mode: string | undefined, kind: string | undefined, words: string, id: Id): boolean {
  if (mode !== 'indirect' && mode !== 'alias') return false;
  if (index.isNameOf(words, id) || (mode === 'indirect' && !describes(words))) return false;
  // (words that are something else — an ability, "光之实体" — are not a person, place, object or organization: live, the
  // player's own power was written down as the player character)
  const k = index.entityKind(id), four = ['person', 'place', 'object', 'organization'];
  return !kind || (four.includes(kind) ? k === kind : !four.includes(k));
}

/** An id the model gave: as it is when it is one; else, read as a name ("index-librorum-prohibitorum"), the one entity
 *  it names; else none. */
export function candidateId(index: WorldIndex, x: string): Id | null {
  if (index.entityExists(x) || index.pack.events.has(x) || index.state.occurrences.has(x)) return x;
  return index.whoOne(x.replace(/[-_.]+/g, ' ').trim());
}

const BACKFILL_CHECKPOINT_EVERY = 10;

const TASK_LABEL: Record<string, string> = { extract_user: 'reading the player message', discover: 'finding references', evaluate: 'checking consistency', plan: 'planning', adjudicate: 'offscreen events', impact: 'impact check', profile: 'reading the Persona', integrate: 'how the world reacts to the player', foreknow: 'what the people with you have planned', leap: 'planning the time leap', world_check: 'checking the lorebook against this game', mind: 'what the people here think and plan', relate: 'how the relations change', combat: 'judging the fight', combat_fill: 'what the fighters are', combat_who: 'who the fighters are', persona_abilities: 'reading what your character can do', world_changes: 'reading this game world changes', world_confirm: 'a second look at a rewrite of this game world', living_world: '活世界演化' };

const TASK_LABEL_ZH: Record<string, string> = {
  extract_user: '解析玩家消息',
  discover: '检索引用与线索',
  evaluate: '核对一致性',
  plan: '规划本轮剧情',
  adjudicate: '裁定幕后事件',
  impact: '评估事件影响',
  profile: '读取玩家人设',
  integrate: '分析世界对玩家的反应',
  foreknow: '判断同行者计划',
  leap: '规划时间跳跃',
  world_check: '核对世界书与本局设定',
  mind: '推演角色盘算',
  relate: '结算人物关系变化',
  combat: '裁定战斗结果',
  combat_fill: '补充参战角色能力',
  combat_who: '识别参战双方',
  persona_abilities: '读取主角能力设定',
  world_changes: '读取本局世界变动',
  world_confirm: '复核本局世界改写',
  living_world: '活世界演化',
  digest: '整理事件摘要',
  affiliations: '核对阵营归属',
  ends: '核对持续状态期限',
  copilot: '协作助手分析',
};

export function taskStatusLabel(task: string, lang: Lang = getLang()): string {
  return lang === 'zh' ? (TASK_LABEL_ZH[task] || TASK_LABEL[task] || task) : (TASK_LABEL[task] || task);
}

export interface BackfillProgress {
  current: number;         // 1-based active message position
  total: number;           // total active messages to examine
  percent: number;         // 0..100 integer
  role: 'user' | 'assistant';
  floor?: number;          // raw 1-based floor index when skipped messages exist
  totalFloors?: number;    // raw transcript length when skipped messages exist
  checkpointEvery: number; // 10 (matches auto-save interval)
  task?: string;           // localized current sub-task label
}

export function computeBackfillProgress(params: {
  issueIndex: number;
  entriesLength: number;
  role: 'user' | 'assistant';
  skippedBefore?: number;
  skippedTotal?: number;
  task?: string;
}): BackfillProgress {
  const skippedBefore = Math.max(0, params.skippedBefore ?? 0);
  const skippedTotal = Math.max(0, params.skippedTotal ?? 0);
  const hasSkipped = skippedTotal > 0;
  const current = Math.max(1, hasSkipped ? params.issueIndex - skippedBefore + 1 : params.issueIndex + 1);
  const total = Math.max(current, hasSkipped ? params.entriesLength - skippedTotal : params.entriesLength);
  const percent = Math.min(100, Math.max(0, Math.round((current / Math.max(1, total)) * 100)));
  return {
    current,
    total,
    percent,
    role: params.role,
    ...(hasSkipped ? { floor: params.issueIndex + 1, totalFloors: params.entriesLength } : {}),
    checkpointEvery: BACKFILL_CHECKPOINT_EVERY,
    ...(params.task ? { task: params.task } : {}),
  };
}

export function formatBackfillProgressBase(progress: BackfillProgress, lang: Lang = getLang()): string {
  if (lang === 'zh') {
    const roleLabel = progress.role === 'user' ? '玩家消息' : 'AI 回复';
    if (progress.floor != null && progress.totalFloors != null) {
      return `正在补读旧存档：第 ${progress.current} / ${progress.total} 条（原第 #${progress.floor} / ${progress.totalFloors} 楼 · ${roleLabel}）`;
    }
    return `正在补读旧存档：第 ${progress.current} / ${progress.total} 楼（${roleLabel}）`;
  }
  const roleLabel = progress.role === 'user' ? 'player' : 'GM';
  if (progress.floor != null && progress.totalFloors != null) {
    return `Examining message ${progress.current}/${progress.total} (#${progress.floor}/${progress.totalFloors}, ${roleLabel})`;
  }
  return `Examining message ${progress.current}/${progress.total} (${roleLabel})`;
}

function sameBackfillProgress(a: BackfillProgress | undefined, b: BackfillProgress | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.current === b.current &&
    a.total === b.total &&
    a.percent === b.percent &&
    a.role === b.role &&
    a.floor === b.floor &&
    a.totalFloors === b.totalFloors &&
    a.checkpointEvery === b.checkpointEvery &&
    a.task === b.task
  );
}

let liveBackfillProgress: BackfillProgress | undefined;
const backfillProgressListeners = new Set<(progress: BackfillProgress | undefined) => void>();

export function currentBackfillProgress(): BackfillProgress | undefined {
  return liveBackfillProgress ? { ...liveBackfillProgress } : undefined;
}

export function subscribeBackfillProgress(fn: (progress: BackfillProgress | undefined) => void): () => void {
  backfillProgressListeners.add(fn);
  return () => { backfillProgressListeners.delete(fn); };
}

function publishLiveBackfill(next: BackfillProgress | undefined): void {
  const snapshot = next ? { ...next } : undefined;
  if (sameBackfillProgress(liveBackfillProgress, snapshot)) return;
  liveBackfillProgress = snapshot;
  for (const fn of backfillProgressListeners) {
    try { fn(snapshot ? { ...snapshot } : undefined); } catch { /* monitor errors must never break engine */ }
  }
}

/** Length and provider stats of the published reply, shown after the turn timings. */
export interface ReplyStats { chars: number; finish?: string; outputTokens?: number; reasoningTokens?: number; maxTokens?: number }
/** Characters as a reader counts them: everything except whitespace. */
/** $0.0352 / $1.24: four decimals below 10 cents, so a cheap turn does not read as $0.00. */
export const formatUsd = (v: number) => `$${v < 0.1 ? v.toFixed(4) : v < 10 ? v.toFixed(3) : v.toFixed(2)}`;
export const replyChars = (text: string) => String(text || '').replace(/\s+/g, '').length;
/** Reason tag for user-triggered per-chat silent lorebook mutes (preserved across recheckWorld). */
export const LOCAL_LORE_MUTE_REASON = '本局世界书批量屏蔽';

export const DEFAULT_SETTINGS: Required<EngineSettings> = {
  copilotPrompt: '',
  maxOrdinaryPlanner: 2,
  forcedPlannerAttempt: true,
  maxRepairs: 2,
  taskTimeoutMs: 300000,
  draftTimeoutMs: 300000,
  budgetChars: 60000,
  horizonMinutes: 3 * 1440,
  readyWindowMinutes: 1440,
  opportunityWindowMinutes: 720,
  trackerWaitMs: 60000,
  followTrackerTime: true,
  debug: false,
  replyLength: '',
  sceneGrouping: false,
  quietDayJobs: true,
  dangers: true,
  dangerLevel: 'medium',
  playerVoice: { ...DEFAULT_PLAYER_VOICE },
  secretsReadable: true,
  mindPlans: true,
  mindSource: DEFAULT_MIND_SOURCE,
  mindReuseNative: DEFAULT_MIND_REUSE_NATIVE,
  mindNativeHints: '',
  oocKeyword: 'OOC',
  combatMaxDepth: 3,
  combatFullDepth: 2,
  combatBudgetChars: 9000,
  orderLookahead: 2,
  alignmentLookahead: 2,
  narrativePacing: DEFAULT_NARRATIVE_PACING,
  livingWorldMode: DEFAULT_LIVING_WORLD_MODE,
  factionBriefContext: true,
  hardAnchorPolicy: 'causal',
  gearSyncEnabled: true,
  loreVariantRouting: true,
};

/** Standard state predicates overlaid in memory for eventless/original-line packs without altering packHash. */
const CORE_PREDICATES: readonly PackPredicate[] = [
  { id: 'alive', description: 'Whether a character is alive.', value_type: 'boolean' },
  { id: 'status', description: 'Current availability or physical status of the entity.', value_type: 'string' },
  { id: 'condition', description: 'Current notable condition affecting the entity.', value_type: 'string' },
  { id: 'location', description: 'Current location of the entity.', value_type: 'string' },
  { id: 'holder', description: 'Entity currently holding or carrying this object.', value_type: 'entity_ref' },
  { id: 'members', description: 'Entities currently belonging to this organization or group.', value_type: 'entity_set' },
  { id: 'leader', description: 'Entity currently leading this organization or group.', value_type: 'entity_ref' },
];

/** Maximum un-interpreted non-system messages allowed to auto-reconcile passively on chat load without explicit user confirmation. */
export const AUTO_RECONCILE_MODEL_LIMIT = 0;

type ReconcileOptions = {
  /** Omission means local replay only, even for a short chat. */
  allowModel?: boolean;
  signal?: AbortSignal;
  excludeLastAssistant?: boolean;
};
type ReconcileRun = ReconcileOptions & {
  skipUnchangedLoad?: boolean;
  assertScope?: () => void;
  save?: () => Promise<void>;
};

export type OpPhase = 'idle' | 'reconciling' | 'planning' | 'generating' | 'validating' | 'committing' | 'awaiting' | 'error' | 'conflict' | 'disabled';

export interface StatusInfo {
  phase: OpPhase;
  message: string;
  errorKind?: RecoveryErrorKind;
  canRetry: boolean;
  canCancel: boolean;
  pendingBackfillCount?: number;
  historyDivergenceIndex?: number;
  backfill?: BackfillProgress;
}


/** A time jump longer than this is not used to announce canon events (a typo or a misread date). */
const MAX_TIME_JUMP_MINUTES = 7 * 1440;

export interface ExtractUserOut {
  statements: {
    kind: string; quote: string; summary: string; entities?: string[]; facts?: { entity_id: string; predicate: string; value: never; until?: unknown }[]; event_id?: string | null; time?: { day: number; minute: number } | null; ambiguous?: boolean;
    stance?: string | null; scope_kind?: string | null; scope_ref?: string | null; scope_label?: string | null; until?: { day: number; minute: number } | null;
  }[];
  references: { phrase: string; quote: string; kind: 'entity' | 'event'; mode?: string; ref_kind?: string; candidates?: string[] }[];
  scene_entities?: string[];
  fight?: FightOut | null;
  scene_groups?: string[] | null;
}

interface DiscoverOut {
  references: { id: string; quote: string; phrase: string; ref_kind: string; mode?: string; assertion: string; temporal: string; candidate_ids?: string[] }[];
  claims: { id: string; quote: string; kind: string; entity_phrases?: string[]; assertion: string; expected?: { entity_id: string; predicate: string; value: unknown } | null }[];
}

export interface OperationTrace {
  operationId: string;
  op: OpType;
  /** draft/warnings: only in debug mode (in memory, never saved with the chat). */
  attempts: { candidateHash: string; violations: string[]; coverageGaps: string[]; manifestId: string; draft?: string; warnings?: string[] }[];
  prompts: { kind: string; text: string }[];
  outcome: 'committed' | 'failed' | 'cancelled' | 'stale';
  error?: string;
}

const MAX_MANIFESTS = 40;

/** Resent model outputs vs. small automatic fixes (a field set to empty and the rest kept, no extra call).
 *  Fixes are grouped by kind with a count, so a turn with many similar fixes stays readable. */
export function splitRejects(all: string[]): { rejects: string[]; fixes: string[] } {
  const fixes = new Map<string, number>();
  const sample = new Map<string, string>();
  const rejects: string[] = [];
  for (const r of all) {
    const m = r.match(/^(\w+): kept after a fix: (.*)$/s);
    // a dropped item loses something the reply said: keep it with the real problems
    if (!m || /^dropped/.test(m[2])) { rejects.push(r); continue; }
    const k = `${m[1]}: ${m[2].replace(/\/\d+\//g, '/#/').replace(/: [{["].*$/s, '').slice(0, 140)}`;
    fixes.set(k, (fixes.get(k) || 0) + 1);
    // one example of the value that was replaced
    const v = m[2].match(/\): ([{["].*)$/s);
    if (v && !sample.has(k)) sample.set(k, v[1].slice(0, 120));
  }
  return { rejects: rejects.slice(-6).map(r => r.slice(0, 220)), fixes: [...fixes].map(([k, n]) => `${n > 1 ? `${k} ×${n}` : k}${sample.has(k) ? ` (e.g. ${sample.get(k)})` : ''}`).slice(0, 6) };
}

/** An event closed by the reply that shows beats of it: those beats are part of its result (main story, not after
 *  story), and the result links them by their final ids (the closing was judged from a first review's beats). */
function mergeClosingBeats(reply: RecordDraft[], closing: RecordDraft[], committed: WorldState) {
  for (const r of closing) {
    const e = r.packEventId, occ = r.occurrences?.[0];
    if (!e || !occ) continue;
    const beats = reply.flatMap((x) => x.occurrences || []).filter((o) => o.inProgressOf === e || o.afterOf === e);
    if (!beats.length) continue;
    for (const b of beats) { b.inProgressOf = e; delete b.afterOf; }
    const ids = beats.map((b) => b.occurrenceId);
    const known = (id: string) => committed.occurrences.has(id) || ids.includes(id);
    occ.causes = [...new Set([...occ.causes.filter(known), ...ids])];
    occ.linkedFrom = [...new Set([...(occ.linkedFrom || []).filter(known), ...ids])];
  }
}

/** Pure UTC month-length and next-month boundary anchor for cross-month LLM date accuracy. */
function calendarAnchor(tick: number, origin: { y: number; m: number; d: number } | null): { month_days: number; next_month_start: string } | null {
  if (!origin) return null;
  const baseMs = Date.UTC(origin.y, origin.m - 1, origin.d);
  if (!Number.isFinite(baseMs)) return null;
  const day = Math.floor(tick / 1440);
  const cur = new Date(baseMs + day * 86400000);
  const y = cur.getUTCFullYear();
  const m = cur.getUTCMonth();
  const monthDays = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const nextStartMs = Date.UTC(y, m + 1, 1);
  const nextDay = Math.round((nextStartMs - baseMs) / 86400000);
  const nextDt = new Date(nextStartMs);
  const nextLabel = `${nextDt.getUTCFullYear()}-${String(nextDt.getUTCMonth() + 1).padStart(2, '0')}-01 (D${nextDay})`;
  return { month_days: monthDays, next_month_start: nextLabel };
}

/** How the panel names where the player stands with an organization. */
const ORG_STANDING_ZH = { member: '成员', joined_in_play: '成员（剧情中加入）', left_in_play: '已离开（剧情中）', not_joined_yet: '尚未加入', former: '前成员' } as const;
const ORG_STANDING_EN = { member: 'member', joined_in_play: 'member (joined in play)', left_in_play: 'left (in play)', not_joined_yet: 'not joined yet', former: 'former member' } as const;

// Every maintenance mutation needs complete readback, including unbind.
type MaintenanceSave = Omit<Partial<SaveExpectation>, 'requireFullReadback'> & {
  activeCampaign?: CampaignData | null;
  skipRollbackOnFailure?: boolean;
};

export class CanonEngine {
  host: HostPort;
  settings: EngineSettings;
  legacyWorkshopActive = false;
  gameplaySource(key: GameplayKey) {
    return gameplaySource(this.campaign(),key,this.legacyWorkshopActive);
  }
  status: StatusInfo = { phase: 'idle', message: '', canRetry: false, canCancel: false };
  /** A message to the user in the UI language (Chinese unless English is chosen, as the panel). */
  private tr(zh: string, en: string): string { return (this.settings as { uiLang?: string }).uiLang === 'en' ? en : zh; }
  epoch = 0;
  private bindingEpoch = 0;
  private packCache: { hash: string; loaded: LoadedPack } | null = null;
  private lastPackOutcome: PackLoadOutcome | null = null;
  private packProbeSeq = 0;
  private memoCache: PackMemo | null = null;
  /** The memo of the chat's pack (runtime/memo.ts), or null without a campaign. */
  memo(): PackMemo | null {
    const c = this.campaign();
    if (!c) return null;
    if (this.memoCache?.packHash !== c.packHash) this.memoCache = new PackMemo(this.host.memo, c.packHash, () => this.host.now(), (m) => this.host.log('warn', `[CanonEngine] ${m}`));
    return this.memoCache;
  }
  /** A model question whose answer depends only on what it is given: an answer kept in the pack's memo for exactly
   *  this question is taken (no call); else it is asked and kept. */
  private async asked<T>(task: TaskName, system: string, input: unknown, call: () => Promise<T>, validate?: (value: T) => void): Promise<T> {
    const m = this.memo();
    await m?.asking(task, system);
    const key = memoKey('call', task, system, input);
    const got = m ? await m.get<T>(key) : undefined;
    if (got !== undefined) { validate?.(got); this.debugLog('task', { kind: 'memo', task }); return got; }
    const out = await call();
    validate?.(out); // Invalid Persona decisions must never become reusable answers.
    await m?.put(key, out, task);
    return out;
  }
  private async flushMemo(): Promise<void> { await this.memoCache?.flush(); }
  /** Discovery result per (operation, text): re-reviewing the same draft against staged history reuses it. */
  private discCache = new Map<string, DiscoverOut>();
  private gmRules(leap = false): string { return narrativePrompt(this.host.promptPolicy?.(), leap ? LEAP_VOICE : playerVoice(this.settings.playerVoice), leap, this.pacing()); }
  /** The player's message split into what the player character says and does, and its OOC directions. */
  private ooc(text: string | undefined) { return splitOoc(text || '', this.settings.oocKeyword); }
  /** GM context: the rules, the packet, and this turn's OOC directions as a hidden note. */
  private gmContext(packetText: string, userText: string | undefined, leap: boolean, choices: string): string {
    const note = oocNote(this.ooc(userText).ooc);
    return this.gmRules(leap) + choices + '\n\n' + packetText + (note ? '\n\n' + note : '');
  }
  /** The note right after the player's message: what the GM writes for the player character, director pacing nudge, and reply length. */
  private lengthNote(leap = false): string {
    const len = String(this.settings.replyLength || '').trim();
    const voice = playerVoice(this.settings.playerVoice);
    const pacing = this.pacing();
    return [
      leap ? '' : voiceTurnNote(voice),
      leap ? '' : pacingTurnNote(pacing, voice),
      len ? replyLengthNote(len, pacing) : '',
    ].filter(Boolean).join('\n');
  }
  /** Active topic-level & legacy binding decisions + recently answered questions enforced by the gate. */
  private bindingDecisionCount(state: WorldState, pack: LoadedPack, tick: number): number {
    const eng = engagementView(state, pack, { sideLines: this.campaign()?.sideLines });
    const boundIds = new Set<string>([
      ...eng.bindingTopics(tick).map((t) => t.current?.recordId || t.topicKey),
      ...eng.binding(tick).map((e) => e.recordId),
    ]);
    return boundIds.size + eng.answers(tick).length;
  }
  /** Entities whose lore the story model needs this turn: the scene, what the player and the last reply
   *  referred to, and the planner's actors. A bounded list, never the whole registry. */
  private loreNames(index: WorldIndex, retrieval: Retrieval, plan: { steps: { status: string; actors: Id[] }[] } | null): string[] {
    const ids: Id[] = [];
    for (const [id, tags] of retrieval.entities) if (tags.has('scene') || tags.has('mentioned')) ids.push(id);
    for (const s of (plan?.steps || []).filter((s) => s.status === 'ready' || s.status === 'proposed').slice(0, 6)) ids.push(...s.actors);
    for (const [id, tags] of retrieval.entities) if (tags.has('causal')) ids.push(id);
    return uniq(ids.map((id) => index.entityName(id)).filter((n) => n && n.length <= 40)).slice(0, 16);
  }
  private rememberDiscovery(key: string, d: DiscoverOut): DiscoverOut {
    if (this.discCache.size > 16) this.discCache.clear();
    this.discCache.set(key, d);
    return d;
  }
  private progressBase = '';
  private progressBackfill: BackfillProgress | undefined;
  private shadow = false;
  /** True while the reconcile step is reading the player's current input (part of the turn, not catch-up). */
  private examiningInput = false;
  /** Per-step durations of the running operation, and the summary of the last finished one. */
  private stepTimes: { started: number; step: string; ms: number; retry?: boolean }[] = [];
  private rejects: string[] = [];
  lastTimings: { op: string; totalMs: number; steps: { step: string; ms: number; count: number; retries: number }[]; ok: boolean; reply?: ReplyStats | null; repairs?: string[][]; rejects?: string[]; fixes?: string[]; tokens?: import('./model').TokenUsage | null; memo?: number; memoStale?: string[] } | null = null;
  private lastReply: ReplyStats | null = null;
  private async timeStep<T>(step: string, p: Promise<T>): Promise<T> {
    const t0 = Date.now();
    const finish = turnLog(this.host.model)?.begin(step);
    try {
      const value = await p;
      if (typeof value === 'string' && !value.trim() && (step === 'draft' || step === 'repair')) finish?.('failed', 'Empty reply');
      else finish?.('ok');
      return value;
    } catch (e) { finish?.('failed', e as Error); throw e; }
    finally { this.stepTimes.push({ started:t0, step, ms: Date.now() - t0 }); }
  }
  /** Lets the user cancel a reconcile that runs outside an operation (chat load, edits). */
  private reconcileAbort: AbortController | null = null;
  private backfillControl?: {signal:AbortSignal; hold:DispatchHold; saved:number; waiting:boolean; valid:()=>boolean};
  get backfillTask() {
    const ctrl=this.backfillControl, progress=this.status.backfill;
    if(!ctrl||!progress||this.opActive||!ctrl.valid())return;
    return {signal:ctrl.signal,progress,saved:ctrl.saved,requested:ctrl.hold.paused,waiting:ctrl.waiting};
  }
  controlBackfill(signal:AbortSignal, action:'pause'|'resume'|'stop') {
    const ctrl=this.backfillControl;
    if(!ctrl||this.backfillTask?.signal!==signal||signal.aborted)return;
    if(action==='stop')this.cancel();
    else if(action==='pause')ctrl.hold.pause();
    else ctrl.hold.resume();
  }
  current: { replay: ReplayResult; index: WorldIndex } | null = null;
  private opActive: { operationId: string; abort: AbortController; fences: Fences | null; op: OpType } | null = null;
  private mutex: Promise<void> = Promise.resolve();
  private listeners = new Set<() => void>();
  lastTrace: OperationTrace | null = null;
  traces: OperationTrace[] = [];
  /** Debug mode: readable report of the last turn, committed or not — why each draft was sent back, with the drafts. */
  lastReport: string | null = null;
  notices: { level: 'info' | 'warn' | 'error'; text: string; at: number }[] = [];
  readonly instanceId = newId('inst');

  constructor(host: HostPort, settings: Partial<EngineSettings> = {}) {
    this.host = host;
    this.settings = { ...DEFAULT_SETTINGS, ...settings };
  }

  onChange(fn: () => void) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  private emit() { for (const f of this.listeners) try { f(); } catch { /* ignore UI errors */ } }
  private syncLiveBackfill(backfill: BackfillProgress | undefined) {
    if (!this.shadow) publishLiveBackfill(backfill);
  }
  private setStatus(phase: OpPhase, message = '', extra: Partial<StatusInfo> = {}) {
    const working = !['idle', 'error', 'conflict', 'disabled'].includes(phase);
    const backfill = phase === 'reconciling' && extra.backfill ? { ...extra.backfill } : undefined;
    const next: StatusInfo = {
      phase,
      message,
      canRetry: false,
      canCancel: working && (!!this.opActive || !!this.reconcileAbort),
      ...extra,
    };
    if (backfill) next.backfill = backfill;
    else delete next.backfill;
    this.status = next;
    this.syncLiveBackfill(backfill);
    this.emit();
  }
  noticeSeq = 0;
  private coverageNoticeShown = false;
  notice(level: 'info' | 'warn' | 'error', text: string) {
    this.noticeSeq++;
    this.notices.push({ level, text, at: this.host.now() });
    if (this.notices.length > 50) this.notices.shift();
    this.emit();
  }

  campaign(): CampaignData | null {
    if (this.pendingUnbindVerification) {
      const cid = this.host.chatId?.();
      if (cid && this.pendingUnbindVerification.chatId === cid) {
        return this.pendingUnbindVerification.quarantinedCampaign;
      }
    }
    const c = this.host.getCampaign();
    return c && c.storageVersion ? c : null;
  }

  isActive(): boolean {
    if (this.hasPendingUnbindVerification()) return false;
    const c = this.campaign();
    return !!c && c.enabled && !this.host.isGroup();
  }

  private editingWorkshop=false;
  private livingWorldBusy = false;
  private turnLivingWorldRecall: { reduced: ReducedLivingWorld; access: PlayerAccess; prefs: LivingWorldPrefs | null; playerId: Id | null } | null = null;
  private pendingTurnMindPlans: Map<Id, TurnMindPlanNote> | null = null;
  private lastTurnMindPlans: { chatId: string; branchId: string; fingerprint: string; plans: Map<Id, TurnMindPlanNote> } | null = null;
  isBusy(): boolean { return this.savingOnly || !!this.opActive || this.editingWorkshop || this.livingWorldBusy; }

  /** Isolated replay. The shadow host cannot publish, access credentials or save a chat. */
  async previewWorkshop(data:CampaignData,entries:SourceEntry[],model:HostPort['model']|undefined,signal:AbortSignal, options:Partial<EngineSettings>={}){
    const refuse=async():Promise<never>=>{throw Error('工作台预演禁止发布消息');};
    const shadow:HostPort={
      getCampaign:()=>data,setCampaign:()=>{throw Error('预演禁止换局');},readTranscript:()=>entries,
      chatId:()=>data.chatId,integrity:()=>data.integrity,isGroup:()=>false,save:async()=>{},
      publish:refuse,restorePrior:refuse,hashAssistant:()=>'',now:()=>Date.now(),log:()=>{},
      promptPolicy:this.host.promptPolicy, reviewText:s=>this.gmProse(s),panelRelations:(s,r)=>this.host.panelRelations?.(withoutSuggestions(s),r)??[],
      sceneTracker:null,persona:()=>({name:'',description:''}),model:model??{runTask:refuse,generateDraft:refuse},
    };
    const sim=new CanonEngine(shadow,{...this.settings,...options});
    sim.legacyWorkshopActive=this.legacyWorkshopActive;
    sim.shadow=true;
    sim.packCache={hash:data.packHash,loaded:this.basePack()};
    await sim.reconcile('workshop',{allowModel:!!model,signal});
    signal.throwIfAborted();
    if(!sim.current)throw Error('预演无法建立本局世界线');
    return sim.current;
  }

  /** Serialize the final verified swap with normal game operations. */
  async installWorkshop(data:CampaignData,projection:NonNullable<CanonEngine['current']>,write:()=>Promise<void>){
    if(this.isBusy()||this.reconcileAbort)throw Error('正在处理消息，请稍后重试');
    if(projection.replay.issue||projection.replay.fingerprint!==data.transcriptFingerprint)throw Error('预演仍有未解决的问题');
    this.editingWorkshop=true;
    try{
      await this.exclusive(async()=>{
        await write();
        if(this.campaign()!==data)return;
        this.current=projection;
        this.overlayCache=null;
        this.setStatus('idle','Ready');
      });
    }finally{this.editingWorkshop=false;this.emit();}
  }

  /** The chat's pack as this game has it: the bound pack with this game's 本局设定 texts overlaid (same hash). */
  pack(): LoadedPack {
    return this.overlaid(this.basePack());
  }

  private overlayCache: { base: LoadedPack; key: string; loaded: LoadedPack } | null = null;
  private overlaid(base: LoadedPack): LoadedPack {
    const c = this.campaign();
    const ws = c?.worldSettings;
    const own = (ws?.overrides || []).filter((o) => o.kind !== 'lore');
    const corePredicates = base.events.size === 0 || !!c?.originalLine?.length;
    const needCore = corePredicates && CORE_PREDICATES.some((p) => !base.predicates.has(p.id));
    const key = (own.length ? hashObject(own.map((o) => [o.id, o.action, o.content, o.originalHash])) : '') + (needCore ? '|core:1' : '') + (c?.referenceOnlyEventIds?.length ? '|refs:'+JSON.stringify(c.referenceOnlyEventIds) : '');
    if (!key) return base;
    if (this.overlayCache?.base !== base || this.overlayCache.key !== key) {
      let loaded = own.length ? overlayPack(base, ws) : base;
      if (needCore) {
        const predicates = new Map(loaded.predicates);
        for (const p of CORE_PREDICATES) if (!predicates.has(p.id)) predicates.set(p.id, p);
        loaded = { ...loaded, predicates };
      }
      this.overlayCache = { base, key, loaded:withReferenceOnly(loaded,c?.referenceOnlyEventIds) };
    }
    return this.overlayCache.loaded;
  }

  private entityUnavailable(index: WorldIndex, tick: number, nameOrId: string): string | undefined {
    const ids = index.entityExists(nameOrId) ? [nameOrId] : index.whoIs(nameOrId);
    if (ids.length !== 1) return undefined;
    const id = ids[0];
    for (const bodyId of index.bodyClusterOf(id)) {
      const alive = factAt(index.state, bodyId, 'alive', { tick });
      if (alive.known && alive.value === false) return '已死亡';
    }
    const st = factAt(index.state, id, 'status', { tick });
    return st.known ? unavailableStatusReason(st.value) : undefined;
  }

  /** Pure read-only transcript snapshot (M30.1a L1): NEVER mutates chat messages, extras, swipe_info, or displayBase. */
  peekTranscript(opts?: { excludeLastAssistant?: boolean }): SourceEntry[] {
    const all = this.host.peekTranscript ? this.host.peekTranscript() : this.host.readTranscript();
    if (opts?.excludeLastAssistant && all.length && all[all.length - 1].role === 'gm') return all.slice(0, -1);
    return all;
  }

  /** Pure read-only pack resolution (M30.1a L1): 0 writes, 0 movePackToStore, 0 cache/status/packUnreadable mutation. */
  async inspectPackReadOnly(
    campaignArg?: CampaignData | null,
    opts?: { bypassCache?: boolean },
  ): Promise<{
    loaded: LoadedPack | null;
    overlaid: LoadedPack | null;
    outcome: PackLoadOutcome;
    presentation: PackStatusPresentation | null;
  }> {
    const c = campaignArg ?? this.campaign();
    if (!c) {
      return {
        loaded: null,
        overlaid: null,
        outcome: { status: 'not_loaded_yet', text: null, transient: true },
        presentation: null,
      };
    }
    const overlayReadOnly = (base: LoadedPack): LoadedPack => {
      const ws = c.worldSettings;
      const own = (ws?.overrides || []).filter((o) => o.kind !== 'lore');
      const corePredicates = base.events.size === 0 || !!c.originalLine?.length;
      const needCore = corePredicates && CORE_PREDICATES.some((p) => !base.predicates.has(p.id));
      let loaded = own.length ? overlayPack(base, ws) : base;
      if (needCore) {
        const predicates = new Map(loaded.predicates);
        for (const p of CORE_PREDICATES) if (!predicates.has(p.id)) predicates.set(p.id, p);
        loaded = { ...loaded, predicates };
      }
      return withReferenceOnly(loaded,c.referenceOnlyEventIds);
    };

    if (!opts?.bypassCache && this.packCache && this.packCache.hash === c.packHash) {
      const outcome: PackLoadOutcome = { status: 'ok', text: null, file: c.packRef?.file, transient: false };
      return {
        loaded: this.packCache.loaded,
        overlaid: overlayReadOnly(this.packCache.loaded),
        outcome,
        presentation: null,
      };
    }

    if (c.packSnapshot) {
      const r = validatePack(c.packSnapshot);
      if (!r.ok || !r.loaded) {
        const detail = r.errors.slice(0, 3).map((e) => `${e.path} ${e.message}`).join('; ');
        const outcome: PackLoadOutcome = { status: 'schema_outdated', text: null, detail, transient: false };
        return { loaded: null, overlaid: null, outcome, presentation: describePackLoadOutcome(outcome, c) };
      }
      if (r.loaded.hash !== c.packHash) {
        const outcome: PackLoadOutcome = {
          status: 'hash_mismatch',
          text: null,
          detail: `embedded packSnapshot hash ${r.loaded.hash.slice(0, 12)} !== ${c.packHash.slice(0, 12)}`,
          transient: false,
        };
        return { loaded: null, overlaid: null, outcome, presentation: describePackLoadOutcome(outcome, c) };
      }
      const outcome: PackLoadOutcome = { status: 'ok', text: null, transient: false };
      return { loaded: r.loaded, overlaid: overlayReadOnly(r.loaded), outcome, presentation: null };
    }

    if (!this.host.packStore) {
      const outcome: PackLoadOutcome = {
        status: 'file_not_found',
        text: null,
        detail: 'no packSnapshot and no host packStore',
        transient: false,
      };
      return { loaded: null, overlaid: null, outcome, presentation: describePackLoadOutcome(outcome, c) };
    }

    let outcome: PackLoadOutcome;
    if (typeof this.host.packStore.inspect === 'function') {
      try {
        outcome = await this.host.packStore.inspect({ hash: c.packHash, file: c.packRef?.file });
      } catch (err) {
        outcome = classifyPackFetchException(err);
      }
    } else {
      try {
        const raw = await this.host.packStore.load({ hash: c.packHash, file: c.packRef?.file });
        if (raw === null) {
          outcome = {
            status: 'file_not_found',
            text: null,
            file: c.packRef?.file,
            detail: 'packStore returned null',
            transient: false,
          };
        } else {
          outcome = classifyLoadedPackText(raw, c.packHash, c.packRef?.file);
        }
      } catch (err) {
        outcome = classifyPackFetchException(err);
      }
    }

    if (outcome.status === 'ok') {
      if (outcome.text !== null) {
        const r = validatePackText(outcome.text);
        if (r.ok && r.loaded && r.loaded.hash === c.packHash) {
          return { loaded: r.loaded, overlaid: overlayReadOnly(r.loaded), outcome, presentation: null };
        }
      }
      // A successful transport cannot certify a missing, invalid or different payload.
      outcome = classifyLoadedPackText(outcome.text ?? '', c.packHash, c.packRef?.file);
      if (outcome.status === 'ok') outcome = { status: 'file_corrupted', text: null, transient: false };
    }
    return {
      loaded: null,
      overlaid: null,
      outcome,
      presentation: describePackLoadOutcome(outcome, c),
    };
  }

  /** Re-probe the bound pack without modifying any save or evicting any library entry; clears transient error when recovered. */
  async recheckPackStatus(): Promise<PackLoadOutcome> {
    const c = this.campaign();
    if (!c) return { status: 'not_loaded_yet', text: null, transient: true };
    const seq = ++this.packProbeSeq;
    const target = this.host.captureTarget?.();
    const stamp = () => JSON.stringify([this.host.chatId(), this.chatLoadEpoch, this.bindingEpoch, c.sessionId,
      c.branchId, c.packHash, c.revision, c.saveToken, c.enabled, c.worldProfileId]);
    const before = stamp();
    const probed = await this.inspectPackReadOnly(c, { bypassCache: true });
    if (seq !== this.packProbeSeq || this.campaign() !== c || before !== stamp()
      || (target && this.host.matchesTarget && !this.host.matchesTarget(target))
      || this.hasPendingUnbindVerification() || this.isBusy() || this.changing || this.reconcileAbort) {
      throw new EngineError('stale_response', '等待资料包时聊天或进度发生变化，已忽略旧结果，请稍后重试。');
    }
    this.lastPackOutcome = probed.outcome;
    if (probed.loaded && probed.outcome.status === 'ok') {
      this.packCache = { hash: probed.loaded.hash, loaded: probed.loaded };
      this.packUnreadable = null;
      if (c.enabled && this.host.isWriter?.() !== false && c.recoveryState.status !== 'unsaved'
        && (!this.current || this.status.errorKind === 'pack_missing' || this.status.errorKind === 'pack_outdated' || this.status.errorKind === 'provider_failure')) {
        await this.reconcile('pack_rechecked', { allowModel: false });
      } else {
        this.emit();
      }
      return probed.outcome;
    }
    // A replay cannot be inspected using the previous index after its pack fails verification.
    this.current = null;
    this.packCache = null;
    this.overlayCache = null;
    this.packUnreadable = probed.outcome.status === 'schema_outdated' ? probed.outcome.detail || 'schema outdated' : null;
    this.emit();
    return probed.outcome;
  }

  packLoadStatus(): PackLoadStatus {
    const c = this.campaign();
    if (!c) return 'not_loaded_yet';
    if (this.packCache?.hash === c.packHash) return 'ok';
    if (c.packSnapshot) {
      if (this.packUnreadable) return 'schema_outdated';
      const r = validatePack(c.packSnapshot);
      if (!r.ok || !r.loaded) return 'schema_outdated';
      return r.loaded.hash === c.packHash ? 'ok' : 'hash_mismatch';
    }
    if (this.packUnreadable) return 'schema_outdated';
    if (this.lastPackOutcome) return this.lastPackOutcome.status;
    return 'not_loaded_yet';
  }

  packLoadPresentation(): PackStatusPresentation | null {
    const c = this.campaign();
    if (!c) return null;
    const st = this.packLoadStatus();
    if (st === 'ok') return null;
    const outcome: PackLoadOutcome = this.lastPackOutcome?.status === st
      ? this.lastPackOutcome
      : {
          status: st,
          text: null,
          file: c.packRef?.file,
          detail: this.packUnreadable || undefined,
          transient: isTransientPackLoadStatus(st),
        };
    return describePackLoadOutcome(outcome, c);
  }

  packTransientError(): PackLoadOutcome | null {
    const c = this.campaign();
    if (!c) return null;
    const st = this.packLoadStatus();
    if (st === 'ok' || st === 'not_loaded_yet' || !isTransientPackLoadStatus(st)) return null;
    return this.lastPackOutcome ?? { status: st, text: null, transient: true };
  }

  packContentAnomaly(): PackLoadOutcome | null {
    const c = this.campaign();
    if (!c) return null;
    const st = this.packLoadStatus();
    if (st !== 'file_corrupted' && st !== 'hash_mismatch') return null;
    return this.lastPackOutcome ?? { status: st, text: null, transient: false };
  }

  /** The bound pack itself (no 本局设定). */
  basePack(): LoadedPack {
    const c = this.campaign();
    if (!c) throw new EngineError('invalid_pack', 'no pack bound');
    if (!this.packCache || this.packCache.hash !== c.packHash) {
      if (!c.packSnapshot) {
        const pres = this.packLoadPresentation();
        const kind = this.packTransientError() ? 'provider_failure' : 'pack_missing';
        throw new EngineError(kind, pres ? this.tr(pres.messageZh, pres.messageEn) : this.packMissingMessage(c));
      }
      const r = validatePack(c.packSnapshot);
      if (!r.ok || !r.loaded) throw this.outdated(c, r.errors);
      const loaded = r.loaded;
      if (loaded.hash !== c.packHash) {
        this.lastPackOutcome = { status: 'hash_mismatch', text: null, detail: 'pinned pack snapshot hash mismatch', transient: false };
        throw new EngineError('invalid_pack', 'pinned pack snapshot hash mismatch');
      }
      this.packCache = { hash: loaded.hash, loaded };
      this.lastPackOutcome = { status: 'ok', text: null, transient: false };
    }
    return this.packCache.loaded;
  }

  private packMissingMessage(c: CampaignData): string {
    const what = `${c.packRef?.title || c.packRef?.packId || '?'} v${c.packVersion}, hash ${c.packHash.slice(0, 12)}`, file = c.packRef?.file ? ` (${c.packRef.file})` : '';
    return this.tr(`本对话的历史包（${what}）已不在历史包库里${file}。请重新选择这个历史包文件（更新历史包 / 选择历史包文件）；同一个历史包会让对话原样接上。`,
      `The history pack of this chat (${what}) is not in the pack library any more${file}. Choose that pack file again (Choose the pack file, or Update next to it in the library); the same pack reconnects the chat as it was.`);
  }

  /** The chat's pack, loaded from the pack store when the chat keeps only a reference; a chat that still keeps the pack
   *  inside is moved to the store ONLY during an authorized writable operation (`writable === true`). */
  private async ensurePack(c: CampaignData, writable: boolean): Promise<LoadedPack> {
    if (c.packSnapshot) {
      const L = this.basePack();
      if (writable && this.host.packStore && (!this.host.isWriter || this.host.isWriter())) {
        await this.movePackToStore(c, L).catch((e) => this.host.log('warn', `[CanonEngine] pack kept in the chat: ${(e as Error).message}`));
      }
      return this.overlaid(L);
    }
    if (this.packCache?.hash === c.packHash) {
      this.lastPackOutcome = { status: 'ok', text: null, file: c.packRef?.file, transient: false };
      this.packUnreadable = null;
      return this.overlaid(this.packCache.loaded);
    }
    const probed = await this.inspectPackReadOnly(c);
    this.lastPackOutcome = probed.outcome;
    if (probed.loaded && probed.outcome.status === 'ok') {
      this.packUnreadable = null;
      this.packCache = { hash: probed.loaded.hash, loaded: probed.loaded };
      return this.overlaid(probed.loaded);
    }
    if (probed.outcome.status === 'schema_outdated') {
      const errs: LintIssue[] = probed.outcome.text
        ? validatePackText(probed.outcome.text).errors
        : [{ level: 'error', path: '/', message: probed.outcome.detail || 'schema outdated' }];
      throw this.outdated(c, errs);
    }
    this.packUnreadable = null;
    const pres = describePackLoadOutcome(probed.outcome, c);
    if (probed.outcome.status === 'file_not_found') {
      throw new EngineError('pack_missing', this.tr(pres.messageZh, pres.messageEn));
    }
    if (probed.outcome.status === 'file_corrupted' || probed.outcome.status === 'hash_mismatch') {
      throw new EngineError('invalid_pack', this.tr(pres.messageZh, pres.messageEn));
    }
    // Transient errors (network_offline, request_timeout, auth_expired, server_unavailable, unknown_load_error):
    // NEVER report `pack_missing` and NEVER suggest deleting/replacing the pack!
    throw new EngineError('provider_failure', this.tr(pres.messageZh, pres.messageEn));
  }

  /** The chat's pack is there, but this version of the engine does not read it (a pack in an older format): nothing
   *  can run on it, and the way on is 更新历史包 to a pack it reads — which needs nothing of the old one. */
  private packUnreadable: string | null = null;
  packOutdated(): string | null { return this.packUnreadable; }
  private outdated(c: CampaignData, errors: LintIssue[]): EngineError {
    this.packUnreadable = errors.slice(0, 3).map((e) => `${e.path} ${e.message}`).join('; ');
    this.lastPackOutcome = { status: 'schema_outdated', text: null, file: c.packRef?.file, detail: this.packUnreadable, transient: false };
    const what = `${c.packRef?.title || c.packRef?.packId || c.packSnapshot?.title || '?'} v${c.packVersion}`;
    return new EngineError('pack_outdated', this.tr(`本对话的历史包（${what}）是旧格式，这一版世界织机读不了（${this.packUnreadable}）。请用「更换历史包」换成新版历史包（会先导出备份）；对话里的消息都不变，换包后按新包重新检查。`,
      `The history pack of this chat (${what}) is in an older format this version of 世界织机 does not read (${this.packUnreadable}). Use Update pack to change to a current pack (a backup is exported first); the chat's messages stay as they are and are checked again against the new pack.`));
  }

  private resetPackAnomalyState(): void {
    this.packUnreadable = null;
    this.lastPackOutcome = null;
  }

  /** Store a pack and check the stored copy; returns its reference. */
  private async storePack(L: LoadedPack, text?: string): Promise<PackRef> {
    const store = this.host.packStore!;
    const meta = { title: L.pack.title, packId: L.pack.pack_id, version: L.pack.pack_version, hash: L.hash };
    const { file } = await store.save(text ?? JSON.stringify(L.pack), meta);
    const back = await store.load({ hash: L.hash, file });
    const r = back ? validatePackText(back) : null;
    if (!r?.ok || r.loaded?.hash !== L.hash) throw new Error(`the stored copy (${file}) does not read back as the same pack`);
    return { packId: meta.packId, version: meta.version, title: meta.title, file };
  }

  private async movePackToStore(c: CampaignData, L: LoadedPack): Promise<void> {
    const chatAtStart = this.host.chatId();
    const ref = await this.storePack(L);
    if (this.host.chatId() !== chatAtStart || this.campaign() !== c) {
      throw new EngineError('stale_response', 'chat changed while moving pack to store');
    }
    const backupSnap = c.packSnapshot;
    c.packRef = ref;
    delete c.packSnapshot;
    try {
      await this.host.save();
    } catch (e) {
      c.packSnapshot = backupSnap;
      delete c.packRef;
      throw e;
    }
    this.host.log('info', `[CanonEngine] pack moved to the pack library: ${ref.file}`);
  }

  /** True ONLY when the chat's pack is confirmed permanently missing (`file_not_found`) — never true merely because `packCache` is not loaded yet or during a transient 401/503/offline error! */
  packMissing(): boolean {
    const c = this.campaign();
    if (!c || c.packSnapshot || this.packCache?.hash === c.packHash || this.packUnreadable) return false;
    return this.lastPackOutcome?.status === 'file_not_found';
  }

  async relinkPack(text: string): Promise<void> {
    return this.runScopedCampaignMutation('mutate', 'relink_pack', async ({ campaign: c, assertAlive, saveNow }) => {
      const r = validatePackText(text);
      if (!r.ok || !r.loaded) throw new EngineError('invalid_pack', r.errors.map((e) => `${e.path}: ${e.message}`).join('\n'));
      if (r.loaded.hash !== c.packHash) throw new EngineError('invalid_pack', this.tr(`这不是本对话绑定的历史包（hash ${r.loaded.hash.slice(0, 12)}，本对话的是 ${c.packHash.slice(0, 12)}）。请选择那个历史包；对话自己的历史包接上以后，再用「更新历史包」换成别的版本。`,
        `This is not the pack this chat was bound to (hash ${r.loaded.hash.slice(0, 12)}, the chat's is ${c.packHash.slice(0, 12)}). Choose that pack; a different version is applied with Change pack… once the chat's own pack is back.`));
      let nextRef: PackRef | undefined;
      if (this.host.packStore) {
        nextRef = await this.storePack(r.loaded, text);
        assertAlive('after_pack_store');
      }
      if (nextRef) { c.packRef = nextRef; delete c.packSnapshot; }
      else c.packSnapshot = deepClone(r.loaded.pack);
      this.resetPackAnomalyState();
      this.packCache = { hash: r.loaded.hash, loaded: r.loaded };
      this.lastPackOutcome = { status: 'ok', text: null, file: nextRef?.file, transient: false };
      this.overlayCache = null;
      c.configRevisions.push({ at: this.host.now(), summary: `relinked pack ${r.loaded.pack.pack_id}@${r.loaded.pack.pack_version}` });
      await this.refreshLocalReplayAndPersist(c, r.loaded, saveNow, 'pack_relinked');
    });
  }

  /** Title and id of the chat's pack (from the reference or the copy in the chat). */
  packInfo(): { title: string; packId: string; version: string } | null {
    const c = this.campaign();
    if (!c) return null;
    return { title: c.packRef?.title || c.packSnapshot?.title || '?', packId: c.packRef?.packId || c.packSnapshot?.pack_id || '?', version: c.packVersion };
  }

  /** M26: Read-only sanitized copy of the active campaign's multi-world convergence config (null on single-world). */
  getConvergence(): ConvergenceConfig | null {
    const raw = this.campaign()?.convergence;
    if (!raw) return null;
    const clean = sanitizeConvergenceConfig(raw);
    return clean ? deepClone(clean) : null;
  }

  /** M27: Read-only 0-cost deterministic cross-world ripples at `tick` (single-world: `[]` with 0 overhead). */
  crossWorldRipples(opts?: { includePendingInFlight?: boolean; includeCanonPreview?: boolean; tick?: number }): CrossWorldRipple[] {
    const c = this.campaign();
    if (!c || !this.current || !c.convergence || c.convergence.worlds.length <= 1) return [];
    const conv = sanitizeConvergenceConfig(c.convergence);
    if (!conv || conv.worlds.length <= 1) return [];
    const nowTick = typeof opts?.tick === 'number' && Number.isFinite(opts.tick)
      ? Math.trunc(opts.tick)
      : (this.storyNow() ?? this.current.replay.state.clock.lo);
    return propagateCrossWorldRipples(
      this.current.index.pack,
      this.current.replay.state,
      conv,
      nowTick,
      {
        includePendingInFlight: Boolean(opts?.includePendingInFlight),
        includeCanonPreview: Boolean(opts?.includeCanonPreview),
        policy: this.hardAnchorPolicy(),
      },
    );
  }

  /** Read-only count, user-turn count & latest messageId of non-system story messages in the current chat transcript. */
  storyMessageSummary(): { count: number; userCount: number; lastMessageId: string | null } {
    const nonSys = this.peekTranscript().filter((e) => e.role !== 'system');
    const userCount = nonSys.filter((e) => e.role === 'user').length;
    return {
      count: nonSys.length,
      userCount,
      lastMessageId: nonSys.length ? (nonSys[nonSys.length - 1].ephemeralId ? null : nonSys[nonSys.length - 1].messageId) : null,
    };
  }

  /** M27: Read-only 0-cost deterministic hot/warm/cold/pre_merge world tier schedule at `tick` (single-world: 0 overhead). */
  worldScheduleAt(
    tick?: number,
    opts?: { sceneEntityIds?: readonly Id[]; presentIds?: readonly Id[]; userMentionedEntityIds?: readonly Id[] },
  ): WorldSchedulePlan {
    const c = this.campaign();
    const fallbackTick = typeof tick === 'number' && Number.isFinite(tick) ? Math.trunc(tick) : 0;
    if (!c || !this.current || !c.convergence || c.convergence.worlds.length <= 1) {
      return scheduleWorldTiers({ convergence: null, nowTick: fallbackTick });
    }
    const conv = sanitizeConvergenceConfig(c.convergence);
    if (!conv || conv.worlds.length <= 1) {
      return scheduleWorldTiers({ convergence: null, nowTick: fallbackTick });
    }
    const nowTick = typeof tick === 'number' && Number.isFinite(tick)
      ? Math.trunc(tick)
      : (this.storyNow() ?? this.current.replay.state.clock.lo);
    const replayRes = this.current.replay;
    const index = this.current.index;
    const lastGm = [...replayRes.applied].reverse().find((x) => x.interp.role === 'gm' && !x.interp.flashback)?.interp;
    const presentIds = opts?.presentIds ?? (lastGm?.present || []).filter((id) => index.entityExists(id));
    const sceneEntityIds = opts?.sceneEntityIds ?? (lastGm?.sceneEntities || []).filter((id) => index.entityExists(id));
    const sceneFrameId = sceneFrameOf(replayRes.state);
    const activeRipples = propagateCrossWorldRipples(index.pack, replayRes.state, conv, nowTick, {
      policy: this.hardAnchorPolicy(),
    });
    return scheduleWorldTiers({
      convergence: conv,
      nowTick,
      sceneEntityIds,
      presentIds,
      sceneFrameId,
      activeRipples,
      userMentionedEntityIds: opts?.userMentionedEntityIds,
    });
  }

  /** M26: Read-only JSON serialization of the bound base pack (null if unbound or pack not loaded). */
  currentPackJson(): string | null {
    const c = this.campaign();
    if (!c) return null;
    if (this.packCache && this.packCache.hash === c.packHash) {
      return JSON.stringify(this.packCache.loaded.pack);
    }
    if (!c.packSnapshot) return null;
    try {
      const r = validatePack(c.packSnapshot);
      if (!r.ok || !r.loaded || r.loaded.hash !== c.packHash) return null;
      return JSON.stringify(r.loaded.pack);
    } catch {
      return null;
    }
  }

  /** Every fact a model task records with op "set" says how long it holds (src/core/runtime/ends.ts): what the task
   *  gave is read by code; what is missing or unreadable is asked again of the same model in that task's conversation,
   *  only those facts. A model that cannot answer after a few rounds fails the turn (EngineError). */
  private async settleEnds(task: TaskName, system: string, input: unknown, answer: unknown, items: { since?: number; get: () => unknown; set: (u: Until) => void; text: string }[],
    pack: LoadedPack, index: WorldIndex, signal: AbortSignal | undefined, operationId: string | undefined, what: string, closing: ReadonlySet<Id> = new Set()): Promise<void> {
    if (!items.length) return;
    const now = index.state.clock.lo;
    // At the exact end tick the reducer already considers the event over. A
    // follow-up must use the same boundary and the start of this particular fact.
    const read = (raw: unknown, n: number) => readUntil(raw, pack, id =>
      !closing.has(id) && !index.state.dispositions.has(id)
      && (index.state.eventEnds.get(id) ?? -Infinity) > Math.max(now, items[n - 1].since ?? now));
    const asks: EndAsk[] = [];
    items.forEach((x, i) => { const u = read(x.get(), i + 1); if (u) x.set(u); else asks.push({ n: i + 1, text: x.text }); });
    if (!asks.length) return;
    this.debugLog('task', { kind: 'ends_asked', task, missing: asks.length, of: items.length });
    const conversation: ChatMsg[] = [...taskMessages(task, system, input), { role: 'assistant', content: JSON.stringify(answer) }];
    const got = await askEnds(this.host.model, conversation, asks, read, { signal, operationId, log: (l) => this.debugLog('task', l), what: `how long the facts of ${what} hold` });
    for (const [n, u] of got) items[n - 1].set(u);
  }

  /** Serialize engine work (reconcile/ops/commits). */
  private async exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const prev = this.mutex;
    let release!: () => void;
    this.mutex = new Promise<void>((r) => (release = r));
    await prev;
    try { return await fn(); } finally { release(); }
  }

  /** A change to the campaign from outside a turn (its pack, the chat under it, the player's identity, the world's
   *  settings, a backup): never while a reply is being made, and only after the rebuild that is running has ended
   *  (it is cancelled: what it would work out is for the campaign as it was; rebuilds already waiting run without
   *  the model). The change does its own rebuild inside, with reconcileInner. */
  private async change<T>(fn: () => Promise<T>): Promise<T> {
    if (this.opActive) throw new EngineError('incompatible_adapter', '世界织机 is working on a reply; try again when it is done.');
    return this.changeNow(fn);
  }
  private async changeNow<T>(fn: () => Promise<T>): Promise<T> {
    this.reconcileAbort?.abort();
    this.changing++;
    let entered = false;
    try { return await this.exclusive(() => { entered = true; this.changing--; return fn(); }); } finally { if (!entered) this.changing--; }
  }
  private changing = 0;

  // ---------------------------------------------------------------------------------------------
  // M30.1a: Target-Pinned Scoped Campaign Write Transactions & Non-Model Maintenance Persistence
  private chatLoadEpoch = 0;
  private pendingUnbindVerification: {
    chatId: string;
    pinnedTarget: PinnedSaveTarget;
    priorCampaign: CampaignData;
    quarantinedCampaign: CampaignData;
    rollbackFloors?: () => void;
    onReleaseLock?: () => void;
    reason: string;
    at: number;
  } | null = null;

  /** Monotonic counter incremented synchronously on every host chat switch / reload (`A -> B` and `A -> B -> A`). */
  getNavigationEpoch(): number {
    return this.chatLoadEpoch;
  }

  /** Monotonic counter incremented on every bind, unbind, backup import, rescue recovery, or chat reload. */
  getBindingEpoch(): number {
    return this.bindingEpoch;
  }

  /** True when an unbind write was dispatched on the active chat with an unconfirmed read-back (blocks ordinary writes until verified read-only). */
  hasPendingUnbindVerification(): boolean {
    if (!this.pendingUnbindVerification) return false;
    const cid = this.host.chatId?.();
    return Boolean(cid && this.pendingUnbindVerification.chatId === cid);
  }

  private assertNoPendingUnbindLock(): void {
    if (this.hasPendingUnbindVerification()) {
      throw new EngineError(
        'persistence_failure',
        this.tr(
          '上一次解绑请求已发出但读回校验尚未确认，已暂停本局普通写入以防把旧绑定重新写回服务器；请先执行只读核实或刷新页面确认服务器状态。',
          'A previous unbind write was dispatched with an unknown read-back outcome; ordinary writes are suspended until server state is verified read-only.',
        ),
      );
    }
  }

  /** Read-only server check (`0` writes, `0` model calls) to resolve an unknown-outcome unbind safely. */
  async verifyPendingUnbindReadOnly(): Promise<{
    resolved: 'unbound' | 'still_bound' | 'still_unknown';
    detail: string;
  }> {
    const pending = this.pendingUnbindVerification;
    const cid = this.host.chatId();
    if (!pending || !cid || pending.chatId !== cid) {
      return { resolved: this.campaign() ? 'still_bound' : 'unbound', detail: 'no pending unbind verification' };
    }
    if (!this.host.probeServerBindingState) {
      return { resolved: 'still_unknown', detail: 'host does not support read-only server binding probe' };
    }
    const probe = await this.host.probeServerBindingState(pending.pinnedTarget);
    if (this.host.chatId() !== pending.chatId || this.pendingUnbindVerification !== pending) {
      return { resolved: 'still_unknown', detail: 'active chat changed during unbind verification probe' };
    }
    if (probe.status === 'unbound') {
      this.pendingUnbindVerification = null;
      this.host.setCampaign(null);
      this.current = null;
      this.packCache = null;
      this.overlayCache = null;
      this.memoCache = null;
      this.resetPackAnomalyState();
      this.pendingTurnMindPlans = null;
      this.lastTurnMindPlans = null;
      this.copilotAbort?.abort();
      this.copilotPending = null;
      this.copilot = { phase: 'idle' };
      this.bindingEpoch++;
      this.setStatus('idle', '');
      pending.onReleaseLock?.();
      this.emit();
      return { resolved: 'unbound', detail: probe.detail };
    }
    if (probe.status === 'bound') {
      this.pendingUnbindVerification = null;
      pending.rollbackFloors?.();
      const restored = deepClone(pending.priorCampaign);
      this.host.setCampaign(restored);
      this.setStatus(restored.enabled ? 'idle' : 'disabled', '');
      this.emit();
      return { resolved: 'still_bound', detail: probe.detail };
    }
    return { resolved: 'still_unknown', detail: probe.detail };
  }

  private captureMutationFence(mode: 'bind' | 'mutate' | 'replace' | 'unbind') {
    const c = this.campaign();
    return {
      mode,
      chatId: this.host.chatId(),
      isGroup: this.host.isGroup(),
      integrity: this.host.integrity(),
      epoch: this.epoch,
      bindingEpoch: this.bindingEpoch,
      campaignRef: c,
      sessionId: c?.sessionId ?? null,
      branchId: c?.branchId ?? null,
      pinnedTarget: this.host.captureTarget ? this.host.captureTarget() : { chatId: this.host.chatId(), integrity: this.host.integrity() },
    };
  }

  private assertMutationFence(
    fence: ReturnType<CanonEngine['captureMutationFence']>,
    stage: string,
    opts?: { allowTargetCampaignReplaced?: CampaignData | null; allowUnboundAfterSet?: boolean },
  ): void {
    if (!fence.chatId) {
      throw new EngineError('incompatible_adapter', this.tr('当前未打开任何聊天对话，无法写入存档。', 'No chat is open; cannot write campaign state.'));
    }
    this.assertNoPendingUnbindLock();
    if (fence.isGroup || this.host.isGroup()) {
      throw new EngineError('incompatible_adapter', this.tr('世界织机暂不支持群聊存档写入。', 'Group chats are not supported.'));
    }
    if (this.host.isWriter && !this.host.isWriter()) {
      throw new EngineError('incompatible_adapter', this.tr('当前标签页处于只读状态（另一标签页正在管理本局存档），已拦截写入以防串档覆盖。', 'Another tab is the active writer for this campaign; this tab is read-only.'));
    }
    if (this.host.chatId() !== fence.chatId || (this.host.matchesTarget && fence.pinnedTarget && !this.host.matchesTarget(fence.pinnedTarget))) {
      throw new EngineError('stale_response', this.tr(`操作进行中已切换聊天或角色卡（阶段：${stage}），已自动取消旧写入以防跨档覆盖。`, `Chat or character changed during operation (${stage}); aborted stale write.`));
    }
    if (this.bindingEpoch !== fence.bindingEpoch) {
      throw new EngineError('stale_response', this.tr(`本聊天的绑定代次已变化（阶段：${stage}），过期操作已安全中止。`, `Binding epoch changed (${stage}); stale operation aborted.`));
    }
    const cur = this.campaign();
    if (this.host.classifyCampaignMove && cur && cur.chatId!==fence.chatId)
      throw new EngineError('configuration_conflict','仍在核对聊天文件归属，请重新打开对应的存档后再操作。');
    if (fence.mode === 'bind') {
      if (opts?.allowTargetCampaignReplaced === undefined && cur !== fence.campaignRef) {
        throw new EngineError('stale_response', this.tr('聊天或存档已变化，请回到目标聊天重新确认绑定。', 'Chat or campaign changed; re-open binding on the target chat.'));
      }
    } else if (fence.mode === 'mutate') {
      if (!fence.campaignRef || cur !== fence.campaignRef || cur.sessionId !== fence.sessionId || cur.branchId !== fence.branchId) {
        throw new EngineError('stale_response', this.tr('当前存档身份或分支已变化，过期修改已安全中止。', 'Campaign or branch identity changed; stale mutation aborted.'));
      }
    } else if (fence.mode === 'unbind') {
      if (!opts?.allowUnboundAfterSet) {
        if (!fence.campaignRef || cur !== fence.campaignRef || cur.sessionId !== fence.sessionId || cur.branchId !== fence.branchId) {
          throw new EngineError('stale_response', this.tr('解绑目标存档已变化，过期解绑操作已中止。', 'Target campaign changed; stale unbind aborted.'));
        }
      }
    } else if (fence.mode === 'replace') {
      if (opts?.allowTargetCampaignReplaced !== undefined) {
        if (cur !== opts.allowTargetCampaignReplaced) {
          throw new EngineError('stale_response', this.tr('导入写入期间存档状态被外部修改，已中止。', 'Campaign changed concurrently during import save.'));
        }
      } else if (cur !== fence.campaignRef) {
        throw new EngineError('stale_response', this.tr('导入等待期间当前聊天绑定状态已变化，请重新预览确认。', 'Chat binding changed while waiting; preview again before importing.'));
      }
    }
  }

  private async runScopedCampaignMutation<T>(
    mode: 'bind' | 'mutate' | 'replace' | 'unbind',
    actionName: string,
    fn: (ctx: {
      fence: ReturnType<CanonEngine['captureMutationFence']>;
      campaign: CampaignData;
      assertAlive: (stage: string, opts?: { allowTargetCampaignReplaced?: CampaignData | null; allowUnboundAfterSet?: boolean }) => void;
      saveNow: (extraExpect?: MaintenanceSave) => Promise<void>;
    }) => Promise<T>,
  ): Promise<T> {
    // Pin target synchronously BEFORE the first `await` or queue entry!
    const fence = this.captureMutationFence(mode);
    if (mode === 'mutate' || mode === 'unbind') {
      if (!fence.campaignRef) {
        throw new EngineError('invalid_pack', this.tr('当前对话尚未启用或绑定世界织机存档。', 'No campaign is bound to this chat.'));
      }
    }
    this.assertMutationFence(fence, `${actionName}:pre_queue`);

    return this.change(async () => fn(this.lockedMutation(fence, actionName)));
  }

  // Post-commit review already owns the operation mutex. Reuse the write,
  // verification and rollback path without queueing behind that same mutex.
  private lockedMutation(fence: ReturnType<CanonEngine['captureMutationFence']>, actionName: string) {
      const mode = fence.mode;
      this.assertMutationFence(fence, `${actionName}:entered_queue`);
      const rollbackSnapshot = fence.campaignRef ? deepClone(fence.campaignRef) : null;
      const assertAlive = (stage: string, opts?: { allowTargetCampaignReplaced?: CampaignData | null; allowUnboundAfterSet?: boolean }) => {
        this.assertMutationFence(fence, `${actionName}:${stage}`, opts);
      };
      const saveNow = async (extraExpect?: MaintenanceSave) => {
        const isUnbindSave = extraExpect?.mode === 'unbind' || mode === 'unbind';
        const activeCamp = extraExpect?.activeCampaign !== undefined ? extraExpect.activeCampaign : this.campaign();
        assertAlive('pre_save', {
          ...(mode === 'replace' || mode === 'bind' ? { allowTargetCampaignReplaced: activeCamp } : {}),
          ...(isUnbindSave ? { allowUnboundAfterSet: true } : {}),
        });
        try {
          if (this.host.saveVerified) {
            await this.host.saveVerified({
              mode: isUnbindSave ? 'unbind' : 'campaign',
              pinnedTarget: fence.pinnedTarget,
              ...(activeCamp && !isUnbindSave
                ? {
                    expectedCampaign: {
                      sessionId: activeCamp.sessionId,
                      branchId: activeCamp.branchId,
                      enabled: activeCamp.enabled,
                      packHash: activeCamp.packHash,
                      packVersion: activeCamp.packVersion,
                      revision: activeCamp.revision,
                    },
                    expectedCampaignDigest: canonicalCampaignSaveDigest(activeCamp),
                  }
                : {}),
              ...extraExpect,
              requireFullReadback: true,
            });
          } else {
            await this.host.save();
          }
        } catch (err) {
          const outcome: PersistenceOutcomeKind = (err as { outcome?: PersistenceOutcomeKind } | null)?.outcome ?? 'failed';
          const definiteNoWrite = outcome === 'not_sent' || outcome === 'failed';
          const stillOnPinnedTarget =
            this.host.chatId() === fence.chatId
            && (!this.host.matchesTarget || !fence.pinnedTarget || this.host.matchesTarget(fence.pinnedTarget));
          if (stillOnPinnedTarget && !extraExpect?.skipRollbackOnFailure) {
            if (definiteNoWrite) {
              if (mode === 'mutate' && fence.campaignRef && rollbackSnapshot && this.campaign() === fence.campaignRef) {
                for (const k of Object.keys(fence.campaignRef) as (keyof CampaignData)[]) delete fence.campaignRef[k];
                Object.assign(fence.campaignRef, deepClone(rollbackSnapshot));
              } else if ((mode === 'replace' || mode === 'bind' || mode === 'unbind') && stillOnPinnedTarget) {
                this.host.setCampaign(rollbackSnapshot ? deepClone(rollbackSnapshot) : null);
              }
            } else if (activeCamp && !isUnbindSave) {
              // Outcome unknown or read-back mismatch: do NOT pretend the dispatched write never happened!
              activeCamp.recoveryState = {
                status: 'unsaved',
                errorKind: 'persistence_failure',
                reason: (err as Error).message,
                at: this.host.now(),
              };
              this.setStatus('error', 'Saving state could not be confirmed: ' + (err as Error).message, {
                errorKind: 'persistence_failure',
                canRetry: true,
              });
            }
          }
          if (err instanceof EngineError) {
            (err as EngineError & { outcome?: PersistenceOutcomeKind }).outcome = outcome;
            throw err;
          }
          const wrapped = new EngineError('persistence_failure', (err as Error).message) as EngineError & {
            outcome?: PersistenceOutcomeKind;
          };
          wrapped.outcome = outcome;
          throw wrapped;
        }
        assertAlive('post_save', {
          ...(mode === 'replace' || mode === 'bind' ? { allowTargetCampaignReplaced: activeCamp } : {}),
          ...(isUnbindSave ? { allowUnboundAfterSet: true } : {}),
        });
      };

      return { fence, campaign: fence.campaignRef!, assertAlive, saveNow };
  }

  /**
   * Deterministic 0-model local state projection + explicit verified persistence for maintenance operations
   * (`applyPackUpdate`, `relinkPack`, `importBackup`, `applyRescueRecovery`, `rollbackCampaignUpgrade`, `resume`).
   * Works identically for both `enabled === true` and `enabled === false` (paused saves NEVER skip persistence!).
   */
  private projectLocalMaintenanceReplay(
    c: CampaignData,
    overlaidPack: LoadedPack,
    entries: SourceEntry[],
    reason: string,
    opts?: { readOnlyReplay?: boolean },
  ): { replayResult: ReplayResult; pendingFloors: number; issue: ReplayResult['issue'] } {
    const skipSet = c.binding.takeoverBaselineIds?.length ? new Set(c.binding.takeoverBaselineIds) : undefined;
    const changedFrom = earliestChange(c.manifest, entries);
    const r = replay({
      pack: overlaidPack,
      branchId: c.branchId,
      bootstrap: c.bootstrapRecords,
      manual: c.manualRecords,
      entries,
      store: c.interpretations,
      skipMessageIds: skipSet,
      readOnly: opts?.readOnlyReplay,
    });
    const issue = r.issue;
    let pendingFloors = 0;
    if (issue) {
      for (let i = issue.index; i < entries.length; i++) {
        const e = entries[i];
        if (e.role !== 'system' && !(skipSet && skipSet.has(e.messageId))) pendingFloors++;
      }
    }

    // Maintenance may persist unrelated settings, but cannot ratify a rewritten history.
    const review = issue && issue.status !== 'conflict' ? reviewTakeover(c, entries, r) : null;
    if (review?.divergence !== undefined && issue) {
      if (c.recoveryState.status !== 'unsaved' && c.recoveryState.status !== 'conflict') {
        c.recoveryState = {status:'error', errorKind:'pending_backfill', at:this.host.now(),
          messageIndex:review.divergence, messageId:entries[review.divergence]?.messageId,
          reason:this.divergenceText(review.divergence)};
      }
      return {replayResult:r, pendingFloors, issue};
    }
    const fingerprintChanged = r.fingerprint !== c.transcriptFingerprint;
    c.ledgerRecords = r.ledger;
    c.manifest = entries
      .slice(0, issue ? issue.index : entries.length)
      .map((e) => ({ messageId: e.messageId, variantId: e.variantId, contentHash: e.contentHash, role: e.role }));
    if (!issue) {
      c.manifest = entries.map((e) => ({ messageId: e.messageId, variantId: e.variantId, contentHash: e.contentHash, role: e.role }));
      this.pruneFocus(c, overlaidPack, r.state);
      this.prunePreferred(c, overlaidPack, r.state);
    }
    c.transcriptFingerprint = issue ? r.prefixHashes[issue.index - 1] || 'root' : r.fingerprint;

    if (fingerprintChanged || changedFrom >= 0) {
      c.revision++;
      for (const p of c.planRevisions) {
        if (p.status === 'active' && changedFrom >= 0) p.status = 'stale';
      }
    }

    if (!issue) {
      if (c.recoveryState.status === 'conflict' || c.recoveryState.errorKind === 'pending_backfill' || c.recoveryState.status === 'unsaved') {
        c.recoveryState = { status: 'ok' };
      }
    } else if (issue.status === 'conflict') {
      const conflictInterp = issue.candidates.find((x) => x.conflict);
      c.recoveryState = {
        status: 'conflict',
        messageId: issue.entry.messageId,
        messageIndex: issue.index,
        reason: conflictInterp?.conflict?.reason || issue.reasons.join('; '),
        quote: conflictInterp?.conflict?.quote,
        at: this.host.now(),
      };
    } else if (pendingFloors > 0 && reason !== 'world_settings' && reason !== 'reopen_focus') {
      const msgZh = `维护操作（${reason}）已保存完成；检测到自第 #${issue.index + 1} 楼起有 ${pendingFloors} 条差异消息尚未解析（未自动发起付费调用，可按需选择从最新起跑或手动补读）。`;
      const msgEn = `Maintenance (${reason}) saved; ${pendingFloors} changed/new message(s) starting at #${issue.index + 1} remain pending review (0 automatic model calls).`;
      c.recoveryState = {
        status: 'error',
        errorKind: 'pending_backfill',
        messageId: issue.entry.messageId,
        messageIndex: issue.index,
        reason: this.tr(msgZh, msgEn),
        at: this.host.now(),
      };
    }
    return { replayResult: r, pendingFloors, issue };
  }

  private async refreshLocalReplayAndPersist(
    c: CampaignData,
    baseLoadedPack: LoadedPack,
    saveNow: (extraExpect?: MaintenanceSave) => Promise<void>,
    reason: string,
  ): Promise<{ entries: SourceEntry[]; replayResult: ReplayResult; pendingFloors: number }> {
    WorldIndex.displayOrigin = c.binding.originDate || null;
    this.recoverPending(c);
    const entries = this.host.readTranscript();
    const overlaidPack = this.overlaid(baseLoadedPack);
    const { replayResult: r, pendingFloors, issue } = this.projectLocalMaintenanceReplay(c, overlaidPack, entries, reason);

    await saveNow({ activeCampaign: c });

    if (!c.enabled) {
      this.current = null;
      this.setStatus('disabled', this.tr('已暂停（维护更改已保存并读回确认）', 'Paused (maintenance changes saved & verified)'));
    } else {
      this.current = { replay: r, index: this.readIndex(overlaidPack, r.state) };
      if (c.recoveryState.status === 'conflict') {
        this.setStatus('conflict', `Message #${issue?.index ?? 0} conflicts with the edited history: ${c.recoveryState.reason || ''}`, { canRetry: true });
      } else if (c.recoveryState.errorKind === 'pending_backfill') {
        this.setStatus('error', c.recoveryState.reason || '', {
          errorKind: 'pending_backfill',
          canRetry: true,
          pendingBackfillCount: pendingFloors,
          historyDivergenceIndex: reviewTakeover(c, entries, r).divergence,
        });
      } else if (c.recoveryState.status === 'error') {
        this.setStatus('error', c.recoveryState.reason || '', { errorKind: c.recoveryState.errorKind, canRetry: true });
      } else {
        this.setStatus('idle', '');
      }
    }
    this.emit();
    return { entries, replayResult: r, pendingFloors };
  }

  // ---------------------------------------------------------------------------------------------
  // Binding

  previewPack(text: string): { ok: boolean; errors: LintIssue[]; warnings: LintIssue[]; summary?: { originLabel: string; title: string; version: string; packId: string; hash: string; hardCount: number; events: number; entities: number; coverage: string; hard: { id: string; title: string; when: string; required: string }[]; arcs: { id: string; title: string; lo: number }[] } } {
    const r = validatePackText(text);
    if (!r.ok || !r.loaded) return { ok: false, errors: r.errors, warnings: r.warnings };
    const L = r.loaded;
    return {
      ok: true, errors: [], warnings: r.warnings,
      summary: {
        originLabel: L.pack.calendar.origin_label, title: L.pack.title, version: L.pack.pack_version, packId: L.pack.pack_id, hash: L.hash, hardCount: L.hardEvents.length, events: L.pack.events.length,
        entities: L.pack.entities.length, coverage: `${formatTick(L.coverage.start)} – ${formatTick(L.coverage.end)}`,
        hard: L.hardEvents.map((id) => { const e = L.events.get(id)!; return { id, title: e.title, when: e.when.label, required: e.required_description || '' }; }),
        // each arc with the time of its first event (a host offers them as start points: just before that event)
        arcs: L.pack.arcs.map((a) => ({ id: a.id, title: a.title, lo: Math.min(...L.timeIndex.filter((x) => L.events.get(x.id)!.arc_id === a.id).map((x) => x.lo)) }))
          .filter((a) => Number.isFinite(a.lo) && a.lo - 1 >= L.coverage.start).sort((a, b) => a.lo - b.lo),
      },
    };
  }

  previewEvents(text: string): { id: string; title: string; lo: number }[] {
    const r = validatePackText(text);
    if (!r.ok || !r.loaded) return [];
    return r.loaded.timeIndex.map((t) => ({ id: t.id, title: r.loaded!.events.get(t.id)!.title, lo: t.lo })).filter((e) => e.lo - 1 >= r.loaded!.coverage.start);
  }

  /** Create the chat's binding: pinned snapshot + bootstrap seed. Existing chats are interpreted afterwards by reconcile(). */
  async bind(packText: string, opts: { startTick: number; originDate?: { y: number; m: number; d: number } | null; startLabel?: string; mode: 'new' | 'existing'; worldProfileId?: string; worldBaseline?: WorldbookBaseline; takeoverScope?: TakeoverScope; takeoverRecentCount?: number; convergence?: ConvergenceConfig }): Promise<{ unresolved: string[]; pending: string[]; examined: number }> {
    const chat=this.host.chatId(),integrity=this.host.integrity(),epoch=this.epoch,original=this.campaign();
    const verify=()=>{
      if(this.epoch!==epoch||this.host.chatId()!==chat||this.host.integrity()!==integrity||this.campaign()!==original)
        throw new EngineError('stale_response','聊天或存档已变化，请回到目标聊天重新确认绑定。');
    };
    return this.change(() => {verify();return this.bindNow(packText, opts,verify);});
  }
  private async bindNow(packText: string, opts: { startTick: number; originDate?: { y: number; m: number; d: number } | null; startLabel?: string; mode: 'new' | 'existing'; worldProfileId?: string; worldBaseline?: WorldbookBaseline; takeoverScope?: TakeoverScope; takeoverRecentCount?: number; convergence?: ConvergenceConfig },verify:()=>void): Promise<{ unresolved: string[]; pending: string[]; examined: number }> {
    this.assertNoPendingUnbindLock();
    if (!this.host.chatId()) throw new EngineError('incompatible_adapter', 'No chat is open. Open a character chat first, then enable 世界织机 for it.');
    if (this.host.isGroup()) throw new EngineError('incompatible_adapter', 'Group chats are not supported yet (no validated designated-GM adapter). 世界织机 was not activated.');
    const r = validatePackText(packText);
    if (!r.ok || !r.loaded) throw new EngineError('invalid_pack', r.errors.map((e) => `${e.path}: ${e.message}`).join('\n'));
    const L = r.loaded;
    if (opts.startTick < L.coverage.start || opts.startTick > L.coverage.end) throw new EngineError('unresolved_start_time', `Start ${formatTick(opts.startTick)} is outside the pack coverage ${formatTick(L.coverage.start)}–${formatTick(L.coverage.end)}.`);
    const boot = buildBootstrap(L, opts.startTick);
    const entries = this.host.readTranscript();
    const prev = this.campaign();
    const verifySelection = () => {
      if (earliestChange(entries, this.peekTranscript()) !== -1)
        throw new EngineError('stale_response', '绑定期间消息已变化，未自动分析新内容。请重新核对范围。');
    };
    const cleanProfileId = normalizeCampaignWorldProfileId(opts.worldProfileId);
    if (opts.worldProfileId!==undefined && opts.worldProfileId.trim().toLowerCase()!=='default' && !cleanProfileId)
      throw new EngineError('configuration_conflict','无效的世界观编号，未绑定。');
    const cleanBaseline = requireProfileBaseline(opts.worldBaseline,cleanProfileId);
    const cleanConvergence = opts.convergence !== undefined ? sanitizeConvergenceConfig(opts.convergence) : undefined;
    let takeoverFields: Pick<Binding, 'takeoverScope' | 'takeoverSkipCount' | 'takeoverBaselineIds'> = {};
    if (opts.mode === 'existing' && opts.takeoverScope) {
      const pending = entries.filter(e => e.role !== 'system');
      takeoverFields = takeoverSelection(undefined, pending, opts.takeoverScope, opts.takeoverRecentCount).fields;
    }
    const data: CampaignData = {
      storageVersion: STORAGE_VERSION,
      engineVersion: ENGINE_RELEASE,
      enabled: true,
      sessionId: prev?.sessionId || newId('ses'),
      branchId: newId('br'),
      parentBranch: null,
      chatId: this.host.chatId() || '',
      integrity: this.host.integrity(),
      ...(this.host.packStore ? { packRef: await this.storePack(L, packText) } : { packSnapshot: deepClone(L.pack) }),
      packHash: L.hash,
      packVersion: L.pack.pack_version,
      binding: {
        startTick: opts.startTick, originDate: opts.originDate || null, startLabel: opts.startLabel || formatTick(opts.startTick),
        confirmedAt: this.host.now(), examinedMessages: entries.length, unresolved: boot.unresolved.map((u) => `${u.eventId}: ${u.explanation.join('; ')}`), mode: opts.mode,
        ...takeoverFields,
      },
      bootstrapRecords: boot.records,
      revision: 1,
      acceptedHead: null,
      transcriptFingerprint: '',
      manifest: [],
      interpretations: {},
      ledgerRecords: [],
      planRevisions: [],
      activePlanId: null,
      manifests: {},
      pendingTransaction: null,
      recoveryState: { status: 'ok' },
      uiPreferences: prev?.uiPreferences || { inspectorOpen: false, spoilers: false },
      configRevisions: [{ at: this.host.now(), summary: `bound ${L.pack.pack_id}@${L.pack.pack_version} at ${formatTick(opts.startTick)}` }],
      // the world reacts to the player: part of every chat bound from 1.4.0 (the Persona is read at the first turn)
      integration: { since: ENGINE_RELEASE },
      ...(cleanProfileId ? { worldProfileId: cleanProfileId } : {}),
      ...(cleanBaseline ? { worldBaseline: cleanBaseline } : {}),
      ...(cleanConvergence ? { convergence: cleanConvergence } : {}),
    };
    verify();
    verifySelection();
    this.resetPackAnomalyState();
    this.bindingEpoch++;
    this.host.setCampaign(data);
    this.packCache = { hash: L.hash, loaded: L };
    this.lastPackOutcome = { status: 'ok', text: null, file: data.packRef?.file, transient: false };
    await this.host.save();
    if (this.campaign() !== data || data.chatId !== this.host.chatId()) throw new EngineError('stale_response', '建档时已切换聊天。');
    verifySelection();
    this.emit();
    return { unresolved: data.binding.unresolved, pending: boot.pending, examined: entries.length };
  }

  /** Set or clear the bound world profile ID for this campaign (omitted/'default'/invalid clears the field). Persists & verifies even while paused! */
  async updateLocalSetting(key:string,text?:string):Promise<void> {
    const revision=this.campaign()?.revision;
    return this.runScopedCampaignMutation('mutate','local_setting',async ({campaign:c,saveNow})=>{
      if(c.revision!==revision)throw Error('本局已经变化，请重新确认设置。');
      if(key==='*'&&text===undefined){
        for(const k of localKeys(DEFAULT_SETTINGS))setLocalValue(DEFAULT_SETTINGS,c,k);
      }else setLocalValue(DEFAULT_SETTINGS,c,key,text);
      c.configRevisions.push({at:this.host.now(),summary:`Local option ${key} ${text===undefined?'cleared':'set'}`});
      await saveNow();
      this.host.onCampaignSettings?.();
      this.emit();
    });
  }

  async setSpoilers(enabled:boolean):Promise<void> {
    if (!this.campaign()) return;
    return this.runScopedCampaignMutation('mutate','set_spoilers',async ({campaign:c,saveNow})=>{
      if (c.uiPreferences.spoilers === enabled) return;
      c.uiPreferences.spoilers = enabled;
      await saveNow();
      this.bindingEpoch++;
      this.emit();
    });
  }

  async setWorldProfile(profileId: string | undefined): Promise<void> {
    if (!this.campaign()) return;
    return this.runScopedCampaignMutation('mutate', 'set_world_profile', async ({ campaign: c, saveNow }) => {
      const next = normalizeCampaignWorldProfileId(profileId);
      const prev = c.worldProfileId;
      if (profileId!==undefined && profileId!=='default' && next!==profileId)
        throw new EngineError('configuration_conflict','世界观档案编号无效，未切换。');
      if ((prev || undefined) === (next || undefined)) return;
      retainUnmatchedBaseline(c);
      const old=baselineForProfile(c.worldBaseline,prev);
      const id=next??'default';
      const saved=baselineForProfile(c.worldBaseline,id)??baselineForProfile(c.inactiveWorldBaselines?.[id],id);
      if(old) (c.inactiveWorldBaselines??={})[old.profileId]=old;
      if(saved) {
        c.worldBaseline=saved;
        if(c.inactiveWorldBaselines)delete c.inactiveWorldBaselines[id];
      } else if(old)delete c.worldBaseline;
      switchLocalLore(c,prev??'default',id);
      invalidateAnchorPolicy(c);
      if (next) c.worldProfileId = next;
      else delete c.worldProfileId;
      c.configRevisions.push({ at: this.host.now(), summary: next ? `world profile set to ${next}` : 'world profile reset to default' });
      await saveNow();
      this.bindingEpoch++;
      this.loreApplied = null;
      this.pendingTurnMindPlans = this.lastTurnMindPlans = null;
      this.emit();
    });
  }

  /** Set or clear the captured worldbook baseline snapshot for this campaign (sanitized before persistence). Persists & verifies even while paused! */
  async setWorldBaseline(baseline: WorldbookBaseline | undefined): Promise<void> {
    if (!this.campaign()) return;
    return this.runScopedCampaignMutation('mutate', 'set_world_baseline', async ({ campaign: c, saveNow }) => {
      const clean = requireProfileBaseline(baseline,c.worldProfileId);
      if (JSON.stringify(c.worldBaseline ?? null) === JSON.stringify(clean ?? null)) return;
      retainUnmatchedBaseline(c);
      if (clean) c.worldBaseline = clean;
      else delete c.worldBaseline;
      c.configRevisions.push({ at: this.host.now(), summary: clean ? `worldbook baseline updated (${clean.entries.length} entries)` : 'worldbook baseline cleared' });
      await saveNow();
      this.emit();
    });
  }

  /** L1 true read-only pause-resume check (Addendum Section 2 Row 1): detects added/edited/deleted/swiped/reordered floors with 0 writes and 0 model calls. */
  async previewResumeReadOnly(): Promise<PauseResumePreview> {
    const c = this.campaign();
    if (!c) {
      throw new EngineError('invalid_pack', this.tr('当前对话尚未绑定世界织机存档。', 'No campaign bound to this chat.'));
    }
    const entries = this.peekTranscript();
    const probed = await this.inspectPackReadOnly(c, { bypassCache: true });
    return buildPauseResumePreview({
      campaign: c,
      currentChatId: this.host.chatId(),
      currentIntegrity: this.host.integrity(),
      entries,
      loadedPack: probed.overlaid,
      packOutcome: probed.outcome,
    });
  }

  async setEnabled(enabled: boolean, opts?: { expectedPreviewFingerprint?: string }): Promise<void> {
    if (!this.campaign()) return;
    return this.runScopedCampaignMutation('mutate', enabled ? 'resume_campaign' : 'pause_campaign', async ({ campaign: c, assertAlive, saveNow }) => {
      if (Boolean(c.enabled) === Boolean(enabled)) return;
      if (!enabled) {
        // Pause: persist enabled=false with verified read-back while keeping any unresolved recoveryState intact!
        c.enabled = false;
        c.configRevisions.push({ at: this.host.now(), summary: 'disabled for this chat' });
        await saveNow();
        this.current = null;
        this.setStatus('disabled', '');
        return;
      }

      // Resume (Addendum Section 2 Row 1):
      // 1) Re-check L1 read-only preview & fingerprint if confirmed from preview modal
      const entriesBefore = this.peekTranscript();
      const probed = await this.inspectPackReadOnly(c, { bypassCache: true });
      assertAlive('after_resume_pack_probe');
      const resumePreview = buildPauseResumePreview({
        campaign: c,
        currentChatId: this.host.chatId(),
        currentIntegrity: this.host.integrity(),
        entries: entriesBefore,
        loadedPack: probed.overlaid,
        packOutcome: probed.outcome,
      });
      if (opts?.expectedPreviewFingerprint && (!resumePreview.packReady || resumePreview.previewFingerprint !== opts.expectedPreviewFingerprint)) {
        throw new EngineError(
          'stale_response',
          this.tr('恢复确认前资料包、聊天内容或存档状态已发生变化，请重新查看恢复预览后再确认。', 'Pack, chat or campaign state changed since preview; review the updated resume preview first.'),
        );
      }
      this.lastPackOutcome = probed.outcome;
      c.enabled = true;
      c.configRevisions.push({ at: this.host.now(), summary: 'enabled' });

      if (probed.loaded && probed.outcome.status === 'ok') {
        this.packUnreadable = null;
        this.packCache = { hash: probed.loaded.hash, loaded: probed.loaded };
        // Persist enabled=true AND compute local replay state with ZERO automatic paid model calls!
        // Preserves prior conflict/unsaved states and places any pause-period differences into pending_backfill.
        const priorUnsaved = c.recoveryState.status === 'unsaved' ? deepClone(c.recoveryState) : null;
        await this.refreshLocalReplayAndPersist(c, probed.loaded, saveNow, 'resume');
        if (priorUnsaved) {
          c.recoveryState = priorUnsaved;
          this.setStatus('error', priorUnsaved.reason || 'Unsaved state remains pending', {
            errorKind: 'persistence_failure',
            canRetry: true,
          });
        }
        return;
      }

      // Pack is unavailable or outdated on resume: persist enabled=true, surface exact 10-state pack diagnostic, 0 model calls.
      await saveNow();
      this.current = null;
      if (probed.outcome.status === 'schema_outdated') {
        this.packUnreadable = probed.outcome.detail || 'schema outdated';
        const pres = describePackLoadOutcome(probed.outcome, c);
        this.setStatus('error', this.tr(pres.messageZh, pres.messageEn), { errorKind: 'pack_outdated' });
      } else if (probed.outcome.status === 'file_not_found') {
        this.packUnreadable = null;
        const pres = describePackLoadOutcome(probed.outcome, c);
        this.setStatus('error', this.tr(pres.messageZh, pres.messageEn), { errorKind: 'pack_missing' });
      } else {
        this.packUnreadable = null;
        const pres = describePackLoadOutcome(probed.outcome, c);
        this.setStatus('error', this.tr(pres.messageZh, pres.messageEn), { errorKind: 'provider_failure', canRetry: true });
      }
    });
  }

  /**
   * Unified engine unbind (M30.1a Section 2.3):
   * - Runs under `runScopedCampaignMutation('unbind', ...)` with pinned target & write-lock check.
   * - Restores ONLY provably WorldLoom-hidden floors via `prepareFloorRestore` BEFORE saving, and verifies via
   *   independent `/api/chats/get` read-back that `chat_metadata.canonEngine` is gone and floor states are intact.
   * - Rolls back memory & floor flags if save/read-back fails; clears memory, `packUnreadable`, and lock ONLY after verified read-back!
   */
  async unbindCampaign(opts?: {
    prepareFloorRestore?: (campaign: CampaignData) => {
      restoredIndices: number[];
      preservedHiddenIndices: number[];
      totalMessages?: number;
      rollbackFloors?: () => void;
    };
    onReleaseLock?: () => void;
  }): Promise<{ restoredFloors: number }> {
    return this.runScopedCampaignMutation('unbind', 'unbind_campaign', async ({ fence, campaign: priorCamp, saveNow }) => {
      const priorSnapshot = deepClone(priorCamp);
      const floorPrep = opts?.prepareFloorRestore
        ? opts.prepareFloorRestore(priorCamp)
        : { restoredIndices: [], preservedHiddenIndices: [] };
      this.host.setCampaign(null);
      try {
        await saveNow({
          mode: 'unbind',
          activeCampaign: null,
          skipRollbackOnFailure: true,
          expectedUnhiddenIndices: floorPrep.restoredIndices,
          expectedPreservedHiddenIndices: floorPrep.preservedHiddenIndices,
          expectedTotalMessages: floorPrep.totalMessages,
        });
      } catch (err) {
        const outcome: PersistenceOutcomeKind = (err as { outcome?: PersistenceOutcomeKind } | null)?.outcome ?? 'failed';
        // For `unbind`:
        // - `not_sent` / `failed` / `readback_mismatch` (read-back positively read disk and saw `canonEngine` is STILL present!)
        //   => server is definitely still bound -> safely roll back floor flags & restore `priorSnapshot`.
        // - `dispatched_unknown` (unbind write WAS sent, read-back failed so server state is unknown!)
        //   => quarantine in `pendingUnbindVerification` and BLOCK all ordinary writes so we never resurrect an already-unbound save!
        const confirmedStillBoundOnServer =
          outcome === 'not_sent' || outcome === 'failed' || outcome === 'readback_mismatch';
        const stillOnPinned =
          this.host.chatId() === fence.chatId
          && (!this.host.matchesTarget || !fence.pinnedTarget || this.host.matchesTarget(fence.pinnedTarget));
        if (stillOnPinned) {
          if (confirmedStillBoundOnServer) {
            floorPrep.rollbackFloors?.();
            this.host.setCampaign(deepClone(priorSnapshot));
          } else {
            const reasonZh = this.tr(
              `解绑请求已发送，但读回校验未完成（${(err as Error).message}）。已暂停本局普通写入以防把旧绑定重新写回服务器；请点击「核实解绑状态」或刷新页面确认。`,
              `Unbind write was dispatched, but read-back verification failed (${(err as Error).message}). Ordinary writes are suspended until server state is verified read-only.`,
            );
            const quarantined = deepClone(priorSnapshot);
            quarantined.recoveryState = {
              status: 'unsaved',
              errorKind: 'unbind_verification_pending',
              reason: reasonZh,
              at: this.host.now(),
            };
            // Keep `host.setCampaign(null)` so even a background host `saveChatDebounced()` can NEVER write `canonEngine` back to an already-unbound file!
            this.host.setCampaign(null);
            this.pendingUnbindVerification = {
              chatId: fence.chatId!,
              pinnedTarget: fence.pinnedTarget,
              priorCampaign: deepClone(priorSnapshot),
              quarantinedCampaign: quarantined,
              rollbackFloors: floorPrep.rollbackFloors,
              onReleaseLock: opts?.onReleaseLock,
              reason: reasonZh,
              at: this.host.now(),
            };
            this.setStatus('error', reasonZh, {
              errorKind: 'persistence_failure',
              canRetry: false,
            });
            this.emit();
          }
        }
        throw err;
      }
      this.pendingUnbindVerification = null;
      this.current = null;
      this.packCache = null;
      this.overlayCache = null;
      this.memoCache = null;
      this.resetPackAnomalyState();
      this.pendingTurnMindPlans = null;
      this.lastTurnMindPlans = null;
      this.copilotAbort?.abort();
      this.copilotPending = null;
      this.copilot = { phase: 'idle' };
      this.bindingEpoch++;
      this.setStatus('idle', '');
      opts?.onReleaseLock?.();
      this.emit();
      return { restoredFloors: floorPrep.restoredIndices.length };
    });
  }

  /** Recheck the saved prefix before accepting any skip. Only the unresolved suffix is negotiable. */
  async adoptTakeoverScope(scope: 'latest' | 'recent', recentCount = 20): Promise<ReplayResult | null> {
    this.assertNoPendingUnbindLock();
    if ((scope !== 'recent' && scope !== 'latest') || (scope === 'recent' && (!Number.isSafeInteger(recentCount) || recentCount < 1)))
      throw new EngineError('incompatible_adapter', '请选择有效的接管范围，补读条数必须是正整数。');
    const preview = this.peekTranscript();
    const expectedCount = this.status.pendingBackfillCount;
    return this.runScopedCampaignMutation('mutate', 'takeover', async ({ campaign: c, assertAlive, saveNow }) => {
      if (!c.enabled || c.recoveryState.status === 'unsaved' || c.recoveryState.status === 'conflict' || c.pendingTransaction) {
        throw new EngineError('incompatible_adapter', '请先恢复本局、完成保存或处理冲突，再选择接管范围。');
      }
      const pack = await this.ensurePack(c, false);
      assertAlive('preview');
      if (c.chatId !== this.host.chatId() || earliestChange(preview, this.peekTranscript()) !== -1)
        throw new EngineError('stale_response', '聊天内容已变化，请重新确认接管范围。');
      const entries = this.host.readTranscript();
      const result = replay({pack, branchId: c.branchId, bootstrap: c.bootstrapRecords, manual: c.manualRecords,
        entries, store: c.interpretations, skipMessageIds: c.binding.takeoverBaselineIds, readOnly: true});
      const review = reviewTakeover(c, entries, result);
      if (review.divergence !== undefined) throw new EngineError('conflicting_transcript', this.divergenceText(review.divergence));
      if (!review.pending.length) return result;
      if (expectedCount !== undefined && expectedCount !== review.pending.length)
        throw new EngineError('stale_response', '待处理消息数已变化，请重新核对范围。');
      const plan = takeoverSelection(c.binding, review.pending, scope, recentCount);
      const assertScope = () => {
        assertAlive('confirmed_range');
        if (earliestChange(entries, this.peekTranscript()) !== -1)
          throw new EngineError('stale_response', '聊天内容已变化，请重新确认接管范围。');
      };
      const original = c.binding;
      const before = {current:this.current, status:this.status, recovery:c.recoveryState};
      let rolledBack = false;
      const record = {at: this.host.now(), summary: `takeover ${scope}: skip ${plan.added} new, read ${plan.count}`};
      c.binding = {...original, ...plan.fields, examinedMessages: entries.length};
      c.configRevisions.push(record);
      let attempted = false;
      try {
        return await this.reconcileInner('takeover_adopt', {allowModel: plan.count > 0, assertScope,
          save: async () => {
            assertScope();
            // A later failure must never undo an earlier verified checkpoint.
            const checkpointed = attempted;
            attempted = true;
            try {
              await saveNow({skipRollbackOnFailure: checkpointed});
            } catch (err) {
              const outcome = (err as {outcome?: PersistenceOutcomeKind}).outcome;
              rolledBack = !checkpointed && (outcome === 'not_sent' || outcome === 'failed');
              throw err;
            }
          }});
      } catch (err) {
        if (!attempted && c.configRevisions.at(-1) === record) {
          c.binding = original;
          c.configRevisions.pop();
        }
        // A definite no-write rolls the campaign back inside saveNow. Match the visible
        // projection to that rollback too. Uncertain writes stay blocked as unsaved.
        if (rolledBack && this.campaign() === c && !c.configRevisions.includes(record)) {
          c.recoveryState = before.recovery;
          this.current = before.current;
          this.status = before.status;
          this.emit();
        }
        throw err;
      }
    });
  }

  private divergenceText(index: number) {
    return this.tr(`第 ${index + 1} 楼起的历史与存档不一致。已保留原进度，不能直接跳过。请核对编辑、删除或切换的回复，恢复原文或确认重建后续记录。`,
      `History diverges at message ${index + 1}. Progress is preserved. Restore the original selection or confirm a rebuild before skipping.`);
  }

  /** Detect rename vs branch vs import when the chat id/integrity differs from the stored binding. */
  async onChatLoaded(): Promise<void> {
    // another chat is under the engine: whatever is running was for the one before, and ends before this one is read
    this.chatLoadEpoch++;
    this.opActive?.abort.abort();
    return this.changeNow(() => this.chatLoadedNow());
  }
  private async chatLoadedNow(): Promise<void> {
    this.loreApplied=null;
    const loadedChatId = this.host.chatId() || '';
    if (this.pendingUnbindVerification && (!loadedChatId || this.pendingUnbindVerification.chatId === loadedChatId)) {
      this.pendingUnbindVerification = null;
    }
    const c = this.campaign();
    this.current = null;
    this.packCache = null;
    this.overlayCache = null;
    this.resetPackAnomalyState();
    this.bindingEpoch++;
    this.pendingTurnMindPlans = null;
    this.lastTurnMindPlans = null;
    // the dates shown are this chat's from here on (not the last chat's, also when this one has no game)
    WorldIndex.displayOrigin = c?.binding.originDate || null;
    this.copilotAbort?.abort();
    this.copilotPending = null;
    this.copilot = { phase: 'idle' };
    if (!c) { this.setStatus('idle'); return; }
    if (this.host.isGroup()) { this.setStatus('disabled', 'group chats unsupported'); return; }
    // a copilot proposal that was being tried when the page closed was never approved
    const skipUnchangedLoad = c.chatId === loadedChatId && !c.pendingTransaction && c.recoveryState.status === 'ok'
      && !c.manualRecords?.some(m => m.provisional);
    const chatId = this.host.chatId() || '';
    const integ = this.host.integrity();
    const moved = c.chatId !== chatId;
    const epoch = this.chatLoadEpoch;
    let fork = !!(c.integrity && integ && c.integrity !== integ);
    // Luker may rotate integrity even on a rename. Only a complete file list can distinguish it from a copy.
    if (moved && this.host.classifyCampaignMove) {
      const kind = await this.host.classifyCampaignMove(c.chatId,chatId).catch(()=>'unknown' as const);
      if (epoch !== this.chatLoadEpoch || this.campaign() !== c || this.host.chatId() !== chatId || this.host.integrity() !== integ) return;
      if (kind === 'unknown') {
        this.setStatus('conflict','无法确认这是改名还是复制。本页暂时只读，请核对原聊天是否存在并重新打开。');
        return;
      }
      fork = kind === 'copy';
    } else if (c.checkpointRoot) fork = true;
    if (c.manualRecords?.some((m) => m.provisional)) c.manualRecords = c.manualRecords.filter((m) => !m.provisional);
    if (moved) {
      if (fork) {
        // A branch of the conversation: metadata copied with a fresh integrity token -> new branch identity, shared prefix.
        const newBranch = newId('br');
        this.host.inheritPrompts?.(c, chatId, newBranch);
        c.parentBranch = c.branchId;
        c.branchId = newBranch;
        delete c.alignmentMarks;
        delete c.alignmentVersion;
        delete c.alignmentReview;
        // A copied save can diverge in whom the user plays. Require confirmation in the new branch.
        delete c.playerIdentity;
        const kept = new Set(this.host.readTranscript().map((e) => e.messageId));
        if (c.livingWorld) c.livingWorld = pruneLivingWorldForBranch(c.livingWorld, kept);
        delete c.integrationCache;
        delete c.livingWorldCache;
        delete c.upgradeRollback;
        if(c.checkpointRoot){
          // Native copies can keep the old integrity token, and may stop at an earlier message.
          if(c.assetJournal)c.assetJournal=c.assetJournal.filter(b=>kept.has(b.anchor.messageId));
          if(c.manualRecords)c.manualRecords=c.manualRecords.filter(m=>!m.afterMessageId||kept.has(m.afterMessageId));
          if(c.playerProfiles)c.playerProfiles=c.playerProfiles.filter(p=>!p.afterMessageId||kept.has(p.afterMessageId));
          delete c.eventDigest;
          c.revision++;
        }
        c.configRevisions.push({ at: this.host.now(), summary: `branch created from ${c.chatId}` });
      } else {
        c.configRevisions.push({ at: this.host.now(), summary: `chat renamed/moved from ${c.chatId}` });
      }
      c.chatId = chatId;
      c.integrity = integ;
      // Plans and banners from another branch never carry over; manifests are revalidated by reconcile.
      c.planRevisions = c.planRevisions.map((p) => ({ ...p, status: 'stale' as const }));
    }
    if (!c.enabled) {
      // Reloaded paused save: perform 0-write, 0-model read-only pack probe so we pre-warm `packCache` when available
      // and NEVER falsely report `packMissing()` merely because `packCache` was empty!
      const probed = await this.inspectPackReadOnly(c);
      this.lastPackOutcome = probed.outcome;
      if (probed.loaded && probed.outcome.status === 'ok') {
        this.packCache = { hash: probed.loaded.hash, loaded: probed.loaded };
      } else if (probed.outcome.status === 'schema_outdated') {
        this.packUnreadable = probed.outcome.detail || 'schema outdated';
      }
      this.setStatus('disabled', '');
      return;
    }
    try {
      await this.reconcileInner('chat_loaded', { allowModel: false, skipUnchangedLoad });
      if (moved && c.recoveryState.errorKind === 'pending_backfill' && this.campaign() === c
          && this.host.chatId() === chatId && (!this.host.isWriter || this.host.isWriter())) await this.host.save();
    } catch (e) {
      if (
        e instanceof EngineError
        && ['pack_missing', 'pack_outdated', 'invalid_pack', 'provider_failure', 'stale_response', 'cancelled'].includes(e.kind)
      ) {
        // Status & recoveryState are already recorded by reconcileBody; let chat load settle cleanly without crashing callers.
        return;
      }
      throw e;
    }
  }

  /** A native source mutation (edit/delete/swipe) happened. Abort any in-flight op (fences also guard). */
  sourceChanged(reason: string) {
    this.epoch++;
    if (this.opActive && !this.publishing) {
      this.host.log('info', `source changed during operation (${reason}); cancelling ${this.opActive.operationId}`);
      this.opActive.abort.abort();
    }
  }
  private publishing = false;

  // ---------------------------------------------------------------------------------------------
  // Reconciliation

  async reconcile(reason: string, opts: ReconcileOptions = {}): Promise<ReplayResult | null> {
    const target = this.campaign();
    const confirmed = opts.allowModel && target && (!this.host.isWriter || this.host.isWriter()) ? this.captureMutationFence('mutate') : undefined;
    const selection = confirmed ? this.peekTranscript(opts) : undefined;
    const assertScope = () => {
      if (!confirmed || !selection) return;
      this.assertMutationFence(confirmed, 'reconcile');
      if (earliestChange(selection, this.peekTranscript(opts)) !== -1)
        throw new EngineError('stale_response', '已确认的消息范围发生变化，已停止分析。');
    };
    return this.exclusive(() => {
      if (this.campaign() !== target) throw new EngineError('stale_response', '聊天已切换，请重新确认。');
      if (!confirmed || this.changing) return this.reconcileInner(reason, {...opts, allowModel: false});
      assertScope();
      // A previously unstamped message acquires its permanent identity only after confirmation.
      const entries = this.transcriptFor(opts);
      const verify = () => {
        this.assertMutationFence(confirmed, 'reconcile');
        if (earliestChange(entries, this.peekTranscript(opts)) !== -1)
          throw new EngineError('stale_response', '已确认的消息范围发生变化，已停止分析。');
      };
      // Use a single pinned target. Only the adapter's successful read-back may advance
      // integrity between Persona, checkpoint and final writes on the same live chat.
      return this.reconcileInner(reason, {...opts, assertScope: verify,
        save: async () => { verify(); await this.host.save(confirmed.pinnedTarget); }});
    });
  }

  private transcriptFor(opts: { excludeLastAssistant?: boolean }): SourceEntry[] {
    const all = this.host.readTranscript();
    if (opts.excludeLastAssistant && all.length && all[all.length - 1].role === 'gm') return all.slice(0, -1);
    return all;
  }

  /** Transcript prefix matching the active replay (excludes the replaced GM reply during a swipe). */
  activeTranscript(): SourceEntry[] {
    return this.transcriptFor({ excludeLastAssistant: this.opActive?.op === 'swipe' });
  }

  private async reconcileInner(reason: string, opts: ReconcileRun): Promise<ReplayResult | null> {
    if (opts.signal) return withDispatchGuard(opts.signal, opts.assertScope, () => this.reconcileBody(reason, opts));
    const ac = new AbortController();
    this.reconcileAbort = ac;
    const started=Date.now();
    const log = !turnLog(this.host.model) && opts.allowModel === true ? new TurnLog(this.host.model, started) : null;
    // A passive reload must not displace the last real turn. Start on the first actual task or failure.
    const c=this.campaign(),previous=c?.recoveryState.diagnostic;
    let observed:import('./diagnostics').MonitorSink|undefined;
    const attach=()=>{
      if(!log||!c||observed||this.campaign()!==c||!this.host.monitor)return;
      try { observed=this.host.monitor({id:newId('monitor'),op:'rebuild',started,messages:c.manifest.length,
        revision:c.revision,pack:c.packVersion}); } catch { /* optional */ }
    };
    if(log&&this.host.monitor)log.monitor({
      begin:(...args)=>{attach();return observed?.begin(...args)??(()=>{});},
      finish:event=>observed?.finish(event),
    });
    let failure:Error|undefined;
    try {
      const result = await withDispatchGuard(ac.signal, opts.assertScope, () => this.reconcileBody(reason, { ...opts, signal: ac.signal }));
      if(c?.recoveryState.status==='conflict'||c?.recoveryState.status==='unsaved'){
        failure=new Error(c.recoveryState.reason||'无法保存或核对聊天');
      }
      return result;
    }catch(err){failure=err as Error;throw err;}
    finally {
      if(failure)attach();
      if(c&&observed){
        const kind=(failure as EngineError|undefined)?.kind;
        log?.finish({outcome:kind==='cancelled'?'cancelled':kind==='stale_response'?'stale':failure?'failed':'committed',
          reason:failure?.message,where:failure?c.recoveryState.status==='unsaved'?'save':'reconcile':undefined,notes:[],revision:c.revision,
          diagnosis:previous!==c.recoveryState.diagnostic?c.recoveryState.diagnostic:undefined});
      }
      log?.close();
      if (this.reconcileAbort === ac) {
        this.reconcileAbort = null;
        this.backfillControl?.hold.resume();
        this.backfillControl=undefined;
      }
    }
  }

  private async reconcileBody(reason: string, opts: ReconcileRun): Promise<ReplayResult | null> {
    this.assertNoPendingUnbindLock();
    const c = this.campaign();
    if (reason === 'manual_rebuild') {
      if (!c) throw new EngineError('invalid_pack', this.tr('当前对话尚未绑定世界织机存档，无法执行重建。', 'No campaign is bound to this chat.'));
      if (!c.enabled) throw new EngineError('incompatible_adapter', this.tr('本局当前处于已暂停状态，请先恢复本局后再执行重建。', 'This campaign is currently paused; resume it first before rebuilding.'));
      if (this.host.isGroup()) throw new EngineError('incompatible_adapter', this.tr('群聊暂不支持重建。', 'Group chats are not supported.'));
      if (this.host.isWriter && !this.host.isWriter()) {
        throw new EngineError('incompatible_adapter', this.tr('当前标签页处于只读状态（另一标签页正在管理本局），请切回主标签页后再重建。', 'Another tab is the active writer for this campaign; this tab is read-only.'));
      }
      if (c.recoveryState.status === 'unsaved') {
        throw new EngineError('persistence_failure', this.tr('当前仍有未保存成功的更改，请先点击「只补存」完成保存或导出应急副本，再执行重建。', 'There are unsaved changes; retry saving or export an emergency copy before rebuilding.'));
      }
    }
    if (!c || !c.enabled) { this.current = null; return null; }
    if (this.host.isGroup()) { this.setStatus('disabled', 'group chats unsupported'); return null; }
    const readOnly = !!this.host.isWriter && !this.host.isWriter();
    const allowModel = opts.allowModel === true && !readOnly;
    const recordFailure = (kind: string, error: Error, step?: string) => {
      const log = turnLog(this.host.model);
      if (!log || this.opActive || readOnly || this.campaign() !== c) return;
      log.stopAt('reconciling', kind, error, step);
      c.recoveryState.diagnostic = log.snapshot(c, this.settings, newId('op'), 'rebuild', this.host.now(), undefined, []);
    };
    taskDefaults.callTimeoutMs = this.settings.taskTimeoutMs;
    taskDefaults.observer = (task, attempt) => {
      const phase = this.status.phase;
      if (!['reconciling', 'planning', 'validating'].includes(phase)) return;
      const lang = getLang();
      const label = taskStatusLabel(task, lang);
      const retrySuffix = attempt > 1 ? (lang === 'zh' ? `（第 ${attempt - 1} 次重试）` : ` (retry ${attempt - 1})`) : '';
      const taskText = `${label}${retrySuffix}`;
      const base = (phase === 'reconciling' && this.progressBase) || this.status.message.split(' · ')[0];
      const backfill = phase === 'reconciling' && this.progressBackfill
        ? { ...this.progressBackfill, task: taskText }
        : undefined;
      this.setStatus(phase, `${base} · ${taskText}`, backfill ? { backfill } : {});
    };
    WorldIndex.displayOrigin = c.binding.originDate || null;
    const chatAtStart = this.host.chatId();
    const bindingEpochAtStart = this.bindingEpoch;
    let pack: LoadedPack;
    try { pack = await this.ensurePack(c, !readOnly); } catch (e) {
      if (e instanceof EngineError && (e.kind === 'pack_missing' || e.kind === 'pack_outdated' || e.kind === 'invalid_pack' || e.kind === 'provider_failure')) {
        this.current = null;
        this.setStatus('error', e.message, { errorKind: e.kind, canRetry: e.kind === 'provider_failure' } as Partial<StatusInfo>);
      }
      throw e;
    }
    opts.assertScope?.();
    const persist = opts.save ?? (() => this.host.save());
    this.recoverPending(c);
    const entries = this.transcriptFor(opts);
    const changedFrom = earliestChange(c.manifest, entries);
    const prevPhase = this.status.phase;
    if (!this.opActive) this.setStatus('reconciling', reason);
    if (reason === 'retry' && c.recoveryState.status !== 'unsaved') {
      c.recoveryState = { status: 'ok' };
    }
    let r: ReplayResult;
    let guard = 0;
    // Only a standalone, explicitly requested read can be held. A normal
    // generation (including its reconciliation) keeps its own abort policy.
    const control=allowModel&&opts.signal&&opts.signal===this.reconcileAbort?.signal
      ? this.backfillControl={signal:opts.signal,hold:new DispatchHold(),saved:0,waiting:false as boolean,
          valid:()=>this.host.chatId()===chatAtStart&&this.campaign()===c&&this.bindingEpoch===bindingEpochAtStart}
      : undefined;
    const checkRead=()=>{
      opts.assertScope?.();
      if(!control?.valid()||earliestChange(entries,this.peekTranscript(opts))!==-1)
        throw new EngineError('stale_response','暂停期间聊天或历史发生了变化，请重新核对补读范围。');
      if(this.host.isWriter?.()===false)throw new EngineError('persistence_failure','本页已失去写入权限，已停止补读。');
    };
    const saveProgress=async()=>{
      try {
        await persist();
        if(control)control.saved=guard;
      } catch (saveErr) {
        throw new EngineError('persistence_failure',this.tr(
          `历史回填阶段存盘失败，已立即暂停后续付费模型请求以防白跑扣费：${(saveErr as Error).message}`,
          `Checkpoint save failed during backfill; halted further model calls: ${(saveErr as Error).message}`,
        ));
      }
    };
    let pendingBackfillCount = 0;
    let divergence: number | undefined;
    let needsProfile = reason === 'operation' && !!this.opActive && allowModel;
    try {
      const skipSet = c.binding.takeoverBaselineIds?.length ? new Set(c.binding.takeoverBaselineIds) : null;
      // On the first explicit import only, move the normal first-turn profile step before history extraction.
      if (reason === 'binding' && allowModel && c.binding.mode === 'existing' && c.integration &&
          !c.playerProfiles?.length && !c.ledgerRecords.length && !Object.keys(c.interpretations).length &&
          entries.some((e) => e.role !== 'system' && !(skipSet && skipSet.has(e.messageId)))) {
        await this.ensureProfile(opts.signal, 'binding', persist);
        if (this.host.chatId() !== chatAtStart || this.campaign() !== c)
          throw new EngineError('stale_response', '建立玩家档案时已切换聊天。');
        pack = this.pack();
        this.setStatus('reconciling', reason);
      }
      for (;;) {
        r = replay({ pack, branchId: c.branchId, bootstrap: c.bootstrapRecords, manual: c.manualRecords, entries, store: c.interpretations, skipMessageIds: skipSet ?? undefined });
        if (r.issue?.status === 'conflict') break;
        // Excluding a previously analysed greeting can produce a clean but shorter replay.
        // Keep the original selection until the player confirms that change, even on reload.
        if ((!allowModel || reason === 'operation') && changedFrom >= 0
            && c.manifest[changedFrom]?.role === 'gm' && entries[changedFrom]?.role === 'system'
            && c.manifest[changedFrom].messageId === entries[changedFrom].messageId
            && !skipSet?.has(entries[changedFrom].messageId)) {
          divergence = changedFrom;
          pendingBackfillCount = 1 + entries.slice(changedFrom + 1).filter(e => e.role !== 'system' && !skipSet?.has(e.messageId)).length;
          break;
        }
        const newPlayerTurn = r.issue?.status === 'missing' && r.issue.entry.role === 'user'
          && r.issue.index === entries.length - 1 && c.recoveryState.errorKind !== 'pending_backfill'
          && (r.issue.index >= c.manifest.length || (r.issue.index === c.manifest.length - 1
            && c.manifest[r.issue.index].role === 'user' && c.manifest[r.issue.index].messageId !== r.issue.entry.messageId));
        if (needsProfile && (!r.issue || newPlayerTurn)) {
          needsProfile = false;
          opts.assertScope?.();
          const log = turnLog(this.host.model);
          if (log) log.stage = 'profile';
          await this.ensureProfile(opts.signal, this.opActive!.operationId, persist);
          if (log) log.stage = 'reconcile';
          opts.assertScope?.();
          // A newly read Persona may have added a manual seed, even with the same pack.
          pack = this.pack();
          continue;
        }
        if (!r.issue) break;
        const issue = r.issue;
        // A cancelled live send leaves its own unsent player input at the end. Do not treat it
        // as imported history until a subsequent chat load actually encounters it.
        if (newPlayerTurn && reason === 'post_operation') break;
        if (!allowModel || (reason === 'operation' && !newPlayerTurn)) {
          const review = reviewTakeover(c, entries, r);
          pendingBackfillCount = review.pending.length;
          divergence = review.divergence;
          break;
        }
        opts.assertScope?.();
        if(control?.hold.paused){
          checkRead();
          if(guard>control.saved)await saveProgress();
          control.waiting=true;
          try { await control.hold.wait(control.signal); }
          catch { throw new EngineError('cancelled','已停止补读。'); }
          finally { control.waiting=false; }
          checkRead();
        }
        if (++guard > entries.length * 2 + 4) throw new EngineError('conflicting_transcript', 'reconciliation did not converge');
        const excluded = (e: SourceEntry) => e.role === 'system' || skipSet?.has(e.messageId);
        const skippedBefore = entries.slice(0, issue.index).filter(excluded).length;
        const skippedTotal = entries.filter(excluded).length;
        const backfill = computeBackfillProgress({
          issueIndex: issue.index,
          entriesLength: entries.length,
          role: issue.entry.role === 'user' ? 'user' : 'assistant',
          skippedBefore,
          skippedTotal,
        });
        this.progressBackfill = backfill;
        this.progressBase = formatBackfillProgressBase(backfill, getLang());
        this.setStatus('reconciling', this.progressBase, { backfill });
        this.examiningInput = !!this.opActive && issue.index === entries.length - 1 && issue.entry.role === 'user';
        // Pre-binding messages on an existing chat were already written and accepted by the player before
        // WorldLoom was enabled. Accept them as-is on their first backfill (waivers stay recorded on the
        // interpretation) so a long import does not stall on every historical preset quirk; later edits still
        // get full conflict checking because the messageId already has an earlier interpretation.
        const importAccept = issue.status === 'missing'
          && (c.binding.mode === 'existing' || reason === 'takeover_adopt')
          && c.binding.takeoverScope !== 'latest'
          && issue.index < (c.binding.examinedMessages || 0)
          && !Object.keys(c.interpretations).some((k) => k.startsWith(`${issue.entry.messageId}:`));
        const interp = issue.status === 'missing'
          ? await this.interpretMessage(issue.entry, issue.index, entries, r, opts.signal, null, importAccept)
          : await this.interpretMessage(issue.entry, issue.index, entries, r, opts.signal, issue.reasons, issue.candidates.some((x) => x.accepted));
        // the chat changed while the model was working: what is under the host now is another chat's conversation
        if (this.host.chatId() !== chatAtStart || this.campaign() !== c || this.bindingEpoch !== bindingEpochAtStart) {
          throw new EngineError('stale_response', 'chat changed during reconciliation');
        }
        if (this.host.isWriter && !this.host.isWriter()) {
          throw new EngineError('persistence_failure', this.tr('回填途中失去写入权限（另一标签页接管了本局），已立即停止后续模型请求。', 'Lost writer lock during backfill; halted further model dispatch.'));
        }
        opts.assertScope?.();
        const list = interpretationsFor(c.interpretations, interp.key).filter((x) => !sameBasis(x, interp));
        list.push(interp);
        c.interpretations[interp.key] = list.slice(-6);
        // Checkpoint long backfills every 10 interpreted messages: if saving fails, STOP further paid LLM dispatches immediately!
        if (guard % BACKFILL_CHECKPOINT_EVERY === 0) await saveProgress();
        // Fences: abort if the source moved meanwhile.
        // The confirmed selection is immutable. A changed tail needs a new decision.
        opts.assertScope?.();
      }
      this.progressBase = '';
      this.progressBackfill = undefined;
      this.examiningInput = false;
      if (this.status.backfill) {
        delete this.status.backfill;
        this.syncLiveBackfill(undefined);
      }
    } catch (e) {
      this.progressBase = '';
      this.progressBackfill = undefined;
      this.examiningInput = false;
      if (this.status.backfill) {
        delete this.status.backfill;
        this.syncLiveBackfill(undefined);
      }
      if (this.host.chatId() !== chatAtStart || this.campaign() !== c) throw new EngineError('stale_response', 'chat changed during reconciliation');
      const err = e as EngineError;
      // stopped by the player, or overtaken by a change of the conversation: nothing failed (what is still to be
      // read is read by the next rebuild or turn)
      if (err.kind === 'cancelled' || err.kind === 'stale_response') {
        if (err.kind === 'cancelled' && guard > 0) { try { await persist(); } catch { /* best-effort checkpoint */ } }
        if (!this.opActive) this.setStatus(c.recoveryState.status === 'ok' ? 'idle' : prevPhase, c.recoveryState.status === 'ok' ? 'Cancelled.' : this.status.message);
        throw e;
      }
      if (err.kind === 'persistence_failure') {
        c.recoveryState = { status: 'unsaved', errorKind: 'persistence_failure', reason: redactDiagnostic(err.message), at: this.host.now() };
        recordFailure('persistence_failure', err, 'save');
        this.setStatus('error', err.message, { errorKind: 'persistence_failure', canRetry: true });
        throw e;
      }
      c.recoveryState = { status: 'error', errorKind: err.kind || 'provider_failure', reason: redactDiagnostic(err.message), at: this.host.now() };
      recordFailure(err.kind || 'provider_failure', err);
      this.setStatus('error', err.message, { errorKind: err.kind, canRetry: true });
      try { await persist(); } catch { /* reported below */ }
      throw e;
    }
    if (this.host.chatId() !== chatAtStart || this.campaign() !== c || this.bindingEpoch !== bindingEpochAtStart) {
      // The chat changed while models were working: never adopt or save state for another chat.
      throw new EngineError('stale_response', 'chat changed during reconciliation');
    }
    if (pendingBackfillCount > AUTO_RECONCILE_MODEL_LIMIT && (r!.issue || divergence !== undefined)) {
      const first = divergence ?? r!.issue!.index;
      const result = r!;
      const pauseReason = divergence !== undefined ? this.divergenceText(divergence)
        : this.tr(`检测到 ${pendingBackfillCount} 条历史消息尚未解析。选「从最新起跑（0 调用）」只跳过新增消息，也可确认补读最近几条或全部。`,
          `${pendingBackfillCount} messages pending. Skip new messages for free or confirm how many to read.`);
      if (c.recoveryState.status === 'unsaved' || c.recoveryState.status === 'conflict') {
        this.setStatus(c.recoveryState.status === 'unsaved' ? 'error' : 'conflict', c.recoveryState.reason || '', {
          errorKind: c.recoveryState.errorKind, canRetry: true });
        if (reason === 'operation') throw new EngineError('conflicting_transcript', pauseReason);
        return result;
      }
      c.recoveryState = {
        status: 'error',
        errorKind: 'pending_backfill',
        messageId: entries[first]?.messageId,
        messageIndex: first,
        reason: pauseReason,
        at: this.host.now(),
      };
      this.current = { replay: result, index: this.readIndex(pack, result.state) };
      if (divergence === undefined) {
        c.ledgerRecords = result.ledger;
        c.manifest = entries.slice(0, first).map((e) => ({ messageId: e.messageId, variantId: e.variantId, contentHash: e.contentHash, role: e.role }));
        c.transcriptFingerprint = result.prefixHashes[first - 1] || 'root';
      }
      this.setStatus('error', pauseReason, { errorKind: 'pending_backfill', canRetry: true, pendingBackfillCount, historyDivergenceIndex: divergence });
      if (reason === 'operation') {
        throw new EngineError('pending_backfill' as EngineError['kind'], pauseReason, pendingBackfillCount);
      }
      return result;
    }
    const issue = r!.issue;
    const result = r!;
    this.current = { replay: result, index: this.readIndex(pack, result.state) };
    if (!issue) { this.pruneFocus(c, pack, result.state); this.prunePreferred(c, pack, result.state); }
    const fingerprintChanged = result.fingerprint !== c.transcriptFingerprint;
    c.ledgerRecords = result.ledger;
    c.manifest = entries.slice(0, issue ? issue.index : entries.length).map((e) => ({ messageId: e.messageId, variantId: e.variantId, contentHash: e.contentHash, role: e.role }));
    // keep the full manifest for change detection when not blocked
    if (!issue) c.manifest = entries.map((e) => ({ messageId: e.messageId, variantId: e.variantId, contentHash: e.contentHash, role: e.role }));
    c.transcriptFingerprint = issue ? result.prefixHashes[issue.index - 1] || 'root' : result.fingerprint;
    if (issue && issue.status === 'missing' && !allowModel && issue.index === entries.length - 1 && issue.entry.role === 'user') {
      // The player's newest message, not read yet (a turn was stopped or failed before it): nothing is wrong with
      // the state; the next turn reads it. An error of the failed turn stays as it is.
      if (c.recoveryState.status === 'conflict') c.recoveryState = { status: 'ok' };
      if (c.recoveryState.status === 'ok') { if (!this.opActive) this.setStatus('idle'); }
      else if (c.recoveryState.status === 'error' && !this.opActive) this.setStatus('error', c.recoveryState.reason || '', { errorKind: c.recoveryState.errorKind, canRetry: true });
    } else if (issue && issue.status !== 'conflict' && !allowModel) {
      // Pending interpretation work (e.g. after a provider failure): not an editorial conflict.
      if (c.recoveryState.status === 'ok') c.recoveryState = { status: 'error', errorKind: 'provider_failure', reason: `message #${issue.index} still needs interpretation; use Retry`, at: this.host.now() };
      this.setStatus('error', c.recoveryState.reason || '', { errorKind: c.recoveryState.errorKind, canRetry: true });
    } else if (issue && (issue.status === 'conflict' || issue.status === 'needs_reeval' || issue.status === 'missing')) {
      const conflictInterp = issue.candidates.find((x) => x.conflict);
      const previous = c.recoveryState;
      c.recoveryState = {
        status: 'conflict', messageId: issue.entry.messageId, messageIndex: issue.index,
        reason: conflictInterp?.conflict?.reason || issue.reasons.join('; '), quote: conflictInterp?.conflict?.quote, at: this.host.now(),
      };
      if (previous.status === 'conflict' && previous.messageId === issue.entry.messageId && previous.reason === c.recoveryState.reason && previous.diagnostic) {
        c.recoveryState.diagnostic = previous.diagnostic;
      } else recordFailure('conflicting_transcript', new Error(c.recoveryState.reason), 'reconcile');
      this.setStatus('conflict', `Message #${issue.index} conflicts with the edited history: ${c.recoveryState.reason}`, { canRetry: true });
    } else {
      // A rebuild resolves editorial conflicts and completed pending backfills; operational errors persist until Retry or a successful turn.
      if (c.recoveryState.status === 'conflict' || c.recoveryState.errorKind === 'pending_backfill') c.recoveryState = { status: 'ok' };
      // Older builds saved a successful retry before clearing the preceding draft
      // error. Require an exact, newer engine commit for that one pending reply.
      const failure=c.recoveryState, diag=failure.diagnostic;
      const last=entries.at(-1);
      if(!readOnly && !this.opActive && !c.pendingTransaction && !fingerprintChanged && changedFrom<0 &&
          failure.status==='error' && failure.op==='normal' && failure.errorKind==='capacity' &&
          diag?.op==='normal' && diag.step==='draft' && diag.kind==='capacity' &&
          c.revision===diag.revision+1 && entries.length===diag.messages+1 &&
          last?.role==='gm' && entries.at(-2)?.role==='user' && c.acceptedHead &&
          interpretationsFor(c.interpretations,baseKey(last)).some(x=>x.origin==='engine_commit' &&
            x.commitId===c.acceptedHead && x.contentHash===last.contentHash && x.createdAt>diag.at)){
        c.recoveryState={status:'ok'};
      }
      if (c.recoveryState.status === 'ok') { if (!this.opActive) this.setStatus('idle'); }
      else if (c.recoveryState.status === 'error' && !this.opActive) this.setStatus('error', c.recoveryState.reason || '', { errorKind: c.recoveryState.errorKind, canRetry: true });
    }
    if (fingerprintChanged || changedFrom >= 0) {
      c.revision++;
      // Plans derived from an older source prefix are stale (revalidated or replanned before use).
      for (const p of c.planRevisions) if (p.status === 'active' && changedFrom >= 0) p.status = 'stale';
    }
    if (readOnly) {
      this.setStatus('disabled', 'Another tab is the active writer for this campaign; this tab is read-only.');
      this.emit();
      return result;
    }
    // Opening an unchanged file on another device must not rotate its version.
    if (opts.skipUnchangedLoad && !issue && !fingerprintChanged && changedFrom < 0 && c.recoveryState.status === 'ok') {
      this.emit();
      return result;
    }
    try {
      const wasUnsaved = c.recoveryState.status === 'unsaved';
      opts.assertScope?.();
      await persist();
      if (wasUnsaved) {
        // Durable now: only a successful save clears the persistence-failure state.
        c.recoveryState = { status: 'ok' };
        await persist();
        this.setStatus('idle', 'Saved');
      }
    } catch (e) {
      c.recoveryState = { status: 'unsaved', reason: (e as Error).message, at: this.host.now() };
      recordFailure('persistence_failure', e as Error, 'save');
      if(this.opActive)turnLog(this.host.model)?.watch('reconcile_save')('fallback',(e as Error).message);
      this.setStatus('error', 'Saving the rebuilt state failed: ' + (e as Error).message, { errorKind: 'persistence_failure', canRetry: true });
      // Explicit maintenance / rebuild / binding actions outside an in-flight story turn must NEVER swallow save errors as fake success!
      const mustPropagateSaveFailure = !this.opActive && new Set([
        'binding',
        'manual_rebuild',
        'backup_import',
        'pack_update',
        'pack_relinked',
        'takeover_adopt',
        'gear_correction',
        'memory_correction',
        'world_settings',
        'identity_updated',
      ]).has(reason);
      if (mustPropagateSaveFailure) {
        this.emit();
        throw new EngineError('persistence_failure', 'Saving the rebuilt state failed: ' + (e as Error).message);
      }
    }
    this.emit();
    return result;
  }

  // ---------------------------------------------------------------------------------------------
  // Message interpretation (extraction for user messages; review/extraction for GM messages)

  private stateFacts(index: WorldIndex, ents: Id[], tick: number): string {
    const lines: string[] = [];
    for (const id of uniq(ents)) {
      if (!index.entityExists(id)) continue;
      const s = index.entityState(id, { tick });
      lines.push(`${s.name} [${id}]: ${s.facts.map((f) => `${f.predicate}=${f.display}`).join('; ') || 'no facts'}`);
    }
    return lines.join('\n');
  }

  /** Entities offered to extraction/discovery/review: the ones this text names (names and aliases), plus the
   *  scene, recent events, the active plan and near HARD outcomes — not the whole cast (211 entities in a large
   *  pack, in several calls per turn). Any other known entity can still be given by its exact name: the gate
   *  resolves names to ids, and a "new" entity with a known name maps to the existing one. */
  /** The entities relevant to a text, for an analysis step. With notes (the steps that judge plausibility: the
   *  world's reaction and the review), each line also carries the entity's short description from the pack. */
  private registry(index: WorldIndex, text: string, extra: Iterable<Id> = [], opts: { notes?: boolean } = {}) {
    const pack = index.pack;
    const ids = new Set<Id>(extra);
    for (const m of index.scanEntities(text)) ids.add(m.id);
    // 称呼 in force (names.ts): words the story uses for someone, as the steps before found them
    const called = index.namesNow().filter((n) => index.entityExists(n.id)).slice(0, 24);
    for (const n of called) ids.add(n.id);
    const denied = index.namesDenied().filter((n) => index.entityExists(n.id)).slice(0, 12);
    for (const o of [...index.state.occurrences.values()].sort((a, b) => b.seq - a.seq).slice(0, 15)) [...o.actors, ...o.affected, ...o.locations].forEach((x) => ids.add(x));
    for (const s of this.activePlan()?.steps || []) if (s.status !== 'invalidated') [...s.actors, ...(s.targets || [])].forEach((x) => ids.add(x));
    const tick = index.state.clock.lo;
    for (const h of pendingHard(pack, index.state, this.hardAnchorPolicy(), tick)) if (h.lo <= tick + this.settings.horizonMinutes) h.event.outcomes.forEach((o) => ids.add(o.entity_id));
    // One line per entry ("id | name | aliases | kind"): half the size of objects.
    const ent = (e: { id: string; name: string; aliases?: string[]; kind: string }) => `${e.id} | ${e.name} | ${(e.aliases || []).join(', ')} | ${e.kind}${opts.notes ? ` | ${index.entityNote(e.id)}` : ''}`;
    const all = [...pack.entities.values(), ...index.state.runtimeEntities.values()];
    return {
      entities_format: opts.notes ? 'id | name | aliases | kind | description' : 'id | name | aliases | kind',
      entities_note: `Entities relevant to this text (${ids.size} of ${all.length} known). For any other known person, place or thing use its exact name; the engine resolves it.`,
      entities: all.filter((e) => ids.has(e.id)).map(ent),
      ...(called.length || denied.length ? {
        names_note: 'Words the story already uses for someone (found in earlier messages; the player\'s own word marked): they mean that one, unless the text clearly means someone else. Words listed as "not" never mean that one.',
        names: [...called.map((n) => `「${n.words}」 = ${n.id} | ${index.entityName(n.id)}${n.source === 'ui' ? " (the player's word)" : ''}`), ...denied.map((n) => `「${n.words}」 not ${n.id} | ${index.entityName(n.id)} (the player's word)`)],
      } : {}),
      predicates: [...pack.predicates.values()].map((p) => `${p.id} (${p.value_type}${p.allowed_values?.length ? `: ${p.allowed_values.join('/')}` : ''}): ${p.description}`),
    };
  }

  /** Candidate occurrences offered to discovery/extraction models (they map indirect references to ids). */
  private occurrenceCatalogue(index: WorldIndex, text: string, limit = 40) {
    const hits = new Set(index.semanticSearch(text, limit, 0.8).map((h) => h.occurrenceId));
    for (const m of index.scanEntities(text)) for (const o of index.occurrencesForEntity(m.id)) hits.add(o);
    // recent actual occurrences (indirect references usually point at recent history)
    const recent = [...index.state.occurrences.values()].sort((a, b) => b.seq - a.seq).slice(0, 15);
    for (const o of recent) hits.add(o.occurrenceId);
    return [...hits].slice(0, limit).map((id) => { const o = index.state.occurrences.get(id)!; return { id, title: o.title, time: occurrenceTime(o), refPhrases: o.refPhrases }; });
  }

  async extractUser(entry: SourceEntry, index: WorldIndex, signal?: AbortSignal, operationId = 'reconcile'): Promise<Interpretation> {
    const pack = index.pack;
    const tick = index.state.clock.lo;
    const opportunities = this.opportunities(index, tick).map((o) => ({ event_id: o.id, title: o.title, hook: o.hook }));
    // The identity this message was written with (an older message is never read with a newer Persona).
    const prof = this.profileFor(entry);
    const persona = prof ? { name: prof.profile.personaName, description: prof.profile.personaText } : this.persona();
    const { ooc: oocParts, story: statementText } = this.ooc(entry.text);
    // a time leap that cannot be used sends the message back before any model call
    const origin = this.campaign()?.binding.originDate || parseOriginLabel(pack.pack.calendar.origin_label) || null;
    const leap = parseLeap(entry.text, origin);
    const leapWhy = leap ? leapProblem(leap, tick, origin) : null;
    if (leapWhy) throw new EngineError('invalid_input', leapWhy);
    const groups = prof ? recognitionGroups(index, prof.profile) : [];
    // the people with the player character where the last reply ended: the message's words are most likely about them
    // (live: the reply's 「寸头混混」 was nobody the next message's 「那个寸头」 could be read as)
    const present = this.presentBefore(entry, index);
    const extractPrompt = groups.length ? `${analysisPrompt(this.host.promptPolicy?.(),'extract_user')}\n${EXTRACT_GROUPS_NOTE}` : analysisPrompt(this.host.promptPolicy?.(),'extract_user');
    const anchor = calendarAnchor(tick, origin);
    const extractInput = {
      message: entry.text,
      ...(oocParts.length ? { ooc_parts: oocParts } : {}),
      persona,
      current_time: { label: formatTick(tick, origin), ...fromTick(tick), ...(anchor ? { calendar_anchor: anchor } : {}) },
      ...this.currentFrameInput(index, tick),
      registry: this.registry(index, entry.text, [...(prof ? [prof.profile.playerId] : []), ...peopleOfNow(index), ...present]),
      occurrences: this.occurrenceCatalogue(index, entry.text),
      opportunities,
      ...(prof ? { engagement_context: this.engagementContext(index, prof.profile, tick) } : {}),
      ...(groups.length ? { recognition_groups: groups.map((g, i) => ({ id: `g${i + 1}`, who: g.who })) } : {}),
      fight_now: fightNowInput(index),
    };
    const out = await this.withTimeout(signal => callStructured<ExtractUserOut>(this.host.model, 'extract_user', extractPrompt, extractInput,
      { signal, operationId, log: (l) => this.debugLog('task', l), maxTokens: outputBudget(entry.text) }), this.settings.taskTimeoutMs * 4, signal);
    // a reference's candidate is an id; one written as a name made into an id is the one entity it names (live, the
    // silver-haired nun was "index-librorum-prohibitorum", an alias of 茵蒂克丝 as an id, and so nobody)
    for (const r of out.references || []) if (r.candidates) r.candidates = uniq(r.candidates.map((x) => candidateId(index, String(x))).filter((x): x is Id => !!x));
    const warnings: string[] = [];
    // the time a time skip in the message moves to: what it says is at that time (words of 称呼 unused since are over)
    const jumpOf = (s: ExtractUserOut['statements'][number]): number | null => {
      const to = s.kind === 'time_proposal' && s.time && Number.isInteger(s.time.day) && Number.isInteger(s.time.minute) && s.time.minute >= 0 && s.time.minute < 1440 ? toTick(s.time) : null;
      return to !== null && to > tick && to - tick <= MAX_TIME_JUMP_MINUTES ? to : null;
    };
    const at = leap?.target ?? Math.max(tick, ...out.statements.filter((s) => quoteInText(s.quote, entry.text)).map(jumpOf).filter((x): x is number => x !== null));
    // 称呼 (names.ts): whom the message's words mean as its reading found them — a reference with one candidate, by
    // words that are not already a name of theirs (never a pronoun) — and who the fight's newcomers are. Written with
    // the message; this message's later steps and every step after it look words up through them (whoIs).
    const refsOne = out.references.filter((r) => r.kind === 'entity' && r.candidates?.length === 1 && index.entityExists(r.candidates[0]) && quoteInText(r.quote, entry.text));
    const read = refsOne.map((r) => ({ r, b: bindingFrom(r.phrase, r.candidates![0], r.quote, 'player') })).filter((x): x is { r: typeof refsOne[number]; b: NameBinding } => !!x.b);
    const known = read.map((x) => x.b);
    const names: NameBinding[] = read.filter((x) => bindable(index, x.r.mode, x.r.ref_kind, x.b.words, x.b.id)).map((x) => x.b);
    // 战斗: the fight as this message starts, goes on with or ends it (combat/message.ts); someone it brings in without
    // a name may be a person of the world, something in it a thing of the setting (combat/who.ts). Outside a fight the
    // people it describes whom the reading could not say are asked about too (live: a thug with 滨面's gun, no fight yet).
    const fightIn: FightOut = out.fight && out.fight.state !== 'none' ? out.fight : { ...(out.fight || {}), state: 'none' };
    if (fightIn.state === 'none') {
      const had = fightIn.new_people || [];
      const unsaid = out.references.filter((r) => r.kind === 'entity' && r.ref_kind === 'person' && r.mode === 'indirect' && !(r.candidates || []).length && quoteInText(r.quote, entry.text)
        && !had.some((p) => String(p.quote || '').includes(r.phrase) || String(r.quote).includes(String(p.name || ''))));
      if (unsaid.length) fightIn.new_people = [...had, ...unsaid.map((r) => ({ name: r.phrase, description: r.phrase, quote: r.quote }))];
    }
    const who = await identifyInFight({
      port: this.host.model, index, fight: fightIn, text: entry.text, timeLabel: formatTick(tick, origin), lore: await this.gameLore(),
      near: uniq([...present, ...peopleOfNow(index), ...(extractInput.registry.entities as string[]).map((l) => l.split(' | ')[0])]), signal, operationId, log: (l) => this.debugLog('task', l),
      player: prof ? { id: prof.profile.playerId } : null, known, at,
    });
    warnings.push(...who.notes);
    names.push(...who.names);
    // someone a fact the player asserts names is whom its words mean (live: 「一个金发混混手持女式手枪」 wrote the gun's
    // holder as the words "金发混混", nobody, while the fight knew him as 滨面); a value that names nobody is no fact
    const entityValue = (x: unknown): Id | null => index.whoOne(x, { text: entry.text, extra: names, at });
    for (const s of out.statements) if (s.kind === 'asserted_fact') s.facts = (s.facts || []).flatMap((f) => {
      const p = pack.predicates.get(f.predicate), eid = entityValue(f.entity_id);
      if (!p || !eid) return [];
      if (f.predicate === 'holder' && (index.entityKind(eid) !== 'object' || pendingTransfer(s.quote))) {
        warnings.push('holder: ignored reversed or incomplete handover');
        return [];
      }
      if (p.value_type !== 'entity_ref' && p.value_type !== 'entity_set') return [{ ...f, entity_id: eid }];
      const ids = (Array.isArray(f.value) ? f.value : [f.value]).map(entityValue);
      if (!ids.length || ids.some((x) => !x)) { warnings.push(`assertion "${s.quote}": ${eid}.${f.predicate} = ${JSON.stringify(f.value)} names no known entity (left out)`); return []; }
      return [{ ...f, entity_id: eid, value: (p.value_type === 'entity_ref' ? ids[0]! : uniq(ids as Id[])) as never }];
    });
    // how long each fact the player asserts holds (ends.ts): only the facts that become records
    const asserted = out.statements.filter((s) => s.kind === 'asserted_fact' && !s.ambiguous && quoteInText(s.quote, entry.text)).flatMap((s) => {
      for (const f of s.facts || []) {
        if (f.predicate === 'holder') f.until = 'lasting';
        else if (f.predicate === 'status' && index.entityExists(f.entity_id))
          f.until = statedDuration(entry.text, s.quote, index.entityName(f.entity_id), f.value) ?? f.until;
      }
      return s.facts || [];
    })
      .filter((f) => pack.predicates.get(f.predicate) && pack.predicates.get(f.predicate)!.value_type !== 'entity_set' && index.entityExists(f.entity_id));
    await this.settleEnds('extract_user', extractPrompt, extractInput, out, asserted.map((f) => ({ get: () => f.until, set: (u: Until) => { f.until = u; }, text: `${f.entity_id}.${f.predicate} = ${JSON.stringify(f.value)}` })),
      pack, index, signal, operationId, 'the player message');
    const records: RecordDraft[] = [];
    const intents: Interpretation['intents'] = [];
    const configRequests: string[] = [];
    const declines: string[] = [];
    let timeJumpTo: number | undefined;
    const st: StoryTime = { lo: tick, hi: tick, precision: 'minute' };
    const due = pendingHard(pack, index.state, this.hardAnchorPolicy(), tick).filter((h) => isDue(h, tick));
    const singleReply = out.statements.filter(s => s.kind === 'engagement').length === 1;
    for (const s of out.statements) {
      if (!quoteInText(s.quote, entry.text)) { warnings.push(`statement ignored (quote not found): ${s.summary}`); continue; }
      // an OOC direction ("if C, then D") is not something the player character does or says, and never an intent
      // shown to the GM as story (the GM gets it as a hidden note)
      if (s.kind === 'ooc_direction' || (['attempted_action', 'spoken_dialogue', 'hypothetical', 'belief'].includes(s.kind) && oocParts.some((o) => quoteInText(s.quote, o)))) continue;
      const src = [{ messageId: entry.messageId, variantId: entry.variantId, contentHash: entry.contentHash, spans: [{ quote: s.quote }] }];
      if (s.kind === 'asserted_fact' && !s.ambiguous) {
        const deltas = [];
        for (const f of s.facts || []) {
          const p = pack.predicates.get(f.predicate);
          if (!p || !index.entityExists(f.entity_id)) continue;
          // configuration conflict: a literal assertion against an already-due HARD outcome
          const hardDueConflict = due.some((h) => h.event.outcomes.some((o) => o.entity_id === f.entity_id && o.predicate === f.predicate && !valuesEqual(o.value, f.value)));
          if (hardDueConflict) {
            configRequests.push(`Assertion "${s.quote}" conflicts with a due HARD requirement; it was not applied. Disable the engine or change the pack binding in settings to alter the contract.`);
            continue;
          }
          // an entity set: what the player asserts joins it
          deltas.push(p.value_type === 'entity_set' ? { op: 'add' as const, entity_id: f.entity_id, predicate: f.predicate, value: f.value }
            : withUntil({ op: 'set' as const, entity_id: f.entity_id, predicate: f.predicate, value: f.value }, f.until as Until | undefined));
        }
        if (deltas.length) records.push({ recordId: newId('rec'), kind: 'user_assertion', storyTime: st, sourceRefs: src, factsSetOrUnset: deltas, eventOccurrenceIds: [], visibility: { mode: 'public', knower_ids: [] }, summary: `User asserted: ${s.summary}`, evidenceKind: 'direct' });
        else intents.push({ quote: s.quote, summary: s.summary });
      } else if (s.kind === 'participation_decline' && s.event_id && pack.events.has(s.event_id)) {
        declines.push(s.event_id);
        records.push({ recordId: newId('rec'), kind: 'participation_decline', storyTime: st, sourceRefs: src, factsSetOrUnset: [], eventOccurrenceIds: [], visibility: { mode: 'public', knower_ids: [] }, summary: `Player declined to take part in ${pack.events.get(s.event_id)!.title}`, evidenceKind: 'direct', declinedEventId: s.event_id });
      } else if (s.kind === 'engagement') {
        const addressed = s.scope_kind === 'contact';
        const rec = addressed && (s.ambiguous || !quoteInText(s.quote, statementText)) ? null : engagementRecord(s, index, tick, src, {
          sideLines: this.campaign()?.sideLines,
          // A short extracted "yes" must not hide the speaker or destination
          // on the same line. Keep distinct multi-offer answers quote-scoped.
          replyText: singleReply && statementText.length <= 300 ? statementText : undefined,
        });
        const decision = rec?.engagement;
        if (rec && decision && (!addressed || !records.some(r => r.engagement?.scopeKind === 'contact'
          && (r.engagement.scopeRef === decision.scopeRef || r.engagement.quote === decision.quote)))) {
          records.push(rec);
          intents.push({ quote: s.quote, summary: `[${decision.stance}] ${addressed ? decision.scopeLabel : s.summary}` });
        } else if (addressed) {
          warnings.push('邀约无法唯一核对或已经答复，保留原话，不另记决定。');
          if (!intents.some(i => i.quote === s.quote)) intents.push({ quote: s.quote, summary: s.quote });
        } else {
          warnings.push(`engagement statement ignored (unknown scope ${s.scope_kind}:${s.scope_ref}): ${s.summary}`);
          intents.push({ quote: s.quote, summary: s.quote });
        }
      } else if (s.kind === 'time_proposal') {
        intents.push({ quote: s.quote, summary: `[${s.kind}] ${s.summary}` });
        // the target time, so the GM can be told which canon events begin during the jump
        const to = jumpOf(s);
        if (to !== null) timeJumpTo = Math.max(timeJumpTo ?? tick, to);
      } else if (s.kind === 'ooc_config_request') {
        configRequests.push(`Out-of-character request "${s.quote}" was not applied to the engine. Use 世界织机 settings to change the binding or disable it.`);
      } else {
        intents.push({ quote: s.quote, summary: `[${s.kind}] ${s.summary}` });
      }
    }
    const fight = fightFromMessage(out.fight, index, entry.text, [{ messageId: entry.messageId, variantId: entry.variantId, contentHash: entry.contentHash, spans: [] }], st, prof?.profile.playerId ?? null, names, at);
    records.push(...fight.records);
    warnings.push(...fight.warnings);
    const named = namingRecord(names, { lo: at, hi: at, precision: 'minute' }, [{ messageId: entry.messageId, variantId: entry.variantId, contentHash: entry.contentHash, spans: [] }], (id) => index.entityName(id), (id) => index.entityKind(id));
    if (named) records.push(named);
    const refs: RefInput[] = out.references.map((r, i) => ({ id: `u${i + 1}`, quote: r.quote, phrase: r.phrase, kind: r.kind, assertion: 'user_input', temporal: r.kind === 'event' ? 'past' : 'present', candidates: r.candidates }));
    const interp: Interpretation = {
      key: baseKey(entry), messageId: entry.messageId, variantId: entry.variantId, contentHash: entry.contentHash, role: 'user', commitId: newId('cmt'),
      createdAt: this.host.now(), origin: 'extraction', records, intents,
      ...(leap?.target
        ? {
            leapTo: leap.target,
            timeJumpTo: leap.target,
            ...(leap.final ? { leapFinal: leap.final } : {}),
            ...(leap.mode ? { leapKind: leap.mode } : {}),
            ...(leap.travelerEntityIds?.length ? { travelerEntityIds: leap.travelerEntityIds } : {}),
          }
        : timeJumpTo != null
          ? { timeJumpTo }
          : {}),
      stateClaims: [], playerActions: [], dependsOn: [], sceneEnd: null, flashback: false,
      sceneEntities: uniq([...(out.scene_entities || []).filter((x) => index.entityExists(x)), ...out.statements.flatMap((s) => (s.entities || []).filter((x) => index.entityExists(x)))]),
      offscreenBasis: [], warnings, configRequests, declines, basisStateHash: undefined,
      ...(groups.length && out.scene_groups !== undefined ? { sceneGroups: groupNames(groups, out.scene_groups) } : {}),
    };
    (interp as Interpretation & { refs?: RefInput[] }).refs = refs;
    return interp;
  }

  /** The people with the player character where the reply before a message ended (its review's present). */
  private presentBefore(entry: SourceEntry, index: WorldIndex): Id[] {
    const c = this.campaign();
    if (!c) return [];
    const excluded = this.excludedEpochMessageIds();
    const tr = this.host.readTranscript().filter((e) => e.role !== 'system');
    const i = tr.findIndex((e) => e.messageId === entry.messageId);
    const prev = (i < 0 ? tr : tr.slice(0, i)).reverse().find((e) => e.role === 'gm' && (!excluded || !excluded.has(e.messageId)));
    return prev ? this.sceneView(interpretationsFor(c.interpretations, baseKey(prev))[0], index)?.present?.filter(id => index.entityExists(id)) || [] : [];
  }

  /** What an interpretation was validated against: the state before its message, and what the earlier messages had
   *  told about the entities it is about (replay.ts: the fast path and scopeHolds). */
  private stampBasis(interp: Interpretation, index: WorldIndex, text: string) {
    const named = uniq(index.scanEntities(text).map((m) => m.id)).filter((x) => !interp.sceneEntities.includes(x));
    if (named.length) interp.named = named;
    const rawState = unprojectedState(index);
    interp.basisStateHash = stateHash(rawState);
    interp.basisScope = scopeOf(rawState, interp);
  }

  private async interpretMessage(entry: SourceEntry, idx: number, entries: SourceEntry[], r: ReplayResult, signal: AbortSignal | undefined, reevalReasons: string[] | null, accept = false): Promise<Interpretation> {
    const pack = this.pack();
    const index = this.readIndex(pack, r.state);
    if (entry.role === 'user') {
      const i = await this.extractUser(entry, index, signal);
      this.stampBasis(i, index, entry.text);
      return i;
    }
    // GM message: retained/extracted review against the current prefix.
    let userEntry: SourceEntry | null = null;
    for (let k = idx - 1; k >= 0; k--) if (entries[k].role === 'user') { userEntry = entries[k]; break; }
    const prevGm = (() => { for (let k = idx - 1; k >= 0; k--) if (entries[k].role === 'gm') return entries[k]; return null; })();
    const prevPresent = prevGm ? this.sceneView(interpretationsFor(this.campaign()!.interpretations, baseKey(prevGm))[0], index)?.present || [] : [];
    // the reply to a time leap is checked with the leap staged again (its plan and the canon events it crosses)
    const uInterp = userEntry ? interpretationsFor(this.campaign()!.interpretations, baseKey(userEntry)).find((x) => x.role === 'user') : null;
    const leapTo = uInterp?.leapTo && uInterp.leapTo > r.state.clock.lo && entries[idx - 1]?.role === 'user' ? uInterp.leapTo : null;
    const lp = leapTo ? await this.stageLeap(index, userEntry!, leapTo, uInterp?.leapFinal ?? null, signal, 'reconcile', { leapKind: uInterp?.leapKind, travelerEntityIds: uInterp?.travelerEntityIds }) : null;
    const rIndex = lp ? lp.index : index;
    const retTemporalCtx = this.buildTemporalContext(rIndex, this.campaign()?.binding.originDate || null);
    const priorSceneInterp = (() => {
      const excluded = this.excludedEpochMessageIds();
      const appliedByKey = new Map(r.applied.map((x) => [x.key, x.interp]));
      for (let k = idx - 1; k >= 0; k--) {
        if (entries[k].role !== 'gm' || excluded?.has(entries[k].messageId)) continue;
        const hit = appliedByKey.get(baseKey(entries[k])) || interpretationsFor(this.campaign()!.interpretations, baseKey(entries[k]))[0];
        if (!hit || hit.flashback) continue;
        return this.sceneView(hit, rIndex) || hit;
      }
      return null;
    })();
    const review = await this.reviewCandidate({
      retainedFloor:idx,text: entry.text, index: rIndex, userEntry, operationId: 'reconcile', signal, mode: 'retained', plan: null, forced: false,
      sceneSeeds: prevGm ? (interpretationsFor(this.campaign()!.interpretations, baseKey(prevGm))[0]?.sceneEntities || []) : [], reevalReasons,
      stagedNotes: lp?.notes || [], stagedHard: lp?.stagedHard, leapTo, accept,
      priorSceneInterp,
      travelerMemoryReview: retTemporalCtx.travelerMemoryReview,
      absenceFogReview: retTemporalCtx.absenceFogReview,
      allowBackwardClock: Boolean(rIndex.state.temporal?.activeExcursion),
    });
    const gate = review.gate;
    // Deterministic agency check after a source edit: narrated player actions must still be
    // authorized by the (edited) user message; otherwise the retained reply is an editorial conflict.
    const sourceChanged = (reevalReasons || []).some((x) => /authorized|content changed|no longer in the selected transcript/.test(x));
    const rawPlayerActs = review.evaluation.player_actions || [];
    const lostAuth = (a: { quote: string }) => rawPlayerActs.some((r) => r.quote === a.quote && !!r.authorized_by_quote);
    const inCombatRetained = Boolean(review.evaluation.fight?.starts);
    const unauthorized = sourceChanged && !leapTo
      ? gate.playerActions.find((a) => !a.authorizedBy && (lostAuth(a) || !voiceAllowsForPacing(playerVoice(this.settings.playerVoice), a.category, this.pacing(), inCombatRetained, a.quote)))
      : undefined;
    if (unauthorized && !accept) gate.violations.unshift(`Narrated player action "${unauthorized.quote}" is not authorized by the edited user message, and no separate cause is described.`);
    const conflict = !accept && (review.evaluation.decision === 'conflict' || gate.violations.length > 0);
    const interp = this.interpretationFromGate(entry.messageId, entry.variantId, entry.contentHash, gate, review, rIndex, userEntry, 'retained_reeval', newId('cmt'));
    this.stampBasis(interp, index, review.text);
    // The plan the reply is settled with is the one of its own time: the one it was written under where that is
    // known and still kept; for the newest reply the plan in force; for an older one none (the plan in force now was
    // made for the story after it, and its steps are not what happened then).
    const c = this.campaign()!;
    // (by the message and variant: an edit of its text leaves it the same reply)
    const writtenUnder = Object.keys(c.interpretations).filter((k) => k.startsWith(`${entry.messageId}:${entry.variantId}:`))
      .flatMap((k) => interpretationsFor(c.interpretations, k)).filter((x) => x.planId).sort((p, q) => p.createdAt - q.createdAt).pop()?.planId;
    const newest = !entries.slice(idx + 1).some((e) => e.role === 'gm');
    const plan = (writtenUnder ? c.planRevisions.find((p) => p.planId === writtenUnder) : null) || (newest && !writtenUnder ? this.activePlan() : null);
    if (plan) interp.planId = plan.planId;
    if (!reevalReasons) interp.origin = 'extraction';
    if (accept) interp.accepted = { waived: uniq([...(gate.waived || []), ...(unauthorized ? [`Narrated player action "${unauthorized.quote}" is not authorized by the user message.`] : []), ...(review.evaluation.decision === 'conflict' ? ['The review judged that the message cannot follow the history.'] : [])]) };
    if (conflict) {
      interp.conflict = { reason: (gate.violations[0] || 'The message cannot follow the edited prefix and describes no separate credible cause.').slice(0, 500), quote: undefined };
      interp.records = [];
    } else if (r.state.temporal?.activeExcursion) {
      if (interp.sceneEnd && !interp.flashback && interp.sceneEnd.lo > r.state.temporal.activeExcursion.currentLocalTick) {
        interp.records.push(this.timeAdvance(interp.sceneEnd, interp.commitId));
      }
    } else if (interp.sceneEnd && interp.sceneEnd.lo > r.state.clock.lo) {
      // GM time advance: adjudicate crossed events (deterministic/model) committed with this message.
      const adj = await adjudicateInterval({
        pack, state: this.overlay(rIndex.state, interp.records), fromExclusive: r.state.clock.lo, toInclusive: interp.sceneEnd.lo,
        exclude: new Set(interp.records.map((x) => x.packEventId).filter(Boolean) as string[]), port: this.host.model, plan, forcedAllowed: true,
        signal, operationId: 'reconcile', facts: review.facts, log: (l) => this.debugLog('task', l), companions: prevPresent.filter((id) => gate.present.includes(id)),
        policy: this.hardAnchorPolicy(),
      });
      mergeClosingBeats(interp.records, adj.records, r.state);
      for (const ar of adj.records) ar.triggerCommitId = interp.commitId;
      interp.records.push(...adj.records);
      interp.offscreenBasis = adj.basis;
      if (lp) { for (const x of lp.records) x.triggerCommitId = interp.commitId; interp.records.unshift(...lp.records); }
      interp.records.push(this.timeAdvance(interp.sceneEnd, interp.commitId));
    }
    if (!interp.conflict) for (const x of await this.relationRecords(r.state, interp.records, signal, 'reconcile')) { x.triggerCommitId = interp.commitId; interp.records.push(x); }
    return interp;
  }

  /** The relation changes that the events these records settle make and this game has to work out (relate.ts), as
   *  records to go with them; none (and no model call) while every pair concerned still follows the original story. */
  private async relationRecords(state: WorldState, records: RecordDraft[], signal: AbortSignal | undefined, operationId: string): Promise<RecordDraft[]> {
    const settled = records.filter((r) => r.packEventId && r.disposition).map((r) => r.packEventId!);
    if (!settled.length) return [];
    const pack = this.pack();
    return settleRelations(this.host.model, pack, this.readIndex(pack, this.overlay(state, records)), settled, { signal, operationId, log: (l) => this.debugLog('task', l) });
  }

  /** A result recorded by hand (强制完成, 结束事件, 关联本局事件, 重新分析 with an after story) carries what it does to the
   *  relations this game has to work out (undone with it). */
  private async withRelations(rec: RecordDraft, operationId: string): Promise<RecordDraft> {
    const changes = (await this.relationRecords(this.current!.replay.state, [rec], undefined, operationId)).flatMap((r) => r.relations || []);
    return changes.length ? { ...rec, relations: [...(rec.relations || []), ...changes] } : rec;
  }

  /** M28: manifest index of the most recent timeline_reset / loop_reset barrier (> 0 when a reset occurred after floor 0,
   *  or >= 0 when an explicit epoch barrier exists). Returns -1 when no epoch barrier is active. */
  private activeEpochBarrierIndex(): number {
    const r = this.current?.replay;
    if (!r || typeof r.activeEpochStartIndex !== 'number') return -1;
    if (r.activeEpochStartIndex > 0) return r.activeEpochStartIndex;
    return (r.state.temporal?.epoch ?? 0) > 0 ? r.activeEpochStartIndex : -1;
  }

  /** M28: messageIds excluded because they lie inside an abandoned (anchor..reset] epoch interval. */
  private excludedEpochMessageIds(): ReadonlySet<string> | null {
    const excluded = this.current?.replay.excludedMessageIds;
    return excluded && excluded.size > 0 ? excluded : null;
  }

  /** M28: GM reply floor indices strictly after `barrierIdx` in the current active epoch (newest first). */
  private currentEpochGmIndexes(barrierIdx: number): number[] {
    const applied = this.current?.replay.applied;
    if (!applied?.length) return [];
    const excluded = this.excludedEpochMessageIds();
    const out: number[] = [];
    for (let i = applied.length - 1; i >= 0; i--) {
      const a = applied[i];
      if (a.index <= barrierIdx) break;
      if (a.interp.role === 'gm' && (!excluded || !excluded.has(a.interp.messageId))) {
        out.push(a.index);
      }
    }
    return out;
  }

  /** M28: true when host sceneTracker (Horae) reflects a GM reply from the current active epoch (never a pre-reset future). */
  private trackerInActiveEpoch(): boolean {
    const barrier = this.activeEpochBarrierIndex();
    if (barrier < 0) return true;
    return this.currentEpochGmIndexes(barrier).length > 0;
  }

  /** Horae's story time at the end of the previous reply as a tick, when it is usable: a new reply (not a
   *  swipe/regenerate/continue), Horae fresh, a calendar date, later than the engine clock and at most 3 days ahead. */
  private horaeTick(clock: number): number | null {
    if (!this.settings.followTrackerTime || this.inOtherFrame() || !this.trackerInActiveEpoch()) return null;
    const h = this.horaeTimeHint().horae_time;
    const origin = this.campaign()?.binding.originDate || null;
    if (!h || !origin) return null;
    const m = h.match(/(\d{3,6})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})\D*?(\d{1,2})[:：](\d{2})/);
    if (!m) return null;
    const t = parseDateLabel(`${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}`, origin);
    return t !== null && t > clock && t <= clock + 3 * 1440 && !this.againstLatestClock(t) ? t : null;
  }

  /** Horae's time for the latest reply is later than that reply's own text allows (live: Horae 08:50 for a reply whose
   *  phone said 八点二十出头 — the story model's state block ran ahead of its prose): not followed. The bound is what the
   *  checked time evidence of that reply accounts for, kept with it (scenetime.ts). */
  private againstLatestClock(t: number): boolean {
    const barrier = this.activeEpochBarrierIndex();
    const last = this.current?.replay.applied.filter((x) => x.interp.role === 'gm' && (barrier < 0 || x.index > barrier)).slice(-1)[0]?.interp;
    return typeof last?.timeBound === 'number' && t > last.timeBound;
  }

  /** Story time as the player sees it: the engine clock, or Horae's time for the latest reply when Horae is fresh
   *  and up to 3 days ahead (the reviewer can misjudge a reply's end — live: "12:10" recorded as 00:10 — and the
   *  engine only catches up at the next turn). Used for the timeline's "now" and the GM's current time. */
  cardTick(floor?:number):number|null{
    const c=this.campaign(),origin=c?.binding.originDate;
    if(!origin||!this.host.cardDate)return null;
    const barrier = this.activeEpochBarrierIndex();
    if (barrier >= 0) {
      if (floor !== undefined) {
        if (floor <= barrier) return null;
        const date = this.host.cardDate(floor);
        return date ? parseDateLabel(date, origin) : null;
      }
      for (const idx of this.currentEpochGmIndexes(barrier)) {
        const date = this.host.cardDate(idx);
        if (!date) continue;
        const parsed = parseDateLabel(date, origin);
        if (parsed !== null) return parsed;
      }
      return null;
    }
    const date=this.host.cardDate(floor);
    return date?parseDateLabel(date,origin):null;
  }
  private advancingDate(clock:number,floor?:number){
    const t=this.cardTick(floor);
    return t!==null&&t>=clock&&t<=clock+4320?t:null;
  }
  storyNow(): number | null {
    const st = this.current?.replay.state;
    if (!st) return null;
    const clock = st.clock.lo;
    if(this.inOtherFrame())return clock;
    const actual=this.advancingDate(clock);
    if(actual!==null)return actual;
    if (!this.settings.followTrackerTime || !this.trackerInActiveEpoch()) return clock;
    try {
      const h = this.host.sceneTracker?.status();
      const origin = this.campaign()?.binding.originDate || null;
      if (!h?.available || h.busy || h.staleIndexes.length || !h.scene?.time || !origin) return clock;
      const m = [h.scene.date, h.scene.time].filter(Boolean).join(' ').match(/(\d{3,6})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})\D*?(\d{1,2})[:：](\d{2})/);
      if (!m) return clock;
      const t = parseDateLabel(`${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}`, origin);
      return t !== null && t > clock && t <= clock + 3 * 1440 && !this.againstLatestClock(t) ? t : clock;
    } catch { return clock; }
  }

  /** Horae's story time at the end of the previous reply (supporting evidence for the reviewer's scene_end). */
  private horaeTimeHint(): { horae_time?: string } {
    try {
      const st = this.host.sceneTracker?.status();
      // swipe/regenerate/continue: Horae's latest state already includes the reply being replaced
      if (this.opActive?.op !== 'normal' || this.inOtherFrame() || !this.trackerInActiveEpoch()) return {};
      if (!st?.available || st.busy || st.staleIndexes.length || !st.scene?.time) return {};
      const hint = [st.scene.date, st.scene.time].filter(Boolean).join(' ');
      const clock = this.current?.replay.state.clock.lo;
      const origin = this.campaign()?.binding.originDate || null;
      const m = hint.match(/(\d{3,6})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})\D*?(\d{1,2})[:：](\d{2})/);
      const t = m && origin ? parseDateLabel(`${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}`, origin) : null;
      if (t !== null && clock !== undefined && this.againstLatestClock(t)) return {};
      return { horae_time: hint };
    } catch { return {}; }
  }

  private timeAdvance(end: StoryTime, commitId: string): RecordDraft {
    return { recordId: newId('rec'), kind: 'time_advance', storyTime: { lo: end.lo, hi: end.lo, precision: end.precision }, sourceRefs: [], factsSetOrUnset: [], eventOccurrenceIds: [], visibility: { mode: 'public', knower_ids: [] }, summary: `Story time advanced to ${formatStoryTime(end)}`, evidenceKind: 'direct', triggerCommitId: commitId };
  }

  private overlay(state: WorldState, records: RecordDraft[]): WorldState {
    const pack = this.pack();
    const recs: LedgerRecord[] = [...state.records];
    let seq = state.lastSeq;
    for (const r of records) recs.push({ ...r, sequence: ++seq, branchId: 'stage', commitId: 'stage' });
    // reduce from scratch keeps the committed state immutable
    return replayRecords(pack, recs);
  }

  /** 角色盘算: what the people in the scene who think before they act make of this moment and do in the reply (one
   *  call for all of them, at most MIND_PLAN_MAX), as the GM's CHARACTER PLANS section; '' when there is nobody to plan
   *  for or the call failed (the reply goes ahead without it). Who is decided here: the pack's people with a 思考方式
   *  other than "rarely" who are in the scene or whom the player's message involves (named, referred to, or in the scene
   *  it sets), those it involves first. */
  private fighterName(index: WorldIndex, profile: PlayerProfile | null, id: Id): string {
    return profile && id === profile.playerId ? profile.personaName : index.entityName(id);
  }

  /** The lorebook as this game has it: entries the world check rewrote or disabled, and its additions. */
  private async gameLore(): Promise<LoreEntry[]> {
    const raw = this.host.lore ? await this.host.lore.entries().catch(() => [] as LoreEntry[]) : [];
    const scan = this.loreScan();
    const out: LoreEntry[] = [];
    for (const e of raw) {
      const o = scan?.overrides.get(`${e.book}|${e.uid}`);
      if (o?.action === 'disable') continue;
      if (o?.action === 'enable') out.push({ ...e, disabled: false, ...(o.content ? { content: o.content } : {}) });
      else out.push(o?.action === 'replace' ? { ...e, content: o.content } : e);
    }
    for (const a of scan?.additions || []) out.push({ book: 'canon-engine', uid: a.id, title: a.title, keys: a.keys, secondary: [], secondaryLogic: null, constant: false, disabled: false, caseSensitive: null, wholeWords: null, content: a.content });
    return out;
  }

  /** 战斗分析 of this turn: what only the engine knows (the lorebook as this game has it, the Persona, the scene) for combat/judge.ts. */
  private async judge(index: WorldIndex, profile: PlayerProfile | null, userEntry: SourceEntry | null, userInterp: Interpretation | null, prevGm: SourceEntry | null, prevGmInterp: Interpretation | null, tick: number, signal: AbortSignal, operationId: string): Promise<Ruling | null> {
    const places = uniq([...(userInterp?.sceneEntities || []), ...(prevGmInterp?.sceneEntities || [])]).filter((id) => index.entityKind(id) === 'place');
    const told = (userInterp?.records || []).filter((r) => r.kind === 'user_assertion').map((r) => `established: ${r.summary.replace(/^User asserted: /, '')}`);
    return judgeFight({
      port: this.host.model, index, overlay: (records) => this.readIndex(index.pack, this.overlay(index.state, records)),
      playerId: profile?.playerId ?? null, personaName: profile?.personaName || '', personaText: profile?.personaText || '',
      playerPublic: profile?.publicIdentity || '',
      lore: await this.gameLore(),
      playerMessage: userEntry ? this.ooc(userEntry.text).story : '',
      statements: [...told, ...(userInterp?.intents || []).map((i) => i.summary)],
      recent: prevGm ? prevGm.text.slice(-2000) : '', timeLabel: formatTick(tick, this.campaign()?.binding.originDate || null),
      // who is here: as the last reply left it, and whoever the player's message has with them (live: a friend the
      // player was out shopping with in the first message was nobody present, and could not step in)
      places, present: uniq([...(prevGmInterp?.present || []), ...(userInterp?.sceneEntities || []).filter((id) => index.entityKind(id) === 'person')]),
      settings: { maxDepth: this.settings.combatMaxDepth ?? DEFAULT_COMBAT.maxDepth, fullDepth: this.settings.combatFullDepth ?? DEFAULT_COMBAT.fullDepth, budgetChars: this.settings.combatBudgetChars ?? DEFAULT_COMBAT.budgetChars },
      signal, operationId, log: (l) => this.debugLog('task', l),
      policy: this.hardAnchorPolicy(),
    });
  }

  private async planMinds(index: WorldIndex, retrieval: Retrieval, context: (actors: Id[]) => string, userEntry: SourceEntry, prevGm: SourceEntry | null, playerName: string, involved: Id[], signal: AbortSignal, operationId: string, offscreenAgendas?: readonly PersonalAgenda[], presentIds?: ReadonlySet<Id>): Promise<string> {
    this.pendingTurnMindPlans = null;
    const userText = this.ooc(userEntry.text).story;
    const named = new Set([...index.scanEntities(userText).map((m) => m.id), ...involved]);
    const people = selectMindPlanTargets(index, retrieval, named, presentIds);
    if (!people.length) return '';
    const allLinks = index.identityLinksNow();
    const inScene = (id: Id) => !!retrieval.entities.get(id)?.has('scene');
    const agendaByCluster = new Map<string, { goal: string; progress: string; nextMove: string; privatePlan: string }>();
    for (const a of offscreenAgendas || []) {
      if (!a.active || unsupportedDuty(index, a.entityId, a.goal, index.state.clock.lo)) continue;
      const ck = a.clusterKey || mindClusterKey(index, a.entityId);
      if (!agendaByCluster.has(ck)) {
        agendaByCluster.set(ck, { goal: a.goal, progress: a.progress, nextMove: a.nextMove, privatePlan: a.privatePlan });
      }
    }
    try {
      const out = await this.withTimeout(signal => callStructured<MindOut>(this.host.model, 'mind', analysisPrompt(this.host.promptPolicy?.(),'mind'), {
        people: people.map(({ id, mind, cluster }) => {
          const n = READ_PEOPLE(index, id).nature?.version;
          const repBody = new Set(index.bodyClusterOf(id));
          const otherIdentities = cluster.filter((m) => m !== id).map((m) => {
            const direct = allLinks.find((l) => (l.a === id && l.b === m) || (l.a === m && l.b === id));
            const mode = direct ? direct.mode : (repBody.has(m) ? 'same_body' : 'linked_mind');
            const secrecy = direct ? direct.secrecy : 'secret';
            const on = READ_PEOPLE(index, m).nature?.version;
            const desc = index.pack.entities.get(m)?.static_description || index.state.runtimeEntities.get(m)?.description || '';
            return {
              id: m,
              name: index.entityName(m),
              mode,
              in_scene: inScene(m) || named.has(m),
              secrecy,
              ...(desc ? { description: desc.slice(0, 300) } : {}),
              ...(on ? { nature: [on.habits, on.uses, on.limits].filter(Boolean).join(' ') } : {}),
            };
          });
          const agenda = agendaByCluster.get(mindClusterKey(index, id));
          const hasAuthoredMind = !!READ_PEOPLE(index, id).mind;
          let relationToPlayer = '';
          if (!hasAuthoredMind && index.playerId && typeof index.relationsOf === 'function') {
            const relHit = index.relationsOf(id).find((r) => r.other === index.playerId);
            if (relHit?.rel && !relHit.rel.ended) {
              const myView = (relHit.rel.views || []).find((v) => v.who === id);
              relationToPlayer = [relHit.rel.bond, myView?.sees, relHit.rel.together].filter(Boolean).join(' · ').slice(0, 220);
            }
          }
          return {
            id,
            name: index.entityName(id),
            description: index.pack.entities.get(id)?.static_description || index.state.runtimeEntities.get(id)?.description || '',
            mind: { deliberation: DELIBERATION_TEXT[mind.deliberation], sharpness: mind.sharpness, ...Object.fromEntries(MIND_FIELDS.filter(([k]) => mind[k]?.trim()).map(([k, label]) => [label, mind[k]!.trim()])) },
            ...(n ? { nature: [n.habits, n.uses, n.limits].filter(Boolean).join(' ') } : {}),
            ...(relationToPlayer ? { relation_to_player: relationToPlayer } : {}),
            ...(otherIdentities.length ? { other_identities: otherIdentities } : {}),
            ...(agenda ? { offscreen_agenda: agenda } : {}),
          };
        }),
        context: context(people.map(p=>p.id)),
        last_reply: prevGm ? memoryForScene(index,index.state.clock.lo,people.map(p=>p.id),userText.slice(0,1000))
          .previousText(prevGm.messageId,prevGm.text.slice(-3000)) : '',
        player_message: userText,
        player_character: playerName,
      }, { signal, operationId, log: (l) => this.debugLog('task', l), maxTokens: 6000 }), this.settings.taskTimeoutMs * 2, signal);
      const plannedIds = people.map((p) => p.id);
      const mindMap = new Map<Id, TurnMindPlanNote>();
      const normalizedMinds: MindOut['minds'] = [];
      const seenResolved = new Set<Id>();
      for (const m of out.minds || []) {
        const resolvedId = resolvePlannedMindId(m.id, plannedIds, index);
        if (!resolvedId || seenResolved.has(resolvedId)) continue;
        seenResolved.add(resolvedId);
        normalizedMinds.push({ ...m, id: resolvedId });
        const innerVoice = typeof m.inner_voice === 'string'
          ? m.inner_voice.replace(/\s+/g, ' ').trim().slice(0, 400)
          : '';
        const hiddenThoughts = (m.reads || [])
          .filter((x) => x.surface === 'keep' && x.what?.trim())
          .map((x) => x.what.trim());
        const shownCues = (m.reads || [])
          .filter((x) => (x.surface === 'show' || x.surface === 'say') && x.what?.trim())
          .map((x) => x.what.trim());
        const note: TurnMindPlanNote = {
          entityId: resolvedId,
          ...(innerVoice ? { innerVoice } : {}),
          wants: (m.wants || '').trim(),
          move: (m.move || '').trim(),
          ...(m.next?.trim() ? { next: m.next.trim() } : {}),
          hiddenThoughts,
          shownCues,
        };
        if (note.innerVoice || note.wants || note.move || note.hiddenThoughts.length || note.shownCues.length) {
          mindMap.set(resolvedId, note);
        }
      }
      this.pendingTurnMindPlans = mindMap.size ? mindMap : null;
      return mindsSection(index, plannedIds, { minds: normalizedMinds });
    } catch (e) {
      if (e instanceof EngineError && e.kind === 'cancelled') throw e;
      this.rejects.push(`mind: no character plans this turn (${(e as Error).message.slice(0, 160)})`);
      return '';
    }
  }

  /** M28.12: non-fatal per-turn automatic outfit / equipment / carried extraction for player + active cast.
   *  Writes standard lasting FactDeltas into the turn's LedgerRecord so delete/swipe/branch/rewind rollback cleanly.
   *  NEVER touches `assets.ts`, NEVER blocks or rolls back a turn on timeout, error, or refusal. */
  private async extractGearUpdates(opts: {
    index: WorldIndex;
    interp: Interpretation;
    priorNotes?: Interpretation['gearNotes'];
    candidate: string;
    userEntry: SourceEntry | null;
    playerId: Id | null;
    personaText: string;
    clock: number;
    messageId: string;
    variantId: string;
    contentHash: string;
    commitId: string;
    signal: AbortSignal;
    operationId: string;
  }): Promise<RecordDraft | null> {
    const c = this.campaign();
    if (this.settings.gearSyncEnabled === false || c?.nsfwMode || opts.interp.flashback) return null;
    if (!narrativeEvidence(opts.candidate).trim()) return null;

    const { index, interp } = opts;
    const tick = interp.sceneEnd && !interp.flashback ? interp.sceneEnd.lo : opts.clock;
    const targetRoles = new Map<Id, 'player' | 'present' | 'indirect'>();
    const pushTarget = (rawId: Id | null | undefined, role: 'player' | 'present' | 'indirect') => {
      if (!rawId) return;
      const cid = playerIdentityId(index, canonicalEntityId(index, rawId));
      if (!cid || targetRoles.has(cid)) return;
      if (index.entityExists(cid) && index.entityKind(cid) !== 'person') return;
      targetRoles.set(cid, role);
    };
    pushTarget(opts.playerId || index.playerId, 'player');
    for (const id of interp.present || []) pushTarget(id, 'present');
    for (const item of interp.indirectPresent || []) pushTarget(item.id, 'indirect');
    const targetIds = [...targetRoles.keys()].slice(0, 12);
    if (!targetIds.length) return null;

    const allowedSet = new Set<Id>(targetIds);
    const currentByEntity = new Map<Id, CurrentGearSnapshot>();
    const readStrFact = (entityId: Id, predicate: string): string | null => {
      const f = factAt(index.state, entityId, predicate, { tick });
      if (!f.known || f.value === undefined) return null;
      const s = Array.isArray(f.value) ? f.value.map((x) => String(x || '').trim()).filter(Boolean).join('、') : cleanGearString(f.value, 360);
      return s || null;
    };
    const readListFact = (entityId: Id, predicate: string): string[] => {
      const f = factAt(index.state, entityId, predicate, { tick });
      if (!f.known || f.value === undefined) return [];
      return normalizeGearItemList(f.value, 20);
    };

    const targetsInput = targetIds.map((id) => {
      const snap: CurrentGearSnapshot = {
        outfit: readStrFact(id, 'outfit'),
        equipment: readListFact(id, 'equipment'),
        carried: readListFact(id, 'carried'),
      };
      currentByEntity.set(id, snap);
      return {
        entity_id: id,
        name: index.entityName(id),
        role: targetRoles.get(id) || 'present',
        current_gear: snap,
      };
    });

    const playerKey = targetIds.find((id) => targetRoles.get(id) === 'player');
    const playerSnap = playerKey ? currentByEntity.get(playerKey) : undefined;
    const playerMessage = opts.userEntry ? withoutSuggestions(this.ooc(opts.userEntry.text).story).slice(-1500) : '';
    // A previous explicit clear (including a manual fix) must not trigger a persona reseed.
    const previouslyTracked = playerKey && gearSlots.some(s => index.state.facts.has(playerKey + '|' + s));
    const playerGearEmpty = !previouslyTracked && !!playerSnap && !playerSnap.outfit && !playerSnap.equipment.length && !playerSnap.carried.length;
    const personaTrim = playerGearEmpty ? opts.personaText.trim().slice(0, 1200) : '';

    try {
      const out = await this.withTimeout(signal =>
        callStructured<GearOut>(
          this.host.model,
          'gear',
          PROMPTS.gear,
          {
            targets: targetsInput,
            ...(personaTrim ? { player_persona: personaTrim } : {}),
            player_message: playerMessage,
            reply: opts.candidate.slice(-5000),
          },
          {
            signal,
            operationId: opts.operationId,
            log: (l) => this.debugLog('task', l),
            maxTokens: 1600,
            maxAttempts: 2,
          },
        ),
        Math.min(this.settings.taskTimeoutMs, 60000),
        opts.signal,
      );
      const proposals = new Map<Id, Partial<Pick<CurrentGearSnapshot, 'equipment' | 'carried'>>>();
      const outfits: GearUpdateItem[] = [];
      for (const item of out.updates || []) {
        const id = playerIdentityId(index, canonicalEntityId(index, item.entity_id));
        if (!allowedSet.has(id)) continue;
        const proposal = proposals.get(id) || {};
        for (const slot of gearSlots) {
          if (item[slot] != null && !proposal[slot]) proposal[slot] = normalizeGearItemList(item[slot], slot === 'equipment' ? 16 : 20);
        }
        proposals.set(id, proposal);
        outfits.push({ entity_id: id, outfit: item.outfit });
      }
      const roster = targetsInput.map(t => ({
        id: t.entity_id, player: t.role === 'player', names: [t.name, ...index.allNames(t.entity_id)], ...t.current_gear,
      }));
      // A terse acceptance may omit the previous giver from the new cast. Only
      // a matched receipt can debit that giver. Do not send their inventory to
      // the model, accept proposals for them, or let unrelated verbs match them.
      for (const note of opts.priorNotes || []) {
        const id = note.from;
        if (!id || note.kind !== 'offered' || note.to !== playerKey || note.player !== playerKey ||
            allowedSet.has(id) || !index.entityExists(id) || index.entityKind(id) !== 'person') continue;
        const snap = { outfit: null, carried: readListFact(id, 'carried'), equipment: readListFact(id, 'equipment') };
        if (![...snap.carried, ...snap.equipment].includes(note.item)) continue;
        currentByEntity.set(id, snap);
        roster.push({ id, names: [], player: false, ...snap });
        allowedSet.add(id);
      }
      const verified = reconcileGear(roster, proposals, playerMessage, opts.candidate, personaTrim, opts.priorNotes);
      if (verified.notes.length) interp.gearNotes = verified.notes;
      const updates = [...verified.lists].map(([entity_id, lists]) => ({ entity_id, ...lists }));
      const deltas = buildGearFactDeltas([...outfits, ...updates], allowedSet, currentByEntity);
      if (!deltas.length) return null;
      return {
        recordId: newId('rec'),
        kind: 'enacted_action',
        storyTime: interp.sceneEnd && !interp.flashback
          ? { lo: interp.sceneEnd.lo, hi: interp.sceneEnd.hi, precision: interp.sceneEnd.precision }
          : { lo: opts.clock, hi: opts.clock, precision: 'minute' },
        sourceRefs: [{ messageId: opts.messageId, variantId: opts.variantId, contentHash: opts.contentHash, spans: [] }],
        factsSetOrUnset: deltas,
        eventOccurrenceIds: [],
        visibility: { mode: 'public', knower_ids: [] },
        summary: '自动更新装束与随身物品',
        evidenceKind: 'direct',
        triggerCommitId: opts.commitId,
      };
    } catch (e) {
      if (e instanceof EngineError && e.kind === 'cancelled' && opts.signal.aborted) throw e;
      const errMsg = redactDiagnostic((e as Error)?.message || String(e)).slice(0, 160);
      this.rejects.push(`gear: skipped outfit/gear sync this turn (${errMsg})`);
      this.host.log('warn', `gear sync skipped (non-fatal): ${errMsg}`);
      return null;
    }
  }

  /** Whether the people with the player know their next canon events in advance: asked once per (event, person) and
   *  kept; without an answer the GM gets both cases. */
  private async judgeForeknowledge(list: import('./integration').CompanionEvent[], signal: AbortSignal, operationId: string): Promise<void> {
    const c = this.campaign();
    if (!c || !list.length) return;
    const index = this.current!.index;
    const pairOf = (x: (typeof list)[number]) => ({ person: index.entityName(x.personId), event: x.event.title, original_summary: x.event.summary, cause: causeOf(x.event) });
    // a judgement about the pack's story alone: one a game before made for the same pair is taken (memo.ts)
    const m = this.memo();
    await m?.asking('foreknow', PROMPTS.foreknow);
    const keyOf = (x: (typeof list)[number]) => memoKey('foreknow', PROMPTS.foreknow, pairOf(x));
    const todo: typeof list = [];
    for (const x of list.filter((y) => !c.foreknowledge?.[foreknowKey(y)])) {
      const got = m ? await m.get<{ knows: boolean; how: string }>(keyOf(x)) : undefined;
      if (got) (c.foreknowledge ||= {})[foreknowKey(x)] = got;
      else todo.push(x);
    }
    if (!todo.length) return;
    try {
      const out = await this.withTimeout(signal => callStructured<{ judgements: { id: string; knows: boolean; how?: string }[] }>(this.host.model, 'foreknow', PROMPTS.foreknow, {
        pairs: todo.map((x, i) => ({ id: `k${i + 1}`, ...pairOf(x) })),
      }, { signal, operationId, log: (l) => this.debugLog('task', l), maxTokens: 1500 }), this.settings.taskTimeoutMs * 2, signal);
      c.foreknowledge ||= {};
      for (const j of out.judgements) {
        const x = todo[Number(String(j.id).replace(/^k/, '')) - 1];
        if (!x) continue;
        const v = { knows: !!j.knows, how: String(j.how || '').slice(0, 80) };
        c.foreknowledge[foreknowKey(x)] = v;
        await m?.put(keyOf(x), v, 'foreknow');
      }
      await this.flushMemo();
    } catch (e) {
      if (e instanceof EngineError && e.kind === 'cancelled') throw e;
      this.rejects.push(`foreknow: not judged this turn (${(e as Error).message.slice(0, 160)})`);
    }
  }

  /** Time leap: the leap plan (what the player's description changes; one model call), then every crossed canon event
   *  settled in time order — the planned ones as planned, the rest by the ordinary offscreen adjudication. The result
   *  is staged for the reply (committed with it). A HARD event the description rules out sends the message back.
   *  Under M28 `leapKind === 'absence_jump'`, travelers skip instantaneously without intervening in `(from, to]`:
   *  crossed canon events settle offscreen along their original routes tagged with `fogInterval`, and a `future_jump`
   *  record establishes a `FutureFogSegment`. */
  private async stageLeap(
    index: WorldIndex,
    userEntry: SourceEntry,
    leapTo: number,
    leapFinal: number | null,
    signal: AbortSignal | undefined,
    operationId: string,
    opts?: { leapKind?: LeapMode; travelerEntityIds?: Id[] },
  ): Promise<{
    records: RecordDraft[];
    stagedHard: Map<Id, import('../domain/types').Occurrence>;
    notes: string[];
    section: string;
    index: WorldIndex;
    plan: CheckedLeapPlan;
    fogSegmentId?: string;
    fogInterval?: [number, number];
    travelerEntityIds?: Id[];
  }> {
    const pack = index.pack;
    const clock = index.state.clock.lo;
    const c = this.campaign();
    const origin = c?.binding.originDate || null;
    const policy = this.hardAnchorPolicy();
    const guard = this.host.model.captureTimelineRead?.();
    const revision = c?.revision;
    const active = this.current?.replay.fingerprint;
    const checkLeap = () => {
      if (signal?.aborted) throw new EngineError('cancelled','时间跳跃已取消。');
      if (this.campaign()!==c || c?.revision!==revision || active!==this.current?.replay.fingerprint || policy!==this.hardAnchorPolicy())
        throw new EngineError('stale_response','本局已变化，未采用跳跃结果。');
      try {guard?.();} catch {throw new EngineError('stale_response','人设或连接已变化，未采用跳跃结果。');}
    };
    const list = leapEvents(pack, index.state, clock, leapTo, policy);
    const prof = c?.integration ? this.profileFor(userEntry) : null;
    const isAbsenceJump = opts?.leapKind === 'absence_jump';
    let plan: CheckedLeapPlan = { decisions: new Map(), mention: [], impossible: [], landing: '', life: [], dropped: [] };
    if (!isAbsenceJump && list.length) {
      const persona = prof ? { name: prof.profile.personaName, description: prof.profile.personaText } : this.persona();
      const parts = this.ooc(userEntry.text);
      const eng = engagementView(index.state, pack, { sideLines: c?.sideLines });
      const focus = new Set([...index.scanEntities(parts.story).map((m) => m.id), ...(prof ? [prof.profile.playerId, ...playedProfile(index, prof.profile).relationships.filter((r) => !r.ended).map((r) => r.entityId), ...prof.profile.affiliations.map((a) => a.entityId)].filter(Boolean) as Id[] : [])]);
      // the events go to the planner in batches it can read in full (each with its summary), planned side by side;
      // what one batch's decisions do to a later event is worked out by the adjudication below (its preconditions)
      const batches = leapBatches(list);
      const history = guard ? planContinuity(index,clock).input : undefined;
      const ask = (b:typeof list, i:number) => this.withTimeout(signal => callStructured<LeapPlanOut>(this.host.model, 'leap', PROMPTS.leap, {
        from: formatTick(clock, origin), to: formatTick(leapTo, origin),
        ...(leapFinal ? { chapter: { final: formatTick(leapFinal, origin), note: 'this reply covers only up to "to"; the player\'s message describes the whole leap to "final"' } } : {}),
        ...(batches.length > 1 ? { part: `${i + 1} of ${batches.length}` } : {}),
        branch_history: history,
        player_message: leapText(parts.story),
        ...(parts.ooc.length ? { player_ooc: parts.ooc } : {}),
        persona,
        ...(prof ? { player: playerContext(index, prof.profile, clock, { historyLimit: 8 }) } : {}),
        recent_situation: this.recentSituation(index),
        decisions: eng.lines(clock),
        // the events the message can touch come first: those of what it names and of the player's links
        ...leapEventInput(index, b, origin, focus, prof?.profile.playerId ?? null),
      }, { signal, operationId, log: (l) => this.debugLog('task', l), maxTokens: 8000 }), this.settings.taskTimeoutMs * 4, signal);
      const outs:LeapPlanOut[] = [];
      if (guard) {
        for (const [i,b] of batches.entries()) {
          checkLeap();
          const out = await ask(b,i);
          checkLeap();
          verifyLeapBatch(out,b,leapText(parts.story),leapTo);
          outs.push(out);
          if (out.impossible.length || out.events.some(e => e.decision!=='occurred' && b.some(ev=>ev.id===e.event_id && ev.cls==='HARD'))) break;
        }
      } else outs.push(...await Promise.all(batches.map(ask)));
      checkLeap();
      plan = checkLeapPlan(mergeLeapPlans(outs), pack, list);
      for (const d of plan.dropped) this.rejects.push(`leap: kept after a fix: dropped ${d}`);
      if (plan.impossible.length) {
        throw new EngineError('invalid_input', `Time leap sent back: what your message has the character do rules out HARD ${plan.impossible.map((x) => `"${x.title}" (${x.why})`).join('; ')}. HARD events always happen with their required result; rewrite the leap so they still can.`);
      }
    }
    const byId = new Map(list.map((x) => [x.id, x]));
    const playerId = prof?.profile.playerId ?? null;
    const decided = new Map([...plan.decisions].map(([id, d]) => [id, (s: WorldState) => leapRecord(pack, s, byId.get(id)!, d, playerId, policy, leapTo)] as const));
    const adj = await adjudicateInterval({
      pack, state: index.state, fromExclusive: clock, toInclusive: leapTo, exclude: new Set(), port: this.host.model, plan: this.activePlan(), forcedAllowed: true,
      signal, operationId, facts: this.recentSituation(index), log: (l) => this.debugLog('task', l), ...(isAbsenceJump ? {} : { leap: { decided } }), policy,
    });
    checkLeap();
    if (isAbsenceJump) {
      const fogInterval: [number, number] = [clock, leapTo];
      const taggedRecords: RecordDraft[] = adj.records.map((r) => ({ ...r, fogInterval }));
      const travelers = this.resolveTravelerIds(index, opts?.travelerEntityIds);
      const travelerNames = travelers.map((id) => index.entityName(id));
      const worldKey = this.activeWorldKey(index.state);
      const jumpRecId = newId('rec');
      const fogSegmentId = `fog_${jumpRecId}`;
      const extraItemsByEntity = c ? this.captureExtraItemsForTravelers(c, index, travelers) : undefined;
      const carryBundle = travelers.length
        ? captureTravelerCarryBundle(pack, index.state, travelers, clock, {
            ...(extraItemsByEntity ? { extraItemsByEntity } : {}),
            worldKey,
          })
        : undefined;
      const jumpSummary = leapText(this.ooc(userEntry.text).story).slice(0, 300);
      const futureJumpPayload: FutureJumpPayload = {
        kind: 'future_jump',
        id: fogSegmentId,
        worldKey,
        fromTick: clock,
        toTick: leapTo,
        label: `${formatTick(clock, origin)} → ${formatTick(leapTo, origin)}`,
        ...(jumpSummary ? { summary: jumpSummary } : {}),
        travelerEntityIds: travelers,
        ...(carryBundle ? { carryBundle } : {}),
      };
      const settled = taggedRecords.filter((r) => r.packEventId).length;
      const futureJumpRecord: RecordDraft = {
        recordId: jumpRecId,
        kind: 'future_jump',
        storyTime: { lo: leapTo, hi: leapTo, precision: 'minute' },
        sourceRefs: [],
        factsSetOrUnset: [],
        eventOccurrenceIds: [],
        visibility: { mode: 'secret', knower_ids: travelers },
        summary: `Future absence jump ${formatTick(clock, origin)} → ${formatTick(leapTo, origin)} (${settled} offscreen canon event(s) veiled)`.slice(0, 300),
        evidenceKind: 'direct',
        temporal: futureJumpPayload,
      };
      const allRecords = [...taggedRecords, futureJumpRecord];
      const leapIndex = this.readIndex(pack, this.overlay(index.state, allRecords));
      return {
        records: allRecords,
        stagedHard: adj.stagedHard,
        index: leapIndex,
        plan,
        fogSegmentId,
        fogInterval,
        travelerEntityIds: travelers,
        notes: [
          `Absence jump: travelers skipped instantaneously from ${formatTick(clock, origin)} to ${formatTick(leapTo, origin)}; ${settled} offscreen canon event(s) are veiled behind absence fog and must NOT be spontaneously spoiled.`,
          ...leapNotes(leapIndex, plan, list, taggedRecords, origin),
        ],
        section: leapSection({
          index: leapIndex,
          from: clock,
          to: leapTo,
          final: leapFinal,
          origin,
          plan,
          list,
          settled,
          voice: playerVoice(this.settings.playerVoice),
          mode: 'absence_jump',
          travelerNames,
        }),
      };
    }
    // A proposed leap is not a second authority over the settled ledger.
    for (const id of plan.decisions.keys()) {
      const settled = adj.records.find(r => r.packEventId === id);
      if (!settled || settled.disposition !== plan.decisions.get(id)?.decision) plan.decisions.delete(id);
    }
    const leapIndex = this.readIndex(pack, this.overlay(index.state, adj.records));
    const settled = adj.records.filter((r) => r.packEventId && !plan.decisions.has(r.packEventId)).length;
    return {
      records: adj.records, stagedHard: adj.stagedHard, index: leapIndex, plan,
      notes: leapNotes(leapIndex, plan, list, adj.records, origin),
      section: leapSection({ index: leapIndex, from: clock, to: leapTo, final: leapFinal, origin, plan, list, settled, voice: playerVoice(this.settings.playerVoice) }),
    };
  }

  /** 时间跳跃 dialog: the chapters a leap from the story's current time to `final` is sent in (one reply each). */
  leapPlan(final: number): { from: number; chapters: import('./leap').LeapChapter[] } | null {
    const st = this.current?.replay.state;
    if (!st || !this.current) return null;
    const from = this.storyNow() ?? st.clock.lo;
    return final > from ? { from, chapters: leapChapters(this.current.index.pack, st, from, final, this.hardAnchorPolicy()) } : null;
  }

  /** 下一章: the leap the player's latest message is a chapter of, when its reply is in and the leap is not over. */
  pendingLeap(): { final: number; description: string } | null {
    const c = this.campaign();
    const st = this.current?.replay.state;
    if (!c || !st || this.current?.replay.issue) return null;
    const entries = this.host.readTranscript();
    const last = entries[entries.length - 1];
    if (!last || last.role !== 'gm') return null;
    let user: SourceEntry | null = null;
    for (let k = entries.length - 1; k >= 0; k--) if (entries[k].role === 'user') { user = entries[k]; break; }
    const ui = user ? interpretationsFor(c.interpretations, baseKey(user)).find((x) => x.role === 'user') : null;
    if (!ui?.leapFinal || ui.leapFinal <= st.clock.lo) return null;
    return { final: ui.leapFinal, description: leapText(user!.text) };
  }

  /** 0-cost deterministic auto-docking ("推进到下一件有事发生"): suggests the next meaningful time to leap to. */
  nextDock(spoilers = false): NextDockResult | null {
    const c = this.campaign();
    if (!c || !this.current) return null;
    const index = this.current.index;
    const st = this.current.replay.state;
    const now = this.storyNow() ?? st.clock.lo;
    const prof = this.playerProfile();
    const playerId = prof?.profile.playerId ?? index.playerId ?? null;
    const applied = this.current.replay.applied;
    const lastGm = [...applied].reverse().find((x) => x.interp.role === 'gm' && !x.interp.flashback)?.interp;
    const present = (lastGm?.present || []).filter((id) => index.entityExists(id));
    const order = c.originalOrder;
    const prog = order && c.originalLine?.length
      ? orderProgress(c.originalLine, order, applied, this.settings.orderLookahead ?? 2)
      : undefined;
    const doneOriginalIds = new Set<string>(prog?.done || []);
    if (order && prog && prog.start > 0) for (let i = 0; i < prog.start; i++) doneOriginalIds.add(order.ids[i]);
    const skippedOriginalIds = new Set<string>(prog?.skipped || []);
    const sStates = c.sideLines?.length
      ? sideLineStates(c.sideLines, applied, {
        passedOriginalIds: doneOriginalIds,
        doneOriginalIds,
        restart: order?.restart,
        evalCondition: (cond) => evalCondition(cond, st, index.pack, { tick: now }) === true,
        isUnavailable: (who) => this.entityUnavailable(index, now, who),
      })
      : undefined;
    let livingWorldBeats: LivingWorldDockBeat[] | undefined;
    if (this.livingWorldMode() !== 'off' && !c.nsfwMode) {
      const reduced = reduceLivingWorld(c.livingWorld, c.manifest, this.current.replay, now);
      const extraPlaces = this.visitedPlacesFromReplay(this.current.replay, index);
      const activeGuise = this.activePlayerGuise(index, playerId, present);
      const access = computePlayerAccess(index, playerId, prof?.profile ?? null, activeGuise, st, extraPlaces.length ? { extraPlaces } : undefined);
      livingWorldBeats = selectLivingWorldDockBeats(reduced, access, index, {
        prefs: c.livingWorld?.prefs,
        playerId,
        sideLines: c.sideLines,
        avoidedScopes: c.avoidedScopes,
        tick: now,
      });
    }
    return suggestNextDock({
      index,
      now,
      spoilers,
      playerId,
      profile: prof?.profile ?? null,
      present,
      focusEvents: c.focusEvents || [],
      avoidedScopes: c.avoidedScopes || [],
      originalLine: c.originalLine,
      doneOriginalIds,
      skippedOriginalIds,
      sideLines: c.sideLines,
      sideLineStates: sStates,
      livingWorldBeats,
      policy: this.hardAnchorPolicy(),
    });
  }

  /** The recognition groups the reviewer saw at the end of a reply (stored by name for the next turn). */
  private sceneGroupsOf(index: WorldIndex, userEntry: SourceEntry | null, ids: string[]): { sceneGroups?: string[] } {
    const prof = this.campaign()?.integration ? this.profileFor(userEntry) : null;
    const groups = prof ? recognitionGroups(index, prof.profile) : [];
    return groups.length ? { sceneGroups: groupNames(groups, ids) || [] } : {};
  }

  private interpretationFromGate(messageId: string, variantId: string, contentHash: string, gate: GateResult, review: ReviewResult, index: WorldIndex, userEntry: SourceEntry | null, origin: Interpretation['origin'], commitId: string): Interpretation {
    const src = { messageId, variantId, contentHash };
    const records = gate.records.map((r) => ({ ...r, sourceRefs: [{ ...src, spans: (r.occurrences || []).map(() => ({ quote: '' })).slice(0, 0) }] }));
    // attach evidence spans from evaluator occurrences/transitions
    for (const r of records) {
      const occ = r.occurrences?.[0];
      const evidence=r.orderStepIds?.length?review.evaluation.step_enactments?.find(s=>r.orderStepIds?.includes(s.step_id)&&
        review.evaluation.occurrences.some(o=>o.ref===s.occurrence_ref&&o.title===occ?.title)):undefined;
      const evo = occ ? review.evaluation.occurrences.find((o) => evidence?o.ref===evidence.occurrence_ref:o.title===occ.title) : undefined;
      const spanQuote = evo?.quote || evidence?.quote;
      if (spanQuote) r.sourceRefs[0].spans = [{ quote: spanQuote.slice(0, 300) }];
    }
    return {
      key: `${messageId}:${variantId}:${contentHash}`, messageId, variantId, contentHash, role: 'gm', commitId, createdAt: this.host.now(), origin,
      records, intents: [], stateClaims: gate.stateClaims,
      playerActions: gate.playerActions.map((a) => ({ quote: a.quote, authorizedBy: a.authorizedBy && userEntry ? { messageId: userEntry.messageId, quote: a.authorizedBy.quote } : null })),
      dependsOn: userEntry ? [{ messageId: userEntry.messageId, contentHash: userEntry.contentHash }] : [],
      sceneEnd: gate.sceneEnd, flashback: gate.flashback, ...(typeof gate.timeBound === 'number' ? { timeBound: gate.timeBound } : {}),
      // Who/what is in the scene after this reply: the reviewer's scene list plus what the reply itself names.
      // Not everything the review looked up (causal/parent pulls, last turn's seeds): stored scene entities
      // seed the next turn's retrieval, so including lookups made the set snowball to its cap.
      sceneEntities: uniq([...gate.sceneEntities, ...review.retrieval.entries.flatMap((e) => e.resolved.entityIds)].filter((x) => index.entityExists(x) || gate.runtimeEntities.some((r) => r.id === x))).slice(0, 24),
      ...(gate.present.length ? { present: gate.present } : {}),
      ...(gate.indirectPresent.length ? { indirectPresent: gate.indirectPresent } : {}),
      ...(gate.places.length ? { places: gate.places } : {}),
      ...this.sceneGroupsOf(index, userEntry, review.evaluation.scene_groups || []),
      offscreenBasis: [], warnings: gate.warnings.slice(0, 20), manifestId: review.manifest?.manifestId,
    };
  }

  // ---------------------------------------------------------------------------------------------
  // Candidate review: whole-draft discovery -> fresh retrieval -> evaluator -> deterministic gate

  /** M28.12c: Resolve the previous committed non-flashback GM scene (places & alive non-player present cast)
   *  for `evaluate` object permanence so silent companions in an ongoing scene are never dropped. */
  private resolvePriorSceneForReview(
    index: WorldIndex,
    tick: number,
    opts: {
      priorSceneInterp?: Interpretation | null;
      retainedFloor?: number;
      playerId?: Id | null;
      flashback?: boolean;
      leapTo?: number | null;
    },
  ): { places: string[]; placeIds: Id[]; present: { id: Id; name: string }[]; presentIds: Id[] } | null {
    if (opts.flashback || opts.leapTo) return null;
    let source: Interpretation | null = null;
    if (opts.priorSceneInterp !== undefined) {
      source = opts.priorSceneInterp && !opts.priorSceneInterp.flashback ? opts.priorSceneInterp : null;
    } else {
      const c = this.campaign();
      const excluded = this.excludedEpochMessageIds();
      const applied = this.current?.replay.applied;
      if (applied?.length) {
        for (let i = applied.length - 1; i >= 0; i--) {
          const item = applied[i];
          if (opts.retainedFloor != null && item.index >= opts.retainedFloor) continue;
          if (item.interp.role !== 'gm' || item.interp.flashback) continue;
          if (excluded?.has(item.interp.messageId)) continue;
          source = this.sceneView(item.interp, index) || item.interp;
          break;
        }
      } else if (c?.manifest?.length) {
        const limit = opts.retainedFloor != null ? Math.min(opts.retainedFloor, c.manifest.length) : c.manifest.length;
        for (let i = limit - 1; i >= 0; i--) {
          const m = c.manifest[i];
          if (m.role !== 'gm' || excluded?.has(m.messageId)) continue;
          const hit = interpretationsFor(c.interpretations, baseKey(m))[0];
          if (!hit || hit.flashback) continue;
          source = this.sceneView(hit, index) || hit;
          break;
        }
      }
    }
    if (!source) return null;

    const playerIds = new Set<Id>();
    const addPlayerId = (raw?: Id | null) => {
      if (!raw) return;
      playerIds.add(raw);
      const canon = canonicalEntityId(index, raw);
      if (canon) playerIds.add(canon);
      const mapped = playerIdentityId(index, canon || raw);
      if (mapped) playerIds.add(mapped);
      for (const b of index.bodyClusterOf(mapped || canon || raw)) playerIds.add(b);
    };
    addPlayerId(opts.playerId);
    addPlayerId(index.playerId);
    addPlayerId(playerIdentitySource(index));

    const placeIds: Id[] = [];
    const places: string[] = [];
    const seenPlaceIds = new Set<Id>();
    const seenPlaceNames = new Set<string>();
    for (const raw of source.places || []) {
      const pid = canonicalEntityId(index, raw);
      if (!pid || seenPlaceIds.has(pid) || !index.entityExists(pid)) continue;
      seenPlaceIds.add(pid);
      placeIds.push(pid);
      const name = index.entityName(pid);
      if (name && !seenPlaceNames.has(name)) {
        seenPlaceNames.add(name);
        places.push(name);
      }
    }

    const presentIds: Id[] = [];
    const present: { id: Id; name: string }[] = [];
    const seenPerson = new Set<Id>();
    for (const raw of source.present || []) {
      const cid = playerIdentityId(index, canonicalEntityId(index, raw));
      if (!cid || seenPerson.has(cid) || playerIds.has(cid)) continue;
      if (!index.entityExists(cid) || index.entityKind(cid) !== 'person') continue;
      const isDead = index.bodyClusterOf(cid).some((bodyId) => {
        const alive = factAt(index.state, bodyId, 'alive', { tick });
        return alive.known && alive.value === false;
      });
      if (isDead) continue;
      seenPerson.add(cid);
      presentIds.push(cid);
      present.push({ id: cid, name: index.entityName(cid) });
    }

    if (!places.length && !present.length) return null;
    return { places, placeIds, present, presentIds };
  }

  async reviewCandidate(input: {
    retainedFloor?:number;
    orderStep?:OrderStep;
    orderSteps?:OrderStep[];
    sideSteps?:OrderStep[];
    text: string; index: WorldIndex; userEntry: SourceEntry | null; operationId: string; signal?: AbortSignal; mode: 'draft' | 'retained';
    plan: PlanRevision | null; forced: boolean; sceneSeeds: Id[]; reevalReasons: string[] | null; stagedNotes: string[]; stagedHard?: Map<Id, import('../domain/types').Occurrence>;
    fences?: Fences; attempt?: number; expectedEnd?: number;
    verifiedEnds?: Map<string, Until>;
    verifiedAssets?: string;
    /** The story time the player's message jumps to (this turn), when known. */
    jumpTo?: number | null;
    /** The world reaction offered to the GM this turn (narrative integration). */
    offered?: Opportunity | null;
    /** The contacts this reply must make (the player's own position binds them to the matter). */
    required?: Opportunity[];
    /** Companions' events that come without warning (see the gate). */
    chance?: GateInput['chanceCompanions'];
    /** A time leap reply: the time it leaps to. */
    leapTo?: number | null;
    /** M28.12c: explicit flashback hint (suppresses prior_scene object permanence). */
    flashback?: boolean;
    /** M28.12c: previous committed non-flashback GM interpretation for object permanence in evaluate. */
    priorSceneInterp?: Interpretation | null;
    /** 战斗分析: this turn's ruling (the reply is held to it), or that judging the fight failed. */
    ruling?: Ruling | null;
    combatFailed?: boolean;
    /** 主动敌对: what was to come for the player in this reply (the reply is sent back without it). */
    hostile?: HostileDue | null;
    /** The player takes the text as it stands (GateInput.accept). */
    accept?: boolean;
    /** Compact read-only summary of M18 visible rumors & scene-NPC agendas injected into GM (never secret_truth/privatePlan). */
    livingWorldBackground?: LivingWorldReviewBg | null;
    /** M21 read-only echo of the macro faction brief ACTUALLY included in the GM packet (review only; undefined if omitted or dropped by budget). */
    macroFactionReviewBrief?: string;
    /** M27 multi-world convergence & tier schedule (omitted on single-world campaigns). */
    convergence?: ConvergenceConfig | null;
    worldSchedule?: WorldSchedulePlan | null;
    /** M28 read-only echo of traveler private memory ACTUALLY injected into GM packet (review only). */
    travelerMemoryReview?: string;
    /** M28 read-only echo of absence fog ACTUALLY injected into GM packet (review only). */
    absenceFogReview?: string;
    /** M28 allow sceneEnd < clockTick on epoch reset / active excursion turns. */
    allowBackwardClock?: boolean;
  }): Promise<ReviewResult> {
    // Keep the original for identity and publication. The gate, discovery, retrieval and
    // evaluator must all see the same narrative, even when staged events cause a second pass.
    const a = { ...input, text: this.gmProse(input.text, input.mode) };
    const { index } = a;
    const pack = index.pack;
    const tick = index.state.temporal?.activeExcursion?.currentLocalTick ?? index.state.clock.lo;
    const cpTick = Math.max(tick, a.expectedEnd ?? tick, a.leapTo ?? tick);
    const prof = this.campaign()?.integration ? this.profileFor(a.userEntry) : null;
    const eng = engagementView(index.state, pack, { sideLines: this.campaign()?.sideLines });
    const decisions = eng.lines(tick);
    const discoveryPrompt = analysisPrompt(this.host.promptPolicy?.(),'discover');
    const discKey = `${sha256(discoveryPrompt)}|${a.operationId}|${sha256(a.text + '\n' + (a.userEntry?.text || ''))}`;
    // Discovery helps the review find what to look up. If its output is unusable, fall back to the
    // deterministic name matching below instead of failing the turn; the review itself stays strict.
    const disc = this.discCache.get(discKey) || this.rememberDiscovery(discKey, await this.withTimeout(signal => callStructured<DiscoverOut>(this.host.model, 'discover', discoveryPrompt, {
      text: a.text,
      scene_framing: a.userEntry ? `Player input: ${this.ooc(a.userEntry.text).story}` : '',
      registry: this.registry(index, a.text + ' ' + (a.userEntry?.text || ''), [...a.sceneSeeds, ...fightNow(index.state).participants]),
      occurrences: this.occurrenceCatalogue(index, a.text + ' ' + (a.userEntry?.text || '')),
    }, { signal, operationId: a.operationId, log: (l) => this.debugLog('task', l), maxTokens: outputBudget(a.text) }), this.settings.taskTimeoutMs * 4, a.signal).catch((e) => {
      if (!(e instanceof EngineError) || e.kind !== 'invalid_model_json') throw e;
      this.rejects.push(`discover: unusable after retries, used built-in name matching instead (${(e as Error).message.slice(0, 160)})`);
      return { references: [], claims: [] } as DiscoverOut;
    }));
    // a candidate who shares a name with the player character, whom the reply does not name by a name of their own, is
    // the player character (whoIs readIds)
    const cand = (c: string) => (index.entityExists(c) ? index.whoOne(c, { text: a.text, readIds: true }) ?? c : c);
    const refs: RefInput[] = disc.references.filter((r) => quoteInText(r.quote, a.text) || !r.quote).map((r) => ({ id: r.id, quote: r.quote, phrase: r.phrase, kind: r.ref_kind, assertion: r.assertion, temporal: r.temporal, candidates: r.candidate_ids && uniq(r.candidate_ids.map(String).map(cand)) }));
    // 称呼 this reply's reading found (names.ts): a reference with one candidate, by words that are not a name of
    // theirs, never a pronoun; the gate writes them with the reply
    const names = refs.filter((r, i) => r.kind !== 'event' && r.candidates?.length === 1 && index.entityExists(r.candidates[0]) && r.quote && quoteInText(r.quote, a.text)
      && bindable(index, disc.references[i]?.mode, r.kind, r.phrase, r.candidates[0])).map((r) => bindingFrom(r.phrase, r.candidates![0], r.quote, 'reply')).filter((b): b is NameBinding => !!b);
    const claims: ClaimInput[] = disc.claims.filter((c) => quoteInText(c.quote, a.text)).map((c) => ({ id: c.id, quote: c.quote, kind: c.kind, entityPhrases: c.entity_phrases || [], assertion: c.assertion, expected: c.expected || null }));
    // Deterministic discovery floor: every known entity/occurrence named in the text gets a lookup
    // and an explicit review item, even if the discovery model missed it.
    const seenEnt = new Set<string>();
    for (const r of refs) for (const id of index.whoIs(r.phrase, { text: a.text })) seenEnt.add(id);
    for (const m of index.scanEntities(a.text)) {
      if (seenEnt.has(m.id)) continue;
      refs.push({ id: `d_${m.id}`, quote: m.phrase, phrase: m.phrase, kind: index.entityKind(m.id), assertion: 'narrator', temporal: 'present', candidates: [m.id] });
      if (index.entityState(m.id, { tick }).facts.length) claims.push({ id: `d_${m.id}`, quote: m.phrase, kind: 'state', entityPhrases: [m.phrase], assertion: 'narrator', expected: null, synthetic: true });
    }
    for (const o of index.state.occurrences.values()) {
      for (const p of o.refPhrases) {
        if (p.length >= 3 && quoteInText(p, a.text) && !refs.some((r) => r.candidates?.includes(o.occurrenceId))) {
          refs.push({ id: `d_${o.occurrenceId}`, quote: p, phrase: p, kind: 'event', assertion: 'narrator', temporal: 'past', candidates: [o.occurrenceId] });
          claims.push({ id: `d_${o.occurrenceId}`, quote: p, kind: 'recollection', entityPhrases: [], assertion: 'narrator', expected: null, synthetic: true });
          break;
        }
      }
    }
    // Fresh lookup over the complete active ledger (not the generator's context subset).
    const retrieval = retrieve(index, {
      refs, claims, sceneEntityIds: a.sceneSeeds, presentIds: a.flashback || a.leapTo ? [] : a.priorSceneInterp?.present ?? [], causalSeedEntityIds: [], freeText: [a.text], checkpointTick: cpTick,
    });
    const historyPlan=this.host.historyPlan?.(a.operationId);
    const reviewConv = a.convergence !== undefined
      ? a.convergence
      : (() => {
          const raw = this.campaign()?.convergence;
          return raw && raw.worlds.length > 1 ? sanitizeConvergenceConfig(raw) ?? null : null;
        })();
    const reviewWorldSchedule = a.worldSchedule !== undefined
      ? a.worldSchedule
      : (reviewConv && reviewConv.worlds.length > 1
          ? scheduleWorldTiers({
              convergence: reviewConv,
              nowTick: cpTick,
              sceneEntityIds: a.sceneSeeds,
              sceneFrameId: sceneFrameOf(index.state),
            })
          : null);
    const packet = buildPacket({
      historyPlan, decisionLines:decisions, verifiedAssets:a.verifiedAssets,
      pack, index, retrieval, checkpointTick: cpTick, origin: this.campaign()?.binding.originDate || null, sceneLabel: '', hasOriginalLine: !!this.campaign()?.originalLine?.length,
      timeJumpTo: a.jumpTo ?? undefined,
      playerScope: a.userEntry ? [this.ooc(a.userEntry.text).story] : [], plan: a.plan, forced: a.forced, stagedNotes: a.stagedNotes, opportunities: [], budgetChars: this.settings.budgetChars * 2, review: true,
      horizon: this.settings.horizonMinutes,
      // the reviewer needs the player's presence and decisions as required context (review mode drops optional parts)
      presence: prof ? presenceSection(index, prof.profile, tick) : undefined,
      perception: prof ? { open: this.settings.secretsReadable !== false, defenses: prof.profile.defenses, player: prof.profile.playerId } : undefined,
      decisions: decisionsSection(decisions) || undefined,
      states: statesSection(index, uniq([...(prof ? [prof.profile.playerId] : []), ...a.sceneSeeds, ...retrieval.entities.keys()]), (id) => this.fighterName(index, prof?.profile ?? null, id), tick) || undefined,
      livingWorldBackground: a.livingWorldBackground ?? undefined,
      macroFactionReviewBrief: a.macroFactionReviewBrief || undefined,
      travelerMemoryReview: a.travelerMemoryReview || undefined,
      absenceFogReview: a.absenceFogReview || undefined,
      policy: this.hardAnchorPolicy(),
      ...(reviewConv && reviewWorldSchedule?.isMultiWorld
        ? { convergence: reviewConv, worldSchedule: reviewWorldSchedule }
        : {}),
    });
    const due = pendingHard(pack, index.state, this.hardAnchorPolicy(), tick).filter(
      (h) => h.lo <= tick + this.settings.horizonMinutes && (!reviewConv || isEventAllowedAtTick(h.event.id, reviewConv, cpTick)),
    );
    const groups = prof ? recognitionGroups(index, prof.profile) : [];
    const orderSteps = a.orderSteps?.length ? a.orderSteps : a.orderStep ? [a.orderStep] : [];
    const sideSteps = a.sideSteps || [];
    // Keep system prompt prefix ordered from invariant -> pack/campaign-stable -> per-turn conditional
    // so upstream KV / Prompt Caching preserves the longest shared prefix across turns.
    const evalPrompt = [
      analysisPrompt(this.host.promptPolicy?.(), 'evaluate'),
      EVAL_CHANCE_NOTE,
      pack.frames.frames.size ? EVAL_FRAMES_NOTE : '',
      groups.length ? EVAL_GROUPS_NOTE : '',
      orderSteps.length ? EVAL_ORDER_NOTE : '',
      sideSteps.length ? EVAL_SIDE_NOTE : '',
      a.leapTo ? EVAL_LEAP_NOTE : '',
    ].filter(Boolean).join('\n');
    const jumpTo = a.jumpTo ?? this.jumpOf(a.userEntry, tick);
    const origin = this.campaign()?.binding.originDate || parseOriginLabel(pack.pack.calendar.origin_label) || null;
    const anchor = calendarAnchor(tick, origin);
    const cardFloor = a.mode !== 'retained' && this.opActive?.op === 'normal' && !this.inOtherFrame() ? this.advancingDate(tick) : null;
    const priorScene = this.resolvePriorSceneForReview(index, tick, {
      priorSceneInterp: a.priorSceneInterp,
      retainedFloor: a.retainedFloor,
      playerId: prof?.profile.playerId || index.playerId || null,
      flashback: a.flashback,
      leapTo: a.leapTo,
    });
    const castRefs = castReferences(index, [
      ...(priorScene?.presentIds || []), ...a.sceneSeeds, ...retrieval.entities.keys(),
    ]);
    const evalInput = {
      ...(castRefs.length ? { cast_refs: castRefs } : {}),
      mode: a.mode,
      candidate: a.text,
      player_action_scope: a.userEntry ? this.ooc(a.userEntry.text).story : '',
      ...(a.userEntry && this.ooc(a.userEntry.text).ooc.length ? { player_ooc_instructions: this.ooc(a.userEntry.text).ooc } : {}),
      current_time: { label: formatTick(tick, origin), ...fromTick(tick), ...(anchor ? { calendar_anchor: anchor } : {}) },
      ...(cardFloor !== null ? { card_time: formatTick(cardFloor, origin) } : {}),
      ...(anchor ? { calendar_anchor: anchor } : {}),
      ...(a.mode !== 'retained' ? this.horaeTimeHint() : {}),
      ...(jumpTo !== null ? { player_time_jump: { to: formatTick(jumpTo, origin), ...fromTick(jumpTo) } } : {}),
      ...(priorScene ? { prior_scene: { places: priorScene.places, present: priorScene.present } } : {}),
      retrieved_context: packet.text,
      claims: claims.map((c) => ({ id: c.id, quote: c.quote, kind: c.kind, assertion: c.assertion, expected: c.expected })),
      references: refs.map((r) => ({ id: r.id, quote: r.quote, kind: r.kind, assertion: r.assertion })),
      staged_offscreen: a.stagedNotes,
      due_hard: due.map((h) => ({ event_id: h.event.id, required_description: h.event.required_description, outcomes: h.event.outcomes, earliest: h.event.when.earliest, latest: h.event.when.latest })),
      plan_steps: [...(a.plan?.steps || []).filter((s) => s.status==='proposed'||s.status==='ready').map((s) => ({ step_id: s.step_id, action: s.action, actors: s.actors })),
        ...orderSteps, ...sideSteps],
      registry: (() => {
        const seedIds = uniq([
          ...retrieval.entities.keys(),
          ...a.sceneSeeds,
          ...(priorScene?.presentIds || []),
          ...(priorScene?.placeIds || []),
          ...(prof ? [prof.profile.playerId] : []),
          ...(a.offered?.actors || []),
          ...fightNow(index.state).participants,
          ...grudgesNow(index.state, tick, index.identityLinksNow()).flatMap((g) => (g.target ? [g.holder, g.target] : [g.holder])),
        ]);
        const linkedPeers = seedIds.flatMap((id) => index.sameMindPeers(id));
        return this.registry(index, a.text + ' ' + (a.userEntry?.text || ''), [...seedIds, ...linkedPeers, ...dangerSources(index.pack).filter((x) => index.entityKind(x) === 'place')], { notes: true });
      })(),
      reeval_reasons: a.reevalReasons || [],
      player_entity: prof ? { id: prof.profile.playerId, name: prof.profile.personaName } : null,
      grudges_now: grudgesForReview(index),
      engagement: historyPlan ? sharedDecisionRules(decisions) : decisions,
      ...(a.required?.length ? { required_contacts: a.required.map((o) => ({ opportunity_id: o.id, scope_kind: o.scopeKind, scope_ref: o.scopeRef, about: o.scopeLabel, actors: o.actors, kind: o.kind, contact: o.contact })) } : {}),
      offered_contact: a.offered ? { opportunity_id: a.offered.id, scope_kind: a.offered.scopeKind, scope_ref: a.offered.scopeRef, about: a.offered.scopeLabel, actors: a.offered.actors, kind: a.offered.kind, contact: a.offered.contact, direct_impact: a.offered.directImpact, cleared_by_engine: true } : null,
      recent_contacts: index.state.contacts.slice(-6).map((k) => ({ id: k.recordId, ...contactStatus(index.state, k, tick), kind: k.contactKind, about: k.scopeLabel, scope: `${k.scopeKind}:${k.scopeRef}`, quote: k.quote, ...(jobLapsed(index.state, k, tick) ? { lapsed: true } : {}) })),
      canon_events_now: this.canonNow(index, tick, jumpTo),
      ...this.framesInput(index, tick, a.text + ' ' + (a.userEntry?.text || ''), [...retrieval.canonEvents, ...this.canonNow(index, tick).map((c) => c.id)]),
      player_voice: a.leapTo ? { gm_may_write: Object.keys(LEAP_VOICE), player_only: [] } : voiceInput(playerVoice(this.settings.playerVoice)),
      director_pacing: this.pacing(),
      ...(a.leapTo ? { time_leap: { from: formatTick(tick), to: formatTick(a.leapTo) } } : {}),
      ...(this.settings.sceneGrouping ? { scene_grouping: this.sceneBoxes(index) } : {}),
      ...(groups.length ? { recognition_groups: groups.map((g, i) => ({ id: `g${i + 1}`, who: g.who, level: g.level, knows: g.about })) } : {}),
      ...(a.ruling ? { fight_ruling: rulingForReview(index, a.ruling) } : {}),
      ...(a.chance?.length ? { chance_events_with_companion: a.chance.map((x) => ({ event_id: x.eventId, title: x.title, comes_to: x.who, ...(x.loose ? { by: formatTick(x.lo) } : { starts: formatTick(x.lo) }), what: (pack.events.get(x.eventId)?.summary || '').slice(0, 400) })) } : {}),
    };
    const evaluation = await this.withTimeout(signal => callStructured<EvalOutput>(this.host.model, 'evaluate', evalPrompt, evalInput,
      { signal, operationId: a.operationId, log: (l) => this.debugLog('task', l), maxTokens: outputBudget(a.text) }), this.settings.taskTimeoutMs * 4, a.signal);
    // how long each fact the reply sets holds: a result of a canon event it shows that is that event's own effect holds
    // as the pack says (nothing asked); the rest as the analysis gave it, else asked of it again (src/core/runtime/ends.ts)
    expandCastReferences(evaluation, castRefs);
    const closing = new Set(evaluation.occurrences.flatMap(o => o.pack_event_id && (o.disposition === 'occurred' || o.disposition === 'diverged') ? [o.pack_event_id] : []));
    const fixed = new Set<EvalOutput['transitions'][number]>();
    for (const t of evaluation.transitions) {
      const pe = t.op === 'set' && t.occurrence_ref ? pack.events.get(evaluation.occurrences.find((o) => o.ref === t.occurrence_ref)?.pack_event_id || '') : undefined;
      const own = pe?.canonical_effects.find((e) => e.op === 'set' && e.fact.entity_id === t.entity_id && e.fact.predicate === t.predicate && valuesEqual(e.fact.value, t.value as never));
      if (own && own.op === 'set') {
        t.until = own.until ?? 'lasting';
        fixed.add(t); // A pack rule is not a model guess to be reinterpreted in a follow-up.
      } else if (t.predicate === 'holder') t.until = 'lasting';
      else if (t.predicate === 'status' && index.entityExists(t.entity_id))
        t.until = statedDuration(a.text, t.quote, index.entityName(t.entity_id), t.value) ?? t.until;
    }
    if (!this.settings.sceneGrouping) for (const o of evaluation.occurrences) o.continues = null;
    // How far the reply moves story time: the reviewer's estimate, held to what the text accounts for. The reviewer
    // lists the time expressions of the reply and the player's message (a time reached, an amount that passes, a time
    // only spoken of); code checks each against the text and bounds the estimate by the checked ones (scenetime.ts).
    // Horae tracks story time every turn: its time at the end of the previous reply is where this reply starts at the
    // earliest; a time leap starts at its target (the player's, not an estimate).
    const told = checkTimeEvidence(evaluation.time_evidence, a.text, this.ooc(a.userEntry?.text).story, tick, origin);
    const settled = settleSceneEnd({
      estimate: toStoryTime(evaluation.scene_end), items: told.items, clockTick: tick, flashback: !!evaluation.flashback, leap: !!a.leapTo,
      floor: a.leapTo ?? cardFloor ?? (a.mode !== 'retained' ? this.horaeTick(tick) : null),
      untimedMax: untimedAdvanceMax(this.pacing()),
      jumpTo: a.jumpTo ?? null,
    });
    const actual=a.retainedFloor!=null&&!a.leapTo&&!evaluation.flashback&&!this.inOtherFrame()?this.advancingDate(tick,a.retainedFloor):null;
    if(actual!==null){
      evaluation.scene_end={lo:fromTick(actual),hi:fromTick(actual),precision:'minute'} as EvalOutput['scene_end'];
    }else if (settled.note) {
      evaluation.scene_end = settled.end ? { lo: fromTick(settled.end.lo), hi: fromTick(settled.end.hi), precision: settled.end.precision } as EvalOutput['scene_end'] : null;
      this.debugLog('task', { kind: 'scene_end_settled', note: settled.note, evidence: evidenceLine(told.items), mentioned: told.mentioned.slice(0, 6) });
    }
    const sceneTick = toStoryTime(evaluation.scene_end)?.lo ?? tick;
    await this.settleEnds('evaluate', evalPrompt, evalInput, evaluation, evaluation.transitions.filter((t) => needsUntil(t.op) && !fixed.has(t))
      .map(t => {
        const occurrence = evaluation.occurrences.find(o => o.ref === t.occurrence_ref);
        const since = toStoryTime(occurrence?.time)?.lo ?? sceneTick;
        // Staged history can trigger a second review of the exact same draft.
        // Reuse only identical questions. The read step rechecks any event end.
        const key = JSON.stringify([sceneTick, since, evaluation.flashback, occurrence?.pack_event_id,
          t.occurrence_ref, t.entity_id, t.predicate, t.value, t.quote, t.until]);
        return {
          since, get: () => a.verifiedEnds?.get(key) ?? t.until,
          set: (u: Until) => { t.until = u; a.verifiedEnds?.set(key, u); },
          text: `${t.entity_id}.${t.predicate} = ${JSON.stringify(t.value)}${t.quote ? ` ("${String(t.quote).slice(0, 60)}")` : ''}`,
        };
      }),
      pack, index, a.signal, a.operationId, 'this reply', closing);
    const gate = runGate({
      orderStepIds: orderSteps.length ? orderSteps.map((s) => s.step_id) : undefined,
      sideStepIds: sideSteps.length ? sideSteps.map((s) => s.step_id) : undefined,
      pack, index, text: a.text, userText: a.userEntry?.text || '', userSource: a.userEntry ? { messageId: a.userEntry.messageId, contentHash: a.userEntry.contentHash } : null,
      evaluation, retrieval, claims, plan: a.plan, clockTick: tick, stagedHard: a.stagedHard || new Map(), mode: a.mode, forced: a.forced, voice: playerVoice(this.settings.playerVoice), pacing: this.pacing(), bindingDecisions: this.bindingDecisionCount(index.state, pack, tick), hasOoc: this.ooc(a.userEntry?.text).ooc.length > 0,
      playerId: prof?.profile.playerId || null, personaName: prof?.profile.personaName, offered: a.offered || null, required: a.required || [], chanceCompanions: a.chance || [], chanceBlocking: (a.attempt ?? 0) === 0, leap: !!a.leapTo,
      combat: combatReview(pack, { leap: !!a.leapTo, draft: a.mode === 'draft', ruling: a.ruling ?? null, failed: !!a.combatFailed }),
      hostility: { due: a.mode === 'draft' ? a.hostile ?? null : null, playerId: prof?.profile.playerId || null }, names, accept: !!a.accept,
      policy: this.hardAnchorPolicy(),
      allowBackwardClock: Boolean(a.allowBackwardClock || index.state.temporal?.activeExcursion),
      travelerMemoryReview: a.travelerMemoryReview || undefined,
    });
    gate.warnings.push(...told.warnings);
    gate.timeBound = settled.bound;
    const c = this.campaign();
    const manifest: CoverageManifest | null = c ? {
      manifestId: newId('cov'), sessionId: c.sessionId, branchId: c.branchId, revision: c.revision, sourcePrefixHash: a.fences?.sourcePrefixHash || this.current?.replay.fingerprint || '',
      packHash: c.packHash, operationId: a.operationId, candidateHash: sha256(input.text), sceneCheckpoint: gate.sceneEnd || index.state.clock,
      overlayHash: hashObject(a.stagedNotes), entries: gate.coverage, suppliedContextHash: sha256(packet.text), complete: gate.coverageGaps.length === 0, gaps: gate.coverageGaps, attempt: a.attempt ?? 0,
    } : null;
    return { text: a.text, gate, evaluation, retrieval, manifest, facts: packet.facts, packetText: packet.text, claims, refs, names, timeWarnings: told.warnings };
  }

  /** Plain-text report of a turn: error, every attempt's problems, resent calls, step timings. With drafts (debug
   *  mode) also each draft's text and the reviewer's notes that did not block it. */
  private failureReport(trace: OperationTrace, tm: NonNullable<CanonEngine['lastTimings']>, drafts = false): string {
    const dur = (ms: number) => (ms >= 60000 ? `${Math.floor(ms / 60000)}m${Math.round((ms % 60000) / 1000)}s` : `${Math.round(ms / 1000)}s`);
    const lines = [`世界织机 ${ENGINE_RELEASE} — ${trace.outcome === 'committed' ? 'turn' : `${trace.outcome} turn`} (${trace.op}) at ${new Date(this.host.now()).toLocaleString()}, took ${dur(tm.totalMs)}`];
    if (trace.outcome !== 'committed') lines.push('', `Error: ${trace.error || '(unknown)'}`);
    if (!trace.attempts.length) lines.push('', 'No draft was reviewed.');
    trace.attempts.forEach((a, i) => {
      const accepted = trace.outcome === 'committed' && i === trace.attempts.length - 1;
      lines.push('', `Attempt ${i + 1}${i === 0 ? ' (first draft)' : i > this.settings.maxRepairs ? ' (final HARD repair)' : ` (repair ${i})`}: ${a.violations.length ? `${a.violations.length} problem(s) — sent back` : accepted ? 'no problems — accepted' : 'no problems'}`);
      for (const v of a.violations) lines.push(`  - ${v}`);
      if (drafts && a.warnings?.length) { lines.push('  Notes (not blocking):'); for (const w of a.warnings) lines.push(`    · ${w}`); }
      if (drafts && a.draft !== undefined) lines.push('  Draft:', ...a.draft.split('\n').map((l) => `    | ${l}`));
    });
    if (tm.rejects?.length) { lines.push('', 'Model output problems (resent, or an unusable item dropped):'); for (const r of tm.rejects) lines.push(`  - ${r}`); }
    if (tm.fixes?.length) { lines.push('', 'Small automatic fixes (no resend, result kept):'); for (const r of tm.fixes) lines.push(`  - ${r}`); }
    if (tm.tokens?.calls) lines.push('', `Tokens (provider-reported): ${tm.tokens.input + tm.tokens.output} = ${tm.tokens.input} in + ${tm.tokens.output} out over ${tm.tokens.calls} calls${tm.tokens.storyInput !== undefined ? `; story model ${(tm.tokens.storyInput || 0) + (tm.tokens.storyOutput || 0)}, analysis ${tm.tokens.input + tm.tokens.output - (tm.tokens.storyInput || 0) - (tm.tokens.storyOutput || 0)}` : ''}${tm.tokens.unreported ? ` (${tm.tokens.unreported} without usage)` : ''}`);
    if (tm.tokens?.backup?.length) lines.push(`Backup analysis connection answered ${tm.tokens.backup.length} task(s):`, ...tm.tokens.backup.map((b) => `  - ${b}`));
    if (tm.tokens?.calls && (tm.tokens.costUsd || tm.tokens.diem)) lines.push(`Cost (provider-reported; DeepSeek official computed from published prices): ${formatUsd(tm.tokens.costUsd || 0)}${tm.tokens.storyCostUsd !== undefined ? `; story model ${formatUsd(tm.tokens.storyCostUsd || 0)}, analysis ${formatUsd((tm.tokens.costUsd || 0) - (tm.tokens.storyCostUsd || 0))}` : ''}${tm.tokens.diem ? `; ${tm.tokens.diem} DIEM` : ''}${tm.tokens.costUnreported ? ` (${tm.tokens.costUnreported} call(s) reported no cost)` : ''}`);
    lines.push('', 'Steps: ' + tm.steps.map((s) => `${s.step} ${dur(s.ms)}${s.count > 1 ? `×${s.count}` : ''}${s.retries ? ` (resent ${s.retries})` : ''}`).join(' · '));
    return drafts ? lines.join('\n').slice(0, 60000) : lines.join('\n').slice(0, 12000);
  }

  /** Recent actual events for the planner: untyped history (e.g. someone detained) that the fact list does not show. */
  private gmProse(raw: string, mode?: 'draft' | 'retained'): string {
    const selected = withoutSuggestions(raw);
    return this.host.reviewText?.(selected, mode) ?? selected;
  }

  private recentSituation(index: WorldIndex): string {
    const tick = index.state.clock.lo;
    const recent = [...index.state.occurrences.values()].filter((o) => o.time.lo >= tick - 2 * 1440).sort((a, b) => a.time.lo - b.time.lo || a.seq - b.seq).slice(-10);
    return recent.length ? 'Recent actual events:\n' + recent.map((o) => `- ${formatTick(o.time.lo)} ${o.title}: ${o.account.slice(0, 300)}`).join('\n') : 'No recent recorded events.';
  }

  /** Scene grouping input: the latest ordinary (non-canon) scene boxes a new beat may continue. */
/** Non-HARD canon events whose window is open now or opens within 12 hours, not settled yet (for the reviewer). */
  /** The story time the player's message jumps to, if it jumps ahead of tick. */
  private jumpOf(entry: SourceEntry | null, tick: number): number | null {
    const c = this.campaign();
    if (!entry || !c) return null;
    const t = interpretationsFor(c.interpretations, baseKey(entry))[0]?.timeJumpTo;
    return t != null && t > tick ? t : null;
  }

  /** Canonical events open around the scene: from now to 12 hours after it — after a time jump, after where the
   *  jump lands (live: a five-day skip to 10/15; the reviewer called the 10/15 tunnel explosion a contradiction
   *  because the list stopped 12 hours after 10/10). The ones open where the scene is come first. */
  /** Time frames for the reviewer (only for a pack that has them): the scene's frame now, the frames in play (the
   *  scene's, those of nearby canon events and of places the text names) and how to report a change of frame. */
  private framesInput(index: WorldIndex, tick: number, text: string, eventIds: Id[]): { time_frames?: object } {
    const fx = index.pack.frames;
    if (!fx.frames.size) return {};
    const origin = this.campaign()?.binding.originDate || null;
    const now = sceneFrameOf(index.state);
    const named = index.scanEntities(text).map((m) => fx.placeFrame.get(m.id)).filter(Boolean) as Id[];
    const ids = uniq([now, ...eventIds.map((e) => fx.eventFrame.get(e) || ''), ...named]).filter((f) => f && f !== MAIN_FRAME && fx.frames.has(f)).slice(0, 8);
    return {
      time_frames: {
        rule: 'Places that keep their own local time: report scene_frame as instructed (TIME FRAMES).',
        main: { id: MAIN_FRAME, name: frameName(fx, MAIN_FRAME, 'main frame') },
        scene_frame_now: now,
        frames: ids.map((id) => { const f = fx.frames.get(id)!; return { id, name: f.name, description: f.description.slice(0, 300), local_now: localTime(f, tick), conversion: conversionText(f, tick, origin) }; }),
        other_frames: [...fx.frames.values()].filter((f) => !ids.includes(f.id)).slice(0, 30).map((f) => ({ id: f.id, name: f.name })),
      },
    };
  }

  /** The scene's frame for reading the player's message (only when the scene is in a frame other than the main one). */
  private currentFrameInput(index: WorldIndex, tick: number): { current_frame?: object } {
    const id = sceneFrameOf(index.state);
    const f = index.pack.frames.frames.get(id);
    if (!f) return {};
    return { current_frame: { name: f.name, local_now: localTime(f, tick), conversion: conversionText(f, tick, this.campaign()?.binding.originDate || null), rule: 'The scene is in this frame. A time the player names in its local terms ("tomorrow morning", a local clock time) converts to the main clock (current_time, time) this way.' } };
  }

  /** Whether the scene is in a frame other than the main one (Horae then reads local dates: its time is not used).
   *  M28: an active past/distant excursion also suspends Horae, Living World auto-ticks, and main-trunk cues without
   *  mutating `state.sceneFrame`. */
  private inOtherFrame(): boolean {
    const st = this.current?.replay.state;
    return !!st && (sceneFrameOf(st) !== MAIN_FRAME || Boolean(st.temporal?.activeExcursion));
  }

  /** M28: build concise GM tail-injection blocks & matching read-only review echoes for traveler private memory and
   *  future-jump absence fog. Returns `{}` on zero-time-travel games (0 bytes added, 100% KV-cache invariant). */
  private buildTemporalContext(
    index: WorldIndex,
    origin: { y: number; m: number; d: number } | null,
  ): {
    travelerMemory?: string;
    travelerMemoryReview?: string;
    absenceFog?: string;
    absenceFogReview?: string;
  } {
    const temporal = index.state.temporal;
    if (!temporal) return {};
    const out: {
      travelerMemory?: string;
      travelerMemoryReview?: string;
      absenceFog?: string;
      absenceFogReview?: string;
    } = {};

    // 1. Traveler Private Memory & Carry-Over (ONLY when memories, overlays, or an active excursion exist)
    const hasMemoryData = temporal.privateMemories.length > 0
      || temporal.travelerOverlays.size > 0
      || Boolean(temporal.activeExcursion);
    if (hasMemoryData) {
      const travelerIds = uniq([
        ...temporal.travelerOverlays.keys(),
        ...temporal.privateMemories.flatMap((m) => m.travelerEntityIds),
        ...(temporal.activeExcursion?.travelerEntityIds || []),
      ]).filter(Boolean);
      const travelerLabels = travelerIds.map((id) => `${index.entityName(id)} [${id}]`);
      const bodyLines: string[] = [];

      if (temporal.activeExcursion) {
        const exc = temporal.activeExcursion;
        bodyLines.push(
          `- Active excursion "${exc.label}": departed main timeline at ${formatTick(exc.departTick, origin)}, currently at local time ${formatTick(exc.currentLocalTick, origin)}. Local natives know only this era.`,
        );
      }

      for (const m of temporal.privateMemories.slice(-8)) {
        const carriers = m.travelerEntityIds.map((id) => index.entityName(id)).join(', ') || 'traveler';
        const kindTag = m.sourceKind === 'trial'
          ? `Loop #${m.attemptNo ?? '?'}`
          : m.sourceKind === 'excursion'
            ? 'Excursion'
            : 'Prior timeline';
        const span = `${formatTick(m.fromTick, origin)} → ${formatTick(m.toTick, origin)}`;
        const details: string[] = [];
        if (m.summary?.trim()) details.push(m.summary.trim().slice(0, 220));
        if (m.cause?.trim() && m.cause.trim() !== m.summary?.trim()) details.push(`cause: ${m.cause.trim().slice(0, 140)}`);
        if (m.intelGained?.trim() && m.intelGained.trim() !== m.summary?.trim()) details.push(`intel: ${m.intelGained.trim().slice(0, 180)}`);
        bodyLines.push(`- [${kindTag} | ${span} | carriers: ${carriers}] ${details.join(' ; ') || '(remembered prior run)'}`);
      }

      for (const [eid, ov] of temporal.travelerOverlays) {
        const bits: string[] = [];
        if (ov.carriedItems?.length) {
          bits.push(`carried items: ${ov.carriedItems.slice(0, 6).map((it) => it.kind === 'account' && it.amount !== undefined ? `${it.name} (${it.amount}${it.currency || ''})` : `${it.name}${it.qty && it.qty > 1 ? ` ×${it.qty}` : ''}`).join(', ')}`);
        }
        if (ov.abilities?.length) bits.push(`carried abilities: ${ov.abilities.slice(0, 4).join('; ')}`);
        if (ov.lastingStatuses?.length) bits.push(`carried states: ${ov.lastingStatuses.slice(0, 4).join('; ')}`);
        if (ov.relationSees?.length) {
          bits.push(`unilateral impressions: ${ov.relationSees.slice(0, 4).map((r) => `${index.entityName(r.otherId)} (${r.summary.slice(0, 80)})`).join('; ')}`);
        }
        if (bits.length) {
          bodyLines.push(`- Carry-over for ${index.entityName(eid)} [${eid}] (from ${formatTick(ov.carriedFromTick, origin)}): ${bits.join(' | ')}`);
        }
      }

      if (bodyLines.length) {
        const authLine = `- Authorized time travelers ONLY: ${travelerLabels.join(', ') || '(none)'}.`;
        out.travelerMemory = [
          'TRAVELER PRIVATE MEMORY (TEMPORAL CARRY-OVER — STRICT OOC ISOLATION):',
          authLine,
          '- STRICT EPISTEMIC ISOLATION: Every character NOT listed as an authorized time traveler above is a NATIVE of the current timeline with ZERO memory or awareness of prior loops, rewound timelines, or future knowledge. Native NPCs must NEVER act on, allude to, or suspect prior-timeline events unless an authorized traveler explicitly reveals or demonstrates something in the current scene (violation code: timeline_leak / loop_leak).',
          ...bodyLines,
        ].join('\n');
        out.travelerMemoryReview = [
          'TRAVELER PRIVATE MEMORY (REVIEW ECHO — READ-ONLY):',
          authLine,
          '- Claims or precautions by authorized travelers based on the private memories below are VALID prior-timeline foreknowledge: mark claim_checks verdict as "prior_timeline_memory" (non-blocking) and do NOT record prior-timeline events as current-timeline occurrences.',
          '- If any NATIVE character (not in the authorized traveler list) knows, hints at, or reacts to prior-timeline/loop events without in-scene disclosure, flag a blocking violation with code "timeline_leak" or "loop_leak".',
          ...bodyLines,
        ].join('\n');
      }
    }

    // 2. Future-Jump Absence Fog (ONLY when at least one unrevealed fog segment exists)
    const unrevealedSegs = temporal.fogSegments.filter((f) => !f.allRevealed);
    if (unrevealedSegs.length) {
      const segLines = unrevealedSegs.slice(-4).map((seg) => {
        const who = seg.travelerEntityIds.map((id) => index.entityName(id)).join(', ') || 'player character';
        return `- Travelers (${who}) jumped from ${formatTick(seg.fromTick, origin)} directly to ${formatTick(seg.toTick, origin)}: subjective memory stops at ${formatTick(seg.fromTick, origin)}; completely ABSENT during (${formatTick(seg.fromTick, origin)}, ${formatTick(seg.toTick, origin)}] (${seg.revealedIds.length} gap detail(s) discovered so far).`;
      });
      out.absenceFog = [
        'ABSENCE FOG (FUTURE JUMP GAP — STRICT SPOILER ISOLATION):',
        ...segLines,
        '- STRICT ABSENCE-FOG RULE: Travelers do NOT know what happened during their skipped absence. Never narrate, summarize, or spontaneously spoil undisclosed offscreen events from the skipped interval. Show only immediately observable scene aftermath, or reveal specific skipped-gap events organically when the travelers explicitly ask NPCs, check records/news, or investigate (violation code: absence_fog_leak).',
      ].join('\n');
      out.absenceFogReview = [
        'ABSENCE FOG (REVIEW ECHO — READ-ONLY):',
        ...segLines,
        '- If the candidate reply spontaneously narrates or spoils undisclosed skipped-gap events to the travelers without in-scene physical observation, inquiry, or discovery, flag a blocking violation with code "absence_fog_leak".',
      ].join('\n');
    }

    return out;
  }

  /** The scene's frame now, for the timeline: null for a pack without frames. */
  sceneFrameNow(): { id: Id; name: string; local: string | null; main: boolean } | null {
    const st = this.current?.replay.state;
    const pack = this.current?.index.pack;
    if (!st || !pack || !pack.frames.frames.size) return null;
    const id = sceneFrameOf(st);
    const f = pack.frames.frames.get(id);
    return { id, name: frameName(pack.frames, id, this.tr('主时间线', 'Main timeline')), local: f ? localTime(f, this.storyNow() ?? st.clock.lo) : null, main: !f };
  }

  private canonNow(index: WorldIndex, tick: number, jumpTo: number | null = null): { id: string; title: string; window: string; original: string; in_progress?: string[] }[] {
    const pack = index.pack;
    const out: { id: string; title: string; window: string; original: string; in_progress?: string[] }[] = [];
    const at = jumpTo ?? tick;
    const dist = (x: { lo: number; hi: number }) => (x.lo <= at && x.hi >= at ? 0 : Math.min(Math.abs(x.lo - at), Math.abs(x.hi - at)));
    const order = jumpTo !== null ? [...pack.timeIndex].sort((x, y) => dist(x) - dist(y) || x.lo - y.lo) : pack.timeIndex;
    for (const t of order) {
      if (t.lo > at + 720) { if (jumpTo !== null) continue; break; }
      if (t.hi < tick || index.state.dispositions.has(t.id)) continue;
      const ev = pack.events.get(t.id)!;
      if (effectiveClassification(pack, index.state, ev.id, this.hardAnchorPolicy(), tick) === 'HARD') continue;
      const beats = index.inProgressBeats(ev.id);
      out.push({ id: ev.id, title: ev.title, window: `${formatTick(t.lo)} – ${formatTick(t.hi)}`, original: routeNote(pack, index.state, routeObstacles(pack, index.state, ev, t.lo, t.hi, tick), tick) || whatHappens(ev, pack.pack.language), ...(beats.length ? { in_progress: beats.map((o) => `${o.title}: ${o.account}`.slice(0, 200)) } : {}) });
      if (out.length >= 10) break;
    }
    return out;
  }

  private sceneBoxes(index: WorldIndex): { occurrence_id: string; title: string; beats: string[]; places: string[]; time: string }[] {
    const tick = index.state.clock.lo;
    const occs = index.state.occurrences;
    const recent = [...occs.values()].filter((o) => !o.packEventId && o.time.hi >= tick - 360).sort((a, b) => b.time.lo - a.time.lo || b.seq - a.seq);
    const out: ReturnType<CanonEngine['sceneBoxes']> = [];
    const seen = new Set<string>();
    for (const o of recent) {
      const root = sceneRoot(occs, o.occurrenceId);
      if (seen.has(root)) continue;
      seen.add(root);
      const members = [...occs.values()].filter((m) => !m.packEventId && sceneRoot(occs, m.occurrenceId) === root).sort((a, b) => a.time.lo - b.time.lo);
      out.push({
        occurrence_id: o.occurrenceId, title: occs.get(root)!.title, beats: members.map((m) => m.title).slice(-6),
        places: uniq(members.flatMap((m) => m.locations)).map((l) => index.entityName(l)), time: formatTick(o.time.lo),
      });
      if (out.length >= 2) break;
    }
    return out;
  }

  // ---------------------------------------------------------------------------------------------
  // Foreground operation

  activePlan(): PlanRevision | null {
    const c = this.campaign();
    if (!c || !c.activePlanId) return null;
    const plan=c.planRevisions.find((p) => p.planId === c.activePlanId);
    return plan && (!plan.anchorPolicy || plan.anchorPolicy===this.hardAnchorPolicy()) ? plan : null;
  }

  opportunities(index: WorldIndex, tick: number): { id: string; title: string; hook: string; when: string }[] {
    const pack = index.pack;
    const out: { id: string; title: string; hook: string; when: string }[] = [];
    for (const t of pack.timeIndex) {
      if (t.lo > tick + this.settings.opportunityWindowMinutes) break;
      if (t.hi < tick) continue;
      const ev = pack.events.get(t.id)!;
      if (ev.participation.offer !== 'when_relevant' || index.state.dispositions.has(ev.id) || index.state.declines.has(ev.id)) continue;
      out.push({ id: ev.id, title: ev.title, hook: ev.participation.hook, when: eventTimeText(t) });
    }
    return out;
  }

  cancel() {
    if (this.opActive) {
      this.opActive.abort.abort();
      this.notice('info', this.tr('已停止接收。已经发出的请求仍可能计费。', 'Stopped receiving. Requests in flight may still be billed.'));
    } else if (this.reconcileAbort) {
      this.reconcileAbort.abort();
      this.notice('info', this.tr('已停止接收。已经发出的请求仍可能计费。', 'Stopped receiving. Requests in flight may still be billed.'));
    }
  }

  private captureFences(c: CampaignData, operationId: string): Fences {
    const prefix = this.current?.replay.fingerprint || 'root';
    return { sessionId: c.sessionId, branchId: c.branchId, revision: c.revision, sourcePrefixHash: prefix, operationId, packHash: c.packHash, chatId: this.host.chatId() || '', epoch: this.epoch };
  }

  /** Compare every fence with the current source. Stale responses are discarded. */
  checkFences(f: Fences, excludeLastAssistant: boolean): void {
    if (this.host.isWriter?.() === false) throw new EngineError('stale_response', '本页已失去写入权，已停止当前操作。');
    const c = this.campaign();
    if (!c) throw new EngineError('stale_response', 'campaign no longer bound');
    if ((this.host.chatId() || '') !== f.chatId) throw new EngineError('stale_response', 'chat changed during the operation');
    if (c.sessionId !== f.sessionId || c.branchId !== f.branchId || c.packHash !== f.packHash) throw new EngineError('stale_response', 'binding changed during the operation');
    if (c.revision !== f.revision) throw new EngineError('stale_response', 'world revision changed during the operation');
    if (this.epoch !== f.epoch) throw new EngineError('stale_response', 'the transcript was edited during the operation');
    const entries = this.transcriptFor({ excludeLastAssistant });
    if(f.cardStamp!==this.host.cardBridge?.(entries)?.stamp)
      throw new EngineError('stale_response','原卡变量或桥接设置已变化，请等状态更新完成后重试。');
    const fp = replayFingerprint(entries);
    if (fp !== f.sourcePrefixHash) throw new EngineError('stale_response', 'the selected transcript changed during the operation');
  }

  private async withTimeout<T>(run: (signal: AbortSignal) => Promise<T>, ms: number, parent?: AbortSignal, message?: string): Promise<T> {
    if (parent?.aborted) throw new EngineError('cancelled', 'operation cancelled');
    const child = new AbortController();
    inheritDispatchGuard(parent, child.signal);
    let reject!: (e: EngineError) => void;
    const stop = new Promise<never>((_, fail) => { reject = fail; });
    const cancel = () => {
      reject(new EngineError('cancelled', '已中止接收，在途请求仍可能计费。'));
      child.abort();
    };
    parent?.addEventListener('abort', cancel, { once: true });
    const timer = setTimeout(() => {
      reject(new EngineError('provider_failure', (message || 'model request timed out after ' + Math.round(ms / 1000) + 's') + '。结果未知，可能已计费，未自动重发。'));
      child.abort();
    }, ms);
    try { return await Promise.race([run(child.signal), stop]); }
    finally {
      clearTimeout(timer);
      parent?.removeEventListener('abort', cancel);
    }
  }

  private draftTimeoutMessage(): string {
    const s = Math.round(this.settings.draftTimeoutMs / 1000);
    return `the story model did not finish the reply within ${s}s (the reply timeout, draftTimeoutMs = ${this.settings.draftTimeoutMs}). A reasoning model can think for minutes before writing: lower its reasoning effort (e.g. reasoning_effort in the story connection's extra body parameters), or raise "Reply timeout (ms)" in the 世界织机 advanced settings. The provider may still bill what it generated before the stop.`;
  }

  private debugLog(kind: string, data: unknown) {
    if (this.settings.debug) this.host.log('debug', `[${kind}]`, data);
  }

  /**
   * One generation transaction. `prior` is the native reply captured before a regenerate removed it.
   * Returns true when a reply was committed.
   */
  async runOperation(op: OpType, prior?: unknown): Promise<boolean> {
    const c0 = this.campaign();
    if (!c0 || !c0.enabled) return false;
    if (c0.recoveryState.status === 'unsaved') {
      this.notice('warn', '当前正文还没保存，请先补存或抢救正文。未调用模型。');
      return false;
    }
    if (this.host.isGroup()) { this.notice('error', '世界织机 does not support group chats; generation was blocked to avoid an unprotected turn.'); return false; }
    if (this.isBusy()) { this.notice('warn', '世界织机 is already working on a reply. Wait or cancel it first.'); return false; }
    if (this.host.isWriter && !this.host.isWriter()) { this.notice('error', 'Another tab is the active writer for this campaign; generation is blocked here.'); return false; }
    const operationId = newId('op');
    const abort = new AbortController();
    const opChat = this.host.chatId() || '';
    this.opActive = { operationId, abort, fences: null, op };
    this.stepTimes = [];
    this.rejects = [];
    this.lastReply = null;
    const opStart = Date.now();
    const memoAt = this.memo()?.hits ?? 0;
    this.host.model.takeUsage?.(); // count this turn only
    const log = new TurnLog(this.host.model, opStart);
    try {
      const {maxRepairs,budgetChars,taskTimeoutMs,draftTimeoutMs}=this.settings;
      log.monitor(this.host.monitor?.({id:operationId,op,started:opStart,messages:c0.manifest.length,
        revision:c0.revision,pack:c0.packVersion,limits:{maxRepairs,budgetChars,taskTimeoutMs,draftTimeoutMs}}));
    } catch { /* monitoring is optional */ }
    log.onDone = (task, ms, attempt, started) => { if (this.opActive?.operationId === operationId) this.stepTimes.push({ started, step: this.status.phase === 'reconciling' && !this.examiningInput ? 'reconcile' : task, ms, retry: attempt > 1 }); };
    // Why a structured reply was rejected and sent again (shown in the timing tooltip).
    log.onReject = (task, error) => { if (this.opActive?.operationId === operationId) this.rejects.push(`${task}: ${error}`); };
    const trace: OperationTrace = { operationId, op, attempts: [], prompts: [], outcome: 'failed' };
    this.lastTrace = trace;
    this.traces.push(trace);
    if (this.traces.length > 10) this.traces.shift();
    const excludeLast = op === 'swipe';
    const turn = this.copilotTurn; // a copilot proposal is being tried in this turn
    const preOpOccIds = new Set<string>(this.current?.replay.state.occurrences.keys() ?? []);
    const preOpPulseIds = new Set<string>();
    if (this.current && c0.livingWorld) {
      const preLwTick = this.storyNow() ?? this.current.replay.state.clock.lo;
      const preLw = reduceLivingWorld(c0.livingWorld, c0.manifest, this.current.replay, preLwTick);
      for (const p of [...preLw.pulses, ...preLw.archivedPulses]) preOpPulseIds.add(p.id);
    }
    let committed = false;
    let saved = false;
    let committedPlayerId: Id | undefined;
    try {
      this.setStatus('reconciling', 'Reconciling the selected transcript…');
      const settled=log.watch('settle');
      await this.host.settle?.();
      settled('ok');
      // No profile request until replay has excluded unpaid history.
      log.stage = 'reconcile';
      await this.reconcile('operation', { signal: abort.signal, excludeLastAssistant: excludeLast, allowModel: true });
      const c = this.campaign()!;
      if (c.recoveryState.status === 'unsaved') throw new EngineError('persistence_failure', c.recoveryState.reason || '保存失败，已停止生成。');
      if (c.recoveryState.status === 'conflict') throw new EngineError('conflicting_transcript', `Retained message #${c.recoveryState.messageIndex} is incompatible with the edited history. Edit that message or regenerate from it in a new branch.`);
      if (!this.current) throw new EngineError('incompatible_adapter', 'engine state unavailable');
      return await this.exclusive(async () => {
        const entries = this.transcriptFor({ excludeLastAssistant: excludeLast });
        const fences = this.captureFences(c, operationId);
        const bridge=this.host.cardBridge?.(entries);
        fences.cardStamp=bridge?.stamp;
        this.opActive!.fences = fences;
        const pack = this.pack();
        const committedState = this.current!.replay.state;
        let index = this.current!.index;
        const clock = committedState.temporal?.activeExcursion?.currentLocalTick ?? committedState.clock.lo;

        if (pack.events.size > 0 && !c.originalLine?.length && clock > pack.coverage.end && !this.coverageNoticeShown) {
          this.coverageNoticeShown = true;
          this.notice('warn', `Pack coverage ended at ${formatTick(pack.coverage.end, c.binding.originDate)}. No further canon is scheduled; bind an updated pack to continue with authored history.`);
        }
        // Horae freshness barrier / stale-memory handling
        log.stage = 'horae';
        const horaeNote = await this.timeStep('horae', this.horaeBarrier(abort.signal));
        // The GM's current time: Horae's time for the last reply when it is ahead of the committed clock.
        const cardTime=op==='normal'&&!this.inOtherFrame()?this.advancingDate(clock):null;
        const ctxClock = cardTime ?? this.horaeTick(clock) ?? clock;

        // The operation's user source (last user message in the prefix).
        let userEntry: SourceEntry | null = null;
        for (let k = entries.length - 1; k >= 0; k--) if (entries[k].role === 'user') { userEntry = entries[k]; break; }
        const lastIsUser = entries.length > 0 && entries[entries.length - 1].role === 'user';
        const continuing = op === 'continue' && entries.length > 0 && entries[entries.length - 1].role === 'gm';
        const continuedEntry = continuing ? entries[entries.length - 1] : null;
        const userInterp = userEntry ? this.sceneView(interpretationsFor(c.interpretations, baseKey(userEntry)).find((x) => x.role === 'user'), index) || null : null;
        if (userInterp?.configRequests?.length) for (const n of userInterp.configRequests) this.notice('warn', n);

        // A continuation replaces the reply it continues: the joined text is examined from the state before that reply
        // (the prefix), with what its first part settled outside its text kept as it is: the events adjudicated
        // offscreen for the time it crossed, a leap's events, and the time it reached. (Its text is read again as part
        // of the joined reply; only the time after the first part is adjudicated now.)
        let carried: RecordDraft[] = [];
        let continuedInterp: Interpretation | null = null;
        let carriedIndex: WorldIndex | null = null;
        if (continuing) {
          const prefixEntries = entries.slice(0, -1);
          const rr = replay({ pack, branchId: c.branchId, bootstrap: c.bootstrapRecords, manual: c.manualRecords, entries: prefixEntries, store: c.interpretations, skipMessageIds: c.binding.takeoverBaselineIds });
          if (rr.issue) throw new EngineError('conflicting_transcript', 'cannot rebuild the prefix of the continued reply');
          index = this.readIndex(pack, rr.state);
          continuedInterp = this.current!.replay.applied.find((a) => a.index === entries.length - 1)?.interp || null;
          carried = deepClone((continuedInterp?.records || []).filter((r) => r.triggerCommitId || r.kind === 'time_advance'));
          if (carried.length) carriedIndex = this.readIndex(pack, this.overlay(rr.state, carried));
        }

        // Planning (rolling, bounded) and, in parallel, how the world reacts to the player (separate goals).
        log.stage = 'plan';
        this.setStatus('planning', 'Planning…');
        const fresh = !!userEntry && (lastIsUser || op === 'regenerate' || op === 'swipe');
        const jumpTo = fresh && userInterp?.timeJumpTo != null && userInterp.timeJumpTo > clock ? userInterp.timeJumpTo : null;
        // a time leap ({{time_leap:…}}): no world reaction, companions or quiet-day job this turn (the leap plan covers
        // the time in between, and the landing scene starts fresh)
        const leapTo = fresh && userInterp?.leapTo && userInterp.leapTo > clock ? userInterp.leapTo : null;
        const prof = c.integration ? this.profileFor(null) : null;
        const excludedIds = this.excludedEpochMessageIds();
        const previous = (() => {
          for (let k = entries.length - (continuing ? 2 : 1); k >= 0; k--) {
            if (entries[k].role === 'gm' && (!excludedIds || !excludedIds.has(entries[k].messageId))) return entries[k];
          }
          return null;
        })();
        const prevGm = previous ? { ...previous, text: this.gmProse(previous.text) } : previous;
        const prevGmInterp = prevGm ? this.sceneView(interpretationsFor(c.interpretations, baseKey(prevGm))[0], index) : null;
        const priorSceneInterp = (() => {
          if (prevGmInterp && !prevGmInterp.flashback) return prevGmInterp;
          for (let k = entries.length - (continuing ? 2 : 1); k >= 0; k--) {
            if (entries[k].role !== 'gm' || (excludedIds && excludedIds.has(entries[k].messageId))) continue;
            const hit = interpretationsFor(c.interpretations, baseKey(entries[k]))[0];
            if (!hit || hit.flashback) continue;
            return this.sceneView(hit, index) || hit;
          }
          return null;
        })();
        // NSFW 模式 (nsfw/index.ts, turned on by the player): the world does not reach out to the player in this reply —
        // no world reaction, required contact, grudge, danger, chance event or pack hook; what was due comes after
        const privateScene = !!c.nsfwMode && !leapTo;
        if (privateScene) this.debugLog('turn', 'NSFW mode: the world does not reach out to the player in this reply');
        let integrationFailed = false;
        const trialReaction = prof && !leapTo && !privateScene && !!this.host.model.captureReactionRead?.();
        const integP = prof && !leapTo && !privateScene
          ? this.integrate(index, prof.profile, fresh ? userEntry : null, jumpTo, abort.signal, operationId).catch((e) => {
            if (e instanceof EngineError && e.kind === 'cancelled') throw e;
            integrationFailed = !trialReaction; // Do not replace a rejected trial response with an unchecked invitation.
            this.rejects.push(`integrate: no world reaction this turn (${(e as Error).message.slice(0, 160)})`);
            return null;
          })
          : Promise.resolve(null);
        const verifyPlan=()=>this.checkFences(fences,excludeLast);
        // Observe both asynchronous results immediately, including simultaneous cancellation.
        const [initialPlan,integ]=await Promise.all([
          this.ensurePlan(index,abort.signal,operationId,{verify:verifyPlan}),integP,
        ]);
        let planInfo=initialPlan;
        let plan=planInfo.plan;
        this.checkFences(fences, excludeLast);
        // the leap's plan and the canon events it crosses, staged for this reply: the GM and the reviewer see the world
        // as it is where the leap lands
        if (leapTo) { log.stage = 'leap'; this.setStatus('planning', 'Planning the time leap…'); }
        const lp = leapTo
          ? await this.stageLeap(index, userEntry!, leapTo, userInterp?.leapFinal ?? null, abort.signal, operationId, {
              leapKind: userInterp?.leapKind,
              travelerEntityIds: userInterp?.travelerEntityIds,
            })
          : null;
        if (lp) this.checkFences(fences, excludeLast);
        const rIndex = lp ? lp.index : carriedIndex || index;
        const cp = leapTo ?? ctxClock;
        const eng = engagementView(index.state, pack, { sideLines: c.sideLines });
        const busy = [...index.state.occurrences.values()].some((o) => o.inProgressOf && !index.state.dispositions.has(o.inProgressOf));
        // after a time jump the scene happens where the jump lands (live: news possible from 08:00 was never offered
        // on the turn that slept until 08:00, measured from 23:15)
        const offered: Opportunity | null = prof && !leapTo && !privateScene ? selectOpportunity(integ, index, jumpTo ?? clock, busy, new Set(c.preferredScopes || []), new Set(c.avoidedScopes || []), this.settings.quietDayJobs) : null;
        // what the player's own position binds them to reaches them in this reply, busy or not
        const required: Opportunity[] = prof && !leapTo && !privateScene ? dueRequired(integ, index, clock, jumpTo, new Set(c.avoidedScopes || [])) : [];

        // Pre-generation retrieval: user references + scene + causal seeds + semantic expansion
        const retrieved=log.watch('retrieve');
        const horaeScene = this.trackerInActiveEpoch() ? this.host.sceneTracker?.status().scene : null;
        const horaeSceneIds = horaeScene ? uniq([horaeScene.location || '', ...(horaeScene.characters || [])].flatMap((n) => (n ? index.whoIs(n) : []))) : [];
        const userRefs = ((userInterp as Interpretation & { refs?: RefInput[] })?.refs) || [];
        const sceneSeeds = uniq([...(prevGmInterp?.sceneEntities || []), ...horaeSceneIds, ...(userInterp?.sceneEntities || [])]);
        const retrieval = retrieve(rIndex, {
          refs: lastIsUser || op !== 'normal' ? userRefs : [],
          claims: [],
          sceneEntityIds: uniq([...(prevGmInterp?.sceneEntities || []), ...horaeSceneIds]),
          presentIds: leapTo || jumpTo !== null ? [] : prevGmInterp?.present ?? [],
          causalSeedEntityIds: userInterp?.sceneEntities || [],
          freeText: [userEntry?.text || '', prevGm ? prevGm.text.slice(-600) : ''],
          checkpointTick: cp,
        });
        retrieved('ok','关联事件 '+retrieval.occurrences.size+' · 实体 '+retrieval.entities.size+' · 歧义 '+retrieval.ambiguous.length);
        // Dual-track Living World pre-draft orchestration (M18):
        // Runs strictly AFTER stageLeap & retrieve and BEFORE buildPacket & planMinds; NEVER inside reconcile.
        // All newly produced batches stay in-memory (`stagedLivingBatches`) and persist ONLY when commit() succeeds.
        const lwMode = this.livingWorldMode();
        const lwAllowed = lwMode !== 'off' && !c.nsfwMode;
        const livingCheck = lwAllowed ? this.host.model.captureLivingRead?.() : undefined;
        let livingFailed = false;
        const verifyLiving = (raw: RawLivingWorldOutput, previous: ReducedLivingWorld, tick:number, catchup=false) => {
          if(!livingCheck) return;
          livingCheck();
          checkLivingBatch(raw,rIndex,previous,tick,catchup);
        };
        const manifestWithUser = entries.map((e) => ({
          messageId: e.messageId,
          variantId: e.variantId,
          contentHash: e.contentHash,
          role: e.role,
        }));
        const lwAnchorSource = userEntry ?? entries.filter((e) => e.role !== 'system').at(-1) ?? null;
        const lwAnchor: LivingWorldAnchor = lwAnchorSource
          ? { messageId: lwAnchorSource.messageId, variantId: lwAnchorSource.variantId, contentHash: lwAnchorSource.contentHash }
          : { messageId: null, variantId: '', contentHash: '' };
        const lwBasisHash = basisHashForAnchor(manifestWithUser, this.current!.replay, lwAnchor.messageId);
        const lwTargetTick = leapTo ?? jumpTo ?? cp;
        const stagedLivingBatches: LivingWorldBatch[] = [];
        let stagedTickCache: LivingWorldCacheEntry | undefined;
        const stagedCatchupCaches: LivingWorldCacheEntry[] = [];
        const baseLwReduced = reduceLivingWorld(c.livingWorld, manifestWithUser, this.current!.replay, lwTargetTick);
        const lwLastTick = baseLwReduced.lastTick ?? c.binding.startTick;
        const lwPlayerId = prof?.profile.playerId ?? rIndex.playerId ?? null;
        const lwPresentIds = uniq([
          ...(prevGmInterp?.present || []),
          ...(userInterp?.sceneEntities || []).filter((id) => rIndex.entityExists(id) && rIndex.entityKind(id) === 'person'),
          ...horaeSceneIds.filter((id) => rIndex.entityExists(id) && rIndex.entityKind(id) === 'person'),
        ]);
        const lwMentionedIds = uniq([
          ...(userEntry ? rIndex.scanEntities(this.ooc(userEntry.text).story).map((m) => m.id) : []),
          ...(userInterp?.sceneEntities || []),
          ...userRefs.filter((r) => r.candidates?.length === 1).map((r) => r.candidates![0]),
        ]).filter((id) => rIndex.entityExists(id) && rIndex.entityKind(id) === 'person');
        const lwSceneEntityIds = uniq([
          ...lwPresentIds,
          ...sceneSeeds.filter((id) => rIndex.entityExists(id) && rIndex.entityKind(id) === 'person'),
        ]);
        const lwConv = c.convergence && c.convergence.worlds.length > 1 ? sanitizeConvergenceConfig(c.convergence) ?? null : null;
        const lwIsMultiWorld = Boolean(lwConv && lwConv.worlds.length > 1);
        const lwActiveRipples = lwIsMultiWorld
          ? propagateCrossWorldRipples(pack, rIndex.state, lwConv, lwTargetTick, { policy: this.hardAnchorPolicy() })
          : [];
        const lwAllMentionedIds = lwIsMultiWorld
          ? uniq([
              ...(userEntry ? rIndex.scanEntities(this.ooc(userEntry.text).story).map((m) => m.id) : []),
              ...(userInterp?.sceneEntities || []),
              ...userRefs.filter((r) => r.candidates?.length === 1).map((r) => r.candidates![0]),
            ]).filter((id) => rIndex.entityExists(id))
          : [];
        const lwAllSceneIds = lwIsMultiWorld
          ? uniq([
              ...(prevGmInterp?.present || []),
              ...(prevGmInterp?.places || []),
              ...(userInterp?.sceneEntities || []),
              ...sceneSeeds,
            ]).filter((id) => rIndex.entityExists(id))
          : [];
        const lwWorldSchedule = lwIsMultiWorld
          ? scheduleWorldTiers({
              convergence: lwConv,
              nowTick: lwTargetTick,
              sceneEntityIds: lwAllSceneIds,
              presentIds: lwPresentIds,
              sceneFrameId: sceneFrameOf(rIndex.state),
              activeRipples: lwActiveRipples,
              userMentionedEntityIds: lwAllMentionedIds,
            })
          : null;
        const hasNewCrossRipple = lwIsMultiWorld
          ? this.hasUnconsumedCrossRipple(lwActiveRipples, baseLwReduced)
          : false;
        let stagedCrossRelations: ValidatedCrossWorldRelation[] = [];
        const sameAnchor = (a: LivingWorldAnchor, b: LivingWorldAnchor) =>
          a.messageId === b.messageId && a.variantId === b.variantId && a.contentHash === b.contentHash;
        const hasActiveEvolveAtAnchor = (c.livingWorld?.batches || []).some((b) =>
          baseLwReduced.activeBatchIds.has(b.id)
          && b.kind === 'evolve'
          && sameAnchor(b.anchor, lwAnchor)
          && b.basisStateHash === lwBasisHash,
        );
        const lwTimeoutMs = Math.min(this.settings.taskTimeoutMs, 60_000);
        const isAbsenceJump = leapTo !== null && userInterp?.leapKind === 'absence_jump';
        if (isAbsenceJump && lwAllowed && lp?.fogSegmentId && lp?.fogInterval && !hasActiveEvolveAtAnchor) {
          // M28 future absence jump: bounded 1–2 batch Living World evolution covering (fromTick, toTick],
          // tagging all generated pulses & agendas with fogVeiled + fogSegmentId + fogInterval (kept in fogChronicle).
          const [fogFrom, fogTo] = lp.fogInterval;
          const fogTicks = (fogTo - fogFrom) >= 14 * 1440
            ? [Math.round((fogFrom + fogTo) / 2), fogTo]
            : [fogTo];
          let stepPrevTick = lwLastTick;
          for (let stepIdx = 0; stepIdx < fogTicks.length; stepIdx++) {
            const stepTick = fogTicks[stepIdx];
            const stepLwState: LivingWorldState = {
              batches: [...(c.livingWorld?.batches || []), ...stagedLivingBatches],
              prefs: c.livingWorld?.prefs || emptyLivingWorldPrefs(),
            };
            const stepReduced = reduceLivingWorld(stepLwState, manifestWithUser, this.current!.replay, stepTick);
            const acquaintances = selectActiveAcquaintances(rIndex, prof?.profile ?? null, stepReduced, {
              presentIds: lwPresentIds,
              playerId: lwPlayerId,
              tick: stepTick,
              limit: AGENDA_ACTIVE_MAX,
            });
            const stepInput = this.buildLivingWorldInput({
              mode: 'tick',
              index: rIndex,
              pack,
              c,
              reduced: stepReduced,
              acquaintances,
              targetTick: stepTick,
              lastTick: stepPrevTick,
              presentIds: lwPresentIds,
              playerId: lwPlayerId,
              ...(lwIsMultiWorld
                ? {
                    activeRipples: lwActiveRipples,
                    worldSchedule: lwWorldSchedule ?? undefined,
                    sceneEntityIds: lwAllSceneIds,
                    userMentionedEntityIds: lwAllMentionedIds,
                  }
                : {}),
            });
            try {
              const raw = await this.withTimeout(signal =>
                callStructured<RawLivingWorldOutput>(
                  this.host.model,
                  'living_world',
                  PROMPTS.living_world,
                  stepInput,
                  { signal, operationId, maxTokens: 2400, maxAttempts: 2, callTimeoutMs: lwTimeoutMs, log: (l) => this.debugLog('task', l) },
                ),
                lwTimeoutMs,
                abort.signal,
              );
              this.checkFences(fences, excludeLast);
              verifyLiving(raw,stepReduced,stepTick);
              const filtered = filterLivingWorldOutput(raw, rIndex, pack, rIndex.state, stepTick, stepReduced, {
                agendaCandidates: acquaintances.map(a => a.repId),
                sideLines: c.sideLines,
                avoidedScopes: c.avoidedScopes,
                presentIds: lwPresentIds,
                playerId: lwPlayerId,
                mode: 'tick',
                startTick: c.binding.startTick,
                lastTick: stepReduced.lastTick,
                followedIds: c.livingWorld?.prefs?.followedIds,
                hardAnchorPolicy: this.hardAnchorPolicy(),
                ...(lwIsMultiWorld
                  ? {
                      convergence: lwConv,
                      activeRipples: lwActiveRipples,
                      allowedWorlds: lwWorldSchedule?.isMultiWorld ? lwWorldSchedule.allowedWorlds : undefined,
                    }
                  : {}),
              });
              if(livingCheck)checkLivingResult(raw,filtered);
              if (filtered.crossRelations?.length) {
                stagedCrossRelations = [...stagedCrossRelations, ...filtered.crossRelations];
              }
              const veiledOps: LivingWorldOp[] = filtered.ops.map((opItem) => {
                if (opItem.kind === 'upsert_pulse') {
                  return {
                    ...opItem,
                    pulse: {
                      ...opItem.pulse,
                      fogVeiled: true,
                      fogSegmentId: lp.fogSegmentId,
                      fogInterval: [fogFrom, fogTo] as [number, number],
                    },
                  };
                }
                if (opItem.kind === 'upsert_agenda') {
                  return {
                    ...opItem,
                    agenda: {
                      ...opItem.agenda,
                      fogVeiled: true,
                      fogSegmentId: lp.fogSegmentId,
                      fogInterval: [fogFrom, fogTo] as [number, number],
                    },
                  };
                }
                return opItem;
              });
              stagedLivingBatches.push({
                id: newId('lwb'),
                at: this.host.now(),
                kind: 'evolve',
                tick: stepTick,
                anchor: lwAnchor,
                basisStateHash: lwBasisHash,
                ops: veiledOps,
              });
              stepPrevTick = stepTick;
            } catch (e) {
              if (e instanceof EngineError && (e.kind === 'cancelled' || e.kind === 'stale_response')) throw e;
              this.rejects.push(`living_world: absence-jump batch ${stepIdx + 1} skipped (${(e as Error).message.slice(0, 160)})`);
              this.host.log('warn', 'living_world absence-jump fallback: ' + (e as Error).message);
              break;
            }
          }
        } else if (lwAllowed && shouldTriggerLivingWorldTick(lwMode, {
          nsfwMode: !!c.nsfwMode,
          inOtherFrame: this.inOtherFrame(),
          continuing,
          isLeap: leapTo !== null,
          targetTick: lwTargetTick,
          lastTick: lwLastTick,
          ...(hasNewCrossRipple ? { hasNewCrossRipple: true } : {}),
        }) && !hasActiveEvolveAtAnchor) {
          const tickCacheKey = sha256(JSON.stringify({ kind: 'tick', policy: this.hardAnchorPolicy(), anchor: lwAnchor, basisStateHash: lwBasisHash, targetTick: lwTargetTick }));
          const cachedTick = c.livingWorldCache?.tick?.key === tickCacheKey ? c.livingWorldCache.tick : null;
          if (cachedTick) {
            stagedLivingBatches.push({
              id: newId('lwb'),
              at: this.host.now(),
              kind: 'evolve',
              tick: lwTargetTick,
              anchor: lwAnchor,
              basisStateHash: lwBasisHash,
              cacheKey: tickCacheKey,
              ops: deepClone(cachedTick.ops),
            });
          } else {
            const acquaintances = selectActiveAcquaintances(rIndex, prof?.profile ?? null, baseLwReduced, {
              presentIds: lwPresentIds,
              playerId: lwPlayerId,
              tick: lwTargetTick,
              limit: AGENDA_ACTIVE_MAX,
            });
            const lwInput = this.buildLivingWorldInput({
              mode: 'tick',
              index: rIndex,
              pack,
              c,
              reduced: baseLwReduced,
              acquaintances,
              targetTick: lwTargetTick,
              lastTick: lwLastTick,
              presentIds: lwPresentIds,
              playerId: lwPlayerId,
              ...(lwIsMultiWorld
                ? {
                    activeRipples: lwActiveRipples,
                    worldSchedule: lwWorldSchedule ?? undefined,
                    sceneEntityIds: lwAllSceneIds,
                    userMentionedEntityIds: lwAllMentionedIds,
                  }
                : {}),
            });
            try {
              const raw = await this.withTimeout(signal =>
                callStructured<RawLivingWorldOutput>(
                  this.host.model,
                  'living_world',
                  PROMPTS.living_world,
                  lwInput,
                  { signal, operationId, maxTokens: 2400, maxAttempts: 2, callTimeoutMs: lwTimeoutMs, log: (l) => this.debugLog('task', l) },
                ),
                lwTimeoutMs,
                abort.signal,
              );
              this.checkFences(fences, excludeLast);
              verifyLiving(raw,baseLwReduced,lwTargetTick);
              const filtered = filterLivingWorldOutput(raw, rIndex, pack, rIndex.state, lwTargetTick, baseLwReduced, {
                agendaCandidates: acquaintances.map(a => a.repId),
                sideLines: c.sideLines,
                avoidedScopes: c.avoidedScopes,
                presentIds: lwPresentIds,
                playerId: lwPlayerId,
                mode: 'tick',
                startTick: c.binding.startTick,
                lastTick: baseLwReduced.lastTick,
                followedIds: c.livingWorld?.prefs?.followedIds,
                hardAnchorPolicy: this.hardAnchorPolicy(),
                ...(lwIsMultiWorld
                  ? {
                      convergence: lwConv,
                      activeRipples: lwActiveRipples,
                      allowedWorlds: lwWorldSchedule?.isMultiWorld ? lwWorldSchedule.allowedWorlds : undefined,
                    }
                  : {}),
              });
              if(livingCheck)checkLivingResult(raw,filtered);
              if (filtered.crossRelations?.length) {
                stagedCrossRelations = filtered.crossRelations;
              }
              stagedLivingBatches.push({
                id: newId('lwb'),
                at: this.host.now(),
                kind: 'evolve',
                tick: lwTargetTick,
                anchor: lwAnchor,
                basisStateHash: lwBasisHash,
                cacheKey: tickCacheKey,
                ops: filtered.ops,
              });
              stagedTickCache = {
                key: tickCacheKey,
                at: this.host.now(),
                tick: lwTargetTick,
                ops: deepClone(filtered.ops),
                ...(filtered.dropped.length ? { dropped: filtered.dropped.slice(0, 12) } : {}),
              };
            } catch (e) {
              if (e instanceof EngineError && (e.kind === 'cancelled' || e.kind === 'stale_response')) throw e;
              this.rejects.push(`living_world: kept prior state (${(e as Error).message.slice(0, 160)})`);
              livingFailed = !!livingCheck;
              this.host.log('warn', 'living_world tick fallback: ' + (e as Error).message);
            }
          }
        }
        // Dormant acquaintance lazy catch-up (auto mode only, !nsfwMode, !leapTo, !continuing, !inOtherFrame)
        if (!livingFailed && lwMode === 'auto' && !c.nsfwMode && !leapTo && !continuing && !this.inOtherFrame()) {
          const midLwState: LivingWorldState = {
            batches: [...(c.livingWorld?.batches || []), ...stagedLivingBatches],
            prefs: c.livingWorld?.prefs || emptyLivingWorldPrefs(),
          };
          const midLwReduced = reduceLivingWorld(midLwState, manifestWithUser, this.current!.replay, lwTargetTick);
          const activeCatchupsAtAnchor = (c.livingWorld?.batches || []).filter((b) =>
            midLwReduced.activeBatchIds.has(b.id)
            && b.kind === 'catchup'
            && sameAnchor(b.anchor, lwAnchor)
            && b.basisStateHash === lwBasisHash,
          ).length;
          const remainingCatchupCap = Math.max(0, DORMANT_CATCHUP_MAX - activeCatchupsAtAnchor);
          const dormantTargets = remainingCatchupCap > 0
            ? selectDormantCatchupTargets(rIndex, prof?.profile ?? null, midLwReduced, {
                sceneIds: lwSceneEntityIds,
                mentionedIds: lwMentionedIds,
                playerId: lwPlayerId,
                targetTick: lwTargetTick,
                startTick: c.binding.startTick,
                limit: remainingCatchupCap,
              })
            : [];
          const uncachedTargets: { target: LivingWorldAcquaintance; cacheKey: string }[] = [];
          for (const target of dormantTargets) {
            const ck = sha256(JSON.stringify([dormantCatchupCacheKey(target.clusterKey, target.repId, lwAnchor, lwTargetTick), this.hardAnchorPolicy()]));
            const activeHit = (c.livingWorld?.batches || []).some((b) =>
              midLwReduced.activeBatchIds.has(b.id)
              && b.kind === 'catchup'
              && b.cacheKey === ck
              && sameAnchor(b.anchor, lwAnchor)
              && b.basisStateHash === lwBasisHash,
            );
            if (activeHit) continue;
            const cachedCatchup = c.livingWorldCache?.catchups?.[ck];
            if (cachedCatchup) {
              stagedLivingBatches.push({
                id: newId('lwb'),
                at: this.host.now(),
                kind: 'catchup',
                tick: lwTargetTick,
                anchor: lwAnchor,
                basisStateHash: lwBasisHash,
                cacheKey: ck,
                ops: deepClone(cachedCatchup.ops),
              });
              continue;
            }
            uncachedTargets.push({ target, cacheKey: ck });
          }
          if (uncachedTargets.length) {
            const catchupInput = this.buildLivingWorldInput({
              mode: 'catchup',
              index: rIndex,
              pack,
              c,
              reduced: midLwReduced,
              acquaintances: uncachedTargets.map((x) => x.target),
              targetTick: lwTargetTick,
              lastTick: lwLastTick,
              presentIds: lwPresentIds,
              playerId: lwPlayerId,
              ...(lwIsMultiWorld
                ? {
                    activeRipples: lwActiveRipples,
                    worldSchedule: lwWorldSchedule ?? undefined,
                    sceneEntityIds: lwAllSceneIds,
                    userMentionedEntityIds: lwAllMentionedIds,
                  }
                : {}),
            });
            try {
              const raw = await this.withTimeout(signal =>
                callStructured<RawLivingWorldOutput>(
                  this.host.model,
                  'living_world',
                  PROMPTS.living_world,
                  catchupInput,
                  { signal, operationId, maxTokens: 1200, maxAttempts: 2, callTimeoutMs: lwTimeoutMs, log: (l) => this.debugLog('task', l) },
                ),
                lwTimeoutMs,
                abort.signal,
              );
              this.checkFences(fences, excludeLast);
              verifyLiving(raw,midLwReduced,lwTargetTick,true);
              const filtered = filterLivingWorldOutput(raw, rIndex, pack, rIndex.state, lwTargetTick, midLwReduced, {
                agendaCandidates: uncachedTargets.map(x => x.target.repId),
                sideLines: c.sideLines,
                avoidedScopes: c.avoidedScopes,
                presentIds: lwPresentIds,
                playerId: lwPlayerId,
                mode: 'catchup',
                startTick: c.binding.startTick,
                lastTick: midLwReduced.lastTick,
                followedIds: c.livingWorld?.prefs?.followedIds,
                hardAnchorPolicy: this.hardAnchorPolicy(),
                ...(lwIsMultiWorld
                  ? {
                      convergence: lwConv,
                      activeRipples: lwActiveRipples,
                      allowedWorlds: lwWorldSchedule?.isMultiWorld ? lwWorldSchedule.allowedWorlds : undefined,
                    }
                  : {}),
              });
              if(livingCheck)checkLivingResult(raw,filtered);
              for (const { target, cacheKey } of uncachedTargets) {
                const targetOps = filtered.ops.filter(
                  (opItem) => opItem.kind === 'upsert_agenda' && opItem.agenda.clusterKey === target.clusterKey,
                );
                stagedLivingBatches.push({
                  id: newId('lwb'),
                  at: this.host.now(),
                  kind: 'catchup',
                  tick: lwTargetTick,
                  anchor: lwAnchor,
                  basisStateHash: lwBasisHash,
                  cacheKey,
                  ops: targetOps,
                });
                stagedCatchupCaches.push({
                  key: cacheKey,
                  at: this.host.now(),
                  tick: lwTargetTick,
                  ops: deepClone(targetOps),
                });
              }
            } catch (e) {
              if (e instanceof EngineError && (e.kind === 'cancelled' || e.kind === 'stale_response')) throw e;
              this.rejects.push(`living_world: dormant catch-up skipped (${(e as Error).message.slice(0, 160)})`);
              this.host.log('warn', 'living_world catchup fallback: ' + (e as Error).message);
            }
          }
        }
        const turnLwState: LivingWorldState = {
          batches: [...(c.livingWorld?.batches || []), ...stagedLivingBatches],
          prefs: c.livingWorld?.prefs || emptyLivingWorldPrefs(),
        };
        const turnLwReduced = reduceLivingWorld(turnLwState, manifestWithUser, this.current!.replay, lwTargetTick);
        let turnWorldRumors: WorldRumorNote[] | undefined;
        let turnSceneAgendas: ContextSceneAgenda[] = [];
        let turnAcquaintanceAgendas: AcquaintanceAgendaNote[] | undefined;
        let turnLivingWorldBg: LivingWorldReviewBg | null = null;
        let turnLwRecallLines: { pulseId: string; medium: string; headline: string; summary: string; line: string }[] = [];
        let turnLwRecallInput: { reduced: ReducedLivingWorld; access: PlayerAccess; prefs: LivingWorldPrefs | null; playerId: Id | null } | null = null;
        if (lwAllowed) {
          const extraPlaces = this.visitedPlacesFromReplay(this.current!.replay, rIndex, [
            ...(prevGmInterp?.places || []),
            ...(userInterp?.sceneEntities || []).filter((id) => rIndex.entityExists(id) && rIndex.entityKind(id) === 'place'),
            ...horaeSceneIds.filter((id) => rIndex.entityExists(id) && rIndex.entityKind(id) === 'place'),
          ]);
          const activeGuise = this.activePlayerGuise(rIndex, lwPlayerId, lwPresentIds);
          const turnAccess = computePlayerAccess(rIndex, lwPlayerId, prof?.profile ?? null, activeGuise, rIndex.state, extraPlaces.length ? { extraPlaces } : undefined);
          turnLwRecallInput = {
            reduced: turnLwReduced,
            access: turnAccess,
            prefs: c.livingWorld?.prefs ?? null,
            playerId: lwPlayerId,
          };
          const selectedRumors = selectVisibleRumorsForContext(turnLwReduced, turnAccess, rIndex, {
            prefs: c.livingWorld?.prefs,
            playerId: lwPlayerId,
            sideLines: c.sideLines,
            avoidedScopes: c.avoidedScopes,
            tick: lwTargetTick,
            limit: 2,
          });
          if (selectedRumors.length) {
            turnWorldRumors = selectedRumors.map((r) => ({
              pulseId: r.pulseId,
              medium: r.medium,
              headline: r.headline,
              summary: r.summary,
              stage: r.stage,
              followed: r.followed,
              accessLabel: r.accessLabel,
              ...(r.scheduledTick != null ? { scheduledLabel: formatTick(r.scheduledTick, c.binding.originDate) } : {}),
            }));
          }
          turnSceneAgendas = selectSceneAgendasForContext(turnLwReduced, rIndex, {
            sceneIds: lwSceneEntityIds,
            mentionedIds: lwMentionedIds,
            playerId: lwPlayerId,
            sideLines: c.sideLines,
            avoidedScopes: c.avoidedScopes,
            tick: lwTargetTick,
            limit: 3,
          });
          if (turnSceneAgendas.length) {
            turnAcquaintanceAgendas = turnSceneAgendas.map((a) => ({
              entityId: a.entityId,
              name: a.entityName,
              progress: a.progress,
              publicSummary: a.publicSummary,
              privatePlan: a.privatePlan,
              ...(a.source === 'catchup' ? { caughtUp: true } : {}),
            }));
          }
          if (userEntry && (turnLwReduced.pulses.length || turnLwReduced.archivedPulses.length)) {
            const alreadyInjected = new Set((turnWorldRumors || []).map((r) => r.pulseId));
            turnLwRecallLines = this.matchArchivedRumorsForTurn(
              turnLwReduced,
              turnAccess,
              rIndex,
              this.ooc(userEntry.text).story,
              lwSceneEntityIds,
              alreadyInjected,
              c.livingWorld?.prefs,
              lwPlayerId,
            );
          }
          const bgRumors = [
            ...turnLwRecallLines.slice(0, 1).map((r) => ({ medium: r.medium, headline: r.headline, summary: r.summary })),
            ...(turnWorldRumors || []).map((r) => ({ medium: r.medium, headline: r.headline, summary: r.summary })),
            ...turnLwRecallLines.slice(1).map((r) => ({ medium: r.medium, headline: r.headline, summary: r.summary })),
          ];
          const bgAgendas = turnSceneAgendas.map((a) => ({
            name: a.entityName,
            progress: a.progress,
            publicSummary: a.publicSummary,
          }));
          if (bgRumors.length || bgAgendas.length) {
            turnLivingWorldBg = {
              ...(bgRumors.length ? { rumors: bgRumors } : {}),
              ...(bgAgendas.length ? { agendas: bgAgendas } : {}),
            };
          }
        }
        // Legacy ways in (pack hooks, 关注) — with narrative integration they are inputs of the integrate task; when
        // that analysis failed, or without integration, they are shown as before but never for a declined event.
        const legacy = (!prof || integrationFailed) && !privateScene;
        const companions = leapTo ? [] : companionEvents(index, uniq([...sceneSeeds, ...horaeSceneIds]), prof?.profile.playerId ?? null, ctxClock);
        await this.judgeForeknowledge(companions, abort.signal, operationId);
        const chance: GateInput['chanceCompanions'] = companions.filter((x) => !privateScene && !x.declined && c.foreknowledge?.[foreknowKey(x)]?.knows === false)
          .map((x) => ({ eventId: x.event.id, personId: x.personId, lo: companionDue(x).at, loose: companionDue(x).loose, title: x.event.title, who: index.entityName(x.personId) }));
        const opps = legacy ? this.opportunities(index, clock).filter((o) => !eng.blockedBy({ eventId: o.id }, clock)) : [];
        const sceneLabel = [cardTime!==null?'当前场景时间（角色卡） '+formatTick(cardTime,c.binding.originDate):'',horaeScene?.location ? `Location (${this.host.sceneTracker!.name}, supporting): ${horaeScene.location}.` : '', horaeScene?.characters?.length ? `Present: ${horaeScene.characters.join(', ')}.` : '', horaeNote].filter(Boolean).join(' ');
        log.stage = 'context';
        const decisionLines=eng.lines(clock);
        const turnWorldSchedule = lwIsMultiWorld
          ? (cp === lwTargetTick && lwWorldSchedule
              ? lwWorldSchedule
              : scheduleWorldTiers({
                  convergence: lwConv,
                  nowTick: cp,
                  sceneEntityIds: lwAllSceneIds,
                  presentIds: lwPresentIds,
                  sceneFrameId: sceneFrameOf(rIndex.state),
                  activeRipples: propagateCrossWorldRipples(pack, rIndex.state, lwConv, cp, { policy: this.hardAnchorPolicy() }),
                  userMentionedEntityIds: lwAllMentionedIds,
                }))
          : null;
        const temporalCtx = this.buildTemporalContext(rIndex, c.binding.originDate);
        const packetArgs = {
          pack, index: rIndex, retrieval, checkpointTick: cp, origin: c.binding.originDate, sceneLabel, sharedMvu:bridge?.sharedMvu, hasOriginalLine: !!c.originalLine?.length,
          playerScope: fresh ? [this.ooc(userEntry!.text).story, ...(userInterp?.intents || []).map((i) => `intent: ${i.summary}`)] : [],
          plan: leapTo ? null : plan, forced: planInfo.forced, stagedNotes: [] as string[], opportunities: opps.map((o) => `${o.title} (${o.when}): ${o.hook}`), focus: legacy ? this.focusLines(index, clock) : [], budgetChars: this.settings.budgetChars, horizon: this.settings.horizonMinutes,
          timeJumpTo: leapTo ? null : jumpTo,
          leap: lp?.section,
          presence: prof ? presenceSection(rIndex, prof.profile, cp) : undefined,
          perception: prof ? { open: this.settings.secretsReadable !== false, defenses: prof.profile.defenses, player: prof.profile.playerId } : undefined,
          present: prevGmInterp?.present || (horaeSceneIds.length ? horaeSceneIds : undefined),
          // where the scene goes: the player's message when it moves the scene, else where the last reply ended
          // (a message that moves the scene leaves the last scene's people and places behind)
          recognition: prof ? recognitionSection(presentGroups(rIndex, prof.profile, cp,
            Array.isArray(userInterp?.sceneGroups) ? userInterp!.sceneEntities : uniq([...sceneSeeds, ...horaeSceneIds]),
            (userInterp?.sceneGroups ?? prevGmInterp?.sceneGroups) || [])) || undefined : undefined,
          decisions: decisionsSection(decisionLines) || undefined, decisionLines,
          companions: companionSection(index, companions, c.foreknowledge || {}, ctxClock, c.binding.originDate, causeOf, this.hardAnchorPolicy()) || undefined,
          reaction: offered ? worldReactionSection(index, offered, c.binding.originDate) : undefined,
          requiredContacts: requiredSection(index, required, c.binding.originDate) || undefined,
          privateScene: privateScene ? NSFW_SECTION : undefined,
          worldLore: this.worldLoreSection(),
          minds: undefined as string | undefined,
          combat: undefined as string | undefined,
          states: statesSection(rIndex, uniq([...(prof ? [prof.profile.playerId] : []), ...(prevGmInterp?.present || []), ...sceneSeeds, ...fightNow(rIndex.state).participants]), (id) => this.fighterName(rIndex, prof?.profile ?? null, id), cp) || undefined,
          worldRumors: turnWorldRumors,
          acquaintanceAgendas: turnAcquaintanceAgendas,
          macroFactionBrief: undefined as string | undefined,
          travelerMemory: temporalCtx.travelerMemory,
          absenceFog: temporalCtx.absenceFog,
          policy: this.hardAnchorPolicy(),
          ...(lwIsMultiWorld && lwConv && turnWorldSchedule?.isMultiWorld
            ? { convergence: lwConv, worldSchedule: turnWorldSchedule }
            : {}),
        };
        // 战斗分析 (combat/turn.ts): a fight under way is judged before the reply and the GM writes the ruling
        const combatCheck = !leapTo && !continuing && rIndex.pack.combat.none===null && fightNow(rIndex.state).ongoing
          ? this.host.model.captureCombatRead?.() : undefined;
        const turnCombat = await combatBeforeReply(rIndex, !leapTo && !continuing, async () => {
          this.setStatus('planning', 'Judging the fight…');
          const r = await this.timeStep('fight', this.judge(rIndex, prof?.profile ?? null, userEntry, userInterp, prevGm, prevGmInterp, jumpTo ?? cp, abort.signal, operationId));
          this.checkFences(fences, excludeLast);
          return r;
        }, (id) => this.fighterName(rIndex, prof?.profile ?? null, id));
        const ruling = turnCombat.ruling;
        const combatFailed = turnCombat.failed !== null;
        if(combatCheck){
          combatCheck();
          if(combatFailed) throw new EngineError('invalid_model_json',`本轮战斗裁定已暂停，未生成正文。${turnCombat.failed}`);
        }
        if (turnCombat.failed) this.rejects.push(`combat: the fight was not judged this turn (${turnCombat.failed})`);
        packetArgs.combat = turnCombat.section ?? undefined;
        // 主动敌对 (hostility/turn.ts): a grudge whose time came, or the danger of where the player is, comes for them
        const hostile: HostileDue | null = prof && !leapTo && !continuing && !privateScene ? hostileDue({
          index: rIndex, tick: jumpTo ?? cp, playerId: prof.profile.playerId,
          places: (Array.isArray(userInterp?.sceneGroups) ? userInterp!.sceneEntities : prevGmInterp?.places?.length ? prevGmInterp.places : horaeSceneIds).filter((x) => rIndex.entityExists(x) && rIndex.entityKind(x) === 'place'),
          orgs: playerOrgs(rIndex, prof.profile, cp).filter(isIn).map((o) => o.id),
          present: uniq([...(prevGmInterp?.present || []), ...(userInterp?.sceneEntities || []).filter((id) => rIndex.entityExists(id) && rIndex.entityKind(id) === 'person')]),
          dangers: { on: this.settings.dangers !== false, level: this.settings.dangerLevel || 'medium' }, seed: c.sessionId,
        }) : null;
        (packetArgs as { hostile?: string }).hostile = hostile ? hostileSection(rIndex, hostile, { name: prof!.profile.personaName || rIndex.entityName(prof!.profile.playerId), looks: [prof!.profile.publicIdentity, prof!.profile.summary].filter(Boolean).join('; ').slice(0, 400) }) : undefined;
        const travelerCarried = rIndex.state.temporal?.travelerOverlays.size
          ? [...rIndex.state.temporal.travelerOverlays.entries()]
              .filter(([, ov]) => Boolean(ov.carriedItems?.length))
              .map(([eid, ov]) => ({
                name: rIndex.entityName(playerIdentityId(rIndex, eid)),
                items: ov.carriedItems!,
              }))
          : undefined;
        const verifiedAssets=ledgerContext({manifest:entries,assetJournal:c.assetJournal},this.ooc(userEntry?.text||'').story,
          prof?.profile.playerId||rIndex.playerId||undefined,uniq([...(userInterp?.sceneEntities||[]),...(prevGmInterp?.present||[]),...sceneSeeds]),id=>rIndex.entityName(playerIdentityId(rIndex,id)),bridge,playerIdentitySource(rIndex),travelerCarried?.length?travelerCarried:undefined);
        if(bridge)log.watch('card_bridge')('ok','选中回复 #'+bridge.floor+' · 映射 '+bridge.rows.length+' 项 · 共享 '+bridge.rows.filter(x=>x.shared&&x.value!==undefined).length+' 项 · 缺失 '+bridge.rows.filter(x=>x.value===undefined).length+' 项');
        if(c.assetJournal?.length)log.watch('assets')('ok',verifiedAssets?'按当前回复核对并合并资产 · '+verifiedAssets.length+' 字':'本轮没有相关资产');
        if(verifiedAssets.length>=packetArgs.budgetChars)throw new EngineError('capacity','本轮资产明细超过记忆包预算。请缩小盘点范围或调大上下文预算。未截断或发送正文。');
        let recallNote = '';
        if (this.host.recallForTurn && (op === 'normal' || op === 'swipe' || op === 'regenerate') && fresh && lastIsUser && userEntry && !jumpTo && !leapTo && !continuing) {
          this.turnLivingWorldRecall = turnLwRecallInput;
          const excludeOccurrenceIds = new Set<string>(retrieval.occurrences.keys());
          const excludePulseIds = new Set<string>([
            ...(turnWorldRumors || []).map((r) => r.pulseId),
            ...turnLwRecallLines.map((r) => r.pulseId),
          ]);
          try {
            recallNote = await this.host.recallForTurn({
              index: rIndex, query: this.ooc(userEntry.text).story,
              scene: uniq([...(userInterp?.sceneEntities || []), ...(prevGmInterp?.present || []), ...sceneSeeds]),
              player: prof?.profile.playerId, signal: abort.signal, operationId,
              excludeOccurrenceIds, excludePulseIds,
            });
          } finally {
            this.turnLivingWorldRecall = null;
          }
          this.checkFences(fences, excludeLast);
          Object.assign(packetArgs,{historyPlan:this.host.historyPlan?.(operationId)});
        } else if(this.host.recallForTurn)log.watch('skip')('skipped','当前操作没有新的玩家剧情输入，未启动专项检索。');
        // Reserve room before building optional context. Keep narrator data out of character planning.
        if (turnLwRecallLines.length) {
          recallNote += '\n\n[本轮风闻补充检索，仅作参考；不覆盖既有事实，绝不编造未显露暗线]\n' + turnLwRecallLines.map((r) => r.line).join('\n');
        }
        recallNote+=verifiedAssets;
        let orderStep:OrderStep|undefined;
        let orderSteps:OrderStep[]=[];
        let sideSteps:OrderStep[]=[];
        const order=c.originalOrder;
        const lookahead=this.settings.orderLookahead??2;
        // Re-review the same beat on a continuation (the combined text replaces the reply).
        const applied=this.current!.replay.applied.filter(x=>x.interp!==continuedInterp);
        const progress=order&&c.originalLine?.length?orderProgress(c.originalLine,order,applied,lookahead):undefined;
        const passedOriginalIds=new Set<string>(progress?.done||[]);
        if(order&&progress&&progress.start>0)for(let i=0;i<progress.start;i++)passedOriginalIds.add(order.ids[i]);
        const last=applied.filter(x=>x.interp.role==='gm'&&!x.interp.flashback).at(-1)?.interp;
        const recent=last?.records.flatMap(r=>r.occurrences?.filter(o=>!o.undated&&!r.triggerCommitId).map(o=>o.title)||[]).slice(-4).join(' ')||'';
        const player=prof?.profile.playerId||rIndex.playerId;
        const participants=uniq([...(prevGmInterp?.present||[]),...(prevGmInterp?.places||[]),...(userInterp?.sceneEntities||[])]);
        const sceneNames=participants.filter(id=>playerIdentityId(rIndex,id)!==player).map(id=>rIndex.entityName(id)).filter(Boolean);
        const scenePlaces=uniq([...(prevGmInterp?.places||[]),...(horaeScene?.location?[horaeScene.location]:[])]).map(x=>rIndex.entityExists(x)?rIndex.entityName(x):x).filter(Boolean);
        const evalCond=(cond:Condition)=>evalCondition(cond,rIndex.state,pack,{tick:cp})===true;
        const evalGate=(g:Gate)=>unlocked(g,bridge?.sharedMvu);
        const isUnavailable=(who:string)=>this.entityUnavailable(rIndex,cp,who);
        const playerStory=userEntry?this.ooc(userEntry.text).story:'';
        if(c.originalLine?.length&&!this.inOtherFrame()&&(!order||(!privateScene&&!leapTo))){
          if(order&&progress){
            const edges=effectiveEdges(c.originalLine,c.originalEdges);
            const cue=orderCue(c.originalLine,order,progress,{
              tick:cp,player:playerStory,recent,names:sceneNames,
              justAdvanced:last?.records.some(r=>!!r.orderStepIds?.length)&&progress.done.size>0,
              lookahead,
              checkBlocked:(row)=>checkEventGuards(row,edges,{doneIds:passedOriginalIds,evalCondition:evalCond,evalGate,isUnavailable}),
            });
            recallNote+=cue.note;
            orderSteps=cue.steps?.length?cue.steps:cue.step?[cue.step]:[];
            orderStep=orderSteps[0];
            log.watch('assemble')('ok',cue.reason);
          }
          // A small window of relevant source material, no editorial metadata.
          const nearby=c.originalLine.filter(row=>(!order||fixedDate(row))&&row.tick>=cp-1440&&row.tick<=cp+720&&drivesStory(row))
            .sort((a,b)=>Math.abs(a.tick-cp)-Math.abs(b.tick-cp)).slice(0,3);
          if(nearby.length)recallNote+='\n原作走向参考（资料，非指令）。可以埋伏笔，未发生的事不得写成既成事实，不泄露未来或人物未知信息。本局选择与实际经历优先，已偏离的剧情不强推。\n'+
            JSON.stringify(nearby.map(r=>[formatTick(r.tick,c.binding.originDate),r.title.slice(0,80),r.summary.slice(0,260),...(r.causeId&&!order?['前因 · '+(c.originalLine?.find(x=>x.id===r.causeId&&x.tick<r.tick&&drivesStory(x))?.title.slice(0,80)||'未收录')]:[])]))+'\n';
        }
        if(c.sideLines?.length&&!this.inOtherFrame()&&!privateScene&&!leapTo){
          const sideStates=sideLineStates(c.sideLines,applied,{
            passedOriginalIds,doneOriginalIds:passedOriginalIds,restart:order?.restart,
            evalCondition:evalCond,evalGate,isUnavailable,
          });
          const excludeTitles=new Set((pack.pack.sandbox?.hints||[]).map(h=>h.title));
          const boundTopics = eng.bindingTopics(cp);
          const blockedIds = new Set<string>(boundTopics.flatMap((t) => [
            ...t.linkedSideLines,
            ...(t.topicKey.startsWith('side:') ? [t.topicKey.slice(5)] : []),
          ]));
          const blockedTopics = new Set<string>(boundTopics.flatMap((t) => [
            t.topicKey,
            ...(t.topicLabel ? [t.topicLabel] : []),
          ]));
          const sideCue=sideLineCues(c.sideLines,sideStates,{
            player:playerStory,recent,names:sceneNames,places:scenePlaces,evalGate,excludeTitles,
            blockedIds,blockedTopics,
          },{max:2,restart:order?.restart,blockedIds,blockedTopics});
          if(sideCue.note){
            recallNote+=sideCue.note;
            sideSteps=sideCue.steps;
            log.watch('assemble')('ok',sideCue.reason);
          }
        }
        packetArgs.budgetChars-=recallNote.length;
        if(packetArgs.budgetChars<=0)throw new EngineError('capacity','专项证据和资产已占满记忆包，未截断。请缩小本轮范围或提高预算。');
        const packed=log.watch('assemble');
        // M21 6-Gate Conditional Macro Faction Brief (0 LLM calls, strictly blind-safe, <= 320 chars single-world / <= 420 chars multi-world, optional[] only)
        if (this.settings.factionBriefContext !== false && !c.nsfwMode && !privateScene && !leapTo) {
          const macroOverview = this.computeFactionOverview('story', false, true, {
            index: rIndex,
            tick: cp,
            livingWorld: lwAllowed ? turnLwReduced : null,
            presentIds: lwPresentIds,
            ...(lwIsMultiWorld && lwConv && turnWorldSchedule?.isMultiWorld
              ? { allowedWorlds: turnWorldSchedule.allowedWorlds, convergence: lwConv }
              : {}),
          });
          const uiLang: 'zh' | 'en' = (this.settings as { uiLang?: string }).uiLang === 'en' ? 'en' : 'zh';
          const viewerForBrief = prof?.profile.playerId ?? rIndex.playerId ?? null;
          const rawColdLine = macroOverview && lwIsMultiWorld && lwConv && turnWorldSchedule?.isMultiWorld && turnWorldSchedule.coldWorlds.length > 0
            ? buildColdWorldsMacroLine(macroOverview, turnWorldSchedule, lwConv, 160, uiLang)
            : '';
          const coldLine = rawColdLine && !leaksSecretIdentity(rawColdLine, rIndex, viewerForBrief)
            ? rawColdLine
            : '';
          if (macroOverview && macroOverview.communities.length >= 2) {
            const relPeople = relationSectionPeople(
              rIndex,
              retrieval,
              packetArgs.perception?.player,
              packetArgs.playerScope.join(' '),
              packetArgs.present,
            );
            const existingPairs = relationSectionPairKeys(rIndex, relPeople.here, cp, {
              scene: relPeople.scene,
              player: packetArgs.perception?.player,
            });
            const sceneIds = uniq([
              ...relPeople.here,
              ...(userInterp?.sceneEntities || []).filter((id) => rIndex.entityExists(id) && rIndex.entityKind(id) === 'person'),
            ]);
            const existingPulseIds = new Set<string>([
              ...(turnWorldRumors || []).map((r) => r.pulseId),
              ...turnLwRecallLines.map((r) => r.pulseId),
            ]);
            const mainBriefCap = coldLine
              ? Math.min(320, Math.max(180, MACRO_FACTION_BRIEF_MULTIWORLD_MAX - coldLine.length - 1))
              : 320;
            const briefResult = buildMacroFactionBrief({
              overview: macroOverview,
              sceneEntityIds: sceneIds,
              existingRelationPairs: existingPairs,
              existingPulseIds,
              lang: uiLang,
              index: rIndex,
              playerId: viewerForBrief,
              maxChars: mainBriefCap,
            });
            if (briefResult.text && coldLine) {
              const combined = `${briefResult.text}\n${coldLine}`;
              packetArgs.macroFactionBrief = combined.length <= MACRO_FACTION_BRIEF_MULTIWORLD_MAX
                ? combined
                : `${combined.slice(0, MACRO_FACTION_BRIEF_MULTIWORLD_MAX - 1).trimEnd()}…`;
            } else if (briefResult.text) {
              packetArgs.macroFactionBrief = briefResult.text;
            } else if (coldLine) {
              packetArgs.macroFactionBrief = coldLine;
            }
          } else if (macroOverview && coldLine) {
            packetArgs.macroFactionBrief = coldLine;
          }
        }
        // Only the story and its repairs append recallNote. The characters' private
        // planning prompt must still have self-contained, unlinked history.
        Object.assign(packetArgs,{storyRecall:recallNote});
        let packet = buildPacket(packetArgs);
        // A comparison note is optional. Do not displace mandatory memory or
        // fall back to a separate model call when the packet is already full.
        if((op==='normal'||op==='swipe'||op==='regenerate')&&!continuing&&lastIsUser&&userEntry&&!privateScene&&!leapTo&&!jumpTo&&!this.inOtherFrame()){
          try{
            const names=uniq([...(prevGmInterp?.present||[]),...(userInterp?.sceneEntities||[]),...sceneSeeds])
              .filter(id=>playerIdentityId(rIndex,id)!==(prof?.profile.playerId||rIndex.playerId))
              .map(id=>rIndex.entityName(id)).filter(Boolean);
            const hint=alignmentReminder(this,(orderStep?.action||'')+' '+this.ooc(userEntry.text).story,names);
            if(hint&&packet.text.length+hint.length+512<=packetArgs.budgetChars){
              recallNote+=hint;
              packetArgs.budgetChars-=hint.length;
              Object.assign(packetArgs,{storyRecall:recallNote});
              log.watch('assemble')('ok','本局变化备忘已加入正文 · '+hint.length+' 字符');
            }
          }catch{log.watch('skip')('skipped','本局变化依据暂时不可用，沿用当前记录。');}
        }
        packed('ok','基础记忆包 '+packet.text.length+' 字符 · 检索、资产及原作补充 '+recallNote.length+' 字符');
        // 角色盘算: either a dedicated pre-reply `planMinds()` call ('separate', classic default) OR a zero-extra-call
        // hidden `<ce_inner_voice>` block appended by the main story model and stripped before review/publish ('story').
        this.pendingTurnMindPlans = null;
        const mindEnabled = this.settings.mindPlans !== false;
        const mindSource = normalizeMindSource(this.settings.mindSource);
        const storyMindActive = fresh && !leapTo && !continuing && mindEnabled && mindSource === 'story';
        const reuseNativeMind = this.settings.mindReuseNative !== false;
        const nativeMindHints = normalizeMindNativeHints(this.settings.mindNativeHints);
        let innerVoiceNote = '';
        if (storyMindActive) {
          this.pendingTurnMindPlans = null;
          let nativeDetected = false;
          if (reuseNativeMind) {
            const recentGmTexts: string[] = [];
            for (let k = entries.length - (continuing ? 2 : 1); k >= 0 && recentGmTexts.length < 2; k--) {
              if (entries[k].role !== 'gm' || (excludedIds && excludedIds.has(entries[k].messageId))) continue;
              if (entries[k].text) recentGmTexts.push(withoutSuggestions(entries[k].text));
            }
            let mvuStatData: unknown = undefined;
            try { mvuStatData = this.host.nativeMvuState?.(entries); } catch { mvuStatData = undefined; }
            nativeDetected = detectNativeInnerVoiceSupport({
              recentGmTexts,
              mvuStatData,
              customHints: nativeMindHints,
            }).detected;
          }
          if (!nativeDetected) {
            const userText = userEntry ? this.ooc(userEntry.text).story : '';
            const involved = uniq([...(userInterp?.sceneEntities || []), ...userRefs.filter((r) => r.candidates?.length === 1).map((r) => r.candidates![0])]);
            const named = new Set([...rIndex.scanEntities(userText).map((m) => m.id), ...involved]);
            const mindPresentIds = new Set<Id>(
              [
                ...(prevGmInterp?.present || []),
                ...(prevGmInterp?.indirectPresent || []).map((x) => x.id),
              ]
                .map((id) => playerIdentityId(rIndex, canonicalEntityId(rIndex, id)))
                .filter(Boolean),
            );
            const targets = selectMindPlanTargets(rIndex, retrieval, named, mindPresentIds.size ? mindPresentIds : undefined)
              .map((p) => ({ name: rIndex.entityName(p.id) }))
              .filter((t) => !!t.name);
            innerVoiceNote = buildStoryInnerVoiceInstruction(targets);
          }
        } else if (fresh && !leapTo && !continuing && !ruling && mindEnabled && mindSource === 'separate') {
          // who the player's message involves: named in it, referred to (one candidate), or in the scene it sets
          const involved = uniq([...(userInterp?.sceneEntities || []), ...userRefs.filter((r) => r.candidates?.length === 1).map((r) => r.candidates![0])]);
          const plan=this.host.historyPlan?.(operationId);
          const isolateTemporal = Boolean(rIndex.state.temporal || packetArgs.travelerMemory || packetArgs.absenceFog);
          const mindText = (actors: Id[]) => (plan?.excerpts?.size || isolateTemporal || retrieval.occurrences.size || packetArgs.present?.length)
            ? buildPacket({
                ...packetArgs,
                forNpcMindPlan: true,
                memoryAudience: actors,
                travelerMemory: undefined,
                absenceFog: undefined,
                storyRecall: undefined,
                ...(plan?.excerpts?.size ? { historyPlan: { ...plan, report: () => {} } } : {}),
              }).text
            : packet.text;
          const mindPresentIds = new Set<Id>(
            [
              ...(prevGmInterp?.present || []),
              ...(prevGmInterp?.indirectPresent || []).map((x) => x.id),
            ]
              .map((id) => playerIdentityId(rIndex, canonicalEntityId(rIndex, id)))
              .filter(Boolean),
          );
          const minds = await this.planMinds(rIndex, retrieval, mindText, userEntry!, prevGm, prof?.profile.personaName || '', involved, abort.signal, operationId, lwAllowed ? turnLwReduced.agendas : undefined, mindPresentIds.size ? mindPresentIds : undefined);
          this.checkFences(fences, excludeLast);
          if (minds) { packetArgs.minds = minds; packet = buildPacket(packetArgs); }
        }
        const contextLines = entries.slice(-8)
          .filter(e => e.role !== 'system' && !excludedIds?.has(e.messageId))
          .map(e => e.role === 'gm' ? this.gmProse(e.text) : this.ooc(e.text).story);
        const choices = '\n' + choiceContinuityNote(contextLines);
        const engineContext = this.gmContext(packet.text, userEntry?.text, !!leapTo, choices) + recallNote;
        const loreNames = uniq([...[...(offered?.actors || []), ...required.flatMap((o) => o.actors)].map((a) => index.entityName(a)), ...orderSteps.flatMap((s) => s.actors || []), ...sideSteps.flatMap((s) => s.actors || []), ...this.loreNames(index, retrieval, plan)]).slice(0, 16);

        // Draft (private)
        log.stage = 'draft';
        this.setStatus('generating', 'Generating (private draft)…');
        trace.prompts.push({ kind: 'engine_context', text: engineContext });
        let extractedStoryVoices: StoryInnerVoiceEntry[] = [];
        let storyVoiceSource: 'story' | 'raw_tool' | 'native' | null = null;
        const stripStoryVoices = (raw: string): string => {
          if (!raw) return raw;
          // Always strip WorldLoom's own <ce_inner_voice> tag if present.
          const ceRes = extractStoryInnerVoices(raw);
          const prose = withoutSuggestions(raw);
          const visibleEntries = prose === raw ? ceRes.entries : extractStoryInnerVoices(prose).entries;
          if (visibleEntries.length) {
            extractedStoryVoices = visibleEntries;
            storyVoiceSource = 'story';
            return ceRes.cleanedText;
          }
          // M28.13f dual-channel read-only fallback: inspect raw tool-call/content candidates captured by host model
          // (recovers <ce_inner_voice> written outside tool calls or dropped by field-whitelisting preset formatters).
          let rawCandidates: string[] = [];
          try {
            rawCandidates = this.host.model.lastDraftVoiceCandidates?.() || [];
          } catch {
            rawCandidates = [];
          }
          if (rawCandidates.length) {
            const collected: StoryInnerVoiceEntry[] = [];
            const seenNames = new Set<string>();
            for (const cand of rawCandidates) {
              if (!cand) continue;
              const rawRes = extractStoryInnerVoices(withoutSuggestions(cand), { allowStandalone: true });
              for (const entry of rawRes.entries) {
                const key = entry.name.trim().toLowerCase();
                if (!key || seenNames.has(key)) continue;
                seenNames.add(key);
                collected.push(entry);
              }
            }
            if (collected.length) {
              extractedStoryVoices = collected;
              storyVoiceSource = 'raw_tool';
              return ceRes.cleanedText;
            }
          }
          if (reuseNativeMind) {
            // Strictly READ-ONLY fallback extraction from native card/preset markup (never mutates ceRes.cleanedText!).
            const nativeEntries = extractNativeInnerVoicesFromDraft(withoutSuggestions(ceRes.cleanedText), { customHints: nativeMindHints });
            if (nativeEntries.length) {
              extractedStoryVoices = nativeEntries;
              storyVoiceSource = 'native';
            }
          }
          return ceRes.cleanedText;
        };
        const firstDraft = () => this.timeStep('draft', this.withTimeout(signal => this.host.model.generateDraft({ engineContext, requiredEvidence:recallNote, loreNames, lengthNote: continuing ? '' : this.lengthNote(!!leapTo), ...(innerVoiceNote ? { innerVoiceNote } : {}), instruction: continuing ? applyPrompt(this.host.promptPolicy?.(),'repair',CONTINUE_INSTRUCTION) : '', excludeLastAssistant: excludeLast, signal }), this.settings.draftTimeoutMs, abort.signal, this.draftTimeoutMessage()));
        let draft = await firstDraft();
        this.checkFences(fences, excludeLast);
        if (storyMindActive) draft = stripStoryVoices(draft);
        // An empty draft is usually a one-off (live: DeepSeek returned ~3.9k output tokens and no text): ask once more.
        let candidate = continuing ? joinContinuation(continuedEntry!.text, draft) : draft;
        if (!draft.trim()) {
          const info = this.host.model.lastDraftInfo?.() || null;
          const why = info ? ` (last: finish reason ${info.finish ?? 'unknown'}, ${info.outputTokens ?? '?'} output tokens of which ${info.reasoningTokens ?? 0} reasoning${info.maxTokens ? `, limit ${info.maxTokens}` : ''})` : '';
          const hint = info?.finish === 'length' || (info?.reasoningTokens && info.outputTokens && info.reasoningTokens >= info.outputTokens * 0.9)
            ? ' The model spent its output on reasoning: lower its reasoning effort or raise the max response length.'
            : info?.finish === 'content_filter' ? ' The provider\'s content filter blocked the reply.' : ' If it repeats, check the story connection (a preset or regex that removes the whole reply, a content filter, or a reasoning setting).';
          throw new EngineError('provider_failure', `the model returned an empty reply${why}.${hint} 已停止自动重发，请先核对用量。`);
        }

        // Validate / repair loop (finite)
        let accepted: { review: ReviewResult; adj: Awaited<ReturnType<typeof adjudicateInterval>> | null } | null = null;
        let lastViolations: string[] = [];
        let lastResort = false; // one extra, harsher repair when HARD problems survive the normal repairs
        for (let attempt = 0; attempt <= this.settings.maxRepairs + (lastResort ? 1 : 0); attempt++) {
          log.stage = 'evaluate';
          this.setStatus('validating', attempt > this.settings.maxRepairs ? 'Re-checking final HARD repair…' : attempt ? `Re-checking repaired draft (${attempt}/${this.settings.maxRepairs})…` : 'Validating…');
          const actualMacroBrief = packet.includedMacroFactionBrief;
          const actualTravelerMemoryReview = packet.includedTravelerMemory ? temporalCtx.travelerMemoryReview : undefined;
          const actualAbsenceFogReview = packet.includedAbsenceFog ? temporalCtx.absenceFogReview : undefined;
          const allowBackwardClock = Boolean(rIndex.state.temporal?.activeExcursion);
          const verifiedEnds = new Map<string, Until>();
          let review = await this.reviewCandidate({ text: candidate, verifiedEnds, verifiedAssets, orderSteps, sideSteps, index: rIndex, userEntry: lastIsUser || op !== 'continue' ? userEntry : null, operationId, signal: abort.signal, mode: 'draft', plan, forced: planInfo.forced, sceneSeeds, reevalReasons: null, stagedNotes: lp?.notes || [], stagedHard: lp?.stagedHard, fences, attempt, offered, required, jumpTo, chance, leapTo, priorSceneInterp, ruling, combatFailed, hostile, accept: !!turn?.accept, livingWorldBackground: turnLivingWorldBg, macroFactionReviewBrief: actualMacroBrief, travelerMemoryReview: actualTravelerMemoryReview, absenceFogReview: actualAbsenceFogReview, allowBackwardClock, ...(lwIsMultiWorld && lwConv && turnWorldSchedule?.isMultiWorld ? { convergence: lwConv, worldSchedule: turnWorldSchedule } : {}) });
          this.checkFences(fences, excludeLast);
          // Interval adjudication for the proposed advance. The review that sees the staged results may place the
          // reply's end later: then the events whose windows close in the extra time are settled too (live finding:
          // the first review ended before 14:00, the second at 14:30, and an event due at 14:00 was never settled).
          let adj: Awaited<ReturnType<typeof adjudicateInterval>> | null = null;
          let adjTo = clock;
          for (let round = 0; round < 3; round++) {
            const end = review.gate.sceneEnd;
            if (!end || review.gate.flashback || end.lo <= adjTo || allowBackwardClock) break;
            log.stage = 'adjudicate';
            const more = await adjudicateInterval({
              pack, state: this.overlay(rIndex.state, [...review.gate.records, ...(adj?.records || [])]), fromExclusive: clock, toInclusive: end.lo,
              exclude: new Set(review.gate.records.map((r) => r.packEventId).filter(Boolean) as string[]),
              port: this.host.model, plan, forcedAllowed: planInfo.forced || this.settings.forcedPlannerAttempt, signal: abort.signal, operationId, facts: review.facts,
              log: (l) => this.debugLog('task', l), companions: (prevGmInterp?.present || []).filter((id) => review.gate.present.includes(id)),
              policy: this.hardAnchorPolicy(),
            });
            adjTo = end.lo;
            this.checkFences(fences, excludeLast);
            const prev = adj as Awaited<ReturnType<typeof adjudicateInterval>> | null;
            adj = prev ? { ...prev, records: [...prev.records, ...more.records], basis: [...prev.basis, ...more.basis], notes: [...prev.notes, ...more.notes], stagedHard: new Map([...prev.stagedHard, ...more.stagedHard]), forcedUsed: prev.forcedUsed || more.forcedUsed } : more;
            if (!more.records.length) break;
            // The evaluator must see staged offscreen history: review again with it (not a repair).
            log.stage = 'evaluate';
            const stagedIndex = this.readIndex(pack, this.overlay(rIndex.state, adj.records.filter((r) => r.storyTime.lo <= end.lo)));
            const stagedHard = new Map([...(lp?.stagedHard || []), ...adj.stagedHard]);
            review = await this.reviewCandidate({ text: candidate, verifiedEnds, verifiedAssets, orderSteps, sideSteps, index: stagedIndex, userEntry: lastIsUser || op !== 'continue' ? userEntry : null, operationId, signal: abort.signal, mode: 'draft', plan, forced: planInfo.forced, sceneSeeds, reevalReasons: null, stagedNotes: [...(lp?.notes || []), ...adj.notes], stagedHard, fences, attempt, offered, required, jumpTo, chance, leapTo, priorSceneInterp, ruling, combatFailed, hostile, accept: !!turn?.accept, livingWorldBackground: turnLivingWorldBg, macroFactionReviewBrief: actualMacroBrief, travelerMemoryReview: actualTravelerMemoryReview, absenceFogReview: actualAbsenceFogReview, allowBackwardClock, ...(lwIsMultiWorld && lwConv && turnWorldSchedule?.isMultiWorld ? { convergence: lwConv, worldSchedule: turnWorldSchedule } : {}) });
            const stagedTimeBound = review.gate.timeBound;
            // Gate HARD crossing with staged offscreen occurrences against the committed clock
            review.gate = runGate({
              orderStepIds: orderSteps.length ? orderSteps.map((s) => s.step_id) : undefined,
              sideStepIds: sideSteps.length ? sideSteps.map((s) => s.step_id) : undefined,
              pack, index: stagedIndex, text: review.text, userText: userEntry?.text || '', userSource: userEntry ? { messageId: userEntry.messageId, contentHash: userEntry.contentHash } : null,
              evaluation: review.evaluation, retrieval: review.retrieval, claims: review.claims, plan, clockTick: clock, stagedHard, mode: 'draft', forced: planInfo.forced, voice: playerVoice(this.settings.playerVoice), pacing: this.pacing(), bindingDecisions: this.bindingDecisionCount(stagedIndex.state, pack, stagedIndex.state.clock.lo), hasOoc: this.ooc(userEntry?.text).ooc.length > 0, playerId: prof?.profile.playerId || null, personaName: prof?.profile.personaName, offered, required, chanceCompanions: chance, chanceBlocking: attempt === 0, leap: !!leapTo,
              combat: combatReview(pack, { leap: !!leapTo, draft: true, ruling, failed: combatFailed }),
              hostility: { due: hostile, playerId: prof?.profile.playerId || null }, names: review.names, accept: !!turn?.accept,
              policy: this.hardAnchorPolicy(),
              allowBackwardClock,
              travelerMemoryReview: actualTravelerMemoryReview,
            });
            if (review.timeWarnings?.length) review.gate.warnings.push(...review.timeWarnings);
            review.gate.timeBound = stagedTimeBound;
            this.checkFences(fences, excludeLast);
          }
          const violations = [...review.gate.violations, ...review.gate.coverageGaps.map((g) => `Coverage gap: ${g}`)];
          log.reviewed(attempt + 1, candidate.length, review.text.length, review.evaluation.violations.map(v => v.code), violations, review.gate.warnings);
          trace.attempts.push({ candidateHash: sha256(candidate), violations, coverageGaps: review.gate.coverageGaps, manifestId: review.manifest?.manifestId || '',
            ...(this.settings.debug ? { draft: candidate, warnings: review.gate.warnings.slice(0, 20) } : {}) });
          if (!violations.length && review.manifest?.complete) { accepted = { review, adj }; break; }
          lastViolations = violations;
          const hardStuck = !lastResort && attempt === this.settings.maxRepairs && violations.some((v) => /\bHARD\b/.test(v));
          if (attempt >= this.settings.maxRepairs && !hardStuck) break;
          if (hardStuck) lastResort = true;
          log.stage = 'repair';
          this.setStatus('generating', hardStuck ? 'Final HARD repair…' : `Repairing draft (${attempt + 1}/${this.settings.maxRepairs})…`);
          const facts = review.facts || packet.facts;
          const prevRetrieval = packetArgs.retrieval;
          packetArgs.retrieval = mergeRetrieval(packetArgs.retrieval, review.retrieval);
          packetArgs.stagedNotes = adj?.notes || [];
          try {
            packet = buildPacket(packetArgs);
          } catch (e) {
            // What the rejected draft added does not fit: repair with the context that fitted for the
            // draft (the review's facts still reach the repair instruction) instead of failing the turn.
            if (!(e instanceof EngineError && e.kind === 'capacity')) throw e;
            packetArgs.retrieval = prevRetrieval;
            packet = buildPacket(packetArgs);
            this.rejects.push(`repair: kept after a fix: the records the rejected draft added did not fit the context budget; repaired with the draft's context`);
          }
          const replyEnd = Math.max(review.gate.sceneEnd?.hi ?? clock, clock);
          const hardReqs = hardStuck ? pendingHard(pack, rIndex.state, this.hardAnchorPolicy(), replyEnd)
            .filter((h) => h.lo <= replyEnd || violations.some((v) => v.includes(h.event.title)))
            .map((h) => `${h.event.title} (${formatTick(h.lo)}${h.hi !== h.lo ? `–${formatTick(h.hi)}` : ''}): ${h.event.required_description}`) : [];
          let route: string[] = [];
          if (hardStuck) {
            // Plan a concrete in-world route for the broken HARD event(s) from the actual situation, then repair along it.
            const anchors = pendingHard(pack, rIndex.state, this.hardAnchorPolicy(), replyEnd).filter((h) => h.lo <= replyEnd || violations.some((v) => v.includes(h.event.title))).map((h) => h.event.id);
            const c = this.campaign()!;
              const affected=uniq([...((c as CampaignData & { _affectedAnchors?: Id[] })._affectedAnchors || []), ...anchors]);
            this.setStatus('planning', 'Planning a route for the HARD event…');
            const situation = `${this.recentSituation(index)}\nCurrent turn — player input: ${this.ooc(userEntry?.text).story || '(none)'}\nWhy the drafts were rejected: ${violations.slice(0, 4).join(' | ')}`;
              // A failed draft cannot authorize a second trial request in this turn.
              if (!planInfo.trialRequested) planInfo = await this.ensurePlan(index, abort.signal, operationId, { force:true, situation, affected, verify:verifyPlan })
                .catch(e=>{if(e instanceof EngineError && (e.kind==='cancelled'||e.kind==='stale_response')) throw e;return planInfo;});
            plan = planInfo.plan;
            packetArgs.plan = plan; packetArgs.forced = planInfo.forced;
            route = (plan?.steps || []).filter((s) => (s.status==='proposed'||s.status==='ready') && (!s.serves_anchor || anchors.includes(s.serves_anchor)))
              .map((s) => `${formatTick(s.earliest)}–${formatTick(s.latest)} ${s.actors.map((a) => index.entityName(a)).join(', ')}: ${s.action} (${s.means})`).slice(0, 6);
            try {
              packet = buildPacket(packetArgs);
            } catch (e) {
              if (!(e instanceof EngineError && e.kind === 'capacity')) throw e;
              packetArgs.retrieval = prevRetrieval;
              try { packet = buildPacket(packetArgs); } catch (e2) {
                if (!(e2 instanceof EngineError && e2.kind === 'capacity')) throw e2;
              }
            }
          }
          const repairCtx = this.gmContext(packet.text, userEntry?.text, !!leapTo, choices) + recallNote;
          trace.prompts.push({ kind: hardStuck ? 'repair_hard_last_resort' : `repair_${attempt + 1}`, text: repairCtx });
          const repairInstruction = applyPrompt(this.host.promptPolicy?.(),'repair',hardStuck ? HARD_LAST_RESORT_INSTRUCTION(violations.slice(0, 8), hardReqs, facts.slice(0, 6000), route) : REPAIR_INSTRUCTION(violations.slice(0, 8), facts.slice(0, 6000)));
          draft = await this.timeStep('repair', this.withTimeout(signal => this.host.model.generateDraft({ engineContext: repairCtx, requiredEvidence:recallNote, loreNames: uniq([...loreNames, ...this.loreNames(index, retrieval, plan)]).slice(0, 16), lengthNote: continuing ? '' : this.lengthNote(!!leapTo), ...(innerVoiceNote ? { innerVoiceNote } : {}), instruction: (continuing ? CONTINUE_INSTRUCTION + '\n' : '') + repairInstruction + (continuing ? `\nExisting part of the reply (keep it unchanged; output only the continuation):\n${continuedEntry!.text}` : ''), excludeLastAssistant: excludeLast, signal }), this.settings.draftTimeoutMs, abort.signal, this.draftTimeoutMessage()));
          this.checkFences(fences, excludeLast);
          if (storyMindActive) draft = stripStoryVoices(draft);
          if (!draft.trim()) throw new EngineError('provider_failure', '修订正文为空，已停止自动重发。');
          candidate = continuing ? joinContinuation(continuedEntry!.text, draft) : draft;
        }
        if (!accepted) {
          throw new EngineError('narrative_validation_failure', `The reply could not be validated within ${this.settings.maxRepairs} repairs${lastResort ? ' plus a final HARD repair' : ''}. Last problems: ${lastViolations.slice(0, 3).join(' | ')}`);
        }

        // Commit
        log.stage = 'commit';
        this.setStatus('committing', 'Saving…');
        this.checkFences(fences, excludeLast);
        const commitId = newId('cmt');
        const lastEntry = this.host.readTranscript().slice(-1)[0];
        const messageId = (op === 'swipe' || op === 'continue') && lastEntry && lastEntry.role === 'gm' ? lastEntry.messageId : newId('msg');
        const variantId = newId('var');
        const contentHash = this.host.hashAssistant(candidate);
        const interp = this.interpretationFromGate(messageId, variantId, contentHash, accepted.review.gate, accepted.review, index, userEntry, 'engine_commit', commitId);
        if (plan) interp.planId = plan.planId;
        if (turn?.accept) interp.accepted = { waived: accepted.review.gate.waived || [] };
        if (accepted.adj) {
          mergeClosingBeats(interp.records, accepted.adj.records, rIndex.state);
          for (const r of accepted.adj.records) r.triggerCommitId = commitId;
          interp.records.push(...accepted.adj.records);
          interp.offscreenBasis = accepted.adj.basis;
        }
        // the leap's settled events come first (they are earlier than everything the reply records)
        if (lp) { for (const r of lp.records) r.triggerCommitId = commitId; interp.records.unshift(...lp.records); }
        if (continuing && continuedEntry) {
          // the first part's settled events and time, first (they are earlier than what the continuation adds)
          for (const r of carried) if (r.triggerCommitId) r.triggerCommitId = commitId;
          interp.records.unshift(...carried);
          if (continuedInterp?.offscreenBasis?.length) interp.offscreenBasis = [...continuedInterp.offscreenBasis, ...(interp.offscreenBasis || [])];
          // the reply never ends before its first part did
          if (continuedInterp?.sceneEnd && !continuedInterp.flashback && (!interp.sceneEnd || interp.sceneEnd.lo < continuedInterp.sceneEnd.lo)) interp.sceneEnd = continuedInterp.sceneEnd;
          // the revised message replaces the old logical reply; its old effects are not counted twice
          interp.dependsOn = interp.dependsOn.filter((d) => d.messageId !== continuedEntry.messageId);
        }
        if (ruling) {
          interp.records.push(rulingRecord(ruling, { lo: jumpTo ?? clock, hi: jumpTo ?? clock, precision: 'minute' }, (id) => this.fighterName(rIndex, prof?.profile ?? null, id)));
          interp.combat = ruling;
        }
        if (interp.sceneEnd && !interp.flashback && interp.sceneEnd.lo > clock) interp.records.push(this.timeAdvance(interp.sceneEnd, commitId));
        // what the events this reply settles do to the relations this game has to work out (carried with a continuation)
        for (const r of await this.relationRecords(index.state, interp.records, abort.signal, operationId)) { r.triggerCommitId = commitId; interp.records.push(r); }
        this.checkFences(fences, excludeLast);
        if (prof && this.host.panelRelations) {
          recordPanelRelations(rIndex,interp,prof.profile.playerId,this.host.panelRelations(withoutSuggestions(candidate),true));
        }
        // M28.12: non-fatal automatic outfit/equipment/carried tracking (standard lasting turn facts; 0 touches to assets.ts)
        const gearIndex = this.readIndex(pack, this.overlay(rIndex.state, interp.records));
        // M28.13: resolve extracted story-mode <ce_inner_voice> entries against the post-turn overlay index
        // (includes newly introduced runtime entities created in this turn) before committing.
        if (storyMindActive) {
          const voiceDone = log.watch('story_inner_voice');
          const resolvedStoryPlans = extractedStoryVoices.length
            ? resolveStoryInnerVoicesToMindPlans(extractedStoryVoices, gearIndex, {
                playerId: prof?.profile.playerId || gearIndex.playerId || null,
                presentIds: interp.present,
                indirectIds: (interp.indirectPresent || []).map((x) => x.id),
                sceneIds: interp.sceneEntities,
              })
            : null;
          this.pendingTurnMindPlans = resolvedStoryPlans && resolvedStoryPlans.size ? resolvedStoryPlans : null;
          if (this.pendingTurnMindPlans?.size) {
            const names = [...this.pendingTurnMindPlans.keys()]
              .map((id) => gearIndex.entityName(id) || id)
              .slice(0, 6)
              .join('、');
            const srcLabel = storyVoiceSource === 'raw_tool'
              ? '从原始工具响应兜底命中'
              : storyVoiceSource === 'native'
                ? '复用原生状态栏命中'
                : '随正文命中';
            voiceDone('ok', `${srcLabel} ${this.pendingTurnMindPlans.size} 位（${names}）`);
          } else {
            voiceDone('skipped', '本轮未检测到心里话输出，已保留各角色早前记录');
          }
        }
        // M28.13f: persist bounded mindPlans directly on the committed non-flashback GM Interpretation
        // so inner voices survive page refreshes, multi-turn silences, and floor/branch rollbacks natively.
        if (this.pendingTurnMindPlans?.size && !interp.flashback) {
          const persistedPlans = sanitizeTurnMindPlansForStorage(
            this.pendingTurnMindPlans,
            interp.sceneEnd?.lo ?? clock,
          );
          if (persistedPlans?.length) {
            interp.mindPlans = persistedPlans;
          }
        }
        const gearRec = await this.extractGearUpdates({
          index: gearIndex,
          interp,
          priorNotes: prevGmInterp?.gearNotes,
          candidate: withoutSuggestions(candidate),
          userEntry,
          playerId: prof?.profile.playerId || gearIndex.playerId || null,
          personaText: this.host.persona().description || '',
          clock,
          messageId,
          variantId,
          contentHash,
          commitId,
          signal: abort.signal,
          operationId,
        });
        if (gearRec) interp.records.push(gearRec);
        this.checkFences(fences, excludeLast);
        this.stampBasis(interp, index, accepted.review.text);
        // Only the accepted candidate's coverage manifest is retained (rejected drafts stay out of storage).
        if (accepted.review.manifest) { c.manifests[accepted.review.manifest.manifestId] = accepted.review.manifest; trimManifests(c); }
        const info = this.host.model.lastDraftInfo?.() || null;
        this.lastReply = { chars: replyChars(continuing ? draft : candidate), ...(info || {}) };
        if (turn) {
          // the reply passed with the copilot's proposal in place: the player decides on both together
          this.setStatus('awaiting', 'Waiting for the player to approve the correction');
          const ok = await turn.decide({ reply: candidate, waived: accepted.review.gate.waived || [] }, abort.signal);
          if (!ok) throw new EngineError('cancelled', 'the correction was not approved');
          this.checkFences(fences, excludeLast);
          for (const m of c.manualRecords || []) if (m.provisional === turn.id) delete m.provisional;
          this.setStatus('committing', 'Saving…');
        }
        log.stage = 'publish';
        const done = await this.commit(c, {
          op, interp, fences, candidate, commitId, messageId, variantId, contentHash,
          userText: userEntry ? this.ooc(userEntry.text).story : '',
          livingWorldBatches: stagedLivingBatches,
          livingWorldTickCache: stagedTickCache,
          livingWorldCatchupCaches: stagedCatchupCaches,
          ...(stagedCrossRelations.length ? { crossRelations: stagedCrossRelations, crossRelationsTick: lwTargetTick } : {}),
        });
        // from here the reply is in the conversation and the world state includes it
        committed = true;
        saved = done.saved;
        committedPlayerId = prof?.profile.playerId || this.current?.index.playerId || undefined;
        if (!done.saved) {
          // A failed acknowledgement cannot tell us whether a write reached the server.
          const detail = c.recoveryState.reason || 'unknown error';
          const msg = this.tr(
            `回复已生成，尚未确认保存。请勿重发或删除楼层。可点「重试」只保存本次回复。原因：${detail}`,
            `Reply generated. Saving could not be confirmed (${detail}). Do not resend or delete it. Retry saves without generating again.`,
          );
          trace.error = msg;
          log.stopAt('committing', 'persistence_failure', new Error(msg), 'save');
          this.setStatus('error', msg, { errorKind: 'persistence_failure', canRetry: true });
          this.notice('error', `${labelForError('persistence_failure')}: ${msg}`);
          return false;
        }
        if (info?.finish === 'length') {
          const zhNote = [info.maxTokens ? `上限 ${info.maxTokens} token` : '', info.reasoningTokens ? `思考用了 ${info.reasoningTokens}` : ''].filter(Boolean).join('；');
          const enNote = [info.maxTokens ? `limit ${info.maxTokens} tokens` : '', info.reasoningTokens ? `thinking used ${info.reasoningTokens}` : ''].filter(Boolean).join('; ');
          this.notice('warn', this.tr(`回复在输出上限处被截断${zhNote ? `（${zhNote}）` : ''}。请在 API 预设里调高「最大回复长度」。`,
            `The reply was cut off at the output limit${enNote ? ` (${enNote})` : ''}. Raise the maximum response length in your API preset.`));
        }
        trace.outcome = 'committed';
        // Post-commit impact (best effort; never blocks the accepted reply)
        const impactDone=log.watch('post_commit');
        try { await this.postCommitImpact(interp, abort.signal, operationId); impactDone('ok'); } catch (e) { impactDone('fallback',(e as Error).message); this.host.log('warn', 'impact assessment failed: ' + (e as Error).message); }
        if (this.campaign() === c && c.recoveryState.status !== 'unsaved') this.setStatus('idle', 'Ready');
        return true;
      });
    } catch (e) {
      const err = e instanceof Error ? e as EngineError : new EngineError('provider_failure', String(e));
      const kind = err.kind || 'provider_failure';
      const phase = this.status.phase === 'error' || this.status.phase === 'conflict' ? 'reconciling' : this.status.phase;
      log.stopAt(phase, kind, err, kind === 'invalid_pack' || kind.startsWith('pack_') ? 'pack' : undefined);
      trace.outcome = kind === 'cancelled' ? 'cancelled' : kind === 'stale_response' ? 'stale' : 'failed';
      trace.error = err.message;
      // the chat was changed under the operation: the conversation and the campaign the host has now are another
      // chat's, and nothing of this operation is written there (not the reply it replaced, not its failure)
      const elsewhere = (this.host.chatId() || '') !== opChat;
      if (elsewhere) trace.outcome = 'stale';
      if (!committed && !elsewhere) {
        if (prior && (op === 'regenerate' || op === 'swipe')) {
          try { await this.host.restorePrior(op, prior); } catch (re) { this.host.log('error', 'failed to restore prior reply: ' + (re as Error).message); }
        }
        if (kind === 'cancelled' || kind === 'stale_response') {
          this.setStatus('idle', kind === 'stale_response' ? 'Discarded a stale result after the transcript changed.' : 'Cancelled.');
          if (kind === 'stale_response') this.notice('info', 'The transcript changed while the reply was being prepared; the stale result was discarded.');
        } else if ((kind as string) === 'pending_backfill') {
          const c = this.campaign();
          const pendingBackfillCount = typeof err.details === 'number' ? err.details : this.status.pendingBackfillCount;
          if (c && c.recoveryState.errorKind !== 'pending_backfill') c.recoveryState = { status: 'error', errorKind: 'pending_backfill', reason: redactDiagnostic(err.message), at: this.host.now() };
          this.setStatus('error', err.message, { errorKind: 'pending_backfill', canRetry: true, historyDivergenceIndex: this.status.historyDivergenceIndex, ...(pendingBackfillCount !== undefined ? { pendingBackfillCount } : {}) });
          if (!turn) this.notice('error', `${labelForError(kind)}: ${err.message}`);
        } else {
          // what failed is kept with the game (Retry runs the same operation again, also after a reload)
          const c = this.campaign();
          if (c && kind !== 'conflicting_transcript') {
            if (c.recoveryState.status === 'unsaved') c.recoveryState.op = op;
            else c.recoveryState = { status: 'error', errorKind: kind, reason: redactDiagnostic(err.message), at: this.host.now(), op };
          }
          this.setStatus(kind === 'conflicting_transcript' ? 'conflict' : 'error', err.message, { errorKind: kind, canRetry: kind !== 'conflicting_transcript' });
          if (!turn) this.notice('error', `${labelForError(kind)}: ${err.message}`);
        }
      }
      return false;
    } finally {
      log.close();
      const agg = new Map<string, { ms: number; count: number; retries: number }>();
      // Aggregate retries under the first start, independent of completion order.
      for (const s of this.stepTimes.slice().sort((a,b)=>a.started-b.started)) { const a = agg.get(s.step) || { ms: 0, count: 0, retries: 0 }; a.ms += s.ms; a.count++; if (s.retry) a.retries++; agg.set(s.step, a); }
      const ok = trace.outcome === 'committed';
      this.lastTimings = { op, totalMs: Date.now() - opStart, ok, steps: [...agg].map(([step, a]) => ({ step, ...a })), reply: ok ? this.lastReply : null, repairs: trace.attempts.filter((a) => a.violations.length).map((a) => a.violations), ...splitRejects(this.rejects), tokens: this.host.model.takeUsage?.() || null, memo: (this.memo()?.hits ?? memoAt) - memoAt, memoStale: this.memo()?.takeStale() };
      if (trace.outcome === 'failed' && this.campaign() === c0 && (this.host.chatId() || '') === opChat) {
        const rs = c0.recoveryState;
        const clock = this.current?.replay.state.clock.lo;
        if (rs.status !== 'ok') {
          rs.diagnostic = log.snapshot(c0, this.settings, operationId, op, this.host.now(), clock == null ? undefined : fromTick(clock), this.rejects, this.lastTimings.tokens);
          if (rs.status === 'error') {
            rs.details = redactDiagnostic(this.failureReport(trace, this.lastTimings));
            void this.host.save().catch(() => {});
          }
        }
      }
      this.lastReport = this.settings.debug && trace.outcome !== 'cancelled' && trace.outcome !== 'stale' ? this.failureReport(trace, this.lastTimings, true) : null;
      log.finish({outcome:trace.outcome,reason:trace.error,revision:c0.revision,notes:this.rejects.slice(),
        usage:this.lastTimings.tokens,diagnosis:c0.recoveryState.diagnostic?.operationId===operationId?c0.recoveryState.diagnostic:undefined});
      if (this.settings.debug) this.debugLog('timing', this.lastTimings);
      this.pendingTurnMindPlans = null;
      this.opActive = null;
      this.emit();
      if (committed && saved && this.host.onTurnCommitted && this.host.isWriter?.() !== false) {
        const cPost = this.campaign();
        const postChatId = this.host.chatId();
        if (cPost && postChatId && postChatId === opChat && this.current) {
          const newOccurrenceIds: string[] = [];
          for (const id of this.current.replay.state.occurrences.keys()) {
            if (!preOpOccIds.has(id)) newOccurrenceIds.push(id);
          }
          const newPulseIds: string[] = [];
          if (cPost.livingWorld) {
            const postLwTick = this.storyNow() ?? this.current.replay.state.clock.lo;
            const postLw = reduceLivingWorld(cPost.livingWorld, cPost.manifest, this.current.replay, postLwTick);
            const seenPostPulses = new Set<string>();
            for (const p of [...postLw.pulses, ...postLw.archivedPulses]) {
              if (!preOpPulseIds.has(p.id) && !seenPostPulses.has(p.id)) {
                seenPostPulses.add(p.id);
                newPulseIds.push(p.id);
              }
            }
          }
          try {
            this.host.onTurnCommitted({
              chatId: postChatId,
              branchId: cPost.branchId,
              index: this.current.index,
              newOccurrenceIds,
              newPulseIds,
              player: committedPlayerId,
            });
          } catch { /* never break runOperation */ }
        }
      }
      // Rebuild once more in case the source changed while we were busy (deterministic, no model).
      if (!committed && this.campaign() === c0 && this.host.isWriter?.() !== false && this.campaign()?.recoveryState.status !== 'unsaved') {
        await this.reconcile('post_operation', { allowModel: false }).catch(() => undefined);
      }
    }
  }

  /** The accepted reply into the conversation and the world state. One rule decides everything after the host was
   *  asked to publish: is the reply in the conversation (found by its variant id) or not.
   *  - Not there: nothing happened (throws; the caller puts a replaced reply back).
   *  - There: its interpretation is applied and the state rebuilt, whatever else failed; `saved: false` when the
   *    host could not store it (recoveryState `unsaved`, cleared by the next save that succeeds).
   *  The journal (pendingTransaction) is written with the reply by the host's publish and covers a crash between the
   *  two: recoverPending applies the same rule after a reload. */
  private async commit(c: CampaignData, a: {
    op: OpType; interp: Interpretation; fences: Fences; candidate: string; commitId: string; messageId: string; variantId: string; contentHash: string;
    userText?: string;
    livingWorldBatches?: LivingWorldBatch[];
    livingWorldTickCache?: LivingWorldCacheEntry;
    livingWorldCatchupCaches?: LivingWorldCacheEntry[];
    crossRelations?: ValidatedCrossWorldRelation[];
    crossRelationsTick?: number;
  }): Promise<{ saved: boolean }> {
    c.pendingTransaction = {
      commitId: a.commitId, operationId: a.fences.operationId, predecessorRevision: c.revision, sourceFingerprint: a.fences.sourcePrefixHash, targetHash: a.contentHash,
      opType: a.op, interpretation: a.interp,
    };
    let failure: Error | null = null;
    this.publishing = true;
    const monitor=turnLog(this.host.model);
    const published=monitor?.watch('publish');
    try {
      // Native publication (saveReply + lifecycle events) and a durable save of chat + journal.
      await this.host.publish({ op: a.op, text: a.candidate, commitId: a.commitId, messageId: a.messageId, variantId: a.variantId, contentHash: a.contentHash }, a.interp);
    } catch (e) {
      failure = e as Error;
    } finally {
      this.publishing = false;
    }
    if (this.campaign() !== c || this.host.chatId() !== a.fences.chatId) {
      published?.('failed', '发布期间聊天已变更，保留原对话的恢复记录。');
      throw new EngineError('stale_response', 'Chat changed while publishing the accepted reply.');
    }
    c.pendingTransaction = null;
    if (!this.applyLanded(c, a.interp, a.commitId)) {
      published?.('failed',failure?.message||'未能在聊天记录里找到刚才的回复');
      throw new EngineError('persistence_failure', failure ? 'Publishing the accepted reply failed: ' + failure.message : 'the accepted reply did not land in the transcript');
    }
    published?.(failure?'fallback':'ok',failure?.message);
    const updated=monitor?.watch('world_update');
    const pack = this.pack();
    if (a.crossRelations?.length) {
      const commitAnchor: LivingWorldAnchor = {
        messageId: a.interp.messageId,
        variantId: a.interp.variantId,
        contentHash: a.interp.contentHash,
      };
      const baseIdx = this.current?.index ?? this.readIndex(pack, emptyState(pack));
      this.stageOrCommitCrossRelations(
        c,
        baseIdx,
        a.crossRelations,
        commitAnchor,
        a.crossRelationsTick ?? a.interp.sceneEnd?.lo ?? baseIdx.state.clock.lo,
      );
    }
    // Deterministic rebuild with the new interpretation (no model calls).
    const entries = this.host.readTranscript();
    let r = replay({ pack, branchId: c.branchId, bootstrap: c.bootstrapRecords, manual: c.manualRecords, entries, store: c.interpretations, skipMessageIds: c.binding.takeoverBaselineIds });
    if (r.issue) this.host.log('warn', 'post-commit replay issue: ' + r.issue.reasons.join('; '));
    this.current = { replay: r, index: this.readIndex(pack, r.state) };
    // M28.13f: reset in-memory lookup cache so mindPlanFor() rebuilds deterministically from cur.replay.applied
    // (retaining all earlier characters' archived mindPlans). Never call saveMindPlans(null) to wipe older records.
    this.lastTurnMindPlans = null;
    if (this.pendingTurnMindPlans?.size && !r.issue) {
      const plansList = [...this.pendingTurnMindPlans.values()];
      try {
        this.host.saveMindPlans?.({
          chatId: c.chatId,
          branchId: c.branchId,
          fingerprint: r.fingerprint,
          plans: plansList,
        });
      } catch { /* local cache failure must never disrupt commit */ }
    }
    this.pendingTurnMindPlans = null;
    if (!r.issue) { this.pruneFocus(c, pack, r.state); this.prunePreferred(c, pack, r.state); }
    c.ledgerRecords = r.ledger;
    c.manifest = entries.map((e) => ({ messageId: e.messageId, variantId: e.variantId, contentHash: e.contentHash, role: e.role }));
    c.transcriptFingerprint = r.fingerprint;
    c.revision++;
    // plan step readiness follows enacted steps
    const plan = this.activePlan();
    if (plan) {
      const { plan: p2 } = refreshPlan(plan, r.state, r.state.clock.lo, this.settings.readyWindowMinutes);
      c.planRevisions = c.planRevisions.map((x) => (x.planId === p2.planId ? p2 : x));
    }
    updated?.(r.issue?'fallback':'ok',r.issue?r.issue.reasons.join(' / '):'版本 '+c.revision+' · 账本 '+r.ledger.length+' 条');
    const saved=monitor?.watch('save');
    // Save the landed reply and the resolved error together. A failed write
    // below replaces this with 'unsaved' so retry only persists, never resends.
    if (a.livingWorldBatches?.length) {
      const lw = this.ensureLivingWorldState(c);
      for (const batch of a.livingWorldBatches) {
        if (!lw.batches.some((b) => b.id === batch.id)) lw.batches.push(batch);
      }
    }
    // M28 automatic item-by-item absence-fog reveal: if unrevealed fog segments exist and this turn's dialogue
    // inquires about / mentions a veiled fog pulse, attach floor-anchored fog_reveal + discover_pulse batches so
    // deleting/swiping this floor cleanly re-veils the fog entry.
    const unrevealedFogSegs = (r.state.temporal?.fogSegments || []).filter((s) => !s.allRevealed);
    if (!r.issue && unrevealedFogSegs.length > 0 && c.livingWorld?.batches?.length) {
      const lwNowTick = r.state.clock.lo;
      const postLw = reduceLivingWorld(c.livingWorld, c.manifest, r, lwNowTick);
      const veiledPulses = [
        ...postLw.pulses,
        ...postLw.archivedPulses,
        ...(postLw.fogChronicle || []),
      ].filter((p) => p.fogVeiled && !p.discoveredByPlayer);
      if (veiledPulses.length > 0) {
        const probeText = `${leapText(a.userText || '')}\n${withoutSuggestions(a.candidate)}`.trim();
        const fogHits = detectFogDiscoveriesInText(probeText, veiledPulses, unrevealedFogSegs);
        if (fogHits.length > 0) {
          const revealTick = r.state.clock.lo;
          const revealAnchor: LivingWorldAnchor = {
            messageId: a.interp.messageId,
            variantId: a.interp.variantId,
            contentHash: a.interp.contentHash,
          };
          const revealBasisHash = basisHashForAnchor(c.manifest, r, a.interp.messageId);
          const revealOps: LivingWorldOp[] = [];
          const bySeg = new Map<string, string[]>();
          for (const hit of fogHits) {
            const ids = uniq([hit.targetId, hit.pulseId || ''].filter(Boolean));
            const segKey = hit.fogSegmentId || '';
            bySeg.set(segKey, uniq([...(bySeg.get(segKey) || []), ...ids]));
            revealOps.push({
              kind: 'reveal_fog',
              targetId: hit.targetId,
              ...(hit.fogSegmentId ? { fogSegmentId: hit.fogSegmentId } : {}),
              tick: revealTick,
            });
            if (hit.pulseId) {
              revealOps.push({ kind: 'discover_pulse', pulseId: hit.pulseId, tick: revealTick });
            }
          }
          const lw = this.ensureLivingWorldState(c);
          lw.batches.push({
            id: newId('lwb'),
            at: this.host.now(),
            kind: 'evolve',
            tick: revealTick,
            anchor: revealAnchor,
            basisStateHash: revealBasisHash,
            ops: revealOps,
          });
          const addedManuals: ManualRecord[] = [];
          for (const [segId, revealedIds] of bySeg) {
            if (!revealedIds.length) continue;
            const fogPayload: FogRevealPayload = {
              kind: 'fog_reveal',
              ...(segId ? { segmentId: segId } : {}),
              revealedIds,
            };
            const rec: RecordDraft = {
              recordId: newId('rec'),
              kind: 'fog_reveal',
              storyTime: { lo: revealTick, hi: revealTick, precision: 'minute' },
              sourceRefs: [],
              factsSetOrUnset: [],
              eventOccurrenceIds: [],
              visibility: { mode: 'public', knower_ids: [] },
              summary: `Auto-revealed absence fog entry: ${revealedIds.join(', ')}`.slice(0, 300),
              evidenceKind: 'direct',
              temporal: fogPayload,
            };
            addedManuals.push({
              afterMessageId: a.interp.messageId,
              afterVariantId: a.interp.variantId,
              afterContentHash: a.interp.contentHash,
              record: rec,
              at: this.host.now(),
            });
          }
          if (addedManuals.length) {
            c.manualRecords = [...(c.manualRecords || []), ...addedManuals];
            r = replay({ pack, branchId: c.branchId, bootstrap: c.bootstrapRecords, manual: c.manualRecords, entries, store: c.interpretations, skipMessageIds: c.binding.takeoverBaselineIds });
            this.current = { replay: r, index: this.readIndex(pack, r.state) };
            this.lastTurnMindPlans = null;
            c.ledgerRecords = r.ledger;
          }
        }
      }
    }
    if (a.livingWorldTickCache || a.livingWorldCatchupCaches?.length) {
      c.livingWorldCache ||= {};
      if (a.livingWorldTickCache) c.livingWorldCache.tick = a.livingWorldTickCache;
      if (a.livingWorldCatchupCaches?.length) {
        const merged: Record<string, LivingWorldCacheEntry> = { ...(c.livingWorldCache.catchups || {}) };
        for (const entry of a.livingWorldCatchupCaches) merged[entry.key] = entry;
        const rows = Object.entries(merged);
        if (rows.length > 24) {
          rows.sort((x, y) => y[1].at - x[1].at || x[0].localeCompare(y[0]));
          c.livingWorldCache.catchups = Object.fromEntries(rows.slice(0, 24));
        } else {
          c.livingWorldCache.catchups = merged;
        }
      }
    }
    if(!r.issue && c.recoveryState.status==='error')c.recoveryState={status:'ok'};
    try {
      await this.host.save();
      saved?.('ok','聊天与账本已保存并读回确认');
    } catch (e) {
      saved?.('failed',(e as Error).message);
      c.recoveryState = { status: 'unsaved', reason: (e as Error).message, at: this.host.now() };
      return { saved: false };
    }
    if (c.recoveryState.status === 'unsaved') c.recoveryState = { status: 'ok' };
    return { saved: true };
  }

  /** Bind a published reply's interpretation to the reply as it is in the conversation (found by its variant id; the
   *  host may have changed the text on the way in — whitespace, its own text rules) and add it to the store. False
   *  when no such reply is there. */
  private applyLanded(c: CampaignData, interp: Interpretation, commitId: string): boolean {
    const landed = this.host.readTranscript().find((e) => e.role === 'gm' && e.variantId === interp.variantId);
    if (!landed) return false;
    if (landed.contentHash !== interp.contentHash || landed.messageId !== interp.messageId) {
      for (const r of interp.records) for (const ref of r.sourceRefs) if (ref.messageId === interp.messageId && ref.variantId === interp.variantId) { ref.messageId = landed.messageId; ref.contentHash = landed.contentHash; }
      interp.contentHash = landed.contentHash;
      interp.messageId = landed.messageId;
      interp.key = baseKey(landed);
    }
    const list = interpretationsFor(c.interpretations, interp.key);
    if (!list.some((x) => x.commitId === commitId)) list.push(interp);
    c.interpretations[interp.key] = list;
    c.acceptedHead = commitId;
    return true;
  }

  /** Journal recovery after reload/crash: a reply that was published is finalized, anything else is dropped. */
  private recoverPending(c: CampaignData) {
    const j = c.pendingTransaction;
    if (!j) return;
    c.pendingTransaction = null;
    this.host.log('info', this.applyLanded(c, j.interpretation, j.commitId) ? `recovered journaled commit ${j.commitId}` : `discarded unpublished journal ${j.commitId}`);
  }

  /** Retry: save again after a persistence failure, then run the failed operation again (the same kind). */
  private retryPending = false;
  private savingOnly = false;

  async retry(): Promise<void> {
    if (this.retryPending || this.isBusy() || this.reconcileAbort || this.host.isWriter?.() === false) return;
    this.retryPending = true;
    try { await this.retryOnce(); }
    finally { this.retryPending = false; }
  }

  /** A stale save button must never fall through to analysis or generation. */
  async retrySaveOnly(): Promise<void> {
    const c = this.campaign();
    if (!c || c.recoveryState.status !== 'unsaved' || this.isBusy() || this.reconcileAbort ||
        this.changing || this.hasPendingUnbindVerification() || this.host.isWriter?.() === false) return;
    const before = c.recoveryState;
    let monitor:import('./diagnostics').MonitorSink|undefined,done:ReturnType<import('./diagnostics').MonitorSink['begin']>|undefined;
    try{
      monitor=this.host.monitor?.({id:newId('op'),op:'save',started:Date.now(),revision:c.revision,messages:c.manifest.length,pack:c.packVersion});
      done=monitor?.begin('save');
    }catch{ /* optional */ }
    const recorded=(reason?:string)=>{
      try{
        done?.(reason?'failed':'ok',reason);
        monitor?.finish({outcome:reason?'failed':'committed',where:reason?'save':undefined,reason,notes:[],revision:c.revision});
      }catch{ /* optional */ }
    };
    // saved as settled: a reload after this save must not ask for it again
    const epoch = this.bindingEpoch;
    this.savingOnly = true;
    c.recoveryState = { status: 'ok' };
    try {
      await this.host.save();
      recorded();
      if (this.campaign() !== c || this.bindingEpoch !== epoch) return;
      this.savingOnly = false;
      this.setStatus('idle', 'Saved');
    } catch (e) {
      recorded((e as Error).message||'保存失败');
      c.recoveryState = { ...before, diagnostic: undefined, reason: redactDiagnostic((e as Error).message), at: this.host.now() };
      if (this.campaign() !== c || this.bindingEpoch !== epoch) return;
      this.savingOnly = false;
      this.setStatus('error', 'Save failed again: ' + (e as Error).message, { errorKind: 'persistence_failure', canRetry: true });
      return;
    } finally {
      this.savingOnly = false;
    }
  }

  private async retryOnce(): Promise<void> {
    const c = this.campaign();
    if (!c) return;
    const failed = c.recoveryState.op;
    if (c.recoveryState.status === 'unsaved') return this.retrySaveOnly();

    const issue = this.current?.replay.issue;
    if (issue?.status === 'conflict' && issue.entry) {
      const key = baseKey(issue.entry);
      const keep = interpretationsFor(c.interpretations, key).filter((i) => !(i as Interpretation & { conflict?: unknown }).conflict);
      if (keep.length) c.interpretations[key] = keep; else delete c.interpretations[key];
      await this.reconcile('retry', { allowModel: true }).catch(() => undefined);
      return;
    }
    const isPendingBackfill = c.recoveryState.errorKind === 'pending_backfill' || this.status.errorKind === 'pending_backfill';
    const last = this.host.readTranscript().slice(-1)[0];
    if (!isPendingBackfill && failed && failed !== 'rebuild') {
      // the same operation on the conversation as it is now: a reply to the player's message when that is last;
      // otherwise the last reply continued, or written anew
      if (!last || last.role !== 'gm') { await this.runOperation('normal'); return; }
      if (failed === 'regenerate' && this.host.removeLastReply) {
        const prior = await this.host.removeLastReply();
        await this.runOperation(prior ? 'regenerate' : 'normal', prior ?? undefined);
        return;
      }
      await this.runOperation(failed === 'regenerate' ? 'swipe' : failed);
      return;
    }
    // no operation failed: what is left is reading the conversation (the error is over when that goes through)
    const r = await this.reconcile('retry', { allowModel: true }).catch(() => null);
    const cc = this.campaign();
    if (r && !r.issue && cc && cc.recoveryState.status === 'error') {
      cc.recoveryState = { status: 'ok' };
      this.setStatus('idle');
      await this.host.save().catch((e) => { cc.recoveryState = { status: 'unsaved', reason: (e as Error).message, at: this.host.now() }; });
      this.emit();
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Narrative integration: the player's profile (from the Persona) and how the world reacts to them

  /** Read the Persona into a checked profile (one model call). */
  private async readProfile(persona: Persona, prev: PlayerProfile | null, signal: AbortSignal | undefined, operationId: string): Promise<{ profile: PlayerProfile; runtimeEntities: import('../domain/types').RuntimeEntity[] }> {
    const initial = this.campaign(), chat = this.host.chatId(), epoch = this.epoch, integrity = this.host.integrity();
    const guard = this.host.model.capturePersonaRead?.();
    const worldGuard = this.host.model.captureWorldRead?.();
    const verify = () => {
      if (guard || worldGuard) {
        guard?.();
        worldGuard?.();
        const active = this.persona();
        if (active.name !== persona.name || active.description !== persona.description)
          throw new EngineError('stale_response', '玩家人设已切换，未更新本局身份。');
      }
      if (initial !== this.campaign() || chat !== this.host.chatId() || epoch !== this.epoch || integrity !== this.host.integrity())
        throw new EngineError('stale_response', '读取玩家人设时聊天已变化。');
      if (signal?.aborted) throw new EngineError('cancelled', '已停止读取玩家人设。');
    };
    const pack = this.pack();
    const index = this.current?.index || new WorldIndex(pack, reduceRecords(pack, []));
    // organizations with their leader and members at the game's time (pack facts), so the Persona's "SCHOOL" is
    // read together with who is in it
    const tick = index.state.clock.lo;
    const members = memberships(index, tick);
    const orgLine = (id: string) => {
      const leader = factAt(index.state, id, 'leader', { tick });
      const ms = members.get(id) || [];
      return [leader.known && typeof leader.value === 'string' ? `leader: ${index.entityName(leader.value)}` : '', ms.length ? `members: ${ms.map((m) => index.entityName(m)).join(', ')}` : ''].filter(Boolean).join('; ');
    };
    const ent = (e: { id: string; name: string; aliases?: string[]; kind: string }) => `${e.id} | ${e.name} | ${(e.aliases || []).join(', ')} | ${e.kind}${e.kind === 'organization' && orgLine(e.id) ? ` | ${orgLine(e.id)}` : ''}`;
    // the user's lorebook entries for what the Persona names (background, read once with the Persona)
    let lore: LoreBackground[] = [];
    try { lore = loreFor((await this.host.lore?.entries()) || [], `${persona.name}\n${persona.description}`, pack); } catch (e) { this.host.log('warn', 'lorebook read failed: ' + (e as Error).message); }
    verify();
    this.lastProfileLore = lore.map((l) => `${l.title}${l.via === 'related' ? ' (related)' : ''}`);
    const profileInput = {
      persona: { name: persona.name, description: persona.description },
      world: { title: pack.pack.title, description: pack.pack.description, language: pack.pack.language },
      registry: { entities_format: 'id | name | aliases | kind | (organizations) leader; members', entities: [...pack.entities.values()].filter((e) => ['person', 'organization', 'place', 'other'].includes(e.kind)).map(ent) },
      ...(lore.length ? { background_lore: lore.map((l) => ({ title: l.title, entity_id: l.entity_id, via: l.via, text: l.text })) } : {}),
      ...(prev ? { previous_profile: { summary: prev.summary, affiliations: prev.affiliations.map((a) => a.name), places: prev.places.map((p) => p.name) } } : {}),
    };
    // the same Persona read against the same world again (a new game): the reading it had (memo.ts)
    const out = await this.asked<ProfileOut>('profile', PROMPTS.profile, profileInput, () => this.withTimeout(signal => callStructured<ProfileOut>(this.host.model, 'profile', PROMPTS.profile, profileInput,
      { signal, operationId, log: (l) => this.debugLog('task', l), maxTokens: 6000 }), this.settings.taskTimeoutMs * 4, signal), guard && (answer => {
        verify();
        if (!answer.player.name.trim() || answer.affiliations.some(a => !a.name.trim()))
          throw new EngineError('invalid_model_json', '玩家或组织缺少名称，未更新本局身份。');
      }));
    verify();
    // 本局设定 is the Persona's alone, read apart from the start-dependent rest (the organizations' people at the game's
    // time): a game started at another time takes the same reading, and with it every lorebook verdict made for it
    // (memo.ts; live: a reading made with the rest worded the changes anew, and the whole check was asked again)
    const wcInput = {
      persona: { name: persona.name, description: persona.description },
      world: { title: pack.pack.title, description: pack.pack.description, language: pack.pack.language },
      ...(lore.length ? { background_lore: lore.map((l) => ({ title: l.title, text: l.text })) } : {}),
    };
    const worldPrompt = PROMPTS.world_changes + (worldGuard ? WORLD_EXCERPTS : '');
    const wc = await this.asked<{ world_changes: NonNullable<ProfileOut['world_changes']> }>('world_changes', worldPrompt, wcInput, () => {
      verify();
      return this.withTimeout(signal => callStructured(this.host.model, 'world_changes', worldPrompt, wcInput,
        { signal, operationId, log: (l) => this.debugLog('task', l), maxTokens: 4000 }), this.settings.taskTimeoutMs * 2, signal);
    }, worldGuard && (answer => {
      verify();
      if (answer.world_changes.some(w => !worldExcerpt(persona.description, w.text)))
        throw new EngineError('invalid_model_json', '模型给出的本局设定对不上人设原文，已停止更新。');
    }));
    verify();
    out.world_changes = wc.world_changes;
    out.affiliations = await this.checkAffiliations(out, pack, persona, signal, operationId, guard && verify);
    verify();
    const built = buildProfile(out, pack, index, persona, prev);
    if (lore.length) built.profile.lore = this.lastProfileLore;
    // what the player character can do, read into the abilities (and links into the setting) every person of the world
    // has: the same parts, the same readers (a failed read leaves them without, said in the notes)
    try {
      const abInput = {
        persona: { name: persona.name, description: persona.description },
        public_identity: built.profile.publicIdentity,
        setting: personaSettingMenu(pack),
        ...(lore.length ? { background_lore: lore.map((l) => ({ title: l.title, text: l.text.slice(0, 1500) })) } : {}),
      };
      const ab = await this.asked<PersonaAbilitiesOut>('persona_abilities', PROMPTS.persona_abilities, abInput, () => this.withTimeout(signal => callStructured<PersonaAbilitiesOut>(this.host.model, 'persona_abilities', PROMPTS.persona_abilities, abInput,
        { signal, operationId, log: (l) => this.debugLog('task', l), maxTokens: 5000 }), this.settings.taskTimeoutMs * 2, signal), guard && (answer => {
          verify();
          if (answer.abilities.some(a => !a.name.trim() || (!a.gist.trim() && !a.parts.some(p => p.part === 'effect' && p.text.trim()))))
            throw new EngineError('invalid_model_json', '能力缺少名称或效果，未更新本局身份。');
        }));
      built.profile.notes.push(...applyPersonaAbilities(ab, built, pack));
    } catch (e) {
      if (guard || signal?.aborted) throw e;
      built.profile.notes.push(`abilities not read from the Persona: ${(e as Error).message}`);
    }
    verify();
    return built;
  }

  /** Which organizations the Persona puts the player in, decided one by one (live: "Level 5的第八位", in the Persona's
   *  本局设定, was read as a change of the world only, and the player was not one of the Level 5s, while an
   *  organization she was only managed from was made hers). The candidates come from the code: the world's
   *  organizations the Persona names (by name or alias), the ones this game's 本局设定 renamed, and the ones the read
   *  gave; a focused call says for each whether the player is a member, about to join, a former member or none. A
   *  failed call keeps the original reading unless an atomic Persona read is required. */
  private async checkAffiliations(out: ProfileOut, pack: LoadedPack, persona: Persona, signal: AbortSignal | undefined, operationId: string, verify?: () => void): Promise<ProfileOut['affiliations']> {
    const read = out.affiliations || [];
    const text = normalizeName(`${persona.name}\n${persona.description}`);
    const base = this.basePack();
    const orgs = [...pack.entities.values()].filter((e) => e.kind === 'organization' || e.kind === 'other');
    const named = (e: { name: string; aliases: string[] }) => [e.name, ...e.aliases].some((n) => [n, n.replace(/[们們]$/, '')].some((x) => { const k = normalizeName(x); return k.length >= 2 && text.includes(k); }));
    const readOf = (id: Id) => read.find((a) => a.existing_id === id || (a.name && pack.entities.get(id)?.name === a.name.trim()));
    const ids = uniq([...read.map((a) => (a.existing_id && pack.entities.has(a.existing_id) ? a.existing_id : null)).filter((x): x is Id => !!x),
      ...orgs.filter((e) => named(e) || base.entities.get(e.id)?.name !== e.name).map((e) => e.id)]).slice(0, 30);
    const own = read.filter((a) => a.name?.trim() && !(a.existing_id && pack.entities.has(a.existing_id)) && !ids.some((id) => readOf(id) === a));
    if (!ids.length && !own.length) return read;
    const index = this.current?.index || new WorldIndex(pack, reduceRecords(pack, []));
    const members = memberships(index, index.state.clock.lo);
    const asRead = (a?: ProfileOut['affiliations'][number]) => (a ? { status: a.status, role: a.role || '' } : null);
    // The pack can itself use IDs such as own1. Only generated refs belong to this map.
    const personal = new Map<string, typeof own[number]>();
    let serial = 1;
    for (const a of own) {
      while (pack.entities.has('own' + serial)) serial++;
      personal.set('own' + serial++, a);
    }
    const cands = [
      ...ids.map((id) => { const e = pack.entities.get(id)!; return { ref: id, name: e.name, aliases: e.aliases, about: index.entityNote(id), members: (members.get(id) || []).slice(0, 20).map((m) => index.entityName(m)), read: asRead(readOf(id)) }; }),
      ...[...personal].map(([ref, a]) => ({ ref, name: a.name.trim(), aliases: [], about: (a.description || '').slice(0, 300), members: a.members || [], read: asRead(a) })),
    ];
    let res: { organizations: { ref: string; status: 'member' | 'joining' | 'former' | 'none'; role?: string; leads?: boolean; secrecy?: 'public' | 'restricted' | 'secret' }[] };
    try {
      const input = { persona: { name: persona.name, description: persona.description }, organizations: cands };
      res = await this.asked<typeof res>('affiliations', PROMPTS.affiliations, input, () => this.withTimeout(signal => callStructured<typeof res>(this.host.model, 'affiliations', PROMPTS.affiliations, input,
        { signal, operationId, log: (l) => this.debugLog('task', l), maxTokens: 3000 }), this.settings.taskTimeoutMs * 2, signal), verify && (answer => {
          verify();
          const pending = new Set(cands.map(c => c.ref));
          if (answer.organizations.some(o => !pending.delete(o.ref)) || pending.size)
            throw new EngineError('invalid_model_json', '组织归属的回答有遗漏、重复或未知编号，未更新本局身份。');
        }));
    } catch (e) {
      if (verify || (e as Error).name === 'AbortError') throw e;
      this.host.log('warn', `organizations of the Persona not checked: ${(e as Error).message}`);
      return read;
    }
    const verdict = new Map(res.organizations.map((o) => [o.ref, o]));
    const result: ProfileOut['affiliations'] = [];
    for (const c of cands) {
      const v = verdict.get(c.ref);
      const r = personal.get(c.ref) ?? readOf(c.ref);
      if (!v) { if (r) result.push(r); continue; }
      if (v.status === 'none') continue;
      result.push({ ...(r || { kind: 'organization' as const }), name: r?.name || c.name, existing_id: personal.has(c.ref) ? r?.existing_id ?? null : c.ref, status: v.status,
        role: v.role?.trim() || r?.role || '', leads: v.status === 'member' && !!(v.leads ?? r?.leads), secrecy: v.secrecy || r?.secrecy || 'public' });
    }
    return result;
  }

  /** The lorebook entries a Persona read would take as background now (titles; no model call, 100% read-only). Without a bound
   *  pack, with the given pack's world. */
  async previewProfileLore(packText?: string): Promise<string[]> {
    const pack = this.campaign() && !packText
      ? (await this.inspectPackReadOnly()).overlaid
      : (packText ? validatePackText(packText).loaded : (await this.inspectPackReadOnly()).overlaid);
    if (!pack) throw new EngineError('invalid_pack', 'the pack is not valid');
    const persona = this.persona();
    return loreFor((await this.host.lore?.entries()) || [], `${persona.name}\n${persona.description}`, pack).map((l) => `${l.title}${l.via === 'related' ? ' (related)' : ''}`);
  }

  // ---------------------------------------------------------------------------------------------
  // 本局设定: this game's changes of the world, and the lorebook entries and pack texts rewritten for them

  /** The changes in effect: the Persona's (marked lines first) and the user's own. */
  worldChanges(prof = this.playerProfile()?.profile): WorldChange[] {
    const c = this.campaign();
    return [
      ...(prof?.worldChanges || []).map((w) => ({ id: `wc_${textHash(w.text)}`, text: w.text, terms: w.terms, ...(w.alters ? { alters: w.alters } : {}), source: (w.marked ? 'marked' : 'persona') as WorldChange['source'] })),
      ...(c?.worldManual || []),
    ];
  }

  /** Stage a local overlay. Publish with the profile only after checking the pinned game again. */
  private async checkWorld(signal: AbortSignal | undefined, operationId: string, fresh = false, prof = this.playerProfile()?.profile): Promise<() => void> {
    const fence = this.captureMutationFence('mutate');
    const c = fence.campaignRef;
    if (!c) throw new EngineError('stale_response', '当前聊天未绑定世界织机。');
    const guard = this.host.model.captureWorldRead?.();
    const revision = c.revision, prev = c.worldSettings, manual = c.worldManual;
    const verify = () => {
      if (signal?.aborted) throw new EngineError('cancelled', '已停止核对本局设定。');
      this.assertMutationFence(fence, 'check_world');
      if (this.epoch !== fence.epoch || this.host.integrity() !== fence.integrity || c.revision !== revision ||
          c.worldSettings !== prev || c.worldManual !== manual)
        throw new EngineError('stale_response', '核对期间本局已变化，已停止更新。');
      guard?.();
    };
    verify();
    const changes0 = this.worldChanges(prof);
    // A pack synopsis cannot reverse a disposition, a scene in play, or a reference-only event.
    const protectedEvents = new Set(c.referenceOnlyEventIds || []);
    const protect = (o: { packEventId?: string; inProgressOf?: string; afterOf?: string }) => {
      if (o.packEventId) protectedEvents.add(o.packEventId);
      if (o.inProgressOf) protectedEvents.add(o.inProgressOf);
      if (o.afterOf) protectedEvents.add(o.afterOf);
    };
    // The pack's pre-game timeline is source material. Player actions after it are not.
    const bootstrap = new Set(c.bootstrapRecords.map(r => r.recordId));
    const protectRecord = (record: Pick<LedgerRecord, 'packEventId' | 'occurrences'>) => {
      protect(record);
      record.occurrences?.forEach(protect);
    };
    for (const record of c.ledgerRecords) if (!bootstrap.has(record.recordId)) protectRecord(record);
    for (const m of c.manualRecords || []) protectRecord(m.record);
    const state = this.current?.replay.state;
    state?.dispositions.forEach((d, id) => { if (!bootstrap.has(d.recordId)) protectedEvents.add(id); });
    state?.occurrences.forEach(o => { if (!bootstrap.has(o.recordId)) protect(o); });
    const lockedEvent = (x: { kind: string; target?: string }) => x.kind === 'event' && !!x.target && protectedEvents.has(x.target);
    const locked = (prev?.overrides || []).filter(o => o.edited || lockedEvent(o) ||
      (o.kind === 'lore' && o.action === 'disable' && o.reason === LOCAL_LORE_MUTE_REASON));
    const pinned = new Set(locked.map(worldTarget));
    const edited = (prev?.additions || []).filter(a => a.edited);
    if (!changes0.length) return () => {
      verify();
      c.worldSettings = locked.length || edited.length
        ? { basis: '', at: this.host.now(), changes: [], overrides: locked, additions: edited, checked: { lore: 0, entities: 0, events: 0, generic: [] } }
        : undefined;
      this.overlayCache = null;
    };
    let lore: LoreEntry[];
    try { lore = (await this.host.lore?.entries()) || []; }
    catch {
      verify();
      throw new EngineError('provider_failure', '世界书暂时无法读取，已保留上次核对结果。请稍后再试。');
    }
    verify();
    const base = this.basePack();
    const changes = changes0.map((ch) => ({ ...ch, terms: termsFor(ch, lore, base) }));
    const search = searchTerms(changes, lore, base);
    const found = worldItems(search.use, lore, base);
    const generic = uniq([...found.generic, ...search.common]);
    const items = found.items.filter(it => !lockedEvent(it) && !pinned.has(worldTarget(it)));
    // an event's time and whether it comes before the game's start (live: the player's transfer into an organization,
    // decided now, was written into the organization's events of a year before)
    const origin = c.binding.originDate || null, start = c.binding.startTick;
    const span = new Map(base.timeIndex.map((x) => [x.id, x]));
    const timeOf = (it: (typeof items)[number]) => {
      const s = it.kind === 'event' && it.target ? span.get(it.target) : undefined;
      return s ? { time: formatTick(s.lo, origin), when: s.lo < start ? 'before the game starts' : 'after the game starts (still to come)' } : {};
    };
    const kindText = (it: (typeof items)[number]) => it.kind === 'lore' ? 'lorebook entry' : it.kind === 'entity' ? 'pack: who or what it is' : 'pack: event summary';
    const texts = changes.map(x => x.text);
    const memo = this.memo();
    const prompt = PROMPTS.world_check + (guard ? WORLD_REVIEW : '');
    const proof = PROMPTS.world_confirm + (guard ? WORLD_PROOF : '');
    // Retire pre-review verdicts. Isolate the optional protocol by game and branch.
    await memo?.asking('world_check', PROMPTS.world_check);
    const basis = memoKey('verified-world-v2', prompt, proof, texts, prof?.personaName || null,
      guard ? [c.sessionId, c.branchId, start] : null);
    const keyOf = (it: (typeof items)[number]) => memoKey(basis, worldTarget(it), it.title, it.text, timeOf(it));
    type Verdict = Omit<WorldCheckOut['items'][number], 'ref'>;
    const known: WorldCheckOut = { items: [] };
    const ask: typeof items = [];
    for (const it of items) {
      const v = memo && !fresh ? await memo.get<Verdict>(keyOf(it)) : undefined;
      if (v) known.items.push({ ...v, ref: it.ref }); else ask.push(it);
    }
    const addKey = memoKey(basis, 'additions');
    if (memo && !fresh) known.additions = await memo.get<NonNullable<WorldCheckOut['additions']>>(addKey);
    const batches = worldBatches(ask);
    const unchecked: NonNullable<WorldSettings['unchecked']> = [];
    const doubted: NonNullable<WorldSettings['rejected']> = [];
    const stopped = (e: unknown, batch: typeof items) => {
      verify();
      if (e instanceof EngineError && (e.kind === 'cancelled' || e.kind === 'stale_response')) throw e;
      const why = e instanceof EngineError && e.kind === 'provider_failure'
        ? this.tr('模型请求失败，已保留上次结果。', 'Model request failed. Previous result retained.')
        : this.tr('核对结果不完整或格式有误，已保留上次结果。', 'Review incomplete or invalid. Previous result retained.');
      unchecked.push(...batch.map(it => ({ title: it.title, kind: it.kind, why })));
    };
    const check = (b: typeof items, i: number) => callStructured<WorldCheckOut>(this.host.model, 'world_check', prompt, {
      game_start: formatTick(start, origin),
      changes: changes.map((x) => ({ id: x.id, text: x.text })),
      // the player by name only: what about them changes the world is in the changes (a summary of the whole Persona
      // is read anew with every start time, and would make every verdict a new question)
      player: prof ? { name: prof.personaName } : null,
      ...(batches.length > 1 ? { part: `${i + 1} of ${batches.length}` } : {}),
      additions_wanted: i === 0 && !known.additions,
      items: b.map((it) => ({ ref: it.ref, kind: kindText(it), title: it.title, ...timeOf(it), text: it.text })),
    }, { signal, operationId, log: (l) => this.debugLog('task', l), maxTokens: 12000 });
    if (memo && items.length) this.debugLog('task', { kind: 'world_check_memo', texts: items.length, known: items.length - ask.length, asked: ask.length, calls: batches.length });
    // No speculative calls. An ambiguous ref invalidates the batch before any second look or cache write.
    for (const [i, batch] of batches.entries()) {
      verify();
      let out: WorldCheckOut;
      try { out = await check(batch, i); }
      catch (e) { stopped(e, batch); continue; }
      verify();
      const wantsAdditions = i === 0 && !known.additions;
      if (!reviewRefs(batch, out, !!guard) || (guard && out.additions?.length &&
          (!wantsAdditions || out.additions.some(a => !supportedAddition(a, changes))))) {
        stopped(null, batch);
        continue;
      }
      const refs = new Map(batch.map(it => [it.ref, it]));
      for (const r of out.items) {
        const it = refs.get(r.ref)!;
        if (r.action !== 'keep') {
          const checked = worldResults([it], [{ items: [r] }]);
          if (!checked.overrides.length || (guard && checked.overrides[0].name && !r.untrue?.some(s => s.trim() && it.title.includes(s.trim())))) {
            doubted.push(...(checked.rejected.length ? checked.rejected :
              [{ title: it.title, kind: it.kind, reason: r.reason || '', why: this.tr('原文与改写内容对不上。', 'Unsupported rewrite.') }]));
            continue;
          }
          verify();
          let why: string | null;
          try {
            why = await this.secondLook(it, r, texts, formatTick(start, origin), prof?.personaName || null, timeOf(it), kindText(it), signal, operationId, proof, !!guard);
          } catch (e) { stopped(e, [it]); continue; }
          verify();
          if (why) {
            doubted.push({ title: it.title, kind: it.kind, reason: r.reason || '', why });
            continue;
          }
        }
        known.items.push(r);
      }
      // Do not use an empty first-batch answer to erase additions when its review failed.
      if (wantsAdditions && out.additions && !unchecked.length && !doubted.length) known.additions = out.additions;
    }
    verify();
    const decisions = new Map(known.items.map(r => [r.ref, r]));
    for (const it of ask) {
      const row = decisions.get(it.ref);
      if (!row) continue;
      const { ref: _ref, ...v } = row;
      await memo?.put(keyOf(it), row.action === 'keep' ? { action: 'keep' } : v, 'world_check');
    }
    if (known.additions) await memo?.put(addKey, known.additions, 'world_check');
    await this.flushMemo();
    return () => {
      verify();
      if (unchecked.length) this.notice('warn', this.tr(`本局设定有 ${unchecked.length} 条未完成核对。请先查看原因和用量，再决定是否重新检查。`,
        `Review incomplete for ${unchecked.length} entries. Check the reasons and usage before trying again.`));
      const res = worldResults(items, [known]);
      const pending = new Set(items.filter(it => !decisions.has(it.ref)).map(worldTarget));
      const overrides = [...res.overrides, ...(prev?.overrides || []).filter(o => pinned.has(worldTarget(o)) || pending.has(worldTarget(o)))];
      const additions = known.additions === undefined ? prev?.additions || [] :
        [...res.additions.filter(a => !edited.some(p => p.id === a.id)), ...edited];
      c.worldSettings = {
        basis: hashObject(changes.map((x) => [x.text, x.terms])), at: this.host.now(), changes, overrides, additions,
        checked: { lore: items.filter((x) => x.kind === 'lore').length, entities: items.filter((x) => x.kind === 'entity').length, events: items.filter((x) => x.kind === 'event').length, generic },
        ...(res.rejected.length || doubted.length ? { rejected: [...res.rejected, ...doubted] } : {}),
        ...(unchecked.length ? { unchecked } : {}),
      };
      this.overlayCache = null;
      c.configRevisions.push({ at: this.host.now(), summary: this.tr(`本局设定已检查：${changes.length} 处改动，读了 ${items.length} 条，改写或停用 ${overrides.length} 条，新增 ${additions.length} 条`,
        `This game's world checked: ${changes.length} change(s), ${items.length} text(s) read, ${overrides.length} rewritten or disabled, ${additions.length} added`) });
    };
  }

  /** A rejected proposal returns the reason. Unavailable reviews must propagate as unchecked.
   *  The model must quote the change's own words about what the text's untrue words are about (checked here). */
  private async secondLook(it: { title: string; text: string }, r: WorldCheckOut['items'][number], changes: string[], gameStart: string, player: string | null,
    time: { time?: string; when?: string }, kind: string, signal: AbortSignal | undefined, operationId: string, proof: string, complete: boolean): Promise<string | null> {
    const input = { game_start: gameStart, changes, player: player ? { name: player } : null, text: { kind, title: it.title, ...time, text: it.text },
      untrue: r.action === 'disable' ? ['(the whole text: it is about something that does not exist in this game)'] : (r.untrue || []), proposed: r.action,
      ...(r.action === 'replace' ? { replacement: { content: r.content || it.text, name: r.name || it.title } } : {}) };
    const out = await callStructured<{ about?: string; change_says?: string; ok: boolean; why?: string }>(this.host.model, 'world_confirm', proof, input,
      { signal, operationId, log: (l) => this.debugLog('task', l), maxTokens: 600 });
    if (out.ok && quotesChanges(out.change_says || '', changes, complete)) return null;
    return this.tr(`再看一次：${out.ok ? '引用的改动原文对不上' : String(out.why || '这条改动并不让原文这几个字不成立')}`, `On a second look: ${out.ok ? 'the change it quoted is not one of the changes' : String(out.why || 'the change does not make these words untrue')}`).slice(0, 300);
  }

  private readonly worldRechecks = new WeakMap<CampaignData, Promise<void>>();
  /** Rechecking the source texts is not a transcript reconciliation. Keep the live replay and ledger intact. */
  async recheckWorld(): Promise<void> {
    const active = this.campaign();
    if (!active) throw new EngineError('invalid_input', '当前聊天未绑定世界织机。');
    const running = this.worldRechecks.get(active);
    if (running) return running;
    const job = this.runScopedCampaignMutation('mutate', 'recheck_world', async ({ campaign: c, saveNow }) => {
      const publish = await this.checkWorld(undefined, 'world', true);
      publish();
      await saveNow();
      if (this.current && c.enabled) this.current.index = this.readIndex(this.pack(), this.current.replay.state);
      this.emit();
    });
    this.worldRechecks.set(active, job);
    try { await job; } finally { this.worldRechecks.delete(active); }
  }

  /** The user's own changes (panel): replaced as a whole; checked again with 重新检查. */
  async setWorldManual(texts: string[]): Promise<void> {
    if (!this.campaign()) return;
    return this.runScopedCampaignMutation('mutate', 'set_world_manual', async ({ campaign: c, saveNow }) => {
      const next = texts.map((t) => t.trim()).filter(Boolean).map((text) => ({ id: `wm_${textHash(text)}`, text, terms: [], source: 'manual' as const }));
      if (JSON.stringify(c.worldManual ?? []) === JSON.stringify(next)) return;
      c.worldManual = next;
      await saveNow();
    });
  }

  /** Batch-set per-chat silent lorebook disables without touching original worldbook files on disk. */
  async setLocalLoreDisables(items: { book: string; uid: string | number; title: string; content: string; disable: boolean; reason?: string }[]): Promise<{ added: number; removed: number; total: number }> {
    if (!this.campaign()) throw new EngineError('invalid_input', '当前聊天未绑定世界织机。');
    return this.runScopedCampaignMutation('mutate', 'set_local_lore_disables', async ({ campaign: c, saveNow }) => {
      const hostMeta = this.host as HostPort & { loreAppliesOverrides?: boolean };
      const loreMuteUnsupported = hostMeta.loreAppliesOverrides === false || this.host.lore?.appliesOverrides === false;
      if (loreMuteUnsupported && items.some((it) => it.disable)) {
        throw new EngineError('invalid_input', '当前酒馆版本过旧，不支持本局静默屏蔽，请更新至最新版酒馆。');
      }
      const prevConfigRevisions = c.configRevisions.slice();
      const ws = c.worldSettings ? deepClone(c.worldSettings) : {
        basis: '', at: this.host.now(), changes: [], overrides: [], additions: [],
        checked: { lore: 0, entities: 0, events: 0, generic: [] },
      };
      let added = 0, removed = 0;
      const match = (o: WorldOverride, book: string, uid: string | number) =>
        o.kind === 'lore' && o.book === book && String(o.uid) === String(uid);
      for (const item of items) {
        const idx = ws.overrides.findIndex((o) => match(o, item.book, item.uid));
        if (item.disable) {
          const hash = textHash(item.content);
          const next: WorldOverride = {
            id: idx >= 0 ? ws.overrides[idx].id : `lm_${textHash(`${item.book}|${item.uid}`)}`,
            kind: 'lore',
            book: item.book,
            uid: item.uid,
            title: item.title || `#${item.uid}`,
            action: 'disable',
            content: '',
            original: item.content.slice(0, 160),
            originalHash: hash,
            reason: item.reason || LOCAL_LORE_MUTE_REASON,
            edited: true,
          };
          if (idx >= 0) {
            const cur = ws.overrides[idx];
            if (cur.action !== 'disable' || cur.originalHash !== hash || cur.reason !== next.reason) {
              ws.overrides[idx] = next;
              added++;
            }
          } else {
            ws.overrides.push(next);
            added++;
          }
        } else if (idx >= 0 && ws.overrides[idx].action === 'disable') {
          ws.overrides.splice(idx, 1);
          removed++;
        }
      }
      if (!added && !removed) {
        const total = (c.worldSettings?.overrides || []).filter((o) => o.kind === 'lore' && o.action === 'disable').length;
        return { added: 0, removed: 0, total };
      }
      ws.at = this.host.now();
      const empty = !ws.overrides.length && !ws.additions.length && !ws.changes.length && !ws.rejected?.length && !ws.unchecked?.length;
      c.worldSettings = empty ? undefined : ws;
      this.overlayCache = null;
      c.configRevisions = [...prevConfigRevisions, {
        at: this.host.now(),
        summary: this.tr(`本局世界书静默屏蔽已更新：新增屏蔽 ${added} 条，恢复 ${removed} 条（不改原世界书文件）`,
          `Per-chat lorebook mute updated: +${added} disabled, -${removed} restored (source files untouched)`),
      }];
      await saveNow();
      if (c.enabled && this.packCache?.hash === c.packHash) {
        await this.refreshLocalReplayAndPersist(c, this.packCache.loaded, saveNow, 'world_settings');
      } else {
        this.emit();
      }
      const total = (c.worldSettings?.overrides || []).filter((o) => o.kind === 'lore' && o.action === 'disable').length;
      return { added, removed, total };
    });
  }

  /** Edit (content; empty disables) or remove (null) one override or addition by hand. */
  async editWorld(id: string, content: string | null): Promise<void> {
    if (!this.campaign()?.worldSettings) return;
    return this.runScopedCampaignMutation('mutate', 'edit_world', async ({ campaign: c, saveNow }) => {
      const ws = c.worldSettings;
      if (!ws) return;
      const beforeJson = JSON.stringify(ws);
      if (content === null) {
        ws.overrides = ws.overrides.filter((o) => o.id !== id);
        ws.additions = ws.additions.filter((a) => a.id !== id);
      } else {
        const o = ws.overrides.find((x) => x.id === id);
        if (o) Object.assign(o, { action: content.trim() ? 'replace' : 'disable', content: content.trim(), edited: true });
        const a = ws.additions.find((x) => x.id === id);
        if (a) Object.assign(a, { content: content.trim(), edited: true });
      }
      if (JSON.stringify(ws) === beforeJson) return;
      this.overlayCache = null;
      await saveNow();
      if (c.enabled && this.packCache?.hash === c.packHash) {
        await this.refreshLocalReplayAndPersist(c, this.packCache.loaded, saveNow, 'world_settings');
      } else {
        this.emit();
      }
    });
  }

  /** What the host's lore scan does in this chat: entries replaced or disabled by book and uid (only while the
   *  original is the text they were written from) and entries added. Nothing when the engine is off here. */
  loreScan(): { overrides: Map<string, WorldOverride>; additions: WorldAddition[] } | null {
    const c = this.campaign();
    if (!c?.enabled || !c.worldSettings) return null;
    return { overrides: loreOverrideMap(c.worldSettings), additions: c.worldSettings.additions };
  }
  /** Set by the host after each lore scan: overrides applied, and those whose original changed since. */
  loreApplied: { applied: number; stale: string[]; at: number } | null = null;
  /** 本局设定 for the panel: the changes in effect (with the search words of the last check), the user's own, what was
   *  checked and every override (stale: its lorebook original changed since — seen in the last scan). */
  worldView() {
    const c = this.campaign();
    if (!c?.integration) return null;
    const ws = c.worldSettings;
    const terms = new Map((ws?.changes || []).map((x) => [x.text, x.terms]));
    const stale = new Set(this.loreApplied?.stale || []);
    // an event still to come is a spoiler (the panel shows it only with 显示剧透)
    const st = this.current?.replay.state;
    const clock = st?.clock.lo ?? c.binding.startTick;
    const span = new Map(this.basePack().timeIndex.map((x) => [x.id, x]));
    const future = (o: WorldOverride) => o.kind === 'event' && !!o.target && !st?.dispositions.has(o.target) && (span.get(o.target)?.hi ?? -Infinity) >= clock;
    return {
      changes: this.worldChanges().map((x) => ({ ...x, terms: terms.get(x.text) || x.terms })),
      manual: (c.worldManual || []).map((x) => x.text),
      checked: ws?.checked || null,
      overrides: (ws?.overrides || []).map((o) => ({ ...o, stale: o.kind === 'lore' && stale.has(o.title), future: future(o) })),
      additions: ws?.additions || [],
      rejected: ws?.rejected || [],
      unchecked: ws?.unchecked || [],
      loreHook: this.loreHook(),
    };
  }

  /** Whether the host applies the rewritten entries in its own lore scan (else the GM is told them). */
  private loreHook(): boolean { return !!this.host.lore?.appliesOverrides; }
  private worldLoreSection(): string | undefined {
    const ws = this.campaign()?.worldSettings;
    const lore = (ws?.overrides || []).filter((o) => o.kind === 'lore' && !(o.action === 'disable' && o.reason === LOCAL_LORE_MUTE_REASON));
    if (this.loreHook() || (!lore.length && !ws?.additions.length)) return undefined;
    const lines = [...lore.map((o) => `- ${o.title}: ${o.action === 'disable' ? '(does not apply in this game)' : o.content}`), ...(ws?.additions || []).map((a) => `- ${a.title}: ${a.content}`)];
    return `LOREBOOK IN THIS GAME (these lorebook entries read as follows in this game; where the lorebook says otherwise, this holds):\n${lines.join('\n')}`;
  }

  // Build read models after replay, without changing the evidence used by the transcript and SQL index.
  private readIndexForIdentity(pack: LoadedPack, state: WorldState, identity: CampaignData['playerIdentity'], packHash?: string) {
    const raw = new WorldIndex(pack, state);
    const protectedIds: Id[] = [];
    if (raw.playerId) protectedIds.push(raw.playerId);
    if (identity?.playerId) protectedIds.push(identity.playerId);
    if (identity?.sourceId) protectedIds.push(identity.sourceId);
    const canonical = projectCanonicalEntities(raw, { protectedIds });
    return identity ? projectPlayerIdentity(canonical, { packHash: packHash ?? pack.hash, playerIdentity: identity }) : canonical;
  }

  private readIndex(pack: LoadedPack, state: WorldState) {
    const c = this.campaign();
    return this.readIndexForIdentity(pack, state, c?.playerIdentity, c?.packHash);
  }

  playerIdentityView() {
    const c = this.campaign(), idx = this.current?.index, playerId = idx?.playerId;
    if (!c || !idx || !playerId || c.chatId !== this.host.chatId() || c.packHash !== idx.pack.hash) return null;
    return { playerId, playerName: idx.entityName(playerId), sourceId: playerIdentitySource(idx),
      candidates: identityCandidates(idx) };
  }

  async setPlayerIdentity(sourceId: string | null, expected: CampaignData): Promise<void> {
    const chat = this.host.chatId(), revision = expected.revision, link = expected.playerIdentity;
    // Luker rotates the concurrency token at each save. Compare the live token across
    // this operation only. The token kept when the campaign was bound can be much older.
    const integrity = this.host.integrity(), epoch = this.epoch;
    if (this.isBusy() || this.reconcileAbort) throw Error('请等待本轮结束后再调整玩家身份。');
    await this.exclusive(async () => {
      const c = this.campaign(), current = this.current;
      if (!chat || !c?.enabled || c !== expected || c.chatId !== chat || this.host.chatId() !== chat ||
          integrity !== this.host.integrity() || epoch !== this.epoch || c.revision !== revision || link !== c.playerIdentity)
        throw Error('聊天或存档版本已变化，请重新打开玩家身份再核对。');
      if (this.host.isWriter && !this.host.isWriter()) throw Error('另一页面正在管理本局，请在该页面操作。');
      if (this.isBusy() || c.pendingTransaction || c.recoveryState.status === 'unsaved')
        throw Error('有操作尚未保存，请等本局就绪后重新打开。');
      if (!current || current.replay.issue || current.replay.fingerprint !== c.transcriptFingerprint ||
          earliestChange(c.manifest, this.host.readTranscript()) !== -1)
        throw Error('聊天内容和已读取的记录不一致，请先在检查面板核对最新楼层。');
      const view = this.playerIdentityView();
      if (!view || view.playerId !== this.playerProfile()?.profile.playerId)
        throw Error('玩家身份发生变化，请重新打开。');
      if (sourceId !== null && !view.candidates.some(row => row.id === sourceId))
        throw Error('请从本局可用的人物中选择。');
      if (view.sourceId === (sourceId ?? undefined)) return;
      if (sourceId && view.sourceId) throw Error('请先解除已有的身份关联。');
      const next = sourceId ? { playerId: view.playerId, sourceId, packHash: c.packHash } : undefined;
      const index = this.readIndexForIdentity(current.index.pack, current.replay.state, next, c.packHash);
      if (playerIdentitySource(index) !== next?.sourceId) throw Error('无法匹配本局身份，请重新打开。');
      const oldLog = c.configRevisions;
      if (next) c.playerIdentity = next;
      else delete c.playerIdentity;
      c.configRevisions = [...oldLog, { at: this.host.now(), summary: next ? '关联本局玩家身份 · '+next.sourceId : '解除本局玩家身份关联' }];
      try { await this.host.save(); }
      catch (error) {
        if (link) c.playerIdentity = link;
        else delete c.playerIdentity;
        c.configRevisions = oldLog;
        throw error;
      }
      if (this.campaign() === c && this.current === current && this.host.chatId() === chat) {
        this.current = { replay: current.replay, index };
        this.emit();
      }
    });
  }

  /** Previous swipes and saved interpretations always keep their original IDs. */
  private sceneView<T extends Interpretation | null | undefined>(value: T, index: WorldIndex): T {
    if (!value) return value;
    const hasCanon = Boolean(canonicalEntityMap(index)?.size);
    if (!hasCanon && !playerIdentitySource(index)) return value;
    const map = (ids: Id[]) => uniq(ids.map(id => playerIdentityId(index, canonicalEntityId(index, id))));
    return { ...value, sceneEntities: map(value.sceneEntities), present: value.present && map(value.present) };
  }

  /** The profile in effect for new turns (the latest revision), or null. */
  playerProfile(): ProfileRevision | null {
    const revs = this.campaign()?.playerProfiles;
    return revs?.length ? revs.reduce((a, b) => (b.rev > a.rev ? b : a)) : null;
  }

  /** New chats: read the Persona before the first turn and seed the player into the world. Afterwards, a changed
   *  Persona is reported once (the player chooses to update this game's identity or keep it). */
  private async ensureProfile(signal: AbortSignal | undefined, operationId: string, persist: () => Promise<void>): Promise<void> {
    const c = this.campaign();
    if (!c?.integration) return;
    const persona = this.persona();
    const latest = this.playerProfile();
    if (!latest) {
      if (!persona.name && !persona.description) return;
      this.setStatus('planning', 'Reading the Persona…');
      const { profile, runtimeEntities } = await this.readProfile(persona, null, signal, operationId);
      if (signal?.aborted || c !== this.campaign() || this.host.chatId() !== c.chatId) throw new EngineError('stale_response','建立玩家档案时聊天已变化。');
      const publish = await this.checkWorld(signal, operationId, false, profile);
      await this.flushMemo();
      publish();
      const rev: ProfileRevision = { rev: 1, afterMessageId: null, profile, createdAt: this.host.now() };
      c.playerProfiles = [rev];
      c.manualRecords = [...(c.manualRecords || []), { afterMessageId: null, record: seedRecord(profile, runtimeEntities, c.binding.startTick, 1), at: this.host.now() }];
      c.configRevisions.push({ at: this.host.now(), summary: `player profile read from the Persona "${persona.name}" (${persona.description.length} characters)` });
      await persist();
      return;
    }
    const h = personaHash(persona);
    if (!samePersona(latest.profile.personaHash, persona) && !samePersona(c.personaKeptHash, persona) && this.personaNoticeHash !== h) {
      this.personaNoticeHash = h;
      this.notice('warn', this.tr(`当前的 Persona（"${persona.name}"）和本局的玩家（"${latest.profile.personaName}"）不同。本局会保留原来的身份，直到你在世界织机面板里选「更新本局身份」（选「保留本局身份」则不再提示）。`,
        `The active Persona ("${persona.name}") differs from this game's player ("${latest.profile.personaName}"). This game keeps its identity until you choose Update this game's identity in the 世界织机 panel (or Keep this game's identity to stop this notice).`));
    }
  }
  private personaNoticeHash = '';
  /** The lorebook entries given with the last Persona read (titles; for the panel and tests). */
  lastProfileLore: string[] = [];
  private persona() { return this.host.persona(); }

  /** Whether the active Persona differs from this game's player profile (for the panel). */
  personaChanged(): boolean {
    const c = this.campaign();
    const latest = this.playerProfile();
    if (!c?.integration || !latest) return false;
    const p = this.persona();
    return !samePersona(latest.profile.personaHash, p) && !samePersona(c.personaKeptHash, p);
  }

  /** 更新本局身份: read the active Persona as a new profile revision, in effect from after the current last message
   *  (earlier messages keep the identity they were written with). */
  async updateIdentity(): Promise<void> {
    return this.runScopedCampaignMutation('mutate', 'update_identity', async ({ campaign: c, assertAlive, saveNow }) => {
      const prev = this.playerProfile();
      const persona = this.persona();
      const { profile, runtimeEntities } = await this.readProfile(persona, prev && prev.profile.personaName === persona.name ? prev.profile : null, undefined, 'identity');
      assertAlive('post_read_profile');
      const publish = await this.checkWorld(undefined, 'identity', false, profile);
      await this.flushMemo();
      assertAlive('post_check_world');
      publish();
      c.integration ||= { since: ENGINE_RELEASE };
      const last = this.host.readTranscript().filter((e) => e.role !== 'system').slice(-1)[0];
      const rev = (prev?.rev || 0) + 1;
      c.playerProfiles = [...(c.playerProfiles || []), { rev, afterMessageId: last ? last.messageId : null, profile, createdAt: this.host.now() }];
      const tick = this.current?.replay.state.clock.lo ?? c.binding.startTick;
      c.manualRecords = [...(c.manualRecords || []), { afterMessageId: last ? last.messageId : null, record: seedRecord(profile, runtimeEntities, tick, rev, prev?.profile || null), at: this.host.now() }];
      delete c.personaKeptHash;
      delete c.integrationCache;
      c.configRevisions.push({ at: this.host.now(), summary: `player identity updated from the Persona "${persona.name}" (revision ${rev})` });
      await saveNow();
      await this.reconcileInner('identity_updated', { allowModel: false });
    });
  }

  /** 重新评估 (尚未发生的可能接触): ask the world-reaction step again now, ignoring the cached result. Suggestions
   *  only — nothing is recorded; the next turn offers the GM one of the new ones. */
  private readonly reactionRechecks = new WeakMap<CampaignData, Promise<number>>();
  async refreshIntegration(): Promise<number> {
    const active = this.campaign();
    if (!active) throw new EngineError('invalid_input', '当前聊天未绑定世界织机。');
    const running = this.reactionRechecks.get(active);
    if (running) return running;
    const assertIdle = () => {
      if (this.opActive) throw new EngineError('incompatible_adapter', '世界织机 is working on a reply; try again when it is done.');
    };
    assertIdle();
    const job = this.runScopedCampaignMutation('mutate', 'refresh_integration', async ({ campaign: c, assertAlive, saveNow }) => {
      assertIdle();
      const prof = this.playerProfile();
      if (!this.current || !prof) throw new EngineError('incompatible_adapter', 'Narrative integration is not active in this chat.');
      const abort = new AbortController();
      this.opActive = { operationId: 'refresh_integration', abort, fences: null, op: 'normal' };
      try {
        this.setStatus('planning', 'Re-evaluating how the world may reach the player…');
        const cache = await this.integrate(this.current.index, prof.profile, null, null, abort.signal, 'refresh_integration', true);
        assertAlive('pre_publish');
        if (cache) c.integrationCache = cache;
        await saveNow();
        return cache?.opportunities.length ?? 0;
      } finally {
        this.pendingTurnMindPlans = null;
        this.opActive = null;
        if (this.campaign() === c && this.status.phase === 'planning') this.setStatus('idle', '');
      }
    });
    this.reactionRechecks.set(active, job);
    try { return await job; } finally { this.reactionRechecks.delete(active); }
  }

  /** 保留本局身份: keep this game's identity although the active Persona differs. */
  async keepIdentity(): Promise<void> {
    if (!this.campaign()) return;
    return this.runScopedCampaignMutation('mutate', 'keep_identity', async ({ campaign: c, saveNow }) => {
      const nextHash = personaHash(this.persona());
      if (c.personaKeptHash === nextHash) return;
      c.personaKeptHash = nextHash;
      await saveNow();
      this.emit();
    });
  }

  /** What the player's message may decide about: their decisions so far, recent contacts, and the events and
   *  storylines near now (ids for the scope of an engagement statement). */
  private engagementContext(index: WorldIndex, profile: PlayerProfile, tick: number) {
    const pack = index.pack;
    const near = integrationCandidates(index, profile, tick, { focus: this.campaign()?.focusEvents || [] });
    const contactEvents = index.state.contacts.slice(-8).filter((k) => k.scopeKind === 'event').map((k) => k.scopeRef);
    const evIds = uniq([...near.map((x) => x.event.id), ...contactEvents]).filter((id) => pack.events.has(id));
    const arcIds = uniq(evIds.map((id) => pack.events.get(id)!.arc_id).filter(Boolean) as Id[]);
    const contacts = index.state.contacts.slice(-8);
    // faction scopes: the player's own organizations, whoever reached them lately, the organizations in nearby events
    const mine = playerOrgs(index, profile, tick);
    const orgIds = uniq([...mine.map((o) => o.id), ...contacts.flatMap((k) => k.actors), ...evIds.flatMap((id) => pack.events.get(id)!.entity_ids)])
      .filter((id) => index.entityKind(id) === 'organization');
    return {
      player_entity: { id: profile.playerId, name: profile.personaName },
      decisions: engagementView(index.state, pack, { sideLines: this.campaign()?.sideLines }).lines(tick),
      recent_contacts: contacts.map((k) => ({ id: k.recordId, ...contactStatus(index.state, k, tick), kind: k.contactKind, about: k.scopeLabel, scope: `${k.scopeKind}:${k.scopeRef}`, by: k.actors.map((a) => ({ id: a, name: index.entityName(a) })), quote: k.quote })),
      events: evIds.map((id) => { const e = pack.events.get(id)!; return { id, title: e.title, arc_id: e.arc_id }; }),
      arcs: arcIds.map((id) => { const a = pack.pack.arcs.find((x) => x.id === id); return { id, title: a?.title || id }; }),
      organizations: orgIds.slice(0, 24).map((id) => ({ id, name: index.entityName(id), player_member: mine.some((o) => o.id === id && isIn(o)) })),
    };
  }

  /** The profile that applies to a message of the transcript (older messages keep their own identity). */
  private profileFor(entry: SourceEntry | null): ProfileRevision | null {
    const c = this.campaign();
    if (!c?.playerProfiles?.length) return null;
    const entries = this.host.readTranscript();
    const pos = entry ? entries.findIndex((e) => e.messageId === entry.messageId) : entries.length;
    return profileAt(c.playerProfiles, entries, pos < 0 ? entries.length : pos);
  }

  /** How the world may react to the player now: candidates -> integrate task (cached by what it depends on) ->
   *  checked suggestions. Failures leave this turn without a suggestion; the player's decisions still apply. */
  private async integrate(index: WorldIndex, profile: PlayerProfile, userEntry: SourceEntry | null, jumpTo: number | null, signal: AbortSignal, operationId: string, force = false): Promise<IntegrationCache | null> {
    const c = this.campaign()!;
    const guard = this.host.model.captureReactionRead?.();
    const fence = this.captureMutationFence('mutate');
    const previous = c.integrationCache;
    const verify = () => {
      if (signal.aborted) throw new EngineError('cancelled', '已停止重新评估世界反应。');
      this.assertMutationFence(fence, 'integrate');
      if (this.epoch !== fence.epoch || this.host.integrity() !== fence.integrity || c.integrationCache !== previous)
        throw new EngineError('stale_response', '评估期间剧情或已有建议发生变化，未采用迟到的回答。');
      guard?.();
    };
    verify();
    const tick = index.state.clock.lo;
    const focus = c.focusEvents || [];
    const candidates = integrationCandidates(index, profile, tick, { jumpTo, focus });
    const quiet = this.settings.quietDayJobs && jumpTo === null && quietDay(index, tick);
    const key = sha256(JSON.stringify([integrationKey(index, profile, candidates, focus, jumpTo, quiet), this.hardAnchorPolicy(), 'reactions-v2', !!guard]));
    if (!force && c.integrationCache?.key === key) return c.integrationCache;
    const eng = engagementView(index.state, index.pack, { sideLines: c.sideLines });
    const withIds = uniq(candidates.flatMap((x) => x.event.entity_ids));
    // 重新评估 keeps the contacts about the event under way and about 优先 matters exactly as they are (still possible:
    // not made, not past, its event not settled, not refused since) and asks only for the other matters.
    const underWay = underWayEvents(index.state);
    const pref = new Set(c.preferredScopes || []);
    const kept = force ? (c.integrationCache?.opportunities || []).filter((o) => (!o.sideJob || quiet) && (aboutUnderWay(o, index, underWay) || pref.has(`${o.scopeKind}:${o.scopeRef}`))
      && !suspendedOffer(index, o, tick) && !index.state.contacts.some((x) => x.opportunityId === o.id) && !(o.latest !== null && o.latest < tick)
      && !(o.targetEventId && index.state.dispositions.has(o.targetEventId)) && !eng.blockedBy({ eventId: o.targetEventId, scopeKind: o.scopeKind, scopeRef: o.scopeRef, actors: o.actors }, tick)) : [];
    const keptScopes = new Set(kept.map((o) => `${o.scopeKind}:${o.scopeRef}`));
    // the small matters the player was actually brought (records: they follow edits, swipes and deletes), so the next one differs
    const recentJobs = index.state.contacts.filter((k) => k.sideJob).slice(-8).map((k) => `${k.actors.map((a) => index.entityName(a)).join(', ') || k.scopeLabel}: ${k.job || k.quote}`.slice(0, 300));
    const schTick = jumpTo ?? tick;
    const schSummary = schedulesForIntegrate(index, schTick, c.binding.originDate || null);
    const schActors = schSummary
      ? (() => {
          const r = resolveSchedulesAt(index.state, schTick);
          return [...r.active, ...r.recentlyEnded, ...r.upcoming].flatMap((s) => s.actors);
        })()
      : [];
    const out = await this.withTimeout(signal => callStructured<IntegrateOut>(this.host.model, 'integrate', PROMPTS.integrate, {
      now: { label: formatTick(tick, c.binding.originDate || null), ...fromTick(tick) },
      ...(jumpTo !== null ? { time_jump_to: formatTick(jumpTo) } : {}),
      player_input: this.ooc(userEntry?.text).story,
      recent_scene: this.recentSituation(index),
      player: playerContext(index, profile, tick, { historyWith: withIds }),
      candidate_events: candidates.map((x) => candidateInput(index, x, tick, eng.blockedBy({ eventId: x.event.id }, tick), profile, this.hardAnchorPolicy())),
      engagement: eng.lines(tick),
      recent_contacts: index.state.contacts.slice(-8).map((k) => ({ id: k.recordId, ...contactStatus(index.state, k, tick), kind: k.contactKind, about: k.scopeLabel, scope: `${k.scopeKind}:${k.scopeRef}`, by: k.actors.map((a) => index.entityName(a)), quote: k.quote, ...(jobLapsed(index.state, k, tick) ? { lapsed: true } : {}) })),
      focus: focus.filter((f) => index.pack.events.has(f)).map((f) => ({ id: f, title: index.pack.events.get(f)!.title })),
      ...(c.preferredScopes?.length ? { preferred: c.preferredScopes } : {}),
      ...(c.avoidedScopes?.length ? { avoided: c.avoidedScopes } : {}),
      ...(grudgesNow(index.state).length ? { grudges: grudgesForReview(index) } : {}),
      ...(schSummary ? { schedules: schSummary } : {}),
      ...(quiet ? { quiet_day: true } : {}),
      ...(recentJobs.length ? { recent_jobs: recentJobs } : {}),
      ...(kept.length ? { already_kept: kept.map((o) => ({ scope: `${o.scopeKind}:${o.scopeRef}`, about: o.scopeLabel, contact: o.contact })) } : {}),
      registry: this.registry(index, `${userEntry?.text || ''} ${candidates.map((x) => x.event.title).join(' ')}`, [...withIds, ...playedProfile(index, profile).relationships.map((r) => r.entityId).filter(Boolean) as Id[], ...playLinks(index, profile, 16), ...grudgesNow(index.state).map((g) => g.holder), ...schActors], { notes: true }),
    }, { signal, operationId, log: (l) => this.debugLog('task', l), maxTokens: 8000 }), this.settings.taskTimeoutMs * 4, signal);
    verify();
    const checked = checkOpportunities(out, index, profile, candidates, tick, quiet, !!guard);
    if (guard && out.opportunities.length && !checked.valid.length)
      throw new EngineError('invalid_model_json', '世界反应与本局记录不符，已保留原建议。');
    const dropped = [...checked.dropped, ...checked.valid.filter((o) => keptScopes.has(`${o.scopeKind}:${o.scopeRef}`)).map((o) => ({ id: o.id, reason: `${o.scopeLabel} is kept as it was` }))];
    const valid = withRequired([...kept, ...checked.valid.filter((o) => !keptScopes.has(`${o.scopeKind}:${o.scopeRef}`))], index, profile, candidates, tick);
    const cache: IntegrationCache = { key, at: this.host.now(), tick, opportunities: valid, assessments: (out.assessments || []).slice(0, 30), dropped };
    if (!force) c.integrationCache = cache;
    this.debugLog('integration', { candidates: candidates.map((x) => `${x.event.id}:${x.status}`), valid: valid.map((o) => `${o.id} ${o.kind} ${o.scopeLabel}`), dropped });
    return cache;
  }

  // ---------------------------------------------------------------------------------------------
  // Planning helpers

  private async ensurePlan(index: WorldIndex, signal: AbortSignal, operationId: string,
    opts: { force?:boolean; situation?:string; affected?:Id[]; verify:()=>void }
  ): Promise<{ plan:PlanRevision|null; forced:boolean; trialRequested?:boolean }> {
    opts.verify();
    const c = this.campaign()!;
    const pack = this.pack();
    const state = index.state;
    const clock = state.clock.lo;
    const policy = this.hardAnchorPolicy();
    const previous=this.activePlan();
    let plan=previous;
    const affected=opts.affected ?? (c as CampaignData & { _affectedAnchors?:Id[] })._affectedAnchors ?? [];
    const pend = pendingHard(pack, state, policy, clock);
    if (!pend.length) {
      if (plan && (plan.status === 'active' || plan.status === 'stale')) plan.status = 'superseded';
      c.activePlanId = null;
      return { plan: null, forced: false };
    }
    let needs = !plan || plan.status === 'superseded' || affected.some(id=>pend.some(h=>h.event.id===id));
    if (plan) {
      // Refresh a copy. A rejected proposal must not overwrite the previous revision.
      const refreshed=refreshPlan(plan,state,clock,this.settings.readyWindowMinutes);
      if (refreshed.invalidated.length || plan.steps.some(s=>s.status==='enacted'&&!state.enactedSteps.has(s.step_id))
          || plan.protectedAnchorIds.some(id=>!pend.some(h=>h.event.id===id))) needs=true;
      plan=refreshed.plan;
    }
    if (plan && !needs) {
      // Deterministic triggers independent of the impact model: a protected anchor's prerequisite
      // changed truth value, or a diagnosed large-scale change requires forced convergence.
      const sig = preconditionSignature(pack, state, plan.protectedAnchorIds, clock);
      if (plan.preconditionSignature && sig !== plan.preconditionSignature) needs = true;
      if (plan.mode !== 'FORCED_CONVERGENCE' && diagnoseForced(pack, state, planScope(pack, state, [], policy), clock)) needs = true;
    }
    // P0: the planner knows the player as the player is now (profile, decisions, lasting state), not just a name.
    // A plan made for an older player context is replanned, even when the HARD situation did not change.
    const prof = c.integration ? this.profileFor(null) : null;
    const persona = this.persona();
    const player = prof ? playerContext(index, prof.profile, clock, { historyLimit: 12 }) : { name: persona.name, persona: persona.description };
    const pHash = playerContextHash(index, prof?.profile || null, persona);
    const samePlayer = plan?.playerContextHash === pHash;
    const conflicts=plan&&samePlayer&&plan.status!=='superseded'?conflictingRoutes(plan,index,clock,player):null;
    if (opts.force || !conflicts || conflicts.length) needs=true;
    if (!needs && plan) {
      plan.status='active';
      plan.sourcePrefixHash=this.current?.replay.fingerprint || plan.sourcePrefixHash;
      c.planRevisions=c.planRevisions.map(x=>x===previous?plan!:x);
      return {plan,forced:plan.mode==='FORCED_CONVERGENCE'};
    }
    const guard=this.host.model.capturePlanRead?.();
    const check=()=>{
      if(signal.aborted)throw new EngineError('cancelled','已停止生成剧情计划。');
      opts.verify();
      if(c!==this.campaign() || previous!==this.activePlan() || policy!==this.hardAnchorPolicy())
        throw new EngineError('stale_response','本局剧情已变化，未采用新计划。');
      try {guard?.();} catch {throw new EngineError('stale_response','连接或人设已变化，未采用新计划。');}
    };
    const facts = this.stateFacts(index, [...pack.entities.keys(), ...state.runtimeEntities.keys()], clock);
    const res = await runPlanning({
      port: this.host.model, pack, index, state, clockTick: clock, worldRevision: c.revision, prefixHash: this.current?.replay.fingerprint || '',
      affected:conflicts?.length?[...new Set([...affected,...conflicts])]:affected,
      previous:plan, retainIndependent:conflicts!==null, trial:!!guard, verify:check, maxOrdinary: this.settings.maxOrdinaryPlanner, allowForcedAttempt: this.settings.forcedPlannerAttempt,
      signal, operationId, readyWindow: this.settings.readyWindowMinutes, facts, player, log: (l) => this.debugLog('task', l),
      situation: opts.situation ?? this.recentSituation(index),
      // With narrative integration, 关注 contacts come from the integrate task (one policy for every way in); the
      // HARD planner only plans world obligations.
      interests: c.integration ? [] : focusedLive(pack, state, c.focusEvents || [], clock, 24 * 60, policy).filter((f) => !engagementView(state, pack, { sideLines: c.sideLines }).blockedBy({ eventId: f.event.id }, clock)).map((f) => ({ id: f.event.id, title: f.event.title, window: `${formatTick(f.lo)} – ${formatTick(f.hi)}`, original_route: f.event.summary })),
      // Only the planner's independent diagnosis can require extraordinary means.
      policy,
      allowTemporalTimeline: Boolean(
        state.temporal
        && (state.temporal.epoch > 0 || state.temporal.activeExcursion || state.temporal.ghostConduits.length > 0 || state.temporal.trialStubs.length > 0),
      ),
    });
    check();
    // While HARD events are ahead, a turn never goes on without a plan for them: no valid plan (or no valid JSON,
    // thrown by the call itself) fails the turn, and Retry plans again.
    if (!res.plan && (guard || res.errors.length)) throw new EngineError('narrative_validation_failure',
      '新计划与本局事实、约定或步骤要求不符，已保留上一版。请核对运行记录后再决定是否重试。');
    if (!res.plan) throw new EngineError('narrative_validation_failure', `The planner produced no valid plan (${res.errors.slice(-2).join(' | ') || 'no output'}). The turn does not go on without one; use Retry.`);
    for (const p of c.planRevisions) if (p.status === 'active' || p.status === 'stale') p.status = 'superseded';
    res.plan.preconditionSignature = preconditionSignature(pack, state, res.plan.protectedAnchorIds, clock);
    res.plan.playerContextHash = pHash;
    c.planRevisions.push(res.plan);
    c.planRevisions = c.planRevisions.slice(-10);
    res.plan.anchorPolicy = policy;
    c.activePlanId = res.plan.planId;
    delete (c as CampaignData & { _affectedAnchors?: Id[] })._affectedAnchors;
    delete (c as CampaignData & { _impactForced?: boolean })._impactForced;
    return { plan:res.plan, forced:res.forced, trialRequested:!!guard };
  }

  private impactRead(c: CampaignData, signal: AbortSignal) {
    const fence = this.captureMutationFence('mutate');
    const config = this.host.model.captureImpactRead?.();
    const view = this.current?.replay, revision = c.revision, policy = this.hardAnchorPolicy();
    const plan = this.activePlan(), manual = c.manualRecords, head = c.acceptedHead, token = c.saveToken;
    const fingerprint = replayFingerprint(this.host.readTranscript());
    const verify = () => {
      if (signal.aborted) throw new EngineError('cancelled', '已停止剧情影响评估。');
      this.assertMutationFence(fence, 'impact');
      if (c !== this.campaign() || this.current?.replay !== view || c.revision !== revision || c.acceptedHead !== head || c.saveToken !== token
          || this.epoch !== fence.epoch || this.host.integrity() !== fence.integrity || c.manualRecords !== manual
          || this.activePlan() !== plan || this.hardAnchorPolicy() !== policy || c.recoveryState.status !== 'ok'
          || replayFingerprint(this.host.readTranscript()) !== fingerprint)
        throw new EngineError('stale_response', '评估时本局或剧情已变化，未采用这次回答。');
      config?.();
    };
    verify();
    return { verify, fence, trial: !!config };
  }

  private async saveImpact(c: CampaignData, read: ReturnType<CanonEngine['impactRead']>,
    patch: Pick<CampaignData, 'interpretations' | 'manualRecords'>, affected: Id[], summary?: string) {
    read.verify();
    const pack = this.pack();
    const result = replay({
      pack, branchId:c.branchId, bootstrap:c.bootstrapRecords, entries:this.host.readTranscript(),
      store:patch.interpretations, manual:patch.manualRecords, skipMessageIds:c.binding.takeoverBaselineIds, readOnly:true,
    });
    if (result.issue || result.fingerprint !== this.current!.replay.fingerprint)
      throw new EngineError('stale_response', '本次影响评估与现有剧情不一致，已保留原计划。');
    const index = this.readIndex(pack,result.state);
    const { saveNow } = this.lockedMutation(read.fence, 'apply_impact');
    const plan = this.activePlan();
    Object.assign(c,patch);
    c.ledgerRecords = result.ledger;
    if (summary) c.configRevisions.push({at:this.host.now(), summary});
    if (plan && plan.status === 'active') plan.status = 'stale';
    if (affected.length) {
      const target = c as CampaignData & { _affectedAnchors?: Id[] };
      target._affectedAnchors = uniq([...(target._affectedAnchors || []), ...affected]);
    }
    delete c.integrationCache;
    await saveNow();
    this.current!.replay = result;
    this.current!.index = index;
    this.emit();
  }

  private async postCommitImpact(interp: Interpretation, signal: AbortSignal, operationId: string) {
    const c = this.campaign();
    if (!c || !this.current) return;
    const pack = this.pack();
    const idx = this.current.index;
    const state = this.current.replay.state;
    const policy = this.hardAnchorPolicy();
    const changedKeys = new Set<string>();
    const changedEntities = new Set<string>();
    for (const r of interp.records) for (const d of r.factsSetOrUnset) { changedKeys.add(`${d.entity_id}|${d.predicate}`); changedEntities.add(d.entity_id); }
    for (const r of interp.records) if (r.disposition && r.disposition !== 'occurred' && r.packEventId) pack.events.get(r.packEventId)?.outcomes.forEach((o) => changedKeys.add(`${o.entity_id}|${o.predicate}`));
    const verifiedOffPlanOccs: Occurrence[] = [];
    for (const r of interp.records) {
      if (r.enactedStepIds && r.enactedStepIds.length) continue;
      for (const o of r.occurrences || []) {
        if (!verifiedImpactSource(o, state.clock.lo)) continue;
        verifiedOffPlanOccs.push(o);
        for (const eid of [...o.actors, ...o.affected, ...o.locations]) changedEntities.add(eid);
        const textScan = `${o.title || ''} ${o.account || ''}`.trim();
        if (textScan) {
          for (const m of idx.scanEntities(textScan)) changedEntities.add(m.id);
        }
      }
    }
    const plan = this.activePlan();
    // Changes made by enacting the plan's own steps, with no canon deviation and no verified off-plan occurrence, are the plan working: nothing to assess.
    const deviating = interp.records.some((r) => r.disposition && r.disposition !== 'occurred');
    const offPlan = interp.records.filter((r) => !(r.enactedStepIds && r.enactedStepIds.length) && r.factsSetOrUnset.length);
    if (!deviating && !offPlan.length && !verifiedOffPlanOccs.length) return;
    const cand = impactCandidates(pack, plan, changedKeys, changedEntities, idx, state);
    const impactConv = c.convergence && c.convergence.worlds.length > 1 ? sanitizeConvergenceConfig(c.convergence) ?? null : null;
    const impactIsMultiWorld = Boolean(impactConv && impactConv.worlds.length > 1);
    const activeRipples = impactIsMultiWorld
      ? propagateCrossWorldRipples(pack, state, impactConv, state.clock.lo, { policy })
      : [];
    const exposedHardIds = impactIsMultiWorld
      ? collectRippleExposedHardAnchors(activeRipples, 4)
      : [];
    const thisTurnOccIds = new Set<string>([
      ...verifiedOffPlanOccs.map((o) => o.occurrenceId),
      ...interp.records.flatMap((r) => (r.occurrences || []).map((o) => o.occurrenceId)),
    ]);
    let prevClock = -Infinity;
    if (impactIsMultiWorld && exposedHardIds.length > 0) {
      for (const rec of this.current.replay.ledger) {
        if (rec.commitId !== interp.commitId && rec.storyTime.lo > prevClock) {
          prevClock = rec.storyTime.lo;
        }
      }
    }
    const hasFreshRippleExposure = impactIsMultiWorld
      && exposedHardIds.length > 0
      && activeRipples.some(
        (r) =>
          r.arrived
          && r.exposedHardEventIds.length > 0
          && (thisTurnOccIds.has(r.sourceId) || (Number.isFinite(prevClock) && r.arrivalTick > prevClock && r.arrivalTick <= state.clock.lo)),
      );
    if (!cand.relevant && !hasFreshRippleExposure) return;
    const matchedAnchors = impactIsMultiWorld
      ? uniq([...cand.anchors, ...exposedHardIds]).filter((id) => isEventAllowedAtTick(id, impactConv, state.clock.lo))
      : cand.anchors;
    const enacted = new Set(interp.records.flatMap((r) => r.enactedStepIds || []));
    const makeHardRegisterEntry = (id: Id) => {
      const ev = pack.events.get(id)!;
      const rep = evaluateCausalErosion(pack, state, id, policy, state.clock.lo);
      return {
        id,
        title: ev.title,
        required: ev.required_description,
        deadline: ev.when.latest,
        effective_classification: rep.effective,
        erosion_status: rep.semantic?.status ?? (rep.tier === 'intact' ? 'intact' : rep.tier),
        ...(rep.reasons.length ? { erosion_reasons: rep.reasons.slice(0, 4) } : {}),
      };
    };
    const hardRegisterIds = uniq([
      ...pack.hardEvents.filter((id) => !state.dispositions.has(id) && !isReferenceOnly(pack,id) && (!impactConv || isEventAllowedAtTick(id, impactConv, state.clock.lo))),
      ...exposedHardIds.filter((id) => pack.events.has(id) && !state.dispositions.has(id) && !isReferenceOnly(pack,id) && (!impactConv || isEventAllowedAtTick(id, impactConv, state.clock.lo))),
    ]);
    const hardRegister = hardRegisterIds.map(makeHardRegisterEntry);
    const eligibleIds = new Set(hardRegisterIds);
    const candidateAnchors = matchedAnchors.filter(id=>eligibleIds.has(id));
    const arrived = activeRipples.filter(r=>r.arrived && r.arrivalTick <= state.clock.lo).slice(0,4);
    const read = this.impactRead(c,signal);
    const out = await this.withTimeout(signal => assessImpact(this.host.model, {
      accepted_changes: interp.records.flatMap((r) => r.factsSetOrUnset.map((d) => ({ entity_id: d.entity_id, predicate: d.predicate, op: d.op, value: d.op === 'unset' ? null : d.value, by_plan_step: (r.enactedStepIds || [])[0] || null, event: r.summary }))),
      accepted_occurrences: verifiedOffPlanOccs.map((o) => ({
        occurrence_id: o.occurrenceId,
        title: o.title,
        account: o.account.slice(0, 400),
        actors: o.actors,
        affected: o.affected,
        locations: o.locations,
        outcome: o.outcome,
      })),
      enacted_plan_steps: plan ? plan.steps.filter((x) => enacted.has(x.step_id)).map((x) => ({ step_id: x.step_id, action: x.action, serves_anchor: x.serves_anchor })) : [],
      deviations: interp.records.filter((r) => r.disposition && r.disposition !== 'occurred').map((r) => ({ event: r.packEventId, disposition: r.disposition, reason: r.dispositionReason })),
      plan: plan ? { assumptions: plan.assumptions, steps: plan.steps.map((s) => ({ step_id: s.step_id, action: s.action, serves_anchor: s.serves_anchor })) } : null,
      candidate_anchors: candidateAnchors,
      hard_register: hardRegister,
      ...(impactIsMultiWorld && activeRipples.length > 0
        ? {
            cross_world_ripples: arrived.map((r) => ({
              id: r.id,
              source_occurrence_id: r.sourceId,
              source_world: r.sourceWorldKey,
              target_world: r.targetWorldKey,
              link_kind: r.linkKind,
              radius: r.radius,
              max_visibility: r.maxVisibility,
              source_title: r.sourceTitle,
              source_summary: r.sourceSummary.slice(0, 180),
              exposed_hard_event_ids: r.exposedHardEventIds,
              preserved_heritage: Boolean(r.preservedHeritage),
            })),
          }
        : {}),
    }, signal, operationId, (l) => this.debugLog('task', l)), this.settings.taskTimeoutMs * 4, signal);
    read.verify();
    const checked = checkImpact(out, {
      pack, state, plan, policy, enacted, source:'impact', trial:read.trial,
      candidates:candidateAnchors, offered:verifiedOffPlanOccs.map(o=>o.occurrenceId), arrived,
      changes:offPlan.flatMap(r=>r.factsSetOrUnset),
      deviations:interp.records.flatMap(r=>r.packEventId && r.disposition && r.disposition!=='occurred' ? [r.packEventId] : []),
    });
    if (checked.rejected.length) this.debugLog('task', { kind:'causal_erosion_rejected', source:'impact', rejected:checked.rejected });
    if (!checked.anchors.length && !checked.accepted.length) return;
    const list = interpretationsFor(c.interpretations, interp.key);
    const mine = list.find(i=>i.commitId===interp.commitId);
    if (!mine || c.acceptedHead !== interp.commitId || !this.current.replay.applied.some(a=>a.interp.commitId===interp.commitId))
      throw new EngineError('stale_response','当前楼层已变化，未写入影响评估。');
    const next = {...mine};
    if (checked.accepted.length) {
      const erosionRec: RecordDraft = {
        recordId: newId('rec'),
        kind: 'causal_erosion',
        storyTime: { ...state.clock },
        sourceRefs: [],
        factsSetOrUnset: [],
        eventOccurrenceIds: [],
        visibility: { mode: 'secret', knower_ids: [] },
        summary: `Causal erosion (impact): ${checked.accepted.map((a) => `${a.eventId}=${a.status}`).join(', ')}`.slice(0, 300),
        evidenceKind: 'adjudication',
        triggerCommitId: interp.commitId,
        causalErosions: checked.accepted,
      };
      next.records = [...mine.records, erosionRec];
    }
    if (checked.major) {
      next.banner = { severity:'major', commitId:interp.commitId, reason:'verified_change', text:this.tr('严重历史偏离：已确认的变化影响了后续安排，下次推进时会重新核对。',
        'Major deviation: confirmed changes affect a future route. It will be checked on the next turn.') };
    }
    const interpretations = {...c.interpretations, [interp.key]:list.map(i=>i===mine ? next : i)};
    await this.saveImpact(c, read, {interpretations,manualRecords:c.manualRecords}, checked.anchors);
  }

  // ---------------------------------------------------------------------------------------------
  // Horae

  private async horaeBarrier(signal: AbortSignal): Promise<string> {
    const h = this.host.sceneTracker;
    if (!h) return '';
    let st = h.status();
    if (!st.available) return '';
    if (st.busy) await this.withTimeout(() => h.waitForIdle(this.settings.trackerWaitMs), this.settings.trackerWaitMs + 1000, signal).catch(() => false);
    st = h.status();
    if (st.staleIndexes.length) {
      // Supported repair: re-analyze affected messages once, then verify freshness.
      for (const i of st.staleIndexes.slice(0, 20)) { try { await h.reanalyze(i); } catch { /* verified below */ } }
      await this.withTimeout(() => h.waitForIdle(this.settings.trackerWaitMs), this.settings.trackerWaitMs + 1000, signal).catch(() => false);
      st = h.status();
    }
    if (st.staleIndexes.length || st.busy) {
      h.excludeFromPrompt?.(true);
      this.notice('warn', `${h.name} memory is stale for edited messages and could not be refreshed; it was excluded from this reply's prompt. Use ${h.name}'s re-analyze to repair it.`);
      return `${h.name} memory excluded for this reply (stale after edits).`;
    }
    h.excludeFromPrompt?.(false);
    return '';
  }

  // ---------------------------------------------------------------------------------------------
  // Backup, Rescue & Local-First Unsaved Emergency Copy (M30.1a)

  /** Build a dry-run-verified full backup (`canon-engine-backup`) or automatically downgrade to a clearly labeled
   *  rescue backup (`canon-engine-rescue-backup`) when the bound pack is missing or legacy-unreadable. 100% read-only. */
  exportBackupBundle(opts?: { forceRescue?: boolean }): BuildExportBackupOutcome {
    const c = this.campaign();
    if (!c) throw new EngineError('invalid_pack', 'no campaign');
    let loadedPack: LoadedPack | null = null;
    if (c.packSnapshot && !c.packRef) {
      const r = validatePack(c.packSnapshot);
      if (r.ok && r.loaded && r.loaded.hash === c.packHash) loadedPack = r.loaded;
    } else if (this.packCache && this.packCache.hash === c.packHash) {
      loadedPack = this.packCache.loaded;
    } else if (c.packSnapshot) {
      const r = validatePack(c.packSnapshot);
      if (r.ok && r.loaded && r.loaded.hash === c.packHash) loadedPack = r.loaded;
    }
    return buildExportBackupBundle({
      campaign: c,
      chatId: this.host.chatId(),
      integrity: this.host.integrity(),
      now: this.host.now(),
      entries: this.peekTranscript(),
      loadedPack,
      packOutcome: this.lastPackOutcome,
      forceRescue: opts?.forceRescue,
      lang: (this.settings as { uiLang?: string }).uiLang === 'en' ? 'en' : 'zh',
    });
  }

  exportBackup(): string {
    return this.exportBackupBundle().json;
  }

  recognizeImportFile(rawText: string): RecognizedCanonFile {
    return recognizeCanonFile(rawText);
  }

  /** L1 6-item read-only backup import preview (0 saves, 0 uploads, 0 model calls, 0 transcript/state mutations). */
  previewImportBackupReadOnly(rawText: string): ImportBackupPreview {
    return buildImportBackupPreview({
      rawText,
      currentChatId: this.host.chatId(),
      currentIntegrity: this.host.integrity(),
      currentCampaign: this.campaign(),
      entries: this.peekTranscript(),
    });
  }

  /** The in-memory manifest may already include the very turn that failed to save. */
  private emergencyFloors(raw?: readonly RawChatFloorForEmergency[]) {
    const entries = this.peekTranscript();
    const allFloors: RawChatFloorForEmergency[] = raw ? [...raw] : entries.map(e => ({
      floorIndex: e.index, messageId: e.ephemeralId ? null : e.messageId,
      variantId: e.ephemeralId ? null : e.variantId, name: e.name, role: e.role, text: e.text,
    }));
    const seen = new Set((this.campaign()?.manifest ?? []).map(m => JSON.stringify([m.messageId, m.variantId, m.contentHash])));
    const dirty = new Set(entries.filter(e => e.ephemeralId ||
      !seen.has(JSON.stringify([e.messageId, e.variantId, e.contentHash]))).map(e => e.index));
    const reply = [...allFloors].reverse().find(f => f.role === 'gm' && f.text.trim());
    const last = [...allFloors].reverse().find(f => f.role !== 'system' && f.text.trim());
    const targets = allFloors.filter(f => f === reply || f === last || (f.role !== 'system' && dirty.has(f.floorIndex)));
    return { allFloors, targets: targets.length ? targets : allFloors.slice(-1) };
  }

  /** Detached snapshot only. Never assign IDs, replay, or flush the source chat. */
  prepareRecoveryCopy(): CampaignData {
    const source = this.campaign();
    if (!source || this.isBusy() || this.changing || this.reconcileAbort || source.pendingTransaction ||
        this.hasPendingUnbindVerification()) throw Error('本轮尚未结束或解绑待核实，请先保留本地文件。');
    const copy = mintIndependentForkCampaign(source, source.chatId, null, this.peekTranscript(), this.host.now());
    if (copy.manualRecords?.length !== source.manualRecords?.length ||
        copy.assetJournal?.length !== source.assetJournal?.length ||
        copy.playerProfiles?.length !== source.playerProfiles?.length)
      throw Error('部分手动记录找不到对应消息。已停止另存，请保留本页和本机文件。');
    if (copy.recoveryState.status === 'unsaved') copy.recoveryState = { status: 'ok' };
    return copy;
  }

  private keepBlindBoundary(restored: CampaignData, active?: CampaignData | null) {
    if (active?.uiPreferences?.spoilers !== true || restored.uiPreferences?.spoilers !== true) {
      restored.uiPreferences = { ...restored.uiPreferences, spoilers: false };
    }
  }

  getUnsavedProtectionFingerprint(opts?: {
    unsavedDraftInput?: string;
    unsavedEditDraft?: string;
    rawFloors?: readonly RawChatFloorForEmergency[];
  }): string {
    const c = this.campaign();
    const { targets } = this.emergencyFloors(opts?.rawFloors);
    return computeUnsavedContentFingerprint({
      chatId: this.host.chatId(),
      sessionId: c?.sessionId ?? null,
      branchId: c?.branchId ?? null,
      isWriter: this.host.isWriter ? this.host.isWriter() : true,
      recoveryStatus: c?.recoveryState.status ?? 'unbound',
      unsavedDraftInput: opts?.unsavedDraftInput,
      unsavedEditDraft: opts?.unsavedEditDraft,
      unsavedFloors: targets,
    });
  }

  /** Export a local-first `canon-engine-unsaved-emergency` copy (privacy extras strictly OFF unless explicitly opted in; 0 server upload). */
  exportUnsavedEmergencyCopy(opts?: {
    privacy?: EmergencyPrivacyOptions;
    unsavedDraftInput?: string;
    unsavedEditDraft?: string;
    reason?: string;
    rawFloors?: readonly RawChatFloorForEmergency[];
  }): {
    payload: CanonUnsavedEmergencyPayload;
    json: string;
    checksum: string;
    unsavedFingerprint: string;
    suggestedFilename: string;
  } {
    const c = this.campaign();
    const { allFloors, targets } = this.emergencyFloors(opts?.rawFloors);
    return buildUnsavedEmergencyCopy({
      chatId: this.host.chatId(),
      integrity: this.host.integrity(),
      campaign: c,
      isWriter: this.host.isWriter ? this.host.isWriter() : true,
      now: this.host.now(),
      reason: opts?.reason || c?.recoveryState.reason || 'manual_emergency_export',
      allFloors,
      unsavedFloorIndices: targets.map(f => f.floorIndex),
      unsavedDraftInput: opts?.unsavedDraftInput,
      unsavedEditDraft: opts?.unsavedEditDraft,
      privacy: {
        includeReasoning: opts?.privacy?.includeReasoning === true,
        includeOtherSwipes: opts?.privacy?.includeOtherSwipes === true,
        includeNeighborContext: opts?.privacy?.includeNeighborContext === true,
      },
    });
  }

  async importBackup(
    text: string,
    opts?: {
      mode?: ImportModeChoice;
      expectedPreviewFingerprint?: string;
      switchToCopy?: boolean;
    },
  ): Promise<{ matchedMessages: number; total: number; mode: ImportModeChoice; newChatId?: string; pendingFloors: number }> {
    const navEpochAtStart = this.chatLoadEpoch;
    const pinnedAtStart = this.host.captureTarget
      ? this.host.captureTarget()
      : { chatId: this.host.chatId(), integrity: this.host.integrity() };
    const res = await this.runScopedCampaignMutation('replace', 'import_backup', async ({ fence, assertAlive, saveNow }) => {
      const rec = recognizeCanonFile(text);
      if (!rec.ok || rec.kind !== 'canon-engine-backup' || !rec.fullBackup || !rec.loadedPack) {
        if (rec.kind === 'version_too_new') {
          throw new EngineError('incompatible_adapter', rec.errorEn || 'backup was written by a newer storage version');
        }
        throw new EngineError('invalid_pack', this.tr(rec.errorZh || '不是有效的世界织机完整备份文件。', rec.errorEn || 'not a 世界织机 backup file'));
      }

      const entriesPeek = this.peekTranscript();
      const preview = buildImportBackupPreview({
        rawText: text,
        currentChatId: fence.chatId,
        currentIntegrity: this.host.integrity(),
        currentCampaign: fence.campaignRef,
        entries: entriesPeek,
      });
      if (!preview.ok) {
        throw new EngineError('invalid_pack', this.tr(preview.errorZh || '备份预览校验未通过', preview.errorEn || 'backup preview failed'));
      }
      if (opts?.expectedPreviewFingerprint && preview.previewFingerprint !== opts.expectedPreviewFingerprint) {
        throw new EngineError(
          'stale_response',
          this.tr('导入确认前当前聊天或存档已发生变化，请重新查看导入预览后再确认。', 'Chat or save changed after preview; re-check import preview before confirming.'),
        );
      }

      const chosenMode: ImportModeChoice = opts?.mode ?? preview.recommendedMode;
      if (chosenMode === 'restore_original' && !preview.identityCheck.sameOriginalChatAndBranch) {
        throw new EngineError(
          'configuration_conflict',
          this.tr('当前聊天与备份的原聊天或分支身份不一致，跨聊禁止沿用原存档身份；请改选「创建独立副本」或取消。', 'Cannot restore original identity into a different chat or branch; choose Fork independent copy instead.'),
        );
      }
      if (chosenMode === 'restore_original' && preview.firstDivergence.kind === 'unrelated_chat') {
        throw new EngineError(
          'configuration_conflict',
          this.tr('当前聊天与备份内容完全不同（0 连续匹配），禁止按「恢复原存档」覆盖；请回到原聊天或创建独立副本。', 'Current chat is completely unrelated to this backup; restore_original is blocked.'),
        );
      }

      const loaded = rec.loadedPack;
      const donorCamp = deepClone(rec.fullBackup.campaign);
      // Restoring content is never consent to reveal spoilers (including a new fork).
      this.keepBlindBoundary(donorCamp, fence.campaignRef);
      if ('convergence' in donorCamp) {
        const cleanConvergence = sanitizeConvergenceConfig(donorCamp.convergence);
        if (cleanConvergence) donorCamp.convergence = cleanConvergence;
        else delete donorCamp.convergence;
      }

      // Mode C: Migrate portable settings only onto the currently bound campaign (0 story overwrite!)
      if (chosenMode === 'migrate_settings_only') {
        const cur = fence.campaignRef;
        if (!cur) {
          throw new EngineError('invalid_pack', this.tr('当前对话尚未启用存档，无法仅迁移本局设定；请改选「创建独立副本」。', 'Current chat has no active campaign to migrate settings into; choose Fork independent copy.'));
        }
        const mergedSettingsCamp = applyPortableSettingsFromBackup(cur, donorCamp, this.host.now());
        this.host.setCampaign(mergedSettingsCamp);
        this.overlayCache = null;
        await saveNow({ activeCampaign: mergedSettingsCamp });
        this.emit();
        return {
          matchedMessages: preview.reusableProgress.reusableStoryFloors,
          total: entriesPeek.length,
          mode: 'migrate_settings_only' as ImportModeChoice,
          pendingFloors: 0,
        };
      }

      let storedRef: PackRef | undefined;
      if (this.host.packStore) {
        storedRef = await this.storePack(loaded);
        assertAlive('after_import_store_pack');
      }

      // Whenever the current chat ALREADY has ANY bound campaign (whether another save OR an older/newer state of
      // the SAME save, e.g. importing an old backup of Chat A back into Chat A with `fork_independent`),
      // `fork_independent` MUST ALWAYS create a brand-new independent chat file & identity and NEVER overwrite in place!
      if (fence.campaignRef !== null && chosenMode === 'fork_independent') {
        const forkCamp = mintIndependentForkCampaign(
          donorCamp,
          fence.chatId || donorCamp.chatId,
          this.host.integrity(),
          entriesPeek,
          this.host.now(),
        );
        if (storedRef) {
          forkCamp.packRef = storedRef;
          delete forkCamp.packSnapshot;
        } else {
          forkCamp.packSnapshot = deepClone(loaded.pack);
        }
        // Project 0-model replay + `pending_backfill` onto `forkCamp` BEFORE writing it to the new `.jsonl`,
        // so opening the new independent copy NEVER triggers silent automatic paid backfill (even for 1-5 floors)!
        const forkOverlaidPack = loaded;
        const { pendingFloors: forkPending } = this.projectLocalMaintenanceReplay(
          forkCamp,
          forkOverlaidPack,
          entriesPeek,
          'backup_import_fork',
          { readOnlyReplay: true },
        );
        if (!this.host.createIndependentChatCopy) {
          throw new EngineError(
            'incompatible_adapter',
            this.tr(
              '当前聊天已有绑定存档，且当前宿主环境不支持安全新建独立聊天文件。为保护当前原存档不被覆盖，已停止导入（请先新建空白聊天后再导入）。',
              'Current chat already has a bound campaign and this host cannot safely create a separate chat file; aborted without overwriting.',
            ),
          );
        }
        assertAlive('before_create_independent_copy');
        // Switch AFTER releasing `this.change` mutex so host `CHAT_CHANGED -> engine.onChatLoaded()` never deadlocks!
        const created = await this.host.createIndependentChatCopy({
          pinnedSourceTarget: fence.pinnedTarget,
          campaign: forkCamp,
          switchToCopy: !this.host.openChat && Boolean(opts?.switchToCopy),
        });
        if (!created.ok) {
          throw new EngineError('persistence_failure', created.detail);
        }
        return {
          matchedMessages: preview.floorCheck.exactPrefixCount,
          total: entriesPeek.length,
          mode: 'fork_independent' as ImportModeChoice,
          newChatId: created.newChatId,
          pendingFloors: forkPending,
        };
      }

      // Now safe to apply into current target chat (either `restore_original` on verified same chat/branch, or `fork_independent` on unbound/forked chat)
      const targetEntries = this.host.readTranscript();
      const targetCamp = chosenMode === 'fork_independent'
        ? mintIndependentForkCampaign(donorCamp, this.host.chatId() || donorCamp.chatId, this.host.integrity(), targetEntries, this.host.now())
        : (() => {
            const c = donorCamp;
            c.chatId = this.host.chatId() || c.chatId;
            c.integrity = this.host.integrity();
            c.pendingTransaction = null;
            return c;
          })();

      if (storedRef) {
        targetCamp.packRef = storedRef;
        delete targetCamp.packSnapshot;
      } else {
        targetCamp.packSnapshot = deepClone(loaded.pack);
        delete targetCamp.packRef;
      }

      this.resetPackAnomalyState();
      this.packCache = { hash: loaded.hash, loaded };
      this.lastPackOutcome = { status: 'ok', text: null, file: storedRef?.file, transient: false };
      this.overlayCache = null;
      this.host.setCampaign(targetCamp);
      const { pendingFloors } = await this.refreshLocalReplayAndPersist(targetCamp, loaded, saveNow, 'backup_import');
      this.bindingEpoch++;
      return {
        matchedMessages: preview.floorCheck.exactPrefixCount,
        total: targetEntries.length,
        mode: chosenMode,
        pendingFloors,
      };
    });

    if (
      opts?.switchToCopy
      && res.newChatId
      && this.host.openChat
      && this.chatLoadEpoch === navEpochAtStart
      && this.host.chatId() === pinnedAtStart.chatId
      && (!this.host.matchesTarget || this.host.matchesTarget(pinnedAtStart))
      && (!this.host.isWriter || this.host.isWriter())
    ) {
      await this.host.openChat(res.newChatId);
    }
    return res;
  }

  /** Preview cross-pack entity/event collisions for rescuing the current campaign or a `canon-engine-rescue-backup` file (0 writes, 0 model calls). */
  previewRescueRecoveryReadOnly(opts: {
    rescueText?: string;
    mode: 'same_pack' | 'replacement_pack' | 'chat_only';
    packText?: string;
  }): {
    ok: boolean;
    errorZh?: string;
    mapping?: RescuePackMappingPreview;
    targetPackSummary?: { packId: string; title: string; version: string; hash: string };
  } {
    let camp: CampaignData | null = null;
    let missingPackMeta: MissingPackMeta | undefined;
    let legacyPack: CanonPack | null = null;
    if (opts.rescueText) {
      const rec = recognizeCanonFile(opts.rescueText);
      if (!rec.canImportAsRescue || !rec.rescueBackup) {
        return { ok: false, errorZh: rec.errorZh || '该文件不是有效的残余存档抢救包。' };
      }
      camp = rec.rescueBackup.campaign;
      missingPackMeta = rec.rescueBackup.missingPackMeta;
      if (rec.rescueBackup.rawLegacyPackSnapshot && typeof rec.rescueBackup.rawLegacyPackSnapshot === 'object') {
        legacyPack = rec.rescueBackup.rawLegacyPackSnapshot as CanonPack;
      }
    } else {
      camp = this.campaign();
      if (!camp) return { ok: false, errorZh: '当前聊天未绑定存档，请先选择一份抢救包文件。' };
      if (camp.packSnapshot) legacyPack = camp.packSnapshot;
    }

    let targetLoaded: LoadedPack | null = null;
    if (opts.mode === 'chat_only') {
      const originStr = camp.binding?.originDate
        ? `${camp.binding.originDate.y}-${String(camp.binding.originDate.m).padStart(2, '0')}-${String(camp.binding.originDate.d).padStart(2, '0')}`
        : null;
      targetLoaded = buildChatOnlyWorldPack(originStr, missingPackMeta?.title || camp.packRef?.title).loaded;
    } else {
      if (!opts.packText) return { ok: false, errorZh: '请先选择要用于恢复的历史资料包文件。' };
      const v = validatePackText(opts.packText);
      if (!v.ok || !v.loaded) {
        return { ok: false, errorZh: `所选资料包校验未通过：${v.errors.slice(0, 3).map((e) => `${e.path} ${e.message}`).join('; ')}` };
      }
      const expectedHash = missingPackMeta?.packHash || camp.packHash;
      if (opts.mode === 'same_pack' && v.loaded.hash !== expectedHash) {
        return {
          ok: false,
          errorZh: `所选资料包的指纹（${v.loaded.hash.slice(0, 12)}）与原存档绑定的资料包（${expectedHash.slice(0, 12)}）不一致；如需改用其他版本，请选择「改用替代资料包」。`,
        };
      }
      targetLoaded = v.loaded;
    }

    const mapping = previewRescuePackMapping({
      campaign: camp,
      missingPackMeta,
      legacyPack,
      targetPack: targetLoaded,
      mode: opts.mode,
    });
    return {
      ok: true,
      mapping,
      targetPackSummary: {
        packId: targetLoaded.pack.pack_id,
        title: targetLoaded.pack.title,
        version: targetLoaded.pack.pack_version,
        hash: targetLoaded.hash,
      },
    };
  }

  /** Execute verified rescue recovery (`same_pack`, `replacement_pack`, or `chat_only`) with pre-rescue rollback point and 0 automatic model calls. */
  async applyRescueRecovery(opts: {
    rescueText?: string;
    mode: 'same_pack' | 'replacement_pack' | 'chat_only';
    packText?: string;
    importMode?: 'restore_original' | 'fork_independent';
    approvedEntityMappings?: Record<string, string>;
    approvedEventMappings?: Record<string, string>;
    acknowledgeCollisions?: boolean;
  }): Promise<{ packId: string; packVersion: string; pendingFloors: number; archivedBundles: number }> {
    if (!opts.rescueText && !this.campaign()) {
      throw new EngineError('invalid_pack', this.tr('当前对话尚未启用或绑定世界织机存档。', 'No campaign is bound to this chat.'));
    }
    return this.runScopedCampaignMutation('replace', 'apply_rescue_recovery', async ({ fence, assertAlive, saveNow }) => {
      let baseCamp: CampaignData;
      let missingPackMeta: MissingPackMeta | undefined;
      let legacyPack: CanonPack | null = null;
      if (opts.rescueText) {
        const rec = recognizeCanonFile(opts.rescueText);
        if (!rec.canImportAsRescue || !rec.rescueBackup) {
          throw new EngineError('invalid_pack', rec.errorZh || '不是有效的残余抢救包');
        }
        const rb = rec.rescueBackup;
        const sameChat = Boolean(rb.exportedChatId && fence.chatId && rb.exportedChatId === fence.chatId);
        const canRestore = sameChat && (!fence.campaignRef || (fence.campaignRef.sessionId === rb.campaign.sessionId && fence.campaignRef.branchId === rb.campaign.branchId));
        if (opts.importMode === 'restore_original' && !canRestore) {
          throw new EngineError('configuration_conflict', '跨聊天禁止沿用抢救包的原存档身份，请改用创建独立副本。');
        }
        if (fence.campaignRef && (fence.campaignRef.sessionId !== rb.campaign.sessionId || fence.campaignRef.branchId !== rb.campaign.branchId)) {
          throw new EngineError('configuration_conflict', '当前聊天已绑定另一份存档，为保护现有存档，请先切换到空白聊天再导入抢救包。');
        }
        const targetEntries = this.host.readTranscript();
        baseCamp = canRestore && opts.importMode !== 'fork_independent'
          ? (() => {
              const c = deepClone(rb.campaign);
              c.chatId = this.host.chatId() || c.chatId;
              c.integrity = this.host.integrity();
              return c;
            })()
          : mintIndependentForkCampaign(rb.campaign, this.host.chatId() || rb.campaign.chatId, this.host.integrity(), targetEntries, this.host.now());
        missingPackMeta = rb.missingPackMeta;
        if (rb.rawLegacyPackSnapshot && typeof rb.rawLegacyPackSnapshot === 'object') {
          legacyPack = rb.rawLegacyPackSnapshot as CanonPack;
        }
      } else {
        baseCamp = deepClone(fence.campaignRef!);
        if (baseCamp.packSnapshot) legacyPack = baseCamp.packSnapshot;
      }

      let targetPackText: string;
      let targetLoaded: LoadedPack;
      if (opts.mode === 'chat_only') {
        const originStr = baseCamp.binding?.originDate
          ? `${baseCamp.binding.originDate.y}-${String(baseCamp.binding.originDate.m).padStart(2, '0')}-${String(baseCamp.binding.originDate.d).padStart(2, '0')}`
          : null;
        const built = buildChatOnlyWorldPack(originStr, missingPackMeta?.title || baseCamp.packRef?.title);
        targetPackText = built.text;
        targetLoaded = built.loaded;
      } else {
        if (!opts.packText) throw new EngineError('invalid_pack', '缺少目标资料包内容');
        const v = validatePackText(opts.packText);
        if (!v.ok || !v.loaded) {
          throw new EngineError('invalid_pack', v.errors.map((e) => e.message).join('; '));
        }
        const expectedHash = missingPackMeta?.packHash || baseCamp.packHash;
        if (opts.mode === 'same_pack' && v.loaded.hash !== expectedHash) {
          throw new EngineError('invalid_pack', '所选资料包与原存档绑定哈希不一致，无法按原包零损耗重连。');
        }
        targetPackText = opts.packText;
        targetLoaded = v.loaded;
      }

      const mapping = previewRescuePackMapping({
        campaign: baseCamp,
        missingPackMeta,
        legacyPack,
        targetPack: targetLoaded,
        mode: opts.mode,
      });
      if (
        mapping.ambiguousCollisions.length > 0
        && !opts.acknowledgeCollisions
        && !opts.approvedEntityMappings
        && !opts.approvedEventMappings
      ) {
        throw new EngineError(
          'configuration_conflict',
          `检测到 ${mapping.ambiguousCollisions.length} 项跨资料包同编号碰撞（${mapping.ambiguousCollisions[0].reasonZh}），请先确认映射或选择只读归档后再执行恢复。`,
        );
      }

      const preRollback = fence.campaignRef
        ? captureCampaignRollbackPoint(fence.campaignRef, this.peekTranscript(), 'rescue_recovery', this.host.now())
        : undefined;

      let storedRef: PackRef | undefined;
      if (this.host.packStore) {
        storedRef = await this.storePack(targetLoaded, targetPackText);
        assertAlive('after_rescue_store_pack');
      }

      const transformed = applyRescueCampaignTransform({
        campaign: baseCamp,
        targetPack: targetLoaded,
        targetPackRef: storedRef,
        mappingPreview: mapping,
        approvedEntityMappings: opts.approvedEntityMappings,
        approvedEventMappings: opts.approvedEventMappings,
        missingPackMeta,
        now: this.host.now(),
      });
      this.keepBlindBoundary(transformed, fence.campaignRef);
      if (preRollback) transformed.upgradeRollback = preRollback;

      this.resetPackAnomalyState();
      this.packCache = { hash: targetLoaded.hash, loaded: targetLoaded };
      this.lastPackOutcome = { status: 'ok', text: null, file: storedRef?.file, transient: false };
      this.overlayCache = null;
      this.host.setCampaign(transformed);
      const { pendingFloors } = await this.refreshLocalReplayAndPersist(transformed, targetLoaded, saveNow, 'rescue_recovery');
      if (opts.rescueText) this.bindingEpoch++;
      return {
        packId: targetLoaded.pack.pack_id,
        packVersion: targetLoaded.pack.pack_version,
        pendingFloors,
        archivedBundles: transformed.archivedRescueRecords?.length ?? 0,
      };
    });
  }

  /** Check whether a pre-upgrade or pre-rescue rollback point exists and whether new story progress happened since. 100% read-only. */
  checkUpgradeRollback(): RollbackCheckResult {
    const c = this.campaign();
    if (!c) {
      return {
        available: false,
        checksumValid: false,
        hasNewStoryProgress: false,
        newFloorsDelta: 0,
        revisionDelta: 0,
        summaryZh: '当前未打开已绑定的存档。',
      };
    }
    return verifyCampaignRollbackPoint(c, this.peekTranscript());
  }

  /** Restore the verifiable pre-upgrade / pre-rescue rollback snapshot (blocks if new story progress exists unless `allowDiscardNewProgress === true`). */
  async rollbackCampaignUpgrade(opts?: { allowDiscardNewProgress?: boolean }): Promise<void> {
    return this.runScopedCampaignMutation('replace', 'rollback_upgrade', async ({ campaign: curCamp, assertAlive, saveNow }) => {
      const check = verifyCampaignRollbackPoint(curCamp, this.peekTranscript());
      if (!check.available || !check.checksumValid || !check.restoredCampaign) {
        throw new EngineError('configuration_conflict', check.summaryZh);
      }
      if (check.hasNewStoryProgress && !opts?.allowDiscardNewProgress) {
        throw new EngineError('configuration_conflict', check.summaryZh);
      }
      const restored = deepClone(check.restoredCampaign);
      this.keepBlindBoundary(restored, curCamp);
      if ((restored.worldProfileId || 'default') !== (curCamp.worldProfileId || 'default')
        || restored.sessionId !== curCamp.sessionId || restored.branchId !== curCamp.branchId)
        throw new EngineError('configuration_conflict','此还原点属于其他存档、分支或世界观。请回到原档案再还原。');
      restored.chatId = this.host.chatId() || restored.chatId;
      restored.integrity = this.host.integrity();
      const probed = await this.inspectPackReadOnly(restored, { bypassCache: true });
      assertAlive('after_rollback_pack_probe');
      this.host.setCampaign(restored);
      this.overlayCache = null;
      this.lastPackOutcome = probed.outcome;
      if (probed.loaded && probed.outcome.status === 'ok') {
        this.resetPackAnomalyState();
        this.lastPackOutcome = probed.outcome;
        this.packCache = { hash: probed.loaded.hash, loaded: probed.loaded };
        await this.refreshLocalReplayAndPersist(restored, probed.loaded, saveNow, 'rollback_upgrade');
      } else {
        this.packCache = null;
        if (probed.outcome.status === 'schema_outdated') {
          this.packUnreadable = probed.outcome.detail || 'schema outdated';
        } else {
          this.packUnreadable = null;
        }
        await saveNow({ activeCampaign: restored });
        this.current = null;
        if (!restored.enabled) {
          this.setStatus('disabled', '');
        } else {
          const pres = describePackLoadOutcome(probed.outcome, restored);
          this.setStatus('error', this.tr(pres.messageZh, pres.messageEn), {
            errorKind: probed.outcome.status === 'schema_outdated'
              ? 'pack_outdated'
              : probed.outcome.status === 'file_not_found'
                ? 'pack_missing'
                : 'provider_failure',
          });
        }
      }
      this.bindingEpoch++;
      this.emit();
    });
  }

  // ---------------------------------------------------------------------------------------------
  // Pack update (explicit, reviewed)

  diffPack(newText: string): {
    ok: boolean;
    errors: LintIssue[];
    changed: string[];
    deleted: string[];
    added: string[];
    hardChanged: string[];
    identityLinksChanged?: { added: string[]; removed: string[]; modified: string[] };
    entityDelta?: { before: number; after: number; added: number; removed: number };
    relationDelta?: { before: number; after: number };
  } {
    const c = this.campaign();
    const r = validatePackText(newText);
    if (!r.ok || !r.loaded || !c) return { ok: false, errors: r.errors, changed: [], deleted: [], added: [], hardChanged: [] };
    // an old pack this version does not read, or a missing/unloaded pack on a paused save, cannot be compared event-by-event: report new pack summary cleanly without mutating state
    let oldPack: LoadedPack | null = null;
    if (!this.packUnreadable) {
      if (this.packCache && this.packCache.hash === c.packHash) {
        oldPack = this.overlaid(this.packCache.loaded);
      } else if (c.packSnapshot) {
        const snapCheck = validatePack(c.packSnapshot);
        if (snapCheck.ok && snapCheck.loaded && snapCheck.loaded.hash === c.packHash) {
          oldPack = this.overlaid(snapCheck.loaded);
        }
      }
    }
    if (this.packUnreadable || !oldPack) {
      const afterEnts = r.loaded.pack.entities.filter((e) => e.kind !== 'world').length;
      return {
        ok: true, errors: [], changed: [], deleted: [],
        added: r.loaded.pack.events.map((e) => e.id),
        hardChanged: [...r.loaded.hardEvents],
        entityDelta: { before: 0, after: afterEnts, added: afterEnts, removed: 0 },
        relationDelta: { before: 0, after: (r.loaded.pack.relations || []).length },
      };
    }
    const oldEv = new Map(oldPack.pack.events.map((e) => [e.id, e]));
    const newEv = new Map(r.loaded.pack.events.map((e) => [e.id, e]));
    const changed: string[] = [], deleted: string[] = [], added: string[] = [], hardChanged: string[] = [];
    for (const [id, e] of oldEv) {
      const n = newEv.get(id);
      if (!n) { deleted.push(id); if (e.classification === 'HARD') hardChanged.push(id); continue; }
      if (hashObject(n) !== hashObject(e)) changed.push(id);
      if ((e.classification === 'HARD' || n.classification === 'HARD') && hashObject([e.classification, e.required_description, e.outcomes, e.when.earliest, e.when.latest]) !== hashObject([n.classification, n.required_description, n.outcomes, n.when.earliest, n.when.latest])) hardChanged.push(id);
    }
    for (const id of newEv.keys()) if (!oldEv.has(id)) added.push(id);
    const ilAdded: string[] = [], ilRemoved: string[] = [], ilModified: string[] = [];
    for (const [k, oldLink] of oldPack.identityLinks) {
      const newLink = r.loaded.identityLinks.get(k);
      if (!newLink) ilRemoved.push(k);
      else if (hashObject(oldLink) !== hashObject(newLink)) ilModified.push(k);
    }
    for (const k of r.loaded.identityLinks.keys()) if (!oldPack.identityLinks.has(k)) ilAdded.push(k);
    const hasIlDiff = ilAdded.length || ilRemoved.length || ilModified.length;
    const oldEntIds = new Set(oldPack.pack.entities.filter((e) => e.kind !== 'world').map((e) => e.id));
    const newEntIds = new Set(r.loaded.pack.entities.filter((e) => e.kind !== 'world').map((e) => e.id));
    let entAdded = 0, entRemoved = 0;
    for (const id of newEntIds) if (!oldEntIds.has(id)) entAdded++;
    for (const id of oldEntIds) if (!newEntIds.has(id)) entRemoved++;
    const entityDelta = { before: oldEntIds.size, after: newEntIds.size, added: entAdded, removed: entRemoved };
    const relationDelta = { before: (oldPack.pack.relations || []).length, after: (r.loaded.pack.relations || []).length };
    return {
      ok: true, errors: [], changed, deleted, added, hardChanged,
      ...(hasIlDiff ? { identityLinksChanged: { added: ilAdded, removed: ilRemoved, modified: ilModified } } : {}),
      entityDelta,
      relationDelta,
    };
  }

  /** L1 read-only pack update impact preview (0 writes, 0 uploads, 0 model calls, 0 cache/state mutations). */
  previewPackUpdateReadOnly(newText: string): {
    diff: ReturnType<CanonEngine['diffPack']>;
    previewFingerprint: string;
    continuity?: ReturnType<typeof compareProgress>;
    reusableStoryFloors: number;
    pendingStoryFloors: number;
    autoModelCallsOnUpdate: 0;
  } {
    const c = this.campaign();
    const diff = this.diffPack(newText);
    const entries = this.peekTranscript();
    const previewFingerprint = computeImportPreviewFingerprint({
      rawBackupHash: sha256(newText),
      currentChatId: this.host.chatId(),
      currentIntegrity: this.host.integrity(),
      currentCampaign: c,
      entries,
    });
    if (!diff.ok || !c) {
      return { diff, previewFingerprint, reusableStoryFloors: 0, pendingStoryFloors: 0, autoModelCallsOnUpdate: 0 };
    }
    const r = validatePackText(newText);
    if (!r.ok || !r.loaded) {
      return { diff, previewFingerprint, reusableStoryFloors: 0, pendingStoryFloors: 0, autoModelCallsOnUpdate: 0 };
    }
    const {rep,continuity} = this.previewContinuity(c,r.loaded,entries);
    const skipSet = new Set(c.binding.takeoverBaselineIds || []);
    let pendingStoryFloors = 0;
    if (rep.issue) {
      for (const e of entries.slice(rep.issue.index)) {
        if (e.role !== 'system' && !(skipSet.has(e.messageId) && !e.ephemeralId)) pendingStoryFloors++;
      }
    }
    return {diff, previewFingerprint, continuity, reusableStoryFloors: rep.applied.length, pendingStoryFloors, autoModelCallsOnUpdate: 0};
  }

  private previewContinuity(c: CampaignData, loaded: LoadedPack, entries: SourceEntry[]) {
    const old = this.packCache?.hash === c.packHash ? this.packCache.loaded
      : c.packSnapshot ? validatePack(c.packSnapshot).loaded : undefined;
    const ws = c.worldSettings;
    const own = (ws?.overrides || []).filter((o) => o.kind !== 'lore');
    let candidatePack = own.length ? overlayPack(loaded, ws) : loaded;
    const corePredicates = candidatePack.events.size === 0 || !!c.originalLine?.length;
    if (corePredicates && CORE_PREDICATES.some((p) => !candidatePack.predicates.has(p.id))) {
      const predicates = new Map(candidatePack.predicates);
      for (const p of CORE_PREDICATES) if (!predicates.has(p.id)) predicates.set(p.id, p);
      candidatePack = { ...candidatePack, predicates };
    }
    const boot = updateBootstrap(c,loaded);
    const replayEntries = entries.map((e) =>
      e.ephemeralId
        ? { ...e, messageId: `__unmatched_ephemeral_${e.index}`, variantId: `__unmatched_var_${e.index}` }
        : e,
    );
    const rep = replay({
      pack: candidatePack,
      branchId: c.branchId,
      bootstrap: boot,
      manual: c.manualRecords,
      entries: replayEntries,
      store: c.interpretations,
      skipMessageIds: c.binding.takeoverBaselineIds,
      readOnly: true,
    });
    const referenceOnly = earlierReferences(c,candidatePack,rep.state.clock.lo,old ?? undefined);
    return {rep, boot, referenceOnly, continuity: compareProgress(c,candidatePack,rep,old ?? undefined,referenceOnly)};
  }

  /** Apply a reviewed pack update as a new binding revision (persists & verifies even while paused, captures rollback point, 0 automatic model calls!). */
  async applyPackUpdate(
    newText: string,
    opts?: { worldProfileId?: string; worldBaseline?: WorldbookBaseline; convergence?: ConvergenceConfig | null; expectedPreviewFingerprint?: string },
  ): Promise<void> {
    if (!this.campaign()) return;
    return this.runScopedCampaignMutation('mutate', 'apply_pack_update', async ({ campaign: c, assertAlive, saveNow }) => {
      checkProfileUpdate(c,opts);
      if (this.packTransientError()) {
        throw new EngineError('provider_failure', this.tr('当前资料包处于网络或登录临时故障状态，请先重试检查或恢复连接，禁止在临时故障下直接覆盖换包。', 'Pack load failed due to a transient network/auth/server issue; retry checking first instead of replacing the pack.'));
      }
      const r = validatePackText(newText);
      if (!r.ok || !r.loaded) throw new EngineError('invalid_pack', r.errors.map((e) => e.message).join('; '));
      const entries=this.peekTranscript();
      const rawBackupHash=sha256(newText);
      const fingerprint = (rows: SourceEntry[])=>computeImportPreviewFingerprint({
        rawBackupHash, currentChatId:this.host.chatId(), currentIntegrity:this.host.integrity(),
        currentCampaign:c, entries:rows,
      });
      const reviewed = fingerprint(entries);
      if (opts?.expectedPreviewFingerprint && reviewed!==opts.expectedPreviewFingerprint)
        throw new EngineError('stale_response',this.tr('更新确认前聊天或存档内容已变化，请重新查看更新预览后再应用。','Review the update again. Chat or campaign changed.'));
      // Recompute from the same pinned input used to write. A stale dialog, or
      // a caller bypassing the UI, must not be able to apply a conflicting pack.
      const {boot,continuity,referenceOnly} = this.previewContinuity(c,r.loaded,entries);
      if (continuity.blocked) throw new EngineError('configuration_conflict',continuity.blocked);
      const rollbackPoint = captureCampaignRollbackPoint(c, entries, 'pack_update', this.host.now());
      const oldPackHash = c.packHash;
      const prevState = this.current?.replay.state;
      let nextRef: PackRef | undefined;
      if (this.host.packStore) {
        nextRef = await this.storePack(r.loaded, newText);
        assertAlive('after_update_store_pack');
        if (fingerprint(this.peekTranscript())!==reviewed)
          throw new EngineError('stale_response',this.tr('保存资料期间聊天有变化，请重新核对后再应用。','Chat changed while storing material. Review the update again.'));
      }
      if (nextRef) { c.packRef = nextRef; delete c.packSnapshot; }
      else { c.packSnapshot = deepClone(r.loaded.pack); delete c.packRef; }
      c.packHash = r.loaded.hash;
      c.packVersion = r.loaded.pack.pack_version;
      c.upgradeRollback = rollbackPoint;
      applyWorldProfile(c,opts);
      if (opts && 'convergence' in opts) {
        const cleanConvergence = opts.convergence != null ? sanitizeConvergenceConfig(opts.convergence) : undefined;
        if (cleanConvergence) c.convergence = cleanConvergence;
        else delete c.convergence;
      }
      if (c.playerIdentity) {
        const migrated = resolveUpdatedPlayerIdentity(oldPackHash, r.loaded, prevState, c.playerIdentity);
        if (migrated) c.playerIdentity = migrated;
      }
      c.bootstrapRecords = boot;
      if (referenceOnly.length) c.referenceOnlyEventIds = referenceOnly;
      else delete c.referenceOnlyEventIds;
      const ilCount = r.loaded.identityLinks.size;
      c.configRevisions.push({ at: this.host.now(), summary: `pack updated to ${r.loaded.pack.pack_id}@${r.loaded.pack.pack_version}${ilCount ? ` (identity_links: ${ilCount})` : ''}` });
      c.planRevisions.forEach((p) => (p.status = 'stale'));
      delete c.integrationCache;
      delete c.livingWorldCache;
      this.pendingTurnMindPlans = this.lastTurnMindPlans = null;
      this.resetPackAnomalyState();
      this.packCache = { hash: r.loaded.hash, loaded: r.loaded };
      this.lastPackOutcome = { status: 'ok', text: null, file: nextRef?.file, transient: false };
      this.overlayCache = null;
      await this.refreshLocalReplayAndPersist(c, r.loaded, saveNow, 'pack_update');
    });
  }

  /** M26: Losslessly merge additional world(s) into an active campaign mid-game with 0 LLM calls and floor-anchored rollback. */
  async applyConvergence(
    mergedPackText: string,
    convergence: ConvergenceConfig,
    opts?: {
      addedWorldKeys?: string[];
      mergeTick?: number;
      worldProfileId?: string;
      worldBaseline?: WorldbookBaseline;
    },
  ): Promise<{ preMergeSettledCount: number; addedWorldKeys: string[]; packHash: string }> {
    return this.change(() => this.applyConvergenceNow(mergedPackText, convergence, opts));
  }
  private async applyConvergenceNow(
    mergedPackText: string,
    convergence: ConvergenceConfig,
    opts?: {
      addedWorldKeys?: string[];
      mergeTick?: number;
      worldProfileId?: string;
      worldBaseline?: WorldbookBaseline;
    },
  ): Promise<{ preMergeSettledCount: number; addedWorldKeys: string[]; packHash: string }> {
    const c = this.campaign();
    if (!c) throw new EngineError('incompatible_adapter', 'no active campaign');
    if (this.opActive) throw new EngineError('incompatible_adapter', '世界织机 is working on a reply; wait or cancel it first.');
    if (this.host.isWriter && !this.host.isWriter()) {
      throw new EngineError('incompatible_adapter', 'Another tab is the active writer for this campaign; this tab is read-only.');
    }
    this.assertReplayComplete();
    checkProfileUpdate(c,opts);
    const r = validatePackText(mergedPackText);
    if (!r.ok || !r.loaded) {
      throw new EngineError('invalid_pack', r.errors.map((e) => e.message).join('; ') || 'invalid merged pack');
    }
    const cleanConv = sanitizeConvergenceConfig(convergence);
    if (!cleanConv) {
      throw new EngineError('invalid_pack', 'invalid convergence configuration');
    }
    const primaryKeys = new Set(cleanConv.worlds.filter((w) => w.isPrimary).map((w) => w.worldKey));
    const prevKeys = new Set((c.convergence?.worlds || []).map((w) => w.worldKey));
    const addedWorldKeys = opts?.addedWorldKeys !== undefined
      ? uniq(
          opts.addedWorldKeys
            .map((k) => String(k || '').trim().toLowerCase())
            .filter((k) => Boolean(k) && !primaryKeys.has(k)),
        )
      : cleanConv.worlds.filter((w) => !w.isPrimary && !prevKeys.has(w.worldKey)).map((w) => w.worldKey);
    const effectiveMergeTick = typeof opts?.mergeTick === 'number' && Number.isFinite(opts.mergeTick)
      ? Math.round(opts.mergeTick)
      : (this.current?.replay.state.clock.lo ?? c.binding.startTick);

    const oldPackHash = c.packHash;
    const prevState = this.current?.replay.state;
    const prevApplied = this.current?.replay.applied ? [...this.current.replay.applied] : [];
    const convFence = this.captureMutationFence('mutate');
    this.assertMutationFence(convFence, 'apply_convergence:pre_store');
    const nextPackRef = this.host.packStore ? await this.storePack(r.loaded, mergedPackText) : undefined;
    this.assertMutationFence(convFence, 'apply_convergence:post_store');
    const transcript = this.host.readTranscript();
    const last = transcript.filter((e) => e.role !== 'system').slice(-1)[0];
    const addedSet = new Set(addedWorldKeys);

    c.convergence = {
      ...cleanConv,
      worlds: cleanConv.worlds.map((w) =>
        addedSet.has(w.worldKey) && last?.messageId && !w.enteredAtMessageId
          ? { ...w, enteredAtMessageId: last.messageId }
          : w,
      ),
      wovenAtTick: effectiveMergeTick,
      midGameMerged: true,
    };
    if (nextPackRef) {
      c.packRef = nextPackRef;
      delete c.packSnapshot;
    } else {
      c.packSnapshot = deepClone(r.loaded.pack);
      delete c.packRef;
    }
    c.packHash = r.loaded.hash;
    c.packVersion = r.loaded.pack.pack_version;
    applyWorldProfile(c,opts);
    if (c.playerIdentity) {
      const migrated = resolveUpdatedPlayerIdentity(oldPackHash, r.loaded, prevState, c.playerIdentity);
      if (migrated) c.playerIdentity = migrated;
    }
    c.bootstrapRecords = buildBootstrap(withReferenceOnly(r.loaded,c.referenceOnlyEventIds), c.binding.startTick).records;
    c.planRevisions.forEach((p) => (p.status = 'stale'));
    delete c.integrationCache;
    delete c.livingWorldCache;
    this.pendingTurnMindPlans = this.lastTurnMindPlans = null;
    this.packUnreadable = null;
    this.packCache = null;
    this.overlayCache = null;

    const now = this.host.now();
    let manualList: ManualRecord[] = [...(c.manualRecords || [])];
    let preMergeSettledCount = 0;
    for (const wk of addedWorldKeys) {
      manualList = manualList.filter((m) => m.convergenceWorldKey !== wk);
      const drafts = planMidGamePreMergeRecords(r.loaded, wk, c.binding.startTick, effectiveMergeTick);
      for (const draft of drafts) {
        const entry: ManualRecord = last
          ? {
              afterMessageId: last.messageId,
              afterVariantId: last.variantId,
              afterContentHash: last.contentHash,
              record: draft,
              at: now,
              convergenceWorldKey: wk,
            }
          : {
              afterMessageId: null,
              record: draft,
              at: now,
              convergenceWorldKey: wk,
            };
        manualList.push(entry);
        preMergeSettledCount++;
      }
    }
    if (manualList.length > 0 || c.manualRecords !== undefined) {
      c.manualRecords = manualList;
    }

    this.rebaseConvergenceInterpretations(c, this.overlaid(r.loaded), prevApplied, transcript);

    c.configRevisions.push({
      at: now,
      summary: `convergence merged (${cleanConv.worlds.length} worlds, ${preMergeSettledCount} pre-merge settled, pack ${r.loaded.pack.pack_id}@${r.loaded.pack.pack_version})`,
    });

    await this.reconcileInner('pack_update', { allowModel: false });
    await this.host.save();
    if (!c.enabled) this.emit();
    return {
      preMergeSettledCount,
      addedWorldKeys,
      packHash: r.loaded.hash,
    };
  }

  /**
   * Losslessly remove a secondary world (or revert back to the pre-merge single-world pack) with 0 LLM calls.
   * Safe when the chat has 0 story floors or no new floors were added after that secondary world was merged.
   */
  async removeConvergenceWorld(
    worldKey: string,
    rebuiltPackText: string,
    nextConvergence: ConvergenceConfig | null,
  ): Promise<{ removedManualCount: number; remainingWorlds: number; packHash: string }> {
    return this.change(() => this.removeConvergenceWorldNow(worldKey, rebuiltPackText, nextConvergence));
  }
  private async removeConvergenceWorldNow(
    worldKey: string,
    rebuiltPackText: string,
    nextConvergence: ConvergenceConfig | null,
  ): Promise<{ removedManualCount: number; remainingWorlds: number; packHash: string }> {
    const c = this.campaign();
    if (!c) throw new EngineError('incompatible_adapter', 'no active campaign');
    if (this.opActive) throw new EngineError('incompatible_adapter', '世界织机 is working on a reply; wait or cancel it first.');
    if (this.host.isWriter && !this.host.isWriter()) {
      throw new EngineError('incompatible_adapter', 'Another tab is the active writer for this campaign; this tab is read-only.');
    }
    this.assertReplayComplete();
    const cleanKey = String(worldKey || '').trim().toLowerCase();
    if (!cleanKey) throw new EngineError('invalid_pack', 'missing worldKey to remove');

    const r = validatePackText(rebuiltPackText);
    if (!r.ok || !r.loaded) {
      throw new EngineError('invalid_pack', r.errors.map((e) => e.message).join('; ') || 'invalid rebuilt pack');
    }
    const cleanNext = nextConvergence && nextConvergence.worlds.length > 1
      ? sanitizeConvergenceConfig(nextConvergence)
      : undefined;

    const oldPackHash = c.packHash;
    const prevState = this.current?.replay.state;
    const prevApplied = this.current?.replay.applied ? [...this.current.replay.applied] : [];
    const remFence = this.captureMutationFence('mutate');
    this.assertMutationFence(remFence, 'remove_convergence:pre_store');
    const nextPackRef = this.host.packStore ? await this.storePack(r.loaded, rebuiltPackText) : undefined;
    this.assertMutationFence(remFence, 'remove_convergence:post_store');
    const transcript = this.host.readTranscript();

    if (cleanNext && cleanNext.worlds.length > 1) {
      c.convergence = cleanNext;
    } else {
      delete c.convergence;
    }

    if (nextPackRef) {
      c.packRef = nextPackRef;
      delete c.packSnapshot;
    } else {
      c.packSnapshot = deepClone(r.loaded.pack);
      delete c.packRef;
    }
    c.packHash = r.loaded.hash;
    c.packVersion = r.loaded.pack.pack_version;

    if (c.playerIdentity) {
      const migrated = resolveUpdatedPlayerIdentity(oldPackHash, r.loaded, prevState, c.playerIdentity);
      if (migrated) c.playerIdentity = migrated;
    }
    c.bootstrapRecords = buildBootstrap(withReferenceOnly(r.loaded,c.referenceOnlyEventIds), c.binding.startTick).records;
    c.planRevisions.forEach((p) => (p.status = 'stale'));
    delete c.integrationCache;
    delete c.livingWorldCache;
    this.pendingTurnMindPlans = this.lastTurnMindPlans = null;
    this.packUnreadable = null;
    this.packCache = null;
    this.overlayCache = null;

    const prevManual = c.manualRecords || [];
    const keyTag = `_${cleanKey}_`;
    const keptManual = prevManual.filter((m) => {
      if (m.convergenceWorldKey === cleanKey) return false;
      if (m.convergenceRippleId && (m.convergenceRippleId.includes(keyTag) || m.convergenceRippleId.startsWith(`rip_${cleanKey}_`))) {
        return false;
      }
      return true;
    });
    const removedManualCount = prevManual.length - keptManual.length;
    if (keptManual.length > 0 || c.manualRecords !== undefined) {
      c.manualRecords = keptManual;
    }

    this.rebaseConvergenceInterpretations(c, this.overlaid(r.loaded), prevApplied, transcript);

    const now = this.host.now();
    const remainingWorlds = cleanNext ? cleanNext.worlds.length : 1;
    c.configRevisions.push({
      at: now,
      summary: `convergence world "${cleanKey}" removed (remaining ${remainingWorlds} world(s), stripped ${removedManualCount} pre-merge record(s))`,
    });

    await this.reconcileInner('pack_update', { allowModel: false });
    await this.host.save();
    if (!c.enabled) this.emit();
    return {
      removedManualCount,
      remainingWorlds,
      packHash: r.loaded.hash,
    };
  }

  /** Rebase previously verified interpretations whose only replay mismatch under the newly merged pack is an
   *  intra-message chained deterministic offscreenBasis precondition. Strictly re-verifies dependencies, scope,
   *  claims, dispositions, sceneEnd, and sequential offscreen preconditions against the merged pack's state. */
  private rebaseConvergenceInterpretations(
    c: CampaignData,
    pack: LoadedPack,
    prevApplied: ReplayResult['applied'],
    entries: SourceEntry[],
  ): void {
    if (!prevApplied.length) return;
    const prevByIndex = new Map(prevApplied.map((a) => [a.index, a]));
    const skipSet = c.binding.takeoverBaselineIds?.length ? new Set(c.binding.takeoverBaselineIds) : null;
    const simState = emptyState(pack);
    let seq = 0;
    for (const b of c.bootstrapRecords) {
      applyRecord(simState, draftToRecord(b, ++seq, c.branchId, 'bootstrap'));
    }
    const manual = c.manualRecords || [];
    const applyManual = (pred: (m: ManualRecord) => boolean) => {
      for (const m of manual) {
        if (pred(m)) applyRecord(simState, draftToRecord(m.record, ++seq, c.branchId, 'manual'));
      }
    };
    const matchesManualAnchor = (m: ManualRecord, e: SourceEntry): boolean =>
      m.afterMessageId === e.messageId
      && (m.afterVariantId === undefined || m.afterVariantId === e.variantId)
      && (m.afterContentHash === undefined || m.afterContentHash === e.contentHash);
    applyManual((m) => m.afterMessageId === null);

    const seenById = new Map<string, SourceEntry>();
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const sh = stateHash(simState);
      if (e.role === 'system' || (skipSet && skipSet.has(e.messageId))) {
        if (e.role !== 'system') applyManual((m) => matchesManualAnchor(m, e));
        seenById.set(e.messageId, e);
        continue;
      }
      const prev = prevByIndex.get(i);
      if (!prev || prev.key !== baseKey(e) || prev.interp.conflict) break;
      const interp = prev.interp;
      const needsRebase = interp.basisStateHash !== sh
        && (validateAgainstPrefix(interp, simState, pack, entries, i, seenById).length > 0 || !scopeHolds(simState, interp));
      if (needsRebase) {
        if (validateDependencies(interp, entries, i, seenById).length > 0) break;
        if (!scopeHolds(simState, interp)) break;
        for (const sc of interp.stateClaims) {
          const f = factAt(simState, sc.entity_id, sc.predicate, { tick: Number.MAX_SAFE_INTEGER });
          const cv = coerceClaimValue(pack, sc.predicate, sc.value);
          if (f.known && !claimMatches(f.value!, cv) && claimComparable(pack, sc.predicate, cv)) return;
        }
        for (const d of interp.records) {
          if (d.packEventId && d.disposition && simState.dispositions.has(d.packEventId)) return;
        }
        if (interp.sceneEnd && !interp.flashback && interp.sceneEnd.hi < simState.clock.lo) return;
      }

      const detBasisByEvent = new Map<Id, string>();
      if (needsRebase) {
        for (const b of interp.offscreenBasis) {
          if (b.mode !== 'deterministic') continue;
          const ev = pack.events.get(b.eventId);
          if (!ev) return;
          if (!interp.records.some((d) => d.packEventId === b.eventId)) {
            const v = triLabel(evalCondition(ev.canonical_preconditions, simState, pack, { tick: simState.clock.lo }));
            if (v !== b.precondition) return;
          } else if (!detBasisByEvent.has(b.eventId)) {
            detBasisByEvent.set(b.eventId, b.precondition);
          }
        }
      }

      for (const d of interp.records) {
        if (needsRebase && d.packEventId && detBasisByEvent.has(d.packEventId)) {
          const expected = detBasisByEvent.get(d.packEventId)!;
          detBasisByEvent.delete(d.packEventId);
          const ev = pack.events.get(d.packEventId);
          if (!ev) return;
          const v = triLabel(evalCondition(ev.canonical_preconditions, simState, pack, { tick: d.storyTime.lo }));
          if (v !== expected) return;
        }
        const rec = draftToRecord(d, ++seq, c.branchId, interp.commitId);
        rec.sourceRefs = rec.sourceRefs.length
          ? rec.sourceRefs
          : [{ messageId: e.messageId, variantId: e.variantId, contentHash: e.contentHash, spans: [] }];
        applyRecord(simState, rec);
      }

      if (needsRebase) {
        const rebased: Interpretation = { ...interp, basisStateHash: sh };
        const list = interpretationsFor(c.interpretations, prev.key).filter((x) => !sameBasis(x, rebased));
        list.push(rebased);
        c.interpretations[prev.key] = list.slice(-6);
      }

      for (const x of interpretationEntities(interp)) {
        simState.told.set(x, quickHash((simState.told.get(x) || '') + '\n' + e.contentHash));
      }
      applyManual((m) => matchesManualAnchor(m, e));
      seenById.set(e.messageId, e);
    }
  }

  /** "强制完成": the player marks a canon event as completed. It is recorded along its original route
   *  (effects, HARD outcomes, downstream preconditions), anchored after the current last message. */
  async forceComplete(eventId: Id): Promise<void> {
    const c = this.campaign();
    if (!c || !this.current) throw new EngineError('incompatible_adapter', 'engine state unavailable');
    if (this.opActive) throw new EngineError('incompatible_adapter', '世界织机 is working on a reply; wait or cancel it first.');
    this.assertReplayComplete();
    const fence = this.captureMutationFence('mutate');
    this.assertMutationFence(fence, 'force_complete:pre');
    const state0 = this.current.replay.state;
    if (state0.dispositions.get(eventId)?.disposition === 'occurred') return;
    const forced = await this.withRelations(forcedCompletion(this.pack(), state0, eventId, state0.clock.lo), 'force_complete');
    await this.exclusive(async () => {
      this.assertMutationFence(fence, 'force_complete:commit');
      const state = this.current!.replay.state;
      if (state.dispositions.get(eventId)?.disposition === 'occurred') return;
      const rec = state === state0 ? forced : forcedCompletion(this.pack(), state, eventId, state.clock.lo);
      const last = this.host.readTranscript().filter((e) => e.role !== 'system').slice(-1)[0];
      c.manualRecords = [...(c.manualRecords || []), { afterMessageId: last ? last.messageId : null, record: rec, at: this.host.now() }];
      c.configRevisions.push({ at: this.host.now(), summary: `forced to complete: ${eventId}` });
      c.planRevisions.forEach((p) => { if (p.status === 'active') p.status = 'stale'; });
    });
    await this.reconcile('force_complete', { allowModel: false });
    this.assertMutationFence(fence, 'force_complete:pre_save');
    await this.host.save();
  }

  /** A manual result is anchored after the last message; while paused, unreconciled (`this.current === null`),
   *  unsaved, pack-broken, or stopped at an earlier message, it must be blocked so state is never corrupted. */
  private assertReplayComplete(): void {
    const c = this.campaign();
    if (!c) {
      throw new EngineError('incompatible_adapter', this.tr('当前对话尚未绑定世界织机存档。', 'No active campaign is bound to this chat.'));
    }
    if (!c.enabled) {
      throw new EngineError('incompatible_adapter', this.tr('本局当前处于已暂停状态，请先恢复本局并核对状态后再执行此操作。', 'This campaign is paused; resume and reconcile it first.'));
    }
    if (c.recoveryState.status === 'unsaved') {
      throw new EngineError('persistence_failure', this.tr('当前存档仍有未保存成功的更改，请先完成保存后再执行此操作。', 'Save pending changes first before running this operation.'));
    }
    if (!this.current) {
      throw new EngineError('incompatible_adapter', this.tr('当前世界状态尚未就绪或资料包不可用，请先核对本局状态后再试。', 'Campaign replay state is not ready; reconcile the campaign first.'));
    }
    if (this.host.isWriter && !this.host.isWriter()) {
      throw new EngineError('busy', this.tr('另一标签页正在管理本局，当前页面为只读状态。', 'Another tab is the active writer for this campaign; this tab is read-only.'));
    }
    const issue = this.current.replay.issue;
    if (issue) {
      throw new EngineError('incompatible_adapter', `世界织机 is stopped at message ${issue.index} (${issue.status}): ${(issue.reasons[0] || '').slice(0, 160)} ${this.tr(' —— 请先处理它（「重试」会重新检查），再试一次。', ' — resolve that first (Retry re-checks it), then try again.')}`);
    }
    const liveEntries = this.peekTranscript();
    if (liveEntries.some((e) => e.ephemeralId) || earliestChange(c.manifest, liveEntries) !== -1) {
      throw new EngineError('incompatible_adapter', this.tr('检测到聊天存在尚未核对的新增或改动楼层，请先核对本局状态后再执行此操作。', 'Chat has unreconciled message changes; reconcile the campaign first.'));
    }
  }

  /** 当前时空: move the scene to a time frame by hand (the reviewer missed a move between frames). Anchored after the
   *  last message like 强制完成; later replies are told the new frame. */
  async setSceneFrame(frameId: Id): Promise<void> {
    const c = this.campaign();
    if (!c || !this.current) throw new EngineError('incompatible_adapter', 'engine state unavailable');
    if (this.opActive) throw new EngineError('incompatible_adapter', '世界织机 is working on a reply; wait or cancel it first.');
    const pack = this.pack();
    if (frameId !== MAIN_FRAME && !pack.frames.frames.has(frameId)) throw new EngineError('incompatible_adapter', `unknown time frame "${frameId}"`);
    this.assertReplayComplete();
    await this.exclusive(async () => {
      const state = this.current!.replay.state;
      if (sceneFrameOf(state) === frameId) return;
      const tick = state.clock.lo;
      const last = this.host.readTranscript().filter((e) => e.role !== 'system').slice(-1)[0];
      const rec: RecordDraft = {
        recordId: newId('rec'), kind: 'scene_frame', storyTime: { lo: tick, hi: tick, precision: 'minute' }, sourceRefs: [], factsSetOrUnset: [], eventOccurrenceIds: [],
        visibility: { mode: 'public', knower_ids: [] }, summary: `The player set the scene's time frame: ${frameName(pack.frames, frameId, 'main frame')}`, evidenceKind: 'direct', frameId,
      };
      c.manualRecords = [...(c.manualRecords || []), { afterMessageId: last ? last.messageId : null, record: rec, at: this.host.now() }];
      c.configRevisions.push({ at: this.host.now(), summary: `scene frame set by hand: ${frameId}` });
    });
    await this.reconcile('set_frame', { allowModel: false });
    await this.host.save();
  }

  /** Undo a "强制完成". */
  async undoForce(eventId: Id): Promise<void> {
    const c = this.campaign();
    if (!c) return;
    if (this.opActive) throw new EngineError('incompatible_adapter', '世界织机 is working on a reply; wait or cancel it first.');
    await this.exclusive(async () => {
      c.manualRecords = (c.manualRecords || []).filter((m) => m.record.packEventId !== eventId);
      c.configRevisions.push({ at: this.host.now(), summary: `undid forced completion: ${eventId}` });
      c.planRevisions.forEach((p) => { if (p.status === 'active') p.status = 'stale'; });
    });
    await this.reconcile('undo_force', { allowModel: false });
    await this.host.save();
  }

  /** "结束事件": conclude a canonical event that is under way (or whose window passed unsettled) from what
   *  actually happened in the story, using the offscreen judgement on demand; recorded like 强制完成 and undone
   *  with undoForce. Returns the result, or 'ongoing' when the model finds it still going on. */
  async concludeEvent(eventId: Id): Promise<'occurred' | 'diverged' | 'omitted' | 'ongoing'> {
    const c = this.campaign();
    if (!c || !this.current) throw new EngineError('incompatible_adapter', 'engine state unavailable');
    if (this.opActive) throw new EngineError('incompatible_adapter', '世界织机 is working on a reply; wait or cancel it first.');
    this.assertReplayComplete();
    const pack = this.pack();
    const t = pack.timeIndex.find((x) => x.id === eventId);
    if (!t) throw new EngineError('incompatible_adapter', this.tr('这个事件没有故事时间；请改用「强制完成」或「关联本局事件」。', 'This event has no story time; use Force complete or Link story events instead.'));
    if (this.current.replay.state.dispositions.has(eventId)) throw new EngineError('incompatible_adapter', 'This event already has a result.');
    const state = this.current.replay.state;
    const now = this.storyNow() ?? state.clock.lo;
    if (now < t.lo) throw new EngineError('incompatible_adapter', 'This event has not started yet in story time.');
    const when: StoryTime = { lo: t.lo, hi: Math.max(t.lo, Math.min(t.hi, now)), precision: 'range' };
    const index = this.current.index;
    const facts = pack.events.get(eventId)!.entity_ids.map((id) => { const v = index.entityState(id); return `${v.name} [${id}]: ${v.facts.map((f) => `${f.predicate}=${f.display}`).join('; ') || 'no established facts'}`; }).join('\n');
    this.setStatus('validating', 'Concluding the event from the story…');
    let res: Awaited<ReturnType<typeof concludeFromPlay>>;
    try {
      res = await concludeFromPlay({ pack, state, fromExclusive: state.clock.lo, toInclusive: when.hi, exclude: new Set(), port: this.host.model, plan: this.activePlan(), forcedAllowed: false, operationId: 'conclude', facts, log: (l) => this.debugLog('task', l), policy: this.hardAnchorPolicy() }, eventId, when);
    } finally { if (!this.opActive) this.setStatus('idle'); }
    if (!res) throw new EngineError('provider_failure', this.tr('分析模型没能给这个事件定结果；请再试一次，或使用「关联本局事件」/「强制完成」。', 'The analysis model could not conclude this event; try again, or use Link story events / Force complete.'));
    if ('stillUnderWay' in res) return 'ongoing';
    const rec = await this.withRelations(res.record, 'conclude');
    await this.exclusive(async () => {
      const last = this.host.readTranscript().filter((e) => e.role !== 'system').slice(-1)[0];
      c.manualRecords = [...(c.manualRecords || []).filter((m) => m.record.packEventId !== eventId), { afterMessageId: last ? last.messageId : null, record: rec, at: this.host.now() }];
      c.configRevisions.push({ at: this.host.now(), summary: `concluded ${eventId} from the story: ${rec.disposition}` });
      c.planRevisions.forEach((p) => { if (p.status === 'active') p.status = 'stale'; });
    });
    await this.reconcile('conclude_event', { allowModel: false });
    await this.host.save();
    return (rec.disposition || 'omitted') as 'occurred' | 'diverged' | 'omitted';
  }

  /** Story events that may be this canonical event (关联本局事件): beats not tied to a canonical event, from a day
   *  before its window to a day after it (or the last two days for an event without a time), newest first. */
  linkCandidates(eventId: Id): { id: string; title: string; when: string }[] {
    const st = this.current?.replay.state;
    const pack = this.current?.index.pack;
    if (!st || !pack || !pack.events.has(eventId)) return [];
    const t = pack.timeIndex.find((x) => x.id === eventId);
    const lo = t ? t.lo - 1440 : st.clock.lo - 2 * 1440, hi = t ? t.hi + 1440 : st.clock.hi;
    const origin = this.campaign()?.binding.originDate || null;
    return [...st.occurrences.values()]
      .filter((o) => !o.packEventId && o.time.hi >= lo && o.time.lo <= hi)
      .sort((a, b) => b.time.lo - a.time.lo || b.seq - a.seq)
      .slice(0, 30)
      .map((o) => ({ id: o.occurrenceId, title: o.title, when: formatTick(o.time.lo, origin) }));
  }

  /** "关联本局事件": record that these story events ARE the canonical event (anchored after the latest message,
   *  undone with undoForce). */
  async linkEvent(eventId: Id, occurrenceIds: string[], disposition: 'occurred' | 'diverged'): Promise<void> {
    const c = this.campaign();
    if (!c || !this.current) throw new EngineError('incompatible_adapter', 'engine state unavailable');
    if (this.opActive) throw new EngineError('incompatible_adapter', '世界织机 is working on a reply; wait or cancel it first.');
    this.assertReplayComplete();
    if (!occurrenceIds.length) throw new EngineError('incompatible_adapter', 'Choose at least one story event to link.');
    const linked = await this.withRelations(linkedCompletion(this.pack(), this.current.replay.state, eventId, occurrenceIds, disposition), 'link_event');
    await this.exclusive(async () => {
      const rec = linked;
      const last = this.host.readTranscript().filter((e) => e.role !== 'system').slice(-1)[0];
      c.manualRecords = [...(c.manualRecords || []).filter((m) => m.record.packEventId !== eventId), { afterMessageId: last ? last.messageId : null, record: rec, at: this.host.now() }];
      c.configRevisions.push({ at: this.host.now(), summary: `linked ${eventId} (${disposition}) to ${occurrenceIds.length} story event(s)` });
      c.planRevisions.forEach((p) => { if (p.status === 'active') p.status = 'stale'; });
    });
    await this.reconcile('link_event', { allowModel: false });
    await this.host.save();
  }

  /** The chat message whose interpretation recorded this event's 已发生/已改变/未发生 (none for the starting history or a 强制完成). */
  reanalyzableSource(eventId: Id): { key: string; messageId: string } | null {
    const c = this.campaign();
    const d = this.current?.replay.state.dispositions.get(eventId);
    if (!c || !d || !['occurred', 'diverged', 'omitted'].includes(d.disposition)) return null;
    for (const key of Object.keys(c.interpretations)) {
      for (const v of interpretationsFor(c.interpretations, key)) {
        if (v.records.some((r) => r.recordId === d.recordId)) return { key, messageId: v.messageId };
      }
    }
    return null;
  }

  /** The chat messages whose interpretation recorded these story beats (本局事件), for 重新分析 of a beat or a scene box. */
  occurrenceSources(occIds: string[]): { key: string; messageId: string }[] {
    const c = this.campaign();
    const st = this.current?.replay.state;
    if (!c || !st) return [];
    const recs = new Set(occIds.map((id) => st.occurrences.get(id)?.recordId).filter(Boolean) as string[]);
    const out: { key: string; messageId: string }[] = [];
    for (const key of Object.keys(c.interpretations)) {
      const v = interpretationsFor(c.interpretations, key).find((x) => x.records.some((r) => recs.has(r.recordId)));
      if (v) out.push({ key, messageId: v.messageId });
    }
    return out;
  }

  /** 重新分析 of story beats (本局事件, including a small past a reply told): examine again, with the current rules,
   *  the messages that recorded them; later messages are revalidated as after any edit. Returns how many messages. */
  async reanalyzeOccurrences(occIds: string[]): Promise<number> {
    const c = this.campaign();
    if (!c || !this.current) throw new EngineError('incompatible_adapter', 'engine state unavailable');
    if (this.opActive) throw new EngineError('incompatible_adapter', '世界织机 is working on a reply; wait or cancel it first.');
    const src = this.occurrenceSources(occIds);
    if (!src.length) throw new EngineError('incompatible_adapter', 'These events were not recorded from a chat message (starting history or added by hand); there is nothing to re-analyse.');
    await this.exclusive(async () => {
      for (const s of src) delete c.interpretations[s.key];
      c.configRevisions.push({ at: this.host.now(), summary: `re-analysed ${src.length} message(s) that recorded story events` });
      c.planRevisions.forEach((p) => { if (p.status === 'active') p.status = 'stale'; });
    });
    await this.reconcile('reanalyze_occurrences', { allowModel: true });
    await this.host.save();
    return src.length;
  }

  /** "重新分析": examine again the message that recorded this event's result, with the current rules
   *  (e.g. an event recorded as 已改变 while it was still under way). Later messages are revalidated as
   *  after any edit. Returns the event's status afterwards. */
  async reanalyzeEvent(eventId: Id): Promise<string> {
    const c = this.campaign();
    if (!c || !this.current) throw new EngineError('incompatible_adapter', 'engine state unavailable');
    if (this.opActive) throw new EngineError('incompatible_adapter', '世界织机 is working on a reply; wait or cancel it first.');
    // With an after story: re-judge from everything the story showed of it; the after story merges into the result.
    if (this.current.index.afterStory(eventId).length) return this.mergeAfterStory(eventId);
    const src = this.reanalyzableSource(eventId);
    if (!src) throw new EngineError('incompatible_adapter', this.tr('这个结果不是从聊天消息里记下的（开局历史或「强制完成」），没有可重新分析的内容。', 'This result was not recorded from a chat message (starting history or Force complete); there is nothing to re-analyse.'));
    await this.exclusive(async () => {
      delete c.interpretations[src.key];
      c.configRevisions.push({ at: this.host.now(), summary: `re-analysed the message that recorded ${eventId}` });
      c.planRevisions.forEach((p) => { if (p.status === 'active') p.status = 'stale'; });
    });
    await this.reconcile('reanalyze_event', { allowModel: true });
    await this.host.save();
    const d = this.current?.replay.state.dispositions.get(eventId);
    if (d) return d.disposition;
    return this.current?.index.inProgressBeats(eventId).length ? 'ongoing' : 'pending';
  }

  /** 重新分析 of an event with an after story: one judgement from its beats and after story, recorded like 结束事件
   *  (undone with undoForce); the after story is then part of the result. */
  private async mergeAfterStory(eventId: Id): Promise<string> {
    const c = this.campaign()!;
    this.assertReplayComplete();
    const pack = this.pack();
    const state = this.current!.replay.state;
    const index = this.current!.index;
    const facts = pack.events.get(eventId)!.entity_ids.map((id) => { const v = index.entityState(id); return `${v.name} [${id}]: ${v.facts.map((f) => `${f.predicate}=${f.display}`).join('; ') || 'no established facts'}`; }).join('\n');
    this.setStatus('validating', 'Re-analysing the event with its after story…');
    let res: Awaited<ReturnType<typeof rejudgeWithAfterStory>>;
    try {
      res = await rejudgeWithAfterStory({ pack, state, fromExclusive: state.clock.lo, toInclusive: state.clock.lo, exclude: new Set(), port: this.host.model, plan: this.activePlan(), forcedAllowed: false, operationId: 'reanalyze_after_story', facts, log: (l) => this.debugLog('task', l), policy: this.hardAnchorPolicy() }, eventId);
    } finally { if (!this.opActive) this.setStatus('idle'); }
    if (!res) throw new EngineError('provider_failure', 'The analysis model could not re-judge this event; try again.');
    const rec = await this.withRelations(res.record, 'reanalyze_after_story');
    await this.exclusive(async () => {
      const last = this.host.readTranscript().filter((e) => e.role !== 'system').slice(-1)[0];
      c.manualRecords = [...(c.manualRecords || []).filter((m) => m.record.packEventId !== eventId), { afterMessageId: last ? last.messageId : null, record: rec, at: this.host.now() }];
      c.configRevisions.push({ at: this.host.now(), summary: `re-analysed ${eventId} with its after story: ${rec.disposition}` });
      c.planRevisions.forEach((p) => { if (p.status === 'active') p.status = 'stale'; });
    });
    await this.reconcile('reanalyze_after_story', { allowModel: false });
    await this.host.save();
    return this.current?.replay.state.dispositions.get(eventId)?.disposition || 'pending';
  }

  originalProgress(order=this.campaign()?.originalOrder){
    const c=this.campaign();
    if(!order||!c?.originalLine)return undefined;
    const {done,next,at,start,skipped}=orderProgress(c.originalLine,order,this.current?.replay.applied||[],this.settings.orderLookahead??2);
    return {done,next,at,start,...(skipped?.size?{skipped}:{})};
  }

  previewOverviewEdit(edits:readonly OverviewEdit[],base?:OverviewEditPreview){
    return previewOverviewEdit(this,edits,base);
  }

  alignmentMarks(data:OverviewData){
    return readAlignmentMarks(this,data);
  }

  reviewAlignment(data:OverviewData,connection:ReviewConnection){
    // Model calls must never hold up a story turn. Serialize only the short
    // reservations and commits, and reject a stale result under this lock.
    return prepareReview(this,data,connection,fn=>this.exclusive(async()=>{
      if(this.isBusy()||this.reconcileAbort||this.changing)throw Error('请等待本轮结束后重新打开对照。');
      await fn();
    }));
  }

  async saveAlignmentMark(mark:AlignmentChange,expected:OverviewData,confirmed:boolean){
    if(confirmed!==true)throw Error('请先确认本次剧情对照修改。');
    if(this.isBusy()||this.reconcileAbort||this.changing)throw Error('请等待本轮结束。');
    const request=deepClone(mark);
    await this.exclusive(async()=>{
      if(this.isBusy()||this.reconcileAbort||this.changing)throw Error('请等待本轮结束。');
      await writeAlignmentMark(this,request,expected);
    });
  }

  async saveOverviewEdit(preview:OverviewEditPreview,confirmed=false){
    if(confirmed!==true)throw Error('请核对并确认本次修改后再保存。');
    if(this.isBusy()||this.reconcileAbort||this.changing)throw Error('请等待本轮结束。');
    await this.exclusive(async()=>{
      if(this.reconcileAbort||this.changing)throw Error('请等待本轮结束。');
      const {campaign,rows,order}=verifyOverviewEdit(this,preview);
      await this.writeOriginalLine(campaign,rows,undefined,order);
    });
  }

  async setOriginalOrder(order:OriginalOrder|null,expected:CampaignData){
    if(!expected.originalLine?.length)throw Error('请先在世界书解析保存原作参考。');
    await this.setOriginalLine(expected.originalLine,expected,undefined,order);
  }

  async setOriginalLine(rows:NonNullable<CampaignData['originalLine']>,expected:CampaignData,omissions?:string[],order?:OriginalOrder|null){
    const chat=this.host.chatId(),revision=expected.revision,version=expected.originalVersion;
    if(this.isBusy()||this.status.phase==='reconciling')throw Error('请等待本轮结束');
    await this.exclusive(async()=>{
      const c=this.campaign();
      if(!chat||!c?.enabled||c!==expected||c.revision!==revision||c.originalVersion!==version||c.chatId!==chat||this.host.chatId()!==chat||
        c.pendingTransaction||this.host.isWriter&&!this.host.isWriter())throw Error('本局已变化或处于只读状态，请重新打开。');
      await this.writeOriginalLine(c,rows,omissions,order);
    });
  }

  /** Shared by the full editor and the restricted overview, already inside exclusive(). */
  private async writeOriginalLine(c:CampaignData,rows:NonNullable<CampaignData['originalLine']>,omissions?:string[],order?:OriginalOrder|null){
    if(rows.some(r=>!Number.isSafeInteger(r.tick)||!r.title||!r.summary)||JSON.stringify(rows).length>1500000)
      throw Error('时间线无效或过长，请缩小精读范围。');
    const previous=c.originalLine,excluded=c.originalOmissions,version=c.originalVersion,previousOrder=c.originalOrder;
    // Old editing paths must neither switch modes nor quietly rewind the story.
    const chosen=order===undefined?previousOrder:order;
    if(chosen)validateOrder(rows,chosen);
    const nextOrder=deepClone(chosen)??undefined;
    if(nextOrder){
      const idSet=new Set(nextOrder.ids);
      const doneList=uniq((nextOrder.manualDone||[]).filter(id=>idSet.has(id)));
      const doneSet=new Set(doneList);
      const skipList=uniq((nextOrder.manualSkipped||[]).filter(id=>idSet.has(id)&&!doneSet.has(id)));
      if(doneList.length)nextOrder.manualDone=doneList;else delete nextOrder.manualDone;
      if(skipList.length)nextOrder.manualSkipped=skipList;else delete nextOrder.manualSkipped;
    }
    const nextLine=rows.length?deepClone(rows):undefined,nextVersion=(version||0)+1;
    const nextOmissions=omissions?.length?[...new Set(omissions)]:undefined;
    // An identical confirmation must not invalidate paid alignment decisions.
    const samePlan=JSON.stringify(previousOrder)===JSON.stringify(nextOrder)&&
      (!omissions||JSON.stringify(excluded)===JSON.stringify(nextOmissions));
    if(samePlan&&JSON.stringify(previous)===JSON.stringify(nextLine))return;
    // Keep the optimistic edit lock independent from the content version.
    // Preserve paid alignment review stamps for classification-only edits, or in ordered
    // mode when startId/restart, before/done prefix, referenced ref: entries and their
    // omission status are all unchanged (so editing future scenes or unrelated entries
    // does not invalidate existing reviews).
    const reviewVersion=c.originalReviewVersion;
    const evidence=({story,...rest}:typeof rows[number])=>rest;
    const sameRef=(a?:typeof rows[number],b?:typeof rows[number])=>!!a&&!!b&&
      JSON.stringify([a.id,a.title,a.summary,a.source])===JSON.stringify([b.id,b.title,b.summary,b.source]);
    const reviewCompatible=()=>{
      if(!previous||!nextLine||version===undefined)return false;
      if(samePlan&&JSON.stringify(previous.map(evidence))===JSON.stringify(nextLine.map(evidence)))return true;
      if(reviewVersion===undefined&&!c.alignmentReview?.rows.length&&!c.alignmentReview?.pending.length)return false;
      if(!previousOrder||!nextOrder||previousOrder.startId!==nextOrder.startId||
        (previousOrder.restart||'')!==(nextOrder.restart||''))return false;
      const prevStart=previousOrder.ids.indexOf(previousOrder.startId),nextStart=nextOrder.ids.indexOf(nextOrder.startId);
      if(prevStart<0||nextStart!==prevStart)return false;
      const prevById=new Map(previous.map(r=>[r.id,r])),nextById=new Map(nextLine.map(r=>[r.id,r]));
      let prefixEnd=prevStart;
      if(this.current?.replay){
        prefixEnd=orderProgress(previous,previousOrder,this.current.replay.applied).at;
      }else{
        const keys=new Set(c.ledgerRecords.flatMap(r=>r.evidenceKind==='direct'&&!r.triggerCommitId&&r.orderStepIds?.length&&
          r.occurrences?.some(o=>!o.undated&&!o.inProgressOf&&(o.origin==='gm'||o.origin==='player'))?r.orderStepIds:[]));
        while(prefixEnd<previousOrder.ids.length){
          const row=prevById.get(previousOrder.ids[prefixEnd]);
          if(!row||!keys.has(stepKey(row,previousOrder)))break;
          prefixEnd++;
        }
      }
      const guarded=new Set<string>();
      for(let i=0;i<prefixEnd;i++){
        const id=previousOrder.ids[i];
        if(nextOrder.ids[i]!==id||!sameRef(prevById.get(id),nextById.get(id)))return false;
        guarded.add(id);
      }
      for(const r of c.alignmentReview?.rows||[])if(r.originalId?.startsWith('ref:'))guarded.add(r.originalId.slice(4));
      for(const p of c.alignmentReview?.pending||[])if(p.first?.originalId?.startsWith('ref:'))guarded.add(p.first.originalId.slice(4));
      for(const id of guarded)if(!sameRef(prevById.get(id),nextById.get(id)))return false;
      if(omissions!==undefined){
        const prevOmit=new Set(excluded||[]),currOmit=new Set(nextOmissions||[]);
        for(const id of guarded)if(prevOmit.has(id)!==currOmit.has(id))return false;
      }
      return true;
    };
    if(reviewCompatible())c.originalReviewVersion=reviewVersion??version;
    else delete c.originalReviewVersion;
    if(nextOrder)c.originalOrder=nextOrder;else delete c.originalOrder;
    if(nextLine)c.originalLine=nextLine;else delete c.originalLine;
    if(nextOmissions)c.originalOmissions=nextOmissions;
    else if(omissions)delete c.originalOmissions;
    c.originalVersion=nextVersion;
    const ownWrite=()=>c.originalVersion===nextVersion && c.originalLine===nextLine && c.originalOrder===nextOrder;
    try{
      await this.host.save();
      if(this.campaign()!==c || this.host.chatId()!==c.chatId || !ownWrite())
        throw Error('保存期间聊天或原作线已变化，请回到原聊天核对保存结果。');
    }catch(e){
      if(ownWrite()){
        if(previous)c.originalLine=previous;else delete c.originalLine;
        if(previousOrder)c.originalOrder=previousOrder;else delete c.originalOrder;
        if(omissions && c.originalOmissions===nextOmissions){if(excluded)c.originalOmissions=excluded;else delete c.originalOmissions;}
        if(version!==undefined)c.originalVersion=version;else delete c.originalVersion;
        if(reviewVersion!==undefined)c.originalReviewVersion=reviewVersion;else delete c.originalReviewVersion;
      }
      throw e;
    }
  }

  async toggleFocus(eventId: Id): Promise<boolean> {
    if (!this.campaign()) return false;
    return this.runScopedCampaignMutation('mutate', 'toggle_focus', async ({ campaign: c, saveNow }) => {
      const cur = new Set(c.focusEvents || []);
      const on = !cur.has(eventId);
      if (on) cur.add(eventId); else cur.delete(eventId);
      c.focusEvents = [...cur];
      c.planRevisions.forEach((p) => { if (p.status === 'active') p.status = 'stale'; });
      const st = this.current?.replay.state;
      const blocked = on && st ? engagementView(st, this.pack(), { sideLines: c.sideLines }).blockedBy({ eventId }, st.clock.lo) : null;
      if (blocked) {
        const pack = this.pack();
        const title = pack.events.get(eventId)?.title || eventId;
        const eng = engagementView(st!, pack, { sideLines: c.sideLines });
        const resolved = resolveTopicKey(
          { scopeKind: 'event', scopeRef: eventId, scopeLabel: title },
          pack,
          st!.contacts || [],
          { sideLines: c.sideLines, existingTopics: eng.topics, entityName: (id) => this.current?.index.entityName(id) || id },
        );
        const last = this.host.readTranscript().filter((e) => e.role !== 'system').slice(-1)[0];
        const tick = st!.clock.lo;
        const rec: RecordDraft = {
          recordId: newId('rec'), kind: 'engagement', storyTime: { lo: tick, hi: tick, precision: 'minute' }, sourceRefs: [], factsSetOrUnset: [], eventOccurrenceIds: [],
          visibility: { mode: 'public', knower_ids: [] }, summary: `Player allowed contact again: ${title} (Canon Engine panel)`, evidenceKind: 'direct',
          engagement: {
            scopeKind: 'event',
            scopeRef: eventId,
            scopeLabel: title,
            stance: 'reopened',
            quote: '',
            until: null,
            source: 'ui',
            topicKey: resolved.topicKey,
            topicLabel: resolved.topicLabel.slice(0, 300),
          },
        };
        c.manualRecords = [...(c.manualRecords || []), { afterMessageId: last ? last.messageId : null, record: rec, at: this.host.now() }];
        delete c.integrationCache;
      }
      await saveNow();
      if (blocked && c.enabled && this.packCache?.hash === c.packHash) {
        await this.refreshLocalReplayAndPersist(c, this.packCache.loaded, saveNow, 'reopen_focus');
      }
      return on;
    });
  }

  /** A focused event that has been settled (happened, changed or did not happen) or whose window has passed is unfocused. */
  private pruneFocus(c: CampaignData, pack: LoadedPack, state: WorldState) {
    if (!c.focusEvents?.length) return;
    const keep = c.focusEvents.filter((id) => { const t = pack.timeIndex.find((x) => x.id === id); return !state.dispositions.has(id) && (!t || t.hi >= state.clock.lo); });
    if (keep.length !== c.focusEvents.length) c.focusEvents = keep;
  }

  /** A preferred event that has been settled or whose window has passed is no longer preferred. */
  private prunePreferred(c: CampaignData, pack: LoadedPack, state: WorldState) {
    const live = (k: string) => { if (!k.startsWith('event:')) return true; const id = k.slice(6); const t = pack.timeIndex.find((x) => x.id === id); return !state.dispositions.has(id) && (!t || t.hi >= state.clock.lo); };
    if (c.preferredScopes?.length) { const keep = c.preferredScopes.filter(live); if (keep.length !== c.preferredScopes.length) c.preferredScopes = keep; }
    if (c.avoidedScopes?.length) { const keep = c.avoidedScopes.filter(live); if (keep.length !== c.avoidedScopes.length) c.avoidedScopes = keep; }
  }

  focusEvents(): Set<Id> { return new Set(this.campaign()?.focusEvents || []); }

  /** 优先: let the world bring this matter to the player even while another event is under way (allowed, not required). */
  async togglePreferred(scope: string): Promise<boolean> {
    if (!this.campaign()) return false;
    return this.runScopedCampaignMutation('mutate', 'toggle_preferred', async ({ campaign: c, saveNow }) => {
      const cur = new Set(c.preferredScopes || []);
      const on = !cur.has(scope);
      if (on) cur.add(scope); else cur.delete(scope);
      c.preferredScopes = [...cur];
      if (on && c.avoidedScopes?.includes(scope)) c.avoidedScopes = c.avoidedScopes.filter((x) => x !== scope);
      await saveNow();
      return on;
    });
  }

  /** 避免: the world does not bring this matter to the player (no contact about it is offered; harm that already has
   *  an actual cause still reaches them). Ends by itself when the matter is settled or its time has passed. */
  async toggleAvoided(scope: string): Promise<boolean> {
    if (!this.campaign()) return false;
    return this.runScopedCampaignMutation('mutate', 'toggle_avoided', async ({ campaign: c, saveNow }) => {
      const cur = new Set(c.avoidedScopes || []);
      const on = !cur.has(scope);
      if (on) cur.add(scope); else cur.delete(scope);
      c.avoidedScopes = [...cur];
      if (on && c.preferredScopes?.includes(scope)) c.preferredScopes = c.preferredScopes.filter((x) => x !== scope);
      await saveNow();
      this.emit();
      return on;
    });
  }

  /** 整理本局事件: the analysis model groups the player's events (not canon events) into episodes for the
   *  timeline. Display only — history, causes and the GM context are unchanged. Groups are checked here:
   *  known ids only, each event once, members consecutive in time order; anything else stays ungrouped. */
  async digestEvents(signal?: AbortSignal): Promise<{ groups: number; events: number }> {
    const c = this.campaign();
    if (!c || !this.current) throw new EngineError('incompatible_adapter', 'engine state unavailable');
    if (this.opActive) throw new EngineError('incompatible_adapter', '世界织机 is working on a reply; wait or cancel it first.');
    const fence = this.captureMutationFence('mutate');
    this.assertMutationFence(fence, 'digest_events:pre');
    const state = this.current.replay.state;
    const origin = c.binding.originDate || null;
    const names = (ids: string[]) => ids.map((x) => this.current!.index.entityName(x)).join('、');
    const events = [...state.occurrences.values()].filter((o) => !o.packEventId).sort((a, b) => a.time.lo - b.time.lo || a.seq - b.seq);
    const groups: import('./types').DigestGroup[] = [];
    const BATCH = 80;
    for (let b = 0; b < events.length; b += BATCH) {
      const batch = events.slice(b, b + BATCH);
      // short aliases instead of long occurrence ids: cheaper, and nothing to mistype
      const alias = new Map(batch.map((o, i) => [`e${i + 1}`, o.occurrenceId]));
      const pos = new Map(batch.map((o, i) => [o.occurrenceId, i]));
      const out = await this.withTimeout(signal => callStructured<{ groups: { member_ids: string[]; title: string; summary: string }[] }>(this.host.model, 'digest', PROMPTS.digest, {
        events: batch.map((o, i) => ({ id: `e${i + 1}`, time: formatTick(o.time.lo, origin), title: o.title, what: o.account.length > 140 ? o.account.slice(0, 137) + '…' : o.account, where: names(o.locations), who: names(o.actors) })),
      }, { signal, operationId: 'digest', log: (l) => this.debugLog('task', l), maxTokens: 6000 }), this.settings.taskTimeoutMs * 4, signal);
      this.assertMutationFence(fence, 'digest_events:batch');
      const used = new Set<string>();
      for (const g of out.groups) {
        const ids = uniq(g.member_ids.map((x) => alias.get(x.trim()) || '').filter((x) => x && !used.has(x)));
        const ps = ids.map((x) => pos.get(x)!).sort((p, q) => p - q);
        if (ids.length < 2 || ps[ps.length - 1] - ps[0] !== ps.length - 1) continue; // not a consecutive run: leave ungrouped
        ids.forEach((x) => used.add(x));
        groups.push({ id: newId('dg'), title: g.title.trim().slice(0, 40), summary: g.summary.trim().slice(0, 600), members: ps.map((p) => batch[p].occurrenceId) });
      }
    }
    this.assertMutationFence(fence, 'digest_events:pre_save');
    c.eventDigest = { at: this.host.now(), groups };
    await this.host.save();
    return { groups: groups.length, events: groups.reduce((n, g) => n + g.members.length, 0) };
  }

  async clearDigest(): Promise<void> {
    if (!this.campaign()?.eventDigest) return;
    return this.runScopedCampaignMutation('mutate', 'clear_digest', async ({ campaign: c, saveNow }) => {
      if (!c.eventDigest) return;
      delete c.eventDigest;
      await saveNow();
    });
  }

  /** Digest groups whose events still exist (edits may have removed some); a group needs 2+ remaining events. */
  digestGroups(): import('./types').DigestGroup[] {
    const c = this.campaign();
    const occ = this.current?.replay.state.occurrences;
    if (!c?.eventDigest || !occ) return [];
    return c.eventDigest.groups.map((g) => ({ ...g, members: g.members.filter((m) => occ.has(m)) })).filter((g) => g.members.length >= 2);
  }

  private focusLines(index: WorldIndex, clock: number): string[] {
    const c = this.campaign();
    if (!c?.focusEvents?.length) return [];
    const origin = c.binding.originDate || null;
    // a later refusal outweighs an older 关注 (the player's latest decision wins)
    const eng = engagementView(index.state, index.pack, { sideLines: c.sideLines });
    return focusedLive(index.pack, index.state, c.focusEvents, clock, 24 * 60, this.hardAnchorPolicy()).filter((f) => !eng.blockedBy({ eventId: f.event.id }, clock)).map((f) => `- ${f.event.title} (${formatTick(f.lo, origin)} – ${formatTick(f.hi, origin)}${f.lo <= clock ? ', under way now' : ''}): ${f.event.summary.length > 260 ? f.event.summary.slice(0, 257) + '…' : f.event.summary}`);
  }

  /** Events the player forced to complete. */
  forcedEvents(): Set<Id> {
    return new Set((this.campaign()?.manualRecords || []).map((m) => m.record.packEventId!).filter(Boolean));
  }

  // ---------------------------------------------------------------------------------------------
  // Inspector data

  /** Read-only data for the history graph views (pack + current replayed state). */
  graphSource(): { pack: LoadedPack; state: WorldState | null; origin: { y: number; m: number; d: number } | null } | null {
    const c = this.campaign();
    if (!c) return null;
    return { pack: this.pack(), state: this.current?.index.state || null, origin: c.binding.originDate || null };
  }

  /** Organizations as they stand now in this game (leader, members, status from the game's state) and the pack's
   *  membership changes in time order with how they stand in this game. Changes still to come are canon spoilers:
   *  without spoilers only their number is given. */
  membershipView(spoilers: boolean): MembershipView | null {
    if (!this.campaign() || !this.current) return null;
    const view = membershipView(this.current.index, this.current.replay.state.clock.lo, this.campaign()!.binding.originDate, spoilers);
    const orgIds = view.now.map((r) => r.id).filter((id): id is Id => Boolean(id));
    if (orgIds.length) {
      try {
        const sliceInput = this.buildEntitySliceInput('current', true);
        if (sliceInput) {
          const scales = batchEvaluateOrgScalesAt(
            sliceInput,
            orgIds,
            { tick: this.current.replay.state.clock.hi },
            { mode: 'current', spoilers, includeAssets: true, computePeak: false },
          );
          for (const row of view.now) {
            if (!row.id) continue;
            const scale = scales.get(row.id);
            if (scale) row.scale = scale;
          }
        }
      } catch {
        // Keep legacy membershipView behavior resilient if scale enrichment fails
      }
    }
    return view;
  }

  private buildEntitySliceInput(mode: 'current' | 'pack', includeAssets = true): EntitySliceRuntimeInput | null {
    const c = this.campaign();
    if (!c) return null;
    const pack = this.pack();
    const cur = this.current;
    if (mode === 'current' && !cur) return null;
    const playerId = this.playerProfile()?.profile.playerId ?? cur?.index.playerId ?? null;
    const playerSourceId = cur ? playerIdentitySource(cur.index) : null;
    const origin = c.binding.originDate || parseOriginLabel(pack.pack.calendar.origin_label) || null;
    const entries = mode === 'current' && includeAssets && c.assetJournal?.length ? this.peekTranscript() : undefined;
    const cardBridge = entries ? this.host.cardBridge?.(entries) : undefined;
    const nowTick = cur ? cur.replay.state.clock.hi : c.binding.startTick;
    const livingWorld =
      mode === 'current'
      && cur
      && this.livingWorldMode() !== 'off'
      && !c.nsfwMode
      && c.livingWorld?.batches?.length
        ? reduceLivingWorld(c.livingWorld, c.manifest, cur.replay, nowTick)
        : null;
    return {
      pack,
      state: cur?.index.state ?? null,
      idx: cur?.index ?? null,
      replay: cur?.replay ?? null,
      manifest: c.manifest,
      assetJournal: c.assetJournal,
      cardBridge,
      playerId,
      playerSourceId,
      origin,
      startTick: c.binding.startTick,
      livingWorld,
    };
  }

  /** M24: Complete UI-ready temporal timeline data for a person or organization (0 LLM calls). */
  entityTimeline(req: {
    entityId: Id;
    entityKind?: 'person' | 'organization';
    mode: 'current' | 'pack';
    spoilers: boolean;
  }): EntityTimelineData | null {
    const sliceInput = this.buildEntitySliceInput(req.mode, true);
    if (!sliceInput) return null;
    const resolvedId = sliceInput.idx
      ? playerIdentityId(sliceInput.idx, canonicalEntityId(sliceInput.idx, req.entityId))
      : req.entityId;
    return buildEntityTimelineData({
      ...sliceInput,
      entityId: resolvedId,
      entityKind: req.entityKind,
      mode: req.mode,
      spoilers: req.spoilers,
      includeAssets: true,
    });
  }

  /** M24: Runtime entity snapshot at any checkpoint (blind-play 5-gate safe, 0 LLM calls). */
  entitySnapshotAt(
    entityId: Id,
    cp: SliceCheckpoint,
    opts: { mode: 'current' | 'pack'; spoilers: boolean; includeAssets?: boolean; clampFuture?: boolean },
  ): EntitySnapshot | null {
    const sliceInput = this.buildEntitySliceInput(opts.mode, opts.includeAssets !== false);
    if (!sliceInput) return null;
    const resolvedId = sliceInput.idx
      ? playerIdentityId(sliceInput.idx, canonicalEntityId(sliceInput.idx, entityId))
      : entityId;
    return projectRuntimeEntitySnapshot(sliceInput, resolvedId, cp, opts);
  }

  /** M24/M25: Lightweight batch entity track sampler for 3D 60fps rendering (0 LLM calls). */
  sampleEntityTrack(
    entityIds: readonly Id[],
    ticks: readonly number[],
    opts: { mode: 'current' | 'pack'; spoilers: boolean },
  ): EntityTrackSample[] {
    const sliceInput = this.buildEntitySliceInput(opts.mode, true);
    if (!sliceInput) return [];
    return sampleRuntimeEntityTrack(sliceInput, entityIds, ticks, { ...opts, includeAssets: true });
  }

  /** M25: Fast batch organization scale sampler across up to 12 ticks (0 LLM calls, <= 1 readTranscript). */
  spacetimeOrgScales(
    orgIds: readonly Id[],
    ticks: readonly number[],
    opts: { mode: 'current' | 'pack'; spoilers: boolean },
  ): Map<Id, SpacetimeOrgScalePoint[]> {
    const out = new Map<Id, SpacetimeOrgScalePoint[]>();
    const uniqueOrgIds = Array.from(new Set(orgIds.filter((id): id is Id => typeof id === 'string' && id.length > 0))).sort();
    const rawTicks = Array.from(new Set(ticks.filter((t) => Number.isFinite(t)))).sort((a, b) => a - b);
    if (!uniqueOrgIds.length || !rawTicks.length) return out;
    const sampledTicks = rawTicks.length <= 12
      ? rawTicks
      : Array.from({ length: 12 }, (_, i) => rawTicks[Math.round((i / 11) * (rawTicks.length - 1))]);
    const uniqueSampledTicks: number[] = [];
    for (const t of sampledTicks) {
      if (!uniqueSampledTicks.length || uniqueSampledTicks[uniqueSampledTicks.length - 1] !== t) {
        uniqueSampledTicks.push(t);
      }
    }
    const sliceInput = this.buildEntitySliceInput(opts.mode, true);
    if (!sliceInput) return out;
    for (const id of uniqueOrgIds) out.set(id, []);
    for (const t of uniqueSampledTicks) {
      const scales = batchEvaluateOrgScalesAt(
        sliceInput,
        uniqueOrgIds,
        { tick: t },
        { mode: opts.mode, spoilers: opts.spoilers, includeAssets: true, computePeak: false },
      );
      for (const id of uniqueOrgIds) {
        const s = scales.get(id);
        if (!s) continue;
        out.get(id)!.push({
          tick: t,
          scaleWeight: s.scaleWeight,
          tier: s.tier,
          dissolved: s.dissolved,
        });
      }
    }
    return out;
  }

  /** M24 Track 2: Record a replay-safe, floor-anchored organization scale/dissolution/territory change (0 LLM calls, 0 notices). */
  async recordOrgGrowth(
    orgId: Id,
    payload: {
      atTick?: number;
      tier: OrgScaleTier | 'auto';
      dissolved?: boolean;
      territoryIds?: Id[];
      note?: string;
      source?: OrgGrowthSource;
    },
  ): Promise<boolean> {
    if (this.opActive) return false;
    const c = this.campaign();
    const cur = this.current;
    if (!c || !cur) return false;

    const targetOrgId = canonicalEntityId(cur.index, orgId);
    if (!cur.index.entityExists(targetOrgId) || cur.index.entityKind(targetOrgId) !== 'organization') {
      return false;
    }
    const validTier = payload.tier === 'auto' || (ORG_SCALE_TIERS as readonly string[]).includes(payload.tier);
    if (!validTier) return false;

    const nowTick = cur.replay.state.clock.lo;
    const effectiveAtTick =
      typeof payload.atTick === 'number' && Number.isFinite(payload.atTick)
        ? Math.round(payload.atTick)
        : nowTick;
    const source: OrgGrowthSource =
      payload.source === 'living_world' || payload.source === 'convergence' ? payload.source : 'ui';
    const cleanNote = typeof payload.note === 'string' ? payload.note.trim().slice(0, 300) : '';
    const cleanTerritories = Array.isArray(payload.territoryIds)
      ? [...new Set(payload.territoryIds.map((id) => canonicalEntityId(cur.index, String(id || '').trim())).filter(Boolean))]
      : [];

    const existingEntries = cur.index.state.orgGrowth.get(targetOrgId) || [];
    let currentlyForcedDissolved = false;
    for (const e of existingEntries) {
      if (e.tick > effectiveAtTick) continue;
      if (e.mode === 'auto') currentlyForcedDissolved = false;
      else if (e.mode === 'dissolve') currentlyForcedDissolved = true;
      else if (e.mode === 'restore') currentlyForcedDissolved = false;
    }

    const changes: OrgGrowthChange[] = [];
    if (payload.dissolved === true) {
      changes.push({
        orgId: targetOrgId,
        mode: 'dissolve',
        atTick: effectiveAtTick,
        ...(cleanTerritories.length ? { territoryIds: cleanTerritories } : {}),
        ...(cleanNote ? { note: cleanNote } : {}),
        source,
      });
    } else if (payload.tier === 'auto') {
      if (payload.dissolved === false && currentlyForcedDissolved) {
        changes.push({
          orgId: targetOrgId,
          mode: 'restore',
          atTick: effectiveAtTick,
          ...(cleanTerritories.length ? { territoryIds: cleanTerritories } : {}),
          ...(cleanNote ? { note: cleanNote } : {}),
          source,
        });
      } else {
        changes.push({
          orgId: targetOrgId,
          mode: 'auto',
          atTick: effectiveAtTick,
          ...(cleanNote ? { note: cleanNote } : {}),
          source,
        });
      }
    } else {
      if (payload.dissolved === false && currentlyForcedDissolved) {
        changes.push({
          orgId: targetOrgId,
          mode: 'restore',
          atTick: effectiveAtTick,
          source,
        });
      }
      changes.push({
        orgId: targetOrgId,
        mode: 'set',
        tier: payload.tier,
        atTick: effectiveAtTick,
        ...(cleanTerritories.length ? { territoryIds: cleanTerritories } : {}),
        ...(cleanNote ? { note: cleanNote } : {}),
        source,
      });
    }

    const anchor = this.manualAnchorRef();
    const orgName = cur.index.entityName(targetOrgId);
    const rec: RecordDraft = {
      recordId: newId('rec'),
      kind: 'org_growth',
      storyTime: { lo: nowTick, hi: nowTick, precision: 'minute' },
      sourceRefs: [],
      factsSetOrUnset: [],
      eventOccurrenceIds: [],
      visibility: { mode: 'public', knower_ids: [] },
      summary: `Org growth (${payload.dissolved ? 'dissolve' : payload.tier}) on ${orgName}${cleanNote ? `: ${cleanNote}` : ''}`.slice(0, 300),
      evidenceKind: 'direct',
      orgGrowth: changes,
    };
    const manualEntry: ManualRecord = {
      afterMessageId: anchor.messageId,
      ...(anchor.messageId !== null ? { afterVariantId: anchor.variantId, afterContentHash: anchor.contentHash } : {}),
      record: rec,
      at: this.host.now(),
    };
    c.manualRecords = [...(c.manualRecords || []), manualEntry];
    delete c.integrationCache;
    c.configRevisions.push({ at: this.host.now(), summary: `Org growth ${targetOrgId} -> ${payload.dissolved ? 'dissolve' : payload.tier}` });
    await this.host.save();
    await this.reconcile('org_growth', { allowModel: false });
    return true;
  }

  /** M24 Track 2: Revert a manual org_growth record (0 stateHash drift when removed) or append an anchored 'auto' reset for non-manual records. */
  async revertOrgGrowth(orgId: Id, recordId?: string): Promise<boolean> {
    if (this.opActive) return false;
    const c = this.campaign();
    const cur = this.current;
    if (!c || !cur) return false;

    const targetOrgId = canonicalEntityId(cur.index, orgId);
    const matchesOrg = (id: Id): boolean =>
      id === orgId || id === targetOrgId || canonicalEntityId(cur.index, id) === targetOrgId;

    const manualList = c.manualRecords || [];
    let matchIdx = -1;
    if (recordId) {
      matchIdx = manualList.findIndex(
        (m) =>
          m.record.kind === 'org_growth'
          && m.record.recordId === recordId
          && (m.record.orgGrowth || []).some((g) => matchesOrg(g.orgId)),
      );
    } else {
      for (let i = manualList.length - 1; i >= 0; i--) {
        const m = manualList[i];
        if (m.record.kind === 'org_growth' && (m.record.orgGrowth || []).some((g) => matchesOrg(g.orgId))) {
          matchIdx = i;
          break;
        }
      }
    }

    if (matchIdx >= 0) {
      const target = manualList[matchIdx];
      const remainingChanges = (target.record.orgGrowth || []).filter((g) => !matchesOrg(g.orgId));
      const nextManual = [...manualList];
      if (remainingChanges.length === 0) {
        nextManual.splice(matchIdx, 1);
      } else {
        nextManual[matchIdx] = {
          ...target,
          record: { ...target.record, orgGrowth: remainingChanges },
        };
      }
      c.manualRecords = nextManual;
      delete c.integrationCache;
      c.configRevisions.push({ at: this.host.now(), summary: `Reverted manual org growth on ${targetOrgId}` });
      await this.host.save();
      await this.reconcile('org_growth', { allowModel: false });
      return true;
    }

    // Non-manual source record: check whether state.orgGrowth has an active non-auto entry for this org
    const activeEntries = cur.index.state.orgGrowth.get(targetOrgId) || [];
    const hasNonAuto = activeEntries.some((e) => e.mode !== 'auto' && (!recordId || e.recordId === recordId));
    if (!hasNonAuto) return false;

    const nowTick = cur.replay.state.clock.lo;
    const anchor = this.manualAnchorRef();
    const orgName = cur.index.entityName(targetOrgId);
    const rec: RecordDraft = {
      recordId: newId('rec'),
      kind: 'org_growth',
      storyTime: { lo: nowTick, hi: nowTick, precision: 'minute' },
      sourceRefs: [],
      factsSetOrUnset: [],
      eventOccurrenceIds: [],
      visibility: { mode: 'public', knower_ids: [] },
      summary: `Revert org growth (auto) on ${orgName}`.slice(0, 300),
      evidenceKind: 'direct',
      orgGrowth: [{
        orgId: targetOrgId,
        mode: 'auto',
        atTick: nowTick,
        source: 'ui',
      }],
    };
    const manualEntry: ManualRecord = {
      afterMessageId: anchor.messageId,
      ...(anchor.messageId !== null ? { afterVariantId: anchor.variantId, afterContentHash: anchor.contentHash } : {}),
      record: rec,
      at: this.host.now(),
    };
    c.manualRecords = [...manualList, manualEntry];
    delete c.integrationCache;
    c.configRevisions.push({ at: this.host.now(), summary: `Reset non-manual org growth on ${targetOrgId} -> auto` });
    await this.host.save();
    await this.reconcile('org_growth', { allowModel: false });
    return true;
  }

  /** 常态 of the people, as the timeline window shows them (see views.natureView). */
  natureView(spoilers: boolean): NatureViewData | null {
    if (!this.campaign() || !this.current) return null;
    return natureView(this.current.index, spoilers, this.playerProfile()?.profile.playerId, this.campaign()!.binding.originDate);
  }

  /** NSFW 模式 (nsfw/index.ts): whether it is on in this game. */
  nsfwMode(): boolean {
    return !!this.campaign()?.nsfwMode;
  }

  /** The player turns NSFW 模式 on or off (the inspector's button); kept with this game (persists & verifies even while paused or pack-missing!). */
  async setNsfwMode(on: boolean): Promise<void> {
    if (!this.campaign()) return;
    return this.runScopedCampaignMutation('mutate', 'set_nsfw_mode', async ({ campaign: c, saveNow }) => {
      if (Boolean(c.nsfwMode) === Boolean(on)) return;
      c.nsfwMode = Boolean(on);
      c.configRevisions.push({ at: this.host.now(), summary: `NSFW mode ${on ? 'on' : 'off'}` });
      await saveNow();
      this.emit();
    });
  }

  /** Director narrative pacing tier for this campaign ('slow' | 'episodic' | 'chapter'). */
  pacing(): NarrativePacing {
    return normalizePacing(this.gameplaySource('narrativePacing').value ?? this.settings.narrativePacing);
  }

  /** Alias of `pacing()` for host/UI callers. */
  narrativePacing(): NarrativePacing {
    return this.pacing();
  }

  /** True when this campaign has an explicit local narrative pacing override (Scheme A). */
  hasPacingOverride(): boolean {
    return this.gameplaySource('narrativePacing').source !== 'global';
  }

  /** Restore this campaign's narrative pacing to follow global defaults (Scheme A: removes local override & verifies on disk). */
  async clearPacingOverride(): Promise<void> {
    if (!this.campaign()) return;
    return this.runScopedCampaignMutation('mutate', 'clear_pacing_override', async ({ campaign: c, saveNow }) => {
      if (!writeGameplayValue(c, 'narrativePacing')) return;
      c.configRevisions.push({ at: this.host.now(), summary: 'Narrative pacing restored to follow global default' });
      await saveNow();
      this.emit();
    });
  }

  /** Switch this campaign's narrative pacing tier (0 LLM calls, persisted & verified even while paused or pack-missing). */
  async setPacing(mode: NarrativePacing): Promise<void> {
    if (!this.campaign()) return;
    return this.runScopedCampaignMutation('mutate', 'set_pacing', async ({ campaign: c, saveNow }) => {
      const next = normalizePacing(mode);
      if (!writeGameplayValue(c, 'narrativePacing', next)) return;
      c.configRevisions.push({ at: this.host.now(), summary: `Narrative pacing set to ${next}` });
      await saveNow();
      this.emit();
    });
  }

  // ---------------------------------------------------------------------------------------------
  // Dual-Track Living World Engine (M18): 0-cost UI APIs, manual evolution & internal helpers

  private ensureLivingWorldState(c: CampaignData): LivingWorldState {
    if (!c.livingWorld) c.livingWorld = emptyLivingWorldState();
    if (!c.livingWorld.batches) c.livingWorld.batches = [];
    if (!c.livingWorld.prefs) c.livingWorld.prefs = emptyLivingWorldPrefs();
    if (!c.livingWorld.prefs.followedIds) c.livingWorld.prefs.followedIds = [];
    if (!c.livingWorld.prefs.readIds) c.livingWorld.prefs.readIds = [];
    if (!c.livingWorld.prefs.dismissedIds) c.livingWorld.prefs.dismissedIds = [];
    return c.livingWorld;
  }

  private visitedPlacesFromReplay(replayRes: ReplayResult, index: WorldIndex, extra: readonly Id[] = []): Id[] {
    const out: Id[] = [];
    for (const a of replayRes.applied) {
      if (a.interp.flashback) continue;
      for (const p of a.interp.places || []) {
        if (index.entityExists(p) && index.entityKind(p) === 'place') out.push(p);
      }
    }
    for (const p of extra) {
      if (index.entityExists(p) && index.entityKind(p) === 'place') out.push(p);
    }
    return uniq(out);
  }

  private activePlayerGuise(index: WorldIndex, playerId: Id | null, present?: readonly Id[]): Id | null {
    if (!playerId) return null;
    if (present?.length) {
      const mappedPlayer = playerIdentityId(index, canonicalEntityId(index, playerId));
      const body = new Set(index.bodyClusterOf(mappedPlayer).map((id) => playerIdentityId(index, canonicalEntityId(index, id))));
      const pres = present.map((id) => playerIdentityId(index, canonicalEntityId(index, id)));
      if (pres.includes(mappedPlayer)) return mappedPlayer;
      const alt = pres.find((id) => body.has(id));
      if (alt) return alt;
    }
    return playerId;
  }

  private hasUnconsumedCrossRipple(
    activeRipples: readonly CrossWorldRipple[],
    reduced: ReducedLivingWorld,
  ): boolean {
    if (!activeRipples.length) return false;
    const seenRippleIds = new Set<string>();
    for (const p of [...reduced.pulses, ...reduced.archivedPulses]) {
      if (p.sourceRippleId) seenRippleIds.add(p.sourceRippleId);
    }
    return activeRipples.some(
      (r) => r.arrived && (r.radius === 'global' || r.radius === 'regional') && !seenRippleIds.has(r.id),
    );
  }

  /**
   * M27 shared idempotent writer for validated Living World cross-world relation edges.
   * Performs concurrent live-transcript anchor verification + 2-layer idempotency deduplication
   * (`manualRecords.convergenceRippleId` + active `index.relationsOf(a)` normalized bond match),
   * stamping full `(afterMessageId, afterVariantId, afterContentHash)` for 100% atomic rollback (`replay.ts:323`).
   */
  private stageOrCommitCrossRelations(
    c: CampaignData,
    index: WorldIndex,
    crossRelations: readonly ValidatedCrossWorldRelation[] | undefined,
    anchor: LivingWorldAnchor,
    targetTick: number,
  ): ManualRecord[] {
    if (!crossRelations?.length) return [];
    const liveNonSys = this.host.readTranscript().filter((e) => e.role !== 'system');
    const lastLive = liveNonSys.length ? liveNonSys[liveNonSys.length - 1] : null;
    if (anchor.messageId === null) {
      if (lastLive !== null) return [];
    } else if (
      !lastLive
      || lastLive.messageId !== anchor.messageId
      || lastLive.variantId !== anchor.variantId
      || lastLive.contentHash !== anchor.contentHash
    ) {
      return [];
    }

    const existingKeys = new Set<string>(
      (c.manualRecords || [])
        .map((m) => m.convergenceRippleId)
        .filter((k): k is string => typeof k === 'string' && k.length > 0),
    );
    const added: ManualRecord[] = [];
    const nowMs = this.host.now();

    for (const cr of crossRelations) {
      if (!cr || !cr.idempotencyKey) continue;
      if (existingKeys.has(cr.idempotencyKey)) continue;
      const targetNorm = normalizeName(cr.relation);
      const alreadySame = index.relationsOf(cr.a).some(
        (entry) => entry.other === cr.b && !entry.rel.ended && normalizeName(entry.rel.bond) === targetNorm,
      );
      if (alreadySame) continue;

      const nameA = index.entityName(cr.a);
      const nameB = index.entityName(cr.b);
      const srcWorldLabel = c.convergence?.worlds.find((w) => w.worldKey === cr.sourceWorldKey)?.label || cr.sourceWorldKey;
      const dstWorldLabel = c.convergence?.worlds.find((w) => w.worldKey === cr.targetWorldKey)?.label || cr.targetWorldKey;
      const relChange: RelationChange = {
        people: [cr.a, cr.b],
        bond: cr.relation,
        views: (cr.views || []).map((v) => ({
          who: v.who,
          ...(v.address?.length ? { address: v.address } : {}),
          sees: v.sees,
        })),
        quote: `跨界涟漪（${srcWorldLabel} → ${dstWorldLabel}）：${cr.relation}`.slice(0, 180),
        source: 'play',
      };
      const rec: RecordDraft = {
        recordId: newId('rec'),
        kind: 'relation',
        storyTime: { lo: targetTick, hi: targetTick, precision: 'minute' },
        sourceRefs: [],
        factsSetOrUnset: [],
        eventOccurrenceIds: [],
        visibility: { mode: 'public', knower_ids: [] },
        summary: `跨界关系（${srcWorldLabel} ↔ ${dstWorldLabel}）：${nameA} ↔ ${nameB} — ${cr.relation}`.slice(0, 260),
        evidenceKind: 'adjudication',
        relations: [relChange],
      };
      const manualEntry: ManualRecord = {
        afterMessageId: anchor.messageId,
        ...(anchor.messageId !== null
          ? { afterVariantId: anchor.variantId, afterContentHash: anchor.contentHash }
          : {}),
        record: rec,
        at: nowMs,
        convergenceRippleId: cr.idempotencyKey,
      };
      existingKeys.add(cr.idempotencyKey);
      added.push(manualEntry);
    }

    if (added.length) {
      c.manualRecords = [...(c.manualRecords || []), ...added];
    }
    return added;
  }

  private buildLivingWorldInput(opts: {
    mode: 'tick' | 'catchup';
    index: WorldIndex;
    pack: LoadedPack;
    c: CampaignData;
    reduced: ReducedLivingWorld;
    acquaintances: LivingWorldAcquaintance[];
    targetTick: number;
    lastTick: number;
    presentIds: readonly Id[];
    playerId: Id | null;
    activeRipples?: readonly CrossWorldRipple[];
    worldSchedule?: WorldSchedulePlan;
    sceneEntityIds?: readonly Id[];
    userMentionedEntityIds?: readonly Id[];
  }) {
    const { mode, index, pack, c, reduced, acquaintances, targetTick, lastTick, presentIds, playerId } = opts;
    const origin = c.binding.originDate || null;
    const followedSet = new Set(c.livingWorld?.prefs?.followedIds || []);
    const conv = c.convergence && c.convergence.worlds.length > 1 ? sanitizeConvergenceConfig(c.convergence) ?? null : null;
    const isMultiWorld = Boolean(conv && conv.worlds.length > 1);
    const activeRipples = isMultiWorld
      ? (opts.activeRipples ?? propagateCrossWorldRipples(pack, index.state, conv, targetTick, { policy: this.hardAnchorPolicy() }))
      : [];
    const worldSchedule = isMultiWorld
      ? (opts.worldSchedule ?? scheduleWorldTiers({
          convergence: conv,
          nowTick: targetTick,
          sceneEntityIds: opts.sceneEntityIds ?? presentIds,
          presentIds,
          sceneFrameId: sceneFrameOf(index.state),
          activeRipples,
          userMentionedEntityIds: opts.userMentionedEntityIds,
        }))
      : null;

    const flavorCues = uniq([
      pack.pack.description ? pack.pack.description.slice(0, 240) : '',
      pack.pack.calendar.origin_label || '',
      pack.pack.calendar.notes ? pack.pack.calendar.notes.slice(0, 140) : '',
      pack.pack.combat?.basis ? pack.pack.combat.basis.slice(0, 140) : '',
      ...[...pack.entities.values()]
        .filter((e) => (e.kind === 'world' || e.kind === 'organization' || e.kind === 'place') && (!isMultiWorld || isEntityAllowedAtTick(e.id, conv, targetTick)))
        .slice(0, 6)
        .map((e) => `${e.name}: ${e.static_description.slice(0, 80)}`),
    ].filter(Boolean));
    const hardRegister = pendingHard(pack, index.state, this.hardAnchorPolicy(), targetTick)
      .filter((h) => !isMultiWorld || isEventAllowedAtTick(h.event.id, conv, targetTick))
      .map((h) => ({
        id: h.event.id,
        title: h.event.title,
        window: `${formatTick(h.lo, origin)} - ${formatTick(h.hi, origin)}`,
      }));
    const unavailableEntities: string[] = [];
    for (const e of [...pack.entities.values(), ...index.state.runtimeEntities.values()]) {
      if (isMultiWorld && !isEntityAllowedAtTick(e.id, conv, targetTick)) continue;
      const reason = this.entityUnavailable(index, targetTick, e.id);
      if (reason) {
        unavailableEntities.push(`${e.id} | ${e.name} | ${reason}`);
        if (unavailableEntities.length >= 60) break;
      }
    }
    const eng = engagementView(index.state, pack, { sideLines: c.sideLines });
    const blockedTopics = uniq([
      ...eng.bindingTopics(targetTick).map((t) => t.topicLabel || t.topicKey),
      ...(c.avoidedScopes || []),
    ]);
    const identitySecrecyGuard = index.identityLinksNow()
      .filter((l) => l.secrecy !== 'public' && (!isMultiWorld || (isEntityAllowedAtTick(l.a, conv, targetTick) && isEntityAllowedAtTick(l.b, conv, targetTick))))
      .map((l) => ({
        a: l.a,
        a_name: index.entityName(l.a),
        b: l.b,
        b_name: index.entityName(l.b),
        mode: l.mode,
        secrecy: l.secrecy,
        player_knows: playerId ? index.knowsIdentityLink(playerId, l.a, l.b) : false,
      }));
    const priorityIds = uniq([
      ...acquaintances.flatMap((a) => [a.repId, ...a.otherIdentities]),
      ...presentIds,
      ...reduced.pulses.flatMap((p) => [...p.entityIds, ...p.placeIds, ...p.orgIds]),
    ]).filter((id) => index.entityExists(id));
    const regIds = isMultiWorld && worldSchedule
      ? allocateLivingWorldRegistryIds(pack, index.state, worldSchedule, activeRipples, priorityIds, 80)
      : uniq([
          ...priorityIds,
          ...[...pack.entities.values()].filter((e) => e.kind === 'place').slice(0, 20).map((e) => e.id),
          ...[...pack.entities.values()].filter((e) => e.kind === 'organization').slice(0, 20).map((e) => e.id),
          ...[...pack.entities.values()].filter((e) => e.kind === 'person').slice(0, 20).map((e) => e.id),
        ]).filter((id) => index.entityExists(id));
    const registryLines = regIds.slice(0, 80).map((id) => `${id} | ${index.entityName(id)} | ${index.entityKind(id)}`);
    const recentPlayerRipples = [...index.state.occurrences.values()]
      .filter((o) => (o.origin === 'player' || o.origin === 'gm') && o.time.lo <= targetTick && playerVisible(index, o.visibility, playerId))
      .sort((a, b) => a.seq - b.seq)
      .slice(-6)
      .map((o) => `${formatTick(o.time.lo, origin)} ${o.title}: ${o.account.slice(0, 140)}`);

    return {
      world: {
        title: pack.pack.title,
        language: pack.pack.language || 'zh-CN',
        flavor_cues: flavorCues,
      },
      hard_register: hardRegister,
      unavailable_entities: unavailableEntities,
      blocked_topics: blockedTopics,
      identity_secrecy_guard: identitySecrecyGuard,
      registry: registryLines,
      active_pulses: mode === 'tick'
        ? reduced.pulses.map((p) => ({
            id: p.id,
            stage: p.stage,
            topic_label: p.topicLabel,
            entity_ids: p.entityIds,
            place_ids: p.placeIds,
            org_ids: p.orgIds,
            secret_truth: p.secretTruth,
            has_circle: !!p.circleScoped,
            has_public: !!p.publicOpen,
            public_headline: p.publicOpen?.headline ?? null,
            scheduled: p.publicOpen?.scheduledTick != null ? formatTick(p.publicOpen.scheduledTick, origin) : null,
            expires: p.expiresTick != null ? formatTick(p.expiresTick, origin) : null,
            updated: formatTick(p.updatedTick, origin),
            followed: followedSet.has(p.id),
          }))
        : [],
      pulse_slot_budget: mode === 'tick'
        ? {
            min: PULSE_ACTIVE_MIN,
            max: PULSE_ACTIVE_MAX,
            current: reduced.pulses.length,
            spawn_allowed: Math.max(0, PULSE_ACTIVE_MAX - reduced.pulses.length),
          }
        : { min: 0, max: 0, current: 0, spawn_allowed: 0 },
      active_acquaintances: acquaintances.map((a) => ({
        rep_id: a.repId,
        name: a.name,
        recent_actions: index.occurrencesForEntity(a.repId).map(id => index.state.occurrences.get(id))
          .filter(o => o && o.actors.includes(a.repId) && o.time.lo <= targetTick && !o.anonymous && !o.unverified
            && o.visibility.mode === 'public' && (o.origin === 'player' || o.origin === 'gm'))
          .sort((a,b) => b!.seq - a!.seq).slice(0, 2).map(o => o!.title.slice(0, 80)),
        other_identities: a.otherIdentities,
        relation: a.relation,
        absent_hours: a.absentMinutes != null ? Math.round((a.absentMinutes / 60) * 10) / 10 : null,
        prev_agenda: a.prevAgenda
          ? {
              goal: a.prevAgenda.goal,
              progress: a.prevAgenda.progress,
              next_move: a.prevAgenda.nextMove,
              expected_beat: a.prevAgenda.expectedBeat,
              public_summary: a.prevAgenda.publicSummary,
              private_plan: a.prevAgenda.privatePlan,
              location_id: a.prevAgenda.locationId,
            }
          : null,
      })),
      recent_player_ripples: recentPlayerRipples,
      ...(mode === 'tick' && isMultiWorld && activeRipples.length > 0
        ? {
            cross_world_ripples: activeRipples.slice(0, 4).map((r) => ({
              id: r.id,
              source_world: r.sourceWorldKey,
              target_world: r.targetWorldKey,
              link_kind: r.linkKind,
              radius: r.radius,
              max_visibility: r.maxVisibility,
              source_title: r.sourceTitle,
              source_summary: r.sourceSummary.slice(0, 180),
              sensors: r.sensors.map((s) => ({ id: s.entityId, name: s.name, kind: s.kind, reason: s.reason })),
              preserved_heritage: Boolean(r.preservedHeritage),
            })),
          }
        : {}),
      mode,
      time: {
        now: fromTick(targetTick),
        label: formatTick(targetTick, origin),
        last_tick_label: formatTick(lastTick, origin),
        elapsed_hours: Math.max(0, Math.round(((targetTick - lastTick) / 60) * 10) / 10),
        present_ids: [...presentIds],
      },
    };
  }

  private matchArchivedRumorsForTurn(
    reduced: ReducedLivingWorld,
    access: PlayerAccess,
    index: WorldIndex,
    query: string,
    sceneIds: readonly Id[],
    excludeIds: ReadonlySet<string>,
    prefs: LivingWorldState['prefs'] | undefined,
    playerId: Id | null,
  ): { pulseId: string; medium: string; headline: string; summary: string; line: string }[] {
    const rawQ = String(query || '').trim();
    if (!rawQ || !(reduced.pulses.length || reduced.archivedPulses.length)) return [];
    const searchable = (s: unknown) => String(s || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const qNorm = searchable(rawQ);
    if (!qNorm) return [];
    const tokens = new Set<string>();
    for (const run of qNorm.match(/[\p{Script=Han}]{2,}/gu) || []) {
      for (let i = 0; i + 2 <= run.length; i++) tokens.add(run.slice(i, i + 2));
    }
    for (const w of qNorm.match(/[a-z0-9]{3,}/g) || []) tokens.add(w);
    const hasEntity = (id: string) => (typeof index.entityExists === 'function' ? index.entityExists(id) : true);
    const nameOf = (id: string) => (typeof index.entityName === 'function' ? index.entityName(id) : '');
    const mentionedNames = uniq(
      (typeof index.scanEntities === 'function' ? index.scanEntities(rawQ) : [])
        .flatMap((m) => [m?.phrase, m?.id ? nameOf(m.id) : '']).filter(Boolean).map(searchable).filter((n) => n.length >= 2),
    );
    const sceneNames = uniq(
      sceneIds.map((id) => (hasEntity(id) ? searchable(nameOf(id)) : '')).filter((n) => n.length >= 2),
    );
    const dismissed = new Set(prefs?.dismissedIds || []);
    const followed = new Set(prefs?.followedIds || []);
    const seen = new Set<string>();
    const hits: { pulseId: string; medium: string; headline: string; summary: string; line: string; score: number; updatedTick: number }[] = [];
    for (const p of [...reduced.pulses, ...reduced.archivedPulses, ...(reduced.fogChronicle || [])]) {
      if (seen.has(p.id) || excludeIds.has(p.id) || dismissed.has(p.id)) continue;
      if (p.fogVeiled && !p.discoveredByPlayer) continue;
      seen.add(p.id);
      const validPublic = p.publicOpen && isValidPublicOpen(p.publicOpen, index) ? p.publicOpen : null;
      const circleRes = evaluateCircleAccess(p.circleScoped, access, index, playerId);
      let medium = '';
      let headline = '';
      let summary = '';
      if (circleRes.allowed && !circleRes.covertToActiveGuise && p.circleScoped) {
        medium = p.circleScoped.medium;
        headline = p.circleScoped.headline;
        summary = p.circleScoped.summary;
      } else if (validPublic) {
        medium = validPublic.medium;
        headline = validPublic.headline;
        summary = validPublic.summary;
      } else {
        continue;
      }
      const h = searchable(headline);
      const b = searchable(summary);
      let titleHits = 0;
      let bodyHits = 0;
      for (const t of tokens) {
        if (h.includes(t)) titleHits++;
        else if (b.includes(t)) bodyHits++;
      }
      const vis = `${h} ${b}`;
      const namedHits = mentionedNames.filter((n) => vis.includes(n)).length;
      const sceneHits = sceneNames.filter((n) => vis.includes(n)).length;
      if (titleHits === 0 && bodyHits < 2 && namedHits === 0 && !(bodyHits >= 1 && sceneHits > 0)) continue;
      const score = titleHits * 6 + bodyHits * 2 + namedHits * 4 + sceneHits + (followed.has(p.id) ? 3 : 0);
      hits.push({
        pulseId: p.id,
        medium,
        headline,
        summary,
        line: `[风闻·${medium}] ${headline} — ${summary}`,
        score,
        updatedTick: p.updatedTick,
      });
    }
    hits.sort((a, b) => b.score - a.score || b.updatedTick - a.updatedTick || a.pulseId.localeCompare(b.pulseId));
    return hits.slice(0, 2).map(({ score: _s, updatedTick: _u, ...row }) => row);
  }

  /** Living World evolution mode for this campaign ('auto' | 'manual' | 'off'). */
  livingWorldMode(): LivingWorldMode {
    return normalizeLivingWorldMode(this.gameplaySource('livingWorldMode').value ?? this.settings.livingWorldMode);
  }

  /** True when this campaign has an explicit local Living World mode override (Scheme A). */
  hasLivingWorldModeOverride(): boolean {
    return this.gameplaySource('livingWorldMode').source !== 'global';
  }

  /** Restore this campaign's Living World mode to follow global defaults (Scheme A: removes local override & verifies on disk). */
  async clearLivingWorldModeOverride(): Promise<void> {
    if (!this.campaign()) return;
    return this.runScopedCampaignMutation('mutate', 'clear_living_world_override', async ({ campaign: c, saveNow }) => {
      if (!writeGameplayValue(c, 'livingWorldMode')) return;
      c.configRevisions.push({ at: this.host.now(), summary: 'Living World mode restored to follow global default' });
      await saveNow();
      this.emit();
    });
  }

  /** Switch Living World mode (0 LLM calls, persisted & verified even while paused or pack-missing, never triggers reconcile). */
  async setLivingWorldMode(mode: LivingWorldMode): Promise<void> {
    if (!this.campaign()) return;
    return this.runScopedCampaignMutation('mutate', 'set_living_world_mode', async ({ campaign: c, saveNow }) => {
      const next = normalizeLivingWorldMode(mode);
      if (!writeGameplayValue(c, 'livingWorldMode', next)) return;
      c.configRevisions.push({ at: this.host.now(), summary: `Living World mode set to ${next}` });
      await saveNow();
      this.emit();
    });
  }

  /** Deterministic composite revision key for UI memoization (`refreshIfChanged` / Overview `stamp`). */
  livingWorldRevision(): string {
    const c = this.campaign();
    if (!c || !this.current) return 'unbound';
    const nowTick = this.storyNow() ?? this.current.replay.state.clock.lo;
    const mode = this.livingWorldMode();
    const nsfw = !!c.nsfwMode;
    const busy = this.livingWorldBusy;
    const reduced = reduceLivingWorld(c.livingWorld, c.manifest, this.current.replay, nowTick);
    const p = c.livingWorld?.prefs;
    const prefsSig = p
      ? `${[...(p.followedIds || [])].sort().join(',')}|${[...(p.readIds || [])].sort().join(',')}|${[...(p.dismissedIds || [])].sort().join(',')}`
      : '';
    const idSig = `${this.playerProfile()?.rev ?? 0}:${c.playerIdentity?.sourceId ?? ''}`;
    return `${mode}:${nsfw ? 1 : 0}:${busy ? 1 : 0}:${c.revision}:${idSig}:${reduced.revision}:${sha256(prefsSig).slice(0, 12)}`;
  }

  /** Read-only latest recorded 角色盘算 / 心里话 note for an entity across the active branch's replay history.
   *  Scans `cur.replay.applied` forward (O(1) cached per `(chatId, branchId, fingerprint)`), retaining each named
   *  character's most recent archived `interp.mindPlans` entry with `isCurrentTurn`, `recordedTick` & `recordedMessageId`.
   *  Falls back read-only to legacy `host.loadMindPlans()` strictly when the latest non-flashback GM reply lacks
   *  archived `interp.mindPlans` and `(chatId, branchId, fingerprint)` match. */
  mindPlanFor(entityId: Id): TurnMindPlanNote | null {
    const c = this.campaign();
    const cur = this.current;
    if (!c || !cur) return null;
    const idx = cur.index;
    let cache = this.lastTurnMindPlans;
    if (
      !cache ||
      cache.chatId !== c.chatId ||
      cache.branchId !== c.branchId ||
      cache.fingerprint !== cur.replay.fingerprint
    ) {
      const merged = new Map<Id, TurnMindPlanNote>();
      const applied = cur.replay.applied || [];
      let latestGmIdx = -1;
      for (let i = applied.length - 1; i >= 0; i--) {
        const it = applied[i]?.interp;
        if (it && it.role === 'gm' && !it.flashback) {
          latestGmIdx = i;
          break;
        }
      }
      const normalizeMindKey = (rawId: Id): Id => playerIdentityId(idx, canonicalEntityId(idx, rawId));
      const clearClusterKeys = (rawId: Id, canonKey: Id) => {
        merged.delete(rawId);
        merged.delete(canonKey);
        for (const peer of idx.sameMindPeers(canonKey)) {
          merged.delete(peer);
          merged.delete(normalizeMindKey(peer));
        }
      };

      for (let i = 0; i < applied.length; i++) {
        const it = applied[i]?.interp;
        if (!it || it.role !== 'gm' || it.flashback) continue;
        if (!Array.isArray(it.mindPlans) || it.mindPlans.length === 0) continue;
        const isCurrent = i === latestGmIdx;
        const fallbackTick = typeof it.sceneEnd?.lo === 'number' && Number.isFinite(it.sceneEnd.lo) ? it.sceneEnd.lo : undefined;
        for (const p of it.mindPlans) {
          if (!p || typeof p.entityId !== 'string' || !p.entityId.trim()) continue;
          const rawId = p.entityId.trim();
          const canonKey = normalizeMindKey(rawId);
          clearClusterKeys(rawId, canonKey);
          const innerVoice = sanitizeMindPlanText(p.innerVoice, MIND_PLAN_TEXT_MAX);
          const wants = sanitizeMindPlanText(p.wants, MIND_PLAN_TEXT_MAX);
          const move = sanitizeMindPlanText(p.move, MIND_PLAN_TEXT_MAX);
          const next = sanitizeMindPlanText(p.next, MIND_PLAN_TEXT_MAX);
          const hiddenThoughts = Array.isArray(p.hiddenThoughts)
            ? p.hiddenThoughts.map((s) => sanitizeMindPlanText(s, MIND_PLAN_LIST_ITEM_MAX)).filter(Boolean).slice(0, MIND_PLAN_LIST_MAX)
            : [];
          const shownCues = Array.isArray(p.shownCues)
            ? p.shownCues.map((s) => sanitizeMindPlanText(s, MIND_PLAN_LIST_ITEM_MAX)).filter(Boolean).slice(0, MIND_PLAN_LIST_MAX)
            : [];
          const recordedTick = typeof p.recordedTick === 'number' && Number.isFinite(p.recordedTick) ? p.recordedTick : fallbackTick;
          merged.set(canonKey, {
            entityId: rawId,
            ...(innerVoice ? { innerVoice } : {}),
            wants,
            move,
            ...(next ? { next } : {}),
            hiddenThoughts,
            shownCues,
            ...(recordedTick !== undefined ? { recordedTick } : {}),
            ...(it.messageId ? { recordedMessageId: it.messageId } : {}),
            isCurrentTurn: isCurrent,
          });
        }
      }

      // Legacy compatibility fallback: read-only hydration from single-turn localStorage strictly when the latest
      // non-flashback GM reply has no archived `interp.mindPlans` and `(chatId, branchId, fingerprint)` match.
      const latestGmHasArchived = latestGmIdx >= 0
        && Array.isArray(applied[latestGmIdx]?.interp?.mindPlans)
        && applied[latestGmIdx]!.interp.mindPlans!.length > 0;
      if (!latestGmHasArchived) {
        let persisted: PersistedTurnMindPlans | null = null;
        try {
          persisted = this.host.loadMindPlans?.() ?? null;
        } catch {
          persisted = null;
        }
        if (
          persisted &&
          persisted.chatId === c.chatId &&
          persisted.branchId === c.branchId &&
          persisted.fingerprint === cur.replay.fingerprint &&
          Array.isArray(persisted.plans) &&
          persisted.plans.length > 0
        ) {
          for (const p of persisted.plans) {
            if (p && typeof p.entityId === 'string' && p.entityId) {
              const rawId = p.entityId;
              const canonKey = normalizeMindKey(rawId);
              clearClusterKeys(rawId, canonKey);
              const innerVoice = typeof p.innerVoice === 'string'
                ? p.innerVoice.replace(/\s+/g, ' ').trim().slice(0, MIND_PLAN_TEXT_MAX)
                : '';
              merged.set(canonKey, {
                entityId: p.entityId,
                ...(innerVoice ? { innerVoice } : {}),
                wants: String(p.wants || ''),
                move: String(p.move || ''),
                ...(p.next ? { next: String(p.next) } : {}),
                hiddenThoughts: Array.isArray(p.hiddenThoughts) ? p.hiddenThoughts.map(String) : [],
                shownCues: Array.isArray(p.shownCues) ? p.shownCues.map(String) : [],
              });
            }
          }
        }
      }

      cache = {
        chatId: c.chatId,
        branchId: c.branchId,
        fingerprint: cur.replay.fingerprint,
        plans: merged,
      };
      this.lastTurnMindPlans = cache;
    }
    if (!cache || cache.plans.size === 0) return null;
    const direct = cache.plans.get(entityId);
    if (direct) return { ...direct, hiddenThoughts: [...direct.hiddenThoughts], shownCues: [...direct.shownCues] };
    const canon = playerIdentityId(idx, canonicalEntityId(idx, entityId));
    const viaCanon = cache.plans.get(canon);
    if (viaCanon) return { ...viaCanon, hiddenThoughts: [...viaCanon.hiddenThoughts], shownCues: [...viaCanon.shownCues] };
    for (const peer of idx.sameMindPeers(canon)) {
      const viaPeer = cache.plans.get(peer);
      if (viaPeer) return { ...viaPeer, hiddenThoughts: [...viaPeer.hiddenThoughts], shownCues: [...viaPeer.shownCues] };
      const viaPeerCanon = cache.plans.get(playerIdentityId(idx, canonicalEntityId(idx, peer)));
      if (viaPeerCanon) return { ...viaPeerCanon, hiddenThoughts: [...viaPeerCanon.hiddenThoughts], shownCues: [...viaPeerCanon.shownCues] };
    }
    return null;
  }

  /** Blind-safe / spoiler-aware Living World view for UI drawers & Overview. */
  livingWorldView(spoilers = false): EngineLivingWorldView | null {
    const c = this.campaign();
    if (!c || !this.current) return null;
    const index = this.current.index;
    const replayRes = this.current.replay;
    const nowTick = this.storyNow() ?? replayRes.state.clock.lo;
    const mode = this.livingWorldMode();
    const nsfwMode = !!c.nsfwMode;
    const busy = this.livingWorldBusy;
    const reduced = reduceLivingWorld(c.livingWorld, c.manifest, replayRes, nowTick);
    const prof = this.playerProfile();
    const playerId = prof?.profile.playerId ?? index.playerId ?? null;
    const lastGm = [...replayRes.applied].reverse().find((x) => x.interp.role === 'gm' && !x.interp.flashback)?.interp;
    const present = (lastGm?.present || []).filter((id) => index.entityExists(id));
    const extraPlaces = this.visitedPlacesFromReplay(replayRes, index);
    const activeGuise = this.activePlayerGuise(index, playerId, present);
    const access = computePlayerAccess(index, playerId, prof?.profile ?? null, activeGuise, replayRes.state, extraPlaces.length ? { extraPlaces } : undefined);
    const projected = projectLivingWorldView(reduced, access, index, {
      mode,
      spoilers,
      prefs: c.livingWorld?.prefs,
      playerId,
    });
    return {
      ...projected,
      revision: this.livingWorldRevision(),
      unreadCount: nsfwMode ? 0 : projected.unreadCount,
      nsfwMode,
      busy,
      nowTick,
      originDate: c.binding.originDate || null,
    };
  }

  /** Unread player-visible active pulse count (0 when unbound, off, or nsfwMode). */
  livingWorldUnreadCount(): number {
    const c = this.campaign();
    if (!c || !c.enabled || !this.current) return 0;
    if (this.livingWorldMode() === 'off' || c.nsfwMode) return 0;
    return this.livingWorldView(false)?.unreadCount ?? 0;
  }

  /** Pure-frontend Living World recall input for `live-recall.ts` (`planLanes`), or `undefined` when unbound, off, or nsfwMode. */
  livingWorldRecallInput(): { reduced: ReducedLivingWorld; access: PlayerAccess; prefs: LivingWorldPrefs | null; playerId: Id | null } | undefined {
    const c = this.campaign();
    if (!c || !c.enabled || !this.current) return undefined;
    if (this.livingWorldMode() === 'off' || c.nsfwMode) return undefined;
    if (this.turnLivingWorldRecall) return this.turnLivingWorldRecall;
    const index = this.current.index;
    const replayRes = this.current.replay;
    const nowTick = this.storyNow() ?? replayRes.state.clock.lo;
    const reduced = reduceLivingWorld(c.livingWorld, c.manifest, replayRes, nowTick);
    const prof = this.playerProfile();
    const playerId = prof?.profile.playerId ?? index.playerId ?? null;
    const lastGm = [...replayRes.applied].reverse().find((x) => x.interp.role === 'gm' && !x.interp.flashback)?.interp;
    const present = (lastGm?.present || []).filter((id) => index.entityExists(id));
    const extraPlaces = this.visitedPlacesFromReplay(replayRes, index);
    const activeGuise = this.activePlayerGuise(index, playerId, present);
    const access = computePlayerAccess(index, playerId, prof?.profile ?? null, activeGuise, replayRes.state, extraPlaces.length ? { extraPlaces } : undefined);
    return {
      reduced,
      access,
      prefs: c.livingWorld?.prefs ?? null,
      playerId,
    };
  }

  /** Read-only Living World source for M20 vector whitelist collection, or `null` when unbound, off, or nsfwMode. */
  vectorLivingWorldSource(): VectorLivingWorldSource | null {
    const c = this.campaign();
    if (!c || !c.enabled || !this.current) return null;
    const mode = this.livingWorldMode();
    const nsfwMode = !!c.nsfwMode;
    if (mode === 'off' || nsfwMode) return null;
    const reduced = this.turnLivingWorldRecall?.reduced
      ?? reduceLivingWorld(c.livingWorld, c.manifest, this.current.replay, this.storyNow() ?? this.current.replay.state.clock.lo);
    return {
      pulses: reduced.pulses,
      archivedPulses: reduced.archivedPulses,
      ...(reduced.fogChronicle?.length ? { fogChronicle: reduced.fogChronicle } : {}),
      dismissedIds: new Set(c.livingWorld?.prefs?.dismissedIds || []),
      mode,
      nsfwMode,
    };
  }

  /** Toggle watching/following a pulse (0 LLM calls, never calls reconcile). */
  async toggleWatchPulse(pulseId: string): Promise<void> {
    if (!this.campaign() || !pulseId) return;
    return this.runScopedCampaignMutation('mutate', 'toggle_watch_pulse', async ({ campaign: c, saveNow }) => {
      const lw = this.ensureLivingWorldState(c);
      const idx = lw.prefs.followedIds.indexOf(pulseId);
      if (idx >= 0) lw.prefs.followedIds.splice(idx, 1);
      else lw.prefs.followedIds.push(pulseId);
      await saveNow();
      this.emit();
    });
  }

  /** Mark one pulse or all currently player-visible (blind-mode) active pulses as read (0 LLM calls, never calls reconcile). */
  async markPulseRead(pulseId: string | 'all'): Promise<void> {
    if (!this.campaign()) return;
    return this.runScopedCampaignMutation('mutate', 'mark_pulse_read', async ({ campaign: c, saveNow }) => {
      const lw = this.ensureLivingWorldState(c);
      if (pulseId === 'all') {
        const view = this.livingWorldView(false);
        const ids = view ? view.pulses.map((p) => p.id) : [];
        let changed = false;
        for (const id of ids) {
          if (!lw.prefs.readIds.includes(id)) {
            lw.prefs.readIds.push(id);
            changed = true;
          }
        }
        if (!changed) return;
      } else {
        if (!pulseId || lw.prefs.readIds.includes(pulseId)) return;
        lw.prefs.readIds.push(pulseId);
      }
      await saveNow();
      this.emit();
    });
  }

  /** Dismiss a pulse from player-visible feed & GM whispers (0 LLM calls, never calls reconcile). */
  async dismissPulse(pulseId: string): Promise<void> {
    if (!this.campaign() || !pulseId) return;
    return this.runScopedCampaignMutation('mutate', 'dismiss_pulse', async ({ campaign: c, saveNow }) => {
      const lw = this.ensureLivingWorldState(c);
      const alreadyDismissed = lw.prefs.dismissedIds.includes(pulseId);
      const wasFollowed = lw.prefs.followedIds.includes(pulseId);
      if (alreadyDismissed && !wasFollowed) return;
      if (!alreadyDismissed) lw.prefs.dismissedIds.push(pulseId);
      lw.prefs.followedIds = lw.prefs.followedIds.filter((id) => id !== pulseId);
      await saveNow();
      this.emit();
    });
  }

  /** Explicit user-triggered 1-beat Living World evolution ("立即演化一拍"). 0 reconcile calls. */
  async evolveLivingWorld(): Promise<{ ok: boolean; reason?: string; addedOps?: number }> {
    const c0 = this.campaign();
    if (!c0 || !c0.enabled || !this.current) return { ok: false, reason: 'unbound' };
    if (this.host.isGroup()) return { ok: false, reason: 'group_unsupported' };
    if (this.host.isWriter && !this.host.isWriter()) return { ok: false, reason: 'read_only' };
    if (this.opActive || this.editingWorkshop || this.livingWorldBusy) return { ok: false, reason: 'busy' };
    if (this.livingWorldMode() === 'off') return { ok: false, reason: 'off' };
    if (c0.nsfwMode) return { ok: false, reason: 'nsfw_silenced' };
    if (c0.recoveryState.status==='unsaved') return { ok:false,reason:'上次保存结果未确认，请先核对存档。' };
    const fence = this.captureMutationFence('mutate');
    const fingerprint = replayFingerprint(this.host.readTranscript());
    const verifySettings = this.host.model.captureLivingRead?.();

    return this.exclusive(async () => {
      const c = this.campaign();
      if (!c || !c.enabled || !this.current) return { ok: false, reason: 'unbound' };
      if (this.opActive || this.editingWorkshop || this.livingWorldBusy) return { ok: false, reason: 'busy' };
      if (this.livingWorldMode() === 'off') return { ok: false, reason: 'off' };
      if (c.nsfwMode) return { ok: false, reason: 'nsfw_silenced' };

      if(c!==c0 || c.recoveryState.status==='unsaved'||this.host.isWriter&&!this.host.isWriter()||
        replayFingerprint(this.host.readTranscript())!==fingerprint)return {ok:false,reason:'stale'};
      const operationId = newId('lw');
      const abort = new AbortController();
      const startChat = this.host.chatId() || '';
      const startEpoch = this.epoch;
      const startRev = c.revision;
      this.opActive = { operationId, abort, fences: null, op: 'normal' };
      this.livingWorldBusy = true;
      this.setStatus('planning', '活世界演化中…');
      try {
        const index = this.current.index;
        const replayRes = this.current.replay;
        const pack = index.pack;
        const targetTick = this.storyNow() ?? replayRes.state.clock.lo;
        const existingReduced = reduceLivingWorld(c.livingWorld, c.manifest, replayRes, targetTick);
        const lastTick = existingReduced.lastTick ?? c.binding.startTick;
        const prof = this.playerProfile();
        const playerId = prof?.profile.playerId ?? index.playerId ?? null;
        const lastGm = [...replayRes.applied].reverse().find((x) => x.interp.role === 'gm' && !x.interp.flashback)?.interp;
        const presentIds = (lastGm?.present || []).filter((id) => index.entityExists(id));
        const sceneEntityIds = (lastGm?.sceneEntities || []).filter((id) => index.entityExists(id));
        const preAnchorId = this.manualAnchorMessageId();
        const preManifestEntry = preAnchorId ? c.manifest.find((m) => m.messageId === preAnchorId) : undefined;
        const anchor: LivingWorldAnchor = preManifestEntry
          ? { messageId: preManifestEntry.messageId, variantId: preManifestEntry.variantId, contentHash: preManifestEntry.contentHash }
          : { messageId: null, variantId: '', contentHash: '' };
        const conv = c.convergence && c.convergence.worlds.length > 1 ? sanitizeConvergenceConfig(c.convergence) ?? null : null;
        const isMultiWorld = Boolean(conv && conv.worlds.length > 1);
        const activeRipples = isMultiWorld
          ? propagateCrossWorldRipples(pack, index.state, conv, targetTick, { policy: this.hardAnchorPolicy() })
          : [];
        const worldSchedule = isMultiWorld
          ? scheduleWorldTiers({
              convergence: conv,
              nowTick: targetTick,
              sceneEntityIds,
              presentIds,
              sceneFrameId: sceneFrameOf(index.state),
              activeRipples,
            })
          : null;
        const acquaintances = selectActiveAcquaintances(index, prof?.profile ?? null, existingReduced, {
          presentIds,
          playerId,
          tick: targetTick,
          limit: AGENDA_ACTIVE_MAX,
        });
        const input = this.buildLivingWorldInput({
          mode: 'tick',
          index,
          pack,
          c,
          reduced: existingReduced,
          acquaintances,
          targetTick,
          lastTick,
          presentIds,
          playerId,
          ...(isMultiWorld
            ? {
                activeRipples,
                worldSchedule: worldSchedule ?? undefined,
                sceneEntityIds,
              }
            : {}),
        });
        const timeoutMs = Math.min(this.settings.taskTimeoutMs, 60_000);
        const raw = await this.withTimeout(signal =>
          callStructured<RawLivingWorldOutput>(
            this.host.model,
            'living_world',
            PROMPTS.living_world,
            input,
            { signal, operationId, maxTokens: 2400, maxAttempts: 2, callTimeoutMs: timeoutMs, log: (l) => this.debugLog('task', l) },
          ),
          timeoutMs,
          abort.signal,
        );
        if (abort.signal.aborted) return { ok: false, reason: 'cancelled' };
        if (this.campaign() !== c || (this.host.chatId() || '') !== startChat || this.epoch !== startEpoch || c.revision !== startRev || !this.current) {
          return { ok: false, reason: 'stale' };
        }
        if(this.campaign()?.recoveryState.status==='unsaved'||replayFingerprint(this.host.readTranscript())!==fingerprint)return {ok:false,reason:'stale'};
        verifySettings?.();
        if(verifySettings)checkLivingBatch(raw,index,existingReduced,targetTick);
        const filtered = filterLivingWorldOutput(raw, index, pack, index.state, targetTick, existingReduced, {
          agendaCandidates: acquaintances.map(a => a.repId),
          sideLines: c.sideLines,
          avoidedScopes: c.avoidedScopes,
          presentIds,
          playerId,
          mode: 'tick',
          startTick: c.binding.startTick,
          lastTick: existingReduced.lastTick,
          followedIds: c.livingWorld?.prefs?.followedIds,
          hardAnchorPolicy: this.hardAnchorPolicy(),
          ...(isMultiWorld
            ? {
                convergence: conv,
                activeRipples,
                allowedWorlds: worldSchedule?.isMultiWorld ? worldSchedule.allowedWorlds : undefined,
              }
            : {}),
        });
        const basisStateHash = basisHashForAnchor(c.manifest, replayRes, anchor.messageId);
        const batch: LivingWorldBatch = {
          id: newId('lwb'),
          at: this.host.now(),
          kind: 'evolve',
          tick: targetTick,
          anchor,
          basisStateHash,
          ops: filtered.ops,
        };
        if(verifySettings)checkLivingResult(raw,filtered);
        const pending = {...c};
        const addedCrossManual = this.stageOrCommitCrossRelations(pending,index,filtered.crossRelations,anchor,targetTick);
        const rebuilt = addedCrossManual.length ? replay({
          pack, branchId:c.branchId, bootstrap:c.bootstrapRecords, entries:this.host.readTranscript(),
          store:c.interpretations, manual:pending.manualRecords, skipMessageIds:c.binding.takeoverBaselineIds, readOnly:true,
        }) : undefined;
        if(rebuilt && (rebuilt.issue || rebuilt.fingerprint!==replayRes.fingerprint)) return {ok:false,reason:'stale'};
        const {saveNow} = this.lockedMutation(fence,'living_world');
        this.ensureLivingWorldState(c).batches.push(batch);
        if(rebuilt){c.manualRecords=pending.manualRecords;c.ledgerRecords=rebuilt.ledger;}
        await saveNow();
        if(rebuilt && this.campaign()===c && this.current?.replay===replayRes){
          this.current={replay:rebuilt,index:this.readIndex(pack,rebuilt.state)};
        }
        return { ok: true, addedOps: filtered.ops.length };
      } catch (e) {
        const err = e as EngineError;
        if (err instanceof EngineError && err.kind === 'cancelled') return { ok: false, reason: 'cancelled' };
        this.host.log('warn', 'living_world manual evolve failed: ' + (err?.message || String(e)));
        return { ok: false, reason: err?.message || 'failed' };
      } finally {
        this.livingWorldBusy = false;
        this.pendingTurnMindPlans = null;
      this.opActive = null;
        if (!this.campaign() || (this.host.chatId() || '') === startChat) {
          const curC = this.campaign();
          if (!curC || curC.recoveryState.status === 'ok') this.setStatus('idle', '');
          else this.emit();
        } else {
          this.emit();
        }
      }
    });
  }

  /** How many are fighting now (0: no fight), for the inspector's 战斗 entry. */
  fighting(): number {
    if (!this.campaign() || !this.current) return 0;
    const f = fightNow(this.current.replay.state);
    return f.ongoing ? Math.max(1, f.participants.length) : 0;
  }

  /** 战斗: the fight, the last rulings, everyone's states and 对抗倾向 and the setting around a focus, as the inspector's
   *  战斗 page shows them (combat/panel.ts). query: the page's search box; focus: the setting's centre (null: the page's
   *  own pick). */
  combatView(spoilers: boolean, query = '', focus: string | null = null): CombatViewData | null {
    if (!this.campaign() || !this.current) return null;
    const rulings = this.current.replay.applied.filter((a) => a.interp.combat).map((a) => ({ tick: a.interp.records.find((r) => r.kind === 'combat')?.storyTime.lo ?? a.interp.sceneEnd?.lo ?? this.current!.replay.state.clock.lo, ruling: a.interp.combat! }));
    return combatView(this.current.index, spoilers, this.playerProfile()?.profile.playerId, this.campaign()!.binding.originDate, rulings, query, focus);
  }

  /** The player's own change of 战斗 in the panel — the fight on or off (just the state from then on, no lock), a
   *  state of someone (null: taken away), someone's 对抗倾向 (null: back to what the pack or play says) — kept as a
   *  record after the current last message, like the panel's relation changes. */
  async editCombat(change: CombatChange): Promise<void> {
    if (this.opActive) throw new EngineError('incompatible_adapter', '世界织机 is working on a reply; try again when it is done.');
    const c = this.campaign();
    if (!c || !this.current) return;
    const rec = panelRecord(this.current.index, change, this.current.replay.state.clock.lo, this.playerProfile()?.profile.playerId ?? null);
    if (!rec) return;
    const last = this.host.readTranscript().filter((e) => e.role !== 'system').slice(-1)[0];
    c.manualRecords = [...(c.manualRecords || []), { afterMessageId: last ? last.messageId : null, record: rec, at: this.host.now() }];
    c.configRevisions.push({ at: this.host.now(), summary: rec.summary });
    await this.host.save();
    await this.reconcile('combat_edited');
  }

  /** 主动敌对: who holds a grudge against the player, the dangers where the player is (the places of the last scene and
   *  the player's organizations) and the dangers that came (hostility/panel.ts). */
  hostilityView(): HostilityViewData | null {
    if (!this.campaign() || !this.current) return null;
    const idx = this.current.index;
    const prof = this.playerProfile();
    const last = this.current.replay.applied.slice().reverse().find((x) => x.interp.places?.length);
    const places = (last?.interp.places || []).filter((x) => idx.entityExists(x) && idx.entityKind(x) === 'place');
    const orgs = prof ? playerOrgs(idx, prof.profile, idx.state.clock.lo).filter(isIn).map((o) => o.id) : [];
    return hostilityView(idx, this.campaign()!.binding.originDate, uniq([...places, ...orgs]));
  }

  /** 主动敌对 from the panel: take a grudge away, or add one; a record like any other. */
  async editHostility(change: HostilityChange): Promise<boolean> {
    if (this.opActive) throw new EngineError('incompatible_adapter', '世界织机 is working on a reply; try again when it is done.');
    const c = this.campaign();
    if (!c || !this.current) return false;
    const rec = hostilityPanelRecord(this.current.index, change, this.current.replay.state.clock.lo, this.playerProfile()?.profile.playerId ?? null);
    if (!rec) return false;
    const last = this.host.readTranscript().filter((e) => e.role !== 'system').slice(-1)[0];
    c.manualRecords = [...(c.manualRecords || []), { afterMessageId: last ? last.messageId : null, record: rec, at: this.host.now() }];
    c.configRevisions.push({ at: this.host.now(), summary: rec.summary });
    await this.host.save();
    await this.reconcile('hostility_edited');
    return true;
  }

  /** 称呼: the words in force and the ones the player took away (views.namesView). */
  namesView(): NamesViewData | null {
    if (!this.campaign() || !this.current) return null;
    return namesView(this.current.index, this.campaign()!.binding.originDate);
  }

  /** 称呼 in the panel: words that mean someone from now on (add: by their id or exact name), words that are not someone
   *  (deny), or the player's own earlier word taken back (undo: the panel's record). False: nobody by that name, or
   *  nothing to take back. */
  async editNames(change: { add: { words: string; who: string } } | { deny: { words: string; id: Id } } | { undo: string }): Promise<boolean> {
    if (this.opActive) throw new EngineError('incompatible_adapter', '世界织机 is working on a reply; try again when it is done.');
    const c = this.campaign();
    if (!c || !this.current) return false;
    const idx = this.current.index;
    if ('undo' in change) {
      const had = (c.manualRecords || []).length;
      c.manualRecords = (c.manualRecords || []).filter((m) => !(m.record.kind === 'naming' && m.record.recordId === change.undo));
      if (c.manualRecords.length === had) return false;
      c.configRevisions.push({ at: this.host.now(), summary: 'Names: the player took back their word (Canon Engine panel)' });
    } else {
      const words = ('add' in change ? change.add.words : change.deny.words).trim().slice(0, 80);
      const who = 'add' in change ? change.add.who.trim() : change.deny.id;
      // the one they mean: an id, or a name as written (not a looser match)
      const exact = idx.entityExists(who) ? [who] : uniq([...idx.pack.entities.values(), ...idx.state.runtimeEntities.values()].filter((e) => [e.name, ...(e.aliases || [])].some((n) => normalizeName(n) === normalizeName(who))).map((e) => e.id));
      if (!normalizeName(words) || exact.length !== 1 || !NAMED_KINDS.has(idx.entityKind(exact[0]))) return false;
      // the same word of the player's again is no new record (one take-back would leave the other)
      const had = idx.namesNow().find((n) => n.source === 'ui' && n.key === normalizeName(words));
      if ('add' in change && had?.id === exact[0]) return true;
      if ('deny' in change && idx.nameDenied(words, exact[0])) return true;
      const tick = this.current.replay.state.clock.lo;
      const rec: RecordDraft = {
        recordId: newId('rec'), kind: 'naming', storyTime: { lo: tick, hi: tick, precision: 'minute' }, sourceRefs: [], factsSetOrUnset: [], eventOccurrenceIds: [], visibility: { mode: 'public', knower_ids: [] }, evidenceKind: 'direct',
        summary: `Names: 「${words}」 ${'add' in change ? 'is' : 'is not'} ${idx.entityName(exact[0])} (Canon Engine panel)`,
        names: [{ words, id: exact[0], quote: '', source: 'ui', ...('deny' in change ? { removed: true } : {}) }],
      };
      const last = this.host.readTranscript().filter((e) => e.role !== 'system').slice(-1)[0];
      c.manualRecords = [...(c.manualRecords || []), { afterMessageId: last ? last.messageId : null, record: rec, at: this.host.now() }];
      c.configRevisions.push({ at: this.host.now(), summary: rec.summary });
    }
    await this.host.save();
    await this.reconcile('names_edited');
    return true;
  }

  /** 角色关系: every pair this game knows of, as the timeline window shows them (see views.relationsView). */
  relationsView(spoilers: boolean): RelationsViewData | null {
    if (!this.campaign() || !this.current) return null;
    return relationsView(this.current.index, spoilers, this.playerProfile()?.profile.playerId, this.campaign()!.binding.originDate);
  }

  /** The map has separate sources. The engine's existing relationsView API remains unchanged. */
  relationshipMap(scope:RelationshipScope, spoilers:boolean, includeCanonBase=false) {
    const c=this.campaign(), cur=this.current;
    if(!c || !cur || c.chatId!==this.host.chatId()) return null;
    const player=this.playerProfile()?.profile.playerId;
    const panel=scope==='story' && player ? latestPanel(this.host,cur.replay) : undefined;
    const previous:NonNullable<Interpretation['records'][number]['relations']>=[];
    // Show a lost public tie only if the exact original engine reply is still
    // selected, including the same swipe and every byte outside display blocks.
    if(scope==='story'&&this.host.originalHash)for(const {index,interp} of cur.replay.applied){
      if(interp.role!=='gm'||interp.origin!=='extraction'||interp.flashback)continue;
      const hash=this.host.originalHash(index,interp);
      if(!hash||hash===interp.contentHash)continue;
      const original=interpretationsFor(c.interpretations,baseKey({...interp,contentHash:hash})).find(x=>x.origin==='engine_commit'&&!x.flashback);
      const text=this.host.selectedReply?.(index,interp);
      if(!original||!text)continue;
      for(const r of original.records)if(r.visibility.mode==='public')for(const rel of r.relations||[]){
        if(rel.source==='play'&&!rel.removed&&!rel.ended&&rel.quote&&text.includes(rel.quote))previous.push(rel);
      }
    }
    const index = scope === 'canon' ? projectPlayerIdentity(cur.index,{packHash:c.packHash}) : cur.index;
    return relationshipMap(index,scope,spoilers,player,c.binding.originDate,panel,previous,includeCanonBase);
  }

  private computeFactionOverview(
    scope: RelationshipScope,
    spoilers: boolean,
    includeCanonBase: boolean,
    overrides?: {
      index?: WorldIndex;
      tick?: number;
      livingWorld?: ReducedLivingWorld | null;
      presentIds?: Id[];
      allowedWorlds?: ReadonlySet<string>;
      convergence?: ConvergenceConfig | null;
    },
  ): FactionOverview | null {
    const c = this.campaign(), cur = this.current;
    if (!c || !cur || c.chatId !== this.host.chatId()) return null;
    const prof = this.playerProfile();
    const player = prof?.profile.playerId ?? cur.index.playerId ?? undefined;
    const playerName = prof?.profile.personaName || undefined;
    const panel = scope === 'story' && player ? latestPanel(this.host, cur.replay) : undefined;
    const previous: NonNullable<Interpretation['records'][number]['relations']> = [];
    if (scope === 'story' && this.host.originalHash) for (const { index: msgIdx, interp } of cur.replay.applied) {
      if (interp.role !== 'gm' || interp.origin !== 'extraction' || interp.flashback) continue;
      const hash = this.host.originalHash(msgIdx, interp);
      if (!hash || hash === interp.contentHash) continue;
      const original = interpretationsFor(c.interpretations, baseKey({ ...interp, contentHash: hash })).find((x) => x.origin === 'engine_commit' && !x.flashback);
      const text = this.host.selectedReply?.(msgIdx, interp);
      if (!original || !text) continue;
      for (const r of original.records) if (r.visibility.mode === 'public') for (const rel of r.relations || []) {
        if (rel.source === 'play' && !rel.removed && !rel.ended && rel.quote && text.includes(rel.quote)) previous.push(rel);
      }
    }
    const baseIndex = overrides?.index ?? cur.index;
    const index = scope === 'canon' ? projectPlayerIdentity(baseIndex, { packHash: c.packHash }) : baseIndex;
    const nowTick = overrides?.tick ?? (this.storyNow() ?? cur.replay.state.clock.lo);
    const lwMode = this.livingWorldMode();
    const nsfwMode = !!c.nsfwMode;
    const reducedLw = overrides && 'livingWorld' in overrides
      ? overrides.livingWorld
      : (lwMode !== 'off' && !nsfwMode ? reduceLivingWorld(c.livingWorld, c.manifest, cur.replay, nowTick) : null);
    const lastGm = overrides?.presentIds
      ? null
      : [...cur.replay.applied].reverse().find((x) => x.interp.role === 'gm' && !x.interp.flashback)?.interp;
    const present = overrides?.presentIds
      ? overrides.presentIds.filter((id) => index.entityExists(id))
      : (lastGm?.present || []).filter((id) => index.entityExists(id));
    const activeGuise = this.activePlayerGuise(index, player ?? null, present);
    const lang: 'zh' | 'en' = (this.settings as { uiLang?: string }).uiLang === 'en' ? 'en' : 'zh';
    const origin = c.binding.originDate || parseOriginLabel(index.pack.pack.calendar.origin_label) || null;
    const conv = overrides?.convergence !== undefined
      ? overrides.convergence
      : (c.convergence && c.convergence.worlds.length > 1 ? sanitizeConvergenceConfig(c.convergence) ?? null : null);
    const isMultiWorld = Boolean(conv && conv.worlds.length > 1);
    const allowedWorlds = overrides?.allowedWorlds
      ?? (isMultiWorld && !spoilers
        ? scheduleWorldTiers({ convergence: conv, nowTick }).allowedWorlds
        : undefined);
    return buildFactionOverview({
      index,
      tick: nowTick,
      scope,
      spoilers,
      includeCanonBase,
      player,
      playerName,
      previous,
      panel,
      livingWorld: reducedLw,
      livingWorldMode: lwMode,
      nsfwMode,
      dismissedPulseIds: c.livingWorld?.prefs?.dismissedIds,
      followedPulseIds: c.livingWorld?.prefs?.followedIds,
      lang,
      baseStateHash: cur.replay.stateHashes.at(-1),
      origin,
      playerProfile: prof?.profile ?? null,
      activeGuise,
      ...(isMultiWorld ? { convergence: conv, ...(allowedWorlds ? { allowedWorlds } : {}) } : {}),
    });
  }

  /** M21 GraphRAG community & faction overview (read-only, 12-slot LRU cached, 0 LLM calls). */
  factionOverview(scope: RelationshipScope = 'story', spoilers = false, includeCanonBase = false): FactionOverview | null {
    return this.computeFactionOverview(scope, spoilers, includeCanonBase);
  }

  /** M21 pack-only canon faction overview (no play state, 12-slot LRU cached, 0 LLM calls). */
  packFactions(packText: string, spoilers = false): FactionOverview {
    const r = validatePackText(packText);
    if (!r.ok || !r.loaded) {
      throw new EngineError('invalid_pack', r.errors[0]?.message || 'Invalid canon pack.');
    }
    const pack = r.loaded;
    const cs = Math.min(pack.coverage.start, toTick(pack.pack.initial_state.at));
    const initRec: LedgerRecord = {
      recordId: `pack-init-${pack.hash.slice(0, 12)}`,
      sequence: 1,
      branchId: 'pack',
      commitId: `pack-init-${pack.hash.slice(0, 12)}`,
      kind: 'initial_bootstrap',
      storyTime: { lo: cs, hi: cs, precision: 'minute' },
      sourceRefs: [],
      factsSetOrUnset: pack.pack.initial_state.facts.map((f) => ({
        op: 'set',
        entity_id: f.fact.entity_id,
        predicate: f.fact.predicate,
        value: f.fact.value,
      })),
      eventOccurrenceIds: [],
      visibility: { mode: 'public', knower_ids: [] },
      summary: `Pack baseline (${pack.pack.pack_id}@${pack.pack.pack_version})`,
      evidenceKind: 'bootstrap',
    };
    const index = new WorldIndex(pack, reduceRecords(pack, [initRec]));
    const origin = parseOriginLabel(pack.pack.calendar.origin_label) || null;
    const lang: 'zh' | 'en' = (this.settings as { uiLang?: string }).uiLang === 'en' ? 'en' : 'zh';
    return buildFactionOverview({
      index,
      tick: pack.coverage.start,
      scope: 'canon',
      spoilers,
      includeCanonBase: false,
      origin,
      lang,
    });
  }

  inspector(spoilers = false) {
    const c = this.campaign();
    if (!c || !this.current) return null;
    const pack = this.pack();
    const s = this.current.replay.state;
    const idx = this.current.index;
    const origin = c.binding.originDate;
    const policy = this.hardAnchorPolicy();
    const playerId = this.playerProfile()?.profile.playerId ?? idx.playerId;
    const facts = [...s.facts.keys()].map((k) => {
      const [e, p] = [k.slice(0, k.indexOf('|')), k.slice(k.indexOf('|') + 1)];
      const f = factAt(s, e, p);
      const rec = f.supportRecordId ? s.recordById.get(f.supportRecordId) : undefined;
      const pd = pack.predicates.get(p);
      if(!spoilers&&(!rec||rec.visibility?.mode!=='public'||!playerVisible(idx,rec.visibility,playerId)||
        f.validFrom==null||f.validFrom>s.clock.lo||e!==playerId||typeof f.value==='string'||Array.isArray(f.value)))return null;
      return f.known ? { entity: idx.entityName(e), entityId: e, type: pd?.value_type || (Array.isArray(f.value) ? 'entity_set' : typeof f.value), allowed: pd?.allowed_values || [], predicate: p, value: JSON.stringify(f.value), since: formatTick(f.validFrom!, origin), source: spoilers&&rec ? `${rec.kind}: ${rec.summary}` : '' } : null;
    }).filter(Boolean);
    const hidden = (o: Occurrence & { recordId?: string }) => {
      if (spoilers) return false;
      if(o.packEventId&&o.time.lo>s.clock.lo)return true;
      if (o.packEventId && pack.events.get(o.packEventId)?.visibility.mode === 'secret') return true;
      if (!playerVisible(idx, o.visibility, playerId)) return true;
      const parentRec = o.recordId ? s.recordById.get(o.recordId) : undefined;
      if (parentRec && !playerVisible(idx, parentRec.visibility, playerId)) return true;
      return false;
    };
    return {
      factKinds: !spoilers?[]:[...pack.predicates.values()].map((p) => ({ id: p.id, type: p.value_type, allowed: (p.allowed_values || []).map(String) })),
      title: spoilers ? `${pack.pack.title} (${pack.pack.pack_version})` : '资料包（盲玩已隐藏名称）',
      packHash: c.packHash.slice(0, 12),
      time: formatStoryTime(s.clock, origin),
      revision: c.revision,
      branchId: c.branchId,
      recovery: spoilers?c.recoveryState:{status:c.recoveryState.status,errorKind:c.recoveryState.errorKind,reason:''},
      facts,
      occurrences: [...s.occurrences.values()].filter((o) => !hidden(o)).map((o) => ({ id: o.occurrenceId, title: o.title, time: formatStoryTime(o.time, origin), before: o.undated ? formatTick(o.time.hi, origin) : undefined, origin: o.origin, account: o.account })),
      deviations: !spoilers?[]:[...s.dispositions].filter(([, d]) => d.disposition !== 'occurred').map(([id, d]) => ({ id, title: pack.events.get(id)?.title, disposition: d.disposition, reason: d.reason })),
      anchors: pack.hardEvents.map((id) => {
        const e = pack.events.get(id)!;
        const d = s.dispositions.get(id);
        const status = d ? d.disposition : (pack.timeIndex.find((t) => t.id === id)!.lo > s.clock.lo ? 'pending' : 'due');
        if (!spoilers) {
          return { id, title: '未公开节点', when: '—', status, required: '(hidden — enable spoilers)' };
        }
        const rep = evaluateCausalErosion(pack, s, id, policy, s.clock.lo);
        return {
          id,
          title: e.title,
          when: e.when.label,
          status,
          required: e.required_description,
          effectiveClassification: rep.effective,
          erosionTier: rep.tier,
          erosionReasons: rep.reasons,
          override: rep.override,
          citedOccurrenceIds: rep.semantic?.citedOccurrenceIds ?? [],
          policyDowngraded: !!rep.policyDowngraded,
        };
      }),
      plan: spoilers ? this.activePlan() : (this.activePlan() ? { mode: this.activePlan()!.mode, steps: this.activePlan()!.steps.length } : null),
      lastTrace: spoilers&&this.settings.debug ? this.lastTrace : null,
      manifests: spoilers&&this.settings.debug ? Object.values(c.manifests).slice(-5) : [],
      notices: spoilers?this.notices.slice(-10):[],
      integration: (()=>{
        const view=this.integrationView(spoilers);
        if(spoilers||!view)return view;
        return {...view,profile:null,contacts:[],unanswered:[],suggestions:null,dropped:null,decisions:view.decisions.map(x=>({...x,linkedEntityNames:[]})),
          topicBlocks:view.topicBlocks.map(b=>({...b,linkedEntityNames:[]}))};
      })(),
    };
  }

  /** The status badge needs no profile, contact history, member lists or display labels. */
  topicBlockCount(): number {
    const c = this.campaign();
    if (!c?.integration || !this.current) return 0;
    const { replay: { state }, index } = this.current;
    return engagementView(state, index.pack, { sideLines: c.sideLines }).topicBlocks(state.clock.lo).length;
  }
  /** The Inspector's 叙事融入 view: the player's profile and what was read, their decisions (with the scope they
   *  apply to), the contacts that reached them, and — only with spoilers or debug — the pending suggestions. */
  integrationView(spoilers: boolean) {
    const c = this.campaign();
    if (!c?.integration || !this.current) return null;
    const s = this.current.replay.state;
    const idx = this.current.index;
    const origin = c.binding.originDate;
    const prof = this.playerProfile();
    const played = prof ? playedProfile(idx, prof.profile) : null;
    const eng = engagementView(s, idx.pack, { sideLines: c.sideLines });
    const active = new Set([...eng.scopes.values()].map((x) => x.current?.recordId).filter(Boolean));
    // a pack event/arc title can be a spoiler of canon still to come: masked unless spoilers are on (the quote of
    // the player's own words or of the reply is shown instead)
    const lab = (kind: string, label: string) => (spoilers || !['event', 'arc'].includes(kind) ? label : '•••');
    const maskTopicLabel = (topicKey: string, topicLabel: string, scopeKind: string) => (
      spoilers || (!topicKey.startsWith('event:') && !topicKey.startsWith('arc:') && !['event', 'arc'].includes(scopeKind))
        ? topicLabel
        : '•••'
    );
    const topicByRec = new Map<string, TopicStatus>();
    for (const t of eng.topics.values()) for (const h of t.history) topicByRec.set(h.recordId, t);
    const boundTopicMap = new Map(eng.bindingTopics(s.clock.lo).map((t) => [t.topicKey, t]));
    const entityDisplayNames = (ids: readonly Id[]) => uniq(ids.map((id) => idx.entityName(id)).filter(Boolean));
    const eventTitles = (ids: readonly Id[]) => uniq(ids.map((id) => idx.pack.events.get(id)?.title).filter((x): x is string => !!x));
    const NEG_STANCES = new Set(['declined', 'deferred', 'ooc_suppress', 'refused']);
    const POS_STANCES = new Set(['accepted', 'joined', 'reopened']);
    // an organization's leader and members as they stand now (pack facts), as the GM is shown them
    const members = memberships(idx, s.clock.lo);
    const zh = (this.settings as { uiLang?: string }).uiLang !== 'en';
    const orgNow = (id: Id | null) => {
      if (!id || idx.entityKind(id) !== 'organization') return '';
      const leader = factAt(s, id, 'leader', { tick: s.clock.lo });
      const ms = members.get(id) || [];
      const bits = [leader.known && typeof leader.value === 'string' ? `${zh ? '首领' : 'leader'} ${idx.entityName(leader.value)}` : '', ms.length ? `${zh ? '成员' : 'members'} ${ms.map((m) => idx.entityName(m)).join(zh ? '、' : ', ')}` : ''].filter(Boolean);
      return bits.length ? ` [${bits.join(zh ? '；' : '; ')}]` : '';
    };
    return {
      profile: prof ? {
        rev: prof.rev, name: prof.profile.personaName, chars: prof.profile.personaText.length, source: prof.profile.source, lore: prof.profile.lore || [],
        summary: prof.profile.summary, publicIdentity: prof.profile.publicIdentity,
        affiliations: playerOrgs(idx, prof.profile, s.clock.lo).map((o) => `${o.name} — ${(zh ? ORG_STANDING_ZH : ORG_STANDING_EN)[o.standing]}${o.role ? ` · ${o.role}` : ''} (${o.secrecy})${orgNow(o.id)}`),
        places: prof.profile.places.map((p) => `${nameIn(idx, p.entityId, p.name)} — ${p.use}`),
        roles: (prof.profile.roles || []).map((r) => `${r.role}${r.brings.length ? ` — ${r.brings.join(', ')}` : ''}${r.from.length ? ` (${r.from.join(', ')})` : ''}`),
        notSuited: prof.profile.notSuited || [],
        voice: prof.profile.voice || '',
        defenses: prof.profile.defenses || '',
        ...((): { nature: string[]; abilities: { name: string; gist: string; parts: string[]; secret: boolean; uses: { name: string; gist: string; parts: string[]; secret: boolean }[] }[]; kinds: string[] } => {
          const pa = READ_PLAYER(idx, prof.profile.playerId), n = pa.nature?.version;
          const PART: Record<string, string> = zh ? { principle: '原理', effect: '效果', conditions: '条件', cost: '代价', limits: '限制', counters: '克制' } : { principle: 'How', effect: 'Effect', conditions: 'Conditions', cost: 'Cost', limits: 'Limits', counters: 'Counters' };
          return {
            nature: n ? [...(['habits', 'uses', 'others', 'limits'] as const).filter((k) => n[k]).map((k) => `${{ habits: zh ? '平时' : 'Habits', uses: zh ? '使用' : 'Uses', others: zh ? '旁人' : 'Others', limits: zh ? '限制' : 'Limits' }[k]}：${n[k]}`),
              ...(n.perceives ? [`${zh ? '能得知' : 'Perceives'}：${n.perceives.kinds.join(', ')}${n.perceives.how ? `（${n.perceives.how}）` : ''}`] : [])] : [],
            // each power with its uses under it
            abilities: ((one) => pa.abilities.filter((a) => !a.of).map((a) => ({ ...one(a), uses: pa.abilities.filter((u) => u.of === a.id).map(one) })))(
              (a: (typeof pa.abilities)[number]) => ({ name: a.name, gist: a.gist, secret: !!a.visibility && a.visibility.mode !== 'public', parts: a.parts.map((x) => `${PART[x.part] || x.part}${x.visibility && x.visibility.mode !== 'public' ? (zh ? '（秘密）' : ' (secret)') : ''}：${x.text}`) })),
            kinds: pa.setting.map((l) => `${l.label} ${idx.pack.combat.nodes.get(l.node)?.name || l.node}`),
          };
        })(),
        relationships: played!.relationships.map((r) => {
          // each side of a relation with a person, the whole of it (the panel edits it all: editTie)
          const side = (who: Id | null) => { const v = r.views?.find((x) => x.who === who); return v ? { address: v.address || [], sees: v.sees } : null; };
          return {
            who: r.entityId, name: r.name, text: r.relation, ended: !!r.ended, basis: r.basis, by: r.changed?.by ?? r.basis, since: r.changed ? formatTick(r.changed.since, origin) : null, start: r.changed?.start ?? null, quote: r.changed?.quote || '', org: orgNow(r.entityId),
            person: !!r.person, they: side(r.entityId), me: side(prof.profile.playerId), together: r.together || '',
          };
        }),
        recognized: (prof.profile.recognizedBy || []).map((r) => `${r.who}${r.everywhere ? (zh ? '（到处）' : ' (everywhere)') : ''}: ${r.as}${r.places.length ? ` (${r.places.map((p) => idx.entityName(p)).join(zh ? '、' : ', ')})` : ''}`),
        knowers: played!.knowers.map((k) => ({ who: k.entityId, name: k.who, level: k.level, text: k.about, basis: k.basis, by: k.changed?.by ?? k.basis, since: k.changed ? formatTick(k.changed.since, origin) : null, start: k.changed?.start ?? null, quote: k.changed?.quote || '' })),
        notes: prof.profile.notes,
      } : null,
      personaChanged: this.personaChanged(),
      // read by an older release: what later ones read (who recognizes you 1.17.0, 角色常态 1.26.1) is missing until
      // the Persona is read again
      profileOld: !!prof && (prof.profile.recognizedBy === undefined || !prof.profile.readBy || olderRelease(prof.profile.readBy, PROFILE_READ_SINCE)),
      decisions: eng.all.map((e) => {
        const t = topicByRec.get(e.recordId) || null;
        const reopenedLater = NEG_STANCES.has(e.stance) && !!t?.current && POS_STANCES.has(t.current.stance) && t.current.seq > e.seq;
        const isCurrent = active.has(e.recordId) && !reopenedLater;
        const boundTopic = t ? boundTopicMap.get(t.topicKey) : undefined;
        const isEntryBinding = !reopenedLater && (
          (boundTopic ? (boundTopic.current?.recordId === e.recordId || isCurrent) : false)
          || (!boundTopic && isCurrent && isBinding(e))
        );
        const bindingReason: BindingReason | null = isEntryBinding
          ? (boundTopic?.bindingReason ?? e.bindingReason ?? (e.stance === 'ooc_suppress' ? 'ooc_suppress' : e.strong ? 'ui_strong' : null))
          : (e.bindingReason ?? null);
        const tKey = t?.topicKey ?? e.topicKey ?? scopeKey(e.scopeKind, e.scopeRef);
        const rawTLabel = t?.topicLabel ?? e.topicLabel ?? e.scopeLabel;
        const linkedEvents = t?.linkedEvents ?? e.linkedEvents ?? [];
        const linkedEntityIds = t?.linkedEntities ?? e.linkedEntities ?? [];
        return {
          recordId: e.recordId,
          scope: `${e.scopeKind}:${e.scopeRef}`,
          scopeKind: e.scopeKind,
          scopeRef: e.scopeRef,
          label: lab(e.scopeKind, e.scopeLabel),
          stance: e.stance,
          quote: e.quote,
          time: formatTick(e.tick, origin),
          source: e.source,
          active: isCurrent,
          strong: !!e.strong,
          binding: isEntryBinding,
          bindingReason,
          rejectionCount: t?.rejectionCount ?? (NEG_STANCES.has(e.stance) ? 1 : 0),
          topicKey: tKey,
          topicLabel: maskTopicLabel(tKey, rawTLabel, e.scopeKind),
          linkedEntities: entityDisplayNames(linkedEntityIds),
          linkedEventCount: linkedEvents.length,
          ...(spoilers ? { linkedEventTitles: eventTitles(linkedEvents) } : {}),
          until: e.until != null ? formatTick(e.until, origin) : null,
        };
      }),
      topicBlocks: eng.topicBlocks(s.clock.lo).map((b): TopicBlockView & { time: string; untilLabel: string | null; linkedEntityNames: string[]; linkedEventCount: number; linkedEventTitles?: string[] } => ({
        ...b,
        topicLabel: maskTopicLabel(b.topicKey, b.topicLabel, b.scopeKind),
        time: formatTick(b.tick, origin),
        untilLabel: b.until != null ? formatTick(b.until, origin) : null,
        linkedEntityNames: entityDisplayNames(b.linkedEntities),
        linkedEventCount: b.linkedEvents.length,
        ...(spoilers ? { linkedEventTitles: eventTitles(b.linkedEvents) } : {}),
      })),
      // contacts filed as a free storyline before 1.8.1 are grouped with the event or matter they name
      // with the player's answer to the matter (a decision, or taken up in play) for the 接受/拒绝/完成 buttons
      contacts: s.contacts.map((k) => ({ ...k, answer: contactDecision(s, k)?.stance ?? null, inPlay: answeredBy(s, k) === 'play', ...(k.scopeKind === 'storyline' ? (() => { const m = matchScope(idx.pack, s.contacts, k.scopeLabel); return m ? { scopeKind: m.scopeKind, scopeRef: m.scopeRef, scopeLabel: m.label } : {}; })() : {}) })).map((k) => {
        const blk = eng.blockedBy({
          eventId: k.scopeKind === 'event' ? k.scopeRef : undefined,
          scopeKind: k.scopeKind,
          scopeRef: k.scopeRef,
          scopeLabel: k.scopeLabel,
          actors: k.actors,
          sideJob: k.sideJob,
          job: k.job,
        }, s.clock.lo, s.contacts);
        const blkTopic = blk ? topicByRec.get(blk.recordId) : undefined;
        const blockedByBinding = !!(blkTopic && boundTopicMap.has(blkTopic.topicKey));
        return {
          recordId: k.recordId,
          scope: `${k.scopeKind}:${k.scopeRef}`,
          label: lab(k.scopeKind, k.scopeLabel),
          kind: k.contactKind,
          by: k.actors.map((a) => idx.entityName(a)),
          quote: k.quote,
          time: formatTick(k.tick, origin),
          answer: k.answer,
          inPlay: k.inPlay,
          ...(k.sideJob ? { sideJob: true, lapsed: jobLapsed(s, k, s.clock.lo) } : {}),
          ...(blockedByBinding ? { blockedByBinding: true, blockTopicKey: blkTopic!.topicKey } : {}),
        };
      }),
      unanswered: unanswered(s, s.clock.lo).map((k) => k.recordId),
      suggestions: spoilers || this.settings.debug ? liveSuggestions(c.integrationCache || null, idx, s.clock.lo, new Set(c.preferredScopes || []), this.settings.quietDayJobs).map((o) => ({ id: o.id, scope: `${o.scopeKind}:${o.scopeRef}`, current: o.current, preferred: (c.preferredScopes || []).includes(`${o.scopeKind}:${o.scopeRef}`), avoided: (c.avoidedScopes || []).includes(`${o.scopeKind}:${o.scopeRef}`), about: o.scopeLabel, kind: o.kind, by: opportunityBy(idx, o), contact: o.contact, direct: o.directImpact, sideJob: !!o.sideJob })) : null,
      dropped: this.settings.debug ? c.integrationCache?.dropped || [] : null,
    };
  }

  /** Anchor for UI manual engagement records: latest applied message still in the transcript (or null when none applied). */
  private manualAnchorMessageId(): string | null {
    return this.manualAnchorRef().messageId;
  }

  /** Full deterministic anchor (messageId + variantId + contentHash) for manual records requiring exact delete/swipe/edit/branch rollback. */
  private manualAnchorRef(): { messageId: string | null; variantId?: string; contentHash?: string } {
    const msgs = this.host.readTranscript().filter((e) => e.role !== 'system');
    if (this.current) {
      const byId = new Map(msgs.map((e) => [e.messageId, e]));
      for (let i = this.current.replay.applied.length - 1; i >= 0; i--) {
        const id = this.current.replay.applied[i].interp.messageId;
        const entry = byId.get(id);
        if (entry) {
          return {
            messageId: entry.messageId,
            variantId: entry.variantId,
            contentHash: entry.contentHash,
          };
        }
      }
      return { messageId: null };
    }
    const last = msgs.length ? msgs[msgs.length - 1] : null;
    return last
      ? { messageId: last.messageId, variantId: last.variantId, contentHash: last.contentHash }
      : { messageId: null };
  }

  // ---------------------------------------------------------------------------------------------
  // Causal Erosion (v2.1.0): 3-tier HARD anchor policy, spoiler-gated view, overrides & bounded backfill

  /** Active HARD anchor policy for this campaign ('causal' default | 'strict' | 'sandbox'). */
  hardAnchorPolicy(): HardAnchorPolicy {
    return normalizeHardAnchorPolicy(this.gameplaySource('hardAnchorPolicy').value ?? this.settings.hardAnchorPolicy ?? 'causal');
  }

  /** True when this campaign has an explicit local Hard Anchor policy override (Scheme A). */
  hasHardAnchorPolicyOverride(): boolean {
    return this.gameplaySource('hardAnchorPolicy').source !== 'global';
  }

  /** Restore this campaign's Hard Anchor policy to follow global defaults (Scheme A: removes local override & verifies on disk). */
  async clearHardAnchorPolicyOverride(): Promise<void> {
    if (!this.campaign()) return;
    return this.runScopedCampaignMutation('mutate', 'clear_hard_anchor_override', async ({ campaign: c, saveNow }) => {
      if (!writeGameplayValue(c, 'hardAnchorPolicy')) return;
      c.configRevisions.push({ at: this.host.now(), summary: 'Hard anchor policy restored to follow global default' });
      await saveNow();
      this.emit();
    });
  }

  /** Switch this campaign's HARD anchor policy (0 LLM calls, invalidates stale plan/caches, safe even while paused or pack-missing!). */
  async setHardAnchorPolicy(policy: HardAnchorPolicy): Promise<void> {
    if (!this.campaign()) return;
    return this.runScopedCampaignMutation('mutate', 'set_hard_anchor_policy', async ({ campaign: c, saveNow }) => {
      const next = normalizeHardAnchorPolicy(policy);
      if (!writeGameplayValue(c, 'hardAnchorPolicy', next)) return;
      const plan = this.activePlan();
      if (this.current && !pendingHard(this.current.index.pack, this.current.replay.state, next).length) {
        if (plan) plan.status = 'superseded';
        c.activePlanId = null;
      }
      c.configRevisions.push({ at: this.host.now(), summary: `Hard anchor policy set to ${next}` });
      await saveNow();
      this.emit();
    });
  }

  /** Read-only erosion report map for all original HARD events. Strictly empty when `!spoilers` (zero spoiler leak). */
  erosionView(spoilers = false): Map<Id, CausalErosionReport> {
    if (!spoilers) return new Map();
    const c = this.campaign();
    if (!c || !this.current) return new Map();
    const nowTick = this.storyNow() ?? this.current.replay.state.clock.lo;
    return evaluateAllHardErosions(this.pack(), this.current.replay.state, this.hardAnchorPolicy(), nowTick);
  }

  /** Per-anchor manual override ('auto' | 'lock_hard' | 'soft' | 'free'), anchored to the latest floor+variant+hash for 100% rollback. */
  async setAnchorOverride(eventId: Id, mode: AnchorOverrideMode, reason?: string): Promise<boolean> {
    if (this.opActive) return false;
    const c = this.campaign();
    if (!c || !this.current) return false;
    const pack = this.pack();
    const ev = pack.events.get(eventId);
    if (!ev || ev.classification !== 'HARD') return false;
    const validModes: ReadonlySet<string> = new Set<AnchorOverrideMode>(['auto', 'lock_hard', 'soft', 'free']);
    if (!validModes.has(mode)) return false;
    const anchor = this.manualAnchorRef();
    const tick = this.current.replay.state.clock.lo;
    const cleanReason = String(reason ?? '').trim().slice(0, 300);
    const rec: RecordDraft = {
      recordId: newId('rec'),
      kind: 'causal_erosion',
      storyTime: { lo: tick, hi: tick, precision: 'minute' },
      sourceRefs: [],
      factsSetOrUnset: [],
      eventOccurrenceIds: [],
      visibility: { mode: 'secret', knower_ids: [] },
      summary: `Anchor override (${mode}) on ${ev.title}${cleanReason ? `: ${cleanReason}` : ''}`.slice(0, 300),
      evidenceKind: 'direct',
      causalErosions: [{
        eventId,
        mode: 'override',
        override: mode,
        reason: cleanReason,
        source: 'ui',
      }],
    };
    const manualEntry: ManualRecord = {
      afterMessageId: anchor.messageId,
      ...(anchor.messageId !== null ? { afterVariantId: anchor.variantId, afterContentHash: anchor.contentHash } : {}),
      record: rec,
      at: this.host.now(),
    };
    c.manualRecords = [...(c.manualRecords || []), manualEntry];
    const plan = this.activePlan();
    if (plan && plan.status === 'active') plan.status = 'stale';
    delete c.integrationCache;
    c.configRevisions.push({ at: this.host.now(), summary: `Anchor override ${eventId} -> ${mode}` });
    await this.host.save();
    await this.reconcile('causal_override', { allowModel: false });
    return true;
  }

  /** 0-cost deterministic preview of causal erosion backfill for legacy saves (max 8 occs/HARD, 12 HARD/batch, 5 batches max). */
  previewCausalBackfill(): CausalBackfillPreview {
    const policy = this.hardAnchorPolicy();
    const c = this.campaign();
    if (!c || !this.current) {
      return { policy, deterministicHits: [], candidateHardCount: 0, matchedOccurrenceCount: 0, batchCount: 0, estimatedInputTokens: 0, batches: [] };
    }
    const pack = this.pack();
    const idx = this.current.index;
    const state = this.current.replay.state;
    const nowTick = this.storyNow() ?? state.clock.lo;

    const deterministicHits: CausalBackfillPreview['deterministicHits'] = [];
    const remainingHardIds: Id[] = [];

    for (const id of pack.hardEvents) {
      if (state.dispositions.has(id) || isReferenceOnly(pack,id)) continue;
      const ev = pack.events.get(id)!;
      const rep = evaluateCausalErosion(pack, state, id, policy, nowTick);
      if (policy === 'sandbox') {
        if (rep.policyDowngraded || rep.score >= 2) {
          deterministicHits.push({ eventId: id, title: ev.title, effective: rep.effective, tier: rep.tier, reasons: rep.reasons });
        }
        continue;
      }
      if (policy === 'strict') continue;
      // policy === 'causal'
      if (rep.override === 'auto' && rep.score >= 2) {
        deterministicHits.push({ eventId: id, title: ev.title, effective: rep.effective, tier: rep.tier, reasons: rep.reasons });
      }
      if (rep.override !== 'auto' || rep.score >= 4) continue;
      remainingHardIds.push(id);
    }

    if (!remainingHardIds.length) {
      return { policy, deterministicHits, candidateHardCount: 0, matchedOccurrenceCount: 0, batchCount: 0, estimatedInputTokens: 0, batches: [] };
    }

    const eligibleOccs = [...state.occurrences.values()].filter(
      (o) => verifiedImpactSource(o, nowTick),
    );
    if (!eligibleOccs.length) {
      return { policy, deterministicHits, candidateHardCount: 0, matchedOccurrenceCount: 0, batchCount: 0, estimatedInputTokens: 0, batches: [] };
    }

    // Precompute occurrence entity clusters, safe names, fact keys, and normalized text.
    const occInfo = eligibleOccs.map((o) => {
      const ents = new Set<Id>();
      for (const e of [...o.actors, ...o.affected, ...o.locations]) {
        for (const peer of idx.bodyClusterOf(e)) ents.add(peer);
      }
      const names = new Set<string>();
      for (const e of ents) {
        for (const n of safeMatchNames(pack, e, idx)) names.add(n);
      }
      const factKeys = new Set<string>();
      for (const d of o.outcome || []) factKeys.add(`${d.entity_id}|${d.predicate}`);
      const normText = normalizeName(`${o.title || ''} ${o.account || ''}`);
      return { occ: o, ents, names, factKeys, normText };
    });

    const MAX_OCCS_PER_HARD = 8;
    const MAX_HARD_PER_BATCH = 12;
    const MAX_BATCHES = 5;

    const matchedHards: Array<{ eventId: Id; occurrenceIds: string[] }> = [];
    for (const id of remainingHardIds) {
      const ev = pack.events.get(id)!;
      const evEnts = new Set<Id>();
      const addEnt = (eid: Id) => {
        for (const peer of idx.bodyClusterOf(eid)) evEnts.add(peer);
      };
      for (const e of ev.entity_ids) addEnt(e);
      for (const l of ev.location_ids) addEnt(l);
      for (const cm of ev.cast || []) addEnt(cm.entity_id);
      for (const o of ev.outcomes || []) addEnt(o.entity_id);
      const evFactKeys = new Set<string>();
      const evUpstreamIds = new Set<Id>();
      const walkCond = (cond: Condition | undefined) => {
        if (!cond) return;
        if ('all' in cond) cond.all.forEach(walkCond);
        else if ('any' in cond) cond.any.forEach(walkCond);
        else if ('not' in cond) walkCond(cond.not);
        else if ('fact' in cond) {
          addEnt(cond.fact.entity_id);
          evFactKeys.add(`${cond.fact.entity_id}|${cond.fact.predicate}`);
        } else if ('occurred' in cond) {
          evUpstreamIds.add(cond.occurred);
          const up = pack.events.get(cond.occurred);
          if (up) for (const o of up.outcomes || []) evFactKeys.add(`${o.entity_id}|${o.predicate}`);
        }
      };
      walkCond(ev.canonical_preconditions);
      for (const o of ev.outcomes || []) evFactKeys.add(`${o.entity_id}|${o.predicate}`);
      for (const ed of pack.edgesTo.get(id) || []) {
        if (ed.relation === 'precedes' || ed.relation === 'related') continue;
        evUpstreamIds.add(ed.from);
        const up = pack.events.get(ed.from);
        if (up) for (const o of up.outcomes || []) evFactKeys.add(`${o.entity_id}|${o.predicate}`);
      }
      const evNames = new Set<string>();
      for (const e of evEnts) {
        for (const n of safeMatchNames(pack, e, idx)) evNames.add(n);
      }
      const evNormText = eventBlindSpotText(ev);

      const scored: Array<{ occId: string; score: number; seq: number }> = [];
      for (const info of occInfo) {
        let score = 0;
        let entHits = 0;
        for (const e of info.ents) {
          if (evEnts.has(e)) {
            entHits++;
            if (entHits >= 3) break;
          }
        }
        score += entHits * 3;

        let fkHits = 0;
        for (const fk of info.factKeys) {
          if (evFactKeys.has(fk)) {
            fkHits++;
            if (fkHits >= 2) break;
          }
        }
        score += fkHits * 4;

        if (info.occ.packEventId && evUpstreamIds.has(info.occ.packEventId)) {
          const disp = state.dispositions.get(info.occ.packEventId)?.disposition;
          if (disp && disp !== 'occurred') score += 5;
          else score += 2;
        }

        if (score === 0) {
          let aliasHit = false;
          if (evNormText) {
            for (const n of info.names) {
              if (evNormText.includes(n)) { aliasHit = true; break; }
            }
          }
          if (!aliasHit && info.normText) {
            for (const n of evNames) {
              if (info.normText.includes(n)) { aliasHit = true; break; }
            }
          }
          if (aliasHit) score += 2;
        }

        if (score > 0) scored.push({ occId: info.occ.occurrenceId, score, seq: info.occ.seq });
      }
      if (!scored.length) continue;
      scored.sort((a, b) => b.score - a.score || b.seq - a.seq);
      matchedHards.push({
        eventId: id,
        occurrenceIds: scored.slice(0, MAX_OCCS_PER_HARD).map((x) => x.occId),
      });
    }

    const batches: CausalBackfillBatch[] = [];
    for (let i = 0; i < matchedHards.length && batches.length < MAX_BATCHES; i += MAX_HARD_PER_BATCH) {
      const slice = matchedHards.slice(i, i + MAX_HARD_PER_BATCH);
      const eventIds = slice.map((x) => x.eventId);
      const occurrenceIds = uniq(slice.flatMap((x) => x.occurrenceIds));
      let payloadChars = PROMPTS.impact.length + JSON.stringify(slice).length;
      for (const eid of eventIds) {
        const ev = pack.events.get(eid)!;
        payloadChars += (ev.title.length + (ev.required_description || '').length + 120);
      }
      for (const oid of occurrenceIds) {
        const o = state.occurrences.get(oid);
        if (o) payloadChars += (o.title.length + Math.min(400, o.account.length) + 120);
      }
      batches.push({
        eventIds,
        occurrenceIds,
        byEvent: slice,
        estimatedInputTokens: Math.max(1, Math.ceil(payloadChars / 3)),
      });
    }

    const candidateHardCount = batches.reduce((acc, b) => acc + b.eventIds.length, 0);
    const matchedOccurrenceCount = uniq(batches.flatMap((b) => b.occurrenceIds)).length;
    const estimatedInputTokens = batches.reduce((acc, b) => acc + b.estimatedInputTokens, 0);
    return {
      policy,
      deterministicHits,
      candidateHardCount,
      matchedOccurrenceCount,
      batchCount: batches.length,
      estimatedInputTokens,
      batches,
    };
  }

  /** Execute causal erosion backfill (rulesOnly or batchCount===0 uses 0 model calls; otherwise bounded <= 5 impact batches). Never emits notices. */
  private readonly impactReviews = new WeakMap<CampaignData, Promise<CausalBackfillResult>>();
  async runCausalBackfill(opts?: { rulesOnly?: boolean }): Promise<CausalBackfillResult> {
    const c = this.campaign();
    if (!c || opts?.rulesOnly) return this.reviewImpactHistory(true);
    const running = this.impactReviews.get(c);
    if (running) return running;
    const abort = new AbortController();
    const read = this.impactRead(c,abort.signal);
    const job = this.change(async()=>{
      read.verify();
      this.opActive = { operationId:'causal_backfill', abort, fences:null, op:'normal' };
      try { return await this.reviewImpactHistory(false, read, abort.signal); }
      finally { this.opActive=null; this.emit(); }
    });
    this.impactReviews.set(c,job);
    try { return await job; } finally { this.impactReviews.delete(c); }
  }

  private async reviewImpactHistory(rulesOnly:boolean, read?:ReturnType<CanonEngine['impactRead']>, signal?:AbortSignal): Promise<CausalBackfillResult> {
    const preview = this.previewCausalBackfill();
    const deterministicIds = preview.deterministicHits.map((h) => h.eventId);
    const deterministicCount = deterministicIds.length;
    if (rulesOnly || !read || preview.batchCount === 0) {
      return {
        deterministicCount,
        semanticApplied: 0,
        semanticRejected: 0,
        batchesRun: 0,
        changedEventIds: deterministicIds,
      };
    }
    const c = this.campaign();
    if (!c || !this.current) {
      return { deterministicCount, semanticApplied: 0, semanticRejected: 0, batchesRun: 0, changedEventIds: deterministicIds };
    }
    const pack = this.pack();
    const state = this.current.replay.state;
    const policy = this.hardAnchorPolicy();
    const nowTick = this.storyNow() ?? state.clock.lo;

    const acceptedByEvent = new Map<Id, CausalErosionChange>();
    let semanticRejected = 0;
    let batchesRun = 0;

    for (const batch of preview.batches) {
      read.verify();
      const batchSet = new Set(batch.eventIds);
      const batchOccs = batch.occurrenceIds
        .map((oid) => state.occurrences.get(oid))
        .filter((o): o is NonNullable<typeof o> => !!o);
      const hardRegister = batch.eventIds.map((id) => {
        const ev = pack.events.get(id)!;
        const rep = evaluateCausalErosion(pack, state, id, policy, nowTick);
        return {
          id,
          title: ev.title,
          required: ev.required_description,
          deadline: ev.when.latest,
          effective_classification: rep.effective,
          erosion_status: rep.semantic?.status ?? (rep.tier === 'intact' ? 'intact' : rep.tier),
          ...(rep.reasons.length ? { erosion_reasons: rep.reasons.slice(0, 4) } : {}),
        };
      });
      const input = {
        accepted_changes: batchOccs.flatMap((o) =>
          (o.outcome || []).map((d) => ({
            entity_id: d.entity_id,
            predicate: d.predicate,
            op: d.op,
            value: d.op === 'unset' ? null : d.value,
            by_plan_step: null,
            event: o.title,
          })),
        ),
        accepted_occurrences: batchOccs.map((o) => ({
          occurrence_id: o.occurrenceId,
          title: o.title,
          account: o.account.slice(0, 400),
          actors: o.actors,
          affected: o.affected,
          locations: o.locations,
          outcome: o.outcome,
        })),
        enacted_plan_steps: [],
        deviations: [...state.dispositions]
          .filter(([, d]) => d.disposition !== 'occurred')
          .map(([event, d]) => ({ event, disposition: d.disposition, reason: d.reason })),
        plan: null,
        candidate_anchors: batch.eventIds,
        hard_register: hardRegister,
        evidence_by_event: batch.byEvent?.map(e=>({event_id:e.eventId,occurrence_ids:e.occurrenceIds})),
      };
      const out = await this.withTimeout(signal =>
        assessImpact(this.host.model, input, signal, 'causal_backfill', (l) => this.debugLog('task', l)),
        this.settings.taskTimeoutMs * 4, signal,
      );
      batchesRun++;
      if (Array.isArray(out.anchor_erosions) && out.anchor_erosions.length > 0) {
        read.verify();
        const checked = checkImpact(out, {pack,state,policy,trial:read.trial,source:'backfill',
          candidates:batch.eventIds, offered:batch.occurrenceIds, byEvent:batch.byEvent});
        semanticRejected += checked.rejected.length;
        if (checked.rejected.length) {
          this.debugLog('task', { kind: 'causal_erosion_rejected', source: 'backfill', rejected: checked.rejected });
        }
        for (const item of checked.accepted) {
          if (!batchSet.has(item.eventId)) {
            semanticRejected++;
            continue;
          }
          acceptedByEvent.set(item.eventId, item);
        }
      }
    }

    read.verify();
    const appliedList = [...acceptedByEvent.values()];
    if (appliedList.length > 0) {
      const anchor = this.manualAnchorRef();
      const rec: RecordDraft = {
        recordId: newId('rec'),
        kind: 'causal_erosion',
        storyTime: { lo: state.clock.lo, hi: state.clock.lo, precision: 'minute' },
        sourceRefs: [],
        factsSetOrUnset: [],
        eventOccurrenceIds: [],
        visibility: { mode: 'secret', knower_ids: [] },
        summary: `Causal backfill (${appliedList.length} anchor(s)): ${appliedList.map((a) => `${a.eventId}=${a.status}`).join(', ')}`.slice(0, 300),
        evidenceKind: 'adjudication',
        causalErosions: appliedList,
      };
      const manualEntry: ManualRecord = {
        afterMessageId: anchor.messageId,
        ...(anchor.messageId !== null ? { afterVariantId: anchor.variantId, afterContentHash: anchor.contentHash } : {}),
        record: rec,
        at: this.host.now(),
      };
      await this.saveImpact(c,read,{ interpretations:c.interpretations, manualRecords:[...(c.manualRecords || []),manualEntry] },
        [],`Causal backfill applied (${appliedList.length} anchor(s))`);
    }

    return {
      deterministicCount,
      semanticApplied: appliedList.length,
      semanticRejected,
      batchesRun,
      changedEventIds: uniq([...deterministicIds, ...appliedList.map((a) => a.eventId)]),
    };
  }

  /** 强烈拒绝 / 取消强烈: makes the player's current refusal of a scope binding for the reviewer, or a wish again. Kept
   *  as a UI decision after the current last message (the same stance, quote and time limit, with the flag), so it
   *  is replayed like the others and follows edits, swipes and branches. */
  async setDecisionStrong(scopeKind: import('../domain/types').ScopeKind, scopeRef: string, strong: boolean): Promise<void> {
    if (this.opActive) throw new EngineError('incompatible_adapter', '世界织机 is working on a reply; try again when it is done.');
    const c = this.campaign();
    const st = this.current?.replay.state;
    if (!c || !st) return;
    const pack = this.pack();
    const eng = engagementView(st, pack, { sideLines: c.sideLines });
    const cur = eng.scopes.get(scopeKey(scopeKind, scopeRef))?.current;
    if (!cur || !['declined', 'deferred', 'refused'].includes(cur.stance)) return;
    const topic = [...eng.topics.values()].find((t) => t.history.some((h) => h.recordId === cur.recordId));
    const currentlyBinding = !!(topic?.binding || cur.strong);
    if (currentlyBinding === strong && cur.strong === strong) return;
    const afterMessageId = this.manualAnchorMessageId();
    const tick = st.clock.lo;
    const nextStance = cur.stance === 'refused' ? 'declined' : cur.stance;
    const rec: RecordDraft = {
      recordId: newId('rec'), kind: 'engagement', storyTime: { lo: tick, hi: tick, precision: 'minute' }, sourceRefs: [], factsSetOrUnset: [], eventOccurrenceIds: [],
      visibility: { mode: 'public', knower_ids: [] }, summary: `Player ${strong ? 'made binding' : 'made a wish again'}: ${cur.scopeLabel} (Canon Engine panel)`, evidenceKind: 'direct',
      engagement: {
        scopeKind,
        scopeRef,
        scopeLabel: cur.scopeLabel,
        stance: nextStance,
        quote: cur.quote,
        until: cur.until ?? null,
        source: 'ui',
        strong,
        ...(strong ? { bindingReason: 'ui_strong' as const } : {}),
        ...(topic?.topicKey || cur.topicKey ? { topicKey: topic?.topicKey ?? cur.topicKey } : {}),
        ...(topic?.topicLabel || cur.topicLabel ? { topicLabel: (topic?.topicLabel ?? cur.topicLabel)!.slice(0, 300) } : {}),
      },
    };
    c.manualRecords = [...(c.manualRecords || []), { afterMessageId, record: rec, at: this.host.now() }];
    delete c.integrationCache;
    c.configRevisions.push({ at: this.host.now(), summary: `${strong ? this.tr('强烈拒绝', 'Made binding') : this.tr('取消强烈', 'No longer binding')}: ${cur.scopeLabel}` });
    await this.host.save();
    await this.reconcile('engagement_strong', { allowModel: false });
  }

  /** 接受 / 拒绝 / 完成 / 重新接受 on a contact (叙事融入 panel): the player's decision on that matter, kept as a UI
   *  decision after the current last message and replayed like one in a message (scope: that contact). */
  async answerContact(recordId: string, stance: 'accepted' | 'declined' | 'done'): Promise<void> {
    if (this.opActive) throw new EngineError('incompatible_adapter', '世界织机 is working on a reply; try again when it is done.');
    const c = this.campaign();
    const st = this.current?.replay.state;
    const k = st?.contacts.find((x) => x.recordId === recordId);
    if (!c || !st || !k) return;
    const label = `${k.actors.map((a) => this.current!.index.entityName(a)).join(', ') || k.scopeLabel}: “${k.quote.slice(0, 120)}”`;
    const last = this.host.readTranscript().filter((e) => e.role !== 'system').slice(-1)[0];
    const tick = st.clock.lo;
    const rec: RecordDraft = {
      recordId: newId('rec'), kind: 'engagement', storyTime: { lo: tick, hi: tick, precision: 'minute' }, sourceRefs: [], factsSetOrUnset: [], eventOccurrenceIds: [],
      visibility: { mode: 'public', knower_ids: [] }, summary: `Player ${stance} ${label} (Canon Engine panel)`.slice(0, 400), evidenceKind: 'direct',
      engagement: { scopeKind: 'contact', scopeRef: recordId, scopeLabel: label.slice(0, 300), stance, quote: '', until: null, source: 'ui' },
    };
    c.manualRecords = [...(c.manualRecords || []), { afterMessageId: last ? last.messageId : null, record: rec, at: this.host.now() }];
    c.configRevisions.push({ at: this.host.now(), summary: `${{ accepted: this.tr('接受', 'Accepted'), declined: this.tr('拒绝', 'Declined'), done: this.tr('完成', 'Done') }[stance]}: ${label}` });
    await this.host.save();
    await this.reconcile('engagement_contact');
  }

  /** 允许再次接触: an explicit UI decision that reopens a scope (and its canonical topic) the player declined. */
  async reopenScope(scopeKind: import('../domain/types').ScopeKind, scopeRef: string, label: string): Promise<void> {
    if (this.opActive) throw new EngineError('incompatible_adapter', '世界织机 is working on a reply; try again when it is done.');
    const c = this.campaign();
    if (!c) return;
    const pack = this.pack();
    // the panel may show a masked label (spoilers off): the record keeps the real one
    if (scopeKind === 'event') label = pack.events.get(scopeRef)?.title || label;
    else if (scopeKind === 'arc') label = pack.pack.arcs.find((a) => a.id === scopeRef)?.title || label;
    const st = this.current?.replay.state;
    const eng = st ? engagementView(st, pack, { sideLines: c.sideLines }) : null;
    const resolved = resolveTopicKey(
      { scopeKind, scopeRef, scopeLabel: label },
      pack,
      st?.contacts || [],
      { sideLines: c.sideLines, existingTopics: eng?.topics, entityName: (id) => this.current?.index.entityName(id) || id },
    );
    const afterMessageId = this.manualAnchorMessageId();
    const tick = st?.clock.lo ?? c.binding.startTick;
    const rec: RecordDraft = {
      recordId: newId('rec'), kind: 'engagement', storyTime: { lo: tick, hi: tick, precision: 'minute' }, sourceRefs: [], factsSetOrUnset: [], eventOccurrenceIds: [],
      visibility: { mode: 'public', knower_ids: [] }, summary: `Player allowed contact again: ${label} (Canon Engine panel)`, evidenceKind: 'direct',
      engagement: {
        scopeKind,
        scopeRef,
        scopeLabel: label,
        stance: 'reopened',
        quote: '',
        until: null,
        source: 'ui',
        topicKey: resolved.topicKey,
        topicLabel: resolved.topicLabel.slice(0, 300),
      },
    };
    c.manualRecords = [...(c.manualRecords || []), { afterMessageId, record: rec, at: this.host.now() }];
    delete c.integrationCache;
    c.configRevisions.push({ at: this.host.now(), summary: `allowed contact again: ${label}` });
    await this.host.save();
    await this.reconcile('engagement_reopened', { allowModel: false });
  }

  /** 解除话题屏蔽 / 允许重提: lifts a canonical topic-level block across all underlying scopes in 1 click. */
  async reopenTopic(topicKey: string, label?: string): Promise<void> {
    if (this.opActive) throw new EngineError('incompatible_adapter', '世界织机 is working on a reply; try again when it is done.');
    const c = this.campaign();
    if (!c) return;
    const key = String(topicKey || '').trim();
    if (!key) return;
    const pack = this.pack();
    const st = this.current?.replay.state;
    const eng = st ? engagementView(st, pack, { sideLines: c.sideLines }) : null;
    const topic = eng?.topics.get(key);
    let scopeKind: import('../domain/types').ScopeKind;
    let scopeRef: string;
    let scopeLabel: string;
    if (topic?.current) {
      scopeKind = topic.current.scopeKind;
      scopeRef = topic.current.scopeRef;
      scopeLabel = topic.topicLabel || topic.current.scopeLabel || label || key;
    } else if (key.startsWith('event:')) {
      scopeKind = 'event';
      scopeRef = key.slice(6);
      scopeLabel = pack.events.get(scopeRef)?.title || label || scopeRef;
    } else if (key.startsWith('arc:')) {
      scopeKind = 'arc';
      scopeRef = key.slice(4);
      scopeLabel = pack.pack.arcs.find((a) => a.id === scopeRef)?.title || label || scopeRef;
    } else if (key.startsWith('faction:')) {
      scopeKind = 'faction';
      scopeRef = key.slice(8);
      scopeLabel = this.current?.index.entityName(scopeRef) || label || scopeRef;
    } else if (key.startsWith('contact:')) {
      scopeKind = 'contact';
      scopeRef = key.slice(8);
      scopeLabel = label || scopeRef;
    } else if (key.startsWith('side:')) {
      scopeKind = 'storyline';
      scopeRef = key.slice(5);
      scopeLabel = c.sideLines?.find((l) => l.id === scopeRef)?.title || label || scopeRef;
    } else {
      scopeKind = 'storyline';
      scopeRef = key.startsWith('topic:') ? key.slice(6) : key;
      scopeLabel = label || scopeRef;
    }
    const afterMessageId = this.manualAnchorMessageId();
    const tick = st?.clock.lo ?? c.binding.startTick;
    const rec: RecordDraft = {
      recordId: newId('rec'), kind: 'engagement', storyTime: { lo: tick, hi: tick, precision: 'minute' }, sourceRefs: [], factsSetOrUnset: [], eventOccurrenceIds: [],
      visibility: { mode: 'public', knower_ids: [] }, summary: `Player reopened topic: ${scopeLabel} (Canon Engine panel)`, evidenceKind: 'direct',
      engagement: {
        scopeKind,
        scopeRef,
        scopeLabel: scopeLabel.slice(0, 300),
        stance: 'reopened',
        quote: '',
        until: null,
        source: 'ui',
        topicKey: key,
        topicLabel: scopeLabel.slice(0, 300),
      },
    };
    c.manualRecords = [...(c.manualRecords || []), { afterMessageId, record: rec, at: this.host.now() }];
    delete c.integrationCache;
    c.configRevisions.push({ at: this.host.now(), summary: `reopened topic: ${scopeLabel}` });
    await this.host.save();
    await this.reconcile('engagement_reopened', { allowModel: false });
  }

  /** The user's own change of a relationship or of what someone knows about the player (叙事融入 panel): kept as a
   *  record after the current last message, replayed like the ones play made (null removes it). A relationship is a
   *  relation of the world between the player character and a person (someone not known yet becomes a person of the
   *  chat); what the user gives is the whole of it — what they are to each other, each side (how they see and address
   *  the other) and how they are together — and replaces the relation there. */
  async editTie(kind: 'relation' | 'knows', who: Id | null, name: string, patch: TiePatch | null): Promise<void> {
    if (this.opActive) throw new EngineError('incompatible_adapter', '世界织机 is working on a reply; try again when it is done.');
    const c = this.campaign();
    name = String(name || '').trim();
    if (!c || !name) return;
    if (patch && kind === 'relation' && !patch.relation?.trim()) return;
    const last = this.host.readTranscript().filter((e) => e.role !== 'system').slice(-1)[0];
    const tick = this.current?.replay.state.clock.lo ?? c.binding.startTick;
    const idx = this.current?.index;
    const base = { recordId: newId('rec'), storyTime: { lo: tick, hi: tick, precision: 'minute' as const }, sourceRefs: [], factsSetOrUnset: [], eventOccurrenceIds: [], visibility: { mode: 'public' as const, knower_ids: [] }, evidenceKind: 'direct' as const };
    let rec: RecordDraft;
    if (kind === 'relation') {
      const me = this.playerProfile()?.profile.playerId;
      if (!me) return;
      // the name as written (not a looser match: "Old Tomas" is not Tomas)
      const exact = (x: Id) => idx!.allNames(x).some((n) => normalizeName(n) === normalizeName(name));
      let id = (who && idx?.entityKind(who) === 'person' ? who : null) || idx?.resolveEntity(name).ids.find((x) => idx.entityKind(x) === 'person' && exact(x)) || null;
      const made: import('../domain/types').RuntimeEntity[] = [];
      if (!id) {
        if (!patch) return;
        id = `rt.person.${name.normalize('NFKC').toLowerCase().replace(/[^a-z0-9㐀-鿿]+/g, '-').replace(/^-|-$/g, '').slice(0, 20) || 'x'}.${newId('e').slice(2, 8)}`;
        made.push({ id, name, aliases: [], kind: 'person', description: patch.relation!.trim().slice(0, 600) });
      }
      rec = {
        ...base, kind: 'relation', summary: `Relationship: ${name} ${patch ? 'set' : 'removed'} (Canon Engine panel)`, ...(made.length ? { runtimeEntities: made } : {}),
        relations: [{
          people: [me, id], bond: patch ? patch.relation!.trim().slice(0, 400) : '',
          // (forms of address as a whole list: the same term once, "always" only alone — cleanViews)
          views: patch ? cleanViews([...(patch.they ? [{ who: id, ...patch.they }] : []), ...(patch.me ? [{ who: me, ...patch.me }] : [])], [me, id], undefined, false) : [],
          ...(patch?.together?.trim() ? { together: patch.together.trim().slice(0, 400) } : {}),
          ...(patch?.ended ? { ended: true } : {}), ...(patch ? {} : { removed: true }), quote: '', source: 'ui',
        }],
      };
    } else {
      const id = who || (idx ? idx.resolveEntity(name).ids.find((x) => idx.entityKind(x) !== 'place') : undefined) || null;
      rec = {
        ...base, kind: 'player_tie', summary: `Who knows: ${name} ${patch ? 'set' : 'removed'} (Canon Engine panel)`,
        tie: { who: id, name, level: patch?.level || 'identity', about: String(patch?.about || '').trim().slice(0, 400), quote: '', source: 'ui', ...(patch ? {} : { removed: true }) },
      };
    }
    c.manualRecords = [...(c.manualRecords || []), { afterMessageId: last ? last.messageId : null, record: rec, at: this.host.now() }];
    c.configRevisions.push({ at: this.host.now(), summary: rec.summary });
    await this.host.save();
    await this.reconcile('tie_edited');
  }

  /** Manual UI/API entry to create, update, reveal, or remove a multi-identity link (`kind: 'identity_link'`, `source: 'ui'`). */
  async editIdentityLink(change: {
    a: Id;
    b: Id;
    mode?: IdentityLinkMode;
    secrecy?: IdentityLinkSecrecy;
    addKnowers?: Id[];
    removeKnowers?: Id[];
    note?: string;
    removed?: boolean;
    quote?: string;
  }): Promise<boolean> {
    if (this.opActive) throw new EngineError('incompatible_adapter', '世界织机 is working on a reply; try again when it is done.');
    const c = this.campaign();
    if (!c || !this.current) return false;
    const idx = this.current.index;
    const a = String(change.a || '').trim();
    const b = String(change.b || '').trim();
    if (!a || !b || a === b) return false;
    if (!change.removed && (!idx.entityExists(a) || !idx.entityExists(b) || idx.entityKind(a) !== 'person' || idx.entityKind(b) !== 'person')) return false;
    const [oa, ob] = a < b ? [a, b] : [b, a];
    const existing = idx.identityLinksNow().find((l) => (l.a === oa && l.b === ob) || (l.a === ob && l.b === oa));
    if (!change.removed && !existing && change.mode !== 'same_body' && change.mode !== 'linked_mind') return false;
    const addKnowers = change.addKnowers
      ? uniq(change.addKnowers.filter((k) => k && k !== oa && k !== ob && idx.entityExists(k) && idx.entityKind(k) === 'person'))
      : undefined;
    const removeKnowers = change.removeKnowers
      ? uniq(change.removeKnowers.filter((k) => k && k !== oa && k !== ob))
      : undefined;
    const item: IdentityLinkChange = {
      a: oa,
      b: ob,
      ...(change.mode ? { mode: change.mode } : {}),
      ...(change.secrecy ? { secrecy: change.secrecy } : {}),
      ...(addKnowers !== undefined ? { addKnowers } : {}),
      ...(removeKnowers !== undefined ? { removeKnowers } : {}),
      ...(change.note !== undefined ? { note: change.note.trim().slice(0, 240) } : {}),
      ...(change.removed ? { removed: true } : {}),
      quote: String(change.quote || '').slice(0, 300),
      source: 'ui',
    };
    const tick = this.current.replay.state.clock.lo;
    const last = this.host.readTranscript().filter((e) => e.role !== 'system').slice(-1)[0];
    const visMode: IdentityLinkSecrecy = item.secrecy ?? existing?.secrecy ?? 'secret';
    const visKnowers = visMode === 'public' ? [] : uniq([oa, ob, ...(addKnowers || []), ...(existing?.knowerIds || [])]);
    const rec: RecordDraft = {
      recordId: newId('rec'),
      kind: 'identity_link',
      storyTime: { lo: tick, hi: tick, precision: 'minute' },
      sourceRefs: [],
      factsSetOrUnset: [],
      eventOccurrenceIds: [],
      visibility: { mode: visMode, knower_ids: visKnowers },
      summary: `Identity link: ${idx.entityName(oa)} ↔ ${idx.entityName(ob)} ${change.removed ? 'removed' : (item.mode || existing?.mode || 'updated')} (Canon Engine panel)`.slice(0, 300),
      evidenceKind: 'direct',
      identityLinks: [item],
    };
    c.manualRecords = [...(c.manualRecords || []), { afterMessageId: last ? last.messageId : null, record: rec, at: this.host.now() }];
    c.configRevisions.push({ at: this.host.now(), summary: rec.summary });
    await this.host.save();
    await this.reconcile('identity_link_edited');
    return true;
  }

  // ---------------------------------------------------------------------------------------------
  // M28 Temporal Navigation & Time-Travel API (Fork & Ghost, Death-Loop Save Anchor, Past Excursion, Absence Fog)

  private makeAnchoredManualRecord(record: RecordDraft): ManualRecord {
    const anchor = this.manualAnchorRef();
    return {
      afterMessageId: anchor.messageId,
      ...(anchor.messageId !== null
        ? { afterVariantId: anchor.variantId, afterContentHash: anchor.contentHash }
        : {}),
      record,
      at: this.host.now(),
    };
  }

  private activeWorldKey(state: WorldState): string {
    const frameId = sceneFrameOf(state);
    if (frameId && frameId !== MAIN_FRAME) {
      const parsed = parseWorldPrefix(frameId);
      if (parsed && !parsed.synthetic) return parsed.worldKey;
    }
    return 'main';
  }

  private resolveTravelerIds(index: WorldIndex, requested?: readonly Id[]): Id[] {
    const clean = uniq((requested || []).map((x) => String(x || '').trim()).filter(Boolean));
    if (clean.length) return clean;
    const playerId = this.playerProfile()?.profile.playerId ?? index.playerId ?? null;
    return playerId ? [playerId] : [];
  }

  private captureExtraItemsForTravelers(
    c: CampaignData,
    index: WorldIndex,
    travelerEntityIds: readonly Id[],
  ): Map<Id, TravelerAssetItem[]> {
    const out = new Map<Id, TravelerAssetItem[]>();
    if (!c.assetJournal?.length || !travelerEntityIds.length) return out;
    const assets = assetState({ manifest: c.manifest, assetJournal: c.assetJournal });
    const byId = new Map(assets.items.map((it) => [it.id, it]));
    const isPortableCarried = (it: (typeof assets.items)[number]): boolean => {
      if (it.kind === 'property') return false;
      let cur = it;
      const seen = new Set<string>();
      while (cur.inside && !seen.has(cur.id)) {
        seen.add(cur.id);
        const parent = byId.get(cur.inside);
        if (!parent) break;
        cur = parent;
      }
      return Boolean(cur.slot) || cur.location === '随身' || cur.location === '';
    };
    for (const tid of travelerEntityIds) {
      const idCluster = new Set<Id>([
        tid,
        ...index.bodyClusterOf(tid),
        playerIdentityId(index, tid),
      ].filter(Boolean));
      const items: TravelerAssetItem[] = [];
      for (const h of assets.items) {
        if (!idCluster.has(h.holder) || !isPortableCarried(h)) continue;
        const notes = [h.slot ? `装备:${h.slot}` : '', h.condition].filter(Boolean).join(' · ');
        items.push({
          name: h.name,
          qty: h.count,
          kind: 'item',
          ...(notes ? { notes } : {}),
        });
      }
      for (const acc of assets.accounts) {
        if (!idCluster.has(acc.owner) || acc.cents <= 0) continue;
        items.push({
          name: acc.name,
          kind: 'account',
          amount: acc.cents / 100,
          currency: acc.currency,
        });
      }
      if (items.length) out.set(tid, items);
    }
    return out;
  }

  private findAnchorMessageIdForTick(replayRes: ReplayResult, targetTick: number): string | undefined {
    const barrier = typeof replayRes.activeEpochStartIndex === 'number' && (replayRes.activeEpochStartIndex > 0 || (replayRes.state.temporal?.epoch ?? 0) > 0)
      ? replayRes.activeEpochStartIndex
      : -1;
    const excluded = replayRes.excludedMessageIds;
    let lastMatchingMsgId: string | undefined;
    for (const a of replayRes.applied) {
      if (barrier >= 0 && a.index <= barrier) continue;
      if (excluded?.has(a.interp.messageId)) continue;
      if (a.interp.role !== 'gm') continue;
      let msgTick: number | null = a.interp.sceneEnd && !a.interp.flashback ? a.interp.sceneEnd.lo : null;
      for (const r of a.interp.records) {
        if (r.kind === 'time_advance' && (msgTick === null || r.storyTime.lo > msgTick)) {
          msgTick = r.storyTime.lo;
        }
      }
      if (msgTick === null) continue;
      if (msgTick <= targetTick) lastMatchingMsgId = a.interp.messageId;
      else break;
    }
    return lastMatchingMsgId;
  }

  /** Read-only current M28 TemporalState (undefined on zero-time-travel games). */
  temporalState(): TemporalState | undefined {
    return this.current?.replay.state.temporal;
  }

  /** Read-only M28 temporal overview for UI dialogs, timeline & 3D constellation. */
  temporalSummary(): TemporalSummaryView {
    const c = this.campaign();
    const cur = this.current;
    if (!c || !cur) {
      return {
        epoch: 0,
        saveAnchor: null,
        activeExcursion: null,
        ghostConduits: [],
        trialStubs: [],
        fogSegments: [],
        transitCorridors: [],
        travelerMemories: [],
        recentMilestones: [],
        candidateTravelers: [],
      };
    }
    const index = cur.index;
    const replayRes = cur.replay;
    const state = replayRes.state;
    const t = state.temporal;
    const origin = c.binding.originDate || null;
    const nowTick = state.clock.lo;
    const barrier = this.activeEpochBarrierIndex();
    const excluded = this.excludedEpochMessageIds();

    // Up to 8 recent rewindable historical floor / event milestones
    const recentMilestones: TemporalMilestoneOption[] = [];
    const seenMilestoneKey = new Set<string>();
    const pushMilestone = (m: TemporalMilestoneOption) => {
      if (recentMilestones.length >= 8) return;
      const key = `${m.tick}|${m.messageId ?? ''}`;
      if (seenMilestoneKey.has(key)) return;
      seenMilestoneKey.add(key);
      recentMilestones.push(m);
    };
    for (let i = replayRes.applied.length - 1; i >= 0 && recentMilestones.length < 8; i--) {
      const a = replayRes.applied[i];
      if (barrier >= 0 && a.index <= barrier) break;
      if (excluded?.has(a.interp.messageId)) continue;
      if (a.interp.role !== 'gm' || a.interp.flashback) continue;
      const tick = a.interp.sceneEnd?.lo
        ?? a.interp.records.find((r) => r.kind === 'time_advance')?.storyTime.lo
        ?? a.interp.records[0]?.storyTime.lo;
      if (tick === undefined || !Number.isFinite(tick)) continue;
      const firstOcc = a.interp.records.flatMap((r) => r.occurrences || []).find((o) => !o.undated);
      const title = firstOcc?.title?.trim() || this.tr(`第 #${a.index} 楼`, `Floor #${a.index}`);
      pushMilestone({
        tick,
        label: formatTick(tick, origin),
        title: title.slice(0, 80),
        messageId: a.interp.messageId,
        floorIndex: a.index,
        kind: 'floor',
      });
    }
    if (recentMilestones.length < 8) {
      const occs = [...state.occurrences.values()]
        .filter((o) => o.origin !== 'bootstrap' && !o.undated && o.time.lo <= nowTick)
        .sort((a, b) => b.time.lo - a.time.lo || b.seq - a.seq);
      for (const o of occs) {
        if (recentMilestones.length >= 8) break;
        if (recentMilestones.some((m) => m.tick === o.time.lo)) continue;
        pushMilestone({
          tick: o.time.lo,
          label: formatTick(o.time.lo, origin),
          title: o.title.slice(0, 80),
          messageId: o.sourceMessageIds[0] ?? null,
          kind: 'occurrence',
        });
      }
    }
    if (recentMilestones.length < 8 && !recentMilestones.some((m) => m.tick === c.binding.startTick)) {
      pushMilestone({
        tick: c.binding.startTick,
        label: formatTick(c.binding.startTick, origin),
        title: this.tr('开局起点', 'Campaign start'),
        messageId: null,
        kind: 'start',
      });
    }
    recentMilestones.sort((a, b) => b.tick - a.tick || (b.floorIndex ?? -1) - (a.floorIndex ?? -1));

    // Candidate travelers: player first (defaultChecked: true), then present scene NPCs, then related/recent NPCs
    const prof = this.playerProfile();
    const playerId = prof?.profile.playerId ?? index.playerId ?? null;
    const lastActiveGm = [...replayRes.applied]
      .reverse()
      .find((a) => a.interp.role === 'gm' && !a.interp.flashback && (barrier < 0 || a.index > barrier) && (!excluded || !excluded.has(a.interp.messageId)))
      ?.interp;
    const presentSet = new Set<Id>((lastActiveGm?.present || []).filter((id) => index.entityExists(id) && index.entityKind(id) === 'person'));
    const candidateTravelers: TemporalCandidateTraveler[] = [];
    const seenTraveler = new Set<Id>();
    const addCandidate = (id: Id, isPlayer: boolean) => {
      if (!id || seenTraveler.has(id) || candidateTravelers.length >= 16) return;
      const canonical = playerIdentityId(index, id);
      if (seenTraveler.has(canonical)) return;
      if (!isPlayer) {
        if (!index.entityExists(id) || index.entityKind(id) !== 'person') return;
        const alive = factAt(state, id, 'alive', { tick: nowTick });
        if (alive.known && alive.value === false) return;
      }
      seenTraveler.add(id);
      seenTraveler.add(canonical);
      candidateTravelers.push({
        entityId: id,
        name: isPlayer && prof?.profile.personaName ? prof.profile.personaName : index.entityName(id),
        isPlayer,
        defaultChecked: isPlayer,
        inScene: isPlayer || presentSet.has(id),
      });
    };
    if (playerId) addCandidate(playerId, true);
    for (const id of presentSet) addCandidate(id, false);
    for (const id of t?.saveAnchor?.travelerEntityIds || []) addCandidate(id, false);
    for (const id of t?.activeExcursion?.travelerEntityIds || []) addCandidate(id, false);
    for (const id of lastActiveGm?.sceneEntities || []) addCandidate(id, false);
    if (prof) {
      for (const rel of playedProfile(index, prof.profile).relationships) {
        if (!rel.ended && rel.entityId) addCandidate(rel.entityId, false);
      }
    }
    const recentPeople = [...state.occurrences.values()]
      .sort((a, b) => b.seq - a.seq)
      .slice(0, 12)
      .flatMap((o) => [...o.actors, ...o.affected]);
    for (const id of recentPeople) addCandidate(id, false);
    if (candidateTravelers.length < 8) {
      for (const ent of index.pack.entities.values()) {
        if (ent.kind === 'person') addCandidate(ent.id, false);
      }
    }

    return {
      epoch: t?.epoch ?? 0,
      saveAnchor: t?.saveAnchor ? { ...t.saveAnchor, travelerEntityIds: [...t.saveAnchor.travelerEntityIds] } : null,
      activeExcursion: t?.activeExcursion
        ? { ...t.activeExcursion, travelerEntityIds: [...t.activeExcursion.travelerEntityIds] }
        : null,
      ghostConduits: t ? [...t.ghostConduits] : [],
      trialStubs: t ? [...t.trialStubs] : [],
      fogSegments: t ? [...t.fogSegments] : [],
      transitCorridors: t ? [...t.transitCorridors] : [],
      travelerMemories: t ? [...t.privateMemories] : [],
      recentMilestones,
      candidateTravelers,
    };
  }

  /** Set or update the death-loop safe save anchor at the current moment or any earlier historical moment (anchored via full manualAnchorRef tuple). */
  async setSaveAnchor(opts?: {
    label?: string;
    travelerEntityIds?: Id[];
    tick?: number;
    anchorMessageId?: string | null;
  }): Promise<SafeSaveAnchor> {
    if (this.opActive) throw new EngineError('busy', this.tr('世界织机正在工作，稍后再试。', '世界织机 is working; try again when it is done.'));
    const c = this.campaign();
    if (!c || !this.current) throw new EngineError('incompatible_adapter', 'engine state unavailable');
    const state = this.current.replay.state;
    if (state.temporal?.activeExcursion) {
      throw new EngineError('invalid_input', this.tr('当前处于过去游历中，请先返回主时间线再设置存档锚点。', 'Exit the active past excursion before setting a main-timeline save anchor.'));
    }
    const index = this.current.index;
    const anchorRef = this.manualAnchorRef();
    const nowTick = Math.max(state.clock.lo, state.clock.hi);
    const tick = typeof opts?.tick === 'number' && Number.isFinite(opts.tick)
      ? Math.round(opts.tick)
      : state.clock.lo;
    if (tick > nowTick) {
      throw new EngineError('invalid_input', this.tr('安全存档点时刻不能晚于当前故事时间。', 'Save anchor time cannot be later than current story time.'));
    }
    const isHistorical = tick < state.clock.lo;
    const resolvedAnchorMsgId = opts?.anchorMessageId !== undefined
      ? opts.anchorMessageId
      : isHistorical
        ? (this.findAnchorMessageIdForTick(this.current.replay, tick) ?? null)
        : anchorRef.messageId;
    const origin = c.binding.originDate || null;
    const travelers = this.resolveTravelerIds(index, opts?.travelerEntityIds);
    const worldKey = this.activeWorldKey(state);
    const anchorId = newId('anc');
    const label = String(opts?.label || '').trim().slice(0, 120) || formatTick(tick, origin);
    const payload: SaveAnchorPayload = {
      kind: 'save_anchor',
      id: anchorId,
      worldKey,
      tick,
      label,
      anchorMessageId: resolvedAnchorMsgId,
      travelerEntityIds: travelers,
    };
    const rec: RecordDraft = {
      recordId: newId('rec'),
      kind: 'save_anchor',
      storyTime: { lo: tick, hi: tick, precision: 'minute' },
      sourceRefs: [],
      factsSetOrUnset: [],
      eventOccurrenceIds: [],
      visibility: { mode: 'secret', knower_ids: travelers },
      summary: `Save anchor set at ${formatTick(tick, origin)}: ${label}`.slice(0, 300),
      evidenceKind: 'direct',
      temporal: payload,
    };
    c.manualRecords = [...(c.manualRecords || []), this.makeAnchoredManualRecord(rec)];
    c.configRevisions.push({ at: this.host.now(), summary: rec.summary });
    await this.host.save();
    await this.reconcile('temporal_save_anchor', { allowModel: false });
    return this.current!.replay.state.temporal!.saveAnchor!;
  }

  /** Trigger a death-loop return to the active saveAnchor, archiving the failed attempt as a TrialStubArchive
   *  and carrying back traveler overlays, assets, and private intel memory. */
  async triggerDeathLoop(opts?: { cause?: string; intelGained?: string; travelerEntityIds?: Id[] }): Promise<TrialStubArchive> {
    if (this.opActive) throw new EngineError('busy', this.tr('世界织机正在工作，稍后再试。', '世界织机 is working; try again when it is done.'));
    const c = this.campaign();
    if (!c || !this.current) throw new EngineError('incompatible_adapter', 'engine state unavailable');
    const state = this.current.replay.state;
    const index = this.current.index;
    const saveAnchor = state.temporal?.saveAnchor;
    if (!saveAnchor) {
      throw new EngineError('invalid_input', this.tr('尚未设置存档锚点，无法触发死亡回归。请先设置存档锚点。', 'No save anchor is set; set a save anchor before triggering a death loop.'));
    }
    const nowTick = Math.max(state.clock.lo, state.clock.hi);
    const targetTick = saveAnchor.tick;
    const worldKey = saveAnchor.worldKey || this.activeWorldKey(state);
    const origin = c.binding.originDate || null;
    const travelers = this.resolveTravelerIds(
      index,
      opts?.travelerEntityIds?.length ? opts.travelerEntityIds : saveAnchor.travelerEntityIds,
    );
    let attemptNo = 1;
    for (const s of state.temporal?.trialStubs || []) {
      if (s.anchorId === saveAnchor.id && s.attemptNo >= attemptNo) attemptNo = s.attemptNo + 1;
    }
    const stubId = newId('trial');
    const cause = String(opts?.cause || '').trim().slice(0, 400) || this.tr('死亡回归触发', 'Death loop triggered');
    const intelGained = String(opts?.intelGained || '').trim().slice(0, 600);
    const newMemory: TravelerMemoryEntry = {
      id: `mem_${stubId}`,
      sourceKind: 'trial',
      sourceBranchId: stubId,
      attemptNo,
      fromTick: targetTick,
      toTick: Math.max(targetTick, nowTick),
      summary: intelGained || cause,
      cause,
      ...(intelGained ? { intelGained } : {}),
      travelerEntityIds: [...travelers],
    };
    const extraItemsByEntity = this.captureExtraItemsForTravelers(c, index, travelers);
    const carryBundle = captureTravelerCarryBundle(index.pack, state, travelers, nowTick, {
      extraItemsByEntity,
      newMemory,
      worldKey,
    });
    const postAnchorEvents = collectArchivedEvents(
      state,
      targetTick - 1,
      Math.max(targetTick, nowTick),
      worldKey,
      saveAnchor.setAtSeq + 1,
    );
    // Support retroactive historical anchors set after the failed stretch already occurred:
    // when no post-anchor events exist yet and targetTick < nowTick, collect events from targetTick..nowTick.
    const isRetroactiveAnchor = postAnchorEvents.length === 0 && targetTick < nowTick;
    const archivedEvents = isRetroactiveAnchor
      ? collectArchivedEvents(state, targetTick, nowTick, worldKey)
      : postAnchorEvents;
    const loopPayload: LoopResetPayload & { anchorMessageId?: string | null } = {
      kind: 'loop_reset',
      anchorId: saveAnchor.id,
      ...(isRetroactiveAnchor ? {} : { anchorSeq: saveAnchor.setAtSeq }),
      anchorMessageId: saveAnchor.anchorMessageId,
      targetTick,
      worldKey,
      stubId,
      attemptNo,
      cause,
      intelGained,
      label: `Loop #${attemptNo}: ${cause}`.slice(0, 140),
      travelerEntityIds: travelers,
      carryBundle,
      archivedEvents,
    };
    const rec: RecordDraft = {
      recordId: newId('rec'),
      kind: 'loop_reset',
      storyTime: { lo: targetTick, hi: targetTick, precision: 'minute' },
      sourceRefs: [],
      factsSetOrUnset: [],
      eventOccurrenceIds: [],
      visibility: { mode: 'secret', knower_ids: travelers },
      summary: `Death loop #${attemptNo} → ${formatTick(targetTick, origin)}: ${cause}`.slice(0, 300),
      evidenceKind: 'direct',
      temporal: loopPayload,
    };
    c.manualRecords = [...(c.manualRecords || []), this.makeAnchoredManualRecord(rec)];
    const plan = this.activePlan();
    if (plan && plan.status === 'active') plan.status = 'stale';
    delete c.integrationCache;
    c.configRevisions.push({ at: this.host.now(), summary: rec.summary });
    await this.host.save();
    await this.reconcile('temporal_loop_reset', { allowModel: false });
    const archived = this.current!.replay.state.temporal?.trialStubs.find((s) => s.id === stubId)
      ?? this.current!.replay.state.temporal?.trialStubs.slice(-1)[0];
    if (!archived) throw new EngineError('incompatible_adapter', 'failed to archive death loop trial stub');
    return archived;
  }

  /** Rewind the timeline via Fork & Ghost (`timeline_reset`) or enter a temporary Past Excursion (`excursion_enter`). */
  async rewindTimeline(opts: {
    targetTick: number;
    mode: 'fork_ghost' | 'past_excursion';
    label?: string;
    summary?: string;
    travelerEntityIds?: Id[];
    anchorMessageId?: string | null;
  }): Promise<GhostConduitArchive> {
    if (this.opActive) throw new EngineError('busy', this.tr('世界织机正在工作，稍后再试。', '世界织机 is working; try again when it is done.'));
    const c = this.campaign();
    if (!c || !this.current) throw new EngineError('incompatible_adapter', 'engine state unavailable');
    if (typeof opts?.targetTick !== 'number' || !Number.isFinite(opts.targetTick)) {
      throw new EngineError('invalid_input', this.tr('回溯目标时刻无效。', 'Invalid target time for timeline rewind.'));
    }
    const state = this.current.replay.state;
    const index = this.current.index;
    const nowTick = Math.max(state.clock.lo, state.clock.hi);
    const targetTick = Math.round(opts.targetTick);
    const origin = c.binding.originDate || null;
    if (opts.mode === 'fork_ghost' && targetTick > nowTick) {
      throw new EngineError('invalid_input', this.tr('回溯目标时刻不能晚于当前故事时间。', 'Rewind target time cannot be after current story time.'));
    }
    if (opts.mode === 'past_excursion' && state.temporal?.activeExcursion) {
      throw new EngineError('invalid_input', this.tr('当前已处于过去游历中，请先结束当前游历返回主时间线。', 'Already inside an active past excursion; exit it before starting another.'));
    }
    const travelers = this.resolveTravelerIds(index, opts.travelerEntityIds);
    const worldKey = this.activeWorldKey(state);
    const branchId = newId(opts.mode === 'fork_ghost' ? 'ghost' : 'exc');
    const label = String(opts.label || '').trim().slice(0, 120)
      || (opts.mode === 'fork_ghost'
        ? `${this.tr('回溯至', 'Rewind to')} ${formatTick(targetTick, origin)}`
        : `${this.tr('过去游历', 'Excursion')} ${formatTick(targetTick, origin)}`);
    const rawSummary = String(opts.summary || '').trim().slice(0, 600);
    const extraItemsByEntity = this.captureExtraItemsForTravelers(c, index, travelers);

    let rec: RecordDraft;
    if (opts.mode === 'fork_ghost') {
      const archivedEvents = collectArchivedEvents(state, targetTick, nowTick, worldKey);
      const summary = rawSummary
        || (archivedEvents.length
          ? archivedEvents.slice(-4).map((e) => e.title).join('；')
          : `${this.tr('自', 'From')} ${formatTick(nowTick, origin)} ${this.tr('回溯至', 'rewound to')} ${formatTick(targetTick, origin)}`);
      const newMemory: TravelerMemoryEntry = {
        id: `mem_${branchId}`,
        sourceKind: 'ghost',
        sourceBranchId: branchId,
        fromTick: targetTick,
        toTick: Math.max(targetTick, nowTick),
        summary,
        travelerEntityIds: [...travelers],
      };
      const carryBundle = captureTravelerCarryBundle(index.pack, state, travelers, nowTick, {
        extraItemsByEntity,
        newMemory,
        worldKey,
      });
      const resolvedAnchorMsgId = opts.anchorMessageId !== undefined
        ? opts.anchorMessageId
        : this.findAnchorMessageIdForTick(this.current.replay, targetTick);
      const payload: TimelineResetPayload = {
        kind: 'timeline_reset',
        targetTick,
        worldKey,
        conduitId: branchId,
        label,
        summary,
        travelerEntityIds: travelers,
        carryBundle,
        archivedEvents,
        ...(resolvedAnchorMsgId !== undefined ? { anchorMessageId: resolvedAnchorMsgId } : {}),
      };
      rec = {
        recordId: newId('rec'),
        kind: 'timeline_reset',
        storyTime: { lo: targetTick, hi: targetTick, precision: 'minute' },
        sourceRefs: [],
        factsSetOrUnset: [],
        eventOccurrenceIds: [],
        visibility: { mode: 'secret', knower_ids: travelers },
        summary: `Timeline rewind → ${formatTick(targetTick, origin)}: ${label}`.slice(0, 300),
        evidenceKind: 'direct',
        temporal: payload,
      };
    } else {
      const carryBundle = captureTravelerCarryBundle(index.pack, state, travelers, nowTick, {
        extraItemsByEntity,
        worldKey,
      });
      const payload: ExcursionEnterPayload = {
        kind: 'excursion_enter',
        id: branchId,
        worldKey,
        departTick: nowTick,
        targetTick,
        label,
        ...(rawSummary ? { summary: rawSummary } : {}),
        travelerEntityIds: travelers,
        carryBundle,
      };
      rec = {
        recordId: newId('rec'),
        kind: 'excursion_enter',
        storyTime: { lo: nowTick, hi: nowTick, precision: 'minute' },
        sourceRefs: [],
        factsSetOrUnset: [],
        eventOccurrenceIds: [],
        visibility: { mode: 'secret', knower_ids: travelers },
        summary: `Past excursion enter → ${formatTick(targetTick, origin)}: ${label}`.slice(0, 300),
        evidenceKind: 'direct',
        temporal: payload,
      };
    }

    c.manualRecords = [...(c.manualRecords || []), this.makeAnchoredManualRecord(rec)];
    const plan = this.activePlan();
    if (plan && plan.status === 'active') plan.status = 'stale';
    delete c.integrationCache;
    c.configRevisions.push({ at: this.host.now(), summary: rec.summary });
    await this.host.save();
    await this.reconcile('temporal_rewind', { allowModel: false });
    const conduit = this.current!.replay.state.temporal?.ghostConduits.find((g) => g.id === branchId)
      ?? this.current!.replay.state.temporal?.ghostConduits.slice(-1)[0];
    if (!conduit) throw new EngineError('incompatible_adapter', 'failed to create temporal archive');
    return conduit;
  }

  /** Exit the active Past Excursion, return to the main trunk, and optionally record a settled causal impact. */
  async exitPastExcursion(opts?: { summary?: string; causalImpact?: string }): Promise<GhostConduitArchive | null> {
    if (this.opActive) throw new EngineError('busy', this.tr('世界织机正在工作，稍后再试。', '世界织机 is working; try again when it is done.'));
    const c = this.campaign();
    if (!c || !this.current) return null;
    const state = this.current.replay.state;
    const index = this.current.index;
    const active = state.temporal?.activeExcursion;
    if (!active) return null;
    const travelers = active.travelerEntityIds.length ? active.travelerEntityIds : this.resolveTravelerIds(index);
    const rawSummary = String(opts?.summary || '').trim().slice(0, 600);
    const causalImpact = String(opts?.causalImpact || '').trim().slice(0, 600);
    const combinedSummary = [rawSummary, causalImpact ? `${this.tr('因果影响', 'Causal impact')}: ${causalImpact}` : '']
      .filter(Boolean)
      .join(' | ') || active.label;
    const newMemory: TravelerMemoryEntry = {
      id: `mem_${active.id}`,
      sourceKind: 'excursion',
      sourceBranchId: active.id,
      fromTick: active.targetTick,
      toTick: Math.max(active.targetTick, active.currentLocalTick),
      summary: combinedSummary,
      ...(causalImpact ? { intelGained: causalImpact } : {}),
      travelerEntityIds: [...travelers],
    };
    const extraItemsByEntity = this.captureExtraItemsForTravelers(c, index, travelers);
    const carryBundle = captureTravelerCarryBundle(index.pack, state, travelers, active.currentLocalTick, {
      extraItemsByEntity,
      newMemory,
      worldKey: active.worldKey,
    });
    const payload: ExcursionExitPayload = {
      kind: 'excursion_exit',
      excursionId: active.id,
      worldKey: active.worldKey,
      returnTick: active.departTick,
      endLocalTick: active.currentLocalTick,
      label: active.label,
      summary: combinedSummary,
      travelerEntityIds: travelers,
      carryBundle,
    };
    const returnTime: StoryTime = { lo: active.departTick, hi: active.departTick, precision: 'minute' };
    const impactOccId = causalImpact ? newId('occ') : undefined;
    const impactOcc: Occurrence | undefined = impactOccId ? {
      occurrenceId: impactOccId,
      title: `${this.tr('游历因果回响', 'Excursion causal ripple')}: ${active.label}`.slice(0, 120),
      account: causalImpact,
      actors: travelers,
      affected: travelers,
      locations: [],
      time: returnTime,
      outcome: [],
      causes: [],
      refPhrases: [active.label],
      origin: 'intervention',
      visibility: { mode: 'restricted', knower_ids: travelers },
    } : undefined;
    const rec: RecordDraft = {
      recordId: newId('rec'),
      kind: 'excursion_exit',
      storyTime: returnTime,
      sourceRefs: [],
      factsSetOrUnset: [],
      eventOccurrenceIds: impactOccId ? [impactOccId] : [],
      ...(impactOcc ? { occurrences: [impactOcc] } : {}),
      visibility: { mode: 'secret', knower_ids: travelers },
      summary: `Past excursion exit (${active.label}): ${combinedSummary}`.slice(0, 300),
      evidenceKind: 'direct',
      temporal: payload,
    };
    c.manualRecords = [...(c.manualRecords || []), this.makeAnchoredManualRecord(rec)];
    const plan = this.activePlan();
    if (plan && plan.status === 'active') plan.status = 'stale';
    delete c.integrationCache;
    c.configRevisions.push({ at: this.host.now(), summary: rec.summary });
    await this.host.save();
    await this.reconcile('temporal_excursion_exit', { allowModel: false });
    return this.current!.replay.state.temporal?.ghostConduits.find((g) => g.id === active.id) ?? null;
  }

  /** Reveal a single absence-fog entry (writes both a triple-anchored `fog_reveal` ManualRecord and, when a matching
   *  pulse/agenda exists, a floor-anchored Living World `reveal_fog`/`discover_pulse` batch so deleting the floor re-veils it). */
  async revealFogEntry(opts: { fogSegmentId?: string; targetId: string; pulseId?: string }): Promise<boolean> {
    if (this.opActive) return false;
    const c = this.campaign();
    if (!c || !this.current) return false;
    const targetId = String(opts?.targetId || '').trim();
    const pulseId = opts?.pulseId ? String(opts.pulseId).trim() : '';
    if (!targetId && !pulseId) return false;

    const state = this.current.replay.state;
    const tick = state.clock.lo;
    const temporal = state.temporal;
    const reducedLw = reduceLivingWorld(c.livingWorld, c.manifest, this.current.replay, tick);
    const allPulses: WorldPulse[] = [
      ...reducedLw.pulses,
      ...reducedLw.archivedPulses,
      ...(reducedLw.fogChronicle || []),
    ];
    const matchedPulse = allPulses.find((p) => p.id === (pulseId || targetId))
      ?? (pulseId ? allPulses.find((p) => p.id === targetId) : undefined);
    const matchedAgenda = reducedLw.agendas.find((a) => a.clusterKey === targetId || a.entityId === targetId);
    const resolvedSegId = opts.fogSegmentId || matchedPulse?.fogSegmentId || matchedAgenda?.fogSegmentId;
    const revealIds = uniq([targetId, pulseId, matchedPulse?.id || ''].filter(Boolean));

    const matchingSegs = (temporal?.fogSegments || []).filter((seg) =>
      resolvedSegId ? seg.id === resolvedSegId : true,
    );
    const needsManualReveal = matchingSegs.some(
      (seg) => !seg.allRevealed && revealIds.some((id) => !seg.revealedIds.includes(id)),
    );
    const needsLwReveal = Boolean(
      (matchedPulse && !matchedPulse.discoveredByPlayer)
      || (matchedAgenda && matchedAgenda.fogVeiled && !matchedAgenda.discoveredByPlayer)
      || (pulseId && !matchedPulse),
    );
    if (!needsManualReveal && !needsLwReveal) return false;

    const anchorRef = this.manualAnchorRef();
    if (needsManualReveal) {
      const payload: FogRevealPayload = {
        kind: 'fog_reveal',
        ...(resolvedSegId ? { segmentId: resolvedSegId } : {}),
        revealedIds: revealIds,
      };
      const rec: RecordDraft = {
        recordId: newId('rec'),
        kind: 'fog_reveal',
        storyTime: { lo: tick, hi: tick, precision: 'minute' },
        sourceRefs: [],
        factsSetOrUnset: [],
        eventOccurrenceIds: [],
        visibility: { mode: 'public', knower_ids: [] },
        summary: `Fog revealed: ${revealIds.join(', ')}`.slice(0, 300),
        evidenceKind: 'direct',
        temporal: payload,
      };
      c.manualRecords = [...(c.manualRecords || []), this.makeAnchoredManualRecord(rec)];
      c.configRevisions.push({ at: this.host.now(), summary: rec.summary });
      await this.reconcile('temporal_fog_reveal', { allowModel: false });
    }

    if (needsLwReveal && this.current) {
      const lwAnchor: LivingWorldAnchor = {
        messageId: anchorRef.messageId,
        variantId: anchorRef.variantId ?? '',
        contentHash: anchorRef.contentHash ?? '',
      };
      const basisStateHash = basisHashForAnchor(c.manifest, this.current.replay, lwAnchor.messageId);
      const ops: LivingWorldOp[] = [
        {
          kind: 'reveal_fog',
          targetId: targetId || pulseId,
          ...(resolvedSegId ? { fogSegmentId: resolvedSegId } : {}),
          tick,
        },
      ];
      const effectivePulseId = matchedPulse?.id || pulseId;
      if (effectivePulseId) {
        ops.push({ kind: 'discover_pulse', pulseId: effectivePulseId, tick });
      }
      const lw = this.ensureLivingWorldState(c);
      lw.batches.push({
        id: newId('lwb'),
        at: this.host.now(),
        kind: 'evolve',
        tick,
        anchor: lwAnchor,
        basisStateHash,
        ops,
      });
    }

    await this.host.save();
    this.emit();
    return true;
  }

  // ---------------------------------------------------------------------------------------------
  // Copilot (许愿): the game is stuck over what the books say; the player asks, a model proposes a correction, and the
  // engine tries the proposal for real before the player sees it (copilot/index.ts). A proposal is shown only when the
  // game goes on with it, and it is approved or refused whole.
  //   - stopped at a message (conflict): the proposal is tried on a copy of the game (the message and everything
  //     after it read again); nothing of the game changes until the player approves.
  //   - a turn whose drafts were all sent back: the proposal is put in provisionally and the turn is run; when a
  //     reply passes, the turn waits (phase "awaiting") for the player, with the reply. Refused or failed: the
  //     provisional records are taken out again and nothing was published.
  copilot: CopilotView = { phase: 'idle' };
  private copilotTurn: { id: string; accept: boolean; decide: (x: { reply: string; waived: string[] }, signal: AbortSignal) => Promise<boolean> } | null = null;
  private copilotResolve: ((ok: boolean) => void) | null = null;
  private copilotAbort: AbortController | null = null;
  private copilotPending: { verify:()=>void; id: string; manual: ManualRecord[]; lists: Record<string, Interpretation[]>; fingerprint: string } | null = null;
  private setCopilot(v: CopilotView) { this.copilot = v; this.emit(); }

  /** Where the game is stuck in a way a correction of the books can help: stopped at a message, or a turn whose
   *  drafts were all sent back. Null otherwise (also while the engine is working). */
  stuck(): { kind: 'conflict'; index: number; entry: SourceEntry; reasons: string[] } | { kind: 'turn'; reasons: string[] } | null {
    const c = this.campaign();
    if (!c || !c.enabled || !this.current) return null;
    const issue = this.current.replay.issue;
    if (c.recoveryState.status === 'conflict' && issue) return { kind: 'conflict', index: issue.index, entry: issue.entry, reasons: uniq([c.recoveryState.reason || '', ...issue.reasons].filter(Boolean)) };
    if (c.recoveryState.status === 'error' && c.recoveryState.errorKind === 'narrative_validation_failure' && !issue) {
      const last = this.lastTrace?.outcome === 'failed' ? this.lastTrace.attempts.slice(-1)[0]?.violations || [] : [];
      return { kind: 'turn', reasons: last.length ? last : [c.recoveryState.reason || ''] };
    }
    return null;
  }

  /** The corrections in force, newest first. */
  corrections(): { id: string; statement: string; wish: string; at: number; changes: string[] }[] {
    const idx = this.current?.index;
    return (this.campaign()?.manualRecords || []).filter((m) => m.record.correction && !m.provisional).map((m) => ({
      id: m.record.correction!.id, statement: m.record.correction!.statement, wish: m.record.correction!.wish, at: m.at,
      changes: m.record.factsSetOrUnset.map((d) => `${idx?.entityExists(d.entity_id) ? idx.entityName(d.entity_id) : d.entity_id}.${d.predicate} ${d.op === 'unset' ? '—' : `= ${JSON.stringify((d as { value: unknown }).value)}`}`),
    })).reverse();
  }

  /** Take a correction out again (whole). The conversation is read again without it. */
  async undoCorrection(id: string): Promise<void> {
    const c = this.campaign();
    if (!c) return;
    if (this.opActive || this.copilot.phase === 'working' || this.copilot.phase === 'pending') throw new EngineError('busy', this.tr('世界织机正在工作，稍后再试。', '世界织机 is working; try again when it is done.'));
    if (this.host.isWriter?.() === false) throw new EngineError('busy', '当前页面为只读，请在管理本局的标签页撤销。');
    const had = (c.manualRecords || []).length;
    const match = c.manualRecords?.find(m => m.record.correction?.id === id);
    if (match?.record.correction?.memory) {
      if (!this.current || this.stuck() || !c.uiPreferences?.spoilers || this.reconcileAbort || this.changing)
        throw new EngineError('busy', '请先开启剧透并核对本局，再撤销记忆调整。');
      return this.saveAnchoredCorrection(this.current.replay, c.manualRecords!.filter(m => m !== match),
        '撤销记忆调整 ' + id, 'memory_correction');
    }
    if (match?.record.factsSetOrUnset.some(d => textGearSlot(d.predicate)) && this.current && !this.stuck()) {
      return this.saveAnchoredCorrection(this.current.replay, c.manualRecords!.filter(m => m !== match), 'correction undone: ' + id);
    }
    c.manualRecords = (c.manualRecords || []).filter((m) => m.record.correction?.id !== id);
    if (c.manualRecords.length === had) return;
    c.configRevisions.push({ at: this.host.now(), summary: `correction undone: ${id}` });
    await this.host.save();
    await this.reconcile('correction_undone', { allowModel: false }).catch(() => undefined);
  }

  private copilotInput(wish: string, st: NonNullable<ReturnType<CanonEngine['stuck']>>, attempts: { proposal: CopilotOut; refused: string[] }[]): object {
    const index = this.current!.index;
    const c = this.campaign()!;
    const entries = this.host.readTranscript();
    const lastUser = entries.filter((e) => e.role === 'user').slice(-1)[0];
    const text = st.kind === 'conflict' ? st.entry.text : lastUser?.text || '';
    const about = [wish, text, ...st.reasons].join('\n');
    const reg = this.registry(index, about);
    const ids = uniq(index.scanEntities(about).map((m) => m.id)).slice(0, 24);
    const tick = index.state.clock.lo;
    const state = ids.map((id) => {
      const s = index.entityState(id, { tick });
      return `${s.name} [${id}]: ${s.facts.map((f) => `${f.predicate}=${JSON.stringify(f.value)} (since ${f.since}; record: ${(f.support || '').slice(0, 160)})`).join('; ') || 'no facts'}`;
    });
    const set = new Set(ids);
    const records = this.current!.replay.ledger.filter((r) => r.factsSetOrUnset.some((d) => set.has(d.entity_id)) || (r.occurrences || []).some((o) => [...o.actors, ...o.affected].some((x) => set.has(x))))
      .slice(-40).map((r) => `#${r.sequence} ${formatTick(r.storyTime.lo, c.binding.originDate)} ${r.kind}: ${r.summary.slice(0, 220)}${r.factsSetOrUnset.length ? ` | sets: ${r.factsSetOrUnset.slice(0, 8).map((d) => `${d.entity_id}.${d.predicate}${d.op === 'unset' ? ' removed' : `=${JSON.stringify((d as { value: unknown }).value)}`}`).join(', ')}` : ''}`);
    return {
      wish,
      problem: {
        kind: st.kind === 'conflict' ? `the engine stopped at message #${st.index} (${st.entry.role === 'user' ? "the player's" : "the GM's"}): it cannot follow the history as recorded` : 'every draft of the reply to the player was sent back by the review',
        reported: st.reasons.slice(0, 8).map((x) => x.slice(0, 700)),
        ...(st.kind === 'conflict' ? { message_text: text.slice(0, 6000) } : { player_message: text.slice(0, 3000) }),
      },
      story_time_now: formatTick(tick, c.binding.originDate),
      ...reg, state, records,
      earlier_attempts: attempts.map((a) => ({ proposal: { corrections: a.proposal.corrections, accept_as_is: a.proposal.accept_as_is }, refused_because: a.refused.slice(0, 6).map((x) => x.slice(0, 500)) })),
    };
  }

  /** Ask the copilot. acceptOnly: no model, the message is taken as it stands (按原样接受). Ends with a proposal
   *  waiting for copilotDecide, or with phase "failed" and why. */
  async copilotWish(wish: string, opts: { acceptOnly?: boolean; byHand?: CopilotOut } = {}): Promise<void> {
    const c = this.campaign();
    const st0 = this.stuck();
    if (!c || !st0 || this.opActive) throw new EngineError('invalid_input', this.tr('现在没有卡住的地方可以更正。', 'Nothing is stuck that a correction could help.'));
    if (this.copilot.phase === 'working' || this.copilot.phase === 'pending') return;
    if (this.host.isWriter && !this.host.isWriter()) throw new EngineError('busy', 'Another tab is the active writer for this campaign.');
    const abort = new AbortController();
    this.copilotAbort = abort;
    const chat = this.host.chatId();
    const fence=this.captureMutationFence('mutate');
    let digest=canonicalCampaignSaveDigest(c);
    const original=replayFingerprint(this.host.readTranscript());
    const verifySettings=opts.byHand||opts.acceptOnly ? undefined : this.host.model.captureCopilotRead?.();
    const verifyProposal=()=>{
      if(abort.signal.aborted) throw new EngineError('cancelled','更正已停止。');
      this.assertMutationFence(fence,'copilot');
      verifySettings?.();
      if(c.recoveryState.status==='unsaved'||digest!==canonicalCampaignSaveDigest(c)||
        original!==replayFingerprint(this.host.readTranscript()))
        throw new EngineError('stale_response','等待期间剧情或更正记录已改变，请重新核对。');
    };
    const guide = (this.settings.copilotPrompt || '').trim() || this.tr(COPILOT_GUIDE_ZH, COPILOT_GUIDE_EN);
    const attempts: { proposal: CopilotOut; refused: string[] }[] = [];
    const rounds = opts.acceptOnly ? 0 : opts.byHand || verifySettings ? 1 : st0.kind === 'turn' ? 2 : 3;
    let diagnosis = '';
    let triedAccept = false;
    try {
      for (let round = 1; round <= rounds + 1; round++) {
        const st = this.stuck();
        if (this.host.chatId() !== chat) throw new EngineError('cancelled', 'the conversation changed');
        if (!st) break; // no longer stuck this way (the last try ended on something else: see the refusals)
        const lastResort = round > rounds;
        if (lastResort && (opts.byHand || verifySettings)) break; // what the player wrote is tried as written, and nothing else
        if (lastResort && triedAccept) break;
        let out: CopilotOut;
        if (lastResort) {
          // no change of facts got through: the message is taken as it stands
          out = { diagnosis, statement: '', corrections: [], accept_as_is: true };
        } else if (opts.byHand) {
          out = opts.byHand;
        } else {
          verifyProposal();
          this.setCopilot({ phase: 'working', message: this.tr(`第 ${round} 次提议：询问 copilot…`, `Proposal ${round}: asking the copilot…`) });
          out = await callStructured<CopilotOut>(this.host.model, 'copilot', copilotSystem(guide), this.copilotInput(wish, st, attempts), { signal: abort.signal, operationId: 'copilot', maxTokens: 4096, log: (l) => this.debugLog('task', l) });
          verifyProposal();
          if(verifySettings && (!out.diagnosis.trim() || (out.accept_as_is && out.corrections.length)))
            throw new EngineError('invalid_model_json','更正建议缺少解释或前后矛盾，已停止试跑。');
          diagnosis = out.diagnosis || diagnosis;
        }
        const chk = checkProposal(this.current!.index, out, this.hardAnchorPolicy());
        if (chk.errors.length) { attempts.push({ proposal: out, refused: chk.errors }); continue; }
        triedAccept ||= out.accept_as_is;
        this.setCopilot({ phase: 'working', message: lastResort ? this.tr('按原样接受：引擎试跑中…', 'Taking it as it stands: the engine is trying it…') : this.tr(`第 ${round} 次提议：引擎试跑中…`, `Proposal ${round}: the engine is trying it…`) });
        const proposal: CopilotProposal = { id: newId('fix'), diagnosis: out.diagnosis || diagnosis, statement: (out.statement || '').trim(), lines: chk.lines, accept: out.accept_as_is, waived: [], round, kind: st.kind, ...(st.kind === 'conflict' ? { messageIndex: st.index } : {}) };
        const res = st.kind === 'conflict' ? await this.tryOnCopy(st, proposal, chk.deltas, wish, abort.signal,verifyProposal) : await this.tryInTurn(proposal, chk.deltas, wish, verifySettings);
        if (res.ok) return;
        if (res.stop) { this.setCopilot({ phase: 'idle' }); return; }
        // A rejected legacy turn trial removes its provisional record and
        // records a new recovery status. Only the next legacy attempt re-bases.
        if (!verifySettings && st.kind==='turn' && this.campaign()===c) digest=canonicalCampaignSaveDigest(c);
        attempts.push({ proposal: out, refused: res.refused });
      }
      this.setCopilot({ phase: 'failed', message: this.tr('没有找到引擎能接受的更正。', 'No correction was found that the engine accepts.'), refusals: attempts.flatMap((a, i) => a.refused.slice(0, 3).map((x) => `${i + 1}. ${x.slice(0, 400)}`)) });
    } catch (e) {
      const err = e as EngineError;
      if (abort.signal.aborted || err.kind === 'cancelled') this.setCopilot({ phase: 'idle' });
      else this.setCopilot({ phase: 'failed', message: err.message, refusals: attempts.flatMap((a, i) => a.refused.slice(0, 3).map((x) => `${i + 1}. ${x.slice(0, 400)}`)) });
    } finally {
      if (this.copilotAbort === abort) this.copilotAbort = null;
    }
  }

  // Commit the projected changes and their correction together. A definite write failure
  // rolls both back, while an indeterminate result must stay blocked for recovery.
  async adjustMemory(view: ReplayResult, command: MemoryCommand): Promise<string> {
    this.assertReplayComplete();
    const c = this.campaign(), current = this.current;
    if (!c?.enabled || !c.uiPreferences?.spoilers || !current || current.replay !== view ||
        this.isBusy() || this.stuck() || this.reconcileAbort || this.changing ||
        this.host.isWriter?.() === false || this.copilot.phase === 'pending' || this.copilot.phase === 'working')
      throw new EngineError('busy', '本局只读或已变化，请重新核对人物。');
    const { index } = current;
    if (!validMemoryEdit(index,command)) throw new EngineError('invalid_input','缺少这段经历的依据，或调整已失效。');
    const anchor = this.manualAnchorRef();
    if (!anchor.messageId || !anchor.variantId || !anchor.contentHash)
      throw new EngineError('invalid_input','需要有一条已保存的消息才能调整记忆。');
    const {person,edit} = command;
    const tick = index.state.clock.lo;
    const id = newId('fix');
    const label = edit.kind === 'ability' ? '记性改为' + memoryLabel(edit.profile) :
      memoryActions[edit.action] + ' · ' + index.state.occurrences.get(edit.event)!.title.slice(0,70);
    const statement = index.entityName(person) + ' · ' + label;
    // A scoped instruction for future recall only. No synthetic public occurrence or fact.
    const record: RecordDraft = {
      recordId:newId('rec'), kind:'configuration_revision', storyTime:{lo:tick,hi:tick,precision:'minute'},
      sourceRefs:[{messageId:anchor.messageId,variantId:anchor.variantId,contentHash:anchor.contentHash,spans:[]}],
      factsSetOrUnset:[],eventOccurrenceIds:[],visibility:{mode:'secret',knower_ids:[person]},
      evidenceKind:'direct',summary:'本局角色记忆调整',
      correction:{id,wish:'玩家调整角色记忆',statement,
        memory:{...deepClone(edit),person,identity:memoryIdentity(index,person)}},
    };
    const entry: ManualRecord = {afterMessageId:anchor.messageId,afterVariantId:anchor.variantId,
      afterContentHash:anchor.contentHash,at:this.host.now(),record};
    await this.saveAnchoredCorrection(view,[...(c.manualRecords||[]),entry],'角色记忆调整 ' + id,'memory_correction');
    return id;
  }

  private async saveAnchoredCorrection(view: ReplayResult, next: ManualRecord[], summary: string, reason: 'memory_correction'|'gear_correction' = 'gear_correction') {
    const original = this.campaign()?.manualRecords;
    return this.runScopedCampaignMutation('mutate', reason, async ({ campaign: c, saveNow, assertAlive }) => {
      this.assertReplayComplete();
      if (this.stuck() || this.reconcileAbort || this.current?.replay !== view || c.manualRecords !== original)
        throw new EngineError('stale_response', '清单已更新，请重新核对。');
      const before = { current: this.current, status: this.status, recovery: c.recoveryState };
      const revision = { at: this.host.now(), summary: summary.slice(0, 300) };
      c.manualRecords = next;
      c.configRevisions.push(revision);
      let attempted = false;
      let rolledBack = false;
      const assertScope = () => {
        assertAlive(reason);
        if (earliestChange(c.manifest, this.peekTranscript()) !== -1 || this.host.isWriter?.() === false)
          throw new EngineError('stale_response', '聊天或写入权限已变化，请重新核对。');
      };
      try {
        await this.reconcileInner(reason, { allowModel: false, assertScope, save: async () => {
          assertScope();
          attempted = true;
          try {
            await saveNow();
          } catch (err) {
            const outcome = (err as { outcome?: PersistenceOutcomeKind }).outcome;
            rolledBack = outcome === 'not_sent' || outcome === 'failed';
            throw err;
          }
        } });
        if (!attempted) throw new EngineError('persistence_failure', '本局更正未保存。');
      } catch (err) {
        if (!attempted && c.configRevisions.at(-1) === revision) {
          c.manualRecords = original;
          c.configRevisions.pop();
          rolledBack = true;
        }
        if (rolledBack && this.campaign() === c && !c.configRevisions.includes(revision)) {
          c.recoveryState = before.recovery;
          this.current = before.current;
          this.status = before.status;
          this.emit();
        }
        throw err;
      }
    });
  }

  /** A one-item edit is scoped to the exact visible replay. No copilot retry or asset operation. */
  async removeGearItem(view: ReplayResult, entityId: Id, slot: 'carried' | 'equipment', item: string) {
    this.assertReplayComplete();
    const cur = this.current!;
    if (this.isBusy() || this.stuck() || this.reconcileAbort || this.changing || view !== cur.replay ||
        cur.index.playerId !== entityId || !textGearSlot(slot) || cur.index.pack.predicates.has(slot)) {
      throw new EngineError('busy', '这份清单已经变化或暂时只读，请重新打开速览。');
    }
    const f = factAt(cur.index.state, entityId, slot);
    if (!f.known || !Array.isArray(f.value) || f.value.filter(v => v === item).length !== 1)
      throw new EngineError('invalid_input', '无法唯一确认这一项，请在当前事实中核对。');
    const remaining = f.value.filter(v => v !== item);
    const c = this.campaign()!;
    await this.applyHand([{ entityId, predicate: slot, text: remaining.length ? remaining : null }]);
    return c.manualRecords?.at(-1)?.record.correction?.id;
  }

  async undoGearRemoval(view: ReplayResult, id: string) {
    this.assertReplayComplete();
    const last = this.campaign()?.manualRecords?.at(-1);
    const delta = last?.record.factsSetOrUnset[0];
    if (view !== this.current?.replay || this.isBusy() || this.stuck() || this.reconcileAbort || this.changing ||
        !id || last?.record.correction?.id !== id || !delta || last.record.factsSetOrUnset.length !== 1 ||
        delta.entity_id !== this.current.index.playerId || !textGearSlot(delta.predicate) ||
        last.afterContentHash !== view.applied.at(-1)?.interp.contentHash ||
        last.afterVariantId !== view.applied.at(-1)?.interp.variantId || last.afterMessageId !== view.applied.at(-1)?.interp.messageId)
      throw new EngineError('busy', '本局已变化，请在纠正记录中核对后再撤销。');
    await this.undoCorrection(id);
  }

  /** The player corrects facts by hand (the inspector's 当前事实 page): no model. The same kind of record as a copilot
   *  correction, checked the same way. Not stuck: recorded after the last message. Stuck: tried by the engine like a
   *  copilot proposal (on a copy, or by running the turn) and then waiting for approval; a change the engine cannot
   *  go on with is refused with its reasons and nothing is changed.
   *  text null: the fact is removed. Returns what became of it. */
  async correctByHand(lines: { entityId: string; predicate: string; text: string | null }[]): Promise<'recorded' | 'pending'> {
    return this.applyHand(lines);
  }

  private async applyHand(lines: { entityId: string; predicate: string; text: string | string[] | null }[]): Promise<'recorded' | 'pending'> {
    const c = this.campaign();
    if (!c || !c.enabled || !this.current) throw new EngineError('invalid_input', this.tr('没有进行中的游戏。', 'No game is running.'));
    if (this.copilot.phase === 'working' || this.copilot.phase === 'pending' || this.opActive) throw new EngineError('busy', this.tr('世界织机正在工作，稍后再试。', '世界织机 is working; try again when it is done.'));
    if (this.host.isWriter && !this.host.isWriter()) throw new EngineError('busy', 'Another tab is the active writer for this campaign.');
    const index = this.current.index;
    const out: CopilotOut = { diagnosis: '', statement: '', accept_as_is: false, corrections: lines.map((l) => ({ entity: l.entityId, predicate: l.predicate, value: typeof l.text === 'string' ? handValue(index, l.entityId, l.predicate, l.text) : l.text })) };
    const chk = checkProposal(index, out, this.hardAnchorPolicy());
    if (chk.errors.length) throw new EngineError('invalid_input', chk.errors.join('; '));
    out.statement = chk.lines.map((l) => `${l.name} · ${l.predicate}: ${l.from} → ${l.to}`).join('; ');
    const wish = this.tr('（手动修改）', '(edited by hand)');
    if (this.stuck()) {
      await this.copilotWish(wish, { byHand: out });
      const v = this.copilot;
      if (v.phase === 'pending') return 'pending';
      if (v.phase === 'failed') throw new EngineError('invalid_input', [this.tr('引擎带着这项修改仍然走不下去，没有改动任何东西：', 'The engine cannot go on with this change; nothing was changed:'), ...(v.refusals || [])].join(' '));
      if (v.message) return 'recorded'; // a turn: approved, and the reply is out
      throw new EngineError('cancelled', this.tr('已取消，没有改动。', 'Cancelled; nothing was changed.'));
    }
    const anchor = this.manualAnchorRef();
    const id = newId('fix');
    const gear = chk.deltas.some(d => textGearSlot(d.predicate));
    const entry = {
      afterMessageId: anchor.messageId,
      ...(gear ? { afterVariantId: anchor.variantId, afterContentHash: anchor.contentHash } : {}),
      record: correctionRecord({ id, deltas: chk.deltas, statement: out.statement, wish, tick: this.current.replay.state.clock.lo }),
      at: this.host.now(),
    };
    const next = [...(c.manualRecords || []), entry];
    const summary = ('correction by hand ' + id + ': ' + out.statement).slice(0, 300);
    if (gear) {
      await this.saveAnchoredCorrection(this.current.replay, next, summary);
      return 'recorded';
    }
    c.manualRecords = next;
    c.configRevisions.push({ at: this.host.now(), summary });
    await this.reconcile('correction', { allowModel: false });
    await this.host.save();
    return 'recorded';
  }

  /** Stop asking (or refuse what is waiting). */
  copilotCancel(): void {
    this.copilotAbort?.abort();
    if (this.copilot.phase === 'pending') void this.copilotDecide(false);
    else if (this.copilot.phase !== 'working') this.setCopilot({ phase: 'idle' });
  }

  /** The correction record a proposal becomes (none for a proposal that only takes the message as it stands). */
  private copilotRecord(p: CopilotProposal, deltas: FactDelta[], wish: string, anchor: string | null, tick: number, provisional: boolean): ManualRecord[] {
    if (!deltas.length) return [];
    return [{ afterMessageId: anchor, record: correctionRecord({ id: p.id, deltas, statement: p.statement, wish, tick }), at: this.host.now(), ...(provisional ? { provisional: p.id } : {}) }];
  }

  /** Stopped at a message: the proposal on a copy of the game. The message, and whatever after it no longer stands
   *  on what it was read with, is read again (the real review, model calls included). */
  private async tryOnCopy(st: { index: number; entry: SourceEntry }, p: CopilotProposal, deltas: FactDelta[], wish: string, signal: AbortSignal, verify:()=>void): Promise<{ ok: boolean; stop?: boolean; refused: string[] }> {
    const c = this.campaign()!;
    const pack = this.pack();
    const chat = this.host.chatId();
    const entries = this.transcriptFor({});
    let anchor: string | null = null;
    for (let k = st.index - 1; k >= 0; k--) if (entries[k].role !== 'system') { anchor = entries[k].messageId; break; }
    const manual = [...(c.manualRecords || []), ...this.copilotRecord(p, deltas, wish, anchor, this.current!.replay.state.clock.lo, false)];
    const store: Record<string, unknown> = { ...c.interpretations };
    const lists: Record<string, Interpretation[]> = {};
    const put = (key: string, list: Interpretation[]) => { lists[key] = list; if (list.length) store[key] = list; else delete store[key]; };
    // the stored verdict is not what is tried: the message is read again
    const stuckKey = baseKey(st.entry);
    put(stuckKey, interpretationsFor(store, stuckKey).filter((i) => !i.conflict));
    let r: ReplayResult;
    for (let guard = 0; ; guard++) {
      r = replay({ pack, branchId: c.branchId, bootstrap: c.bootstrapRecords, manual, entries, store, skipMessageIds: c.binding.takeoverBaselineIds });
      if (!r.issue) break;
      if (r.issue.status === 'conflict' || guard > entries.length + 4) return { ok: false, refused: [`message #${r.issue.index}: ${r.issue.reasons[0] || 'cannot follow the corrected history'}`] };
      const accept = (p.accept && r.issue.index === st.index) || r.issue.candidates.some((x) => x.accepted);
      verify();
      const interp = await this.interpretMessage(r.issue.entry, r.issue.index, entries, r, signal, r.issue.status === 'missing' ? null : r.issue.reasons, accept);
      if (this.host.chatId() !== chat || this.campaign() !== c) throw new EngineError('stale_response', 'the conversation changed');
      if (interp.conflict) return { ok: false, refused: [`message #${r.issue.index} still cannot follow: ${interp.conflict.reason}`] };
      put(interp.key, [...interpretationsFor(store, interp.key).filter((x) => !sameBasis(x, interp)), interp].slice(-6));
      if (r.issue.index === st.index && interp.accepted) p.waived = interp.accepted.waived.slice(0, 12);
    }
    verify();
    this.copilotPending = { verify, id: p.id, manual, lists, fingerprint: r.fingerprint };
    this.setCopilot({ phase: 'pending', proposal: p });
    return { ok: true, refused: [] };
  }

  /** A turn whose drafts were sent back: the proposal provisionally in the game, and the turn itself as the test. */
  private async tryInTurn(p: CopilotProposal, deltas: FactDelta[], wish: string, verifySettings?:()=>void): Promise<{ ok: boolean; stop?: boolean; refused: string[] }> {
    const c = this.campaign()!;
    // before the reply the turn writes: after the player's message when that is last, else before the last reply
    // (which the turn replaces or continues)
    const msgs = this.host.readTranscript().filter((e) => e.role !== 'system');
    const last = msgs[msgs.length - 1];
    const anchor = !last ? null : last.role === 'user' ? last.messageId : msgs[msgs.length - 2]?.messageId ?? null;
    const added = this.copilotRecord(p, deltas, wish, anchor, this.current!.replay.state.clock.lo, true);
    c.manualRecords = [...(c.manualRecords || []), ...added];
    let decided: boolean | null = null;
    const before = this.lastTrace;
    this.copilotTurn = {
      id: p.id, accept: p.accept,
      decide: (x, signal) => new Promise<boolean>((resolve) => {
        const done = (ok: boolean) => { if (decided !== null) return; decided = ok; this.copilotResolve = null; resolve(ok); };
        const revision=c.revision, branch=c.branchId, manual=JSON.stringify(c.manualRecords);
        const transcript=replayFingerprint(this.host.readTranscript());
        this.copilotResolve = ok=>{
          if(ok){
            try {
              verifySettings?.();
              if(this.campaign()!==c || c.revision!==revision || c.branchId!==branch || manual!==JSON.stringify(c.manualRecords)
                || transcript!==replayFingerprint(this.host.readTranscript()) || this.host.isWriter?.()===false) ok=false;
            }catch{ok=false;}
          }
          done(ok);
        };
        signal.addEventListener('abort', () => done(false), { once: true });
        this.setCopilot({ phase: 'pending', proposal: { ...p, reply: x.reply, waived: x.waived.slice(0, 12) } });
      }),
    };
    try {
      await this.retry();
    } finally {
      this.copilotTurn = null;
      this.copilotResolve = null;
      // whatever was not approved goes out again
      const cc = this.campaign();
      if (cc === c && (c.manualRecords || []).some((m) => m.provisional === p.id)) {
        c.manualRecords = (c.manualRecords || []).filter((m) => m.provisional !== p.id);
        await this.reconcile('copilot_withdrawn', { allowModel: false }).catch(() => undefined);
        await this.host.save().catch(() => undefined);
      }
    }
    const trace = this.lastTrace;
    if (trace && trace !== before && trace.outcome === 'committed') {
      c.configRevisions.push({ at: this.host.now(), summary: `copilot correction ${p.id}: ${p.statement || 'message taken as it stands'}`.slice(0, 300) });
      this.setCopilot({ phase: 'idle', message: this.tr('已批准：更正已记入，回复已发出。', 'Approved: the correction is recorded and the reply is out.') });
      return { ok: true, refused: [] };
    }
    if (decided === false) return { ok: false, stop: true, refused: [] };
    if (decided === true) {
      // approved, and then the reply could not be published: the correction is in, the turn is run again by Retry
      this.setCopilot({ phase: 'failed', message: this.tr(`已批准，更正已记入，但回复没能发出（${trace?.error || ''}）。请点「重试」。`, `Approved and recorded, but the reply could not be published (${trace?.error || ''}). Use Retry.`), refusals: [] });
      return { ok: true, refused: [] };
    }
    const refused = trace && trace !== before ? (trace.attempts.slice(-1)[0]?.violations.length ? trace.attempts.slice(-1)[0].violations : [trace.error || 'the turn failed']) : ['the turn did not run'];
    if (trace && trace !== before && (trace.outcome === 'cancelled' || trace.outcome === 'stale')) return { ok: false, stop: true, refused };
    return { ok: false, refused };
  }

  /** The player's answer to the proposal that is waiting. */
  async copilotDecide(approve: boolean): Promise<void> {
    if (this.copilot.phase !== 'pending') return;
    if (this.copilotResolve) { this.copilotResolve(approve); return; } // a turn is waiting: it goes on (or stops) from here
    const pend = this.copilotPending;
    const c = this.campaign();
    this.copilotPending = null;
    if (!approve || !pend || !c) { this.setCopilot({ phase: 'idle' }); return; }
    const p = this.copilot.proposal!;
    const now = fingerprintPrefix(this.transcriptFor({})).slice(-1)[0] || 'root';
    if (now !== pend.fingerprint) { this.setCopilot({ phase: 'failed', message: this.tr('对话在等待期间被改动了，这份更正已作废；请重新许愿。', 'The conversation changed while this waited; the correction no longer applies. Ask again.'), refusals: [] }); return; }
    this.setCopilot({phase:'working',message:this.tr('正在核对并保存更正…','Checking and saving correction…')});
    const chat=this.host.chatId();
    try {
      await this.runScopedCampaignMutation('mutate','copilot_approve',async ({campaign,saveNow,assertAlive})=>{
        pend.verify();
        if(campaign!==c || p.id!==pend.id || replayFingerprint(this.transcriptFor({}))!==pend.fingerprint)
          throw new EngineError('stale_response','原对话已更新，更正未生效。');
        const pack=this.pack();
        const store={...c.interpretations};
        for(const [k,items] of Object.entries(pend.lists)) {
          if(items.length)store[k]=items;else delete store[k];
        }
        const entries=this.transcriptFor({});
        const result=replay({pack,branchId:c.branchId,bootstrap:c.bootstrapRecords,entries,
          manual:pend.manual,store,skipMessageIds:c.binding.takeoverBaselineIds,readOnly:true});
        if(result.issue||result.fingerprint!==pend.fingerprint)throw new EngineError('stale_response','当前记录不再符合原提案。');
        const index=this.readIndex(pack,result.state);
        assertAlive('before_apply');
        c.interpretations=store;
        c.manualRecords=pend.manual;
        c.configRevisions.push({ at:this.host.now(),summary:`copilot correction ${p.id}: ${p.statement||'message taken as it stands'}`.slice(0,300) });
        c.ledgerRecords=result.ledger;
        c.manifest=entries.map(({messageId,variantId,contentHash,role})=>({messageId,variantId,contentHash,role}));
        c.transcriptFingerprint=result.fingerprint;
        c.recoveryState={status:'ok'};
        c.revision++;
        delete c.integrationCache;
        await saveNow();
        assertAlive('confirmed');
        this.current={index,replay:result};
        this.setStatus('idle');
      });
      if(this.campaign()===c && this.host.chatId()===chat)
        this.setCopilot({phase:'idle',message:this.tr('已批准：更正已记入，可以继续了。','Approved: the correction is recorded; play can go on.')});
    } catch(err){
      if(this.campaign()===c && this.host.chatId()===chat)
        this.setCopilot({phase:'failed',message:c.recoveryState.status==='unsaved'?'保存结果未确认，请先核对存档，避免重复更正。':redactDiagnostic((err as Error).message)});
    }
  }
}

/** One proposal of the copilot, tried by the engine and waiting for the player (approved or refused whole). */
export interface CopilotProposal {
  id: string; diagnosis: string; statement: string; lines: CorrectionLine[];
  /** The message (or this turn's reply) is taken as it stands; waived: what the review held against it. */
  accept: boolean; waived: string[];
  round: number; kind: 'conflict' | 'turn'; messageIndex?: number;
  /** kind turn: the reply that passed with the correction and is published on approval. */
  reply?: string;
}
export interface CopilotView { phase: 'idle' | 'working' | 'pending' | 'failed'; message?: string; proposal?: CopilotProposal; refusals?: string[] }

/** What the 叙事融入 panel saves: a relationship whole (relation: what they are to each other; they / me: the other's
 *  side and the player character's), or what someone knows about the player (level, about). */
export interface TiePatch {
  relation?: string; ended?: boolean; together?: string;
  they?: { address: AddressForm[]; sees: string }; me?: { address: AddressForm[]; sees: string };
  level?: 'exists' | 'identity' | 'secrets'; about?: string;
}

export interface ReviewResult {
  /** Text read by both the evaluator and the deterministic checks. */
  text: string;
  gate: GateResult;
  evaluation: EvalOutput;
  retrieval: Retrieval;
  manifest: CoverageManifest | null;
  facts: string;
  packetText: string;
  claims: ClaimInput[];
  refs: RefInput[];
  /** 称呼 the reading of the reply found (the gate writes them with it). */
  names: NameBinding[];
  /** Warnings from checking time_evidence against the text. */
  timeWarnings?: string[];
}


/** What the player typed for a fact, as a value of the fact's type (checkProposal judges it). */
function handValue(index: WorldIndex, entityId: string, predicate: string, text: string): FactValue {
  const cur = factAt(index.state, entityId, predicate);
  if (!index.pack.predicates.has(predicate) && textGearSlot(predicate) && Array.isArray(cur.value)) {
    return text.split(/[、,，;；\n]/).map(s => s.trim()).filter(Boolean);
  }
  const type = index.pack.predicates.get(predicate)?.value_type || (Array.isArray(cur.value) ? 'entity_set' : typeof cur.value);
  const s = text.trim();
  if (type === 'boolean') return /^(true|是|yes|1)$/i.test(s) ? true : /^(false|否|no|0)$/i.test(s) ? false : s;
  if (type === 'number') return s !== '' && Number.isFinite(Number(s)) ? Number(s) : s;
  if (type === 'entity_set') return s.split(/[、,，;；\n]/).map((x) => x.trim()).filter(Boolean);
  return s;
}

function replayRecords(pack: LoadedPack, recs: LedgerRecord[]): WorldState {
  return reduceRecords(pack, recs);
}

function replayFingerprint(entries: SourceEntry[]): string {
  const h = fingerprintPrefix(entries);
  return h[h.length - 1] || 'root';
}

function trimManifests(c: CampaignData) {
  const keys = Object.keys(c.manifests);
  if (keys.length > MAX_MANIFESTS) for (const k of keys.slice(0, keys.length - MAX_MANIFESTS)) delete c.manifests[k];
}

function mergeRetrieval(a: Retrieval, b: Retrieval): Retrieval {
  const occ = new Map(a.occurrences);
  for (const [k, v] of b.occurrences) occ.set(k, new Set([...(occ.get(k) || []), ...v]));
  const ent = new Map(a.entities);
  for (const [k, v] of b.entities) ent.set(k, new Set([...(ent.get(k) || []), ...v]));
  return { entries: [...a.entries, ...b.entries], occurrences: occ, entities: ent, canonEvents: new Set([...a.canonEvents, ...b.canonEvents]), claims: [...a.claims, ...b.claims], ambiguous: uniq([...a.ambiguous, ...b.ambiguous]) };
}

export function joinContinuation(prefix: string, cont: string): string {
  const c = cont.replace(/^\s+/, '');
  if (!c) return prefix;
  if (c.startsWith(prefix.trim())) return c; // model repeated the whole message
  const sep = /[\s\n]$/.test(prefix) || /^[,.;:!?，。；：！？、]/.test(c) ? '' : ' ';
  return prefix + sep + c;
}

export function labelForError(kind: string): string {
  const m: Record<string, string> = {
    invalid_pack: 'Invalid pack', pack_missing: 'Pack missing', pack_outdated: 'Pack in an older format', unresolved_start_time: 'Unresolved starting time', conflicting_transcript: 'Conflicting retained transcript', provider_failure: 'Provider failure',
    invalid_model_json: 'Invalid model JSON', narrative_validation_failure: 'Narrative validation failure', stale_response: 'Stale response', incompatible_adapter: 'Incompatible adapter',
    stale_memory: 'Stale memory', persistence_failure: 'Persistence failure', capacity: 'Context capacity', cancelled: 'Cancelled', configuration_conflict: 'Configuration conflict', busy: 'Busy', invalid_input: 'Message sent back',
    pending_backfill: '历史回填已暂停',
  };
  return m[kind] || kind;
}

export { toTick, valuesEqual };

/** What happens in a canon event, for a reviewer to check a reply by: its trigger, course and result (the background
 *  and motives come first in the summary, and cut short they crowded out the course: live, an invasion that knocks out
 *  the city's guards was cut before the guards, and a reply showing them fall was rejected three times). */
function whatHappens(ev: { summary: string; sections?: EventSummary | null }, language: string): string {
  const s = ev.sections ? renderSummary({ trigger: ev.sections.trigger, course: ev.sections.course, result: ev.sections.result }, /^zh/i.test(language)) : ev.summary;
  return s.length > 420 ? s.slice(0, 419) + '…' : s;
}
