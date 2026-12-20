// Pure deterministic two-track organization scale & growth model.
// Strictly depends only on domain/* (zero LLM calls, zero runtime/* or hosts/* imports, no .aspects access).
import type { Id, OrgGrowthChange, OrgGrowthSource, OrgScaleTier } from './types';
import type { OrgGrowthEntry } from './reducer';
import { CONTROLLED_UNAVAILABLE_RE, TERMINAL_UNAVAILABLE_RE } from './causal-erosion';

export const ORG_SCALE_TIERS: readonly OrgScaleTier[] = [
  'nascent',
  'local',
  'regional',
  'continental',
  'transcendent',
];

export const ORG_TIER_MIDPOINT: Record<OrgScaleTier, number> = {
  nascent: 10,
  local: 30,
  regional: 52,
  continental: 74,
  transcendent: 92,
};

/** Map a 0..100 scale weight to its 5-level organization tier. */
export function tierForScaleWeight(weight: number): OrgScaleTier {
  const w = Number.isFinite(weight) ? Math.max(0, Math.min(100, weight)) : 0;
  if (w >= 85) return 'transcendent';
  if (w >= 65) return 'continental';
  if (w >= 40) return 'regional';
  if (w >= 20) return 'local';
  return 'nascent';
}

const ORG_DISSOLVED_EXTRA_SRC =
  '(?:解散|瓦解|覆灭|灭门|倒闭|破产|取缔|\\b(?:disbanded|defunct|collapsed|bankrupt|outlawed|abolished)\\b)';

/** Cross-genre organization dissolution vocabulary (reuses TERMINAL_UNAVAILABLE_RE + org dissolution terms). */
export const ORG_DISSOLVED_RE = new RegExp(`(?:${TERMINAL_UNAVAILABLE_RE.source}|${ORG_DISSOLVED_EXTRA_SRC})`, 'i');

const LORE_TIER_PATTERNS: readonly { weight: 85 | 65 | 40 | 20; re: RegExp }[] = [
  {
    weight: 85,
    re: /(?:跨界|诸天|仙朝|神庭|天庭|圣庭|星际联邦|银河联邦|星际帝国|银河帝国|星海霸主|跨星系|星系联盟|多元宇宙|万界|世界政府|全球联合政府|超维|寰宇|\b(?:interstellar\s+federation|galactic\s+(?:empire|federation|republic|alliance)|multiversal|transdimensional|celestial\s+court|immortal\s+dynasty|world\s+government|cosmic\s+(?:empire|order|coalition))\b)/i,
  },
  {
    weight: 65,
    re: /(?:帝国|王国|皇朝|王朝|公国|跨国财团|跨国集团|巨型财团|超级财团|财阀|财团|教廷|圣教|联邦|共和国|合众国|联盟政府|大陆联盟|议会联邦|霸主势力|顶级豪门|皇室|朝廷|大宗|圣地|古族|\b(?:empire|kingdom|dynasty|papacy|holy\s+see|federation|republic|megacorp(?:oration)?|conglomerate|zaibatsu|sovereign\s+state|continental\s+(?:alliance|league|union))\b)/i,
  },
  {
    weight: 40,
    re: /(?:区域|行省|省域|城邦|(?<!小|微|末流|残破)(?:宗门|门派|学院|军团|兵团|公会|教会)|学府|骑士团|商会联盟|大商会|教派|领主府|世家|集团公司|大型集团|总署|总局|\b(?:regional|province|provincial|city-state|academy|legion|order|guild|(?<!minor\s+)sect|church|syndicate|corporation|noble\s+house|canton)\b)/i,
  },
  {
    weight: 20,
    re: /(?:地方|支部|分部|分舵|分会|事务所|帮派|黑帮|帮会|小宗|散修盟|街道办|街区|镇卫|商行|商会|诊所|武装团|佣兵团|\b(?:local|branch|chapter|office|agency|firm|gang|crew|cartel\s+cell|minor\s+sect|outpost|precinct|district)\b)/i,
  },
];

export interface OrgAssetSignal {
  accountCount: number;
  netMajorAmount: number;
  distinctItems: number;
  propertyCount: number;
}

