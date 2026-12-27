// Two-stage Novel -> Deep Mother World Pack extraction and Schema 2.0.0 synthesis.
// Stage A accumulates bounded, deduplicated character/org/relation/system/rule clues alongside passage reading (0 extra calls).
// Stage B synthesizes full entities, aspects (nature/mind/combat_style/abilities/setting/fighting), relations,
// initial_state facts (members/leader/org_scale/territory), combat graph, and sandbox.hints with strict lint guardrails.
import {bookUnit, readObject} from './work-policy';
import {
  ABILITY_PARTS,
  ADDRESS_USES,
  PERCEIVE_KINDS,
  cleanAddress,
  isGenericOrShortAlias,
  isUnsafePackAlias,
  normalizeName,
  pairKey,
  sha256,
  validatePackText,
  type Ability,
  type AbilityPart,
  type AddressForm,
  type AddressUse,
  type Aspects,
  type CombatLink,
  type CombatNode,
  type CombatStyleVersion,
  type Fighting,
  type MindProfile,
  type NatureVersion,
  type PackEntity,
  type PackPredicate,
  type PackRelation,
  type PerceiveKind,
  type RelationView,
  type SettingLink,
} from '../../core';
import { encodeWorld, type Draft, type World } from './world-draft';

const MAX_CUE_LIST = 12;
const MAX_SOURCE_REFS = 8;
const INJECTION_RE = /\{\{|\[CANON[ _]ENGINE/i;
const SAFE_ID_RE = /^[a-z][a-z0-9_.-]*$/;
const TEMPORAL_CLAIM_RE = /\b(is dead|died|was killed|currently|has become|now leads|imprisoned)\b|已死|死亡|已经|现在是|目前|成为了|被杀/i;

export interface NovelCharacterDossier {
  name: string;
  aliases: string[];
  roles: string[];
  personality: string[];
  habits: string[];
  mindCues: string[];
  speechCues: string[];
  abilities: string[];
  combatCues: string[];
  mentions: number;
  sourceRefs: string[];
}

export interface NovelOrgDossier {
  name: string;
  aliases: string[];
  summaries: string[];
  scales: string[];
  territories: string[];
  leaders: string[];
  members: string[];
  doctrines: string[];
  mentions: number;
  sourceRefs: string[];
}

export interface NovelRelationDossier {
  a: string;
  b: string;
  bonds: string[];
  aSeesB: string[];
  bSeesA: string[];
  aCallsB: string[];
  bCallsA: string[];
  together: string[];
  mentions: number;
  sourceRefs: string[];
}

export interface NovelSystemDossier {
  name: string;
  kind: 'concept' | 'rule' | 'ability';
  gists: string[];
  details: string[];
  limits: string[];
  counters: string[];
  holders: string[];
  mentions: number;
  sourceRefs: string[];
}

export interface NovelRuleDossier {
  title: string;
  kind: 'rule' | 'secret';
  texts: string[];
  knowers: string[];
  mentions: number;
  sourceRefs: string[];
}

export interface NovelDossier {
  version: 1;
  characters: Record<string, NovelCharacterDossier>;
  orgs: Record<string, NovelOrgDossier>;
  relations: Record<string, NovelRelationDossier>;
  systems: Record<string, NovelSystemDossier>;
  rules: Record<string, NovelRuleDossier>;
  synthesizedAt?: number;
  synthesizedPassages?: number;
  synthesizedInput?: string;
}

export interface ParsedDossierBatch {
  characters: Array<{
    name: string;
    aliases: string[];
    roles: string[];
    personality: string[];
    habits: string[];
    mindCues: string[];
    speechCues: string[];
    abilities: string[];
    combatCues: string[];
  }>;
  orgs: Array<{
    name: string;
    aliases: string[];
    summaries: string[];
    scales: string[];
    territories: string[];
    leaders: string[];
    members: string[];
    doctrines: string[];
  }>;
  relations: Array<{
    a: string;
    b: string;
    bonds: string[];
    aSeesB: string[];
    bSeesA: string[];
    aCallsB: string[];
    bCallsA: string[];
    together: string[];
  }>;
  systems: Array<{
    name: string;
    kind: 'concept' | 'rule' | 'ability';
    gists: string[];
    details: string[];
    limits: string[];
    counters: string[];
    holders: string[];
  }>;
  rules: Array<{
    title: string;
    kind: 'rule' | 'secret';
    texts: string[];
    knowers: string[];
  }>;
  itemCount: number;
}

export interface RawCharacterSynthesis {
  name: string;
  static_description?: string;
  aliases?: string[];
  nature?: {
    habits?: string;
    uses?: string;
    others?: string;
    limits?: string;
    perceives?: { kinds?: string[]; how?: string };
  };
  mind?: {
    deliberation?: string;
    sharpness?: string;
    approach?: string;
    thinks_hard_about?: string;
    pushed?: string;
    notices?: string;
    blind?: string;
    speaks?: string;
  };
  combat_style?: {
    start?: string;
    force?: string;
    response?: string;
    limit?: string;
    stop?: string;
  };
  abilities?: Array<{
    name?: string;
    gist?: string;
    text?: string;
    parts?: Array<{ part?: string; text?: string }>;
  }>;
  source_refs?: string[];
}

export interface RawOrgSynthesis {
  name: string;
  static_description?: string;
  aliases?: string[];
  members?: string[];
  leader?: string;
  org_scale?: string;
  territory?: string;
  fighting?: { gist?: string; text?: string };
  source_refs?: string[];
}

export interface RawRelationSynthesis {
  a: string;
  b: string;
  bond?: string;
  together?: string;
  views?: Array<{
    who?: string;
    sees?: string;
    address?: Array<{ term?: string; use?: string; when?: string }>;
  }>;
  source_refs?: string[];
}

export interface RawCombatSynthesis {
  has_combat?: boolean;
  basis?: string;
  nodes?: Array<{
    id?: string;
    kind?: string;
    name?: string;
    gist?: string;
    text?: string;
    parts?: Array<{ part?: string; text?: string }>;
    source_refs?: string[];
  }>;
  links?: Array<{
    from?: string;
    to?: string;
    label?: string;
  }>;
  entity_links?: Array<{
    entity?: string;
    node?: string;
    label?: string;
  }>;
}

export interface RawRuleSynthesis {
  title: string;
  kind?: 'rule' | 'secret';
  text: string;
  keys?: string[];
  knowers?: string[];
  source_refs?: string[];
}

export interface RawNovelSynthesisPayload {
  characters?: RawCharacterSynthesis[];
  orgs?: RawOrgSynthesis[];
  relations?: RawRelationSynthesis[];
  combat?: RawCombatSynthesis | null;
  rules?: RawRuleSynthesis[];
}

export interface NovelSynthesisResult {
  charactersUpdated: number;
  orgsUpdated: number;
  relationsWritten: number;
  combatEnabled: boolean;
  combatNodesWritten: number;
  hintsWritten: number;
  warnings: number;
}

export interface DossierStats {
  characters: number;
  orgs: number;
  relations: number;
  systems: number;
  rules: number;
  total: number;
  synthesizedAt?: number;
  synthesizedPassages?: number;
}

export interface DeepPackStats {
  people: number;
  profiledPeople: number;
  orgs: number;
  relations: number;
  combatNodes: number;
  hints: number;
  hasDeepContent: boolean;
}

export type SynthesisStage = 'characters'|'orgs'|'relations'|'combat';
export type SynthesisAsk = (messages: Array<{ role: string; content: string }>,stage:SynthesisStage,step:string) => Promise<string>;
export type SynthesisProgress = (stage: string, done: number, total: number) => void;
export interface SynthesizeNovelOptions {
  onCheckpoint?: (step:string) => Promise<void>;
  onBatch?: (stage:SynthesisStage,index:number,total:number)=>void;
  hold?: {readonly paused:boolean;wait(signal:AbortSignal):Promise<void>};
  onReuse?: () => void;
  maxRetries?: number;
  retryDelayMs?: (attempt: number) => number;
}

export const DEEP_EXTRACT_PROMPT_ADDON =
  '\n另外，在同一个 JSON 对象中可附带可选字段 "dossier"，同步记录本段正文中实际出现且有原文依据的世界设定线索（本段没有的类别可省略或留空数组，严禁编造或跨段脑补）：' +
  '{"dossier":{"characters":[{"name":"姓名","aliases":["别名或外号"],"roles":["身份定位"],"personality":["性格表现"],"habits":["日常常态或生理/能力特征"],"mindCues":["思考或决策习惯"],"speechCues":["说话口癖或风格"],"abilities":["能力/技能/招式"],"combatCues":["对抗或战斗倾向"]}],' +
  '"orgs":[{"name":"组织或势力名","aliases":["简称"],"summaries":["性质与宗旨"],"scales":["人数/规模体量"],"territories":["驻地或领地"],"leaders":["首领"],"members":["提及的成员"],"doctrines":["行事或战略战斗风格"]}],' +
  '"relations":[{"a":"人物甲","b":"人物乙","bond":"关系短语","aSeesB":"甲如何看待与对待乙","bSeesA":"乙如何看待与对待甲","aCallsB":["甲对乙的非全名称呼"],"bCallsA":["乙对甲的非全名称呼"],"together":"相处特点或敏感点"}],' +
  '"systems":[{"name":"能力/力量/对抗/战略体系或规则名","kind":"concept|rule|ability","gist":"一句话核心","detail":"机制与效果","limits":["限制或代价"],"counters":["克制或弱点"],"holders":["持有者或所属组织"]}],' +
  '"rules":[{"title":"世界法则或隐秘标题","kind":"rule|secret","text":"具体设定内容","knowers":["知情人物"]}]}}。' +
  '所有字段不可包含 {{ 或 [CANON ENGINE。';

export function emptyNovelDossier(): NovelDossier {
  return {
    version: 1,
    characters: {},
    orgs: {},
    relations: {},
    systems: {},
    rules: {},
  };
}

function cleanCue(value: unknown, maxLen = 220): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (!trimmed || trimmed.length > maxLen || INJECTION_RE.test(trimmed)) return '';
  return trimmed;
}

function cleanCueList(value: unknown, maxItems = MAX_CUE_LIST, maxLen = 200): string[] {
  const raw = typeof value === 'string' ? [value] : Array.isArray(value) ? value : [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (out.length >= maxItems) break;
    const text = cleanCue(item, maxLen);
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out;
}

function pushBounded(target: string[], incoming: readonly string[], limit: number): void {
  const seen = new Set(target.map((x) => x.toLowerCase()));
  for (const item of incoming) {
    if (target.length >= limit) break;
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    target.push(trimmed);
  }
}

export function parseRawDossier(raw: unknown): ParsedDossierBatch {
  const empty: ParsedDossierBatch = {
    characters: [],
    orgs: [],
    relations: [],
    systems: [],
    rules: [],
    itemCount: 0,
  };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return empty;
  const obj = raw as Record<string, unknown>;

  if (Array.isArray(obj.characters)) {
    for (const item of obj.characters.slice(0, 24)) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const r = item as Record<string, unknown>;
      const name = cleanCue(r.name, 80);
      if (!name || !normalizeName(name)) continue;
      const entry = {
        name,
        aliases: cleanCueList(r.aliases, 8, 60),
        roles: cleanCueList(r.roles, 8, 120),
        personality: cleanCueList(r.personality, 8, 160),
        habits: cleanCueList(r.habits, 8, 180),
        mindCues: cleanCueList(r.mindCues ?? r.mind_cues, 8, 180),
        speechCues: cleanCueList(r.speechCues ?? r.speech_cues, 8, 160),
        abilities: cleanCueList(r.abilities, 8, 200),
        combatCues: cleanCueList(r.combatCues ?? r.combat_cues, 8, 200),
      };
      empty.characters.push(entry);
      empty.itemCount++;
    }
  }

  if (Array.isArray(obj.orgs)) {
    for (const item of obj.orgs.slice(0, 20)) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const r = item as Record<string, unknown>;
      const name = cleanCue(r.name, 80);
      if (!name || !normalizeName(name)) continue;
      const entry = {
        name,
        aliases: cleanCueList(r.aliases, 8, 60),
        summaries: cleanCueList(r.summaries ?? r.summary, 6, 220),
        scales: cleanCueList(r.scales ?? r.scale, 6, 120),
        territories: cleanCueList(r.territories ?? r.territory, 8, 120),
        leaders: cleanCueList(r.leaders ?? r.leader, 6, 80),
        members: cleanCueList(r.members, 12, 80),
        doctrines: cleanCueList(r.doctrines ?? r.doctrine, 6, 220),
      };
      empty.orgs.push(entry);
      empty.itemCount++;
    }
  }

  if (Array.isArray(obj.relations)) {
    for (const item of obj.relations.slice(0, 24)) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const r = item as Record<string, unknown>;
      const a = cleanCue(r.a, 80);
      const b = cleanCue(r.b, 80);
      const na = normalizeName(a);
      const nb = normalizeName(b);
      if (!a || !b || !na || !nb || na === nb) continue;
      const bonds = cleanCueList(r.bonds ?? r.bond, 6, 120);
      const aSeesB = cleanCueList(r.aSeesB ?? r.a_sees_b, 6, 200);
      const bSeesA = cleanCueList(r.bSeesA ?? r.b_sees_a, 6, 200);
      const aCallsB = cleanCueList(r.aCallsB ?? r.a_calls_b, 6, 40);
      const bCallsA = cleanCueList(r.bCallsA ?? r.b_calls_a, 6, 40);
      const together = cleanCueList(r.together, 6, 200);
      if (!bonds.length && !aSeesB.length && !bSeesA.length && !aCallsB.length && !bCallsA.length && !together.length) {
        continue;
      }
      empty.relations.push({ a, b, bonds, aSeesB, bSeesA, aCallsB, bCallsA, together });
      empty.itemCount++;
    }
  }

  if (Array.isArray(obj.systems)) {
    for (const item of obj.systems.slice(0, 20)) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const r = item as Record<string, unknown>;
      const name = cleanCue(r.name, 80);
      if (!name || !normalizeName(name)) continue;
      const rawKind = typeof r.kind === 'string' ? r.kind.trim().toLowerCase() : 'concept';
      const kind: 'concept' | 'rule' | 'ability' =
        rawKind === 'rule' || rawKind === 'ability' ? rawKind : 'concept';
      const gists = cleanCueList(r.gists ?? r.gist, 6, 200);
      const details = cleanCueList(r.details ?? r.detail, 8, 280);
      const limits = cleanCueList(r.limits ?? r.limit, 8, 200);
      const counters = cleanCueList(r.counters ?? r.counter, 8, 200);
      const holders = cleanCueList(r.holders ?? r.holder, 10, 80);
      empty.systems.push({ name, kind, gists, details, limits, counters, holders });
      empty.itemCount++;
    }
  }

  if (Array.isArray(obj.rules)) {
    for (const item of obj.rules.slice(0, 20)) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const r = item as Record<string, unknown>;
      const title = cleanCue(r.title, 100);
      if (!title || !normalizeName(title)) continue;
      const texts = cleanCueList(r.texts ?? r.text, 6, 360);
      if (!texts.length) continue;
      const kind: 'rule' | 'secret' = r.kind === 'secret' ? 'secret' : 'rule';
      const knowers = cleanCueList(r.knowers, 10, 80);
      empty.rules.push({ title, kind, texts, knowers });
      empty.itemCount++;
    }
  }

  return empty;
}

