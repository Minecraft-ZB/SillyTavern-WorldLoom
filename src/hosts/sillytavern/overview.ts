import { actorMemory, memoryChoices, memoryActions, memoryLabel, memoryProof, type MemoryCommand } from '../../core/index';
import { entityDirectory, factAt, DEFAULT_LIVING_WORLD_MODE, DEFAULT_NARRATIVE_PACING, normalizeLivingWorldMode, normalizePacing, playerIdentitySource, amountText, assetState, debtParties, formatTick, visibleLedger, type CardBridge, type CanonEngine, type Hold, type Holding, type LoreVariantGroup, type NarrativePacing } from '../../core';
import type { MonitorCenter } from './monitor-ui';
import { label, opName, outcome, stopped } from './monitor-model';
import { symbol } from './symbol';
import { choice, remember, floatingPosition } from './overview-position';
import type { AssetReference } from './asset-reference';
import {
  OFFSCREEN_INITIAL_LIMIT,
  buildCharacterPeekData,
  buildOffscreenCast,
  buildPlayerGearSummary,
  resolveCurrentLocation,
  resolveIndirectCast,
  resolvePresentCast,
  type CharacterPeekData,
  type CharacterPresenceStatus,
  type PlayerGearSummary,
} from './overview-cast';

const esc=(s:unknown)=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));

// Ownership alone is insufficient. A container's location applies to all its contents.
export function carried(items:Holding[],player:string){
  const byId=new Map(items.map(x=>[x.id,x]));
  return items.filter(x=>{
    if(x.holder!==player||x.kind==='property')return false;
    let root=x;
    for(let depth=0;root.inside;depth++){
      const box=byId.get(root.inside);
      if(!box||box.holder!==player||depth>=items.length)return false;
      root=box;
    }
    return root.location==='随身';
  }).sort((a,b)=>Number(!!b.slot)-Number(!!a.slot));
}


// This panel is deliberately lazy. Opening a character in blind mode never
// materialises a private title, and a scroll or a repaint never writes a record.
function mountMemoryPanel(box: HTMLDetailsElement, engine: CanonEngine, person:string, refresh:()=>void) {
  const current = engine.current, c = engine.campaign(), epoch = engine.getBindingEpoch();
  if (!current || !c?.uiPreferences?.spoilers || current.index.playerId === person) return;
  const {index, replay} = current;
  const same = () => box.isConnected && engine.current?.replay === replay && c === engine.campaign()
    && c.uiPreferences?.spoilers && epoch === engine.getBindingEpoch();
  box.ontoggle = () => {
    if (!box.open || !same() || box.dataset.ready) return;
    box.dataset.ready='1';
    const view = actorMemory(index), p = view.profile(person), latest = view.latest(person);
    const floors = new Map(c.manifest.map((m,i) => [m.messageId,i]));
    const floor = (id?:string) => id && floors.has(id) ? '第 '+floors.get(id)+' 楼' : '本局记录';
    const options = memoryChoices.map(({label},i) =>
      `<option value="${i}" ${label === memoryLabel(p) ? 'selected' : ''}>${esc(label)}</option>`).join('');
    const profileSource = p.source ? floor(index.state.recordById.get(p.source)?.sourceRefs[0]?.messageId) : p.fromLabel;
    box.insertAdjacentHTML('beforeend',`<div style="overflow-wrap:anywhere;padding:6px 0">
      <div>当前记性 · ${esc(memoryLabel(p))}（${esc(profileSource)}）</div>
      <select aria-label="本局记性" data-memory-ability>${options}</select>
      <button type="button" class="co-peek-mini-btn" data-memory-action="ability">从现在起调整</button>
      <p>只影响这个人在本局的回想。调整记性不会补回已忘的细节。封存可解除，保护只会暂停遗忘。</p>
      ${latest ? `<div>${esc(floor(latest.messageId))} · ${esc(latest.summary)}
        <button type="button" class="co-peek-mini-btn" data-memory-action="undo">撤销这次调整</button></div>` : ''}
      <input type="search" aria-label="按往事标题或楼层搜索" class="text_pole" placeholder="搜往事或楼层" data-memory-search>
      <div data-memory-hits></div><div role="status" data-memory-status></div></div>`);
    const hits = box.querySelector<HTMLElement>('[data-memory-hits]')!;
    const status = box.querySelector<HTMLElement>('[data-memory-status]')!;
    const search = box.querySelector<HTMLInputElement>('[data-memory-search]')!;
    const rows = [...index.state.occurrences.values()].reverse().flatMap(e => {
      const state = view.read(person,e);
      return state ? [{event:e,state,source:floor(e.sourceMessageIds?.[0])}] : [];
    });
    let limit = 8;
    function draw() {
      const q = search.value.trim().toLowerCase();
      const selected = rows.map((r,i)=>({...r,i})).filter(r=>!q || (r.event.title+' '+r.source).toLowerCase().includes(q));
      hits.innerHTML = selected.slice(0,limit).map(({event:e,state:s,source,i})=>{
        const label = {detail:'记得细节',gist:'只剩大意',none:'暂时想不起',blocked:'已封存'}[s.level];
        const btn = (k:keyof typeof memoryActions) => `<button type="button" class="co-peek-mini-btn" data-memory-row="${i}" data-memory-action="${k}">${memoryActions[k]}</button>`;
        return `<div style="padding:7px 0;border-bottom:1px solid #8885"><b>${esc(source)} · ${label}${s.protected?' · 已保护':''}</b>
          <div>${esc(e.title)}</div>${s.block ? btn('release') : btn('block')+
          btn(s.protected?'unprotect':'protect')+(s.level==='detail' && !s.protected ? btn('reinforce') : '')}</div>`;
      }).join('') || '没有可核对的往事';
      if (selected.length > limit) hits.insertAdjacentHTML('beforeend','<button type="button" class="co-peek-mini-btn" data-memory-more>查看更多</button>');
    }
    search.oninput=()=>{limit=8;status.replaceChildren();draw();};
    box.querySelector<HTMLSelectElement>('[data-memory-ability]')!.onchange=()=>status.replaceChildren();
    draw();
    let busy = false;
    box.onclick = async ev => {
      const btn = (ev.target as Element).closest<HTMLButtonElement>('button');
      if (!btn || !same() || busy) return;
      if (btn.hasAttribute('data-memory-more')) { limit+=12; draw(); return; }
      const action = btn.dataset.memoryAction;
      if (!action) return;
      let cmd:MemoryCommand|undefined;
      let text='';
      if (action==='undo' && latest) text = '撤销“'+latest.summary+'”';
      else if (action==='ability') {
        const option=memoryChoices[Number(box.querySelector<HTMLSelectElement>('[data-memory-ability]')!.value)];
        if (!option || option.label===memoryLabel(p)) {status.textContent='请选择不同的记性。'; return;}
        cmd={person,edit:{kind:'ability',profile:option.value}};
        text='从现在起改为'+option.label;
      } else if (Object.hasOwn(memoryActions,action)) {
        const row=rows[Number(btn.dataset.memoryRow)];
        if (!row) return;
        const k=action as keyof typeof memoryActions;
        cmd={person,edit:{kind:'event',event:row.event.occurrenceId,proof:memoryProof(row.event),action:k,
          ...(k==='release'?{target:row.state.block}:{})}};
        text=memoryActions[k]+' · '+row.source+'「'+row.event.title+'」';
      } else return;
      status.innerHTML=esc(index.entityName(person)+' · '+text+'？')+
        '<p>只调整本局记忆，保留原文与其他人的经历。</p><button type="button" class="co-peek-mini-btn" data-memory-apply>确认调整</button> <button type="button" class="co-peek-mini-btn" data-memory-cancel>取消</button>';
      status.querySelector<HTMLButtonElement>('[data-memory-cancel]')!.onclick=ev=>{
        ev.stopPropagation(); status.replaceChildren(); btn.focus();
      };
      status.scrollIntoView({block:'nearest'});
      status.querySelector<HTMLButtonElement>('[data-memory-apply]')!.onclick=async ev=>{
        ev.stopPropagation();
        if (busy || !same() || !btn.isConnected || !(ev.currentTarget as HTMLElement).isConnected) return;
        try {
          busy=true; btn.disabled=true;
          if (cmd) await engine.adjustMemory(replay,cmd);
          else await engine.undoCorrection(latest!.id);
          if (engine.campaign()===c && engine.getBindingEpoch()===epoch) refresh();
        } catch(err) { if (same()) status.textContent=(err as Error).message || '没有确认保存，请先核对存档。'; }
        finally {busy=false;btn.disabled=false;}
      };
    };
  };
}

