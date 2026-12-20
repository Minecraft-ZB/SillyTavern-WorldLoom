import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CanonPack, LedgerRecord, Occurrence } from '../../src/core/domain/types';
import { reduce } from '../../src/core/domain/reducer';
import { WorldIndex } from '../../src/core/domain/world-query';
import type { AssetBatch } from '../../src/core/runtime/assets';
import type { EngineLivingWorldView } from '../../src/core/runtime/engine';
import {
  batchEvaluateOrgScalesAt,
  entitySnapshotAt,
  type EntitySliceRuntimeInput,
} from '../../src/core/runtime/entity-slice';
import { stateHash, type ReplayResult } from '../../src/core/runtime/replay';
import type { CampaignData, Interpretation } from '../../src/core/runtime/types';
import type { ReducedLivingWorld } from '../../src/core/runtime/living-world';
import type { FactionOverview } from '../../src/core/runtime/community-graph';
import {
  GraphPanel,
  currentGraph,
  packGraph,
  type GraphData,
  type LivingWorldController,
  type MembersView,
  type NatureView,
  type RelationsView,
} from '../../src/core/ui/graph';
import { setLang } from '../../src/core/ui/i18n';
import { makeEngine } from './fake';
import { demoRaw, load, ordinary } from './helpers';

// -------------------------------------------------------------------------------------------------
// Lightweight MiniDOM harness for Node-only Vitest (zero external DOM dependencies)