export function mergeParsedDossier(
  current: NovelDossier | undefined,
  parsed: ParsedDossierBatch,
  sourceRefs: readonly string[],
): NovelDossier {
  const dossier: NovelDossier = current
    ? {
        version: 1,
        characters: { ...current.characters },
        orgs: { ...current.orgs },
        relations: { ...current.relations },
        systems: { ...current.systems },
        rules: { ...current.rules },
        ...(current.synthesizedAt !== undefined ? { synthesizedAt: current.synthesizedAt } : {}),
        ...(current.synthesizedPassages !== undefined ? { synthesizedPassages: current.synthesizedPassages } : {}),
        ...(current.synthesizedInput ? {synthesizedInput:current.synthesizedInput}:{}),
      }
    : emptyNovelDossier();

  const refs = sourceRefs.filter(Boolean).slice(0, MAX_SOURCE_REFS);

  for (const c of parsed.characters) {
    const key = normalizeName(c.name);
    if (!key) continue;
    const prev = dossier.characters[key];
    const next: NovelCharacterDossier = prev
      ? {
          ...prev,
          aliases: [...prev.aliases],
          roles: [...prev.roles],
          personality: [...prev.personality],
          habits: [...prev.habits],
          mindCues: [...prev.mindCues],
          speechCues: [...prev.speechCues],
          abilities: [...prev.abilities],
          combatCues: [...prev.combatCues],
          sourceRefs: [...prev.sourceRefs],
          mentions: prev.mentions + 1,
        }
      : {
          name: c.name,
          aliases: [],
          roles: [],
          personality: [],
          habits: [],
          mindCues: [],
          speechCues: [],
          abilities: [],
          combatCues: [],
          mentions: 1,
          sourceRefs: [],
        };
    pushBounded(next.aliases, c.aliases, MAX_CUE_LIST);
    pushBounded(next.roles, c.roles, MAX_CUE_LIST);
    pushBounded(next.personality, c.personality, MAX_CUE_LIST);
    pushBounded(next.habits, c.habits, MAX_CUE_LIST);
    pushBounded(next.mindCues, c.mindCues, MAX_CUE_LIST);
    pushBounded(next.speechCues, c.speechCues, MAX_CUE_LIST);
    pushBounded(next.abilities, c.abilities, MAX_CUE_LIST);
    pushBounded(next.combatCues, c.combatCues, MAX_CUE_LIST);
    pushBounded(next.sourceRefs, refs, MAX_SOURCE_REFS);
    dossier.characters[key] = next;
  }

  for (const o of parsed.orgs) {
    const key = normalizeName(o.name);
    if (!key) continue;
    const prev = dossier.orgs[key];
    const next: NovelOrgDossier = prev
      ? {
          ...prev,
          aliases: [...prev.aliases],
          summaries: [...prev.summaries],
          scales: [...prev.scales],
          territories: [...prev.territories],
          leaders: [...prev.leaders],
          members: [...prev.members],
          doctrines: [...prev.doctrines],
          sourceRefs: [...prev.sourceRefs],
          mentions: prev.mentions + 1,
        }
      : {
          name: o.name,
          aliases: [],
          summaries: [],
          scales: [],
          territories: [],
          leaders: [],
          members: [],
          doctrines: [],
          mentions: 1,
          sourceRefs: [],
        };
    pushBounded(next.aliases, o.aliases, MAX_CUE_LIST);
    pushBounded(next.summaries, o.summaries, MAX_CUE_LIST);
    pushBounded(next.scales, o.scales, MAX_CUE_LIST);
    pushBounded(next.territories, o.territories, MAX_CUE_LIST);
    pushBounded(next.leaders, o.leaders, MAX_CUE_LIST);
    pushBounded(next.members, o.members, MAX_CUE_LIST);
    pushBounded(next.doctrines, o.doctrines, MAX_CUE_LIST);
    pushBounded(next.sourceRefs, refs, MAX_SOURCE_REFS);
    dossier.orgs[key] = next;
  }

  for (const rel of parsed.relations) {
    const na = normalizeName(rel.a);
    const nb = normalizeName(rel.b);
    if (!na || !nb || na === nb) continue;
    const swapped = na > nb;
    const first = swapped ? rel.b : rel.a;
    const second = swapped ? rel.a : rel.b;
    const key = swapped ? `${nb}|${na}` : `${na}|${nb}`;
    const prev = dossier.relations[key];
    const next: NovelRelationDossier = prev
      ? {
          ...prev,
          bonds: [...prev.bonds],
          aSeesB: [...prev.aSeesB],
          bSeesA: [...prev.bSeesA],
          aCallsB: [...prev.aCallsB],
          bCallsA: [...prev.bCallsA],
          together: [...prev.together],
          sourceRefs: [...prev.sourceRefs],
          mentions: prev.mentions + 1,
        }
      : {
          a: first,
          b: second,
          bonds: [],
          aSeesB: [],
          bSeesA: [],
          aCallsB: [],
          bCallsA: [],
          together: [],
          mentions: 1,
          sourceRefs: [],
        };
    pushBounded(next.bonds, rel.bonds, MAX_CUE_LIST);
    pushBounded(next.aSeesB, swapped ? rel.bSeesA : rel.aSeesB, MAX_CUE_LIST);
    pushBounded(next.bSeesA, swapped ? rel.aSeesB : rel.bSeesA, MAX_CUE_LIST);
    pushBounded(next.aCallsB, swapped ? rel.bCallsA : rel.aCallsB, MAX_CUE_LIST);
    pushBounded(next.bCallsA, swapped ? rel.aCallsB : rel.bCallsA, MAX_CUE_LIST);
    pushBounded(next.together, rel.together, MAX_CUE_LIST);
    pushBounded(next.sourceRefs, refs, MAX_SOURCE_REFS);
    dossier.relations[key] = next;
  }

  for (const s of parsed.systems) {
    const key = normalizeName(s.name);
    if (!key) continue;
    const prev = dossier.systems[key];
    const next: NovelSystemDossier = prev
      ? {
          ...prev,
          gists: [...prev.gists],
          details: [...prev.details],
          limits: [...prev.limits],
          counters: [...prev.counters],
          holders: [...prev.holders],
          sourceRefs: [...prev.sourceRefs],
          mentions: prev.mentions + 1,
        }
      : {
          name: s.name,
          kind: s.kind,
          gists: [],
          details: [],
          limits: [],
          counters: [],
          holders: [],
          mentions: 1,
          sourceRefs: [],
        };
    pushBounded(next.gists, s.gists, MAX_CUE_LIST);
    pushBounded(next.details, s.details, MAX_CUE_LIST);
    pushBounded(next.limits, s.limits, MAX_CUE_LIST);
    pushBounded(next.counters, s.counters, MAX_CUE_LIST);
    pushBounded(next.holders, s.holders, MAX_CUE_LIST);
    pushBounded(next.sourceRefs, refs, MAX_SOURCE_REFS);
    dossier.systems[key] = next;
  }

  for (const r of parsed.rules) {
    const key = normalizeName(r.title);
    if (!key) continue;
    const prev = dossier.rules[key];
    const next: NovelRuleDossier = prev
      ? {
          ...prev,
          texts: [...prev.texts],
          knowers: [...prev.knowers],
          sourceRefs: [...prev.sourceRefs],
          mentions: prev.mentions + 1,
        }
      : {
          title: r.title,
          kind: r.kind,
          texts: [],
          knowers: [],
          mentions: 1,
          sourceRefs: [],
        };
    pushBounded(next.texts, r.texts, MAX_CUE_LIST);
    pushBounded(next.knowers, r.knowers, MAX_CUE_LIST);
    pushBounded(next.sourceRefs, refs, MAX_SOURCE_REFS);
    dossier.rules[key] = next;
  }

  return dossier;
}

