// V2.0.1 U-08 (DeepSeek KV-Cache Prefix Field Order) & U-09 (Real-Time Legacy Backfill Progress Bar + Chinese Labels)
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeEngine, tick } from './fake';
import { ROOT } from './helpers';
import {
  STABLE_FIRST,
  STABLE_PREFIX,
  TURN_VOLATILE,
  cacheOrdered,
  taskMessages,
  type ChatMsg,
  type TaskName,
} from '../../src/core/runtime/model';
import {
  computeBackfillProgress,
  currentBackfillProgress,
  formatBackfillProgressBase,
  getLang,
  setLang,
  subscribeBackfillProgress,
  taskStatusLabel,
  type BackfillProgress,
} from '../../src/core';
import {
  buildBackfillBanner,
  buildMonitorViewModel,
  liveBackfillProgress,
} from '../../src/hosts/sillytavern/monitor-model';
import { MonitorCenter } from '../../src/hosts/sillytavern/monitor-ui';

const demo = readFileSync(join(ROOT, 'examples', 'demo', 'demo.canon.json'), 'utf8');
const START = tick(1, 9, 30);

type X = ReturnType<typeof makeEngine>;

function seedChat(x: X, totalFloors: number): void {
  x.host.chat = [{ role: 'gm', text: 'Morning mist settles over the harbor quay. [F00]', mid: 'f_00', vid: 'v0' }];
  for (let i = 1; i < totalFloors; i++) {
    const tag = `[F${String(i).padStart(2, '0')}]`;
    const mid = `f_${String(i).padStart(2, '0')}`;
    if (i % 2 === 1) {
      x.host.chat.push({ role: 'user', text: `I inspect the ledger at dock ${i}. ${tag}`, mid, vid: 'v0' });
    } else {
      x.host.chat.push({
        role: 'gm',
        text: `The harbor keeper stamps the manifest for berth ${i}. ${tag}`,
        mid,
        vid: 'v0',
        swipes: [{ text: `The harbor keeper stamps the manifest for berth ${i}. ${tag}`, vid: 'v0' }],
        swipeId: 0,
      });
    }
  }
}

// ---------------------------------------------------------------------------
// Minimal DOM harness for #ce-monitor live banner tests (no external DOM pkg)
// ---------------------------------------------------------------------------

interface ParsedNode {
  tag: string;
  attrs: Record<string, string>;
  classes: string[];
  children: ParsedNode[];
  text: string;
}

function unescHtml(s: string): string {
  return s
    .replaceAll('&#39;', "'")
    .replaceAll('&quot;', '"')
    .replaceAll('&gt;', '>')
    .replaceAll('&lt;', '<')
    .replaceAll('&amp;', '&');
}