function snapshot(engine:CanonEngine,bridge?:CardBridge,spoilers=false){
  const c=engine.campaign(),current=engine.current;
  if(!c||!current||current.replay.issue||current.replay.fingerprint!==c.transcriptFingerprint)return;
  const {index,replay}=current,clock=replay.state.clock;
  const profile=c.playerProfiles?.slice().sort((a,b)=>b.rev-a.rev)[0]?.profile;
  const player=profile?.playerId||index.playerId;
  // Only use the chosen interpretation of the latest reply, never people merely mentioned.
  // Resolve the public roster once, including the names shown outside the character drawer.
  const directory = spoilers ? undefined : entityDirectory(index, false, player ?? undefined);
  const visible = (p: { id: string }) => !directory || directory.allowed(p.id);
  const location=resolveCurrentLocation(c,replay,index,directory?.allowed);
  const presentCast=resolvePresentCast(c,replay,index,player)?.filter(visible);
  const indirectCast=resolveIndirectCast(c,replay,index,presentCast,player)?.filter(visible);
  const names=presentCast?.map(p=>p.name);
  const now=engine.storyNow()??clock.lo;
  const offscreen=buildOffscreenCast(engine,c,replay,index,presentCast,player,now,spoilers,indirectCast,directory);
  const [date,time]=formatTick(now,c.binding.originDate).split(' ');
  const rawAssets=assetState(c);
  const assets=visibleLedger(rawAssets,bridge,player,playerIdentitySource(index));
  const receipts=new Map<string,typeof assets.history>();
  const items=new Map(assets.items.map(x=>[x.id,x]));
  for(const r of assets.history)for(const id of r.refs){
    const rows=receipts.get(id)??[];
    rows.push(r);receipts.set(id,rows);
  }
  const playerName=player?(profile?.personaName||index.entityName(player)):'';
  const nameOf=(id:string)=>player&&id===player ? playerName : directory && !directory.allowed(id) ? '未公开' : index.entityName(id)||id;
  const accountMap=new Map(assets.accounts.map(a=>[a.id,a]));
  const bag=player?carried(assets.items,player).map(x=>{
    const history=receipts.get(x.id)??[],first=history[0],last=history.at(-1);
    const where=x.inside?'放在 '+items.get(x.inside)?.name:x.slot?'已装备 · '+x.slot:'随身携带';
    const description=[x.kind==='container'?'容器':'',where,x.owner===player?'本人所有':'借自 '+nameOf(x.owner),
      x.unique?'编号 '+x.unique:''].filter(Boolean).join(' · ');
    return {...x,description,first,last};
  }):[];
  const holds=player?(assets.holds??[]).filter((h:Hold)=>{
    if(h.status!=='open')return false;
    if(h.kind==='money'){
      if(bridge?.money)return false;
      const srcOwner=accountMap.get(h.account)?.owner;
      const destOwner=h.dest?accountMap.get(h.dest)?.owner:undefined;
      return h.owner===player||srcOwner===player||h.target===player||destOwner===player;
    }
    if(bridge?.items)return false;
    return h.owner===player||h.target===player;
  }).map((h:Hold)=>{
    const outgoing=h.owner===player||(h.kind==='money'&&accountMap.get(h.account)?.owner===player);
    const fromLabel=nameOf(h.owner);
    const destPurse=h.kind==='money'&&h.dest?accountMap.get(h.dest):undefined;
    const toLabel=h.counterparty||(destPurse?nameOf(destPurse.owner):h.target?nameOf(h.target):'待定');
    return {
      id:h.id,
      kind:h.kind,
      pill:outgoing?'冻结':'在途',
      value:h.kind==='money'?balance(h.cents):h.name+' × '+h.count,
      unit:h.kind==='money'?h.currency:'',
      route:fromLabel+' → '+toLabel,
      reason:h.reason||'',
    };
  }):[];
  const debts=player&&!bridge?.money?(assets.debts??[]).filter(d=>d.remaining>0).flatMap(d=>{
    const p=debtParties(assets,d,nameOf);
    const isBorrower=p.borrowerId===player,isLender=p.lenderId===player;
    if(!isBorrower&&!isLender)return [];
    const purseName=(isBorrower?accountMap.get(d.to)?.name:accountMap.get(d.from)?.name)||'';
    return [{
      id:d.id,
      direction:(isBorrower?'欠':'借出') as '欠'|'借出',
      counterparty:isBorrower?p.lenderName:p.borrowerName,
      lenderName:p.lenderName,
      borrowerName:p.borrowerName,
      isExternal:p.isExternal,
      currency:p.currency,
      remaining:d.remaining,
      terms:d.terms||'',
      purseName,
    }];
  }):[];
  const order=c.originalOrder,prog=order?engine.originalProgress():null;
  const nextRank=order&&prog&&prog.at<order.ids.length?prog.at+1:undefined;
  const nextId=nextRank?order!.ids[nextRank-1]:undefined;
  const nextTitle=nextId?c.originalLine?.find(r=>r.id===nextId)?.title:undefined;
  const playerGear=buildPlayerGearSummary({
    engine,
    replay,
    index,
    playerId:player,
    nowTick:now,
    spoilers,
    bagItems:bag,
  });
  const gearNotes = (replay.applied?.at(-1)?.interp.gearNotes || []).filter(n => n.player === player);
  const gearFacts = (['equipment', 'carried'] as const).map(slot => {
    if (!player || index.pack?.predicates?.has(slot) || !replay.state.facts?.get) return { slot, values: [] as string[] };
    const f = factAt(replay.state, player, slot, { tick: now });
    return { slot, values: f.known && Array.isArray(f.value) ? f.value : [] };
  });
  return {date,time:(now===clock.lo&&clock.hi!==clock.lo?'约 ':'')+time,names,presentCast,indirectCast,location,offscreen,
    nextBeat:nextRank&&nextTitle?{rank:nextRank,total:order!.ids.length,title:spoilers?nextTitle:'标题已按盲玩隐藏'}:undefined,
    player:player&&playerName,playerId:player,now,rawAssets,campaign:c,replay,index,
    bag,playerGear,gearNotes,gearFacts,wallets:assets.accounts.filter(a=>a.owner===player),holds,debts,issues:assets.issues.length};
}

function indirectBadgeText(mode: 'comms' | 'shadow' | 'nearby'): string {
  return mode === 'comms' ? '通讯' : mode === 'shadow' ? '暗处' : '外围';
}

function presenceBadgeText(status: CharacterPresenceStatus): string {
  switch (status) {
    case 'present': return '在场';
    case 'comms': return '通讯中';
    case 'shadow': return '暗处';
    case 'nearby': return '外围';
    default: return '不在场';
  }
}

type PeekOptions = { spoilers: boolean; thoughtsRevealed: boolean; originDate?: { y: number; m: number; d: number } | null };

