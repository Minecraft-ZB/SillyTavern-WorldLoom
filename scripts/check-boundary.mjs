// Keeps the engine apart from its hosts: src/core imports nothing outside src/core (and the schemas) and uses no host globals
// (SillyTavern, its scripts, jQuery, toastr); a host (src/hosts/*) and the site's demo use the core only through
// src/core/index.ts. Also enforces the Shift Left browser-storage allowlist (no unapproved localStorage/sessionStorage/indexedDB).
// Run by npm run build and npm test.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.cwd();
const rel = (p) => relative(root, p).split(sep).join('/');
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.ts$/.test(f) && !/\.d\.ts$/.test(f) ? [p] : []; });
// import/export statements (static, re-exports, side-effect imports) and import('...') in types or code
const specs = (src) => [
  ...[...src.matchAll(/^\s*(?:import|export)\b[^;'"`]*?\bfrom\s*['"]([^'"]+)['"]/gm)].map((m) => m[1]),
  ...[...src.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm)].map((m) => m[1]),
  ...[...src.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]),
];
const code = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

/**
 * Shift Left browser-storage allowlist (M28.13h).
 * Business/user state MUST live in account server `user/files/` (`src/hosts/sillytavern/user-file-store.ts`),
 * chat `Interpretation` / `CampaignData`, or `extension_settings` — never in new ad-hoc browser storage.
 */
export const BROWSER_STORAGE_ALLOWLIST = {
  // Pure local UI layout & display preferences
  'src/core/ui/overview.ts': 'pure local UI layout preference',
  'src/core/ui/worldline-split.ts': 'pure local UI split-pane preference',
  'src/hosts/sillytavern/overview-position.ts': 'pure local floating HUD position preference',
  'src/hosts/sillytavern/panel-preferences.ts': 'pure local panel UI preferences',
  'src/hosts/sillytavern/world-aligner-nle.ts': 'pure local NLE aligner zoom/layout preference',

  // Cross-tab write lock / sync markers / PostgreSQL mirror
  'src/hosts/browser/lock.ts': 'cross-tab writer lease lock',
  'src/hosts/sillytavern/atlas-sync.ts': 'cross-tab atlas sync marker',
  'src/hosts/sillytavern/sync-store.ts': 'PostgreSQL sync mirror cache',

  // Server-First read-through caches, legacy one-time migration & read-only fallback
  'src/hosts/sillytavern/mother-pack-store.ts': 'Server-First mother pack IDB read-through cache & legacy migration',
  'src/hosts/sillytavern/vector-store.ts': 'Server-First semantic vector IDB acceleration cache',
  'src/hosts/sillytavern/vector-config.ts': 'legacy browser direct-mode embedding API key & migration reader',
  'src/hosts/sillytavern/mind-plan-cache.ts': 'legacy single-turn mind-plan read-only compatibility fallback',
  'src/hosts/sillytavern/monitor-ui.ts': 'Server-First monitor history local cache & legacy migration',
  'src/hosts/sillytavern/workshop-history.ts': 'Server-First workshop threads local cache & legacy migration',
  'src/hosts/sillytavern/workshop-session.ts': 'Server-First workshop undo snapshot local cache & legacy migration',
  'src/hosts/sillytavern/workshop-model.ts': 'local workshop model connection choice preference',
  'src/hosts/sillytavern/world-files.ts': 'Server-First world studio draft cache, legacy migration & timeIndex mirror',

  // Standalone browser-only demo host (non-SillyTavern)
  'src/hosts/web/app.ts': 'standalone browser demo host',
  'src/hosts/web/store.ts': 'standalone browser demo host store',
};

