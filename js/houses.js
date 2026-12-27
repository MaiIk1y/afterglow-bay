// 房屋模型：解包 js/models/house-*.js，给每块地挑一栋合适的房子（宽深、朝向、颜色、左右镜像），
// 按距离换三级细节，看不见的不画。模型由 tools/blender/houses 生成，坐标约定见那里的 kit.py。
// 中间是山上别墅（地块在 hills.js 里选），后半部分是院子：草坪分块、栅栏和绿篱、花坛灌木、信箱、垃圾桶、花盆。
import { mulberry32, clamp } from './util.js';
import { airDensity } from './air.js';
import { CHUNKS } from './geo.js';
import { terrainH, naturalH } from './terrain.js';
import { HOMES } from './homesite.js';
import { U, houseMat, houseDepthMat, plantMat, yardMeshMat, yardDepthMat, yardBand, poolMat, railGlassMat } from './materials.js';
import bungalow from './models/house-bungalow.js';
import spanish from './models/house-spanish.js';
import ranch from './models/house-ranch.js';
import family from './models/house-family.js';
import medit from './models/house-medit.js';
import victorian from './models/house-victorian.js';
import yard from './models/house-yard.js';
import cantilever from './models/villa-cantilever.js';
import pavilion from './models/villa-pavilion.js';
import terrace from './models/villa-terrace.js';
import pool from './models/villa-pool.js';
const T = window.THREE;

const bytes = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < u.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };

// 一级细节 → BufferGeometry（存放格式见 tools/blender/houses/kit.py 的 pack）：
// 每个面单独的顶点（平面着色），带法线的面（圆柱、筒瓦、灌木）用存好的法线
export function unpackKit(d) {
  const P = new Int16Array(bytes(d.p)), tx = new Int16Array(bytes(d.tx)), tz = new Int16Array(bytes(d.tz));
  const A = d.big ? Uint16Array : Uint8Array, ax = new A(bytes(d.ax)), az = new A(bytes(d.az));
  const qc = new Uint8Array(bytes(d.q)), qe = new Uint16Array(bytes(d.qe)), M = new Uint8Array(bytes(d.m)), N = new Int8Array(bytes(d.n));
  const k0 = new Uint8Array(bytes(d.k0)), kb = new Uint8Array(bytes(d.kb)), k1 = new Uint8Array(bytes(d.k1)), k2 = new Uint8Array(bytes(d.k2));
  const nq = M.length, Q = new Uint16Array(nq * 4);
  let nv = 0, ni = 0;
  for (let i = 0, hw = 0, e = 0; i < Q.length; i++) {
    const v = qc[i] === 255 ? qe[e++] : hw - qc[i];
    if (v === hw) hw++;
    Q[i] = v;
  }
  for (let q = 0; q < nq; q++) { const t = Q[4 * q + 2] === Q[4 * q + 3]; nv += t ? 3 : 4; ni += t ? 3 : 6; }
  const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), aM = new Uint8Array(nv * 4), aA = new Int16Array(nv * 2);
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0, o = 0, g = 0, h = 0;
  for (let q = 0; q < nq; q++) {
    const a = Q[4 * q] * 3, b = Q[4 * q + 1] * 3, c = Q[4 * q + 2] * 3, e = Q[4 * q + 3] * 3, tri = c === e, sm = q < d.ns;
    let nx = 0, ny = 0, nz = 0;
    if (!sm) {
      const f = (i, j, k) => {
        const ux = P[j] - P[i], uy = P[j + 1] - P[i + 1], uz = P[j + 2] - P[i + 2], wx = P[k] - P[i], wy = P[k + 1] - P[i + 1], wz = P[k + 2] - P[i + 2];
        nx += uy * wz - uz * wy; ny += uz * wx - ux * wz; nz += ux * wy - uy * wx;
      };
      f(a, b, c); if (!tri) f(a, c, e);
      const l = 127 / (Math.hypot(nx, ny, nz) || 1);
      nx = Math.round(nx * l); ny = Math.round(ny * l); nz = Math.round(nz * l);
    }
    const gl = M[q] >= 32, lit = (kb[q >> 3] >> (q & 7)) & 1;
    for (let k = 0; k < (tri ? 3 : 4); k++) {
      const w = v + k, p = Q[4 * q + k];
      pos[3 * w] = P[3 * p] / 1000; pos[3 * w + 1] = P[3 * p + 1] / 1000; pos[3 * w + 2] = P[3 * p + 2] / 1000;
      if (sm) {
        let x = N[8 * q + 2 * k] / 127, z = N[8 * q + 2 * k + 1] / 127;
        const y = 1 - Math.abs(x) - Math.abs(z);
        if (y < 0) { const t = x; x = (1 - Math.abs(z)) * (t >= 0 ? 1 : -1); z = (1 - Math.abs(t)) * (z >= 0 ? 1 : -1); }
        const l = 127 / (Math.hypot(x, y, z) || 1);
        nor[4 * w] = Math.round(x * l); nor[4 * w + 1] = Math.round(y * l); nor[4 * w + 2] = Math.round(z * l);
      } else { nor[4 * w] = nx; nor[4 * w + 1] = ny; nor[4 * w + 2] = nz; }
      aM[4 * w] = M[q]; aM[4 * w + 1] = k0[4 * q + k]; aM[4 * w + 2] = lit ? k1[4 * h + k] : 0; aM[4 * w + 3] = gl ? k2[4 * g + k] : 0;
      aA[2 * w] = ax[p] ? tx[ax[p] - 1] : P[3 * p]; aA[2 * w + 1] = az[p] ? tz[az[p] - 1] : P[3 * p + 2];
    }
    idx[o++] = v; idx[o++] = v + 1; idx[o++] = v + 2;
    if (!tri) { idx[o++] = v; idx[o++] = v + 2; idx[o++] = v + 3; }
    v += tri ? 3 : 4;
    if (gl) g++;
    if (lit) h++;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new T.BufferAttribute(nor, 4, true));
  geo.setAttribute('aM', new T.BufferAttribute(aM, 4));
  geo.setAttribute('aA', new T.BufferAttribute(aA, 2));
  geo.setIndex(new T.BufferAttribute(idx, 1));
  return geo;
}

// ---------- 按距离换细节的实例集合（房子、别墅共用） ----------
// items：{ v 模型号, mir 是否左右镜像, x, y, z, ry, r 半径, A, B, C 每栋的颜色和伸缩 }
// 每个模型三级网格 × 镜像与否；阴影只由中级网格投（近处的房子也用它投影），所以中级网格的实例表是"要画的在前、只投影的在后"
const SHADOW_R = 82;
export function kitField(scene, models, items, lodR, hi) {
  if (!items.length) return;
  const mat = houseMat(), depth = houseDepthMat();
  const sets = new Map();
  for (const it of items) {
    const k = it.v * 2 + (it.mir ? 1 : 0);
    if (!sets.has(k)) sets.set(k, { v: it.v, mir: !!it.mir, items: [], lods: [] });
    const s = sets.get(k);
    it.set = s; it.slot = s.items.length; s.items.push(it);
  }
  const base = new Map();
  const m4 = new T.Matrix4(), q4 = new T.Quaternion(), p3 = new T.Vector3(), one = new T.Vector3(1, 1, 1), Y = new T.Vector3(0, 1, 0);
  for (const s of sets.values()) {
    if (!base.has(s.v)) base.set(s.v, models[s.v].lod.map(unpackKit));
    const n = s.items.length;
    // 每栋的矩阵：镜像的那组整个网格沿 x 翻转，所以这里先把位置和转角也翻一下
    s.mats = s.items.map(it => {
      const g = s.mir ? -1 : 1;
      p3.set(it.x * g, it.y, it.z); q4.setFromAxisAngle(Y, it.ry * g);
      return m4.compose(p3, q4, one).toArray();
    });
    base.get(s.v).forEach((g0, l) => {
      const g = new T.BufferGeometry();
      for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]);
      g.setIndex(g0.index);
      const at = {};
      for (const k of ['iA', 'iB', 'iC']) { at[k] = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); at[k].setUsage(T.DynamicDrawUsage); g.setAttribute(k, at[k]); }
      const m = new T.InstancedMesh(g, mat, n);
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      m.frustumCulled = false;
      m.castShadow = l === 1; m.receiveShadow = l < 2;
      m.customDepthMaterial = depth;
      if (s.mir) { m.scale.x = -1; }
      m.matrixAutoUpdate = false; m.updateMatrix();
      m.count = 0; m.visible = false;
      const o = { mesh: m, at, draw: 0, all: 0, ids: new Int16Array(n).fill(-1), n: 0 };
      if (l === 1) {
        m.onBeforeRender = () => { m.count = o.draw; };
        m.onAfterRender = () => { m.count = o.all; };
      }
      scene.add(m);
      s.lods.push(o);
    });
  }
  // 每帧（真正画之前）挑：看得见的按距离分到三级；离得近但在镜头外的只投影
  const fr = new T.Frustum(), pv = new T.Matrix4(), sp = new T.Sphere();
  const pick = camera => {
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    fr.setFromProjectionMatrix(pv);
    const c = camera.position, lo = U.uQ.value < 0.5;
    const r0 = lodR[0] * (lo ? 0.5 : 1), r1 = lodR[1] * (lo ? 0.55 : 1);
    for (const s of sets.values()) {
      for (const o of s.lods) { o.n = 0; o.dirty = false; }
      const L = s.lods, late = [];
      for (let i = 0; i < s.items.length; i++) {
        const it = s.items[i];
        const d = Math.hypot(it.x - c.x, it.z - c.z, it.y + 3 - c.y);
        if (d - it.r > U.fogFar.value / airDensity(c.y, it.y + 9) + 4) continue;      // 融进天色里了
        sp.center.set(it.x, it.y + it.r * 0.42, it.z); sp.radius = it.r;
        const see = fr.intersectsSphere(sp);
        // 换级留一点余量，来回走不会闪
        const k = it.lod === undefined ? 0 : 1.5;
        let l = d < r0 + (it.lod === 0 ? k : -k) ? 0 : d < r1 + (it.lod === 1 ? 2 * k : -2 * k) ? 1 : 2;
        if (d >= r0 + k && it.lod === 0) l = d < r1 ? 1 : 2;
        it.lod = l;
        if (see) put(L[l], i);
        if (!lo && hi && d < SHADOW_R + it.r && !(see && l === 1)) late.push(i);
      }
      for (const o of L) o.draw = o.n;
      for (const i of late) put(L[1], i);
      for (const o of L) flush(s, o);
    }
  };
  const put = (o, i) => { if (o.ids[o.n] !== i) { o.ids[o.n] = i; o.dirty = true; } o.n++; };
  const flush = (s, o) => {
    const m = o.mesh;
    o.all = o.n;
    if (o.dirty) {
      const M = m.instanceMatrix.array, a = o.at.iA.array, b = o.at.iB.array, c = o.at.iC.array;
      for (let k = 0; k < o.n; k++) {
        const it = s.items[o.ids[k]];
        M.set(s.mats[o.ids[k]], k * 16); a.set(it.A, k * 4); b.set(it.B, k * 4); c.set(it.C, k * 4);
      }
      m.instanceMatrix.needsUpdate = o.at.iA.needsUpdate = o.at.iB.needsUpdate = o.at.iC.needsUpdate = true;
    }
    for (let k = o.n; k < o.ids.length && o.ids[k] !== -1; k++) o.ids[k] = -1;
    m.count = o.n; m.visible = o.n > 0;
  };
  const prev = scene.onBeforeRender;
  scene.onBeforeRender = function (r, s, camera, t) { prev.call(this, r, s, camera, t); if (camera.isPerspectiveCamera) pick(camera); };
}

