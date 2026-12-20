// Custom damped spherical camera controller for the WorldLoom 3D Spacetime Conduit.
// Smooth 360 deg yaw, clamped pitch, right/Shift/two-finger pan, exponential zoom,
// automatic axial tunnel alignment on deep zoom, and optional slice-following target.
import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { spineFrameAt, spinePointAt } from '../core/ui/spacetime-model';
import type { SpacetimeCameraSnapshot, SpacetimeConduit } from '../core/ui/spacetime-contract';

export interface CameraControllerCallbacks {
  onClick?: (clientX: number, clientY: number) => void;
  onPointerMove?: (clientX: number, clientY: number, dragging: boolean) => void;
  onPointerLeave?: () => void;
  onStatus?: (zoom: number, modeLabel: string, axial: boolean) => void;
  onUserInteract?: () => void;
}

const DEFAULT_YAW = -0.52;
const DEFAULT_PITCH = 0.25;
const DEFAULT_ZOOM = 1.0;
const BASE_DIST = 11.2;
const BASE_MIN_ZOOM = 0.36;
const MAX_ZOOM = 20.0;
const AUTO_AXIAL_ZOOM = 4.2;
const MANUAL_AXIAL_EXIT_ZOOM = 1.85;
const MIN_PITCH = -1.42; // ~ -81 deg
const MAX_PITCH = 1.42;  // ~ +81 deg

