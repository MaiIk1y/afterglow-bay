// 车辆模型（写实风格）：
// 车身按车型的侧面轮廓线（顶线、腰线、底线）和俯视宽度放样成光滑曲面，带轮拱、A/B/C 柱、门缝、包边；
// 车窗单独做成半透明玻璃，能看到车里的座椅和人；再加灯组、格栅、后视镜、车牌等细节。
// 轮胎和轮毂是另一套实例化网格（几种轮毂样式），车底有一块柔和的接触阴影。
// 车漆用带清漆层的物理材质；每辆车一份材质实例（共用着色器），颜色、刹车灯、车灯、烧毁程度都是 uniform。
// 轿车（流明、出租车、警车）用 Blender 脚本建好的车身（js/models/sedan.js，见 tools/blender/），近处精细、远处简化两级。
import { U, hallLit } from './materials.js';
import SEDAN from './models/sedan.js';
import HATCH from './models/hatch.js';
import SUV from './models/suv.js';
import MUSCLE from './models/muscle.js';
import PICKUP from './models/pickup.js';
import VAN from './models/van.js';
import SPORTS from './models/sports.js';
import GT from './models/gt.js';
import SUPER from './models/super.js';
import ROADSTER from './models/roadster.js';
import LIMO from './models/limo.js';
import BOXY from './models/boxy.js';
import HYPER from './models/hyper.js';
import CABRIO from './models/cabrio.js';
const T = window.THREE;

const lin = h => new T.Color(h).convertSRGBToLinear();
const rgb = h => { const c = lin(h); return [c.r, c.g, c.b]; };

// 材质记录：线性颜色 c + m = [粗糙度, 金属度, 发光类型, 车漆遮罩]
// 发光类型：1 大灯 2 尾灯/刹车灯 3 转向灯 4 玻璃 5 出租车顶灯
const MT = {
  paint: { c: [1, 1, 1], m: [0.4, 0, 0, 1] },
  glass: { c: rgb(0x0b0f13), m: [0.03, 0, 4, 0] },
  trim: { c: rgb(0x151618), m: [0.55, 0, 0, 0] },
  under: { c: rgb(0x0b0b0c), m: [0.92, 0, 0, 0] },
  well: { c: rgb(0x060606), m: [0.95, 0, 0, 0] },
  seam: { c: rgb(0x030303), m: [0.9, 0, 6, 0] }, // 6 = 分缝线（着色器里按距离淡化）
  chrome: { c: rgb(0xdfe1e4), m: [0.1, 1, 0, 0] },
  head: { c: rgb(0xd0d5da), m: [0.06, 0.85, 1, 0] },
  tail: { c: rgb(0x700907), m: [0.12, 0, 2, 0] },
  amber: { c: rgb(0xc86a10), m: [0.15, 0, 3, 0] },
  plate: { c: rgb(0xe9e7df), m: [0.45, 0, 0, 0] },
  grille: { c: rgb(0x0c0d0e), m: [0.4, 0.5, 0, 0] },
  seat: { c: rgb(0x1f1d1c), m: [0.78, 0, 0, 0] },
  dash: { c: rgb(0x111213), m: [0.65, 0, 0, 0] },
  cover: { c: rgb(0x17181a), m: [0.7, 0, 0, 0] },
  stripe: { c: rgb(0xf1efe8), m: [0.35, 0, 0, 0] },
  navy: { c: rgb(0x14305e), m: [0.3, 0.35, 0, 0] },
  sign: { c: rgb(0xfff3c4), m: [0.4, 0, 5, 0] },
  steel: { c: rgb(0x7c8186), m: [0.35, 1, 0, 0] },
  leather: { c: rgb(0x7a4a2c), m: [0.6, 0, 0, 0] },
  gloss: { c: rgb(0x060708), m: [0.15, 0, 0, 0] },
  lens: { c: rgb(0xb8bcc0), m: [0.08, 0.7, 0, 0] },
};

