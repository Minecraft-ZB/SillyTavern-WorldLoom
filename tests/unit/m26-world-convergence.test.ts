import { describe, expect, it } from 'vitest';
import {
  computeCalendarOffsetMinutes,
  detectCrossEraMismatch,
  isSyntheticConvergenceId,
  normalizeWorldKey,
  parseWorldPrefix,
  planMidGamePreMergeRecords,
  prefixId,
  sanitizeConvergenceConfig,
  summarizeWorldTimeSpan,
  validatePackText,
  weaveWorldPacks,
  worldKeyOfId,
  type CanonPack,
  type ConvergenceConfig,
  type ConvergenceLinkKind,
  type ConvergenceTiming,
} from '../../src/core';
import { lintCombat } from '../../src/core/combat/graph';
import { factAt, reduce } from '../../src/core/domain/reducer';
import { DAY, fromTick, toTick } from '../../src/core/domain/time';
import {
  computeDualTrackAlignmentPreview,
  computeEffectiveTimeRate,
  extractWorldEraClusters,
  type ConvergenceTopology,
  type DualTrackPreview,
  type WorldEraCluster,
} from '../../src/core/domain/world-convergence';
import { stateHash } from '../../src/core/runtime/replay';
import { D, makeEngine, occ, tick } from './fake';
import { demoRaw } from './helpers';

const PACK_ID_RE = /^[a-z][a-z0-9_.-]*$/;

// -------------------------------------------------------------------------------------------------
// Original Fictional World Fixtures (zero copyrighted names, 100% schema-valid)

function makeWorldPack(opts: {
  packId: string;
  title: string;
  originLabel?: string;
  combatNone?: boolean;
  startDay?: number;
  endDay?: number;
  withSubFrame?: boolean;
  withCast?: boolean;
  conflictPreds?: boolean;
}): CanonPack {
  const startDay = opts.startDay ?? 0;
  const endDay = opts.endDay ?? 6;
  const srcId = 'src-chronicle';
  const predicates: CanonPack['predicates'] = [
    { id: 'exists', description: 'Whether the entity exists.', value_type: 'boolean' },
    { id: 'alive', description: 'Whether a person is alive.', value_type: 'boolean' },
    { id: 'active', description: 'Whether an initiative is active.', value_type: 'boolean' },
    { id: 'leader', description: 'Organization leader.', value_type: 'entity_ref' },
    { id: 'members', description: 'Organization member roster.', value_type: 'entity_set' },
    ...(opts.conflictPreds
      ? [
          // Conflicts with primary's string `rank` (different value_type: number)
          { id: 'rank', description: 'Numeric tier in secondary world.', value_type: 'number' as const },
          // Conflicts with primary's unrestricted `mood` (restricted vs unrestricted)
          {
            id: 'mood',
            description: 'Restricted status enum.',
            value_type: 'string' as const,
            allowed_values: ['calm', 'alert'],
          },
          // Compatible restricted enum (both worlds restricted -> union merged without namespace)
          {
            id: 'season',
            description: 'Shared seasonal cycle.',
            value_type: 'string' as const,
            allowed_values: ['autumn', 'winter'],
          },
        ]
      : []),
  ];

  const frames: CanonPack['frames'] | undefined = opts.withSubFrame
    ? [
        {
          id: 'clock_vault',
          name: 'Vault Chronometer',
          description: 'Subterranean chronometer linked to local world time.',
          clock: {
            kind: 'linked',
            at: { day: 1, minute: 120 },
            local: '2026-04-07 02:00',
            rate: 1,
          },
        },
      ]
    : undefined;

  const combat: CanonPack['combat'] = opts.combatNone
    ? { none: 'Daily peaceful town chronicles have no combat to adjudicate.' }
    : {
        basis: 'Mechanical armor and alchemical wards obey conservation of momentum.',
        nodes: [
          {
            id: 'cb-citizen',
            kind: 'concept',
            name: 'Spire Citizen',
            gist: 'An ordinary artisan without combat training.',
            text: 'An untrained artisan who relies on evasion or shelter during unrest.',
            source_refs: [srcId],
          },
          {
            id: 'cb-warden',
            kind: 'concept',
            name: 'Clockwork Warden',
            gist: 'A disciplined patrol guard with a shock baton.',
            text: 'Trained in corridor defense and baton parries.',
            source_refs: [srcId],
          },
        ],
        links: [{ from: 'cb-warden', to: 'cb-citizen', label: 'outmatches in close quarters' }],
      };

  const heroAspects: CanonPack['entities'][number]['aspects'] | undefined = opts.combatNone
    ? undefined
    : {
        combat_style: [
          {
            from_event: null,
            start: 'Avoids brawls unless defending a workshop.',
            force: 'Uses defensive blocks rather than lethal strikes.',
            response: 'Retreats behind cover and summons wardens.',
            limit: 'Never abandons an apprentice.',
            stop: 'Disengages as soon as the threat yields.',
          },
        ],
        setting: [{ node: 'cb-citizen', label: 'is, in a fight' }],
      };

  const events: CanonPack['events'] = [
    {
      id: 'ev_past_bell',
      title: `${opts.title} Dawn Bell`,
      summary: 'The founding bell rings at dawn before the campaign opens.',
      classification: 'FREE',
      required_description: null,
      when: {
        earliest: { day: startDay, minute: 360 },
        latest: { day: startDay, minute: 360 },
        precision: 'minute',
        label: `Day ${startDay}, 06:00`,
        basis: 'editorial',
        notes: '',
      },
      entity_ids: ['hero', 'envoy', 'guild'],
      location_ids: ['citadel'],
      arc_id: 'main_arc',
      canonical_preconditions: { all: [{ fact: { entity_id: 'realm', predicate: 'exists', value: true } }] },
      outcomes: [],
      canonical_effects: [],
      visibility: { mode: 'public', knower_ids: [] },
      participation: { offer: 'when_relevant', hook: 'Hear the dawn bell.' },
      source_refs: [srcId],
      author_note: '',
    },
    {
      id: 'ev_pre_charter',
      title: `${opts.title} Charter Signed`,
      summary: 'The guild signs an inter-district charter during the early interval.',
      classification: 'SOFT',
      required_description: null,
      when: {
        earliest: { day: startDay + 1, minute: 540 },
        latest: { day: startDay + 1, minute: 600 },
        precision: 'range',
        label: `Day ${startDay + 1}, morning`,
        basis: 'editorial',
        notes: '',
      },
      entity_ids: ['hero', 'envoy', 'guild'],
      location_ids: ['citadel'],
      arc_id: 'main_arc',
      canonical_preconditions: {
        all: [
          { fact: { entity_id: 'hero', predicate: 'alive', value: true } },
          { fact: { entity_id: 'guild', predicate: 'leader', value: 'hero' } },
        ],
      },
      outcomes: [
        { entity_id: 'guild', predicate: 'active', value: true },
        { op: 'add', entity_id: 'guild', predicate: 'members', value: ['envoy'] },
      ],
      canonical_effects: [
        { op: 'set', fact: { entity_id: 'guild', predicate: 'active', value: true }, until: 'lasting' },
        { op: 'add', entity_id: 'guild', predicate: 'members', value: ['envoy'], until: 'lasting' },
        ...(opts.conflictPreds
          ? [
              { op: 'set' as const, fact: { entity_id: 'hero', predicate: 'rank', value: 7 }, until: 'lasting' as const },
              { op: 'set' as const, fact: { entity_id: 'hero', predicate: 'mood', value: 'alert' }, until: 'lasting' as const },
            ]
          : []),
      ],
      ...(opts.withCast
        ? {
            cast: [
              { entity_id: 'hero', at: { day: startDay + 1, minute: 550 }, role: 'signatory' },
              { entity_id: 'envoy', at: { day: startDay + 1, minute: 570 }, role: 'witness' },
            ],
          }
        : {}),
      visibility: { mode: 'public', knower_ids: [] },
      participation: { offer: 'when_relevant', hook: 'Attend the charter signing.' },
      source_refs: [srcId],
      author_note: '',
    },
    {
      id: 'ev_pre_hard_oath',
      title: `${opts.title} Iron Oath`,
      summary: 'A fixed constitutional oath binds the citadel leadership.',
      classification: 'HARD',
      required_description: 'The citadel council ratifies the Iron Oath at noon.',
      when: {
        earliest: { day: startDay + 1, minute: 720 },
        latest: { day: startDay + 1, minute: 720 },
        precision: 'minute',
        label: `Day ${startDay + 1}, 12:00`,
        basis: 'editorial',
        notes: '',
      },
      entity_ids: ['hero', 'envoy', 'guild'],
      location_ids: ['citadel'],
      arc_id: 'main_arc',
      canonical_preconditions: {
        all: [{ fact: { entity_id: 'guild', predicate: 'active', value: true } }],
      },
      outcomes: [{ entity_id: 'guild', predicate: 'leader', value: 'envoy' }],
      canonical_effects: [
        { op: 'set', fact: { entity_id: 'guild', predicate: 'leader', value: 'envoy' }, until: 'lasting' },
      ],
      visibility: { mode: 'public', knower_ids: [] },
      participation: { offer: 'when_relevant', hook: 'Witness the Iron Oath.' },
      source_refs: [srcId],
      author_note: '',
    },
    {
      id: 'ev_future_beacon',
      title: `${opts.title} Skyward Beacon`,
      summary: 'The grand skyward beacon illuminates on a later day.',
      classification: 'SOFT',
      required_description: null,
      when: {
        earliest: { day: startDay + 4, minute: 900 },
        latest: { day: startDay + 4, minute: 900 },
        precision: 'minute',
        label: `Day ${startDay + 4}, 15:00`,
        basis: 'editorial',
        notes: '',
      },
      entity_ids: ['envoy', 'guild'],
      location_ids: ['citadel'],
      arc_id: 'main_arc',
      canonical_preconditions: { all: [{ occurred: 'ev_pre_hard_oath' }] },
      outcomes: [],
      canonical_effects: [],
      visibility: { mode: 'public', knower_ids: [] },
      participation: { offer: 'when_relevant', hook: 'Watch the beacon ignite.' },
      source_refs: [srcId],
      author_note: '',
    },
  ];

  const pack: CanonPack = {
    schema_version: '2.0.0',
    pack_id: opts.packId,
    pack_version: '1.0.0',
    title: opts.title,
    language: 'en',
    description: `Synthetic test world ${opts.title}.`,
    calendar: {
      system: 'relative_day',
      origin_label: opts.originLabel ?? '2026-04-01',
      day_length_minutes: 1440,
      time_zone_label: `${opts.title} local time`,
      notes: '',
    },
    ...(frames ? { frames } : {}),
    coverage: {
      start: { day: startDay, minute: 300 },
      end: { day: endDay, minute: 1380 },
      notes: '',
    },
    sources: [
      {
        id: srcId,
        title: `${opts.title} Archive`,
        locator: `synthetic/${opts.packId}`,
        kind: 'example',
        notes: '',
      },
    ],
    predicates,
    entities: [
      {
        id: 'realm',
        name: `${opts.title} Realm`,
        aliases: [],
        kind: 'world',
        static_description: `The world of ${opts.title}.`,
        source_refs: [srcId],
      },
      {
        id: 'citadel',
        name: `${opts.title} Citadel`,
        aliases: [],
        kind: 'place',
        static_description: `Central district of ${opts.title}.`,
        source_refs: [srcId],
      },
      {
        id: 'hero',
        name: `${opts.title} Warden`,
        aliases: [],
        kind: 'person',
        static_description: `An artisan coordinator in ${opts.title}.`,
        source_refs: [srcId],
        ...(heroAspects ? { aspects: heroAspects } : {}),
      },
      {
        id: 'envoy',
        name: `${opts.title} Envoy`,
        aliases: [],
        kind: 'person',
        static_description: `A traveling messenger of ${opts.title}.`,
        source_refs: [srcId],
        ...(heroAspects ? { aspects: heroAspects } : {}),
      },
      {
        id: 'guild',
        name: `${opts.title} Guild`,
        aliases: [],
        kind: 'organization',
        static_description: `The civic guild of ${opts.title}.`,
        source_refs: [srcId],
      },
    ],
    initial_state: {
      at: { day: startDay, minute: 300 },
      facts: [
        { fact: { entity_id: 'realm', predicate: 'exists', value: true }, source_refs: [srcId], note: '' },
        { fact: { entity_id: 'hero', predicate: 'alive', value: true }, source_refs: [srcId], note: '' },
        { fact: { entity_id: 'envoy', predicate: 'alive', value: true }, source_refs: [srcId], note: '' },
        { fact: { entity_id: 'guild', predicate: 'active', value: false }, source_refs: [srcId], note: '' },
        { fact: { entity_id: 'guild', predicate: 'leader', value: 'hero' }, source_refs: [srcId], note: '' },
        { fact: { entity_id: 'guild', predicate: 'members', value: ['hero'] }, source_refs: [srcId], note: '' },
        ...(opts.conflictPreds
          ? [
              { fact: { entity_id: 'hero', predicate: 'rank', value: 3 }, source_refs: [srcId], note: '' },
              { fact: { entity_id: 'hero', predicate: 'mood', value: 'calm' }, source_refs: [srcId], note: '' },
              { fact: { entity_id: 'realm', predicate: 'season', value: 'autumn' }, source_refs: [srcId], note: '' },
            ]
          : []),
      ],
    },
    arcs: [
      {
        id: 'main_arc',
        title: `${opts.title} Main Arc`,
        summary: 'Primary synthetic storyline.',
        event_ids: ['ev_past_bell', 'ev_pre_charter', 'ev_pre_hard_oath', 'ev_future_beacon'],
      },
    ],
    events,
    edges: [
      {
        id: 'edge_charter_oath',
        from: 'ev_pre_charter',
        to: 'ev_pre_hard_oath',
        relation: 'enables',
        basis: 'editorial',
        source_refs: [srcId],
        note: 'Charter enables oath.',
      },
      {
        id: 'edge_oath_beacon',
        from: 'ev_pre_hard_oath',
        to: 'ev_future_beacon',
        relation: 'precedes',
        basis: 'editorial',
        source_refs: [srcId],
        note: 'Oath precedes beacon.',
      },
    ],
    combat,
  };

  // Sanity guard: every test fixture itself is a valid CanonPack before weaving
  const check = validatePackText(JSON.stringify(pack));
  if (!check.ok) {
    throw new Error(`Invalid test fixture ${opts.packId}: ${JSON.stringify(check.errors)}`);
  }
  return pack;
}

