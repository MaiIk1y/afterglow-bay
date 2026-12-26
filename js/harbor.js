// 码头的样子：木栈桥、浮码头、引桥、桩子、灯、岸电桩、售票亭、渔具，还有把船系在码头上的缆绳。
// 位置都在 deck.js 里（碰撞、能不能走也用那份数据），这里只管画。
import { DECKS, DOCK_LAMPS, DOCK_PILES, DOCK_PROPS, FLOAT_Y, RAIL, dockFloor, fromBoat } from './deck.js';
import { BOX0, GeoBuilder, inst } from './geo.js';
import { haloMat, patched, vcMat } from './materials.js';
const T = window.THREE;
const { sin, cos, abs, hypot, min, max, PI } = Math;

// 材质编号（iSeed.x）；iSeed.y = 1：走道沿 z 方向
const TIMBER = 0, PLANK = 1, GRATE = 2, RUBBER = 3, WHITE = 4, WOOD = 5, STEEL = 6, DRUM = 7, BOARD = 8, NAVY = 9, ROOF = 10, ROPE = 11, GALV = 12;
const FRAG = `
int k = int(vSeed + 0.5); vec3 ln = normalize(vLN); vec3 P = vWP;
float dcam = distance(vWP, uCam), nr = 1.0 - smoothstep(16.0, 60.0, dcam), up = step(0.6, ln.y);
vec2 q = vFlags > 0.5 ? P.zx : P.xz;      // q.x 沿着走道，q.y 横过走道
vec3 col = vec3(0.4); rough_ = 0.8; metal_ = 0.0;
if (k == 0 || k == 1) {
  // 一条条横着铺的木板：旧木头发灰、开裂；浮码头是浅色的复合板
  float pw = k == 0 ? 0.185 : 0.14, u = q.x / pw, id = floor(u), aa = fwidth(u), f = fract(u), fine = clamp(1.5 - aa * 2.2, 0.0, 1.0);
  float gap = (1.0 - smoothstep(0.03, 0.03 + aa, f) * (1.0 - smoothstep(0.97 - aa, 0.97, f))) * fine, hr_ = h21(vec2(id, 3.0));
  float gr = vn(vec2(u * 5.0 + id * 3.7, q.y * 1.1 + id * 5.1)), big = vn(q * 0.55), wet = uWet * 0.6;
  if (k == 0) {
    col = mix(vec3(0.225, 0.185, 0.145), vec3(0.135, 0.115, 0.095), hr_) * (0.72 + 0.5 * gr) * (0.8 + 0.4 * big);
    float cr = smoothstep(0.80, 0.9, vn(vec2(u * 11.0, q.y * 0.9 + id * 2.3))) * nr; col *= 1.0 - 0.45 * cr;
    // 钉子
    float e = min(abs(fract(q.y / 1.2) - 0.5) * 1.2, 9.0); col = mix(col, vec3(0.05, 0.03, 0.02), nr * step(e, 0.016) * step(abs(abs(f - 0.5) - 0.25), 0.05));
    rough_ = 0.88 - 0.35 * wet;
  } else {
    col = mix(vec3(0.40, 0.365, 0.31), vec3(0.33, 0.30, 0.255), hr_) * (0.88 + 0.22 * gr) * (0.86 + 0.28 * big);
    rough_ = 0.72 - 0.35 * wet;
  }
  col = mix(col, vec3(0.018), gap * 0.9 * up); col *= mix(0.62, 1.0, up); col *= 1.0 - 0.35 * wet;
  if (up < 0.5) { float s = aline(fract(q.x / 2.4) - 0.5, 0.004); col *= 1.0 - 0.5 * s * nr; }
} else if (k == 2) {
  // 引桥：铝格栅
  vec2 g = abs(fract(q * vec2(26.0, 9.0)) - 0.5); float a = clamp(1.4 - fwidth(q.x) * 30.0, 0.0, 1.0), hole = step(g.x, 0.3) * step(g.y, 0.42);
  col = vec3(0.50, 0.52, 0.53) * mix(0.62, mix(1.0, 0.16, hole), a * up + (1.0 - up) * 0.0); if (up < 0.5) col = vec3(0.5); metal_ = 0.8; rough_ = 0.42;
} else if (k == 3) { col = vec3(0.022) * (0.8 + 0.5 * vn(P.xz * 3.0 + P.y)); rough_ = 0.82; }
else if (k == 4) { col = vec3(0.70, 0.71, 0.70) * (0.9 + 0.14 * vn(P.xz * 2.0 + P.y * 1.4)); rough_ = 0.38; }
else if (k == 5) {
  // 木桩、木梁：竖纹；水线附近发黑、长着藤壶和青苔
  float g1 = vn(vec2(atan(ln.z, ln.x) * 4.0 + (P.x + P.z) * 6.0, P.y * 1.3));
  col = mix(vec3(0.17, 0.13, 0.095), vec3(0.09, 0.072, 0.058), g1) * (0.8 + 0.4 * vn(P.xz * 1.7 + P.y * 0.6));
  float tide = 1.0 - smoothstep(-0.95, -0.45, P.y + 0.12 * vn(P.xz * 7.0)); col = mix(col, vec3(0.020, 0.030, 0.016), tide * 0.92);
  col = mix(col, vec3(0.42, 0.41, 0.36), nr * tide * smoothstep(0.7, 0.85, vn(vec2((P.x + P.z) * 22.0, P.y * 20.0))) * step(-1.6, P.y)); rough_ = mix(0.9, 0.35, tide);
} else if (k == 6) {
  // 钢管桩：灰白漆，水线附近生锈
  float a_ = atan(ln.z, ln.x), rs = smoothstep(0.35, 0.8, vn(vec2(a_ * 3.0, P.y * 0.7)) * 0.6 + 0.5 * (1.0 - smoothstep(-1.2, 0.5, P.y)));
  col = mix(vec3(0.46, 0.475, 0.48), vec3(0.17, 0.065, 0.025), rs); float tide = 1.0 - smoothstep(-0.98, -0.6, P.y + 0.1 * vn(vec2(a_ * 5.0, P.y))); col = mix(col, vec3(0.022, 0.032, 0.018), tide * 0.9); rough_ = 0.5 + 0.3 * rs;
} else if (k == 7) { col = vec3(0.12, 0.13, 0.135) * (0.8 + 0.3 * vn(P.xz * 1.3)); float s = aline(fract(q.x / 1.6) - 0.5, 0.03); col *= 1.0 - 0.8 * s; col = mix(col, vec3(0.02, 0.03, 0.016), 1.0 - smoothstep(-1.15, -0.95, P.y)); }
else if (k == 8 || k == 9) {
  // 一条条叠着的护墙板
  float y = P.y / 0.15, f = fract(y), aa = fwidth(y); col = k == 8 ? vec3(0.72, 0.71, 0.67) : vec3(0.02, 0.045, 0.10);
  col *= (0.93 + 0.1 * vn(vec2((P.x + P.z) * 1.4, y * 2.0))) * (1.0 - 0.45 * (1.0 - smoothstep(0.06, 0.06 + aa * 1.2, f)) * clamp(1.5 - aa * 2.0, 0.0, 1.0) * step(abs(ln.y), 0.5)); rough_ = 0.5;
} else if (k == 10) {
  float row = floor(vLoc.z / 0.24), u = vLoc.x / 0.32 + 0.5 * mod(row, 2.0), a = clamp(1.4 - fwidth(vLoc.z) * 7.0, 0.0, 1.0);
  col = vec3(0.045, 0.072, 0.105) * (0.75 + 0.5 * h21(vec2(floor(u), row))) * (1.0 - 0.5 * a * max(aline(fract(vLoc.z / 0.24) - 0.02, 0.06), aline(fract(u) - 0.02, 0.03))); rough_ = 0.78;
} else if (k == 11) { float s = sin((P.x + P.z) * 90.0 + P.y * 160.0); col = vec3(0.50, 0.43, 0.31) * (0.85 + 0.15 * s * nr); rough_ = 0.95; }
else { col = vec3(0.52, 0.54, 0.55); metal_ = 0.85; rough_ = 0.4; }
diffuseColor.rgb = col;`;
const dockMat = () => patched('dock', FRAG, {}, { defines: { USE_ISEED: '' } });

