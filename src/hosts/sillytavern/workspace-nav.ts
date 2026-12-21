import { getLang } from '../../core';

export type WorkspaceTarget =
  | 'graph'
  | 'inspector'
  | 'assets'
  | 'monitor'
  | 'atlas'
  | 'checkup'
  | 'bridge'
  | 'leap'
  | 'vector'
  | 'preset'
  | 'prompts'
  | 'convergence'
  | 'settings';

export type WorkspaceCurrent = WorkspaceTarget | 'workshop';

export interface WorkspaceNavItem {
  id: WorkspaceTarget;
  zh: string;
  en: string;
  requiresEnabled: boolean;
}

export const PRIMARY_WORKSPACE_ITEMS: readonly WorkspaceNavItem[] = [
  { id: 'graph', zh: '世界线', en: 'Timeline', requiresEnabled: true },
  { id: 'inspector', zh: '检查面板', en: 'Inspector', requiresEnabled: true },
  { id: 'assets', zh: '资产账本', en: 'Assets', requiresEnabled: true },
  { id: 'monitor', zh: '运行监控', en: 'Monitor', requiresEnabled: false },
  { id: 'atlas', zh: '世界书解析', en: 'Worldbook Atlas', requiresEnabled: false },
];

export const MORE_WORKSPACE_ITEMS: readonly WorkspaceNavItem[] = [
  { id: 'checkup', zh: '一键体检', en: 'Checkup', requiresEnabled: false },
  { id: 'bridge', zh: '变量桥接', en: 'Bridge', requiresEnabled: false },
  { id: 'leap', zh: '时间跳跃', en: 'Time Leap', requiresEnabled: true },
  { id: 'vector', zh: '语义向量', en: 'Vector', requiresEnabled: false },
  { id: 'preset', zh: '后台预设', en: 'Preset', requiresEnabled: false },
  { id: 'prompts', zh: '提示词管理中心', en: 'Prompts', requiresEnabled: false },
  { id: 'convergence', zh: '多世界合成', en: 'Multi-World', requiresEnabled: false },
  { id: 'settings', zh: '设置', en: 'Settings', requiresEnabled: false },
];

const ALL_ITEMS_BY_ID = new Map<WorkspaceTarget, WorkspaceNavItem>(
  [...PRIMARY_WORKSPACE_ITEMS, ...MORE_WORKSPACE_ITEMS].map((item) => [item.id, item]),
);

export interface WorkspaceNavHandlers {
  isEnabled: () => boolean;
  switchTo: (target: WorkspaceTarget, from: WorkspaceCurrent) => void;
}

let activeHandlers: WorkspaceNavHandlers | null = null;
let globalListenersDoc: Document | null = null;

export function registerWorkspaceNav(handlers: WorkspaceNavHandlers | null): void {
  activeHandlers = handlers;
}

export function getWorkspaceNavHandlers(): WorkspaceNavHandlers | null {
  return activeHandlers;
}

const esc = (s: unknown) =>
  String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

function closeAllMoreMenus(except?: HTMLElement | null): void {
  if (typeof document === 'undefined') return;
  const openWraps = document.querySelectorAll<HTMLElement>('.ce-ws-more.is-open');
  for (const wrap of openWraps) {
    if (except && wrap === except) continue;
    wrap.classList.remove('is-open');
    const btn = wrap.querySelector<HTMLButtonElement>('[data-ws-more]');
    const menu = wrap.querySelector<HTMLElement>('.ce-ws-more-menu');
    btn?.setAttribute('aria-expanded', 'false');
    if (menu) menu.hidden = true;
  }
}

function ensureGlobalDismissListeners(): void {
  if (typeof document === 'undefined' || globalListenersDoc === document) return;
  globalListenersDoc = document;
  document.addEventListener('click', (ev) => {
    const tgt = ev.target as HTMLElement | null;
    const insideMore = tgt?.closest?.('.ce-ws-more') as HTMLElement | null;
    closeAllMoreMenus(insideMore);
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape') return;
    const anyOpen = document.querySelector<HTMLElement>('.ce-ws-more.is-open');
    if (!anyOpen) return;
    ev.preventDefault?.();
    ev.stopPropagation?.();
    closeAllMoreMenus();
  }, true);
}