// -------------------------------------------------------------------------------------------------
// 1. Key / Prefix Pure Helpers

describe('M26 world-convergence key & prefix helpers', () => {
  it('sanitizes invalid/reserved world keys via normalizeWorldKey and preserves valid secondary keys', () => {
    expect(normalizeWorldKey('spire', 1)).toBe('spire');
    expect(normalizeWorldKey('Spire-World_09!!', 1)).toBe('spireworld09');
    expect(normalizeWorldKey('ABCDEFGHIJKLMNO', 2)).toBe('abcdefghijkl'); // capped at 12 chars
    expect(normalizeWorldKey('x', 3)).toBe('x3'); // single-char padded with fallbackIdx
    expect(normalizeWorldKey('', 4)).toBe('w4');
    expect(normalizeWorldKey('###中文###', 2)).toBe('w2');
    // Reserved secondary keys must fall back cleanly
    expect(normalizeWorldKey('main', 2)).toBe('w2');
    expect(normalizeWorldKey('conv', 3)).toBe('w3');
    expect(normalizeWorldKey('cross', 4)).toBe('w4');
    expect(normalizeWorldKey('MAIN', 5)).toBe('w5');
    for (const sample of ['spire', '', 'a', 'main', 'conv', 'cross', '$$$', 'LongWorldKey12345']) {
      const k = normalizeWorldKey(sample, 2);
      expect(k).toMatch(/^[a-z0-9]{2,12}$/);
      expect(['main', 'conv', 'cross']).not.toContain(k);
    }
  });

  it('keeps World 0 IDs unprefixed and prefixes secondary IDs conforming to $defs/id', () => {
    expect(prefixId('main', 'mira', true)).toBe('mira');
    expect(prefixId('spire', 'conflict-begins', true)).toBe('conflict-begins');

    const sec1 = prefixId('spire', 'mira', false);
    const sec2 = prefixId('vale', 'conflict-begins.v2', false);
    const secDirty = prefixId('main', 'Bad ID/With Spaces!', false);
    const secSynthKey = prefixId('conv', '999-weird', false);

    expect(sec1).toBe('w_spire__mira');
    expect(sec2).toBe('w_vale__conflict-begins.v2');
    expect(secDirty).toMatch(/^w_w1__/);
    expect(secSynthKey).toMatch(/^w_w1__/);
    for (const id of [sec1, sec2, secDirty, secSynthKey]) {
      expect(id).toMatch(PACK_ID_RE);
    }
  });

  it('parses world prefixes, identifies synthetic IDs, and resolves worldKeyOfId accurately', () => {
    expect(parseWorldPrefix('mira')).toBeNull();
    expect(parseWorldPrefix('w_a__too_short')).toBeNull();
    expect(parseWorldPrefix('w_spire__hero')).toEqual({
      worldKey: 'spire',
      origId: 'hero',
      synthetic: false,
    });
    expect(parseWorldPrefix('w_conv__link_l1')).toEqual({
      worldKey: 'conv',
      origId: 'link_l1',
      synthetic: true,
    });

    expect(isSyntheticConvergenceId('w_conv__nexus')).toBe(true);
    expect(isSyntheticConvergenceId('w_conv__link_alpha')).toBe(true);
    expect(isSyntheticConvergenceId('w_spire__hero')).toBe(false);
    expect(isSyntheticConvergenceId('mira')).toBe(false);

    const cfg: ConvergenceConfig = {
      version: 1,
      worlds: [
        {
          worldKey: 'harbor',
          isPrimary: true,
          label: 'Harbor',
          packId: 'demo-harbor',
          packVersion: '1.0.0',
          colorHex: '#38bdf8',
          calendarAlign: { mode: 'same_origin' },
          offsetMinutes: 0,
        },
        {
          worldKey: 'spire',
          isPrimary: false,
          label: 'Spire',
          packId: 'clockwork-spire',
          packVersion: '1.0.0',
          colorHex: '#fb923c',
          calendarAlign: { mode: 'same_origin' },
          offsetMinutes: 0,
        },
      ],
      links: [],
    };
    expect(worldKeyOfId('mira')).toBe('main');
    expect(worldKeyOfId('mira', cfg)).toBe('harbor');
    expect(worldKeyOfId('w_spire__hero', cfg)).toBe('spire');
    expect(worldKeyOfId('w_conv__link_1', cfg)).toBe('cross');
    // Unregistered prefix falls back to primary when config is provided
    expect(worldKeyOfId('w_ghost__hero', cfg)).toBe('harbor');
    expect(worldKeyOfId('w_ghost__hero')).toBe('ghost');
  });
});

// -------------------------------------------------------------------------------------------------
// 2. Multi-World Pack Weaver (`weaveWorldPacks`)

