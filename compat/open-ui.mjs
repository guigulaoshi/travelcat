#!/usr/bin/env node
// 兼容层：在 CatBox 以外的 Agent App（Claude 桌面、豆包、Codex、WorkBuddy…）里打开「行程」页。
// 各家 App 的差别只写在 compat/（README.md 的表由 compat.json 生成）；核心代码不为任何一家 App 改。
//
// 用法：node compat/open-ui.mjs <项目目录> [--port 4380] [--json]
// 一次性命令：在后台起一个只读的本机静态服务发 site/dist（已在跑就复用），打印网址和各家 App 怎么把它打开给用户，立刻返回。
import { spawn } from 'node:child_process';
import { existsSync, openSync, realpathSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const real = p => { try { return realpathSync.native(p); } catch { return path.resolve(p); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PAGE = '行程';
const DEFAULT_PORT = 4380;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.pdf': 'application/pdf', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

// 只发生成好的页面目录，绝不把旅行目录本身当静态根
function pageRoot(dir) {
  const nextRoot = real(path.join(dir, '.catbox', 'tabs', 'itinerary'));
  const legacyRoot = real(path.join(dir, 'site', 'dist'));
  // 直接给发布目录（里面没有旅行目录的东西）也认
  const published = !['.catbox', 'site'].some(n => existsSync(path.join(dir, n)));
  const root = existsSync(path.join(nextRoot, 'index.html')) ? nextRoot : published ? real(dir) : legacyRoot;
  if (!existsSync(path.join(root, 'index.html'))) throw new Error(`还没有 ${path.join(nextRoot, 'index.html')}：先按技能「工作流程」第 1 步生成，再跑这条命令`);
  return root;
}

// 后台跑的那一半：只读地把页面目录发出来（预览栏不开 file://，OpenStreetMap 底图也要求带来源，所以要 http）
async function serve(dir, port) {
  const root = pageRoot(dir);
  const { createServer } = await import('node:http');
  const { readFile } = await import('node:fs/promises');
  createServer(async (req, res) => {
    // 只认本机地址：别的网站借域名解析指到 127.0.0.1 也读不到行程（里面有订单号和凭证）
    if (!/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i.test(req.headers.host || '')) { res.writeHead(403); res.end(); return; }
    let p;
    try { p = decodeURIComponent(new URL(req.url || '/', 'http://x').pathname); } catch { res.writeHead(400); res.end(); return; }
    if (p === '/api/health') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: true, mode: 'static', dir: root })); return; }
    const file = path.join(root, p.endsWith('/') ? `${p}index.html` : p);
    if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
    try { const body = await readFile(file); res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(body); }
    catch { res.writeHead(404); res.end(); }
  }).listen(port, '127.0.0.1');
}

async function probe(port) {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(1500) });
    return await r.json().catch(() => ({}));
  } catch (e) {
    return e?.cause?.code === 'ECONNREFUSED' ? 'free' : {};
  }
}

// WorkBuddy：它给命令套了沙箱，读文件要那一步命令还在跑时才放行；脱离命令的后台服务过后读什么都失败（页面白屏、全是 404）。
// 所以在 WorkBuddy 里不自己起，打印命令让它用自己的「后台任务」跑，确保项目文件在后续请求期间可读
export const inWorkBuddy = (env = process.env) => env.CODEBUDDY_BROKERED_FS_HOOK_ENABLED === '1' || Boolean(env.CODEBUDDY_SANDBOX_BROKER_SESSION_ID);
// 服务活着不算数，页面要真能拿到（上面那种读不到文件的，健康检查照样回 200）
const pageOk = async url => { try { return (await fetch(url, { signal: AbortSignal.timeout(3000) })).ok; } catch { return false; } };

async function start(dir, root, port) {
  const log = path.join(os.tmpdir(), `trip-planner-${port}.log`);
  const out = openSync(log, 'a');
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), '--serve', dir, '--port', String(port)], { detached: true, windowsHide: true, stdio: ['ignore', out, out] });
  child.unref();
  for (let i = 0; i < 50; i++) {
    await sleep(200);
    const h = await probe(port);
    if (h !== 'free' && h.ok) return { pid: child.pid, log };
  }
  child.kill(); // 一直没起好的不留在后台
  throw new Error(`「${PAGE}」页的本机服务没起来，看日志：${log}`);
}

