import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  GraphPanel,
  setLang,
  type Spacetime3DCallbacks,
  type Spacetime3DController,
  type Spacetime3DMountApi,
  type Spacetime3DState,
  type SpacetimeSceneModel,
} from '../../src/core';
import type { GraphData } from '../../src/core/ui/graph';
import { ROOT } from './helpers';

// Minimal Node DOM shim sufficient for GraphPanel + SpacetimePanel interactions
class FakeClassList {
  private set = new Set<string>();
  constructor(private el: FakeEl) {}
  sync(val: string) { this.set = new Set(String(val || '').split(/\s+/).filter(Boolean)); }
  private flush() { this.el._attrs.set('class', [...this.set].join(' ')); }
  add(...cs: string[]) { for (const c of cs) if (c) this.set.add(c); this.flush(); }
  remove(...cs: string[]) { for (const c of cs) this.set.delete(c); this.flush(); }
  contains(c: string) { return this.set.has(c); }
  toggle(c: string, force?: boolean) {
    const on = force === undefined ? !this.set.has(c) : !!force;
    if (on) this.set.add(c);
    else this.set.delete(c);
    this.flush();
    return on;
  }
}

const VOID_TAGS = new Set(['input', 'br', 'hr', 'img', 'meta', 'link', 'col', 'area', 'base', 'path', 'rect', 'line', 'circle', 'polygon']);

function decodeHtml(s: string): string {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
}

function kebab(s: string): string {
  return s.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
}

