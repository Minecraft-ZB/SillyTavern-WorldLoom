// Canon Engine core: the engine without any host. A host (src/hosts/sillytavern; any other program) implements
// HostPort and ModelPort and uses only what this file exports; scripts/check-boundary.mjs keeps it so. Built on its
// own as dist/canon-core.mjs.

// the engine and what a host gives it
export { CanonEngine, DEFAULT_SETTINGS, LOCAL_LORE_MUTE_REASON, labelForError, formatUsd, currentBackfillProgress, subscribeBackfillProgress, computeBackfillProgress, formatBackfillProgressBase, taskStatusLabel, type BackfillProgress, type StatusInfo, type EngineSettings, type EngineLivingWorldView, type CopilotProposal, type CopilotView, type CausalBackfillBatch, type CausalBackfillPreview, type CausalBackfillResult, type TemporalMilestoneOption, type TemporalCandidateTraveler, type TemporalSummaryView } from './runtime/engine';
export {
  DEFAULT_MIND_SOURCE,
  DEFAULT_MIND_REUSE_NATIVE,
  MIND_NATIVE_HINTS_MAX_LEN,
  normalizeMindSource,
  normalizeMindNativeHints,
  buildStoryInnerVoiceInstruction,
  extractStoryInnerVoices,
  parseNativeInnerVoiceHints,
  extractNativeInnerVoicesFromDraft,
  extractNativeInnerVoicesFromMvuState,
  detectNativeInnerVoiceSupport,
  type MindSourceMode,
  type StoryInnerVoiceEntry,
  type StoryInnerVoiceExtraction,
  type NativeInnerVoiceSource,
  type NativeInnerVoiceDetection,
} from './runtime/story-inner-voice';
export { COPILOT_GUIDE_EN, COPILOT_GUIDE_ZH } from './copilot';
export type { HostPort, PanelRelation, Persona, PublishRequest, LorePort, SceneTrackerPort, SceneTrackerStatus } from './runtime/host';
export { TASK_TAG, isTransient, type ChatMsg, type DraftRequest, type ModelPort, type TaskName, type TokenUsage, type DraftInfo } from './runtime/model';
export * from './runtime/assets';
export { playerIdentityId, playerIdentitySource } from './runtime/player-identity';
export { canonicalEntityId, canonicalEntityMap, projectCanonicalEntities, buildCanonicalEntityMap, buildLegacyPackEntityMap, resolveUpdatedPlayerIdentity, type CanonicalProjectionOptions } from './runtime/canonical-entities';
export {gateLabel,unlocked,type Gate,type Scalar,type SharedValues} from './runtime/unlock';
export * from './runtime/card-bridge';
export { fixedDate, makeOrder, compactScenes } from './runtime/original-order';
export { effectiveEdges, validateStoryEdges, checkEventGuards, ORDER_RELATIONS, BLOCKING_RELATIONS, unavailableStatusReason, type EventGuardContext, type EventGuardResult } from './runtime/story-edges';
export { sideStepKey, sideLineStates, sideLineCues, sideLinesFromOptionalRows, type SideLineState, type SideLineContext, type SideLineScene } from './runtime/side-lines';
export { classifyStory, storyLabels, sameWorld, type StoryKind, type StoryClass, type StoryReality, type StoryDomain, type StoryTrackKind } from './runtime/story-class';
export type { OverviewEdit, OverviewEditPreview } from './runtime/overview-edit';
export type { AlignmentMark, AlignmentChange } from './runtime/alignment-marks';
export type { OverviewData } from './ui/overview-model';
export { ENGINE_RELEASE, type OriginalOrder, type OriginalEvent, type StoryEdgeRelation, type StoryEdge, type SideLineCategory, type SideLineStatus, type SideLineObjective, type SideLineIntersection, type SideLine, type CampaignData, type Interpretation, type IndirectPresence, type IndirectPresenceMode, type OpType, type PersistedTurnMindPlans, type SourceEntry, type TurnMindPlanNote, type WorldVariantRoute } from './runtime/types';
export {
  isNonVariantLoreEntry,
  parseLoreVariantTitle,
  detectLoreVariantGroups,
  selectLoreVariantForState,
  trimFutureSpoilerLines,
  isLoreVariantGroupTriggered,
  type LoreVariantSourceEntry,
  type LoreVariantGroupKind,
  type LoreVariantPreferenceKind,
  type ParsedLoreVariantTitle,
  type LoreVariantMeta,
  type LoreVariantGroup,
  type LoreVariantSelectContext,
  type LoreVariantSelectionResult,
  type TrimFutureSpoilerResult,
} from './runtime/lore-variant-router';
export { diagnosticReport } from './ui/diagnostic-report';
export {redactDiagnostic, type MonitorStart, type MonitorSink, type MonitorResult, type MonitorFinish} from './runtime/diagnostics';
export type { LoreEntry } from './runtime/lore';
export { textHash, type WorldAddition, type WorldOverride } from './runtime/worldset';
export { VOICE_KINDS, playerVoice } from './runtime/voice';
export { DEFAULT_NARRATIVE_PACING, NARRATIVE_PACINGS, normalizePacing, directorBlock, pacingTurnNote, type NarrativePacing } from './runtime/pacing';
export {
  LIVING_WORLD_MODES,
  DEFAULT_LIVING_WORLD_MODE,
  normalizeLivingWorldMode,
  LIVING_WORLD_AUTO_DELTA_MIN,
  DORMANT_ABSENCE_MIN,
  DORMANT_CATCHUP_MAX,
  PULSE_ACTIVE_MIN,
  PULSE_ACTIVE_MAX,
  AGENDA_ACTIVE_MAX,
  AGENDA_RETAINED_MAX,
  PULSE_SCHEDULE_HORIZON_DAYS,
  emptyLivingWorldPrefs,
  emptyLivingWorldState,
  mindClusterKey,
  shouldTriggerLivingWorldTick,
  dormantCatchupCacheKey,
  basisHashForAnchor,
  reduceLivingWorld,
  pruneLivingWorldForBranch,
  computePlayerAccess,
  evaluateCircleAccess,
  leaksSecretIdentity,
  isValidPublicOpen,
  projectLivingWorldView,
  selectVisibleRumorsForContext,
  selectSceneAgendasForContext,
  selectLivingWorldDockBeats,
  detectFogDiscoveriesInText,
  type LivingWorldMode,
  type PulseStage,
  type PulseVisibilityTier,
  type PulseCircleAccess,
  type PulseCircleLayer,
  type PulsePublicLayer,
  type WorldPulse,
  type PersonalAgenda,
  type LivingWorldOp,
  type LivingWorldAnchor,
  type LivingWorldBatch,
  type LivingWorldPrefs,
  type LivingWorldState,
  type LivingWorldCacheEntry,
  type LivingWorldCache,
  type ReducedLivingWorld,
  type PlayerOrgAccess,
  type PlayerAccess,
  type CircleAccessResult,
  type LivingWorldPulseView,
  type LivingWorldAgendaView,
  type LivingWorldView,
  type LivingWorldDockBeat,
  type ContextRumorItem,
  type ContextSceneAgenda,
  type LivingWorldAcquaintance,
  type RawLivingWorldCrossRelation,
  type ValidatedCrossWorldRelation,
} from './runtime/living-world';
export { WORLD_RUMORS_MAX, ACQUAINTANCE_AGENDAS_MAX, MACRO_FACTION_BRIEF_MAX, MACRO_FACTION_BRIEF_MULTIWORLD_MAX, schedulesSection, type WorldRumorNote, type AcquaintanceAgendaNote, type LivingWorldReviewBg } from './runtime/context';
export { isStrongDismissal, schedulesForIntegrate, type TopicBlockView, type BindingReason } from './runtime/integration';
export { storyOnly } from './runtime/ooc';
export { parseLeap, parseLeapTime, formatLeapTag, suggestNextDock, MIN_DOCK_GAP_MIN, type LeapMode, type DockOption, type DockOptionKind, type NextDockResult } from './runtime/leap';
export { interpretationsFor, baseKey } from './runtime/replay';
export { membershipView, visibleOrgMemberships, natureView, playerVisible, identityLinkVisible, identityLinksView, entityDirectory, type MembershipView, type VisibleOrgMembership, type NatureViewData, type IdentityLinkViewRow } from './runtime/views';

