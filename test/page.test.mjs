// 行程页在浏览器里的样子：刷新后留在原处、旅行期间开今天、文字里的联系方式点得开、勾选和链接互不抢、打印不空一大片、菜单不被盖
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import http from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
import { openBrowser } from './_browser.mjs';
const browser = openBrowser ? await openBrowser() : null;
const skip = !browser && '没有无头浏览器';
const dir = await mkdtemp(path.join(tmpdir(), 'trip-page-'));
const out = path.join(dir, '.catbox', 'tabs', 'itinerary');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer(async (req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  if (p === '/shell') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<body style="margin:0"><iframe id="f" style="border:0;width:100%;height:600px"></iframe>'); }
  const body = await readFile(path.join(out, p === '/' ? 'index.html' : p.slice(1))).catch(() => null);
  if (!body) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'text/html' });
  res.end(body);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(async () => { await browser?.close(); server.closeAllConnections?.(); server.close(); await rm(dir, { recursive: true, force: true }); });

const trip = JSON.parse(await readFile(path.join(root, 'example', 'trip.json'), 'utf8'));
trip.id = 'page-test';
trip.startDate = '2030-04-11';
const build = async () => {
  await writeFile(path.join(dir, 'trip.json'), JSON.stringify(trip));
  execFileSync(process.execPath, [path.join(root, 'scripts', 'build.mjs'), dir], { stdio: 'pipe', env: { ...process.env, CATBOX_API: 'http://127.0.0.1:9' } });
};
// 日期接着示例的第一天排：不管示例写的是哪天，都按它自己的年月日算
const first = trip.days[0].date, second = trip.days[1].date;
trip.startDate = `2030-${first.replace('/', '-')}`;
const at = date => new Date(`2030-${date.replace('/', '-')}T12:00:00`);
trip.days[1].segments[0].note = '找不到就打 +1 555-010-0111';
const travelSegment = trip.days[1].segments.find(s => s.leg && s !== trip.days[1].segments[0]);
trip.places[travelSegment.leg.to].address = '42 Junction Rd, Example City';
trip.days[1].tip = '写信 help@example.com';
trip.checklist[0].items[0].detail = '打 +1 555-010-0144 确认';
trip.bookings[0].notes = '电话 +1 555-010-0122，订单号 555-555-0141';
trip.places[Object.keys(trip.places)[0]].address = '1 Example Rd';
trip.bookings[0].places = [Object.keys(trip.places)[0]];
const ticketPlace = 'sample-event';
trip.places[ticketPlace] = { name: 'Sample event', pos: [35, 135] };
trip.days[0].segments[0].bookingId = 'daily-ticket';
trip.days[0].segments[0].passLabels = ['Parking'];
trip.days[0].segments[1].place = ticketPlace;
trip.bookings.push({
  id: 'daily-ticket', category: 'ticket', date: first, startDate: first, title: 'Daily ticket',
  status: 'booked', statusLabel: '已订', notes: '', places: [ticketPlace],
  passes: ['Parking', 'Admission', 'Skating'].map(label => ({ label, kind: 'qr', value: label })),
});
while (trip.checklist.at(-1).items.length < 40) trip.checklist.at(-1).items.push({ id: `extra-${trip.checklist.at(-1).items.length}`, text: '多一项' });
await build();

const open = async (opts = {}, now = new Date('2029-01-01T12:00:00')) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 700 }, ...opts });
  await ctx.route('https://**', r => r.abort());
  const page = await ctx.newPage();
  await page.clock.setFixedTime(now);
  return { ctx, page };
};
const dayShown = f => f.locator('.day-date-label').textContent();

