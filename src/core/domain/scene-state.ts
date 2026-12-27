import type { Checkpoint, WorldState } from './reducer';
import type { FactValue, Id } from './types';

// Indexes, the historical slice and combat all read the same effective view.
// Keep original assertions intact so rewind and manual correction remain lossless.
type Source = { tick: number; seq: number; recordId: string };
type Visible = (id: string) => boolean;
const posture = /侧卧|仰卧|俯卧|坐在|躺在|站在|跪在|靠在|倚在|蜷缩|盖着|盖上|毛毯拉到|卧在|靠着床|靠床|倚着床|坐着|站着|躺着|\b(?:sitting|standing|lying|kneeling|leaning)\b/i;
const sceneDetail = /来到|移至|走到|走出|离开了|前往|盖在|盖毯|盖被|披着毛毯|盖着被子|入睡|熟睡|\b(?:under a blanket|asleep|walked to)\b/i;
const momentary = /正在|此时|眼下|刚刚|一时|暂时|睡着|入睡|打盹|站起身|拥抱着|已被.{1,12}(?:抱起|抱住|压住|进入|搀扶)|\b(?:currently|temporarily|just now|asleep)\b/i;
const garment = /衣|衫|裙|裤|靴|袜|鞋|袍|兜帽|制服|外套|甲胄|夹克|披风|斗篷|护甲|长袍|睡袍|\b(?:shirt|coat|jacket|skirt|dress|uniform|jeans|trousers|boots|armor|armour)\b/i;
const stripped = /全身赤裸|一丝不挂|衣物.{0,5}(?:全部|全都)脱|脱光|未着寸缕|\b(?:fully undressed|completely naked|unclothed)\b/i;
const upperGarment = /上衣|衬衫|军服|制服|外套|夹克|长袍|连衣裙|卫衣|毛衣|睡袍|\b(?:shirt|coat|jacket|dress|uniform)\b/i;
const unfastened = /衣衫不整|上身裸露|肩带滑落|搭扣解开|\b(?:shirtless|partially undressed)\b/i;
const restrained = /反绑|被绑|被缚|铐住|捆住|束缚带|\b(?:tied up|handcuffed|bound wrists)\b/i;
const released = /松绑|解开.{0,8}(?:束缚|绑|绳|手铐)|(?:束缚|绑绳|绳索|手铐).{0,6}(?:解开|解除|取下|松开)|\b(?:untied|unbound|unshackled)\b/i;
const lastingInjury = /骨折|慢性|重伤|术后|骨裂|永久|终身|疗程|康复期|\b(?:fracture|broken|chronic|permanent|recovering from)\b/i;
const negated = /(?:尚未|没有|不能|无法|未曾|还没|并未|仍未|未能|不曾|没有被|没被|未被|未).{0,5}(?:松绑|解开|解除|取下|脱下|穿好|换好|脱光)|\bnot (?:yet )?(?:untied|unbound|unshackled|fully dressed|unclothed)\b/i;
const dressed = /衣着整齐|穿戴整齐|穿好衣|换好衣|\bfully dressed\b/i;

/** null means no reliable clothing update. Only an explicit empty field clears gear. */
export function clothingOnly(input: string): string | null {
  const scene = (s: string) => posture.test(s) || sceneDetail.test(s);
  if (!scene(input)) return input;
  // Preserve an explicit removal. Deleting just the parenthesis would turn a
  // coat used as bedding into a coat the character is still wearing.
  const pieces = input.replace(/[（(]([^（）()]+)[）)]/gu, (all, part: string) => {
    if (!scene(part)) return all;
    return /脱下|取下|脱掉/.test(part) ? '（已脱下）' : '';
  }).split(/[，,；;。]/u);
  const result = pieces.filter(s => !scene(s) && !!s.trim()).join('，').trim();
  return result && garment.test(result) ? result : null;
}

export function clothingValue(predicate: Id, value: FactValue | undefined) {
  return predicate === 'outfit' && typeof value === 'string' ? clothingOnly(value) ?? undefined : value;
}

/** Supersession survives the end of the new short-lived fact. Ordinary overlays
 * (e.g. resting during recovery) never cancel the underlying condition. */
export function sceneSuperseded(
  state: WorldState, entity: Id, field: string, value: unknown, source: Source,
  cp: Checkpoint, visible?: Visible,
): boolean {
  if (typeof value !== 'string' || !['outfit', 'condition', 'status', 'combat'].includes(field)) return false;
  const wasBound = restrained.test(value) && !released.test(value);
  const wasOpen = stripped.test(value) || unfastened.test(value);
  const wasDressed = field === 'outfit' || dressed.test(value);
  const wasPose = field !== 'outfit' && !lastingInjury.test(value) && (posture.test(value) || momentary.test(value));
  if (!wasBound && !wasOpen && !wasDressed && !wasPose) return false;
  for (const other of ['status', 'condition', 'outfit']) {
    const changes = state.facts.get(entity + '|' + other);
    if (!changes) continue;
    for (let i = changes.length - 1; i >= 0; --i) {
      const next = changes[i];
      if (next.tick < source.tick || (next.tick === source.tick && next.seq <= source.seq)) break;
      if (next.tick > cp.tick || (cp.seq !== undefined && next.seq > cp.seq) || (visible && !visible(next.recordId))) continue;
      if (next.op !== 'set' || typeof next.value !== 'string') continue;
      const text = next.value;
      if (negated.test(text)) continue;
      if (wasBound && released.test(text)) return true;
      if (wasOpen && (dressed.test(text) || (other === 'outfit' && upperGarment.test(text) && !/脱下|脱掉/.test(text) && !unfastened.test(text) && !stripped.test(text)))) return true;
      if (wasDressed && stripped.test(text)) return true;
      // A timed replacement expiring is not evidence of putting the old clothes back on.
      if (field === 'outfit' && other === field && clothingOnly(text)?.trim() &&
          !/(?:并未|没有|尚未|不曾|还没|打算|准备|想要|可能|如果).{0,5}(?:换|穿|脱)/.test(text)) return true;
      if (wasPose && (other === field || posture.test(text) || momentary.test(text))) return true;
    }
  }
  return false;
}
