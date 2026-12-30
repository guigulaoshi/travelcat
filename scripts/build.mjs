#!/usr/bin/env node
// 将 trip-planner 通用静态壳 + 具体旅行对话的 trip.json / routes.json / passes/ 合成到 <对话目录>/.catbox/tabs/itinerary/
import { cp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateRoutes, validateTrip } from './validate.mjs';
import { command } from './portable.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(here, '..');
const appDir = path.join(skillRoot, 'app');
const appDist = path.join(appDir, 'dist');
const projectDir = path.resolve(process.argv[2] || process.cwd());
const outDir = path.join(projectDir, '.catbox', 'tabs', 'itinerary');

async function exists(p) {
  return stat(p).then(() => true, () => false);
}

// 若技能自带的静态壳还没构建过，先构建一次（npm 经兼容层起：Windows 上它是 npm.cmd）
const npm = args => execFileSync(...command('npm', args), { cwd: appDir, stdio: 'inherit' });
if (!(await exists(path.join(appDist, 'index.html')))) {
  if (!(await exists(path.join(appDir, 'node_modules')))) {
    npm(['install', '--no-audit', '--no-fund']);
  }
  npm(['run', 'build']);
}

const tripFile = path.join(projectDir, 'trip.json');
if (!(await exists(tripFile))) {
  console.error(`找不到 ${tripFile}。先建一个：node "${path.join(here, 'new-trip.mjs')}" "${projectDir}"`);
  process.exit(1);
}

const tripRaw = await readFile(tripFile, 'utf8');
let trip;
try { trip = JSON.parse(tripRaw); } catch (e) { console.error(`trip.json 不是合法 JSON：${e.message}`); process.exit(1); }
const { errors, warnings } = validateTrip(trip, { projectDir });
for (const w of warnings) console.warn(`提醒 ${w}`);
if (errors.length) {
  for (const e of errors) console.error(`错误 ${e}`);
  console.error(`trip.json 有 ${errors.length} 处错误，没有生成页面。字段说明见 ${path.join(skillRoot, 'SKILL.md')} 与 app/src/types.ts`);
  process.exit(1);
}

const routesFile = path.join(projectDir, 'routes.json');
const routesRaw = (await exists(routesFile)) ? await readFile(routesFile, 'utf8') : '{}';
let routes;
try { routes = JSON.parse(routesRaw); } catch (e) { console.error(`routes.json 不是合法 JSON：${e.message}`); process.exit(1); }
const routeErrors = validateRoutes(routes);
if (routeErrors.length) { for (const e of routeErrors) console.error(`错误 ${e}`); process.exit(1); }

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });
await cp(appDist, outDir, { recursive: true });

// 写入图标（项目目录若有自定义 icon.svg 则优先，否则用技能统一旅行箱 icon.svg）
const projectIcon = path.join(projectDir, 'icon.svg');
await cp((await exists(projectIcon)) ? projectIcon : path.join(skillRoot, 'icon.svg'), path.join(outDir, 'icon.svg'));

// 写入数据文件（同时生成 trip-data.js 兼容离线 file:// 打开）
await writeFile(path.join(outDir, 'trip.json'), `${JSON.stringify(trip, null, 2)}\n`);
// 天气预报（scripts/weather.mjs 生成的 weather.json，可选）：读不到就不显示天气
const weatherFile = path.join(projectDir, 'weather.json');
let weather = null;
if (await exists(weatherFile)) {
  try { weather = JSON.parse(await readFile(weatherFile, 'utf8')); } catch { console.warn('提醒 weather.json 不是合法 JSON，这次不显示天气'); }
}
await writeFile(path.join(outDir, 'routes.json'), routesRaw);
await writeFile(
  path.join(outDir, 'trip-data.js'),
  `window.__TRIP_DATA__ = ${JSON.stringify(trip)};\nwindow.__TRIP_ROUTES__ = ${JSON.stringify(routes)};\nwindow.__TRIP_WEATHER__ = ${JSON.stringify(weather)};\n`
);

// 替换 HTML 标题并注入 trip-data.js
const htmlPath = path.join(outDir, 'index.html');
let html = await readFile(htmlPath, 'utf8');
const safeTitle = String(trip.title || '旅行行程').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// 换成函数：标题里有 $& $' 这类写法时不被当成替换模式
html = html.replace(/<title>[^<]*<\/title>/, () => `<title>${safeTitle}</title>`);
html = html.replace('<!-- TRIP_DATA_INJECT -->', '<script src="./trip-data.js"></script>');
// 双击用 file:// 打开时，浏览器会拦下外链的模块脚本和带 crossorigin 的样式（页面白屏）：把它们内联进 index.html
const inlineAsset = async rel => readFile(path.join(outDir, rel.replace(/^\.\//, '')), 'utf8');
for (const m of [...html.matchAll(/<script type="module" crossorigin src="([^"]+)"><\/script>/g)]) {
  const js = (await inlineAsset(m[1])).replace(/<\/script/gi, '<\\/script');
  html = html.replace(m[0], () => `<script type="module">${js}</script>`);
}
for (const m of [...html.matchAll(/<link rel="stylesheet" crossorigin href="([^"]+)">/g)]) {
  const css = (await inlineAsset(m[1])).replace(/<\/style/gi, '<\\/style');
  html = html.replace(m[0], () => `<style>${css}</style>`);
}
await writeFile(htmlPath, html);

// 拷贝本地电子票凭证目录 passes/（PDF / 二维码 / 条形码 / 截图）
const passesDir = path.join(projectDir, 'passes');
if (await exists(passesDir)) {
  await cp(passesDir, path.join(outDir, 'passes'), { recursive: true });
}

console.log(`已生成旅行站点：${path.join(outDir, 'index.html')}`);
// 通知 CatBox 外壳刷新右栏（「页面还没生成」说明页会自己换成真页面）；脱离 CatBox 运行或平台没开时静默忽略
const apiBase = (process.env.CATBOX_API || `http://127.0.0.1:${process.env.CATBOX_PORT || 4500}`).replace(/\/+$/, '');
const reloadBody = process.env.CATBOX_EDIT_ID ? { id: process.env.CATBOX_EDIT_ID, tab: 'itinerary' } : {};
await fetch(`${apiBase}/api/ui/reload`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Catbox': '1' },
  body: JSON.stringify(reloadBody),
  signal: AbortSignal.timeout(1500),
}).catch(() => {});