const STORAGE_CODE_PATTERNS = [
  {
    name: 'member/index access via global',
    re: /\b(?:globalThis|window|self)\s*\??\.\s*(?:localStorage|sessionStorage|indexedDB)\s*(?:\?\.|\.|\[)/,
  },
  {
    name: 'direct property/index access',
    re: /\b(?:localStorage|sessionStorage|indexedDB)\s*(?:\?\.|\.|\[)/,
  },
  {
    name: 'typed cast property access',
    re: /\bas\s+[^)\n;]*\)\s*\??\.\s*(?:localStorage|sessionStorage|indexedDB)\b/,
  },
  {
    name: 'assignment/argument/return alias',
    re: /(?:=|\(|return\s+)\s*(?:(?:globalThis|window|self)\s*\??\.\s*)?\b(?:localStorage|sessionStorage|indexedDB)\b/,
  },
  {
    name: 'typeof existence probe',
    re: /\btypeof\s+(?:localStorage|sessionStorage|indexedDB)\b/,
  },
];

const EXACT_STORAGE_STRING_RE = /^['"`](localStorage|sessionStorage|indexedDB)['"`]$/;
const PRECEDING_GLOBAL_BRACKET_RE = /\b(?:globalThis|window|self)\s*\[\s*$/;
const FOLLOWING_CLOSE_BRACKET_RE = /^\s*\]/;
const FOLLOWING_IN_GLOBAL_RE = /^\s+in\s+(?:globalThis|window|self)\b/;

/**
 * Tokenize TypeScript/JavaScript source into `code` and `string` segments while stripping comments
 * and preserving `${...}` template expressions as `code`. Prevents false positives from comments
 * and UI copy strings that mention "localStorage" / "indexedDB" in prose.
 */
function tokenizeWithoutComments(src) {
  const tokens = [];
  let buf = '';
  const flushCode = () => {
    if (buf) {
      tokens.push({ kind: 'code', text: buf });
      buf = '';
    }
  };

  const n = src.length;
  let i = 0;
  const templateBraceStack = [];

  while (i < n) {
    const ch = src[i];
    const next = i + 1 < n ? src[i + 1] : '';

    // Single-line comment
    if (ch === '/' && next === '/') {
      i += 2;
      while (i < n && src[i] !== '\n') i++;
      buf += ' ';
      continue;
    }

    // Block comment
    if (ch === '/' && next === '*') {
      i += 2;
      while (i + 1 < n && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i = Math.min(n, i + 2);
      buf += ' ';
      continue;
    }

    // Single or double quoted string
    if (ch === '\'' || ch === '"') {
      flushCode();
      const quote = ch;
      let s = quote;
      i++;
      while (i < n) {
        const c = src[i];
        s += c;
        if (c === '\\' && i + 1 < n) {
          s += src[i + 1];
          i += 2;
          continue;
        }
        i++;
        if (c === quote) break;
      }
      tokens.push({ kind: 'string', text: s });
      continue;
    }

    // Template literal start or resume
    if (ch === '`') {
      flushCode();
      let s = '`';
      i++;
      while (i < n) {
        const c = src[i];
        if (c === '\\' && i + 1 < n) {
          s += c + src[i + 1];
          i += 2;
          continue;
        }
        if (c === '$' && src[i + 1] === '{') {
          s += '${';
          tokens.push({ kind: 'string', text: s });
          s = '';
          templateBraceStack.push(1);
          i += 2;
          break;
        }
        s += c;
        i++;
        if (c === '`') {
          tokens.push({ kind: 'string', text: s });
          s = '';
          break;
        }
      }
      if (s) tokens.push({ kind: 'string', text: s });
      continue;
    }

    // Track braces when inside a template expression `${...}`
    if (templateBraceStack.length > 0) {
      if (ch === '{') {
        templateBraceStack[templateBraceStack.length - 1]++;
      } else if (ch === '}') {
        templateBraceStack[templateBraceStack.length - 1]--;
        if (templateBraceStack[templateBraceStack.length - 1] === 0) {
          templateBraceStack.pop();
          flushCode();
          let s = '}';
          i++;
          while (i < n) {
            const c = src[i];
            if (c === '\\' && i + 1 < n) {
              s += c + src[i + 1];
              i += 2;
              continue;
            }
            if (c === '$' && src[i + 1] === '{') {
              s += '${';
              tokens.push({ kind: 'string', text: s });
              s = '';
              templateBraceStack.push(1);
              i += 2;
              break;
            }
            s += c;
            i++;
            if (c === '`') {
              tokens.push({ kind: 'string', text: s });
              s = '';
              break;
            }
          }
          if (s) tokens.push({ kind: 'string', text: s });
          continue;
        }
      }
    }

    buf += ch;
    i++;
  }

  flushCode();
  return tokens;
}

function detectBrowserStorageHit(source) {
  const tokens = tokenizeWithoutComments(source);
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.kind === 'code') {
      for (const pat of STORAGE_CODE_PATTERNS) {
        if (pat.re.test(tok.text)) return pat.name;
      }
    } else if (EXACT_STORAGE_STRING_RE.test(tok.text)) {
      const prev = tokens[i - 1];
      const next = tokens[i + 1];
      if (
        prev?.kind === 'code'
        && next?.kind === 'code'
        && PRECEDING_GLOBAL_BRACKET_RE.test(prev.text)
        && FOLLOWING_CLOSE_BRACKET_RE.test(next.text)
      ) {
        return 'string-index access on global';
      }
      if (next?.kind === 'code' && FOLLOWING_IN_GLOBAL_RE.test(next.text)) {
        return 'in-operator global probe';
      }
    }
  }
  return null;
}

/**
 * Pure Shift Left guard: checks that only allowlisted files access `localStorage` / `sessionStorage` / `indexedDB`,
 * and optionally verifies that all allowlist entries correspond to existing files.
 */
export function checkBrowserStorageUsage(entries, opts = {}) {
  const allowlist = opts.allowlist ?? BROWSER_STORAGE_ALLOWLIST;
  const issues = [];

  for (const entry of entries) {
    const relPath = String(entry.relPath || '').replace(/\\/g, '/');
    if (Object.hasOwn(allowlist, relPath)) continue;
    const hit = detectBrowserStorageHit(String(entry.source || ''));
    if (hit) {
      issues.push(
        `${relPath}: unapproved browser storage usage (${hit}); business/user data must use src/hosts/sillytavern/user-file-store.ts, chat Interpretation/CampaignData, or extension_settings instead of adding new localStorage/sessionStorage/indexedDB persistence`,
      );
    }
  }

  if (opts.existingPaths) {
    for (const allowedPath of Object.keys(allowlist)) {
      if (!opts.existingPaths.has(allowedPath)) {
        issues.push(`BROWSER_STORAGE_ALLOWLIST: stale entry "${allowedPath}" does not exist`);
      }
    }
  } else if (opts.checkDiskExists) {
    const baseDir = opts.rootDir ?? root;
    for (const allowedPath of Object.keys(allowlist)) {
      if (!existsSync(join(baseDir, allowedPath))) {
        issues.push(`BROWSER_STORAGE_ALLOWLIST: stale entry "${allowedPath}" does not exist`);
      }
    }
  }

  return issues;
}

function runCli() {
  const problems = [];

  for (const f of walk('src/core')) {
    const src = readFileSync(f, 'utf8');
    for (const s of specs(src)) {
      if (!s.startsWith('.')) { if (!/^node:/.test(s)) problems.push(`${rel(f)}: imports package "${s}" (the core bundles no packages)`); else problems.push(`${rel(f)}: imports "${s}" (the core runs in any JavaScript host)`); continue; }
      const target = rel(resolve(dirname(f), s));
      // the task and pack schemas (schemas/) are the engine's own contracts
      if (!target.startsWith('src/core/') && !target.startsWith('schemas/')) problems.push(`${rel(f)}: imports ${target}, outside the core`);
    }
    const body = code(src);
    for (const [re, what] of [[/\bSillyTavern\s*\./, 'the SillyTavern global'], [/['"`]\/scripts?\//, 'a SillyTavern script path'], [/\bjQuery\b|\$\(\s*['"`]/, 'jQuery'], [/\btoastr\b/, 'toastr'], [/\bgetContext\(\)/, 'getContext()']]) {
      if (re.test(body)) problems.push(`${rel(f)}: uses ${what}`);
    }
  }
  for (const f of [...walk('src/hosts'), ...walk('site/src')]) {
    for (const s of specs(readFileSync(f, 'utf8'))) {
      if (!s.startsWith('.')) continue;
      const target = rel(resolve(dirname(f), s));
      if (target.startsWith('src/core/') && target !== 'src/core/index' && target !== 'src/core/index.ts') problems.push(`${rel(f)}: imports ${target}; a host uses the core through src/core/index.ts`);
    }
  }
  // 条目的属性 (aspects): an entity's aspects are read only through the readers of src/core/domain/aspects.ts, each
  // module naming the kinds it reads (aspectReader). Raw access is the aspect module's own, the pack lint's (the combat
  // section is checked with what the entities have) and the Persona read's, which writes the player character's.
  const ASPECTS_RAW = ['src/core/domain/aspects.ts', 'src/core/combat/graph.ts', 'src/core/runtime/integration.ts'];
  for (const f of walk('src/core')) {
    if (ASPECTS_RAW.includes(rel(f)) || rel(f).startsWith('src/core/generated/')) continue;
    if (/\.aspects\b/.test(code(readFileSync(f, 'utf8')))) problems.push(`${rel(f)}: reads an entity's aspects directly; use a reader (aspectReader / aspectWritten in src/core/domain/aspects.ts) naming the kinds it reads`);
  }
  // Feature modules: 战斗 (src/core/combat), 主动敌对 (src/core/hostility) and NSFW 场景 (src/core/nsfw). The rest of the core uses each through its
  // index.ts. Only the domain layer reaches their pure parts directly (pack loading indexes the combat graph, the reducer
  // replays the changes), and the prompt registry their prompt text. A module does not reach into the engine, the gate
  // or the UI, and uses another module through that one's index.ts too.
  const MODULES = {
    combat: { 'src/core/combat/graph': ['src/core/domain/'], 'src/core/combat/state': ['src/core/domain/'], 'src/core/combat/prompts': ['src/core/runtime/prompts.ts'] },
    hostility: { 'src/core/hostility/state': ['src/core/domain/'], 'src/core/hostility/prompts': ['src/core/runtime/prompts.ts'] },
    nsfw: {},
  };
  for (const f of walk('src/core')) {
    const from = rel(f);
    for (const s of specs(readFileSync(f, 'utf8'))) {
      if (!s.startsWith('.')) continue;
      const target = rel(resolve(dirname(f), s)).replace(/\.ts$/, '');
      for (const [m, direct] of Object.entries(MODULES)) {
        const dir = `src/core/${m}/`;
        if (from.startsWith(dir)) {
          if (/^src\/core\/(runtime\/(engine|gate)|ui\/)/.test(target)) problems.push(`${from}: imports ${target}; the ${m} module does not reach into the engine, the gate or the UI`);
          continue;
        }
        if (!target.startsWith(dir) || target === `${dir}index`) continue;
        if (!(direct[target] || []).some((p) => from.startsWith(p))) problems.push(`${from}: imports ${target}; the core uses ${m} through ${dir}index.ts`);
      }
    }
  }

  // Shift Left browser-storage allowlist gate across all src/**/*.ts
  const srcEntries = walk('src').map((f) => ({ relPath: rel(f), source: readFileSync(f, 'utf8') }));
  problems.push(...checkBrowserStorageUsage(srcEntries, { checkDiskExists: true, rootDir: root }));

  if (problems.length) { console.error('Boundary problems:\n  ' + problems.join('\n  ')); process.exit(1); }
  console.log(`boundary ok: src/core stands alone; hosts use src/core/index.ts; ${Object.keys(MODULES).join(', ')} are used through their index.ts; browser storage allowlist (${Object.keys(BROWSER_STORAGE_ALLOWLIST).length} files) clean`);
}

const isMain = Boolean(process.argv[1]) && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isMain) {
  runCli();
}
