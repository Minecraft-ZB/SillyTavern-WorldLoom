import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { analysisPrompt, applyPrompt, resolvePolicy } from '../../src/core';
import { sha256 } from '../../src/core/domain/util';
import { PROMPTS } from '../../src/core/runtime/prompts';
import { StHost } from '../../src/hosts/sillytavern/st';
import { storyForRetainedReview, storyForReview } from '../../src/hosts/sillytavern/story';
import { makeEngine, tick } from './fake';
import { ROOT } from './helpers';

const demoPackText = readFileSync(join(ROOT, 'examples', 'demo', 'demo.canon.json'), 'utf8');

const classicPatch =
  '<UpdateVariable><Analysis>时间推进十分钟</Analysis><JSONPatch>[{"op":"replace","path":"/time","value":"08:10"}]</JSONPatch></UpdateVariable>';
const minimalPatch = '<UpdateVariable><JSONPatch>[]</JSONPatch></UpdateVariable>';
const lowerPatch =
  '<update>\n<update_analysis>记录状态变更</update_analysis>\n<json_patch>[{"op":"replace","path":"/time","value":"08:10"}]</json_patch>\n</update>';

describe('R2 Bugfix #4: universal MVU variable footer with trailing choice/footer blocks', () => {
  it('strips classic <UpdateVariable><JSONPatch> and <StatusPlaceHolderImpl/> while preserving trailing <selection> and <action>', () => {
    expect(
      storyForReview(`正文${minimalPatch}<selection><font>走</font></selection><StatusPlaceHolderImpl/>`),
    ).toBe('正文<selection><font>走</font></selection>');

    expect(
      storyForReview(`正文${minimalPatch}<action>[Opt1] 继续</action><StatusPlaceHolderImpl/>`),
    ).toBe('正文<action>[Opt1] 继续</action>');
  });

  it('strips classic <UpdateVariable><JSONPatch> followed by <options>, <branches>, <details>, HTML comments, and <StatusPlaceHolderImpl/?>', () => {
    const prose = '雨声敲打着石板路，她抬手推开半掩的木门。';

    const withOptions = `${prose}\n${classicPatch}\n<options>1. 进入屋内\n2. 留在廊下</options>\n<StatusPlaceHolderImpl/>`;
    expect(storyForReview(withOptions)).toBe(`${prose}\n<options>1. 进入屋内\n2. 留在廊下</options>`);

    const withBranches = `${prose}\n${classicPatch}\n<branches><details open><summary>行动分支</summary>A &lt; B<br>继续调查</details></branches>\n<StatusPlaceHolderImpl />`;
    expect(storyForReview(withBranches)).toBe(
      `${prose}\n<branches><details open><summary>行动分支</summary>A &lt; B<br>继续调查</details></branches>`,
    );

    const withDetailsAndComments = `${prose}\n${classicPatch}\n<!-- 选项区 -->\n<details><summary>展开</summary><p>查看笔记</p></details>\n<StatusPlaceHolderImpl>\n<!-- footer -->\n`;
    const cleanedDetails = storyForReview(withDetailsAndComments);
    expect(cleanedDetails).not.toContain('<UpdateVariable>');
    expect(cleanedDetails).not.toContain('JSONPatch');
    expect(cleanedDetails).not.toContain('StatusPlaceHolderImpl');
    expect(cleanedDetails).toContain(prose);
    expect(cleanedDetails).toContain('<details><summary>展开</summary><p>查看笔记</p></details>');
    expect(cleanedDetails).toContain('<!-- footer -->');

    // Multiple trailing balanced footer blocks + placeholder placed before trailing <action>
    const multiFooter = `${prose}${minimalPatch}<StatusPlaceHolderImpl/><action>[Opt1] 试探</action>\n<!-- split -->\n<branches>B1</branches>`;
    expect(storyForReview(multiFooter)).toBe(`${prose}<action>[Opt1] 试探</action>\n<!-- split -->\n<branches>B1</branches>`);

    // Trailing HTML comments only after </UpdateVariable> + <StatusPlaceHolderImpl/>
    const commentsOnly = `${prose}\n${minimalPatch}\n<!-- 累计:1/500 -->\n<StatusPlaceHolderImpl/>`;
    expect(storyForReview(commentsOnly)).toBe(`${prose}\n<!-- 累计:1/500 -->`);

    // Case-insensitive tags
    const mixedCase = `${prose}<updatevariable><jsonpatch>[]</jsonpatch></updatevariable><ACTION id="a1">继续</ACTION><statusplaceholderimpl />`;
    expect(storyForReview(mixedCase)).toBe(`${prose}<ACTION id="a1">继续</ACTION>`);

    // Standalone trailing <StatusPlaceHolderImpl> with trailing HTML comments (no variable block)
    const placeholderWithComment = `${prose}<StatusPlaceHolderImpl/>\n<!-- end -->`;
    expect(storyForReview(placeholderWithComment)).toBe(`${prose}\n<!-- end -->`);
  });

  it('strips lowercase <update><json_patch> followed by <action>, <branches>, <details>, HTML comments, and <StatusPlaceHolderImpl/>', () => {
    const prose = '灯塔的光束扫过海面，雾气渐渐散去。';

    const withAction = `${prose}${lowerPatch}<action>[Opt1] 登塔</action><StatusPlaceHolderImpl/>`;
    expect(storyForReview(withAction)).toBe(`${prose}<action>[Opt1] 登塔</action>`);

    const withBranches = `${prose}\n${lowerPatch}\n<branches><details><summary>下一步</summary>出发</details></branches>\n<!-- note -->\n<StatusPlaceHolderImpl/>`;
    const cleaned = storyForReview(withBranches);
    expect(cleaned).not.toContain('<update>');
    expect(cleaned).not.toContain('<json_patch>');
    expect(cleaned).not.toContain('StatusPlaceHolderImpl');
    expect(cleaned).toContain(prose);
    expect(cleaned).toContain('<branches><details><summary>下一步</summary>出发</details></branches>');
  });

  it.each([
    ['plain narrative prose after </UpdateVariable>', `正文${minimalPatch}正文二`],
    ['plain prose after </UpdateVariable> with placeholder', `正文${minimalPatch}正文二<StatusPlaceHolderImpl/>`],
    ['plain prose after trailing <action>', `正文${minimalPatch}<action>[Opt1] 继续</action>后续正文`],
    ['plain prose after trailing HTML comment', `正文${minimalPatch}<!-- note -->后续正文`],
    ['missing <JSONPatch> inside <UpdateVariable>', '正文<UpdateVariable>1</UpdateVariable>'],
    ['missing <JSONPatch> with <action> and placeholder', '正文<UpdateVariable>1</UpdateVariable><action>走</action><StatusPlaceHolderImpl/>'],
    ['missing <json_patch> inside lowercase <update>', '正文<update>今日值班表</update><action>查看</action>'],
    ['unclosed <UpdateVariable>', '正文<UpdateVariable><JSONPatch>[]</JSONPatch>'],
    ['unclosed <action> after </UpdateVariable>', `正文${minimalPatch}<action>[Opt1] 未闭合`],
    ['unclosed <action> after </UpdateVariable> with placeholder', `正文${minimalPatch}<action>[Opt1] 未闭合<StatusPlaceHolderImpl/>`],
    ['unclosed <action> after lowercase </update>', `正文${lowerPatch}<action>[Opt1] 未闭合<StatusPlaceHolderImpl/>`],
    ['nested unclosed <action> after </UpdateVariable>', `正文${minimalPatch}<action><action>内层</action>`],
    ['mismatched closing footer tag', `正文${minimalPatch}<action>选项</options>`],
    ['stray closing footer tag after balanced block', `正文${minimalPatch}<action>选项</action></action>`],
    ['unclosed HTML comment after </UpdateVariable>', `正文${minimalPatch}<!-- 未闭合注释`],
    ['smuggled <story_scene> inside trailing <action>', `正文${minimalPatch}<action><story_scene>偷渡正文</story_scene></action>`],
    ['duplicate <UpdateVariable> separated by prose', `前文${minimalPatch}正文${minimalPatch}`],
    ['consecutive duplicate <UpdateVariable>', `正文${minimalPatch}${minimalPatch}`],
    ['duplicate <UpdateVariable> inside trailing <action>', `正文${minimalPatch}<action>${minimalPatch}</action>`],
    ['earlier <update> in rest before lowercase MVU block', `前文<update>旧公告</update>正文\n${lowerPatch}<action>走</action>`],
    ['empty prose before <UpdateVariable> even with trailing <action>', `${minimalPatch}<action>走</action><StatusPlaceHolderImpl/>`],
    ['stray closing </UpdateVariable> in rest', `正文</UpdateVariable>${minimalPatch}<action>走</action>`],
    ['placeholder alone with no prose', '<StatusPlaceHolderImpl/>'],
    ['placeholder in the middle of narrative prose', '正文一<StatusPlaceHolderImpl/>正文二'],
  ])('keeps unsafe, malformed, or duplicate footer replies untouched (%s)', (_label, raw) => {
    expect(storyForReview(raw)).toBe(raw);
  });

  it('strips <action> and <branches> in <story_scene>, custom scene alias, and storyForRetainedReview', () => {
    const withSceneAndAction =
      `<story_scene><locator>港口 08:10</locator>海风卷起纸页。</story_scene>\n${classicPatch}\n<action>[Opt1] 追上去</action>\n<StatusPlaceHolderImpl/>`;
    expect(storyForReview(withSceneAndAction)).toBe('港口 08:10\n海风卷起纸页。');

    const withSceneAndBranches =
      `<story_scene>钟声在塔顶回荡。</story_scene>\n${lowerPatch}\n<branches><details><summary>分支</summary>A</details></branches><StatusPlaceHolderImpl/>`;
    expect(storyForReview(withSceneAndBranches)).toBe('钟声在塔顶回荡。');

    const withCustomScene =
      `<正文>雨停了。</正文><player_status>晴</player_status>${minimalPatch}<action>前进</action><branches>停下</branches><StatusPlaceHolderImpl/>`;
    expect(storyForReview(withCustomScene, '', { scene: '正文', status: 'player_status' })).toBe('雨停了。');

    // Unclosed <action> after <story_scene> still bails out cleanly for safety
    const brokenSceneAction = '<story_scene>钟声在塔顶回荡。</story_scene><action>未闭合';
    expect(storyForReview(brokenSceneAction)).toBe(brokenSceneAction);

    // storyForRetainedReview strips <action>, <branches>, comments, MVU footers, and placeholders
    const retainedPlain =
      `她收起折扇，向窗外望去。\n${classicPatch}\n<action>[Opt1] 离开茶馆</action>\n<!-- 累计:2/500 -->\n<StatusPlaceHolderImpl/>`;
    expect(storyForRetainedReview(retainedPlain)).toBe('她收起折扇，向窗外望去。');

    const retainedLower =
      `港口重新归于寂静。\n${lowerPatch}\n<action>[Opt1] 返航</action>\n<branches>备用路线</branches><StatusPlaceHolderImpl/>`;
    expect(storyForRetainedReview(retainedLower)).toBe('港口重新归于寂静。');
  });

  it('strips trailing MVU footer + <StatusPlaceHolderImpl/> in a simulated engine turn while preserving full stored reply', async () => {
    const demo = JSON.parse(demoPackText);
    demo.coverage.start = { day: -10, minute: 0 };
    demo.initial_state.at = demo.coverage.start;

    const x = makeEngine({ maxRepairs: 2 });
    Object.assign(x.host, { reviewText: StHost.prototype.reviewText });
    await x.engine.bind(JSON.stringify(demo), { startTick: tick(1, 8), mode: 'new' });
    await x.engine.reconcile('start', { allowModel: true });
    x.model.calls.length = 0;

    const prose = '雾气在码头边缘散开，守夜人熄灭了手里的风灯。';
    const rawReply = `${prose}\n\n${classicPatch}\n<action>[Opt1] 上前搭话</action>\n<StatusPlaceHolderImpl/>`;
    x.host.addUser('我站在栈桥边观察。');
    x.model.draft(rawReply);
    x.model.on('evaluate', (i) => /<UpdateVariable>|<JSONPatch>|StatusPlaceHolderImpl/i.test(i.candidate), {
      decision: 'repair',
      violations: [{ code: 'engine_label_leak', quote: '<UpdateVariable>', detail: 'MVU footer leaked into evaluate' }],
    });

    expect(await x.engine.runOperation('normal')).toBe(true);
    expect(x.model.tasks('draft')).toHaveLength(1);
    expect(x.model.tasks('evaluate')).toHaveLength(1);
    expect(x.model.tasks('evaluate')[0].input.candidate).toBe(`${prose}\n\n<action>[Opt1] 上前搭话</action>`);
    expect(x.host.persisted.chat.at(-1)?.text).toBe(rawReply);
    expect(x.engine.lastTrace!.attempts[0].candidateHash).toBe(sha256(rawReply));
  });
});

