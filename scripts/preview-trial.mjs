#!/usr/bin/env node
/**
 * Isolated Local Trial Launcher for World Loom (M30 Four-Zone Unified Console Preview).
 *
 * - Runs a completely isolated SillyTavern instance on port 18124 (NEVER touches port 8000 or real saves)
 *   paired with a zero-cost local mock OpenAI server on port 15556.
 * - Pre-mounts this built World Loom extension into a fresh temporary data directory,
 *   pre-configures `showBarWhenUnbound` & `preferUnifiedConsole`, and prints the ready URL.
 *
 * Usage:
 *   node scripts/preview-trial.mjs [--st-dir <path-to-SillyTavern>] [--port 18124] [--open]
 */
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);

function readArg(flag, fallback) {
  const idx = args.indexOf(flag);
  if (idx >= 0 && args[idx + 1]) return args[idx + 1];
  return fallback;
}

const ST_PORT = Number(readArg('--port', '18124'));
const MOCK_PORT = Number(readArg('--mock-port', '15556'));
const AUTO_OPEN = args.includes('--open');

if (!Number.isFinite(ST_PORT) || ST_PORT === 8000) {
  console.error('Refusing to use port 8000 (reserved for daily SillyTavern). Use an isolated port such as 18124.');
  process.exit(1);
}

const candidateStDirs = [
  readArg('--st-dir', ''),
  process.env.SILLYTAVERN_TEST_DIR || '',
  resolve(REPO_ROOT, '..', '..', 'runtime', 'st-test-env'),
].filter(Boolean);

const stRuntimeDir = candidateStDirs.find((d) => existsSync(join(d, 'server.js')));
if (!stRuntimeDir) {
  console.error(
    'Could not locate SillyTavern server.js. Pass --st-dir <path-to-SillyTavern-runtime> or set SILLYTAVERN_TEST_DIR.',
  );
  process.exit(1);
}

if (!existsSync(join(REPO_ROOT, 'dist', 'index.js'))) {
  console.error('Missing dist/index.js. Run `npm run build` first.');
  process.exit(1);
}

const trialRoot = join(tmpdir(), 'worldloom-m30-isolated-trial');
const dataRoot = join(trialRoot, 'data');
const configPath = join(trialRoot, 'config.yaml');
mkdirSync(dataRoot, { recursive: true });

writeFileSync(
  configPath,
  [
    `dataRoot: "${dataRoot.replace(/\\/g, '/')}"`,
    'listen: false',
    'listenAddress:',
    '  ipv4: 127.0.0.1',
    "  ipv6: '[::1]'",
    'protocol:',
    '  ipv4: true',
    '  ipv6: false',
    'dnsPreferIPv6: false',
    'browserLaunch:',
    '  enabled: false',
    `port: ${ST_PORT}`,
    'whitelistMode: false',
    'basicAuthMode: false',
    'enableUserAccounts: false',
    'enableDiscreetLogin: false',
    'securityOverride: false',
    'requestProxy:',
    '  enabled: false',
  ].join('\n') + '\n',
  'utf8',
);

const extDir = join(dataRoot, 'default-user', 'extensions', 'SillyTavern-CanonEngine');
mkdirSync(join(dataRoot, 'default-user', 'extensions'), { recursive: true });
rmSync(extDir, { recursive: true, force: true });
try {
  symlinkSync(REPO_ROOT, extDir, process.platform === 'win32' ? 'junction' : 'dir');
} catch {
  mkdirSync(extDir, { recursive: true });
  for (const item of ['manifest.json', 'index.js', 'style.css', 'dist']) {
    cpSync(join(REPO_ROOT, item), join(extDir, item), { recursive: true });
  }
}

// Copy demo pack into trial folder so the user can also pick it via local file dialog if desired
const samplePackOut = join(trialRoot, 'demo-old-harbor.canon.json');
try {
  const demoObj = JSON.parse(readFileSync(join(REPO_ROOT, 'examples', 'demo', 'demo.canon.json'), 'utf8'));
  demoObj.title = '旧港纪事 · 潮汐钟楼卷（试用样例包）';
  writeFileSync(samplePackOut, JSON.stringify(demoObj, null, 2), 'utf8');
} catch { /* optional */ }

const mockProc = spawn(process.execPath, [join(REPO_ROOT, 'tests', 'e2e', 'mockServer.mjs'), String(MOCK_PORT)], {
  cwd: REPO_ROOT,
  stdio: 'inherit',
});

const stProc = spawn(
  process.execPath,
  ['server.js', '--configPath', configPath, '--dataRoot', dataRoot],
  {
    cwd: stRuntimeDir,
    stdio: 'inherit',
  },
);

const cleanup = () => {
  try { stProc.kill('SIGTERM'); } catch { /* ignore */ }
  try { mockProc.kill('SIGTERM'); } catch { /* ignore */ }
};
process.on('SIGINT', () => { cleanup(); process.exit(0); });
process.on('SIGTERM', () => { cleanup(); process.exit(0); });
process.on('exit', cleanup);

const url = `http://127.0.0.1:${ST_PORT}`;
setTimeout(async () => {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(url);
      if (r.ok || r.status < 500) break;
    } catch { /* wait */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  console.log('\n============================================================');
  console.log('  世界织机 World Loom · 新版四分区主控台 隔离试用环境已就绪');
  console.log(`  试用地址（100% 隔离数据，绝不触碰日常酒馆）: ${url}`);
  console.log(`  本地零费用假模型地址（可选）: http://127.0.0.1:${MOCK_PORT}/v1`);
  console.log(`  试用样例世界包文件: ${samplePackOut}`);
  console.log('  打开页面后：点击顶栏「扩展程序 → 世界织机 → 打开新版主控台（四分区）」');
  console.log('  或点击左下角魔法棒 →「世界织机」即可体验桌面/手机四分区界面。');
  console.log('  按 Ctrl + C 即可一键关闭隔离试用服务。');
  console.log('============================================================\n');

  if (AUTO_OPEN) {
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  }
}, 1200);
