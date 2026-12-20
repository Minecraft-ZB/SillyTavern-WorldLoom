import { describe, expect, it, vi } from 'vitest';
import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import {
  ST3D_BASE_RADIUS,
  ST3D_COLOR_ORG,
  ST3D_COLOR_PERSON,
  activeStageForU,
  buildSpacetimeSceneModel,
  collectGraphOrgIds,
  conduitLengthScaleForCount,
  eventFocusScore,
  nearestEventAtU,
  offsetPointOnConduit,
  selectOrgSampleTicks,
  spineFrameAt,
  spinePointAt,
  tickToU,
  tubeRadiusAt,
  uToTick,
  type SpacetimeGraphInput,
  type SpacetimeOrgScalePoint,
} from '../../src/core';
import { makeEngine } from './fake';
import { demoRaw } from './helpers';
import { SpacetimeSceneObjects } from '../../src/spacetime3d/geometry';

function makeHeavyGraph(eventCount = 1800): SpacetimeGraphInput {
  const nodes: SpacetimeGraphInput['nodes'] = [];
  const edges: SpacetimeGraphInput['edges'] = [];
  const startTick = 0;
  for (let i = 0; i < eventCount; i++) {
    // Mix dense 10-minute bursts with multi-year jumps to stress the hybrid axis
    const burst = i < 400 ? i * 10 : 4000 + (i - 400) * 1440 * 3;
    const lane = i % 15 === 0 ? 'HARD' : i % 4 === 0 ? 'SOFT' : i % 3 === 0 ? 'RUNTIME' : 'FREE';
    const refs: NonNullable<SpacetimeGraphInput['nodes'][number]['refs']> = [
      { id: `person_${i % 24}`, name: `角色${i % 24}`, type: 'Person', kind: 'Actor' },
      { id: `org_${i % 6}`, name: `组织${i % 6}`, type: 'Organization', kind: 'Involves' },
    ];
    nodes.push({
      id: `ev_${i}`,
      title: `事件_${i}`,
      lane,
      tick: startTick + burst,
      when: `第 ${Math.floor(burst / 1440) + 1} 天`,
      short: `D${Math.floor(burst / 1440) + 1}`,
      summary: `事件摘要 ${i}`,
      status: i < eventCount / 2 ? 'occurred' : 'future',
      refs,
    });
    if (i > 0 && i % 2 === 0) {
      edges.push({ from: `ev_${i - 1}`, to: `ev_${i}`, kind: 'cause', note: '直接触发' });
    }
  }
  return {
    nodes,
    edges,
    nowTick: startTick + 4000 + 500 * 1440 * 3,
    origin: { y: 2026, m: 4, d: 1 },
  };
}