function parseMiniHtml(html: string): ParsedNode[] {
  const root: ParsedNode = { tag: '#root', attrs: {}, classes: [], children: [], text: '' };
  const stack: ParsedNode[] = [root];
  const tokenRe = /<\/?([a-zA-Z0-9-]+)([^>]*)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(html))) {
    const [full, tagRaw, attrsRaw, textRaw] = m;
    const parent = stack[stack.length - 1];
    if (textRaw !== undefined) {
      parent.text += unescHtml(textRaw);
      continue;
    }
    const tag = tagRaw.toLowerCase();
    if (full.startsWith('</')) {
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === tag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    const attrs: Record<string, string> = {};
    const attrRe = /([a-zA-Z0-9:-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
    let am: RegExpExecArray | null;
    while ((am = attrRe.exec(attrsRaw || ''))) {
      const val = am[2] ?? am[3] ?? am[4] ?? '';
      attrs[am[1]] = unescHtml(val);
    }
    const node: ParsedNode = {
      tag,
      attrs,
      classes: (attrs.class || '').split(/\s+/).filter(Boolean),
      children: [],
      text: '',
    };
    parent.children.push(node);
    if (!full.endsWith('/>') && !['input', 'br', 'hr', 'img', 'path'].includes(tag)) {
      stack.push(node);
    }
  }
  return root.children;
}

function nodeText(n: ParsedNode): string {
  return n.text + n.children.map(nodeText).join('');
}

function findByClass(nodes: ParsedNode[], cls: string): ParsedNode | null {
  for (const n of nodes) {
    if (n.classes.includes(cls)) return n;
    const nested = findByClass(n.children, cls);
    if (nested) return nested;
  }
  return null;
}

function makeMonitorDomHarness() {
  const listeners = new Map<string, Array<(evt: unknown) => void>>();
  const attrs = new Map<string, string>();
  const selectEl = { value: 'focus', title: '', onchange: null as (() => void) | null };
  const filterBtn = { textContent: '', setAttribute: () => {} };
  const toolEl = { hidden: false, querySelector: (sel: string) => (sel === 'button' ? filterBtn : null) };
  const kindsButtons = ['全部', '剧情', '工作台', '检索', '维护'].map((kind) => ({
    dataset: { kind },
    setAttribute: () => {},
  }));
  const kindsEl = { hidden: false, querySelectorAll: (sel: string) => (sel === 'button' ? kindsButtons : []) };
  const navButtons = [0, 1, 2, 3].map((i) => ({ dataset: { tab: String(i) }, setAttribute: () => {} }));
  const footerButtons = [{ disabled: false }, { disabled: false }, { disabled: false }];
  const previewBtn = { textContent: '' };
  const feedbackEl = { textContent: '' };
  const barEl = { dataset: {} as Record<string, string>, innerHTML: '' };
  const bodyEl = {
    innerHTML: '',
    scrollTop: 0,
    scrollHeight: 0,
    clientHeight: 0,
    querySelectorAll: () => [],
    querySelector: () => null,
  };
  let backfillTree: ParsedNode[] = [];
  let backfillRaw = '';
  const backfillSlot = {
    hidden: true,
    get innerHTML() { return backfillRaw; },
    set innerHTML(v: string) {
      backfillRaw = String(v ?? '');
      backfillTree = parseMiniHtml(backfillRaw);
    },
    querySelector: (sel: string) => {
      if (sel.startsWith('.')) return findByClass(backfillTree, sel.slice(1));
      return null;
    },
  };
  const hubMonitorBtn = { title: '', dataset: {} as Record<string, string> };

  const dialog = {
    id: '',
    open: false,
    isConnected: true,
    innerHTML: '',
    setAttribute: (k: string, v: string) => attrs.set(k, v),
    addEventListener: (type: string, fn: (evt: unknown) => void) => {
      const list = listeners.get(type) ?? [];
      list.push(fn);
      listeners.set(type, list);
    },
    querySelector: (sel: string) => {
      if (sel === 'select') return selectEl;
      if (sel === '.body') return bodyEl;
      if (sel === '.tool') return toolEl;
      if (sel === '.kinds') return kindsEl;
      if (sel === '.bar') return barEl;
      if (sel === '.feedback') return feedbackEl;
      if (sel === '[data-do="preview"]') return previewBtn;
      if (sel === '.cm-backfill-slot') return backfillSlot;
      if (sel.startsWith('.cm-backfill-')) return backfillSlot.querySelector(sel);
      return null;
    },
    querySelectorAll: (sel: string) => {
      if (sel === 'nav button') return navButtons;
      if (sel === 'footer button') return footerButtons;
      return [];
    },
    showModal: () => { dialog.open = true; },
    close: () => { dialog.open = false; },
    remove: () => { dialog.isConnected = false; },
  };

  vi.stubGlobal('document', {
    createElement: () => dialog,
    querySelector: (sel: string) => (sel === '#ce-hub [data-act="monitor"]' ? hubMonitorBtn : null),
    body: { appendChild: () => dialog },
    activeElement: null,
  });
  vi.stubGlobal('requestAnimationFrame', (cb: () => void) => {
    cb();
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {});

  return { dialog, backfillSlot, barEl, bodyEl, hubMonitorBtn };
}

afterEach(() => {
  setLang('zh');
  vi.unstubAllGlobals();
});

// ===========================================================================
// U-08: DeepSeek KV-Cache Prefix Field Order (STABLE_FIRST)
// ===========================================================================

describe('U-08: STABLE_FIRST KV-cache prefix ordering', () => {
  const EXPECTED_STABLE = [
    'persona', 'world', 'setting', 'public_identity', 'organizations', 'background_lore',
    'hard_register', 'protected_hard_detailed', 'predicates',
    'player_voice', 'player_entity', 'player_character',
    'actual_world', 'entities', 'player', 'unavailable_entities', 'blocked_topics', 'identity_secrecy_guard',
  ] as const;

  const EXPECTED_TURN_VOLATILE = [
    'plan', 'plan_steps', 'due_hard', 'candidate_events', 'recognition_groups',
    'changes', 'retrieved_context', 'context',
  ] as const;

  const PER_TURN_TRAILING = [
    'registry', 'claims', 'scene', 'reply', 'user_message', 'candidate', 'now', 'current_time', 'time',
  ] as const;

  it('orders every whole-session stable key strictly before every turn-volatile and per-call key', () => {
    expect([...STABLE_PREFIX]).toEqual([...EXPECTED_STABLE]);
    expect([...TURN_VOLATILE]).toEqual([...EXPECTED_TURN_VOLATILE]);
    expect(STABLE_FIRST.slice(0, EXPECTED_STABLE.length)).toEqual([...EXPECTED_STABLE]);
    expect(STABLE_FIRST.slice(EXPECTED_STABLE.length)).toEqual([...EXPECTED_TURN_VOLATILE]);

    // Build an intentionally worst-case reversed input object
    const scrambled: Record<string, unknown> = {};
    for (const k of [...PER_TURN_TRAILING].reverse()) scrambled[k] = `val_${k}`;
    scrambled.custom_unlisted_field = 'mid_val';
    for (const k of [...EXPECTED_TURN_VOLATILE].reverse()) scrambled[k] = `vol_${k}`;
    for (const k of [...EXPECTED_STABLE].reverse()) scrambled[k] = `stable_${k}`;

    const ordered = cacheOrdered(scrambled) as Record<string, unknown>;
    const keys = Object.keys(ordered);
    const json = JSON.stringify(ordered);

    // Exact deterministic partition
    expect(keys.slice(0, EXPECTED_STABLE.length)).toEqual([...EXPECTED_STABLE]);
    expect(keys.slice(EXPECTED_STABLE.length, EXPECTED_STABLE.length + EXPECTED_TURN_VOLATILE.length)).toEqual([...EXPECTED_TURN_VOLATILE]);
    expect(keys[EXPECTED_STABLE.length + EXPECTED_TURN_VOLATILE.length]).toBe('custom_unlisted_field');

    // Every stable key appears strictly before every volatile/per-turn key in serialized JSON
    const lastStableEnd = json.indexOf(`"${EXPECTED_STABLE[EXPECTED_STABLE.length - 1]}":`);
    expect(lastStableEnd).toBeGreaterThan(0);
    for (const stableKey of EXPECTED_STABLE) {
      const sPos = json.indexOf(`"${stableKey}":`);
      expect(sPos).toBeGreaterThanOrEqual(0);
      for (const volKey of [...EXPECTED_TURN_VOLATILE, ...PER_TURN_TRAILING]) {
        const vPos = json.indexOf(`"${volKey}":`);
        expect(vPos).toBeGreaterThan(sPos);
      }
    }

    // All values preserved losslessly
    expect(ordered).toEqual(scrambled);
  });

  it('produces an identical long JSON byte prefix across two consecutive turns with unchanged stable fields', () => {
    const sharedStable = {
      persona: { name: 'Rowan Vance', description: 'Harbor cartographer carrying a brass sextant and tide charts.' },
      world: { name: 'Port Meridian', era: 'Maritime Clockwork Era', calendar: 'Day-0 Harbor Almanac' },
      setting: 'A misty coastal trade hub governed by the Dockmasters Council and Lighthouse Guild.',
      public_identity: 'Licensed harbor surveyor registered at Berth 4.',
      organizations: [
        { id: 'org_guild', name: 'Lighthouse Guild', role: 'navigation oversight' },
        { id: 'org_council', name: 'Dockmasters Council', role: 'berth tariffs and customs' },
      ],
      background_lore: 'Long-form stable lore block: '.repeat(40),
      hard_register: [{ id: 'ev_tide', title: 'Spring Tide Bell', when: 'D2 06:00' }],
      protected_hard_detailed: [{ id: 'ev_tide', summary: 'Harbor bells ring when the outer locks open.' }],
      predicates: ['alive (boolean)', 'location (string)', 'holder (entity_ref)'],
      player_voice: { dialogue: 'never', action: 'never' },
      player_entity: { id: 'player', name: 'Rowan Vance' },
      player_character: { id: 'player', role: 'surveyor', traits: ['observant', 'cautious'] },
      actual_world: { harbor_open: true, lighthouse_lit: true },
      entities: ['mira | Mira Lin | harbor keeper | person', 'pier | North Pier | berth 4 | place'],
      player: { id: 'player', name: 'Rowan Vance', location: 'pier' },
      unavailable_entities: ['closed_vault'],
      blocked_topics: ['sealed_dispatch'],
      identity_secrecy_guard: 'Never reveal hidden guild cipher keys to uninitiated NPCs.',
    };

    const turn1 = {
      now: 'D1 09:30',
      scene: 'North Pier',
      user_message: 'I check the morning barometer.',
      reply: 'The needle trembles slightly.',
      candidate: 'Mira points toward the breakwater as fog drifts inward.',
      retrieved_context: 'Turn 1 retrieved snippet: dock receipt #101.',
      context: 'Turn 1 short context.',
      changes: [{ entity: 'mira', predicate: 'mood', value: 'alert' }],
      plan: { revision: 1, goal: 'Inspect outer lock' },
      plan_steps: [{ step_id: 's1', summary: 'Walk to lockhouse' }],
      due_hard: ['ev_tide'],
      candidate_events: ['ev_dock_check'],
      recognition_groups: ['pier_crew'],
      ...sharedStable,
    };

    const turn2 = {
      ...sharedStable,
      plan: { revision: 2, goal: 'Deliver corrected tide table' },
      plan_steps: [{ step_id: 's2', summary: 'Meet harbormaster at noon' }],
      due_hard: ['ev_tide', 'ev_noon_ferry'],
      candidate_events: ['ev_ferry_arrival'],
      recognition_groups: ['customs_clerks'],
      changes: [{ entity: 'mira', predicate: 'location', value: 'lockhouse' }],
      retrieved_context: 'Turn 2 retrieved snippet: customs stamp #204 and lantern tally.',
      context: 'Turn 2 completely different context window.',
      scene: 'Customs Hall',
      user_message: 'I hand over the signed chart.',
      reply: 'The clerk nods and enters the berth fee.',
      candidate: 'The bell tower chimes half past ten above the customs hall.',
      now: 'D1 10:30',
    };

    const msg1 = taskMessages('evaluate', 'Evaluate consistency strictly.', turn1);
    const msg2 = taskMessages('evaluate', 'Evaluate consistency strictly.', turn2);

    // System prompt identical
    expect(msg1[0].content).toBe(msg2[0].content);

    // Compute exact UTF-8 byte common prefix of the user JSON message
    const b1 = Buffer.from(msg1[1].content, 'utf8');
    const b2 = Buffer.from(msg2[1].content, 'utf8');
    let commonBytes = 0;
    while (commonBytes < b1.length && commonBytes < b2.length && b1[commonBytes] === b2[commonBytes]) {
      commonBytes++;
    }
    const sharedPrefix = b1.subarray(0, commonBytes).toString('utf8');

    // Every single whole-session stable key AND its value falls inside the byte-identical prefix
    for (const key of EXPECTED_STABLE) {
      expect(sharedPrefix).toContain(`"${key}":`);
    }
    expect(sharedPrefix).toContain('Never reveal hidden guild cipher keys to uninitiated NPCs.');
    // Divergence occurs ONLY once the volatile suffix begins (`"plan":`)
    const firstVolatileStart = msg1[1].content.indexOf('"plan":');
    expect(firstVolatileStart).toBeGreaterThan(0);
    expect(commonBytes).toBeGreaterThanOrEqual(Buffer.byteLength(msg1[1].content.slice(0, firstVolatileStart), 'utf8'));
    // Prefix covers the vast majority (> 70%) of the serialized input
    expect(commonBytes / Math.min(b1.length, b2.length)).toBeGreaterThan(0.7);
  });
});

// ===========================================================================
// U-09: BackfillProgress Math, Localization & Engine Lifecycle
// ===========================================================================

describe('U-09: BackfillProgress math, Chinese/English formatting & engine lifecycle', () => {
  it('computes BackfillProgress accurately for full, skipped-floor, and edge inputs', () => {
    const fullMid = computeBackfillProgress({
      issueIndex: 44,
      entriesLength: 823,
      role: 'assistant',
    });
    expect(fullMid).toEqual({
      current: 45,
      total: 823,
      percent: 5,
      role: 'assistant',
      checkpointEvery: 10,
    });
    expect(fullMid.floor).toBeUndefined();
    expect(fullMid.totalFloors).toBeUndefined();

    const skippedMid = computeBackfillProgress({
      issueIndex: 807,
      entriesLength: 823,
      role: 'assistant',
      skippedBefore: 803,
      skippedTotal: 803,
      task: '核对一致性',
    });
    expect(skippedMid).toEqual({
      current: 5,
      total: 20,
      percent: 25,
      role: 'assistant',
      floor: 808,
      totalFloors: 823,
      checkpointEvery: 10,
      task: '核对一致性',
    });

    const single = computeBackfillProgress({
      issueIndex: 0,
      entriesLength: 1,
      role: 'user',
    });
    expect(single.percent).toBe(100);
    expect(single.current).toBe(1);
    expect(single.total).toBe(1);
  });

  it('formats Chinese and English progress bases and task labels cleanly', () => {
    const fullAi = computeBackfillProgress({ issueIndex: 44, entriesLength: 823, role: 'assistant' });
    const fullUser = computeBackfillProgress({ issueIndex: 44, entriesLength: 823, role: 'user' });
    const skippedAi = computeBackfillProgress({
      issueIndex: 807,
      entriesLength: 823,
      role: 'assistant',
      skippedBefore: 803,
      skippedTotal: 803,
    });
    const skippedUser = computeBackfillProgress({
      issueIndex: 807,
      entriesLength: 823,
      role: 'user',
      skippedBefore: 803,
      skippedTotal: 803,
    });

    expect(formatBackfillProgressBase(fullAi, 'zh')).toBe('正在补读旧存档：第 45 / 823 楼（AI 回复）');
    expect(formatBackfillProgressBase(fullUser, 'zh')).toBe('正在补读旧存档：第 45 / 823 楼（玩家消息）');
    expect(formatBackfillProgressBase(skippedAi, 'zh')).toBe('正在补读旧存档：第 5 / 20 条（原第 #808 / 823 楼 · AI 回复）');
    expect(formatBackfillProgressBase(skippedUser, 'zh')).toBe('正在补读旧存档：第 5 / 20 条（原第 #808 / 823 楼 · 玩家消息）');

    expect(formatBackfillProgressBase(fullAi, 'en')).toBe('Examining message 45/823 (GM)');
    expect(formatBackfillProgressBase(fullUser, 'en')).toBe('Examining message 45/823 (player)');
    expect(formatBackfillProgressBase(skippedAi, 'en')).toBe('Examining message 5/20 (#808/823, GM)');
    expect(formatBackfillProgressBase(skippedUser, 'en')).toBe('Examining message 5/20 (#808/823, player)');

    expect(taskStatusLabel('extract_user', 'zh')).toBe('解析玩家消息');
    expect(taskStatusLabel('discover', 'zh')).toBe('检索引用与线索');
    expect(taskStatusLabel('evaluate', 'zh')).toBe('核对一致性');
    expect(taskStatusLabel('extract_user', 'en')).toBe('reading the player message');
    expect(taskStatusLabel('discover', 'en')).toBe('finding references');
    expect(taskStatusLabel('evaluate', 'en')).toBe('checking consistency');
  });

  it('streams structured BackfillProgress & Chinese task labels during reconcile() and clears on completion', async () => {
    setLang('zh');
    const x = makeEngine();
    seedChat(x, 4);
    await x.engine.bind(demo, { startTick: START, mode: 'existing' });

    const statusSnapshots: Array<{ phase: string; message: string; backfill?: BackfillProgress }> = [];
    const subSnapshots: Array<BackfillProgress | undefined> = [];
    const unsub = subscribeBackfillProgress((bp) => subSnapshots.push(bp));
    x.engine.onChange(() => {
      statusSnapshots.push({
        phase: x.engine.status.phase,
        message: x.engine.status.message,
        backfill: x.engine.status.backfill ? { ...x.engine.status.backfill } : undefined,
      });
    });

    try {
      const res = await x.engine.reconcile('binding', { allowModel: true });
      expect(res!.issue).toBeNull();
    } finally {
      unsub();
    }

    const reconcilingWithBf = statusSnapshots.filter((s) => s.phase === 'reconciling' && s.backfill);
    expect(reconcilingWithBf.length).toBeGreaterThanOrEqual(4);
    expect(reconcilingWithBf.some((s) => s.backfill?.current === 1 && s.backfill?.total === 4 && s.backfill?.percent === 25 && s.backfill?.role === 'assistant' && s.backfill?.checkpointEvery === 10)).toBe(true);
    expect(reconcilingWithBf.some((s) => s.backfill?.current === 2 && s.backfill?.total === 4 && s.backfill?.percent === 50 && s.backfill?.role === 'user')).toBe(true);
    expect(reconcilingWithBf.some((s) => s.backfill?.current === 4 && s.backfill?.total === 4 && s.backfill?.percent === 100 && s.backfill?.role === 'user')).toBe(true);

    // Sub-task observer updates both status.message and backfill.task in Chinese
    expect(reconcilingWithBf.some((s) => s.backfill?.task === '核对一致性' && s.message.includes('正在补读旧存档：第 1 / 4 楼（AI 回复） · 核对一致性'))).toBe(true);
    expect(reconcilingWithBf.some((s) => s.backfill?.task === '解析玩家消息' && s.message.includes('正在补读旧存档：第 2 / 4 楼（玩家消息） · 解析玩家消息'))).toBe(true);

    // Cleared cleanly upon idle completion
    expect(x.engine.status.phase).toBe('idle');
    expect(x.engine.status.backfill).toBeUndefined();
    expect(currentBackfillProgress()).toBeUndefined();
    expect(subSnapshots.at(-1)).toBeUndefined();
  });

  it('reports skipped-floor BackfillProgress accurately on recent takeover and clears on error or cancel', async () => {
    setLang('zh');
    const x = makeEngine();
    seedChat(x, 15);
    await x.engine.bind(demo, { startTick: START, mode: 'existing', takeoverScope: 'recent', takeoverRecentCount: 5 });

    const seen: BackfillProgress[] = [];
    const unsub = subscribeBackfillProgress((bp) => { if (bp) seen.push(bp); });
    try {
      await x.engine.reconcile('binding', { allowModel: true });
    } finally {
      unsub();
    }

    expect(seen.some((b) => b.current === 1 && b.total === 5 && b.floor === 11 && b.totalFloors === 15 && b.percent === 20)).toBe(true);
    expect(seen.some((b) => b.current === 5 && b.total === 5 && b.floor === 15 && b.totalFloors === 15 && b.percent === 100)).toBe(true);
    expect(currentBackfillProgress()).toBeUndefined();

    // Error clears backfill cleanly
    const errX = makeEngine();
    seedChat(errX, 4);
    await errX.engine.bind(demo, { startTick: START, mode: 'existing' });
    errX.model.failTask.evaluate = 10;
    await expect(errX.engine.reconcile('binding', { allowModel: true })).rejects.toThrow();
    expect(errX.engine.status.phase).toBe('error');
    expect(errX.engine.status.backfill).toBeUndefined();
    expect(currentBackfillProgress()).toBeUndefined();

    // Cancellation clears backfill cleanly
    const cancelX = makeEngine();
    seedChat(cancelX, 4);
    await cancelX.engine.bind(demo, { startTick: START, mode: 'existing' });
    const origCancelRun = cancelX.model.runTask.bind(cancelX.model);
    let cancelled = false;
    cancelX.model.runTask = async (task: TaskName, messages: ChatMsg[]) => {
      if (!cancelled) {
        cancelled = true;
        cancelX.engine.cancel();
        await new Promise((r) => setTimeout(r, 10));
      }
      return origCancelRun(task, messages);
    };
    await expect(cancelX.engine.reconcile('binding', { allowModel: true })).rejects.toMatchObject({ kind: 'cancelled' });
    expect(cancelX.engine.status.phase).toBe('idle');
    expect(cancelX.engine.status.backfill).toBeUndefined();
    expect(currentBackfillProgress()).toBeUndefined();

    // English mode preserves English status formatting
    setLang('en');
    const enX = makeEngine();
    seedChat(enX, 3);
    await enX.engine.bind(demo, { startTick: START, mode: 'existing' });
    const enMsgs: string[] = [];
    enX.engine.onChange(() => {
      if (enX.engine.status.phase === 'reconciling' && enX.engine.status.backfill) {
        enMsgs.push(enX.engine.status.message);
      }
    });
    await enX.engine.reconcile('binding', { allowModel: true });
    expect(enMsgs.some((m) => m.startsWith('Examining message 1/3 (GM)') && m.includes('checking consistency'))).toBe(true);
    expect(enMsgs.some((m) => m.startsWith('Examining message 2/3 (player)') && m.includes('reading the player message'))).toBe(true);
    expect(enX.engine.status.backfill).toBeUndefined();
    expect(getLang()).toBe('en');
  });
});

// ===========================================================================
// U-09: Monitor Model & Live #ce-monitor DOM Progress Bar Banner
// ===========================================================================

describe('U-09: monitor-model view & #ce-monitor real-time backfill banner', () => {
  it('builds localized BackfillBannerView for full and skipped-floor progress in zh and en', () => {
    expect(buildBackfillBanner(undefined)).toBeNull();
    expect(buildBackfillBanner(null)).toBeNull();

    const zhFull = buildBackfillBanner({
      current: 45,
      total: 823,
      percent: 5,
      role: 'assistant',
      checkpointEvery: 10,
      task: '核对一致性',
    }, 'zh')!;
    expect(zhFull.headline).toBe('正在补读旧存档：第 45 / 823 楼（5%）· 每 10 楼自动存盘');
    expect(zhFull.meta).toBe('AI 回复 · 核对一致性');
    expect(zhFull.percent).toBe(5);

    const zhSkipped = buildBackfillBanner({
      current: 5,
      total: 20,
      percent: 25,
      role: 'user',
      floor: 808,
      totalFloors: 823,
      checkpointEvery: 10,
      task: '解析玩家消息',
    }, 'zh')!;
    expect(zhSkipped.headline).toBe('正在补读旧存档：第 5 / 20 条（25%）· 每 10 楼自动存盘');
    expect(zhSkipped.meta).toBe('原第 #808 / 823 楼 · 玩家消息 · 解析玩家消息');

    const enSkipped = buildBackfillBanner({
      current: 5,
      total: 20,
      percent: 25,
      role: 'assistant',
      floor: 808,
      totalFloors: 823,
      checkpointEvery: 10,
      task: 'checking consistency',
    }, 'en')!;
    expect(enSkipped.headline).toBe('Backfilling legacy save: 5 / 20 (25%) · Auto-saves every 10');
    expect(enSkipped.meta).toBe('Floor #808 / 823 · GM · checking consistency');

    const vm = buildMonitorViewModel(undefined, zhFull.backfill, 'zh');
    expect(vm.backfill).toEqual(zhFull.backfill);
    expect(vm.backfillBanner?.headline).toBe(zhFull.headline);
  });

  it('renders and live-updates .cm-backfill-banner inside #ce-monitor during real engine reconcile(), then hides on finish', async () => {
    setLang('zh');
    const { dialog, backfillSlot, hubMonitorBtn } = makeMonitorDomHarness();
    const monitor = new MonitorCenter('v201-live-dom', () => '就绪');

    // Open #ce-monitor before backfill starts (and with zero prior entries — works even without Postgres server!)
    monitor.show();
    expect(backfillSlot.hidden).toBe(true);
    expect(dialog.querySelector('.cm-backfill-banner')).toBeNull();

    const x = makeEngine();
    seedChat(x, 4);
    await x.engine.bind(demo, { startTick: START, mode: 'existing' });

    const observedDomSteps: Array<{ head: string; meta: string; width: string; now: string; role: string; min: string; max: string }> = [];
    const origRunTask = x.model.runTask.bind(x.model);
    x.model.runTask = async (task: TaskName, messages: ChatMsg[]) => {
      // Wait a microtask so observer -> subscribeBackfillProgress -> rAF -> render() completes
      await Promise.resolve();
      const banner = dialog.querySelector('.cm-backfill-banner') as ParsedNode | null;
      if (banner) {
        const head = findByClass([banner], 'cm-backfill-head');
        const bar = findByClass([banner], 'cm-backfill-bar');
        const fill = findByClass([banner], 'cm-backfill-fill');
        const meta = findByClass([banner], 'cm-backfill-meta');
        observedDomSteps.push({
          head: head ? nodeText(head).trim() : '',
          meta: meta ? nodeText(meta).trim() : '',
          width: fill?.attrs.style || '',
          now: bar?.attrs['aria-valuenow'] || '',
          role: bar?.attrs.role || '',
          min: bar?.attrs['aria-valuemin'] || '',
          max: bar?.attrs['aria-valuemax'] || '',
        });
        expect(liveBackfillProgress()).toBeDefined();
        expect(monitor.backfill).toBeDefined();
        expect(hubMonitorBtn.dataset.state).toBe('running');
      }
      return origRunTask(task, messages);
    };

    try {
      await x.engine.reconcile('binding', { allowModel: true });

      // Verify live DOM banner rendered and updated across floors 1..4
      expect(observedDomSteps.length).toBeGreaterThanOrEqual(4);
      expect(observedDomSteps.some((s) =>
        s.head === '正在补读旧存档：第 1 / 4 楼（25%）· 每 10 楼自动存盘'
        && s.meta.includes('AI 回复')
        && s.meta.includes('核对一致性')
        && s.width === 'width:25%'
        && s.role === 'progressbar'
        && s.min === '0'
        && s.max === '100'
        && s.now === '25',
      )).toBe(true);
      expect(observedDomSteps.some((s) =>
        s.head === '正在补读旧存档：第 2 / 4 楼（50%）· 每 10 楼自动存盘'
        && s.meta.includes('玩家消息')
        && s.meta.includes('解析玩家消息')
        && s.width === 'width:50%'
        && s.now === '50',
      )).toBe(true);
      expect(observedDomSteps.some((s) =>
        s.head === '正在补读旧存档：第 4 / 4 楼（100%）· 每 10 楼自动存盘'
        && s.width === 'width:100%'
        && s.now === '100',
      )).toBe(true);

      // Disappears cleanly once backfill completes
      expect(backfillSlot.hidden).toBe(true);
      expect(dialog.querySelector('.cm-backfill-banner')).toBeNull();
      expect(monitor.backfill).toBeUndefined();
      expect(monitor.viewModel().backfillBanner).toBeNull();
    } finally {
      monitor.disconnect();
    }
  });

  it('supports manual/injected backfill updates in English mode and clears cleanly', () => {
    setLang('en');
    const { dialog, backfillSlot } = makeMonitorDomHarness();
    const monitor = new MonitorCenter('v201-en-dom', () => 'Ready');
    try {
      monitor.show();
      monitor.setBackfill({
        current: 5,
        total: 20,
        percent: 25,
        role: 'assistant',
        floor: 808,
        totalFloors: 823,
        checkpointEvery: 10,
        task: 'checking consistency',
      });
      expect(backfillSlot.hidden).toBe(false);
      const banner = dialog.querySelector('.cm-backfill-banner') as ParsedNode | null;
      expect(banner).not.toBeNull();
      expect(nodeText(findByClass([banner!], 'cm-backfill-head')!).trim()).toBe('Backfilling legacy save: 5 / 20 (25%) · Auto-saves every 10');
      expect(nodeText(findByClass([banner!], 'cm-backfill-meta')!).trim()).toBe('Floor #808 / 823 · GM · checking consistency');
      expect(findByClass([banner!], 'cm-backfill-bar')!.attrs['aria-valuenow']).toBe('25');
      expect(findByClass([banner!], 'cm-backfill-fill')!.attrs.style).toBe('width:25%');

      monitor.setBackfill(undefined);
      expect(backfillSlot.hidden).toBe(true);
      expect(dialog.querySelector('.cm-backfill-banner')).toBeNull();
    } finally {
      monitor.disconnect();
    }
  });
});
