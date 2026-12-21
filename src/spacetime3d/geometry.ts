// Low-draw-call Three.js geometry builder & state updater for WorldLoom M25/M26/M27 3D Spacetime Conduit.
// Keeps single-world draw calls <= 15 (100% M25 parity), 4-world + ripples <= 22, and 8-world + ripples <= 26
// via InstancedMesh & batched LineSegments:
// - Per-conduit cosmic translucent Fresnel glass shells with world color coding & dynamic opacity/clipping;
// - Single-batch vertex-colored longitudinal contour ribs, structural rings & center spines (1 DC);
// - Single-batch animated forward flow chevrons across every conduit's [startU, endU] (1 DC);
// - Single-batch InstancedMesh world merge/split/portal rings (1 DC, 0 in single-world);
// - Single-batch LineSegments dual-rail bridge_portal Bezier arches & dashed high_tier_leak arcs (1 DC, 0 in single-world);
// - Single-batch InstancedMesh cross-world ripple pulse rings (1 DC, 0 in single-world or when no ripples);
// - Single-batch LineSegments cross-conduit ripple transmission beams (1 DC, 0 in single-world or when no ripples);
// - C+D Gaussian slice control halo ring anchored on activeConduitAtU;
// - Strict multi-world isolation + axial tunnel clean clipping (zero cross-world clutter in axial view);
// - Lit 3D Event star cores, warm coral Person spheres, faceted emerald Organization octahedra (M24 scaleWeight);
// - Pure Event->Event causal edges with directional arrowheads + Event--Entity participation filaments;
// - Selected-entity cross-time dashed trace (hidden by default; lights up all stages on click).
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Line,
  LineBasicMaterial,
  LineDashedMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NormalBlending,
  OctahedronGeometry,
  PerspectiveCamera,
  Points,
  PointsMaterial,
  Quaternion,
  RingGeometry,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import {
  ST3D_BASE_RADIUS,
  ST3D_COLOR_EVENT_DARK,
  ST3D_COLOR_EVENT_LIGHT,
  ST3D_COLOR_HARD_DARK,
  ST3D_COLOR_HARD_LIGHT,
  ST3D_COLOR_MASKED_DARK,
  ST3D_COLOR_MASKED_LIGHT,
  ST3D_COLOR_ORG,
  ST3D_COLOR_ORG_ACTIVE,
  ST3D_COLOR_PERSON,
  ST3D_COLOR_PERSON_ACTIVE,
  activeConduitAtU,
  activeStageForU,
  conduitLengthScaleForCount,
  deterministicHash01,
  eventFocusScore,
  isEntityInActiveConduit,
  isEventInActiveConduit,
  nearestEventInActiveConduit,
  offsetPointOnConduit,
  smoothstep,
  spineFrameAt,
  spinePointAt,
  tubeRadiusAt,
} from '../core/ui/spacetime-model';
import type {
  Spacetime3DState,
  SpacetimeCanvasTheme,
  SpacetimeConduit,
  SpacetimeEntityStage,
  SpacetimeEntityTrack,
  SpacetimeEventNode,
  SpacetimePortalLink,
  SpacetimeRippleArc,
  SpacetimeSceneModel,
} from '../core/ui/spacetime-contract';

const HARD_SHEEN_GOLD = new Color('#fef08a');
const CROSS_WORLD_SHEEN = new Color('#fde68a');
const MERGE_RING_WHITE_GOLD = new Color('#fef9c3');
const SPLIT_RING_ICE = new Color('#e0f2fe');
const PORTAL_CREST_WHITE = new Color('#ffffff');
const PERSON_BASE_COL = new Color(ST3D_COLOR_PERSON);
const PERSON_ACTIVE_COL = new Color(ST3D_COLOR_PERSON_ACTIVE);
const ORG_BASE_COL = new Color(ST3D_COLOR_ORG);
const ORG_ACTIVE_COL = new Color(ST3D_COLOR_ORG_ACTIVE);
const EDGE_BRIGHT_DARK = new Color('#38bdf8');
const EDGE_BRIGHT_LIGHT = new Color('#0284c7');
const EDGE_CAUSE_DARK = new Color('#fbbf24');
const EDGE_CAUSE_LIGHT = new Color('#d97706');
const RIPPLE_GLOBAL_LIGHT = new Color('#d97706');
const RIPPLE_REGIONAL_LIGHT = new Color('#0891b2');
const RIPPLE_LEAK_LIGHT = new Color('#9333ea');
const RIPPLE_LOCAL_LIGHT = new Color('#0284c7');
const RIPPLE_COMET_GLOW = new Color('#fffbeb');
const RIPPLE_RING_SPEED = 0.42;
const RIPPLE_BEAM_SPEED = 0.45;
const RIPPLE_BEAM_SEGS = 24;
const RIPPLE_WAVE_TILT_RAD = 0.42;
export const ST3D_DETERMINISTIC_RIPPLE_TIME = 1.15;

export interface PickedTarget {
  kind: 'event' | 'person' | 'organization';
  id: string;
  title: string;
  subtitle: string;
  u: number;
  tick: number;
  stageIdx: number;
  eventIdx?: number;
  entityIdx?: number;
  conduitId?: string;
}

interface ConduitRenderMeta {
  conduit: SpacetimeConduit;
  mesh: Mesh;
  mat: ShaderMaterial;
  uStart: number;
  uEnd: number;
  ribVertStart: number;
  ribVertCount: number;
  chevronStart: number;
  chevronCount: number;
  rimColor: Color;
  ribColor: Color;
  chevronColor: Color;
}

interface PortalRingMeta {
  linkId: string;
  kind: SpacetimePortalLink['kind'];
  conduitId: string;
  otherConduitId: string;
  u: number;
  x: number;
  y: number;
  z: number;
  quat: Quaternion;
  radius: number;
  thicknessScale: number;
  baseColor: Color;
}

interface PortalLineMeta {
  linkId: string;
  kind: 'bridge_portal' | 'high_tier_leak';
  fromConduitId: string;
  toConduitId: string;
  atU: number;
  vertStart: number;
  vertCount: number;
}

interface RippleArcMeta {
  id: string;
  sourceEventId: string;
  sourceEventIdx: number;
  fromConduitId: string;
  toConduitId: string;
  sourceU: number;
  arrivalU: number;
  radius: SpacetimeRippleArc['radius'];
  linkKind: SpacetimeRippleArc['linkKind'];
  srcX: number;
  srcY: number;
  srcZ: number;
  srcQuat: Quaternion;
  srcTubeRadius: number;
  dstX: number;
  dstY: number;
  dstZ: number;
  dstQuat: Quaternion;
  dstTubeRadius: number;
  baseColorDark: Color;
  baseColorLight: Color;
  beamPhaseOffset: number;
  sameSourceCount: number;
  sameSourceRank: number;
  sameTargetCount: number;
  sameTargetRank: number;
  beamVertStart: number;
  beamVertCount: number;
  isPreview: boolean;
  isSameConduit: boolean;
}

interface PersonInstanceMeta {
  entityId: string;
  entityIdx: number;
  stageIdx: number;
  eventId: string;
  eventIdx: number;
  conduitId: string;
  u: number;
  tick: number;
  x: number;
  y: number;
  z: number;
  color: Color;
  name: string;
  when: string;
}

interface OrgInstanceMeta {
  entityId: string;
  entityIdx: number;
  stageIdx: number;
  eventId: string;
  eventIdx: number;
  conduitId: string;
  u: number;
  tick: number;
  x: number;
  y: number;
  z: number;
  scaleWeight: number;
  dissolved: boolean;
  color: Color;
  name: string;
  when: string;
}

interface CausalEdgeMeta {
  fromIdx: number;
  toIdx: number;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  kind: string;
  midU: number;
  crossConduit: boolean;
}

interface PartEdgeMeta {
  eventIdx: number;
  entityId: string;
  u: number;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  color: Color;
}

const _mat4 = new Matrix4();
const _pos = new Vector3();
const _pos2 = new Vector3();
const _pos3 = new Vector3();
const _dir = new Vector3();
const _lift = new Vector3();
const _side = new Vector3();
const _quat = new Quaternion();
const _scale = new Vector3();
const _up = new Vector3(0, 1, 0);
const _col = new Color();
const _col2 = new Color();
const _col3 = new Color();
const _proj = new Vector3();
const _basisN = new Vector3();
const _basisB = new Vector3();
const _basisT = new Vector3();

const CONDUIT_VERTEX = `
varying vec3 vNormalW;
varying vec3 vViewDirW;
varying float vU;
void main() {
  vU = uv.x;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewDirW = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const CONDUIT_FRAGMENT = `
uniform vec3 uBaseColor;
uniform vec3 uRimColor;
uniform float uBaseAlpha;
uniform float uRimAlpha;
uniform float uSliceU;
uniform float uTime;
uniform float uOpacityScale;
uniform float uStartU;
uniform float uEndU;
uniform float uClipMinU;
uniform float uClipMaxU;
uniform float uDimBeforeU;
uniform float uDimAfterU;
uniform float uDimFactor;
uniform float uSliceGlowScale;
varying vec3 vNormalW;
varying vec3 vViewDirW;
varying float vU;
void main() {
  float worldU = mix(uStartU, uEndU, vU);
  if (worldU < uClipMinU || worldU > uClipMaxU) discard;
  float segDim = 1.0;
  if (uDimBeforeU > 0.0 && worldU < uDimBeforeU) {
    float t = smoothstep(uDimBeforeU - 0.025, uDimBeforeU, worldU);
    segDim = mix(uDimFactor, 1.0, t);
  }
  if (uDimAfterU < 1.0 && worldU > uDimAfterU) {
    float t = smoothstep(uDimAfterU, uDimAfterU + 0.025, worldU);
    segDim = min(segDim, mix(1.0, uDimFactor, t));
  }
  float ndotv = abs(dot(normalize(vNormalW), normalize(vViewDirW)));
  float fresnel = pow(1.0 - ndotv, 2.35);
  float sliceDist = abs(worldU - uSliceU);
  float sliceGlow = exp(-sliceDist * sliceDist * 55.0) * 0.24 * uSliceGlowScale;
  float shimmer = 0.04 * sin(worldU * 42.0 - uTime * 1.4);
  float endCap = smoothstep(0.0, 0.04, vU) * smoothstep(1.0, 0.96, vU);
  float capBoost = (1.0 - endCap) * 0.28;
  vec3 col = mix(uBaseColor, uRimColor, clamp(fresnel * 0.85 + sliceGlow + capBoost, 0.0, 1.0));
  float alpha = clamp(uBaseAlpha + fresnel * uRimAlpha + sliceGlow * 0.55 + capBoost * 0.35 + shimmer, 0.02, 0.62) * uOpacityScale * segDim;
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

const FLARE_VERTEX = `
varying vec2 vUv;
varying vec3 vColor;
void main() {
  vUv = uv;
  #ifdef USE_INSTANCING_COLOR
    vColor = instanceColor;
  #else
    vColor = vec3(1.0);
  #endif
  vec4 mvCenter = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec3 s = vec3(
    length(vec3(instanceMatrix[0][0], instanceMatrix[0][1], instanceMatrix[0][2])),
    length(vec3(instanceMatrix[1][0], instanceMatrix[1][1], instanceMatrix[1][2])),
    1.0
  );
  vec4 mvPos = mvCenter + vec4(position.x * s.x, position.y * s.y, 0.0, 0.0);
  gl_Position = projectionMatrix * mvPos;
}
`;

const FLARE_FRAGMENT = `
varying vec2 vUv;
varying vec3 vColor;
void main() {
  vec2 d = (vUv - 0.5) * 2.0;
  float r = length(d);
  if (r > 1.0) discard;
  float core = exp(-r * r * 8.5) * 0.78;
  float halo = pow(max(0.0, 1.0 - r), 2.8) * 0.36;
  float crossRay = (exp(-abs(d.y) * 16.0) * exp(-abs(d.x) * 3.4) + exp(-abs(d.x) * 16.0) * exp(-abs(d.y) * 3.4)) * 0.34;
  float intensity = core + halo + crossRay;
  vec3 col = vColor * (0.78 + core * 0.36);
  gl_FragColor = vec4(col, clamp(intensity, 0.0, 0.72));
}
`;

function safeColor(hex: string | undefined, fallback: string): Color {
  const c = new Color();
  try {
    c.set(hex || fallback);
  } catch {
    c.set(fallback);
  }
  return c;
}

function deriveConduitColors(
  colorHex: string | undefined,
  theme: SpacetimeCanvasTheme,
  isSingleWorld: boolean,
): { base: Color; rim: Color; rib: Color; chevron: Color } {
  const isLight = theme === 'daylight';
  if (isSingleWorld) {
    return {
      base: new Color(isLight ? '#0369a1' : '#1d4ed8'),
      rim: new Color(isLight ? '#0284c7' : '#38bdf8'),
      rib: new Color(isLight ? '#0284c7' : '#38bdf8'),
      chevron: new Color(isLight ? '#0284c7' : '#7dd3fc'),
    };
  }
  const raw = safeColor(colorHex, '#38bdf8');
  const hsl = { h: 0, s: 0, l: 0 };
  raw.getHSL(hsl);
  if (isLight) {
    const rim = new Color().setHSL(hsl.h, Math.min(0.88, Math.max(0.45, hsl.s)), Math.min(0.42, Math.max(0.28, hsl.l * 0.72)));
    const base = new Color().setHSL(hsl.h, Math.min(0.82, Math.max(0.38, hsl.s * 0.9)), Math.min(0.32, Math.max(0.20, hsl.l * 0.55)));
    return { base, rim, rib: rim.clone(), chevron: rim.clone() };
  }
  const rim = new Color().setHSL(hsl.h, Math.min(0.95, Math.max(0.55, hsl.s)), Math.min(0.68, Math.max(0.50, hsl.l)));
  const base = new Color().setHSL(hsl.h, Math.min(0.88, Math.max(0.45, hsl.s * 0.88)), Math.min(0.28, Math.max(0.16, hsl.l * 0.42)));
  const chevron = new Color().setHSL(hsl.h, Math.min(0.95, Math.max(0.55, hsl.s)), Math.min(0.78, Math.max(0.60, hsl.l * 1.12)));
  return { base, rim, rib: rim.clone(), chevron };
}

function laneColor(lane: SpacetimeEventNode['lane'], masked: boolean | undefined, theme: SpacetimeCanvasTheme): Color {
  const isLight = theme === 'daylight';
  if (masked) return new Color(isLight ? ST3D_COLOR_MASKED_LIGHT : ST3D_COLOR_MASKED_DARK);
  if (lane === 'HARD') return new Color(isLight ? ST3D_COLOR_HARD_LIGHT : ST3D_COLOR_HARD_DARK);
  return new Color(isLight ? ST3D_COLOR_EVENT_LIGHT : ST3D_COLOR_EVENT_DARK);
}

function orgScaleFactor(weight: number, dissolved: boolean): number {
  if (dissolved) return 0.56;
  const norm = Math.max(0, Math.min(1, weight / 100));
  return 0.68 + norm * 1.24;
}

function clampUOnConduit(u: number, conduit: SpacetimeConduit | null): number {
  const uc = Math.max(0, Math.min(1, Number.isFinite(u) ? u : 0.5));
  if (!conduit || conduit.spinePoints.length < 2) return uc;
  const lo = conduit.spinePoints[0].u;
  const hi = conduit.spinePoints[conduit.spinePoints.length - 1].u;
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi - lo <= 1e-5) return lo;
  return Math.max(lo, Math.min(hi, uc));
}

function safeFrameUOnConduit(u: number, conduit: SpacetimeConduit | null): number {
  const uc = clampUOnConduit(u, conduit);
  if (!conduit || conduit.spinePoints.length < 2) return uc;
  const lo = conduit.spinePoints[0].u;
  const hi = conduit.spinePoints[conduit.spinePoints.length - 1].u;
  const span = hi - lo;
  if (span <= 0.008) return (lo + hi) * 0.5;
  const margin = Math.min(0.002, span * 0.1);
  return Math.max(lo + margin, Math.min(hi - margin, uc));
}

function effectiveFocusedId(model: SpacetimeSceneModel, state: Spacetime3DState): string | undefined {
  const wf = state.worldFilter;
  if (wf && wf !== 'all' && wf !== 'cross') {
    const match = model.conduits.find((c) => c.id === wf || c.worldKey === wf);
    if (match) return match.id;
  }
  return state.focusedConduitId;
}

export class SpacetimeSceneObjects {
  readonly root = new Group();
  private model: SpacetimeSceneModel;
  private theme: SpacetimeCanvasTheme;

  private readonly disposables: Array<{ dispose(): void }> = [];

  // Conduit & flow refs (mapped by conduit.id for M26 multi-world dynamic opacity & axial isolation)
  private readonly conduitMeshes = new Map<string, Mesh>();
  private readonly conduitMats = new Map<string, ShaderMaterial>();
  private conduitEntries: ConduitRenderMeta[] = [];
  private ribLines: LineSegments | null = null;
  private ribBasePos = new Float32Array(0);
  private ribVertU = new Float32Array(0);
  private ribPosAttr: BufferAttribute | null = null;
  private ribColAttr: BufferAttribute | null = null;
  private ribMaterial: LineBasicMaterial | null = null;
  private starMaterial: PointsMaterial | null = null;
  private chevronGeo: BufferGeometry | null = null;
  private chevronPosAttr: BufferAttribute | null = null;
  private chevronColAttr: BufferAttribute | null = null;
  private chevronMat: LineBasicMaterial | null = null;
  private totalChevronCount = 14;

  // M26 Portal rings (1 InstancedMesh) + Cross-world bridge arches & high-tier leak dashed filaments (1 LineSegments)
  private portalRingMetas: PortalRingMeta[] = [];
  private portalRingMesh: InstancedMesh | null = null;
  private portalRingMat: MeshStandardMaterial | null = null;
  private portalLineMetas: PortalLineMeta[] = [];
  private portalLines: LineSegments | null = null;
  private portalLineBasePos = new Float32Array(0);
  private portalLineBaseCol = new Float32Array(0);
  private portalLinePosAttr: BufferAttribute | null = null;
  private portalLineColAttr: BufferAttribute | null = null;
  private portalLineMat: LineBasicMaterial | null = null;

  // M27 Cross-world ripple pulse rings (1 InstancedMesh, 4 instances/arc) + transmission beams (1 LineSegments)
  private rippleArcMetas: RippleArcMeta[] = [];
  private readonly rippleSourceEventIds = new Set<string>();
  private rippleRingMesh: InstancedMesh | null = null;
  private rippleRingMat: MeshBasicMaterial | null = null;
  private rippleBeamLines: LineSegments | null = null;
  private rippleBeamBasePos = new Float32Array(0);
  private rippleBeamVertT = new Float32Array(0);
  private rippleBeamPosAttr: BufferAttribute | null = null;
  private rippleBeamColAttr: BufferAttribute | null = null;
  private rippleBeamMat: LineBasicMaterial | null = null;
  private lastRippleTimeSec = ST3D_DETERMINISTIC_RIPPLE_TIME;

