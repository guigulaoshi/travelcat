#!/usr/bin/env node
// 新建一个旅行项目目录：放一份示例 trip.json（已有就不动），并立即生成页面。
// CatBox 的对话目录（带 .catbox/chat.json）不放示例：「行程」页保持默认空白页，写好真实的 trip.json 再用 build.mjs 生成。
// 用法：node scripts/new-trip.mjs <项目目录>
import { copyFile, mkdir, stat } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.resolve(process.argv[2] || process.cwd());
const target = path.join(dir, 'trip.json');
const exists = p => stat(p).then(() => true, () => false);
await mkdir(dir, { recursive: true });
const hasTrip = await exists(target);
if (!hasTrip && await exists(path.join(dir, '.catbox', 'chat.json'))) {
  console.log(`CatBox 对话不放示例行程，「行程」页保持空白。照 ${path.join(here, '..', 'example', 'trip.json')} 的结构把用户的真实行程写进 ${target}，再跑 node "${path.join(here, 'build.mjs')}" "${dir}" 生成页面。`);
  process.exit(0);
}
if (hasTrip) {
  console.log(`已有 ${target}，不覆盖。`);
} else {
  await copyFile(path.join(here, '..', 'example', 'trip.json'), target);
  console.log(`已放入示例行程：${target}（把内容换成你的行程，id 改成新的）`);
}
execFileSync(process.execPath, [path.join(here, 'build.mjs'), dir], { stdio: 'inherit' });
