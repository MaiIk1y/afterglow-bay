// 山路的路面。地形网格 5 米一格，弯道和路口里贴不住路：草地会盖到柏油上，车轮也会陷进去。
// 这里按路的中心线精确算路面高度（车和人就站在这个高度上），把冒到柏油上面的地形压下去，路边 1.5 米用草坡接回地形。
import { terrainSlope, landH, onTerrain, settle } from './terrain.js';
const { hypot, abs, min, max, floor, ceil } = Math;
const C = 3, SIDE = 1.5;            // 查表的格子边长；路边草坡的宽度
const cells = new Map(), key = (x, z) => floor(x / C) * 65536 + floor(z / C);
export const PADS = new Map();      // 节点编号 → 山上的路口铺面
export const STRIPS = [];           // 山里的路：{ e, u0, u1 }（u0、u1 是两头路口的外沿）

// 山路的折点隔 6 米，弯道里看得出折角：在折点之间按曲线（Catmull–Rom）取点。返回位置、水平切线 tx tz、坡度 ty
export function fineAt(e, u) {
  const c = e.cum, p = e.pts, n = p.length; u = max(0, min(e.len, u)); let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= u) lo = m; else hi = m; }
  const b = p[lo], d = p[lo + 1], a = p[lo - 1] || b.map((v, i) => 2 * v - d[i]), f = p[lo + 2] || d.map((v, i) => 2 * v - b[i]), t = (u - c[lo]) / (c[lo + 1] - c[lo] || 1), o = [0, 0, 0], g = [0, 0, 0];
  for (let i = 0; i < 3; i++) { const q = d[i] - a[i], r = 2 * a[i] - 5 * b[i] + 4 * d[i] - f[i], s = -a[i] + 3 * b[i] - 3 * d[i] + f[i]; o[i] = b[i] + 0.5 * t * (q + t * (r + t * s)); g[i] = 0.5 * (q + t * (2 * r + 3 * t * s)); }
  const l = hypot(g[0], g[2]) || 1; return { x: o[0], y: o[1], z: o[2], tx: g[0] / l, tz: g[2] / l, ty: g[1] / l };
}
export const stations = (u0, u1, step) => { const n = max(1, ceil((u1 - u0) / step)), a = []; for (let i = 0; i <= n; i++) a.push(u0 + (u1 - u0) * i / n); return a; };
const at = (net, e, u) => (e.fine ? fineAt(e, u) : net.pointAt(e, u));

// 平面凸包（路口铺面的外沿）
export function hull(pts) {
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 1e-9) lo.pop(); lo.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 1e-9) up.pop(); up.push(p); }
  lo.pop(); up.pop(); return lo.concat(up);
}
// 路口铺面的角：各条路在路口外沿的两个角、在节点处的两个角
export function corners(net, nd) {
  const pts = [];
  for (const id of nd.edges) {
    const e = net.edges[id], atA = e.a === nd.id, r = atA ? e.ra : e.rb;
    for (const u of atA ? [0, r] : [e.len, e.len - r]) { const P = at(net, e, u); for (const s of [-1, 1]) pts.push([P.x - P.tz * e.hw * s, P.z + P.tx * e.hw * s]); }
  }
  return pts;
}
// 几条路的坡度不一样：铺面在每条路的那一头和路面对齐，中间按远近平滑过渡
class Pad {
  constructor(net, nd) {
    this.h = hull(corners(net, nd));
    this.arms = nd.edges.map(id => { const e = net.edges[id], atA = e.a === nd.id, P = at(net, e, atA ? e.ra : e.len - e.rb), d = atA ? 1 : -1; return { x: P.x, y: P.y, z: P.z, tx: P.tx * d, tz: P.tz * d, hw: e.hw }; });
  }
  y(x, z) {
    let s = 0, q = 0;
    for (const a of this.arms) { const dx = x - a.x, dz = z - a.z, d = hypot(max(0, -dx * a.tx - dz * a.tz), max(0, abs(dz * a.tx - dx * a.tz) - a.hw)) + 0.05, w = 1 / (d * d); s += w; q += w * a.y; }
    return q / s;
  }
  // 离铺面多远（里面是 0）
  out(x, z) {
    const h = this.h; let inside = true, best = 1e9;
    for (let i = 0; i < h.length; i++) {
      const p = h[i], q = h[(i + 1) % h.length], dx = q[0] - p[0], dz = q[1] - p[1]; if (dx * (z - p[1]) - dz * (x - p[0]) < 0) inside = false;
      const t = max(0, min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz || 1))); best = min(best, hypot(x - p[0] - dx * t, z - p[1] - dz * t));
    }
    return inside ? 0 : best;
  }
}
const put = (x0, z0, x1, z1, s) => { for (let i = floor(x0 / C); i <= floor(x1 / C); i++) for (let j = floor(z0 / C); j <= floor(z1 / C); j++) { const k = i * 65536 + j, a = cells.get(k); if (a) a.push(s); else cells.set(k, [s]); } };

