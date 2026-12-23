// Lazy-loaded Three.js 3D Spacetime Conduit Renderer entry point (dist/spacetime-3d.mjs).
// Strictly isolated from dist/index.js: only loaded when the user clicks "3D 时空" in Worldline.
import {
  AmbientLight,
  Color,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from 'three';
import {
  activeConduitAtU,
  conduitLengthScaleForCount,
  nearestEventInActiveConduit,
  uToTick,
} from '../core/ui/spacetime-model';
import type {
  Spacetime3DCallbacks,
  Spacetime3DController,
  Spacetime3DState,
  Spacetime3DStats,
  SpacetimeCameraSnapshot,
  SpacetimeCanvasTheme,
  SpacetimeSceneModel,
} from '../core/ui/spacetime-contract';
import { SpacetimeCameraController } from './camera';
import { ST3D_DETERMINISTIC_RIPPLE_TIME, SpacetimeSceneObjects, type PickedTarget } from './geometry';
import { SpacetimeHudOverlay } from './hud';

const DEEP_BG = 0x060b19;
const DAYLIGHT_BG = 0xf0f6fc;

export function isWebGLSupported(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_lose_context');
    if (ext) ext.loseContext();
    return true;
  } catch {
    return false;
  }
}

export function mountSpacetime3D(
  container: HTMLElement,
  initialModel: SpacetimeSceneModel,
  initialState: Spacetime3DState,
  callbacks: Spacetime3DCallbacks,
): Spacetime3DController {
  let model = initialModel;
  let state: Spacetime3DState = { ...initialState };
  let destroyed = false;
  let contextLost = false;
  let rafId = 0;
  let renderCount = 0;
  let lastFrameMs = 0;
  let smoothedFps = 60;
  let lastTickTs = performance.now();
  let startTs = lastTickTs;
  let dirty = true;
  let lastHoverKey = '';
  let width = Math.max(160, container.clientWidth || 640);
  let height = Math.max(160, container.clientHeight || 420);

  // Renderer & Scene
  const renderer = new WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  const isCoarsePointer = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
  renderer.setPixelRatio(Math.min(isCoarsePointer ? 1.5 : 2, window.devicePixelRatio || 1));
  renderer.setSize(width, height, false);
  renderer.domElement.className = 'st3d-gl-canvas';
  renderer.domElement.tabIndex = 0;
  renderer.domElement.setAttribute('role', 'application');
  renderer.domElement.setAttribute('aria-label', '3D 时空流管视图');
  container.appendChild(renderer.domElement);

  const scene = new Scene();
  let lengthScale = conduitLengthScaleForCount(model.events.length);

  // Zero-shadow tri-point lighting for genuine 3D spherical & faceted crystal depth (0 extra draw calls!)
  const ambientLight = new AmbientLight(0xffffff, 0.34);
  const hemiLight = new HemisphereLight(0xd8ecff, 0x162442, 0.62);
  const keyLight = new DirectionalLight(0xfff5e4, 1.55);
  keyLight.position.set(18, 28, 22);
  const rimLight = new DirectionalLight(0x7dd3fc, 0.85);
  rimLight.position.set(-22, -10, -18);
  scene.add(ambientLight, hemiLight, keyLight, rimLight);

  const applySceneBackdrop = (theme: SpacetimeCanvasTheme) => {
    const isLight = theme === 'daylight';
    const hex = isLight ? DAYLIGHT_BG : DEEP_BG;
    scene.background = new Color(hex);
    const baseFog = isLight ? 0.015 : 0.017;
    const fogDensity = baseFog / Math.pow(lengthScale, 0.92);
    scene.fog = new FogExp2(hex, fogDensity);
    ambientLight.intensity = isLight ? 0.56 : 0.34;
    hemiLight.intensity = isLight ? 0.88 : 0.62;
    hemiLight.groundColor.set(isLight ? 0x94a3b8 : 0x162442);
    keyLight.intensity = isLight ? 1.45 : 1.55;
    rimLight.intensity = isLight ? 0.62 : 0.85;
  };
  applySceneBackdrop(state.canvasTheme);

  const camera = new PerspectiveCamera(42, width / height, 0.04, Math.max(1200, lengthScale * 180));

  let objects = new SpacetimeSceneObjects(model, state.canvasTheme);
  let lastAppliedAxialBlend = 0;
  scene.add(objects.root);
  objects.applyVisualState(state, 0, ST3D_DETERMINISTIC_RIPPLE_TIME);

  const hud = new SpacetimeHudOverlay(container);
  hud.resize(width, height);

  const activeConduit = () => {
    let focusId = state.focusedConduitId;
    const explicitFocused = focusId ? model.conduits.find((c) => c.id === focusId) : undefined;
    if (!explicitFocused || (explicitFocused.kind !== 'ghost' && explicitFocused.kind !== 'trial')) {
      const wf = state.worldFilter;
      if (wf && wf !== 'all' && wf !== 'cross') {
        focusId = model.conduits.find((c) => c.id === wf || c.worldKey === wf)?.id ?? state.focusedConduitId;
      }
    }
    return (
      activeConduitAtU(model, state.sliceU, focusId)
      ?? model.conduits.find((c) => c.id === focusId)
      ?? model.conduits[0]
      ?? null
    );
  };

  const pickAtScreen = (px: number, py: number, rectW: number, rectH: number, curAxial: number): PickedTarget | null => {
    const hudHit = hud.pickAt(px, py);
    if (hudHit) {
      return {
        kind: hudHit.kind,
        id: hudHit.id,
        title: hudHit.title,
        subtitle: hudHit.subtitle,
        u: hudHit.u,
        tick: hudHit.tick,
        stageIdx: 0,
        conduitId: hudHit.conduitId,
      };
    }
    return objects.pickAt(px, py, rectW, rectH, camera, state, curAxial);
  };

  const camCtrl = new SpacetimeCameraController(camera, renderer.domElement, {
    onUserInteract: () => {
      dirty = true;
    },
    onStatus: (zoom, modeLabel, axial) => {
      callbacks.onCameraStatus?.(zoom, modeLabel, axial);
    },
    onPointerMove: (clientX, clientY, dragging) => {
      if (dragging || contextLost || destroyed) {
        if (lastHoverKey) {
          lastHoverKey = '';
          callbacks.onHoverChange?.(null);
        }
        return;
      }
      const rect = renderer.domElement.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      const hit: PickedTarget | null = pickAtScreen(px, py, rect.width || width, rect.height || height, camCtrl.getAxialBlend());
      const nextKey = hit ? `${hit.kind}:${hit.id}:${hit.stageIdx}` : '';
      renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
      if (nextKey !== lastHoverKey) {
        lastHoverKey = nextKey;
        objects.setHoverTarget(hit ? { kind: hit.kind, id: hit.id, stageIdx: hit.stageIdx } : null);
        lastAppliedAxialBlend = camCtrl.getAxialBlend();
        objects.applyVisualState(state, lastAppliedAxialBlend);
        dirty = true;
        callbacks.onHoverChange?.(
          hit
            ? {
                kind: hit.kind,
                id: hit.id,
                title: hit.title,
                subtitle: hit.subtitle,
                x: px,
                y: py,
              }
            : null,
        );
      } else if (hit) {
        callbacks.onHoverChange?.({
          kind: hit.kind,
          id: hit.id,
          title: hit.title,
          subtitle: hit.subtitle,
          x: px,
          y: py,
        });
      }
    },
    onPointerLeave: () => {
      if (lastHoverKey) {
        lastHoverKey = '';
        objects.setHoverTarget(null);
        lastAppliedAxialBlend = camCtrl.getAxialBlend();
        objects.applyVisualState(state, lastAppliedAxialBlend);
        dirty = true;
        callbacks.onHoverChange?.(null);
      }
    },
    onClick: (clientX, clientY) => {
      if (contextLost || destroyed) return;
      const rect = renderer.domElement.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      const curAxial = camCtrl.getAxialBlend();
      const hit = pickAtScreen(px, py, rect.width || width, rect.height || height, curAxial);
      if (!hit) {
        if (state.selectedEntityId || state.selectedEventId || state.selectedTrialStubId) {
          const hadTrialStub = Boolean(state.selectedTrialStubId);
          state = { ...state, selectedEntityId: null, selectedEventId: null, selectedTrialStubId: null };
          lastAppliedAxialBlend = curAxial;
          objects.applyVisualState(state, curAxial);
          dirty = true;
          if (hadTrialStub) callbacks.onSelectTrialStub?.(null);
          callbacks.onSelectEntity(null, 0, state.sliceU, uToTick(model, state.sliceU));
        }
        return;
      }
      if (hit.kind === 'loop_anchor') {
        const nextExpanded = !objects.isTrialStubsExpanded(state);
        state = {
          ...state,
          trialStubsExpanded: nextExpanded,
          ...(nextExpanded ? {} : { selectedTrialStubId: null }),
        };
        lastAppliedAxialBlend = curAxial;
        objects.applyVisualState(state, curAxial);
        dirty = true;
        callbacks.onToggleTrialStubsExpanded?.();
        return;
      }
      if (hit.kind === 'trial_stub') {
        state = {
          ...state,
          selectedTrialStubId: hit.id,
          trialStubsExpanded: true,
        };
        lastAppliedAxialBlend = curAxial;
        objects.applyVisualState(state, curAxial);
        dirty = true;
        callbacks.onSelectTrialStub?.(hit.id);
        return;
      }
      if (hit.kind === 'conduit') {
        const switchedConduit = hit.id !== state.focusedConduitId;
        state = {
          ...state,
          focusedConduitId: hit.id,
          selectedTrialStubId: null,
        };
        lastAppliedAxialBlend = curAxial;
        objects.applyVisualState(state, curAxial);
        if (switchedConduit) {
          camCtrl.focusConduit(state.sliceU, activeConduit(), false);
        }
        dirty = true;
        callbacks.onFocusConduit?.(hit.id);
        return;
      }
      if (hit.kind === 'event') {
        const allowConduitSwitch = (model.isMultiWorld || model.conduits.length > 1) && Boolean(hit.conduitId);
        const nextConduitId = allowConduitSwitch && hit.conduitId ? hit.conduitId : state.focusedConduitId;
        const switchedConduit = nextConduitId !== state.focusedConduitId;
        const hadTrialStub = Boolean(state.selectedTrialStubId);
        state = {
          ...state,
          sliceU: hit.u,
          selectedEventId: hit.id,
          selectedTrialStubId: null,
          focusedConduitId: nextConduitId,
        };
        lastAppliedAxialBlend = curAxial;
        objects.applyVisualState(state, curAxial);
        if (switchedConduit) {
          camCtrl.focusConduit(state.sliceU, activeConduit(), false);
        }
        dirty = true;
        if (hadTrialStub) callbacks.onSelectTrialStub?.(null);
        callbacks.onSelectEvent(hit.id, hit.u, hit.tick);
      } else {
        const allowConduitSwitch = (model.isMultiWorld || model.conduits.length > 1) && Boolean(hit.conduitId);
        const nextConduitId = allowConduitSwitch && hit.conduitId ? hit.conduitId : state.focusedConduitId;
        const switchedConduit = nextConduitId !== state.focusedConduitId;
        const hadTrialStub = Boolean(state.selectedTrialStubId);
        state = {
          ...state,
          sliceU: hit.u,
          selectedEntityId: hit.id,
          selectedStageIdx: hit.stageIdx,
          selectedTrialStubId: null,
          focusedConduitId: nextConduitId,
        };
        lastAppliedAxialBlend = curAxial;
        objects.applyVisualState(state, curAxial);
        if (switchedConduit) {
          camCtrl.focusConduit(state.sliceU, activeConduit(), false);
        }
        dirty = true;
        if (hadTrialStub) callbacks.onSelectTrialStub?.(null);
        callbacks.onSelectEntity(hit.id, hit.stageIdx, hit.u, hit.tick);
      }
    },
  });

  camCtrl.setOptions({ autoAxisAlign: state.autoAxisAlign, followSlice: state.followSlice });
  camCtrl.setConduitLengthScale(lengthScale);
  camCtrl.resetCamera(state.sliceU, activeConduit(), true);

  // WebGL context loss / restoration hooks
  const onContextLost = (ev: Event) => {
    ev.preventDefault();
    contextLost = true;
    callbacks.onContextLost?.('webglcontextlost');
  };
  const onContextRestored = () => {
    contextLost = false;
    dirty = true;
  };
  renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
  renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

  const resize = () => {
    if (destroyed) return;
    const nextW = Math.max(160, container.clientWidth || width);
    const nextH = Math.max(160, container.clientHeight || height);
    if (nextW === width && nextH === height) return;
    width = nextW;
    height = nextH;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    hud.resize(width, height);
    dirty = true;
  };

  let ro: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => resize());
    ro.observe(container);
  }

  const hasActiveRipples = () => Boolean(
    model.isMultiWorld
    && model.conduits.length > 1
    && model.rippleArcs?.length
    && state.showRipples !== false
    && objects.hasActiveRipples(state),
  );

  const hasActiveTemporal = () => objects.hasActiveTemporalAnims(state);

  const renderFrame = (nowTs: number, force = false, fixedRippleTimeSec?: number) => {
    if (destroyed || contextLost) return;
    const dtSec = Math.min(0.05, Math.max(0.001, (nowTs - lastTickTs) / 1000));
    lastTickTs = nowTs;
    const elapsedSec = (nowTs - startTs) / 1000;
    const ripplesAnimating = hasActiveRipples();
    const temporalAnimating = hasActiveTemporal();
    const rippleTimeSec = fixedRippleTimeSec !== undefined
      ? fixedRippleTimeSec
      : (ST3D_DETERMINISTIC_RIPPLE_TIME + elapsedSec);

    // Auto-play smooth advancement along time axis (scales gracefully with long stretched conduits)
    if (state.playing) {
      const playSpeed = Math.max(0.004, Math.min(0.055, 0.055 / Math.pow(lengthScale, 0.78)));
      let nextU = state.sliceU + dtSec * playSpeed;
      if (nextU > 0.995) nextU = 0.015;
      state.sliceU = nextU;
      lastAppliedAxialBlend = camCtrl.getAxialBlend();
      objects.applyVisualState(state, lastAppliedAxialBlend, rippleTimeSec);
      const near = nearestEventInActiveConduit(model, nextU, state.focusedConduitId, state.worldFilter);
      callbacks.onSliceChange(nextU, uToTick(model, nextU), near?.id ?? null);
      dirty = true;
    }

    const camMoved = camCtrl.update(dtSec, state.sliceU, activeConduit());
    const curAxialBlend = camCtrl.getAxialBlend();
    if (Math.abs(curAxialBlend - lastAppliedAxialBlend) > 0.002) {
      lastAppliedAxialBlend = curAxialBlend;
      objects.applyVisualState(state, curAxialBlend, rippleTimeSec);
      dirty = true;
    }
    const shouldRender = force || dirty || camMoved || state.playing || ripplesAnimating || temporalAnimating;
    if (shouldRender) {
      objects.updateFlow(elapsedSec, curAxialBlend, rippleTimeSec);
      objects.updateTemporalFlow(
        fixedRippleTimeSec !== undefined ? fixedRippleTimeSec : elapsedSec,
        curAxialBlend,
        state,
        fixedRippleTimeSec !== undefined,
      );
      const t0 = performance.now();
      renderer.render(scene, camera);
      hud.render(camera, model, objects, state, curAxialBlend);
      lastFrameMs = performance.now() - t0;
      renderCount++;
      dirty = false;
      const instFps = 1000 / Math.max(1, dtSec * 1000);
      smoothedFps = smoothedFps * 0.85 + Math.min(120, instFps) * 0.15;
    }
  };

  const stopLoop = () => {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };
  const loop = (nowTs: number) => {
    if (destroyed || (typeof document !== 'undefined' && document.hidden)) {
      rafId = 0;
      return;
    }
    renderFrame(nowTs, false);
    rafId = window.requestAnimationFrame(loop);
  };
  const startLoop = () => {
    if (destroyed || rafId || (typeof document !== 'undefined' && document.hidden)) return;
    lastTickTs = performance.now();
    rafId = window.requestAnimationFrame(loop);
  };
  const onVisibilityChange = () => {
    if (destroyed) return;
    if (typeof document !== 'undefined' && document.hidden) {
      stopLoop();
    } else {
      dirty = true;
      startLoop();
    }
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  // Paint initial frame synchronously with a crisp deterministic ripple phase so first frame is never blank
  renderFrame(performance.now(), true, ST3D_DETERMINISTIC_RIPPLE_TIME);
  startLoop();

  return {
    updateModel(nextModel: SpacetimeSceneModel): void {
      if (destroyed) return;
      model = nextModel;
      if (!model.conduits.some((c) => c.id === state.focusedConduitId)) {
        state = { ...state, focusedConduitId: model.conduits[0]?.id ?? 'main' };
      }
      if (state.selectedTrialStubId && !model.trialStubs?.some((s) => s.id === state.selectedTrialStubId)) {
        state = { ...state, selectedTrialStubId: null };
      }
      lengthScale = conduitLengthScaleForCount(model.events.length);
      camera.far = Math.max(1200, lengthScale * 180);
      camera.updateProjectionMatrix();
      applySceneBackdrop(state.canvasTheme);
      camCtrl.setConduitLengthScale(lengthScale);
      scene.remove(objects.root);
      objects.dispose();
      objects = new SpacetimeSceneObjects(model, state.canvasTheme);
      scene.add(objects.root);
      lastAppliedAxialBlend = camCtrl.getAxialBlend();
      objects.applyVisualState(state, lastAppliedAxialBlend, ST3D_DETERMINISTIC_RIPPLE_TIME);
      objects.updateTemporalFlow(ST3D_DETERMINISTIC_RIPPLE_TIME, lastAppliedAxialBlend, state, true);
      camCtrl.focusSlice(state.sliceU, activeConduit(), false);
      dirty = true;
    },

    updateState(patch: Partial<Spacetime3DState>): void {
      if (destroyed) return;
      const prevFocusedConduitId = state.focusedConduitId;
      const prevWorldFilter = state.worldFilter;
      const prevSliceU = state.sliceU;
      const themeChanged = patch.canvasTheme !== undefined && patch.canvasTheme !== state.canvasTheme;
      state = {
        ...state,
        ...patch,
        ...(patch.spoilers !== undefined ? { spoilers: patch.spoilers } : {}),
        ...(patch.trialStubsExpanded !== undefined ? { trialStubsExpanded: patch.trialStubsExpanded } : {}),
        ...(patch.selectedTrialStubId !== undefined ? { selectedTrialStubId: patch.selectedTrialStubId } : {}),
      };
      if (themeChanged) {
        applySceneBackdrop(state.canvasTheme);
        objects.applyTheme(state.canvasTheme);
      }
      camCtrl.setOptions({ autoAxisAlign: state.autoAxisAlign, followSlice: state.followSlice });
      lastAppliedAxialBlend = camCtrl.getAxialBlend();
      objects.applyVisualState(state, lastAppliedAxialBlend);
      const conduitChanged = state.focusedConduitId !== prevFocusedConduitId;
      const filterChanged = state.worldFilter !== prevWorldFilter;
      if (conduitChanged || filterChanged) {
        camCtrl.focusConduit(state.sliceU, activeConduit(), false);
      } else if (patch.sliceU !== undefined && Math.abs(state.sliceU - prevSliceU) > 1e-5 && state.followSlice) {
        camCtrl.focusSlice(state.sliceU, activeConduit(), false);
      }
      dirty = true;
    },

    toggleAxialView(): boolean {
      const on = camCtrl.toggleAxialView();
      dirty = true;
      return on;
    },

    resetCamera(): void {
      camCtrl.resetCamera(state.sliceU, activeConduit(), false);
      dirty = true;
    },

    focusSliceU(u: number, immediate = false): void {
      state.sliceU = Math.max(0, Math.min(1, u));
      lastAppliedAxialBlend = camCtrl.getAxialBlend();
      objects.applyVisualState(state, lastAppliedAxialBlend);
      camCtrl.focusSlice(state.sliceU, activeConduit(), immediate);
      dirty = true;
    },

    getCameraSnapshot(): SpacetimeCameraSnapshot {
      return camCtrl.getSnapshot();
    },

    restoreCameraSnapshot(snap: SpacetimeCameraSnapshot): void {
      if (destroyed) return;
      camCtrl.restoreSnapshot(snap, state.sliceU, activeConduit());
      lastAppliedAxialBlend = camCtrl.getAxialBlend();
      objects.applyVisualState(state, lastAppliedAxialBlend);
      dirty = true;
    },

    resize,

    renderNow(): void {
      const curAxial = camCtrl.getAxialBlend();
      lastAppliedAxialBlend = curAxial;
      objects.applyVisualState(state, curAxial, ST3D_DETERMINISTIC_RIPPLE_TIME);
      renderFrame(performance.now(), true, ST3D_DETERMINISTIC_RIPPLE_TIME);
    },

    getStats(): Spacetime3DStats {
      const counts = objects.getCounts();
      return {
        drawCalls: renderer.info.render.calls,
        fps: Math.round(smoothedFps * 10) / 10,
        lastFrameMs: Math.round(lastFrameMs * 100) / 100,
        renderCount,
        eventCount: counts.eventCount,
        entityInstanceCount: counts.entityInstanceCount,
        edgeCount: counts.edgeCount,
        webglAvailable: true,
        contextLost,
        axialBlend: counts.axialBlend,
        visibleEventCount: counts.visibleEventCount,
        clippedOutEventCount: counts.clippedOutEventCount,
        renderedPersonCount: counts.renderedPersonCount,
        renderedOrgCount: counts.renderedOrgCount,
        hudBoxes: hud.getPlacedBoxes(),
        hudLabels: hud.getPlacedLabels(),
      };
    },

    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      stopLoop();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      if (ro) {
        ro.disconnect();
        ro = null;
      }
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost, false);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored, false);
      camCtrl.destroy();
      hud.destroy();
      scene.remove(objects.root);
      objects.dispose();
      renderer.dispose();
      try {
        renderer.forceContextLoss();
      } catch {
        // ignore if context already lost
      }
      renderer.domElement.remove();
    },
  };
}
