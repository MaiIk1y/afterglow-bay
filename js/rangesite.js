// 东郊靶场的场地：公路尽头南边的空地，枪口朝着山坡。这里只有摆放和模型（world.js 建城市时调用，
// 所以不能引用会引用 world.js 的模块），打靶的规则在 range.js。
import { GeoBuilder } from './geo.js';
import { vcMat, dirtMat } from './materials.js';
const T = window.THREE, { PI, sin, cos, atan2, hypot } = Math;

// 人站在射击线西边朝东（+x）打。FACE 是木板街景那一排的位置
export const RG = {
  LINE: 1268.4, Z0: 471, Z1: 501, ZC: 486, END: 1311, FACE: 1291, RAIL: 1287.4,
  spot: { x: 1267.45, z: 486, h: PI / 2 },
  // 立靶的位置 [x, z]：前三排在空地上，最后一排在街景中间的豁口后面
  POSTS: [[1279, 475.5], [1278.4, 481], [1280, 486.4], [1278.8, 491.6], [1279.4, 496.6], [1284, 478.6], [1284.6, 493.2], [1303.5, 482.8], [1305, 486], [1303.8, 489.3]],
  // 窗口（从窗台下面升上来）：[z, 离地高]；门洞（从旁边滑出来）：[z, 从哪边来]
  WINS: [[475, 0.72], [493.2, 0.72], [479.2, 2.45], [497.6, 2.45]], DOORS: [[478.3, -1], [496.6, 1]],
  TRAPS: [[1274, 468.6, 1], [1274, 503.4, -1]],
};
const HOLES = [[474.2, 475.8, 1.05, 2.2], [477.7, 478.9, 0, 2.15], [478.6, 479.8, 2.75, 3.8]], HOLES2 = [[492.4, 494, 1.05, 2.2], [496, 497.2, 0, 2.15], [497, 498.2, 2.75, 3.8]];

export function siteRange(L, col) {
  const inR = (x, z) => x > 1238 && x < 1330 && z > 448 && z < 512, gone = new Set();
  for (const k of ['trees', 'pines']) L[k] = L[k].filter(t => { if (!inR(t.x, t.z)) return true; gone.add(`${t.x.toFixed(2)},${t.z.toFixed(2)}`); return false; });
  L.boxes = L.boxes.filter(b => b.x1 - b.x0 > 0.9 || !gone.has(`${((b.x0 + b.x1) / 2).toFixed(2)},${((b.z0 + b.z1) / 2).toFixed(2)}`));
  const S = (text, sub, x, y, z, w, h, ry, bg, fg) => L.signs.push({ text, sub, x, y, z, w, h, ry, bg, fg });
  S('东郊靶场', 'EASTSIDE RANGE', 1258.72, 4.28, 486, 9, 1.25, -PI / 2, '#22392f', '#f3e3c0');
  S('东郊靶场', '前面右转', 1243.9, 2.5, 450.6, 2.6, 1.0, -PI / 2, '#22392f', '#f3e3c0');
  S('办公室', '子弹管够 · 枪口朝山', 1247.2, 3.25, 475, 3.2, 0.72, -PI / 2, '#f3e3c0', '#22392f');
  S('射击请戴耳罩', '枪口永远朝着山坡', 1260.05, 2.3, 499.3, 2.0, 0.8, -PI / 2, '#f2c14a', '#1d2326');
  // 碰撞：射击台（两头留出走道）、边墙、后墙、小屋、街景木板、柱子
  const R = RG; col(R.LINE - 0.1, 472.6, R.LINE + 0.62, 499.4, 1.02);
  for (const z of [R.Z0 - 0.5, R.Z1 + 0.5]) col(1270.4, z - 0.16, R.END, z + 0.16, 1.5);
  col(R.END, R.Z0 - 0.6, R.END + 0.5, R.Z1 + 0.6, 2.7); col(1248, 470.4, 1254.6, 479.6, 3.4);
  for (const [a, b, H] of [[473.2, 481, HOLES], [491, 498.8, HOLES2]]) {
    const cuts = [...new Set([a, b, ...H.flatMap(h => [h[0], h[1]])])].sort((p, q) => p - q);
    for (let i = 0; i < cuts.length - 1; i++) {
      const z0 = cuts[i], z1 = cuts[i + 1], m = (z0 + z1) / 2; let y = 0;
      for (const h of H.filter(h => m > h[0] && m < h[1]).sort((p, q) => p[2] - q[2])) { if (h[2] > y) col(R.FACE - 0.06, z0, R.FACE + 0.06, z1, h[2], y); y = h[3]; }
      col(R.FACE - 0.06, z0, R.FACE + 0.06, z1, 4.2, y);
    }
  }
  for (const [x, z] of R.TRAPS) col(x - 0.9, z - 0.9, x + 0.9, z + 0.9, 1.35);
  for (const z of [471.2, 478.6, 493.4, 500.8]) { col(1260.02, z - 0.08, 1260.18, z + 0.08, 3.4); col(1269.02, z - 0.08, 1269.18, z + 0.08, 3.2); }
  for (const [x, z] of [[1284.4, 483.2], [1284.4, 488.9]]) col(x - 0.4, z - 0.4, x + 0.4, z + 0.4, 0.95);
  for (const z of [474, 486, 498]) col(1260.5, z - 1.1, 1260.95, z + 1.1, 0.46);
  // 晚上：棚子下面、前场、街景前后都有灯
  L.glows.push(...[[1264, 486, 9, 19, 0.75], [1280, 486, 13, 19, 0.52], [1291, 486, 10, 19, 0.5], [1304, 486, 11, 19, 0.5], [1247, 475, 7, 8, 0.5], [1251, 460, 11, 9, 0.22]].map(([x, z, rx, rz, k]) => ({ x, z, rx, rz, k, c: '255,232,196' })));
  L.parking.push({ x: 1249.5, z: 458.5, h: 0 }, { x: 1252.7, z: 458.5, h: 0 });
  L.places.range = { x: 1259, z: 486 };
  L.places.givers.push({ id: 'range', name: '东郊靶场 · 韩教练', who: '韩教练', x: 1265.2, z: 490.2, h: -PI / 2, color: 0xe2a33a });
}