export interface OrgGrowthEvalInput {
  orgId: Id;
  name: string;
  tick: number;
  seq?: number;
  exists: boolean | null;
  status: string | null;
  activeMemberCount: number;
  hadHistoricalMembers?: boolean;
  hasActiveLeader: boolean;
  territoryCount: number;
  territoryIds?: Id[];
  subOrgCount?: number;
  assetSignal?: OrgAssetSignal;
  resourceFactCount?: number;
  totalEvents: number;
  recentEvents: number;
  activePulses?: number;
  visibleLoreText?: string;
  entries?: readonly OrgGrowthEntry[];
  visibleRecordIds?: ReadonlySet<string> | null;
  /** Optional baseline autoWeight computed at the active 'set' anchor tick for drift propagation. */
  autoWeightAtAnchor?: number;
}

export interface OrgScaleBreakdownItem {
  key: 'membership' | 'territory' | 'assets' | 'activity' | 'prior' | 'override';
  label: string;
  score: number;
  detail: string;
}

export interface OrgScaleSnapshot {
  tier: OrgScaleTier;
  scaleWeight: number;
  dissolved: boolean;
  impaired: boolean;
  peakTier?: OrgScaleTier;
  peakWeight?: number;
  source: 'auto' | OrgGrowthSource;
  breakdown: OrgScaleBreakdownItem[];
  note?: string;
  overrideRecordId?: string;
  territoryIds?: Id[];
}

function clamp(lo: number, hi: number, value: number): number {
  if (!Number.isFinite(value)) return lo;
  return Math.max(lo, Math.min(hi, value));
}

function detectLoreAnchor(name: string, visibleLoreText?: string): 0 | 20 | 40 | 65 | 85 {
  const combined = `${name || ''}\n${visibleLoreText || ''}`.trim();
  if (!combined) return 0;
  for (const { weight, re } of LORE_TIER_PATTERNS) {
    if (re.test(combined)) return weight;
  }
  return 0;
}

/**
 * Evaluate organization scale at a checkpoint by synthesizing Track 1 (deterministic auto derivation)
 * and Track 2 (replay-safe ledger overrides, deltas, dissolutions, restorations, and territory slots).
 */
