import { describe, expect, it } from 'vitest';
import { demoRaw, load, ordinary, T } from './helpers';
import { factAt, reduce, resolveSchedulesAt } from '../../src/core/domain/reducer';
import type { LedgerRecord, Occurrence, ScheduledDutyEntry } from '../../src/core/domain/types';
import { WorldIndex } from '../../src/core/domain/world-query';
import { projectCanonicalEntities } from '../../src/core/runtime/canonical-entities';
import { checkOpportunities, contactDecision, jobLapsed, playerHistory, quietDay, selectOpportunity, type IntegrateOut } from '../../src/core/runtime/integration';
import { castReferences, expandCastReferences, runGate, type GateInput } from '../../src/core/runtime/gate';
import { buildGearFactDeltas } from '../../src/core/runtime/engine';
import { filterLivingWorldOutput, unsupportedDuty } from '../../src/core/runtime/living-world';
import { buildPacket, retrieve, schedulesSection } from '../../src/core/runtime/context';
import type { PlayerProfile, IntegrationCache } from '../../src/core/runtime/types';
import { evaluate as validateEvaluate } from '../../src/core/generated/validators';
import { statusesOf } from '../../src/core/combat';

const A = 'person_0123456789abcdef01234567', B = 'person_abcdef1234567890abcdef12';
const P = 'rt.player.main', old = 'rt.entity.77acca', now = T(0, 12);
const raw = demoRaw();
for (const [id, name] of [[A, '林晴'], [B, '方岚']]) {
  raw.entities.push({ id, name, kind: 'person', aliases: [], static_description: name, source_refs: ['example-source'] });
}
const org = 'org.medical';
raw.entities.push({ id: org, name: '远洋医疗团', kind: 'organization', aliases: [], static_description: '海上救护', source_refs: ['example-source'] });
const pack = load(ordinary(raw));
const prof = { playerId: P } as PlayerProfile;
const minute = (tick: number) => ({ lo: tick, hi: tick, precision: 'minute' as const });
function rec(n: number, data: Partial<LedgerRecord> = {}): LedgerRecord {
  return {
    kind: 'world_event', sequence: n, recordId: 'r' + n, commitId: 'c' + n, branchId: 'main', storyTime: minute(n),
    evidenceKind: 'direct', sourceRefs: [], factsSetOrUnset: [], eventOccurrenceIds: [], summary: 'event',
    visibility: { mode: 'public', knower_ids: [] }, ...data,
  };
}
function event(n: number, actors: string[], extra: Partial<Occurrence> = {}) {
  const id = 'o' + n;
  return rec(n, { eventOccurrenceIds: [id], occurrences: [{
    occurrenceId: id, actors, affected: [], locations: [], time: minute(n), outcome: [], causes: [], refPhrases: [],
    title: id, account: 'meeting ' + n, origin: 'gm', visibility: { mode: 'public', knower_ids: [] }, ...extra,
  }] });
}
const world = (...rs: LedgerRecord[]) => new WorldIndex(pack, reduce(pack, rs));
const fact = (n: number, predicate: string, value: string, minutes?: number) => rec(n, {
  factsSetOrUnset: [{ op: 'set', entity_id: A, predicate, value, until: minutes ? { minutes } : 'lasting' }],
});
const duty = (n: number, action: 'set' | 'end', task: string, id = A, more: Partial<ScheduledDutyEntry> = {}) =>
  rec(n, { schedules: [{ action, actors: [id], task, quote: task, ...more }] });
const active = (...rs: LedgerRecord[]) => resolveSchedulesAt(projectCanonicalEntities(world(...rs)).state, now).active;

