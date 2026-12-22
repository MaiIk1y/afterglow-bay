// 植物：程序化画出来的叶片贴图 + 插片式树冠（阔叶树、松树、棕榈），每种几个变体，全部实例化。
// 树冠由很多张带透明的叶簇贴片拼成（像真树一样边缘参差、透光），里面有一团不透明的"芯"挡住穿透；
// 贴片的法线统一朝树冠外面，整团树冠的明暗才像一个球；树冠下面、里面用顶点色压暗。
// 阔叶树和松树有几千棵：每帧按棵挑看得见的，近处用叶片密的模型，远处是一张朝着镜头的贴片（见 treeField、bakeFar）。
import { mulberry32 } from './util.js';
import { foliageMat, farTreeMat, barkMat, palmBarkMat, U } from './materials.js';
import { airDensity } from './air.js';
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
// 圆台（树干、树枝）：从 p0（半径 r0）到 p1（半径 r1），n 条边，正面朝外。
// solid：并进树冠网格里的树干，UV 落在贴图右半（不透明的密叶），靠顶点色压成树皮的深褐色
const BARK_FAR = [4.4, 2.5, 5];
function tube(mb, p0, p1, r0, r1, n, col = 1, solid = false) {
  const d = norm(sub(p1, p0));
  const t1 = norm(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const t2 = cross(d, t1);
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    const e0 = add(mul(t1, Math.cos(a0)), mul(t2, Math.sin(a0))), e1 = add(mul(t1, Math.cos(a1)), mul(t2, Math.sin(a1)));
    mb.quad([add(p0, mul(e0, r0)), add(p0, mul(e1, r0)), add(p1, mul(e1, r1)), add(p1, mul(e0, r1))],
      [e0, e1, e1, e0], solid ? [fillUV(0.2, 0.2), fillUV(0.4, 0.2), fillUV(0.4, 0.8), fillUV(0.2, 0.8)] : [[i / n, 0], [(i + 1) / n, 0], [(i + 1) / n, 1], [i / n, 1]], [col, col, col, col]);
  }
}
// 贴图左半的叶簇（离中线留一点空，缩小以后不会把右半不透明的部分混进来）
const ATLAS_CARD = [[0.012, 0.012], [0.488, 0.012], [0.488, 0.988], [0.012, 0.988]];
const fillUV = (u, v) => [0.52 + u * 0.46, 0.04 + v * 0.92];