export function buildHarbor(scene, W) {
  const B = [], mat = dockMat(), box = (x, y, z, w, h, d, k, f = 0, o) => B.push(Object.assign({ x, y, z, w, h, d, k, f }, o));
  const draw = (geo, list, cast = true) => { const g = geo.clone(); g.setAttribute('iSeed', new T.InstancedBufferAttribute(new Float32Array(list.flatMap(b => [b.k, b.f || 0])), 2)); return inst(scene, g, mat, list, (o, b) => { o.position.set(b.x, b.y, b.z); o.rotation.set(b.rx || 0, b.ry || 0, b.rz || 0, 'YXZ'); o.scale.set(b.w, b.h, b.d); }, cast, true); };

  // ---- 桥面 ----
  for (const d of DECKS) {
    const X = d.run === 'x', cx = (d.x0 + d.x1) / 2, cz = (d.z0 + d.z1) / 2, L = X ? d.x1 - d.x0 : d.z1 - d.z0, Wd = X ? d.z1 - d.z0 : d.x1 - d.x0, dy = d.y1 - d.y0, my = (d.y0 + d.y1) / 2, f = X ? 0 : 1;
    const LL = hypot(L, dy), a = Math.atan2(dy, L), rot = X ? { rz: a } : { rx: -a };
    // 沿着走道的一根长条：off 横向偏多少，t 顶面比桥面低多少
    const bar = (off, w, h, t, k, len = LL) => box(X ? cx + sin(a) * (t + h) : cx + off, my - t - h, X ? cz + off : cz + sin(a) * (t + h), X ? len : w, h, X ? w : len, k, f, rot);
    if (d.k === 'timber') {
      bar(0, Wd, 0.07, 0, TIMBER);
      const n = max(2, Math.round(Wd / 1.6) + 1); for (let i = 0; i < n; i++) bar((i / (n - 1) - 0.5) * (Wd - 0.34), 0.16, 0.26, 0.07, WOOD);
      if (!dy && L > 8) for (let u = 1; u < L; u += 6.44) box(X ? d.x0 + u : cx, my - 0.6, X ? cz : d.z0 + u, X ? 0.26 : Wd - 0.1, 0.27, X ? Wd - 0.1 : 0.26, WOOD, f);
      if (!dy && Wd < 6) for (const e of [-1, 1]) if (d.x1 < -53 || e < 0) bar(e * (Wd / 2 - 0.07), 0.13, 0.12, -0.13, WOOD);
    } else if (d.k === 'float') {
      bar(0, Wd - 0.08, 0.1, 0, PLANK); bar(0, Wd - 0.2, 0.22, 0.1, GALV); bar(0, Wd - 0.34, 0.85, 0.3, DRUM);
      for (const e of [-1, 1]) bar(e * (Wd / 2 - 0.03), 0.07, 0.17, 0.02, RUBBER);
      box(X ? d.x0 + 0.03 : cx, my - 0.19, X ? cz : d.z0 + 0.03, X ? 0.07 : Wd, 0.17, X ? Wd : 0.07, RUBBER, f); box(X ? d.x1 - 0.03 : cx, my - 0.19, X ? cz : d.z1 - 0.03, X ? 0.07 : Wd, 0.17, X ? Wd : 0.07, RUBBER, f);
    } else {
      const g = d.k === 'gang'; bar(0, Wd - 0.1, 0.05, 0, GRATE);
      for (const e of [-1, 1]) {
        bar(e * (Wd / 2 - 0.04), 0.08, g ? 0.2 : 0.07, g ? -0.06 : 0, GALV); if (!g) continue;
        for (const [h, w] of [[1.0, 0.055], [0.55, 0.035]]) bar(e * (Wd / 2 + 0.02), w, w, -h, GALV);
        const n = Math.round(L / 1.5); for (let i = 0; i <= n; i++) { const u = i / n; box(X ? d.x0 + L * u : cx + e * (Wd / 2 + 0.02), d.y0 + dy * u - 0.05, X ? cz + e * (Wd / 2 + 0.02) : d.z0 + L * u, 0.045, 1.05, 0.045, GALV, f); }
      }
    }
  }

  // ---- 摆在码头上的东西 ----
  const S = new GeoBuilder(), M = new T.Matrix4(), cyl = new T.CylinderGeometry(1, 1, 1, 14), ball = new T.SphereGeometry(1, 12, 8), tor = new T.TorusGeometry(1, 0.13, 6, 18).rotateX(PI / 2), lumps = new T.IcosahedronGeometry(1, 2), halos = [];
  { const p = lumps.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.16 * sin(x * 7 + z * 5) + 0.12 * sin(y * 9 + x * 4) + 0.1 * cos(z * 11); p.setXYZ(i, x * k, y * k, z * k); } lumps.computeVertexNormals(); }
  let sd = 97; const R = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }, pk = a => a[Math.floor(R() * a.length)];
  const put = (o, fn) => { const g = new GeoBuilder(); fn(g); S.merge(g, M.makeRotationY(o.ry || 0).setPosition(o.x, o.y, o.z)); };
  for (const o of DOCK_PROPS) {
    const c = cos(o.ry || 0), s = sin(o.ry || 0), at = (x, y, z, w, h, d, k) => box(o.x + x * c + z * s, o.y + y, o.z - x * s + z * c, w, h, d, k, 0, { ry: o.ry || 0 });
    if (o.k === 'crates') put(o, g => {
      const C = [0x2b62a8, 0xd9631e, 0xd8d6cf, 0x3f8f7a, 0x2b62a8];
      for (const [x, n] of [[-0.33, 2 + Math.floor(R() * 3)], [0.35, 1 + Math.floor(R() * 3)]]) for (let i = 0; i < n; i++) {
        const cl = pk(C), a = (R() - 0.5) * 0.14, y = 0.01 + i * 0.27, xx = x + (R() - 0.5) * 0.05;
        g.box(xx, y + 0.02, 0, 0.6, 0.03, 0.42, cl, 0, a); for (const e of [-1, 1]) { g.box(xx + e * 0.285 * cos(a), y + 0.13, -e * 0.285 * sin(a), 0.03, 0.24, 0.42, cl, 0, a); g.box(xx + e * 0.195 * sin(a), y + 0.13, e * 0.195 * cos(a), 0.6, 0.24, 0.03, cl, 0, a); }
        if (i === n - 1 && R() < 0.75) { const f = R() < 0.5; for (let q = 0; q < 9; q++) g.geo(ball, xx + (R() - 0.5) * 0.44, y + 0.12 + R() * 0.05, (R() - 0.5) * 0.28, f ? 0.13 : 0.06, 0.03, f ? 0.035 : 0.06, f ? 0xa9b8c0 : 0xdfeaf0, 0, R() * 3); }
      }
    });
    else if (o.k === 'pots') put(o, g => {
      const n = 2 + Math.floor(R() * 2);
      for (let i = 0; i < n; i++) for (const x of i < 1 ? [-0.38, 0.38] : [(R() - 0.5) * 0.2]) {
        const y = i * 0.34, w = 0.35, d = 0.26, C = 0x2f3a36;
        for (const e of [-1, 1]) for (const q of [-1, 1]) { g.box(x + e * w, y + 0.17, q * d, 0.02, 0.33, 0.02, C); g.box(x, y + 0.17 + q * 0.155, e * d, w * 2, 0.02, 0.02, C); g.box(x + e * w, y + 0.17 + q * 0.155, 0, 0.02, 0.02, d * 2, C); }
        for (let t = -3; t <= 3; t++) { g.box(x + t * 0.095, y + 0.32, 0, 0.008, 0.008, d * 2, 0x3f6b57); g.box(x + t * 0.095, y + 0.17, d, 0.008, 0.31, 0.008, 0x3f6b57); g.box(x + t * 0.095, y + 0.17, -d, 0.008, 0.31, 0.008, 0x3f6b57); }
        for (let t = -2; t <= 2; t++) { g.box(x, y + 0.32, t * 0.095, w * 2, 0.008, 0.008, 0x3f6b57); g.box(x, y + 0.17 + t * 0.055, d, w * 2, 0.008, 0.008, 0x3f6b57); g.box(x, y + 0.17 + t * 0.055, -d, w * 2, 0.008, 0.008, 0x3f6b57); }
        g.geo(ball, x + 0.16, y + 0.1, 0.05, 0.07, 0.07, 0.07, 0xe0641c);
      }
    });
    else if (o.k === 'net') put(o, g => {
      const C = pk([0x1f5f58, 0x2f6f3f, 0x8a4a22, 0x2a5a78]);
      g.geo(lumps, 0, 0.1, 0, 0.75, 0.3, 0.42, C, 0, R() * 3); g.geo(lumps, 0.5, 0.06, 0.05, 0.42, 0.2, 0.34, C, 0, R() * 3); g.geo(lumps, -0.45, 0.08, 0, 0.4, 0.17, 0.3, C, 0, R() * 3);
      for (let i = 0; i < 16; i++) { const a = i * 0.7 + R(), r = 0.25 + R() * 0.55; g.geo(ball, cos(a) * r, 0.1 + 0.26 * max(0, 1 - r * 1.1), sin(a) * r * 0.55, 0.045, 0.045, 0.06, 0xe8a01c, 0, a); }
    });
    else if (o.k === 'drums') put(o, g => { for (const [x, z, cl] of [[-0.32, 0, 0x2358a0], [0.3, 0.02, 0x2358a0], [0, 0.0, 0]].slice(0, 2)) { g.geo(cyl, x, 0.44, z, 0.285, 0.88, 0.285, cl); for (const y of [0.02, 0.3, 0.59, 0.87]) g.geo(cyl, x, y, z, 0.298, 0.03, 0.298, cl); g.geo(cyl, x + 0.12, 0.89, z, 0.04, 0.03, 0.04, 0x16171a); } });
    else if (o.k === 'buoys') put(o, g => { for (const [x, y, z, r, cl] of [[-0.3, 0.24, 0, 0.24, 0xe0641c], [0.22, 0.26, 0.06, 0.26, 0xe0641c], [-0.02, 0.62, 0.02, 0.22, 0xf0ead8], [0.62, 0.2, -0.04, 0.2, 0xd21f3a]]) { g.geo(ball, x, y, z, r, r * 1.08, r, cl); g.geo(cyl, x, y + r * 1.1, z, 0.045, 0.08, 0.045, 0x16171a); } });
    else if (o.k === 'coil') put(o, g => { for (let i = 0; i < 4; i++) g.geo(tor, (R() - 0.5) * 0.05, 0.05 + i * 0.075, (R() - 0.5) * 0.05, 0.34 - i * 0.02, 0.5, 0.34 - i * 0.02, 0xb59b6a); });
    else if (o.k === 'power') { at(0, 0, 0, 0.2, 0.92, 0.16, WHITE); at(0, 0.92, 0, 0.24, 0.05, 0.2, NAVY); put(o, g => { g.box(0, 1.0, 0, 0.17, 0.07, 0.13, 0x6fc8ff, 1.2); for (const y of [0.62, 0.42]) g.box(0, y, 0.083, 0.1, 0.12, 0.012, 0x1d2a36); }); halos.push({ x: o.x, y: o.y + 1.02, z: o.z, s: 0.9, c: 0x3f9fff }); }
    else if (o.k === 'bench') { for (const z of [-0.14, 0, 0.14]) at(0, 0.42, z, 1.6, 0.04, 0.12, TIMBER); for (const x of [-0.62, 0.62]) at(x, 0, 0, 0.07, 0.42, 0.38, WOOD); for (const y of [0.58, 0.74]) at(0, y, -0.23, 1.6, 0.11, 0.035, TIMBER); for (const x of [-0.62, 0.62]) at(x, 0.4, -0.2, 0.06, 0.46, 0.05, WOOD); }
    else if (o.k === 'gate') { for (const e of [-1, 1]) { at(e * o.w / 2, -0.8, 0, 0.24, 4.5, 0.24, WHITE); at(e * o.w / 2, 3.7, 0, 0.34, 0.08, 0.34, NAVY); put({ x: o.x + e * o.w / 2 * c, y: o.y, z: o.z - e * o.w / 2 * s, ry: o.ry }, g => g.geo(ball, 0, 3.92, 0, 0.13, 0.13, 0.13, 0xffe2b0, 1.3)); halos.push({ x: o.x + e * o.w / 2 * c, y: o.y + 3.92, z: o.z - e * o.w / 2 * s, s: 2.2, c: 0xffd08a }); } at(0, 2.78, 0, o.w, 0.16, 0.16, WHITE); at(0, 3.66, 0, o.w, 0.12, 0.16, WHITE); at(0, 2.86, -0.02, 4.8, 0.86, 0.1, NAVY); }
    else if (o.k === 'post') { for (const e of [-1, 1]) at(e * (o.w / 2 - 0.15), -0.6, 0, 0.09, o.h + 0.6 + 0.7, 0.09, WHITE); at(0, o.h - 0.05, 0.04, o.w + 0.06, 0.72 + (o.w > 2.6 ? 0.1 : 0), 0.05, NAVY); }
    else if (o.k === 'hut') {
      // 售票亭：白护墙板、蓝屋顶、朝栈桥开着的大窗口
      const w = 5.6, d = 3.6, zf = -1.8, H = 2.55;
      at(0, 0, d / 2 - 0.06, w, H, 0.12, BOARD); for (const e of [-1, 1]) { at(e * (w / 2 - 0.06), 0, 0, 0.12, H, d, BOARD); at(e * (w / 2 - 0.5), 0, zf + 0.06, 1.0, H, 0.12, BOARD); at(e * w / 2, 0, zf, 0.16, H, 0.16, WHITE); }
      at(0, 0, zf + 0.06, w - 1.6, 1.0, 0.12, BOARD); at(0, 1.0, zf + 0.02, w - 1.7, 0.06, 0.55, TIMBER); at(0, 2.2, zf + 0.06, w - 1.6, 0.35, 0.12, NAVY); at(0, H, 0, w, 0.05, d, WHITE); at(0, 0, 0, w, 0.03, d, TIMBER);
      const sl = 0.42, half = d / 2 + 0.55, rl = half / cos(sl); for (const e of [-1, 1]) B.push({ x: o.x, y: o.y + H + 0.34, z: o.z + e * half / 2, w: w + 0.7, h: 0.09, d: rl + 0.02, k: ROOF, f: 0, rx: e * sl });
      { const tn = Math.tan(sl), y0 = H + 0.34 + tn * (half / 2 - d / 2), hh = tn * d / 2; for (const e of [-1, 1]) { at(e * (w / 2 - 0.06), H, 0, 0.12, max(0.02, y0 - H), d, BOARD); for (let i = 0; i < 14; i++) at(e * (w / 2 - 0.06), y0 + hh * i / 14, 0, 0.12, hh / 14 + 0.01, d * (1 - (i + 0.6) / 14), BOARD); } at(0, H, zf + 0.06, w, max(0.02, y0 - H), 0.12, NAVY); at(0, H, -zf - 0.06, w, max(0.02, y0 - H), 0.12, BOARD); }
      at(0, 0.03, d / 2 - 0.135, w - 0.26, H - 0.03, 0.03, WOOD); for (const e of [-1, 1]) at(e * (w / 2 - 0.135), 0.03, 0, 0.03, H - 0.03, d - 0.26, WOOD);
      put(o, g => {
        g.box(0, 2.46, 0.2, 1.2, 0.05, 0.14, 0xfff0d0, 1.6); g.box(0, 1.35, d / 2 - 0.15, 3.6, 0.03, 0.3, 0x8a6a48); g.box(0, 1.8, d / 2 - 0.15, 3.6, 0.03, 0.3, 0x8a6a48);
        for (let i = 0; i < 7; i++) { g.box(-1.6 + i * 0.52, 1.57, d / 2 - 0.16, 0.34, 0.4, 0.12, pk([0xe0641c, 0xe0641c, 0xf2c014])); g.box(-1.6 + i * 0.52, 1.95, d / 2 - 0.16, 0.2, 0.26, 0.16, pk([0x2b62a8, 0xf0ead8, 0xd21f3a, 0x3f8f7a])); }
        g.box(1.1, 1.18, zf + 0.05, 0.34, 0.24, 0.04, 0x16171a); g.box(1.1, 1.18, zf + 0.075, 0.3, 0.2, 0.01, 0x6fc8e8, 0.8); g.box(-0.9, 1.08, zf, 0.3, 0.03, 0.22, 0xf0ead8);
        for (const e of [-1, 1]) { g.geo(tor, e * (w / 2 - 0.5), 1.6, zf - 0.05, 0.28, 0.5, 0.28, 0xf0ead8, 0, 0, PI / 2); for (let q = 0; q < 4; q++) { const a = q * PI / 2 + PI / 4; g.box(e * (w / 2 - 0.5) + cos(a) * 0.28, 1.6 + sin(a) * 0.28, zf - 0.05, 0.1, 0.1, 0.09, 0xd8341c, 0, 0, 0, a); } }
      });
      halos.push({ x: o.x, y: o.y + 2.4, z: o.z + 0.1, s: 2.2, c: 0xffd8a0 });
    }
  }

  draw(BOX0, B);
  // ---- 桩子 ----
  const P1 = new T.CylinderGeometry(1, 1.04, 1, 14, 1).translate(0, 0.5, 0), cone = new T.ConeGeometry(1, 1, 14).translate(0, 0.5, 0), st = [], wd = [], cp = [];
  for (const [x, z, r, k, h] of DOCK_PILES) { const top = h ?? (k === 'wood' ? 0.35 : 1.6); (k === 'wood' ? wd : st).push({ x, y: -7, z, w: r, h: top + 7, d: r, k: k === 'wood' ? WOOD : STEEL }); cp.push({ x, y: top, z, w: r * 1.12, h: k === 'wood' ? 0.05 : 0.26, d: r * 1.12, k: k === 'wood' ? RUBBER : WHITE }); }
  draw(P1, st.concat(wd)); draw(cone, cp);

  // ---- 灯：一根细杆子，顶上一个圆罩 ----
  const lg = new GeoBuilder();
  lg.geo(cyl, 0, 0.04, 0, 0.11, 0.08, 0.11, 0x2b2f36); lg.geo(cyl, 0, 1.2, 0, 0.038, 2.4, 0.038, 0x3a4048); lg.geo(cyl, 0, 2.42, 0, 0.13, 0.13, 0.13, 0xffe2b0, 1.5); lg.geo(cyl, 0, 2.5, 0, 0.21, 0.035, 0.21, 0x2b2f36); lg.geo(ball, 0, 2.51, 0, 0.17, 0.07, 0.17, 0x2b2f36);
  inst(scene, lg.build(), vcMat('static'), DOCK_LAMPS, (o, l) => o.position.set(l[0], l[2], l[1]), true, true);
  for (const l of DOCK_LAMPS) halos.push({ x: l[0], y: l[2] + 2.42, z: l[1], s: 3.4, c: 0xffcf90 });
  inst(scene, new T.PlaneGeometry(1, 1), haloMat(), halos, (o, h) => { o.position.set(h.x, h.y, h.z); o.scale.set(h.s, h.s, h.s); }, false, false);

  // ---- 系缆的羊角桩 ----
  const cg = new GeoBuilder(); cg.box(0, 0.03, 0, 0.1, 0.06, 0.05, 0x9aa0a4); cg.box(0, 0.075, 0, 0.27, 0.035, 0.04, 0xb4babd);
  const cl = [];
  for (const d of DECKS) if (d.k === 'float') { const X = d.run === 'x', L = X ? d.x1 - d.x0 : d.z1 - d.z0, w = (X ? d.z1 - d.z0 : d.x1 - d.x0) / 2 - 0.13, n = max(2, Math.round(L / 4.2)); for (let i = 0; i < n; i++) for (const e of [-1, 1]) { const u = (i + 0.5) / n * L; cl.push(X ? [d.x0 + u, (d.z0 + d.z1) / 2 + e * w, 0] : [(d.x0 + d.x1) / 2 + e * w, d.z0 + u, PI / 2]); } }
  inst(scene, cg.build(), vcMat('static'), cl, (o, c) => { o.position.set(c[0], FLOAT_Y, c[1]); o.rotation.y = c[2]; }, false, true);

  const m = new T.Mesh(S.build(), vcMat('static')); m.castShadow = true; m.receiveShadow = true; scene.add(m);
  // 绳子栏杆
  W.dockRail = RAIL.flatMap(([x0, z0, x1, z1]) => [1.22, 0.82].map(y => ({ a: [x0, y, z0], b: [x1, y, z1], s: 0.14, r: 0.018 })));
}

