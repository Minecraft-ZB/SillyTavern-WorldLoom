import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { blankScene, emptyWorld, encodeWorld, timing } from '../../src/hosts/sillytavern/world-draft';

let nextPoolDb: any = null;

vi.mock('pg', () => ({
  default: {
    Pool: class FakePool {
      _db: any;
      constructor() {
        this._db = nextPoolDb;
      }
      on() { return this; }
      async query(sql: string, params?: any[]) {
        if (this._db) return this._db.query(sql, params);
        return { rows: [], rowCount: 0 };
      }
      async connect() {
        if (this._db) return this._db.connect();
        return { query: async () => ({ rows: [], rowCount: 0 }), release() {} };
      }
      async end() {}
    },
  },
}));

const hash = (x: unknown) => createHash('sha256').update(JSON.stringify(x)).digest('hex');

function mockRes() {
  const r: any = { statusCode: 200, headers: {}, body: undefined };
  r.set = (k: string, v: string) => { r.headers[k] = v; return r; };
  r.status = (n: number) => { r.statusCode = n; return r; };
  r.sendStatus = (n: number) => { r.statusCode = n; return r; };
  r.json = (d: any) => { r.body = d; return r; };
  return r;
}

function makeMultiOwnerDb() {
  const heads = new Map<string, {
    rev: number;
    holder: string | null;
    expires: number | null;
    pending: Record<string, string>;
    progress: Record<string, unknown>;
  }>();
  const parts = new Map<string, { name: string; body: string; digest: string }>();
  const jobs = new Map<string, { state: any; plan: string | null }>();
  const atlases = new Map<string, { owner: string; card: string; digest: string; body: string; updated: number }>();
  const events = new Map<string, { id: string; seq: number; source: string; body: string; keys: string[] }[]>();
  const assets = new Map<string, { id: string; kind: string; body: string }[]>();
  let clockSeq = 0;

  const hKey = (owner: string, space: string) => `${owner}\0${space}`;
  const pKey = (owner: string, space: string, name: string) => `${owner}\0${space}\0${name}`;
  const aKey = (owner: string, card: string, digest: string) => `${owner}\0${card}\0${digest}`;

  const query = async (sql: string, params: any[] = []) => {
    const q = sql.replace(/\s+/g, ' ').trim();
    if (q === 'BEGIN' || q === 'COMMIT' || q === 'ROLLBACK' || q.startsWith('SELECT pg_advisory_xact_lock')) {
      return { rows: [], rowCount: 0 };
    }
    if (q.includes('FROM pg_namespace') || q.startsWith('CREATE SCHEMA')) {
      return { rows: [{ '?column?': 1 }], rowCount: 1 };
    }
    if (q.startsWith('CREATE TABLE') || q.startsWith('CREATE INDEX')) {
      return { rows: [], rowCount: 0 };
    }

    // ce.checkpoint_event & ce.checkpoint_asset
    if (q.startsWith('SELECT id,seq,source,body,keys FROM ce.checkpoint_event')) {
      const rows = (events.get(params[0]) || []).slice().sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
      return { rows, rowCount: rows.length };
    }
    if (q.startsWith('DELETE FROM ce.checkpoint_event')) {
      events.set(params[0], []);
      return { rows: [], rowCount: 0 };
    }
    if (q.startsWith('INSERT INTO ce.checkpoint_event')) {
      events.set(params[0], JSON.parse(params[1]));
      return { rows: [], rowCount: 1 };
    }
    if (q.startsWith('SELECT id,kind,body FROM ce.checkpoint_asset')) {
      const rows = (assets.get(params[0]) || []).slice().sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
      return { rows, rowCount: rows.length };
    }
    if (q.startsWith('DELETE FROM ce.checkpoint_asset')) {
      assets.set(params[0], []);
      return { rows: [], rowCount: 0 };
    }
    if (q.startsWith('INSERT INTO ce.checkpoint_asset')) {
      assets.set(params[0], JSON.parse(params[1]));
      return { rows: [], rowCount: 1 };
    }
    if (q.startsWith('SELECT id FROM ce.checkpoint_event WHERE scope=$1 AND keys')) {
      const [scope, terms] = params;
      const termSet = new Set(terms);
      const matched = (events.get(scope) || [])
        .filter((r) => r.keys.some((k) => termSet.has(k)))
        .sort((a, b) => (b.seq - a.seq) || (a.id < b.id ? -1 : 1))
        .map((r) => ({ id: r.id }));
      return { rows: matched, rowCount: matched.length };
    }

    // ce.world_atlas
    if (q.startsWith('SELECT body, digest FROM ce.world_atlas')) {
      const [owner, card] = params;
      const matches = [...atlases.values()]
        .filter((r) => r.owner === owner && r.card === card)
        .sort((a, b) => (b.updated - a.updated) || a.digest.localeCompare(b.digest));
      return { rows: matches.length ? [{ body: matches[0].body, digest: matches[0].digest }] : [], rowCount: matches.length ? 1 : 0 };
    }
    if (q.startsWith('SELECT 1 FROM ce.world_atlas')) {
      const [owner, card, digest] = params;
      const exists = atlases.has(aKey(owner, card, digest));
      return { rows: exists ? [{ '?column?': 1 }] : [], rowCount: exists ? 1 : 0 };
    }
    if (q.startsWith('INSERT INTO ce.world_atlas')) {
      const [owner, card, digest, body] = params;
      atlases.set(aKey(owner, card, digest), { owner, card, digest, body, updated: ++clockSeq });
      return { rows: [], rowCount: 1 };
    }

    // sweep() queries
    if (q.startsWith('SELECT j.owner,j.space FROM ce.atlas_job j JOIN ce.sync_head h')) {
      const [currentBootId] = params;
      const now = Date.now();
      const rows: { owner: string; space: string }[] = [];
      for (const [k, j] of jobs.entries()) {
        const h = heads.get(k);
        if (!h) continue;
        if (!['running', 'pausing', 'cancelling'].includes(j.state?.phase)) continue;
        const expired = h.expires == null || h.expires <= now;
        const differentBoot = (j.state?.bootId || '') !== currentBootId;
        if (expired || differentBoot) {
          const [owner, space] = k.split('\0');
          rows.push({ owner, space });
        }
      }
      return { rows, rowCount: rows.length };
    }
    if (q.startsWith('SELECT h.owner,h.space FROM ce.sync_head h LEFT JOIN ce.atlas_job j')) {
      const live = new Set(['running', 'pausing', 'cancelling', 'paused']);
      const rows: { owner: string; space: string }[] = [];
      for (const [k, h] of heads.entries()) {
        if (!h.holder?.startsWith('job:')) continue;
        const j = jobs.get(k);
        if (!j || !live.has(j.state?.phase || '')) {
          const [owner, space] = k.split('\0');
          rows.push({ owner, space });
        }
      }
      return { rows, rowCount: rows.length };
    }

    // ce.sync_head / ce.sync_part
    if (q.startsWith('INSERT INTO ce.sync_head')) {
      const [owner, space] = params;
      if (!heads.has(hKey(owner, space))) {
        heads.set(hKey(owner, space), { rev: 0, holder: null, expires: null, pending: {}, progress: {} });
      }
      return { rows: [], rowCount: 0 };
    }
    if (q.includes('FROM ce.sync_head') && q.includes('FOR SHARE')) {
      const h = heads.get(hKey(params[0], 'user'));
      return { rows: h ? [{ rev: String(h.rev) }] : [], rowCount: h ? 1 : 0 };
    }
    if (q.includes('FROM ce.sync_head') && q.includes('FOR UPDATE')) {
      const [owner, space] = params;
      const h = heads.get(hKey(owner, space))!;
      const now = Date.now();
      const busy = Boolean(h.holder?.startsWith('job:') || (h.expires && h.expires > now));
      const seconds = h.expires ? Math.max(0, Math.ceil((h.expires - now) / 1000)) : 0;
      return {
        rows: [{
          rev: String(h.rev),
          holder: h.holder,
          busy,
          seconds,
          pending: structuredClone(h.pending),
          progress: structuredClone(h.progress),
        }],
        rowCount: 1,
      };
    }
    if (q.startsWith('SELECT name,digest,octet_length(body) AS bytes FROM ce.sync_part')) {
      const [owner, space] = params;
      const rows: any[] = [];
      for (const [k, v] of parts.entries()) {
        if (k.startsWith(`${owner}\0${space}\0`)) {
          rows.push({ name: v.name, digest: v.digest, bytes: Buffer.byteLength(v.body) });
        }
      }
      return { rows, rowCount: rows.length };
    }
    if (q.startsWith('INSERT INTO ce.sync_part')) {
      const [owner, space, json] = params;
      for (const r of JSON.parse(json)) {
        parts.set(pKey(owner, space, r.name), { name: r.name, body: r.body, digest: r.digest });
      }
      return { rows: [], rowCount: 1 };
    }
    if (q.startsWith('DELETE FROM ce.sync_part')) {
      const [owner, space, names] = params;
      for (const n of names) parts.delete(pKey(owner, space, n));
      return { rows: [], rowCount: 0 };
    }
    if (q.startsWith('SELECT name,body FROM ce.sync_part')) {
      const [owner, space, names] = params;
      const rows: any[] = [];
      for (const [k, v] of parts.entries()) {
        if (!k.startsWith(`${owner}\0${space}\0`)) continue;
        if (names ? names.includes(v.name) : v.name.startsWith('cache.') || v.name.startsWith('scout.')) {
          rows.push({ name: v.name, body: v.body });
        }
      }
      return { rows, rowCount: rows.length };
    }
    if (q.startsWith('UPDATE ce.sync_head SET holder=NULL,expires=NULL WHERE')) {
      const [owner, space] = params;
      const h = heads.get(hKey(owner, space))!;
      h.holder = null;
      h.expires = null;
      return { rows: [], rowCount: 1 };
    }
    if (q.startsWith('UPDATE ce.sync_head SET holder=$3,expires=NULL WHERE')) {
      const [owner, space, holder] = params;
      const h = heads.get(hKey(owner, space))!;
      h.holder = holder;
      h.expires = null;
      return { rows: [], rowCount: 1 };
    }
    if (q.startsWith('UPDATE ce.sync_head SET holder=$3,expires=clock_timestamp()')) {
      const [owner, space, holder, progress, pending] = params;
      const h = heads.get(hKey(owner, space))!;
      h.holder = holder;
      h.expires = Date.now() + 90_000;
      if (progress) h.progress = progress;
      if (pending) h.pending = structuredClone(pending);
      if (q.includes('rev=rev+1')) h.rev++;
      return { rows: [{ rev: String(h.rev) }], rowCount: 1 };
    }
    if (q.startsWith('UPDATE ce.sync_head SET rev=rev+1,pending=$3,progress=$4')) {
      const [owner, space, pending, progress] = params;
      const h = heads.get(hKey(owner, space))!;
      h.rev++;
      h.pending = structuredClone(pending);
      h.progress = progress;
      return { rows: [{ rev: String(h.rev) }], rowCount: 1 };
    }
    if (q.startsWith('UPDATE ce.sync_head SET rev=rev+1,pending=$3 WHERE')) {
      const [owner, space, pending] = params;
      const h = heads.get(hKey(owner, space))!;
      h.rev++;
      h.pending = structuredClone(pending);
      return { rows: [{ rev: String(h.rev) }], rowCount: 1 };
    }
    if (q.startsWith('UPDATE ce.sync_head SET holder=NULL,expires=NULL,rev=rev+1')) {
      const [owner, space, progress] = params;
      const h = heads.get(hKey(owner, space))!;
      h.holder = null;
      h.expires = null;
      h.rev++;
      h.progress = progress;
      return { rows: [{ rev: String(h.rev) }], rowCount: 1 };
    }
    if (q.startsWith('UPDATE ce.sync_head SET expires=')) {
      const [owner, space] = params;
      heads.get(hKey(owner, space))!.expires = Date.now() + 90_000;
      return { rows: [], rowCount: 1 };
    }
    if (q.startsWith('UPDATE ce.sync_head SET pending=$3,expires=')) {
      const [owner, space, pending] = params;
      const h = heads.get(hKey(owner, space))!;
      h.pending = structuredClone(pending);
      h.expires = Date.now() + 90_000;
      return { rows: [], rowCount: 1 };
    }

    // ce.atlas_job
    if (q.includes("to_regclass('ce.atlas_job')")) {
      return { rows: [{ tbl: 'ce.atlas_job' }], rowCount: 1 };
    }
    if (q.startsWith('SELECT space,state FROM ce.atlas_job')) {
      const [owner] = params;
      const rows: { space: string; state: any }[] = [];
      for (const [k, j] of jobs.entries()) {
        const [o, sp] = k.split('\0');
        if (o === owner) rows.push({ space: sp, state: structuredClone(j.state) });
      }
      rows.sort((a, b) => (b.state?.updated || 0) - (a.state?.updated || 0));
      return { rows, rowCount: rows.length };
    }
    if (q.startsWith('SELECT state') && q.includes('FROM ce.atlas_job')) {
      const [owner, space] = params;
      const j = jobs.get(hKey(owner, space));
      return {
        rows: j ? [{ state: structuredClone(j.state), ...(q.includes(',plan') ? { plan: j.plan } : {}) }] : [],
        rowCount: j ? 1 : 0,
      };
    }
    if (q.startsWith('INSERT INTO ce.atlas_job')) {
      const [owner, space, state, plan] = params;
      jobs.set(hKey(owner, space), { state: structuredClone(state), plan });
      return { rows: [], rowCount: 1 };
    }
    if (q.startsWith('UPDATE ce.atlas_job')) {
      const [owner, space, state, drop] = params;
      const j = jobs.get(hKey(owner, space))!;
      j.state = structuredClone(state);
      if (drop) j.plan = null;
      return { rows: [], rowCount: 1 };
    }

    throw new Error(`Unhandled SQL in multi-owner fake DB: ${q}`);
  };

  return {
    heads,
    parts,
    jobs,
    atlases,
    events,
    assets,
    query,
    async connect() {
      return { query, release() {} };
    },
  };
}