// 阔叶树：树干 + 几根主枝，树冠是一个主团和 5–6 个大小不一的小团。
// lv：0 近处（叶片小而密，树枝分叉）、1 中等（树干并进树冠里，少画一次）。两档的骨架一样，换档时轮廓不变
const BROAD = [{ main: 78, side: 30, size: 0.8, core: 1, sides: 9 }, { main: 26, side: 9, size: 1.16, core: 0, sides: 5 }];
function broadleaf(seed, lv) {
  const Q = BROAD[lv];
  let R = mulberry32(seed);
  const crown = new MB(), wood = lv ? crown : new MB();
  const th = 2.2 + R() * 0.6;
  const lx = (R() - 0.5) * 0.4, lz = (R() - 0.5) * 0.4;
  const top = [lx, th, lz], bark = lv ? BARK_FAR : 1;
  const lobes = [{ c: [lx * 1.3, th + 1.35, lz * 1.3], r: [1.5, 1.2, 1.5], main: true }];
  const ns = 5 + Math.floor(R() * 2), a0 = R() * 6.28;
  for (let i = 0; i < ns; i++) {
    const a = a0 + (i / ns) * 6.283 + (R() - 0.5) * 0.8, d = 0.85 + R() * 0.7, rr = 0.68 + R() * 0.45;
    lobes.push({ c: [lx + Math.cos(a) * d, th + 0.55 + R() * 1.75, lz + Math.sin(a) * d], r: [rr, rr * (0.78 + R() * 0.14), rr], main: false });
  }
  if (lv) tube(wood, [0, -0.3, 0], top, 0.22, 0.13, Q.sides, bark, true);
  else {
    tube(wood, [0, -0.3, 0], [lx * 0.12, 0.35, lz * 0.12], 0.31, 0.19, Q.sides);
    tube(wood, [lx * 0.105, 0.3, lz * 0.105], top, 0.194, 0.13, Q.sides);      // 往下插进一截：两段的朝向略有不同，正好接在一起会露出一圈缝
    tube(wood, top, [lx * 1.4, th + 1.6, lz * 1.4], 0.11, 0.04, 6);
  }
  for (const lb of lobes.slice(1)) tube(wood, top, [lb.c[0] * 0.85, lb.c[1] - 0.2, lb.c[2] * 0.85], 0.09, 0.03, lv ? 3 : 6, bark, lv > 0);
  let y0 = 1e9, y1 = -1e9;
  for (const lb of lobes) { y0 = Math.min(y0, lb.c[1] - lb.r[1]); y1 = Math.max(y1, lb.c[1] + lb.r[1]); }
  const cc = [lx, (y0 + y1) / 2, lz];
  // 越靠下、越靠里越暗
  const ao = p => {
    const hy = (p[1] - y0) / (y1 - y0);
    const rad = Math.min(1, Math.hypot(p[0] - cc[0], (p[1] - cc[1]) * 1.2, p[2] - cc[2]) / 2.2);
    return 0.46 + 0.54 * Math.min(1, 0.22 + 0.45 * hy + 0.5 * rad);
  };
  R = mulberry32(seed * 31 + lv);
  for (const lb of lobes) {
    const n = lb.main ? Q.main : Q.side;
    for (let k = 0; k < n; k++) {
      let d;
      do d = [R() * 2 - 1, R() * 2 - 1, R() * 2 - 1]; while (Math.hypot(...d) > 1 || Math.hypot(...d) < 0.2);
      d = norm(d);
      if (d[1] < -0.5 && R() < 0.5) d[1] = -d[1];
      const f = 0.55 + R() * 0.5;   // 有的叶簇伸到团外面，边缘才不圆
      const c = [lb.c[0] + d[0] * lb.r[0] * f, lb.c[1] + d[1] * lb.r[1] * f, lb.c[2] + d[2] * lb.r[2] * f];
      const h = ((lb.main ? 1.0 : 0.84) + R() * 0.33) * Q.size / 2;
      const nn = norm([d[0] + (R() - 0.5) * 1.1, d[1] + (R() - 0.5) * 1.1 + 0.2, d[2] + (R() - 0.5) * 1.1]);
      const t0 = norm(cross(Math.abs(nn[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], nn)), b0 = cross(nn, t0);
      const rl = R() * 6.283, cr = Math.cos(rl), sr = Math.sin(rl);
      const t = add(mul(t0, cr), mul(b0, sr)), b = add(mul(t0, -sr), mul(b0, cr));
      const P = [add(c, add(mul(t, -h), mul(b, -h))), add(c, add(mul(t, h), mul(b, -h))), add(c, add(mul(t, h), mul(b, h))), add(c, add(mul(t, -h), mul(b, h)))];
      const N = P.map(p => norm(add(mul(norm(sub(p, lb.c)), 0.5), mul(norm(sub(p, cc)), 0.5))));
      const tint = (R() - 0.4) * 0.14, sh = 0.9 + R() * 0.2;
      const C = P.map(p => { const a = ao(p) * sh; return [a * (1 + tint), a, a * (1 - tint)]; });
      crown.quad(P, N, ATLAS_CARD, C);
    }
    // 芯：一团不透明的叶子（法线按球面算，看不出棱角），比叶片层小一圈
    const core = new T.IcosahedronGeometry(1, lb.main ? Q.core : 0), cs = lb.main ? 0.6 : 0.52;
    const m = new T.Matrix4().compose(new T.Vector3(...lb.c), new T.Quaternion(), new T.Vector3(lb.r[0] * cs, lb.r[1] * cs, lb.r[2] * cs));
    crown.geo(core, m, fillUV, p => ao(p) * 0.6, p => norm(add(mul(norm(sub(p, lb.c)), 0.5), mul(norm(sub(p, cc)), 0.5))));
  }
  return { crown: crown.build(), wood: lv ? null : wood.build() };
}

// 松树：一层层往下垂的枝。每枝沿枝轴折成“人”字形的两片（小枝往两边垂），从侧面看也有厚度；里面一个细的深绿芯挡住穿透
const CONE = [{ tiers: 23, n: 3.0, seg: 2 }, { tiers: 13, n: 2.5, seg: 1 }];
function conifer(seed, lv) {
  const Q = CONE[lv];
  let R = mulberry32(seed);
  const crown = new MB(), wood = lv ? crown : new MB();
  const H = 7.0 + R() * 0.8, slim = 0.92 + R() * 0.16;
  tube(wood, [0, -0.3, 0], [0, lv ? 1.6 : H, 0], 0.24, lv ? 0.2 : 0.04, lv ? 4 : 8, lv ? BARK_FAR : 1, lv > 0);
  R = mulberry32(seed * 31 + lv);
  const uc = 0.25, uw = 0.235;   // 贴图左半那一枝：枝轴在 u = 0.25
  for (let i = 0; i < Q.tiers; i++) {
    const tt = i / (Q.tiers - 1);
    const y = 1.0 + tt * (H - 1.35);
    const rad = (0.34 + 2.15 * Math.pow(1 - tt, 0.92)) * slim * (0.9 + R() * 0.2);
    const n = Math.max(4, Math.round(rad * Q.n + 1.4)), a0 = R() * 6.283;
    for (let k = 0; k < n; k++) {
      const a = a0 + (k / n) * 6.283 + (R() - 0.5) * 0.5;
      const dir = [Math.cos(a), 0, Math.sin(a)], s0 = [-dir[2], 0, dir[0]];
      const len = rad * (0.92 + R() * 0.3), wid = Math.min(len * (lv ? 0.56 : 0.48), 0.86);
      const droop = 0.26 + 0.34 * (1 - tt) + R() * 0.16, fold = 0.72 + R() * 0.32;
      // 枝轴：先往下垂，枝梢又往上翘一点
      const at = u => { const r = 0.06 + len * u * Math.cos(droop), dy = -Math.sin(droop) * len * u + 0.16 * len * u * u; return [dir[0] * r, y + (R() - 0.5) * 0.02 + dy, dir[2] * r]; };
      const pts = []; for (let q = 0; q <= Q.seg; q++) pts.push(at(q / Q.seg));
      const shade = p => {
        const out = Math.min(1, Math.hypot(p[0], p[2]) / Math.max(rad, 0.5));
        return (0.5 + 0.5 * Math.min(1, 0.1 + 0.4 * tt + 0.6 * out)) * 1.1;
      };
      const tint = 0.92 + R() * 0.16;
      for (let q = 0; q < Q.seg; q++) for (const sd of [-1, 1]) {
        const v0 = 0.012 + 0.976 * q / Q.seg, v1 = 0.012 + 0.976 * (q + 1) / Q.seg;
        const e = add(mul(s0, sd * Math.cos(fold) * wid), [0, -Math.sin(fold) * wid, 0]);
        const P = [pts[q], add(pts[q], e), add(pts[q + 1], e), pts[q + 1]];
        // 法线：朝外、朝上，折下去的两片各偏一点
        const nn = p => norm([dir[0] * 0.75 + s0[0] * sd * 0.45, 0.75, dir[2] * 0.75 + s0[2] * sd * 0.45].map((x, m) => x + (m === 1 ? 0 : p[m] * 0.12)));
        const u1 = uc + sd * uw, C = P.map((p, m) => shade(p) * tint * (m === 1 || m === 2 ? 0.86 : 1));
        const O = sd > 0 ? [0, 1, 2, 3] : [3, 2, 1, 0], UV = [[uc, v0], [u1, v0], [u1, v1], [uc, v1]];
        crown.quad(O.map(m => P[m]), O.map(m => nn(P[m])), O.map(m => UV[m]), O.map(m => C[m]));
      }
    }
  }
  const cone = new T.ConeGeometry(1, 1, lv ? 6 : 9, 1, true);
  const m = new T.Matrix4().compose(new T.Vector3(0, 0.9 + (H - 1.2) / 2, 0), new T.Quaternion(), new T.Vector3(0.62 * slim, H - 1.2, 0.62 * slim));
  crown.geo(cone, m, fillUV, () => 0.8, p => norm([p[0], 0.5, p[2]]));
  // 梢：两片交叉的直立小枝
  for (const a of [0.4, 0.4 + Math.PI / 2]) {
    const s = [Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4];
    const P = [[-s[0], H - 1.3, -s[2]], [s[0], H - 1.3, s[2]], [s[0], H + 0.4, s[2]], [-s[0], H + 0.4, -s[2]]];
    crown.quad(P, P.map(p => norm([p[0], 1, p[2]])), ATLAS_CARD, [0.9, 0.9, 1.05, 1.05]);
  }
  return { crown: crown.build(), wood: lv ? null : wood.build() };
}

// ---------- 远处的树：一张永远朝着镜头的贴片 ----------
// 贴图是开局时把近处的模型从侧面拍下来的（不打光，只有叶子颜色和里外深浅），光照按球面法线现算，所以和近处的树接得上。
// 每种树占贴图里一格；box = [左右各多宽, 底, 高]；up：松树的枝叶都朝上受光，法线不往下偏
const CELL = 256;
function farQuad(i, n, box, up) {
  const [hw, y0, h] = box, P = [], N = [], UV = [], C = [], id = [];
  for (let r = 0; r <= 2; r++) for (let c = 0; c <= 2; c++) {
    const u = c / 2, v = r / 2, a = u * 2 - 1, b = v * 2 - 0.9;
    P.push(a * hw, y0 + v * h, 0);
    N.push(...(up ? norm([a * 0.9, 0.75, 0.6]) : norm([a * 0.95, b * 0.75 + 0.15, Math.sqrt(Math.max(0.12, 1 - a * a * 0.8 - b * b * 0.5))])));
    UV.push((i + u) / n, v); C.push(1, 1, 1);
  }
  for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) { const a = r * 3 + c; id.push(a, a + 1, a + 4, a, a + 4, a + 3); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2));
  g.setAttribute('color', new T.Float32BufferAttribute(C, 3));
  g.setIndex(id);
  return g;
}
// 拍照：每格画大一倍再缩小（边缘的透明度才细腻），读回内存，把叶子颜色往透明处扩几圈（缩小时边缘不发黑）
function bakeFar(renderer, shots, tex) {
  const S = 2, w = CELL * shots.length, W = w * S, H = CELL * S;
  const rt = new T.WebGLRenderTarget(W, H, { minFilter: T.NearestFilter, magFilter: T.NearestFilter });
  rt.texture.encoding = T.sRGBEncoding;
  const old = renderer.getRenderTarget(), cc = renderer.getClearColor(new T.Color()), ca = renderer.getClearAlpha(), ac = renderer.autoClear;
  renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.autoClear = false; renderer.clear();
  const cam = new T.OrthographicCamera(-1, 1, 1, 0, 0.1, 40), sc = new T.Scene(), done = [];
  cam.position.z = 20;
  shots.forEach((k, i) => {
    const mk = o => { const m = new T.MeshBasicMaterial(Object.assign({ toneMapped: false, side: T.DoubleSide, fog: false }, o)); done.push(m); return m; };
    const a = new T.Mesh(k.near.crown, mk({ map: k.map, alphaTest: 0.5, vertexColors: true })), b = new T.Mesh(k.near.wood, mk({ color: new T.Color(0x6f6252).convertSRGBToLinear() }));
    sc.add(a, b);
    cam.left = -k.box[0]; cam.right = k.box[0]; cam.bottom = k.box[1]; cam.top = k.box[1] + k.box[2]; cam.updateProjectionMatrix();
    rt.viewport.set(i * H, 0, H, H); renderer.setRenderTarget(rt);
    renderer.render(sc, cam);
    sc.remove(a, b);
  });
  const px = new Uint8Array(W * H * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, W, H, px);
  renderer.setRenderTarget(old); renderer.setClearColor(cc, ca); renderer.autoClear = ac;
  rt.dispose(); for (const m of done) m.dispose();
  const out = tex.image.data;
  for (let y = 0; y < CELL; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const q = ((y * S + j) * W + x * S + i) * 4; if (px[q + 3] > 127) { r += px[q]; g += px[q + 1]; b += px[q + 2]; n++; } }
    const o = (y * w + x) * 4;
    if (n) { out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; }
    out[o + 3] = 255 * n / (S * S);
  }
  const full = new Uint8Array(w * CELL);
  for (let i = 0; i < full.length; i++) full[i] = out[i * 4 + 3] ? 1 : 0;
  for (let k = 0; k < 24; k++) {
    const add1 = [];
    for (let y = 0; y < CELL; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (full[i]) continue;
      let r = 0, g = 0, b = 0, n = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= CELL) continue;
        const j = Y * w + X; if (full[j]) { r += out[j * 4]; g += out[j * 4 + 1]; b += out[j * 4 + 2]; n++; }
      }
      if (n) add1.push(i, r / n, g / n, b / n);
    }
    for (let q = 0; q < add1.length; q += 4) { const i = add1[q]; out[i * 4] = add1[q + 1]; out[i * 4 + 1] = add1[q + 2]; out[i * 4 + 2] = add1[q + 3]; full[i] = 1; }
  }
  tex.needsUpdate = true;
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

