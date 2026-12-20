import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OverviewLane, OverviewNode } from '../../src/core/ui/overview-model';
import { computeCardStride, computeVirtualMetrics, VIRTUAL_BUFFER } from '../../src/core/ui/overview-window';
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
      if (this.set.has(token)) { this.set.delete(token); return false; }
      this.set.add(token); return true;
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
    // Clear managed child elements when replaced via innerHTML (e.g. grouped mode)
    this.children = [];
    // Parse top-level grouped <button> tags lightly so querySelectorAll('.wo-bundle') works in grouped mode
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
      const pressed = attrs.match(/aria-pressed="([^"]*)"/)?.[1];
      if (pressed !== undefined) child.setAttribute('aria-pressed', pressed);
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
    // Handle attribute selectors [attr="val"] or [attr]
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
    // Handle tag + classes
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
    if (!set) { set = new Set(); this.listeners.set(type, set); }
    set.add(fn);
  }
  removeEventListener(type: string, fn: EventListener) {
    this.listeners.get(type)?.delete(fn);
  }
  listenerCount(type?: string) {
    if (type) return this.listeners.get(type)?.size ?? 0;
    let total = 0;
    for (const s of this.listeners.values()) total += s.size;
    return total;
  }
  dispatch(type: string, event: Record<string, any> = {}) {
    const ev = {
      type,
      target: event.target ?? this,
      defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
      ...event,
    };
    const inline = (this as any)['on' + type];
    if (typeof inline === 'function') inline.call(this, ev);
    for (const fn of [...(this.listeners.get(type) ?? [])]) fn(ev as any);
    return ev;
  }
  focus() { /* noop */ }
}

function makeNodes(count: number, currentIndex = 200): OverviewNode[] {
  return Array.from({ length: count }, (_, i) => ({
    id: 'ref:' + i,
    originalId: String(i),
    rank: i + 1,
    phase: i < currentIndex ? 'done' : i === currentIndex ? 'next' : 'pending',
    chapter: '第 ' + (1 + Math.floor(i / 40)) + ' 章',
    caption: '第 ' + (i + 1) + ' 幕',
    title: '场景标题 ' + (i + 1),
    summary: '这是第 ' + (i + 1) + ' 幕的剧情摘要',
    source: '卷 ' + (1 + Math.floor(i / 40)),
  }));
}

function createLaneFixture(opts: {
  count?: number;
  width?: number;
  height?: number;
  trackWidth?: number;
  currentIndex?: number;
  editableFn?: (n: OverviewNode) => boolean;
} = {}) {
  const count = opts.count ?? 420;
  const width = opts.width ?? 1000;
  const height = opts.height ?? 160;
  const trackWidth = opts.trackWidth ?? 800;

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
  prevBtn.textContent = '‹';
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
  nextBtn.textContent = '›';
  const railPos = new MockElement('span', 'wo-rail-pos');
  rail.appendChild(prevBtn);
  rail.appendChild(railTrack);
  rail.appendChild(nextBtn);
  rail.appendChild(railPos);
  space.appendChild(rail);

  const opened: OverviewNode[] = [];
  const dragCalls: Array<{ node: OverviewNode; dx: number; dy: number; stop: boolean }> = [];
  let activeId: string | undefined;
  let edgesCount = 0;

  const actions: LaneActions = {
    active: () => activeId,
    open: node => { activeId = node.id; opened.push(node); },
    edges: () => { edgesCount++; },
    drag: (node, dx, dy, stop) => { dragCalls.push({ node, dx, dy, stop }); return true; },
    editable: opts.editableFn ?? (() => false),
  };

  const laneData: OverviewLane = {
    id: 'order',
    side: 'pack',
    title: '原作顺位',
    nodes: makeNodes(count, opts.currentIndex ?? 200),
  };

  const viewer = timelineLane(laneEl as unknown as HTMLElement, laneData, actions);
  viewer.draw();

  return {
    viewer,
    laneData,
    laneEl,
    space,
    strip,
    rail,
    railTrack,
    railThumb,
    prevBtn,
    nextBtn,
    railPos,
    rangeBtn,
    opened,
    dragCalls,
    getEdgesCount: () => edgesCount,
  };
}

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------