function renderThoughts(peek: CharacterPeekData, opts: PeekOptions): string {
  let thoughtsHtml = '<div class="co-peek-empty" data-peek-thoughts-empty>暂无记录的心里话</div>';
  if (peek.hasInnerThoughts && peek.innerThoughts) {
    if (!opts.spoilers && !opts.thoughtsRevealed) {
      thoughtsHtml = `
        <button type="button" class="co-peek-reveal-btn" data-peek-reveal>
          ${symbol('eye')}<span>点击偷看心里话（含内心盘算）</span>
        </button>`;
    } else {
      const mp = peek.innerThoughts.mindPlan;
      const pp = peek.innerThoughts.privatePlan;
      const earlierLabel = mp && mp.isCurrentTurn === false && typeof mp.recordedTick === 'number'
        ? `早前记录 · ${formatTick(mp.recordedTick, opts.originDate ?? null)}`
        : '';
      const voiceText = mp?.innerVoice?.trim() || '';
      const rawHidden = (mp?.hiddenThoughts || []).map((x) => x.trim()).filter(Boolean);
      const fallbackHidden = !voiceText ? rawHidden : [];
      const planHidden = voiceText ? rawHidden : [];
      const hasVoiceLayer = Boolean(voiceText || fallbackHidden.length);
      const hasPlanLayer = Boolean(
        mp?.wants || mp?.move || mp?.next || planHidden.length || mp?.shownCues?.length || pp,
      );
      const voiceLayerHtml = hasVoiceLayer ? `
        <div class="co-peek-voice-layer" data-peek-voice-layer>
          <div class="co-peek-layer-title">${voiceText ? '心里话' : '内心念头'}</div>
          ${voiceText
            ? `<blockquote class="co-peek-voice" data-peek-inner-voice>${esc(voiceText)}</blockquote>`
            : `<blockquote class="co-peek-voice is-fallback" data-peek-inner-voice>${fallbackHidden.map((x) => `<span class="co-peek-voice-line">${esc(x)}</span>`).join('')}</blockquote>`}
        </div>` : '';
      const planLayerHtml = hasPlanLayer ? `
        <div class="co-peek-plan-layer${hasVoiceLayer ? ' has-divider' : ''}" data-peek-plan-layer>
          <div class="co-peek-layer-title">内心盘算</div>
          ${mp ? `
            ${mp.wants ? `<div class="co-peek-kv"><span>本轮想要</span><b>${esc(mp.wants)}</b></div>` : ''}
            ${planHidden.length ? `<div class="co-peek-kv is-stack"><span>暗中判断</span><ul class="co-peek-thought-list">${planHidden.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
            ${mp.move ? `<div class="co-peek-kv"><span>打算怎么应对</span><b>${esc(mp.move)}</b></div>` : ''}
            ${mp.next ? `<div class="co-peek-kv"><span>后续念头</span><b>${esc(mp.next)}</b></div>` : ''}
            ${mp.shownCues.length ? `<div class="co-peek-sub">外显细节：${esc(mp.shownCues.join('；'))}</div>` : ''}
          ` : ''}
          ${pp ? `<div class="co-peek-kv"><span>暗中盘算</span><b>${esc(pp)}</b></div>` : ''}
        </div>` : '';
      thoughtsHtml = `
        <div class="co-peek-thoughts-box" data-peek-thoughts-body>
          <div class="co-peek-thoughts-head">
            <span class="co-peek-thoughts-title">心里话与盘算${opts.spoilers ? ' · 剧透直显' : ' · 已偷看'}${earlierLabel ? `<small class="co-peek-thoughts-time" data-peek-thoughts-time>${esc(earlierLabel)}</small>` : ''}</span>
            ${!opts.spoilers ? '<button type="button" class="co-peek-mini-btn" data-peek-hide-thoughts>收起</button>' : ''}
          </div>
          ${voiceLayerHtml}
          ${planLayerHtml}
        </div>`;
    }
  }
  return thoughtsHtml;
}

export function renderCharacterPeekHtml(
  peek: CharacterPeekData,
  opts: PeekOptions,
): string {
  const wornRows = peek.wornAndEquipped.map((it) => `
    <li class="co-peek-item">
      <div class="co-peek-item-top">
        <span class="co-peek-item-name">${esc(it.name)}</span>
        ${it.badge ? `<em class="co-peek-tag">${esc(it.badge)}</em>` : ''}
        ${it.count > 1 ? `<b class="co-peek-qty">× ${it.count}</b>` : ''}
      </div>
      ${it.detail ? `<div class="co-peek-item-meta">${esc(it.detail)}</div>` : ''}
    </li>`).join('');
  const outfitRows = peek.outfitNotes.map((note) => `
    <li class="co-peek-item co-peek-outfit-note">
      <div class="co-peek-item-top">
        <span class="co-peek-item-name">${esc(note)}</span>
        <em class="co-peek-tag">着装</em>
      </div>
    </li>`).join('');
  const equipFactRows = (peek.equipmentNotes || []).map((note) => `
    <li class="co-peek-item co-peek-equip-note">
      <div class="co-peek-item-top">
        <span class="co-peek-item-name">${esc(note)}</span>
        <em class="co-peek-tag is-equip">装备</em>
      </div>
    </li>`).join('');
  const hasWorn = Boolean(wornRows || outfitRows || equipFactRows);

  const carriedRows = peek.carriedItems.map((it) => `
    <li class="co-peek-item">
      <div class="co-peek-item-top">
        <span class="co-peek-item-name">${esc(it.name)}</span>
        <b class="co-peek-qty">× ${it.count}</b>
      </div>
      ${it.detail ? `<div class="co-peek-item-meta">${esc(it.detail)}</div>` : ''}
    </li>`).join('');
  const carriedFactRows = (peek.carriedNotes || []).map((note) => `
    <li class="co-peek-item co-peek-carried-note">
      <div class="co-peek-item-top">
        <span class="co-peek-item-name">${esc(note)}</span>
        <em class="co-peek-tag is-carried">随身</em>
      </div>
    </li>`).join('');
  const walletRows = peek.wallets.map((w) => `
    <div class="co-peek-wallet">
      <span>${esc(w.name)}</span>
      <strong>${esc(w.amount)}${w.currency ? ` <small>${esc(w.currency)}</small>` : ''}</strong>
    </div>`).join('');
  const hasCarried = Boolean(carriedRows || carriedFactRows || walletRows);

  const rel = peek.relationToPlayer;
  const relHtml = rel ? `
    <div class="co-peek-rel">
      ${rel.address.length ? `<div class="co-peek-kv"><span>对你的称呼</span><b>${esc(rel.address.join('、'))}</b></div>` : ''}
      ${rel.bond ? `<div class="co-peek-kv"><span>关系定位</span><b>${esc(rel.bond)}</b></div>` : ''}
      ${rel.sees ? `<p class="co-peek-prose">${esc(rel.sees)}</p>` : ''}
      ${rel.together ? `<p class="co-peek-sub">${esc(rel.together)}</p>` : ''}
    </div>` : '<div class="co-peek-empty">暂未记录对你的具体印象</div>';

  const pub = peek.publicUpdate;
  const pubHtml = pub ? `
    <div class="co-peek-pub">
      ${pub.publicSummary ? `<p class="co-peek-prose">${esc(pub.publicSummary)}</p>` : ''}
      ${!pub.publicSummary && pub.recentScene ? `<p class="co-peek-sub">近期公开记录：${esc(pub.recentScene)}</p>` : ''}
      ${opts.spoilers && pub.goal ? `<div class="co-peek-kv"><span>当前目标</span><b>${esc(pub.goal)}</b></div>` : ''}
      ${opts.spoilers && pub.progress ? `<div class="co-peek-kv"><span>进展</span><b>${esc(pub.progress)}</b></div>` : ''}
      ${opts.spoilers && pub.nextMove ? `<div class="co-peek-kv"><span>下一步</span><b>${esc(pub.nextMove)}</b></div>` : ''}
    </div>` : '';

  const thoughtsHtml = renderThoughts(peek, opts);

  let loreVariantHtml = '';
  if (peek.loreVariant && peek.loreVariant.options.length >= 2) {
    const lv = peek.loreVariant;
    const variantRef = opts.spoilers ? lv.groupKey : 'current';
    const modeLabel = lv.mode === 'manual' ? '本局锁定' : lv.mode === 'auto' ? '自动匹配' : '原书默认';
    const btns = lv.options
      .map(
        (opt) =>
          `<button type="button" class="co-peek-variant-btn" data-peek-variant-group="${esc(variantRef)}" data-peek-variant-uid="${esc(String(opt.uid))}" aria-pressed="${opt.selected ? 'true' : 'false'}" title="${esc(opt.title)}"><span>${esc(opt.label)}</span>${opt.diskDefault ? '<small class="co-peek-variant-disk">默认</small>' : ''}</button>`,
      )
      .join('');
    const autoBtn =
      lv.mode === 'manual' && lv.groupKind === 'temporal'
        ? `<button type="button" class="co-peek-mini-btn co-peek-variant-auto" data-peek-variant-auto="${esc(variantRef)}" title="取消手动锁定，恢复按本局时间与账本自动选型">恢复自动</button>`
        : '';
    loreVariantHtml = `
      <div class="co-peek-sec co-peek-variant-sec" data-peek-lore-variant="${esc(variantRef)}">
        <div class="co-peek-sec-title co-peek-variant-head">
          <span>${symbol('graph')}世界书形态（仅本局生效）</span>
          <span class="co-peek-variant-badge" data-variant-mode="${esc(lv.mode)}">${esc(modeLabel)}</span>
        </div>
        <div class="co-peek-card co-peek-variant-card">
          <div class="co-peek-variant-reason" data-peek-variant-reason>${esc(lv.reason)}</div>
          <div class="co-peek-variant-pills" role="group" aria-label="${esc(lv.characterName)}世界书形态切换">${btns}</div>
          ${autoBtn ? `<div class="co-peek-variant-foot"><span class="co-peek-variant-book" title="${esc(lv.book)}">${esc(lv.book)}</span>${autoBtn}</div>` : `<div class="co-peek-variant-foot"><span class="co-peek-variant-book" title="${esc(lv.book)}">${esc(lv.book)}</span></div>`}
        </div>
      </div>`;
  }

  return `
    <div class="co-peek-head">
      <button type="button" class="co-peek-back" data-peek-close aria-label="返回本局速览" title="返回速览列表">${symbol('back')}<span>返回</span></button>
      <div class="co-peek-title">
        <strong data-peek-name>${esc(peek.name)}</strong>
        <span class="co-peek-badge" data-present="${peek.present ? '1' : '0'}" data-presence="${esc(peek.presenceStatus)}">${esc(presenceBadgeText(peek.presenceStatus))}</span>
      </div>
    </div>
    <div class="co-peek-body">
      <div class="co-peek-sec">
        <div class="co-peek-sec-title">${symbol('pin')}位置与状态</div>
        <div class="co-peek-card">
          <div class="co-peek-kv"><span>当前位置</span><b data-peek-location>${esc(peek.locationLabel)}</b></div>
          <div class="co-peek-kv"><span>当前状态</span><b data-peek-status>${esc(peek.statusSummary)}</b></div>
        </div>
      </div>
      ${loreVariantHtml}
      <div class="co-peek-sec">
        <div class="co-peek-sec-title">${symbol('assets')}服装与随身物品</div>
        <div class="co-peek-subhead">着装与装备</div>
        ${hasWorn ? `<ul class="co-peek-list" data-peek-worn>${wornRows}${outfitRows}${equipFactRows}</ul>` : '<div class="co-peek-empty" data-peek-worn-empty>暂无记录</div>'}
        <div class="co-peek-subhead">随身物品 / 持有货币</div>
        ${hasCarried ? `${(carriedRows || carriedFactRows) ? `<ul class="co-peek-list" data-peek-carried>${carriedRows}${carriedFactRows}</ul>` : ''}${walletRows ? `<div class="co-peek-wallets" data-peek-wallets>${walletRows}</div>` : ''}` : '<div class="co-peek-empty" data-peek-carried-empty>暂无记录</div>'}
      </div>
      <div class="co-peek-sec">
        <div class="co-peek-sec-title">${symbol('people')}对你的看法与心里话</div>
        ${relHtml}
        ${pubHtml}
        <div class="co-peek-subhead">心里话与暗中盘算</div>
        <div data-peek-thoughts>${thoughtsHtml}</div>
        ${opts.spoilers ? '<details data-peek-memory><summary style="cursor:pointer;padding:10px 0">记性与往事 · 查看和更正</summary></details>' : ''}
      </div>
    </div>
    <div class="co-peek-foot">
      <button type="button" class="co-peek-worldline-btn" data-peek-worldline="${esc(peek.name)}">在世界线中查看完整档案 ↗</button>
    </div>`;
}

function balance(cents:number){
  const [units,fraction]=amountText(cents).split('.');
  return units.replace(/\B(?=(\d{3})+(?!\d))/g,',')+(fraction==='00'?'':'.'+fraction);
}

export type OverviewAssetTarget = { account?: boolean; item?: string; tab?: number; holds?: boolean };
export type OverviewNav = {
  graph?: (opts?: { mode?: 'current' | 'pack'; panel?: 'overview' | 'list' | 'map' | 'pulses' | 'members' | 'nature' | 'relations'; query?: string }) => void;
  order?: () => void;
  leap?: () => void;
  onPacingChange?: (pacing: NarrativePacing) => void;
  getLoreVariantGroups?: () => readonly LoreVariantGroup[];
  warmLoreVariantGroups?: () => Promise<readonly LoreVariantGroup[]>;
  onSelectLoreVariant?: (groupKey: string, selection: string | 'auto') => Promise<void> | void;
};

// Chromium can consume the first click after a fling to settle scrolling.
// Handle only short, stationary touches on local navigation buttons. Keep
// native scrolling, pinch, long press, keyboard, mouse and dragging intact.
function bindOverviewTaps(root: HTMLElement) {
  let tapping = false;
  const selector = 'button:is([data-peek-close],[data-peek-reveal],[data-peek-hide-thoughts],[data-cast-id],[data-open],[data-hide])';
  let tap: { button: HTMLButtonElement; id: number; x: number; y: number; time: number } | undefined;
  const cancel = () => { tap = undefined; };
  const moved = (t: Touch) => !tap || t.identifier !== tap.id || Math.hypot(t.clientX-tap.x,t.clientY-tap.y) > 8;
  root.addEventListener('touchstart', e => {
    cancel();
    if (e.touches.length !== 1) return;
    const button = (e.target as Element).closest<HTMLButtonElement>(selector);
    const t = e.touches[0];
    if (button) tap = { button, id:t.identifier, x:t.clientX, y:t.clientY, time:e.timeStamp };
  }, {passive:true});
  root.addEventListener('touchmove', e => {
    if (tap && (e.touches.length !== 1 || moved(e.touches[0]))) cancel();
  }, {passive:true});
  root.addEventListener('touchcancel', cancel, {passive:true});
  root.addEventListener('touchend', e => {
    const t = e.changedTouches[0];
    const candidate = tap;
    const valid = candidate && !e.touches.length && t && !moved(t) && e.timeStamp-candidate.time < 500;
    cancel();
    if (!candidate || !valid || !e.cancelable || e.defaultPrevented || !candidate.button.isConnected) return;
    if (!candidate.button.contains(document.elementFromPoint(t.clientX,t.clientY))) return;
    e.preventDefault(); // suppress this touch's delayed synthetic click
    tapping = true;
    try { candidate.button.click(); } finally { tapping = false; }
  }, {passive:false});
  return () => tapping;
}

export function mountOverview(engine:CanonEngine,assets:(target?:OverviewAssetTarget)=>void,read?:()=>CardBridge|undefined,openBridge?:()=>void,
  reference?:()=>AssetReference|undefined,
  nav?:OverviewNav){
  const root=document.createElement('aside');
  root.id='ce-overview';
  root.hidden=true;
  root.setAttribute('aria-label','本局速览');
  root.innerHTML=`
    <button type="button" class="co-tab" data-open aria-label="展开本局速览" title="点击展开，拖动可移动">${symbol('overview')}速览</button>
    <div class="co-head"><b title="拖动标题栏移动">${symbol('grip')}本局速览</b>
      <button type="button" data-reset aria-label="复位悬浮窗" title="恢复默认位置">${symbol('refresh')}</button>
      <button type="button" data-hide aria-label="收起为悬浮小窗" title="收成侧边小窗（如需彻底关闭，请从「世界织机」菜单切换悬浮窗开关）">${symbol('close')}<span class="co-hide-lbl">收起</span></button></div>
    <div class="co-scroll">
      <section class="co-clock" role="button" tabindex="0" data-clock-jump title="点击打开世界线">
        <div class="co-clock-top">
          <div><span>${symbol('clock')}剧情时间</span><strong data-time></strong></div>
          <div><b data-date></b><small data-local></small></div>
        </div>
        <div class="co-loc-row">
          <button type="button" class="co-loc-btn" data-loc-jump title="当前尚未记录场景地点" disabled>${symbol('pin')}<span class="co-loc-label" data-location>暂未定位</span>${symbol('arrow')}</button>
        </div>
      </section>
      <div class="co-quick-bar">
        <button type="button" class="co-dock-btn" data-act="quick-dock" title="推进到下一件有事发生">⏩ 下一事件</button>
        <select class="co-pacing-sel" data-act="pacing-select" aria-label="叙事节奏" title="切换本局叙事节奏">
          <option value="slow">慢镜</option>
          <option value="episodic">剧集</option>
          <option value="chapter">章节</option>
        </select>
      </div>
      <div class="co-pulse-wrap" data-pulses-pill hidden><button type="button" class="co-pulse-pill" data-act="open-pulses" title="查看世界线 → 风闻"><span class="co-pulse-dot" aria-hidden="true"></span><span class="co-pulse-text"></span>${symbol('arrow')}</button></div>
      <section data-next-beat hidden><button type="button" class="co-link" data-order>${symbol('clock')}下一幕<small data-beat-rank></small>${symbol('arrow')}</button>
        <div class="co-beat-title"></div></section>
      <section><button type="button" class="co-link" data-monitor>${symbol('monitor')}模型请求<small>运行监控</small>${symbol('arrow')}</button>
        <div class="co-run"><div class="co-status"><b role="status"></b><time></time></div>
          <div class="co-phases"></div><div class="co-calls"></div></div></section>
      <section class="co-cast-sec"><div class="co-label">${symbol('people')}在场角色<small data-count></small></div><div class="co-cast"></div>
        <details class="co-offscreen" data-offscreen hidden><summary>${symbol('arrow')}<span data-offscreen-label>不在场角色（0 人）</span></summary><div class="co-offscreen-list"></div></details></section>
      <section data-card hidden><button type="button" class="co-link" data-bridge>${symbol('graph')}原卡状态<small></small>${symbol('arrow')}</button><div class="co-variables"></div></section>
      <section><button type="button" class="co-link" data-money>${symbol('wallet')}持有货币<small>账户</small>${symbol('arrow')}</button>
        <div class="co-money"></div></section>
      <section data-debts hidden><button type="button" class="co-link" data-debts-jump>${symbol('prompts')}借贷往来<small data-debts-count></small>${symbol('arrow')}</button>
        <div class="co-debts"></div></section>
      <section data-holds hidden><button type="button" class="co-link" data-holds-jump>${symbol('clock')}待收 / 暂扣<small data-holds-count></small>${symbol('arrow')}</button>
        <div class="co-holds"></div></section>
      <section><button type="button" class="co-link" data-assets>${symbol('assets')}玩家背包<small>本局资产</small>${symbol('arrow')}</button>
        <div class="co-owner"></div><div class="co-player-gear" data-player-gear hidden></div><div class="co-bag"></div></section>
    </div>
    <div class="co-peek" data-peek hidden role="region" aria-label="角色速览档案"></div>`;
  const el=(sel:string)=>root.querySelector<HTMLElement>(sel)!;
  // All panel commands have local handlers. Do not run the host's delegated
  // click selectors against every ancestor of a nested chip or thought.
  root.addEventListener('click', e => e.stopPropagation());
  const isTouchTap=bindOverviewTaps(root);
  document.body.append(root);
  const position=floatingPosition(root);
  let center:MonitorCenter|undefined,off:(()=>void)|undefined;
  let enabled=choice('visible',false),wide=false,frame=0,layoutFrame=0;
  let timer:ReturnType<typeof setInterval>|undefined;
  let minuteTimer:ReturnType<typeof setTimeout>|undefined;
  let postSceneTimer:ReturnType<typeof setTimeout>|undefined;
  let wasLiveRun=false;
  let lastLayoutWinW=-1,lastLayoutWinH=-1,lastAnchorW=-1;
  let previous:typeof engine.current,revision:number|undefined,dirty=true;
  const folded={dock:choice('collapsed',false),float:choice('compact',true)};
  function fold(value:boolean){
    folded[wide?'dock':'float']=value;
    remember(wide?'collapsed':'compact',value);
  }
  function tick(){
    const e=center?.latest;
    const nextTime=e?(()=>{
      const sec=Math.max(0,Math.floor(((e.ended??Date.now())-e.started)/1000));
      return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');
    })():'';
    const timeEl=el('time');
    if(timeEl.textContent!==nextTime)timeEl.textContent=nextTime;
    const local='本地 '+new Date().toTimeString().slice(0,5);
    const localEl=el('[data-local]');
    if(localEl.textContent!==local)localEl.textContent=local;
  }
  function clearClockTimers(){
    if(timer!==undefined){clearInterval(timer);timer=undefined;}
    if(minuteTimer!==undefined){clearTimeout(minuteTimer);minuteTimer=undefined;}
  }
  function clearPostSceneTimer(){
    if(postSceneTimer!==undefined){clearTimeout(postSceneTimer);postSceneTimer=undefined;}
  }
  function schedulePostSceneCheck(){
    if(!read&&!reference)return;
    clearPostSceneTimer();
    postSceneTimer=setTimeout(()=>{
      postSceneTimer=undefined;
      if(!center||root.hidden||root.dataset.mode==='tab'||document.hidden)return;
      scene(true);
    },1500);
  }
  function scheduleMinuteTick(){
    if(minuteTimer!==undefined){clearTimeout(minuteTimer);minuteTimer=undefined;}
    if(!center||root.hidden||root.dataset.mode==='tab'||document.hidden)return;
    const wait=Math.max(1000,60000-(Date.now()%60000)+50);
    minuteTimer=setTimeout(()=>{
      minuteTimer=undefined;
      if(!center||root.hidden||root.dataset.mode==='tab'||document.hidden)return;
      tick();
      if(!center.latest||center.latest.ended)scheduleMinuteTick();
    },wait);
  }
  function syncClockTimers(){
    if(!center||root.hidden||root.dataset.mode==='tab'||document.hidden){
      clearClockTimers();
      return;
    }
    const running=Boolean(center.latest&&!center.latest.ended);
    if(running){
      if(minuteTimer!==undefined){clearTimeout(minuteTimer);minuteTimer=undefined;}
      if(timer===undefined){
        timer=setInterval(()=>{
          if(!center||root.hidden||root.dataset.mode==='tab'||document.hidden){clearClockTimers();return;}
          tick();
          if(!center.latest||center.latest.ended)syncClockTimers();
        },1000);
      }
    }else{
      if(timer!==undefined){clearInterval(timer);timer=undefined;}
      if(minuteTimer===undefined)scheduleMinuteTick();
    }
  }
  function progress(m:MonitorCenter){
    const e=m.latest,run=el('.co-run'),live=Boolean(e&&!e.ended);
    const finishedTurn=wasLiveRun&&!live;
    wasLiveRun=live;
    run.dataset.state=!e?'idle':live?'busy':stopped(e)?'failed':m.needsAttention?'issue':'done';
    const title=!e?'等待本局请求':live?m.liveLabel()||opName(e.op):opName(e.op)+' · '+outcome(e);
    if(el('[role=status]').textContent!==title)el('[role=status]').textContent=title;
    const stages=m.stages();
    if(el('.co-phases').innerHTML!==stages)el('.co-phases').innerHTML=stages;
    const calls=e?.calls??[],pending=live?calls.filter(c=>c.ms==null):[];
    const rows=[...new Set(pending.map(c=>label(c.key)))];
    const info=calls.length?(pending.length?pending.length+' 路进行中 · ':'')+'已发出 '+calls.length+' 次请求':
      live?'暂未发出请求':'本次未记录模型请求';
    const callsText=!e?'':info+(rows.length?'\n'+rows.join('、'):'');
    const callsEl=el('.co-calls');
    if(callsEl.textContent!==callsText)callsEl.textContent=callsText;
    tick();
    syncClockTimers();
    if(finishedTurn)schedulePostSceneCheck();
  }
  let bridgeStamp:string|undefined;
  let currentLocQuery='';
  let peekEntityId:string|null=null;
  let peekThoughtsRevealed=false;
  let previousSpoilers=false;
  let activePeek: CharacterPeekData | undefined;
  let offscreenExpandedAll=false;
  let savedScrollTop=0;
  let latestSnap:ReturnType<typeof snapshot>|undefined;
  function closePeek(restoreFocus=false){
    if(!peekEntityId&&!root.dataset.peekOpen)return;
    peekEntityId=null;peekThoughtsRevealed=false;activePeek=undefined;
    delete root.dataset.peekOpen;
    const peekEl=el('[data-peek]');
    peekEl.hidden=true;
    peekEl.replaceChildren();
    if(savedScrollTop>0)el('.co-scroll').scrollTop=savedScrollTop;
    if(restoreFocus&&!isTouchTap())el('[data-hide]')?.focus?.({preventScroll:true});
  }
  let peekWarmAttempted = false;
  function renderPeek(){
    if(!peekEntityId||!latestSnap){closePeek();return;}
    const spoilers=!!latestSnap.campaign.uiPreferences?.spoilers;
    const present=Boolean(latestSnap.presentCast?.some(p=>p.id===peekEntityId));
    const indirectHit=latestSnap.indirectCast?.find(p=>p.id===peekEntityId);
    const presenceStatus:CharacterPresenceStatus=present?'present':indirectHit?indirectHit.mode:'offscreen';
    const variantGroups=nav?.getLoreVariantGroups?.();
    if((!variantGroups||!variantGroups.length)&&!peekWarmAttempted&&nav?.warmLoreVariantGroups){
      peekWarmAttempted=true;
      void nav.warmLoreVariantGroups().then(gs=>{if(gs.length&&peekEntityId)renderPeek();}).catch(()=>undefined);
    }
    const peek=buildCharacterPeekData({
      engine,
      campaign:latestSnap.campaign,
      replay:latestSnap.replay,
      index:latestSnap.index,
      entityId:peekEntityId,
      present,
      presenceStatus,
      currentLocation:latestSnap.location,
      player:latestSnap.playerId,
      nowTick:latestSnap.now,
      spoilers,
      assets:latestSnap.rawAssets,
      agendas:latestSnap.offscreen.agendas,
      loreVariantGroups:variantGroups,
    });
    const peekEl=el('[data-peek]');
    activePeek=peek;
    const prevPeekScroll=peekEl.querySelector<HTMLElement>('.co-peek-body')?.scrollTop||0;
    peekEl.innerHTML=renderCharacterPeekHtml(peek,{spoilers,thoughtsRevealed:peekThoughtsRevealed,originDate:latestSnap.campaign.binding?.originDate??null});
    const panel=peekEl.querySelector<HTMLDetailsElement>('[data-peek-memory]');
    if (panel && peekEntityId && spoilers && typeof engine.getBindingEpoch === "function") {
      const id=peekEntityId;
      if(id===latestSnap.playerId) panel.remove();
      else mountMemoryPanel(panel,engine,id,()=>{
        if (peekEntityId!==id) return;
        dirty=true;scene();
        const next=peekEl.querySelector<HTMLDetailsElement>('[data-peek-memory]');
        if (next) next.open=true;
      });
    }
    peekEl.hidden=false;
    root.dataset.peekOpen='1';
    const nextPeekBody=peekEl.querySelector<HTMLElement>('.co-peek-body');
    if(nextPeekBody&&prevPeekScroll>0)nextPeekBody.scrollTop=prevPeekScroll;
  }
  function toggleThoughts(reveal:boolean) {
    if (!activePeek || !latestSnap || !peekEntityId) return;
    if (latestSnap.campaign !== engine.campaign() || latestSnap.replay !== engine.current?.replay) {
      closePeek();dirty=true;schedule();return;
    }
    const section=el('[data-peek-thoughts]');
    peekThoughtsRevealed=reveal;
    if (!section) {renderPeek();return;}
    // The concealed DOM contains no private text. Reuse only this open drawer's
    // snapshot and leave the scrolling container and its siblings in place.
    section.innerHTML=renderThoughts(activePeek,{
      spoilers:!!latestSnap.campaign.uiPreferences?.spoilers, thoughtsRevealed:reveal,
      originDate:latestSnap.campaign.binding?.originDate??null,
    });
    if(!isTouchTap())section.querySelector<HTMLElement>(reveal?'[data-peek-hide-thoughts]':'[data-peek-reveal]')?.focus?.({preventScroll:true});
    if(reveal) section.scrollIntoView?.({block:'nearest',behavior:'instant'});
  }
  function openPeek(entityId:string){
    if(!entityId)return;
    if(!peekEntityId)savedScrollTop=el('.co-scroll').scrollTop||0;
    peekEntityId=entityId;
    peekThoughtsRevealed=false;
    if(!latestSnap || latestSnap.campaign!==engine.campaign() || latestSnap.replay!==engine.current?.replay){
      dirty=true;scene(); // scene renders the drawer from the new snapshot.
    } else renderPeek();
    if(!isTouchTap())el('[data-peek] [data-peek-close]')?.focus?.({preventScroll:true});
  }
  let gearUndo: { replay: NonNullable<ReturnType<typeof snapshot>>['replay']; id: string; label: string } | null = null;
  let correctingGear = false;
  function scene(fromPostCheck=false){
    const current=engine.current,camp=engine.campaign(),rev=camp?.revision;
    const bridge=read?.();
    // Re-check the selected reply when a turn advances or completes. Card
    // scripts can finish writing their per-reply variables shortly after render.
    const ref=current&&(!bridge?.money||!bridge?.items)?reference?.():undefined;
    const pacing=normalizePacing(engine.pacing?.()??DEFAULT_NARRATIVE_PACING);
    const spoilers=!!camp?.uiPreferences?.spoilers;
    if(!spoilers&&previousSpoilers)closePeek();
    previousSpoilers=spoilers;
    const nowTick=engine.storyNow?.()??current?.replay.state.clock.lo;
    const lwMode=normalizeLivingWorldMode(engine.livingWorldMode?.()??DEFAULT_LIVING_WORLD_MODE);
    const lwNsfw=!!(engine.nsfwMode?.()??camp?.nsfwMode);
    const lwUnread=(()=>{try{return engine.livingWorldUnreadCount?.()??0;}catch{return 0;}})();
    const lwRev=(()=>{try{return engine.livingWorldRevision?.()??'';}catch{return '';}})();
    const stamp=JSON.stringify([bridge?.stamp,camp?.assetJournal?.length,ref?.floor,ref?.swipe,ref?.limited,ref?.wallets,ref?.items,pacing,spoilers,nowTick,camp?.enabled,lwRev,lwUnread,lwNsfw,lwMode,camp?.livingWorld?.batches?.length,current?.replay.fingerprint,offscreenExpandedAll]);
    if(!dirty&&current===previous&&rev===revision&&bridgeStamp===stamp)return;
    const advancedTurn=previous!==null&&current!==previous;
    bridgeStamp=stamp;
    const data=snapshot(engine,bridge,spoilers);
    latestSnap=data;
    const dockBtn=el('.co-dock-btn') as HTMLButtonElement;
    let dockTip='推进到下一件有事发生';
    try{
      const dock=engine.nextDock?.(spoilers);
      if(dock?.primary){
        const targetClock=formatTick(dock.primary.tick,camp?.binding?.originDate??null).replace(/ \(D-?\d+\)$/,'');
        dockTip=`⏩ ${dock.primary.label} · ${targetClock}`;
      }
    }catch{/* keep default dock tooltip */}
    dockBtn.title=dockTip;
    dockBtn.disabled=!!(camp&&camp.enabled===false);
    const pacingSel=el('.co-pacing-sel') as HTMLSelectElement;
    if(pacingSel.value!==pacing)pacingSel.value=pacing;
    pacingSel.disabled=!camp;
    const showPulse=!!(camp?.enabled&&lwUnread>0&&!lwNsfw&&lwMode!=='off');
    el('[data-pulses-pill]').hidden=!showPulse;
    el('.co-pulse-text').textContent=showPulse?`${lwUnread} 条新风闻`:'';
    el('[data-card]').hidden=!bridge;
    el('[data-bridge] small').textContent=bridge&&bridge.floor>=0?'#'+bridge.floor+' · 回复 '+(bridge.swipe+1):'';
    el('.co-variables').innerHTML=bridge?.rows.map(r=>`<div><small>${esc(r.label)}</small><div>${esc(r.value??'本条缺失')}</div></div>`).join('')||'';
    el('.co-money').parentElement!.hidden=!!bridge?.money;
    el('.co-bag').parentElement!.hidden=!!bridge?.items;
    previous=current;revision=rev;dirty=false;
    el('[data-date]').textContent=data?.date||'核对中';
    el('[data-time]').textContent=data?.time||'--:--';
    const locBtn=el('[data-loc-jump]') as HTMLButtonElement;
    const loc=data?.location;
    currentLocQuery=loc?.located?loc.query:'';
    el('[data-location]').textContent=loc?loc.label:'暂未定位';
    locBtn.disabled=!loc?.located;
    locBtn.title=loc?.located?`点击在世界线中筛选「${loc.label}」相关事件`:'当前尚未记录场景地点';
    const beatBox=el('[data-next-beat]');
    el('.co-beat-title').textContent='';
    beatBox.hidden=!data?.nextBeat;
    if(data?.nextBeat){
      el('[data-beat-rank]').textContent='第 '+data.nextBeat.rank+' / '+data.nextBeat.total+' 幕';
      el('.co-beat-title').textContent=data.nextBeat.title;
    }
    const indirectList=data?.indirectCast??[];
    const presentList=data?.presentCast;
    el('[data-count]').textContent=indirectList.length
      ?`在场 ${presentList?.length??0} · 间接 ${indirectList.length}`
      :presentList?`同行 ${presentList.length} 人`:'';
    const directChips=(presentList??[]).map(p=>'<button type="button" class="co-cast-chip" data-cast="'+esc(p.name)+'" data-cast-id="'+esc(p.id)+'" data-cast-present="1" title="点击查看 '+esc(p.name)+' 速览档案">'+esc(p.name)+'</button>');
    const indirectChips=indirectList.map(p=>`<button type="button" class="co-cast-chip is-indirect" data-cast="${esc(p.name)}" data-cast-id="${esc(p.id)}" data-cast-present="0" data-cast-indirect="${esc(p.mode)}" title="点击查看 ${esc(p.name)} 速览档案（${esc(presenceBadgeText(p.mode))}）"><span>${esc(p.name)}</span><em class="co-cast-badge" data-indirect-mode="${esc(p.mode)}">${esc(indirectBadgeText(p.mode))}</em></button>`);
    el('.co-cast').innerHTML=(directChips.length||indirectChips.length)?[...directChips,...indirectChips].join(''):
      presentList?'当前只有玩家':'本轮尚未确认';
    const offDetails=el('[data-offscreen]') as HTMLDetailsElement;
    const offTotal=data?.offscreen.total??0;
    const offItems=data?.offscreen.items??[];
    offDetails.hidden=offTotal===0;
    el('[data-offscreen-label]').textContent=`不在场角色（${offTotal} 人）`;
    if(offTotal>0){
      const shown=offscreenExpandedAll?offItems:offItems.slice(0,OFFSCREEN_INITIAL_LIMIT);
      const restInList=offItems.length-shown.length;
      const rowsHtml=shown.map(p=>`<button type="button" class="co-off-row" data-cast="${esc(p.name)}" data-cast-id="${esc(p.id)}" data-cast-present="0" title="点击查看 ${esc(p.name)} 速览档案"><span class="co-off-name">${esc(p.name)}</span>${p.location?`<span class="co-off-loc">${esc(p.location)}</span>`:''}${p.status?`<span class="co-off-stat">${esc(p.status)}</span>`:''}</button>`).join('');
      const moreBtn=restInList>0?`<button type="button" class="co-off-more" data-offscreen-more>展开其余 ${restInList} 人</button>`:'';
      const worldBtn=(offTotal>shown.length||offscreenExpandedAll)?`<button type="button" class="co-off-more" data-offscreen-worldline>在世界线查看全部 ${offTotal} 位角色 ↗</button>`:'';
      el('.co-offscreen-list').innerHTML=rowsHtml+(moreBtn||worldBtn?`<div class="co-off-actions">${moreBtn}${worldBtn}</div>`:'');
    }else{
      el('.co-offscreen-list').replaceChildren();
    }
    // A display fallback per empty category. Never combine balances or
    // duplicate items already managed by the engine or the explicit bridge.
    const cardMoney=data?.player&&!bridge?.money&&!data.wallets.length&&ref?.wallets.length;
    const cardItems=data?.player&&!bridge?.items&&!data.bag.length&&ref?.items.length;
    const source='原卡只读 · #'+ref?.floor;
    el('.co-owner').textContent=!data?'正在核对本局记录':!data.player?'尚未绑定玩家':data.player+' · 正式登记 '+data.bag.length+' 项 · 剧情清单 '+(data.playerGear.carried.length+(data.playerGear.inferredEquipment?.length||0))+' 项'+(data.issues?' · 有记录待核对':'');
    if(cardItems)el('.co-owner').textContent=source+' · '+(ref?.limited?'已列出 ':'')+cardItems+' 种物品';
    el('.co-money').innerHTML=data?.wallets.length?data.wallets.map(a=>
      '<div><span>'+esc(a.name)+'</span><strong>'+balance(a.cents)+' <small>'+esc(a.currency)+'</small></strong></div>').join(''):
      cardMoney?esc(source)+ref!.wallets.map(w=>'<div><span>'+esc(w.name)+'</span><strong>'+esc(w.tag)+'</strong></div>').join(''):
      data?.player?'未登记账户，余额未知':'等待本局账户';
    const activeDebts=data?.debts??[];
    el('[data-debts]').hidden=!activeDebts.length||!!bridge?.money;
    el('[data-debts-count]').textContent=activeDebts.length?activeDebts.length+' 笔':'';
    const expandedDebts=new Set([...root.querySelectorAll<HTMLDetailsElement>('.co-debts details[open]')].map(d=>d.dataset.debt));
    el('.co-debts').innerHTML=activeDebts.length?activeDebts.map(d=>{
      const partyMeta=d.direction==='欠'?'借款方 '+d.borrowerName+' → 出借方 '+d.lenderName:'出借方 '+d.lenderName+' → 借款方 '+d.borrowerName;
      const meta=[partyMeta,d.purseName?'账户 '+d.purseName:'',d.isExternal?'外部往来':''].filter(Boolean).join(' · ');
      return `<details data-debt="${esc(d.id)}" ${expandedDebts.has(d.id)?'open':''}>
        <summary>${symbol('arrow')}<span class="co-debt-main"><em class="co-debt-dir" data-dir="${d.direction==='欠'?'owe':'lend'}">${d.direction}</em><span class="co-debt-who">${esc(d.counterparty)}</span>${d.isExternal?'<i class="co-badge-ext">外部</i>':''}${d.terms?'<i class="co-badge-terms">含条款</i>':''}</span><b>${balance(d.remaining)}${d.currency?' <small>'+esc(d.currency)+'</small>':''}</b></summary>
        <div><p class="co-debt-meta">${esc(meta)}</p>${d.terms?'<p class="co-debt-terms">'+esc(d.terms)+'</p>':'<p class="co-debt-empty">无附加条款</p>'}<button type="button" data-debt-open="${esc(d.id)}">前往借贷管理</button></div></details>`;
    }).join(''):'';
    const activeHolds=data?.holds??[];
    el('[data-holds]').hidden=!activeHolds.length||(!!bridge?.money&&!!bridge?.items);
    el('[data-holds-count]').textContent=activeHolds.length?activeHolds.length+' 项':'';
    el('.co-holds').innerHTML=activeHolds.length?activeHolds.slice(0,3).map(h=>
      `<div class="co-hold-row"><div class="co-hold-top"><span class="co-hold-pill">${esc(h.pill)}</span><strong class="co-hold-val">${esc(h.value)}${h.unit?' <small>'+esc(h.unit)+'</small>':''}</strong></div><div class="co-hold-route">${esc(h.route)}</div>${h.reason?'<small class="co-hold-reason">'+esc(h.reason)+'</small>':''}</div>`
    ).join('')+(activeHolds.length>3?`<div class="co-holds-more">其余 ${activeHolds.length-3} 项，点标题处理</div>`:''):'';
    const renderPlayerGear = (g?: PlayerGearSummary) => {
      const box = el('[data-player-gear]');
      if (gearUndo && data?.replay !== gearUndo.replay) gearUndo = null;
      const undo = gearUndo && data && data.campaign.manualRecords?.at(-1)?.record.correction?.id === gearUndo.id ? gearUndo : null;
      if (!g || !data || (!g.hasAny && !data.gearNotes.length && !undo)) {
        box.hidden = true;
        box.replaceChildren();
        return;
      }
      const rows: string[] = [];
      if (g.outfit.length) rows.push(`<div class="co-gear-row"><span class="co-gear-k">着装</span><span class="co-gear-v">${esc(g.outfit.join('；'))}</span></div>`);
      const pills = (items: string[], slot: 'equipment' | 'carried') => items.map(item => {
        const values = data.gearFacts.find(f => f.slot === slot)?.values || [];
        const pos = values.indexOf(item);
        const klass = 'co-gear-pill' + (slot === 'equipment' ? ' is-equip' : '');
        if (pos < 0 || !data.campaign.enabled) return '<em class="' + klass + '">' + esc(item) + '</em>';
        return '<button type="button" class="' + klass + '" data-gear-remove="' + pos + '" data-slot="' + slot +
          '" aria-label="核对并移除' + esc(item) + '">' + esc(item) + ' ×</button>';
      }).join('');
      const row = (label: string, content: string) => rows.push('<div class="co-gear-row"><span class="co-gear-k">' + label +
        '</span><span class="co-gear-v">' + content + '</span></div>');
      if (g.inferredEquipment?.length) row('装备', pills(g.inferredEquipment, 'equipment'));
      if (g.carried.length) row('随身', pills(g.carried, 'carried'));
      for (const note of data.gearNotes) {
        row(note.kind === 'care' ? '本轮护理' : note.kind === 'offered' ? '递出待接' : '归属待核对', esc(note.item));
      }
      if (undo) row('已移除', esc(undo.label) + '<button type="button" data-gear-undo>撤销</button>');
      box.innerHTML = '<div class="co-gear-title">当前装束与装备 · 剧情推断与手动修正</div>' + rows.join('') +
        '<small>仅供核对，不会登记资产。点 × 可预览移除。</small><div data-gear-preview role="status"></div>';
      let pending: { slot: 'carried' | 'equipment'; item: string } | undefined;
      box.onclick = async e => {
        const button = (e.target as Element).closest<HTMLButtonElement>('button');
        if (!button || correctingGear || !data.playerId || data.replay !== engine.current?.replay || engine.campaign() !== data.campaign) return;
        const preview = box.querySelector<HTMLElement>('[data-gear-preview]')!;
        if (button.hasAttribute('data-gear-cancel')) {
          pending = undefined;
          preview.replaceChildren();
          return;
        }
        const fact = data.gearFacts.find(f => f.slot === button.dataset.slot);
        const item = fact?.values[Number(button.dataset.gearRemove)];
        if (fact && item) {
          pending = { slot: fact.slot, item };
          preview.innerHTML = '<p>只从剧情清单移除「' + esc(item) + '」？正式账本和原文不会改变。</p>' +
            '<button type="button" data-gear-cancel>取消</button> <button type="button" data-gear-apply>确认移除</button>';
          preview.scrollIntoView({ block: 'nearest' });
          return;
        }
        try {
          correctingGear = true;
          if (button.hasAttribute('data-gear-undo') && undo) {
            await engine.undoGearRemoval(data.replay, undo.id);
            gearUndo = null;
          } else if (pending && button.hasAttribute('data-gear-apply')) {
            const id = await engine.removeGearItem(data.replay, data.playerId, pending.slot, pending.item);
            if (id && engine.campaign() === data.campaign && engine.current) {
              gearUndo = { replay: engine.current.replay, id, label: pending.item };
            }
          }
          dirty = true;
          scene();
        } catch (e) {
          pending = undefined;
          preview.textContent = (e as Error).message || '操作没有完成，请核对本局存档状态。';
        } finally {
          correctingGear = false;
        }
      };
      box.hidden = false;
    };
    renderPlayerGear(data?.playerGear);
    const expanded=new Set([...root.querySelectorAll<HTMLDetailsElement>('.co-bag details[open]')].map(d=>d.dataset.item));
    el('.co-bag').innerHTML=data?.bag.length?data.bag.map(x=>{
      const note=x.first?.note;
      const evidence=x.first?'登记于 #'+x.first.floor+(note?' · '+note:''):'';
      const latest=x.last&&x.last!==x.first?'最近变动 #'+x.last.floor+' · '+x.last.text+(x.last.note?' · '+x.last.note:''):'';
      return `<details data-item="${esc(x.id)}" ${expanded.has(x.id)?'open':''}>
        <summary>${symbol('arrow')}<span>${esc(x.name)}</span>${x.slot?'<em>'+esc(x.slot)+'</em>':''}<b>× ${x.count}</b></summary>
        <div><b>${esc(x.condition||x.description)}</b>
        ${x.condition?'<p>'+esc(x.description)+'</p>':''}
        ${evidence?'<p>'+esc(evidence)+'</p>':''}${latest?'<p>'+esc(latest)+'</p>':''}
        <button type="button" data-describe="${esc(x.id)}">${x.condition?'编辑说明与状态':'补充物品说明'}</button></div></details>`;
    }).join(''):cardItems?ref!.items.map((x,i)=>{
      const key='card:'+ref!.floor+':'+ref!.swipe+':'+i+':'+x.name;
      return `<details data-item="${esc(key)}" ${expanded.has(key)?'open':''}>
        <summary>${symbol('arrow')}<span>${esc(x.name)}</span><b>${esc(x.tag)}</b></summary>
        <div>${esc(x.detail||'原卡未提供说明')}</div></details>`;
    }).join(''):data?.player?(data.playerGear?.hasAny?'':'暂无随身物品'):'';
    if(peekEntityId){
      if(data)renderPeek();else closePeek();
    }
    if(advancedTurn&&!fromPostCheck)schedulePostSceneCheck();
  }
  function paint(){
    frame=0;
    if(!center||root.hidden||root.dataset.mode==='tab'||document.hidden){clearClockTimers();return;}
    progress(center);
    scene();
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(paint);}
  function stop(){
    if(frame)cancelAnimationFrame(frame);
    frame=0;
    clearClockTimers();
    clearPostSceneTimer();
  }
  const anchor=document.getElementById('sheld')||document.getElementById('canon-engine-status');
  function layout(){
    // Read host geometry before changing mode. A phone never docks beside the chat.
    lastLayoutWinW=innerWidth;
    lastLayoutWinH=innerHeight;
    const canDock=innerWidth>=1024&&innerHeight>=540;
    const anchorRect=canDock?anchor?.getBoundingClientRect():undefined;
    if(anchorRect&&Number.isFinite(anchorRect.width))lastAnchorW=Math.round(anchorRect.width);
    const form=canDock||folded.float?document.getElementById('send_form')?.getBoundingClientRect():undefined;
    const room=canDock?Math.floor(document.documentElement.clientWidth-Math.max(anchorRect?.right??innerWidth,form?.right??0)-32):0;
    wide=room>=258;
    const size=wide?'dock':'float';
    const mode=folded[size]?'tab':size;
    if(root.dataset.mode!==mode)root.dataset.mode=mode;
    if(root.dataset.room!==String(room))root.dataset.room=String(room);
    if(root.hidden!==(!center||!enabled))root.hidden=!center||!enabled;
    position.fit(form?.height);
    if(!root.hidden&&!folded[size]&&!document.hidden)schedule();else stop();
  }
  function scheduleLayout(){
    if(typeof requestAnimationFrame!=='function'){layout();return;}
    if(layoutFrame)return;
    layoutFrame=requestAnimationFrame(()=>{layoutFrame=0;layout();});
  }
  function visible(value:boolean){
    enabled=value;remember('visible',value);
    const button=document.querySelector('#canon-engine-status [data-act="overview-switch"]');
    if(button){
      button.setAttribute('aria-checked',String(value));
      button.querySelector('span')!.textContent=value?'悬浮窗 · 开':'悬浮窗 · 关';
    }
    layout();
  }
  function open(){
    if(!center)return;
    fold(false);visible(true);
    if(isTouchTap())return;
    const focusTarget=(peekEntityId?root.querySelector<HTMLElement>('[data-peek] [data-peek-close]'):null)||el('[data-hide]');
    focusTarget?.focus?.({preventScroll:true});
  }
  function minimize(){
    fold(true);layout();
    if(!isTouchTap())el('[data-open]').focus({preventScroll:true});
  }
  el('[data-hide]').onclick=minimize;
  el('[data-reset]').onclick=()=>position.reset();
  el('[data-open]').onclick=open;
  root.onkeydown=e=>{
    if(e.key==='Escape'&&root.dataset.mode!=='tab'){
      e.stopPropagation?.();
      if(peekEntityId)closePeek(true);else minimize();
    }
  };
  el('[data-assets]').onclick=()=>{if(center)assets();};
  el('[data-money]').onclick=()=>{if(center)assets({account:true});};
  el('[data-holds-jump]').onclick=()=>{if(center)assets({holds:true});};
  el('[data-debts-jump]').onclick=()=>{if(center)assets({tab:3});};
  const scrollIntoPanel=(entry:HTMLDetailsElement)=>{
    if(!entry.open)requestAnimationFrame(()=>{
      if(!entry.isConnected||!entry.open||root.hidden)return;
      const port=el('.co-scroll'),view=port.getBoundingClientRect(),box=entry.getBoundingClientRect();
      // Only move this list, never scroll the host's chat behind the floating panel.
      port.scrollTop+=Math.max(0,Math.min(box.top-view.top,box.bottom-view.bottom+8));
    });
  };
  el('.co-debts').onclick=e=>{
    const target=e.target as Element;
    if(target.closest<HTMLElement>('[data-debt-open]')&&center){assets({tab:3});return;}
    const entry=target.closest('summary')?.closest('details');
    if(entry)scrollIntoPanel(entry);
  };
  el('.co-bag').onclick=e=>{
    const target=e.target as Element;
    const item=target.closest<HTMLElement>('[data-describe]')?.dataset.describe;
    if(item&&center)assets({item});
    const entry=target.closest('summary')?.closest('details');
    if(entry)scrollIntoPanel(entry);
  };
  el('[data-monitor]').onclick=()=>center?.show();
  el('[data-bridge]').onclick=()=>openBridge?.();
  el('[data-order]').onclick=()=>nav?.order?.();
  const clockBox=el('[data-clock-jump]');
  clockBox.onclick=e=>{
    if((e.target as Element|null)?.closest?.('[data-loc-jump]'))return;
    nav?.graph?.();
  };
  clockBox.onkeydown=e=>{
    if(e.target!==clockBox)return;
    if(e.key==='Enter'||e.key===' '){e.preventDefault();nav?.graph?.();}
  };
  el('[data-loc-jump]').onclick=e=>{
    e.stopPropagation?.();
    if(currentLocQuery)nav?.graph?.({mode:'current',panel:'list',query:currentLocQuery});
  };
  const dockBtn=el('.co-dock-btn') as HTMLButtonElement;
  dockBtn.onclick=()=>{if(engine.isBusy?.())return;nav?.leap?.();};
  el('[data-act="open-pulses"]').onclick=()=>nav?.graph?.({mode:'current',panel:'pulses'});
  const pacingSel=el('.co-pacing-sel') as HTMLSelectElement;
  pacingSel.onchange=()=>{
    const next=normalizePacing(pacingSel.value);
    if(typeof engine.setPacing!=='function')return;
    pacingSel.disabled=true;
    void Promise.resolve(engine.setPacing(next))
      .then(()=>{dirty=true;schedule();nav?.onPacingChange?.(next);})
      .catch(()=>{pacingSel.value=normalizePacing(engine.pacing?.()??DEFAULT_NARRATIVE_PACING);})
      .finally(()=>{pacingSel.disabled=!engine.campaign();});
  };
  el('.co-cast').onclick=e=>{
    const chip=(e.target as Element).closest<HTMLElement>('[data-cast-id],[data-cast]');
    const id=chip?.dataset.castId||chip?.dataset.cast;
    if(id)openPeek(id);
  };
  el('.co-offscreen-list').onclick=e=>{
    const target=e.target as Element;
    if(target.closest<HTMLElement>('[data-offscreen-more]')){offscreenExpandedAll=true;dirty=true;scene();return;}
    if(target.closest<HTMLElement>('[data-offscreen-worldline]')){nav?.graph?.({mode:'current',panel:'nature'});return;}
    const row=target.closest<HTMLElement>('[data-cast-id],[data-cast]');
    const id=row?.dataset.castId||row?.dataset.cast;
    if(id)openPeek(id);
  };
  el('[data-peek]').onclick=e=>{
    const target=e.target as Element;
    if(target.closest<HTMLElement>('[data-peek-close]')){closePeek(true);return;}
    const varBtn=target.closest<HTMLButtonElement>('[data-peek-variant-uid]');
    if(varBtn?.dataset.peekVariantGroup&&varBtn.dataset.peekVariantUid!==undefined&&nav?.onSelectLoreVariant){
      const groupKey=activePeek?.loreVariant?.groupKey;
      if (!groupKey) return;
      const uid=varBtn.dataset.peekVariantUid;
      varBtn.disabled=true;
      void Promise.resolve(nav.onSelectLoreVariant(groupKey,uid)).finally(()=>{
        if(peekEntityId)renderPeek();
      });
      return;
    }
    const autoBtn=target.closest<HTMLButtonElement>('[data-peek-variant-auto]');
    if(autoBtn?.dataset.peekVariantAuto&&nav?.onSelectLoreVariant){
      const groupKey=activePeek?.loreVariant?.groupKey;
      if (!groupKey) return;
      autoBtn.disabled=true;
      void Promise.resolve(nav.onSelectLoreVariant(groupKey,'auto')).finally(()=>{
        if(peekEntityId)renderPeek();
      });
      return;
    }
    if(target.closest<HTMLElement>('[data-peek-reveal]')){toggleThoughts(true);return;}
    if(target.closest<HTMLElement>('[data-peek-hide-thoughts]')){toggleThoughts(false);return;}
    const wl=target.closest<HTMLElement>('[data-peek-worldline]');
    if(wl?.dataset.peekWorldline)nav?.graph?.({mode:'current',panel:'nature',query:wl.dataset.peekWorldline});
  };
  function update(next?:MonitorCenter){
    if(center===next){if(center)schedule();return;}
    off?.();stop();
    center=next;wasLiveRun=false;dirty=true;previous=null;latestSnap=undefined;gearUndo=null;peekWarmAttempted=false;
    currentLocQuery='';offscreenExpandedAll=false;
    closePeek();
    root.hidden=true;
    el('.co-variables').replaceChildren();bridgeStamp=undefined;
    el('.co-scroll').scrollTop=0;
    el('[data-debts]').hidden=true;
    el('[data-holds]').hidden=true;
    el('[data-pulses-pill]').hidden=true;
    el('[data-player-gear]').hidden=true;
    el('[data-player-gear]').replaceChildren();
    const offDetails=el('[data-offscreen]') as HTMLDetailsElement;
    offDetails.hidden=true;offDetails.open=false;
    el('[data-offscreen-label]').textContent='不在场角色（0 人）';
    el('.co-offscreen-list').replaceChildren();
    const locBtn=el('[data-loc-jump]') as HTMLButtonElement;
    locBtn.disabled=true;locBtn.title='当前尚未记录场景地点';
    el('[data-location]').textContent='暂未定位';
    (el('.co-dock-btn') as HTMLButtonElement).title='推进到下一件有事发生';
    (el('.co-pacing-sel') as HTMLSelectElement).value=DEFAULT_NARRATIVE_PACING;
    for(const s of ['.co-pulse-text','[data-count]','.co-cast','.co-owner','.co-money','[data-debts-count]','.co-debts','[data-holds-count]','.co-holds','.co-bag','[data-time]','[data-date]','.co-calls','.co-phases','[role=status]','time'])el(s).replaceChildren();
    off=center?.observe(disconnected=>disconnected?update(undefined):schedule());
    layout();
  }
  const resize=new ResizeObserver((entries)=>{
    const winW=innerWidth,winH=innerHeight;
    const entryW=entries?.[0]?.contentRect?.width;
    const nextAnchorW=typeof entryW==='number'&&Number.isFinite(entryW)?Math.round(entryW):-1;
    // Narrow mobile viewports are always non-dock; ignore pure #sheld streaming height growth.
    if(winW<1024&&winW===lastLayoutWinW&&winH===lastLayoutWinH)return;
    if(winW===lastLayoutWinW&&winH===lastLayoutWinH&&nextAnchorW>=0&&nextAnchorW===lastAnchorW)return;
    if(nextAnchorW>=0)lastAnchorW=nextAnchorW;
    scheduleLayout();
  });
  // Moving a floating chat changes its position without changing its width.
  const moved=new MutationObserver(scheduleLayout);
  if(anchor?.id==='sheld')moved.observe(anchor,{attributes:true,attributeFilter:['style','class']});
  if(anchor)resize.observe(anchor);
  window.addEventListener('resize',scheduleLayout);
  document.addEventListener('visibilitychange',scheduleLayout);
  return {open,update,get enabled(){return enabled;},toggle:()=>enabled?visible(false):open(),destroy(){
    if(layoutFrame){cancelAnimationFrame(layoutFrame);layoutFrame=0;}
    update(undefined);resize.disconnect();moved.disconnect();position.destroy();root.remove();
    window.removeEventListener('resize',scheduleLayout);
    document.removeEventListener('visibilitychange',scheduleLayout);
  }};
}