describe('long games: history and contacts', () => {
  const many = world(...Array.from({ length: 312 }, (_, i) => event(i + 1, [P, i < 70 ? A : B])));
  it.each([0, 8, 12, 30, 70])('actually caps relevant history at %i', n => {
    const result = playerHistory(many, prof, now, [A], n);
    expect(result).toHaveLength(n);
    if (n) expect(result.at(-1)?.id).toBe('o70');
  });
  it('fills free places with newest other events, in chronological order', () => {
    const x = world(event(1, [P]), event(2, [P, A]), event(3, [P]), event(4, [P]));
    expect(playerHistory(x, prof, now, [A], 2).map(r => r.id)).toEqual(['o2','o4']);
  });
  const job: IntegrateOut['opportunities'][number] = { ref: 'job', scope_kind: 'storyline', scope_ref: 'dock',
    scope_label: 'dock', kind: 'request', actors: [A], motivation: '', knowledge: '', contact: '核对清单', side_job: true, priority: 3 };
  const urgent = { ...job, ref: 'aid', scope_ref: 'aid', scope_label: 'aid', actors: [B], contact: '送药', side_job: false, direct_impact: true, priority: 2 };
  const offers = (index: WorldIndex, enabled: boolean) => checkOpportunities({ assessments: [], opportunities: [job, urgent] }, index, prof, [], now, enabled).valid;
  const delivered = rec(now - 4, { contact: { opportunityId: 'old', contactKind: 'request', quote: '签一下昨天的单子',
    actors: [A], scopeKind: 'storyline', scopeRef: 'dock', scopeLabel: 'dock', sideJob: true } });
  it('keeps two jobs within the same storyline independent, even from the same actor', () => {
    const first = rec(1, { contact:{ ...delivered.contact!, expires: now } });
    const second = rec(2, { contact:{ ...delivered.contact!, opportunityId:'other', quote:'去仓库送药', expires: now } });
    const st = world(first, second, rec(3,{ engagement:{ scopeKind:'contact', scopeRef:'r2', scopeLabel:'dock',
      quote:'我去送药', stance:'accepted', source:'player_message' } })).state;
    expect(contactDecision(st,st.contacts[0])).toBeNull();
    expect(jobLapsed(st,st.contacts[0],now)).toBe(true);
    expect(jobLapsed(st,st.contacts[1],now)).toBe(false);
  });
  it('rejects a rephrased completed job, allows other work and checks evidence for a new request', () => {
    const first = rec(1, { contact:{ ...delivered.contact!, job:'补签昨天的值班交接单', expires: now } });
    const done = rec(2,{ engagement:{ scopeKind:'contact', scopeRef:'r1', scopeLabel:'dock',
      quote:'签过了', stance:'done', source:'player_message' } });
    const idx = world(first,done,event(3,[A],{title:'值班交接单遗失，需要补签'}));
    const repeat = { ...job, contact:'请补签昨天的值班交接单' };
    const offer = (x: typeof job) => checkOpportunities({ assessments:[], opportunities:[x] },idx,prof,[],now + 1440,true);
    expect(offer(repeat).valid).toHaveLength(0);
    expect(offer({...repeat, basis_refs:['o3']}).valid).toHaveLength(1);
    expect(offer({...repeat, contact:'送药去仓库'}).valid).toHaveLength(1);
  });
  it('only renews an identical completed request with fresh relevant evidence', () => {
    const task = { ...job, contact:'补签仓库交接清单' };
    const input = { assessments:[], opportunities:[task] };
    const firstId = checkOpportunities(input,world(),prof,[],now,true).valid[0].id;
    const first = rec(1, {contact:{ ...delivered.contact!, opportunityId:firstId, job:task.contact, expires:now }});
    const done = rec(2,{ engagement:{ scopeKind:'contact',scopeRef:'r1',scopeLabel:'dock',quote:'已签',stance:'done',source:'player_message' } });
    const idx = world(first,done,event(3,[A],{title:'补签仓库交接清单时遗漏了一页'}));
    expect(checkOpportunities(input,idx,prof,[],now+1440,true).valid).toHaveLength(0);
    const renewal = checkOpportunities({ ...input, opportunities:[{...task,basis_refs:['o3']}] },idx,prof,[],now+1440,true).valid;
    expect(renewal).toHaveLength(1);
    expect(renewal[0].id).not.toBe(firstId);
  });
  it.each(['昨天的交接单已经补签过了','没有遗失交接单，不用补签','是否需要补签昨天的交接单？'])('does not renew a closed job from a recap: %s',title=>{
    const first=rec(1,{contact:{...delivered.contact!,job:'补签昨天的值班交接单',expires:now}});
    const done=rec(2,{engagement:{scopeKind:'contact',scopeRef:'r1',scopeLabel:'dock',quote:'已签',stance:'done',source:'player_message'}});
    const idx=world(first,done,event(3,[A],{title,account:title}));
    const again={...job,contact:'请补签昨天的值班交接单',basis_refs:['o3']};
    expect(checkOpportunities({assessments:[],opportunities:[again]},idx,prof,[],now+1440,true).valid).toHaveLength(0);
  });
  it('gives an accepted follow-up priority over an optional errand', () => {
    const idx = world(rec(1,{ engagement:{scopeKind:'storyline',scopeRef:'aid',scopeLabel:'aid',
      quote:'我去送药',stance:'accepted',source:'player_message'} }));
    const options = offers(idx,true).map(o=>({...o,directImpact:false}));
    expect(selectOpportunity({opportunities:options} as IntegrationCache,idx,now,false)?.contact).toBe('送药');
  });
  it('drops an unsolicited job rather than treating it as an ordinary request', () => {
    expect(offers(world(), false).map(o => o.contact)).toEqual(['送药']);
  });
  it('keeps direct consequences ahead of an optional errand and filters stale cached jobs', () => {
    const idx = world(), options = offers(idx, true);
    expect(options).toHaveLength(2);
    expect(selectOpportunity({ opportunities: options } as IntegrationCache, idx, now, false)?.contact).toBe('送药');
    expect(quietDay(world(delivered), now)).toBe(false);
    expect(selectOpportunity({ opportunities: options.slice(0,1) } as IntegrationCache, world(delivered), now, false)).toBeNull();
  });
});

