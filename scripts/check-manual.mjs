// The Markdown files are the only editable manual text. Run with --write to refresh the offline reader.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dir = 'docs/preview-2.2.0';
const host = 'src/hosts/sillytavern/';
const read = name => readFileSync(resolve(root, name), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
const json = name => JSON.parse(read(name));
const includes = (text, value, location) => assert.ok(text.includes(value), location + ' 缺少 ' + value);
const version = json('manifest.json').version;
assert.equal(json('package.json').version, version);
assert.equal(json('package-lock.json').packages[''].version, version);
includes(read('src/core/runtime/types.ts'), "ENGINE_RELEASE = '" + version + "'", 'engine');
const branch = 'main';
const chapters = [
  {"id": "overview", "file": "README.md", "shortTitle": "总览与版本说明", "badge": "正式版", "subtitle": "当前版本、旧图说明和保存急救"},
  {"id": "guide", "file": "01_USER_GUIDE_ZH.md", "shortTitle": "第一篇：3 分钟上手", "badge": "新手必看", "subtitle": "最短开玩路线与日常存档操作"},
  {"id": "advanced", "file": "02_ADVANCED_SETUP_ZH.md", "shortTitle": "第二篇：进阶与按需配置", "badge": "按需选读", "subtitle": "11 项可选功能的用途、条件、费用与恢复方法"},
  {"id": "how", "file": "03_HOW_IT_WORKS_ZH.md", "shortTitle": "第三篇：工作原理图解", "badge": "故事拆解", "subtitle": "用《旧港潮汐钟楼》看懂幕后记账与费用边界"},
  {"id": "troubleshoot", "file": "04_TROUBLESHOOTING_ZH.md", "shortTitle": "第四篇：常见问题与急救", "badge": "19 项急救", "subtitle": "先保数据再排错的六段式故障手册"},
  {"id": "spacetime", "file": "Appendix_A_SPACETIME_AND_MULTIWORLD_ZH.md", "shortTitle": "专题附录 A：时空与多世界", "badge": "高阶选读", "subtitle": "3D 时空流管、综漫对轨与时间跳跃/死亡回归"},
  {"id": "local", "file": "05_LOCAL_CHANGES_ZH.md", "shortTitle": version + " 新功能与恢复", "badge": "新版", "subtitle": "开局、找回正文、分支、世界书、任务与模型"},
].map(meta => ({ ...meta, markdown: read(dir + '/' + meta.file) }));
const chapter = id => chapters.find(c => c.id === id).markdown;
const reader = read(dir + '/index.html');
const guide = chapter('guide');
const local = chapter('local');
const trial = read('docs/M31_MODEL_TRIAL_ZH.md');
const control = read(host + 'console-ui.ts');
const channel = read(host + 'task-tool-channel.ts');
const schemas = read('docs/RUNTIME_SCHEMAS.md').split('## 9. Internal model task contracts')[1];
const tasks = read('src/core/runtime/model.ts').match(/export type TaskName\s*=\s*([^;]+);/)[1];
const sorted = matches => [...matches].map(match => match[1]).sort();
const names = sorted(tasks.matchAll(/'(\w+)'/g));
assert.deepEqual(sorted(schemas.matchAll(/^\| `(\w+)` \|/gm)), names, '任务表与 TaskName 有出入');
const tools = channel.split('export const TOOL_SUBMIT_NAMES:')[1].split('};')[0];
assert.deepEqual(sorted(tools.matchAll(/^\s*(\w+):\s*'submit_\w+'/gm)), names, '工具对应关系有出入');
const controls = new Map([...control.matchAll(/data-ucon-global-set="(taskTool\w+)"[^>]*>\s*<span><strong>([^<]+)/g)].map(m => [m[1], m[2]]));
const pilots = new Set(sorted(channel.matchAll(/setting: '(taskTool\w+)', result:/g)));
assert.deepEqual([...controls.keys()].sort(), [...pilots, 'taskToolStudio'].sort());
for (const label of controls.values()) includes(trial, label, 'M31_MODEL_TRIAL_ZH.md');
for (const [source, labels] of Object.entries({
  'console-ui': ['只补存原档（不调用模型）', '打开任务中心', '先回聊天，稍后接入'],
  'save-safety-ui': ['另存本页为独立副本', '确认另存完整聊天', '复制正文和草稿', '下载应急文件'],
  'atlas-ui': ['只处理变动'], 'novel-checklist': ['只修本章失败的'],
})) {
  for (const label of labels) {
    includes(read(host + source + '.ts'), label, source);
    includes(local, label, '新功能指南');
  }
}
includes(read('README.md'), version + ' 正式版', 'README');
includes(reader, version + ' · 四分区', 'index.html');
includes(reader, '正式版 ' + branch, 'index.html');
includes(reader, '织机手册 ' + version, '手机标题');
includes(guide, '分支或标签名（选填）」留空', '安装说明');
includes(guide, '核对版本号 `' + version + '`', '安装说明');
for (const label of ['回复已生成，尚未确认保存', '只补存原档（不调用模型）', '核对服务器版本', '另存本页为独立副本']) {
  includes(chapter('troubleshoot'), label, '保存急救');
}
includes(local, version + ' 正式版', '新功能指南');
includes(read('README.md'), 'WorldLoom-' + version + '-Manual-ZH.zip', '离线下载');
includes(chapter('overview'), 'WorldLoom-' + version + '-Manual-ZH.zip', '手册下载');
for (const label of ['只用聊天建档 · 先预览', '补读最近几条（可选条数）', '补读全部待处理消息']) {
  includes(control, label, '当前开局与补读操作');
  includes(chapters.map(c => c.markdown).join('\n'), label, '操作教程');
}
for (const text of [reader, ...chapters.map(c => c.markdown)]) {
  assert.doesNotMatch(text, /尚未发布|本地开发版|仅补最近 20 楼|继续补全旧楼层|暂避「从最新起跑」/u, '手册仍有旧版本操作说明');
}
for (const { file, markdown } of chapters) {
  includes(markdown, version + ' 正式版', file);
  includes(markdown, '`' + branch + '`', file);
  assert.doesNotMatch(markdown, /preview\/m30-ui|install_preview_branch|(?:核对版本号|获取 `main` 上的) `?2\.2\.0/u, file);
}
const pairedScreenshots = {};
const imageDimensions = {};
let links = 0;
function image(rel) {
  if (imageDimensions[rel]) return;
  const buf = readFileSync(resolve(root,dir,rel));
  assert.equal(buf.toString('ascii',1,4),'PNG', rel);
  imageDimensions[rel] = {w:buf.readUInt32BE(16), h:buf.readUInt32BE(20)};
}
const pages = ['README.md','docs/M31_MODEL_TRIAL_ZH.md', ...chapters.map(c => dir + '/' + c.file)];
for (const page of pages) {
  for (const [, url] of read(page).matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^https?:/.test(url)) continue;
    const [file, id] = url.split('#');
    const target = file ? resolve(root,dirname(page),decodeURIComponent(file)) : resolve(root,page);
    assert.ok(existsSync(target), page + ' → ' + url);
    if (id) includes(read(target), 'id="' + id + '"', page + ' → ' + url);
    links++;
    if (!page.startsWith(dir + '/') || !file.startsWith('images/')) continue;
    image(file);
    const mobile = file.replace('/desk_', '/mob_').replace('/desktop-', '/phone-');
    if (mobile !== file && !file.endsWith('desk_22_extension_drawer_entry.png')) {
      image(mobile);
      pairedScreenshots[file] = mobile;
    }
  }
}
const output = dir + '/manual-data.js';
const data = {version, branch, pairedScreenshots, imageDimensions, chapters};
const source = 'window.__WORLDLOOM_MANUAL_DATA__ = ' + JSON.stringify(data,null,2) + ';\n';
if (process.argv.includes('--write')) writeFileSync(resolve(root,output),source);
assert.ok(read(output) === source, '离线图册与 Markdown 不同，请运行 npm run sync:manual');
console.log({version, branch, chapters:chapters.length, pictures:Object.keys(imageDimensions).length,
  pairs:Object.keys(pairedScreenshots).length, links, tasks:names.length, groups:pilots.size});
