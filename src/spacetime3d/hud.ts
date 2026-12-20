// Transparent 2D Canvas HUD overlay for the 3D Spacetime Conduit.
// Projects crisp Chinese titles for focal events, selected entities, and conduit end-cap badges
// with AABB collision rejection and safe margins (never overlaps top/bottom controls).
import { PerspectiveCamera, Vector3 } from 'three';
import { eventFocusScore } from '../core/ui/spacetime-model';
import type { Spacetime3DState, SpacetimeSceneModel } from '../core/ui/spacetime-contract';
import type { SpacetimeSceneObjects } from './geometry';

interface PlacedBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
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

export class SpacetimeHudOverlay {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private width = 1;
  private height = 1;

  constructor(container: HTMLElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'st3d-hud-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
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

    const isLight = state.canvasTheme === 'daylight';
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
      },
    ): boolean => {
      if (opts.alpha <= 0.08) return false;
      ctx.font = `${opts.bold ? '600' : '500'} 11.5px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif`;
      const tw = ctx.measureText(text).width;
      const pw = tw + 16;
      const ph = 22;
      const bx = Math.max(safeLeft, Math.min(safeRight - pw, sx - pw * 0.5));
      const by = Math.max(safeTop, Math.min(safeBottom - ph, sy + (opts.offsetY ?? -26)));
      const box: PlacedBox = { x0: bx - 3, y0: by - 3, x1: bx + pw + 3, y1: by + ph + 3 };
      if (overlaps(placed, box)) return false;
      placed.push(box);

      ctx.save();
      ctx.globalAlpha = opts.alpha;
      ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.88)' : 'rgba(11, 18, 34, 0.84)';
      ctx.strokeStyle = opts.accent;
      ctx.lineWidth = 1;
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

      ctx.fillStyle = isLight ? '#0f172a' : '#f1f5f9';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, bx + 8, by + ph * 0.5 + 0.5);
      ctx.restore();
      return true;
    };

    const project = (worldPos: Vector3): { x: number; y: number } | null => {
      worldPos.project(camera);
      if (worldPos.z < -1 || worldPos.z > 1) return null;
      return {
        x: (worldPos.x * 0.5 + 0.5) * W,
        y: (-worldPos.y * 0.5 + 0.5) * H,
      };
    };

    // 1. Selected entity primary stage label (highest priority)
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

    // 2. Top focal events near sliceU (max 4; strictly clipped outside windowHalfSpan * 1.15 in axial mode!)
    const clipLimit = state.windowHalfSpan * 1.15;
    const axialOutFactor = axialBlend > 0.001 ? Math.max(0, 1 - axialBlend * 1.35) : 1.0;
    const focalCandidates: Array<{ idx: number; focus: number; selected: boolean; outFactor: number }> = [];
    for (let i = 0; i < model.events.length; i++) {
      const ev = model.events[i];
      const outOfRange = Math.abs(ev.u - state.sliceU) > clipLimit;
      if (outOfRange && axialOutFactor <= 0.08) continue;
      const fs = eventFocusScore(ev.u, state.sliceU, state.windowHalfSpan);
      const selected = state.selectedEventId === ev.id;
      if (!selected && fs < 0.54) continue;
      focalCandidates.push({ idx: i, focus: fs, selected, outFactor: outOfRange ? axialOutFactor : 1.0 });
    }
    focalCandidates.sort((a, b) => Number(b.selected) - Number(a.selected) || b.focus - a.focus);

    let shown = 0;
    const maxLabels = W < 540 ? 2 : 4;
    for (const item of focalCandidates) {
      if (shown >= maxLabels) break;
      const ev = model.events[item.idx];
      objects.getEventWorldPosition(item.idx, _v);
      const p = project(_v);
      if (!p) continue;
      const accent = ev.masked
        ? '#64748b'
        : ev.lane === 'HARD'
          ? '#f59e0b'
          : '#38bdf8';
      const label = ev.masked ? '未来事件已隐藏' : trunc(ev.title, 16);
      const baseAlpha = item.selected ? 0.96 : Math.min(0.92, (item.focus - 0.35) * 1.45);
      const ok = drawPill(p.x, p.y, label, {
        accent,
        alpha: baseAlpha * item.outFactor,
        bold: item.selected || shown === 0,
        offsetY: -24,
      });
      if (ok) shown++;
    }

    // 3. Conduit start & end cap badges (fade cleanly away before axial view settles)
    const capAlpha = Math.max(0, 1 - axialBlend * 1.6) * 0.82;
    if (capAlpha > 0.12 && model.events.length > 0) {
      objects.getEndCapPositions(_v, _vEnd);
      const sp = project(_v);
      if (sp) {
        drawPill(sp.x, sp.y, `● 起点 · ${trunc(model.startLabel, 14)}`, {
          accent: isLight ? '#0284c7' : '#38bdf8',
          alpha: capAlpha,
          offsetY: 16,
        });
      }
      const ep = project(_vEnd);
      if (ep) {
        drawPill(ep.x, ep.y, `${trunc(model.endLabel, 14)} · 未来 ▶`, {
          accent: isLight ? '#0284c7' : '#38bdf8',
          alpha: capAlpha,
          offsetY: -28,
        });
      }
    }
  }

  destroy(): void {
    this.canvas.remove();
  }
}