test('逐日时间轴只在指定时段显示已关联凭证，仍兼容按地点匹配的确认号', { skip }, async () => {
  const confPlace = 'sample-dinner';
  const prevSegs = trip.days[0].segments.length, prevBookings = trip.bookings.length;
  trip.places[confPlace] = { name: 'Sample dinner', pos: [35.01, 135.01] };
  trip.days[0].segments.push(
    { start: '22:00', end: '22:15', label: 'Sample admission', kind: 'act', place: ticketPlace, bookingId: 'daily-ticket', passLabels: ['Admission', 'Skating'] },
    { start: '22:15', end: '23:00', label: 'Sample dinner', kind: 'act', place: confPlace },
  );
  trip.bookings.push(
    { id: 'conf-only', category: 'dining', date: first, startDate: first, title: 'Conf only dinner', status: 'booked', statusLabel: '已订', notes: '', places: [confPlace], confirmation: ' CONF-9876 ' },
    { id: 'blank-conf', category: 'dining', date: first, startDate: first, title: 'Blank conf dinner', status: 'booked', statusLabel: '已订', notes: '', places: [confPlace], confirmation: '   ' },
  );
  await build();
  const { ctx, page } = await open();
  try {
    await page.goto(base + '/?lang=en');
    const rows = page.locator('.v-timeline > li');
    const buttons = row => row.locator('.v-pass span');
    await buttons(rows.first()).first().waitFor();
    assert.deepEqual(await buttons(rows.first()).allTextContents(), ['Parking']);
    assert.deepEqual(await buttons(rows.nth(1)).allTextContents(), []);
    const admissionRow = rows.filter({ hasText: 'Sample admission' });
    assert.deepEqual(await buttons(admissionRow).allTextContents(), ['Admission', 'Skating']);
    const confRow = rows.filter({ hasText: 'Sample dinner' });
    assert.equal(await confRow.locator('.v-pass').count(), 0);
    assert.deepEqual(await confRow.locator('.v-passes code').allTextContents(), ['CONF-9876']);
    await admissionRow.getByRole('button', { name: /Skating/ }).click();
    await page.getByRole('dialog').waitFor();
    assert.match(await page.getByRole('dialog').innerText(), /Skating/);
    await page.keyboard.press('Escape');
    await page.locator('.cal-btn').nth(1).click();
    assert.equal(await page.locator('.v-pass').filter({ hasText: /Parking|Admission|Skating/ }).count(), 0);
    assert.equal(await page.locator('.v-passes code').filter({ hasText: 'CONF-9876' }).count(), 0);
  } finally {
    delete trip.places[confPlace];
    trip.days[0].segments.length = prevSegs;
    trip.bookings.length = prevBookings;
    await build();
    await ctx.close();
  }
});

