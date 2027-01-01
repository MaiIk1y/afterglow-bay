// 北部山区和东边远山的地形。
// 高度先用一个解析函数算（几座山头 + 背后的山脉 + 噪声 + 一条河谷），烘焙成 5 米网格，
// 再把盘山路、别墅平台、山顶广场所在的地方压平。groundAt、树、别墅、小地图都查这张网格；
// 网格的三角形和渲染出来的地形网格一模一样，车轮不会陷进地里或飘在空中。
// 这个文件不碰 THREE（只有建网格的函数用），也能在 Node 里跑，方便出调试图。
import { beachH, DEEP, overSea } from './sea.js';

const CELL = 5;
export const TCELL = CELL;
// 两块网格：北边一块（城市北沿 z = -15 以北），东边一块（出城路障以东）；外沿都伸进海里，到边上已经在水面以下
export const PATCHES = [
  { x0: -240, z0: -1000, nx: 434, nz: 197 },
  { x0: 1310, z0: -15, nx: 124, nz: 213 },
];
for (const P of PATCHES) {
  P.x1 = P.x0 + P.nx * CELL; P.z1 = P.z0 + P.nz * CELL;
  P.h = null;   // 烘焙后的高度（(nx+1) × (nz+1)）
}

// ---------- 噪声（固定种子，JS 里算） ----------
function hash2(i, j) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash2(i, j), b = hash2(i + 1, j), c = hash2(i, j + 1), d = hash2(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// 每一层转个角度，免得噪声的格子方向露出来
const RC = Math.cos(0.62), RS = Math.sin(0.62);
function fbm(x, z, o = 4) {
  let s = 0, a = 0.5;
  for (let k = 0; k < o; k++) { s += a * vnoise(x, z); const t = (x * RC - z * RS) * 2.03; z = (x * RS + z * RC) * 2.03 + 17.1; x = t + 3.7; a *= 0.5; }
  return s;
}
// 山脊噪声：|2n-1| 翻过来，得到一道道尖的山脊
function ridged(x, z, o = 4) {
  let s = 0, a = 0.5;
  for (let k = 0; k < o; k++) { const r = 1 - Math.abs(2 * vnoise(x, z) - 1); s += a * r * r; const t = (x * RC - z * RS) * 2.07; z = (x * RS + z * RC) * 2.07 + 9.3; x = t + 5.1; a *= 0.5; }
  return s;
}
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- 自然地形 ----------
// 山头：x, z, 高, 东西向半径, 南北向半径（高斯包）
const PEAKS_N = [
  [282, -302, 44, 130, 105],    // 云顶（天文台）
  [870, -318, 52, 135, 100],    // 电视塔山
  [578, -352, 38, 170, 105],    // 中间的山脊
  [10, -250, 32, 80, 70],       // 望海崖（西边临海）
  [1095, -280, 34, 160, 120],   // 东边的小山
  [1460, -330, 56, 190, 150],   // 东北远山
];
const PEAKS_E = [
  [1530, 280, 70, 150, 260],
  [1570, 700, 58, 140, 200],
  [1480, 60, 40, 120, 140],
];
function bumps(list, x, z) {
  let h = 0;
  for (const [px, pz, ph, sx, sz] of list) {
    const u = (x - px) / sx, v = (z - pz) / sz, q = u * u + v * v;
    if (q < 12) h += ph * Math.exp(-0.5 * q);
  }
  return h;
}
// 河谷：从山上下来，接城里的清水河（河道中心 x ≈ 710）
export const CREEK_X = 710;

export function naturalH(x, z) {
  let h = 0;
  const d = -15 - z;   // 离城市北沿多远（往北为正）
  if (d > 0) {
    const n1 = fbm(x / 170 + 3.1, z / 170 + 7.7), n2 = fbm(x / 46 + 11.3, z / 46 + 2.9, 3);
    let hn = bumps(PEAKS_N, x, z)
      + 4 * ss(0, 150, d)
      + ss(330, 760, d) * (60 + 120 * ridged(x / 260 + 5.0, z / 260 + 2.0))
      + 9 * (ridged(x / 90 + 1.3, z / 90 + 6.1, 3) - 0.35) * ss(60, 200, d)
      + (n1 - 0.47) * 14 * ss(10, 140, d)
      + (n2 - 0.45) * 3 * ss(10, 60, d);
    hn -= 15 * Math.exp(-0.5 * ((x - CREEK_X) / 36) ** 2) * ss(20, 150, d) * (1 - ss(250, 330, d));
    h = Math.max(0, hn) * ss(0, 45, d);
  }
  const e = x - 1310;   // 出城以后
  if (e > 0) {
    const n3 = fbm(x / 150 + 1.7, z / 150 + 9.1);
    const he = (bumps(PEAKS_E, x, z) + 18 * ss(0, 260, e) + (n3 - 0.45) * 20 * ss(0, 120, e)
      + ss(110, 380, e) * (14 + 64 * ridged(x / 210 + 2.2, z / 210 + 4.4))
      + 8 * (ridged(x / 80 + 3.7, z / 80 + 1.9, 3) - 0.35) * ss(40, 160, e)) * ss(0, 70, e);
    h = Math.max(h, Math.max(0, he) * (1 - ss(925, 980, z)));
  }
  // 岛的边：北边、东边的山到了海边落成石滩和山崖，岸线弯弯曲曲；水线以下继续往下沉
  if (d > 700 || e > 380) {
    const w = (fbm(x / 120 + 2.2, z / 120 + 5.5, 3) - 0.44) * 120;
    h *= (1 - ss(800, 925, d + w)) * (1 - ss(440, 560, e + w));
    h -= 9 * Math.max(ss(880, 975, d + w), ss(520, 605, e + w));
  }
  h -= 8 * ss(995, 1018, z);
  // 西边是海：山在岸边成了陡崖；紧挨着城的那一小段接上沙滩的斜坡
  if (x < -45) {
    h *= ss(-72, -52, x);
    const k = ss(0, 60, d);
    h += beachH(x) * (1 - k) - 8 * ss(-64, -92, x) * k;
  }
  return h;
}

// ---------- 盘山路 ----------
// from / to：'grid i,j'（城市路口）或节点名；end 表示断头路（尽头是回车场，flat 米内不许有坡）
// 控制点用向心 Catmull-Rom 样条连起来，每 6 米一个点
export const HILL_ROADS = [
  { name: '云顶路', from: 'grid 7,0', to: 'SUM', pts: [[462, 0], [462, -28], [456, -56], [428, -80], [372, -95], [310, -104], [250, -112], [210, -121], [182, -133], [171, -152], [181, -171], [208, -179], [262, -182], [332, -188], [400, -196], [440, -206], [460, -224], [452, -244], [424, -255], [394, -260], [350, -268], [322, -278], [300, -288]] },
  { name: '观星路', from: 'SUM', to: 'OBS', end: true, pts: [[300, -288], [284, -292], [266, -296]] },
  { name: '山脊路', from: 'SUM', to: 'TVJ', pts: [[300, -288], [304, -308], [326, -326], [378, -336], [450, -340], [520, -344], [590, -345], [662, -337], [736, -322], [806, -304], [850, -290], [880, -285]] },
  { name: '塔下路', from: 'TVJ', to: 'TV', end: true, pts: [[880, -285], [882, -298], [879, -312]] },
  { name: '东岭路', from: 'grid 13,0', to: 'TVJ', pts: [[914, 0], [914, -35], [925, -74], [964, -99], [1028, -111], [1066, -121], [1086, -139], [1080, -158], [1052, -168], [998, -172], [930, -178], [892, -188], [872, -204], [874, -223], [896, -235], [938, -241], [970, -247], [991, -262], [984, -280], [952, -290], [912, -289], [880, -285]] },
  { name: '望海路', from: 'grid 0,0', to: 'WV', end: true, pts: [[0, 0], [-3, -32], [-4, -72], [4, -110], [25, -140], [62, -158], [104, -167], [136, -176], [156, -192], [152, -211], [128, -221], [100, -224], [66, -226], [36, -232], [16, -241]] },
];
export const HILL = { grade: 0.105, flatJ: 16, flatEnd: 24 };

// 向心 Catmull-Rom：返回 [[x, z], ...]，相邻点大约 step 米
export function spline(ctrl, step = 6) {
  const P = ctrl.map(p => [p[0], p[1]]);
  const n = P.length;
  const ext = [[2 * P[0][0] - P[1][0], 2 * P[0][1] - P[1][1]], ...P, [2 * P[n - 1][0] - P[n - 2][0], 2 * P[n - 1][1] - P[n - 2][1]]];
  const dense = [];
  for (let i = 1; i < ext.length - 2; i++) {
    const p0 = ext[i - 1], p1 = ext[i], p2 = ext[i + 1], p3 = ext[i + 2];
    const tj = (a, b) => Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.5) || 1e-4;
    const t0 = 0, t1 = t0 + tj(p0, p1), t2 = t1 + tj(p1, p2), t3 = t2 + tj(p2, p3);
    const seg = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 1.5));
    for (let s = 0; s < seg; s++) {
      const t = t1 + ((t2 - t1) * s) / seg;
      const L = (a, b, ta, tb) => [(a[0] * (tb - t) + b[0] * (t - ta)) / (tb - ta), (a[1] * (tb - t) + b[1] * (t - ta)) / (tb - ta)];
      const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3);
      const B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3);
      dense.push(L(B1, B2, t1, t2));
    }
  }
  dense.push(P[n - 1]);
  // 按弧长重采样
  const cum = [0];
  for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const len = cum[cum.length - 1], m = Math.max(2, Math.round(len / step));
  const out = [];
  let k = 0;
  for (let s = 0; s <= m; s++) {
    const u = (len * s) / m;
    while (k < cum.length - 2 && cum[k + 1] < u) k++;
    const f = (u - cum[k]) / (cum[k + 1] - cum[k] || 1);
    out.push([dense[k][0] + (dense[k + 1][0] - dense[k][0]) * f, dense[k][1] + (dense[k + 1][1] - dense[k][1]) * f]);
  }
  out[0] = P[0]; out[out.length - 1] = P[n - 1];
  return out;
}