// 每帧（真正画之前）挑树：看得见的按距离分三档写进各自的实例表。
// 影子由中档投（近处的树也用它投，少画很多小叶片），所以中档的实例表是“要画的在前，只投影的在后”；
// 画主画面时只画前一段（onBeforeRender 改 count），投影子时整张表都用。
const SHADOW_R = 95;
function treeField(scene, kinds, hi) {
  const o3 = new T.Object3D(), col = new T.Color(), fr2 = new T.Frustum(), pv = new T.Matrix4(), sp = new T.Sphere();
  const sets = kinds.filter(k => k.list.length).map(k => {
    const n = k.list.length;
    const mats = new Float32Array(n * 16), farM = new Float32Array(n * 16), cols = new Float32Array(n * 3);
    const items = k.list.map((t, i) => {
      k.place(o3, t); o3.updateMatrix(); o3.matrix.toArray(mats, i * 16);
      o3.rotation.set(0, 0, 0); o3.updateMatrix(); o3.matrix.toArray(farM, i * 16);   // 远处的贴片自己转向镜头，不带转角
      if (t.c != null) col.setHex(t.c).convertSRGBToLinear(); else col.setRGB(1, 1, 1);
      col.toArray(cols, i * 3);
      return { x: o3.position.x, y: o3.position.y + k.mid * t.s, z: o3.position.z, r: k.rad * t.s, top: o3.position.y + k.mid * t.s + k.rad * t.s, lod: -1 };
    });
    const lods = k.lods.map((g, l) => {
      const im = new T.InstancedBufferAttribute(new Float32Array(n * 16), 16), ic = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      im.setUsage(T.DynamicDrawUsage); ic.setUsage(T.DynamicDrawUsage);
      const L = { im, ic, src: l === 2 ? farM : mats, ids: new Int32Array(n).fill(-1), n: 0, draw: 0, all: 0, dirty: false, meshes: [] };
      for (const [geo, mat] of l === 2 ? [[g, k.far]] : [[g.crown, k.leaf], [g.wood, k.bark]]) {
        if (!geo) continue;
        const m = new T.InstancedMesh(geo, mat, 0);
        m.instanceMatrix = im;
        // 树皮不带色调，但 r128 里同一个材质的实例网格要么都带颜色、要么都不带，所以给一张全白的
        m.instanceColor = mat !== k.bark ? ic : new T.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
        m.frustumCulled = false; m.count = 0; m.visible = false;
        m.castShadow = l === 1 && k.cast; m.receiveShadow = l < 2;
        if (mat === k.leaf) m.customDepthMaterial = mat.userData.depth;
        if (l === 1) { m.onBeforeRender = () => { m.count = L.draw; }; m.onAfterRender = () => { m.count = L.all; }; }
        scene.add(m); L.meshes.push(m);
      }
      return L;
    });
    return { k, items, cols, lods };
  });
  const put = (L, i) => { if (L.ids[L.n] !== i) { L.ids[L.n] = i; L.dirty = true; } L.n++; };
  const flush = (S, L) => {
    if (L.dirty) {
      const A = L.im.array, C = L.ic.array;
      for (let k = 0; k < L.n; k++) {
        const i = L.ids[k];
        for (let e = 0, a = k * 16, b = i * 16; e < 16; e++) A[a + e] = L.src[b + e];
        C[k * 3] = S.cols[i * 3]; C[k * 3 + 1] = S.cols[i * 3 + 1]; C[k * 3 + 2] = S.cols[i * 3 + 2];
      }
      L.im.updateRange.count = L.n * 16; L.ic.updateRange.count = L.n * 3;
      L.im.needsUpdate = L.ic.needsUpdate = true; L.dirty = false;
    }
    if (L.n < L.ids.length) L.ids[L.n] = -1;
    L.all = L.n;
    for (const m of L.meshes) { m.count = L.n; m.visible = L.n > 0; }
  };
  const late = [], reach = [];
  const pick = camera => {
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    fr2.setFromProjectionMatrix(pv);
    const c = camera.position, lo = U.uQ.value < 0.5, R0 = lo ? 14 : 32, R1 = lo ? 45 : 85, far = U.fogFar.value;
    // 看多远按树顶高度算（和 air.js 的雾一致），每 4 米高查一次表
    for (let i = 0; i < 64; i++) reach[i] = far / airDensity(c.y, i * 4 + 4) + 2;
    for (const S of sets) {
      for (const L of S.lods) L.n = 0;
      late.length = 0;
      for (let i = 0; i < S.items.length; i++) {
        const t = S.items[i], dx = t.x - c.x, dz = t.z - c.z, dy = t.y - c.y, d2 = dx * dx + dz * dz + dy * dy, lim = reach[Math.min(63, t.top >> 2)] + t.r;
        if (d2 > lim * lim) { t.lod = -1; continue; }
        sp.center.set(t.x, t.y, t.z); sp.radius = t.r;
        const near = !lo && hi && S.k.cast && d2 < SHADOW_R * SHADOW_R, see = fr2.intersectsSphere(sp);
        if (!see && !near) continue;
        // 换档留一点余量，来回走不会闪
        const d = Math.sqrt(d2), l = d < R0 + (t.lod === 0 ? 2 : 0) ? 0 : d < R1 + (t.lod === 1 ? 5 : 0) ? 1 : 2;
        t.lod = l;
        if (see) put(S.lods[l], i);
        if (near && !(see && l === 1)) late.push(i);
      }
      for (const L of S.lods) L.draw = L.n;
      for (const i of late) put(S.lods[1], i);
      for (const L of S.lods) flush(S, L);
    }
  };
  const prev = scene.onBeforeRender;
  scene.onBeforeRender = function (r, s, camera, t) { prev.call(this, r, s, camera, t); if (camera.isPerspectiveCamera) pick(camera); };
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
  // 阔叶树（行道树、公园、住宅区）三种、松树（山里、郊外、灯塔边）两种
  const kinds = [
    ...group(L.trees, 3).map((list, v) => ({ list, near: broadleaf([101, 202, 303][v], 0), midM: broadleaf([101, 202, 303][v], 1), leaf: leafM, map: leafM.map, mid: 2.7, rad: 3.3, box: [3.2, -0.25, 6.4] })),
    ...group(L.pines, 2).map((list, v) => ({ list, near: conifer([11, 22][v], 0), midM: conifer([11, 22][v], 1), leaf: pineM, map: pineM.map, mid: 3.9, rad: 4.5, box: [3.0, -0.25, 8.7] })),
  ];
  const farTex = new T.DataTexture(new Uint8Array(CELL * kinds.length * CELL * 4), CELL * kinds.length, CELL, T.RGBAFormat);
  Object.assign(farTex, { encoding: T.sRGBEncoding, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: 4 });
  const farM = farTreeMat(farTex);
  kinds.forEach((k, i) => {
    k.lods = [k.near, k.midM, farQuad(i, kinds.length, k.box, i > 2)]; k.far = farM; k.bark = bark; k.cast = true;
    k.place = i < 3 ? (o, t) => { o.position.set(t.x, (t.y || 0) + 0.1, t.z); o.rotation.y = t.x * 1.7 + t.z * 0.9; o.scale.setScalar(t.s); }
      : (o, t) => { o.position.set(t.x, t.y || 0, t.z); o.rotation.y = t.x * 2.3; o.scale.setScalar(t.s); };
  });
  treeField(scene, kinds, hi);
  let baked = false;
  const prev = scene.onBeforeRender;
  scene.onBeforeRender = function (r, ...a) { prev.call(this, r, ...a); if (!baked) { baked = true; bakeFar(r, kinds, farTex); } };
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
