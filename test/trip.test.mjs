// 旅行模板：示例能过校验并生成页面，常见写错能被校验拦下
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp as mkdtempRaw, mkdir, readFile, writeFile, cp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateTrip } from '../scripts/validate.mjs';
import { dayPlace } from '../scripts/weather.mjs';
import { defaultDay, fullDates, localDay } from '../app/src/dates.js';

// 用例建的临时目录跑完都删掉
const made = [];
const mkdtemp = async prefix => { const d = await mkdtempRaw(prefix); made.push(d); return d; };
after(() => Promise.all(made.map(d => rm(d, { recursive: true, force: true }))));

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const example = JSON.parse(await readFile(path.join(root, 'example', 'trip.json'), 'utf8'));

test('示例行程没有错误', () => {
  const { errors } = validateTrip(example);
  assert.deepEqual(errors, []);
});

test('常见写错逐条报出路径', () => {
  const bad = structuredClone(example);
  bad.days[0].segments[0].kind = 'walk';
  bad.days[0].segments[1].place = 'nowhere';
  bad.days[0].segments[2].end = '9:5';
  bad.bookings[0].status = 'done';
  bad.places.hotel.pos = [135.7, 35.0, 1];
  bad.checklist[1].items[0].id = bad.checklist[0].items[0].id;
  const { errors } = validateTrip(bad);
  const joined = errors.join('\n');
  for (const p of ['$.days[0].segments[0].kind', '$.days[0].segments[1].place', '$.days[0].segments[2].end', '$.bookings[0].status', '$.places.hotel.pos', '$.checklist[1].items[0].id']) assert.ok(joined.includes(p), `应报 ${p}\n${joined}`);
});

test('预订的 startDate 不在行程那几天里：给提醒，不算错', () => {
  const trip = structuredClone(example);
  trip.bookings[0].startDate = '01/02';
  const { errors, warnings } = validateTrip(trip, { projectDir: path.join(root, 'example') });
  assert.deepEqual(errors, []);
  assert.ok(warnings.some(w => w.startsWith('$.bookings[0].startDate') && w.includes('行程外的预订')), warnings.join('\n'));
});

test('CatBox 对话目录里新建：不放示例、不生成页面；写好真实行程才生成', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'trip-chat-'));
  await mkdir(path.join(dir, '.catbox'), { recursive: true });
  await writeFile(path.join(dir, '.catbox', 'chat.json'), JSON.stringify({ id: 'demo', template: 'trip-planner' }));
  const env = { ...process.env, CATBOX_API: 'http://127.0.0.1:9' };
  const run = script => execFileSync(process.execPath, [path.join(root, 'scripts', script), dir], { stdio: 'pipe', env }).toString();
  const page = path.join(dir, '.catbox', 'tabs', 'itinerary', 'index.html');
  assert.match(run('new-trip.mjs'), /不放示例行程/);
  assert.equal(existsSync(path.join(dir, 'trip.json')), false);
  assert.equal(existsSync(page), false);
  await writeFile(path.join(dir, 'trip.json'), JSON.stringify({ ...example, id: 'seaside', title: '海边两日' }));
  run('new-trip.mjs');   // 已有 trip.json：不覆盖，照常生成
  assert.match(await readFile(page, 'utf8'), /<title>海边两日<\/title>/);
});