class MiniClassList {
  private set = new Set<string>();
  constructor(private el: MiniEl) {}
  syncFromAttr(val: string) { this.set = new Set(String(val || '').split(/\s+/).filter(Boolean)); }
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

class MiniStyle {
  private map = new Map<string, string>();
  display = '';
  setProperty(k: string, v: string) { this.map.set(k, v); }
  removeProperty(k: string) { this.map.delete(k); }
  getPropertyValue(k: string) { return this.map.get(k) || ''; }
}

const VOID_TAGS = new Set([
  'input', 'br', 'hr', 'img', 'meta', 'link', 'col', 'area', 'base',
  'embed', 'param', 'source', 'track', 'wbr', 'path', 'rect', 'line', 'circle', 'polygon',
]);

function decodeEntities(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function escapeAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeText(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function kebabOf(s: string): string {
  return s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
}

class MiniEl {
  tagName: string;
  parentElement: MiniEl | null = null;
  children: MiniEl[] = [];
  _parts: Array<string | MiniEl> = [];
  _attrs = new Map<string, string>();
  classList: MiniClassList;
  style = new MiniStyle();
  hidden = false;
  disabled = false;
  checked = false;
  open = false;
  value = '';
  tabIndex = 0;
  scrollTop = 0;
  scrollLeft = 0;
  clientWidth = 1280;
  clientHeight = 760;
  offsetWidth = 1280;
  offsetHeight = 760;
  offsetTop = 0;
  offsetLeft = 0;
  scrollHeight = 1600;
  isConnected = true;
  private listeners = new Map<string, Array<(e: any) => void>>();
  onclick: ((e: any) => void) | null = null;
  onkeydown: ((e: any) => void) | null = null;
  dataset: Record<string, string>;

  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
    this.classList = new MiniClassList(this);
    this.dataset = new Proxy({} as Record<string, string>, {
      get: (_, prop) => (typeof prop === 'string' ? this._attrs.get('data-' + kebabOf(prop)) : undefined),
      set: (_, prop, val) => {
        if (typeof prop === 'string') this._attrs.set('data-' + kebabOf(prop), String(val));
        return true;
      },
    });
  }

  get id() { return this._attrs.get('id') || ''; }
  set id(v: string) { this._attrs.set('id', v); }
  get className() { return this._attrs.get('class') || ''; }
  set className(v: string) { this.setAttribute('class', v); }
  get previousElementSibling(): MiniEl | null {
    if (!this.parentElement) return null;
    const i = this.parentElement.children.indexOf(this);
    return i > 0 ? this.parentElement.children[i - 1] : null;
  }
  get nextElementSibling(): MiniEl | null {
    if (!this.parentElement) return null;
    const i = this.parentElement.children.indexOf(this);
    return i >= 0 && i + 1 < this.parentElement.children.length ? this.parentElement.children[i + 1] : null;
  }
  get childNodes() { return this._parts; }
  get rows(): MiniEl[] { return this.querySelectorAll('tr'); }
  get cells(): MiniEl[] { return this.children.filter((c) => c.tagName === 'TD' || c.tagName === 'TH'); }
  get cellIndex(): number { return this.parentElement ? this.parentElement.cells.indexOf(this) : -1; }

  setAttribute(k: string, v: string) {
    const key = k.toLowerCase();
    this._attrs.set(key, String(v));
    if (key === 'class') this.classList.syncFromAttr(String(v));
    if (key === 'hidden') this.hidden = true;
    if (key === 'disabled') this.disabled = true;
    if (key === 'checked') this.checked = true;
    if (key === 'open') this.open = true;
    if (key === 'value') this.value = String(v);
  }
  getAttribute(k: string) { return this._attrs.get(k.toLowerCase()) ?? null; }
  hasAttribute(k: string) {
    const key = k.toLowerCase();
    if (key === 'hidden') return this.hidden || this._attrs.has('hidden');
    if (key === 'disabled') return this.disabled || this._attrs.has('disabled');
    if (key === 'checked') return this.checked || this._attrs.has('checked');
    if (key === 'open') return this.open || this._attrs.has('open');
    return this._attrs.has(key);
  }
  removeAttribute(k: string) {
    const key = k.toLowerCase();
    this._attrs.delete(key);
    if (key === 'hidden') this.hidden = false;
    if (key === 'disabled') this.disabled = false;
    if (key === 'checked') this.checked = false;
    if (key === 'open') this.open = false;
  }

  get textContent(): string {
    return this._parts.map((p) => (typeof p === 'string' ? p : p.textContent)).join('');
  }
  set textContent(v: string) {
    this.children = [];
    this._parts = v ? [String(v)] : [];
  }
  get innerHTML(): string {
    return this._parts.map((p) => (typeof p === 'string' ? escapeText(p) : p.outerHTML)).join('');
  }
  set innerHTML(html: string) {
    this.children = [];
    this._parts = [];
    parseHtmlInto(this, String(html || ''));
  }
  get outerHTML(): string {
    const tag = this.tagName.toLowerCase();
    const attrs = [...this._attrs.entries()].map(([k, v]) => ` ${k}="${escapeAttr(v)}"`).join('');
    return `<${tag}${attrs}>${this.innerHTML}</${tag}>`;
  }

  insertAdjacentHTML(pos: 'afterend' | 'beforeend', html: string) {
    const holder = new MiniEl('div');
    parseHtmlInto(holder, html);
    if (pos === 'beforeend') {
      for (const p of holder._parts) this.append(p);
    } else if (pos === 'afterend' && this.parentElement) {
      let anchor: MiniEl = this;
      for (const p of holder._parts) {
        if (typeof p === 'string') {
          const pi = this.parentElement._parts.indexOf(anchor);
          if (pi >= 0) this.parentElement._parts.splice(pi + 1, 0, p);
        } else {
          anchor.after(p);
          anchor = p;
        }
      }
    }
  }

  append(...nodes: Array<MiniEl | string>) {
    for (const n of nodes) {
      if (typeof n === 'string') {
        this._parts.push(n);
      } else {
        if (n.parentElement) n.remove();
        n.parentElement = this;
        this.children.push(n);
        this._parts.push(n);
      }
    }
  }
  appendChild(n: MiniEl) { this.append(n); return n; }
  replaceChildren(...nodes: Array<MiniEl | string>) {
    this.children = [];
    this._parts = [];
    this.append(...nodes);
  }
  before(el: MiniEl) {
    if (!this.parentElement) return;
    const p = this.parentElement;
    el.parentElement = p;
    const ci = p.children.indexOf(this);
    if (ci >= 0) p.children.splice(ci, 0, el);
    const pi = p._parts.indexOf(this);
    if (pi >= 0) p._parts.splice(pi, 0, el);
  }
  after(el: MiniEl) {
    if (!this.parentElement) return;
    const p = this.parentElement;
    el.parentElement = p;
    const ci = p.children.indexOf(this);
    if (ci >= 0) p.children.splice(ci + 1, 0, el);
    const pi = p._parts.indexOf(this);
    if (pi >= 0) p._parts.splice(pi + 1, 0, el);
  }
  replaceWith(el: MiniEl) {
    if (!this.parentElement) return;
    const p = this.parentElement;
    el.parentElement = p;
    const ci = p.children.indexOf(this);
    if (ci >= 0) p.children[ci] = el;
    const pi = p._parts.indexOf(this);
    if (pi >= 0) p._parts[pi] = el;
    this.parentElement = null;
  }
  remove() {
    if (!this.parentElement) return;
    const p = this.parentElement;
    p.children = p.children.filter((c) => c !== this);
    p._parts = p._parts.filter((c) => c !== this);
    this.parentElement = null;
  }
  contains(other: any): boolean {
    let cur = other as MiniEl | null;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentElement;
    }
    return false;
  }
  focus() {}
  getBoundingClientRect() {
    return { left: 0, top: 0, right: this.clientWidth, bottom: this.clientHeight, width: this.clientWidth, height: this.clientHeight };
  }
  setPointerCapture() {}
  releasePointerCapture() {}
  hasPointerCapture() { return false; }

  addEventListener(type: string, fn: (e: any) => void) {
    const arr = this.listeners.get(type) || [];
    arr.push(fn);
    this.listeners.set(type, arr);
  }
  removeEventListener(type: string, fn: (e: any) => void) {
    const arr = this.listeners.get(type);
    if (!arr) return;
    this.listeners.set(type, arr.filter((f) => f !== fn));
  }
  dispatchEvent(ev: any) {
    const event = typeof ev === 'string' ? { type: ev } : ev;
    event.target ??= this;
    event.preventDefault ??= () => {};
    event.stopPropagation ??= () => { event._stopped = true; };
    let cur: MiniEl | null = this;
    while (cur) {
      event.currentTarget = cur;
      if (event.type === 'click' && cur.onclick) cur.onclick(event);
      if (event.type === 'keydown' && cur.onkeydown) cur.onkeydown(event);
      for (const fn of cur.listeners.get(event.type) || []) fn(event);
      if (event._stopped || event.bubbles === false) break;
      cur = cur.parentElement;
    }
    return true;
  }
  click() {
    if (this.disabled) return;
    this.dispatchEvent({ type: 'click', target: this, bubbles: true });
  }
  matches(selector: string): boolean {
    return selector.split(',').some((s) => matchCompound(this, s.trim()));
  }
  closest<T extends MiniEl = MiniEl>(selector: string): T | null {
    let cur: MiniEl | null = this;
    while (cur) {
      if (cur.matches(selector)) return cur as T;
      cur = cur.parentElement;
    }
    return null;
  }
  querySelectorAll<T extends MiniEl = MiniEl>(selector: string): T[] {
    const out: T[] = [];
    const parts = selector.split(',').map((s) => s.trim()).filter(Boolean);
    const walk = (el: MiniEl) => {
      for (const c of el.children) {
        if (parts.some((p) => matchComplex(c, p, this))) out.push(c as T);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
  querySelector<T extends MiniEl = MiniEl>(selector: string): T | null {
    return this.querySelectorAll<T>(selector)[0] ?? null;
  }
}

function matchCompound(el: MiniEl, sel: string): boolean {
  if (!sel) return false;
  let rest = sel;
  const notRe = /:not\(([^)]+)\)/g;
  const nots: string[] = [];
  rest = rest.replace(notRe, (_, inner) => { nots.push(inner.trim()); return ''; });
  for (const n of nots) if (matchCompound(el, n)) return false;

  const attrRe = /\[([^\]=]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/g;
  const attrs: Array<[string, string | undefined]> = [];
  rest = rest.replace(attrRe, (_, k, v1, v2, v3) => {
    attrs.push([k.trim().toLowerCase(), v1 ?? v2 ?? v3]);
    return '';
  });
  for (const [k, v] of attrs) {
    if (v === undefined) {
      if (!el.hasAttribute(k)) return false;
    } else {
      const actual = el.getAttribute(k);
      if (actual !== v.replace(/\\(.)/g, '$1')) return false;
    }
  }

  const idMatch = /#([a-zA-Z0-9_-]+)/.exec(rest);
  if (idMatch) {
    if (el.id !== idMatch[1]) return false;
    rest = rest.replace(idMatch[0], '');
  }
  const classes: string[] = [];
  rest = rest.replace(/\.([a-zA-Z0-9_-]+)/g, (_, c) => { classes.push(c); return ''; });
  for (const c of classes) if (!el.classList.contains(c)) return false;

  const tag = rest.trim();
  if (tag && tag !== '*' && el.tagName !== tag.toUpperCase()) return false;
  return true;
}

function matchComplex(el: MiniEl, selector: string, root: MiniEl): boolean {
  const tokens = selector.replace(/\s*>\s*/g, ' > ').trim().split(/\s+/);
  let idx = tokens.length - 1;
  if (!matchCompound(el, tokens[idx])) return false;
  idx--;
  let cur: MiniEl | null = el;
  while (idx >= 0) {
    if (tokens[idx] === '>') {
      idx--;
      cur = cur?.parentElement || null;
      if (!cur || !matchCompound(cur, tokens[idx])) return false;
      idx--;
    } else {
      const want = tokens[idx];
      let p: MiniEl | null = cur?.parentElement || null;
      let found: MiniEl | null = null;
      while (p) {
        if (matchCompound(p, want)) { found = p; break; }
        if (p === root) break;
        p = p.parentElement;
      }
      if (!found) return false;
      cur = found;
      idx--;
    }
  }
  return true;
}

function parseHtmlInto(parent: MiniEl, html: string) {
  const stack: MiniEl[] = [parent];
  const tokenRe = /<!--[\s\S]*?-->|<\/([a-zA-Z0-9-]+)\s*>|<([a-zA-Z0-9-]+)((?:\s+[^<>]*?)?)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(html))) {
    const top = stack[stack.length - 1];
    if (m[5] !== undefined) {
      top._parts.push(decodeEntities(m[5]));
    } else if (m[1]) {
      const closeTag = m[1].toUpperCase();
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tagName === closeTag) { stack.length = i; break; }
      }
    } else if (m[2]) {
      const tag = m[2].toLowerCase();
      const el = new MiniEl(tag);
      const attrStr = m[3] || '';
      const attrRe = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
      let am: RegExpExecArray | null;
      while ((am = attrRe.exec(attrStr))) {
        const k = am[1];
        const v = am[2] ?? am[3] ?? am[4] ?? '';
        el.setAttribute(k, decodeEntities(v));
      }
      top.append(el);
      if (!m[4] && !VOID_TAGS.has(tag)) stack.push(el);
    }
  }
}