function itemLabel(item: WorkspaceNavItem, isEn: boolean): string {
  return isEn ? item.en : item.zh;
}

function isTargetAllowed(item: WorkspaceNavItem, enabled: boolean): boolean {
  return !item.requiresEnabled || enabled;
}

export function renderWorkspaceNavHtml(current: WorkspaceCurrent, enabled: boolean): string {
  const isEn = getLang() === 'en';
  const navAria = isEn ? 'Switch workspace' : '切换工作台';
  const moreLabel = isEn ? 'More ▾' : '更多 ▾';
  const moreGroupLabel = isEn ? 'More tools' : '更多工具';
  const disabledTitle = isEn ? 'Available after enabling this chat' : '启用本局后可用';
  const moreHasCurrent = MORE_WORKSPACE_ITEMS.some((it) => it.id === current);

  const primaryBtns = PRIMARY_WORKSPACE_ITEMS.map((item) => {
    const isCurrent = item.id === current;
    const blocked = !isTargetAllowed(item, enabled);
    const hideBlocked = blocked && !isCurrent;
    const cls = `ce-ws-btn${isCurrent ? ' is-active' : ''}${blocked ? ' is-disabled' : ''}`;
    const attrs = [
      'type="button"',
      `class="${cls}"`,
      `data-ws-target="${item.id}"`,
      item.requiresEnabled ? 'data-requires-enabled="true"' : '',
      isCurrent ? 'aria-current="page"' : '',
      blocked ? `disabled aria-disabled="true" title="${esc(disabledTitle)}"` : '',
      hideBlocked ? 'hidden' : '',
    ].filter(Boolean).join(' ');
    return `<button ${attrs}>${esc(itemLabel(item, isEn))}</button>`;
  }).join('');

  const moreBtns = MORE_WORKSPACE_ITEMS.map((item) => {
    const isCurrent = item.id === current;
    const blocked = !isTargetAllowed(item, enabled);
    const hideBlocked = blocked && !isCurrent;
    const cls = `ce-ws-more-item${isCurrent ? ' is-active' : ''}${blocked ? ' is-disabled' : ''}`;
    const attrs = [
      'type="button"',
      `class="${cls}"`,
      'role="menuitem"',
      `data-ws-target="${item.id}"`,
      item.requiresEnabled ? 'data-requires-enabled="true"' : '',
      isCurrent ? 'aria-current="page"' : '',
      blocked ? `disabled aria-disabled="true" title="${esc(disabledTitle)}"` : '',
      hideBlocked ? 'hidden' : '',
    ].filter(Boolean).join(' ');
    return `<button ${attrs}>${esc(itemLabel(item, isEn))}</button>`;
  }).join('');

  const selectOption = (item: WorkspaceNavItem) => {
    const isCurrent = item.id === current;
    const blocked = !isTargetAllowed(item, enabled);
    const hideBlocked = blocked && !isCurrent;
    const attrs = [
      `value="${item.id}"`,
      isCurrent ? 'selected' : '',
      item.requiresEnabled ? 'data-requires-enabled="true"' : '',
      blocked ? 'disabled' : '',
      hideBlocked ? 'hidden' : '',
    ].filter(Boolean).join(' ');
    return `<option ${attrs}>${esc(itemLabel(item, isEn))}</option>`;
  };

  const workshopPlaceholder = current === 'workshop'
    ? `<option value="workshop" selected>${esc(isEn ? 'AI Workshop' : 'AI 工作台')}</option>`
    : '';

  return `<div class="ce-ws-nav" role="navigation" aria-label="${esc(navAria)}" data-ws-current="${esc(current)}">`
    + `<div class="ce-ws-desktop">`
    + primaryBtns
    + `<div class="ce-ws-more">`
    + `<button type="button" class="ce-ws-btn ce-ws-more-btn${moreHasCurrent ? ' is-active' : ''}" data-ws-more aria-haspopup="menu" aria-expanded="false">${esc(moreLabel)}</button>`
    + `<div class="ce-ws-more-menu" role="menu" hidden>${moreBtns}</div>`
    + `</div>`
    + `</div>`
    + `<select class="ce-ws-select" aria-label="${esc(navAria)}">`
    + workshopPlaceholder
    + PRIMARY_WORKSPACE_ITEMS.map(selectOption).join('')
    + `<optgroup label="${esc(moreGroupLabel)}">${MORE_WORKSPACE_ITEMS.map(selectOption).join('')}</optgroup>`
    + `</select>`
    + `</div>`;
}