describe('R2 Bugfix #4: universal non-engine card wrapper guard in evaluate prompts', () => {
  const expectedPhrase =
    'Canon Engine internal labels/JSON leaking into prose (e.g. "[CANON ENGINE", "ACTUAL HISTORY", "CANON SCHEDULE", "MIND PLAN", or raw internal analysis JSON; NEVER flag a character card\'s or preset\'s own XML display, status, scene, choice or draft wrapper tags or HTML comments as an engine label leak)';

  it('distinguishes Canon Engine leaks from character card / preset XML wrappers in PROMPTS.evaluate, analysisPrompt, and applyPrompt', () => {
    const legacy = resolvePolicy(false, []);
    const guided = resolvePolicy(true, [{ rules: { evaluate: { note: '保持客观审阅。' } } }]);

    const variants = [
      PROMPTS.evaluate,
      analysisPrompt(legacy, 'evaluate'),
      analysisPrompt(guided, 'evaluate'),
      applyPrompt(guided, 'evaluate', PROMPTS.evaluate),
    ];

    for (const prompt of variants) {
      expect(prompt).toContain(expectedPhrase);
      expect(prompt).not.toContain('engine labels/JSON in prose');
      expect(prompt).toContain('[CANON ENGINE');
      expect(prompt).toContain('ACTUAL HISTORY');
      expect(prompt).toContain('CANON SCHEDULE');
      expect(prompt).toContain('MIND PLAN');
      expect(prompt).toContain("NEVER flag a character card's or preset's own XML display, status, scene, choice or draft wrapper tags or HTML comments");
    }

    // Guided policy still keeps concise prompt strictly shorter and preserves SHAPE verbatim
    const guidedEval = analysisPrompt(resolvePolicy(true, []), 'evaluate');
    expect(guidedEval.length).toBeLessThan(PROMPTS.evaluate.length * 0.9);
    expect(guidedEval.split('SHAPE: ')[1]).toBe(PROMPTS.evaluate.split('SHAPE: ')[1]);
  });

  it('contains zero card-specific hardcoding in the leak-guard clause and has no stale replace in prompt-policy.ts', () => {
    const policySource = readFileSync(join(ROOT, 'src', 'core', 'runtime', 'prompt-policy.ts'), 'utf8');
    expect(policySource).not.toContain("replace('engine labels/JSON in prose'");

    const match = PROMPTS.evaluate.match(/Canon Engine internal labels\/JSON leaking into prose \([^)]+\)/);
    expect(match).not.toBeNull();
    // Guard clause uses universal category terms only (no XML tag literal hardcoding)
    expect(match![0]).not.toMatch(/<[a-z0-9_:-]+>/i);
  });
});
