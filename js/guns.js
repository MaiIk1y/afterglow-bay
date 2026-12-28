// 武器的立体模型和画法：侧面轮廓挤出倒角、车削的枪管和瞄准镜，每种武器一个实例化网格；
// 还有枪口火光、曳光、弹壳、弹孔。全部是自己画的原创外形，没有照搬任何真实型号。
// 模型坐标：原点在右手握住的地方，+z 是枪口方向，+y 向上，+x 是左边，单位是米。
import { patched, U, roomLit } from './materials.js';
import { rand } from './util.js';
const T = window.THREE;
const lin = hex => new T.Color(hex).convertSRGBToLinear();
const { sin, cos, PI, hypot } = Math;

// ---------- 材质：[颜色, 粗糙度, 金属度, 种类]。种类：0 金属和塑料 1 木头（纹路顺着 z） 2 防滑颗粒 3 镜片 5 木头（纹路顺着 y） ----------
const STEEL = [0x8b9096, 0.34, 0.95, 0], BLUED = [0x24272c, 0.32, 0.9, 0], DARK = [0x17191c, 0.5, 0.6, 0], HOLE = [0x040405, 0.9, 0, 0];
const POLY = [0x23272c, 0.62, 0, 0], RUBBER = [0x141618, 0.85, 0, 2], WOOD = [0x6b3a1e, 0.45, 0, 1], BRASS = [0xb98a3a, 0.3, 0.95, 0];
const LENS = [0x101830, 0.06, 0.9, 3], WHITE = [0xe8e6de, 0.6, 0, 0], RED = [0xa3231c, 0.5, 0, 0];

// 折角处分开、曲面处平滑的法线
function crease(g, ang = 0.62) {
  const p = g.attributes.position, n = p.count, F = new Float32Array(n), N = new Float32Array(n * 3), key = new Map(), k = Math.cos(ang);
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), id = i => `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`;
  const ids = new Array(n);
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); b.cross(c);
    const l = b.length(); F[i] = l; if (l > 0) b.divideScalar(l);
    for (let q = 0; q < 3; q++) { const s = (ids[i + q] = id(i + q)); let L = key.get(s); if (!L) key.set(s, (L = [])); L.push(b.x, b.y, b.z, l); N[(i + q) * 3] = b.x; N[(i + q) * 3 + 1] = b.y; N[(i + q) * 3 + 2] = b.z; }
  }
  const O = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const L = key.get(ids[i]), x = N[i * 3], y = N[i * 3 + 1], z = N[i * 3 + 2]; let sx = 0, sy = 0, sz = 0;
    for (let q = 0; q < L.length; q += 4) if (L[q] * x + L[q + 1] * y + L[q + 2] * z > k) { sx += L[q] * L[q + 3]; sy += L[q + 1] * L[q + 3]; sz += L[q + 2] * L[q + 3]; }
    const l = hypot(sx, sy, sz) || 1; O[i * 3] = sx / l; O[i * 3 + 1] = sy / l; O[i * 3 + 2] = sz / l;
  }
  g.setAttribute('normal', new T.BufferAttribute(O, 3));
  return g;
}
// 把多边形的角倒圆
function rnd(pts, r, n = 3) {
  const o = [], m = pts.length;
  for (let i = 0; i < m; i++) {
    const a = pts[(i + m - 1) % m], b = pts[i], c = pts[(i + 1) % m], ra = b[2] ?? r;
    const u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]], lu = hypot(...u), lv = hypot(...v), k = Math.min(ra, lu * 0.48, lv * 0.48);
    if (k < 1e-5) { o.push([b[0], b[1]]); continue; }
    const p = [b[0] + u[0] / lu * k, b[1] + u[1] / lu * k], q = [b[0] + v[0] / lv * k, b[1] + v[1] / lv * k];
    for (let s = 0; s <= n; s++) { const t = s / n, w = 1 - t; o.push([w * w * p[0] + 2 * w * t * b[0] + t * t * q[0], w * w * p[1] + 2 * w * t * b[1] + t * t * q[1]]); }
  }
  return o;
}
const ring = (cx, cy, r, n = 14, a0 = 0) => Array.from({ length: n }, (_, i) => [cx + r * cos(a0 + i / n * 2 * PI), cy + r * sin(a0 + i / n * 2 * PI)]);
const area = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);

class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; }
  add(g, mat, m4, edge) {
    if (g.index) g = g.toNonIndexed();
    if (m4) g.applyMatrix4(m4);
    crease(g);
    const p = g.attributes.position, n = g.attributes.normal, c = lin(mat[0]);
    for (let i = 0; i < p.count; i += 3) {
      // 倒角面：金属和漆面的棱角磨得亮一点
      const k = edge && edge(n.getX(i), n.getY(i), n.getZ(i)) ? (mat[2] > 0.5 ? 1.75 : 1.35) : 1;
      for (let q = i; q < i + 3; q++) {
        this.p.push(p.getX(q), p.getY(q), p.getZ(q)); this.n.push(n.getX(q), n.getY(q), n.getZ(q));
        this.c.push(Math.min(1, c.r * k), Math.min(1, c.g * k), Math.min(1, c.b * k)); this.m.push(mat[1] - (k > 1 ? 0.06 : 0), mat[2], mat[3]);
      }
    }
    return this;
  }
  // 侧面轮廓 [z, y]，左右厚 w，中心在 x；b 是倒角
  side(pts, w, mat, { b = 0.003, x = 0, holes = [], seg = 1 } = {}) {
    if (area(pts) < 0) pts = pts.slice().reverse();
    const s = new T.Shape(pts.map(p => new T.Vector2(p[0], p[1])));
    for (const h of holes) s.holes.push(new T.Path((area(h) > 0 ? h.slice().reverse() : h).map(p => new T.Vector2(p[0], p[1]))));
    b = Math.min(b, w * 0.45);
    const g = new T.ExtrudeGeometry(s, { depth: Math.max(1e-4, w - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: seg, curveSegments: 4 });
    g.translate(0, 0, -(w - 2 * b) / 2);
    return this.add(g, mat, new T.Matrix4().set(0, 0, -1, x, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1), (nx, ny, nz) => Math.abs(nx) > 0.3 && Math.abs(nx) < 0.93);
  }
  box(z0, z1, y0, y1, w, mat, o) { return this.side([[z0, y0], [z1, y0], [z1, y1], [z0, y1]], w, mat, Object.assign({ b: 0.0015 }, o)); }
  // 横截面 [x, y]，沿 z 从 z0 拉到 z1
  bar(pts, z0, z1, mat, { b = 0.002, holes = [], seg = 1 } = {}) {
    if (area(pts) < 0) pts = pts.slice().reverse();
    const s = new T.Shape(pts.map(p => new T.Vector2(p[0], p[1])));
    for (const h of holes) s.holes.push(new T.Path((area(h) > 0 ? h.slice().reverse() : h).map(p => new T.Vector2(p[0], p[1]))));
    b = Math.min(b, (z1 - z0) * 0.45);
    const g = new T.ExtrudeGeometry(s, { depth: z1 - z0 - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: seg, curveSegments: 4 });
    g.translate(0, 0, z0 + b);
    return this.add(g, mat, null, (nx, ny, nz) => Math.abs(nz) > 0.3 && Math.abs(nz) < 0.93);
  }
  // 沿 z 的圆柱、车削件
  cyl(r, z0, z1, y, mat, { x = 0, r2 = r, seg = 16 } = {}) {
    return this.add(new T.CylinderGeometry(r2, r, z1 - z0, seg).rotateX(PI / 2).translate(x, y, (z0 + z1) / 2), mat);
  }
  turn(prof, y, mat, { x = 0, seg = 18, up = false } = {}) {
    const g = new T.LatheGeometry(prof.map(([r, h]) => new T.Vector2(Math.max(r, 1e-5), h)), seg);
    if (!up) g.rotateX(PI / 2);
    return this.add(g.translate(x, up ? 0 : y, up ? y : 0), mat);
  }
  // 任意方向的小圆柱：从 a 到 b
  rod(a, b, r, mat, seg = 8) {
    const d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length();
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
    return this.add(new T.CylinderGeometry(r, r, l, seg), mat, new T.Matrix4().compose(new T.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, new T.Vector3(1, 1, 1)));
  }
  // 导轨：一条底座加一排齿
  rail(z0, z1, y, w = 0.020, mat = DARK) {
    this.box(z0, z1, y, y + 0.0028, w, mat, { b: 0.0008 });
    for (let z = z0 + 0.003; z < z1 - 0.004; z += 0.0102) this.box(z, z + 0.0055, y + 0.0024, y + 0.0062, w, mat, { b: 0.001 });
    return this;
  }
  guard(z0, z1, y0, y1, mat = POLY, w = 0.011) {
    const o = rnd([[z0 - 0.006, y1], [z1 + 0.005, y1], [z1 + 0.004, y0 + 0.008, 0.012], [z1 - 0.008, y0 - 0.004, 0.012], [z0 + 0.004, y0 - 0.003, 0.010]], 0.002, 4);
    const i = rnd([[z0, y1 - 0.003], [z1, y1 - 0.003], [z1 - 0.001, y0 + 0.009, 0.010], [z1 - 0.010, y0 + 0.001, 0.010], [z0 + 0.004, y0 + 0.002, 0.008]], 0.002, 4);
    this.side(o, w, mat, { b: 0.0022, holes: [i] });
    const m = z0 + (z1 - z0) * 0.42, h = y1 - y0;
    return this.side(rnd([[m - 0.003, y1 - 0.001], [m + 0.006, y1 - 0.001], [m + 0.003, y1 - h * 0.45], [m + 0.007, y0 + h * 0.18], [m + 0.002, y0 + h * 0.16], [m - 0.003, y1 - h * 0.45]], 0.002, 2), 0.0065, BLUED, { b: 0.0012 });
  }
  geo(dz = 0, dy = 0) {
    const g = new T.BufferGeometry();
    for (let i = 0; i < this.p.length; i += 3) { this.p[i + 1] += dy; this.p[i + 2] += dz; }
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aM', new T.Float32BufferAttribute(this.m, 3));
    g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }
}