// ---------- 缆绳 ----------
// 一根绳子：两头的位置、中间垂下去多少、粗细。码头栏杆的绳子不动；系船的缆绳跟着船晃
const RF = 'float tw_ = sin(vRp.x * 150.0 + vRp.y * 6.28); diffuseColor.rgb = vRc * (0.82 + 0.18 * tw_ * (1.0 - smoothstep(6.0, 18.0, distance(vWP, uCam)))); rough_ = 0.95;';
const ropeMat = () => patched('rope', RF, {}, {
  post: sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <uv_pars_vertex>', 'attribute vec4 rA, rB; attribute vec3 rC; varying vec2 vRp; varying vec3 vRc; vec3 rP_;\n#include <uv_pars_vertex>')
      .replace('#include <beginnormal_vertex>', `
float t_ = position.y; vec3 d_ = rB.xyz - rA.xyz; vec3 tg_ = normalize(d_ + vec3(0.0, -rA.w * 4.0 * (1.0 - 2.0 * t_), 0.0) + vec3(1e-4, 0.0, 0.0));
vec3 s_ = normalize(cross(tg_, abs(tg_.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0))), u_ = cross(s_, tg_);
vec3 objectNormal = s_ * position.x + u_ * position.z;
vec3 c_ = rA.xyz + d_ * t_ - vec3(0.0, rA.w * 4.0 * t_ * (1.0 - t_), 0.0);
rP_ = c_ + objectNormal * max(rB.w, distance(c_, cameraPosition) * 0.0007); vRp = vec2(t_ * length(d_), atan(position.z, position.x)); vRc = rC;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = rP_;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <uv_pars_fragment>', 'varying vec2 vRp; varying vec3 vRc;\n#include <uv_pars_fragment>');
  },
});
const q_ = { x: 0, z: 0 };
export class Ropes {
  constructor(G, max_ = 220) {
    this.G = G; this.max = max_; this.rail = G.W.dockRail || [];
    const g = new T.InstancedBufferGeometry(), c = new T.CylinderGeometry(1, 1, 1, 5, 12, true).translate(0, 0.5, 0); g.index = c.index; g.attributes.position = c.attributes.position; g.attributes.normal = c.attributes.normal;
    const at = (n, k) => { const a = new T.InstancedBufferAttribute(new Float32Array(max_ * k), k); a.setUsage(T.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.A = at('rA', 4); this.B = at('rB', 4); this.C = at('rC', 3); g.instanceCount = 0; this.g = g;
    const m = (this.mesh = new T.Mesh(g, ropeMat())); m.frustumCulled = false; m.receiveShadow = true; G.scene.add(m);
  }
  // 船上的系缆点 → 码头上最近的一处；船停进来的时候算一次
  moor(b) {
    const t = b.t, hl = t.L / 2, L = []; b.ropes = L; if (!t.sh) return;
    const sheer = z => { const f = Math.min(15.999, max(0, (z / t.L + 0.5) * 16)), i = Math.floor(f); return t.sh[i] + (t.sh[i + 1] - t.sh[i]) * (f - i); }, hw = z => { const f = Math.min(15.999, max(0, (z / t.L + 0.5) * 16)), i = Math.floor(f); return t.b[i] + (t.b[i + 1] - t.b[i]) * (f - i); };
    if (b.anchor) { const z = hl * 0.96, y = sheer(z), e = fromBoat(b, 0, hl + 7); L.push({ x: 0, y, z, b: [e.x, -4.5, e.z], s: 0.3 }); return; }
    if (t.fixed && b.home.a === 'port') {
      // 大船：船头船尾各两根粗缆系到岸边
      const sg = b.z > 990 ? Math.sign(cos(b.h) === 0 ? 1 : sin(b.h)) : 1;
      for (const [z, dz] of [[0.86, 9], [0.7, 16], [-0.86, -9], [-0.72, -16]]) { const p = fromBoat(b, 0, z * hl + dz), x = sg * hw(z * hl) * 0.9; L.push({ x, y: sheer(z * hl), z: z * hl, b: [p.x, 0.45, 993.8], s: 0.5, r: 0.045 }); }
      return;
    }
    for (const [fx, fz] of [[1, -0.92], [-1, -0.92], [1, 0.62], [-1, 0.62], [1, -0.2], [-1, -0.2]]) {
      const z = fz * hl, x = fx * hw(z) * 0.92, w = fromBoat(b, x, z, q_), X = w.x, Z = w.z; let best = 6.5 + t.len * 0.03, P = null;
      // 往四周找最近的码头边：每圈多退一点，绳子不要太短
      for (let r = 0.5; r < best; r += 0.4) for (let a = 0; a < 16; a++) { const c = cos(a * PI / 8), s = sin(a * PI / 8), px = X + s * r, pz = Z + c * r, f = dockFloor(px, pz, 1.2); if (f < -50 || r >= best) continue; best = r; P = [px + s * 0.12, f + 0.07, pz + c * 0.12]; }
      if (!P || (abs(fz) < 0.3 && L.length > 3)) continue;
      L.push({ x, y: sheer(z) + 0.02, z, b: P, s: 0.08 + best * 0.05 });
    }
  }
  update(list, cp) {
    const A = this.A.array, B = this.B.array, C = this.C.array, inV = this.G.inView; let n = 0;
    const put = (x0, y0, z0, x1, y1, z1, s, r, c) => { if (n >= this.max) return; const i = n * 4, j = n * 3; A[i] = x0; A[i + 1] = y0; A[i + 2] = z0; A[i + 3] = s; B[i] = x1; B[i + 1] = y1; B[i + 2] = z1; B[i + 3] = r; C[j] = c[0]; C[j + 1] = c[1]; C[j + 2] = c[2]; n++; };
    if (hypot(cp.x + 68, cp.z - 200) < 130) for (const r of this.rail) put(...r.a, ...r.b, r.s, r.r, RC[0]);
    for (const b of list) {
      if (b.live || b.gone || b.sunk || b.kind === 'stolen' || b.dd === undefined) continue;
      const R = 80 + b.t.len, dx = b.x - cp.x, dz = b.z - cp.z; if (dx * dx + dz * dz > R * R || !inV(b.x, b.z, b.t.len)) continue;
      if (!b.ropes) this.moor(b);
      const e = b.mesh.matrix.elements;
      for (const r of b.ropes) put(e[0] * r.x + e[4] * r.y + e[8] * r.z + e[12], e[1] * r.x + e[5] * r.y + e[9] * r.z + e[13], e[2] * r.x + e[6] * r.y + e[10] * r.z + e[14], r.b[0], r.b[1], r.b[2], r.s, r.r || 0.013, RC[b.id % 3]);
    }
    this.g.instanceCount = n; this.mesh.visible = n > 0; this.A.needsUpdate = this.B.needsUpdate = this.C.needsUpdate = true;
  }
}
const RC = [[0.52, 0.45, 0.33], [0.62, 0.62, 0.58], [0.05, 0.08, 0.16]];