// 地形烘焙完以后调用一次
export function settleRoads(net) {
  cells.clear(); PADS.clear(); STRIPS.length = 0; const probes = [];
  for (const e of net.edges) {
    if (e.deck || e.kind === 'channel' || e.kind === 'ramp' || e.kind === 'freeway' || !e.pts.some(p => onTerrain(p[0], p[2]))) continue;
    const u0 = net.nodes[e.a].junc ? e.ra : 0, u1 = e.len - (net.nodes[e.b].junc ? e.rb : 0), m = e.hw + SIDE, S = stations(u0, u1, 3).map(u => fineAt(e, u)); STRIPS.push({ e, u0, u1 }); e.fine = true;
    for (let k = 0; k < S.length - 1; k++) {
      const A = S[k], B = S[k + 1], dx = B.x - A.x, dz = B.z - A.z;
      put(min(A.x, B.x) - m, min(A.z, B.z) - m, max(A.x, B.x) + m, max(A.z, B.z) + m, { x: A.x, y: A.y, z: A.z, dx, dy: B.y - A.y, dz, q: dx * dx + dz * dz, hw: e.hw, c: 0.9 / hypot(dx, dz), t0: !k && u0 > 0, t1: k === S.length - 2 && u1 < e.len });
    }
    for (let u = u0; u <= u1; u += 1.3) { const P = fineAt(e, u); for (let i = -4; i <= 4; i++) { const l = i / 4 * (e.hw + 0.3), x = P.x - P.tz * l, z = P.z + P.tx * l; if (onTerrain(x, z)) probes.push([x, z, P.y - 0.05]); } }
  }
  for (const nd of net.nodes) {
    if (!nd.junc || !nd.hill) continue; const p = new Pad(net, nd); if (p.h.length < 3) continue; PADS.set(nd.id, p);
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of p.h) { x0 = min(x0, q[0]); x1 = max(x1, q[0]); z0 = min(z0, q[1]); z1 = max(z1, q[1]); }
    put(x0 - SIDE, z0 - SIDE, x1 + SIDE, z1 + SIDE, p); for (let x = x0 - 0.3; x <= x1 + 0.3; x += 1.2) for (let z = z0 - 0.3; z <= z1 + 0.3; z += 1.2) if (p.out(x, z) < 0.35) probes.push([x, z, p.y(x, z) - 0.05]);
  }
  settle(probes);
}