function makeSandboxPack(opts: { title: string; entities: number; events: number }) {
  const d = emptyWorld();
  d.fresh = false;
  d.world.pack_id = 'ce_multi_owner_v1';
  d.world.title = opts.title;
  d.world.description = `${opts.title} description`;
  d.world.sandbox = { hints: [] };
  d.world.coverage.end = { day: Math.max(30, opts.events + 5), minute: 1439 };
  for (let i = 1; i <= opts.entities; i++) {
    d.world.entities.push({
      id: `person_${i}`,
      kind: 'person',
      name: `${opts.title} 角色 ${i}`,
      aliases: [],
      static_description: `设定 ${i}`,
      source_refs: ['author'],
    });
  }
  for (let i = 1; i <= opts.events; i++) {
    const ev = blankScene('author');
    ev.id = `ev_${i}`;
    ev.title = `事件 ${i}`;
    ev.when = timing(i, '09:00');
    ev.summary = `第 ${i} 天发生事件 ${i}。`;
    ev.entity_ids = opts.entities > 0 ? ['person_1'] : ['world'];
    ev.visibility = { mode: 'public', knower_ids: [] };
    d.world.events.push(ev);
  }
  return encodeWorld(d);
}

function makePlan(tag: string) {
  const title = `第 1 章 · ${tag}`;
  const body = `${tag}：港口的钟声在黎明时敲响。`;
  const keys = ['港口'];
  const unitHash = hash([title, keys, body]);
  const routeFp = hash(['deepseek', 'deepseek-flash', null, null, null]);
  return {
    unitHash,
    plan: {
      title: `Plan ${tag}`,
      kind: 'read',
      settings: {
        counts: { extract: 1, review: 1, scout: 1 },
        policy: { calls: 10, rpm: 0, usd: 0, retries: 0, split: false, timeout: 10 },
        merge: 1,
        reviewChars: 4000,
        channels: {
          extract: { isolated: true, prefix: '', tools: false, effort: 'off' },
          review: { isolated: true, prefix: '', tools: false, effort: 'off' },
        },
        fill: false,
        refresh: false,
        failedOnly: false,
        output: 0,
        audit: 0,
      },
      batches: [[{ hash: unitHash, body, keys, lane: '历史任务', refs: [{ book: 'B', uid: '1', title, part: 1 }] }]],
      peers: [{ hash: unitHash }],
      routes: {
        '历史任务': { id: 'flash', model: 'deepseek-flash', source: 'deepseek', fingerprint: routeFp },
        review: { id: 'flash', model: 'deepseek-flash', source: 'deepseek', fingerprint: routeFp },
      },
    },
  };
}

