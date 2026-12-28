#!/usr/bin/env node
// 校验 trip.json（结构见 app/src/types.ts）：返回 { errors, warnings }，每条带 JSON 路径，方便人和 Agent 直接改。
// 单独用：node scripts/validate.mjs <项目目录或 trip.json>
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { realpathSync } from 'node:fs';

const KINDS = ['act', 'travel', 'buffer', 'free'];
const MODES = ['drive', 'walk', 'subway', 'shuttle', 'flight'];
const THEMES = ['flight', 'highlight', 'city', 'flex'];
const CATEGORIES = ['flight', 'stay', 'car', 'dining', 'ticket'];
const STATUSES = ['booked', 'todo', 'optional', 'free'];
const ALERTS = ['watch', 'urgent'];
const PASS_KINDS = ['qr', 'barcode', 'pdf', 'image'];
const BUDGET_STATUSES = ['paid', 'booked', 'onsite', 'estimate'];
const MMDD = /^(0[1-9]|1[0-2])\/(0[1-9]|[12]\d|3[01])$/;
const HHMM = /^([01]?\d|2\d|3\d|4[0-7]):[0-5]\d$/;
const HTTP = /^https?:\/\//i;

export function validateTrip(trip, { projectDir = '' } = {}) {
  const errors = [], warnings = [];
  const err = (p, m) => errors.push(`${p}: ${m}`);
  const warn = (p, m) => warnings.push(`${p}: ${m}`);
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  const str = (o, k, p, required = true) => {
    if (o[k] === undefined || o[k] === null) { if (required) err(`${p}.${k}`, '缺少字段（字符串）'); return false; }
    if (typeof o[k] !== 'string') { err(`${p}.${k}`, '应为字符串'); return false; }
    return true;
  };
  const link = (o, k, p, required = true) => { if (str(o, k, p, required) && !HTTP.test(o[k])) err(`${p}.${k}`, '应为 http:// 或 https:// 开头的网址'); };
  const oneOf = (o, k, list, p, required = true) => {
    if (o[k] === undefined) { if (required) err(`${p}.${k}`, `缺少字段，可选值：${list.join(' / ')}`); return; }
    if (!list.includes(o[k])) err(`${p}.${k}`, `「${o[k]}」不在可选值里：${list.join(' / ')}`);
  };
  const arr = (o, k, p, required = true) => {
    if (o[k] === undefined) { if (required) err(`${p}.${k}`, '缺少字段（数组）'); return []; }
    if (!Array.isArray(o[k])) { err(`${p}.${k}`, '应为数组'); return []; }
    return o[k];
  };
  const toMin = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };

  if (!isObj(trip)) return { errors: ['trip.json 顶层应为对象'], warnings };
  for (const k of ['id', 'title', 'durationLabel', 'dateRange', 'travelers', 'updatedAt', 'budgetHeadline']) str(trip, k, '$');
  if (trip.lang !== undefined && !['zh', 'en'].includes(trip.lang)) err('$.lang', '只能是 zh 或 en');
  if (trip.startDate !== undefined && !(typeof trip.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(trip.startDate))) err('$.startDate', `「${trip.startDate}」应为 YYYY-MM-DD`);

  const cal = arr(trip, 'calendarDates', '$');
  cal.forEach((d, i) => { if (typeof d !== 'string' || !MMDD.test(d)) err(`$.calendarDates[${i}]`, `「${d}」应为 MM/DD`); });
  if (cal.length % 7) warn('$.calendarDates', `共 ${cal.length} 天，日历按周日–周六 7 列排，建议补齐成 7 的倍数（从行程第一天所在周的周日开始）`);

  const places = isObj(trip.places) ? trip.places : (err('$.places', '缺少字段（对象：编号 → { name, pos: [纬度, 经度] }）'), {});
  for (const [id, pl] of Object.entries(places)) {
    const p = `$.places.${id}`;
    if (!isObj(pl)) { err(p, '应为 { name, pos }'); continue; }
    str(pl, 'name', p);
    for (const k of ['address', 'note', 'phone']) str(pl, k, p, false);
    const ok = Array.isArray(pl.pos) && pl.pos.length === 2 && pl.pos.every(n => typeof n === 'number' && Number.isFinite(n));
    if (!ok) err(`${p}.pos`, '应为 [纬度, 经度] 两个数字');
    else if (Math.abs(pl.pos[0]) > 90 || Math.abs(pl.pos[1]) > 180) err(`${p}.pos`, '纬度/经度超出范围（是不是写反了？）');
  }
  const placeRef = (id, p) => { if (typeof id !== 'string' || !places[id]) err(p, `地点「${id}」不在 places 里`); };

  const bookingsById = new Map((Array.isArray(trip.bookings) ? trip.bookings : []).filter(b => isObj(b) && typeof b.id === 'string' && b.id).map(b => [b.id, b]));
  const days = arr(trip, 'days', '$');
  if (!days.length) err('$.days', '至少要有一天');
  const seenDates = new Set();
  days.forEach((day, i) => {
    const p = `$.days[${i}]`;
    if (!isObj(day)) { err(p, '应为对象'); return; }
    for (const k of ['weekday', 'clock', 'departLabel', 'returnLabel', 'title']) str(day, k, p);
    for (const k of ['shortTag', 'tip', 'part']) str(day, k, p, false);
    if (day.weatherPlace !== undefined) placeRef(day.weatherPlace, `${p}.weatherPlace`);
    if (str(day, 'date', p)) {
      if (!MMDD.test(day.date)) err(`${p}.date`, `「${day.date}」应为 MM/DD`);
      else if (cal.length && !cal.includes(day.date)) warn(`${p}.date`, `${day.date} 不在 calendarDates 里，日历上点不到这一天`);
      if (seenDates.has(day.date)) warn(`${p}.date`, `${day.date} 重复出现，日历只会跳到第一个`);
      seenDates.add(day.date);
    }
    if (day.theme !== undefined) oneOf(day, 'theme', THEMES, p);
    if (day.tzShift !== undefined) {
      const z = day.tzShift;
      if (!isObj(z) || typeof z.fromMinute !== 'number' || typeof z.offsetHours !== 'number' || typeof z.label !== 'string') err(`${p}.tzShift`, '应为 { fromMinute: 数字, offsetHours: 数字, label: 字符串 }');
    }
    const segs = arr(day, 'segments', p);
    if (Array.isArray(day.segments) && !segs.length) err(`${p}.segments`, '至少要有一段安排');
    let prevEnd = null;
    segs.forEach((s, j) => {
      const q = `${p}.segments[${j}]`;
      if (!isObj(s)) { err(q, '应为对象'); return; }
      const okS = str(s, 'start', q) && HHMM.test(s.start), okE = str(s, 'end', q) && HHMM.test(s.end);
      if (s.start !== undefined && !HHMM.test(String(s.start))) err(`${q}.start`, `「${s.start}」应为 HH:MM（跨午夜写 24:30 这样）`);
      if (s.end !== undefined && !HHMM.test(String(s.end))) err(`${q}.end`, `「${s.end}」应为 HH:MM（跨午夜写 24:30 这样）`);
      if (okS && okE) {
        if (toMin(s.end) < toMin(s.start)) err(q, `结束 ${s.end} 早于开始 ${s.start}（跨午夜请写成 24:xx）`);
        if (prevEnd !== null && toMin(s.start) < prevEnd) warn(q, `开始 ${s.start} 早于上一段结束，时间轴会重叠`);
        prevEnd = toMin(s.end);
      }
      oneOf(s, 'kind', KINDS, q);
      str(s, 'label', q);
      str(s, 'note', q, false);
      const booking = s.bookingId ? bookingsById.get(s.bookingId) : undefined;
      if (s.bookingId !== undefined && !booking) err(`${q}.bookingId`, '找不到对应预订');
      if (s.passLabels !== undefined && !booking) err(`${q}.passLabels`, '指定凭证时须关联预订');
      arr(s, 'passLabels', q, false).forEach((label, k) => {
        if (typeof label !== 'string' || !Array.isArray(booking?.passes) || !booking.passes.some(pass => pass?.label === label)) {
          err(`${q}.passLabels[${k}]`, '找不到对应凭证');
        }
      });
      if (s.place !== undefined) placeRef(s.place, `${q}.place`);
      if (s.leg !== undefined) {
        if (!isObj(s.leg)) err(`${q}.leg`, '应为 { from, to, mode, route? }');
        else {
          placeRef(s.leg.from, `${q}.leg.from`); placeRef(s.leg.to, `${q}.leg.to`);
          oneOf(s.leg, 'mode', MODES, `${q}.leg`);
          if (s.leg.route !== undefined && typeof s.leg.route !== 'string') err(`${q}.leg.route`, '应为 routes.json 里的键名');
        }
      }
    });
    (Array.isArray(day.options) ? day.options : []).forEach((o, j) => { if (!isObj(o)) return err(`${p}.options[${j}]`, '应为 { place, note }'); placeRef(o.place, `${p}.options[${j}].place`); str(o, 'note', `${p}.options[${j}]`); });
  });

  const ids = new Set();
  arr(trip, 'bookings', '$').forEach((b, i) => {
    const p = `$.bookings[${i}]`;
    if (!isObj(b)) return err(p, '应为对象');
    for (const k of ['id', 'date', 'title', 'statusLabel', 'notes']) str(b, k, p);
    for (const k of ['time', 'subtitle', 'price', 'confirmation', 'cancelDeadline']) str(b, k, p, false);
    link(b, 'url', p, false);
    if (typeof b.id === 'string') { if (ids.has(b.id)) err(`${p}.id`, `id「${b.id}」重复`); ids.add(b.id); }
    oneOf(b, 'category', CATEGORIES, p);
    oneOf(b, 'status', STATUSES, p);
    if (b.alert !== undefined) oneOf(b, 'alert', ALERTS, p);
    for (const k of ['startDate', 'endDate']) if (b[k] !== undefined && !(typeof b[k] === 'string' && MMDD.test(b[k]))) err(`${p}.${k}`, `「${b[k]}」应为 MM/DD`);
    if (b.startDate === undefined) warn(p, '没写 startDate，预订总表里排不进具体某天');
    else if (seenDates.size && !seenDates.has(b.startDate)) warn(`${p}.startDate`, `${b.startDate} 不在 days 的日期里，预订总表会把它列到表下面「行程外的预订」`);
    arr(b, 'places', p, false).forEach((id, j) => placeRef(id, `${p}.places[${j}]`));
    arr(b, 'passes', p, false).forEach((x, j) => {
      const q = `${p}.passes[${j}]`;
      if (!isObj(x)) return err(q, '应为 { label, kind, value | src }');
      str(x, 'label', q); oneOf(x, 'kind', PASS_KINDS, q); str(x, 'meta', q, false); str(x, 'hint', q, false);
      if (x.value === undefined && x.src === undefined) err(q, '要么给 value（二维码内容），要么给 src（./passes/文件）');
      if (typeof x.src === 'string' && !HTTP.test(x.src)) {
        const file = path.resolve(projectDir, x.src);
        if (!file.startsWith(path.resolve(projectDir, 'passes') + path.sep)) err(`${q}.src`, `${x.src} 不在 passes/ 里：页面只带这个目录，把文件放进去`);
        else if (projectDir && !existsSync(file)) err(`${q}.src`, `找不到文件 ${x.src}（相对项目目录）`);
      }
    });
  });

  const checkIds = new Set();
  arr(trip, 'checklist', '$').forEach((g, i) => {
    const p = `$.checklist[${i}]`;
    if (!isObj(g)) return err(p, '应为 { id, title, items }');
    str(g, 'id', p); str(g, 'title', p);
    arr(g, 'items', p).forEach((it, j) => {
      const q = `${p}.items[${j}]`;
      if (!isObj(it)) return err(q, '应为 { id, text }');
      str(it, 'id', q); str(it, 'text', q); str(it, 'detail', q, false); str(it, 'tag', q, false);
      if (typeof it.id === 'string') { if (checkIds.has(it.id)) err(`${q}.id`, `id「${it.id}」重复，勾选状态会串`); checkIds.add(it.id); }
    });
  });

  arr(trip, 'emergency', '$').forEach((c, i) => { const p = `$.emergency[${i}]`; if (!isObj(c)) return err(p, '应为对象'); str(c, 'title', p); str(c, 'detail', p); for (const k of ['number', 'tel']) str(c, k, p, false); link(c, 'url', p, false); });

  if (!isObj(trip.budget)) err('$.budget', '缺少字段（{ headline, currencyNote, categories }）');
  else {
    str(trip.budget, 'headline', '$.budget'); str(trip.budget, 'currencyNote', '$.budget');
    arr(trip.budget, 'links', '$.budget', false).forEach((l, i) => { if (!isObj(l)) return err(`$.budget.links[${i}]`, '应为 { label, url }'); str(l, 'label', `$.budget.links[${i}]`); link(l, 'url', `$.budget.links[${i}]`); });
    arr(trip.budget, 'categories', '$.budget').forEach((c, i) => {
      const p = `$.budget.categories[${i}]`;
      if (!isObj(c)) return err(p, '应为对象');
      for (const k of ['label', 'amount', 'statusLabel', 'detail']) str(c, k, p);
      if (typeof c.amountNum !== 'number') err(`${p}.amountNum`, '应为数字（用于画比例条）');
      oneOf(c, 'status', BUDGET_STATUSES, p);
    });
  }
  return { errors, warnings };
}