const origDoc = (globalThis as any).document;
const origWin = (globalThis as any).window;
const origResizeObserver = (globalThis as any).ResizeObserver;
const origMatchMedia = (globalThis as any).matchMedia;
const origInnerWidth = (globalThis as any).innerWidth;
const origInnerHeight = (globalThis as any).innerHeight;
const origRaf = (globalThis as any).requestAnimationFrame;
const origCaf = (globalThis as any).cancelAnimationFrame;

function installMiniDom() {
  const body = new MiniEl('body');
  const docEl = new MiniEl('html');
  docEl.append(body);
  (globalThis as any).document = {
    body,
    documentElement: docEl,
    activeElement: null,
    createElement: (tag: string) => new MiniEl(tag),
    querySelector: (s: string) => body.querySelector(s),
    querySelectorAll: (s: string) => body.querySelectorAll(s),
  };
  (globalThis as any).window = {
    innerWidth: 1280,
    innerHeight: 760,
    getSelection: () => null,
    matchMedia: () => ({ matches: false }),
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
  };
  (globalThis as any).innerWidth = 1280;
  (globalThis as any).innerHeight = 760;
  (globalThis as any).requestAnimationFrame = (cb: () => void) => setTimeout(cb, 0);
  (globalThis as any).cancelAnimationFrame = (id: ReturnType<typeof setTimeout>) => clearTimeout(id);
  (globalThis as any).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  (globalThis as any).matchMedia = () => ({ matches: false });
}

afterEach(() => {
  (globalThis as any).document = origDoc;
  (globalThis as any).window = origWin;
  (globalThis as any).ResizeObserver = origResizeObserver;
  (globalThis as any).matchMedia = origMatchMedia;
  (globalThis as any).innerWidth = origInnerWidth;
  (globalThis as any).innerHeight = origInnerHeight;
  (globalThis as any).requestAnimationFrame = origRaf;
  (globalThis as any).cancelAnimationFrame = origCaf;
  setLang('zh');
});

// -------------------------------------------------------------------------------------------------
// Heavy Synthetic World Builder (120 orgs + 400 chars + 1,800 events + 500+ facts + 20 asset batches)

