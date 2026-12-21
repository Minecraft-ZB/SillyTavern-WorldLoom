// Pure TypeScript contracts for WorldLoom M25 3D Spacetime Conduit View & 2D Cross-Section Disc.
// Zero third-party imports; designed with native multi-conduit (M26), time-travel/trial-branch (M28),
// and map-projection tick callback (M29) extension slots.
import type { TimelineOrgScaleTier } from './entity-timeline-card';

export type SpacetimeConduitKind = 'primary' | 'branch' | 'ghost' | 'trial';
export type SpacetimeCanvasTheme = 'deep' | 'daylight';
export type SpacetimeEventImportance = 'global' | 'major' | 'minor';

export interface SpacetimeVec3 {
  x: number;
  y: number;
  z: number;
}

export interface SpacetimeSpineFrame {
  t: SpacetimeVec3;
  n: SpacetimeVec3;
  b: SpacetimeVec3;
}

export interface SpacetimeConduitSpinePoint {
  u: number;
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface SpacetimeConduit {
  id: string;
  label: string;
  kind: SpacetimeConduitKind;
  colorHex: string;
  startU: number;
  endU: number;
  /** M26/M28 reserved: downstream merge junction into another conduit. */
  mergeTo?: { conduitId: string; atU: number };
  /** M28 reserved: upstream fork origin from another conduit. */
  forkFrom?: { conduitId: string; atU: number };
  /** M26: world key owning this conduit ('main' for primary world, secondary key otherwise). */
  worldKey?: string;
  /** M26: convergence topology link kind attached to this conduit. */
  linkKind?: 'full_merge' | 'bridge_portal' | 'high_tier_leak' | 'split';
  /** M26: normalized axial position where this secondary world enters/converges into the scene. */
  enteredAtU?: number;
  spinePoints: SpacetimeConduitSpinePoint[];
}

export interface SpacetimePortalLink {
  id: string;
  fromConduitId: string;
  toConduitId: string;
  kind: 'full_merge' | 'bridge_portal' | 'high_tier_leak' | 'split';
  atU: number;
  atTick: number;
  omenU?: number;
  eventId?: string;
  title: string;
  colorHex: string;
}

export interface SpacetimeRippleArc {
  id: string;
  sourceEventId: string;
  fromConduitId: string;
  toConduitId: string;
  sourceU: number;
  arrivalU: number;
  sourceTick: number;
  arrivalTick: number;
  radius: 'local' | 'regional' | 'global';
  linkKind: 'full_merge' | 'bridge_portal' | 'high_tier_leak';
  colorHex: string;
  sourceWorldLabel: string;
  targetWorldLabel: string;
  summary: string;
  preservedHeritage?: boolean;
  /** True when projected read-only from an unsettled canonical future event under spoilers === true. */
  isPreview?: boolean;
}

export interface SpacetimeEventNode {
  id: string;
  title: string;
  conduitId: string;
  u: number;
  tick: number;
  tickHi?: number;
  when: string;
  short: string;
  summary: string;
  account?: string;
  lane: 'HARD' | 'SOFT' | 'FREE' | 'RUNTIME';
  status?: string;
  masked?: boolean;
  importance: SpacetimeEventImportance;
  angle: number;
  rad: number;
  entityIds: string[];
  overflowEntityCount?: number;
  orderRank?: number;
  floor?: number;
  worldKey?: string;
  isCrossWorld?: boolean;
}

/** Pure causal edge: strictly Event -> Event (never entity cross-time links). */
export interface SpacetimeEdge {
  from: string;
  to: string;
  kind: string;
  note?: string;
  crossConduit?: boolean;
}

export interface SpacetimeEntityStage {
  eventId: string;
  conduitId: string;
  u: number;
  tick: number;
  when: string;
  angle: number;
  rad: number;
  scaleWeight?: number;
  tier?: TimelineOrgScaleTier;
  dissolved?: boolean;
}

export interface SpacetimeEntityTrack {
  entityId: string;
  kind: 'person' | 'organization';
  name: string;
  colorHex: string;
  baseAngle: number;
  baseRad: number;
  stages: SpacetimeEntityStage[];
  worldKey?: string;
}

export interface SpacetimeOrgScalePoint {
  tick: number;
  scaleWeight: number;
  tier: TimelineOrgScaleTier;
  dissolved: boolean;
}

export interface SpacetimeSceneModel {
  timeAxisKind: 'calendar' | 'order';
  minTick: number;
  maxTick: number;
  nowTick: number | null;
  nowU: number | null;
  origin: { y: number; m: number; d: number } | null;
  startLabel: string;
  endLabel: string;
  conduits: SpacetimeConduit[];
  events: SpacetimeEventNode[];
  causalEdges: SpacetimeEdge[];
  entities: SpacetimeEntityTrack[];
  totalEventCount: number;
  overflowNote?: string;
  portalLinks?: SpacetimePortalLink[];
  rippleArcs?: SpacetimeRippleArc[];
  isMultiWorld?: boolean;
}

export interface SpacetimeCameraSnapshot {
  yaw: number;
  pitch: number;
  zoom: number;
  panX: number;
  panY: number;
  panZ: number;
}

export interface Spacetime3DState {
  sliceU: number;
  windowHalfSpan: number;
  selectedEntityId: string | null;
  selectedStageIdx: number;
  selectedEventId: string | null;
  autoAxisAlign: boolean;
  followSlice: boolean;
  playing: boolean;
  canvasTheme: SpacetimeCanvasTheme;
  focusedConduitId: string;
  worldFilter?: 'all' | 'cross' | string;
  showRipples?: boolean;
}

export interface SpacetimeHoverInfo {
  kind: 'event' | 'person' | 'organization';
  id: string;
  title: string;
  subtitle: string;
  x: number;
  y: number;
}

export interface Spacetime3DCallbacks {
  onSelectEvent: (eventId: string, u: number, tick: number) => void;
  onSelectEntity: (entityId: string | null, stageIdx: number, u: number, tick: number) => void;
  onSliceChange: (u: number, tick: number, nearestEventId: string | null) => void;
  onCameraStatus?: (zoom: number, modeLabel: string, axial: boolean) => void;
  onContextLost?: (reason: string) => void;
  onHoverChange?: (hover: SpacetimeHoverInfo | null) => void;
}

export interface Spacetime3DStats {
  drawCalls: number;
  fps: number;
  lastFrameMs: number;
  renderCount: number;
  eventCount: number;
  entityInstanceCount: number;
  edgeCount: number;
  webglAvailable: boolean;
  contextLost: boolean;
  axialBlend?: number;
  visibleEventCount?: number;
  clippedOutEventCount?: number;
  renderedPersonCount?: number;
  renderedOrgCount?: number;
  hudBoxes?: readonly { x0: number; y0: number; x1: number; y1: number }[];
}

export interface Spacetime3DController {
  updateModel(model: SpacetimeSceneModel): void;
  updateState(patch: Partial<Spacetime3DState>): void;
  toggleAxialView(): boolean;
  resetCamera(): void;
  focusSliceU(u: number, immediate?: boolean): void;
  getCameraSnapshot?(): SpacetimeCameraSnapshot;
  restoreCameraSnapshot?(snap: SpacetimeCameraSnapshot): void;
  resize(): void;
  renderNow(): void;
  getStats(): Spacetime3DStats;
  destroy(): void;
}

export interface Spacetime3DMountApi {
  mountSpacetime3D(
    container: HTMLElement,
    model: SpacetimeSceneModel,
    initialState: Spacetime3DState,
    callbacks: Spacetime3DCallbacks,
  ): Spacetime3DController;
  isWebGLSupported(): boolean;
}