// 单调三次插值（不会过冲）：pts = [[u, y], ...]
function mono(pts) {
  const n = pts.length, xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return x => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

// ---------- 车型的外形参数 ----------
// u 是沿车长的位置（-0.5 车尾 … 0.5 车头），高度单位米
// top 顶线（引擎盖、风挡、车顶、后窗、行李箱），belt 腰线（车窗下沿 / 引擎盖边）
// gh = [后窗下沿, 车顶后沿, 车顶前沿, 风挡下沿]；sw 侧窗范围；pillars 侧窗中间的立柱；seams 门缝
export const STYLES = {
  // 豪车（只有 Blender 车身，没有代码拼的老车身）：wr 轮胎半径，rim 轮毂样式
  limo: { wr: 0.385, rim: 'lux' },
  boxy: { wr: 0.42, rim: 'block' },
  hyper: { wr: 0.352, rim: 'aero' },
  cabrio: { wr: 0.368, rim: 'lux' },
  hatch: {
    clr: 0.16, wr: 0.31, tw: 0.2, axles: [-0.31, 0.33], tumble: 0.78, rim: 'multi',
    top: [[-0.5, 0.84], [-0.485, 1.02], [-0.465, 1.28], [-0.44, 1.41], [-0.38, 1.48], [-0.1, 1.49], [0.02, 1.46], [0.08, 1.4], [0.22, 1.02], [0.32, 0.95], [0.44, 0.87], [0.49, 0.77], [0.5, 0.66]],
    belt: [[-0.5, 0.8], [-0.475, 0.97], [-0.43, 1.0], [0.0, 0.97], [0.22, 0.95], [0.32, 0.91], [0.44, 0.84], [0.49, 0.75], [0.5, 0.64]],
    gh: [-0.47, -0.42, 0.06, 0.22], sw: [-0.44, 0.22], pillars: [-0.1], seams: [0.235, -0.1, -0.33],
    nose: [0.1, 0.14], tail: [0.06, 0.08], endBot: [0.3, 0.26],
    seat: [0.34, 0.55, -0.04], rear: true, hl: [0.62, 0.44, 0.9, 0.12], tl: [0.6, 0.6, 0.97, 0.16], grille: [0.38, 0.32, 0.1],
  },
  sedan: {
    clr: 0.17, wr: 0.33, tw: 0.22, axles: [-0.3, 0.31], tumble: 0.76, rim: 'alloy',
    top: [[-0.5, 0.78], [-0.49, 0.95], [-0.45, 1.03], [-0.36, 1.06], [-0.27, 1.08], [-0.17, 1.37], [-0.1, 1.45], [0.04, 1.45], [0.1, 1.41], [0.26, 1.04], [0.36, 0.96], [0.46, 0.89], [0.495, 0.8], [0.5, 0.66]],
    belt: [[-0.5, 0.76], [-0.48, 0.93], [-0.4, 1.0], [-0.27, 1.02], [0.0, 1.0], [0.26, 0.98], [0.36, 0.93], [0.46, 0.86], [0.495, 0.77], [0.5, 0.64]],
    gh: [-0.27, -0.13, 0.08, 0.26], sw: [-0.21, 0.26], pillars: [-0.03], seams: [0.27, -0.03, -0.25],
    nose: [0.1, 0.12], tail: [0.08, 0.1], endBot: [0.3, 0.26],
    seat: [0.37, 0.5, -0.12], rear: true, hl: [0.66, 0.46, 0.92, 0.11], tl: [0.7, 0.52, 0.96, 0.12], grille: [0.42, 0.36, 0.12],
  },
  sports: {
    clr: 0.13, wr: 0.34, tw: 0.26, axles: [-0.3, 0.32], tumble: 0.7, rim: 'sport',
    top: [[-0.5, 0.76], [-0.49, 0.92], [-0.45, 0.98], [-0.38, 1.02], [-0.28, 1.1], [-0.14, 1.24], [-0.04, 1.27], [0.04, 1.25], [0.2, 0.92], [0.3, 0.84], [0.42, 0.74], [0.49, 0.62], [0.5, 0.52]],
    belt: [[-0.5, 0.74], [-0.48, 0.9], [-0.4, 0.96], [-0.28, 0.95], [0.0, 0.88], [0.2, 0.84], [0.32, 0.8], [0.42, 0.71], [0.49, 0.6], [0.5, 0.5]],
    gh: [-0.36, -0.12, 0.02, 0.2], sw: [-0.24, 0.2], pillars: [], seams: [0.205, -0.13],
    nose: [0.12, 0.16], tail: [0.08, 0.1], endBot: [0.26, 0.2],
    seat: [0.38, 0.42, -0.1], rear: false, hl: [0.64, 0.5, 0.94, 0.08], tl: [0.72, 0.1, 0.97, 0.06], grille: [0.3, 0.5, 0.12], spoiler: true,
  },
  muscle: {
    clr: 0.16, wr: 0.35, tw: 0.27, axles: [-0.3, 0.31], tumble: 0.74, rim: 'sport',
    top: [[-0.5, 0.86], [-0.49, 0.98], [-0.45, 1.03], [-0.34, 1.05], [-0.26, 1.07], [-0.17, 1.3], [-0.1, 1.36], [0.0, 1.35], [0.05, 1.31], [0.16, 1.05], [0.3, 1.0], [0.45, 0.98], [0.49, 0.93], [0.5, 0.8]],
    belt: [[-0.5, 0.84], [-0.47, 0.96], [-0.3, 1.0], [0.0, 1.0], [0.16, 0.99], [0.45, 0.95], [0.49, 0.89], [0.5, 0.78]],
    gh: [-0.26, -0.13, 0.03, 0.16], sw: [-0.2, 0.16], pillars: [], seams: [0.17, -0.16],
    nose: [0.05, 0.06], tail: [0.05, 0.06], endBot: [0.34, 0.3],
    seat: [0.38, 0.48, -0.08], rear: false, hl: [0.62, 0.6, 0.9, 0.12], tl: [0.62, 0.3, 0.95, 0.1], grille: [0.55, 0.6, 0.18], stripes: true, scoop: true,
  },
  pickup: {
    clr: 0.3, wr: 0.4, tw: 0.27, axles: [-0.33, 0.3], tumble: 0.88, rim: 'steel', clad: true, bed: -0.126, cabBack: -0.1225,
    top: [[-0.5, 1.26], [-0.1275, 1.28], [-0.1225, 1.84], [0.1, 1.84], [0.15, 1.8], [0.28, 1.3], [0.46, 1.24], [0.495, 1.17], [0.5, 1.02]],
    belt: [[-0.5, 1.24], [-0.1275, 1.26], [-0.1225, 1.27], [0.28, 1.27], [0.46, 1.2], [0.495, 1.13], [0.5, 1.0]],
    gh: [-0.124, -0.124, 0.13, 0.28], sw: [-0.118, 0.28], pillars: [], seams: [0.29, -0.1, -0.135],
    nose: [0.05, 0.06], tail: [0.03, 0.04], endBot: [0.48, 0.42],
    seat: [0.4, 0.82, 0.1], rear: false, hl: [0.66, 0.52, 0.9, 0.16], tl: [0.62, 0.84, 0.97, 0.3], grille: [0.56, 0.5, 0.26],
  },
  van: {
    clr: 0.22, wr: 0.36, tw: 0.24, axles: [-0.3, 0.34], tumble: 0.95, rim: 'steel', clad: true,
    top: [[-0.5, 2.2], [-0.485, 2.27], [0.17, 2.28], [0.23, 2.2], [0.38, 1.34], [0.46, 1.2], [0.495, 1.1], [0.5, 0.92]],
    belt: [[-0.5, 2.17], [-0.485, 2.24], [0.19, 2.25], [0.2, 1.27], [0.38, 1.24], [0.46, 1.14], [0.495, 1.05], [0.5, 0.9]],
    gh: [-0.5, -0.5, 0.22, 0.38], sw: [0.205, 0.38], pillars: [], seams: [0.39, 0.205, 0.0, -0.18],
    nose: [0.05, 0.08], tail: [0.02, 0.03], endBot: [0.4, 0.36],
    seat: [0.42, 0.95, 0.27], rear: false, hl: [0.72, 0.5, 0.9, 0.14], tl: [0.5, 0.86, 0.98, 0.5], grille: [0.5, 0.44, 0.22], vanRear: true,
  },
  super: {
    clr: 0.11, wr: 0.34, tw: 0.3, axles: [-0.3, 0.31], tumble: 0.64, rim: 'sport',
    top: [[-0.5, 0.8], [-0.49, 0.94], [-0.44, 1.0], [-0.3, 1.03], [-0.2, 1.08], [-0.08, 1.15], [0.0, 1.16], [0.06, 1.13], [0.24, 0.82], [0.34, 0.72], [0.44, 0.62], [0.49, 0.5], [0.5, 0.42]],
    belt: [[-0.5, 0.78], [-0.47, 0.92], [-0.35, 0.98], [-0.2, 0.92], [0.0, 0.82], [0.24, 0.76], [0.34, 0.68], [0.44, 0.58], [0.49, 0.47], [0.5, 0.4]],
    gh: [-0.2, -0.1, 0.03, 0.24], sw: [-0.17, 0.24], pillars: [], seams: [0.245, -0.14],
    nose: [0.14, 0.2], tail: [0.08, 0.1], endBot: [0.24, 0.16],
    seat: [0.4, 0.36, -0.05], rear: false, hl: [0.7, 0.56, 0.95, 0.06], tl: [0.74, 0.08, 0.97, 0.05], grille: [0.25, 0.6, 0.14], intake: [-0.24, -0.15], spoiler: true, diffuser: true,
  },
  gt: {
    clr: 0.13, wr: 0.35, tw: 0.27, axles: [-0.31, 0.31], tumble: 0.7, rim: 'alloy',
    top: [[-0.5, 0.8], [-0.49, 0.95], [-0.45, 1.0], [-0.36, 1.02], [-0.27, 1.07], [-0.15, 1.24], [-0.08, 1.3], [0.0, 1.29], [0.05, 1.25], [0.15, 0.95], [0.28, 0.88], [0.42, 0.79], [0.49, 0.66], [0.5, 0.56]],
    belt: [[-0.5, 0.78], [-0.48, 0.93], [-0.38, 0.99], [-0.27, 0.98], [0.0, 0.93], [0.15, 0.9], [0.28, 0.85], [0.42, 0.76], [0.49, 0.64], [0.5, 0.54]],
    gh: [-0.33, -0.12, 0.03, 0.15], sw: [-0.22, 0.15], pillars: [], seams: [0.155, -0.15],
    nose: [0.12, 0.16], tail: [0.08, 0.1], endBot: [0.26, 0.2],
    seat: [0.38, 0.42, -0.12], rear: false, hl: [0.66, 0.52, 0.93, 0.07], tl: [0.7, 0.42, 0.97, 0.07], grille: [0.36, 0.4, 0.14],
  },
  roadster: {
    clr: 0.13, wr: 0.32, tw: 0.24, axles: [-0.31, 0.33], tumble: 0.7, rim: 'alloy', open: [-0.17, 0.08],
    top: [[-0.5, 0.8], [-0.49, 0.93], [-0.42, 0.97], [-0.2, 0.96], [0.08, 0.93], [0.3, 0.86], [0.44, 0.76], [0.49, 0.64], [0.5, 0.54]],
    belt: [[-0.5, 0.78], [-0.48, 0.91], [-0.42, 0.94], [-0.2, 0.92], [0.08, 0.89], [0.3, 0.83], [0.44, 0.73], [0.49, 0.62], [0.5, 0.52]],
    gh: null, sw: null, pillars: [], seams: [0.1, -0.15],
    nose: [0.12, 0.16], tail: [0.08, 0.1], endBot: [0.26, 0.2],
    seat: [0.36, 0.42, -0.06], rear: false, hl: [0.64, 0.5, 0.92, 0.08], tl: [0.66, 0.5, 0.96, 0.08], grille: [0.4, 0.34, 0.12],
  },
  suv: {
    clr: 0.25, wr: 0.38, tw: 0.25, axles: [-0.3, 0.31], tumble: 0.84, rim: 'alloy', clad: true, rails: true,
    top: [[-0.5, 1.05], [-0.49, 1.28], [-0.47, 1.55], [-0.44, 1.7], [-0.38, 1.74], [0.08, 1.75], [0.14, 1.72], [0.28, 1.24], [0.4, 1.17], [0.47, 1.1], [0.495, 1.0], [0.5, 0.86]],
    belt: [[-0.5, 1.03], [-0.48, 1.2], [-0.44, 1.22], [0.28, 1.17], [0.4, 1.13], [0.47, 1.06], [0.495, 0.97], [0.5, 0.84]],
    gh: [-0.47, -0.43, 0.13, 0.28], sw: [-0.42, 0.28], pillars: [-0.25, 0.0], seams: [0.29, 0.0, -0.24],
    nose: [0.08, 0.1], tail: [0.05, 0.06], endBot: [0.42, 0.38],
    seat: [0.38, 0.72, -0.02], rear: true, hl: [0.68, 0.48, 0.92, 0.12], tl: [0.72, 0.62, 0.98, 0.22], grille: [0.5, 0.42, 0.2],
  },
};

// ---------- 网格拼装 ----------
const _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _s = new T.Vector3(), _p = new T.Vector3(), _v = new T.Vector3(), _n3 = new T.Matrix3();
const BOX = new T.BoxGeometry(1, 1, 1).toNonIndexed();
const CYL = new T.CylinderGeometry(1, 1, 1, 16).toNonIndexed();
const CYL8 = new T.CylinderGeometry(1, 1, 1, 8).toNonIndexed();
const TORUS = new T.TorusGeometry(1, 0.13, 6, 18).toNonIndexed();
// 圆角盒：细分的方盒，把角上的点推到圆角上（后视镜、顶灯、尾翼用）
const RBOX = (() => {
  const g = new T.BoxGeometry(1, 1, 1, 6, 6, 6).toNonIndexed();
  const P = g.attributes.position, N = g.attributes.normal, r = 0.34, c = 0.5 - r;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const cx = Math.max(-c, Math.min(c, x)), cy = Math.max(-c, Math.min(c, y)), cz = Math.max(-c, Math.min(c, z));
    let dx = x - cx, dy = y - cy, dz = z - cz;
    const l = Math.hypot(dx, dy, dz) || 1;
    dx /= l; dy /= l; dz /= l;
    P.setXYZ(i, cx + dx * r, cy + dy * r, cz + dz * r);
    N.setXYZ(i, dx, dy, dz);
  }
  return g;
})();
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

