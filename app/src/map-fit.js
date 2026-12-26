// 地图取景和标签朝向（纯计算，像素坐标）：标签按离哪边近朝里放，压着别的标签、标记或角上的按钮就换一边或放到下面、上面；放不下再给那一边多留白
const R = 15;          // 标记半径（含描边）
const LABEL_H = 24;
const GAP = 14;        // 标记中心到标签的距离

const box = (p, w, dir) => {
  if (dir === 'top' || dir === 'bottom') {
    const t = dir === 'top' ? p.y - GAP - LABEL_H : p.y + GAP;
    return { l: p.x - w / 2, r: p.x + w / 2, t, b: t + LABEL_H };
  }
  const l = dir === 'left' ? p.x - GAP - w : p.x + GAP;
  return { l, r: l + w, t: p.y - LABEL_H / 2, b: p.y + LABEL_H / 2 };
};
/** 朝向对应的 Leaflet 标签偏移 */
export const sideOffset = { left: [-GAP, 0], right: [GAP, 0], top: [0, -GAP], bottom: [0, GAP] };
const overlap = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));

/**
 * w 是标签宽；avoid 是角上按钮、提示占的框。返回每个标签的朝向
 * @param {{ x: number, y: number, w: number }[]} points
 * @param {{ w: number, h: number }} size
 * @param {{ l: number, r: number, t: number, b: number }[]} avoid
 */
export function labelSides(points, size, avoid = []) {
  const placed = [];
  return points.map((p, i) => {
    const inward = p.x > size.w / 2 ? 'left' : 'right';
    let best = inward, bestCost = Infinity;
    // 上下只在左右都压着东西时用；上面还有「人在这」的箭头，最后才用
    for (const [dir, base] of [[inward, 0], [inward === 'left' ? 'right' : 'left', 0], ['bottom', 60], ['top', 400]]) {
      const b = box(p, p.w, dir);
      const out = Math.max(0, -b.l) + Math.max(0, b.r - size.w);
      const cost = base + out * 1000
        + [...placed, ...avoid].reduce((s, o) => s + overlap(b, o), 0) * 4
        + points.reduce((s, q, j) => s + (j === i ? 0 : overlap(b, { l: q.x - R, r: q.x + R, t: q.y - R, b: q.y + R })), 0);
      if (cost < bestCost) { best = dir; bestCost = cost; }
    }
    placed.push(box(p, p.w, best));
    return best;
  });
}

/**
 * 算取景：world 是全部要看见的点、labels 是带标签的点（都是缩放 0 级的地图像素坐标，labels 另有 w）。
 * 返回 { zoom, center（0 级坐标）, sides }；四边先按 pad 留白，标签还出边就给那一边多留一点再算。
 * @param {{ world: { x: number, y: number }[], labels: { x: number, y: number, w: number }[], size: { w: number, h: number }, maxZoom: number, snap?: number, minZoom?: number, pad?: { l: number, r: number, t: number, b: number }, avoid?: { l: number, r: number, t: number, b: number }[] }} o
 */
export function fitMap({ world, labels, size, maxZoom, snap = 0.25, minZoom = 2, pad = { l: 60, r: 28, t: 52, b: 44 }, avoid = [] }) {
  const xs = world.map(p => p.x), ys = world.map(p => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const p = { ...pad };
  let got;
  for (let round = 0; round < 6; round++) {
    const w = Math.max(40, size.w - p.l - p.r), h = Math.max(40, size.h - p.t - p.b);
    const raw = Math.min(x1 > x0 ? Math.log2(w / (x1 - x0)) : maxZoom, y1 > y0 ? Math.log2(h / (y1 - y0)) : maxZoom);
    const zoom = Math.max(minZoom, Math.min(maxZoom, Math.floor(raw / snap + 1e-9) * snap)), k = 2 ** zoom;
    // 点的中心放在留白之内那一块的正中
    const center = { x: (x0 + x1) / 2 + (p.r - p.l) / 2 / k, y: (y0 + y1) / 2 + (p.b - p.t) / 2 / k };
    const at = labels.map(q => ({ x: (q.x - center.x) * k + size.w / 2, y: (q.y - center.y) * k + size.h / 2, w: q.w }));
    const sides = labelSides(at, size, avoid);
    got = { zoom, center, sides, at };
    const boxes = at.map((q, i) => box(q, q.w, sides[i]));
    const left = Math.max(0, ...boxes.map(b => 4 - b.l)), right = Math.max(0, ...boxes.map(b => b.r - size.w + 4));
    if (!(left > 0) && !(right > 0)) break;
    p.l = Math.min(size.w * 0.42, p.l + left); p.r = Math.min(size.w * 0.42, p.r + right);
  }
  return got;
}