export async function ensurePage(dir, { port = DEFAULT_PORT, tries = 10 } = {}) {
  const root = pageRoot(dir), travel = path.resolve(dir);
  for (let p = port; p < port + tries; p++) {
    const h = await probe(p);
    const url = `http://127.0.0.1:${p}`;
    if (h === 'free') {
      if (inWorkBuddy()) return { url, port: p, started: false, foreground: `node "${fileURLToPath(import.meta.url)}" --serve "${travel}" --port ${p}` };
      return { url, port: p, started: true, ...(await start(travel, root, p)) };
    }
    if (h?.ok && h.mode === 'static' && h.dir && real(h.dir) === root && await pageOk(url)) return { url, port: p, started: false };
  }
  throw new Error(`${port}–${port + tries - 1} 的端口都被别的服务占了，用 --port 换一段`);
}

export function howToOpen(url) {
  return [
    `现在把「${PAGE}」页打开给用户：`,
    `- Claude 桌面 App：调 preview_start，传 url: "${url}"，开在侧边栏；回话末尾提醒用户「右边没看到的话，按 ⇧⌘B 打开浏览器栏」。`,
    `  preview_start 报不认 url（桌面 App 版本旧）：在工作目录写 .claude/launch.json，加一条 name 为「行程页」、runtimeExecutable 为 node、runtimeArgs 为 <本技能目录>/compat/open-ui.mjs --serve <旅行目录> --port <端口>、port 为网址里的端口，再 preview_start 这个 name；先停掉刚才起的那个服务，免得端口冲突。`,
    `- 豆包：调 present_files 交付这个网址（${url}），对话里会出现一张网页卡片；它不会自己弹到右栏，回话里提醒用户「点对话里的卡片，就在右栏打开」，别说已经打开了。`,
    `- WorkBuddy：用右边自带的浏览器栏打开 ${url}。`,
    `- Codex 桌面 App：回话末尾写一行可点的网址 [行程页](${url})，它会变成「Web preview」卡片；提醒用户点卡片在右边打开，别说已经打开了（右栏常是空白新标签）。`,
    `- Antigravity：交给 Browser Previewer 子代理打开 ${url}（开在右边），别用 open 弹系统浏览器。`,
    `- 别的 App（OpenClaw 等）：用自己的预览或浏览器工具打开；都没有就 open ${url}`,
    '之后数据一改页面自己刷新，不用重开。',
  ].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const args = process.argv.slice(2);
  // 在 CatBox 里：页面就在右栏，另起的服务没人收、手机也打不开
  if (process.env.CATBOX_API && process.env.CATBOX_TEST !== '1' && !args.includes('--serve')) { console.log('你在 CatBox 里：这一页就在右栏，不用另起服务，也别把 127.0.0.1 的网址给用户。'); process.exit(0); }
  const flag = n => { const i = args.indexOf(n); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
  const json = args.includes('--json') && args.splice(args.indexOf('--json'), 1);
  const serveDir = flag('--serve');
  if (serveDir) { await serve(serveDir, Number(flag('--port') || DEFAULT_PORT)).catch(e => { console.error(e.message); process.exit(1); }); }
  else {
    const port = Number(flag('--port') || DEFAULT_PORT);
    const dir = args[0];
    if (!dir || dir.startsWith('-')) { console.error('用法：node compat/open-ui.mjs <项目目录> [--port 4380] [--json]'); process.exit(1); }
    try {
      const r = await ensurePage(dir, { port });
      if (json) console.log(JSON.stringify(r));
      else if (r.foreground) console.log(`你在 WorkBuddy 里：它的沙箱会让脱离命令的后台服务读不到文件（页面白屏），所以这次没替你起。\n用你的「后台任务」跑下面这条命令（别加 & 或 nohup），起来后再接着做：\n${r.foreground}\n「${PAGE}」页：${r.url}\n${howToOpen(r.url)}`);
      else console.log(`「${PAGE}」页：${r.url}（${r.started ? `刚在后台起好${r.log ? `，日志 ${r.log}` : ''}` : '已在跑，直接用'}）\n${howToOpen(r.url)}`);
    } catch (e) {
      console.error(e.message);
      process.exit(1);
    }
  }
}
