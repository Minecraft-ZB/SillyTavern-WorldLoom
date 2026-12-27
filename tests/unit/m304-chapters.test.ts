import {describe,it,expect,vi} from 'vitest';
import {sha256} from '../../src/core';
import {emptyWorld,splitBook,removeScene,type Draft} from '../../src/hosts/sillytavern/world-draft';
import {appendReply,runAutoExtraction,runBatch} from '../../src/hosts/sillytavern/world-extract';
import {chapterList,identityChoice,failedParts,matchesChapter,issueLabel,packageState,packageKey} from '../../src/hosts/sillytavern/novel-chapters';
import {checkDraft} from '../../src/hosts/sillytavern/draft-shelf';
import {deepProgress} from '../../src/hosts/sillytavern/novel-checklist';
import {hasUnsynthesizedDossier,synthesisSummary,synthesizeNovelDeepPack,type SynthesisStage} from '../../src/hosts/sillytavern/world-novel-deep';
import {RetryStudioText,WorkPaused} from '../../src/hosts/sillytavern/work-policy';
import {priceTotals,type WorkSnapshot} from '../../src/hosts/sillytavern/task-progress';
import {readReceipt} from '../../src/hosts/sillytavern/page-tasks';
import {renderWork,renderJob} from '../../src/hosts/sillytavern/task-center';
import {AtlasRun} from '../../src/hosts/sillytavern/atlas-run';
import {feeReport,type ServerFees} from '../../src/hosts/sillytavern/server-fees';
import {modelReply} from '../../server/canon-memory/job-models.mjs';