// ---------- 独栋住宅 ----------
export const HOUSES = [bungalow, spanish, ranch, family, medit, victorian];
const NAMES = ['bungalow', 'spanish', 'ranch', 'family', 'medit', 'victorian'];
const FIN = { lap: 0, stucco: 1, shingle: 2, batten: 3, brick: 4, stone: 5, scale: 6, panel: 7, ledger: 8, concrete: 9 }, ROOF = { shingle: 0, tile: 1, metal: 2, flat: 3 };
// 每种房子常见的配色：[外墙, 第二种墙面, 屋顶, 木边, 大门和窗板, 车库门, 窗框, 砖石]；fin = [外墙做法, 第二种做法, 砖石做法]
const W0 = 0xefeae0, W1 = 0xe4ddcf, W2 = 0xf4f1ea;
const LOOKS = {
  bungalow: [
    { c: [0x8d9a80, 0x6f6350, 0x4c4743, W1, 0x6a2a1e, W1, W2, 0x8c7f70], fin: ['shingle', 'shingle', 'stone'] },
    { c: [0x7d8c93, 0x5d6c74, 0x45474b, W0, 0x7c3b22, W0, W2, 0x8a5a48], fin: ['lap', 'shingle', 'brick'] },
    { c: [0xb0976f, 0x86684b, 0x55463c, W1, 0x2f4a40, W1, W2, 0x857a6c], fin: ['shingle', 'shingle', 'stone'] },
    { c: [0xc2bc9f, 0x96937a, 0x514a40, W2, 0x3b2a22, W2, W2, 0x935d49], fin: ['lap', 'shingle', 'brick'] },
    { c: [0x8c5a47, 0x6b5545, 0x433e3b, 0xe0d3b8, 0x2d3b34, 0xe0d3b8, W0, 0x7f7568], fin: ['shingle', 'shingle', 'stone'] },
    { c: [0x6b7f6c, 0x566354, 0x4a433f, 0xddd2b8, 0x8a4a24, 0xddd2b8, W0, 0x8b8174], fin: ['lap', 'shingle', 'stone'] },
  ],
  spanish: [
    { c: [0xeee6d6, 0xeee6d6, 0x9c5538, 0xd9cbb2, 0x5b3622, W1, 0x4a3326, 0xb9a88e], fin: ['stucco', 'stucco', 'stone'] },
    { c: [0xe6d3b1, 0xe6d3b1, 0x8d4a33, 0xc8b08c, 0x2f4d50, W1, 0x3d2c22, 0xb9a88e], fin: ['stucco', 'stucco', 'stone'] },
    { c: [0xf2eee6, 0xf2eee6, 0xa9623f, 0xe6ddcc, 0x274a6a, W1, 0x33465a, 0xb9a88e], fin: ['stucco', 'stucco', 'stone'] },
    { c: [0xe2bf9d, 0xe2bf9d, 0x93503a, 0xe9dcc6, 0x4a2c1e, W1, 0x5a4030, 0xb9a88e], fin: ['stucco', 'stucco', 'stone'] },
  ],
  ranch: [
    { c: [0xa9b2a4, 0xa9b2a4, 0x55504a, W2, 0x8c3a26, W2, W2, 0x9a6149], fin: ['lap', 'batten', 'brick'] },
    { c: [0xd9d2c0, 0xd9d2c0, 0x5d5248, W2, 0x2d5450, W1, W2, 0xa07a5c], fin: ['batten', 'batten', 'brick'] },
    { c: [0x8fa3ad, 0x8fa3ad, 0x47484a, W2, 0xc09334, W2, W2, 0x8b857b], fin: ['lap', 'batten', 'stone'] },
    { c: [0xc7a97f, 0xb1946c, 0x4e4238, 0xefe6d2, 0x5a2f22, 0xefe6d2, W0, 0x8a5540], fin: ['lap', 'batten', 'brick'] },
    { c: [0xe8e2d2, 0xdcd4c0, 0x6a5a4e, W2, 0x3a5a72, W2, W2, 0xa9674e], fin: ['stucco', 'batten', 'brick'] },
  ],
  family: [
    { c: [0x7f8f99, 0x8d9ba3, 0x3f4145, W2, 0x7a2f22, W2, W2, 0x8d8579], fin: ['lap', 'batten', 'stone'] },
    { c: [0xd8d3c5, 0xb7ae98, 0x4d4a47, W2, 0x2f3f4e, W1, W2, 0x9b8a74], fin: ['lap', 'shingle', 'stone'] },
    { c: [0x8f9b82, 0x7d876f, 0x4a4640, 0xf0ead9, 0x5c3222, 0xf0ead9, W0, 0x8a7e6d], fin: ['lap', 'shingle', 'stone'] },
    { c: [0xb7a68c, 0xa08d72, 0x453d38, W2, 0x274039, W2, W2, 0x95624c], fin: ['lap', 'batten', 'brick'] },
    { c: [0x4f6272, 0x5a6c7b, 0x37393c, W2, 0xb0762c, W2, W2, 0x8f8a82], fin: ['lap', 'batten', 'stone'] },
  ],
  medit: [
    { c: [0xeadfc8, 0xeadfc8, 0x9a5439, 0xf0e7d4, 0x5c3a26, W1, 0x6a5140, 0xb9a88e], fin: ['stucco', 'stucco', 'stone'] },
    { c: [0xe0c29a, 0xe0c29a, 0x8b4a35, 0xefe2c8, 0x3d5a4c, W1, 0x5a4334, 0xb9a88e], fin: ['stucco', 'stucco', 'stone'] },
    { c: [0xf1ede4, 0xf1ede4, 0xa65f40, 0xf3eee2, 0x35566e, W1, 0xe9e4d8, 0xb9a88e], fin: ['stucco', 'stucco', 'stone'] },
    { c: [0xdcb396, 0xdcb396, 0x90503b, 0xf0e4d2, 0x4a3022, W1, 0x4d3a2e, 0xb9a88e], fin: ['stucco', 'stucco', 'stone'] },
  ],
  victorian: [
    { c: [0xa7b9b4, 0x7d958f, 0x45464a, W2, 0x7c2d2a, W2, W2, 0x8a5746], fin: ['lap', 'scale', 'brick'] },
    { c: [0xe5d29b, 0xc9a861, 0x4d4540, W2, 0x2e4c5e, W2, W2, 0x94604b], fin: ['lap', 'scale', 'brick'] },
    { c: [0xc9a09a, 0xa77973, 0x45403f, W2, 0x4a3a4c, W2, W2, 0x8b7f78], fin: ['lap', 'scale', 'stone'] },
    { c: [0x9fb0c6, 0x6f86a4, 0x3f4146, W2, 0x8a3a2c, W2, W2, 0x8c8780], fin: ['lap', 'scale', 'stone'] },
    { c: [0xb4c2a0, 0x8da07a, 0x4b4a44, W2, 0x5a2c40, W2, W2, 0x935c48], fin: ['lap', 'scale', 'brick'] },
  ],
};
const pack3 = (a, b, c, d) => a + 8 * b + 64 * c + 512 * d;

const FACE_RY = [Math.PI, Math.PI / 2, 0, -Math.PI / 2];
const fr1 = x => x - Math.floor(x);
export const seedOf = (x, z) => fr1(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453);

// 布局定下来以后、碰撞网格建起来之前调用：给每块地挑房子，把原来的方盒子碰撞换成跟房子一样的几块，并把挡在车道、小路上的树挪开。
// 结果写在 b.hs 上：{ v, mir, fid, sx, sz, x, z（房子中心）, toWorld }
export function planHouses(L) {
  const lots = new Map(), last = new Map();
  for (const b of L.bld.house) {
    const seed = seedOf(b.x, b.z), R = mulberry32(Math.floor(seed * 4294967296));
    const { x0, x1, z0, z1, key } = b.lot;
    // 门朝离得最近的那条马路；街角的房子（两边差不多近）随机挑一边
    const gap = [(b.z - b.d / 2) - z0, x1 - (b.x + b.w / 2), z1 - (b.z + b.d / 2), (b.x - b.w / 2) - x0];
    const ord = [0, 1, 2, 3].sort((a, c) => gap[a] - gap[c]);
    const fid = gap[ord[1]] - gap[ord[0]] < 3 && R() < 0.5 ? ord[1] : ord[0];
    const FW = fid & 1 ? b.d : b.w, FD = fid & 1 ? b.w : b.d, floors = b.h > 5 ? 2 : 1;
    if (!lots.has(key)) lots.set(key, []);
    const used = lots.get(key);
    let best = null;
    for (const any of [0, 1]) {
      HOUSES.forEach((M, v) => {
        if (!any && M.floors !== floors) return;
        const fw = clamp(FW, M.w[0], M.w[1]), fd = clamp(FD, M.d[0], M.d[1]);
        const cost = Math.abs(Math.log(fw / M.W)) * 1.6 + Math.abs(Math.log(fd / M.D)) * 0.7 + (FW - fw) * 0.25 + Math.max(0, fw - FW) * 1.5 + Math.max(0, fd - FD) * 1.2
          + used.filter(u => u === v).length * 0.4 + R() * 0.3;
        if (!best || cost < best.cost) best = { cost, v, fw, fd };
      });
      if (best) break;
    }
    const M = HOUSES[best.v], sx = best.fw / M.W, sz = best.fd / M.D, mir = R() < 0.5;
    used.push(best.v);
    // 正面和原来的盒子对齐，浅一点的房子后院就大一点
    const back = (FD - best.fd) / 2, n = [[0, -1], [1, 0], [0, 1], [-1, 0]][fid];
    const cx = b.x + n[0] * back, cz = b.z + n[1] * back;
    // 模型坐标 → 世界坐标（带伸缩、镜像、朝向）
    const ry = FACE_RY[fid], c = Math.cos(ry), s = Math.sin(ry), g = mir ? -1 : 1;
    const px = q => (q[0] + q[1] * (sx - 1)) * g, pz = q => q[0] + q[1] * (sz - 1);
    const at = (lx, lz) => [cx + lx * c + lz * s, cz - lx * s + lz * c];
    const rect = q => {
      const [ax, az] = at(px(q[0]), pz(q[2])), [bx, bz] = at(px(q[1]), pz(q[3]));
      return { x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) };
    };
    b.fid = fid;
    b.hs = { v: best.v, mir, fid, sx, sz, x: cx, z: cz, ry, seed, R, at, g, gap: gap[fid], FW: best.fw, FD: best.fd, M };
    // 碰撞：去掉原来的盒子，换成主体、柱子、栏杆、门廊顶
    const i = L.boxes.findIndex(k => k.x0 === b.x - b.w / 2 && k.z0 === b.z - b.d / 2 && k.x1 === b.x + b.w / 2);
    if (i >= 0) L.boxes.splice(i, 1);
    for (const q of M.solid) L.boxes.push(Object.assign(rect(q), { h: 0.15 + q[4], y0: q[5] ? 0.15 + q[5] : 0 }));
    // 能走上去的台阶和门廊地面
    const blk = L.blocks.find(k => k.bi + ',' + k.bj === key);
    if (blk) { if (!blk.pads) blk.pads = []; for (const q of M.pad) blk.pads.push(Object.assign(rect(q), { y: 0.15 + q[4] })); }
    // 小路、车道（世界坐标的矩形）
    const strip = (x, w, zs) => {
      const e = b.hs.FD / 2 + gap[fid];
      const [ax, az] = at(x - w / 2, zs), [bx, bz] = at(x + w / 2, e + 0.02);
      return { x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) };
    };
    const zEnd = q => q + (b.hs.FD - M.D) / 2;
    b.hs.path = strip(M.path[0] * sx * g, M.path[2], zEnd(M.path[1]));
    if (M.drive) b.hs.drive = strip(M.drive[0] * sx * g, M.drive[2], zEnd(M.drive[1]));
    b.hs.solid = M.solid.filter(q => q[5] < 1).map(q => Object.assign(rect(q), { h: q[4] }));
    b.hs.pads = M.pad.map(rect);
    b.hs.beds = (M.bed || []).map(q => Object.assign(rect(q), { n: [q[4] * g * c + q[5] * s, -q[4] * g * s + q[5] * c].map(Math.round) }));
    b.hs.step = at(M.path[0] * sx * g, zEnd(M.path[1]));
    // 颜色：相邻两栋不用同一套
    const looks = LOOKS[NAMES[best.v]];
    let k = Math.floor(R() * looks.length);
    if (last.get(key) === best.v * 10 + k) k = (k + 1) % looks.length;
    last.set(key, best.v * 10 + k);
    b.hs.look = looks[k];
    b.hs.opt = (R() < 0.3 ? 1 : 0) + (R() < 0.6 ? 2 : 0);       // 太阳能板、窗板
    // 侧墙边的空调室外机
    const Q = mulberry32(Math.floor(seed * 4294967296) ^ 77);
    if (Q() < 0.6) {
      const sg = Q() < 0.5 ? -1 : 1, [x, z] = at(sg * (best.fw / 2 + 0.5), -best.fd * (0.12 + Q() * 0.2));
      b.hs.ac = { x, z, ry: ry + sg * Math.PI / 2 };
    }
  }
  clearTrees(L);
  planYards(L);
  if (L.hill) planVillaYards(L);
}

// 挡在小路、车道、台阶、墙边的树往旁边挪；实在没地方就缩小贴着院子边
function clearTrees(L) {
  const by = new Map();
  for (const b of L.bld.house) { if (!by.has(b.lot.key)) by.set(b.lot.key, { lot: b.lot, hs: [] }); by.get(b.lot.key).hs.push(b); }
  for (const { lot, hs } of by.values()) {
    const bad = [];
    for (const b of hs) {
      const h = b.hs, c = Math.abs(Math.cos(h.ry)) > 0.5, w = c ? h.FW : h.FD, d = c ? h.FD : h.FW;
      bad.push([h.x - w / 2 - 1.7, h.z - d / 2 - 1.7, h.x + w / 2 + 1.7, h.z + d / 2 + 1.7]);
      for (const p of [h.path, h.drive]) if (p) bad.push([p.x0 - 0.7, p.z0 - 0.7, p.x1 + 0.7, p.z1 + 0.7]);
    }
    const hit = (x, z) => bad.some(r => x > r[0] && x < r[2] && z > r[1] && z < r[3]);
    const inLot = (x, z) => x > lot.x0 + 0.6 && x < lot.x1 - 0.6 && z > lot.z0 + 0.6 && z < lot.z1 - 0.6;
    for (const t of L.trees) {
      if (t.x < lot.x0 || t.x > lot.x1 || t.z < lot.z0 || t.z > lot.z1 || !hit(t.x, t.z)) continue;
      let best = null;
      for (let r = 0.6; r < 9 && !best; r += 0.6) for (let k = 0; k < 16; k++) {
        const x = t.x + Math.cos(k * 0.3927) * r, z = t.z + Math.sin(k * 0.3927) * r;
        if (inLot(x, z) && !hit(x, z)) { best = [x, z]; break; }
      }
      if (!best) continue;
      const bx = L.boxes.find(q => Math.abs(q.x0 - t.x + 0.3) < 1e-6 && Math.abs(q.z0 - t.z + 0.3) < 1e-6);
      if (bx) { bx.x0 = best[0] - 0.3; bx.x1 = best[0] + 0.3; bx.z0 = best[1] - 0.3; bx.z1 = best[1] + 0.3; }
      t.x = best[0]; t.z = best[1];
    }
  }
}

