// 沙滩上的两处场地和海上跳台：摩托艇码头边的赛会营地、游艇会旁边的救生站。这里只有摆放和模型
// （world.js 建城市时调用，不能引用会引用 world.js 的模块），比赛和救人的规则在 regatta.js、rescue.js。
import { GeoBuilder } from './geo.js';
import { vcMat, patched } from './materials.js';
import { beachH } from './sea.js';
import { KICK, KICKS, kickRise, SHOWBOATS } from './deck.js';
const T = window.THREE, { PI, sin, cos, atan2, hypot, SQRT2 } = Math;

// 赛会营地：帐篷中心；救生站：塔的中心、木地板比 0 高多少
export const CAMP = { x: -44.8, z: 450.2, me: { x: -46.9, z: 446.2, h: -PI / 2 } };
export const POST = { x: -54.5, z: 228, y: 1.72, me: { x: -47.6, z: 224.6, h: -PI / 2 } };
// 沙滩上一共三座救生塔，样子都一样；第一座是救生站
export const TOWERS = [228, 474, 700];
const P = POST, DX = [P.x - 1.9, P.x + 1.9], DZ = [P.z - 1.6, P.z + 1.6], HX = [P.x - 0.15, P.x + 1.8], HZ = [P.z - 1.35, P.z + 1.35], SX = P.x - 1.0, SZ1 = DZ[1] + 3.0;

// 救生塔上能站人的地方：木地板和南边的楼梯；y 是人现在的高度
export function postFloor(x, z, y) {
  if (x < DX[0] || x > DX[1]) return -99; const t = TOWERS.find(t => z > t - 1.7 && z < t + 5); if (t === undefined) return -99; z += P.z - t;
  if (z < DZ[0] || z > SZ1) return -99;
  const h = z < DZ[1] ? P.y : Math.abs(x - SX) < 0.52 ? P.y - (P.y - beachH(SX)) * ((z - DZ[1]) / (SZ1 - DZ[1])) : -99; return h < y + 0.7 ? h : -99;
}

export function siteBeach(L, col) {
  // 先清场：营地和救生站里不留棕榈、遮阳伞
  const inS = (x, z) => (x > -62 && x < -35 && z > 442 && z < 460) || (x > -63 && x < -38 && z > 216 && z < 238) || (x > -60 && x < -48 && TOWERS.some(t => z > t - 5 && z < t + 8));
  L.palms = L.palms.filter(o => !inS(o.x, o.z)); L.umbrellas = L.umbrellas.filter(o => !inS(o.x, o.z));
  L.boxes = L.boxes.filter(o => !(o.x1 - o.x0 < 1 && o.z1 - o.z0 < 1 && inS((o.x0 + o.x1) / 2, (o.z0 + o.z1) / 2)));
  const S = (text, sub, x, y, z, w, h, ry, bg, fg) => L.signs.push({ text, sub, x, y, z, w, h, ry, bg, fg });
  // ---- 赛会营地 ----
  const C = CAMP; for (const a of [-1, 1]) for (const b of [-1, 1]) col(C.x + a * 2.1 - 0.06, C.z + b * 2.1 - 0.06, C.x + a * 2.1 + 0.06, C.z + b * 2.1 + 0.06, 2.3, -0.3);
  col(C.x + 0.35, C.z - 1.15, C.x + 1.1, C.z + 1.15, 0.78, -0.3); col(C.x - 2.75, C.z + 3.0, C.x - 2.45, C.z + 5.0, 2.0, -0.4);
  S('晚霞杯水上赛', '三场 · 前三名都有奖', C.x - 2.44, 1.18, C.z + 4.0, 1.9, 1.16, PI / 2, '#1d3b46', '#ffcf4a'); S('晚霞杯水上赛', '三场 · 前三名都有奖', C.x - 2.72, 1.18, C.z + 4.0, 1.9, 1.16, -PI / 2, '#1d3b46', '#ffcf4a');
  S('报名处', '', C.x + 2.235, 2.32, C.z, 1.5, 0.3, PI / 2, '#f6efe0', '#c9481e');
  L.glows.push({ x: C.x, z: C.z, rx: 7, rz: 7, k: 0.62, c: '255,214,160' }); L.places.camp = { x: C.x, z: C.z };
  L.places.givers.push({ id: 'regatta', name: '水上赛会 · 阿豹', who: '阿豹', x: -49.2, z: 446.3, h: PI / 2, color: 0x35c8e0 });
  // ---- 救生站 ----
  const g0 = beachH(P.x) - 0.3; for (const t of TOWERS) { const o = t - P.z, put = (a, b, c, d, h, y) => col(a, b + o, c, d + o, h, y);
  for (const x of [DX[0] + 0.25, DX[1] - 0.25]) for (const z of [DZ[0] + 0.25, DZ[1] - 0.25]) put(x - 0.1, z - 0.1, x + 0.1, z + 0.1, P.y - 0.15, g0);
  put(HX[0], HZ[0], HX[1], HZ[1], P.y + 2.9, P.y - 0.1);
  for (const q of [[DX[0], DZ[0], DX[0] + 0.07, DZ[1]], [DX[0], DZ[0], HX[0], DZ[0] + 0.07], [DX[0], DZ[1] - 0.07, SX - 0.5, DZ[1]], [SX + 0.5, DZ[1] - 0.07, HX[0] + 0.1, DZ[1]]]) put(q[0], q[1], q[2], q[3], P.y + 0.95, P.y - 0.05);
  for (const e of [-1, 1]) put(SX + e * 0.56 - 0.05, DZ[1] + 0.3, SX + e * 0.56 + 0.05, SZ1 - 0.5, P.y + 0.6, g0);
  S(o ? '救生塔' : '救生站', 'LIFEGUARD', DX[0] - 0.235, P.y + 2.34, P.z + o, 1.7, 0.56, -PI / 2, '#c9281e', '#ffffff'); L.glows.push({ x: P.x - 1, z: t, rx: 8, rz: 8, k: 0.5, c: '255,222,170' }); }
  S('救生站', 'LIFEGUARD', HX[1] + 0.03, P.y + 1.55, P.z - 0.55, 1.3, 0.42, PI / 2, '#c9281e', '#ffffff');
  S('救生站', '有人溺水请大声呼救', HX[0] + 0.98, P.y + 1.5, HZ[0] - 0.03, 1.6, 0.46, PI, '#c9281e', '#ffffff');
  L.places.post = { x: P.x, z: P.z };
  L.places.givers.push({ id: 'rescue', name: '海岸救生队 · 阿澜', who: '阿澜', x: -49.6, z: 223.4, h: PI / 2, color: 0xff7a5a });
}

