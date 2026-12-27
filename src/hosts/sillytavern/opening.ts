// Derive advice only from the opened conversation. Never record the greeting, choose
// a world, scan a book, or start a model task while the console is rendering.
export interface OpeningSurvey {
  count: number;
  players: number;
  omittedGreeting: boolean;
  greetingMenu: boolean;
  worlds: boolean;
  books: number;
  structured: boolean;
  status: boolean;
  bridge: boolean;
  alternatives: number;
  activeJob?: boolean;
  materialIssue?: string;
  booksChanged?: boolean;
}

interface Message { is_user?: boolean; mes?: unknown }
export function surveyOpening(story: readonly Message[], opts: {
  omittedGreeting: boolean; greeting?: unknown; alternatives?: number; books?: number;
  profiles?: number; bridge?: boolean; mixedBooks?: boolean;
}): OpeningSurvey {
  const intro = String(opts.greeting ?? '').slice(0, 8000);
  const tail = story.slice(-5).filter(m => !m.is_user).map(m=>String(m.mes ?? '').slice(-8000)).join('\n');
  const sample = intro + '\n' + tail;
  const worlds = !!opts.mixedBooks || !!opts.profiles ||
    /多世界观|选择.{0,6}(?:世界|路线|模组|时代|时间线)|世界观.{0,6}(?:选择|切换)|\bMOD\b/i.test(intro);
  return {
    count: story.length,
    players: story.filter(m => m.is_user).length,
    omittedGreeting: opts.omittedGreeting,
    greetingMenu: /捏人|创建(?:你的)?角色|创建人物|填写.{0,6}(?:资料|档案|人设)|角色创建|开局(?:选项|菜单|设置)|选择.{0,5}(?:身份|出身|开局)|<init_data\b|character creation/i.test(intro),
    worlds, books: opts.books ?? 0, bridge: !!opts.bridge, alternatives: opts.alternatives ?? 0,
    structured: /<(?:story_scene|story_driver|selection|affinity|combat_driver|thinking|正文|content)\b/i.test(sample),
    status: /<(?:status|player_status|UpdateVariable|JSONPatch|StatusPlaceHolder|init_data)\b|\bMVU\b|状态栏/i.test(sample),
  };
}

export type OpeningAction = 'later' | 'world-profiles' | 'chat-only-bind' | 'atlas' | 'reuse' | 'connection';
export function recommendOpening(s: OpeningSurvey, o: { configured: boolean; profileChosen: boolean; reusable: boolean }) {
  const idea = (action: OpeningAction, heading: string, reason: string) => ({action,heading,reason});
  if (!s.players && (s.greetingMenu || s.worlds && !o.profileChosen))
    return idea('later', '先按角色卡完成开场', '这张卡可能需要捏人或选世界。可以先回去聊几轮，选好后再从魔棒打开世界织机。');
  if (s.worlds && !o.profileChosen)
    return idea('world-profiles','先核对这次玩的世界','多条路线可以分开建档。选错世界会混用资料，确认后再读世界书。');
  if (!o.configured)
    return idea('connection','选一个后台分析连接','它负责记录剧情。选连接本身不发请求，之后分析新消息或补读旧楼可能计费。');
  if (s.activeJob)
    return idea('atlas','先查看上次的解析进度','这个世界还有正在处理或已暂停的任务。先核对已有结果，查看进度不会自动续跑。');
  if (s.booksChanged)
    return idea('atlas','先核对变动的世界书','上次关联之后，挂载内容或条目开关发生了变化。先查看变动，确认后再决定是否更新。');
  if (o.reusable)
    return idea('reuse','可以沿用上次的资料','这份资料已确认属于本卡的这个世界，文件和世界书已核对。只复用资料，聊天与手动纠正分开。若世界书已改，请先重新检查。');
  if (s.count > 1 || s.players)
    return idea('chat-only-bind','从现在接着玩', '默认跳过已有消息，旧聊天不会被删除，也不会自动变成插件记忆。需要记住前情，可以在预览里选补读范围。');
  if (s.books)
    return idea('atlas','先看看这张卡的世界书','可先检查条目和开关。确认解析才会使用模型，也可以只用聊天建档，稍后再补资料。');
  if (s.count === 1)
    return idea('chat-only-bind','先决定要不要读开场白','剧情开场可以付费补读。若只是选单或说明，保持默认跳过即可。');
  return idea('chat-only-bind','只用聊天就能开局',s.omittedGreeting
    ? '你已设置忽略首条开场白。它会保留在聊天里，不参与本次接管。'
    : '暂时没看到需要接管的消息。可以从下一条开始记录，之后再加世界书或原作资料。');
}

export function openingChecks(s: OpeningSurvey): string[] {
  const notes: string[] = [];
  if (s.materialIssue) notes.push(s.materialIssue);
  if (s.omittedGreeting) notes.push('已按设置略过首条开场白，不会再扣掉第一条玩家消息。');
  if (s.alternatives) notes.push('只按当前选中的开场接管，其他候选不计入楼数。');
  if (s.structured) notes.push('最近的回复里有分段标签。启用后可用「本局体检」检查正文范围。');
  if (s.status || s.bridge) notes.push(s.bridge
    ? '已有变量桥接配置，请核对哪些物品、余额由原卡管理。'
    : '可能有原卡状态栏。启用后请核对物品和余额的分工，不会自动接管原卡变量。');
  if (s.worlds) notes.push('有多世界或分支线索，请核对档案和开关。这里不会替你切换。');
  return notes;
}
