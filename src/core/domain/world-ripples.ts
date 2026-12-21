// Pure deterministic 0-cost cross-world ripple propagation engine (WorldLoom M27).
// Strictly depends only on domain/* (zero npm packages, zero DOM, zero Math.random(),
// zero raw entity aspect access — all aspect reads go through aspectReader).
import type { FactDelta, HardAnchorPolicy, Id, PackEntity } from './types';
import type { LoadedPack } from './pack';
import type { OccurrenceEntry, WorldState } from './reducer';
import { factAt } from './reducer';
import { aspectReader } from './aspects';
import { TERMINAL_UNAVAILABLE_RE } from './causal-erosion';
import { evaluateOrgGrowth, ORG_DISSOLVED_RE, type OrgScaleSnapshot } from './org-growth';
import { pendingHard, type Candidate } from './schedule';
import { uniq } from './util';
import { isSyntheticConvergenceId, worldKeyOfId } from './world-convergence-keys';
import type {
  ConvergenceConfig,
  ConvergenceEntityAnchor,
  ConvergenceLink,
  ConvergenceLinkKind,
  ConvergenceWorld,
} from './world-convergence';

// ---------------------------------------------------------------------------------------------
// Public Contracts

export type ImpactRadius = 'local' | 'regional' | 'global';
export type RippleVisibilityCeiling = 'secret' | 'circle' | 'public';

export interface ImpactRadiusAssessment {
  radius: ImpactRadius;
  score: number;
  basis: string;
}

export interface RippleSensorTarget {
  entityId: Id;
  name: string;
  kind: 'person' | 'organization' | 'place';
  reason: string;
}

export interface CrossWorldRipple {
  id: string;
  sourceKind: 'occurrence' | 'canon_event';
  sourceId: string;
  packEventId?: Id;
  sourceTitle: string;
  sourceSummary: string;
  sourceWorldKey: string;
  targetWorldKey: string;
  linkId: string;
  linkKind: ConvergenceLinkKind;
  radius: ImpactRadius;
  radiusBasis: string;
  sourceTick: number;
  delayMinutes: number;
  arrivalTick: number;
  arrived: boolean;
  preservedHeritage?: boolean;
  /** True when projected read-only from an unsettled future canonical event under explicit `includeCanonPreview: true`. */
  isPreview?: boolean;
  maxVisibility: RippleVisibilityCeiling;
  sensors: RippleSensorTarget[];
  exposedHardEventIds: Id[];
  bridgeAnchorIds: Id[];
}

export interface WorldConnectivityState {
  worldKey: string;
  connectedToPrimary: boolean;
  connectTick?: number;
  activeLinkKinds: ConvergenceLinkKind[];
  isPreMerge: boolean;
  isSplit: boolean;
  splitAtTick?: number;
}

export interface WorldConnectionResult {
  connected: boolean;
  link?: ConvergenceLink;
  viaHub?: boolean;
  effectiveKind?: ConvergenceLinkKind;
  reason?: 'no_convergence' | 'same_world' | 'pre_merge' | 'split' | 'no_link';
}

export interface ImpactRadiusInput {
  id: string;
  title: string;
  summary: string;
  classification?: 'HARD' | 'SOFT' | 'FREE';
  visibilityMode?: 'public' | 'restricted' | 'secret';
  actors?: readonly Id[];
  affected?: readonly Id[];
  locations?: readonly Id[];
  recordId?: string;
  isSyntheticConvergence?: boolean;
  linkKind?: ConvergenceLinkKind;
}

export interface PropagateRipplesOptions {
  includePendingInFlight?: boolean;
  /**
   * Read-only 3D spoiler preview ONLY (default `false`).
   * When `true`, also projects unsettled post-merge canonical major events (`global` / `regional`) as `isPreview: true`
   * ripples so 0-floor multi-world saves can visualize expected cross-world impact when spoilers are enabled.
   * NEVER set this in runtime `living_world`, `assessImpact`, `worldSchedule`, or blind play.
   */
  includeCanonPreview?: boolean;
  maxRipples?: number;
  policy?: HardAnchorPolicy;
}

// ---------------------------------------------------------------------------------------------
// Internal Constants & Aspect Reader

const readNatureAndSetting = aspectReader(['nature', 'setting']);

const LINK_STRENGTH: Record<ConvergenceLinkKind, number> = {
  high_tier_leak: 1,
  bridge_portal: 2,
  full_merge: 3,
};

const LINK_KIND_ORDER: readonly ConvergenceLinkKind[] = [
  'full_merge',
  'bridge_portal',
  'high_tier_leak',
];

const PLAYER_ENTITY_PREFIX = 'rt.player.';

/** Cross-genre bilingual global / world-scale upheaval vocabulary (zero copyrighted names). */
const GLOBAL_IMPACT_RE =
  /(?:灭世|毁世|世界毁灭|世界崩塌|末日|终焉|大灾变|天灾|天地异变|天崩地裂|天劫降世|灵气复苏|灵脉枯竭|界域崩塌|位面崩塌|全球|举世|全境|全国|全大陆|全星系|全宇宙|星海战争|世界大战|全面战争|全面开战|正式宣战|政权更迭|王朝覆灭|帝国崩塌|帝国解体|首都沦陷|王都陷落|核爆|核打击|核弹|轨道轰炸|行星毁灭|星际跃迁|全球停电|金融崩盘|大瘟疫|神明陨落|神战|魔神苏醒|法则改写|时空裂隙|次元崩坏|\b(?:apocalypse|apocalyptic|cataclysm|cataclysmic|doomsday|armageddon|worldwide|world-wide|global|planetary|galactic|interstellar|multiversal|realm-wide|nationwide|continent-wide|all-out\s+war|total\s+war|world\s+war|declaration\s+of\s+war|regime\s+collapse|coup\s+d'?etat|empire\s+(?:falls?|collapses?|shatters?)|capital\s+(?:falls?|destroyed)|nuclear\s+(?:strike|blast|detonation)|orbital\s+bombardment|mass\s+extinction|pandemic|reality\s+(?:shatters?|rewritten)|dimensional\s+(?:collapse|rift|breach))\b)/i;

/** Cross-genre bilingual regional / city / faction-scale upheaval vocabulary. */
const REGIONAL_IMPACT_RE =
  /(?:戒严|封城|封锁|全城|全区|跨区|大停电|大爆炸|连环爆炸|剧烈爆炸|大火|地震|海啸|风暴|暴动|骚乱|起义|叛乱|政变|攻城|围城|战役|大战|血战|激战|决战|混战|清剿|围剿|屠杀|大屠杀|灭门|覆灭|瓦解|解散|倒闭|破产|刺杀|暗杀|全城通缉|悬赏|公开处决|条约|结盟|盟约|停战|宣战|征兵|动员|紧急状态|危机爆发|异象|异变|结界破碎|阵法崩坏|秘境开启|遗迹现世|魔潮|兽潮|虫潮|星舰坠毁|空间站(?:坠毁|遇袭|失联|爆炸|陷落|危机)|财团危机|黑市动荡|新闻头条|紧急广播|公开声明|高层会议|议会表决|\b(?:lockdown|martial\s+law|curfew|blockade|siege|uprising|rebellion|riot|insurrection|battle|warfare|massacre|purge|explosion|bombing|earthquake|tsunami|catastrophe|disaster|outbreak|assassination|treaty|alliance|ceasefire|mobilization|emergency|crisis|anomaly|barrier\s+(?:shatters?|breaks?)|dungeon\s+break|monster\s+tide|starship\s+crash|blackout|citywide|city-wide|district-wide|sector-wide|regional|provincial|front-page|breaking\s+news|emergency\s+broadcast|public\s+execution|faction\s+war|guild\s+war|syndicate\s+war)\b)/i;

/** Undeniable physical cataclysm terms that cannot remain silently local even if authored secret. */
const PHYSICAL_CATACLYSM_RE =
  /(?:核爆|核打击|核弹|大爆炸|连环爆炸|剧烈爆炸|地震|海啸|天崩地裂|大灾变|天灾|灭世|毁世|世界毁灭|界域崩塌|位面崩塌|时空裂隙|次元崩坏|轨道轰炸|行星毁灭|星舰坠毁|结界破碎|阵法崩坏|坍塌|炸毁|烧毁|摧毁|末日|神战|天劫降世|\b(?:nuclear|explosion|detonation|bombing|cataclysm|earthquake|tsunami|orbital\s+bombardment|planetary|starship\s+crash|dimensional\s+(?:collapse|rift|breach)|barrier\s+(?:shatters?|breaks?)|apocalypse|doomsday|armageddon|obliterated|annihilated|demolished)\b)/i;

/** Cross-genre high-order sensory/oversight/hub organization keywords. */
const HIGH_ORDER_ORG_RE =
  /(?:观测|天文|占星|星象|议会|元老院|长老会|联盟|联合|联邦|情报|密探|暗部|影卫|枢纽|监理|监察|监管|审判|裁判|教廷|圣殿|神殿|学院|研究院|科学院|统括|中枢|指挥部|司令部|国安|安全局|异管|特调|调查局|秘仪|先知|守望|星际|帝国|朝廷|内阁|\b(?:observatory|council|senate|alliance|coalition|federation|intelligence|bureau|ministry|directorate|inquisition|academy|institute|research|nexus|hub|command|headquarters|oversight|watch|oracle|high\s+court|empire|imperial)\b)/i;

const TOKEN_STOP = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'over', 'after', 'before',
  'when', 'then', 'they', 'their', 'them', 'there', 'here', 'been', 'have', 'has', 'had',
  'were', 'was', 'are', 'will', 'would', 'about', 'under', 'above', 'within', 'between',
]);