test('页面被外壳换个网址重新载入：还在原来那天、那个页签、那个滚动位置；勾选还在', { skip }, async () => {
  // 改过的行程做完一律还原：没过时也不连累后面几条
  const kept = JSON.stringify(trip), { ctx, page } = await open();
  try {
    const frame = page.frameLocator('#f');
    let n = 0;
    const load = async () => {
      await page.evaluate(u => new Promise(r => { const f = document.getElementById('f'); f.addEventListener('load', r, { once: true }); f.src = u; }), `/?lang=zh&_cb=${++n}`);
      await frame.locator('.tab-nav').waitFor();
    };
    const top = () => page.frames()[1].evaluate(() => Math.round(scrollY));
    const scroll = y => page.frames()[1].evaluate(to => new Promise(r => { addEventListener('scroll', () => requestAnimationFrame(() => r()), { once: true }); scrollTo({ top: to, behavior: 'instant' }); }), y);
    await page.goto(`${base}/shell`);
    await load();
    assert.match(await dayShown(frame), new RegExp(`^${first}`));
    await frame.locator('.cal-btn').nth(1).click();
    await scroll(120);
    trip.days[1].title = '改过的一天';
    await build();
    await load();
    assert.match(await dayShown(frame), new RegExp(`^${second}`), '还在第二天');
    assert.equal(await frame.locator('.day-title-main').textContent(), '改过的一天');
    assert.equal(await top(), 120, '滚动位置还在');

    await frame.locator('.tab-btn').nth(2).click();
    const before = await frame.locator('.check-list li.done').count();
    await frame.locator('.check-row', { hasText: '多一项' }).first().click();
    const done = await frame.locator('.check-list li.done').count();
    assert.equal(done, before + 1);
    await scroll(300);
    trip.checklist.at(-1).items.push({ id: 'new-one', text: '新加的一项' });
    await build();
    await load();
    assert.equal(await frame.locator('.tab-btn').nth(2).getAttribute('aria-selected'), 'true', '还在「清单」');
    assert.equal(await frame.getByText('新加的一项').filter({ visible: true }).count(), 1);
    assert.equal(await top(), 300);
    assert.equal(await frame.locator('.check-list li.done').count(), done, '勾选还在');

    // 手机上切到别的栏时框是藏着的：藏着时刷新，露出来后也回到原处
    await page.evaluate(() => { document.getElementById('f').style.display = 'none'; });
    await page.evaluate(u => new Promise(r => { const f = document.getElementById('f'); f.addEventListener('load', r, { once: true }); f.src = u; }), `/?lang=zh&_cb=${++n}`);
    await page.evaluate(() => { document.getElementById('f').style.display = ''; });
    await page.frames()[1].waitForFunction(() => Math.round(scrollY) === 300);

    // 刷新后这一页短得滚不动：换到长的页签从头看，不跳到旧位置
    const heights = [];
    for (let i = 0; i < await frame.locator('.tab-btn').count(); i++) { await frame.locator('.tab-btn').nth(i).click(); heights.push(await page.frames()[1].evaluate(() => document.querySelector('.app-shell').getBoundingClientRect().height)); }
    const short = heights.indexOf(Math.min(...heights)), long = heights.indexOf(Math.max(...heights));
    await frame.locator('.tab-btn').nth(short).click();
    await page.frames()[1].evaluate(id => sessionStorage.setItem(`catbox-trip-view:${id}`, JSON.stringify({ ...JSON.parse(sessionStorage.getItem(`catbox-trip-view:${id}`)), y: 200 })), trip.id);
    const size = page.viewportSize();
    await page.evaluate(h => { document.getElementById('f').style.height = `${h}px`; }, Math.round((heights[short] + heights[long]) / 2));
    await load();
    await frame.locator('.tab-btn').nth(long).click();
    await page.frames()[1].evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.equal(await top(), 0);
    await page.evaluate(() => { document.getElementById('f').style.height = ''; });
    await page.setViewportSize(size);

    // 换了一趟行程（编号不同）：不带着上一趟的位置
    trip.id = 'another';
    await build();
    await load();
    assert.equal(await frame.locator('.tab-btn').first().getAttribute('aria-selected'), 'true');
    assert.match(await dayShown(frame), new RegExp(`^${first}`));
  } finally { Object.assign(trip, JSON.parse(kept)); await build(); await ctx.close(); }
});

test('没有记住时：旅行期间打开今天，平时第一天；昨天选的那天隔天作废', { skip }, async () => {
  for (const [now, want] of [[at(second), second], [new Date('2029-01-01T12:00:00'), first]]) {
    const { ctx, page } = await open({}, now);
    try { await page.goto(`${base}/`); assert.match(await dayShown(page), new RegExp(`^${want}`)); } finally { await ctx.close(); }
  }
  const { ctx, page } = await open({}, at(first));
  try {
    await page.goto(`${base}/`);
    await page.locator('.cal-btn').nth(0).click();
    await page.clock.setFixedTime(at(second));
    await page.reload();
    assert.match(await dayShown(page), new RegExp(`^${second}`));
  } finally { await ctx.close(); }
});