class PB {
  constructor() { this.P = []; this.N = []; this.C = []; this.A = []; }
  v(p, n, mt) {
    this.P.push(p[0], p[1], p[2]); this.N.push(n[0], n[1], n[2]);
    this.C.push(mt.c[0], mt.c[1], mt.c[2]); this.A.push(mt.m[0], mt.m[1], mt.m[2], mt.m[3]);
  }
  // 三角形：out 是期望的朝外方向，绕序不对就翻过来
  tri(a, b, c, na, nb, nc, mt, out) {
    const f = cross(sub(b, a), sub(c, a));
    if (dot(f, out) < 0) { this.v(a, na, mt); this.v(c, nc, mt); this.v(b, nb, mt); }
    else { this.v(a, na, mt); this.v(b, nb, mt); this.v(c, nc, mt); }
  }
  quad(a, b, c, d, na, nb, nc, nd, mt) {
    const out = [na[0] + nb[0] + nc[0] + nd[0], na[1] + nb[1] + nc[1] + nd[1], na[2] + nb[2] + nc[2] + nd[2]];
    this.tri(a, b, c, na, nb, nc, mt, out);
    this.tri(a, c, d, na, nc, nd, mt, out);
  }
  geo(g, m4, mt) {
    const pos = g.attributes.position, nrm = g.attributes.normal;
    _n3.getNormalMatrix(m4);
    for (let i = 0; i < pos.count; i++) {
      _v.fromBufferAttribute(pos, i).applyMatrix4(m4);
      const p = [_v.x, _v.y, _v.z];
      _v.fromBufferAttribute(nrm, i).applyMatrix3(_n3).normalize();
      this.v(p, [_v.x, _v.y, _v.z], mt);
    }
    return this;
  }
  put(g, x, y, z, sx, sy, sz, mt, ry = 0, rx = 0, rz = 0) {
    _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s);
    return this.geo(g, _m, mt);
  }
  box(x, y, z, sx, sy, sz, mt, ry = 0, rx = 0, rz = 0) { return this.put(BOX, x, y, z, sx, sy, sz, mt, ry, rx, rz); }
  rbox(x, y, z, sx, sy, sz, mt, ry = 0, rx = 0, rz = 0) { return this.put(RBOX, x, y, z, sx, sy, sz, mt, ry, rx, rz); }
  // 把另一个拼装器的内容沿 x 镜像后加进来（左右对称的部分只做一半）
  mirrorFrom(o) {
    for (let i = 0; i < o.P.length / 3; i += 3) {
      for (const k of [i, i + 2, i + 1]) {
        this.P.push(-o.P[k * 3], o.P[k * 3 + 1], o.P[k * 3 + 2]);
        this.N.push(-o.N[k * 3], o.N[k * 3 + 1], o.N[k * 3 + 2]);
        this.C.push(o.C[k * 3], o.C[k * 3 + 1], o.C[k * 3 + 2]);
        this.A.push(o.A[k * 4], o.A[k * 4 + 1], o.A[k * 4 + 2], o.A[k * 4 + 3]);
      }
    }
    return this;
  }
  append(o) { this.P.push(...o.P); this.N.push(...o.N); this.C.push(...o.C); this.A.push(...o.A); return this; }
  build() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.N, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.C, 3));
    g.setAttribute('aM', new T.Float32BufferAttribute(this.A, 4));
    g.computeBoundingSphere();
    return g;
  }
}

