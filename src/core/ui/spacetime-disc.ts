// 2D Optical Cross-Section Disc (C+D continuous fade-in/fade-out microscope view).
// Pure HTML5 Canvas 2D with zero third-party deps. Designed for 60 FPS even on 1,800+ events:
// - Strictly caps rendered nearby events (Top-18) and active entities (Top-16 + selected) with overflow badge;
// - Enforces strict luminance hierarchy: only the focal event gets star flare + label, background events cut 80%;
// - Smoothly interpolates entity polar position & org scaleWeight across slice scrubbing (zero flicker/teleport).
import { orgScaleTierLabel } from './entity-timeline-card';
import { t } from './i18n';
import {
  ST3D_COLOR_ORG,
  ST3D_COLOR_ORG_ACTIVE,
  ST3D_COLOR_PERSON,
  ST3D_COLOR_PERSON_ACTIVE,
  activeConduitAtU,
  isEntityInActiveConduit,
  isEventInActiveConduit,
  smoothstep,
} from './spacetime-model';
import type {
  SpacetimeCanvasTheme,
  SpacetimeEntityStage,
  SpacetimeEntityTrack,
  SpacetimeEventNode,
  SpacetimeSceneModel,
} from './spacetime-contract';

export const DISC_MAX_EVENTS = 18;
export const DISC_MAX_ENTITIES = 16;

export interface DiscInterpolatedEntity {
  ent: SpacetimeEntityTrack;
  stageIdx: number;
  stage: SpacetimeEntityStage;
  angle: number;
  rad: number;
  presence: number;
  smoothWeight: number;
  relevance: number;
}

export interface DiscVisibleEvent {
  ev: SpacetimeEventNode;
  du: number;
  focus: number;
  lum: number;
  isPeak: boolean;
  x: number;
  y: number;
}

export interface DiscHitItem {
  kind: 'event' | 'entity';
  id: string;
  title: string;
  subtitle: string;
  x: number;
  y: number;
  r: number;
  ev?: SpacetimeEventNode;
  entityId?: string;
  stageIdx?: number;
}

export interface DiscProjectionSnapshot {
  visibleEvents: DiscVisibleEvent[];
  overflowEvents: number;
  activeEntities: Array<DiscInterpolatedEntity & { x: number; y: number }>;
  overflowEntities: number;
}

export interface SpacetimeDiscState {
  sliceU: number;
  windowHalfSpan: number;
  selectedEntityId: string | null;
  focusedConduitId: string;
  canvasTheme: SpacetimeCanvasTheme;
  worldFilter?: string;
}

export interface SpacetimeDiscCallbacks {
  onSelectEvent: (ev: SpacetimeEventNode) => void;
  onSelectEntity: (entityId: string, stageIdx: number) => void;
  onHover?: (hit: DiscHitItem | null) => void;
}

export interface SpacetimeDiscController {
  updateModel(model: SpacetimeSceneModel): void;
  updateState(patch: Partial<SpacetimeDiscState>): void;
  renderNow(): void;
  resize(): void;
  getLastProjection(): DiscProjectionSnapshot;
  destroy(): void;
}