test('new-trip 生成可打开的静态页，build 遇到错误不生成', async () => {
  const dir = path.join(await mkdtemp(path.join(tmpdir(), 'trip-')), '东京');
  execFileSync(process.execPath, [path.join(root, 'scripts', 'new-trip.mjs'), dir], { stdio: 'pipe' });
  const outDir = path.join(dir, '.catbox', 'tabs', 'itinerary');
  const html = await readFile(path.join(outDir, 'index.html'), 'utf8');
  assert.match(html, /<title>Kyoto Long Weekend<\/title>/);
  assert.match(html, /trip-data\.js/);
  assert.ok(existsSync(path.join(outDir, 'icon.svg')));
  const data = await readFile(path.join(outDir, 'trip-data.js'), 'utf8');
  assert.match(data, /^window\.__TRIP_DATA__ = /);
  // 双击用 file:// 打开不白屏：脚本和样式内联，不留外链的模块脚本或 crossorigin 样式；图标走本地文件
  assert.doesNotMatch(html, /<script[^>]+src="\.\/assets\//);
  assert.doesNotMatch(html, /<link[^>]+stylesheet[^>]+crossorigin/);
  assert.match(html, /<script type="module">/);
  assert.match(html, /<link rel="icon" href="\.\/icon\.svg"/);

  // 标题里带 $& $' 这类字样原样进 <title>，不被当成替换模式
  const odd = JSON.parse(await readFile(path.join(dir, 'trip.json'), 'utf8'));
  odd.title = "Save $& and $' <fun>";
  await writeFile(path.join(dir, 'trip.json'), JSON.stringify(odd));
  execFileSync(process.execPath, [path.join(root, 'scripts', 'build.mjs'), dir], { stdio: 'pipe' });
  assert.match(await readFile(path.join(outDir, 'index.html'), 'utf8'), /<title>Save \$&amp; and \$' &lt;fun&gt;<\/title>/);

  const broken = JSON.parse(await readFile(path.join(dir, 'trip.json'), 'utf8'));
  delete broken.days;
  await writeFile(path.join(dir, 'trip.json'), JSON.stringify(broken));
  assert.throws(() => execFileSync(process.execPath, [path.join(root, 'scripts', 'build.mjs'), dir], { stdio: 'pipe' }), /\$\.days/);
});

test('别的 Agent App 用的行程静态服务：只认本机地址，出不了发布目录（同名前缀的旁边目录也不行），坏地址不让服务崩', async () => {
  const { spawn } = await import('node:child_process');
  const { mkdir } = await import('node:fs/promises');
  const http = await import('node:http');
  const net = await import('node:net');
  const top = await mkdtemp(path.join(tmpdir(), 'trip-serve-')), dist = path.join(top, 'dist');
  await mkdir(dist); await mkdir(path.join(top, 'dist-old'));
  await writeFile(path.join(dist, 'index.html'), '<p>行程</p>');
  await writeFile(path.join(top, 'dist-old', 'secret.txt'), '旧凭证');
  const port = await new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  const child = spawn(process.execPath, [path.join(root, 'compat', 'open-ui.mjs'), '--serve', dist, '--port', String(port)], { stdio: 'ignore' });
  const get = (p, host = `127.0.0.1:${port}`) => new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: p, headers: { Host: host } }, res => { let body = ''; res.on('data', c => body += c); res.on('end', () => resolve({ status: res.statusCode, body })); }).on('error', reject);
  });
  try {
    let ok = null;
    for (const end = Date.now() + 20000; !ok && Date.now() < end;) { ok = await get('/api/health').catch(() => null); if (!ok) await new Promise(r => setTimeout(r, 100)); }
    assert.equal(ok?.status, 200, '服务起来了');
    assert.equal((await get('/')).status, 200);
    assert.equal((await get('/', `evil.example:${port}`)).status, 403, '别的域名指过来不给');
    assert.equal((await get('/..%2fdist-old%2fsecret.txt')).status, 403, '旁边同名前缀的目录读不到');
    assert.equal((await get('/%E0%A4%A')).status, 400, '坏地址回 400');
    assert.equal((await get('/')).status, 200, '坏地址之后服务还在');
  } finally { child.kill(); }
});

test('天气的「今天」按本机时区算，西边的傍晚不跳到明天', t => {
  const had = process.env.TZ;
  t.after(() => { if (had === undefined) delete process.env.TZ; else process.env.TZ = had; });
  process.env.TZ = 'America/Los_Angeles';
  assert.equal(localDay(new Date('2026-03-02T03:00:00Z')), '2026-03-01');
});