  // Per-conduit live visual state caches (synced by applyVisualState, read by updateFlow)
  private readonly conduitVisMap = new Map<string, number>();
  private readonly conduitClipMinMap = new Map<string, number>();
  private readonly conduitClipMaxMap = new Map<string, number>();
  private readonly conduitDimBeforeMap = new Map<string, number>();
  private readonly conduitDimAfterMap = new Map<string, number>();
  private readonly conduitDimFactorMap = new Map<string, number>();

  // Slice plane refs
  private readonly sliceGroup = new Group();
  private sliceRingMat: LineBasicMaterial | null = null;
  private sliceDiscMat: MeshBasicMaterial | null = null;

  // Event instances
  private eventPos = new Float32Array(0);
  private eventInActiveMask = new Uint8Array(0);
  private eventRenderedMask = new Uint8Array(0);
  private entityInActiveMask = new Uint8Array(0);
  private eventCoreMesh: InstancedMesh | null = null;
  private eventCoreMat: MeshStandardMaterial | null = null;
  private eventFlareMesh: InstancedMesh | null = null;
  private eventFlareMat: ShaderMaterial | null = null;

  // Person & Org instances
  private personMetas: PersonInstanceMeta[] = [];
  private personMesh: InstancedMesh | null = null;
  private personMat: MeshStandardMaterial | null = null;
  private orgMetas: OrgInstanceMeta[] = [];
  private orgMesh: InstancedMesh | null = null;
  private orgMat: MeshStandardMaterial | null = null;

  // Edges
  private causalMetas: CausalEdgeMeta[] = [];
  private causalLines: LineSegments | null = null;
  private causalPosAttr: BufferAttribute | null = null;
  private causalColAttr: BufferAttribute | null = null;
  private causalArrowMesh: InstancedMesh | null = null;
  private causalArrowMat: MeshStandardMaterial | null = null;

  // Optional live hover target for crisp 3D luminous highlight
  private hoverTarget: { kind: 'event' | 'person' | 'organization'; id: string; stageIdx: number } | null = null;

  private partMetas: PartEdgeMeta[] = [];
  private partLines: LineSegments | null = null;
  private partPosAttr: BufferAttribute | null = null;
  private partColAttr: BufferAttribute | null = null;
  private readonly flareAllowed = new Set<number>();
  private readonly spotlightPersonKeep = new Set<number>();
  private readonly spotlightOrgKeep = new Set<number>();
  private readonly renderedPersonIdx = new Set<number>();
  private readonly renderedOrgIdx = new Set<number>();
  private lengthScale = 1.0;
  private lastAxialBlend = 0;
  private lastDimBg = new Color('#0f1d36');
  private lastStateSnapshot: Spacetime3DState | null = null;
  private visibleEventCount = 0;
  private clippedOutEventCount = 0;

  // Selected entity cross-time dashed trace + active stage halo
  private traceLine: Line | null = null;
  private traceMat: LineDashedMaterial | null = null;
  private activeStageHalo: Mesh | null = null;
  private activeStageHaloMat: MeshBasicMaterial | null = null;
  private lastSelectedTraceEntity: string | null = null;

  constructor(model: SpacetimeSceneModel, theme: SpacetimeCanvasTheme) {
    this.model = model;
    this.theme = theme;
    this.buildAll();
  }

  private isMultiWorldScene(): boolean {
    return Boolean(this.model.isMultiWorld && this.model.conduits.length > 1);
  }

  getConduitMesh(conduitId: string): Mesh | undefined {
    return this.conduitMeshes.get(conduitId);
  }

  getConduitMaterial(conduitId: string): ShaderMaterial | undefined {
    return this.conduitMats.get(conduitId);
  }

  getEventWorldPosition(idx: number, out: Vector3): Vector3 {
    const base = idx * 3;
    return out.set(this.eventPos[base] || 0, this.eventPos[base + 1] || 0, this.eventPos[base + 2] || 0);
  }

  getEntityStageWorldPosition(entityId: string, stageIdx: number, out: Vector3): boolean {
    for (const p of this.personMetas) {
      if (p.entityId === entityId && p.stageIdx === stageIdx) {
        out.set(p.x, p.y, p.z);
        return true;
      }
    }
    for (const o of this.orgMetas) {
      if (o.entityId === entityId && o.stageIdx === stageIdx) {
        out.set(o.x, o.y, o.z);
        return true;
      }
    }
    return false;
  }

  getCounts(): {
    eventCount: number;
    entityInstanceCount: number;
    edgeCount: number;
    axialBlend: number;
    visibleEventCount: number;
    clippedOutEventCount: number;
    renderedPersonCount: number;
    renderedOrgCount: number;
  } {
    return {
      eventCount: this.model.events.length,
      entityInstanceCount: this.personMetas.length + this.orgMetas.length,
      edgeCount: this.causalMetas.length,
      axialBlend: Math.round(this.lastAxialBlend * 1000) / 1000,
      visibleEventCount: this.visibleEventCount,
      clippedOutEventCount: this.clippedOutEventCount,
      renderedPersonCount: this.renderedPersonIdx.size,
      renderedOrgCount: this.renderedOrgIdx.size,
    };
  }

  private track<T extends { dispose(): void }>(obj: T): T {
    this.disposables.push(obj);
    return obj;
  }

  private primaryConduit(): SpacetimeConduit | null {
    return this.model.conduits[0] ?? null;
  }

  private conduitByIdExact(id: string): SpacetimeConduit | null {
    return this.model.conduits.find((c) => c.id === id) ?? null;
  }

  private conduitById(id: string): SpacetimeConduit | null {
    return this.conduitByIdExact(id) ?? this.primaryConduit();
  }

  private buildAll(): void {
    this.lengthScale = conduitLengthScaleForCount(this.model.events.length);
    this.buildStarfield();
    this.buildConduitsAndRibs();
    this.buildFlowChevrons();
    this.buildPortalsAndLinks();
    this.buildSliceLens();
    this.buildEventsAndEntities();
    this.buildEdges();
    this.buildRipples();
    this.buildSelectedTrace();
    this.applyTheme(this.theme);
  }

  setHoverTarget(target: { kind: 'event' | 'person' | 'organization'; id: string; stageIdx: number } | null): void {
    this.hoverTarget = target;
  }

