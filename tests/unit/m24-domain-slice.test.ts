import { describe, expect, it } from 'vitest';
import type { CanonPack, LedgerRecord } from '../../src/core/domain/types';
import { reduce } from '../../src/core/domain/reducer';
import type { ResolvedIdentityLink } from '../../src/core/domain/identity-links';
import {
  collectDomainMilestoneTicks,
  getPackTimeline,
  projectEntityDomainSlice,
} from '../../src/core/domain/entity-slice';
import { load, T } from './helpers';

function makeRichPack(): CanonPack {
  return {
    schema_version: '2.0.0',
    pack_id: 'm24-slice-test',
    pack_version: '1.0.0',
    title: 'M24 Domain Slice Test Pack',
    language: 'en',
    description: 'Comprehensive fixture for pure domain temporal slice projection.',
    calendar: {
      system: 'relative_day',
      origin_label: 'Day 0',
      day_length_minutes: 1440,
      time_zone_label: 'UTC',
      notes: '',
    },
    coverage: { start: { day: 0, minute: 0 }, end: { day: 10, minute: 0 }, notes: '' },
    sources: [{ id: 'src1', title: 'Test Source', locator: 'ch1', kind: 'primary', notes: '' }],
    predicates: [
      { id: 'alive', description: 'is alive', value_type: 'boolean' },
      { id: 'exists', description: 'still exists', value_type: 'boolean' },
      { id: 'status', description: 'current status', value_type: 'string' },
      { id: 'location', description: 'current location', value_type: 'entity_ref' },
      { id: 'holder', description: 'object holder', value_type: 'entity_ref' },
      { id: 'leader', description: 'organization leader', value_type: 'entity_ref' },
      { id: 'members', description: 'organization members', value_type: 'entity_set' },
      { id: 'affiliation', description: 'person affiliation', value_type: 'entity_ref' },
      { id: 'member_of', description: 'fallback membership predicate', value_type: 'entity_ref' },
      { id: 'headquarters', description: 'organization HQ', value_type: 'entity_ref' },
      { id: 'district', description: 'district name', value_type: 'string' },
      { id: 'controlled_by', description: 'controlling organization', value_type: 'entity_ref' },
      { id: 'parent', description: 'parent organization', value_type: 'entity_ref' },
      { id: 'influence', description: 'organization influence', value_type: 'string' },
      { id: 'wealth', description: 'organization wealth', value_type: 'number' },
    ],
    entities: [
      {
        id: 'hero',
        name: 'Kira Vance',
        aliases: ['Kira'],
        kind: 'person',
        static_description: 'A field investigator.',
        source_refs: ['src1'],
        aspects: {
          mind: {
            deliberation: 'habitual',
            sharpness: 'sharp',
            approach: 'Observes before committing.',
          },
          nature: [
            {
              from_event: null,
              until_event: 'ev_awaken',
              habits: 'Keeps a low profile.',
              uses: 'Basic sleight of hand.',
              others: 'Seen as an ordinary scout.',
              limits: 'No supernatural stamina.',
            },
            {
              from_event: 'ev_awaken',
              until_event: 'ev_seal',
              why: 'Awakened resonance core',
              habits: 'Senses static in the air.',
              uses: 'Channels kinetic arcs.',
              others: 'Treated as a high-tier threat.',
              limits: 'Overheats after prolonged bursts.',
            },
          ],
          combat_style: [
            {
              from_event: null,
              until_event: 'ev_awaken',
              start: 'Avoids initiating fights.',
              force: 'Non-lethal restraint.',
              response: 'Evades and disengages.',
              limit: 'Protects allies.',
              stop: 'Stops once safe.',
            },
            {
              from_event: 'ev_awaken',
              until_event: 'ev_seal',
              start: 'Strikes first against hostiles.',
              force: 'Uses full kinetic output when cornered.',
              response: 'Counters aggressively.',
              limit: 'Never abandons civilians.',
              stop: 'Stops when threat yields.',
            },
          ],
          abilities: [
            {
              id: 'ab_arc',
              name: 'Arc Pulse',
              gist: 'Projects kinetic arcs.',
              text: 'Projects directional kinetic arcs.',
              parts: [{ part: 'effect', text: 'Fires a focused kinetic shockwave.' }],
              from_event: 'ev_awaken',
              until_event: 'ev_seal',
              source_refs: ['src1'],
            },
            {
              id: 'ab_arc_lance',
              name: 'Arc Lance',
              gist: 'Compressed piercing beam.',
              text: 'A focused beam use of Arc Pulse.',
              parts: [{ part: 'effect', text: 'Pierces heavy armor.' }],
              of: 'ab_arc',
              from_event: 'ev_awaken',
              source_refs: ['src1'],
            },
          ],
          setting: [
            { node: 'node_human', label: 'is', from_event: null },
            { node: 'node_esper', label: 'awakened as', from_event: 'ev_awaken', until_event: 'ev_seal' },
          ],
        },
      },
      {
        id: 'hero_mask',
        name: 'Phantom Zero',
        aliases: ['Zero'],
        kind: 'person',
        static_description: 'A masked nocturnal vigilante.',
        source_refs: ['src1'],
        aspects: {
          combat_style: [
            { from_event: null, start: 'Ambushes.', force: 'Lethal.', response: 'Vanishes.', limit: 'Secret identity.', stop: 'Escapes.' },
          ],
          setting: [{ node: 'node_human', label: 'is' }],
        },
      },
      {
        id: 'ally',
        name: 'Nora Lin',
        aliases: ['Nora'],
        kind: 'person',
        static_description: 'Tactical coordinator.',
        source_refs: ['src1'],
        aspects: {
          combat_style: [
            { from_event: null, start: 'Never starts.', force: 'Minimal.', response: 'Calls backup.', limit: 'Team safety.', stop: 'Immediately.' },
          ],
          setting: [{ node: 'node_human', label: 'is' }],
        },
      },
      {
        id: 'rival',
        name: 'Vex Mercer',
        aliases: ['Vex'],
        kind: 'person',
        static_description: 'Mercenary enforcer.',
        source_refs: ['src1'],
        aspects: {
          combat_style: [
            { from_event: null, start: 'Quick to fight.', force: 'Ruthless.', response: 'Presses advantage.', limit: 'Contract terms.', stop: 'When paid.' },
          ],
          setting: [{ node: 'node_human', label: 'is' }],
        },
      },
      {
        id: 'org_main',
        name: 'Aegis Directorate',
        aliases: ['Aegis'],
        kind: 'organization',
        static_description: 'City defense directorate.',
        source_refs: ['src1'],
        aspects: {
          fighting: { gist: 'Organized tactical squads.', text: 'Deploys coordinated suppression units.' },
          setting: [{ node: 'node_org_doctrine', label: 'trains in' }],
        },
      },
      {
        id: 'org_sub',
        name: 'Recon Division',
        aliases: ['Recon'],
        kind: 'organization',
        static_description: 'Forward reconnaissance division.',
        source_refs: ['src1'],
      },
      {
        id: 'org_affil',
        name: 'Lantern Guild',
        aliases: ['Lantern'],
        kind: 'organization',
        static_description: 'Informal guild tracked via person-side affiliations.',
        source_refs: ['src1'],
      },
      {
        id: 'org_member_of',
        name: 'Iron Circle',
        aliases: ['Circle'],
        kind: 'organization',
        static_description: 'Order tracked via member_of fallback.',
        source_refs: ['src1'],
      },
      {
        id: 'place_hq',
        name: 'Citadel Spire',
        aliases: ['Citadel'],
        kind: 'place',
        static_description: 'Central command tower.',
        source_refs: ['src1'],
      },
      {
        id: 'place_port',
        name: 'Dockyard Seven',
        aliases: ['Dockyard'],
        kind: 'place',
        static_description: 'Industrial harbor zone.',
        source_refs: ['src1'],
      },
      {
        id: 'obj_blade',
        name: 'Resonance Blade',
        aliases: ['Blade'],
        kind: 'object',
        static_description: 'A tuned kinetic sword.',
        source_refs: ['src1'],
        aspects: {
          fighting: { gist: 'High-frequency blade.', text: 'Cuts through reinforced plating.' },
          abilities: [
            {
              id: 'ab_blade_slash',
              name: 'Frequency Slash',
              gist: 'High-frequency cut.',
              text: 'Shears armor on contact.',
              parts: [{ part: 'effect', text: 'Ignores standard plating.' }],
              source_refs: ['src1'],
            },
          ],
        },
      },
    ],
    initial_state: {
      at: { day: 0, minute: 0 },
      facts: [
        { fact: { entity_id: 'hero', predicate: 'alive', value: true }, source_refs: ['src1'], note: '' },
        { fact: { entity_id: 'hero', predicate: 'location', value: 'place_hq' }, source_refs: ['src1'], note: '' },
        { fact: { entity_id: 'hero_mask', predicate: 'alive', value: true }, source_refs: ['src1'], note: '' },
        { fact: { entity_id: 'ally', predicate: 'alive', value: true }, source_refs: ['src1'], note: '' },
        { fact: { entity_id: 'ally', predicate: 'affiliation', value: 'org_affil' }, source_refs: ['src1'], note: '' },
        { fact: { entity_id: 'rival', predicate: 'alive', value: true }, source_refs: ['src1'], note: '' },
        { fact: { entity_id: 'rival', predicate: 'member_of', value: 'org_member_of' }, source_refs: ['src1'], note: '' },
        { fact: { entity_id: 'org_main', predicate: 'exists', value: true }, source_refs: ['src1'], note: '' },
        { fact: { entity_id: 'org_main', predicate: 'status', value: 'active' }, source_refs: ['src1'], note: '' },
        { fact: { entity_id: 'org_main', predicate: 'leader', value: 'ally' }, source_refs: ['src1'], note: '' },
        { fact: { entity_id: 'org_main', predicate: 'members', value: ['hero', 'ally', 'org_sub'] }, source_refs: ['src1'], note: '' },
        { fact: { entity_id: 'org_main', predicate: 'headquarters', value: 'place_hq' }, source_refs: ['src1'], note: '' },
        { fact: { entity_id: 'org_main', predicate: 'district', value: 'Sector 1' }, source_refs: ['src1'], note: '' },
        { fact: { entity_id: 'org_main', predicate: 'influence', value: 'high' }, source_refs: ['src1'], note: '' },
        { fact: { entity_id: 'org_main', predicate: 'wealth', value: 900 }, source_refs: ['src1'], note: '' },
        { fact: { entity_id: 'place_port', predicate: 'controlled_by', value: 'org_main' }, source_refs: ['src1'], note: '' },
        { fact: { entity_id: 'org_sub', predicate: 'exists', value: true }, source_refs: ['src1'], note: '' },
        { fact: { entity_id: 'org_sub', predicate: 'parent', value: 'org_main' }, source_refs: ['src1'], note: '' },
        { fact: { entity_id: 'org_affil', predicate: 'exists', value: true }, source_refs: ['src1'], note: '' },
        { fact: { entity_id: 'org_member_of', predicate: 'exists', value: true }, source_refs: ['src1'], note: '' },
      ],
    },
    arcs: [{ id: 'arc1', title: 'Main Arc', summary: 'Core sequence.', event_ids: ['ev_awaken', 'ev_hospital', 'ev_seal'] }],
    events: [
      {
        id: 'ev_awaken',
        title: 'Resonance Awakening',
        summary: 'Cause: Ambush at Dockyard.\nCourse: Kira awakens resonance and claims the blade.\nResult: Kira moves to Dockyard Seven and holds Resonance Blade.',
        classification: 'HARD',
        required_description: 'Kira awakens resonance.',
        when: {
          earliest: { day: 1, minute: 0 },
          latest: { day: 1, minute: 0 },
          precision: 'minute',
          label: 'Day 1 00:00',
          basis: 'documented',
          notes: '',
        },
        entity_ids: ['hero', 'ally', 'obj_blade'],
        location_ids: ['place_port'],
        arc_id: 'arc1',
        canonical_preconditions: { fact: { entity_id: 'hero', predicate: 'alive', value: true } },
        outcomes: [{ entity_id: 'hero', predicate: 'location', value: 'place_port' }],
        canonical_effects: [
          { op: 'set', fact: { entity_id: 'hero', predicate: 'location', value: 'place_port' }, until: 'lasting' },
          { op: 'set', fact: { entity_id: 'obj_blade', predicate: 'holder', value: 'hero' }, until: 'lasting' },
          { op: 'set', fact: { entity_id: 'hero', predicate: 'status', value: 'recovering' }, until: { event: 'ev_hospital' } },
        ],
        visibility: { mode: 'public', knower_ids: [] },
        participation: { offer: 'when_relevant', hook: '' },
        source_refs: ['src1'],
        author_note: '',
      },
      {
        id: 'ev_hospital',
        title: 'Clinic Discharge',
        summary: 'Course: Recovery window ends.\nResult: Kira leaves recovery.',
        classification: 'SOFT',
        required_description: null,
        when: {
          earliest: { day: 2, minute: 0 },
          latest: { day: 2, minute: 120 },
          precision: 'range',
          label: 'Day 2 00:00-02:00',
          basis: 'documented',
          notes: '',
        },
        entity_ids: ['hero'],
        location_ids: ['place_hq'],
        arc_id: 'arc1',
        canonical_preconditions: { occurred: 'ev_awaken' },
        outcomes: [],
        canonical_effects: [
          { op: 'set', fact: { entity_id: 'hero', predicate: 'location', value: 'place_hq' }, until: 'lasting' },
        ],
        visibility: { mode: 'public', knower_ids: [] },
        participation: { offer: 'when_relevant', hook: '' },
        source_refs: ['src1'],
        author_note: '',
      },
      {
        id: 'ev_seal',
        title: 'Resonance Sealed',
        summary: 'Course: Kira loses resonance and Nora falls in battle.\nResult: Nora dies and is removed from Aegis.',
        classification: 'HARD',
        required_description: 'Resonance is sealed.',
        when: {
          earliest: { day: 4, minute: 0 },
          latest: { day: 4, minute: 0 },
          precision: 'minute',
          label: 'Day 4 00:00',
          basis: 'documented',
          notes: '',
        },
        entity_ids: ['hero', 'ally', 'org_main'],
        location_ids: ['place_port'],
        arc_id: 'arc1',
        canonical_preconditions: { occurred: 'ev_awaken' },
        outcomes: [{ entity_id: 'ally', predicate: 'alive', value: false }],
        canonical_effects: [
          { op: 'set', fact: { entity_id: 'ally', predicate: 'alive', value: false }, until: 'lasting' },
          { op: 'remove', entity_id: 'org_main', predicate: 'members', value: ['ally'], until: 'lasting' },
        ],
        visibility: { mode: 'public', knower_ids: [] },
        participation: { offer: 'when_relevant', hook: '' },
        source_refs: ['src1'],
        author_note: '',
      },
    ],
    edges: [],
    relations: [
      {
        people: ['hero', 'ally'],
        stages: [
          {
            from_event: null,
            bond: 'colleagues',
            views: [
              { who: 'hero', sees: 'Reliable coordinator.' },
              { who: 'ally', sees: 'Capable scout.' },
            ],
          },
          {
            from_event: 'ev_awaken',
            why: 'Survived the dockyard ambush together',
            bond: 'trusted partners',
            views: [
              { who: 'hero', address: [{ term: 'Partner', use: 'usually' }], sees: 'Watches my back.' },
              { who: 'ally', sees: 'Depends on Kira.' },
            ],
          },
        ],
        source_refs: ['src1'],
      },
    ],
    identity_links: [
      {
        people: ['hero', 'hero_mask'],
        mode: 'same_body',
        secrecy: 'secret',
        knower_ids: [],
        note: 'Kira secretly operates as Phantom Zero.',
        source_refs: ['src1'],
      },
    ],
    combat: {
      basis: 'Near-future urban physics with resonance powers.',
      nodes: [
        { id: 'node_human', kind: 'concept', name: 'Ordinary Human', gist: 'Baseline human limits.', text: 'Standard human physical traits.', source_refs: ['src1'] },
        { id: 'node_esper', kind: 'concept', name: 'Resonance Esper', gist: 'Channels kinetic energy.', text: 'Can emit and shape kinetic force.', source_refs: ['src1'] },
        { id: 'node_org_doctrine', kind: 'rule', name: 'Aegis Doctrine', gist: 'Squad suppression tactics.', text: 'Coordinated containment procedures.', source_refs: ['src1'] },
        { id: 'node_cloak', kind: 'ability', name: 'Stealth Cloak', gist: 'Optic camouflage.', text: 'Masks visual silhouette.', parts: [{ part: 'effect', text: 'Turns wearer visually translucent.' }], source_refs: ['src1'] },
        { id: 'node_shield', kind: 'ability', name: 'Barrier Field', gist: 'Personal barrier.', text: 'Absorbs kinetic hits.', parts: [{ part: 'effect', text: 'Deflects incoming kinetic force.' }], source_refs: ['src1'] },
      ],
      links: [],
    },
  };
}