describe('M26 weaveWorldPacks multi-world weaving', () => {
  it('weaves 2, 3, and 4 worlds with zero primary prefix, full secondary prefixing, and 0 validatePackText errors', () => {
    const primary = demoRaw();
    const wB = makeWorldPack({ packId: 'spire-pack', title: 'Clockwork Spire' });
    const wC = makeWorldPack({ packId: 'vale-pack', title: 'Verdant Vale', combatNone: true });
    const wD = makeWorldPack({ packId: 'astral-pack', title: 'Astral Bastion' });

    const cases = [
      { count: 2, worlds: [{ isPrimary: true, pack: primary }, { worldKey: 'spire', isPrimary: false, pack: wB }] },
      {
        count: 3,
        worlds: [
          { isPrimary: true, pack: primary },
          { worldKey: 'spire', isPrimary: false, pack: wB },
          { worldKey: 'vale', isPrimary: false, pack: wC },
        ],
      },
      {
        count: 4,
        worlds: [
          { isPrimary: true, pack: primary },
          { worldKey: 'spire', isPrimary: false, pack: wB },
          { worldKey: 'vale', isPrimary: false, pack: wC },
          { worldKey: 'astral', isPrimary: false, pack: wD },
        ],
      },
    ];

    for (const c of cases) {
      const res = weaveWorldPacks(c.worlds);
      expect(res.ok).toBe(true);
      expect(res.errors).toEqual([]);
      expect(res.pack).toBeDefined();
      expect(res.packText).toBeDefined();
      expect(res.config?.worlds).toHaveLength(c.count);

      // Re-validate serialized packText directly via validatePackText -> 0 errors
      const check = validatePackText(res.packText!);
      expect(check.ok).toBe(true);
      expect(check.errors).toEqual([]);

      const entityIds = new Set(res.pack!.entities.map((e) => e.id));
      const eventIds = new Set(res.pack!.events.map((e) => e.id));
      const predIds = new Set(res.pack!.predicates.map((p) => p.id));

      // World 0: all entities, events, predicates keep exact original IDs
      for (const e of primary.entities) expect(entityIds.has(e.id)).toBe(true);
      for (const ev of primary.events) expect(eventIds.has(ev.id)).toBe(true);
      for (const p of primary.predicates) expect(predIds.has(p.id)).toBe(true);

      // World 1..N-1: every entity and event is prefixed with w_<key>__ and valid
      for (const sec of c.worlds.slice(1)) {
        const wk = sec.worldKey!;
        expect(res.idMaps?.[wk]).toBeDefined();
        for (const e of sec.pack.entities) {
          const prefixed = `w_${wk}__${e.id}`;
          expect(prefixed).toMatch(PACK_ID_RE);
          expect(entityIds.has(prefixed)).toBe(true);
          expect(res.idMaps![wk].entities[e.id]).toBe(prefixed);
        }
        for (const ev of sec.pack.events) {
          const prefixed = `w_${wk}__${ev.id}`;
          expect(prefixed).toMatch(PACK_ID_RE);
          expect(eventIds.has(prefixed)).toBe(true);
          expect(res.idMaps![wk].events[ev.id]).toBe(prefixed);
        }
      }
    }

    // Guard: > 8 worlds or != 1 primary rejected cleanly (M27 expanded max worlds from 4 to 8)
    expect(
      weaveWorldPacks([
        { isPrimary: true, pack: primary },
        { worldKey: 'w2', isPrimary: false, pack: wB },
        { worldKey: 'w3', isPrimary: false, pack: wC },
        { worldKey: 'w4', isPrimary: false, pack: wD },
        { worldKey: 'w5', isPrimary: false, pack: wB },
        { worldKey: 'w6', isPrimary: false, pack: wC },
        { worldKey: 'w7', isPrimary: false, pack: wD },
        { worldKey: 'w8', isPrimary: false, pack: wB },
        { worldKey: 'w9', isPrimary: false, pack: wC },
      ]).ok,
    ).toBe(false);
    expect(weaveWorldPacks([{ isPrimary: false, pack: primary }]).ok).toBe(false);
  });

  it('synthesizes canonical 照常人 combat_style when weaving combat world with combat.none slice-of-life world (lintCombat 0 error)', () => {
    const combatPrimary = demoRaw();
    const dailyWorld = makeWorldPack({ packId: 'daily-vale', title: 'Quiet Vale', combatNone: true });
    expect(dailyWorld.combat.none).toBeTruthy();
    expect(dailyWorld.entities.find((e) => e.id === 'hero')?.aspects?.combat_style).toBeUndefined();

    const res = weaveWorldPacks([
      { isPrimary: true, pack: combatPrimary },
      { worldKey: 'vale', isPrimary: false, pack: dailyWorld },
    ]);
    expect(res.ok).toBe(true);
    expect(res.pack!.combat.none).toBeUndefined();
    expect(res.pack!.combat.basis).toBeTruthy();
    expect((res.pack!.combat.nodes || []).length).toBeGreaterThan(0);

    // Every person from the combat.none world now carries canonical 照常人 combat_style
    const valePeople = res.pack!.entities.filter((e) => e.kind === 'person' && e.id.startsWith('w_vale__'));
    expect(valePeople.length).toBe(2);
    for (const p of valePeople) {
      const style = p.aspects?.combat_style;
      expect(style).toBeDefined();
      expect(style!.length).toBeGreaterThan(0);
      expect(style![0]).toMatchObject({
        from_event: null,
        start: '照常人',
        force: '照常人',
        response: '照常人',
        limit: '照常人',
        stop: '照常人',
      });
    }

    // lintCombat reports 0 errors
    const combatErrors: string[] = [];
    const combatWarnings: string[] = [];
    lintCombat(
      res.pack!,
      (p, m) => combatErrors.push(`${p}: ${m}`),
      (p, m) => combatWarnings.push(`${p}: ${m}`),
    );
    expect(combatErrors).toEqual([]);

    // Sanity: weaving two combat.none worlds stays combat.none
    const dailyA = makeWorldPack({ packId: 'daily-a', title: 'Town A', combatNone: true });
    const dailyB = makeWorldPack({ packId: 'daily-b', title: 'Town B', combatNone: true });
    const pureDaily = weaveWorldPacks([
      { isPrimary: true, pack: dailyA },
      { worldKey: 'townb', isPrimary: false, pack: dailyB },
    ]);
    expect(pureDaily.ok).toBe(true);
    expect(pureDaily.pack!.combat.none).toBeTruthy();
  });

  it('namespaces conflicting predicates and remaps entity_ref / entity_set values across facts, preconditions, outcomes, and effects', () => {
    const primary = demoRaw();
    primary.predicates.push(
      { id: 'rank', description: 'String rank title.', value_type: 'string', allowed_values: ['novice', 'master'] },
      { id: 'mood', description: 'Unrestricted mood text.', value_type: 'string' },
      { id: 'season', description: 'Seasonal cycle.', value_type: 'string', allowed_values: ['spring', 'summer'] },
      { id: 'leader', description: 'Org leader.', value_type: 'entity_ref' },
      { id: 'members', description: 'Org members.', value_type: 'entity_set' },
    );
    const secondary = makeWorldPack({
      packId: 'conflict-spire',
      title: 'Conflict Spire',
      conflictPreds: true,
    });

    const res = weaveWorldPacks([
      { isPrimary: true, pack: primary },
      { worldKey: 'spire', isPrimary: false, pack: secondary },
    ]);
    expect(res.ok).toBe(true);
    expect(validatePackText(res.packText!).ok).toBe(true);

    const predById = new Map(res.pack!.predicates.map((p) => [p.id, p]));
    // 1. Conflicting value_type (`rank`: string vs number) -> auto-namespaced
    expect(predById.get('rank')?.value_type).toBe('string');
    expect(predById.get('w_spire__rank')?.value_type).toBe('number');
    expect(res.idMaps!.spire.predicates.rank).toBe('w_spire__rank');

    // 2. Conflicting restriction (`mood`: unrestricted vs allowed_values) -> auto-namespaced
    expect(predById.get('mood')?.allowed_values).toBeUndefined();
    expect(predById.get('w_spire__mood')?.allowed_values).toEqual(['calm', 'alert']);
    expect(res.idMaps!.spire.predicates.mood).toBe('w_spire__mood');

    // 3. Compatible restricted enums (`season`) -> merged allowed_values without namespace
    expect(predById.get('w_spire__season')).toBeUndefined();
    expect(predById.get('season')?.allowed_values).toEqual(['spring', 'summer', 'autumn', 'winter']);
    expect(res.idMaps!.spire.predicates.season).toBe('season');

    // 4. entity_ref & entity_set fact values remapped in initial_state, preconditions, outcomes & effects
    const initLeader = res.pack!.initial_state.facts.find(
      (f) => f.fact.entity_id === 'w_spire__guild' && f.fact.predicate === 'leader',
    );
    const initMembers = res.pack!.initial_state.facts.find(
      (f) => f.fact.entity_id === 'w_spire__guild' && f.fact.predicate === 'members',
    );
    const initRank = res.pack!.initial_state.facts.find(
      (f) => f.fact.entity_id === 'w_spire__hero' && f.fact.predicate === 'w_spire__rank',
    );
    expect(initLeader?.fact.value).toBe('w_spire__hero');
    expect(initMembers?.fact.value).toEqual(['w_spire__hero']);
    expect(initRank?.fact.value).toBe(3);

    const charterEv = res.pack!.events.find((e) => e.id === 'w_spire__ev_pre_charter')!;
    const preconds = 'all' in charterEv.canonical_preconditions ? charterEv.canonical_preconditions.all : [];
    expect(preconds).toContainEqual({
      fact: { entity_id: 'w_spire__guild', predicate: 'leader', value: 'w_spire__hero' },
    });
    expect(charterEv.outcomes).toContainEqual({
      op: 'add',
      entity_id: 'w_spire__guild',
      predicate: 'members',
      value: ['w_spire__envoy'],
    });
    expect(charterEv.canonical_effects).toContainEqual({
      op: 'add',
      entity_id: 'w_spire__guild',
      predicate: 'members',
      value: ['w_spire__envoy'],
      until: 'lasting',
    });
    expect(charterEv.canonical_effects).toContainEqual({
      op: 'set',
      fact: { entity_id: 'w_spire__hero', predicate: 'w_spire__rank', value: 7 },
      until: 'lasting',
    });
    expect(charterEv.canonical_effects).toContainEqual({
      op: 'set',
      fact: { entity_id: 'w_spire__hero', predicate: 'w_spire__mood', value: 'alert' },
      until: 'lasting',
    });

    const oathEv = res.pack!.events.find((e) => e.id === 'w_spire__ev_pre_hard_oath')!;
    expect(oathEv.outcomes).toContainEqual({
      entity_id: 'w_spire__guild',
      predicate: 'leader',
      value: 'w_spire__envoy',
    });
  });

  it('aligns multiple calendars (same_origin, day_offset, anchor_tick), shifts event/cast/frame times, registers main_frame, and recalculates coverage', () => {
    const primary = demoRaw();
    primary.calendar.origin_label = '2026-04-01';

    const secondary = makeWorldPack({
      packId: 'cal-spire',
      title: 'Chrono Spire',
      originLabel: '2026-04-06', // +5 days relative to 2026-04-01
      withSubFrame: true,
      withCast: true,
    });
    const origCharter = secondary.events.find((e) => e.id === 'ev_pre_charter')!;
    const origEarliest = toTick(origCharter.when.earliest!);
    const origLatest = toTick(origCharter.when.latest!);
    const origCastAt = toTick(origCharter.cast![0].at);
    const origSubFrameAt = toTick((secondary.frames![0].clock as { kind: 'linked'; at: { day: number; minute: number } }).at);

    // 1. same_origin: 2026-04-06 vs 2026-04-01 => +5 * 1440 = +7200 min
    expect(computeCalendarOffsetMinutes(primary, secondary, { mode: 'same_origin' })).toBe(5 * DAY);
    const resSame = weaveWorldPacks([
      { isPrimary: true, pack: primary },
      { worldKey: 'spire', isPrimary: false, pack: secondary, calendarAlign: { mode: 'same_origin' } },
    ]);
    expect(resSame.ok).toBe(true);
    expect(validatePackText(resSame.packText!).ok).toBe(true);
    const sameEv = resSame.pack!.events.find((e) => e.id === 'w_spire__ev_pre_charter')!;
    expect(toTick(sameEv.when.earliest!)).toBe(origEarliest + 5 * DAY);
    expect(toTick(sameEv.when.latest!)).toBe(origLatest + 5 * DAY);
    expect(toTick(sameEv.cast![0].at)).toBe(origCastAt + 5 * DAY);
    const sameSubFrame = resSame.pack!.frames!.find((f) => f.id === 'w_spire__clock_vault')!;
    expect(sameSubFrame.clock.kind === 'linked' ? toTick(sameSubFrame.clock.at) : -1).toBe(origSubFrameAt + 5 * DAY);
    const sameMainFrame = resSame.pack!.frames!.find((f) => f.id === 'w_spire__main_frame')!;
    expect(sameMainFrame).toBeDefined();
    expect(sameMainFrame.clock.kind).toBe('linked');
    if (sameMainFrame.clock.kind === 'linked') {
      expect(toTick(sameMainFrame.clock.at)).toBe(5 * DAY);
    }
    expect(resSame.pack!.entities.find((e) => e.id === 'w_spire__citadel')?.frame_id).toBe('w_spire__main_frame');

    // 2. day_offset: negative -3 days (-4320 min) pulls unified coverage.start & initial_state.at earlier than primary!
    expect(computeCalendarOffsetMinutes(primary, secondary, { mode: 'day_offset', dayOffset: -3 })).toBe(-3 * DAY);
    const resOffset = weaveWorldPacks([
      { isPrimary: true, pack: primary },
      { worldKey: 'spire', isPrimary: false, pack: secondary, calendarAlign: { mode: 'day_offset', dayOffset: -3 } },
    ]);
    expect(resOffset.ok).toBe(true);
    expect(validatePackText(resOffset.packText!).ok).toBe(true);
    const offEv = resOffset.pack!.events.find((e) => e.id === 'w_spire__ev_pre_charter')!;
    expect(toTick(offEv.when.earliest!)).toBe(origEarliest - 3 * DAY);
    expect(toTick(offEv.when.latest!)).toBe(origLatest - 3 * DAY);
    expect(toTick(offEv.cast![0].at)).toBe(origCastAt - 3 * DAY);
    const offSubFrame = resOffset.pack!.frames!.find((f) => f.id === 'w_spire__clock_vault')!;
    expect(offSubFrame.clock.kind === 'linked' ? toTick(offSubFrame.clock.at) : -1).toBe(origSubFrameAt - 3 * DAY);
    const expectedStart = toTick(secondary.coverage.start) - 3 * DAY;
    expect(toTick(resOffset.pack!.coverage.start)).toBe(expectedStart);
    expect(resOffset.pack!.initial_state.at).toEqual(fromTick(expectedStart));

    // 3. anchor_tick: align secondary Day 1 09:00 (1980) onto primary Day 3 12:00 (5040) => +3060 min
    const expectedAnchorOffset = tick(3, 12) - tick(1, 9);
    expect(
      computeCalendarOffsetMinutes(primary, secondary, {
        mode: 'anchor_tick',
        anchorPrimaryTick: tick(3, 12),
        anchorSecondaryTick: tick(1, 9),
      }),
    ).toBe(expectedAnchorOffset);
    const resAnchor = weaveWorldPacks([
      { isPrimary: true, pack: primary },
      {
        worldKey: 'spire',
        isPrimary: false,
        pack: secondary,
        calendarAlign: {
          mode: 'anchor_tick',
          anchorPrimaryTick: tick(3, 12),
          anchorSecondaryTick: tick(1, 9),
        },
      },
    ]);
    expect(resAnchor.ok).toBe(true);
    expect(validatePackText(resAnchor.packText!).ok).toBe(true);
    const ancEv = resAnchor.pack!.events.find((e) => e.id === 'w_spire__ev_pre_charter')!;
    expect(toTick(ancEv.when.earliest!)).toBe(origEarliest + expectedAnchorOffset);
    expect(toTick(ancEv.cast![0].at)).toBe(origCastAt + expectedAnchorOffset);
    const ancMainFrame = resAnchor.pack!.frames!.find((f) => f.id === 'w_spire__main_frame')!;
    expect(ancMainFrame.clock.kind === 'linked' ? toTick(ancMainFrame.clock.at) : -1).toBe(expectedAnchorOffset);
  });

  it('supports all 3 link kinds x 3 timings + omenSpanMinutes + splitAtTick with bit-identical determinism', () => {
    const primary = demoRaw();
    const secondary = makeWorldPack({ packId: 'topo-spire', title: 'Topology Spire' });
    const kinds: ConvergenceLinkKind[] = ['full_merge', 'bridge_portal', 'high_tier_leak'];
    const timings: ConvergenceTiming[] = ['past', 'present', 'future'];

    for (const kind of kinds) {
      for (const timing of timings) {
        const atTick = timing === 'past' ? tick(0, 6) : timing === 'present' ? tick(2, 12) : tick(4, 12);
        const splitAtTick = tick(5, 12);
        const inputs = [
          { isPrimary: true, pack: primary, label: 'Harbor' },
          { worldKey: 'spire', isPrimary: false, pack: secondary, label: 'Spire', splitAtTick },
        ];
        const links = [
          {
            id: `link_${kind}_${timing}`,
            kind,
            fromWorldKey: 'main',
            toWorldKey: 'spire',
            timing,
            atTick,
            omenSpanMinutes: 180,
            anchors: [
              { worldKey: 'main', entityId: 'harbor' },
              { worldKey: 'spire', entityId: 'citadel' },
            ],
          },
        ];

        const r1 = weaveWorldPacks(inputs, links);
        const r2 = weaveWorldPacks(inputs, links);

        expect(r1.ok).toBe(true);
        expect(r2.ok).toBe(true);
        // Bit-identical determinism across repeat invocations
        expect(r1.packText).toBe(r2.packText);
        expect(JSON.stringify(r1.config)).toBe(JSON.stringify(r2.config));
        expect(validatePackText(r1.packText!).ok).toBe(true);

        const cfgLink = r1.config!.links[0];
        expect(cfgLink.kind).toBe(kind);
        expect(cfgLink.timing).toBe(timing);
        expect(cfgLink.eventId).toMatch(/^w_conv__link_/);
        expect(cfgLink.omenEventId).toMatch(/^w_conv__omen_/);
        expect(r1.config!.splitEvents?.spire).toMatch(/^w_conv__split_spire/);

        const linkEv = r1.pack!.events.find((e) => e.id === cfgLink.eventId)!;
        const omenEv = r1.pack!.events.find((e) => e.id === cfgLink.omenEventId)!;
        const splitEv = r1.pack!.events.find((e) => e.id === r1.config!.splitEvents!.spire)!;
        expect(linkEv).toBeDefined();
        expect(omenEv).toBeDefined();
        expect(splitEv).toBeDefined();

        // Classification matrix
        const expectedCls =
          kind === 'full_merge'
            ? 'HARD'
            : kind === 'bridge_portal'
              ? timing === 'future'
                ? 'SOFT'
                : 'HARD'
              : 'SOFT';
        expect(linkEv.classification).toBe(expectedCls);
        expect(omenEv.classification).toBe('SOFT');
        expect(splitEv.classification).toBe('SOFT');

        // Omen window & precedes edge
        expect(toTick(omenEv.when.earliest!)).toBe(atTick - 180);
        expect(toTick(omenEv.when.latest!)).toBe(atTick);
        expect(toTick(linkEv.when.earliest!)).toBe(atTick);
        expect(toTick(splitEv.when.earliest!)).toBe(splitAtTick);
        expect(
          r1.pack!.edges.some((ed) => ed.from === omenEv.id && ed.to === linkEv.id && ed.relation === 'precedes'),
        ).toBe(true);
      }
    }
  });
});