// 山里的地面高度：路面上是路面，路边 1.5 米渐变，别处是地形
export function hillH(x, z) {
  const h = onTerrain(x, z) ? landH(x, z) : 0, a = cells.get(key(x, z)); if (!a) return h; let bd = SIDE, by = 0;
  // d：离柏油边多远（负的是在路面里面，取离中心线最近的那一段）；路口铺面排在后面，只管路以外的地方
  for (const s of a) {
    let d, y; if (s.arms) { if (bd <= 0 || (d = s.out(x, z)) >= bd) continue; y = s.y(x, z); }
    else { const r = ((x - s.x) * s.dx + (z - s.z) * s.dz) / s.q, t = max(0, min(1, r)); if (r < (s.t0 ? 0 : -s.c) || r > 1 + (s.t1 ? 0 : s.c)) continue; d = hypot(x - s.x - s.dx * t, z - s.z - s.dz * t) - s.hw; if (d >= bd) continue; y = s.y + s.dy * t; }
    bd = d; by = y;
  }
  if (bd <= 0) return by; if (bd >= SIDE) return h; const k = bd / SIDE; return by + (h - by) * k * k * (3 - 2 * k);
}
const E = 0.6;
export function hillSlope(x, z) {
  if (!cells.get(key(x, z))) return terrainSlope(x, z);
  return onTerrain(x, z) ? [(hillH(x + E, z) - hillH(x - E, z)) / (2 * E), (hillH(x, z + E) - hillH(x, z - E)) / (2 * E)] : null;
}

// 路边的草坡：里沿贴在柏油下面一点，外沿插进地里。verts(x, y, z) 记一个点，tri(a, b, c) 记一个三角形
export function banks(net, vert, tri) {
  const row = (L, close) => { for (let i = 0; i < L.length - (close ? 0 : 1); i++) { const a = L[i], b = L[(i + 1) % L.length]; for (let k = 0; k < 2; k++) { tri(a[k], a[k + 1], b[k + 1]); tri(a[k], b[k + 1], b[k]); } } };
  const cut = (x, z, nx, nz, y) => [[-0.12, y - 0.01], [0.55, y - 0.045], [SIDE + 0.5, 0]].map(([o, v], i) => { const X = x + nx * o, Z = z + nz * o; return vert(X, i < 2 ? v : min(y - 0.1, landH(X, Z)) - 0.22, Z); });
  for (const { e, u0, u1 } of STRIPS) {
    for (const s of [-1, 1]) {
      let L = [];
      for (const u of stations(u0, u1, 2.5)) {
        const P = fineAt(e, u), nx = -P.tz * s, nz = P.tx * s, x = P.x + nx * e.hw, z = P.z + nz * e.hw;
        if (onTerrain(x, z)) L.push(cut(x, z, nx, nz, P.y)); else { if (L.length > 1) row(L); L = []; }
      }
      if (L.length > 1) row(L);
    }
  }
  for (const p of PADS.values()) {
    const h = p.h, L = []; let cx = 0, cz = 0; for (const q of h) { cx += q[0] / h.length; cz += q[1] / h.length; }
    for (let i = 0; i < h.length; i++) {
      const a = h[(i + h.length - 1) % h.length], b = h[i], c = h[(i + 1) % h.length], l1 = hypot(b[0] - a[0], b[1] - a[1]), l2 = hypot(c[0] - b[0], c[1] - b[1]); let nx = (b[1] - a[1]) / l1 + (c[1] - b[1]) / l2, nz = -(b[0] - a[0]) / l1 - (c[0] - b[0]) / l2; const l = hypot(nx, nz) || 1; nx /= l; nz /= l;
      if (nx * (b[0] - cx) + nz * (b[1] - cz) < 0) { nx = -nx; nz = -nz; } L.push(cut(b[0], b[1], nx, nz, p.y(b[0], b[1])));
      const n = ceil(l2 / 2); let mx = (c[1] - b[1]) / l2, mz = -(c[0] - b[0]) / l2; if (mx * (b[0] - cx) + mz * (b[1] - cz) < 0) { mx = -mx; mz = -mz; } for (let k = 1; k < n; k++) { const x = b[0] + (c[0] - b[0]) * k / n, z = b[1] + (c[1] - b[1]) * k / n; L.push(cut(x, z, mx, mz, p.y(x, z))); }
    }
    row(L, true);
  }
}