test('文字里的电话、邮箱、地址点得开；点链接不会顺带勾选或选中那一行', { skip }, async () => {
  const { ctx, page } = await open({}, at(second));
  try {
    await page.goto(`${base}/?lang=zh`);
    const link = href => page.locator(`.app-shell a[href="${href}"]`);
    for (const href of ['tel:+15550100111', 'mailto:help@example.com']) assert.equal(await link(href).getAttribute('target'), '_top', href);
    await page.evaluate(() => document.addEventListener('click', e => { if (e.target.closest('a')) e.preventDefault(); }));
    const street = page.locator('.v-timeline .itinerary-address a', { hasText: '42 Junction Rd, Example City' }).first();
    assert.equal(await street.textContent(), '42 Junction Rd, Example City');
    await street.click();
    assert.equal(await page.locator('.v-timeline li.on').count(), 0, '点地址不选中时段');
    await link('tel:+15550100111').click();
    assert.equal(await page.locator('.v-timeline li.on').count(), 0);
    await page.locator('.v-row').first().click();
    assert.equal(await page.locator('.v-timeline li.on').count(), 1, '点行里别处照样选中');

    await page.locator('.tab-btn').nth(2).click();
    const row = page.locator('.check-list li').first(), was = await row.getAttribute('class');
    await link('tel:+15550100144').click();
    assert.equal(await row.getAttribute('class'), was, '点电话不勾选');
    await row.locator('[role=checkbox]').press('Enter');
    assert.notEqual(await row.getAttribute('class'), was, '键盘能勾选');

    await page.locator('.tab-btn').nth(1).click();
    await page.locator('.m-item', { hasText: trip.bookings[0].title }).locator('.detail-btn').click();
    assert.equal(await link('tel:+15550100122').count(), 1);
    assert.equal(await page.locator('.m-detail a[href^="tel:"]').count(), 1, '订单号不认');
    const map = page.locator('.m-detail a[href^="https://www.google.com/maps/search/"]');
    assert.equal(await map.getAttribute('target'), '_blank');
    assert.match(await map.getAttribute('href'), /1\+Example\+Rd/);
    assert.equal(await page.locator('.app-shell button a').count(), 0, '链接不能套在按钮里');
  } finally { await ctx.close(); }
});

test('预订的日期不在行程那几天里：总表下面另列「行程外的预订」，中英文都有；都在行程里就没有这一块', { skip }, async () => {
  const booking = trip.bookings.at(-1), was = structuredClone(booking), { ctx, page } = await open();
  const show = async lang => { await page.goto(`${base}/?lang=${lang}`); await page.locator('.tab-nav button').filter({ hasText: /预订|Bookings/ }).click(); await page.locator('.booking-matrix').waitFor(); };
  try {
    await show('zh');
    assert.equal(await page.locator('.outside-bookings').count(), 0);
    Object.assign(booking, { startDate: '01/02', date: '01/02' }); delete booking.endDate;
    await build();
    await show('zh');
    assert.equal(await page.locator('.outside-bookings h3').textContent(), '行程外的预订');
    assert.deepEqual(await page.locator('.outside-bookings .m-title').allTextContents().then(l => l.map(x => x.trim())), [was.title]);
    assert.match(await page.locator('.outside-bookings .m-time').textContent(), /^01\/02/);
    assert.equal(await page.locator('.booking-matrix .m-title', { hasText: was.title }).count(), 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '不横向溢出');
    await show('en');
    assert.equal(await page.locator('.outside-bookings h3').textContent(), 'Bookings outside the trip days');
  } finally { for (const k of Object.keys(booking)) delete booking[k]; Object.assign(booking, was); await build(); await ctx.close(); }
});

