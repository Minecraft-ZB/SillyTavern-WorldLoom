// Shared native Top Layer helper (HTML Popover API) with graceful fallback.
// Promotes full-screen panels, inspectors, modals, and tooltips into the browser Top Layer
// so arbitrary page elements (even `position: fixed; z-index: 2147483647`) cannot occlude them,
// while staying 100% compatible with legacy browsers, jsdom, and minimal test DOM shims.

export interface TopLayerOptions {
  /** 当环境不支持原生 Popover API 时，是否在打开时重新追加到 parentNode（通常是 body）尾部以压过同级 z-index: 2147483647 元素 */
  reappendFallback?: boolean;
}

interface PopoverParentNode {
  lastChild?: unknown;
  appendChild?: (node: unknown) => unknown;
}

interface PopoverLikeElement {
  showPopover?: () => void;
  hidePopover?: () => void;
  setAttribute?: (name: string, value: string) => void;
  getAttribute?: (name: string) => string | null;
  matches?: (selector: string) => boolean;
  parentNode?: PopoverParentNode | null;
}

// Tracks open state for popover-capable elements whose environment does not support `:popover-open` in `matches()`.
const trackedOpenPopovers = new WeakSet<object>();

export function supportsTopLayerPopover(el: unknown): boolean {
  if (!el || (typeof el !== 'object' && typeof el !== 'function')) return false;
  const candidate = el as PopoverLikeElement;
  return typeof candidate.showPopover === 'function' && typeof candidate.hidePopover === 'function';
}

function queryPopoverOpenState(el: PopoverLikeElement): boolean | null {
  if (typeof el.matches === 'function') {
    try {
      return Boolean(el.matches(':popover-open'));
    } catch {
      // `:popover-open` selector is unsupported; fall back to WeakSet tracking.
    }
  }
  return trackedOpenPopovers.has(el) ? true : null;
}

function reappendToParentEnd(el: HTMLElement): void {
  const parent = (el as unknown as PopoverLikeElement).parentNode;
  if (!parent || typeof parent.appendChild !== 'function') return;
  if (parent.lastChild === el) return;
  try {
    parent.appendChild(el);
  } catch {
    // Ignore DOM mutation failures in restricted or partial environments.
  }
}

export function promoteTopLayer(el: HTMLElement | null | undefined, opts?: TopLayerOptions): boolean {
  if (!el) return false;
  const candidate = el as unknown as PopoverLikeElement;

  if (supportsTopLayerPopover(candidate)) {
    if (typeof candidate.setAttribute === 'function') {
      let currentPopover: string | null | undefined;
      try {
        currentPopover = candidate.getAttribute?.('popover');
      } catch {
        currentPopover = undefined;
      }
      if (currentPopover !== 'manual') {
        try {
          candidate.setAttribute('popover', 'manual');
        } catch {
          // Ignore attribute errors in partial DOM implementations.
        }
      }
    }

    // LIFO top-of-stack re-promotion: if already open in Top Layer, close and re-open
    // so this element moves above any modals/popovers opened after it.
    if (queryPopoverOpenState(candidate) === true) {
      try {
        candidate.hidePopover!();
      } catch {
        // Ignore InvalidStateError if already closed externally.
      } finally {
        trackedOpenPopovers.delete(candidate);
      }
    }

    try {
      candidate.showPopover!();
      trackedOpenPopovers.add(candidate);
      return true;
    } catch {
      trackedOpenPopovers.delete(candidate);
      if (opts?.reappendFallback) reappendToParentEnd(el);
      return false;
    }
  }

  if (opts?.reappendFallback) {
    reappendToParentEnd(el);
  }
  return false;
}

export function demoteTopLayer(el: HTMLElement | null | undefined): boolean {
  if (!el) return false;
  const candidate = el as unknown as PopoverLikeElement;
  if (!supportsTopLayerPopover(candidate)) return false;

  const openState = queryPopoverOpenState(candidate);
  if (openState === false) {
    trackedOpenPopovers.delete(candidate);
    return false;
  }

  try {
    candidate.hidePopover!();
    trackedOpenPopovers.delete(candidate);
    return true;
  } catch {
    trackedOpenPopovers.delete(candidate);
    return false;
  }
}
