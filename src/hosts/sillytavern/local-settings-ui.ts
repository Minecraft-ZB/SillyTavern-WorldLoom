import { DEFAULT_SETTINGS, VOICE_KINDS, playerVoice, promptStages, effectivePanel, engineOverrides, gameplayChoices,
  isGameplayKey, localKeys, localRanges, localValue, storedLocal, type CanonEngine } from '../../core';
import type { StSettings } from './settings';

const names:Record<string,string>={
  narrativePacing:'叙事节奏', livingWorldMode:'活世界', hardAnchorPolicy:'主线策略',
  maxOrdinaryPlanner:'普通规划次数',forcedPlannerAttempt:'强制规划尝试',maxRepairs:'最多修正次数',taskTimeoutMs:'后台超时（毫秒）',
  draftTimeoutMs:'正文超时（毫秒）',budgetChars:'上下文字符预算',horizonMinutes:'规划范围（分钟）',readyWindowMinutes:'就绪窗口（分钟）',
  opportunityWindowMinutes:'机会窗口（分钟）',trackerWaitMs:'等待时间同步（毫秒）',copilotPrompt:'辅助写作要求',
  followTrackerTime:'跟随时间记录',replyLength:'回复长度要求',sceneGrouping:'场景分组',quietDayJobs:'平静期日常工作',
  dangers:'允许危险',dangerLevel:'危险程度',playerVoice:'允许代写',secretsReadable:'允许阅读秘密',oocKeyword:'戏外指令词',
  factionBriefContext:'势力简报',gearSyncEnabled:'同步随身物品',loreVariantRouting:'世界书版本选择',
  mindPlans:'人物盘算',mindSource:'心里话来源',mindReuseNative:'复用正文心里话',mindNativeHints:'心里话识别提示',
  combatMaxDepth:'战斗最大深度',combatFullDepth:'完整战斗深度',combatBudgetChars:'战斗字符预算',orderLookahead:'主线前瞻幕数',
  alignmentLookahead:'核对前瞻幕数',affinityTags:'状态栏关系标签',recordPanelTies:'记录状态栏关系',
  autoRecall:'允许自动检索和自动补建（仍需全局已开启）',promptNotes:'各阶段提示词补充（原版模式停用）',
};
const labels:Record<string,string>={true:'开',false:'关',low:'低',medium:'中',high:'高',story:'来自正文',separate:'单独生成',
  slow:'慢节奏',episodic:'分段',chapter:'章节',auto:'自动',manual:'手动',off:'关闭',strict:'严格',causal:'因果',sandbox:'沙盒'};
const voiceLabels=['对话','反应','小动作','琐事','移动','物品','技能','战斗','决定','秘密'];
const show=(v:unknown)=>typeof v==='string'?v:JSON.stringify(v);
const enums=(k:string,v:unknown):readonly string[]|undefined=>isGameplayKey(k)?gameplayChoices(k):
  k==='dangerLevel'?['low','medium','high']:k==='mindSource'?['story','separate']:typeof v==='boolean'?['true','false']:undefined;
const hiddenText=(key:string)=>['promptNotes','copilotPrompt','mindNativeHints','replyLength','oocKeyword','affinityTags'].includes(key);
const desc=(k:string,v:unknown,blind:boolean):string=>{
  if(k==='promptNotes')return Object.keys(v||{}).length+' 项补充';
  if(k==='playerVoice')return VOICE_KINDS.filter(x=>playerVoice(v as Parameters<typeof playerVoice>[0])[x]).map(x=>voiceLabels[VOICE_KINDS.indexOf(x)]).join('、')||'全关';
  if(blind&&hiddenText(k))return v?'已填写（盲玩隐藏）':'空';
  return enums(k,v)?labels[String(v)]||String(v):String(v|| (v===0?'0':'空'));
};

