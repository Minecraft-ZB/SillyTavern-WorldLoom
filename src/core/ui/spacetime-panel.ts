// WorldLoom M25 3D Spacetime Panel Shell (pure core UI, zero third-party deps).
// Orchestrates:
// - Lazy-loading dist/spacetime-3d.mjs ONLY when opened;
// - 2D Optical Cross-Section Disc (mountSpacetimeDisc);
// - Bidirectional time-point sync with M24 EntityTimelineCard;
// - Dual-theme support ('deep' cosmic indigo default + 'daylight' star-chart toggle);
// - Graceful anti-loop fallback when WebGL is unavailable, lazy import fails, or context is lost.
import { formatTick } from '../domain/time';
import { getLang, t } from './i18n';
import type { EntityTimelineCardController, EntityTimelineKind } from './entity-timeline-card';
import {
  ST3D_COLOR_EVENT_DARK,
  ST3D_COLOR_EVENT_LIGHT,
  ST3D_COLOR_HARD_DARK,
  ST3D_COLOR_HARD_LIGHT,
  ST3D_COLOR_ORG,
  ST3D_COLOR_PERSON,
  activeConduitAtU,
  activeStageForU,
  isEventInActiveConduit,
  nearestEventInActiveConduit,
  tickToU,
  uToTick,
} from './spacetime-model';
import { mountSpacetimeDisc, type SpacetimeDiscController } from './spacetime-disc';
import type {
  Spacetime3DController,
  Spacetime3DMountApi,
  Spacetime3DState,
  Spacetime3DStats,
  SpacetimeCameraSnapshot,
  SpacetimeCanvasTheme,
  SpacetimeEntityTrack,
  SpacetimeEventNode,
  SpacetimeHoverInfo,
  SpacetimeSceneModel,
} from './spacetime-contract';

export interface SpacetimePanelSessionState {
  sliceTick: number;
  selectedEntityId: string | null;
  selectedEventId: string | null;
  windowHalfSpanUserSet: number | null;
  camera: SpacetimeCameraSnapshot | null;
  focusedConduitId?: string;
  worldFilter?: string;
  showRipples?: boolean;
}

export interface SpacetimePanelMountOptions {
  model: SpacetimeSceneModel;
  loadSpacetime3D?: () => Promise<Spacetime3DMountApi>;
  mountEntityTimeline?: (
    slot: HTMLElement,
    entityId: string,
    entityKind: EntityTimelineKind,
    opts: { activeTick: number; onTimePointChange: (tick: number) => void },
  ) => EntityTimelineCardController | null;
  onFallbackTo2D: (persistDisable: boolean) => void;
  onSliceTickChange?: (tick: number, u: number, conduitId: string) => void;
  onJumpFloor?: (floor: number) => void;
  onOpenEventDetail?: (eventId: string) => void;
  initialCanvasTheme?: SpacetimeCanvasTheme;
  onCanvasThemeChange?: (theme: SpacetimeCanvasTheme) => void;
  initialAutoAxisAlign?: boolean;
  onAutoAxisAlignChange?: (v: boolean) => void;
  initialFollowSlice?: boolean;
  onFollowSliceChange?: (v: boolean) => void;
  initialDiscCollapsed?: boolean;
  onDiscCollapsedChange?: (v: boolean) => void;
  initialSession?: SpacetimePanelSessionState | null;
  narrow?: boolean;
  initialWorldFilter?: string;
  onWorldFilterChange?: (wf: string) => void;
  onOpenConvergence?: () => void;
}

export interface SpacetimePanelController {
  stepMilestone(delta: -1 | 1): void;
  focusNow(): void;
  focusEvent(eventId: string): void;
  getStats(): Spacetime3DStats | null;
  getState(): Spacetime3DState;
  captureSession(): SpacetimePanelSessionState;
  destroy(): void;
}

