// Low-draw-call Three.js geometry builder & state updater for WorldLoom M25 3D Spacetime Conduit.
// Keeps total scene draw calls <= 15 even for 1,800+ events via InstancedMesh & batched LineSegments:
// - Cosmic translucent Fresnel glass conduit shell + longitudinal contour ribs + end-cap glow rings;
// - Center timeline spine + animated forward flow chevrons;
// - C+D Gaussian slice control halo ring + translucent cross-section lens + flanking falloff rings;
// - Event star cores + focal star-flare halos (strict 80% non-focal attenuation, 0 white blobs);
// - Person warm glowing spheres + Organization dynamic M24 scaleWeight polyhedra;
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
  activeStageForU,
  conduitLengthScaleForCount,
  deterministicHash01,
  eventFocusScore,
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
  SpacetimeSceneModel,
} from '../core/ui/spacetime-contract';

const HARD_SHEEN_GOLD = new Color('#fef08a');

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
}

interface PersonInstanceMeta {
  entityId: string;
  entityIdx: number;
  stageIdx: number;
  eventId: string;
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
const _dir = new Vector3();
const _quat = new Quaternion();
const _scale = new Vector3();
const _up = new Vector3(0, 1, 0);
const _col = new Color();
const _col2 = new Color();
const _proj = new Vector3();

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
varying vec3 vNormalW;
varying vec3 vViewDirW;
varying float vU;
void main() {
  float ndotv = abs(dot(normalize(vNormalW), normalize(vViewDirW)));
  float fresnel = pow(1.0 - ndotv, 2.35);
  float sliceDist = abs(vU - uSliceU);
  float sliceGlow = exp(-sliceDist * sliceDist * 55.0) * 0.24;
  float shimmer = 0.04 * sin(vU * 42.0 - uTime * 1.4);
  float endCap = smoothstep(0.0, 0.04, vU) * smoothstep(1.0, 0.96, vU);
  float capBoost = (1.0 - endCap) * 0.28;
  vec3 col = mix(uBaseColor, uRimColor, clamp(fresnel * 0.85 + sliceGlow + capBoost, 0.0, 1.0));
  float alpha = clamp(uBaseAlpha + fresnel * uRimAlpha + sliceGlow * 0.55 + capBoost * 0.35 + shimmer, 0.02, 0.62);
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

export class SpacetimeSceneObjects {
  readonly root = new Group();
  private model: SpacetimeSceneModel;
  private theme: SpacetimeCanvasTheme;

  private readonly disposables: Array<{ dispose(): void }> = [];

  // Conduit & flow refs
  private conduitMaterials: ShaderMaterial[] = [];
  private ribMaterial: LineBasicMaterial | null = null;
  private starMaterial: PointsMaterial | null = null;
  private chevronGeo: BufferGeometry | null = null;
  private chevronPosAttr: BufferAttribute | null = null;
  private chevronMat: LineBasicMaterial | null = null;
  private chevronCount = 14;

  // Slice plane refs
  private readonly sliceGroup = new Group();
  private sliceRingMat: LineBasicMaterial | null = null;
  private sliceDiscMat: MeshBasicMaterial | null = null;

  // Event instances
  private eventPos = new Float32Array(0);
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

  private conduitById(id: string): SpacetimeConduit | null {
    return this.model.conduits.find((c) => c.id === id) ?? this.primaryConduit();
  }

  private buildAll(): void {
    this.lengthScale = conduitLengthScaleForCount(this.model.events.length);
    this.buildStarfield();
    this.buildConduitsAndRibs();
    this.buildFlowChevrons();
    this.buildSliceLens();
    this.buildEventsAndEntities();
    this.buildEdges();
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
    const ribVerts: number[] = [];
    const lengthScale = this.lengthScale;
    const sqrtScale = Math.sqrt(lengthScale);
    const tubeSegs = Math.min(320, Math.max(72, Math.round(72 * sqrtScale)));
    const ribSegs = Math.min(220, Math.max(48, Math.round(48 * sqrtScale)));
    const ringCount = Math.min(64, Math.max(15, Math.round(15 * sqrtScale)));
    const spineSegs = Math.min(260, Math.max(60, Math.round(60 * sqrtScale)));

    for (const conduit of this.model.conduits) {
      const pts = conduit.spinePoints.map((p) => new Vector3(p.x, p.y, p.z));
      if (pts.length < 2) continue;
      const curve = new CatmullRomCurve3(pts);
      const meanRad = conduit.spinePoints.reduce((s, p) => s + p.radius, 0) / conduit.spinePoints.length;
      const tubeGeo = this.track(new TubeGeometry(curve, tubeSegs, meanRad, 28, false));

      // Modulate tube vertices radially to match organic density breathing radius at each u
      const posAttr = tubeGeo.getAttribute('position') as BufferAttribute;
      const uvAttr = tubeGeo.getAttribute('uv') as BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        const u = Math.max(0, Math.min(1, uvAttr.getX(i)));
        const c = spinePointAt(u, conduit);
        const targetRad = tubeRadiusAt(u, conduit);
        const ratio = targetRad / Math.max(0.1, meanRad);
        const vx = posAttr.getX(i) - c.x;
        const vy = posAttr.getY(i) - c.y;
        const vz = posAttr.getZ(i) - c.z;
        posAttr.setXYZ(i, c.x + vx * ratio, c.y + vy * ratio, c.z + vz * ratio);
      }
      posAttr.needsUpdate = true;
      tubeGeo.computeVertexNormals();

      const mat = this.track(new ShaderMaterial({
        vertexShader: CONDUIT_VERTEX,
        fragmentShader: CONDUIT_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        uniforms: {
          uBaseColor: { value: new Color('#1d4ed8') },
          uRimColor: { value: new Color('#38bdf8') },
          uBaseAlpha: { value: 0.045 },
          uRimAlpha: { value: 0.24 },
          uSliceU: { value: 0.5 },
          uTime: { value: 0 },
        },
      }));
      this.conduitMaterials.push(mat);
      const mesh = new Mesh(tubeGeo, mat);
      mesh.renderOrder = 1;
      this.root.add(mesh);

      // Longitudinal ribs (8 streams)
      for (let r = 0; r < 8; r++) {
        const ang = (r / 8) * Math.PI * 2;
        for (let s = 0; s < ribSegs; s++) {
          const a = offsetPointOnConduit(s / ribSegs, ang, 1.004, conduit);
          const b = offsetPointOnConduit((s + 1) / ribSegs, ang, 1.004, conduit);
          ribVerts.push(a.x, a.y, a.z, b.x, b.y, b.z);
        }
      }

      // Cross-section structural rings (including start & end glowing aperture rings)
      const ringSides = 36;
      for (let k = 0; k < ringCount; k++) {
        const u = k / (ringCount - 1);
        for (let s = 0; s < ringSides; s++) {
          const a0 = (s / ringSides) * Math.PI * 2;
          const a1 = ((s + 1) / ringSides) * Math.PI * 2;
          const p0 = offsetPointOnConduit(u, a0, 1.008, conduit);
          const p1 = offsetPointOnConduit(u, a1, 1.008, conduit);
          ribVerts.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
        }
      }

      // Center timeline spine
      for (let s = 0; s < spineSegs; s++) {
        const a = spinePointAt(s / spineSegs, conduit);
        const b = spinePointAt((s + 1) / spineSegs, conduit);
        ribVerts.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
    }

    if (ribVerts.length) {
      const ribGeo = this.track(new BufferGeometry());
      ribGeo.setAttribute('position', new BufferAttribute(new Float32Array(ribVerts), 3));
      this.ribMaterial = this.track(new LineBasicMaterial({
        color: new Color('#38bdf8'),
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      }));
      const lines = new LineSegments(ribGeo, this.ribMaterial);
      lines.renderOrder = 2;
      this.root.add(lines);
    }
  }

  private buildFlowChevrons(): void {
    this.chevronCount = Math.min(72, Math.max(14, Math.round(14 * Math.sqrt(this.lengthScale))));
    // 2 segments per chevron (left wing + right wing) -> 4 vertices per chevron
    const arr = new Float32Array(this.chevronCount * 4 * 3);
    this.chevronGeo = this.track(new BufferGeometry());
    this.chevronPosAttr = new BufferAttribute(arr, 3);
    this.chevronPosAttr.setUsage(DynamicDrawUsage);
    this.chevronGeo.setAttribute('position', this.chevronPosAttr);
    this.chevronMat = this.track(new LineBasicMaterial({
      color: new Color('#7dd3fc'),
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
        if (ent.kind === 'organization') {
          this.orgMetas.push({
            entityId: ent.entityId,
            entityIdx: eIdx,
            stageIdx: sIdx,
            eventId: st.eventId,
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

        const evIdx = evIdxById.get(st.eventId);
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
    for (const mat of this.conduitMaterials) {
      mat.uniforms.uBaseColor.value.set(isLight ? '#0369a1' : '#1d4ed8');
      mat.uniforms.uRimColor.value.set(isLight ? '#0284c7' : '#38bdf8');
      mat.uniforms.uBaseAlpha.value = isLight ? 0.06 : 0.045;
      mat.uniforms.uRimAlpha.value = isLight ? 0.28 : 0.25;
    }
    if (this.ribMaterial) {
      this.ribMaterial.color.set(isLight ? '#0284c7' : '#38bdf8');
      this.ribMaterial.opacity = isLight ? 0.22 : 0.16;
    }
    if (this.starMaterial) {
      this.starMaterial.color.set(isLight ? '#64748b' : '#93c5fd');
      this.starMaterial.opacity = isLight ? 0.28 : 0.44;
    }
    if (this.chevronMat) {
      this.chevronMat.color.set(isLight ? '#0284c7' : '#7dd3fc');
      this.chevronMat.opacity = isLight ? 0.56 : 0.44;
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
  }

  /** Advance subtle forward flow chevrons along the conduit spine. */
  updateFlow(timeSec: number, axialBlend = this.lastAxialBlend): void {
    const conduit = this.primaryConduit();
    if (!this.chevronPosAttr) return;
    if (this.chevronMat) {
      const baseOp = this.theme === 'daylight' ? 0.56 : 0.44;
      this.chevronMat.opacity = baseOp * Math.max(0.04, 1 - Math.max(0, Math.min(1, axialBlend)) * 0.92);
    }
    const arr = this.chevronPosAttr.array as Float32Array;
    const speed = 0.028 / Math.max(1, Math.pow(this.lengthScale, 0.72));
    const wing = 0.13;
    const back = 0.15;
    for (let i = 0; i < this.chevronCount; i++) {
      const u = ((i / this.chevronCount) + timeSec * speed) % 1;
      const c = spinePointAt(u, conduit);
      const f = spineFrameAt(u, conduit);
      const tipX = c.x + f.t.x * back * 0.5;
      const tipY = c.y + f.t.y * back * 0.5;
      const tipZ = c.z + f.t.z * back * 0.5;
      const lx = c.x - f.t.x * back * 0.5 - f.n.x * wing;
      const ly = c.y - f.t.y * back * 0.5 - f.n.y * wing;
      const lz = c.z - f.t.z * back * 0.5 - f.n.z * wing;
      const rx = c.x - f.t.x * back * 0.5 + f.n.x * wing;
      const ry = c.y - f.t.y * back * 0.5 + f.n.y * wing;
      const rz = c.z - f.t.z * back * 0.5 + f.n.z * wing;
      const o = i * 12;
      arr[o] = lx; arr[o + 1] = ly; arr[o + 2] = lz;
      arr[o + 3] = tipX; arr[o + 4] = tipY; arr[o + 5] = tipZ;
      arr[o + 6] = rx; arr[o + 7] = ry; arr[o + 8] = rz;
      arr[o + 9] = tipX; arr[o + 10] = tipY; arr[o + 11] = tipZ;
    }
    this.chevronPosAttr.needsUpdate = true;
    for (const mat of this.conduitMaterials) {
      mat.uniforms.uTime.value = timeSec;
    }
    if (this.activeStageHalo && this.activeStageHalo.visible) {
      this.activeStageHalo.rotation.z = timeSec * 1.1;
    }
  }

  /** Apply C+D Gaussian focus, axial clean clipping, anti-grape dedup, entity highlight, and M24 org scaling. */
  applyVisualState(state: Spacetime3DState, axialBlend = this.lastAxialBlend): void {
    const conduit = this.conduitById(state.focusedConduitId);
    const isLight = state.canvasTheme === 'daylight';
    const dimBg = isLight ? _col2.set('#cbd5e1') : _col2.set('#0f1d36');

    const axialClip = Math.max(0, Math.min(1, Number.isFinite(axialBlend) ? axialBlend : 0));
    const clipLimit = state.windowHalfSpan * 1.15;
    const outFactor = axialClip > 0.001 ? Math.max(0, 1 - axialClip * 1.35) : 1.0;
    const hardClipped = outFactor <= 0.001;
    this.lastAxialBlend = axialClip;
    this.visibleEventCount = 0;
    this.clippedOutEventCount = 0;
    this.renderedPersonIdx.clear();
    this.renderedOrgIdx.clear();

    // 1. Reposition slice lens onto spineFrameAt(sliceU)
    const sp = spinePointAt(state.sliceU, conduit);
    const fr = spineFrameAt(state.sliceU, conduit);
    const rad = tubeRadiusAt(state.sliceU, conduit);
    this.sliceGroup.position.set(sp.x, sp.y, sp.z);
    _mat4.makeBasis(
      new Vector3(fr.n.x, fr.n.y, fr.n.z),
      new Vector3(fr.b.x, fr.b.y, fr.b.z),
      new Vector3(fr.t.x, fr.t.y, fr.t.z),
    );
    this.sliceGroup.quaternion.setFromRotationMatrix(_mat4);
    this.sliceGroup.scale.set(rad, rad, 1);
    for (const mat of this.conduitMaterials) {
      mat.uniforms.uSliceU.value = state.sliceU;
    }

    // 2. Selected entity tracking
    const selEntId = state.selectedEntityId;
    const selEventSet = selEntId ? new Set<string>() : null;
    let selTrack: SpacetimeEntityTrack | null = null;
    if (selEntId) {
      selTrack = this.model.entities.find((e) => e.entityId === selEntId) ?? null;
      if (selTrack) {
        for (const st of selTrack.stages) selEventSet!.add(st.eventId);
      }
    }

    // 3. Events (density-adaptive micro-stardust + strict Top-3 flare cap + axial clean clipping)
    const events = this.model.events;
    const evCount = events.length;
    const densityScale = evCount > 120 ? Math.max(0.42, Math.min(1.0, Math.sqrt(160 / evCount))) : 1.0;
    const denseEntities = (this.personMetas.length + this.orgMetas.length) > 150;
    const spotlightCut = Math.max(clipLimit, state.windowHalfSpan * 1.45);

    // Pick AT MOST selectedEventId + 3 closest events near sliceU for additive star flares (0 white nuclear bloom!)
    this.flareAllowed.clear();
    const flareSearchWindow = axialClip > 0.15
      ? clipLimit
      : Math.max(0.012, state.windowHalfSpan * 1.45);
    let top0Idx = -1, top0Dist = Infinity;
    let top1Idx = -1, top1Dist = Infinity;
    let top2Idx = -1, top2Dist = Infinity;
    for (let i = 0; i < evCount; i++) {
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
        const du = Math.abs(ev.u - state.sliceU);
        const evOut = du > clipLimit;
        const evKeep = evOut ? outFactor : 1.0;

        _pos.set(this.eventPos[i * 3], this.eventPos[i * 3 + 1], this.eventPos[i * 3 + 2]);
        _quat.identity();

        if (evKeep <= 0.001) {
          _scale.set(0, 0, 0);
          _mat4.compose(_pos, _quat, _scale);
          this.eventCoreMesh.setMatrixAt(i, _mat4);
          this.eventFlareMesh.setMatrixAt(i, _mat4);
          this.clippedOutEventCount++;
          continue;
        }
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
        if (evOut) lum *= evKeep;

        const impScale = ev.importance === 'global' ? 1.22 : ev.importance === 'major' ? 1.0 : 0.78;
        const rawCore = (isSelEv
          ? impScale * (1.28 * focalCoreScale)
          : onSelTrack
            ? impScale * ((0.68 + sharp * 0.48) * focalCoreScale)
            : normFocus > 0.25
              ? impScale * ((0.44 + sharp * 0.72) * focalCoreScale)
              : impScale * ((evCount > 120 ? 0.36 : 0.46) * densityScale)) * evKeep;

        _scale.set(rawCore, rawCore, rawCore);
        _mat4.compose(_pos, _quat, _scale);
        this.eventCoreMesh.setMatrixAt(i, _mat4);

        const baseCol = laneColor(ev.lane, ev.masked, state.canvasTheme);
        _col.copy(dimBg).lerp(baseCol, Math.min(1, lum));
        if (ev.lane === 'HARD' && !ev.masked && lum > 0.55) {
          _col.lerp(HARD_SHEEN_GOLD, isLight ? 0.34 : 0.24);
        }
        this.eventCoreMesh.setColorAt(i, _col);

        // Strictly cap additive flares to selectedEventId + top-3 nearest focal events (eliminates blinding white blobs!)
        const allowFlare = this.flareAllowed.has(i);
        const flareStrength = allowFlare
          ? (isSelEv ? 0.92 : Math.max(0.28, sharp)) * evKeep
          : 0;
        const flareSize = flareStrength > 0.02
          ? (0.14 + flareStrength * 0.19) * impScale * flareBaseScale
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

    // 4 & 5. Anti-grape-cluster deduplication (<= 1 representative per entity within 0.65 units, closest to sliceU wins!)
    // + spotlight window & axial clipping when no specific entity is selected.
    const maxSpotlightPersons = 24;
    const maxSpotlightOrgs = 12;
    const MIN_SAME_ENTITY_DIST_SQ = 0.65 * 0.65;
    this.spotlightPersonKeep.clear();
    this.spotlightOrgKeep.clear();
    if (!selEntId) {
      const entityWindow = hardClipped ? clipLimit : (denseEntities ? spotlightCut : Infinity);

      const pCands: Array<{ idx: number; d: number }> = [];
      for (let i = 0; i < this.personMetas.length; i++) {
        const d = Math.abs(this.personMetas[i].u - state.sliceU);
        if (d <= entityWindow) pCands.push({ idx: i, d });
      }
      pCands.sort((a, b) => a.d - b.d || a.idx - b.idx);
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

      const oCands: Array<{ idx: number; d: number }> = [];
      for (let i = 0; i < this.orgMetas.length; i++) {
        const d = Math.abs(this.orgMetas[i].u - state.sliceU);
        if (d <= entityWindow) oCands.push({ idx: i, d });
      }
      oCands.sort((a, b) => a.d - b.d || a.idx - b.idx);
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
    const personBaseCol = new Color(ST3D_COLOR_PERSON);
    const personActiveCol = new Color(ST3D_COLOR_PERSON_ACTIVE);
    if (this.personMesh) {
      const entScale = Math.max(0.64, densityScale);
      for (let i = 0; i < this.personMetas.length; i++) {
        const m = this.personMetas[i];
        const du = Math.abs(m.u - state.sliceU);
        const isSel = selEntId === m.entityId;
        const isHov = this.hoverTarget?.kind === 'person' && this.hoverTarget.id === m.entityId && this.hoverTarget.stageIdx === m.stageIdx;
        const entOut = du > clipLimit;
        const entKeep = (!isSel && entOut) ? outFactor : 1.0;
        const hideForDedup = selEntId ? (denseEntities && !isSel) : !this.spotlightPersonKeep.has(i);
        if (hideForDedup || entKeep <= 0.001) {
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
          : (0.20 + Math.pow(normFocus, 1.6) * 0.80)) * entKeep;
        const hoverBoost = isHov ? 1.24 : 1.0;
        const sc = (isSel
          ? (1.28 + normFocus * 0.24) * Math.max(0.76, densityScale)
          : (selEntId ? 0.36 * densityScale : (0.52 + normFocus * 0.70) * entScale * env)) * hoverBoost * entKeep;
        _pos.set(m.x, m.y, m.z);
        _quat.identity();
        _scale.set(sc, sc, sc);
        _mat4.compose(_pos, _quat, _scale);
        this.personMesh.setMatrixAt(i, _mat4);
        const targetCol = isSel || isHov ? personActiveCol : personBaseCol;
        _col.copy(dimBg).lerp(targetCol, Math.min(1, isHov ? 1.0 : lum));
        this.personMesh.setColorAt(i, _col);
      }
      this.personMesh.instanceMatrix.needsUpdate = true;
      if (this.personMesh.instanceColor) this.personMesh.instanceColor.needsUpdate = true;
    }

    // 5. Organizations (unified faceted emerald-cyan #2dd4bf; bright ice-cyan highlight ONLY on selection/hover; M24 scaleWeight!)
    const orgBaseCol = new Color(ST3D_COLOR_ORG);
    const orgActiveCol = new Color(ST3D_COLOR_ORG_ACTIVE);
    if (this.orgMesh) {
      const entScale = Math.max(0.64, densityScale);
      for (let i = 0; i < this.orgMetas.length; i++) {
        const m = this.orgMetas[i];
        const du = Math.abs(m.u - state.sliceU);
        const isSel = selEntId === m.entityId;
        const isHov = this.hoverTarget?.kind === 'organization' && this.hoverTarget.id === m.entityId && this.hoverTarget.stageIdx === m.stageIdx;
        const entOut = du > clipLimit;
        const entKeep = (!isSel && entOut) ? outFactor : 1.0;
        const hideForDedup = selEntId ? (denseEntities && !isSel) : !this.spotlightOrgKeep.has(i);
        if (hideForDedup || entKeep <= 0.001) {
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
          : (0.22 + Math.pow(normFocus, 1.6) * 0.78)) * entKeep;
        const baseScale = orgScaleFactor(m.scaleWeight, m.dissolved);
        const hoverBoost = isHov ? 1.22 : 1.0;
        const sc = baseScale * (isSel
          ? 1.24 * Math.max(0.76, densityScale)
          : (selEntId ? 0.42 * densityScale : (0.58 + normFocus * 0.62) * entScale * env)) * hoverBoost * entKeep;
        _pos.set(m.x, m.y, m.z);
        _quat.setFromAxisAngle(_up, m.u * 4.5);
        _scale.set(sc, sc, sc);
        _mat4.compose(_pos, _quat, _scale);
        this.orgMesh.setMatrixAt(i, _mat4);
        if (m.dissolved) {
          _col.set(isLight ? '#94a3b8' : '#475569');
        } else {
          const targetCol = isSel || isHov ? orgActiveCol : orgBaseCol;
          _col.copy(dimBg).lerp(targetCol, Math.min(1, isHov ? 1.0 : lum));
        }
        this.orgMesh.setColorAt(i, _col);
      }
      this.orgMesh.instanceMatrix.needsUpdate = true;
      if (this.orgMesh.instanceColor) this.orgMesh.instanceColor.needsUpdate = true;
    }

    // 6. Pure Event -> Event causal edges + directional arrowheads (strictly clipped in axial mode!)
    if (this.causalLines && this.causalPosAttr && this.causalColAttr && this.causalArrowMesh) {
      const posArr = this.causalPosAttr.array as Float32Array;
      const colArr = this.causalColAttr.array as Float32Array;
      const edgeBright = isLight ? new Color('#0284c7') : new Color('#38bdf8');
      const edgeCause = isLight ? new Color('#d97706') : new Color('#fbbf24');
      const arrowDensity = Math.max(0.64, densityScale);
      for (let i = 0; i < this.causalMetas.length; i++) {
        const m = this.causalMetas[i];
        const duFrom = Math.abs(events[m.fromIdx].u - state.sliceU);
        const duTo = Math.abs(events[m.toIdx].u - state.sliceU);
        const edgeOut = duFrom > clipLimit || duTo > clipLimit;
        const edgeKeep = edgeOut ? outFactor : 1.0;
        const o = i * 6;

        if (edgeKeep <= 0.001) {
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
        weight *= edgeKeep;

        const base = m.kind === 'cause' || m.kind === 'triggers' ? edgeCause : edgeBright;
        _col.copy(dimBg).lerp(base, Math.min(1, weight));
        colArr[o] = _col.r; colArr[o + 1] = _col.g; colArr[o + 2] = _col.b;
        colArr[o + 3] = _col.r; colArr[o + 4] = _col.g; colArr[o + 5] = _col.b;

        // Place directional arrowhead at 62% along A -> B
        _pos.set(m.ax + (m.bx - m.ax) * 0.62, m.ay + (m.by - m.ay) * 0.62, m.az + (m.bz - m.az) * 0.62);
        _dir.set(m.bx - m.ax, m.by - m.ay, m.bz - m.az);
        const len = _dir.length();
        const arrowSc = len > 0.08 && weight > (evCount > 120 ? 0.24 : 0.20)
          ? (0.50 + weight * 0.60) * arrowDensity * edgeKeep
          : 0;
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
      this.causalPosAttr.needsUpdate = true;
      this.causalColAttr.needsUpdate = true;
      this.causalArrowMesh.instanceMatrix.needsUpdate = true;
      if (this.causalArrowMesh.instanceColor) this.causalArrowMesh.instanceColor.needsUpdate = true;
    }

    // 7. Event -- Entity participation filaments (synced 100% with rendered entity set & axial clipping!)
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
      for (let i = 0; i < this.partMetas.length; i++) {
        const m = this.partMetas[i];
        const isSel = selEntId === m.entityId;
        const evOut = Math.abs(events[m.eventIdx].u - state.sliceU) > clipLimit;
        const entOut = Math.abs(m.u - state.sliceU) > clipLimit;
        const lineOut = evOut || entOut;
        const lineKeep = lineOut ? outFactor : 1.0;
        const hiddenLine = !renderedKeys.has(`${events[m.eventIdx].id}|${m.entityId}`) || lineKeep <= 0.001;
        const o = i * 6;
        if (hiddenLine) {
          posArr[o] = 0; posArr[o + 1] = 0; posArr[o + 2] = 0;
          posArr[o + 3] = 0; posArr[o + 4] = 0; posArr[o + 5] = 0;
          colArr[o] = 0; colArr[o + 1] = 0; colArr[o + 2] = 0;
          colArr[o + 3] = 0; colArr[o + 4] = 0; colArr[o + 5] = 0;
          continue;
        }
        posArr[o] = m.ax; posArr[o + 1] = m.ay; posArr[o + 2] = m.az;
        posArr[o + 3] = m.bx; posArr[o + 4] = m.by; posArr[o + 5] = m.bz;
        const fs = eventFocusScore(m.u, state.sliceU, state.windowHalfSpan);
        const nf = Math.max(0, (fs - 0.12) / 0.88);
        const w = (selEntId
          ? (isSel ? 0.88 : 0.04)
          : (0.05 + Math.pow(nf, 2.2) * 0.65)) * lineKeep;
        _col.copy(dimBg).lerp(m.color, Math.min(1, w));
        colArr[o] = _col.r; colArr[o + 1] = _col.g; colArr[o + 2] = _col.b;
        colArr[o + 3] = _col.r; colArr[o + 4] = _col.g; colArr[o + 5] = _col.b;
      }
      this.partPosAttr.needsUpdate = true;
      this.partColAttr.needsUpdate = true;
    }

    // 8. Selected-entity cross-time dashed trace (hidden when no entity selected!)
    this.updateSelectedTrace(selTrack, state);
  }

  private updateSelectedTrace(selTrack: SpacetimeEntityTrack | null, state: Spacetime3DState): void {
    if (!this.traceLine || !this.traceMat || !this.activeStageHalo || !this.activeStageHaloMat) return;
    if (!selTrack || !selTrack.stages.length) {
      this.traceLine.visible = false;
      this.activeStageHalo.visible = false;
      this.lastSelectedTraceEntity = null;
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
        this.traceLine.visible = true;
      } else {
        this.traceLine.visible = false;
      }
    }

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

  /** Fast screen-space proximity pick across events, persons, and orgs (strictly skips clipped/deduplicated nodes). */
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

    // 1. Events (skip out-of-range events in axial mode so zero ghost picks!)
    for (let i = 0; i < this.model.events.length; i++) {
      const ev = this.model.events[i];
      if (axialClipActive && Math.abs(ev.u - state.sliceU) > clipLimit) continue;
      const fs = eventFocusScore(ev.u, state.sliceU, state.windowHalfSpan);
      const bias = (1 - fs) * 6;
      consider(this.eventPos[i * 3], this.eventPos[i * 3 + 1], this.eventPos[i * 3 + 2], bias, () => ({
        kind: 'event',
        id: ev.id,
        title: ev.title,
        subtitle: ev.when,
        u: ev.u,
        tick: ev.tick,
        stageIdx: 0,
        eventIdx: i,
      }));
    }

    // 2. Persons (strictly synced with renderedPersonIdx & axial clipping!)
    for (let i = 0; i < this.personMetas.length; i++) {
      if (!this.renderedPersonIdx.has(i)) continue;
      const m = this.personMetas[i];
      const isSel = state.selectedEntityId === m.entityId;
      if (axialClipActive && !isSel && Math.abs(m.u - state.sliceU) > clipLimit) continue;
      const fs = eventFocusScore(m.u, state.sliceU, state.windowHalfSpan);
      if (!isSel && fs < 0.20) continue;
      const bias = isSel ? -2.5 : (1 - fs) * 5;
      consider(m.x, m.y, m.z, bias, () => ({
        kind: 'person',
        id: m.entityId,
        title: m.name,
        subtitle: `角色 · ${m.when}`,
        u: m.u,
        tick: m.tick,
        stageIdx: m.stageIdx,
        entityIdx: m.entityIdx,
      }));
    }

    // 3. Organizations (strictly synced with renderedOrgIdx & axial clipping!)
    for (let i = 0; i < this.orgMetas.length; i++) {
      if (!this.renderedOrgIdx.has(i)) continue;
      const m = this.orgMetas[i];
      const isSel = state.selectedEntityId === m.entityId;
      if (axialClipActive && !isSel && Math.abs(m.u - state.sliceU) > clipLimit) continue;
      const fs = eventFocusScore(m.u, state.sliceU, state.windowHalfSpan);
      if (!isSel && fs < 0.20) continue;
      const bias = isSel ? -2.5 : (1 - fs) * 4.5;
      consider(m.x, m.y, m.z, bias, () => ({
        kind: 'organization',
        id: m.entityId,
        title: m.name,
        subtitle: `组织 · 规模 ${Math.round(m.scaleWeight)} · ${m.when}`,
        u: m.u,
        tick: m.tick,
        stageIdx: m.stageIdx,
        entityIdx: m.entityIdx,
      }));
    }

    return best;
  }

  /** Expose projected active-entity points for HUD labeling without copying arrays. */
  getSelectedEntityPrimaryPos(state: Spacetime3DState, out: Vector3): { name: string; colorHex: string; when: string } | null {
    if (!state.selectedEntityId) return null;
    const ent = this.model.entities.find((e) => e.entityId === state.selectedEntityId);
    if (!ent || !ent.stages.length) return null;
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

  getEndCapPositions(startOut: Vector3, endOut: Vector3): void {
    const conduit = this.primaryConduit();
    const s = spinePointAt(0, conduit);
    const e = spinePointAt(1, conduit);
    startOut.set(s.x, s.y, s.z);
    endOut.set(e.x, e.y, e.z);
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
    this.conduitMaterials.length = 0;
    this.root.clear();
  }
}
