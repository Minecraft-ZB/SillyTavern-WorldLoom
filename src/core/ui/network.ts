import type { GNode, GraphData, RelationsView } from './graph';
import { t } from './i18n';
import { neutralBond, type IdentityLinkMeta, type RelationHistoryStep } from '../runtime/relationship-map';
import { orderedEvents } from './worldline';

export const LARGE_SHOW_ALL_WARN_THRESHOLD = 200;
export const NETWORK_CANVAS_NODE_THRESHOLD = 240;
export const NETWORK_CANVAS_EDGE_THRESHOLD = 450;

export function shouldUseNetworkCanvas(nodeCount: number, edgeCount: number): boolean {
  return nodeCount > NETWORK_CANVAS_NODE_THRESHOLD || edgeCount > NETWORK_CANVAS_EDGE_THRESHOLD;
}

export function networkPageSize(w: number): number {
  return w <= 760 ? 8 : w < 1250 ? 16 : 24;
}

export function layoutRoundsForCount(nodeCount: number): { rounds: number; pullRounds: number } {
  if (nodeCount > 1200) return { rounds: 4, pullRounds: 1 };
  if (nodeCount > 600) return { rounds: 6, pullRounds: 3 };
  if (nodeCount > 260) return { rounds: 12, pullRounds: 8 };
  return { rounds: 24, pullRounds: 16 };
}

export function isPlayedEventNode(n: GNode): boolean {
  if (n.masked) return false;
  return n.lane === 'RUNTIME' || n.status === 'runtime' || n.status === 'occurred' || n.status === 'diverged' || !!n.inProgress;
}

export function filterPlayedEventsGraph(g: GraphData): GraphData {
  const nodes = g.nodes.filter(isPlayedEventNode);
  const ids = new Set(nodes.map((n) => n.id));
  return { ...g, nodes, edges: g.edges.filter((e) => ids.has(e.from) && ids.has(e.to)) };
}

function parseRgbColor(raw: string | null | undefined): { r: number; g: number; b: number; a: number } | null {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (!s || s === 'transparent') return null;
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(s);
  if (hex) {
    const h = hex[1];
    if (h.length === 3 || h.length === 4) {
      return {
        r: parseInt(h[0] + h[0], 16),
        g: parseInt(h[1] + h[1], 16),
        b: parseInt(h[2] + h[2], 16),
        a: h.length === 4 ? parseInt(h[3] + h[3], 16) / 255 : 1,
      };
    }
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1,
    };
  }
  const rgb = /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(s);
  if (rgb) {
    let a = 1;
    if (rgb[4] !== undefined) {
      a = rgb[4].endsWith('%') ? Number(rgb[4].slice(0, -1)) / 100 : Number(rgb[4]);
    }
    const r = Number(rgb[1]), g = Number(rgb[2]), b = Number(rgb[3]);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b) && Number.isFinite(a)) {
      return { r, g, b, a };
    }
  }
  return null;
}

/** Detect whether the host UI currently renders a light theme. Defaults to dark (false) when dark or unknown. */
export function detectCanvasLightTheme(root?: Element | null): boolean {
  const readThemeAttr = (el: Element | null | undefined): 'light' | 'dark' | null => {
    if (!el) return null;
    const ce = (el as HTMLElement).dataset?.ceTheme ?? el.getAttribute?.('data-ce-theme');
    if (ce === 'light' || ce === 'dark') return ce;
    const th = (el as HTMLElement).dataset?.theme ?? el.getAttribute?.('data-theme');
    if (th === 'light' || th === 'dark') return th;
    return null;
  };
  if (root) {
    try {
      const ceHost = typeof root.closest === 'function' ? root.closest('[data-ce-theme]') : null;
      const ceVal = readThemeAttr(ceHost ?? root);
      if (ceVal) return ceVal === 'light';
      const thHost = typeof root.closest === 'function' ? root.closest('[data-theme]') : null;
      const thVal = readThemeAttr(thHost);
      if (thVal) return thVal === 'light';
    } catch { /* ignore stub DOM errors */ }
  }
  const doc = typeof document !== 'undefined' ? document : null;
  const docTheme = readThemeAttr(doc?.documentElement);
  if (docTheme) return docTheme === 'light';
  const bodyTheme = readThemeAttr(doc?.body);
  if (bodyTheme) return bodyTheme === 'light';

  const getStyle = typeof getComputedStyle === 'function'
    ? getComputedStyle
    : (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function' ? window.getComputedStyle : null);
  if (getStyle) {
    for (const target of [root, doc?.body, doc?.documentElement]) {
      if (!target) continue;
      try {
        const st = getStyle(target);
        const bg = st?.backgroundColor || st?.getPropertyValue?.('background-color') || '';
        const parsed = parseRgbColor(bg);
        if (parsed && parsed.a >= 0.45) {
          const lum = (0.2126 * parsed.r + 0.7152 * parsed.g + 0.0722 * parsed.b) / 255;
          return lum >= 0.55;
        }
      } catch { /* ignore stub getComputedStyle errors */ }
    }
  }
  return false;
}

export interface Reference {
  id: string;
  name: string;
  type: 'Person' | 'Place' | 'Organization';
  kind: 'Actor' | 'Affected' | 'At' | 'Involves';
}
export type Kind = Reference['type'] | 'Event' | 'Arc';
export interface Vertex {
  id: string;
  title: string;
  kind: Kind;
  event?: string;
  degree: number;
  x: number;
  y: number;
  radius: number;
  caption?:string;
  player?:boolean;
}
export type Pair = RelationsView['rows'][number];
export interface Link { a: Vertex; b: Vertex; key: string; directed: boolean; pair?: Pair; curve?: number }
export const isIdentityEdgeKey = (k:string): boolean => k==='SameBody' || k==='LinkedMind';
export function edgeControlPoint(e: Link): { cx: number; cy: number } | null {
  if (!e.curve) return null;
  const dx = e.b.x - e.a.x;
  const dy = e.b.y - e.a.y;
  const dist = Math.max(1, Math.hypot(dx, dy));
  const flip = e.a.id < e.b.id ? 1 : -1;
  const nx = (-dy / dist) * flip;
  const ny = (dx / dist) * flip;
  return {
    cx: (e.a.x + e.b.x) / 2 + nx * e.curve,
    cy: (e.a.y + e.b.y) / 2 + ny * e.curve,
  };
}
export interface Network {
  nodes: Vertex[]; edges: Link[]; kinds: Map<string,number>; types: Map<string,number>;
  width: number; height: number; compact: boolean; page: number; pages: number; total: number; size: number;
  showAll: boolean; largeGraph: boolean; hugeGraph: boolean; useCanvas: boolean;
}
export interface NetworkCommunityOverlay {
  /** Map from canonical entityId (without 'entity:' prefix) -> palette slot 0..7 */
  slotByEntity: ReadonlyMap<string, number>;
  /** Map from canonical entityId -> communityId */
  communityByEntity: ReadonlyMap<string, string>;
  /** Whether at least 1 community exists (controls sidebar toggle visibility) */
  hasCommunities: boolean;
  /** Optional active focused community metadata */
  focused?: {
    id: string;
    name: string;
    colorIndex: number;
    memberIds: ReadonlySet<string>;
    /** Map from canonical entity pair `${minId}|${maxId}` -> 'ally' | 'conflict' */
    bridgeKindByPair?: ReadonlyMap<string, 'ally' | 'conflict'>;
  } | null;
}
export function communityPairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}
export function vertexEntityId(v: { id: string }): string | null {
  return v.id.startsWith('entity:') ? v.id.slice(7) : null;
}
export const netDefaults = () => ({
  page: 0, anchor: '', hidden: new Set<string>(), labels:true, light:false, fold:false, showAll:false, colorByCommunity:false,
});
export type Options = ReturnType<typeof netDefaults>;
const esc = (v:string) => v.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const cap = (v:string,n:number) => [...v].length > n ? [...v].slice(0,n).join('')+'…' : v;
const tr = (key:string, fallback:string) => { const v = t(key); return v === key ? fallback : v; };
const increment = (m:Map<string,number>,k:string)=>m.set(k,(m.get(k)||0)+1);
const person = (r:Pair,i:0|1) => 'entity:'+(r.ids?.[i] ?? (i ? r.b : r.a));
const label = (k:string) => k==='PackBase' ? tr('netPackBase','原作基础') : t(k.startsWith('g_rel_') ? k : 'net'+k);
const arcID = (id:string) => 'arc:'+id;
const eventID = (id:string) => 'event:'+id;

