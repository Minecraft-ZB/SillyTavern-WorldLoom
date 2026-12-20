import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OverviewLane, OverviewNode } from '../../src/core/ui/overview-model';
import {
  VIRTUAL_BUFFER,
  computeCardStride,
  computeCardWidth,
  computeVirtualEdgePad,
  computeVirtualMetrics,
} from '../../src/core/ui/overview-window';
import { timelineLane, type LaneActions } from '../../src/core/ui/overview-lane';

// ---------------------------------------------------------------------------
// Lightweight DOM + rAF Harness (Node-only Vitest, zero external deps)
// ---------------------------------------------------------------------------

class MockClassList {
  private set = new Set<string>();
  constructor(initial = '') {
    this.setFromString(initial);
  }
  setFromString(cls: string) {
    this.set.clear();
    for (const part of cls.split(/\s+/)) if (part) this.set.add(part);
  }
  toString() {
    return [...this.set].join(' ');
  }
  add(...tokens: string[]) {
    for (const t of tokens) if (t) this.set.add(t);
  }
  remove(...tokens: string[]) {
    for (const t of tokens) this.set.delete(t);
  }
  contains(token: string) {
    return this.set.has(token);
  }
  toggle(token: string, force?: boolean) {
    if (force === undefined) {
      if (this.set.has(token)) {
        this.set.delete(token);
        return false;
      }
      this.set.add(token);
      return true;
    }
    if (force) this.set.add(token);
    else this.set.delete(token);
    return force;
  }
}

class MockStyle {
  private props = new Map<string, string>();
  left = '';
  width = '';
  transform = '';
  setProperty(name: string, value: string) {
    this.props.set(name, value);
  }
  getPropertyValue(name: string) {
    return this.props.get(name) ?? '';
  }
}

class MockElement {
  tagName: string;
  parentElement: MockElement | null = null;
  children: MockElement[] = [];
  classList = new MockClassList();
  style = new MockStyle();
  dataset: Record<string, string> = {};
  attributes = new Map<string, string>();
  disabled = false;
  type = '';
  title = '';
  textContent = '';
  scrollTop = 0;
  clientWidth = 0;
  clientHeight = 0;
  rect = { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 };

  private _innerHTML = '';
  private listeners = new Map<string, Set<EventListener>>();
  private captured = new Set<number>();

  onclick: ((e: any) => void) | null = null;
  onkeydown: ((e: any) => void) | null = null;
  onpointerdown: ((e: any) => void) | null = null;
  onpointermove: ((e: any) => void) | null = null;
  onpointerup: ((e: any) => void) | null = null;
  onpointercancel: ((e: any) => void) | null = null;
  onlostpointercapture: ((e: any) => void) | null = null;
  onpointerleave: ((e: any) => void) | null = null;

  constructor(tagName: string, className = '') {
    this.tagName = tagName.toUpperCase();
    if (className) this.classList.setFromString(className);
  }

  get className() {
    return this.classList.toString();
  }
  set className(v: string) {
    this.classList.setFromString(v);
  }