export function dossierStats(dossier: NovelDossier | undefined): DossierStats {
  if (!dossier) {
    return { characters: 0, orgs: 0, relations: 0, systems: 0, rules: 0, total: 0 };
  }
  const characters = Object.keys(dossier.characters || {}).length;
  const orgs = Object.keys(dossier.orgs || {}).length;
  const relations = Object.keys(dossier.relations || {}).length;
  const systems = Object.keys(dossier.systems || {}).length;
  const rules = Object.keys(dossier.rules || {}).length;
  return {
    characters,
    orgs,
    relations,
    systems,
    rules,
    total: characters + orgs + relations + systems + rules,
    synthesizedAt: dossier.synthesizedAt,
    synthesizedPassages: dossier.synthesizedPassages,
  };
}

function dossierKey(data:NovelDossier){
  return sha256(JSON.stringify([data.characters,data.orgs,data.relations,data.systems,data.rules]));
}
export function hasUnsynthesizedDossier(d: Draft): boolean {
  const stats = dossierStats(d.dossier);
  if (stats.total === 0) return false;
  if (!d.dossier?.synthesizedAt) return true;
  if(d.dossier.synthesizedInput)return d.dossier.synthesizedInput!==dossierKey(d.dossier);
  const donePassages = d.passages.filter((p) => p.status === 'done').length;
  return donePassages > (d.dossier.synthesizedPassages ?? 0);
}

export function deepPackStats(world: World): DeepPackStats {
  const peopleEnts = world.entities.filter((e) => e.kind === 'person');
  const profiledPeople = peopleEnts.filter((e) => Boolean(e.aspects?.nature?.length || e.aspects?.mind)).length;
  const orgs = world.entities.filter((e) => e.kind === 'organization').length;
  const relations = world.relations?.length || 0;
  const combatNodes = world.combat?.none === undefined ? (world.combat?.nodes?.length || 0) : 0;
  const hints = world.sandbox?.hints?.length || 0;
  const hasDeepContent = profiledPeople > 0 || orgs > 0 || relations > 0 || combatNodes > 0 || hints > 0;
  return {
    people: peopleEnts.length,
    profiledPeople,
    orgs,
    relations,
    combatNodes,
    hints,
    hasDeepContent,
  };
}

// ---- Stage B: prompt builders ------------------------------------------------------------------

function parseJsonObject(raw: string): Record<string, unknown> {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const data = readObject(cleaned,'模型未返回完整的合成 JSON。');
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('模型未返回有效的 JSON 对象。');
  }
  return data as Record<string, unknown>;
}

export function characterSynthesisMessages(
  batch: readonly NovelCharacterDossier[],
  worldTitle: string,
  hasCombatCues: boolean,
): Array<{ role: string; content: string }> {
  const combatSchema = hasCombatCues
    ? ',"combat_style":{"start":"何时主动出手","force":"下手轻重与底线","response":"遇袭应对","limit":"豁命底线","stop":"何时收手"},"abilities":[{"name":"能力名","gist":"一句话战斗作用","text":"完整说明","parts":[{"part":"effect","text":"实际效果"},{"part":"conditions|cost|limits|counters|principle","text":"对应补充"}]}]'
    : '';
  return [
    {
      role: 'system',
      content:
        '你是小说母世界包整理助手。根据多段正文累计的角色线索，去重整合出干净、静态、可复用的 Schema 2.0.0 角色档案。' +
        '只输出 JSON 对象：{"characters":[{"name":"原名","static_description":"静态人物身份与基调（不含目前/现在是/已经/已死等时态词）","aliases":["不含全名或泛称的明确别名"],' +
        '"nature":{"habits":"日常习惯与身体常态","uses":"日常如何运用自身特长或能力","others":"他人眼中常见的表现","limits":"日常局限","perceives":{"kinds":["thoughts|memories|emotions|hidden|whereabouts|lies|past"],"how":"感知条件"}},' +
        '"mind":{"deliberation":"rarely|situational|habitual","sharpness":"plain|sharp|exceptional","approach":"处理问题的典型思路","thinks_hard_about":"最费心思的事","pushed":"受压时的反应","notices":"敏锐注意的事","blind":"思维盲区","speaks":"表达方式"}' +
        combatSchema +
        '}]}。' +
        (hasCombatCues ? '若角色没有明确超凡或战斗能力，abilities 可留空数组，combat_style 仍可按性格填写或用“照常人”。' : '本作品为非战斗向日常/情感题材，严禁输出 combat_style 或 abilities。') +
        '只依据线索整理，不编造新设定；不使用 {{ 或 [CANON ENGINE。',
    },
    {
      role: 'user',
      content: JSON.stringify({ world: worldTitle, characters: batch }),
    },
  ];
}

export function orgSynthesisMessages(
  batch: readonly NovelOrgDossier[],
  knownPeople: readonly string[],
  worldTitle: string,
  hasCombatCues: boolean,
): Array<{ role: string; content: string }> {
  const fightingSchema = hasCombatCues ? ',"fighting":{"gist":"一句话战略或战斗定位","text":"该势力在冲突中的组织打法与战力特征"}' : '';
  return [
    {
      role: 'system',
      content:
        '你是小说母世界包整理助手。根据多段正文累计的组织势力线索，去重整合组织实体档案与初始格局。' +
        '只输出 JSON 对象：{"orgs":[{"name":"组织名","static_description":"组织定位、性质与宗旨（静态描述，不含目前/现在是/已经等时态词）","aliases":["明确简称"],' +
        '"members":["仅填写已知人物列表中属于该组织的姓名"],"leader":"首领姓名（须在已知人物列表中，不明则留空）","org_scale":"规模体量概括（如数百人/跨国巨头）","territory":"主要领地或据点"' +
        fightingSchema +
        '}]}。' +
        (hasCombatCues ? '' : '本作品无对抗战斗体系，严禁输出 fighting。') +
        '只依据线索整理，不编造新设定；不使用 {{ 或 [CANON ENGINE。',
    },
    {
      role: 'user',
      content: JSON.stringify({ world: worldTitle, knownPeople: knownPeople.slice(0, 120), orgs: batch }),
    },
  ];
}