// ---------------------------------------------------------------------------------------------
// Internal Helpers

function clamp(lo: number, hi: number, value: number): number {
  if (!Number.isFinite(value)) return lo;
  return Math.max(lo, Math.min(hi, value));
}

function stricterLinkKind(a: ConvergenceLinkKind, b: ConvergenceLinkKind): ConvergenceLinkKind {
  return LINK_STRENGTH[a] <= LINK_STRENGTH[b] ? a : b;
}

function splitTickOf(world: ConvergenceWorld | undefined): number | undefined {
  if (!world) return undefined;
  return typeof world.splitAtTick === 'number' && Number.isFinite(world.splitAtTick)
    ? world.splitAtTick
    : undefined;
}

function isWorldSplitAt(world: ConvergenceWorld | undefined, atTick: number): boolean {
  const split = splitTickOf(world);
  return split !== undefined && atTick >= split;
}

function primaryWorldOf(convergence: ConvergenceConfig): ConvergenceWorld {
  return convergence.worlds.find((w) => w.isPrimary) ?? convergence.worlds[0];
}

function connectsPair(link: ConvergenceLink, worldA: string, worldB: string): boolean {
  return (
    (link.fromWorldKey === worldA && link.toWorldKey === worldB) ||
    (link.fromWorldKey === worldB && link.toWorldKey === worldA)
  );
}

function pickBestLink(links: readonly ConvergenceLink[]): ConvergenceLink {
  let best = links[0];
  for (let i = 1; i < links.length; i++) {
    const cur = links[i];
    const diffStrength = LINK_STRENGTH[cur.kind] - LINK_STRENGTH[best.kind];
    if (diffStrength > 0) {
      best = cur;
      continue;
    }
    if (diffStrength < 0) continue;
    if (cur.atTick < best.atTick) {
      best = cur;
      continue;
    }
    if (cur.atTick === best.atTick && cur.id < best.id) {
      best = cur;
    }
  }
  return best;
}

function sortLinkKinds(kinds: Iterable<ConvergenceLinkKind>): ConvergenceLinkKind[] {
  const set = new Set(kinds);
  return LINK_KIND_ORDER.filter((k) => set.has(k));
}

function safeEntityMeta(
  pack: LoadedPack,
  state: WorldState,
  id: Id,
): { id: Id; name: string; kind: PackEntity['kind']; description: string } | null {
  const pe = pack.entities.get(id);
  if (pe) {
    return { id: pe.id, name: pe.name, kind: pe.kind, description: pe.static_description || '' };
  }
  const re = state.runtimeEntities?.get(id);
  if (re) {
    return { id: re.id, name: re.name, kind: re.kind, description: re.description || '' };
  }
  return null;
}

function isEntityAliveOrExtant(
  state: WorldState,
  id: Id,
  kind: PackEntity['kind'],
  atTick: number,
): boolean {
  const exists = factAt(state, id, 'exists', { tick: atTick });
  if (exists.known && exists.value === false) return false;
  if (kind === 'person') {
    const alive = factAt(state, id, 'alive', { tick: atTick });
    if (alive.known && alive.value === false) return false;
  }
  for (const pred of ['status', 'condition'] as const) {
    const st = factAt(state, id, pred, { tick: atTick });
    if (!st.known || typeof st.value !== 'string') continue;
    const text = st.value.normalize('NFKC').trim();
    if (!text) continue;
    if (kind === 'organization') {
      if (ORG_DISSOLVED_RE.test(text)) return false;
    } else if (TERMINAL_UNAVAILABLE_RE.test(text)) {
      return false;
    }
  }
  return true;
}

interface OrgEvalCache {
  snapshots: Map<string, { snapshot: OrgScaleSnapshot; activeMembers: number }>;
  entityEventCount: Map<Id, number>;
}

function buildEntityEventCounts(pack: LoadedPack, state: WorldState): Map<Id, number> {
  const counts = new Map<Id, number>();
  const bump = (id: Id) => counts.set(id, (counts.get(id) || 0) + 1);
  for (const ev of pack.events.values()) {
    for (const id of ev.entity_ids) bump(id);
    for (const id of ev.location_ids) bump(id);
  }
  if (state.occurrences) {
    for (const occ of state.occurrences.values()) {
      for (const id of occ.actors) bump(id);
      for (const id of occ.affected) bump(id);
      for (const id of occ.locations) bump(id);
    }
  }
  return counts;
}

function evaluateOrgScaleAt(
  pack: LoadedPack,
  state: WorldState,
  orgId: Id,
  tick: number,
  cache?: OrgEvalCache,
): { snapshot: OrgScaleSnapshot; activeMembers: number } | null {
  const meta = safeEntityMeta(pack, state, orgId);
  if (!meta || meta.kind !== 'organization') return null;

  const cacheKey = `${orgId}@${tick}`;
  if (cache?.snapshots.has(cacheKey)) {
    return cache.snapshots.get(cacheKey)!;
  }

  const existsFact = factAt(state, orgId, 'exists', { tick });
  const statusFact = factAt(state, orgId, 'status', { tick });
  const membersFact = factAt(state, orgId, 'members', { tick });
  const leaderFact = factAt(state, orgId, 'leader', { tick });

  let activeMembers = 0;
  if (membersFact.known && Array.isArray(membersFact.value)) {
    for (const mid of membersFact.value) {
      if (typeof mid === 'string' && isEntityAliveOrExtant(state, mid, 'person', tick)) {
        activeMembers++;
      }
    }
  }

  let hasActiveLeader = false;
  if (leaderFact.known && typeof leaderFact.value === 'string' && leaderFact.value.trim()) {
    hasActiveLeader = isEntityAliveOrExtant(state, leaderFact.value.trim(), 'person', tick);
  }

  const totalEvents = cache?.entityEventCount.get(orgId) ?? 0;
  const snapshot = evaluateOrgGrowth({
    orgId,
    name: meta.name,
    tick,
    exists: existsFact.known && typeof existsFact.value === 'boolean' ? existsFact.value : null,
    status: statusFact.known && typeof statusFact.value === 'string' ? statusFact.value : null,
    activeMemberCount: activeMembers,
    hasActiveLeader,
    territoryCount: 0,
    totalEvents,
    recentEvents: 0,
    visibleLoreText: meta.description,
    entries: state.orgGrowth?.get(orgId),
  });

  const result = { snapshot, activeMembers };
  if (cache) {
    cache.snapshots.set(cacheKey, result);
  }
  return result;
}

/** Check whether `personId` leads any regional+ organization at `tick` (or right before `tick` if just ended). */
function personLeadsRegionalOrgAt(
  pack: LoadedPack,
  state: WorldState,
  personId: Id,
  tick: number,
  worldFilter?: { worldKey: string; convergence: ConvergenceConfig },
  cache?: OrgEvalCache,
): boolean {
  const checkOrg = (orgId: Id): boolean => {
    if (worldFilter && worldKeyOfId(orgId, worldFilter.convergence) !== worldFilter.worldKey) return false;
    const ldrNow = factAt(state, orgId, 'leader', { tick });
    const ldrBefore = factAt(state, orgId, 'leader', { tick: tick - 1 });
    const isLeader =
      (ldrNow.known && ldrNow.value === personId) ||
      (ldrBefore.known && ldrBefore.value === personId);
    if (!isLeader) return false;
    const res = evaluateOrgScaleAt(pack, state, orgId, tick, cache);
    const prevRes = res?.snapshot.dissolved ? evaluateOrgScaleAt(pack, state, orgId, tick - 1, cache) : res;
    if (!prevRes || prevRes.snapshot.dissolved) return false;
    return (
      prevRes.snapshot.tier === 'regional' ||
      prevRes.snapshot.tier === 'continental' ||
      prevRes.snapshot.tier === 'transcendent' ||
      prevRes.activeMembers >= 4
    );
  };

  for (const pe of pack.entities.values()) {
    if (pe.kind === 'organization' && checkOrg(pe.id)) return true;
  }
  if (state.runtimeEntities) {
    for (const re of state.runtimeEntities.values()) {
      if (re.kind === 'organization' && checkOrg(re.id)) return true;
    }
  }
  return false;
}

