import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { transform } from 'esbuild';
import { describe, expect, it } from 'vitest';
import { workshopStyle } from '../../src/hosts/sillytavern/workshop-style';
import { assetStyle } from '../../src/hosts/sillytavern/asset-style';
import { style as monitorStyle } from '../../src/hosts/sillytavern/monitor-style';
import { ROOT } from './helpers';

const HOST_DIR = join(ROOT, 'src', 'hosts', 'sillytavern');

function readHostFile(name: string): string {
  return readFileSync(join(HOST_DIR, name), 'utf8');
}

function extractTemplateCss(source: string, anchor: string): string {
  const idx = source.indexOf(anchor);
  if (idx < 0) throw new Error(`Anchor not found: ${anchor}`);
  const start = source.indexOf('`', idx);
  if (start < 0) throw new Error(`Opening backtick not found after: ${anchor}`);
  const end = source.indexOf('`', start + 1);
  if (end < 0) throw new Error(`Closing backtick not found after: ${anchor}`);
  return source.slice(start + 1, end);
}

function checkBalancedBraces(css: string): { depth: number; minDepth: number } {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let depth = 0;
  let minDepth = 0;
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quote) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth < minDepth) minDepth = depth;
    }
  }
  return { depth, minDepth };
}

describe('R1 Wave 2: TS embedded styles Light+Dark & mobile consistency', () => {
  const feedbackCss = extractTemplateCss(readHostFile('ui-feedback.ts'), 'const FEEDBACK_CSS =');
  const bridgeExtraCss = extractTemplateCss(readHostFile('card-ui.ts'), "st.id='ce-bridge-extra-style'");
  const loreExtraCss = extractTemplateCss(readHostFile('lore-manager.ts'), "st.id = 'ce-lm-extra-style'");
  const checkupExtraCss = extractTemplateCss(readHostFile('checkup-ui.ts'), "st.id = 'ce-ck-extra-style'");

  const styleEntries: Array<{ name: string; css: string }> = [
    { name: 'ui-feedback.ts (FEEDBACK_CSS)', css: feedbackCss },
    { name: 'workshop-style.ts', css: workshopStyle },
    { name: 'asset-style.ts', css: assetStyle },
    { name: 'monitor-style.ts', css: monitorStyle },
    { name: 'card-ui.ts (ensureBridgeExtraStyle)', css: bridgeExtraCss },
    { name: 'lore-manager.ts (ensureLoreManagerStyle)', css: loreExtraCss },
    { name: 'checkup-ui.ts (ensureCheckupStyle)', css: checkupExtraCss },
  ];

  it('has ZERO hardcoded #hex colors, rgb()/rgba(), color-scheme:dark locks, or filter:brightness() across all 7 TS styles', () => {
    // Match hex color literals in declaration values (not CSS ID selectors like #ce-workshop).
    const hexColorValueRe = /(?:[:\s,(])#[0-9a-fA-F]{3,8}(?=[;,\s)!}])/g;
    const rgbFnRe = /\brgba?\s*\(/gi;
    const darkSchemeLockRe = /\bcolor-scheme\s*:\s*dark\b/gi;
    const brightnessFilterRe = /\bbrightness\s*\(/gi;

    for (const { name, css } of styleEntries) {
      expect(css.length, `${name} should be non-empty`).toBeGreaterThan(100);
      expect(css.match(hexColorValueRe) ?? [], `${name} contains hardcoded #hex colors`).toEqual([]);
      expect(css.match(rgbFnRe) ?? [], `${name} contains hardcoded rgb()/rgba()`).toEqual([]);
      expect(css.match(darkSchemeLockRe) ?? [], `${name} locks color-scheme:dark`).toEqual([]);
      expect(css.match(brightnessFilterRe) ?? [], `${name} uses filter:brightness()`).toEqual([]);
    }
  });

  it('parses cleanly with esbuild CSS parser and has balanced braces across all 7 TS styles', async () => {
    for (const { name, css } of styleEntries) {
      const { depth, minDepth } = checkBalancedBraces(css);
      expect(depth, `${name} unbalanced braces (final depth ${depth})`).toBe(0);
      expect(minDepth, `${name} closing brace before opening`).toBe(0);

      const res = await transform(css, { loader: 'css', minify: false });
      expect(res.warnings, `${name} esbuild CSS warnings`).toEqual([]);
      expect(res.code.length, `${name} esbuild output empty`).toBeGreaterThan(50);
    }
  });

  it('ui-feedback.ts uses --ce-* + color-mix and prevents .ce-empty-state vertical clipping', () => {
    expect(feedbackCss).toContain('color-mix(in srgb,');
    expect(feedbackCss).toMatch(/\.ce-empty-state\s*\{[^}]*height:\s*auto/);
    expect(feedbackCss).toMatch(/\.ce-empty-state\s*\{[^}]*overflow:\s*visible/);
    expect(feedbackCss).toMatch(/\.ce-err-raw\s*>\s*pre\s*\{[^}]*color:\s*var\(--ce-ink\)/);
  });

  it('workshop-style.ts adapts color-scheme, uses semantic hover, and lays out .top-nav in a 3-col grid at <=480px', () => {
    expect(workshopStyle).toContain('color-scheme:var(--ce-scheme, dark)');
    expect(workshopStyle).toContain('background:var(--ce-selected);border-color:var(--ce-accent)');
    expect(workshopStyle).toMatch(/button\.go:hover:not\(:disabled\)\{[^}]*opacity:\.92/);
    expect(workshopStyle).toMatch(/@media\(max-width:480px\)\s*\{[^}]*#ce-workshop \.top-nav\{[^}]*grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  });

  it('asset-style.ts uses semantic caution tokens via color-mix and preserves existing asset UI hooks', () => {
    expect(assetStyle).toContain('color-mix(in srgb,var(--ce-caution)');
    expect(assetStyle).toContain('color:var(--ce-caution)');
    expect(assetStyle).toContain('#ce-workshop .as-initvar-bridge p{margin:0;color:var(--ce-ink)}');
  });

  it('monitor-style.ts adapts color-scheme, uses semantic hover, and unifies .close to 40x40 desktop / 44x44 mobile', () => {
    expect(monitorStyle).toContain('color-scheme:var(--ce-scheme, dark)');
    expect(monitorStyle).toContain('border-color:var(--ce-accent);background:var(--ce-selected)');
    expect(monitorStyle).toMatch(/button\.primary:hover:not\(:disabled\)\{[^}]*opacity:\.92/);
    expect(monitorStyle).toMatch(
      /#ce-monitor \.close\{[^}]*width:40px;height:40px;[^}]*background:transparent;border:1px solid var\(--ce-line\)/,
    );
    expect(monitorStyle).toMatch(
      /#ce-monitor button\.close:hover:not\(:disabled\)\{[^}]*background:var\(--ce-raised\);border-color:var\(--ce-accent\)/,
    );
    expect(monitorStyle).toMatch(
      /@media\(max-width:650px\),\(max-height:520px\)\{[\s\S]*#ce-monitor \.close\{width:44px;height:44px/,
    );
  });

  it('card-ui.ts extra style protects .ce-empty-state[role="status"] from clipping and uses --ce-* + color-mix', () => {
    expect(bridgeExtraCss).toContain('color-mix(in srgb,');
    expect(bridgeExtraCss).toContain('#ce-bridge .ce-empty-state[role="status"]');
    expect(bridgeExtraCss).toContain('max-height:none');
    expect(bridgeExtraCss).toContain('overflow:visible');
  });

  it('lore-manager.ts extra style enforces 16px/44px mobile inputs and 40px/44px preset tap targets', () => {
    expect(loreExtraCss).toContain('color-mix(in srgb,');
    expect(loreExtraCss).toContain('#ce-lore-manager .ce-lm-presets button{min-height:40px}');
    expect(loreExtraCss).toMatch(
      /@media\(pointer:coarse\)\{[\s\S]*#ce-lore-manager \.ce-lm-presets button\{min-height:44px\}/,
    );
    expect(loreExtraCss).toMatch(
      /#ce-lore-manager \.ce-lm-filters select,#ce-lore-manager \.ce-lm-filters input\{[^}]*min-height:44px[^}]*font-size:16px/,
    );
  });

  it('checkup-ui.ts extra style stays token-only and does not override header close-button unification', () => {
    expect(checkupExtraCss).toContain('color-mix(in srgb,');
    expect(checkupExtraCss).not.toContain('[data-ck=close]');
    expect(checkupExtraCss).not.toContain('[data-ck="close"]');
  });
});