export function buildHouses(scene, L, hi) {
  const items = [];
  for (const b of L.bld.house) {
    const h = b.hs, M = h.M, o = h.look, c = o.c;
    items.push({
      v: h.v, mir: h.mir, x: h.x, y: 0.15, z: h.z, ry: h.ry, r: Math.hypot(h.FW, h.FD) / 2 + 1.5,
      A: [c[0], c[1], c[2], c[3]], B: [c[4], c[5], c[6], c[7]],
      C: [h.sx - 1, h.sz - 1, h.seed, pack3(FIN[o.fin[0]], FIN[o.fin[1]], ROOF[M.roof], FIN[o.fin[2]] - 4) + 4096 * h.opt],
    });
  }
  kitField(scene, HOUSES, items, [30, 120], hi);
  buildYards(scene, L);
}

// ---------- 山上别墅 ----------
// 三种模型，加一套泳池；hills.js 定好地块以后调用 planVilla，在烘焙地形之前把房子、车道、泳池的位置算好
export const VILLAS = [cantilever, pavilion, terrace];
// 配色：[外墙, 第二种墙面, 屋顶, 檐口和压顶, 木头, 车库门 / 彩色大门, 窗框, 石墙]
const VLOOKS = [
  { c: [0xf1eee7, 0x4b4d50, 0x8f8b84, 0x2b2c2e, 0xa8713f, 0x3a3b3d, 0x1d1e20, 0x9a948a], fin: ['stucco', 'panel', 'ledger'] },
  { c: [0xd8cfc0, 0x6b5a4a, 0x8a8478, 0x3a322c, 0x8f5e38, 0x4a4038, 0x2a2624, 0xb09a7c], fin: ['stucco', 'panel', 'ledger'] },
  { c: [0x53565a, 0xe4e0d8, 0x7f7d78, 0x1f2123, 0xb98750, 0x2a2c2e, 0x141516, 0xaaa8a2], fin: ['panel', 'stucco', 'concrete'] },
  { c: [0xe3d3b8, 0x8a4b33, 0x958c7c, 0x4a3a30, 0x9a6a42, 0x5a4636, 0x35302b, 0xc0ab8a], fin: ['stucco', 'panel', 'ledger'] },
  { c: [0xf6f4ef, 0xcfc9bf, 0x9a968e, 0xeceae4, 0xc59a66, 0xdedad0, 0x8f9294, 0xb9b5ac], fin: ['stucco', 'panel', 'concrete'] },
  { c: [0x8c8a78, 0x34373a, 0x807b70, 0x26282a, 0x7a5232, 0x303234, 0x1a1b1c, 0x8a8377], fin: ['stucco', 'panel', 'ledger'] },
];
const ACCENT = [0xc8702e, 0x2f6a70, 0xa8382a, 0xd09a2c, 0x3a5a44];

// 地块的局部坐标：a 沿马路方向，b 从平台靠马路的边往里（ax 方向）
export function villaFrame(v) {
  const { rc, ax } = v, alongX = ax[1] !== 0;
  const nearX = ax[0] > 0 ? rc.x0 : rc.x1, nearZ = ax[1] > 0 ? rc.z0 : rc.z1;
  const W = (a, b) => alongX ? [v.cx + a, nearZ + ax[1] * b] : [nearX + ax[0] * b, v.cz + a];
  const box = (a0, a1, b0, b1) => {
    const [x0, z0] = W(a0, b0), [x1, z1] = W(a1, b1);
    return { x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1) };
  };
  return { W, box, alongX, ab: (x, z) => alongX ? [x - v.cx, (z - nearZ) * ax[1]] : [z - v.cz, (x - nearX) * ax[0]] };
}
// 模型坐标（一个数，或带锚点的 [位置, 锚点]）→ 世界坐标
function placer(x, z, fid, mir, sx, sz) {
  const ry = FACE_RY[fid], c = Math.cos(ry), s = Math.sin(ry), g = mir ? -1 : 1, one = (q, k) => (typeof q === 'number' ? q * k : q[0] + q[1] * (k - 1));
  const at = (qx, qz) => { const lx = one(qx, sx) * g, lz = one(qz, sz); return [x + lx * c + lz * s, z - lx * s + lz * c]; };
  const rect = (x0, x1, z0, z1) => { const [ax, az] = at(x0, z0), [bx, bz] = at(x1, z1); return { x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) }; };
  return { x, z, ry, mir, sx, sz, at, rect, dir: (dx, dz) => [dx * g * c + dz * s, -dx * g * s + dz * c] };
}
export function planVilla(v, last) {
  const Q = mulberry32(Math.floor(seedOf(v.cx, v.cz) * 4294967296)), F = villaFrame(v), { ax, Wd, D } = v;
  v.k = (last + 1 + Math.floor(Q() * 2)) % 3;       // 和路上前一栋不是同一种
  const M = v.M = VILLAS[v.k], mir = Q() < 0.5;
  v.fid = ax[0] > 0 ? 3 : ax[0] < 0 ? 1 : ax[1] > 0 ? 0 : 2;
  v.seed = seedOf(v.cz, v.cx);
  const fw = clamp(Wd - 7 - 1.6 * Q(), M.w[0], M.w[1]), sx = fw / M.W, off = (Q() * 2 - 1) * Math.max(0, Wd / 2 - fw / 2 - 3.4);
  const fb = 7 + clamp((D - 27) * 0.6, 0, 1.8), bc = fb + 5.7, [cx, cz] = F.W(off, bc);
  const P = v.P = placer(cx, cz, v.fid, mir, sx, 1);
  const [da, db] = F.ab(...P.at(M.drive[0], M.drive[1]));
  v.da = da; v.gb = db;
  v.ea = F.ab(...P.at(M.entry[0], M.entry[1]));
  // 泳池接在后面的露台外边
  const r0 = M.rear[0] * sx, r1 = M.rear[1] * sx, pw = clamp((r1 - r0) * (0.78 + 0.2 * Q()), pool.w[0], pool.w[1]), pd = pool.D, g = mir ? -1 : 1;
  const lx = (r0 + r1) / 2 + (Q() - 0.5) * Math.max(0, r1 - r0 - pw), flip = Q() < 0.5;
  const [px, pz] = P.at(lx / sx, -M.rear[2] - pd / 2);
  v.pool = placer(px, pz, v.fid, flip, pw / pool.W, pd / pool.D);
  v.te = bc + M.rear[2]; v.end = v.te + pd + 0.9;       // 露台外沿、整个平台的外沿
  v.full = F.box(-Wd / 2, Wd / 2, 0, Math.max(D, v.end));
  v.pw = [F.ab(px, pz)[0] - pw / 2, F.ab(px, pz)[0] + pw / 2];
  v.look = VLOOKS[Math.floor(Q() * VLOOKS.length)];
  v.solar = Q() < 0.45 ? 1 : 0;
  v.accent = ACCENT[Math.floor(Q() * ACCENT.length)];
}

// 别墅的庭院：两侧绿篱、木围栏或石矮墙，门前的花坛、龙舌兰和观赏草，几棵树，花盆里的植物
function planVillaYards(L) {
  for (const v of L.hill.villas) {
    const R = mulberry32(Math.floor(v.seed * 4294967296) ^ 555), r = (a, b) => a + (b - a) * R(), pk = a => a[Math.floor(R() * a.length)], W_ = 0xffffff;
    const F = villaFrame(v), { M, P, pool: Pl, look } = v, y0 = v.y - 0.05, hw = v.Wd / 2, [mx, mz] = F.W(0, v.end / 2);
    const Y = { x: mx, z: mz, r: Math.hypot(v.Wd, v.end) / 2 + 3, solid: [], plant: [] };
    const gy = (x, z) => { const h = terrainH(x, z); return h === h ? h : y0; };
    const col = (rc, h, y) => L.boxes.push({ ...rc, h: y + h, y0: y - 1.5 });
    const ryA = F.alongX ? 0 : Math.PI / 2, ryB = F.alongX ? Math.PI / 2 : 0;
    const solid = (k, x, z, ry, o = {}) => Y.solid.push({ k, x, y: y0, z, ry, r: 1.6, s: 1, A: [W_, W_, W_, W_], B: [W_, W_, W_, W_], C: [(o.sx || 1) - 1, (o.sz || 1) - 1, R(), o.fin || 0], ...o });
    const plant = (k, x, z, s, o = {}) => Y.plant.push({ k, x, y: y0 - 0.02, z, ry: R() * 6.283, s, h: r(0.88, 1.12), sx: 1, t: W_, tone: R(), r: 1.1 * s, thin: false, ...o });
    const PET = pk(PETAL), stone = { A: [look.c[7], W_, W_, W_], fin: FIN[look.fin[2]] }, wood = { A: [look.c[4], W_, W_, W_] };
    // 种植槽、花坛（位置在模型里）
    for (const [px, pz, py, k, s] of M.plant) plant(k, ...P.at(px, pz), s, { y: y0 + py, t: PET });
    for (const [px, pz, py, k, s] of pool.plant) plant(k, ...Pl.at(px, pz), s, { y: y0 + py, t: PET });
    const kinds = pk([['agave', 'tuft'], ['tuft', 'lav'], ['box', 'tuft'], ['agave', 'lav', 'tuft']]);
    for (const q of M.bed || []) {
      const b = P.rect(q[0], q[1], q[2], q[3]), n = P.dir(q[4], q[5]), side = Math.abs(n[0]) > 0.5, len = side ? b.z1 - b.z0 : b.x1 - b.x0, dep = side ? b.x1 - b.x0 : b.z1 - b.z0, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      solid('bed', cx, cz, Math.atan2(n[0], n[1]), { sx: len / 1.6, sz: dep / 0.9, r: len / 2 + 0.5, A: [0x4a4c4e, W_, W_, W_], fin: FIN.stucco });
      for (let a = -len / 2 + 0.4, i = 0; a < len / 2 - 0.2; a += r(0.55, 0.8), i++) { const o = r(-0.18, 0.18); plant(kinds[i % kinds.length], side ? cx + o : cx + a, side ? cz + a : cz + o, r(0.75, 1), { t: PET, y: y0 + 0.03 }); }
    }
    // 不能占的地方：硬地、房子、车道、步道
    const hard = v.hard.concat(v.keep), free = (x, z, m) => !hard.some(q => inR(q, x, z, m));
    // 一排：沿 b 方向（两侧）或 a 方向（门前）
    const row = (k, a0, a1, b0, b1, o = {}) => {
      const alongB = a0 === a1, [fw, ft, fh] = FENCE[k], len = alongB ? b1 - b0 : a1 - a0, n = Math.max(1, Math.round(len / fw)), sx = len / (n * fw), tone = R();
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, [x, z] = F.W(a0 + (a1 - a0) * t, b0 + (b1 - b0) * t), h2 = len / n / 2, ends = [-1, 1].map(g => gy(...F.W(a0 + (a1 - a0) * t + (alongB ? 0 : g * h2), b0 + (b1 - b0) * t + (alongB ? g * h2 : 0))));
        const y = Math.min(...ends), ry = alongB ? ryB : ryA;
        if (k === 'hedge') plant('hedge', x, z, 1, { ry, sx: sx * 1.02, h: o.h || 1, r: 1.5, tone, y: y - 0.06 }); else solid(k, x, z, ry, { sx, ...o, y: y - 0.04 });
        const e = alongB ? F.box(a0 - ft, a0 + ft, b0 + (b1 - b0) * i / n, b0 + (b1 - b0) * (i + 1) / n) : F.box(a0 + (a1 - a0) * i / n, a0 + (a1 - a0) * (i + 1) / n, b0 - ft, b0 + ft);
        col(e, k === 'hedge' ? Math.max(0.74, fh * (o.h || 1)) : fh, y);
      }
    };
    const kindS = R(), side = kindS < 0.6 ? ['hedge', { h: r(1.35, 1.8) }] : kindS < 0.82 ? ['board', wood] : ['stonewall', stone];
    const rearDrop = v.drop, bEnd = rearDrop ? v.te + 1.2 : v.end - 0.3;
    for (const g of [-1, 1]) row(side[0], g * (hw - 0.45), g * (hw - 0.45), 5.2, bEnd, side[1]);
    // 能买的那两栋：后院的绿篱修矮，坐在屋里就看得见海和城
    const seen = HOMES.some(q => q.villa && Math.hypot(P.at(0, 0)[0] - q.villa[0], P.at(0, 0)[1] - q.villa[1]) < 12);
    if (!rearDrop) row('hedge', -hw + 0.45, hw - 0.45, v.end - 0.35, v.end - 0.35, { h: seen ? 0.6 : 1.7 });
    // 门前：石矮墙或矮绿篱，车道和步道两边留口
    const cuts = [[v.da - 3.3, v.da + 3.3], [v.ea[0] - 1.15, v.ea[0] + 1.15]].sort((p, q) => p[0] - q[0]), fk = R(), fb = 4.6;
    let p = -hw + 0.45;
    for (const [c0, c1] of [...cuts, [hw - 0.45, 0]]) {
      const e = Math.min(c0, hw - 0.45);
      if (e - p > 1.1) {
        if (fk < 0.45) row('stonewall', p, e, fb, fb, stone); else if (fk < 0.8) row('hedge', p, e, fb, fb, { h: 0.72 });
        // 墙后、墙前一排草和龙舌兰
        for (let a = p + 0.5; a < e - 0.3; a += r(0.7, 1.1)) for (const b of [fb + 0.75, fb - 0.75]) {
          const [x, z] = F.W(a + r(-0.15, 0.15), b + r(-0.15, 0.15));
          if (R() < 0.78 && free(x, z, 0.3)) plant(pk(kinds), x, z, r(0.6, 0.95), { y: gy(x, z) - 0.02, t: PET, thin: R() < 0.4 });
        }
      }
      p = Math.max(p, c1);
    }
    // 信箱：车道靠马路的边上
    {
      const g = v.ea[0] < v.da ? -1 : 1, [x, z] = F.W(v.da + g * 3.1, 0.7);
      solid('mailbox', x, z, P.ry, { A: [0x2b2b2d, W_, W_, W_], B: [pk([0x1f2124, 0xb9bcbe, look.c[3]]), W_, 0xb02a1c, W_], y: gy(x, z) - 0.02 });
      col({ x0: x - 0.12, x1: x + 0.12, z0: z - 0.12, z1: z + 0.12 }, 1.2, gy(x, z));
    }
    // 车库侧墙外两个垃圾桶
    {
      const s = Math.sign(v.da - F.ab(P.x, P.z)[0]) || 1, a = clamp(v.da + s * 4.6, -hw + 1.2, hw - 1.2);
      for (let i = 0; i < 2; i++) { const [x, z] = F.W(a, v.gb + 1.6 + i * 0.7); if (!free(x, z, 0.32)) continue; solid('bin', x, z, F.alongX ? (s > 0 ? Math.PI / 2 : -Math.PI / 2) : (s > 0 ? 0 : Math.PI), { B: [0x2a2c2e, i ? 0x2b5a8c : 0x2a2c2e, W_, W_] }); col({ x0: x - 0.3, x1: x + 0.3, z0: z - 0.3, z1: z + 0.3 }, 1.02, y0); }
    }
    // 草地上零散的几丛
    for (let i = Math.floor(r(5, 11)); i > 0; i--) {
      const a = r(-hw + 1.4, hw - 1.4), b = r(5.8, v.end - 1.5), [x, z] = F.W(a, b), g = r(0.8, 1.3);
      if (!free(x, z, 0.75)) continue;
      const k = pk(['agave', 'tuft', 'leafy', 'box', 'bloom']);
      plant(k, x, z, g, { t: PET, y: gy(x, z) - 0.02 });
      for (let e = Math.floor(r(1, 4)); e > 0; e--) { const w = R() * 6.283, x2 = x + Math.cos(w) * g * 0.75, z2 = z + Math.sin(w) * g * 0.75; if (free(x2, z2, 0.3)) plant(pk(['tuft', 'lav', 'daisy']), x2, z2, r(0.5, 0.75), { t: PET, y: gy(x2, z2) - 0.02, thin: true }); }
    }
    // 树：门前一棵大的，两侧、后院角上几棵小的
    const trees = [];
    const tree = (a0, a1, b0, b1, s0, s1, m) => {
      for (let i = 0; i < 14; i++) {
        const [x, z] = F.W(r(a0, a1), r(b0, b1));
        if (!free(x, z, m) || trees.some(t => Math.hypot(t.x - x, t.z - z) < 4.5)) continue;
        const t = { x, z, y: gy(x, z) - 0.1, s: r(s0, s1), c: pk([0xffffff, 0xf2f6e4, 0xeef0dc]) };
        trees.push(t); L.trees.push(t);
        col({ x0: x - 0.22, x1: x + 0.22, z0: z - 0.22, z1: z + 0.22 }, 3.8, t.y);
        break;
      }
    };
    const gs = v.ea[0] < v.da ? -1 : 1;
    tree(gs > 0 ? v.ea[0] + 2 : -hw + 2, gs > 0 ? hw - 2 : v.ea[0] - 2, 5.4, 8, 0.75, 1, 1.5);
    for (const g of [-1, 1]) for (let i = 0; i < 2; i++) if (R() < 0.7) tree(g > 0 ? hw - 3 : -hw + 1.3, g > 0 ? hw - 1.3 : -hw + 3, 6 + i * 9, 14 + i * 8, 0.5, 0.75, 1.0);
    L.gardens.push(Y);
  }
}