/**
 * Mount (or refresh) the unified workspace switcher inside a panel header slot.
 * If no handlers are registered yet (e.g. standalone Web host / isolated unit test), leaves slot empty & hidden.
 */
export function mountWorkspaceNav(
  slot: HTMLElement | null,
  current: WorkspaceCurrent,
  handlersOverride?: WorkspaceNavHandlers | null,
): HTMLElement | null {
  if (!slot) return null;
  const handlers = handlersOverride !== undefined ? handlersOverride : activeHandlers;
  slot.dataset.wsCurrent = current;
  if (!handlers) {
    if (typeof slot.replaceChildren === 'function') slot.replaceChildren();
    else slot.innerHTML = '';
    slot.hidden = true;
    return null;
  }
  ensureGlobalDismissListeners();
  slot.hidden = false;
  const enabled = !!handlers.isEnabled();
  slot.innerHTML = renderWorkspaceNavHtml(current, enabled);
  const nav = slot.querySelector<HTMLElement>('.ce-ws-nav');
  if (!nav) return null;

  const select = nav.querySelector<HTMLSelectElement>('.ce-ws-select');
  if (select) select.value = current;

  const triggerSwitch = (targetId: string) => {
    const target = targetId as WorkspaceTarget;
    const meta = ALL_ITEMS_BY_ID.get(target);
    if (!meta) return;
    if (target === current) return;
    if (!isTargetAllowed(meta, !!handlers.isEnabled())) return;
    closeAllMoreMenus();
    handlers.switchTo(target, current);
  };

  nav.addEventListener('click', (ev) => {
    const raw = ev.target as HTMLElement | null;
    const moreBtn = raw?.closest?.('[data-ws-more]') as HTMLButtonElement | null;
    if (moreBtn && nav.contains(moreBtn)) {
      ev.stopPropagation?.();
      const wrap = moreBtn.closest('.ce-ws-more') as HTMLElement | null;
      const menu = wrap?.querySelector<HTMLElement>('.ce-ws-more-menu') ?? null;
      if (!wrap || !menu) return;
      const opening = !wrap.classList.contains('is-open');
      closeAllMoreMenus(opening ? wrap : null);
      wrap.classList.toggle('is-open', opening);
      moreBtn.setAttribute('aria-expanded', String(opening));
      menu.hidden = !opening;
      return;
    }
    const btn = raw?.closest?.('[data-ws-target]') as HTMLButtonElement | null;
    if (!btn || !nav.contains(btn)) return;
    ev.stopPropagation?.();
    if (btn.disabled) return;
    const target = btn.dataset.wsTarget || '';
    if (!target) return;
    if (target === current) {
      closeAllMoreMenus();
      return;
    }
    triggerSwitch(target);
  });

  if (select) {
    select.addEventListener('change', (ev) => {
      ev.stopPropagation?.();
      const next = select.value;
      if (!next || next === current) {
        select.value = current;
        return;
      }
      const meta = ALL_ITEMS_BY_ID.get(next as WorkspaceTarget);
      if (!meta || !isTargetAllowed(meta, !!handlers.isEnabled())) {
        select.value = current;
        return;
      }
      triggerSwitch(next);
    });
  }

  return nav;
}

/** Re-sync all mounted workspace switchers in the document (e.g., when enabled state or UI language changes). */
export function refreshWorkspaceNavs(): void {
  if (typeof document === 'undefined' || !activeHandlers) return;
  const slots = document.querySelectorAll<HTMLElement>('[data-ws-current].ce-ws-slot, [data-ws-current].cg-ws-slot, [data-ws-current].ci-ws-slot');
  for (const slot of slots) {
    const cur = slot.dataset.wsCurrent as WorkspaceCurrent | undefined;
    if (cur) mountWorkspaceNav(slot, cur);
  }
}