function writeChat(chatsDir: string, character: string, file: string, owner: string, opts: {
  sessionId?: string;
  branchId?: string;
  packHash?: string;
  saveToken?: string;
} = {}) {
  const charDir = join(chatsDir, character);
  mkdirSync(charDir, { recursive: true });
  const chatId = file.replace(/\.jsonl$/i, '');
  const sessionId = opts.sessionId ?? `sess_${owner}`;
  const branchId = opts.branchId ?? `br_${owner}`;
  const packHash = opts.packHash ?? 'a'.repeat(64);
  const canonEngine = {
    enabled: true,
    sessionId,
    branchId,
    packHash,
    chatId,
    revision: 2,
    saveToken: opts.saveToken ?? `tok_${owner}`,
    ledgerRecords: [],
  };
  writeFileSync(join(charDir, file), JSON.stringify({ chat_metadata: { canonEngine } }) + '\n', 'utf8');
  const digest = hash([chatId, sessionId, branchId, packHash]);
  const universalScope = hash(['chat-v2', hash(['owner', owner]), character, digest]);
  return { canonEngine, digest, universalScope };
}

async function initServerWithScope(scopeConfig: Record<string, unknown>, db: any) {
  vi.resetModules();
  nextPoolDb = db;
  vi.doMock('node:fs/promises', async () => {
    const actual = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
    return {
      ...actual,
      readFile: async (p: any, enc?: any) => String(p).endsWith('scope.json')
        ? JSON.stringify(scopeConfig)
        : actual.readFile(p, enc),
    };
  });
  const mod = await import('../../server/canon-memory/index.mjs');
  const handlers: Record<string, any> = {};
  await mod.init({ post: (p: string, fn: any) => { handlers[p] = fn; } });
  return { mod, handlers };
}

