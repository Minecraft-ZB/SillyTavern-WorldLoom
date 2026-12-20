import type { OverviewLane, OverviewNode } from './overview-model';
import {
  VIRTUAL_BUFFER,
  boundedSpan,
  computeCardStride,
  computeCardWidth,
  computeVirtualEdgePad,
  computeVirtualMetrics,
  groupSpans,
  spanSize,
  zoomSpan,
  type Span,
} from './overview-window';

export const safe = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!));
const within = (s: Span, index: number) => index >= s.lo && index < s.hi;
export const keySpot = (n: OverviewNode) => n.phase === 'next' || n.now;
export type Segment = { node: OverviewNode; x: number; index: number; ids: string[] };

export interface LaneActions {
  active: () => string | undefined;
  open: (node: OverviewNode) => void;
  edges: () => void;
  drag: (node: OverviewNode, dx: number, dy: number, stop: boolean) => boolean;
  editable: (node: OverviewNode) => boolean;
}

export interface LaneScrollState {
  virtualMode: boolean;
  scrollPx: number;
  maxScrollPx: number;
  totalWidth: number;
  cardStride: number;
  edgePad: number;
  firstVisible: number;
  lastVisible: number;
  mountedCount: number;
  animating: boolean;
}

const labels = { next: '下一幕', done: '已推进', before: '起点前', pending: '待推进' };
const DRAG_THRESHOLD = 6;
const MIN_INERTIA_VELOCITY = 0.15; // px/ms
const MAX_INERTIA_VELOCITY = 6; // px/ms
const INERTIA_TAU_MS = 190;
const WHEEL_TAU_MS = 65;
const TWEEN_DURATION_MS = 240;

const nowMs = () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());

function prefersReducedMotion(): boolean {
  try {
    const host = (typeof window !== 'undefined' ? window : globalThis) as {
      matchMedia?: (query: string) => { matches: boolean };
    };
    return !!host.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  } catch {
    return false;
  }
}

// Only reuse printed dates. Ranks and inferred dates are never calendar ticks.
function groupDates(first: OverviewNode, last: OverviewNode) {
  const stamp = /^(\d+)-(\d+)-(\d+)(?:\s+(\d+:\d+))?/;
  const a = first.caption.match(stamp), b = last.caption.match(stamp);
  if (!a || !b) return '';
  const day = (m: RegExpMatchArray) => (a[1] === b[1] ? '' : m[1] + '/') + Number(m[2]) + '/' + Number(m[3]);
  if (day(a) !== day(b)) return day(a) + ' → ' + day(b);
  return day(a) + (a[4] ? ' ' + a[4] + (b[4] && b[4] !== a[4] ? '–' + b[4] : '') : '');
}

/** Only render groups or visible virtual cards intersecting the viewport.
 * The bottom navigation rail always represents every match in the lane. */