export function evaluateOrgGrowth(input: OrgGrowthEvalInput): OrgScaleSnapshot {
  // ---- Track 2 reduction (filtered by tick, seq, and optional visibility) ----
  const visibleSet = input.visibleRecordIds ?? null;
  const activeEntries = (input.entries || [])
    .filter((e) => {
      if (e.orgId && input.orgId && e.orgId !== input.orgId) return false;
      if (e.tick > input.tick) return false;
      if (input.seq !== undefined && e.seq > input.seq) return false;
      if (visibleSet && !visibleSet.has(e.recordId)) return false;
      return true;
    })
    .sort((a, b) => a.tick - b.tick || a.seq - b.seq);

  let anchorWeight: number | null = null;
  let cumulativeDelta = 0;
  let forcedDissolved: boolean | null = null;
  let effectiveSource: 'auto' | OrgGrowthSource = 'auto';
  let note: string | undefined;
  let overrideRecordId: string | undefined;
  let hasDelta = false;
  let lastAppliedMode: OrgGrowthEntry['mode'] | null = null;
  const manualTerritorySet = new Set<Id>();

  for (const e of activeEntries) {
    if (e.mode === 'auto') {
      anchorWeight = null;
      cumulativeDelta = 0;
      forcedDissolved = null;
      effectiveSource = 'auto';
      note = undefined;
      overrideRecordId = undefined;
      hasDelta = false;
      lastAppliedMode = null;
      manualTerritorySet.clear();
      continue;
    }

    if (e.mode === 'dissolve') {
      forcedDissolved = true;
      effectiveSource = e.source;
      overrideRecordId = e.recordId;
      lastAppliedMode = 'dissolve';
      if (e.note) note = e.note;
      continue;
    }

    if (e.mode === 'restore') {
      forcedDissolved = false;
      effectiveSource = e.source;
      overrideRecordId = e.recordId;
      lastAppliedMode = 'restore';
      if (e.note) note = e.note;
      if (e.territoryIds?.length) {
        for (const tid of e.territoryIds) if (tid) manualTerritorySet.add(tid);
      }
      continue;
    }

    if (e.mode === 'set') {
      const explicitWeight =
        typeof e.weightDelta === 'number' && Number.isFinite(e.weightDelta)
          ? clamp(0, 100, Math.round(e.weightDelta))
          : (e.tier ? ORG_TIER_MIDPOINT[e.tier] : undefined);
      if (explicitWeight !== undefined) {
        anchorWeight = explicitWeight;
        cumulativeDelta = 0;
        hasDelta = false;
        effectiveSource = e.source;
        overrideRecordId = e.recordId;
        lastAppliedMode = 'set';
        if (e.note) note = e.note;
      }
      if (e.territoryIds?.length) {
        for (const tid of e.territoryIds) if (tid) manualTerritorySet.add(tid);
      }
      continue;
    }

    if (e.mode === 'delta') {
      const step =
        typeof e.weightDelta === 'number' && Number.isFinite(e.weightDelta)
          ? clamp(-100, 100, Math.round(e.weightDelta))
          : 0;
      cumulativeDelta += step;
      hasDelta = true;
      effectiveSource = e.source;
      overrideRecordId = e.recordId;
      lastAppliedMode = 'delta';
      if (e.note) note = e.note;
      if (e.territoryIds?.length) {
        for (const tid of e.territoryIds) if (tid) manualTerritorySet.add(tid);
      }
    }
  }

  const manualTerritoryIds = [...manualTerritorySet];

  // ---- Track 1 deterministic auto derivation ----
  const activeMembers = Math.max(0, Number.isFinite(input.activeMemberCount) ? input.activeMemberCount : 0);
  const membershipScore =
    Math.min(22, Math.round(6.5 * Math.log(1 + activeMembers))) + (input.hasActiveLeader ? 4 : 0);

  const baseTerritorySet = new Set((input.territoryIds || []).filter(Boolean));
  const extraManualTerritories = manualTerritoryIds.filter((id) => !baseTerritorySet.has(id)).length;
  const effectiveTerritoryCount =
    Math.max(0, Number.isFinite(input.territoryCount) ? input.territoryCount : 0) + extraManualTerritories;
  const subOrgCount = Math.max(0, Number.isFinite(input.subOrgCount ?? 0) ? (input.subOrgCount ?? 0) : 0);
  const propertyCount = Math.max(
    0,
    Number.isFinite(input.assetSignal?.propertyCount ?? 0) ? (input.assetSignal?.propertyCount ?? 0) : 0,
  );
  const sites = effectiveTerritoryCount + 1.5 * subOrgCount + propertyCount;
  const territoryScore = Math.min(24, Math.round(7.2 * Math.log(1 + Math.max(0, sites))));

  const sig = input.assetSignal;
  const netMajor = sig && Number.isFinite(sig.netMajorAmount) ? sig.netMajorAmount : 0;
  const distinctItems = sig && Number.isFinite(sig.distinctItems) ? Math.max(0, sig.distinctItems) : 0;
  const accountCount = sig && Number.isFinite(sig.accountCount) ? Math.max(0, sig.accountCount) : 0;
  const holdingUnits = distinctItems + 2 * propertyCount + accountCount;
  const cashPts = netMajor > 0 ? Math.min(9, Math.floor(Math.log10(1 + netMajor) * 1.5)) : 0;
  const holdingPts = holdingUnits > 0 ? Math.min(9, Math.round(2.8 * Math.log(1 + holdingUnits))) : 0;
  const resourceFactCount = Math.max(
    0,
    Number.isFinite(input.resourceFactCount ?? 0) ? (input.resourceFactCount ?? 0) : 0,
  );
  const baseAssetPts = cashPts + holdingPts;
  const assetScore =
    baseAssetPts > 0
      ? Math.min(18, baseAssetPts)
      : (resourceFactCount > 0 ? Math.min(6, resourceFactCount * 2) : 0);

  const totalEvents = Math.max(0, Number.isFinite(input.totalEvents) ? input.totalEvents : 0);
  const recentEvents = Math.max(0, Number.isFinite(input.recentEvents) ? input.recentEvents : 0);
  const activePulses = Math.max(0, Number.isFinite(input.activePulses ?? 0) ? (input.activePulses ?? 0) : 0);
  const activityScore =
    Math.min(11, Math.round(3.4 * Math.log(1 + totalEvents))) +
    Math.min(6, Math.round(2.4 * Math.log(1 + recentEvents + activePulses)));

  const loreAnchor = detectLoreAnchor(input.name, input.visibleLoreText);
  const hollowOrg = Boolean(input.hadHistoricalMembers) && activeMembers === 0 && !input.hasActiveLeader;
  const priorDecay = hollowOrg ? 0.45 : 1;

  const dynamicScore = membershipScore + territoryScore + assetScore + activityScore;
  const rawWeight = Math.min(
    100,
    Math.max(dynamicScore, Math.round(loreAnchor * priorDecay + dynamicScore * 0.22)),
  );

  const statusText = typeof input.status === 'string' ? input.status.trim() : '';
  const autoDissolved = input.exists === false || (Boolean(statusText) && ORG_DISSOLVED_RE.test(statusText));
  const autoImpaired = !autoDissolved && Boolean(statusText) && CONTROLLED_UNAVAILABLE_RE.test(statusText);
  const activeAutoWeight = clamp(0, 100, Math.round(rawWeight * (autoImpaired ? 0.75 : 1)));
  const autoWeight = autoDissolved ? 0 : activeAutoWeight;

  // ---- Synthesize Track 1 & Track 2 ----
  const dissolved = forcedDissolved === true ? true : forcedDissolved === false ? false : autoDissolved;
  const impaired = !dissolved && Boolean(statusText) && CONTROLLED_UNAVAILABLE_RE.test(statusText);
  const restoredAutoBase = clamp(0, 100, Math.round(rawWeight * (impaired ? 0.75 : 1)));

  let scaleWeight: number;
  if (dissolved) {
    scaleWeight = 0;
  } else if (anchorWeight !== null) {
    const anchorBaseAuto =
      input.autoWeightAtAnchor !== undefined && Number.isFinite(input.autoWeightAtAnchor)
        ? Math.round(input.autoWeightAtAnchor)
        : restoredAutoBase;
    const autoDrift = clamp(-20, 20, restoredAutoBase - anchorBaseAuto);
    scaleWeight = clamp(0, 100, Math.round(anchorWeight + autoDrift + cumulativeDelta));
  } else if (hasDelta) {
    scaleWeight = clamp(0, 100, Math.round(restoredAutoBase + cumulativeDelta));
  } else {
    scaleWeight = forcedDissolved === false ? restoredAutoBase : autoWeight;
  }

  const tier = tierForScaleWeight(scaleWeight);

  const breakdown: OrgScaleBreakdownItem[] = [
    {
      key: 'membership',
      label: '成员规模',
      score: membershipScore,
      detail: `活跃成员 ${activeMembers} 人${input.hasActiveLeader ? '（含在任首领）' : ''}`,
    },
    {
      key: 'territory',
      label: '据点版图',
      score: territoryScore,
      detail: `据点 ${effectiveTerritoryCount}${subOrgCount > 0 ? `、下属 ${subOrgCount}` : ''}${propertyCount > 0 ? `、不动产 ${propertyCount}` : ''}`,
    },
    {
      key: 'assets',
      label: '资产底蕴',
      score: assetScore,
      detail:
        baseAssetPts > 0
          ? `资金 ${cashPts} + 资产持仓 ${holdingPts}`
          : resourceFactCount > 0
            ? `资源事实 ${resourceFactCount} 项`
            : '无显著资产记录',
    },
    {
      key: 'activity',
      label: '事件活跃',
      score: activityScore,
      detail: `累计事件 ${totalEvents}、近期活跃 ${recentEvents + activePulses}`,
    },
  ];

  if (loreAnchor > 0) {
    breakdown.push({
      key: 'prior',
      label: '设定先验',
      score: Math.round(loreAnchor * priorDecay),
      detail: hollowOrg ? `文本先验 ${loreAnchor} × 空壳衰减 0.45` : `文本先验 ${loreAnchor}`,
    });
  }

  if (effectiveSource !== 'auto') {
    const modeDetail =
      lastAppliedMode === 'dissolve'
        ? '手动/剧情解散归零'
        : lastAppliedMode === 'restore'
          ? '恢复存续状态'
          : anchorWeight !== null
            ? `锚定基准 ${anchorWeight}${cumulativeDelta ? `，增量 ${cumulativeDelta > 0 ? `+${cumulativeDelta}` : cumulativeDelta}` : ''}`
            : `累计增量 ${cumulativeDelta > 0 ? `+${cumulativeDelta}` : cumulativeDelta}`;
    breakdown.push({
      key: 'override',
      label: '成长覆写',
      score: scaleWeight - autoWeight,
      detail: note ? `${modeDetail}（${note}）` : modeDetail,
    });
  }

  return {
    tier,
    scaleWeight,
    dissolved,
    impaired,
    source: effectiveSource,
    breakdown,
    ...(note !== undefined ? { note } : {}),
    ...(overrideRecordId !== undefined ? { overrideRecordId } : {}),
    ...(manualTerritoryIds.length ? { territoryIds: manualTerritoryIds } : {}),
  };
}