function hexToRgbString(hex: string | undefined): string | null {
  if (!hex) return null;
  const s = hex.trim().replace(/^#/, '');
  if (s.length === 3) {
    const r = parseInt(s[0] + s[0], 16);
    const g = parseInt(s[1] + s[1], 16);
    const b = parseInt(s[2] + s[2], 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return `${r}, ${g}, ${b}`;
  }
  if (s.length >= 6) {
    const r = parseInt(s.slice(0, 2), 16);
    const g = parseInt(s.slice(2, 4), 16);
    const b = parseInt(s.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return `${r}, ${g}, ${b}`;
  }
  return null;
}

function resolveEffectiveFocusId(model: SpacetimeSceneModel, state: SpacetimeDiscState): string | undefined {
  if (state.focusedConduitId) {
    const focused = model.conduits.find((c) => c.id === state.focusedConduitId);
    if (focused && (focused.kind === 'ghost' || focused.kind === 'trial')) {
      return focused.id;
    }
  }
  if (state.worldFilter && state.worldFilter !== 'all' && state.worldFilter !== 'cross') {
    const matched = model.conduits.find(
      (c) => (c.kind === 'primary' || c.kind === 'branch') && (c.id === state.worldFilter || c.worldKey === state.worldFilter),
    );
    if (matched) return matched.id;
  }
  return state.focusedConduitId;
}

/** Pure, testable optical cross-section math: projects nearby events & smoothly interpolated entities onto the 2D disc. */
export function computeDiscProjection(
  model: SpacetimeSceneModel,
  state: SpacetimeDiscState,
  width: number,
  height: number,
): DiscProjectionSnapshot {
  const cx = width * 0.5;
  const cy = height * 0.5;
  const R = Math.min(width, height) * 0.42;
  const sigma = Math.max(0.003, state.windowHalfSpan * 1.12);

  const hasMultiConduit = model.conduits.length > 1;
  const isMultiWorld = Boolean(model.isMultiWorld && hasMultiConduit);
  const effectiveFocus = hasMultiConduit ? resolveEffectiveFocusId(model, state) : state.focusedConduitId;
  const activeConduit = hasMultiConduit ? activeConduitAtU(model, state.sliceU, effectiveFocus) : null;
  const isTemporalActive = Boolean(activeConduit && (activeConduit.kind === 'ghost' || activeConduit.kind === 'trial'));
  const conduitById = hasMultiConduit ? new Map(model.conduits.map((c) => [c.id, c])) : null;
  const mergeConduitByWorld = isMultiWorld
    ? new Map(model.conduits.filter((c) => c.kind === 'branch' && c.worldKey && c.mergeTo).map((c) => [c.worldKey!, c]))
    : null;
  const eventByIdMap = hasMultiConduit ? new Map(model.events.map((e) => [e.id, e])) : null;
  const isCrossEventForConduit = (ev: SpacetimeEventNode, conduit: { id: string; worldKey?: string }): boolean => {
    if (!ev.isCrossWorld) return false;
    const links = model.portalLinks || [];
    for (const p of links) {
      const touches = p.fromConduitId === conduit.id || p.toConduitId === conduit.id;
      if (!touches) continue;
      if (p.eventId && p.eventId === ev.id) return true;
      if (p.omenU !== undefined && Math.abs(ev.u - p.omenU) <= 1e-4 && ev.id.includes('omen')) return true;
    }
    return false;
  };

  // 1. Gather nearby events with Gaussian fade; enforce Top-N guardrail & M26/M28 strict conduit isolation
  const rawEvents: Array<{ ev: SpacetimeEventNode; du: number; focus: number }> = [];
  for (const ev of model.events) {
    if (hasMultiConduit) {
      if (!isEventInActiveConduit(ev, model, state.sliceU, state.focusedConduitId, state.worldFilter)) {
        continue;
      }
      if (isMultiWorld && !isTemporalActive && state.worldFilter !== 'cross' && activeConduit) {
        if (activeConduit.mergeTo && state.sliceU < activeConduit.mergeTo.atU) {
          // Strict pre-merge 2D cross-section barrier: never bleed events at/after mergeU
          // or unrelated foreign-world cross events into the isolated pre-merge disc.
          if (ev.u >= activeConduit.mergeTo.atU) {
            continue;
          }
          if (ev.conduitId !== activeConduit.id && !isCrossEventForConduit(ev, activeConduit)) {
            continue;
          }
        } else if (
          activeConduit.id === 'main'
          && ev.worldKey
          && ev.worldKey !== activeConduit.worldKey
          && !ev.isCrossWorld
        ) {
          const ownMerge = mergeConduitByWorld?.get(ev.worldKey);
          if (ownMerge?.mergeTo && state.sliceU < ownMerge.mergeTo.atU) {
            continue;
          }
        }
      }
    }
    const du = ev.u - state.sliceU;
    const focus = Math.exp(-0.5 * Math.pow(Math.abs(du) / sigma, 2));
    if (focus < 0.08) continue;
    rawEvents.push({ ev, du, focus });
  }
  rawEvents.sort((a, b) => b.focus - a.focus || (a.ev.id < b.ev.id ? -1 : 1));
  const overflowEvents = Math.max(0, rawEvents.length - DISC_MAX_EVENTS);
  const keptEvents = rawEvents.slice(0, DISC_MAX_EVENTS);

  // Draw order: lowest focus first -> peak event last (on top)
  keptEvents.sort((a, b) => a.focus - b.focus);
  const peak = keptEvents.length ? keptEvents[keptEvents.length - 1] : null;
  const visibleEvents: DiscVisibleEvent[] = keptEvents.map((item) => {
    const isPrimary = item === peak;
    const sharp = Math.pow(item.focus, 3.2);
    // Strict luminance hierarchy: non-focal events drop 80% brightness to eliminate blinding white dots
    const lum = isPrimary ? sharp : sharp * 0.20;
    const isPeak = isPrimary && item.focus > 0.64;
    const pullOut = 1 - item.focus;
    const driftX = (item.du / Math.max(sigma * 2.0, 0.024)) * R * 0.66;
    const driftY = Math.sin(item.ev.angle || 0) * (R * 0.14 + pullOut * R * 0.28);
    return {
      ev: item.ev,
      du: item.du,
      focus: item.focus,
      lum,
      isPeak,
      x: cx + driftX,
      y: cy + driftY,
    };
  });

  const visibleEventIds = new Set(visibleEvents.map((v) => v.ev.id));

  // 2. Smoothly interpolate resident entities across sliceU (zero flicker/teleport, zero cross-world bleed)
  const fadeMargin = Math.max(0.075, state.windowHalfSpan * 0.85);
  const candidates: DiscInterpolatedEntity[] = [];
  for (const ent of model.entities) {
    if (hasMultiConduit && !isEntityInActiveConduit(ent, model, state.sliceU, state.focusedConduitId, state.worldFilter)) {
      continue;
    }
    const stages = !hasMultiConduit
      ? ent.stages
      : isTemporalActive && activeConduit
        ? ent.stages.filter((s) => s.conduitId === activeConduit.id)
        : ent.stages.filter((s) => {
            const srcConduit = conduitById?.get(s.conduitId);
            if (srcConduit && (srcConduit.kind === 'ghost' || srcConduit.kind === 'trial')) return false;
            if (state.worldFilter === 'cross') {
              const ev = eventByIdMap?.get(s.eventId);
              return Boolean(ev?.isCrossWorld);
            }
            if (!activeConduit) return true;
            if (s.conduitId === activeConduit.id) return true;
            if (activeConduit.mergeTo && state.sliceU < activeConduit.mergeTo.atU) {
              if (s.u >= activeConduit.mergeTo.atU) return false;
              const ev = eventByIdMap?.get(s.eventId);
              return Boolean(ev && isCrossEventForConduit(ev, activeConduit));
            }
            if (activeConduit.id === 'main') {
              if (srcConduit?.kind === 'branch' && srcConduit.mergeTo && srcConduit.mergeTo.conduitId === 'main' && state.sliceU >= srcConduit.mergeTo.atU) {
                return true;
              }
              const ev = eventByIdMap?.get(s.eventId);
              return Boolean(
                ev?.isCrossWorld
                && isEventInActiveConduit(ev, model, state.sliceU, state.focusedConduitId, state.worldFilter),
              );
            }
            if (activeConduit.forkFrom) {
              if (s.conduitId === activeConduit.forkFrom.conduitId && s.u <= activeConduit.forkFrom.atU) return true;
              const pre = activeConduit.worldKey ? mergeConduitByWorld?.get(activeConduit.worldKey) : undefined;
              if (pre && s.conduitId === pre.id) return true;
            }
            const ev = eventByIdMap?.get(s.eventId);
            return Boolean(
              ev?.isCrossWorld
              && isEventInActiveConduit(ev, model, state.sliceU, state.focusedConduitId, state.worldFilter),
            );
          });
    if (!stages.length) continue;

    const firstU = stages[0].u;
    const lastU = stages[stages.length - 1].u;
    let presence = 1.0;
    if (state.sliceU < firstU) {
      presence = smoothstep(1 - (firstU - state.sliceU) / fadeMargin);
    } else if (state.sliceU > lastU + 0.04) {
      presence = Math.max(0, 1 - (state.sliceU - lastU - 0.04) / (fadeMargin * 2.2));
    }
    const isSelected = state.selectedEntityId === ent.entityId;
    if (!isSelected && presence < 0.05) continue;
    if (isSelected && presence < 0.35) presence = 0.35;

    let prev = stages[0];
    let next = stages[stages.length - 1];
    let activeIdx = 0;
    let nearestDist = Infinity;
    let touchesVisible = false;
    for (let i = 0; i < stages.length; i++) {
      const s = stages[i];
      const d = Math.abs(s.u - state.sliceU);
      if (d < nearestDist) nearestDist = d;
      if (visibleEventIds.has(s.eventId)) touchesVisible = true;
      if (s.u <= state.sliceU) {
        prev = s;
        activeIdx = i;
      }
      if (s.u >= state.sliceU && next === stages[stages.length - 1] && i > 0) {
        next = s;
      }
    }
    // Refine exact bracketing next stage
    next = prev;
    for (let i = activeIdx; i < stages.length; i++) {
      if (stages[i].u >= state.sliceU) {
        next = stages[i];
        break;
      }
    }
    const span = Math.max(1e-4, next.u - prev.u);
    const frac = prev === next ? 0 : smoothstep((state.sliceU - prev.u) / span);

    const driftPrev = Math.sin(prev.angle * 1.1) * 0.14;
    const driftNext = Math.sin(next.angle * 1.1) * 0.14;
    const angle = ent.baseAngle + driftPrev + (driftNext - driftPrev) * frac;
    const rad = ent.baseRad + ((prev.rad + (next.rad - prev.rad) * frac) - 0.58) * 0.18;
    const wPrev = prev.scaleWeight ?? 26;
    const wNext = next.scaleWeight ?? wPrev;
    const smoothWeight = wPrev + (wNext - wPrev) * frac;

    const nearBoost = Math.exp(-0.5 * Math.pow(nearestDist / Math.max(0.06, sigma * 1.25), 2));
    const relevance = (isSelected ? 100 : 0) + (touchesVisible ? 10 : 0) + nearBoost * 5 + Math.min(2, stages.length * 0.1);
    if (!isSelected && !touchesVisible && nearBoost < 0.08) continue;

    const realStageIdx = hasMultiConduit ? Math.max(0, ent.stages.indexOf(prev)) : activeIdx;
    candidates.push({
      ent,
      stageIdx: realStageIdx,
      stage: prev,
      angle,
      rad,
      presence,
      smoothWeight,
      relevance,
    });
  }

  candidates.sort((a, b) => b.relevance - a.relevance || (a.ent.entityId < b.ent.entityId ? -1 : 1));
  const overflowEntities = Math.max(0, candidates.length - DISC_MAX_ENTITIES);
  const keptEntities = candidates.slice(0, DISC_MAX_ENTITIES).map((item) => ({
    ...item,
    x: cx + Math.cos(item.angle) * R * item.rad,
    y: cy + Math.sin(item.angle) * R * item.rad,
  }));

  return {
    visibleEvents,
    overflowEvents,
    activeEntities: keptEntities,
    overflowEntities,
  };
}

/** Mount interactive 2D optical cross-section disc on a canvas element. */
export function mountSpacetimeDisc(
  canvas: HTMLCanvasElement,
  initialModel: SpacetimeSceneModel,
  initialState: SpacetimeDiscState,
  callbacks: SpacetimeDiscCallbacks,
): SpacetimeDiscController {
  let model = initialModel;
  let state: SpacetimeDiscState = { ...initialState };
  let hits: DiscHitItem[] = [];
  let lastProj: DiscProjectionSnapshot = { visibleEvents: [], overflowEvents: 0, activeEntities: [], overflowEntities: 0 };
  let destroyed = false;

  const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;

  const measure = () => {
    const parent = canvas.parentElement;
    const rect = parent?.getBoundingClientRect?.() ?? canvas.getBoundingClientRect?.();
    const w = Math.max(120, Math.floor(rect?.width || canvas.clientWidth || 260));
    const h = Math.max(120, Math.floor(rect?.height || canvas.clientHeight || 240));
    const dpr = Math.min(typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    return { w, h, dpr };
  };

  const renderNow = () => {
    if (destroyed) return;
    const { w: W, h: H, dpr } = measure();
    const proj = computeDiscProjection(model, state, W, H);
    lastProj = proj;
    hits = [];

    if (!ctx) return;
    const isLight = state.canvasTheme === 'daylight';

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Background radial observatory gradient
    const bg = ctx.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, Math.max(W, H) * 0.72);
    if (isLight) {
      bg.addColorStop(0, '#eef5ff');
      bg.addColorStop(1, '#dce7f7');
    } else {
      bg.addColorStop(0, '#0a2042');
      bg.addColorStop(1, '#040b1a');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const cx = W / 2;
    const cy = H / 2;
    const R = Math.min(W, H) * 0.42;

    const hasMultiConduit = model.conduits.length > 1;
    const activeConduit = hasMultiConduit ? activeConduitAtU(model, state.sliceU, resolveEffectiveFocusId(model, state)) : null;
    const isTemporalActive = Boolean(activeConduit && (activeConduit.kind === 'ghost' || activeConduit.kind === 'trial'));
    const tintByConduit = Boolean(hasMultiConduit && activeConduit && (model.isMultiWorld || isTemporalActive));
    const worldRingRgb = tintByConduit && activeConduit?.colorHex ? hexToRgbString(activeConduit.colorHex) : null;

    // Outer dashed arrival/departure ring + inner sharp focus ring + subtle crosshair
    // (In multi-world mode, tint the contour ring with the active conduit's world color; single-world keeps classic blue.)
    ctx.strokeStyle = worldRingRgb
      ? `rgba(${worldRingRgb}, ${isLight ? '0.24' : '0.20'})`
      : (isLight ? 'rgba(37, 99, 235, 0.22)' : 'rgba(56, 189, 248, 0.16)');
    ctx.setLineDash([3, 4]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = worldRingRgb
      ? `rgba(${worldRingRgb}, ${isLight ? '0.58' : '0.62'})`
      : (isLight ? 'rgba(37, 99, 235, 0.45)' : 'rgba(56, 189, 248, 0.50)');
    ctx.lineWidth = worldRingRgb ? 1.6 : 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.70, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = worldRingRgb
      ? `rgba(${worldRingRgb}, 0.14)`
      : (isLight ? 'rgba(37, 99, 235, 0.12)' : 'rgba(56, 189, 248, 0.12)');
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - R * 0.70, cy);
    ctx.lineTo(cx + R * 0.70, cy);
    ctx.moveTo(cx, cy - R * 0.70);
    ctx.lineTo(cx, cy + R * 0.70);
    ctx.stroke();

    const evById = new Map(proj.visibleEvents.map((v) => [v.ev.id, v]));

    // 1. Participation lines (only for focal/near events; non-peak lines ultra-subtle & dashed)
    for (const item of proj.activeEntities) {
      const selected = state.selectedEntityId === item.ent.entityId;
      for (const st of item.ent.stages) {
        const evVis = evById.get(st.eventId);
        if (!evVis || evVis.lum < 0.06) continue;
        const alpha = evVis.lum * item.presence * (selected ? 0.75 : 0.42);
        ctx.save();
        ctx.strokeStyle = selected
          ? item.ent.colorHex
          : (isLight ? `rgba(30, 64, 175, ${alpha.toFixed(3)})` : `rgba(186, 230, 253, ${alpha.toFixed(3)})`);
        ctx.globalAlpha = selected ? alpha : 1;
        ctx.lineWidth = selected ? 1.5 : 0.8 + evVis.lum * 0.6;
        if (!evVis.isPeak) ctx.setLineDash([2, 4]);
        ctx.beginPath();
        ctx.moveTo(evVis.x, evVis.y);
        ctx.lineTo(item.x, item.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 2. Smooth fade-in / fade-out events with unified semantic colors & strict luminance hierarchy
    const fogMaskedLabel = t('st3d_temporalFogMaskedTitle');
    for (const v of proj.visibleEvents) {
      const lum = v.lum;
      const isFogVeiled = Boolean(v.ev.fogSkipped && !v.ev.fogUnlocked && v.ev.masked);
      const isHard = !v.ev.masked && v.ev.lane === 'HARD';
      const rgb = isFogVeiled
        ? (isLight ? '148, 163, 184' : '125, 138, 158')
        : v.ev.masked
          ? (isLight ? '148, 163, 184' : '100, 116, 139')
          : isHard
            ? (isLight ? '217, 119, 6' : '245, 158, 11')
            : (isLight ? '2, 132, 199' : '56, 189, 248');

      if (lum > 0.04) {
        const glowR = isFogVeiled
          ? (v.isPeak ? (8 + lum * 6) : (4 + lum * 4))
          : (v.isPeak ? (10 + lum * 10) : (5 + lum * 5));
        const gr = ctx.createRadialGradient(v.x, v.y, 0.5, v.x, v.y, glowR);
        gr.addColorStop(
          0,
          isFogVeiled
            ? `rgba(${rgb}, ${(lum * 0.34).toFixed(3)})`
            : v.isPeak
              ? (isLight ? `rgba(37, 99, 235, ${(lum * 0.60).toFixed(3)})` : `rgba(240, 249, 255, ${(lum * 0.72).toFixed(3)})`)
              : `rgba(${rgb}, ${(lum * 0.42).toFixed(3)})`,
        );
        gr.addColorStop(0.48, `rgba(${rgb}, ${(lum * (isFogVeiled ? 0.22 : 0.34)).toFixed(3)})`);
        gr.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(v.x, v.y, glowR, 0, Math.PI * 2);
        ctx.fill();
      }

      if (v.isPeak) {
        if (isFogVeiled) {
          ctx.save();
          ctx.strokeStyle = `rgba(${rgb}, ${(0.45 + lum * 0.35).toFixed(3)})`;
          ctx.setLineDash([2, 3]);
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(v.x, v.y, 6.5 + lum * 2.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else {
          const arm = 7.5 + lum * 4;
          ctx.strokeStyle = isLight ? `rgba(30, 64, 175, ${(lum * 0.78).toFixed(3)})` : `rgba(224, 242, 254, ${(lum * 0.78).toFixed(3)})`;
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.moveTo(v.x - arm, v.y);
          ctx.lineTo(v.x + arm, v.y);
          ctx.moveTo(v.x, v.y - arm);
          ctx.lineTo(v.x, v.y + arm);
          ctx.stroke();
        }
      }

      const dotAlpha = isFogVeiled
        ? (v.isPeak ? (0.42 + lum * 0.36) : Math.max(0.16, Math.min(0.32, v.focus * 0.34)))
        : (v.isPeak ? (0.48 + lum * 0.52) : Math.max(0.16, Math.min(0.36, v.focus * 0.38)));
      ctx.fillStyle = v.isPeak && !isFogVeiled
        ? (isLight ? `rgba(29, 78, 216, ${dotAlpha.toFixed(3)})` : `rgba(255, 255, 255, ${dotAlpha.toFixed(3)})`)
        : `rgba(${rgb}, ${dotAlpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(v.x, v.y, v.isPeak ? (isFogVeiled ? (2.8 + lum * 1.0) : (3.0 + lum * 1.4)) : (2.0 + v.focus * 0.8), 0, Math.PI * 2);
      ctx.fill();

      if (v.isPeak) {
        const labelAlpha = Math.min(1, (v.focus - 0.60) * 2.8);
        const rawTitle = isFogVeiled ? fogMaskedLabel : v.ev.title;
        const title = isFogVeiled ? rawTitle : (rawTitle.length > 14 ? `${rawTitle.slice(0, 13)}…` : rawTitle);
        const txt = isFogVeiled ? `☁ ${title}` : `✦ ${title}`;
        ctx.save();
        ctx.font = '12px system-ui, -apple-system, sans-serif';
        const tw = ctx.measureText(txt).width + 10;
        const bx = Math.max(4, Math.min(W - tw - 4, v.x - tw / 2));
        const by = Math.max(4, Math.min(H - 22, v.y + 11));
        ctx.fillStyle = isLight ? `rgba(255, 255, 255, ${(0.88 * labelAlpha).toFixed(3)})` : `rgba(3, 12, 30, ${(0.84 * labelAlpha).toFixed(3)})`;
        ctx.beginPath();
        drawRoundedRect(ctx, bx, by, tw, 18, 5);
        ctx.fill();
        ctx.fillStyle = isFogVeiled
          ? (isLight ? `rgba(71, 85, 105, ${labelAlpha.toFixed(3)})` : `rgba(203, 213, 225, ${labelAlpha.toFixed(3)})`)
          : (isLight ? `rgba(15, 23, 42, ${labelAlpha.toFixed(3)})` : `rgba(240, 249, 255, ${labelAlpha.toFixed(3)})`);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(txt, bx + tw / 2, by + 9.5);
        ctx.restore();
      }

      const displayTitle = isFogVeiled ? fogMaskedLabel : v.ev.title;
      hits.push({
        kind: 'event',
        id: v.ev.id,
        title: `${v.isPeak ? (isFogVeiled ? '☁ 当前' : '✦ 当前') : v.du < 0 ? '◀ 前因' : '后续 ▶'} · ${displayTitle}`,
        subtitle: `${v.ev.short}（点击跳切）`,
        x: v.x,
        y: v.y,
        r: 12 + lum * 5,
        ev: v.ev,
      });
    }

    // 3. Smoothly interpolated resident entities with outward radial AABB-deconflicted labels
    const placedLabels: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    const hasOverflow = proj.overflowEvents > 0 || proj.overflowEntities > 0;
    if (hasOverflow) {
      placedLabels.push({ x1: Math.max(4, W - 210), y1: H - 25, x2: W - 2, y2: H - 2 });
    }
    ctx.font = '11.5px system-ui, -apple-system, sans-serif';

    for (const item of proj.activeEntities) {
      const { ent, stageIdx, stage, x, y, angle, presence, smoothWeight } = item;
      const selected = state.selectedEntityId === ent.entityId;
      const r = ent.kind === 'organization' ? (5.0 + (smoothWeight / 100) * 5.6) : 5.8;

      const baseFill = ent.kind === 'organization' ? ST3D_COLOR_ORG : ST3D_COLOR_PERSON;
      const activeFill = ent.kind === 'organization' ? ST3D_COLOR_ORG_ACTIVE : ST3D_COLOR_PERSON_ACTIVE;
      ctx.save();
      ctx.globalAlpha = presence;
      if (selected) {
        ctx.shadowColor = activeFill;
        ctx.shadowBlur = 14;
      }
      ctx.fillStyle = selected ? activeFill : baseFill;
      ctx.beginPath();
      if (ent.kind === 'organization') {
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          if (k === 0) ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
          else ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        }
        ctx.closePath();
      } else {
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
      ctx.fill();
      if (selected) {
        ctx.strokeStyle = isLight ? '#0f172a' : '#ffffff';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
      ctx.shadowBlur = 0;

      // Outward radial pill label with AABB anti-overlap
      const tierSuffix = ent.kind === 'organization' && stage.tier ? ` · ${orgScaleTierLabel(stage.tier)}` : '';
      const rawName = ent.name.length > 8 ? `${ent.name.slice(0, 7)}…` : ent.name;
      const txt = `${rawName}${tierSuffix}`;
      const tw = ctx.measureText(txt).width + 10;
      const th = 17;
      const outX = x + Math.cos(angle) * (r + 13);
      const outY = y + Math.sin(angle) * (r + 13);
      const bx = Math.max(4, Math.min(W - tw - 4, outX - (Math.cos(angle) < -0.2 ? tw * 0.82 : Math.cos(angle) > 0.2 ? tw * 0.18 : tw * 0.5)));
      const by = Math.max(4, Math.min((hasOverflow ? H - th - 26 : H - th - 4), outY - th / 2));
      const box = { x1: bx, y1: by, x2: bx + tw, y2: by + th };
      const collides = placedLabels.some((p) => !(box.x2 + 3 < p.x1 || box.x1 - 3 > p.x2 || box.y2 + 2 < p.y1 || box.y1 - 2 > p.y2));
      if (selected || !collides) {
        placedLabels.push(box);
        ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.86)' : 'rgba(3, 10, 26, 0.78)';
        ctx.beginPath();
        drawRoundedRect(ctx, bx, by, tw, th, 5);
        ctx.fill();
        ctx.fillStyle = isLight ? '#0f172a' : '#f8fafc';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(txt, bx + tw / 2, by + th / 2 + 0.5);
      }
      ctx.restore();

      hits.push({
        kind: 'entity',
        id: ent.entityId,
        title: ent.name,
        subtitle: ent.kind === 'organization' && stage.tier
          ? `${orgScaleTierLabel(stage.tier)} · 点击高亮全周期`
          : '点击高亮全周期',
        x,
        y,
        r: r + 9,
        entityId: ent.entityId,
        stageIdx,
      });
    }

    // 4. High-density overflow badge (when > 18 events or > 16 entities near slice)
    if (proj.overflowEvents > 0 || proj.overflowEntities > 0) {
      const parts: string[] = [];
      if (proj.overflowEvents > 0) parts.push(`+${proj.overflowEvents} 事件`);
      if (proj.overflowEntities > 0) parts.push(`+${proj.overflowEntities} 要素`);
      const note = `已按焦点精选 · 另 ${parts.join(' / ')}`;
      ctx.save();
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      const nw = ctx.measureText(note).width + 12;
      const nx = W - nw - 6;
      const ny = H - 22;
      ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.88)' : 'rgba(3, 10, 26, 0.82)';
      ctx.beginPath();
      drawRoundedRect(ctx, nx, ny, nw, 17, 5);
      ctx.fill();
      ctx.fillStyle = isLight ? '#334155' : '#94a3b8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(note, nx + nw / 2, ny + 9);
      ctx.restore();
    }

    ctx.restore();
  };

  const hitTest = (clientX: number, clientY: number): DiscHitItem | null => {
    const rect = canvas.getBoundingClientRect();
    const mx = clientX - rect.left;
    const my = clientY - rect.top;
    // Check entities first (drawn on top of lines), then events in reverse draw order
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (Math.hypot(mx - h.x, my - h.y) <= h.r) return h;
    }
    return null;
  };

  const onMove = (e: PointerEvent) => {
    if (destroyed) return;
    const hit = hitTest(e.clientX, e.clientY);
    canvas.style.cursor = hit ? 'pointer' : 'default';
    callbacks.onHover?.(hit);
  };
  const onLeave = () => {
    if (destroyed) return;
    canvas.style.cursor = 'default';
    callbacks.onHover?.(null);
  };
  const onClick = (e: MouseEvent) => {
    if (destroyed) return;
    const hit = hitTest(e.clientX, e.clientY);
    if (!hit) return;
    if (hit.kind === 'event' && hit.ev) callbacks.onSelectEvent(hit.ev);
    else if (hit.kind === 'entity' && hit.entityId) callbacks.onSelectEntity(hit.entityId, hit.stageIdx ?? 0);
  };

  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('click', onClick);

  let ro: ResizeObserver | null = null;
  if (typeof ResizeObserver === 'function' && canvas.parentElement) {
    ro = new ResizeObserver(() => renderNow());
    ro.observe(canvas.parentElement);
  }

  renderNow();

  return {
    updateModel(next) {
      model = next;
      renderNow();
    },
    updateState(patch) {
      state = { ...state, ...patch };
      renderNow();
    },
    renderNow,
    resize: renderNow,
    getLastProjection() {
      return lastProj;
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('click', onClick);
      ro?.disconnect();
      ro = null;
      hits = [];
    },
  };
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  const rr = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}