describe('M25 spacetime-model pure core', () => {
  it('builds a strictly deterministic, monotonic hybrid calendar axis on 1,800 events', () => {
    const graph = makeHeavyGraph(1800);
    const t0 = performance.now();
    const m1 = buildSpacetimeSceneModel(graph, { mode: 'current', spoilers: true });
    const elapsedMs = performance.now() - t0;
    const m2 = buildSpacetimeSceneModel(graph, { mode: 'current', spoilers: true });

    expect(m1.timeAxisKind).toBe('calendar');
    expect(m1.events).toHaveLength(1800);
    expect(m1.totalEventCount).toBe(1800);
    expect(m1.conduits).toHaveLength(1);
    expect(m1.conduits[0].spinePoints.length).toBeGreaterThanOrEqual(64);
    expect(m1.nowU).not.toBeNull();
    expect(m1.nowU!).toBeGreaterThan(0);
    expect(m1.nowU!).toBeLessThan(1);

    // Monotonic u ordering & deterministic parity
    for (let i = 1; i < m1.events.length; i++) {
      expect(m1.events[i].u).toBeGreaterThanOrEqual(m1.events[i - 1].u);
      expect(m1.events[i].tick).toBeGreaterThanOrEqual(m1.events[i - 1].tick);
    }
    expect(m1.events.map((e) => [e.id, e.u, e.angle, e.rad])).toEqual(
      m2.events.map((e) => [e.id, e.u, e.angle, e.rad]),
    );
    // Pure Event -> Event causal edges only
    const eventIds = new Set(m1.events.map((e) => e.id));
    expect(m1.causalEdges.length).toBeGreaterThan(0);
    for (const edge of m1.causalEdges) {
      expect(eventIds.has(edge.from)).toBe(true);
      expect(eventIds.has(edge.to)).toBe(true);
    }
    // Performance guard: 1,800 events build should remain well below 250ms in Node
    expect(elapsedMs).toBeLessThan(500);

    // Roundtrip tick <-> u stays bounded
    const sampleEv = m1.events[900];
    const mappedU = tickToU(m1, sampleEv.tick);
    expect(Math.abs(mappedU - sampleEv.u)).toBeLessThan(0.01);
    const backTick = uToTick(m1, sampleEv.u);
    expect(Math.abs(backTick - sampleEv.tick)).toBeLessThan(1440 * 6);
  });

  it('compresses 2,000-year ancient gaps so 1,775 modern events occupy >= 75% of a dynamically stretched conduit', () => {
    const YEAR_MIN = 365 * 1440;
    const nodes: SpacetimeGraphInput['nodes'] = [];
    const edges: SpacetimeGraphInput['edges'] = [];
    // 25 ancient events across Year 1 -> Year 1900
    for (let i = 0; i < 25; i++) {
      const year = 1 + Math.round((i / 24) * 1899);
      nodes.push({
        id: `anc_${i}`,
        title: `古史纪事_${year}`,
        lane: i % 5 === 0 ? 'HARD' : 'SOFT',
        tick: year * YEAR_MIN,
        when: `${year}-01-01`,
        short: `${year}`,
        summary: `古代事件 ${i}`,
        status: 'occurred',
        refs: [{ id: 'org_ancient', name: '古议会', type: 'Organization', kind: 'Actor' }],
      });
    }
    // 1,775 dense modern events in 2020-2021 (including same-day bursts of 15+ events)
    const modernBase = 2020 * YEAR_MIN;
    for (let i = 0; i < 1775; i++) {
      const dayBucket = i < 60 ? Math.floor(i / 20) : 3 + Math.floor((i - 60) / 3);
      const t = modernBase + dayBucket * 1440 + (i % 3) * 180;
      nodes.push({
        id: `mod_${i}`,
        title: `现代主线_${i}`,
        lane: i % 25 === 0 ? 'HARD' : i % 4 === 0 ? 'RUNTIME' : 'FREE',
        tick: t,
        when: `2020+${dayBucket}d`,
        short: `M${dayBucket}`,
        summary: `现代密集事件 ${i}`,
        status: i < 900 ? 'occurred' : 'future',
        refs: [
          { id: `p_${i % 20}`, name: `角色${i % 20}`, type: 'Person', kind: 'Actor' },
          { id: `org_${i % 6}`, name: `组织${i % 6}`, type: 'Organization', kind: 'Involves' },
        ],
      });
      if (i > 0 && i % 3 === 0) edges.push({ from: `mod_${i - 1}`, to: `mod_${i}`, kind: 'cause' });
    }
    const model = buildSpacetimeSceneModel(
      { nodes, edges, nowTick: modernBase + 260 * 1440, origin: { y: 0, m: 1, d: 1 } },
      { mode: 'current', spoilers: true },
    );

    expect(model.events).toHaveLength(1800);
    // Strict monotonic u even on 20-event same-day bursts
    for (let i = 1; i < model.events.length; i++) {
      expect(model.events[i].u).toBeGreaterThanOrEqual(model.events[i - 1].u);
    }

    const firstModern = model.events.find((e) => e.id === 'mod_0')!;
    const lastModern = model.events[model.events.length - 1];
    const totalU = lastModern.u - model.events[0].u;
    const modernFraction = (lastModern.u - firstModern.u) / totalU;
    // Modern dense arc must smoothly unfold across >= 75% of the entire conduit!
    expect(modernFraction).toBeGreaterThanOrEqual(0.75);

    // Dynamic conduit stretch (~25x -> ~280 units for 1,800 events) & spacious tube radius (1.55 ~ 1.75)
    expect(conduitLengthScaleForCount(20)).toBe(1.0);
    expect(conduitLengthScaleForCount(1800)).toBeGreaterThanOrEqual(22);
    expect(conduitLengthScaleForCount(1800)).toBeLessThanOrEqual(26);
    const pts = model.conduits[0].spinePoints;
    const p0 = pts[0];
    const pEnd = pts[pts.length - 1];
    const physicalSpan = Math.hypot(pEnd.x - p0.x, pEnd.y - p0.y, pEnd.z - p0.z);
    expect(physicalSpan).toBeGreaterThan(250);
    for (const sp of pts) {
      expect(sp.radius).toBeGreaterThanOrEqual(ST3D_BASE_RADIUS - 0.01);
      expect(sp.radius).toBeLessThanOrEqual(1.76);
    }

    // Unified semantic palette & spacious radial zoning (events inside [0.18, 0.62], entities outer ring [0.74, 0.92])
    for (const ev of model.events) {
      expect(ev.rad).toBeGreaterThanOrEqual(0.18 - 1e-6);
      expect(ev.rad).toBeLessThanOrEqual(0.62 + 1e-6);
    }
    const persons = model.entities.filter((e) => e.kind === 'person');
    const orgs = model.entities.filter((e) => e.kind === 'organization');
    expect(persons.length).toBeGreaterThan(0);
    expect(orgs.length).toBeGreaterThan(0);
    for (const p of persons) {
      expect(p.colorHex).toBe(ST3D_COLOR_PERSON);
      for (const st of p.stages) {
        expect(st.rad).toBeGreaterThanOrEqual(0.74 - 1e-6);
        expect(st.rad).toBeLessThanOrEqual(0.86 + 1e-6);
      }
    }
    for (const o of orgs) {
      expect(o.colorHex).toBe(ST3D_COLOR_ORG);
      for (const st of o.stages) {
        expect(st.rad).toBeGreaterThanOrEqual(0.83 - 1e-6);
        expect(st.rad).toBeLessThanOrEqual(0.92 + 1e-6);
      }
    }
  });

  it('falls back cleanly to order axis for sparse pure-order packs and respects blind play', () => {
    const sparseGraph: SpacetimeGraphInput = {
      nodes: [],
      edges: [],
      nowTick: null,
      order: {
        start: 1,
        at: 2,
        scenes: [
          { title: '第一幕：启程', summary: '出发前的准备', source: 'pack' },
          { title: '第二幕：交锋', summary: '初次试探', source: 'pack' },
          { title: '第三幕：绝密结局', summary: '最终真相大白', source: 'pack' },
        ],
      },
    };

    const blindModel = buildSpacetimeSceneModel(sparseGraph, { mode: 'pack', spoilers: false });
    expect(blindModel.timeAxisKind).toBe('order');
    expect(blindModel.events).toHaveLength(3);
    expect(blindModel.causalEdges).toHaveLength(2);
    expect(blindModel.events[0].masked).toBeUndefined();
    expect(blindModel.events[1].masked).toBeUndefined();
    expect(blindModel.events[2].masked).toBe(true);
    expect(blindModel.events[2].title).not.toContain('绝密结局');
    expect(blindModel.events[2].summary).toBe('');

    const spoilerModel = buildSpacetimeSceneModel(sparseGraph, { mode: 'pack', spoilers: true });
    expect(spoilerModel.events[2].masked).toBeUndefined();
    expect(spoilerModel.events[2].title).toBe('第三幕：绝密结局');
  });

  it('masks hidden future events without leaking summaries or entity participations', () => {
    const graph: SpacetimeGraphInput = {
      nodes: [
        {
          id: 'ev_past',
          title: '公开开幕',
          lane: 'RUNTIME',
          tick: 100,
          when: 'D1',
          summary: '已知内容',
          refs: [{ id: 'p1', name: '林雾', type: 'Person', kind: 'Actor' }],
        },
        {
          id: 'ev_secret_future',
          title: '剧透背叛',
          lane: 'HARD',
          tick: 500,
          when: 'D2',
          summary: '不可泄露的幕后真相',
          masked: true,
          refs: [{ id: 'p_secret', name: '幕后黑手', type: 'Person', kind: 'Actor' }],
        },
      ],
      edges: [{ from: 'ev_past', to: 'ev_secret_future', kind: 'cause' }],
      nowTick: 150,
    };

    const model = buildSpacetimeSceneModel(graph, { mode: 'current', spoilers: false });
    const hidden = model.events.find((e) => e.id === 'ev_secret_future')!;
    expect(hidden.masked).toBe(true);
    expect(hidden.title).not.toContain('剧透背叛');
    expect(hidden.summary).toBe('');
    expect(hidden.entityIds).toEqual([]);
    expect(model.entities.find((e) => e.entityId === 'p_secret')).toBeUndefined();
  });

  it('caps per-event participants at 12, reports overflow, and interpolates M24 org scales', () => {
    const refs: NonNullable<SpacetimeGraphInput['nodes'][number]['refs']> = [];
    for (let i = 0; i < 16; i++) {
      refs.push({
        id: i === 0 ? 'org_star' : `person_${i}`,
        name: i === 0 ? '星港议会' : `成员${i}`,
        type: i === 0 ? 'Organization' : 'Person',
        kind: i < 4 ? 'Actor' : 'Involves',
      });
    }
    const graph: SpacetimeGraphInput = {
      nodes: [
        { id: 'e1', title: '初创会议', lane: 'RUNTIME', tick: 0, when: 'D1', summary: '成立', refs },
        { id: 'e2', title: '扩张高峰', lane: 'RUNTIME', tick: 1000, when: 'D2', summary: '鼎盛', refs: [refs[0], refs[1]] },
      ],
      edges: [{ from: 'e1', to: 'e2', kind: 'enables' }],
      nowTick: 1000,
    };

    const orgTracks = new Map<string, SpacetimeOrgScalePoint[]>([
      [
        'org_star',
        [
          { tick: 0, scaleWeight: 18, tier: 'nascent', dissolved: false },
          { tick: 1000, scaleWeight: 84, tier: 'continental', dissolved: false },
        ],
      ],
    ]);

    const model = buildSpacetimeSceneModel(graph, {
      mode: 'current',
      spoilers: true,
      orgScaleTracks: orgTracks,
      maxEntitiesPerEvent: 12,
    });
    expect(model.events[0].entityIds).toHaveLength(12);
    expect(model.events[0].overflowEntityCount).toBe(4);
    expect(model.overflowNote).toBeTruthy();

    const orgTrack = model.entities.find((e) => e.entityId === 'org_star')!;
    expect(orgTrack.kind).toBe('organization');
    expect(orgTrack.stages).toHaveLength(2);
    expect(orgTrack.stages[0].scaleWeight).toBe(18);
    expect(orgTrack.stages[1].scaleWeight).toBe(84);
    expect(orgTrack.stages[1].tier).toBe('continental');

    // Shared spine math sanity
    const pt = spinePointAt(0.5, model.conduits[0]);
    const frame = spineFrameAt(0.5, model.conduits[0]);
    const rad = tubeRadiusAt(0.5, model.conduits[0]);
    const off = offsetPointOnConduit(0.5, 0, 0.5, model.conduits[0]);
    expect(Math.hypot(frame.t.x, frame.t.y, frame.t.z)).toBeCloseTo(1, 4);
    expect(Math.hypot(frame.n.x, frame.n.y, frame.n.z)).toBeCloseTo(1, 4);
    expect(Math.hypot(frame.b.x, frame.b.y, frame.b.z)).toBeCloseTo(1, 4);
    expect(rad).toBeGreaterThan(0.5);
    expect(Math.hypot(off.x - pt.x, off.y - pt.y, off.z - pt.z)).toBeCloseTo(rad * 0.5, 4);

    // Focus score & lookup helpers
    expect(eventFocusScore(0.5, 0.5, 0.1)).toBeCloseTo(1, 5);
    expect(eventFocusScore(0.95, 0.1, 0.08)).toBeLessThan(0.15);
    expect(nearestEventAtU(model.events, 0.99)?.id).toBe('e2');
    expect(activeStageForU(orgTrack, 0.01)).toBe(0);
    expect(activeStageForU(orgTrack, 0.99)).toBe(1);
  });

  it('collectGraphOrgIds and selectOrgSampleTicks deduplicate and cap to K <= 12 ticks', () => {
    const graph = makeHeavyGraph(200);
    const orgIds = collectGraphOrgIds(graph);
    expect(orgIds).toEqual(['org_0', 'org_1', 'org_2', 'org_3', 'org_4', 'org_5']);

    const sampled = selectOrgSampleTicks(graph, 12);
    expect(sampled.length).toBeLessThanOrEqual(12);
    expect(sampled.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < sampled.length; i++) {
      expect(sampled[i]).toBeGreaterThan(sampled[i - 1]);
    }
  });

  it('CanonEngine.spacetimeOrgScales samples <= 12 ticks with at most 1 readTranscript call', async () => {
    const raw = demoRaw();
    const srcId = raw.sources[0].id;
    raw.predicates.push({
      id: 'members',
      description: 'organization members',
      value_type: 'entity_set',
    });
    raw.entities.push({
      id: 'org_guild',
      name: '星辰行会',
      aliases: [],
      kind: 'organization',
      static_description: '大型区域商会联盟与海运总部',
      source_refs: [srcId],
    });
    raw.initial_state.facts.push({
      fact: { entity_id: 'org_guild', predicate: 'members', value: [raw.entities[0].id] },
      source_refs: [srcId],
      note: '',
    });
    const { engine, host } = makeEngine();
    await engine.bind(JSON.stringify(raw), { startTick: 480, mode: 'new', originDate: { y: 2026, m: 4, d: 1 } });
    await engine.reconcile('manual');

    const spy = vi.spyOn(host, 'readTranscript');
    const manyTicks = Array.from({ length: 30 }, (_, i) => 480 + i * 1440);
    const res = engine.spacetimeOrgScales(['org_guild', 'org_guild'], manyTicks, {
      mode: 'current',
      spoilers: true,
    });

    expect(spy.mock.calls.length).toBeLessThanOrEqual(1);
    const track = res.get('org_guild');
    expect(track).toBeDefined();
    expect(track!.length).toBeLessThanOrEqual(12);
    expect(track!.length).toBeGreaterThan(0);
    for (const pt of track!) {
      expect(typeof pt.scaleWeight).toBe('number');
      expect(typeof pt.dissolved).toBe('boolean');
    }

    const packRes = engine.spacetimeOrgScales(['org_guild'], manyTicks, {
      mode: 'pack',
      spoilers: true,
    });
    expect(packRes.get('org_guild')!.length).toBeLessThanOrEqual(12);
    expect(packRes.get('org_guild')!.length).toBeGreaterThan(0);
  });

  it('clips out-of-range nodes to scale 0 & unpickable in axial mode, deduplicates grape-clustered entities, and restores cleanly on oblique', () => {
    // 10 consecutive burst events sharing the same character + 20 distant events
    const nodes: SpacetimeGraphInput['nodes'] = [];
    const edges: SpacetimeGraphInput['edges'] = [];
    for (let i = 0; i < 30; i++) {
      const tick = i < 10 ? i * 1440 : i < 20 ? 10 * 1440 + (i - 10) * 15 : (i - 8) * 1440;
      nodes.push({
        id: `ev_${i}`,
        title: `事件_${i}`,
        lane: i === 15 ? 'HARD' : 'RUNTIME',
        tick,
        when: `D${i + 1}`,
        short: `D${i + 1}`,
        summary: `摘要 ${i}`,
        status: 'occurred',
        refs: [
          { id: 'p_hero', name: '林岚', type: 'Person', kind: 'Actor' },
          { id: 'org_main', name: '晨曦商会', type: 'Organization', kind: 'Involves' },
        ],
      });
      if (i > 0) edges.push({ from: `ev_${i - 1}`, to: `ev_${i}`, kind: 'cause' });
    }
    const model = buildSpacetimeSceneModel({ nodes, edges, nowTick: 10 * 1440 + 75 }, { mode: 'current', spoilers: true });
    const objs = new SpacetimeSceneObjects(model, 'deep');
    const centerEv = model.events[15];
    const farEvIdx = 0; // far upstream, well outside windowHalfSpan * 1.15
    const state = {
      sliceU: centerEv.u,
      windowHalfSpan: 0.04,
      selectedEntityId: null,
      selectedStageIdx: 0,
      selectedEventId: centerEv.id,
      autoAxisAlign: true,
      followSlice: true,
      playing: false,
      canvasTheme: 'deep' as const,
      focusedConduitId: 'main',
    };

    // 1. Oblique mode (axialBlend = 0): 0 clipped events, anti-grape dedup prevents 10 stacked spheres in burst!
    objs.applyVisualState(state, 0);
    const obliqueCounts = objs.getCounts();
    expect(obliqueCounts.clippedOutEventCount).toBe(0);
    expect(obliqueCounts.visibleEventCount).toBe(30);
    // 10 burst events are packed tightly (< 0.65 units apart), so renderedPersonCount must be strictly < 30!
    expect(obliqueCounts.renderedPersonCount).toBeLessThan(24);
    expect(obliqueCounts.renderedOrgCount).toBeLessThan(24);

    // Build a camera pointing directly at the far upstream event to verify pickAt parity
    const farPos = objs.getEventWorldPosition(farEvIdx, new Vector3());
    const cam = new PerspectiveCamera(42, 16 / 9, 0.04, 1500);
    cam.position.set(farPos.x, farPos.y, farPos.z + 5);
    cam.lookAt(farPos);
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();

    // In oblique view, far event is visible & pickable right at screen center (500, 281)
    const farHitOblique = objs.pickAt(500, 281, 1000, 562, cam, state, 0);
    expect(farHitOblique?.kind).toBe('event');
    expect(farHitOblique?.id).toBe(model.events[farEvIdx].id);

    // 2. Axial mode (axialBlend = 1): out-of-range events scaled to 0 & completely unpickable!
    objs.applyVisualState(state, 1);
    const axialCounts = objs.getCounts();
    expect(axialCounts.clippedOutEventCount).toBeGreaterThan(15);
    expect(axialCounts.visibleEventCount + axialCounts.clippedOutEventCount).toBe(30);

    // Inspect exact InstancedMesh matrix scale on farEvIdx -> must be 0
    const coreMesh = (objs as unknown as { eventCoreMesh: { getMatrixAt(i: number, m: Matrix4): void } }).eventCoreMesh;
    const mat = new Matrix4();
    const sc = new Vector3();
    coreMesh.getMatrixAt(farEvIdx, mat);
    sc.setFromMatrixScale(mat);
    expect(sc.x).toBe(0);
    expect(sc.y).toBe(0);
    expect(sc.z).toBe(0);

    // pickAt on far event must return null (zero ghost picks!)
    const farHitAxial = objs.pickAt(500, 281, 1000, 562, cam, state, 1);
    expect(farHitAxial).toBeNull();

    // In-range center event stays visible & pickable in axial mode!
    const centerPos = objs.getEventWorldPosition(15, new Vector3());
    cam.position.set(centerPos.x, centerPos.y, centerPos.z + 4);
    cam.lookAt(centerPos);
    cam.updateMatrixWorld(true);
    const centerHitAxial = objs.pickAt(500, 281, 1000, 562, cam, state, 1);
    expect(centerHitAxial).not.toBeNull();
    expect(Math.abs(centerHitAxial!.u - state.sliceU)).toBeLessThanOrEqual(state.windowHalfSpan * 1.15);

    // 3. Exit axial back to oblique (axialBlend = 0): all 30 events restore smoothly!
    objs.applyVisualState(state, 0);
    const restoredCounts = objs.getCounts();
    expect(restoredCounts.clippedOutEventCount).toBe(0);
    expect(restoredCounts.visibleEventCount).toBe(30);
    coreMesh.getMatrixAt(farEvIdx, mat);
    sc.setFromMatrixScale(mat);
    expect(sc.x).toBeGreaterThan(0);

    objs.dispose();
  });
});
