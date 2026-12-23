// 等数据的转圈：用 CatBox 平台的无头浏览器（platform/test/_browser.mjs）；脱离平台单独跑或没装 Playwright 时跳过
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import http from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { openBrowser } = await import(new URL('../../../platform/test/_browser.mjs', import.meta.url)).catch(() => ({}));
const browser = openBrowser ? await openBrowser() : null;

test('行程页：读行程和地图时转圈，读失败给一句话不露原始错误', { skip: !browser && '没有无头浏览器' }, async () => {
  const top = await mkdtemp(path.join(tmpdir(), 'trip-loading-'));
  const dir = path.join(top, 'trip');
  execFileSync(process.execPath, [path.join(root, 'scripts', 'new-trip.mjs'), dir], { stdio: 'pipe' });
  const outDir = path.join(dir, '.catbox', 'tabs', 'itinerary');
  const server = http.createServer(async (req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const body = await readFile(path.join(outDir, p === '/' ? 'index.html' : p.slice(1))).catch(() => null);
    if (!body) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': p.endsWith('.json') ? 'application/json' : p.endsWith('.js') ? 'text/javascript' : 'text/html' });
    res.end(body);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const page = await browser.newPage();
  try {
    // 不走内联的 trip-data.js，改去读 trip.json，并把它拖住
    await page.route('**/trip-data.js', route => route.fulfill({ contentType: 'text/javascript', body: '' }));
    await page.route('**/weather.json', route => route.fulfill({ json: {} }));
    let release, releaseMap;
    const held = new Promise(r => { release = r; });
    const heldMap = new Promise(r => { releaseMap = r; });
    await page.route('**/trip.json', async route => { await held; await route.continue(); });
    await page.route('https://unpkg.com/**', async route => { await heldMap; await route.abort(); });
    await page.goto(`${base}/`);
    await page.waitForSelector('main .cb-loading');
    assert.doesNotMatch(await page.textContent('body'), /加载|Loading/);
    assert.ok((await page.evaluate(() => getComputedStyle(document.querySelector('.cb-loading'), '::before').backgroundImage)).includes('svg'));
    release();
    // 行程到了、地图还在等：地图区转圈
    await page.waitForSelector('.map-stage .cb-loading');
    assert.equal(await page.locator('main > .cb-loading').count(), 0);
    releaseMap();
    await page.waitForSelector('.map-stage .map-fallback');
    assert.equal(await page.locator('.map-stage .cb-loading').count(), 0);

    // 时间轴在地图底图加载失败时也能按交通方式打开导航。
    const links = page.locator('.v-timeline a.v-nav');
    assert.equal(await links.count(), 5);
    for (const [index, mode, destination] of [
      [0, 'transit', '35.0037,135.7596'],
      [2, 'driving', '34.9949,135.785'],
      [3, 'walking', '35.0037,135.7751'],
    ]) {
      const link = links.nth(index);
      const url = new URL(await link.getAttribute('href'));
      assert.equal(url.origin + url.pathname, 'https://www.google.com/maps/dir/');
      assert.equal(url.searchParams.get('api'), '1');
      assert.equal(url.searchParams.get('dir_action'), 'navigate');
      assert.equal(url.searchParams.get('travelmode'), mode);
      assert.equal(url.searchParams.get('destination'), destination);
      assert.equal(url.searchParams.has('origin'), false);
      assert.equal(await link.evaluate(el => el.closest('button')), null);
    }

    await page.unroute('**/weather.json');
    const trip = JSON.parse(await readFile(path.join(outDir, 'trip.json'), 'utf8'));
    const days = Object.fromEntries(trip.days.map(day => [day.date, { code: 0, min: 10, max: 15 }]));
    await page.route('**/weather.json', route => route.fulfill({ json: { days, updatedAt: 123 } }));
    await page.reload();
    await page.waitForSelector('.day-weather');

    // 读失败：一句话，不带状态码和原始错误
    await page.unroute('**/trip.json');
    await page.route('**/trip.json', route => route.fulfill({ status: 500, body: 'boom' }));
    await page.reload();
    await page.waitForSelector('.error-box');
    const text = await page.textContent('.error-box');
    assert.doesNotMatch(text, /500|boom|trip\.json/);
    assert.equal(await page.locator('.cb-loading').count(), 0);

    // 没给 ?lang= 时按浏览器语言（非 zh 兜底 en，不再先看 trip.json；zh 开头走 zh），且读写统一键名 catbox.lang
    const ctxEn = await browser.newContext({ locale: 'fr-FR' });
    const pEn = await ctxEn.newPage();
    await pEn.route('https://unpkg.com/**', route => route.abort());
    await pEn.goto(`${base}/`);
    await pEn.waitForSelector('.map-stage');
    assert.equal(await pEn.evaluate(() => document.documentElement.lang), 'en');
    await pEn.evaluate(() => window.postMessage({ catbox: 'lang', lang: 'zh' }, '*'));
    await pEn.waitForFunction(() => document.documentElement.lang === 'zh-CN');
    assert.equal(await pEn.evaluate(() => localStorage.getItem('catbox.lang')), 'zh');
    await ctxEn.close();

    const ctxZh = await browser.newContext({ locale: 'zh-CN' });
    const pZh = await ctxZh.newPage();
    await pZh.route('https://unpkg.com/**', route => route.abort());
    await pZh.goto(`${base}/`);
    await pZh.waitForSelector('.map-stage');
    assert.equal(await pZh.evaluate(() => document.documentElement.lang), 'zh-CN');
    await ctxZh.close();
  } finally {
    await page.close();
    await browser.close();
    await new Promise(r => server.close(r));
    await rm(top, { recursive: true, force: true });
  }
});