function resolveAnchorEntityId(
  pack: LoadedPack,
  state: WorldState,
  anchor: ConvergenceEntityAnchor,
  convergence: ConvergenceConfig,
): Id | null {
  if (pack.entities.has(anchor.entityId) || state.runtimeEntities?.has(anchor.entityId)) {
    return anchor.entityId;
  }
  const primaryKey = primaryWorldOf(convergence).worldKey;
  if (anchor.worldKey && anchor.worldKey !== primaryKey) {
    const prefixed = `w_${anchor.worldKey}__${anchor.entityId}`;
    if (pack.entities.has(prefixed) || state.runtimeEntities?.has(prefixed)) {
      return prefixed;
    }
  }
  return null;
}

function extractTokens(text: string): Set<string> {
  const norm = String(text || '').normalize('NFKC').toLowerCase();
  const out = new Set<string>();
  for (const w of norm.match(/[a-z0-9]{3,}/g) || []) {
    if (!TOKEN_STOP.has(w)) out.add(w);
  }
  const cjk = norm.replace(/[^\u3400-\u9fff\u3040-\u30ff]/g, ' ');
  for (const seg of cjk.split(/\s+/)) {
    if (seg.length < 2) continue;
    for (let i = 0; i + 1 < seg.length; i++) {
      out.add(seg.slice(i, i + 2));
    }
  }
  return out;
}

function trimSummary(text: string, maxLen = 220): string {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

function sanitizeIdPart(raw: string): string {
  return String(raw || 'x')
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '') || 'x';
}

function inferOccurrenceWorldKey(
  occ: OccurrenceEntry,
  convergence: ConvergenceConfig,
): string | null {
  if (occ.packEventId) {
    if (isSyntheticConvergenceId(occ.packEventId)) return null;
    const wk = worldKeyOfId(occ.packEventId, convergence);
    return wk === 'cross' ? null : wk;
  }

  const primaryKey = primaryWorldOf(convergence).worldKey;
  const validKeys = new Set(convergence.worlds.map((w) => w.worldKey));

  const pickFromIds = (ids: readonly Id[], ignorePlayer: boolean): string | null => {
    const counts = new Map<string, number>();
    for (const id of ids) {
      if (!id || isSyntheticConvergenceId(id)) continue;
      if (ignorePlayer && id.startsWith(PLAYER_ENTITY_PREFIX)) continue;
      const wk = worldKeyOfId(id, convergence);
      if (wk === 'cross' || !validKeys.has(wk)) continue;
      counts.set(wk, (counts.get(wk) || 0) + 1);
    }
    if (!counts.size) return null;
    // Prefer the most frequent world; tie-break non-primary over primary (e.g. player visiting another world),
    // then config order for determinism.
    const order = new Map(convergence.worlds.map((w, idx) => [w.worldKey, idx]));
    let bestKey: string | null = null;
    let bestCount = -1;
    for (const [wk, cnt] of counts) {
      if (cnt > bestCount) {
        bestKey = wk;
        bestCount = cnt;
      } else if (cnt === bestCount && bestKey !== null) {
        const curSec = wk !== primaryKey ? 1 : 0;
        const bestSec = bestKey !== primaryKey ? 1 : 0;
        if (curSec > bestSec || (curSec === bestSec && (order.get(wk) ?? 99) < (order.get(bestKey) ?? 99))) {
          bestKey = wk;
        }
      }
    }
    return bestKey;
  };

  return (
    pickFromIds(occ.locations || [], false) ||
    pickFromIds([...(occ.actors || []), ...(occ.affected || [])], true) ||
    pickFromIds([...(occ.actors || []), ...(occ.affected || [])], false) ||
    primaryKey
  );
}

// ---------------------------------------------------------------------------------------------
// 1. World Connectivity Graph Evaluation

/** Evaluate each world's connectivity to the primary world, earliest connectTick, pre-merge status, and split status at `nowTick`. */
export function evaluateWorldConnectivity(
  convergence: ConvergenceConfig | null | undefined,
  nowTick: number,
): Map<string, WorldConnectivityState> {
  const out = new Map<string, WorldConnectivityState>();
  if (!convergence || !Array.isArray(convergence.worlds) || !convergence.worlds.length) {
    return out;
  }

  const worldByKey = new Map(convergence.worlds.map((w) => [w.worldKey, w]));
  const primary = primaryWorldOf(convergence);
  const primaryKey = primary.worldKey;
  const links = Array.isArray(convergence.links) ? convergence.links : [];

  // 1. Compute structural earliest connectTick from primary via minimax path over links.
  const earliest = new Map<string, number>();
  earliest.set(primaryKey, -Infinity);
  const unvisited = new Set(convergence.worlds.map((w) => w.worldKey));

  while (unvisited.size > 0) {
    let curKey: string | null = null;
    let curVal = Infinity;
    for (const wk of unvisited) {
      const v = earliest.get(wk);
      if (v !== undefined && v < curVal) {
        curVal = v;
        curKey = wk;
      } else if (v === -Infinity && curVal > -Infinity) {
        curVal = -Infinity;
        curKey = wk;
      }
    }
    if (curKey === null) break;
    unvisited.delete(curKey);
    const curWorld = worldByKey.get(curKey);
    const curSplit = splitTickOf(curWorld);

    for (const l of links) {
      if (l.fromWorldKey !== curKey && l.toWorldKey !== curKey) continue;
      const otherKey: string = l.fromWorldKey === curKey ? l.toWorldKey : l.fromWorldKey;
      if (otherKey === curKey || !worldByKey.has(otherKey)) continue;
      if (typeof l.atTick !== 'number' || !Number.isFinite(l.atTick)) continue;
      const cand = Math.max(curVal, l.atTick);
      const otherSplit = splitTickOf(worldByKey.get(otherKey));
      // A link cannot establish a connection if either side had already split at or before `cand`.
      if (curSplit !== undefined && cand >= curSplit) continue;
      if (otherSplit !== undefined && cand >= otherSplit) continue;
      const prev = earliest.get(otherKey);
      if (prev === undefined || cand < prev) {
        earliest.set(otherKey, cand);
      }
    }
  }

  // 2. Compute live connectivity to primary at `nowTick` via BFS over active, non-split links.
  const liveConnected = new Set<string>();
  const activeKindsByWorld = new Map<string, Set<ConvergenceLinkKind>>();
  for (const w of convergence.worlds) activeKindsByWorld.set(w.worldKey, new Set());

  if (!isWorldSplitAt(primary, nowTick)) {
    liveConnected.add(primaryKey);
    const queue: string[] = [primaryKey];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const l of links) {
        if (l.fromWorldKey !== cur && l.toWorldKey !== cur) continue;
        const other: string = l.fromWorldKey === cur ? l.toWorldKey : l.fromWorldKey;
        if (other === cur || !worldByKey.has(other)) continue;
        if (l.atTick > nowTick) continue;
        if (isWorldSplitAt(worldByKey.get(cur), nowTick) || isWorldSplitAt(worldByKey.get(other), nowTick)) {
          continue;
        }
        activeKindsByWorld.get(cur)!.add(l.kind);
        activeKindsByWorld.get(other)!.add(l.kind);
        if (!liveConnected.has(other)) {
          liveConnected.add(other);
          queue.push(other);
        }
      }
    }
  }

  // Also record active link kinds for any active non-split direct links between two non-primary worlds.
  for (const l of links) {
    if (l.fromWorldKey === l.toWorldKey) continue;
    const wa = worldByKey.get(l.fromWorldKey);
    const wb = worldByKey.get(l.toWorldKey);
    if (!wa || !wb || l.atTick > nowTick) continue;
    if (isWorldSplitAt(wa, nowTick) || isWorldSplitAt(wb, nowTick)) continue;
    activeKindsByWorld.get(wa.worldKey)!.add(l.kind);
    activeKindsByWorld.get(wb.worldKey)!.add(l.kind);
  }

  for (const w of convergence.worlds) {
    const splitAtTick = splitTickOf(w);
    const isSplit = splitAtTick !== undefined && nowTick >= splitAtTick;
    const rawConnect = earliest.get(w.worldKey);
    const connectTick =
      !w.isPrimary && rawConnect !== undefined && Number.isFinite(rawConnect) ? rawConnect : undefined;
    const isPreMerge = !w.isPrimary && (connectTick === undefined || nowTick < connectTick);
    const connectedToPrimary = w.isPrimary ? true : !isSplit && !isPreMerge && liveConnected.has(w.worldKey);
    const activeLinkKinds = isSplit ? [] : sortLinkKinds(activeKindsByWorld.get(w.worldKey) || []);

    out.set(w.worldKey, {
      worldKey: w.worldKey,
      connectedToPrimary,
      ...(connectTick !== undefined ? { connectTick } : {}),
      activeLinkKinds,
      isPreMerge,
      isSplit,
      ...(splitAtTick !== undefined ? { splitAtTick } : {}),
    });
  }

  return out;
}

// ---------------------------------------------------------------------------------------------
// 2. Strict Pre-Merge Guard

/**
 * True when `worldKey` is a secondary world that has not yet merged at `atTick`
 * (including the entire omen window strictly before `connectTick`).
 * Always returns `false` for single-world campaigns, primary worlds, and synthetic `'cross'`.
 */