test('天气按天定完整日期和地点：跨年加一，weatherPlace 优先，不看 home', () => {
  const trip = {
    startDate: '2030-12-30',
    places: { home: { pos: [1, 1] }, a: { pos: [2, 2] }, b: { pos: [3, 3] } },
    days: [
      { date: '12/30', segments: [{ place: 'home' }, { leg: { to: 'a' } }] },
      { date: '12/31', segments: [{ place: 'a' }, { place: 'b' }] },
      { date: '01/01', weatherPlace: 'a', segments: [{ place: 'b' }, { leg: { to: 'home' } }] },
    ],
  };
  assert.deepEqual(fullDates(trip), ['2030-12-30', '2030-12-31', '2031-01-01']);
  assert.deepEqual(trip.days.map(d => dayPlace(trip, d)), ['a', 'b', 'a']);
  delete trip.startDate;
  assert.equal(fullDates(trip, new Date(Date.UTC(2031, 0, 20)))[0], '2031-12-30', '整段行程已过就算明年');
  assert.equal(fullDates(trip, new Date(Date.UTC(2030, 11, 31)))[0], '2030-12-30', '正在旅途中算今年');
  const bad = structuredClone(example);
  bad.startDate = '12/30';
  bad.days[0].weatherPlace = 'nowhere';
  const joined = validateTrip(bad).errors.join('\n');
  for (const p of ['$.startDate', '$.days[0].weatherPlace']) assert.ok(joined.includes(p), `应报 ${p}`);
});

test('链接只收 http(s)，凭证文件只收 passes/ 里的（页面只带这个目录）', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'trip-pass-'));
  await cp(path.join(root, 'example', 'trip.json'), path.join(dir, 'passes', 'a.png'));
  await cp(path.join(root, 'example', 'trip.json'), path.join(dir, 'docs', 'a.png'));
  const check = src => { const x = structuredClone(example); x.bookings[0].passes = [{ label: '票', kind: 'image', src }]; return validateTrip(x, { projectDir: dir }).errors; };
  for (const ok of ['./passes/a.png', 'passes/a.png', 'https://example.com/a.png']) assert.deepEqual(check(ok), [], ok);
  for (const no of ['./docs/a.png', './passes/../docs/a.png', './passes/none.png']) assert.match(check(no).join(), /passes\[0\]\.src/, no);

  const bad = structuredClone(example);
  bad.bookings[0].url = 'javascript:alert(1)';
  bad.budget.links = [{ label: '表', url: ' data:text/html,x' }];
  const joined = validateTrip(bad).errors.join('\n');
  for (const p of ['$.bookings[0].url', '$.budget.links[0].url']) assert.ok(joined.includes(p), `应报 ${p}`);
});

test('没记住看哪天时：旅行期间打开今天（本机日期），出发前和回来后打开第一天', () => {
  const trip = { startDate: '2030-12-30', days: [{ date: '12/30' }, { date: '12/31' }, { date: '01/01' }] };
  assert.equal(defaultDay(trip, new Date(2030, 11, 31, 23, 30)), 1);
  assert.equal(defaultDay(trip, new Date(2031, 0, 1, 0, 30)), 2, '跨年');
  assert.equal(defaultDay(trip, new Date(2030, 11, 29)), 0);
  assert.equal(defaultDay(trip, new Date(2031, 0, 2)), 0);
});

test('缺 id 或空 id 的预订不会被段里的空 bookingId / passLabels 误匹配', () => {
  const bad = structuredClone(example);
  bad.bookings.push({ date: '10/10', title: '无编号', category: 'stay', status: 'booked', statusLabel: '已订', notes: '', passes: [{ label: '假票', kind: 'qr', value: 'x' }] });
  bad.days[0].segments[0].passLabels = ['假票'];
  const errs1 = validateTrip(bad).errors.join('\n');
  assert.ok(errs1.includes('$.days[0].segments[0].passLabels'), errs1);
  const bad2 = structuredClone(example);
  bad2.bookings.push({ id: '', date: '10/10', title: '空编号', category: 'stay', status: 'booked', statusLabel: '已订', notes: '' });
  bad2.days[0].segments[0].bookingId = '';
  const errs2 = validateTrip(bad2).errors.join('\n');
  assert.ok(errs2.includes('$.days[0].segments[0].bookingId'), errs2);
});