// ---------- 刀旗：布面会被风吹得轻轻摆 ----------
function flagTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 896; const g = c.getContext('2d'), q = g.createLinearGradient(0, 0, 0, 896);
  q.addColorStop(0, '#ffb52e'); q.addColorStop(0.5, '#f2622a'); q.addColorStop(1, '#c42f4b'); g.fillStyle = q; g.fillRect(0, 0, 256, 896);
  g.fillStyle = 'rgba(255,255,255,.16)'; for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(0, 110 + i * 130); g.bezierCurveTo(90, 60 + i * 130, 160, 170 + i * 130, 256, 110 + i * 130); g.lineTo(256, 140 + i * 130); g.bezierCurveTo(160, 205 + i * 130, 90, 90 + i * 130, 0, 145 + i * 130); g.fill(); }
  g.fillStyle = '#fff8ea'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '400 176px "ZCOOL QingKe HuangYou","Noto Sans SC",sans-serif'; [...'晚霞杯'].forEach((k, i) => g.fillText(k, 132, 236 + i * 196));
  g.font = '700 46px "Noto Sans SC",sans-serif'; g.fillText('水上赛', 132, 800);
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t;
}
function flagGeo() {
  const W = 0.78, H = 2.75, g = new T.PlaneGeometry(W, H, 6, 14), p = g.attributes.position;
  // 上边往里收成一道弧
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) / W + 0.5, v = p.getY(i) / H + 0.5, k = Math.max(0, v - 0.72) / 0.28; p.setXYZ(i, u * W * (1 - 0.62 * k * k), v * H + 0.62 - 0.34 * k * k * u, 0); }
  g.computeVertexNormals();
  // 背面单独一层：图左右翻过来，两边看字都是正的
  const n = p.count, P2 = new Float32Array(n * 6), U2 = new Float32Array(n * 4), N2 = new Float32Array(n * 6), uv = g.attributes.uv, ix = [...g.index.array];
  for (let i = 0; i < n; i++) for (const b of [0, 1]) { const j = i + b * n; P2.set([p.getX(i), p.getY(i), b ? -0.004 : 0.004], j * 3); N2.set([0, 0, b ? -1 : 1], j * 3); U2.set([b ? 1 - uv.getX(i) : uv.getX(i), uv.getY(i)], j * 2); }
  for (let i = 0, m = ix.length; i < m; i += 3) ix.push(ix[i] + n, ix[i + 2] + n, ix[i + 1] + n);
  const o = new T.BufferGeometry(); o.setAttribute('position', new T.BufferAttribute(P2, 3)); o.setAttribute('normal', new T.BufferAttribute(N2, 3)); o.setAttribute('uv', new T.BufferAttribute(U2, 2)); o.setIndex(ix); return o;
}
export const FLAGS = [[-40.4, 444.6], [-40.4, 455.6], [-50.4, 454.8], [-57.2, 443.9], [-57.2, 436.1]];

