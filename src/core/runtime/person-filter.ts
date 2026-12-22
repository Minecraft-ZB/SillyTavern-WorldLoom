// Shared genre-agnostic person-name filter for automatic mind planning and Living World acquaintance selection.
// Strictly excludes generic mobs, unnamed crowds/silhouettes, and anonymous-only senders unless they have
// explicit authored `aspects.mind`. Zero DOM / host dependencies; complies with scripts/check-boundary.mjs.
import type { Id } from '../domain/types';
import type { WorldIndex } from '../domain/world-query';

const GENERIC_ZH_MOB_RE =
  /(?:队员|成员|小队|分队|班组|暴徒|歹徒|混混|地痞|流氓|劫匪|强盗|海盗|盗贼|贼人|平民|流民|难民|市民|村民|镇民|居民|路人|过路人|行人|围观者|群众|众人|人群|民众|士兵|卫兵|守卫|门卫|保安|安保|警卫|护卫|侍卫|亲卫|哨兵|骑兵|步兵|炮兵|侦察兵|医疗兵|警员|警官|警察|巡警|军警|宪兵|民兵|义警|治安官|驻防军|守军|护卫队|巡逻队|警备队|武装分子|武装人员|佣兵|雇佣兵|杂兵|小兵|杂鱼|喽啰|打手|杀手|刺客|特工|探员|研究员|技术人员|工作人员|后勤人员|职员|店员|服务员|侍者|侍女|女仆|司机|船员|工人|农民|小贩|黑衣人|蒙面人|神秘人|陌生人|无名者|匿名者|匿名发帖人|匿名发帖者|匿名人士|匿名消息者|人影|身影|黑影|轮廓|女人|男人|女子|男子|女性|男性|少女|少年|女孩|男孩|小孩|孩子|儿童|老人|老者|老妇|大叔|大妈|老头|老婆婆)(?:们|队|群|组|众|之一|头目|队长|小兵|成员)?\s*(?:[甲乙丙丁戊己庚辛壬癸]|[0-9#]+|[一二三四五六七八九十]+号?)?$/;

const GENERIC_ZH_PREFIX_RE = /^(?:匿名|未知|不明|无名|某位|某个|一名|一位|几个|一群|若干)/;

const GENERIC_EN_MOB_RE =
  /\b(?:anonymous|unknown|unnamed|stranger|passerby|bystander|civilian|crowd|mob|thug|bandit|guard|soldier|trooper|officer|mercenary|minion|grunt|worker|clerk|waiter|maid|silhouette|figure|man|woman|girl|boy|child|person|member)s?(?:\s*(?:#\s*\d+|\d+|[a-z]))?$/i;

const ANON_ID_RE = /^anon(?:ymous)?(?:[_.-]|$)/i;

const TRAILING_BRACKET_MODIFIER_RE =
  /(?:\s*(?:（[^（）]{1,32}）|\([^()]{1,32}\)|【[^【】]{1,32}】|\[[^\[\]]{1,32}\]|「[^「」]{1,24}」))+$/;

export function stripTrailingBracketModifiers(name: string): string {
  let cur = name.trim();
  for (let i = 0; i < 3; i++) {
    const next = cur.replace(TRAILING_BRACKET_MODIFIER_RE, '').trim();
    if (!next || next === cur) break;
    cur = next;
  }
  return cur;
}

/**
 * Returns true when `entityId` looks like a generic mob, unnamed crowd/silhouette, or anonymous-only sender.
 * Strips trailing bracket modifiers (e.g. `（持夹板）`, `(armed)`, `【值班】`) before matching generic labels.
 * Callers should consult explicit authored/inherited `aspects.mind` first so explicitly authored characters override.
 */
export function isGenericOrAnonymousPerson(index: WorldIndex, entityId: Id): boolean {
  if (!entityId) return true;
  if (ANON_ID_RE.test(entityId)) return true;
  const rawName = String(index.entityName(entityId) || '').trim();
  if (!rawName || /^[\d\s#._-]+$/.test(rawName)) return true;
  const strippedName = stripTrailingBracketModifiers(rawName);
  const candidates = strippedName && strippedName !== rawName ? [rawName, strippedName] : [rawName];
  for (const name of candidates) {
    if (GENERIC_ZH_PREFIX_RE.test(name)) return true;
    if (GENERIC_ZH_MOB_RE.test(name)) return true;
    if (GENERIC_EN_MOB_RE.test(name)) return true;
  }
  // Runtime-only entity appearing exclusively in anonymous occurrences (unmasked identity must not be probed)
  if (!index.pack.entities.has(entityId) && index.state.occurrences.size > 0) {
    let anonHits = 0;
    let openHits = 0;
    for (const occ of index.state.occurrences.values()) {
      const involved = occ.actors.includes(entityId) || occ.affected.includes(entityId);
      if (!involved) continue;
      if (occ.anonymous) anonHits++;
      else openHits++;
    }
    if (anonHits > 0 && openHits === 0) return true;
  }
  return false;
}
