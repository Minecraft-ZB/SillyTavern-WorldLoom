// M24 Wave 1: Reusable Entity Timeline Card UI component tests
import { describe, expect, it, vi } from 'vitest';
import {
  diffEntityTimelineSnapshots,
  mountEntityTimelineCard,
  orgScaleTierLabel,
  type EntityTimelineCardProps,
  type EntityTimelineMilestone,
  type EntityTimelineSnapshotView,
  type OrgGrowthMutationPayload,
} from '../../src/core/ui/entity-timeline-card';

// ---------------------------------------------------------------------------
// Minimal DOM harness (MiniDOM) + bare Stub DOM without scrollIntoView
// ---------------------------------------------------------------------------

class MiniClassList {
  private set = new Set<string>();
  add(...tokens: string[]) { for (const tok of tokens) if (tok) this.set.add(tok); }
  remove(...tokens: string[]) { for (const tok of tokens) this.set.delete(tok); }
  contains(token: string) { return this.set.has(token); }
  toString() { return [...this.set].join(' '); }
  setFromString(raw: string) {
    this.set.clear();
    for (const tok of raw.split(/\s+/).filter(Boolean)) this.set.add(tok);
  }
}

const VOID_TAGS = new Set(['input', 'br', 'hr', 'img', 'meta', 'link', 'source', 'path']);

function unescHtml(s: string): string {
  return s
    .replaceAll('&#39;', "'")
    .replaceAll('&quot;', '"')
    .replaceAll('&gt;', '>')
    .replaceAll('&lt;', '<')
    .replaceAll('&amp;', '&');
}

function camelDataKey(raw: string): string {
  return raw.replace(/-([a-z0-9])/gi, (_, ch: string) => ch.toUpperCase());
}

class MiniEl {
  tagName: string;
  id = '';
  type = '';
  value = '';
  title = '';
  checked = false;
  selected = false;
  disabled = false;
  open = false;
  dataset: Record<string, string> = {};
  attrs = new Map<string, string>();
  classList = new MiniClassList();
  parentElement: MiniEl | null = null;
  children: MiniEl[] = [];
  listeners = new Map<string, Array<(ev: any) => void>>();
  scrollCalls: unknown[] = [];
  private _text = '';
  private _rawHtml = '';
  private _parts: Array<string | MiniEl> = [];

  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
  }

  get className() { return this.classList.toString(); }
  set className(v: string) { this.classList.setFromString(String(v ?? '')); }
  get options(): MiniEl[] { return this.children.filter((c) => c.tagName === 'OPTION'); }
  get textContent(): string {
    if (this._parts.length > 0) return this._parts.map((p) => (typeof p === 'string' ? p : p.textContent)).join('');
    if (this.children.length === 0) return this._text;
    return this._text + this.children.map((c) => c.textContent).join('');
  }
  get innerHTML(): string { return this._rawHtml; }
  set innerHTML(html: string) {
    this._rawHtml = String(html ?? '');
    this._text = '';
    this.children = [];
    this._parts = [];
    parseHtmlInto(this, this._rawHtml);
    this.initSelectValues();
  }
  private initSelectValues() {
    if (this.tagName === 'SELECT') {
      const sel = this.options.find((o) => o.selected) || this.options[0];
      if (sel && !this.value) this.value = sel.value;
    }
    for (const c of this.children) c.initSelectValues();
  }
  appendText(txt: string) {
    if (!txt) return;
    this._parts.push(txt);
    if (this.children.length === 0) this._text += txt;
  }
  appendChild(child: MiniEl): MiniEl {
    child.parentElement = this;
    this.children.push(child);
    this._parts.push(child);
    return child;
  }
  setAttribute(name: string, val: string) {
    const k = name.toLowerCase();
    const s = String(val ?? '');
    this.attrs.set(k, s);
    if (k === 'id') this.id = s;
    else if (k === 'class') this.className = s;
    else if (k === 'type') this.type = s;
    else if (k === 'value') this.value = s;
    else if (k === 'title') this.title = s;
    else if (k === 'disabled') this.disabled = true;
    else if (k === 'open') this.open = true;
    else if (k === 'checked') this.checked = true;
    else if (k === 'selected') this.selected = true;
    else if (k.startsWith('data-')) this.dataset[camelDataKey(k.slice(5))] = s;
  }
  getAttribute(name: string): string | null {
    const k = name.toLowerCase();
    if (k === 'id') return this.id || null;
    if (k === 'class') return this.className || null;
    if (k === 'title') return this.title || null;
    if (k.startsWith('data-')) {
      const dk = camelDataKey(k.slice(5));
      return dk in this.dataset ? this.dataset[dk] : null;
    }
    return this.attrs.has(k) ? this.attrs.get(k)! : null;
  }
  scrollIntoView(opts?: unknown) {
    this.scrollCalls.push(opts);
  }
  addEventListener(ev: string, fn: (e: any) => void) {
    const arr = this.listeners.get(ev) ?? [];
    arr.push(fn);
    this.listeners.set(ev, arr);
  }
  removeEventListener(ev: string, fn: (e: any) => void) {
    const arr = this.listeners.get(ev);
    if (!arr) return;
    const i = arr.indexOf(fn);
    if (i >= 0) arr.splice(i, 1);
  }
  dispatchEvent(evOrName: string | { type: string; key?: string }, target: MiniEl = this) {
    const evName = typeof evOrName === 'string' ? evOrName : evOrName.type;
    let stopped = false;
    const ev: any = {
      type: evName,
      key: typeof evOrName === 'object' ? evOrName.key : undefined,
      target,
      currentTarget: target,
      defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { stopped = true; },
    };
    let cur: MiniEl | null = target;
    while (cur && !stopped) {
      ev.currentTarget = cur;
      for (const fn of [...(cur.listeners.get(evName) ?? [])]) fn(ev);
      cur = cur.parentElement;
    }
    return ev;
  }
  click() {
    if (this.disabled) return;
    this.dispatchEvent('click', this);
  }
  matches(selector: string): boolean {
    return selector.split(',').map((s) => s.trim()).filter(Boolean).some((part) => matchDescendant(this, part, null));
  }
  closest<T = MiniEl>(selector: string): T | null {
    let cur: MiniEl | null = this;
    while (cur) {
      if (cur.matches(selector)) return cur as unknown as T;
      cur = cur.parentElement;
    }
    return null;
  }
  querySelector<T = MiniEl>(selector: string): T | null {
    return this.querySelectorAll<T>(selector)[0] ?? null;
  }
  querySelectorAll<T = MiniEl>(selector: string): T[] {
    const parts = selector.split(',').map((s) => s.trim()).filter(Boolean);
    const out: MiniEl[] = [];
    const walk = (node: MiniEl) => {
      for (const child of node.children) {
        if (parts.some((p) => matchDescendant(child, p, this))) out.push(child);
        walk(child);
      }
    };
    walk(this);
    return out as unknown as T[];
  }
}

