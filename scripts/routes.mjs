#!/usr/bin/env node
// 给 trip.json 里开车 / 步行 / 接驳的路段查真实道路折线，写进 routes.json（键名「起点-终点」，已有的不重查）。
// 数据来自 OpenStreetMap 的公共 OSRM 演示服务（routing.openstreetmap.de），只适合个人少量使用；查不到的路段地图上画直线。
// 用法：node scripts/routes.mjs <项目目录> [--force]
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { renameRetry } from './portable.mjs';

const dir = path.resolve(process.argv.find((a, i) => i > 1 && !a.startsWith('--')) || process.cwd());
const force = process.argv.includes('--force');
const trip = JSON.parse(await readFile(path.join(dir, 'trip.json'), 'utf8'));
const routesFile = path.join(dir, 'routes.json');
const routes = await readFile(routesFile, 'utf8').then(JSON.parse).catch(() => null) || {};   // 路线能重新查，旧的坏了当没有
const PROFILE = { drive: 'routed-car', shuttle: 'routed-car', walk: 'routed-foot' };
const legs = new Map();
for (const day of trip.days || []) for (const s of day.segments || []) {
  const leg = s.leg;
  if (!leg || !PROFILE[leg.mode]) continue;
  const key = leg.route || `${leg.from}-${leg.to}`;
  if (!force && routes[key]) continue;
  legs.set(key, leg);
}
const round = n => Math.round(n * 1e4) / 1e4;
let ok = 0, failed = 0;
for (const [key, leg] of legs) {
  const a = trip.places?.[leg.from]?.pos, b = trip.places?.[leg.to]?.pos;
  if (!a || !b) { console.warn(`跳过 ${key}：起点或终点不在 places 里`); failed++; continue; }
  const url = `https://routing.openstreetmap.de/${PROFILE[leg.mode]}/route/v1/driving/${a[1]},${a[0]};${b[1]},${b[0]}?overview=simplified&geometries=geojson`;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'catbox-trip-planner' }, signal: AbortSignal.timeout(15000) });
    const j = await res.json();
    const r = j.routes?.[0];
    if (!r) throw new Error(j.message || j.code || `HTTP ${res.status}`);
    routes[key] = { min: Math.round(r.duration / 60), km: Math.round(r.distance / 100) / 10, path: r.geometry.coordinates.map(([lng, lat]) => [round(lat), round(lng)]) };
    console.log(`${key}：${routes[key].km} 公里，约 ${routes[key].min} 分钟`);
    ok++;
  } catch (e) {
    console.warn(`${key} 没查到（${e.message}），地图上画直线`);
    failed++;
  }
  await new Promise(r => setTimeout(r, 1100)); // 公共服务限速：每秒不超过 1 次
}
await writeFile(`${routesFile}.tmp`, `${JSON.stringify(routes)}\n`);
await renameRetry(`${routesFile}.tmp`, routesFile);
console.log(`已写 ${routesFile}：新查 ${ok} 段${failed ? `，${failed} 段没查到` : ''}。再跑 build.mjs 生效。`);