const story='第一章 重逢\n林岚走进钟楼。\n第一章 重逢\n林岚走进钟楼。\n第三章 远航\n甲板。';
const draft=(text=story)=>{
  const d=emptyWorld();d.passages=splitBook(text,'钟楼');return d;
};
const event={title:'钟楼',course:'林岚走进钟楼。',result:'发现大钟。',quote:'林岚走进钟楼',people:['林岚'],places:['钟楼']};
const reply=JSON.stringify({events:[event]});
const signal=()=>new AbortController().signal;
const noop=()=>{};
describe('M30.4 · source-bound chapters and selective repair',()=>{
  it('keeps a long chapter together and preserves the old passage ID across reloads',()=>{
    const d=draft(story.replace('走进','过'.repeat(6200)+'走进'));
    expect(chapterList(d).map(c=>c.parts.length)).toEqual([3,1,1]);
    for(const p of d.passages){
      expect(p.id).toBe(sha256([p.hash,p.offset,p.creative].join('/')));
      delete p.chapterTitle;delete p.chapterStart;
    }
    const before=JSON.stringify(d);
    const cs=chapterList(checkDraft(d));
    expect(cs.map(c=>c.parts.length)).toEqual([3,1,1]);
    expect(cs[0].title).toBe(cs[1].title);expect(cs[0].start).not.toBe(cs[1].start);
    expect(JSON.stringify(d)).toBe(before);
  });
  it('does not merge equal headings across books or creative and extraction modes',()=>{
    const d=draft();d.passages.push(...splitBook(story,'钟楼',true),...splitBook(story+'。','附卷'));
    expect(chapterList(d)).toHaveLength(9);
  });
  it('preserves successes and skipped failures and does not send skipped text as context',async()=>{
    const d=draft('第一章 雾\n'+'乙'.repeat(3000)+'禁发'.repeat(1500)+'甲'.repeat(3000)+'\n第二章 雾\n末尾');
    const [a,b,c,,other]=d.passages;
    appendReply(d,a,'{"events":[]}');
    for(const p of [b,c,other])p.status='failed';
    b.skipped=true;
    const t=chapterList(d)[0];expect(failedParts(t)).toEqual([c]);
    for(const f of [1,2,3,4])expect(matchesChapter(t,f)).toBe(true);
    const asked:string[]=[];
    await runAutoExtraction(d,failedParts(t),signal(),async(m,p)=>{
      asked.push(p.id);expect(JSON.parse(m[1].content).context).toBe('');
      return '{"events":[]}';
    },noop);
    expect(asked).toEqual([c.id]);
    expect(d.passages.map(p=>p.status)).toEqual(['done','failed','done','ready','failed']);
    const send=vi.fn(async()=>reply);
    await expect(runAutoExtraction(d,[b],signal(),send,noop)).rejects.toThrow();
    await runBatch(d,[a,b],signal(),send,noop);
    expect(send).not.toHaveBeenCalled();expect(()=>appendReply(d,b,reply)).toThrow(/略过/);
    b.skipped=false;
    expect(failedParts(chapterList(d)[0])).toEqual([b]);
  });
  it('resolves the exact extracted name in this chapter only, keeping quotations, places and existing data intact',()=>{
    const d=draft();const [a,b]=d.passages;appendReply(d,a,reply);
    const alias='林岚（船长）';b.identity=identityChoice(' 林岚 ',alias);
    const data={events:[{...event,people:['林岚','林岚山'],places:['林岚']}],dossier:{
      characters:[{name:'林岚',aliases:['林岚','远航者']}],orgs:[{name:'钟楼',members:['林岚'],leaders:['林岚']}],
      systems:[{name:'听音',holders:['林岚']}],rules:[{title:'禁入',text:'入夜禁止',knowers:['林岚']}],
      relations:[{a:'林岚',b:'林岚山',bond:'同伴'}],
    }};
    appendReply(d,b,JSON.stringify(data),{deep:true});
    const book=d.dossier!;
    expect(d.world.entities.filter(x=>x.kind==='person').map(x=>x.name)).toEqual(['林岚',alias,'林岚山']);
    expect(d.world.entities.some(x=>x.kind==='place'&&x.name==='林岚')).toBe(true);
    expect(d.proof[b.eventIds![0]].quote).toBe(event.quote);
    expect(Object.values(book.characters)[0]).toMatchObject({name:alias,aliases:['远航者']});
    expect(Object.values(book.orgs)[0]).toMatchObject({members:[alias],leaders:[alias]});
    expect(Object.values(book.relations)[0]).toMatchObject({a:alias,b:'林岚山'});
    expect(Object.values(book.systems)[0].holders).toEqual([alias]);
    expect(Object.values(book.rules)[0].knowers).toEqual([alias]);
    expect(appendReply(d,b,reply)).toBe(0);expect(d.world.events).toHaveLength(2);
  });
  it('rejects ambiguous identity edits and malformed metadata before extraction',()=>{
    expect(identityChoice(' ','')).toBeUndefined();
    for(const name of ['','林岚','甲、乙','<tag>','甲'.repeat(81)])expect(()=>identityChoice('林岚',name)).toThrow();
    for(const v of [{identity:{}},{skipped:'false'},{chapterStart:-1},{eventIds:{}},{chapterTitle:7}]){
      const d=draft();Object.assign(d.passages[0],v);expect(()=>checkDraft(d)).toThrow(/分章/);
    }
  });
  it('links old evidence by source position, and directs review to the mismatched quote',()=>{
    const d=draft();const [a,b]=d.passages;
    appendReply(d,a,reply);delete a.eventIds;
    appendReply(d,b,JSON.stringify({events:[event,{...event,quote:'另一部书'}]}));
    const [first,ok,bad]=d.pending;
    expect(chapterList(d)[0].parts[0].ids).toEqual([first]);
    const c=chapterList(d)[1];
    expect(c.parts[0]).toMatchObject({ids:[ok,bad],target:bad,unmatched:true});
    expect(matchesChapter(c,5)).toBe(true);
    d.pending=[];removeScene(d,bad);
    expect(chapterList(d)[1].review).toBe(1);
    expect(chapterList(d)[1].parts[0].label).toMatch(/移除/);
    expect(chapterList(d)[0].review).toBe(0);
  });
  it('distinguishes incomplete quotes, non-event extracts and creative passages',()=>{
    const d=draft();appendReply(d,d.passages[0],'{"events":[]}');
    appendReply(d,d.passages[1],'{"events":[],"dossier":{"characters":[{"name":"甲"}]}}',{deep:true});
    d.passages[2].creative=true;appendReply(d,d.passages[2],reply);
    const [a,b,c]=chapterList(d);
    expect(a.review).toBe(1);expect(b.review).toBe(0);expect(c.unmatched).toBe(0);
  });
  it('keeps the difference between a download request and a saved library version',()=>{
    const d=draft();expect(packageState(d)).toBe('');
    d.lastPackage={hash:packageKey(d),where:'download'};expect(packageState(d)).toContain('需核对');
    d.lastPackage.where='mother';expect(packageState(d)).toContain('母世界包库');
    d.expand=true;expect(packageState(d)).toBe('');
    d.expand=false;d.world.title+='二';expect(packageState(d)).toBe('');
  });
  it('does not display private exception text as a status label',()=>{
    expect(issueLabel('回执未知 · SECRET')).toBe('回执待核对');
    expect(issueLabel('events 缺字段')).toBe('格式有误');
    expect(issueLabel('HTTP 429')).toBe('请求限流');
    expect(issueLabel('<script>')).toBe('整理失败');
  });
});