export function isWorldPreMergeAt(
  convergence: ConvergenceConfig | null | undefined,
  worldKey: string,
  atTick: number,
): boolean {
  if (!convergence || !Array.isArray(convergence.worlds) || convergence.worlds.length <= 1) {
    return false;
  }
  if (!worldKey || worldKey === 'cross') return false;
  const target = convergence.worlds.find((w) => w.worldKey === worldKey);
  if (!target || target.isPrimary) return false;
  const conn = evaluateWorldConnectivity(convergence, atTick).get(worldKey);
  return conn ? conn.isPreMerge : true;
}

// ---------------------------------------------------------------------------------------------
// 3. Pairwise Connectivity (Direct + 2-Hop via Primary Hub)

interface InternalConnectionDetail extends WorldConnectionResult {
  hubLegA?: ConvergenceLink;
  hubLegB?: ConvergenceLink;
  effectiveSplitTick?: number;
}

function resolveConnectionDetail(
  convergence: ConvergenceConfig | null | undefined,
  worldA: string,
  worldB: string,
  atTick: number,
): InternalConnectionDetail {
  if (!convergence || !Array.isArray(convergence.worlds) || convergence.worlds.length <= 1) {
    return { connected: false, reason: 'no_convergence' };
  }
  if (worldA === worldB) {
    return { connected: false, reason: 'same_world' };
  }
  const wA = convergence.worlds.find((w) => w.worldKey === worldA);
  const wB = convergence.worlds.find((w) => w.worldKey === worldB);
  if (!wA || !wB) {
    return { connected: false, reason: 'no_link' };
  }

  const splitA = splitTickOf(wA);
  const splitB = splitTickOf(wB);
  const links = Array.isArray(convergence.links) ? convergence.links : [];
  const directLinks = links.filter((l) => connectsPair(l, worldA, worldB));

  const primary = primaryWorldOf(convergence);
  const hubKey = primary.worldKey;
  const splitHub = splitTickOf(primary);
  const canUseHub = worldA !== hubKey && worldB !== hubKey;
  const linksA = canUseHub ? links.filter((l) => connectsPair(l, worldA, hubKey)) : [];
  const linksB = canUseHub ? links.filter((l) => connectsPair(l, worldB, hubKey)) : [];
  const hasTwoHopRoute = canUseHub && linksA.length > 0 && linksB.length > 0;

  if ((splitA !== undefined && atTick >= splitA) || (splitB !== undefined && atTick >= splitB)) {
    return { connected: false, reason: 'split' };
  }

  // Prefer direct active link when available.
  const activeDirect = directLinks.filter((l) => l.atTick <= atTick);
  if (activeDirect.length > 0) {
    const best = pickBestLink(activeDirect);
    const effSplit = Math.min(splitA ?? Infinity, splitB ?? Infinity);
    return {
      connected: true,
      link: best,
      viaHub: false,
      effectiveKind: best.kind,
      ...(Number.isFinite(effSplit) ? { effectiveSplitTick: effSplit } : {}),
    };
  }

  // Fall back to 2-hop connection via primary world hub (stricter link kind wins).
  if (hasTwoHopRoute) {
    if (splitHub !== undefined && atTick >= splitHub) {
      return { connected: false, reason: directLinks.length > 0 ? 'pre_merge' : 'split' };
    }
    const activeA = linksA.filter((l) => l.atTick <= atTick);
    const activeB = linksB.filter((l) => l.atTick <= atTick);
    if (activeA.length > 0 && activeB.length > 0) {
      const bestA = pickBestLink(activeA);
      const bestB = pickBestLink(activeB);
      const effSplit = Math.min(splitA ?? Infinity, splitB ?? Infinity, splitHub ?? Infinity);
      return {
        connected: true,
        link: bestB,
        viaHub: true,
        effectiveKind: stricterLinkKind(bestA.kind, bestB.kind),
        hubLegA: bestA,
        hubLegB: bestB,
        ...(Number.isFinite(effSplit) ? { effectiveSplitTick: effSplit } : {}),
      };
    }
  }

  if (directLinks.length > 0 || hasTwoHopRoute) {
    return { connected: false, reason: 'pre_merge' };
  }
  return { connected: false, reason: 'no_link' };
}

/**
 * Determine whether `worldA` and `worldB` are connected at `atTick` via a direct link
 * or a 2-hop route through the primary world hub (`high_tier_leak < bridge_portal < full_merge`).
 */
export function areWorldsConnectedAt(
  convergence: ConvergenceConfig | null | undefined,
  worldA: string,
  worldB: string,
  atTick: number,
): WorldConnectionResult {
  const detail = resolveConnectionDetail(convergence, worldA, worldB, atTick);
  if (!detail.connected) {
    return { connected: false, ...(detail.reason ? { reason: detail.reason } : {}) };
  }
  return {
    connected: true,
    ...(detail.link ? { link: detail.link } : {}),
    ...(detail.viaHub !== undefined ? { viaHub: detail.viaHub } : {}),
    ...(detail.effectiveKind ? { effectiveKind: detail.effectiveKind } : {}),
  };
}

// ---------------------------------------------------------------------------------------------
// 4. Cross-Genre 0-Cost Impact Radius Classifier

