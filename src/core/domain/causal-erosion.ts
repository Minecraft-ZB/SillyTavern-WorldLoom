// Pure domain model for v2.1.0 Causal Erosion of original HARD anchors.
// Strictly depends only on domain/* and combat/state (no runtime/* or hosts/* imports).
import type {
  AnchorOverrideMode,
  CausalErosionChange,
  Condition,
  ErosionTier,
  HardAnchorPolicy,
  Id,
  PackEvent,
  SemanticErosionStatus,
} from './types';
import type { LoadedPack } from './pack';
import { normalizeName } from './pack';
import type { CausalErosionEntry, WorldState } from './reducer';
import { factAt } from './reducer';
import { bodyClusterOf, resolveIdentityLinks } from './identity-links';
import { statusesOf } from '../combat/state';

/** Cross-genre terminal unavailability vocabulary (irreversible death, annihilation, destruction, dissolution). */
export const TERMINAL_UNAVAILABLE_RE =
  /(?:死亡|已死|身亡|阵亡|牺牲|处决|抹杀|魂飞魄散|形神俱灭|毁灭|摧毁|炸毁|烧毁|坍塌|覆灭|瓦解|解散|彻底损毁|报废|\b(?:dead|deceased|killed|executed|destroyed|demolished|annihilated|dissolved|obliterated)\b)/i;

/** Cross-genre controlled / prolonged unavailability vocabulary (missing, incapacitated, comatose, detained, sealed, exiled). */
export const CONTROLLED_UNAVAILABLE_RE =
  /(?:失踪|下落不明|失联|失能|瘫痪|重伤昏迷|昏迷|植物人|被捕|逮捕|入狱|监禁|收押|羁押|拘留|关押|囚禁|软禁|俘虏|被俘|绑架|劫持|封印|镇压|流放|放逐|逐出|\b(?:missing|mia|incapacitated|comatose|unconscious|arrested|imprisoned|jailed|incarcerated|detained|captive|captured|kidnapped|abducted|sealed|banished|exiled)\b)/i;

const BYSTANDER_ROLE_RE =
  /(?:路人|旁观|围观|群众|背景|龙套|看客|目击者|\b(?:bystander|passerby|onlooker|extra|crowd|spectator|witness|background)\b)/i;

export interface CausalErosionReport {
  eventId: Id;
  original: 'HARD' | 'SOFT' | 'FREE';
  effective: 'HARD' | 'SOFT' | 'FREE';
  tier: ErosionTier;
  score: number;
  policy: HardAnchorPolicy;
  policyDowngraded?: boolean;
  override: AnchorOverrideMode;
  layer1Terminal: boolean;
  layer1Reasons: string[];
  semantic?: {
    status: 'weakened' | 'severed' | 'restored';
    citedOccurrenceIds: string[];
    reason: string;
    seq: number;
    source: 'impact' | 'backfill';
  };
  reasons: string[];
}

export interface RawSemanticErosionInput {
  event_id?: string;
  eventId?: string;
  status?: string;
  cited_occurrence_ids?: unknown;
  citedOccurrenceIds?: unknown;
  reason?: unknown;
}

const TIER_RANK: Record<ErosionTier, number> = {
  intact: 0,
  weakened: 1,
  severed: 2,
};

function maxTier(a: ErosionTier, b: ErosionTier): ErosionTier {
  return TIER_RANK[a] >= TIER_RANK[b] ? a : b;
}

function tierToClassification(tier: ErosionTier): 'HARD' | 'SOFT' | 'FREE' {
  if (tier === 'severed') return 'FREE';
  if (tier === 'weakened') return 'SOFT';
  return 'HARD';
}