test('打印：不许拆开的块都不大，放不下时不会整段挪走留一大片空白；菜单不被页签栏盖住', { skip }, async () => {
  const { ctx, page } = await open({ viewport: { width: 718, height: 1047 } });
  try {
    await page.goto(`${base}/?lang=zh`);
    await page.locator('.print-btn').click();
    const covered = await page.locator('.print-menu').evaluate(m => { const r = m.getBoundingClientRect(); return [0.1, 0.5, 0.9].filter(x => !m.contains(document.elementFromPoint(r.left + r.width * x, r.bottom - 3))); });
    assert.deepEqual(covered, []);
    assert.equal(await page.locator('.map-stage').evaluate(m => getComputedStyle(m).isolation), 'isolate', '地图里的提示滚上去不盖住页签栏');
    await page.keyboard.press('Escape');
    await page.emulateMedia({ media: 'print' });
    // 打印时隐藏时间轴里的交互式导航和电子票药丸按钮，保留纯文字地址与确认号
    assert.ok(await page.locator('.v-pass').count() > 0, '第 1 天有电子票按钮');
    assert.equal(
      await page.evaluate(() => [...document.querySelectorAll('.v-nav, .v-pass')].filter(e => getComputedStyle(e).display !== 'none').length),
      0,
      '打印时隐藏导航和电子票按钮',
    );
    await page.locator('.cal-btn').nth(1).click();
    assert.ok(await page.locator('.v-nav').count() > 0, '第 2 天有导航按钮');
    assert.equal(
      await page.evaluate(() => [...document.querySelectorAll('.v-nav, .v-pass')].filter(e => getComputedStyle(e).display !== 'none').length),
      0,
      '第 2 天打印时隐藏导航按钮',
    );
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('.itinerary-address')].some(e => getComputedStyle(e).display !== 'none')), '打印时保留地址文字');
    await page.locator('.cal-btn').nth(0).click();
    // A4 去掉边距高约 1047 像素：不许拆的一块不超过三分之一页
    const big = () => page.evaluate(() => [...document.querySelectorAll('body *')].filter(e => getComputedStyle(e).breakInside.startsWith('avoid') && e.getBoundingClientRect().height > 349).map(e => `${e.className} ${Math.round(e.getBoundingClientRect().height)}`));
    for (const i of [0, 1, 2, 3]) {
      await page.evaluate(n => document.querySelectorAll('.tab-btn')[n].click(), i);
      await page.waitForFunction(n => document.querySelectorAll('.tab-btn')[n].getAttribute('aria-selected') === 'true', i);
      assert.deepEqual(await big(), [], `第 ${i + 1} 个页签`);
    }
    await page.evaluate(() => document.documentElement.classList.add('print-everything'));
    assert.deepEqual(await big(), [], '打印全部');
  } finally { await ctx.close(); }
});

test('窄屏 390px 预订页有跨天列时显示横向滑动提示与右侧渐隐遮罩，且整页不横向溢出', { skip }, async () => {
  const { ctx, page } = await open({ viewport: { width: 390, height: 700 } });
  try {
    for (const [lang, hintRe] of [['zh', /左右滑动/], ['en', /Swipe/]]) {
      await page.goto(`${base}/?lang=${lang}`);
      await page.locator('.tab-btn').nth(1).click();
      await page.locator('.booking-matrix.has-lanes').waitFor();
      const hint = page.locator('.matrix-scroll-hint');
      await hint.waitFor();
      assert.match(await hint.textContent(), hintRe);
      assert.equal(await page.locator('.matrix-shell').getAttribute('data-scroll-more'), 'true');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${lang} 整页不横向溢出`);
      await page.locator('.matrix-wrap').evaluate(el => { el.scrollLeft = el.scrollWidth; el.dispatchEvent(new Event('scroll')); });
      await page.waitForFunction(() => !document.querySelector('.matrix-shell')?.hasAttribute('data-scroll-more'));
    }
  } finally { await ctx.close(); }
});

test('返回键：凭证大图、打印菜单开着时报给外壳，外壳的返回先关最上面那层', { skip }, async () => {
  const booking = trip.bookings[0], was = structuredClone(booking), { ctx, page } = await open();
  try {
    booking.passes = [{ kind: 'qr', label: '入场', value: 'DEMO' }];
    await build();
    await page.goto(`${base}/?lang=zh`);
    await page.locator('.tab-nav').waitFor();
    await page.evaluate(() => { window.__said = []; addEventListener('message', e => { if (e.data?.catbox === 'overlay') __said.push(e.data.open); }); });
    const said = list => page.waitForFunction(want => __said.join() === want, list.join());
    assert.equal(await page.evaluate(() => window.catboxPageBack()), false, '没有浮层时交给外壳');
    await page.locator('.print-btn').click();
    await said([true]);
    assert.equal(await page.evaluate(() => window.catboxPageBack()), true);
    await said([true, false]);
    assert.equal(await page.locator('.print-menu').count(), 0);

    await page.locator('.tab-btn').nth(1).click();
    await page.locator('.m-item', { hasText: booking.title }).getByRole('button', { name: '二维码' }).click();
    await page.locator('.pass-sheet').waitFor();
    await said([true, false, true]);
    await page.evaluate(() => postMessage({ catbox: 'back' }, '*'));
    await said([true, false, true, false]);
    assert.equal(await page.locator('.pass-sheet').count(), 0);
  } finally { for (const k of Object.keys(booking)) delete booking[k]; Object.assign(booking, was); await build(); await ctx.close(); }
});