class FakeEl {
  tagName: string;
  parentElement: FakeEl | null = null;
  children: FakeEl[] = [];
  _attrs = new Map<string, string>();
  _listeners = new Map<string, Array<(e: unknown) => void>>();
  classList: FakeClassList;
  style: {
    display: string;
    transform: string;
    cursor: string;
    _m: Map<string, string>;
    setProperty(k: string, v: string): void;
    removeProperty(k: string): void;
    getPropertyValue(k: string): string;
  } = {
    display: '',
    transform: '',
    cursor: '',
    _m: new Map<string, string>(),
    setProperty(k: string, v: string) { this._m.set(k, v); },
    removeProperty(k: string) { this._m.delete(k); },
    getPropertyValue(k: string) { return this._m.get(k) || ''; },
  };
  tabIndex = 0;
  hidden = false;
  checked = false;
  disabled = false;
  value = '';
  clientWidth = 1280;
  clientHeight = 760;
  scrollTop = 0;
  scrollLeft = 0;
  scrollHeight = 400;
  offsetTop = 0;
  offsetLeft = 0;
  offsetHeight = 40;
  isContentEditable = false;
  private _text = '';

  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
    this.classList = new FakeClassList(this);
  }

  get isConnected(): boolean { return true; }
  get id(): string { return this._attrs.get('id') || ''; }
  set id(v: string) { this._attrs.set('id', v); }
  get className(): string { return this._attrs.get('class') || ''; }
  set className(v: string) { this._attrs.set('class', v); this.classList.sync(v); }
  get textContent(): string {
    return this._text + this.children.map((c) => c.textContent).join('');
  }
  set textContent(v: string) {
    this.children = [];
    this._text = String(v ?? '');
  }
  get dataset(): Record<string, string | undefined> {
    const self = this;
    return new Proxy({}, {
      get(_t, prop: string) { return self._attrs.get('data-' + kebab(prop)); },
      set(_t, prop: string, val: unknown) { self._attrs.set('data-' + kebab(prop), String(val)); return true; },
    });
  }

  setAttribute(k: string, v: string) {
    const lk = k.toLowerCase();
    this._attrs.set(lk, String(v));
    if (lk === 'class') this.classList.sync(String(v));
    if (lk === 'hidden') this.hidden = true;
    if (lk === 'value') this.value = String(v);
    if (lk === 'checked') this.checked = true;
    if (lk === 'disabled') this.disabled = true;
  }
  getAttribute(k: string): string | null { return this._attrs.get(k.toLowerCase()) ?? null; }
  removeAttribute(k: string) {
    const lk = k.toLowerCase();
    this._attrs.delete(lk);
    if (lk === 'hidden') this.hidden = false;
  }
  hasAttribute(k: string): boolean { return this._attrs.has(k.toLowerCase()); }

  appendChild(c: FakeEl) { c.parentElement = this; this.children.push(c); return c; }
  append(...cs: Array<FakeEl | string>) {
    for (const c of cs) {
      if (typeof c === 'string') this._text += c;
      else this.appendChild(c);
    }
  }
  replaceChildren(...cs: FakeEl[]) {
    this.children = [];
    this._text = '';
    for (const c of cs) this.appendChild(c);
  }
  remove() {
    if (!this.parentElement) return;
    const i = this.parentElement.children.indexOf(this);
    if (i >= 0) this.parentElement.children.splice(i, 1);
    this.parentElement = null;
  }
  replaceWith(...nodes: Array<FakeEl | string>) {
    const p = this.parentElement;
    if (!p) return;
    const i = p.children.indexOf(this);
    if (i < 0) return;
    const els = nodes.filter((n): n is FakeEl => n instanceof FakeEl);
    for (const el of els) el.parentElement = p;
    p.children.splice(i, 1, ...els);
    this.parentElement = null;
  }
  before(...nodes: Array<FakeEl | string>) {
    const p = this.parentElement;
    if (!p) return;
    const i = p.children.indexOf(this);
    if (i < 0) return;
    const els = nodes.filter((n): n is FakeEl => n instanceof FakeEl);
    for (const el of els) el.parentElement = p;
    p.children.splice(i, 0, ...els);
  }
  after(...nodes: Array<FakeEl | string>) {
    const p = this.parentElement;
    if (!p) return;
    const i = p.children.indexOf(this);
    if (i < 0) return;
    const els = nodes.filter((n): n is FakeEl => n instanceof FakeEl);
    for (const el of els) el.parentElement = p;
    p.children.splice(i + 1, 0, ...els);
  }
  get nextElementSibling(): FakeEl | null {
    const p = this.parentElement;
    if (!p) return null;
    const i = p.children.indexOf(this);
    return i >= 0 && i + 1 < p.children.length ? p.children[i + 1] : null;
  }
  focus() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: this.clientWidth, height: this.clientHeight, right: this.clientWidth, bottom: this.clientHeight }; }
  getContext() { return null; }

  addEventListener(type: string, fn: (e: unknown) => void) {
    let arr = this._listeners.get(type);
    if (!arr) { arr = []; this._listeners.set(type, arr); }
    arr.push(fn);
  }
  removeEventListener(type: string, fn: (e: unknown) => void) {
    const arr = this._listeners.get(type);
    if (!arr) return;
    const idx = arr.indexOf(fn);
    if (idx >= 0) arr.splice(idx, 1);
  }
  dispatchEvent(ev: { type: string; target?: FakeEl; key?: string; preventDefault?: () => void; stopPropagation?: () => void; isComposing?: boolean }) {
    let stopped = false;
    const e = {
      ...ev,
      target: ev.target ?? this,
      preventDefault: ev.preventDefault ?? (() => {}),
      stopPropagation: () => { stopped = true; ev.stopPropagation?.(); },
    };
    let cur: FakeEl | null = this;
    while (cur) {
      const fns = cur._listeners.get(ev.type);
      if (fns) for (const fn of [...fns]) fn(e);
      if (stopped) break;
      cur = cur.parentElement;
    }
    return true;
  }
  click() { this.dispatchEvent({ type: 'click' }); }

  get innerHTML(): string { return this._text; }
  set innerHTML(html: string) {
    this.children = [];
    this._text = '';
    parseHtmlInto(this, String(html || ''));
  }

  matches(sel: string): boolean {
    return sel.split(',').some((s) => matchSimple(this, s.trim()));
  }
  closest(sel: string): FakeEl | null {
    let cur: FakeEl | null = this;
    while (cur) {
      if (cur.matches(sel)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }
  querySelector(sel: string): FakeEl | null {
    return this.querySelectorAll(sel)[0] ?? null;
  }
  querySelectorAll(sel: string): FakeEl[] {
    const out: FakeEl[] = [];
    const walk = (n: FakeEl) => {
      for (const c of n.children) {
        if (c.matches(sel)) out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
}

function matchSimple(el: FakeEl, sel: string): boolean {
  if (!sel) return false;
  const parts = sel.split(/\s+/);
  const last = parts[parts.length - 1];
  if (!matchSingle(el, last)) return false;
  if (parts.length === 1) return true;
  let cur = el.parentElement;
  for (let i = parts.length - 2; i >= 0; i--) {
    let found = false;
    while (cur) {
      if (matchSingle(cur, parts[i])) { found = true; cur = cur.parentElement; break; }
      cur = cur.parentElement;
    }
    if (!found) return false;
  }
  return true;
}

function matchSingle(el: FakeEl, tok: string): boolean {
  const clean = tok.replace(/:not\([^)]*\)/g, '');
  if (tok.includes(':not([hidden])') && el.hidden) return false;
  const tagM = /^[a-z0-9-]+/i.exec(clean);
  if (tagM && el.tagName !== tagM[0].toUpperCase()) return false;
  for (const m of clean.matchAll(/#([a-z0-9_-]+)/gi)) if (el.id !== m[1]) return false;
  for (const m of clean.matchAll(/\.([a-z0-9_-]+)/gi)) if (!el.classList.contains(m[1])) return false;
  for (const m of clean.matchAll(/\[([a-z0-9_-]+)(?:=["']?([^"'\]]*)["']?)?\]/gi)) {
    const k = m[1].toLowerCase();
    if (m[2] !== undefined) {
      if (el.getAttribute(k) !== m[2]) return false;
    } else if (!el.hasAttribute(k) && !(k === 'hidden' && el.hidden)) {
      return false;
    }
  }
  return true;
}

function parseHtmlInto(root: FakeEl, html: string) {
  const stack: FakeEl[] = [root];
  const re = /<!--[\s\S]*?-->|<\/([a-z0-9-]+)\s*>|<([a-z0-9-]+)([^>]*)>|([^<]+)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const cur = stack[stack.length - 1];
    if (m[1]) {
      const closing = m[1].toUpperCase();
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tagName === closing) { stack.length = i; break; }
      }
    } else if (m[2]) {
      const tag = m[2].toLowerCase();
      const rawAttrs = m[3] || '';
      const selfClose = /\/\s*$/.test(rawAttrs) || VOID_TAGS.has(tag);
      const child = new FakeEl(tag);
      const attrRe = /([a-z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/gi;
      let am: RegExpExecArray | null;
      while ((am = attrRe.exec(rawAttrs.replace(/\/\s*$/, '')))) {
        const k = am[1].toLowerCase();
        const v = am[2] ?? am[3] ?? am[4] ?? '';
        child.setAttribute(k, decodeHtml(v));
      }
      cur.appendChild(child);
      if (!selfClose) stack.push(child);
    } else if (m[4]) {
      cur.append(decodeHtml(m[4]));
    }
  }
}

function installMiniDom() {
  const body = new FakeEl('body');
  const doc = {
    body,
    documentElement: new FakeEl('html'),
    activeElement: null,
    createElement: (tag: string) => new FakeEl(tag),
  };
  vi.stubGlobal('document', doc);
  vi.stubGlobal('Element', FakeEl);
  vi.stubGlobal('HTMLElement', FakeEl);
  vi.stubGlobal('innerWidth', 1280);
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('removeEventListener', () => {});
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('MutationObserver', class { observe() {} disconnect() {} });
  return { doc, body };
}

function makeSampleGraph(): GraphData {
  return {
    nodes: [
      {
        id: 'ev_1',
        title: '星港启航',
        lane: 'HARD',
        tick: 0,
        when: '2026-04-01 08:00',
        short: '04-01',
        summary: '序章启程',
        status: 'occurred',
        refs: [
          { id: 'p_lin', name: '林雾', type: 'Person', kind: 'Actor' },
          { id: 'org_guild', name: '晨曦行会', type: 'Organization', kind: 'Involves' },
        ],
      },
      {
        id: 'ev_2',
        title: '港口签约',
        lane: 'RUNTIME',
        tick: 1440,
        when: '2026-04-02 10:00',
        short: '04-02',
        summary: '签署合约',
        status: 'runtime',
        refs: [
          { id: 'p_lin', name: '林雾', type: 'Person', kind: 'Actor' },
          { id: 'org_guild', name: '晨曦行会', type: 'Organization', kind: 'Involves' },
        ],
      },
    ],
    edges: [{ from: 'ev_1', to: 'ev_2', kind: 'cause', note: '推进' }],
    nowTick: 1440,
    arcs: [],
    origin: { y: 2026, m: 4, d: 1 },
  };
}

describe('M25 bundle isolation & GraphPanel 3D Spacetime integration', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setLang('zh');
  });

  it('keeps dist/spacetime-3d.mjs isolated with zero Three.js pollution in dist/index.js and unchanged dual rule hashes', () => {
    const bundle3dPath = join(ROOT, 'dist', 'spacetime-3d.mjs');
    const indexPath = join(ROOT, 'dist', 'index.js');
    expect(existsSync(bundle3dPath)).toBe(true);
    expect(existsSync(indexPath)).toBe(true);

    const bundle3d = readFileSync(bundle3dPath, 'utf8');
    expect(bundle3d).toContain('mountSpacetime3D');
    expect(bundle3d).toContain('isWebGLSupported');

    const indexJs = readFileSync(indexPath, 'utf8');
    expect(indexJs).not.toMatch(/\bWebGLRenderer\b|\bCatmullRomCurve3\b|\bOctahedronGeometry\b/);
    // Pin the asset rules independently. M30.4-b changed only the job fee ledger in
    // jobs.mjs and job-models.mjs. Do not print a multi-megabyte bundle on mismatch.
    const assets='2c717487fea9a54f7bd6c7c9e6545eb47d964b674b4ac9417267f4821b6cf4ea';
    const server='6073506d0d0283a5145bc09c525ee9d3799d58194ae818b0386b72af60566e45';
    expect(indexJs.includes(assets),'asset rule hash in browser entry').toBe(true);
    expect(indexJs.includes(server),'server rule hash in browser entry').toBe(true);
  });

  it('persists spacetime3d view with 0 startup lazy-load, reuses scene cache across switches, and safely falls back on context loss', async () => {
    installMiniDom();
    const g = makeSampleGraph();
    const saveSpy = vi.fn();
    let capturedCallbacks: Spacetime3DCallbacks | null = null;
    const destroySpy = vi.fn();
    const updateStateSpy = vi.fn();

    const mockApi: Spacetime3DMountApi = {
      isWebGLSupported: () => true,
      mountSpacetime3D: (_el: HTMLElement, _m: SpacetimeSceneModel, _st: Spacetime3DState, cb: Spacetime3DCallbacks): Spacetime3DController => {
        capturedCallbacks = cb;
        return {
          updateModel: () => {},
          updateState: updateStateSpy,
          toggleAxialView: () => true,
          resetCamera: () => {},
          focusSliceU: () => {},
          resize: () => {},
          renderNow: () => {},
          getStats: () => ({
            drawCalls: 12,
            fps: 60,
            lastFrameMs: 1.5,
            renderCount: 1,
            eventCount: 2,
            entityInstanceCount: 4,
            edgeCount: 1,
            webglAvailable: true,
            contextLost: false,
          }),
          destroy: destroySpy,
        };
      },
    };
    const loaderSpy = vi.fn(async () => mockApi);
    const orgScaleSpy = vi.fn(() => new Map([
      ['org_guild', [{ tick: 0, scaleWeight: 20, tier: 'local' as const, dissolved: false }]],
    ]));

    const panel = new GraphPanel(
      () => ({ pack: g, current: g, spoilers: true }),
      () => {},
    );
    panel.loadSpacetime3D = loaderSpy;
    panel.getSpacetimeOrgScales = orgScaleSpy;

    // 1. Restoring persisted spacetime3d=true triggers 0 lazy load on configureView or opening Overview
    panel.configureView({ spacetime3d: true }, saveSpy);
    expect(loaderSpy).toHaveBeenCalledTimes(0);

    panel.toggle(true);
    expect(loaderSpy).toHaveBeenCalledTimes(0);

    // 2. Switching to map tab mounts 3D Spacetime and invokes lazy loader + org scale sampler ONCE
    const mapBtn = panel.el.querySelector<HTMLElement>('[data-act="map"]')!;
    mapBtn.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(loaderSpy).toHaveBeenCalledTimes(1);
    expect(orgScaleSpy).toHaveBeenCalledTimes(1);
    expect(panel.el.querySelector('.st3d-shell')).not.toBeNull();

    // 3. ArrowLeft/Right ignored inside search input (.cg-q), honored on panel itself
    const searchInput = panel.el.querySelector<HTMLElement>('.cg-q')!;
    const callsBeforeInputArrow = updateStateSpy.mock.calls.length;
    searchInput.dispatchEvent({ type: 'keydown', key: 'ArrowLeft' } as unknown as Event);
    expect(updateStateSpy.mock.calls.length).toBe(callsBeforeInputArrow);

    panel.el.dispatchEvent({ type: 'keydown', key: 'ArrowLeft' } as unknown as Event);
    expect(updateStateSpy.mock.calls.length).toBeGreaterThan(callsBeforeInputArrow);

    // 4. Switching 3D -> Network -> Timeline -> 3D reuses cached SpacetimeSceneModel (orgScaleSpy still 1!)
    panel.el.querySelector<HTMLElement>('[data-act="web"]')!.click();
    expect(destroySpy).toHaveBeenCalledTimes(1);
    expect(saveSpy).toHaveBeenLastCalledWith({ temporal: false, spacetime3d: false });

    panel.el.querySelector<HTMLElement>('[data-act="classic"]')!.click();
    expect(saveSpy).toHaveBeenLastCalledWith({ temporal: true, spacetime3d: false });

    panel.el.querySelector<HTMLElement>('[data-act="spacetime3d"]')!.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(saveSpy).toHaveBeenLastCalledWith({ temporal: false, spacetime3d: true });
    expect(orgScaleSpy).toHaveBeenCalledTimes(1);

    // 5. Comparing mode stays untouched (no 3D Spacetime shell in two-line compare)
    panel.el.querySelector<HTMLElement>('[data-act="compare"]')!.click();
    expect(panel.el.querySelector('.st3d-shell')).toBeNull();

    // Return to single-world map (still remembered as 3D) and simulate WebGL context loss -> fallback to 2D!
    panel.el.querySelector<HTMLElement>('[data-mode="current"]')!.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(capturedCallbacks).not.toBeNull();
    capturedCallbacks!.onContextLost?.('webglcontextlost');

    const fallbackBtn = panel.el.querySelector<HTMLElement>('[data-st3d-act="fallback-2d"]');
    expect(fallbackBtn).not.toBeNull();
    fallbackBtn!.click();
    expect(saveSpy).toHaveBeenLastCalledWith({ temporal: false, spacetime3d: false });
    expect(panel.el.querySelector('.st3d-shell')).toBeNull();

    panel.destroy();
  });

  it('shows graceful fallback when lazy import rejects without crashing', async () => {
    installMiniDom();
    const g = makeSampleGraph();
    const saveSpy = vi.fn();
    const panel = new GraphPanel(() => ({ pack: g, current: g, spoilers: true }), () => {});
    panel.loadSpacetime3D = async () => {
      throw new Error('network failed');
    };
    panel.configureView({ spacetime3d: true }, saveSpy);
    panel.toggle(true);
    panel.el.querySelector<HTMLElement>('[data-act="map"]')!.click();
    await new Promise((r) => setTimeout(r, 10));

    const fallback = panel.el.querySelector<HTMLElement>('.st3d-fallback');
    expect(fallback).not.toBeNull();
    expect(fallback!.hidden).toBe(false);
    const back2d = panel.el.querySelector<HTMLElement>('[data-st3d-act="fallback-2d"]');
    expect(back2d).not.toBeNull();
    back2d!.click();
    expect(saveSpy).toHaveBeenLastCalledWith({ temporal: false, spacetime3d: false });
    panel.destroy();
  });

  it('persists all 3D + playedOnly switches across tab switches/reloads and restores in-session camera & slice state', async () => {
    installMiniDom();
    const g = makeSampleGraph();
    // Add one unplayed future event to verify playedOnly filters 3D Spacetime too
    g.nodes.push({
      id: 'ev_3_future',
      title: '尚未发生的未来事件',
      lane: 'FREE',
      tick: 2880,
      when: '2026-04-03 12:00',
      short: '04-03',
      summary: '未来事件',
      status: 'future',
      refs: [{ id: 'p_lin', name: '林雾', type: 'Person', kind: 'Actor' }],
    });

    let persisted: Record<string, boolean | string> = { spacetime3d: true };
    const restoreCameraSpy = vi.fn();
    const mountLog: { model: SpacetimeSceneModel | null; state: Spacetime3DState | null } = { model: null, state: null };
    const savedCam = { yaw: 0.61, pitch: 0.24, zoom: 2.8, panX: 0.35, panY: -0.15, panZ: 0.22 };

    const mockApi: Spacetime3DMountApi = {
      isWebGLSupported: () => true,
      mountSpacetime3D: (_el: HTMLElement, m: SpacetimeSceneModel, st: Spacetime3DState): Spacetime3DController => {
        mountLog.model = m;
        mountLog.state = { ...st };
        return {
          updateModel: () => {},
          updateState: () => {},
          toggleAxialView: () => false,
          resetCamera: () => {},
          focusSliceU: () => {},
          resize: () => {},
          renderNow: () => {},
          getCameraSnapshot: () => ({ ...savedCam }),
          restoreCameraSnapshot: restoreCameraSpy,
          getStats: () => ({
            drawCalls: 10,
            fps: 60,
            lastFrameMs: 1.2,
            renderCount: 1,
            eventCount: m.events.length,
            entityInstanceCount: 4,
            edgeCount: m.causalEdges.length,
            webglAvailable: true,
            contextLost: false,
          }),
          destroy: () => {},
        };
      },
    };

    const panel = new GraphPanel(() => ({ pack: g, current: g, spoilers: true }), () => {});
    panel.loadSpacetime3D = async () => mockApi;
    panel.configureView(persisted, (patch) => {
      persisted = { ...persisted, ...patch };
    });
    panel.toggle(true);
    panel.el.querySelector<HTMLElement>('[data-act="map"]')!.click();
    await Promise.resolve();
    await Promise.resolve();

    expect(mountLog.model?.events).toHaveLength(3);

    // Toggle all 4 3D preferences
    const autoChk = panel.el.querySelector<HTMLInputElement>('[data-st3d-opt="autoAxisAlign"]')!;
    autoChk.checked = false;
    autoChk.dispatchEvent({ type: 'change' } as unknown as Event);
    const followChk = panel.el.querySelector<HTMLInputElement>('[data-st3d-opt="followSlice"]')!;
    followChk.checked = false;
    followChk.dispatchEvent({ type: 'change' } as unknown as Event);
    panel.el.querySelector<HTMLElement>('[data-st3d-act="theme"]')!.click();
    panel.el.querySelector<HTMLElement>('[data-st3d-act="toggle-disc"]')!.click();

    expect(persisted.st3dAutoAxial).toBe(false);
    expect(persisted.st3dFollowSlice).toBe(false);
    expect(persisted.st3dCanvasTheme).toBe('daylight');
    expect(persisted.st3dDiscCollapsed).toBe(true);

    // Move time slider & soft-focus slider
    const timeSlider = panel.el.querySelector<HTMLInputElement>('.st3d-slider')!;
    timeSlider.value = '120';
    timeSlider.dispatchEvent({ type: 'input' } as unknown as Event);
    const spanSlider = panel.el.querySelector<HTMLInputElement>('.st3d-span-slider')!;
    spanSlider.value = '72';
    spanSlider.dispatchEvent({ type: 'input' } as unknown as Event);

    // Switch tab away to Overview and back to Causal Graph -> session camera, slice & span must restore!
    panel.el.querySelector<HTMLElement>('[data-act="overview"]')!.click();
    panel.el.querySelector<HTMLElement>('[data-act="map"]')!.click();
    await Promise.resolve();
    await Promise.resolve();

    expect(restoreCameraSpy).toHaveBeenCalledWith(savedCam);
    expect(panel.el.querySelector<HTMLInputElement>('[data-st3d-opt="autoAxisAlign"]')!.checked).toBe(false);
    expect(panel.el.querySelector<HTMLInputElement>('[data-st3d-opt="followSlice"]')!.checked).toBe(false);
    expect(panel.el.querySelector<HTMLElement>('.st3d-stage')!.dataset.canvasTheme).toBe('daylight');
    expect(panel.el.querySelector<HTMLElement>('.st3d-side')!.hidden).toBe(true);
    expect(Number(panel.el.querySelector<HTMLInputElement>('.st3d-span-slider')!.value)).toBe(72);

    // Toggle playedOnly -> must persist AND filter 3D events from 3 down to 2 (only occurred/runtime)!
    const playedChk = panel.el.querySelector<HTMLInputElement>('.cn-played-only-input')!;
    playedChk.checked = true;
    playedChk.dispatchEvent({ type: 'change' } as unknown as Event);
    await Promise.resolve();
    await Promise.resolve();
    expect(persisted.playedOnly).toBe(true);
    expect(mountLog.model?.events).toHaveLength(2);

    // Close & reopen panel -> playedOnly must NOT be reset!
    panel.toggle(false);
    panel.toggle(true);
    panel.el.querySelector<HTMLElement>('[data-act="map"]')!.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(panel.el.querySelector<HTMLInputElement>('.cn-played-only-input')!.checked).toBe(true);
    expect(mountLog.model?.events).toHaveLength(2);
    panel.destroy();

    // Simulate full page reload with a brand new GraphPanel instance restoring `persisted`!
    const panel2 = new GraphPanel(() => ({ pack: g, current: g, spoilers: true }), () => {});
    panel2.loadSpacetime3D = async () => mockApi;
    panel2.configureView(persisted, (patch) => {
      persisted = { ...persisted, ...patch };
    });
    panel2.toggle(true);
    panel2.el.querySelector<HTMLElement>('[data-act="map"]')!.click();
    await Promise.resolve();
    await Promise.resolve();

    expect(mountLog.state?.autoAxisAlign).toBe(false);
    expect(mountLog.state?.followSlice).toBe(false);
    expect(mountLog.state?.canvasTheme).toBe('daylight');
    expect(panel2.el.querySelector<HTMLElement>('.st3d-side')!.hidden).toBe(true);
    expect(panel2.el.querySelector<HTMLInputElement>('.cn-played-only-input')!.checked).toBe(true);
    expect(mountLog.model?.events).toHaveLength(2);
    panel2.destroy();
  });
});