// ---------- 模型 ----------
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, rr = (a, b) => a + rnd() * (b - a);
const mul = (c, k) => { const f = s => Math.max(0, Math.min(255, Math.round((c >> s & 255) * k))); return f(16) << 16 | f(8) << 8 | f(0); };
const WOOD = 0x9a7a52, PLY = 0xb8996a, SLEEPER = 0x4d3b2b, STEEL = 0x4c5358, GREEN = 0x2c463b, CREAM = 0xe6dcc4;

export function buildRange(scene) {
  const g = new GeoBuilder(), cyl = new T.CylinderGeometry(1, 1, 1, 14), tyre = new T.TorusGeometry(0.245, 0.105, 7, 14).rotateX(PI / 2), bag = new T.SphereGeometry(1, 8, 6), R = RG, B = (x0, x1, y0, y1, z0, z1, c, e) => g.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, c, e);
  const post = (x, z, y0, y1, r, c, e) => g.geo(cyl, x, (y0 + y1) / 2, z, r, y1 - y0, r, c, e);
  // 竖着拼的木板墙（x 不变，沿 z 排），holes 是开的洞
  const boards = (x, a, b, y0, y1, t, c, holes = [], w = 0.28) => {
    for (let z = a; z < b - 0.02; z += w) {
      const z1 = Math.min(b, z + w), m = (z + z1) / 2, k = mul(c, rr(0.88, 1.06)); let y = y0;
      for (const h of holes.filter(h => m > h[0] && m < h[1] && h[2] < y1 && h[3] > y0).sort((p, q) => p[2] - q[2])) { if (h[2] > y + 0.01) B(x - t / 2, x + t / 2, y, h[2], z + 0.004, z1 - 0.004, k); y = h[3]; }
      if (y1 > y + 0.01) B(x - t / 2, x + t / 2, y, y1, z + 0.004, z1 - 0.004, k);
    }
  };
  // ---- 射击棚：水泥地、钢柱、木檩条、波纹铁皮顶 ----
  B(1259.02, 1269.28, 0, 0.04, 470.42, 501.58, 0x5a4c38); for (let z = 470.4, i = 0; z < 501; z += 5.2, i++) for (let x = 1259; x < 1269; x += 5.15, i++) B(x + 0.012, x + 5.138, 0, 0.05, z + 0.012, z + 5.188, mul(0xa08c6e, 0.94 + 0.05 * (i % 3)));
  B(1266.2, 1266.34, 0.05, 0.053, 472.6, 499.4, 0xd9b23a);
  const SL = atan2(0.62, 10.6), rf = x => 3.28 + (1269.9 - x) * (0.62 / 10.6);      // 棚顶：西高东低
  for (const z of [471.2, 478.6, 493.4, 500.8]) { post(1260.1, z, 0.05, rf(1260.1) - 0.1, 0.075, GREEN); post(1269.1, z, 0.05, rf(1269.1) - 0.1, 0.075, GREEN); g.box(1264.6, rf(1264.6) - 0.16, z, 10.9, 0.2, 0.12, GREEN, 0, 0, 0, -SL); for (const [x, s] of [[1260.1, 1], [1269.1, -1]]) g.box(x + s * 0.42, rf(x) - 0.5, z, 0.06, 1.05, 0.06, GREEN, 0, 0, 0, -s * 0.85); }
  for (let x = 1260; x < 1270; x += 1.62) B(x - 0.05, x + 0.05, rf(x) - 0.07, rf(x) + 0.04, 470.5, 501.5, 0x7d6346);
  for (let z = 470.35, i = 0; z < 501.6; z += 0.26, i++) g.box(1264.5, rf(1264.5) + 0.075 + (i % 2) * 0.03, z + 0.13, 11.2, 0.03, 0.262, mul(0x8a948f, i % 2 ? 1.0 : 0.82), 0, 0, 0, -SL);
  B(1258.76, 1258.86, 3.6, 4.94, 481.2, 490.8, GREEN); for (const z of [482, 490]) B(1258.86, 1260, 4.1, 4.2, z - 0.05, z + 0.05, GREEN); B(1258.8, 1258.92, 3.86, 3.98, 470.3, 501.7, CREAM); B(1270.02, 1270.12, 3.2, 3.36, 470.3, 501.7, CREAM);
  for (const z of [475, 482.6, 489.4, 497]) { B(1262.4, 1263.9, 3.36, 3.42, z - 0.07, z + 0.07, 0xf6efe0, 1.3); B(1262.4, 1263.9, 3.42, 3.47, z - 0.12, z + 0.12, 0xd8d8d2); }
  // ---- 射击台：台面、立板、隔板、胶垫、弹药盒 ----
  B(R.LINE - 0.12, R.LINE + 0.66, 0.97, 1.03, 472.5, 499.5, WOOD); boards(R.LINE + 0.5, 472.6, 499.4, 0.05, 0.97, 0.03, 0x8a6b47); B(R.LINE - 0.02, R.LINE + 0.02, 0.84, 0.97, 472.6, 499.4, 0x7a5d3d);
  for (let z = 472.8; z < 499.5; z += 2.66) B(R.LINE, R.LINE + 0.5, 0.05, 0.97, z - 0.04, z + 0.04, 0x7a5d3d);
  for (const z of [472.5, 476.2, 479.9, 492.1, 495.8, 499.5]) { B(R.LINE - 0.5, R.LINE + 0.66, 0.05, 1.72, z - 0.025, z + 0.025, 0x35514a); B(R.LINE - 0.52, R.LINE + 0.68, 1.72, 1.76, z - 0.04, z + 0.04, CREAM); }
  for (const z of [474.3, 478, 482.6, 486, 489.4, 494, 497.6]) {
    B(R.LINE, R.LINE + 0.5, 1.03, 1.042, z - 0.42, z + 0.42, 0x25292b);
    const k = rr(-0.1, 0.1); B(R.LINE + 0.3, R.LINE + 0.5, 1.042, 1.15, z + 0.58 + k, z + 0.84 + k, [0xb0482f, 0x3d6b52, 0xc79a3c][Math.floor(rnd() * 3)]); B(R.LINE + 0.29, R.LINE + 0.51, 1.15, 1.16, z + 0.57 + k, z + 0.85 + k, CREAM);
    for (let i = 0; i < 7; i++) g.geo(cyl, R.LINE - rr(0.1, 1.5), 0.056, z + rr(-1.2, 1.2), 0.006, 0.02, 0.006, 0xc9a24a, 0, rr(0, 3), PI / 2);
  }
  for (const z of [474.9, 486.9, 498.2]) { for (const s of [-1, 1]) g.geo(cyl, R.LINE + 0.12, 1.085, z + s * 0.075, 0.045, 0.05, 0.045, 0xd0532f, 0, 0, 0, PI / 2); g.geo(new T.TorusGeometry(0.085, 0.009, 5, 12, PI), R.LINE + 0.12, 1.085, z, 1, 1, 1, 0x25292b, 0, PI / 2); }
  // 长凳、饮水机、装弹壳的桶
  for (const z of [474, 486, 498]) { for (const k of [-0.13, 0.03, 0.19]) B(1260.55 + k, 1260.68 + k, 0.42, 0.46, z - 1.1, z + 1.1, mul(WOOD, rr(0.9, 1.05))); for (const s of [-0.85, 0.85]) B(1260.5, 1260.95, 0.05, 0.42, z + s - 0.04, z + s + 0.04, STEEL); }
  B(1260.3, 1260.62, 0.05, 1.0, 479.6, 479.92, 0xe4e6e4); g.geo(cyl, 1260.46, 1.19, 479.76, 0.13, 0.36, 0.13, 0x4f9ec4); B(1260.62, 1260.63, 0.72, 0.78, 479.7, 479.82, 0x2b6ea0);
  for (const [x, z, c] of [[1266.9, 479.2, 0xc79a3c], [1266.9, 492.8, 0xc79a3c]]) { post(x, z, 0.05, 0.72, 0.26, c); post(x, z, 0.7, 0.725, 0.235, 0x8f6d2c); for (const y of [0.1, 0.38, 0.7]) post(x, z, y, y + 0.03, 0.27, mul(c, 0.8)); }
  // ---- 办公室小屋：横钉的木板、双坡铁皮顶、带灯的窗 ----
  const X0 = 1248, X1 = 1254.6, Z0 = 470.4, Z1 = 479.6, zc = 475, WALL = 0x62756a, W = [[472, 473.7, 1.0, 2.15], [476.5, 477.5, 0, 2.15]];
  for (let y = 0.1; y < 2.8; y += 0.2) {
    const k = mul(WALL, rr(0.93, 1.05)); let z = Z0; for (const h of W) if (y + 0.1 > h[2] && y + 0.1 < h[3]) { B(X0, X0 + 0.08, y, y + 0.192, z, h[0], k); z = h[1]; } B(X0, X0 + 0.08, y, y + 0.192, z, Z1, k);
    B(X1 - 0.08, X1, y, y + 0.192, Z0, Z1, k); for (const q of [Z0, Z1 - 0.08]) B(X0, X1, y, y + 0.192, q, q + 0.08, k);
  }
  for (const [x, c] of [[X0, WALL], [X1 - 0.08, WALL]]) g.prism([[Z0, 2.88], [Z1, 2.88], [zc, 4.5]], x, x + 0.08, c);
  for (const x of [X0 - 0.03, X1 - 0.09]) for (const z of [Z0 - 0.03, Z1 - 0.09]) B(x, x + 0.12, 0, 2.9, z, z + 0.12, CREAM);
  const A = atan2(1.62, 4.6), RL = hypot(1.62, 4.6) + 0.5;
  for (const s of [-1, 1]) { const z = zc + s * (4.6 / 2 + 0.2), y = 2.88 + 1.62 / 2 - 0.02; for (let x = X0 - 0.5, i = 0; x < X1 + 0.5; x += 0.3, i++) g.box(x + 0.15, y + (i % 2) * 0.025, z, 0.302, 0.05, RL, mul(0x7a4438, i % 2 ? 1 : 0.84), 0, 0, s * A); }
  B(X0 - 0.52, X1 + 0.5, 4.5, 4.58, zc - 0.14, zc + 0.14, 0x5c332a);
  for (const h of W) { const d = h[2] === 0; for (const z of [h[0] - 0.08, h[1]]) B(X0 - 0.03, X0 + 0.1, h[2], h[3] + 0.08, z, z + 0.08, CREAM); B(X0 - 0.03, X0 + 0.1, h[3], h[3] + 0.1, h[0] - 0.08, h[1] + 0.08, CREAM); if (!d) { B(X0 - 0.06, X0 + 0.1, h[2] - 0.08, h[2], h[0] - 0.1, h[1] + 0.1, CREAM); B(X0 + 0.04, X0 + 0.06, h[2], h[3], h[0], h[1], 0x6d6650, 1.5); B(X0 + 0.01, X0 + 0.05, h[2], h[3], (h[0] + h[1]) / 2 - 0.025, (h[0] + h[1]) / 2 + 0.025, CREAM); } else { B(X0 + 0.03, X0 + 0.08, 0.05, h[3], h[0], h[1], 0x9a4a32); B(X0 + 0.01, X0 + 0.03, 1.02, 1.1, h[1] - 0.14, h[1] - 0.06, 0xcaa45a); B(X0 - 0.8, X0, 0, 0.12, h[0] - 0.3, h[1] + 0.3, 0x8a7a62); } }
  B(X0 - 0.05, X0, 1.0, 2.1, 474.2, 475.8, 0x6b4f33); for (const [z, y, c] of [[474.35, 1.15, 0xf2ecdc], [474.75, 1.45, 0xf3d37a], [475.2, 1.12, 0xbfe0e0], [474.4, 1.6, 0xe9a58b], [475.25, 1.6, 0xf2ecdc]]) B(X0 - 0.06, X0 - 0.05, y, y + 0.36, z, z + 0.3, c);
  B(X0 - 0.16, X0 - 0.04, 2.3, 2.42, 476.85, 477.15, 0xffe2b0, 1.6); B(X0 - 0.7, X0 - 0.3, 0.02, 0.44, 479, 479.4, 0x9a5a3a); g.geo(bag, X0 - 0.5, 0.66, 479.2, 0.3, 0.3, 0.3, 0x4c6b35);
  // ---- 两侧的枕木墙、后面的挡弹墙和沙坡 ----
  const wall = (x0, x1, z, h) => { for (let y = 0, r = 0; y < h - 0.05; y += 0.26, r++) for (let x = x0 - (r % 2) * 1.2; x < x1; x += 2.4) { const a = Math.max(x0, x), b = Math.min(x1, x + 2.385); if (b - a > 0.05) B(a, b, y, y + 0.252, z - 0.13, z + 0.13, mul(SLEEPER, rr(0.8, 1.25))); } for (let x = x0 + 0.6; x < x1; x += 3.2) B(x, x + 0.14, 0, h + 0.18, z - 0.2, z + 0.2, STEEL); };
  wall(1270.4, R.END, R.Z0 - 0.5, 1.5); wall(1270.4, R.END, R.Z1 + 0.5, 1.5);
  for (let y = 0, r = 0; y < 2.65; y += 0.26, r++) for (let z = R.Z0 - 0.6 - (r % 2) * 1.2; z < R.Z1 + 0.6; z += 2.4) { const a = Math.max(R.Z0 - 0.6, z), b = Math.min(R.Z1 + 0.6, z + 2.385); if (b - a > 0.05) B(R.END, R.END + 0.3, y, y + 0.252, a, b, mul(SLEEPER, rr(0.8, 1.25))); }
  for (let z = R.Z0; z <= R.Z1; z += 3.75) B(R.END - 0.02, R.END + 0.36, 0, 2.85, z - 0.07, z + 0.07, STEEL);
  {      // 沙坡：一整块起伏的坡面，子弹都打在这里面
    const nx = 9, nz = 60, q = new T.PlaneGeometry(4.6, R.Z1 - R.Z0 + 0.4, nx, nz).rotateX(-PI / 2), P = q.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i) + 2.3, z = P.getZ(i), k = x / 4.6, s = k * k * (3 - 2 * k); P.setY(i, -0.05 + 1.75 * s * (1 + 0.16 * sin(z * 0.9) + 0.1 * sin(z * 2.3 + 1)) + (k > 0.05 && k < 0.95 ? rr(-0.07, 0.07) : 0)); }
    q.computeVertexNormals(); g.geo(q, R.END - 2.3, 0, R.ZC, 1, 1, 1, 0x94794d);
  }
  for (let z = R.Z0 + 0.3, k = 0; z < R.Z1; z += 0.72, k++) for (let y = 0; y < 2; y++) if (rnd() > 0.1) g.geo(tyre, R.END - 0.16, 1.98 + y * 0.5, z + (y % 2) * 0.2, 1, 1.5, 1, mul(0x25282a, rr(0.8, 1.3)), 0, 0, 0, PI / 2);
  // ---- 木板搭的街景：左边面馆，右边花店；背后有斜撑 ----
  const F = R.FACE;
  const house = (a, b, H, base, up, trim, aw) => {
    boards(F, a, b, 0, 1.0, 0.1, base, H); boards(F, a, b, 1.0, 2.5, 0.1, up, H); boards(F, a, b, 2.5, 4.2, 0.1, mul(up, 0.93), H); B(F - 0.1, F + 0.08, 4.2, 4.32, a - 0.08, b + 0.08, trim); B(F - 0.1, F + 0.06, 2.45, 2.55, a, b, trim); B(F - 0.08, F + 0.06, 0.96, 1.02, a, H[1][0], trim);
    for (const h of H) { for (const z of [h[0] - 0.07, h[1]]) B(F - 0.09, F + 0.06, h[2], h[3] + 0.07, z, z + 0.07, trim); B(F - 0.09, F + 0.06, h[3], h[3] + 0.08, h[0] - 0.07, h[1] + 0.07, trim); if (h[2] > 0) B(F - 0.16, F + 0.06, h[2] - 0.07, h[2], h[0] - 0.1, h[1] + 0.1, trim); }
    const w = H[0], n = 8, W2 = (w[1] - w[0] + 0.5) / n; for (let i = 0; i < n; i++) g.box(F - 0.32, w[3] + 0.16, w[0] - 0.25 + (i + 0.5) * W2, 0.62, 0.03, W2, i % 2 ? CREAM : aw, 0, 0, 0, 0.5);
    for (let z = a + 0.4; z < b; z += 2.3) { g.box(F + 0.85, 1.55, z, 0.09, 3.6, 0.09, WOOD, 0, 0, 0, 0.5); B(F + 0.05, F + 1.75, 0, 0.1, z - 0.05, z + 0.05, WOOD); B(F + 1.45, F + 1.8, 0.1, 0.24, z - 0.3, z + 0.3, 0xb39a6c); }
  };
  house(473.2, 481, HOLES, 0xa8553c, 0xd9c39a, 0x54392a, 0xb8432f); house(491, 498.8, HOLES2, 0x4f7f78, 0xcfd6c0, 0x2f4a46, 0x3f7f5f);
  // ---- 前场：沙包、靶座、轨道、轮胎摞、油桶、木箱 ----
  for (const [x, z] of R.POSTS) { g.box(x + 0.05, 0.05, z, 0.3, 0.1, 0.74, STEEL); B(x - 0.11, x - 0.1, 0.02, 0.09, z - 0.36, z + 0.36, 0xd98a2b); for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r % 2; i++) g.geo(bag, x - 0.42 + rr(-0.03, 0.03) + r * 0.02, 0.1 + r * 0.155, z - 0.63 + i * 0.42 + (r % 2) * 0.21, 0.19, 0.105, 0.235, mul(0x8f7a50, rr(0.82, 1.12)), 0, rr(-0.15, 0.15), 0, rr(-0.06, 0.06)); }
  for (const s of [-0.16, 0.16]) B(R.RAIL + s - 0.03, R.RAIL + s + 0.03, 0.06, 0.14, 472.4, 499.6, 0x6a5040); for (let z = 472.6; z < 499.6; z += 0.9) B(R.RAIL - 0.32, R.RAIL + 0.32, 0, 0.06, z - 0.09, z + 0.09, mul(SLEEPER, rr(0.85, 1.2))); for (const z of [472.3, 499.7]) { B(R.RAIL - 0.26, R.RAIL + 0.26, 0, 0.42, z - 0.1, z + 0.1, 0xd98a2b); }
  for (const [x, z] of [[1284.4, 483.2], [1284.4, 488.9]]) for (let i = 0; i < 4; i++) g.geo(tyre, x + rr(-0.05, 0.05), 0.11 + i * 0.215, z + rr(-0.05, 0.05), 1.15, 1.05, 1.15, mul(0x25282a, rr(0.85, 1.35)));
  for (const [x, z, c] of [[1275.4, 472.6, 0x9a3b2b], [1276.3, 472.2, 0x2f5d78], [1297, 489.9, 0x2f5d78], [1276, 499.6, 0x9a3b2b], [1299.5, 473.2, 0xc79a3c]]) { post(x, z, 0, 0.88, 0.29, c); for (const y of [0, 0.29, 0.57, 0.85]) post(x, z, y, y + 0.035, 0.302, mul(c, 0.85)); }
  for (const [x, z, s, r] of [[1274.8, 498.7, 0.8, 0.2], [1275, 498.6, 0.6, 0.5], [1296.2, 482.2, 0.9, -0.2]]) { const y = s === 0.6 ? 0.8 : 0; g.box(x, y + s / 2, z, s, s, s, mul(WOOD, 0.95), 0, r); for (const k of [-1, 1]) for (const q of [0.06, s - 0.06]) g.box(x, y + q, z, s + 0.05, 0.1, s + 0.05, mul(WOOD, 0.8), 0, r); }
  // ---- 抛靶房、灯杆、信号旗、路边的牌子 ----
  for (const [x, z, s] of R.TRAPS) { B(x - 0.9, x + 0.9, 0, 1.2, z - 0.9, z + 0.9, 0x8f8b82); B(x - 1, x + 1, 1.2, 1.34, z - 1, z + 1, 0x6f6c65); const q = z + s * 0.9; B(x - 0.55, x + 0.6, 0.72, 1.05, q - 0.02, q + 0.02, 0x1b1d1f); B(x - 0.7, x + 0.75, 0.5, 0.6, q - 0.03, q + 0.03, 0xd98a2b); }
  for (const [x, z] of [[1270.9, 470], [1270.9, 502], [1292.6, 470], [1292.6, 502]]) { post(x, z, 0, 7.2, 0.085, STEEL); B(x - 0.1, x + 0.1, 0, 0.4, z - 0.1, z + 0.1, 0x8f8b82); const s = z < 486 ? 1 : -1; for (const k of [-0.5, 0.5]) { g.box(x + k, 7.1, z + s * 0.28, 0.62, 0.42, 0.14, 0x2b3033, 0, 0, s * 0.5); g.box(x + k, 7.06, z + s * 0.36, 0.52, 0.33, 0.02, 0xfff3dc, 1.8, 0, s * 0.5); } g.box(x, 6.95, z + s * 0.1, 1.3, 0.07, 0.07, STEEL); }
  for (const z of [470.2, 501.8]) { post(1259.3, z, 0, 6, 0.035, 0xdadcd8); g.box(1258.72, 5.62, z, 1.1, 0.62, 0.015, 0xc23a26, 0, 0.12); g.box(1257.68, 5.56, z + 0.1, 0.98, 0.6, 0.015, 0xb03522, 0, -0.1); }
  for (const z of [449.55, 451.65]) B(1243.94, 1244.04, 0, 3.05, z - 0.05, z + 0.05, GREEN); B(1243.94, 1244.02, 1.94, 3.06, 449.2, 452, GREEN);
  for (const x of [1247.9, 1251.1, 1254.3]) for (let k = 0; k < 5; k++) B(x - 0.05, x + 0.05, 0.012, 0.02, 456.2 + k * 1.1, 456.9 + k * 1.1, 0xd8d2c2); for (const x of [1249.5, 1252.7]) B(x - 0.85, x + 0.85, 0, 0.13, 462.2, 462.4, 0xa8a49a);
  const m = new T.Mesh(g.build(), vcMat('static')); m.castShadow = m.receiveShadow = true; scene.add(m);
  // 泥地：停车的空地、走道、整个靶道；边上和草混在一起
  const d = new T.Mesh(new T.PlaneGeometry(92, 66).rotateX(-PI / 2), dirtMat([[1245, 452, 1261, 468, 2.5], [1254, 462, 1262, 502, 2.5], [1269, 470.5, 1311.5, 501.5, 1.2], [1246, 466, 1256, 481, 2], [1256, 447, 1268, 456, 2]], 'range')); d.position.set(1284, 0.02, 480); d.receiveShadow = true; d.renderOrder = -1; scene.add(d);
  return m;
}