const deep=()=>{
  const d=draft();
  appendReply(d,d.passages[0],JSON.stringify({events:[event],dossier:{
    characters:[{name:'林岚',roles:['调查员']}],orgs:[{name:'钟楼学会',members:['林岚']}],
  }}),{deep:true});
  return d;
};
const answer=async(_:unknown,s:SynthesisStage)=>{
  if(s==='characters')return JSON.stringify({characters:[{name:'林岚',static_description:'当值调查员。'}]});
  if(s==='orgs')return JSON.stringify({orgs:[{name:'钟楼学会',static_description:'调查机关。'}]});
  throw Error(s);
};
const stopAfter=async(d:Draft,n:number)=>{
  await expect(synthesizeNovelDeepPack(d,signal(),answer,undefined,{onCheckpoint:async()=>{
    if(--n===0)throw Error('test stop');
  }})).rejects.toThrow('test stop');
};
describe('M30.4 · exact synthesis progress',()=>{
  it('counts tool fallback inside the existing per-stage cap and reuses saved chapters',async()=>{
    const d=deep();
    await stopAfter(d,1);
    const ask=vi.fn(answer).mockRejectedValueOnce(new RetryStudioText('only JSON'));
    await synthesizeNovelDeepPack(d,signal(),ask,undefined,{retryDelayMs:()=>0});
    expect(ask.mock.calls.map(c=>c[1])).toEqual(['orgs','orgs']);
    expect(ask.mock.calls[1][0]).toEqual(ask.mock.calls[0][0]);
  });
  it.each([[new RetryStudioText('only JSON'),3],[new WorkPaused('unknown'),1]] as const)(
    'limits synthesis when the tool path fails with %s',async(err,count)=>{
      const d=deep(), ask=vi.fn(answer).mockRejectedValue(err);
      await expect(synthesizeNovelDeepPack(d,signal(),ask,undefined,{maxRetries:20,retryDelayMs:()=>0})).rejects.toBe(err);
      expect(ask).toHaveBeenCalledTimes(count);
      expect(synthesisSummary(d).ready).toBe(0);
    });

  it('counts only validated batches, carries the actual order across reload and resumes the missing stage',async()=>{
    const d=deep();
    expect(synthesisSummary(d)).toMatchObject({ready:0,remaining:2,total:2});
    await stopAfter(d,1);
    const copy=checkDraft(JSON.parse(JSON.stringify(d)));
    const s=synthesisSummary(copy);
    expect(s.ready).toBe(1);expect(s.groups.get('characters')?.ready).toBe(1);
    expect(deepProgress(copy,true)).toContain('本页暂有 1 / 2');
    const ask=vi.fn(answer),seen:SynthesisStage[]=[],onReuse=vi.fn();
    await synthesizeNovelDeepPack(copy,signal(),ask,undefined,{onReuse,onBatch:stage=>seen.push(stage)});
    expect(ask).toHaveBeenCalledTimes(1);expect(ask.mock.calls[0][1]).toBe('orgs');
    expect(seen).toEqual(['characters','orgs']);expect(onReuse).toHaveBeenCalledTimes(1);
    expect(copy.synthesis).toBeUndefined();expect(hasUnsynthesizedDossier(copy)).toBe(false);
    expect(deepProgress(copy,false)).toContain('已合成到草稿');
    Object.values(copy.dossier!.characters)[0].roles.push('水手');
    expect(hasUnsynthesizedDossier(copy)).toBe(true);
  });
  it('can finish a fully saved merge with no model calls',async()=>{
    const d=deep();await stopAfter(d,2);
    expect(synthesisSummary(d).remaining).toBe(0);
    expect(deepProgress(d,false)).toContain('待校验合并');
    const ask=vi.fn(answer);
    await synthesizeNovelDeepPack(d,signal(),ask);
    expect(ask).not.toHaveBeenCalled();
  });
  it('a stale or malformed person result cannot make a dependent organization look reusable',async()=>{
    const d=deep();await stopAfter(d,2);
    d.synthesis![Object.keys(d.synthesis!)[0]]={wrong:[]};
    const s=synthesisSummary(d);
    expect(s.invalid).toBe(1);expect(s.ready).toBe(0);expect(s.groups.get('orgs')?.deferred).toBe(1);
    expect(deepProgress(d,false)).toContain('格式不符');
    d.world.title='另一本';
    expect(synthesisSummary(d)).toMatchObject({ready:0,invalid:0,remaining:2});
  });
  it('surfaces the capped portion and includes relationships and combat in the same plan the worker uses',()=>{
    const d=draft();
    for(let n=0;n<4;n++){
      if(!d.passages[n])d.passages.push(splitBook('终章','合成')[0]);
      appendReply(d,d.passages[n],JSON.stringify({events:[],dossier:{
        characters:Array.from({length:20},(_,k)=>({name:'测试员'+(20*n+k)})),
        relations:[{a:'甲',b:'乙',bond:'同伴'}],systems:[{name:'术法'}],
      }}),{deep:true});
    }
    const s=synthesisSummary(d);
    expect(s.groups.get('characters')?.total).toBe(6);
    expect(s.groups.get('relations')?.total).toBe(1);expect(s.groups.get('combat')?.total).toBe(1);
    expect(s.excluded).toBe(Object.keys(d.dossier!.characters).length-60);
    expect(deepProgress(d,false)).toContain('上限');
  });
  it('stage and total survive interruption and invalid receipts are ignored',()=>{
    const value:WorkSnapshot={kind:'synthesis',totalBatches:2,synthStage:'orgs',batches:1,started:2,limit:3,total:0,
      done:0,failed:0,saved:1,phase:'running',states:{pending:1},reused:1,retries:0,...priceTotals([{}])};
    const receipt=readReceipt({id:'x',value})!;
    expect(receipt.phase).toBe('interrupted');expect(renderWork(receipt)).toMatch(/组织.*1 \/ 2/);
    for(const row of [{totalBatches:0},{batches:4},{synthStage:'bad'},{kind:'extract'}]){
      expect(readReceipt({id:'x',value:{...value,...row} as WorkSnapshot})).toBeUndefined();
    }
  });
});