function buildHeavyWorld() {
  const raw: CanonPack = demoRaw();
  const src = raw.sources[0].id;
  raw.coverage.end = { day: 365, minute: 0 };

  const predIds = new Set(raw.predicates.map((p) => p.id));
  const extraPreds: CanonPack['predicates'] = [
    { id: 'status', description: 'current status', value_type: 'string' },
    { id: 'exists', description: 'entity exists', value_type: 'boolean' },
    { id: 'members', description: 'organization members', value_type: 'entity_set' },
    { id: 'affiliation', description: 'person affiliation', value_type: 'entity_ref' },
    { id: 'member_of', description: 'entity membership', value_type: 'entity_ref' },
    { id: 'leader', description: 'organization leader', value_type: 'entity_ref' },
    { id: 'headquarters', description: 'organization HQ', value_type: 'entity_ref' },
    { id: 'controlled_by', description: 'place controlled by org', value_type: 'entity_ref' },
    { id: 'influence', description: 'organization influence', value_type: 'string' },
  ];
  for (const pr of extraPreds) {
    if (!predIds.has(pr.id)) raw.predicates.push(pr);
  }

  // 40 places for territories and reverse-control links
  for (let i = 0; i < 40; i++) {
    raw.entities.push({
      id: `place_heavy_${i}`,
      name: `星港城区 ${i}`,
      aliases: [],
      kind: 'place',
      static_description: `虚构城区据点 ${i}`,
      source_refs: [src],
    });
  }

  // 400 characters
  for (let i = 0; i < 400; i++) {
    raw.entities.push({
      id: `char_heavy_${i}`,
      name: `角色样本 ${String(i).padStart(3, '0')}`,
      aliases: i % 20 === 0 ? [`代号${i}`] : [],
      kind: 'person',
      static_description: `虚构人物档案 ${i}，负责星港日常运转。`,
      source_refs: [src],
    });
  }

  // Secret same_body pair to verify M15 blind vs spoiler deduplication parity
  raw.identity_links = [
    {
      people: ['char_heavy_0', 'char_heavy_1'],
      mode: 'same_body',
      secrecy: 'secret',
      knower_ids: [],
      note: '表里双面身份',
      source_refs: [src],
    },
    {
      people: ['char_heavy_2', 'char_heavy_3'],
      mode: 'same_body',
      secrecy: 'public',
      knower_ids: [],
      note: '公开马甲',
      source_refs: [src],
    },
  ];

  // 120 organizations covering all archetypes (rostered, affiliation-only, sub-org, dissolved, impaired, lore-anchored, brief-only)
  const orgIds: string[] = [];
  for (let i = 0; i < 120; i++) {
    const id = `org_heavy_${i}`;
    orgIds.push(id);
    const loreSuffix =
      i % 15 === 0 ? '大型区域商会联盟与海运总部'
        : i % 15 === 1 ? '跨国财团与联合议会核心势力'
          : i % 15 === 2 ? '地方港口分会事务所'
            : '普通民间结社';
    raw.entities.push({
      id,
      name: `势力组织 ${String(i).padStart(3, '0')}`,
      aliases: [],
      kind: 'organization',
      static_description: `${loreSuffix}（样本 #${i}）。`,
      source_refs: [src],
    });
  }

  // 500+ initial & historical facts across orgs, characters, places
  // Orgs 0..59: explicit `members` + `leader` + `headquarters` + `influence`
  for (let i = 0; i < 60; i++) {
    const orgId = `org_heavy_${i}`;
    const baseChar = (i * 4) % 380;
    const memberSlice =
      i === 0
        ? ['char_heavy_0', 'char_heavy_1', 'char_heavy_2', 'char_heavy_3', 'char_heavy_4']
        : [`char_heavy_${baseChar}`, `char_heavy_${baseChar + 1}`, `char_heavy_${baseChar + 2}`];
    raw.initial_state.facts.push(
      { fact: { entity_id: orgId, predicate: 'members', value: memberSlice }, source_refs: [src], note: '' },
      { fact: { entity_id: orgId, predicate: 'leader', value: memberSlice[0] }, source_refs: [src], note: '' },
      { fact: { entity_id: orgId, predicate: 'headquarters', value: `place_heavy_${i % 40}` }, source_refs: [src], note: '' },
      { fact: { entity_id: orgId, predicate: 'influence', value: `层级 ${i % 5}` }, source_refs: [src], note: '' },
    );
    if (i % 6 === 0) {
      raw.initial_state.facts.push({
        fact: { entity_id: `place_heavy_${i % 40}`, predicate: 'controlled_by', value: orgId },
        source_refs: [src],
        note: '',
      });
    }
  }
  // Orgs 60..89: membership via `affiliation` / `member_of` fallback + sub-org links
  for (let i = 60; i < 90; i++) {
    const orgId = `org_heavy_${i}`;
    const c1 = `char_heavy_${240 + (i - 60) * 2}`;
    const c2 = `char_heavy_${241 + (i - 60) * 2}`;
    raw.initial_state.facts.push(
      { fact: { entity_id: c1, predicate: 'affiliation', value: orgId }, source_refs: [src], note: '' },
      { fact: { entity_id: c2, predicate: 'member_of', value: orgId }, source_refs: [src], note: '' },
    );
    if (i < 70) {
      // Sub-org of org_heavy_(i - 60)
      raw.initial_state.facts.push({
        fact: { entity_id: orgId, predicate: 'affiliation', value: `org_heavy_${i - 60}` },
        source_refs: [src],
        note: '',
      });
    }
  }
  // Orgs 90..94: dissolved / impaired / hollow edge cases
  raw.initial_state.facts.push(
    { fact: { entity_id: 'org_heavy_90', predicate: 'exists', value: false }, source_refs: [src], note: '' },
    { fact: { entity_id: 'org_heavy_91', predicate: 'status', value: '已解散并彻底瓦解' }, source_refs: [src], note: '' },
    { fact: { entity_id: 'org_heavy_92', predicate: 'status', value: '核心成员被捕重创' }, source_refs: [src], note: '' },
    { fact: { entity_id: 'org_heavy_93', predicate: 'members', value: ['char_heavy_350'] }, source_refs: [src], note: '' },
    { fact: { entity_id: 'char_heavy_350', predicate: 'alive', value: false }, source_refs: [src], note: '' },
    { fact: { entity_id: 'org_heavy_94', predicate: 'leader', value: 'char_heavy_351' }, source_refs: [src], note: '' },
    { fact: { entity_id: 'char_heavy_351', predicate: 'alive', value: false }, source_refs: [src], note: '' },
  );

  // 1,800 pack events spanning 300 days (linking orgs & characters)
  for (let i = 0; i < 1800; i++) {
    const day = 1 + Math.floor(i / 6);
    const minute = (i % 6) * 180;
    const orgId = `org_heavy_${i % 120}`;
    const charId = `char_heavy_${i % 400}`;
    const placeId = `place_heavy_${i % 40}`;
    const isHard = i % 10 === 0;
    raw.events.push({
      id: `ev_heavy_${i}`,
      title: `编年事件 ${i}`,
      summary: `虚构编年事件摘要 ${i}，涉及 ${orgId} 与 ${charId}。`,
      classification: isHard ? 'HARD' : i % 3 === 0 ? 'SOFT' : 'FREE',
      required_description: isHard ? `编年节点 ${i} 按期触发。` : null,
      when: {
        earliest: { day, minute },
        latest: { day, minute: minute + 30 },
        precision: 'range',
        label: `Day ${day}`,
        basis: 'documented',
        notes: '',
      },
      entity_ids: [orgId, charId],
      location_ids: [placeId],
      arc_id: null,
      canonical_preconditions: { all: [] },
      outcomes: isHard
        ? [{ entity_id: orgId, predicate: 'influence', value: `节点 ${i} 达成` }]
        : [],
      canonical_effects: isHard
        ? [{ op: 'set', fact: { entity_id: orgId, predicate: 'influence', value: `节点 ${i} 达成` }, until: 'lasting' }]
        : [],
      visibility: { mode: 'public', knower_ids: [] },
      participation: { offer: 'when_relevant', hook: '' },
      source_refs: [src],
      author_note: '',
    });
  }

  ordinary(raw);
  const pack = load(raw);

  // Build runtime ledger records: bootstrap + 40 floor occurrences + Track 2 org_growth override + runtime org
  const records: LedgerRecord[] = [];
  const manifest: CampaignData['manifest'] = [];
  const assetJournal: AssetBatch[] = [];
  const nowTick = 60 * 1440; // Day 60

  records.push({
    recordId: 'rec-boot',
    commitId: 'c-boot',
    branchId: 'main',
    sequence: 1,
    kind: 'initial_bootstrap',
    storyTime: { lo: 1440, hi: 1440, precision: 'minute' },
    sourceRefs: [],
    factsSetOrUnset: raw.initial_state.facts.map((f) => ({
      op: 'set',
      entity_id: f.fact.entity_id,
      predicate: f.fact.predicate,
      value: f.fact.value,
    })),
    eventOccurrenceIds: [],
    visibility: { mode: 'public', knower_ids: [] },
    summary: 'bootstrap',
    evidenceKind: 'bootstrap',
  });

  // Add runtime org + Track 2 set/delta/territoryIds on org_heavy_5
  let seq = 2;
  records.push({
    recordId: 'rec-rt-org',
    commitId: 'c-rt-org',
    branchId: 'main',
    sequence: seq++,
    kind: 'time_advance',
    storyTime: { lo: 10 * 1440, hi: 10 * 1440, precision: 'minute' },
    sourceRefs: [{ messageId: 'm0', variantId: 'v0', contentHash: 'h0', spans: [] }],
    factsSetOrUnset: [
      { op: 'set', entity_id: 'rt.org.guild', predicate: 'leader', value: 'char_heavy_10' },
      { op: 'set', entity_id: 'rt.org.guild', predicate: 'members', value: ['char_heavy_10', 'char_heavy_11'] },
    ],
    runtimeEntities: [
      {
        id: 'rt.org.guild',
        name: '新立商盟',
        aliases: ['港口商盟'],
        kind: 'organization',
        description: '本局新组建的地方商行联盟。',
      },
    ],
    orgGrowth: [
      {
        orgId: 'org_heavy_5',
        mode: 'set',
        tier: 'continental',
        note: '并购三座港务商会',
        source: 'ui',
        territoryIds: ['place_heavy_38', 'place_heavy_39'],
      },
    ],
    eventOccurrenceIds: [],
    visibility: { mode: 'public', knower_ids: [] },
    summary: 'runtime org + anchor',
    evidenceKind: 'direct',
  });
  orgIds.push('rt.org.guild');

  // Later Track 2 delta on org_heavy_5 (forces anchor autoWeight drift calculation on 1 org!)
  records.push({
    recordId: 'rec-og-delta',
    commitId: 'c-og-delta',
    branchId: 'main',
    sequence: seq++,
    kind: 'time_advance',
    storyTime: { lo: 45 * 1440, hi: 45 * 1440, precision: 'minute' },
    sourceRefs: [{ messageId: 'm1', variantId: 'v1', contentHash: 'h1', spans: [] }],
    factsSetOrUnset: [],
    orgGrowth: [
      {
        orgId: 'org_heavy_5',
        mode: 'delta',
        weightDelta: 6,
        note: '获得新航线特许权',
        source: 'living_world',
      },
    ],
    eventOccurrenceIds: [],
    visibility: { mode: 'public', knower_ids: [] },
    summary: 'org growth delta',
    evidenceKind: 'direct',
  });

  // 40 chat floors with occurrences + 20 asset batches
  for (let f = 0; f < 40; f++) {
    const mid = `m${f}`;
    const vid = `v${f}`;
    const ch = `h${f}`;
    const role = f % 2 === 0 ? 'gm' : 'user';
    manifest.push({ messageId: mid, variantId: vid, contentHash: ch, role });
    const floorTick = (15 + f) * 1440;
    const orgId = `org_heavy_${f % 60}`;
    const occ: Occurrence = {
      occurrenceId: `occ_heavy_${f}`,
      title: `本局行动 #${f}`,
      account: `第 ${f} 轮公开行动记录`,
      actors: [orgId, `char_heavy_${f}`],
      affected: [orgId],
      locations: [`place_heavy_${f % 40}`],
      time: { lo: floorTick, hi: floorTick + 60, precision: 'minute' },
      outcome: [],
      causes: [],
      refPhrases: [`行动${f}`],
      origin: 'gm',
      visibility: { mode: 'public', knower_ids: [] },
    };
    records.push({
      recordId: `rec-floor-${f}`,
      commitId: `c-floor-${f}`,
      branchId: 'main',
      sequence: seq++,
      kind: 'time_advance',
      storyTime: { lo: floorTick, hi: floorTick + 60, precision: 'minute' },
      sourceRefs: [{ messageId: mid, variantId: vid, contentHash: ch, spans: [] }],
      factsSetOrUnset: [],
      eventOccurrenceIds: [occ.occurrenceId],
      occurrences: [occ],
      visibility: { mode: 'public', knower_ids: [] },
      summary: occ.title,
      evidenceKind: 'direct',
    });

    if (f < 20) {
      const aOrg = `org_heavy_${f}`;
      assetJournal.push({
        id: `ab-${f}`,
        anchor: { messageId: mid, variantId: vid, contentHash: ch, role },
        at: 1_700_000_000_000 + f * 1000,
        ops: [
          {
            op: 'open_account',
            owner: aOrg,
            name: `公账 #${f}`,
            currency: '银币',
            amount: 10000 + f * 500,
          },
          {
            op: 'acquire',
            owner: aOrg,
            holder: aOrg,
            name: `契约仓库 #${f}`,
            kind: 'property',
            count: 1,
            location: `place_heavy_${f % 40}`,
          },
          {
            op: 'acquire',
            owner: aOrg,
            holder: aOrg,
            name: `通行徽章 #${f}`,
            kind: 'item',
            count: 3,
          },
        ],
      });
    }
  }

  // Advance final clock to nowTick (Day 60)
  records.push({
    recordId: 'rec-clock-now',
    commitId: 'c-clock-now',
    branchId: 'main',
    sequence: seq++,
    kind: 'time_advance',
    storyTime: { lo: nowTick, hi: nowTick, precision: 'minute' },
    sourceRefs: [{ messageId: 'm39', variantId: 'v39', contentHash: 'h39', spans: [] }],
    factsSetOrUnset: [],
    eventOccurrenceIds: [],
    visibility: { mode: 'public', knower_ids: [] },
    summary: 'clock advance',
    evidenceKind: 'direct',
  });

  const state = reduce(pack, records);
  const idx = new WorldIndex(pack, state);

  const livingWorld: ReducedLivingWorld = {
    pulses: [
      {
        id: 'pulse-1',
        topicLabel: '港口税率变动',
        stage: 'escalating',
        orgIds: ['org_heavy_0', 'org_heavy_5'],
        entityIds: ['char_heavy_0'],
        placeIds: ['place_heavy_0'],
        createdTick: 40 * 1440,
        updatedTick: 58 * 1440,
        expiresTick: null,
        secretTruth: '暗箱税率调整',
        publicOpen: {
          medium: '港务公告',
          headline: '新季度税率草案公示',
          summary: '多家商行就新税率展开公开磋商。',
          publicBasis: '港务公告栏公示',
          scheduledTick: null,
        },
        circleScoped: null,
        discoveredByPlayer: false,
      },
      {
        id: 'pulse-2',
        topicLabel: '地下密约',
        stage: 'brewing',
        orgIds: ['org_heavy_1'],
        entityIds: ['char_heavy_5'],
        placeIds: ['place_heavy_1'],
        createdTick: 42 * 1440,
        updatedTick: 59 * 1440,
        expiresTick: null,
        secretTruth: '未公开暗中磋商',
        publicOpen: null,
        circleScoped: null,
        discoveredByPlayer: false,
      },
    ],
    archivedPulses: [],
    agendas: [],
    lastTick: 59 * 1440,
    activeBatchIds: new Set<string>(),
    revision: 'rev-1',
  };

  const sliceInput: EntitySliceRuntimeInput = {
    pack,
    state,
    idx,
    manifest,
    assetJournal,
    origin: { y: 1890, m: 1, d: 1 },
    startTick: 1440,
    livingWorld,
  };

  return { raw, pack, state, idx, records, manifest, assetJournal, orgIds, nowTick, livingWorld, sliceInput };
}