/** Compute the historical peak tier and scale weight across ordered or unordered snapshots. */
export function computeOrgPeak(
  samples: readonly OrgScaleSnapshot[],
): { peakTier: OrgScaleTier; peakWeight: number } | null {
  if (!samples.length) return null;
  let peakWeight = -1;
  for (const s of samples) {
    const candidate = Math.max(
      Number.isFinite(s.scaleWeight) ? s.scaleWeight : 0,
      typeof s.peakWeight === 'number' && Number.isFinite(s.peakWeight) ? s.peakWeight : 0,
    );
    if (candidate > peakWeight) peakWeight = candidate;
  }
  const clamped = clamp(0, 100, Math.round(peakWeight));
  return {
    peakTier: tierForScaleWeight(clamped),
    peakWeight: clamped,
  };
}

/** Project OrgGrowthChange records through a canonical entity remap, preserving optional omission of territoryIds. */
export function projectOrgGrowthChanges<T extends Pick<OrgGrowthChange, 'orgId' | 'territoryIds'>>(
  changes: readonly T[],
  mapId: (id: Id) => Id,
): T[] {
  return changes.map((c) => {
    const orgId = mapId(c.orgId);
    const hasTerritories = Boolean(c.territoryIds?.length);
    const mappedTerritories = hasTerritories
      ? [...new Set(c.territoryIds!.map(mapId).filter(Boolean))]
      : undefined;
    const territoriesChanged =
      hasTerritories &&
      (mappedTerritories!.length !== c.territoryIds!.length ||
        mappedTerritories!.some((id, idx) => id !== c.territoryIds![idx]));
    if (orgId === c.orgId && !territoriesChanged) return c;
    const next: T = { ...c, orgId };
    if (mappedTerritories?.length) next.territoryIds = mappedTerritories;
    else delete next.territoryIds;
    return next;
  });
}