export function relationSynthesisMessages(
  batch: readonly NovelRelationDossier[],
  worldTitle: string,
): Array<{ role: string; content: string }> {
  return [
    {
      role: 'system',
      content:
        '你是小说母世界包整理助手。根据多段正文累计的人际关系线索，为每对人物整合初始阶段关系网与双向称谓。' +
        '只输出 JSON 对象：{"relations":[{"a":"人物甲姓名","b":"人物乙姓名","bond":"简短关系定义","together":"相处方式与雷区","views":[{"who":"人物甲姓名","sees":"甲如何看待与对待乙","address":[{"term":"非全名的特定称呼（不含括号或解释）","use":"always|usually|sometimes","when":"sometimes时说明场合"}]},{"who":"人物乙姓名","sees":"乙如何看待与对待甲","address":[]}]}]}。' +
        '注意：普通直呼对方全名不要放进 address；多种称呼并存时不可用 always，改用 usually/sometimes。只依据线索整理，不使用 {{ 或 [CANON ENGINE。',
    },
    {
      role: 'user',
      content: JSON.stringify({ world: worldTitle, relations: batch }),
    },
  ];
}

export function combatSynthesisMessages(
  systems: readonly NovelSystemDossier[],
  charSummaries: ReadonlyArray<{ name: string; abilities: string[]; combatCues: string[] }>,
  orgSummaries: ReadonlyArray<{ name: string; doctrines: string[] }>,
  worldTitle: string,
): Array<{ role: string; content: string }> {
  return [
    {
      role: 'system',
      content:
        '你是小说母世界包整理助手。根据累计的能力、法则与战斗/战略线索，整合该世界的对抗与能力底层图谱。' +
        '若线索实际上不包含值得裁定的战斗/超凡/战略对抗规则，请返回 {"has_combat":false}。' +
        '若包含，返回 JSON 对象：{"has_combat":true,"basis":"一句话概括世界默认对抗与物理/力量基准",' +
        '"nodes":[{"kind":"concept|rule|ability","name":"体系或规则名","gist":"一句话核心","text":"详细规则或效果","parts":[{"part":"effect","text":"kind为ability时必填效果"}]}],' +
        '"links":[{"from":"源节点名","to":"目标节点名","label":"属于|依赖|克制|派生等关系"}],' +
        '"entity_links":[{"entity":"角色或组织名","node":"对应节点名","label":"持有|所属流派|受制于等"}]}。' +
        'nodes 只允许 concept、rule、ability 三类（绝不生成 danger 或 precedent）。不使用 {{ 或 [CANON ENGINE。',
    },
    {
      role: 'user',
      content: JSON.stringify({
        world: worldTitle,
        systems: systems.slice(0, 30),
        characters: charSummaries.slice(0, 40),
        orgs: orgSummaries.slice(0, 30),
      }),
    },
  ];
}

// ---- Stage B: sanitization & atomic commit -----------------------------------------------------

function sanitizeStaticDescription(raw: string | undefined, fallback: string): string {
  const cleaned = cleanCue(raw, 600);
  if (!cleaned) return fallback;
  const neutralized = cleaned
    .replace(/目前/g, '长期')
    .replace(/现在是/g, '身为')
    .replace(/已经/g, '素来')
    .replace(/成为了/g, '担任')
    .replace(/已死|死亡|被杀/g, '经历生死变故')
    .replace(/\bcurrently\b/gi, 'regularly')
    .replace(/\bnow leads\b/gi, 'leads')
    .replace(/\bhas become\b/gi, 'is')
    .replace(/\b(is dead|died|was killed|imprisoned)\b/gi, 'fated');
  if (TEMPORAL_CLAIM_RE.test(neutralized)) return fallback;
  return neutralized.trim() || fallback;
}

function deterministicId(prefix: 'person' | 'org' | 'ab' | 'cn', seed: string, taken: Set<string>): string {
  const baseHash = sha256(seed).slice(0, 10);
  let candidate = `${prefix}_${baseHash}`;
  let salt = 1;
  while (taken.has(candidate) || !SAFE_ID_RE.test(candidate)) {
    candidate = `${prefix}_${sha256(`${seed}#${salt}`).slice(0, 10)}`;
    salt++;
  }
  taken.add(candidate);
  return candidate;
}

function buildEntityResolver(entities: readonly PackEntity[]): {
  findByName: (name: string, kind?: PackEntity['kind']) => PackEntity | undefined;
} {
  return {
    findByName(name: string, kind?: PackEntity['kind']): PackEntity | undefined {
      const target = normalizeName(name);
      if (!target) return undefined;
      // 1. Exact primary name match (preferred)
      const byName = entities.find(
        (e) => (!kind || e.kind === kind) && normalizeName(e.name) === target,
      );
      if (byName) return byName;
      // 2. Unique alias match
      const byAlias = entities.filter(
        (e) => (!kind || e.kind === kind) && e.aliases.some((a) => normalizeName(a) === target),
      );
      if (byAlias.length === 1) return byAlias[0];
      return undefined;
    },
  };
}

function cleanSourceRefs(refs: readonly string[] | undefined, validSources: Set<string>): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const r of refs || []) {
    if (typeof r !== 'string' || !validSources.has(r) || seen.has(r)) continue;
    seen.add(r);
    out.push(r);
  }
  return out.length ? out : ['author'];
}

function sanitizeAbilityParts(
  rawParts: ReadonlyArray<{ part?: string; text?: string }> | undefined,
  fallbackEffect: string,
): Array<{ part: AbilityPart; text: string }> {
  const allowed = new Set<string>(ABILITY_PARTS);
  const out: Array<{ part: AbilityPart; text: string }> = [];
  const seen = new Set<AbilityPart>();
  for (const item of rawParts || []) {
    if (!item || typeof item !== 'object') continue;
    const part = typeof item.part === 'string' ? item.part.trim() : '';
    const text = cleanCue(item.text, 400);
    if (!allowed.has(part) || !text) continue;
    const typedPart = part as AbilityPart;
    if (seen.has(typedPart)) continue;
    seen.add(typedPart);
    out.push({ part: typedPart, text });
  }
  if (!seen.has('effect')) {
    out.unshift({ part: 'effect', text: fallbackEffect });
  }
  return out;
}

function sanitizeNature(raw: RawCharacterSynthesis['nature']): NatureVersion[] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const habits = cleanCue(raw.habits, 400);
  const uses = cleanCue(raw.uses, 400);
  const others = cleanCue(raw.others, 400);
  const limits = cleanCue(raw.limits, 400);
  const validKinds: PerceiveKind[] = [];
  if (raw.perceives && Array.isArray(raw.perceives.kinds)) {
    const allowed = new Set<string>(PERCEIVE_KINDS);
    const seen = new Set<string>();
    for (const k of raw.perceives.kinds) {
      if (typeof k !== 'string' || !allowed.has(k) || seen.has(k)) continue;
      seen.add(k);
      validKinds.push(k as PerceiveKind);
    }
  }
  const how = raw.perceives ? cleanCue(raw.perceives.how, 240) : '';
  if (!habits && !uses && !others && !limits && !validKinds.length) return undefined;
  const entry: NatureVersion = {
    from_event: null,
    habits,
    uses,
    others,
    limits,
    ...(validKinds.length ? { perceives: { kinds: validKinds, ...(how ? { how } : {}) } } : {}),
  };
  return [entry];
}

function sanitizeMind(raw: RawCharacterSynthesis['mind']): MindProfile | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const approach = cleanCue(raw.approach, 400);
  if (!approach) return undefined;
  const rawDelib = typeof raw.deliberation === 'string' ? raw.deliberation.trim().toLowerCase() : '';
  const deliberation: MindProfile['deliberation'] =
    rawDelib === 'rarely' || rawDelib === 'habitual' ? rawDelib : 'situational';
  const rawSharp = typeof raw.sharpness === 'string' ? raw.sharpness.trim().toLowerCase() : '';
  const sharpness: MindProfile['sharpness'] =
    rawSharp === 'sharp' || rawSharp === 'exceptional' ? rawSharp : 'plain';
  const thinks_hard_about = cleanCue(raw.thinks_hard_about, 300);
  const pushed = cleanCue(raw.pushed, 300);
  const notices = cleanCue(raw.notices, 300);
  const blind = cleanCue(raw.blind, 300);
  const speaks = cleanCue(raw.speaks, 300);
  return {
    deliberation,
    sharpness,
    approach,
    ...(thinks_hard_about ? { thinks_hard_about } : {}),
    ...(pushed ? { pushed } : {}),
    ...(notices ? { notices } : {}),
    ...(blind ? { blind } : {}),
    ...(speaks ? { speaks } : {}),
  };
}

function sanitizeCombatStyle(raw: RawCharacterSynthesis['combat_style']): CombatStyleVersion[] | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const start = cleanCue(raw.start, 300);
  const force = cleanCue(raw.force, 300);
  const response = cleanCue(raw.response, 300);
  const limit = cleanCue(raw.limit, 300);
  const stop = cleanCue(raw.stop, 300);
  if (!start && !force && !response && !limit && !stop) return undefined;
  return [{
    from_event: null,
    start: start || '照常人',
    force: force || '照常人',
    response: response || '照常人',
    limit: limit || '照常人',
    stop: stop || '照常人',
  }];
}

