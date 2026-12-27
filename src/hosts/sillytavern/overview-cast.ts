// M28.10: Pure, read-only, 0-LLM data projections for the floating "本局速览" (Overview) panel:
//   1. Current location hierarchy (latest applied GM reply -> backward fallback, blind-play safe)
//   2. Present & Offscreen cast rosters (sorted by recency & player-relation importance, blind-play safe)
//   3. Interactive Character Peek Card (location, status, clothing/equipment + carried items/wallets,
//      view of player without affinity bars, public updates, and spoiler-guarded inner thoughts)
import {
  amountText,
  assetState,
  baseKey,
  canonicalEntityId,
  entityDirectory,
  factAt,
  LOCATION,
  mindClusterKey,
  playerIdentityId,
  playerIdentitySource,
  playerVisible,
  reduceLivingWorld,
  resolveSchedulesAt,
  type Assets,
  type CampaignData,
  type CanonEngine,
  type EntitySnapshot,
  type FactAt,
  type Holding,
  type IndirectPresence,
  type IndirectPresenceMode,
  type LoreVariantGroup,
  type LoreVariantGroupKind,
  type PersonalAgenda,
  type ResolvedSchedules,
  type ScheduledDuty,
  type TurnMindPlanNote,
} from '../../core';

/* eslint-disable @typescript-eslint/no-explicit-any */

export const OFFSCREEN_INITIAL_LIMIT = 24;

const CLOTHING_OR_GEAR_RE = /(?:衣|服|裙|裤|鞋|靴|帽|外套|大衣|披风|斗篷|礼服|制服|校服|铠|甲|盔|袍|衫|袜|手套|围巾|腰带|眼镜|发饰|项链|戒指|耳环|腕表|手链|面具|饰品|装备|武器|佩剑|长剑|短刀|匕首|法杖|魔杖|手枪|步枪|护符|盾|outfit|cloth(?:es|ing)?|attire|dress|coat|jacket|shirt|blouse|pants|trousers|skirt|shoes|boots|hat|cap|cloak|cape|robe|uniform|armor|armour|helmet|gloves|scarf|belt|glasses|ring|necklace|earring|watch|mask|weapon|sword|dagger|staff|gun|shield|worn|equip)/i;
const OUTFIT_FACT_PREDICATE_RE = /^(?:outfit|clothing|clothes|attire|wear|wearing|appearance|dress|costume|apparel|garment|服装|着装|衣着|穿搭|外貌|装扮|服饰|穿着)$/i;
const EQUIPMENT_FACT_PREDICATE_RE = /^(?:equipment|equip|gear|weapon|weapons|armor|armour|equipped|装备|武器|佩饰|武装|手持装备)$/i;
const CARRIED_FACT_PREDICATE_RE = /^(?:carried|carry|carrying|belongings|pocket|pockets|pouch|inventory|随身|随身物|随身物品|携带|携带物|背包)$/i;
const STATUS_FACT_PREDICATE_RE = /^(?:status|condition|state|health|injury|mood|状态|伤势|处境|状况|健康|情绪|心境)$/i;
const LOCATION_FACT_PREDICATE_RE = /^(?:location|place|whereabouts|地点|位置|所在)$/i;
const NEUTRAL_BOND_RE = /^(?:路人|陌生人?|未相识|不认识|无|未知|暂无|普通|无关系|无交集|未认识|none|unknown|strangers?|n\/?a|[-—?？]+)$/i;

export interface OverviewLocation {
  located: boolean;
  /** Natural parent -> specific display label (e.g. `龙门 · 近卫局`), or `暂未定位`. */
  label: string;
  /** Most-specific place name for filtering Worldline events (empty when unlocated). */
  query: string;
  /** Deduplicated place IDs in specific -> parent order. */
  placeIds: string[];
}

export interface OverviewPersonChip {
  id: string;
  name: string;
}

export interface OverviewIndirectPersonChip {
  id: string;
  name: string;
  mode: IndirectPresenceMode;
}

export type CharacterPresenceStatus = 'present' | IndirectPresenceMode | 'offscreen';

export interface OverviewOffscreenPerson {
  id: string;
  name: string;
  location: string;
  status: string;
  score: number;
  lastSeenTick: number;
}

export interface CharacterPeekItem {
  id: string;
  name: string;
  count: number;
  badge: string;
  detail: string;
}

export interface CharacterPeekWallet {
  name: string;
  amount: string;
  currency: string;
}

export interface CharacterPeekRelation {
  bond: string;
  address: string[];
  sees: string;
  together: string;
}

export interface CharacterPeekPublicUpdate {
  publicSummary: string;
  goal: string;
  progress: string;
  nextMove: string;
  recentScene: string;
}

export interface CharacterPeekInnerThoughts {
  privatePlan: string;
  mindPlan: TurnMindPlanNote | null;
}

export interface CharacterPeekLoreVariantOption {
  uid: string | number;
  label: string;
  title: string;
  diskDefault: boolean;
  selected: boolean;
}

export interface CharacterPeekLoreVariant {
  groupKey: string;
  book: string;
  characterName: string;
  groupKind: LoreVariantGroupKind;
  mode: 'auto' | 'manual' | 'disk';
  reason: string;
  options: CharacterPeekLoreVariantOption[];
}

export interface CharacterPeekData {
  entityId: string;
  name: string;
  present: boolean;
  presenceStatus: CharacterPresenceStatus;
  locationLabel: string;
  statusSummary: string;
  loreVariant?: CharacterPeekLoreVariant | null;
  wornAndEquipped: CharacterPeekItem[];
  outfitNotes: string[];
  equipmentNotes: string[];
  carriedItems: CharacterPeekItem[];
  carriedNotes: string[];
  wallets: CharacterPeekWallet[];
  relationToPlayer: CharacterPeekRelation | null;
  publicUpdate: CharacterPeekPublicUpdate | null;
  innerThoughts: CharacterPeekInnerThoughts | null;
  hasInnerThoughts: boolean;
}

export interface PlayerGearSummary {
  /** Subset without the worn items already counted in the asset ledger. */
  inferredEquipment?: string[];
  outfit: string[];
  equipment: string[];
  carried: string[];
  hasAny: boolean;
}

function formatMoney(cents: number): string {
  const [units, fraction] = amountText(cents).split('.');
  return units.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (fraction === '00' ? '' : '.' + fraction);
}

function formatFactValue(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return v.map(formatFactValue).filter(Boolean).join('、');
  return '';
}

function splitFactEntries(v: unknown, splitDelim = false): string[] {
  if (v === null || v === undefined) return [];
  if (Array.isArray(v)) {
    return v.flatMap((x) => splitFactEntries(x, false)).filter(Boolean);
  }
  if (typeof v === 'string') {
    const clean = v.replace(/\s+/g, ' ').trim();
    if (!clean) return [];
    if (!splitDelim) return [clean];
    return clean.split(/[、，,;；\n]+/).map((s) => s.trim()).filter(Boolean);
  }
  if (typeof v === 'number' || typeof v === 'boolean') return [String(v)];
  return [];
}

function normalizeGearDedupKey(s: string): string {
  return s.toLowerCase().replace(/[\s·\-—_()（）[\]【】「」『』,，、;；.:：]/g, '');
}

function isDuplicateOfExisting(candidate: string, existingKeys: ReadonlySet<string>): boolean {
  const key = normalizeGearDedupKey(candidate);
  if (!key) return true;
  return existingKeys.has(key);
}