// history packs and the world
export { validatePackText, lintPack, normalizeName, pairKey, GENERIC_ALIASES, type LoadedPack, type LintIssue, type PackValidationResult } from './domain/pack';
export { packedEntityId, isGenericOrShortAlias, isUnsafePackAlias, SECRET_GUISE_RE, hasSecretGuiseCue, isAliasSecretGuised, LINKED_MIND_RE, hasLinkedMindCue, INDEPENDENT_MIND_RE, hasIndependentMindCue } from './domain/entity-id';
export { identityLinkPairKey, resolveIdentityLinks, mindClusterOf, bodyClusterOf, sameBodyPeers, sameMindPeers, knowsIdentityLink, projectIdentityLinkChanges, type ResolvedIdentityLink, type IdentityLinkEntry } from './domain/identity-links';
export { evaluateCausalErosion, effectiveClassification, effectivePendingHard, evaluateAllHardErosions, validateSemanticErosions, TERMINAL_UNAVAILABLE_RE, CONTROLLED_UNAVAILABLE_RE, type CausalErosionReport, type RawSemanticErosionInput } from './domain/causal-erosion';
export { cleanAddress, mergeAddress, ADDRESS_USES } from './domain/address';
export { buildBootstrap } from './domain/schedule';
export { reduce, activeTimelineRecords, cloneWorldState, mergePreservedTemporalIntoBase, LOCATION, factAt, resolveSchedulesAt, type FactAt, type ResolvedSchedules, type WorldState, type OrgGrowthEntry } from './domain/reducer';
export {
  emptyTemporalState,
  cloneTemporalState,
  captureTravelerCarryBundle,
  collectArchivedEvents,
  isTravelerEntity,
  isTickInFutureFog,
  isRecordFogVeiled,
  temporalStateSignature,
  cloneTravelerAssetItem,
  cloneTravelerCarryEntity,
  cloneTravelerMemoryEntry,
  cloneTravelerCarryBundle,
  cloneGhostArchivedEvent,
  mergeTravelerCarryEntity,
  type TravelerAssetItem,
  type TravelerCarryEntity,
  type TravelerMemoryEntry,
  type TravelerCarryBundle,
  type GhostArchivedEvent,
  type GhostConduitArchive,
  type TrialStubArchive,
  type SafeSaveAnchor,
  type FutureFogSegment,
  type TransitCorridorRecord,
  type ActiveExcursionState,
  type TemporalState,
  type TimelineResetPayload,
  type LoopResetPayload,
  type SaveAnchorPayload,
  type ExcursionEnterPayload,
  type ExcursionExitPayload,
  type FutureJumpPayload,
  type FogRevealPayload,
  type TemporalRecordPayload,
  type CaptureCarryOptions,
} from './domain/time-travel';
export { WorldIndex } from './domain/world-query';
export { aspectReader, aspectWritten, remapEntityAspects, ASPECTS, type Ability, type Aspects, type AspectKey, type SettingLink, type Fighting, type AspectRemapOps } from './domain/aspects';
export {
  CONVERGENCE_WORLD_PREFIX_RE,
  CONVERGENCE_SYNTH_PREFIX,
  MAX_CONVERGENCE_WORLDS,
  DEFAULT_WORLD_COLORS,
  DEFAULT_OMEGA_COMPRESSED_MINUTES,
  normalizeWorldKey,
  normalizeWorldTitle,
  prefixId,
  parseWorldPrefix,
  isSyntheticConvergenceId,
  worldKeyOfId,
  computeCalendarOffsetMinutes,
  computeEffectiveTimeRate,
  sanitizeTimeSegments,
  realToVirtTick,
  virtToRealTickInfo,
  mainToStage,
  stageToMain,
  subToStage,
  stageToSub,
  summarizeWorldTimeSpan,
  detectCrossEraMismatch,
  analyzeWorldEraStructure,
  extractWorldEraClusters,
  computeDualTrackAlignmentPreview,
  sanitizeConvergenceConfig,
  weaveWorldPacks,
  planMidGamePreMergeRecords,
  type ConvergenceLinkKind,
  type ConvergenceTopology,
  type ConvergenceTiming,
  type CalendarAlignMode,
  type CalendarAlignSpec,
  type ConvergenceTimeSegmentKind,
  type ConvergenceTimeSegment,
  type StageTickMappingInfo,
  type ConvergenceWorld,
  type ConvergenceEntityAnchor,
  type ConvergenceLink,
  type ConvergenceConfig,
  type WeaveWorldInput,
  type WeaveWorldOptions,
  type WorldTimeSpanSummary,
  type EraMismatchAssessment,
  type WorldEraCluster,
  type WorldSparseOutlier,
  type WorldNaturalGap,
  type WorldEraAnalysis,
  type ExtractWorldEraClustersOptions,
  type DualTrackPreview,
  type DualTrackViewMode,
  type DualTrackBinSample,
  type DualTrackBinDetail,
  type DualTrackAlignmentPreviewInput,
  type WorldIdRemapTable,
  type WeaveResult,
} from './domain/world-convergence';
export {
  evaluateWorldConnectivity,
  isWorldPreMergeAt,
  areWorldsConnectedAt,
  classifyImpactRadius,
  findHighPerceptionSensors,
  propagateCrossWorldRipples,
  collectRippleExposedHardAnchors,
  type ImpactRadius,
  type RippleVisibilityCeiling,
  type ImpactRadiusAssessment,
  type RippleSensorTarget,
  type CrossWorldRipple,
  type WorldConnectivityState,
  type WorldConnectionResult,
  type ImpactRadiusInput,
  type PropagateRipplesOptions,
} from './domain/world-ripples';
export {
  scheduleWorldTiers,
  isEntityAllowedAtTick,
  isEventAllowedAtTick,
  allocateLivingWorldRegistryIds,
  prioritizeMultiWorldItems,
  buildColdWorldsMacroLine,
  type WorldHeatTier,
  type ScheduledWorldEntry,
  type WorldSchedulePlan,
  type WorldScheduleInput,
} from './runtime/world-scheduler';
export { formatTick, fromTick, parseTickLabel, parseDateLabel, parseOriginLabel } from './domain/time';
export { newId, sha256, deepClone, EngineError, epistemicContextLabel, epistemicRecallTag, foldQuoteText, quoteIndexInText, type EpistemicMeta } from './domain/util';
export type { LedgerRecord, OccurrenceChannel, AddressForm, AddressUse, RelationView, RelationStage, PackRelation, IdentityLinkMode, IdentityLinkSecrecy, PackIdentityLink, IdentityLinkChange, HardAnchorPolicy, ErosionTier, AnchorOverrideMode, SemanticErosionStatus, CausalErosionChange, OrgScaleTier, OrgGrowthSource, OrgGrowthMode, OrgGrowthChange, ScheduledDuty, ScheduledDutyEntry } from './domain/types';
export { PERCEIVE_KINDS, ABILITY_PARTS, COMBAT_NODE_KINDS } from './domain/types';
export type { CanonPack, PackEvent, PackEdge, PackEntity, PackWhen, PackPredicate, PackCombat, CombatNode, CombatNodeKind, CombatLink, CombatStyleVersion, NatureVersion, PerceiveKind, MindProfile, AbilityPart, Fact, FactValue } from './domain/types';
export type { EventSummary } from './domain/summary';