function bills(usd=0){
  const fees:ServerFees={version:1,prior:null,stages:{}};
  const run=new AtlasRun({calls:30,rpm:0,usd,retries:0,split:false,timeout:20},signal(),{extract:2,review:1,scout:1});
  const reply=(kind:keyof ServerFees['stages'],extra:Record<string,unknown>,source='deepseek')=>{
    const stage=kind==='line'?'review':kind==='check'?'extract':kind;
    const data={choices:[{message:{content:'{"rows":[],"entries":[],"reviews":[]}'}}],...extra};
    return modelReply(data,stage,{source,model:'deepseek-flash'},{channels:{[stage]:{tools:false}}},
      run,new Date('2026-11-11T06:00:00Z'),fees,kind);
  };
  const state=(calls:number)=>({fees,spent:run.spent,unknown:run.unknown,calls});
  return {fees,run,reply,state};
}
describe('M30.4 · server charge receipts',()=>{
  const usage={prompt_tokens:1000,completion_tokens:200,prompt_cache_hit_tokens:250};
  it('splits quoted, zero, estimated and unknown calls by stage without changing the legacy total',()=>{
    const {reply,fees,state,run}=bills();
    reply('extract',{usage,cost:0});reply('extract',{usage,cost:{usd:0.1}});
    reply('review',{usage});reply('scout',{usage},'openai');reply('check',{});
    reply('line',{usage:{cost:0.2}});
    const {lines,totals}=feeReport(state(6));
    expect(totals).toMatchObject({reported:3,estimated:1,unknown:2,sent:6});
    expect(totals!.estimate).toBeGreaterThan(0);expect(totals!.actual).toBeCloseTo(0.3);
    expect(run.spent).toBeCloseTo(totals!.estimate+totals!.actual);
    expect(fees.stages.extract).toMatchObject({cacheReports:2,cached:500,usageReports:2,input:2000,output:400});
    expect(fees.stages.line?.actual).toBe(.2);
    for(const s of ['原作编排','粗读','提取','补查','终审','缓存命中 500','未报告'])expect(lines.join(' ')).toContain(s);
    expect(JSON.stringify(fees)).not.toMatch(/entries|deepseek|choices/);
  });
  it('keeps charges when a paid model response cannot be parsed and maintains budget stops',()=>{
    const {reply,state,run}=bills(.01);
    expect(()=>reply('review',{choices:[],cost:.02})).toThrow();
    expect(feeReport(state(1)).totals?.actual).toBe(.02);expect(run.reason).toMatch(/金额/);
    const other=bills(.5);other.reply('extract',{});
    expect(other.run.reason).toMatch(/金额/);expect(feeReport(other.state(1)).totals?.unknown).toBe(1);
  });
  it('distinguishes missing receipts, incomplete older totals and a known zero',()=>{
    const {reply,state}=bills();
    expect(feeReport(state(2)).lines[0]).toContain('2 次尚无费用回执');
    reply('check',{cost:0});
    expect(feeReport(state(1)).lines.join(' ')).toContain('已报告 $0.000000');
    expect(feeReport({spent:0,unknown:0,calls:1}).lines.join(' ')).not.toContain('$0');
    expect(feeReport({spent:.1,unknown:1,calls:3}).lines[0]).toContain('未分开');
  });
  it('retains a mixed prefix from an older job without allocating that money to new calls',()=>{
    const {reply,fees,state}=bills();
    fees.prior={spent:.25,unknown:1,calls:3};
    reply('scout',{cost:.01});
    const result=feeReport({...state(5),spent:.26,unknown:1});
    expect(result.totals).toMatchObject({sent:1,actual:.01,reported:1});
    expect(result.lines.join(' ')).toMatch(/另有 1 次.*接续前 3 次.*0\.250000/);
  });
  it('cannot invent a precise breakdown from inconsistent or unverifiable receipts',()=>{
    const {reply,state}=bills();reply('extract',{cost:.15});
    const s=state(1),row=s.fees.stages.extract!;
    for(const change of [{spent:.2},{calls:0},{unknown:1},{fees:{version:2,prior:null,stages:{}}},
      {fees:{...s.fees,stages:{extract:{...row,cached:8}}}},{fees:{...s.fees,stages:{'<script>':row}}}]){
      const job={...s,...change} as typeof s;
      expect(feeReport(job).totals).toBeUndefined();
      const html=renderJob({job:{...job,kind:'read',phase:'done',active:{},title:'PRIVATE'} as any,rev:'1'});
      expect(html).not.toMatch(/<script>|PRIVATE/);expect(html).toContain('旧记录');
    }
  });
});
