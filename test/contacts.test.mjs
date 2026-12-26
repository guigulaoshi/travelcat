// 行程文字里的电话、邮箱：识别规则和平台对话页是同一份，两边不许不一样；地点的地图网址
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { mapsSearch, splitContacts } from '../app/src/contacts.js';

test('识别规则和源头（平台 lib/agent/chat.js）一字不差', async t => {
  const src = await readFile(new URL('../../../platform/lib/agent/chat.js', import.meta.url), 'utf8').catch(() => null);
  if (src === null) return t.skip('脱离平台单独用，没有源头可比');
  const from = src.indexOf('const PHONE_RE'), to = src.indexOf('// 画好的一块里，普通文字中的号码');
  assert.ok(from > 0 && to > from, '源头里找不到这一段');
  const mine = await readFile(new URL('../app/src/contacts.js', import.meta.url), 'utf8');
  assert.equal(mine.split('// —— 照抄开始 ——\n')[1].split('// —— 照抄结束 ——')[0], src.slice(from, to), '先改源头，再整段抄到 app/src/contacts.js');
});

test('拆成文字和链接：电话 tel:、邮箱 mailto:，订单号和日期不动，拼回去还是原文', () => {
  const links = s => splitContacts(s).filter(p => typeof p !== 'string').map(p => p.href);
  const s = '打 +1 555-010-0144 或 (555) 555-0138，写信 hi@example.com；订单号 555-555-0141，03/13 14:00';
  assert.deepEqual(links(s), ['tel:+15550100144', 'tel:5555550138', 'mailto:hi@example.com']);
  assert.equal(splitContacts(s).map(p => p.text ?? p).join(''), s);
  assert.deepEqual(splitContacts('没有'), ['没有']);
  assert.deepEqual(splitContacts(undefined), []);
});

test('地点的地图网址：有地址用名称加地址，没有用坐标', () => {
  const q = p => { const u = new URL(mapsSearch(p)); assert.equal(u.origin + u.pathname, 'https://www.google.com/maps/search/'); assert.equal(u.searchParams.get('api'), '1'); return u.searchParams.get('query'); };
  assert.equal(q({ name: '灯塔 & 小馆', address: '步道 3 号', pos: [1, 2] }), '灯塔 & 小馆 步道 3 号');
  assert.equal(q({ name: '沙滩', pos: [-20.5, 140] }), '-20.5,140');
});