function parseHtmlInto(root: MiniEl, html: string) {
  const stack: MiniEl[] = [root];
  const tokenRe = /<!--[\s\S]*?-->|<\/([a-zA-Z0-9-]+)\s*>|<([a-zA-Z0-9-]+)((?:\s+[^<>]*?)?)(\/?)\s*>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(html))) {
    const [, closeTag, openTag, rawAttrs, selfClose, text] = m;
    const parent = stack[stack.length - 1];
    if (text !== undefined) {
      const dec = unescHtml(text);
      if (dec) parent.appendText(dec);
    } else if (closeTag) {
      const target = closeTag.toUpperCase();
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tagName === target) {
          stack.length = i;
          break;
        }
      }
    } else if (openTag) {
      const el = new MiniEl(openTag);
      const attrRe = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
      let am: RegExpExecArray | null;
      while ((am = attrRe.exec(rawAttrs || ''))) {
        const [, aname, dq, sq, uq] = am;
        const val = dq !== undefined ? unescHtml(dq) : sq !== undefined ? unescHtml(sq) : uq !== undefined ? unescHtml(uq) : '';
        el.setAttribute(aname, val);
      }
      parent.appendChild(el);
      if (!selfClose && !VOID_TAGS.has(openTag.toLowerCase())) stack.push(el);
    }
  }
}

function matchSimple(el: MiniEl, sel: string): boolean {
  let rest = sel.trim();
  if (!rest) return false;
  if (rest === '*') return true;
  const tagMatch = rest.match(/^[a-zA-Z0-9-]+/);
  if (tagMatch) {
    if (el.tagName !== tagMatch[0].toUpperCase()) return false;
    rest = rest.slice(tagMatch[0].length);
  }
  const tokenRe = /#([a-zA-Z0-9_-]+)|\.([a-zA-Z0-9_-]+)|\[([^\]=]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(rest))) {
    const [, id, cls, attr, dq, sq, uq] = m;
    if (id && el.id !== id) return false;
    if (cls && !el.classList.contains(cls)) return false;
    if (attr) {
      const expected = dq ?? sq ?? uq;
      const actual = el.getAttribute(attr.trim());
      if (expected === undefined) {
        if (actual === null) return false;
      } else if (actual !== expected) {
        return false;
      }
    }
  }
  return true;
}

