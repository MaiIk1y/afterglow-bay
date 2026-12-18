// 植物：程序化画出来的叶片贴图 + 插片式树冠（阔叶树、松树、棕榈），每种几个变体，全部实例化。
// 树冠由很多张带透明的叶簇贴片拼成（像真树一样边缘参差、透光），里面有一团不透明的"芯"挡住穿透；
// 贴片的法线统一朝树冠外面，整团树冠的明暗才像一个球；树冠下面、里面用顶点色压暗。
import { mulberry32 } from './util.js';
import { foliageMat, barkMat, palmBarkMat } from './materials.js';
import { inst } from './geo.js';
const T = window.THREE;

const fr = x => x - Math.floor(x);
const hsl = (h, s, l) => `hsl(${h.toFixed(1)},${(s * 100).toFixed(1)}%,${(l * 100).toFixed(1)}%)`;
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c.getContext('2d');
}
// 颜色画在一张不透明的画布上（透明的地方也有相近的颜色，缩小时叶子边缘不会发黑），
// 透明度单独画在另一张上，最后合成一张贴图；行序翻过来，让画布上方对应 v = 1
function compose(gc, ga) {
  const w = gc.canvas.width, h = gc.canvas.height;
  const c = gc.getImageData(0, 0, w, h).data, a = ga.getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const s = (h - 1 - y) * w * 4, d = y * w * 4;
    for (let x = 0; x < w * 4; x += 4) {
      out[d + x] = c[s + x]; out[d + x + 1] = c[s + x + 1]; out[d + x + 2] = c[s + x + 2];
      out[d + x + 3] = a[s + x + 3];
    }
  }
  const t = new T.DataTexture(out, w, h, T.RGBAFormat);
  t.encoding = T.sRGBEncoding;
  t.generateMipmaps = true;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
// 一片叶子：叶柄在原点，叶尖朝 −y
function leaf(gc, ga, x, y, ang, l, w, col) {
  for (const g of [gc, ga]) {
    if (!g) continue;
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(w * 0.9, -l * 0.2, w * 0.75, -l * 0.75, 0, -l);
    g.bezierCurveTo(-w * 0.75, -l * 0.75, -w * 0.9, -l * 0.2, 0, 0);
    g.fillStyle = g === gc ? col : '#fff';
    g.fill();
    if (g === gc) {
      g.strokeStyle = 'rgba(225,235,170,0.16)';
      g.lineWidth = 1.1;
      g.beginPath(); g.moveTo(0, -l * 0.05); g.lineTo(0, -l * 0.88); g.stroke();
    }
    g.restore();
  }
}

// 阔叶：左半是一簇叶子（透明背景，边缘参差，中间有几根细枝），右半是密实的一片（给树冠的芯用）
function broadleafTex() {
  const W = 1024, H = 512, gc = canvas(W, H), ga = canvas(W, H), R = mulberry32(911);
  gc.fillStyle = hsl(86, 0.3, 0.2);
  gc.fillRect(0, 0, W, H);
  const cx = 256, cy = 256;
  gc.lineCap = ga.lineCap = 'round';
  for (let k = 0; k < 8; k++) {
    const a = R() * 6.283, len = 90 + R() * 70, bend = (R() - 0.5) * 0.6;
    for (const g of [gc, ga]) {
      g.strokeStyle = g === gc ? '#4b3b2c' : '#fff';
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(cx, cy);
      g.quadraticCurveTo(cx + Math.cos(a + bend) * len * 0.55, cy + Math.sin(a + bend) * len * 0.55, cx + Math.cos(a) * len, cy + Math.sin(a) * len);
      g.stroke();
    }
  }
  const ph = [R() * 6.28, R() * 6.28, R() * 6.28];
  const edge = a => 158 + 22 * Math.sin(a * 3 + ph[0]) + 13 * Math.sin(a * 5 + ph[1]) + 7 * Math.sin(a * 9 + ph[2]);
  // 先画暗的（后面一层），再画亮的（前面一层）
  for (const [n, l0, l1] of [[700, 0.12, 0.19], [620, 0.18, 0.27], [460, 0.25, 0.36]]) {
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, r = Math.sqrt(R()) * edge(a), len = 26 + R() * 16;
      leaf(gc, ga, cx + Math.cos(a) * r, cy + Math.sin(a) * r, a + Math.PI / 2 + (R() - 0.5) * 1.5, len, len * (0.42 + R() * 0.16),
        hsl(78 + R() * 24, 0.26 + R() * 0.2, l0 + R() * (l1 - l0)));
    }
  }
  gc.save();
  gc.beginPath(); gc.rect(512, 0, 512, 512); gc.clip();
  gc.fillStyle = hsl(88, 0.3, 0.13);
  gc.fillRect(512, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    const len = 24 + R() * 16;
    leaf(gc, null, 512 + R() * 512, R() * 512, R() * 6.283, len, len * 0.5, hsl(80 + R() * 22, 0.25 + R() * 0.2, 0.1 + R() * 0.2));
  }
  gc.restore();
  ga.fillStyle = '#fff';
  ga.fillRect(512, 0, 512, 512);
  return compose(gc, ga);
}