// ---------- 各种武器 ----------
// 斜握把：上沿 y1，下沿 y0，前后倾 lean
function grip(k, z0, z1, y0, y1, lean, w, mat = POLY, pad = RUBBER) {
  const f = y => (y1 - y) / (y1 - y0) * lean;
  k.side(rnd([[z0, y1], [z1, y1], [z1 - f(y1 - (y1 - y0) * 0.35) - 0.003, y1 - (y1 - y0) * 0.35, 0.02], [z1 - lean + 0.002, y0], [z0 - lean - 0.004, y0], [z0 - f(y1 - (y1 - y0) * 0.4) - 0.004, y1 - (y1 - y0) * 0.4, 0.03]], 0.005, 3), w, mat, { b: w * 0.24, seg: 2 });
  if (pad) k.side(rnd([[z0 + 0.007, y1 - 0.016], [z1 - 0.007, y1 - 0.016], [z1 - lean - 0.004, y0 + 0.010], [z0 - lean + 0.005, y0 + 0.010]], 0.006, 3), w + 0.0022, pad, { b: 0.0025 });
}
// 手机壳的颜色
export const CASES = [['黑色', 0x15171a], ['珊瑚橙', 0xff6a4d], ['海湾蓝', 0x1f7a8c], ['柠檬黄', 0xf2c230], ['薄荷绿', 0x6fc3a4], ['樱花粉', 0xe89ab0]];
// 手机不是武器，只是借用「手里拿着东西」这一套
export const PHONE = { id: 'phone', kind: 'phone', hold: { cls: 'phone', tilt: 0 } };
const PHONE_X = -0.012, PHONE_Y = 0.026;      // 手机在手心里的位置
const MODEL = {
  // 手枪「海鸥」：不锈钢套筒、深色枪身
  pistol() {
    const k = new Kit();
    grip(k, -0.040, 0.020, -0.074, 0.036, 0.026, 0.030);
    k.side(rnd([[-0.068, -0.082], [-0.008, -0.079], [-0.007, -0.072], [-0.066, -0.073]], 0.002), 0.029, DARK, { b: 0.002 });
    k.side(rnd([[-0.047, 0.032], [0.110, 0.032], [0.114, 0.036], [0.114, 0.047], [-0.052, 0.047], [-0.056, 0.042]], 0.002), 0.0265, POLY, { b: 0.003 });
    k.guard(0.022, 0.066, 0.004, 0.036);
    k.side(rnd([[-0.054, 0.0465], [0.130, 0.0465], [0.130, 0.072], [0.125, 0.0795], [-0.048, 0.0795], [-0.054, 0.072]], 0.0015), 0.0255, STEEL, { b: 0.0042, seg: 2 });
    for (let i = 0; i < 7; i++) k.box(-0.046 + i * 0.0045, -0.0442 + i * 0.0045, 0.050, 0.0745, 0.0262, DARK, { b: 0.0004 });
    for (let i = 0; i < 4; i++) k.box(0.098 + i * 0.0045, 0.0998 + i * 0.0045, 0.050, 0.0745, 0.0262, DARK, { b: 0.0004 });
    k.box(0.012, 0.047, 0.0605, 0.0801, 0.006, BLUED, { x: -0.0105, b: 0.001 });
    k.cyl(0.0072, 0.129, 0.134, 0.0635, STEEL); k.cyl(0.0048, 0.1335, 0.1346, 0.0635, HOLE, { seg: 12 });
    for (let i = 0; i < 3; i++) k.box(0.074 + i * 0.012, 0.080 + i * 0.012, 0.0285, 0.0325, 0.020, POLY, { b: 0.0006 });
    k.box(-0.050, -0.043, 0.079, 0.0855, 0.0062, DARK, { x: 0.0062 }); k.box(-0.050, -0.043, 0.079, 0.0855, 0.0062, DARK, { x: -0.0062 });
    k.box(0.118, 0.1235, 0.079, 0.0855, 0.0038, DARK); k.cyl(0.0014, 0.1172, 0.1181, 0.0832, WHITE, { seg: 8 });
    k.box(-0.012, 0.016, 0.0375, 0.0425, 0.0035, BLUED, { x: 0.0138, b: 0.0008 });
    return k.geo(0.022, 0);
  },
  // 左轮「铁锚」：烤蓝钢、胡桃木握把
  revolver() {
    const k = new Kit();
    k.side(rnd([[0.016, 0.034], [0.006, 0.006, 0.03], [-0.010, -0.040, 0.03], [-0.008, -0.062, 0.012], [-0.052, -0.070, 0.02], [-0.058, -0.045, 0.03], [-0.050, -0.005, 0.03], [-0.040, 0.030, 0.02], [-0.036, 0.052]], 0.004, 5), 0.033, WOOD, { b: 0.0105, seg: 3 });
    k.cyl(0.0042, -0.0166, 0.0166, 0, BRASS, { seg: 10 });
    k.side(rnd([[-0.044, 0.046, 0.01], [-0.020, 0.026], [0.050, 0.026], [0.058, 0.034], [0.058, 0.094], [-0.022, 0.094, 0.006], [-0.040, 0.078, 0.02]], 0.002, 4), 0.022, BLUED, { b: 0.003, seg: 2, holes: [rnd([[-0.004, 0.038], [0.042, 0.038], [0.042, 0.087], [-0.004, 0.087]], 0.002)] });
    const fl = []; for (let i = 0; i < 48; i++) { const a = i / 48 * 2 * PI, d = Math.max(0, cos(a * 6)); fl.push([sin(a) * (0.0215 - 0.0042 * d ** 1.5), 0.0625 + cos(a) * (0.0215 - 0.0042 * d ** 1.5)]); }
    k.bar(fl, 0.004, 0.041, BLUED, { b: 0.0018 }); k.cyl(0.0208, -0.003, 0.005, 0.0625, BLUED, { seg: 24 });
    k.cyl(0.0112, 0.055, 0.205, 0.078, BLUED, { seg: 20 }); k.cyl(0.0058, 0.2045, 0.2062, 0.078, HOLE, { seg: 12 });
    k.side(rnd([[0.056, 0.048], [0.168, 0.052], [0.182, 0.062], [0.182, 0.078], [0.056, 0.078]], 0.004), 0.0135, BLUED, { b: 0.004, seg: 2 });
    k.box(0.030, 0.200, 0.087, 0.0935, 0.0085, BLUED, { b: 0.001 });
    for (let i = 0; i < 12; i++) k.box(0.066 + i * 0.009, 0.0675 + i * 0.009, 0.0915, 0.0942, 0.009, DARK, { b: 0.0003 });
    k.side([[0.168, 0.093], [0.198, 0.093], [0.194, 0.104], [0.189, 0.104]], 0.0035, BLUED, { b: 0.0006 }); k.side([[0.183, 0.0985], [0.1885, 0.1035], [0.1905, 0.1035], [0.186, 0.0985]], 0.0037, RED, { b: 0.0003 });
    k.side(rnd([[-0.024, 0.080], [-0.014, 0.096], [-0.022, 0.108], [-0.040, 0.112], [-0.041, 0.107], [-0.028, 0.102], [-0.032, 0.086]], 0.003, 3), 0.008, BLUED, { b: 0.0015 });
    k.guard(0.012, 0.050, 0.000, 0.030, BLUED, 0.009);
    return k.geo(0.020, 0);
  },
  // 冲锋枪「蜂鸟」：小巧，折叠托，红点镜
  smg() {
    const k = new Kit(), TEAL = [0x24474c, 0.55, 0.05, 0];
    grip(k, -0.040, 0.016, -0.080, 0.024, 0.022, 0.031);
    k.side(rnd([[-0.066, 0.016], [0.118, 0.016], [0.150, 0.030], [0.150, 0.048], [-0.078, 0.048], [-0.078, 0.030]], 0.004), 0.034, TEAL, { b: 0.004, seg: 2 });
    k.side(rnd([[-0.080, 0.044], [0.158, 0.044], [0.158, 0.080], [0.150, 0.088], [-0.072, 0.088], [-0.080, 0.080]], 0.003), 0.040, DARK, { b: 0.006, seg: 2 });
    k.guard(0.020, 0.064, -0.012, 0.018, TEAL);
    k.side(rnd([[0.070, 0.020], [0.110, 0.020], [0.112, -0.012], [0.070, -0.012]], 0.003), 0.030, TEAL, { b: 0.003 });
    k.side(rnd([[0.074, 0.010], [0.106, 0.010], [0.109, -0.080], [0.118, -0.168], [0.086, -0.174], [0.076, -0.084]], 0.002, 2), 0.022, BLUED, { b: 0.003 });
    for (let i = 0; i < 6; i++) k.side([[0.079 + i * 0.0014, -0.035 - i * 0.021], [0.105 + i * 0.0017, -0.032 - i * 0.021], [0.105 + i * 0.0017, -0.0345 - i * 0.021], [0.079 + i * 0.0014, -0.0375 - i * 0.021]], 0.0232, DARK, { b: 0.0004 });
    const oc = ring(0, 0.066, 0.0172, 10, PI / 10); k.bar(oc, 0.156, 0.212, DARK, { b: 0.002 });
    for (let i = 0; i < 3; i++) for (const s of [1, -1]) k.box(0.164 + i * 0.015, 0.174 + i * 0.015, 0.0625, 0.0695, 0.002, HOLE, { x: s * 0.0162, b: 0.0004 });
    k.cyl(0.0098, 0.212, 0.240, 0.066, BLUED); k.cyl(0.0052, 0.2395, 0.2408, 0.066, HOLE, { seg: 12 });
    k.box(0.030, 0.062, 0.062, 0.076, 0.003, HOLE, { x: -0.0195, b: 0.0005 }); k.rod([0.018, 0.074, 0.105], [0.036, 0.074, 0.105], 0.0042, BLUED);
    k.rail(-0.066, 0.146, 0.0875);
    k.side(rnd([[0.118, 0.018], [0.150, 0.026], [0.146, -0.030], [0.138, -0.042], [0.122, -0.040], [0.118, -0.028]], 0.005, 3), 0.027, POLY, { b: 0.007, seg: 2 });
    // 红点镜
    k.box(0.020, 0.062, 0.093, 0.101, 0.026, DARK, { b: 0.002 });
    k.bar(rnd([[-0.018, 0.099], [0.018, 0.099], [0.019, 0.122, 0.008], [0.010, 0.133, 0.008], [-0.010, 0.133, 0.008], [-0.019, 0.122, 0.008]], 0.003, 3), 0.030, 0.056, DARK, { b: 0.002, holes: [rnd([[-0.0145, 0.103], [0.0145, 0.103], [0.0152, 0.120], [0.008, 0.1292], [-0.008, 0.1292], [-0.0152, 0.120]], 0.003, 3)] });
    k.bar(rnd([[-0.0148, 0.1025], [0.0148, 0.1025], [0.0154, 0.120], [0.008, 0.1295], [-0.008, 0.1295], [-0.0154, 0.120]], 0.003, 3), 0.051, 0.0522, LENS, { b: 0 });
    // 折叠托
    k.rod([0.0, 0.076, -0.078], [0, 0.076, -0.300], 0.0062, BLUED); k.rod([0, 0.030, -0.078], [0, 0.010, -0.298], 0.0055, BLUED);
    k.side(rnd([[-0.318, -0.020], [-0.300, -0.018], [-0.296, 0.088], [-0.314, 0.092]], 0.005), 0.030, RUBBER, { b: 0.005, seg: 2 });
    return k.geo(0.022, 0);
  },
  // 霰弹枪「浪涌」：泵动，木托木护木
  shotgun() {
    const k = new Kit();
    k.side(rnd([[0.062, 0.074], [0.062, 0.018], [0.030, 0.002, 0.02], [0.006, -0.026, 0.03], [-0.022, -0.052, 0.014], [-0.050, -0.046, 0.02], [-0.090, -0.036, 0.05], [-0.350, -0.072, 0.012], [-0.356, 0.054, 0.012], [-0.130, 0.062, 0.05], [-0.055, 0.040, 0.05], [0.000, 0.054, 0.03]], 0.004, 5), 0.040, WOOD, { b: 0.0125, seg: 3 });
    k.side(rnd([[-0.382, -0.072], [-0.352, -0.073], [-0.354, 0.055], [-0.378, 0.052]], 0.006, 3), 0.040, RUBBER, { b: 0.008, seg: 2 });
    k.side(rnd([[0.050, 0.018], [0.236, 0.018], [0.248, 0.026], [0.248, 0.072], [0.238, 0.082], [0.075, 0.082], [0.050, 0.070, 0.02]], 0.003, 3), 0.042, BLUED, { b: 0.006, seg: 2 });
    k.box(0.140, 0.206, 0.046, 0.070, 0.003, DARK, { x: -0.0205, b: 0.0006 }); k.cyl(0.0095, 0.144, 0.202, 0.058, STEEL, { x: -0.0125 });
    k.guard(0.066, 0.118, -0.012, 0.020, BLUED);
    k.cyl(0.0118, 0.246, 0.745, 0.064, BLUED, { seg: 20 }); k.cyl(0.0092, 0.7445, 0.7462, 0.064, HOLE);
    k.cyl(0.0128, 0.246, 0.665, 0.0345, BLUED, { seg: 20 }); k.turn([[0.0001, 0.665], [0.0145, 0.665], [0.0145, 0.684], [0.010, 0.692], [0.0001, 0.692]], 0.0345, BLUED);
    k.bar(rnd([[-0.0165, 0.036], [0.0165, 0.036], [0.0135, 0.066], [-0.0135, 0.066]], 0.008, 4), 0.640, 0.652, BLUED, { b: 0.001 });
    k.turn([[0.0001, 0.7285], [0.0022, 0.7285], [0.0022, 0.734], [0.0001, 0.734]], 0.0776, BRASS, { seg: 8 });
    const hg = rnd([[-0.0235, 0.040], [-0.0185, 0.014], [0.0185, 0.014], [0.0235, 0.040], [0.0185, 0.0585], [-0.0185, 0.0585]], 0.009, 4);
    k.bar(hg, 0.330, 0.500, WOOD, { b: 0.005, seg: 2 });
    for (let i = 0; i < 9; i++) k.bar(hg.map(([x, y]) => [x * 1.012, 0.036 + (y - 0.036) * 1.012]), 0.349 + i * 0.0155, 0.3525 + i * 0.0155, [0x2e180c, 0.7, 0, 1], { b: 0.0005 });
    // 侧面挂四发备弹
    k.box(0.082, 0.172, 0.030, 0.062, 0.004, DARK, { x: 0.0225 });
    for (let i = 0; i < 4; i++) { const z = 0.094 + i * 0.0225; k.rod([0.033, 0.018, z], [0.033, 0.062, z], 0.0096, RED, 12); k.rod([0.033, 0.006, z], [0.033, 0.019, z], 0.0102, BRASS, 12); }
    return k.geo(0.022, 0.014);
  },
  // 步枪「信天翁」：沙色护木和枪托、短瞄准镜
  rifle() {
    const k = new Kit(), TAN = [0x8d7a5c, 0.62, 0, 0], TAN2 = [0x7c6b50, 0.7, 0, 0];
    grip(k, -0.042, 0.014, -0.082, 0.022, 0.030, 0.030, TAN2);
    k.side(rnd([[-0.066, 0.014], [0.080, 0.014], [0.082, -0.016], [0.146, -0.010], [0.150, 0.020], [0.168, 0.032], [0.168, 0.052], [-0.082, 0.052], [-0.082, 0.034]], 0.004, 3), 0.032, TAN, { b: 0.004, seg: 2 });
    k.side(rnd([[-0.086, 0.048], [0.172, 0.048], [0.172, 0.090], [0.164, 0.098], [-0.078, 0.098], [-0.086, 0.088]], 0.003), 0.040, DARK, { b: 0.006, seg: 2 });
    k.guard(0.018, 0.070, -0.014, 0.016, TAN);
    k.side(rnd([[0.087, 0.006], [0.141, 0.010], [0.147, -0.060, 0.05], [0.170, -0.150], [0.121, -0.166], [0.094, -0.070, 0.05]], 0.003, 5), 0.023, DARK, { b: 0.0035 });
    for (let i = 0; i < 5; i++) { const t = i / 4, z = 0.094 + 0.018 * t * t + 0.006 * t, y = -0.040 - 0.092 * t, a = 0.10 + 0.22 * t; k.side([[z, y], [z + 0.049, y + 0.049 * a], [z + 0.049, y + 0.049 * a - 0.003], [z, y - 0.003]], 0.0242, BLUED, { b: 0.0004 }); }
    k.box(0.030, 0.078, 0.064, 0.082, 0.003, HOLE, { x: -0.0196, b: 0.0006 }); k.box(0.024, 0.030, 0.060, 0.084, 0.007, DARK, { x: -0.0215 });
    k.rod([0.018, 0.090, -0.070], [0.032, 0.090, -0.070], 0.0050, DARK); k.rod([-0.018, 0.090, -0.070], [-0.032, 0.090, -0.070], 0.0050, DARK);
    // 护木：八角截面，两侧散热孔
    const oc = rnd([[-0.0135, 0.048], [0.0135, 0.048], [0.0225, 0.060], [0.0225, 0.086], [0.0145, 0.099], [-0.0145, 0.099], [-0.0225, 0.086], [-0.0225, 0.060]], 0.003, 2);
    k.bar(oc, 0.172, 0.440, TAN, { b: 0.003, seg: 2 });
    for (let i = 0; i < 6; i++) for (const s of [1, -1]) k.side(rnd([[0.190 + i * 0.040, 0.067], [0.214 + i * 0.040, 0.067], [0.219 + i * 0.040, 0.079], [0.195 + i * 0.040, 0.079]], 0.004, 3), 0.002, HOLE, { x: s * 0.0220, b: 0.0003 });
    k.cyl(0.0092, 0.438, 0.585, 0.074, BLUED); k.cyl(0.0125, 0.470, 0.500, 0.074, DARK);
    k.turn([[0.0092, 0.582], [0.0130, 0.584], [0.0130, 0.640], [0.0105, 0.646], [0.0001, 0.646]], 0.074, BLUED); k.cyl(0.0046, 0.6455, 0.6466, 0.074, HOLE, { seg: 12 });
    for (let i = 0; i < 3; i++) for (const s of [1, -1]) k.box(0.592 + i * 0.015, 0.600 + i * 0.015, 0.069, 0.079, 0.003, HOLE, { x: s * 0.0122, b: 0.0004 });
    k.rail(-0.078, 0.436, 0.0975);
    // 瞄准镜
    for (const z of [0.020, 0.090]) { k.box(z, z + 0.020, 0.103, 0.118, 0.026, DARK, { b: 0.002 }); k.cyl(0.0205, z + 0.002, z + 0.018, 0.140, DARK); }
    k.turn([[0.0001, -0.030], [0.0170, -0.030], [0.0208, -0.026], [0.0208, 0.006], [0.0170, 0.016], [0.0170, 0.128], [0.0195, 0.140], [0.0195, 0.168], [0.0165, 0.170], [0.0001, 0.170]].map(([r, z]) => [r, z]), 0.140, DARK, { seg: 20 });
    k.cyl(0.0158, 0.1695, 0.1712, 0.140, LENS); k.cyl(0.0152, -0.0312, -0.0295, 0.140, LENS); k.cyl(0.0085, 0.058, 0.074, 0.160, DARK, { seg: 12 });
    k.rod([-0.016, 0.140, 0.066], [-0.031, 0.140, 0.066], 0.0082, DARK, 12);
    // 枪托
    k.cyl(0.0148, -0.250, -0.084, 0.074, DARK);
    k.side(rnd([[-0.292, -0.028], [-0.262, -0.026], [-0.170, 0.034, 0.03], [-0.124, 0.040], [-0.120, 0.092], [-0.150, 0.104], [-0.286, 0.104]], 0.006, 3), 0.034, TAN, { b: 0.007, seg: 2, holes: [rnd([[-0.262, 0.012], [-0.240, 0.012], [-0.196, 0.040], [-0.262, 0.040]], 0.006, 3)] });
    k.side(rnd([[-0.306, -0.030], [-0.288, -0.030], [-0.286, 0.104], [-0.302, 0.104]], 0.005, 3), 0.036, RUBBER, { b: 0.006, seg: 2 });
    return k.geo(0.024, 0);
  },
  // 狙击枪「灯塔」：重枪管、大瞄准镜、折起来的两脚架
  sniper() {
    const k = new Kit(), OL = [0x4a4f3c, 0.66, 0, 0];
    k.side(rnd([[0.200, 0.052], [0.200, 0.022], [0.070, 0.010], [0.022, 0.006], [0.004, -0.020, 0.02], [-0.018, -0.082, 0.012], [-0.062, -0.080, 0.012], [-0.080, -0.050, 0.03], [-0.120, -0.030, 0.03], [-0.330, -0.050, 0.012], [-0.336, 0.058, 0.01], [-0.100, 0.066, 0.02], [-0.050, 0.052]], 0.005, 4), 0.038, OL, { b: 0.010, seg: 3, holes: [rnd([[-0.050, 0.020], [-0.030, -0.020], [-0.066, -0.040], [-0.092, -0.004], [-0.086, 0.026]], 0.012, 4)] });
    k.side(rnd([[-0.292, 0.060], [-0.130, 0.060], [-0.124, 0.078], [-0.290, 0.082]], 0.008, 3), 0.034, OL, { b: 0.010, seg: 2 });
    k.side(rnd([[-0.360, -0.054], [-0.332, -0.053], [-0.334, 0.062], [-0.356, 0.062]], 0.006, 3), 0.040, RUBBER, { b: 0.008, seg: 2 });
    k.bar(rnd([[-0.0150, 0.028], [0.0150, 0.028], [0.0245, 0.040], [0.0245, 0.060], [-0.0245, 0.060], [-0.0245, 0.040]], 0.005, 3), 0.196, 0.520, OL, { b: 0.005, seg: 2 });
    k.cyl(0.0185, -0.050, 0.220, 0.074, BLUED, { seg: 20 }); k.box(0.030, 0.105, 0.074, 0.090, 0.012, HOLE, { x: -0.0125 });
    k.turn([[0.0185, 0.216], [0.0165, 0.250], [0.0148, 0.420], [0.0130, 0.880], [0.0001, 0.880]], 0.074, BLUED);
    for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * PI; k.box(0.440, 0.850, 0.0725 + cos(a) * 0.0128, 0.0755 + cos(a) * 0.0128, 0.003, HOLE, { x: sin(a) * 0.0128, b: 0.0008 }); }
    k.turn([[0.0001, 0.874], [0.0165, 0.874], [0.0195, 0.880], [0.0195, 0.946], [0.0150, 0.952], [0.0001, 0.952]], 0.074, DARK); k.cyl(0.0062, 0.9515, 0.953, 0.074, HOLE, { seg: 12 });
    for (let i = 0; i < 3; i++) for (const s of [1, -1]) k.box(0.888 + i * 0.019, 0.899 + i * 0.019, 0.064, 0.084, 0.003, HOLE, { x: s * 0.0186, b: 0.0005 });
    // 拉机柄
    k.rod([-0.012, 0.070, -0.012], [-0.044, 0.056, -0.020], 0.0048, STEEL); k.add(new T.SphereGeometry(0.0105, 12, 8).translate(-0.050, 0.053, -0.021), DARK);
    k.side(rnd([[0.078, 0.012], [0.144, 0.014], [0.148, -0.048], [0.080, -0.052]], 0.004, 2), 0.026, DARK, { b: 0.004 });
    k.guard(0.022, 0.068, -0.024, 0.010, OL);
    // 大瞄准镜
    k.rail(-0.040, 0.210, 0.0905);
    for (const z of [0.012, 0.128]) { k.box(z, z + 0.022, 0.096, 0.120, 0.030, DARK, { b: 0.002 }); k.cyl(0.0225, z + 0.002, z + 0.020, 0.142, DARK, { seg: 20 }); }
    k.turn([[0.0001, -0.066], [0.0205, -0.066], [0.0240, -0.060], [0.0240, -0.026], [0.0185, -0.010], [0.0185, 0.196], [0.0310, 0.232], [0.0325, 0.300], [0.0290, 0.302], [0.0001, 0.302]], 0.142, DARK, { seg: 24 });
    k.cyl(0.0280, 0.3015, 0.3035, 0.142, LENS, { seg: 24 }); k.cyl(0.0185, -0.0675, -0.0655, 0.142, LENS, { seg: 20 });
    k.add(new T.CylinderGeometry(0.0125, 0.0125, 0.024, 14).translate(0, 0.170, 0.080), DARK); k.rod([-0.018, 0.142, 0.080], [-0.040, 0.142, 0.080], 0.0125, DARK, 14); k.rod([0.018, 0.142, 0.080], [0.036, 0.142, 0.080], 0.0115, DARK, 14);
    // 两脚架收在护木下面
    k.box(0.480, 0.520, 0.012, 0.030, 0.050, DARK, { b: 0.003 });
    for (const s of [1, -1]) { k.rod([s * 0.021, 0.018, 0.500], [s * 0.021, 0.014, 0.290], 0.0062, DARK, 10); k.rod([s * 0.021, 0.014, 0.290], [s * 0.021, 0.013, 0.272], 0.0092, RUBBER, 10); }
    return k.geo(0.030, 0);
  },
  // 手雷
  grenade() {
    const k = new Kit(), OL = [0x3d4632, 0.6, 0.2, 0], pr = [];
    for (let i = 0; i <= 22; i++) { const t = i / 22, a = t * PI, groove = Math.abs(((t * 6.5) % 1) - 0.5) < 0.09 ? 0.0016 : 0; pr.push([sin(a) * 0.0285 - (sin(a) > 0.3 ? groove : 0), -cos(a) * 0.036]); }
    k.turn(pr, 0, OL, { up: true, seg: 20 });
    k.turn([[0.0001, 0.030], [0.0130, 0.030], [0.0130, 0.046], [0.0100, 0.052], [0.0001, 0.052]], 0, STEEL, { up: true, seg: 14 });
    k.side(rnd([[-0.008, 0.050], [0.016, 0.052], [0.030, 0.036, 0.01], [0.0335, -0.012], [0.0310, -0.012], [0.027, 0.034, 0.01], [0.014, 0.047], [-0.008, 0.046]], 0.002, 3), 0.012, STEEL, { b: 0.0008 });
    k.add(new T.TorusGeometry(0.0125, 0.0014, 6, 18).rotateY(PI / 2).translate(0.019, 0.044, -0.004), STEEL);
    return k.geo();
  },
  // 火箭筒「海啸」：扛在肩上
  rocket() {
    const k = new Kit(), SAND = [0x6e6a50, 0.6, 0.1, 0];
    grip(k, -0.036, 0.018, -0.082, 0.030, 0.024, 0.032);
    k.guard(0.020, 0.068, -0.008, 0.030); k.box(-0.040, 0.075, 0.026, 0.062, 0.034, POLY, { b: 0.004 });
    k.turn([[0.040, -0.620], [0.074, -0.640], [0.078, -0.630], [0.058, -0.540], [0.0545, -0.500], [0.0545, 0.480], [0.062, 0.500], [0.062, 0.545], [0.050, 0.548], [0.047, 0.520], [0.047, 0.300]], 0.115, SAND, { seg: 28 });
    k.cyl(0.046, -0.560, -0.555, 0.115, HOLE, { seg: 24 }); k.cyl(0.0465, 0.300, 0.304, 0.115, HOLE, { seg: 24 });
    for (const z of [-0.42, -0.08, 0.16, 0.38]) k.cyl(0.0575, z, z + 0.022, 0.115, DARK, { seg: 28 });
    k.side(rnd([[-0.300, 0.030], [-0.120, 0.030], [-0.110, 0.070], [-0.310, 0.070]], 0.014, 4), 0.056, RUBBER, { b: 0.010, seg: 2 });
    grip(k, 0.220, 0.262, -0.055, 0.060, 0.004, 0.032);
    // 侧面的瞄准镜
    k.box(-0.010, 0.050, 0.145, 0.168, 0.020, DARK, { x: 0.052 });
    k.bar(rnd([[0.052, 0.160], [0.106, 0.160], [0.106, 0.212], [0.052, 0.212]], 0.008, 3), -0.040, 0.090, DARK, { b: 0.004, seg: 2 });
    k.bar(rnd([[0.060, 0.168], [0.098, 0.168], [0.098, 0.204], [0.060, 0.204]], 0.005, 3), 0.0895, 0.0915, LENS, { b: 0 }); k.bar(rnd([[0.062, 0.170], [0.096, 0.170], [0.096, 0.202], [0.062, 0.202]], 0.005, 3), -0.0425, -0.0395, LENS, { b: 0 });
    for (const [z, w] of [[-0.30, 0.10], [0.09, 0.06]]) k.box(z, z + w, 0.1155, 0.1275, 0.1115, [0xb8a13a, 0.6, 0, 0], { b: 0.0004 });
    return k.geo(0.018, 0);
  },
  // 火箭弹：装在筒口 / 飞出去
  shell() {
    const k = new Kit();
    k.turn([[0.0001, -0.230], [0.020, -0.230], [0.022, -0.225], [0.022, -0.020], [0.044, 0.020], [0.046, 0.090], [0.036, 0.170], [0.012, 0.228], [0.0001, 0.236]], 0, [0x4d5a3a, 0.5, 0.15, 0], { seg: 22 });
    k.cyl(0.0465, 0.022, 0.034, 0, [0xc7a63a, 0.55, 0, 0], { seg: 22 }); k.cyl(0.016, -0.234, -0.228, 0, HOLE);
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; k.add(new T.BoxGeometry(0.003, 0.034, 0.07), DARK, new T.Matrix4().makeRotationZ(a).multiply(new T.Matrix4().makeTranslation(0, 0.038, -0.185))); }
    return k.geo();
  },
  // 棒球棍：竖着握，棍身沿 +y
  bat() {
    const k = new Kit(), ASH = [0xb98a55, 0.42, 0, 5];
    k.turn([[0.0001, -0.142], [0.0200, -0.142], [0.0235, -0.137], [0.0235, -0.130], [0.0150, -0.122], [0.0132, -0.116]], 0, ASH, { up: true });
    k.turn([[0.0132, -0.117], [0.0138, -0.115], [0.0138, 0.150], [0.0128, 0.152]], 0, RUBBER, { up: true });
    k.turn([[0.0126, 0.150], [0.0150, 0.230], [0.0215, 0.360], [0.0300, 0.480], [0.0330, 0.570], [0.0332, 0.690], [0.0290, 0.712], [0.0180, 0.722], [0.0001, 0.724]], 0, ASH, { up: true, seg: 22 });
    k.turn([[0.0333, 0.560], [0.0338, 0.561], [0.0338, 0.573], [0.0333, 0.574]], 0, [0x7c2420, 0.5, 0, 0], { up: true, seg: 22 });
    k.turn([[0.0333, 0.580], [0.0338, 0.581], [0.0338, 0.585], [0.0333, 0.586]], 0, [0x7c2420, 0.5, 0, 0], { up: true, seg: 22 });
    return k.geo();
  },
  // 手机：+x 一面是屏幕，+y 是顶上；壳是白的，颜色由每一台自己定
  phone() {
    const k = new Kit(), CASE = [0xffffff, 0.55, 0, 7], GLASS = [0x05070a, 0.10, 0.2, 6], R = (z, y, w, h, r) => rnd([[z - w, y - h], [z + w, y - h], [z + w, y + h], [z - w, y + h]], r, 5), X = PHONE_X;
    k.side(R(0, 0, 0.0375, 0.0765, 0.012), 0.0095, CASE, { b: 0.0024, x: X, seg: 2 });
    k.side(R(0, 0, 0.0352, 0.0742, 0.010), 0.0016, GLASS, { b: 0.0004, x: X + 0.0047 });
    k.side(R(0.0185, 0.0520, 0.0125, 0.0175, 0.006), 0.0024, DARK, { b: 0.0008, x: X - 0.0055 });
    for (const y of [0.0600, 0.0440]) k.side(ring(0.0185, y, 0.0058, 16), 0.0020, LENS, { b: 0.0006, x: X - 0.0070 });
    k.side(R(-0.0375, 0.030, 0.0012, 0.009, 0.0008), 0.0030, CASE, { b: 0.0005, x: X });
    return k.geo(0, PHONE_Y);
  },
  // 猎刀：刀尖朝 +y，刀刃朝 +z
  knife() {
    const k = new Kit();
    k.side(rnd([[-0.013, -0.058], [0.012, -0.060], [0.0155, -0.030, 0.02], [0.012, 0.000, 0.02], [0.015, 0.030, 0.02], [0.013, 0.050], [-0.012, 0.050], [-0.0145, 0.010, 0.03], [-0.0135, -0.030, 0.03]], 0.004, 4), 0.021, WOOD, { b: 0.0068, seg: 3 });
    for (const y of [-0.036, 0.004, 0.036]) k.rod([-0.0112, y, 0], [0.0112, y, 0], 0.0026, BRASS, 8);
    k.side(rnd([[-0.018, 0.050], [0.021, 0.050], [0.024, 0.056], [0.020, 0.0595], [-0.018, 0.0595]], 0.002, 3), 0.018, BRASS, { b: 0.002 });
    k.side(rnd([[-0.012, 0.058, 0], [0.014, 0.058, 0], [0.0165, 0.080, 0.01], [0.0170, 0.150, 0.03], [0.0110, 0.188, 0.03], [-0.0075, 0.214, 0], [-0.0085, 0.196, 0.02], [-0.0135, 0.166, 0.02], [-0.0125, 0.140, 0]], 0.001, 4), 0.0042, STEEL, { b: 0.0019 });
    return k.geo();
  },
};
const cache = {};
export const gunGeo = id => cache[id] || (cache[id] = MODEL[id]());
export const GUN_IDS = Object.keys(MODEL);