function sanitizeEntityAliases(entities: PackEntity[]): void {
  const primaryOwners = new Map<string, Set<string>>();
  for (const e of entities) {
    const nk = normalizeName(e.name);
    if (!nk) continue;
    const set = primaryOwners.get(nk) ?? new Set<string>();
    set.add(e.id);
    primaryOwners.set(nk, set);
  }

  const candidateAliasOwners = new Map<string, Set<string>>();
  for (const e of entities) {
    const selfName = normalizeName(e.name);
    for (const alias of e.aliases) {
      const trimmed = cleanCue(alias, 80);
      if (!trimmed) continue;
      if (isUnsafePackAlias(trimmed) || isGenericOrShortAlias(trimmed)) continue;
      const nk = normalizeName(trimmed);
      if (!nk || nk === selfName) continue;
      if (primaryOwners.has(nk)) continue;
      const set = candidateAliasOwners.get(nk) ?? new Set<string>();
      set.add(e.id);
      candidateAliasOwners.set(nk, set);
    }
  }

  for (const e of entities) {
    const selfName = normalizeName(e.name);
    const seenNorm = new Set<string>();
    const clean: string[] = [];
    for (const alias of e.aliases) {
      const trimmed = cleanCue(alias, 80);
      if (!trimmed) continue;
      if (isUnsafePackAlias(trimmed) || isGenericOrShortAlias(trimmed)) continue;
      const nk = normalizeName(trimmed);
      if (!nk || nk === selfName || seenNorm.has(nk)) continue;
      if (primaryOwners.has(nk)) continue;
      const owners = candidateAliasOwners.get(nk);
      if (!owners || owners.size > 1) continue;
      seenNorm.add(nk);
      clean.push(trimmed);
    }
    e.aliases = clean;
  }
}

function sanitizeAddressForms(
  rawForms: ReadonlyArray<{ term?: string; use?: string; when?: string }> | undefined,
  otherEntity: PackEntity,
): AddressForm[] {
  if (!Array.isArray(rawForms) || !rawForms.length) return [];
  const otherNameNorm = normalizeName(otherEntity.name);
  const preCleaned: AddressForm[] = [];
  for (const item of rawForms) {
    if (!item || typeof item !== 'object') continue;
    const term = cleanCue(item.term, 40);
    if (!term) continue;
    const rawUse = typeof item.use === 'string' ? item.use.trim().toLowerCase() : '';
    const use: AddressUse = (ADDRESS_USES as readonly string[]).includes(rawUse)
      ? (rawUse as AddressUse)
      : 'usually';
    const when = cleanCue(item.when, 120);
    preCleaned.push({ term, use, ...(when ? { when } : {}) });
  }
  const normalized = cleanAddress(preCleaned, ADDRESS_USES);
  const deduped: AddressForm[] = [];
  const seenTerms = new Set<string>();
  for (const form of normalized) {
    const trimmed = cleanCue(form.term, 40);
    if (!trimmed) continue;
    const nk = normalizeName(trimmed);
    if (!nk || nk === otherNameNorm || seenTerms.has(nk)) continue;
    seenTerms.add(nk);
    const when = cleanCue(form.when, 120);
    deduped.push({
      term: trimmed,
      use: form.use,
      ...(when ? { when } : {}),
    });
  }
  if (deduped.length > 1) {
    for (const form of deduped) {
      if (form.use === 'always') form.use = 'usually';
    }
  }
  for (const form of deduped) {
    if (form.use === 'sometimes' && !form.when?.trim()) {
      form.when = '特定场合';
    }
  }
  return deduped;
}

function ensurePredicate(world: World, pred: PackPredicate): void {
  if (!world.predicates.some((p) => p.id === pred.id)) {
    world.predicates.push(pred);
  }
}

function upsertInitialFact(
  world: World,
  entityId: string,
  predicate: string,
  value: string | string[],
  sourceRefs: string[],
  note: string,
): void {
  const existing = world.initial_state.facts.find(
    (f) => f.fact.entity_id === entityId && f.fact.predicate === predicate,
  );
  if (existing) {
    existing.fact.value = value;
    existing.source_refs = [...sourceRefs];
    existing.note = note;
  } else {
    world.initial_state.facts.push({
      fact: { entity_id: entityId, predicate, value },
      source_refs: [...sourceRefs],
      note,
    });
  }
}

function dedupeInitialFacts(world: World): void {
  const seen = new Map<string, number>();
  const kept: World['initial_state']['facts'] = [];
  for (const entry of world.initial_state.facts) {
    const key = `${entry.fact.entity_id}|${entry.fact.predicate}`;
    const prevIdx = seen.get(key);
    if (prevIdx !== undefined) {
      kept[prevIdx] = entry;
    } else {
      seen.set(key, kept.length);
      kept.push(entry);
    }
  }
  world.initial_state.facts = kept;
}

function compactAspects(aspects: Aspects | undefined): Aspects | undefined {
  if (!aspects) return undefined;
  const out: Aspects = {};
  if (aspects.nature?.length) out.nature = aspects.nature;
  if (aspects.mind) out.mind = aspects.mind;
  if (aspects.combat_style?.length) out.combat_style = aspects.combat_style;
  if (aspects.abilities?.length) out.abilities = aspects.abilities;
  if (aspects.setting?.length) out.setting = aspects.setting;
  if (aspects.fighting) out.fighting = aspects.fighting;
  return Object.keys(out).length ? out : undefined;
}

/**
 * Pure atomic application + full Schema 2.0.0 & lintPack/lintAspects/lintRelations/lintCombat sanitizer.
 * Validates the resulting pack via `validatePackText(encodeWorld(candidate))` before mutating `d`.
 */
