import type { OverviewNode } from './overview-model';

/** Half-open intervals in a lane's own sequence. No conversion to game time. */
export type Span = {lo:number;hi:number};
export const spanSize = (s:Span)=>s.hi-s.lo;
export function boundedSpan(n:number,lo:number,width:number):Span{
  const length=Math.min(n,Math.max(1,Math.round(width)));
  const start=Math.max(0,Math.min(n-length,Math.round(lo)));
  return {lo:start,hi:start+length};
}
export function zoomSpan(total:number,s:Span,slots:number,scale:number,pivot=.5){
  const k=Math.max(0,Math.min(pivot,1));
  const width=Math.max(slots,Math.round(spanSize(s)*scale));
  return boundedSpan(total,s.lo+k*(spanSize(s)-width),width);
}

/** No paging limit. Prefer nearby source boundaries but never drop a scene
 * to make a group fit. Each successive tap reaches a smaller interval. */
export function groupSpans(nodes:OverviewNode[],window:Span,capacity:number):Span[]{
  const parts:Span[]=[];
  const count=Math.min(spanSize(window),Math.max(2,Math.floor(capacity)));
  let lo=window.lo;
  for(let left=count;left>0;left--){
    const step=(window.hi-lo)/left;
    let hi=lo+Math.round(step);
    if(left>1&&step>1){
      const radius=Math.floor(step*.45);
      for(let i=0;i<=radius;i++){
        const near=[hi-i,hi+i].find(index=>index>lo&&index<=window.hi-left+1&&
          nodes[index].chapter!==nodes[index-1].chapter);
        if(near!==undefined){hi=near;break;}
      }
    }
    hi=Math.max(lo+1,Math.min(hi,window.hi-left+1));
    parts.push({lo,hi});
    lo=hi;
  }
  return parts;
}

/** Extra cards rendered beyond each side of the viewport in continuous scroll mode. */
export const VIRTUAL_BUFFER = 5;

export interface VirtualMetrics {
  totalWidth: number;
  maxScrollPx: number;
  scrollPx: number;
  edgePad: number;
  firstVisible: number;
  lastVisible: number;
  mountLo: number;
  mountHi: number;
  visibleRatio: number;
  scrollRatio: number;
  thumbWidthPct: number;
  thumbLeftPct: number;
}

export type VirtualScrollMetrics = VirtualMetrics;

/** Fixed, responsive card stride (card width + gap) for single-scene scrolling. */
export function computeCardStride(width: number, stagger: boolean): number {
  if (!Number.isFinite(width) || width <= 0) return stagger ? 148 : 220;
  const base = stagger ? (width < 470 ? 116 : 148) : (width < 470 ? 168 : 220);
  return Math.min(base, Math.max(96, Math.floor(width / 2)));
}

/** Single source of truth for virtual card width from stride & stagger mode. */
export function computeCardWidth(cardStride: number, stagger: boolean): number {
  return stagger
    ? Math.min(260, Math.round(cardStride * 1.75) - 12)
    : Math.max(120, cardStride - 16);
}

/** Symmetric left/right virtual track padding (px) preventing first/last card clipping. */
export function computeVirtualEdgePad(cardWidth: number, cardStride: number): number {
  return Math.max(12, Math.ceil(cardWidth / 2 - cardStride / 2) + 16);
}

/** Pure continuous pixel-window metrics for virtual horizontal timeline scrolling. */
export function computeVirtualMetrics(
  count: number,
  width: number,
  cardStride: number,
  scrollPx: number,
  buffer = VIRTUAL_BUFFER,
  edgePad = 0,
): VirtualMetrics {
  const pad = Number.isFinite(edgePad) ? Math.max(0, edgePad) : 0;
  if (
    !Number.isFinite(count) ||
    !Number.isFinite(width) ||
    !Number.isFinite(cardStride) ||
    count <= 0 ||
    width <= 0 ||
    cardStride <= 0
  ) {
    return {
      totalWidth: 0,
      maxScrollPx: 0,
      scrollPx: 0,
      edgePad: pad,
      firstVisible: 0,
      lastVisible: -1,
      mountLo: 0,
      mountHi: 0,
      visibleRatio: 1,
      scrollRatio: 0,
      thumbWidthPct: 100,
      thumbLeftPct: 0,
    };
  }
  const totalWidth = count * cardStride + pad * 2;
  const maxScrollPx = Math.max(0, totalWidth - width);
  const clamped = Math.max(0, Math.min(maxScrollPx, Number.isFinite(scrollPx) ? scrollPx : 0));
  const rawFirst = Math.floor((clamped - pad + 1e-6) / cardStride);
  const rawLast = Math.ceil((clamped + width - pad - 1e-6) / cardStride) - 1;
  const firstVisible = Math.max(0, Math.min(count - 1, rawFirst));
  const lastVisible = Math.max(firstVisible, Math.min(count - 1, rawLast));
  const safeBuf = Math.max(0, Math.floor(Number.isFinite(buffer) ? buffer : 0));
  const mountLo = Math.max(0, firstVisible - safeBuf);
  const mountHi = Math.min(count, lastVisible + 1 + safeBuf);
  const visibleRatio = totalWidth > 0 ? Math.min(1, width / totalWidth) : 1;
  const scrollRatio = maxScrollPx > 0 ? clamped / maxScrollPx : 0;
  const thumbWidthPct = Math.min(100, Math.max(4, visibleRatio * 100));
  const thumbLeftPct = scrollRatio * (100 - thumbWidthPct);
  return {
    totalWidth,
    maxScrollPx,
    scrollPx: clamped,
    edgePad: pad,
    firstVisible,
    lastVisible,
    mountLo,
    mountHi,
    visibleRatio,
    scrollRatio,
    thumbWidthPct,
    thumbLeftPct,
  };
}
