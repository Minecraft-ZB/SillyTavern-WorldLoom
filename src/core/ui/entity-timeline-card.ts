// Reusable Entity Timeline Card UI component (shared by M24 panels & M25 3D spacetime tube).
// Zero external dependencies, zero host globals, zero direct `.aspects` access, 100% MiniDOM / Stub DOM safe.
import { t } from './i18n';

export type EntityTimelineKind = 'person' | 'organization';
export type TimelineOrgScaleTier = 'nascent' | 'local' | 'regional' | 'continental' | 'transcendent';
export type TimelineOrgGrowthSource = 'auto' | 'ui' | 'living_world' | 'convergence';

export interface EntityTimelineMilestone {
  id: string;
  tick: number;
  label: string;
  when: string;
  phase: 'past' | 'now' | 'future';
  kinds: string[];
  manual?: boolean;
  recordId?: string;
  summary?: string;
  eventId?: string;
}

export interface TimelineOrgScaleInfo {
  tier: TimelineOrgScaleTier;
  scaleWeight: number;
  dissolved: boolean;
  impaired?: boolean;
  peakTier?: TimelineOrgScaleTier;
  peakWeight?: number;
  source: TimelineOrgGrowthSource;
  breakdown?: { key: string; label: string; score: number; detail?: string }[];
  note?: string;
  overrideRecordId?: string;
  territoryIds?: string[];
}

export interface EntityTimelineSnapshotView {
  entityId: string;
  entityKind: EntityTimelineKind;
  tick: number;
  when: string;
  name: string;
  aliases?: string[];
  alive?: boolean | null;
  status?: string | null;
  locationName?: string | null;
  // Person dimensions
  nature?: { habits?: string; uses?: string; others?: string; limits?: string; perceives?: string } | null;
  abilities?: string[];
  combatStatuses?: string[];
  relations?: { targetId: string; targetName: string; bond: string; ended?: boolean; identityMode?: 'same_body' | 'linked_mind' }[];
  identityLinks?: { peerId: string; peerName: string; mode: 'same_body' | 'linked_mind'; secrecy?: string }[];
  // Organization dimensions
  scale?: TimelineOrgScaleInfo | null;
  leader?: { id?: string; name: string } | null;
  members?: { id?: string; name: string }[];
  territories?: { id?: string; name: string }[];
  // Assets, facts & occurrences
  assets?: { accounts: string[]; accountsRedacted?: boolean; items: string[]; obligations?: string[] } | null;
  facts?: { predicate: string; value: string }[];
  occurrences?: { id: string; title: string; when: string }[];
}

export interface EntityTimelineSnapshotDiff {
  hasChanges: boolean;
  changeCount: number;
  nameChanged?: { before: string; after: string };
  statusChanged?: { before: string; after: string };
  locationChanged?: { before: string; after: string };
  factsAdded: string[];
  factsChanged: string[];
  factsRemoved: string[];
  abilitiesAdded: string[];
  abilitiesRemoved: string[];
  combatAdded: string[];
  combatRemoved: string[];
  relationsAdded: string[];
  relationsChanged: string[];
  relationsRemoved: string[];
  leaderChanged?: { before: string; after: string };
  membersAdded: string[];
  membersRemoved: string[];
  territoriesAdded: string[];
  territoriesRemoved: string[];
  scaleChanged?: {
    beforeTier: TimelineOrgScaleTier;
    afterTier: TimelineOrgScaleTier;
    beforeWeight: number;
    afterWeight: number;
    beforeDissolved?: boolean;
    afterDissolved?: boolean;
  };
  assetsAdded: string[];
  assetsRemoved: string[];
}

export interface OrgGrowthMutationPayload {
  atTick: number;
  tier: TimelineOrgScaleTier | 'auto';
  dissolved?: boolean;
  territoryIds?: string[];
  note: string;
}

export interface EntityTimelineData {
  entityId: string;
  entityKind: EntityTimelineKind;
  entityName: string;
  nowTick: number | null;
  milestones: EntityTimelineMilestone[];
  getSnapshot: (tick: number, milestoneId?: string) => EntityTimelineSnapshotView | null;
}

export interface EntityTimelineCardProps {
  entityId: string;
  entityKind: EntityTimelineKind;
  entityName: string;
  milestones: EntityTimelineMilestone[];
  activeTick?: number;
  activeMilestoneId?: string;
  getSnapshot: (tick: number, milestoneId?: string) => EntityTimelineSnapshotView | null;
  onTimePointChange?: (entityId: string, tick: number, milestone: EntityTimelineMilestone) => void;
  onRecordOrgGrowth?: (orgId: string, payload: OrgGrowthMutationPayload) => void | Promise<void>;
  onRevertOrgGrowth?: (orgId: string, recordId?: string) => void | Promise<void>;
  spoilers: boolean;
  mode: 'current' | 'pack';
  compact?: boolean;
  readonly?: boolean;
}

export interface EntityTimelineCardController {
  setActiveTimePoint(tick: number, opts?: { milestoneId?: string; silent?: boolean }): void;
  update(patch: Partial<EntityTimelineCardProps>): void;
  getState(): { activeIndex: number; activeTick: number | null; milestone: EntityTimelineMilestone | null; changesOnly: boolean };
  destroy(): void;
}

const SCALE_TIERS: readonly TimelineOrgScaleTier[] = [
  'nascent',
  'local',
  'regional',
  'continental',
  'transcendent',
];

const SCALE_TIER_FALLBACKS: Record<TimelineOrgScaleTier, string> = {
  nascent: '初创',
  local: '地方',
  regional: '区域',
  continental: '跨洲',
  transcendent: '超凡',
};

function tr(key: string, fallbackZh: string): string {
  const translated = t(key);
  return translated === key ? fallbackZh : translated;
}

function esc(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => (
    ch === '&' ? '&amp;'
      : ch === '<' ? '&lt;'
      : ch === '>' ? '&gt;'
      : ch === '"' ? '&quot;'
      : '&#39;'
  ));
}