describe('R2 multi-owner whitelist & physical PG isolation', () => {
  let dir: string;

  beforeEach(() => {
    nextPoolDb = null;
    dir = mkdtempSync(join(tmpdir(), 'ce-r2-multi-owner-'));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.doUnmock('node:fs/promises');
    vi.resetModules();
    rmSync(dir, { recursive: true, force: true });
  });

  describe('allowedOwnersOf & isAllowedOwner helpers (sync.mjs + index.mjs re-export)', () => {
    it('supports single owner, owners-only, merged deduplication, and rejects empty/whitespace/non-string/control chars', async () => {
      const syncMod = await import('../../server/canon-memory/sync.mjs');
      const indexMod = await import('../../server/canon-memory/index.mjs');

      expect(indexMod.allowedOwnersOf).toBe(syncMod.allowedOwnersOf);
      expect(indexMod.isAllowedOwner).toBe(syncMod.isAllowedOwner);

      const { allowedOwnersOf, isAllowedOwner } = indexMod;

      // Single owner only (legacy)
      expect([...allowedOwnersOf({ owner: 'alice' })]).toEqual(['alice']);
      expect(isAllowedOwner({ owner: 'alice' }, 'alice')).toBe(true);
      expect(isAllowedOwner({ owner: 'alice' }, 'bob')).toBe(false);

      // owners array only (no owner field)
      const ownersOnly = { owners: ['ownerA', 'ownerB', 'ownerA'] };
      expect([...allowedOwnersOf(ownersOnly)]).toEqual(['ownerA', 'ownerB']);
      expect(isAllowedOwner(ownersOnly, 'ownerA')).toBe(true);
      expect(isAllowedOwner(ownersOnly, 'ownerB')).toBe(true);
      expect(isAllowedOwner(ownersOnly, 'ownerC')).toBe(false);

      // owner + owners merged, trimmed & deduplicated
      const merged = {
        owner: '  ownerA  ',
        owners: ['ownerB', 'ownerA', '  ownerB  ', 'ownerD'],
      };
      expect([...allowedOwnersOf(merged)]).toEqual(['ownerA', 'ownerB', 'ownerD']);
      expect(isAllowedOwner(merged, 'ownerA')).toBe(true);
      expect(isAllowedOwner(merged, 'ownerB')).toBe(true);
      expect(isAllowedOwner(merged, 'ownerD')).toBe(true);
      // Untrimmed input is strictly rejected by isAllowedOwner
      expect(isAllowedOwner(merged, ' ownerA ')).toBe(false);
      expect(isAllowedOwner(merged, 'ownerA ')).toBe(false);

      // Rejects non-strings, empty/whitespace-only, and control chars (\x00-\x1f)
      const dirty: any = {
        owner: 'bad\x00owner',
        owners: [
          '',
          '   ',
          null,
          undefined,
          42,
          {},
          ['nested'],
          'bad\x00null',
          'bad\nnewline',
          'bad\rcr',
          'bad\ttab',
          'bad\x1funit',
          'valid-user',
        ],
      };
      expect([...allowedOwnersOf(dirty)]).toEqual(['valid-user']);
      expect(isAllowedOwner(dirty, 'valid-user')).toBe(true);
      expect(isAllowedOwner(dirty, 'bad\x00owner')).toBe(false);
      expect(isAllowedOwner(dirty, 'bad\nnewline')).toBe(false);
      expect(isAllowedOwner(dirty, 'bad\x1funit')).toBe(false);
      expect(isAllowedOwner(dirty, '')).toBe(false);
      expect(isAllowedOwner(dirty, '   ')).toBe(false);
      expect(isAllowedOwner(dirty, null as any)).toBe(false);
      expect(isAllowedOwner(dirty, 123 as any)).toBe(false);

      // Null / missing / empty config returns empty Set
      expect(allowedOwnersOf(null as any).size).toBe(0);
      expect(allowedOwnersOf(undefined as any).size).toBe(0);
      expect(allowedOwnersOf({}).size).toBe(0);
      expect(allowedOwnersOf({ owner: '   ', owners: ['', '\t'] }).size).toBe(0);
    });

    it('init() accepts owners-only scope.json and rejects empty/invalid account configs', async () => {
      const db = makeMultiOwnerDb();
      const { mod, handlers } = await initServerWithScope({ owners: ['ownerA', 'ownerB'], universal: true }, db);
      try {
        const resA = mockRes();
        await handlers['/capabilities']({ user: { profile: { handle: 'ownerA' }, directories: { chats: dir } } }, resA);
        expect(resA.statusCode).toBe(200);
        expect(resA.body.namespace).toBe(hash(['owner', 'ownerA']));

        const resB = mockRes();
        await handlers['/capabilities']({ user: { profile: { handle: 'ownerB' }, directories: { chats: dir } } }, resB);
        expect(resB.statusCode).toBe(200);
        expect(resB.body.namespace).toBe(hash(['owner', 'ownerB']));
      } finally {
        await mod.exit();
      }

      // Empty config still fails init with 'Missing account'
      await expect(initServerWithScope({ owner: '  ', owners: ['', 'bad\nuser'], universal: true }, db)).rejects.toThrow('Missing account');
    });
  });

  describe('/capabilities multi-owner namespace isolation', () => {
    it('returns distinct per-owner namespace hashes for Owner A and Owner B and 403 for Owner C', async () => {
      const db = makeMultiOwnerDb();
      const { mod, handlers } = await initServerWithScope({ owner: 'ownerA', owners: ['ownerB'], universal: true }, db);
      try {
        const resA = mockRes();
        await handlers['/capabilities']({ user: { profile: { handle: 'ownerA' }, directories: { chats: dir } } }, resA);
        expect(resA.statusCode).toBe(200);
        expect(resA.body.namespace).toBe(hash(['owner', 'ownerA']));

        const resB = mockRes();
        await handlers['/capabilities']({ user: { handle: 'ownerB', directories: { chats: dir } } }, resB);
        expect(resB.statusCode).toBe(200);
        expect(resB.body.namespace).toBe(hash(['owner', 'ownerB']));
        expect(resA.body.namespace).not.toBe(resB.body.namespace);

        const resC = mockRes();
        await handlers['/capabilities']({ user: { profile: { handle: 'ownerC' }, directories: { chats: dir } } }, resC);
        expect(resC.statusCode).toBe(403);
      } finally {
        await mod.exit();
      }
    });
  });

  describe('/atlas multi-owner isolation', () => {
    it('isolates ce.world_atlas rows and downgrade guards per owner for the same card hash and rejects Owner C with 403', async () => {
      const { registerAtlas } = await import('../../server/canon-memory/index.mjs');
      const db = makeMultiOwnerDb();
      const handlers: Record<string, any> = {};
      registerAtlas({ post: (p: string, fn: any) => { handlers[p] = fn; } }, db, { owner: 'ownerA', owners: ['ownerB'] });

      const card = 'c'.repeat(64);
      const packA = makeSandboxPack({ title: 'OwnerA World', entities: 6, events: 6 });
      const packB = makeSandboxPack({ title: 'OwnerB World', entities: 1, events: 1 });
      const call = async (owner: string, body: any) => {
        const res = mockRes();
        await handlers['/atlas']({ user: { profile: { handle: owner }, directories: { chats: dir } }, body }, res);
        return res;
      };

      // Owner A saves a large atlas for card X
      const saveA = await call('ownerA', { action: 'save', card, text: packA });
      expect(saveA.statusCode).toBe(200);
      expect(saveA.body.digest).toBe(hash(packA));

      // Owner B reads card X -> gets { text: null } (zero leakage!)
      const readBEmpty = await call('ownerB', { action: 'read', card });
      expect(readBEmpty.statusCode).toBe(200);
      expect(readBEmpty.body).toEqual({ text: null });

      // Owner B saves its own smaller atlas for the SAME card X without colliding or hitting Owner A's downgrade guard
      const saveB = await call('ownerB', { action: 'save', card, text: packB });
      expect(saveB.statusCode).toBe(200);
      expect(saveB.body.digest).toBe(hash(packB));

      // Each owner reads back ONLY its own version
      const readA = await call('ownerA', { action: 'read', card });
      expect(readA.statusCode).toBe(200);
      expect(readA.body.text).toBe(packA);

      const readB = await call('ownerB', { action: 'read', card });
      expect(readB.statusCode).toBe(200);
      expect(readB.body.text).toBe(packB);

      // Unauthorized Owner C gets 403 on both read and save
      expect((await call('ownerC', { action: 'read', card })).statusCode).toBe(403);
      expect((await call('ownerC', { action: 'save', card, text: packB })).statusCode).toBe(403);
    });
  });

  describe('/sync multi-owner isolation', () => {
    it('isolates ce.sync_head and ce.sync_part per owner for the same space hash and rejects Owner C with 403', async () => {
      const { registerSync } = await import('../../server/canon-memory/sync.mjs');
      const db = makeMultiOwnerDb();
      const handlers: Record<string, any> = {};
      registerSync({ post: (p: string, fn: any) => { handlers[p] = fn; } }, db, { owner: 'ownerA', owners: ['ownerB'] }, true);

      const space = 'd'.repeat(64);
      const partName = `cache.${'e'.repeat(64)}`;
      const partValueA = { items: [{ kind: 'history', name: 'A-only' }], issues: [], reviewed: true };
      const partValueB = { items: [{ kind: 'history', name: 'B-only' }], issues: [], reviewed: false };

      const call = async (owner: string, body: any) => {
        const res = mockRes();
        await handlers['/sync']({ user: { profile: { handle: owner }, directories: { chats: dir } }, body }, res);
        return res;
      };

      // Owner A writes sync_part for space X and claims a lease
      const patchA = await call('ownerA', {
        space,
        action: 'patch',
        rev: '0',
        changes: [{ name: partName, value: partValueA }],
      });
      expect(patchA.statusCode).toBe(200);
      expect(patchA.body.rev).toBe('1');

      const claimA = await call('ownerA', {
        space,
        action: 'claim',
        rev: '1',
        progress: { total: 4, done: 1, stage: 'read' },
      });
      expect(claimA.statusCode).toBe(200);
      expect(claimA.body.token).toBeTruthy();

      // Owner B lists space X -> sees 0 parts, rev '0', and NOT busy despite Owner A's active lease!
      const listB = await call('ownerB', { space, action: 'list' });
      expect(listB.statusCode).toBe(200);
      expect(listB.body.parts).toEqual([]);
      expect(listB.body.rev).toBe('0');
      expect(listB.body.busy).toBe(false);

      // Owner B directly requesting Owner A's part name sees nothing
      const getBEmpty = await call('ownerB', { space, action: 'get', rev: '0', names: [partName] });
      expect(getBEmpty.statusCode).toBe(200);
      expect(getBEmpty.body.parts).toEqual([]);

      // Owner B writes its own part to space X without colliding with Owner A's data or lease
      const patchB = await call('ownerB', {
        space,
        action: 'patch',
        rev: '0',
        changes: [{ name: partName, value: partValueB }],
      });
      expect(patchB.statusCode).toBe(200);
      expect(patchB.body.rev).toBe('1');

      // Both owners still read their own distinct payloads
      const getA = await call('ownerA', { space, action: 'get', rev: '1', names: [partName] });
      expect(getA.statusCode).toBe(200);
      expect(JSON.parse(getA.body.parts[0].body)).toEqual(partValueA);

      const getB = await call('ownerB', { space, action: 'get', rev: '1', names: [partName] });
      expect(getB.statusCode).toBe(200);
      expect(JSON.parse(getB.body.parts[0].body)).toEqual(partValueB);

      // Unauthorized Owner C gets 403
      expect((await call('ownerC', { space, action: 'list' })).statusCode).toBe(403);
      expect((await call('ownerC', { space, action: 'get', rev: '0', names: [partName] })).statusCode).toBe(403);
    });
  });

  describe('verifyFamily, /verify, & /search multi-owner isolation', () => {
    it('accepts each owner’s own chat-v2 scope, rejects cross-owner scope replay (403 / throws scope), and rejects Owner C with 403', async () => {
      const chatsA = join(dir, 'chatsA');
      const chatsB = join(dir, 'chatsB');
      const chatsC = join(dir, 'chatsC');

      // Identical character, filename, sessionId, branchId, packHash on BOTH owners' disks
      // so the ONLY difference in chat-v2 scope is hash(['owner', reqOwner])!
      const sharedMeta = { sessionId: 'sess_same', branchId: 'br_same', packHash: 'f'.repeat(64) };
      const chatA = writeChat(chatsA, 'Hero', 'story.jsonl', 'ownerA', { ...sharedMeta, saveToken: 'sv_A' });
      const chatB = writeChat(chatsB, 'Hero', 'story.jsonl', 'ownerB', { ...sharedMeta, saveToken: 'sv_B' });
      writeChat(chatsC, 'Hero', 'story.jsonl', 'ownerC', { ...sharedMeta, saveToken: 'sv_C' });

      expect(chatA.universalScope).not.toBe(chatB.universalScope);

      const db = makeMultiOwnerDb();
      const config = { owner: 'ownerA', owners: ['ownerB'], universal: true };
      const { mod, handlers } = await initServerWithScope(config, db);
      try {
        // Direct verifyFamily checks
        expect(() => mod.verifyFamily(config, { scope: chatA.universalScope, character: 'Hero', file: 'story.jsonl' }, chatA.canonEngine, 'ownerA')).not.toThrow();
        expect(() => mod.verifyFamily(config, { scope: chatB.universalScope, character: 'Hero', file: 'story.jsonl' }, chatB.canonEngine, 'ownerB')).not.toThrow();

        // Cross-owner replay MUST throw 'scope' in BOTH directions!
        expect(() => mod.verifyFamily(config, { scope: chatA.universalScope, character: 'Hero', file: 'story.jsonl' }, chatB.canonEngine, 'ownerB')).toThrow('scope');
        expect(() => mod.verifyFamily(config, { scope: chatB.universalScope, character: 'Hero', file: 'story.jsonl' }, chatA.canonEngine, 'ownerA')).toThrow('scope');
        // Unauthorized owner C throws 'scope'
        expect(() => mod.verifyFamily(config, { scope: chatA.universalScope, character: 'Hero', file: 'story.jsonl' }, chatA.canonEngine, 'ownerC')).toThrow('scope');

        // /search route tests
        const searchReq = async (owner: string, chats: string, scope: string) => {
          const res = mockRes();
          await handlers['/search']({
            user: { profile: { handle: owner }, directories: { chats } },
            body: { scope, character: 'Hero', file: 'story.jsonl', terms: [] },
          }, res);
          return res;
        };

        const okA = await searchReq('ownerA', chatsA, chatA.universalScope);
        expect(okA.statusCode).toBe(200);
        expect(okA.body.scope).toBe(chatA.universalScope);

        const okB = await searchReq('ownerB', chatsB, chatB.universalScope);
        expect(okB.statusCode).toBe(200);
        expect(okB.body.scope).toBe(chatB.universalScope);

        // Owner B presenting Owner A's scope -> 403!
        expect((await searchReq('ownerB', chatsB, chatA.universalScope)).statusCode).toBe(403);
        // Owner A presenting Owner B's scope -> 403!
        expect((await searchReq('ownerA', chatsA, chatB.universalScope)).statusCode).toBe(403);
        // Unauthorized Owner C -> 403!
        expect((await searchReq('ownerC', chatsC, chatA.universalScope)).statusCode).toBe(403);

        // /verify route tests in universal mode
        const verifyReq = async (owner: string, chats: string) => {
          const res = mockRes();
          await handlers['/verify']({
            user: { profile: { handle: owner }, directories: { chats } },
            body: { character: 'Hero', file: 'story.jsonl' },
          }, res);
          return res;
        };
        expect((await verifyReq('ownerA', chatsA)).body).toEqual({ ok: true, saveToken: 'sv_A' });
        expect((await verifyReq('ownerB', chatsB)).body).toEqual({ ok: true, saveToken: 'sv_B' });
        expect((await verifyReq('ownerC', chatsC)).statusCode).toBe(403);
      } finally {
        await mod.exit();
      }
    });

    it('blocks secondary owner in owners[] from inheriting legacy non-universal single-checkpoint scope/family of config.owner', async () => {
      const chatsA = join(dir, 'legacyA');
      const chatsB = join(dir, 'legacyB');
      const sharedMeta = { sessionId: 'sess_leg', branchId: 'br_leg', packHash: '9'.repeat(64) };
      const chatA = writeChat(chatsA, 'Hero', 'legacy.jsonl', 'ownerA', { ...sharedMeta, saveToken: 'sv_leg_A' });
      const chatB = writeChat(chatsB, 'Hero', 'legacy.jsonl', 'ownerB', { ...sharedMeta, saveToken: 'sv_leg_B' });
      const legacyScope = chatA.digest;
      const legacyFamily = hash([sharedMeta.sessionId, sharedMeta.branchId, sharedMeta.packHash]);

      const legacyMultiConfig = {
        owner: 'ownerA',
        owners: ['ownerB'],
        universal: false,
        character: 'Hero',
        file: 'legacy.jsonl',
        scope: legacyScope,
        family: legacyFamily,
      };
      const db = makeMultiOwnerDb();
      const { mod, handlers } = await initServerWithScope(legacyMultiConfig, db);
      try {
        // Primary config.owner ('ownerA') still works on legacy single-checkpoint scope
        expect(() => mod.verifyFamily(legacyMultiConfig, { scope: legacyScope, character: 'Hero', file: 'legacy.jsonl' }, chatA.canonEngine, 'ownerA')).not.toThrow();

        // Secondary owner ('ownerB') MUST NOT inherit config.owner's legacy single-checkpoint scope/family!
        expect(() => mod.verifyFamily(legacyMultiConfig, { scope: legacyScope, character: 'Hero', file: 'legacy.jsonl' }, chatB.canonEngine, 'ownerB')).toThrow('scope');

        const searchA = mockRes();
        await handlers['/search']({
          user: { profile: { handle: 'ownerA' }, directories: { chats: chatsA } },
          body: { scope: legacyScope, character: 'Hero', file: 'legacy.jsonl', terms: [] },
        }, searchA);
        expect(searchA.statusCode).toBe(200);

        const searchB = mockRes();
        await handlers['/search']({
          user: { profile: { handle: 'ownerB' }, directories: { chats: chatsB } },
          body: { scope: legacyScope, character: 'Hero', file: 'legacy.jsonl', terms: [] },
        }, searchB);
        expect(searchB.statusCode).toBe(403);

        const verifyA = mockRes();
        await handlers['/verify']({
          user: { profile: { handle: 'ownerA' }, directories: { chats: chatsA } },
          body: { character: 'Hero', file: 'legacy.jsonl' },
        }, verifyA);
        expect(verifyA.statusCode).toBe(200);
        expect(verifyA.body).toEqual({ ok: true, saveToken: 'sv_leg_A' });

        const verifyB = mockRes();
        await handlers['/verify']({
          user: { profile: { handle: 'ownerB' }, directories: { chats: chatsB } },
          body: { character: 'Hero', file: 'legacy.jsonl' },
        }, verifyB);
        expect(verifyB.statusCode).toBe(403);
      } finally {
        await mod.exit();
      }
    });
  });

  describe('/jobs multi-owner & concurrent same-space isolation', () => {
    it('isolates job list, status, active running map, pause control, and crash recovery per owner even on the identical space hash', async () => {
      const { registerJobs } = await import('../../server/canon-memory/jobs.mjs');
      const db = makeMultiOwnerDb();
      const space = '7'.repeat(64);
      const { plan: planA, unitHash: unitHashA } = makePlan('OwnerA-Card');
      const { plan: planB } = makePlan('OwnerB-Card');

      let releaseA!: () => void;
      const gateA = new Promise<void>((r) => { releaseA = r; });
      let startedAResolve!: () => void;
      const startedA = new Promise<void>((r) => { startedAResolve = r; });

      let releaseB!: () => void;
      const gateB = new Promise<void>((r) => { releaseB = r; });
      let startedBResolve!: () => void;
      const startedB = new Promise<void>((r) => { startedBResolve = r; });

      const models = vi.fn(async (user: any, routes: any) => {
        const handle = user.profile.handle as string;
        const senders = Object.fromEntries(Object.keys(routes).map((lane) => [lane, async (body: any) => {
          const rows = JSON.parse(body.messages.at(-1).content);
          if (handle === 'ownerA' && lane === '历史任务') {
            startedAResolve();
            await gateA;
          }
          if (handle === 'ownerB' && lane === '历史任务') {
            startedBResolve();
            await gateB;
          }
          if (lane === 'review') {
            return {
              status: 200,
              data: {
                choices: [{
                  message: {
                    content: JSON.stringify({
                      reviews: rows.map((r: any) => ({ id: r.id, issues: [] })),
                    }),
                  },
                }],
                usage: { prompt_tokens: 20, completion_tokens: 10 },
              },
            };
          }
          return {
            status: 200,
            data: {
              choices: [{
                message: {
                  content: JSON.stringify({
                    entries: rows.map((r: any) => ({
                      id: r.id,
                      items: [{ kind: 'history', name: r.title, text: r.body, quote: r.body, result: '已记录' }],
                    })),
                  }),
                },
              }],
              usage: { prompt_tokens: 40, completion_tokens: 20 },
            },
          };
        }]));
        return { pins: { '历史任务': `pin-${handle}`, review: `rev-${handle}` }, senders };
      });

      const handlers: Record<string, any> = {};
      const shutdown = registerJobs(
        { post: (p: string, fn: any) => { handlers[p] = fn; } },
        db,
        { owner: 'ownerA', owners: ['ownerB'] },
        models,
      );

      const call = async (owner: string, body: any) => {
        const res = mockRes();
        await handlers['/jobs']({
          user: { profile: { handle: owner }, directories: { chats: dir, root: dir } },
          body,
        }, res);
        return res;
      };

      try {
        // Unauthorized Owner C gets 403
        expect((await call('ownerC', { action: 'list' })).statusCode).toBe(403);
        expect((await call('ownerC', { action: 'status', space })).statusCode).toBe(403);

        // 1. Owner A starts a job on `space` and stays in-flight in the `running` map
        const jobIdA = 'job_' + 'a'.repeat(24);
        const startA = await call('ownerA', { action: 'start', space, id: jobIdA, rev: '0', plan: planA });
        expect(startA.statusCode).toBe(200);
        await startedA;

        // 2. Owner B sees ZERO of Owner A's jobs in list & status for the SAME `space`
        const listB = await call('ownerB', { action: 'list' });
        expect(listB.statusCode).toBe(200);
        expect(listB.body.jobs).toEqual([]);

        const statusBEmpty = await call('ownerB', { action: 'status', space });
        expect(statusBEmpty.statusCode).toBe(200);
        expect(statusBEmpty.body.job).toBeNull();

        // 3. Owner B concurrently starts its own job on the EXACT SAME `space` hash!
        // If `running` were keyed only by `space`, this would fail with 409 'busy'!
        const jobIdB = 'job_' + 'b'.repeat(24);
        const startB = await call('ownerB', { action: 'start', space, id: jobIdB, rev: '0', plan: planB });
        expect(startB.statusCode).toBe(200);
        await startedB;

        // List returns strictly owner-scoped jobs
        const listA = await call('ownerA', { action: 'list' });
        expect(listA.body.jobs.map((j: any) => j.id)).toEqual([jobIdA]);
        const listBRunning = await call('ownerB', { action: 'list' });
        expect(listBRunning.body.jobs.map((j: any) => j.id)).toEqual([jobIdB]);

        // 4. Owner B pauses its job on `space` -> MUST NOT pause Owner A's concurrent job on the same `space`!
        const pauseB = await call('ownerB', { action: 'pause', space, id: jobIdB, epoch: 1 });
        expect(pauseB.statusCode).toBe(200);
        expect(pauseB.body.job.phase).toBe('pausing');

        // Owner A's job is still 'running'
        const statusAStillRunning = await call('ownerA', { action: 'status', space });
        expect(statusAStillRunning.body.job.phase).toBe('running');

        // Release both gates
        releaseB();
        releaseA();

        // Wait for Owner A to complete ('done') and Owner B to settle ('paused' or 'done' depending on in-flight commit)
        let rowA = db.jobs.get(`ownerA\0${space}`)!;
        let rowB = db.jobs.get(`ownerB\0${space}`)!;
        for (let i = 0; i < 80 && (rowA.state.phase !== 'done' || ['running', 'pausing'].includes(rowB.state.phase)); i++) {
          await new Promise((r) => setTimeout(r, 20));
          rowA = db.jobs.get(`ownerA\0${space}`)!;
          rowB = db.jobs.get(`ownerB\0${space}`)!;
        }

        // Owner A finished cleanly (completed both extract AND review — proving Owner B's pause never touched Owner A's ctrl!)
        expect(rowA.state.phase).toBe('done');
        expect(rowA.state.reviewed).toBe(1);
        expect(db.parts.has(`ownerA\0${space}\0cache.${unitHashA}`)).toBe(true);
        // Owner B paused after in-flight extract without advancing into review
        expect(rowB.state.phase).toBe('paused');
        expect(rowB.state.reviewed).toBe(0);

        // 5. Crash-recovery isolation on identical `space` hash:
        // Simulate Owner A running live on `space2` while Owner B has a crashed stale-bootId job on the SAME `space2`.
        const space2 = '8'.repeat(64);
        let releaseA2!: () => void;
        const gateA2 = new Promise<void>((r) => { releaseA2 = r; });
        let startedA2Resolve!: () => void;
        const startedA2 = new Promise<void>((r) => { startedA2Resolve = r; });
        models.mockImplementationOnce(async (_u: any, routes: any) => ({
          pins: { '历史任务': 'p', review: 'r' },
          senders: Object.fromEntries(Object.keys(routes).map((lane) => [lane, async () => {
            if (lane === '历史任务') {
              startedA2Resolve();
              await gateA2;
            }
            throw new Error('stop-after-check');
          }])),
        }));

        const startA2 = await call('ownerA', { action: 'start', space: space2, id: 'job_' + 'c'.repeat(24), rev: '0', plan: planA });
        expect(startA2.statusCode).toBe(200);
        await startedA2;

        // Inject a crashed Owner B job from a previous boot on the EXACT SAME `space2`
        db.heads.set(`ownerB\0${space2}`, {
          rev: 2,
          holder: 'job:dead-ownerB-worker',
          expires: Date.now() + 80_000,
          pending: {},
          progress: { stage: 'read', total: 1, done: 0 },
        });
        db.jobs.set(`ownerB\0${space2}`, {
          state: {
            id: 'job_' + 'd'.repeat(24),
            epoch: 1,
            bootId: 'old-crashed-boot',
            phase: 'running',
            kind: 'read',
            total: 1,
            done: 0,
            active: {},
            updated: Date.now(),
          },
          plan: JSON.stringify(planB),
        });

        // Owner B's status check MUST recover Owner B's crashed job immediately, NOT be fooled by Owner A's live entry in `running`!
        const statusB2 = await call('ownerB', { action: 'status', space: space2 });
        expect(statusB2.statusCode).toBe(200);
        expect(statusB2.body.job.phase).toBe('paused');
        expect(statusB2.body.job.epoch).toBe(2);
        // Owner A's live job on space2 is still running
        const statusA2 = await call('ownerA', { action: 'status', space: space2 });
        expect(statusA2.body.job.phase).toBe('running');

        releaseA2();
      } finally {
        await shutdown();
      }
    });
  });

  describe('Backwards compatibility with legacy single-owner scope.json (no owners field)', () => {
    it('keeps all routes and 3-arg/6-arg verifyFamily & search signatures working identically without owners[]', async () => {
      const chats = join(dir, 'legacySingle');
      const { canonEngine, universalScope } = writeChat(chats, 'Hero', 'chat1.jsonl', 'legacy-owner', { saveToken: 'sv_single' });
      const db = makeMultiOwnerDb();
      const legacyConfig = { owner: 'legacy-owner', universal: true };
      const { mod, handlers } = await initServerWithScope(legacyConfig, db);
      try {
        const user = { profile: { handle: 'legacy-owner' }, directories: { chats, root: dir } };
        const other = { profile: { handle: 'intruder' }, directories: { chats, root: dir } };
        const card = '9'.repeat(64);

        // Legacy 3-arg verifyFamily & 6-arg search still default reqOwner to config.owner
        expect(() => mod.verifyFamily(legacyConfig, { scope: universalScope, character: 'Hero', file: 'chat1.jsonl' }, canonEngine)).not.toThrow();
        const directSearch = await mod.search(db, legacyConfig, chats, [], { scope: universalScope, character: 'Hero', file: 'chat1.jsonl' }, []);
        expect(directSearch.scope).toBe(universalScope);

        const rCap = mockRes();
        await handlers['/capabilities']({ user }, rCap);
        expect(rCap.statusCode).toBe(200);
        expect(rCap.body.namespace).toBe(hash(['owner', 'legacy-owner']));

        const rVer = mockRes();
        await handlers['/verify']({ user, body: { character: 'Hero', file: 'chat1.jsonl' } }, rVer);
        expect(rVer.statusCode).toBe(200);
        expect(rVer.body).toEqual({ ok: true, saveToken: 'sv_single' });

        const rSearch = mockRes();
        await handlers['/search']({ user, body: { scope: universalScope, character: 'Hero', file: 'chat1.jsonl', terms: [] } }, rSearch);
        expect(rSearch.statusCode).toBe(200);

        const rAtlas = mockRes();
        await handlers['/atlas']({ user, body: { action: 'read', card } }, rAtlas);
        expect(rAtlas.statusCode).toBe(200);

        const rSync = mockRes();
        await handlers['/sync']({ user, body: { space: card, action: 'list' } }, rSync);
        expect(rSync.statusCode).toBe(200);

        const rJobs = mockRes();
        await handlers['/jobs']({ user, body: { action: 'list' } }, rJobs);
        expect(rJobs.statusCode).toBe(200);

        // Unauthorized intruder gets 403 everywhere
        for (const [route, body] of [
          ['/capabilities', {}],
          ['/verify', { character: 'Hero', file: 'chat1.jsonl' }],
          ['/search', { scope: universalScope, character: 'Hero', file: 'chat1.jsonl', terms: [] }],
          ['/atlas', { action: 'read', card }],
          ['/sync', { space: card, action: 'list' }],
          ['/jobs', { action: 'list' }],
        ] as [string, any][]) {
          const r = mockRes();
          await handlers[route]({ user: other, body }, r);
          expect(r.statusCode, route).toBe(403);
        }
      } finally {
        await mod.exit();
      }
    });
  });
});