function classifyImpactRadiusInternal(
  pack: LoadedPack,
  state: WorldState,
  input: ImpactRadiusInput,
  evalTick: number,
  orgCache?: OrgEvalCache,
): ImpactRadiusAssessment {
  let score = 0;
  const reasons: string[] = [];

  const text = `${input.title || ''}\n${input.summary || ''}`.normalize('NFKC').trim();
  const isSynth = Boolean(input.isSyntheticConvergence || isSyntheticConvergenceId(input.id));
  const visMode = input.visibilityMode ?? 'public';

  // 1. Synthetic convergence topology events.
  if (isSynth) {
    if (input.linkKind === 'full_merge') {
      score += 7;
      reasons.push('跨界全面合流节点(+7)');
    } else if (input.linkKind === 'bridge_portal') {
      score += 4;
      reasons.push('跨界通道节点(+4)');
    } else if (input.linkKind === 'high_tier_leak') {
      score += 3;
      reasons.push('跨界高阶渗漏节点(+3)');
    } else {
      score += 4;
      reasons.push('跨界拓扑事件(+4)');
    }
  }

  // 2. Canonical classification & visibility structural weight.
  if (input.classification === 'HARD') {
    if (visMode === 'public') {
      score += 3;
      reasons.push('公开硬锚点事件(+3)');
    } else if (visMode === 'restricted') {
      score += 2;
      reasons.push('受限硬锚点事件(+2)');
    } else {
      score += 1;
      reasons.push('隐秘硬锚点事件(+1)');
    }
  } else if (input.classification === 'SOFT' && visMode === 'public') {
    score += 1;
    reasons.push('公开软主线事件(+1)');
  }

  // 3. Entity, organization scale, and spatial footprint signals (collected first; org/headcount/location
  //    weights act STRICTLY as amplifiers once a substantive shock signal is present — never alone on daily life).
  const actorsAndAffected = uniq([...(input.actors || []), ...(input.affected || [])].filter(Boolean));
  const locations = uniq((input.locations || []).filter(Boolean));
  const allEntities = uniq([...actorsAndAffected, ...locations]);

  let hasWorldEntity = false;
  let orgCount = 0;
  let maxOrgBoost = 0;
  let maxOrgLabel = '';

  for (const eid of allEntities) {
    const meta = safeEntityMeta(pack, state, eid);
    if (!meta) continue;
    if (meta.kind === 'world' && !isSyntheticConvergenceId(eid)) {
      hasWorldEntity = true;
    } else if (meta.kind === 'organization') {
      orgCount++;
      const curEval = evaluateOrgScaleAt(pack, state, eid, evalTick, orgCache);
      const evalRes = curEval?.snapshot.dissolved
        ? (evaluateOrgScaleAt(pack, state, eid, evalTick - 1, orgCache) ?? curEval)
        : curEval;
      if (evalRes) {
        const { snapshot, activeMembers } = evalRes;
        if (snapshot.tier === 'transcendent' || snapshot.tier === 'continental' || activeMembers >= 8) {
          if (maxOrgBoost < 3) {
            maxOrgBoost = 3;
            maxOrgLabel = `${meta.name}[${snapshot.tier}]`;
          }
        } else if (snapshot.tier === 'regional' || activeMembers >= 4) {
          if (maxOrgBoost < 2) {
            maxOrgBoost = 2;
            maxOrgLabel = `${meta.name}[${snapshot.tier}]`;
          }
        }
      }
    }
  }

  // 4. Ledger record & occurrence outcome structural shock (terminal unavailability / org dissolution / tier drop).
  const rec = input.recordId ? state.recordById?.get(input.recordId) : undefined;
  const occ = state.occurrences?.get(input.id);
  const deltas: FactDelta[] = [
    ...(rec?.factsSetOrUnset || []),
    ...(occ && occ.recordId !== rec?.recordId ? occ.outcome || [] : []),
  ];

  let structuralShock = 0;
  let structuralShockReason = '';
  for (const d of deltas) {
    if (d.op !== 'set') continue;
    const meta = safeEntityMeta(pack, state, d.entity_id);
    const kind = meta?.kind ?? 'other';
    const isTerminal =
      ((d.predicate === 'alive' || d.predicate === 'exists') && d.value === false) ||
      ((d.predicate === 'status' || d.predicate === 'condition') &&
        typeof d.value === 'string' &&
        (kind === 'organization' ? ORG_DISSOLVED_RE.test(d.value) : TERMINAL_UNAVAILABLE_RE.test(d.value)));
    if (!isTerminal) continue;

    if (kind === 'organization' || kind === 'place' || kind === 'world') {
      if (structuralShock < 4) {
        structuralShock = 4;
        structuralShockReason = `导致${meta?.name || d.entity_id}终态覆灭/摧毁(+4)`;
      }
    } else if (kind === 'person') {
      const leadsBig = personLeadsRegionalOrgAt(pack, state, d.entity_id, evalTick, undefined, orgCache);
      const pts = leadsBig ? 3 : 2;
      if (structuralShock < pts) {
        structuralShock = pts;
        structuralShockReason = `导致人物终态不可用:${meta?.name || d.entity_id}(+${pts})`;
      }
    }
  }

  if (rec?.orgGrowth?.length) {
    for (const og of rec.orgGrowth) {
      if (og.mode === 'dissolve') {
        if (structuralShock < 4) {
          structuralShock = 4;
          structuralShockReason = `引发组织解体:${og.orgId}(+4)`;
        }
      } else if (
        (og.mode === 'delta' && typeof og.weightDelta === 'number' && Math.abs(og.weightDelta) >= 15) ||
        (og.mode === 'set' && (og.tier === 'continental' || og.tier === 'transcendent' || og.tier === 'nascent'))
      ) {
        if (structuralShock < 3) {
          structuralShock = 3;
          structuralShockReason = `引发组织体量剧变:${og.orgId}(+3)`;
        }
      }
    }
  }

  if (structuralShock > 0) {
    score += structuralShock;
    reasons.push(structuralShockReason);
  }

  // 5. Bilingual cross-genre magnitude vocabulary.
  const hasGlobalLex = Boolean(text) && GLOBAL_IMPACT_RE.test(text);
  const hasRegionalLex = !hasGlobalLex && Boolean(text) && REGIONAL_IMPACT_RE.test(text);
  if (hasGlobalLex) {
    score += 6;
    reasons.push('命中全境/世界级量级词表(+6)');
  } else if (hasRegionalLex) {
    score += 3;
    reasons.push('命中区域/势力级量级词表(+3)');
  }

  // Substantive shock gate: ordinary daily events mentioning a large organization, multiple people, or
  // multiple places without any real shock signal MUST remain strictly `local` (0 cross-world ripples).
  const hasWorldPublicShock = hasWorldEntity && visMode === 'public';
  if (hasWorldPublicShock) {
    score += 3;
    reasons.push('牵涉世界级主体(+3)');
  }

  const hasSubstantiveShock =
    isSynth
    || input.classification === 'HARD'
    || structuralShock > 0
    || hasGlobalLex
    || hasRegionalLex
    || hasWorldPublicShock;

  if (hasSubstantiveShock) {
    if (maxOrgBoost > 0) {
      score += maxOrgBoost;
      reasons.push(`牵涉大中型组织:${maxOrgLabel}(+${maxOrgBoost})`);
    }
    if (orgCount >= 2) {
      score += 1;
      reasons.push(`多势力联动:${orgCount}家(+1)`);
    }
    if (locations.length >= 3) {
      score += 2;
      reasons.push(`波及多处地点:${locations.length}处(+2)`);
    } else if (locations.length >= 2) {
      score += 1;
      reasons.push(`跨地点事件:${locations.length}处(+1)`);
    }
    if (actorsAndAffected.length >= 8) {
      score += 2;
      reasons.push(`大规模参与实体:${actorsAndAffected.length}个(+2)`);
    } else if (actorsAndAffected.length >= 5) {
      score += 1;
      reasons.push(`较多参与实体:${actorsAndAffected.length}个(+1)`);
    }
  } else {
    score = Math.min(score, 2);
    if (maxOrgBoost > 0 || orgCount >= 2 || locations.length >= 2 || actorsAndAffected.length >= 5) {
      reasons.push('无实质剧变信号（大组织/多人不单独触发跨界，封顶局部）');
    }
  }

  let radius: ImpactRadius = hasSubstantiveShock
    ? (score >= 6 ? 'global' : score >= 3 ? 'regional' : 'local')
    : 'local';

  // 6. Strict secrecy guard: purely secret events with no undeniable physical cataclysm clamp back to local.
  const hasPhysicalCataclysm = Boolean(text) && PHYSICAL_CATACLYSM_RE.test(text);
  if (visMode === 'secret' && !hasPhysicalCataclysm && !isSynth) {
    radius = 'local';
    reasons.push('私密事件且无物理巨变，压回局部');
  }

  return {
    radius,
    score,
    basis: reasons.length ? reasons.join('；') : '常规局部事件',
  };
}

/** Classify an event's cross-world impact radius (`local` | `regional` | `global`) deterministically at 0 cost. */
export function classifyImpactRadius(
  pack: LoadedPack,
  state: WorldState,
  input: ImpactRadiusInput,
): ImpactRadiusAssessment {
  const evalTick = state.clock?.lo ?? 0;
  return classifyImpactRadiusInternal(pack, state, input, evalTick);
}

// ---------------------------------------------------------------------------------------------
// 5. High-Perception Target World Sensor Selection

interface ScoredSensor extends RippleSensorTarget {
  weight: number;
  isPerceiver: boolean;
}

