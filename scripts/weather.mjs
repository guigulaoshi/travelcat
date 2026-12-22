#!/usr/bin/env node
// 取每天的天气预报（Open-Meteo，免费、不要钥匙），写到 <对话目录>/weather.json；build.mjs 会把它带进行程页。
// 用法：node weather.mjs <对话目录>   取不到（没网、超出预报范围）的天保留上次的结果，不报错退出。
import { realpathSync } from 'node:fs';
import { readFile, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const projectDir = path.resolve(process.argv[2] || process.cwd());
const tripFile = path.join(projectDir, 'trip.json');
const outFile = path.join(projectDir, 'weather.json');
const FORECAST_DAYS = 16;

const exists = p => stat(p).then(() => true, () => false);

/** 行程里的日期是 MM/DD：第一天取 startDate 的年份，没写就取离今天最近、还没过完的那一年；跨年自动加一 */
export function fullDates(trip, today = new Date()) {
  const days = trip.days || [];
  const md = d => String(d.date).match(/(\d{1,2})\/(\d{1,2})/);
  const first = days.length ? md(days[0]) : null;
  if (!first) return [];
  let year;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trip.startDate || '')) year = Number(trip.startDate.slice(0, 4));
  else {
    const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
    const span = days.length + 1;
    year = today.getFullYear() - 1;
    while (Date.UTC(year, Number(first[1]) - 1, Number(first[2])) + span * 86400000 < todayUtc) year += 1;
  }
  let prevMonth = 0;
  return days.map(d => {
    const m = md(d);
    if (!m) return null;
    const month = Number(m[1]);
    if (prevMonth && month < prevMonth) year += 1;
    prevMonth = month;
    return `${year}-${String(month).padStart(2, '0')}-${String(Number(m[2])).padStart(2, '0')}`;
  });
}

/** 本机时区的日期 YYYY-MM-DD（不用 UTC：西边的傍晚会跳到明天） */
export const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** 当天看哪儿的天气：weatherPlace 优先；否则取当天最后一个有坐标、不是 home 的地点（当晚落脚处） */
export function dayPlace(trip, day) {
  const places = trip.places || {};
  if (day.weatherPlace && places[day.weatherPlace]?.pos) return day.weatherPlace;
  const keys = (day.segments || []).flatMap(s => [s.place, s.leg?.to]).filter(k => k && places[k]?.pos);
  const away = keys.filter(k => k !== 'home');
  return (away.length ? away : keys).at(-1) || null;
}

async function main() {
  if (!(await exists(tripFile))) { console.error(`找不到 ${tripFile}`); process.exit(1); }
  const trip = JSON.parse(await readFile(tripFile, 'utf8'));
  const dates = fullDates(trip);
  const old = await readFile(outFile, 'utf8').then(JSON.parse).catch(() => null) || {};   // 天气能重新取，旧的坏了当没有
  const result = { source: 'Open-Meteo', updatedAt: new Date().toISOString(), days: { ...(old.days || {}) } };
  const todayIso = localDay();
  const last = new Date(); last.setDate(last.getDate() + FORECAST_DAYS - 1);
  const limit = localDay(last);
  let got = 0;
  for (const [i, day] of (trip.days || []).entries()) {
    const iso = dates[i];
    const key = dayPlace(trip, day);
    if (!iso || !key || iso < todayIso || iso > limit) continue;
    const [lat, lon] = trip.places[key].pos;
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&timezone=auto&start_date=${iso}&end_date=${iso}`
      + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,snowfall_sum';
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const d = (await res.json()).daily;
      const n = v => (v?.[0] == null ? undefined : Math.round(v[0] * 10) / 10);
      result.days[day.date] = {
        date: iso, place: key, code: d.weather_code?.[0],
        max: n(d.temperature_2m_max), min: n(d.temperature_2m_min),
        pop: d.precipitation_probability_max?.[0] ?? undefined,
        rain: n(d.precipitation_sum), snow: n(d.snowfall_sum),
        fetchedAt: result.updatedAt,
      };
      got += 1;
    } catch (e) {
      console.warn(`提醒 ${day.date} 天气没取到：${e.message}`);
    }
  }
  await writeFile(`${outFile}.tmp`, `${JSON.stringify(result, null, 2)}\n`);
  await rename(`${outFile}.tmp`, outFile);
  console.log(`天气已更新 ${got} 天：${outFile}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) await main();