export function applyAndSanitizeNovelSynthesis(
  d: Draft,
  payload: RawNovelSynthesisPayload,
): NovelSynthesisResult {
  const candidate = structuredClone(d);
  const w = candidate.world;

  // Ensure baseline `'author'` source exists.
  if (!w.sources.some((s) => s.id === 'author')) {
    w.sources.push({ id: 'author', title: '工作台手稿', locator: '手动编写', kind: 'editorial', notes: '' });
  }
  const validSources = new Set(w.sources.map((s) => s.id));
  const dossier = candidate.dossier;

  // Collect all occupied IDs across entities / abilities / combat nodes to guarantee zero namespace collisions.
  const allIds = new Set<string>();
  for (const e of w.entities) {
    allIds.add(e.id);
    for (const ab of e.aspects?.abilities || []) allIds.add(ab.id);
  }
  for (const n of w.combat?.nodes || []) allIds.add(n.id);

  // Deduplicate existing initial facts defensively before adding new ones.
  dedupeInitialFacts(w);

  // ---- 1. Characters ----
  let charactersUpdated = 0;
  for (const rawChar of payload.characters || []) {
    if (!rawChar || typeof rawChar !== 'object') continue;
    const name = cleanCue(rawChar.name, 80);
    const norm = normalizeName(name);
    if (!name || !norm) continue;
    const resolver = buildEntityResolver(w.entities);
    let ent = resolver.findByName(name, 'person');
    const dossierChar = dossier?.characters[norm];
    const refs = cleanSourceRefs(rawChar.source_refs ?? dossierChar?.sourceRefs, validSources);

    if (!ent) {
      const id = deterministicId('person', `person:${norm}`, allIds);
      ent = {
        id,
        name,
        kind: 'person',
        aliases: [],
        static_description: sanitizeStaticDescription(rawChar.static_description, name),
        source_refs: refs,
      };
      w.entities.push(ent);
    } else {
      if (rawChar.static_description) {
        ent.static_description = sanitizeStaticDescription(rawChar.static_description, ent.static_description || ent.name);
      }
      ent.source_refs = cleanSourceRefs([...ent.source_refs, ...refs], validSources);
    }

    const extraAliases = [
      ...cleanCueList(rawChar.aliases, 12, 80),
      ...(dossierChar?.aliases || []),
    ];
    ent.aliases = [...new Set([...ent.aliases, ...extraAliases])];

    const aspects: Aspects = ent.aspects ? { ...ent.aspects } : {};
    const nature = sanitizeNature(rawChar.nature);
    if (nature) aspects.nature = nature;
    const mind = sanitizeMind(rawChar.mind);
    if (mind) aspects.mind = mind;
    const style = sanitizeCombatStyle(rawChar.combat_style);
    if (style) aspects.combat_style = style;

    if (Array.isArray(rawChar.abilities) && rawChar.abilities.length) {
      const existingByNorm = new Map<string, Ability>();
      for (const existingAb of aspects.abilities || []) {
        existingByNorm.set(normalizeName(existingAb.name), existingAb);
      }
      const nextAbilities: Ability[] = [...(aspects.abilities || [])];
      for (const rawAb of rawChar.abilities.slice(0, 8)) {
        if (!rawAb || typeof rawAb !== 'object') continue;
        const abName = cleanCue(rawAb.name, 80);
        const abNorm = normalizeName(abName);
        if (!abName || !abNorm) continue;
        const gist = cleanCue(rawAb.gist, 220) || abName;
        const text = cleanCue(rawAb.text, 600) || gist;
        const parts = sanitizeAbilityParts(rawAb.parts, gist);
        const prevAb = existingByNorm.get(abNorm);
        if (prevAb) {
          prevAb.gist = gist;
          prevAb.text = text;
          prevAb.parts = parts;
          prevAb.source_refs = cleanSourceRefs([...prevAb.source_refs, ...refs], validSources);
        } else {
          const abId = deterministicId('ab', `${ent.id}|${abNorm}`, allIds);
          const created: Ability = {
            id: abId,
            name: abName,
            gist,
            text,
            parts,
            from_event: null,
            source_refs: refs,
          };
          nextAbilities.push(created);
          existingByNorm.set(abNorm, created);
        }
      }
      if (nextAbilities.length) aspects.abilities = nextAbilities;
    }

    ent.aspects = compactAspects(aspects);
    charactersUpdated++;
  }

  // ---- 2. Organizations + Initial State Facts ----
  let orgsUpdated = 0;
  for (const rawOrg of payload.orgs || []) {
    if (!rawOrg || typeof rawOrg !== 'object') continue;
    const name = cleanCue(rawOrg.name, 80);
    const norm = normalizeName(name);
    if (!name || !norm) continue;
    const resolver = buildEntityResolver(w.entities);
    let orgEnt = resolver.findByName(name, 'organization');
    const dossierOrg = dossier?.orgs[norm];
    const refs = cleanSourceRefs(rawOrg.source_refs ?? dossierOrg?.sourceRefs, validSources);

    if (!orgEnt) {
      const id = deterministicId('org', `org:${norm}`, allIds);
      orgEnt = {
        id,
        name,
        kind: 'organization',
        aliases: [],
        static_description: sanitizeStaticDescription(rawOrg.static_description, name),
        source_refs: refs,
      };
      w.entities.push(orgEnt);
    } else {
      if (rawOrg.static_description) {
        orgEnt.static_description = sanitizeStaticDescription(rawOrg.static_description, orgEnt.static_description || orgEnt.name);
      }
      orgEnt.source_refs = cleanSourceRefs([...orgEnt.source_refs, ...refs], validSources);
    }

    const extraAliases = [
      ...cleanCueList(rawOrg.aliases, 12, 80),
      ...(dossierOrg?.aliases || []),
    ];
    orgEnt.aliases = [...new Set([...orgEnt.aliases, ...extraAliases])];

    // Fighting aspect (organization only, never person)
    if (rawOrg.fighting && typeof rawOrg.fighting === 'object') {
      const gist = cleanCue(rawOrg.fighting.gist, 220);
      const text = cleanCue(rawOrg.fighting.text, 600);
      if (gist && text) {
        const fighting: Fighting = { gist, text };
        orgEnt.aspects = compactAspects({ ...(orgEnt.aspects || {}), fighting });
      }
    }

    // Resolve members / leader against existing entities
    const postResolver = buildEntityResolver(w.entities);
    const memberIds: string[] = [];
    const seenMembers = new Set<string>();
    for (const memberName of cleanCueList(rawOrg.members, 40, 80)) {
      const found = postResolver.findByName(memberName);
      if (!found || found.id === orgEnt.id || seenMembers.has(found.id)) continue;
      seenMembers.add(found.id);
      memberIds.push(found.id);
    }
    if (memberIds.length) {
      ensurePredicate(w, { id: 'members', description: '组织成员', value_type: 'entity_set' });
      memberIds.sort();
      upsertInitialFact(w, orgEnt.id, 'members', memberIds, refs, '小说深度提炼 · 初始成员');
    }

    const leaderName = cleanCue(rawOrg.leader, 80);
    if (leaderName) {
      const leaderEnt = postResolver.findByName(leaderName);
      if (leaderEnt && leaderEnt.id !== orgEnt.id) {
        ensurePredicate(w, { id: 'leader', description: '组织首领', value_type: 'entity_ref' });
        upsertInitialFact(w, orgEnt.id, 'leader', leaderEnt.id, refs, '小说深度提炼 · 组织首领');
      }
    }

    const orgScale = cleanCue(rawOrg.org_scale, 240);
    if (orgScale) {
      ensurePredicate(w, { id: 'org_scale', description: '组织规模体量', value_type: 'string' });
      upsertInitialFact(w, orgEnt.id, 'org_scale', orgScale, refs, '小说深度提炼 · 势力规模');
    }

    const territory = cleanCue(rawOrg.territory, 240);
    if (territory) {
      ensurePredicate(w, { id: 'territory', description: '组织领地据点', value_type: 'string' });
      upsertInitialFact(w, orgEnt.id, 'territory', territory, refs, '小说深度提炼 · 领地据点');
    }

    orgsUpdated++;
  }

  // Clean aliases globally across all entities (prevents generic/short & cross-entity collision warnings).
  sanitizeEntityAliases(w.entities);

  // ---- 3. Relations ----
  const relByPair = new Map<string, PackRelation>();
  for (const existingRel of w.relations || []) {
    if (existingRel.people.length !== 2) continue;
    relByPair.set(pairKey(existingRel.people[0], existingRel.people[1]), existingRel);
  }
  const finalResolver = buildEntityResolver(w.entities);
  let relationsWritten = 0;

  for (const rawRel of payload.relations || []) {
    if (!rawRel || typeof rawRel !== 'object') continue;
    const entA = finalResolver.findByName(cleanCue(rawRel.a, 80), 'person');
    const entB = finalResolver.findByName(cleanCue(rawRel.b, 80), 'person');
    if (!entA || !entB || entA.id === entB.id) continue;

    const pk = pairKey(entA.id, entB.id);
    const people: [string, string] = entA.id < entB.id ? [entA.id, entB.id] : [entB.id, entA.id];
    const entById = new Map<string, PackEntity>([
      [entA.id, entA],
      [entB.id, entB],
    ]);

    const bond = cleanCue(rawRel.bond, 160) || '相识';
    const together = cleanCue(rawRel.together, 320);

    const views: RelationView[] = [];
    const seenWho = new Set<string>();
    for (const rawView of rawRel.views || []) {
      if (!rawView || typeof rawView !== 'object' || views.length >= 2) continue;
      const whoText = cleanCue(rawView.who, 80);
      const whoEnt = finalResolver.findByName(whoText, 'person');
      const whoId = whoEnt && (whoEnt.id === people[0] || whoEnt.id === people[1]) ? whoEnt.id : undefined;
      if (!whoId || seenWho.has(whoId)) continue;
      const sees = cleanCue(rawView.sees, 360);
      if (!sees) continue;
      seenWho.add(whoId);
      const otherId = whoId === people[0] ? people[1] : people[0];
      const otherEnt = entById.get(otherId)!;
      const address = sanitizeAddressForms(rawView.address, otherEnt);
      views.push({
        who: whoId,
        sees,
        ...(address.length ? { address } : {}),
      });
    }
    if (!views.length) {
      views.push({ who: people[0], sees: bond });
    }

    const na = normalizeName(entA.name);
    const nb = normalizeName(entB.name);
    const dossierRelKey = na < nb ? `${na}|${nb}` : `${nb}|${na}`;
    const refs = cleanSourceRefs(rawRel.source_refs ?? dossier?.relations[dossierRelKey]?.sourceRefs, validSources);

    const initialStage = {
      from_event: null as null,
      bond,
      views,
      ...(together ? { together } : {}),
    };

    const existing = relByPair.get(pk);
    if (existing) {
      if (existing.stages.length && existing.stages[0].from_event === null) {
        existing.stages[0] = initialStage;
      } else {
        existing.stages = [initialStage, ...existing.stages.filter((s) => s.from_event !== null)].slice(0, 6);
      }
      existing.source_refs = cleanSourceRefs([...existing.source_refs, ...refs], validSources);
    } else {
      relByPair.set(pk, {
        people,
        stages: [initialStage],
        source_refs: refs,
      });
    }
    relationsWritten++;
  }

  if (relByPair.size > 0) {
    w.relations = [...relByPair.values()];
  }

  // ---- 4. Combat / Strategy System (strict binary switch!) ----
  const rawCombat = payload.combat;
  const combatBasis = rawCombat && rawCombat.has_combat !== false ? cleanCue(rawCombat.basis, 600) : '';
  const sanitizedNodes: CombatNode[] = [];
  const nodeByNormName = new Map<string, CombatNode>();
  const nodeById = new Map<string, CombatNode>();

  // Preserve any pre-existing valid combat nodes if combat was already enabled and payload adds/updates them.
  if (combatBasis && w.combat?.none === undefined && Array.isArray(w.combat?.nodes)) {
    for (const prevNode of w.combat.nodes) {
      if (prevNode.kind === 'danger' || prevNode.kind === 'precedent') continue;
      sanitizedNodes.push(prevNode);
      nodeByNormName.set(normalizeName(prevNode.name), prevNode);
      nodeById.set(prevNode.id, prevNode);
    }
  }

  if (combatBasis && rawCombat && Array.isArray(rawCombat.nodes)) {
    for (const rawNode of rawCombat.nodes.slice(0, 48)) {
      if (!rawNode || typeof rawNode !== 'object') continue;
      const name = cleanCue(rawNode.name, 100);
      const norm = normalizeName(name);
      if (!name || !norm) continue;
      const rawKind = typeof rawNode.kind === 'string' ? rawNode.kind.trim().toLowerCase() : 'concept';
      const kind: 'concept' | 'rule' | 'ability' =
        rawKind === 'rule' || rawKind === 'ability' ? rawKind : 'concept';
      const gist = cleanCue(rawNode.gist, 240) || name;
      const text = cleanCue(rawNode.text, 800) || gist;
      const dossierSys = dossier?.systems[norm];
      const refs = cleanSourceRefs(rawNode.source_refs ?? dossierSys?.sourceRefs, validSources);

      const existingNode = nodeByNormName.get(norm);
      if (existingNode) {
        existingNode.kind = kind;
        existingNode.gist = gist;
        existingNode.text = text;
        existingNode.source_refs = cleanSourceRefs([...existingNode.source_refs, ...refs], validSources);
        if (kind === 'ability') {
          existingNode.parts = sanitizeAbilityParts(rawNode.parts, gist);
        } else {
          delete existingNode.parts;
        }
      } else {
        const id = deterministicId('cn', `cn:${kind}:${norm}`, allIds);
        const created: CombatNode = {
          id,
          kind,
          name,
          gist,
          text,
          ...(kind === 'ability' ? { parts: sanitizeAbilityParts(rawNode.parts, gist) } : {}),
          source_refs: refs,
        };
        sanitizedNodes.push(created);
        nodeByNormName.set(norm, created);
        nodeById.set(id, created);
      }
    }
  }

  const combatEnabled = Boolean(combatBasis && sanitizedNodes.length > 0);
  if (combatEnabled) {
    // Build unified node/ability/fighting lookup.
    const abilityByNormName = new Map<string, Ability>();
    const abilityIdSet = new Set<string>();
    for (const e of w.entities) {
      for (const ab of e.aspects?.abilities || []) {
        abilityIdSet.add(ab.id);
        abilityByNormName.set(normalizeName(ab.name), ab);
      }
    }
    const fightingIds = new Set(
      w.entities.filter((e) => e.kind !== 'person' && Boolean(e.aspects?.fighting)).map((e) => e.id),
    );
    const isNodeId = (id: string) => nodeById.has(id) || abilityIdSet.has(id) || fightingIds.has(id);

    const resolveCombatNodeId = (ref: string | undefined): string | undefined => {
      const cleaned = cleanCue(ref, 100);
      if (!cleaned) return undefined;
      if (isNodeId(cleaned)) return cleaned;
      const norm = normalizeName(cleaned);
      if (!norm) return undefined;
      const node = nodeByNormName.get(norm);
      if (node) return node.id;
      const ab = abilityByNormName.get(norm);
      if (ab) return ab.id;
      const ent = finalResolver.findByName(cleaned);
      if (ent && fightingIds.has(ent.id)) return ent.id;
      return undefined;
    };

    // Sanitize combat.links (strictly forbidding fighting entity as `from`, self-links, and duplicate edges).
    const links: CombatLink[] = [];
    const seenLinks = new Set<string>();
    const existingLinks = w.combat?.none === undefined ? (w.combat?.links || []) : [];
    for (const prev of existingLinks) {
      if (!isNodeId(prev.from) || fightingIds.has(prev.from) || !isNodeId(prev.to) || prev.from === prev.to) continue;
      const label = cleanCue(prev.label, 80);
      if (!label) continue;
      const key = `${prev.from}>${prev.to}`;
      if (seenLinks.has(key)) continue;
      seenLinks.add(key);
      links.push({ from: prev.from, to: prev.to, label });
    }
    for (const rawLink of rawCombat?.links || []) {
      if (!rawLink || typeof rawLink !== 'object') continue;
      const fromId = resolveCombatNodeId(rawLink.from);
      const toId = resolveCombatNodeId(rawLink.to);
      const label = cleanCue(rawLink.label, 80) || '关联';
      if (!fromId || !toId || fromId === toId || fightingIds.has(fromId)) continue;
      const key = `${fromId}>${toId}`;
      if (seenLinks.has(key)) continue;
      seenLinks.add(key);
      links.push({ from: fromId, to: toId, label });
    }

    // Apply entity_links into entity.aspects.setting.
    for (const rawEntLink of rawCombat?.entity_links || []) {
      if (!rawEntLink || typeof rawEntLink !== 'object') continue;
      const ent = finalResolver.findByName(cleanCue(rawEntLink.entity, 80));
      const targetNodeId = resolveCombatNodeId(rawEntLink.node);
      const label = cleanCue(rawEntLink.label, 80) || '所属体系';
      if (!ent || !targetNodeId || targetNodeId === ent.id) continue;
      const existingSetting = ent.aspects?.setting || [];
      if (!existingSetting.some((s) => s.node === targetNodeId)) {
        ent.aspects = {
          ...(ent.aspects || {}),
          setting: [...existingSetting, { node: targetNodeId, label }],
        };
      }
    }

    // Sanitize existing ability links & entity setting links against valid node set.
    for (const e of w.entities) {
      if (!e.aspects) continue;
      if (e.kind === 'person' && e.aspects.fighting) {
        delete e.aspects.fighting;
      }
      if (e.aspects.abilities) {
        for (const ab of e.aspects.abilities) {
          if (ab.links) {
            const validAbLinks = ab.links.filter(
              (l) => isNodeId(l.to) && l.to !== ab.id && cleanCue(l.label, 80),
            );
            if (validAbLinks.length) ab.links = validAbLinks;
            else delete ab.links;
          }
        }
      }
      if (e.aspects.setting) {
        const seenNodes = new Set<string>();
        const validSetting: SettingLink[] = [];
        for (const sl of e.aspects.setting) {
          const label = cleanCue(sl.label, 80);
          if (!isNodeId(sl.node) || sl.node === e.id || !label || seenNodes.has(sl.node)) continue;
          seenNodes.add(sl.node);
          validSetting.push({ ...sl, label });
        }
        if (validSetting.length) e.aspects.setting = validSetting;
        else delete e.aspects.setting;
      }
    }

    // Guarantee EVERY person has combat_style AND at least one ability or setting link (zero lintCombat errors/warnings).
    const fallbackNode = sanitizedNodes.find((n) => n.kind === 'concept') ?? sanitizedNodes[0];
    for (const e of w.entities) {
      if (e.kind !== 'person') continue;
      e.aspects = e.aspects ? { ...e.aspects } : {};
      if (!e.aspects.combat_style?.length) {
        e.aspects.combat_style = [{
          from_event: null,
          start: '照常人',
          force: '照常人',
          response: '照常人',
          limit: '照常人',
          stop: '照常人',
          generated: true,
        }];
      }
      if (!e.aspects.abilities?.length && !e.aspects.setting?.length) {
        e.aspects.setting = [{ node: fallbackNode.id, label: '本世界成员' }];
      }
    }

    // Ensure EVERY combat.node is reachable from at least one entity (zero lintCombat unreached warnings).
    const out = new Map<string, string[]>();
    for (const l of links) {
      out.set(l.from, [...(out.get(l.from) || []), l.to]);
    }
    const reached = new Set<string>();
    for (const e of w.entities) {
      for (const s of e.aspects?.setting || []) reached.add(s.node);
      for (const ab of e.aspects?.abilities || []) {
        reached.add(ab.id);
        for (const l of ab.links || []) out.set(ab.id, [...(out.get(ab.id) || []), l.to]);
      }
    }
    const bfs = [...reached];
    while (bfs.length) {
      const cur = bfs.shift()!;
      for (const nxt of out.get(cur) || []) {
        if (!reached.has(nxt)) {
          reached.add(nxt);
          bfs.push(nxt);
        }
      }
    }
    const unreached = sanitizedNodes.filter((n) => !reached.has(n.id));
    if (unreached.length) {
      const worldEnt = w.entities.find((e) => e.id === 'world') ?? w.entities.find((e) => e.kind === 'world');
      if (worldEnt) {
        const setting = [...(worldEnt.aspects?.setting || [])];
        const existingNodes = new Set(setting.map((s) => s.node));
        for (const n of unreached) {
          if (!existingNodes.has(n.id)) {
            setting.push({ node: n.id, label: '世界通用体系' });
            existingNodes.add(n.id);
          }
        }
        worldEnt.aspects = compactAspects({ ...(worldEnt.aspects || {}), setting });
      }
    }

    w.combat = {
      basis: combatBasis,
      nodes: sanitizedNodes,
      links,
    };
  } else {
    // Non-combat / slice-of-life novel: keep combat.none and strip combat-only aspects (zero lintCombat warnings).
    const keepNone =
      typeof w.combat?.none === 'string' && w.combat.none.trim()
        ? w.combat.none.trim()
        : '此世界线只记录叙事事件，未设置专用对抗规则。';
    w.combat = { none: keepNone };
    for (const e of w.entities) {
      if (!e.aspects) continue;
      delete e.aspects.combat_style;
      delete e.aspects.abilities;
      delete e.aspects.setting;
      delete e.aspects.fighting;
      e.aspects = compactAspects(e.aspects);
    }
  }

  // Final compact check on all entity aspects (also guarantees kind restrictions).
  for (const e of w.entities) {
    if (!e.aspects) continue;
    if (e.kind !== 'person') {
      delete e.aspects.nature;
      delete e.aspects.mind;
      delete e.aspects.combat_style;
    } else {
      delete e.aspects.fighting;
    }
    e.aspects = compactAspects(e.aspects);
  }

  // ---- 5. World Rules & Secrets -> sandbox.hints ----
  const collectedRules: RawRuleSynthesis[] = [];
  for (const r of payload.rules || []) {
    if (r && typeof r === 'object') collectedRules.push(r);
  }
  if (dossier) {
    for (const r of Object.values(dossier.rules)) {
      collectedRules.push({
        title: r.title,
        kind: r.kind,
        text: r.texts.join('；'),
        knowers: r.knowers,
        source_refs: r.sourceRefs,
      });
    }
  }

  let hintsWritten = 0;
  if (collectedRules.length) {
    const existingHints = w.sandbox?.hints ? [...w.sandbox.hints] : [];
    const hintIdxByTitle = new Map<string, number>();
    existingHints.forEach((h, idx) => hintIdxByTitle.set(normalizeName(h.title), idx));

    for (const rawRule of collectedRules) {
      const title = cleanCue(rawRule.title, 120);
      const text = cleanCue(rawRule.text, 800);
      const normTitle = normalizeName(title);
      if (!title || !text || !normTitle) continue;
      const kind: 'rule' | 'secret' = rawRule.kind === 'secret' ? 'secret' : 'rule';
      const keys = cleanCueList(rawRule.keys?.length ? rawRule.keys : [title], 24, 120);
      const knowers = cleanCueList(rawRule.knowers, 24, 120);
      const refs = cleanSourceRefs(rawRule.source_refs, validSources);
      const hint = {
        kind,
        title,
        text,
        condition: '',
        keys,
        knowers,
        source_refs: refs,
      };
      const prevIdx = hintIdxByTitle.get(normTitle);
      if (prevIdx !== undefined) {
        existingHints[prevIdx] = hint;
      } else {
        hintIdxByTitle.set(normTitle, existingHints.length);
        existingHints.push(hint);
      }
      hintsWritten++;
    }

    if (existingHints.length) {
      w.sandbox = { hints: existingHints };
    }
  }

  // Schema 2.0.0 requires either >= 1 event OR `sandbox` when a pack holds pure setting/entity lore.
  if (!w.events.length && !w.sandbox && w.entities.some((e) => e.kind !== 'world')) {
    w.sandbox = { hints: [] };
  }

  // Final defensive dedupe of initial_state.facts.
  dedupeInitialFacts(w);

  // ---- 6. Atomic validation gate via validatePackText(encodeWorld(candidate)) ----
  const encoded = encodeWorld(candidate);
  const validation = validatePackText(encoded);
  if (!validation.ok) {
    const summary = validation.errors
      .slice(0, 5)
      .map((err) => `${err.path} ${err.message}`)
      .join(' / ');
    throw new Error(`深度合成产物未通过历史包校验：${summary}`);
  }

  // Commit atomically to `d`.
  d.world = candidate.world;
  if (d.dossier) {
    d.dossier.synthesizedAt = Date.now();
    d.dossier.synthesizedPassages = d.passages.filter((p) => p.status === 'done').length;
    d.dossier.synthesizedInput=dossierKey(d.dossier);
  }

  return {
    charactersUpdated,
    orgsUpdated,
    relationsWritten,
    combatEnabled,
    combatNodesWritten: combatEnabled ? sanitizedNodes.length : 0,
    hintsWritten,
    warnings: validation.warnings.length,
  };
}

