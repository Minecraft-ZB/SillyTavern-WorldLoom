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
  firstVisible: number;
  lastVisible: number;
  mountLo: number;
  mountHi: number;
  visibleRatio: number;
  scrollRatio: number;
  thumbWidthPct: number;
  thumbLeftPct: number;
}

/** Fixed, responsive card stride (card width + gap) for single-scene scrolling. */
export function computeCardStride(width: number, stagger: boolean): number {
  if (!Number.isFinite(width) || width <= 0) return stagger ? 148 : 220;
  const base = stagger ? (width < 470 ? 116 : 148) : (width < 470 ? 168 : 220);
  return Math.min(base, Math.max(96, Math.floor(width / 2)));
}

/** Pure continuous pixel-window metrics for virtual horizontal timeline scrolling. */
export function computeVirtualMetrics(
  count: number,
  width: number,
  cardStride: number,
  scrollPx: number,
  buffer = VIRTUAL_BUFFER,
): VirtualMetrics {
  if (count <= 0 || width <= 0 || cardStride <= 0) {
    return {
      totalWidth: 0,
      maxScrollPx: 0,
      scrollPx: 0,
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
  const totalWidth = count * cardStride;
  const maxScrollPx = Math.max(0, totalWidth - width);
  const clamped = Math.max(0, Math.min(maxScrollPx, Number.isFinite(scrollPx) ? scrollPx : 0));
  const firstVisible = Math.max(0, Math.min(count - 1, Math.floor((clamped + 1e-6) / cardStride)));
  const lastVisible = Math.max(firstVisible, Math.min(count - 1, Math.ceil((clamped + width - 1e-6) / cardStride) - 1));
  const safeBuf = Math.max(0, Math.floor(buffer));
  const mountLo = Math.max(0, firstVisible - safeBuf);
  const mountHi = Math.min(count, lastVisible + 1 + safeBuf);
  const visibleRatio = Math.min(1, width / totalWidth);
  const scrollRatio = maxScrollPx > 0 ? clamped / maxScrollPx : 0;
  const thumbWidthPct = Math.min(100, Math.max(4, visibleRatio * 100));
  const thumbLeftPct = scrollRatio * (100 - thumbWidthPct);
  return {
    totalWidth,
    maxScrollPx,
    scrollPx: clamped,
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