function shortestAngleDelta(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class SpacetimeCameraController {
  readonly camera: PerspectiveCamera;
  private readonly dom: HTMLElement;
  private readonly cb: CameraControllerCallbacks;

  private yaw = DEFAULT_YAW;
  private pitch = DEFAULT_PITCH;
  private zoom = DEFAULT_ZOOM;
  private targetYaw = DEFAULT_YAW;
  private targetPitch = DEFAULT_PITCH;
  private targetZoom = DEFAULT_ZOOM;

  private readonly target = new Vector3();
  private readonly desiredTarget = new Vector3();
  private readonly panOffset = new Vector3();
  private readonly desiredPanOffset = new Vector3();
  private readonly tmpRight = new Vector3();
  private readonly tmpUp = new Vector3();
  private readonly tmpForward = new Vector3();

  private manualAxial = false;
  private autoAxisAlign = true;
  private followSlice = true;
  private axialBlend = 0;
  private wasAxial = false;
  private preAxialYaw = DEFAULT_YAW;
  private preAxialPitch = DEFAULT_PITCH;
  private exitedAxialByDrag = false;
  private conduitLengthScale = 1.0;

  // Pointer & touch tracking
  private dragMode: 'none' | 'orbit' | 'pan' = 'none';
  private activePointerId: number | null = null;
  private downX = 0;
  private downY = 0;
  private lastX = 0;
  private lastY = 0;
  private dragDist = 0;
  private activeTouches = new Map<number, { x: number; y: number }>();
  private lastPinchDist = 0;
  private lastPinchCenter = { x: 0, y: 0 };

  private lastReportedZoom = -1;
  private lastReportedAxial: boolean | null = null;
  private lastReportedMode = '';
  private destroyed = false;

  private readonly onPointerDownBound: (e: PointerEvent) => void;
  private readonly onPointerMoveBound: (e: PointerEvent) => void;
  private readonly onPointerUpBound: (e: PointerEvent) => void;
  private readonly onPointerLeaveBound: () => void;
  private readonly onWheelBound: (e: WheelEvent) => void;
  private readonly onContextMenuBound: (e: MouseEvent) => void;

  constructor(camera: PerspectiveCamera, dom: HTMLElement, cb: CameraControllerCallbacks) {
    this.camera = camera;
    this.dom = dom;
    this.cb = cb;

    this.onPointerDownBound = (e) => this.handlePointerDown(e);
    this.onPointerMoveBound = (e) => this.handlePointerMove(e);
    this.onPointerUpBound = (e) => this.handlePointerUp(e);
    this.onPointerLeaveBound = () => this.handlePointerLeave();
    this.onWheelBound = (e) => this.handleWheel(e);
    this.onContextMenuBound = (e) => {
      e.preventDefault();
    };

    dom.addEventListener('pointerdown', this.onPointerDownBound);
    dom.addEventListener('pointermove', this.onPointerMoveBound);
    dom.addEventListener('pointerup', this.onPointerUpBound);
    dom.addEventListener('pointercancel', this.onPointerUpBound);
    dom.addEventListener('pointerleave', this.onPointerLeaveBound);
    dom.addEventListener('wheel', this.onWheelBound, { passive: false });
    dom.addEventListener('contextmenu', this.onContextMenuBound);
  }

  setOptions(opts: { autoAxisAlign?: boolean; followSlice?: boolean }): void {
    if (typeof opts.autoAxisAlign === 'boolean') this.autoAxisAlign = opts.autoAxisAlign;
    if (typeof opts.followSlice === 'boolean') this.followSlice = opts.followSlice;
  }

  setConduitLengthScale(scale: number): void {
    this.conduitLengthScale = Math.max(1.0, Number.isFinite(scale) ? scale : 1.0);
    this.targetZoom = MathUtils.clamp(this.targetZoom, this.minZoom(), MAX_ZOOM);
    this.zoom = MathUtils.clamp(this.zoom, this.minZoom(), MAX_ZOOM);
  }

  private minZoom(): number {
    // Allow zooming out down to 0.014x so even 26x (~280-unit) stretched mega-conduits frame cleanly in view
    return Math.max(0.014, BASE_MIN_ZOOM / this.conduitLengthScale);
  }

  private cruiseZoom(): number {
    // Mega-cards start at a comfortable local cruise distance focused around sliceU
    return this.conduitLengthScale > 1.5 ? 1.15 : DEFAULT_ZOOM;
  }

  getSnapshot(): SpacetimeCameraSnapshot {
    return {
      yaw: this.targetYaw,
      pitch: this.targetPitch,
      zoom: this.targetZoom,
      panX: this.desiredPanOffset.x,
      panY: this.desiredPanOffset.y,
      panZ: this.desiredPanOffset.z,
    };
  }

  private clampUForConduit(sliceU: number, conduit: SpacetimeConduit | null): number {
    const uc = Math.max(0, Math.min(1, Number.isFinite(sliceU) ? sliceU : 0.5));
    if (!conduit || conduit.spinePoints.length < 2) return uc;
    const lo = conduit.spinePoints[0].u;
    const hi = conduit.spinePoints[conduit.spinePoints.length - 1].u;
    if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi - lo <= 1e-5) return lo;
    return Math.max(lo, Math.min(hi, uc));
  }

  private frameUForConduit(sliceU: number, conduit: SpacetimeConduit | null): number {
    const u = this.clampUForConduit(sliceU, conduit);
    if (!conduit || conduit.spinePoints.length < 2) return u;
    const lo = conduit.spinePoints[0].u;
    const hi = conduit.spinePoints[conduit.spinePoints.length - 1].u;
    const span = hi - lo;
    if (span <= 0.008) return (lo + hi) * 0.5;
    const margin = Math.min(0.002, span * 0.1);
    return Math.max(lo + margin, Math.min(hi - margin, u));
  }

  /** Compute 3D focus point on the active conduit spine at normalized coordinate sliceU. */
  targetForSlice(sliceU: number, conduit: SpacetimeConduit | null, out = new Vector3()): Vector3 {
    const u = this.clampUForConduit(sliceU, conduit);
    const p = spinePointAt(u, conduit);
    return out.set(p.x, p.y, p.z);
  }

  restoreSnapshot(snap: SpacetimeCameraSnapshot, sliceU: number, conduit: SpacetimeConduit | null): void {
    this.manualAxial = false;
    this.targetYaw = Number.isFinite(snap.yaw) ? snap.yaw : DEFAULT_YAW;
    this.targetPitch = MathUtils.clamp(Number.isFinite(snap.pitch) ? snap.pitch : DEFAULT_PITCH, MIN_PITCH, MAX_PITCH);
    this.targetZoom = MathUtils.clamp(Number.isFinite(snap.zoom) ? snap.zoom : this.cruiseZoom(), this.minZoom(), MAX_ZOOM);
    this.desiredPanOffset.set(
      Number.isFinite(snap.panX) ? snap.panX : 0,
      Number.isFinite(snap.panY) ? snap.panY : 0,
      Number.isFinite(snap.panZ) ? snap.panZ : 0,
    );
    this.targetForSlice(sliceU, conduit, this.desiredTarget);
    this.yaw = this.targetYaw;
    this.pitch = this.targetPitch;
    this.zoom = this.targetZoom;
    this.preAxialYaw = this.targetYaw;
    this.preAxialPitch = this.targetPitch;
    this.panOffset.copy(this.desiredPanOffset);
    this.target.copy(this.desiredTarget);
    this.wasAxial = this.isAxialActive();
    this.axialBlend = this.wasAxial ? 1 : 0;
    this.applyCameraPose();
  }

  isAxialActive(): boolean {
    return this.manualAxial || (this.autoAxisAlign && this.targetZoom >= AUTO_AXIAL_ZOOM);
  }

  getZoom(): number {
    return this.zoom;
  }

  getAxialBlend(): number {
    return this.axialBlend;
  }

  toggleAxialView(): boolean {
    this.manualAxial = !this.manualAxial;
    if (this.manualAxial) {
      this.desiredPanOffset.set(0, 0, 0);
      if (this.targetZoom < 2.8) this.targetZoom = 3.0;
    } else {
      this.targetYaw = this.preAxialYaw;
      this.targetPitch = this.preAxialPitch;
      if (this.targetZoom >= AUTO_AXIAL_ZOOM) this.targetZoom = 1.6;
    }
    this.exitedAxialByDrag = false;
    this.cb.onUserInteract?.();
    return this.manualAxial;
  }

  resetCamera(sliceU: number, conduit: SpacetimeConduit | null, immediate = false): void {
    this.manualAxial = false;
    this.wasAxial = false;
    this.exitedAxialByDrag = false;
    this.targetYaw = DEFAULT_YAW;
    this.targetPitch = DEFAULT_PITCH;
    this.preAxialYaw = DEFAULT_YAW;
    this.preAxialPitch = DEFAULT_PITCH;
    this.targetZoom = this.cruiseZoom();
    this.desiredPanOffset.set(0, 0, 0);
    this.targetForSlice(sliceU, conduit, this.desiredTarget);
    if (immediate) {
      this.yaw = this.targetYaw;
      this.pitch = this.targetPitch;
      this.zoom = this.targetZoom;
      this.axialBlend = 0;
      this.panOffset.set(0, 0, 0);
      this.target.copy(this.desiredTarget);
      this.applyCameraPose();
    }
    this.cb.onUserInteract?.();
  }

  focusSlice(sliceU: number, conduit: SpacetimeConduit | null, immediate = false): void {
    this.targetForSlice(sliceU, conduit, this.desiredTarget);
    if (immediate) {
      this.target.copy(this.desiredTarget);
      this.applyCameraPose();
    }
  }

  /** Smoothly refocus camera onto another active world conduit (clearing stale manual pan). */
  focusConduit(sliceU: number, conduit: SpacetimeConduit | null, immediate = false): void {
    this.desiredPanOffset.set(0, 0, 0);
    this.targetForSlice(sliceU, conduit, this.desiredTarget);
    if (immediate) {
      this.panOffset.set(0, 0, 0);
      this.target.copy(this.desiredTarget);
      this.applyCameraPose();
    }
  }

  /** Advance damped camera kinematics. Returns true if camera moved significantly this frame. */
  update(dtSec: number, sliceU: number, conduit: SpacetimeConduit | null): boolean {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    const lerpAlpha = 1 - Math.exp(-9.5 * dt);

    if (this.followSlice || this.manualAxial) {
      this.targetForSlice(sliceU, conduit, this.desiredTarget);
    }

    const wantAxial = this.isAxialActive();
    const axialTarget = wantAxial ? 1 : 0;

    if (!wantAxial && this.wasAxial) {
      // Smoothly return to the user's pre-axial oblique viewing angle when zooming out of axial mode
      // (skip if the user deliberately dragged out of manual axial to steer their own angle).
      if (!this.exitedAxialByDrag) {
        this.targetYaw = this.preAxialYaw;
        this.targetPitch = this.preAxialPitch;
      }
      this.exitedAxialByDrag = false;
    }
    if (!wantAxial) {
      this.preAxialYaw = this.targetYaw;
      this.preAxialPitch = this.targetPitch;
    }
    this.wasAxial = wantAxial;

    if (wantAxial) {
      const fr = spineFrameAt(this.frameUForConduit(sliceU, conduit), conduit);
      const tLen = Math.hypot(fr.t.x, fr.t.y, fr.t.z);
      if (tLen > 1e-4) {
        // Position camera slightly on the upstream (-t) side looking forward (+t) into the future tunnel
        const camDirX = -fr.t.x / tLen;
        const camDirY = -fr.t.y / tLen;
        const camDirZ = -fr.t.z / tLen;
        const axialYaw = Math.atan2(camDirX, camDirZ);
        const axialPitch = MathUtils.clamp(Math.asin(MathUtils.clamp(camDirY, -0.98, 0.98)), MIN_PITCH, MAX_PITCH);
        this.targetYaw += shortestAngleDelta(this.targetYaw, axialYaw) * Math.min(1, lerpAlpha * 1.15);
        this.targetPitch += (axialPitch - this.targetPitch) * Math.min(1, lerpAlpha * 1.15);
      }
    }

    const prevYaw = this.yaw;
    const prevPitch = this.pitch;
    const prevZoom = this.zoom;
    const prevAxialBlend = this.axialBlend;
    const prevTx = this.target.x;
    const prevTy = this.target.y;
    const prevTz = this.target.z;
    const prevPx = this.panOffset.x;
    const prevPy = this.panOffset.y;
    const prevPz = this.panOffset.z;

    this.yaw += shortestAngleDelta(this.yaw, this.targetYaw) * lerpAlpha;
    this.pitch += (this.targetPitch - this.pitch) * lerpAlpha;
    this.zoom += (this.targetZoom - this.zoom) * lerpAlpha;
    this.axialBlend += (axialTarget - this.axialBlend) * lerpAlpha;
    if (Math.abs(axialTarget - this.axialBlend) < 0.002) this.axialBlend = axialTarget;
    this.panOffset.lerp(this.desiredPanOffset, lerpAlpha);
    this.target.lerp(this.desiredTarget, lerpAlpha);

    this.applyCameraPose();

    const roundedZoom = this.zoom < 0.2
      ? Math.round(this.zoom * 1000) / 1000
      : Math.round(this.zoom * 100) / 100;
    const zoomEps = this.zoom < 0.2 ? 0.004 : 0.03;
    const modeLabel = wantAxial
      ? (this.manualAxial ? '轴向平视 · 已端平' : '自动端平 · 截面平视')
      : (this.followSlice ? '自由斜视 · 跟随切片' : '自由轨道');
    if (
      Math.abs(roundedZoom - this.lastReportedZoom) >= zoomEps
      || this.lastReportedAxial !== wantAxial
      || this.lastReportedMode !== modeLabel
    ) {
      this.lastReportedZoom = roundedZoom;
      this.lastReportedAxial = wantAxial;
      this.lastReportedMode = modeLabel;
      this.cb.onStatus?.(roundedZoom, modeLabel, wantAxial);
    }

    const moved =
      Math.abs(this.yaw - prevYaw) > 1e-4
      || Math.abs(this.pitch - prevPitch) > 1e-4
      || Math.abs(this.zoom - prevZoom) > 1e-4
      || Math.abs(this.axialBlend - prevAxialBlend) > 1e-4
      || Math.abs(this.target.x - prevTx) > 1e-4
      || Math.abs(this.target.y - prevTy) > 1e-4
      || Math.abs(this.target.z - prevTz) > 1e-4
      || Math.abs(this.panOffset.x - prevPx) > 1e-4
      || Math.abs(this.panOffset.y - prevPy) > 1e-4
      || Math.abs(this.panOffset.z - prevPz) > 1e-4;
    return moved;
  }

  private applyCameraPose(): void {
    const dist = BASE_DIST / Math.max(this.minZoom(), this.zoom);
    const cp = Math.cos(this.pitch);
    const sp = Math.sin(this.pitch);
    const sy = Math.sin(this.yaw);
    const cy = Math.cos(this.yaw);

    const lookX = this.target.x + this.panOffset.x;
    const lookY = this.target.y + this.panOffset.y;
    const lookZ = this.target.z + this.panOffset.z;

    this.camera.position.set(
      lookX + dist * cp * sy,
      lookY + dist * sp,
      lookZ + dist * cp * cy,
    );
    this.camera.lookAt(lookX, lookY, lookZ);
  }

  private handlePointerDown(e: PointerEvent): void {
    if (this.destroyed) return;
    if (e.pointerType === 'touch') {
      this.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activeTouches.size === 2) {
        const pts = [...this.activeTouches.values()];
        this.lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        this.lastPinchCenter = { x: (pts[0].x + pts[1].x) * 0.5, y: (pts[0].y + pts[1].y) * 0.5 };
        this.dragMode = 'pan';
        this.dragDist = 99;
        return;
      }
    }
    this.activePointerId = e.pointerId;
    this.downX = e.clientX;
    this.downY = e.clientY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.dragDist = 0;
    this.dragMode = (e.button === 2 || e.button === 1 || e.shiftKey) ? 'pan' : 'orbit';
    try {
      this.dom.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic events
    }
    this.cb.onUserInteract?.();
  }

  private handlePointerMove(e: PointerEvent): void {
    if (this.destroyed) return;

    if (e.pointerType === 'touch' && this.activeTouches.has(e.pointerId)) {
      this.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activeTouches.size === 2) {
        const pts = [...this.activeTouches.values()];
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const cx = (pts[0].x + pts[1].x) * 0.5;
        const cy = (pts[0].y + pts[1].y) * 0.5;
        if (this.lastPinchDist > 8) {
          const factor = dist / this.lastPinchDist;
          this.targetZoom = MathUtils.clamp(this.targetZoom * factor, this.minZoom(), MAX_ZOOM);
        }
        this.applyPanDelta(cx - this.lastPinchCenter.x, cy - this.lastPinchCenter.y);
        this.lastPinchDist = dist;
        this.lastPinchCenter = { x: cx, y: cy };
        this.cb.onUserInteract?.();
        return;
      }
    }

    if (this.dragMode === 'none' || this.activePointerId !== e.pointerId) {
      this.cb.onPointerMove?.(e.clientX, e.clientY, false);
      return;
    }

    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.dragDist += Math.hypot(dx, dy);

    if (this.dragMode === 'orbit') {
      // Deliberate left-drag rotation gracefully exits manual axial alignment without locking camera
      if (this.dragDist > 10 && this.manualAxial) {
        this.manualAxial = false;
        this.exitedAxialByDrag = true;
      }
      this.targetYaw -= dx * 0.0072;
      this.targetPitch = MathUtils.clamp(this.targetPitch + dy * 0.0062, MIN_PITCH, MAX_PITCH);
    } else if (this.dragMode === 'pan') {
      this.applyPanDelta(dx, dy);
    }
    this.cb.onUserInteract?.();
    this.cb.onPointerMove?.(e.clientX, e.clientY, true);
  }

  private applyPanDelta(dx: number, dy: number): void {
    const scale = (BASE_DIST / Math.max(this.minZoom(), this.zoom)) * 0.0016;
    this.camera.getWorldDirection(this.tmpForward);
    this.tmpRight.crossVectors(this.tmpForward, this.camera.up).normalize();
    this.tmpUp.crossVectors(this.tmpRight, this.tmpForward).normalize();
    this.desiredPanOffset.addScaledVector(this.tmpRight, -dx * scale);
    this.desiredPanOffset.addScaledVector(this.tmpUp, dy * scale);
    this.desiredPanOffset.clampLength(0, 6.5 * this.conduitLengthScale);
  }

  private handlePointerUp(e: PointerEvent): void {
    if (this.destroyed) return;
    if (e.pointerType === 'touch') {
      this.activeTouches.delete(e.pointerId);
    }
    const wasActive = this.activePointerId === e.pointerId;
    const wasClick = wasActive && this.dragDist < 6 && e.button === 0;
    if (wasActive) {
      this.dragMode = 'none';
      this.activePointerId = null;
      try {
        this.dom.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    if (wasClick) {
      this.cb.onClick?.(e.clientX, e.clientY);
    }
  }

  private handlePointerLeave(): void {
    if (this.dragMode === 'none') {
      this.cb.onPointerLeave?.();
    }
  }

  private handleWheel(e: WheelEvent): void {
    if (this.destroyed) return;
    e.preventDefault();
    const factor = Math.exp(-e.deltaY * 0.00135);
    this.targetZoom = MathUtils.clamp(this.targetZoom * factor, this.minZoom(), MAX_ZOOM);
    if (this.manualAxial && this.targetZoom < MANUAL_AXIAL_EXIT_ZOOM) {
      this.manualAxial = false;
    }
    this.cb.onUserInteract?.();
  }

  destroy(): void {
    this.destroyed = true;
    this.dom.removeEventListener('pointerdown', this.onPointerDownBound);
    this.dom.removeEventListener('pointermove', this.onPointerMoveBound);
    this.dom.removeEventListener('pointerup', this.onPointerUpBound);
    this.dom.removeEventListener('pointercancel', this.onPointerUpBound);
    this.dom.removeEventListener('pointerleave', this.onPointerLeaveBound);
    this.dom.removeEventListener('wheel', this.onWheelBound);
    this.dom.removeEventListener('contextmenu', this.onContextMenuBound);
    this.activeTouches.clear();
  }
}
