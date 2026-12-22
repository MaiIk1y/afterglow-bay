// 房屋模型：解包 js/models/house-*.js，给每块地挑一栋合适的房子（宽深、朝向、颜色、左右镜像），
// 按距离换三级细节，看不见的不画。模型由 tools/blender/houses 生成，坐标约定见那里的 kit.py。
import { mulberry32, clamp } from './util.js';
import { airDensity } from './air.js';
import { U, houseMat, houseDepthMat } from './materials.js';
import bungalow from './models/house-bungalow.js';
import spanish from './models/house-spanish.js';
import ranch from './models/house-ranch.js';
import family from './models/house-family.js';
import medit from './models/house-medit.js';
import victorian from './models/house-victorian.js';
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
const FIN = { lap: 0, stucco: 1, shingle: 2, batten: 3, brick: 4, stone: 5, scale: 6 }, ROOF = { shingle: 0, tile: 1, metal: 2 };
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
  const lots = new Map();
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
  }
  clearTrees(L);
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
  const items = [], last = new Map();
  for (const b of L.bld.house) {
    const h = b.hs, R = h.R, M = h.M, looks = LOOKS[NAMES[h.v]];
    let k = Math.floor(R() * looks.length);
    if (last.get(b.lot.key) === h.v * 10 + k) k = (k + 1) % looks.length;     // 相邻两栋不用同一套颜色
    last.set(b.lot.key, h.v * 10 + k);
    const o = looks[k], c = o.c;
    const opt = (R() < 0.3 ? 1 : 0) + (R() < 0.6 ? 2 : 0);       // 太阳能板、窗板
    items.push({
      v: h.v, mir: h.mir, x: h.x, y: 0.15, z: h.z, ry: h.ry, r: Math.hypot(h.FW, h.FD) / 2 + 1.5,
      A: [c[0], c[1], c[2], c[3]], B: [c[4], c[5], c[6], c[7]],
      C: [h.sx - 1, h.sz - 1, h.seed, pack3(FIN[o.fin[0]], FIN[o.fin[1]], ROOF[M.roof], FIN[o.fin[2]] - 4) + 4096 * opt],
    });
  }
  kitField(scene, HOUSES, items, [30, 120], hi);
}