export function settingRows(e:CanonEngine,global:StSettings){
  const c=e.campaign()!;
  const base={...DEFAULT_SETTINGS,...global,autoRecall:true,promptNotes:{},affinityTags:global.affinityTags??'',recordPanelTies:global.recordPanelTies!==false};
  const local=engineOverrides(DEFAULT_SETTINGS,c,e.legacyWorkshopActive);
  const effective={...base,...local,...effectivePanel(c,e.legacyWorkshopActive,global)};
  return localKeys(DEFAULT_SETTINGS).map(key=>{
    const old=storedLocal(c,key);
    const direct=isGameplayKey(key)?e.gameplaySource(key):null;
    const active=direct?direct.source!=='global':Object.hasOwn(local,key)||
      (old!==undefined&&['affinityTags','recordPanelTies','promptNotes','autoRecall'].includes(key)&&
      (['promptNotes','autoRecall'].includes(key)||e.legacyWorkshopActive||c.confirmedLocalKeys?.includes(key)));
    const value=direct?.value??effective[key as keyof typeof effective];
    let dormant:string|undefined;
    if(old!==undefined&&!active){
      try{dormant=show(localValue(DEFAULT_SETTINGS,key,show(old)));}catch{/* invalid old option is not offered */}
    }
    const source=direct?.source==='legacy'?'旧工作台生效中':active?'本局自定义':'跟随全局';
    return {key,source,stored:!!active||old!==undefined,dormant,value,base:base[key as keyof typeof base]};
  });
}
export function localSettingsHtml(e:CanonEngine,g:StSettings,esc:(v:unknown)=>string,open:boolean){
  const c=e.campaign();
  if(!c||!e.gameplaySource)return '';
  const rows=settingRows(e,g),count=rows.filter(r=>r.stored).length;
  const blind=c.uiPreferences?.spoilers!==true;
  const button=(act:string,title:string)=>`<button class="ce-ucon-btn" type="button" data-ucon-act="local-${act}">${title}</button>`;
  return `<details data-ucon-fold="localOptions" class="ce-ucon-card ce-ucon-fold"${open?' open':''}>
    <summary>本局设置 · ${rows.length} 项中 ${count} 项留有本局值</summary>
    <p class="ce-ucon-muted">只改这个分支。旧值未生效时不会自动启用。恢复跟随会清除对应的旧值，保留世界书、人物、剧情和手动纠正。盲玩时隐藏自由填写的文字，开启剧透后可编辑。</p>
    ${count?button('reset','全部恢复跟随全局（'+count+' 项）'):''}
    ${rows.map(({key:k,stored,source,dormant,value:v,base})=>{
      const opts=enums(k,v), range=localRanges[k], masked=blind&&hiddenText(k);
      const edit=masked?'':opts?`<select class="text_pole" data-local-value>${opts.map(x=>`<option value="${x}"${String(v)===x?' selected':''}>${labels[x]}</option>`).join('')}</select>`:
        range?`<input class="text_pole" data-local-value type="number" min="${range[0]}" max="${range[1]}" value="${esc(v)}">（${range.join(' 至 ')}）`:
        k==='playerVoice'?VOICE_KINDS.map((x,i)=>`<label><input type="checkbox" data-local-part="${x}"${playerVoice(v as Parameters<typeof playerVoice>[0])[x]?' checked':''}>${voiceLabels[i]} </label>`).join(''):
        k==='promptNotes'?Object.entries(promptStages).map(([a,title])=>`<label>${title}<textarea class="text_pole" data-local-part="${a}" maxlength="2000">${esc((v as Record<string,string>)[a])}</textarea></label>`).join(''):
        `<textarea class="text_pole" maxlength="4000" data-local-value>${esc(v)}</textarea>`;
      return `<details data-local-key="${k}" style="overflow-wrap:anywhere;padding:8px 0">
        <summary>${esc(names[k]||k)} · ${esc(source)} · ${esc(desc(k,v,blind).slice(0,80))}</summary>
        <div class="ce-ucon-muted">全局默认 · ${esc(desc(k,base,blind))}${stored&&source==='跟随全局'?dormant===undefined?' · 旧值无效，未启用':' · 旧值未启用'+(masked?'':' · '+esc(desc(k,localValue(DEFAULT_SETTINGS,k,dormant),blind))):''}</div>
        ${edit}<div class="ce-ucon-row">${masked?'':button('set','保存本局值')}${!masked&&dormant!==undefined?button('adopt','确认启用旧值'):''}${stored?button('follow','恢复跟随全局'):''}</div>
      </details>`;
    }).join('')}
  </details>`;
}
export async function saveLocalControl(e:CanonEngine,g:StSettings,btn:HTMLButtonElement){
  const act=btn.dataset.uconAct,c=e.campaign(),el=btn.closest<HTMLElement>('[data-local-key]');
  if(!c||e.isBusy()||!btn.isConnected)throw Error('请等本局就绪后再试。');
  const rows=settingRows(e,g),row=rows.find(r=>r.key===el?.dataset.localKey);
  const revision=c.revision,epoch=e.getBindingEpoch();
  let key='*',text:string|undefined;
  if(act==='local-reset'){
    const all=rows.filter(r=>r.stored).map(r=>names[r.key]);
    if(!all.length||!confirm('清除本分支 '+all.length+' 项本局值和未启用的旧值？\n'+all.join('、')+'\n恢复跟随全局，剧情、手动纠正和其他分支不变。'))return false;
  }else{
    if(!row||!el)throw Error('请重新打开设置。');
    key=row.key;
    if(act==='local-follow'){
      if(!confirm('清除本局“'+names[key]+'”及同名旧值，恢复跟随全局？'))return false;
    }else{
      if(hiddenText(key)&&!c.uiPreferences.spoilers)throw Error('请先开启剧透再编辑文字。');
      if(act==='local-adopt'){
        if(row.dormant===undefined||!confirm('仅在这个分支启用旧值？\n'+names[key]+' · '+desc(key,row.value,false)+' → '+desc(key,localValue(DEFAULT_SETTINGS,key,row.dormant),false)))return false;
        text=row.dormant;
      }else if(act==='local-set'){
        const parts=Array.from(el.querySelectorAll<HTMLInputElement>('[data-local-part]'));
        text=parts.length?JSON.stringify(Object.fromEntries(parts.map(x=>[x.dataset.localPart,x.type==='checkbox'?x.checked:x.value]))):el.querySelector<HTMLInputElement>('[data-local-value]')!.value;
      }else return false;
    }
  }
  if(!btn.isConnected||e.campaign()!==c||c.revision!==revision||epoch!==e.getBindingEpoch())throw Error('本局已变，请重新核对。');
  btn.disabled=true;
  try{await e.updateLocalSetting(key,text);return true;}finally{btn.disabled=false;}
}