// 松针：左半是一枝（主枝从下往上，两边斜着长小枝，小枝上密密的针叶），右半是密实的针叶
function coniferTex() {
  const W = 1024, H = 512, gc = canvas(W, H), ga = canvas(W, H), R = mulberry32(373);
  gc.fillStyle = hsl(140, 0.24, 0.13);
  gc.fillRect(0, 0, W, H);
  gc.lineCap = ga.lineCap = 'round';
  const line = (x0, y0, x1, y1, w, col) => {
    for (const g of [gc, ga]) {
      g.strokeStyle = g === gc ? col : '#fff';
      g.lineWidth = w;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    }
  };
  const needles = (x0, y0, dx, dy, len) => {
    for (let u = 0.08; u < 1; u += 5 / len) {
      const x = x0 + dx * len * u, y = y0 + dy * len * u;
      for (const sd of [-1, 1]) {
        const a = Math.atan2(dy, dx) + sd * (0.55 + R() * 0.35);
        const nl = (10 + R() * 8) * (1 - 0.35 * u);
        line(x, y, x + Math.cos(a) * nl, y + Math.sin(a) * nl, 2.2, hsl(132 + R() * 20, 0.22 + R() * 0.16, 0.12 + R() * 0.17));
      }
    }
  };
  const sx = 256, y0 = 500, y1 = 20;
  line(sx, y0, sx, y1, 5, '#3d3326');
  for (let t = 0.03; t < 0.97; t += 0.032) {
    const y = y0 + (y1 - y0) * t;
    const env = Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.2 + 0.05)), 0.8);
    for (const sd of [-1, 1]) {
      const bl = (30 + 170 * env) * (0.8 + R() * 0.3);
      const a = -Math.PI / 2 + sd * (0.9 + R() * 0.3);
      const dx = Math.cos(a), dy = Math.sin(a);
      line(sx, y, sx + dx * bl, y + dy * bl, 2.6, '#3f3a28');
      needles(sx, y, dx, dy, bl);
    }
  }
  needles(sx, y0, 0, -1, y0 - y1);
  gc.save();
  gc.beginPath(); gc.rect(512, 0, 512, 512); gc.clip();
  gc.fillStyle = hsl(140, 0.22, 0.1);
  gc.fillRect(512, 0, 512, 512);
  gc.lineCap = 'round';
  for (let i = 0; i < 3500; i++) {
    const x = 512 + R() * 512, y = R() * 512, a = R() * 6.283, nl = 10 + R() * 10;
    gc.strokeStyle = hsl(132 + R() * 20, 0.22 + R() * 0.16, 0.08 + R() * 0.16);
    gc.lineWidth = 2.2;
    gc.beginPath(); gc.moveTo(x, y); gc.lineTo(x + Math.cos(a) * nl, y + Math.sin(a) * nl); gc.stroke();
  }
  gc.restore();
  ga.fillStyle = '#fff';
  ga.fillRect(512, 0, 512, 512);
  return compose(gc, ga);
}