// 沿路的高度：先取自然地形并平滑，再限坡（两头路口附近更平），最后再平滑一遍。
// y0 / y1：两头的高度（null = 不固定）；flat0 / flat1：两头各多少米内坡度不超过 3%
export function profile(xz, y0, y1, flat0, flat1, grade = HILL.grade) {
  const n = xz.length;
  const s = [0];
  for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(xz[i][0] - xz[i - 1][0], xz[i][1] - xz[i - 1][1]));
  const L = s[n - 1];
  const raw = xz.map(p => naturalH(p[0], p[1]));
  // 平滑（±24 米）
  let y = raw.map((_, i) => {
    let a = 0, w = 0;
    for (let j = 0; j < n; j++) { const d = Math.abs(s[j] - s[i]); if (d <= 24) { const k = 1 - d / 26; a += raw[j] * k; w += k; } }
    return a / w;
  });
  if (y0 !== null) y[0] = y0;
  if (y1 !== null) y[n - 1] = y1;
  // 每一段允许的坡度：两头 flat0 / flat1 米以内是平路口（断头路那头更平）
  const gSeg = i => {
    const m = (s[i] + s[i - 1]) / 2;
    if (m < flat0) return 0.03;
    if (L - m < flat1) return y1 === null ? 0.015 : 0.03;
    return grade;
  };
  for (let it = 0; it < 6; it++) {
    for (let i = 1; i < n; i++) { const d = (s[i] - s[i - 1]) * gSeg(i); y[i] = Math.min(y[i - 1] + d, Math.max(y[i - 1] - d, y[i])); }
    if (y1 !== null) y[n - 1] = y1;
    for (let i = n - 2; i >= 0; i--) { const d = (s[i + 1] - s[i]) * gSeg(i + 1); y[i] = Math.min(y[i + 1] + d, Math.max(y[i + 1] - d, y[i])); }
    if (y0 !== null) y[0] = y0;
  }
  // 竖曲线：轻轻平滑，免得坡顶把车弹起来
  for (let it = 0; it < 4; it++) {
    const z = y.slice();
    for (let i = 1; i < n - 1; i++) z[i] = (y[i - 1] + 2 * y[i] + y[i + 1]) / 4;
    y = z;
    if (y0 !== null) y[0] = y0;
    if (y1 !== null) y[n - 1] = y1;
  }
  return { y, s, len: L, raw };
}