export function timelineLane(el: HTMLElement, lane: OverviewLane, actions: LaneActions) {
  const ns = lane.nodes, count = ns.length, here = ns.findIndex(keySpot);
  let view: Span = { lo: 0, hi: count }, ranges: Span[] = [], slots = 2, active = -1;
  let holdClick = false, stagger = false, disposed = false;

  // Continuous pixel virtual scroll state (active in singleScale when count > slots)
  let virtualMode = false;
  let scrollPx = 0;
  let maxScrollPx = 0;
  let totalWidth = 0;
  let cardStride = 220;
  let cardWidth = computeCardWidth(cardStride, false);
  let edgePad = computeVirtualEdgePad(cardWidth, cardStride);
  let firstVisible = 0;
  let lastVisible = Math.max(-1, count - 1);
  let lastWidth = 0;
  let lastThumbWidthPct = 100;
  let lastThumbLeftPct = 0;
  const mountedCards = new Map<number, HTMLButtonElement>();

  // Animation state (tween / inertia / smooth wheel)
  let animRaf = 0;
  let animKind: 'none' | 'tween' | 'inertia' | 'wheel' = 'none';
  let tweenTargetPx = 0;
  let wheelTargetPx = 0;

  const area = el.querySelector<HTMLElement>('.wo-space')!;
  const strip = el.querySelector<HTMLElement>('.wo-path')!;
  const rail = el.querySelector<HTMLElement>('.wo-rail')!;
  const railTrack = rail.querySelector<HTMLElement>('.wo-rail-track') ?? rail;
  const railThumb = rail.querySelector<HTMLElement>('.wo-rail-thumb');
  const railPrev = rail.querySelector<HTMLButtonElement>('[data-rail-step="prev"]');
  const railNext = rail.querySelector<HTMLButtonElement>('[data-rail-step="next"]');
  const railPos = rail.querySelector<HTMLElement>('.wo-rail-pos');
  const pos = el.querySelector<HTMLElement>('.wo-range')!;
  const points = new Map<number, PointerEvent>();
  const section = el.closest<HTMLElement>('.wo-scroll');

  const mid = (s: Span) => Math.floor((s.lo + s.hi - 1) / 2);
  const center = () => (within(view, active) ? active : within(view, here) ? here : mid(view));
  const padPct = () => {
    const w = area.clientWidth || lastWidth;
    return w > 0 ? Math.min(20, (10 / w) * 100) : 0;
  };
  const step = () => (100 - 2 * padPct()) / Math.max(1, ranges.length + (stagger ? 0.8 : 0));
  const pin = (i: number) => padPct() + (i + (stagger ? 0.9 : 0.5)) * step();
  const attr = (cmd: string) => el.querySelector<HTMLButtonElement>('[data-line="' + cmd + '"]');
  const clampScroll = (px: number) => Math.max(0, Math.min(maxScrollPx, Number.isFinite(px) ? px : 0));

  function syncLayoutMetrics(width: number) {
    stagger = strip.clientHeight >= 184;
    cardStride = computeCardStride(width, stagger);
    cardWidth = computeCardWidth(cardStride, stagger);
    edgePad = computeVirtualEdgePad(cardWidth, cardStride);
    slots = Math.max(2, Math.floor(width / cardStride));
  }

  function cancelAnim() {
    if (animRaf) {
      cancelAnimationFrame(animRaf);
      animRaf = 0;
    }
    animKind = 'none';
  }

  function updateRailUI(
    loPct: number,
    spanPct: number,
    thumbLeftPct: number,
    thumbWidthPct: number,
    railText: string,
    headerSummary: string,
    atStart: boolean,
    atEnd: boolean,
  ) {
    lastThumbLeftPct = thumbLeftPct;
    lastThumbWidthPct = thumbWidthPct;
    pos.textContent = headerSummary;
    if (railPos) railPos.textContent = railText;
    const aria = `${lane.title}，${headerSummary}，拖动滑块、点击轨道或左右键移动`;
    rail.setAttribute('aria-label', aria);
    if (railTrack !== rail) {
      railTrack.setAttribute('aria-label', aria);
      railTrack.setAttribute('aria-valuemin', '1');
      railTrack.setAttribute('aria-valuemax', String(Math.max(1, count)));
      railTrack.setAttribute('aria-valuenow', String(Math.min(count, Math.max(1, (virtualMode ? firstVisible : view.lo) + 1))));
      railTrack.setAttribute('aria-valuetext', railText);
    }
    const loStr = loPct.toFixed(4) + '%';
    const spanStr = spanPct.toFixed(4) + '%';
    const leftStr = thumbLeftPct.toFixed(4) + '%';
    const widthStr = thumbWidthPct.toFixed(4) + '%';
    rail.style.setProperty('--lo', loStr);
    rail.style.setProperty('--span', spanStr);
    rail.style.setProperty('--thumb-left', leftStr);
    rail.style.setProperty('--thumb-width', widthStr);
    if (railTrack !== rail) {
      railTrack.style.setProperty('--lo', loStr);
      railTrack.style.setProperty('--span', spanStr);
      railTrack.style.setProperty('--thumb-left', leftStr);
      railTrack.style.setProperty('--thumb-width', widthStr);
    }
    if (railThumb) {
      railThumb.style.left = leftStr;
      railThumb.style.width = widthStr;
    }
    if (here >= 0 && count > 0) {
      const herePct =
        virtualMode && totalWidth > 0
          ? ((edgePad + (here + 0.5) * cardStride) / totalWidth) * 100
          : ((here + 0.5) * 100) / count;
      const hereStr = Math.max(0, Math.min(100, herePct)).toFixed(4) + '%';
      rail.style.setProperty('--here', hereStr);
      if (railTrack !== rail) railTrack.style.setProperty('--here', hereStr);
    }
    if (railPrev) railPrev.disabled = atStart;
    if (railNext) railNext.disabled = atEnd;
  }

  function createVirtualCard(index: number): HTMLButtonElement {
    const n = ns[index];
    const pinned = index === here;
    const selected = index === active;
    const caption = n.rank ? '第 ' + n.rank + ' 幕' : n.caption;
    const state = n.phase ? labels[n.phase] : n.now ? '现在' : '';
    const title = n.title || '未命名事件';
    const detail = n.summary;
    const label = [caption, state, title, detail].filter(Boolean).join(' · ');
    const parity = index % 2 === 0 ? 'odd' : 'even';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.part = String(index);
    btn.dataset.index = String(index);
    btn.dataset.parity = parity;
    btn.className = `wo-beat wo-one wo-virtual-card wo-beat-${parity}${pinned ? ' wo-current' : ''}`;
    btn.setAttribute('aria-pressed', String(selected));
    btn.setAttribute('aria-label', label.slice(0, 210));
    btn.title = label.slice(0, 260);
    btn.innerHTML = `<i aria-hidden="true"></i><span class="wo-text">
      <small>${safe(caption)}${state ? ' · ' + state : ''}</small>
      <b>${safe(title)}</b><em>${safe(detail.slice(0, 150))}</em></span>`;
    return btn;
  }

  function positionVirtualCard(btn: HTMLButtonElement, index: number) {
    const centerX = edgePad + (index + 0.5) * cardStride - scrollPx;
    const xStr = centerX.toFixed(2) + 'px';
    btn.style.left = '0px';
    btn.style.setProperty('--x', xStr);
    btn.style.setProperty('--step', cardStride + 'px');
    btn.style.setProperty('--card-w', cardWidth + 'px');
    btn.style.transform = `translate3d(${xStr}, -50%, 0) translateX(-50%)`;
    const isSelected = index === active;
    if (btn.getAttribute('aria-pressed') !== String(isSelected)) {
      btn.setAttribute('aria-pressed', String(isSelected));
    }
  }

  function renderVirtualFrame() {
    const width = area.clientWidth || lastWidth;
    if (!width || !count) return;
    lastWidth = width;
    active = ns.findIndex(n => n.id === actions.active());

    const m = computeVirtualMetrics(count, width, cardStride, scrollPx, VIRTUAL_BUFFER, edgePad);
    totalWidth = m.totalWidth;
    maxScrollPx = m.maxScrollPx;
    scrollPx = m.scrollPx;
    edgePad = m.edgePad;
    firstVisible = m.firstVisible;
    lastVisible = m.lastVisible;
    view = { lo: firstVisible, hi: lastVisible + 1 };

    strip.classList.add('wo-virtual');
    strip.style.setProperty('--total-w', totalWidth + 'px');
    strip.style.setProperty('--scroll-px', scrollPx.toFixed(2) + 'px');
    strip.style.setProperty('--edge-pad', edgePad + 'px');

    // 1. Remove cards that left the buffered window
    for (const [idx, node] of mountedCards) {
      if (idx < m.mountLo || idx >= m.mountHi) {
        node.remove();
        mountedCards.delete(idx);
      }
    }
    // 2. Incrementally mount only new cards, preserving DOM order & existing node identity
    let nextExisting: HTMLButtonElement | null = null;
    for (let i = m.mountHi - 1; i >= m.mountLo; i--) {
      let btn = mountedCards.get(i);
      if (!btn) {
        btn = createVirtualCard(i);
        mountedCards.set(i, btn);
        if (nextExisting) strip.insertBefore(btn, nextExisting);
        else strip.appendChild(btn);
      }
      positionVirtualCard(btn, i);
      nextExisting = btn;
    }

    const railText = `${firstVisible + 1}–${lastVisible + 1} / ${count}`;
    const loPct = totalWidth > 0 ? (scrollPx / totalWidth) * 100 : 0;
    const spanPct = m.visibleRatio * 100;
    updateRailUI(
      loPct,
      spanPct,
      m.thumbLeftPct,
      m.thumbWidthPct,
      railText,
      railText,
      scrollPx <= 0.5,
      scrollPx >= maxScrollPx - 0.5,
    );

    const outBtn = attr('out');
    const inBtn = attr('in');
    if (outBtn) outBtn.disabled = false;
    if (inBtn) inBtn.disabled = true;

    actions.edges();
  }

  function setScrollPx(nextPx: number) {
    if (disposed || !virtualMode) return;
    scrollPx = clampScroll(nextPx);
    renderVirtualFrame();
  }

  function enterVirtualMode(initialPx: number) {
    if (!virtualMode) {
      virtualMode = true;
      ranges = [];
      mountedCards.clear();
      strip.replaceChildren();
      strip.classList.add('wo-virtual');
    }
    const width = area.clientWidth || lastWidth;
    if (width > 0) {
      totalWidth = count * cardStride + edgePad * 2;
      maxScrollPx = Math.max(0, totalWidth - width);
    }
    scrollPx = clampScroll(initialPx);
    renderVirtualFrame();
  }

  function exitVirtualMode() {
    if (!virtualMode) return;
    cancelAnim();
    virtualMode = false;
    mountedCards.clear();
    strip.classList.remove('wo-virtual', 'wo-dragging');
    area.classList.remove('wo-dragging');
  }

  function animateScrollTo(targetPx: number, durationMs = TWEEN_DURATION_MS) {
    if (disposed || !virtualMode) return;
    const target = clampScroll(targetPx);
    cancelAnim();
    if (prefersReducedMotion() || durationMs <= 0 || Math.abs(target - scrollPx) < 0.5) {
      setScrollPx(target);
      return;
    }
    const startPx = scrollPx;
    const startTime = nowMs();
    tweenTargetPx = target;
    animKind = 'tween';
    const tick = (ts: number) => {
      if (disposed || animKind !== 'tween') return;
      const elapsed = Math.max(0, (Number.isFinite(ts) ? ts : nowMs()) - startTime);
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      scrollPx = clampScroll(startPx + (target - startPx) * eased);
      renderVirtualFrame();
      if (t >= 1 || Math.abs(target - scrollPx) < 0.5) {
        animRaf = 0;
        animKind = 'none';
        if (scrollPx !== target) {
          scrollPx = target;
          renderVirtualFrame();
        }
        return;
      }
      animRaf = requestAnimationFrame(tick);
    };
    animRaf = requestAnimationFrame(tick);
  }

  function startInertia(initialVelocity: number) {
    if (disposed || !virtualMode || prefersReducedMotion()) return;
    cancelAnim();
    let velocity = Math.max(-MAX_INERTIA_VELOCITY, Math.min(MAX_INERTIA_VELOCITY, initialVelocity));
    if (Math.abs(velocity) < MIN_INERTIA_VELOCITY) return;
    animKind = 'inertia';
    let lastTs = nowMs();
    const tick = (ts: number) => {
      if (disposed || animKind !== 'inertia') return;
      const now = Number.isFinite(ts) ? ts : nowMs();
      const dt = now > lastTs ? Math.min(48, now - lastTs) : 16;
      lastTs = now;
      const next = scrollPx + velocity * dt;
      const clamped = clampScroll(next);
      scrollPx = clamped;
      renderVirtualFrame();
      velocity *= Math.exp(-dt / INERTIA_TAU_MS);
      if (Math.abs(velocity) < 0.02 || Math.abs(clamped - next) > 0.01) {
        animRaf = 0;
        animKind = 'none';
        return;
      }
      animRaf = requestAnimationFrame(tick);
    };
    animRaf = requestAnimationFrame(tick);
  }

  function wheelScrollBy(deltaPx: number) {
    if (disposed || !virtualMode || maxScrollPx <= 0) return;
    if (prefersReducedMotion()) {
      cancelAnim();
      setScrollPx(scrollPx + deltaPx);
      return;
    }
    const baseTarget = animKind === 'wheel' ? wheelTargetPx : scrollPx;
    wheelTargetPx = clampScroll(baseTarget + deltaPx);
    if (Math.abs(wheelTargetPx - scrollPx) < 0.5) return;
    if (animKind === 'wheel' && animRaf) return;
    cancelAnim();
    animKind = 'wheel';
    let lastTs = nowMs();
    const tick = (ts: number) => {
      if (disposed || animKind !== 'wheel') return;
      const now = Number.isFinite(ts) ? ts : nowMs();
      const dt = now > lastTs ? Math.min(48, now - lastTs) : 16;
      lastTs = now;
      const diff = wheelTargetPx - scrollPx;
      if (Math.abs(diff) < 0.5) {
        scrollPx = wheelTargetPx;
        animRaf = 0;
        animKind = 'none';
        renderVirtualFrame();
        return;
      }
      const alpha = 1 - Math.exp(-dt / WHEEL_TAU_MS);
      scrollPx = clampScroll(scrollPx + diff * alpha);
      renderVirtualFrame();
      animRaf = requestAnimationFrame(tick);
    };
    animRaf = requestAnimationFrame(tick);
  }

  function draw() {
    if (disposed) return;
    const width = area.clientWidth;
    if (!width || !count) return;
    const prevWidth = lastWidth || width;
    const prevStride = cardStride;
    const prevEdgePad = edgePad;
    syncLayoutMetrics(width);
    area.classList.toggle('wo-stagger', stagger);
    active = ns.findIndex(n => n.id === actions.active());

    const shouldVirtual = count > slots && (virtualMode || spanSize(view) <= slots);
    if (shouldVirtual) {
      totalWidth = count * cardStride + edgePad * 2;
      maxScrollPx = Math.max(0, totalWidth - width);
      if (virtualMode) {
        if ((prevStride !== cardStride || prevEdgePad !== edgePad || prevWidth !== width) && prevStride > 0) {
          const anchorIdx = (scrollPx + prevWidth / 2 - prevEdgePad) / prevStride;
          scrollPx = clampScroll(anchorIdx * cardStride + edgePad - width / 2);
        } else {
          scrollPx = clampScroll(scrollPx);
        }
        renderVirtualFrame();
      } else {
        enterVirtualMode(view.lo === 0 ? 0 : edgePad + view.lo * cardStride);
      }
      return;
    }

    // Grouped / panoramic scale (or short lanes with count <= slots)
    exitVirtualMode();
    lastWidth = width;
    if (spanSize(view) < slots) view = boundedSpan(count, mid(view) - Math.floor(slots / 2), slots);
    ranges = groupSpans(ns, view, slots);
    const isFull = spanSize(view) === count;
    const summary = isFull ? '全部 ' + count + ' 项' : (view.lo + 1) + '–' + view.hi + ' / ' + count;
    const railText = isFull ? `1–${count} / ${count}` : summary;
    const visibleRatio = count > 0 ? spanSize(view) / count : 1;
    const thumbWidthPct = Math.min(100, Math.max(4, visibleRatio * 100));
    const maxLo = Math.max(0, count - spanSize(view));
    const scrollRatio = maxLo > 0 ? view.lo / maxLo : 0;
    const thumbLeftPct = scrollRatio * (100 - thumbWidthPct);
    updateRailUI(
      (100 * view.lo) / count,
      (100 * spanSize(view)) / count,
      thumbLeftPct,
      thumbWidthPct,
      railText,
      summary,
      view.lo <= 0,
      view.hi >= count,
    );
    const outBtn = attr('out');
    const inBtn = attr('in');
    if (outBtn) outBtn.disabled = isFull;
    if (inBtn) inBtn.disabled = spanSize(view) <= slots;

    strip.innerHTML = ranges.map((r, i) => {
      const single = spanSize(r) === 1;
      const anchor = within(r, active) ? active : within(r, here) ? here : r.lo;
      const first = ns[r.lo], last = ns[r.hi - 1], n = ns[anchor];
      const chapter = first.chapter && first.chapter === last.chapter ? first.chapter : '';
      const rank = first.rank && last.rank && last.rank - first.rank + 1 === spanSize(r);
      const selected = within(r, active), pinned = within(r, here);
      const dates = lane.side === 'current' || lane.id === 'fixed' ? groupDates(first, last) : '';
      const caption = single
        ? (n.rank ? '第 ' + n.rank + ' 幕' : n.caption)
        : (rank ? '第 ' + first.rank + '–' + last.rank + ' 幕' : dates || (r.lo + 1) + '–' + r.hi + ' · ' + spanSize(r) + ' 项');
      const state = n.phase ? labels[n.phase] : n.now ? '现在' : '';
      const title =
        !single && !pinned && !selected && chapter && chapter !== lane.title && !/ · #|^\d+-\d+-\d+/.test(chapter)
          ? chapter
          : n.title;
      const detail = single ? n.summary : (title === first.title ? '到 ' + last.title : first.title + ' → ' + last.title);
      const label = [caption, !single && dates ? spanSize(r) + ' 项' : '', state, title, detail].filter(Boolean).join(' · ');
      const parity = i % 2 === 0 ? 'odd' : 'even';
      return `<button type="button" data-part="${i}" data-parity="${parity}" class="wo-beat wo-beat-${parity} ${single ? 'wo-one' : 'wo-bundle'} ${pinned ? 'wo-current' : ''}"
        style="--place:${pin(i)}%;--step:${step()}%" aria-pressed="${selected}"
        aria-label="${safe(label.slice(0, 210))}" title="${safe(label.slice(0, 260))}">
        <i aria-hidden="true"></i><span class="wo-text">
        <small>${safe(caption)}${(single || pinned) && state ? ' · ' + state : ''}</small>
        <b>${safe(title || '未命名事件')}</b><em>${safe(detail.slice(0, 150))}</em></span>
        ${single ? '' : '<span class="wo-more" aria-hidden="true">＋</span>'}</button>`;
    }).join('');
    actions.edges();
  }

  function range(span: Span) {
    cancelAnim();
    const next = boundedSpan(count, span.lo, spanSize(span));
    view = next;
    const width = area.clientWidth || lastWidth;
    if (width > 0) {
      syncLayoutMetrics(width);
      area.classList.toggle('wo-stagger', stagger);
      if (count > slots && spanSize(next) <= slots) {
        enterVirtualMode(next.lo === 0 ? 0 : edgePad + next.lo * cardStride);
        return;
      }
    }
    exitVirtualMode();
    draw();
  }

  function jump(i: number, opts?: { animate?: boolean }) {
    if (i < 0 || i >= count) return;
    const width = area.clientWidth || lastWidth;
    if (width > 0) {
      syncLayoutMetrics(width);
      area.classList.toggle('wo-stagger', stagger);
      if (count > slots) {
        totalWidth = count * cardStride + edgePad * 2;
        maxScrollPx = Math.max(0, totalWidth - width);
        const targetPx = clampScroll(edgePad + (i + 0.5) * cardStride - width / 2);
        if (virtualMode && opts?.animate !== false) {
          animateScrollTo(targetPx);
        } else {
          cancelAnim();
          enterVirtualMode(targetPx);
        }
        return;
      }
    }
    range(boundedSpan(count, i - Math.floor(slots / 2), slots));
  }

  function pan(delta: number) {
    if (virtualMode) {
      const originPx = animKind === 'tween' ? tweenTargetPx : scrollPx;
      animateScrollTo(originPx + delta * cardStride);
      return;
    }
    range(boundedSpan(count, view.lo + delta, spanSize(view)));
  }

  function zoom(scale: number, pivot?: number) {
    const width = area.clientWidth || lastWidth;
    const k =
      pivot ??
      (virtualMode && width > 0
        ? (edgePad + (center() + 0.5) * cardStride - scrollPx) / width
        : (center() + 0.5 - view.lo) / Math.max(1, spanSize(view)));
    if (virtualMode) {
      if (scale <= 1) return; // Already at single-scene scale
      const clampedK = Math.max(0, Math.min(1, k));
      const anchorPx = clampedK * width;
      const prevEdgePad = edgePad;
      const prevCardStride = cardStride;
      const anchorCard =
        width > 0 && prevCardStride > 0
          ? (scrollPx + anchorPx - prevEdgePad) / prevCardStride
          : view.lo + clampedK * spanSize(view);
      const nextWidth = Math.max(slots, Math.round(slots * scale));
      if (nextWidth <= slots) return;
      exitVirtualMode();
      range(boundedSpan(count, anchorCard - clampedK * nextWidth, nextWidth));
      return;
    }
    const next = zoomSpan(count, view, slots, scale, k);
    if (count > slots && spanSize(next) <= slots) {
      if (width > 0) {
        syncLayoutMetrics(width);
        area.classList.toggle('wo-stagger', stagger);
        const clampedK = Math.max(0, Math.min(1, k));
        const anchorPx = clampedK * width;
        const anchorCard = view.lo + clampedK * spanSize(view);
        totalWidth = count * cardStride + edgePad * 2;
        maxScrollPx = Math.max(0, totalWidth - width);
        const rawPx = edgePad + anchorCard * cardStride - anchorPx;
        const initialPx =
          next.lo === 0 && clampedK === 0
            ? 0
            : next.hi === count && clampedK === 1
              ? maxScrollPx
              : clampScroll(rawPx);
        enterVirtualMode(initialPx);
        return;
      }
    }
    range(next);
  }

  function getNode(i: number): OverviewNode | undefined {
    if (virtualMode) return ns[i];
    return ranges[i] && ns[ranges[i].lo];
  }

  function pick(i: number) {
    if (virtualMode) {
      const node = ns[i];
      if (node) actions.open(node);
      return;
    }
    const s = ranges[i];
    if (!s) return;
    if (spanSize(s) > 1) {
      range(s);
      return;
    }
    actions.open(ns[s.lo]);
  }

  function stepRail(dir: -1 | 1) {
    if (!count) return;
    if (virtualMode) {
      const width = area.clientWidth || lastWidth || cardStride * 2;
      const stepPx = Math.max(cardStride, Math.round(width * 0.75));
      const basePx = animKind === 'tween' ? tweenTargetPx : animKind === 'wheel' ? wheelTargetPx : scrollPx;
      animateScrollTo(basePx + dir * stepPx);
      return;
    }
    if (spanSize(view) < count) {
      pan(dir * Math.max(1, Math.round(spanSize(view) * 0.5)));
    }
  }

  function navigate(e: KeyboardEvent) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) return;
    e.preventDefault();
    if (e.key === 'Home' || e.key === 'End') {
      if (virtualMode) animateScrollTo(e.key === 'Home' ? 0 : maxScrollPx);
      else jump(e.key === 'Home' ? 0 : count - 1);
    } else if (e.key === 'PageUp' || e.key === 'PageDown') {
      stepRail(e.key === 'PageDown' ? 1 : -1);
    } else if (virtualMode) {
      const stepCards = Math.max(1, Math.round(Math.max(1, lastVisible - firstVisible + 1) / 3));
      const basePx = animKind === 'tween' ? tweenTargetPx : scrollPx;
      animateScrollTo(basePx + (e.key === 'ArrowRight' ? 1 : -1) * stepCards * cardStride);
    } else {
      pan((e.key === 'ArrowRight' ? 1 : -1) * Math.max(1, Math.round(spanSize(view) / 3)));
    }
    if (!rail.contains(e.target as Node)) strip.querySelector('button')?.focus({ preventScroll: true });
  }

  const inBtnEl = attr('in');
  const outBtnEl = attr('out');
  const onZoomIn = () => zoom(0.25);
  const onZoomOut = () => zoom(4);
  const onResetRange = () => range({ lo: 0, hi: count });
  const onRailPrev = () => stepRail(-1);
  const onRailNext = () => stepRail(1);

  if (inBtnEl) inBtnEl.onclick = onZoomIn;
  if (outBtnEl) outBtnEl.onclick = onZoomOut;
  pos.onclick = onResetRange;
  if (railPrev) railPrev.onclick = onRailPrev;
  if (railNext) railNext.onclick = onRailNext;

  strip.onkeydown = navigate;
  railTrack.onkeydown = navigate;

  strip.onclick = e => {
    if (holdClick) {
      const suppress = e.detail !== 0;
      holdClick = false;
      if (suppress) return;
    }
    const btn = (e.target as Element)?.closest?.<HTMLElement>('[data-part]');
    if (btn) pick(Number(btn.dataset.part));
  };

  // Bottom navigation rail click + continuous thumb drag
  const capture = (target: Element, id: number) => {
    try {
      target.setPointerCapture(id);
    } catch {
      /* pointer ended */
    }
  };

  let railPointerId: number | null = null;
  let railGrabOffset = 0;

  const railRatioFromX = (clientX: number, grabOffset: number) => {
    const rect = railTrack.getBoundingClientRect();
    if (!rect.width) return 0;
    const thumbW = Math.max(8, (lastThumbWidthPct / 100) * rect.width);
    const usable = Math.max(1, rect.width - thumbW);
    return Math.max(0, Math.min(1, (clientX - rect.left - grabOffset) / usable));
  };

  const applyRailRatio = (ratio: number, animate: boolean) => {
    if (!count) return;
    const width = area.clientWidth || lastWidth;
    if (virtualMode) {
      if (width > 0) {
        const m = computeVirtualMetrics(count, width, cardStride, scrollPx, VIRTUAL_BUFFER, edgePad);
        totalWidth = m.totalWidth;
        maxScrollPx = m.maxScrollPx;
      }
      const targetPx = ratio * maxScrollPx;
      if (animate) animateScrollTo(targetPx);
      else setScrollPx(targetPx);
      return;
    }
    if (spanSize(view) === count && count > slots && width > 0) {
      syncLayoutMetrics(width);
      area.classList.toggle('wo-stagger', stagger);
      const m = computeVirtualMetrics(count, width, cardStride, 0, VIRTUAL_BUFFER, edgePad);
      totalWidth = m.totalWidth;
      maxScrollPx = m.maxScrollPx;
      enterVirtualMode(ratio * maxScrollPx);
      return;
    }
    const w = spanSize(view) === count ? slots : spanSize(view);
    const maxLo = Math.max(0, count - w);
    range(boundedSpan(count, ratio * maxLo, w));
  };

  const onRailPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 || !count) return;
    cancelAnim();
    capture(railTrack, e.pointerId);
    railPointerId = e.pointerId;
    rail.classList.add('wo-rail-dragging');
    const rect = railTrack.getBoundingClientRect();
    const thumbW = Math.max(8, (lastThumbWidthPct / 100) * rect.width);
    const onThumb = !!(railThumb && (e.target === railThumb || railThumb.contains(e.target as Node)));
    if (onThumb) {
      const currentLeft = (lastThumbLeftPct / 100) * rect.width;
      railGrabOffset = e.clientX - (rect.left + currentLeft);
      return;
    }
    railGrabOffset = thumbW / 2;
    const ratio = railRatioFromX(e.clientX, railGrabOffset);
    applyRailRatio(ratio, virtualMode);
  };

  const onRailPointerMove = (e: PointerEvent) => {
    if (railPointerId !== e.pointerId) return;
    cancelAnim();
    const ratio = railRatioFromX(e.clientX, railGrabOffset);
    applyRailRatio(ratio, false);
  };

  const endRailDrag = (e: PointerEvent) => {
    if (railPointerId !== e.pointerId) return;
    railPointerId = null;
    rail.classList.remove('wo-rail-dragging');
  };

  railTrack.onpointerdown = onRailPointerDown;
  railTrack.onpointermove = onRailPointerMove;
  railTrack.onpointerup = endRailDrag;
  railTrack.onpointercancel = endRailDrag;
  railTrack.onlostpointercapture = e => {
    if (e.target === railTrack) endRailDrag(e);
  };
  railTrack.onclick = e => {
    if (!e.detail) jump(center());
  };

  // Wheel: Ctrl/Meta = zoom, otherwise horizontal scroll directly in singleScale (no Shift needed!)
  const onWheel = (e: WheelEvent) => {
    if (disposed || !count) return;
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const rect = area.getBoundingClientRect();
      const pivot = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;
      zoom(e.deltaY > 0 ? 1.6 : 0.625, pivot);
      return;
    }
    const raw = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : (e.deltaY || e.deltaX);
    if (!raw) return;
    if (virtualMode) {
      if (maxScrollPx <= 0) return;
      const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? Math.max(1, area.clientWidth) : 1;
      e.preventDefault();
      wheelScrollBy(raw * unit);
      return;
    }
    const singleTrack = !section || section.querySelectorAll('.wo-lane').length <= 1;
    if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || (singleTrack && spanSize(view) < count)) {
      e.preventDefault();
      pan(Math.sign(raw) * Math.max(1, Math.round(spanSize(view) / 6)));
    }
  };
  area.addEventListener?.('wheel', onWheel, { passive: false });

  // Strip drag (1:1 pixel tracking + inertia in singleScale, edit-reorder & pinch preserved)
  let origin: { x: number; y: number } | undefined;
  let dragStartScrollPx = 0;
  let base = view;
  let distance = 0;
  let scrollTopStart = 0;
  let dragNode: OverviewNode | undefined;
  const velocitySamples: Array<{ x: number; t: number }> = [];

  const pinch = () => {
    const [a, b] = points.values();
    return Math.max(10, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY));
  };

  const recordSample = (x: number) => {
    const t = nowMs();
    velocitySamples.push({ x, t });
    const cutoff = t - 100;
    while (velocitySamples.length > 2 && velocitySamples[0].t < cutoff) velocitySamples.shift();
  };

  strip.onpointerdown = e => {
    if (e.button !== 0 || points.size >= 2) return;
    const rawTarget = e.target as Element | null;
    if (rawTarget?.closest?.('[draggable="true"], [data-reorder-handle]')) return;

    cancelAnim();
    points.set(e.pointerId, e);
    base = view;
    if (points.size === 2) {
      if (dragNode) actions.drag(dragNode, NaN, NaN, true);
      holdClick = true;
      dragNode = undefined;
      distance = pinch();
      for (const id of points.keys()) capture(strip, id);
      return;
    }
    holdClick = false;
    origin = { x: e.clientX, y: e.clientY };
    dragStartScrollPx = scrollPx;
    scrollTopStart = section ? section.scrollTop : 0;
    velocitySamples.length = 0;
    recordSample(e.clientX);

    const card = rawTarget?.closest?.<HTMLElement>('.wo-one');
    const node = card ? getNode(Number(card.dataset.part)) : undefined;
    dragNode = node && actions.editable(node) ? node : undefined;
  };

  strip.onpointermove = e => {
    if (!points.has(e.pointerId) || !origin) return;
    points.set(e.pointerId, e);
    if (points.size === 2) {
      const [a, b] = points.values();
      const rect = area.getBoundingClientRect();
      const pivot = rect.width > 0 ? ((a.clientX + b.clientX) / 2 - rect.left) / rect.width : 0.5;
      range(zoomSpan(count, base, slots, distance / pinch(), pivot));
      return;
    }
    const dx = e.clientX - origin.x;
    const dy = e.clientY - origin.y;
    if (!holdClick && Math.hypot(dx, dy) <= DRAG_THRESHOLD) return;
    holdClick = true;
    if (!strip.hasPointerCapture?.(e.pointerId)) capture(strip, e.pointerId);
    if (dragNode) {
      actions.drag(dragNode, e.clientX, e.clientY, false);
      return;
    }
    strip.classList.add('wo-dragging');
    area.classList.add('wo-dragging');
    if (virtualMode) {
      recordSample(e.clientX);
      if (section && Math.abs(dy) > Math.abs(dx) * 1.2) {
        section.scrollTop = scrollTopStart - dy;
      }
      setScrollPx(dragStartScrollPx - dx);
      return;
    }
    if (section) section.scrollTop = scrollTopStart - dy;
    const width = Math.max(1, area.clientWidth);
    const lo = base.lo - Math.round((dx / width) * spanSize(base));
    const next = boundedSpan(count, lo, spanSize(base));
    if (next.lo !== view.lo) range(next);
  };

  const release = (e: PointerEvent) => {
    if (!points.delete(e.pointerId)) return;
    strip.classList.remove('wo-dragging');
    area.classList.remove('wo-dragging');
    const wasDragging = holdClick;
    const activeDragNode = dragNode;
    origin = undefined;
    dragNode = undefined;
    if (activeDragNode && wasDragging) {
      actions.drag(activeDragNode, e.type === 'pointerup' ? e.clientX : NaN, e.clientY, true);
      velocitySamples.length = 0;
      return;
    }
    if (virtualMode && wasDragging && e.type === 'pointerup' && velocitySamples.length >= 2) {
      const first = velocitySamples[0];
      const last = velocitySamples[velocitySamples.length - 1];
      const age = nowMs() - last.t;
      const dt = last.t - first.t;
      if (age <= 80 && dt > 0) {
        const vScroll = -(last.x - first.x) / dt;
        if (Math.abs(vScroll) >= MIN_INERTIA_VELOCITY) {
          startInertia(vScroll);
        }
      }
    }
    velocitySamples.length = 0;
  };

  strip.onpointerup = release;
  strip.onpointercancel = release;
  strip.onlostpointercapture = e => {
    if (e.target === strip) release(e);
  };
  strip.onpointerleave = e => {
    if (!strip.hasPointerCapture?.(e.pointerId)) release(e);
  };

  function dispose() {
    disposed = true;
    cancelAnim();
    area.removeEventListener?.('wheel', onWheel);
    if (inBtnEl) inBtnEl.onclick = null;
    if (outBtnEl) outBtnEl.onclick = null;
    pos.onclick = null;
    if (railPrev) railPrev.onclick = null;
    if (railNext) railNext.onclick = null;
    strip.onkeydown = null;
    strip.onclick = null;
    strip.onpointerdown = null;
    strip.onpointermove = null;
    strip.onpointerup = null;
    strip.onpointercancel = null;
    strip.onlostpointercapture = null;
    strip.onpointerleave = null;
    railTrack.onkeydown = null;
    railTrack.onpointerdown = null;
    railTrack.onpointermove = null;
    railTrack.onpointerup = null;
    railTrack.onpointercancel = null;
    railTrack.onlostpointercapture = null;
    railTrack.onclick = null;
    points.clear();
    mountedCards.clear();
    velocitySamples.length = 0;
  }

  return {
    lane,
    el,
    draw,
    jump,
    zoom,
    fit: () => range({ lo: 0, hi: count }),
    dispose,
    getNode,
    getScrollState: (): LaneScrollState => ({
      virtualMode,
      scrollPx,
      maxScrollPx,
      totalWidth,
      cardStride,
      edgePad,
      firstVisible,
      lastVisible,
      mountedCount: mountedCards.size,
      animating: animRaf !== 0,
    }),
    segments(): Segment[] {
      const width = strip.clientWidth || area.clientWidth;
      if (!width) return [];
      if (virtualMode) {
        const out: Segment[] = [];
        for (let i = firstVisible; i <= lastVisible && i < count; i++) {
          const x = edgePad + (i + 0.5) * cardStride - scrollPx;
          if (x < -cardStride || x > width + cardStride) continue;
          out.push({ index: i, node: ns[i], x, ids: [ns[i].id] });
        }
        return out;
      }
      return ranges.map((r, i) => ({
        index: i,
        node: ns[r.lo],
        x: (pin(i) * width) / 100,
        ids: ns.slice(r.lo, r.hi).map(n => n.id),
      }));
    },
  };
}