function chunkArray<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}


export function parseStage(raw:string, stage:SynthesisStage) {
  const parsed=parseJsonObject(raw);
  if(stage==='combat' ? typeof parsed.has_combat!=='boolean' : !Array.isArray(parsed[stage]))
    throw new Error('合成返回不含当前步骤要求的字段，进度未确认。');
  return parsed;
}

export const synthesisNames={characters:'人物',orgs:'组织',relations:'关系',combat:'能力与战斗'} as const;
type Messages=Parameters<SynthesisAsk>[0];
const stepKey=(stage:SynthesisStage,messages:Messages)=>sha256(JSON.stringify([stage,messages]));
type Batch={stage:SynthesisStage;messages:()=>Messages};
// One plan for estimates, resume and execution. Organisation prompts depend on
// the *actual* character outputs, including any names proposed during synthesis.
function synthesisPlan(d:Draft){
  const dossier=d.dossier,steps:Batch[]=[];
  const payload:RawNovelSynthesisPayload={characters:[],orgs:[],relations:[],combat:null,rules:[]};
  if(!dossier)return {steps,payload,excluded:0};
  const worldTitle=d.world.title||'未命名世界线';
  const chars = Object.values(dossier.characters)
    .sort((a, b) => b.mentions - a.mentions || a.name.localeCompare(b.name))
    .slice(0, 60);
  const orgs = Object.values(dossier.orgs)
    .sort((a, b) => b.mentions - a.mentions || a.name.localeCompare(b.name))
    .slice(0, 40);
  const rels = Object.values(dossier.relations)
    .sort((a, b) => b.mentions - a.mentions || a.a.localeCompare(b.a))
    .slice(0, 60);
  const systems = Object.values(dossier.systems)
    .sort((a, b) => b.mentions - a.mentions || a.name.localeCompare(b.name))
    .slice(0, 40);

  const hasCombatCues =
    systems.length > 0 || chars.some((c) => c.abilities.length > 0 || c.combatCues.length > 0);

  const charBatches = chunkArray(chars, 10);
  const orgBatches = chunkArray(orgs, 10);
  const relBatches = chunkArray(rels, 15);
  const knownPeople = () => [
    ...new Set([
      ...d.world.entities.filter((e) => e.kind === 'person').map((e) => e.name),
      ...chars.map((c) => c.name),
      ...(payload.characters || []).map((c) => c?.name).filter((x): x is string => typeof x === 'string' && !!x.trim()),
    ]),
  ];
  for(const batch of charBatches)steps.push({stage:'characters',messages:()=>characterSynthesisMessages(batch,worldTitle,hasCombatCues)});
  for(const batch of orgBatches)steps.push({stage:'orgs',messages:()=>orgSynthesisMessages(batch,knownPeople(),worldTitle,hasCombatCues)});
  for(const batch of relBatches)steps.push({stage:'relations',messages:()=>relationSynthesisMessages(batch,worldTitle)});
  if(hasCombatCues){
    const charSummaries = chars
      .filter((c) => c.abilities.length || c.combatCues.length)
      .map((c) => ({ name: c.name, abilities: c.abilities, combatCues: c.combatCues }));
    const orgSummaries = orgs
      .filter((o) => o.doctrines.length)
      .map((o) => ({ name: o.name, doctrines: o.doctrines }));
    steps.push({stage:'combat',messages:()=>combatSynthesisMessages(systems,charSummaries,orgSummaries,worldTitle)});
  }
  const excluded=Object.keys(dossier.characters).length-chars.length+Object.keys(dossier.orgs).length-orgs.length
    +Object.keys(dossier.relations).length-rels.length+Object.keys(dossier.systems).length-systems.length;
  return {steps,payload,excluded};
}
function accumulate(payload:RawNovelSynthesisPayload,stage:SynthesisStage,value:Record<string,unknown>){
  if(stage==='combat')payload.combat=value as unknown as RawCombatSynthesis;
  else if(stage==='characters')payload.characters!.push(...value.characters as RawCharacterSynthesis[]);
  else if(stage==='orgs')payload.orgs!.push(...value.orgs as RawOrgSynthesis[]);
  else payload.relations!.push(...value.relations as RawRelationSynthesis[]);
}
function validBatch(d:Draft,stage:SynthesisStage,key:string){
  const cached=d.synthesis?.[key];
  if(!cached)return;
  try{return parseStage(JSON.stringify(cached),stage);}catch{return;}
}
export function synthesisSteps(d:Draft){return synthesisPlan(d).steps.length;}
export function synthesisSummary(d:Draft){
  const {steps,payload,excluded}=synthesisPlan(d);
  const groups=new Map<SynthesisStage,{total:number;ready:number;deferred:number}>();
  let ready=0,waiting=false,invalid=0;
  for(const {stage,messages} of steps){
    const group=groups.get(stage)??{total:0,ready:0,deferred:0};
    groups.set(stage,group);group.total++;
    if(!d.synthesis)continue;
    if(stage==='orgs'&&waiting){group.deferred++;continue;}
    const key=stepKey(stage,messages()),hit=validBatch(d,stage,key);
    if(hit){group.ready++;ready++;accumulate(payload,stage,hit);}
    else{
      if(d.synthesis[key])invalid++;
      if(stage==='characters')waiting=true;
    }
  }
  return {groups,total:steps.length,ready,remaining:steps.length-ready,invalid,excluded};
}

