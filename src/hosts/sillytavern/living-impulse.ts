// Zero-style-intrusion optional roleplay stance impulse sampler (M28.7).
// - Default mode (`compliant`) is a pure no-op (zero injection, clears EXT_LIVING_KEY).
// - Experimental mode (`natural`) injects <= 2 short structural lines into its own IN_CHAT depth-1 slot,
//   never touches prose style, never spoils the rolled bucket in UI, and auto-skips explicit OOC turns.
import { sha256 } from '../../core';

export const EXT_LIVING_KEY = 'canon_engine_living';

export type LivingMode = 'compliant' | 'natural';
export const LIVING_MODE_DEFAULT: LivingMode = 'compliant';

export type LivingImpulseBucket = 'gravity' | 'insist' | 'yield' | 'pivot';
export type LivingSceneKind = 'daily' | 'conflict';

export const LIVING_IMPULSE_BUCKETS: readonly LivingImpulseBucket[] = [
  'gravity',
  'insist',
  'yield',
  'pivot',
];

export const LIVING_IMPULSE_WEIGHTS: Readonly<Record<LivingImpulseBucket, number>> = {
  gravity: 40,
  insist: 22,
  yield: 18,
  pivot: 20,
};

/** Exact structural-only skeleton templates (<= 80 chars, 1 line each, zero prose-style coaching). */
export const LIVING_IMPULSE_TEMPLATES: Readonly<Record<LivingImpulseBucket | 'daily', string>> = {
  gravity: '[状态参考，勿复述] 角色按自身性格重心行事，不必一味顺从或立刻妥协。',
  insist: '[状态参考，勿复述] 角色此轮执念偏重：明面劝不住时会坚持同行、抢先行动或暗中请人介入。',
  yield: '[状态参考，勿复述] 角色此轮感性上难得破例顺从放手，不硬顶到底也不讲大道理。',
  pivot: '[状态参考，勿复述] 角色此轮可跳出常规回应顺序，顺势提出一个意外但合理的想法或约定。',
  daily: '[场景节奏，勿复述] 寻常日常：衣物与已知喜好保持背景默契，不必刻意重复描写；若为反复发生的同类互动，不再重演初次标准反应。',
};

export interface LivingImpulseInput {
  mode?: unknown;
  chatId?: string | null;
  floor?: number;
  rerollSalt?: number | string;
  latestUserText?: string;
  previousGmText?: string;
  oocKeyword?: string;
  dryRun?: boolean;
  /** When false (e.g. mid-turn repair pass), evaluates against `< floor` history without overwriting history. */
  commit?: boolean;
}

export interface LivingImpulseResult {
  active: boolean;
  mode: LivingMode;
  skippedReason?: 'compliant' | 'ooc' | 'dry_run';
  scene?: LivingSceneKind;
  bucket?: LivingImpulseBucket;
  text: string;
  floor?: number;
  seed?: string;
}

interface FloorBucketRecord {
  floor: number;
  bucket: LivingImpulseBucket;
}

const MAX_TRACKED_CHATS = 32;
const MAX_HISTORY_PER_CHAT = 64;