export function makeNetwork(g:GraphData | null, pairs:Pair[], options:Options, w:number, h:number): Network {
  const narrow = w <= 760;
  const pageSize = networkPageSize(w);
  const showAll = !!options.showAll;
  const pool = new Map<string,Vertex>(), types = new Map<string,number>(), kinds = new Map<string,number>();
  const links: Link[] = [];
  const add = (id:string,title:string,kind:Kind,event?:string) => {
    if (!pool.has(id)) pool.set(id,{ id,title,kind,event,degree:0,x:0,y:0,radius:0 });
    return pool.get(id)!;
  };
  const connect = (a:Vertex,b:Vertex,key:string,directed:boolean,pair?:Pair) => {
    if (a.id === b.id) return;
    links.push({a,b,key,directed,pair});
    increment(kinds,key);
  };
  let total = 0;
  const slice = <T>(items:T[]) => {
    total = items.length;
    if (showAll) {
      options.page = 0;
      return items;
    }
    options.page = Math.max(0, Math.min(options.page,Math.ceil(total/pageSize)-1));
    return items.slice(options.page*pageSize,(options.page+1)*pageSize);
  };
  if (g) {
    const {nodes,nowIndex} = orderedEvents(g);
    // The most recent events come first. Every filtered event remains reachable by paging.
    const order = nowIndex < 0 ? nodes : nodes.slice(0,nowIndex+1).reverse().concat(nodes.slice(nowIndex+1));
    const connected = new Set<string>();
    if (options.anchor) {
      for (const e of g.edges) {
        if (eventID(e.from) === options.anchor) connected.add(e.to);
        if (eventID(e.to) === options.anchor) connected.add(e.from);
      }
      const rank = (n:typeof nodes[number]) => eventID(n.id) === options.anchor ? 0 : connected.has(n.id)
        || (!n.masked && (n.refs?.some(r=>'entity:'+r.id===options.anchor) || (n.arc && arcID(n.arc)===options.anchor))) ? 1 : 2;
      order.sort((a,b)=>rank(a)-rank(b));
    }
    const arcs = new Map(g.arcs.map(a=>[a.id,a.title]));
    const events = slice(order);
    for (const n of events) {
      const ev = add(eventID(n.id),n.masked ? t('wlHidden') : n.title,'Event',n.id);
      if (n.masked) continue;
      for (const r of n.refs || []) {
        const item = add('entity:'+r.id,r.name,r.type);
        connect(ev,item,r.kind,false);
      }
      if (n.arc && arcs.has(n.arc)) connect(ev,add(arcID(n.arc),arcs.get(n.arc)!,'Arc'),'Part',false);
    }
    for (const e of g.edges) {
      const a = pool.get(eventID(e.from)), b = pool.get(eventID(e.to));
      if (a && b) connect(a,b,'g_rel_'+e.kind,e.kind!=='related');
    }
  } else {
    // Keep adjacent relationships together. Players and high-degree names are useful starting points.
    const degree = new Map<string,number>();
    for (const r of pairs) { increment(degree,person(r,0)); increment(degree,person(r,1)); }
    const score = (r:Pair) => (options.anchor && [person(r,0),person(r,1)].includes(options.anchor) ? 1e7 : 0)
      + (r.player ? 1e6 : 0)
      + (r.identityLink ? 1.5e5 : 0)
      + (r.state==='now' && !r.ended ? 1e5 : 0)
      + (r.overlay ? -5e4 : 0)
      + (r.source==='panel' && neutralBond(r.bond) ? -1e4 : 0)
      + Math.min(r.shared?.count || 0,500)*10 + Math.min(500, Math.max(degree.get(person(r,0))!,degree.get(person(r,1))!));
    for (const r of slice([...pairs].sort((a,b)=>score(b)-score(a)))) {
      const a = add(person(r,0),r.a,'Person'), b = add(person(r,1),r.b,'Person');
      const key = r.identityLink
        ? (r.identityLink.mode==='same_body' ? 'SameBody' : 'LinkedMind')
        : r.overlay ? 'PackBase' : r.source==='shared' ? 'Shared' : r.ended ? 'Ended' : r.state==='later' ? 'Future'
          : r.source==='panel' ? neutralBond(r.bond) ? 'Neutral' : 'Panel' : 'Bond';
      if(r.player && r.ids && r.playerId && (r.ids[0]===r.playerId || r.ids[1]===r.playerId)) {
        const direct=r.ids[0]===r.playerId?a:b;
        direct.player=true;
        if(r.source==='panel') (direct===a?b:a).caption=r.bond;
      }
      connect(a,b,key,false,r);
    }
  }
  for (const n of pool.values()) increment(types,n.kind);
  const edges = links.filter(e=>!options.hidden.has(e.key) && !options.hidden.has(e.a.kind) && !options.hidden.has(e.b.kind));
  // Route parallel edges between the same pair (e.g. cover social bond + visible identity link) along perpendicular curves.
  const byPair = new Map<string, Link[]>();
  for (const e of edges) {
    const pk = e.a.id < e.b.id ? `${e.a.id}|${e.b.id}` : `${e.b.id}|${e.a.id}`;
    const arr = byPair.get(pk);
    if (arr) arr.push(e); else byPair.set(pk, [e]);
  }
  for (const group of byPair.values()) {
    if (group.length < 2) continue;
    const ordered = [...group].sort((x, y) => Number(isIdentityEdgeKey(x.key)) - Number(isIdentityEdgeKey(y.key)));
    ordered[0].curve = 0;
    for (let i = 1; i < ordered.length; i++) {
      const mag = 18 + Math.floor((i - 1) / 2) * 16;
      ordered[i].curve = i % 2 === 1 ? mag : -mag;
    }
  }
  for (const e of edges) { e.a.degree++; e.b.degree++; }
  const nodes = [...pool.values()].filter(n=>!options.hidden.has(n.kind) && (g || n.degree>0));
  nodes.sort((a,b)=>Number(b.id===options.anchor)-Number(a.id===options.anchor)||b.degree-a.degree);
  const size = showAll ? total : pageSize;
  const pages = showAll ? 1 : Math.max(1,Math.ceil(total/pageSize));
  const largeGraph = nodes.length > 40 || (showAll && total > pageSize);
  const hugeGraph = (showAll && total > LARGE_SHOW_ALL_WARN_THRESHOLD) || nodes.length > 300;
  const useCanvas = shouldUseNetworkCanvas(nodes.length, edges.length);
  const result: Network = {nodes,edges,types,kinds,width:0,height:0,compact:narrow,page:showAll?0:options.page,pages,total,size,showAll,largeGraph,hugeGraph,useCanvas};
  layoutNetwork(result,options.anchor,w,h);
  return result;
}

