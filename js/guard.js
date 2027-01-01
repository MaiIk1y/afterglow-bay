// 山路急弯：外侧的波形护栏（带反光片）和蓝底白箭头的诱导标。BENDS 是所有急弯的清单，漂移赛的弯心、观众也按它摆。
// world.js 建城市时调用，所以不能引用会引用 world.js 的模块。
import { STRIPS, fineAt, stations } from './hillroad.js';
import { terrainH, onTerrain } from './terrain.js';
import { GeoBuilder } from './geo.js';
import { vcMat } from './materials.js';
const T = window.THREE, { abs, min, max, hypot, atan2, sin, cos, PI } = Math;
export const BENDS = [];            // { e, u0, u1, um 弯心, out 外侧（1 右 −1 左，按 a→b 方向）, r 最小半径, deg 转了多少度 }
const RUNS = [], BOARDS = [], GAP = 0.45, TOP = 0.74;      // 护栏离柏油边多远、多高
const wrap = a => a - 2 * PI * Math.round(a / (2 * PI));
// 路中心线右边 l 米处的点
export const beside = (e, u, l) => { const P = fineAt(e, u); return { x: P.x - P.tz * l, z: P.z + P.tx * l, y: P.y, tx: P.tx, tz: P.tz }; };

export function layoutGuard(L, drives) {
  BENDS.length = RUNS.length = BOARDS.length = 0;
  for (const { e, u0, u1 } of STRIPS) {
    if (u1 - u0 < 60) continue;
    // 每 3 米量一次方向，9 米平均的曲率超过 1/62 算弯
    const S = stations(u0, u1, 3), h = S.map(u => { const P = fineAt(e, u); return atan2(P.tx, P.tz); }), d = S[1] - S[0], k = S.map((_, i) => { const a = max(0, i - 2), b = min(S.length - 1, i + 2); return wrap(h[b] - h[a]) / ((b - a) * d); });
    for (let i = 0; i < S.length; i++) {
      if (abs(k[i]) < 1 / 62) continue; let j = i; while (j + 1 < S.length && k[j + 1] * k[i] > 0 && abs(k[j + 1]) >= 1 / 62) j++;
      let deg = 0, kk = 0; for (let q = i; q < j; q++) { deg += wrap(h[q + 1] - h[q]); kk = max(kk, abs(k[q])); }
      if (abs(deg) > 0.42) { let a = 0, um = S[i]; for (let q = i; q < j; q++) { a += wrap(h[q + 1] - h[q]); if (abs(a) >= abs(deg) / 2) { um = S[q + 1]; break; } } BENDS.push({ e, u0: S[i], u1: S[j], um, out: deg < 0 ? -1 : 1, r: 1 / kk, deg: abs(deg) * 57.3 }); }
      i = j;
    }
  }
  const near = (x, z) => drives.some(q => x > q.x0 - 3.5 && x < q.x1 + 3.5 && z > q.z0 - 3.5 && z < q.z1 + 3.5);
  for (const b of BENDS) {
    const { e } = b, S = STRIPS.find(s => s.e === e), a0 = max(S.u0 + 1.5, b.u0 - 13), a1 = min(S.u1 - 1.5, b.u1 + 13), lo = b.out * (e.hw + GAP); let run = [];
    for (const u of stations(a0, a1, 2)) { const P = beside(e, u, lo); if (!onTerrain(P.x, P.z) || near(P.x, P.z)) { if (run.length > 3) RUNS.push({ b, pts: run }); run = []; } else run.push(Object.assign(P, { ox: -P.tz * b.out, oz: P.tx * b.out })); }
    if (run.length > 3) RUNS.push({ b, pts: run });
    // 箭头牌：前半段朝着从 a 来的车，后半段朝着从 b 来的车
    if (b.deg > 60) for (const u of stations(b.u0 + 2, b.u1 - 2, 9)) {
      const P = beside(e, u, b.out * (e.hw + GAP + 0.62)), f = u < b.um ? 1 : -1, nx = -P.tx * f * 0.62 + P.tz * b.out * 0.78, nz = -P.tz * f * 0.62 - P.tx * b.out * 0.78; if (!onTerrain(P.x, P.z) || near(P.x, P.z)) continue;
      BOARDS.push({ x: P.x, y: P.y, z: P.z, g: terrainH(P.x, P.z), ry: atan2(nx, nz), right: f * b.out < 0 });
    }
  }
  for (const { pts } of RUNS) for (let i = 1; i < pts.length; i++) {
    const A = pts[i - 1], B = pts[i], r = 0.1, ax = A.x, az = A.z, bx = B.x, bz = B.z;
    L.boxes.push({ seg: true, guard: true, ax, az, bx, bz, r, y0: min(A.y, B.y) - 1.2, h: max(A.y, B.y) + TOP, x0: min(ax, bx) - r, x1: max(ax, bx) + r, z0: min(az, bz) - r, z1: max(az, bz) + r });
  }
}