// ---------- 车身放样 ----------
// 每个截面（站位）右半边 10 个点：0 车底中线 1 车底边 2 门槛 3 车身最宽处 4 肩线下 5 腰线 6 车顶边 7 柱内沿 8 车顶 9 车顶中线
function buildModel(type, t) {
  const st = STYLES[t.style];
  const L = t.len, W = t.wid, HW = W / 2;
  const top = mono(st.top), belt = mono(st.belt);
  const gh = st.gh;
  // 车顶/风挡系数：0 = 没有车顶（引擎盖、行李箱），1 = 完整车顶；风挡和后窗那段线性过渡
  const gAt = u => {
    if (!gh) return 0;
    const [rb, rr, rf, wb] = gh;
    if (u <= rb || u >= wb) return 0;
    if (u < rr) return rr - rb < 1e-4 ? 1 : (u - rb) / (rr - rb);
    if (u > rf) return (wb - u) / (wb - rf);
    return 1;
  };
  const plan = u => {
    let k = 1;
    const [nF, cF] = st.nose, [nR, cR] = st.tail;
    if (u > 0.5 - nF) k -= cF * Math.pow((u - (0.5 - nF)) / nF, 2.2);
    if (u < -0.5 + nR) k -= cR * Math.pow((-0.5 + nR - u) / nR, 2.2);
    return k;
  };
  const archR = st.wr + 0.07;
  const archAt = u => {
    let a = -1;
    for (const ua of st.axles) {
      const dz = (u - ua) * L;
      if (Math.abs(dz) < archR) a = Math.max(a, st.wr + Math.sqrt(archR * archR - dz * dz));
    }
    return a;
  };
  const botAt = u => {
    const e = u > 0 ? st.endBot[1] : st.endBot[0];
    const k = Math.min(1, Math.max(0, (Math.abs(u) - 0.4) / 0.1));
    return st.clr + (e - st.clr) * k * k * (3 - 2 * k);
  };
  // 站位：关键点 + 均匀填充 + 轮拱加密 + 门缝成对
  const us = new Set();
  const addU = u => us.add(Math.round(Math.min(0.5, Math.max(-0.5, u)) * 20000) / 20000);
  for (let u = -0.5; u <= 0.5001; u += 0.025) addU(u);
  for (const p of st.top) addU(p[0]);
  for (const p of st.belt) addU(p[0]);
  if (gh) gh.forEach(addU);
  if (st.sw) st.sw.forEach(addU);
  const pw = 0.05 / L;
  for (const p of st.pillars) { addU(p - pw); addU(p + pw); }
  const seamW = 0.006 / L;
  for (const s of st.seams) { addU(s - seamW); addU(s + seamW); }
  if (st.intake) st.intake.forEach(addU);
  if (st.open) st.open.forEach(addU);
  if (st.bed != null) { addU(st.bed); addU(st.bed - 0.004); }
  for (const ua of st.axles) for (let k = 0; k <= 12; k++) addU(ua + (Math.cos((k / 12) * Math.PI) * (archR - 0.002)) / L);
  for (const ua of st.axles) { addU(ua - archR / L - 0.0015); addU(ua + archR / L + 0.0015); }
  const U_ = [...us].sort((a, b) => a - b).filter((u, i, a) => i === 0 || u - a[i - 1] > 0.0004);

  const rows = U_.map(u => {
    const hw = HW * plan(u);
    const yb = botAt(u), arch = archAt(u), isArch = arch > yb + 0.01;
    const ya = Math.max(yb, arch);
    let yBelt = belt(u), yTop = Math.max(top(u), yBelt + 0.02);
    const g = gAt(u);
    const y3 = Math.max(yb + (yBelt - yb) * 0.42, ya + 0.05);
    const y4 = Math.max(yb + (yBelt - yb) * 0.86, y3 + 0.03);
    yBelt = Math.max(yBelt, y4 + 0.02);
    yTop = Math.max(yTop, yBelt + 0.02);
    const x6 = hw * (0.93 + (st.tumble - 0.93) * g);
    const y6 = yBelt + (yTop - yBelt) * 0.3 + (yTop - 0.07 - (yBelt + (yTop - yBelt) * 0.3)) * g;
    const x7 = x6 - 0.07 - 0.02 * (1 - g);
    const y7 = Math.max(y6, yTop - 0.03 - (yTop - yBelt) * 0.25 * (1 - g));
    const P = [
      [0, yb, 0],
      isArch ? [hw * 0.6, ya, 0] : [hw * 0.84, yb, 0],
      isArch ? [hw * 0.98, ya + 0.02, 0] : [hw * 0.97, yb + 0.06, 0],
      [hw, y3, 0],
      [hw * 0.985, y4, 0],
      [hw * 0.95, yBelt, 0],
      [x6, y6, 0],
      [x7, y7, 0],
      [x7 * 0.38, yTop - 0.01, 0],
      [0, yTop, 0],
    ];
    const z = u * L;
    for (const p of P) p[2] = z;
    return { u, z, P, isArch, g, yBelt, yTop, yb, hw };
  });
  const NS = rows.length;
  // 取点：j = -1 是第 1 行的镜像，j = 10 是第 8 行的镜像（中线两侧对称，算法线时不出折痕）
  const pt = (i, j) => {
    if (j === -1) { const p = rows[i].P[1]; return [-p[0], p[1], p[2]]; }
    if (j === 10) { const p = rows[i].P[8]; return [-p[0], p[1], p[2]]; }
    return rows[i].P[j];
  };
  // 法线按带分开算：车底 0-1、车身 1-5、侧窗 5-6、车顶 6-9，带与带之间是硬折线
  const BANDS = [[0, 1], [1, 5], [5, 6], [6, 9]];
  const bandOf = jr => (jr === 0 ? 0 : jr <= 4 ? 1 : jr === 5 ? 2 : 3);
  const nCache = new Map();
  const nrm = (i, j, b) => {
    const key = i * 100 + j * 10 + b;
    if (nCache.has(key)) return nCache.get(key);
    const [b0, b1] = BANDS[b];
    const jm = j > b0 ? j - 1 : j === 0 ? -1 : j;
    const jp = j < b1 ? j + 1 : j === 9 ? 10 : j;
    const im = Math.max(0, i - 1), ip = Math.min(NS - 1, i + 1);
    const dU = sub(pt(ip, j), pt(im, j)), dJ = sub(pt(i, jp), pt(i, jm));
    let n = norm(cross(dU, dJ));
    const o = b === 0 ? [0.2, -1, 0] : b === 3 ? [0.3, 1, 0] : [1, 0, 0];
    if (dot(n, o) < 0) n = [-n[0], -n[1], -n[2]];
    nCache.set(key, n);
    return n;
  };

  const inR = (u, a, b) => u > a && u < b;
  const pillarAt = u => st.pillars.some(p => Math.abs(u - p) < pw);
  const seamAt = (ua, ub) => ub - ua < 2.2 * seamW && st.seams.some(s => Math.abs((ua + ub) / 2 - s) < seamW * 1.5);
  const police = t.police, muscle = st.stripes;
  // 每块面片的材质（null = 不画，比如敞篷车的座舱开口）
  const matAt = (ra, rb, jr) => {
    const um = (ra.u + rb.u) / 2;
    const arch = ra.isArch && rb.isArch;
    if (jr === 0) return arch ? MT.well : MT.under;
    if (jr === 1) return arch ? MT.well : st.clad ? MT.trim : MT.paint;
    if (seamAt(ra.u, rb.u) && jr <= 5) return MT.seam;
    if (jr <= 4) {
      if (st.intake && jr === 3 && inR(um, st.intake[0], st.intake[1])) return MT.grille;
      if (jr === 2 && st.clad && arch) return MT.trim;
      if (police && jr >= 2 && jr <= 3 && inR(um, -0.25, 0.27)) return MT.navy;
      if (jr === 4 && um > 0.5 - 0.035 && st.hl) return MT.head;
      if (jr === 4 && um < -0.5 + 0.03 && st.tl && !st.vanRear) return MT.tail;
      return MT.paint;
    }
    if (jr === 5) {
      if (st.sw && inR(um, st.sw[0], st.sw[1]) && ra.g > 0.02 && rb.g > 0.02) return pillarAt(um) ? MT.trim : MT.glass;
      if (um > 0.5 - 0.03 && st.hl && ra.g === 0) return MT.head;
      return MT.paint;
    }
    if (jr === 6) return MT.paint;
    // 车顶带
    if (st.open && inR(um, st.open[0], st.open[1])) return null;
    if (gh && (inR(um, gh[2], gh[3]) || inR(um, gh[0], gh[1]))) return MT.glass;
    if (st.bed != null && um < st.bed) return MT.cover;
    if (muscle && jr === 8) return MT.stripe;
    return MT.paint;
  };

  const H = new PB(), G = new PB();   // 半边车身、半边玻璃
  for (let i = 0; i < NS - 1; i++) {
    const ra = rows[i], rb = rows[i + 1];
    for (let jr = 0; jr < 9; jr++) {
      const mt = matAt(ra, rb, jr);
      if (!mt) continue;
      const b = bandOf(jr);
      const tgt = mt === MT.glass ? G : H;
      tgt.quad(pt(i, jr), pt(i + 1, jr), pt(i + 1, jr + 1), pt(i, jr + 1), nrm(i, jr, b), nrm(i + 1, jr, b), nrm(i + 1, jr + 1, b), nrm(i, jr + 1, b), mt);
    }
  }
  // 车头、车尾的端面（平的，灯和格栅贴在上面）
  for (const [i, dir] of [[0, -1], [NS - 1, 1]]) {
    const r = rows[i];
    let cy = 0;
    for (const p of r.P) cy += p[1];
    const c = [0, cy / r.P.length, r.z], n = [0, 0, dir];
    for (let j = 0; j < 9; j++) H.tri(c, r.P[j], r.P[j + 1], n, n, n, MT.paint, n);
  }

  // ---------- 细节（左右对称的放进半边） ----------
  const end = dir => rows[dir > 0 ? NS - 1 : 0];
  const ef = end(1), er = end(-1);
  const capY = (r, f) => r.yb + (r.yTop - r.yb) * f;
  const zF = ef.z, zR = er.z;
  // 大灯：[高度位置, 内沿, 外沿, 高]
  if (st.hl) {
    const [fy, x0, x1, h] = st.hl, y = capY(ef, fy), hw = ef.hw * 0.97;
    H.box(hw * (x0 + x1) / 2, y, zF + 0.012, hw * (x1 - x0), h, 0.03, MT.head);
    H.box(hw * (x1 - 0.06), y - h * 0.5 - 0.035, zF + 0.012, hw * 0.12, 0.05, 0.03, MT.amber);
  }
  if (st.tl) {
    const [fy, x0, x1, h] = st.tl, y = capY(er, fy), hw = er.hw * 0.97;
    if (st.vanRear) {
      H.box(hw * 0.92, y, zR - 0.012, hw * 0.12, h, 0.03, MT.tail);
    } else {
      H.box(hw * (x0 + x1) / 2, y, zR - 0.012, hw * (x1 - x0), h, 0.03, MT.tail);
      H.box(hw * (x0 + 0.06), y - h * 0.5 - 0.03, zR - 0.012, hw * 0.12, 0.04, 0.03, MT.chrome);
    }
  }
  // 后视镜
  if (gh || st.open) {
    const um = gh ? gh[3] - 0.015 : st.open[1] + 0.01;
    const r = rows.reduce((a, b) => (Math.abs(b.u - um) < Math.abs(a.u - um) ? b : a));
    const mx = r.hw * 0.95 + 0.1, my = r.yBelt + 0.08, mz = um * L;
    H.rbox(mx, my, mz, 0.21, 0.12, 0.11, MT.paint, 0.12);
    H.box(mx - 0.004, my, mz - 0.056, 0.17, 0.09, 0.01, MT.chrome, 0.12);
    H.box(mx - 0.1, my - 0.035, mz + 0.01, 0.07, 0.035, 0.07, MT.trim);
  }
  // 门把手
  for (const s of st.seams.slice(0, 3)) {
    if (s > 0.35 || s < -0.4) continue;
    const r = rows.reduce((a, b) => (Math.abs(b.u - (s - 0.03)) < Math.abs(a.u - (s - 0.03)) ? b : a));
    if (r.isArch) continue;
    H.box(r.hw * 0.99 + 0.004, r.yBelt - 0.09, (s - 0.035) * L, 0.02, 0.03, 0.13, MT.trim);
  }
  // 扰流板
  if (st.spoiler) {
    const y = er.yTop + 0.02;
    H.rbox(er.hw * 0.42, y + 0.08, zR + 0.12, er.hw * 0.84, 0.035, 0.22, MT.paint);
    H.box(er.hw * 0.62, y + 0.02, zR + 0.16, 0.04, 0.1, 0.08, MT.trim);
  }
  // 车顶行李架
  if (st.rails && gh) {
    const z0 = gh[1] * L + 0.1, z1 = gh[2] * L - 0.05, r = rows.find(x => x.g === 1) || rows[NS >> 1];
    H.box(r.hw * st.tumble * 0.86, r.yTop + 0.035, (z0 + z1) / 2, 0.05, 0.05, z1 - z0, MT.trim);
  }
  // 敞篷车：防滚护杆后面的两个鼓包
  if (st.open) {
    const zb = st.open[0] * L - 0.05, r = rows.reduce((a, b) => (Math.abs(b.u - st.open[0]) < Math.abs(a.u - st.open[0]) ? b : a));
    H.rbox(st.seat[0], r.yTop + 0.02, zb - 0.12, 0.34, 0.16, 0.62, MT.paint, 0, -0.12);
  }
  // 引擎盖进气口（肌肉车）
  if (st.scoop) {
    const r = rows.reduce((a, b) => (Math.abs(b.u - 0.3) < Math.abs(a.u - 0.3) ? b : a));
    H.rbox(0.0001, r.yTop + 0.025, 0.3 * L, 0.6, 0.085, 0.8, MT.paint, 0, -0.035);
    H.box(0.0001, r.yTop + 0.035, 0.3 * L + 0.405, 0.46, 0.05, 0.02, MT.grille);
  }

  // ---------- 内饰（透过玻璃能看见） ----------
  const hasCabin = gh || st.open;
  let seat = null;
  if (hasCabin) {
    const [sx, sy, sz] = st.seat;
    const fz = (gh ? gh[3] : st.open[1]) * L;           // 风挡下沿
    const bz = (gh ? Math.max(gh[0], st.rear ? -0.3 : gh[1]) : st.open[0]) * L - 0.05;
    const rIn = rows.reduce((a, b) => (Math.abs(b.u - sz / L) < Math.abs(a.u - sz / L) ? b : a));
    const xin = rIn.hw * 0.86, yf = st.clr + 0.16, yb_ = rIn.yBelt;
    // 地板、内侧墙、后隔板、顶棚
    H.box(xin / 2, yf, (fz + bz) / 2, xin, 0.04, fz - bz, MT.dash);
    H.box(xin + 0.01, (yf + yb_) / 2, (fz + bz) / 2, 0.02, yb_ - yf, fz - bz, MT.seat);
    H.box(xin / 2, (yf + yb_) / 2 + 0.05, bz, xin, yb_ - yf + 0.1, 0.03, MT.seat);
    if (gh) {
      const rr = rows.find(x => x.g === 1);
      if (rr) H.box(xin / 2, rr.yTop - 0.08, (gh[1] + gh[2]) * L / 2, xin, 0.02, (gh[2] - gh[1]) * L, MT.seat);
    }
    // 仪表台
    H.box(xin / 2, yb_ - 0.08, fz - 0.16, xin, 0.2, 0.32, MT.dash);
    // 前排座椅、后排长椅
    const seatAt = (x, z, hy) => {
      H.box(x, hy - 0.08, z + 0.12, 0.46, 0.12, 0.48, MT.seat);
      H.box(x, hy + 0.27, z - 0.13, 0.46, 0.6, 0.12, MT.seat, 0, -0.22);
      H.box(x, hy + 0.66, z - 0.22, 0.24, 0.18, 0.1, MT.seat, 0, -0.22);
    };
    seatAt(sx, sz, sy);
    if (st.rear) seatAt(sx, sz - 0.88, sy + 0.04);
    seat = { x: sx, y: sy, z: sz };
  }

  // ---------- 合并左右，再加不对称的部分 ----------
  const body = new PB().append(H).mirrorFrom(H);
  const glass = new PB().append(G).mirrorFrom(G);
  if (hasCabin) {
    // 方向盘（驾驶座在 +x 一侧）
    const [sx, sy, sz] = st.seat, fz = (gh ? gh[3] : st.open[1]) * L;
    body.put(TORUS, sx, sy + 0.38, Math.min(sz + 0.42, fz - 0.3), 0.19, 0.19, 0.19, MT.dash, 0, -1.1);
  }
  // 车头：格栅、下进气口、车牌
  if (st.grille) {
    const [fy, gw, gh_] = st.grille, y = capY(ef, fy);
    body.box(0, y, zF + 0.012, ef.hw * 2 * gw, gh_, 0.03, MT.grille);
    body.box(0, capY(ef, 0.14), zF + 0.01, ef.hw * 1.3, 0.09, 0.03, MT.trim);
    body.box(0, capY(ef, 0.3), zF + 0.016, 0.5, 0.11, 0.02, MT.plate);
  }
  body.box(0, capY(er, st.vanRear ? 0.3 : 0.42), zR - 0.016, 0.5, 0.12, 0.02, MT.plate);
  if (st.clad) {
    body.box(0, capY(ef, 0.1), zF + 0.02, ef.hw * 1.96, 0.2, 0.05, MT.trim);
    body.box(0, capY(er, 0.1), zR - 0.02, er.hw * 1.96, 0.2, 0.05, MT.trim);
  }
  if (st.diffuser) body.box(0, capY(er, 0.08), zR - 0.03, er.hw * 1.6, 0.12, 0.08, MT.grille);
  if (st.vanRear) {
    body.box(0, capY(er, 0.55), zR - 0.012, 0.012, (er.yTop - er.yb) * 0.86, 0.02, MT.seam);
    for (const s of [-1, 1]) glass.box(s * er.hw * 0.45, capY(er, 0.8), zR - 0.012, er.hw * 0.62, 0.42, 0.02, MT.glass);
  }
  // 敞篷车：风挡（玻璃 + 框）、座舱开口的内沿
  if (st.open) {
    const [o0, o1] = st.open, r = rows.reduce((a, b) => (Math.abs(b.u - o1) < Math.abs(a.u - o1) ? b : a));
    const zw = o1 * L + 0.02, yw = r.yBelt + 0.17;
    glass.box(0, yw, zw - 0.08, r.hw * 1.62, 0.32, 0.012, MT.glass, 0, -0.55);
    body.box(0, yw + 0.145, zw - 0.16, r.hw * 1.66, 0.035, 0.04, MT.trim, 0, -0.55);
    for (const s of [-1, 1]) body.box(s * r.hw * 0.82, yw, zw - 0.08, 0.035, 0.34, 0.035, MT.trim, 0, -0.55);
    const ro = rows.reduce((a, b) => (Math.abs(b.u - (o0 + o1) / 2) < Math.abs(a.u - (o0 + o1) / 2) ? b : a));
    for (const s of [-1, 1]) body.box(s * ro.hw * 0.895, ro.yBelt + 0.012, (o0 + o1) * L / 2, ro.hw * 0.1, 0.025, (o1 - o0) * L, MT.trim);
  }
  if (st.cabBack != null) {
    const r = rows.reduce((a, b) => (Math.abs(b.u - st.cabBack) < Math.abs(a.u - st.cabBack) ? b : a));
    glass.box(0, r.yTop - 0.3, st.cabBack * L - 0.012, r.hw * 1.1, 0.34, 0.02, MT.glass);
  }
  // 排气管
  const ex = st.diffuser ? [0.18, -0.18] : [-er.hw * 0.55];
  for (const x of ex) body.put(CYL8, x, capY(er, 0.12) + 0.02, zR - 0.04, 0.045, 0.14, 0.045, MT.chrome, 0, Math.PI / 2);
  // 出租车顶灯、警灯架
  const rf = rows.find(x => x.g === 1);
  if (t.taxi && rf) body.rbox(0, rf.yTop + 0.1, -0.12 * L, 0.7, 0.18, 0.3, MT.sign);
  let bar = null;
  if (t.police && rf) {
    bar = { y: rf.yTop + 0.1, z: -0.06 * L };
    body.box(0, rf.yTop + 0.04, bar.z, W * 0.66, 0.06, 0.3, MT.trim);
    body.box(0, capY(ef, 0.3), zF + 0.12, W * 0.62, 0.3, 0.06, MT.trim);
  }

  return {
    body: body.build(), glass: glass.build(), seat, bar,
    wheel: { r: st.wr, w: st.tw, x: HW - st.tw / 2 - 0.035, zf: st.axles[1] * L, zr: st.axles[0] * L, rim: st.rim },
    height: Math.max(...rows.map(r => r.yTop)),
  };
}
// ---------- 预先建好的车身（Blender 脚本导出：右半边 + 不对称部件，位置 int16、法线 int8、每个三角形一个材质） ----------
const b64 = s => { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };
// 带索引的拼装器（Blender 导出的车身用）：同一个顶点配同一种材质只存一次，内存和显存比逐个三角形存省三分之二
class IB {
  constructor() { this.P = []; this.N = []; this.C = []; this.A = []; this.I = []; this.n = 0; }
  // 把一块数据倒进来；sx/sz 按车型的宽、长缩放，mirror = 沿 x 镜像（左半边）
  unpack(d, mts, sx, sz, mirror) {
    if (!d) return this;
    const P = new Int16Array(b64(d.v).buffer), N = new Int8Array(b64(d.n).buffer), M = b64(d.m);
    const I = d.i32 ? new Uint32Array(b64(d.i).buffer) : new Uint16Array(b64(d.i).buffer);
    const fx = mirror ? -sx : sx, ord = mirror ? [0, 2, 1] : [0, 1, 2], nm = mts.length;
    const slot = new Int32Array((P.length / 3) * nm).fill(-1);
    for (let t = 0; t < M.length; t++) {
      const mi = M[t], mt = mts[mi];
      for (const k of ord) {
        const v = I[t * 3 + k], key = v * nm + mi;
        let id = slot[key];
        if (id < 0) {
          id = slot[key] = this.n++;
          const j = v * 3, nx = N[j] / fx, ny = N[j + 1], nz = N[j + 2] / sz, nl = Math.hypot(nx, ny, nz) || 1;
          this.P.push(P[j] * 1e-4 * fx, P[j + 1] * 1e-4, P[j + 2] * 1e-4 * sz);
          this.N.push(nx / nl, ny / nl, nz / nl);
          this.C.push(mt.c[0], mt.c[1], mt.c[2]);
          this.A.push(mt.m[0], mt.m[1], mt.m[2], mt.m[3]);
        }
        this.I.push(id);
      }
    }
    return this;
  }
  // 代码拼的附加件（出租车顶灯、警灯架）：逐个三角形的，按顺序编号接上
  appendPB(o) {
    const k = o.P.length / 3;
    this.P.push(...o.P); this.N.push(...o.N); this.C.push(...o.C); this.A.push(...o.A);
    for (let i = 0; i < k; i++) this.I.push(this.n + i);
    this.n += k;
    return this;
  }
  build() {
    const g = new PB();
    g.P = this.P; g.N = this.N; g.C = this.C; g.A = this.A;
    const geo = g.build();
    geo.setIndex(this.n > 65535 ? new T.Uint32BufferAttribute(this.I, 1) : new T.Uint16BufferAttribute(this.I, 1));
    return geo;
  }
}
function buildPrebuilt(D, t) {
  const st = STYLES[t.style];
  const L = t.len, W = t.wid, HW = W / 2, sx = W / D.meta.wid, sz = L / D.meta.len;
  // 警车：车门刷深蓝；远处那一级的车窗是不透明的深色玻璃
  const mts = D.mats.map(n => (n === 'paintDoor' ? (t.police ? MT.navy : MT.paint) : MT[n]));
  const roof = D.meta.roof;
  const roofY = z => {
    const u = z / sz;
    for (let i = 0; i < roof.length - 1; i++) if (u <= roof[i + 1][0]) return roof[i][1] + (roof[i + 1][1] - roof[i][1]) * Math.max(0, (u - roof[i][0]) / (roof[i + 1][0] - roof[i][0]));
    return roof[roof.length - 1][1];
  };
  // 出租车顶灯、警灯架和推杠（两级都要）
  let bar = null;
  if (t.police) bar = { y: roofY(-0.06 * L) + 0.1, z: -0.06 * L };
  const extras = body => {
    if (t.taxi) body.rbox(0, roofY(-0.12 * L) + 0.1, -0.12 * L, 0.7, 0.18, 0.3, MT.sign);
    if (t.police) {
      body.box(0, bar.y - 0.06, bar.z, W * 0.66, 0.06, 0.3, MT.trim);
      body.box(0, 0.45, D.meta.front * sz + 0.06, W * 0.62, 0.3, 0.06, MT.trim);
    }
    return body;
  };
  const lod = (d, withGlass) => {
    const body = new IB().unpack(d.half, mts, sx, sz, false).unpack(d.half, mts, sx, sz, true).unpack(d.full, mts, sx, sz, false);
    body.appendPB(extras(new PB()));
    const glass = new IB();
    if (withGlass) glass.unpack(d.glass, mts, sx, sz, false).unpack(d.glass, mts, sx, sz, true);
    return { body: body.build(), glass: glass.build() };
  };
  const near = lod(D.lod0, true), far = lod(D.lod1, false);
  const [qx, qy, qz] = D.meta.seat;
  // 车轮位置：模型自己带的（按长宽缩放），老模型没有就按车型表
  const wm = D.meta.wheel;
  const wheel = wm ? { r: wm.r, w: wm.w, x: wm.x * sx, zf: wm.zf * sz, zr: wm.zr * sz, rim: st.rim }
    : { r: st.wr, w: st.tw, x: HW - st.tw / 2 - 0.035, zf: st.axles[1] * L, zr: st.axles[0] * L, rim: st.rim };
  return {
    body: near.body, glass: near.glass, lod: far.body, seat: { x: qx * sx, y: qy, z: qz * sz }, bar, wheel,
    height: D.meta.height + (t.taxi || t.police ? 0.2 : 0),
  };
}