// A new aspect ratio needs fresh positions, while the same group and selections stay visible.
export function layoutNetwork(net:Network, anchor:string, w:number, h:number, svg?:SVGSVGElement | null) {
  const minWidth = net.compact ? 366 : 480;
  const scale = Math.max(1,minWidth/w,320/h,Math.sqrt(net.nodes.length*16500/(w*h)));
  net.width = w*scale;
  net.height = h*scale;
  arrange(net,anchor);
  if (!svg) return;
  svg.setAttribute('data-w',String(net.width));
  svg.setAttribute('data-h',String(net.height));
  svg.querySelectorAll('.cn-node').forEach((el,i)=>{
    const v=net.nodes[i];
    el.setAttribute('transform',`translate(${v.x} ${v.y})`);
  });
  svg.querySelectorAll('.cn-wire').forEach((el,i)=>{
    const idx=Number(el.getAttribute('data-edge') ?? i);
    const e=net.edges[idx];
    if(e) el.setAttribute('d',path(e));
  });
  svg.querySelectorAll('.cn-wire-aura').forEach((el)=>{
    const idx=Number(el.getAttribute('data-edge-aura'));
    const e=net.edges[idx];
    if(e) el.setAttribute('d',path(e));
  });
}

/** Deterministic topological cluster layout for medium/large graphs (pure connectivity + degree, zero hardcoding).
 *  1. O(V+E) BFS connected components sorted by anchor -> player -> size -> id.
 *  2. Large components (>24) split into 12-20 node hub communities; hubs centered with concentric neighbor rings.
 *  3. Component-aware spiral packing keeps linked clusters adjacent and separates distinct components.
 *  4. Fixed-cell spatial hash grid (3x3 scan, O(V)) resolves label overlaps + gentle edge relaxation. */