function escHtml(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatReadoutTime(model: SpacetimeSceneModel, u: number, near: SpacetimeEventNode | null): string {
  if (model.timeAxisKind === 'order') {
    return near ? near.when : `第 ${Math.max(1, Math.round(u * Math.max(1, model.events.length)))} 幕`;
  }
  const tk = uToTick(model, u);
  return formatTick(tk, model.origin).replace(/ \(D-?\d+\)$/, '');
}

function formatRippleDelay(delayMinutes: number): string {
  const mins = Math.max(0, Math.round(Number.isFinite(delayMinutes) ? delayMinutes : 0));
  const isEn = getLang() === 'en';
  if (mins < 60) return isEn ? `${mins}m` : `${mins} 分钟`;
  if (mins < 1440) {
    const h = Math.floor(mins / 60);
    const rem = mins % 60;
    if (isEn) return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
    return rem > 0 ? `${h} 小时 ${rem} 分钟` : `${h} 小时`;
  }
  const d = Math.floor(mins / 1440);
  const remH = Math.floor((mins % 1440) / 60);
  if (isEn) return remH > 0 ? `${d}d ${remH}h` : `${d}d`;
  return remH > 0 ? `${d} 天 ${remH} 小时` : `${d} 天`;
}

const SPAN_MIN = 0.002;
const SPAN_MAX = 0.22;

function defaultHalfSpanForCount(eventCount: number): number {
  return Math.max(0.0045, Math.min(0.16, 10 / Math.max(1, eventCount)));
}

function spanFromSlider(v: number): number {
  const t = Math.max(0, Math.min(1, v / 100));
  return SPAN_MIN * Math.pow(SPAN_MAX / SPAN_MIN, t);
}

function sliderFromSpan(span: number): number {
  const s = Math.max(SPAN_MIN, Math.min(SPAN_MAX, span));
  return Math.round((Math.log(s / SPAN_MIN) / Math.log(SPAN_MAX / SPAN_MIN)) * 100);
}

export function mountSpacetimePanel(
  hostEl: HTMLElement,
  opts: SpacetimePanelMountOptions,
): SpacetimePanelController {
  const model = opts.model;
  const session = opts.initialSession ?? null;
  const isMultiWorld = Boolean(model.isMultiWorld && model.conduits.length > 1);
  const hasRippleArcs = isMultiWorld && Boolean(model.rippleArcs?.length);
  const worldConduits = model.conduits.filter((c) => c.linkKind !== 'split');

  const resolveBaseWorldConduitId = (conduitId: string): string => {
    const c = model.conduits.find((x) => x.id === conduitId);
    if (!c) return 'main';
    if (c.linkKind === 'split' && c.worldKey) {
      const base = worldConduits.find((w) => w.worldKey === c.worldKey);
      if (base) return base.id;
    }
    return c.id;
  };

  let initialWorldFilter: string | undefined;
  let initialFocusedConduitId = model.conduits[0]?.id ?? 'main';
  if (isMultiWorld) {
    const rawWf = session?.worldFilter ?? opts.initialWorldFilter ?? 'all';
    if (rawWf === 'all' || rawWf === 'cross') {
      initialWorldFilter = rawWf;
    } else {
      const matched = model.conduits.find((c) => c.id === rawWf || c.worldKey === rawWf);
      initialWorldFilter = matched ? resolveBaseWorldConduitId(matched.id) : 'all';
    }
    if (session?.focusedConduitId && model.conduits.some((c) => c.id === session.focusedConduitId)) {
      initialFocusedConduitId = session.focusedConduitId;
    } else if (initialWorldFilter && initialWorldFilter !== 'all' && initialWorldFilter !== 'cross') {
      const matched = model.conduits.find((c) => c.id === initialWorldFilter || c.worldKey === initialWorldFilter);
      if (matched) initialFocusedConduitId = matched.id;
    }
  }

  const defaultU = model.nowU ?? (model.events.length ? model.events[Math.floor(model.events.length * 0.5)].u : 0.5);
  const initialU = session && Number.isFinite(session.sliceTick) && model.events.length
    ? Math.max(0.005, Math.min(0.995, tickToU(model, session.sliceTick)))
    : defaultU;
  const restoredEntity = session?.selectedEntityId
    ? model.entities.find((e) => e.entityId === session.selectedEntityId) ?? null
    : null;
  const restoredEvent = session?.selectedEventId
    ? model.events.find((e) => e.id === session.selectedEventId) ?? null
    : null;
  const initialEvent =
    restoredEvent
    ?? nearestEventInActiveConduit(model, initialU, initialFocusedConduitId, initialWorldFilter);
  let windowHalfSpanUserSet: number | null = session && typeof session.windowHalfSpanUserSet === 'number' && Number.isFinite(session.windowHalfSpanUserSet)
    ? Math.max(SPAN_MIN, Math.min(SPAN_MAX, session.windowHalfSpanUserSet))
    : null;
  const initialSpan = windowHalfSpanUserSet ?? defaultHalfSpanForCount(model.events.length);

  const state: Spacetime3DState = {
    sliceU: initialU,
    windowHalfSpan: initialSpan,
    selectedEntityId: restoredEntity?.entityId ?? null,
    selectedStageIdx: restoredEntity ? activeStageForU(restoredEntity, initialU) : 0,
    selectedEventId: initialEvent?.id ?? null,
    autoAxisAlign: opts.initialAutoAxisAlign ?? true,
    followSlice: opts.initialFollowSlice ?? true,
    playing: false,
    canvasTheme: opts.initialCanvasTheme ?? 'deep',
    focusedConduitId: initialFocusedConduitId,
    showRipples: session?.showRipples !== undefined ? session.showRipples : true,
    ...(isMultiWorld ? { worldFilter: initialWorldFilter ?? 'all' } : {}),
  };

  let destroyed = false;
  let loadSeq = 0;
  let discCollapsed = opts.initialDiscCollapsed !== undefined ? !!opts.initialDiscCollapsed : !!opts.narrow;
  let glCtrl: Spacetime3DController | null = null;
  let discCtrl: SpacetimeDiscController | null = null;
  let entityCardCtrl: EntityTimelineCardController | null = null;
  let mountedEntityKey = '';
  let syncingFromTimeline = false;
  let pendingCameraSnap: SpacetimeCameraSnapshot | null = session?.camera ? { ...session.camera } : null;

  // Build static outer shell DOM
  const shell = document.createElement('div');
  shell.className = 'st3d-shell';
  shell.dataset.canvasTheme = state.canvasTheme;
  if (discCollapsed) shell.classList.add('is-disc-collapsed');

  const entityPillsHtml = model.entities.slice(0, 8).map((e) => {
    const kindGlyph = e.kind === 'organization' ? '◆' : '●';
    return `<button type="button" class="st3d-pill" data-st3d-entity="${escHtml(e.entityId)}" aria-pressed="false">`
      + `<i class="st3d-pill-dot" style="color:${escHtml(e.colorHex)}" aria-hidden="true">${kindGlyph}</i>`
      + `<span>${escHtml(e.name)}</span></button>`;
  }).join('');

  // Cap visual tick marks to 24 so 1,800-event cards stay lightweight in DOM
  const tickMarkersHtml = (() => {
    const evs = model.events;
    if (!evs.length) return '';
    const step = Math.max(1, Math.ceil(evs.length / 24));
    const marks: string[] = [];
    for (let i = 0; i < evs.length; i += step) {
      const ev = evs[i];
      const leftPct = (ev.u * 100).toFixed(2);
      const cls = ev.lane === 'HARD' ? ' is-hard' : ev.lane === 'RUNTIME' ? ' is-runtime' : '';
      marks.push(`<span class="st3d-tick${cls}" style="left:${leftPct}%" title="${escHtml(ev.title)}"></span>`);
    }
    return marks.join('');
  })();

  const initEvColor = state.canvasTheme === 'daylight' ? ST3D_COLOR_EVENT_LIGHT : ST3D_COLOR_EVENT_DARK;
  const initHardColor = state.canvasTheme === 'daylight' ? ST3D_COLOR_HARD_LIGHT : ST3D_COLOR_HARD_DARK;

  // M26/M27 multi-world conduit switch pill bar (rendered strictly in multi-world mode; single-world DOM untouched)
  const rippleToggleHtml = hasRippleArcs
    ? `<button type="button" class="st3d-btn st3d-ripple-toggle${state.showRipples !== false ? ' is-on' : ''}" data-st3d-act="toggle-ripples" aria-pressed="${state.showRipples !== false ? 'true' : 'false'}">${escHtml(t('st3d_rippleToggle'))}</button>`
    : '';
  const worldBarHtml = isMultiWorld
    ? `<div class="st3d-world-bar${worldConduits.length >= 5 ? ' is-dense' : ''}" data-world-count="${worldConduits.length}" role="group" aria-label="${escHtml(t('st3d_worldFilterLabel'))}">
        <button type="button" class="st3d-world-pill" data-st3d-world="all" aria-pressed="false" title="${escHtml(t('st3d_worldSwitchTip'))}">${escHtml(t('st3d_worldAll'))}</button>
        ${worldConduits
          .map(
            (c) =>
              `<button type="button" class="st3d-world-pill" data-st3d-world="${escHtml(c.id)}" aria-pressed="false" title="${escHtml(`${c.label} · ${t('st3d_worldSwitchTip')}`)}">`
              + `<i class="st3d-pill-dot" style="color:${escHtml(c.colorHex)}" aria-hidden="true">●</i>`
              + `<span>${escHtml(c.label)}</span></button>`,
          )
          .join('')}
        <button type="button" class="st3d-world-pill" data-st3d-world="cross" aria-pressed="false">${escHtml(t('st3d_worldCross'))}</button>
        ${rippleToggleHtml}
        <span class="st3d-iso-badge" data-st3d-iso-badge></span>
        ${opts.onOpenConvergence ? `<button type="button" class="st3d-btn st3d-world-forge-btn" data-st3d-act="open-convergence">${escHtml(t('m26_entryBtn'))}</button>` : ''}
      </div>`
    : '';

  shell.innerHTML = `
    <div class="st3d-toolbar">
      <div class="st3d-controls">
        <label class="st3d-chk"><input type="checkbox" data-st3d-opt="autoAxisAlign"${state.autoAxisAlign ? ' checked' : ''}><span>${escHtml(t('st3d_autoAxial'))}</span></label>
        <label class="st3d-chk"><input type="checkbox" data-st3d-opt="followSlice"${state.followSlice ? ' checked' : ''}><span>${escHtml(t('st3d_followSlice'))}</span></label>
        <button type="button" class="st3d-btn" data-st3d-act="axial" aria-pressed="false">${escHtml(t('st3d_axialEnter'))}</button>
        <button type="button" class="st3d-btn" data-st3d-act="theme" aria-pressed="${state.canvasTheme === 'daylight'}">${escHtml(t(state.canvasTheme === 'daylight' ? 'st3d_themeDeep' : 'st3d_themeDaylight'))}</button>
        <button type="button" class="st3d-btn" data-st3d-act="reset">${escHtml(t('st3d_resetCam'))}</button>
        <button type="button" class="st3d-btn" data-st3d-act="toggle-disc" aria-expanded="${!discCollapsed}">${escHtml(t(discCollapsed ? 'st3d_showDisc' : 'st3d_hideDisc'))}</button>
      </div>
      ${worldBarHtml}
      ${entityPillsHtml ? `<div class="st3d-pills" role="group" aria-label="${escHtml(t('st3d_participants'))}">
        <button type="button" class="st3d-pill is-on" data-st3d-entity="" aria-pressed="true">${escHtml(t('st3d_allOverview'))}</button>
        ${entityPillsHtml}
      </div>` : ''}
    </div>
    <div class="st3d-workspace">
      <div class="st3d-stage" data-canvas-theme="${escHtml(state.canvasTheme)}">
        <div class="st3d-viewport"></div>
        <div class="st3d-loading" role="status">${escHtml(t('st3d_loading'))}</div>
        <div class="st3d-fallback" hidden></div>
        <div class="st3d-hud-top">
          <span class="st3d-hud-badge" data-st3d-cam>自由斜视 · 1.0×</span>
          ${model.timeAxisKind === 'order' ? `<span class="st3d-order-badge">${escHtml(t('st3d_orderHint'))}</span>` : ''}
        </div>
        <div class="st3d-legend" aria-hidden="true">
          <span class="st3d-leg-item"><i class="st3d-leg-dot is-ev" data-st3d-leg="ev" style="background:${initEvColor}"></i>${escHtml(t('st3d_legendEvent'))}</span>
          <span class="st3d-leg-item"><i class="st3d-leg-dot is-hard" data-st3d-leg="hard" style="background:${initHardColor}"></i>${escHtml(t('st3d_legendHard'))}</span>
          <span class="st3d-leg-item"><i class="st3d-leg-dot is-person" style="background:${ST3D_COLOR_PERSON}"></i>${escHtml(t('st3d_legendPerson'))}</span>
          <span class="st3d-leg-item"><i class="st3d-leg-dot is-org" style="background:${ST3D_COLOR_ORG}"></i>${escHtml(t('st3d_legendOrg'))}</span>
          <span class="st3d-leg-item"><i class="st3d-leg-arrow" data-st3d-leg="arrow" style="color:${initEvColor}">▸</i>${escHtml(t('st3d_legendCausal'))}</span>
        </div>
        <div class="st3d-tooltip" hidden></div>
        <div class="st3d-scrub-bar">
          <div class="st3d-scrub-btns">
            <button type="button" class="st3d-btn" data-st3d-act="prev">← ${escHtml(t('st3d_prevAct'))}</button>
            <button type="button" class="st3d-btn" data-st3d-act="next">${escHtml(t('st3d_nextAct'))} →</button>
            <button type="button" class="st3d-btn" data-st3d-act="play" aria-pressed="false">▶ ${escHtml(t('st3d_play'))}</button>
          </div>
          <div class="st3d-scrub-track">
            <div class="st3d-readout" data-st3d-readout></div>
            <div class="st3d-slider-wrap">
              <div class="st3d-ticks" aria-hidden="true">${tickMarkersHtml}</div>
              <input type="range" class="st3d-slider" min="0" max="1000" step="1" value="${Math.round(state.sliceU * 1000)}" aria-label="${escHtml(t('netSpacetime3D'))}">
            </div>
          </div>
          <label class="st3d-span-ctrl">
            <span>${escHtml(t('st3d_softFocus'))}</span>
            <input type="range" class="st3d-span-slider" min="0" max="100" step="1" value="${sliderFromSpan(state.windowHalfSpan)}">
          </label>
        </div>
      </div>
      <aside class="st3d-side"${discCollapsed ? ' hidden' : ''}>
        <div class="st3d-disc-card">
          <div class="st3d-disc-head">
            <b>${escHtml(t('st3d_discTitle'))}</b>
            <span class="st3d-disc-sub" data-st3d-disc-sub></span>
          </div>
          <div class="st3d-disc-canvas-wrap">
            <canvas class="st3d-disc-canvas"></canvas>
          </div>
        </div>
        <div class="st3d-inspect" data-st3d-inspect></div>
      </aside>
    </div>
  `;

  hostEl.replaceChildren(shell);

  const stageEl = shell.querySelector<HTMLElement>('.st3d-stage')!;
  const viewportEl = shell.querySelector<HTMLElement>('.st3d-viewport')!;
  const loadingEl = shell.querySelector<HTMLElement>('.st3d-loading')!;
  const fallbackEl = shell.querySelector<HTMLElement>('.st3d-fallback')!;
  const camBadgeEl = shell.querySelector<HTMLElement>('[data-st3d-cam]')!;
  const tooltipEl = shell.querySelector<HTMLElement>('.st3d-tooltip')!;
  const readoutEl = shell.querySelector<HTMLElement>('[data-st3d-readout]')!;
  const sliderEl = shell.querySelector<HTMLInputElement>('.st3d-slider')!;
  const spanSliderEl = shell.querySelector<HTMLInputElement>('.st3d-span-slider')!;
  const playBtnEl = shell.querySelector<HTMLButtonElement>('[data-st3d-act="play"]')!;
  const axialBtnEl = shell.querySelector<HTMLButtonElement>('[data-st3d-act="axial"]')!;
  const themeBtnEl = shell.querySelector<HTMLButtonElement>('[data-st3d-act="theme"]')!;
  const toggleDiscBtnEl = shell.querySelector<HTMLButtonElement>('[data-st3d-act="toggle-disc"]')!;
  const sideEl = shell.querySelector<HTMLElement>('.st3d-side')!;
  const discCanvasEl = shell.querySelector<HTMLCanvasElement>('.st3d-disc-canvas')!;
  const discSubEl = shell.querySelector<HTMLElement>('[data-st3d-disc-sub]')!;
  const inspectEl = shell.querySelector<HTMLElement>('[data-st3d-inspect]')!;
  const isoBadgeEl = shell.querySelector<HTMLElement>('[data-st3d-iso-badge]');
  const rippleToggleBtnEl = shell.querySelector<HTMLButtonElement>('[data-st3d-act="toggle-ripples"]');

  const disposeEntityCard = () => {
    if (entityCardCtrl) {
      try { entityCardCtrl.destroy(); } catch { /* ignore */ }
      entityCardCtrl = null;
    }
    mountedEntityKey = '';
  };

  const findEntity = (id: string | null): SpacetimeEntityTrack | null => {
    if (!id) return null;
    return model.entities.find((e) => e.entityId === id) ?? null;
  };

  const syncWorldBar = () => {
    if (!isMultiWorld) return;
    const activePillKey =
      state.worldFilter === 'cross'
        ? 'cross'
        : state.worldFilter && state.worldFilter !== 'all'
          ? resolveBaseWorldConduitId(
              model.conduits.find((c) => c.id === state.worldFilter || c.worldKey === state.worldFilter)?.id ?? state.focusedConduitId,
            )
          : state.focusedConduitId && state.focusedConduitId !== 'main'
            ? resolveBaseWorldConduitId(state.focusedConduitId)
            : 'all';

    shell.querySelectorAll<HTMLButtonElement>('.st3d-world-pill').forEach((btn) => {
      const key = btn.dataset.st3dWorld || '';
      const active = key === activePillKey;
      btn.classList.toggle('is-on', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    if (isoBadgeEl) {
      if (state.worldFilter === 'cross') {
        isoBadgeEl.textContent = t('st3d_worldCross');
        isoBadgeEl.classList.remove('is-isolated', 'is-merged');
        isoBadgeEl.classList.add('is-cross');
      } else {
        const active = activeConduitAtU(model, state.sliceU, state.focusedConduitId);
        const mergeConduits = model.conduits.filter((c) => Boolean(c.mergeTo));
        const isSplit = Boolean(active?.forkFrom && state.sliceU > active.forkFrom.atU);
        const isMerged = Boolean(
          !isSplit && active?.id === 'main' && mergeConduits.some((c) => state.sliceU >= c.mergeTo!.atU),
        );
        isoBadgeEl.textContent = t(
          isSplit ? 'st3d_portalSplit' : isMerged ? 'st3d_worldMergedHint' : 'st3d_worldIsolatedHint',
        );
        isoBadgeEl.classList.toggle('is-merged', isMerged);
        isoBadgeEl.classList.toggle('is-isolated', !isMerged);
        isoBadgeEl.classList.remove('is-cross');
      }
    }
  };

  const switchConduitForConduitId = (conduitId: string | undefined, isCrossEv?: boolean) => {
    if (!isMultiWorld || !conduitId) return;
    if (conduitId !== state.focusedConduitId && model.conduits.some((c) => c.id === conduitId)) {
      state.focusedConduitId = conduitId;
    }
    if (state.worldFilter === 'cross' && !isCrossEv) {
      state.worldFilter = resolveBaseWorldConduitId(state.focusedConduitId);
      opts.onWorldFilterChange?.(state.worldFilter);
    } else if (state.worldFilter && state.worldFilter !== 'all' && state.worldFilter !== 'cross') {
      const nextWf = resolveBaseWorldConduitId(state.focusedConduitId);
      if (nextWf !== state.worldFilter) {
        state.worldFilter = nextWf;
        opts.onWorldFilterChange?.(nextWf);
      }
    }
  };

  const syncPills = () => {
    shell.querySelectorAll<HTMLButtonElement>('.st3d-pill').forEach((btn) => {
      const id = btn.dataset.st3dEntity || '';
      const active = (state.selectedEntityId || '') === id;
      btn.classList.toggle('is-on', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  };

  const syncReadout = () => {
    const near = nearestEventInActiveConduit(model, state.sliceU, state.focusedConduitId, state.worldFilter);
    const timeStr = formatReadoutTime(model, state.sliceU, near);
    const evTitle = near ? (near.masked ? '未来事件已隐藏' : near.title) : '';
    readoutEl.textContent = evTitle ? `${timeStr} · ${evTitle}` : timeStr;
    if (isMultiWorld) {
      const active = activeConduitAtU(model, state.sliceU, state.focusedConduitId);
      discSubEl.textContent = active ? `${active.label} · ${timeStr}` : timeStr;
    } else {
      discSubEl.textContent = timeStr;
    }
    sliderEl.value = String(Math.round(state.sliceU * 1000));
  };

  const syncEntityTimelineTick = (tick: number) => {
    if (!entityCardCtrl || syncingFromTimeline) return;
    const ent = findEntity(state.selectedEntityId);
    if (!ent) return;
    entityCardCtrl.update({ activeTick: tick, activeMilestoneId: undefined });
  };

  const renderInspector = () => {
    const ent = findEntity(state.selectedEntityId);
    if (ent) {
      const key = `${ent.entityId}:${ent.kind}`;
      if (mountedEntityKey === key && entityCardCtrl) {
        syncEntityTimelineTick(uToTick(model, state.sliceU));
        return;
      }
      disposeEntityCard();
      inspectEl.innerHTML = `
        <div class="st3d-inspect-head">
          <button type="button" class="st3d-btn" data-st3d-act="clear-entity">← ${escHtml(t('st3d_backSection'))}</button>
          <span class="st3d-ent-title" style="--st3d-accent:${escHtml(ent.colorHex)}">${escHtml(ent.name)}</span>
        </div>
        <div class="st3d-ent-card-slot"></div>
      `;
      const slot = inspectEl.querySelector<HTMLElement>('.st3d-ent-card-slot')!;
      const curTick = uToTick(model, state.sliceU);
      if (opts.mountEntityTimeline) {
        entityCardCtrl = opts.mountEntityTimeline(slot, ent.entityId, ent.kind, {
          activeTick: curTick,
          onTimePointChange: (tick) => {
            if (destroyed) return;
            syncingFromTimeline = true;
            try {
              const targetU = tickToU(model, tick);
              const nextStage = activeStageForU(ent, targetU);
              setSliceU(targetU, { stageIdx: nextStage, keepEntity: true, focusCamera: true });
            } finally {
              syncingFromTimeline = false;
            }
          },
        });
        mountedEntityKey = entityCardCtrl ? key : '';
      }
      if (!entityCardCtrl) {
        // Lightweight fallback stage list when no M24 timeline provider is attached
        slot.innerHTML = `<div class="st3d-stage-list">${ent.stages.map((st, idx) =>
          `<button type="button" class="st3d-stage-row${idx === state.selectedStageIdx ? ' is-on' : ''}" data-st3d-stage="${idx}"><span>${escHtml(st.when)}</span></button>`,
        ).join('')}</div>`;
      }
      return;
    }

    disposeEntityCard();
    const selectedEv = state.selectedEventId ? model.events.find((e) => e.id === state.selectedEventId) : null;
    const validSelected =
      selectedEv && isEventInActiveConduit(selectedEv, model, state.sliceU, state.focusedConduitId, state.worldFilter)
        ? selectedEv
        : null;
    const ev =
      validSelected
      ?? nearestEventInActiveConduit(model, state.sliceU, state.focusedConduitId, state.worldFilter);

    if (!ev) {
      const emptyKey = isMultiWorld && state.worldFilter && state.worldFilter !== 'all'
        ? 'st3d_worldEmptyFilter'
        : 'st3d_emptySection';
      inspectEl.innerHTML = `<div class="st3d-empty-hint">${escHtml(t(emptyKey))}</div>`;
      return;
    }

    const participants = ev.entityIds
      .map((id) => model.entities.find((e) => e.entityId === id))
      .filter((e): e is SpacetimeEntityTrack => Boolean(e));

    const partsHtml = participants.length
      ? `<div class="st3d-part-sec"><div class="st3d-part-label">${escHtml(t('st3d_participants'))}</div><div class="st3d-part-chips">`
        + participants.map((p) =>
          `<button type="button" class="st3d-part-chip" data-st3d-entity="${escHtml(p.entityId)}">`
          + `<i style="color:${escHtml(p.colorHex)}" aria-hidden="true">${p.kind === 'organization' ? '◆' : '●'}</i>`
          + `${escHtml(p.name)}</button>`,
        ).join('')
        + (ev.overflowEntityCount ? `<span class="st3d-overflow-chip">+${ev.overflowEntityCount}</span>` : '')
        + `</div></div>`
      : '';

    const outgoingRipples =
      !ev.masked && model.rippleArcs?.length
        ? model.rippleArcs.filter((r) => r.sourceEventId === ev.id)
        : [];
    const allPreviewRipples = outgoingRipples.length > 0 && outgoingRipples.every((r) => r.isPreview);
    const rippleSectionLabel = t(allPreviewRipples ? 'st3d_ripplePreviewBadge' : 'st3d_rippleBadge');
    const ripplesHtml = outgoingRipples.length
      ? `<div class="st3d-ripple-list${allPreviewRipples ? ' is-preview' : ''}" role="region" aria-label="${escHtml(rippleSectionLabel)}">`
        + `<div class="st3d-ripple-head">${escHtml(rippleSectionLabel)}</div>`
        + outgoingRipples
            .map((r) => {
              const delayMin = Math.max(0, Math.round(r.arrivalTick - r.sourceTick));
              const delayText = t('st3d_rippleDelay').replace('{t}', formatRippleDelay(delayMin));
              const radiusText = t(`st3d_rippleRadius_${r.radius}`);
              const heritageHtml = r.preservedHeritage
                ? `<span class="st3d-ripple-tag is-heritage">${escHtml(t('st3d_rippleHeritage'))}</span>`
                : '';
              const previewTagHtml = r.isPreview
                ? `<span class="st3d-ripple-tag is-preview">${escHtml(t('st3d_ripplePreviewTag'))}</span>`
                : '';
              return `<div class="st3d-ripple-chip${r.isPreview ? ' is-preview' : ''}" data-st3d-ripple="${escHtml(r.id)}"${r.isPreview ? ' data-st3d-ripple-preview="true"' : ''}>`
                + `<i class="st3d-pill-dot" style="color:${escHtml(r.colorHex)}" aria-hidden="true">●</i>`
                + `<span class="st3d-ripple-target">→ ${escHtml(r.targetWorldLabel)}</span>`
                + `<span class="st3d-ripple-tag is-${escHtml(r.radius)}">${escHtml(radiusText)}</span>`
                + `<span class="st3d-ripple-tag is-delay">${escHtml(delayText)}</span>`
                + previewTagHtml
                + heritageHtml
                + `</div>`;
            })
            .join('')
        + `</div>`
      : '';

    const actionsHtml = [
      ev.floor !== undefined && opts.onJumpFloor
        ? `<button type="button" class="st3d-btn" data-st3d-jump-floor="${ev.floor}">${escHtml(t('st3d_jumpFloor').replace('{n}', String(ev.floor)))}</button>`
        : '',
      !ev.id.startsWith('order:') && opts.onOpenEventDetail
        ? `<button type="button" class="st3d-btn" data-st3d-open-event="${escHtml(ev.id)}">${escHtml(t('st3d_openDetail'))}</button>`
        : '',
    ].filter(Boolean).join('');

    inspectEl.innerHTML = `
      <article class="st3d-ev-card">
        <div class="st3d-ev-meta">
          <span class="st3d-ev-lane is-${escHtml(ev.lane.toLowerCase())}">${escHtml(ev.lane)}</span>
          <time>${escHtml(ev.when)}</time>
        </div>
        <h4 class="st3d-ev-title">${escHtml(ev.masked ? '未来事件已隐藏' : ev.title)}</h4>
        ${ev.summary ? `<p class="st3d-ev-sum">${escHtml(ev.summary.slice(0, 260))}${ev.summary.length > 260 ? '…' : ''}</p>` : ''}
        ${ripplesHtml}
        ${model.overflowNote && ev.overflowEntityCount ? `<div class="st3d-overflow-note">${escHtml(model.overflowNote)}</div>` : ''}
        ${partsHtml}
        ${actionsHtml ? `<div class="st3d-ev-actions">${actionsHtml}</div>` : ''}
      </article>
    `;
  };

  const broadcastState = (focusCamera = false) => {
    syncWorldBar();
    syncPills();
    syncReadout();
    renderInspector();
    discCtrl?.updateState({
      sliceU: state.sliceU,
      windowHalfSpan: state.windowHalfSpan,
      selectedEntityId: state.selectedEntityId,
      focusedConduitId: state.focusedConduitId,
      canvasTheme: state.canvasTheme,
      ...(isMultiWorld ? { worldFilter: state.worldFilter } : {}),
    });
    if (glCtrl) {
      glCtrl.updateState({ ...state });
      if (focusCamera) glCtrl.focusSliceU(state.sliceU, false);
    }
    const tk = uToTick(model, state.sliceU);
    const activeConduitId = activeConduitAtU(model, state.sliceU, state.focusedConduitId)?.id ?? state.focusedConduitId;
    opts.onSliceTickChange?.(tk, state.sliceU, activeConduitId);
  };

  const setSliceU = (
    u: number,
    options?: {
      eventId?: string | null;
      entityId?: string | null;
      stageIdx?: number;
      keepEntity?: boolean;
      focusCamera?: boolean;
    },
  ) => {
    state.sliceU = Math.max(0.005, Math.min(0.995, u));
    if (options?.entityId !== undefined) {
      state.selectedEntityId = options.entityId;
      state.selectedStageIdx = options.stageIdx ?? 0;
    } else if (state.selectedEntityId) {
      if (options?.stageIdx !== undefined) {
        state.selectedStageIdx = options.stageIdx;
      } else {
        const ent = findEntity(state.selectedEntityId);
        if (ent) state.selectedStageIdx = activeStageForU(ent, state.sliceU);
      }
    }
    if (options?.eventId !== undefined) {
      state.selectedEventId = options.eventId;
    } else {
      const near = nearestEventInActiveConduit(model, state.sliceU, state.focusedConduitId, state.worldFilter);
      state.selectedEventId = near?.id ?? null;
    }
    broadcastState(!!options?.focusCamera);
  };

  const showFallback = (reasonKey: 'st3d_fallbackWebgl' | 'st3d_fallbackLoad' | 'st3d_fallbackLost', allowRetry: boolean) => {
    loadingEl.hidden = true;
    fallbackEl.hidden = false;
    fallbackEl.innerHTML = `
      <div class="st3d-fallback-box" role="alert">
        <h4>${escHtml(t('st3d_fallbackTitle'))}</h4>
        <p>${escHtml(t(reasonKey))}</p>
        <div class="st3d-fallback-actions">
          <button type="button" class="st3d-btn is-primary" data-st3d-act="fallback-2d">${escHtml(t('st3d_switch2D'))}</button>
          ${allowRetry ? `<button type="button" class="st3d-btn" data-st3d-act="retry-3d">${escHtml(t('st3d_retry3D'))}</button>` : ''}
        </div>
      </div>
    `;
  };

  const mountDisc = () => {
    discCtrl?.destroy();
    discCtrl = mountSpacetimeDisc(
      discCanvasEl,
      model,
      {
        sliceU: state.sliceU,
        windowHalfSpan: state.windowHalfSpan,
        selectedEntityId: state.selectedEntityId,
        focusedConduitId: state.focusedConduitId,
        canvasTheme: state.canvasTheme,
        ...(isMultiWorld ? { worldFilter: state.worldFilter } : {}),
      },
      {
        onSelectEvent: (ev) => {
          state.playing = false;
          playBtnEl.setAttribute('aria-pressed', 'false');
          playBtnEl.textContent = `▶ ${t('st3d_play')}`;
          switchConduitForConduitId(ev.conduitId, ev.isCrossWorld);
          setSliceU(ev.u, { eventId: ev.id, entityId: null, focusCamera: true });
        },
        onSelectEntity: (entityId, stageIdx) => {
          state.playing = false;
          playBtnEl.setAttribute('aria-pressed', 'false');
          playBtnEl.textContent = `▶ ${t('st3d_play')}`;
          const ent = findEntity(entityId);
          const st = ent?.stages[stageIdx];
          if (st) switchConduitForConduitId(st.conduitId);
          setSliceU(st ? st.u : state.sliceU, {
            entityId,
            stageIdx,
            eventId: st?.eventId ?? state.selectedEventId,
            focusCamera: true,
          });
        },
      },
    );
  };

  const updateTooltip = (hover: SpacetimeHoverInfo | null) => {
    if (!hover) {
      tooltipEl.hidden = true;
      return;
    }
    tooltipEl.hidden = false;
    tooltipEl.innerHTML = `<strong>${escHtml(hover.title)}</strong><small>${escHtml(hover.subtitle)}</small>`;
    const w = stageEl.clientWidth || 400;
    const h = stageEl.clientHeight || 300;
    const tx = Math.max(12, Math.min(w - 190, hover.x + 14));
    const ty = Math.max(46, Math.min(h - 90, hover.y - 12));
    tooltipEl.style.transform = `translate(${Math.round(tx)}px, ${Math.round(ty)}px)`;
  };

  const startLazyLoad3D = () => {
    const token = ++loadSeq;
    loadingEl.hidden = false;
    fallbackEl.hidden = true;
    if (glCtrl) {
      try { glCtrl.destroy(); } catch { /* ignore */ }
      glCtrl = null;
    }
    if (!opts.loadSpacetime3D) {
      showFallback('st3d_fallbackLoad', false);
      return;
    }
    void opts.loadSpacetime3D()
      .then((api) => {
        if (destroyed || token !== loadSeq) return;
        if (!api || typeof api.mountSpacetime3D !== 'function' || (typeof api.isWebGLSupported === 'function' && !api.isWebGLSupported())) {
          showFallback('st3d_fallbackWebgl', false);
          return;
        }
        try {
          glCtrl = api.mountSpacetime3D(viewportEl, model, { ...state }, {
            onSelectEvent: (eventId, u) => {
              if (destroyed) return;
              state.playing = false;
              playBtnEl.setAttribute('aria-pressed', 'false');
              playBtnEl.textContent = `▶ ${t('st3d_play')}`;
              const clickedEv = model.events.find((e) => e.id === eventId);
              if (clickedEv) switchConduitForConduitId(clickedEv.conduitId, clickedEv.isCrossWorld);
              setSliceU(u, { eventId, entityId: null, focusCamera: true });
            },
            onSelectEntity: (entityId, stageIdx, u) => {
              if (destroyed) return;
              if (!entityId) {
                state.selectedEntityId = null;
                broadcastState(false);
                return;
              }
              state.playing = false;
              playBtnEl.setAttribute('aria-pressed', 'false');
              playBtnEl.textContent = `▶ ${t('st3d_play')}`;
              const ent = findEntity(entityId);
              const st = ent?.stages[stageIdx];
              if (st) switchConduitForConduitId(st.conduitId);
              if (discCollapsed) {
                discCollapsed = false;
                sideEl.hidden = false;
                shell.classList.remove('is-disc-collapsed');
                toggleDiscBtnEl.setAttribute('aria-expanded', 'true');
                toggleDiscBtnEl.textContent = t('st3d_hideDisc');
                opts.onDiscCollapsedChange?.(false);
                discCtrl?.resize();
                glCtrl?.resize();
              }
              setSliceU(u, { entityId, stageIdx, focusCamera: true });
            },
            onSliceChange: (u, _tick, nearestEventId) => {
              if (destroyed) return;
              state.sliceU = u;
              state.selectedEventId = nearestEventId;
              syncWorldBar();
              syncReadout();
              discCtrl?.updateState({
                sliceU: u,
                focusedConduitId: state.focusedConduitId,
                ...(isMultiWorld ? { worldFilter: state.worldFilter } : {}),
              });
              if (state.selectedEntityId) {
                const ent = findEntity(state.selectedEntityId);
                if (ent) state.selectedStageIdx = activeStageForU(ent, u);
                syncEntityTimelineTick(uToTick(model, u));
              } else {
                renderInspector();
              }
              const activeConduitId = activeConduitAtU(model, u, state.focusedConduitId)?.id ?? state.focusedConduitId;
              opts.onSliceTickChange?.(uToTick(model, u), u, activeConduitId);
            },
            onCameraStatus: (zoom, modeLabel, axial) => {
              if (destroyed) return;
              const zoomText = zoom < 0.2 ? zoom.toFixed(2) : zoom.toFixed(1);
              camBadgeEl.textContent = `${modeLabel} · ${zoomText}×`;
              axialBtnEl.setAttribute('aria-pressed', String(axial));
              axialBtnEl.textContent = t(axial ? 'st3d_axialExit' : 'st3d_axialEnter');
            },
            onContextLost: () => {
              if (destroyed) return;
              state.playing = false;
              playBtnEl.setAttribute('aria-pressed', 'false');
              playBtnEl.textContent = `▶ ${t('st3d_play')}`;
              showFallback('st3d_fallbackLost', true);
            },
            onHoverChange: (hover) => {
              if (destroyed) return;
              updateTooltip(hover);
            },
          });
          if (pendingCameraSnap) {
            glCtrl.restoreCameraSnapshot?.(pendingCameraSnap);
            glCtrl.renderNow();
            pendingCameraSnap = null;
          }
          loadingEl.hidden = true;
          fallbackEl.hidden = true;
        } catch {
          showFallback('st3d_fallbackWebgl', false);
        }
      })
      .catch(() => {
        if (destroyed || token !== loadSeq) return;
        showFallback('st3d_fallbackLoad', true);
      });
  };

  // Event wiring (completely self-contained inside shell)
  const onShellClick = (ev: MouseEvent) => {
    const tg = ev.target as HTMLElement | null;
    if (!tg) return;
    const actBtn = tg.closest<HTMLElement>('[data-st3d-act]');
    if (actBtn) {
      ev.stopPropagation();
      const act = actBtn.dataset.st3dAct;
      if (act === 'prev') stepMilestone(-1);
      else if (act === 'next') stepMilestone(1);
      else if (act === 'play') {
        state.playing = !state.playing;
        playBtnEl.setAttribute('aria-pressed', String(state.playing));
        playBtnEl.textContent = state.playing ? `⏸ ${t('st3d_pause')}` : `▶ ${t('st3d_play')}`;
        glCtrl?.updateState({ playing: state.playing });
      } else if (act === 'axial') {
        const on = glCtrl?.toggleAxialView() ?? false;
        axialBtnEl.setAttribute('aria-pressed', String(on));
        axialBtnEl.textContent = t(on ? 'st3d_axialExit' : 'st3d_axialEnter');
      } else if (act === 'reset') {
        pendingCameraSnap = null;
        glCtrl?.resetCamera();
      } else if (act === 'theme') {
        state.canvasTheme = state.canvasTheme === 'deep' ? 'daylight' : 'deep';
        shell.dataset.canvasTheme = state.canvasTheme;
        stageEl.dataset.canvasTheme = state.canvasTheme;
        themeBtnEl.setAttribute('aria-pressed', String(state.canvasTheme === 'daylight'));
        themeBtnEl.textContent = t(state.canvasTheme === 'daylight' ? 'st3d_themeDeep' : 'st3d_themeDaylight');
        const nextEv = state.canvasTheme === 'daylight' ? ST3D_COLOR_EVENT_LIGHT : ST3D_COLOR_EVENT_DARK;
        const nextHard = state.canvasTheme === 'daylight' ? ST3D_COLOR_HARD_LIGHT : ST3D_COLOR_HARD_DARK;
        const evDot = shell.querySelector<HTMLElement>('[data-st3d-leg="ev"]');
        if (evDot) evDot.style.background = nextEv;
        const hardDot = shell.querySelector<HTMLElement>('[data-st3d-leg="hard"]');
        if (hardDot) hardDot.style.background = nextHard;
        const arrEl = shell.querySelector<HTMLElement>('[data-st3d-leg="arrow"]');
        if (arrEl) arrEl.style.color = nextEv;
        opts.onCanvasThemeChange?.(state.canvasTheme);
        broadcastState(false);
      } else if (act === 'toggle-disc') {
        discCollapsed = !discCollapsed;
        sideEl.hidden = discCollapsed;
        shell.classList.toggle('is-disc-collapsed', discCollapsed);
        toggleDiscBtnEl.setAttribute('aria-expanded', String(!discCollapsed));
        toggleDiscBtnEl.textContent = t(discCollapsed ? 'st3d_showDisc' : 'st3d_hideDisc');
        opts.onDiscCollapsedChange?.(discCollapsed);
        if (!discCollapsed) discCtrl?.resize();
        glCtrl?.resize();
      } else if (act === 'clear-entity') {
        state.selectedEntityId = null;
        broadcastState(false);
      } else if (act === 'fallback-2d') {
        opts.onFallbackTo2D(true);
      } else if (act === 'retry-3d') {
        startLazyLoad3D();
      } else if (act === 'toggle-ripples') {
        state.showRipples = state.showRipples === false;
        if (rippleToggleBtnEl) {
          rippleToggleBtnEl.setAttribute('aria-pressed', String(state.showRipples));
          rippleToggleBtnEl.classList.toggle('is-on', !!state.showRipples);
        }
        glCtrl?.updateState({ showRipples: state.showRipples });
      } else if (act === 'open-convergence') {
        opts.onOpenConvergence?.();
      }
      return;
    }

    const worldBtn = tg.closest<HTMLElement>('[data-st3d-world]');
    if (worldBtn && isMultiWorld) {
      ev.stopPropagation();
      const targetVal = worldBtn.dataset.st3dWorld || 'all';
      state.playing = false;
      playBtnEl.setAttribute('aria-pressed', 'false');
      playBtnEl.textContent = `▶ ${t('st3d_play')}`;

      if (targetVal === 'all') {
        state.worldFilter = 'all';
        state.focusedConduitId = 'main';
        opts.onWorldFilterChange?.('all');
        const near = nearestEventInActiveConduit(model, state.sliceU, state.focusedConduitId, 'all');
        state.selectedEventId = near?.id ?? null;
        broadcastState(true);
        return;
      }

      if (targetVal === 'cross') {
        state.worldFilter = 'cross';
        opts.onWorldFilterChange?.('cross');
        const nearCross = nearestEventInActiveConduit(model, state.sliceU, state.focusedConduitId, 'cross');
        if (nearCross) {
          state.sliceU = Math.max(0.005, Math.min(0.995, nearCross.u));
          state.selectedEventId = nearCross.id;
          state.selectedEntityId = null;
          broadcastState(true);
        } else {
          state.selectedEventId = null;
          broadcastState(false);
        }
        return;
      }

      const targetConduit = model.conduits.find((c) => c.id === targetVal || c.worldKey === targetVal);
      if (targetConduit) {
        state.focusedConduitId = targetConduit.id;
        state.worldFilter = targetConduit.id;
        opts.onWorldFilterChange?.(targetConduit.id);
        // When clicking a merging secondary world while past mergeU, jump into its pre-merge conduit directly
        if (targetConduit.mergeTo && state.sliceU >= targetConduit.mergeTo.atU) {
          const preEvents = model.events.filter((e) => e.conduitId === targetConduit.id);
          const preTargetU = preEvents.length
            ? preEvents[preEvents.length - 1].u
            : Math.max(0.05, targetConduit.mergeTo.atU * 0.5);
          state.sliceU = Math.max(0.005, Math.min(0.995, preTargetU));
        }
        const near = nearestEventInActiveConduit(model, state.sliceU, state.focusedConduitId, state.worldFilter);
        state.selectedEventId = near?.id ?? null;
        broadcastState(true);
      }
      return;
    }

    const entBtn = tg.closest<HTMLElement>('[data-st3d-entity]');
    if (entBtn) {
      ev.stopPropagation();
      const id = entBtn.dataset.st3dEntity || '';
      if (!id) {
        state.selectedEntityId = null;
        broadcastState(false);
        return;
      }
      const ent = findEntity(id);
      if (!ent) return;
      const stageIdx = activeStageForU(ent, state.sliceU);
      const st = ent.stages[stageIdx];
      state.playing = false;
      playBtnEl.setAttribute('aria-pressed', 'false');
      playBtnEl.textContent = `▶ ${t('st3d_play')}`;
      if (st) switchConduitForConduitId(st.conduitId);
      if (discCollapsed) {
        discCollapsed = false;
        sideEl.hidden = false;
        shell.classList.remove('is-disc-collapsed');
        toggleDiscBtnEl.setAttribute('aria-expanded', 'true');
        toggleDiscBtnEl.textContent = t('st3d_hideDisc');
        opts.onDiscCollapsedChange?.(false);
        discCtrl?.resize();
        glCtrl?.resize();
      }
      setSliceU(st ? st.u : state.sliceU, {
        entityId: ent.entityId,
        stageIdx,
        eventId: st?.eventId ?? state.selectedEventId,
        focusCamera: true,
      });
      return;
    }

    const stageRow = tg.closest<HTMLElement>('[data-st3d-stage]');
    if (stageRow && state.selectedEntityId) {
      ev.stopPropagation();
      const idx = Number(stageRow.dataset.st3dStage);
      const ent = findEntity(state.selectedEntityId);
      const st = ent?.stages[idx];
      if (st) {
        switchConduitForConduitId(st.conduitId);
        setSliceU(st.u, { entityId: ent!.entityId, stageIdx: idx, eventId: st.eventId, focusCamera: true });
      }
      return;
    }

    const jumpBtn = tg.closest<HTMLElement>('[data-st3d-jump-floor]');
    if (jumpBtn) {
      ev.stopPropagation();
      const fl = Number(jumpBtn.dataset.st3dJumpFloor);
      if (Number.isFinite(fl)) opts.onJumpFloor?.(fl);
      return;
    }

    const openEvBtn = tg.closest<HTMLElement>('[data-st3d-open-event]');
    if (openEvBtn) {
      ev.stopPropagation();
      const eid = openEvBtn.dataset.st3dOpenEvent || '';
      if (eid) opts.onOpenEventDetail?.(eid);
    }
  };

  const onShellInput = (ev: Event) => {
    const tg = ev.target as HTMLInputElement | null;
    if (!tg) return;
    if (tg === sliderEl) {
      ev.stopPropagation();
      state.playing = false;
      playBtnEl.setAttribute('aria-pressed', 'false');
      playBtnEl.textContent = `▶ ${t('st3d_play')}`;
      setSliceU(Number(tg.value) / 1000, { keepEntity: true, focusCamera: true });
      return;
    }
    if (tg === spanSliderEl) {
      ev.stopPropagation();
      state.windowHalfSpan = spanFromSlider(Number(tg.value));
      windowHalfSpanUserSet = state.windowHalfSpan;
      broadcastState(false);
      return;
    }
    const optKey = tg.dataset.st3dOpt;
    if (optKey === 'autoAxisAlign' || optKey === 'followSlice') {
      ev.stopPropagation();
      if (state[optKey] === tg.checked) return;
      state[optKey] = tg.checked;
      glCtrl?.updateState({ [optKey]: tg.checked });
      if (optKey === 'autoAxisAlign') opts.onAutoAxisAlignChange?.(tg.checked);
      else opts.onFollowSliceChange?.(tg.checked);
    }
  };

  shell.addEventListener('click', onShellClick);
  shell.addEventListener('input', onShellInput);
  shell.addEventListener('change', onShellInput);

  const stepMilestone = (delta: -1 | 1) => {
    if (!model.events.length) return;
    state.playing = false;
    playBtnEl.setAttribute('aria-pressed', 'false');
    playBtnEl.textContent = `▶ ${t('st3d_play')}`;

    let evs: SpacetimeEventNode[];
    if (isMultiWorld) {
      // If focused on a merging secondary world, keep its full coherent worldline (pre-merge branch -> post-merge trunk)
      // so stepping forward across mergeU enters the shared trunk and stepping back returns cleanly to its own branch.
      const focusedObj = model.conduits.find((c) => c.id === state.focusedConduitId);
      const evalU = state.worldFilter !== 'cross' && focusedObj?.mergeTo ? 0 : state.sliceU;
      evs = model.events
        .filter((ev) => isEventInActiveConduit(ev, model, evalU, state.focusedConduitId, state.worldFilter))
        .sort((a, b) => a.u - b.u || a.tick - b.tick || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    } else {
      evs = model.events;
    }
    if (!evs.length) return;

    let curIdx = -1;
    if (state.selectedEventId) {
      const idx = evs.findIndex((e) => e.id === state.selectedEventId);
      if (idx >= 0 && Math.abs(evs[idx].u - state.sliceU) <= 0.006) curIdx = idx;
    }
    if (curIdx < 0) {
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < evs.length; i++) {
        const d = Math.abs(evs[i].u - state.sliceU);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      curIdx = bestIdx;
    }
    const nextIdx = Math.max(0, Math.min(evs.length - 1, curIdx + delta));
    const target = evs[nextIdx];
    setSliceU(target.u, { eventId: target.id, keepEntity: true, focusCamera: true });
  };

  const focusNow = () => {
    const targetU = model.nowU ?? 0.5;
    setSliceU(targetU, { keepEntity: true, focusCamera: true });
  };

  const focusEvent = (eventId: string) => {
    const target = model.events.find((e) => e.id === eventId);
    if (!target) return;
    switchConduitForConduitId(target.conduitId, target.isCrossWorld);
    setSliceU(target.u, { eventId: target.id, keepEntity: true, focusCamera: true });
  };

  mountDisc();
  syncWorldBar();
  syncPills();
  syncReadout();
  renderInspector();
  startLazyLoad3D();

  // Expose live controller stats hook on DOM element for E2E performance verification
  (shell as HTMLElement & { __st3dStats?: () => Spacetime3DStats | null }).__st3dStats = () => glCtrl?.getStats() ?? null;

  return {
    stepMilestone,
    focusNow,
    focusEvent,
    getStats: () => glCtrl?.getStats() ?? null,
    getState: () => ({ ...state }),
    captureSession: (): SpacetimePanelSessionState => ({
      sliceTick: uToTick(model, state.sliceU),
      selectedEntityId: state.selectedEntityId,
      selectedEventId: state.selectedEventId,
      windowHalfSpanUserSet,
      camera: glCtrl?.getCameraSnapshot?.() ?? pendingCameraSnap,
      focusedConduitId: state.focusedConduitId,
      ...(isMultiWorld && state.worldFilter ? { worldFilter: state.worldFilter } : {}),
      ...(hasRippleArcs ? { showRipples: state.showRipples } : {}),
    }),
    destroy: () => {
      if (destroyed) return;
      destroyed = true;
      loadSeq++;
      shell.removeEventListener('click', onShellClick);
      shell.removeEventListener('input', onShellInput);
      shell.removeEventListener('change', onShellInput);
      disposeEntityCard();
      discCtrl?.destroy();
      discCtrl = null;
      glCtrl?.destroy();
      glCtrl = null;
      delete (shell as HTMLElement & { __st3dStats?: () => Spacetime3DStats | null }).__st3dStats;
      shell.remove();
    },
  };
}