// ---------- 烘焙：自然地形 → 平台 → 路面 ----------
// plats：{ x0, z0, x1, z1, y, blend }（矩形）或 { x, z, r, y, blend }（圆）
// roads：{ pts: [[x, y, z], ...], hw }
export function bakeTerrain(roads, plats) {
  for (const P of PATCHES) {
    const W = P.nx + 1, H = P.nz + 1, h = new Float32Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) h[j * W + i] = naturalH(P.x0 + i * CELL, P.z0 + j * CELL);
    P.h = h;
    P.nat = h.slice();
  }
  // 平台：矩形内完全压平，外面 blend 米内渐变回自然地形
  for (const q of plats) {
    const bl = q.blend ?? 10;
    const bx0 = (q.r ? q.x - q.r : q.x0) - bl, bx1 = (q.r ? q.x + q.r : q.x1) + bl;
    const bz0 = (q.r ? q.z - q.r : q.z0) - bl, bz1 = (q.r ? q.z + q.r : q.z1) + bl;
    eachVertex(bx0, bz0, bx1, bz1, (P, k, x, z) => {
      let d;
      if (q.r) d = Math.hypot(x - q.x, z - q.z) - q.r;
      else { const dx = Math.max(q.x0 - x, 0, x - q.x1), dz = Math.max(q.z0 - z, 0, z - q.z1); d = Math.hypot(dx, dz); }
      const w = 1 - ss(0, bl, d);
      if (w > 0) P.h[k] = P.h[k] + (q.y - P.h[k]) * w;
    });
  }
  // 路面：路面以内（含路肩 1 米）贴着路面往下 5 厘米，外面 14 米渐变；几条路挨着的地方取影响最大的那条
  const FULL = 1.2, BL = 14;
  const best = new Map();
  for (const r of roads) {
    const p = r.pts;
    for (let k = 0; k < p.length - 1; k++) {
      const a = p[k], b = p[k + 1], R = r.hw + FULL + BL;
      eachVertex(Math.min(a[0], b[0]) - R, Math.min(a[2], b[2]) - R, Math.max(a[0], b[0]) + R, Math.max(a[2], b[2]) + R, (P, idx, x, z) => {
        const dx = b[0] - a[0], dz = b[2] - a[2], L2 = dx * dx + dz * dz || 1;
        let t = ((x - a[0]) * dx + (z - a[2]) * dz) / L2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const d = Math.hypot(x - a[0] - dx * t, z - a[2] - dz * t);
        const w = 1 - ss(r.hw + FULL, r.hw + FULL + BL, d);
        if (w <= 0) return;
        const key = PATCHES.indexOf(P) * 1e7 + idx;
        const o = best.get(key);
        if (!o || w > o.w || (w === o.w && d < o.d)) best.set(key, { w, d, y: a[1] + (b[1] - a[1]) * t - 0.05 });
      });
    }
  }
  for (const [key, o] of best) {
    const P = PATCHES[Math.floor(key / 1e7)], k = key % 1e7;
    P.h[k] = P.h[k] + (o.y - P.h[k]) * o.w;
  }
  syncSeam();
}
// 对矩形范围内的每个网格点调用 fn(P, 下标, x, z)；东边那块的第一行和北边那块的最后一行是同一排点，只算北边的，最后 syncSeam 抄过去
function eachVertex(x0, z0, x1, z1, fn) {
  for (const P of PATCHES) {
    const i0 = Math.max(0, Math.ceil((x0 - P.x0) / CELL)), i1 = Math.min(P.nx, Math.floor((x1 - P.x0) / CELL));
    const j0 = Math.max(P === PATCHES[0] ? 0 : 1, Math.ceil((z0 - P.z0) / CELL)), j1 = Math.min(P.nz, Math.floor((z1 - P.z0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(P, j * (P.nx + 1) + i, P.x0 + i * CELL, P.z0 + j * CELL);
  }
}
export function syncSeam() {
  const N = PATCHES[0], E = PATCHES[1];
  for (let i = 0; i <= E.nx; i++) E.h[i] = N.h[N.nz * (N.nx + 1) + (E.x0 + i * CELL - N.x0) / CELL];
}

// ---------- 查询 ----------
function patchAt(x, z) {
  for (const P of PATCHES) if (x >= P.x0 && x <= P.x1 && z >= P.z0 && z <= P.z1) return P;
  return null;
}
// 地形高度（和渲染的三角形一致：每格沿 (i,j)→(i+1,j+1) 对角线分成两个三角形）；不在地形上返回 NaN
export function terrainH(x, z, nat = false) {
  const P = patchAt(x, z);
  if (!P || !P.h) return NaN;
  const h = nat ? P.nat : P.h, W = P.nx + 1;
  let fx = (x - P.x0) / CELL, fz = (z - P.z0) / CELL;
  let i = Math.floor(fx), j = Math.floor(fz);
  if (i >= P.nx) i = P.nx - 1;
  if (j >= P.nz) j = P.nz - 1;
  fx -= i; fz -= j;
  const k = j * W + i, h00 = h[k], h10 = h[k + 1], h01 = h[k + W], h11 = h[k + W + 1];
  return fx > fz ? h00 + (h10 - h00) * fx + (h11 - h10) * fz : h00 + (h11 - h01) * fx + (h01 - h00) * fz;
}
// 坡度（梯度，按所在那个三角形）
export function terrainSlope(x, z) {
  const P = patchAt(x, z);
  if (!P || !P.h) return null;
  const h = P.h, W = P.nx + 1;
  let fx = (x - P.x0) / CELL, fz = (z - P.z0) / CELL;
  let i = Math.floor(fx), j = Math.floor(fz);
  if (i >= P.nx) i = P.nx - 1;
  if (j >= P.nz) j = P.nz - 1;
  fx -= i; fz -= j;
  const k = j * W + i, h00 = h[k], h10 = h[k + 1], h01 = h[k + W], h11 = h[k + W + 1];
  return fx > fz ? [(h10 - h00) / CELL, (h11 - h10) / CELL] : [(h11 - h01) / CELL, (h01 - h00) / CELL];
}
// 让地形在每个给定的点 [x, z, y] 上都不高于 y：先把超过的压下去，再在不超的前提下尽量抬回原来的高度（只动路底下、路边的那几个顶点）
export function settle(probes) {
  const N = PATCHES[0], E = PATCHES[1], ids = new Map(), own = [], h = [], Q = [], use = [];
  // 两块地形的接缝是同一排点，只记北边那块的
  const loc = (P, k) => { if (P === E && k <= E.nx) { k = N.nz * (N.nx + 1) + (E.x0 + k * CELL - N.x0) / CELL; P = N; } const g = k + (P === E ? 1e7 : 0); let v = ids.get(g); if (v === undefined) { ids.set(g, (v = h.length)); own.push([P, k]); h.push(P.h[k]); use.push([]); } return v; };
  for (const [x, z, y] of probes) {
    const P = patchAt(x, z); if (!P) continue; let fx = (x - P.x0) / CELL, fz = (z - P.z0) / CELL; const i = Math.min(P.nx - 1, Math.floor(fx)), j = Math.min(P.nz - 1, Math.floor(fz)); fx -= i; fz -= j;
    const a = j * (P.nx + 1) + i, b = fx > fz ? a + 1 : a + P.nx + 1, c = a + P.nx + 2, q = [loc(P, a), loc(P, b), loc(P, c), 1 - Math.max(fx, fz), Math.abs(fx - fz), Math.min(fx, fz), y];
    for (let n = 0; n < 3; n++) if (q[3 + n] > 0.02) use[q[n]].push([q, q[3 + n]]); Q.push(q);
  }
  const h0 = h.slice(), over = q => h[q[0]] * q[3] + h[q[1]] * q[4] + h[q[2]] * q[5] - q[6];
  for (let n = 0; n < 80; n++) { let w = 0; for (const q of Q) { const e = over(q); if (e <= 0) continue; w = Math.max(w, e); const s = e / (q[3] * q[3] + q[4] * q[4] + q[5] * q[5]); for (let k = 0; k < 3; k++) h[q[k]] -= s * q[3 + k]; } if (w < 0.003) break; }
  for (let n = 0; n < 24; n++) for (let v = 0; v < h.length; v++) { let up = h0[v] - h[v]; if (up < 0.01) continue; for (const [q, w] of use[v]) up = Math.min(up, -over(q) / w * 0.6); if (up > 0) h[v] += up; }
  own.forEach(([P, k], v) => { P.h[k] = h[v]; }); syncSeam();
}
// 在不在地形网格那两片（北边 z < -15，或者出城以东）
export const onTerrain = (x, z) => z < PATCHES[0].z1 || x > PATCHES[1].x0;
// 地面高度：岛里面不低于 0，岸边、海里是真实的海底；网格外面都是深海
export function landH(x, z) {
  const h = terrainH(x, z);
  if (h !== h) return DEEP;
  return h < 0 && !overSea(x, z) ? 0 : h;
}

// ---------- 网格 ----------
// 每块网格按 192 米分块，返回 BufferGeometry 列表（法线按高度差算，接缝处一致）
export function terrainGeometries(T, chunk = 192) {
  const out = [];
  const n = Math.round(chunk / CELL);
  for (const P of PATCHES) {
    const W = P.nx + 1, h = P.h;
    const H = (i, j) => {
      i = Math.max(0, Math.min(P.nx, i)); j = Math.max(0, Math.min(P.nz, j));
      return h[j * W + i];
    };
    for (let cj = 0; cj < P.nz; cj += n) for (let ci = 0; ci < P.nx; ci += n) {
      const ni = Math.min(n, P.nx - ci), nj = Math.min(n, P.nz - cj);
      const pos = new Float32Array((ni + 1) * (nj + 1) * 3), nrm = new Float32Array((ni + 1) * (nj + 1) * 3);
      let v = 0;
      for (let j = 0; j <= nj; j++) for (let i = 0; i <= ni; i++) {
        const gi = ci + i, gj = cj + j;
        pos[v] = P.x0 + gi * CELL; pos[v + 1] = H(gi, gj); pos[v + 2] = P.z0 + gj * CELL;
        // 中心差分；网格边上用全局高度函数补，接缝两边的法线一样
        const hl = gi > 0 ? H(gi - 1, gj) : naturalH(P.x0 + (gi - 1) * CELL, P.z0 + gj * CELL);
        const hr = gi < P.nx ? H(gi + 1, gj) : naturalH(P.x0 + (gi + 1) * CELL, P.z0 + gj * CELL);
        const hu = gj > 0 ? H(gi, gj - 1) : naturalH(P.x0 + gi * CELL, P.z0 + (gj - 1) * CELL);
        const hd = gj < P.nz ? H(gi, gj + 1) : naturalH(P.x0 + gi * CELL, P.z0 + (gj + 1) * CELL);
        const nx = hl - hr, ny = 2 * CELL, nz = hu - hd, l = Math.hypot(nx, ny, nz);
        nrm[v] = nx / l; nrm[v + 1] = ny / l; nrm[v + 2] = nz / l;
        v += 3;
      }
      const idx = [];
      const R = ni + 1;
      for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) {
        const a = j * R + i, b = a + 1, c = a + R, d = c + 1;
        // 对角线 a→d，和 terrainH 一致；正面朝上
        idx.push(a, d, b, a, c, d);
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3));
      g.setAttribute('normal', new T.BufferAttribute(nrm, 3));
      g.setIndex(idx);
      g.computeBoundingSphere();
      out.push(g);
    }
  }
  return out;
}