function arrangeClustered(net:Network, anchor:string) {
  const {nodes,edges,compact}=net;
  const n=nodes.length;
  if(!n) return;
  const spacing=compact ? 114 : 144;
  const margin=spacing/2+8;
  const minChord=compact ? 110 : 134;
  const ringStep=compact ? 112 : 134;

  const idxOf=new Map<Vertex,number>();
  nodes.forEach((v,i)=>{
    idxOf.set(v,i);
    v.radius=Math.min(34,(v.kind==='Event'?11:15)+Math.sqrt(v.degree)*3.8);
  });

  // Deduplicated undirected adjacency list
  const adjSet:Set<number>[]=Array.from({length:n},()=>new Set<number>());
  for(const e of edges){
    const u=idxOf.get(e.a), v=idxOf.get(e.b);
    if(u===undefined || v===undefined || u===v) continue;
    adjSet[u].add(v);
    adjSet[v].add(u);
  }
  const adj:number[][]=adjSet.map(s=>[...s]);

  // Step 1: O(V+E) BFS connected components
  const visited=new Uint8Array(n);
  const compList:{ members:number[]; hasAnchor:boolean; hasPlayer:boolean; firstId:string }[]=[];
  for(let start=0; start<n; start++){
    if(visited[start]) continue;
    const queue=[start];
    visited[start]=1;
    let head=0;
    let hasAnchor=false, hasPlayer=false, firstId=nodes[start].id;
    while(head<queue.length){
      const u=queue[head++];
      const nu=nodes[u];
      if(anchor && nu.id===anchor) hasAnchor=true;
      if(nu.player) hasPlayer=true;
      if(nu.id<firstId) firstId=nu.id;
      for(const nb of adj[u]){
        if(!visited[nb]){ visited[nb]=1; queue.push(nb); }
      }
    }
    compList.push({ members:queue, hasAnchor, hasPlayer, firstId });
  }
  compList.sort((a,b)=>
    Number(b.hasAnchor)-Number(a.hasAnchor)
    || Number(b.hasPlayer)-Number(a.hasPlayer)
    || b.members.length-a.members.length
    || a.firstId.localeCompare(b.firstId));

  const nodePri=(u:number, v:number)=>{
    const a=nodes[u], b=nodes[v];
    return Number(!!anchor && b.id===anchor)-Number(!!anchor && a.id===anchor)
      || Number(!!b.player)-Number(!!a.player)
      || b.degree-a.degree
      || a.id.localeCompare(b.id);
  };

  // Step 2: Hub-based community clustering for large components (>24 nodes)
  interface Cluster { cid:number; compIdx:number; members:number[]; local:Map<number,{x:number;y:number}>; radius:number }
  const allClusters:Cluster[]=[];
  const clusterOf=new Int32Array(n).fill(-1);

  compList.forEach((comp,compIdx)=>{
    const raw:number[][]=[];
    if(comp.members.length<=24){
      raw.push([...comp.members].sort(nodePri));
    } else {
      const TARGET_MIN=12, TARGET_MAX=18, MERGE_CAP=22;
      const unassigned=new Set<number>(comp.members);
      const sorted=[...comp.members].sort(nodePri);
      const hugeComp=comp.members.length>320;
      const freeDegArr=new Int32Array(n);
      for(const u of comp.members) freeDegArr[u]=adj[u].length;
      const claim=(u:number)=>{
        unassigned.delete(u);
        for(const nb of adj[u]) if(unassigned.has(nb)) freeDegArr[nb]--;
      };
      let hubCursor=0;

      while(unassigned.size>0){
        let hub=-1;
        if(hugeComp){
          while(hubCursor<sorted.length && !unassigned.has(sorted[hubCursor])) hubCursor++;
          if(hubCursor<sorted.length) hub=sorted[hubCursor];
        } else {
          // Anchor/player takes first hub if still unassigned; otherwise choose highest active local hub
          for(const u of sorted){
            if(!unassigned.has(u)) continue;
            if((anchor && nodes[u].id===anchor) || nodes[u].player){ hub=u; break; }
          }
          if(hub<0){
            let bestFree=-1;
            for(const u of sorted){
              if(!unassigned.has(u)) continue;
              const fd=freeDegArr[u];
              if(fd>bestFree){ bestFree=fd; hub=u; }
            }
          }
        }
        if(hub<0) break;
        const cluster=[hub];
        claim(hub);
        const inCluster=new Set<number>([hub]);
        const linksToCluster=(u:number)=>{ let c=0; for(const nb of adj[u]) if(inCluster.has(nb)) c++; return c; };

        // 1-hop neighbors: attach satellites / tightly coupled neighbors first so rival hubs form own clusters
        const hop1=adj[hub].filter(nb=>unassigned.has(nb)).sort((a,b)=>
          linksToCluster(b)-linksToCluster(a)
          || freeDegArr[a]-freeDegArr[b]
          || nodes[a].degree-nodes[b].degree
          || nodes[a].id.localeCompare(nodes[b].id));
        for(const nb of hop1){
          if(cluster.length>=TARGET_MAX) break;
          cluster.push(nb);
          claim(nb);
          inCluster.add(nb);
        }

        // 2-hop fill if cluster is still under target minimum
        if(cluster.length<TARGET_MIN && unassigned.size>0){
          const frontier=new Set<number>();
          const frontierCap=hugeComp ? 64 : Infinity;
          for(const u of cluster){
            for(const nb of adj[u]){
              if(unassigned.has(nb)){
                frontier.add(nb);
                if(frontier.size>=frontierCap) break;
              }
            }
            if(frontier.size>=frontierCap) break;
          }
          while(cluster.length<TARGET_MAX && frontier.size>0){
            let cand=-1, bestLinks=-1, bestFree=Infinity;
            for(const u of frontier){
              if(!unassigned.has(u)) continue;
              const lc=linksToCluster(u);
              const fd=freeDegArr[u];
              if(
                cand<0
                || lc>bestLinks
                || (lc===bestLinks && fd<bestFree)
                || (lc===bestLinks && fd===bestFree && nodes[u].id<nodes[cand].id)
              ){
                cand=u; bestLinks=lc; bestFree=fd;
              }
            }
            if(cand<0) break;
            frontier.delete(cand);
            cluster.push(cand);
            claim(cand);
            inCluster.add(cand);
            if(frontier.size<frontierCap){
              for(const nb of adj[cand]){
                if(unassigned.has(nb)){
                  frontier.add(nb);
                  if(frontier.size>=frontierCap) break;
                }
              }
            }
          }
        }
        raw.push(cluster);
      }

      // Merge tiny residuals (<4 nodes) into best connected cluster in the same component
      if(raw.length>1){
        const kept:number[][]=[];
        const tiny:number[][]=[];
        for(const c of raw) (c.length<4 ? tiny : kept).push(c);
        if(!kept.length) kept.push(tiny.shift()!);
        const ownerCluster=new Int32Array(n).fill(-1);
        kept.forEach((target,ti)=>{ for(const u of target) ownerCluster[u]=ti; });
        for(const frag of tiny){
          const counts=new Map<number,number>();
          for(const u of frag){
            for(const nb of adj[u]){
              const ti=ownerCluster[nb];
              if(ti>=0) counts.set(ti,(counts.get(ti)||0)+1);
            }
          }
          let bestIdx=0, bestScore=-Infinity;
          if(counts.size>0){
            for(const [ti,links] of counts){
              const tLen=kept[ti].length;
              const sc=links*1000+(tLen<MERGE_CAP?100:0)-tLen;
              if(sc>bestScore || (sc===bestScore && ti<bestIdx)){ bestScore=sc; bestIdx=ti; }
            }
          } else {
            for(let ti=0; ti<kept.length; ti++){
              const tLen=kept[ti].length;
              const sc=(tLen<MERGE_CAP?100:0)-tLen;
              if(sc>bestScore){ bestScore=sc; bestIdx=ti; }
            }
          }
          kept[bestIdx].push(...frag);
          for(const u of frag) ownerCluster[u]=bestIdx;
        }
        raw.length=0;
        raw.push(...kept);
      }

      // Order clusters in the component by cross-cluster connectivity starting from primary cluster
      if(raw.length>1){
        if(raw.length<=64){
          const ordered:number[][]=[raw.shift()!];
          const placedSet=new Set<number>(ordered[0]);
          while(raw.length){
            let bestI=0, bestLinks=-1;
            raw.forEach((c,ri)=>{
              let links=0;
              for(const u of c) for(const nb of adj[u]) if(placedSet.has(nb)) links++;
              if(links>bestLinks || (links===bestLinks && c.length>raw[bestI].length)){ bestLinks=links; bestI=ri; }
            });
            const next=raw.splice(bestI,1)[0];
            ordered.push(next);
            for(const u of next) placedSet.add(u);
          }
          raw.push(...ordered);
        } else {
          const rawOwner=new Int32Array(n).fill(-1);
          raw.forEach((c,ri)=>{ for(const u of c) rawOwner[u]=ri; });
          const cAdj:Map<number,number>[]=Array.from({length:raw.length},()=>new Map<number,number>());
          for(let ri=0; ri<raw.length; ri++){
            for(const u of raw[ri]){
              for(const nb of adj[u]){
                const oi=rawOwner[nb];
                if(oi>=0 && oi!==ri) cAdj[ri].set(oi,(cAdj[ri].get(oi)||0)+1);
              }
            }
          }
          const done=new Uint8Array(raw.length);
          const placedLinkScore=new Int32Array(raw.length);
          const frontierCl=new Set<number>();
          const ordered:number[][]=[];
          const pickCluster=(ri:number)=>{
            done[ri]=1;
            frontierCl.delete(ri);
            ordered.push(raw[ri]);
            for(const [oi,w] of cAdj[ri]){
              if(!done[oi]){
                placedLinkScore[oi]+=w;
                frontierCl.add(oi);
              }
            }
          };
          pickCluster(0);
          let fallbackPtr=1;
          while(ordered.length<raw.length){
            let bestI=-1, bestLinks=-1;
            if(frontierCl.size){
              for(const oi of frontierCl){
                const sc=placedLinkScore[oi];
                if(bestI<0 || sc>bestLinks || (sc===bestLinks && raw[oi].length>raw[bestI].length)){
                  bestI=oi; bestLinks=sc;
                }
              }
            } else {
              while(fallbackPtr<raw.length && done[fallbackPtr]) fallbackPtr++;
              bestI=fallbackPtr;
            }
            if(bestI<0 || bestI>=raw.length) break;
            pickCluster(bestI);
          }
          raw.length=0;
          raw.push(...ordered);
        }
      }
    }

    // Step 3: Intra-cluster concentric ring layout (hub centered, connected neighbors adjacent on ring)
    for(const members of raw){
      const cid=allClusters.length;
      for(const u of members) clusterOf[u]=cid;
      const local=new Map<number,{x:number;y:number}>();
      const hub=members[0];
      local.set(hub,{x:0,y:0});
      const rest=members.slice(1);
      const hubAdj=adjSet[hub];
      const direct=rest.filter(u=>hubAdj.has(u));
      const indirect=rest.filter(u=>!hubAdj.has(u));
      const sortedRest=[...direct,...indirect];
      const rings:number[][]=[];
      if(sortedRest.length>0){
        if(sortedRest.length<=10){
          rings.push(sortedRest);
        } else {
          const innerCount=Math.min(Math.max(6,Math.ceil(sortedRest.length*0.42)),9);
          rings.push(sortedRest.slice(0,innerCount));
          const rem=sortedRest.slice(innerCount);
          if(rem.length<=16){
            rings.push(rem);
          } else {
            const mid=Math.ceil(rem.length/2);
            rings.push(rem.slice(0,mid),rem.slice(mid));
          }
        }
      }

      let maxR=0;
      rings.forEach((ring,ri)=>{
        // Order ring members by greedy neighbor chain to reduce crossings
        const pool=new Set(ring);
        const chain:number[]=[];
        while(pool.size){
          let next=-1;
          if(chain.length){
            const prev=chain[chain.length-1];
            for(const nb of adj[prev]) if(pool.has(nb)){ next=nb; break; }
          }
          if(next<0){
            for(const u of pool){
              if(next<0 || nodes[u].degree>nodes[next].degree || (nodes[u].degree===nodes[next].degree && nodes[u].id<nodes[next].id)) next=u;
            }
          }
          pool.delete(next);
          chain.push(next);
        }
        const r=Math.max((ri+1)*ringStep,(chain.length*minChord)/(Math.PI*2));
        if(r>maxR) maxR=r;
        const angle0=-Math.PI/2+ri*0.45;
        chain.forEach((u,j)=>{
          const theta=angle0+(j/chain.length)*Math.PI*2;
          local.set(u,{ x:Math.cos(theta)*r, y:Math.sin(theta)*r });
        });
      });

      const radius=maxR+(compact?66:78);
      allClusters.push({ cid, compIdx, members, local, radius });
    }
  });

  // Inter-cluster edge weights for placing linked clusters adjacent
  const clusterLinks=new Map<string,number>();
  const cKey=(a:number,b:number)=>a<b?`${a}:${b}`:`${b}:${a}`;
  for(const e of edges){
    const u=idxOf.get(e.a), v=idxOf.get(e.b);
    if(u===undefined || v===undefined) continue;
    const ca=clusterOf[u], cb=clusterOf[v];
    if(ca>=0 && cb>=0 && ca!==cb){
      const k=cKey(ca,cb);
      clusterLinks.set(k,(clusterLinks.get(k)||0)+1);
    }
  }

  // Step 4: Component-aware spiral packing with spatial hash grid for O(1) collision checks
  const placed:{ cx:number; cy:number; r:number; compIdx:number; cid:number }[]=[];
  const pCell=360;
  const invPCell=1/pCell;
  const placedGrid=new Map<number,number[]>();
  const placedByComp=new Map<number,number[]>();
  const manyClusters=allClusters.length>80;
  const angleStep=manyClusters ? 0.44 : 0.34;
  const radialStep=manyClusters ? 30 : 18;
  const maxSteps=manyClusters ? 3200 : 6000;
  let globalExtent=0;
  const addToPlacedGrid=(pi:number, cx:number, cy:number, r:number)=>{
    const x0=Math.floor((cx-r)*invPCell), x1=Math.floor((cx+r)*invPCell);
    const y0=Math.floor((cy-r)*invPCell), y1=Math.floor((cy+r)*invPCell);
    for(let gx=x0; gx<=x1; gx++){
      for(let gy=y0; gy<=y1; gy++){
        const gk=(gx+32768)*65536+(gy+32768);
        let b=placedGrid.get(gk);
        if(!b){ b=[]; placedGrid.set(gk,b); }
        b.push(pi);
      }
    }
  };
  const fitsAt=(tx:number, ty:number, clRadius:number, compIdx:number):boolean=>{
    const reach=clRadius+112;
    const x0=Math.floor((tx-reach)*invPCell), x1=Math.floor((tx+reach)*invPCell);
    const y0=Math.floor((ty-reach)*invPCell), y1=Math.floor((ty+reach)*invPCell);
    for(let gx=x0; gx<=x1; gx++){
      for(let gy=y0; gy<=y1; gy++){
        const bucket=placedGrid.get((gx+32768)*65536+(gy+32768));
        if(!bucket) continue;
        for(const pi of bucket){
          const p=placed[pi];
          const pad=p.compIdx===compIdx ? 34 : 112;
          const minD=clRadius+p.r+pad;
          const dx=tx-p.cx, dy=ty-p.cy;
          if(dx*dx+dy*dy<minD*minD) return false;
        }
      }
    }
    return true;
  };
  for(const cl of allClusters){
    let cx=0, cy=0;
    if(placed.length){
      const sameIdx=placedByComp.get(cl.compIdx);
      let ox=0, oy=0;
      if(sameIdx && sameIdx.length){
        let wSum=0;
        for(const pi of sameIdx){
          const p=placed[pi];
          const w=(clusterLinks.get(cKey(cl.cid,p.cid))||0)+0.25;
          ox+=p.cx*w; oy+=p.cy*w; wSum+=w;
        }
        ox/=wSum; oy/=wSum;
      }
      let found=false;
      for(let step=0; step<maxSteps; step++){
        const angle=step*angleStep;
        const dist=step===0 ? 0 : radialStep*angle;
        const tx=ox+Math.cos(angle)*dist;
        const ty=oy+Math.sin(angle)*dist;
        if(fitsAt(tx,ty,cl.radius,cl.compIdx)){ cx=tx; cy=ty; found=true; break; }
      }
      if(!found){
        cx=globalExtent+cl.radius+120;
        cy=0;
      }
    }
    const pi=placed.length;
    placed.push({ cx, cy, r:cl.radius, compIdx:cl.compIdx, cid:cl.cid });
    addToPlacedGrid(pi,cx,cy,cl.radius);
    let list=placedByComp.get(cl.compIdx);
    if(!list){ list=[]; placedByComp.set(cl.compIdx,list); }
    list.push(pi);
    const ext=Math.hypot(cx,cy)+cl.radius;
    if(ext>globalExtent) globalExtent=ext;
    for(const u of cl.members){
      const pt=cl.local.get(u)!;
      nodes[u].x=cx+pt.x;
      nodes[u].y=cy+pt.y;
    }
  }

  // Step 5: Fixed-cell spatial hash grid (3x3 scan, O(V)) for overlap resolution & light edge attraction
  // Automatically scales down iteration counts for huge showAll graphs (N > 200) to stay silky-smooth.
  const cellSize=Math.max(spacing,152);
  const invCell=1/cellSize;
  const idealEdge=spacing*1.18;
  const grid=new Map<number,number[]>();
  const { rounds: ROUNDS, pullRounds: PULL_ROUNDS }=layoutRoundsForCount(n);

  for(let iter=0; iter<ROUNDS; iter++){
    const alpha=Math.max(0.08,1-iter/(ROUNDS+2));
    if(iter<PULL_ROUNDS){
      const maxPull=6*alpha;
      for(const e of edges){
        const dx=e.b.x-e.a.x, dy=e.b.y-e.a.y;
        const dist=Math.hypot(dx,dy);
        if(dist<=idealEdge || dist<1) continue;
        const step=Math.min(maxPull,(dist-idealEdge)*0.045*alpha);
        const sx=(dx/dist)*step, sy=(dy/dist)*step;
        e.a.x+=sx; e.a.y+=sy; e.b.x-=sx; e.b.y-=sy;
      }
    }
    grid.clear();
    for(let i=0; i<n; i++){
      const gx=Math.floor(nodes[i].x*invCell), gy=Math.floor(nodes[i].y*invCell);
      const gk=(gx+32768)*65536+(gy+32768);
      let bucket=grid.get(gk);
      if(!bucket){ bucket=[]; grid.set(gk,bucket); }
      bucket.push(i);
    }
    for(let i=0; i<n; i++){
      const a=nodes[i];
      const gx=Math.floor(a.x*invCell), gy=Math.floor(a.y*invCell);
      for(let ox=-1; ox<=1; ox++){
        for(let oy=-1; oy<=1; oy++){
          const bucket=grid.get((gx+ox+32768)*65536+(gy+oy+32768));
          if(!bucket) continue;
          for(const j of bucket){
            if(j<=i) continue;
            const b=nodes[j];
            const dx=a.x-b.x, dy=a.y-b.y;
            const px=spacing-Math.abs(dx);
            const py=a.radius+b.radius+(a.caption||b.caption?58:44)-Math.abs(dy);
            if(px>0 && py>0){
              if(px<py){
                const dir=dx===0 ? (i<j?-1:1) : (dx<0?-1:1);
                const d=dir*px*0.52;
                a.x+=d; b.x-=d;
              } else {
                const dir=dy===0 ? (i<j?-1:1) : (dy<0?-1:1);
                const d=dir*py*0.52;
                a.y+=d; b.y-=d;
              }
            }
          }
        }
      }
    }
  }

  // Step 6: Normalize positions inside canvas bounds with generous margins
  let minX=Infinity, maxX=-Infinity, minY=Infinity, maxY=-Infinity;
  for(const v of nodes){
    if(!Number.isFinite(v.x)) v.x=0;
    if(!Number.isFinite(v.y)) v.y=0;
    if(v.x<minX) minX=v.x;
    if(v.x>maxX) maxX=v.x;
    if(v.y<minY) minY=v.y;
    if(v.y>maxY) maxY=v.y;
  }
  const padX=margin+28, padY=82;
  const spanW=(maxX-minX)+padX*2;
  const spanH=(maxY-minY)+padY*2;
  net.width=Math.max(net.width,spanW);
  net.height=Math.max(net.height,spanH);
  const shiftX=(net.width-(maxX-minX))/2-minX;
  const shiftY=(net.height-(maxY-minY))/2-minY;
  for(const v of nodes){
    v.x=Math.max(margin,Math.min(net.width-margin,v.x+shiftX));
    v.y=Math.max(48,Math.min(net.height-(v.caption||v.player?82:67),v.y+shiftY));
  }
}