function findHighPerceptionSensorsInternal(
  pack: LoadedPack,
  state: WorldState,
  targetWorldKey: string,
  convergence: ConvergenceConfig,
  atTick: number,
  link: ConvergenceLink,
  effectiveKind: ConvergenceLinkKind,
  limit: number,
  orgCache?: OrgEvalCache,
  extraAnchors?: readonly ConvergenceEntityAnchor[],
): { sensors: RippleSensorTarget[]; hasPerceiver: boolean } {
  const cap = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 3;
  if (cap === 0 || !convergence?.worlds?.length) {
    return { sensors: [], hasPerceiver: false };
  }

  const byId = new Map<Id, ScoredSensor>();
  const register = (cand: ScoredSensor) => {
    const prev = byId.get(cand.entityId);
    if (!prev || cand.weight > prev.weight) {
      byId.set(cand.entityId, cand);
    }
  };

  const aspectSrc = { pack, state };
  const allAnchors = [...(link.anchors || []), ...(extraAnchors || [])];

  // Tier 1: explicit link anchors belonging to targetWorldKey.
  for (const a of allAnchors) {
    const resolvedId = resolveAnchorEntityId(pack, state, a, convergence);
    if (!resolvedId) continue;
    const wk = a.worldKey || worldKeyOfId(resolvedId, convergence);
    if (wk !== targetWorldKey && worldKeyOfId(resolvedId, convergence) !== targetWorldKey) continue;
    const meta = safeEntityMeta(pack, state, resolvedId);
    if (!meta) continue;
    if (meta.kind !== 'person' && meta.kind !== 'organization' && meta.kind !== 'place') continue;
    if (!isEntityAliveOrExtant(state, resolvedId, meta.kind, atTick)) continue;
    register({
      entityId: resolvedId,
      name: meta.name,
      kind: meta.kind,
      reason: `跨界锚点（${a.label || link.title || link.id}）`,
      weight: 100,
      isPerceiver: false,
    });
  }

  // Collect all candidate entities belonging to targetWorldKey.
  const targetEntities: { id: Id; name: string; kind: 'person' | 'organization' | 'place'; description: string }[] = [];
  const seenIds = new Set<Id>();

  const collectEntity = (id: Id, name: string, kind: PackEntity['kind'], description: string) => {
    if (seenIds.has(id) || isSyntheticConvergenceId(id)) return;
    if (kind !== 'person' && kind !== 'organization' && kind !== 'place') return;
    if (worldKeyOfId(id, convergence) !== targetWorldKey) return;
    if (!isEntityAliveOrExtant(state, id, kind, atTick)) return;
    seenIds.add(id);
    targetEntities.push({ id, name, kind, description });
  };

  for (const pe of pack.entities.values()) {
    collectEntity(pe.id, pe.name, pe.kind, pe.static_description || '');
  }
  if (state.runtimeEntities) {
    for (const re of state.runtimeEntities.values()) {
      collectEntity(re.id, re.name, re.kind, re.description || '');
    }
  }

  const eventCounts = orgCache?.entityEventCount ?? buildEntityEventCounts(pack, state);
  const fallbackCandidates: ScoredSensor[] = [];

  for (const ent of targetEntities) {
    // Tier 2: alive person with active `nature.perceives.kinds.length > 0` via aspectReader.
    if (ent.kind === 'person') {
      const read = readNatureAndSetting(aspectSrc, ent.id);
      const kinds = read.nature?.version?.perceives?.kinds || [];
      if (kinds.length > 0) {
        register({
          entityId: ent.id,
          name: ent.name,
          kind: 'person',
          reason: `高感知者（感知：${kinds.join('/')}）`,
          weight: 80 + Math.min(14, kinds.length * 2),
          isPerceiver: true,
        });
      }
      continue;
    }

    // Tier 3: large/medium or high-order organizations in targetWorldKey.
    if (ent.kind === 'organization') {
      const evalRes = evaluateOrgScaleAt(pack, state, ent.id, atTick, orgCache);
      const snapshot = evalRes?.snapshot;
      const activeMembers = evalRes?.activeMembers ?? 0;
      if (snapshot?.dissolved) continue;

      const isHighOrderName = HIGH_ORDER_ORG_RE.test(`${ent.name}\n${ent.description}`);
      const isColossus = snapshot?.tier === 'continental' || snapshot?.tier === 'transcendent';
      const isRegional = snapshot?.tier === 'regional';

      if (effectiveKind === 'high_tier_leak') {
        // Strict high-perception / high-order gate for high_tier_leak: no ordinary civic guild fallback.
        if (isHighOrderName || isColossus || activeMembers >= 6) {
          const reasonTag = isHighOrderName
            ? '高阶观测/枢纽机构'
            : isColossus
              ? `顶级势力（${snapshot!.tier}）`
              : `大型组织（成员${activeMembers}）`;
          register({
            entityId: ent.id,
            name: ent.name,
            kind: 'organization',
            reason: reasonTag,
            weight: 60 + (isHighOrderName ? 12 : 0) + (isColossus ? 8 : 0) + Math.min(6, activeMembers),
            isPerceiver: false,
          });
        }
      } else {
        if (isHighOrderName || isColossus || isRegional || activeMembers >= 4) {
          const reasonTag = isHighOrderName
            ? '高阶观测/枢纽机构'
            : isColossus
              ? `大型势力（${snapshot!.tier}）`
              : isRegional
                ? '区域级组织'
                : `主力组织（成员${activeMembers}）`;
          register({
            entityId: ent.id,
            name: ent.name,
            kind: 'organization',
            reason: reasonTag,
            weight:
              55 +
              (isHighOrderName ? 12 : 0) +
              (isColossus ? 10 : isRegional ? 5 : 0) +
              Math.min(6, activeMembers),
            isPerceiver: false,
          });
        } else {
          fallbackCandidates.push({
            entityId: ent.id,
            name: ent.name,
            kind: 'organization',
            reason: '目标世界前排组织',
            weight: 25 + Math.min(10, eventCounts.get(ent.id) || 0),
            isPerceiver: false,
          });
        }
      }
      continue;
    }

    // Tier 4 fallback places (only used for full_merge / bridge_portal).
    if (ent.kind === 'place' && effectiveKind !== 'high_tier_leak') {
      fallbackCandidates.push({
        entityId: ent.id,
        name: ent.name,
        kind: 'place',
        reason: '目标世界核心地标',
        weight: 15 + Math.min(10, eventCounts.get(ent.id) || 0),
        isPerceiver: false,
      });
    }
  }

  // Tier 4 fallback: only fill remaining slots for full_merge / bridge_portal when strict tiers yield < cap.
  if (effectiveKind !== 'high_tier_leak' && byId.size < cap && fallbackCandidates.length > 0) {
    fallbackCandidates.sort((a, b) => b.weight - a.weight || a.entityId.localeCompare(b.entityId));
    for (const fb of fallbackCandidates) {
      if (byId.size >= cap) break;
      register(fb);
    }
  }

  const ranked = [...byId.values()]
    .sort((a, b) => b.weight - a.weight || a.entityId.localeCompare(b.entityId))
    .slice(0, cap);

  return {
    sensors: ranked.map(({ entityId, name, kind, reason }) => ({ entityId, name, kind, reason })),
    hasPerceiver: ranked.some((s) => s.isPerceiver),
  };
}

/** Deterministically select up to `limit` (default 3) high-perception sensor targets in `targetWorldKey`. */
export function findHighPerceptionSensors(
  pack: LoadedPack,
  state: WorldState,
  targetWorldKey: string,
  convergence: ConvergenceConfig,
  atTick: number,
  link: ConvergenceLink,
  limit = 3,
): RippleSensorTarget[] {
  return findHighPerceptionSensorsInternal(
    pack,
    state,
    targetWorldKey,
    convergence,
    atTick,
    link,
    link.kind,
    limit,
  ).sensors;
}

// ---------------------------------------------------------------------------------------------
// 6. Cross-World Ripple Propagation Engine

function computeDelayMinutes(args: {
  linkKind: ConvergenceLinkKind;
  radius: ImpactRadius;
  impactScore: number;
  touchesAnchor: boolean;
  viaHub: boolean;
  hasPerceiverSensor: boolean;
}): number {
  const { linkKind, radius, impactScore, touchesAnchor, viaHub, hasPerceiverSensor } = args;
  if (linkKind === 'full_merge') {
    if (radius === 'global') {
      const raw = 45 - (impactScore >= 8 ? 15 : 0) - (touchesAnchor ? 10 : 0) + (viaHub ? 15 : 0);
      return clamp(15, 60, raw);
    }
    // regional
    const raw = 120 - (impactScore >= 5 ? 30 : 0) - (touchesAnchor ? 30 : 0) + (viaHub ? 45 : 0);
    return clamp(60, 180, raw);
  }
  if (linkKind === 'bridge_portal') {
    if (radius === 'local') return 60;
    if (radius === 'regional') {
      const raw = 240 - (touchesAnchor ? 90 : 0) - (impactScore >= 5 ? 30 : 0) + (viaHub ? 60 : 0);
      return clamp(120, 360, raw);
    }
    // global
    const raw = 150 - (touchesAnchor ? 60 : 0) - (impactScore >= 8 ? 30 : 0) + (viaHub ? 60 : 0);
    return clamp(60, 240, raw);
  }
  // high_tier_leak + global
  const raw =
    480 -
    (touchesAnchor ? 180 : 0) -
    (hasPerceiverSensor ? 120 : 0) -
    (impactScore >= 8 ? 60 : 0) +
    (viaHub ? 120 : 0);
  return clamp(180, 720, raw);
}

function findExposedHardAnchors(args: {
  targetWorldKey: string;
  convergence: ConvergenceConfig;
  pendingByWorld: Map<string, Candidate[]>;
  arrivalTick: number;
  nowTick: number;
  sensors: readonly RippleSensorTarget[];
  bridgeAnchorIds: readonly Id[];
  sourceTokens: ReadonlySet<string>;
  state: WorldState;
}): Id[] {
  const {
    targetWorldKey,
    pendingByWorld,
    arrivalTick,
    nowTick,
    sensors,
    bridgeAnchorIds,
    sourceTokens,
    state,
  } = args;

  const list = pendingByWorld.get(targetWorldKey);
  if (!list || !list.length) return [];

  const sensorIdSet = new Set(sensors.map((s) => s.entityId));
  const anchorIdSet = new Set(bridgeAnchorIds);

  // Also expand sensor organizations via members/leader facts so a sensor leader connects to their org's HARD anchors.
  const relatedEntityIds = new Set<Id>();
  const evalTick = Math.min(nowTick, arrivalTick);
  for (const s of sensors) {
    if (s.kind === 'organization') {
      const mem = factAt(state, s.entityId, 'members', { tick: evalTick });
      if (mem.known && Array.isArray(mem.value)) {
        for (const m of mem.value) if (typeof m === 'string') relatedEntityIds.add(m);
      }
      const ldr = factAt(state, s.entityId, 'leader', { tick: evalTick });
      if (ldr.known && typeof ldr.value === 'string') relatedEntityIds.add(ldr.value);
    }
  }

  const scored: { eventId: Id; relevance: number; lo: number }[] = [];
  for (const c of list) {
    // Only unsettled future HARD events whose deadline lies within the ripple's forward light cone.
    if (c.hi < arrivalTick || c.hi < nowTick) continue;

    const ev = c.event;
    const evEntities = new Set<Id>([
      ...ev.entity_ids,
      ...ev.location_ids,
      ...(ev.cast || []).map((cm) => cm.entity_id),
    ]);

    let relevance = 0;
    for (const eid of evEntities) {
      if (sensorIdSet.has(eid)) {
        relevance += 4;
        break;
      }
    }
    for (const eid of evEntities) {
      if (anchorIdSet.has(eid)) {
        relevance += 3;
        break;
      }
    }
    if (relatedEntityIds.size > 0) {
      for (const eid of evEntities) {
        if (relatedEntityIds.has(eid)) {
          relevance += 2;
          break;
        }
      }
    }

    if (sourceTokens.size > 0) {
      const evTokens = extractTokens(`${ev.title} ${ev.summary} ${ev.required_description || ''}`);
      let shared = 0;
      for (const t of sourceTokens) {
        if (evTokens.has(t)) {
          shared++;
          if (shared >= 2) break;
        }
      }
      if (shared >= 2) relevance += 2;
      else if (shared === 1) relevance += 1;
    }

    if (relevance > 0) {
      scored.push({ eventId: ev.id, relevance, lo: c.lo });
    }
  }

  scored.sort((a, b) => b.relevance - a.relevance || a.lo - b.lo || a.eventId.localeCompare(b.eventId));
  return scored.slice(0, 4).map((s) => s.eventId);
}