function clampWeight(weight: number): number {
  const n = Number(weight);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function isScaleTier(v: string): v is TimelineOrgScaleTier {
  return (SCALE_TIERS as readonly string[]).includes(v);
}

export function orgScaleTierLabel(tier: TimelineOrgScaleTier): string {
  return tr(`etc_scaleTier_${tier}`, SCALE_TIER_FALLBACKS[tier] ?? tier);
}

function formatEffectiveStatus(snap: EntityTimelineSnapshotView): string {
  const parts: string[] = [];
  if (snap.alive === false) parts.push('已故');
  else if (snap.alive === true && !(snap.status ?? '').trim()) parts.push('存活');
  const st = (snap.status ?? '').trim();
  if (st && st !== parts[0]) parts.push(st);
  return parts.join(' · ');
}

function buildFactMap(facts?: { predicate: string; value: string }[]): Map<string, string> {
  const grouped = new Map<string, string[]>();
  for (const f of facts ?? []) {
    const pred = String(f.predicate ?? '').trim();
    const val = String(f.value ?? '').trim();
    if (!pred) continue;
    const list = grouped.get(pred) ?? [];
    if (!list.includes(val)) list.push(val);
    grouped.set(pred, list);
  }
  const out = new Map<string, string>();
  for (const [k, vals] of grouped) out.set(k, vals.join(' / '));
  return out;
}

function uniqueStrings(items?: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items ?? []) {
    const s = String(item ?? '').trim();
    if (!s || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
  }
  return out;
}

function collectAssetLabels(assets?: EntityTimelineSnapshotView['assets']): string[] {
  if (!assets) return [];
  const list: string[] = [];
  if (!assets.accountsRedacted) {
    for (const a of assets.accounts ?? []) list.push(a);
  }
  for (const it of assets.items ?? []) list.push(it);
  for (const ob of assets.obligations ?? []) list.push(ob);
  return uniqueStrings(list);
}

interface InternalDiffMeta {
  diff: EntityTimelineSnapshotDiff;
  addedFactPreds: Set<string>;
  changedFactPreds: Map<string, { before: string; after: string }>;
  addedAbilities: Set<string>;
  addedCombat: Set<string>;
  addedRelKeys: Set<string>;
  changedRelKeys: Map<string, { before: string; after: string }>;
  removedRelKeys: Set<string>;
  removedRelEntries: Array<{ key: string; label: string }>;
  addedMemberKeys: Set<string>;
  addedTerritoryKeys: Set<string>;
  addedAssets: Set<string>;
}

function emptyDiff(): EntityTimelineSnapshotDiff {
  return {
    hasChanges: false,
    changeCount: 0,
    factsAdded: [],
    factsChanged: [],
    factsRemoved: [],
    abilitiesAdded: [],
    abilitiesRemoved: [],
    combatAdded: [],
    combatRemoved: [],
    relationsAdded: [],
    relationsChanged: [],
    relationsRemoved: [],
    membersAdded: [],
    membersRemoved: [],
    territoriesAdded: [],
    territoriesRemoved: [],
    assetsAdded: [],
    assetsRemoved: [],
  };
}

function computeDiffWithMeta(
  prev: EntityTimelineSnapshotView | null,
  curr: EntityTimelineSnapshotView | null,
): InternalDiffMeta {
  const diff = emptyDiff();
  const meta: InternalDiffMeta = {
    diff,
    addedFactPreds: new Set(),
    changedFactPreds: new Map(),
    addedAbilities: new Set(),
    addedCombat: new Set(),
    addedRelKeys: new Set(),
    changedRelKeys: new Map(),
    removedRelKeys: new Set(),
    removedRelEntries: [],
    addedMemberKeys: new Set(),
    addedTerritoryKeys: new Set(),
    addedAssets: new Set(),
  };
  if (!prev || !curr) return meta;

  let count = 0;

  const prevName = String(prev.name ?? '').trim();
  const currName = String(curr.name ?? '').trim();
  if (prevName !== currName) {
    diff.nameChanged = { before: prevName, after: currName };
    count += 1;
  }

  const prevStatus = formatEffectiveStatus(prev);
  const currStatus = formatEffectiveStatus(curr);
  if (prevStatus !== currStatus) {
    diff.statusChanged = { before: prevStatus, after: currStatus };
    count += 1;
  }

  const prevLoc = String(prev.locationName ?? '').trim();
  const currLoc = String(curr.locationName ?? '').trim();
  if (prevLoc !== currLoc) {
    diff.locationChanged = { before: prevLoc, after: currLoc };
    count += 1;
  }

  // Facts
  const prevFacts = buildFactMap(prev.facts);
  const currFacts = buildFactMap(curr.facts);
  for (const [pred, val] of currFacts) {
    if (!prevFacts.has(pred)) {
      diff.factsAdded.push(`${pred}: ${val}`);
      meta.addedFactPreds.add(pred);
      count += 1;
    } else if (prevFacts.get(pred) !== val) {
      const before = prevFacts.get(pred)!;
      diff.factsChanged.push(`${pred}: ${before} → ${val}`);
      meta.changedFactPreds.set(pred, { before, after: val });
      count += 1;
    }
  }
  for (const [pred, val] of prevFacts) {
    if (!currFacts.has(pred)) {
      diff.factsRemoved.push(`${pred}: ${val}`);
      count += 1;
    }
  }

  // Abilities
  const prevAb = new Set(uniqueStrings(prev.abilities));
  const currAb = uniqueStrings(curr.abilities);
  const currAbSet = new Set(currAb);
  for (const a of currAb) {
    if (!prevAb.has(a)) {
      diff.abilitiesAdded.push(a);
      meta.addedAbilities.add(a);
      count += 1;
    }
  }
  for (const a of prevAb) {
    if (!currAbSet.has(a)) {
      diff.abilitiesRemoved.push(a);
      count += 1;
    }
  }

  // Combat statuses
  const prevCombat = new Set(uniqueStrings(prev.combatStatuses));
  const currCombat = uniqueStrings(curr.combatStatuses);
  const currCombatSet = new Set(currCombat);
  for (const c of currCombat) {
    if (!prevCombat.has(c)) {
      diff.combatAdded.push(c);
      meta.addedCombat.add(c);
      count += 1;
    }
  }
  for (const c of prevCombat) {
    if (!currCombatSet.has(c)) {
      diff.combatRemoved.push(c);
      count += 1;
    }
  }

  // Relations
  type RelEntry = NonNullable<EntityTimelineSnapshotView['relations']>[number];
  const relKey = (r: RelEntry) => (r.targetId || r.targetName).trim();
  const relLabel = (r: RelEntry) => `${r.targetName}（${r.bond}）`;
  const prevRels = new Map<string, RelEntry>();
  for (const r of prev.relations ?? []) {
    const k = relKey(r);
    if (k) prevRels.set(k, r);
  }
  const currRels = new Map<string, RelEntry>();
  for (const r of curr.relations ?? []) {
    const k = relKey(r);
    if (k) currRels.set(k, r);
  }
  for (const [k, r] of currRels) {
    const p = prevRels.get(k);
    if (r.ended) {
      if (p && !p.ended) {
        const label = relLabel(p);
        diff.relationsRemoved.push(label);
        meta.removedRelKeys.add(k);
        meta.removedRelEntries.push({ key: k, label });
        count += 1;
      }
      continue;
    }
    if (!p || p.ended) {
      diff.relationsAdded.push(relLabel(r));
      meta.addedRelKeys.add(k);
      count += 1;
    } else if (p.bond !== r.bond || p.identityMode !== r.identityMode) {
      diff.relationsChanged.push(`${r.targetName}: ${p.bond} → ${r.bond}`);
      meta.changedRelKeys.set(k, { before: p.bond, after: r.bond });
      count += 1;
    }
  }
  for (const [k, p] of prevRels) {
    if (p.ended) continue;
    if (!currRels.has(k)) {
      const label = relLabel(p);
      diff.relationsRemoved.push(label);
      meta.removedRelKeys.add(k);
      meta.removedRelEntries.push({ key: k, label });
      count += 1;
    }
  }

  // Leader
  const prevLeader = String(prev.leader?.name ?? '').trim();
  const currLeader = String(curr.leader?.name ?? '').trim();
  if (prevLeader !== currLeader) {
    diff.leaderChanged = { before: prevLeader, after: currLeader };
    count += 1;
  }

  // Members
  const prevMembers = new Map<string, string>();
  for (const m of prev.members ?? []) {
    const k = String(m.id || m.name).trim();
    if (k) prevMembers.set(k, m.name);
  }
  const currMembers = new Map<string, string>();
  for (const m of curr.members ?? []) {
    const k = String(m.id || m.name).trim();
    if (k) currMembers.set(k, m.name);
  }
  for (const [k, name] of currMembers) {
    if (!prevMembers.has(k)) {
      diff.membersAdded.push(name);
      meta.addedMemberKeys.add(k);
      count += 1;
    }
  }
  for (const [k, name] of prevMembers) {
    if (!currMembers.has(k)) {
      diff.membersRemoved.push(name);
      count += 1;
    }
  }

  // Territories
  const prevTerr = new Map<string, string>();
  for (const te of prev.territories ?? []) {
    const k = String(te.id || te.name).trim();
    if (k) prevTerr.set(k, te.name);
  }
  const currTerr = new Map<string, string>();
  for (const te of curr.territories ?? []) {
    const k = String(te.id || te.name).trim();
    if (k) currTerr.set(k, te.name);
  }
  for (const [k, name] of currTerr) {
    if (!prevTerr.has(k)) {
      diff.territoriesAdded.push(name);
      meta.addedTerritoryKeys.add(k);
      count += 1;
    }
  }
  for (const [k, name] of prevTerr) {
    if (!currTerr.has(k)) {
      diff.territoriesRemoved.push(name);
      count += 1;
    }
  }

  // Organization scale
  if (prev.scale && curr.scale) {
    if (
      prev.scale.tier !== curr.scale.tier ||
      prev.scale.scaleWeight !== curr.scale.scaleWeight ||
      prev.scale.dissolved !== curr.scale.dissolved
    ) {
      diff.scaleChanged = {
        beforeTier: prev.scale.tier,
        afterTier: curr.scale.tier,
        beforeWeight: prev.scale.scaleWeight,
        afterWeight: curr.scale.scaleWeight,
        beforeDissolved: prev.scale.dissolved,
        afterDissolved: curr.scale.dissolved,
      };
      count += 1;
    }
  }

  // Assets
  const prevAssets = new Set(collectAssetLabels(prev.assets));
  const currAssets = collectAssetLabels(curr.assets);
  const currAssetsSet = new Set(currAssets);
  for (const a of currAssets) {
    if (!prevAssets.has(a)) {
      diff.assetsAdded.push(a);
      meta.addedAssets.add(a);
      count += 1;
    }
  }
  for (const a of prevAssets) {
    if (!currAssetsSet.has(a)) {
      diff.assetsRemoved.push(a);
      count += 1;
    }
  }

  diff.changeCount = count;
  diff.hasChanges = count > 0;
  return meta;
}

export function diffEntityTimelineSnapshots(
  prev: EntityTimelineSnapshotView | null,
  curr: EntityTimelineSnapshotView | null,
): EntityTimelineSnapshotDiff {
  return computeDiffWithMeta(prev, curr).diff;
}

function filterMilestones(props: EntityTimelineCardProps): EntityTimelineMilestone[] {
  const list = Array.isArray(props.milestones) ? props.milestones : [];
  if (props.mode === 'current' && !props.spoilers) {
    return list.filter((m) => m.phase !== 'future');
  }
  return [...list];
}

function resolveMilestoneIndex(
  milestones: EntityTimelineMilestone[],
  tick?: number,
  milestoneId?: string,
): number {
  if (milestones.length === 0) return -1;
  if (milestoneId) {
    const byId = milestones.findIndex((m) => m.id === milestoneId);
    if (byId >= 0) return byId;
  }
  if (typeof tick === 'number' && Number.isFinite(tick)) {
    const exactIndices: number[] = [];
    for (let i = 0; i < milestones.length; i++) {
      if (milestones[i].tick === tick) exactIndices.push(i);
    }
    if (exactIndices.length === 1) return exactIndices[0];
    if (exactIndices.length > 1) {
      for (let k = exactIndices.length - 1; k >= 0; k--) {
        if (milestones[exactIndices[k]].phase === 'now') return exactIndices[k];
      }
      return exactIndices[exactIndices.length - 1];
    }
    let bestIdx = 0;
    let bestDist = Math.abs(milestones[0].tick - tick);
    for (let i = 1; i < milestones.length; i++) {
      const d = Math.abs(milestones[i].tick - tick);
      if (d < bestDist || (d === bestDist && milestones[i].tick <= tick && milestones[bestIdx].tick > tick)) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }
  for (let i = milestones.length - 1; i >= 0; i--) {
    if (milestones[i].phase === 'now') return i;
  }
  return milestones.length - 1;
}

function deltaBadge(kind: 'add' | 'mod' | 'rem'): string {
  if (kind === 'add') return `<span class="etc-delta-tag etc-delta-tag-add">${esc(tr('etc_deltaAdd', '+ 新增'))}</span>`;
  if (kind === 'mod') return `<span class="etc-delta-tag etc-delta-tag-mod">${esc(tr('etc_deltaMod', '↻ 变化'))}</span>`;
  return `<span class="etc-delta-tag etc-delta-tag-rem">${esc(tr('etc_deltaRem', '− 离队/失效'))}</span>`;
}

function identityModeLabel(mode?: 'same_body' | 'linked_mind'): string {
  if (mode === 'same_body') return tr('netSameBody', '表里同身');
  if (mode === 'linked_mind') return tr('netLinkedMind', '神念同体');
  return '';
}

function scaleSourceLabel(source: TimelineOrgGrowthSource): string {
  if (source === 'ui') return tr('etc_manualTag', '手动');
  if (source === 'living_world') return '世界演进';
  if (source === 'convergence') return '收束';
  return '自动评估';
}

interface EventTargetLike {
  closest?: (selector: string) => ElementLike | null;
}

interface ElementLike {
  dataset?: Record<string, string | undefined>;
  getAttribute?: (name: string) => string | null;
  value?: string;
  checked?: boolean;
  disabled?: boolean;
  scrollIntoView?: (opts?: unknown) => void;
}

export function mountEntityTimelineCard(
  container: HTMLElement,
  initialProps: EntityTimelineCardProps,
): EntityTimelineCardController {
  let props: EntityTimelineCardProps = { ...initialProps };
  let visible = filterMilestones(props);
  let activeIndex = resolveMilestoneIndex(visible, props.activeTick, props.activeMilestoneId);
  let currentTick: number | null = activeIndex >= 0
    ? visible[activeIndex].tick
    : (typeof props.activeTick === 'number' && Number.isFinite(props.activeTick) ? props.activeTick : null);
  let changesOnly = false;
  let growthFormOpen = false;
  let revertConfirmPending = false;
  let draftTier: TimelineOrgScaleTier | 'auto' = 'local';
  let draftDissolved = false;
  let draftNote = '';
  let destroyed = false;

  const getActiveMilestone = (): EntityTimelineMilestone | null => (
    activeIndex >= 0 && activeIndex < visible.length ? visible[activeIndex] : null
  );

  const safeScrollActivePill = () => {
    const query = (container as unknown as { querySelector?: (sel: string) => ElementLike | null }).querySelector;
    if (typeof query !== 'function') return;
    const pill = query.call(container, '.etc-pill.is-active');
    if (pill && typeof pill.scrollIntoView === 'function') {
      try {
        pill.scrollIntoView({ inline: 'nearest', block: 'nearest' });
      } catch {
        try { pill.scrollIntoView(); } catch { /* ignore stub errors */ }
      }
    }
  };

  const renderScaleSection = (
    snap: EntityTimelineSnapshotView | null,
    diff: EntityTimelineSnapshotDiff,
    canMutate: boolean,
  ): string => {
    const scale = snap?.scale ?? null;
    if (!scale && !canMutate) return '';
    if (changesOnly && !diff.scaleChanged && !growthFormOpen && !revertConfirmPending) {
      return '';
    }

    const parts: string[] = [];
    const scaleChangedCls = diff.scaleChanged ? ' etc-delta-mod' : '';

    if (scale) {
      const pct = clampWeight(scale.scaleWeight);
      const peakHtml = scale.peakTier && (scale.peakWeight ?? 0) > scale.scaleWeight
        ? `<span class="etc-scale-peak">峰值 ${esc(orgScaleTierLabel(scale.peakTier))} (${clampWeight(scale.peakWeight ?? 0)})</span>`
        : '';
      const breakdownHtml = scale.breakdown && scale.breakdown.length > 0
        ? `<details class="etc-breakdown"><summary>${esc(tr('etc_breakdown', '得分拆解'))}</summary><ul class="etc-breakdown-list">`
          + scale.breakdown.map((b) => (
            `<li class="etc-breakdown-row" data-key="${esc(b.key)}">`
            + `<span class="etc-breakdown-label">${esc(b.label)}</span>`
            + `<span class="etc-breakdown-score">${esc(b.score)}</span>`
            + (b.detail ? `<span class="etc-breakdown-detail">${esc(b.detail)}</span>` : '')
            + `</li>`
          )).join('')
          + `</ul></details>`
        : '';

      const diffNoteHtml = diff.scaleChanged
        ? `<div class="etc-scale-delta">${deltaBadge('mod')}<span>${esc(orgScaleTierLabel(diff.scaleChanged.beforeTier))} (${clampWeight(diff.scaleChanged.beforeWeight)}) → ${esc(orgScaleTierLabel(diff.scaleChanged.afterTier))} (${clampWeight(diff.scaleChanged.afterWeight)})</span></div>`
        : '';

      parts.push(
        `<div class="etc-scale-head">`
        + `<span class="etc-scale-badge" data-tier="${esc(scale.tier)}">${esc(orgScaleTierLabel(scale.tier))}</span>`
        + `<span class="etc-scale-weight">${pct} / 100</span>`
        + `<span class="etc-scale-source" data-source="${esc(scale.source)}">${esc(scaleSourceLabel(scale.source))}</span>`
        + (scale.dissolved ? `<span class="etc-chip etc-chip-dissolved">${esc(tr('etc_dissolved', '已覆灭/解散'))}</span>` : '')
        + (scale.impaired ? `<span class="etc-chip etc-chip-impaired">${esc(tr('etc_impaired', '受损'))}</span>` : '')
        + peakHtml
        + `</div>`
        + `<div class="etc-scale-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">`
        + `<div class="etc-scale-bar-fill" style="width:${pct}%"></div>`
        + `</div>`
        + diffNoteHtml
        + (scale.note ? `<div class="etc-scale-note">${esc(scale.note)}</div>` : '')
        + breakdownHtml,
      );
    }

    if (canMutate) {
      const canRevert = Boolean(scale?.overrideRecordId || scale?.source === 'ui')
        && typeof props.onRevertOrgGrowth === 'function';
      const revertHtml = !canRevert
        ? ''
        : revertConfirmPending
          ? `<button type="button" class="etc-btn etc-btn-danger etc-btn-revert-confirm" data-etc-act="confirm-revert-growth">${esc(tr('etc_revertConfirm', '确认撤回？'))}</button>`
            + `<button type="button" class="etc-btn etc-btn-ghost" data-etc-act="cancel-revert-growth">${esc(tr('etc_cancel', '取消'))}</button>`
          : `<button type="button" class="etc-btn etc-btn-revert" data-etc-act="revert-growth">${esc(tr('etc_revertGrowth', '撤回手动覆写'))}</button>`;

      parts.push(
        `<div class="etc-growth-actions">`
        + `<button type="button" class="etc-btn etc-btn-record" data-etc-act="toggle-growth-form" aria-expanded="${growthFormOpen ? 'true' : 'false'}">${esc(tr('etc_recordGrowth', '手动登记组织变迁'))}</button>`
        + revertHtml
        + `</div>`,
      );

      if (growthFormOpen) {
        const tierOpts = SCALE_TIERS.map((tier) => (
          `<option value="${esc(tier)}"${draftTier === tier ? ' selected' : ''}>${esc(orgScaleTierLabel(tier))}</option>`
        )).join('')
          + `<option value="auto"${draftTier === 'auto' ? ' selected' : ''}>自动重算</option>`;

        parts.push(
          `<div class="etc-growth-form">`
          + `<div class="etc-growth-row">`
          + `<select class="etc-growth-tier" data-etc-field="tier">${tierOpts}</select>`
          + `<label class="etc-growth-check"><input type="checkbox" class="etc-growth-dissolved" data-etc-field="dissolved"${draftDissolved ? ' checked' : ''}><span>${esc(tr('etc_dissolved', '已覆灭/解散'))}</span></label>`
          + `</div>`
          + `<input type="text" class="etc-growth-note" data-etc-field="note" maxlength="300" value="${esc(draftNote)}" placeholder="${esc(tr('etc_notePlaceholder', '填写规模变迁说明（最多 300 字）…'))}">`
          + `<div class="etc-rollback-hint">${esc(tr('etc_rollbackHint', '删楼或切分支时会自动回滚'))}</div>`
          + `<div class="etc-growth-submit-row">`
          + `<button type="button" class="etc-btn etc-btn-primary" data-etc-act="submit-growth">${esc(tr('etc_save', '保存记录'))}</button>`
          + `<button type="button" class="etc-btn etc-btn-ghost" data-etc-act="cancel-growth">${esc(tr('etc_cancel', '取消'))}</button>`
          + `</div>`
          + `</div>`,
        );
      }
    }

    return `<section class="etc-section etc-scale-card${scaleChangedCls}">${parts.join('')}</section>`;
  };

  const renderSnapshotBody = (
    snap: EntityTimelineSnapshotView | null,
    meta: InternalDiffMeta,
    canMutateOrg: boolean,
  ): string => {
    const { diff } = meta;

    if (!snap) {
      const orgOnly = canMutateOrg ? renderScaleSection(null, diff, true) : '';
      return `<div class="etc-empty">${esc(tr('etc_empty', '暂无该时刻的档案记录'))}</div>${orgOnly}`;
    }

    const sections: string[] = [];

    // Header meta (name change, aliases, status, location)
    const metaChips: string[] = [];
    if (diff.nameChanged) {
      metaChips.push(
        `<span class="etc-meta-chip etc-delta-mod">${deltaBadge('mod')}<span>${esc(diff.nameChanged.before)} → ${esc(diff.nameChanged.after)}</span></span>`,
      );
    }
    const effStatus = formatEffectiveStatus(snap);
    if (diff.statusChanged) {
      metaChips.push(
        `<span class="etc-meta-chip etc-delta-mod">${deltaBadge('mod')}<span>${esc(diff.statusChanged.before || '—')} → ${esc(diff.statusChanged.after || '—')}</span></span>`,
      );
    } else if (!changesOnly && effStatus) {
      metaChips.push(`<span class="etc-meta-chip">${esc(effStatus)}</span>`);
    }

    if (diff.locationChanged) {
      metaChips.push(
        `<span class="etc-meta-chip etc-delta-mod">${deltaBadge('mod')}<span>${esc(diff.locationChanged.before || '—')} → ${esc(diff.locationChanged.after || '—')}</span></span>`,
      );
    } else if (!changesOnly && snap.locationName) {
      metaChips.push(`<span class="etc-meta-chip">${esc(snap.locationName)}</span>`);
    }

    if (!changesOnly && snap.aliases && snap.aliases.length > 0) {
      metaChips.push(`<span class="etc-meta-chip etc-aliases">${esc(snap.aliases.join(' / '))}</span>`);
    }

    if (metaChips.length > 0) {
      sections.push(`<div class="etc-meta-row">${metaChips.join('')}</div>`);
    }

    // Organization scale & growth form
    const scaleHtml = renderScaleSection(snap, diff, canMutateOrg);
    if (scaleHtml) sections.push(scaleHtml);

    // Organization leader
    if (diff.leaderChanged) {
      sections.push(
        `<section class="etc-section etc-section-leader">`
        + `<div class="etc-section-title">${esc(tr('etc_leader', '首领'))}</div>`
        + `<div class="etc-item etc-delta-mod">${deltaBadge('mod')}<span>${esc(diff.leaderChanged.before || '—')} → ${esc(diff.leaderChanged.after || '—')}</span></div>`
        + `</section>`,
      );
    } else if (!changesOnly && snap.leader?.name) {
      sections.push(
        `<section class="etc-section etc-section-leader">`
        + `<div class="etc-section-title">${esc(tr('etc_leader', '首领'))}</div>`
        + `<div class="etc-item">${esc(snap.leader.name)}</div>`
        + `</section>`,
      );
    }

    // Organization members
    {
      const items: string[] = [];
      for (const m of snap.members ?? []) {
        const key = String(m.id || m.name).trim();
        const isAdded = meta.addedMemberKeys.has(key);
        if (changesOnly && !isAdded) continue;
        items.push(
          `<span class="etc-tag${isAdded ? ' etc-delta-add' : ''}">${isAdded ? deltaBadge('add') : ''}<span>${esc(m.name)}</span></span>`,
        );
      }
      for (const rem of diff.membersRemoved) {
        items.push(`<span class="etc-tag etc-delta-rem">${deltaBadge('rem')}<span>${esc(rem)}</span></span>`);
      }
      if (items.length > 0) {
        sections.push(
          `<section class="etc-section etc-section-members">`
          + `<div class="etc-section-title">${esc(tr('etc_members', '成员'))}</div>`
          + `<div class="etc-tag-list">${items.join('')}</div>`
          + `</section>`,
        );
      }
    }

    // Organization territories
    {
      const items: string[] = [];
      for (const te of snap.territories ?? []) {
        const key = String(te.id || te.name).trim();
        const isAdded = meta.addedTerritoryKeys.has(key);
        if (changesOnly && !isAdded) continue;
        items.push(
          `<span class="etc-tag${isAdded ? ' etc-delta-add' : ''}">${isAdded ? deltaBadge('add') : ''}<span>${esc(te.name)}</span></span>`,
        );
      }
      for (const rem of diff.territoriesRemoved) {
        items.push(`<span class="etc-tag etc-delta-rem">${deltaBadge('rem')}<span>${esc(rem)}</span></span>`);
      }
      if (items.length > 0) {
        sections.push(
          `<section class="etc-section etc-section-territories">`
          + `<div class="etc-section-title">${esc(tr('etc_territories', '领地/据点'))}</div>`
          + `<div class="etc-tag-list">${items.join('')}</div>`
          + `</section>`,
        );
      }
    }

    // Person nature
    if (!changesOnly && snap.nature) {
      const natureFields: Array<[string, string | undefined]> = [
        ['习惯', snap.nature.habits],
        ['常用', snap.nature.uses],
        ['待人', snap.nature.others],
        ['底线', snap.nature.limits],
        ['认知', snap.nature.perceives],
      ];
      const rows = natureFields
        .filter(([, v]) => Boolean(v && v.trim()))
        .map(([k, v]) => `<div class="etc-kv"><span class="etc-k">${esc(k)}</span><span class="etc-v">${esc(v)}</span></div>`);
      if (rows.length > 0) {
        sections.push(
          `<section class="etc-section etc-section-nature">`
          + `<div class="etc-section-title">${esc(tr('etc_nature', '性格与特质'))}</div>`
          + `<div class="etc-kv-list">${rows.join('')}</div>`
          + `</section>`,
        );
      }
    }

    // Person abilities
    {
      const items: string[] = [];
      for (const ab of uniqueStrings(snap.abilities)) {
        const isAdded = meta.addedAbilities.has(ab);
        if (changesOnly && !isAdded) continue;
        items.push(
          `<span class="etc-tag${isAdded ? ' etc-delta-add' : ''}">${isAdded ? deltaBadge('add') : ''}<span>${esc(ab)}</span></span>`,
        );
      }
      for (const rem of diff.abilitiesRemoved) {
        items.push(`<span class="etc-tag etc-delta-rem">${deltaBadge('rem')}<span>${esc(rem)}</span></span>`);
      }
      if (items.length > 0) {
        sections.push(
          `<section class="etc-section etc-section-abilities">`
          + `<div class="etc-section-title">${esc(tr('etc_abilities', '能力'))}</div>`
          + `<div class="etc-tag-list">${items.join('')}</div>`
          + `</section>`,
        );
      }
    }

    // Person combat statuses
    {
      const items: string[] = [];
      for (const st of uniqueStrings(snap.combatStatuses)) {
        const isAdded = meta.addedCombat.has(st);
        if (changesOnly && !isAdded) continue;
        items.push(
          `<span class="etc-tag${isAdded ? ' etc-delta-add' : ''}">${isAdded ? deltaBadge('add') : ''}<span>${esc(st)}</span></span>`,
        );
      }
      for (const rem of diff.combatRemoved) {
        items.push(`<span class="etc-tag etc-delta-rem">${deltaBadge('rem')}<span>${esc(rem)}</span></span>`);
      }
      if (items.length > 0) {
        sections.push(
          `<section class="etc-section etc-section-combat">`
          + `<div class="etc-section-title">${esc(tr('etc_combat', '战斗状态'))}</div>`
          + `<div class="etc-tag-list">${items.join('')}</div>`
          + `</section>`,
        );
      }
    }

    // Person relations & identity links
    {
      const items: string[] = [];
      const renderedRemovedKeys = new Set<string>();
      for (const r of snap.relations ?? []) {
        const key = (r.targetId || r.targetName).trim();
        const isAdded = meta.addedRelKeys.has(key);
        const mod = meta.changedRelKeys.get(key);
        const isRemoved = r.ended && meta.removedRelKeys.has(key);
        if (isRemoved) renderedRemovedKeys.add(key);
        if (changesOnly && !isAdded && !mod && !isRemoved) continue;
        const modeTag = r.identityMode ? `<span class="etc-id-mode">${esc(identityModeLabel(r.identityMode))}</span>` : '';
        if (isRemoved) {
          items.push(
            `<div class="etc-item etc-delta-rem">${deltaBadge('rem')}<span>${esc(r.targetName)}（${esc(r.bond)}）</span>${modeTag}</div>`,
          );
        } else if (mod) {
          items.push(
            `<div class="etc-item etc-delta-mod">${deltaBadge('mod')}<span>${esc(r.targetName)}：${esc(mod.before)} → ${esc(mod.after)}</span>${modeTag}</div>`,
          );
        } else if (isAdded) {
          items.push(
            `<div class="etc-item etc-delta-add">${deltaBadge('add')}<span>${esc(r.targetName)}（${esc(r.bond)}）</span>${modeTag}</div>`,
          );
        } else {
          items.push(
            `<div class="etc-item${r.ended ? ' is-ended' : ''}"><span>${esc(r.targetName)}（${esc(r.bond)}）</span>${modeTag}</div>`,
          );
        }
      }
      // Also render relations that disappeared from snapshot altogether
      for (const rem of meta.removedRelEntries) {
        if (renderedRemovedKeys.has(rem.key)) continue;
        items.push(`<div class="etc-item etc-delta-rem">${deltaBadge('rem')}<span>${esc(rem.label)}</span></div>`);
      }
      if (!changesOnly && snap.identityLinks && snap.identityLinks.length > 0) {
        for (const lk of snap.identityLinks) {
          items.push(
            `<div class="etc-item etc-id-link"><span>${esc(lk.peerName)}</span><span class="etc-id-mode">${esc(identityModeLabel(lk.mode))}</span>`
            + (lk.secrecy ? `<span class="etc-id-secrecy">${esc(lk.secrecy)}</span>` : '')
            + `</div>`,
          );
        }
      }
      if (items.length > 0) {
        sections.push(
          `<section class="etc-section etc-section-relations">`
          + `<div class="etc-section-title">${esc(tr('etc_relations', '关系'))}</div>`
          + `<div class="etc-list">${items.join('')}</div>`
          + `</section>`,
        );
      }
    }

    // Assets
    {
      const items: string[] = [];
      if (snap.assets) {
        if (!changesOnly && snap.assets.accountsRedacted) {
          items.push(`<span class="etc-tag etc-redacted">账户已隐去</span>`);
        }
        for (const label of collectAssetLabels(snap.assets)) {
          const isAdded = meta.addedAssets.has(label);
          if (changesOnly && !isAdded) continue;
          items.push(
            `<span class="etc-tag${isAdded ? ' etc-delta-add' : ''}">${isAdded ? deltaBadge('add') : ''}<span>${esc(label)}</span></span>`,
          );
        }
      }
      for (const rem of diff.assetsRemoved) {
        items.push(`<span class="etc-tag etc-delta-rem">${deltaBadge('rem')}<span>${esc(rem)}</span></span>`);
      }
      if (items.length > 0) {
        sections.push(
          `<section class="etc-section etc-section-assets">`
          + `<div class="etc-section-title">${esc(tr('etc_assets', '资产与债务'))}</div>`
          + `<div class="etc-tag-list">${items.join('')}</div>`
          + `</section>`,
        );
      }
    }

    // Facts
    {
      const items: string[] = [];
      const factMap = buildFactMap(snap.facts);
      for (const [pred, val] of factMap) {
        const isAdded = meta.addedFactPreds.has(pred);
        const mod = meta.changedFactPreds.get(pred);
        if (changesOnly && !isAdded && !mod) continue;
        if (mod) {
          items.push(
            `<div class="etc-kv etc-delta-mod">${deltaBadge('mod')}<span class="etc-k">${esc(pred)}</span><span class="etc-v">${esc(mod.before)} → ${esc(mod.after)}</span></div>`,
          );
        } else if (isAdded) {
          items.push(
            `<div class="etc-kv etc-delta-add">${deltaBadge('add')}<span class="etc-k">${esc(pred)}</span><span class="etc-v">${esc(val)}</span></div>`,
          );
        } else {
          items.push(
            `<div class="etc-kv"><span class="etc-k">${esc(pred)}</span><span class="etc-v">${esc(val)}</span></div>`,
          );
        }
      }
      for (const rem of diff.factsRemoved) {
        items.push(`<div class="etc-kv etc-delta-rem">${deltaBadge('rem')}<span class="etc-v">${esc(rem)}</span></div>`);
      }
      if (items.length > 0) {
        sections.push(
          `<section class="etc-section etc-section-facts">`
          + `<div class="etc-section-title">${esc(tr('etc_facts', '状态与事实'))}</div>`
          + `<div class="etc-kv-list">${items.join('')}</div>`
          + `</section>`,
        );
      }
    }

    // Occurrences (shown in full mode)
    if (!changesOnly && snap.occurrences && snap.occurrences.length > 0) {
      const items = snap.occurrences.map((o) => (
        `<div class="etc-item etc-occ" data-occ-id="${esc(o.id)}">`
        + `<span class="etc-occ-when">${esc(o.when)}</span>`
        + `<span class="etc-occ-title">${esc(o.title)}</span>`
        + `</div>`
      ));
      sections.push(
        `<section class="etc-section etc-section-events">`
        + `<div class="etc-section-title">${esc(tr('etc_events', '本阶段事件'))}</div>`
        + `<div class="etc-list">${items.join('')}</div>`
        + `</section>`,
      );
    }

    if (changesOnly && !diff.hasChanges) {
      const noChangesNotice = `<div class="etc-empty etc-no-changes">${esc(tr('etc_noChanges', '与上一节点相比无明显变动'))}</div>`;
      return noChangesNotice + sections.join('');
    }

    if (sections.length === 0) {
      return `<div class="etc-empty">${esc(tr('etc_empty', '暂无该时刻的档案记录'))}</div>`;
    }
    return sections.join('');
  };

  const render = () => {
    if (destroyed) return;
    const activeMs = getActiveMilestone();
    const prevMs = activeIndex > 0 ? visible[activeIndex - 1] : null;
    const currSnap = activeMs
      ? props.getSnapshot(activeMs.tick, activeMs.id)
      : (currentTick !== null ? props.getSnapshot(currentTick) : null);
    const prevSnap = prevMs ? props.getSnapshot(prevMs.tick, prevMs.id) : null;
    const meta = computeDiffWithMeta(prevSnap, currSnap);
    const { diff } = meta;

    const canMutateOrg = props.entityKind === 'organization'
      && !props.readonly
      && props.mode === 'current'
      && typeof props.onRecordOrgGrowth === 'function';

    const displayName = currSnap?.name || props.entityName;
    const displayWhen = currSnap?.when || activeMs?.when || '';

    const toggleLabel = changesOnly
      ? tr('etc_showFull', '查看完整档案')
      : tr('etc_changesOnly', '仅看本阶段变化');

    const prevDisabled = activeIndex <= 0 ? ' disabled' : '';
    const nextDisabled = activeIndex < 0 || activeIndex >= visible.length - 1 ? ' disabled' : '';

    const pillsHtml = visible.map((m, idx) => {
      const isActive = idx === activeIndex;
      const tip = m.summary ? `${m.when} · ${m.summary}` : m.when;
      return `<button type="button" class="etc-pill${isActive ? ' is-active' : ''}"`
        + ` data-etc-act="select"`
        + ` data-milestone-id="${esc(m.id)}"`
        + ` data-tick="${esc(m.tick)}"`
        + ` data-index="${idx}"`
        + ` data-phase="${esc(m.phase)}"`
        + ` aria-pressed="${isActive ? 'true' : 'false'}"`
        + ` title="${esc(tip)}">`
        + `<span class="etc-pill-label">${esc(m.label)}</span>`
        + (m.manual ? `<span class="etc-pill-tag etc-pill-manual">${esc(tr('etc_manualTag', '手动'))}</span>` : '')
        + (m.phase === 'future' ? `<span class="etc-pill-tag etc-pill-future">${esc(tr('etc_futureTag', '未至'))}</span>` : '')
        + `</button>`;
    }).join('');

    const stepperHtml = `<div class="etc-stepper" role="group">`
      + `<button type="button" class="etc-nav etc-prev" data-etc-act="prev" aria-label="${esc(tr('etc_prev', '上一时间点'))}" title="${esc(tr('etc_prev', '上一时间点'))}"${prevDisabled}>‹</button>`
      + `<div class="etc-rail" role="tablist">${pillsHtml}</div>`
      + `<button type="button" class="etc-nav etc-next" data-etc-act="next" aria-label="${esc(tr('etc_next', '下一时间点'))}" title="${esc(tr('etc_next', '下一时间点'))}"${nextDisabled}>›</button>`
      + `</div>`;

    const summaryHtml = activeMs?.summary
      ? `<div class="etc-ms-summary">${esc(activeMs.summary)}</div>`
      : '';

    const bodyHtml = renderSnapshotBody(currSnap, meta, canMutateOrg);

    container.innerHTML = `<div class="etc-card${props.compact ? ' is-compact' : ''}"`
      + ` data-entity-id="${esc(props.entityId)}"`
      + ` data-entity-kind="${esc(props.entityKind)}"`
      + ` data-mode="${esc(props.mode)}"`
      + (props.readonly ? ` data-readonly="true"` : '')
      + `>`
      + `<div class="etc-header">`
      + `<div class="etc-title-group">`
      + `<span class="etc-title">${esc(displayName)}</span>`
      + (displayWhen ? `<span class="etc-when">${esc(displayWhen)}</span>` : '')
      + `</div>`
      + `<button type="button" class="etc-btn etc-btn-toggle${changesOnly ? ' is-active' : ''}" data-etc-act="toggle-changes" aria-pressed="${changesOnly ? 'true' : 'false'}">`
      + `${esc(toggleLabel)}`
      + (diff.hasChanges ? `<span class="etc-change-count">${diff.changeCount}</span>` : '')
      + `</button>`
      + `</div>`
      + stepperHtml
      + summaryHtml
      + `<div class="etc-body">${bodyHtml}</div>`
      + `</div>`;

    safeScrollActivePill();
  };

  const selectIndex = (nextIdx: number, notify: boolean) => {
    if (destroyed) return;
    if (nextIdx < 0 || nextIdx >= visible.length) return;
    if (nextIdx === activeIndex && notify) return;
    activeIndex = nextIdx;
    const ms = visible[activeIndex];
    currentTick = ms.tick;
    revertConfirmPending = false;
    render();
    if (notify) {
      props.onTimePointChange?.(props.entityId, ms.tick, ms);
    }
  };

  const readGrowthDraftFromDom = () => {
    const query = (container as unknown as { querySelector?: (sel: string) => ElementLike | null }).querySelector;
    if (typeof query !== 'function') return;
    const tierEl = query.call(container, '.etc-growth-tier');
    const dissolvedEl = query.call(container, '.etc-growth-dissolved');
    const noteEl = query.call(container, '.etc-growth-note');
    if (tierEl && typeof tierEl.value === 'string') {
      const v = tierEl.value.trim();
      if (v === 'auto' || isScaleTier(v)) draftTier = v;
    }
    if (dissolvedEl && typeof dissolvedEl.checked === 'boolean') {
      draftDissolved = dissolvedEl.checked;
    }
    if (noteEl && typeof noteEl.value === 'string') {
      draftNote = noteEl.value.slice(0, 300);
    }
  };

  const onClick = (ev: Event) => {
    if (destroyed) return;
    const target = ev?.target as EventTargetLike | null;
    const btn = target?.closest?.('[data-etc-act]') as ElementLike | null;
    if (!btn || btn.disabled) return;
    const act = btn.dataset?.etcAct ?? btn.getAttribute?.('data-etc-act') ?? '';
    if (!act) return;

    if (act === 'prev') {
      if (activeIndex > 0) selectIndex(activeIndex - 1, true);
      return;
    }
    if (act === 'next') {
      if (activeIndex >= 0 && activeIndex < visible.length - 1) selectIndex(activeIndex + 1, true);
      return;
    }
    if (act === 'select') {
      const idxRaw = btn.dataset?.index ?? btn.getAttribute?.('data-index');
      const idx = idxRaw !== null && idxRaw !== undefined ? Number(idxRaw) : -1;
      if (Number.isInteger(idx) && idx >= 0 && idx < visible.length) {
        selectIndex(idx, true);
      }
      return;
    }
    if (act === 'toggle-changes') {
      changesOnly = !changesOnly;
      render();
      return;
    }

    const canMutateOrg = props.entityKind === 'organization'
      && !props.readonly
      && props.mode === 'current'
      && typeof props.onRecordOrgGrowth === 'function';
    if (!canMutateOrg) return;

    if (act === 'toggle-growth-form') {
      growthFormOpen = !growthFormOpen;
      revertConfirmPending = false;
      if (growthFormOpen) {
        const activeMs = getActiveMilestone();
        const snap = activeMs
          ? props.getSnapshot(activeMs.tick, activeMs.id)
          : (currentTick !== null ? props.getSnapshot(currentTick) : null);
        draftTier = snap?.scale?.tier ?? 'local';
        draftDissolved = Boolean(snap?.scale?.dissolved);
        draftNote = (snap?.scale?.note ?? '').slice(0, 300);
      }
      render();
      return;
    }
    if (act === 'cancel-growth') {
      growthFormOpen = false;
      render();
      return;
    }
    if (act === 'submit-growth') {
      readGrowthDraftFromDom();
      const activeMs = getActiveMilestone();
      const snap = activeMs
        ? props.getSnapshot(activeMs.tick, activeMs.id)
        : (currentTick !== null ? props.getSnapshot(currentTick) : null);
      const atTick = activeMs ? activeMs.tick : (snap?.tick ?? currentTick ?? 0);
      const payload: OrgGrowthMutationPayload = {
        atTick,
        tier: draftTier,
        dissolved: draftDissolved,
        ...(snap?.scale?.territoryIds ? { territoryIds: [...snap.scale.territoryIds] } : {}),
        note: draftNote.trim().slice(0, 300),
      };
      growthFormOpen = false;
      render();
      void Promise.resolve(props.onRecordOrgGrowth?.(props.entityId, payload)).catch(() => { /* caller handles errors */ });
      return;
    }
    if (act === 'revert-growth') {
      if (typeof props.onRevertOrgGrowth !== 'function') return;
      revertConfirmPending = true;
      render();
      return;
    }
    if (act === 'cancel-revert-growth') {
      revertConfirmPending = false;
      render();
      return;
    }
    if (act === 'confirm-revert-growth') {
      if (typeof props.onRevertOrgGrowth !== 'function') return;
      const activeMs = getActiveMilestone();
      const snap = activeMs
        ? props.getSnapshot(activeMs.tick, activeMs.id)
        : (currentTick !== null ? props.getSnapshot(currentTick) : null);
      const recordId = snap?.scale?.overrideRecordId;
      revertConfirmPending = false;
      render();
      void Promise.resolve(props.onRevertOrgGrowth(props.entityId, recordId)).catch(() => { /* caller handles errors */ });
    }
  };

  const onKeyDown = (ev: Event) => {
    if (destroyed) return;
    const key = (ev as unknown as { key?: string })?.key;
    if (key !== 'ArrowLeft' && key !== 'ArrowRight' && key !== 'Home' && key !== 'End') return;
    const target = ev?.target as EventTargetLike | null;
    // Do not hijack arrow keys inside text inputs / selects
    if (target?.closest?.('.etc-growth-form')) return;
    if (visible.length === 0) return;
    if (key === 'ArrowLeft' && activeIndex > 0) {
      ev.preventDefault?.();
      selectIndex(activeIndex - 1, true);
    } else if (key === 'ArrowRight' && activeIndex < visible.length - 1) {
      ev.preventDefault?.();
      selectIndex(activeIndex + 1, true);
    } else if (key === 'Home' && activeIndex !== 0) {
      ev.preventDefault?.();
      selectIndex(0, true);
    } else if (key === 'End' && activeIndex !== visible.length - 1) {
      ev.preventDefault?.();
      selectIndex(visible.length - 1, true);
    }
  };

  const onFormChange = (ev: Event) => {
    if (destroyed) return;
    const target = ev?.target as ElementLike | null;
    const field = target?.dataset?.etcField ?? target?.getAttribute?.('data-etc-field');
    if (!field) return;
    if (field === 'tier' && typeof target?.value === 'string') {
      const v = target.value.trim();
      if (v === 'auto' || isScaleTier(v)) draftTier = v;
    } else if (field === 'dissolved' && typeof target?.checked === 'boolean') {
      draftDissolved = target.checked;
    } else if (field === 'note' && typeof target?.value === 'string') {
      draftNote = target.value.slice(0, 300);
    }
  };

  container.addEventListener?.('click', onClick);
  container.addEventListener?.('keydown', onKeyDown);
  container.addEventListener?.('change', onFormChange);
  container.addEventListener?.('input', onFormChange);

  render();

  return {
    setActiveTimePoint(tick: number, opts?: { milestoneId?: string; silent?: boolean }) {
      if (destroyed) return;
      const targetIdx = resolveMilestoneIndex(visible, tick, opts?.milestoneId);
      if (targetIdx < 0) {
        activeIndex = -1;
        currentTick = Number.isFinite(tick) ? tick : null;
        revertConfirmPending = false;
        render();
        return;
      }
      activeIndex = targetIdx;
      const ms = visible[activeIndex];
      currentTick = ms.tick;
      revertConfirmPending = false;
      render();
      if (!opts?.silent) {
        props.onTimePointChange?.(props.entityId, ms.tick, ms);
      }
    },

    update(patch: Partial<EntityTimelineCardProps>) {
      if (destroyed) return;
      const prevMsId = getActiveMilestone()?.id;
      props = { ...props, ...patch };
      visible = filterMilestones(props);

      if (patch.activeMilestoneId !== undefined || patch.activeTick !== undefined) {
        activeIndex = resolveMilestoneIndex(visible, props.activeTick, props.activeMilestoneId);
      } else if (prevMsId && visible.some((m) => m.id === prevMsId)) {
        activeIndex = visible.findIndex((m) => m.id === prevMsId);
      } else {
        activeIndex = resolveMilestoneIndex(visible, currentTick ?? props.activeTick, props.activeMilestoneId);
      }
      currentTick = activeIndex >= 0
        ? visible[activeIndex].tick
        : (typeof props.activeTick === 'number' && Number.isFinite(props.activeTick) ? props.activeTick : null);

      const canMutateOrg = props.entityKind === 'organization'
        && !props.readonly
        && props.mode === 'current'
        && typeof props.onRecordOrgGrowth === 'function';
      if (!canMutateOrg) {
        growthFormOpen = false;
        revertConfirmPending = false;
      }
      render();
    },

    getState() {
      const milestone = getActiveMilestone();
      return {
        activeIndex,
        activeTick: milestone ? milestone.tick : currentTick,
        milestone,
        changesOnly,
      };
    },

    destroy() {
      if (destroyed) return;
      destroyed = true;
      container.removeEventListener?.('click', onClick);
      container.removeEventListener?.('keydown', onKeyDown);
      container.removeEventListener?.('change', onFormChange);
      container.removeEventListener?.('input', onFormChange);
      container.innerHTML = '';
    },
  };
}