const DEFAULT_OOC_WRAPPER_RE = /[（(\[【]\s*ooc\s*[:：]|(?:^|\n)\s*(?:\/\/\s*)?ooc\s*[:：]/i;

const CONFLICT_CHOICE_RE = new RegExp(
  [
    // 劝阻 / 拦阻 / 警告
    '别去|不要去|别管|不要管|别插手|别掺和|别冲动|别冒险|别跟着|别再|不准|不许|别这样|算了吧|放弃吧|听我的|听话|冷静|住手|停手|拦住|拦在|劝|阻止|警告|太危险|别逞强|别硬撑|你留下|我自己去|让我自己|一个人去',
    // 拒绝 / 推辞 / 划界
    '拒绝|不同意|不行|不可以|没门|办不到|做不到|没兴趣|不需要|不用了|不必了|别烦我|别打扰|离我远点|少管闲事|与你无关|跟你没关系|我拒绝|不可能|休想|免谈',
    // 冲突 / 对峙 / 危机 / 争执
    '争执|争吵|吵架|质问|逼问|威胁|对抗|冲突|决裂|翻脸|动手|打起来|拔刀|拔剑|开火|袭击|埋伏|追杀|追兵|围堵|敌人|敌对|反目|背叛|骗我|撒谎|隐瞒|交代|摊牌|真相|危机|紧急|出事了|救命|受伤|中毒|失踪|绑架|挟持|拼命|对决|谈判|筹码|审讯',
    // 选择 / 抉择 / 站队 / 承诺
    '选哪|怎么选|二选一|选择|决定|答应我|保证|发誓|站哪边|帮谁|立场|条件|代价|赌一把|去还是留|留下来|跟我走|跟他走|非要去',
    // 邀约 / 请求 / 试探
    '一起去|要不要去|愿不愿意|能不能|可不可以|帮我一个忙|拜托你|陪我去|和我一起|跟我一起|约个|约会|同行|组队|合作|联手|加入|去不去|答不答应|好不好|行不行',
    // English equivalents
    "\\b(?:don'?t go|stay out|back off|don'?t follow|let me go alone|listen to me|too dangerous|calm down|warn(?:ing)?|forbid|refuse|no way|i won'?t|leave me alone|decline|reject|fight|attack|ambush|threaten|betray|confront|conflict|crisis|emergency|hostage|enemy|duel|interrogate|ultimatum|choose|choice|decide|decision|promise me|swear|which side|stay or go|come with me|join me|team up|cooperate|go together|will you|would you|please help|favor)\\b",
  ].join('|'),
  'i',
);

const STRONG_CONFRONTATION_RE = new RegExp(
  [
    '拦住|拦在|别去|不要去|不准|不许|拒绝|威胁|质问|逼问|拔刀|拔剑|袭击|埋伏|围堵|敌人|背叛|二选一|做出选择|答不答应|非要去|危机|救命|摊牌|最后通牒|条件|谈判',
    "\\b(?:don'?t go|forbid|refuse|threaten|ambush|attack|hostage|enemy|betray|ultimatum|choose now|crisis|emergency)\\b",
  ].join('|'),
  'i',
);

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function normalizeLivingMode(v: unknown): LivingMode {
  return v === 'natural' ? 'natural' : 'compliant';
}

/** Detect explicit player meta-instructions like `(OOC:` or `（OOC：` so the impulse silently steps aside. */
export function hasExplicitOocDirective(text: string, oocKeyword?: string): boolean {
  const raw = String(text || '');
  if (!raw.trim()) return false;
  if (DEFAULT_OOC_WRAPPER_RE.test(raw)) return true;
  const kw = String(oocKeyword || '').trim();
  if (kw && kw.toLowerCase() !== 'ooc') {
    const escaped = escapeRegExp(kw);
    const customRe = new RegExp(`[（(\\[【]\\s*${escaped}\\s*[:：]|(?:^|\\n)\\s*(?:\\/\\/\\s*)?${escaped}\\s*[:：]`, 'i');
    if (customRe.test(raw)) return true;
  }
  return false;
}

/** Classify whether the current turn involves persuasion/choice/conflict/invitation/refusal vs ordinary daily flow. */
export function detectLivingSceneKind(latestUserText: string, previousGmText?: string): LivingSceneKind {
  const user = String(latestUserText || '').trim();
  if (user && CONFLICT_CHOICE_RE.test(user)) return 'conflict';
  const prev = String(previousGmText || '').trim();
  if (prev) {
    const tail = prev.slice(-160);
    if (STRONG_CONFRONTATION_RE.test(tail)) return 'conflict';
  }
  return 'daily';
}

/** Extract deterministic floor count and latest user / preceding GM texts from a SillyTavern chat array. */
export function extractLatestTurnTexts(
  chat: readonly { is_user?: boolean; is_system?: boolean; mes?: unknown }[] | null | undefined,
  excludeLastAssistant = false,
): { floor: number; latestUserText: string; previousGmText: string } {
  const list = Array.isArray(chat) ? chat : [];
  let end = list.length;
  if (excludeLastAssistant && end > 0) {
    const tail = list[end - 1];
    if (tail && !tail.is_user && !tail.is_system) end--;
  }
  let latestUserIdx = -1;
  for (let i = end - 1; i >= 0; i--) {
    const m = list[i];
    if (m && m.is_user && !m.is_system) {
      latestUserIdx = i;
      break;
    }
  }
  const latestUserText = latestUserIdx >= 0 ? String(list[latestUserIdx]?.mes ?? '') : '';
  let previousGmText = '';
  const gmSearchStart = latestUserIdx >= 0 ? latestUserIdx - 1 : end - 1;
  for (let i = gmSearchStart; i >= 0; i--) {
    const m = list[i];
    if (m && !m.is_user && !m.is_system) {
      previousGmText = String(m.mes ?? '');
      break;
    }
  }
  return { floor: end, latestUserText, previousGmText };
}

function hashToUnitFloat(seed: string): number {
  const hex = sha256(seed).slice(0, 8);
  const n = Number.parseInt(hex, 16) >>> 0;
  return n / 0x100000000;
}

export interface LivingImpulseSampler {
  sample(input: LivingImpulseInput): LivingImpulseResult;
  clearChat(chatId?: string | null): void;
  reset(): void;
  lastDebug(): LivingImpulseResult | null;
}

/**
 * Create an isolated deterministic impulse sampler with floor-indexed 2-turn cooldown:
 * - Pruning records with `record.floor >= currentFloor` guarantees exact reproducibility after floor deletion.
 * - Weighting sets any bucket appearing twice consecutively to weight 0 (mathematically preventing >= 3 streaks)
 *   and damps recent-1 / recent-2 repeats while preserving long-run proportions.
 */
export function createLivingImpulseSampler(): LivingImpulseSampler {
  const historyByChat = new Map<string, FloorBucketRecord[]>();
  let lastResult: LivingImpulseResult | null = null;

  function touchChat(chatKey: string, records: FloorBucketRecord[]): void {
    historyByChat.delete(chatKey);
    historyByChat.set(chatKey, records.slice(-MAX_HISTORY_PER_CHAT));
    while (historyByChat.size > MAX_TRACKED_CHATS) {
      const oldest = historyByChat.keys().next().value;
      if (oldest === undefined) break;
      historyByChat.delete(oldest);
    }
  }

  return {
    sample(input: LivingImpulseInput): LivingImpulseResult {
      const mode = normalizeLivingMode(input.mode);
      const floor = Number.isFinite(input.floor) ? Math.max(0, Math.floor(Number(input.floor))) : 0;

      if (input.dryRun) {
        return { active: false, mode, skippedReason: 'dry_run', text: '', floor };
      }
      if (mode !== 'natural') {
        const res: LivingImpulseResult = { active: false, mode: 'compliant', skippedReason: 'compliant', text: '', floor };
        lastResult = res;
        return res;
      }
      if (hasExplicitOocDirective(input.latestUserText || '', input.oocKeyword)) {
        const res: LivingImpulseResult = { active: false, mode: 'natural', skippedReason: 'ooc', text: '', floor };
        lastResult = res;
        return res;
      }

      const scene = detectLivingSceneKind(input.latestUserText || '', input.previousGmText);
      if (scene === 'daily') {
        const res: LivingImpulseResult = {
          active: true,
          mode: 'natural',
          scene: 'daily',
          text: LIVING_IMPULSE_TEMPLATES.daily,
          floor,
        };
        lastResult = res;
        return res;
      }

      const chatKey = String(input.chatId || 'default-chat').trim() || 'default-chat';
      const saltKey = input.rerollSalt === undefined || input.rerollSalt === null ? '0' : String(input.rerollSalt);
      const seed = `living-impulse:v1|${chatKey}|${floor}|${saltKey}`;

      // Floor-safe rollback: only consider conflict picks strictly before `floor`.
      const prior = (historyByChat.get(chatKey) || []).filter((r) => r.floor < floor);
      const prev1 = prior.length >= 1 ? prior[prior.length - 1].bucket : null;
      const prev2 = prior.length >= 2 ? prior[prior.length - 2].bucket : null;

      let totalWeight = 0;
      const weighted: { bucket: LivingImpulseBucket; weight: number }[] = [];
      for (const bucket of LIVING_IMPULSE_BUCKETS) {
        let w = LIVING_IMPULSE_WEIGHTS[bucket];
        if (prev1 && prev2 && prev1 === prev2 && bucket === prev1) {
          w = 0;
        } else if (prev1 && bucket === prev1) {
          w *= 0.25;
        } else if (prev2 && bucket === prev2) {
          w *= 0.55;
        }
        weighted.push({ bucket, weight: w });
        totalWeight += w;
      }

      const target = hashToUnitFloat(seed) * totalWeight;
      let acc = 0;
      let picked: LivingImpulseBucket = weighted.find((w) => w.weight > 0)?.bucket ?? 'gravity';
      for (const item of weighted) {
        if (item.weight <= 0) continue;
        acc += item.weight;
        if (target < acc) {
          picked = item.bucket;
          break;
        }
      }

      if (input.commit !== false) {
        touchChat(chatKey, [...prior, { floor, bucket: picked }]);
      }

      const res: LivingImpulseResult = {
        active: true,
        mode: 'natural',
        scene: 'conflict',
        bucket: picked,
        text: LIVING_IMPULSE_TEMPLATES[picked],
        floor,
        seed,
      };
      lastResult = res;
      return res;
    },

    clearChat(chatId?: string | null): void {
      if (!chatId) return;
      historyByChat.delete(String(chatId).trim());
    },

    reset(): void {
      historyByChat.clear();
      lastResult = null;
    },

    lastDebug(): LivingImpulseResult | null {
      return lastResult ? { ...lastResult } : null;
    },
  };
}

const defaultSampler = createLivingImpulseSampler();

export function sampleLivingImpulse(input: LivingImpulseInput): LivingImpulseResult {
  return defaultSampler.sample(input);
}

export function clearLivingImpulseChat(chatId?: string | null): void {
  defaultSampler.clearChat(chatId);
}

export function resetLivingImpulseState(): void {
  defaultSampler.reset();
}

export function getLastLivingImpulseDebug(): LivingImpulseResult | null {
  return defaultSampler.lastDebug();
}
