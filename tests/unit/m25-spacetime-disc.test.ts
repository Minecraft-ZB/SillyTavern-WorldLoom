import { describe, expect, it } from 'vitest';
import {
  buildSpacetimeSceneModel,
  computeDiscProjection,
  DISC_MAX_ENTITIES,
  DISC_MAX_EVENTS,
  type SpacetimeDiscState,
  type SpacetimeGraphInput,
  type SpacetimeOrgScalePoint,
} from '../../src/core';

function makeDenseSectionGraph(): SpacetimeGraphInput {
  const nodes: SpacetimeGraphInput['nodes'] = [];
  for (let i = 0; i < 36; i++) {
    const refs: NonNullable<SpacetimeGraphInput['nodes'][number]['refs']> = [];
    for (let j = 0; j < 22; j++) {
      refs.push({
        id: j % 5 === 0 ? `org_${j}` : `person_${j}`,
        name: j % 5 === 0 ? `组织${j}` : `角色${j}`,
        type: j % 5 === 0 ? 'Organization' : 'Person',
        kind: j < 3 ? 'Actor' : 'Involves',
      });
    }
    nodes.push({
      id: `ev_${i}`,
      title: `密集事件_${i}`,
      lane: i === 18 ? 'HARD' : 'SOFT',
      tick: i * 10,
      when: `D1 ${String(Math.floor((i * 10) / 60)).padStart(2, '0')}:${String((i * 10) % 60).padStart(2, '0')}`,
      summary: `内容 ${i}`,
      refs,
    });
  }
  return { nodes, edges: [], nowTick: 180 };
}

describe('M25 spacetime-disc 2D cross-section projection', () => {
  it('enforces Top-18 events and Top-16 entities caps with accurate overflow counts', () => {
    const graph = makeDenseSectionGraph();
    const model = buildSpacetimeSceneModel(graph, {
      mode: 'current',
      spoilers: true,
      maxEntitiesPerEvent: 22,
    });

    const state: SpacetimeDiscState = {
      sliceU: 0.5,
      windowHalfSpan: 0.25,
      selectedEntityId: null,
      focusedConduitId: 'main',
      canvasTheme: 'deep',
    };
    const snap = computeDiscProjection(model, state, 320, 320);

    expect(snap.visibleEvents.length).toBeLessThanOrEqual(DISC_MAX_EVENTS);
    expect(snap.overflowEvents).toBeGreaterThan(0);
    expect(snap.activeEntities.length).toBeLessThanOrEqual(DISC_MAX_ENTITIES);
    expect(snap.overflowEntities).toBeGreaterThan(0);

    // Strict luminance hierarchy: at most 1 peak event, non-focal luminance cut >= 80%
    const peaks = snap.visibleEvents.filter((v) => v.isPeak);
    expect(peaks.length).toBeLessThanOrEqual(1);
    const primary = snap.visibleEvents[snap.visibleEvents.length - 1];
    const second = snap.visibleEvents[snap.visibleEvents.length - 2];
    expect(primary.lum).toBeGreaterThan(second.lum * 3.5);
  });

  it('always retains the selected entity even under high density overflow', () => {
    const graph = makeDenseSectionGraph();
    const model = buildSpacetimeSceneModel(graph, {
      mode: 'current',
      spoilers: true,
      maxEntitiesPerEvent: 22,
    });
    const lastEntity = model.entities[model.entities.length - 1];
    expect(lastEntity).toBeDefined();

    const snap = computeDiscProjection(
      model,
      {
        sliceU: 0.5,
        windowHalfSpan: 0.25,
        selectedEntityId: lastEntity.entityId,
        focusedConduitId: 'main',
        canvasTheme: 'daylight',
      },
      320,
      320,
    );
    expect(snap.activeEntities.some((a) => a.ent.entityId === lastEntity.entityId)).toBe(true);
  });

  it('smoothly interpolates entity polar position and M24 org scaleWeight across slice scrubbing without jumps', () => {
    const graph: SpacetimeGraphInput = {
      nodes: [
        {
          id: 'e_start',
          title: '起点',
          lane: 'RUNTIME',
          tick: 0,
          when: 'D1',
          summary: '起步',
          refs: [{ id: 'org_rise', name: '晨曦商会', type: 'Organization', kind: 'Actor' }],
        },
        {
          id: 'e_end',
          title: '终点',
          lane: 'RUNTIME',
          tick: 1000,
          when: 'D2',
          summary: '强盛',
          refs: [{ id: 'org_rise', name: '晨曦商会', type: 'Organization', kind: 'Actor' }],
        },
      ],
      edges: [{ from: 'e_start', to: 'e_end', kind: 'cause' }],
      nowTick: 1000,
    };
    const orgTracks = new Map<string, SpacetimeOrgScalePoint[]>([
      [
        'org_rise',
        [
          { tick: 0, scaleWeight: 12, tier: 'nascent', dissolved: false },
          { tick: 1000, scaleWeight: 88, tier: 'continental', dissolved: false },
        ],
      ],
    ]);
    const model = buildSpacetimeSceneModel(graph, {
      mode: 'current',
      spoilers: true,
      orgScaleTracks: orgTracks,
    });

    const weights: number[] = [];
    const xs: number[] = [];
    for (let step = 0; step <= 10; step++) {
      const u = 0.05 + step * 0.09;
      const snap = computeDiscProjection(
        model,
        {
          sliceU: u,
          windowHalfSpan: 0.35,
          selectedEntityId: 'org_rise',
          focusedConduitId: 'main',
          canvasTheme: 'deep',
        },
        320,
        320,
      );
      const item = snap.activeEntities.find((a) => a.ent.entityId === 'org_rise');
      expect(item).toBeDefined();
      weights.push(item!.smoothWeight);
      xs.push(item!.x);
    }

    // Weight grows monotonically from ~12 toward ~88 without abrupt teleports
    expect(weights[0]).toBeLessThan(20);
    expect(weights[weights.length - 1]).toBeGreaterThan(80);
    for (let i = 1; i < weights.length; i++) {
      expect(weights[i]).toBeGreaterThanOrEqual(weights[i - 1] - 0.01);
      expect(Math.abs(xs[i] - xs[i - 1])).toBeLessThan(40);
    }
  });
});