/** Project WorldState.orgGrowth map through a canonical entity remap, merging aliased org buckets in (tick, seq) order. */
export function projectOrgGrowthMap(
  source: ReadonlyMap<Id, OrgGrowthEntry[]> | undefined,
  mapId: (id: Id) => Id,
): Map<Id, OrgGrowthEntry[]> {
  const out = new Map<Id, OrgGrowthEntry[]>();
  if (!source || !source.size) return out;
  for (const [rawOrgId, list] of source) {
    for (const entry of list) {
      const orgId = mapId(entry.orgId || rawOrgId);
      const hasTerritories = Boolean(entry.territoryIds?.length);
      const mappedTerritories = hasTerritories
        ? [...new Set(entry.territoryIds!.map(mapId).filter(Boolean))]
        : undefined;
      const territoriesChanged =
        hasTerritories &&
        (mappedTerritories!.length !== entry.territoryIds!.length ||
          mappedTerritories!.some((id, idx) => id !== entry.territoryIds![idx]));
      let projected: OrgGrowthEntry;
      if (orgId === entry.orgId && !territoriesChanged) {
        projected = entry;
      } else {
        projected = { ...entry, orgId };
        if (mappedTerritories?.length) projected.territoryIds = mappedTerritories;
        else delete projected.territoryIds;
      }
      const bucket = out.get(orgId);
      if (bucket) bucket.push(projected);
      else out.set(orgId, [projected]);
    }
  }
  for (const bucket of out.values()) {
    if (bucket.length > 1) bucket.sort((a, b) => a.tick - b.tick || a.seq - b.seq);
  }
  return out;
}