// -------------------------------------------------------------------------------------------------
// 3. Pre-Merge Historical Settling Planner (`planMidGamePreMergeRecords`)

describe('M26 planMidGamePreMergeRecords deterministic pre-merge settling', () => {
  it('settles strictly secondary-world events in (startTick, mergeTick], leaving primary, past, and future untouched', () => {
    const primary = demoRaw();
    const secondary = makeWorldPack({ packId: 'premerge-spire', title: 'Premerge Spire' });
    const woven = weaveWorldPacks([
      { isPrimary: true, pack: primary },
      { worldKey: 'spire', isPrimary: false, pack: secondary },
    ]);
    expect(woven.ok).toBe(true);
    const loaded = woven.loaded!;

    // startTick = Day 0 08:00 (480):
    // - ev_past_bell is Day 0 06:00 (360 <= startTick) -> handled by bootstrap, NOT pre-merge
    // - ev_pre_charter is Day 1 09:00..10:00 (1980..2040) -> strictly in (startTick, mergeTick] -> MUST settle
    // - ev_pre_hard_oath is Day 1 12:00 (2160) -> strictly in (startTick, mergeTick] -> MUST settle
    // - ev_future_beacon is Day 4 15:00 (6660 > mergeTick) -> future -> MUST NOT settle
    // - Primary events medic-ambush (Day 1 10:00) & council-broadcast (Day 1 12:00) -> primary world -> MUST NOT touch
    const startTick = tick(0, 8);
    const mergeTick = tick(2, 0);

    const plan1 = planMidGamePreMergeRecords(loaded, 'spire', startTick, mergeTick);
    const plan2 = planMidGamePreMergeRecords(loaded, 'spire', startTick, mergeTick);

    expect(JSON.stringify(plan1)).toBe(JSON.stringify(plan2));
    expect(plan1.map((r) => r.packEventId)).toEqual([
      'w_spire__ev_pre_charter',
      'w_spire__ev_pre_hard_oath',
    ]);
    for (const r of plan1) {
      expect(r.recordId).toMatch(/^rec_conv_spire_w_spire__/);
      expect(r.evidenceKind).toBe('bootstrap');
      expect(r.summary.startsWith('[pre-merge] ')).toBe(true);
      expect(r.occurrences?.[0]?.occurrenceId).toMatch(/^occ_conv_spire_w_spire__/);
    }

    // Boundary & reserved key guards
    expect(planMidGamePreMergeRecords(loaded, 'main', startTick, mergeTick)).toEqual([]);
    expect(planMidGamePreMergeRecords(loaded, 'conv', startTick, mergeTick)).toEqual([]);
    expect(planMidGamePreMergeRecords(loaded, 'spire', mergeTick, startTick)).toEqual([]);
    expect(planMidGamePreMergeRecords(loaded, 'spire', startTick, startTick)).toEqual([]);
  });
});

// -------------------------------------------------------------------------------------------------
// 4. CanonEngine End-to-End Integration (Zero Real Network / Model Calls)

