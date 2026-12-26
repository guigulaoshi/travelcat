// 地图取景和标签朝向：各种宽度下标签都不出地图边、不互相压着、不压缩放按钮
import test from 'node:test';
import assert from 'node:assert/strict';
import { fitMap, labelSides, sideOffset } from '../app/src/map-fit.js';

const H = 24, GAP = 14;
const box = (p, side) => {
  const [dx, dy] = sideOffset[side];
  const x = side === 'left' ? p.x + dx - p.w : side === 'right' ? p.x + dx : p.x - p.w / 2;
  const y = side === 'top' ? p.y + dy - H : side === 'bottom' ? p.y + dy : p.y - H / 2;
  return { l: x, r: x + p.w, t: y, b: y + H };
};
const hit = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

test('两个挨着的点在左上角、别的散开：标签全在图里、不重叠，最左的点让开缩放按钮', () => {
  // 缩放 0 级的坐标：左上角两个点几乎贴着
  const pts = [[0, 0, 60], [0.0007, 0.0009, 131], [0.0128, 0.0076, 84], [0.0149, 0.0099, 60], [0.0093, 0.0045, 60], [0.0228, 0.0152, 150]].map(([x, y, w]) => ({ x, y, w }));
  for (const [w, h] of [[358, 363], [508, 366], [812, 270], [846, 366]]) {
    const zoomBox = { l: 0, r: 52, t: 0, b: 80 };
    const got = fitMap({ world: pts, labels: pts, size: { w, h }, maxZoom: 15, avoid: [zoomBox] });
    const boxes = got.at.map((p, i) => box(p, got.sides[i]));
    for (const [i, b] of boxes.entries()) {
      assert.ok(b.l >= 0 && b.r <= w && b.t >= 0 && b.b <= h, `${w} 宽：标签 ${i} 出边 ${JSON.stringify(b)}`);
      assert.ok(!hit(b, zoomBox), `${w} 宽：标签 ${i} 压着缩放按钮`);
      for (let j = i + 1; j < boxes.length; j++) assert.ok(!hit(b, boxes[j]), `${w} 宽：标签 ${i} 和 ${j} 重叠`);
    }
    for (const p of got.at) assert.ok(!hit({ l: p.x - GAP, r: p.x + GAP, t: p.y - GAP, b: p.y + GAP }, { l: 0, r: 44, t: 0, b: 74 }), `${w} 宽：标记压在缩放按钮下`);
  }
});

test('标签朝里放：靠右的朝左，靠左的朝右', () => {
  assert.deepEqual(labelSides([{ x: 20, y: 100, w: 80 }, { x: 340, y: 200, w: 80 }], { w: 360, h: 300 }), ['right', 'left']);
});
