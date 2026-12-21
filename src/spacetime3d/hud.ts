// Transparent 2D Canvas HUD overlay for the 3D Spacetime Conduit.
// Projects crisp Chinese titles for focal events, selected entities, and conduit end-cap badges
// with AABB collision rejection and safe margins (never overlaps top/bottom controls).
// Single-world styling is 100% M25-identical; multi-world focal event cards display a compact
// world color dot + world name (or 「跨界」) in the top-right corner without obstructing the scene.
import { PerspectiveCamera, Vector3 } from 'three';
import {
  activeConduitAtU,
  eventFocusScore,
  isEventInActiveConduit,
} from '../core/ui/spacetime-model';
import type {
  Spacetime3DState,
  SpacetimeConduit,
  SpacetimeEventNode,
  SpacetimeRippleArc,
  SpacetimeSceneModel,
} from '../core/ui/spacetime-contract';
import type { SpacetimeSceneObjects } from './geometry';

export interface PlacedBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface HudHitRegion {
  kind: 'loop_anchor' | 'trial_stub';
  id: string;
  title: string;
  subtitle: string;
  u: number;
  tick: number;
  conduitId: string;
  box: PlacedBox;
}

function formatTemporalDayTag(tick: number, model: SpacetimeSceneModel): string {
  if (model.timeAxisKind === 'order') {
    return `第 ${Math.max(1, Math.round(tick) + 1)} 幕`;
  }
  const day = Math.floor((Number.isFinite(tick) ? tick : 0) / 1440);
  return `D${day}`;
}