function makeRec(seq: number, tick: number, overrides: Partial<LedgerRecord> = {}): LedgerRecord {
  return {
    recordId: `rec-${seq}`,
    commitId: `commit-${seq}`,
    branchId: 'main',
    sequence: seq,
    kind: 'enacted_action',
    storyTime: { lo: tick, hi: tick, precision: 'minute' },
    sourceRefs: [],
    factsSetOrUnset: [],
    eventOccurrenceIds: [],
    visibility: { mode: 'public', knower_ids: [] },
    summary: `record ${seq}`,
    evidenceKind: 'direct',
    ...overrides,
  };
}

function makeBootstrap(pack: ReturnType<typeof load>): LedgerRecord {
  return makeRec(1, T(0, 0), {
    recordId: 'rec-init',
    kind: 'initial_bootstrap',
    evidenceKind: 'bootstrap',
    factsSetOrUnset: pack.pack.initial_state.facts.map((f) => ({
      op: 'set',
      entity_id: f.fact.entity_id,
      predicate: f.fact.predicate,
      value: f.fact.value,
    })),
  });
}

describe('M24 pure domain entity-slice projection', () => {
  it('caches pack timeline via WeakMap and supports deterministic pack-mode projections', () => {
    const pack = load(makeRichPack());
    const t1 = getPackTimeline(pack);
    const t2 = getPackTimeline(pack);
    expect(t1).toBe(t2);
    expect(t1.eventSeqMap.get('ev_awaken')).toBe(2);
    expect(t1.eventSeqMap.get('ev_hospital')).toBe(3);
    expect(t1.eventSeqMap.get('ev_seal')).toBe(4);

    // Before awakening: day 0 12:00
    const before = projectEntityDomainSlice(pack, null, 'hero', { tick: T(0, 12) }, { mode: 'pack' })!;
    expect(before).not.toBeNull();
    expect(before.locationId).toBe('place_hq');
    expect(before.locationName).toBe('Citadel Spire');
    expect(before.status).toBeNull();
    expect(before.aspects.nature?.index).toBe(0);
    expect(before.aspects.abilities).toEqual([]);
    expect(before.aspects.setting.map((s) => s.node)).toEqual(['node_human']);
    expect(before.relations.find((r) => r.other === 'ally')?.rel.bond).toBe('colleagues');

    // After awakening (day 1 06:00), before hospital discharge (day 2 00:00)
    const awakened = projectEntityDomainSlice(pack, null, 'hero', { tick: T(1, 6) }, { mode: 'pack' })!;
    expect(awakened.locationId).toBe('place_port');
    expect(awakened.status).toBe('recovering');
    expect(awakened.aspects.nature?.index).toBe(1);
    expect(awakened.aspects.abilities.map((a) => a.id)).toEqual(['ab_arc', 'ab_arc_lance']);
    expect(awakened.aspects.setting.map((s) => s.node)).toEqual(['node_human', 'node_esper']);
    expect(awakened.combat.links.map((l) => l.node)).toContain('ab_blade_slash');
    expect(awakened.combat.links.map((l) => l.node)).toContain('node_org_doctrine');
    expect(awakened.relations.find((r) => r.other === 'ally')?.rel.bond).toBe('trusted partners');

    // After ev_hospital (day 2 00:00): temporary 'recovering' status expired
    const discharged = projectEntityDomainSlice(pack, null, 'hero', { tick: T(2, 0) }, { mode: 'pack' })!;
    expect(discharged.status).toBeNull();
    expect(discharged.locationId).toBe('place_hq');

    // After ev_seal (day 4 00:00): ab_arc ended -> child use ab_arc_lance ALSO dropped via `of` filter
    const sealed = projectEntityDomainSlice(pack, null, 'hero', { tick: T(4, 0) }, { mode: 'pack' })!;
    expect(sealed.aspects.nature?.index).toBe(0);
    expect(sealed.aspects.abilities).toEqual([]);
    expect(sealed.aspects.setting.map((s) => s.node)).toEqual(['node_human']);
  });

  it('prevents future name bindings from back-bleeding into past checkpoints (dark-pit fix #1)', () => {
    const pack = load(makeRichPack());
    const state = reduce(pack, [
      makeBootstrap(pack),
      makeRec(2, T(0, 10), {
        names: [{ words: 'Silver Scout', id: 'hero', quote: 'the Silver Scout arrived', source: 'reply' }],
      }),
      makeRec(3, T(2, 0), {
        // Future text binding: at tick T(0, 12), tick - n.last is negative (<= SCENE_GAP)! Must NOT leak.
        names: [
          { words: 'Crimson Lightning', id: 'hero', quote: 'they called Kira Crimson Lightning', source: 'reply' },
          { words: 'Grand Commander', id: 'hero', quote: 'UI future title', source: 'ui' },
        ],
      }),
      makeRec(4, T(0, 11), {
        recordId: 'rec-secret-name',
        names: [{ words: 'Hidden Codename', id: 'hero', quote: 'secret', source: 'ui' }],
      }),
    ]);

    const past = projectEntityDomainSlice(
      pack,
      state,
      'hero',
      { tick: T(0, 12) },
      { mode: 'current', allowedRecordIds: new Set(['rec-init', 'rec-2', 'rec-3']) },
    )!;
    expect(past.activeNames.map((n) => n.words)).toEqual(['Silver Scout']);

    // At T(2, 0) with rec-3 allowed: both future bindings are now active, while Silver Scout expired past SCENE_GAP (180m)
    const future = projectEntityDomainSlice(
      pack,
      state,
      'hero',
      { tick: T(2, 0) },
      { mode: 'current', allowedRecordIds: new Set(['rec-init', 'rec-2', 'rec-3']) },
    )!;
    expect(future.activeNames.map((n) => n.words).sort()).toEqual(['Crimson Lightning', 'Grand Commander']);

    // Seq guard at same tick: seq=2 excludes seq=3 even if tick were equal
    const stateSameTick = reduce(pack, [
      makeBootstrap(pack),
      makeRec(2, T(1, 0), { names: [{ words: 'Early Alias', id: 'hero', quote: 'early', source: 'reply' }] }),
      makeRec(3, T(1, 0), { names: [{ words: 'Later Alias', id: 'hero', quote: 'later', source: 'reply' }] }),
    ]);
    const atSeq2 = projectEntityDomainSlice(pack, stateSameTick, 'hero', { tick: T(1, 0), seq: 2 }, { mode: 'current' })!;
    expect(atSeq2.activeNames.map((n) => n.words)).toEqual(['Early Alias']);
  });

  it('switches aspects accurately in current mode and hides future until_event when hideFutureUntilEvent is true (dark-pit fix #2)', () => {
    const pack = load(makeRichPack());
    const state = reduce(pack, [
      makeBootstrap(pack),
      makeRec(2, T(1, 0), {
        kind: 'canon_occurrence',
        packEventId: 'ev_awaken',
        disposition: 'occurred',
      }),
      makeRec(3, T(4, 0), {
        kind: 'canon_occurrence',
        packEventId: 'ev_seal',
        disposition: 'occurred',
      }),
    ]);

    // Before awakening: version 0 holds, hideFutureUntilEvent scrubs until_event 'ev_awaken'
    const s0 = projectEntityDomainSlice(
      pack,
      state,
      'hero',
      { tick: T(0, 12) },
      { mode: 'current', hideFutureUntilEvent: true },
    )!;
    expect(s0.aspects.nature?.index).toBe(0);
    expect(s0.aspects.nature?.version.until_event).toBeUndefined();
    expect(s0.aspects.combat_style?.version.until_event).toBeUndefined();
    expect(s0.aspects.mind?.sharpness).toBe('sharp');

    // During awakened phase: version 1 & abilities active, hideFutureUntilEvent scrubs future until_event 'ev_seal'
    const s1Hidden = projectEntityDomainSlice(
      pack,
      state,
      'hero',
      { tick: T(2, 0) },
      { mode: 'current', hideFutureUntilEvent: true },
    )!;
    expect(s1Hidden.aspects.nature?.index).toBe(1);
    expect(s1Hidden.aspects.nature?.version.until_event).toBeUndefined();
    expect(s1Hidden.aspects.combat_style?.index).toBe(1);
    expect(s1Hidden.aspects.combat_style?.version.until_event).toBeUndefined();
    expect(s1Hidden.aspects.abilities.map((a) => a.id)).toEqual(['ab_arc', 'ab_arc_lance']);
    expect(s1Hidden.aspects.abilities[0].until_event).toBeUndefined();
    expect(s1Hidden.aspects.setting.find((s) => s.node === 'node_esper')?.until_event).toBeUndefined();

    // Without hideFutureUntilEvent: until_event is preserved
    const s1Visible = projectEntityDomainSlice(
      pack,
      state,
      'hero',
      { tick: T(2, 0) },
      { mode: 'current', hideFutureUntilEvent: false },
    )!;
    expect(s1Visible.aspects.nature?.version.until_event).toBe('ev_seal');
    expect(s1Visible.aspects.abilities[0].until_event).toBe('ev_seal');

    // After seal: ab_arc and dependent ab_arc_lance both drop
    const s2 = projectEntityDomainSlice(pack, state, 'hero', { tick: T(4, 0) }, { mode: 'current' })!;
    expect(s2.aspects.abilities).toEqual([]);
    expect(s2.aspects.setting.map((s) => s.node)).toEqual(['node_human']);

    // Organization fighting aspect is also read cleanly
    const orgSlice = projectEntityDomainSlice(pack, state, 'org_main', { tick: T(1, 0) }, { mode: 'current' })!;
    expect(orgSlice.aspects.fighting?.gist).toBe('Organized tactical squads.');
  });

  it('slices combat statuses (incl. eventEnds bugfix), links (with RANK), and style strictly by checkpoint (dark-pit fix #3)', () => {
    const pack = load(makeRichPack());
    const state = reduce(pack, [
      makeBootstrap(pack),
      makeRec(2, T(1, 0), {
        kind: 'canon_occurrence',
        packEventId: 'ev_awaken',
        disposition: 'occurred',
        factsSetOrUnset: [{ op: 'set', entity_id: 'obj_blade', predicate: 'holder', value: 'hero' }],
      }),
      makeRec(3, T(1, 10, 0), {
        // Note: ev_hospital has window [T(2,0), T(2,2)] -> eventEnds = T(2,2), NO disposition recorded!
        statuses: [
          { entity: 'hero', text: 'concussed', until: { minutes: 60 }, source: 'play' },
          { entity: 'hero', text: 'hospitalized', until: { event: 'ev_hospital' }, source: 'play' },
          { entity: 'hero', text: 'jammed', while: 'node_cloak', source: 'play' },
          { entity: 'hero', text: 'wearing barrier', node: 'node_shield', until: 'lasting', source: 'play' },
        ],
        fight: { ongoing: true, participants: ['hero', 'rival'], source: 'engine', things: [{ node: 'node_cloak', why: 'active jammer' }] },
        combatLinks: [
          { entity: 'hero', node: 'node_cloak', label: 'equipped', source: 'play' },
          { entity: 'hero', node: 'node_cloak', label: 'weak guess', source: 'fill' },
        ],
        styles: [
          { entity: 'hero', style: { start: 'fill-start', force: 'f', response: 'r', limit: 'l', stop: 's' }, source: 'fill' },
          { entity: 'hero', style: { start: 'play-start', force: 'pf', response: 'pr', limit: 'pl', stop: 'ps' }, source: 'play' },
        ],
      }),
      makeRec(4, T(1, 10, 40), {
        // Fight ends jamming node at T(1, 10, 40)
        fight: { ongoing: true, participants: ['hero', 'rival'], source: 'engine', ended: ['node_cloak'] },
      }),
      makeRec(5, T(3, 0), {
        // Future UI overrides must NOT leak into T(1, 10, 20)
        combatLinks: [{ entity: 'hero', node: 'node_cloak', label: 'removed', removed: true, source: 'ui' }],
        styles: [{ entity: 'hero', style: { start: 'ui-start', force: 'uf', response: 'ur', limit: 'ul', stop: 'us' }, source: 'ui' }],
      }),
    ]);

    // At T(1, 10, 20): concussed (< 60m), hospitalized (< eventEnds T(2,2)), jammed (fight not ended yet), wearing barrier
    const mid = projectEntityDomainSlice(pack, state, 'hero', { tick: T(1, 10, 20) }, { mode: 'current' })!;
    expect(mid.combat.statuses.map((s) => s.text).sort()).toEqual(['concussed', 'hospitalized', 'jammed', 'wearing barrier']);
    expect(mid.combat.statuses.find((s) => s.text === 'hospitalized')?.endsAt).toBe(T(2, 2));
    // Links: play overrides fill, status node_shield linked, future UI removal not applied
    const cloakLink = mid.combat.links.find((l) => l.node === 'node_cloak');
    expect(cloakLink?.label).toBe('equipped');
    expect(cloakLink?.source).toBe('play');
    expect(mid.combat.links.some((l) => l.node === 'node_shield')).toBe(true);
    expect(mid.combat.links.some((l) => l.node === 'ab_blade_slash')).toBe(true);
    // Style: play beats pack & fill, future UI override not yet active
    expect(mid.combat.style?.source).toBe('play');
    expect(mid.combat.style?.style.start).toBe('play-start');

    // At T(1, 10, 40): jammed ended because node_cloak ended in fight; concussed still active (ends at T(1, 11, 0))
    const afterJam = projectEntityDomainSlice(pack, state, 'hero', { tick: T(1, 10, 40) }, { mode: 'current' })!;
    expect(afterJam.combat.statuses.map((s) => s.text).sort()).toEqual(['concussed', 'hospitalized', 'wearing barrier']);

    // At T(1, 11, 0): concussed expired by minutes, hospitalized still active before eventEnds T(2, 2)
    const afterMin = projectEntityDomainSlice(pack, state, 'hero', { tick: T(1, 11, 0) }, { mode: 'current' })!;
    expect(afterMin.combat.statuses.map((s) => s.text).sort()).toEqual(['hospitalized', 'wearing barrier']);

    // At T(2, 2): hospitalized expired by state.eventEnds even with NO disposition!
    const afterEventEnd = projectEntityDomainSlice(pack, state, 'hero', { tick: T(2, 2) }, { mode: 'current' })!;
    expect(afterEventEnd.combat.statuses.map((s) => s.text)).toEqual(['wearing barrier']);

    // At T(3, 0): UI link removal and UI style take effect
    const later = projectEntityDomainSlice(pack, state, 'hero', { tick: T(3, 0) }, { mode: 'current' })!;
    expect(later.combat.links.some((l) => l.node === 'node_cloak')).toBe(false);
    expect(later.combat.style?.source).toBe('ui');
    expect(later.combat.style?.style.start).toBe('ui-start');
  });

  it('merges relations chronologically, isolates grudges from unrevealed secret identity deaths, and slices identityLinks by maxTick', () => {
    const pack = load(makeRichPack());
    const state = reduce(pack, [
      makeBootstrap(pack),
      makeRec(2, T(1, 0), {
        kind: 'canon_occurrence',
        packEventId: 'ev_awaken',
        disposition: 'occurred',
      }),
      makeRec(3, T(1, 30), {
        kind: 'relation',
        relations: [
          {
            people: ['hero', 'ally'],
            bond: 'sworn allies',
            views: [{ who: 'hero', address: [{ term: 'Captain', use: 'sometimes', when: 'in ops' }], sees: 'Unbreakable trust.' }],
            quote: 'swore to stand together',
            source: 'play',
          },
        ],
      }),
      makeRec(4, T(2, 0), {
        // Rival holds a grudge against player (hero) and hero_mask dies secretly
        grudges: [{ holder: 'hero', target: 'rival', why: 'Dockyard betrayal', quote: 'never forgive', comes: T(2, 6), source: 'play' }],
      }),
      makeRec(5, T(2, 1), {
        // Secret alter-ego hero_mask dies!
        factsSetOrUnset: [{ op: 'set', entity_id: 'hero_mask', predicate: 'alive', value: false }],
      }),
      makeRec(6, T(3, 0), {
        // Later identity link reveal between hero & hero_mask + new link ally <-> rival created at T(3,0)
        kind: 'identity_link',
        identityLinks: [
          { a: 'hero', b: 'hero_mask', secrecy: 'public', quote: 'mask shattered', source: 'play' },
          { a: 'ally', b: 'rival', mode: 'linked_mind', secrecy: 'public', quote: 'mind bridge', source: 'play' },
        ],
      }),
    ]);

    // Relation progression in current mode
    const relBefore = projectEntityDomainSlice(pack, state, 'hero', { tick: T(0, 12) }, { mode: 'current' })!;
    expect(relBefore.relations.find((r) => r.other === 'ally')?.rel.bond).toBe('colleagues');

    const relStage2 = projectEntityDomainSlice(pack, state, 'hero', { tick: T(1, 10) }, { mode: 'current' })!;
    expect(relStage2.relations.find((r) => r.other === 'ally')?.rel.bond).toBe('trusted partners');

    const relMerged = projectEntityDomainSlice(pack, state, 'hero', { tick: T(1, 30) }, { mode: 'current' })!;
    const mergedAlly = relMerged.relations.find((r) => r.other === 'ally')!.rel;
    expect(mergedAlly.bond).toBe('sworn allies');
    // Merged view preserves ally's side from stage 2 and merges hero's address terms
    expect(mergedAlly.views.find((v) => v.who === 'ally')?.sees).toBe('Depends on Kira.');
    expect(mergedAlly.views.find((v) => v.who === 'hero')?.address?.map((a) => a.term).sort()).toEqual(['Captain', 'Partner']);

    // Grudge side-channel isolation: at T(2, 2), hero_mask is dead, but visibleIdentityLinks = [] (secret unrevealed)
    const blindAt2 = projectEntityDomainSlice(
      pack,
      state,
      'hero',
      { tick: T(2, 2) },
      { mode: 'current', visibleIdentityLinks: [] },
    )!;
    expect(blindAt2.grudges).toHaveLength(1);
    expect(blindAt2.grudges[0].why).toBe('Dockyard betrayal');
    expect(blindAt2.identityLinks).toEqual([]);

    // Once the same_body link IS visible to the caller, hero_mask's death cancels hero's grudge
    const revealedLink: ResolvedIdentityLink = {
      a: 'hero',
      b: 'hero_mask',
      mode: 'same_body',
      secrecy: 'public',
      knowerIds: [],
      source: 'pack',
    };
    const revealedAt2 = projectEntityDomainSlice(
      pack,
      state,
      'hero',
      { tick: T(2, 2) },
      { mode: 'current', visibleIdentityLinks: [revealedLink] },
    )!;
    expect(revealedAt2.grudges).toEqual([]);
    expect(revealedAt2.identityLinks).toHaveLength(1);

    // identityLinks maxTick slicing: at T(2, 2), hero<->hero_mask is still 'secret' and ally<->rival does not exist yet
    const spoilerAt2 = projectEntityDomainSlice(pack, state, 'hero', { tick: T(2, 2) }, { mode: 'current' })!;
    expect(spoilerAt2.identityLinks[0].secrecy).toBe('secret');
    const allyAt2 = projectEntityDomainSlice(pack, state, 'ally', { tick: T(2, 2) }, { mode: 'current' })!;
    expect(allyAt2.identityLinks).toEqual([]);

    // At T(3, 0): both updates are active
    const spoilerAt3 = projectEntityDomainSlice(pack, state, 'hero', { tick: T(3, 0) }, { mode: 'current' })!;
    expect(spoilerAt3.identityLinks[0].secrecy).toBe('public');
    const allyAt3 = projectEntityDomainSlice(pack, state, 'ally', { tick: T(3, 0) }, { mode: 'current' })!;
    expect(allyAt3.identityLinks).toHaveLength(1);
    expect(allyAt3.identityLinks[0].mode).toBe('linked_mind');
  });

  it('projects organizations with members/affiliation/member_of fallbacks, dead member removal, territories, sub-orgs, and resources', () => {
    const pack = load(makeRichPack());

    // Org with explicit `members` + direct HQ/district + reverse controlled place + sub-org + resources
    const orgBeforeDeath = projectEntityDomainSlice(pack, null, 'org_main', { tick: T(1, 0) }, { mode: 'pack' })!;
    expect(orgBeforeDeath.organization).not.toBeNull();
    expect(orgBeforeDeath.organization!.leaderId).toBe('ally');
    expect(orgBeforeDeath.organization!.leaderName).toBe('Nora Lin');
    expect(orgBeforeDeath.organization!.memberSource).toBe('members');
    expect(orgBeforeDeath.organization!.memberIds).toEqual(['ally', 'hero', 'org_sub']);
    expect(orgBeforeDeath.organization!.exists).toBe(true);
    expect(orgBeforeDeath.organization!.status).toBe('active');
    expect(orgBeforeDeath.organization!.subOrgIds).toEqual(['org_sub']);
    expect(orgBeforeDeath.organization!.subOrgCount).toBe(1);
    expect(orgBeforeDeath.organization!.territories).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ predicate: 'headquarters', targetId: 'place_hq', direction: 'direct' }),
        expect.objectContaining({ predicate: 'district', value: 'Sector 1', direction: 'direct' }),
        expect.objectContaining({ predicate: 'controlled_by', targetId: 'place_port', direction: 'reverse' }),
      ]),
    );
    expect(orgBeforeDeath.organization!.resources.map((r) => r.predicate).sort()).toEqual(['influence', 'wealth']);

    // Fallback to person-side `affiliation` (org_affil has no org-side `members` fact)
    const affilBefore = projectEntityDomainSlice(pack, null, 'org_affil', { tick: T(1, 0) }, { mode: 'pack' })!;
    expect(affilBefore.organization!.memberSource).toBe('affiliation');
    expect(affilBefore.organization!.memberIds).toEqual(['ally']);

    // After ev_seal (day 4 00:00), ally dies -> removed from org_affil even though ally's affiliation fact wasn't unset!
    const affilAfterDeath = projectEntityDomainSlice(pack, null, 'org_affil', { tick: T(4, 0) }, { mode: 'pack' })!;
    expect(affilAfterDeath.organization!.memberIds).toEqual([]);

    // Fallback to person-side `member_of` (org_member_of)
    const memberOfOrg = projectEntityDomainSlice(pack, null, 'org_member_of', { tick: T(1, 0) }, { mode: 'pack' })!;
    expect(memberOfOrg.organization!.memberSource).toBe('member_of');
    expect(memberOfOrg.organization!.memberIds).toEqual(['rival']);

    // Verify org-side `members` strictly takes priority over person-side `affiliation` when both exist
    const state = reduce(pack, [
      makeBootstrap(pack),
      makeRec(2, T(1, 0), {
        factsSetOrUnset: [{ op: 'set', entity_id: 'rival', predicate: 'affiliation', value: 'org_main' }],
      }),
    ]);
    const orgPriority = projectEntityDomainSlice(pack, state, 'org_main', { tick: T(1, 0) }, { mode: 'current' })!;
    expect(orgPriority.organization!.memberSource).toBe('members');
    expect(orgPriority.organization!.memberIds).not.toContain('rival');
  });

  it('conceals anonymous occurrence actors from character tracks and collects bounded domain milestones', () => {
    const pack = load(makeRichPack());
    const state = reduce(pack, [
      makeBootstrap(pack),
      makeRec(2, T(1, 0), {
        kind: 'canon_occurrence',
        packEventId: 'ev_awaken',
        disposition: 'occurred',
        eventOccurrenceIds: ['occ-awaken'],
        occurrences: [
          {
            occurrenceId: 'occ-awaken',
            title: 'Resonance Awakening',
            account: 'Kira awakened at Dockyard.',
            actors: ['hero'],
            affected: ['ally'],
            locations: ['place_port'],
            time: { lo: T(1, 0), hi: T(1, 0), precision: 'minute' },
            outcome: [],
            causes: [],
            refPhrases: [],
            packEventId: 'ev_awaken',
            origin: 'canon',
            visibility: { mode: 'public', knower_ids: [] },
          },
        ],
      }),
      makeRec(3, T(1, 12), {
        eventOccurrenceIds: ['occ-anon'],
        occurrences: [
          {
            occurrenceId: 'occ-anon',
            title: 'Anonymous Forum Leak',
            account: 'An anonymous post exposed Aegis patrol routes.',
            actors: ['hero'],
            affected: ['org_main'],
            locations: ['place_hq'],
            time: { lo: T(1, 12), hi: T(1, 12), precision: 'minute' },
            outcome: [],
            causes: [],
            refPhrases: [],
            origin: 'gm',
            visibility: { mode: 'public', knower_ids: [] },
            anonymous: true,
            channel: 'public_media',
          },
        ],
      }),
    ]);

    // Anonymous occurrence MUST NOT appear on hero's (actor) trajectory
    const heroSlice = projectEntityDomainSlice(pack, state, 'hero', { tick: T(2, 0) }, { mode: 'current' })!;
    expect(heroSlice.occurrences.map((o) => o.occurrenceId)).toEqual(['occ-awaken']);
    expect(heroSlice.occurrences[0].roles).toEqual(['actor', 'pack']);

    // Anonymous occurrence DOES appear on org_main (affected) and place_hq (location), with actors redacted to []
    const orgSlice = projectEntityDomainSlice(pack, state, 'org_main', { tick: T(2, 0) }, { mode: 'current' })!;
    const anonOnOrg = orgSlice.occurrences.find((o) => o.occurrenceId === 'occ-anon');
    expect(anonOnOrg).toBeDefined();
    expect(anonOnOrg!.roles).toEqual(['affected']);
    expect(anonOnOrg!.actors).toEqual([]);

    const placeSlice = projectEntityDomainSlice(pack, state, 'place_hq', { tick: T(2, 0) }, { mode: 'current' })!;
    expect(placeSlice.occurrences.find((o) => o.occurrenceId === 'occ-anon')?.roles).toEqual(['location']);

    // collectDomainMilestoneTicks in current mode: respects maxTick and excludes anonymous actor occurrence
    const heroMilestones = collectDomainMilestoneTicks(pack, state, 'hero', { mode: 'current', maxTick: T(2, 0) });
    expect(heroMilestones.some((m) => m.kind === 'start')).toBe(true);
    expect(heroMilestones.some((m) => m.kind === 'aspect' && m.eventId === 'ev_awaken')).toBe(true);
    expect(heroMilestones.some((m) => m.eventId === 'ev_seal')).toBe(false);
    expect(heroMilestones.some((m) => m.occurrenceIds?.includes('occ-anon'))).toBe(false);

    // collectDomainMilestoneTicks in pack mode bounded by maxTick
    const packMilestones = collectDomainMilestoneTicks(pack, null, 'hero', { mode: 'pack', maxTick: T(2, 0) });
    expect(packMilestones.some((m) => m.eventId === 'ev_awaken')).toBe(true);
    expect(packMilestones.some((m) => m.eventId === 'ev_seal')).toBe(false);
  });

  it('enforces allowedRecordIds fact fallback, allowedEntityIds gating, and runtime rename time isolation', () => {
    const pack = load(makeRichPack());
    const state = reduce(pack, [
      makeBootstrap(pack),
      makeRec(2, T(1, 0), {
        recordId: 'rec-rt-create',
        kind: 'runtime_entity',
        runtimeEntities: [
          { id: 'rt.mystery', name: 'Hooded Informant', aliases: ['Informant'], kind: 'person', description: 'An unknown contact.' },
        ],
        factsSetOrUnset: [{ op: 'set', entity_id: 'hero', predicate: 'location', value: 'place_port' }],
      }),
      makeRec(3, T(1, 12), {
        recordId: 'rec-secret-move',
        visibility: { mode: 'secret', knower_ids: [] },
        factsSetOrUnset: [{ op: 'set', entity_id: 'hero', predicate: 'location', value: 'place_hq' }],
      }),
      makeRec(4, T(2, 0), {
        recordId: 'rec-rt-rename',
        renames: [{ id: 'rt.mystery', name: 'Elias Ward' }],
      }),
    ]);

    // When rec-secret-move is excluded by allowedRecordIds, hero's location falls back to rec-rt-create ('place_port')
    const blindHero = projectEntityDomainSlice(
      pack,
      state,
      'hero',
      { tick: T(2, 0) },
      { mode: 'current', allowedRecordIds: new Set(['rec-init', 'rec-rt-create', 'rec-rt-rename']) },
    )!;
    expect(blindHero.locationId).toBe('place_port');

    // allowedEntityIds returns null for excluded entity
    expect(
      projectEntityDomainSlice(pack, state, 'rival', { tick: T(2, 0) }, { mode: 'current', allowedEntityIds: new Set(['hero']) }),
    ).toBeNull();

    // Runtime entity at T(1, 6) keeps its pre-rename name ('Hooded Informant'), not future 'Elias Ward'
    const rtBefore = projectEntityDomainSlice(pack, state, 'rt.mystery', { tick: T(1, 6) }, { mode: 'current' })!;
    expect(rtBefore.name).toBe('Hooded Informant');
    expect(rtBefore.aliases).toEqual(['Informant']);

    // Runtime entity at T(2, 0) reflects the rename
    const rtAfter = projectEntityDomainSlice(pack, state, 'rt.mystery', { tick: T(2, 0) }, { mode: 'current' })!;
    expect(rtAfter.name).toBe('Elias Ward');
    expect(rtAfter.aliases).toContain('Hooded Informant');

    // mode === 'current' with null state returns null cleanly
    expect(projectEntityDomainSlice(pack, null, 'hero', { tick: T(0, 0) }, { mode: 'current' })).toBeNull();
  });
});