// 棕榈叶：上半是绿叶，下半是枯叶；叶轴横贯（左端叶柄，右端叶尖），两边是一条条细长的小叶
function palmTex() {
  const W = 1024, H = 512, gc = canvas(W, H), ga = canvas(W, H), R = mulberry32(5150);
  gc.fillStyle = hsl(90, 0.35, 0.22);
  gc.fillRect(0, 0, W, 256);
  gc.fillStyle = hsl(36, 0.33, 0.3);
  gc.fillRect(0, 256, W, 256);
  for (const [ym, dead] of [[128, false], [384, true]]) {
    for (let x = 14; x < 1004; x += 6.5) {
      const t = (x - 8) / 1000;
      const env = Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.04 + 0.03)), 0.65);
      for (const sd of [-1, 1]) {
        if (dead && R() < 0.25) continue;
        const len = 112 * env * (0.82 + R() * 0.3);
        if (len < 6) continue;
        const a = sd * (0.7 + R() * 0.3);
        const col = dead ? hsl(28 + R() * 14, 0.28 + R() * 0.15, 0.26 + R() * 0.18) : hsl(84 + R() * 18, 0.36 + R() * 0.14, 0.19 + R() * 0.15);
        for (const g of [gc, ga]) {
          g.save();
          g.translate(x, ym);
          g.rotate(a);
          g.beginPath();
          g.moveTo(0, -2.2);
          g.quadraticCurveTo(len * 0.5, -3.6 + sd * len * 0.06, len, sd * len * 0.12);
          g.quadraticCurveTo(len * 0.5, 3.6 + sd * len * 0.06, 0, 2.2);
          g.fillStyle = g === gc ? col : '#fff';
          g.fill();
          g.restore();
        }
      }
    }
    for (const g of [gc, ga]) {
      g.fillStyle = g === gc ? (dead ? hsl(34, 0.3, 0.42) : hsl(66, 0.32, 0.38)) : '#fff';
      g.beginPath();
      g.moveTo(0, ym - 5); g.lineTo(1016, ym - 1); g.lineTo(1016, ym + 1); g.lineTo(0, ym + 5);
      g.fill();
    }
  }
  return compose(gc, ga);
}

// ---------- 几何 ----------
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// 带 UV 和顶点色的拼装器
class MB {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  v(p, n, uv, c) {
    this.p.push(p[0], p[1], p[2]);
    this.n.push(n[0], n[1], n[2]);
    this.u.push(uv[0], uv[1]);
    if (typeof c === 'number') this.c.push(c, c, c); else this.c.push(c[0], c[1], c[2]);
  }
  quad(P, N, UV, C) {
    for (const i of [0, 1, 2, 0, 2, 3]) this.v(P[i], N[i], UV[i], C[i]);
  }
  // 并入一个 three.js 几何体：按矩阵变换，UV 用 uvf 重新映射，颜色由 colf(位置) 给；nrmf 可以改写法线
  geo(g, m, uvf, colf, nrmf) {
    const gg = g.index ? g.toNonIndexed() : g;
    const pos = gg.attributes.position, nr = gg.attributes.normal, uv = gg.attributes.uv;
    const nm = new T.Matrix3().getNormalMatrix(m), v = new T.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      const p = [v.x, v.y, v.z];
      v.fromBufferAttribute(nr, i).applyMatrix3(nm).normalize();
      this.v(p, nrmf ? nrmf(p) : [v.x, v.y, v.z], uvf(uv.getX(i), uv.getY(i)), colf(p));
    }
  }
  build() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    return g;
  }
}
// 圆台（树干、树枝）：从 p0（半径 r0）到 p1（半径 r1），n 条边，正面朝外
function tube(mb, p0, p1, r0, r1, n, col = 1) {
  const d = norm(sub(p1, p0));
  const t1 = norm(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const t2 = cross(d, t1);
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    const e0 = add(mul(t1, Math.cos(a0)), mul(t2, Math.sin(a0))), e1 = add(mul(t1, Math.cos(a1)), mul(t2, Math.sin(a1)));
    mb.quad([add(p0, mul(e0, r0)), add(p0, mul(e1, r0)), add(p1, mul(e1, r1)), add(p1, mul(e0, r1))],
      [e0, e1, e1, e0], [[i / n, 0], [(i + 1) / n, 0], [(i + 1) / n, 1], [i / n, 1]], [col, col, col, col]);
  }
}
// 贴图左半的叶簇（离中线留一点空，缩小以后不会把右半不透明的部分混进来）
const ATLAS_CARD = [[0.012, 0.012], [0.488, 0.012], [0.488, 0.988], [0.012, 0.988]];
const fillUV = (u, v) => [0.52 + u * 0.46, 0.04 + v * 0.92];

