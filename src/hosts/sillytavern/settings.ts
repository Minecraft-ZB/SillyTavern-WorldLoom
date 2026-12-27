// The extension's settings: the engine's own and the host's (stored together in SillyTavern's extension settings).
import { DEFAULT_SETTINGS, normalizeMindNativeHints, normalizeMindSource, type EngineSettings } from '../../core';
import { normalizeTaskPrePrompt, type TaskPrePromptSettings } from './task-preset';
import { LIVING_MODE_DEFAULT, normalizeLivingMode, type LivingMode } from './living-impulse';
import { DEFAULT_AUTO_HIDE_KEEP_FLOORS, normalizeAutoHideKeepFloors } from './auto-hide';

export interface StSettings extends EngineSettings {
  guideOff?:boolean;
  guideMuted?:string[];
  cardBridges?:Record<string,import('./card-map').Profile>;
  promptBook?: import('./prompt-book').PromptBook;
  worldProfiles?: Record<string, import('./world-profiles').CardWorldProfileRegistry>;
  inspectorOpen: boolean;
  /** The main-branch commit the "not a release" warning was last shown for (channel.ts). */
  mainWarnedCommit?: string;
  uiLang?: string;
  /** Canon reads Persona Library's core text without its Additional Sections (the GM still gets everything). */
  ignorePersonaSections: boolean;
  /** When a reply finishes while the tab is in the background: system notification (where allowed), tab title mark. */
  notifyDone: boolean;
  /** ...and a short chime. */
  notifySound: boolean;
  /** Sampling temperature for internal structured tasks (not the GM's story replies). */
  taskTemperature: number;
  /** Connection profile id for internal analysis tasks; '' = the chat's own connection. */
  taskProfileId: string;
  /** Extra request-body parameters (YAML, as in SillyTavern's "Include Body Parameters") for analysis-profile requests. */
  taskExtraBody: string;
  /** Backup connection profile for analysis tasks the main one blocks or refuses ('' = none), and its extra body. */
  taskBackupProfileId: string;
  taskBackupExtraBody: string;
  /** Canon never reads the chat's first message when it is the character's (a greeting): not when the pack is bound,
   *  not later. The story model still sees it. */
  ignoreFirstMessage: boolean;
  affinityTags?: string;
  recordPanelTies?: boolean;
  /** Connection profile for 角色盘算 ('' = the analysis connection). */
  mindProfileId: string;
  /** Connection profile for 装束与随身物追踪 ('' = the analysis connection), and its optional extra body. */
  gearProfileId: string;
  gearExtraBody: string;
  /** Master switch for gear, mind and all opt-in result tools. */
  taskToolSubmit: boolean;
  taskToolPilot: boolean;
  taskToolTurn: boolean;
  taskToolPersona: boolean;
  taskToolWorld: boolean;
  taskToolReactions: boolean;
  taskToolImpact: boolean;
  taskToolPlan: boolean;
  taskToolTimeline: boolean;
  taskToolLiving: boolean;
  taskToolCopilot: boolean;
  taskToolCombat: boolean;
  taskToolStudio: boolean;
  taskPrefixStudio: boolean;
  taskPrefixWorkshop: boolean;
  taskPrefixRecall: boolean;
  /** Connection profile for the copilot ('' = the analysis connection). */
  copilotProfileId: string;
  /** Optional semantic vector recall settings (non-secret; API keys stay local-only). */
  vectorRecall?: import('./vector-config').VectorRecallSettings;
  /** Optional background-task pre-prompt preset (local-only in extensionSettings.canonEngine). */
  taskPrePrompt?: TaskPrePromptSettings;
  /** Show the input-bar status strip even when the current chat is not enabled (default false: hidden when unbound & idle). */
  showBarWhenUnbound?: boolean;
  /** Optional zero-style-intrusion roleplay impulse mode ('compliant' default off; 'natural' experimental). */
  livingMode?: LivingMode;
  /** Number of recent archived original floors kept visible when native auto-hide runs (default 6, >= 0, no upper cap). */
  autoHideKeepFloors?: number;
  /** Preview toggle: when true, top status launcher & bottom-left wand menu open `#ce-unified-console` directly. */
  preferUnifiedConsole?: boolean;
}