describe('long games: time and aliases', () => {
  it('does not resurrect a released restraint even after a later temporary pose expires', () => {
    const st = world(fact(1, 'condition', '双手被绑住'), fact(2, 'condition', '双手已松绑', 10), fact(4, 'condition', '坐在长椅上', 12)).state;
    expect(factAt(st, A, 'condition', { tick: 1 }).known).toBe(true);
    expect(factAt(st, A, 'condition', { tick: 17 }).known).toBe(false);
  });
  it('distinguishes a denied release and an ongoing treatment from explicit changes', () => {
    const st = world(fact(1,'condition','双手被绑住'),fact(2,'condition','双手还没有松绑',10),
      fact(3,'status','骨折正在治疗，需静养'),fact(4,'status','暂时休息',8)).state;
    expect(factAt(st,A,'condition',{tick:15}).value).toBe('双手被绑住');
    expect(factAt(st,A,'status',{tick:15}).value).toBe('骨折正在治疗，需静养');
  });
  it('preserves a long-running condition underneath a short-lived effect', () => {
    const st = world(fact(1, 'condition', '骨折，需静养', 600), fact(2, 'condition', '刚睡醒', 10)).state;
    expect(factAt(st, A, 'condition', { tick: 13 }).value).toBe('骨折，需静养');
  });
  it('does not fall back to an action after a change of scene, or treat a shoe change as redressing', () => {
    const st = world(fact(1, 'condition', '正在等候体检'), fact(2,'condition','刚刚完成检查',8),
      fact(4,'status','上身裸露'), fact(6,'outfit','新靴子')).state;
    expect(factAt(st, A, 'condition', {tick:12}).known).toBe(false);
    expect(factAt(st, A, 'status', {tick:12}).value).toBe('上身裸露');
  });
  it('separates clothing from poses and avoids erasing a garment on posture-only updates', () => {
    const gear = (outfit: string) => buildGearFactDeltas([{entity_id:A, outfit}], new Set([A]), new Map([[A, {outfit:'上衣', equipment:[], carried:[]}]]));
    expect(gear('绿色长裙（靠在床头，毛毯拉到胸前）')[0]).toMatchObject({ value: '绿色长裙' });
    expect(gear('侧卧在简易床上盖着毛毯')).toEqual([]);
    expect(gear('白色外套（脱下后盖在毛毯上），脱靴侧卧在床上')[0]).toMatchObject({value:'白色外套（已脱下）'});
    expect(gear('黑色制服，来到走廊')[0]).toMatchObject({value:'黑色制服'});
    expect(gear('')[0]).toMatchObject({op:'unset'});
  });
  it('does not revive an old outfit when a different outfit expires',()=>{
    const st=world(fact(1,'outfit','蓝色长裙'),fact(3,'outfit','白色制服',20)).state;
    expect(factAt(st,A,'outfit',{tick:2}).value).toBe('蓝色长裙');
    expect(factAt(st,A,'outfit',{tick:5}).value).toBe('白色制服');
    expect(factAt(st,A,'outfit',{tick:23}).known).toBe(false);
  });
  it('respects a second shift at exactly the same station',()=>{
    const first=duty(1,'set','东门值班',A,{starts:10,ends:100});
    const second=duty(2,'set','东门值班',A,{starts:100,ends:190});
    const raw=world(first,second);
    const idx=projectCanonicalEntities(raw);
    expect(raw.state.schedules[0].status).toBe('ended'); // old persisted prefix hash
    expect(idx.state.schedules[0].status).toBe('active');
    expect(resolveSchedulesAt(idx.state,60).active.map(d=>d.recordId)).toEqual(['r1']);
    expect(resolveSchedulesAt(idx.state,101).active.map(d=>d.recordId)).toEqual(['r2']);
    expect(resolveSchedulesAt(projectCanonicalEntities(world(first,second,duty(52,'end','东门值班',A,{scheduleId:'r1:sch:0'}))).state,101).active.map(d=>d.recordId)).toEqual(['r2']);
  });
  it('expires contradictory clothing while retaining history', () => {
    const st = world(fact(1, 'outfit', '外套和长裤'), fact(2, 'condition', '衣物已全部脱下', 10)).state;
    expect(factAt(st, A, 'outfit', {tick:1}).known).toBe(true);
    expect(factAt(st, A, 'outfit', {tick:3}).known).toBe(false);
    expect(factAt(st, A, 'outfit', {tick:15}).known).toBe(false);
  });
  it('ends a specific duty after an upgrade, without rewriting the original records', () => {
    const start = duty(1, 'set', '门诊复查', old);
    start.runtimeEntities = [{ id: old, kind: 'person', name: '林晴', aliases: [], description:'向导' }];
    expect(active(start, duty(4, 'end', '门诊复查'))).toHaveLength(0);
    expect(active(start)).toHaveLength(1);
    expect(start.schedules?.[0].actors).toEqual([old]);
  });
  it('requires a matching duty id when supplied and still verifies the owner, place and task', () => {
    const start = duty(1,'set','码头交接',A,{place:'东港'});
    const end = (id: string, task='码头交接', actor=A, place='东港') =>
      duty(7,'end',task,actor,{place,scheduleId:id});
    expect(schedulesSection(world(start), now, null, null, true)).toContain('[schedule_id=r1:sch:0]');
    expect(schedulesSection(world(start), now, null)).not.toContain('[schedule_id=');
    expect(active(start,end('r1:sch:0'))).toHaveLength(0);
    for (const bad of [end('r2:sch:0'), end('r1:sch:0','门诊复查'), end('r1:sch:0','码头交接',B),
      end('r1:sch:0','码头交接',A,'西港'), duty(7,'end','')]) {
      expect(active(start,bad)).toHaveLength(1);
    }
  });
  it('anchors a new completion in the gate and rejects a made-up id before storing it', () => {
    const index = world(duty(1,'set','门诊复查'));
    const text = '林晴结束了门诊复查';
    const finish = (id: string) => {
      const evaluation: GateInput['evaluation'] = {
        decision:'retain',scene_end:null,hard_checks:[],claim_checks:[],transitions:[],violations:[],
        state_claims:[],player_actions:[],occurrences:[],schedules:[{
          action:'end',actors:[A],task:'门诊复查',quote:text,schedule_id:id,
        }],
      };
      expect(validateEvaluate(evaluation)).toBe(true);
      return runGate({index,pack,text,mode:'retained',userText:'',userSource:null,clockTick:now,
        playerId:P,voice:{} as GateInput['voice'],claims:[],stagedHard:new Map(),plan:null,forced:false,
        retrieval:{ entities:new Map(), occurrences:new Map(), entries:[], claims:[], canonEvents:new Set(), ambiguous:[] },
        evaluation});
    };
    expect(finish('r1:sch:0').records.flatMap(r=>r.schedules || [])[0]).toMatchObject({scheduleId:'r1:sch:0'});
    const missing = finish('r2:sch:0');
    expect(missing.records.flatMap(r=>r.schedules || [])).toEqual([]);
    expect(missing.warnings.join(' ')).toContain('已保留原安排');
  });
  it('does not close an unrelated job or a future appointment just because it has the same actor', () => {
    expect(active(duty(1,'set','门诊复查'), duty(2,'end','仓库交接'))).toHaveLength(1);
    const st = world(duty(1,'set','门诊复查', A, {starts: now + 10}), duty(2,'end','门诊复查')).state;
    expect(resolveSchedulesAt(st,now).upcoming).toHaveLength(1);
  });
});