let mat_ = null, ph_ = null;
const GUN_FRAG = `
vec3 p = vLoc; int k_ = int(vM.z + 0.5);
rough_ = vM.x; metal_ = vM.y;
float px_ = length(fwidth(p));
if (k_ == 5) { p = p.xzy; k_ = 1; }
if (k_ == 1) {
  // 木纹顺着枪身走
  float g_ = vn(vec2(p.z * 13.0 + p.y * 4.0 + vn(p.zy * 26.0) * 1.6, (p.y + p.x * 0.7 - p.z * 0.06) * 150.0)), h_ = vn(vec2(p.z * 60.0, p.y * 640.0));
  diffuseColor.rgb *= 0.60 + 0.50 * g_ + 0.16 * h_ * clamp(1.4 - px_ * 900.0, 0.0, 1.0);
} else if (k_ == 2) {
  float f_ = clamp(1.5 - px_ * 1100.0, 0.0, 1.0), h_ = vn(p.zy * 620.0 + p.x * 300.0);
  diffuseColor.rgb *= 0.8 + 0.4 * h_ * f_;
  bumpW = vec3(vn(p.yz * 620.0) - 0.5, h_ - 0.5, vn(p.xy * 620.0) - 0.5) * 0.5 * f_;
} else if (k_ == 3) {
  float r_ = 1.0 - abs(dot(normalize(vWN), normalize(uCam - vWP)));
  diffuseColor.rgb = mix(vec3(0.05, 0.02, 0.10), vec3(0.02, 0.12, 0.10), r_);
} else {
  diffuseColor.rgb *= 0.92 + 0.16 * vn(p.zy * 70.0 + p.x * 40.0);
  rough_ += 0.12 * (vn(p.zy * 38.0) - 0.5);
}`;
const GUN_OPT = {
  vert: 'vM = aM;', pre: 'varying vec3 vM;',
  post: sh => { sh.vertexShader = 'attribute vec3 aM; varying vec3 vM;\n' + sh.vertexShader; roomLit(sh); },
};
export const gunMat = () => mat_ || (mat_ = patched('gun', GUN_FRAG, { vertexColors: true }, GUN_OPT));
// 手机单独一种：壳的颜色跟着每一台走，屏幕自己发光（桌面、图标、底下一排）
const phoneMat = () => ph_ || (ph_ = patched('gun-phone', GUN_FRAG + `
if (int(vM.z + 0.5) == 6) {
  vec2 s_ = vec2(-vLoc.z / 0.0352, (vLoc.y - ${PHONE_Y.toFixed(4)}) / 0.0742), g_ = vec2(s_.x * 2.0 + 2.0, (s_.y + 0.12) * 4.6), i_ = floor(g_), f_ = abs(fract(g_) - 0.5);
  vec3 w_ = mix(vec3(1.0, 0.42, 0.20), vec3(0.20, 0.12, 0.42), smoothstep(-0.9, 0.8, s_.y));
  float t_ = step(max(f_.x, f_.y), 0.33) * step(abs(s_.x), 0.98) * (i_.y >= -4.0 && i_.y <= -1.0 && i_.y != -3.0 ? 1.0 : 0.0);
  w_ = mix(w_, 0.35 + 0.65 * cos(6.283 * (h21(i_ + 3.7) + vec3(0.0, 0.33, 0.67))), t_);
  float e_ = step(max(abs(s_.x), abs(s_.y)), 0.985);
  glow = w_ * w_ * e_ * mix(0.55, 0.85, uNight); diffuseColor.rgb = vec3(0.012);
}`, { vertexColors: true }, GUN_OPT));

