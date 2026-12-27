// A stock network-isolated Luker, the demo pack, and scripted completions only.
import assert from 'node:assert/strict';
import { launch, waitIdle, logs, mock, packText, bind, send, chat, engineState } from './lib.mjs';
import { testSession } from './luker-lab.mjs';

const mobile = !process.env.BENCH_PC;
const errors = [];
const { browser, page, boot, current, open } = await testSession(async () => {
  const { browser } = await launch();
  const context = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
    : { viewport: { width: 1400, height: 1000 } });
  const page = await context.newPage();
  page.on('dialog', d => d.accept());
  page.on('pageerror', e => errors.push(e.message.slice(0, 120)));
  return { browser, context, page };
});
const contact = (actors, quote) => ({ actors, quote, kind: 'invitation', scope_kind: 'event', scope_ref: 'medic-ambush', scope_label: '', opportunity_id: null });
const beat = (title, actors, site, quote) => ({ ref: 'o', title, account: quote, quote, actors, locations: [site], visibility: 'public',
  affected: [], causes: [], ref_phrases: [], knowers: [], origin: 'gm' });
async function turn(input, reply, patch, statements = []) {
  await mock('/control', { clearLogs: true, mainQueue: [reply], taskRules: [
    { task: 'extract_user', patch: { statements } }, { task: 'evaluate', patch },
  ] });
  await send(page, input);
  assert.equal((await current(page)).phase, 'idle');
  assert.ok((await chat(page)).at(-1).mes.includes(reply), 'visible reply missing');
  assert.ok((await page.locator('#chat .mes').last().innerText()).includes(reply.slice(0, 5)));
  const log = await logs();
  assert.equal(log.filter(r => r.type === 'main').length, 1);
  return log;
}
const snapshot = () => page.evaluate(() => {
  const v = CanonEngine.engine.integrationView(true);
  return { labels: v.contacts.map(x => x.quote), ids: v.contacts.map(x => x.recordId), decisions: v.contacts.map(x => x.answer),
    pending: v.unanswered, inPlay: v.contacts.map(x => x.inPlay) };
});
try {
  await boot();
  const pack = JSON.parse(packText());
  pack.predicates.push({ id: 'location', description: 'where', value_type: 'entity_ref' });
  pack.entities.push({ ...pack.entities.find(e => e.id === 'harbor'), name: 'North Base', id: 'base' });
  Object.assign(pack.events[0], { classification: 'SOFT', outcomes: [], canonical_preconditions: { all: [] },
    canonical_effects: [{ op: 'set', fact: { entity_id: 'mira', predicate: 'location', value: 'harbor' }, until: 'lasting' }] });
  pack.events[1].canonical_preconditions = { all: [] };
  await bind(page, JSON.stringify(pack), 1440 + 540);
  await waitIdle(page);
  if (!await page.evaluate(() => CanonEngine.engine.current.index.playerId)) await turn('我看向窗外。', '海风吹过港口。', {});
  const back = 'Mira 已经撤回 North Base。';
  await turn('问问交班的安排。', back + '议会请你去下层甲板。Mira 请你来舰桥交班。', {
    contacts: [contact(['council'], '请你去下层甲板'), contact(['mira'], '请你来舰桥交班')],
    occurrences: [beat('归队', ['mira'], 'base', back)],
    transitions: [{ op: 'set', entity_id: 'mira', predicate: 'location', value: 'base', quote: back, occurrence_ref: 'o', until: 'lasting' }],
  });
  const first = await snapshot();
  assert.deepEqual(first.pending, first.ids);
  assert.equal(first.ids.length, 2);
  assert.equal((await engineState(page)).facts['mira|location'], 'base');
  const vague = { kind: 'engagement', quote: '好的', summary: 'MISBOUND lower deck', entities: [], facts: [], event_id: null, time: null,
    ambiguous: false, stance: 'accepted', scope_kind: 'contact', scope_ref: first.ids[0], scope_label: null, until: null };
  await turn('好的。', '走廊里一时很安静。', {}, [vague]);
  assert.deepEqual(await snapshot(), first);
  const answer = 'Mira，我跟你去舰桥交班';
  const requests = await turn(answer + '。', 'Mira 问，晚些时候还去巡逻吗？', {
    contacts: [contact(['mira'], '晚些时候还去巡逻吗')],
  }, [{ ...vague, quote: answer }]);
  const read = requests.find(r => r.task === 'extract_user').input.engagement_context.recent_contacts;
  assert.equal(read[0].status, 'open');
  assert.ok(read[0].time && read[0].expires);
  const main = JSON.stringify(requests.find(r => r.type === 'main').messages);
  assert.match(main, /BRANCH CONFLICT/);
  assert.doesNotMatch(main, /MISBOUND/);
  const accepted = await snapshot();
  assert.deepEqual(accepted.decisions, [null, 'accepted', null]);
  assert.deepEqual(accepted.pending, [first.ids[0], accepted.ids[2]]);
  assert.ok(!accepted.inPlay.some(Boolean));
  console.log('PASS two open invitations, ambiguous reply, wrong ID corrected by actor and place, future request untouched, original route flagged');
  const quote = '海港出现了两个身份不明的观察者。';
  const time = { day: 1, minute: 721 };
  const after = await turn('我看了一会儿记录，等到中午。', quote + '时钟指向十二点零一分。', {
    scene_end: { lo: time, hi: time, precision: 'minute' },
    occurrences: [{ ...beat('陌生人', ['union'], 'harbor', quote), pack_event_id: pack.events[0].id, disposition: 'occurred' }],
    transitions: [{ op: 'set', entity_id: 'mira', predicate: 'location', value: 'harbor', quote, occurrence_ref: 'o', until: 'lasting' }],
  });
  const reviewed = after.find(r => r.task === 'evaluate')?.input.canon_events_now;
  assert.match(reviewed.find(e => e.id === pack.events[0].id).original, /BRANCH CONFLICT/);
  const state = await engineState(page);
  if (state.facts['mira|location'] !== 'base') {
    console.log('trace', await page.evaluate(() => JSON.stringify({
      facts:CanonEngine.engine.current.index.state.facts.get('mira|location'),
      records:CanonEngine.engine.current.index.state.records.slice(-9).map(r=>[r.kind,r.summary,r.disposition,r.occurrences?.[0]?.afterOf,r.factsSetOrUnset]),
      warnings:Object.values(CanonEngine.engine.campaign().interpretations).flat().slice(-2).map(i=>i.warnings),
    })));
  }
  assert.equal(state.facts['mira|location'], 'base');
  assert.equal(state.dispositions[pack.events[0].id], 'omitted');
  assert.equal(state.dispositions[pack.events[1].id], 'occurred');
  assert.ok(!after.some(r => r.task === 'adjudicate' && r.input.candidate?.id === pack.events[0].id));
  const independent = () => page.evaluate(() => [...CanonEngine.engine.current.index.state.occurrences.values()]
    .filter(o => o.title === '陌生人' && !o.packEventId && !o.inProgressOf && !o.afterOf).length);
  assert.equal(await independent(), 1);
  console.log('PASS unrelated witnesses, no forced return, crossed two deadlines, no model judgement on displaced route');
  const original = (await chat(page)).map(m => m.mes);
  const name = (await current(page)).name;
  const count = (await logs()).length;
  await open(page, name);
  assert.deepEqual((await chat(page)).map(m => m.mes), original);
  assert.deepEqual((await engineState(page)).dispositions, state.dispositions);
  assert.deepEqual((await snapshot()).decisions, accepted.decisions);
  assert.equal(await independent(), 1);
  assert.equal((await logs()).length, count);
  assert.deepEqual(errors, []);
  console.log('PASS', mobile ? '390x844 touch' : 'desktop', 'reload preserves messages, decisions and results, zero extra requests, zero page errors');
} catch (e) {
  console.log('check', await current(page).catch(() => null), await snapshot().catch(() => null),
    (await engineState(page).catch(() => null))?.status?.issue, (await logs()).map(r => r.task || r.type));
  throw e;
} finally {
  await browser.close();
}