export const ST_DEFAULTS: StSettings = {
  ...DEFAULT_SETTINGS, recordPanelTies:true, inspectorOpen: false, ignorePersonaSections: false, notifyDone: true, notifySound: true, taskTemperature: 0.2,
  taskProfileId: '', taskExtraBody: '', taskBackupProfileId: '', taskBackupExtraBody: '', ignoreFirstMessage: false, mindProfileId: '', gearProfileId: '', gearExtraBody: '', taskToolSubmit: true, taskToolPilot: false, taskToolTurn: false, taskToolPersona: false, taskToolWorld: false, taskToolReactions: false, taskToolImpact: false, taskToolPlan: false, taskToolTimeline: false, taskToolLiving: false, taskToolCopilot: false, taskToolCombat: false,
  taskToolStudio:false, taskPrefixStudio:false, taskPrefixWorkshop:false, taskPrefixRecall:false, copilotProfileId: '',
  showBarWhenUnbound: false, livingMode: LIVING_MODE_DEFAULT, autoHideKeepFloors: DEFAULT_AUTO_HIDE_KEEP_FLOORS, preferUnifiedConsole: false,
};

/** Keep the host-owned object stable even when validation calls getSettings() during a save. */
export function accountSettings(es:{canonEngine?:Partial<StSettings>}):StSettings {
  const saved=es.canonEngine??={};
  migrateSettings(saved);
  for(const [key,value] of Object.entries(ST_DEFAULTS)){
    if(!Object.hasOwn(saved,key))Object.assign(saved,{[key]:value});
  }
  saved.taskToolPilot = saved.taskToolPilot === true;
  saved.taskToolTurn = saved.taskToolTurn === true;
  saved.taskToolPersona = saved.taskToolPersona === true;
  saved.taskToolWorld = saved.taskToolWorld === true;
  saved.taskToolReactions = saved.taskToolReactions === true;
  saved.taskToolImpact = saved.taskToolImpact === true;
  saved.taskToolPlan = saved.taskToolPlan === true;
  saved.taskToolTimeline = saved.taskToolTimeline === true;
  saved.taskToolLiving = saved.taskToolLiving === true;
  saved.taskToolCopilot = saved.taskToolCopilot === true;
  saved.taskToolCombat = saved.taskToolCombat === true;
  for(const key of ['taskToolStudio','taskPrefixStudio','taskPrefixWorkshop','taskPrefixRecall'] as const){
    saved[key]=saved[key]===true;
  }
  if (Object.hasOwn(saved, 'taskPrePrompt')) {
    if (saved.taskPrePrompt == null) delete saved.taskPrePrompt;
    else saved.taskPrePrompt = normalizeTaskPrePrompt(saved.taskPrePrompt);
  }
  saved.mindSource = normalizeMindSource(saved.mindSource);
  saved.mindReuseNative = saved.mindReuseNative !== false;
  saved.mindNativeHints = normalizeMindNativeHints(saved.mindNativeHints);
  saved.livingMode = normalizeLivingMode(saved.livingMode);
  saved.autoHideKeepFloors = normalizeAutoHideKeepFloors(saved.autoHideKeepFloors);
  saved.loreVariantRouting = saved.loreVariantRouting !== false;
  return saved as StSettings;
}

/** Settings saved by earlier versions under other names. */
export function migrateSettings(s: Record<string, unknown>): void {
  // 1.30: the scene tracker (Horae) settings are the engine's generic tracker settings
  if ('followHoraeTime' in s) { if (!('followTrackerTime' in s)) s.followTrackerTime = s.followHoraeTime; delete s.followHoraeTime; }
  if ('horaeWaitMs' in s) { if (!('trackerWaitMs' in s)) s.trackerWaitMs = s.horaeWaitMs; delete s.horaeWaitMs; }
}