/** A bounded, deterministic layout. Allow space for the label below every shape. */
function arrange(net:Network, anchor:string) {
  const {nodes,edges,width,height,compact}=net;
  const n = nodes.length;
  if (!n) return;
  if (n > 40 || (net.showAll && n > 30)) {
    arrangeClustered(net,anchor);
    return;
  }
  const spacing = compact ? 116 : 150;
  const margin = spacing/2+6;
  const mx = width/2, my = height/2;
  nodes.forEach((v,i)=>{
    const d = Math.sqrt(i/n)*.84, angle = i*2.399963;
    v.x = mx+Math.cos(angle)*mx*d;
    v.y = my+Math.sin(angle)*my*d;
    v.radius = Math.min(37,(v.kind==='Event'?11:17)+Math.sqrt(v.degree)*4);
  });
  // A preset typically gives a star around the player. Let it use the full width on a wide browser.
  if(n>=5 && nodes[0].player && (anchor==='' || anchor===nodes[0].id)
    && edges.length===n-1 && edges.every(e=>e.a===nodes[0] || e.b===nodes[0])){
    const ring=nodes.slice(1).map((_,i)=>{
      const angle=(i/(n-1)-.25)*Math.PI*2;
      return { x:mx+Math.cos(angle)*(mx-margin), y:my-12+Math.sin(angle)*(my-65) };
    });
    const positions=[{x:mx,y:my-12}, ...ring];
    if(positions.every((p,i)=>positions.slice(i+1).every(q=>Math.abs(p.x-q.x)>=spacing || Math.abs(p.y-q.y)>=100))){
      nodes.forEach((v,i)=>Object.assign(v,positions[i]));
      return;
    }
  }
  const gap = Math.min(260,Math.sqrt(width*height/Math.max(n,1))*.83);
  for (let k=0;k<130;k++) {
    const alpha = Math.max(0,1-k/106);
    for (const e of edges) {
      const dx=e.b.x-e.a.x, dy=e.b.y-e.a.y;
      const pull=(1-gap/Math.max(1,Math.hypot(dx,dy)))*.07*alpha;
      e.a.x+=dx*pull; e.a.y+=dy*pull; e.b.x-=dx*pull; e.b.y-=dy*pull;
    }
    for(let i=0;i<n;i++){
      const a=nodes[i];
      for(let j=i+1;j<n;j++){
        const b=nodes[j];
        const dx=a.x-b.x,dy=a.y-b.y,dist=Math.max(1,Math.hypot(dx,dy));
        const push=Math.min(14,alpha*gap*gap*.08/dist);
        const x=dx/dist*push,y=dy/dist*push;
        a.x+=x; b.x-=x; a.y+=y; b.y-=y;
        const px=spacing-Math.abs(dx),py=a.radius+b.radius+(a.caption||b.caption?59:45)-Math.abs(dy);
        if(px>0 && py>0){
          if(px<py){ const d=(dx<0?-1:1)*px*.5;a.x+=d;b.x-=d; }
          else { const d=(dy<0?-1:1)*py*.5;a.y+=d;b.y-=d; }
        }
      }
    }
    for(const a of nodes){
      const center = a.id===anchor ? .4 : a.degree>4 ? .11 : .038;
      a.x=Math.max(margin,Math.min(width-margin,a.x+(mx-a.x)*center*alpha));
      a.y=Math.max(48,Math.min(height-(a.caption||a.player?82:67),a.y+(my-a.y)*center*alpha));
    }
  }
}

