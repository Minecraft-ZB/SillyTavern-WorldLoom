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
    await engine.reconcile('init');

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
    await engine.reconcile('init');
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