function scoreToTier(score: number): ErosionTier {
  if (score >= 4) return 'severed';
  if (score >= 2) return 'weakened';
  return 'intact';
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function entityKind(pack: LoadedPack, state: WorldState, id: Id): string {
  return pack.entities.get(id)?.kind ?? state.runtimeEntities?.get(id)?.kind ?? 'other';
}

function entityDisplayName(pack: LoadedPack, state: WorldState, id: Id): string {
  return pack.entities.get(id)?.name ?? state.runtimeEntities?.get(id)?.name ?? id;
}

function entityAllNames(pack: LoadedPack, state: WorldState, id: Id): string[] {
  const pe = pack.entities.get(id);
  if (pe) return [pe.name, ...pe.aliases, pe.id];
  const re = state.runtimeEntities?.get(id);
  if (re) return [re.name, ...re.aliases, re.id];
  return [id];
}

function textMentionsEntity(rawText: string, normText: string, names: readonly string[]): boolean {
  for (const name of names) {
    const trimmed = String(name || '').trim();
    if (!trimmed) continue;
    const norm = normalizeName(trimmed);
    if (!norm) continue;
    if (norm.length >= 2) {
      if (normText.includes(norm)) return true;
    } else if (/^[a-z0-9]$/i.test(norm)) {
      if (new RegExp(`\\b${escapeRegExp(trimmed)}\\b`, 'i').test(rawText)) return true;
    }
  }
  return false;
}

interface PreconditionAnalysis {
  positiveFactSubjects: Set<Id>;
  expectsTerminal: Set<Id>;
  expectsControlled: Set<Id>;
  conjunctiveOccurred: Set<Id>;
  disjunctiveOccurredGroups: Id[][];
}

function analyzePreconditions(cond: Condition | undefined): PreconditionAnalysis {
  const positiveFactSubjects = new Set<Id>();
  const expectsTerminal = new Set<Id>();
  const expectsControlled = new Set<Id>();
  const conjunctiveOccurred = new Set<Id>();
  const disjunctiveOccurredGroups: Id[][] = [];

  if (!cond) {
    return { positiveFactSubjects, expectsTerminal, expectsControlled, conjunctiveOccurred, disjunctiveOccurredGroups };
  }

  const walk = (c: Condition, negated: boolean, conjunctive: boolean): void => {
    if ('all' in c) {
      for (const child of c.all) walk(child, negated, conjunctive);
      return;
    }
    if ('any' in c) {
      if (!negated && conjunctive && c.any.length === 1) {
        walk(c.any[0], false, true);
        return;
      }
      if (!negated && conjunctive && c.any.length > 1 && c.any.every((x) => 'occurred' in x)) {
        disjunctiveOccurredGroups.push(c.any.map((x) => (x as { occurred: Id }).occurred));
      }
      for (const child of c.any) walk(child, negated, false);
      return;
    }
    if ('not' in c) {
      walk(c.not, !negated, false);
      return;
    }
    if ('fact' in c) {
      const { entity_id: eid, predicate, value } = c.fact;
      if (!negated) {
        if ((predicate === 'alive' || predicate === 'exists') && value === false) {
          expectsTerminal.add(eid);
        } else if ((predicate === 'status' || predicate === 'condition') && typeof value === 'string') {
          const norm = value.normalize('NFKC').trim();
          if (TERMINAL_UNAVAILABLE_RE.test(norm)) expectsTerminal.add(eid);
          else if (CONTROLLED_UNAVAILABLE_RE.test(norm)) expectsControlled.add(eid);
          else positiveFactSubjects.add(eid);
        } else {
          positiveFactSubjects.add(eid);
        }
      } else {
        if ((predicate === 'alive' || predicate === 'exists') && value === true) {
          expectsTerminal.add(eid);
        }
      }
      return;
    }
    if ('occurred' in c) {
      if (!negated && conjunctive) {
        conjunctiveOccurred.add(c.occurred);
      }
    }
  };

  walk(cond, false, true);
  return { positiveFactSubjects, expectsTerminal, expectsControlled, conjunctiveOccurred, disjunctiveOccurredGroups };
}

type AvailabilityKind = 'available' | 'controlled' | 'terminal';

interface AvailabilityResult {
  kind: AvailabilityKind;
  detail?: string;
  viaMember?: Id;
}

function checkClusterAvailability(
  state: WorldState,
  members: readonly Id[],
  checkTick: number,
  expectsTerminal: ReadonlySet<Id>,
  expectsControlled: ReadonlySet<Id>,
): AvailabilityResult {
  let controlledHit: AvailabilityResult | null = null;
  const clusterExpectsTerminal = members.some((m) => expectsTerminal.has(m));
  const clusterExpectsControlled = members.some((m) => expectsControlled.has(m));

  for (const m of members) {
    if (!clusterExpectsTerminal) {
      const alive = factAt(state, m, 'alive', { tick: checkTick });
      if (alive.known && alive.value === false) {
        return { kind: 'terminal', detail: 'alive=false', viaMember: m };
      }
      const exists = factAt(state, m, 'exists', { tick: checkTick });
      if (exists.known && exists.value === false) {
        return { kind: 'terminal', detail: 'exists=false', viaMember: m };
      }
    }

    for (const pred of ['status', 'condition'] as const) {
      const f = factAt(state, m, pred, { tick: checkTick });
      if (!f.known || typeof f.value !== 'string') continue;
      const val = f.value.normalize('NFKC').trim();
      if (!val) continue;
      if (!clusterExpectsTerminal && TERMINAL_UNAVAILABLE_RE.test(val)) {
        return { kind: 'terminal', detail: `${pred}=${val}`, viaMember: m };
      }
      if (!clusterExpectsControlled && !controlledHit && CONTROLLED_UNAVAILABLE_RE.test(val)) {
        controlledHit = { kind: 'controlled', detail: `${pred}=${val}`, viaMember: m };
      }
    }

    if (state.combat?.statuses?.length) {
      for (const st of statusesOf(state, m, checkTick)) {
        if (st.until && st.until !== 'lasting' && 'event' in st.until) {
          const evEnd = state.eventEnds?.get(st.until.event);
          if (evEnd !== undefined && checkTick >= evEnd) continue;
        }
        const txt = (st.text || '').normalize('NFKC').trim();
        if (!txt) continue;
        if (!clusterExpectsTerminal && TERMINAL_UNAVAILABLE_RE.test(txt)) {
          return { kind: 'terminal', detail: `status:${txt}`, viaMember: m };
        }
        if (!clusterExpectsControlled && !controlledHit && CONTROLLED_UNAVAILABLE_RE.test(txt)) {
          controlledHit = { kind: 'controlled', detail: `status:${txt}`, viaMember: m };
        }
      }
    }
  }

  return controlledHit ?? { kind: 'available' };
}

interface Layer1Result {
  score: number;
  tier: ErosionTier;
  terminal: boolean;
  reasons: string[];
}

function evaluateLayer1(
  pack: LoadedPack,
  state: WorldState,
  ev: PackEvent,
  checkTick: number,
): Layer1Result {
  let score = 0;
  let terminal = false;
  const reasons: string[] = [];

  const links = resolveIdentityLinks(pack.identityLinks?.values(), state.identityLinks || []);
  const pre = analyzePreconditions(ev.canonical_preconditions);

  // Expand reflexive precondition protection across same_body clusters.
  const expectsTerminal = new Set<Id>();
  for (const id of pre.expectsTerminal) {
    for (const m of bodyClusterOf(links, id)) expectsTerminal.add(m);
  }
  const expectsControlled = new Set<Id>();
  for (const id of pre.expectsControlled) {
    for (const m of bodyClusterOf(links, id)) expectsControlled.add(m);
  }

  // 1. Conjunctive { occurred: U } where U is omitted -> +4, layer1Terminal = true.
  const omittedOccurred: Id[] = [];
  for (const u of pre.conjunctiveOccurred) {
    if (state.dispositions.get(u)?.disposition === 'omitted') {
      omittedOccurred.push(u);
    }
  }
  for (const grp of pre.disjunctiveOccurredGroups) {
    if (grp.every((u) => state.dispositions.get(u)?.disposition === 'omitted')) {
      for (const u of grp) {
        if (!omittedOccurred.includes(u)) omittedOccurred.push(u);
      }
    }
  }
  if (omittedOccurred.length > 0) {
    score += 4;
    terminal = true;
    const labels = omittedOccurred.map((u) => pack.events.get(u)?.title ?? u).join('、');
    reasons.push(`必需前置事件已被跳过（omitted）：${labels} (+4)`);
  }

  // 2. Partition participating entities into Core vs Supporting (with M15 bodyClusterOf expansion).
  const coreSeeds = new Set<Id>();
  for (const eid of pre.positiveFactSubjects) {
    if (!expectsTerminal.has(eid)) coreSeeds.add(eid);
  }
  for (const o of ev.outcomes || []) {
    if (!expectsTerminal.has(o.entity_id)) coreSeeds.add(o.entity_id);
  }
  for (const cm of ev.cast || []) {
    if (!BYSTANDER_ROLE_RE.test(cm.role || '') && !expectsTerminal.has(cm.entity_id)) {
      coreSeeds.add(cm.entity_id);
    }
  }
  for (const m of ev.sections?.motives || []) {
    for (const eid of m.entity_ids || []) {
      if (!expectsTerminal.has(eid)) coreSeeds.add(eid);
    }
  }
  if (ev.location_ids.length === 1 && !expectsTerminal.has(ev.location_ids[0])) {
    coreSeeds.add(ev.location_ids[0]);
  }

  const keyTextParts: string[] = [];
  if (ev.required_description) keyTextParts.push(ev.required_description);
  if (ev.sections?.trigger) keyTextParts.push(ev.sections.trigger);
  for (const m of ev.sections?.motives || []) {
    if (m.who) keyTextParts.push(m.who);
    if (m.motive) keyTextParts.push(m.motive);
  }
  const keyText = keyTextParts.join('\n').trim();
  if (keyText) {
    const normKeyText = normalizeName(keyText);
    const mentionCandidates = new Set<Id>([
      ...ev.entity_ids,
      ...ev.location_ids,
      ...(ev.cast || []).map((c) => c.entity_id),
    ]);
    for (const eid of mentionCandidates) {
      if (coreSeeds.has(eid) || expectsTerminal.has(eid)) continue;
      const names = entityAllNames(pack, state, eid);
      if (textMentionsEntity(keyText, normKeyText, names)) {
        coreSeeds.add(eid);
      }
    }
  }

  interface ClusterGroup {
    key: string;
    primary: Id;
    members: Id[];
    isPerson: boolean;
  }

  const coreClusters = new Map<string, ClusterGroup>();
  for (const eid of coreSeeds) {
    const members = bodyClusterOf(links, eid);
    const key = members.join('|');
    if (!coreClusters.has(key)) {
      const isPerson = members.some((m) => entityKind(pack, state, m) === 'person');
      coreClusters.set(key, { key, primary: eid, members, isPerson });
    }
  }

  const supportingClusters = new Map<string, ClusterGroup>();
  const allEventParticipants = new Set<Id>([
    ...ev.entity_ids,
    ...(ev.cast || []).map((c) => c.entity_id),
  ]);
  for (const eid of allEventParticipants) {
    const members = bodyClusterOf(links, eid);
    const key = members.join('|');
    if (coreClusters.has(key) || supportingClusters.has(key)) continue;
    const isPerson = members.some((m) => entityKind(pack, state, m) === 'person');
    supportingClusters.set(key, { key, primary: eid, members, isPerson });
  }

  // Evaluate core clusters.
  const terminalCores: string[] = [];
  const controlledCores: string[] = [];
  let corePersonClusterCount = 0;
  let controlledCorePersonCount = 0;

  for (const cg of coreClusters.values()) {
    const clusterProtectedTerminal = cg.members.some((m) => expectsTerminal.has(m));
    if (cg.isPerson && !clusterProtectedTerminal) corePersonClusterCount++;
    const avail = checkClusterAvailability(state, cg.members, checkTick, expectsTerminal, expectsControlled);
    if (avail.kind === 'terminal') {
      const label = formatClusterHit(pack, state, cg.primary, avail.viaMember, avail.detail);
      terminalCores.push(label);
    } else if (avail.kind === 'controlled') {
      const label = formatClusterHit(pack, state, cg.primary, avail.viaMember, avail.detail);
      controlledCores.push(label);
      if (cg.isPerson && !clusterProtectedTerminal) controlledCorePersonCount++;
    }
  }

  if (terminalCores.length > 0) {
    score += 4;
    terminal = true;
    reasons.push(`核心实体终态不可用：${terminalCores.join('、')} (+4)`);
  }

  if (controlledCores.length > 0) {
    const allCorePersonsControlled =
      corePersonClusterCount >= 2 && controlledCorePersonCount === corePersonClusterCount;
    if (allCorePersonsControlled) {
      score += 4;
      reasons.push(`所有核心角色均受控/失能至窗口终界：${controlledCores.join('、')} (+4)`);
    } else {
      score += 2;
      reasons.push(`核心实体长期受控/失能至窗口终界：${controlledCores.join('、')} (+2)`);
    }
  }

  // Evaluate supporting clusters (capped at +1 total regardless of count).
  const unavailableSupporting: string[] = [];
  for (const sg of supportingClusters.values()) {
    const avail = checkClusterAvailability(state, sg.members, checkTick, expectsTerminal, expectsControlled);
    if (avail.kind === 'terminal' || avail.kind === 'controlled') {
      unavailableSupporting.push(formatClusterHit(pack, state, sg.primary, avail.viaMember, avail.detail));
    }
  }
  if (unavailableSupporting.length > 0) {
    score += 1;
    reasons.push(`配角不可用（封顶+1）：${unavailableSupporting.join('、')} (+1)`);
  }

  // 3. Evaluate incoming causal edges (enables / motivates only; precedes & related ignored).
  const incoming = pack.edgesTo.get(ev.id) || [];
  const directUpstream = new Set<Id>();
  const directEnablesFrom = new Set<Id>();
  const motivatesDiverged: Id[] = [];

  for (const edge of incoming) {
    if (edge.relation === 'precedes' || edge.relation === 'related') continue;
    directUpstream.add(edge.from);
    const disp = state.dispositions.get(edge.from)?.disposition;
    if (edge.relation === 'enables') {
      directEnablesFrom.add(edge.from);
      if (disp === 'omitted') {
        score += 3;
        const title = pack.events.get(edge.from)?.title ?? edge.from;
        reasons.push(`直连上游 enables 事件已跳过（omitted）：${title} (+3)`);
      } else if (disp === 'diverged') {
        score += 2;
        const title = pack.events.get(edge.from)?.title ?? edge.from;
        reasons.push(`直连上游 enables 事件已偏离（diverged）：${title} (+2)`);
      }
    } else if (edge.relation === 'motivates') {
      if (disp === 'omitted') {
        score += 2;
        const title = pack.events.get(edge.from)?.title ?? edge.from;
        reasons.push(`直连上游 motivates 事件已跳过（omitted）：${title} (+2)`);
      } else if (disp === 'diverged') {
        motivatesDiverged.push(edge.from);
      }
    }
  }

  if (motivatesDiverged.length > 0) {
    score += 1;
    const labels = [...new Set(motivatesDiverged)].map((id) => pack.events.get(id)?.title ?? id).join('、');
    reasons.push(`直连上游 motivates 事件已偏离（封顶+1）：${labels} (+1)`);
  }

  // 2-hop enables omitted (capped at +1 total).
  const twoHopOmitted = new Set<Id>();
  for (const u of directEnablesFrom) {
    for (const e2 of pack.edgesTo.get(u) || []) {
      if (e2.relation !== 'enables') continue;
      if (e2.from === ev.id || directUpstream.has(e2.from)) continue;
      if (state.dispositions.get(e2.from)?.disposition === 'omitted') {
        twoHopOmitted.add(e2.from);
      }
    }
  }
  if (twoHopOmitted.size > 0) {
    score += 1;
    const labels = [...twoHopOmitted].map((id) => pack.events.get(id)?.title ?? id).join('、');
    reasons.push(`二跳上游 enables 事件已跳过（封顶+1）：${labels} (+1)`);
  }

  return {
    score,
    tier: scoreToTier(score),
    terminal,
    reasons,
  };
}

function formatClusterHit(
  pack: LoadedPack,
  state: WorldState,
  primary: Id,
  viaMember: Id | undefined,
  detail: string | undefined,
): string {
  const pName = entityDisplayName(pack, state, primary);
  const via =
    viaMember && viaMember !== primary
      ? `（同身马甲 ${entityDisplayName(pack, state, viaMember)}）`
      : '';
  return `${pName}${via}${detail ? `[${detail}]` : ''}`;
}

function cloneSemantic(sem: CausalErosionEntry['semantic']): CausalErosionReport['semantic'] {
  if (!sem) return undefined;
  return {
    status: sem.status,
    citedOccurrenceIds: [...sem.citedOccurrenceIds],
    reason: sem.reason,
    seq: sem.seq,
    source: sem.source,
  };
}

/** Unified pure evaluation of an event's effective classification and causal erosion state. */
export function evaluateCausalErosion(
  pack: LoadedPack,
  state: WorldState,
  eventId: Id,
  policy: HardAnchorPolicy = 'causal',
  nowTick?: number,
): CausalErosionReport {
  const ev = pack.events.get(eventId);
  if (!ev) {
    return {
      eventId,
      original: 'FREE',
      effective: 'FREE',
      tier: 'intact',
      score: 0,
      policy,
      override: 'auto',
      layer1Terminal: false,
      layer1Reasons: [],
      reasons: [],
    };
  }

  const entry = state.causalErosions?.get(eventId);
  const override: AnchorOverrideMode = entry?.override ?? 'auto';
  const semantic = cloneSemantic(entry?.semantic);

  if (ev.classification !== 'HARD') {
    return {
      eventId,
      original: ev.classification,
      effective: ev.classification,
      tier: 'intact',
      score: 0,
      policy,
      override: 'auto',
      layer1Terminal: false,
      layer1Reasons: [],
      reasons: [],
    };
  }

  // Already settled events keep their original classification and intact tier.
  if (state.dispositions.has(eventId)) {
    return {
      eventId,
      original: 'HARD',
      effective: 'HARD',
      tier: 'intact',
      score: 0,
      policy,
      override,
      layer1Terminal: false,
      layer1Reasons: [],
      ...(semantic ? { semantic } : {}),
      reasons: [],
    };
  }

  // Policy: strict -> all original HARD anchors stay HARD / intact (100% v2.0.3 compatible).
  if (policy === 'strict') {
    return {
      eventId,
      original: 'HARD',
      effective: 'HARD',
      tier: 'intact',
      score: 0,
      policy,
      override,
      layer1Terminal: false,
      layer1Reasons: [],
      ...(semantic ? { semantic } : {}),
      reasons: [],
    };
  }

  // Compute checkTick = max(nowTick ?? state.clock.lo ?? 0, window.hi).
  const timeEntry = pack.timeIndex.find((t) => t.id === eventId);
  const baseNow = nowTick ?? state.clock?.lo ?? 0;
  const checkTick = timeEntry ? Math.max(baseNow, timeEntry.hi) : baseNow;

  // Policy: sandbox -> all unsettled original HARD without single-event override downgrade to FREE.
  if (policy === 'sandbox') {
    if (override === 'lock_hard') {
      const reason = entry?.overrideReason
        ? `单条锁定为硬锚点：${entry.overrideReason}`
        : '单条覆写：锁定为硬锚点（lock_hard）';
      return {
        eventId,
        original: 'HARD',
        effective: 'HARD',
        tier: 'intact',
        score: 0,
        policy,
        policyDowngraded: false,
        override,
        layer1Terminal: false,
        layer1Reasons: [],
        ...(semantic ? { semantic } : {}),
        reasons: [reason],
      };
    }
    if (override === 'soft') {
      const reason = entry?.overrideReason
        ? `单条覆写为软建议：${entry.overrideReason}`
        : '单条覆写：降为软建议（soft）';
      return {
        eventId,
        original: 'HARD',
        effective: 'SOFT',
        tier: 'weakened',
        score: 0,
        policy,
        policyDowngraded: false,
        override,
        layer1Terminal: false,
        layer1Reasons: [],
        ...(semantic ? { semantic } : {}),
        reasons: [reason],
      };
    }
    if (override === 'free') {
      const reason = entry?.overrideReason
        ? `单条覆写为自由探索：${entry.overrideReason}`
        : '单条覆写：设为自由探索（free）';
      return {
        eventId,
        original: 'HARD',
        effective: 'FREE',
        tier: 'severed',
        score: 0,
        policy,
        policyDowngraded: false,
        override,
        layer1Terminal: false,
        layer1Reasons: [],
        ...(semantic ? { semantic } : {}),
        reasons: [reason],
      };
    }
    const l1 = evaluateLayer1(pack, state, ev, checkTick);
    const reasons = ['自由沙盒策略（sandbox）：未锁定硬锚点统一降为自由探索（FREE）', ...l1.reasons];
    return {
      eventId,
      original: 'HARD',
      effective: 'FREE',
      tier: 'severed',
      score: l1.score,
      policy,
      policyDowngraded: true,
      override,
      layer1Terminal: l1.terminal,
      layer1Reasons: l1.reasons,
      ...(semantic ? { semantic } : {}),
      reasons,
    };
  }

  // Policy: causal (default).
  const l1 = evaluateLayer1(pack, state, ev, checkTick);
  const layer2Tier: ErosionTier =
    semantic?.status === 'severed'
      ? 'severed'
      : semantic?.status === 'weakened'
        ? 'weakened'
        : 'intact';

  const reasons: string[] = [...l1.reasons];
  if (semantic) {
    if (semantic.status === 'weakened' || semantic.status === 'severed') {
      reasons.push(`语义因果评估(${semantic.status})：${semantic.reason}`);
    } else if (semantic.status === 'restored' && l1.terminal) {
      reasons.push(`语义恢复（restored）无法推翻终态硬条件破损`);
    }
  }

  // Single-event manual override takes precedence over automatic causal erosion.
  if (override === 'lock_hard') {
    reasons.push(
      entry?.overrideReason
        ? `手动覆写(lock_hard)：${entry.overrideReason}`
        : '手动覆写：锁定为硬锚点（lock_hard）',
    );
    return {
      eventId,
      original: 'HARD',
      effective: 'HARD',
      tier: 'intact',
      score: l1.score,
      policy,
      override,
      layer1Terminal: l1.terminal,
      layer1Reasons: l1.reasons,
      ...(semantic ? { semantic } : {}),
      reasons,
    };
  }
  if (override === 'soft') {
    reasons.push(
      entry?.overrideReason
        ? `手动覆写(soft)：${entry.overrideReason}`
        : '手动覆写：降为软建议（soft）',
    );
    return {
      eventId,
      original: 'HARD',
      effective: 'SOFT',
      tier: 'weakened',
      score: l1.score,
      policy,
      override,
      layer1Terminal: l1.terminal,
      layer1Reasons: l1.reasons,
      ...(semantic ? { semantic } : {}),
      reasons,
    };
  }
  if (override === 'free') {
    reasons.push(
      entry?.overrideReason
        ? `手动覆写(free)：${entry.overrideReason}`
        : '手动覆写：设为自由探索（free）',
    );
    return {
      eventId,
      original: 'HARD',
      effective: 'FREE',
      tier: 'severed',
      score: l1.score,
      policy,
      override,
      layer1Terminal: l1.terminal,
      layer1Reasons: l1.reasons,
      ...(semantic ? { semantic } : {}),
      reasons,
    };
  }

  const combinedTier = maxTier(l1.tier, layer2Tier);
  return {
    eventId,
    original: 'HARD',
    effective: tierToClassification(combinedTier),
    tier: combinedTier,
    score: l1.score,
    policy,
    override,
    layer1Terminal: l1.terminal,
    layer1Reasons: l1.reasons,
    ...(semantic ? { semantic } : {}),
    reasons,
  };
}

/** Return the effective classification ('HARD' | 'SOFT' | 'FREE') of a pack event under the active policy. */
export function effectiveClassification(
  pack: LoadedPack,
  state: WorldState,
  eventId: Id,
  policy: HardAnchorPolicy = 'causal',
  nowTick?: number,
): 'HARD' | 'SOFT' | 'FREE' {
  return evaluateCausalErosion(pack, state, eventId, policy, nowTick).effective;
}

/** Return unsettled finite-time events whose effective classification is still HARD, ordered by pack.timeIndex. */
export function effectivePendingHard(
  pack: LoadedPack,
  state: WorldState,
  policy: HardAnchorPolicy = 'causal',
  nowTick?: number,
): { event: PackEvent; lo: number; hi: number }[] {
  const out: { event: PackEvent; lo: number; hi: number }[] = [];
  for (const t of pack.timeIndex) {
    if (state.dispositions.has(t.id)) continue;
    const ev = pack.events.get(t.id);
    if (!ev || ev.classification !== 'HARD') continue;
    if (effectiveClassification(pack, state, t.id, policy, nowTick) === 'HARD') {
      out.push({ event: ev, lo: t.lo, hi: t.hi });
    }
  }
  return out;
}

/** Evaluate causal erosion reports for all original HARD events (both unsettled and settled) in the pack. */
export function evaluateAllHardErosions(
  pack: LoadedPack,
  state: WorldState,
  policy: HardAnchorPolicy = 'causal',
  nowTick?: number,
): Map<Id, CausalErosionReport> {
  const out = new Map<Id, CausalErosionReport>();
  for (const ev of pack.events.values()) {
    if (ev.classification !== 'HARD') continue;
    out.set(ev.id, evaluateCausalErosion(pack, state, ev.id, policy, nowTick));
  }
  return out;
}

const VALID_SEMANTIC_STATUSES: ReadonlySet<string> = new Set<SemanticErosionStatus>([
  'intact',
  'weakened',
  'severed',
  'restored',
]);

/**
 * Deterministic anti-hallucination validator for Layer 2 (semantic) causal erosion outputs.
 * Rejects unknown/non-HARD/settled events, missing/fabricated/unverified/undated/bootstrap citations,
 * and invalid `restored` transitions without newer verified evidence.
 */
export function validateSemanticErosions(
  pack: LoadedPack,
  state: WorldState,
  rawItems: readonly RawSemanticErosionInput[],
  source: 'impact' | 'backfill' = 'impact',
): { accepted: CausalErosionChange[]; rejected: Array<{ eventId: string; reason: string }> } {
  const accepted: CausalErosionChange[] = [];
  const rejected: Array<{ eventId: string; reason: string }> = [];
  if (!Array.isArray(rawItems)) return { accepted, rejected };

  const seenEventIds = new Set<string>();
  for (const raw of rawItems) {
    const eventId = String(raw?.event_id ?? raw?.eventId ?? '').trim();
    if (!eventId) {
      rejected.push({ eventId: '', reason: 'missing event_id' });
      continue;
    }
    if (seenEventIds.has(eventId)) {
      rejected.push({ eventId, reason: 'duplicate event_id in batch' });
      continue;
    }
    seenEventIds.add(eventId);

    const ev = pack.events.get(eventId);
    if (!ev) {
      rejected.push({ eventId, reason: `unknown event_id "${eventId}"` });
      continue;
    }
    if (ev.classification !== 'HARD') {
      rejected.push({ eventId, reason: `event "${eventId}" is ${ev.classification}, not an original HARD anchor` });
      continue;
    }
    if (state.dispositions.has(eventId)) {
      rejected.push({ eventId, reason: `event "${eventId}" is already settled` });
      continue;
    }

    const rawStatus = typeof raw?.status === 'string' ? raw.status.trim() : '';
    if (!VALID_SEMANTIC_STATUSES.has(rawStatus)) {
      rejected.push({ eventId, reason: `invalid semantic erosion status "${rawStatus}"` });
      continue;
    }
    const status = rawStatus as SemanticErosionStatus;
    const reason = typeof raw?.reason === 'string' ? raw.reason.trim() : '';

    if (status === 'intact') {
      accepted.push({
        eventId,
        mode: 'semantic',
        status: 'intact',
        citedOccurrenceIds: [],
        reason,
        source,
      });
      continue;
    }

    const rawCited = raw?.cited_occurrence_ids ?? raw?.citedOccurrenceIds;
    if (!Array.isArray(rawCited) || rawCited.length === 0) {
      rejected.push({ eventId, reason: `status "${status}" requires non-empty cited_occurrence_ids` });
      continue;
    }
    const citedIds = [...new Set(rawCited.map((x) => (typeof x === 'string' ? x.trim() : '')).filter(Boolean))];
    if (citedIds.length === 0) {
      rejected.push({ eventId, reason: `status "${status}" requires valid non-empty cited_occurrence_ids` });
      continue;
    }

    let citationError: string | null = null;
    for (const occId of citedIds) {
      const occ = state.occurrences.get(occId);
      if (!occ) {
        citationError = `cited occurrence "${occId}" does not exist in state.occurrences`;
        break;
      }
      if (occ.unverified === true) {
        citationError = `cited occurrence "${occId}" is unverified (rumor/hearsay)`;
        break;
      }
      if (occ.undated === true) {
        citationError = `cited occurrence "${occId}" is undated backstory`;
        break;
      }
      if (occ.origin === 'bootstrap') {
        citationError = `cited occurrence "${occId}" is bootstrap baseline history`;
        break;
      }
    }
    if (citationError) {
      rejected.push({ eventId, reason: citationError });
      continue;
    }

    if (status === 'restored') {
      const priorSemantic = state.causalErosions?.get(eventId)?.semantic;
      if (!priorSemantic || (priorSemantic.status !== 'weakened' && priorSemantic.status !== 'severed')) {
        rejected.push({
          eventId,
          reason: 'status "restored" requires prior semantic erosion status "weakened" or "severed"',
        });
        continue;
      }
      const hasNewerEvidence = citedIds.some((occId) => (state.occurrences.get(occId)?.seq ?? -1) > priorSemantic.seq);
      if (!hasNewerEvidence) {
        rejected.push({
          eventId,
          reason: `status "restored" requires at least one cited occurrence with seq > ${priorSemantic.seq}`,
        });
        continue;
      }
    }

    accepted.push({
      eventId,
      mode: 'semantic',
      status,
      citedOccurrenceIds: citedIds,
      reason,
      source,
    });
  }

  return { accepted, rejected };
}