describe('v203 overview continuous horizontal virtual scroll & navigation rail', () => {
  let fakeNow = 1000;
  let nextRafId = 1;
  let pendingRafs = new Map<number, FrameRequestCallback>();
  let reducedMotion = false;
  const origDocument = globalThis.document;
  const origWindow = (globalThis as any).window;
  const origRaf = globalThis.requestAnimationFrame;
  const origCaf = globalThis.cancelAnimationFrame;

  const flushFrames = (count: number, stepMs = 16) => {
    for (let i = 0; i < count; i++) {
      const batch = [...pendingRafs.entries()];
      if (!batch.length) break;
      pendingRafs.clear();
      fakeNow += stepMs;
      for (const [, cb] of batch) cb(fakeNow);
    }
  };

  beforeEach(() => {
    fakeNow = 1000;
    nextRafId = 1;
    pendingRafs = new Map();
    reducedMotion = false;

    vi.spyOn(performance, 'now').mockImplementation(() => fakeNow);

    (globalThis as any).document = {
      createElement: (tag: string) => new MockElement(tag),
    };
    (globalThis as any).window = {
      matchMedia: (query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)' ? reducedMotion : false,
      }),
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

  it('computes pure virtual scroll metrics accurately with fixed card stride and ±5 buffer', () => {
    const stride = computeCardStride(1000, false);
    expect(stride).toBe(220);
    const m0 = computeVirtualMetrics(420, 1000, stride, 0, VIRTUAL_BUFFER);
    expect(m0.totalWidth).toBe(420 * 220);
    expect(m0.maxScrollPx).toBe(420 * 220 - 1000);
    expect(m0.firstVisible).toBe(0);
    expect(m0.lastVisible).toBe(4);
    expect(m0.mountLo).toBe(0);
    expect(m0.mountHi).toBe(10); // 5 visible + 5 right buffer
    expect(m0.thumbLeftPct).toBe(0);

    const midPx = 283.4 * stride;
    const mMid = computeVirtualMetrics(420, 1000, stride, midPx, VIRTUAL_BUFFER);
    expect(mMid.scrollPx).toBeCloseTo(midPx, 5);
    expect(mMid.firstVisible).toBe(283);
    expect(mMid.mountLo).toBe(278);
    expect(mMid.mountHi - mMid.mountLo).toBeLessThanOrEqual(20);
    expect(mMid.thumbLeftPct).toBeGreaterThan(50);
    expect(mMid.thumbLeftPct + mMid.thumbWidthPct).toBeLessThanOrEqual(100.001);

    const mEnd = computeVirtualMetrics(420, 1000, stride, 999999, VIRTUAL_BUFFER);
    expect(mEnd.scrollPx).toBe(mEnd.maxScrollPx);
    expect(mEnd.lastVisible).toBe(419);
    expect(mEnd.thumbLeftPct + mEnd.thumbWidthPct).toBeCloseTo(100, 3);
  });

  it('mounts bounded DOM nodes (<= 30) on 420-scene lanes and reuses card DOM nodes incrementally by index', () => {
    const fx = createLaneFixture({ count: 420, width: 1000, height: 220 }); // stagger=true
    // Initially in panoramic grouped mode
    expect(fx.viewer.getScrollState().virtualMode).toBe(false);
    expect(fx.strip.querySelectorAll('.wo-bundle').length).toBeGreaterThan(0);

    // Jump to scene 200 -> enters singleScale virtual mode
    fx.viewer.jump(200);
    const st1 = fx.viewer.getScrollState();
    expect(st1.virtualMode).toBe(true);
    expect(st1.mountedCount).toBe(fx.strip.children.length);
    expect(fx.strip.children.length).toBeGreaterThanOrEqual(12);
    expect(fx.strip.children.length).toBeLessThanOrEqual(30);
    expect(fx.strip.classList.contains('wo-virtual')).toBe(true);

    // Capture DOM node reference for card index 200 before scrolling by 1.5 cards
    const card200Before = fx.strip.children.find(c => c.dataset.index === '200');
    expect(card200Before).toBeDefined();
    expect(card200Before!.dataset.parity).toBe('odd');
    const transformBefore = card200Before!.style.transform;

    // Continuous drag by 180.5px (non-integer card offset)
    fx.strip.dispatch('pointerdown', { button: 0, pointerId: 1, clientX: 500, clientY: 100 });
    fx.strip.dispatch('pointermove', { button: 0, pointerId: 1, clientX: 319.5, clientY: 100 });
    fx.strip.dispatch('pointerup', { button: 0, pointerId: 1, clientX: 319.5, clientY: 100 });

    const st2 = fx.viewer.getScrollState();
    expect(st2.scrollPx).toBeCloseTo(st1.scrollPx + 180.5, 2);
    expect(fx.strip.children.length).toBeLessThanOrEqual(30);

    // Card 200 MUST be the exact same DOM node instance, smoothly shifted via translate3d
    const card200After = fx.strip.children.find(c => c.dataset.index === '200');
    expect(card200After).toBe(card200Before);
    expect(card200After!.style.transform).not.toBe(transformBefore);
    expect(card200After!.style.transform).toContain('translate3d(');
    // Parity never flips when leading cards unmount
    expect(card200After!.dataset.parity).toBe('odd');
    expect(card200After!.classList.contains('wo-beat-odd')).toBe(true);

    fx.viewer.dispose();
  });

  it('tracks 1:1 floating-point drag, applies rAF inertia on flick, allows short clicks <= 6px, and never hijacks edit drag', () => {
    const fx = createLaneFixture({ count: 360, width: 1000, height: 150 });
    fx.viewer.jump(50);
    const startScroll = fx.viewer.getScrollState().scrollPx;

    // 1. Short press (distance 5px <= 6px) must NOT drag and MUST open card details on click
    const targetCard = fx.strip.children.find(c => c.dataset.index === '50')!;
    fx.strip.dispatch('pointerdown', { button: 0, pointerId: 1, clientX: 400, clientY: 80, target: targetCard });
    fx.strip.dispatch('pointermove', { button: 0, pointerId: 1, clientX: 404, clientY: 83, target: targetCard });
    fx.strip.dispatch('pointerup', { button: 0, pointerId: 1, clientX: 404, clientY: 83, target: targetCard });
    expect(fx.viewer.getScrollState().scrollPx).toBeCloseTo(startScroll, 5);
    fx.strip.dispatch('click', { detail: 1, target: targetCard });
    expect(fx.opened).toHaveLength(1);
    expect(fx.opened[0].id).toBe('ref:50');

    // 2. Drag > 6px tracks 1:1 pixel displacement, suppresses click, and launches inertia on flick
    fx.strip.dispatch('pointerdown', { button: 0, pointerId: 2, clientX: 500, clientY: 80, target: targetCard });
    fakeNow += 16;
    fx.strip.dispatch('pointermove', { button: 0, pointerId: 2, clientX: 420.25, clientY: 80, target: targetCard });
    expect(fx.strip.classList.contains('wo-dragging')).toBe(true);
    expect(fx.viewer.getScrollState().scrollPx).toBeCloseTo(startScroll + 79.75, 2);

    fakeNow += 16;
    fx.strip.dispatch('pointermove', { button: 0, pointerId: 2, clientX: 340.25, clientY: 80, target: targetCard });
    const atRelease = fx.viewer.getScrollState().scrollPx;
    expect(atRelease).toBeCloseTo(startScroll + 159.75, 2);

    fx.strip.dispatch('pointerup', { button: 0, pointerId: 2, clientX: 340.25, clientY: 80, target: targetCard });
    expect(fx.strip.classList.contains('wo-dragging')).toBe(false);

    // Click right after drag MUST be suppressed
    fx.strip.dispatch('click', { detail: 1, target: targetCard });
    expect(fx.opened).toHaveLength(1);

    // Inertia rAF should be running and gliding scrollPx further forward, then decelerate to rest
    expect(fx.viewer.getScrollState().animating).toBe(true);
    flushFrames(5, 16);
    const midGlide = fx.viewer.getScrollState().scrollPx;
    expect(midGlide).toBeGreaterThan(atRelease + 20);
    flushFrames(120, 16);
    expect(fx.viewer.getScrollState().animating).toBe(false);
    expect(fx.viewer.getScrollState().scrollPx).toBeGreaterThan(midGlide);

    fx.viewer.dispose();

    // 3. Edit mode drag on editable .wo-one MUST invoke actions.drag and NEVER shift scrollPx
    const editFx = createLaneFixture({ count: 360, width: 1000, height: 150, editableFn: () => true });
    editFx.viewer.jump(50);
    const editStart = editFx.viewer.getScrollState().scrollPx;
    const editCard = editFx.strip.children.find(c => c.dataset.index === '50')!;
    editFx.strip.dispatch('pointerdown', { button: 0, pointerId: 3, clientX: 400, clientY: 80, target: editCard });
    editFx.strip.dispatch('pointermove', { button: 0, pointerId: 3, clientX: 300, clientY: 80, target: editCard });
    editFx.strip.dispatch('pointerup', { button: 0, pointerId: 3, clientX: 300, clientY: 80, target: editCard });
    expect(editFx.viewer.getScrollState().scrollPx).toBeCloseTo(editStart, 5);
    expect(editFx.dragCalls.length).toBeGreaterThanOrEqual(2);
    expect(editFx.dragCalls[0].stop).toBe(false);
    expect(editFx.dragCalls[editFx.dragCalls.length - 1].stop).toBe(true);

    // 4. Native draggable / reorder-handle element must not be hijacked either
    const handle = new MockElement('span');
    handle.setAttribute('data-reorder-handle', 'true');
    editCard.appendChild(handle);
    editFx.strip.dispatch('pointerdown', { button: 0, pointerId: 4, clientX: 400, clientY: 80, target: handle });
    editFx.strip.dispatch('pointermove', { button: 0, pointerId: 4, clientX: 200, clientY: 80, target: handle });
    editFx.strip.dispatch('pointerup', { button: 0, pointerId: 4, clientX: 200, clientY: 80, target: handle });
    expect(editFx.viewer.getScrollState().scrollPx).toBeCloseTo(editStart, 5);

    editFx.viewer.dispose();
  });

  it('scrolls horizontally on plain vertical wheel (no Shift) and keeps Ctrl+wheel for zooming', () => {
    const fx = createLaneFixture({ count: 400, width: 1000, height: 150 });
    fx.viewer.jump(20);
    const initialPx = fx.viewer.getScrollState().scrollPx;

    // Plain vertical wheel (deltaY = 260, shiftKey = false, ctrlKey = false)
    const wheelEv = fx.space.dispatch('wheel', {
      deltaY: 260,
      deltaX: 0,
      deltaMode: 0,
      shiftKey: false,
      ctrlKey: false,
      metaKey: false,
      clientX: 500,
    });
    expect(wheelEv.defaultPrevented).toBe(true);
    expect(fx.viewer.getScrollState().animating).toBe(true);

    // Flush smooth wheel glide frames
    flushFrames(60, 16);
    expect(fx.viewer.getScrollState().scrollPx).toBeCloseTo(initialPx + 260, 0);
    expect(fx.viewer.getScrollState().animating).toBe(false);

    // Ctrl + wheel zooms OUT back to grouped mode instead of scrolling horizontally
    const ctrlEv = fx.space.dispatch('wheel', {
      deltaY: 120,
      deltaX: 0,
      deltaMode: 0,
      shiftKey: false,
      ctrlKey: true,
      metaKey: false,
      clientX: 500,
    });
    expect(ctrlEv.defaultPrevented).toBe(true);
    expect(fx.viewer.getScrollState().virtualMode).toBe(false);
    expect(fx.strip.querySelectorAll('.wo-bundle').length).toBeGreaterThan(0);

    fx.viewer.dispose();
  });

  it('links bottom .wo-rail prev/next steps, track click, thumb drag, and X–Y / N position readout bidirectionally', () => {
    const fx = createLaneFixture({ count: 420, width: 1000, height: 150, trackWidth: 800 });
    fx.viewer.jump(0);

    expect(fx.prevBtn.disabled).toBe(true);
    expect(fx.nextBtn.disabled).toBe(false);
    expect(fx.railPos.textContent).toMatch(/^1–\d+ \/ 420$/);

    // 1. Click › step button -> smooth scroll forward + rail thumb & counter update
    fx.nextBtn.dispatch('click', { detail: 1 });
    expect(fx.viewer.getScrollState().animating).toBe(true);
    flushFrames(30, 16);
    const afterNext = fx.viewer.getScrollState().scrollPx;
    expect(afterNext).toBeGreaterThan(500);
    expect(fx.prevBtn.disabled).toBe(false);
    expect(fx.railPos.textContent).toMatch(/^\d+–\d+ \/ 420$/);
    expect(parseFloat(fx.railThumb.style.left)).toBeGreaterThan(0);

    // 2. Click ‹ step button -> smooth scroll back to start
    fx.prevBtn.dispatch('click', { detail: 1 });
    flushFrames(30, 16);
    expect(fx.viewer.getScrollState().scrollPx).toBeCloseTo(0, 1);
    expect(fx.prevBtn.disabled).toBe(true);

    // 3. Click on .wo-rail-track around 60% -> smooth glide to ~60% of timeline
    const trackLeft = fx.railTrack.rect.left;
    const trackWidth = fx.railTrack.rect.width;
    fx.railTrack.dispatch('pointerdown', {
      button: 0,
      pointerId: 10,
      clientX: trackLeft + trackWidth * 0.6,
      target: fx.railTrack,
    });
    fx.railTrack.dispatch('pointerup', {
      button: 0,
      pointerId: 10,
      clientX: trackLeft + trackWidth * 0.6,
      target: fx.railTrack,
    });
    flushFrames(30, 16);
    const afterTrackClick = fx.viewer.getScrollState();
    expect(afterTrackClick.scrollPx / afterTrackClick.maxScrollPx).toBeGreaterThan(0.5);
    expect(afterTrackClick.scrollPx / afterTrackClick.maxScrollPx).toBeLessThan(0.7);
    expect(fx.railPos.textContent).toBe(`${afterTrackClick.firstVisible + 1}–${afterTrackClick.lastVisible + 1} / 420`);

    // 4. Drag .wo-rail-thumb smoothly to 85% -> continuous 1:1 realtime scrub with no jump on grab
    const thumbLeftPx = (parseFloat(fx.railThumb.style.left) / 100) * trackWidth;
    const grabX = trackLeft + thumbLeftPx + 4;
    const beforeThumbDrag = fx.viewer.getScrollState().scrollPx;
    fx.railTrack.dispatch('pointerdown', {
      button: 0,
      pointerId: 11,
      clientX: grabX,
      target: fx.railThumb,
    });
    // Grabbing the thumb itself must NOT jump scrollPx before moving
    expect(fx.viewer.getScrollState().scrollPx).toBeCloseTo(beforeThumbDrag, 2);
    expect(fx.rail.classList.contains('wo-rail-dragging')).toBe(true);

    // Drag right by +200px along track
    fx.railTrack.dispatch('pointermove', {
      button: 0,
      pointerId: 11,
      clientX: grabX + 200,
      target: fx.railThumb,
    });
    const duringThumbDrag = fx.viewer.getScrollState();
    expect(duringThumbDrag.scrollPx).toBeGreaterThan(beforeThumbDrag + 15000);
    expect(fx.railPos.textContent).toBe(`${duringThumbDrag.firstVisible + 1}–${duringThumbDrag.lastVisible + 1} / 420`);
    expect(fx.rangeBtn.textContent).toBe(fx.railPos.textContent);

    fx.railTrack.dispatch('pointerup', {
      button: 0,
      pointerId: 11,
      clientX: grabX + 200,
      target: fx.railThumb,
    });
    expect(fx.rail.classList.contains('wo-rail-dragging')).toBe(false);

    fx.viewer.dispose();
  });

  it('respects prefers-reduced-motion with instant jumps and leaves zero leaked rAF or listeners on dispose', () => {
    // Part A: prefers-reduced-motion = true -> zero rAF animations scheduled
    reducedMotion = true;
    const rmFx = createLaneFixture({ count: 380, width: 1000, height: 150 });
    rmFx.viewer.jump(10);
    expect(pendingRafs.size).toBe(0);

    // Jump while already in virtualMode -> instant arrival, no rAF
    rmFx.viewer.jump(240);
    expect(pendingRafs.size).toBe(0);
    expect(rmFx.viewer.getScrollState().animating).toBe(false);
    expect(rmFx.viewer.getScrollState().firstVisible).toBeGreaterThanOrEqual(235);
    expect(rmFx.viewer.getScrollState().lastVisible).toBeLessThanOrEqual(245);

    // Rail › step -> instant arrival, no rAF
    const beforeStep = rmFx.viewer.getScrollState().scrollPx;
    rmFx.nextBtn.dispatch('click', { detail: 1 });
    expect(pendingRafs.size).toBe(0);
    expect(rmFx.viewer.getScrollState().scrollPx).toBeGreaterThan(beforeStep);

    // Plain wheel -> instant arrival, no rAF
    const beforeWheel = rmFx.viewer.getScrollState().scrollPx;
    rmFx.space.dispatch('wheel', { deltaY: 180, deltaX: 0, deltaMode: 0, shiftKey: false, ctrlKey: false, metaKey: false });
    expect(pendingRafs.size).toBe(0);
    expect(rmFx.viewer.getScrollState().scrollPx).toBeCloseTo(beforeWheel + 180, 1);
    rmFx.viewer.dispose();

    // Part B: motion enabled -> cancel pending rAF & remove all listeners on dispose
    reducedMotion = false;
    const fx = createLaneFixture({ count: 380, width: 1000, height: 150 });
    expect(fx.space.listenerCount('wheel')).toBe(1);
    fx.viewer.jump(10);
    fx.viewer.jump(280); // triggers smooth tween rAF
    expect(pendingRafs.size).toBe(1);
    expect(fx.viewer.getScrollState().animating).toBe(true);

    fx.viewer.dispose();

    // Zero pending rAF callbacks and zero wheel listeners remain
    expect(pendingRafs.size).toBe(0);
    expect(fx.viewer.getScrollState().animating).toBe(false);
    expect(fx.space.listenerCount('wheel')).toBe(0);
    expect(fx.strip.onpointerdown).toBeNull();
    expect(fx.strip.onclick).toBeNull();
    expect(fx.railTrack.onpointerdown).toBeNull();
    expect(fx.prevBtn.onclick).toBeNull();
    expect(fx.nextBtn.onclick).toBeNull();
  });
});