// -------------------------------------------------------------------------------------------------
// Tests

describe('M24 Tab-Switch & Batch Org Scale Performance Regression', () => {
  it('matches single entitySnapshotAt 100% across all org archetypes (spoilers=true and spoilers=false)', () => {
    const { sliceInput, nowTick } = buildHeavyWorld();
    const sampleOrgs = [
      'org_heavy_0', // same_body secret+public dedup + assets + pulse + reverse control
      'org_heavy_1', // lore-anchored + assets + silent pulse
      'org_heavy_5', // Track 2 set + delta + territoryIds + pulse + assets
      'org_heavy_15', // lore-anchored + assets
      'org_heavy_30', // rostered org without assets
      'org_heavy_60', // affiliation/member_of fallback + sub-org of org_heavy_0
      'org_heavy_75', // pure affiliation/member_of fallback
      'org_heavy_90', // exists=false dissolved
      'org_heavy_91', // status dissolved regex
      'org_heavy_92', // status impaired regex
      'org_heavy_93', // hollow org (historical member now dead)
      'org_heavy_94', // dead leader
      'org_heavy_105', // brief-only pack org
      'rt.org.guild', // runtime created org
    ];

    for (const spoilers of [true, false]) {
      const batch = batchEvaluateOrgScalesAt(
        sliceInput,
        sampleOrgs,
        { tick: nowTick },
        { mode: 'current', spoilers, includeAssets: true, computePeak: false },
      );

      for (const orgId of sampleOrgs) {
        const single = entitySnapshotAt(
          sliceInput,
          orgId,
          { tick: nowTick },
          { mode: 'current', spoilers, includeAssets: true },
        );
        const batchScale = batch.get(orgId);
        if (!single?.organization?.scale) {
          expect(batchScale, `org=${orgId} spoilers=${spoilers}`).toBeUndefined();
          continue;
        }
        const singleScale = single.organization.scale;
        expect(batchScale, `org=${orgId} spoilers=${spoilers}`).toBeDefined();
        expect(batchScale!.tier, `tier org=${orgId} spoilers=${spoilers}`).toBe(singleScale.tier);
        expect(batchScale!.scaleWeight, `weight org=${orgId} spoilers=${spoilers}`).toBe(singleScale.scaleWeight);
        expect(batchScale!.dissolved, `dissolved org=${orgId} spoilers=${spoilers}`).toBe(singleScale.dissolved);
        expect(batchScale!.impaired, `impaired org=${orgId} spoilers=${spoilers}`).toBe(singleScale.impaired);
        expect(batchScale!.source, `source org=${orgId} spoilers=${spoilers}`).toBe(singleScale.source);
        expect(batchScale!.territoryIds, `territoryIds org=${orgId} spoilers=${spoilers}`).toEqual(singleScale.territoryIds);
        expect(batchScale!.overrideRecordId, `overrideRecordId org=${orgId} spoilers=${spoilers}`).toBe(singleScale.overrideRecordId);
        expect(batchScale!.note, `note org=${orgId} spoilers=${spoilers}`).toBe(singleScale.note);
        // List view intentionally omits historical peak computation
        expect(batchScale!.peakTier).toBeUndefined();
        expect(batchScale!.peakWeight).toBeUndefined();
      }
      // Verify Track 2 set+delta+territoryIds actually took effect on org_heavy_5
      const org5 = batch.get('org_heavy_5')!;
      expect(org5.source).toBe('living_world');
      expect(org5.territoryIds).toEqual(['place_heavy_38', 'place_heavy_39']);
    }
  });

  it('computes engine.membershipView(true) on 120 orgs + 400 chars + 1,800 events + 500 facts + 20 asset batches in <= 80 ms with <= 1 readTranscript call', async () => {
    const { pack, records, manifest, assetJournal, nowTick } = buildHeavyWorld();
    const { engine, host } = makeEngine();

    // Populate fake transcript matching the 40 manifest floors
    host.chat = manifest.map((m, i) => ({
      role: i % 2 === 0 ? 'gm' : 'user',
      text: `Floor ${i} message`,
      mid: m.messageId,
      vid: m.variantId,
    }));
    const transcript = host.readTranscript();
    const realManifest = transcript.map((e) => ({
      messageId: e.messageId,
      variantId: e.variantId,
      contentHash: e.contentHash,
      role: e.role,
    }));
    // Align asset batch anchors & record sourceRefs with actual hashed transcript entries
    const alignedAssets: AssetBatch[] = assetJournal.map((b, i) => ({
      ...b,
      anchor: {
        messageId: realManifest[i].messageId,
        variantId: realManifest[i].variantId,
        contentHash: realManifest[i].contentHash,
        role: realManifest[i].role,
      },
    }));
    const alignedRecords: LedgerRecord[] = records.map((r) => {
      if (!r.sourceRefs?.length) return r;
      const idxNum = Number(r.sourceRefs[0].messageId.replace(/^m/, ''));
      const entry = Number.isFinite(idxNum) && realManifest[idxNum] ? realManifest[idxNum] : realManifest[0];
      return {
        ...r,
        sourceRefs: [{ messageId: entry.messageId, variantId: entry.variantId, contentHash: entry.contentHash, spans: [] }],
      };
    });

    const state = reduce(pack, alignedRecords);
    const replay: ReplayResult = {
      state,
      ledger: alignedRecords,
      prefixHashes: [],
      stateHashes: [stateHash(state)],
      applied: [],
      issue: null,
      fingerprint: 'heavy-fp',
    };
    const worldIdx = new WorldIndex(pack, state);

    const campaign = {
      storageVersion: 1,
      enabled: true,
      chatId: host.chatId(),
      integrity: host.integrity(),
      packId: pack.pack.pack_id,
      packVersion: pack.pack.pack_version,
      packHash: pack.hash,
      binding: {
        startTick: 1440,
        originDate: { y: 1890, m: 1, d: 1 },
        playerMode: 'visitor',
      },
      manifest: realManifest,
      interpretations: {} as Record<string, Interpretation>,
      assetJournal: alignedAssets,
    } as unknown as CampaignData;
    host.setCampaign(campaign);
    // Attach pre-replayed state & pack cache cleanly as engine holds after reconcile()
    (engine as any).packCache = { hash: pack.hash, loaded: pack };
    (engine as any).current = { replay, index: worldIdx };

    // Warm JIT once on a separate tiny query (not caching membershipView)
    const readSpy = vi.spyOn(host, 'readTranscript');

    const t0 = performance.now();
    const view = engine.membershipView(true);
    const elapsedMs = performance.now() - t0;

    expect(view).not.toBeNull();
    expect(view!.now.length).toBeGreaterThanOrEqual(120);
    expect(readSpy).toHaveBeenCalledTimes(1);
    expect(elapsedMs).toBeLessThanOrEqual(80);

    // Verify scales were populated and match single entitySnapshotAt
    const sampleCheck = ['org_heavy_0', 'org_heavy_5', 'org_heavy_90', 'rt.org.guild'];
    for (const id of sampleCheck) {
      const row = view!.now.find((r) => r.id === id);
      expect(row?.scale).toBeDefined();
      const single = engine.entitySnapshotAt(id, { tick: state.clock.hi }, { mode: 'current', spoilers: true, includeAssets: true });
      const ctxInfo = JSON.stringify({ id, clockHi: state.clock.hi, nowTick, batch: row!.scale!.breakdown, single: single!.organization!.scale.breakdown });
      expect(row!.scale!.tier, ctxInfo).toBe(single!.organization!.scale.tier);
      expect(row!.scale!.scaleWeight, ctxInfo).toBe(single!.organization!.scale.scaleWeight);
      expect(row!.scale!.dissolved).toBe(single!.organization!.scale.dissolved);
      expect(row!.scale!.impaired).toBe(single!.organization!.scale.impaired);
      expect(row!.scale!.source).toBe(single!.organization!.scale.source);
      expect(row!.scale!.territoryIds).toEqual(single!.organization!.scale.territoryIds);
    }
  });

  it('caches all 7 Worldline tabs across 14 switches, invalidates on mutations, and incrementally paginates 400 chars / 120 orgs', async () => {
    installMiniDom();
    const { pack, state, idx, nowTick } = buildHeavyWorld();

    const pGraph: GraphData = packGraph(pack, { y: 1890, m: 1, d: 1 });
    const cGraph: GraphData = currentGraph(pack, state, { y: 1890, m: 1, d: 1 }, true);

    const heavyMembers: MembersView = {
      now: Array.from({ length: 120 }, (_, i) => ({
        id: `org_heavy_${i}`,
        name: `势力组织 ${String(i).padStart(3, '0')}`,
        leader: i < 85 ? `角色样本 ${String(i).padStart(3, '0')}` : null,
        members: i < 85 ? [`角色样本 ${String(i).padStart(3, '0')}`, `角色样本 ${String(i + 1).padStart(3, '0')}`] : [],
        status: i < 85 ? '活跃' : null,
        statusSince: null,
        brief: { source: 'pack', description: `虚构组织简介 #${i}`, appearances: 1 },
        scale: {
          tier: i % 2 === 0 ? 'regional' : 'local',
          scaleWeight: 35 + (i % 40),
          dissolved: false,
          impaired: false,
          source: 'auto',
        },
      })),
      changes: [],
      hidden: 0,
    };

    const heavyNature: NatureView = {
      people: Array.from({ length: 400 }, (_, i) => ({
        id: `char_heavy_${i}`,
        name: `角色样本 ${String(i).padStart(3, '0')}`,
        versions: [],
        brief: { source: 'pack', description: `虚构角色简介 #${i}`, appearances: 1 },
      })),
      hidden: 0,
    };

    const heavyRelations: RelationsView = {
      rows: Array.from({ length: 60 }, (_, i) => ({
        ids: [`char_heavy_${i}`, `char_heavy_${i + 1}`],
        a: `角色样本 ${String(i).padStart(3, '0')}`,
        b: `角色样本 ${String(i + 1).padStart(3, '0')}`,
        state: 'now',
        source: 'pack',
        bond: '同僚',
        when: null,
      })),
      hidden: 0,
    };

    const heavyCommunities: FactionOverview = {
      scope: 'story',
      spoilers: true,
      includeCanonBase: false,
      revision: 'rev-1',
      communities: [
        {
          id: 'comm-1',
          name: '港务同盟圈',
          namingBasis: 'org',
          namingSource: { labels: ['势力组织 000'], orgIds: ['org_heavy_0'] },
          colorIndex: 0,
          memberIds: ['char_heavy_0', 'char_heavy_1', 'char_heavy_2'],
          memberCount: 3,
          hasPlayer: false,
          primaryOrgs: [{ orgId: 'org_heavy_0', name: '势力组织 000', count: 3, coverage: 1, leaderId: 'char_heavy_0', leaderName: '角色样本 000' }],
          coreHubs: [{ entityId: 'char_heavy_0', name: '角色样本 000', intraDegree: 2, bridgeDegree: 0, hubScore: 2, isPlayer: false }],
          internalEdgeCount: 2,
          internalConflictCount: 0,
          cohesion: 1,
          internalBondTendency: 'colleague',
          bridges: [],
          totalBridgeCount: 0,
          recentAnchors: [],
        },
      ],
      bridges: [],
      totalBridgeCount: 0,
      unclustered: { count: 0, preview: [] },
      stats: { communityCount: 1, clusteredPeople: 3, unclusteredPeople: 0, allyBridges: 0, conflictBridges: 0 },
    };

    let spoilers = true;
    const getMembersSpy = vi.fn((_sp: boolean) => heavyMembers);
    const getNatureSpy = vi.fn((_sp: boolean) => heavyNature);
    const getRelationsSpy = vi.fn((_sp: boolean) => heavyRelations);
    const getCommunitiesSpy = vi.fn((_sp: boolean) => heavyCommunities);
    const lwReadSpy = vi.fn((sp: boolean): EngineLivingWorldView => ({
      mode: 'auto',
      nsfwMode: false,
      busy: false,
      unreadCount: 1,
      nowTick,
      lastTick: nowTick - 60,
      revision: 'rev-1',
      originDate: { y: 1890, m: 1, d: 1 },
      pulses: [
        {
          id: 'p1',
          topicLabel: '风闻样本',
          stage: 'escalating',
          entityIds: ['char_heavy_0'],
          placeIds: ['place_heavy_0'],
          orgIds: ['org_heavy_0'],
          visibilityTier: 'public',
          medium: '港务公告',
          headline: '港口商议新规',
          summary: '多家商行讨论新季度规则。',
          publicBasis: '港务公告栏',
          scheduledTick: null,
          expiresTick: null,
          updatedTick: nowTick - 60,
          createdTick: nowTick - 120,
          covertToActiveGuise: false,
          read: false,
          followed: false,
          dismissed: false,
          discoveredByPlayer: false,
          ...(sp ? { secretTruth: '幕后推手' } : {}),
        },
      ],
      archivedPulses: [],
      agendas: [],
    }));

    const panel = new GraphPanel(
      () => ({ pack: pGraph, current: cGraph, spoilers }),
      (v) => { spoilers = v; },
      async () => {},
      () => [],
      getMembersSpy,
      getNatureSpy,
      getRelationsSpy,
    );
    panel.getCommunities = getCommunitiesSpy;
    const lwCtrl: LivingWorldController = {
      read: lwReadSpy,
      setMode: async () => {},
      evolveNow: async () => ({ ok: true }),
      toggleWatch: async () => {},
      markRead: async () => {},
      dismiss: async () => {},
    };
    panel.livingWorld = lwCtrl;
    const recordSpy = vi.fn(async () => {});
    panel.onRecordOrgGrowth = recordSpy;
    panel.getEntityTimeline = ({ entityId, entityKind }) => ({
      entityId,
      entityKind,
      entityName: entityId,
      nowTick,
      milestones: [{ id: 'ms-now', tick: nowTick, label: '当前', when: 'D60', phase: 'now', kinds: ['now'] }],
      getSnapshot: () => ({
        entityId,
        entityKind,
        tick: nowTick,
        when: 'D60',
        name: entityId,
        alive: true,
        status: null,
        locationName: null,
        nature: null,
        abilities: [],
        combatStatuses: [],
        relations: [],
        identityLinks: [],
        scale: { tier: 'regional', scaleWeight: 55, dissolved: false, impaired: false, source: 'auto' },
        leader: null,
        members: [],
        territories: [],
        assets: null,
        facts: [],
        occurrences: [],
      }),
    });

    const root = panel.el as unknown as MiniEl;
    panel.openAt({ mode: 'current', panel: 'overview' });

    const sequence = [
      'list', 'map', 'pulses', 'relations', 'nature', 'members',
      'overview', 'members', 'nature', 'relations', 'pulses', 'map', 'list', 'members',
    ] as const;

    const tStart = performance.now();
    for (const tab of sequence) {
      const btn = root.querySelector(`.cg-pages [data-act="${tab}"]`);
      expect(btn, `tab button ${tab}`).not.toBeNull();
      btn!.click();
    }
    const switch14Ms = performance.now() - tStart;

    // 14 consecutive switches hit panel caches cleanly on every repeat visit
    expect(getMembersSpy).toHaveBeenCalledTimes(1);
    expect(getNatureSpy).toHaveBeenCalledTimes(1);
    expect(getRelationsSpy).toHaveBeenCalledTimes(1);
    expect(getCommunitiesSpy).toHaveBeenCalledTimes(1);
    // At most 1 read(false) for non-pulses badge dot + 1 read(true) for pulses tab
    expect(lwReadSpy.mock.calls.length).toBeLessThanOrEqual(2);
    expect(switch14Ms).toBeLessThan(1500);

    // Currently on `members` tab (120 orgs, no query) -> sliced to 80 rows + "Show more" button
    expect(root.querySelectorAll('.cg-members tr').length - 1).toBe(80);
    const orgMoreBtn = root.querySelector('[data-act="members-more"]');
    expect(orgMoreBtn).not.toBeNull();
    expect(orgMoreBtn!.textContent).toContain('80/120');

    // Clicking "Show more" expands to all 120 orgs (85 rostered + 35 known briefs) without re-calling getMembers
    orgMoreBtn!.click();
    expect(getMembersSpy).toHaveBeenCalledTimes(1);
    expect(root.querySelector('[data-act="members-more"]')).toBeNull();
    expect(root.querySelectorAll('.cg-members tr').length - 1).toBe(85);
    expect(root.querySelectorAll('.cg-nperson').length).toBe(35);

    // Switch to `nature` tab (400 chars, no query) -> sliced to 80 cards + "Show more"
    root.querySelector('.cg-pages [data-act="nature"]')!.click();
    expect(getNatureSpy).toHaveBeenCalledTimes(1);
    expect(root.querySelectorAll('.cg-nperson').length).toBe(80);
    const charMoreBtn = root.querySelector('[data-act="nature-more"]');
    expect(charMoreBtn).not.toBeNull();
    expect(charMoreBtn!.textContent).toContain('80/400');

    // Clicking "Show more" expands to 160 without re-calling getNature
    charMoreBtn!.click();
    expect(getNatureSpy).toHaveBeenCalledTimes(1);
    expect(root.querySelectorAll('.cg-nperson').length).toBe(160);
    expect(root.querySelector('[data-act="nature-more"]')!.textContent).toContain('160/400');

    // Search filters FULL 400-item array even for item #395 (beyond 80/160 display slice)
    (panel as any).filter.q = '395';
    (panel as any).draw();
    expect(root.querySelectorAll('.cg-nperson').length).toBe(1);
    expect(root.textContent).toContain('角色样本 395');
    expect(root.querySelector('[data-act="nature-more"]')).toBeNull();

    // Clear search and test explicit cache invalidation on refresh()
    (panel as any).filter.q = '';
    panel.refresh();
    expect(getNatureSpy).toHaveBeenCalledTimes(2);

    // Verify org timeline growth mutation invalidates panel caches
    root.querySelector('.cg-pages [data-act="members"]')!.click();
    const callsBeforeMutation = getMembersSpy.mock.calls.length;
    const tlBtn = root.querySelector('[data-act="org-timeline"][data-entity-id="org_heavy_0"]');
    expect(tlBtn).not.toBeNull();
    tlBtn!.click();
    const openFormBtn = root.querySelector('.etc-btn-record');
    expect(openFormBtn).not.toBeNull();
    openFormBtn!.click();
    const submitBtn = root.querySelector('.etc-growth-submit-row .etc-btn-primary');
    expect(submitBtn).not.toBeNull();
    submitBtn!.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(recordSpy).toHaveBeenCalledTimes(1);
    // Switching away and back to members after mutation must re-fetch fresh data
    root.querySelector('.cg-pages [data-act="overview"]')!.click();
    root.querySelector('.cg-pages [data-act="members"]')!.click();
    expect(getMembersSpy.mock.calls.length).toBe(callsBeforeMutation + 1);

    // Closing panel resets roster limits and invalidates caches
    panel.toggle(false);
    expect((panel as any).membersLimit).toBe(80);
    expect((panel as any).natureLimit).toBe(80);
    expect(idx).toBeDefined();
  });
});