function path(e:Link) {
  const dx=e.b.x-e.a.x,dy=e.b.y-e.a.y;
  const dist=Math.max(1,Math.hypot(dx,dy));
  const x=(e.b.radius+5)/dist;
  const ex=e.b.x-dx*x, ey=e.b.y-dy*x;
  const ctrl = edgeControlPoint(e);
  if (!ctrl) return `M${e.a.x} ${e.a.y} L${ex} ${ey}`;
  return `M${e.a.x} ${e.a.y} Q${ctrl.cx} ${ctrl.cy} ${ex} ${ey}`;
}

export function updateNetwork(svg:SVGSVGElement, net:Network, index:number, dx:number,dy:number) {
  const v=net.nodes[index];
  v.x+=dx;v.y+=dy;
  svg.querySelector(`[data-vertex="${index}"]`)?.setAttribute('transform',`translate(${v.x} ${v.y})`);
  net.edges.forEach((e,i)=>{
    if(e.a===v||e.b===v){
      const d=path(e);
      svg.querySelector(`[data-edge="${i}"]`)?.setAttribute('d',d);
      svg.querySelector(`[data-edge-aura="${i}"]`)?.setAttribute('d',d);
    }
  });
}

function shape(v:Vertex) {
  const r=v.radius;
  if(v.kind==='Person') return `<circle r="${r}"/>`;
  if(v.kind==='Arc') return `<polygon points="${[-1,1].flatMap(s=>[[-s*r,0],[-s*r/2,s*r*.86],[s*r/2,s*r*.86]]).join(' ')}"/>`;
  if(v.kind==='Organization')return `<path d="M0 ${-r} L${r} ${-r*.35} L${r*.65} ${r*.85} H${-r*.65} L${-r} ${-r*.35}Z"/>`;
  return `<rect x="${-r*.8}" y="${-r*.8}" width="${r*1.6}" height="${r*1.6}" rx="5" ${v.kind==='Place'?'transform="rotate(45)"':''}/>`;
}