function formatTemporalLandmarkDate(tick: number | undefined, model: SpacetimeSceneModel): string {
  const safeTick = Number.isFinite(tick) ? tick! : 0;
  if (model.timeAxisKind === 'order') {
    return `第 ${Math.max(1, Math.round(safeTick) + 1)} 幕`;
  }
  const day = Math.floor(safeTick / 1440);
  const orig = model.origin;
  if (orig && Number.isFinite(orig.y) && Number.isFinite(orig.m) && Number.isFinite(orig.d)) {
    const dt = new Date(Date.UTC(orig.y, orig.m - 1, orig.d) + day * 86_400_000);
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return `D${day}`;
}

function resolveEffectiveFocusId(model: SpacetimeSceneModel, state: Spacetime3DState): string | undefined {
  if (state.focusedConduitId) {
    const focused = model.conduits.find((c) => c.id === state.focusedConduitId);
    if (focused && (focused.kind === 'ghost' || focused.kind === 'trial')) {
      return focused.id;
    }
  }
  const wf = state.worldFilter;
  if (wf && wf !== 'all' && wf !== 'cross') {
    const match = model.conduits.find((c) => c.id === wf || c.worldKey === wf);
    if (match) return match.id;
  }
  return state.focusedConduitId;
}

interface WorldBadge {
  color: string;
  label: string;
  isCross?: boolean;
}

interface RippleHudSummary {
  text: string;
  color: string;
}

function formatRippleHudSummary(
  arcs: readonly SpacetimeRippleArc[],
  isLight: boolean,
): RippleHudSummary {
  const liveArcs = arcs.filter((a) => !a.isPreview);
  const allPreview = liveArcs.length === 0;
  const activeSet = allPreview ? arcs : liveArcs;

  const targets: string[] = [];
  const seen = new Set<string>();
  let bestRadiusRank = 0;
  let allLeak = true;
  for (const a of activeSet) {
    const lbl = (a.targetWorldLabel || '').trim();
    if (lbl && !seen.has(lbl)) {
      seen.add(lbl);
      targets.push(lbl);
    }
    const rank = a.radius === 'global' ? 2 : a.radius === 'regional' ? 1 : 0;
    if (rank > bestRadiusRank) bestRadiusRank = rank;
    if (a.linkKind !== 'high_tier_leak') allLeak = false;
  }
  const targetText = targets.length === 0
    ? `${activeSet.length} 界`
    : targets.length === 1
      ? trunc(targets[0], 8)
      : `${trunc(targets[0], 6)}等 ${targets.length} 界`;
  const radiusText = bestRadiusRank >= 2
    ? '全境巨变'
    : bestRadiusRank === 1
      ? '区域震荡'
      : '局部波及';
  if (allPreview) {
    return {
      text: trunc(`⚡ 预计跨界波及：${targetText}（剧透预览）`, 30),
      color: isLight ? '#6d28d9' : '#c4b5fd',
    };
  }
  const color = allLeak
    ? (isLight ? '#7e22ce' : '#d8b4fe')
    : bestRadiusRank >= 2
      ? (isLight ? '#b45309' : '#fde68a')
      : bestRadiusRank === 1
        ? (isLight ? '#0e7490' : '#67e8f9')
        : (isLight ? '#0369a1' : '#7dd3fc');
  return {
    text: trunc(`⚡ 跨界波及：${targetText} · ${radiusText}`, 26),
    color,
  };
}

const _v = new Vector3();
const _vEnd = new Vector3();

function trunc(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function overlaps(boxes: PlacedBox[], b: PlacedBox): boolean {
  for (const o of boxes) {
    if (!(b.x1 < o.x0 || b.x0 > o.x1 || b.y1 < o.y0 || b.y0 > o.y1)) return true;
  }
  return false;
}

function resolveWorldBadge(
  ev: SpacetimeEventNode,
  model: SpacetimeSceneModel,
  isLight: boolean,
): WorldBadge | undefined {
  if (!model.isMultiWorld || model.conduits.length <= 1) return undefined;
  if (ev.isCrossWorld) {
    return {
      color: isLight ? '#d97706' : '#fbbf24',
      label: '跨界',
      isCross: true,
    };
  }
  let conduit: SpacetimeConduit | undefined;
  if (ev.worldKey) {
    conduit = model.conduits.find((c) => c.worldKey === ev.worldKey && !c.forkFrom)
      ?? model.conduits.find((c) => c.worldKey === ev.worldKey);
  }
  if (!conduit) {
    conduit = model.conduits.find((c) => c.id === ev.conduitId) ?? model.conduits[0];
  }
  if (!conduit) return undefined;
  return {
    color: conduit.colorHex || (isLight ? '#0284c7' : '#38bdf8'),
    label: trunc(conduit.label || conduit.id, 8),
  };
}

export class SpacetimeHudOverlay {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private width = 1;
  private height = 1;
  private lastPlacedBoxes: PlacedBox[] = [];
  private lastPlacedLabels: Array<{ text: string; box: PlacedBox }> = [];
  private hitRegions: HudHitRegion[] = [];

  constructor(container: HTMLElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'st3d-hud-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
  }

  getPlacedBoxes(): readonly PlacedBox[] {
    return this.lastPlacedBoxes;
  }

  getPlacedLabels(): ReadonlyArray<{ text: string; box: PlacedBox }> {
    return this.lastPlacedLabels;
  }

  getInteractiveRegions(): readonly HudHitRegion[] {
    return this.hitRegions;
  }

  /** Hit-test clickable HUD badges (e.g., collapsed save-anchor expand badge & trial-stub tip pills). */
  pickAt(px: number, py: number): HudHitRegion | null {
    const pad = 3;
    for (let i = 0; i < this.hitRegions.length; i++) {
      const r = this.hitRegions[i];
      if (px >= r.box.x0 - pad && px <= r.box.x1 + pad && py >= r.box.y0 - pad && py <= r.box.y1 + pad) {
        return r;
      }
    }
    return null;
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    if (this.ctx) {
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  render(
    camera: PerspectiveCamera,
    model: SpacetimeSceneModel,
    objects: SpacetimeSceneObjects,
    state: Spacetime3DState,
    axialBlend: number,
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const W = this.width;
    const H = this.height;
    ctx.clearRect(0, 0, W, H);
    this.lastPlacedBoxes = [];
    this.lastPlacedLabels = [];
    this.hitRegions = [];

    const isLight = state.canvasTheme === 'daylight';
    const isMulti = Boolean(model.isMultiWorld && model.conduits.length > 1);
    const hasMultiConduit = isMulti || model.conduits.length > 1;
    const focusId = resolveEffectiveFocusId(model, state);
    const safeTop = 44;
    const safeBottom = H - 58;
    const safeLeft = 14;
    const safeRight = W - 14;
    if (safeBottom <= safeTop + 20 || safeRight <= safeLeft + 40) return;

    const placed: PlacedBox[] = [];
    const drawPill = (
      sx: number,
      sy: number,
      text: string,
      opts: {
        accent: string;
        alpha: number;
        bold?: boolean;
        offsetY?: number;
        altOffsetY?: number;
        isFocal?: boolean;
        worldBadge?: WorldBadge;
        rippleSummary?: RippleHudSummary;
        clickable?: boolean;
      },
    ): PlacedBox | null => {
      if (opts.alpha <= 0.08) return null;
      const titleFont = `${opts.bold ? '600' : '500'} 11.5px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif`;
      const badgeFont = '600 9.5px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
      const rippleFont = '500 10px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
      ctx.font = titleFont;
      const tw = ctx.measureText(text).width;

      const wb = opts.worldBadge;
      let badgeW = 0;
      if (wb) {
        ctx.font = badgeFont;
        badgeW = ctx.measureText(wb.label).width + 10; // dot (6px) + gap (4px)
      }

      const rs = opts.rippleSummary;
      const maxPillW = Math.max(120, Math.min(280, safeRight - safeLeft));
      let rippleText = rs?.text ?? '';
      let rippleW = 0;
      if (rs) {
        ctx.font = rippleFont;
        const maxRippleW = Math.max(80, maxPillW - 16);
        rippleW = ctx.measureText(rippleText).width;
        while (rippleW > maxRippleW && rippleText.length > 6) {
          rippleText = `${rippleText.slice(0, -2)}…`;
          rippleW = ctx.measureText(rippleText).width;
        }
      }

      const basePw = wb ? Math.max(tw + 16, badgeW + 18) : (tw + 16);
      const pw = rs ? Math.min(maxPillW, Math.max(basePw, rippleW + 16)) : basePw;
      const ph = rs ? (wb ? 48 : 38) : (wb ? 32 : 22);
      const padX = opts.isFocal ? 12 : 8;
      const padY = opts.isFocal ? 12 : 8;

      const tryOffsets = opts.altOffsetY !== undefined
        ? [opts.offsetY ?? -26, opts.altOffsetY]
        : [opts.offsetY ?? -26];

      let bx = 0;
      let by = 0;
      let chosenBox: PlacedBox | null = null;
      let actualRect: PlacedBox | null = null;

      for (const offY of tryOffsets) {
        const candX = Math.max(safeLeft, Math.min(safeRight - pw, sx - pw * 0.5));
        const candY = Math.max(safeTop, Math.min(safeBottom - ph, sy + offY));
        const padded: PlacedBox = {
          x0: candX - padX,
          y0: candY - padY,
          x1: candX + pw + padX,
          y1: candY + ph + padY,
        };
        if (!overlaps(placed, padded)) {
          bx = candX;
          by = candY;
          chosenBox = padded;
          actualRect = { x0: candX, y0: candY, x1: candX + pw, y1: candY + ph };
          break;
        }
      }
      if (!chosenBox || !actualRect) return null;
      placed.push(chosenBox);
      this.lastPlacedBoxes.push(actualRect);
      this.lastPlacedLabels.push({ text, box: actualRect });

      ctx.save();
      ctx.globalAlpha = opts.alpha;
      ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.88)' : 'rgba(11, 18, 34, 0.84)';
      ctx.strokeStyle = opts.accent;
      ctx.lineWidth = opts.clickable ? 1.35 : 1;
      ctx.beginPath();
      const r = 6;
      ctx.moveTo(bx + r, by);
      ctx.arcTo(bx + pw, by, bx + pw, by + ph, r);
      ctx.arcTo(bx + pw, by + ph, bx, by + ph, r);
      ctx.arcTo(bx, by + ph, bx, by, r);
      ctx.arcTo(bx, by, bx + pw, by, r);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (wb) {
        // Top-right compact world color dot + world name (or 「跨界」)
        const rightEdge = bx + pw - 7;
        const topRowY = by + 8;
        ctx.font = badgeFont;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = wb.isCross
          ? (isLight ? '#b45309' : '#fde68a')
          : (isLight ? '#334155' : '#cbd5e1');
        const labelW = ctx.measureText(wb.label).width;
        ctx.fillText(wb.label, rightEdge, topRowY);

        ctx.beginPath();
        ctx.arc(rightEdge - labelW - 5.5, topRowY - 0.3, 2.7, 0, Math.PI * 2);
        ctx.fillStyle = wb.color;
        ctx.fill();

        // Main event title neatly aligned on the middle/lower row
        ctx.font = titleFont;
        ctx.fillStyle = isLight ? '#0f172a' : '#f1f5f9';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, bx + 8, by + 22);
      } else {
        ctx.font = titleFont;
        ctx.fillStyle = isLight ? '#0f172a' : '#f1f5f9';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, bx + 8, rs ? (by + 11.5) : (by + ph * 0.5 + 0.5));
      }

      if (rs) {
        const divY = wb ? (by + 31) : (by + 21);
        ctx.strokeStyle = isLight ? 'rgba(100, 116, 139, 0.24)' : 'rgba(148, 163, 184, 0.22)';
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.moveTo(bx + 7, divY);
        ctx.lineTo(bx + pw - 7, divY);
        ctx.stroke();

        ctx.font = rippleFont;
        ctx.fillStyle = rs.color;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(rippleText, bx + 8, wb ? (by + 39.5) : (by + 29.5));
      }
      ctx.restore();
      return actualRect;
    };

    const project = (worldPos: Vector3): { x: number; y: number } | null => {
      worldPos.project(camera);
      if (worldPos.z < -1 || worldPos.z > 1) return null;
      return {
        x: (worldPos.x * 0.5 + 0.5) * W,
        y: (-worldPos.y * 0.5 + 0.5) * H,
      };
    };

    // 1. Selected entity primary stage label (highest priority; alien entities already gated by objects in axial mode)
    const selInfo = objects.getSelectedEntityPrimaryPos(state, _v);
    if (selInfo) {
      const p = project(_v);
      if (p) {
        drawPill(p.x, p.y, `✦ ${trunc(selInfo.name, 14)} · ${trunc(selInfo.when, 12)}`, {
          accent: selInfo.colorHex,
          alpha: 0.96,
          bold: true,
          offsetY: -30,
        });
      }
    }

    const m28HudAlpha = Math.max(0, 1 - axialBlend * 1.55);

    // 1b. M28 Selected trial stub death-tip focal badge (highest temporal priority)
    if (state.selectedTrialStubId && model.trialStubs?.length && m28HudAlpha > 0.12) {
      const selStub = model.trialStubs.find((s) => s.id === state.selectedTrialStubId);
      if (selStub && objects.getTrialStubTipPosition(selStub.id, _v)) {
        const p = project(_v);
        if (p) {
          const dayTag = formatTemporalDayTag(selStub.endTick, model);
          const rect = drawPill(p.x, p.y, `#${selStub.attemptNo} 阵亡于 ${dayTag} ✕（瞬回锚点）`, {
            accent: selStub.colorHex || '#fb7185',
            alpha: Math.min(0.98, m28HudAlpha * 1.15),
            bold: true,
            isFocal: true,
            offsetY: -28,
            altOffsetY: 16,
            clickable: true,
          });
          if (rect) {
            this.hitRegions.push({
              kind: 'trial_stub',
              id: selStub.id,
              title: selStub.label || `第 ${selStub.attemptNo} 周目`,
              subtitle: selStub.cause || '止步点 ✕ → 瞬回安全锚点',
              u: selStub.endU,
              tick: selStub.endTick,
              conduitId: selStub.conduitId,
              box: rect,
            });
          }
        }
      }
    }

    // 1c. M28 Save-anchor collapse/expand clickable badge (collapsed: "★ 安全锚点 · ×N 次回归（点此展开）")
    if (model.saveAnchors?.length && m28HudAlpha > 0.14) {
      const expanded = objects.isTrialStubsExpanded(state);
      const anchorAccent = isLight ? '#d97706' : '#fbbf24';
      const maxAnchors = W < 540 ? 1 : 2;
      let anchorsShown = 0;
      for (const anchor of model.saveAnchors) {
        if (anchorsShown >= maxAnchors) break;
        if (!objects.getSaveAnchorPosition(anchor.id, _v)) continue;
        const p = project(_v);
        if (!p) continue;
        const matchingStubCount = model.trialStubs
          ? model.trialStubs.filter((s) => s.anchorId === anchor.id).length
          : 0;
        const loopCount = Math.max(anchor.loopCount || 0, matchingStubCount, model.saveAnchors.length === 1 ? (model.trialStubs?.length ?? 0) : 0);
        if (!expanded && loopCount > 0) {
          const rect = drawPill(p.x, p.y, `★ 安全锚点 · ×${loopCount} 次回归（点此展开）`, {
            accent: anchorAccent,
            alpha: m28HudAlpha * 0.96,
            bold: true,
            offsetY: 20,
            altOffsetY: -30,
            clickable: true,
          });
          if (rect) {
            anchorsShown++;
            this.hitRegions.push({
              kind: 'loop_anchor',
              id: anchor.id,
              title: `★ ${anchor.label || '安全存档锚点'}`,
              subtitle: `已试错 ${loopCount} 次 · 点击展开试错残枝`,
              u: anchor.u,
              tick: anchor.tick,
              conduitId: anchor.conduitId,
              box: rect,
            });
          }
        } else if (expanded && loopCount > 0 && !state.selectedTrialStubId) {
          const rect = drawPill(p.x, p.y, `★ 安全锚点 · ×${loopCount} 次回归（点此折叠）`, {
            accent: anchorAccent,
            alpha: m28HudAlpha * 0.86,
            offsetY: 22,
            altOffsetY: -30,
            clickable: true,
          });
          if (rect) {
            anchorsShown++;
            this.hitRegions.push({
              kind: 'loop_anchor',
              id: anchor.id,
              title: `★ ${anchor.label || '安全存档锚点'}`,
              subtitle: `已试错 ${loopCount} 次 · 点击折叠试错残枝`,
              u: anchor.u,
              tick: anchor.tick,
              conduitId: anchor.conduitId,
              box: rect,
            });
          }
        } else if (loopCount === 0) {
          const rect = drawPill(p.x, p.y, `★ ${trunc(anchor.label || '安全锚点', 12)}`, {
            accent: anchorAccent,
            alpha: m28HudAlpha * 0.86,
            offsetY: 20,
            altOffsetY: -28,
          });
          if (rect) anchorsShown++;
        }
      }
    }

    // 1d. M28 Ghost rewind start/landing landmarks:
    //     - Ghost branch far tip -> "旧线出发点 · <日期>（已封存）"
    //     - Main timeline fork point -> "★ 新线重启落点 · <日期>"
    if (m28HudAlpha > 0.14 && model.hasTemporalBranches) {
      const ghostRewinds = model.conduits.filter((c) => c.kind === 'ghost' && c.subKind !== 'excursion');
      const maxGhosts = W < 540 ? 1 : 2;
      let ghostsLabeled = 0;
      for (const ghost of ghostRewinds) {
        if (ghostsLabeled >= maxGhosts) break;
        const isGhostFocused = focusId === ghost.id;
        const ghostTipAlpha = m28HudAlpha * (isGhostFocused ? 0.98 : 0.90);
        const landingAlpha = m28HudAlpha * (isGhostFocused ? 0.90 : 0.96);
        const departDate = formatTemporalLandmarkDate(ghost.endTick, model);
        const landDate = formatTemporalLandmarkDate(ghost.anchorTick, model);

        if (objects.getConduitEndCapPosition(ghost.id, _v)) {
          const gp = project(_v);
          if (gp) {
            drawPill(gp.x, gp.y, `旧线出发点 · ${departDate}（已封存）`, {
              accent: isLight ? '#7e22ce' : '#c084fc',
              alpha: ghostTipAlpha,
              bold: true,
              offsetY: -30,
              altOffsetY: 16,
            });
          }
        }
        if (objects.getConduitForkLandingPosition(ghost.id, _v)) {
          const lp = project(_v);
          if (lp) {
            drawPill(lp.x, lp.y, `★ 新线重启落点 · ${landDate}`, {
              accent: isLight ? '#0284c7' : '#38bdf8',
              alpha: landingAlpha,
              bold: true,
              offsetY: 22,
              altOffsetY: -32,
            });
          }
        }
        ghostsLabeled++;
      }
    }

    // 1e. M28.5: Ω blank-fold detour arch & local-speed segment HUD badges (collision-checked)
    if (m28HudAlpha > 0.14) {
      const maxSegBadges = W < 540 ? 2 : 6;
      let segBadgesShown = 0;
      const segEntries: Array<{
        conduitId: string;
        seg: NonNullable<SpacetimeSceneModel['conduits'][number]['timeSegments']>[number];
      }> = [];
      for (const conduit of model.conduits) {
        if (!conduit.timeSegments?.length) continue;
        for (const seg of conduit.timeSegments) {
          segEntries.push({ conduitId: conduit.id, seg });
        }
      }
      // Prioritize Ω arches first, then local-speed segments
      segEntries.sort((a, b) => (a.seg.kind === 'omega' ? 0 : 1) - (b.seg.kind === 'omega' ? 0 : 1));
      for (const item of segEntries) {
        if (segBadgesShown >= maxSegBadges) break;
        const { seg } = item;
        _v.set(seg.apexPos.x, seg.apexPos.y, seg.apexPos.z);
        const p = project(_v);
        if (!p) continue;
        const rect = drawPill(p.x, p.y, seg.label, {
          accent: seg.colorHex || (seg.kind === 'omega' ? '#22d3ee' : '#fb923c'),
          alpha: m28HudAlpha * (seg.kind === 'omega' ? 0.96 : 0.88),
          bold: seg.kind === 'omega',
          offsetY: seg.archDir === 'up' ? -28 : 18,
          altOffsetY: seg.archDir === 'up' ? 18 : -28,
        });
        if (rect) segBadgesShown++;
      }
    }

    // 2. Top focal events near sliceU (max 4; strictly clipped outside windowHalfSpan * 1.15 in axial mode & isolated in multi-world!)
    const clipLimit = state.windowHalfSpan * 1.15;
    const axialOutFactor = axialBlend > 0.001 ? Math.max(0, 1 - axialBlend * 1.35) : 1.0;
    const inAxialIsolation = hasMultiConduit && axialBlend > 0.35;
    const focalCandidates: Array<{ idx: number; focus: number; selected: boolean; outFactor: number; inActive: boolean }> = [];
    for (let i = 0; i < model.events.length; i++) {
      const ev = model.events[i];
      const selected = state.selectedEventId === ev.id;
      const inActive = !hasMultiConduit || isEventInActiveConduit(ev, model, state.sliceU, focusId, state.worldFilter);
      if (hasMultiConduit && !inActive) {
        if (inAxialIsolation) continue;
        if (!selected) continue;
      }
      const outOfRange = Math.abs(ev.u - state.sliceU) > clipLimit;
      if (outOfRange && axialOutFactor <= 0.08) continue;
      const fs = eventFocusScore(ev.u, state.sliceU, state.windowHalfSpan);
      if (!selected && fs < 0.54) continue;
      focalCandidates.push({
        idx: i,
        focus: fs,
        selected,
        outFactor: outOfRange ? axialOutFactor : 1.0,
        inActive,
      });
    }
    focalCandidates.sort(
      (a, b) => Number(b.selected) - Number(a.selected)
        || Number(b.inActive) - Number(a.inActive)
        || b.focus - a.focus,
    );

    const showRipplesHud = isMulti && state.showRipples !== false && Boolean(model.rippleArcs?.length);
    const rippleArcsBySource = showRipplesHud ? new Map<string, SpacetimeRippleArc[]>() : null;
    if (rippleArcsBySource && model.rippleArcs) {
      for (const arc of model.rippleArcs) {
        let list = rippleArcsBySource.get(arc.sourceEventId);
        if (!list) {
          list = [];
          rippleArcsBySource.set(arc.sourceEventId, list);
        }
        list.push(arc);
      }
    }

    let shown = 0;
    let maxLabels = W < 540 ? 1 : 3;
    let focalCenter: { x: number; y: number } | null = null;
    for (const item of focalCandidates) {
      if (shown >= maxLabels) break;
      const ev = model.events[item.idx];
      objects.getEventWorldPosition(item.idx, _v);
      const p = project(_v);
      if (!p) continue;
      const isPrimaryFocal = item.selected || shown === 0;
      // Keep the center around the active focal card completely uncluttered: nearby secondary pills yield cleanly.
      if (!isPrimaryFocal && focalCenter) {
        const dx = Math.abs(p.x - focalCenter.x);
        const dy = Math.abs(p.y - focalCenter.y);
        if (dx < 122 && dy < 76) continue;
      }
      const isFogBlindEvent = Boolean(ev.fogSkipped && !ev.fogUnlocked && !state.spoilers);
      const accent = isFogBlindEvent
        ? (isLight ? '#64748b' : '#94a3b8')
        : ev.masked
          ? '#64748b'
          : ev.lane === 'HARD'
            ? '#f59e0b'
            : '#38bdf8';
      const label = isFogBlindEvent
        ? '［迷雾未打听 · 已入账］'
        : ev.masked
          ? '未来事件已隐藏'
          : trunc(ev.title, 16);
      const baseAlpha = item.selected ? 0.96 : Math.min(0.92, (item.focus - 0.35) * 1.45);
      const worldBadge = isMulti ? resolveWorldBadge(ev, model, isLight) : undefined;
      const outgoingRipples = isPrimaryFocal && !ev.masked && !isFogBlindEvent && rippleArcsBySource
        ? rippleArcsBySource.get(ev.id)
        : undefined;
      const rippleSummary = outgoingRipples?.length
        ? formatRippleHudSummary(outgoingRipples, isLight)
        : undefined;
      const primaryOffsetY = rippleSummary ? (worldBadge ? -56 : -44) : (worldBadge ? -36 : -26);
      const placedRect = drawPill(p.x, p.y, label, {
        accent,
        alpha: baseAlpha * item.outFactor,
        bold: isPrimaryFocal,
        isFocal: isPrimaryFocal,
        offsetY: primaryOffsetY,
        altOffsetY: isPrimaryFocal ? undefined : 18,
        worldBadge,
        rippleSummary,
      });
      if (placedRect) {
        shown++;
        if (isPrimaryFocal) {
          focalCenter = {
            x: (placedRect.x0 + placedRect.x1) * 0.5,
            y: (placedRect.y0 + placedRect.y1) * 0.5,
          };
          if (rippleSummary && W >= 540) {
            maxLabels = 2;
          }
        }
      }
    }

    // 2b. M28 Transit corridor midpoint badges (team wormhole corridor & solo transit arc)
    if (model.transitCorridors?.length && m28HudAlpha > 0.14) {
      let shownCorr = 0;
      const maxCorr = W < 540 ? 1 : 2;
      for (const corr of model.transitCorridors) {
        if (shownCorr >= maxCorr) break;
        if (!objects.getTransitCorridorMidpoint(corr.id, _v)) continue;
        const p = project(_v);
        if (!p) continue;
        const teamCount = Math.max(corr.travelerEntityIds?.length || 0, corr.travelerNames?.length || 0, corr.travelerColors?.length || 0);
        let text: string;
        if (corr.kind === 'future_jump') {
          text = corr.isTeam && teamCount > 1 ? `前向跃迁光廊（${teamCount} 人） ▸` : '前向跃迁光廊 ▸';
        } else if (corr.kind === 'excursion') {
          text = corr.isTeam && teamCount > 1 ? `🌀 团队游历光廊（${teamCount} 人）` : '🌀 过往游历弧';
        } else {
          text = corr.isTeam && teamCount > 1 ? `◀ 团队跃迁光廊（${teamCount} 人）` : '◀ 单人逆流弧';
        }
        const accent = corr.colorHex || (corr.kind === 'future_jump' ? '#f59e0b' : corr.kind === 'excursion' ? '#06b6d4' : '#c084fc');
        const rect = drawPill(p.x, p.y, text, {
          accent,
          alpha: m28HudAlpha * 0.92,
          offsetY: -22,
          altOffsetY: 16,
        });
        if (rect) shownCorr++;
      }
    }

    // 2c. M28 Expanded trial-stub death-tip labels ("#1 D22 ✕")
    if (model.trialStubs?.length && objects.isTrialStubsExpanded(state) && m28HudAlpha > 0.14) {
      const maxStubLabels = W < 540 ? 2 : 5;
      let stubsShown = 0;
      for (const stub of model.trialStubs) {
        if (stubsShown >= maxStubLabels) break;
        if (stub.id === state.selectedTrialStubId) continue;
        if (!objects.getTrialStubTipPosition(stub.id, _v)) continue;
        const p = project(_v);
        if (!p) continue;
        const dayTag = formatTemporalDayTag(stub.endTick, model);
        const rect = drawPill(p.x, p.y, `#${stub.attemptNo} ${dayTag} ✕`, {
          accent: stub.colorHex || '#fb7185',
          alpha: (state.selectedTrialStubId ? 0.45 : 0.90) * m28HudAlpha,
          offsetY: -18,
          altOffsetY: 14,
          clickable: true,
        });
        if (rect) {
          stubsShown++;
          this.hitRegions.push({
            kind: 'trial_stub',
            id: stub.id,
            title: stub.label || `第 ${stub.attemptNo} 周目`,
            subtitle: stub.cause || '止步点 ✕ → 瞬回安全锚点',
            u: stub.endU,
            tick: stub.endTick,
            conduitId: stub.conduitId,
            box: rect,
          });
        }
      }
    }

    // 2d. M28 Future-jump absence fog midpoint hint (blind-play mode only; lifts immediately in god view!)
    if (!state.spoilers && model.fogSegments?.length && m28HudAlpha > 0.14) {
      const fogAccent = isLight ? '#64748b' : '#94a3b8';
      let fogShown = 0;
      const maxFog = W < 540 ? 1 : 2;
      for (const seg of model.fogSegments) {
        if (fogShown >= maxFog) break;
        if (seg.totalEvents > 0 && seg.revealedCount >= seg.totalEvents) continue;
        if (!objects.getFogSegmentMidpoint(seg.id, _v)) continue;
        const p = project(_v);
        if (!p) continue;
        const rect = drawPill(p.x, p.y, '缺席段已完整入账（盲玩迷雾中）', {
          accent: fogAccent,
          alpha: m28HudAlpha * 0.88,
          offsetY: 22,
          altOffsetY: -24,
        });
        if (rect) fogShown++;
      }
    }

    // 3. Conduit start & end cap badges (fade cleanly away before axial view settles).
    //    Always anchor "未来 ▶" to the live/main world timeline, NEVER onto an archived ghost/trial branch!
    const capAlpha = Math.max(0, 1 - axialBlend * 1.6) * 0.82;
    if (capAlpha > 0.12 && model.events.length > 0) {
      let activeConduit = hasMultiConduit
        ? (activeConduitAtU(model, state.sliceU, focusId) ?? model.conduits[0])
        : model.conduits[0];
      if (activeConduit && (activeConduit.kind === 'ghost' || activeConduit.kind === 'trial')) {
        const parentId = activeConduit.forkFrom?.conduitId ?? activeConduit.mergeTo?.conduitId ?? 'main';
        const parent = model.conduits.find((c) => c.id === parentId && c.kind !== 'ghost' && c.kind !== 'trial');
        activeConduit = parent ?? model.conduits.find((c) => c.kind !== 'ghost' && c.kind !== 'trial') ?? model.conduits[0];
      }
      const capAccent = isMulti && activeConduit?.colorHex
        ? activeConduit.colorHex
        : (isLight ? '#0284c7' : '#38bdf8');
      objects.getEndCapPositions(_v, _vEnd, state);
      const sp = project(_v);
      if (sp) {
        drawPill(sp.x, sp.y, `● 起点 · ${trunc(model.startLabel, 14)}`, {
          accent: capAccent,
          alpha: capAlpha,
          offsetY: 16,
        });
      }
      const ep = project(_vEnd);
      if (ep) {
        drawPill(ep.x, ep.y, `${trunc(model.endLabel, 14)} · 未来 ▶`, {
          accent: capAccent,
          alpha: capAlpha,
          offsetY: -28,
        });
      }

      // In multi-world free orbit, place subtle non-overlapping start badges on secondary world conduits
      if (isMulti && W >= 480) {
        const activeId = activeConduit?.id ?? 'main';
        for (const c of model.conduits) {
          if (c.id === activeId || c.forkFrom || c.kind === 'ghost' || c.kind === 'trial') continue;
          if (!objects.getConduitStartCapPosition(c.id, _v)) continue;
          const cp = project(_v);
          if (!cp) continue;
          drawPill(cp.x, cp.y, `● ${trunc(c.label || c.id, 10)}`, {
            accent: c.colorHex || capAccent,
            alpha: capAlpha * 0.72,
            offsetY: 14,
          });
        }
      }
    }
  }

  destroy(): void {
    this.canvas.remove();
  }
}
