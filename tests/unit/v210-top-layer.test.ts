import { describe, expect, it, vi } from 'vitest';
import {
  demoteTopLayer,
  promoteTopLayer,
  supportsTopLayerPopover,
} from '../../src/core/ui/top-layer';

class MiniEl {
  tagName: string;
  parentNode: MiniEl | null = null;
  children: MiniEl[] = [];
  attributes = new Map<string, string>();
  style: Record<string, string> = {};
  appendCount = 0;

  constructor(tagName = 'div') {
    this.tagName = tagName.toUpperCase();
  }

  get lastChild(): MiniEl | null {
    return this.children.length ? this.children[this.children.length - 1] : null;
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, String(value));
  }

  getAttribute(name: string): string | null {
    return this.attributes.has(name) ? this.attributes.get(name)! : null;
  }

  appendChild<T extends MiniEl>(child: T): T {
    this.appendCount += 1;
    if (child.parentNode) {
      const idx = child.parentNode.children.indexOf(child);
      if (idx >= 0) child.parentNode.children.splice(idx, 1);
    }
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
}

class PopoverMockEl extends MiniEl {
  isConnected = true;
  popoverOpen = false;
  calls: string[] = [];

  showPopover(): void {
    this.calls.push('show');
    if (!this.isConnected) {
      throw new Error('InvalidStateError: Failed to execute showPopover on disconnected element');
    }
    if (this.popoverOpen) {
      throw new Error('InvalidStateError: Popover is already showing');
    }
    this.popoverOpen = true;
  }

  hidePopover(): void {
    this.calls.push('hide');
    if (!this.popoverOpen) {
      throw new Error('InvalidStateError: Popover is not showing');
    }
    this.popoverOpen = false;
  }

  matches(selector: string): boolean {
    if (selector === ':popover-open') return this.popoverOpen;
    return false;
  }
}