export function validateRoutes(routes) {
  const errors = [];
  if (!routes || typeof routes !== 'object' || Array.isArray(routes)) return ['routes.json 顶层应为对象：{ "起点-终点": { min, km, path } }'];
  for (const [k, r] of Object.entries(routes)) {
    if (!r || !Array.isArray(r.path) || !r.path.every(pt => Array.isArray(pt) && pt.length === 2 && pt.every(Number.isFinite))) errors.push(`routes.${k}.path: 应为 [[纬度, 经度], ...]`);
  }
  return errors;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = path.resolve(process.argv[2] || process.cwd());
  const file = existsSync(arg) && statSync(arg).isDirectory() ? path.join(arg, 'trip.json') : arg;
  let trip;
  try { trip = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { console.error(`读不了 ${file}：${e.message}`); process.exit(1); }
  const { errors, warnings } = validateTrip(trip, { projectDir: path.dirname(file) });
  for (const w of warnings) console.warn(`提醒 ${w}`);
  for (const e of errors) console.error(`错误 ${e}`);
  console.log(errors.length ? `trip.json 有 ${errors.length} 处错误` : `trip.json 没问题${warnings.length ? `（${warnings.length} 条提醒）` : ''}`);
  process.exit(errors.length ? 1 : 0);
}