function collectVisibleFactValues(
  snap: EntitySnapshot | null,
  replayState: any,
  index: any,
  entityId: string,
  predicates: RegExp,
  nowTick: number,
  spoilers: boolean,
  player: string | null | undefined,
  splitDelim: boolean,
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (txt: string) => {
    const clean = txt.replace(/\s+/g, ' ').trim();
    const key = normalizeGearDedupKey(clean);
    if (clean && key && !seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  };
  for (const f of snap?.facts || []) {
    if (predicates.test(f.predicate)) {
      for (const item of splitFactEntries(f.value, splitDelim)) push(item);
    }
  }
  if (out.length) return out;

  const factsMap: Map<string, any[]> | undefined = replayState?.facts;
  if (!factsMap || typeof factsMap.entries !== 'function') return out;
  const prefix = `${entityId}|`;
  const matched: Array<{ tick: number; entries: string[] }> = [];
  for (const [k, list] of factsMap.entries()) {
    if (!k.startsWith(prefix) || !Array.isArray(list) || !list.length) continue;
    const pred = k.slice(prefix.length);
    if (!predicates.test(pred)) continue;
    for (let i = list.length - 1; i >= 0; i--) {
      const f = list[i];
      if (!f || f.op === 'unset') break;
      const tTick = typeof f.validFrom === 'number' ? f.validFrom : (typeof f.tick === 'number' ? f.tick : 0);
      if (tTick > nowTick && !spoilers) continue;
      const endTick = typeof f.endsAt === 'number' ? f.endsAt : (typeof f.end === 'number' ? f.end : undefined);
      if (endTick !== undefined && endTick <= nowTick) continue;
      if (!spoilers && f.recordId) {
        const rec = replayState.recordById?.get?.(f.recordId);
        if (rec && !playerVisible(index, rec.visibility, player)) continue;
      }
      const entries = splitFactEntries(f.value, splitDelim);
      if (entries.length) matched.push({ tick: tTick, entries });
      break;
    }
  }
  matched.sort((a, b) => b.tick - a.tick);
  for (const m of matched) {
    for (const item of m.entries) push(item);
  }
  return out;
}

function compactText(s: string | null | undefined, maxLen = 22): string {
  const clean = String(s ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  return clean.length > maxLen ? clean.slice(0, maxLen - 1) + '…' : clean;
}

function playerIdSet(index: any, player: string | null | undefined): Set<string> {
  const set = new Set<string>();
  const src = (() => { try { return playerIdentitySource(index); } catch { return undefined; } })();
  for (const raw of [player, index?.playerId, src]) {
    if (!raw || typeof raw !== 'string') continue;
    set.add(raw);
    try {
      const c = canonicalEntityId(index, raw);
      if (c) set.add(c);
      const p = playerIdentityId(index, c || raw);
      if (p) set.add(p);
    } catch { /* ignore */ }
  }
  return set;
}

function normalizePersonId(index: any, rawId: string): string {
  try {
    return playerIdentityId(index, canonicalEntityId(index, rawId));
  } catch {
    return rawId;
  }
}

function safeEntityName(index: any, id: string): string {
  try {
    const n = index?.entityName?.(id);
    if (typeof n === 'string' && n.trim()) return n.trim();
  } catch { /* ignore */ }
  return id;
}

function safeEntityKind(index: any, id: string): string | undefined {
  try {
    return index?.entityKind?.(id);
  } catch {
    return undefined;
  }
}

/** Resolve current scene location from the latest applied non-flashback GM reply (or walk backward).
 *  Strictly reads only committed/applied past/present turns — NEVER reads future events. */
export function resolveCurrentLocation(
  campaign: Pick<CampaignData, 'manifest'>,
  replay: { applied: ReadonlyArray<{ index?: number; key: string; interp: { role?: string; flashback?: boolean; places?: string[] } }> },
  index: { entityName(id: string): string },
  allowed?: (id: string) => boolean,
): OverviewLocation {
  const manifestKeys = new Set<string>(
    (campaign.manifest || []).filter((m) => m && m.role === 'gm').map((m) => baseKey(m)),
  );
  const appliedByKey = new Map<string, (typeof replay.applied)[number]>();
  for (const a of replay.applied || []) {
    if (a?.key) appliedByKey.set(a.key, a);
  }

  // First inspect GM manifest entries strictly from newest to oldest (guarantees delete/branch rollback!)
  const candidates: string[][] = [];
  const manifest = campaign.manifest || [];
  for (let i = manifest.length - 1; i >= 0; i--) {
    const m = manifest[i];
    if (!m || m.role !== 'gm') continue;
    const app = appliedByKey.get(baseKey(m));
    if (!app?.interp || app.interp.flashback) continue;
    if (Array.isArray(app.interp.places) && app.interp.places.length > 0) {
      candidates.push(app.interp.places);
      break;
    }
  }

  // Fallback: if manifest lacked matching GM keys (e.g. partial test fixtures), walk replay.applied backward
  if (candidates.length === 0) {
    const applied = replay.applied || [];
    for (let i = applied.length - 1; i >= 0; i--) {
      const a = applied[i];
      if (!a?.interp || a.interp.role !== 'gm' || a.interp.flashback) continue;
      if (manifestKeys.size > 0 && !manifestKeys.has(a.key)) continue;
      if (Array.isArray(a.interp.places) && a.interp.places.length > 0) {
        candidates.push(a.interp.places);
        break;
      }
    }
  }

  if (candidates.length === 0) {
    return { located: false, label: '暂未定位', query: '', placeIds: [] };
  }

  const rawPlaces = candidates[0];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const placeIds: string[] = [];
  const specificToBroadNames: string[] = [];

  for (const raw of rawPlaces) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const cid = normalizePersonId(index, trimmed);
    if (seenIds.has(cid) || (allowed && !allowed(cid))) continue;
    seenIds.add(cid);
    const resolved = safeEntityName(index, cid);
    if (!resolved || seenNames.has(resolved)) continue;
    seenNames.add(resolved);
    placeIds.push(cid);
    specificToBroadNames.push(resolved);
  }

  if (specificToBroadNames.length === 0) {
    return { located: false, label: '暂未定位', query: '', placeIds: [] };
  }

  // `interp.places` is ordered specific -> city/district; reverse for natural hierarchy `龙门 · 近卫局`.
  const hierarchyLabel = [...specificToBroadNames].reverse().join(' · ');
  const query = specificToBroadNames[0];
  return {
    located: true,
    label: hierarchyLabel,
    query,
    placeIds,
  };
}

/** Resolve present non-player characters from the latest applied GM reply. */
export function resolvePresentCast(
  campaign: Pick<CampaignData, 'manifest'>,
  replay: { applied: ReadonlyArray<{ key: string; interp: { present?: string[] } }> },
  index: any,
  player: string | null | undefined,
): OverviewPersonChip[] | undefined {
  const gm = (campaign.manifest || []).slice().reverse().find((m) => m.role === 'gm');
  const key = gm && baseKey(gm);
  const present = key ? replay.applied.find((a) => a.key === key)?.interp.present : undefined;
  if (!present) return undefined;
  const pSet = playerIdSet(index, player);
  const seen = new Set<string>();
  const out: OverviewPersonChip[] = [];
  for (const raw of present) {
    const id = normalizePersonId(index, raw);
    if (!id || seen.has(id) || pSet.has(id)) continue;
    if (safeEntityKind(index, id) !== 'person') continue;
    seen.add(id);
    out.push({ id, name: safeEntityName(index, id) });
  }
  return out;
}

const INDIRECT_MODE_PRIORITY: Record<IndirectPresenceMode, number> = {
  comms: 3,
  shadow: 2,
  nearby: 1,
};

/**
 * Resolve characters explicitly depicted in the latest applied non-flashback GM reply
 * as interacting indirectly with the player/scene (`comms` / `shadow` / `nearby`),
 * strictly excluding physical `present`, player, anonymous unmasked senders, and
 * background Living World activity not explicitly shown in this reply's text.
 */
export function resolveIndirectCast(
  campaign: Pick<CampaignData, 'manifest'>,
  replay: {
    applied: ReadonlyArray<{
      key: string;
      interp: {
        role?: string;
        flashback?: boolean;
        present?: string[];
        indirectPresent?: IndirectPresence[];
        records?: ReadonlyArray<{
          recordId?: string;
          kind?: string;
          contact?: { actors?: string[] };
          occurrences?: ReadonlyArray<{
            channel?: string;
            anonymous?: boolean;
            backstory?: boolean;
            undated?: boolean;
            actors?: string[];
            affected?: string[];
          }>;
        }>;
        occurrences?: ReadonlyArray<{
          recordId?: string;
          channel?: string;
          anonymous?: boolean;
          backstory?: boolean;
          undated?: boolean;
          actors?: string[];
          affected?: string[];
        }>;
      };
    }>;
    state?: { occurrences?: Map<string, any> };
  },
  index: any,
  presentCast: readonly OverviewPersonChip[] | undefined,
  player: string | null | undefined,
): OverviewIndirectPersonChip[] {
  const gm = (campaign.manifest || []).slice().reverse().find((m) => m.role === 'gm');
  const key = gm && baseKey(gm);
  const app = key ? replay.applied.find((a) => a.key === key) : undefined;
  if (!app?.interp || app.interp.flashback) return [];

  const pSet = playerIdSet(index, player);
  const presentSet = new Set<string>((presentCast || []).map((p) => p.id));

  // Collect occurrences strictly belonging to THIS latest GM reply (never background Living World!).
  const replyOccs: Array<{
    channel?: string;
    anonymous?: boolean;
    backstory?: boolean;
    undated?: boolean;
    actors?: string[];
    affected?: string[];
  }> = [];
  const replyRecordIds = new Set<string>();
  const contactActors = new Set<string>();
  for (const rec of app.interp.records || []) {
    if (rec?.recordId) replyRecordIds.add(rec.recordId);
    if (rec?.kind === 'world_contact' && Array.isArray(rec.contact?.actors)) {
      for (const a of rec.contact!.actors!) contactActors.add(normalizePersonId(index, a));
    }
    if (Array.isArray(rec?.occurrences)) {
      for (const o of rec.occurrences) if (o) replyOccs.push(o);
    }
  }
  if (Array.isArray(app.interp.occurrences)) {
    for (const o of app.interp.occurrences) if (o) replyOccs.push(o);
  }
  if (!replyOccs.length && replyRecordIds.size > 0 && replay.state?.occurrences) {
    for (const o of replay.state.occurrences.values()) {
      if (o && replyRecordIds.has(o.recordId)) replyOccs.push(o);
    }
  }

  // Never unmask real actors that ONLY appear in anonymous occurrences of this reply.
  const nonAnonActors = new Set<string>();
  const anonActors = new Set<string>();
  for (const o of replyOccs) {
    if (o.backstory || o.undated) continue;
    if (o.anonymous) {
      for (const a of o.actors || []) anonActors.add(normalizePersonId(index, a));
    } else {
      for (const a of [...(o.actors || []), ...(o.affected || [])]) {
        nonAnonActors.add(normalizePersonId(index, a));
      }
    }
  }
  const anonymousOnly = new Set<string>([...anonActors].filter((id) => !nonAnonActors.has(id)));

  const chosen = new Map<string, IndirectPresenceMode>();
  const add = (rawId: string, mode: IndirectPresenceMode) => {
    const id = normalizePersonId(index, rawId);
    if (!id || pSet.has(id) || presentSet.has(id) || anonymousOnly.has(id)) return;
    if (safeEntityKind(index, id) !== 'person') return;
    const prev = chosen.get(id);
    if (!prev || INDIRECT_MODE_PRIORITY[mode] > INDIRECT_MODE_PRIORITY[prev]) {
      chosen.set(id, mode);
    }
  };

  // 1) Explicit evaluator-validated `indirectPresent` from this latest GM reply
  for (const item of app.interp.indirectPresent || []) {
    if (!item?.id) continue;
    if (item.mode === 'comms' || item.mode === 'shadow' || item.mode === 'nearby') {
      add(item.id, item.mode);
    }
  }

  // 2) Deterministic fallback for remote channel correspondents in this latest GM reply
  for (const o of replyOccs) {
    if (o.backstory || o.undated || o.anonymous) continue;
    if (o.channel === 'direct_message' || o.channel === 'group_channel') {
      for (const a of o.actors || []) add(a, 'comms');
    } else if (o.channel === 'public_media') {
      for (const a of o.actors || []) {
        const cid = normalizePersonId(index, a);
        if (contactActors.has(cid)) add(cid, 'comms');
      }
    }
  }

  return [...chosen.entries()]
    .map(([id, mode]) => ({ id, name: safeEntityName(index, id), mode }))
    .sort((a, b) =>
      INDIRECT_MODE_PRIORITY[b.mode] - INDIRECT_MODE_PRIORITY[a.mode]
      || a.name.localeCompare(b.name, 'zh-Hans-CN'),
    );
}

function collectReducedAgendas(
  campaign: CampaignData,
  replay: any,
  index: any,
  nowTick: number,
): Map<string, PersonalAgenda> {
  const map = new Map<string, PersonalAgenda>();
  if (!campaign.livingWorld?.batches?.length) return map;
  try {
    const reduced = reduceLivingWorld(campaign.livingWorld, campaign.manifest, replay, nowTick);
    for (const a of reduced.retainedAgendas ?? reduced.agendas ?? []) {
      if (!a || !a.active) continue;
      const cid = normalizePersonId(index, a.entityId);
      map.set(cid, a);
      if (a.clusterKey) map.set(`cluster:${a.clusterKey}`, a);
      try {
        const ck = mindClusterKey(index, cid);
        if (ck) map.set(`cluster:${ck}`, a);
      } catch { /* ignore */ }
    }
  } catch { /* read-only fallback */ }
  return map;
}

function findAgendaFor(
  agendas: Map<string, PersonalAgenda>,
  index: any,
  entityId: string,
): PersonalAgenda | null {
  const direct = agendas.get(entityId);
  if (direct) return direct;
  try {
    const ck = mindClusterKey(index, entityId);
    if (ck) {
      const byCluster = agendas.get(`cluster:${ck}`);
      if (byCluster) return byCluster;
    }
  } catch { /* ignore */ }
  return null;
}

function readEntitySnapshotSafe(
  engine: Pick<CanonEngine, 'entitySnapshotAt'>,
  entityId: string,
  nowTick: number,
  spoilers: boolean,
): EntitySnapshot | null {
  if (typeof engine.entitySnapshotAt !== 'function') return null;
  try {
    return engine.entitySnapshotAt(entityId, { tick: nowTick }, {
      mode: 'current',
      spoilers,
      includeAssets: false,
      clampFuture: true,
    });
  } catch {
    return null;
  }
}

interface EntityScheduleContext {
  active: ScheduledDuty | null;
  recentlyEnded: ScheduledDuty | null;
  hasNewerAfterEnded: boolean;
}

function currentLocationFactAt(replayState: any, entityId: string, nowTick: number): FactAt | null {
  if (!replayState?.facts || typeof replayState.facts.get !== 'function') return null;
  try {
    return factAt(replayState, entityId, LOCATION, { tick: nowTick });
  } catch {
    return null;
  }
}

function resolveVisibleSchedules(
  replayState: any,
  index: any,
  nowTick: number,
  spoilers: boolean,
  player: string | null | undefined,
): ResolvedSchedules {
  if (!replayState || !Array.isArray(replayState.schedules) || !replayState.schedules.length) {
    return { active: [], upcoming: [], recentlyEnded: [] };
  }
  const raw = resolveSchedulesAt(index?.state?.schedules?.length ? index.state : replayState, nowTick);
  if (spoilers) return raw;
  const visible = (s: ScheduledDuty): boolean => {
    if (!s.recordId) return true;
    const rec = replayState.recordById?.get?.(s.recordId);
    return !rec || playerVisible(index, rec.visibility, player);
  };
  return {
    active: raw.active.filter(visible),
    upcoming: raw.upcoming.filter(visible),
    recentlyEnded: raw.recentlyEnded.filter(visible),
  };
}

function entityScheduleSummary(
  resolved: ResolvedSchedules,
  index: any,
  entityId: string,
): { active: ScheduledDuty | null; recentlyEnded: ScheduledDuty | null } {
  const matches = (s: ScheduledDuty) =>
    s.actors.some((a) => a === entityId || normalizePersonId(index, a) === entityId);
  const activeMatches = resolved.active.filter(matches);
  const endedMatches = resolved.recentlyEnded.filter(matches);
  const active = activeMatches.length
    ? activeMatches.sort((a, b) => b.starts - a.starts || b.createdTick - a.createdTick)[0]
    : null;
  const recentlyEnded = endedMatches.length
    ? endedMatches.sort((a, b) => (b.ends ?? 0) - (a.ends ?? 0) || b.createdTick - a.createdTick)[0]
    : null;
  return { active, recentlyEnded };
}

function hasNewerActivityAfter(
  replay: any,
  index: any,
  entityId: string,
  sinceTick: number,
  nowTick: number,
  spoilers: boolean,
  player: string | null | undefined,
  present: boolean,
): boolean {
  if (present) return true;
  const replayState = replay?.state;
  const locFa = currentLocationFactAt(replayState, entityId, nowTick);
  if (locFa?.known && typeof locFa.validFrom === 'number' && locFa.validFrom >= sinceTick) {
    if (spoilers || !locFa.supportRecordId) return true;
    const rec = replayState.recordById?.get?.(locFa.supportRecordId);
    if (!rec || playerVisible(index, rec.visibility, player)) return true;
  }
  const applied = replay?.applied || [];
  for (let i = applied.length - 1; i >= 0; i--) {
    const interp = applied[i]?.interp;
    if (!interp || interp.flashback) continue;
    const endTick = typeof interp.sceneEnd?.lo === 'number' ? interp.sceneEnd.lo : -Infinity;
    if (endTick < sinceTick) continue;
    if (!spoilers && endTick > nowTick) continue;
    if ((interp.present || []).some((raw: string) => raw === entityId || normalizePersonId(index, raw) === entityId)) {
      return true;
    }
  }
  const occs: Iterable<any> = replayState?.occurrences?.values?.() ?? [];
  for (const o of occs) {
    if (!o) continue;
    const oTick = typeof o.time?.lo === 'number' ? o.time.lo : -Infinity;
    if (oTick <= sinceTick) continue;
    if (!spoilers) {
      if (oTick > nowTick) continue;
      if (!playerVisible(index, o.visibility, player)) continue;
      const rec = replayState.recordById?.get?.(o.recordId);
      if (rec && !playerVisible(index, rec.visibility, player)) continue;
    }
    const ids = !spoilers && o.anonymous ? (o.affected || []) : [...(o.actors || []), ...(o.affected || [])];
    if (ids.some((raw: string) => raw === entityId || normalizePersonId(index, raw) === entityId)) return true;
  }
  return false;
}

function latestVisibleFact(
  replayState: any,
  index: any,
  entityId: string,
  predicates: RegExp,
  nowTick: number,
  spoilers: boolean,
  player: string | null | undefined,
): string {
  const factsMap: Map<string, any[]> | undefined = replayState?.facts;
  if (!factsMap || typeof factsMap.entries !== 'function') return '';
  let bestTick = -Infinity;
  let bestVal = '';
  const prefix = `${entityId}|`;
  for (const [k, list] of factsMap.entries()) {
    if (!k.startsWith(prefix) || !Array.isArray(list) || !list.length) continue;
    const pred = k.slice(prefix.length);
    if (!predicates.test(pred)) continue;
    const isLocationPred = pred === LOCATION || LOCATION_FACT_PREDICATE_RE.test(pred);
    for (let i = list.length - 1; i >= 0; i--) {
      const f = list[i];
      if (!f) continue;
      const tStart = typeof f.tick === 'number' ? f.tick : f.validFrom;
      if (typeof tStart === 'number' && tStart > nowTick && !spoilers) continue;
      if (!spoilers && f.recordId) {
        const rec = replayState.recordById?.get?.(f.recordId);
        if (rec && !playerVisible(index, rec.visibility, player)) continue;
      }
      if (f.op === 'unset') break;
      const tEnd = typeof f.end === 'number' ? f.end : f.endsAt;
      const untilEvDisp = f.untilEvent ? replayState.dispositions?.get?.(f.untilEvent) : undefined;
      const overByEvent = Boolean(untilEvDisp && untilEvDisp.tick <= nowTick && untilEvDisp.tick >= (typeof tStart === 'number' ? tStart : 0));
      const expired = (typeof tEnd === 'number' && tEnd <= nowTick) || overByEvent;
      if (expired) {
        // M28.13i: an expired location transition proves the character left earlier places — never snap back to an older room.
        if (isLocationPred) break;
        continue;
      }
      const txt = formatFactValue(f.value);
      if (txt && (typeof tStart === 'number' ? tStart : 0) >= bestTick) {
        bestTick = typeof tStart === 'number' ? tStart : 0;
        bestVal = txt;
      }
      break;
    }
  }
  return bestVal;
}

function extractCompactStatus(
  snap: EntitySnapshot | null,
  replayState: any,
  index: any,
  entityId: string,
  agenda: PersonalAgenda | null,
  nowTick: number,
  spoilers: boolean,
  player: string | null | undefined,
  scheduleCtx?: EntityScheduleContext,
  maxLen = 18,
): string {
  if (snap?.alive === false) return '已故';
  if (scheduleCtx?.active?.task?.trim()) {
    return compactText(scheduleCtx.active.task, Math.max(maxLen, 24));
  }
  if (scheduleCtx?.recentlyEnded && !scheduleCtx.hasNewerAfterEnded) {
    const detail = (scheduleCtx.recentlyEnded.after || scheduleCtx.recentlyEnded.task || '').trim();
    return detail ? `已到点结束：${compactText(detail, Math.max(maxLen + 10, 28))}` : '已到点结束';
  }
  if (snap) {
    if (snap.status && snap.status.trim()) return compactText(snap.status, maxLen);
    const combatStatus = snap.combat?.statuses?.[0]?.text;
    if (combatStatus && combatStatus.trim()) return compactText(combatStatus, maxLen);
    const condFact = snap.facts?.find((f) => STATUS_FACT_PREDICATE_RE.test(f.predicate));
    const condTxt = condFact ? formatFactValue(condFact.value) : '';
    if (condTxt) return compactText(condTxt, maxLen);
  }
  const fallbackFact = latestVisibleFact(replayState, index, entityId, STATUS_FACT_PREDICATE_RE, nowTick, spoilers, player);
  if (fallbackFact) return compactText(fallbackFact, maxLen);
  if (agenda) {
    const fogBlocked = Boolean(agenda.fogVeiled && !agenda.discoveredByPlayer && !spoilers);
    if (!fogBlocked) {
      if (agenda.publicSummary?.trim()) return compactText(agenda.publicSummary, maxLen);
      if (spoilers && agenda.goal?.trim()) return compactText(agenda.goal, maxLen);
    }
  }
  return '';
}

function extractCompactLocation(
  snap: EntitySnapshot | null,
  replayState: any,
  index: any,
  entityId: string,
  agenda: PersonalAgenda | null,
  nowTick: number,
  spoilers: boolean,
  player: string | null | undefined,
  scheduleCtx?: EntityScheduleContext,
): string {
  const locFa = currentLocationFactAt(replayState, entityId, nowTick);
  const activePlace = scheduleCtx?.active?.place ? safeEntityName(index, scheduleCtx.active.place) : '';
  if (activePlace && (!locFa?.known || (locFa.validFrom ?? -Infinity) < scheduleCtx!.active!.starts)) {
    return compactText(activePlace, 20);
  }
  if (snap?.locationName?.trim()) return compactText(snap.locationName, 20);
  const locFact = latestVisibleFact(replayState, index, entityId, LOCATION_FACT_PREDICATE_RE, nowTick, spoilers, player);
  if (locFact) {
    const resolved = safeEntityName(index, locFact);
    return compactText(resolved || locFact, 20);
  }
  if (activePlace) return compactText(activePlace, 20);
  if (agenda?.locationId) {
    const fogBlocked = Boolean(agenda.fogVeiled && !agenda.discoveredByPlayer && !spoilers);
    const staleAfterExpiredLoc = Boolean(locFa?.expiredLocation && (agenda.lastTick ?? -Infinity) <= locFa.expiredLocation.endedAt);
    const staleAfterEndedShift = Boolean(
      scheduleCtx?.recentlyEnded
      && !scheduleCtx.hasNewerAfterEnded
      && scheduleCtx.recentlyEnded.ends !== null
      && (agenda.lastTick ?? -Infinity) <= scheduleCtx.recentlyEnded.ends,
    );
    // In blind play only reveal agenda.locationId when publicSummary exists or spoilers is on.
    if (!fogBlocked && !staleAfterExpiredLoc && !staleAfterEndedShift && (spoilers || Boolean(agenda.publicSummary?.trim()))) {
      return compactText(safeEntityName(index, agenda.locationId), 20);
    }
  }
  return '';
}

/** Build the sorted, blind-safe list of offscreen active/known non-player characters. */
export function buildOffscreenCast(
  engine: Pick<CanonEngine, 'entitySnapshotAt'>,
  campaign: CampaignData,
  replay: any,
  index: any,
  presentCast: readonly OverviewPersonChip[] | undefined,
  player: string | null | undefined,
  nowTick: number,
  spoilers: boolean,
  indirectCast?: readonly OverviewIndirectPersonChip[],
  directory?: ReturnType<typeof entityDirectory>,
): { items: OverviewOffscreenPerson[]; total: number; agendas: Map<string, PersonalAgenda> } {
  const agendas = collectReducedAgendas(campaign, replay, index, nowTick);
  const pSet = playerIdSet(index, player);
  const presentSet = new Set<string>([
    ...(presentCast || []).map((p) => p.id),
    ...(indirectCast || []).map((p) => p.id),
  ]);

  // Track candidate metadata: appearances, recency (floor index & tick), relation weight
  const candidates = new Map<string, {
    appearances: number;
    lastTick: number;
    lastFloor: number;
    hasRelation: boolean;
    hasAgenda: boolean;
  }>();

  const touch = (rawId: string, patch: { appearances?: number; tick?: number; floor?: number; hasRelation?: boolean; hasAgenda?: boolean }) => {
    const id = normalizePersonId(index, rawId);
    if (!id || pSet.has(id) || presentSet.has(id)) return;
    if (safeEntityKind(index, id) !== 'person') return;
    const prev = candidates.get(id) ?? { appearances: 0, lastTick: -Infinity, lastFloor: -1, hasRelation: false, hasAgenda: false };
    candidates.set(id, {
      appearances: Math.max(prev.appearances, patch.appearances ?? 0),
      lastTick: Math.max(prev.lastTick, patch.tick ?? -Infinity),
      lastFloor: Math.max(prev.lastFloor, patch.floor ?? -1),
      hasRelation: prev.hasRelation || Boolean(patch.hasRelation),
      hasAgenda: prev.hasAgenda || Boolean(patch.hasAgenda),
    });
  };

  // 1) Blind-safe entityDirectory (already enforces playerVisible, gate_*, privateCommits & anonymous shielding)
  let dir: ReturnType<typeof entityDirectory> | null = null;
  try {
    dir = directory ?? entityDirectory(index, spoilers, player);
    if (dir?.appearances) {
      for (const [id, seen] of dir.appearances.entries()) {
        if (!spoilers && !dir.allowed(id)) continue;
        if ((seen?.count ?? 0) > 0) touch(id, { appearances: seen.count });
      }
    }
    // Also include runtime-created visible person entities introduced in play (e.g. persona_seed)
    const runtimeEntities: Iterable<any> = replay?.state?.runtimeEntities?.values?.() ?? [];
    for (const e of runtimeEntities) {
      if (!e || e.kind !== 'person') continue;
      if (!spoilers && dir && !dir.allowed(e.id)) continue;
      const b = dir?.brief?.(e.id);
      if (b && (b.source === 'play' || b.appearances > 0)) {
        touch(e.id, { appearances: Math.max(1, b.appearances) });
      }
    }
  } catch { dir = null; }

  // 2) Active direct non-neutral relations with player
  const playerRelSet = new Set<string>();
  if (player && typeof index?.relationsOf === 'function') {
    try {
      for (const { other, rel } of index.relationsOf(player) || []) {
        if (!other || rel?.ended) continue;
        if (rel?.bond && NEUTRAL_BOND_RE.test(rel.bond) && !rel.views?.some((v: any) => v?.sees?.trim())) continue;
        const cid = normalizePersonId(index, other);
        if (!spoilers && dir && !dir.allowed(cid)) continue;
        playerRelSet.add(cid);
        touch(cid, { hasRelation: true, tick: rel?.since ?? -Infinity });
      }
    } catch { /* ignore */ }
  }

  // 3) Visible occurrences recency (strictly <= nowTick when !spoilers)
  const occs: Iterable<any> = replay?.state?.occurrences?.values?.() ?? [];
  for (const o of occs) {
    if (!o) continue;
    if (!spoilers) {
      if (o.time?.lo != null && o.time.lo > nowTick) continue;
      if (!playerVisible(index, o.visibility, player)) continue;
      const rec = replay.state.recordById?.get?.(o.recordId);
      if (rec && !playerVisible(index, rec.visibility, player)) continue;
    }
    const ids = !spoilers && o.anonymous ? (o.affected || []) : [...(o.actors || []), ...(o.affected || [])];
    const tick = typeof o.time?.lo === 'number' ? o.time.lo : -Infinity;
    for (const rawId of ids) {
      const cid = normalizePersonId(index, rawId);
      if (!spoilers && dir && !dir.allowed(cid)) continue;
      touch(cid, { appearances: 1, tick });
    }
  }

  // 4) Past applied GM scenes (`interp.present`) for recent floor index (committed active branch only)
  const manifestKeySet = new Set<string>((campaign.manifest || []).map((m) => baseKey(m)));
  const applied = replay?.applied || [];
  for (let i = 0; i < applied.length; i++) {
    const a = applied[i];
    if (!a?.interp || a.interp.flashback) continue;
    if (manifestKeySet.size > 0 && a.key && !manifestKeySet.has(a.key)) continue;
    const tick = typeof a.interp.sceneEnd?.lo === 'number' ? a.interp.sceneEnd.lo : -Infinity;
    for (const rawId of a.interp.present || []) {
      const cid = normalizePersonId(index, rawId);
      if (!spoilers && dir && !dir.allowed(cid)) continue;
      touch(cid, { appearances: 1, floor: i, tick });
    }
  }

  // 5) Active Living World agendas for known/visible acquaintances
  for (const [k, a] of agendas.entries()) {
    if (k.startsWith('cluster:')) continue;
    const fogBlocked = Boolean(a.fogVeiled && !a.discoveredByPlayer && !spoilers);
    if (fogBlocked) continue;
    if (!spoilers && dir && !dir.allowed(k)) continue;
    if (spoilers || candidates.has(k) || playerRelSet.has(k) || Boolean(a.publicSummary?.trim())) {
      touch(k, { hasAgenda: true, tick: a.lastTick });
    }
  }

  // 6) M28.13i clock-settled scheduled duties (active & recentlyEnded, blind-safe)
  const resolvedSchedules = resolveVisibleSchedules(replay?.state, index, nowTick, spoilers, player);
  for (const s of [...resolvedSchedules.active, ...resolvedSchedules.recentlyEnded]) {
    for (const rawId of s.actors) {
      const cid = normalizePersonId(index, rawId);
      if (!spoilers && dir && !dir.allowed(cid)) continue;
      touch(cid, { appearances: 1, tick: Math.max(s.createdTick, s.starts) });
    }
  }

  // Rank candidates by recency + relation importance + activity
  const ranked = [...candidates.entries()].map(([id, meta]) => {
    const recencyBoost = meta.lastFloor >= 0 ? Math.min(40, (meta.lastFloor + 1) * 2) : 0;
    const relBoost = meta.hasRelation ? 35 : 0;
    const agendaBoost = meta.hasAgenda ? 18 : 0;
    const appBoost = Math.min(24, meta.appearances * 3);
    return { id, meta, score: recencyBoost + relBoost + agendaBoost + appBoost };
  }).sort((a, b) =>
    b.score - a.score
    || (b.meta.lastTick - a.meta.lastTick)
    || (b.meta.lastFloor - a.meta.lastFloor)
    || safeEntityName(index, a.id).localeCompare(safeEntityName(index, b.id), 'zh-Hans-CN'),
  );

  // Project location & status (bounded to top 48 for instant 0-lag rendering; UI displays top 24 + expand)
  const capped = ranked.slice(0, 48);
  const items: OverviewOffscreenPerson[] = capped.map(({ id, meta, score }) => {
    const agenda = findAgendaFor(agendas, index, id);
    const snap = readEntitySnapshotSafe(engine, id, nowTick, spoilers);
    const sch = entityScheduleSummary(resolvedSchedules, index, id);
    const scheduleCtx: EntityScheduleContext = {
      active: sch.active,
      recentlyEnded: sch.recentlyEnded,
      hasNewerAfterEnded: sch.recentlyEnded?.ends != null
        ? hasNewerActivityAfter(replay, index, id, sch.recentlyEnded.ends, nowTick, spoilers, player, false)
        : false,
    };
    const location = extractCompactLocation(snap, replay?.state, index, id, agenda, nowTick, spoilers, player, scheduleCtx);
    const status = extractCompactStatus(snap, replay?.state, index, id, agenda, nowTick, spoilers, player, scheduleCtx);
    return {
      id,
      name: safeEntityName(index, id),
      location,
      status,
      score,
      lastSeenTick: Number.isFinite(meta.lastTick) ? meta.lastTick : -Infinity,
    };
  });

  return { items, total: ranked.length, agendas };
}

function isWornOrEquipment(h: Holding): boolean {
  if (h.slot && h.slot.trim()) return true;
  if (CLOTHING_OR_GEAR_RE.test(h.name || '')) return true;
  if (h.condition && CLOTHING_OR_GEAR_RE.test(h.condition)) return true;
  return false;
}

function holdingMatchesEntity(index: any, holderId: string | undefined, targetId: string): boolean {
  if (!holderId) return false;
  if (holderId === targetId) return true;
  return normalizePersonId(index, holderId) === targetId;
}

function matchLoreVariantForCharacter(
  groups: readonly LoreVariantGroup[] | undefined,
  campaign: CampaignData,
  index: any,
  entityId: string,
  name: string,
): CharacterPeekLoreVariant | null {
  if (!groups?.length) return null;
  const normName = (s: unknown) =>
    String(s ?? '')
      .normalize('NFKC')
      .replace(/[（(][^()（）]*[)）]\s*$/, '')
      .trim()
      .toLowerCase();

  const charNames = new Set<string>();
  const addName = (raw: unknown) => {
    const n = normName(raw);
    if (n.length >= 1) charNames.add(n);
  };
  addName(name);
  if (typeof index?.allNames === 'function') {
    try {
      for (const a of index.allNames(entityId) || []) addName(a);
    } catch { /* ignore */ }
  }
  if (!charNames.size) return null;

  const matched = groups.filter(
    (g) => g.localRouteSupported && g.variants.length >= 2 && g.identityNames.some((n) => charNames.has(n)),
  );
  if (!matched.length) return null;

  const exactChar = normName(name);
  matched.sort(
    (a, b) =>
      Number(normName(b.characterName) === exactChar) - Number(normName(a.characterName) === exactChar)
      || Number(b.groupKind === 'temporal') - Number(a.groupKind === 'temporal')
      || b.variants.length - a.variants.length,
  );
  const group = matched[0];
  const savedRoute = campaign.worldVariantRoutes?.[group.groupKey] ?? null;
  const routeValid = savedRoute && group.variants.some((v) => String(v.uid) === String(savedRoute.selectedUid));

  const mode: 'auto' | 'manual' | 'disk' = routeValid ? savedRoute!.mode : 'disk';
  const selectedUid = routeValid ? savedRoute!.selectedUid : group.diskDefaultUid;
  const reason = routeValid
    ? savedRoute!.reason
    : (group.groupKind === 'preference'
        ? '当前沿用原书默认（可在此一键切换，仅本局生效，不改原世界书）'
        : '尚未自动路由，当前沿用原书默认（可在此一键手动锁定）');

  return {
    groupKey: group.groupKey,
    book: group.book,
    characterName: group.characterName,
    groupKind: group.groupKind,
    mode,
    reason,
    options: group.variants.map((v) => ({
      uid: v.uid,
      label: v.parsed.variantLabel || v.parsed.baseName || v.title,
      title: v.title,
      diskDefault: !v.diskDisabled,
      selected: selectedUid !== null && String(v.uid) === String(selectedUid),
    })),
  };
}

/** Build the complete read-only Character Peek Card payload (0 extra LLM calls). */
export function buildCharacterPeekData(opts: {
  engine: Pick<CanonEngine, 'entitySnapshotAt' | 'mindPlanFor'>;
  campaign: CampaignData;
  replay: any;
  index: any;
  entityId: string;
  present: boolean;
  presenceStatus?: CharacterPresenceStatus;
  currentLocation: OverviewLocation;
  player: string | null | undefined;
  nowTick: number;
  spoilers: boolean;
  assets?: Assets;
  agendas?: Map<string, PersonalAgenda>;
  loreVariantGroups?: readonly LoreVariantGroup[];
}): CharacterPeekData {
  const { engine, campaign, replay, index, present, currentLocation, player, nowTick, spoilers } = opts;
  const presenceStatus: CharacterPresenceStatus = opts.presenceStatus ?? (present ? 'present' : 'offscreen');
  const entityId = normalizePersonId(index, opts.entityId);
  const name = safeEntityName(index, entityId);
  const agendas = opts.agendas ?? collectReducedAgendas(campaign, replay, index, nowTick);
  const agenda = findAgendaFor(agendas, index, entityId);
  const snap = readEntitySnapshotSafe(engine, entityId, nowTick, spoilers);

  // 1) Location & status (M28.11 fix: physically present cast ALWAYS prefers current scene location over stale old location facts;
  //    M28.13i fix: expired location never snaps back to an older room, and clock-settled schedules update offscreen location/status)
  const resolvedSchedules = resolveVisibleSchedules(replay?.state, index, nowTick, spoilers, player);
  const sch = entityScheduleSummary(resolvedSchedules, index, entityId);
  const scheduleCtx: EntityScheduleContext = {
    active: sch.active,
    recentlyEnded: sch.recentlyEnded,
    hasNewerAfterEnded: sch.recentlyEnded?.ends != null
      ? hasNewerActivityAfter(replay, index, entityId, sch.recentlyEnded.ends, nowTick, spoilers, player, present)
      : false,
  };
  const ownLoc = extractCompactLocation(snap, replay?.state, index, entityId, agenda, nowTick, spoilers, player, scheduleCtx);
  const locationLabel = (present && currentLocation.located)
    ? currentLocation.label
    : (ownLoc || '暂未定位');
  const statusSummary = extractCompactStatus(snap, replay?.state, index, entityId, agenda, nowTick, spoilers, player, scheduleCtx, 36) || '暂无异常状态记录';

  // 2) Clothing / equipment + carried items + wallets from assetState(campaign)
  const privateLedger=spoilers||!!player&&entityId===player;
  const fullAssets = opts.assets ?? assetState(campaign);
  const byId = new Map(fullAssets.items.map((x) => [x.id, x]));
  const held = fullAssets.items.filter((x) => privateLedger&&x.kind !== 'property' && holdingMatchesEntity(index, x.holder, entityId));

  const wornAndEquipped: CharacterPeekItem[] = [];
  const carriedItems: CharacterPeekItem[] = [];

  for (const x of held) {
    const boxName = x.inside ? byId.get(x.inside)?.name : '';
    const where = boxName ? `放在 ${boxName}` : x.slot ? `已装备 · ${x.slot}` : x.location && x.location !== '随身' ? x.location : '随身';
    const detailParts = [where, x.condition || '', x.owner && !holdingMatchesEntity(index, x.owner, entityId) ? `所属 ${safeEntityName(index, x.owner)}` : ''].filter(Boolean);
    const entry: CharacterPeekItem = {
      id: x.id,
      name: x.name,
      count: x.count,
      badge: x.slot ? x.slot : (isWornOrEquipment(x) ? '穿戴' : ''),
      detail: detailParts.join(' · '),
    };
    if (isWornOrEquipment(x)) wornAndEquipped.push(entry);
    else carriedItems.push(entry);
  }
  wornAndEquipped.sort((a, b) => Number(Boolean(b.badge && b.badge !== '穿戴')) - Number(Boolean(a.badge && a.badge !== '穿戴')) || a.name.localeCompare(b.name, 'zh-Hans-CN'));
  carriedItems.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));

  // Supplementary outfit / equipment / carried facts from entitySnapshotAt or replay.state.facts (deduped against assetJournal)
  const wornKeys = new Set<string>(wornAndEquipped.map((x) => normalizeGearDedupKey(x.name)).filter(Boolean));
  const outfitNotes: string[] = [];
  for (const note of collectVisibleFactValues(snap, replay?.state, index, entityId, OUTFIT_FACT_PREDICATE_RE, nowTick, spoilers, player, false)) {
    if (!isDuplicateOfExisting(note, wornKeys)) {
      wornKeys.add(normalizeGearDedupKey(note));
      outfitNotes.push(note);
    }
  }
  const equipmentNotes: string[] = [];
  for (const item of collectVisibleFactValues(snap, replay?.state, index, entityId, EQUIPMENT_FACT_PREDICATE_RE, nowTick, spoilers, player, true)) {
    if (!isDuplicateOfExisting(item, wornKeys)) {
      wornKeys.add(normalizeGearDedupKey(item));
      equipmentNotes.push(item);
    }
  }
  const carriedKeys = new Set<string>(carriedItems.map((x) => normalizeGearDedupKey(x.name)).filter(Boolean));
  const carriedNotes: string[] = [];
  for (const item of collectVisibleFactValues(snap, replay?.state, index, entityId, CARRIED_FACT_PREDICATE_RE, nowTick, spoilers, player, true)) {
    if (!isDuplicateOfExisting(item, carriedKeys) && !isDuplicateOfExisting(item, wornKeys)) {
      carriedKeys.add(normalizeGearDedupKey(item));
      carriedNotes.push(item);
    }
  }

  const wallets: CharacterPeekWallet[] = fullAssets.accounts
    .filter((a) => privateLedger&&holdingMatchesEntity(index, a.owner, entityId))
    .map((a) => ({
      name: a.name,
      amount: formatMoney(a.cents),
      currency: a.currency,
    }));

  // 3) Active relation to player (address + bond + attitude/sees — ZERO affinity bars)
  let relationToPlayer: CharacterPeekRelation | null = null;
  const pSet = playerIdSet(index, player);
  if (pSet.size > 0) {
    const relList: Array<{ other: string; rel: any }> = [];
    if (typeof index?.relationsOf === 'function') {
      try { relList.push(...(index.relationsOf(entityId) || [])); } catch { /* ignore */ }
    }
    if (!relList.length && snap?.relations?.length) {
      for (const r of snap.relations) relList.push({ other: r.other, rel: r.rel });
    }
    const match = relList.find((r) => pSet.has(r.other) || pSet.has(normalizePersonId(index, r.other)));
    if (match?.rel) {
      const rel = match.rel;
      const myView = (rel.views || []).find((v: any) => v && (v.who === entityId || normalizePersonId(index, v.who) === entityId));
      const addressList = Array.isArray(myView?.address)
        ? myView.address
          .map((a: any) => {
            if (typeof a === 'string') return a.trim();
            const term = String(a?.term ?? a?.form ?? a?.text ?? '').trim();
            if (!term) return '';
            const when = typeof a?.when === 'string' && a.when.trim() ? `（${a.when.trim()}）` : '';
            return `「${term}」${when}`;
          })
          .filter(Boolean)
        : [];
      const bond = String(rel.bond || '').trim();
      const sees = String(myView?.sees || '').trim();
      const together = String(rel.together || '').trim();
      if (bond || sees || addressList.length || together) {
        relationToPlayer = { bond, address: [...new Set<string>(addressList)], sees, together };
      }
    }
  }

  // 4) Public update / current goal (Living World PersonalAgenda or latest visible scene)
  // Strict blind-play rule: when !spoilers, only `publicSummary` is directly exposed from agenda;
  // `goal` / `progress` / `nextMove` are only shown directly when `spoilers` is enabled.
  const fogBlocked = Boolean(agenda && agenda.fogVeiled && !agenda.discoveredByPlayer && !spoilers);
  let publicUpdate: CharacterPeekPublicUpdate | null = null;
  if (agenda && !fogBlocked) {
    const publicSummary = (agenda.publicSummary || '').trim();
    const goal = spoilers ? (agenda.goal || '').trim() : '';
    const progress = spoilers ? (agenda.progress || '').trim() : '';
    const nextMove = spoilers ? (agenda.nextMove || '').trim() : '';
    if (publicSummary || goal || progress || nextMove) {
      publicUpdate = { publicSummary, goal, progress, nextMove, recentScene: '' };
    }
  }
  if (!publicUpdate) {
    // Fallback to latest visible occurrence involving this character
    const occList = [...(replay?.state?.occurrences?.values?.() ?? [])]
      .filter((o: any) => {
        if (!o) return false;
        if (!spoilers) {
          if (o.time?.lo != null && o.time.lo > nowTick) return false;
          if (!playerVisible(index, o.visibility, player)) return false;
          const rec = replay.state.recordById?.get?.(o.recordId);
          if (rec && !playerVisible(index, rec.visibility, player)) return false;
        }
        const ids = !spoilers && o.anonymous ? (o.affected || []) : [...(o.actors || []), ...(o.affected || [])];
        return ids.some((raw: string) => normalizePersonId(index, raw) === entityId);
      })
      .sort((a: any, b: any) => (b.time?.lo ?? 0) - (a.time?.lo ?? 0) || (b.seq ?? 0) - (a.seq ?? 0));
    const latestOcc = occList[0];
    if (latestOcc?.title) {
      publicUpdate = {
        publicSummary: '',
        goal: '',
        progress: '',
        nextMove: '',
        recentScene: compactText(latestOcc.title, 60),
      };
    }
  }

  // 5) Inner thoughts / private schemes (PersonalAgenda.privatePlan + live TurnMindPlanNote)
  const privatePlan = agenda && !fogBlocked ? (agenda.privatePlan || '').trim() : '';
  const mindPlan = typeof engine.mindPlanFor === 'function' ? engine.mindPlanFor(entityId) : null;
  const hasInnerThoughts = Boolean(privatePlan || mindPlan);
  const innerThoughts: CharacterPeekInnerThoughts | null = hasInnerThoughts
    ? { privatePlan, mindPlan }
    : null;

  // 6) M28.15: Worldbook temporal / mutual-exclusion variant selector (0-cost in-memory match)
  const variant=matchLoreVariantForCharacter(opts.loreVariantGroups,campaign,index,entityId,name);
  const loreVariant=spoilers||!variant?variant:{...variant,book:'本局世界书',characterName:name,
    reason:'盲玩隐藏真实形态名和匹配依据，仍可按编号切换。',
    options:variant.options.map((o,i)=>({...o,title:'形态 '+(i+1),label:'形态 '+(i+1)}))};

  return {
    entityId,
    name,
    present,
    presenceStatus,
    locationLabel,
    statusSummary,
    loreVariant,
    wornAndEquipped,
    outfitNotes,
    equipmentNotes,
    carriedItems,
    carriedNotes,
    wallets,
    relationToPlayer,
    publicUpdate,
    innerThoughts,
    hasInnerThoughts,
  };
}

