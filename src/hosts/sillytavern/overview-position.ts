// The tab and the panel each remember their position as a fraction of the space
// left after subtracting their own dimensions. No coordinates enter chat metadata.
type Point={x:number;y:number};
const limit=(value:number,max:number)=>Math.max(0,Math.min(max,value));
const prefix='canon.overview.';
export function choice(key:string,fallback:boolean){
  try{
    const value=localStorage.getItem(prefix+key);
    return value==='0'?false:value==='1'?true:fallback;
  }catch{return fallback;}
}
export function remember(key:string,value:boolean){
  try{localStorage.setItem(prefix+key,value?'1':'0');}catch{/* browser preference only */}
}

export const MOUSE_DRAG_THRESHOLD_PX = 5;
export const TOUCH_DRAG_THRESHOLD_PX = 12;

export function dragThresholdForPointer(pointerType?: string): number {
  return pointerType === 'touch' || pointerType === 'pen'
    ? TOUCH_DRAG_THRESHOLD_PX
    : MOUSE_DRAG_THRESHOLD_PX;
}

export function floatingPosition(root:HTMLElement){
  const vp=window.visualViewport;
  const positions=new Map<string,Point>();
  for(const name of ['dock','float','tab']){
    try{
      const p=JSON.parse(localStorage.getItem(prefix+'pos.'+name)||'null');
      if(Number.isFinite(p?.x)&&Number.isFinite(p?.y))positions.set(name,{x:limit(p.x,1),y:limit(p.y,1)});
    }catch{/* ignore unavailable storage or malformed values */}
  }
  let drag:{id:number;start:Point;origin:Point;mode:string;moved:boolean;threshold:number}|undefined;
  let dragBound=false;
  let fitFrame=0;
  let swallow=false;
  let swallowTimer:ReturnType<typeof setTimeout>|undefined;
  let left=0,top=0,dx=0,dy=0;
  let metricsVpW=-1,metricsVpH=-1;
  let cachedInsets={top:8,bottom:8,left:8,right:8,topBar:42};
  function setStyle(prop:'left'|'top'|'width'|'maxWidth'|'maxHeight',val:string){
    if(root.style[prop]!==val)root.style[prop]=val;
  }
  function place(x:number,y:number){
    setStyle('left',left+limit(x,dx)+'px');
    setStyle('top',top+limit(y,dy)+'px');
  }
  function bindDragListeners(){
    if(dragBound)return;
    dragBound=true;
    window.addEventListener('pointermove',move,true);
    window.addEventListener('pointerup',finish,true);
    window.addEventListener('pointercancel',finish,true);
    window.addEventListener('blur',end);
  }
  function unbindDragListeners(){
    if(!dragBound)return;
    dragBound=false;
    window.removeEventListener('pointermove',move,true);
    window.removeEventListener('pointerup',finish,true);
    window.removeEventListener('pointercancel',finish,true);
    window.removeEventListener('blur',end);
  }
  function end(){
    if(!drag){unbindDragListeners();return;}
    if(drag.moved){
      swallow=true;
      if(swallowTimer)clearTimeout(swallowTimer);
      swallowTimer=setTimeout(()=>{swallow=false;swallowTimer=undefined;},400);
      const name=drag.mode;
      try{localStorage.setItem(prefix+'pos.'+name,JSON.stringify(positions.get(name)));}catch{/* optional */}
    }
    if(root.hasPointerCapture?.(drag.id))root.releasePointerCapture?.(drag.id);
    drag=undefined;
    delete root.dataset.dragging;
    unbindDragListeners();
  }
  function fit(measuredFormHeight?:number){
    if(root.hidden){end();return;}
    const mode=root.dataset.mode!;
    if(drag&&drag.mode!==mode)end();
    if(drag?.moved)return;
    const vpWidth=vp?.width??document.documentElement.clientWidth;
    const vpHeight=vp?.height??innerHeight;
    if(vpWidth!==metricsVpW||vpHeight!==metricsVpH){
      metricsVpW=vpWidth;metricsVpH=vpHeight;
      const css=getComputedStyle(root);
      const readInset=(side:string)=>Math.max(8,parseFloat(css.getPropertyValue('--co-safe-'+side))||0);
      cachedInsets={
        top:readInset('top'),
        bottom:readInset('bottom'),
        left:readInset('left'),
        right:readInset('right'),
        topBar:Math.max(0,parseFloat(css.getPropertyValue('--topBarBlockSize'))||42),
      };
    }
    const {topBar}=cachedInsets;
    const narrow=vpWidth<1024;
    const sendFormH=narrow&&mode==='tab'?(measuredFormHeight??document.getElementById('send_form')?.getBoundingClientRect?.().height??0):0;
    const safeTop=mode==='tab'&&narrow?Math.max(cachedInsets.top,topBar+8):cachedInsets.top;
    const safeBottom=mode==='tab'&&narrow
      ?Math.max(cachedInsets.bottom,sendFormH>0?Math.min(Math.ceil(sendFormH)+12,Math.floor(vpHeight*0.35)):12)
      :cachedInsets.bottom;
    left=(vp?.offsetLeft??0)+cachedInsets.left;
    top=(vp?.offsetTop??0)+safeTop;
    const w=Math.max(1,vpWidth-cachedInsets.left-cachedInsets.right);
    const h=Math.max(56,vpHeight-safeTop-safeBottom);
    const first=mode==='dock'?Math.max(0,topBar+8):0;
    const maxHeight=mode==='float'?Math.min(h,Math.max(190,h*.78)):Math.min(h,Math.max(140,h-first-12));
    setStyle('maxHeight',maxHeight+'px');
    setStyle('maxWidth',w+'px');
    setStyle('width',(mode==='tab'?48:mode==='float'?Math.min(350,Math.max(230,w-24)):Math.min(332,Math.max(258,Number(root.dataset.room))))+'px');
    const r=root.getBoundingClientRect();
    dx=Math.max(0,w-r.width);dy=Math.max(0,h-r.height);
    const p=positions.get(mode);
    if(p)place(p.x*dx,p.y*dy);
    else if(mode==='float')place(dx/2,dy*.36);
    else place(dx-(mode==='tab'?0:8),mode==='tab'?dy*.36:first);
  }
  function scheduleFit(){
    if(drag?.moved)return;
    if(typeof requestAnimationFrame!=='function'){fit();return;}
    if(fitFrame)return;
    fitFrame=requestAnimationFrame(()=>{fitFrame=0;fit();});
  }
  root.addEventListener('pointerdown',e=>{
    if(drag||!e.isPrimary||e.button!==0)return;
    swallow=false;
    if(swallowTimer){clearTimeout(swallowTimer);swallowTimer=undefined;}
    const target=e.target as Element;
    if(!target.closest('.co-tab')&&(!target.closest('.co-head')||target.closest('button')))return;
    const r=root.getBoundingClientRect();
    drag={id:e.pointerId,start:{x:e.clientX,y:e.clientY},origin:{x:r.left-left,y:r.top-top},mode:root.dataset.mode!,moved:false,threshold:dragThresholdForPointer(e.pointerType)};
    bindDragListeners();
    // Keep the original button as the click target until movement crosses the threshold.
  });
  function move(e:PointerEvent){
    if(!drag||e.pointerId!==drag.id)return;
    const tx=e.clientX-drag.start.x,ty=e.clientY-drag.start.y;
    if(!drag.moved){
      if(Math.hypot(tx,ty)<drag.threshold)return;
      drag.moved=true;
      root.setPointerCapture?.(e.pointerId);
      root.dataset.dragging='yes';
    }
    const x=limit(drag.origin.x+tx,dx),y=limit(drag.origin.y+ty,dy);
    positions.set(drag.mode,{x:dx?x/dx:.5,y:dy?y/dy:.5});
    place(x,y);
  }
  function finish(e:PointerEvent){if(drag?.id===e.pointerId)end();}
  root.addEventListener('click',e=>{
    if(swallow&&e.detail){e.preventDefault();e.stopImmediatePropagation();swallow=false;if(swallowTimer){clearTimeout(swallowTimer);swallowTimer=undefined;}}
  },true);
  root.addEventListener('lostpointercapture',e=>{if(e.target===root)finish(e);});
  vp?.addEventListener('resize',scheduleFit,{passive:true});
  vp?.addEventListener('scroll',scheduleFit,{passive:true});
  const size=new ResizeObserver(scheduleFit);
  size.observe(root);
  return {fit,reset(){
    end();positions.clear();
    for(const name of ['dock','float','tab'])try{localStorage.removeItem(prefix+'pos.'+name);}catch{/* optional */}
    fit();
  },destroy(){
    end();
    if(fitFrame&&typeof cancelAnimationFrame==='function'){cancelAnimationFrame(fitFrame);}
    fitFrame=0;
    if(swallowTimer){clearTimeout(swallowTimer);swallowTimer=undefined;}
    size.disconnect();
    vp?.removeEventListener('resize',scheduleFit);vp?.removeEventListener('scroll',scheduleFit);
    unbindDragListeners();
  }};
}
