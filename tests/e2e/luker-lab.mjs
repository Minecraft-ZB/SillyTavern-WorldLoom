import assert from 'node:assert/strict';
import { launch, dismissLukerOnboarding, connect, newChat, waitIdle, mock, sleep, ST_URL, MOCK_URL } from './lib.mjs';
assert.equal(process.env.WL_DISPOSABLE_LUKER, '1');
for (const url of [process.env.ST_URL, process.env.MOCK_URL]) {
  assert.match(url ?? '', /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.notEqual(new URL(url).port, '8000');
}
const mockOrigin = process.env.LUKER_MOCK_PORT ? 'http://127.0.0.1:' + Number(process.env.LUKER_MOCK_PORT) : MOCK_URL;
export async function ready(page) {
  await page.waitForFunction(() => !!window.CanonEngine?.engine && !!window.SillyTavern?.getContext, null, {timeout:60000});
  await sleep(1300);
  assert.ok(await page.evaluate(() => {
    const chars = SillyTavern.getContext().characters;
    return chars.length === 1 && chars[0].name === 'Seraphina';
  }), 'requires a stock disposable test account');
  await dismissLukerOnboarding(page);
  await connect(page, mockOrigin);
  await page.evaluate(() => {
    const $ = window.jQuery;
    $('#max_context_unlocked').prop('checked', true).trigger('change');
    $('#openai_max_context').val(64000).trigger('input').trigger('change');
  });
}

export async function testSession(launchBrowser = launch){
const {browser,context,page}=await launchBrowser();
const isolate = async ctx=>{
  await ctx.addInitScript(()=>{globalThis.__canonNoInstallCheck=true;});
  await ctx.route('**/*', r=>r.request().url().startsWith(ST_URL + '/')?r.continue():r.abort());
};
const current=p=>p.evaluate(()=>({
    name:SillyTavern.getContext().getCurrentChatId(),canWrite:CanonEngine.host.isWriter(),
    bound:!!CanonEngine.host.getCampaign(), version:CanonEngine.host.getCampaign()?.revision, conflict:!!CanonEngine.host.writeConflict(),
    state:CanonEngine.engine.campaign()?.recoveryState.status, phase:CanonEngine.engine.status.phase,
    messages:SillyTavern.getContext().chat.length,
}));
async function open(p,name) {
  if (p!==page) p.on('dialog', d=>d.accept());
  await p.goto(ST_URL,{waitUntil:'domcontentloaded'});
  await ready(p);
  if(!name)return;
  await p.evaluate(async name=>{
    const c=SillyTavern.getContext();
    if (c.characterId==null) await c.selectCharacterById(0);
    if (SillyTavern.getContext().getCurrentChatId()!==name) await (await import('/script.js')).openCharacterChat(name);
  },name);
  await sleep(1400);
  await dismissLukerOnboarding(p);
  await waitIdle(p);
  assert.equal((await current(p)).name,name);
}
async function boot(){
  await isolate(context);
  await open(page);
  await mock('/reset',{});
  await newChat(page);
  await dismissLukerOnboarding(page);
  assert.ok((await current(page)).canWrite);
}
  return {browser,context,page,isolate,current,open,boot};
}
export const writes=/^\/api\/chats\/(patch|meta\/patch|save)$/;