function matchDescendant(el: MiniEl, selector: string, boundary: MiniEl | null): boolean {
  const parts = selector.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return false;
  if (!matchSimple(el, parts[parts.length - 1])) return false;
  let cur = el.parentElement;
  for (let i = parts.length - 2; i >= 0; i--) {
    let found = false;
    while (cur && cur !== boundary) {
      if (matchSimple(cur, parts[i])) { found = true; cur = cur.parentElement; break; }
      cur = cur.parentElement;
    }
    if (!found) return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const PERSON_MILESTONES: EntityTimelineMilestone[] = [
  { id: 'ms-0', tick: 100, label: '开局', when: 'D1 08:00', phase: 'past', kinds: ['init'], summary: '抵达黑鸦港' },
  { id: 'ms-1', tick: 240, label: '码头夜战', when: 'D1 22:00', phase: 'now', kinds: ['combat', 'relation'], summary: '突围旧钟楼' },
  { id: 'ms-2', tick: 400, label: '王都审判', when: 'D3 10:00', phase: 'future', kinds: ['canon'], summary: '未来剧透节点' },
];

const PERSON_SNAPS: Record<string, EntityTimelineSnapshotView> = {
  'ms-0': {
    entityId: 'p-lin',
    entityKind: 'person',
    tick: 100,
    when: 'D1 08:00',
    name: '林岚',
    aliases: ['灰衣客'],
    alive: true,
    status: '完好',
    locationName: '黑鸦港',
    nature: { habits: '随手擦拭怀表', limits: '不伤无辜' },
    abilities: ['潜行', '开锁'],
    combatStatuses: ['戒备'],
    relations: [
      { targetId: 'p-gu', targetName: '顾沉', bond: '同僚' },
      { targetId: 'p-zhou', targetName: '周伯', bond: '线人' },
    ],
    assets: { accounts: ['银币 50'], items: ['怀表', '旧匕首'], obligations: ['房租欠条'] },
    facts: [
      { predicate: '身份', value: '见习侦探' },
      { predicate: '悬赏', value: '无' },
    ],
    occurrences: [{ id: 'occ-0', title: '登船入港', when: 'D1 08:00' }],
  },
  'ms-1': {
    entityId: 'p-lin',
    entityKind: 'person',
    tick: 240,
    when: 'D1 22:00',
    name: '林岚',
    aliases: ['灰衣客'],
    alive: true,
    status: '轻伤',
    locationName: '旧钟楼',
    nature: { habits: '随手擦拭怀表', limits: '不伤无辜' },
    abilities: ['潜行', '影步'],
    combatStatuses: ['左肩负伤'],
    relations: [
      { targetId: 'p-gu', targetName: '顾沉', bond: '生死之交' },
      { targetId: 'p-ya', targetName: '鸦婆', bond: '雇主', identityMode: 'linked_mind' },
    ],
    assets: { accounts: ['银币 50'], items: ['怀表', '古铜钥匙'] },
    facts: [
      { predicate: '身份', value: '首席调查员' },
      { predicate: '通缉令', value: '三百金币' },
    ],
    occurrences: [{ id: 'occ-1', title: '旧钟楼撤离', when: 'D1 22:00' }],
  },
  'ms-2': {
    entityId: 'p-lin',
    entityKind: 'person',
    tick: 400,
    when: 'D3 10:00',
    name: '林岚',
    alive: true,
    status: '轻伤',
    locationName: '旧钟楼',
    abilities: ['潜行', '影步'],
    combatStatuses: ['左肩负伤'],
    relations: [
      { targetId: 'p-gu', targetName: '顾沉', bond: '生死之交' },
      { targetId: 'p-ya', targetName: '鸦婆', bond: '雇主', identityMode: 'linked_mind' },
    ],
    assets: { accounts: ['银币 50'], items: ['怀表', '古铜钥匙'] },
    facts: [
      { predicate: '身份', value: '首席调查员' },
      { predicate: '通缉令', value: '三百金币' },
    ],
  },
};

const ORG_MILESTONES: EntityTimelineMilestone[] = [
  { id: 'om-0', tick: 100, label: '创立', when: 'D1 09:00', phase: 'past', kinds: ['init'] },
  { id: 'om-1', tick: 300, label: '吞并南港', when: 'D2 18:00', phase: 'now', kinds: ['growth'], manual: true, recordId: 'rec-org-1' },
  { id: 'om-2', tick: 500, label: '北境远征', when: 'D5 12:00', phase: 'future', kinds: ['canon'] },
];

const ORG_SNAPS: Record<string, EntityTimelineSnapshotView> = {
  'om-0': {
    entityId: 'org-owl',
    entityKind: 'organization',
    tick: 100,
    when: 'D1 09:00',
    name: '夜枭会',
    status: '活跃',
    scale: {
      tier: 'local',
      scaleWeight: 32,
      dissolved: false,
      source: 'auto',
      breakdown: [
        { key: 'members', label: '活跃成员', score: 18, detail: '2 人' },
        { key: 'territories', label: '控制据点', score: 14, detail: '1 处' },
      ],
    },
    leader: { id: 'p-shen', name: '沈墨' },
    members: [{ id: 'p-shen', name: '沈墨' }, { id: 'p-qi', name: '阿七' }],
    territories: [{ id: 't-dock', name: '黑鸦码头' }],
  },
  'om-1': {
    entityId: 'org-owl',
    entityKind: 'organization',
    tick: 300,
    when: 'D2 18:00',
    name: '夜枭会',
    status: '扩张中',
    scale: {
      tier: 'regional',
      scaleWeight: 68,
      dissolved: false,
      impaired: true,
      peakTier: 'continental',
      peakWeight: 82,
      source: 'ui',
      overrideRecordId: 'rec-org-1',
      territoryIds: ['t-dock', 't-south'],
      note: '吞并南港商会',
      breakdown: [
        { key: 'members', label: '活跃成员', score: 30, detail: '2 名核心' },
        { key: 'territories', label: '控制据点', score: 38, detail: '2 处港口' },
      ],
    },
    leader: { id: 'p-bai', name: '白鹭' },
    members: [{ id: 'p-shen', name: '沈墨' }, { id: 'p-bai', name: '白鹭' }],
    territories: [{ id: 't-dock', name: '黑鸦码头' }, { id: 't-south', name: '南港货仓' }],
  },
  'om-2': {
    entityId: 'org-owl',
    entityKind: 'organization',
    tick: 500,
    when: 'D5 12:00',
    name: '夜枭会',
    scale: {
      tier: 'continental',
      scaleWeight: 88,
      dissolved: false,
      source: 'convergence',
    },
    leader: { id: 'p-bai', name: '白鹭' },
    members: [{ id: 'p-bai', name: '白鹭' }],
    territories: [{ id: 't-dock', name: '黑鸦码头' }, { id: 't-south', name: '南港货仓' }],
  },
};

function makePersonProps(overrides: Partial<EntityTimelineCardProps> = {}): EntityTimelineCardProps {
  return {
    entityId: 'p-lin',
    entityKind: 'person',
    entityName: '林岚',
    milestones: PERSON_MILESTONES,
    getSnapshot: (_tick, msId) => (msId ? PERSON_SNAPS[msId] ?? null : null),
    spoilers: true,
    mode: 'current',
    ...overrides,
  };
}

function makeOrgProps(overrides: Partial<EntityTimelineCardProps> = {}): EntityTimelineCardProps {
  return {
    entityId: 'org-owl',
    entityKind: 'organization',
    entityName: '夜枭会',
    milestones: ORG_MILESTONES,
    getSnapshot: (_tick, msId) => (msId ? ORG_SNAPS[msId] ?? null : null),
    spoilers: false,
    mode: 'current',
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('M24 EntityTimelineCard: helpers & diff engine', () => {
  it('maps all 5 organization scale tiers to localized labels', () => {
    expect(orgScaleTierLabel('nascent')).toBe('初创');
    expect(orgScaleTierLabel('local')).toBe('地方');
    expect(orgScaleTierLabel('regional')).toBe('区域');
    expect(orgScaleTierLabel('continental')).toBe('跨洲');
    expect(orgScaleTierLabel('transcendent')).toBe('超凡');
  });

  it('computes accurate person and organization diffs between adjacent snapshots', () => {
    expect(diffEntityTimelineSnapshots(null, PERSON_SNAPS['ms-0']).hasChanges).toBe(false);

    const pDiff = diffEntityTimelineSnapshots(PERSON_SNAPS['ms-0'], PERSON_SNAPS['ms-1']);
    expect(pDiff.hasChanges).toBe(true);
    expect(pDiff.statusChanged).toEqual({ before: '完好', after: '轻伤' });
    expect(pDiff.locationChanged).toEqual({ before: '黑鸦港', after: '旧钟楼' });
    expect(pDiff.abilitiesAdded).toEqual(['影步']);
    expect(pDiff.abilitiesRemoved).toEqual(['开锁']);
    expect(pDiff.combatAdded).toEqual(['左肩负伤']);
    expect(pDiff.combatRemoved).toEqual(['戒备']);
    expect(pDiff.relationsAdded).toEqual(['鸦婆（雇主）']);
    expect(pDiff.relationsChanged).toEqual(['顾沉: 同僚 → 生死之交']);
    expect(pDiff.relationsRemoved).toEqual(['周伯（线人）']);
    expect(pDiff.factsAdded).toEqual(['通缉令: 三百金币']);
    expect(pDiff.factsChanged).toEqual(['身份: 见习侦探 → 首席调查员']);
    expect(pDiff.factsRemoved).toEqual(['悬赏: 无']);
    expect(pDiff.assetsAdded).toEqual(['古铜钥匙']);
    expect(pDiff.assetsRemoved).toEqual(['旧匕首', '房租欠条']);
    expect(pDiff.changeCount).toBe(15);

    const oDiff = diffEntityTimelineSnapshots(ORG_SNAPS['om-0'], ORG_SNAPS['om-1']);
    expect(oDiff.hasChanges).toBe(true);
    expect(oDiff.leaderChanged).toEqual({ before: '沈墨', after: '白鹭' });
    expect(oDiff.membersAdded).toEqual(['白鹭']);
    expect(oDiff.membersRemoved).toEqual(['阿七']);
    expect(oDiff.territoriesAdded).toEqual(['南港货仓']);
    expect(oDiff.territoriesRemoved).toEqual([]);
    expect(oDiff.scaleChanged).toEqual({
      beforeTier: 'local',
      afterTier: 'regional',
      beforeWeight: 32,
      afterWeight: 68,
      beforeDissolved: false,
      afterDissolved: false,
    });
  });
});

describe('M24 EntityTimelineCard: stepper, navigation & blind-play protection', () => {
  it('renders stepper pills, supports prev/next buttons, pill click and keyboard ArrowLeft/ArrowRight', () => {
    const container = new MiniEl('div');
    const onTimePointChange = vi.fn();
    const ctrl = mountEntityTimelineCard(
      container as unknown as HTMLElement,
      makePersonProps({ onTimePointChange, spoilers: true }),
    );

    // Defaults to phase === 'now' (ms-1, index 1)
    expect(ctrl.getState()).toMatchObject({
      activeIndex: 1,
      activeTick: 240,
      changesOnly: false,
    });
    const pills = container.querySelectorAll('.etc-pill');
    expect(pills).toHaveLength(3);
    expect(pills[0].getAttribute('data-phase')).toBe('past');
    expect(pills[1].getAttribute('data-phase')).toBe('now');
    expect(pills[2].getAttribute('data-phase')).toBe('future');
    expect(pills[1].classList.contains('is-active')).toBe(true);
    expect(pills[1].getAttribute('aria-pressed')).toBe('true');
    expect(pills[1].scrollCalls).toEqual([{ inline: 'nearest', block: 'nearest' }]);

    // Click prev (‹) -> index 0
    container.querySelector('.etc-prev')!.click();
    expect(ctrl.getState().activeIndex).toBe(0);
    expect(ctrl.getState().activeTick).toBe(100);
    expect(onTimePointChange).toHaveBeenLastCalledWith('p-lin', 100, PERSON_MILESTONES[0]);
    expect(container.querySelector('.etc-prev')!.disabled).toBe(true);

    // Click next (›) -> index 1
    container.querySelector('.etc-next')!.click();
    expect(ctrl.getState().activeIndex).toBe(1);
    expect(onTimePointChange).toHaveBeenLastCalledWith('p-lin', 240, PERSON_MILESTONES[1]);

    // Click pill[2] directly -> index 2
    container.querySelectorAll('.etc-pill')[2].click();
    expect(ctrl.getState().activeIndex).toBe(2);
    expect(container.querySelector('.etc-next')!.disabled).toBe(true);
    expect(onTimePointChange).toHaveBeenLastCalledWith('p-lin', 400, PERSON_MILESTONES[2]);

    // Keyboard ArrowLeft -> index 1, ArrowRight -> index 2
    const rail = container.querySelector('.etc-rail')!;
    container.dispatchEvent({ type: 'keydown', key: 'ArrowLeft' }, rail);
    expect(ctrl.getState().activeIndex).toBe(1);
    expect(onTimePointChange).toHaveBeenLastCalledWith('p-lin', 240, PERSON_MILESTONES[1]);

    container.dispatchEvent({ type: 'keydown', key: 'ArrowRight' }, container.querySelector('.etc-rail')!);
    expect(ctrl.getState().activeIndex).toBe(2);
    expect(onTimePointChange).toHaveBeenLastCalledWith('p-lin', 400, PERSON_MILESTONES[2]);

    ctrl.destroy();
    expect(container.innerHTML).toBe('');
  });

  it('filters out future milestones in blind-play mode (mode === current && !spoilers)', () => {
    const container = new MiniEl('div');
    const ctrl = mountEntityTimelineCard(
      container as unknown as HTMLElement,
      makePersonProps({ mode: 'current', spoilers: false }),
    );

    const pills = container.querySelectorAll('.etc-pill');
    expect(pills).toHaveLength(2);
    expect(pills.every((p) => p.getAttribute('data-phase') !== 'future')).toBe(true);
    expect(container.innerHTML).not.toContain('王都审判');
    expect(container.innerHTML).not.toContain('未来剧透节点');

    // Enabling spoilers via update reveals future milestone
    ctrl.update({ spoilers: true });
    expect(container.querySelectorAll('.etc-pill')).toHaveLength(3);
    expect(container.innerHTML).toContain('王都审判');

    // Pack mode shows all milestones even if spoilers is false
    ctrl.update({ mode: 'pack', spoilers: false });
    expect(container.querySelectorAll('.etc-pill')).toHaveLength(3);
  });
});

describe('M24 EntityTimelineCard: delta highlighting & changes-only toggle', () => {
  it('highlights added/modified/removed deltas and toggles changes-only mode cleanly', () => {
    const container = new MiniEl('div');
    const ctrl = mountEntityTimelineCard(
      container as unknown as HTMLElement,
      makePersonProps({ activeMilestoneId: 'ms-1', spoilers: true }),
    );

    // Full mode: displays unchanged items (潜行, 银币 50) AND delta highlights
    expect(container.textContent).toContain('潜行');
    expect(container.textContent).toContain('银币 50');
    expect(container.querySelectorAll('.etc-delta-add').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('.etc-delta-mod').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('.etc-delta-rem').length).toBeGreaterThan(0);
    expect(container.textContent).toContain('+ 新增');
    expect(container.textContent).toContain('↻ 变化');
    expect(container.textContent).toContain('− 离队/失效');
    expect(container.textContent).toContain('影步');
    expect(container.textContent).toContain('开锁');
    expect(container.textContent).toContain('周伯（线人）');

    // Toggle to changes-only mode
    container.querySelector('[data-etc-act="toggle-changes"]')!.click();
    expect(ctrl.getState().changesOnly).toBe(true);
    expect(container.querySelector('[data-etc-act="toggle-changes"]')!.textContent).toContain('查看完整档案');
    expect(container.textContent).not.toContain('潜行');
    expect(container.textContent).not.toContain('银币 50');
    expect(container.textContent).toContain('影步');
    expect(container.textContent).toContain('周伯（线人）');

    // Switch to ms-2 where snapshot is identical to ms-1 -> shows no-changes notice
    ctrl.setActiveTimePoint(400, { milestoneId: 'ms-2', silent: true });
    expect(container.querySelector('.etc-no-changes')).not.toBeNull();
    expect(container.textContent).toContain('与上一节点相比无明显变动');

    // Toggle back to full view
    container.querySelector('[data-etc-act="toggle-changes"]')!.click();
    expect(ctrl.getState().changesOnly).toBe(false);
    expect(container.textContent).toContain('潜行');
  });
});

describe('M24 EntityTimelineCard: M25 3D anti-loop controlled sync', () => {
  it('updates UI highlight without firing onTimePointChange when silent: true, and fires on user click', () => {
    const container = new MiniEl('div');
    const onTimePointChange = vi.fn();
    const ctrl = mountEntityTimelineCard(
      container as unknown as HTMLElement,
      makePersonProps({ onTimePointChange, activeMilestoneId: 'ms-0', spoilers: true }),
    );

    expect(ctrl.getState().activeTick).toBe(100);
    expect(onTimePointChange).not.toHaveBeenCalled();

    // External 3D timeline drives card silently -> zero callback loop
    ctrl.setActiveTimePoint(240, { milestoneId: 'ms-1', silent: true });
    expect(ctrl.getState().activeIndex).toBe(1);
    expect(ctrl.getState().activeTick).toBe(240);
    expect(container.querySelectorAll('.etc-pill')[1].classList.contains('is-active')).toBe(true);
    expect(onTimePointChange).not.toHaveBeenCalled();

    // User clicks pill 0 -> fires onTimePointChange once
    container.querySelectorAll('.etc-pill')[0].click();
    expect(ctrl.getState().activeIndex).toBe(0);
    expect(onTimePointChange).toHaveBeenCalledTimes(1);
    expect(onTimePointChange).toHaveBeenCalledWith('p-lin', 100, PERSON_MILESTONES[0]);

    // Non-silent programmatic switch fires callback
    ctrl.setActiveTimePoint(400, { milestoneId: 'ms-2' });
    expect(onTimePointChange).toHaveBeenCalledTimes(2);
    expect(onTimePointChange).toHaveBeenLastCalledWith('p-lin', 400, PERSON_MILESTONES[2]);
  });
});

describe('M24 EntityTimelineCard: organization scale card & growth form boundaries', () => {
  it('completely hides edit & revert controls in pack mode, readonly mode, or without callback', () => {
    const onRecordOrgGrowth = vi.fn();
    const onRevertOrgGrowth = vi.fn();

    // Case 1: mode === 'pack'
    const cPack = new MiniEl('div');
    mountEntityTimelineCard(
      cPack as unknown as HTMLElement,
      makeOrgProps({ mode: 'pack', activeMilestoneId: 'om-1', onRecordOrgGrowth, onRevertOrgGrowth }),
    );
    expect(cPack.querySelector('.etc-scale-badge')?.getAttribute('data-tier')).toBe('regional');
    expect(cPack.querySelector('[data-etc-act="toggle-growth-form"]')).toBeNull();
    expect(cPack.querySelector('[data-etc-act="revert-growth"]')).toBeNull();
    expect(cPack.querySelector('.etc-growth-form')).toBeNull();

    // Case 2: readonly === true in current mode
    const cReadonly = new MiniEl('div');
    mountEntityTimelineCard(
      cReadonly as unknown as HTMLElement,
      makeOrgProps({ mode: 'current', readonly: true, activeMilestoneId: 'om-1', onRecordOrgGrowth, onRevertOrgGrowth }),
    );
    expect(cReadonly.querySelector('[data-etc-act="toggle-growth-form"]')).toBeNull();
    expect(cReadonly.querySelector('[data-etc-act="revert-growth"]')).toBeNull();

    // Case 3: onRecordOrgGrowth omitted
    const cNoCb = new MiniEl('div');
    mountEntityTimelineCard(
      cNoCb as unknown as HTMLElement,
      makeOrgProps({ mode: 'current', readonly: false, activeMilestoneId: 'om-1', onRevertOrgGrowth }),
    );
    expect(cNoCb.querySelector('[data-etc-act="toggle-growth-form"]')).toBeNull();
    expect(cNoCb.querySelector('[data-etc-act="revert-growth"]')).toBeNull();
  });

  it('renders inline growth form in current mode with rollback hint, submits active tick, and requires 2-step revert confirm (0 native popups)', () => {
    const container = new MiniEl('div');
    const submitted: Array<{ orgId: string; payload: OrgGrowthMutationPayload }> = [];
    const onRecordOrgGrowth = vi.fn((orgId: string, payload: OrgGrowthMutationPayload) => {
      submitted.push({ orgId, payload });
    });
    const onRevertOrgGrowth = vi.fn();

    // Ensure no native alert/confirm/prompt are ever invoked
    const origAlert = (globalThis as any).alert;
    const origConfirm = (globalThis as any).confirm;
    const origPrompt = (globalThis as any).prompt;
    const nativeSpy = vi.fn();
    (globalThis as any).alert = nativeSpy;
    (globalThis as any).confirm = nativeSpy;
    (globalThis as any).prompt = nativeSpy;

    try {
      const ctrl = mountEntityTimelineCard(
        container as unknown as HTMLElement,
        makeOrgProps({
          mode: 'current',
          spoilers: false,
          activeMilestoneId: 'om-1',
          onRecordOrgGrowth,
          onRevertOrgGrowth,
        }),
      );

      // Scale badge, weight, impaired tag & breakdown rendered
      expect(container.querySelector('.etc-scale-badge')?.getAttribute('data-tier')).toBe('regional');
      expect(container.textContent).toContain('68 / 100');
      expect(container.textContent).toContain('受损');
      expect(container.querySelector('.etc-breakdown')).not.toBeNull();

      // Open inline growth form
      container.querySelector('[data-etc-act="toggle-growth-form"]')!.click();
      const form = container.querySelector('.etc-growth-form')!;
      expect(form).not.toBeNull();
      expect(form.querySelector('.etc-rollback-hint')?.textContent).toContain('删楼或切分支时会自动回滚');

      const tierSelect = form.querySelector('.etc-growth-tier')!;
      const dissolvedCheck = form.querySelector('.etc-growth-dissolved')!;
      const noteInput = form.querySelector('.etc-growth-note')!;
      expect(tierSelect.options.map((o) => o.value)).toEqual([
        'nascent',
        'local',
        'regional',
        'continental',
        'transcendent',
        'auto',
      ]);
      expect(noteInput.getAttribute('maxlength')).toBe('300');

      // Switch active milestone to om-0 (tick 100) then reopen form to confirm atTick tracks active milestone
      ctrl.setActiveTimePoint(100, { milestoneId: 'om-0', silent: true });
      const formAt0 = container.querySelector('.etc-growth-form')!;
      formAt0.querySelector('.etc-growth-tier')!.value = 'continental';
      formAt0.querySelector('.etc-growth-dissolved')!.checked = true;
      formAt0.querySelector('.etc-growth-note')!.value = '联手北境商团' + 'x'.repeat(350);
      formAt0.querySelector('[data-etc-act="submit-growth"]')!.click();

      expect(onRecordOrgGrowth).toHaveBeenCalledTimes(1);
      expect(submitted[0].orgId).toBe('org-owl');
      expect(submitted[0].payload.atTick).toBe(100);
      expect(submitted[0].payload.tier).toBe('continental');
      expect(submitted[0].payload.dissolved).toBe(true);
      expect(submitted[0].payload.note.length).toBe(300);
      expect(container.querySelector('.etc-growth-form')).toBeNull();

      // Switch back to om-1 (has overrideRecordId: 'rec-org-1') and test two-step inline revert confirm
      ctrl.setActiveTimePoint(300, { milestoneId: 'om-1', silent: true });
      const revertBtn = container.querySelector('[data-etc-act="revert-growth"]')!;
      expect(revertBtn).not.toBeNull();

      // Step 1: click revert -> asks inline confirm, does NOT trigger callback yet
      revertBtn.click();
      expect(onRevertOrgGrowth).not.toHaveBeenCalled();
      const confirmBtn = container.querySelector('[data-etc-act="confirm-revert-growth"]')!;
      expect(confirmBtn).not.toBeNull();
      expect(confirmBtn.textContent).toContain('确认撤回？');

      // Cancel returns to initial revert button without firing callback
      container.querySelector('[data-etc-act="cancel-revert-growth"]')!.click();
      expect(onRevertOrgGrowth).not.toHaveBeenCalled();
      expect(container.querySelector('[data-etc-act="revert-growth"]')).not.toBeNull();

      // Step 1 + Step 2: confirm triggers callback with orgId and overrideRecordId
      container.querySelector('[data-etc-act="revert-growth"]')!.click();
      container.querySelector('[data-etc-act="confirm-revert-growth"]')!.click();
      expect(onRevertOrgGrowth).toHaveBeenCalledTimes(1);
      expect(onRevertOrgGrowth).toHaveBeenCalledWith('org-owl', 'rec-org-1');
      expect(nativeSpy).not.toHaveBeenCalled();
    } finally {
      (globalThis as any).alert = origAlert;
      (globalThis as any).confirm = origConfirm;
      (globalThis as any).prompt = origPrompt;
    }
  });
});

describe('M24 EntityTimelineCard: XSS escaping & Stub DOM compatibility', () => {
  it('escapes HTML/XSS payloads across all rendered fields', () => {
    const xss = '<img src=x onerror="alert(1)">';
    const xssSnap: EntityTimelineSnapshotView = {
      entityId: 'p-xss',
      entityKind: 'person',
      tick: 10,
      when: `D1 ${xss}`,
      name: `恶徒 ${xss}`,
      status: `危险 ${xss}`,
      locationName: `港口 ${xss}`,
      abilities: [`秘术 ${xss}`],
      relations: [{ targetId: 't1', targetName: `目标 ${xss}`, bond: `宿敌 ${xss}` }],
      facts: [{ predicate: `秘密 ${xss}`, value: `<script>evil()</script>` }],
    };
    const container = new MiniEl('div');
    mountEntityTimelineCard(container as unknown as HTMLElement, {
      entityId: 'p-xss',
      entityKind: 'person',
      entityName: `恶徒 ${xss}`,
      milestones: [{ id: 'm1', tick: 10, label: `节点 ${xss}`, when: 'D1', phase: 'now', kinds: [], summary: `<script>bad()</script>` }],
      getSnapshot: () => xssSnap,
      spoilers: true,
      mode: 'current',
    });

    expect(container.innerHTML).not.toContain('<script>');
    expect(container.innerHTML).not.toContain('<img ');
    expect(container.innerHTML).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
    expect(container.innerHTML).toContain('&lt;script&gt;evil()&lt;/script&gt;');
  });

  it('works with zero errors on a bare Stub DOM missing scrollIntoView and querySelector', () => {
    const bareStub = {
      innerHTML: '',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      querySelector: () => ({ /* intentionally no scrollIntoView */ }),
    };

    const ctrl = mountEntityTimelineCard(
      bareStub as unknown as HTMLElement,
      makePersonProps({ spoilers: true }),
    );
    expect(bareStub.innerHTML).toContain('etc-card');
    expect(() => ctrl.setActiveTimePoint(100, { milestoneId: 'ms-0', silent: true })).not.toThrow();
    expect(() => ctrl.update({ compact: true })).not.toThrow();
    expect(bareStub.innerHTML).toContain('is-compact');
    expect(() => ctrl.destroy()).not.toThrow();
    expect(bareStub.innerHTML).toBe('');
    expect(bareStub.removeEventListener).toHaveBeenCalled();
  });
});