describe('M26 CanonEngine convergence integration, backup sanitization & mid-game merge rollback', () => {
  it('keeps single-world stateHash zero-drift and getConvergence() === null', async () => {
    const rawText = JSON.stringify(demoRaw());
    const { engine, host, model } = makeEngine();
    host.chat = [];
    await engine.bind(rawText, { startTick: tick(0, 8), mode: 'new', originDate: { y: 2026, m: 4, d: 1 } });
    await engine.reconcile('init', { allowModel: false });

    expect(model.calls).toHaveLength(0);
    expect(engine.getConvergence()).toBeNull();
    expect(engine.campaign()!.convergence).toBeUndefined();

    const hashBefore = stateHash(engine.current!.replay.state);
    const backup = engine.exportBackup();
    expect(JSON.parse(backup).campaign.convergence).toBeUndefined();

    const { engine: engine2, host: host2, model: model2 } = makeEngine();
    host2.chat = [];
    await engine2.importBackup(backup);
    expect(model2.calls).toHaveLength(0);
    expect(engine2.getConvergence()).toBeNull();
    expect(stateHash(engine2.current!.replay.state)).toBe(hashBefore);

    // Direct domain reduce parity check
    const loaded = validatePackText(rawText).loaded!;
    const directState = reduce(
      loaded,
      engine.current!.replay.ledger,
    );
    expect(stateHash(directState)).toBe(hashBefore);
  });

  it('persists convergence on new bind and sanitizes dirty convergence payloads on importBackup', async () => {
    const primary = demoRaw();
    const secondary = makeWorldPack({ packId: 'bind-spire', title: 'Bind Spire' });
    const woven = weaveWorldPacks(
      [
        { isPrimary: true, pack: primary, label: 'Harbor' },
        { worldKey: 'spire', isPrimary: false, pack: secondary, label: 'Spire' },
      ],
      [
        {
          id: 'link_bridge',
          kind: 'bridge_portal',
          fromWorldKey: 'main',
          toWorldKey: 'spire',
          timing: 'future',
          atTick: tick(3, 10),
        },
      ],
    );
    expect(woven.ok).toBe(true);

    const { engine, host, model } = makeEngine();
    host.chat = [];
    await engine.bind(woven.packText!, {
      startTick: tick(0, 8),
      mode: 'new',
      convergence: woven.config!,
    });
    await engine.reconcile('init', { allowModel: false });
    expect(model.calls).toHaveLength(0);

    const savedConv = engine.getConvergence();
    expect(savedConv).not.toBeNull();
    expect(savedConv!.worlds.map((w) => w.worldKey)).toEqual(['main', 'spire']);
    expect(savedConv!.links).toHaveLength(1);
    expect(savedConv!.links[0].kind).toBe('bridge_portal');

    // Inject dirty fields into exported backup and verify importBackup cleans them deterministically
    const backupObj = JSON.parse(engine.exportBackup());
    backupObj.campaign.convergence.worlds[1].isPrimary = true; // duplicate primary flag
    backupObj.campaign.convergence.worlds[1].colorHex = 'not-a-hex'; // invalid color
    backupObj.campaign.convergence.links.push(
      { id: 'bad_kind', kind: 'teleport_hack', fromWorldKey: 'main', toWorldKey: 'spire', timing: 'present', atTick: 999 },
      { id: 'bad_tick', kind: 'full_merge', fromWorldKey: 'main', toWorldKey: 'spire', timing: 'present', atTick: null },
      { id: 'bad_target', kind: 'full_merge', fromWorldKey: 'main', toWorldKey: 'ghost', timing: 'present', atTick: 1200 },
    );

    const { engine: restored, host: restoredHost, model: restoredModel } = makeEngine();
    restoredHost.chat = [];
    await restored.importBackup(JSON.stringify(backupObj));
    expect(restoredModel.calls).toHaveLength(0);

    const cleaned = restored.getConvergence();
    expect(cleaned).not.toBeNull();
    expect(cleaned!.worlds.filter((w) => w.isPrimary)).toHaveLength(1);
    expect(cleaned!.worlds[0].worldKey).toBe('main');
    expect(cleaned!.worlds[1].isPrimary).toBe(false);
    expect(cleaned!.worlds[1].colorHex).toMatch(/^#[0-9a-fA-F]{3,8}$/);
    // All 3 dirty links stripped, original valid link preserved
    expect(cleaned!.links).toHaveLength(1);
    expect(cleaned!.links[0].id).toBe('link_bridge');

    // Completely broken convergence payload is dropped cleanly
    expect(sanitizeConvergenceConfig({ worlds: [] })).toBeUndefined();
    const brokenBackup = JSON.parse(engine.exportBackup());
    brokenBackup.campaign.convergence = { worlds: [] };
    const { engine: restoredEmpty, host: restoredEmptyHost } = makeEngine();
    restoredEmptyHost.chat = [];
    await restoredEmpty.importBackup(JSON.stringify(brokenBackup));
    expect(restoredEmpty.getConvergence()).toBeNull();
  });

  it('mid-game applyConvergence merges World B with 0 model calls, re-verifies prior floors, pre-settles (startTick, mergeTick], and rolls back 100% on anchor floor delete/edit/swipe', async () => {
    const primary = demoRaw();
    const secondary = makeWorldPack({ packId: 'midgame-spire', title: 'Midgame Spire' });
    const startTick = tick(0, 8);
    const mergeTick = tick(2, 0);

    // 1. Start single-world primary campaign and play a scripted turn producing records + stateClaims
    const { engine, host, model } = makeEngine();
    await engine.bind(JSON.stringify(primary), {
      startTick,
      mode: 'new',
      originDate: { y: 2026, m: 4, d: 1 },
    });
    await engine.reconcile('init', { allowModel: true });

    model.draft('At dusk on Day 1, Mira is still tending the harbor pier while patrols check the lanterns.');
    model.on('evaluate', null, {
      scene_end: { lo: D(1, 8, 0), hi: D(1, 8, 0), precision: 'minute' },
      state_claims: [
        { entity_id: 'mira', predicate: 'alive', value: true, quote: 'Mira is still tending' },
      ],
      occurrences: [
        occ('o1', 'Harbor Dusk Watch', 'Mira is still tending', {
          account: 'Mira tended the harbor pier.',
          actors: ['mira'],
          locations: ['harbor'],
        }),
      ],
      scene_entities: ['mira', 'harbor'],
    });
    host.addUser('I walk down to the harbor pier to check on Mira.');
    const turnOk = await engine.runOperation('normal');
    expect(turnOk).toBe(true);
    expect(engine.current!.replay.issue).toBeNull();
    const appliedBeforeMerge = engine.current!.replay.applied.length;
    expect(appliedBeforeMerge).toBeGreaterThanOrEqual(2);

    // Confirm the committed GM floor carries both records and stateClaims
    const transcriptBefore = host.readTranscript();
    const anchorEntry = transcriptBefore[transcriptBefore.length - 1];
    expect(anchorEntry.role).toBe('gm');
    const anchorInterp = engine.current!.replay.applied[engine.current!.replay.applied.length - 1].interp;
    expect(anchorInterp.records.length).toBeGreaterThan(0);
    expect(anchorInterp.stateClaims.length).toBeGreaterThan(0);

    // 2. Weave primary + secondary and call applyConvergence mid-game at mergeTick
    const woven = weaveWorldPacks(
      [
        { isPrimary: true, pack: primary, label: 'Harbor' },
        { worldKey: 'spire', isPrimary: false, pack: secondary, label: 'Spire', enteredAtTick: mergeTick },
      ],
      [
        {
          id: 'mid_merge_1',
          kind: 'full_merge',
          fromWorldKey: 'main',
          toWorldKey: 'spire',
          timing: 'present',
          atTick: mergeTick,
          omenSpanMinutes: 120,
        },
      ],
    );
    expect(woven.ok).toBe(true);

    const modelCallsBeforeMerge = model.calls.length;
    const mergeRes = await engine.applyConvergence(woven.packText!, woven.config!, {
      mergeTick,
      addedWorldKeys: ['spire'],
    });

    // STRICT ASSERTION #1: ZERO model calls during applyConvergence!
    expect(model.calls.length).toBe(modelCallsBeforeMerge);
    expect(mergeRes.addedWorldKeys).toEqual(['spire']);
    expect(mergeRes.preMergeSettledCount).toBe(2);

    // STRICT ASSERTION #2: All existing primary-world floors deterministically re-verified (issue === null)
    expect(engine.current!.replay.issue).toBeNull();
    expect(engine.current!.replay.applied).toHaveLength(appliedBeforeMerge);
    expect(engine.getConvergence()?.midGameMerged).toBe(true);
    expect(engine.getConvergence()?.wovenAtTick).toBe(mergeTick);

    // STRICT ASSERTION #3: World B's (startTick, mergeTick] events pre-settled as anchored ManualRecords
    const convManuals = (engine.campaign()!.manualRecords || []).filter(
      (m) => m.convergenceWorldKey === 'spire',
    );
    expect(convManuals).toHaveLength(2);
    for (const m of convManuals) {
      expect(m.convergenceWorldKey).toBe('spire');
      expect(m.afterMessageId).toBe(anchorEntry.messageId);
      expect(m.afterVariantId).toBe(anchorEntry.variantId);
      expect(m.afterContentHash).toBe(anchorEntry.contentHash);
    }

    const mergedState = engine.current!.replay.state;
    // Pre-merge events settled & facts active
    expect(mergedState.dispositions.get('w_spire__ev_pre_charter')?.disposition).toBe('occurred');
    expect(mergedState.dispositions.get('w_spire__ev_pre_hard_oath')?.disposition).toBe('occurred');
    expect(factAt(mergedState, 'w_spire__guild', 'active', { tick: mergeTick }).value).toBe(true);
    expect(factAt(mergedState, 'w_spire__guild', 'leader', { tick: mergeTick }).value).toBe('w_spire__envoy');
    // Future secondary event untouched
    expect(mergedState.dispositions.has('w_spire__ev_future_beacon')).toBe(false);
    // Primary floor state preserved
    expect(factAt(mergedState, 'mira', 'alive', { tick: mergeTick }).value).toBe(true);

    // Snapshot chat + campaign for rollback checks
    const savedChat = structuredClone(host.chat);
    const savedCampaign = structuredClone(host.campaignData!);
    const hashWhenMerged = stateHash(mergedState);

    // STRICT ASSERTION #4A: Deleting the anchored floor rolls back 100% of secondary pre-merge records (0 model calls)
    host.remove(host.chat.length - 1);
    await engine.reconcile('rollback_delete', { allowModel: false });
    expect(model.calls.length).toBe(modelCallsBeforeMerge);
    expect(engine.current!.replay.issue).toBeNull();
    const afterDelete = engine.current!.replay.state;
    expect(afterDelete.dispositions.has('w_spire__ev_pre_charter')).toBe(false);
    expect(afterDelete.dispositions.has('w_spire__ev_pre_hard_oath')).toBe(false);
    expect(factAt(afterDelete, 'w_spire__guild', 'active', { tick: mergeTick }).value).toBe(false);
    expect(factAt(afterDelete, 'w_spire__guild', 'leader', { tick: mergeTick }).value).toBe('w_spire__hero');
    expect(
      engine.current!.replay.ledger.some((r) => r.recordId.startsWith('rec_conv_spire_')),
    ).toBe(false);

    // STRICT ASSERTION #4B: Editing the anchored floor (contentHash mismatch) rolls back 100%
    host.chat = structuredClone(savedChat);
    host.campaignData = structuredClone(savedCampaign);
    host.chat[host.chat.length - 1].text = 'Edited GM reply with different content hash.';
    await engine.reconcile('rollback_edit', { allowModel: false });
    expect(model.calls.length).toBe(modelCallsBeforeMerge);
    expect(engine.current!.replay.state.dispositions.has('w_spire__ev_pre_charter')).toBe(false);
    expect(engine.current!.replay.state.dispositions.has('w_spire__ev_pre_hard_oath')).toBe(false);

    // STRICT ASSERTION #4C: Swiping the anchored floor (variantId mismatch) rolls back 100%
    host.chat = structuredClone(savedChat);
    host.campaignData = structuredClone(savedCampaign);
    host.chat[host.chat.length - 1].vid = 'var-swiped-alt';
    await engine.reconcile('rollback_swipe', { allowModel: false });
    expect(model.calls.length).toBe(modelCallsBeforeMerge);
    expect(engine.current!.replay.state.dispositions.has('w_spire__ev_pre_charter')).toBe(false);
    expect(engine.current!.replay.state.dispositions.has('w_spire__ev_pre_hard_oath')).toBe(false);

    // STRICT ASSERTION #4D: Returning to the original branch deterministically replays back to exact hash!
    host.chat = structuredClone(savedChat);
    host.campaignData = structuredClone(savedCampaign);
    await engine.reconcile('restore_branch', { allowModel: false });
    expect(model.calls.length).toBe(modelCallsBeforeMerge);
    expect(engine.current!.replay.issue).toBeNull();
    expect(stateHash(engine.current!.replay.state)).toBe(hashWhenMerged);
    expect(engine.current!.replay.state.dispositions.get('w_spire__ev_pre_charter')?.disposition).toBe('occurred');
    expect(engine.current!.replay.state.dispositions.get('w_spire__ev_pre_hard_oath')?.disposition).toBe('occurred');
  });

  it('rejects duplicate source pack hash, duplicate pack_id, and duplicate world title (including against existingWorlds) and supports 0-cost lossless removeConvergenceWorld', async () => {
    const primary = makeWorldPack({ packId: 'dup-harbor', title: '青穹港' });
    const secondary = makeWorldPack({ packId: 'dup-spire', title: '赤砂盟' });
    const distinctTitleDupHash = makeWorldPack({ packId: 'dup-alt', title: '霜原域' });

    // 1. Duplicate pack_id in same weave call -> rejected cleanly
    const dupPackId = weaveWorldPacks([
      { isPrimary: true, pack: primary, label: '青穹港' },
      { worldKey: 'sub1', isPrimary: false, pack: secondary, label: '赤砂盟' },
      { worldKey: 'sub2', isPrimary: false, pack: secondary, label: '赤砂盟改名' },
    ]);
    expect(dupPackId.ok).toBe(false);
    expect(dupPackId.errors.some((e) => /重复|Duplicate/i.test(e.message))).toBe(true);

    // 2. Duplicate packHash even with different pack_id/label -> rejected cleanly
    const dupHash = weaveWorldPacks([
      { isPrimary: true, pack: primary, label: '青穹港', packHash: 'hash_main' },
      { worldKey: 'sub1', isPrimary: false, pack: secondary, label: '赤砂盟', packHash: 'hash_shared' },
      { worldKey: 'sub2', isPrimary: false, pack: distinctTitleDupHash, label: '霜原域', packHash: 'hash_shared' },
    ]);
    expect(dupHash.ok).toBe(false);
    expect(dupHash.errors.some((e) => e.path.includes('packHash'))).toBe(true);

    // 3. Duplicate normalized title -> rejected cleanly
    const dupTitle = weaveWorldPacks([
      { isPrimary: true, pack: primary, label: '青穹港' },
      { worldKey: 'sub1', isPrimary: false, pack: secondary, label: '赤砂·商盟' },
      { worldKey: 'sub2', isPrimary: false, pack: distinctTitleDupHash, label: '赤砂 商盟' },
    ]);
    expect(dupTitle.ok).toBe(false);
    expect(dupTitle.errors.some((e) => e.path.includes('label'))).toBe(true);

    // 4. Incremental mid-game merge checking against existingWorlds -> blocks re-adding already-merged secondary world!
    const initialWoven = weaveWorldPacks(
      [
        { isPrimary: true, pack: primary, label: '青穹港', packHash: 'hash_main' },
        { worldKey: 'spire', isPrimary: false, pack: secondary, label: '赤砂盟', packHash: 'hash_spire' },
      ],
      [{ id: 'l_spire', kind: 'full_merge', fromWorldKey: 'main', toWorldKey: 'spire', timing: 'past', atTick: tick(0, 6, 0) }],
    );
    expect(initialWoven.ok).toBe(true);
    const reMergeDup = weaveWorldPacks(
      [
        { isPrimary: true, pack: initialWoven.pack!, label: '青穹港', packHash: initialWoven.loaded!.hash },
        { worldKey: 'spire2', isPrimary: false, pack: secondary, label: '赤砂盟', packHash: 'hash_spire' },
      ],
      [{ id: 'l_spire2', kind: 'full_merge', fromWorldKey: 'main', toWorldKey: 'spire2', timing: 'present', atTick: tick(1, 10, 0) }],
      { existingWorlds: initialWoven.config!.worlds },
    );
    expect(reMergeDup.ok).toBe(false);
    expect(reMergeDup.errors.some((e) => /重复|Duplicate/i.test(e.message))).toBe(true);

    // 5. 0-floor engine applyConvergence -> removeConvergenceWorld cleanly reverts to single-world at 0 LLM calls
    const primaryText = JSON.stringify(primary);
    const { engine, host, model } = makeEngine();
    host.chat = [];
    await engine.bind(primaryText, {
      startTick: tick(0, 6),
      mode: 'new',
      originDate: { y: 2026, m: 4, d: 1 },
    });
    await engine.reconcile('init', { allowModel: true });
    expect(engine.storyMessageSummary()).toEqual({ count: 0, userCount: 0, lastMessageId: null });

    await engine.applyConvergence(initialWoven.packText!, initialWoven.config!, {
      addedWorldKeys: ['spire'],
      mergeTick: tick(0, 6),
    });
    expect(engine.getConvergence()?.worlds).toHaveLength(2);
    expect(model.calls).toHaveLength(0);

    const rmRes = await engine.removeConvergenceWorld('spire', primaryText, null);
    expect(rmRes.remainingWorlds).toBe(1);
    expect(engine.getConvergence()).toBeNull();
    expect(engine.campaign()!.packHash).toBe(validatePackText(primaryText).loaded!.hash);
    expect(model.calls).toHaveLength(0);
    expect(engine.current!.replay.issue).toBeNull();
  });

  it('summarizeWorldTimeSpan isolates dense main-plot clusters from ancient outliers, handles 0-event sandboxes, and detectCrossEraMismatch flags >365d era gaps', () => {
    // Primary: spans 2000..2021 with 1 early outlier (2000-01) and 8 dense main-plot events in 2019-05..2021-01
    const mkSpanPack = (
      packId: string,
      title: string,
      originLabel: string,
      endDay: number,
      eventDays: number[],
    ): CanonPack => {
      const base = makeWorldPack({ packId, title, originLabel, startDay: 0, endDay });
      const srcId = base.sources[0].id;
      const arcId = base.arcs[0].id;
      base.events = eventDays.map((d, idx) => ({
        id: `ev_span_${idx}`,
        title: `${title} 节点 #${idx + 1}`,
        summary: `合成编年节点 #${idx + 1}。`,
        classification: 'FREE',
        required_description: null,
        when: {
          earliest: D(d, 9, 0),
          latest: D(d, 9, 0),
          precision: 'minute',
          label: `D${d}`,
          basis: 'editorial',
          notes: '',
        },
        entity_ids: ['hero'],
        location_ids: ['citadel'],
        arc_id: arcId,
        canonical_preconditions: { all: [{ fact: { entity_id: 'citadel', predicate: 'exists', value: true } }] },
        outcomes: [],
        canonical_effects: [],
        visibility: { mode: 'public', knower_ids: [] },
        participation: { offer: 'when_relevant', hook: 'Observe.' },
        source_refs: [srcId],
        author_note: '',
      }));
      if (eventDays.length === 0) {
        base.arcs = [];
        base.sandbox = { hints: [] };
      } else {
        base.arcs[0].event_ids = base.events.map((e) => e.id);
      }
      base.edges = [];
      base.relations = [];
      return base;
    };

    const primaryPack = mkSpanPack(
      'era-modern-city',
      '星穹学都',
      '2000-01-01',
      7700,
      [10, 7060, 7120, 7200, 7300, 7420, 7520, 7600, 7680],
    );
    const secondaryPack = mkSpanPack(
      'era-ancient-chronicle',
      '泰岳纪年',
      '1038-01-01',
      23400,
      [10, 21520, 21780, 22050, 22300, 22600, 22900, 23150, 23345],
    );
    const sameEraPack = mkSpanPack(
      'era-same-modern',
      '同代海港',
      '2019-01-01',
      800,
      [150, 220, 310, 420, 540, 660],
    );
    const sandboxPack = mkSpanPack('era-sandbox-empty', '空白沙盒', '2020-01-01', 30, []);

    const pVal = validatePackText(JSON.stringify(primaryPack));
    const sVal = validatePackText(JSON.stringify(secondaryPack));
    const sameVal = validatePackText(JSON.stringify(sameEraPack));
    const sbVal = validatePackText(JSON.stringify(sandboxPack));
    expect(pVal.ok).toBe(true);
    expect(sVal.ok).toBe(true);
    expect(sameVal.ok).toBe(true);
    expect(sbVal.ok).toBe(true);
    const pLoaded = pVal.loaded!;
    const sLoaded = sVal.loaded!;
    const sameLoaded = sameVal.loaded!;
    const sbLoaded = sbVal.loaded!;

    const pSpan = summarizeWorldTimeSpan(pLoaded);
    expect(pSpan.eventCount).toBe(9);
    // Ancient 2000-01 outlier (day 10) must be excluded from dense main-plot cluster!
    expect(pSpan.denseStart).toBe(tick(7060, 9));
    expect(pSpan.denseEnd).toBe(tick(7680, 9));

    const sSpan = summarizeWorldTimeSpan(sLoaded);
    expect(sSpan.eventCount).toBe(9);
    // Ancient 1038-01 outlier (day 10) must be excluded -> dense cluster lands squarely on 1096-12..1101-12!
    expect(sSpan.denseStart).toBe(tick(21520, 9));
    expect(sSpan.denseEnd).toBe(tick(23345, 9));

    const sbSpan = summarizeWorldTimeSpan(sbLoaded);
    expect(sbSpan.eventCount).toBe(0);
    expect(sbSpan.denseStart).toBeNull();
    expect(sbSpan.denseEnd).toBeNull();

    // ~921-year mismatch detected both in mid-game (with current clock) and new-pack mode
    const midClock = tick(7549, 9); // 2020-09-01
    const mismatchMid = detectCrossEraMismatch(primaryPack, secondaryPack, pSpan, sSpan, { primaryClockTick: midClock });
    expect(mismatchMid.mismatch).toBe(true);
    expect(mismatchMid.gapYears).toBeGreaterThan(900);
    expect(mismatchMid.suggestedPrimaryTick).toBe(midClock);
    expect(mismatchMid.suggestedSecondaryTick).toBe(sSpan.denseStart);

    const mismatchNew = detectCrossEraMismatch(primaryPack, secondaryPack, pSpan, sSpan);
    expect(mismatchNew.mismatch).toBe(true);
    expect(mismatchNew.gapYears).toBeGreaterThan(900);
    expect(mismatchNew.suggestedPrimaryTick).toBe(pSpan.denseStart);
    expect(mismatchNew.suggestedSecondaryTick).toBe(sSpan.denseStart);

    // Same-era worlds (2019..2021 vs 2019..2021) -> strictly NO false mismatch alert
    const sameSpan = summarizeWorldTimeSpan(sameLoaded);
    const sameCheck = detectCrossEraMismatch(primaryPack, sameEraPack, pSpan, sameSpan, { primaryClockTick: midClock });
    expect(sameCheck.mismatch).toBe(false);

    // Sandbox secondary (0 events) -> strictly NO false mismatch alert
    const sbCheck = detectCrossEraMismatch(primaryPack, sandboxPack, pSpan, sbSpan, { primaryClockTick: midClock });
    expect(sbCheck.mismatch).toBe(false);
  });
});

// -------------------------------------------------------------------------------------------------
// 5. M28 Convergence Upgrade: full_merge 1x Lock, Era Clustering & Dual-Track Density Preview

describe('M28 world-convergence time-rate lock, era clustering & dual-track density preview', () => {
  function makeCustomTimelinePack(opts: {
    packId: string;
    title: string;
    originLabel: string;
    endDay: number;
    events: {
      id: string;
      title: string;
      day: number;
      minute?: number;
      classification: 'HARD' | 'SOFT' | 'FREE';
      entityIds?: string[];
    }[];
    edges?: { id: string; from: string; to: string; relation: 'enables' | 'precedes' | 'related' }[];
  }): CanonPack {
    const base = makeWorldPack({
      packId: opts.packId,
      title: opts.title,
      originLabel: opts.originLabel,
      startDay: 0,
      endDay: opts.endDay,
    });
    const srcId = base.sources[0].id;
    const arcId = base.arcs[0].id;
    base.events = opts.events.map((ev) => {
      const m = ev.minute ?? 540;
      const entities = ev.entityIds ?? ['hero'];
      const isHard = ev.classification === 'HARD';
      return {
        id: ev.id,
        title: ev.title,
        summary: `Chronicle record for ${ev.title}.`,
        classification: ev.classification,
        required_description: isHard ? `${ev.title} must occur as scheduled.` : null,
        when: {
          earliest: { day: ev.day, minute: m },
          latest: { day: ev.day, minute: m },
          precision: 'minute',
          label: `Day ${ev.day}`,
          basis: 'editorial',
          notes: '',
        },
        entity_ids: isHard ? Array.from(new Set([...entities, 'guild'])) : entities,
        location_ids: ['citadel'],
        arc_id: arcId,
        canonical_preconditions: { all: [{ fact: { entity_id: 'realm', predicate: 'exists', value: true } }] },
        outcomes: isHard ? [{ entity_id: 'guild', predicate: 'active', value: true }] : [],
        canonical_effects: isHard
          ? [{ op: 'set', fact: { entity_id: 'guild', predicate: 'active', value: true }, until: 'lasting' }]
          : [],
        visibility: { mode: 'public', knower_ids: [] },
        participation: { offer: 'when_relevant', hook: `Observe ${ev.title}.` },
        source_refs: [srcId],
        author_note: '',
      };
    });
    if (base.events.length === 0) {
      base.arcs = [];
      base.sandbox = { hints: [] };
    } else {
      base.arcs[0].event_ids = base.events.map((e) => e.id);
    }
    base.edges = (opts.edges || []).map((ed) => ({
      id: ed.id,
      from: ed.from,
      to: ed.to,
      relation: ed.relation,
      basis: 'editorial',
      source_refs: [srcId],
      note: `Causal link ${ed.from} -> ${ed.to}.`,
    }));
    base.relations = [];

    const check = validatePackText(JSON.stringify(base));
    if (!check.ok) {
      throw new Error(`Invalid custom timeline pack ${opts.packId}: ${JSON.stringify(check.errors)}`);
    }
    return base;
  }

  it('locks full_merge timeRate to 1x in domain API, weaveWorldPacks, and sanitizeConvergenceConfig while preserving bridge_portal / high_tier_leak custom rates', () => {
    // 1. Direct pure helper assertions
    const topologies: ConvergenceTopology[] = ['full_merge', 'bridge_portal', 'high_tier_leak'];
    expect(topologies).toHaveLength(3);
    expect(computeEffectiveTimeRate('full_merge', 3)).toBe(1);
    expect(computeEffectiveTimeRate('full_merge', 0.25)).toBe(1);
    expect(computeEffectiveTimeRate('full_merge', undefined)).toBe(1);
    expect(computeEffectiveTimeRate('bridge_portal', 3)).toBe(3);
    expect(computeEffectiveTimeRate('bridge_portal', 0.5)).toBe(0.5);
    expect(computeEffectiveTimeRate('bridge_portal', 0.01)).toBe(0.1);
    expect(computeEffectiveTimeRate('bridge_portal', 42)).toBe(10);
    expect(computeEffectiveTimeRate('bridge_portal', undefined)).toBe(1);
    expect(computeEffectiveTimeRate('bridge_portal', 0)).toBe(1);
    expect(computeEffectiveTimeRate('bridge_portal', -2)).toBe(1);
    expect(computeEffectiveTimeRate('bridge_portal', Number.NaN)).toBe(1);
    expect(computeEffectiveTimeRate('high_tier_leak', 2.5)).toBe(2.5);
    expect(computeEffectiveTimeRate('high_tier_leak', 0.05)).toBe(0.1);
    expect(computeEffectiveTimeRate('high_tier_leak', 100)).toBe(10);

    // 2. weaveWorldPacks with full_merge + timeRate: 3 MUST physically lock to 1x everywhere
    const primary = demoRaw();
    const secondary = makeWorldPack({
      packId: 'rate-spire',
      title: 'Chrono Spire',
      withSubFrame: true,
      withCast: true,
    });
    const anchorP = tick(2, 12);
    const anchorS = tick(1, 12); // ev_pre_hard_oath
    const origBeaconTick = toTick(secondary.events.find((e) => e.id === 'ev_future_beacon')!.when.earliest!);
    const origOffset = anchorP - anchorS;

    const fullMergeRes = weaveWorldPacks(
      [
        { isPrimary: true, pack: primary, label: 'Harbor' },
        {
          worldKey: 'spire',
          isPrimary: false,
          pack: secondary,
          label: 'Spire',
          calendarAlign: { mode: 'anchor_tick', anchorPrimaryTick: anchorP, anchorSecondaryTick: anchorS },
          timeRate: 3,
        },
      ],
      [
        {
          id: 'link_full_locked',
          kind: 'full_merge',
          fromWorldKey: 'main',
          toWorldKey: 'spire',
          timing: 'present',
          atTick: anchorP,
        },
      ],
    );
    expect(fullMergeRes.ok).toBe(true);
    expect(validatePackText(fullMergeRes.packText!).ok).toBe(true);
    expect(fullMergeRes.config!.worlds[0].timeRate).toBe(1);
    expect(fullMergeRes.config!.worlds[1].timeRate).toBe(1);
    const fullMainFrame = fullMergeRes.pack!.frames!.find((f) => f.id === 'w_spire__main_frame')!;
    expect(fullMainFrame.clock.kind === 'linked' ? fullMainFrame.clock.rate : -1).toBe(1);
    const fullBeacon = fullMergeRes.pack!.events.find((e) => e.id === 'w_spire__ev_future_beacon')!;
    // Unscaled: exact pure offset shift
    expect(toTick(fullBeacon.when.earliest!)).toBe(origBeaconTick + origOffset);

    // 3. weaveWorldPacks with bridge_portal + timeRate: 3 preserves 3x and compresses event span by 1/3 around anchor
    const portalRes = weaveWorldPacks(
      [
        { isPrimary: true, pack: primary, label: 'Harbor' },
        {
          worldKey: 'spire',
          isPrimary: false,
          pack: secondary,
          label: 'Spire',
          calendarAlign: { mode: 'anchor_tick', anchorPrimaryTick: anchorP, anchorSecondaryTick: anchorS },
          timeRate: 3,
        },
      ],
      [
        {
          id: 'link_portal_3x',
          kind: 'bridge_portal',
          fromWorldKey: 'main',
          toWorldKey: 'spire',
          timing: 'present',
          atTick: anchorP,
        },
      ],
    );
    expect(portalRes.ok).toBe(true);
    expect(validatePackText(portalRes.packText!).ok).toBe(true);
    expect(portalRes.config!.worlds[1].timeRate).toBe(3);
    const portalMainFrame = portalRes.pack!.frames!.find((f) => f.id === 'w_spire__main_frame')!;
    expect(portalMainFrame.clock.kind === 'linked' ? portalMainFrame.clock.rate : -1).toBe(3);
    const portalOath = portalRes.pack!.events.find((e) => e.id === 'w_spire__ev_pre_hard_oath')!;
    const portalBeacon = portalRes.pack!.events.find((e) => e.id === 'w_spire__ev_future_beacon')!;
    // Anchor event stays pinned at anchorP; future beacon compresses to anchorP + (origBeaconTick - anchorS) / 3
    expect(toTick(portalOath.when.earliest!)).toBe(anchorP);
    expect(toTick(portalBeacon.when.earliest!)).toBe(Math.round(anchorP + (origBeaconTick - anchorS) / 3));

    // 4. weaveWorldPacks with high_tier_leak + timeRate: 0.5 preserves 0.5x and stretches span by 2x
    const leakRes = weaveWorldPacks(
      [
        { isPrimary: true, pack: primary, label: 'Harbor' },
        {
          worldKey: 'spire',
          isPrimary: false,
          pack: secondary,
          label: 'Spire',
          calendarAlign: { mode: 'anchor_tick', anchorPrimaryTick: anchorP, anchorSecondaryTick: anchorS },
          timeRate: 0.5,
        },
      ],
      [
        {
          id: 'link_leak_half',
          kind: 'high_tier_leak',
          fromWorldKey: 'main',
          toWorldKey: 'spire',
          timing: 'future',
          atTick: anchorP,
        },
      ],
    );
    expect(leakRes.ok).toBe(true);
    expect(validatePackText(leakRes.packText!).ok).toBe(true);
    expect(leakRes.config!.worlds[1].timeRate).toBe(0.5);
    const leakBeacon = leakRes.pack!.events.find((e) => e.id === 'w_spire__ev_future_beacon')!;
    expect(toTick(leakBeacon.when.earliest!)).toBe(Math.round(anchorP + (origBeaconTick - anchorS) / 0.5));

    // 5. sanitizeConvergenceConfig strips dirty full_merge timeRate back to 1 and clamps bridge_portal rate
    const dirtyFull = structuredClone(fullMergeRes.config!);
    dirtyFull.worlds[1].timeRate = 4;
    const cleanedFull = sanitizeConvergenceConfig(dirtyFull);
    expect(cleanedFull?.worlds[1].timeRate).toBe(1);

    const dirtyPortal = structuredClone(portalRes.config!);
    dirtyPortal.worlds[1].timeRate = 50;
    const cleanedPortal = sanitizeConvergenceConfig(dirtyPortal);
    expect(cleanedPortal?.worlds[1].timeRate).toBe(10);
  });

  it('extractWorldEraClusters partitions 60-year multi-era packs cleanly (<= 8), picks HARD/high-weight landmarks, avoids fragmenting same-year arcs, and returns [] on 0-event sandboxes', () => {
    // 60-year epic:
    // - Era 1 (Year 0, prequel): 3 events over 120d; 1 HARD landmark
    // - Era 2 (Year 28, mid-backstory): 2 events over 30d; 1 SOFT high-entity/edge landmark
    // - Era 3 (Year 55, Main Arc 1): 4 dense events over 40d; 1 HARD landmark
    // - Era 4 (Year 56.5, Main Arc 2): 4 dense events over 45d; 2 SOFT events where higher entity+edge wins
    // - Era 5 (Year 58.5, Main Climax): 4 dense events over 35d; 1 HARD landmark
    const epic60 = makeCustomTimelinePack({
      packId: 'epic-60yr-chronicle',
      title: '苍穹六十载编年',
      originLabel: '1040-01-01',
      endDay: 22000,
      events: [
        // Era 1: Year 0 prequel
        { id: 'ev_pre_1', title: '星港奠基前夜', day: 10, classification: 'FREE', entityIds: ['hero'] },
        { id: 'ev_pre_hard', title: '开元铁誓立约', day: 55, classification: 'HARD', entityIds: ['hero', 'envoy', 'guild'] },
        { id: 'ev_pre_3', title: '初冬巡境记事', day: 120, classification: 'SOFT', entityIds: ['hero', 'envoy'] },
        // Era 2: Year 28 mid-backstory (28-year gap)
        { id: 'ev_mid_1', title: '北境信使来访', day: 10220, classification: 'FREE', entityIds: ['envoy'] },
        { id: 'ev_mid_2', title: '旧盟议会重组', day: 10250, classification: 'SOFT', entityIds: ['hero', 'envoy', 'guild'] },
        // Era 3: Year 55 Main Arc 1 (27-year gap)
        { id: 'ev_m1_1', title: '主线序幕·烽火初燃', day: 20100, classification: 'SOFT', entityIds: ['hero'] },
        { id: 'ev_m1_hard', title: '白塔决断之夜', day: 20115, classification: 'HARD', entityIds: ['hero', 'envoy', 'guild'] },
        { id: 'ev_m1_3', title: '城防整编简报', day: 20128, classification: 'FREE', entityIds: ['guild'] },
        { id: 'ev_m1_4', title: '商路封锁通告', day: 20140, classification: 'SOFT', entityIds: ['envoy', 'guild'] },
        // Era 4: Year 56.5 Main Arc 2 (~520-day gap)
        { id: 'ev_m2_1', title: '秋潮谈判启程', day: 20660, classification: 'SOFT', entityIds: ['hero'] },
        { id: 'ev_m2_peak', title: '三城联合条约签署', day: 20675, classification: 'SOFT', entityIds: ['hero', 'envoy', 'guild'] },
        { id: 'ev_m2_3', title: '使团返航纪行', day: 20690, classification: 'FREE', entityIds: ['envoy'] },
        { id: 'ev_m2_4', title: '港口灯火庆典', day: 20705, classification: 'FREE', entityIds: ['hero', 'envoy'] },
        // Era 5: Year 58.5 Main Climax (~650-day gap)
        { id: 'ev_m3_1', title: '裂隙警钟长鸣', day: 21355, classification: 'SOFT', entityIds: ['hero', 'envoy'] },
        { id: 'ev_m3_2', title: '远征舰队集结', day: 21368, classification: 'SOFT', entityIds: ['hero', 'guild'] },
        { id: 'ev_m3_hard', title: '终局黎明之战', day: 21380, classification: 'HARD', entityIds: ['hero', 'envoy', 'guild'] },
        { id: 'ev_m3_4', title: '新纪元钟声余韵', day: 21390, classification: 'FREE', entityIds: ['hero'] },
      ],
      edges: [
        { id: 'ed_1', from: 'ev_pre_hard', to: 'ev_mid_2', relation: 'precedes' },
        { id: 'ed_2', from: 'ev_m1_hard', to: 'ev_m2_peak', relation: 'enables' },
        { id: 'ed_3', from: 'ev_m2_peak', to: 'ev_m3_hard', relation: 'precedes' },
      ],
    });
    const epicLoaded = validatePackText(JSON.stringify(epic60)).loaded!;

    const clusters: WorldEraCluster[] = extractWorldEraClusters(epicLoaded);
    const clustersRepeat = extractWorldEraClusters(epicLoaded);
    // 100% deterministic
    expect(clustersRepeat).toEqual(clusters);
    // Split into 5 clean era clusters (1 prequel + 1 mid + 3 dense main arcs), <= 8
    expect(clusters.length).toBe(5);
    expect(clusters.length).toBeLessThanOrEqual(8);
    // Chronologically ordered and covering all 17 events without overlap
    let totalCount = 0;
    for (let i = 0; i < clusters.length; i++) {
      const c = clusters[i];
      expect(c.startTick).toBeLessThanOrEqual(c.repEventTick);
      expect(c.repEventTick).toBeLessThanOrEqual(c.endTick);
      if (i > 0) expect(c.startTick).toBeGreaterThan(clusters[i - 1].endTick);
      totalCount += c.eventCount;
    }
    expect(totalCount).toBe(17);

    // Representative landmark events match HARD / highest entity+edge weights with clean titles
    expect(clusters[0].repEventId).toBe('ev_pre_hard');
    expect(clusters[0].repEventTitle).toBe('开元铁誓立约');
    expect(clusters[0].eventCount).toBe(3);

    expect(clusters[1].repEventId).toBe('ev_mid_2');
    expect(clusters[1].eventCount).toBe(2);

    expect(clusters[2].repEventId).toBe('ev_m1_hard');
    expect(clusters[2].repEventTitle).toBe('白塔决断之夜');
    expect(clusters[2].eventCount).toBe(4);

    expect(clusters[3].repEventId).toBe('ev_m2_peak');
    expect(clusters[3].repEventTitle).toBe('三城联合条约签署');
    expect(clusters[3].eventCount).toBe(4);

    expect(clusters[4].repEventId).toBe('ev_m3_hard');
    expect(clusters[4].repEventTitle).toBe('终局黎明之战');
    expect(clusters[4].eventCount).toBe(4);

    // Respect custom maxClusters cap
    const capped = extractWorldEraClusters(epicLoaded, { maxClusters: 3 });
    expect(capped.length).toBe(3);

    // Continuous 5-year main plot behind a 55-year prequel (no internal hiatus) still subdivides main plot
    const continuous60 = makeCustomTimelinePack({
      packId: 'continuous-60yr',
      title: '连绵六十载',
      originLabel: '1040-01-01',
      endDay: 22200,
      events: [
        { id: 'c_pre_1', title: '古纪序言', day: 20, classification: 'HARD', entityIds: ['hero', 'guild'] },
        { id: 'c_pre_2', title: '古纪余波', day: 80, classification: 'FREE', entityIds: ['hero'] },
        ...Array.from({ length: 16 }, (_, idx) => ({
          id: `c_main_${idx}`,
          title: `主线纪事 #${idx + 1}`,
          day: 20000 + idx * 115, // spans ~5 years steadily
          classification: (idx % 5 === 0 ? 'HARD' : 'SOFT') as 'HARD' | 'SOFT',
          entityIds: ['hero', 'envoy'],
        })),
      ],
    });
    const contClusters = extractWorldEraClusters(validatePackText(JSON.stringify(continuous60)).loaded!);
    expect(contClusters.length).toBeGreaterThanOrEqual(3);
    expect(contClusters.length).toBeLessThanOrEqual(8);
    expect(contClusters[0].eventCount).toBe(2); // prequel isolated cleanly

    // Dense continuous single-year pack MUST NOT be shattered into fragments
    const sameYearPack = makeCustomTimelinePack({
      packId: 'dense-one-year',
      title: '单年度密集故事',
      originLabel: '2026-01-01',
      endDay: 300,
      events: Array.from({ length: 12 }, (_, idx) => ({
        id: `sy_${idx}`,
        title: `日常篇章 #${idx + 1}`,
        day: 10 + idx * 22,
        classification: idx === 5 ? 'HARD' : 'SOFT',
        entityIds: ['hero', 'envoy'],
      })),
    });
    const syClusters = extractWorldEraClusters(validatePackText(JSON.stringify(sameYearPack)).loaded!);
    expect(syClusters).toHaveLength(1);
    expect(syClusters[0].eventCount).toBe(12);
    expect(syClusters[0].repEventId).toBe('sy_5');

    // 0-event sandbox returns []
    const emptySandbox = makeCustomTimelinePack({
      packId: 'empty-era-sandbox',
      title: '空白沙盒',
      originLabel: '2026-01-01',
      endDay: 30,
      events: [],
    });
    expect(extractWorldEraClusters(validatePackText(JSON.stringify(emptySandbox)).loaded!)).toEqual([]);

    // Multi-world woven pack: skips synthetic w_conv__* events and supports worldKey filtering
    const woven = weaveWorldPacks(
      [
        { isPrimary: true, pack: sameYearPack, label: '单年度主世界' },
        { worldKey: 'spire', isPrimary: false, pack: epic60, label: '六十载副世界' },
      ],
      [
        {
          id: 'link_era_filter',
          kind: 'bridge_portal',
          fromWorldKey: 'main',
          toWorldKey: 'spire',
          timing: 'present',
          atTick: tick(100, 12),
          omenSpanMinutes: 1440,
        },
      ],
    );
    expect(woven.ok).toBe(true);
    const mainOnly = extractWorldEraClusters(woven.loaded!, { worldKey: 'main' });
    const spireOnly = extractWorldEraClusters(woven.loaded!, { worldKey: 'spire' });
    expect(mainOnly.reduce((s, c) => s + c.eventCount, 0)).toBe(12);
    expect(spireOnly.reduce((s, c) => s + c.eventCount, 0)).toBe(17);
    expect(mainOnly.every((c) => !isSyntheticConvergenceId(c.repEventId))).toBe(true);
    expect(spireOnly.every((c) => !isSyntheticConvergenceId(c.repEventId))).toBe(true);
  });

  it('computeDualTrackAlignmentPreview detects 0 overlap on 921-year same_origin mismatch, jumps to >0 on anchor_tick alignment, and scales secondary span/overlap with bridge_portal timeRate', () => {
    // Primary: 2000-01-01 origin, main plot dense in 2019-05..2021-01 (days 7060..7680, 9 events)
    const primaryPack = makeCustomTimelinePack({
      packId: 'preview-primary-modern',
      title: '现代主世界',
      originLabel: '2000-01-01',
      endDay: 7800,
      events: [10, 7060, 7140, 7220, 7300, 7380, 7460, 7540, 7680].map((d, i) => ({
        id: `p_ev_${i}`,
        title: `主世界节点 #${i + 1}`,
        day: d,
        classification: i === 4 ? 'HARD' : 'SOFT',
        entityIds: ['hero', 'envoy'],
      })),
    });

    // Secondary: 1038-01-01 origin (~921 years earlier), dense main plot in days 21520..23345 (~5 years, 13 events)
    const secDays = [
      21520, 21670, 21820, 21970, 22120, 22270, 22420,
      22570, 22720, 22870, 23020, 23170, 23345,
    ];
    const secondaryPack = makeCustomTimelinePack({
      packId: 'preview-secondary-ancient',
      title: '古纪副世界',
      originLabel: '1038-01-01',
      endDay: 23500,
      events: secDays.map((d, i) => ({
        id: `s_ev_${i}`,
        title: `副世界节点 #${i + 1}`,
        day: d,
        classification: i === 0 || i === 6 ? 'HARD' : 'SOFT',
        entityIds: ['hero', 'envoy'],
      })),
    });

    const pLoaded = validatePackText(JSON.stringify(primaryPack)).loaded!;
    const sLoaded = validatePackText(JSON.stringify(secondaryPack)).loaded!;
    const pSpan = summarizeWorldTimeSpan(pLoaded);
    const sSpan = summarizeWorldTimeSpan(sLoaded);
    const clockTick = tick(7380, 9);

    // 1. 921-year mismatch under same_origin => strictly 0 overlap!
    const misPreview: DualTrackPreview = computeDualTrackAlignmentPreview(pLoaded, sLoaded, {
      mode: 'same_origin',
      topology: 'full_merge',
      primaryClockTick: clockTick,
      mergeAtTick: clockTick,
    });
    expect(misPreview.binCount).toBe(48);
    expect(misPreview.primaryBins).toHaveLength(48);
    expect(misPreview.secondaryBins).toHaveLength(48);
    expect(misPreview.primaryCount).toBe(9);
    expect(misPreview.secondaryCount).toBe(13);
    expect(misPreview.overlapU).toBeNull();
    expect(misPreview.overlapPrimaryEvents).toBe(0);
    expect(misPreview.overlapSecondaryEvents).toBe(0);
    expect(misPreview.effectiveTimeRate).toBe(1);
    expect(Math.max(...misPreview.primaryBins)).toBe(1);
    expect(Math.max(...misPreview.secondaryBins)).toBe(1);
    expect(misPreview.primaryBins.every((v) => v >= 0 && v <= 1)).toBe(true);
    expect(misPreview.secondaryBins.every((v) => v >= 0 && v <= 1)).toBe(true);
    expect(misPreview.clockU).not.toBeNull();
    expect(misPreview.mergeU).not.toBeNull();

    // 2. Switch to anchor_tick aligning secondary main-plot start onto primary main-plot start => overlap > 0!
    const anchorPrimaryTick = pSpan.denseStart!; // day 7060
    const anchorSecondaryTick = sSpan.denseStart!; // day 21520

    const aligned1x = computeDualTrackAlignmentPreview(pLoaded, sLoaded, {
      mode: 'anchor_tick',
      anchorPrimaryTick,
      anchorSecondaryTick,
      topology: 'bridge_portal',
      timeRate: 1,
      primaryClockTick: clockTick,
      mergeAtTick: clockTick,
    });
    expect(aligned1x.effectiveTimeRate).toBe(1);
    expect(aligned1x.overlapU).not.toBeNull();
    expect(aligned1x.overlapU![0]).toBeGreaterThanOrEqual(0);
    expect(aligned1x.overlapU![1]).toBeLessThanOrEqual(1);
    expect(aligned1x.overlapU![0]).toBeLessThanOrEqual(aligned1x.overlapU![1]);
    expect(aligned1x.overlapPrimaryEvents).toBeGreaterThan(0);
    expect(aligned1x.overlapSecondaryEvents).toBeGreaterThan(0);

    // full_merge with timeRate: 3 locks effectiveTimeRate to 1 and keeps identical aligned span
    const alignedFullLocked = computeDualTrackAlignmentPreview(pLoaded, sLoaded, {
      mode: 'anchor_tick',
      anchorPrimaryTick,
      anchorSecondaryTick,
      topology: 'full_merge',
      timeRate: 3,
      primaryClockTick: clockTick,
      mergeAtTick: clockTick,
    });
    expect(alignedFullLocked.effectiveTimeRate).toBe(1);
    expect(alignedFullLocked.secondaryAlignedSpan).toEqual(aligned1x.secondaryAlignedSpan);
    expect(alignedFullLocked.overlapSecondaryEvents).toBe(aligned1x.overlapSecondaryEvents);

    // 3. Adjusting bridge_portal timeRate genuinely compresses/stretches secondary span and alters overlap counts!
    // Secondary covers 1825 days (~5 yrs) starting at day 7060; primary dense plot covers 620 days (7060..7680).
    // - At 1x: aligned secondary spans [7060..8885], only the first ~5 secondary events fall inside [7060..7680].
    // - At 3x: aligned secondary compresses to [7060..7668] (1/3 span!), pulling ALL 13 secondary events inside primary!
    // - At 0.5x: aligned secondary stretches to [7060..10710] (2x span!), leaving even fewer secondary events inside!
    const aligned3x = computeDualTrackAlignmentPreview(pLoaded, sLoaded, {
      mode: 'anchor_tick',
      anchorPrimaryTick,
      anchorSecondaryTick,
      topology: 'bridge_portal',
      timeRate: 3,
      primaryClockTick: clockTick,
      mergeAtTick: clockTick,
    });
    const alignedHalf = computeDualTrackAlignmentPreview(pLoaded, sLoaded, {
      mode: 'anchor_tick',
      anchorPrimaryTick,
      anchorSecondaryTick,
      topology: 'bridge_portal',
      timeRate: 0.5,
      primaryClockTick: clockTick,
      mergeAtTick: clockTick,
    });

    const span1x = aligned1x.secondaryAlignedSpan![1] - aligned1x.secondaryAlignedSpan![0];
    const span3x = aligned3x.secondaryAlignedSpan![1] - aligned3x.secondaryAlignedSpan![0];
    const spanHalf = alignedHalf.secondaryAlignedSpan![1] - alignedHalf.secondaryAlignedSpan![0];

    expect(aligned3x.effectiveTimeRate).toBe(3);
    expect(alignedHalf.effectiveTimeRate).toBe(0.5);
    expect(Math.abs(span3x - span1x / 3)).toBeLessThanOrEqual(2);
    expect(Math.abs(spanHalf - span1x * 2)).toBeLessThanOrEqual(2);
    expect(aligned3x.overlapSecondaryEvents).toBeGreaterThan(aligned1x.overlapSecondaryEvents);
    expect(aligned1x.overlapSecondaryEvents).toBeGreaterThan(alignedHalf.overlapSecondaryEvents);
    expect(aligned3x.overlapSecondaryEvents).toBe(13);

    // 4. Exact formula parity between computeDualTrackAlignmentPreview and weaveWorldPacks under bridge_portal 3x!
    const woven3x = weaveWorldPacks(
      [
        { isPrimary: true, pack: primaryPack, label: '现代主世界' },
        {
          worldKey: 'ancient',
          isPrimary: false,
          pack: secondaryPack,
          label: '古纪副世界',
          calendarAlign: { mode: 'anchor_tick', anchorPrimaryTick, anchorSecondaryTick },
          timeRate: 3,
        },
      ],
      [
        {
          id: 'link_parity_3x',
          kind: 'bridge_portal',
          fromWorldKey: 'main',
          toWorldKey: 'ancient',
          timing: 'present',
          atTick: clockTick,
        },
      ],
    );
    expect(woven3x.ok).toBe(true);
    const wovenSecTicks = woven3x.loaded!.timeIndex
      .filter((t) => worldKeyOfId(t.id, woven3x.config) === 'ancient')
      .map((t) => t.lo)
      .sort((a, b) => a - b);
    expect([wovenSecTicks[0], wovenSecTicks[wovenSecTicks.length - 1]]).toEqual(aligned3x.secondaryAlignedSpan);

    // 5. 0-event sandbox secondary stays cleanly empty without NaN/crash
    const emptySecondary = makeCustomTimelinePack({
      packId: 'preview-empty-sandbox',
      title: '空沙盒副世界',
      originLabel: '2020-01-01',
      endDay: 30,
      events: [],
    });
    const sbPreview = computeDualTrackAlignmentPreview(
      pLoaded,
      validatePackText(JSON.stringify(emptySecondary)).loaded!,
      { mode: 'same_origin', topology: 'bridge_portal', timeRate: 2, binCount: 24 },
    );
    expect(sbPreview.binCount).toBe(24);
    expect(sbPreview.secondaryCount).toBe(0);
    expect(sbPreview.secondaryAlignedSpan).toBeNull();
    expect(sbPreview.overlapU).toBeNull();
    expect(sbPreview.overlapPrimaryEvents).toBe(0);
    expect(sbPreview.overlapSecondaryEvents).toBe(0);
    expect(sbPreview.secondaryBins).toEqual(new Array(24).fill(0));
  });

  it('computeDualTrackAlignmentPreview focus_mainline strips 2000-year ancient outliers so mainlines fill >=50% width, populates per-bin event samples with original calendar dates, and supports zoom override', () => {
    // Primary: origin 0001-01-01, ancient outlier at day 10 (AD 0001) + dense mainline in 2019-05..2021-01 (~day 737180..737800)
    const primaryDays = [10, 737180, 737260, 737340, 737420, 737500, 737580, 737669, 737800];
    const primaryPack = makeCustomTimelinePack({
      packId: 'preview-2000yr-primary',
      title: '双千年主世界',
      originLabel: '0001-01-01',
      endDay: 737850,
      events: primaryDays.map((d, i) => ({
        id: `p2k_ev_${i}`,
        title: i === 0 ? '公元元年远古石碑' : `现代主线事件 #${i}`,
        day: d,
        classification: i === 4 ? 'HARD' : 'SOFT',
        entityIds: ['hero', 'envoy'],
      })),
    });

    // Secondary: origin 1038-01-01, ancient outlier at day 10 + dense mainline in 1096-12..1101-12 (days 21520..23345)
    const secondaryDays = [10, 21520, 21820, 22120, 22420, 22720, 23020, 23345];
    const secondaryPack = makeCustomTimelinePack({
      packId: 'preview-2000yr-secondary',
      title: '古纪城邦副世界',
      originLabel: '1038-01-01',
      endDay: 23400,
      events: secondaryDays.map((d, i) => ({
        id: `s2k_ev_${i}`,
        title: i === 0 ? '千年前城邦奠基' : `城邦正篇事件 #${i}`,
        day: d,
        classification: i === 2 ? 'HARD' : 'SOFT',
        entityIds: ['hero', 'envoy'],
      })),
    });

    const pLoaded = validatePackText(JSON.stringify(primaryPack)).loaded!;
    const sLoaded = validatePackText(JSON.stringify(secondaryPack)).loaded!;
    const pSpan = summarizeWorldTimeSpan(pLoaded);
    const sSpan = summarizeWorldTimeSpan(sLoaded);
    const clockTick = tick(737669, 9);

    // 1. Default viewMode = 'focus_mainline' with 64 bins: strips AD 0001 & 1038 ancient outliers!
    const focused = computeDualTrackAlignmentPreview(pLoaded, sLoaded, {
      mode: 'anchor_tick',
      anchorPrimaryTick: pSpan.denseStart!,
      anchorSecondaryTick: sSpan.denseStart!,
      topology: 'full_merge',
      primaryClockTick: clockTick,
      mergeAtTick: clockTick,
      binCount: 64,
    });
    expect(focused.viewMode).toBe('focus_mainline');
    expect(focused.binCount).toBe(64);
    expect(focused.bins).toHaveLength(64);
    expect(focused.outOfViewPrimaryCount).toBe(1);
    expect(focused.outOfViewSecondaryCount).toBe(1);
    expect(focused.primaryDenseU).not.toBeNull();
    expect(focused.secondaryDenseAlignedU).not.toBeNull();
    // Mainlines occupy a generous readable width (not squished to 1% on the far right!)
    const unionMainSpanU =
      Math.max(focused.primaryDenseU![1], focused.secondaryDenseAlignedU![1])
      - Math.min(focused.primaryDenseU![0], focused.secondaryDenseAlignedU![0]);
    expect(unionMainSpanU).toBeGreaterThanOrEqual(0.5);
    expect(focused.secondaryDenseAlignedU![1] - focused.secondaryDenseAlignedU![0]).toBeGreaterThanOrEqual(0.5);
    expect(focused.overlapPrimaryEvents).toBeGreaterThan(0);
    expect(focused.overlapSecondaryEvents).toBeGreaterThan(0);

    // Per-bin samples carry representative titles (<=3) and each world's own calendar dates
    const populatedPrimaryBins = focused.bins.filter((b) => b.primaryCount > 0);
    const populatedSecondaryBins = focused.bins.filter((b) => b.secondaryCount > 0);
    expect(populatedPrimaryBins.length).toBeGreaterThanOrEqual(4);
    expect(populatedSecondaryBins.length).toBeGreaterThanOrEqual(4);
    for (const b of populatedPrimaryBins) {
      expect(b.primarySamples.length).toBeGreaterThan(0);
      expect(b.primarySamples.length).toBeLessThanOrEqual(3);
      expect(b.primarySamples[0].title).toContain('现代主线事件');
      expect(b.primarySamples[0].origTick).toBeGreaterThanOrEqual(tick(737180, 0));
      expect(b.primarySamples[0].alignedTick).toBe(b.primarySamples[0].origTick);
    }
    for (const b of populatedSecondaryBins) {
      expect(b.secondarySamples.length).toBeGreaterThan(0);
      expect(b.secondarySamples.length).toBeLessThanOrEqual(3);
      expect(b.secondarySamples[0].title).toContain('城邦正篇事件');
      expect(b.secondarySamples[0].origTick).toBeGreaterThanOrEqual(tick(21520, 0));
      expect(b.secondarySamples[0].origTick).toBeLessThanOrEqual(tick(23400, 0));
      expect(b.secondarySamples[0].alignedTick).toBeGreaterThanOrEqual(tick(737180, 0));
      expect(Number.isFinite(b.secondaryOrigMidTick)).toBe(true);
    }

    // 2. Switching to viewMode = 'full_span' reveals all ancient outliers (0 out-of-view) and shows why focus_mainline was needed
    const full = computeDualTrackAlignmentPreview(pLoaded, sLoaded, {
      mode: 'anchor_tick',
      anchorPrimaryTick: pSpan.denseStart!,
      anchorSecondaryTick: sSpan.denseStart!,
      topology: 'full_merge',
      primaryClockTick: clockTick,
      mergeAtTick: clockTick,
      binCount: 64,
      viewMode: 'full_span',
    });
    expect(full.viewMode).toBe('full_span');
    expect(full.outOfViewPrimaryCount).toBe(0);
    expect(full.outOfViewSecondaryCount).toBe(0);
    expect(full.primaryDenseU![1] - full.primaryDenseU![0]).toBeLessThan(0.05);

    // 3. Explicit viewMinTick/viewMaxTick zoom override narrows viewport cleanly around overlap
    const zLo = pSpan.denseStart!;
    const zHi = pSpan.denseEnd!;
    const zoomed = computeDualTrackAlignmentPreview(pLoaded, sLoaded, {
      mode: 'anchor_tick',
      anchorPrimaryTick: pSpan.denseStart!,
      anchorSecondaryTick: sSpan.denseStart!,
      topology: 'full_merge',
      binCount: 64,
      viewMode: 'focus_mainline',
      viewMinTick: zLo,
      viewMaxTick: zHi,
    });
    expect(zoomed.minTick).toBe(zLo);
    expect(zoomed.maxTick).toBe(zHi);
    expect(zoomed.bins.some((b) => b.primaryCount > 0 && b.secondaryCount > 0)).toBe(true);
  });
});
