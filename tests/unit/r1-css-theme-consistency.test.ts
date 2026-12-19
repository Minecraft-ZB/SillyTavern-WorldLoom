import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { transform } from 'esbuild';
import { describe, expect, it } from 'vitest';
import { ROOT } from './helpers';

const STYLE_PATH = join(ROOT, 'style.css');

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function checkBalancedBraces(css: string): { depth: number; minDepth: number } {
  const clean = stripCssComments(css);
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

describe('R1 CSS Theme Consistency, Close-Button Unification & Narrow-Screen Contracts', () => {
  const css = readFileSync(STYLE_PATH, 'utf8');
  const lines = css.split(/\r?\n/);
  const m18StartIdx = lines.findIndex((l) => l.includes('M18 Living World'));
  const m22StartIdx = lines.findIndex((l) => l.includes('M22 Task Pre-Prompt'));
  const preM18 = m18StartIdx > 0 ? lines.slice(0, m18StartIdx).join('\n') : '';
  const m18ToEof = m18StartIdx >= 0 ? lines.slice(m18StartIdx).join('\n') : '';
  const m22Section = m22StartIdx >= 0 ? lines.slice(m22StartIdx).join('\n') : '';

  it('registers dialog.ce-confirm-dialog, #ce-atlas-resume & secondary dialogs in root palette, focus-visible & touch-action inside lines 1..20', () => {
    const topBlock = lines.slice(0, 20).join('\n');

    const whereMatch = topBlock.match(/:where\(([^)]*(?:\([^)]*\)[^)]*)*)\)\s*\{/);
    expect(whereMatch, 'missing top :where(...) palette block').not.toBeNull();
    const whereSel = whereMatch![1];
    expect(whereSel).toContain('dialog.ce-confirm-dialog');
    expect(whereSel).toContain('#ce-atlas-resume');
    expect(whereSel).toMatch(/#ce-vector-recall,\s*#ce-task-preset$/);

    const focusMatch = topBlock.match(
      /:is\(([^)]*(?:\([^)]*\)[^)]*)*)\)\s*:is\(button,summary,select,input,textarea,\[tabindex\]\):focus-visible\s*\{/,
    );
    expect(focusMatch, 'missing top :focus-visible block').not.toBeNull();
    const focusSel = focusMatch![1];
    for (const req of [
      'dialog.ce-confirm-dialog',
      '#ce-atlas-resume',
      '#ce-guide',
      '#ce-bridge',
      '#ce-lore-manager',
      '#ce-checkup',
      '.ci-big',
    ]) {
      expect(focusSel, `missing ${req} in :focus-visible`).toContain(req);
    }
    expect(focusSel).toMatch(/#ce-vector-recall,\s*#ce-task-preset$/);

    const touchMatch = topBlock.match(
      /:is\(([^)]*(?:\([^)]*\)[^)]*)*)\)\s*:is\(button,summary,select\)\s*\{[^}]*touch-action\s*:\s*manipulation/,
    );
    expect(touchMatch, 'missing top touch-action block').not.toBeNull();
    const touchSel = touchMatch![1];
    for (const req of [
      'dialog.ce-confirm-dialog',
      '#ce-atlas-resume',
      '#ce-guide',
      '#ce-bridge',
      '#ce-lore-manager',
      '#ce-checkup',
      '.ci-big',
    ]) {
      expect(touchSel, `missing ${req} in touch-action`).toContain(req);
    }
    expect(touchSel).toMatch(/#ce-vector-recall,\s*#ce-task-preset$/);

    expect(topBlock).toContain('--ce-scheme:dark');
    expect(topBlock).toContain('color-scheme:var(--ce-scheme, dark)');
    expect(stripCssComments(css)).not.toMatch(/color-scheme\s*:\s*dark\b/i);
  });

  it('defines automatic Light Theme palette after line 20 and before M18 with --ce-scheme:light and aligned faction tokens', () => {
    expect(m18StartIdx).toBeGreaterThan(1995);

    const top20 = lines.slice(0, 20).join('\n');
    expect(top20).not.toContain('data-ce-theme="light"');

    expect(preM18).toContain(':root[data-ce-theme="light"]');
    expect(preM18).toContain(':root[data-theme="light"]');
    expect(preM18).toMatch(/@media\s*\(\s*prefers-color-scheme\s*:\s*light\s*\)/);
    expect(preM18).toContain(':root:not([data-ce-theme="dark"])');
    expect(preM18).toMatch(/--ce-scheme\s*:\s*light/);
    expect(preM18).toMatch(/color-scheme\s*:\s*light/);

    for (const token of [
      '--ce-bg:#f4f6fa',
      '--ce-panel:#ffffff',
      '--ce-card:#f7f9fc',
      '--ce-raised:#ebeef5',
      '--ce-line:#d3dae6',
      '--ce-border:#b6c0d4',
      '--ce-ink:#181c26',
      '--ce-muted:#4d566b',
      '--ce-accent:#4f46e5',
      '--ce-on:#ffffff',
      '--ce-selected:#e7e8fe',
      '--ce-control:#ffffff',
      '--ce-good:#0f766e',
      '--ce-ok:#e0f4f0',
      '--ce-bad:#b91c1c',
      '--ce-error:#fde8e8',
      '--ce-caution:#a16207',
    ]) {
      expect(preM18, `missing Light Theme token ${token}`).toContain(token);
    }

    expect(preM18).toContain(':root[data-ce-theme="light"] .canon-graph-panel .cg-factions-wrap');
    expect(preM18).toContain(':root[data-theme="light"] .canon-graph-panel .cg-factions-wrap');
  });

  it('eliminates dark-only regressions on #ce-overview clock, #ce-lore-manager pills/danger bar, #canon-inspector NSFW & #canon-graph-panel now/hover while preserving M15 wire hexes', () => {
    const clean = stripCssComments(css);

    // #ce-overview clock hero & hold pills
    expect(clean).not.toContain('#2b2b46');
    expect(clean).not.toContain('#cecbff');
    expect(clean).not.toContain('#353459');
    expect(clean).not.toContain('#3b3020');
    expect(clean).toMatch(
      /#ce-overview\s+\.co-clock\{[^}]*color-mix\(in srgb,\s*var\(--ce-accent\)\s+14%,\s*var\(--ce-card\)\)/,
    );
    expect(clean).toMatch(/#ce-overview\s+\.co-clock\s+span\{[^}]*color:\s*var\(--ce-accent\)/);

    // #ce-lore-manager pills & danger bar
    for (const forbidden of [
      '#173525',
      '#23284a',
      '#402424',
      '#19353c',
      '#183329',
      '#342c54',
      '#2b2c35',
      '#8ee4b5',
      '#ffb4ab',
      '#261a16',
      '#5c3728',
      '#ffd4b8',
      '#e5b99d',
    ]) {
      expect(clean, `dark-only lore-manager literal ${forbidden} regressed`).not.toContain(forbidden);
    }

    // #canon-inspector NSFW button & danger hover
    expect(clean).not.toContain('#d9534f');
    expect(clean).not.toContain('rgba(220,80,70');
    expect(clean).not.toContain('#f88');
    expect(clean).toMatch(/\.ci-nsfw\.ci-nsfw-on\s*\{[^}]*var\(--ce-error\)/);
    expect(clean).toMatch(/\.ci-btn-danger:hover\s*\{[^}]*var\(--ce-bad\)/);

    // #canon-graph-panel now button & legacy hover/tabs
    expect(clean).not.toContain('#2a4052');
    expect(clean).not.toContain('#4c3827');
    expect(clean).not.toContain('#163331');
    expect(clean).not.toContain('#336359');
    expect(clean).toMatch(/\.canon-graph-panel\s+\[data-act=now\]\s*\{[^}]*background:\s*var\(--ce-ok\)/);

    // Preserved M15 dual dark/light wire hexes
    for (const m15Hex of ['#e5a94c', '#b87414', '#d473b8', '#a13a86']) {
      expect(clean).toContain(m15Hex);
    }
  });

  it('unifies header close buttons, removes #ce-atlas 32x34px shrink, extends disabled primary CTAs & fixes narrow-screen layouts', () => {
    const clean = stripCssComments(css);

    // Unified close selectors
    for (const sel of [
      '#ce-hub > header [data-act=close]',
      '#ce-lore-manager header [data-lm=close]',
      '#ce-checkup header [data-ck=close]',
      '#ce-bridge > header [data-do=close]',
      '#ce-prompts header [data-cmd=close]',
      '#ce-recall header [data-rc=close]',
      '#canon-graph-panel .cg-head [data-act=close]',
      '#canon-inspector .ci-head [data-act=close]',
      '.canon-inspector .ci-headbar [data-act=close]',
      '.canon-report-head [data-act=close]',
    ]) {
      expect(clean, `missing unified close selector ${sel}`).toContain(sel);
    }

    // Old #ce-atlas <=450px 32x34px close shrink must be gone
    expect(clean).not.toMatch(/#ce-atlas[^}]*button\[data-do="close"\]\s*\{[^}]*min-width:\s*32px/);

    // Extended disabled primary CTA selectors
    for (const cta of [
      '#ce-task-preset .tp-primary',
      '#ce-recall .ce-lookup',
      '#ce-guide .cg-primary',
      '#ce-workshop .go',
      '#ce-monitor .primary',
      'dialog.ce-confirm-dialog .ce-confirm-ok',
    ]) {
      expect(clean, `missing disabled primary CTA ${cta}`).toContain(cta);
    }

    // Narrow-screen fixes
    expect(clean).toMatch(/@media\s*\(max-width:\s*680px\),\s*\(max-height:\s*640px\)/);
    expect(clean).toMatch(/dialog#ce-lore-manager\[open\]\s*\{[^}]*overflow-y:\s*auto/);
    expect(clean).toMatch(/dialog#ce-lore-manager\s+\.ce-lm-list\s*\{[^}]*min-height:\s*220px/);
    expect(clean).toMatch(/#ce-bridge\s+\.ce-empty-state\s*\{[^}]*height:\s*auto[^}]*overflow:\s*visible/);
    expect(clean).not.toMatch(/#ce-bridge\s+\[role=status\]\s*\{[^}]*max-height:\s*10dvh/);
    expect(clean).toMatch(/\.canon-cp-actions\s*\{[^}]*flex-wrap:\s*wrap/);
    expect(clean).toMatch(/#ce-guide\s+\.cg-controls\{[^}]*flex-wrap:\s*wrap/);
    expect(clean).toMatch(/@media\s*\(max-width:\s*360px\)[\s\S]*#ce-hub\s+\.ch-main[\s\S]*minmax\(0,\s*1fr\)/);
    expect(clean).toMatch(/@media\s*\(max-width:\s*480px\)[\s\S]*#ce-recall\s+\.ce-row/);
    expect(clean).toMatch(/@media\s*\(max-width:\s*420px\)[\s\S]*#ce-prompts\s+\.cp-applied/);
    expect(clean).toMatch(/@media\s*\(max-width:\s*420px\)[\s\S]*#ce-studio\s*>\s*header/);
    expect(clean).toMatch(/#ce-binding\s+:is\(select,\s*input,\s*textarea\)\s*\{[^}]*color-scheme:\s*var\(--ce-scheme,\s*dark\)/);
  });

  it('keeps M18..EOF zero-hex, M22..EOF zero-rgb, balanced braces, and clean esbuild CSS parsing', async () => {
    const m18Hex = stripCssComments(m18ToEof).match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
    expect(m18Hex, `hardcoded #hex in M18..EOF: ${m18Hex.join(', ')}`).toEqual([]);

    const m22Rgb = stripCssComments(m22Section).match(/\brgba?\s*\(/gi) ?? [];
    expect(m22Rgb, `rgb/rgba in M22..EOF: ${m22Rgb.join(', ')}`).toEqual([]);

    const braces = checkBalancedBraces(css);
    expect(braces.minDepth).toBeGreaterThanOrEqual(0);
    expect(braces.depth).toBe(0);

    const res = await transform(css, { loader: 'css' });
    expect(res.warnings, `esbuild warnings in style.css: ${JSON.stringify(res.warnings)}`).toEqual([]);
    expect(res.code.length).toBeGreaterThan(0);
  });
});