export function networkHtml(net:Network, options:Options, people:boolean, communityOverlay?:NetworkCommunityOverlay) {
  const {nodes,edges,types,kinds,width,height,page,pages,total,size}=net;
  const check = (key:string,text:string,on:boolean,extra='') => `<label><input type="checkbox" data-layer="${esc(key)}" ${on?'checked':''}>${extra}${esc(text)}</label>`;
  const list = (all:Map<string,number>,type:boolean) => [...all].map(([k,n])=>
    check(k,label(k),!options.hidden.has(k),`<i class="cn-${type?'dot':'line'} cn-${esc(k)}"></i>`).replace('</label>',`<small>${n}</small></label>`)).join('');
  const buttons = (act:string,key:string,icon:string,disabled=false)=>`<button data-act="${act}" title="${t(key)}" aria-label="${t(key)}" ${disabled?'disabled':''}>${icon}</button>`;
  const stats = [[nodes.length,'netNodes'],[edges.length,'netEdges'],[total,people ? kinds.has('Shared')?'relPairs':'wlPeople' : 'netEvent']];
  const normSlot = (n: number) => (Number.isFinite(n) ? ((Math.trunc(n) % 8) + 8) % 8 : 0);
  const focused = people && communityOverlay?.focused ? communityOverlay.focused : null;
  const range=pages>1
    ? t('netWindow').replace('{first}',String(page*size+1)).replace('{last}',String(Math.min(total,(page+1)*size))).replace('{n}',String(total))
    : total>0 ? `${edges.length} / ${total}` : '';
  const summaryRange=pages>1
    ? range
    : (people && total>0
      ? tr('netShowingAll','当前显示 {shown} / 共 {n} 条').replace('{shown}',String(edges.length)).replace('{n}',String(total))
      : !people && net.showAll && total>0
        ? tr('netShowingAllEvents','当前显示全部 {shown} / 共 {n} 件事件').replace('{shown}',String(nodes.reduce((c,n)=>c+(n.kind==='Event'?1:0),0))).replace('{n}',String(total))
        : '');
  const focusedPill = focused
    ? `\n      <div class="cn-comm-pill" data-slot="${normSlot(focused.colorIndex)}" data-community-id="${esc(focused.id)}"><i class="cn-comm-pill-dot" aria-hidden="true"></i><span class="cn-comm-pill-text">${esc(tr('graph.factionsFocusedPill', '已聚焦：{name}').replace('{name}', () => focused.name))}</span><button type="button" class="cn-comm-pill-clear" data-act="clear-community-focus" title="${esc(tr('graph.factionsClearFocus', '清除聚焦'))}" aria-label="${esc(tr('graph.factionsClearFocus', '清除聚焦'))}">×</button></div>`
    : '';
  const pageJumpInput = `<input type="number" class="cn-page-jump" min="1" max="${pages}" value="${page+1}" data-pages="${pages}" aria-label="${esc(tr('netPageJump','跳转到指定分组'))}" title="${esc(tr('netPageJumpTip','输入组号后按 Enter 或失焦即可跳转'))}" inputmode="numeric">`;
  const pageTpl = esc(t('netPage'));
  const pageStatusHtml = pageTpl.includes('{p}')
    ? pageTpl.replace('{p}', pageJumpInput).replace('{n}', String(pages))
    : `${pageJumpInput} / ${pages}`;
  let stageMediaHtml: string;
  if (net.useCanvas) {
    stageMediaHtml = `<canvas class="cn-canvas" data-w="${width}" data-h="${height}" role="img" aria-label="${esc(people ? t('wlPeople') : t('netEvent'))}"></canvas>`;
  } else {
    const idVertices = new Set<Vertex>();
    for (const e of edges) {
      if (isIdentityEdgeKey(e.key)) { idVertices.add(e.a); idVertices.add(e.b); }
    }
    const entityIdOf = (v: Vertex) => vertexEntityId(v) ?? '';
    const colorOn = people && !!options.colorByCommunity && !!communityOverlay?.hasCommunities;
    const focusedMemberVertexIdx = new Set<number>();
    const focusedAdjacentVertexIdx = new Set<number>();
    const edgeExtraClass: string[] = [];
    const edgeDim: boolean[] = [];
    if (focused) {
      const vertexIdx = new Map<Vertex, number>();
      nodes.forEach((v, i) => {
        vertexIdx.set(v, i);
        const eid = entityIdOf(v);
        if (eid && focused.memberIds.has(eid)) focusedMemberVertexIdx.add(i);
      });
      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        const ai = vertexIdx.get(e.a);
        const bi = vertexIdx.get(e.b);
        const aIn = ai !== undefined && focusedMemberVertexIdx.has(ai);
        const bIn = bi !== undefined && focusedMemberVertexIdx.has(bi);
        const touchesFocused = aIn || bIn;
        const isCross = aIn !== bIn;
        if (isCross) {
          if (aIn && bi !== undefined) focusedAdjacentVertexIdx.add(bi);
          else if (bIn && ai !== undefined) focusedAdjacentVertexIdx.add(ai);
        }
        let extra = '';
        if (isCross && !isIdentityEdgeKey(e.key) && focused.bridgeKindByPair) {
          const aEid = entityIdOf(e.a);
          const bEid = entityIdOf(e.b);
          if (aEid && bEid) {
            const bridgeKind = focused.bridgeKindByPair.get(communityPairKey(aEid, bEid));
            if (bridgeKind === 'ally' || bridgeKind === 'conflict') extra += ` cn-bridge-${bridgeKind}`;
          }
        }
        if (!touchesFocused) {
          extra += ' cn-dim';
          edgeDim[i] = true;
        } else {
          edgeDim[i] = false;
        }
        edgeExtraClass[i] = extra;
      }
    }
    const labels = nodes.map((v,i)=>{
      const detail=v.player?t('relPlayer'):v.caption;
      const suffix=detail ? ' · '+detail : '';
      const title=cap(v.title.replace(/\s+/g,' '),net.compact ? 6 : 9);
      const hasId=idVertices.has(v);
      const idRing=hasId ? `<circle class="cn-id-ring" r="${v.radius+4.5}"/>` : '';
      const caption=detail ? `<text class="cn-caption${neutralBond(detail)?' cn-muted':''}" y="${v.radius+36}" text-anchor="middle">${esc(cap(detail,net.compact?7:10))}</text>` : '';
      const eid = (colorOn || focused) ? entityIdOf(v) : '';
      let commCls = '';
      let commAttr = '';
      if (colorOn && eid) {
        const slotVal = communityOverlay!.slotByEntity.get(eid);
        if (slotVal !== undefined) {
          commCls = ` cn-comm-s${normSlot(slotVal)}`;
          const commId = communityOverlay!.communityByEntity.get(eid);
          if (commId) commAttr = ` data-community="${esc(commId)}"`;
        }
      }
      const focusCls = focused
        ? (focusedMemberVertexIdx.has(i) ? ' cn-comm-focus' : !focusedAdjacentVertexIdx.has(i) ? ' cn-dim' : '')
        : '';
      return `<g class="cn-node cn-${v.kind}${v.player?' cn-player':''}${hasId?' cn-has-id':''}${commCls}${focusCls}" data-vertex="${i}"${commAttr} tabindex="0" role="button" aria-label="${esc(label(v.kind)+' · '+v.title+suffix)}" transform="translate(${v.x} ${v.y})">
      <title>${esc(v.title+suffix)}</title><circle class="cn-hit" r="${v.radius+8}"/>${idRing}${shape(v)}
      <text y="${v.radius+18}" text-anchor="middle">${esc(title)}</text>${caption}</g>`;
    }).join('');
    stageMediaHtml = `<svg class="cg-svg cn-svg" xmlns="http://www.w3.org/2000/svg" data-w="${width}" data-h="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMinYMin meet">
        <defs><marker id="cn-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0 L7 3.5 L0 7Z" fill="var(--cn-sub, #718092)"/></marker></defs>
        ${edges.map((e,i)=>isIdentityEdgeKey(e.key)?`<path class="cn-wire-aura cn-${esc(e.key)}${edgeDim[i]?' cn-dim':''}" data-edge-aura="${i}" d="${path(e)}" aria-hidden="true"/>`:'').join('')}
        ${edges.map((e,i)=>{
          const idl=e.pair?.identityLink;
          const tip=idl ? (idl.note ? `${label(e.key)} · ${idl.note}` : label(e.key)) : (e.pair?.bond || label(e.key));
          const wireExtra = edgeExtraClass[i] || '';
          return `<path class="cn-wire cn-${esc(e.key)}${wireExtra}" data-edge="${i}" d="${path(e)}" ${e.directed?'marker-end="url(#cn-arrow)"':''}><title>${esc(tip)}</title></path>`;
        }).join('')}
        ${labels}
      </svg>`;
  }
  return `<div class="cn-work" data-renderer="${net.useCanvas ? 'canvas' : 'svg'}" data-fold="${options.fold}" data-light="${options.light}" data-labels="${options.labels}" data-large="${net.largeGraph}" data-huge="${net.hugeGraph}" data-show-all="${net.showAll}">
    <aside class="cn-sidebar">
      <div class="cn-count">${stats.map(([n,k])=>`<div><b>${n}</b>${t(String(k))}</div>`).join('')}</div>
      ${summaryRange?`<div class="cn-range">${esc(summaryRange)}</div>`:''}
      <section><b>${t('netType')}</b>${list(types,true)}</section>
      ${kinds.size?`<section><b>${t('netKind')}</b>${list(kinds,false)}</section>`:''}
      <section>${check('labels',t('netLabels'),options.labels)}${check('light',t('netLight'),options.light)}${people && communityOverlay?.hasCommunities ? check('communityColor', tr('graph.factionsColorToggle', '按社区着色'), !!options.colorByCommunity) : ''}</section>
      ${options.hidden.size?`<button data-act="all-layers">${t('netAll')}</button>`:''}
    </aside>
    <div class="cn-stage">
      ${stageMediaHtml}${focusedPill}
      ${!nodes.length?`<div class="cn-empty"><button data-act="all-layers">${t('netAll')}</button></div>`:''}
      ${pages>1?`<div class="cn-pagination" title="${esc(range)}">
        ${buttons('net-prev','wlPrevious','‹',page<=0)}
        <span class="cn-page-status">${pageStatusHtml}</span>
        ${buttons('net-next','wlNext','›',page+1>=pages)}
      </div>`:''}
      <div class="cn-zoom">${buttons('in','wlIn','＋')}${buttons('out','wlOut','−')}${buttons('fit','graphFit','⛶')}</div>
    </div></div>`;
}