// ---------- 手里拿的武器 ----------
export class Guns {
  constructor(scene) {
    const mat = gunMat(), white = new T.Color(1, 1, 1);
    this.sets = {}; this.col = new T.Color();
    for (const id of GUN_IDS) {
      const max = id === 'pistol' ? 40 : 14, ph = id === 'phone', m = new T.InstancedMesh(gunGeo(id), ph ? phoneMat() : mat, max);
      if (ph) for (let i = 0; i < max; i++) m.setColorAt(i, white);
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; m.count = 0; m.visible = false; m.matrixAutoUpdate = false; m.renderOrder = 3;      // 在店里的房间之后画
      scene.add(m);
      this.sets[id] = { m, n: 0, max };
    }
  }
  begin() { for (const k in this.sets) this.sets[k].n = 0; }
  // e：4×4 矩阵（按列）
  put(id, e, c) {
    const s = this.sets[id];
    if (!s || s.n >= s.max) return;
    if (c !== undefined && s.m.instanceColor) { s.m.setColorAt(s.n, this.col.setHex(c).convertSRGBToLinear()); s.m.instanceColor.needsUpdate = true; }
    s.m.instanceMatrix.array.set(e, s.n++ * 16);
  }
  end() {
    for (const k in this.sets) {
      const s = this.sets[k];
      s.m.count = s.n; s.m.visible = s.n > 0;
      if (s.n) s.m.instanceMatrix.needsUpdate = true;
    }
  }
}