// the interface pieces any host can show: the timeline window, the inspector, the texts
export { GraphPanel, packGraph, currentGraph } from './ui/graph';
export { timelineData } from './ui/timeline';
export { createInspector } from './ui/inspector';
export { promoteTopLayer, demoteTopLayer, supportsTopLayerPopover, type TopLayerOptions } from './ui/top-layer';
export { t, setLang, getLang } from './ui/i18n';

export * from './runtime/prompt-policy';
export * from './runtime/world-baseline';
export * from './runtime/vector-whitelist';
export {
  buildCommunityGraph,
  buildFactionOverview,
  clearFactionOverviewCache,
  buildMacroFactionBrief,
  type CommunityNamingBasis,
  type BondTendency,
  type BridgeKind,
  type LostTie,
  type CommunityLivingWorldInput,
  type CommunityOrgStat,
  type CommunityHub,
  type CommunityBridge,
  type CommunityAnchor,
  type CommunityBrief,
  type UnclusteredPerson,
  type FactionOverview,
  type CommunityGraphInput,
  type CommunityGraphData,
  type MacroFactionBriefInput,
  type MacroFactionBriefResult,
} from './runtime/community-graph';
export { scanCampaignIntegrity, migrateCampaign189, type IntegrityIssue, type IntegrityCounts, type IntegrityReport, type MigrationRule, type MigrationChange, type MigrationReport, type MigrationResult } from './runtime/migrate-189';
export {
  ORG_SCALE_TIERS,
  ORG_TIER_MIDPOINT,
  ORG_DISSOLVED_RE,
  tierForScaleWeight,
  evaluateOrgGrowth,
  computeOrgPeak,
  projectOrgGrowthChanges,
  projectOrgGrowthMap,
  type OrgAssetSignal,
  type OrgGrowthEvalInput,
  type OrgScaleBreakdownItem,
  type OrgScaleSnapshot,
} from './domain/org-growth';
export {
  getPackTimeline,
  projectEntityDomainSlice,
  collectDomainMilestoneTicks,
  type SliceMode,
  type SliceCheckpoint,
  type DomainSliceOptions,
  type PackTimelineEventEntry,
  type PackTimelineCache,
  type DomainFactSlice,
  type DomainCombatSlice,
  type DomainRelationSlice,
  type DomainOrgTerritory,
  type DomainOrganizationSlice,
  type DomainOccurrenceRole,
  type DomainOccurrenceSlice,
  type DomainEntitySlice,
  type DomainMilestoneKind,
  type DomainMilestoneTick,
} from './domain/entity-slice';
export {
  buildFloorClockMap,
  sliceAssetsAt,
  entitySnapshotAt,
  batchEvaluateOrgScalesAt,
  entityMilestones,
  diffEntitySnapshots,
  toEntityTimelineSnapshotView,
  buildEntityTimelineData,
  sampleEntityTrack,
  type OriginDate,
  type FloorClockEntry,
  type FloorClockMap,
  type EntityAssetDebt,
  type EntityAssetSlice,
  type SliceAssetsInput,
  type EntityOrganizationSnapshot,
  type EntitySnapshot,
  type EntitySnapshotDiff,
  type EntityMilestone,
  type EntitySliceRuntimeInput,
  type EntitySnapshotOptions,
  type BatchOrgScaleOptions,
  type EntityTimelineBuildInput,
  type EntityTrackPoint,
  type EntityTrackSample,
} from './runtime/entity-slice';
export {
  orgScaleTierLabel,
  diffEntityTimelineSnapshots,
  mountEntityTimelineCard,
  type EntityTimelineKind,
  type TimelineOrgScaleTier,
  type TimelineOrgGrowthSource,
  type EntityTimelineMilestone,
  type TimelineOrgScaleInfo,
  type EntityTimelineSnapshotView,
  type EntityTimelineSnapshotDiff,
  type OrgGrowthMutationPayload,
  type EntityTimelineData,
  type EntityTimelineCardProps,
  type EntityTimelineCardController,
} from './ui/entity-timeline-card';
export type {
  SpacetimeConduitKind,
  SpacetimeCanvasTheme,
  SpacetimeEventImportance,
  SpacetimeVec3,
  SpacetimeSpineFrame,
  SpacetimeConduitSpinePoint,
  SpacetimeTimeSegmentVisual,
  SpacetimeConduit,
  SpacetimePortalLink,
  SpacetimeRippleArc,
  SpacetimeTransitCorridor,
  SpacetimeTrialStub,
  SpacetimeFogSegment,
  SpacetimeSaveAnchorMarker,
  SpacetimeTravelerMemory,
  SpacetimeEventNode,
  SpacetimeEdge,
  SpacetimeEntityStage,
  SpacetimeEntityTrack,
  SpacetimeOrgScalePoint,
  SpacetimeSceneModel,
  SpacetimeCameraSnapshot,
  Spacetime3DState,
  SpacetimeHoverInfo,
  Spacetime3DCallbacks,
  Spacetime3DStats,
  Spacetime3DController,
  Spacetime3DMountApi,
} from './ui/spacetime-contract';
export {
  ST3D_COLOR_EVENT_DARK,
  ST3D_COLOR_EVENT_LIGHT,
  ST3D_COLOR_HARD_DARK,
  ST3D_COLOR_HARD_LIGHT,
  ST3D_COLOR_MASKED_DARK,
  ST3D_COLOR_MASKED_LIGHT,
  ST3D_COLOR_PERSON,
  ST3D_COLOR_ORG,
  ST3D_COLOR_PERSON_ACTIVE,
  ST3D_COLOR_ORG_ACTIVE,
  ST3D_BASE_RADIUS,
  smoothstep,
  deterministicHash01,
  conduitLengthScaleForCount,
  spinePointAt,
  tubeRadiusAt,
  spineFrameAt,
  offsetPointOnConduit,
  eventFocusScore,
  nearestEventAtU,
  activeStageForU,
  activeConduitAtU,
  isEventInActiveConduit,
  isEntityInActiveConduit,
  nearestEventInActiveConduit,
  uToTick,
  tickToU,
  collectGraphOrgIds,
  selectOrgSampleTicks,
  buildSpacetimeSceneModel,
  type SpacetimeGraphInput,
  type BuildSpacetimeModelOptions,
} from './ui/spacetime-model';
export {
  DISC_MAX_EVENTS,
  DISC_MAX_ENTITIES,
  computeDiscProjection,
  mountSpacetimeDisc,
  type DiscInterpolatedEntity,
  type DiscVisibleEvent,
  type DiscHitItem,
  type DiscProjectionSnapshot,
  type SpacetimeDiscState,
  type SpacetimeDiscCallbacks,
  type SpacetimeDiscController,
} from './ui/spacetime-disc';