/** Empty-state card for story Relations Network / Table with optional 1-click canon base overlay button. */
export function emptyRelationsNetworkHtml(opts: {
  canEnableCanonBase: boolean;
  overlayEnabled: boolean;
  sharedOnly: boolean;
}): string {
  if (opts.canEnableCanonBase) {
    return `<div class="cg-empty"><div class="cg-empty-guide cn-empty-card">`
      + `<h4>${esc(tr('netEmptyStoryTitle', '本局尚无人物关系记录'))}</h4>`
      + `<p>${esc(t('relNoStory'))}</p>`
      + `<div class="cg-empty-actions">`
      + `<button type="button" class="cn-enable-canon-base" data-act="enable-canon-base">${esc(tr('graph.factionsEmptyEnableBase', '开启叠加原作基础关系'))}</button>`
      + `</div></div></div>`;
  }
  if (!opts.sharedOnly && opts.overlayEnabled) {
    return `<div class="cg-empty"><div class="cg-empty-guide cn-empty-card">`
      + `<h4>${esc(tr('netEmptyStoryTitle', '本局尚无人物关系记录'))}</h4>`
      + `<p>${esc(tr('netEmptyStoryOverlay', '已开启叠加原作基础关系；随着本局角色陆续出场，已出场角色间的原作开局关系会自动呈现。'))}</p>`
      + `</div></div>`;
  }
  return `<div class="cg-empty">${t(!opts.sharedOnly ? 'relNoStory' : 'relationsNone')}</div>`;
}

/** Shared by the graph and table. A score is never used to infer the bond. */
export function relationEvidence(r:Pair) {
  const p=r.panel, shared=r.shared;
  const scores=p ? `<div class="cn-scores"><small>${t('relPanelAt').replace('{n}',String(p.floor))}${p.bond!==r.bond?' · '+esc(p.bond):''}</small><span>${t('relAffinity')} <b>${p.affinity}</b></span><span>${t('relTrust')} <b>${p.trust}</b></span></div>` : '';
  const etc=shared ? `<details class="cn-recent"><summary>${t('relEvents').replace('{n}',String(shared.count))}</summary>${shared.recent.map(x=>`<div>${esc(x)}</div>`).join('')}</details>` : '';
  return scores+etc;
}

/** Lightweight chronological timeline of a pair's relation evolution (rendered in detail inspector / table). */
export function relationTimelineHtml(history?:RelationHistoryStep[]):string {
  if(!history || !history.length) return '';
  const show=history.length>1 || history.some(s=>s.phase==='later' || !!s.why);
  if(!show) return '';
  const phaseBadge=(st:RelationHistoryStep, idx:number)=>
    st.phase==='later' ? tr('relPhase_later','后续')
      : st.phase==='now' ? tr('relPhase_now','当前')
        : idx===0 && !st.when ? tr('relPhase_start','开局')
          : tr('relPhase_past','过往');
  return `<div class="cn-timeline"><b>${esc(tr('relTimeline','关系演变历程'))}</b><ol>${history.map((st,idx)=>{
    const badge=phaseBadge(st,idx);
    const whenText=st.when || t('relStart');
    const srcText=tr('relSource_'+st.source,st.source);
    return `<li class="cn-tl-step cn-tl-${esc(st.phase)}">`
      + `<div class="cn-tl-head"><span class="cn-tl-badge">${esc(badge)}</span>`
      + `<span class="cn-tl-when">${esc(whenText)}</span>`
      + `<small class="cn-tl-src">${esc(srcText)}</small></div>`
      + `<div class="cn-tl-bond">${esc(st.bond)}${st.ended?esc(t('relEnded')):''}</div>`
      + `${st.why?`<div class="cn-tl-why">${esc(st.why)}</div>`:''}</li>`;
  }).join('')}</ol></div>`;
}

/** Spoiler-safe knower summary for an active visible identity link (never leaks hidden third-party knowers). */
export function identityLinkKnowersText(meta:IdentityLinkMeta):string {
  if (meta.secrecy==='public') return tr('idKnowersPublic','公开周知');
  if (meta.knowerRedacted) return tr('idPlayerKnown','你已知晓此关联');
  if (meta.knowerNames.length) return tr('idKnowers','当前知情者：')+meta.knowerNames.join(tr('g_sep','、'));
  return tr('idKnowersSelf','仅当事人知晓');
}

/** Compact pill row (mode + secrecy + source) shared by network detail inspector and relations table view. */
export function identityLinkPillsHtml(meta:IdentityLinkMeta):string {
  const modeKey=meta.mode==='same_body' ? 'SameBody' : 'LinkedMind';
  const modeText=label(modeKey);
  const secText=tr('idSecrecy_'+meta.secrecy,meta.secrecy);
  const srcText=tr('idSource_'+meta.source,tr('relSource_'+meta.source,meta.source));
  return `<div class="cn-id-pills"><span class="cn-id-pill cn-id-mode cn-${modeKey}">${esc(modeText)}</span><span class="cn-id-pill cn-id-sec cn-sec-${esc(meta.secrecy)}">${esc(secText)}</span><span class="cn-id-pill cn-id-src">${esc(srcText)}</span></div>`;
}

export function netDetails(net:Network, node:Vertex) {
  // The event inspector already lists incoming and outgoing events, including other pages.
  const linked = net.edges.filter(e=>(e.a===node||e.b===node) && !(e.a.event && e.b.event));
  if (!linked.length && node.event) return '';
  return `<div class="cg-rel cn-linked"><b>${t('netRelated')} · ${linked.length}</b>${linked.map(e=>{
    const other=e.a===node?e.b:e.a;
    const r=e.pair;
    if (r?.identityLink) {
      const meta=r.identityLink;
      const modeText=label(e.key);
      const body=`<div class="cn-bond cn-bond-id">${identityLinkPillsHtml(meta)}${meta.note?`<div class="cn-id-note">${esc(meta.note)}</div>`:''}<div class="cn-id-knowers">${esc(identityLinkKnowersText(meta))}</div></div>`;
      return `<button data-vertex="${net.nodes.indexOf(other)}"><span class="cn-id-tag cn-${esc(e.key)}">${esc(modeText)}</span>${esc(other.title)}<b>›</b></button>${body}`;
    }
    const srcLabel=r?.overlay
      ? tr('netPackBase','原作基础')
      : r?.source && r.state==='now' && !r.ended
        ? t('relSource_'+r.source)
        : label(e.key);
    const bondHtml=r
      ? `<div class="cn-bond">${[
          r.when ? `<small>${esc(r.when)}</small>` : '',
          esc(r.bond),
          relationEvidence(r),
          r.ab?.sees ? `<p>${esc(r.a)} → ${esc(r.b)}<br>${esc(r.ab.sees)}</p>` : '',
          r.ba?.sees ? `<p>${esc(r.b)} → ${esc(r.a)}<br>${esc(r.ba.sees)}</p>` : '',
          r.together ? `<p>${esc(r.together)}</p>` : '',
          relationTimelineHtml(r.history),
        ].join('')}</div>`
      : '';
    return `<button data-vertex="${net.nodes.indexOf(other)}"><span>${esc(srcLabel)}</span>${esc(other.title)}<b>›</b></button>${bondHtml}`;
  }).join('')}</div>`;
}

