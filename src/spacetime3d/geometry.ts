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
  Vector2,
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
  uToTick,
} from '../core/ui/spacetime-model';
import type {
  Spacetime3DState,
  SpacetimeCanvasTheme,
  SpacetimeConduit,
  SpacetimeEntityStage,
  SpacetimeEntityTrack,
  SpacetimeEventNode,
  SpacetimeFogSegment,
  SpacetimePortalLink,
  SpacetimeRippleArc,
  SpacetimeSaveAnchorMarker,
  SpacetimeSceneModel,
  SpacetimeTransitCorridor,
  SpacetimeTrialStub,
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

const MAX_FOG_RANGES = 8;
const MAX_AUX_SLOTS = 32;
const LOOP_EXPAND_COLLAPSED = 0.22;
const LOOP_EXPAND_OPEN = 1.0;
const FOG_MIST_DARK = new Color('#64748b');
const FOG_MIST_LIGHT = new Color('#94a3b8');
const SAVE_ANCHOR_GOLD_DARK = new Color('#fbbf24');
const SAVE_ANCHOR_GOLD_LIGHT = new Color('#d97706');
const SAVE_ANCHOR_SHEEN = new Color('#fef08a');
const SOLO_TRANSIT_DASHES = 28;
const SOLO_TRANSIT_STRANDS = 3;
const TRANSIT_CHEVRON_FRACS = [0.22, 0.42, 0.62, 0.82] as const;
const SNAPBACK_DASHES = 18;
const ANCHOR_RING_SIDES = 32;
const TEAM_ORB_SPEED = 0.22;
const SOLO_ORB_SPEED = 0.22;
const SNAPBACK_ORB_SPEED = 0.28;
const TRIAL_FALLBACK_COLORS = ['#fb7185', '#fb923c', '#c084fc', '#f472b6', '#a78bfa'];

export interface PickedTarget {
  kind: 'event' | 'person' | 'organization' | 'trial_stub' | 'conduit' | 'loop_anchor';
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
  fogRanges: Array<{ fromU: number; toU: number }>;
}

interface AuxTubeSlotMeta {
  slot: number;
  category: 'rewind_ghost' | 'excursion' | 'team_corridor' | 'trial_stub';
  id: string;
  conduitId?: string;
  parentConduitId: string;
  worldKey?: string;
  label: string;
  startU: number;
  endU: number;
  defaultDash: number;
  baseColor: Color;
  isTrial: boolean;
  trialStub?: SpacetimeTrialStub;
  pickSamples: Array<{ u: number; x: number; y: number; z: number; dx: number; dy: number; dz: number }>;
}

interface AuxRibMeta {
  slot: number;
  vertStart: number;
  vertCount: number;
  isTrial: boolean;
  color: Color;
  collapseDeltas?: Float32Array;
}

interface TransitCorridorMeta {
  corridor: SpacetimeTransitCorridor;
  parentConduitId: string;
  p0: Vector3;
  p1: Vector3;
  upVec: Vector3;
  sideVec: Vector3;
  archHeight: number;
  sideOffset: number;
  color: Color;
  auxSlot: number; // >= 0 for team corridors in temporalAuxTubeMesh, -1 for solo
  arcVertStart: number; // >= 0 for solo corridors in temporalArcLines
  arcVertCount: number;
  orbStart: number;
  orbCount: number;
  travelerColors: Color[];
}

interface TrialStubMeta {
  stub: SpacetimeTrialStub;
  idx: number;
  parentConduitId: string;
  auxSlot: number;
  color: Color;
  anchorPos: Vector3;
  tipExpandedPos: Vector3;
  tipParentPos: Vector3;
  tipQuat: Quaternion;
  dropVec: Vector3;
  sideVec: Vector3;
  dropHeight: number;
  sideBow: number;
  snapVertStart: number;
  snapVertCount: number;
  orbStart: number;
  orbCount: number;
  markerIdx: number;
}

interface SaveAnchorMeta {
  anchor: SpacetimeSaveAnchorMarker;
  parentConduitId: string;
  pos: Vector3;
  quat: Quaternion;
  tubeRadius: number;
  markerStartIdx: number; // 2 instances in temporalMarkerMesh (0 deg + 45 deg = 8-pt gilded star)
  ringVertStart: number; // >= 0 when ring is batched in temporalArcLines (single-world)
  ringVertCount: number;
}

interface PortalRingMeta {
  linkId: string;
  kind: SpacetimePortalLink['kind'] | 'save_anchor';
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
const _rotZ45 = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI * 0.25);

const CONDUIT_VERTEX = `
uniform float uStartU;
uniform float uEndU;
varying vec3 vNormalW;
varying vec3 vViewDirW;
varying float vU;
varying float vWorldU;
void main() {
  vU = uv.x;
  vWorldU = mix(uStartU, uEndU, uv.x);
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
uniform float uClipMinU;
uniform float uClipMaxU;
uniform float uDimBeforeU;
uniform float uDimAfterU;
uniform float uDimFactor;
uniform float uSliceGlowScale;
uniform vec2 uFogRanges[8];
uniform int uFogCount;
uniform vec3 uFogColor;
uniform float uFogBlind;
varying vec3 vNormalW;
varying vec3 vViewDirW;
varying float vU;
varying float vWorldU;
void main() {
  float worldU = vWorldU;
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
  float fogMask = 0.0;
  if (uFogBlind > 0.01 && uFogCount > 0) {
    for (int i = 0; i < 8; i++) {
      if (i >= uFogCount) break;
      vec2 rng = uFogRanges[i];
      float edgeIn = smoothstep(rng.x - 0.008, rng.x + 0.008, worldU);
      float edgeOut = 1.0 - smoothstep(rng.y - 0.008, rng.y + 0.008, worldU);
      fogMask = max(fogMask, edgeIn * edgeOut);
    }
    fogMask *= uFogBlind;
  }
  float ndotv = abs(dot(normalize(vNormalW), normalize(vViewDirW)));
  float fresnel = pow(1.0 - ndotv, 2.35);
  float sliceDist = abs(worldU - uSliceU);
  float sliceGlow = exp(-sliceDist * sliceDist * 55.0) * 0.24 * uSliceGlowScale * mix(1.0, 0.42, fogMask);
  float shimmer = 0.04 * sin(worldU * 42.0 - uTime * 1.4);
  float endCap = smoothstep(0.0, 0.04, vU) * smoothstep(1.0, 0.96, vU);
  float capBoost = (1.0 - endCap) * 0.28;
  vec3 col = mix(uBaseColor, uRimColor, clamp(fresnel * 0.85 + sliceGlow + capBoost, 0.0, 1.0));
  float fogAlphaMul = 1.0;
  if (fogMask > 0.001) {
    col = mix(col, uFogColor, fogMask * 0.78);
    float dashWave = 0.56 + 0.44 * smoothstep(-0.15, 0.25, sin(worldU * 150.0));
    fogAlphaMul = mix(1.0, 0.62 * dashWave, fogMask);
  }
  float alpha = clamp(uBaseAlpha + fresnel * uRimAlpha + sliceGlow * 0.55 + capBoost * 0.35 + shimmer, 0.02, 0.62) * uOpacityScale * segDim * fogAlphaMul;
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

const AUX_TUBE_VERTEX = `
attribute vec3 aColor;
attribute float aSlot;
attribute float aWorldU;
attribute vec3 aCollapseDelta;
attribute float aIsTrial;
uniform float uSlotAlpha[32];
uniform float uSlotDash[32];
uniform float uLoopExpand;
varying vec3 vNormalW;
varying vec3 vViewDirW;
varying vec3 vColor;
varying float vUvX;
varying float vWorldU;
varying float vSlotAlpha;
varying float vSlotDash;
void main() {
  float slotAlpha = 0.0;
  float slotDash = 0.0;
  int targetSlot = int(aSlot + 0.5);
  for (int i = 0; i < 32; i++) {
    if (i == targetSlot) {
      slotAlpha = uSlotAlpha[i];
      slotDash = uSlotDash[i];
    }
  }
  vSlotAlpha = slotAlpha;
  vSlotDash = slotDash;
  vColor = aColor;
  vUvX = uv.x;
  vWorldU = aWorldU;
  if (slotAlpha <= 0.004) {
    vNormalW = vec3(0.0, 1.0, 0.0);
    vViewDirW = vec3(0.0, 0.0, 1.0);
    gl_Position = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }
  vec3 pos = position;
  if (aIsTrial > 0.5) {
    pos -= aCollapseDelta * (1.0 - uLoopExpand);
  }
  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewDirW = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const AUX_TUBE_FRAGMENT = `
uniform float uTime;
uniform float uBaseAlpha;
uniform float uRimAlpha;
varying vec3 vNormalW;
varying vec3 vViewDirW;
varying vec3 vColor;
varying float vUvX;
varying float vWorldU;
varying float vSlotAlpha;
varying float vSlotDash;
void main() {
  if (vSlotAlpha <= 0.004) discard;
  float ndotv = abs(dot(normalize(vNormalW), normalize(vViewDirW)));
  float fresnel = pow(1.0 - ndotv, 2.05);
  float endCap = smoothstep(0.0, 0.05, vUvX) * smoothstep(1.0, 0.95, vUvX);
  float capBoost = (1.0 - endCap) * 0.28;
  float shimmer = 0.045 * sin(vUvX * 36.0 - uTime * 2.2);
  float dashMul = 1.0;
  if (vSlotDash > 0.01) {
    float dashPat = 0.36 + 0.64 * smoothstep(-0.12, 0.22, sin(vUvX * 92.0 - uTime * 0.7));
    dashMul = mix(1.0, dashPat, clamp(vSlotDash, 0.0, 1.0));
  }
  vec3 rimCol = mix(vColor, vec3(1.0), 0.34);
  vec3 col = mix(vColor * 0.76, rimCol, clamp(fresnel * 0.88 + capBoost, 0.0, 1.0));
  float alpha = clamp((uBaseAlpha + fresnel * uRimAlpha + capBoost * 0.24 + shimmer) * dashMul, 0.02, 0.74) * vSlotAlpha;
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

function isAuxConduitKind(kind: SpacetimeConduit['kind']): boolean {
  return kind === 'ghost' || kind === 'trial';
}

function isUInFogRanges(u: number, ranges: ReadonlyArray<{ fromU: number; toU: number }>): boolean {
  for (let i = 0; i < ranges.length; i++) {
    if (u >= ranges[i].fromU && u <= ranges[i].toU) return true;
  }
  return false;
}

/** Build a lightweight 24-triangle 3D solid crossed-bar "X" BufferGeometry (immune to Windows ANGLE 1px lineWidth clamp). */
function buildCrossedXGeometry(armHalfLen = 0.24, barHalfThick = 0.046, barHalfDepth = 0.046): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  const addRotatedBox = (hx: number, hy: number, hz: number, angleZ: number) => {
    const c = Math.cos(angleZ);
    const s = Math.sin(angleZ);
    const rotPos = (x: number, y: number, z: number): [number, number, number] => [
      x * c - y * s,
      x * s + y * c,
      z,
    ];
    const rotNorm = (nx: number, ny: number, nz: number): [number, number, number] => [
      nx * c - ny * s,
      nx * s + ny * c,
      nz,
    ];
    const faces: Array<{ n: [number, number, number]; verts: Array<[number, number, number]> }> = [
      { n: [0, 0, 1], verts: [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]] },
      { n: [0, 0, -1], verts: [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]] },
      { n: [0, 1, 0], verts: [[-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]] },
      { n: [0, -1, 0], verts: [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]] },
      { n: [1, 0, 0], verts: [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]] },
      { n: [-1, 0, 0], verts: [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]] },
    ];
    for (const face of faces) {
      const base = positions.length / 3;
      const rn = rotNorm(face.n[0], face.n[1], face.n[2]);
      for (const v of face.verts) {
        const rp = rotPos(v[0], v[1], v[2]);
        positions.push(rp[0], rp[1], rp[2]);
        normals.push(rn[0], rn[1], rn[2]);
      }
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  };

  addRotatedBox(armHalfLen, barHalfThick, barHalfDepth, Math.PI * 0.25);
  addRotatedBox(armHalfLen, barHalfThick, barHalfDepth, -Math.PI * 0.25);

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geo.setIndex(indices);
  return geo;
}

function evalTransitCurvePoint(meta: TransitCorridorMeta, t: number, out: Vector3): Vector3 {
  const tc = Math.max(0, Math.min(1, t));
  const lift = Math.sin(tc * Math.PI);
  return out.set(
    meta.p0.x + (meta.p1.x - meta.p0.x) * tc + meta.upVec.x * lift * meta.archHeight + meta.sideVec.x * lift * meta.sideOffset,
    meta.p0.y + (meta.p1.y - meta.p0.y) * tc + meta.upVec.y * lift * meta.archHeight + meta.sideVec.y * lift * meta.sideOffset,
    meta.p0.z + (meta.p1.z - meta.p0.z) * tc + meta.upVec.z * lift * meta.archHeight + meta.sideVec.z * lift * meta.sideOffset,
  );
}

function evalTrialTipPosition(meta: TrialStubMeta, loopExpand: number, out: Vector3): Vector3 {
  return out.set(
    meta.tipParentPos.x + (meta.tipExpandedPos.x - meta.tipParentPos.x) * loopExpand,
    meta.tipParentPos.y + (meta.tipExpandedPos.y - meta.tipParentPos.y) * loopExpand,
    meta.tipParentPos.z + (meta.tipExpandedPos.z - meta.tipParentPos.z) * loopExpand,
  );
}

function evalSnapbackCurvePoint(meta: TrialStubMeta, t: number, loopExpand: number, out: Vector3): Vector3 {
  const tc = Math.max(0, Math.min(1, t));
  const drop = Math.sin(tc * Math.PI);
  const tipX = meta.tipParentPos.x + (meta.tipExpandedPos.x - meta.tipParentPos.x) * loopExpand;
  const tipY = meta.tipParentPos.y + (meta.tipExpandedPos.y - meta.tipParentPos.y) * loopExpand;
  const tipZ = meta.tipParentPos.z + (meta.tipExpandedPos.z - meta.tipParentPos.z) * loopExpand;
  const dropScale = meta.dropHeight * (0.45 + 0.55 * loopExpand);
  const bowScale = meta.sideBow * (0.45 + 0.55 * loopExpand);
  return out.set(
    tipX + (meta.anchorPos.x - tipX) * tc + meta.dropVec.x * drop * dropScale + meta.sideVec.x * drop * bowScale,
    tipY + (meta.anchorPos.y - tipY) * tc + meta.dropVec.y * drop * dropScale + meta.sideVec.y * drop * bowScale,
    tipZ + (meta.anchorPos.z - tipZ) * tc + meta.dropVec.z * drop * dropScale + meta.sideVec.z * drop * bowScale,
  );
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
  // M28.5: Single batched LineSegments for Ω detour collars/rails & local-speed hoops (+1 DC only when segments exist)
  private timeSegLines: LineSegments | null = null;
  private timeSegMat: LineBasicMaterial | null = null;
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

  // M28 Temporal branch visuals (+0 DC when no M28 data; strictly <= +4 DC when all 4 primitives active)
  private hasTemporalVisuals = false;
  private saveAnchorRingsInPortalMesh = false;
  private auxTubeMetas: AuxTubeSlotMeta[] = [];
  private auxRibMetas: AuxRibMeta[] = [];
  private transitCorridorMetas: TransitCorridorMeta[] = [];
  private trialStubMetas: TrialStubMeta[] = [];
  private saveAnchorMetas: SaveAnchorMeta[] = [];
  private fogSegmentConduitMap = new Map<string, SpacetimeFogSegment>();
  private temporalAuxTubeMesh: Mesh | null = null;
  private temporalAuxTubeMat: ShaderMaterial | null = null;
  private auxSlotAlphas = new Float32Array(MAX_AUX_SLOTS);
  private auxSlotDashes = new Float32Array(MAX_AUX_SLOTS);
  private temporalArcLines: LineSegments | null = null;
  private temporalArcBasePos = new Float32Array(0);
  private temporalArcPosAttr: BufferAttribute | null = null;
  private temporalArcColAttr: BufferAttribute | null = null;
  private temporalArcMat: LineBasicMaterial | null = null;
  private temporalOrbMesh: InstancedMesh | null = null;
  private temporalOrbMat: MeshStandardMaterial | null = null;
  private temporalOrbCount = 0;
  private temporalOrbBaseIdx = 0;
  private temporalOrbScaleMul = 1.0;
  private temporalMarkerMesh: InstancedMesh | null = null;
  private temporalMarkerMat: MeshStandardMaterial | null = null;
  private loopExpandCurrent = LOOP_EXPAND_OPEN;
  private loopExpandTarget = LOOP_EXPAND_OPEN;
  private loopExpandInitialized = false;
  private lastTemporalFlowSec = -1;
  private lastRibLoopExpand = -1;

  // Optional live hover target for crisp 3D luminous highlight
  private hoverTarget: { kind: PickedTarget['kind']; id: string; stageIdx: number } | null = null;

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

  private hasMultipleConduits(): boolean {
    return this.isMultiWorldScene() || this.model.conduits.length > 1;
  }

  private detectTemporalData(): boolean {
    return Boolean(
      this.model.hasTemporalBranches
      || this.model.conduits.some((c) => isAuxConduitKind(c.kind))
      || (this.model.transitCorridors && this.model.transitCorridors.length > 0)
      || (this.model.trialStubs && this.model.trialStubs.length > 0)
      || (this.model.fogSegments && this.model.fogSegments.length > 0)
      || (this.model.saveAnchors && this.model.saveAnchors.length > 0),
    );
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
    this.hasTemporalVisuals = this.detectTemporalData();
    this.buildStarfield();
    this.buildConduitsAndRibs();
    this.buildFlowChevrons();
    this.buildPortalsAndLinks();
    this.buildTemporalArcsOrbsMarkers();
    this.buildSliceLens();
    this.buildEventsAndEntities();
    this.buildEdges();
    this.buildRipples();
    this.buildSelectedTrace();
    this.applyTheme(this.theme);
  }

  setHoverTarget(target: { kind: PickedTarget['kind']; id: string; stageIdx: number } | null): void {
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
    this.auxTubeMetas = [];
    this.auxRibMetas = [];
    this.transitCorridorMetas = [];
    this.trialStubMetas = [];
    this.saveAnchorMetas = [];
    this.fogSegmentConduitMap.clear();
    if (this.model.fogSegments?.length) {
      for (const seg of this.model.fogSegments) {
        this.fogSegmentConduitMap.set(seg.id, seg);
      }
    }

    this.timeSegLines = null;
    this.timeSegMat = null;
    const timeSegVerts: number[] = [];
    const timeSegCols: number[] = [];
    const pushTimeSeg = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, col: Color) => {
      timeSegVerts.push(ax, ay, az, bx, by, bz);
      timeSegCols.push(col.r, col.g, col.b, col.r, col.g, col.b);
    };

    const pushSeg = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, uA: number, uB: number, col: Color) => {
      ribVerts.push(ax, ay, az, bx, by, bz);
      ribCols.push(col.r, col.g, col.b, col.r, col.g, col.b);
      ribUs.push(uA, uB);
    };

    const fogSegsAll = this.model.fogSegments || [];
    const fogColorInit = this.theme === 'daylight' ? FOG_MIST_LIGHT : FOG_MIST_DARK;

    for (const conduit of this.model.conduits) {
      if (isAuxConduitKind(conduit.kind)) continue;
      const pts = conduit.spinePoints.map((p) => new Vector3(p.x, p.y, p.z));
      if (pts.length < 2) continue;

      const uStart = conduit.spinePoints[0].u;
      const uEnd = conduit.spinePoints[conduit.spinePoints.length - 1].u;
      const uSpan = Math.max(0.02, uEnd - uStart);
      const spanFrac = Math.max(0.25, Math.min(1, uSpan));

      const hasOmega = Boolean(conduit.timeSegments?.some((s) => s.kind === 'omega'));
      const tubeSegs = hasOmega
        ? Math.min(280, Math.max(48, Math.round(baseTubeSegs * spanFrac), conduit.spinePoints.length * 2))
        : Math.max(24, Math.round(baseTubeSegs * spanFrac));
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

      // Collect M28 future-jump absence fog intervals covering this conduit (+0 DC shader uniform!)
      const fogRanges: Array<{ fromU: number; toU: number }> = [];
      for (const seg of fogSegsAll) {
        if (fogRanges.length >= MAX_FOG_RANGES) break;
        if (seg.totalEvents > 0 && seg.revealedCount >= seg.totalEvents) continue;
        const matchesConduit = seg.conduitId === conduit.id
          || (!seg.conduitId && conduit.id === 'main')
          || (Boolean(seg.worldKey) && conduit.worldKey === seg.worldKey && seg.toU >= uStart && seg.fromU <= uEnd);
        if (!matchesConduit) continue;
        const lo = Math.max(uStart, Math.min(seg.fromU, seg.toU));
        const hi = Math.min(uEnd, Math.max(seg.fromU, seg.toU));
        if (hi - lo > 0.002) {
          fogRanges.push({ fromU: lo, toU: hi });
        }
      }
      const fogUniformVecs: Vector2[] = Array.from({ length: MAX_FOG_RANGES }, (_, idx) =>
        idx < fogRanges.length ? new Vector2(fogRanges[idx].fromU, fogRanges[idx].toU) : new Vector2(-1, -1),
      );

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
          uFogRanges: { value: fogUniformVecs },
          uFogCount: { value: fogRanges.length },
          uFogColor: { value: fogColorInit.clone() },
          uFogBlind: { value: 0.0 },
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

      // M28.5: Batched glowing Ω arch collars/rails & local-speed hoops for this conduit (+1 DC TOTAL for entire scene)
      if (conduit.timeSegments?.length) {
        const segSides = 28;
        const emitRingAt = (uRing: number, radMul: number, col: Color) => {
          const uc = clampUOnConduit(uRing, conduit);
          for (let s = 0; s < segSides; s++) {
            const a0 = (s / segSides) * Math.PI * 2;
            const a1 = ((s + 1) / segSides) * Math.PI * 2;
            const p0 = offsetPointOnConduit(uc, a0, radMul, conduit);
            const p1 = offsetPointOnConduit(uc, a1, radMul, conduit);
            pushTimeSeg(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, col);
          }
        };
        const emitRails = (uA: number, uB: number, steps: number, railCount: number, radMul: number, col: Color) => {
          for (let r = 0; r < railCount; r++) {
            const ang = (r / railCount) * Math.PI * 2;
            for (let k = 0; k < steps; k++) {
              const ua = uA + (k / steps) * (uB - uA);
              const ub = uA + ((k + 1) / steps) * (uB - uA);
              const p0 = offsetPointOnConduit(ua, ang, radMul, conduit);
              const p1 = offsetPointOnConduit(ub, ang, radMul, conduit);
              pushTimeSeg(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, col);
            }
          }
        };
        for (const seg of conduit.timeSegments) {
          const col = safeColor(seg.colorHex, seg.kind === 'omega' ? '#22d3ee' : '#fb923c');
          if (seg.kind === 'omega') {
            emitRingAt(seg.startU, 1.14, col);
            emitRingAt(seg.startU, 1.04, col);
            emitRingAt(seg.endU, 1.14, col);
            emitRingAt(seg.endU, 1.04, col);
            const archRings = 7;
            for (let k = 1; k < archRings; k++) {
              emitRingAt(seg.startU + (k / archRings) * (seg.endU - seg.startU), 1.04, col);
            }
            emitRails(seg.startU, seg.endU, 14, 4, 1.05, col);
          } else {
            const isFast = (seg.rate ?? 1) > 1;
            const hoopCount = isFast ? 12 : 5;
            for (let k = 0; k <= hoopCount; k++) {
              emitRingAt(seg.startU + (k / hoopCount) * (seg.endU - seg.startU), isFast ? 1.07 : 1.05, col);
            }
            emitRails(seg.startU, seg.endU, 8, 4, 1.03, col);
          }
        }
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
        fogRanges,
      });
    }

    // M28 Primitive (a)+(b)+(c): Merge ghost, excursion, team corridor & trial stub tubes into ONE Mesh (+1 DC TOTAL)
    // and fold their structural ribs/rings directly into this.ribLines (+0 DC!).
    if (this.hasTemporalVisuals) {
      this.buildTemporalAuxTubesAndRibs(ribVerts, ribCols, ribUs);
    }

    if (ribVerts.length) {
      this.ribBasePos = new Float32Array(ribVerts);
      this.ribVertU = new Float32Array(ribUs);
      const ribGeo = this.track(new BufferGeometry());
      this.ribPosAttr = new BufferAttribute(new Float32Array(ribVerts), 3);
      if (isMulti || this.hasTemporalVisuals) this.ribPosAttr.setUsage(DynamicDrawUsage);
      ribGeo.setAttribute('position', this.ribPosAttr);

      this.ribColAttr = new BufferAttribute(new Float32Array(ribCols), 3);
      if (isMulti || this.hasTemporalVisuals) this.ribColAttr.setUsage(DynamicDrawUsage);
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

    if (timeSegVerts.length) {
      const tsGeo = this.track(new BufferGeometry());
      tsGeo.setAttribute('position', new BufferAttribute(new Float32Array(timeSegVerts), 3));
      tsGeo.setAttribute('color', new BufferAttribute(new Float32Array(timeSegCols), 3));
      this.timeSegMat = this.track(new LineBasicMaterial({
        color: 0xffffff,
        vertexColors: true,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      }));
      this.timeSegLines = new LineSegments(tsGeo, this.timeSegMat);
      this.timeSegLines.frustumCulled = false;
      this.timeSegLines.renderOrder = 3;
      this.root.add(this.timeSegLines);
    }
  }

  private buildTemporalAuxTubesAndRibs(ribVerts: number[], ribCols: number[], ribUs: number[]): void {
    const mergedPos: number[] = [];
    const mergedNorm: number[] = [];
    const mergedUv: number[] = [];
    const mergedCol: number[] = [];
    const mergedSlot: number[] = [];
    const mergedWorldU: number[] = [];
    const mergedCollapse: number[] = [];
    const mergedIsTrial: number[] = [];
    const mergedIndices: number[] = [];

    const appendTubeGeo = (
      geo: BufferGeometry,
      slot: number,
      col: Color,
      uStart: number,
      uEnd: number,
      isTrial: boolean,
      collapseFn?: (vx: number, vy: number, vz: number, uLocal: number, uWorld: number) => [number, number, number],
    ) => {
      const posAttr = geo.getAttribute('position') as BufferAttribute;
      const normAttr = geo.getAttribute('normal') as BufferAttribute;
      const uvAttr = geo.getAttribute('uv') as BufferAttribute;
      const idxAttr = geo.getIndex();
      const baseVertex = mergedPos.length / 3;
      const uSpan = uEnd - uStart;

      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const vz = posAttr.getZ(i);
        const uLocal = Math.max(0, Math.min(1, uvAttr.getX(i)));
        const vLocal = uvAttr.getY(i);
        const uWorld = uStart + uLocal * uSpan;
        mergedPos.push(vx, vy, vz);
        mergedNorm.push(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i));
        mergedUv.push(uLocal, vLocal);
        mergedCol.push(col.r, col.g, col.b);
        mergedSlot.push(slot);
        mergedWorldU.push(uWorld);
        if (isTrial && collapseFn) {
          const [dx, dy, dz] = collapseFn(vx, vy, vz, uLocal, uWorld);
          mergedCollapse.push(dx, dy, dz);
        } else {
          mergedCollapse.push(0, 0, 0);
        }
        mergedIsTrial.push(isTrial ? 1.0 : 0.0);
      }

      if (idxAttr) {
        for (let j = 0; j < idxAttr.count; j++) {
          mergedIndices.push(idxAttr.getX(j) + baseVertex);
        }
      } else {
        for (let j = 0; j < posAttr.count; j++) {
          mergedIndices.push(baseVertex + j);
        }
      }
    };

    const pushAuxRibSeg = (
      ax: number, ay: number, az: number,
      bx: number, by: number, bz: number,
      uA: number, uB: number,
      col: Color,
      deltas?: number[],
      dAx = 0, dAy = 0, dAz = 0,
      dBx = 0, dBy = 0, dBz = 0,
    ) => {
      ribVerts.push(ax, ay, az, bx, by, bz);
      ribCols.push(col.r, col.g, col.b, col.r, col.g, col.b);
      ribUs.push(uA, uB);
      if (deltas) {
        deltas.push(dAx, dAy, dAz, dBx, dBy, dBz);
      }
    };

    const allocSlot = (): number => Math.min(MAX_AUX_SLOTS - 1, this.auxTubeMetas.length);

    // 1 & 2. Ghost (rewind_ghost) & Past Excursion (excursion) conduits
    for (const conduit of this.model.conduits) {
      if (conduit.kind !== 'ghost' || conduit.spinePoints.length < 2) continue;
      if (this.auxTubeMetas.length >= MAX_AUX_SLOTS) break;
      const pts = conduit.spinePoints.map((p) => new Vector3(p.x, p.y, p.z));
      const uStart = conduit.spinePoints[0].u;
      const uEnd = conduit.spinePoints[conduit.spinePoints.length - 1].u;
      const uSpan = Math.max(0.015, uEnd - uStart);
      const isExcursion = conduit.subKind === 'excursion';
      const baseColor = safeColor(conduit.colorHex, isExcursion ? '#22d3ee' : '#c4b5fd');
      const slot = allocSlot();

      const segs = Math.max(20, Math.min(72, Math.round(44 * Math.max(0.35, uSpan))));
      const curve = new CatmullRomCurve3(pts);
      const meanRad = Math.max(0.24, conduit.spinePoints.reduce((s, p) => s + p.radius, 0) / conduit.spinePoints.length);
      const tubeGeo = new TubeGeometry(curve, segs, meanRad, 18, false);
      const posAttr = tubeGeo.getAttribute('position') as BufferAttribute;
      const uvAttr = tubeGeo.getAttribute('uv') as BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        const uLocal = Math.max(0, Math.min(1, uvAttr.getX(i)));
        const uWorld = uStart + uLocal * uSpan;
        curve.getPointAt(uLocal, _pos);
        const targetRad = Math.max(0.24, tubeRadiusAt(uWorld, conduit));
        const ratio = targetRad / Math.max(0.1, meanRad);
        posAttr.setXYZ(
          i,
          _pos.x + (posAttr.getX(i) - _pos.x) * ratio,
          _pos.y + (posAttr.getY(i) - _pos.y) * ratio,
          _pos.z + (posAttr.getZ(i) - _pos.z) * ratio,
        );
      }
      posAttr.needsUpdate = true;
      tubeGeo.computeVertexNormals();

      appendTubeGeo(tubeGeo, slot, baseColor, uStart, uEnd, false);
      tubeGeo.dispose();

      // Merge structural ribs & rings into this.ribLines (+0 DC)
      const ribVertStart = ribVerts.length / 3;
      const ribSegs = Math.max(12, Math.round(28 * Math.max(0.35, uSpan)));
      for (let r = 0; r < 4; r++) {
        const ang = (r / 4) * Math.PI * 2;
        for (let s = 0; s < ribSegs; s++) {
          const u0 = uStart + (s / ribSegs) * uSpan;
          const u1 = uStart + ((s + 1) / ribSegs) * uSpan;
          const a = offsetPointOnConduit(u0, ang, 1.01, conduit);
          const b = offsetPointOnConduit(u1, ang, 1.01, conduit);
          pushAuxRibSeg(a.x, a.y, a.z, b.x, b.y, b.z, u0, u1, baseColor);
        }
      }
      const ringCount = Math.max(4, Math.round(9 * Math.max(0.35, uSpan)));
      const ringSides = 20;
      for (let k = 0; k < ringCount; k++) {
        const u = ringCount <= 1 ? uStart : uStart + (k / (ringCount - 1)) * uSpan;
        for (let s = 0; s < ringSides; s++) {
          const a0 = (s / ringSides) * Math.PI * 2;
          const a1 = ((s + 1) / ringSides) * Math.PI * 2;
          const p0 = offsetPointOnConduit(u, a0, 1.012, conduit);
          const p1 = offsetPointOnConduit(u, a1, 1.012, conduit);
          pushAuxRibSeg(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, u, u, baseColor);
        }
      }
      const ribVertCount = (ribVerts.length / 3) - ribVertStart;
      if (ribVertCount > 0) {
        this.auxRibMetas.push({
          slot,
          vertStart: ribVertStart,
          vertCount: ribVertCount,
          isTrial: false,
          color: baseColor.clone(),
        });
      }

      // Spine pick samples for low-priority click-to-focus
      const pickSamples: AuxTubeSlotMeta['pickSamples'] = [];
      const sampleN = 10;
      for (let k = 1; k < sampleN; k++) {
        const u = uStart + (k / sampleN) * uSpan;
        const sp = spinePointAt(u, conduit);
        pickSamples.push({ u, x: sp.x, y: sp.y, z: sp.z, dx: 0, dy: 0, dz: 0 });
      }

      this.auxTubeMetas.push({
        slot,
        category: isExcursion ? 'excursion' : 'rewind_ghost',
        id: conduit.id,
        conduitId: conduit.id,
        parentConduitId: conduit.forkFrom?.conduitId ?? conduit.mergeTo?.conduitId ?? 'main',
        worldKey: conduit.parentWorldKey ?? conduit.worldKey,
        label: conduit.label || (isExcursion ? '过往游历支管' : '旧线残影管'),
        startU: uStart,
        endU: uEnd,
        defaultDash: isExcursion ? 0.25 : 1.0,
        baseColor,
        isTrial: false,
        pickSamples,
      });
    }

    // 3. Transit Corridors (build metadata for ALL corridors; merge isTeam === true glass corridors into temporalAuxTubeMesh!)
    const corridors = this.model.transitCorridors || [];
    for (let cIdx = 0; cIdx < corridors.length; cIdx++) {
      const corridor = corridors[cIdx];
      const fromC = this.conduitById(corridor.fromConduitId);
      const toC = this.conduitById(corridor.toConduitId);
      if (!fromC || !toC) continue;
      const uFrom = clampUOnConduit(corridor.fromU, fromC);
      const uTo = clampUOnConduit(corridor.toU, toC);
      const sp0 = spinePointAt(uFrom, fromC);
      const sp1 = spinePointAt(uTo, toC);
      const p0 = new Vector3(sp0.x, sp0.y, sp0.z);
      const p1 = new Vector3(sp1.x, sp1.y, sp1.z);

      const uMid = (uFrom + uTo) * 0.5;
      const frMid = spineFrameAt(safeFrameUOnConduit(uMid, fromC), fromC);
      const upVec = new Vector3(frMid.b.x, frMid.b.y, frMid.b.z);
      if (upVec.y < 0) upVec.negate();
      if (upVec.lengthSq() < 1e-4) upVec.set(0, 1, 0);
      upVec.normalize();
      const sideVec = new Vector3(frMid.n.x, frMid.n.y, frMid.n.z);
      if (sideVec.lengthSq() < 1e-4) sideVec.set(1, 0, 0);
      sideVec.normalize();

      // Anchor rewind arrival right onto the outer rim of the landing ring rather than buried inside the trunk centerline
      if (corridor.kind === 'rewind' && !isAuxConduitKind(toC.kind)) {
        const landRad = tubeRadiusAt(uTo, toC) * 0.92;
        p1.addScaledVector(upVec, landRad);
      }

      const baseRad = Math.max(tubeRadiusAt(uFrom, fromC), tubeRadiusAt(uTo, toC), ST3D_BASE_RADIUS);
      const chord = p0.distanceTo(p1);
      const archHeight = Math.max(baseRad * 1.95, Math.min(baseRad * 3.35, chord * 0.34)) + (cIdx % 3) * 0.38;
      const sideOffset = (cIdx === 0 ? 0 : ((cIdx % 2 === 1 ? 1 : -1) * Math.ceil(cIdx / 2) * 0.42));

      const defaultColor = corridor.kind === 'future_jump'
        ? '#fbbf24'
        : corridor.kind === 'excursion'
          ? '#22d3ee'
          : '#c084fc';
      const color = safeColor(corridor.colorHex, defaultColor);
      const travelerColors = (corridor.travelerColors && corridor.travelerColors.length > 0
        ? corridor.travelerColors
        : [corridor.colorHex || defaultColor]
      ).slice(0, 8).map((hex) => safeColor(hex, defaultColor));

      const meta: TransitCorridorMeta = {
        corridor,
        parentConduitId: fromC.id,
        p0,
        p1,
        upVec,
        sideVec,
        archHeight,
        sideOffset,
        color,
        auxSlot: -1,
        arcVertStart: -1,
        arcVertCount: 0,
        orbStart: -1,
        orbCount: 0,
        travelerColors,
      };

      if (corridor.isTeam && this.auxTubeMetas.length < MAX_AUX_SLOTS) {
        const slot = allocSlot();
        meta.auxSlot = slot;
        const curvePts: Vector3[] = [];
        const samples = 20;
        for (let s = 0; s <= samples; s++) {
          curvePts.push(evalTransitCurvePoint(meta, s / samples, new Vector3()));
        }
        const curve = new CatmullRomCurve3(curvePts);
        const corrRadius = 0.40;
        const tubeGeo = new TubeGeometry(curve, 32, corrRadius, 14, false);
        appendTubeGeo(tubeGeo, slot, color, 0, 1, false);
        tubeGeo.dispose();

        // 7 subtle cross-section rings along the team wormhole corridor in this.ribLines (+0 DC)
        const ribVertStart = ribVerts.length / 3;
        const ringCount = 7;
        const ringSides = 16;
        const tan = new Vector3();
        const nVec = new Vector3();
        const bVec = new Vector3();
        for (let k = 1; k <= ringCount; k++) {
          const t = k / (ringCount + 1);
          evalTransitCurvePoint(meta, t, _pos);
          evalTransitCurvePoint(meta, Math.max(0, t - 0.01), _pos2);
          evalTransitCurvePoint(meta, Math.min(1, t + 0.01), _pos3);
          tan.subVectors(_pos3, _pos2);
          if (tan.lengthSq() < 1e-6) tan.set(1, 0, 0);
          else tan.normalize();
          nVec.crossVectors(tan, _up);
          if (nVec.lengthSq() < 1e-4) nVec.crossVectors(tan, sideVec);
          nVec.normalize();
          bVec.crossVectors(nVec, tan).normalize();
          for (let s = 0; s < ringSides; s++) {
            const a0 = (s / ringSides) * Math.PI * 2;
            const a1 = ((s + 1) / ringSides) * Math.PI * 2;
            const c0 = Math.cos(a0) * corrRadius * 1.02;
            const s0 = Math.sin(a0) * corrRadius * 1.02;
            const c1 = Math.cos(a1) * corrRadius * 1.02;
            const s1 = Math.sin(a1) * corrRadius * 1.02;
            pushAuxRibSeg(
              _pos.x + nVec.x * c0 + bVec.x * s0,
              _pos.y + nVec.y * c0 + bVec.y * s0,
              _pos.z + nVec.z * c0 + bVec.z * s0,
              _pos.x + nVec.x * c1 + bVec.x * s1,
              _pos.y + nVec.y * c1 + bVec.y * s1,
              _pos.z + nVec.z * c1 + bVec.z * s1,
              t, t, color,
            );
          }
        }
        const ribVertCount = (ribVerts.length / 3) - ribVertStart;
        if (ribVertCount > 0) {
          this.auxRibMetas.push({
            slot,
            vertStart: ribVertStart,
            vertCount: ribVertCount,
            isTrial: false,
            color: color.clone(),
          });
        }

        this.auxTubeMetas.push({
          slot,
          category: 'team_corridor',
          id: corridor.id,
          parentConduitId: fromC.id,
          worldKey: corridor.worldKey,
          label: corridor.label || '团队跃迁光廊',
          startU: Math.min(uFrom, uTo),
          endU: Math.max(uFrom, uTo),
          defaultDash: 0.0,
          baseColor: color,
          isTrial: false,
          pickSamples: [],
        });
      }

      this.transitCorridorMetas.push(meta);
    }

    // 4. Progressive Death-Loop Trial Stubs (each grows forward from safe anchorU -> death endU)
    const stubs = this.model.trialStubs || [];
    const coveredTrialConduits = new Set<string>();
    for (let tIdx = 0; tIdx < stubs.length; tIdx++) {
      if (this.auxTubeMetas.length >= MAX_AUX_SLOTS) break;
      const stub = stubs[tIdx];
      const parentC = this.conduitById(stub.parentConduitId);
      if (!parentC) continue;

      const stubConduit = this.conduitByIdExact(stub.conduitId);
      if (stubConduit) coveredTrialConduits.add(stubConduit.id);

      const uAnchor = clampUOnConduit(stub.anchorU, parentC);
      const rawEndU = clampUOnConduit(stub.endU, parentC);
      const effEndU = rawEndU > uAnchor + 0.012
        ? rawEndU
        : Math.min(parentC.spinePoints[parentC.spinePoints.length - 1]?.u ?? 1, uAnchor + 0.04);
      const uSpan = Math.max(0.015, effEndU - uAnchor);

      const color = safeColor(stub.colorHex, TRIAL_FALLBACK_COLORS[tIdx % TRIAL_FALLBACK_COLORS.length]);
      const stubRadius = Math.min(0.38, Math.max(0.32, 0.32 + Math.min(0.06, tIdx * 0.014)));
      const slot = allocSlot();

      // Prefer exact spinePoints from model.conduits (respecting 1..8 world anti-collision), else synthesize downward stepped fan
      const spinePts: Vector3[] = [];
      const spineUs: number[] = [];
      if (stubConduit && stubConduit.spinePoints.length >= 2) {
        for (const pt of stubConduit.spinePoints) {
          spinePts.push(new Vector3(pt.x, pt.y, pt.z));
          spineUs.push(pt.u);
        }
      } else {
        const samples = 14;
        const latDrop = 2.05 + tIdx * 0.72;
        const latSide = (tIdx % 2 === 0 ? 1 : -1) * (0.45 + Math.floor(tIdx / 2) * 0.25);
        for (let s = 0; s <= samples; s++) {
          const frac = s / samples;
          const u = uAnchor + frac * uSpan;
          const sp = spinePointAt(u, parentC);
          const fr = spineFrameAt(safeFrameUOnConduit(u, parentC), parentC);
          const bend = Math.sin(Math.min(1, frac * 1.25) * Math.PI * 0.5);
          const upSign = fr.b.y >= 0 ? 1 : -1;
          spinePts.push(new Vector3(
            sp.x + (fr.n.x * latSide - fr.b.x * upSign * latDrop) * bend,
            sp.y + (fr.n.y * latSide - fr.b.y * upSign * latDrop) * bend,
            sp.z + (fr.n.z * latSide - fr.b.z * upSign * latDrop) * bend,
          ));
          spineUs.push(u);
        }
      }
      // Guarantee non-degenerate curve endpoints
      if (spinePts.length < 2 || spinePts[0].distanceToSquared(spinePts[spinePts.length - 1]) < 1e-6) {
        const pEnd = spinePts[spinePts.length - 1] ?? new Vector3();
        spinePts.push(pEnd.clone().add(new Vector3(0.4, -1.2, 0.2)));
      }

      const curve = new CatmullRomCurve3(spinePts);
      const uMin = spineUs[0] ?? uAnchor;
      const uMax = spineUs[spineUs.length - 1] ?? effEndU;
      const tubeGeo = new TubeGeometry(curve, 22, stubRadius, 14, false);

      appendTubeGeo(tubeGeo, slot, color, uMin, uMax, true, (vx, vy, vz, uLocal, uWorld) => {
        curve.getPointAt(uLocal, _pos);
        const parentSp = spinePointAt(clampUOnConduit(uWorld, parentC), parentC);
        const rx = vx - _pos.x;
        const ry = vy - _pos.y;
        const rz = vz - _pos.z;
        const baseX = parentSp.x + rx * 0.30;
        const baseY = parentSp.y + ry * 0.30;
        const baseZ = parentSp.z + rz * 0.30;
        return [vx - baseX, vy - baseY, vz - baseZ];
      });
      tubeGeo.dispose();

      // Merge lightweight trial stub ribs & 4 rings into this.ribLines with collapse deltas (+0 DC!)
      const ribVertStart = ribVerts.length / 3;
      const ribDeltas: number[] = [];
      const tan = new Vector3();
      const nVec = new Vector3();
      const bVec = new Vector3();
      const evalStubFrame = (sFrac: number, outC: Vector3) => {
        curve.getPointAt(sFrac, outC);
        curve.getPointAt(Math.max(0, sFrac - 0.02), _pos2);
        curve.getPointAt(Math.min(1, sFrac + 0.02), _pos3);
        tan.subVectors(_pos3, _pos2);
        if (tan.lengthSq() < 1e-6) tan.set(1, 0, 0);
        else tan.normalize();
        nVec.crossVectors(tan, _up);
        if (nVec.lengthSq() < 1e-4) nVec.set(1, 0, 0);
        else nVec.normalize();
        bVec.crossVectors(nVec, tan).normalize();
      };

      const ringCount = 4;
      const ringSides = 14;
      for (let k = 1; k <= ringCount; k++) {
        const sFrac = k / ringCount;
        const uW = uMin + sFrac * (uMax - uMin);
        const pSp = spinePointAt(clampUOnConduit(uW, parentC), parentC);
        evalStubFrame(sFrac, _pos);
        for (let s = 0; s < ringSides; s++) {
          const a0 = (s / ringSides) * Math.PI * 2;
          const a1 = ((s + 1) / ringSides) * Math.PI * 2;
          const r0x = (nVec.x * Math.cos(a0) + bVec.x * Math.sin(a0)) * stubRadius * 1.02;
          const r0y = (nVec.y * Math.cos(a0) + bVec.y * Math.sin(a0)) * stubRadius * 1.02;
          const r0z = (nVec.z * Math.cos(a0) + bVec.z * Math.sin(a0)) * stubRadius * 1.02;
          const r1x = (nVec.x * Math.cos(a1) + bVec.x * Math.sin(a1)) * stubRadius * 1.02;
          const r1y = (nVec.y * Math.cos(a1) + bVec.y * Math.sin(a1)) * stubRadius * 1.02;
          const r1z = (nVec.z * Math.cos(a1) + bVec.z * Math.sin(a1)) * stubRadius * 1.02;
          const ax = _pos.x + r0x, ay = _pos.y + r0y, az = _pos.z + r0z;
          const bx = _pos.x + r1x, by = _pos.y + r1y, bz = _pos.z + r1z;
          pushAuxRibSeg(
            ax, ay, az, bx, by, bz, uW, uW, color, ribDeltas,
            ax - (pSp.x + r0x * 0.30), ay - (pSp.y + r0y * 0.30), az - (pSp.z + r0z * 0.30),
            bx - (pSp.x + r1x * 0.30), by - (pSp.y + r1y * 0.30), bz - (pSp.z + r1z * 0.30),
          );
        }
      }
      const ribVertCount = (ribVerts.length / 3) - ribVertStart;
      if (ribVertCount > 0) {
        this.auxRibMetas.push({
          slot,
          vertStart: ribVertStart,
          vertCount: ribVertCount,
          isTrial: true,
          color: color.clone(),
          collapseDeltas: new Float32Array(ribDeltas),
        });
      }

      // Compute exact tip & snapback geometry
      const anchorSp = spinePointAt(uAnchor, parentC);
      const anchorPos = new Vector3(anchorSp.x, anchorSp.y, anchorSp.z);
      const tipExpandedPos = curve.getPointAt(1, new Vector3());
      const tipParentSp = spinePointAt(clampUOnConduit(uMax, parentC), parentC);
      const tipParentPos = new Vector3(tipParentSp.x, tipParentSp.y, tipParentSp.z);

      evalStubFrame(1.0, _pos);
      _mat4.makeBasis(nVec, bVec, tan);
      const tipQuat = new Quaternion().setFromRotationMatrix(_mat4);

      // Compute outward/downward drop vector so the snapback arc loops cleanly UNDERNEATH the trial stub (never tangled!)
      const dropVec = new Vector3().subVectors(tipExpandedPos, tipParentPos);
      if (dropVec.lengthSq() < 1e-4) {
        const frEnd = spineFrameAt(safeFrameUOnConduit(uMax, parentC), parentC);
        dropVec.set(-frEnd.b.x, -frEnd.b.y, -frEnd.b.z);
      }
      if (dropVec.lengthSq() < 1e-4) dropVec.set(0, -1, 0);
      dropVec.normalize();
      const chordVec = new Vector3().subVectors(anchorPos, tipExpandedPos);
      const sideVec = new Vector3().crossVectors(chordVec, dropVec);
      if (sideVec.lengthSq() < 1e-4) sideVec.set(0, 0, 1);
      else sideVec.normalize();

      // Sample points along the trial stub for easy clicking (stores base + collapse delta)
      const pickSamples: AuxTubeSlotMeta['pickSamples'] = [];
      for (let k = 1; k <= 5; k++) {
        const sFrac = k / 6;
        const uW = uMin + sFrac * (uMax - uMin);
        const expP = curve.getPointAt(sFrac, new Vector3());
        const parSp = spinePointAt(clampUOnConduit(uW, parentC), parentC);
        pickSamples.push({
          u: uW,
          x: expP.x,
          y: expP.y,
          z: expP.z,
          dx: expP.x - parSp.x,
          dy: expP.y - parSp.y,
          dz: expP.z - parSp.z,
        });
      }

      this.auxTubeMetas.push({
        slot,
        category: 'trial_stub',
        id: stub.id,
        conduitId: stub.conduitId,
        parentConduitId: parentC.id,
        worldKey: stub.worldKey,
        label: stub.label || `第 ${stub.attemptNo} 周目`,
        startU: uMin,
        endU: uMax,
        defaultDash: 0.9,
        baseColor: color,
        isTrial: true,
        trialStub: stub,
        pickSamples,
      });

      this.trialStubMetas.push({
        stub,
        idx: tIdx,
        parentConduitId: parentC.id,
        auxSlot: slot,
        color,
        anchorPos,
        tipExpandedPos,
        tipParentPos,
        tipQuat,
        dropVec,
        sideVec,
        dropHeight: 1.05 + Math.min(1.6, tIdx * 0.24),
        sideBow: (tIdx % 2 === 0 ? 1 : -1) * 0.34,
        snapVertStart: -1,
        snapVertCount: 0,
        orbStart: -1,
        orbCount: 0,
        markerIdx: -1,
      });
    }

    // Fallback for any standalone kind==='trial' conduit not listed in model.trialStubs
    for (const conduit of this.model.conduits) {
      if (conduit.kind !== 'trial' || coveredTrialConduits.has(conduit.id) || conduit.spinePoints.length < 2) continue;
      if (this.auxTubeMetas.length >= MAX_AUX_SLOTS) break;
      const pts = conduit.spinePoints.map((p) => new Vector3(p.x, p.y, p.z));
      const uStart = conduit.spinePoints[0].u;
      const uEnd = conduit.spinePoints[conduit.spinePoints.length - 1].u;
      const baseColor = safeColor(conduit.colorHex, '#fb7185');
      const slot = allocSlot();
      const curve = new CatmullRomCurve3(pts);
      const tubeGeo = new TubeGeometry(curve, 20, 0.34, 14, false);
      appendTubeGeo(tubeGeo, slot, baseColor, uStart, uEnd, false);
      tubeGeo.dispose();
      this.auxTubeMetas.push({
        slot,
        category: 'trial_stub',
        id: conduit.id,
        conduitId: conduit.id,
        parentConduitId: conduit.forkFrom?.conduitId ?? 'main',
        worldKey: conduit.parentWorldKey ?? conduit.worldKey,
        label: conduit.label || '试错短管',
        startU: uStart,
        endU: uEnd,
        defaultDash: 0.9,
        baseColor,
        isTrial: false,
        pickSamples: [],
      });
    }

    // Finalize the single batched temporalAuxTubeMesh (+1 DC TOTAL; 0 DC if no aux tubes!)
    if (mergedPos.length > 0) {
      const geo = this.track(new BufferGeometry());
      geo.setAttribute('position', new BufferAttribute(new Float32Array(mergedPos), 3));
      geo.setAttribute('normal', new BufferAttribute(new Float32Array(mergedNorm), 3));
      geo.setAttribute('uv', new BufferAttribute(new Float32Array(mergedUv), 2));
      geo.setAttribute('aColor', new BufferAttribute(new Float32Array(mergedCol), 3));
      geo.setAttribute('aSlot', new BufferAttribute(new Float32Array(mergedSlot), 1));
      geo.setAttribute('aWorldU', new BufferAttribute(new Float32Array(mergedWorldU), 1));
      geo.setAttribute('aCollapseDelta', new BufferAttribute(new Float32Array(mergedCollapse), 3));
      geo.setAttribute('aIsTrial', new BufferAttribute(new Float32Array(mergedIsTrial), 1));
      geo.setIndex(mergedIndices);

      this.auxSlotAlphas.fill(0);
      this.auxSlotDashes.fill(0);
      const isLight = this.theme === 'daylight';
      this.temporalAuxTubeMat = this.track(new ShaderMaterial({
        vertexShader: AUX_TUBE_VERTEX,
        fragmentShader: AUX_TUBE_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        uniforms: {
          uSlotAlpha: { value: this.auxSlotAlphas },
          uSlotDash: { value: this.auxSlotDashes },
          uLoopExpand: { value: this.loopExpandCurrent },
          uTime: { value: 0.0 },
          uBaseAlpha: { value: isLight ? 0.11 : 0.08 },
          uRimAlpha: { value: isLight ? 0.48 : 0.44 },
        },
      }));
      this.temporalAuxTubeMesh = new Mesh(geo, this.temporalAuxTubeMat);
      this.temporalAuxTubeMesh.frustumCulled = false;
      this.temporalAuxTubeMesh.renderOrder = 2;
      this.root.add(this.temporalAuxTubeMesh);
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

    // M28: When multi-world portalRingMesh already exists, fold gilded save-anchor torus rings into it (+0 DC!)
    this.saveAnchorRingsInPortalMesh = false;
    if (this.portalRingMetas.length > 0 && this.model.saveAnchors?.length) {
      const goldBase = this.theme === 'daylight' ? SAVE_ANCHOR_GOLD_LIGHT : SAVE_ANCHOR_GOLD_DARK;
      for (const anchor of this.model.saveAnchors) {
        const target = this.conduitById(anchor.conduitId);
        if (!target) continue;
        const u = clampUOnConduit(anchor.u, target);
        const sp = spinePointAt(u, target);
        const fr = spineFrameAt(safeFrameUOnConduit(u, target), target);
        const rad = tubeRadiusAt(u, target) * 1.10;
        _basisN.set(fr.n.x, fr.n.y, fr.n.z);
        _basisB.set(fr.b.x, fr.b.y, fr.b.z);
        _basisT.set(fr.t.x, fr.t.y, fr.t.z);
        _mat4.makeBasis(_basisN, _basisB, _basisT);
        const quat = new Quaternion().setFromRotationMatrix(_mat4);
        this.portalRingMetas.push({
          linkId: `save_anchor:${anchor.id}`,
          kind: 'save_anchor',
          conduitId: target.id,
          otherConduitId: target.id,
          u,
          x: sp.x,
          y: sp.y,
          z: sp.z,
          quat,
          radius: rad,
          thicknessScale: 1.55,
          baseColor: goldBase.clone().lerp(SAVE_ANCHOR_SHEEN, 0.35),
        });
      }
      this.saveAnchorRingsInPortalMesh = true;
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

  private buildTemporalArcsOrbsMarkers(): void {
    if (!this.hasTemporalVisuals) return;

    const isLight = this.theme === 'daylight';
    const arcVerts: number[] = [];
    const arcCols: number[] = [];

    // Collect save-anchor metadata first
    const anchors = this.model.saveAnchors || [];
    let markerCursor = 0;
    for (const stubMeta of this.trialStubMetas) {
      stubMeta.markerIdx = markerCursor++;
    }
    for (const anchor of anchors) {
      const parentC = this.conduitById(anchor.conduitId);
      if (!parentC) continue;
      const u = clampUOnConduit(anchor.u, parentC);
      const sp = spinePointAt(u, parentC);
      const fr = spineFrameAt(safeFrameUOnConduit(u, parentC), parentC);
      const rad = tubeRadiusAt(u, parentC);
      _basisN.set(fr.n.x, fr.n.y, fr.n.z);
      _basisB.set(fr.b.x, fr.b.y, fr.b.z);
      _basisT.set(fr.t.x, fr.t.y, fr.t.z);
      _mat4.makeBasis(_basisN, _basisB, _basisT);
      const quat = new Quaternion().setFromRotationMatrix(_mat4);
      const markerStartIdx = markerCursor;
      markerCursor += 2; // 2 crossed instances (0 deg + 45 deg = gleaming 8-point gilded star)

      let ringVertStart = -1;
      let ringVertCount = 0;
      if (!this.saveAnchorRingsInPortalMesh) {
        // Single-world gilded double-ring halo batched inside temporalArcLines (+0 extra DC!)
        ringVertStart = arcVerts.length / 3;
        const goldCol = (isLight ? SAVE_ANCHOR_GOLD_LIGHT : SAVE_ANCHOR_GOLD_DARK).clone().lerp(SAVE_ANCHOR_SHEEN, 0.28);
        for (const rMul of [1.07, 1.12]) {
          for (let s = 0; s < ANCHOR_RING_SIDES; s++) {
            const a0 = (s / ANCHOR_RING_SIDES) * Math.PI * 2;
            const a1 = ((s + 1) / ANCHOR_RING_SIDES) * Math.PI * 2;
            const p0 = offsetPointOnConduit(u, a0, rMul, parentC);
            const p1 = offsetPointOnConduit(u, a1, rMul, parentC);
            arcVerts.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
            arcCols.push(goldCol.r, goldCol.g, goldCol.b, goldCol.r, goldCol.g, goldCol.b);
          }
        }
        ringVertCount = (arcVerts.length / 3) - ringVertStart;
      }

      this.saveAnchorMetas.push({
        anchor,
        parentConduitId: parentC.id,
        pos: new Vector3(sp.x, sp.y, sp.z),
        quat,
        tubeRadius: rad,
        markerStartIdx,
        ringVertStart,
        ringVertCount,
      });
    }

    // 1. Batched temporalArcLines (+1 DC TOTAL): luminous 3-strand solo transit ribbons + directional chevrons
    //    (for BOTH solo & team corridors!) + death-loop snapback dashed arcs (+ single-world gilded anchor rings)
    const pushDirectionalChevrons = (cMeta: TransitCorridorMeta, wingLen: number, spread: number) => {
      const tan = new Vector3();
      const wingBasis = new Vector3();
      for (const tf of TRANSIT_CHEVRON_FRACS) {
        evalTransitCurvePoint(cMeta, tf, _pos);
        evalTransitCurvePoint(cMeta, Math.max(0, tf - 0.015), _pos2);
        evalTransitCurvePoint(cMeta, Math.min(1, tf + 0.015), _pos3);
        tan.subVectors(_pos3, _pos2);
        if (tan.lengthSq() < 1e-6) continue;
        tan.normalize();
        wingBasis.crossVectors(tan, cMeta.upVec);
        if (wingBasis.lengthSq() < 1e-4) wingBasis.crossVectors(tan, cMeta.sideVec);
        wingBasis.normalize();
        const tipX = _pos.x + tan.x * (wingLen * 0.55);
        const tipY = _pos.y + tan.y * (wingLen * 0.55);
        const tipZ = _pos.z + tan.z * (wingLen * 0.55);
        const backX = _pos.x - tan.x * (wingLen * 0.75);
        const backY = _pos.y - tan.y * (wingLen * 0.75);
        const backZ = _pos.z - tan.z * (wingLen * 0.75);
        for (const axis of [wingBasis, cMeta.upVec]) {
          for (const sgn of [-1, 1]) {
            const wx = backX + axis.x * spread * sgn;
            const wy = backY + axis.y * spread * sgn;
            const wz = backZ + axis.z * spread * sgn;
            arcVerts.push(tipX, tipY, tipZ, wx, wy, wz);
            arcCols.push(cMeta.color.r, cMeta.color.g, cMeta.color.b, cMeta.color.r, cMeta.color.g, cMeta.color.b);
          }
        }
      }
    };

    for (const cMeta of this.transitCorridorMetas) {
      cMeta.arcVertStart = arcVerts.length / 3;
      if (!cMeta.corridor.isTeam) {
        // 3-strand luminous ribbon bundle immune to Windows ANGLE 1px lineWidth clamp
        const strandOffsets: Array<[number, number]> = [
          [0, 0],
          [0.044, 0.022],
          [-0.044, -0.022],
        ];
        for (let sIdx = 0; sIdx < SOLO_TRANSIT_STRANDS; sIdx++) {
          const [upOff, sideOff] = strandOffsets[sIdx];
          for (let d = 0; d < SOLO_TRANSIT_DASHES; d++) {
            const t0 = (d + 0.04) / SOLO_TRANSIT_DASHES;
            const t1 = (d + 0.82) / SOLO_TRANSIT_DASHES;
            evalTransitCurvePoint(cMeta, t0, _pos);
            evalTransitCurvePoint(cMeta, t1, _pos2);
            _pos.addScaledVector(cMeta.upVec, upOff).addScaledVector(cMeta.sideVec, sideOff);
            _pos2.addScaledVector(cMeta.upVec, upOff).addScaledVector(cMeta.sideVec, sideOff);
            arcVerts.push(_pos.x, _pos.y, _pos.z, _pos2.x, _pos2.y, _pos2.z);
            arcCols.push(cMeta.color.r, cMeta.color.g, cMeta.color.b, cMeta.color.r, cMeta.color.g, cMeta.color.b);
          }
        }
        pushDirectionalChevrons(cMeta, 0.44, 0.25);
      } else {
        // Team wormhole corridor also gets crisp directional chevrons pointing p0 -> p1!
        pushDirectionalChevrons(cMeta, 0.56, 0.34);
      }
      cMeta.arcVertCount = (arcVerts.length / 3) - cMeta.arcVertStart;
    }

    for (const stubMeta of this.trialStubMetas) {
      stubMeta.snapVertStart = arcVerts.length / 3;
      for (let d = 0; d < SNAPBACK_DASHES; d++) {
        const t0 = (d + 0.10) / SNAPBACK_DASHES;
        const t1 = (d + 0.62) / SNAPBACK_DASHES;
        evalSnapbackCurvePoint(stubMeta, t0, this.loopExpandCurrent, _pos);
        evalSnapbackCurvePoint(stubMeta, t1, this.loopExpandCurrent, _pos2);
        arcVerts.push(_pos.x, _pos.y, _pos.z, _pos2.x, _pos2.y, _pos2.z);
        arcCols.push(stubMeta.color.r, stubMeta.color.g, stubMeta.color.b, stubMeta.color.r, stubMeta.color.g, stubMeta.color.b);
      }
      stubMeta.snapVertCount = (arcVerts.length / 3) - stubMeta.snapVertStart;
    }

    if (arcVerts.length > 0) {
      this.temporalArcBasePos = new Float32Array(arcVerts);
      const arcGeo = this.track(new BufferGeometry());
      this.temporalArcPosAttr = new BufferAttribute(new Float32Array(arcVerts), 3);
      this.temporalArcPosAttr.setUsage(DynamicDrawUsage);
      arcGeo.setAttribute('position', this.temporalArcPosAttr);
      this.temporalArcColAttr = new BufferAttribute(new Float32Array(arcCols), 3);
      this.temporalArcColAttr.setUsage(DynamicDrawUsage);
      arcGeo.setAttribute('color', this.temporalArcColAttr);
      this.temporalArcMat = this.track(new LineBasicMaterial({
        color: 0xffffff,
        vertexColors: true,
        transparent: true,
        opacity: isLight ? 0.98 : 0.96,
        depthWrite: false,
      }));
      this.temporalArcLines = new LineSegments(arcGeo, this.temporalArcMat);
      this.temporalArcLines.frustumCulled = false;
      this.temporalArcLines.renderOrder = 6;
      this.root.add(this.temporalArcLines);
    }

    // 2. Batched temporal orbs: fold directly into eventCoreMesh tail when events exist (+0 DC!), standalone InstancedMesh only if 0 events
    let orbCursor = 0;
    for (const cMeta of this.transitCorridorMetas) {
      cMeta.orbStart = orbCursor;
      cMeta.orbCount = cMeta.corridor.isTeam ? cMeta.travelerColors.length : 5;
      orbCursor += cMeta.orbCount;
    }
    for (const stubMeta of this.trialStubMetas) {
      stubMeta.orbStart = orbCursor;
      stubMeta.orbCount = 2;
      orbCursor += stubMeta.orbCount;
    }
    this.temporalOrbCount = orbCursor;
    this.temporalOrbBaseIdx = 0;
    this.temporalOrbScaleMul = 1.0;

    if (orbCursor > 0 && this.model.events.length === 0) {
      const orbGeo = this.track(new SphereGeometry(0.088, 12, 10));
      this.temporalOrbMat = this.track(new MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.18,
        metalness: 0.08,
        emissive: new Color('#334155'),
        emissiveIntensity: isLight ? 0.24 : 0.62,
      }));
      this.temporalOrbMesh = new InstancedMesh(orbGeo, this.temporalOrbMat, orbCursor);
      this.temporalOrbMesh.instanceMatrix.setUsage(DynamicDrawUsage);
      this.temporalOrbMesh.frustumCulled = false;
      this.temporalOrbMesh.renderOrder = 8;
      _pos.set(0, 0, 0);
      _quat.identity();
      _scale.set(0, 0, 0);
      _mat4.compose(_pos, _quat, _scale);
      _col.setRGB(1, 1, 1);
      for (let i = 0; i < orbCursor; i++) {
        this.temporalOrbMesh.setMatrixAt(i, _mat4);
        this.temporalOrbMesh.setColorAt(i, _col);
      }
      this.temporalOrbMesh.instanceMatrix.needsUpdate = true;
      if (this.temporalOrbMesh.instanceColor) this.temporalOrbMesh.instanceColor.needsUpdate = true;
      this.root.add(this.temporalOrbMesh);
    }

    // 3. Batched temporalMarkerMesh (+1 DC TOTAL): Windows ANGLE-safe 24-tri 3D crossed-bar "X" death tips + gilded save-anchor star
    if (markerCursor > 0) {
      const xGeo = this.track(buildCrossedXGeometry(0.24, 0.046, 0.046));
      this.temporalMarkerMat = this.track(new MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.22,
        metalness: 0.24,
        flatShading: true,
        emissive: new Color('#334155'),
        emissiveIntensity: isLight ? 0.20 : 0.52,
      }));
      this.temporalMarkerMesh = new InstancedMesh(xGeo, this.temporalMarkerMat, markerCursor);
      this.temporalMarkerMesh.instanceMatrix.setUsage(DynamicDrawUsage);
      this.temporalMarkerMesh.frustumCulled = false;
      this.temporalMarkerMesh.renderOrder = 8;
      _pos.set(0, 0, 0);
      _quat.identity();
      _scale.set(0, 0, 0);
      _mat4.compose(_pos, _quat, _scale);
      _col.setRGB(1, 1, 1);
      for (let i = 0; i < markerCursor; i++) {
        this.temporalMarkerMesh.setMatrixAt(i, _mat4);
        this.temporalMarkerMesh.setColorAt(i, _col);
      }
      this.temporalMarkerMesh.instanceMatrix.needsUpdate = true;
      if (this.temporalMarkerMesh.instanceColor) this.temporalMarkerMesh.instanceColor.needsUpdate = true;
      this.root.add(this.temporalMarkerMesh);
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
      forceSinglePass: true,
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
      this.eventCoreMesh = new InstancedMesh(coreGeo, this.eventCoreMat, evCount + this.temporalOrbCount);
      this.eventCoreMesh.instanceMatrix.setUsage(DynamicDrawUsage);
      this.eventCoreMesh.frustumCulled = false;
      this.eventCoreMesh.renderOrder = 7;
      if (this.temporalOrbCount > 0) {
        this.temporalOrbMesh = this.eventCoreMesh;
        this.temporalOrbBaseIdx = evCount;
        this.temporalOrbScaleMul = 0.088 / 0.068;
        _pos.set(0, 0, 0);
        _quat.identity();
        _scale.set(0, 0, 0);
        _mat4.compose(_pos, _quat, _scale);
        _col.setRGB(1, 1, 1);
        for (let i = 0; i < this.temporalOrbCount; i++) {
          this.eventCoreMesh.setMatrixAt(evCount + i, _mat4);
          this.eventCoreMesh.setColorAt(evCount + i, _col);
        }
        this.eventCoreMesh.instanceMatrix.needsUpdate = true;
        if (this.eventCoreMesh.instanceColor) this.eventCoreMesh.instanceColor.needsUpdate = true;
      }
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

    const fogMistCol = isLight ? FOG_MIST_LIGHT : FOG_MIST_DARK;
    for (const entry of this.conduitEntries) {
      const palette = deriveConduitColors(entry.conduit.colorHex, theme, !isMulti);
      entry.rimColor.copy(palette.rim);
      entry.ribColor.copy(palette.rib);
      entry.chevronColor.copy(palette.chevron);
      entry.mat.uniforms.uBaseColor.value.copy(palette.base);
      entry.mat.uniforms.uRimColor.value.copy(palette.rim);
      entry.mat.uniforms.uBaseAlpha.value = isLight ? (isMulti ? 0.055 : 0.06) : (isMulti ? 0.042 : 0.045);
      entry.mat.uniforms.uRimAlpha.value = isLight ? (isMulti ? 0.27 : 0.28) : (isMulti ? 0.24 : 0.25);
      if (entry.mat.uniforms.uFogColor) {
        entry.mat.uniforms.uFogColor.value.copy(fogMistCol);
      }
    }

    if (this.ribMaterial) {
      this.ribMaterial.opacity = isLight ? 0.22 : 0.16;
    }
    if (this.ribColAttr && !isMulti && !this.hasTemporalVisuals) {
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
    if (this.temporalAuxTubeMat) {
      this.temporalAuxTubeMat.uniforms.uBaseAlpha.value = isLight ? 0.11 : 0.08;
      this.temporalAuxTubeMat.uniforms.uRimAlpha.value = isLight ? 0.48 : 0.44;
    }
    if (this.temporalArcMat) {
      this.temporalArcMat.opacity = isLight ? 0.98 : 0.96;
    }
    if (this.temporalOrbMat) {
      this.temporalOrbMat.emissiveIntensity = isLight ? 0.24 : 0.62;
    }
    if (this.temporalMarkerMat) {
      this.temporalMarkerMat.emissiveIntensity = isLight ? 0.20 : 0.52;
    }

    if (this.lastStateSnapshot) {
      this.refreshRibsVisual();
      this.updateRipples(this.lastRippleTimeSec, this.lastAxialBlend);
      if (this.hasTemporalVisuals) {
        this.updateTemporalFlow(
          this.lastTemporalFlowSec >= 0 ? this.lastTemporalFlowSec : ST3D_DETERMINISTIC_RIPPLE_TIME,
          this.lastAxialBlend,
          this.lastStateSnapshot,
          true,
        );
      }
    }
  }

  private refreshRibsVisual(): void {
    if (!this.ribPosAttr || !this.ribColAttr || !this.ribBasePos.length) return;
    const isMulti = this.isMultiWorldScene();
    if (!isMulti && !this.hasTemporalVisuals) return;

    const posArr = this.ribPosAttr.array as Float32Array;
    const colArr = this.ribColAttr.array as Float32Array;
    const basePos = this.ribBasePos;
    const vertU = this.ribVertU;
    const dimBg = this.lastDimBg;
    const isFogBlindGlobal = !this.lastStateSnapshot?.spoilers;
    const fogMist = this.theme === 'daylight' ? FOG_MIST_LIGHT : FOG_MIST_DARK;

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
      const hasFog = isFogBlindGlobal && entry.fogRanges.length > 0;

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
        if (hasFog && isUInFogRanges(uMid, entry.fogRanges)) {
          const dashDim = ((v >> 1) & 1) === 1 ? 0.34 : 0.62;
          _col.copy(dimBg).lerp(fogMist, Math.min(1, segFactor * dashDim));
        } else {
          _col.copy(dimBg).lerp(entry.ribColor, Math.min(1, segFactor));
        }
        colArr[o0] = _col.r; colArr[o0 + 1] = _col.g; colArr[o0 + 2] = _col.b;
        colArr[o1] = _col.r; colArr[o1 + 1] = _col.g; colArr[o1 + 2] = _col.b;
      }
    }

    // M28: Update ghost/excursion/team-corridor/trial-stub structural ribs folded into this.ribLines (+0 DC!)
    if (this.auxRibMetas.length > 0) {
      const invExpand = 1.0 - this.loopExpandCurrent;
      for (const aux of this.auxRibMetas) {
        const alpha = this.auxSlotAlphas[aux.slot] ?? 0;
        const dash = this.auxSlotDashes[aux.slot] ?? 0;
        const vStart = aux.vertStart;
        const vEnd = vStart + aux.vertCount;
        if (alpha <= 0.01) {
          posArr.fill(0, vStart * 3, vEnd * 3);
          colArr.fill(0, vStart * 3, vEnd * 3);
          continue;
        }
        anyVisible = true;
        const deltas = aux.isTrial ? aux.collapseDeltas : undefined;
        for (let v = vStart; v < vEnd; v += 2) {
          const o0 = v * 3;
          const o1 = (v + 1) * 3;
          if (deltas) {
            const d0 = (v - vStart) * 3;
            const d1 = d0 + 3;
            posArr[o0] = basePos[o0] - deltas[d0] * invExpand;
            posArr[o0 + 1] = basePos[o0 + 1] - deltas[d0 + 1] * invExpand;
            posArr[o0 + 2] = basePos[o0 + 2] - deltas[d0 + 2] * invExpand;
            posArr[o1] = basePos[o1] - deltas[d1] * invExpand;
            posArr[o1 + 1] = basePos[o1 + 1] - deltas[d1 + 1] * invExpand;
            posArr[o1 + 2] = basePos[o1 + 2] - deltas[d1 + 2] * invExpand;
          } else {
            posArr[o0] = basePos[o0]; posArr[o0 + 1] = basePos[o0 + 1]; posArr[o0 + 2] = basePos[o0 + 2];
            posArr[o1] = basePos[o1]; posArr[o1 + 1] = basePos[o1 + 1]; posArr[o1 + 2] = basePos[o1 + 2];
          }
          const segMod = dash > 0.5 && (((v - vStart) >> 1) & 1) === 1 ? 0.36 : 1.0;
          _col.copy(dimBg).lerp(aux.color, Math.min(1, alpha * segMod));
          colArr[o0] = _col.r; colArr[o0 + 1] = _col.g; colArr[o0 + 2] = _col.b;
          colArr[o1] = _col.r; colArr[o1 + 1] = _col.g; colArr[o1 + 2] = _col.b;
        }
      }
    }

    this.lastRibLoopExpand = this.loopExpandCurrent;
    this.ribPosAttr.needsUpdate = true;
    this.ribColAttr.needsUpdate = true;
    if (this.ribLines) this.ribLines.visible = anyVisible;
  }

  /** Advance subtle forward flow chevrons across every conduit's [startU, endU], plus smooth ripple pulses when active. */
  updateFlow(timeSec: number, axialBlend = this.lastAxialBlend, rippleTimeSec = timeSec): void {
    if (!this.chevronPosAttr || !this.chevronColAttr) return;
    const isMulti = this.isMultiWorldScene();
    const useDynamicVis = isMulti || this.hasTemporalVisuals;
    const isFogBlindGlobal = !this.lastStateSnapshot?.spoilers;
    const fogMist = this.theme === 'daylight' ? FOG_MIST_LIGHT : FOG_MIST_DARK;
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
      const vis = useDynamicVis ? (this.conduitVisMap.get(cid) ?? 1.0) : 1.0;
      const clipMin = useDynamicVis ? (this.conduitClipMinMap.get(cid) ?? -1.0) : -1.0;
      const clipMax = useDynamicVis ? (this.conduitClipMaxMap.get(cid) ?? 2.0) : 2.0;
      const dimBefore = useDynamicVis ? (this.conduitDimBeforeMap.get(cid) ?? -1.0) : -1.0;
      const dimAfter = useDynamicVis ? (this.conduitDimAfterMap.get(cid) ?? 2.0) : 2.0;
      const dimFactor = useDynamicVis ? (this.conduitDimFactorMap.get(cid) ?? 1.0) : 1.0;
      const uSpan = Math.max(0.02, entry.uEnd - entry.uStart);
      const chevronCol = entry.chevronColor;
      const hasFog = isFogBlindGlobal && entry.fogRanges.length > 0;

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
        if (hasFog && isUInFogRanges(u, entry.fogRanges)) {
          _col.copy(dimBg).lerp(fogMist, Math.min(1, segFactor * 0.58));
        } else if (useDynamicVis && segFactor < 0.999) {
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

  isTrialStubsExpanded(state?: Spacetime3DState): boolean {
    const st = state ?? this.lastStateSnapshot;
    if (st?.trialStubsExpanded !== undefined) return st.trialStubsExpanded;
    if (st?.selectedTrialStubId) return true;
    return this.trialStubMetas.length <= 3;
  }

  /** True when M28 temporal flow animations (team orbs, transit pulses, snapback pulses, or GPU expand/collapse spring) need 60 FPS rAF. */
  hasActiveTemporalAnims(state?: Spacetime3DState): boolean {
    if (!this.hasTemporalVisuals) return false;
    if (Math.abs(this.loopExpandCurrent - this.loopExpandTarget) > 0.002) return true;
    if (this.lastAxialBlend > 0.35) return false;
    if (this.transitCorridorMetas.length > 0) return true;
    if (this.trialStubMetas.length > 0) {
      const st = state ?? this.lastStateSnapshot ?? undefined;
      if (this.isTrialStubsExpanded(st) || Boolean(st?.selectedTrialStubId)) return true;
    }
    return false;
  }

  /** Advance 60 FPS GPU collapse/expand spring, team wormhole orbs, solo transit pulses, snapback dashed arcs & 3D X/anchor markers. */
  updateTemporalFlow(
    elapsedSec: number,
    axialBlend = this.lastAxialBlend,
    state?: Spacetime3DState,
    snapLoop = false,
  ): void {
    if (!this.hasTemporalVisuals) return;
    const st = state ?? this.lastStateSnapshot;
    if (!st) return;

    if (snapLoop || !this.loopExpandInitialized || this.lastTemporalFlowSec < 0) {
      this.loopExpandCurrent = this.loopExpandTarget;
      this.loopExpandInitialized = true;
    } else {
      const dt = Math.min(0.05, Math.max(0.001, elapsedSec - this.lastTemporalFlowSec));
      const alpha = 1 - Math.exp(-11.0 * dt);
      this.loopExpandCurrent += (this.loopExpandTarget - this.loopExpandCurrent) * alpha;
      if (Math.abs(this.loopExpandTarget - this.loopExpandCurrent) < 0.0015) {
        this.loopExpandCurrent = this.loopExpandTarget;
      }
    }
    this.lastTemporalFlowSec = elapsedSec;

    if (this.temporalAuxTubeMat) {
      this.temporalAuxTubeMat.uniforms.uTime.value = elapsedSec;
      this.temporalAuxTubeMat.uniforms.uLoopExpand.value = this.loopExpandCurrent;
    }

    if (Math.abs(this.loopExpandCurrent - this.lastRibLoopExpand) > 0.0005 && this.auxRibMetas.length > 0) {
      this.refreshRibsVisual();
    }

    const isMulti = this.isMultiWorldScene();
    const isLight = st.canvasTheme === 'daylight';
    const dimBg = this.lastDimBg;
    const axialClip = Math.max(0, Math.min(1, Number.isFinite(axialBlend) ? axialBlend : 0));
    const inAxialIsolation = axialClip > 0.35;
    const alienTransition = !isMulti
      ? 1.0
      : axialClip <= 0.15
        ? 1.0
        : axialClip > 0.35
          ? 0.0
          : 1.0 - smoothstep((axialClip - 0.15) / 0.20);
    const focusId = effectiveFocusedId(this.model, st);
    const activeConduit = activeConduitAtU(this.model, st.sliceU, focusId)
      ?? this.conduitById(focusId ?? st.focusedConduitId);
    const activeId = activeConduit?.id ?? this.primaryConduit()?.id ?? 'main';
    const activeWorldKey = activeConduit?.parentWorldKey ?? activeConduit?.worldKey;
    const expanded = this.isTrialStubsExpanded(st);
    const selStubId = st.selectedTrialStubId ?? null;
    const clipLimit = st.windowHalfSpan * 1.15;
    const axialSight = Math.max(clipLimit * 1.65, 0.10);

    const belongsToActive = (parentConduitId: string, worldKey?: string): boolean => {
      if (!isMulti) return true;
      if (parentConduitId === activeId) return true;
      if (activeConduit?.forkFrom?.conduitId === parentConduitId) return true;
      if (activeConduit?.mergeTo?.conduitId === parentConduitId) return true;
      if (activeWorldKey && worldKey && activeWorldKey === worldKey) return true;
      return false;
    };

    // 1. Dynamic LineSegments: solo transit arcs + death-loop snapback dashed arcs + single-world gilded anchor rings
    if (this.temporalArcLines && this.temporalArcPosAttr && this.temporalArcColAttr) {
      const posArr = this.temporalArcPosAttr.array as Float32Array;
      const colArr = this.temporalArcColAttr.array as Float32Array;
      const basePos = this.temporalArcBasePos;
      let visibleGroups = 0;

      // 1a. Single-world gilded save-anchor rings (when portalRingMesh is absent)
      for (const aMeta of this.saveAnchorMetas) {
        if (aMeta.ringVertStart < 0 || aMeta.ringVertCount <= 0) continue;
        const fStart = aMeta.ringVertStart * 3;
        const fEnd = (aMeta.ringVertStart + aMeta.ringVertCount) * 3;
        const onActive = belongsToActive(aMeta.parentConduitId, aMeta.anchor.worldKey);
        const visibleInView = !inAxialIsolation || (onActive && Math.abs(aMeta.anchor.u - st.sliceU) <= axialSight);
        if (!visibleInView) {
          posArr.fill(0, fStart, fEnd);
          colArr.fill(0, fStart, fEnd);
          continue;
        }
        visibleGroups++;
        const isHov = this.hoverTarget?.kind === 'loop_anchor' && this.hoverTarget.id === aMeta.anchor.id;
        const goldBase = isLight ? SAVE_ANCHOR_GOLD_LIGHT : SAVE_ANCHOR_GOLD_DARK;
        const pulse = 0.86 + 0.14 * Math.sin(elapsedSec * 2.2);
        _col.copy(goldBase).lerp(SAVE_ANCHOR_SHEEN, isHov ? 0.55 : 0.28 * pulse);
        for (let k = fStart; k < fEnd; k += 3) {
          posArr[k] = basePos[k];
          posArr[k + 1] = basePos[k + 1];
          posArr[k + 2] = basePos[k + 2];
          colArr[k] = _col.r;
          colArr[k + 1] = _col.g;
          colArr[k + 2] = _col.b;
        }
      }

      // 1b. Luminous 3-strand solo transit ribbons & directional chevrons for ALL transit corridors (hidden in axial tunnel)
      for (const cMeta of this.transitCorridorMetas) {
        if (cMeta.arcVertStart < 0 || cMeta.arcVertCount <= 0) continue;
        const fStart = cMeta.arcVertStart * 3;
        const fEnd = (cMeta.arcVertStart + cMeta.arcVertCount) * 3;
        const onActive = belongsToActive(cMeta.parentConduitId, cMeta.corridor.worldKey);
        const factor = inAxialIsolation ? 0 : (onActive ? 1.0 : 0.34 * alienTransition);
        if (factor <= 0.02) {
          posArr.fill(0, fStart, fEnd);
          colArr.fill(0, fStart, fEnd);
          continue;
        }
        visibleGroups++;
        const headT = (((elapsedSec * SOLO_ORB_SPEED) % 1) + 1) % 1;
        let vCursor = cMeta.arcVertStart;
        if (!cMeta.corridor.isTeam) {
          for (let sIdx = 0; sIdx < SOLO_TRANSIT_STRANDS; sIdx++) {
            const strandBoost = sIdx === 0 ? 1.0 : 0.86;
            for (let d = 0; d < SOLO_TRANSIT_DASHES; d++) {
              const o0 = vCursor * 3;
              const o1 = o0 + 3;
              vCursor += 2;
              posArr[o0] = basePos[o0]; posArr[o0 + 1] = basePos[o0 + 1]; posArr[o0 + 2] = basePos[o0 + 2];
              posArr[o1] = basePos[o1]; posArr[o1 + 1] = basePos[o1 + 1]; posArr[o1 + 2] = basePos[o1 + 2];
              const tMid = (d + 0.43) / SOLO_TRANSIT_DASHES;
              const rawDist = Math.abs(tMid - headT);
              const wrapDist = Math.min(rawDist, 1 - rawDist);
              const pulse = Math.exp(-wrapDist * wrapDist * 26.0);
              _col.copy(cMeta.color);
              if (!isLight) _col.lerp(PORTAL_CREST_WHITE, 0.30 + pulse * 0.56);
              else _col.lerp(PORTAL_CREST_WHITE, pulse * 0.22);
              _col3.copy(dimBg).lerp(_col, Math.min(1, (0.86 + pulse * 0.14) * strandBoost * factor));
              colArr[o0] = _col3.r; colArr[o0 + 1] = _col3.g; colArr[o0 + 2] = _col3.b;
              colArr[o1] = _col3.r; colArr[o1 + 1] = _col3.g; colArr[o1 + 2] = _col3.b;
            }
          }
        }
        for (let ci = 0; ci < TRANSIT_CHEVRON_FRACS.length && vCursor < cMeta.arcVertStart + cMeta.arcVertCount; ci++) {
          const tf = TRANSIT_CHEVRON_FRACS[ci];
          const rawDist = Math.abs(tf - headT);
          const wrapDist = Math.min(rawDist, 1 - rawDist);
          const pulse = Math.exp(-wrapDist * wrapDist * 22.0);
          _col.copy(cMeta.color);
          if (!isLight) _col.lerp(PORTAL_CREST_WHITE, 0.50 + pulse * 0.45);
          else _col.lerp(PORTAL_CREST_WHITE, pulse * 0.28);
          _col3.copy(dimBg).lerp(_col, Math.min(1, (0.94 + pulse * 0.06) * factor));
          for (let w = 0; w < 4 && vCursor < cMeta.arcVertStart + cMeta.arcVertCount; w++) {
            const o0 = vCursor * 3;
            const o1 = o0 + 3;
            vCursor += 2;
            posArr[o0] = basePos[o0]; posArr[o0 + 1] = basePos[o0 + 1]; posArr[o0 + 2] = basePos[o0 + 2];
            posArr[o1] = basePos[o1]; posArr[o1 + 1] = basePos[o1 + 1]; posArr[o1 + 2] = basePos[o1 + 2];
            colArr[o0] = _col3.r; colArr[o0 + 1] = _col3.g; colArr[o0 + 2] = _col3.b;
            colArr[o1] = _col3.r; colArr[o1 + 1] = _col3.g; colArr[o1 + 2] = _col3.b;
          }
        }
      }

      // 1c. Death-loop snapback dashed arcs (cleanly underneath from endU X -> anchorU; hidden when collapsed & unselected)
      for (const sMeta of this.trialStubMetas) {
        if (sMeta.snapVertStart < 0 || sMeta.snapVertCount <= 0) continue;
        const fStart = sMeta.snapVertStart * 3;
        const fEnd = (sMeta.snapVertStart + sMeta.snapVertCount) * 3;
        const isSel = selStubId === sMeta.stub.id;
        const onActive = belongsToActive(sMeta.parentConduitId, sMeta.stub.worldKey);
        const showSnap = !inAxialIsolation && (expanded || isSel);
        const baseVis = !showSnap
          ? 0
          : isSel
            ? 1.0
            : selStubId
              ? 0.16
              : 0.64;
        const factor = baseVis * (onActive ? 1.0 : 0.26 * alienTransition);
        if (factor <= 0.02) {
          posArr.fill(0, fStart, fEnd);
          colArr.fill(0, fStart, fEnd);
          continue;
        }
        visibleGroups++;
        const headT = (((elapsedSec * SNAPBACK_ORB_SPEED + sMeta.idx * 0.19) % 1) + 1) % 1;
        for (let d = 0; d < SNAPBACK_DASHES; d++) {
          const t0 = (d + 0.10) / SNAPBACK_DASHES;
          const t1 = (d + 0.62) / SNAPBACK_DASHES;
          evalSnapbackCurvePoint(sMeta, t0, this.loopExpandCurrent, _pos);
          evalSnapbackCurvePoint(sMeta, t1, this.loopExpandCurrent, _pos2);
          const v0 = sMeta.snapVertStart + d * 2;
          const o0 = v0 * 3;
          const o1 = o0 + 3;
          posArr[o0] = _pos.x; posArr[o0 + 1] = _pos.y; posArr[o0 + 2] = _pos.z;
          posArr[o1] = _pos2.x; posArr[o1 + 1] = _pos2.y; posArr[o1 + 2] = _pos2.z;
          const tMid = (t0 + t1) * 0.5;
          const rawDist = Math.abs(tMid - headT);
          const wrapDist = Math.min(rawDist, 1 - rawDist);
          const pulse = Math.exp(-wrapDist * wrapDist * 28.0);
          _col.copy(sMeta.color);
          if (isSel && !isLight) _col.lerp(PORTAL_CREST_WHITE, pulse * 0.55);
          _col3.copy(dimBg).lerp(_col, Math.min(1, (0.58 + pulse * 0.42) * factor));
          colArr[o0] = _col3.r; colArr[o0 + 1] = _col3.g; colArr[o0 + 2] = _col3.b;
          colArr[o1] = _col3.r; colArr[o1 + 1] = _col3.g; colArr[o1 + 2] = _col3.b;
        }
      }

      this.temporalArcLines.visible = visibleGroups > 0;
      this.temporalArcPosAttr.needsUpdate = true;
      this.temporalArcColAttr.needsUpdate = true;
    }

    // 2. Dynamic InstancedMesh: parallel team traveler orbs + solo transit beads + snapback return beads
    if (this.temporalOrbMesh && this.temporalOrbCount > 0) {
      let visibleOrbs = 0;
      const orbBase = this.temporalOrbBaseIdx;
      const orbMul = this.temporalOrbScaleMul;
      _quat.identity();

      for (const cMeta of this.transitCorridorMetas) {
        if (cMeta.orbStart < 0 || cMeta.orbCount <= 0) continue;
        const onActive = belongsToActive(cMeta.parentConduitId, cMeta.corridor.worldKey);
        const worldMul = inAxialIsolation ? 0 : (onActive ? 1.0 : 0.30 * alienTransition);
        if (worldMul <= 0.02) {
          _pos.set(0, 0, 0);
          _scale.set(0, 0, 0);
          _mat4.compose(_pos, _quat, _scale);
          for (let k = 0; k < cMeta.orbCount; k++) {
            this.temporalOrbMesh.setMatrixAt(orbBase + cMeta.orbStart + k, _mat4);
          }
          continue;
        }

        if (cMeta.corridor.isTeam) {
          const count = cMeta.orbCount;
          for (let k = 0; k < count; k++) {
            const rawPhase = (elapsedSec * TEAM_ORB_SPEED + k * 0.11) % 0.86;
            const t = (rawPhase < 0 ? rawPhase + 0.86 : rawPhase) + 0.07;
            evalTransitCurvePoint(cMeta, t, _pos);
            evalTransitCurvePoint(cMeta, Math.max(0, t - 0.01), _pos2);
            evalTransitCurvePoint(cMeta, Math.min(1, t + 0.01), _pos3);
            _basisT.subVectors(_pos3, _pos2);
            if (_basisT.lengthSq() < 1e-6) _basisT.set(1, 0, 0);
            else _basisT.normalize();
            _basisN.crossVectors(_basisT, _up);
            if (_basisN.lengthSq() < 1e-4) _basisN.crossVectors(_basisT, cMeta.sideVec);
            _basisN.normalize();
            _basisB.crossVectors(_basisN, _basisT).normalize();
            const ang = 0.4 + k * ((Math.PI * 2) / Math.max(1, count));
            const rOff = count > 1 ? 0.145 : 0.0;
            const ca = Math.cos(ang) * rOff;
            const sa = Math.sin(ang) * rOff;
            _pos.x += _basisN.x * ca + _basisB.x * sa;
            _pos.y += _basisN.y * ca + _basisB.y * sa;
            _pos.z += _basisN.z * ca + _basisB.z * sa;
            const sc = 1.20 * orbMul * (0.72 + 0.28 * worldMul);
            _scale.set(sc, sc, sc);
            _mat4.compose(_pos, _quat, _scale);
            this.temporalOrbMesh.setMatrixAt(orbBase + cMeta.orbStart + k, _mat4);
            const trCol = cMeta.travelerColors[k] ?? cMeta.color;
            _col.copy(dimBg).lerp(trCol, Math.min(1, worldMul));
            this.temporalOrbMesh.setColorAt(orbBase + cMeta.orbStart + k, _col);
            visibleOrbs++;
          }
        } else {
          for (let k = 0; k < cMeta.orbCount; k++) {
            const rawT = (k / cMeta.orbCount + elapsedSec * SOLO_ORB_SPEED) % 1;
            const t = rawT < 0 ? rawT + 1 : rawT;
            evalTransitCurvePoint(cMeta, t, _pos);
            const env = 0.78 + 0.28 * Math.sin(t * Math.PI);
            const leadBoost = k === 0 ? 1.18 : 1.0;
            const sc = 1.22 * leadBoost * orbMul * env * (0.76 + 0.24 * worldMul);
            _scale.set(sc, sc, sc);
            _mat4.compose(_pos, _quat, _scale);
            this.temporalOrbMesh.setMatrixAt(orbBase + cMeta.orbStart + k, _mat4);
            _col.copy(cMeta.color).lerp(PORTAL_CREST_WHITE, isLight ? 0.28 : 0.54);
            _col3.copy(dimBg).lerp(_col, Math.min(1, worldMul));
            this.temporalOrbMesh.setColorAt(orbBase + cMeta.orbStart + k, _col3);
            visibleOrbs++;
          }
        }
      }

      for (const sMeta of this.trialStubMetas) {
        if (sMeta.orbStart < 0 || sMeta.orbCount <= 0) continue;
        const isSel = selStubId === sMeta.stub.id;
        const onActive = belongsToActive(sMeta.parentConduitId, sMeta.stub.worldKey);
        const showOrbs = !inAxialIsolation && (expanded || isSel);
        const worldMul = !showOrbs ? 0 : (onActive ? 1.0 : 0.28 * alienTransition);
        if (worldMul <= 0.02) {
          _pos.set(0, 0, 0);
          _scale.set(0, 0, 0);
          _mat4.compose(_pos, _quat, _scale);
          for (let k = 0; k < sMeta.orbCount; k++) {
            this.temporalOrbMesh.setMatrixAt(orbBase + sMeta.orbStart + k, _mat4);
          }
          continue;
        }
        const scBase = isSel ? 0.94 : selStubId ? 0.40 : 0.64;
        const lum = isSel ? 1.0 : selStubId ? 0.28 : 0.84;
        for (let k = 0; k < sMeta.orbCount; k++) {
          const rawT = (k / sMeta.orbCount + elapsedSec * SNAPBACK_ORB_SPEED + sMeta.idx * 0.19) % 1;
          const t = rawT < 0 ? rawT + 1 : rawT;
          evalSnapbackCurvePoint(sMeta, t, this.loopExpandCurrent, _pos);
          const sc = scBase * orbMul * (0.76 + 0.24 * Math.sin(t * Math.PI)) * worldMul;
          _scale.set(sc, sc, sc);
          _mat4.compose(_pos, _quat, _scale);
          this.temporalOrbMesh.setMatrixAt(orbBase + sMeta.orbStart + k, _mat4);
          _col.copy(sMeta.color);
          if (isSel) _col.lerp(PORTAL_CREST_WHITE, 0.30);
          _col3.copy(dimBg).lerp(_col, Math.min(1, lum * worldMul));
          this.temporalOrbMesh.setColorAt(orbBase + sMeta.orbStart + k, _col3);
          visibleOrbs++;
        }
      }

      if (this.temporalOrbMesh !== this.eventCoreMesh) {
        this.temporalOrbMesh.visible = visibleOrbs > 0;
      }
      this.temporalOrbMesh.instanceMatrix.needsUpdate = true;
      if (this.temporalOrbMesh.instanceColor) this.temporalOrbMesh.instanceColor.needsUpdate = true;
    }

    // 3. Dynamic InstancedMesh: 3D solid crossed-bar "X" death markers + 8-point gilded save-anchor star
    if (this.temporalMarkerMesh) {
      let visibleMarkers = 0;
      for (const sMeta of this.trialStubMetas) {
        if (sMeta.markerIdx < 0) continue;
        const isSel = selStubId === sMeta.stub.id;
        const isHov = this.hoverTarget?.kind === 'trial_stub' && this.hoverTarget.id === sMeta.stub.id;
        const onActive = belongsToActive(sMeta.parentConduitId, sMeta.stub.worldKey);
        const worldMul = inAxialIsolation ? 0 : (onActive ? 1.0 : 0.30 * alienTransition);
        if (worldMul <= 0.02) {
          _pos.set(0, 0, 0);
          _quat.identity();
          _scale.set(0, 0, 0);
          _mat4.compose(_pos, _quat, _scale);
          this.temporalMarkerMesh.setMatrixAt(sMeta.markerIdx, _mat4);
          continue;
        }
        evalTrialTipPosition(sMeta, this.loopExpandCurrent, _pos);
        const scBase = isSel ? 1.42 : isHov ? 1.24 : selStubId ? 0.72 : (expanded ? 1.06 : 0.78);
        const sc = scBase * (0.72 + 0.28 * worldMul);
        _scale.set(sc, sc, sc);
        _mat4.compose(_pos, sMeta.tipQuat, _scale);
        this.temporalMarkerMesh.setMatrixAt(sMeta.markerIdx, _mat4);
        const lum = isSel || isHov ? 1.0 : selStubId ? 0.32 : (expanded ? 0.96 : 0.64);
        _col.copy(sMeta.color);
        if (isSel || isHov) _col.lerp(PORTAL_CREST_WHITE, 0.32);
        _col3.copy(dimBg).lerp(_col, Math.min(1, lum * worldMul));
        this.temporalMarkerMesh.setColorAt(sMeta.markerIdx, _col3);
        visibleMarkers++;
      }

      const goldCol = isLight ? SAVE_ANCHOR_GOLD_LIGHT : SAVE_ANCHOR_GOLD_DARK;
      for (const aMeta of this.saveAnchorMetas) {
        if (aMeta.markerStartIdx < 0) continue;
        const isHov = this.hoverTarget?.kind === 'loop_anchor' && this.hoverTarget.id === aMeta.anchor.id;
        const onActive = belongsToActive(aMeta.parentConduitId, aMeta.anchor.worldKey);
        const showAnchor = !inAxialIsolation || (onActive && Math.abs(aMeta.anchor.u - st.sliceU) <= axialSight);
        const worldMul = !showAnchor ? 0 : (onActive ? 1.0 : 0.35 * alienTransition);
        if (worldMul <= 0.02) {
          _pos.set(0, 0, 0);
          _quat.identity();
          _scale.set(0, 0, 0);
          _mat4.compose(_pos, _quat, _scale);
          this.temporalMarkerMesh.setMatrixAt(aMeta.markerStartIdx, _mat4);
          this.temporalMarkerMesh.setMatrixAt(aMeta.markerStartIdx + 1, _mat4);
          continue;
        }
        const sc = (isHov ? 1.24 : 0.96) * (0.74 + 0.26 * worldMul);
        _scale.set(sc, sc, sc * 0.85);
        _col.copy(goldCol).lerp(SAVE_ANCHOR_SHEEN, isHov ? 0.50 : 0.28);
        _col3.copy(dimBg).lerp(_col, Math.min(1, worldMul));

        _mat4.compose(aMeta.pos, aMeta.quat, _scale);
        this.temporalMarkerMesh.setMatrixAt(aMeta.markerStartIdx, _mat4);
        this.temporalMarkerMesh.setColorAt(aMeta.markerStartIdx, _col3);

        _quat.copy(aMeta.quat).multiply(_rotZ45);
        _mat4.compose(aMeta.pos, _quat, _scale);
        this.temporalMarkerMesh.setMatrixAt(aMeta.markerStartIdx + 1, _mat4);
        this.temporalMarkerMesh.setColorAt(aMeta.markerStartIdx + 1, _col3);
        visibleMarkers += 2;
      }

      this.temporalMarkerMesh.visible = visibleMarkers > 0;
      this.temporalMarkerMesh.instanceMatrix.needsUpdate = true;
      if (this.temporalMarkerMesh.instanceColor) this.temporalMarkerMesh.instanceColor.needsUpdate = true;
    }
  }

  /** Apply C+D Gaussian focus, multi-world isolation, axial clean clipping, anti-grape dedup, entity highlight, and M24 org scaling. */
  applyVisualState(state: Spacetime3DState, axialBlend = this.lastAxialBlend, timeSec = this.lastRippleTimeSec): void {
    this.lastRippleTimeSec = timeSec;
    const isMulti = this.isMultiWorldScene();
    const hasMultiConduit = this.hasMultipleConduits();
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

    // Multi-world / multi-conduit axial isolation kicks in cleanly at axialBlend > 0.35 (with smooth ramp across 0.15..0.35)
    const worldFilter = state.worldFilter;
    const isCrossFilter = isMulti && worldFilter === 'cross';
    const inAxialIsolation = hasMultiConduit && axialClip > 0.35;
    const alienTransition = !hasMultiConduit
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
      if (activeConduit && isAuxConduitKind(activeConduit.kind)) {
        const auxCol = safeColor(activeConduit.colorHex, activeConduit.subKind === 'excursion' ? '#22d3ee' : '#c084fc');
        this.sliceRingMat.color.copy(auxCol);
        this.sliceDiscMat.color.copy(auxCol);
      } else {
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
    }

    // 1b. Update per-conduit Fresnel glass shell opacity, axial isolation, pre-merge dimming & M28 0-DC absence fog uniform
    const activeId = activeConduit?.id ?? this.primaryConduit()?.id ?? 'main';
    const fogBlindVal = !state.spoilers ? 1.0 : 0.0;
    const selTrialMeta = state.selectedTrialStubId
      ? this.trialStubMetas.find((m) => m.stub.id === state.selectedTrialStubId) ?? null
      : null;

    for (const entry of this.conduitEntries) {
      const c = entry.conduit;
      const mat = entry.mat;
      mat.uniforms.uSliceU.value = state.sliceU;
      if (mat.uniforms.uFogBlind) {
        mat.uniforms.uFogBlind.value = entry.fogRanges.length > 0 ? fogBlindVal : 0.0;
      }

      if (!hasMultiConduit) {
        const dimForTrial = selTrialMeta && selTrialMeta.parentConduitId === c.id && axialClip <= 0.35 ? 0.45 : 1.0;
        mat.uniforms.uOpacityScale.value = dimForTrial;
        mat.uniforms.uClipMinU.value = -1.0;
        mat.uniforms.uClipMaxU.value = 2.0;
        mat.uniforms.uDimBeforeU.value = -1.0;
        mat.uniforms.uDimAfterU.value = 2.0;
        mat.uniforms.uDimFactor.value = 1.0;
        mat.uniforms.uSliceGlowScale.value = dimForTrial < 0.9 ? 0.5 : 1.0;
        entry.mesh.visible = true;
        this.conduitVisMap.set(c.id, dimForTrial);
        this.conduitClipMinMap.set(c.id, -1.0);
        this.conduitClipMaxMap.set(c.id, 2.0);
        this.conduitDimBeforeMap.set(c.id, -1.0);
        this.conduitDimAfterMap.set(c.id, 2.0);
        this.conduitDimFactorMap.set(c.id, 1.0);
        continue;
      }

      const isActive = c.id === activeId;
      const activeIsAux = Boolean(activeConduit && isAuxConduitKind(activeConduit.kind));
      const isGhostParent = Boolean(
        activeIsAux
        && activeConduit
        && (activeConduit.forkFrom?.conduitId === c.id || activeConduit.mergeTo?.conduitId === c.id),
      );
      const isMergeTrunk = Boolean(!activeIsAux && activeConduit?.mergeTo && c.id === activeConduit.mergeTo.conduitId);
      const isForkSource = Boolean(!activeIsAux && activeConduit?.forkFrom && c.id === activeConduit.forkFrom.conduitId);
      const isSameWorldLineage = Boolean(
        !isActive
        && !activeIsAux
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
        opScale = selTrialMeta && selTrialMeta.parentConduitId === c.id && !inAxialIsolation ? 0.45 : 1.0;
        sliceGlowScale = opScale < 0.9 ? 0.45 : 1.0;
      } else if (isGhostParent && activeConduit) {
        if (activeConduit.subKind === 'excursion') {
          opScale = inAxialIsolation ? 0.0 : 0.52 * alienTransition;
        } else if (activeConduit.forkFrom) {
          const splitU = activeConduit.forkFrom.atU;
          if (inAxialIsolation) {
            if (state.sliceU - clipLimit * 1.6 <= splitU) {
              opScale = 1.0;
              clipMax = splitU + 0.004;
            } else {
              opScale = 0.0;
            }
          } else {
            opScale = 1.0;
            dimAfter = splitU;
            dimFactor = 0.38 * alienTransition;
          }
        } else {
          opScale = inAxialIsolation ? 0.0 : 0.38 * alienTransition;
        }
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

    // 1b-M28. Update batched temporalAuxTubeMesh slot alpha/dash & GPU collapse target before refreshing ribs
    if (this.hasTemporalVisuals) {
      const expanded = this.isTrialStubsExpanded(state);
      this.loopExpandTarget = expanded ? LOOP_EXPAND_OPEN : LOOP_EXPAND_COLLAPSED;
      if (!this.loopExpandInitialized) {
        this.loopExpandCurrent = this.loopExpandTarget;
        this.loopExpandInitialized = true;
      }
      const activeWorldKey = activeConduit?.parentWorldKey ?? activeConduit?.worldKey;
      const selStubId = state.selectedTrialStubId ?? null;
      this.auxSlotAlphas.fill(0);
      this.auxSlotDashes.fill(0);
      let anyAuxVisible = false;

      for (const meta of this.auxTubeMetas) {
        const onActiveWorld = !isMulti
          || meta.parentConduitId === activeId
          || meta.conduitId === activeId
          || (activeConduit?.forkFrom?.conduitId === meta.parentConduitId)
          || (activeConduit?.mergeTo?.conduitId === meta.parentConduitId)
          || Boolean(activeWorldKey && meta.worldKey && activeWorldKey === meta.worldKey);
        const worldMul = onActiveWorld ? 1.0 : 0.26 * alienTransition;

        let slotAlpha = 0;
        let slotDash = meta.defaultDash;

        if (meta.category === 'rewind_ghost' || meta.category === 'excursion') {
          const isFocusedAux = meta.conduitId === activeId;
          const isHovAux = this.hoverTarget?.kind === 'conduit' && this.hoverTarget.id === meta.conduitId;
          if (inAxialIsolation) {
            slotAlpha = isFocusedAux ? 1.0 : 0.0;
            slotDash = isFocusedAux ? 0.0 : meta.defaultDash;
          } else if (isFocusedAux) {
            slotAlpha = 1.0;
            slotDash = 0.0;
          } else {
            const base = meta.category === 'excursion' ? 0.72 : 0.65;
            slotAlpha = Math.min(1.0, (base + (isHovAux ? 0.18 : 0)) * worldMul);
            slotDash = meta.defaultDash;
          }
        } else if (meta.category === 'team_corridor') {
          slotAlpha = inAxialIsolation ? 0.0 : 0.88 * worldMul;
          slotDash = 0.0;
        } else {
          // trial_stub
          const isSelStub = selStubId === meta.id;
          const isHovStub = this.hoverTarget?.kind === 'trial_stub' && this.hoverTarget.id === meta.id;
          if (inAxialIsolation) {
            slotAlpha = 0.0;
          } else if (isSelStub) {
            slotAlpha = 1.0;
            slotDash = 0.0;
          } else if (selStubId) {
            slotAlpha = (isHovStub ? 0.45 : 0.24) * worldMul;
            slotDash = 1.0;
          } else {
            slotAlpha = Math.min(1.0, ((expanded ? 0.88 : 0.42) + (isHovStub ? 0.14 : 0)) * worldMul);
            slotDash = isHovStub ? 0.25 : 0.9;
          }
        }

        this.auxSlotAlphas[meta.slot] = slotAlpha;
        this.auxSlotDashes[meta.slot] = slotDash;
        if (slotAlpha > 0.008) anyAuxVisible = true;
      }

      if (this.temporalAuxTubeMesh) {
        this.temporalAuxTubeMesh.visible = anyAuxVisible;
      }
      if (this.temporalAuxTubeMat) {
        this.temporalAuxTubeMat.uniforms.uLoopExpand.value = this.loopExpandCurrent;
      }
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
      this.entityInActiveMask[eIdx] = (!hasMultiConduit || isEntityInActiveConduit(ent, this.model, state.sliceU, focusId, worldFilter))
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
      this.eventInActiveMask[i] = (!hasMultiConduit || isEventInActiveConduit(events[i], this.model, state.sliceU, focusId, worldFilter))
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
      if (hasMultiConduit && this.eventInActiveMask[i] === 0) continue;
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
      const trialExpanded = this.hasTemporalVisuals ? this.isTrialStubsExpanded(state) : false;
      const trialConduitIds = this.trialStubMetas.length > 0
        ? new Set(this.trialStubMetas.map((m) => m.stub.conduitId))
        : null;
      for (let i = 0; i < evCount; i++) {
        const ev = events[i];
        const evInActive = this.eventInActiveMask[i] === 1;
        const du = Math.abs(ev.u - state.sliceU);
        const evOut = du > clipLimit;
        const evKeep = evOut ? outFactor : 1.0;

        let worldLumMul = 1.0;
        let worldScaleMul = 1.0;
        const isTrialEv = Boolean(trialConduitIds && trialConduitIds.has(ev.conduitId));
        if (isTrialEv) {
          const isSelStubEv = Boolean(
            state.selectedTrialStubId
            && (ev.conduitId === state.selectedTrialStubId || ev.temporalBranchId === state.selectedTrialStubId),
          );
          if (inAxialIsolation || (!trialExpanded && !isSelStubEv)) {
            worldLumMul = 0;
            worldScaleMul = 0;
          } else if (isSelStubEv) {
            worldLumMul = 1.0;
            worldScaleMul = 1.0;
          } else if (state.selectedTrialStubId) {
            worldLumMul = 0.20 * alienTransition;
            worldScaleMul = 0.56 * alienTransition;
          } else {
            worldLumMul = 0.72 * alienTransition;
            worldScaleMul = 0.82 * alienTransition;
          }
        } else if (hasMultiConduit && !evInActive) {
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
        const isFogVeiled = Boolean(ev.fogSkipped && !ev.fogUnlocked && !state.spoilers);

        let lum = (evCount > 120 ? 0.12 : 0.16) + sharp * 0.84;
        if (selEntId) {
          lum = onSelTrack ? Math.max(0.75, lum) : lum * 0.20;
        }
        if (isSelEv) lum = 1.0;
        if (isMulti && ev.isCrossWorld && evInActive && !isFogVeiled) {
          lum = Math.max(isCrossFilter ? 0.96 : 0.78, lum);
        }
        if (isFogVeiled) {
          lum = Math.min(lum, isSelEv ? 0.68 : 0.44);
        }
        if (evOut) lum *= evKeep;
        lum *= worldLumMul;

        const impScale = ev.importance === 'global' ? 1.22 : ev.importance === 'major' ? 1.0 : 0.78;
        const crossBoost = isMulti && ev.isCrossWorld && evInActive && !isFogVeiled ? (isCrossFilter ? 1.28 : 1.14) : 1.0;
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

        const baseCol = isFogVeiled
          ? (isLight ? FOG_MIST_LIGHT : FOG_MIST_DARK)
          : laneColor(ev.lane, ev.masked, state.canvasTheme);
        _col.copy(dimBg).lerp(baseCol, Math.min(1, lum));
        if (ev.lane === 'HARD' && !ev.masked && !isFogVeiled && lum > 0.55) {
          _col.lerp(HARD_SHEEN_GOLD, isLight ? 0.34 : 0.24);
        }
        if (isMulti && ev.isCrossWorld && !ev.masked && !isFogVeiled && evInActive) {
          _col.lerp(CROSS_WORLD_SHEEN, isLight ? 0.28 : 0.34);
        }
        this.eventCoreMesh.setColorAt(i, _col);

        // Strictly cap additive flares to selectedEventId + top-3 nearest active focal events (suppress glare on fogged blind events!)
        const allowFlare = this.flareAllowed.has(i) && evInActive && (!isFogVeiled || isSelEv);
        const flareStrength = allowFlare
          ? (isSelEv ? 0.92 : Math.max(0.28, sharp)) * evKeep * (isFogVeiled ? 0.34 : 1.0)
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
      if (!hasMultiConduit) return true;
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
        if (hasMultiConduit && !inActive && (inAxialIsolation || isCrossFilter)) continue;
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
        if (hasMultiConduit && !inActive && (inAxialIsolation || isCrossFilter)) continue;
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
        if (hasMultiConduit && !stageInActive) {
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
        if (hasMultiConduit && !stageInActive) {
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
        const fromIn = !hasMultiConduit || this.eventInActiveMask[m.fromIdx] === 1;
        const toIn = !hasMultiConduit || this.eventInActiveMask[m.toIdx] === 1;
        const duFrom = Math.abs(events[m.fromIdx].u - state.sliceU);
        const duTo = Math.abs(events[m.toIdx].u - state.sliceU);
        const edgeOut = duFrom > clipLimit || duTo > clipLimit;
        const edgeKeep = edgeOut ? outFactor : 1.0;

        let edgeWorldKeep = 1.0;
        if (hasMultiConduit) {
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
        const evInActive = !hasMultiConduit || this.eventInActiveMask[m.eventIdx] === 1;
        const evRendered = this.eventRenderedMask[m.eventIdx] === 1;
        const evOut = Math.abs(events[m.eventIdx].u - state.sliceU) > clipLimit;
        const entOut = Math.abs(m.u - state.sliceU) > clipLimit;
        const lineOut = evOut || entOut;
        const lineKeep = lineOut ? outFactor : 1.0;
        const worldMul = (!hasMultiConduit || evInActive)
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

    // 10. M28 Temporal arcs, parallel team orbs, 3D X death tips & gilded save-anchor stars (0 DC when no M28 data)
    if (this.hasTemporalVisuals) {
      this.updateTemporalFlow(
        this.lastTemporalFlowSec >= 0 ? this.lastTemporalFlowSec : timeSec,
        axialClip,
        state,
        false,
      );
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
          || (forkSourceId !== null && m.conduitId === forkSourceId && m.kind === 'split')
          || (m.kind === 'save_anchor' && forkSourceId !== null && m.conduitId === forkSourceId);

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
        if (m.kind === 'save_anchor' && visScale > 0.01 && this.hoverTarget?.kind === 'loop_anchor' && m.linkId === `save_anchor:${this.hoverTarget.id}`) {
          visScale *= 1.08;
          lum = 1.0;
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
    const hasMultiConduit = this.hasMultipleConduits();
    const inAxialIsolation = hasMultiConduit && axialBlend > 0.35;
    const focusId = effectiveFocusedId(this.model, state);

    const consider = (
      wx: number,
      wy: number,
      wz: number,
      priorityBias: number,
      factory: () => PickedTarget,
      customRadiusPx = hitRadiusPx,
    ) => {
      _proj.set(wx, wy, wz).project(camera);
      if (_proj.z < -1 || _proj.z > 1) return;
      const sx = (_proj.x * 0.5 + 0.5) * width;
      const sy = (-_proj.y * 0.5 + 0.5) * height;
      const dist = Math.hypot(sx - px, sy - py);
      if (dist > customRadiusPx) return;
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
      const inActive = !hasMultiConduit || isEventInActiveConduit(ev, this.model, state.sliceU, focusId, state.worldFilter);
      if (inAxialIsolation && !inActive) continue;
      const fs = eventFocusScore(ev.u, state.sliceU, state.windowHalfSpan);
      const bias = (1 - fs) * 6 + (inActive ? 0 : 2.2);
      consider(this.eventPos[i * 3], this.eventPos[i * 3 + 1], this.eventPos[i * 3 + 2], bias, () => {
        const isFogBlind = Boolean(ev.fogSkipped && !ev.fogUnlocked && !state.spoilers);
        const wLabel = isMulti
          ? (ev.isCrossWorld ? '跨界' : worldLabelForConduit(ev.conduitId, ev.worldKey))
          : '';
        return {
          kind: 'event',
          id: ev.id,
          title: isFogBlind ? '［迷雾未打听 · 已入账］' : ev.title,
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
      const inActive = !hasMultiConduit || (this.entityInActiveMask[m.entityIdx] === 1 && (m.eventIdx < 0 || this.eventInActiveMask[m.eventIdx] === 1));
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
      const inActive = !hasMultiConduit || (this.entityInActiveMask[m.entityIdx] === 1 && (m.eventIdx < 0 || this.eventInActiveMask[m.eventIdx] === 1));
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

    // 4. M28 Trial Stubs: death-tip "X" markers + stub spine samples (skipped in axial isolation)
    if (this.hasTemporalVisuals && !inAxialIsolation) {
      const expand = this.loopExpandCurrent;
      const invExpand = 1.0 - expand;
      for (const sMeta of this.trialStubMetas) {
        if ((this.auxSlotAlphas[sMeta.auxSlot] ?? 0) <= 0.02) continue;
        const isSel = state.selectedTrialStubId === sMeta.stub.id;
        evalTrialTipPosition(sMeta, expand, _pos);
        const makeTarget = (): PickedTarget => ({
          kind: 'trial_stub',
          id: sMeta.stub.id,
          title: sMeta.stub.label || `第 ${sMeta.stub.attemptNo} 周目 · 试错残枝`,
          subtitle: sMeta.stub.cause ? sMeta.stub.cause.slice(0, 48) : '止步点 ✕ → 瞬回安全锚点',
          u: sMeta.stub.endU,
          tick: sMeta.stub.endTick,
          stageIdx: 0,
          conduitId: sMeta.stub.conduitId,
        });
        consider(_pos.x, _pos.y, _pos.z, isSel ? -3.0 : -1.5, makeTarget, 22);

        const auxMeta = this.auxTubeMetas.find((a) => a.slot === sMeta.auxSlot);
        if (auxMeta) {
          for (const sample of auxMeta.pickSamples) {
            consider(
              sample.x - sample.dx * invExpand,
              sample.y - sample.dy * invExpand,
              sample.z - sample.dz * invExpand,
              1.8,
              makeTarget,
              18,
            );
          }
        }
      }

      // 5. M28 Save Anchor markers (toggle collapse/expand trial stubs)
      const expanded = this.isTrialStubsExpanded(state);
      for (const aMeta of this.saveAnchorMetas) {
        consider(aMeta.pos.x, aMeta.pos.y, aMeta.pos.z, 2.6, () => ({
          kind: 'loop_anchor',
          id: aMeta.anchor.id,
          title: `★ ${aMeta.anchor.label || '安全存档锚点'}`,
          subtitle: aMeta.anchor.loopCount > 0
            ? `已试错 ${aMeta.anchor.loopCount} 次 · 点击${expanded ? '折叠' : '展开'}试错残枝`
            : '安全存档锚点',
          u: aMeta.anchor.u,
          tick: aMeta.anchor.tick,
          stageIdx: 0,
          conduitId: aMeta.anchor.conduitId,
        }), 22);
      }

      // 6. M28 Ghost / Excursion conduit spine samples (lowest priority: yields to events/entities/stubs)
      for (const auxMeta of this.auxTubeMetas) {
        if (auxMeta.category !== 'rewind_ghost' && auxMeta.category !== 'excursion') continue;
        if (!auxMeta.conduitId || (this.auxSlotAlphas[auxMeta.slot] ?? 0) <= 0.04) continue;
        for (const sample of auxMeta.pickSamples) {
          consider(sample.x, sample.y, sample.z, 6.5, () => ({
            kind: 'conduit',
            id: auxMeta.conduitId!,
            title: auxMeta.category === 'excursion' ? `🌀 ${auxMeta.label}` : `👻 ${auxMeta.label}`,
            subtitle: auxMeta.category === 'excursion' ? '过往游历支管 · 点击切换聚焦' : '旧线残影管 · 点击切换聚焦',
            u: sample.u,
            tick: uToTick(this.model, sample.u),
            stageIdx: 0,
            conduitId: auxMeta.conduitId,
          }), 18);
        }
      }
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
    let conduit = state
      ? (activeConduitAtU(this.model, state.sliceU, effectiveFocusedId(this.model, state)) ?? this.primaryConduit())
      : this.primaryConduit();
    // Always pin "起点 / 未来 ▶" to the active live world's main timeline, NEVER onto an archived ghost or trial branch!
    if (conduit && isAuxConduitKind(conduit.kind)) {
      const parentId = conduit.forkFrom?.conduitId ?? conduit.mergeTo?.conduitId ?? 'main';
      const parent = this.conduitByIdExact(parentId);
      conduit = parent && !isAuxConduitKind(parent.kind) ? parent : this.primaryConduit();
    }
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

  getConduitEndCapPosition(conduitId: string, out: Vector3): boolean {
    const c = this.conduitByIdExact(conduitId);
    if (!c || c.spinePoints.length < 2) return false;
    const e = spinePointAt(c.spinePoints[c.spinePoints.length - 1].u, c);
    out.set(e.x, e.y, e.z);
    return true;
  }

  getConduitForkLandingPosition(conduitId: string, out: Vector3): boolean {
    const c = this.conduitByIdExact(conduitId);
    if (!c || !c.forkFrom) return false;
    const parent = this.conduitByIdExact(c.forkFrom.conduitId) ?? this.primaryConduit();
    if (!parent || parent.spinePoints.length < 2) return false;
    const u = clampUOnConduit(c.forkFrom.atU, parent);
    const sp = spinePointAt(u, parent);
    out.set(sp.x, sp.y, sp.z);
    return true;
  }

  getTransitCorridorMidpoint(corridorId: string, out: Vector3): boolean {
    const meta = this.transitCorridorMetas.find((m) => m.corridor.id === corridorId);
    if (!meta) return false;
    evalTransitCurvePoint(meta, 0.5, out);
    return true;
  }

  getTrialStubTipPosition(stubId: string, out: Vector3): boolean {
    const meta = this.trialStubMetas.find((m) => m.stub.id === stubId);
    if (!meta) return false;
    evalTrialTipPosition(meta, this.loopExpandCurrent, out);
    return true;
  }

  getSaveAnchorPosition(anchorId: string, out: Vector3): boolean {
    const meta = this.saveAnchorMetas.find((m) => m.anchor.id === anchorId);
    if (!meta) return false;
    out.copy(meta.pos);
    return true;
  }

  getFogSegmentMidpoint(segId: string, out: Vector3): boolean {
    const seg = this.fogSegmentConduitMap.get(segId);
    if (!seg) return false;
    const c = this.conduitById(seg.conduitId);
    if (!c) return false;
    const midU = clampUOnConduit((seg.fromU + seg.toU) * 0.5, c);
    const sp = spinePointAt(midU, c);
    out.set(sp.x, sp.y, sp.z);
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
    this.auxTubeMetas.length = 0;
    this.auxRibMetas.length = 0;
    this.transitCorridorMetas.length = 0;
    this.trialStubMetas.length = 0;
    this.saveAnchorMetas.length = 0;
    this.fogSegmentConduitMap.clear();
    this.temporalAuxTubeMesh = null;
    this.temporalAuxTubeMat = null;
    this.temporalArcLines = null;
    this.temporalArcBasePos = new Float32Array(0);
    this.temporalArcPosAttr = null;
    this.temporalArcColAttr = null;
    this.temporalArcMat = null;
    this.temporalOrbMesh = null;
    this.temporalOrbMat = null;
    this.temporalMarkerMesh = null;
    this.temporalMarkerMat = null;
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