describe('v210 top-layer helper', () => {
  describe('supportsTopLayerPopover', () => {
    it('returns false for nullish, primitive, and non-popover objects', () => {
      expect(supportsTopLayerPopover(null)).toBe(false);
      expect(supportsTopLayerPopover(undefined)).toBe(false);
      expect(supportsTopLayerPopover('div')).toBe(false);
      expect(supportsTopLayerPopover(42)).toBe(false);
      expect(supportsTopLayerPopover(new MiniEl())).toBe(false);
      expect(supportsTopLayerPopover({ showPopover() {} })).toBe(false);
      expect(supportsTopLayerPopover({ hidePopover() {} })).toBe(false);
    });

    it('returns true when both showPopover and hidePopover functions exist', () => {
      expect(supportsTopLayerPopover(new PopoverMockEl())).toBe(true);
    });
  });

  describe('native Popover API promotion & LIFO re-ordering', () => {
    it('sets popover="manual" dynamically and calls showPopover without altering style.display', () => {
      const el = new PopoverMockEl();
      el.style.display = 'flex';
      const setAttrSpy = vi.spyOn(el, 'setAttribute');

      const promoted = promoteTopLayer(el as unknown as HTMLElement);

      expect(promoted).toBe(true);
      expect(el.getAttribute('popover')).toBe('manual');
      expect(setAttrSpy).toHaveBeenCalledTimes(1);
      expect(setAttrSpy).toHaveBeenCalledWith('popover', 'manual');
      expect(el.calls).toEqual(['show']);
      expect(el.popoverOpen).toBe(true);
      expect(el.style.display).toBe('flex');
    });

    it('re-pushes an already open popover to the top of Top Layer via hidePopover then showPopover', () => {
      const el = new PopoverMockEl();
      expect(promoteTopLayer(el as unknown as HTMLElement)).toBe(true);
      expect(el.calls).toEqual(['show']);

      const setAttrSpy = vi.spyOn(el, 'setAttribute');
      expect(promoteTopLayer(el as unknown as HTMLElement)).toBe(true);

      expect(el.calls).toEqual(['show', 'hide', 'show']);
      expect(el.popoverOpen).toBe(true);
      // Already popover="manual", so no redundant attribute mutation.
      expect(setAttrSpy).not.toHaveBeenCalled();
    });

    it('tracks open state via WeakSet fallback when matches() is absent or throws', () => {
      const calls: string[] = [];
      let open = false;
      const el = {
        attrs: new Map<string, string>(),
        setAttribute(k: string, v: string) { this.attrs.set(k, v); },
        getAttribute(k: string) { return this.attrs.get(k) ?? null; },
        matches() { throw new SyntaxError('Unsupported pseudo-class :popover-open'); },
        showPopover() {
          calls.push('show');
          open = true;
        },
        hidePopover() {
          calls.push('hide');
          if (!open) throw new Error('InvalidStateError');
          open = false;
        },
      };

      expect(promoteTopLayer(el as unknown as HTMLElement)).toBe(true);
      expect(promoteTopLayer(el as unknown as HTMLElement)).toBe(true);
      expect(calls).toEqual(['show', 'hide', 'show']);
      expect(el.attrs.get('popover')).toBe('manual');
    });

    it('returns false safely without crashing when showPopover throws (e.g. disconnected element)', () => {
      const el = new PopoverMockEl();
      el.isConnected = false;

      expect(() => promoteTopLayer(el as unknown as HTMLElement)).not.toThrow();
      expect(promoteTopLayer(el as unknown as HTMLElement)).toBe(false);
      expect(el.popoverOpen).toBe(false);
    });

    it('runs reappendFallback if showPopover fails while attached to a parentNode', () => {
      const body = new MiniEl('body');
      const el = new PopoverMockEl();
      const overlay = new MiniEl('div');
      body.appendChild(el);
      body.appendChild(overlay);
      el.isConnected = false; // Simulate host rejecting showPopover

      const ok = promoteTopLayer(el as unknown as HTMLElement, { reappendFallback: true });
      expect(ok).toBe(false);
      expect(body.lastChild).toBe(el);
    });
  });

  describe('demoteTopLayer', () => {
    it('closes an open popover and returns true, then safely returns false when already closed', () => {
      const el = new PopoverMockEl();
      expect(demoteTopLayer(null)).toBe(false);
      expect(demoteTopLayer(undefined)).toBe(false);
      expect(demoteTopLayer(el as unknown as HTMLElement)).toBe(false);
      expect(el.calls).toEqual([]);

      expect(promoteTopLayer(el as unknown as HTMLElement)).toBe(true);
      expect(demoteTopLayer(el as unknown as HTMLElement)).toBe(true);
      expect(el.popoverOpen).toBe(false);
      expect(el.calls).toEqual(['show', 'hide']);

      // Closing again is a safe no-op returning false.
      expect(demoteTopLayer(el as unknown as HTMLElement)).toBe(false);
      expect(el.calls).toEqual(['show', 'hide']);
    });

    it('swallows InvalidStateError and returns false when matches() is unavailable', () => {
      let open = false;
      const el = {
        showPopover() { open = true; },
        hidePopover() {
          if (!open) throw new Error('InvalidStateError: not open');
          open = false;
        },
      };

      expect(demoteTopLayer(el as unknown as HTMLElement)).toBe(false);

      // Works even if opened externally without promoteTopLayer.
      el.showPopover();
      expect(demoteTopLayer(el as unknown as HTMLElement)).toBe(true);
      expect(open).toBe(false);
      expect(demoteTopLayer(el as unknown as HTMLElement)).toBe(false);
    });
  });

  describe('legacy / MiniEl fallback without Popover API', () => {
    it('does not set popover attribute and never throws', () => {
      const body = new MiniEl('body');
      const panel = new MiniEl('div');
      const floater = new MiniEl('div');
      body.appendChild(panel);
      body.appendChild(floater);
      const beforeAppends = body.appendCount;

      expect(promoteTopLayer(panel as unknown as HTMLElement)).toBe(false);
      expect(panel.getAttribute('popover')).toBeNull();
      expect(body.appendCount).toBe(beforeAppends);
      expect(body.lastChild).toBe(floater);

      expect(demoteTopLayer(panel as unknown as HTMLElement)).toBe(false);
    });

    it('re-appends to parentNode end when reappendFallback is true and avoids redundant moves when already last', () => {
      const body = new MiniEl('body');
      const panel = new MiniEl('div');
      const floater = new MiniEl('div');
      body.appendChild(panel);
      body.appendChild(floater);
      const afterInitAppends = body.appendCount;

      // Not lastChild -> re-appends to end of body.
      expect(promoteTopLayer(panel as unknown as HTMLElement, { reappendFallback: true })).toBe(false);
      expect(panel.getAttribute('popover')).toBeNull();
      expect(body.lastChild).toBe(panel);
      expect(body.children).toEqual([floater, panel]);
      expect(body.appendCount).toBe(afterInitAppends + 1);

      // Already lastChild -> must not trigger another DOM move.
      expect(promoteTopLayer(panel as unknown as HTMLElement, { reappendFallback: true })).toBe(false);
      expect(body.appendCount).toBe(afterInitAppends + 1);
    });

    it('handles detached MiniEl safely when reappendFallback is true', () => {
      const orphan = new MiniEl('div');
      expect(() => promoteTopLayer(orphan as unknown as HTMLElement, { reappendFallback: true })).not.toThrow();
      expect(promoteTopLayer(orphan as unknown as HTMLElement, { reappendFallback: true })).toBe(false);
      expect(orphan.getAttribute('popover')).toBeNull();
    });
  });
});