/** Build the merged, deduplicated player "当前装束与装备" summary for the top of Player Bag in `#ce-overview`.
 *  Reads player entity's `outfit` / `equipment` / `carried` facts and merges cleanly with manual `assetJournal` holdings
 *  so players can see their attire & gear even when `assetJournal` has 0 items. */
export function buildPlayerGearSummary(opts: {
  engine: Pick<CanonEngine, 'entitySnapshotAt'>;
  replay: any;
  index: any;
  playerId: string | null | undefined;
  nowTick: number;
  spoilers: boolean;
  bagItems?: ReadonlyArray<Pick<Holding, 'name' | 'slot' | 'condition'>>;
}): PlayerGearSummary {
  const empty: PlayerGearSummary = { outfit: [], equipment: [], carried: [], hasAny: false };
  if (!opts.playerId) return empty;
  const entityId = normalizePersonId(opts.index, opts.playerId);
  if (!entityId) return empty;
  const snap = readEntitySnapshotSafe(opts.engine, entityId, opts.nowTick, opts.spoilers);

  const outfit = collectVisibleFactValues(
    snap, opts.replay?.state, opts.index, entityId, OUTFIT_FACT_PREDICATE_RE, opts.nowTick, opts.spoilers, opts.playerId, false,
  );
  const outfitKeys = new Set<string>(outfit.map(normalizeGearDedupKey).filter(Boolean));

  const equipment: string[] = [];
  const equipKeys = new Set<string>(outfitKeys);
  const pushEquip = (name: string) => {
    const clean = name.replace(/\s+/g, ' ').trim();
    if (clean && !isDuplicateOfExisting(clean, equipKeys)) {
      equipKeys.add(normalizeGearDedupKey(clean));
      equipment.push(clean);
    }
  };
  for (const it of opts.bagItems || []) {
    if (it.slot?.trim() || CLOTHING_OR_GEAR_RE.test(it.name || '')) {
      pushEquip(it.slot?.trim() ? `${it.name}（${it.slot.trim()}）` : it.name);
      // Also register bare item name so auto-extracted `equipment` doesn't duplicate it
      const bare = normalizeGearDedupKey(it.name || '');
      if (bare) equipKeys.add(bare);
    }
  }
  const registeredCount = equipment.length;
  for (const it of opts.bagItems || []) equipKeys.add(normalizeGearDedupKey(it.name));
  for (const eq of collectVisibleFactValues(
    snap, opts.replay?.state, opts.index, entityId, EQUIPMENT_FACT_PREDICATE_RE, opts.nowTick, opts.spoilers, opts.playerId, true,
  )) {
    pushEquip(eq);
  }

  const carried: string[] = [];
  const carriedKeys = new Set<string>(equipKeys);
  const bagCarriedBare = new Set<string>();
  for (const it of opts.bagItems || []) {
    if (!it.slot?.trim() && !CLOTHING_OR_GEAR_RE.test(it.name || '')) {
      const bare = normalizeGearDedupKey(it.name || '');
      if (bare) bagCarriedBare.add(bare);
    }
  }
  const pushCarried = (name: string) => {
    const clean = name.replace(/\s+/g, ' ').trim();
    const key = normalizeGearDedupKey(clean);
    if (clean && key && !carriedKeys.has(key) && !bagCarriedBare.has(key)) {
      carriedKeys.add(key);
      carried.push(clean);
    }
  };
  for (const item of collectVisibleFactValues(
    snap, opts.replay?.state, opts.index, entityId, CARRIED_FACT_PREDICATE_RE, opts.nowTick, opts.spoilers, opts.playerId, true,
  )) {
    pushCarried(item);
  }

  const hasAny = outfit.length > 0 || equipment.length > 0 || carried.length > 0;
  return { outfit, equipment, inferredEquipment: equipment.slice(registeredCount), carried, hasAny };
}