  private buildStarfield(): void {
    const lengthScale = this.lengthScale;
    const radiusScale = Math.max(1, lengthScale * 0.72);
    const count = lengthScale > 5 ? 520 : 320;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = deterministicHash01(`starA:${i}`) * Math.PI * 2;
      const b = (deterministicHash01(`starB:${i}`) - 0.5) * Math.PI;
      const r = (13.0 + deterministicHash01(`starR:${i}`) * 26.0) * radiusScale;
      pos[i * 3] = Math.cos(b) * Math.cos(a) * r;
      pos[i * 3 + 1] = Math.sin(b) * r * 0.75;
      pos[i * 3 + 2] = Math.cos(b) * Math.sin(a) * r;
    }
    const geo = this.track(new BufferGeometry());
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    this.starMaterial = this.track(new PointsMaterial({
      size: Math.min(0.42, 0.065 * Math.pow(lengthScale, 0.45)),
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      color: new Color('#93c5fd'),
    }));
    const pts = new Points(geo, this.starMaterial);
    pts.frustumCulled = false;
    this.root.add(pts);
  }

  private buildConduitsAndRibs(): void {
    const isMulti = this.isMultiWorldScene();
    const ribVerts: number[] = [];
    const ribCols: number[] = [];
    const ribUs: number[] = [];

    const lengthScale = this.lengthScale;
    const sqrtScale = Math.sqrt(lengthScale);
    const baseTubeSegs = Math.min(320, Math.max(72, Math.round(72 * sqrtScale)));
    const baseRibSegs = Math.min(220, Math.max(48, Math.round(48 * sqrtScale)));
    const baseRingCount = Math.min(64, Math.max(15, Math.round(15 * sqrtScale)));
    const baseSpineSegs = Math.min(260, Math.max(60, Math.round(60 * sqrtScale)));

    this.conduitMeshes.clear();
    this.conduitMats.clear();
    this.conduitEntries = [];

    const pushSeg = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, uA: number, uB: number, col: Color) => {
      ribVerts.push(ax, ay, az, bx, by, bz);
      ribCols.push(col.r, col.g, col.b, col.r, col.g, col.b);
      ribUs.push(uA, uB);
    };

    for (const conduit of this.model.conduits) {
      const pts = conduit.spinePoints.map((p) => new Vector3(p.x, p.y, p.z));
      if (pts.length < 2) continue;

      const uStart = conduit.spinePoints[0].u;
      const uEnd = conduit.spinePoints[conduit.spinePoints.length - 1].u;
      const uSpan = Math.max(0.02, uEnd - uStart);
      const spanFrac = Math.max(0.25, Math.min(1, uSpan));

      const tubeSegs = Math.max(24, Math.round(baseTubeSegs * spanFrac));
      const ribSegs = Math.max(18, Math.round(baseRibSegs * spanFrac));
      const ringCount = Math.max(4, Math.round(baseRingCount * spanFrac));
      const spineSegs = Math.max(20, Math.round(baseSpineSegs * spanFrac));

      const curve = new CatmullRomCurve3(pts);
      const meanRad = conduit.spinePoints.reduce((s, p) => s + p.radius, 0) / conduit.spinePoints.length;
      const tubeGeo = this.track(new TubeGeometry(curve, tubeSegs, meanRad, 28, false));

      // Modulate tube vertices radially to match organic density breathing & branch-merge taper at each u
      const posAttr = tubeGeo.getAttribute('position') as BufferAttribute;
      const uvAttr = tubeGeo.getAttribute('uv') as BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        const uLocal = Math.max(0, Math.min(1, uvAttr.getX(i)));
        const uWorld = uStart + uLocal * uSpan;
        curve.getPointAt(uLocal, _pos);
        const targetRad = tubeRadiusAt(uWorld, conduit);
        const ratio = targetRad / Math.max(0.1, meanRad);
        const vx = posAttr.getX(i) - _pos.x;
        const vy = posAttr.getY(i) - _pos.y;
        const vz = posAttr.getZ(i) - _pos.z;
        posAttr.setXYZ(i, _pos.x + vx * ratio, _pos.y + vy * ratio, _pos.z + vz * ratio);
      }
      posAttr.needsUpdate = true;
      tubeGeo.computeVertexNormals();

      const palette = deriveConduitColors(conduit.colorHex, this.theme, !isMulti);
      const mat = this.track(new ShaderMaterial({
        vertexShader: CONDUIT_VERTEX,
        fragmentShader: CONDUIT_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        uniforms: {
          uBaseColor: { value: palette.base.clone() },
          uRimColor: { value: palette.rim.clone() },
          uBaseAlpha: { value: isMulti ? 0.042 : 0.045 },
          uRimAlpha: { value: isMulti ? 0.24 : 0.25 },
          uSliceU: { value: 0.5 },
          uTime: { value: 0 },
          uOpacityScale: { value: 1.0 },
          uStartU: { value: uStart },
          uEndU: { value: uEnd },
          uClipMinU: { value: -1.0 },
          uClipMaxU: { value: 2.0 },
          uDimBeforeU: { value: -1.0 },
          uDimAfterU: { value: 2.0 },
          uDimFactor: { value: 1.0 },
          uSliceGlowScale: { value: 1.0 },
        },
      }));
      const mesh = new Mesh(tubeGeo, mat);
      mesh.renderOrder = 1;
      this.root.add(mesh);

      this.conduitMeshes.set(conduit.id, mesh);
      this.conduitMats.set(conduit.id, mat);
      this.conduitVisMap.set(conduit.id, 1.0);
      this.conduitClipMinMap.set(conduit.id, -1.0);
      this.conduitClipMaxMap.set(conduit.id, 2.0);
      this.conduitDimBeforeMap.set(conduit.id, -1.0);
      this.conduitDimAfterMap.set(conduit.id, 2.0);
      this.conduitDimFactorMap.set(conduit.id, 1.0);

      const ribVertStart = ribVerts.length / 3;

      // Longitudinal ribs (8 streams along [uStart, uEnd])
      for (let r = 0; r < 8; r++) {
        const ang = (r / 8) * Math.PI * 2;
        for (let s = 0; s < ribSegs; s++) {
          const u0 = uStart + (s / ribSegs) * uSpan;
          const u1 = uStart + ((s + 1) / ribSegs) * uSpan;
          const a = offsetPointOnConduit(u0, ang, 1.004, conduit);
          const b = offsetPointOnConduit(u1, ang, 1.004, conduit);
          pushSeg(a.x, a.y, a.z, b.x, b.y, b.z, u0, u1, palette.rib);
        }
      }

      // Cross-section structural rings (including start & end glowing aperture rings)
      const ringSides = 36;
      for (let k = 0; k < ringCount; k++) {
        const u = ringCount <= 1 ? uStart : uStart + (k / (ringCount - 1)) * uSpan;
        for (let s = 0; s < ringSides; s++) {
          const a0 = (s / ringSides) * Math.PI * 2;
          const a1 = ((s + 1) / ringSides) * Math.PI * 2;
          const p0 = offsetPointOnConduit(u, a0, 1.008, conduit);
          const p1 = offsetPointOnConduit(u, a1, 1.008, conduit);
          pushSeg(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, u, u, palette.rib);
        }
      }

      // Center timeline spine
      for (let s = 0; s < spineSegs; s++) {
        const u0 = uStart + (s / spineSegs) * uSpan;
        const u1 = uStart + ((s + 1) / spineSegs) * uSpan;
        const a = spinePointAt(u0, conduit);
        const b = spinePointAt(u1, conduit);
        pushSeg(a.x, a.y, a.z, b.x, b.y, b.z, u0, u1, palette.rib);
      }

      const ribVertCount = (ribVerts.length / 3) - ribVertStart;
      this.conduitEntries.push({
        conduit,
        mesh,
        mat,
        uStart,
        uEnd,
        ribVertStart,
        ribVertCount,
        chevronStart: 0,
        chevronCount: 0,
        rimColor: palette.rim,
        ribColor: palette.rib,
        chevronColor: palette.chevron,
      });
    }

    if (ribVerts.length) {
      this.ribBasePos = new Float32Array(ribVerts);
      this.ribVertU = new Float32Array(ribUs);
      const ribGeo = this.track(new BufferGeometry());
      this.ribPosAttr = new BufferAttribute(new Float32Array(ribVerts), 3);
      if (isMulti) this.ribPosAttr.setUsage(DynamicDrawUsage);
      ribGeo.setAttribute('position', this.ribPosAttr);

      this.ribColAttr = new BufferAttribute(new Float32Array(ribCols), 3);
      if (isMulti) this.ribColAttr.setUsage(DynamicDrawUsage);
      ribGeo.setAttribute('color', this.ribColAttr);

      this.ribMaterial = this.track(new LineBasicMaterial({
        color: 0xffffff,
        vertexColors: true,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      }));
      this.ribLines = new LineSegments(ribGeo, this.ribMaterial);
      this.ribLines.frustumCulled = false;
      this.ribLines.renderOrder = 2;
      this.root.add(this.ribLines);
    }
  }

  private buildFlowChevrons(): void {
    const baseCount = Math.min(72, Math.max(14, Math.round(14 * Math.sqrt(this.lengthScale))));
    let cursor = 0;
    for (let i = 0; i < this.conduitEntries.length; i++) {
      const entry = this.conduitEntries[i];
      const uSpan = Math.max(0.1, entry.uEnd - entry.uStart);
      const count = i === 0
        ? baseCount
        : Math.max(5, Math.round(baseCount * 0.55 * Math.min(1, uSpan)));
      entry.chevronStart = cursor;
      entry.chevronCount = count;
      cursor += count;
    }
    this.totalChevronCount = Math.max(1, cursor);

    // 2 segments per chevron (left wing + right wing) -> 4 vertices per chevron (1 Draw Call total!)
    const posArr = new Float32Array(this.totalChevronCount * 4 * 3);
    const colArr = new Float32Array(this.totalChevronCount * 4 * 3);
    this.chevronGeo = this.track(new BufferGeometry());
    this.chevronPosAttr = new BufferAttribute(posArr, 3);
    this.chevronPosAttr.setUsage(DynamicDrawUsage);
    this.chevronGeo.setAttribute('position', this.chevronPosAttr);
    this.chevronColAttr = new BufferAttribute(colArr, 3);
    this.chevronColAttr.setUsage(DynamicDrawUsage);
    this.chevronGeo.setAttribute('color', this.chevronColAttr);

    this.chevronMat = this.track(new LineBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    }));
    const chevrons = new LineSegments(this.chevronGeo, this.chevronMat);
    chevrons.frustumCulled = false;
    chevrons.renderOrder = 3;
    this.root.add(chevrons);
    this.updateFlow(0);
  }

  private buildPortalsAndLinks(): void {
    const links = this.model.portalLinks || [];
    this.portalRingMetas = [];
    this.portalLineMetas = [];
    if (!links.length) return;

    const lineVerts: number[] = [];
    const lineCols: number[] = [];

    const addRing = (
      link: SpacetimePortalLink,
      targetConduit: SpacetimeConduit,
      otherConduitId: string,
      radiusMul: number,
      thicknessScale: number,
      baseColor: Color,
    ) => {
      const u = clampUOnConduit(link.atU, targetConduit);
      const sp = spinePointAt(u, targetConduit);
      const fr = spineFrameAt(safeFrameUOnConduit(u, targetConduit), targetConduit);
      const rad = tubeRadiusAt(u, targetConduit) * radiusMul;
      _basisN.set(fr.n.x, fr.n.y, fr.n.z);
      _basisB.set(fr.b.x, fr.b.y, fr.b.z);
      _basisT.set(fr.t.x, fr.t.y, fr.t.z);
      _mat4.makeBasis(_basisN, _basisB, _basisT);
      const quat = new Quaternion().setFromRotationMatrix(_mat4);
      this.portalRingMetas.push({
        linkId: link.id,
        kind: link.kind,
        conduitId: targetConduit.id,
        otherConduitId,
        u,
        x: sp.x,
        y: sp.y,
        z: sp.z,
        quat,
        radius: rad,
        thicknessScale,
        baseColor,
      });
    };

    const evalQuadBezier = (
      a: Vector3,
      ctrl: Vector3,
      b: Vector3,
      t: number,
      out: Vector3,
    ): Vector3 => {
      const mt = 1 - t;
      const w0 = mt * mt;
      const w1 = 2 * mt * t;
      const w2 = t * t;
      return out.set(
        a.x * w0 + ctrl.x * w1 + b.x * w2,
        a.y * w0 + ctrl.y * w1 + b.y * w2,
        a.z * w0 + ctrl.z * w1 + b.z * w2,
      );
    };

    for (const link of links) {
      const fromC = this.conduitByIdExact(link.fromConduitId);
      const toC = this.conduitByIdExact(link.toConduitId);
      const linkCol = safeColor(link.colorHex, '#38bdf8');

      if (link.kind === 'full_merge') {
        const target = toC ?? this.primaryConduit();
        if (target) {
          const ringCol = linkCol.clone().lerp(MERGE_RING_WHITE_GOLD, 0.48);
          addRing(link, target, link.fromConduitId, 1.12, 1.85, ringCol);
        }
        continue;
      }

      if (link.kind === 'split') {
        const target = fromC ?? this.primaryConduit();
        if (target) {
          const ringCol = linkCol.clone().lerp(SPLIT_RING_ICE, 0.28);
          addRing(link, target, link.toConduitId, 1.09, 1.55, ringCol);
        }
        continue;
      }

      if (link.kind === 'bridge_portal') {
        if (fromC) addRing(link, fromC, link.toConduitId, 1.07, 1.35, linkCol.clone());
        if (toC && toC.id !== fromC?.id) addRing(link, toC, link.fromConduitId, 1.07, 1.35, linkCol.clone());
      }

      if ((link.kind === 'bridge_portal' || link.kind === 'high_tier_leak') && fromC && toC && fromC.id !== toC.id) {
        const uA = clampUOnConduit(link.atU, fromC);
        const uB = clampUOnConduit(link.atU, toC);
        const spA = spinePointAt(uA, fromC);
        const spB = spinePointAt(uB, toC);
        const pA = new Vector3(spA.x, spA.y, spA.z);
        const pB = new Vector3(spB.x, spB.y, spB.z);
        _dir.subVectors(pB, pA);
        const chordLen = _dir.length();
        if (chordLen < 0.05) continue;
        _dir.multiplyScalar(1 / chordLen);

        // Compute stable upward arch lift perpendicular to chord
        _lift.copy(_up).addScaledVector(_dir, -_up.dot(_dir));
        if (_lift.lengthSq() < 1e-4) {
          const frA = spineFrameAt(safeFrameUOnConduit(uA, fromC), fromC);
          _lift.set(frA.b.x, frA.b.y, frA.b.z);
          _lift.addScaledVector(_dir, -_lift.dot(_dir));
        }
        if (_lift.lengthSq() < 1e-4) _lift.set(0, 0, 1);
        _lift.normalize();
        _side.crossVectors(_dir, _lift).normalize();

        const mid = new Vector3().addVectors(pA, pB).multiplyScalar(0.5);
        const vertStart = lineVerts.length / 3;
        const fromCol = safeColor(fromC.colorHex, '#38bdf8');
        const toCol = safeColor(toC.colorHex, '#38bdf8');
        const crestCol = linkCol.clone().lerp(PORTAL_CREST_WHITE, 0.36);

        if (link.kind === 'bridge_portal') {
          const archHeight = 1.8 * ST3D_BASE_RADIUS;
          const ctrl = mid.clone().addScaledVector(_lift, archHeight);
          const segs = 28;
          // Twin soft-glow rails for bridge_portal
          const railOffsets = [
            { side: 0.085, lift: 0.05, brightness: 1.0 },
            { side: -0.085, lift: -0.03, brightness: 0.78 },
          ];
          for (const rail of railOffsets) {
            for (let s = 0; s < segs; s++) {
              const t0 = s / segs;
              const t1 = (s + 1) / segs;
              evalQuadBezier(pA, ctrl, pB, t0, _pos);
              evalQuadBezier(pA, ctrl, pB, t1, _pos2);
              const env0 = Math.sin(t0 * Math.PI);
              const env1 = Math.sin(t1 * Math.PI);
              _pos.addScaledVector(_side, rail.side * (0.45 + 0.55 * env0)).addScaledVector(_lift, rail.lift * env0);
              _pos2.addScaledVector(_side, rail.side * (0.45 + 0.55 * env1)).addScaledVector(_lift, rail.lift * env1);
              lineVerts.push(_pos.x, _pos.y, _pos.z, _pos2.x, _pos2.y, _pos2.z);

              _col.copy(fromCol).lerp(toCol, t0).lerp(crestCol, env0 * 0.72).multiplyScalar(rail.brightness);
              _col3.copy(fromCol).lerp(toCol, t1).lerp(crestCol, env1 * 0.72).multiplyScalar(rail.brightness);
              lineCols.push(_col.r, _col.g, _col.b, _col3.r, _col3.g, _col3.b);
            }
          }
        } else {
          // high_tier_leak: dashed segmented micro-arc inside the same LineSegments batch
          const leakHeight = 0.72 * ST3D_BASE_RADIUS;
          const ctrl = mid.clone().addScaledVector(_lift, leakHeight);
          const dashCount = 16;
          const leakCol = linkCol.clone().lerp(SPLIT_RING_ICE, 0.25).multiplyScalar(0.84);
          for (let d = 0; d < dashCount; d++) {
            const t0 = (d + 0.12) / dashCount;
            const t1 = (d + 0.64) / dashCount;
            evalQuadBezier(pA, ctrl, pB, t0, _pos);
            evalQuadBezier(pA, ctrl, pB, t1, _pos2);
            lineVerts.push(_pos.x, _pos.y, _pos.z, _pos2.x, _pos2.y, _pos2.z);
            lineCols.push(leakCol.r, leakCol.g, leakCol.b, leakCol.r, leakCol.g, leakCol.b);
          }
        }

        const vertCount = (lineVerts.length / 3) - vertStart;
        if (vertCount > 0) {
          this.portalLineMetas.push({
            linkId: link.id,
            kind: link.kind,
            fromConduitId: fromC.id,
            toConduitId: toC.id,
            atU: link.atU,
            vertStart,
            vertCount,
          });
        }
      }
    }

    // 1. Batched Portal Rings InstancedMesh (1 DC total)
    if (this.portalRingMetas.length > 0) {
      const torusGeo = this.track(new TorusGeometry(1.0, 0.044, 12, 48));
      this.portalRingMat = this.track(new MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.20,
        metalness: 0.34,
        emissive: new Color('#334155'),
        emissiveIntensity: 0.56,
        transparent: true,
        opacity: 0.90,
        depthWrite: false,
      }));
      this.portalRingMesh = new InstancedMesh(torusGeo, this.portalRingMat, this.portalRingMetas.length);
      this.portalRingMesh.instanceMatrix.setUsage(DynamicDrawUsage);
      this.portalRingMesh.frustumCulled = false;
      this.portalRingMesh.renderOrder = 5;
      this.root.add(this.portalRingMesh);
    }

    // 2. Batched Bridge Arches + High-Tier Leak Filaments LineSegments (1 DC total)
    if (lineVerts.length > 0) {
      this.portalLineBasePos = new Float32Array(lineVerts);
      this.portalLineBaseCol = new Float32Array(lineCols);
      const geo = this.track(new BufferGeometry());
      this.portalLinePosAttr = new BufferAttribute(new Float32Array(lineVerts), 3);
      this.portalLinePosAttr.setUsage(DynamicDrawUsage);
      geo.setAttribute('position', this.portalLinePosAttr);
      this.portalLineColAttr = new BufferAttribute(new Float32Array(lineCols), 3);
      this.portalLineColAttr.setUsage(DynamicDrawUsage);
      geo.setAttribute('color', this.portalLineColAttr);
      this.portalLineMat = this.track(new LineBasicMaterial({
        color: 0xffffff,
        vertexColors: true,
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
      }));
      this.portalLines = new LineSegments(geo, this.portalLineMat);
      this.portalLines.frustumCulled = false;
      this.portalLines.renderOrder = 5;
      this.root.add(this.portalLines);
    }
  }

  private buildSliceLens(): void {
    // Translucent optical disc + bright primary ring + 2 subtle Gaussian falloff rings
    const discGeo = this.track(new RingGeometry(0.02, 1.0, 48));
    this.sliceDiscMat = this.track(new MeshBasicMaterial({
      color: new Color('#38bdf8'),
      transparent: true,
      opacity: 0.085,
      side: DoubleSide,
      depthWrite: false,
    }));
    const disc = new Mesh(discGeo, this.sliceDiscMat);
    disc.renderOrder = 4;
    this.sliceGroup.add(disc);

    // Build 3 concentric/flanking rings into ONE LineSegments
    const segs = 56;
    const verts: number[] = [];
    const addRing = (radius: number, zOff: number) => {
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        verts.push(
          Math.cos(a0) * radius, Math.sin(a0) * radius, zOff,
          Math.cos(a1) * radius, Math.sin(a1) * radius, zOff,
        );
      }
    };
    addRing(1.06, 0);
    addRing(1.01, -0.09);
    addRing(1.01, 0.09);

    const ringGeo = this.track(new BufferGeometry());
    ringGeo.setAttribute('position', new BufferAttribute(new Float32Array(verts), 3));
    this.sliceRingMat = this.track(new LineBasicMaterial({
      color: new Color('#38bdf8'),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    }));
    const rings = new LineSegments(ringGeo, this.sliceRingMat);
    rings.renderOrder = 5;
    this.sliceGroup.add(rings);
    this.root.add(this.sliceGroup);
  }

  private buildEventsAndEntities(): void {
    const events = this.model.events;
    const evCount = events.length;
    this.eventPos = new Float32Array(evCount * 3);
    this.eventInActiveMask = new Uint8Array(evCount);
    this.eventRenderedMask = new Uint8Array(evCount);
    this.eventInActiveMask.fill(1);
    this.eventRenderedMask.fill(1);
    this.entityInActiveMask = new Uint8Array(this.model.entities.length);
    this.entityInActiveMask.fill(1);
    const evIdxById = new Map<string, number>();

    for (let i = 0; i < evCount; i++) {
      const ev = events[i];
      evIdxById.set(ev.id, i);
      const conduit = this.conduitById(ev.conduitId);
      const p = offsetPointOnConduit(ev.u, ev.angle, ev.rad, conduit);
      this.eventPos[i * 3] = p.x;
      this.eventPos[i * 3 + 1] = p.y;
      this.eventPos[i * 3 + 2] = p.z;
    }

    if (evCount > 0) {
      // True lit 3D celestial sphere for events (high specular sheen + neutral soft emissive core)
      const coreGeo = this.track(new SphereGeometry(0.068, 16, 12));
      this.eventCoreMat = this.track(new MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.22,
        metalness: 0.08,
        emissive: new Color('#1a2438'),
        emissiveIntensity: 0.26,
      }));
      this.eventCoreMesh = new InstancedMesh(coreGeo, this.eventCoreMat, evCount);
      this.eventCoreMesh.instanceMatrix.setUsage(DynamicDrawUsage);
      this.eventCoreMesh.frustumCulled = false;
      this.eventCoreMesh.renderOrder = 7;
      this.root.add(this.eventCoreMesh);

      // Soft billboard star flare for focal events only (eliminates blinding dots on dense scenes)
      const quadGeo = this.track(new BufferGeometry());
      quadGeo.setAttribute('position', new BufferAttribute(new Float32Array([
        -0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0,
        -0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0,
      ]), 3));
      quadGeo.setAttribute('uv', new BufferAttribute(new Float32Array([
        0, 0, 1, 0, 1, 1,
        0, 0, 1, 1, 0, 1,
      ]), 2));
      this.eventFlareMat = this.track(new ShaderMaterial({
        vertexShader: FLARE_VERTEX,
        fragmentShader: FLARE_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }));
      this.eventFlareMesh = new InstancedMesh(quadGeo, this.eventFlareMat, evCount);
      this.eventFlareMesh.instanceMatrix.setUsage(DynamicDrawUsage);
      this.eventFlareMesh.frustumCulled = false;
      this.eventFlareMesh.renderOrder = 8;
      this.root.add(this.eventFlareMesh);
    }

    // Gather person & org stage instances + Event--Entity participation filaments
    this.personMetas = [];
    this.orgMetas = [];
    this.partMetas = [];

    for (let eIdx = 0; eIdx < this.model.entities.length; eIdx++) {
      const ent = this.model.entities[eIdx];
      const baseColor = new Color(ent.colorHex);
      for (let sIdx = 0; sIdx < ent.stages.length; sIdx++) {
        const st = ent.stages[sIdx];
        const conduit = this.conduitById(st.conduitId);
        const p = offsetPointOnConduit(st.u, st.angle, st.rad, conduit);
        const evIdx = evIdxById.get(st.eventId);
        const resolvedEvIdx = evIdx !== undefined ? evIdx : -1;
        if (ent.kind === 'organization') {
          this.orgMetas.push({
            entityId: ent.entityId,
            entityIdx: eIdx,
            stageIdx: sIdx,
            eventId: st.eventId,
            eventIdx: resolvedEvIdx,
            conduitId: st.conduitId,
            u: st.u,
            tick: st.tick,
            x: p.x,
            y: p.y,
            z: p.z,
            scaleWeight: st.scaleWeight ?? 26,
            dissolved: !!st.dissolved,
            color: baseColor,
            name: ent.name,
            when: st.when,
          });
        } else {
          this.personMetas.push({
            entityId: ent.entityId,
            entityIdx: eIdx,
            stageIdx: sIdx,
            eventId: st.eventId,
            eventIdx: resolvedEvIdx,
            conduitId: st.conduitId,
            u: st.u,
            tick: st.tick,
            x: p.x,
            y: p.y,
            z: p.z,
            color: baseColor,
            name: ent.name,
            when: st.when,
          });
        }

        if (evIdx !== undefined) {
          this.partMetas.push({
            eventIdx: evIdx,
            entityId: ent.entityId,
            u: st.u,
            ax: this.eventPos[evIdx * 3],
            ay: this.eventPos[evIdx * 3 + 1],
            az: this.eventPos[evIdx * 3 + 2],
            bx: p.x,
            by: p.y,
            bz: p.z,
            color: baseColor,
          });
        }
      }
    }

    if (this.personMetas.length > 0) {
      // Warm coral pearl/glass 3D sphere for ALL persons (clear lit highlight & shaded hemisphere)
      const pGeo = this.track(new SphereGeometry(0.058, 16, 12));
      this.personMat = this.track(new MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.34,
        metalness: 0.12,
        emissive: new Color('#3b1806'),
        emissiveIntensity: 0.22,
      }));
      this.personMesh = new InstancedMesh(pGeo, this.personMat, this.personMetas.length);
      this.personMesh.instanceMatrix.setUsage(DynamicDrawUsage);
      this.personMesh.frustumCulled = false;
      this.personMesh.renderOrder = 6;
      this.root.add(this.personMesh);
    }

    if (this.orgMetas.length > 0) {
      // Faceted emerald-cyan 3D space diamond prism for ALL organizations (flatShading: true!)
      const oGeo = this.track(new OctahedronGeometry(0.082, 0));
      this.orgMat = this.track(new MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.22,
        metalness: 0.28,
        flatShading: true,
        emissive: new Color('#052e2b'),
        emissiveIntensity: 0.26,
      }));
      this.orgMesh = new InstancedMesh(oGeo, this.orgMat, this.orgMetas.length);
      this.orgMesh.instanceMatrix.setUsage(DynamicDrawUsage);
      this.orgMesh.frustumCulled = false;
      this.orgMesh.renderOrder = 6;
      this.root.add(this.orgMesh);
    }
  }

  private buildEdges(): void {
    const evIdxById = new Map<string, number>();
    for (let i = 0; i < this.model.events.length; i++) evIdxById.set(this.model.events[i].id, i);

    this.causalMetas = [];
    for (const edge of this.model.causalEdges) {
      const a = evIdxById.get(edge.from);
      const b = evIdxById.get(edge.to);
      if (a === undefined || b === undefined) continue;
      this.causalMetas.push({
        fromIdx: a,
        toIdx: b,
        ax: this.eventPos[a * 3],
        ay: this.eventPos[a * 3 + 1],
        az: this.eventPos[a * 3 + 2],
        bx: this.eventPos[b * 3],
        by: this.eventPos[b * 3 + 1],
        bz: this.eventPos[b * 3 + 2],
        kind: edge.kind,
        midU: (this.model.events[a].u + this.model.events[b].u) * 0.5,
        crossConduit: Boolean(edge.crossConduit),
      });
    }

    if (this.causalMetas.length > 0) {
      const pos = new Float32Array(this.causalMetas.length * 6);
      const col = new Float32Array(this.causalMetas.length * 6);
      for (let i = 0; i < this.causalMetas.length; i++) {
        const m = this.causalMetas[i];
        const o = i * 6;
        pos[o] = m.ax;
        pos[o + 1] = m.ay;
        pos[o + 2] = m.az;
        pos[o + 3] = m.bx;
        pos[o + 4] = m.by;
        pos[o + 5] = m.bz;
      }
      const geo = this.track(new BufferGeometry());
      this.causalPosAttr = new BufferAttribute(pos, 3);
      this.causalPosAttr.setUsage(DynamicDrawUsage);
      geo.setAttribute('position', this.causalPosAttr);
      this.causalColAttr = new BufferAttribute(col, 3);
      this.causalColAttr.setUsage(DynamicDrawUsage);
      geo.setAttribute('color', this.causalColAttr);
      const mat = this.track(new LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }));
      this.causalLines = new LineSegments(geo, mat);
      this.causalLines.frustumCulled = false;
      this.causalLines.renderOrder = 4;
      this.root.add(this.causalLines);

      // Lit 3D faceted directional arrowheads (pure Event -> Event causal direction)
      const coneGeo = this.track(new ConeGeometry(0.030, 0.098, 10));
      this.causalArrowMat = this.track(new MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.30,
        metalness: 0.20,
        flatShading: true,
      }));
      this.causalArrowMesh = new InstancedMesh(coneGeo, this.causalArrowMat, this.causalMetas.length);
      this.causalArrowMesh.instanceMatrix.setUsage(DynamicDrawUsage);
      this.causalArrowMesh.frustumCulled = false;
      this.causalArrowMesh.renderOrder = 5;
      this.root.add(this.causalArrowMesh);
    }

    if (this.partMetas.length > 0) {
      const pos = new Float32Array(this.partMetas.length * 6);
      const col = new Float32Array(this.partMetas.length * 6);
      for (let i = 0; i < this.partMetas.length; i++) {
        const m = this.partMetas[i];
        const o = i * 6;
        pos[o] = m.ax;
        pos[o + 1] = m.ay;
        pos[o + 2] = m.az;
        pos[o + 3] = m.bx;
        pos[o + 4] = m.by;
        pos[o + 5] = m.bz;
      }
      const geo = this.track(new BufferGeometry());
      this.partPosAttr = new BufferAttribute(pos, 3);
      this.partPosAttr.setUsage(DynamicDrawUsage);
      geo.setAttribute('position', this.partPosAttr);
      this.partColAttr = new BufferAttribute(col, 3);
      this.partColAttr.setUsage(DynamicDrawUsage);
      geo.setAttribute('color', this.partColAttr);
      const mat = this.track(new LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      }));
      this.partLines = new LineSegments(geo, mat);
      this.partLines.frustumCulled = false;
      this.partLines.renderOrder = 4;
      this.root.add(this.partLines);
    }
  }

  private buildRipples(): void {
    this.rippleArcMetas = [];
    this.rippleSourceEventIds.clear();
    this.rippleRingMesh = null;
    this.rippleRingMat = null;
    this.rippleBeamLines = null;
    this.rippleBeamPosAttr = null;
    this.rippleBeamColAttr = null;
    this.rippleBeamMat = null;
    this.rippleBeamBasePos = new Float32Array(0);
    this.rippleBeamVertT = new Float32Array(0);

    // Strictly 0 created meshes & 0 draw calls in single-world or when no rippleArcs exist
    const arcs = this.model.rippleArcs;
    if (!this.isMultiWorldScene() || !arcs || arcs.length === 0) return;

    const evIdxById = new Map<string, number>();
    for (let i = 0; i < this.model.events.length; i++) {
      evIdxById.set(this.model.events[i].id, i);
    }

    const evalQuadBezier = (a: Vector3, ctrl: Vector3, b: Vector3, t: number, out: Vector3): Vector3 => {
      const mt = 1 - t;
      const w0 = mt * mt;
      const w1 = 2 * mt * t;
      const w2 = t * t;
      return out.set(
        a.x * w0 + ctrl.x * w1 + b.x * w2,
        a.y * w0 + ctrl.y * w1 + b.y * w2,
        a.z * w0 + ctrl.z * w1 + b.z * w2,
      );
    };

    const resolveRippleColors = (arc: SpacetimeRippleArc): { dark: Color; light: Color } => {
      const darkFallback =
        arc.linkKind === 'high_tier_leak'
          ? '#c084fc'
          : arc.radius === 'global'
            ? '#facc15'
            : arc.radius === 'regional'
              ? '#22d3ee'
              : '#38bdf8';
      const dark = safeColor(arc.colorHex, darkFallback);
      const light =
        arc.linkKind === 'high_tier_leak'
          ? RIPPLE_LEAK_LIGHT.clone()
          : arc.radius === 'global'
            ? RIPPLE_GLOBAL_LIGHT.clone()
            : arc.radius === 'regional'
              ? RIPPLE_REGIONAL_LIGHT.clone()
              : RIPPLE_LOCAL_LIGHT.clone();
      return { dark, light };
    };

    // Count duplicate emitters at the same source event or target arrival spot to prevent additive white-out
    const sourceKeyCounts = new Map<string, number>();
    const targetKeyCounts = new Map<string, number>();
    const validArcs: Array<{
      arc: SpacetimeRippleArc;
      fromC: SpacetimeConduit;
      toC: SpacetimeConduit;
      srcKey: string;
      dstKey: string;
    }> = [];

    for (const arc of arcs) {
      const fromC = this.conduitByIdExact(arc.fromConduitId) ?? this.primaryConduit();
      const toC = this.conduitByIdExact(arc.toConduitId) ?? this.primaryConduit();
      if (!fromC || !toC) continue;
      const srcKey = `${arc.sourceEventId}|${fromC.id}`;
      const dstKey = `${toC.id}|${Math.round(clampUOnConduit(arc.arrivalU, toC) * 1000)}`;
      sourceKeyCounts.set(srcKey, (sourceKeyCounts.get(srcKey) || 0) + 1);
      targetKeyCounts.set(dstKey, (targetKeyCounts.get(dstKey) || 0) + 1);
      validArcs.push({ arc, fromC, toC, srcKey, dstKey });
    }
    if (!validArcs.length) return;

    const sourceKeyRanks = new Map<string, number>();
    const targetKeyRanks = new Map<string, number>();
    const beamVerts: number[] = [];
    const beamTs: number[] = [];

    for (const item of validArcs) {
      const { arc, fromC, toC, srcKey, dstKey } = item;
      const srcEvIdx = evIdxById.get(arc.sourceEventId) ?? -1;
      const srcU = clampUOnConduit(arc.sourceU, fromC);
      const rawDstU = clampUOnConduit(arc.arrivalU, toC);
      const sameConduit = fromC.id === toC.id;
      const conduitSpan = Math.max(0.05, fromC.endU - fromC.startU);
      const minSameSpan = Math.min(0.06, Math.max(0.024, conduitSpan * 0.032));
      let dstU = rawDstU;
      if (sameConduit && Math.abs(dstU - srcU) < minSameSpan) {
        dstU = srcU + minSameSpan <= fromC.endU - 0.004
          ? srcU + minSameSpan
          : Math.max(fromC.startU + 0.004, srcU - minSameSpan);
      }

      let srcX: number;
      let srcY: number;
      let srcZ: number;
      if (srcEvIdx >= 0) {
        srcX = this.eventPos[srcEvIdx * 3];
        srcY = this.eventPos[srcEvIdx * 3 + 1];
        srcZ = this.eventPos[srcEvIdx * 3 + 2];
      } else {
        const spSrc = spinePointAt(srcU, fromC);
        srcX = spSrc.x;
        srcY = spSrc.y;
        srcZ = spSrc.z;
      }

      const frSrc = spineFrameAt(safeFrameUOnConduit(srcU, fromC), fromC);
      _basisN.set(frSrc.n.x, frSrc.n.y, frSrc.n.z);
      _basisB.set(frSrc.b.x, frSrc.b.y, frSrc.b.z);
      _basisT.set(frSrc.t.x, frSrc.t.y, frSrc.t.z);
      _mat4.makeBasis(_basisN, _basisB, _basisT);
      // Gently tilt radial shockwave rings off the rigid conduit rib plane so they read clearly as outward pulses around the star-core.
      const srcTilt = new Quaternion().setFromAxisAngle(_basisN, RIPPLE_WAVE_TILT_RAD);
      const srcQuat = new Quaternion().setFromRotationMatrix(_mat4).premultiply(srcTilt);
      const srcTubeRadius = tubeRadiusAt(srcU, fromC);

      const spDst = spinePointAt(dstU, toC);
      const frDst = spineFrameAt(safeFrameUOnConduit(dstU, toC), toC);
      _basisN.set(frDst.n.x, frDst.n.y, frDst.n.z);
      _basisB.set(frDst.b.x, frDst.b.y, frDst.b.z);
      _basisT.set(frDst.t.x, frDst.t.y, frDst.t.z);
      _mat4.makeBasis(_basisN, _basisB, _basisT);
      const dstTilt = new Quaternion().setFromAxisAngle(_basisN, -RIPPLE_WAVE_TILT_RAD);
      const dstQuat = new Quaternion().setFromRotationMatrix(_mat4).premultiply(dstTilt);
      const dstTubeRadius = tubeRadiusAt(dstU, toC);

      const hLift = deterministicHash01(`ripLift:${arc.id}`);
      const hSide = deterministicHash01(`ripSide:${arc.id}`);

      // Build graceful arched transmission filament:
      // - Cross-conduit: rises smoothly across empty space between source & target conduits.
      // - Same-conduit (merged trunk): lifts cleanly just outside the conduit wall along a fanned radial plane toward the arrival point.
      const pA = new Vector3(srcX, srcY, srcZ);
      let pB = new Vector3(spDst.x, spDst.y, spDst.z);
      if (sameConduit) {
        const wallAngle = (hSide - 0.5) * 1.45; // spread cleanly across upper/side outer wall without crossing centerline
        const cosA = Math.cos(wallAngle);
        const sinA = Math.sin(wallAngle);
        _lift.set(
          frDst.b.x * cosA + frDst.n.x * sinA,
          frDst.b.y * cosA + frDst.n.y * sinA,
          frDst.b.z * cosA + frDst.n.z * sinA,
        );
        if (_lift.lengthSq() < 1e-4) _lift.set(0, 1, 0);
        else _lift.normalize();
        // Anchor landing point near the conduit wall so the filament & arrival pulse ring stay clearly visible outside the crowded centerline.
        pB = new Vector3(
          spDst.x + _lift.x * dstTubeRadius * 0.46,
          spDst.y + _lift.y * dstTubeRadius * 0.46,
          spDst.z + _lift.z * dstTubeRadius * 0.46,
        );
        _dir.subVectors(pB, pA);
        const cLen = _dir.length();
        if (cLen >= 1e-4) {
          _dir.multiplyScalar(1 / cLen);
          _side.crossVectors(_dir, _lift).normalize();
        } else {
          _side.set(frSrc.n.x, frSrc.n.y, frSrc.n.z).normalize();
        }
      } else {
        _dir.subVectors(pB, pA);
        const chordLen = _dir.length();
        if (chordLen >= 1e-4) {
          _dir.multiplyScalar(1 / chordLen);
          _lift.copy(_up).addScaledVector(_dir, -_up.dot(_dir));
          if (_lift.lengthSq() < 1e-4) {
            _lift.set(frSrc.b.x, frSrc.b.y, frSrc.b.z);
            _lift.addScaledVector(_dir, -_lift.dot(_dir));
          }
          if (_lift.lengthSq() < 1e-4) _lift.set(0, 0, 1);
          _lift.normalize();
          _side.crossVectors(_dir, _lift).normalize();
        } else {
          _lift.set(frSrc.b.x, frSrc.b.y, frSrc.b.z).normalize();
          _side.set(frSrc.n.x, frSrc.n.y, frSrc.n.z).normalize();
        }
      }

      const chordLenFinal = pA.distanceTo(pB);
      const archHeight = sameConduit
        ? srcTubeRadius * (1.26 + hLift * 0.28)
        : arc.linkKind === 'high_tier_leak'
          ? ST3D_BASE_RADIUS * (1.18 + (hLift - 0.5) * 0.24)
          : Math.max(ST3D_BASE_RADIUS * 2.05, Math.min(ST3D_BASE_RADIUS * 3.1, chordLenFinal * 0.26))
            + (hLift - 0.5) * 0.42;
      const sideOffset = sameConduit ? (hSide - 0.5) * srcTubeRadius * 0.28 : (hSide - 0.5) * 0.52;
      const ctrl = new Vector3()
        .addVectors(pA, pB)
        .multiplyScalar(0.5)
        .addScaledVector(_lift, archHeight)
        .addScaledVector(_side, sideOffset);

      const beamVertStart = beamVerts.length / 3;
      const isDashedBeam = arc.linkKind === 'high_tier_leak' || Boolean(arc.isPreview);
      for (let s = 0; s < RIPPLE_BEAM_SEGS; s++) {
        // High-tier leak and read-only spoiler preview arcs use crisp alternating dashed segments.
        if (isDashedBeam && (s % 2 === 1)) continue;
        const t0 = s / RIPPLE_BEAM_SEGS;
        const t1 = (s + 1) / RIPPLE_BEAM_SEGS;
        evalQuadBezier(pA, ctrl, pB, t0, _pos);
        evalQuadBezier(pA, ctrl, pB, t1, _pos2);
        beamVerts.push(_pos.x, _pos.y, _pos.z, _pos2.x, _pos2.y, _pos2.z);
        beamTs.push(t0, t1);
      }
      const beamVertCount = (beamVerts.length / 3) - beamVertStart;

      const sameSourceRank = sourceKeyRanks.get(srcKey) || 0;
      sourceKeyRanks.set(srcKey, sameSourceRank + 1);
      const sameTargetRank = targetKeyRanks.get(dstKey) || 0;
      targetKeyRanks.set(dstKey, sameTargetRank + 1);

      const cols = resolveRippleColors(arc);
      this.rippleSourceEventIds.add(arc.sourceEventId);
      this.rippleArcMetas.push({
        id: arc.id,
        sourceEventId: arc.sourceEventId,
        sourceEventIdx: srcEvIdx,
        fromConduitId: fromC.id,
        toConduitId: toC.id,
        sourceU: srcU,
        arrivalU: dstU,
        radius: arc.radius,
        linkKind: arc.linkKind,
        srcX,
        srcY,
        srcZ,
        srcQuat,
        srcTubeRadius,
        dstX: pB.x,
        dstY: pB.y,
        dstZ: pB.z,
        dstQuat,
        dstTubeRadius,
        baseColorDark: cols.dark,
        baseColorLight: cols.light,
        beamPhaseOffset: sameSourceRank === 0 ? 0 : (deterministicHash01(`ripPh:${arc.id}`) - 0.5) * 0.12,
        sameSourceCount: sourceKeyCounts.get(srcKey) || 1,
        sameSourceRank,
        sameTargetCount: targetKeyCounts.get(dstKey) || 1,
        sameTargetRank,
        beamVertStart,
        beamVertCount,
        isPreview: Boolean(arc.isPreview),
        isSameConduit: sameConduit,
      });
    }

    if (!this.rippleArcMetas.length) return;

    // 1. Batched Expanding Pulse Ripple Rings (1 InstancedMesh, 4 slim radial shockwave instances/arc)
    const torusGeo = this.track(new TorusGeometry(1.0, 0.015, 8, 48));
    const isLight = this.theme === 'daylight';
    this.rippleRingMat = this.track(new MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: isLight ? 0.66 : 0.68,
      depthWrite: false,
      blending: isLight ? NormalBlending : AdditiveBlending,
    }));
    const ringCount = this.rippleArcMetas.length * 4;
    this.rippleRingMesh = new InstancedMesh(torusGeo, this.rippleRingMat, ringCount);
    this.rippleRingMesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.rippleRingMesh.frustumCulled = false;
    this.rippleRingMesh.renderOrder = 8;
    _pos.set(0, 0, 0);
    _quat.identity();
    _scale.set(0, 0, 0);
    _mat4.compose(_pos, _quat, _scale);
    _col.setRGB(0, 0, 0);
    for (let i = 0; i < ringCount; i++) {
      this.rippleRingMesh.setMatrixAt(i, _mat4);
      this.rippleRingMesh.setColorAt(i, _col);
    }
    this.rippleRingMesh.instanceMatrix.needsUpdate = true;
    if (this.rippleRingMesh.instanceColor) this.rippleRingMesh.instanceColor.needsUpdate = true;
    this.root.add(this.rippleRingMesh);

    // 2. Batched Cross-Conduit Transmission Beams (1 LineSegments with dynamic vertex colors)
    if (beamVerts.length > 0) {
      this.rippleBeamBasePos = new Float32Array(beamVerts);
      this.rippleBeamVertT = new Float32Array(beamTs);
      const beamGeo = this.track(new BufferGeometry());
      this.rippleBeamPosAttr = new BufferAttribute(new Float32Array(beamVerts), 3);
      this.rippleBeamPosAttr.setUsage(DynamicDrawUsage);
      beamGeo.setAttribute('position', this.rippleBeamPosAttr);
      this.rippleBeamColAttr = new BufferAttribute(new Float32Array(beamVerts.length), 3);
      this.rippleBeamColAttr.setUsage(DynamicDrawUsage);
      beamGeo.setAttribute('color', this.rippleBeamColAttr);
      this.rippleBeamMat = this.track(new LineBasicMaterial({
        color: 0xffffff,
        vertexColors: true,
        transparent: true,
        opacity: isLight ? 0.88 : 0.86,
        depthWrite: false,
      }));
      this.rippleBeamLines = new LineSegments(beamGeo, this.rippleBeamMat);
      this.rippleBeamLines.frustumCulled = false;
      this.rippleBeamLines.renderOrder = 6;
      this.root.add(this.rippleBeamLines);
    }
  }

  private buildSelectedTrace(): void {
    const geo = this.track(new BufferGeometry());
    this.traceMat = this.track(new LineDashedMaterial({
      color: new Color('#fbbf24'),
      dashSize: 0.14,
      gapSize: 0.08,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    }));
    this.traceLine = new Line(geo, this.traceMat);
    this.traceLine.visible = false;
    this.traceLine.frustumCulled = false;
    this.traceLine.renderOrder = 9;
    this.root.add(this.traceLine);

    const haloGeo = this.track(new TorusGeometry(0.15, 0.018, 12, 32));
    this.activeStageHaloMat = this.track(new MeshBasicMaterial({
      color: new Color('#fbbf24'),
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    }));
    this.activeStageHalo = new Mesh(haloGeo, this.activeStageHaloMat);
    this.activeStageHalo.visible = false;
    this.activeStageHalo.renderOrder = 10;
    this.root.add(this.activeStageHalo);
  }

  applyTheme(theme: SpacetimeCanvasTheme): void {
    this.theme = theme;
    const isLight = theme === 'daylight';
    const isMulti = this.isMultiWorldScene();
    this.lastDimBg.set(isLight ? '#cbd5e1' : '#0f1d36');

    for (const entry of this.conduitEntries) {
      const palette = deriveConduitColors(entry.conduit.colorHex, theme, !isMulti);
      entry.rimColor.copy(palette.rim);
      entry.ribColor.copy(palette.rib);
      entry.chevronColor.copy(palette.chevron);
      entry.mat.uniforms.uBaseColor.value.copy(palette.base);
      entry.mat.uniforms.uRimColor.value.copy(palette.rim);
      entry.mat.uniforms.uBaseAlpha.value = isLight ? (isMulti ? 0.055 : 0.06) : (isMulti ? 0.042 : 0.045);
      entry.mat.uniforms.uRimAlpha.value = isLight ? (isMulti ? 0.27 : 0.28) : (isMulti ? 0.24 : 0.25);
    }

    if (this.ribMaterial) {
      this.ribMaterial.opacity = isLight ? 0.22 : 0.16;
    }
    if (this.ribColAttr && !isMulti) {
      const ribCol = new Color(isLight ? '#0284c7' : '#38bdf8');
      const arr = this.ribColAttr.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] = ribCol.r;
        arr[i + 1] = ribCol.g;
        arr[i + 2] = ribCol.b;
      }
      this.ribColAttr.needsUpdate = true;
    }

    if (this.starMaterial) {
      this.starMaterial.color.set(isLight ? '#64748b' : '#93c5fd');
      this.starMaterial.opacity = isLight ? 0.28 : 0.44;
    }
    if (this.chevronMat) {
      this.chevronMat.opacity = isLight ? 0.56 : 0.44;
    }
    if (this.portalRingMat) {
      this.portalRingMat.emissive.set(isLight ? '#1e293b' : '#334155');
      this.portalRingMat.emissiveIntensity = isLight ? 0.22 : 0.56;
      this.portalRingMat.opacity = isLight ? 0.92 : 0.90;
    }
    if (this.portalLineMat) {
      this.portalLineMat.opacity = isLight ? 0.90 : 0.86;
    }
    if (this.rippleRingMat) {
      this.rippleRingMat.blending = isLight ? NormalBlending : AdditiveBlending;
      this.rippleRingMat.opacity = isLight ? 0.66 : 0.68;
      this.rippleRingMat.needsUpdate = true;
    }
    if (this.rippleBeamMat) {
      this.rippleBeamMat.opacity = isLight ? 0.88 : 0.86;
    }
    if (this.sliceRingMat) {
      this.sliceRingMat.color.set(isLight ? '#0284c7' : '#38bdf8');
    }
    if (this.sliceDiscMat) {
      this.sliceDiscMat.color.set(isLight ? '#0284c7' : '#38bdf8');
      this.sliceDiscMat.opacity = isLight ? 0.11 : 0.085;
    }
    if (this.eventFlareMat) {
      this.eventFlareMat.blending = isLight ? NormalBlending : AdditiveBlending;
      this.eventFlareMat.needsUpdate = true;
    }
    if (this.eventCoreMat) {
      this.eventCoreMat.emissive.set(isLight ? '#1e293b' : '#1a2438');
      this.eventCoreMat.emissiveIntensity = isLight ? 0.12 : 0.26;
    }
    if (this.personMat) {
      this.personMat.emissiveIntensity = isLight ? 0.08 : 0.22;
    }
    if (this.orgMat) {
      this.orgMat.emissiveIntensity = isLight ? 0.10 : 0.26;
    }

    if (this.lastStateSnapshot) {
      this.refreshRibsVisual();
      this.updateRipples(this.lastRippleTimeSec, this.lastAxialBlend);
    }
  }

  private refreshRibsVisual(): void {
    if (!this.ribPosAttr || !this.ribColAttr || !this.ribBasePos.length) return;
    const isMulti = this.isMultiWorldScene();
    if (!isMulti) return;

    const posArr = this.ribPosAttr.array as Float32Array;
    const colArr = this.ribColAttr.array as Float32Array;
    const basePos = this.ribBasePos;
    const vertU = this.ribVertU;
    const dimBg = this.lastDimBg;

    let anyVisible = false;
    for (const entry of this.conduitEntries) {
      const cid = entry.conduit.id;
      const vis = this.conduitVisMap.get(cid) ?? 1.0;
      const clipMin = this.conduitClipMinMap.get(cid) ?? -1.0;
      const clipMax = this.conduitClipMaxMap.get(cid) ?? 2.0;
      const dimBefore = this.conduitDimBeforeMap.get(cid) ?? -1.0;
      const dimAfter = this.conduitDimAfterMap.get(cid) ?? 2.0;
      const dimFactor = this.conduitDimFactorMap.get(cid) ?? 1.0;
      const vStart = entry.ribVertStart;
      const vEnd = vStart + entry.ribVertCount;

      if (vis <= 0.008) {
        posArr.fill(0, vStart * 3, vEnd * 3);
        colArr.fill(0, vStart * 3, vEnd * 3);
        continue;
      }

      // Iterate pairs of vertices (segments) so a clipped segment cleanly collapses both endpoints
      for (let v = vStart; v < vEnd; v += 2) {
        const u0 = vertU[v];
        const u1 = vertU[v + 1];
        const o0 = v * 3;
        const o1 = (v + 1) * 3;
        if (u0 < clipMin || u1 < clipMin || u0 > clipMax || u1 > clipMax) {
          posArr[o0] = 0; posArr[o0 + 1] = 0; posArr[o0 + 2] = 0;
          posArr[o1] = 0; posArr[o1 + 1] = 0; posArr[o1 + 2] = 0;
          colArr[o0] = 0; colArr[o0 + 1] = 0; colArr[o0 + 2] = 0;
          colArr[o1] = 0; colArr[o1 + 1] = 0; colArr[o1 + 2] = 0;
          continue;
        }
        anyVisible = true;
        posArr[o0] = basePos[o0]; posArr[o0 + 1] = basePos[o0 + 1]; posArr[o0 + 2] = basePos[o0 + 2];
        posArr[o1] = basePos[o1]; posArr[o1 + 1] = basePos[o1 + 1]; posArr[o1 + 2] = basePos[o1 + 2];

        const uMid = (u0 + u1) * 0.5;
        let segFactor = vis;
        if (dimBefore > 0 && uMid < dimBefore) segFactor *= dimFactor;
        if (dimAfter < 1 && uMid > dimAfter) segFactor *= dimFactor;
        _col.copy(dimBg).lerp(entry.ribColor, Math.min(1, segFactor));
        colArr[o0] = _col.r; colArr[o0 + 1] = _col.g; colArr[o0 + 2] = _col.b;
        colArr[o1] = _col.r; colArr[o1 + 1] = _col.g; colArr[o1 + 2] = _col.b;
      }
    }

    this.ribPosAttr.needsUpdate = true;
    this.ribColAttr.needsUpdate = true;
    if (this.ribLines) this.ribLines.visible = anyVisible;
  }

  /** Advance subtle forward flow chevrons across every conduit's [startU, endU], plus smooth ripple pulses when active. */
  updateFlow(timeSec: number, axialBlend = this.lastAxialBlend, rippleTimeSec = timeSec): void {
    if (!this.chevronPosAttr || !this.chevronColAttr) return;
    const isMulti = this.isMultiWorldScene();
    if (this.chevronMat) {
      const baseOp = this.theme === 'daylight' ? 0.56 : 0.44;
      this.chevronMat.opacity = baseOp * Math.max(0.04, 1 - Math.max(0, Math.min(1, axialBlend)) * 0.92);
    }

    const posArr = this.chevronPosAttr.array as Float32Array;
    const colArr = this.chevronColAttr.array as Float32Array;
    const speed = 0.028 / Math.max(1, Math.pow(this.lengthScale, 0.72));
    const wing = 0.13;
    const back = 0.15;
    const dimBg = this.lastDimBg;

    for (const entry of this.conduitEntries) {
      const conduit = entry.conduit;
      const cid = conduit.id;
      const vis = isMulti ? (this.conduitVisMap.get(cid) ?? 1.0) : 1.0;
      const clipMin = isMulti ? (this.conduitClipMinMap.get(cid) ?? -1.0) : -1.0;
      const clipMax = isMulti ? (this.conduitClipMaxMap.get(cid) ?? 2.0) : 2.0;
      const dimBefore = isMulti ? (this.conduitDimBeforeMap.get(cid) ?? -1.0) : -1.0;
      const dimAfter = isMulti ? (this.conduitDimAfterMap.get(cid) ?? 2.0) : 2.0;
      const dimFactor = isMulti ? (this.conduitDimFactorMap.get(cid) ?? 1.0) : 1.0;
      const uSpan = Math.max(0.02, entry.uEnd - entry.uStart);
      const chevronCol = entry.chevronColor;

      for (let i = 0; i < entry.chevronCount; i++) {
        const globalIdx = entry.chevronStart + i;
        const o = globalIdx * 12;

        if (vis <= 0.008) {
          posArr.fill(0, o, o + 12);
          colArr.fill(0, o, o + 12);
          continue;
        }

        const localPhase = ((i / entry.chevronCount) + timeSec * speed) % 1;
        const u = entry.uStart + localPhase * uSpan;
        if (u < clipMin || u > clipMax) {
          posArr.fill(0, o, o + 12);
          colArr.fill(0, o, o + 12);
          continue;
        }

        const c = spinePointAt(u, conduit);
        const f = spineFrameAt(safeFrameUOnConduit(u, conduit), conduit);
        const tipX = c.x + f.t.x * back * 0.5;
        const tipY = c.y + f.t.y * back * 0.5;
        const tipZ = c.z + f.t.z * back * 0.5;
        const lx = c.x - f.t.x * back * 0.5 - f.n.x * wing;
        const ly = c.y - f.t.y * back * 0.5 - f.n.y * wing;
        const lz = c.z - f.t.z * back * 0.5 - f.n.z * wing;
        const rx = c.x - f.t.x * back * 0.5 + f.n.x * wing;
        const ry = c.y - f.t.y * back * 0.5 + f.n.y * wing;
        const rz = c.z - f.t.z * back * 0.5 + f.n.z * wing;

        posArr[o] = lx; posArr[o + 1] = ly; posArr[o + 2] = lz;
        posArr[o + 3] = tipX; posArr[o + 4] = tipY; posArr[o + 5] = tipZ;
        posArr[o + 6] = rx; posArr[o + 7] = ry; posArr[o + 8] = rz;
        posArr[o + 9] = tipX; posArr[o + 10] = tipY; posArr[o + 11] = tipZ;

        let segFactor = vis;
        if (dimBefore > 0 && u < dimBefore) segFactor *= dimFactor;
        if (dimAfter < 1 && u > dimAfter) segFactor *= dimFactor;
        if (isMulti && segFactor < 0.999) {
          _col.copy(dimBg).lerp(chevronCol, Math.min(1, segFactor));
        } else {
          _col.copy(chevronCol);
        }
        colArr[o] = _col.r; colArr[o + 1] = _col.g; colArr[o + 2] = _col.b;
        colArr[o + 3] = _col.r; colArr[o + 4] = _col.g; colArr[o + 5] = _col.b;
        colArr[o + 6] = _col.r; colArr[o + 7] = _col.g; colArr[o + 8] = _col.b;
        colArr[o + 9] = _col.r; colArr[o + 10] = _col.g; colArr[o + 11] = _col.b;
      }
    }

    this.chevronPosAttr.needsUpdate = true;
    this.chevronColAttr.needsUpdate = true;

    for (const entry of this.conduitEntries) {
      entry.mat.uniforms.uTime.value = timeSec;
    }
    if (this.activeStageHalo && this.activeStageHalo.visible) {
      this.activeStageHalo.rotation.z = timeSec * 1.1;
    }
    if (this.rippleArcMetas.length > 0) {
      this.updateRipples(rippleTimeSec, axialBlend);
    }
  }

  /** Smoothly animate cross-world ripple expanding rings & traveling beam highlight pulses (0 work when single-world or hidden). */
  updateRipples(timeSec: number, axialBlend = this.lastAxialBlend): void {
    this.lastRippleTimeSec = timeSec;
    if (!this.rippleArcMetas.length) return;
    const state = this.lastStateSnapshot;
    if (!state) return;

    const axialClip = Math.max(0, Math.min(1, Number.isFinite(axialBlend) ? axialBlend : 0));
    const focusId = effectiveFocusedId(this.model, state);
    const activeConduit = activeConduitAtU(this.model, state.sliceU, focusId)
      ?? this.conduitById(focusId ?? state.focusedConduitId);
    const activeId = activeConduit?.id ?? this.primaryConduit()?.id ?? 'main';
    const clipLimit = state.windowHalfSpan * 1.15;
    const isCrossFilter = state.worldFilter === 'cross';
    const inAxialIsolation = axialClip > 0.35;
    const alienTransition = axialClip <= 0.15
      ? 1.0
      : axialClip > 0.35
        ? 0.0
        : 1.0 - smoothstep((axialClip - 0.15) / 0.20);
    this.updateRipplesVisual(state, activeId, clipLimit, isCrossFilter, inAxialIsolation, alienTransition, this.lastDimBg, timeSec);
  }

  hasActiveRipples(state?: Spacetime3DState): boolean {
    if (!this.rippleArcMetas.length) return false;
    const st = state ?? this.lastStateSnapshot;
    return st ? st.showRipples !== false : true;
  }

  /** Apply C+D Gaussian focus, multi-world isolation, axial clean clipping, anti-grape dedup, entity highlight, and M24 org scaling. */
  applyVisualState(state: Spacetime3DState, axialBlend = this.lastAxialBlend, timeSec = this.lastRippleTimeSec): void {
    this.lastRippleTimeSec = timeSec;
    const isMulti = this.isMultiWorldScene();
    const focusId = effectiveFocusedId(this.model, state);
    const activeConduit = activeConduitAtU(this.model, state.sliceU, focusId)
      ?? this.conduitById(focusId ?? state.focusedConduitId);
    const isLight = state.canvasTheme === 'daylight';
    const dimBg = _col2.set(isLight ? '#cbd5e1' : '#0f1d36');
    this.lastDimBg.copy(dimBg);
    this.lastStateSnapshot = { ...state };

    const axialClip = Math.max(0, Math.min(1, Number.isFinite(axialBlend) ? axialBlend : 0));
    const clipLimit = state.windowHalfSpan * 1.15;
    const outFactor = axialClip > 0.001 ? Math.max(0, 1 - axialClip * 1.35) : 1.0;
    const hardClipped = outFactor <= 0.001;

    // Multi-world axial isolation kicks in cleanly at axialBlend > 0.35 (with smooth ramp across 0.15..0.35)
    const worldFilter = state.worldFilter;
    const isCrossFilter = isMulti && worldFilter === 'cross';
    const inAxialIsolation = isMulti && axialClip > 0.35;
    const alienTransition = !isMulti
      ? 1.0
      : axialClip <= 0.15
        ? 1.0
        : axialClip > 0.35
          ? 0.0
          : 1.0 - smoothstep((axialClip - 0.15) / 0.20);

    this.lastAxialBlend = axialClip;
    this.visibleEventCount = 0;
    this.clippedOutEventCount = 0;
    this.renderedPersonIdx.clear();
    this.renderedOrgIdx.clear();

    // 1. Reposition slice lens onto activeConduitAtU(model, sliceU, focusedConduitId)
    const sliceUClamped = clampUOnConduit(state.sliceU, activeConduit);
    const sp = spinePointAt(sliceUClamped, activeConduit);
    const fr = spineFrameAt(safeFrameUOnConduit(sliceUClamped, activeConduit), activeConduit);
    const rad = tubeRadiusAt(sliceUClamped, activeConduit);
    this.sliceGroup.position.set(sp.x, sp.y, sp.z);
    _basisN.set(fr.n.x, fr.n.y, fr.n.z);
    _basisB.set(fr.b.x, fr.b.y, fr.b.z);
    _basisT.set(fr.t.x, fr.t.y, fr.t.z);
    _mat4.makeBasis(_basisN, _basisB, _basisT);
    this.sliceGroup.quaternion.setFromRotationMatrix(_mat4);
    this.sliceGroup.scale.set(rad, rad, 1);

    if (this.sliceRingMat && this.sliceDiscMat) {
      const activeEntry = isMulti && activeConduit
        ? this.conduitEntries.find((e) => e.conduit.id === activeConduit.id)
        : null;
      if (activeEntry) {
        this.sliceRingMat.color.copy(activeEntry.rimColor);
        this.sliceDiscMat.color.copy(activeEntry.rimColor);
      } else {
        this.sliceRingMat.color.set(isLight ? '#0284c7' : '#38bdf8');
        this.sliceDiscMat.color.set(isLight ? '#0284c7' : '#38bdf8');
      }
    }

    // 1b. Update per-conduit Fresnel glass shell opacity, axial isolation & pre-merge dimming
    const activeId = activeConduit?.id ?? this.primaryConduit()?.id ?? 'main';
    for (const entry of this.conduitEntries) {
      const c = entry.conduit;
      const mat = entry.mat;
      mat.uniforms.uSliceU.value = state.sliceU;

      if (!isMulti) {
        mat.uniforms.uOpacityScale.value = 1.0;
        mat.uniforms.uClipMinU.value = -1.0;
        mat.uniforms.uClipMaxU.value = 2.0;
        mat.uniforms.uDimBeforeU.value = -1.0;
        mat.uniforms.uDimAfterU.value = 2.0;
        mat.uniforms.uDimFactor.value = 1.0;
        mat.uniforms.uSliceGlowScale.value = 1.0;
        entry.mesh.visible = true;
        this.conduitVisMap.set(c.id, 1.0);
        this.conduitClipMinMap.set(c.id, -1.0);
        this.conduitClipMaxMap.set(c.id, 2.0);
        this.conduitDimBeforeMap.set(c.id, -1.0);
        this.conduitDimAfterMap.set(c.id, 2.0);
        this.conduitDimFactorMap.set(c.id, 1.0);
        continue;
      }

      const isActive = c.id === activeId;
      const isMergeTrunk = Boolean(activeConduit?.mergeTo && c.id === activeConduit.mergeTo.conduitId);
      const isForkSource = Boolean(activeConduit?.forkFrom && c.id === activeConduit.forkFrom.conduitId);
      const isSameWorldLineage = Boolean(
        !isActive
        && activeConduit?.worldKey
        && c.worldKey === activeConduit.worldKey
        && (Boolean(c.forkFrom) || Boolean(c.mergeTo)),
      );

      let opScale = 1.0;
      let clipMin = -1.0;
      let clipMax = 2.0;
      let dimBefore = -1.0;
      let dimAfter = 2.0;
      let dimFactor = 1.0;
      let sliceGlowScale = isActive ? 1.0 : 0.16;

      if (isCrossFilter) {
        if (inAxialIsolation) {
          opScale = isActive ? 0.85 : 0.0;
        } else {
          opScale = isActive ? 0.42 : 0.28 * alienTransition;
        }
        sliceGlowScale = isActive ? 0.55 : 0.15;
      } else if (isActive) {
        opScale = 1.0;
        sliceGlowScale = 1.0;
      } else if (isMergeTrunk && activeConduit?.mergeTo) {
        const mergeU = activeConduit.mergeTo.atU;
        if (inAxialIsolation) {
          // Pure axial tunnel: discard pre-merge alien trunk completely; reveal post-merge trunk only as we approach mergeU
          if (state.sliceU + clipLimit * 1.6 >= mergeU) {
            opScale = 1.0;
            clipMin = mergeU - 0.004;
          } else {
            opScale = 0.0;
          }
        } else {
          // Free orbit: pre-merge main dimmed to 0.28, post-merge shared trunk stays 100% bright!
          opScale = 1.0;
          dimBefore = mergeU;
          dimFactor = 0.28 * alienTransition;
          if (alienTransition < 0.05) clipMin = mergeU - 0.004;
        }
      } else if (isForkSource && activeConduit?.forkFrom) {
        const splitU = activeConduit.forkFrom.atU;
        const preMerge = activeConduit.worldKey
          ? this.model.conduits.find((b) => b.worldKey === activeConduit.worldKey && Boolean(b.mergeTo))
          : undefined;
        if (inAxialIsolation) {
          if (state.sliceU - clipLimit * 1.6 <= splitU) {
            opScale = 1.0;
            clipMax = splitU + 0.004;
            if (preMerge?.mergeTo) clipMin = preMerge.mergeTo.atU - 0.004;
          } else {
            opScale = 0.0;
          }
        } else {
          opScale = 1.0;
          dimAfter = splitU;
          if (preMerge?.mergeTo) dimBefore = preMerge.mergeTo.atU;
          dimFactor = 0.28 * alienTransition;
          if (alienTransition < 0.05) clipMax = splitU + 0.004;
        }
      } else if (isSameWorldLineage) {
        // Same world's upstream pre-merge or downstream split branch: full bright in orbit, hidden in axial tunnel
        opScale = inAxialIsolation ? 0.0 : alienTransition;
      } else {
        // Non-focused world conduit: ~0.28 in free orbit, smoothly faded to 0 / hidden when axialBlend > 0.35
        opScale = 0.28 * alienTransition;
      }

      mat.uniforms.uOpacityScale.value = opScale;
      mat.uniforms.uClipMinU.value = clipMin;
      mat.uniforms.uClipMaxU.value = clipMax;
      mat.uniforms.uDimBeforeU.value = dimBefore;
      mat.uniforms.uDimAfterU.value = dimAfter;
      mat.uniforms.uDimFactor.value = dimFactor;
      mat.uniforms.uSliceGlowScale.value = sliceGlowScale;
      entry.mesh.visible = opScale > 0.008;

      this.conduitVisMap.set(c.id, opScale);
      this.conduitClipMinMap.set(c.id, clipMin);
      this.conduitClipMaxMap.set(c.id, clipMax);
      this.conduitDimBeforeMap.set(c.id, dimBefore);
      this.conduitDimAfterMap.set(c.id, dimAfter);
      this.conduitDimFactorMap.set(c.id, dimFactor);
    }
    this.refreshRibsVisual();

    // 1c. Update Portal Rings & Cross-Conduit Bridge/Leak Lines
    this.updatePortalsVisual(state, activeConduit, activeId, clipLimit, isCrossFilter, inAxialIsolation, alienTransition, dimBg);

    // 2. Selected entity tracking + active-conduit entity mask
    const selEntId = state.selectedEntityId;
    const selEventSet = selEntId ? new Set<string>() : null;
    let selTrack: SpacetimeEntityTrack | null = null;
    for (let eIdx = 0; eIdx < this.model.entities.length; eIdx++) {
      const ent = this.model.entities[eIdx];
      this.entityInActiveMask[eIdx] = (!isMulti || isEntityInActiveConduit(ent, this.model, state.sliceU, state.focusedConduitId, worldFilter))
        ? 1
        : 0;
      if (selEntId && ent.entityId === selEntId) {
        selTrack = ent;
        for (const st of ent.stages) selEventSet!.add(st.eventId);
      }
    }

    // 3. Events (density-adaptive micro-stardust + strict Top-3 flare cap + multi-world isolation + axial clean clipping)
    const events = this.model.events;
    const evCount = events.length;
    const densityScale = evCount > 120 ? Math.max(0.42, Math.min(1.0, Math.sqrt(160 / evCount))) : 1.0;
    const denseEntities = (this.personMetas.length + this.orgMetas.length) > 150;
    const spotlightCut = Math.max(clipLimit, state.windowHalfSpan * 1.45);

    for (let i = 0; i < evCount; i++) {
      this.eventInActiveMask[i] = (!isMulti || isEventInActiveConduit(events[i], this.model, state.sliceU, state.focusedConduitId, worldFilter))
        ? 1
        : 0;
    }

    // Pick AT MOST selectedEventId + 3 closest ACTIVE-conduit events near sliceU for additive star flares (0 white nuclear bloom!)
    this.flareAllowed.clear();
    const flareSearchWindow = axialClip > 0.15
      ? clipLimit
      : Math.max(0.012, state.windowHalfSpan * 1.45);
    let top0Idx = -1, top0Dist = Infinity;
    let top1Idx = -1, top1Dist = Infinity;
    let top2Idx = -1, top2Dist = Infinity;
    for (let i = 0; i < evCount; i++) {
      if (isMulti && this.eventInActiveMask[i] === 0) continue;
      const ev = events[i];
      const d = Math.abs(ev.u - state.sliceU);
      if (state.selectedEventId && ev.id === state.selectedEventId && (axialClip <= 0.15 || d <= clipLimit)) {
        this.flareAllowed.add(i);
      }
      if (d > flareSearchWindow) continue;
      if (d < top0Dist) {
        top2Idx = top1Idx; top2Dist = top1Dist;
        top1Idx = top0Idx; top1Dist = top0Dist;
        top0Idx = i; top0Dist = d;
      } else if (d < top1Dist) {
        top2Idx = top1Idx; top2Dist = top1Dist;
        top1Idx = i; top1Dist = d;
      } else if (d < top2Dist) {
        top2Idx = i; top2Dist = d;
      }
    }
    if (top0Idx >= 0) this.flareAllowed.add(top0Idx);
    if (top1Idx >= 0) this.flareAllowed.add(top1Idx);
    if (top2Idx >= 0) this.flareAllowed.add(top2Idx);

    if (this.eventCoreMesh && this.eventFlareMesh) {
      const focalCoreScale = Math.max(0.64, densityScale);
      const flareBaseScale = Math.max(0.64, densityScale);
      for (let i = 0; i < evCount; i++) {
        const ev = events[i];
        const evInActive = this.eventInActiveMask[i] === 1;
        const du = Math.abs(ev.u - state.sliceU);
        const evOut = du > clipLimit;
        const evKeep = evOut ? outFactor : 1.0;

        let worldLumMul = 1.0;
        let worldScaleMul = 1.0;
        if (isMulti && !evInActive) {
          if (inAxialIsolation) {
            worldLumMul = 0;
            worldScaleMul = 0;
          } else if (isCrossFilter) {
            worldLumMul = 0.10 * alienTransition;
            worldScaleMul = 0.44 * alienTransition;
          } else {
            worldLumMul = 0.28 * alienTransition;
            worldScaleMul = 0.74 * alienTransition;
          }
        }

        _pos.set(this.eventPos[i * 3], this.eventPos[i * 3 + 1], this.eventPos[i * 3 + 2]);
        _quat.identity();

        if (evKeep <= 0.001 || worldScaleMul <= 0.01) {
          _scale.set(0, 0, 0);
          _mat4.compose(_pos, _quat, _scale);
          this.eventCoreMesh.setMatrixAt(i, _mat4);
          this.eventFlareMesh.setMatrixAt(i, _mat4);
          this.eventRenderedMask[i] = 0;
          this.clippedOutEventCount++;
          continue;
        }
        this.eventRenderedMask[i] = 1;
        this.visibleEventCount++;

        const fs = eventFocusScore(ev.u, state.sliceU, state.windowHalfSpan);
        const normFocus = Math.max(0, (fs - 0.12) / 0.88);
        const sharp = Math.pow(normFocus, 2.6);
        const isSelEv = state.selectedEventId === ev.id;
        const onSelTrack = selEventSet ? selEventSet.has(ev.id) : false;

        let lum = (evCount > 120 ? 0.12 : 0.16) + sharp * 0.84;
        if (selEntId) {
          lum = onSelTrack ? Math.max(0.75, lum) : lum * 0.20;
        }
        if (isSelEv) lum = 1.0;
        if (isMulti && ev.isCrossWorld && evInActive) {
          lum = Math.max(isCrossFilter ? 0.96 : 0.78, lum);
        }
        if (evOut) lum *= evKeep;
        lum *= worldLumMul;

        const impScale = ev.importance === 'global' ? 1.22 : ev.importance === 'major' ? 1.0 : 0.78;
        const crossBoost = isMulti && ev.isCrossWorld && evInActive ? (isCrossFilter ? 1.28 : 1.14) : 1.0;
        const rawCore = (isSelEv
          ? impScale * (1.28 * focalCoreScale)
          : onSelTrack
            ? impScale * ((0.68 + sharp * 0.48) * focalCoreScale)
            : normFocus > 0.25
              ? impScale * ((0.44 + sharp * 0.72) * focalCoreScale)
              : impScale * ((evCount > 120 ? 0.36 : 0.46) * densityScale)) * evKeep * worldScaleMul * crossBoost;

        _scale.set(rawCore, rawCore, rawCore);
        _mat4.compose(_pos, _quat, _scale);
        this.eventCoreMesh.setMatrixAt(i, _mat4);

        const baseCol = laneColor(ev.lane, ev.masked, state.canvasTheme);
        _col.copy(dimBg).lerp(baseCol, Math.min(1, lum));
        if (ev.lane === 'HARD' && !ev.masked && lum > 0.55) {
          _col.lerp(HARD_SHEEN_GOLD, isLight ? 0.34 : 0.24);
        }
        if (isMulti && ev.isCrossWorld && !ev.masked && evInActive) {
          _col.lerp(CROSS_WORLD_SHEEN, isLight ? 0.28 : 0.34);
        }
        this.eventCoreMesh.setColorAt(i, _col);

        // Strictly cap additive flares to selectedEventId + top-3 nearest active focal events (eliminates blinding white blobs!)
        const allowFlare = this.flareAllowed.has(i) && evInActive;
        const flareStrength = allowFlare
          ? (isSelEv ? 0.92 : Math.max(0.28, sharp)) * evKeep
          : 0;
        const flareSize = flareStrength > 0.02
          ? (0.14 + flareStrength * 0.19) * impScale * flareBaseScale * crossBoost
          : 0;
        _scale.set(flareSize, flareSize, flareSize > 0 ? 1 : 0);
        _mat4.compose(_pos, _quat, _scale);
        this.eventFlareMesh.setMatrixAt(i, _mat4);
        _col.copy(baseCol).multiplyScalar(isLight ? 0.85 : 0.36 + flareStrength * 0.46);
        this.eventFlareMesh.setColorAt(i, _col);
      }
      this.eventCoreMesh.instanceMatrix.needsUpdate = true;
      if (this.eventCoreMesh.instanceColor) this.eventCoreMesh.instanceColor.needsUpdate = true;
      this.eventFlareMesh.instanceMatrix.needsUpdate = true;
      if (this.eventFlareMesh.instanceColor) this.eventFlareMesh.instanceColor.needsUpdate = true;
    }

    // Helper: stage-level active conduit membership (ensures pre-merge isolation even for multi-stage entities)
    const isStageInActive = (entityIdx: number, eventIdx: number): boolean => {
      if (!isMulti) return true;
      if (this.entityInActiveMask[entityIdx] === 0) return false;
      if (eventIdx >= 0 && this.eventInActiveMask[eventIdx] === 0) return false;
      return true;
    };

    // 4 & 5. Anti-grape-cluster deduplication (<= 1 representative per entity within 0.65 units, closest to sliceU wins!)
    // + active-conduit priority, spotlight window, and axial clipping when no specific entity is selected.
    const maxSpotlightPersons = 24;
    const maxSpotlightOrgs = 12;
    const MIN_SAME_ENTITY_DIST_SQ = 0.65 * 0.65;
    this.spotlightPersonKeep.clear();
    this.spotlightOrgKeep.clear();
    if (!selEntId) {
      const entityWindow = hardClipped ? clipLimit : (denseEntities ? spotlightCut : Infinity);

      const pCands: Array<{ idx: number; d: number; inActive: boolean }> = [];
      for (let i = 0; i < this.personMetas.length; i++) {
        const m = this.personMetas[i];
        const inActive = isStageInActive(m.entityIdx, m.eventIdx);
        if (isMulti && !inActive && (inAxialIsolation || isCrossFilter)) continue;
        const d = Math.abs(m.u - state.sliceU);
        if (d <= entityWindow) pCands.push({ idx: i, d, inActive });
      }
      pCands.sort((a, b) => Number(b.inActive) - Number(a.inActive) || a.d - b.d || a.idx - b.idx);
      const acceptedPersons = new Map<string, Array<{ x: number; y: number; z: number }>>();
      for (let k = 0; k < pCands.length; k++) {
        if (denseEntities && this.spotlightPersonKeep.size >= maxSpotlightPersons) break;
        const idx = pCands[k].idx;
        const m = this.personMetas[idx];
        const prev = acceptedPersons.get(m.entityId);
        let tooClose = false;
        if (prev) {
          for (let j = 0; j < prev.length; j++) {
            const dx = m.x - prev[j].x;
            const dy = m.y - prev[j].y;
            const dz = m.z - prev[j].z;
            if (dx * dx + dy * dy + dz * dz <= MIN_SAME_ENTITY_DIST_SQ) {
              tooClose = true;
              break;
            }
          }
        }
        if (tooClose) continue;
        this.spotlightPersonKeep.add(idx);
        if (prev) prev.push({ x: m.x, y: m.y, z: m.z });
        else acceptedPersons.set(m.entityId, [{ x: m.x, y: m.y, z: m.z }]);
      }

      const oCands: Array<{ idx: number; d: number; inActive: boolean }> = [];
      for (let i = 0; i < this.orgMetas.length; i++) {
        const m = this.orgMetas[i];
        const inActive = isStageInActive(m.entityIdx, m.eventIdx);
        if (isMulti && !inActive && (inAxialIsolation || isCrossFilter)) continue;
        const d = Math.abs(m.u - state.sliceU);
        if (d <= entityWindow) oCands.push({ idx: i, d, inActive });
      }
      oCands.sort((a, b) => Number(b.inActive) - Number(a.inActive) || a.d - b.d || a.idx - b.idx);
      const acceptedOrgs = new Map<string, Array<{ x: number; y: number; z: number }>>();
      for (let k = 0; k < oCands.length; k++) {
        if (denseEntities && this.spotlightOrgKeep.size >= maxSpotlightOrgs) break;
        const idx = oCands[k].idx;
        const m = this.orgMetas[idx];
        const prev = acceptedOrgs.get(m.entityId);
        let tooClose = false;
        if (prev) {
          for (let j = 0; j < prev.length; j++) {
            const dx = m.x - prev[j].x;
            const dy = m.y - prev[j].y;
            const dz = m.z - prev[j].z;
            if (dx * dx + dy * dy + dz * dz <= MIN_SAME_ENTITY_DIST_SQ) {
              tooClose = true;
              break;
            }
          }
        }
        if (tooClose) continue;
        this.spotlightOrgKeep.add(idx);
        if (prev) prev.push({ x: m.x, y: m.y, z: m.z });
        else acceptedOrgs.set(m.entityId, [{ x: m.x, y: m.y, z: m.z }]);
      }
    }

    // 4. Persons (unified warm coral #fb923c; bright champagne gold highlight ONLY on selection/hover)
    if (this.personMesh) {
      const entScale = Math.max(0.64, densityScale);
      for (let i = 0; i < this.personMetas.length; i++) {
        const m = this.personMetas[i];
        const stageInActive = isStageInActive(m.entityIdx, m.eventIdx);
        const du = Math.abs(m.u - state.sliceU);
        const isSel = selEntId === m.entityId;
        const isHov = this.hoverTarget?.kind === 'person' && this.hoverTarget.id === m.entityId && this.hoverTarget.stageIdx === m.stageIdx;
        const entOut = du > clipLimit;
        const entKeep = (!isSel && entOut) ? outFactor : 1.0;

        let worldLumMul = 1.0;
        let worldScaleMul = 1.0;
        if (isMulti && !stageInActive) {
          if (inAxialIsolation) {
            worldLumMul = 0;
            worldScaleMul = 0;
          } else if (isCrossFilter && !isSel) {
            worldLumMul = 0;
            worldScaleMul = 0;
          } else if (!isSel) {
            worldLumMul = 0.28 * alienTransition;
            worldScaleMul = 0.76 * alienTransition;
          }
        }

        const hideForDedup = selEntId ? (denseEntities && !isSel) : !this.spotlightPersonKeep.has(i);
        if (hideForDedup || entKeep <= 0.001 || worldScaleMul <= 0.01) {
          _pos.set(m.x, m.y, m.z);
          _quat.identity();
          _scale.set(0, 0, 0);
          _mat4.compose(_pos, _quat, _scale);
          this.personMesh.setMatrixAt(i, _mat4);
          continue;
        }
        this.renderedPersonIdx.add(i);
        const fs = eventFocusScore(m.u, state.sliceU, state.windowHalfSpan);
        const normFocus = Math.max(0, (fs - 0.12) / 0.88);
        const env = denseEntities && !isSel ? smoothstep(1 - du / Math.max(1e-5, spotlightCut)) : 1.0;
        const lum = (selEntId
          ? (isSel ? 0.98 : normFocus * 0.14)
          : (0.20 + Math.pow(normFocus, 1.6) * 0.80)) * entKeep * worldLumMul;
        const hoverBoost = isHov ? 1.24 : 1.0;
        const sc = (isSel
          ? (1.28 + normFocus * 0.24) * Math.max(0.76, densityScale)
          : (selEntId ? 0.36 * densityScale : (0.52 + normFocus * 0.70) * entScale * env)) * hoverBoost * entKeep * worldScaleMul;
        _pos.set(m.x, m.y, m.z);
        _quat.identity();
        _scale.set(sc, sc, sc);
        _mat4.compose(_pos, _quat, _scale);
        this.personMesh.setMatrixAt(i, _mat4);
        const targetCol = isSel || isHov ? PERSON_ACTIVE_COL : PERSON_BASE_COL;
        _col.copy(dimBg).lerp(targetCol, Math.min(1, isHov ? 1.0 : lum));
        this.personMesh.setColorAt(i, _col);
      }
      this.personMesh.visible = this.renderedPersonIdx.size > 0;
      this.personMesh.instanceMatrix.needsUpdate = true;
      if (this.personMesh.instanceColor) this.personMesh.instanceColor.needsUpdate = true;
    }

    // 5. Organizations (unified faceted emerald-cyan #2dd4bf; bright ice-cyan highlight ONLY on selection/hover; M24 scaleWeight!)
    if (this.orgMesh) {
      const entScale = Math.max(0.64, densityScale);
      for (let i = 0; i < this.orgMetas.length; i++) {
        const m = this.orgMetas[i];
        const stageInActive = isStageInActive(m.entityIdx, m.eventIdx);
        const du = Math.abs(m.u - state.sliceU);
        const isSel = selEntId === m.entityId;
        const isHov = this.hoverTarget?.kind === 'organization' && this.hoverTarget.id === m.entityId && this.hoverTarget.stageIdx === m.stageIdx;
        const entOut = du > clipLimit;
        const entKeep = (!isSel && entOut) ? outFactor : 1.0;

        let worldLumMul = 1.0;
        let worldScaleMul = 1.0;
        if (isMulti && !stageInActive) {
          if (inAxialIsolation) {
            worldLumMul = 0;
            worldScaleMul = 0;
          } else if (isCrossFilter && !isSel) {
            worldLumMul = 0;
            worldScaleMul = 0;
          } else if (!isSel) {
            worldLumMul = 0.28 * alienTransition;
            worldScaleMul = 0.76 * alienTransition;
          }
        }

        const hideForDedup = selEntId ? (denseEntities && !isSel) : !this.spotlightOrgKeep.has(i);
        if (hideForDedup || entKeep <= 0.001 || worldScaleMul <= 0.01) {
          _pos.set(m.x, m.y, m.z);
          _quat.identity();
          _scale.set(0, 0, 0);
          _mat4.compose(_pos, _quat, _scale);
          this.orgMesh.setMatrixAt(i, _mat4);
          continue;
        }
        this.renderedOrgIdx.add(i);
        const fs = eventFocusScore(m.u, state.sliceU, state.windowHalfSpan);
        const normFocus = Math.max(0, (fs - 0.12) / 0.88);
        const env = denseEntities && !isSel ? smoothstep(1 - du / Math.max(1e-5, spotlightCut)) : 1.0;
        const lum = (selEntId
          ? (isSel ? 0.98 : normFocus * 0.14)
          : (0.22 + Math.pow(normFocus, 1.6) * 0.78)) * entKeep * worldLumMul;
        const baseScale = orgScaleFactor(m.scaleWeight, m.dissolved);
        const hoverBoost = isHov ? 1.22 : 1.0;
        const sc = baseScale * (isSel
          ? 1.24 * Math.max(0.76, densityScale)
          : (selEntId ? 0.42 * densityScale : (0.58 + normFocus * 0.62) * entScale * env)) * hoverBoost * entKeep * worldScaleMul;
        _pos.set(m.x, m.y, m.z);
        _quat.setFromAxisAngle(_up, m.u * 4.5);
        _scale.set(sc, sc, sc);
        _mat4.compose(_pos, _quat, _scale);
        this.orgMesh.setMatrixAt(i, _mat4);
        if (m.dissolved) {
          _col.set(isLight ? '#94a3b8' : '#475569');
          if (worldLumMul < 0.999) _col.lerp(dimBg, 1 - worldLumMul);
        } else {
          const targetCol = isSel || isHov ? ORG_ACTIVE_COL : ORG_BASE_COL;
          _col.copy(dimBg).lerp(targetCol, Math.min(1, isHov ? 1.0 : lum));
        }
        this.orgMesh.setColorAt(i, _col);
      }
      this.orgMesh.visible = this.renderedOrgIdx.size > 0;
      this.orgMesh.instanceMatrix.needsUpdate = true;
      if (this.orgMesh.instanceColor) this.orgMesh.instanceColor.needsUpdate = true;
    }

    // 6. Pure Event -> Event causal edges + directional arrowheads (strictly clipped in axial & multi-world mode!)
    if (this.causalLines && this.causalPosAttr && this.causalColAttr && this.causalArrowMesh) {
      const posArr = this.causalPosAttr.array as Float32Array;
      const colArr = this.causalColAttr.array as Float32Array;
      const edgeBright = isLight ? EDGE_BRIGHT_LIGHT : EDGE_BRIGHT_DARK;
      const edgeCause = isLight ? EDGE_CAUSE_LIGHT : EDGE_CAUSE_DARK;
      const arrowDensity = Math.max(0.64, densityScale);
      let visibleCausalCount = 0;
      let visibleArrowCount = 0;

      for (let i = 0; i < this.causalMetas.length; i++) {
        const m = this.causalMetas[i];
        const fromIn = !isMulti || this.eventInActiveMask[m.fromIdx] === 1;
        const toIn = !isMulti || this.eventInActiveMask[m.toIdx] === 1;
        const duFrom = Math.abs(events[m.fromIdx].u - state.sliceU);
        const duTo = Math.abs(events[m.toIdx].u - state.sliceU);
        const edgeOut = duFrom > clipLimit || duTo > clipLimit;
        const edgeKeep = edgeOut ? outFactor : 1.0;

        let edgeWorldKeep = 1.0;
        if (isMulti) {
          if (fromIn && toIn) {
            edgeWorldKeep = 1.0;
          } else if (inAxialIsolation) {
            // Zero cross-world stray lines piercing the axial tunnel!
            edgeWorldKeep = 0;
          } else if (isCrossFilter) {
            edgeWorldKeep = (m.crossConduit && (fromIn || toIn)) ? 0.65 * alienTransition : 0;
          } else if (m.crossConduit && (fromIn || toIn)) {
            edgeWorldKeep = 0.65 * alienTransition;
          } else {
            edgeWorldKeep = 0.24 * alienTransition;
          }
        }

        const o = i * 6;
        if (edgeKeep <= 0.001 || edgeWorldKeep <= 0.01) {
          posArr[o] = 0; posArr[o + 1] = 0; posArr[o + 2] = 0;
          posArr[o + 3] = 0; posArr[o + 4] = 0; posArr[o + 5] = 0;
          colArr[o] = 0; colArr[o + 1] = 0; colArr[o + 2] = 0;
          colArr[o + 3] = 0; colArr[o + 4] = 0; colArr[o + 5] = 0;
          _pos.set(0, 0, 0);
          _quat.identity();
          _scale.set(0, 0, 0);
          _mat4.compose(_pos, _quat, _scale);
          this.causalArrowMesh.setMatrixAt(i, _mat4);
          continue;
        }
        visibleCausalCount++;

        posArr[o] = m.ax; posArr[o + 1] = m.ay; posArr[o + 2] = m.az;
        posArr[o + 3] = m.bx; posArr[o + 4] = m.by; posArr[o + 5] = m.bz;

        const fa = eventFocusScore(events[m.fromIdx].u, state.sliceU, state.windowHalfSpan);
        const fb = eventFocusScore(events[m.toIdx].u, state.sliceU, state.windowHalfSpan);
        const f = Math.max(fa, fb);
        const nf = Math.max(0, (f - 0.12) / 0.88);
        const selBoost =
          state.selectedEventId === events[m.fromIdx].id
          || state.selectedEventId === events[m.toIdx].id;
        let weight = selBoost ? 1.0 : (evCount > 120 ? 0.08 : 0.10) + Math.pow(nf, 1.9) * 0.85;
        if (selEntId && !selBoost) weight *= 0.30;
        weight *= edgeKeep * edgeWorldKeep;

        const base = m.kind === 'cause' || m.kind === 'triggers' ? edgeCause : edgeBright;
        _col.copy(dimBg).lerp(base, Math.min(1, weight));
        colArr[o] = _col.r; colArr[o + 1] = _col.g; colArr[o + 2] = _col.b;
        colArr[o + 3] = _col.r; colArr[o + 4] = _col.g; colArr[o + 5] = _col.b;

        // Place directional arrowhead at 62% along A -> B
        _pos.set(m.ax + (m.bx - m.ax) * 0.62, m.ay + (m.by - m.ay) * 0.62, m.az + (m.bz - m.az) * 0.62);
        _dir.set(m.bx - m.ax, m.by - m.ay, m.bz - m.az);
        const len = _dir.length();
        const arrowSc = len > 0.08 && weight > (evCount > 120 ? 0.24 : 0.20)
          ? (0.50 + weight * 0.60) * arrowDensity * edgeKeep * edgeWorldKeep
          : 0;
        if (arrowSc > 0.001) visibleArrowCount++;
        if (len > 1e-5) {
          _dir.multiplyScalar(1 / len);
          _quat.setFromUnitVectors(_up, _dir);
        } else {
          _quat.identity();
        }
        _scale.set(arrowSc, arrowSc, arrowSc);
        _mat4.compose(_pos, _quat, _scale);
        this.causalArrowMesh.setMatrixAt(i, _mat4);
        this.causalArrowMesh.setColorAt(i, _col);
      }
      this.causalLines.visible = visibleCausalCount > 0;
      this.causalArrowMesh.visible = visibleArrowCount > 0;
      this.causalPosAttr.needsUpdate = true;
      this.causalColAttr.needsUpdate = true;
      this.causalArrowMesh.instanceMatrix.needsUpdate = true;
      if (this.causalArrowMesh.instanceColor) this.causalArrowMesh.instanceColor.needsUpdate = true;
    }

    // 7. Event -- Entity participation filaments (synced 100% with rendered entity set, multi-world & axial clipping!)
    if (this.partLines && this.partPosAttr && this.partColAttr) {
      const renderedKeys = new Set<string>();
      for (const pi of this.renderedPersonIdx) {
        const pm = this.personMetas[pi];
        renderedKeys.add(`${pm.eventId}|${pm.entityId}`);
      }
      for (const oi of this.renderedOrgIdx) {
        const om = this.orgMetas[oi];
        renderedKeys.add(`${om.eventId}|${om.entityId}`);
      }
      const posArr = this.partPosAttr.array as Float32Array;
      const colArr = this.partColAttr.array as Float32Array;
      let visiblePartCount = 0;

      for (let i = 0; i < this.partMetas.length; i++) {
        const m = this.partMetas[i];
        const isSel = selEntId === m.entityId;
        const evInActive = !isMulti || this.eventInActiveMask[m.eventIdx] === 1;
        const evRendered = this.eventRenderedMask[m.eventIdx] === 1;
        const evOut = Math.abs(events[m.eventIdx].u - state.sliceU) > clipLimit;
        const entOut = Math.abs(m.u - state.sliceU) > clipLimit;
        const lineOut = evOut || entOut;
        const lineKeep = lineOut ? outFactor : 1.0;
        const worldMul = (!isMulti || evInActive)
          ? 1.0
          : (inAxialIsolation || isCrossFilter ? 0 : 0.28 * alienTransition);
        const hiddenLine = !evRendered
          || !renderedKeys.has(`${events[m.eventIdx].id}|${m.entityId}`)
          || lineKeep <= 0.001
          || worldMul <= 0.01;
        const o = i * 6;
        if (hiddenLine) {
          posArr[o] = 0; posArr[o + 1] = 0; posArr[o + 2] = 0;
          posArr[o + 3] = 0; posArr[o + 4] = 0; posArr[o + 5] = 0;
          colArr[o] = 0; colArr[o + 1] = 0; colArr[o + 2] = 0;
          colArr[o + 3] = 0; colArr[o + 4] = 0; colArr[o + 5] = 0;
          continue;
        }
        visiblePartCount++;
        posArr[o] = m.ax; posArr[o + 1] = m.ay; posArr[o + 2] = m.az;
        posArr[o + 3] = m.bx; posArr[o + 4] = m.by; posArr[o + 5] = m.bz;
        const fs = eventFocusScore(m.u, state.sliceU, state.windowHalfSpan);
        const nf = Math.max(0, (fs - 0.12) / 0.88);
        const w = (selEntId
          ? (isSel ? 0.88 : 0.04)
          : (0.05 + Math.pow(nf, 2.2) * 0.65)) * lineKeep * worldMul;
        _col.copy(dimBg).lerp(m.color, Math.min(1, w));
        colArr[o] = _col.r; colArr[o + 1] = _col.g; colArr[o + 2] = _col.b;
        colArr[o + 3] = _col.r; colArr[o + 4] = _col.g; colArr[o + 5] = _col.b;
      }
      this.partLines.visible = visiblePartCount > 0;
      this.partPosAttr.needsUpdate = true;
      this.partColAttr.needsUpdate = true;
    }

    // 8. Selected-entity cross-time dashed trace (hidden when no entity selected or alien in axial view!)
    this.updateSelectedTrace(selTrack, state, inAxialIsolation);

    // 9. M27 Cross-world ripple pulse rings & transmission beams (0 DC in single-world / no ripples / showRipples=false)
    if (this.rippleArcMetas.length > 0) {
      this.updateRipplesVisual(state, activeId, clipLimit, isCrossFilter, inAxialIsolation, alienTransition, dimBg, timeSec);
    }
  }

  private resolveFocalRippleEventId(state: Spacetime3DState): string | null {
    if (state.selectedEventId) return state.selectedEventId;
    const near = nearestEventInActiveConduit(
      this.model,
      state.sliceU,
      state.focusedConduitId,
      state.worldFilter,
    );
    if (near && this.rippleSourceEventIds.has(near.id)) {
      const fs = eventFocusScore(near.u, state.sliceU, state.windowHalfSpan);
      if (fs >= 0.42) return near.id;
    }
    const maxWindow = Math.max(state.windowHalfSpan * 1.15, 0.045);
    let bestId: string | null = null;
    let bestDist = Infinity;
    for (const meta of this.rippleArcMetas) {
      const evIdx = meta.sourceEventIdx;
      if (evIdx >= 0 && this.eventInActiveMask[evIdx] === 0) continue;
      const d = Math.abs(meta.sourceU - state.sliceU);
      if (d <= maxWindow && d < bestDist) {
        bestDist = d;
        bestId = meta.sourceEventId;
      }
    }
    return bestId ?? (near && eventFocusScore(near.u, state.sliceU, state.windowHalfSpan) >= 0.42 ? near.id : null);
  }

  private updateRipplesVisual(
    state: Spacetime3DState,
    activeId: string,
    clipLimit: number,
    isCrossFilter: boolean,
    inAxialIsolation: boolean,
    alienTransition: number,
    dimBg: Color,
    timeSec: number,
  ): void {
    const showRipples = state.showRipples !== false;
    const isLight = state.canvasTheme === 'daylight';

    if (!showRipples) {
      if (this.rippleRingMesh) {
        _pos.set(0, 0, 0);
        _quat.identity();
        _scale.set(0, 0, 0);
        _mat4.compose(_pos, _quat, _scale);
        const total = this.rippleArcMetas.length * 4;
        for (let i = 0; i < total; i++) {
          this.rippleRingMesh.setMatrixAt(i, _mat4);
        }
        this.rippleRingMesh.instanceMatrix.needsUpdate = true;
        this.rippleRingMesh.visible = false;
      }
      if (this.rippleBeamLines) {
        this.rippleBeamLines.visible = false;
      }
      return;
    }

    const focalEventId = this.resolveFocalRippleEventId(state);
    const axialSight = Math.max(clipLimit * 1.65, 0.10);

    // 1. Expanding Pulse Ripple Rings (1 InstancedMesh, 4 instances/arc: 3 concentric source + 1 target arrival blink)
    if (this.rippleRingMesh) {
      let visibleRings = 0;
      for (let aIdx = 0; aIdx < this.rippleArcMetas.length; aIdx++) {
        const m = this.rippleArcMetas[aIdx];
        const baseInst = aIdx * 4;
        const isFocused = focalEventId !== null && m.sourceEventId === focalEventId;
        const touchesActive = m.fromConduitId === activeId || m.toConduitId === activeId;
        const radiusMul = m.radius === 'global' ? 1.18 : m.radius === 'regional' ? 0.96 : 0.74;
        const ringBaseCol = isLight ? m.baseColorLight : m.baseColorDark;

        // Source 3 concentric rings (on fromConduitId)
        const srcAllowedInAxial = !inAxialIsolation
          || (m.fromConduitId === activeId && Math.abs(m.sourceU - state.sliceU) <= axialSight);
        const srcWorldFactor = !srcAllowedInAxial
          ? 0
          : touchesActive
            ? 1.0
            : (isCrossFilter ? 0.85 : alienTransition);
        // Prevent additive or alpha washout when multiple arcs share the same source event
        const srcDuplicateSkip = isLight && m.sameSourceRank > 0;
        const srcEnergyDiv = isLight ? 1.0 : m.sameSourceCount;

        for (let k = 0; k < 3; k++) {
          const instIdx = baseInst + k;
          if (srcWorldFactor <= 0.01 || srcDuplicateSkip) {
            _pos.set(m.srcX, m.srcY, m.srcZ);
            _scale.set(0, 0, 0);
            _mat4.compose(_pos, m.srcQuat, _scale);
            this.rippleRingMesh.setMatrixAt(instIdx, _mat4);
            _col.setRGB(0, 0, 0);
            this.rippleRingMesh.setColorAt(instIdx, _col);
            continue;
          }

          const rawPhase = (timeSec * RIPPLE_RING_SPEED + k / 3) % 1;
          const phase = rawPhase < 0 ? rawPhase + 1 : rawPhase;
          const easeOut = 1 - Math.pow(1 - phase, 1.8);
          const fade = Math.sin(phase * Math.PI) * Math.pow(1 - phase, 0.55);

          const focusScale = isFocused ? 1.0 : (isCrossFilter ? 0.42 : 0.28);
          const focusBright = (isFocused ? 0.90 : (isCrossFilter ? 0.40 : 0.26)) * (m.isPreview ? 0.76 : 1.0);

          // Slim radial shockwave hugging the event star-core (stays clearly inside conduit rib diameter)
          const rMin = 0.13 * radiusMul;
          const rMax = Math.min(0.66, m.srcTubeRadius * 0.56) * radiusMul;
          const r = (rMin + (rMax - rMin) * easeOut) * focusScale * (0.68 + 0.32 * srcWorldFactor);
          const zThick = (0.42 + (1 - phase) * 0.40) * (isFocused ? 0.95 : 0.64);
          const intensity = fade * focusBright * srcWorldFactor;

          if (r <= 0.01 || intensity <= (isLight ? 0.06 : 0.015)) {
            _pos.set(m.srcX, m.srcY, m.srcZ);
            _scale.set(0, 0, 0);
            _mat4.compose(_pos, m.srcQuat, _scale);
            this.rippleRingMesh.setMatrixAt(instIdx, _mat4);
            _col.setRGB(0, 0, 0);
            this.rippleRingMesh.setColorAt(instIdx, _col);
            continue;
          }

          visibleRings++;
          _pos.set(m.srcX, m.srcY, m.srcZ);
          _scale.set(r, r, zThick * (isLight ? Math.min(1, intensity * 1.4) : 1.0));
          _mat4.compose(_pos, m.srcQuat, _scale);
          this.rippleRingMesh.setMatrixAt(instIdx, _mat4);

          if (isLight) {
            _col.copy(dimBg).lerp(ringBaseCol, Math.min(1, 0.32 + intensity * 0.95));
          } else {
            _col.copy(ringBaseCol).multiplyScalar(Math.min(0.85, intensity) / srcEnergyDiv);
          }
          this.rippleRingMesh.setColorAt(instIdx, _col);
        }

        // Arrival response blink ring (4th instance, on toConduitId at arrivalU)
        const arrInstIdx = baseInst + 3;
        const dstAllowedInAxial = !inAxialIsolation
          || (m.toConduitId === activeId && Math.abs(m.arrivalU - state.sliceU) <= axialSight);
        const dstWorldFactor = !dstAllowedInAxial
          ? 0
          : touchesActive
            ? 1.0
            : (isCrossFilter ? 0.85 : alienTransition);
        const dstDuplicateSkip = isLight && m.sameTargetRank > 0;
        const dstEnergyDiv = isLight ? 1.0 : m.sameTargetCount;

        if (dstWorldFactor <= 0.01 || dstDuplicateSkip) {
          _pos.set(m.dstX, m.dstY, m.dstZ);
          _scale.set(0, 0, 0);
          _mat4.compose(_pos, m.dstQuat, _scale);
          this.rippleRingMesh.setMatrixAt(arrInstIdx, _mat4);
          _col.setRGB(0, 0, 0);
          this.rippleRingMesh.setColorAt(arrInstIdx, _col);
        } else {
          const rawArr = (timeSec * RIPPLE_BEAM_SPEED + m.beamPhaseOffset) % 1;
          const arrPhase = rawArr < 0 ? rawArr + 1 : rawArr;
          const blink = 0.44 + 0.56 * Math.pow(Math.max(0, Math.sin(arrPhase * Math.PI)), 1.5);
          const focusScale = isFocused ? 1.0 : (isCrossFilter ? 0.42 : 0.28);
          const focusBright = (isFocused ? 0.88 : (isCrossFilter ? 0.38 : 0.26)) * (m.isPreview ? 0.76 : 1.0);
          const arrRadius = Math.min(0.42, m.dstTubeRadius * 0.36) * (0.72 + 0.28 * blink) * (m.radius === 'global' ? 1.08 : 0.94) * focusScale;
          const arrThick = (0.55 + 0.35 * blink) * (isFocused ? 0.92 : 0.68);
          const arrIntensity = blink * focusBright * dstWorldFactor;

          if (arrRadius <= 0.01 || arrIntensity <= 0.015) {
            _pos.set(m.dstX, m.dstY, m.dstZ);
            _scale.set(0, 0, 0);
            _mat4.compose(_pos, m.dstQuat, _scale);
            this.rippleRingMesh.setMatrixAt(arrInstIdx, _mat4);
            _col.setRGB(0, 0, 0);
            this.rippleRingMesh.setColorAt(arrInstIdx, _col);
          } else {
            visibleRings++;
            _pos.set(m.dstX, m.dstY, m.dstZ);
            _scale.set(arrRadius, arrRadius, arrThick);
            _mat4.compose(_pos, m.dstQuat, _scale);
            this.rippleRingMesh.setMatrixAt(arrInstIdx, _mat4);
            if (isLight) {
              _col.copy(dimBg).lerp(ringBaseCol, Math.min(1, 0.35 + arrIntensity * 0.95));
            } else {
              _col.copy(ringBaseCol).multiplyScalar(Math.min(0.86, arrIntensity) / dstEnergyDiv);
            }
            this.rippleRingMesh.setColorAt(arrInstIdx, _col);
          }
        }
      }
      this.rippleRingMesh.visible = visibleRings > 0;
      this.rippleRingMesh.instanceMatrix.needsUpdate = true;
      if (this.rippleRingMesh.instanceColor) this.rippleRingMesh.instanceColor.needsUpdate = true;
    }

    // 2. Cross-Conduit Transmission Beams (1 LineSegments, dynamic vertex colors with traveling leading light spot)
    if (this.rippleBeamLines && this.rippleBeamPosAttr && this.rippleBeamColAttr) {
      const posArr = this.rippleBeamPosAttr.array as Float32Array;
      const colArr = this.rippleBeamColAttr.array as Float32Array;
      const basePos = this.rippleBeamBasePos;
      const vertT = this.rippleBeamVertT;
      let visibleBeams = 0;

      for (const m of this.rippleArcMetas) {
        const vStart = m.beamVertStart;
        const vEnd = vStart + m.beamVertCount;
        const fStart = vStart * 3;
        const fEnd = vEnd * 3;

        const isFocused = focalEventId !== null && m.sourceEventId === focalEventId;
        const touchesActive = m.fromConduitId === activeId || m.toConduitId === activeId;
        const staysInActive = m.fromConduitId === activeId && m.toConduitId === activeId;

        let beamFactor = 1.0;
        if (inAxialIsolation) {
          // Pure axial tunnel: cleanly hide any beam involving a non-current conduit (zero stray piercing lines!)
          const withinSight = Math.abs(m.sourceU - state.sliceU) <= axialSight
            || Math.abs(m.arrivalU - state.sliceU) <= axialSight;
          beamFactor = (staysInActive && withinSight) ? 1.0 : 0;
        } else if (isCrossFilter) {
          beamFactor = isFocused ? 1.0 : 0.42;
        } else if (isFocused) {
          beamFactor = touchesActive ? 1.0 : Math.max(0.55, alienTransition);
        } else {
          // Non-focused ripples dimmed to ~22% to keep 4-8 world constellation clean
          beamFactor = (touchesActive ? 0.22 : 0.22 * alienTransition);
        }

        if (beamFactor <= 0.01) {
          posArr.fill(0, fStart, fEnd);
          colArr.fill(0, fStart, fEnd);
          continue;
        }
        const effBeamFactor = beamFactor * (m.isPreview ? 0.84 : 1.0);

        visibleBeams++;
        const beamBaseCol = isLight ? m.baseColorLight : m.baseColorDark;
        const rawHead = (timeSec * RIPPLE_BEAM_SPEED + m.beamPhaseOffset) % 1;
        const headT = rawHead < 0 ? rawHead + 1 : rawHead;

        for (let v = vStart; v < vEnd; v++) {
          const o = v * 3;
          posArr[o] = basePos[o];
          posArr[o + 1] = basePos[o + 1];
          posArr[o + 2] = basePos[o + 2];

          const t = vertT[v];
          const rawDist = Math.abs(t - headT);
          const wrapDist = Math.min(rawDist, 1 - rawDist);
          const pulseSpot = Math.exp(-wrapDist * wrapDist * 42.0);
          const archEnv = 0.78 + 0.22 * Math.sin(t * Math.PI);

          if (isFocused) {
            _col.copy(beamBaseCol);
            if (!isLight) {
              _col.lerp(RIPPLE_COMET_GLOW, pulseSpot * 0.62);
              const gain = (0.74 + pulseSpot * 0.36) * archEnv * effBeamFactor;
              _col.multiplyScalar(Math.min(1.0, gain));
            } else {
              _col.copy(dimBg).lerp(beamBaseCol, Math.min(1, (0.72 + pulseSpot * 0.28) * effBeamFactor));
            }
          } else {
            const dimStrength = effBeamFactor * (0.85 + 0.28 * pulseSpot) * archEnv;
            _col.copy(dimBg).lerp(beamBaseCol, Math.min(1, dimStrength));
          }

          colArr[o] = _col.r;
          colArr[o + 1] = _col.g;
          colArr[o + 2] = _col.b;
        }
      }

      this.rippleBeamLines.visible = visibleBeams > 0;
      this.rippleBeamPosAttr.needsUpdate = true;
      this.rippleBeamColAttr.needsUpdate = true;
    }
  }

  private updatePortalsVisual(
    state: Spacetime3DState,
    activeConduit: SpacetimeConduit | null,
    activeId: string,
    clipLimit: number,
    isCrossFilter: boolean,
    inAxialIsolation: boolean,
    alienTransition: number,
    dimBg: Color,
  ): void {
    // 1. Portal Rings InstancedMesh
    if (this.portalRingMesh && this.portalRingMetas.length > 0) {
      let visibleRings = 0;
      const mergeTargetId = activeConduit?.mergeTo?.conduitId ?? null;
      const forkSourceId = activeConduit?.forkFrom?.conduitId ?? null;

      for (let i = 0; i < this.portalRingMetas.length; i++) {
        const m = this.portalRingMetas[i];
        const touchesActive = m.conduitId === activeId
          || m.otherConduitId === activeId
          || (mergeTargetId !== null && m.conduitId === mergeTargetId && m.kind === 'full_merge')
          || (forkSourceId !== null && m.conduitId === forkSourceId && m.kind === 'split');

        let visScale = 1.0;
        let lum = 1.0;
        if (inAxialIsolation) {
          const withinSight = Math.abs(m.u - state.sliceU) <= Math.max(clipLimit * 1.65, 0.08);
          const onCurrentTunnel = m.conduitId === activeId
            || (mergeTargetId !== null && m.conduitId === mergeTargetId && m.kind === 'full_merge' && m.otherConduitId === activeId)
            || (forkSourceId !== null && m.conduitId === forkSourceId && m.kind === 'split' && m.otherConduitId === activeId);
          if (!onCurrentTunnel || !withinSight) {
            visScale = 0;
            lum = 0;
          }
        } else if (isCrossFilter) {
          visScale = 1.08;
          lum = 1.0;
        } else if (!touchesActive) {
          visScale = 0.90 * Math.max(0.25, alienTransition);
          lum = 0.36 * alienTransition;
        }

        _pos.set(m.x, m.y, m.z);
        if (visScale <= 0.01) {
          _scale.set(0, 0, 0);
        } else {
          visibleRings++;
          _scale.set(m.radius * visScale, m.radius * visScale, m.thicknessScale * visScale);
        }
        _mat4.compose(_pos, m.quat, _scale);
        this.portalRingMesh.setMatrixAt(i, _mat4);
        _col.copy(dimBg).lerp(m.baseColor, Math.min(1, lum));
        this.portalRingMesh.setColorAt(i, _col);
      }
      this.portalRingMesh.visible = visibleRings > 0;
      this.portalRingMesh.instanceMatrix.needsUpdate = true;
      if (this.portalRingMesh.instanceColor) this.portalRingMesh.instanceColor.needsUpdate = true;
    }

    // 2. Cross-Conduit Bridge Arches & High-Tier Leak Filaments LineSegments
    if (this.portalLines && this.portalLinePosAttr && this.portalLineColAttr && this.portalLineMetas.length > 0) {
      const posArr = this.portalLinePosAttr.array as Float32Array;
      const colArr = this.portalLineColAttr.array as Float32Array;
      const basePos = this.portalLineBasePos;
      const baseCol = this.portalLineBaseCol;
      let visibleGroups = 0;

      for (const meta of this.portalLineMetas) {
        const touchesActive = meta.fromConduitId === activeId || meta.toConduitId === activeId;
        const startF = meta.vertStart * 3;
        const endF = (meta.vertStart + meta.vertCount) * 3;

        let factor = 1.0;
        if (inAxialIsolation) {
          // Pure axial tunnel: hide all external cross-conduit arches & leak filaments
          factor = 0;
        } else if (isCrossFilter) {
          factor = 1.0;
        } else if (touchesActive) {
          factor = alienTransition;
        } else {
          factor = 0.34 * alienTransition;
        }

        if (factor <= 0.01) {
          posArr.fill(0, startF, endF);
          colArr.fill(0, startF, endF);
          continue;
        }
        visibleGroups++;
        for (let k = startF; k < endF; k += 3) {
          posArr[k] = basePos[k];
          posArr[k + 1] = basePos[k + 1];
          posArr[k + 2] = basePos[k + 2];
          colArr[k] = dimBg.r + (baseCol[k] - dimBg.r) * factor;
          colArr[k + 1] = dimBg.g + (baseCol[k + 1] - dimBg.g) * factor;
          colArr[k + 2] = dimBg.b + (baseCol[k + 2] - dimBg.b) * factor;
        }
      }

      this.portalLines.visible = visibleGroups > 0;
      this.portalLinePosAttr.needsUpdate = true;
      this.portalLineColAttr.needsUpdate = true;
    }
  }

  private updateSelectedTrace(
    selTrack: SpacetimeEntityTrack | null,
    state: Spacetime3DState,
    inAxialIsolation: boolean,
  ): void {
    if (!this.traceLine || !this.traceMat || !this.activeStageHalo || !this.activeStageHaloMat) return;
    if (!selTrack || !selTrack.stages.length) {
      this.traceLine.visible = false;
      this.activeStageHalo.visible = false;
      this.lastSelectedTraceEntity = null;
      return;
    }

    // Hide alien entity trace/halo cleanly when inside an axial tunnel of another world
    if (inAxialIsolation && !isEntityInActiveConduit(selTrack, this.model, state.sliceU, state.focusedConduitId, state.worldFilter)) {
      this.traceLine.visible = false;
      this.activeStageHalo.visible = false;
      return;
    }

    if (this.lastSelectedTraceEntity !== selTrack.entityId) {
      this.lastSelectedTraceEntity = selTrack.entityId;
      const stages = selTrack.stages;
      const maxWaypoints = 80;
      const pickedStages: SpacetimeEntityStage[] = stages.length <= maxWaypoints
        ? stages
        : Array.from({ length: maxWaypoints }, (_, k) =>
            stages[Math.round((k / (maxWaypoints - 1)) * (stages.length - 1))],
          );
      const stagePts: Vector3[] = pickedStages.map((st: SpacetimeEntityStage) => {
        const p = offsetPointOnConduit(st.u, st.angle, st.rad, this.conduitById(st.conduitId));
        return new Vector3(p.x, p.y, p.z);
      });
      if (stagePts.length >= 2) {
        const curve = new CatmullRomCurve3(stagePts);
        const sampled = curve.getPoints(Math.min(220, Math.max(28, stagePts.length * 10)));
        const oldGeo = this.traceLine.geometry;
        const nextGeo = new BufferGeometry().setFromPoints(sampled);
        this.traceLine.geometry = nextGeo;
        this.traceLine.computeLineDistances();
        oldGeo.dispose();
        this.traceMat.color.set(selTrack.kind === 'organization' ? ST3D_COLOR_ORG_ACTIVE : ST3D_COLOR_PERSON_ACTIVE);
      }
    }
    this.traceLine.visible = selTrack.stages.length >= 2;

    // Highlight halo around the entity's active stage at sliceU (or chosen stageIdx)
    const idx = Math.max(
      0,
      Math.min(
        selTrack.stages.length - 1,
        state.selectedStageIdx >= 0 ? state.selectedStageIdx : activeStageForU(selTrack, state.sliceU),
      ),
    );
    const st = selTrack.stages[idx];
    const p = offsetPointOnConduit(st.u, st.angle, st.rad, this.conduitById(st.conduitId));
    this.activeStageHalo.position.set(p.x, p.y, p.z);
    this.activeStageHaloMat.color.set(selTrack.kind === 'organization' ? ST3D_COLOR_ORG_ACTIVE : ST3D_COLOR_PERSON_ACTIVE);
    const ringScale = selTrack.kind === 'organization'
      ? orgScaleFactor(st.scaleWeight ?? 26, !!st.dissolved) * 1.15
      : 1.0;
    this.activeStageHalo.scale.set(ringScale, ringScale, ringScale);
    this.activeStageHalo.visible = true;
  }

  /** Fast screen-space proximity pick across events, persons, and orgs (strictly skips clipped/deduplicated/isolated nodes; allows clicking dimmed secondary conduits in free orbit!). */
  pickAt(
    px: number,
    py: number,
    width: number,
    height: number,
    camera: PerspectiveCamera,
    state: Spacetime3DState,
    axialBlend = this.lastAxialBlend,
  ): PickedTarget | null {
    let best: PickedTarget | null = null;
    let bestScore = Infinity;
    const hitRadiusPx = 19;
    const clipLimit = state.windowHalfSpan * 1.15;
    const axialClipActive = axialBlend > 0.25;
    const isMulti = this.isMultiWorldScene();
    const inAxialIsolation = isMulti && axialBlend > 0.35;

    const consider = (
      wx: number,
      wy: number,
      wz: number,
      priorityBias: number,
      factory: () => PickedTarget,
    ) => {
      _proj.set(wx, wy, wz).project(camera);
      if (_proj.z < -1 || _proj.z > 1) return;
      const sx = (_proj.x * 0.5 + 0.5) * width;
      const sy = (-_proj.y * 0.5 + 0.5) * height;
      const dist = Math.hypot(sx - px, sy - py);
      if (dist > hitRadiusPx) return;
      const score = dist + _proj.z * 3.5 + priorityBias;
      if (score < bestScore) {
        bestScore = score;
        best = factory();
      }
    };

    const worldLabelForConduit = (conduitId: string, worldKey?: string): string => {
      if (!isMulti) return '';
      if (worldKey) {
        const byWorld = this.model.conduits.find((c) => c.worldKey === worldKey && !c.forkFrom);
        if (byWorld) return byWorld.label;
      }
      const byId = this.conduitByIdExact(conduitId);
      return byId?.label ?? '';
    };

    // 1. Events (skip out-of-range events in axial mode AND alien-conduit events when axialBlend > 0.35; dimmed secondary conduits stay pickable in free orbit!)
    for (let i = 0; i < this.model.events.length; i++) {
      if (this.eventRenderedMask[i] === 0) continue;
      const ev = this.model.events[i];
      if (axialClipActive && Math.abs(ev.u - state.sliceU) > clipLimit) continue;
      const inActive = !isMulti || isEventInActiveConduit(ev, this.model, state.sliceU, state.focusedConduitId, state.worldFilter);
      if (inAxialIsolation && !inActive) continue;
      const fs = eventFocusScore(ev.u, state.sliceU, state.windowHalfSpan);
      const bias = (1 - fs) * 6 + (inActive ? 0 : 2.2);
      consider(this.eventPos[i * 3], this.eventPos[i * 3 + 1], this.eventPos[i * 3 + 2], bias, () => {
        const wLabel = isMulti
          ? (ev.isCrossWorld ? '跨界' : worldLabelForConduit(ev.conduitId, ev.worldKey))
          : '';
        return {
          kind: 'event',
          id: ev.id,
          title: ev.title,
          subtitle: wLabel ? `${wLabel} · ${ev.when}` : ev.when,
          u: ev.u,
          tick: ev.tick,
          stageIdx: 0,
          eventIdx: i,
          conduitId: ev.conduitId,
        };
      });
    }

    // 2. Persons (strictly synced with renderedPersonIdx & axial isolation!)
    for (let i = 0; i < this.personMetas.length; i++) {
      if (!this.renderedPersonIdx.has(i)) continue;
      const m = this.personMetas[i];
      const isSel = state.selectedEntityId === m.entityId;
      if (axialClipActive && !isSel && Math.abs(m.u - state.sliceU) > clipLimit) continue;
      const inActive = !isMulti || (this.entityInActiveMask[m.entityIdx] === 1 && (m.eventIdx < 0 || this.eventInActiveMask[m.eventIdx] === 1));
      if (inAxialIsolation && !inActive) continue;
      const fs = eventFocusScore(m.u, state.sliceU, state.windowHalfSpan);
      if (!isSel && fs < 0.20) continue;
      const bias = (isSel ? -2.5 : (1 - fs) * 5) + (inActive ? 0 : 2.2);
      consider(m.x, m.y, m.z, bias, () => ({
        kind: 'person',
        id: m.entityId,
        title: m.name,
        subtitle: `角色 · ${m.when}`,
        u: m.u,
        tick: m.tick,
        stageIdx: m.stageIdx,
        entityIdx: m.entityIdx,
        conduitId: m.conduitId,
      }));
    }

    // 3. Organizations (strictly synced with renderedOrgIdx & axial isolation!)
    for (let i = 0; i < this.orgMetas.length; i++) {
      if (!this.renderedOrgIdx.has(i)) continue;
      const m = this.orgMetas[i];
      const isSel = state.selectedEntityId === m.entityId;
      if (axialClipActive && !isSel && Math.abs(m.u - state.sliceU) > clipLimit) continue;
      const inActive = !isMulti || (this.entityInActiveMask[m.entityIdx] === 1 && (m.eventIdx < 0 || this.eventInActiveMask[m.eventIdx] === 1));
      if (inAxialIsolation && !inActive) continue;
      const fs = eventFocusScore(m.u, state.sliceU, state.windowHalfSpan);
      if (!isSel && fs < 0.20) continue;
      const bias = (isSel ? -2.5 : (1 - fs) * 4.5) + (inActive ? 0 : 2.2);
      consider(m.x, m.y, m.z, bias, () => ({
        kind: 'organization',
        id: m.entityId,
        title: m.name,
        subtitle: `组织 · 规模 ${Math.round(m.scaleWeight)} · ${m.when}`,
        u: m.u,
        tick: m.tick,
        stageIdx: m.stageIdx,
        entityIdx: m.entityIdx,
        conduitId: m.conduitId,
      }));
    }

    return best;
  }

  /** Expose projected active-entity points for HUD labeling without copying arrays. */
  getSelectedEntityPrimaryPos(state: Spacetime3DState, out: Vector3): { name: string; colorHex: string; when: string } | null {
    if (!state.selectedEntityId) return null;
    const ent = this.model.entities.find((e) => e.entityId === state.selectedEntityId);
    if (!ent || !ent.stages.length) return null;
    if (
      this.isMultiWorldScene()
      && this.lastAxialBlend > 0.35
      && !isEntityInActiveConduit(ent, this.model, state.sliceU, state.focusedConduitId, state.worldFilter)
    ) {
      return null;
    }
    const idx = Math.max(
      0,
      Math.min(
        ent.stages.length - 1,
        state.selectedStageIdx >= 0 ? state.selectedStageIdx : activeStageForU(ent, state.sliceU),
      ),
    );
    const st = ent.stages[idx];
    const p = offsetPointOnConduit(st.u, st.angle, st.rad, this.conduitById(st.conduitId));
    out.set(p.x, p.y, p.z);
    return { name: ent.name, colorHex: ent.colorHex, when: st.when };
  }

  getEndCapPositions(startOut: Vector3, endOut: Vector3, state?: Spacetime3DState): void {
    const conduit = state
      ? (activeConduitAtU(this.model, state.sliceU, effectiveFocusedId(this.model, state)) ?? this.primaryConduit())
      : this.primaryConduit();
    const uStart = conduit?.spinePoints[0]?.u ?? 0;
    const uEnd = conduit?.spinePoints[conduit.spinePoints.length - 1]?.u ?? 1;
    const s = spinePointAt(uStart, conduit);
    const e = spinePointAt(uEnd, conduit);
    startOut.set(s.x, s.y, s.z);
    endOut.set(e.x, e.y, e.z);
  }

  getConduitStartCapPosition(conduitId: string, out: Vector3): boolean {
    const c = this.conduitByIdExact(conduitId);
    if (!c || c.spinePoints.length < 2) return false;
    const s = spinePointAt(c.spinePoints[0].u, c);
    out.set(s.x, s.y, s.z);
    return true;
  }

  dispose(): void {
    if (this.traceLine) {
      this.traceLine.geometry.dispose();
    }
    for (const d of this.disposables) {
      try {
        d.dispose();
      } catch {
        // ignore double-dispose
      }
    }
    this.disposables.length = 0;
    this.conduitMeshes.clear();
    this.conduitMats.clear();
    this.conduitEntries.length = 0;
    this.portalRingMetas.length = 0;
    this.portalLineMetas.length = 0;
    this.rippleArcMetas.length = 0;
    this.rippleSourceEventIds.clear();
    this.rippleRingMesh = null;
    this.rippleRingMat = null;
    this.rippleBeamLines = null;
    this.rippleBeamPosAttr = null;
    this.rippleBeamColAttr = null;
    this.rippleBeamMat = null;
    this.rippleBeamBasePos = new Float32Array(0);
    this.rippleBeamVertT = new Float32Array(0);
    this.conduitVisMap.clear();
    this.conduitClipMinMap.clear();
    this.conduitClipMaxMap.clear();
    this.conduitDimBeforeMap.clear();
    this.conduitDimAfterMap.clear();
    this.conduitDimFactorMap.clear();
    this.root.clear();
  }
}