  get innerHTML() {
    return this._innerHTML;
  }
  set innerHTML(html: string) {
    this._innerHTML = html;
    this.children = [];
    const btnRe = /<button\b([^>]*)>/g;
    let m: RegExpExecArray | null;
    while ((m = btnRe.exec(html))) {
      const attrs = m[1];
      const child = new MockElement('button');
      const cls = attrs.match(/class="([^"]*)"/)?.[1] ?? '';
      child.className = cls;
      const part = attrs.match(/data-part="([^"]*)"/)?.[1];
      if (part !== undefined) child.dataset.part = part;
      const parity = attrs.match(/data-parity="([^"]*)"/)?.[1];
      if (parity !== undefined) child.dataset.parity = parity;
      const styleAttr = attrs.match(/style="([^"]*)"/)?.[1] ?? '';
      for (const decl of styleAttr.split(';')) {
        const [k, v] = decl.split(':');
        if (k && v) child.style.setProperty(k.trim(), v.trim());
      }
      child.parentElement = this;
      this.children.push(child);
    }
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, String(value));
    if (name.startsWith('data-')) {
      const key = name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      this.dataset[key] = String(value);
    }
  }
  getAttribute(name: string) {
    if (name.startsWith('data-')) {
      const key = name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      if (key in this.dataset) return this.dataset[key];
    }
    return this.attributes.get(name) ?? null;
  }

  appendChild(child: MockElement) {
    if (child.parentElement) child.remove();
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  insertBefore(child: MockElement, ref: MockElement | null) {
    if (child.parentElement) child.remove();
    child.parentElement = this;
    if (!ref) {
      this.children.push(child);
      return child;
    }
    const idx = this.children.indexOf(ref);
    if (idx < 0) this.children.push(child);
    else this.children.splice(idx, 0, child);
    return child;
  }

  remove() {
    if (!this.parentElement) return;
    const idx = this.parentElement.children.indexOf(this);
    if (idx >= 0) this.parentElement.children.splice(idx, 1);
    this.parentElement = null;
  }

  replaceChildren(...nodes: MockElement[]) {
    for (const c of this.children) c.parentElement = null;
    this.children = [];
    this._innerHTML = '';
    for (const n of nodes) this.appendChild(n);
  }

  contains(node: any): boolean {
    let cur: MockElement | null = node as MockElement | null;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentElement;
    }
    return false;
  }

  matches(selector: string): boolean {
    for (const raw of selector.split(',')) {
      const sel = raw.trim();
      if (!sel) continue;
      if (this.matchesSingle(sel)) return true;
    }
    return false;
  }

  private matchesSingle(sel: string): boolean {
    let rem = sel;
    const attrMatches = [...rem.matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)];
    rem = rem.replace(/\[[^\]]+\]/g, '');
    for (const am of attrMatches) {
      const attrName = am[1].trim();
      const expected = am[2];
      const actual = this.getAttribute(attrName);
      if (expected === undefined) {
        if (actual === null) return false;
      } else if (actual !== expected) {
        return false;
      }
    }
    const parts = rem.split('.').filter(Boolean);
    const startsWithDot = rem.startsWith('.');
    if (!startsWithDot && parts.length > 0) {
      const tag = parts.shift()!;
      if (this.tagName !== tag.toUpperCase()) return false;
    }
    for (const cls of parts) {
      if (!this.classList.contains(cls)) return false;
    }
    return true;
  }

  closest(selector: string): MockElement | null {
    let cur: MockElement | null = this;
    while (cur) {
      if (cur.matches(selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  querySelector(selector: string): MockElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }

  querySelectorAll(selector: string): MockElement[] {
    const out: MockElement[] = [];
    const walk = (node: MockElement) => {
      for (const c of node.children) {
        if (c.matches(selector)) out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }

  getBoundingClientRect() {
    const width = this.rect.width || this.clientWidth;
    const height = this.rect.height || this.clientHeight;
    return {
      left: this.rect.left,
      top: this.rect.top,
      width,
      height,
      right: this.rect.left + width,
      bottom: this.rect.top + height,
    };
  }

  setPointerCapture(id: number) {
    this.captured.add(id);
  }
  hasPointerCapture(id: number) {
    return this.captured.has(id);
  }
  releasePointerCapture(id: number) {
    this.captured.delete(id);
  }

  addEventListener(type: string, fn: EventListener) {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(fn);
  }
  removeEventListener(type: string, fn: EventListener) {
    this.listeners.get(type)?.delete(fn);
  }
  dispatch(type: string, event: Record<string, any> = {}) {
    const ev = {
      type,
      target: event.target ?? this,
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
      ...event,
    };
    const inline = (this as any)['on' + type];
    if (typeof inline === 'function') inline.call(this, ev);
    for (const fn of [...(this.listeners.get(type) ?? [])]) fn(ev as any);
    return ev;
  }
  focus() {
    /* noop */
  }
}

function makeNodes(count: number, currentIndex = Math.floor(count / 2)): OverviewNode[] {
  return Array.from({ length: count }, (_, i) => ({
    id: 'ref:' + i,
    originalId: String(i),
    rank: i + 1,
    phase: i < currentIndex ? 'done' : i === currentIndex ? 'next' : 'pending',
    chapter: '第 ' + (1 + Math.floor(i / 25)) + ' 章',
    caption: '第 ' + (i + 1) + ' 幕',
    title: '场景 ' + (i + 1),
    summary: '第 ' + (i + 1) + ' 幕摘要',
    source: '卷 ' + (1 + Math.floor(i / 25)),
  }));
}

function createLaneFixture(opts: {
  count?: number;
  width?: number;
  height?: number;
  trackWidth?: number;
  currentIndex?: number;
} = {}) {
  const count = opts.count ?? 120;
  const width = opts.width ?? 1440;
  const height = opts.height ?? 220;
  const trackWidth = opts.trackWidth ?? Math.max(120, width - 80);

  const scrollBox = new MockElement('div', 'wo-scroll');
  const laneEl = new MockElement('section', 'wo-lane');
  laneEl.dataset.trackId = 'order';
  scrollBox.appendChild(laneEl);

  const header = new MockElement('header');
  const rangeBtn = new MockElement('button', 'wo-range');
  rangeBtn.setAttribute('data-line', 'range');
  const outBtn = new MockElement('button');
  outBtn.setAttribute('data-line', 'out');
  const inBtn = new MockElement('button');
  inBtn.setAttribute('data-line', 'in');
  header.appendChild(rangeBtn);
  header.appendChild(outBtn);
  header.appendChild(inBtn);
  laneEl.appendChild(header);

  const space = new MockElement('div', 'wo-space');
  space.clientWidth = width;
  space.clientHeight = height + 36;
  space.rect = { left: 0, top: 0, width, height: height + 36, right: width, bottom: height + 36 };
  laneEl.appendChild(space);

  const strip = new MockElement('div', 'wo-path');
  strip.clientWidth = width;
  strip.clientHeight = height;
  strip.rect = { left: 0, top: 0, width, height, right: width, bottom: height };
  space.appendChild(strip);

  const rail = new MockElement('div', 'wo-rail');
  const prevBtn = new MockElement('button', 'wo-rail-btn wo-rail-prev');
  prevBtn.setAttribute('data-rail-step', 'prev');
  const railTrack = new MockElement('div', 'wo-rail-track');
  railTrack.clientWidth = trackWidth;
  railTrack.clientHeight = 24;
  railTrack.rect = { left: 40, top: height + 6, width: trackWidth, height: 24, right: 40 + trackWidth, bottom: height + 30 };
  const railThumb = new MockElement('div', 'wo-rail-thumb');
  const railHere = new MockElement('i', 'wo-rail-here');
  railTrack.appendChild(railThumb);
  railTrack.appendChild(railHere);
  const nextBtn = new MockElement('button', 'wo-rail-btn wo-rail-next');
  nextBtn.setAttribute('data-rail-step', 'next');
  const railPos = new MockElement('span', 'wo-rail-pos');
  rail.appendChild(prevBtn);
  rail.appendChild(railTrack);
  rail.appendChild(nextBtn);
  rail.appendChild(railPos);
  space.appendChild(rail);

  let activeId: string | undefined;
  const actions: LaneActions = {
    active: () => activeId,
    open: node => {
      activeId = node.id;
    },
    edges: () => {},
    drag: () => true,
    editable: () => false,
  };

  const laneData: OverviewLane = {
    id: 'order',
    side: 'pack',
    title: '原作顺位',
    nodes: makeNodes(count, opts.currentIndex ?? Math.floor(count / 2)),
  };

  const viewer = timelineLane(laneEl as unknown as HTMLElement, laneData, actions);
  viewer.draw();

  const resize = (nextWidth: number, nextHeight: number) => {
    space.clientWidth = nextWidth;
    space.clientHeight = nextHeight + 36;
    space.rect = { left: 0, top: 0, width: nextWidth, height: nextHeight + 36, right: nextWidth, bottom: nextHeight + 36 };
    strip.clientWidth = nextWidth;
    strip.clientHeight = nextHeight;
    strip.rect = { left: 0, top: 0, width: nextWidth, height: nextHeight, right: nextWidth, bottom: nextHeight };
    viewer.draw();
  };

  return {
    viewer,
    space,
    strip,
    rail,
    railTrack,
    railThumb,
    resize,
  };
}

describe('v210 overview symmetric edge padding & full-chain coordinate consistency', () => {
  let fakeNow = 1000;
  let nextRafId = 1;
  let pendingRafs = new Map<number, FrameRequestCallback>();
  const origDocument = globalThis.document;
  const origWindow = (globalThis as any).window;
  const origRaf = globalThis.requestAnimationFrame;
  const origCaf = globalThis.cancelAnimationFrame;

  beforeEach(() => {
    fakeNow = 1000;
    nextRafId = 1;
    pendingRafs = new Map();
    vi.spyOn(performance, 'now').mockImplementation(() => fakeNow);
    (globalThis as any).document = {
      createElement: (tag: string) => new MockElement(tag),
    };
    (globalThis as any).window = {
      matchMedia: () => ({ matches: true }), // reduced motion -> deterministic synchronous jumps
    };
    globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      const id = nextRafId++;
      pendingRafs.set(id, cb);
      return id;
    }) as typeof requestAnimationFrame;
    globalThis.cancelAnimationFrame = ((id: number) => {
      pendingRafs.delete(id);
    }) as typeof cancelAnimationFrame;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    (globalThis as any).document = origDocument;
    (globalThis as any).window = origWindow;
    globalThis.requestAnimationFrame = origRaf;
    globalThis.cancelAnimationFrame = origCaf;
  });

  it('computes exact edgePad and keeps firstCard.left >= 16 and lastCard.right <= width - 16 across 1440/768/390/320/200 in stagger and non-stagger modes', () => {
    const matrix: Array<{ width: number; stagger: boolean; expectedPad: number }> = [
      { width: 1440, stagger: true, expectedPad: 66 },
      { width: 768, stagger: true, expectedPad: 66 },
      { width: 390, stagger: true, expectedPad: 54 },
      { width: 320, stagger: true, expectedPad: 54 },
      { width: 200, stagger: true, expectedPad: 48 },
      { width: 1440, stagger: false, expectedPad: 12 },
      { width: 768, stagger: false, expectedPad: 12 },
      { width: 390, stagger: false, expectedPad: 12 },
      { width: 320, stagger: false, expectedPad: 12 },
      { width: 200, stagger: false, expectedPad: 26 },
    ];

    for (const { width, stagger, expectedPad } of matrix) {
      const stride = computeCardStride(width, stagger);
      const cardW = computeCardWidth(stride, stagger);
      const pad = computeVirtualEdgePad(cardW, stride);
      expect(pad).toBe(expectedPad);

      const count = 80;
      const fx = createLaneFixture({ count, width, height: stagger ? 220 : 150 });

      // Jump to start -> scrollPx MUST be 0 (never skip left edgePad)
      fx.viewer.jump(0, { animate: false });
      const stStart = fx.viewer.getScrollState();
      expect(stStart.virtualMode).toBe(true);
      expect(stStart.edgePad).toBe(expectedPad);
      expect(stStart.scrollPx).toBe(0);
      expect(stStart.totalWidth).toBe(count * stride + expectedPad * 2);

      const firstCard = fx.strip.children.find(c => c.dataset.index === '0')!;
      expect(firstCard).toBeDefined();
      const firstCenter = parseFloat(firstCard.style.getPropertyValue('--x'));
      const firstCardW = parseFloat(firstCard.style.getPropertyValue('--card-w'));
      expect(firstCardW).toBe(cardW);
      const firstLeft = firstCenter - firstCardW / 2;
      expect(firstLeft).toBeGreaterThanOrEqual(16);

      // Jump to end -> scrollPx MUST be maxScrollPx and right edge symmetric
      fx.viewer.jump(count - 1, { animate: false });
      const stEnd = fx.viewer.getScrollState();
      expect(stEnd.scrollPx).toBeCloseTo(stEnd.maxScrollPx, 4);

      const lastCard = fx.strip.children.find(c => c.dataset.index === String(count - 1))!;
      expect(lastCard).toBeDefined();
      const lastCenter = parseFloat(lastCard.style.getPropertyValue('--x'));
      const lastCardW = parseFloat(lastCard.style.getPropertyValue('--card-w'));
      const lastRight = lastCenter + lastCardW / 2;
      expect(lastRight).toBeLessThanOrEqual(width - 16 + 0.01);
      expect(width - lastRight).toBeCloseTo(firstLeft, 1);

      fx.viewer.dispose();
    }
  });

  it('keeps firstVisible and lastVisible symmetric at start and end boundaries with edgePad', () => {
    const viewports = [1440, 768, 390, 320, 200];
    for (const width of viewports) {
      for (const stagger of [true, false]) {
        const count = 120;
        const stride = computeCardStride(width, stagger);
        const cardW = computeCardWidth(stride, stagger);
        const pad = computeVirtualEdgePad(cardW, stride);

        const mStart = computeVirtualMetrics(count, width, stride, 0, VIRTUAL_BUFFER, pad);
        const mEnd = computeVirtualMetrics(count, width, stride, mStart.maxScrollPx, VIRTUAL_BUFFER, pad);

        expect(mStart.edgePad).toBe(pad);
        expect(mEnd.edgePad).toBe(pad);
        expect(mStart.firstVisible).toBe(0);
        expect(mEnd.lastVisible).toBe(count - 1);

        const startVisibleCount = mStart.lastVisible - mStart.firstVisible + 1;
        const endVisibleCount = mEnd.lastVisible - mEnd.firstVisible + 1;
        expect(endVisibleCount).toBe(startVisibleCount);
        expect(mStart.firstVisible + mEnd.lastVisible).toBe(count - 1);
        expect(mStart.lastVisible + mEnd.firstVisible).toBe(count - 1);
        expect(mStart.thumbLeftPct).toBe(0);
        expect(mEnd.thumbLeftPct + mEnd.thumbWidthPct).toBeCloseTo(100, 4);
      }
    }
  });

  it('aligns SVG segments() anchor X identically with rendered virtual card centers and aligns --here on the rail', () => {
    const fx = createLaneFixture({ count: 160, width: 1440, height: 220, currentIndex: 60 });
    fx.viewer.jump(60, { animate: false });
    const st = fx.viewer.getScrollState();
    expect(st.virtualMode).toBe(true);
    expect(st.edgePad).toBe(66);

    const segs = fx.viewer.segments();
    expect(segs.length).toBeGreaterThan(0);

    for (const seg of segs) {
      const card = fx.strip.children.find(c => c.dataset.index === String(seg.index));
      expect(card).toBeDefined();
      const cardX = parseFloat(card!.style.getPropertyValue('--x'));
      expect(seg.x).toBeCloseTo(cardX, 2);
      expect(seg.x).toBeCloseTo(st.edgePad + (seg.index + 0.5) * st.cardStride - st.scrollPx, 4);
    }

    // Check --here coordinate consistency in virtualMode
    const expectedHerePct = ((st.edgePad + (60 + 0.5) * st.cardStride) / st.totalWidth) * 100;
    const actualHerePct = parseFloat(fx.rail.style.getPropertyValue('--here'));
    expect(actualHerePct).toBeCloseTo(expectedHerePct, 3);
    expect(parseFloat(fx.railTrack.style.getPropertyValue('--here'))).toBeCloseTo(expectedHerePct, 3);

    // Since card 60 is centered in the viewport, viewport center % on totalWidth equals --here %
    const viewportCenterPct = ((st.scrollPx + 1440 / 2) / st.totalWidth) * 100;
    expect(actualHerePct).toBeCloseTo(viewportCenterPct, 3);

    fx.viewer.dispose();
  });

  it('conserves anchor index across zoom out -> zoom in round trips without edgePad drift', () => {
    const fx = createLaneFixture({ count: 240, width: 1000, height: 220 });
    const targetIdx = 110;
    fx.viewer.jump(targetIdx, { animate: false });

    const before = fx.viewer.getScrollState();
    expect(before.virtualMode).toBe(true);
    const pivot = 0.5;
    const anchorBefore = (before.scrollPx + pivot * 1000 - before.edgePad) / before.cardStride;
    expect(anchorBefore).toBeCloseTo(targetIdx + 0.5, 4);

    // Zoom out to grouped mode, then zoom back in to virtual mode at the same pivot
    fx.viewer.zoom(4, pivot);
    expect(fx.viewer.getScrollState().virtualMode).toBe(false);

    fx.viewer.zoom(0.25, pivot);
    const after = fx.viewer.getScrollState();
    expect(after.virtualMode).toBe(true);
    const anchorAfter = (after.scrollPx + pivot * 1000 - after.edgePad) / after.cardStride;

    // Integer span rounding in grouped mode can shift by at most 0.5 card, never by edgePad/stride
    expect(Math.abs(anchorAfter - anchorBefore)).toBeLessThanOrEqual(0.55);

    // Repeating multiple round trips must not accumulate systematic edgePad drift
    fx.viewer.zoom(4, pivot);
    fx.viewer.zoom(0.25, pivot);
    const after2 = fx.viewer.getScrollState();
    const anchorAfter2 = (after2.scrollPx + pivot * 1000 - after2.edgePad) / after2.cardStride;
    expect(Math.abs(anchorAfter2 - anchorBefore)).toBeLessThanOrEqual(1.0);

    // Zooming in at left edge (pivot = 0) preserves scrollPx === 0 (no skipped edgePad)
    fx.viewer.fit();
    expect(fx.viewer.getScrollState().virtualMode).toBe(false);
    while (!fx.viewer.getScrollState().virtualMode) {
      fx.viewer.zoom(0.25, 0);
    }
    expect(fx.viewer.getScrollState().scrollPx).toBe(0);

    // Zooming in at right edge (pivot = 1) lands at maxScrollPx (full right edgePad)
    fx.viewer.fit();
    while (!fx.viewer.getScrollState().virtualMode) {
      fx.viewer.zoom(0.25, 1);
    }
    const atRight = fx.viewer.getScrollState();
    expect(atRight.scrollPx).toBeCloseTo(atRight.maxScrollPx, 2);

    fx.viewer.dispose();
  });

  it('conserves center anchor across resize and stagger toggle round trips', () => {
    const fx = createLaneFixture({ count: 240, width: 1440, height: 220 });
    const targetIdx = 120;
    fx.viewer.jump(targetIdx, { animate: false });

    const getCenterCardX = (idx: number) => {
      const card = fx.strip.children.find(c => c.dataset.index === String(idx));
      expect(card).toBeDefined();
      return parseFloat(card!.style.getPropertyValue('--x'));
    };

    expect(getCenterCardX(targetIdx)).toBeCloseTo(1440 / 2, 1);

    // 1. Flip stagger true -> false at same width (1440): edgePad 66 -> 12, stride 148 -> 220
    fx.resize(1440, 150);
    expect(fx.viewer.getScrollState().edgePad).toBe(12);
    expect(fx.viewer.getScrollState().cardStride).toBe(220);
    expect(getCenterCardX(targetIdx)).toBeCloseTo(1440 / 2, 1);

    // 2. Flip stagger back false -> true at same width (1440)
    fx.resize(1440, 220);
    expect(fx.viewer.getScrollState().edgePad).toBe(66);
    expect(fx.viewer.getScrollState().cardStride).toBe(148);
    expect(getCenterCardX(targetIdx)).toBeCloseTo(1440 / 2, 1);

    // 3. Resize across 768 -> 390 -> 320 -> 200 -> 1440
    for (const w of [768, 390, 320, 200, 1440]) {
      fx.resize(w, 220);
      expect(getCenterCardX(targetIdx)).toBeCloseTo(w / 2, 1);
    }

    fx.viewer.dispose();
  });

  it('guards boundary counts (0, 1, 2) against NaN and out-of-bounds indices in computeVirtualMetrics and timelineLane', () => {
    for (const count of [0, 1, 2]) {
      for (const width of [1440, 320, 200]) {
        const stride = computeCardStride(width, true);
        const cardW = computeCardWidth(stride, true);
        const pad = computeVirtualEdgePad(cardW, stride);
        const m = computeVirtualMetrics(count, width, stride, 0, VIRTUAL_BUFFER, pad);

        expect(Number.isNaN(m.totalWidth)).toBe(false);
        expect(Number.isNaN(m.maxScrollPx)).toBe(false);
        expect(Number.isNaN(m.scrollPx)).toBe(false);
        expect(Number.isNaN(m.visibleRatio)).toBe(false);
        expect(Number.isNaN(m.thumbWidthPct)).toBe(false);
        expect(Number.isNaN(m.thumbLeftPct)).toBe(false);

        if (count === 0) {
          expect(m.totalWidth).toBe(0);
          expect(m.maxScrollPx).toBe(0);
          expect(m.scrollPx).toBe(0);
          expect(m.firstVisible).toBe(0);
          expect(m.lastVisible).toBe(-1);
          expect(m.mountLo).toBe(0);
          expect(m.mountHi).toBe(0);
          expect(m.visibleRatio).toBe(1);
          expect(m.thumbWidthPct).toBe(100);
          expect(m.thumbLeftPct).toBe(0);
        } else {
          expect(m.firstVisible).toBe(0);
          expect(m.lastVisible).toBeGreaterThanOrEqual(0);
          expect(m.lastVisible).toBeLessThan(count);
          expect(m.mountLo).toBe(0);
          expect(m.mountHi).toBe(count);
          if (m.totalWidth <= width) {
            expect(m.maxScrollPx).toBe(0);
            expect(m.scrollPx).toBe(0);
            expect(m.visibleRatio).toBe(1);
            expect(m.thumbWidthPct).toBe(100);
            expect(m.thumbLeftPct).toBe(0);
          }
        }
      }
    }

    // Verify timelineLane handles count = 0 / 1 / 2 without throwing
    for (const count of [0, 1, 2]) {
      const fx = createLaneFixture({ count, width: 320, height: 220, currentIndex: 0 });
      expect(() => fx.viewer.draw()).not.toThrow();
      expect(() => fx.viewer.segments()).not.toThrow();
      if (count > 0) expect(() => fx.viewer.jump(0, { animate: false })).not.toThrow();
      fx.viewer.dispose();
    }
  });

  it('preserves left edgePad (scrollPx=0) when entering virtual mode via first bundle range() or rail ratio=0/1', () => {
    // 1. Clicking first bundle of a 20-item lane at 1440px (slots=9) triggers range({lo:0, hi:2}) -> virtualMode with scrollPx=0
    const fx = createLaneFixture({ count: 20, width: 1440, height: 220 });
    expect(fx.viewer.getScrollState().virtualMode).toBe(false);
    const firstBundle = fx.strip.children[0];
    expect(firstBundle).toBeDefined();
    expect(firstBundle.classList.contains('wo-bundle')).toBe(true);
    fx.strip.dispatch('click', { detail: 1, target: firstBundle });
    const stFirst = fx.viewer.getScrollState();
    expect(stFirst.virtualMode).toBe(true);
    expect(stFirst.scrollPx).toBe(0);
    expect(stFirst.edgePad).toBe(66);
    const card0 = fx.strip.children.find(c => c.dataset.index === '0')!;
    expect(parseFloat(card0.style.getPropertyValue('--x')) - parseFloat(card0.style.getPropertyValue('--card-w')) / 2).toBeGreaterThanOrEqual(16);

    // 2. Clicking rail track at far right (ratio=1) from panoramic mode enters virtualMode at maxScrollPx with full right edgePad
    fx.viewer.fit();
    expect(fx.viewer.getScrollState().virtualMode).toBe(false);
    const trackRight = fx.railTrack.rect.left + fx.railTrack.rect.width;
    fx.railTrack.dispatch('pointerdown', { button: 0, pointerId: 1, clientX: trackRight, target: fx.railTrack });
    fx.railTrack.dispatch('pointerup', { button: 0, pointerId: 1, clientX: trackRight, target: fx.railTrack });
    const stRight = fx.viewer.getScrollState();
    expect(stRight.virtualMode).toBe(true);
    expect(stRight.scrollPx).toBeCloseTo(stRight.maxScrollPx, 2);
    const lastCard = fx.strip.children.find(c => c.dataset.index === '19')!;
    expect(parseFloat(lastCard.style.getPropertyValue('--x')) + parseFloat(lastCard.style.getPropertyValue('--card-w')) / 2).toBeLessThanOrEqual(1440 - 16 + 0.01);

    fx.viewer.dispose();
  });

  it('preserves >= 16px edge margins in non-virtual grouped mode pin() for short lanes across viewports', () => {
    for (const width of [1440, 768, 390, 320, 200]) {
      for (const stagger of [true, false]) {
        for (const count of [1, 2]) {
          const fx = createLaneFixture({ count, width, height: stagger ? 220 : 150, currentIndex: 0 });
          expect(fx.viewer.getScrollState().virtualMode).toBe(false);
          expect(fx.strip.children.length).toBe(count);

          const first = fx.strip.children[0];
          const last = fx.strip.children[count - 1];
          const firstPlacePct = parseFloat(first.style.getPropertyValue('--place'));
          const lastPlacePct = parseFloat(last.style.getPropertyValue('--place'));
          const stepPct = parseFloat(first.style.getPropertyValue('--step'));
          const stepPx = (stepPct / 100) * width;
          const cssMaxWidth = stagger ? Math.min(318, 1.8 * stepPx - 12) : Math.min(318, stepPx - 16);

          const firstCenterPx = (firstPlacePct / 100) * width;
          const lastCenterPx = (lastPlacePct / 100) * width;
          const firstLeft = firstCenterPx - cssMaxWidth / 2;
          const lastRight = lastCenterPx + cssMaxWidth / 2;

          expect(firstLeft).toBeGreaterThanOrEqual(15.99);
          expect(lastRight).toBeLessThanOrEqual(width - 15.99);
          expect(firstPlacePct + lastPlacePct).toBeCloseTo(100, 4);

          // segments() matches --place identically
          const segs = fx.viewer.segments();
          expect(segs[0].x).toBeCloseTo(firstCenterPx, 4);
          expect(segs[count - 1].x).toBeCloseTo(lastCenterPx, 4);

          fx.viewer.dispose();
        }
      }
    }
  });
});