/**
 * Propagate 0-cost deterministic cross-world ripples from real occurred events (`o.time.lo <= nowTick`)
 * across active convergence topology links, enforcing strict pre-merge isolation and post-split heritage preservation.
 */
export function propagateCrossWorldRipples(
  pack: LoadedPack,
  state: WorldState,
  convergence: ConvergenceConfig | null | undefined,
  nowTick: number,
  opts?: PropagateRipplesOptions,
): CrossWorldRipple[] {
  if (!convergence || !Array.isArray(convergence.worlds) || convergence.worlds.length <= 1) {
    return [];
  }
  const maxRipples =
    typeof opts?.maxRipples === 'number' && Number.isFinite(opts.maxRipples)
      ? Math.max(0, Math.floor(opts.maxRipples))
      : 16;
  if (maxRipples === 0) return [];

  const includePendingInFlight = Boolean(opts?.includePendingInFlight);
  const includeCanonPreview = Boolean(opts?.includeCanonPreview);
  const policy: HardAnchorPolicy = opts?.policy ?? 'causal';

  const hasRegionalOrgInEntities = (
    entityIds: readonly Id[],
    sourceWorldKey: string,
    evalTick: number,
  ): boolean => {
    for (const eid of entityIds) {
      const meta = safeEntityMeta(pack, state, eid);
      if (!meta) continue;
      if (meta.kind === 'organization') {
        const curRes = evaluateOrgScaleAt(pack, state, eid, evalTick, orgCache);
        const res = curRes?.snapshot.dissolved
          ? (evaluateOrgScaleAt(pack, state, eid, evalTick - 1, orgCache) ?? curRes)
          : curRes;
        if (
          res &&
          !res.snapshot.dissolved &&
          (res.snapshot.tier === 'regional' ||
            res.snapshot.tier === 'continental' ||
            res.snapshot.tier === 'transcendent' ||
            res.activeMembers >= 4)
        ) {
          return true;
        }
      } else if (meta.kind === 'person') {
        if (
          personLeadsRegionalOrgAt(
            pack,
            state,
            eid,
            evalTick,
            { worldKey: sourceWorldKey, convergence },
            orgCache,
          )
        ) {
          return true;
        }
      }
    }
    return false;
  };

  // Shared per-invocation caches keep 8-world scans strictly linear and fast.
  const orgCache: OrgEvalCache = {
    snapshots: new Map(),
    entityEventCount: buildEntityEventCounts(pack, state),
  };

  // Group unsettled pending HARD anchors by worldKey once.
  const pendingByWorld = new Map<string, Candidate[]>();
  const allPendingHard = pendingHard(pack, state, policy, nowTick);
  for (const cand of allPendingHard) {
    if (isSyntheticConvergenceId(cand.event.id)) continue;
    const wk = worldKeyOfId(cand.event.id, convergence);
    if (wk === 'cross') continue;
    const bucket = pendingByWorld.get(wk);
    if (bucket) bucket.push(cand);
    else pendingByWorld.set(wk, [cand]);
  }

  // Gather eligible occurred events strictly at or before nowTick (never peek at future occurrences).
  const occurredList: OccurrenceEntry[] = [];
  if (state.occurrences) {
    for (const occ of state.occurrences.values()) {
      if (occ.undated) continue;
      if (occ.continues && state.occurrences.has(occ.continues)) continue;
      if (occ.time.lo > nowTick) continue;
      occurredList.push(occ);
    }
  }
  // Stable deterministic ordering before deduplication.
  occurredList.sort((a, b) => a.time.lo - b.time.lo || a.seq - b.seq || a.occurrenceId.localeCompare(b.occurrenceId));

  const seenSourceTarget = new Set<string>();
  const ripples: CrossWorldRipple[] = [];

  for (const occ of occurredList) {
    const sourceWorldKey = inferOccurrenceWorldKey(occ, convergence);
    if (!sourceWorldKey) continue;

    const sourceTick = occ.time.lo;
    const packEv = occ.packEventId ? pack.events.get(occ.packEventId) : undefined;
    const sourceKind: 'occurrence' | 'canon_event' = packEv ? 'canon_event' : 'occurrence';
    const sourceTitle = occ.title || packEv?.title || occ.occurrenceId;
    const sourceSummary = trimSummary(occ.account || packEv?.summary || sourceTitle);
    const visMode = occ.visibility?.mode ?? packEv?.visibility?.mode ?? 'public';

    const impact = classifyImpactRadiusInternal(
      pack,
      state,
      {
        id: occ.packEventId || occ.occurrenceId,
        title: sourceTitle,
        summary: occ.account || packEv?.summary || '',
        classification: packEv?.classification,
        visibilityMode: visMode,
        actors: occ.actors,
        affected: occ.affected,
        locations: occ.locations,
        recordId: occ.recordId,
        isSyntheticConvergence: false,
      },
      sourceTick,
      orgCache,
    );

    const occEntityIds = uniq([
      ...(occ.actors || []),
      ...(occ.affected || []),
      ...(occ.locations || []),
    ]);
    const occEntitySet = new Set<Id>(occEntityIds);

    // Check whether this occurrence involves a regional+ organization (either directly or via an active org leader).
    const touchesRegionalOrg = hasRegionalOrgInEntities(occEntityIds, sourceWorldKey, sourceTick);

    const sourceTokens = extractTokens(`${sourceTitle} ${occ.account || packEv?.summary || ''}`);

    for (const targetWorld of convergence.worlds) {
      const targetWorldKey = targetWorld.worldKey;
      if (targetWorldKey === sourceWorldKey) continue;

      const dedupeKey = `${occ.packEventId || occ.occurrenceId}|${sourceWorldKey}|${targetWorldKey}`;
      if (seenSourceTarget.has(dedupeKey)) continue;

      // Iron Laws #1 (Pre-Merge 0-leak) & #2A (Post-Split block new ripples).
      const conn = resolveConnectionDetail(convergence, sourceWorldKey, targetWorldKey, sourceTick);
      if (!conn.connected || !conn.link || !conn.effectiveKind) continue;

      const effectiveKind = conn.effectiveKind;
      const viaHub = Boolean(conn.viaHub);
      const rawAnchors: ConvergenceEntityAnchor[] = viaHub
        ? [...(conn.hubLegA?.anchors || []), ...(conn.hubLegB?.anchors || [])]
        : [...(conn.link.anchors || [])];

      const bridgeAnchorIds = uniq(
        rawAnchors
          .map((a) => resolveAnchorEntityId(pack, state, a, convergence))
          .filter((id): id is Id => Boolean(id)),
      );
      const touchesAnchor = bridgeAnchorIds.some((aid) => occEntitySet.has(aid));

      // Topology x Impact Radius gating matrix.
      let maxVisibility: RippleVisibilityCeiling;
      if (effectiveKind === 'full_merge') {
        if (impact.radius === 'local') continue;
        maxVisibility = 'public';
      } else if (effectiveKind === 'bridge_portal') {
        if (impact.radius === 'local') {
          if (!touchesAnchor) continue;
          maxVisibility = 'circle';
        } else if (impact.radius === 'regional') {
          if (!touchesAnchor && !touchesRegionalOrg) continue;
          maxVisibility = 'circle';
        } else {
          maxVisibility = 'public';
        }
      } else {
        // high_tier_leak: strictly global only, strictly capped at 'circle' (NEVER 'public'), requires sensor hit.
        if (impact.radius !== 'global') continue;
        maxVisibility = 'circle';
      }

      // Compute sensors in target world (evaluated at spoiler-free tick <= nowTick).
      const sensorEvalTick = Math.min(nowTick, sourceTick);
      const extraAnchors = viaHub ? conn.hubLegA?.anchors : undefined;
      const sensorResult = findHighPerceptionSensorsInternal(
        pack,
        state,
        targetWorldKey,
        convergence,
        sensorEvalTick,
        conn.link,
        effectiveKind,
        3,
        orgCache,
        extraAnchors,
      );
      if (effectiveKind === 'high_tier_leak' && sensorResult.sensors.length === 0) {
        continue;
      }

      const delayMinutes = computeDelayMinutes({
        linkKind: effectiveKind,
        radius: impact.radius,
        impactScore: impact.score,
        touchesAnchor,
        viaHub,
        hasPerceiverSensor: sensorResult.hasPerceiver,
      });
      const arrivalTick = sourceTick + delayMinutes;

      // Iron Law #2B: If a split occurred at or before arrivalTick, the bridge snapped before the ripple landed.
      const effSplit = conn.effectiveSplitTick;
      if (effSplit !== undefined && arrivalTick >= effSplit) {
        continue;
      }

      const arrived = arrivalTick <= nowTick;
      if (!includePendingInFlight && !arrived) {
        continue;
      }

      // Preserve arrived pre-split ripples as heritage once nowTick reaches splitAtTick.
      const preservedHeritage = effSplit !== undefined && nowTick >= effSplit ? true : undefined;

      const exposedHardEventIds = findExposedHardAnchors({
        targetWorldKey,
        convergence,
        pendingByWorld,
        arrivalTick,
        nowTick,
        sensors: sensorResult.sensors,
        bridgeAnchorIds,
        sourceTokens,
        state,
      });

      const rippleId = `rip_${sanitizeIdPart(sourceWorldKey)}_${sanitizeIdPart(targetWorldKey)}_${sanitizeIdPart(conn.link.id)}_${sanitizeIdPart(occ.packEventId || occ.occurrenceId)}`;
      seenSourceTarget.add(dedupeKey);

      ripples.push({
        id: rippleId,
        sourceKind,
        sourceId: occ.occurrenceId,
        ...(packEv ? { packEventId: packEv.id } : {}),
        sourceTitle,
        sourceSummary,
        sourceWorldKey,
        targetWorldKey,
        linkId: conn.link.id,
        linkKind: effectiveKind,
        radius: impact.radius,
        radiusBasis: impact.basis,
        sourceTick,
        delayMinutes,
        arrivalTick,
        arrived,
        ...(preservedHeritage ? { preservedHeritage: true } : {}),
        maxVisibility,
        sensors: sensorResult.sensors,
        exposedHardEventIds,
        bridgeAnchorIds,
      });
    }
  }

  ripples.sort((a, b) => b.arrivalTick - a.arrivalTick || a.id.localeCompare(b.id));
  const realSlice = ripples.slice(0, maxRipples);

  // Explicit opt-in read-only spoiler preview for unsettled post-merge major canon events (0-floor & future preview).
  // Strictly disabled by default so runtime living_world, assessImpact, worldSchedule, and blind play are 100% unaffected.
  if (!includeCanonPreview || realSlice.length >= maxRipples) {
    return realSlice;
  }

  const disposedIds = new Set<Id>();
  if (state.dispositions) {
    for (const eid of state.dispositions.keys()) disposedIds.add(eid);
  }
  for (const occ of occurredList) {
    if (occ.packEventId) disposedIds.add(occ.packEventId);
  }

  const previewRipples: CrossWorldRipple[] = [];
  const sortedTimeEntries = [...pack.timeIndex].sort(
    (a, b) => a.lo - b.lo || a.hi - b.hi || a.id.localeCompare(b.id),
  );

  for (const te of sortedTimeEntries) {
    if (!Number.isFinite(te.lo)) continue;
    if (isSyntheticConvergenceId(te.id)) continue;
    if (disposedIds.has(te.id)) continue;
    const ev = pack.events.get(te.id);
    if (!ev) continue;

    const sourceWorldKey = worldKeyOfId(ev.id, convergence);
    if (!sourceWorldKey || sourceWorldKey === 'cross') continue;

    const sourceTick = te.lo;
    const visMode = ev.visibility?.mode ?? 'public';
    const impact = classifyImpactRadiusInternal(
      pack,
      state,
      {
        id: ev.id,
        title: ev.title,
        summary: ev.summary || '',
        classification: ev.classification,
        visibilityMode: visMode,
        actors: ev.entity_ids,
        affected: ev.entity_ids,
        locations: ev.location_ids,
        isSyntheticConvergence: false,
      },
      sourceTick,
      orgCache,
    );
    // Strict major-event gate: only genuine regional / global events qualify for spoiler preview.
    if (impact.radius !== 'global' && impact.radius !== 'regional') continue;

    const evEntityIds = uniq([...(ev.entity_ids || []), ...(ev.location_ids || [])]);
    const evEntitySet = new Set<Id>(evEntityIds);
    const touchesRegionalOrg = hasRegionalOrgInEntities(evEntityIds, sourceWorldKey, sourceTick);

    for (const targetWorld of convergence.worlds) {
      const targetWorldKey = targetWorld.worldKey;
      if (targetWorldKey === sourceWorldKey) continue;

      const dedupeKey = `${ev.id}|${sourceWorldKey}|${targetWorldKey}`;
      if (seenSourceTarget.has(dedupeKey)) continue;

      // Iron Laws #1 (Pre-Merge 0-leak) & #2A (Post-Split block): preview ONLY post-merge connected beats.
      const conn = resolveConnectionDetail(convergence, sourceWorldKey, targetWorldKey, sourceTick);
      if (!conn.connected || !conn.link || !conn.effectiveKind) continue;

      const effectiveKind = conn.effectiveKind;
      const viaHub = Boolean(conn.viaHub);
      const rawAnchors: ConvergenceEntityAnchor[] = viaHub
        ? [...(conn.hubLegA?.anchors || []), ...(conn.hubLegB?.anchors || [])]
        : [...(conn.link.anchors || [])];

      const bridgeAnchorIds = uniq(
        rawAnchors
          .map((a) => resolveAnchorEntityId(pack, state, a, convergence))
          .filter((id): id is Id => Boolean(id)),
      );
      const touchesAnchor = bridgeAnchorIds.some((aid) => evEntitySet.has(aid));

      let maxVisibility: RippleVisibilityCeiling;
      if (effectiveKind === 'full_merge') {
        maxVisibility = 'public';
      } else if (effectiveKind === 'bridge_portal') {
        if (impact.radius === 'regional') {
          if (!touchesAnchor && !touchesRegionalOrg) continue;
          maxVisibility = 'circle';
        } else {
          maxVisibility = 'public';
        }
      } else {
        if (impact.radius !== 'global') continue;
        maxVisibility = 'circle';
      }

      const extraAnchors = viaHub ? conn.hubLegA?.anchors : undefined;
      const sensorResult = findHighPerceptionSensorsInternal(
        pack,
        state,
        targetWorldKey,
        convergence,
        sourceTick,
        conn.link,
        effectiveKind,
        3,
        orgCache,
        extraAnchors,
      );
      if (effectiveKind === 'high_tier_leak' && sensorResult.sensors.length === 0) {
        continue;
      }

      const delayMinutes = computeDelayMinutes({
        linkKind: effectiveKind,
        radius: impact.radius,
        impactScore: impact.score,
        touchesAnchor,
        viaHub,
        hasPerceiverSensor: sensorResult.hasPerceiver,
      });
      const arrivalTick = sourceTick + delayMinutes;
      const effSplit = conn.effectiveSplitTick;
      if (effSplit !== undefined && arrivalTick >= effSplit) continue;

      const rippleId = `rip_prev_${sanitizeIdPart(sourceWorldKey)}_${sanitizeIdPart(targetWorldKey)}_${sanitizeIdPart(conn.link.id)}_${sanitizeIdPart(ev.id)}`;
      seenSourceTarget.add(dedupeKey);

      previewRipples.push({
        id: rippleId,
        sourceKind: 'canon_event',
        sourceId: ev.id,
        packEventId: ev.id,
        sourceTitle: ev.title,
        sourceSummary: trimSummary(ev.summary || ev.title),
        sourceWorldKey,
        targetWorldKey,
        linkId: conn.link.id,
        linkKind: effectiveKind,
        radius: impact.radius,
        radiusBasis: impact.basis,
        sourceTick,
        delayMinutes,
        arrivalTick,
        arrived: false,
        isPreview: true,
        maxVisibility,
        sensors: sensorResult.sensors,
        exposedHardEventIds: [],
        bridgeAnchorIds,
      });
    }
  }

  const radiusRank = (r: ImpactRadius): number => (r === 'global' ? 2 : r === 'regional' ? 1 : 0);
  previewRipples.sort(
    (a, b) => radiusRank(b.radius) - radiusRank(a.radius) || a.sourceTick - b.sourceTick || a.id.localeCompare(b.id),
  );
  const remainingSlots = Math.max(0, maxRipples - realSlice.length);
  return [...realSlice, ...previewRipples.slice(0, remainingSlots)];
}

// ---------------------------------------------------------------------------------------------
// 7. Exposed HARD Anchor Aggregator

/** Collect and deduplicate up to `limit` (default 4) target-world HARD anchor IDs exposed by arrived cross-world ripples. */
export function collectRippleExposedHardAnchors(
  ripples: readonly CrossWorldRipple[],
  limit = 4,
): Id[] {
  const cap = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 4;
  if (cap === 0 || !Array.isArray(ripples) || !ripples.length) return [];

  const seen = new Set<Id>();
  const out: Id[] = [];
  for (const r of ripples) {
    if (!r || !r.arrived || r.isPreview) continue;
    for (const evId of r.exposedHardEventIds || []) {
      if (!evId || seen.has(evId)) continue;
      seen.add(evId);
      out.push(evId);
      if (out.length >= cap) return out;
    }
  }
  return out;
}