/**
 * Full-book Stage B orchestrator: batches dossier synthesis by mention count, then atomically sanitizes & commits.
 */
export async function synthesizeNovelDeepPack(
  d: Draft,
  signal: AbortSignal,
  ask: SynthesisAsk,
  onProgress?: SynthesisProgress,
  options?: SynthesizeNovelOptions,
): Promise<NovelSynthesisResult> {
  signal.throwIfAborted();
  const dossier = d.dossier;
  if (!dossier) {
    throw new Error('当前草稿尚未积累深度设定线索，请先勾选「深度母世界包模式」进行 AI 整理。');
  }
  const stats = dossierStats(dossier);
  if (stats.total === 0) {
    throw new Error('当前草稿尚无可用的深度设定线索。');
  }

  const askJsonWithRetry = async (
    stage:SynthesisStage, messages: Array<{role:string;content:string}>,
  ):Promise<Record<string,unknown>> => {
    const key=stepKey(stage,messages);
    const cached=validBatch(d,stage,key);
    if(cached){options?.onReuse?.();return cached;}
    const parsed=await bookUnit(signal,options,()=>ask(messages,stage,key),raw=>parseStage(raw,stage));
    (d.synthesis??={})[key]=parsed;
    // A failed save must never enter the model retry loop.
    await options?.onCheckpoint?.(key);
    return parsed;
  };

  const {steps,payload}=synthesisPlan(d),totalSteps=steps.length;
  let done=0;
  for(const {stage,messages} of steps){
    signal.throwIfAborted();
    if(options?.hold?.paused)await options.hold.wait(signal);
    options?.onBatch?.(stage,done+1,totalSteps);
    const label='正在合成'+synthesisNames[stage];
    onProgress?.(label,done,totalSteps);
    accumulate(payload,stage,await askJsonWithRetry(stage,messages()));
    onProgress?.(label,++done,totalSteps);
  }

  signal.throwIfAborted();
  onProgress?.('正在校验并写入母世界包要素', totalSteps, Math.max(1, totalSteps));
  const result=applyAndSanitizeNovelSynthesis(d, payload);
  delete d.synthesis;
  return result;
}