// 阔叶树：树干 + 几根主枝，树冠是一个主团和 3–4 个小团
function broadleaf(seed) {
  const R = mulberry32(seed);
  const crown = new MB(), wood = new MB();
  const th = 2.3 + R() * 0.6;
  const lx = (R() - 0.5) * 0.35, lz = (R() - 0.5) * 0.35;
  const top = [lx, th, lz];
  tube(wood, [0, 0, 0], top, 0.2, 0.13, 7);
  const lobes = [{ c: [lx * 1.3, th + 1.25, lz * 1.3], r: [1.7, 1.3, 1.7], main: true }];
  const ns = 3 + Math.floor(R() * 2), a0 = R() * 6.28;
  for (let i = 0; i < ns; i++) {
    const a = a0 + (i / ns) * 6.283 + (R() - 0.5) * 0.7, d = 0.95 + R() * 0.45, rr = 0.9 + R() * 0.35;
    lobes.push({ c: [lx + Math.cos(a) * d, th + 0.7 + R() * 1.3, lz + Math.sin(a) * d], r: [rr, rr * 0.85, rr], main: false });
  }
  for (const lb of lobes.slice(1)) tube(wood, top, [lb.c[0] * 0.85, lb.c[1] - 0.2, lb.c[2] * 0.85], 0.09, 0.035, 5);
  tube(wood, top, [lx * 1.4, th + 1.6, lz * 1.4], 0.11, 0.04, 5);
  let y0 = 1e9, y1 = -1e9;
  for (const lb of lobes) { y0 = Math.min(y0, lb.c[1] - lb.r[1]); y1 = Math.max(y1, lb.c[1] + lb.r[1]); }
  const cc = [lx, (y0 + y1) / 2, lz];
  // 越靠下、越靠里越暗
  const ao = p => {
    const hy = (p[1] - y0) / (y1 - y0);
    const rad = Math.min(1, Math.hypot(p[0] - cc[0], (p[1] - cc[1]) * 1.2, p[2] - cc[2]) / 2.2);
    return 0.38 + 0.62 * Math.min(1, 0.25 + 0.45 * hy + 0.45 * rad);
  };
  for (const lb of lobes) {
    const n = lb.main ? 38 : 15;
    for (let k = 0; k < n; k++) {
      let d;
      do d = [R() * 2 - 1, R() * 2 - 1, R() * 2 - 1]; while (Math.hypot(...d) > 1 || Math.hypot(...d) < 0.2);
      d = norm(d);
      if (d[1] < -0.5 && R() < 0.5) d[1] = -d[1];
      const f = 0.55 + R() * 0.4;
      const c = [lb.c[0] + d[0] * lb.r[0] * f, lb.c[1] + d[1] * lb.r[1] * f, lb.c[2] + d[2] * lb.r[2] * f];
      const h = ((lb.main ? 1.05 : 0.88) + R() * 0.35) / 2;
      const nn = norm([d[0] + (R() - 0.5) * 0.9, d[1] + (R() - 0.5) * 0.9 + 0.2, d[2] + (R() - 0.5) * 0.9]);
      const t0 = norm(cross(Math.abs(nn[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], nn)), b0 = cross(nn, t0);
      const rl = R() * 6.283, cr = Math.cos(rl), sr = Math.sin(rl);
      const t = add(mul(t0, cr), mul(b0, sr)), b = add(mul(t0, -sr), mul(b0, cr));
      const P = [add(c, add(mul(t, -h), mul(b, -h))), add(c, add(mul(t, h), mul(b, -h))), add(c, add(mul(t, h), mul(b, h))), add(c, add(mul(t, -h), mul(b, h)))];
      const N = P.map(p => norm(add(mul(norm(sub(p, lb.c)), 0.6), mul(norm(sub(p, cc)), 0.4))));
      const tint = (R() - 0.4) * 0.12;
      const C = P.map(p => { const a = ao(p); return [a * (1 + tint), a, a * (1 - tint)]; });
      crown.quad(P, N, ATLAS_CARD, C);
    }
    // 芯：一团不透明的叶子（法线按球面算，看不出棱角），比叶片层小一圈
    const core = new T.IcosahedronGeometry(1, lb.main ? 1 : 0);
    const m = new T.Matrix4().compose(new T.Vector3(...lb.c), new T.Quaternion(), new T.Vector3(lb.r[0] * 0.62, lb.r[1] * 0.62, lb.r[2] * 0.62));
    crown.geo(core, m, fillUV, p => ao(p) * 0.62, p => norm(add(mul(norm(sub(p, lb.c)), 0.6), mul(norm(sub(p, cc)), 0.4))));
  }
  return { crown: crown.build(), wood: wood.build() };
}

// 松树：一层层下垂的枝（每层一圈松针贴片），里面一个不透明的锥形芯，顶上一根直立的梢
function conifer(seed) {
  const R = mulberry32(seed);
  const crown = new MB(), wood = new MB();
  const H = 7.0 + R() * 0.8;
  tube(wood, [0, 0, 0], [0, H, 0], 0.22, 0.04, 7);
  const tiers = 9;
  for (let i = 0; i < tiers; i++) {
    const tt = i / (tiers - 1);
    const y = 1.1 + tt * (H - 1.6);
    const rad = 0.45 + 2.1 * Math.pow(1 - tt, 1.05) * (0.9 + R() * 0.2);
    const n = Math.max(4, Math.round(rad * 3.4)), a0 = R() * 6.283;
    for (let k = 0; k < n; k++) {
      const a = a0 + (k / n) * 6.283 + (R() - 0.5) * 0.4;
      const dir = [Math.cos(a), 0, Math.sin(a)];
      const droop = 0.25 + R() * 0.2;
      const len = rad * (1.0 + R() * 0.25), wid = len * 0.8;
      const ax = [dir[0] * Math.cos(droop), -Math.sin(droop), dir[2] * Math.cos(droop)];
      // 绕枝轴转一点，让各片不在同一个平面里
      const rl = (R() - 0.5) * 0.7;
      const s0 = [-dir[2], 0, dir[0]], u0 = cross(s0, ax);
      const side = add(mul(s0, Math.cos(rl)), mul(u0, Math.sin(rl)));
      const base = [dir[0] * 0.1, y, dir[2] * 0.1];
      const tip = add(base, mul(ax, len));
      const P = [add(base, mul(side, -wid / 2)), add(base, mul(side, wid / 2)), add(tip, mul(side, wid / 2)), add(tip, mul(side, -wid / 2))];
      const N = P.map(p => norm([p[0], 0.55 + (p[1] - y) * 0.2, p[2]]));
      const C = P.map(p => {
        const out = Math.min(1, Math.hypot(p[0], p[2]) / Math.max(rad, 0.5));
        return 0.42 + 0.58 * Math.min(1, 0.2 + 0.45 * tt + 0.5 * out);
      });
      crown.quad(P, N, ATLAS_CARD, C);
    }
  }
  const cone = new T.ConeGeometry(1, 1, 9, 1, true);
  const m = new T.Matrix4().compose(new T.Vector3(0, 1.0 + (H - 1.4) / 2, 0), new T.Quaternion(), new T.Vector3(1.45, H - 1.4, 1.45));
  crown.geo(cone, m, fillUV, () => 0.32);
  for (const a of [0, Math.PI / 2]) {
    const s = [Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45];
    const P = [[-s[0], H - 1.5, -s[2]], [s[0], H - 1.5, s[2]], [s[0], H + 0.35, s[2]], [-s[0], H + 0.35, -s[2]]];
    const N = P.map(p => norm([p[0], 1, p[2]]));
    crown.quad(P, N, ATLAS_CARD, [0.85, 0.85, 1, 1]);
  }
  return { crown: crown.build(), wood: wood.build() };
}

// 棕榈树冠（原点在树干顶上）：12–14 片拱形的大叶（两半往上折成 V 形），下面垂着几片枯叶
function palmCrown(seed) {
  const R = mulberry32(seed);
  const crown = new MB();
  const frond = (az, e0, L, droop, dead) => {
    const seg = 8, fold = dead ? 0.15 : 0.42, half = dead ? 0.55 : 0.8;
    const vc = dead ? 0.25 : 0.75, vh = 0.25;
    const S = [-Math.sin(az), 0, Math.cos(az)];
    const pts = [];
    for (let i = 0; i <= seg; i++) {
      const s = i / seg, r = L * s * Math.cos(e0), y = L * (s * Math.sin(e0) - droop * s * s);
      pts.push([Math.cos(az) * r, y, Math.sin(az) * r]);
    }
    const frame = i => {
      const Tg = norm(sub(pts[Math.min(seg, i + 1)], pts[Math.max(0, i - 1)]));
      const Nn = norm(cross(S, Tg));
      const lft = add(mul(S, Math.cos(fold)), mul(Nn, Math.sin(fold))), rgt = add(mul(S, -Math.cos(fold)), mul(Nn, Math.sin(fold)));
      return { Nn, l: add(pts[i], mul(lft, half)), r: add(pts[i], mul(rgt, half)) };
    };
    let A = frame(0);
    for (let i = 0; i < seg; i++) {
      const B = frame(i + 1);
      const s0 = i / seg, s1 = (i + 1) / seg;
      const c0 = dead ? 0.7 : 0.55 + 0.45 * s0, c1 = dead ? 0.7 : 0.55 + 0.45 * s1;
      crown.quad([pts[i], pts[i + 1], B.l, A.l], [A.Nn, B.Nn, B.Nn, A.Nn], [[s0, vc], [s1, vc], [s1, vc + vh], [s0, vc + vh]], [c0, c1, c1, c0]);
      crown.quad([pts[i], A.r, B.r, pts[i + 1]], [A.Nn, A.Nn, B.Nn, B.Nn], [[s0, vc], [s0, vc - vh], [s1, vc - vh], [s1, vc]], [c0, c0, c1, c1]);
      A = B;
    }
  };
  const n = 12 + Math.floor(R() * 3), a0 = R() * 6.283;
  for (let k = 0; k < n; k++) {
    const az = a0 + (k / n) * 6.283 + (R() - 0.5) * 0.3;
    const young = k % 3 === 0;
    frond(az, young ? 0.85 + R() * 0.3 : 0.25 + R() * 0.35, 3.0 + R() * 0.9, young ? 0.45 : 0.75 + R() * 0.3, false);
  }
  for (let k = 0; k < 4; k++) frond(R() * 6.283, -1.15 - R() * 0.25, 1.8 + R() * 0.6, 0.05, true);
  return crown.build();
}
// 棕榈树干（高度 1，实例化时按树高拉长）：根部略粗，顶上一截稍鼓的"叶鞘"
function palmTrunk() {
  const pts = [];
  for (let i = 0; i <= 14; i++) {
    const y = i / 14;
    const r = 0.16 + 0.1 * Math.exp(-y * 14) + (y > 0.93 ? 0.05 : 0) + 0.008 * Math.sin(y * 23);
    pts.push(new T.Vector2(r, y));
  }
  return new T.LatheGeometry(pts, 9);
}

export function buildFlora(scene, L, hi) {
  const leafM = foliageMat(broadleafTex(), 'leaf-b');
  const pineM = foliageMat(coniferTex(), 'leaf-c');
  const palmM = foliageMat(palmTex(), 'leaf-p', true);
  const bark = barkMat(), pbark = palmBarkMat();
  const hash = (x, z) => fr(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453);
  const plain = list => list.map(t => Object.assign({}, t, { c: undefined }));
  const group = (list, n) => { const out = []; for (let v = 0; v < n; v++) out.push(list.filter(t => Math.floor(hash(t.x, t.z) * n) === v)); return out; };
  const shadow = m => { if (m) for (const k of m.chunks) k.customDepthMaterial = k.material.userData.depth; };

  // 阔叶树（行道树、公园、住宅区）
  const BV = [broadleaf(101), broadleaf(202), broadleaf(303)];
  group(L.trees, 3).forEach((list, v) => {
    const place = (o, t) => { o.position.set(t.x, (t.y || 0) + 0.1, t.z); o.rotation.y = t.x * 1.7 + t.z * 0.9; o.scale.setScalar(t.s); };
    shadow(inst(scene, BV[v].crown, leafM, list, place, true, true));
    inst(scene, BV[v].wood, bark, plain(list), place, hi, true);
  });
  // 松树（郊外、灯塔边）
  const CV = [conifer(11), conifer(22)];
  group(L.pines, 2).forEach((list, v) => {
    const place = (o, t) => { o.position.set(t.x, t.y || 0, t.z); o.rotation.y = t.x * 2.3; o.scale.setScalar(t.s); };
    shadow(inst(scene, CV[v].crown, pineM, list, place, hi, true));
    inst(scene, CV[v].wood, bark, plain(list), place, false, true);
  });
  // 棕榈（海滩）
  const q = new T.Quaternion(), ax = new T.Vector3();
  inst(scene, palmTrunk(), pbark, plain(L.palms), (o, t) => {
    ax.set(Math.cos(t.a), 0, -Math.sin(t.a));
    q.setFromAxisAngle(ax, t.lean);
    o.position.set(t.x, t.y || 0, t.z); o.quaternion.copy(q); o.scale.set(t.s, t.h, t.s);
  }, true, true);
  const PV = [palmCrown(7), palmCrown(8), palmCrown(9)];
  group(L.palms, 3).forEach((list, v) => {
    shadow(inst(scene, PV[v], palmM, list, (o, t) => {
      const sl = Math.sin(t.lean) * t.h, cl = Math.cos(t.lean) * t.h;
      o.position.set(t.x + Math.sin(t.a) * sl, (t.y || 0) + cl, t.z + Math.cos(t.a) * sl);
      o.rotation.y = t.a * 3.1;
      o.scale.setScalar(t.s);
    }, true, true));
  });
}