// ---------- 枪火、曳光、弹壳、弹孔 ----------
const FOGV = 'varying float vD;', FOGF = 'uniform float fogNear; uniform float fogFar; varying float vD;';
export class Shots {
  constructor(G, scene) {
    this.G = G;
    const o = this.o = new T.Object3D(); o.rotation.order = 'YXZ';
    this.zero = new T.Matrix4().makeScale(0, 0, 0);
    // 曳光：细长的发光条
    this.tr = [];
    const tg = new T.CylinderGeometry(0.5, 0.5, 1, 5, 1, true).rotateX(PI / 2).translate(0, 0, 0.5);
    this.trM = new T.InstancedMesh(tg, new T.MeshBasicMaterial({ color: new T.Color(3.2, 2.0, 0.8), transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false, fog: false }), 48);
    // 枪口火光：朝着镜头的一片星形 + 顺着枪管的两片
    this.fl = [];
    const fm = new T.ShaderMaterial({
      uniforms: { uTime: U.uTime },
      vertexShader: 'attribute float iS; varying vec2 vUv; varying float vS; varying float vA; void main(){ vUv = uv * 2.0 - 1.0; vS = iS; vA = step(1.0, iS); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vUv; varying float vS; varying float vA;
float h(float n){ return fract(sin(n * 91.7) * 4375.5); }
void main(){
  vec2 q = vUv; float a;
  if (vA > 0.5) { // 顺着枪管的火舌：根部在左边
    float t = q.x * 0.5 + 0.5, w = 0.55 * pow(1.0 - t, 0.7) * smoothstep(0.0, 0.12, t);
    a = smoothstep(w, w * 0.15, abs(q.y)) * (1.0 - t);
  } else {
    float r = length(q), an = atan(q.y, q.x) + vS * 40.0, k = 5.0 + floor(vS * 3.0);
    float s = pow(abs(cos(an * k * 0.5)), 9.0) * (0.5 + 0.5 * h(floor(an / 6.2831 * k) + vS * 9.0));
    a = smoothstep(0.42, 0.0, r) * 1.3 + smoothstep(1.0, 0.1, r / (0.25 + 0.75 * s)) * 0.8 * s;
  }
  gl_FragColor = vec4(mix(vec3(1.0, 0.36, 0.07), vec3(1.0, 0.92, 0.66), clamp(a, 0.0, 1.0)) * a * 2.2, 1.0);
}`,
      transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide,
    });
    const fg = new T.PlaneGeometry(1, 1);
    this.flS = new T.InstancedBufferAttribute(new Float32Array(36), 1); fg.setAttribute('iS', this.flS);
    this.flM = new T.InstancedMesh(fg, fm, 36);
    // 弹壳
    this.ca = []; this.caM = new T.InstancedMesh(new T.CylinderGeometry(0.5, 0.5, 1, 7).rotateX(PI / 2), new T.MeshStandardMaterial({ color: lin(0xc9973f), roughness: 0.3, metalness: 0.95 }), 60);
    this.caI = 0;
    // 弹孔：iD = 种类、种子
    this.ho = []; this.hoI = 0; const HN = (this.HN = 170), hg = new T.PlaneGeometry(1, 1);
    this.hoD = new T.InstancedBufferAttribute(new Float32Array(HN * 2), 2); hg.setAttribute('iD', this.hoD);
    this.hoM = new T.InstancedMesh(hg, new T.ShaderMaterial({
      uniforms: { fogNear: U.fogNear, fogFar: U.fogFar, uNight: U.uNight },
      vertexShader: `attribute vec2 iD; varying vec2 vQ; varying vec2 vI; ${FOGV}
void main(){ vQ = uv * 2.0 - 1.0; vI = iD; vec4 mv = viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec2 vQ; varying vec2 vI; uniform float uNight; ${FOGF}
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){
  float r = length(vQ), an = atan(vQ.y, vQ.x); vec3 c; float a;
  if (vI.x < 0.5) {        // 墙面、路面：中间一个黑洞，周围崩掉一圈，露出浅色
    float e = 0.55 + 0.35 * n(vec2(an * 1.6, vI.y * 50.0)) ; float core = smoothstep(0.24, 0.12, r);
    c = mix(vec3(0.42, 0.40, 0.37) * (0.7 + 0.5 * n(vQ * 7.0 + vI.y * 30.0)) * (1.0 - 0.8 * uNight), vec3(0.015), core);
    a = max(core, smoothstep(e, e - 0.12, r) * 0.75) ;
  } else if (vI.x < 1.5) { // 铁皮：黑洞外面一圈亮边
    float core = smoothstep(0.34, 0.26, r), rim = smoothstep(0.62, 0.45, r);
    c = mix(vec3(0.62) * (0.6 + 0.6 * smoothstep(-0.4, 0.6, vQ.y)) * (1.0 - 0.85 * uNight), vec3(0.01), core); a = max(core, rim * 0.85);
  } else {                 // 玻璃：放射状的裂纹
    float k = 9.0, s = an / 6.2831 * k + n(vec2(r * 5.0, vI.y * 40.0)) * 0.7, line = smoothstep(0.10 / (0.2 + r), 0.0, abs(fract(s) - 0.5)) , cir = smoothstep(0.05, 0.0, abs(fract(r * 3.2 + 0.4 * n(vec2(an * 2.0, vI.y * 9.0))) - 0.5) - 0.02);
    c = vec3(0.85, 0.92, 0.95) * (1.0 - 0.8 * uNight); a = (max(line, cir * 0.7) * (1.0 - r) + smoothstep(0.16, 0.08, r)) * 0.8;
  }
  a *= 1.0 - smoothstep(fogNear, fogFar * 0.8, vD);
  if (a < 0.02) discard;
  gl_FragColor = vec4(c, a);
}`,
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    }), HN);
    for (const m of [this.trM, this.flM, this.caM, this.hoM]) {
      m.frustumCulled = false; m.matrixAutoUpdate = false; m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.count = 0; m.visible = false; scene.add(m);
    }
    this.trM.renderOrder = this.flM.renderOrder = 4; this.hoM.renderOrder = 1; this.caM.renderOrder = 3;
    this.v = new T.Vector3(); this.q = new T.Quaternion(); this.m4 = new T.Matrix4(); this.m5 = new T.Matrix4(); this.s = new T.Vector3(); this.zAx = new T.Vector3(0, 0, 1); this.d = new T.Vector3();
  }
  clear() { this.tr.length = this.fl.length = this.ca.length = this.ho.length = 0; this.hoM.count = 0; this.hoM.visible = false; }
  // 从枪口到落点的一道光
  tracer(x, y, z, x1, y1, z1, w = 0.018) {
    const L = hypot(x1 - x, y1 - y, z1 - z);
    if (L < 4 || this.tr.length >= 46) return;
    this.tr.push({ x, y, z, dx: (x1 - x) / L, dy: (y1 - y) / L, dz: (z1 - z) / L, L, t: rand(0, 0.2) * Math.min(L, 40), w, len: Math.min(9, L * 0.35) });
  }
  flash(x, y, z, dx, dy, dz, k = 1) {
    if (this.fl.length < 12) this.fl.push({ x, y, z, dx, dy, dz, k: k * rand(0.8, 1.2), s: Math.random(), t: 0.045 });
    const g = this.G.fx.glow, sm = this.G.fx.soft;
    g.emit(x + dx * 0.1, y + dy * 0.1, z + dz * 0.1, 0, 0, 0, 0.06, 1.5 * k, 0.9 * k, 1.0, 0.62, 0.25, 0.55);
    for (let i = 0; i < 3 * k; i++) sm.emit(x + dx * 0.15, y + dy * 0.15, z + dz * 0.15, dx * rand(0.5, 2.5) + rand(-0.3, 0.3), dy * 2 + rand(0.1, 0.5), dz * rand(0.5, 2.5) + rand(-0.3, 0.3), rand(0.25, 0.6), 0.10 * k, 0.55 * k, 0.72, 0.72, 0.74, 0.20, -0.2, 2.5);
  }
  casing(x, y, z, vx, vy, vz, r = 0.0055, l = 0.02) {
    const c = { x, y, z, vx, vy, vz, a: rand(0, 6), b: rand(0, 6), wa: rand(-25, 25), wb: rand(-25, 25), r, l, t: 6, n: 0 };
    if (this.ca.length < 60) this.ca.push(c); else this.ca[this.caI++ % 60] = c;
  }
  // 弹孔：kind 0 墙面 1 铁皮 2 玻璃；car 给了就贴在车上跟着走
  hole(x, y, z, nx, ny, nz, kind = 0, size = 0.09, car = null) {
    const h = { kind, m: new Float32Array(16), car };
    this.q.setFromUnitVectors(this.zAx, this.d.set(nx, ny, nz).normalize());
    this.s.setScalar(size * rand(0.8, 1.25) * (kind === 2 ? 3.2 : 1)); this.m4.compose(this.v.set(x + nx * 0.006, y + ny * 0.006, z + nz * 0.006), this.q, this.s);
    this.m4.multiply(this.m5.makeRotationZ(rand(0, 6.28)));
    if (car) { car.mesh.updateMatrix(); this.m4.premultiply(this.m5.copy(car.mesh.matrix).invert()); }
    this.m4.toArray(h.m);
    const i = this.ho.length < this.HN ? this.ho.push(h) - 1 : this.hoI++ % this.HN;
    this.ho[i] = h; this.hoD.setXY(i, kind, Math.random()); this.hoD.needsUpdate = true; this.dirty = true;
  }
  dropCar(car) { for (const h of this.ho) if (h.car === car) { h.car = null; h.m.fill(0); this.dirty = true; } }
  update(dt, cam) {
    const o = this.o;
    // 曳光
    let n = 0;
    for (let i = this.tr.length - 1; i >= 0; i--) { const t = this.tr[i]; if (t.t > t.L + t.len) { this.tr.splice(i, 1); continue; } }
    for (const t of this.tr) {
      const a = Math.max(0, t.t - t.len), b = Math.min(t.L, t.t + 0.5);
      if (b > a + 0.05) {
        o.position.set(t.x + t.dx * a, t.y + t.dy * a, t.z + t.dz * a); o.rotation.set(-Math.asin(Math.max(-1, Math.min(1, t.dy))), Math.atan2(t.dx, t.dz), 0);
        // 远处也至少有一两个像素宽
        const w = Math.max(t.w, 0.0011 * o.position.distanceTo(cam.position)); o.scale.set(w, w, b - a); o.updateMatrix(); this.trM.setMatrixAt(n++, o.matrix);
      }
      t.t += 260 * dt;
    }
    this.fin(this.trM, n);
    // 火光
    n = 0;
    for (let i = this.fl.length - 1; i >= 0; i--) if (this.fl[i].t <= 0) this.fl.splice(i, 1);
    for (const f of this.fl) {
      if (n > 32) break;
      const c = 0.34 * f.k;
      o.position.set(f.x + f.dx * 0.05, f.y + f.dy * 0.05, f.z + f.dz * 0.05); o.quaternion.copy(cam.quaternion); o.scale.set(c, c, c); o.updateMatrix(); this.flS.setX(n, f.s * 0.99); this.flM.setMatrixAt(n++, o.matrix);
      // 火舌：绕着枪管转到面向镜头
      const L = 0.42 * f.k, vx = cam.position.x - f.x, vy = cam.position.y - f.y, vz = cam.position.z - f.z;
      let ux = f.dy * vz - f.dz * vy, uy = f.dz * vx - f.dx * vz, uz = f.dx * vy - f.dy * vx; const l = hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
      const wx = f.dy * uz - f.dz * uy, wy = f.dz * ux - f.dx * uz, wz = f.dx * uy - f.dy * ux, w = 0.16 * f.k;
      this.m4.set(f.dx * L, ux * w, wx, f.x + f.dx * L * 0.5, f.dy * L, uy * w, wy, f.y + f.dy * L * 0.5, f.dz * L, uz * w, wz, f.z + f.dz * L * 0.5, 0, 0, 0, 1);
      this.flS.setX(n, 1 + f.s); this.flM.setMatrixAt(n++, this.m4);
      f.t -= dt;
    }
    if (n) this.flS.needsUpdate = true;
    this.fin(this.flM, n);
    // 弹壳
    n = 0;
    for (let i = this.ca.length - 1; i >= 0; i--) if ((this.ca[i].t -= dt) <= 0) this.ca.splice(i, 1);
    for (const c of this.ca) {
      if (c.n < 4) {
        c.vy -= 9.8 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.a += c.wa * dt; c.b += c.wb * dt;
        const g = this.G.groundY(c.x, c.z, c.y) + c.r;
        if (c.y < g && c.vy < 0) { c.y = g; c.vy *= -0.36; c.vx *= 0.55; c.vz *= 0.55; c.wa *= 0.5; c.wb *= 0.3; if (c.n++ === 0) this.G.sfx.tink && this.G.sfx.tink(c.x, c.y, c.z); if (c.n >= 4 || Math.abs(c.vy) < 0.3) { c.n = 9; c.a = 0; } }
      }
      o.position.set(c.x, c.y, c.z); o.rotation.set(c.a, c.b, 0); o.scale.set(c.r * 2, c.r * 2, c.l); o.updateMatrix(); this.caM.setMatrixAt(n++, o.matrix);
    }
    this.fin(this.caM, n);
    // 弹孔：贴在车上的跟着车走
    if (this.ho.length) {
      let d = this.dirty; this.dirty = false;
      this.ho.forEach((h, i) => {
        if (h.car) { if (!h.car.active) { h.car = null; h.m.fill(0); } else { h.car.mesh.updateMatrix(); this.m5.fromArray(h.m); this.m4.multiplyMatrices(h.car.mesh.matrix, this.m5); this.hoM.setMatrixAt(i, this.m4); d = true; return; } }
        if (d || this.dirtyAll) this.hoM.instanceMatrix.array.set(h.m, i * 16);
      });
      this.hoM.count = this.ho.length; this.hoM.visible = true; if (d) this.hoM.instanceMatrix.needsUpdate = true;
    }
  }
  fin(m, n) { m.count = n; m.visible = n > 0; if (n) m.instanceMatrix.needsUpdate = true; }
}

// 商品图：把模型从侧面渲染成小图（武器轮盘、商店里用）
export function gunIcons(renderer, env, w = 320, h = 160) {
  const sc = new T.Scene(), out = {}, rt = new T.WebGLRenderTarget(w * 2, h * 2), buf = new Uint8Array(w * h * 16);
  sc.environment = env;
  const k1 = new T.DirectionalLight(0xffffff, 2.2), k2 = new T.HemisphereLight(0xffffff, 0x8090a0, 0.9); k1.position.set(3, 5, -1); sc.add(k1, k2);
  const cam = new T.OrthographicCamera(-1, 1, 0.5, -0.5, 0.1, 10), cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c2 = document.createElement('canvas'); c2.width = w * 2; c2.height = h * 2;
  const g2 = c2.getContext('2d'), g = cv.getContext('2d'), cc = new T.Color(), pa = renderer.getClearAlpha(), prt = renderer.getRenderTarget(), tone = renderer.toneMapping; renderer.getClearColor(cc);
  for (const id of GUN_IDS) {
    const up = id === 'bat' || id === 'knife', geo = gunGeo(id), m = new T.InstancedMesh(geo, gunMat(), 1);
    // 竖着握的（棍、刀）斜着摆
    const M = new T.Matrix4(); if (up) M.makeRotationX(PI / 2 - 0.38); m.setMatrixAt(0, M); m.frustumCulled = false;
    const bb = geo.boundingBox.clone().applyMatrix4(M), cz = (bb.min.z + bb.max.z) / 2, cy = (bb.min.y + bb.max.y) / 2, s = Math.max((bb.max.z - bb.min.z) / (w / h), bb.max.y - bb.min.y, id === 'grenade' ? 0.1 : 0.2) * 0.56;
    cam.left = -s * w / h; cam.right = s * w / h; cam.top = s; cam.bottom = -s; cam.updateProjectionMatrix();
    cam.position.set(4, cy + 0.5, cz + 0.25); cam.lookAt(0, cy, cz); cam.updateMatrixWorld();
    sc.add(m); renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(sc, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, w * 2, h * 2, buf); sc.remove(m);
    const im = g2.createImageData(w * 2, h * 2);
    for (let y = 0; y < h * 2; y++) for (let x = 0; x < w * 2; x++) { const a = ((h * 2 - 1 - y) * w * 2 + x) * 4, b = (y * w * 2 + x) * 4, al = buf[a + 3] / 255 || 1; for (let q = 0; q < 3; q++) im.data[b + q] = Math.pow(Math.min(1, buf[a + q] / 255 / al), 1 / 2.2) * 255; im.data[b + 3] = buf[a + 3]; }
    g2.putImageData(im, 0, 0); g.clearRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(c2, 0, 0, w, h);
    out[id] = cv.toDataURL('image/png');
  }
  renderer.setRenderTarget(prt); renderer.setClearColor(cc, pa); rt.dispose();
  return out;
}