// 用 Blender 脚本建好的车型（没在表里的车型还用代码拼的老车身）
const PREBUILT = { sedan: SEDAN, hatch: HATCH, suv: SUV, muscle: MUSCLE, pickup: PICKUP, van: VAN, sports: SPORTS, gt: GT, super: SUPER, roadster: ROADSTER, limo: LIMO, boxy: BOXY, hyper: HYPER, cabrio: CABRIO };
const cache = new Map();
export function carModel(type, t) {
  if (!cache.has(type)) {
    const D = PREBUILT[t.style];
    cache.set(type, D ? buildPrebuilt(D, t) : buildModel(type, t));
  }
  return cache.get(type);
}

// ---------- 材质 ----------
const CAR_FRAG_PARS = `
varying vec4 vM;
uniform vec3 uPaint; uniform float uMetal; uniform float uRough; uniform float uWreck; uniform float uBrake; uniform float uLamp;`;
// 每辆车一份材质（同一个着色器程序），参数都在 uniform 里
export function makeCarMat(paintHex) {
  const m = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.035 });
  const un = m.userData.u = {
    uPaint: { value: new T.Color() }, uMetal: { value: 0 }, uRough: { value: 0.4 },
    uWreck: { value: 0 }, uBrake: { value: 0 }, uLamp: { value: 0 },
  };
  setCarPaint(m, paintHex);
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, un);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aM;\nvarying vec4 vM;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvM = aM;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>' + CAR_FRAG_PARS)
      .replace('#include <color_fragment>', `#include <color_fragment>
float pm = vM.w;
diffuseColor.rgb = mix(diffuseColor.rgb, uPaint, pm);
// 分缝线只有几毫米宽，离远了不到一个像素，会断成一串点：越远越淡成比车漆深一些的颜色
diffuseColor.rgb = mix(diffuseColor.rgb, uPaint * 0.5, step(5.5, vM.z) * step(vM.z, 6.5) * smoothstep(2.5, 14.0, length(vViewPosition)));
// 烧毁：漆面烧黑，其余部分也熏黑
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.016, 0.014, 0.013), uWreck * (0.55 + 0.45 * pm));`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(mix(vM.x, uRough, pm), 0.92, uWreck);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
metalnessFactor = mix(vM.y, uMetal, pm) * (1.0 - uWreck);`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
#ifdef CLEARCOAT
material.clearcoat *= pm * (1.0 - uWreck);
#endif`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  float k = vM.z;
  vec3 em = vec3(0.0);
  em += step(0.5, k) * step(k, 1.5) * vec3(1.0, 0.93, 0.8) * (0.04 + 9.0 * uLamp);
  em += step(1.5, k) * step(k, 2.5) * vec3(1.0, 0.012, 0.006) * (0.03 + 0.8 * uLamp + 3.0 * uBrake);
  em += step(2.5, k) * step(k, 3.5) * vec3(1.0, 0.4, 0.03) * 0.06;
  em += step(4.5, k) * step(k, 5.5) * vec3(1.0, 0.88, 0.55) * (0.25 + 2.5 * uLamp);
  totalEmissiveRadiance += em * (1.0 - uWreck);
}`);
    hallLit(sh);
  };
  m.customProgramCacheKey = () => 'carbody';
  return m;
}
// 换漆：颜色 + 金属漆 / 素色漆（按颜色定，同一种颜色总是同一种漆）
export function setCarPaint(m, hex) {
  const u = m.userData.u;
  u.uPaint.value.set(hex).convertSRGBToLinear();
  const h = ((hex * 2654435761) >>> 0) / 4294967296;
  u.uMetal.value = h > 0.45 ? 0.55 : 0.0;
  u.uRough.value = h > 0.45 ? 0.34 : 0.42;
}

// 车窗玻璃：深色、透光，反射照样清楚（r128 的 transmission 会保留高光的不透明度）
export const GLASS_MAT = new T.MeshPhysicalMaterial({
  vertexColors: false, color: lin(0x0b0f13), roughness: 0.03, metalness: 0, transmission: 0.68,
  transparent: true, envMapIntensity: 1.25,
});
GLASS_MAT.onBeforeCompile = hallLit; GLASS_MAT.customProgramCacheKey = () => 'carglass';

// ---------- 轮胎和轮毂 ----------
// 单位尺寸：半径 1，宽 1，轴沿 x，外侧朝 +x
function wheelGeo(style) {
  const B = new PB();
  const tire = { c: rgb(0x1a1a1b), m: [0.9, 0, 0, 0] };
  const side = { c: rgb(0x202022), m: [0.85, 0, 0, 0] };
  // 旋转体：剖面 [x, r] 绕 x 轴转一圈；剖面的走向决定朝外的一面（切线逆时针转 90°）
  const lathe = (prof, seg, mtOf) => {
    for (let k = 0; k < seg; k++) {
      const a0 = (k / seg) * Math.PI * 2, a1 = ((k + 1) / seg) * Math.PI * 2;
      for (let i = 0; i < prof.length - 1; i++) {
        const [x0, r0] = prof[i], [x1, r1] = prof[i + 1];
        const tx = x1 - x0, tr = r1 - r0, l = Math.hypot(tx, tr) || 1;
        const nx = -tr / l, nr = tx / l;
        const P = (x, r, a) => [x, r * Math.cos(a), r * Math.sin(a)];
        const Nn = a => [nx, nr * Math.cos(a), nr * Math.sin(a)];
        B.quad(P(x0, r0, a0), P(x1, r1, a0), P(x1, r1, a1), P(x0, r0, a1), Nn(a0), Nn(a0), Nn(a1), Nn(a1), mtOf(x0, x1));
      }
    }
  };
  // 轮胎：胎面、圆肩、胎侧
  lathe([[-0.45, 0.66], [-0.5, 0.74], [-0.5, 0.86], [-0.45, 0.955], [-0.36, 1.0], [0.36, 1.0], [0.45, 0.955], [0.5, 0.86], [0.5, 0.74], [0.45, 0.66]], 24,
    (x0, x1) => (Math.abs(x0) > 0.44 && Math.abs(x1) > 0.44 ? side : tire));
  const rimC = style === 'sport' || style === 'aero' ? { c: rgb(style === 'aero' ? 0x1d1f22 : 0x3a3d42), m: [0.3, 1, 0, 0] } : style === 'steel' ? { c: rgb(0x1c1d1f), m: [0.5, 0.6, 0, 0] } : { c: rgb(0xc4c8cc), m: [0.22, 1, 0, 0] };
  const dark = { c: rgb(0x0d0d0e), m: [0.8, 0.2, 0, 0] };
  const disc = { c: rgb(0x55585c), m: [0.45, 1, 0, 0] };
  // 轮辋外圈（环形）和轮辋筒内壁、刹车盘、挡在最里面的暗盘
  const barrel = { c: rgb(0x2a2c2f), m: [0.5, 0.8, 0, 0] };
  lathe([[0.45, 0.67], [0.465, 0.63], [0.44, 0.6], [0.3, 0.6], [-0.3, 0.6]], 24, x0 => (x0 > 0.43 ? rimC : barrel));
  B.put(CYL, -0.2, 0, 0, 0.6, 0.02, 0.6, dark, 0, 0, Math.PI / 2);
  B.put(CYL, 0.12, 0, 0, 0.5, 0.05, 0.5, disc, 0, 0, Math.PI / 2);
  if (style === 'steel') {
    B.put(CYL, 0.45, 0, 0, 0.58, 0.03, 0.58, rimC, 0, 0, Math.PI / 2);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; B.box(0.47, Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0.02, 0.1, 0.07, dark, 0, a); }
    B.put(CYL, 0.44, 0, 0, 0.6, 0.06, 0.6, rimC, 0, 0, Math.PI / 2);
    B.put(CYL, 0.48, 0, 0, 0.24, 0.05, 0.24, { c: rgb(0xb8bcc0), m: [0.2, 1, 0, 0] }, 0, 0, Math.PI / 2);
  } else if (style === 'lux') {
    // 豪华轿车：九对细轮辐、抛光大轮毂盖
    for (let k = 0; k < 18; k++) {
      const a = ((k >> 1) / 9) * Math.PI * 2 + (k & 1 ? 0.115 : -0.115), b = a + (k & 1 ? 0.10 : -0.10);
      B.box(0.42, Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0.05, 0.46, 0.036, rimC, 0, b);
    }
    B.put(CYL, 0.43, 0, 0, 0.36, 0.07, 0.36, rimC, 0, 0, Math.PI / 2);
    B.put(CYL, 0.468, 0, 0, 0.26, 0.02, 0.26, dark, 0, 0, Math.PI / 2);
    B.put(CYL, 0.48, 0, 0, 0.16, 0.02, 0.16, rimC, 0, 0, Math.PI / 2);
  } else if (style === 'aero') {
    // 旗舰超跑：十二片斜叶片（像涡轮），外圈亮边，中心锁
    const edge = { c: rgb(0xc9ccd0), m: [0.18, 1, 0, 0] };
    lathe([[0.462, 0.675], [0.478, 0.655], [0.462, 0.632]], 28, () => edge);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      B.box(0.41, Math.cos(a) * 0.385, Math.sin(a) * 0.385, 0.05, 0.50, 0.075, rimC, 0, a + 0.42);
      B.box(0.437, Math.cos(a + 0.035) * 0.385, Math.sin(a + 0.035) * 0.385, 0.012, 0.50, 0.012, edge, 0, a + 0.42);
    }
    B.put(CYL, 0.44, 0, 0, 0.2, 0.07, 0.2, rimC, 0, 0, Math.PI / 2);
    B.put(CYL, 0.485, 0, 0, 0.11, 0.05, 0.11, { c: rgb(0xb0151c), m: [0.3, 0.8, 0, 0] }, 0, 0, Math.PI / 2);
  } else if (style === 'block') {
    // 硬派越野：六根粗方辐，黑底亮面
    const face = { c: rgb(0xb9bdc1), m: [0.28, 1, 0, 0] }, back = { c: rgb(0x17181a), m: [0.45, 0.6, 0, 0] };
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2, c = Math.cos(a), s_ = Math.sin(a);
      B.box(0.40, c * 0.4, s_ * 0.4, 0.07, 0.46, 0.2, back, 0, a);
      for (const q of [-1, 1]) B.box(0.44, c * 0.4 - q * s_ * 0.075, s_ * 0.4 + q * c * 0.075, 0.02, 0.46, 0.034, face, 0, a);
      B.box(0.44, c * 0.57, s_ * 0.57, 0.02, 0.05, 0.15, face, 0, a);
    }
    B.put(CYL, 0.43, 0, 0, 0.3, 0.09, 0.3, back, 0, 0, Math.PI / 2);
    B.put(CYL, 0.485, 0, 0, 0.17, 0.02, 0.17, face, 0, 0, Math.PI / 2);
  } else {
    const n = style === 'multi' ? 10 : style === 'sport' ? 5 : 6;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const w = style === 'multi' ? 0.07 : 0.13;
      const y = Math.cos(a) * 0.39, z = Math.sin(a) * 0.39;
      // 轮辐：从中心到轮辋，略微向外凸
      B.box(0.41, y, z, 0.06, 0.46, w, rimC, 0, a);
      if (style === 'sport') B.box(0.41, Math.cos(a + 0.2) * 0.39, Math.sin(a + 0.2) * 0.39, 0.06, 0.46, 0.06, rimC, 0, a + 0.2);
    }
    B.put(CYL, 0.43, 0, 0, 0.18, 0.08, 0.18, rimC, 0, 0, Math.PI / 2);
    B.put(CYL, 0.47, 0, 0, 0.08, 0.02, 0.08, dark, 0, 0, Math.PI / 2);
  }
  return B.build();
}
// 轮子用的材质：顶点色 + 逐顶点粗糙度、金属度
export function partMat() {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aM;\nvarying vec4 vM;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvM = aM;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vM;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vM.x;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vM.y;');
    hallLit(sh);
  };
  m.customProgramCacheKey = () => 'carpart';
  return m;
}
export const RIMS = ['alloy', 'multi', 'sport', 'steel', 'lux', 'aero', 'block'];
export const wheelGeos = () => Object.fromEntries(RIMS.map(r => [r, wheelGeo(r)]));

// 车底接触阴影：圆角矩形的柔和暗斑（让车"压"在地上）
export function contactShadowMat() {
  return new T.ShaderMaterial({
    uniforms: { fogNear: U.fogNear, fogFar: U.fogFar },
    vertexShader: `
varying vec2 vUv; varying float vD;
void main(){
  vUv = uv;
  vec4 w = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    w = instanceMatrix * w;
  #endif
  vec4 mv = modelViewMatrix * w;
  vD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: `
uniform float fogNear; uniform float fogFar;
varying vec2 vUv; varying float vD;
void main(){
  vec2 q = abs(vUv - 0.5) * 2.0;
  float a = (1.0 - smoothstep(0.5, 1.0, q.x)) * (1.0 - smoothstep(0.72, 1.0, q.y));
  a *= 0.62 * (1.0 - smoothstep(fogNear, fogFar, vD));
  gl_FragColor = vec4(0.0, 0.0, 0.0, a);
}`,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
}