export function buildGuard(scene) {
  // 断面 [朝外多少, 离路面多高]：两道凸起朝着路
  const PR = [[0.03, 0.42], [-0.055, 0.47], [-0.055, 0.525], [0.03, 0.575], [-0.055, 0.625], [-0.055, 0.68], [0.03, TOP - 0.01]], col = [0.47, 0.49, 0.5], sets = new Map(), v = (P, q, dy = 0) => [P.x + P.ox * q[0], P.y + q[1] + dy, P.z + P.oz * q[0]];
  for (const { b, pts } of RUNS) {
    let S = sets.get(b.e); if (!S) sets.set(b.e, (S = new GeoBuilder()));
    for (let i = 1; i < pts.length; i++) {
      // 两头的一节往下弯进土里
      const A = pts[i - 1], B = pts[i], da = i === 1 ? -0.5 : 0, db = i === pts.length - 1 ? -0.5 : 0;
      for (let k = 0; k < PR.length - 1; k++) {
        const p = PR[k], q = PR[k + 1], l = hypot(q[0] - p[0], q[1] - p[1]), no = -(q[1] - p[1]) / l, ny = (q[0] - p[0]) / l, nx = A.ox * no, nz = A.oz * no;
        for (const s of [1, -1]) { S.tri(v(A, p, da), v(B, p, db), v(B, q, db), nx * s, ny * s, nz * s, col[0], col[1], col[2], 0); S.tri(v(A, p, da), v(B, q, db), v(A, q, da), nx * s, ny * s, nz * s, col[0], col[1], col[2], 0); }
      }
    }
    pts.forEach((P, i) => {
      if (!i || i === pts.length - 1) return; const ry = atan2(P.ox, P.oz), g = min(P.y - 0.1, terrainH(P.x + P.ox * 0.1, P.z + P.oz * 0.1)) - 0.25, t = P.y + 0.7;
      S.box(P.x + P.ox * 0.1, (g + t) / 2, P.z + P.oz * 0.1, 0.11, t - g, 0.1, 0x868c90, 0, ry);
      // 反光片：夜里亮
      if (i % 2) S.box(P.x - P.ox * 0.06, P.y + 0.575, P.z - P.oz * 0.06, 0.09, 0.07, 0.02, 0xffa531, 1.1, ry);
    });
  }
  const mat = vcMat('static', { roughness: 0.42, metalness: 0.45 });
  for (const S of sets.values()) { const m = new T.Mesh(S.build(), mat); m.castShadow = m.receiveShadow = true; m.name = 'guard-rail'; scene.add(m); }

  // 箭头牌
  const c = document.createElement('canvas'); c.width = 192; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#eef2f4'; g.fillRect(0, 0, 192, 256); g.fillStyle = '#17559c'; g.fillRect(7, 7, 178, 242);
  g.fillStyle = '#f4f7f8'; g.beginPath(); for (const [x, y] of [[44, 30], [98, 30], [158, 128], [98, 226], [44, 226], [104, 128]]) g.lineTo(x, y); g.fill();
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; const P = [], N = [], UV = [], I = [], B = new GeoBuilder();
  for (const b of BOARDS) {
    const s = sin(b.ry), q = cos(b.ry), n = P.length / 3, y = b.y + 1.42;
    for (const [lx, ly] of [[-0.33, -0.44], [0.33, -0.44], [0.33, 0.44], [-0.33, 0.44]]) { P.push(b.x + lx * q + 0.035 * s, y + ly, b.z - lx * s + 0.035 * q); N.push(s, 0, q); UV.push((lx > 0) === b.right ? 1 : 0, ly > 0 ? 1 : 0); }
    I.push(n, n + 1, n + 2, n, n + 2, n + 3); B.box(b.x, y, b.z, 0.68, 0.9, 0.03, 0x8d9498, 0, b.ry); B.box(b.x - s * 0.05, (b.g - 0.3 + y + 0.3) / 2, b.z - q * 0.05, 0.07, y + 0.6 - b.g, 0.07, 0x868c90, 0, b.ry);
  }
  if (!P.length) return; const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); geo.setIndex(I);
  const face = new T.Mesh(geo, new T.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.1, roughness: 0.6 })); face.name = 'bend-signs'; scene.add(face); const back = new T.Mesh(B.build(), mat); back.castShadow = true; scene.add(back);
}