describe('long games: cast and recall', () => {
  function gate(id: string, extra: Partial<GateInput['evaluation']['occurrences'][number]> = {}) {
    const text = '林晴与方岚交谈';
    return runGate({
      index: world(), pack, text, userText: '', userSource: null, mode: 'retained', clockTick: now,
      playerId: P, voice: {} as GateInput['voice'], claims: [], stagedHard: new Map(), plan: null, forced: false,
      retrieval: { entities: new Map(), occurrences: new Map(), entries: [], claims: [], canonEvents: new Set(), ambiguous: [] },
      evaluation: {
        decision: 'retain', scene_end: null, hard_checks: [], claim_checks: [], transitions: [], violations: [],
        state_claims: [], player_actions: [], present:[id, B], scene_entities:[id, B],
        occurrences: [{ ref:'x', actors:[id, B], quote:text, title:text, account:text, visibility:'restricted', knowers:[id], ...extra }],
      },
    });
  }
  it.each([A, '林晴'])('keeps exact reference %s', ref => {
    const r = gate(ref);
    expect(r.present).toContain(A);
    expect(r.records.flatMap(x => x.occurrences || [])[0].visibility.knower_ids).toEqual([A]);
  });
  it.each([A.slice(0,-1), A.slice(0,-1)+'9'])('warns on an unknown reference, without guessing or granting knowledge: %s', id => {
    const r = gate(id);
    expect(r.warnings.join(' ')).toContain(id);
    expect(r.present).toEqual([B]);
    expect(r.records.flatMap(x => x.occurrences || [])[0].visibility.knower_ids).toEqual([]);
  });
  it('issues unambiguous per-request references and only expands designated identity fields', () => {
    const idx = world();
    const refs = castReferences(idx, [A, B, A, 'unknown']);
    expect(refs).toHaveLength(2);
    const ref = refs[0].ref;
    const payload = { present:[ref, '@p99999999'], scene_entities:[ref],
      occurrences:[{ ref:'x', quote:ref, actors:[ref], affected:[ref], knowers:[ref] }] } as GateInput['evaluation'];
    expandCastReferences(payload, refs);
    expect(payload.present).toEqual([A, '@p99999999']);
    expect(payload.scene_entities).toEqual([A]);
    expect(payload.occurrences[0]).toMatchObject({ actors:[A], affected:[A], knowers:[A], quote:ref });
    const collidingId = A.slice(0,-1)+'8';
    const collision = world(rec(1, {runtimeEntities:[{id:collidingId, kind:'person', name:'乙', aliases:[], description:'向导'}]}));
    expect(castReferences(collision, [A, collidingId])).toEqual([]);
  });
  it('never turns a remote-only contact into a physical companion', () => {
    expect(gate(A, { channel: 'direct_message' }).present).not.toContain(A);
  });
  it('does not broadcast prior private meetings, remote-only claims or future events', () => {
    const idx = world(event(1, [A,B]), event(2,[A,B], { visibility: { mode: 'secret', knower_ids:[A,B] } }),
      event(3,[A,B], { channel: 'direct_message', visibility: { mode:'restricted', knower_ids:[A,B] } }),
      event(9,[A,B]));
    const x = retrieve(idx, { refs:[], claims:[], freeText:[], sceneEntityIds:[], presentIds:[A,B], causalSeedEntityIds:[], checkpointTick:6 });
    expect(x.occurrences.has('o1')).toBe(true);
    for (const id of ['o2','o3','o9']) expect(x.occurrences.has(id)).toBe(false);
  });
  it('keeps a shared reunion, its outcome, an agreement and the latest event, without private causes', () => {
    const idx = world(event(1,[A], {title:'单独交谈的秘密',visibility:{mode:'secret',knower_ids:[A]}}),
      event(2,[A,B], {title:'两人重逢', causes:['o1']}), event(3,[A,B], {title:'互相解释', causes:['o2']}),
      event(4,[A,B], {title:'约好下次见面'}), event(5,[A,B]), event(6,[A,B]), event(7,[A],{affected:[B]}));
    const base = { refs:[], claims:[], freeText:[], sceneEntityIds:[], causalSeedEntityIds:[], checkpointTick:8 };
    const retrieval = retrieve(idx, { ...base, presentIds:[A,B] });
    expect([...retrieval.occurrences.keys()].sort()).toEqual(['o2','o3','o4','o6']);
    const args = { pack,index:idx,retrieval,checkpointTick:8,origin:null,sceneLabel:'meeting',playerScope:[],
      plan:null,forced:false,stagedNotes:[],opportunities:[],budgetChars:200000,horizon:0 };
    const packet = buildPacket(args).text;
    expect(packet).toContain('两人重逢');
    expect(packet).not.toContain('单独交谈的秘密');
    expect(buildPacket({ ...args, forNpcMindPlan:true }).text).not.toContain('两人重逢');
    expect(buildPacket(args,true).text).not.toContain('两人重逢');
    expect(retrieve(idx, { ...base, presentIds:[A] }).occurrences.size).toBe(0);
  });
  it('checks ownership against known assignments before reusing an agenda', () => {
    const idx = world(duty(1,'set','负责远洋医疗团的轮值',A));
    const goal = '安排远洋医疗团下次轮值';
    expect(unsupportedDuty(idx,A,goal,now)).toBe(false);
    expect(unsupportedDuty(idx,B,goal,now)).toBe(true);
    expect(unsupportedDuty(idx,B,'拜访远洋医疗团',now)).toBe(false);
  });
  it('blocks agenda updates for someone outside the requested set', () => {
    const idx = world();
    const agenda = {entity_id:A, goal:'校核清单', progress:'已拿到文件', next_move:'提交文件',
      expected_beat:'等签字', public_summary:null, private_plan:'', location_id:null};
    const check = (ids: string[]) => filterLivingWorldOutput({agendas:[agenda], pulses:[]}, idx,pack,idx.state,now,null,
      {mode:'tick', agendaCandidates:ids});
    expect(check([B]).ops).toHaveLength(0);
    expect(check([A]).ops).toHaveLength(1);
  });
  it('hides outdated combat attire at the correct time, leaving unrelated injuries alone', () => {
    const st = world(rec(1, {statuses: ['衣衫不整', '手臂骨折'].map(text => ({text, entity:A, source:'play', until:'lasting'}))}),
      fact(4,'outfit','新外套')).state;
    expect(statusesOf(st,A,3)).toHaveLength(2);
    expect(statusesOf(st,A,6).map(x => x.text)).toEqual(['手臂骨折']);
  });
});
