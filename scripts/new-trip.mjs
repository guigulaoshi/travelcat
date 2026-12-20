#!/usr/bin/env node
// 新建一个旅行项目目录：放一份示例 trip.json（已有就不动），并立即生成页面。
// 用法：node scripts/new-trip.mjs <项目目录>
import { copyFile, mkdir, stat } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.resolve(process.argv[2] || process.cwd());
const target = path.join(dir, 'trip.json');
await mkdir(dir, { recursive: true });
if (await stat(target).then(() => true, () => false)) {
  console.log(`已有 ${target}，不覆盖。`);
} else {
  await copyFile(path.join(here, '..', 'example', 'trip.json'), target);
  console.log(`已放入示例行程：${target}（把内容换成你的行程，id 改成新的）`);
}
execFileSync(process.execPath, [path.join(here, 'build.mjs'), dir], { stdio: 'inherit' });