export function buildVillas(scene, L, hi) {
  const items = [], waters = [], G = { P: [], N: [], S: [], I: [] };
  const quad = (a, b, c, d, seed, flag) => {
    const o = G.P.length / 3, nx = -(b[2] - a[2]), nz = b[0] - a[0], l = Math.hypot(nx, nz) || 1;
    for (const p of [a, b, c, d]) { G.P.push(...p); G.N.push(nx / l, 0, nz / l); G.S.push(seed, flag); }
    G.I.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  const W_ = 0xffffff;
  for (const v of L.hill.villas) {
    const { M, P, pool: Q, look } = v, c = look.c, y = v.y - 0.05, d = pack3(FIN[look.fin[0]], FIN[look.fin[1]], ROOF.flat, FIN[look.fin[2]] - 4) + 4096 * (4 + v.solar);
    items.push({ v: v.k, mir: P.mir, x: P.x, y, z: P.z, ry: P.ry, r: 16.5, A: c.slice(0, 4), B: [c[4], v.k === 1 ? v.accent : c[5], c[6], c[7]], C: [P.sx - 1, P.sz - 1, v.seed, d] });
    items.push({ v: 3, mir: Q.mir, x: Q.x, y, z: Q.z, ry: Q.ry, r: 9.5, A: c.slice(0, 4), B: [c[4], c[5], c[6], c[7]], C: [Q.sx - 1, Q.sz - 1, v.seed, d] });
    for (const [x0, x1, z0, z1, wy, dep, spa] of pool.water) { const r = Q.rect(x0, x1, z0, z1); waters.push({ ...r, y: y + wy, dep, spa }); }
    for (const [K, src] of [[P, M], [Q, pool]]) for (const [x0, z0, x1, z1, ya, yb, h] of src.pane || []) {
      const a = K.at(x0, z0), b = K.at(x1, z1);
      quad([a[0], y + ya, a[1]], [b[0], y + yb, b[1]], [b[0], y + yb + h, b[1]], [a[0], y + ya + h, a[1]], v.seed, 0);
    }
    for (const [x, z0, z1, y1, yb] of pool.fall) { const a = Q.at(x, z0), b = Q.at(x, z1); quad([a[0], y + yb, a[1]], [b[0], y + yb, b[1]], [b[0], y + y1, b[1]], [a[0], y + y1, a[1]], v.seed, 1); }
  }
  kitField(scene, [...VILLAS, pool], items, [34, 110], hi);
  // 平台边上的玻璃栏板
  for (const l of L.hill.rails) if (l.glass) {
    const c = Math.cos(l.ry) * (l.len / 2 - 0.01), s = Math.sin(l.ry) * (l.len / 2 - 0.01), a = [l.x - c, l.z + s], b = [l.x + c, l.z - s];
    quad([a[0], l.y + 0.1, a[1]], [b[0], l.y + 0.1, b[1]], [b[0], l.y + 1.03, b[1]], [a[0], l.y + 1.03, a[1]], 0.5, 0);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(G.P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(G.N, 3)); g.setAttribute('iSeed', new T.Float32BufferAttribute(G.S, 2)); g.setIndex(G.I);
  const glass = new T.Mesh(g, railGlassMat());
  glass.name = 'villa-glass'; glass.matrixAutoUpdate = false;
  scene.add(glass);
  // 水面：一池一个实例
  const wg = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m4 = new T.Matrix4(), ws = new Float32Array(waters.length * 2);
  wg.setAttribute('iSeed', new T.InstancedBufferAttribute(ws, 2));
  const wm = new T.InstancedMesh(wg, poolMat(), waters.length);
  waters.forEach((w, i) => {
    m4.makeScale(w.x1 - w.x0, 1, w.z1 - w.z0).setPosition((w.x0 + w.x1) / 2, w.y, (w.z0 + w.z1) / 2);
    wm.setMatrixAt(i, m4); ws[2 * i] = w.dep; ws[2 * i + 1] = w.spa;
  });
  wm.frustumCulled = false; wm.receiveShadow = true; wm.name = 'villa-water';
  scene.add(wm);
}
// 泳池的水面（世界坐标的矩形）：人走进去要沉下去，见 world.js 的 baseAt
export const villaWater = v => v.pool.rect(...pool.water[0].slice(0, 4));
export const villaPoolKit = pool;

// ---------- 院子：布局 ----------
// 每块宅地按房子分成几格，一格是一家：临街那边按房型配栅栏、矮墙、铁栏杆或绿篱（在小路、车道那里断开），两家之间从房子正面往后立木板围栏，
// 墙根是花坛，门口是花盆，路边是信箱，侧墙边是垃圾桶。栅栏和绿篱有薄薄的碰撞盒，灌木花草没有（能踩过去）。
// 结果放进 L.gardens（每块宅地一项：solid 硬的小件，plant 植物），草坪放进 L.lawns
const NV = [[0, -1], [1, 0], [0, 1], [-1, 0]];      // 四边朝外的方向：−z、+x、+z、−x
const inR = (r, x, z, m = 0) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m;
// 一节长、半厚、碰撞高（矮的比看上去低一点，跳起来能翻过去；木板围栏翻不过去）
const FENCE = { picket: [2, 0.05, 0.72], iron: [2, 0.04, 0.74], board: [2.4, 0.09, 1.66], rail: [2.6, 0.07, 0.74], lowwall: [2, 0.16, 0.74], stonewall: [2, 0.17, 0.7], hedge: [2, 0.26, 0.74] };
const FRONT = {
  bungalow: [['picket', 0.34], ['hedge', 0.22], ['rail', 0.06]], spanish: [['lowwall', 0.42], ['hedge', 0.16], ['iron', 0.1]], ranch: [['rail', 0.42], ['hedge', 0.14]],
  family: [['picket', 0.2], ['hedge', 0.3]], medit: [['iron', 0.36], ['lowwall', 0.2], ['hedge', 0.2]], victorian: [['iron', 0.4], ['picket', 0.3], ['hedge', 0.1]],
};
const PETAL = [0xf4f0ea, 0xd9568a, 0xc22f4e, 0xf0b63a, 0xe9813a, 0x8a5bb8, 0xe7a3bd, 0xb23a8e];
const LAWN = [0x66733f, 0x5f7040, 0x6e7845, 0x757644, 0x647241];
function planYards(L) {
  L.gardens = []; L.lawns = [];
  const by = new Map();
  for (const b of L.bld.house) { if (!by.has(b.lot.key)) by.set(b.lot.key, []); by.get(b.lot.key).push(b); }
  for (const [key, list] of by) {
    const lot = list[0].lot, W = lot.x1 - lot.x0, D = lot.z1 - lot.z0, na = W >= 50 ? 3 : 2, nb = D >= 50 ? 3 : 2, sw = W / na, sd = D / nb;
    const road = L.blocks.find(k => k.bi + ',' + k.bj === key).road, R = mulberry32(Math.floor(seedOf(lot.x0, lot.z0) * 4294967296));
    const r = (a, b) => a + (b - a) * R(), pk = a => a[Math.floor(R() * a.length)];
    const Y = { x: (lot.x0 + lot.x1) / 2, z: (lot.z0 + lot.z1) / 2, r: Math.hypot(W, D) / 2, solid: [], plant: [] };
    const trees = L.trees.filter(t => inR(lot, t.x, t.z, 0.5)), cells = [];
    for (let q = 0; q < nb; q++) for (let a = 0; a < na; a++) {
      const c = { a, q, x0: lot.x0 + a * sw, x1: lot.x0 + (a + 1) * sw, z0: lot.z0 + q * sd, z1: lot.z0 + (q + 1) * sd };
      c.h = (list.find(b => inR(c, b.x, b.z)) || {}).hs;
      cells.push(c); L.lawns.push({ x0: c.x0, x1: c.x1, z0: c.z0, z1: c.z1, c: pk(LAWN) });
    }
    // 不能占的地方：房子、台阶、小路、车道、空调外机，后面再加上垃圾桶和花坛
    const hard = [], ways = [], soft = [];
    for (const { hs: h } of list) {
      hard.push(...h.solid, ...h.pads); ways.push(h.path); if (h.drive) ways.push(h.drive);
      if (h.ac) hard.push({ x0: h.ac.x - 0.5, x1: h.ac.x + 0.5, z0: h.ac.z - 0.5, z1: h.ac.z + 0.5 });
      const big = h.solid.concat(h.pads);
      h.box = { x0: Math.min(...big.map(q => q.x0)), x1: Math.max(...big.map(q => q.x1)), z0: Math.min(...big.map(q => q.z0)), z1: Math.max(...big.map(q => q.z1)) };
    }
    let nearH = hard, nearW = ways;           // 只查这一家附近的，快一些
    const free = (x, z, m) => !nearH.some(q => inR(q, x, z, m)) && !nearW.some(q => inR(q, x, z, m * 0.8 + 0.08)) && !soft.some(q => inR(q, x, z, m * 0.5)) && !trees.some(t => Math.hypot(t.x - x, t.z - z) < m + 0.35);
    const col = (x0, z0, x1, z1, h) => L.boxes.push({ x0, z0, x1, z1, h: 0.15 + h, y0: 0 });
    const W_ = 0xffffff;
    const solid = (k, x, z, ry, o = {}) => Y.solid.push({ k, x, y: 0.16, z, ry, r: 1.6, s: 1, A: [W_, W_, W_, W_], B: [W_, W_, W_, W_], C: [(o.sx || 1) - 1, (o.sz || 1) - 1, R(), (o.fin || 0)], ...o });
    const plant = (k, x, z, s, o = {}) => Y.plant.push({ k, x, y: 0.17, z, ry: R() * 6.283, s, h: r(0.88, 1.12), sx: 1, t: 0xffffff, tone: R(), r: 1.1 * s, thin: false, ...o });

    // 一道栅栏：朝 s 边，在 line 上从 a0 到 a1；碰到树、小路、车道、房子自动断开
    const fence = (k, s, line, a0, a1, o = {}, cuts = []) => {
      const [fw, ft, fh] = FENCE[k], ax = s & 1 ? 'z' : 'x', px = s & 1 ? 'x' : 'z', gaps = cuts.slice();
      for (const t of trees) if (Math.abs(t[px] - line) < ft + 0.36) gaps.push([t[ax] - 0.42, t[ax] + 0.42]);
      for (const [set, m] of [[ways, 0.16], [hard, 0.3]]) for (const q of set) if (line > q[px + '0'] - m - ft && line < q[px + '1'] + m + ft) gaps.push([q[ax + '0'] - m, q[ax + '1'] + m]);
      gaps.sort((p, q) => p[0] - q[0]);
      const runs = [];
      let p = a0;
      for (const [c0, c1] of gaps) { if (Math.min(c0, a1) - p > 0.75) runs.push([p, Math.min(c0, a1)]); p = Math.max(p, c1); }
      if (a1 - p > 0.75) runs.push([p, a1]);
      const at = a => (ax === 'x' ? [a, line] : [line, a]), ry = Math.atan2(NV[s][0], NV[s][1]), tone = R();
      for (const [p0, p1] of runs) {
        const len = p1 - p0, n = Math.max(1, Math.round(len / fw)), sx = len / (n * fw);
        for (let i = 0; i < n; i++) {
          const [x, z] = at(p0 + (len * (i + 0.5)) / n);
          if (k === 'hedge') plant('hedge', x, z, 1, { ry, sx, h: o.h || 1, r: 1.4, tone }); else solid(k, x, z, ry, { sx, ...o });
        }
        // 收尾的柱子：每节左端自带一根，差最后一根；矮墙、铁栏杆两头是门柱
        if (o.pier) for (const e of [p0 + 0.19, p1 - 0.19]) { const [x, z] = at(e); solid('pier', x, z, ry, o.pier); }
        else if (k !== 'hedge' && k !== 'board') { const [x, z] = at(s < 2 ? p0 : p1); solid('post', x, z, ry, { A: k === 'picket' ? [o.A[3], W_, W_, W_] : o.A }); }
        const [x0, z0] = at(p0), [x1, z1] = at(p1), t = o.pier ? 0.17 : ft;
        if (ax === 'x') col(x0, z0 - t, x1, z1 + t, fh * (o.h || 1)); else col(x0 - t, z0, x1 + t, z1, fh * (o.h || 1));
      }
      return runs;
    };
    const WOODS = [0x84694f, 0x7a6a59, 0x938a7b, 0x5c4c3f, 0x907054], wood = pk(WOODS);
    const board = () => ({ A: [wood, W_, W_, W_] });

    // 两家之间：从两栋房子里靠后的那个正面再往后一点开始，前院敞着；最中间的空地留一个口子
    const p1 = r(0.4, 0.85), cellAt = (a, q) => cells[q * na + a], segs = new Map();
    for (const v of [1, 0]) for (let i = 1; i < (v ? na : nb); i++) for (let j = 0; j < (v ? nb : na); j++) {
      const A = v ? cellAt(i - 1, j) : cellAt(j, i - 1), B = v ? cellAt(i, j) : cellAt(j, i), hs = [A.h, B.h].filter(Boolean), n = v ? nb : na;
      let a0 = v ? A.z0 : A.x0, a1 = v ? A.z1 : A.x1;
      const lo = v ? 'z0' : 'x0', hi = v ? 'z1' : 'x1';
      if (j === 0) a0 = road[v ? 0 : 3] ? Math.max(...hs.map(h => h.box[lo])) + r(0.9, 1.8) : a0 + 0.1;
      if (j === n - 1) a1 = road[v ? 2 : 1] ? Math.min(...hs.map(h => h.box[hi])) - r(0.9, 1.8) : a1 - 0.1;
      let k = R() < p1 ? 'board' : R() < 0.35 ? 'hedge' : R() < 0.25 ? 'picket' : null;
      if (hs.length < 2 && v) k = null;
      segs.set((v ? 'V' : 'H') + i + ',' + j, { a0, a1, k });
      if (k && a1 - a0 > 1.5) fence(k, v ? 1 : 2, v ? A.x1 : A.z1, a0, a1, k === 'board' ? board() : k === 'picket' ? { A: [W_, W_, W_, 0xece8de] } : { h: 1.25 });
    }

    // 每一家
    const done = new Set();
    for (const c of cells) {
      const h = c.h;
      if (!h) continue;
      const about = q => q.x1 > c.x0 - 2 && q.x0 < c.x1 + 2 && q.z1 > c.z0 - 2 && q.z0 < c.z1 + 2;
      nearH = hard.filter(about); nearW = ways.filter(about); soft.length = 0;
      const f = h.fid, o = h.look, name = NAMES[h.v], edge = s => (s === 0 ? c.z0 + 0.3 : s === 1 ? c.x1 - 0.3 : s === 2 ? c.z1 - 0.3 : c.x0 + 0.3);
      const street = s => road[s] && (s === 0 ? c.q === 0 : s === 1 ? c.a === na - 1 : s === 2 ? c.q === nb - 1 : c.a === 0);
      const lk = f & 1 ? 'z' : 'x', dk = f & 1 ? 'x' : 'z';          // 沿街的轴、进深的轴
      const u = R();
      let st = null, acc = 0;
      for (const [k, p] of FRONT[name]) { acc += p; if (!st && u < acc) st = k; }
      const stone = { A: [o.c[7], W_, W_, W_], fin: FIN[o.fin[2]] }, plaster = { A: [o.c[0], W_, W_, W_], fin: FIN.stucco };
      const S = st === 'picket' ? { A: [W_, W_, W_, pk([0xf0ede4, 0xe8e4d8])] } : st === 'iron' ? { pier: name === 'medit' ? plaster : stone, A: [0x101012, W_, W_, W_] }
        : st === 'lowwall' ? { ...plaster, pier: plaster } : st === 'rail' ? { A: [pk([0x86705a, 0x9a8c7a, 0xece8dc]), W_, W_, W_] } : { h: r(0.75, 1.05) };
      // 信箱：小路或车道边上
      const way = h.drive && R() < 0.6 ? h.drive : h.path, sg = R() < 0.5 ? -1 : 1, cuts = [];
      for (const g of [sg, -sg]) {
        const a = g > 0 ? way[lk + '1'] + 0.45 : way[lk + '0'] - 0.45, e = edge(f) + NV[f][f & 1 ? 0 : 1] * 0.02, [x, z] = lk === 'x' ? [a, e] : [e, a];
        if (a < c[lk + '0'] + 0.4 || a > c[lk + '1'] - 0.4 || !free(x, z, 0.12)) continue;
        solid('mailbox', x, z, h.ry, { A: [pk([0xe9e5da, wood, 0x2b2b2d]), W_, W_, W_], B: [pk([0x1f2124, 0xb9bcbe, 0x27405c, 0x5d1f1c, 0xe4e1d8, 0x2c4638]), W_, 0xb02a1c, W_] });
        col(x - 0.12, z - 0.12, x + 0.12, z + 0.12, 1.2);
        cuts.push([a - 0.3, a + 0.3]);
        break;
      }
      // 临街的一边，再往两侧拐回来
      const lo = lk === 'x' ? 3 : 0, hi = lk === 'x' ? 1 : 2;      // 沿街方向两头的边
      const a0 = street(lo) ? edge(lo) : c[lk + '0'] + 0.08, a1 = street(hi) ? edge(hi) : c[lk + '1'] - 0.08;
      if (st) fence(st, f, edge(f), a0, a1, S, cuts);
      const low = f === 0 || f === 3, face = low ? h.box[dk + '0'] + 1.2 : h.box[dk + '1'] - 1.2;       // 房子正面往后一点
      for (const s of [lo, hi]) {
        if (street(s)) {
          // 街角那家：侧面也临街，前半截跟正面一样，后院用木板围栏
          if (st) fence(st, s, edge(s), low ? edge(f) : face, low ? face : edge(f), S);
          const b0 = low ? face : c[dk + '0'] + 0.1, b1 = low ? c[dk + '1'] - 0.1 : face, q = R();
          if (q < 0.5) fence('board', s, edge(s), b0, b1, board());
          else if (st && q < 0.8) fence(st, s, edge(s), b0, b1, S);
          else if (q < 0.9) fence('hedge', s, edge(s), b0, b1, { h: 1.15 });
        } else if (st) {
          // 和邻居之间：接到两家之间的围栏为止
          const id = lk === 'x' ? 'V' + (s === 1 ? c.a + 1 : c.a) + ',' + c.q : 'H' + (s === 2 ? c.q + 1 : c.q) + ',' + c.a, g = segs.get(id), tag = id + (low ? 0 : 1);
          if (!g || done.has(tag)) continue;
          done.add(tag);
          fence(st, s, s === 1 ? c.x1 - 0.1 : s === 2 ? c.z1 - 0.1 : s === 3 ? c.x0 + 0.1 : c.z0 + 0.1, low ? edge(f) : g.a1, low ? g.a0 : edge(f), S);
        }
      }
      // 垃圾桶：侧墙边，靠近正面，两三个一排
      const nBin = R() < 0.85 ? (R() < 0.6 ? 3 : 2) : 0, bs = h.ac ? (h.at(1, 0)[0] - h.x) * (h.ac.x - h.x) + (h.at(1, 0)[1] - h.z) * (h.ac.z - h.z) > 0 ? -1 : 1 : R() < 0.5 ? -1 : 1;
      const lids = [0x2a2c2e, 0x2b5a8c, 0x3e6b36], bz = h.FD * r(0.08, 0.2);
      for (let i = 0; i < nBin; i++) {
        const [x, z] = h.at(bs * (h.FW / 2 + 0.5), bz - i * 0.68);
        if (!free(x, z, 0.24) || !inR(c, x, z, -0.45)) continue;
        solid('bin', x, z, h.ry + bs * Math.PI / 2 + r(-0.09, 0.09), { B: [i === 0 ? 0x2a2c2e : pk([0x2a2c2e, lids[i]]), lids[i], W_, W_] });
        col(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 1.02);
        soft.push({ x0: x - 0.45, x1: x + 0.45, z0: z - 0.45, z1: z + 0.45 });
      }
      // 门口一对花盆
      if (R() < 0.65) {
        const w = h.M.path[2] / 2 + 0.34, lx = h.M.path[0] * h.sx * h.g, lz = h.M.path[1] + (h.FD - h.M.D) / 2 + 0.22, B = [pk([0x9a4a30, 0xb8b2a6, 0x2f3a44, 0x7a6a58, 0xd8d2c4]), W_, W_, W_], kind = pk(['box', 'box', 'leafy', 'agave', 'daisy']), t = pk(PETAL);
        for (const g of [-1, 1]) {
          const [x, z] = h.at(lx + g * w, lz);
          if (hard.some(q => inR(q, x, z, 0.16)) || ways.some(q => q !== h.path && inR(q, x, z, 0.2))) continue;
          solid('pot', x, z, 0, { B, s: 0.95 });
          plant(kind, x, z, kind === 'box' ? 0.56 : 0.6, { y: 0.16 + 0.33, t });
          col(x - 0.18, z - 0.18, x + 0.18, z + 0.18, 0.42);
          soft.push({ x0: x - 0.3, x1: x + 0.3, z0: z - 0.3, z1: z + 0.3 });
        }
      }
      // 花坛：模型里留好的几处，再沿着没有门、没有台阶的墙根找几段
      const kerb = pk([{ A: [0xa9a498, W_, W_, W_], fin: FIN.stucco }, stone, stone]), main = pk(['box', 'leafy', 'leafy', 'bloom']), acc2 = pk(['daisy', 'lav', 'tuft', 'daisy']), tint = pk(PETAL), tint2 = pk(PETAL);
      const beds = h.beds.map(q => ({ ...q }));
      for (const q of beds) soft.push(q);
      for (const q of h.solid) if (q.h > 2) for (let s = 0; s < 4; s++) {
        const n = NV[s], along = s & 1 ? 'z' : 'x', wall = s === 0 ? q.z0 : s === 1 ? q.x1 : s === 2 ? q.z1 : q.x0, off = s & 1 ? n[0] : n[1];
        if (R() > (s === f ? 0.9 : s === (f + 2) % 4 ? 0.3 : 0.55)) continue;
        let start = null;
        const pts = [];
        for (let a = q[along + '0'] + 0.1; a <= q[along + '1'] - 0.05; a += 0.3) {
          const e = wall + off * 0.52, [x, z] = along === 'x' ? [a, e] : [e, a];
          const ok = free(x, z, 0.4) && inR(c, x, z, -1.0);
          if (ok && start === null) start = a;
          if (!ok && start !== null) { pts.push([start, a - 0.3]); start = null; }
        }
        if (start !== null) pts.push([start, q[along + '1'] - 0.1]);
        for (let [b0, b1] of pts) {
          if (b1 - b0 < 1.4 || beds.length > 5) continue;
          const mx = s === f ? 7 : r(2, 4.5);
          if (b1 - b0 > mx) { if (R() < 0.5) b1 = b0 + mx; else b0 = b1 - mx; }
          const w0 = Math.min(wall, wall + off * 0.92), w1 = Math.max(wall, wall + off * 0.92);
          const bd = along === 'x' ? { x0: b0, x1: b1, z0: w0, z1: w1, n } : { z0: b0, z1: b1, x0: w0, x1: w1, n };
          beds.push(bd); soft.push(bd);
        }
      }
      for (const q of beds) {
        const side = q.n[0] !== 0, len = side ? q.z1 - q.z0 : q.x1 - q.x0, dep = side ? q.x1 - q.x0 : q.z1 - q.z0, cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2;
        solid('bed', cx, cz, Math.atan2(q.n[0], q.n[1]), { sx: len / 1.6, sz: dep / 0.9, r: len / 2 + 0.5, ...kerb });
        const put = (a, d, k, s, e) => { const w = q.n[0] + q.n[1] > 0 ? (side ? q.x0 : q.z0) + d : (side ? q.x1 : q.z1) - d; plant(k, side ? w : cx + a, side ? cz + a : w, s, { y: 0.21, ...e }); };
        for (let a = -len / 2 + 0.36; a < len / 2 - 0.2;) { const s = r(0.72, 1.02) * (main === 'box' ? 0.86 : 1); put(a, 0.36, R() < 0.85 ? main : 'leafy', s, { t: tint }); a += s * r(0.8, 1.05); }
        for (let a = -len / 2 + 0.2; a < len / 2 - 0.12; a += r(0.3, 0.42)) if (R() < 0.62) put(a, dep - 0.2, acc2, r(0.62, 0.9) * (acc2 === 'tuft' ? 0.62 : 1), { t: tint2, thin: true });
      }
      // 零散的灌木：贴着院子边
      for (let i = Math.floor(r(2, 6)); i > 0; i--) {
        const s = Math.floor(R() * 4), t = r(0.08, 0.92), d = r(0.75, 1.3), x = s === 1 ? c.x1 - d : s === 3 ? c.x0 + d : c.x0 + (c.x1 - c.x0) * t, z = s === 0 ? c.z0 + d : s === 2 ? c.z1 - d : c.z0 + (c.z1 - c.z0) * t;
        const k = pk(['leafy', 'leafy', 'bloom', 'tuft', 'agave', 'box']), g = r(0.8, 1.35);
        if (!free(x, z, 0.55 * g)) continue;
        plant(k, x, z, g * (k === 'box' ? 0.9 : 1), { t: pk(PETAL), thin: i & 1 });
        for (let e = Math.floor(r(0, 3.5)); e > 0; e--) { const w = R() * 6.283, x2 = x + Math.cos(w) * g * 0.7, z2 = z + Math.sin(w) * g * 0.7; if (free(x2, z2, 0.2) && inR(c, x2, z2, -0.6)) plant(acc2, x2, z2, r(0.6, 0.85) * (acc2 === 'tuft' ? 0.7 : 1), { t: tint2, thin: true }); }
        soft.push({ x0: x - 0.4 * g, x1: x + 0.4 * g, z0: z - 0.4 * g, z1: z + 0.4 * g });
      }
      // 偶尔种一棵小树；树下围一圈石头
      if (R() < 0.3) for (let i = 0; i < 12; i++) {
        const x = r(c.x0 + 1.6, c.x1 - 1.6), z = r(c.z0 + 1.6, c.z1 - 1.6);
        if (!free(x, z, 1.5) || trees.some(t => Math.hypot(t.x - x, t.z - z) < 3.2)) continue;
        const t = { x, z, s: r(0.5, 0.68), c: pk([0xffffff, 0xf2f6e4, 0xfaf0d6, 0xfff2de]) };
        L.trees.push(t); trees.push(t); col(x - 0.2, z - 0.2, x + 0.2, z + 0.2, 3.8);
        break;
      }
      for (const t of trees) if (inR(c, t.x, t.z, -0.9) && !t.ring && R() < 0.4 && !hard.concat(ways, soft).some(q => inR(q, t.x, t.z, 0.78))) {
        t.ring = true;
        solid('ring', t.x, t.z, R() * 6, { r: 0.8 });
        for (let i = 0, n = Math.floor(r(3, 7)); i < n; i++) { const w = (i / n) * 6.283 + r(-0.3, 0.3); plant(acc2 === 'tuft' ? 'daisy' : acc2, t.x + Math.cos(w) * 0.42, t.z + Math.sin(w) * 0.42, r(0.55, 0.75), { y: 0.2, t: tint2, thin: true }); }
      }
    }
    L.gardens.push(Y);
  }
}

// ---------- 院子：植物的贴图和形状 ----------
// 贴图 4 × 4 格，现画。花瓣一律画成品红色（蓝 = 红 > 绿），着色器里换成每株自己的花色；[3, 2] 那格是纯品红，给栅栏、花盆这些单色的小件用
function plantTex() {
  const S = 1024, Q = 256, R = mulberry32(417), TAU = Math.PI * 2;
  const cv = () => { const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.lineCap = 'round'; return g; };
  const gc = cv(), ga = cv(), both = [gc, ga], r = (a, b) => a + (b - a) * R();
  const hsl = (h, s, l) => `hsl(${h.toFixed(1)},${(s * 100).toFixed(1)}%,${(l * 100).toFixed(1)}%)`, pet = l => `rgb(${Math.round(l * 255)},${Math.round(l * 150)},${Math.round(l * 255)})`;
  const cell = (i, j, bg, full, fn) => {
    for (const g of both) { g.save(); g.beginPath(); g.rect(i * Q, j * Q, Q, Q); g.clip(); g.translate(i * Q, j * Q); }
    gc.fillStyle = bg; gc.fillRect(0, 0, Q, Q);
    if (full) { ga.fillStyle = '#fff'; ga.fillRect(0, 0, Q, Q); }
    fn();
    for (const g of both) g.restore();
  };
  const shape = (x, y, a, col, path) => { for (const g of both) { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = g === gc ? col : '#fff'; g.beginPath(); path(g); g.fill(); g.restore(); } };
  // 叶子：叶柄在 (x, y)，叶尖朝 a 方向（0 朝上）
  const leaf = (x, y, a, l, w, col, vein = 0) => {
    shape(x, y, a, col, g => { g.moveTo(0, 0); g.bezierCurveTo(w * 0.9, -l * 0.2, w * 0.75, -l * 0.75, 0, -l); g.bezierCurveTo(-w * 0.75, -l * 0.75, -w * 0.9, -l * 0.2, 0, 0); });
    if (vein) { gc.save(); gc.translate(x, y); gc.rotate(a); gc.strokeStyle = `rgba(225,235,170,${vein})`; gc.lineWidth = 1.2; gc.beginPath(); gc.moveTo(0, -l * 0.05); gc.lineTo(0, -l * 0.85); gc.stroke(); gc.restore(); }
  };
  const dot = (x, y, q, col) => shape(x, y, 0, col, g => g.arc(0, 0, q, 0, TAU));
  const line = (x0, y0, cx, cy, x1, y1, w, col) => { for (const g of both) { g.strokeStyle = g === gc ? col : '#fff'; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke(); } };
  const flower = (x, y, q, n, l) => { const a = R() * TAU; for (let k = 0; k < n; k++) leaf(x, y, a + (k / n) * TAU, q * r(0.9, 1.1), q * (n > 6 ? 0.36 : 0.62), pet(l * r(0.82, 1.08))); dot(x, y, q * 0.24, hsl(46, 0.75, 0.5)); };
  // 一团叶子，外缘参差；层次从暗到亮
  const tuft = (rad, len, wid, rows, hue, sat) => {
    const ph = [R() * TAU, R() * TAU, R() * TAU], edge = a => rad * (1 + 0.12 * Math.sin(a * 3 + ph[0]) + 0.08 * Math.sin(a * 5 + ph[1]) + 0.05 * Math.sin(a * 9 + ph[2]));
    for (const [n, l0, l1] of rows) for (let i = 0; i < n; i++) { const a = R() * TAU, q = Math.sqrt(R()) * edge(a), l = len * r(0.75, 1.3); leaf(128 + Math.cos(a) * q, 128 + Math.sin(a) * q, a + Math.PI / 2 + r(-0.8, 0.8), l, l * wid * r(0.8, 1.2), hsl(hue + r(-12, 14), sat + r(-0.08, 0.1), r(l0, l1)), len > 24 ? 0.16 : 0); }
  };
  const fill = (n, len, wid, l0, l1, hue, sat) => { for (let i = 0; i < n; i++) { const l = len * r(0.75, 1.3), d = i / n; leaf(R() * Q, R() * Q, R() * TAU, l, l * wid, hsl(hue + r(-12, 14), sat + r(-0.08, 0.1), l0 + (l1 - l0) * (0.55 * d + 0.45 * R())), len > 24 ? 0.12 : 0); } };
  cell(0, 0, hsl(94, 0.3, 0.17), false, () => tuft(92, 19, 0.6, [[420, 0.1, 0.16], [380, 0.15, 0.23], [260, 0.21, 0.32]], 94, 0.32));
  cell(1, 0, hsl(94, 0.3, 0.09), true, () => fill(1500, 19, 0.6, 0.08, 0.3, 94, 0.32));
  cell(2, 0, hsl(88, 0.3, 0.2), false, () => tuft(76, 40, 0.46, [[90, 0.11, 0.18], [80, 0.17, 0.26], [52, 0.24, 0.36]], 88, 0.36));
  cell(3, 0, hsl(88, 0.3, 0.1), true, () => fill(420, 40, 0.46, 0.09, 0.3, 88, 0.34));
  cell(0, 1, hsl(92, 0.3, 0.2), false, () => { tuft(74, 32, 0.46, [[110, 0.11, 0.18], [100, 0.17, 0.27]], 92, 0.34); for (let i = 0; i < 30; i++) { const a = R() * TAU, q = Math.sqrt(R()) * 88; flower(128 + Math.cos(a) * q, 128 + Math.sin(a) * q, r(12, 17), 5, r(0.72, 1)); } });
  cell(1, 1, hsl(92, 0.3, 0.12), true, () => { fill(420, 30, 0.46, 0.09, 0.25, 92, 0.34); for (let i = 0; i < 62; i++) flower(R() * Q, R() * Q, r(12, 17), 5, r(0.6, 0.95)); });
  // 薰衣草一类：细秆顶上一串小花
  cell(2, 1, hsl(100, 0.2, 0.3), false, () => {
    for (let i = 0; i < 70; i++) { const a = r(-0.9, 0.9), l = r(50, 105); leaf(128 + r(-26, 26), 252, a, l, 5, hsl(98 + r(-10, 16), 0.18, r(0.16, 0.36))); }
    for (let i = 0; i < 24; i++) {
      const a = r(-0.5, 0.5), l = r(150, 236), x0 = 128 + r(-22, 22), x1 = x0 + Math.sin(a) * l, y1 = 252 - Math.cos(a) * l;
      line(x0, 252, x0 + Math.sin(a) * l * 0.35, 252 - l * 0.6, x1, y1, 2.2, hsl(96, 0.2, 0.28));
      for (let k = 0; k < 15; k++) { const f = k / 15 * 0.36, x = x1 + (x0 - x1) * f, y = y1 + (252 - y1) * f, q = 3 + 3.4 * Math.sin(Math.PI * (k + 1) / 17); for (const g of [-1, 1]) dot(x + g * q * 0.7 + r(-1, 1), y + r(-2, 2), q * r(0.7, 1), pet(r(0.45, 1))); }
    }
  });
  // 雏菊一类：矮叶子上面开着一朵朵花
  cell(3, 1, hsl(98, 0.3, 0.2), false, () => {
    for (let i = 0; i < 130; i++) leaf(128 + r(-92, 92), 254, r(-0.7, 0.7), r(60, 128), 11, hsl(98 + r(-12, 12), 0.32, r(0.12, 0.3)));
    for (let i = 0; i < 17; i++) { const x = 128 + r(-94, 94), y = r(34, 150); line(128 + (x - 128) * 0.6, 250, x, 200, x, y, 2.4, hsl(96, 0.3, 0.25)); flower(x, y, r(17, 24), 9, r(0.78, 1)); }
  });
  // 观赏草：一蓬细长的叶子往外弯
  const blades = (n, l0, l1, hue, sat, a0, a1) => { for (let i = 0; i < n; i++) { const a = r(-1, 1), l = r(l0, l1), x0 = 128 + a * 16 + r(-8, 8), bx = x0 + a * l * 0.38, tx = x0 + a * l * r(0.75, 1), ty = 254 - l * (1 - 0.42 * a * a), w = r(2.2, 4.4), my = 254 - l * 0.72, c = hsl(hue + r(-12, 12), sat, r(a0, a1)); shape(0, 0, 0, c, g => { g.moveTo(x0 - w, 254); g.quadraticCurveTo(bx - w * 0.7, my, tx, ty); g.quadraticCurveTo(bx + w * 0.7, my, x0 + w, 254); }); } };
  cell(0, 2, hsl(72, 0.26, 0.28), false, () => blades(170, 110, 245, 72, 0.28, 0.15, 0.46));
  cell(1, 2, hsl(60, 0.24, 0.34), false, () => { blades(130, 90, 180, 70, 0.26, 0.16, 0.42); for (let i = 0; i < 9; i++) { const a = r(-0.55, 0.55), l = r(190, 238), x1 = 128 + Math.sin(a) * l, y1 = 254 - Math.cos(a) * l; line(128, 254, 128 + a * 30, 140, x1, y1, 2.2, hsl(48, 0.3, 0.45)); for (let k = 0; k < 90; k++) { const f = R() * 0.38, x = x1 + (128 - x1) * f, y = y1 + (254 - y1) * f; leaf(x, y, a + r(-0.9, 0.9), r(9, 20), 2.4, hsl(42 + r(-6, 6), 0.32, r(0.55, 0.8))); } } });
  // 龙舌兰的一片叶子（下端是叶根）
  cell(2, 2, hsl(140, 0.14, 0.34), false, () => { const p = w => g => { g.moveTo(-w * 0.7, 256); g.bezierCurveTo(-w * 1.15, 170, -w * 0.8, 90, 0, 4); g.bezierCurveTo(w * 0.8, 90, w * 1.15, 170, w * 0.7, 256); }; shape(128, 0, 0, hsl(74, 0.3, 0.56), p(92)); shape(128, 0, 0, hsl(146, 0.17, 0.36), p(80)); shape(128, 0, 0, hsl(148, 0.18, 0.29), p(36)); });
  cell(3, 2, 'rgb(255,150,255)', true, () => {});
  // 修剪过的绿篱：更密更碎
  cell(0, 3, hsl(98, 0.32, 0.08), true, () => fill(2400, 15, 0.62, 0.06, 0.29, 98, 0.34));
  const c = gc.getImageData(0, 0, S, S).data, a = ga.getImageData(0, 0, S, S).data, out = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) { const s = (S - 1 - y) * S * 4, d = y * S * 4; for (let x = 0; x < S * 4; x += 4) { out[d + x] = c[s + x]; out[d + x + 1] = c[s + x + 1]; out[d + x + 2] = c[s + x + 2]; out[d + x + 3] = a[s + x + 3]; } }
  const t = new T.DataTexture(out, S, S, T.RGBAFormat);
  Object.assign(t, { encoding: T.sRGBEncoding, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: 4, needsUpdate: true });
  return t;
}
const SOLID_UV = [0.875, 0.375];

// 植物的网格：四边形为主。card = 1 是单张叶片贴图，0 是里面不透明的芯
class Leafy {
  constructor(seed) { this.P = []; this.N = []; this.U = []; this.A = []; this.K = []; this.I = []; this.R = mulberry32(seed); }
  r(a, b) { return a + (b - a) * this.R(); }
  poly(P, N, uv, ao, card) {
    const b = this.P.length / 3;
    P.forEach((p, i) => { this.P.push(...p); this.N.push(...N[i]); this.U.push(...uv[i]); this.A.push(typeof ao === 'function' ? ao(p) : ao); this.K.push(card); });
    this.I.push(b, b + 1, b + 2); if (P.length > 3) this.I.push(b, b + 2, b + 3);
  }
  uv(i, j) { const e = 0.012; return [[i / 4 + e, 1 - (j + 1) / 4 + e], [(i + 1) / 4 - e, 1 - (j + 1) / 4 + e], [(i + 1) / 4 - e, 1 - j / 4 - e], [i / 4 + e, 1 - j / 4 - e]]; }
  // 一张叶片贴图：中心 c、朝向 n、边长 q，法线统一朝团心外面
  card(c, n, q, cell, o, ao) {
    const l = Math.hypot(...n) || 1; n = n.map(v => v / l);
    const up = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nm = v => { const k = Math.hypot(...v) || 1; return v.map(x => x / k); };
    const t0 = nm(cr(up, n)), b0 = cr(n, t0), w = this.R() * 6.283, cs = Math.cos(w) * q / 2, sn = Math.sin(w) * q / 2;
    const P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => c.map((v, i) => v + t0[i] * (x * cs - y * sn) + b0[i] * (x * sn + y * cs)));
    this.poly(P, P.map(p => nm(p.map((v, i) => v - o[i]))), this.uv(...cell), ao, 1);
  }
  // 竖着插的一片（草、花）：从 (x, z) 往 a 方向歪 lean
  blade(x, z, a, w, h, lean, cell, ao0, ao1) {
    const c = Math.cos(a), s = Math.sin(a), dx = Math.sin(a) * lean, dz = -Math.cos(a) * lean, k = Math.hypot(1, lean) || 1, P = [[x - c * w / 2, 0, z - s * w / 2], [x + c * w / 2, 0, z + s * w / 2], [x + c * w / 2 + dx * h, h / k, z + s * w / 2 + dz * h], [x - c * w / 2 + dx * h, h / k, z - s * w / 2 + dz * h]];
    const N = P.map(p => { const v = [p[0] * 0.8, 0.75, p[2] * 0.8], l = Math.hypot(...v); return v.map(q => q / l); });
    const b = this.P.length / 3; this.poly(P, N, this.uv(...cell), 1, 1); this.A[b] = this.A[b + 1] = ao0; this.A[b + 2] = this.A[b + 3] = ao1;
  }
  // 里面不透明的芯：表面起伏的球
  core(c, q, det, cell, ao, rough = 0.08) {
    const g = new T.IcosahedronGeometry(1, det), p = g.attributes.position, [u0, v0] = this.uv(...cell)[0], seed = this.R() * 9, hf = v => { const x = Math.sin(v[0] * 5.1 + v[1] * 7.3 + v[2] * 3.7 + seed) * 43.7; return x - Math.floor(x); };
    for (let i = 0; i < p.count; i += 3) {
      const D = [0, 1, 2].map(k => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)].map(v => Math.round(v * 1e4) / 1e4)), P = D.map(d => { const f = 1 + rough * (hf(d) - 0.5) * 2; return [c[0] + d[0] * q[0] * f, Math.max(0, c[1] + d[1] * q[1] * f), c[2] + d[2] * q[2] * f]; });
      const o = [this.R() * 0.08, this.R() * 0.08], e = 0.14;
      this.poly(P, D, [[u0 + o[0], v0 + o[1]], [u0 + o[0] + e, v0 + o[1]], [u0 + o[0] + e / 2, v0 + o[1] + e]], ao, 0);
    }
  }
}
// 每种植物三级：近、中、远（站在 1 米高的尺度上，摆的时候再缩放）
function plantGeos() {
  const bush = (seed, q, det, cards, size, cells, solidCell, coreK) => {
    const B = new Leafy(seed), c = [0, q[1] * 0.98, 0], top = q[1] * 2, ao = p => 0.34 + 0.66 * Math.min(1, 0.12 + 0.62 * p[1] / top + 0.34 * Math.hypot(p[0] / q[0], p[2] / q[2]));
    B.core(c, q.map(v => v * coreK), det, solidCell, p => ao(p) * (coreK > 0.85 ? 1 : 0.7));
    for (let i = 0; i < cards; i++) {
      // 均匀撒在球面上，底下少一点
      const y = 1 - 1.75 * (i + 0.5) / cards, w = i * 2.39996 + B.r(-0.3, 0.3), k = Math.sqrt(Math.max(0, 1 - y * y)), d = [Math.cos(w) * k, y, Math.sin(w) * k], f = B.r(0.78, 0.98);
      B.card([c[0] + d[0] * q[0] * f, Math.max(size * 0.32, c[1] + d[1] * q[1] * f), c[2] + d[2] * q[2] * f], d.map(v => v + B.r(-0.55, 0.55)), size * B.r(0.8, 1.2), cells[Math.floor(B.R() * cells.length)], c, ao);
    }
    return B;
  };
  const fan = (seed, n, rings) => { const B = new Leafy(seed); for (const [m, rad, w, h, lean, cell, a0] of rings) for (let i = 0; i < Math.max(1, Math.round(m * n)); i++) { const a = (i / Math.max(1, Math.round(m * n))) * 6.283 + B.r(-0.3, 0.3), x = Math.sin(a) * rad, z = -Math.cos(a) * rad; B.blade(x, z, a, w * B.r(0.85, 1.15), h * B.r(0.85, 1.12), lean * B.r(0.7, 1.3), cell, a0, 1); } return B; };
  const agave = (seed, n) => {
    const B = new Leafy(seed);
    for (let i = 0; i < n; i++) {
      const f = i / n, a = i * 2.39996, el = 0.25 + 1.15 * f + B.r(-0.08, 0.08), L = 0.66 - 0.16 * f, w = 0.13, dir = [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)], sd = [-Math.sin(a), 0, Math.cos(a)], up = [-Math.cos(a) * Math.sin(el), Math.cos(el), -Math.sin(a) * Math.sin(el)];
      const at = (l, s, u) => [0, 1, 2].map(k => dir[k] * l + sd[k] * s + up[k] * u + (k === 1 ? 0.05 : 0)), uv = B.uv(2, 2), mid = [(uv[0][0] + uv[1][0]) / 2, uv[0][1]], tip = [mid[0], uv[2][1]];
      // 叶片中间折一道，往上翘着合拢
      for (const g of [-1, 1]) { const P = g < 0 ? [at(0.03, -w, 0.05), at(0.03, 0, 0), at(L, 0, 0.03), at(L, -w, 0.08)] : [at(0.03, 0, 0), at(0.03, w, 0.05), at(L, w, 0.08), at(L, 0, 0.03)]; const U = g < 0 ? [uv[0], mid, tip, uv[3]] : [mid, uv[1], uv[2], tip], N = [0, 1, 2].map(k => up[k] - sd[k] * g * 0.35); B.poly(P, P.map(() => N), U, p => 0.4 + 0.6 * Math.min(1, Math.hypot(p[0], p[2]) / 0.35 + p[1] * 0.6), 2); }
    }
    return B;
  };
  // 绿篱：一节 2 米，修剪成顶上略窄的方块，棱上露出些叶子
  const hedge = (seed, nx, ny, cards) => {
    const B = new Leafy(seed), H = 0.95, hz = y => 0.26 - 0.035 * (y / H), hf = (x, y, z) => { const v = Math.sin(x * 12.7 + y * 31.1 + z * 53.3) * 91.7; return (v - Math.floor(v) - 0.5) * (nx > 3 ? 0.06 : 0.02); }, uv = B.uv(0, 3);
    const jit = p => { const e = Math.abs(p[0]) > 0.999 ? 0 : 1; return [p[0] + e * hf(...p), p[1] <= 0 ? 0 : p[1] + hf(p[1], p[0], p[2]), p[2] + hf(p[2], p[1], p[0]) * (p[1] > 0 ? 1 : 0.4)]; };
    const nm = p => { const y = p[1] / H, v = [Math.abs(p[0]) > 0.999 ? 0 : 0, y > 0.96 ? 1 : 0.12, Math.sign(p[2]) * (y > 0.96 ? (Math.abs(p[2]) > 0.18 ? 0.7 : 0.05) : 1)], l = Math.hypot(...v); return v.map(q => q / l); };
    const ao = p => 0.36 + 0.64 * Math.min(1, 0.1 + p[1] / H);
    const face = (a, b, c, d, flip) => { const P = [a, b, c, d], U = uv.slice(); if (flip) U.reverse(); B.poly(P.map(jit), P.map(nm), U, ao, 0); };
    for (let i = 0; i < nx; i++) {
      const x0 = -1 + 2 * i / nx, x1 = -1 + 2 * (i + 1) / nx;
      for (let j = 0; j < ny; j++) { const y0 = H * j / ny, y1 = H * (j + 1) / ny; face([x0, y0, hz(y0)], [x1, y0, hz(y0)], [x1, y1, hz(y1)], [x0, y1, hz(y1)], (i + j) & 1); face([x1, y0, -hz(y0)], [x0, y0, -hz(y0)], [x0, y1, -hz(y1)], [x1, y1, -hz(y1)], (i + j) & 1); }
      const t = hz(H); face([x0, H, t], [x1, H, t], [x1, H, -t], [x0, H, -t], i & 1);
    }
    for (const g of [-1, 1]) { const U = uv, P = g > 0 ? [[1, 0, hz(0)], [1, 0, -hz(0)], [1, H, -hz(H)], [1, H, hz(H)]] : [[-1, 0, -hz(0)], [-1, 0, hz(0)], [-1, H, hz(H)], [-1, H, -hz(H)]]; B.poly(P, P.map(() => [g, 0, 0]), U, ao, 0); }
    for (let i = 0; i < cards; i++) { const g = i & 1 ? 1 : -1, x = -0.94 + 1.88 * (i + B.R()) / cards, up = B.R() < 0.72, y = up ? H - 0.03 : B.r(0.2, 0.8); B.card([x, y, g * (up ? B.r(0.05, 0.2) : hz(y) - 0.02)], [B.r(-0.5, 0.5), up ? 0.9 : 0.2, g * (up ? 0.5 : 1)], B.r(0.2, 0.3), [0, 0], [x, 0.4, 0], ao); }
    return B;
  };
  // 远处的灌木：两片竖着交叉、一片平放的叶簇
  const cross = (seed, w, h, cell) => {
    const B = new Leafy(seed), uv = B.uv(...cell), q = w / 2, nm = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
    for (const [c, s] of [[1, 0], [0, 1]]) { const P = [[-c * q, -h * 0.08, -s * q], [c * q, -h * 0.08, s * q], [c * q, h, s * q], [-c * q, h, -s * q]]; B.poly(P, P.map(p => nm([p[0], (p[1] - h * 0.4) * 1.2, p[2]])), uv, p => 0.5 + 0.5 * p[1] / h, 0); }
    const P = [[-q, h * 0.6, q], [q, h * 0.6, q], [q, h * 0.6, -q], [-q, h * 0.6, -q]]; B.poly(P, P.map(p => nm([p[0], 0.8, p[2]])), uv, 0.95, 0);
    return B;
  };
  const S = [0, 0], SD = [1, 0], L = [2, 0], LD = [3, 0], F = [0, 1], FD = [1, 1];
  return {
    box: [bush(1, [0.5, 0.45, 0.5], 1, 30, 0.34, [S], SD, 0.93), bush(1, [0.5, 0.45, 0.5], 0, 9, 0.5, [S], SD, 0.95), cross(1, 1.2, 1.02, S)],
    leafy: [bush(2, [0.52, 0.5, 0.52], 1, 44, 0.44, [L], LD, 0.7), bush(2, [0.52, 0.5, 0.52], 0, 13, 0.66, [L], LD, 0.78), cross(2, 1.4, 1.2, L)],
    bloom: [bush(3, [0.52, 0.5, 0.52], 1, 44, 0.44, [L, F, F], LD, 0.7), bush(3, [0.52, 0.5, 0.52], 0, 13, 0.66, [L, F, F], FD, 0.78), cross(3, 1.4, 1.2, F)],
    lav: [fan(4, 1, [[4, 0.05, 0.62, 0.72, 0.1, [2, 1], 0.45], [6, 0.13, 0.56, 0.6, 0.42, [2, 1], 0.4]]), fan(4, 1, [[2, 0.02, 0.7, 0.72, 0.05, [2, 1], 0.5], [2, 0.14, 0.6, 0.6, 0.4, [2, 1], 0.5]]), fan(4, 1, [[2, 0.02, 0.75, 0.66, 0.05, [2, 1], 0.6]])],
    daisy: [fan(5, 1, [[4, 0.05, 0.56, 0.44, 0.12, [3, 1], 0.4], [6, 0.14, 0.5, 0.36, 0.6, [3, 1], 0.4]]), fan(5, 1, [[2, 0.02, 0.62, 0.44, 0.05, [3, 1], 0.5], [3, 0.13, 0.55, 0.36, 0.55, [3, 1], 0.5]]), fan(5, 1, [[2, 0.02, 0.66, 0.4, 0.05, [3, 1], 0.6]])],
    tuft: [fan(6, 1, [[5, 0.03, 0.95, 1.0, 0.08, [0, 2], 0.35], [7, 0.1, 0.9, 0.86, 0.5, [0, 2], 0.35], [2, 0.03, 1.0, 1.25, 0.12, [1, 2], 0.5]]), fan(6, 1, [[3, 0.02, 1.0, 1.0, 0.1, [1, 2], 0.45], [3, 0.1, 0.95, 0.84, 0.5, [0, 2], 0.4]]), fan(6, 1, [[2, 0.02, 1.05, 0.95, 0.05, [0, 2], 0.5]])],
    agave: [agave(7, 20), agave(7, 9), agave(7, 5)],
    hedge: [hedge(8, 6, 3, 26), hedge(8, 3, 1, 8), hedge(8, 1, 1, 0)],
  };
}