// ---------- 模型 ----------
const ORANGE = 0xf26a26, CREAM = 0xf6efe0, RED = 0xcf2f22, WOOD = 0xa9855a, WHITE = 0xf3f4f1, STEEL = 0xb9c1c4;
export function buildBeach(scene) {
  let g = new GeoBuilder(); const cyl = new T.CylinderGeometry(1, 1, 1, 14), ball = new T.SphereGeometry(1, 14, 10), cone4 = new T.CylinderGeometry(0.015, SQRT2 / 2, 1, 4).rotateY(PI / 4), ring = new T.TorusGeometry(1, 0.24, 8, 20);
  const B = (x0, x1, y0, y1, z0, z1, c, e) => g.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, c, e);
  // 两点之间的一根圆管 / 方木
  const bar = (a, b, r, c, sq) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = hypot(dx, dy, dz), m = new T.Matrix4().compose(new T.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(dx / l, dy / l, dz / l)), new T.Vector3(r * (sq ? 2 : 1), l, r * (sq ? 2 : 1))); g.add(sq ? new T.BoxGeometry(1, 1, 1) : cyl, m, c); };

  // ---- 报名的帐篷 ----
  const C = CAMP, y0 = beachH(C.x - 2.1);
  for (const a of [-1, 1]) for (const b of [-1, 1]) { const x = C.x + a * 2.1, z = C.z + b * 2.1; B(x - 0.03, x + 0.03, y0 - 0.1, 2.2, z - 0.03, z + 0.03, STEEL); B(x - 0.1, x + 0.1, y0 - 0.02, y0 + 0.03, z - 0.1, z + 0.1, 0x5b6468); bar([x, 1.72, z], [x - a * 0.62, 2.2, z], 0.014, STEEL); bar([x, 1.72, z], [x, 2.2, z - b * 0.62], 0.014, STEEL); }
  g.geo(cone4, C.x, 2.78, C.z, 4.36, 0.9, 4.36, ORANGE); B(C.x - 2.15, C.x + 2.15, 2.31, 2.33, C.z - 2.15, C.z + 2.15, 0xe9b48c); g.geo(ball, C.x, 3.24, C.z, 0.06, 0.06, 0.06, WHITE);
  for (let i = 0; i < 8; i++) { const a = -2.18 + i * 0.545, c = i % 2 ? CREAM : ORANGE; for (const e of [-1, 1]) { B(C.x + a, C.x + a + 0.545, 2.13, 2.34, C.z + e * 2.17 - 0.012, C.z + e * 2.17 + 0.012, c); if (e > 0 && i > 1 && i < 6) { B(C.x + 2.158, C.x + 2.182, 2.13, 2.34, C.z + a, C.z + a + 0.545, CREAM); continue; } B(C.x + e * 2.17 - 0.012, C.x + e * 2.17 + 0.012, 2.13, 2.34, C.z + a, C.z + a + 0.545, c); } }
  B(C.x - 0.9, C.x + 0.9, 2.2, 2.26, C.z - 0.05, C.z + 0.05, 0xfff3d8, 1.5);
  // 桌子：桌布、奖杯、报名表、扩音喇叭
  const tx = C.x + 0.72; B(tx - 0.37, tx + 0.37, 0.72, 0.755, C.z - 1.1, C.z + 1.1, 0x14708a); B(tx + 0.35, tx + 0.372, 0.06, 0.72, C.z - 1.1, C.z + 1.1, 0x14708a); for (const e of [-1, 1]) B(tx - 0.37, tx + 0.36, 0.3, 0.72, C.z + e * 1.09 - 0.01, C.z + e * 1.09 + 0.01, 0x11647c);
  B(tx + 0.373, tx + 0.377, 0.34, 0.5, C.z - 1.1, C.z + 1.1, 0xffc23c); for (const a of [-0.3, 0.3]) for (const b of [-1, 1]) B(tx + a - 0.02, tx + a + 0.02, 0, 0.72, C.z + b - 0.02, C.z + b + 0.02, 0x5b6468);
  const cup = (z, s, c, d) => { const q = (y, r0, r1, h) => g.geo(new T.CylinderGeometry(r1, r0, 1, 16), tx, 0.755 + (y + h / 2) * s, z, s, h * s, s, c); g.box(tx, 0.755 + 0.04 * s, z, 0.17 * s, 0.08 * s, 0.17 * s, 0x2b2119); q(0.08, 0.07, 0.03, 0.05); q(0.13, 0.022, 0.022, 0.08); q(0.21, 0.03, 0.095, 0.08); q(0.29, 0.095, 0.115, 0.11); g.geo(new T.CylinderGeometry(0.1, 0.1, 1, 16), tx, 0.755 + 0.4 * s, z, s, 0.006 * s, s, d); for (const e of [-1, 1]) g.geo(new T.TorusGeometry(0.06, 0.011, 6, 14), tx, 0.755 + 0.33 * s, z + e * 0.14 * s, s, s, s, c, 0, PI / 2); };
  cup(C.z, 1.35, 0xe0aa2e, 0x8a6412); cup(C.z - 0.42, 1.02, 0xc9d1d6, 0x6d757a); cup(C.z + 0.42, 0.92, 0xb87440, 0x6b3f1f);
  for (const [z, r] of [[-0.82, 0.1], [0.8, -0.14]]) { g.box(tx + 0.05, 0.762, C.z + z, 0.3, 0.014, 0.22, 0x6a4a2c, 0, r); g.box(tx + 0.05, 0.772, C.z + z, 0.27, 0.006, 0.19, 0xfafaf4, 0, r); for (let i = 0; i < 5; i++) g.box(tx + 0.12 - i * 0.045, 0.776, C.z + z, 0.008, 0.002, 0.14, 0x8b98a0, 0, r); }
  g.geo(new T.CylinderGeometry(0.1, 0.035, 0.24, 14), tx - 0.16, 0.86, C.z + 0.62, 1, 1, 1, 0xf3f4f1, 0, 0.5, PI / 2 - 0.1); g.geo(cyl, tx - 0.16, 0.8, C.z + 0.55, 0.018, 0.12, 0.018, RED);
  // 两把折叠椅
  for (const z of [-0.5, 0.55]) { const x = C.x - 0.35, q = C.z + z; B(x - 0.22, x + 0.2, 0.42, 0.45, q - 0.22, q + 0.22, 0x1c5f8c); g.box(x - 0.26, 0.72, q, 0.025, 0.42, 0.44, 0x1c5f8c, 0, 0, 0, 0.14); for (const e of [-1, 1]) { bar([x - 0.2, 0, q + e * 0.22], [x + 0.18, 0.44, q + e * 0.22], 0.012, STEEL); bar([x + 0.2, 0, q + e * 0.22], [x - 0.3, 0.92, q + e * 0.22], 0.012, STEEL); } }
  // 成绩板的架子、油桶、冰桶、一圈缆绳
  { const x = C.x - 2.6, z = C.z + 4, yb = beachH(x); for (const e of [-1, 1]) B(x - 0.045, x + 0.045, yb - 0.1, 1.86, z + e * 1.0 - 0.045, z + e * 1.0 + 0.045, WOOD); B(x - 0.1, x + 0.1, 0.56, 1.8, z - 0.97, z + 0.97, 0x24444f); B(x - 0.12, x + 0.12, 1.8, 1.86, z - 1.04, z + 1.04, WOOD); }
  for (const [x, z, r] of [[-51.6, 446.1, 0.2], [-52.0, 446.5, 0.9], [-51.3, 446.7, -0.3]]) { const y = beachH(x); g.box(x, y + 0.22, z, 0.34, 0.44, 0.17, RED, 0, r); g.box(x, y + 0.5, z, 0.2, 0.03, 0.03, RED, 0, r); for (const e of [-1, 1]) g.box(x + e * 0.085 * cos(r), y + 0.47, z - e * 0.085 * sin(r), 0.02, 0.06, 0.03, RED, 0, r); g.box(x, y + 0.24, z, 0.345, 0.1, 0.175, 0xf2c23c, 0, r); }
  { const x = C.x - 1.5, z = C.z - 1.55; B(x - 0.34, x + 0.34, 0, 0.36, z - 0.22, z + 0.22, 0x2c74b8); B(x - 0.35, x + 0.35, 0.36, 0.44, z - 0.23, z + 0.23, WHITE); g.geo(new T.TorusGeometry(0.24, 0.035, 6, 20).rotateX(PI / 2), C.x - 1.4, 0.05, C.z + 1.5, 1, 1, 1, 0xd9b45a); g.geo(new T.TorusGeometry(0.2, 0.035, 6, 20).rotateX(PI / 2), C.x - 1.4, 0.11, C.z + 1.5, 1, 1, 1, 0xd9b45a); }
  // 一串小三角旗：帐篷角 → 码头口的旗杆
  for (const [a, b] of [[[C.x - 2.1, 2.3, C.z - 2.1], [-57.2, 2.9, 443.9]], [[C.x + 2.1, 2.3, C.z - 2.1], [-40.4, 2.9, 444.6]], [[C.x + 2.1, 2.3, C.z + 2.1], [-40.4, 2.9, 455.6]]]) {
    const L = hypot(b[0] - a[0], b[2] - a[2]), n = Math.round(L / 0.42), ux = (b[0] - a[0]) / L, uz = (b[2] - a[2]) / L, K = [0xf2622a, 0xffc23c, 0x22a0b6, 0xf6efe0, 0xc42f4b], at = k => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - 0.3 * sin(PI * k), a[2] + (b[2] - a[2]) * k];
    for (let i = 0; i < n; i++) { const p = at(i / n), q = at((i + 1) / n), m = at((i + 0.5) / n), c = new T.Color(K[i % 5]).convertSRGBToLinear(), t = [m[0], m[1] - 0.27, m[2]], p1 = [p[0] + ux * 0.05, p[1], p[2] + uz * 0.05], q1 = [q[0] - ux * 0.05, q[1], q[2] - uz * 0.05]; bar(p, q, 0.006, 0xe8e2d0); for (const e of [-1, 1]) g.tri(p1, q1, t, -uz * e, 0, ux * e, c.r, c.g, c.b, 0); }
  }
  for (const [x, z] of FLAGS) { const y = beachH(x); g.geo(cyl, x, y + 1.72, z, 0.022, 3.44, 0.022, 0x2b3236); g.geo(cyl, x, y + 0.05, z, 0.2, 0.1, 0.2, 0x2b3236); }
  // 沙滩上两辆摩托艇的拖架
  for (const b of SHOWBOATS) {
    const s = sin(b.h), c = cos(b.h), yb = beachH(b.x), at = (x, z) => [b.x + x * c + z * s, b.z - x * s + z * c];
    for (const e of [-1, 1]) { const w = at(e * 0.62, -0.15); g.geo(ball, w[0], yb + 0.22, w[1], 0.13, 0.24, 0.24, 0xe8d9a8, 0, b.h); g.geo(cyl, w[0], yb + 0.22, w[1], 0.06, 0.28, 0.06, 0x4c5358, 0, b.h, 0, PI / 2); const p = at(e * 0.3, -1.1), q = at(e * 0.3, 1.0), u = at(e * 0.3, -0.15), n = at(0, 1.75); bar([p[0], yb + 0.34, p[1]], [q[0], yb + 0.34, q[1]], 0.03, STEEL); bar([q[0], yb + 0.34, q[1]], [n[0], yb + 0.3, n[1]], 0.026, STEEL); g.box(u[0], yb + 0.4, u[1], 0.1, 0.07, 1.9, 0x23292c, 0, b.h); }
    const l = at(-0.62, -0.15), r = at(0.62, -0.15), n0 = at(0, 1.75), n1 = at(0, 2.3); bar([l[0], yb + 0.24, l[1]], [r[0], yb + 0.24, r[1]], 0.028, STEEL); bar([n0[0], yb + 0.3, n0[1]], [n1[0], yb + 0.42, n1[1]], 0.026, STEEL); g.geo(ball, n0[0], yb + 0.1, n0[1], 0.1, 0.1, 0.1, 0x23292c);
  }

  { const m = new T.Mesh(g.build(), vcMat('static')); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); }

  // ---- 救生塔 ----
  g = new GeoBuilder(); const yb = beachH(P.x) - 0.25, Y = P.y, tilt = (x, z, ax, az) => [x + ax, z + az];
  for (const a of [-1, 1]) for (const b of [-1, 1]) { const x = P.x + a * 1.65, z = P.z + b * 1.35; bar([x + a * 0.16, yb, z + b * 0.14], [x, Y - 0.1, z], 0.075, WHITE, 1); }
  for (const b of [-1, 1]) { const z = P.z + b * 1.4; bar([P.x - 1.75, yb + 0.5, z], [P.x + 1.68, Y - 0.35, z], 0.035, WHITE, 1); bar([P.x + 1.75, yb + 0.5, z], [P.x - 1.68, Y - 0.35, z], 0.035, WHITE, 1); }
  bar([P.x + 1.72, yb + 0.5, P.z - 1.42], [P.x + 1.68, Y - 0.35, P.z + 1.36], 0.035, WHITE, 1); bar([P.x + 1.72, yb + 0.5, P.z + 1.42], [P.x + 1.68, Y - 0.35, P.z - 1.36], 0.035, WHITE, 1);
  for (let x = DX[0]; x < DX[1] - 0.05; x += 0.19) B(x + 0.006, x + 0.184, Y - 0.05, Y, DZ[0], DZ[1], [0xb18d60, 0xa68358, 0xb8956a][Math.round(x * 53) % 3 < 0 ? 0 : Math.abs(Math.round(x * 53)) % 3]);
  for (const z of [DZ[0] + 0.04, P.z, DZ[1] - 0.04]) B(DX[0], DX[1], Y - 0.19, Y - 0.05, z - 0.04, z + 0.04, WHITE);
  // 小屋：下半截红条、窗、撑起来的窗板、门
  B(HX[0], HX[1], Y, Y + 2.15, HZ[0], HZ[1], CREAM); B(HX[0] - 0.012, HX[1] + 0.012, Y + 0.02, Y + 0.42, HZ[0] - 0.012, HZ[1] + 0.012, RED); B(HX[0] - 0.014, HX[1] + 0.014, Y + 0.42, Y + 0.48, HZ[0] - 0.014, HZ[1] + 0.014, 0xf2c23c);
  for (let y = Y + 0.62; y < Y + 2.1; y += 0.16) { B(HX[0] - 0.006, HX[1] + 0.006, y, y + 0.012, HZ[0] - 0.006, HZ[1] + 0.006, 0xd9d0bd); }
  const GL = 0x26414c; B(HX[0] - 0.02, HX[0] + 0.02, Y + 0.95, Y + 1.85, P.z - 0.95, P.z + 0.95, GL, 0.5); for (const z of [-0.97, -0.32, 0.32, 0.97]) B(HX[0] - 0.035, HX[0] + 0.02, Y + 0.9, Y + 1.9, P.z + z - 0.03, P.z + z + 0.03, WHITE); for (const y of [0.9, 1.88]) B(HX[0] - 0.05, HX[0] + 0.02, Y + y - 0.03, Y + y + 0.03, P.z - 1.0, P.z + 1.0, WHITE);
  g.box(HX[0] - 0.4, Y + 2.02, P.z, 0.86, 0.03, 2.0, RED, 0, 0, 0, 0.2); for (const e of [-1, 1]) bar([HX[0] - 0.02, Y + 1.5, P.z + e * 0.96], [HX[0] - 0.74, Y + 1.95, P.z + e * 0.96], 0.012, STEEL);
  for (const e of [-1, 1]) { const z = e < 0 ? HZ[0] : HZ[1]; if (e > 0) { B(HX[0] + 0.5, HX[0] + 1.4, Y + 1.0, Y + 1.72, z - 0.02, z + 0.02, GL, 0.5); for (const x of [0.48, 1.4]) B(HX[0] + x, HX[0] + x + 0.05, Y + 0.95, Y + 1.77, z - 0.02, z + 0.035, WHITE); for (const y of [0.95, 1.72]) B(HX[0] + 0.48, HX[0] + 1.45, Y + y, Y + y + 0.05, z - 0.02, z + 0.035, WHITE); } }
  B(HX[1] - 0.01, HX[1] + 0.025, Y + 0.02, Y + 1.98, P.z + 0.28, P.z + 1.08, 0x2d6f86); B(HX[1] + 0.02, HX[1] + 0.05, Y + 0.95, Y + 1.0, P.z + 0.38, P.z + 0.5, STEEL);
  // 屋顶：四坡，前面一直盖到平台外沿
  const rx0 = DX[0] - 0.22, rx1 = HX[1] + 0.22, rz = 1.62 + 0.14; B(rx0, rx1, Y + 2.15, Y + 2.24, P.z - rz, P.z + rz, WHITE); g.geo(cone4, (rx0 + rx1) / 2, Y + 2.24 + 0.42, P.z, rx1 - rx0 + 0.08, 0.84, rz * 2 + 0.08, RED); g.geo(ball, (rx0 + rx1) / 2, Y + 3.1, P.z, 0.07, 0.07, 0.07, 0xf2c23c);
  for (const e of [-1, 1]) B(DX[0] + 0.03, DX[0] + 0.1, Y, Y + 2.16, P.z + e * 1.5 - 0.035, P.z + e * 1.5 + 0.035, WHITE);
  // 栏杆
  for (const [a, b] of [[[DX[0] + 0.05, DZ[0] + 0.05], [DX[0] + 0.05, DZ[1] - 0.05]], [[DX[0] + 0.05, DZ[0] + 0.05], [HX[0], DZ[0] + 0.05]], [[DX[0] + 0.05, DZ[1] - 0.05], [SX - 0.5, DZ[1] - 0.05]], [[SX + 0.5, DZ[1] - 0.05], [HX[0], DZ[1] - 0.05]]]) {
    const l = hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 0.8)); for (const h of [0.5, 0.94]) bar([a[0], Y + h, a[1]], [b[0], Y + h, b[1]], 0.026, WHITE, 1); for (let i = 0; i <= n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n; B(x - 0.03, x + 0.03, Y, Y + 0.97, z - 0.03, z + 0.03, WHITE); }
  }
  // 楼梯
  const n = 9, gy = beachH(SX); for (let i = 0; i < n; i++) { const k = (i + 0.5) / n, y = Y - (Y - gy) * k, z = DZ[1] + (SZ1 - DZ[1]) * k; B(SX - 0.5, SX + 0.5, y - 0.03, y + 0.02, z - 0.16, z + 0.14, WOOD); }
  for (const e of [-1, 1]) { bar([SX + e * 0.53, Y - 0.12, DZ[1]], [SX + e * 0.53, gy - 0.12, SZ1], 0.05, WHITE, 1); bar([SX + e * 0.56, Y + 0.94, DZ[1] - 0.05], [SX + e * 0.56, gy + 0.94, SZ1 - 0.2], 0.026, WHITE, 1); for (const k of [0.34, 0.66, 0.93]) { const z = DZ[1] + (SZ1 - DZ[1]) * k, y = Y - (Y - gy) * k; B(SX + e * 0.56 - 0.03, SX + e * 0.56 + 0.03, y - 0.1, y + 0.94, z - 0.03, z + 0.03, WHITE); } }
  // 救生圈（橙白相间）、救生浮条、冲浪救生板、望远镜
  const buoy = (x, y, z, ry, s = 0.27) => { for (let k = 0; k < 8; k++) g.geo(new T.TorusGeometry(1, 0.24, 8, 4, PI / 4), x, y, z, s, s, s, k % 2 ? WHITE : 0xf05a1e, 0, ry, 0, k * PI / 4); };
  buoy(DX[0] - 0.02, Y + 0.56, P.z - 0.75, PI / 2); buoy(DX[0] - 0.02, Y + 0.56, P.z + 0.75, PI / 2); buoy(HX[1] + 0.06, Y + 0.85, P.z - 0.75, PI / 2);
  g.geo(ball, P.x - 1.2, yb + 1.28, P.z - 1.72, 0.28, 1.62, 0.07, 0xf2c23c, 0, 0, 0.16, 0.05); g.geo(ball, P.x - 1.2, yb + 1.28, P.z - 1.745, 0.06, 1.55, 0.065, RED, 0, 0, 0.16, 0.05);
  g.geo(new T.CylinderGeometry(1, 1, 1, 10), DX[0] + 0.13, Y + 0.3, P.z, 0.075, 0.62, 0.075, RED, 0, 0, 0.12); for (const e of [-1, 1]) g.geo(ball, DX[0] + 0.13, Y + 0.3 + e * 0.31, P.z + e * 0.037, 0.075, 0.09, 0.075, RED);
  bar([DX[0] + 0.25, Y + 0.95, P.z + 0.35], [DX[0] + 0.25, Y + 1.3, P.z + 0.35], 0.02, 0x2b3236); for (const e of [-1, 1]) g.geo(cyl, DX[0] + 0.25, Y + 1.36, P.z + 0.35 + e * 0.05, 0.042, 0.3, 0.042, 0x2b3236, 0, 0, 0, PI / 2);
  // 旗杆：红黄旗（救生员在岗）
  { const x = DX[0] + 0.06, z = P.z - 1.55; g.geo(cyl, x, Y + 2.5, z, 0.025, 5.0, 0.025, WHITE); for (let i = 0; i < 6; i++) { const w = 0.2, px = x + 0.02 + (i + 0.5) * w, dz = 0.07 * sin(i * 1.25); g.box(px, Y + 4.72 - i * 0.012, z + dz, w + 0.012, 0.33, 0.012, RED, 0, -0.35 * cos(i * 1.25)); g.box(px, Y + 4.39 - i * 0.012, z + dz, w + 0.012, 0.33, 0.012, 0xf2c23c, 0, -0.35 * cos(i * 1.25)); } }
  B(P.x - 0.9, P.x - 0.6, Y + 2.1, Y + 2.15, P.z - 0.12, P.z + 0.12, 0xfff3d8, 1.6);
  const o = new T.Object3D(), m = new T.InstancedMesh(g.build(), vcMat('static'), TOWERS.length); TOWERS.forEach((t, i) => { o.position.set(0, 0, t - P.z); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m);

  // ---- 刀旗 ----
  const fm = patched('feather', 'rough_ = 0.72;', { map: flagTex() }, { vert: '{ float k_ = clamp(transformed.x / 0.78, 0.0, 1.0), p_ = instanceMatrix[3].x + instanceMatrix[3].z; transformed.z += k_ * (0.09 * sin(uTime * 3.1 + transformed.y * 1.9 + p_) + 0.05 * sin(uTime * 5.3 + transformed.y * 3.4 + p_)); }' });
  const f = new T.InstancedMesh(flagGeo(), fm, FLAGS.length); FLAGS.forEach(([x, z], i) => { o.position.set(x, beachH(x), z); o.rotation.y = x < -55 ? 0.5 : -0.35; o.updateMatrix(); f.setMatrixAt(i, o.matrix); }); f.castShadow = true; f.frustumCulled = false; scene.add(f);

  // ---- 海上跳台 ----
  const k = new GeoBuilder(), L2 = KICK.L / 2, W2 = KICK.W / 2, N = 12, H = z => kickRise((z + L2) / KICK.L);
  for (let i = 0; i < N; i++) {
    const a = -L2 + KICK.L * i / N, b = -L2 + KICK.L * (i + 1) / N, pr = (t, u = 0) => [[a, H(a) - t], [b, H(b) - t], [b, H(b) + u], [a, H(a) + u]], last = i === N - 1;
    k.prism(pr(0.16), -2.3, 2.3, last ? 0xd8341c : 0x28404c); for (const e of [-1, 1]) { const q = i % 2 ? 0xf6f3ea : 0xf26a26; k.prism(pr(0.2, 0.01), e > 0 ? 2.3 : -W2, e > 0 ? W2 : -2.3, last ? 0xd8341c : q); k.prism(pr(0.3, 0.07), e > 0 ? W2 - 0.12 : -W2, e > 0 ? W2 : -W2 + 0.12, 0xffc23c, 0.5); }
  }
  // 坡面上的箭头
  { const c = new T.Color(0xffcf4a).convertSRGBToLinear(), q = (x, z) => [x, H(z) + 0.02, z];
    for (const z of [-3.3, -0.9, 1.5]) for (const e of [-1, 1]) for (let i = 0; i < 4; i++) { const x0 = e * i * 0.36, x1 = e * (i + 1) * 0.36, a = z + 1.15 - i * 0.3, b = a - 0.3; k.tri(q(x0, a), q(x0, a - 0.55), q(x1, b - 0.55), 0, 1, 0, c.r, c.g, c.b, 0.5); k.tri(q(x0, a), q(x1, b - 0.55), q(x1, b), 0, 1, 0, c.r, c.g, c.b, 0.5); } }
  // 底下：浮筒、纵梁、立柱、斜撑
  for (const e of [-1, 0, 1]) { k.box(e * 3.1, 0.2, 2.1, 0.16, 0.16, KICK.L - 4.6, 0x8d979b); for (let z = -0.65; z < L2; z += 1.95) k.geo(cyl, e * 3.1, 0.02, z, 0.3, 1.1, 0.3, 0x1f63a8, 0, 0, PI / 2); for (const z of [0, 2, 3.8, 5.3]) k.box(e * 3.1, (0.2 + H(z)) / 2, z, 0.11, H(z) - 0.3, 0.11, 0x8d979b); }
  for (const z of [3.8, 5.3]) for (const e of [-1, 1]) { const h = H(z) - 0.35, a = atan2(h, 3.1); k.box(e * 1.55, 0.25 + h / 2, z, hypot(h, 3.1), 0.07, 0.07, 0xa8b1b4, 0, 0, 0, a * e); k.box(e * 1.55, 0.25 + h / 2, z, hypot(h, 3.1), 0.07, 0.07, 0xa8b1b4, 0, 0, 0, -a * e); }
  for (const e of [-1, 1]) for (const z of [-1.2, L2 - 0.2]) k.geo(ball, e * (W2 - 0.06), H(z) + 0.16, z, 0.09, 0.09, 0.09, 0xffb648, 2.4);
  const km = new T.InstancedMesh(k.build(), vcMat('static'), KICKS.length); KICKS.forEach((r, i) => { o.position.set(r.x, KICK.y, r.z); o.rotation.y = r.h; o.updateMatrix(); km.setMatrixAt(i, o.matrix); }); km.castShadow = km.receiveShadow = true; km.frustumCulled = false; scene.add(km);
}