// ---------- 院子：绘制 ----------
// 近处按件实例化，用完整的模型；再远每块宅地合并成一张网格（中景，影子也由它投），更远的几块地合成一张（远景）
const lin1 = v => Math.pow(v / 255, 2.2);
const up3 = c => [lin1(c >> 16), lin1((c >> 8) & 255), lin1(c & 255)];
// 小件上每种材质的颜色（线性），和 materials.js 里 KIT_MAIN 的编号一致；28 是栅栏远看的样子：木条和背后草地混在一起
function yardColor(id, it) {
  switch (id) {
    case 0: return up3(it.A[0]);
    case 26: case 27: { const c = up3(it.A[0]), g = c[0] * 0.35 + c[1] * 0.5 + c[2] * 0.15; return c.map(v => v * 0.82 + g * 0.16); }      // 和近处的木纹平均下来一样
    case 2: return up3(it.A[3]);
    case 7: return up3(it.B[0]);
    case 8: return up3(it.B[1]);
    case 19: return up3(it.B[2]);
    case 5: return [0.34, 0.325, 0.295];
    case 14: return [0.36, 0.115, 0.055];
    case 18: return [0.27, 0.285, 0.3];
    case 21: return [0.04, 0.026, 0.016];
    case 28: return up3(it.A[3]).map((v, i) => v * 0.55 + [0.05, 0.065, 0.02][i]);
    default: return [0.018, 0.018, 0.02];
  }
}
const FAR_GONE = new Set(['mailbox', 'pot', 'post', 'ring', 'lav', 'daisy']);      // 远景里不画的小东西
function buildYards(scene, L) {
  const tex = plantTex(), PG = plantGeos(), SG = {}, sq = v => Math.round(Math.sqrt(Math.min(1, v)) * 255);
  for (const k in yard) SG[k] = yard[k].lod.map(unpackKit);
  const nearP = plantMat(tex), nearS = houseMat(), midM = yardMeshMat(tex, false), farM = yardMeshMat(tex, true), depth = yardDepthMat(tex);
  const m4 = new T.Matrix4(), q4 = new T.Quaternion(), p3 = new T.Vector3(), s3 = new T.Vector3(), UPV = new T.Vector3(0, 1, 0);

  // 近处：每种一张实例网格
  const fields = new Map();
  for (const Y of L.gardens) {
    Y.items = [];
    for (const set of ['solid', 'plant']) for (const it of Y[set]) {
      if (!fields.has(it.k)) fields.set(it.k, { k: it.k, plant: set === 'plant', all: 0, n: 0, dirty: false });
      it.f = fields.get(it.k); it.id = it.f.all++;
      it.cx = Math.round(it.x * 10); it.cz = Math.round(it.z * 10);
      p3.set(it.x, it.y, it.z); q4.setFromAxisAngle(UPV, it.ry);
      s3.set(it.s * (set === 'plant' ? it.sx : 1), it.s * (it.h || 1), it.s);
      it.m = new Float32Array(m4.compose(p3, q4, s3).elements);
      it.t3 = set === 'plant' ? up3(it.t).map(sq) : null;
      Y.items.push(it);
    }
  }
  for (const f of fields.values()) {
    const cap = Math.min(f.all, 256), g = new T.BufferGeometry();
    f.items = []; f.ids = new Int32Array(cap).fill(-1); f.cap = cap;
    if (f.plant) {
      const B = PG[f.k][0], n = B.P.length / 3, aT = new Uint8Array(n * 4).fill(255), aL = new Uint8Array(n * 4);
      for (let i = 0; i < n; i++) { aT[4 * i + 3] = Math.round(B.A[i] * 255); aL[4 * i + 2] = B.K[i] === 1 ? 1 : 0; }
      g.setAttribute('position', new T.Float32BufferAttribute(B.P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(B.N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(B.U, 2));
      g.setAttribute('aT', new T.BufferAttribute(aT, 4, true)); g.setAttribute('aL', new T.BufferAttribute(aL, 4)); g.setIndex(B.I);
      f.at = { iT: new T.InstancedBufferAttribute(new Uint8Array(cap * 4), 4, true) };
    } else {
      const g0 = SG[f.k][0];
      for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]);
      g.setIndex(g0.index); f.at = {};
      for (const k of ['iA', 'iB', 'iC']) f.at[k] = new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    }
    for (const k in f.at) { f.at[k].setUsage(T.DynamicDrawUsage); g.setAttribute(k, f.at[k]); }
    const m = f.mesh = new T.InstancedMesh(g, f.plant ? nearP : nearS, cap);
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    m.frustumCulled = false; m.receiveShadow = true; m.matrixAutoUpdate = false; m.count = 0; m.visible = false; m.name = 'yard';
    scene.add(m);
  }

  // 中景、远景：把许多件合成一张网格，每个顶点带着自己那件的中心
  const merge = (Ys, l) => {
    const parts = [];
    let nv = 0, ni = 0;
    for (const Y of Ys) for (const it of Y.items) {
      if (l === 2 && FAR_GONE.has(it.k)) continue;
      if (it.f.plant) { const B = PG[it.k][l]; parts.push([it, B]); nv += B.P.length / 3; ni += B.I.length; } else { const g = SG[it.k][l]; parts.push([it, g]); nv += g.attributes.position.count; ni += g.index.count; }
    }
    if (!nv) return null;
    const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), uv = new Uint16Array(nv * 2), aT = new Uint8Array(nv * 4), aL = new Uint8Array(nv * 4), aC = new Int16Array(nv * 2), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let o = 0, io = 0;
    for (const [it, G] of parts) {
      const c = Math.cos(it.ry), s = Math.sin(it.ry), pl = it.f.plant, flag = it.thin ? 1 : 0, b = o;
      const P = pl ? G.P : G.attributes.position.array, N = pl ? G.N : G.attributes.normal.array, M = pl ? null : G.attributes.aM.array, A = pl ? null : G.attributes.aA.array, n = P.length / 3, ix = pl ? G.I : G.index.array;
      const lut = {};
      for (let v = 0; v < n; v++, o++) {
        let x = P[3 * v], y = P[3 * v + 1], z = P[3 * v + 2], nx, ny, nz;
        if (pl) {
          x *= it.s * it.sx; y *= it.s * it.h; z *= it.s; nx = N[3 * v] * 127; ny = N[3 * v + 1] * 127; nz = N[3 * v + 2] * 127;
          uv[2 * o] = G.U[2 * v] * 65535; uv[2 * o + 1] = G.U[2 * v + 1] * 65535;
          aT[4 * o] = it.t3[0]; aT[4 * o + 1] = it.t3[1]; aT[4 * o + 2] = it.t3[2]; aT[4 * o + 3] = G.A[v] * 255;
          aL[4 * o + 2] = G.K[v] === 1 ? 1 : 0; aL[4 * o + 3] = it.tone * 255;
        } else {
          x = (x + A[2 * v] * 0.001 * it.C[0]) * it.s; y *= it.s; z = (z + A[2 * v + 1] * 0.001 * it.C[1]) * it.s; nx = N[4 * v]; ny = N[4 * v + 1]; nz = N[4 * v + 2];
          const id = M[4 * v], q = lut[id] || (lut[id] = yardColor(id, it).map(sq));
          uv[2 * o] = SOLID_UV[0] * 65535; uv[2 * o + 1] = SOLID_UV[1] * 65535;
          aT[4 * o] = q[0]; aT[4 * o + 1] = q[1]; aT[4 * o + 2] = q[2]; aT[4 * o + 3] = M[4 * v + 1];
          aL[4 * o + 1] = 1;
        }
        aL[4 * o] = flag;
        pos[3 * o] = it.x + x * c + z * s; pos[3 * o + 1] = it.y + y; pos[3 * o + 2] = it.z - x * s + z * c;
        nor[4 * o] = nx * c + nz * s; nor[4 * o + 1] = ny; nor[4 * o + 2] = nz * c - nx * s;
        aC[2 * o] = it.cx; aC[2 * o + 1] = it.cz;
      }
      for (let i = 0; i < ix.length; i++) idx[io++] = ix[i] + b;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 4, true)); g.setAttribute('uv', new T.BufferAttribute(uv, 2, true));
    g.setAttribute('aT', new T.BufferAttribute(aT, 4, true)); g.setAttribute('aL', new T.BufferAttribute(aL, 4)); g.setAttribute('aC', new T.BufferAttribute(aC, 2)); g.setIndex(new T.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    const m = new T.Mesh(g, l === 1 ? midM : farM);
    m.castShadow = l === 1; m.receiveShadow = true; m.customDepthMaterial = depth;
    m.matrixAutoUpdate = false; m.name = 'yard';
    scene.add(m);
    return m;
  };
  const big = new Map();
  for (const Y of L.gardens) {
    Y.mid = merge([Y], 1);
    const k = Math.floor(Y.x / 200) + ',' + Math.floor(Y.z / 200);
    if (!big.has(k)) big.set(k, []);
    big.get(k).push(Y);
  }
  for (const Ys of big.values()) { const m = merge(Ys, 2); if (m) CHUNKS.push(m); }

  // 每帧（真正画之前）挑近处的
  const fr = new T.Frustum(), pv = new T.Matrix4(), sp = new T.Sphere();
  const pick = camera => {
    const c = camera.position, [r0, r1] = yardBand();
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pv);
    for (const f of fields.values()) { f.n = 0; f.dirty = false; }
    for (const Y of L.gardens) {
      const d = Math.hypot(Y.x - c.x, Y.z - c.z) - Y.r;
      if (Y.mid) Y.mid.visible = d < r1;
      if (d > r0 || !r0) continue;
      for (const it of Y.items) {
        const dx = it.cx * 0.1 - c.x, dz = it.cz * 0.1 - c.z;
        if (dx * dx + dz * dz >= r0 * r0) continue;
        sp.center.set(it.x, it.y + 0.5, it.z); sp.radius = it.r + 0.3;
        const f = it.f;
        if (f.n >= f.cap || !fr.intersectsSphere(sp)) continue;
        if (f.ids[f.n] !== it.id) { f.ids[f.n] = it.id; f.dirty = true; }
        f.items[f.n++] = it;
      }
    }
    for (const f of fields.values()) {
      const m = f.mesh;
      if (f.dirty) {
        const M = m.instanceMatrix.array;
        for (let i = 0; i < f.n; i++) {
          const it = f.items[i];
          M.set(it.m, i * 16);
          if (f.plant) { const a = f.at.iT.array; a[4 * i] = it.t3[0]; a[4 * i + 1] = it.t3[1]; a[4 * i + 2] = it.t3[2]; a[4 * i + 3] = it.tone * 255; } else { f.at.iA.array.set(it.A, i * 4); f.at.iB.array.set(it.B, i * 4); f.at.iC.array.set(it.C, i * 4); }
        }
        m.instanceMatrix.needsUpdate = true;
        for (const k in f.at) f.at[k].needsUpdate = true;
      }
      if (f.n < f.cap) f.ids[f.n] = -1;
      m.count = f.n; m.visible = f.n > 0;
    }
  };
  const prev = scene.onBeforeRender;
  scene.onBeforeRender = function (r, s, camera, t) { prev.call(this, r, s, camera, t); if (camera.isPerspectiveCamera) pick(camera); };
}
